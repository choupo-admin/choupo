/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
Class
    Choupo::PackedAbsorber  (implementation; see PackedAbsorber.H)
\*---------------------------------------------------------------------------*/

#include "PackedAbsorber.H"
#include "PackedSection.H"
#include "InterfaceModel.H"
#include "ReactiveFilmInterface.H"
#include "HighFluxFilm.H"
#include "LinearReactiveFilm.H"
#include "thermo/ElementComposition.H"
#include "unitOperations/separation/KremserAcceptance.H"
#include "unitOperations/distillation/PackingRecord.H"
#include "unitOperations/distillation/TransferUnits.H"
#include "unitOperations/distillation/PackingBS.H"
#include "unitOperations/distillation/PackingGPDC.H"
#include "unitOperations/distillation/PackingDelft.H"
#include "unitOperations/distillation/PackingOnda.H"
#include "unitOperations/distillation/PackingRBF.H"
#include "unitOperations/distillation/RateBasedSegment.H"
#include "unitOperations/distillation/TrayHydraulics.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"

#include <algorithm>
#include "unitOperations/flash/StreamEquilibrium.H"
#include <chrono>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <map>

#include "unitOperations/distillation/ColumnSpec.H"
#include "unitOperations/distillation/ColumnReactionRate.H"

namespace Choupo {

namespace {

constexpr scalar kLiquidDiluteLimit = 0.10;   // Geankoplis 5ed p. 997
constexpr scalar kGasTransferLimit  = 0.50;   // the Ackermann regime (design 2.6)
constexpr scalar kRefFraction       = 1.0e-6; // mole fraction of the reactant at which k' is read (C677 S1)
constexpr scalar kThetaInlet        = 1.8;    // below 2, where the box mean drives a cell's leaving liquid negative
constexpr scalar kHaInert           = 0.3;    // above it the film is not inert: 1 - 1/cosh(0.3) = 4 % of what enters

struct Bed
{
    int M = 0;
    std::vector<scalar> G, L, W;         // [k*ns + s], kmol/s
    std::vector<scalar> yBar, xBar, yI, xI;
    std::vector<scalar> ae, kG, kL, ky, kx, m;   // per cell and solute
    std::vector<scalar> P;               // faces 0..M, Pa
    std::vector<scalar> dP;              // per cell, Pa/m
    std::vector<scalar> flood, hold;     // per cell
    std::vector<int>    above;           // per cell: above loading
    // adiabatic only (S3b): the leaving temperatures, the interface, the solvent
    std::vector<scalar> TG, TL, TI, GW, LW, WW, soluteHeat, hBarL;
    std::vector<scalar> phiMass, phiHeat;   // high-flux film, adiabatic (E4b)
    std::vector<scalar> filmFactor;         // high-flux film, isothermal: the frozen F [k*ns + s]
    // the reaction (R1b): S[k*(ns+1) + q] produced in cell k (q = solutes, solvent), kmol/s;
    // the extent per cell, the bulk liquid volume and its film share (locus bulk)
    std::vector<scalar> S, xi, vBulk, filmShare;
    // the homogeneous liquid (C677 S1), per cell: k' 1/s, Ha, a, b, the times theta the cell's liquid
    // would lose its reactant while it crosses the cell; the moles the film consumes, kmol/s
    std::vector<scalar> kPrime, Ha, filmA, filmB, theta, filmExtent;
    int passes = 0;
    bool capHit = false;                 // the outer iteration ran to its cap without meeting its test
    scalar outerResidual = 0.0;          // last pass: max|W - W_prev| / sum|W|
    scalar outerDP = 0.0, outerDT = 0.0; // last pass: pressure-profile and temperature changes
    int newtonIterations = 0;
    scalar residual = 0.0;
};

} // namespace

//  The Kremser contract, except that its Henry-pair conditions (a solvent NAMED by the Henry
//  package, `role solute` with a Henry pair) do not describe a REACTIVE package: there the
//  volatile is declared in `volatiles ( .. )` and the transferring solutes in the unit
//  (`interface speciatedBulk;`, `solutes ( .. );`), and the unit's own solve refuses what it cannot
//  read.  On every non-reactive package the conditions are the Kremser ones, unchanged.
UnitAcceptance PackedAbsorber::acceptance() const
{
    UnitAcceptance a = kremserAcceptance(true);
    for (auto& c : a.refusesAlso)
    {
        const auto inner = c.test;
        c.test = [inner](const AcceptanceInlet& in, const ThermoPackage& th)
            -> std::optional<std::string>
        {
            if (th.hasReactiveEquilibrium()) return std::nullopt;
            return inner(in, th);
        };
    }
    return a;
}

int PackedAbsorber::solve(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    const DictPtr resolved = packingRecord::resolveUnit(dict, verbosity);
    if (!resolved) packingRecord::checkInlineRanges(dict);
    const DictPtr& use = resolved ? resolved : dict;
    const int rc = solveResolved(use, thermo, verbosity);
    if (resolved)
    {
        auto pk = resolved->subDict("operation")->subDict("packing");
        kpis_["packing_specificArea_m2_m3"] = pk->lookupScalar("specificArea");
        kpis_["packing_voidFraction"]       = pk->lookupScalar("voidFraction");
        packingRecord::transferReads(*resolved, *dict);
    }
    return rc;
}

int PackedAbsorber::solveResolved(const DictPtr& dict, const ThermoPackage& thermo,
                                  int verbosity)
{
    const std::string who = "packedAbsorber '"
        + (dict->name().empty() ? type() : dict->name()) + "': ";
    const std::size_t n = thermo.n();

    // ---- Inputs: gas (bottom), liquid (top) --------------------------------
    auto ins = dict->lookupDictList("inputStreams");
    if (ins.size() != 2)
        throw std::runtime_error(who + "expected exactly 2 input streams (gas in +"
            " liquid in); got " + std::to_string(ins.size())
            + ".  Declare  inputs ( gasName liquidName );  in flowsheetDict.");
    auto readStream = [&](const DictPtr& sd, sVector& z, scalar& F, scalar& T, scalar& P)
    {
        F = sd->lookupScalar("F", Dims::molarFlow);
        T = sd->lookupScalar("T", Dims::temperature);
        P = sd->lookupScalar("P", Dims::pressure);
        z.assign(n, 0.0);
        auto cd = sd->subDict("composition");
        scalar s = 0.0;
        for (const auto& k : cd->keys()) z[thermo.indexOf(k)] = cd->lookupScalar(k);
        for (auto v : z) s += v;
        if (s > 0.0) for (auto& v : z) v /= s;
    };
    sVector y_in(n), x_in(n);
    scalar V_in = 0, T_gas = 0, P_gas = 0, L_in = 0, T_liq = 0, P_liq = 0;
    readStream(ins[0], y_in, V_in, T_gas, P_gas);
    readStream(ins[1], x_in, L_in, T_liq, P_liq);
    if (!(V_in > 0.0)) throw std::runtime_error(who + "the gas inlet flow F must be > 0");
    if (!(L_in > 0.0)) throw std::runtime_error(who + "the liquid inlet flow F must be > 0");

    auto oper = dict->subDict("operation");
    //  THE INTERFACE MODEL (C715 E0b-1).  `molecularHenry` (the default) is the S2/S3 unit, byte
    //  for byte; `speciatedBulk` speciates each cell's bulk and runs the physical film on the free
    //  species (InterfaceModel.H).
    const packed::InterfaceKind ifKind = packed::interfaceKindFromWord(
        oper->lookupWordOrDefault("interface", "molecularHenry"), who);
    //  `reactiveFilm` (C715 E1b) is the speciated bulk WITH the electrolyte reactive film
    //  (ReactiveFilmInterface.H): every speciated-bulk path below is shared.
    const bool reactive = (ifKind == packed::InterfaceKind::ReactiveFilm);
    const bool spec = (ifKind == packed::InterfaceKind::SpeciatedBulk) || reactive;
    const std::string ifWord = reactive ? "reactiveFilm" : "speciatedBulk";
    if (!spec && thermo.hasReactiveEquilibrium())
        throw std::runtime_error(who + "the package resolves reactive equilibrium, which the"
            " molecular interface does not read; declare `interface speciatedBulk;` or"
            " `interface reactiveFilm;`, or a `reaction { locus ..; }` record in the unit.");
    //  THE REACTION IN THE BED (C715 R1b, design 7b): one record, one site, its source in the
    //  liquid row of every cell (bulk: per bulk liquid volume; catalyst: per catalyst mass; liquid:
    //  the bulk's source and the closed-form film of the same law, C677 S1).
    const bool hasRx = !spec && oper->found("reaction");
    columnInternal::ColumnReaction rx;
    if (hasRx) rx = columnInternal::readPackedReaction(oper, thermo, who.substr(0, who.size() - 2));
    if (reactive && !oper->found("kinetics"))
        throw std::runtime_error(who + "`interface reactiveFilm;` needs `kinetics { model"
            " PohoreckiMoniuk1988; A ..; B ..; b { <ion> ..; } }` (CO2aq + OH- -> HCO3-, declared in the"
            " case) or `kinetics { record <name>; }` (a `kind filmKinetics;` record, e.g. Aboudheir2003-CO2-MEA).");
    if (!reactive && oper->found("kinetics"))
        throw std::runtime_error(who + "`kinetics { }` is read by `interface reactiveFilm;` only.");
    if (spec && oper->found("reaction"))
        throw std::runtime_error(who + "`interface speciatedBulk;` takes its chemistry from the"
            " package's network; a `reaction` block in the unit is not read.");
    if (thermo.hasEos() && !thermo.eos().isIdeal())
        throw std::runtime_error(who + "the vapour is not an ideal gas (the package declares"
            " a non-ideal equation of state); the film model here is written for an"
            " ideal-gas vapour.  Declare `fugacityModel idealGas;`.");

    // ---- Classification (the package decides, nothing typed) ---------------
    const std::string solv = spec ? (thermo.reactiveConfig() ? thermo.comp(thermo.reactiveConfig()->solventIdx).name()
                                                              : std::string())
                                  : thermo.solventName();
    if (solv.empty())
        throw std::runtime_error(who + "the package declares no solvent: the liquid is the"
            " solvent of a Henry package (`equilibrium { liquid { solvent { component ..; } } }`).");
    const std::size_t iSolv = thermo.indexOf(solv);
    std::vector<std::size_t> sol;                 // transferring solutes
    if (spec)
    {
        //  the transferring solutes are DECLARED: a reactive package has several volatiles
        //  (the carrier gas has a gas-liquid record too), and which one crosses is the case's say.
        if (!oper->found("solutes"))
            throw std::runtime_error(who + "`interface speciatedBulk;` needs `solutes ( .. );`: the"
                " volatile(s) that cross the films (the carrier gas has a record too).");
        for (const auto& nm : oper->lookupWordList("solutes"))
            sol.push_back(thermo.indexOf(nm));
        if (sol.size() != 1)
            throw std::runtime_error(who + "`interface speciatedBulk;` carries ONE transferring solute"
                " in this slice (E0b-1); `solutes` lists " + std::to_string(sol.size()) + ".");
    }
    else
    for (std::size_t i = 0; i < n; ++i)
        if (thermo.comp(i).role() == "solute" && HenrysLawRegistry::has(thermo.comp(i).name(), solv)
            && (y_in[i] > 0.0 || x_in[i] > 0.0 || (hasRx && rx.nu[i] != 0.0)))   // R1b: a product transfers too
            sol.push_back(i);
    if (sol.empty())
        throw std::runtime_error(who + "no transferring solute: a role-solute component with a"
            " Henry pair against the solvent '" + solv + "' must be present in the gas or"
            " liquid inlet.");
    const int ns = static_cast<int>(sol.size());
    std::vector<bool> isSol(n, false);
    for (auto i : sol) isSol[i] = true;

    {
        const std::string locus = "packedAbsorber '"
            + (dict->name().empty() ? type() : dict->name()) + "'";
        checkAcceptance(*this, acceptanceInletOf(ins[0], y_in, thermo, locus, acceptance(), 0),
                        thermo, locus);
        checkAcceptance(*this, acceptanceInletOf(ins[1], x_in, thermo, locus, acceptance(), 1),
                        thermo, locus);
    }

    // ---- The two inlets' concentration limits -----------------------------
    auto refuseLiquid = [&](scalar x, std::size_t i, const char* where)
    {
        std::ostringstream o;
        o << who << "concentrated liquid: the solute " << thermo.comp(i).name()
          << " reaches the liquid mole fraction " << x << " (" << where << "), above the"
          << " dilute limit " << kLiquidDiluteLimit << " the liquid film is written for"
          << " (Geankoplis 5ed p. 997).  Raise the solvent rate, or this model does not apply.";
        throw std::runtime_error(o.str());
    };
    auto gasFraction = [&](const sVector& y)
    { scalar t = 0.0; for (auto i : sol) t += y[i]; return t; };
    //  THE GAS FILM (C715 E4b).  `drift` (the default) is the linearised stagnant film of
    //  design 2.3, 1/(1 - ytilde_t) frozen per pass, refused above a transferring fraction of
    //  0.5, byte for byte as before; `highFlux` is the film at a finite total flux
    //  (HighFluxFilm.H: Taylor & Kooijman 2014 eqs 3.78-3.82, Ackermann's h_G as Treybal eq 3.70),
    //  with no cap: the stripper's gas is mostly the solvent's vapour.
    const std::string gasFilm = oper->lookupWordOrDefault("gasFilm", "drift");
    if (gasFilm != "drift" && gasFilm != "highFlux")
        throw std::runtime_error(who + "`gasFilm` is `drift` (the default, the linearised stagnant"
            " film) or `highFlux` (the film at a finite total flux, with Ackermann's h_G); read '"
            + gasFilm + "'.");
    const bool highFluxFilm = (gasFilm == "highFlux");
    if (!highFluxFilm && gasFraction(y_in) > kGasTransferLimit)
    {
        std::ostringstream o;
        o << who << "the transferring species are " << gasFraction(y_in)
          << " of the gas inlet, above " << kGasTransferLimit << ": the gas-side film"
          << " (drift 1/(1-y), heat and mass analogy) is written for a gas that is mostly"
          << " carrier; declare `gasFilm highFlux;` (the film at a finite flux, with Ackermann's h_G).";
        throw std::runtime_error(o.str());
    }
    for (auto i : sol)
        if (x_in[i] > kLiquidDiluteLimit) refuseLiquid(x_in[i], i, "liquid inlet");

    // ---- Packing, transport, specification --------------------------------
    auto pk = oper->subDict("packing");
    const packingRecord::PackingBlock pb = packingRecord::readBlock(*pk, who, true, true);
    const bool bs = pb.bs, onda = pb.onda, delft = pb.delft;
    PackingRBF::Geometry pg = pb.pg;
    PackingDelft::Geometry dg = pb.dg;
    PackingBS::Geometry bg = pb.bg;
    const PackingOnda::Geometry og = pb.og;
    const scalar Dcol = pb.Dcol, Hbed = pb.Hbed;
    const scalar A_T = 0.25 * 3.14159265358979323846 * Dcol * Dcol;

    if (!thermo.hasLiquidViscosity())
        throw std::runtime_error(who + "the packing model needs a liquid viscosity --"
            " `transport { liquid { viscosity { } } }` in the package.");
    if (!thermo.hasTransport() || !thermo.hasDiffusivity() || !thermo.hasSurfaceTension())
        throw std::runtime_error(who + "the packing model needs the gas viscosity and"
            " diffusivity and the liquid surface tension from the package (`transport {}`).");

    const std::string limit = oper->lookupWordOrDefault("limit", "none");
    if (limit != "none" && limit != "dilute")
        throw std::runtime_error(who + "`limit` is `dilute` (the check mode) or absent; read '"
            + limit + "'.");
    const bool dilute = (limit == "dilute");
    if (dilute && highFluxFilm)
        throw std::runtime_error(who + "`gasFilm highFlux;` needs the running totals: it cannot be"
            " combined with `limit dilute;` (the check mode freezes the flows the film's flux reads).");
    const scalar segRead = pk->lookupScalarOrDefault("segments", 40.0);
    if (!std::isfinite(segRead) || segRead != std::floor(segRead))
        throw std::runtime_error(who + "`segments` must be a whole number; read "
            + std::to_string(segRead) + ".");
    const int Mdecl = static_cast<int>(segRead);
    if (Mdecl < rateBased::minSegments || Mdecl % 2 != 0)
        throw std::runtime_error(who + "`segments` must be an even whole number of at least "
            + std::to_string(rateBased::minSegments) + " (the bed is solved on M/2 and M to"
            " estimate the discretisation error); read " + std::to_string(Mdecl) + ".");

    //  THE ENERGY KEYWORD (C715 S3b).  `isothermal` (the default) is the S2 unit,
    //  byte for byte; `adiabatic` solves the bed's energy with the thermal kernel.
    const std::string energy = oper->lookupWordOrDefault("energy", "isothermal");
    if (energy != "isothermal" && energy != "adiabatic")
        throw std::runtime_error(who + "`energy` is `isothermal` (the default) or `adiabatic`; read '"
            + energy + "'.");
    const bool adiabatic = (energy == "adiabatic");
    if (spec && adiabatic)
        throw std::runtime_error(who + "`interface speciatedBulk;` is isothermal in this slice (E0b-1):"
            " the heat of the aqueous reactions in the interface energy row (Hbar by differences of"
            " the reactive surface) is the next slice.  Declare `energy isothermal;`.");
    if (adiabatic)
    {
        if (limit == "dilute")
            throw std::runtime_error(who + "`energy adiabatic;` needs the running totals: it cannot"
                " be combined with `limit dilute;` (a frozen total does not close the energy).");
        if (thermo.hasActivity() && thermo.activity().modelName() != "ideal")
            throw std::runtime_error(who + "`energy adiabatic;` prices the heat of solution of a Henry"
                " solute on the caloric rung of the dilute-solution package, which requires an ideal"
                " activity model (ThermoPackage.H, henryRungGuard); this package declares '"
                + thermo.activity().modelName() + "'.  Use `energy isothermal;`.");
        if (!thermo.hasThermalConductivity() || !thermo.hasLiquidConductivity())
            throw std::runtime_error(who + "`energy adiabatic;` needs the film heat coefficients"
                " (heat/mass analogy): declare `transport { vapour { thermalConductivity { model"
                " Eucken; } } liquid { thermalConductivity { model SatoRiedel; } } }`.");
    }

    if (hasRx)
    {
        if (!adiabatic)
            throw std::runtime_error(who + "a `reaction` in the bed is solved with `energy adiabatic;`"
                " in this slice (R1b): the isothermal kernel confines the solvent, which a reaction may"
                " consume, and an isothermal bed would hide the heat the reaction releases.");
        if (!rx.kinetic)
            throw std::runtime_error(who + "a packed-bed reaction is a RATE law (`kinetics { .. }`);"
                " an equilibrium-only record has no extent per cell (the equilibrium limit is a"
                " large rate constant, checked by ln(Q/Ka) -> 0).");
        if (rx.locus == columnInternal::ReactionLocus::film)
            throw std::runtime_error(who + "`locus film;` acts inside the liquid film, which the"
                " molecular interface does not resolve (its source in the bulk row is 0); the"
                " electrolyte reactive film is `interface reactiveFilm;`, with its chemistry from the"
                " package.  A film-locus record here would change nothing and is refused.  A homogeneous"
                " reaction of a dissolved gas is `locus liquid;`: its film in closed form, and its bulk.");
        if (rx.locus == columnInternal::ReactionLocus::liquid)
        {
            //  THE SCOPE OF `locus liquid;` (C677 S1): one dissolved reactant beside the solvent
            if (highFluxFilm)
                throw std::runtime_error(who + "`locus liquid;` joins its film to the default gas film (`gasFilm"
                    " drift;`); `gasFilm highFlux;` solves the interface by other rows, which do not carry the"
                    " reacting film yet.");
            std::string reactants;
            int nReact = 0;
            for (std::size_t i = 0; i < n; ++i)
                if (rx.nu[i] < 0.0 && i != iSolv)
                { ++nReact; reactants += (reactants.empty() ? "" : ", ") + thermo.comp(i).name(); }
            if (nReact > 1)
                throw std::runtime_error(who + "`locus liquid;` carries ONE dissolved reactant beside the solvent;"
                    " this record consumes " + reactants + ".  A co-reactant dissolved in the liquid needs a"
                    " tracked species that does not transfer, with its own supply across the film, which the bed"
                    " does not carry yet.");
            if (nReact == 0)
                throw std::runtime_error(who + "`locus liquid;` consumes a dissolved solute that crosses the film;"
                    " this record consumes none (only the solvent, or nothing).");
        }
        for (std::size_t i = 0; i < n; ++i)
        {
            if (rx.nu[i] == 0.0) continue;
            const bool tracked = (i == iSolv)
                || std::find(sol.begin(), sol.end(), i) != sol.end();
            if (!tracked)
                throw std::runtime_error(who + "the reaction moves " + thermo.comp(i).name()
                    + ", which is neither a transferring solute nor the solvent: the bed confines it"
                    " at a fixed flow.  Declare it in the package as a Henry solute present in an"
                    " inlet, or it cannot react here.");
        }
        //  the stoichiometry conserves every element (the per-cell closure below rests on it)
        std::map<std::string, scalar> bal;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (rx.nu[i] == 0.0) continue;
            const ElementComposition ec = parseElementalFormula(thermo.comp(i).formula());
            if (!ec.available)
                throw std::runtime_error(who + "the reaction's species " + thermo.comp(i).name()
                    + " has no parseable formula (" + ec.reason + "): its element balance cannot be held.");
            for (const auto& [e, a] : ec.atoms) bal[e] += rx.nu[i] * a;
        }
        for (const auto& [e, b] : bal)
            if (std::fabs(b) > 1.0e-12)
                throw std::runtime_error(who + "the reaction's stoichiometry does not conserve " + e
                    + " (sum nu a = " + std::to_string(b) + ").");
    }

    const scalar T0 = 0.5 * (T_gas + T_liq);

    //  THE FIRST-ORDER CONSTANT OF THE DISSOLVED REACTANT (C677 S1).  k' = |nu_A| r / c_A, read at the
    //  small mole fraction kRefFraction of A with the rest of the liquid as it is: at the cell's own x_A
    //  the quotient is 0/0 wherever the bulk is exhausted, which is every fast case.  `locus liquid;`
    //  REFUSES a law that is not first order in A alone (the closed-form film is exact for no other);
    //  `locus bulk;` needs k' only to say whether its inert film is one, and says why when it has none.
    const bool rxLiquid = hasRx && rx.locus == columnInternal::ReactionLocus::liquid;
    const bool rxVolume = hasRx && (rxLiquid || rx.locus == columnInternal::ReactionLocus::bulk);
    int sA = -1;                                     // the reactant's place among the solutes
    std::string noHa;                                // why `locus bulk;` gives no Ha (empty: it does)
    const sVector unitGamma(n, 1.0);
    auto rateAt = [&](const sVector& x, scalar T) { return columnReaction::rate(rx, thermo, x, T, P_gas, unitGamma); };
    auto rateAtRef = [&](sVector x, scalar T) { x[sol[sA]] = kRefFraction; return rateAt(x, T); };
    if (rxVolume)
    {
        int nReact = 0;
        for (int s = 0; s < ns; ++s) if (rx.nu[sol[s]] < 0.0) { sA = s; ++nReact; }
        std::ostringstream why;
        if (nReact != 1) why << "it has " << nReact << " dissolved reactants";
        else
        {
            const std::string A = thermo.comp(sol[sA]).name();
            sVector x(n, 0.0); x[iSolv] = 1.0 - kRefFraction;
            const scalar r1 = rateAtRef(x, T_liq);
            sVector x2 = x; x2[sol[sA]] = 2.0 * kRefFraction;
            const scalar r2 = rateAt(x2, T_liq), r0 = rateAt(x, T_liq);
            //  the products at 0.01 each, one at a time and together (a reverse leg may need them all)
            scalar worstP = 0.0; std::string whichP;
            sVector xAll = x;
            auto probe = [&](const sVector& xp, const std::string& name)
            {
                const scalar d = std::fabs(rateAtRef(xp, T_liq) / r1 - 1.0);
                if (d > worstP) { worstP = d; whichP = name; }
            };
            if (!(r1 >= 0.0) || !std::isfinite(r1))
                why << "its rate at x_" << A << " = " << kRefFraction << " in the solvent is " << r1 << ", not a consumption";
            else if (r1 > 0.0)
            {
                for (std::size_t i = 0; i < n; ++i)
                {
                    if (!(rx.nu[i] > 0.0) || i == iSolv) continue;
                    sVector xp = x; xp[i] = xAll[i] = 0.01;
                    probe(xp, thermo.comp(i).name());
                }
                probe(xAll, "the products together");
                if (std::fabs(r0) > 1.0e-12 * r1)
                    why << "its rate does not vanish without " << A << " (r = " << std::scientific << std::setprecision(3) << r0
                        << " against " << r1 << " kmol/(m3 s) at x_" << A << " = 1e-6)";
                else if (std::fabs(r2 / r1 - 2.0) > 1.0e-9)
                    why << "it has order " << std::setprecision(4) << std::log2(r2 / r1) << " in " << A
                        << " (r doubles x_" << A << " into " << r2 / r1 << " times the rate)";
                else if (worstP > 1.0e-9)
                    why << "its rate changes by " << std::setprecision(3) << 100.0 * worstP << " % with " << whichP
                        << " at a mole fraction of 0.01 (a reversible or inhibited law), and a product is not uniform across the film";
            }
        }
        noHa = why.str();
        if (rxLiquid && !noHa.empty())
            throw std::runtime_error(who + "`locus liquid;` solves the film in closed form, which is exact for a rate"
                " first order in the dissolved reactant and in nothing else that varies across the film; this law is"
                " not: " + noHa + ".  A film solved numerically for a general law is not in the unit.");
        if (!noHa.empty()) sA = -1;
    }

    std::vector<scalar> MW(n);
    for (std::size_t i = 0; i < n; ++i) MW[i] = thermo.comp(i).MW();
    auto MWof = [&](const sVector& z)
    { scalar s = 0.0; for (std::size_t i = 0; i < n; ++i) s += z[i] * MW[i]; return s; };

    // gas inert (everything not transferring) and liquid inert (everything not transferring)
    scalar gasInert = 0.0, liqInert = 0.0;
    sVector gasInertFlow(n, 0.0), liqInertFlow(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (isSol[i]) continue;
        gasInertFlow[i] = V_in * y_in[i]; gasInert += gasInertFlow[i];
        liqInertFlow[i] = L_in * x_in[i]; liqInert += liqInertFlow[i];
    }
    std::vector<scalar> gIn(ns), lIn(ns);
    for (int s = 0; s < ns; ++s) { gIn[s] = V_in * y_in[sol[s]]; lIn[s] = L_in * x_in[sol[s]]; }

    //  ADIABATIC: the solvent leaves the confined set (it evaporates and condenses); what stays
    //  confined is the carrier gas and any other non-transferring component.  Their composition is
    //  fixed (they do not transfer), so the kernel's [solutes, solvent, inert] vector maps back to
    //  the package by these shapes.
    const scalar gasSolvIn = V_in * y_in[iSolv], liqSolvIn = L_in * x_in[iSolv];
    const scalar gasCarrier = gasInert - gasSolvIn, liqCarrier = liqInert - liqSolvIn;
    sVector gasShape(n, 0.0), liqShape(n, 0.0);
    if (adiabatic)
    {
        if (!(gasCarrier > 0.0))
            throw std::runtime_error(who + "`energy adiabatic;` needs a carrier gas (a gas component"
                " that is neither a transferring solute nor the solvent) to carry the heat.");
        for (std::size_t i = 0; i < n; ++i)
        {
            if (isSol[i] || i == iSolv) continue;
            gasShape[i] = gasInertFlow[i] / gasCarrier;
            liqShape[i] = (liqCarrier > 0.0) ? liqInertFlow[i] / liqCarrier : gasShape[i];
        }
    }
    auto pkgOf = [&](const std::vector<double>& z, const sVector& shape)
    {
        sVector v(n, 0.0);
        for (int s = 0; s < ns; ++s) v[sol[s]] = z[s];
        v[iSolv] = z[ns];
        for (std::size_t i = 0; i < n; ++i) v[i] += z[ns + 1] * shape[i];
        return v;
    };

    //  The packing correlation at one state (the three families), the Onda films replacing the
    //  mass-transfer part when asked.  `rb` carries the Billet-Schultes extras.
    auto evalFilm = [&](const PackingRBF::State& st, PackingBS::Result& rb)
    {
        PackingRBF::Result r;
        if (bs) { rb = PackingBS::evaluate(bg, st); r = rb; }
        else r = delft ? PackingDelft::evaluate(dg, st) : PackingRBF::evaluate(pg, st);
        if (pb.wang && bs)
        {
            //  Wang 2015 Eqs 5-16, 5-17 with the packing's mixing-point densities (Table 5.3);
            //  the area stays Billet-Schultes' hydraulic area.
            r.kL = PackingRBF::wangKL(pg.ap, pb.MiL, st.rhoL, st.muL, st.DL, st.ULs);
            r.kG = PackingRBF::wangKG(pg.ap, pb.MiG, st.rhoG, st.muG, st.DG, st.UGs);
        }
        if (onda)
        {
            const PackingOnda::Result ro = PackingOnda::evaluate(og, st);
            r.ae = ro.aw; r.kL = ro.kL; r.kG = ro.kG;
        }
        return r;
    };

    std::unique_ptr<packed::SpeciatedBulkInterface> ifc;
    if (spec && !reactive) ifc = std::make_unique<packed::SpeciatedBulkInterface>(thermo, sol[0], iSolv, who);
    std::vector<packed::SpeciatedFilmState> cellState;   // the last bed solve's bulk states
    //  THE REACTIVE FILM (C715 E1b): one film per cell per outer pass, W = -A_k J0 (the kernel's
    //  sign: W > 0 liquid -> gas), imposed through the kernel's row by a secant frozen per pass.
    std::unique_ptr<packed::ReactiveFilmInterface> rfi;
    std::vector<packed::ReactiveCell> rcell;              // the last bed solve's cells
    std::vector<scalar> rArea;                            // A_k of the last bed solve, m2
    int rClamped = 0;                                     // cells where the secant hit its floor
    if (reactive)
    {
        packed::ElectrolyteFilmSettings fs;
        fs.cells   = static_cast<std::size_t>(oper->lookupScalarOrDefault("filmCells", 40.0));
        fs.grading = oper->lookupScalarOrDefault("filmGrading", 4.0);
        rfi = std::make_unique<packed::ReactiveFilmInterface>(thermo, sol[0], iSolv,
            packed::FilmKinetics::read(*oper->subDict("kinetics"), who), fs, who);
        sVector nIn(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) nIn[i] = x_in[i];
        rfi->restrictOn(T0, nIn);
    }

    // ---- ONE bed solve at M cells (outer passes over frozen coefficients) --
    int bsAbove = 0, bsFloored = 0;
    scalar maxFlood = 0.0;
    scalar flvMin = 1.0e300, flvMax = 0.0;   // `hydraulics GPDC;`: the flow parameter's span over the bed
    auto solveBed = [&](int M) -> Bed
    {
        Bed bed;
        bed.M = M;
        const scalar dz = Hbed / M;
        const std::size_t N = static_cast<std::size_t>(M) * ns;
        bed.G.assign(N, 0.0); bed.L.assign(N, 0.0); bed.W.assign(N, 0.0);
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s) { bed.G[k * ns + s] = gIn[s]; bed.L[k * ns + s] = lIn[s]; }
        bed.P.assign(M + 1, P_gas);
        bed.dP.assign(M, 0.0);
        bed.flood.assign(M, 0.0); bed.hold.assign(M, 0.0); bed.above.assign(M, 0);
        bed.ae.assign(N, 0.0); bed.kG.assign(N, 0.0); bed.kL.assign(N, 0.0);
        bed.ky.assign(N, 0.0); bed.kx.assign(N, 0.0); bed.m.assign(N, 0.0);
        bed.yBar.assign(N, 0.0); bed.xBar.assign(N, 0.0); bed.yI.assign(N, 0.0); bed.xI.assign(N, 0.0);
        std::vector<scalar> drift;
        std::vector<scalar> lastW;
        std::vector<scalar> TGm(M, T_gas), TLm(M, T_liq);   // cell-mean temperatures (adiabatic)
        if (hasRx) { bed.vBulk.assign(M, 0.0); bed.filmShare.assign(M, 0.0); }
        if (sA >= 0)
            for (auto* v : {&bed.kPrime, &bed.Ha, &bed.filmA, &bed.filmB, &bed.theta}) v->assign(M, 0.0);
        const int maxPass = 40;
        cellState.assign(M, packed::SpeciatedFilmState());
        if (reactive) { rcell.assign(M, packed::ReactiveCell()); rArea.assign(N, 0.0); }
        bsAbove = 0; bsFloored = 0; maxFlood = 0.0; flvMin = 1.0e300; flvMax = 0.0;
        packed::SectionResult sr;
        for (int pass = 0; pass < maxPass; ++pass)
        {
            // pressures from the last dP: P(M) = P_gas, going up
            for (int k = M - 1; k >= 0; --k) bed.P[k] = bed.P[k + 1] - bed.dP[k] * dz;
            bsAbove = 0; rClamped = 0;
            packed::SectionInput in;
            in.nCells = M; in.nSpecies = ns; in.gasInlet = gIn; in.liquidInlet = lIn;
            in.gasInert = gasInert; in.liquidInert = liqInert;
            in.dilute = dilute;
            in.area.assign(N, 0.0); in.ky.assign(N, 0.0); in.kx.assign(N, 0.0); in.m.assign(N, 0.0);
            std::vector<scalar> newdP(M, 0.0);
            std::vector<scalar> areaW(M, 0.0), kyW(M, 0.0), gamV(M, 0.0), gamL(M, 0.0);
            //  the high-flux film's frozen factor per cell and solute (isothermal path): from the
            //  last pass's interface, 1 on the first pass (HighFluxFilm.H stagnantFactor)
            std::vector<scalar> hfF(N, 1.0);
            if (highFluxFilm && !adiabatic && pass > 0)
                for (int k = 0; k < M; ++k)
                {
                    scalar yb = 0.0, yi = 0.0;
                    for (int t = 0; t < ns; ++t) { yb += bed.yBar[k * ns + t]; yi += bed.yI[k * ns + t]; }
                    for (int t = 0; t < ns; ++t)
                    {
                        const std::size_t q = static_cast<std::size_t>(k) * ns + t;
                        const scalar f = packed::highFlux::stagnantFactor(bed.yI[q], bed.yBar[q], yi, yb);
                        if (!std::isfinite(f) || !(f > 0.0))
                            throw std::runtime_error(who + "cell " + std::to_string(k + 1) + ": the gas film has"
                                " no stagnant carrier left (transferring fraction " + std::to_string(yi) + " at the"
                                " interface, " + std::to_string(yb) + " in the bulk): the isothermal film needs one;"
                                " `energy adiabatic;` lets the solvent's vapour transfer.");
                        hfF[q] = f;
                    }
                }
            scalar Ltop = 0.0;
            for (int k = 0; k < M; ++k)
            {
                const scalar Pm = 0.5 * (bed.P[k] + bed.P[k + 1]);
                // cell-mean flows: the cell's inlet and outlet
                sVector gbar = gasInertFlow, lbar = liqInertFlow;
                for (int s = 0; s < ns; ++s)
                {
                    const scalar gin = (k + 1 < M) ? bed.G[(k + 1) * ns + s] : gIn[s];
                    const scalar lin = (k > 0) ? bed.L[(k - 1) * ns + s] : lIn[s];
                    gbar[sol[s]] = 0.5 * (gin + bed.G[k * ns + s]);
                    lbar[sol[s]] = 0.5 * (lin + bed.L[k * ns + s]);
                }
                scalar Gt = 0.0, Lt = 0.0;                   // (the first cell's Lt is kept: Ltop)
                for (std::size_t i = 0; i < n; ++i) { Gt += gbar[i]; Lt += lbar[i]; }
                sVector yv(n), xl(n);
                for (std::size_t i = 0; i < n; ++i) { yv[i] = gbar[i] / Gt; xl[i] = lbar[i] / Lt; }
                for (auto i : sol)
                    if (xl[i] > kLiquidDiluteLimit) refuseLiquid(xl[i], i, "inside the bed");
                const scalar Tgk = adiabatic ? TGm[k] : T0, Tlk = adiabatic ? TLm[k] : T0;
                const scalar rhoG = thermo.density(Tgk, Pm, yv, DensityPhase::Vapour);
                //  DILUTE LIQUID (x_solute < 0.10, refused above): the liquid's density,
                //  viscosity, surface tension and molar mass are the SOLVENT's, asked of
                //  the property door at the solvent alone (a Henry solute has no pure-liquid
                //  volume or viscosity to mix); announced in the report.
                sVector xs(n, 0.0); xs[iSolv] = 1.0;
                const scalar rhoL = TrayHydraulics::liquidDensity(thermo, Tlk, Pm, xs).rho;
                const scalar MV = MWof(yv), ML = MW[iSolv];
                sVector K(n, 0.0);
                if (!spec) K = thermo.Kvec(Tlk, Pm, xl, yv);
                PackingRBF::State st;
                st.UGs = Gt * MV / (rhoG * A_T);
                st.ULs = Lt * ML / (rhoL * A_T);
                st.rhoG = rhoG; st.rhoL = rhoL;
                st.muG = thermo.viscosityGas(Tgk, yv);
                st.muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity,
                                                  Tlk, Pm, xs).value;
                st.sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension,
                                                    Tlk, Pm, xs).value;
                const scalar cG = rhoG / MV, cL = rhoL / ML;
                scalar ae0 = 0, hL0 = 0, dP0 = 0, ff0 = 0;
                scalar kG0 = 0, kL0 = 0, DG0 = 0, DL0 = 0;   // the key solute's films (heat analogy)
                scalar deltaL = 0.0;                         // the liquid film thickness D/k_L, the widest solute's
                scalar deltaA = 0.0, kLA = 0.0;              // the dissolved reactant's own film (C677 S1)
                for (int s = 0; s < ns; ++s)
                {
                    const std::size_t i = sol[s];
                    packed::SpeciatedBulkInterface::Effective eff;
                    if (reactive)
                    {
                        //  the secant's m from the cell's last bulk (lambda only; the row is set below)
                        K[i] = rcell[k].valid ? std::max(rcell[k].pStar_Pa, 1e-300)
                                                / (Pm * std::max(xl[i], 1.0e-7)) : 1.0e-12;
                    }
                    else if (spec)
                    {
                        //  the bulk of the cell, speciated at the last pass's mean liquid; seeded from
                        //  the cell above's answer of this pass (the neighbour), else this cell's last one
                        const packed::SpeciatedFilmState* nb =
                            (k > 0 && cellState[k - 1].valid) ? &cellState[k - 1]
                          : (cellState[k].valid ? &cellState[k] : nullptr);
                        std::ostringstream wh;
                        wh << "cell " << k + 1 << " of " << M << " (z = " << (k + 0.5) * dz << " m)";
                        packed::SpeciatedFilmState ns_ = ifc->evaluate(Tlk, xl, nb, wh.str());
                        const scalar wWater = (1.0 - xl[i]) * MW[iSolv]
                            / ((1.0 - xl[i]) * MW[iSolv] + xl[i] * MW[i]);
                        //  the film coefficients below need K only through lambda: use the secant
                        eff = ifc->effective(ns_, Pm, 1.0, rhoL, wWater);   // kL filled in below
                        cellState[k] = ns_;
                        K[i] = eff.m;
                    }
                    if (!(K[i] > 0.0) || !std::isfinite(K[i]))
                        throw std::runtime_error(who + "the K-value of " + thermo.comp(i).name()
                            + " is not finite and positive (" + std::to_string(K[i]) + ") at T = "
                            + std::to_string(T0) + " K, P = " + std::to_string(Pm * 1e-5)
                            + " bar; the Henry surface does not price it here.");
                    // D of the solute in the gas: Blanc over every other gas species present
                    scalar inv = 0.0, w = 0.0;
                    for (std::size_t j = 0; j < n; ++j)
                    {
                        if (j == i || !(yv[j] > 0.0)) continue;
                        inv += yv[j] / thermo.diffusivityGas(Tgk, Pm, i, j);
                        w += yv[j];
                    }
                    if (!(w > 0.0))
                        throw std::runtime_error(who + "no carrier gas to diffuse "
                            + thermo.comp(i).name() + " through.");
                    st.DG = w / inv;
                    st.DL = liquidProperty::soluteDiffusivity(thermo, Tlk, i, iSolv).value;
                    st.lambda = K[i] * Gt / Lt;
                    PackingBS::Result rb;
                    const PackingRBF::Result r = evalFilm(st, rb);
                    //  `hydraulics GPDC;` (C715 S4h): the pressure drop, the flood fraction
                    //  and the flood refusal are the GPDC's with the Kister-Gill flood drop.
                    PackingGPDC::Result rg;
                    if (pb.gpdc)
                    {
                        rg = PackingGPDC::evaluate(pb.Fp, st.UGs, st.ULs, st.rhoG, st.rhoL, st.muL);
                        if (rg.flooded)
                        {
                            std::ostringstream o;
                            o << who << "the packed bed FLOODS (GPDC, Kister-Gill: the capacity"
                                 " parameter C_P = " << rg.CP << " reaches its flood value " << rg.CPflood
                              << " at the flood pressure drop " << rg.dPflood << " Pa/m, flow parameter F_LV = "
                              << rg.FLV << ") at F = " << st.UGs * std::sqrt(rhoG) << " (m/s)(kg/m3)^0.5, u_G = "
                              << st.UGs << " m/s, P = " << Pm * 1.0e-5
                              << " bar.  Widen the column or lower the gas rate.";
                            throw std::runtime_error(o.str());
                        }
                    }
                    if (r.flooded)
                    {
                        std::ostringstream o;
                        if (bs)
                            o << who << "the packed bed FLOODS (Billet-Schultes: u_V = " << st.UGs
                              << " m/s >= the flooding point u_V,Fl = " << rb.uVFl
                              << " m/s; loading point " << rb.uVS << " m/s) at F = "
                              << st.UGs * std::sqrt(rhoG) << " (m/s)(kg/m3)^0.5, P = "
                              << Pm * 1.0e-5 << " bar.  Widen the column or lower the gas rate.";
                        else
                            o << who << "the packed bed FLOODS at F = " << st.UGs * std::sqrt(rhoG)
                              << " (m/s)(kg/m3)^0.5, P = " << Pm * 1.0e-5 << " bar.";
                        throw std::runtime_error(o.str());
                    }
                    const scalar ff = pb.gpdc ? rg.floodFraction : (bs ? rb.floodFraction : r.dP / pg.dPflood);
                    const scalar dPk = pb.gpdc ? rg.dP : r.dP;
                    if (pb.gpdc && s == 0) { flvMin = std::min(flvMin, rg.FLV); flvMax = std::max(flvMax, rg.FLV); }
                    if (s == 0) { ae0 = r.ae; hL0 = r.hL; dP0 = dPk; ff0 = ff;
                                  kG0 = r.kG; kL0 = r.kL; DG0 = st.DG; DL0 = st.DL;
                                  if (bs && rb.aboveLoading) { ++bsAbove; bed.above[k] = 1; }
                                  else bed.above[k] = 0; }
                    else if (!(r.ae == ae0 && r.hL == hL0 && dPk == dP0 && ff == ff0))
                        throw std::runtime_error(who + "INTERNAL: the hydraulics (a_e, holdup,"
                            " dP, flood fraction) differ between two solutes' correlation"
                            " evaluations: the correlation leaks a diffusivity into the"
                            " hydraulics.");
                    const std::size_t idx = static_cast<std::size_t>(k) * ns + s;
                    deltaL = std::max(deltaL, st.DL / r.kL);
                    if (s == sA) { deltaA = st.DL / r.kL; kLA = r.kL; }
                    bed.ae[idx] = r.ae; bed.kG[idx] = r.kG; bed.kL[idx] = r.kL;
                    bed.ky[idx] = cG * r.kG; bed.kx[idx] = cL * r.kL; bed.m[idx] = K[i];
                    if (reactive)
                    {
                        //  THE REACTIVE FILM at the cell's state.  After the first pass the state is
                        //  the kernel's own box means (yBar, xBar) of the last pass, so at the fixed
                        //  point W_k = -A_k J0(the kernel's state) exactly.
                        scalar ybar = yv[i], xbar = xl[i];
                        if (pass > 0) { ybar = bed.yBar[idx]; xbar = bed.xBar[idx]; }
                        sVector xc = xl;
                        const scalar denSc = 1.0 - xl[i];
                        const scalar sc = (denSc > 0.0) ? (1.0 - xbar) / denSc : 1.0;
                        for (std::size_t j = 0; j < n; ++j) xc[j] = (j == i) ? xbar : xl[j] * sc;
                        //  the gas-side drift of the kernel's row (1 under `limit dilute`)
                        scalar drift = 1.0;
                        if (highFluxFilm) drift = hfF[idx];
                        else if (!dilute && pass > 0)
                        {
                            scalar yb = 0.0, yi = 0.0;
                            for (int t = 0; t < ns; ++t) { yb += bed.yBar[k * ns + t]; yi += bed.yI[k * ns + t]; }
                            drift = 1.0 / (1.0 - 0.5 * (yb + yi));
                        }
                        packed::ReactiveFilmInterface::CellInput ci;
                        ci.T = Tlk; ci.xl = xc; ci.ybar = ybar; ci.cG = cG; ci.P = Pm;
                        ci.kG = r.kG * drift; ci.kL = r.kL; ci.ae = r.ae; ci.hL = r.hL;
                        ci.rhoL = rhoL; ci.DL = st.DL;
                        std::ostringstream wh;
                        wh << "cell " << k + 1 << " of " << M << " (z = " << (k + 0.5) * dz << " m)";
                        const packed::ReactiveCell* pv = rcell[k].valid ? &rcell[k]
                            : ((k > 0 && rcell[k - 1].valid) ? &rcell[k - 1] : nullptr);
                        rcell[k] = rfi->evaluate(ci, pv, wh.str());
                        const auto& rc = rcell[k];
                        //  the secant: m xbar = p*/P (the bulk's free species), and Ky such that
                        //  A Ky (m xbar - ybar) = -A J0 [kmol]; kx from 1/Ky = 1/(ky drift) + m/kx
                        const scalar xb = std::max(xbar, 1.0e-7);
                        const scalar mE = std::max(rc.pStar_Pa, 1e-300) / (Pm * xb);
                        const scalar drive = ybar - mE * xb;
                        const scalar kyd = bed.ky[idx] * drift;
                        scalar inv = (std::fabs(rc.J0) > 0.0 && std::fabs(drive) > 0.0)
                            ? drive / (rc.J0 * 1.0e-3) - 1.0 / kyd : 1.0e30;
                        if (!(inv > 1.0e-9 / kyd)) { inv = 1.0e-9 / kyd; ++rClamped; }
                        K[i] = mE; bed.m[idx] = mE;
                        bed.kx[idx] = mE / inv;
                        rArea[idx] = r.ae * A_T * dz;
                    }
                    else if (spec)
                    {
                        //  the physical film on the FREE species: m/kx = H_c / (P k_L rho_w)
                        const scalar wWater = (1.0 - xl[i]) * MW[iSolv]
                            / ((1.0 - xl[i]) * MW[iSolv] + xl[i] * MW[i]);
                        const auto e2 = ifc->effective(cellState[k], Pm, r.kL, rhoL, wWater);
                        bed.kx[idx] = e2.kx;
                    }
                    in.area[idx] = r.ae * A_T * dz;
                    in.ky[idx] = bed.ky[idx]; in.kx[idx] = bed.kx[idx]; in.m[idx] = K[i];
                }
                if (adiabatic)
                {
                    //  the solvent's own gas film (it crosses the gas film only: the liquid is
                    //  nearly pure solvent), Blanc diffusivity through everything else
                    if (!(K[iSolv] > 0.0) || !std::isfinite(K[iSolv]))
                        throw std::runtime_error(who + "the K-value of the solvent " + thermo.comp(iSolv).name()
                            + " is not finite and positive at T = " + std::to_string(Tlk) + " K.");
                    scalar inv = 0.0, w = 0.0;
                    for (std::size_t j = 0; j < n; ++j)
                    {
                        if (j == iSolv || !(yv[j] > 0.0)) continue;
                        inv += yv[j] / thermo.diffusivityGas(Tgk, Pm, iSolv, j);
                        w += yv[j];
                    }
                    if (!(w > 0.0))
                        throw std::runtime_error(who + "no carrier gas to diffuse the solvent through.");
                    PackingRBF::State sw = st;
                    sw.DG = w / inv; sw.lambda = K[iSolv] * Gt / Lt;
                    PackingBS::Result rbw;
                    const PackingRBF::Result rw = evalFilm(sw, rbw);
                    areaW[k] = rw.ae * A_T * dz;  kyW[k] = cG * rw.kG;
                    //  THE HEAT/MASS ANALOGY (the packing record's films, as RateBasedSegment does)
                    const scalar dT = 0.05;
                    const scalar cpV = (thermo.H_stream_formation(Tgk + dT, Pm, 1.0, yv)
                                      - thermo.H_stream_formation(Tgk - dT, Pm, 1.0, yv)) / (2.0 * dT);
                    const scalar cpL = (thermo.H_stream_formation(Tlk + dT, Pm, 0.0, xl)
                                      - thermo.H_stream_formation(Tlk - dT, Pm, 0.0, xl)) / (2.0 * dT);
                    const scalar lamG = thermo.thermalConductivityGas(Tgk, yv);
                    const scalar lamL = liquidProperty::evaluate(thermo,
                        liquidProperty::Property::thermalConductivity, Tlk, Pm, xs).value;
                    const packingRecord::FilmHeat fh = packingRecord::filmHeatCoefficients(
                        kG0, kL0, cG, cL, cpV, cpL, lamG, lamL, DG0, DL0);
                    gamV[k] = fh.hG * ae0 * A_T * dz / 1000.0;     // W/K -> kW/K
                    gamL[k] = fh.hL * ae0 * A_T * dz / 1000.0;
                }
                if (hasRx)
                {
                    //  THE BULK LIQUID (design 7b.3): the holdup less the film, h_L A_T dz - a_e A_T dz D/k_L.
                    //  Under `locus liquid;` D/k_L is the reactant's own, so film and bulk are the liquid it reacts in.
                    if (rxLiquid) deltaL = deltaA;
                    const scalar vCell = hL0 * A_T * dz, vFilm = ae0 * A_T * dz * deltaL;
                    bed.vBulk[k] = vCell - vFilm;
                    bed.filmShare[k] = (vCell > 0.0) ? vFilm / vCell : 1.0;
                    if (rxVolume && !(bed.vBulk[k] > 0.0))
                    {
                        std::ostringstream o;
                        o << who << "the bulk liquid of cell " << k + 1 << " of " << M << " is not positive: holdup "
                          << hL0 * A_T * dz << " m3 less the film a_e A_T dz D/k_L = " << vFilm << " m3 (film share "
                          << bed.filmShare[k] << ").  The film holds the whole liquid: a bulk reaction has no bulk.";
                        throw std::runtime_error(o.str());
                    }
                    if (sA >= 0)
                    {
                        const std::size_t qA = static_cast<std::size_t>(k) * ns + sA;
                        const scalar kp = -rx.nu[sol[sA]] * rateAtRef(xl, Tlk) / (cL * kRefFraction);
                        bed.kPrime[k] = kp;
                        bed.Ha[k] = std::sqrt(kp * deltaA / kLA);          // sqrt(k' D)/k_L, D = delta k_L
                        const packed::FilmCoefficients fc = packed::filmCoefficients(rxLiquid ? bed.Ha[k] : 0.0);
                        bed.filmA[k] = fc.a; bed.filmB[k] = fc.b;
                        //  the times the liquid crossing the cell would lose the reactant it carries
                        if (k == 0) Ltop = Lt;
                        bed.theta[k] = (kp * cL * bed.vBulk[k]
                                        + in.area[qA] * bed.kx[qA] * (fc.a * fc.a - fc.b * fc.b) / fc.a) / Lt;
                    }
                }
                newdP[k] = dP0;
                bed.flood[k] = ff0; bed.hold[k] = hL0;
                maxFlood = std::max(maxFlood, ff0);
            }
            //  A RICH LIQUID INLET LOST WITHIN ONE CELL.  The box mean is half the entering and half the
            //  leaving liquid, so a loss above 2 xbar L asks for a negative leaving flow, which no step of the
            //  Newton takes; a liquid that enters without the reactant has none to lose and stays positive.
            //  The loss is the reaction's theta and what the gas strips, A Ky' m (b/a)^2/L (LinearReactiveFilm).
            scalar lost0 = 0.0;
            if (sA >= 0 && lIn[sA] > 0.0)
            {
                const scalar ba = bed.filmB[0] / bed.filmA[0], mA = bed.m[sA];
                const scalar Kye = 1.0 / (1.0 / bed.ky[sA] + mA / (bed.filmA[0] * bed.kx[sA]));
                lost0 = bed.theta[0] + in.area[sA] * Kye * mA * ba * ba / Ltop;
            }
            if (lost0 > kThetaInlet)
            {
                const int need = 2 * static_cast<int>(std::ceil(1.02 * M * lost0 / kThetaInlet));
                std::ostringstream o;
                o << who << "the " << thermo.comp(sol[sA]).name() << " that enters with the liquid would be lost "
                  << std::fixed << std::setprecision(2) << lost0 << " times over in the first cell of " << M
                  << " (reaction theta " << bed.theta[0] << ", the rest stripped; k' " << std::scientific << std::setprecision(3) << bed.kPrime[0] << " 1/s): the cell's mean, half of what enters"
                     " and half of what leaves, holds below " << std::fixed << std::setprecision(1) << kThetaInlet
                  << ".  Declare `segments " << need << ";` (the bed is solved on half of them too), or feed a liquid free of it.";
                throw std::runtime_error(o.str());
            }
            // gas-side drift factor, frozen per pass, from the last pass's interface
            if (highFluxFilm)
            {
                if (adiabatic) in.highFlux = true;      // the rows carry the film; no drift
                else in.drift = hfF;
            }
            else if (!dilute)
            {
                in.drift.assign(N, 1.0);
                if (pass > 0)
                    for (int k = 0; k < M; ++k)
                    {
                        scalar yb = 0.0, yi = 0.0;
                        for (int s = 0; s < ns; ++s) { yb += bed.yBar[k * ns + s]; yi += bed.yI[k * ns + s]; }
                        const scalar yt = 0.5 * (yb + yi);
                        if (yt > kGasTransferLimit)
                            throw std::runtime_error(who + "the transferring fraction in the gas film reaches "
                                + std::to_string(yt) + " (> 0.5): the Ackermann regime, not in this model.");
                        for (int s = 0; s < ns; ++s) in.drift[k * ns + s] = 1.0 / (1.0 - yt);
                    }
            }
            scalar Pbar = 0.0;
            for (int k = 0; k <= M; ++k) Pbar += bed.P[k];
            Pbar /= (M + 1);
            if (adiabatic)
            {
                in.thermal = true;
                in.tol = 1.0e-10;   // the surface's own difference noise floors the scaled residual at ~2e-12
                in.gasInert = gasCarrier; in.liquidInert = liqCarrier;
                in.gasSolventInlet = gasSolvIn; in.liquidSolventInlet = liqSolvIn;
                in.gasInletT = T_gas; in.liquidInletT = T_liq;
                in.areaSolvent = areaW; in.kySolvent = kyW; in.gamV = gamV; in.gamL = gamL;
                in.driftSolvent.clear();
                if (!in.drift.empty())
                    for (int k = 0; k < M; ++k) in.driftSolvent.push_back(in.drift[static_cast<std::size_t>(k) * ns]);
                //  the package's own surface, the elements datum: gas at the bed's mean pressure
                //  (an ideal gas has no pressure term), liquid at the pressure it leaves at
                in.hGas = [&](double T, const std::vector<double>& z)
                { return thermo.H_stream_formation(T, Pbar, 1.0, pkgOf(z, gasShape)); };
                in.hLiq = [&](double T, const std::vector<double>& z)
                { return thermo.H_stream_formation(T, P_gas, 0.0, pkgOf(z, liqShape)); };
                in.hBarGas = [&](int i, double T)
                {
                    sVector u(n, 0.0); u[i < ns ? sol[i] : iSolv] = 1.0;
                    return thermo.H_stream_formation(T, Pbar, 1.0, u);
                };
                in.kValue = [&](int i, double T, const std::vector<double>& x)
                {
                    const sVector xp = pkgOf(x, liqShape);
                    return thermo.Kvec(T, Pbar, xp, xp)[i < ns ? sol[i] : iSolv];
                };
                if (hasRx)
                {
                    //  THE SOURCE (design 7b.2): S = nu r V_L,b (bulk) or nu r m_cat dz/Z (catalyst),
                    //  at the cell's box-mean liquid; the activity model is ideal here (the energy
                    //  keyword requires it), so a_i = x_i.  No energy term: the elements datum holds it.
                    const sVector ones(n, 1.0);
                    in.source = [&, ones, M](int k, double T, const std::vector<double>& xb, std::vector<double>& Sk)
                    {
                        const sVector xp = pkgOf(xb, liqShape);
                        const scalar r = columnReaction::rate(rx, thermo, xp, T, P_gas, ones);
                        const scalar xi = r * (rxVolume ? bed.vBulk[k] : rx.bedCatalystMass / M);
                        for (int q = 0; q < ns; ++q) Sk[q] = rx.nu[sol[q]] * xi;
                        Sk[ns] = rx.nu[iSolv] * xi;
                    };
                    if (rxLiquid)
                    {
                        in.filmSolute = sA; in.filmA = bed.filmA; in.filmB = bed.filmB;
                        in.filmNu.assign(ns + 1, 0.0);
                        for (int q = 0; q < ns; ++q) in.filmNu[q] = -rx.nu[sol[q]] / rx.nu[sol[sA]];
                        in.filmNu[ns] = -rx.nu[iSolv] / rx.nu[sol[sA]];
                    }
                }
            }
            if (highFluxFilm && !adiabatic) bed.filmFactor = hfF;
            sr = packed::solveSection(in);
            if (!sr.converged)
            {
                std::ostringstream o;
                o << who << "the section Newton did not converge (outer pass " << pass + 1 << ", M = " << M
                  << "): " << sr.message << "; scaled residual history";
                for (std::size_t i = 0; i < sr.newtonHistory.size(); ++i)
                    o << (i ? ", " : " ") << std::scientific << std::setprecision(2) << sr.newtonHistory[i];
                throw std::runtime_error(o.str());
            }
            bed.G = sr.G; bed.L = sr.L; bed.W = sr.W;
            bed.yBar = sr.yBar; bed.xBar = sr.xBar; bed.yI = sr.yI; bed.xI = sr.xI;
            bed.newtonIterations += sr.iterations;
            bed.residual = sr.residual;
            bed.passes = pass + 1;
            scalar dTchange = 0.0;
            if (adiabatic)
            {
                bed.TG = sr.TG; bed.TL = sr.TL; bed.TI = sr.TI;
                bed.GW = sr.GW; bed.LW = sr.LW; bed.WW = sr.WW;
                bed.hBarL = sr.hBarLiq;
                bed.phiMass = sr.phiMass; bed.phiHeat = sr.phiHeat;
                bed.S = sr.source;
                bed.filmExtent = sr.filmExtent;
                bed.soluteHeat.assign(static_cast<std::size_t>(M) * ns, 0.0);
                for (int k = 0; k < M; ++k)
                    for (int s = 0; s < ns; ++s)
                        bed.soluteHeat[static_cast<std::size_t>(k) * ns + s] = sr.W[static_cast<std::size_t>(k) * ns + s]
                            * (sr.hBarLiq[static_cast<std::size_t>(k) * (ns + 2) + s]
                               - in.hBarGas(s, sr.TI[k]));
                for (int k = 0; k < M; ++k)
                {
                    const scalar tgn = 0.5 * ((k + 1 < M ? sr.TG[k + 1] : T_gas) + sr.TG[k]);
                    const scalar tln = 0.5 * ((k > 0 ? sr.TL[k - 1] : T_liq) + sr.TL[k]);
                    dTchange = std::max(dTchange, std::max(std::fabs(tgn - TGm[k]), std::fabs(tln - TLm[k])));
                    TGm[k] = tgn; TLm[k] = tln;
                }
            }
            // convergence of the outer pass: the transfer and the pressure profile
            scalar sumW = 0.0;
            for (std::size_t q = 0; q < N; ++q) sumW += std::fabs(bed.W[q]);
            scalar dPchange = 0.0;
            for (int k = 0; k < M; ++k) dPchange = std::max(dPchange, std::fabs(newdP[k] - bed.dP[k]) * dz);
            bed.dP = newdP;
            if (pass > 0 && lastW.size() == N)
            {
                scalar d = 0.0;
                for (std::size_t q = 0; q < N; ++q) d = std::max(d, std::fabs(bed.W[q] - lastW[q]));
                const scalar scale = std::max(sumW, 1.0e-300);
                bed.outerResidual = d / scale; bed.outerDP = dPchange / P_gas; bed.outerDT = dTchange;
                if (d / scale < 1.0e-10 && dPchange < 1.0e-6 * P_gas && dTchange < 1.0e-7) { bed.capHit = false; break; }
                bed.capHit = (pass + 1 == maxPass);
            }
            lastW = bed.W;
        }
        for (int k = M - 1; k >= 0; --k) bed.P[k] = bed.P[k + 1] - bed.dP[k] * dz;
        return bed;
    };

    // ---- the bed on M/2 and M; the Richardson estimate --------------------
    const auto wallStart = std::chrono::steady_clock::now();
    const Bed half = solveBed(Mdecl / 2);
    const Bed bed = solveBed(Mdecl);
    const scalar wallSeconds = std::chrono::duration<double>(
        std::chrono::steady_clock::now() - wallStart).count();
    const int M = Mdecl;
    const scalar dz = Hbed / M;
    const int aboveCells = bsAbove;
    const scalar Ptop = bed.P[0];
    if (P_liq < Ptop)
        throw std::runtime_error(who + "the liquid inlet pressure " + std::to_string(P_liq * 1e-5)
            + " bar is below the pressure at the top of the bed " + std::to_string(Ptop * 1e-5)
            + " bar (the gas inlet pressure less the bed's pressure drop): the liquid cannot"
            " enter.  Pump it.");
    scalar discErr = 0.0;
    for (int s = 0; s < ns; ++s)
    {
        const scalar tr = std::fabs(gIn[s] - bed.G[s]);
        if (!(tr > 1.0e-14 * std::max(gIn[s], 1.0e-300))) continue;
        discErr = std::max(discErr, std::fabs(bed.G[s] - half.G[s]) / 3.0 / tr);
    }
    //  THE OUTER ITERATION'S CAP IS NEVER SILENT.  A bed that ran its maxPass (40) passes without
    //  meeting the pass test (transfer change < 1e-10 of the transfer, pressure < 1e-6, temperature
    //  < 1e-7 K) is ACCEPTED only when the unit's own criterion holds: the last pass moved the
    //  transfer by less than kCapAccept of it and, on a reactive package, the column's transfer is
    //  the film's (W vs A J0 inside its 1e-6 bound, checked below); otherwise it is REFUSED by name.
    constexpr scalar kCapAccept = 1.0e-6;
    for (const Bed* bp : {&half, &bed})
        if (bp->capHit && !(bp->outerResidual < kCapAccept && bp->outerDP < kCapAccept && bp->outerDT < 1.0e-5))
            throw std::runtime_error(who + "the outer iteration (transfer, pressure, temperature) did not converge in "
                + std::to_string(bp->passes) + " passes at M = " + std::to_string(bp->M) + ": last change of the transfer "
                + std::to_string(bp->outerResidual) + " of its sum (accepted below " + std::to_string(kCapAccept)
                + "), pressure profile " + std::to_string(bp->outerDP) + ", temperature "
                + std::to_string(bp->outerDT) + " K.  Declare more `segments` or lighten the case.");
    if (discErr > rateBased::maxDiscretisationError)
    {
        const int need = static_cast<int>(std::ceil(M * std::sqrt(discErr / rateBased::maxDiscretisationError))) + 1;
        std::ostringstream o;
        o << who << "the discretisation error estimate " << discErr << " (|y_out(M) - y_out(M/2)|/3"
          << " relative to the transferred amount, M = " << M << ") exceeds "
          << rateBased::maxDiscretisationError << "; declare `segments " << need + (need % 2) << ";` or more.";
        throw std::runtime_error(o.str());
    }

    //  THE EXTENT PER CELL (R1b), read back from the kernel's own source S = nu xi
    std::size_t iRef = 0;
    scalar xiTot = 0.0;
    std::vector<scalar> xiCell;
    scalar filmTot = 0.0, bulkTot = 0.0;             // of the dissolved reactant, kmol/s (locus liquid)
    if (hasRx)
    {
        for (std::size_t i = 0; i < n; ++i) if (std::fabs(rx.nu[i]) > std::fabs(rx.nu[iRef])) iRef = i;
        const int qRef = (iRef == iSolv) ? ns
            : static_cast<int>(std::find(sol.begin(), sol.end(), iRef) - sol.begin());
        xiCell.assign(M, 0.0);
        for (int k = 0; k < M; ++k)
        {
            xiCell[k] = bed.S.empty() ? 0.0 : bed.S[static_cast<std::size_t>(k) * (ns + 1) + qRef] / rx.nu[iRef];
            if (rxLiquid)
            {
                bulkTot -= rx.nu[sol[sA]] * xiCell[k];
                filmTot += bed.filmExtent[k];
                xiCell[k] += bed.filmExtent[k] / -rx.nu[sol[sA]];
            }
            xiTot += xiCell[k];
        }
    }

    // ---- the faces, the outlets: ONE value each ---------------------------
    //  The component flows of the gas leaving cell k (upward) and of the liquid
    //  leaving it (downward), summed in the package's component order: the
    //  outlet streams and the profile read THESE, so the stream table equals
    //  the profile ends to the bit.
    auto gasFlows = [&](int k)
    { sVector g = gasInertFlow; for (int s = 0; s < ns; ++s) g[sol[s]] = bed.G[static_cast<std::size_t>(k) * ns + s];
      if (adiabatic) g[iSolv] = bed.GW[k];
      return g; };
    auto liqFlows = [&](int k)
    { sVector l = liqInertFlow; for (int s = 0; s < ns; ++s) l[sol[s]] = bed.L[static_cast<std::size_t>(k) * ns + s];
      if (adiabatic) l[iSolv] = bed.LW[k];
      return l; };
    auto total = [&](const sVector& f) { scalar t = 0.0; for (std::size_t i = 0; i < n; ++i) t += f[i]; return t; };
    const sVector gasOut = gasFlows(0), liqOut = liqFlows(M - 1);
    const scalar V_out = total(gasOut), L_out = total(liqOut);
    sVector y_out(n), x_out(n);
    for (std::size_t i = 0; i < n; ++i) { y_out[i] = gasOut[i] / V_out; x_out[i] = liqOut[i] / L_out; }
    for (auto i : sol)
        if (x_out[i] > kLiquidDiluteLimit) refuseLiquid(x_out[i], i, "liquid outlet");

    produced_.clear();
    //  THE OUTLETS ARE THE BED'S PHASES, DECLARED (C738).  The kernel carries
    //  a bulk gas and a bulk liquid joined by a transfer law, not an
    //  equilibrium: the gas leaving the top has been humidified by a liquid
    //  that can be warmer than it, so it can leave AT or just past its own
    //  dew point.  Unpinned, the energy report re-flashed packedAbsorber07's
    //  gas outlet (323.57 K, y_water 0.0972, methyl acetate 0.0203) to
    //  V/F = 0.999894 and priced the 1.2e-6 kmol/s of mist it found:
    //  -0.0521 kW against a bed whose own four streams close to 1e-10 kW --
    //  one stream, two enthalpies.  The bed's statement is a vapour and a
    //  liquid; a declaration is never re-solved (as the evaporator's and the
    //  partial condenser's).  What the package's equilibrium would condense
    //  is ANNOUNCED below (gasOut_mistFraction, gasOut_mistHeat_kW), not
    //  priced as a second state of the same stream.
    ProcessStream go; go.name = "gasOut"; go.F = V_out; go.T = adiabatic ? bed.TG[0] : T0; go.P = Ptop; go.z = y_out; go.vf = 1.0;
    go.phasePinned = true;
    ProcessStream lo; lo.name = "liquidOut"; lo.F = L_out; lo.T = adiabatic ? bed.TL[M - 1] : T0; lo.P = P_gas; lo.z = x_out; lo.vf = 0.0;
    lo.phasePinned = true;
    produced_.push_back(go); produced_.push_back(lo);

    // ---- STAGES AND THE LIQUID FILM'S SHARE (C755 R9) -----------------------
    //  Per cell and solute, on the state the kernel closed: lambda = m G/L on the box-mean totals;
    //  the film heights H_G = G dz (yI - ybar)/W (the gas film as it acted, drift or high flux
    //  included) and H_L = L dz/(A kx); dN = (y_below - y_above)/(ybar - m xbar).  The mole
    //  fractions are on the gas's OWN total, the solvent it evaporated included, so they are the
    //  profile's and the stream table's.  TransferUnits.H holds the arithmetic.
    std::vector<transferUnits::BedStages> stages(ns);
    std::vector<int> gasFilmAgainst(ns, 0);     // cells where W crosses the gas film against yI - ybar
    std::vector<scalar> lamCell(static_cast<std::size_t>(M) * ns, 0.0), shareCell(lamCell);
    {
        std::vector<scalar> Gf(M + 1, V_in), Lf(M + 1, L_in);     // face totals (frozen under `limit dilute`)
        if (!dilute)
            for (int k = 0; k < M; ++k) { Gf[k] = total(gasFlows(k)); Lf[k + 1] = total(liqFlows(k)); }
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s)
            {
                const std::size_t q = static_cast<std::size_t>(k) * ns + s;
                const scalar Gk = 0.5 * (Gf[k] + Gf[k + 1]), Lk = 0.5 * (Lf[k] + Lf[k + 1]);
                const scalar yBelow = ((k + 1 < M) ? bed.G[q + ns] : gIn[s]) / Gf[k + 1];
                const scalar yAbove = bed.G[q] / Gf[k];
                const scalar drive = bed.yBar[q] - bed.m[q] * bed.xBar[q];
                const scalar lam = bed.m[q] * Gk / Lk;
                lamCell[q] = lam;
                if (!(std::fabs(drive) > 0.0) || !(std::fabs(bed.W[q]) > 0.0)) continue;
                const scalar HG = Gk * dz * (bed.yI[q] - bed.yBar[q]) / bed.W[q];
                const scalar HL = Lk / (bed.ae[q] * A_T * bed.kx[q]
                                        * ((rxLiquid && s == sA) ? bed.filmA[k] : 1.0));   // the reacting film's a kx
                if (HG < 0.0) { ++gasFilmAgainst[s]; continue; }
                stages[s].add(HG, HL, lam, (yBelow - yAbove) / drive);
                shareCell[q] = transferUnits::heights(HG, HL, lam).liquidShare;
            }
    }

    // ---- profile (faces: gas leaving cell k up, liquid leaving cell k down) -
    UnitProfile prof;
    prof.xAxis = "z_m";
    std::vector<scalar> zc(M), Pc(M), ffc(M), hc(M);
    for (int k = 0; k < M; ++k) { zc[k] = (k + 0.5) * dz; Pc[k] = 0.5 * (bed.P[k] + bed.P[k + 1]);
                                  ffc[k] = bed.flood[k]; hc[k] = bed.hold[k]; }
    prof.columns["z_m"] = zc;
    prof.columns["P_Pa"] = Pc;
    prof.columns["floodFraction"] = ffc;
    prof.columns["holdup"] = hc;
    {
        std::vector<scalar> Gt(M, 0.0), Lt(M, 0.0);
        std::vector<sVector> gk(M), lk(M);
        for (int k = 0; k < M; ++k) { gk[k] = gasFlows(k); lk[k] = liqFlows(k); Gt[k] = total(gk[k]); Lt[k] = total(lk[k]); }
        prof.columns["gasFlow_kmol_s"] = Gt;
        prof.columns["liquidFlow_kmol_s"] = Lt;
        for (int s = 0; s < ns; ++s)
        {
            const std::string nm = thermo.comp(sol[s]).name();
            std::vector<scalar> y(M), x(M), yI(M), xI(M), W(M), ae(M), ky(M), kx(M), m(M);
            for (int k = 0; k < M; ++k)
            {
                const std::size_t q = static_cast<std::size_t>(k) * ns + s;
                y[k] = gk[k][sol[s]] / Gt[k]; x[k] = lk[k][sol[s]] / Lt[k];
                yI[k] = bed.yI[q]; xI[k] = bed.xI[q]; W[k] = bed.W[q];
                ae[k] = bed.ae[q]; ky[k] = bed.ky[q]; kx[k] = bed.kx[q]; m[k] = bed.m[q];
            }
            prof.columns["y_" + nm] = y;      prof.columns["x_" + nm] = x;
            prof.columns["yI_" + nm] = yI;    prof.columns["xI_" + nm] = xI;
            prof.columns["W_" + nm + "_kmol_s"] = W;
            prof.columns["ae_" + nm] = ae;
            prof.columns["ky_" + nm] = ky;    prof.columns["kx_" + nm] = kx;
            prof.columns["m_" + nm] = m;
            std::vector<scalar> lam(M), share(M);
            for (int k = 0; k < M; ++k)
            { lam[k] = lamCell[static_cast<std::size_t>(k) * ns + s]; share[k] = shareCell[static_cast<std::size_t>(k) * ns + s]; }
            prof.columns["lambda_" + nm] = lam;
            prof.columns["liquidResistanceShare_" + nm] = share;
        }
    }
    if (adiabatic)
    {
        prof.columns["T_G_K"] = bed.TG;      // the gas leaving the cell upward
        prof.columns["T_L_K"] = bed.TL;      // the liquid leaving the cell downward
        prof.columns["T_I_K"] = bed.TI;
        prof.columns["W_" + thermo.comp(iSolv).name() + "_kmol_s"] = bed.WW;   // + = evaporation
        std::vector<scalar> qs(M, 0.0);
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s) qs[k] += bed.soluteHeat[static_cast<std::size_t>(k) * ns + s];
        prof.columns["heatOfAbsorption_kW"] = qs;
        if (hasRx)
        {
            prof.columns["reactionExtent_kmol_s"] = xiCell;
            prof.columns["bulkLiquid_m3"] = bed.vBulk;
            prof.columns["filmShare"] = bed.filmShare;
            if (sA >= 0)
            {
                prof.columns["kPrime_1_s"] = bed.kPrime;
                prof.columns["Ha"] = bed.Ha;
                prof.columns["theta"] = bed.theta;
            }
            if (rxLiquid)
            {
                //  THE REACTING FILM (C677 S1): a, b, the flux into it at the interface, the flux out of it
                //  into the bulk (negative: the bulk feeds the film), and where the reactant went
                const std::string nm = thermo.comp(sol[sA]).name();
                std::vector<scalar> n0(M), nd(M), xb(M);
                for (int k = 0; k < M; ++k)
                {
                    const std::size_t q = static_cast<std::size_t>(k) * ns + sA;
                    const scalar A = bed.ae[q] * A_T * dz;
                    n0[k] = -bed.W[q] / A;
                    nd[k] = n0[k] - bed.filmExtent[k] / A;
                    xb[k] = -rx.nu[sol[sA]] * xiCell[k] - bed.filmExtent[k];
                }
                prof.columns["filmEnhancement_" + nm] = bed.filmA;
                prof.columns["filmB_" + nm] = bed.filmB;
                prof.columns["N0_" + nm + "_kmol_m2_s"] = n0;
                prof.columns["Ndelta_" + nm + "_kmol_m2_s"] = nd;
                prof.columns["filmConsumed_" + nm + "_kmol_s"] = bed.filmExtent;
                prof.columns["bulkConsumed_" + nm + "_kmol_s"] = xb;
            }
        }   // solutes only; the solvent's latent heat is in W_solvent
    }
    //  THE REACTIVE FILM, per cell (C715 E1b): the film's numbers, the bookkeeping W = -A J0 and
    //  the APPARENT element closure of every cell's flows (design 7.3.6).
    scalar rConsistency = 0.0, rCellClosure = 0.0;
    std::vector<int> filmCells;                              // the cells whose film is published
    scalar filmFluxGap = 0.0, filmReactedMin = 0.0;
    std::string rCellClosureElement;
    if (reactive)
    {
        const std::string nm = thermo.comp(sol[0]).name();
        std::vector<scalar> Ha(M), Da(M), E(M), kf(M), J0(M), pH(M), Ic(M), ps(M), cS(M), cHs(M), cA(M), mf(M);
        std::vector<std::map<std::string, scalar>> atoms(n);
        for (std::size_t i = 0; i < n; ++i)
        {
            const FormulaIdentity id = parseFormulaIdentity(thermo.comp(i).formula());
            if (!id.parsed)
                throw std::runtime_error(who + "the cell element closure cannot read the formula of '"
                    + thermo.comp(i).name() + "' (" + id.reason + ").");
            atoms[i] = id.atoms;
        }
        scalar Wmax = 0.0;
        for (int k = 0; k < M; ++k) Wmax = std::max(Wmax, std::fabs(bed.W[static_cast<std::size_t>(k) * ns]));
        for (int k = 0; k < M; ++k)
        {
            const auto& c = rcell[k];
            Ha[k] = c.Ha; Da[k] = c.Da_b; E[k] = c.E; kf[k] = c.kf; J0[k] = c.J0; pH[k] = c.pH; Ic[k] = c.I;
            ps[k] = c.pStar_Pa; cS[k] = c.closure.heavy; cHs[k] = c.closure.H; mf[k] = c.mFree;
            const std::size_t q = static_cast<std::size_t>(k) * ns;
            {
                const scalar gapW = std::fabs(bed.W[q] + rArea[q] * c.J0 * 1.0e-3);
                rConsistency = std::max(rConsistency, (Wmax > 0.0) ? gapW / Wmax : gapW);
            }
            //  the cell's apparent element balance: gas from below + liquid from above = out
            sVector gIn_k = (k + 1 < M) ? gasFlows(k + 1) : sVector(n, 0.0);
            if (k + 1 == M) for (std::size_t i = 0; i < n; ++i) gIn_k[i] = V_in * y_in[i];
            sVector lIn_k = (k > 0) ? liqFlows(k - 1) : sVector(n, 0.0);
            if (k == 0) for (std::size_t i = 0; i < n; ++i) lIn_k[i] = L_in * x_in[i];
            const sVector gO = gasFlows(k), lO = liqFlows(k);
            std::map<std::string, scalar> inE, dE;
            for (std::size_t i = 0; i < n; ++i)
                for (const auto& [e, a] : atoms[i])
                {
                    inE[e] += a * (gIn_k[i] + lIn_k[i]);
                    dE[e]  += a * (gIn_k[i] + lIn_k[i] - gO[i] - lO[i]);
                }
            scalar worstK = 0.0;
            for (const auto& [e, t] : inE)
            {
                if (!(t > 0.0)) continue;
                const scalar r = std::fabs(dE[e]) / t;
                if (r > worstK) worstK = r;
                if (r >= rCellClosure) { rCellClosure = r; rCellClosureElement = e; }
            }
            cA[k] = worstK;
        }
        prof.columns["Ha"] = Ha;
        prof.columns["Da_b"] = Da;
        prof.columns["E_" + nm] = E;
        prof.columns["kf_m3_mol_s"] = kf;
        prof.columns["J0_" + nm + "_mol_m2_s"] = J0;
        prof.columns["pH_bulk"] = pH;
        prof.columns["I_bulk_mol_kg"] = Ic;
        prof.columns["pStar_" + nm + "_Pa"] = ps;
        prof.columns["m_free_" + nm + "_mol_kg"] = mf;
        prof.columns["closureSpeciation_cell"] = cS;
        prof.columns["closureSpeciationH_cell"] = cHs;
        prof.columns["closureApparent_cell"] = cA;

        //  THE FILM ITSELF (C677 S0b): the film solve that gave cell k its J0, node by node, for the
        //  cell at the top, the middle and the bottom of the bed, as the side table filmProfile.csv.
        //  Its first row (s = 0) is the interface and its last (s = delta) the bulk, so p*_s(0) = yI P
        //  and p*_s(delta), pH, I are the numbers of that cell's row in profile.csv.
        const std::string held = rfi->dissolvedSpecies();
        UnitSideTable ft;
        ft.name = "filmProfile";
        ft.xAxis = "s_over_delta";
        filmCells = { 0, M / 2, M - 1 };
        for (int k : filmCells)
        {
            const auto& c = rcell[k];
            const auto& f = c.film;
            for (std::size_t p = 0; p < f.nodes.size(); ++p)
            {
                const auto& nd = f.nodes[p];
                ft.columns["s_over_delta"].push_back(f.s[p] / f.delta);
                ft.columns["s_m"].push_back(f.s[p]);
                ft.columns["z_m"].push_back(zc[k]);
                ft.columns["pH"].push_back(nd.pH);
                ft.columns["I_mol_kg"].push_back(nd.I);
                ft.columns["potential_F_RT"].push_back(f.x[p].back());
                ft.columns["rate_" + held + "_mol_m3_s"].push_back(f.rate[p][0]);
                scalar aHeld = 0.0;
                for (const auto& sp : f.species)
                {
                    scalar mi = 0.0;
                    for (const auto& r : nd.rows)
                        if (r.name == sp) { mi = r.molality; if (sp == held) aHeld = r.activity; }
                    ft.columns["c_" + sp + "_mol_m3"].push_back(mi * c.kgwPerM3);
                }
                ft.columns["pStar_" + nm + "_Pa"].push_back(c.pStarPerActivity * aHeld);
            }
        }
        prof.sideTables.push_back(std::move(ft));

        //  Every cell's film, checked on what the table shows: Fick's law on the profile of the
        //  dissolved (uncharged) gas, -D dc/ds between two nodes, against J0 less what the rate
        //  column consumed above that face.  And the part of J0 that reacts before the bulk.
        std::vector<scalar> reacted(M, 0.0);
        filmReactedMin = 1.0e300;
        for (int k = 0; k < M; ++k)
        {
            const auto& c = rcell[k];
            const auto& f = c.film;
            const scalar D = c.D.at(held);
            std::vector<scalar> ch(f.nodes.size(), 0.0);
            for (std::size_t p = 0; p < f.nodes.size(); ++p)
                for (const auto& r : f.nodes[p].rows) if (r.name == held) ch[p] = r.molality * c.kgwPerM3;
            scalar left = f.J0;
            for (std::size_t p = 0; p + 1 < f.nodes.size(); ++p)
            {
                const scalar V = 0.5 * (f.s[p + 1] - (p > 0 ? f.s[p - 1] : f.s[0]));   // the node's own slab
                left -= V * f.rate[p][0];
                const scalar fick = D * (ch[p] - ch[p + 1]) / (f.s[p + 1] - f.s[p]);
                if (f.J0 != 0.0) filmFluxGap = std::max(filmFluxGap, std::fabs(fick - left) / std::fabs(f.J0));
            }
            if (f.J0 != 0.0) reacted[k] = f.consumed[0] / f.J0;
            filmReactedMin = std::min(filmReactedMin, reacted[k]);
        }
        prof.columns["filmReactedShare_" + nm] = reacted;
    }
    if (spec && !reactive)
    {
        //  the bulk of every cell, speciated (the last bed solve's states)
        const std::string nm = thermo.comp(sol[0]).name();
        std::vector<scalar> ff(M), pH(M), Ic(M), ps(M), hc(M), cN(M), cH(M), mf(M);
        for (int k = 0; k < M; ++k)
        {
            const auto& c = cellState[k];
            ff[k] = c.freeFraction; pH[k] = c.pH; Ic[k] = c.I; ps[k] = c.pStar_Pa; hc[k] = c.Hc;
            cN[k] = c.closureN; cH[k] = c.closureH; mf[k] = c.mFree;
        }
        prof.columns["freeFraction_" + nm] = ff;
        prof.columns["m_free_" + nm + "_mol_kg"] = mf;
        prof.columns["pH_bulk"] = pH;
        prof.columns["I_bulk_mol_kg"] = Ic;
        prof.columns["pStar_" + nm + "_Pa"] = ps;
        prof.columns["Hc_" + nm + "_Pa_kg_mol"] = hc;
        prof.columns["closureN_cell"] = cN;
        prof.columns["closureH_cell"] = cH;
    }
    profile_ = prof;

    // ---- KPIs: closures per species, recovery, transfer units -------------
    kpis_.clear();
    kpis_["height_m"] = Hbed; kpis_["diameter_m"] = Dcol; kpis_["segments"] = M;
    kpis_["T_K"] = T0; kpis_["P_gasIn_Pa"] = P_gas; kpis_["P_gasOut_Pa"] = Ptop;
    kpis_["dP_bed_Pa"] = P_gas - Ptop;
    kpis_["V_in"] = V_in; kpis_["L_in"] = L_in; kpis_["F_gasOut"] = V_out; kpis_["F_liquidOut"] = L_out;
    kpis_["L_over_V"] = L_in / V_in;
    kpis_["cellsAboveLoading"] = aboveCells;
    kpis_["floodFraction_max"] = maxFlood;
    kpis_["discretisationError"] = discErr;
    kpis_["outerPasses"] = bed.passes;
    kpis_["outerPassCapHit"] = bed.capHit ? 1.0 : 0.0;
    kpis_["outerLastChange"] = bed.outerResidual;
    kpis_["sectionResidual_kmol_s"] = bed.residual;
    scalar worst = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar in = V_in * y_in[i] + L_in * x_in[i] + (hasRx ? rx.nu[i] * xiTot : 0.0);
        const scalar out = gasOut[i] + liqOut[i];
        const scalar c = (in > 0.0) ? std::fabs(in - out) / in : std::fabs(out);
        kpis_["closure_" + thermo.comp(i).name()] = c;
        worst = std::max(worst, c);
    }
    kpis_["closure_max"] = worst;
    if (hasRx)
    {
        //  THE REACTION'S BOOKS (design 7b.5): the extent, the catalyst the cells hold (sums to the
        //  declared mass), the bulk volume and its film share, and the ELEMENT closure of every cell
        //  (gas and liquid in, less out, in atoms) and of the bed's boundary, relative to the atom flow.
        kpis_["reactionExtent_kmol_s"] = xiTot;
        if (rx.locus == columnInternal::ReactionLocus::catalyst)
        {
            scalar mSum = 0.0;
            for (int k = 0; k < M; ++k) mSum += rx.bedCatalystMass / M;
            kpis_["catalystMass_kg"] = rx.bedCatalystMass;
            kpis_["catalystMass_cellSum_rel"] = std::fabs(mSum - rx.bedCatalystMass) / rx.bedCatalystMass;
        }
        scalar vb = 0.0, fsMax = 0.0;
        for (int k = 0; k < M; ++k) { vb += bed.vBulk[k]; fsMax = std::max(fsMax, bed.filmShare[k]); }
        kpis_["bulkLiquid_m3"] = vb;
        kpis_["filmShare_max"] = fsMax;
        if (sA >= 0)
        {
            //  the regime by cell count: slow (Ha < 0.3), intermediate, fast (Ha > 3)
            scalar haMin = 1.0e300, haMax = 0.0, thMax = 0.0;
            int slow = 0, fast = 0, over = 0;
            for (int k = 0; k < M; ++k)
            {
                haMin = std::min(haMin, bed.Ha[k]); haMax = std::max(haMax, bed.Ha[k]); thMax = std::max(thMax, bed.theta[k]);
                slow += (bed.Ha[k] < 0.3); fast += (bed.Ha[k] > 3.0); over += (bed.theta[k] > 2.0);
            }
            kpis_["Ha_min"] = haMin; kpis_["Ha_max"] = haMax; kpis_["theta_max"] = thMax;
            kpis_["cells_Ha_below_0p3"] = slow; kpis_["cells_Ha_0p3_to_3"] = M - slow - fast; kpis_["cells_Ha_above_3"] = fast;
            kpis_["cells_theta_above_2"] = over;
        }
        if (rxLiquid)
        {
            const std::string nm = thermo.comp(sol[sA]).name();
            scalar vf = 0.0, held = 0.0, absorbed = 0.0;
            int feeds = 0;
            for (int k = 0; k < M; ++k)
            {
                const std::size_t q = static_cast<std::size_t>(k) * ns + sA;
                held += bed.hold[k] * A_T * dz; vf += bed.filmShare[k] * bed.hold[k] * A_T * dz;
                absorbed -= bed.W[q];
                feeds += (bed.filmExtent[k] > -bed.W[q]);      // N_delta < 0
            }
            kpis_["filmLiquid_m3"] = vf;
            kpis_["liquidVolume_filmPlusBulk_rel"] = std::fabs(vf + vb - held) / held;
            kpis_["filmConsumed_" + nm + "_kmol_s"] = filmTot;
            kpis_["bulkConsumed_" + nm + "_kmol_s"] = bulkTot;
            kpis_["filmConsumedShare_" + nm] = (filmTot + bulkTot > 0.0) ? filmTot / (filmTot + bulkTot) : 0.0;
            kpis_["cells_bulkFeedsFilm"] = feeds;
            const scalar brought = absorbed + lIn[sA] - bed.L[static_cast<std::size_t>(M - 1) * ns + sA];
            const scalar fed  = std::fabs(absorbed) + lIn[sA];
            const scalar gap  = std::fabs(brought - filmTot - bulkTot);
            kpis_["reactantClosure_" + nm] = (fed > 0.0) ? gap / fed : gap;   // nothing fed: the gap itself
            if (kpis_["reactantClosure_" + nm] > 1.0e-9)
                throw std::runtime_error(who + "what the film and the bulk consume of " + nm + " is not what the bed took: relative gap "
                    + std::to_string(kpis_["reactantClosure_" + nm]) + " (tolerance 1e-9).");
        }
        std::vector<std::map<std::string, scalar>> atoms(n);
        for (std::size_t i = 0; i < n; ++i)
        {
            const ElementComposition ec = parseElementalFormula(thermo.comp(i).formula());
            if (ec.available) atoms[i] = ec.atoms;
        }
        auto atomsOf = [&](const sVector& f)
        {
            std::map<std::string, scalar> a;
            for (std::size_t i = 0; i < n; ++i) for (const auto& [e, c] : atoms[i]) a[e] += f[i] * c;
            return a;
        };
        const sVector gBottom = [&]{ sVector g(n); for (std::size_t i = 0; i < n; ++i) g[i] = V_in * y_in[i]; return g; }();
        const sVector lTop = [&]{ sVector l(n); for (std::size_t i = 0; i < n; ++i) l[i] = L_in * x_in[i]; return l; }();
        scalar cellMax = 0.0;
        for (int k = 0; k < M; ++k)
        {
            const sVector gi = (k + 1 < M) ? gasFlows(k + 1) : gBottom, li = (k > 0) ? liqFlows(k - 1) : lTop;
            auto ai = atomsOf(gi), aL = atomsOf(li), ao = atomsOf(gasFlows(k)), aLo = atomsOf(liqFlows(k));
            for (const auto& [e, v] : aL) ai[e] += 0.0 * v;   // the union of the elements
            for (auto& [e, v] : ai)
            {
                const scalar inE = v + aL[e], outE = ao[e] + aLo[e];
                if (inE > 0.0) cellMax = std::max(cellMax, std::fabs(inE - outE) / inE);
            }
        }
        scalar bndMax = 0.0;
        {
            auto ai = atomsOf(gBottom), aL = atomsOf(lTop), ao = atomsOf(gasOut), aLo = atomsOf(liqOut);
            for (const auto& [e, v] : aL) ai[e] += 0.0 * v;   // the union of the elements
            for (auto& [e, v] : ai)
            {
                const scalar inE = v + aL[e], outE = ao[e] + aLo[e];
                if (inE > 0.0) bndMax = std::max(bndMax, std::fabs(inE - outE) / inE);
            }
        }
        kpis_["elementClosure_cellMax"] = cellMax;
        kpis_["elementClosure_boundary"] = bndMax;
        if (cellMax > 1.0e-9 || bndMax > 1.0e-9)
            throw std::runtime_error(who + "the element closure of the reacting bed fails: cell "
                + std::to_string(cellMax) + ", boundary " + std::to_string(bndMax) + " (tolerance 1e-9).");
    }
    if (reactive)
    {
        scalar haMin = 1e300, haMax = 0.0, daMin = 1e300, eMin = 1e300, eMax = 0.0, imax = 0.0, cS = 0.0, cH = 0.0;
        std::string cSel;
        for (int k = 0; k < M; ++k)
        {
            const auto& c = rcell[k];
            haMin = std::min(haMin, c.Ha); haMax = std::max(haMax, c.Ha); daMin = std::min(daMin, c.Da_b);
            eMin = std::min(eMin, c.E); eMax = std::max(eMax, c.E); imax = std::max(imax, c.I);
            if (c.closure.heavy >= cS) { cS = c.closure.heavy; cSel = c.closure.heavyElement; }
            cH = std::max(cH, c.closure.H);
        }
        kpis_["Ha_min"] = haMin; kpis_["Ha_max"] = haMax; kpis_["Da_b_min"] = daMin;
        kpis_["E_min"] = eMin; kpis_["E_max"] = eMax; kpis_["I_bulk_max_mol_kg"] = imax;
        kpis_["elementClosure_speciation_cellMax"] = cS;
        kpis_["elementClosure_speciationH_cellMax"] = cH;
        kpis_["elementClosure_apparent_cellMax"] = rCellClosure;
        kpis_["W_vs_AJ0_max"] = rConsistency;
        kpis_["secantFloorCells"] = rClamped;
        kpis_["filmReactedShare_min"] = filmReactedMin;
        kpis_["filmProfile_fluxGap_max"] = filmFluxGap;
        constexpr scalar kFilmFluxTol = 1.0e-6;              // of J0; the film's Newton leaves about 1e-10
        if (filmFluxGap > kFilmFluxTol)
            throw std::runtime_error(who + "the film's own profile does not carry its flux: max |-D dc/ds - (J0 - reacted above)|"
                " / J0 = " + std::to_string(filmFluxGap) + " (tolerance 1e-6).");
        constexpr scalar kElementTol = 1.0e-8;
        if (cS > kElementTol || cH > kElementTol || rCellClosure > 1.0e-12)
            throw std::runtime_error(who + "the element closure of a cell fails: speciation " + cSel + " "
                + std::to_string(cS) + ", H " + std::to_string(cH) + "; apparent flows (" + rCellClosureElement
                + ") " + std::to_string(rCellClosure) + ".");
        if (rConsistency > 1.0e-6 || rClamped > 0)
            throw std::runtime_error(who + "the column's transfer is not the film's: max |W_k + A_k J0_k| / max|W| = "
                + std::to_string(rConsistency) + " (" + std::to_string(rClamped) + " cells at the secant's floor)"
                " after " + std::to_string(bed.passes) + " outer passes.");
        if (bed.capHit)
            std::cout << who << "NOTE: the outer iteration hit its cap of " << bed.passes << " passes; last change of the transfer "
                      << std::scientific << std::setprecision(2) << bed.outerResidual << " of its sum, W vs A J0 " << rConsistency
                      << " (bound 1e-6): ACCEPTED because both are inside their bounds.\n";
        if (rfi->kinetics().termolecular())
        {
            int nx = 0;
            for (int k = 0; k < M; ++k) if (rcell[k].extrapolated) ++nx;
            kpis_["kinetics_extrapolatedCells"] = nx;
            kpis_["kinetics_uncertainty_percent"] = rfi->kinetics().uncertaintyPercent(T0);
            kpis_["D_amine_m2_s"] = rcell[M - 1].Damine;
        }
        kpis_["filmSolves_total"] = static_cast<scalar>(rfi->filmSolves());
        kpis_["filmColdStarts"] = static_cast<scalar>(rfi->coldStarts());
        kpis_["speciations_bulk_total"] = static_cast<scalar>(rfi->speciations());
        kpis_["wall_seconds_bedSolves"] = wallSeconds;
    }
    if (spec && !reactive)
    {
        scalar fmin = 1.0, fmax = 0.0, imax = 0.0, cN = 0.0, cH = 0.0, chg = 0.0;
        for (int k = 0; k < M; ++k)
        {
            const auto& c = cellState[k];
            fmin = std::min(fmin, c.freeFraction); fmax = std::max(fmax, c.freeFraction);
            imax = std::max(imax, c.I); cN = std::max(cN, c.closureN); cH = std::max(cH, c.closureH);
            chg = std::max(chg, std::fabs(c.chargeResidual));
        }
        kpis_["freeFraction_min"] = fmin; kpis_["freeFraction_max"] = fmax;
        kpis_["I_bulk_max_mol_kg"] = imax;
        kpis_["elementClosure_N_cellMax"] = cN;
        kpis_["elementClosure_H_cellMax"] = cH;
        kpis_["chargeResidual_cellMax"] = chg;
        //  THE GATE: a speciation that does not close its elements is a defect, not a result
        constexpr scalar kElementTol = 1.0e-8;
        if (cN > kElementTol || cH > kElementTol)
            throw std::runtime_error(who + "the element closure of a cell's speciation fails: N "
                + std::to_string(cN) + ", H " + std::to_string(cH) + " (tolerance 1e-8).");
        kpis_["speciations_total"] = static_cast<scalar>(ifc->speciations());
        kpis_["speciations_perCellPerPass"] = 1.0;
        kpis_["wall_seconds_bedSolves"] = wallSeconds;
    }
    std::vector<std::string> stageLines;     // one per solute, for the report
    bool anyStages = false;
    for (int s = 0; s < ns; ++s)
    {
        const std::string nm = thermo.comp(sol[s]).name();
        scalar absorbed = 0.0;
        for (int k = 0; k < M; ++k) absorbed -= bed.W[static_cast<std::size_t>(k) * ns + s];
        kpis_["absorbed_" + nm + "_kmol_s"] = absorbed;
        kpis_["direction_" + nm] = (absorbed > 0.0) ? 1.0 : (absorbed < 0.0 ? -1.0 : 0.0);
        if (gIn[s] > 0.0) kpis_["recovery_" + nm] = (gIn[s] - bed.G[s]) / gIn[s];
        kpis_["y_out_" + nm] = y_out[sol[s]];
        kpis_["x_out_" + nm] = x_out[sol[s]];
        // overall gas-phase transfer units N_OG = sum dy / (y - y*), H_OG = Z / N_OG; y on the
        // gas's own total at each face (gasFlows), the solvent evaporated in the bed included
        scalar nog = 0.0;
        for (int k = 0; k < M; ++k)
        {
            const std::size_t q = static_cast<std::size_t>(k) * ns + s;
            const scalar yBelow = ((k + 1 < M) ? bed.G[q + ns] : gIn[s]) / ((k + 1 < M) ? total(gasFlows(k + 1)) : V_in);
            const scalar dy = yBelow - bed.G[q] / total(gasFlows(k));
            const scalar drive = bed.yBar[q] - bed.m[q] * bed.xBar[q];
            if (std::fabs(drive) > 0.0) nog += dy / drive;
        }
        if (nog > 0.0) { kpis_["N_OG_" + nm] = nog; kpis_["H_OG_" + nm + "_m"] = Hbed / nog; }

        //  A, the equivalent HETP and the liquid film's share; what is not given says why
        const transferUnits::BedStages& bs_ = stages[s];
        scalar lmin = 1.0e300, lmax = 0.0;
        for (int k = 0; k < M; ++k)
        {
            const scalar l = lamCell[static_cast<std::size_t>(k) * ns + s];
            lmin = std::min(lmin, l); lmax = std::max(lmax, l);
        }
        std::ostringstream why;
        bool giveA = true, giveStages = true;
        if (spec)
        {
            giveA = giveStages = false;
            why << std::scientific << std::setprecision(1) << "lambda = m G/L is " << lmin << " to " << lmax
                << ", but m = p*/(P x) is the secant of a liquid that\n              turns " << nm << " into other species (x counts them all), not the slope"
                   " of an equilibrium line, which the count of stages needs";
            if (lmax < 1.0e-3) why << ";\n              one equilibrium stage would take all of it (A above 1000): the bed has an H_OG and no HETP";
        }
        else if (gasFilmAgainst[s] > 0)
        {
            giveA = giveStages = false;
            why << "in " << gasFilmAgainst[s] << " of " << M << " cells the total flux carries " << nm
                << " through the gas film against its own gradient: that film has no resistance to give a share of";
        }
        else if (!bs_.counts())
        {
            giveA = giveStages = false;
            why << (bs_.any() ? "the driving force y - m x changes sign along the bed: part of it absorbs and part strips"
                              : "nothing transfers");
        }
        else if (hasRx)
        {
            giveStages = false;
            why << "a reaction in the bed makes or consumes solutes between its ends, which a cascade of equilibrium stages has no term for";
        }
        if (giveA) kpis_["absorptionFactor_" + nm] = bs_.absorptionFactor();
        if (giveStages) kpis_["HETP_equivalent_" + nm + "_m"] = bs_.HETP(Hbed);
        if (bs_.any() && gasFilmAgainst[s] == 0) kpis_["liquidResistanceShare_" + nm] = bs_.liquidShare();
        {
            std::ostringstream o;
            o << "            " << std::fixed << std::setprecision(3);
            if (giveA)
                o << "absorption factor A = L/(m G) " << bs_.absorptionFactor() << " (lambda = 1/A: "
                  << lamCell[s] << " top, " << lamCell[static_cast<std::size_t>(M - 1) * ns + s] << " bottom)";
            if (giveStages)
                o << ", " << bs_.stages() << " theoretical stages, HETP equivalent " << bs_.HETP(Hbed) << " m";
            if (!giveA) o << "no absorption factor and no HETP equivalent: " << why.str();
            else if (!giveStages) o << "\n            no HETP equivalent: " << why.str();
            if (kpis_.count("liquidResistanceShare_" + nm))
                o << "\n            liquid film " << std::setprecision(1) << 100.0 * bs_.liquidShare()
                  << " % of the resistance to transfer (gas film the rest)";
            o << "\n";
            stageLines.push_back(o.str());
            anyStages = anyStages || giveStages;
        }
    }
    if (!dilute && !adiabatic)
    {
        // the measured departure from the linear limit at the converged coefficients
        packed::SectionInput lin;
        lin.nCells = M; lin.nSpecies = ns; lin.gasInlet = gIn; lin.liquidInlet = lIn;
        lin.gasInert = gasInert; lin.liquidInert = liqInert; lin.dilute = true;
        const std::size_t N = static_cast<std::size_t>(M) * ns;
        lin.area.assign(N, 0.0); lin.ky = bed.ky; lin.kx = bed.kx; lin.m = bed.m;
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s)
                lin.area[k * ns + s] = bed.ae[k * ns + s] * A_T * dz;
        const packed::SectionResult lr = packed::solveSection(lin);
        for (int s = 0; s < ns; ++s)
        {
            const scalar tr = std::fabs(gIn[s] - bed.G[s]);
            if (lr.converged && tr > 0.0)
                kpis_["dilutionDefect_" + thermo.comp(sol[s]).name()] = std::fabs(lr.G[s] - bed.G[s]) / tr;
        }
    }

    //  The heat that holds the bed isothermal, on the surface the energy report
    //  prices (Q = H_out - H_in, kW; negative = removed), and, as its CHECK,
    //  the heat of absorption of each solute through the Henry leg
    //  (h_inf - h_ig) times what it absorbed.
    try
    {
        const scalar TgIn = adiabatic ? T_gas : T0, TlIn = adiabatic ? T_liq : T0;
        const scalar TgOut = adiabatic ? bed.TG[0] : T0, TlOut = adiabatic ? bed.TL[M - 1] : T0;
        scalar Hin = V_in * thermo.H_stream_formation(TgIn, P_gas, 1.0, y_in)
                   + L_in * thermo.H_stream_formation(TlIn, P_liq, 0.0, x_in);
        scalar Hout = V_out * thermo.H_stream_formation(TgOut, Ptop, 1.0, y_out)
                    + L_out * thermo.H_stream_formation(TlOut, P_gas, 0.0, x_out);
        if (adiabatic)
        {
            //  no heat crosses the shell: the gap of the four end streams, on the surface
            //  the energy report prices, is the CLOSURE of the bed
            kpis_["energyGap_kW"] = Hout - Hin;
            kpis_["energyClosure_rel"] = (Hin != 0.0) ? std::fabs(Hout - Hin) / std::fabs(Hin)
                                                      : std::fabs(Hout - Hin);
        }
        else kpis_["Q_kW"] = (Hout - Hin);     // kmol/s x J/mol = kW
        //  The mist the package's equilibrium would form in the gas outlet (C738;
        //  announced, not priced: the outlet's phase is the bed's declaration).
        kpis_["gasOut_mistFraction"] = 0.0;
        kpis_["gasOut_mistHeat_kW"] = 0.0;
        try
        {
            if (auto sp = flashState::twoPhaseSplit(TgOut, Ptop, y_out, false, 1.0, thermo,
                                                    who + "gas outlet", "energyBalance"))
            {
                kpis_["gasOut_mistFraction"] = 1.0 - sp->V_over_F;
                kpis_["gasOut_mistHeat_kW"] = V_out * (flashState::hOfState(*sp, TgOut, Ptop, y_out, thermo)
                                                      - thermo.H_stream_formation(TgOut, Ptop, 1.0, y_out));
            }
        }
        catch (const std::exception&) {}
        scalar Qh = 0.0;
        for (int s = 0; s < ns; ++s)
            Qh -= kpis_["absorbed_" + thermo.comp(sol[s]).name() + "_kmol_s"]
                * (thermo.henryLegEnthalpy(sol[s], T0) - thermo.comp(sol[s]).h_pure_ig(T0));
        kpis_["Q_henryLeg_kW"] = Qh;
    }
    catch (const std::exception&) {}

    if (adiabatic)
    {
        //  THE TEMPERATURE BULGE and WHERE it is (liquid leaving cell k is at the face z = (k+1) dz,
        //  gas leaving it at z = k dz), and the heat of solution per mole absorbed.
        int kL = 0, kG = 0;
        for (int k = 0; k < M; ++k)
        {
            if (bed.TL[k] > bed.TL[kL]) kL = k;
            if (bed.TG[k] > bed.TG[kG]) kG = k;
        }
        kpis_["T_gasOut_K"] = bed.TG[0];
        kpis_["T_liquidOut_K"] = bed.TL[M - 1];
        kpis_["T_liquid_max_K"] = bed.TL[kL];
        kpis_["z_T_liquid_max_m"] = (kL + 1) * dz;
        kpis_["T_gas_max_K"] = bed.TG[kG];
        kpis_["z_T_gas_max_m"] = kG * dz;
        scalar qsol = 0.0;
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s) qsol += bed.soluteHeat[static_cast<std::size_t>(k) * ns + s];
        kpis_["heatOfAbsorption_kW"] = qsol;
        scalar evap = 0.0;
        for (int k = 0; k < M; ++k) evap += bed.WW[k];
        kpis_["solventEvaporated_kmol_s"] = evap;
        for (int s = 0; s < ns; ++s)
        {
            const std::string nm = thermo.comp(sol[s]).name();
            scalar qs = 0.0;
            for (int k = 0; k < M; ++k) qs += bed.soluteHeat[static_cast<std::size_t>(k) * ns + s];
            const scalar ab = kpis_["absorbed_" + nm + "_kmol_s"];
            if (std::fabs(ab) > 0.0) kpis_["heatOfSolution_" + nm + "_J_mol"] = qs / ab;   // kW / (kmol/s) = J/mol
            //  The staged absorber's KPI on the same package: henryLeg - h_ig at 298.15 K
            try
            {
                kpis_["dHdiss298_" + nm] = thermo.henryLegEnthalpy(sol[s], 298.15)
                                         - thermo.comp(sol[s]).h_pure_ig(298.15);
                //  the kernel's own interface Hbar^L, at 298.15 K and infinite dilution, on the
                //  same surface, minus the gas's: equal to the line above but for the pressure leg
                const std::function<double(double, const std::vector<double>&)> hl =
                    [&](double T, const std::vector<double>& z)
                { return thermo.H_stream_formation(T, P_gas, 0.0, pkgOf(z, liqShape)); };
                std::vector<double> xz(ns + 2, 0.0); xz[ns] = 1.0;
                const std::vector<double> hb = packed::partialMolarEnthalpies(hl, 298.15, xz, 1.0e-5);
                sVector u(n, 0.0); u[sol[s]] = 1.0;
                kpis_["dHdiss298_kernel_" + nm] = hb[s] - thermo.H_stream_formation(298.15, P_gas, 1.0, u);
            }
            catch (const std::exception&) {}
        }
    }

    //  WHERE THE REACTANT WENT (C677 S1), and under `locus bulk;` whether its inert film is one
    auto liquidReactionReport = [&]()
    {
        std::ostream& o = std::cout;
        if (sA < 0)
        {
            o << "  No Hatta number: " << noHa << ".  The film is taken as inert; nothing here says that it is.\n";
            return;
        }
        const std::string A = thermo.comp(sol[sA]).name();
        o << "  Ha = sqrt(k' D)/k_L " << std::fixed << std::setprecision(3) << kpis_["Ha_min"] << " to " << kpis_["Ha_max"]
          << " (k' = |nu| r/c_" << A << " " << std::scientific << std::setprecision(3) << bed.kPrime.front() << " 1/s top, "
          << bed.kPrime.back() << " bottom).  Cells by regime: " << std::fixed << std::setprecision(0) << kpis_["cells_Ha_below_0p3"]
          << " slow (Ha < 0.3), " << kpis_["cells_Ha_0p3_to_3"] << " intermediate, " << kpis_["cells_Ha_above_3"] << " fast (Ha > 3).\n";
        if (!rxLiquid)
        {
            if (kpis_["Ha_max"] > kHaInert)
                o << "  THE FILM IS NOT INERT (Ha up to " << std::setprecision(3) << kpis_["Ha_max"] << ", above " << std::setprecision(1) << kHaInert
                  << "): `locus bulk;` leaves out what reacts inside it; `locus liquid;` resolves it.\n";
            return;
        }
        const scalar absorbed = kpis_["absorbed_" + A + "_kmol_s"], out = bed.L[static_cast<std::size_t>(M - 1) * ns + sA];
        o << std::scientific << std::setprecision(5)
          << "  " << A << " consumed: in the FILM " << filmTot << " kmol/s (" << std::fixed << std::setprecision(1)
          << 100.0 * kpis_["filmConsumedShare_" + A] << " %), in the BULK " << std::scientific << std::setprecision(5) << bulkTot << " (" << std::fixed
          << std::setprecision(1) << 100.0 * (1.0 - kpis_["filmConsumedShare_" + A]) << " %); together " << std::scientific << std::setprecision(5)
          << filmTot + bulkTot << ".\n"
          << "  Absorbed " << absorbed << " + in with the liquid " << lIn[sA] << " - out with it " << out << " = " << absorbed + lIn[sA] - out
          << " kmol/s: the same, to " << std::setprecision(1) << kpis_["reactantClosure_" + A] << ".\n"
          << "  The film: one law, solved in closed form.  Flux in at the interface N_0 = Ky' (ybar - (b/a) m xbar), 1/Ky' = 1/(ky drift) + m/(a kx),\n"
             "  a = Ha coth Ha, b = Ha/sinh Ha; flux out into the bulk N_delta = (b/a) N_0 - kx (Ha^2/a) xbar.  N_delta < 0 (the bulk feeds the film) in "
          << std::fixed << std::setprecision(0) << kpis_["cells_bulkFeedsFilm"] << " of " << M << " cells.\n"
          << "  Film liquid " << std::scientific << std::setprecision(4) << kpis_["filmLiquid_m3"] << " m3 (D/k_L of " << A << ") + bulk " << kpis_["bulkLiquid_m3"]
          << " = the holdup, to " << std::setprecision(1) << kpis_["liquidVolume_filmPlusBulk_rel"] << ".\n"
          << "  The products, and the heat of what reacts in the film, are released into the bulk liquid, not at the interface.\n";
        for (int s = 0; s < ns; ++s)
        {
            if (!(rx.nu[sol[s]] > 0.0) || !(bed.m[s] > 1.0)) continue;
            o << "  " << thermo.comp(sol[s]).name() << " is volatile (m " << std::fixed << std::setprecision(2) << bed.m[s]
              << " at the top) and is released in the bulk; what it strips is a lower bound at Ha > 3, where it is made next to the gas.\n";
        }
        if (kpis_["theta_max"] > 2.0)
        {
            int kLast = 0, kFirst = M;
            for (int k = 0; k < M; ++k) if (bed.theta[k] > 2.0) { kLast = k; kFirst = std::min(kFirst, k); }
            o << "  NOTE: in cells " << kFirst + 1 << " to " << kLast + 1 << " the liquid would lose its " << A << " more than twice over (theta up to "
              << std::fixed << std::setprecision(1) << kpis_["theta_max"] << "): the liquid\n  leaving a cell alternates around its slowly varying value; the cell means,"
                 " which the fluxes and the rates read, do not.\n";
        }
    };

    // ---- Report ------------------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << (adiabatic ? "\n=====================  Packed absorber (two films, adiabatic)  ====================\n"
                                : "\n=====================  Packed absorber (two films, isothermal)  ====================\n")
                  << std::fixed << std::setprecision(3)
                  << "  Bed: D = " << Dcol << " m, Z = " << Hbed << " m, " << M << " cells ("
                  << (bs ? (onda ? "Billet-Schultes hydraulics, Onda films"
                                     : (pb.wang ? "Billet-Schultes hydraulics and area, Wang films" : "Billet-Schultes"))
                         : (delft ? "Delft"
                                  : std::string("Rocha-Bravo-Fair")
                                    + (pg.tsaiArea ? ", Tsai effective area" : "")
                                    + (pb.wang ? ", Wang films" : "")))
                  << (pb.gpdc ? "; pressure drop and flood: GPDC, Kister-Gill flood drop" : "")
                  << ")\n"
                  << "  Gas in  (bottom) V = " << std::scientific << std::setprecision(4) << V_in
                  << " kmol/s, " << std::fixed << std::setprecision(2) << T_gas << " K, "
                  << P_gas * 1e-5 << " bar\n"
                  << "  Liquid in (top)  L = " << std::scientific << std::setprecision(4) << L_in
                  << " kmol/s, " << std::fixed << std::setprecision(2) << T_liq << " K\n"
                  ;
        if (adiabatic)
            std::cout << "  ADIABATIC: energy solved in the bed (gas, liquid and interface temperatures per cell);\n"
                      << "  the heat of absorption is NOT a source term: it is W (Hbar^V - Hbar^L) at the interface.\n";
        else
            std::cout << "  Isothermal at T = " << T0 << " K (mean of the two inlets); the heat of"
                      << " absorption is removed, not priced.\n";
        std::cout << std::fixed << std::setprecision(3)
                  << "  Gas-side pressure drop " << std::setprecision(1) << (P_gas - Ptop)
                  << " Pa; flood fraction max " << std::setprecision(3) << maxFlood
                  << "; cells above loading " << aboveCells << " of " << M
                  << (aboveCells > 0 ? "  (REPORTED, not refused)" : "") << "\n";
        if (pb.gpdc)
            std::cout << "  GPDC: F_P " << std::setprecision(1) << pb.Fp << " 1/m, Kister-Gill flood drop "
                      << PackingGPDC::kisterGillFloodDrop(pb.Fp) << " Pa/m; flow parameter F_LV "
                      << std::setprecision(3) << flvMin << " to " << flvMax
                      << ((flvMin < 0.005 || flvMax > 5.0)
                          ? "  OUTSIDE the GPDC chart's 0.005-5 (Perry 9th Fig 14-55): the curve fit is EXTRAPOLATED"
                          : "  (inside the chart's 0.005-5)") << "\n";
        std::cout
                  << "  Outer passes " << bed.passes << ", section Newton steps " << bed.newtonIterations
                  << ", discretisation error " << std::scientific << std::setprecision(2) << discErr
                  << (dilute ? "  [limit dilute: the linear check mode]" : "") << "\n";
        for (int s = 0; s < ns; ++s)
        {
            const std::string nm = thermo.comp(sol[s]).name();
            std::cout << "  " << std::setw(8) << nm << ": y_in " << std::setprecision(5) << std::scientific
                      << y_in[sol[s]] << " -> y_out " << y_out[sol[s]] << ", x_out " << x_out[sol[s]]
                      << ", " << (kpis_["direction_" + nm] > 0 ? "absorbing" : kpis_["direction_" + nm] < 0 ? "stripping" : "no transfer");
            if (kpis_.count("recovery_" + nm))
                std::cout << ", recovery " << std::fixed << std::setprecision(4) << 100.0 * kpis_["recovery_" + nm] << " %";
            if (kpis_.count("N_OG_" + nm))
                std::cout << ", N_OG " << std::setprecision(3) << kpis_["N_OG_" + nm]
                          << ", H_OG " << kpis_["H_OG_" + nm + "_m"] << " m";
            std::cout << ", closure " << std::scientific << std::setprecision(1) << kpis_["closure_" + nm] << "\n"
                      << stageLines[s];
        }
        if (anyStages)
            std::cout << "  Stages: counted cell by cell, N_th = sum dN (lambda - 1)/ln(lambda), lambda = m G/L of the cell, HETP = Z/N_th; A and the\n"
                         "  liquid film's share are means weighted by dN = dy/(y - m x), y on the gas's own total.\n";
        if (adiabatic)
        {
            std::cout << std::fixed << std::setprecision(2)
                      << "  Temperatures: gas out " << kpis_["T_gasOut_K"] << " K, liquid out " << kpis_["T_liquidOut_K"]
                      << " K; LIQUID BULGE " << kpis_["T_liquid_max_K"] << " K at z = " << std::setprecision(3)
                      << kpis_["z_T_liquid_max_m"] << " m from the top (gas peak " << std::setprecision(2)
                      << kpis_["T_gas_max_K"] << " K at z = " << std::setprecision(3) << kpis_["z_T_gas_max_m"] << " m)\n"
                      << "  Solvent evaporated (net) " << std::scientific << std::setprecision(4)
                      << kpis_["solventEvaporated_kmol_s"] << " kmol/s; heat released by the solutes "
                      << std::fixed << std::setprecision(3) << kpis_["heatOfAbsorption_kW"] << " kW\n";
            for (int s = 0; s < ns; ++s)
            {
                const std::string nm = thermo.comp(sol[s]).name();
                if (kpis_.count("heatOfSolution_" + nm + "_J_mol"))
                    std::cout << "  " << nm << ": heat of solution in the bed " << std::setprecision(1)
                              << kpis_["heatOfSolution_" + nm + "_J_mol"] << " J/mol absorbed (at the interface"
                              << " temperature); the Henry rung at 298.15 K: " << kpis_["dHdiss298_" + nm]
                              << " J/mol, the kernel's derivative there " << kpis_["dHdiss298_kernel_" + nm] << " J/mol\n";
            }
            std::cout << "  Energy closure of the four end streams (elements datum): gap " << std::scientific
                      << std::setprecision(2) << kpis_["energyGap_kW"] << " kW, relative "
                      << kpis_["energyClosure_rel"] << "\n";
            if (kpis_["gasOut_mistFraction"] > 0.0)
                std::cout << "  NOTE: the gas leaves at or past its dew point: the package's equilibrium at its"
                          << " T, P and y would condense a mist of " << std::scientific << std::setprecision(2)
                          << kpis_["gasOut_mistFraction"] << " of it (" << kpis_["gasOut_mistHeat_kW"]
                          << " kW at constant T).  The bed's gas is a rate-based bulk phase, published as the"
                          << " vapour it computed (phase declared); no mist is modelled.\n" << std::defaultfloat;
        }
        if (reactive)
        {
            const std::string nm = thermo.comp(sol[0]).name();
            const auto& kin = rfi->kinetics();
            if (kin.termolecular())
            {
                std::cout << "  INTERFACE reactiveFilm: each cell's bulk liquid at full equilibrium (pH solved); the liquid film solved"
                          << " with CO2aq + 2 MEA -> MEACOO- + MEAH+ KINETIC\n  (electrolyte film, " << rfi->settings().cells << " film cells, grading "
                          << std::fixed << std::setprecision(1) << rfi->settings().grading << "), r = (k_RNH2 c_MEA + k_H2O c_H2O) c_MEA c_CO2 (1 - Q_a/K),"
                             " K the package set's own.  W = A_k J0 in BOTH phases (apparent flows).\n"
                          << "  Held kinetic in the film: CO2aq and MEACOO-; the carbamate reversion MEACOO- + H2O -> MEA + HCO3- is FROZEN inside the film"
                             " (a hypothesis), at equilibrium in the bulk.\n  NOT in the film: CO2 + OH- and CO2 + H2O (separate rates in the source, not in k_app).\n"
                          << "  k: record " << kin.recordName << " (" << kin.source << "):\n     k_RNH2 = "
                          << std::scientific << std::setprecision(3) << kin.aAmine << " exp(-" << std::fixed << std::setprecision(0) << kin.eAmine
                          << "/T), k_H2O = " << std::scientific << std::setprecision(3) << kin.aWater << " exp(-" << std::fixed << std::setprecision(0)
                          << kin.eWater << "/T) dm6/(mol2 s); stated uncertainty (AAD of k_app) "
                          << std::setprecision(1) << kpis_["kinetics_uncertainty_percent"] << " % at the nearest tabulated T.\n"
                          << kin.amineCheckReport()
                          << "  Data window " << std::setprecision(0) << kin.Tmin << "-" << kin.Tmax << " K: "
                          << static_cast<int>(kpis_["kinetics_extrapolatedCells"]) << " of " << M << " cells EXTRAPOLATE the law.\n"
                          << "  Diffusivity of MEA, MEAH+ and MEACOO-: the amine's, from the liquid door, " << std::scientific << std::setprecision(3)
                          << kpis_["D_amine_m2_s"] << " m2/s at the inlet (no measured D of the two ions: ANNOUNCED, design 7.6.4).\n";
            }
            else
            {
            std::cout << "  INTERFACE reactiveFilm: each cell's bulk liquid at full equilibrium (pH solved); the liquid film solved"
                      << " with CO2aq + OH- -> HCO3- KINETIC\n  (electrolyte film, " << rfi->settings().cells << " film cells, grading "
                      << std::fixed << std::setprecision(1) << rfi->settings().grading << "), r = k_f c_CO2 c_OH (1 - Q_a/K).  W = A_k J0 in BOTH phases (apparent flows).\n"
                      << "  k_f: " << kin.model << ", log10 k [m3/(kmol s)] = " << std::setprecision(3) << kin.A << " - " << std::setprecision(0) << kin.B
                      << "/T + sum b_ion I_ion ("
                      << (kin.recordName.empty() ? std::string("declared in the case")
                                                 : "record " + kin.recordName + ", " + kin.source) << ").\n"
                      << [&]{ std::string t; for (const auto& i : kin.statedB)
                                  t += "  b of " + i + " = " + std::to_string(kin.b.at(i)) + " m3/kmol is STATED BY THE CASE (the record has none): a hypothesis.\n";
                              return t; }()
                      << kin.checkReport();
            }
            {
                const auto& c0 = rcell[filmCells[1]];
                std::cout << "  Film profile: filmProfile.csv, beside profile.csv (report `profiles`), gives the " << c0.film.nodes.size()
                          << " film nodes of cells " << filmCells[0] + 1 << ", " << filmCells[1] + 1 << " and " << filmCells[2] + 1
                          << " (top, middle, bottom);\n  s = 0 the interface, s = delta the bulk.  Middle cell: delta " << std::scientific
                          << std::setprecision(4) << c0.film.delta << " m; D [m2/s]:";
                for (const auto& [sp, D] : c0.D) std::cout << " " << sp << " " << D;
                std::cout << ".\n  At least " << std::fixed << std::setprecision(3) << 100.0 * kpis_["filmReactedShare_min"] << " % of the "
                          << nm << " crossing the interface reacts inside the film.  -D dc/ds of the published " << rfi->dissolvedSpecies()
                          << " profile carries J0 less\n  what reacted above it to " << std::scientific << std::setprecision(1)
                          << kpis_["filmProfile_fluxGap_max"] << " of J0 (every face, every cell).\n";
            }
            std::cout
                      << "  Enhancement E per cell " << std::fixed << std::setprecision(3) << kpis_["E_min"] << " to " << kpis_["E_max"]
                      << "; Ha " << kpis_["Ha_min"] << " to " << kpis_["Ha_max"] << "; Da_b = k' h_L/(k_L a_e) at least "
                      << std::scientific << std::setprecision(3) << kpis_["Da_b_min"] << ".\n"
                      << "  BULK HYPOTHESIS (design 7.3.1): refused in a cell with Ha < " << packed::ReactiveFilmInterface::kHaBound
                      << " AND Da_b < " << packed::ReactiveFilmInterface::kDaBound
                      << " (10: a declared modelling bound; below it unreacted CO2aq would accumulate in the holdup).\n"
                      << "  Element closure per cell: speciation " << std::setprecision(1) << kpis_["elementClosure_speciation_cellMax"]
                      << ", H " << kpis_["elementClosure_speciationH_cellMax"] << "; apparent flows " << kpis_["elementClosure_apparent_cellMax"]
                      << "; max |W_k + A_k J0_k| / max|W| " << kpis_["W_vs_AJ0_max"] << "\n"
                      << "  Cost: " << rfi->filmSolves() << " film solves (" << rfi->coldStarts() << " cold), "
                      << rfi->speciations() << " bulk speciations, bed solves (M/2 and M) " << std::fixed << std::setprecision(2)
                      << wallSeconds << " s wall.\n";
        }
        if (spec && !reactive)
        {
            const std::string nm = thermo.comp(sol[0]).name();
            std::cout << "  INTERFACE speciatedBulk: each cell's bulk liquid is speciated (pH solved) and the film runs on the FREE "
                      << nm << ":  p* = 101325 a / K,  H_c = 101325 gamma / K,  N = (p* - p) / (R T_G/k_G + H_c/(k_L rho_w)).\n"
                      << "  The liquid film is PHYSICAL (E = 1 on the free species): a LOWER BOUND for a reacting liquid.\n"
                      << "  Free fraction of " << nm << " per cell: " << std::fixed << std::setprecision(4)
                      << kpis_["freeFraction_min"] << " (min) to " << kpis_["freeFraction_max"]
                      << " (max); bulk I at most " << std::scientific << std::setprecision(2) << kpis_["I_bulk_max_mol_kg"]
                      << " mol/kg (activity domain checked per cell, refused beyond it).\n"
                      << "  Element closure of the cell speciations (N, H against the O-fixed water consumption): N "
                      << std::scientific << std::setprecision(1) << kpis_["elementClosure_N_cellMax"] << ", H "
                      << kpis_["elementClosure_H_cellMax"] << ", charge " << kpis_["chargeResidual_cellMax"] << "\n"
                      << "  Cost: " << ifc->speciations() << " speciations (1 per cell per outer pass, the Newton runs on the"
                      << " frozen secant), bed solves (M/2 and M) " << std::fixed << std::setprecision(2) << wallSeconds << " s wall.\n";
        }
        if (hasRx)
        {
            const char* locusWord = rxLiquid ? "liquid" : (rxVolume ? "bulk" : "catalyst");
            std::cout << "  REACTION (locus " << locusWord
                      << (rxLiquid ? "): L_k - L_k-1 + W_k - nu (xi_film,k + xi_bulk,k) = 0,  xi_bulk,k = r(xbar_k, Tbar_L,k) "
                                   : "): L_k - L_k-1 + W_k - nu xi_k = 0,  xi_k = r(xbar_k, Tbar_L,k) ")
                      << (rxVolume ? "V_L,b,k" : "m_cat dz/Z") << ".\n"
                      << "  Extent " << std::scientific << std::setprecision(5) << xiTot << " kmol/s over the bed";
            if (rx.locus == columnInternal::ReactionLocus::catalyst)
                std::cout << "; catalyst " << std::fixed << std::setprecision(3) << rx.bedCatalystMass << " kg (" << M
                          << " cells, sum to " << std::scientific << std::setprecision(1) << kpis_["catalystMass_cellSum_rel"] << ")";
            if (rxVolume) std::cout << ".\n  Law: " << oper->subDict("reaction")->subDict("kinetics")->lookupWordOrDefault("source", "no source given");
            std::cout << ".\n  Bulk liquid " << std::scientific << std::setprecision(4) << kpis_["bulkLiquid_m3"]
                      << " m3 (holdup less the film a_e dz D/k_L); film share at most " << std::fixed << std::setprecision(4)
                      << kpis_["filmShare_max"] << (rxVolume ? "" : " (printed; the catalyst law does not read it)") << ".\n"
                      << "  Energy on the elements datum (formation enthalpies): the heat of reaction is IN the liquid's h, no -dH_r r term.\n"
                      << "  Element closure: per cell " << std::scientific << std::setprecision(1) << kpis_["elementClosure_cellMax"]
                      << ", boundary " << kpis_["elementClosure_boundary"] << ".\n";
            if (rxVolume) liquidReactionReport();
        }
        std::cout << "  Assumptions: plug flow both phases, " << (adiabatic ? "carrier does not transfer (the solvent evaporates and condenses, gas film only),"
                                                                          : "solvent and carrier do not transfer,")
                  << " ideal-gas vapour, " << (reactive ? "reaction in the liquid film only (bulk at equilibrium),"
                                                : (hasRx ? (rxLiquid ? "reaction in the liquid, film and bulk (one law, first order in the solute),"
                                                                    : rxVolume ? "reaction in the bulk liquid (holdup less film),"
                                                                                                         : "reaction on the catalyst (mass spread evenly over the cells),")
                                                         : "no reaction,")) << "\n               liquid density, viscosity, surface tension and molar mass are the solvent's (dilute),\n               liquid solute < 0.10 mole"
                  << " fraction, " << (highFluxFilm ? (adiabatic ? "HIGH-FLUX gas film (N_i = y_I N_t + ky Xi (y_I - y), Xi = Phi/(e^Phi - 1), carrier stagnant)"
                                                                     " and Ackermann's h_G" : "HIGH-FLUX gas film, the stagnant-carrier factor ln(yc_b/yc_I)-based frozen per pass")
                                      : "gas drift 1/(1-y) frozen per pass") << ", K from the package's Henry surface.\n";
        if (highFluxFilm)
        {
            scalar pm = 0.0, ph = 0.0, fmin = 1e300, fmax = 0.0;
            for (auto v : bed.phiMass) pm = std::max(pm, std::fabs(v));
            for (auto v : bed.phiHeat) ph = std::max(ph, std::fabs(v));
            for (auto v : bed.filmFactor) { fmin = std::min(fmin, v); fmax = std::max(fmax, v); }
            if (adiabatic)
                std::cout << "  High-flux film (Taylor & Kooijman 2014 eqs 3.78-3.79; Treybal 1980 eq 3.70): max |Phi| = N_t/ky_w "
                          << std::setprecision(4) << pm << ", max |Phi_H| = sum W Cp / Gam_V " << ph
                          << " (Xi between " << packed::highFlux::xi(pm) << " and " << packed::highFlux::xi(-pm) << ").\n";
            else if (!bed.filmFactor.empty())
                std::cout << "  High-flux film (Taylor & Kooijman 2014 eq 3.82, stagnant carrier): frozen factor F between "
                          << std::setprecision(6) << fmin << " and " << fmax << " (1 = the zero-flux film).\n";
            kpis_["gasFilm_highFlux_maxPhiMass"] = pm;
            kpis_["gasFilm_highFlux_maxPhiHeat"] = ph;
        }
        if (verbosity >= 3)
        {
            const int step = spec ? 1 : std::max(1, M / 10);
            std::cout << "  profile (gas leaving the cell upward / liquid leaving it downward):\n"
                      << "     z_mid[m]   P[bar]    ";
            for (int s = 0; s < ns; ++s) std::cout << "y_" << thermo.comp(sol[s]).name() << "         x_" << thermo.comp(sol[s]).name() << "         ";
            if (spec && !reactive) std::cout << "f_free   ";
            if (reactive) std::cout << "Ha         Da_b       E          pH";
            std::cout << "\n";
            for (int k = 0; k < M; k += step)
            {
                std::cout << "   " << std::fixed << std::setprecision(3) << std::setw(9) << zc[k]
                          << "  " << std::setprecision(4) << Pc[k] * 1e-5 << "   ";
                for (int s = 0; s < ns; ++s)
                    std::cout << std::scientific << std::setprecision(4)
                              << prof.columns["y_" + thermo.comp(sol[s]).name()][k] << "  "
                              << prof.columns["x_" + thermo.comp(sol[s]).name()][k] << "  ";
                if (spec && !reactive) std::cout << std::fixed << std::setprecision(4) << cellState[k].freeFraction;
                if (reactive) std::cout << std::scientific << std::setprecision(3) << rcell[k].Ha << "  " << rcell[k].Da_b
                                        << "  " << rcell[k].E << "  " << std::fixed << std::setprecision(3) << rcell[k].pH;
                std::cout << "\n";
            }
        }
        std::cout << "====================================================================================\n\n";
    }
    (void)bsFloored;
    return 0;
}

std::vector<UnitOperation::HeadlinePointer> PackedAbsorber::headline() const
{
    std::vector<HeadlinePointer> out;
    std::vector<std::string> solutes;                // from the keys the solve published
    for (const auto& kv : kpis_)
        if (kv.first.rfind("recovery_", 0) == 0) solutes.push_back(kv.first.substr(9));
    if (!solutes.empty())
    {
        const std::string& nm = solutes.front();
        out.push_back(HeadlinePointer::ofKpi("recovery_" + nm, nm + " recovered from the gas"));
        if (kpis_.count("H_OG_" + nm + "_m"))
            out.push_back(HeadlinePointer::ofKpi("H_OG_" + nm + "_m", "height of a gas-phase transfer unit (" + nm + ")"));
    }
    if (kpis_.count("floodFraction_max"))
        out.push_back(HeadlinePointer::ofKpi("floodFraction_max", "largest flood fraction in the bed"));
    for (std::size_t k = 1; k < solutes.size(); ++k)
        out.push_back(HeadlinePointer::ofKpi("recovery_" + solutes[k], solutes[k] + " recovered from the gas"));
    if (out.size() > kMaxHeadline) out.resize(kMaxHeadline);
    return out;
}

} // namespace Choupo
