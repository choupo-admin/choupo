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
    Choupo::packed::ReactiveFilmInterface  (see ReactiveFilmInterface.H)
\*---------------------------------------------------------------------------*/

#include "ReactiveFilmInterface.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ElementComposition.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/electrolyte/IonTransport.H"
#include "thermo/electrolyte/ReactiveVLE.H"

#include <cmath>
#include <sstream>
#include <stdexcept>
#include <map>
#include <memory>

namespace Choupo {
namespace packed {

namespace {

constexpr scalar kAtm = 101325.0;

std::map<std::string, scalar> atomsOf(const std::string& name, const std::string& who)
{
    std::string f = name;
    if (f.size() > 2 && f.compare(f.size() - 2, 2, "aq") == 0) f.resize(f.size() - 2);
    const FormulaIdentity id = parseFormulaIdentity(f);
    if (!id.parsed)
        throw std::runtime_error(who + "the element closure cannot read the formula of '" + name
            + "' (" + id.reason + ").");
    return id.atoms;
}

} // namespace

ElementClosure speciationElementClosure(const ThermoPackage& thermo,
                                        const electrolyte::SpeciationResult& r,
                                        const sVector& nApp, std::size_t solvent,
                                        const std::string& who)
{
    const scalar kgw = nApp[solvent] * thermo.comp(solvent).MW() * 1.0e-3;
    std::map<std::string, scalar> sp, app;
    for (const auto& row : r.rows)
    {
        if (!(row.molality > 0.0)) continue;
        for (const auto& [e, c] : atomsOf(row.name, who)) sp[e] += c * row.molality;
    }
    for (std::size_t i = 0; i < nApp.size(); ++i)
    {
        if (i == solvent || !(nApp[i] > 0.0)) continue;
        for (const auto& [e, c] : atomsOf(thermo.comp(i).formula(), who)) app[e] += c * nApp[i] / kgw;
    }
    const scalar nw = nApp[solvent] / kgw;
    ElementClosure out;
    scalar heavyTotal = 0.0;
    for (const auto& [e, a] : app)
    {
        if (e == "H" || e == "O") continue;
        const scalar c = std::fabs(sp[e] - a) / a;
        out.perElement[e] = c;
        heavyTotal += a;
        if (c >= out.heavy) { out.heavy = c; out.heavyElement = e; }
    }
    for (const auto& [e, s] : sp)
        if (e != "H" && e != "O" && !app.count(e))
            throw std::runtime_error(who + "the speciation carries the element " + e
                + " that no apparent component holds.");
    //  O fixes the water consumed w: (nw - w) + O_sp = nw + O_app  ->  w = O_sp - O_app
    const scalar w = sp["O"] - app["O"];
    const scalar Hres = 2.0 * (nw - w) + sp["H"] - (2.0 * nw + app["H"]);
    //  no heavy atoms: no scale, so the absolute residual (not a ratio on a floor)
    out.H = (heavyTotal > 0.0) ? std::fabs(Hres) / heavyTotal : std::fabs(Hres);
    out.perElement["H"] = out.H;
    return out;
}

FilmKinetics FilmKinetics::read(const Dictionary& d, const std::string& who)
{
    FilmKinetics k;
    k.model = d.lookupWordOrDefault("model", "");
    if (k.model != "PohoreckiMoniuk1988")
        throw std::runtime_error(who + "`kinetics { model .. }` is `PohoreckiMoniuk1988` (log10 k ="
            " A - B/T + sum b_ion I_ion, k in m3/(kmol s)); read '" + k.model + "'.");
    if (!d.found("A") || !d.found("B") || !d.found("b"))
        throw std::runtime_error(who + "`kinetics { }` needs `A`, `B` (K) and `b { <ion> <m3/kmol>; }`"
            " (Pohorecki and Moniuk 1988, eq 33-34 and Table 6).");
    k.A = d.lookupScalar("A");
    k.B = d.lookupScalar("B");
    const auto bd = d.subDict("b");
    for (const auto& key : bd->keys()) k.b[key] = bd->lookupScalar(key);
    return k;
}

ReactiveFilmInterface::ReactiveFilmInterface(const ThermoPackage& thermo, std::size_t solute,
                                             std::size_t solvent, FilmKinetics kin,
                                             ElectrolyteFilmSettings settings, const std::string& who)
    : thermo_(thermo), solute_(solute), solvent_(solvent), kin_(std::move(kin)),
      settings_(settings), who_(who)
{
    if (!thermo.hasReactiveEquilibrium() || !thermo.reactiveEngine())
        throw std::runtime_error(who + "`interface reactiveFilm;` needs a reactive package"
            " (`formulation electrolyteGammaPhi;`).");
    const auto ve = thermo.volatileEquilibrium(solute, 298.15);
    if (!ve)
        throw std::runtime_error(who + "`interface reactiveFilm;`: '" + thermo.comp(solute).name()
            + "' is not a declared volatile of the reactive package.");
    dissolved_ = ve->dissolvedSpecies;
    const KineticStep step = KineticStep::co2Hydroxide();
    if (step.heldSpecies != dissolved_)
        throw std::runtime_error(who + "`interface reactiveFilm;` holds the step CO2aq + OH- -> HCO3-"
            " kinetic (the only film step in this slice); the solute '" + thermo.comp(solute).name()
            + "' dissolves as '" + dissolved_ + "', not CO2aq.");
    film_ = std::make_unique<FilmSpeciation>(thermo.reactiveEngine()->speciation(),
                                             std::vector<KineticStep>{ step });
}

ReactiveFilmInterface::~ReactiveFilmInterface() = default;

void ReactiveFilmInterface::restrictOn(scalar T, const sVector& nApp)
{
    sVector n = nApp;
    const scalar kgw = n[solvent_] * thermo_.comp(solvent_).MW() * 1.0e-3;
    n[solute_] = std::max(n[solute_], 0.01 * kgw);
    const auto ref = thermo_.speciateReactivePlain(T, n);
    ++speciations_;
    film_->restrictOn(ref);
}

ReactiveCell ReactiveFilmInterface::evaluate(const CellInput& in, const ReactiveCell* prev,
                                             const std::string& where) const
{
    ReactiveCell c;
    const std::size_t n = in.xl.size();
    sVector nApp = in.xl;
    nApp[solute_] = std::max(nApp[solute_], 1.0e-7);   // the floor of speciatedBulk (an empty liquid)

    //  ---- the bulk at full equilibrium (seeded from the cell's last state)
    c.bulk = thermo_.speciateReactivePlain(in.T, nApp, (prev && prev->valid) ? &prev->bulk : nullptr);
    ++speciations_;
    if (c.bulk.activityBeyondDomain)
        throw std::runtime_error(who_ + "`interface reactiveFilm;` refused at " + where
            + ": the ionic strength I = " + std::to_string(c.bulk.I) + " mol/kg lies beyond the"
            " activity model's declared domain (" + c.bulk.activityDomainNote + ").");
    c.I = c.bulk.I; c.pH = c.bulk.pH;
    c.closure = speciationElementClosure(thermo_, c.bulk, nApp, solvent_, who_);

    //  ---- kg of water per m3 and the bulk concentrations
    scalar mass = 0.0;
    for (std::size_t i = 0; i < n; ++i) mass += nApp[i] * thermo_.comp(i).MW();
    const scalar wWater = nApp[solvent_] * thermo_.comp(solvent_).MW() / mass;
    const scalar kgwPerM3 = in.rhoL * wWater;
    const auto ve = thermo_.volatileEquilibrium(solute_, in.T);
    const scalar K = std::pow(10.0, ve->log10K);
    scalar aFree = 0.0;
    for (const auto& r : c.bulk.rows)
        if (r.name == dissolved_) { c.mFree = r.molality; aFree = r.activity; }
    c.pStar_Pa = kAtm * aFree / K;

    //  ---- k_f (Pohorecki and Moniuk 1988 eq 33-34), I_ion in kmol/m3
    scalar sumbI = 0.0;
    for (const auto& r : c.bulk.rows)
    {
        if (r.z == 0.0 || !(r.molality > 0.0)) continue;
        const scalar Iion = 0.5 * r.molality * kgwPerM3 * 1.0e-3 * r.z * r.z;
        const auto it = kin_.b.find(r.name);
        if (it == kin_.b.end())
        {
            if (r.molality * r.z * r.z * 0.5 > 1.0e-3 * c.bulk.I)
                throw std::runtime_error(who_ + "`kinetics { b { } }` declares no b for the ion '"
                    + r.name + "', which carries " + std::to_string(0.5 * r.molality * r.z * r.z / c.bulk.I)
                    + " of the bulk ionic strength at " + where + " (eq 33 of Pohorecki and Moniuk"
                    " 1988 sums every ion).  Declare it (Table 6), or state 0 with its reason.");
            continue;
        }
        sumbI += it->second * Iion;
    }
    c.log10kRatio = sumbI;
    c.kf = std::pow(10.0, kin_.A - kin_.B / in.T + sumbI) * 1.0e-3;   // m3/(mol s)

    //  ---- the film problem
    ElectrolyteFilmProblem pb;
    pb.film = film_.get();
    pb.T = in.T; pb.kL = in.kL; pb.kgwPerM3 = kgwPerM3;
    pb.kf = { c.kf };
    pb.bulk = film_->split(c.bulk);
    const auto fac = liquidProperty::ionDiffusivityFactor(thermo_, in.T, static_cast<long>(solvent_));
    for (const auto& r : c.bulk.rows)
    {
        if (r.name == dissolved_) { pb.D[r.name] = in.DL; continue; }
        scalar D0 = 0.0;
        try { D0 = electrolyte::ionD0(SpeciesId(r.name)); }
        catch (const std::exception& e)
        {
            throw std::runtime_error(who_ + "`interface reactiveFilm;`: the film transports '" + r.name
                + "' and needs its diffusivity: " + e.what());
        }
        pb.D[r.name] = D0 * fac.value;
    }
    pb.gasHeld = 0;
    pb.kG = in.kG;
    pb.CGb = in.ybar * in.cG * 1.0e3;                                  // mol/m3
    pb.mcActivity = in.cG * 1.0e3 * kAtm / (K * in.P);                 // C_G,I per unit a_0

    const bool warmOk = prev && prev->valid && prev->film.converged
        && std::fabs(c.kf / prev->kf - 1.0) < 0.3;
    try
    {
        ++filmSolves_;
        c.film = solveElectrolyteFilm(pb, settings_, warmOk ? &prev->film : nullptr);
        c.warm = warmOk;
        if (!warmOk) ++coldStarts_;
    }
    catch (const std::exception& e)
    {
        if (!warmOk)
            throw std::runtime_error(who_ + "the electrolyte film does not solve at " + where + ": " + e.what());
        ++filmSolves_; ++coldStarts_;
        c.film = solveElectrolyteFilm(pb, settings_, nullptr);
        c.warm = false;
    }
    c.J0 = c.film.J0; c.E = c.film.E; c.Ha = c.film.Ha; c.kprime = c.film.kprime;
    c.Da_b = c.kprime * in.hL / (in.kL * in.ae);
    if (c.Ha < kHaBound && c.Da_b < kDaBound)
    {
        std::ostringstream o;
        o << who_ << "`interface reactiveFilm;` refused at " << where << ": Ha = " << c.Ha
          << " < " << kHaBound << " AND Da_b = k' h_L / (k_L a_e) = " << c.Da_b << " < " << kDaBound
          << ".  The reaction neither completes in the film nor keeps the holdup at equilibrium, so the"
             " bulk-equilibrium hypothesis (design 7.3.1) is not supported: unreacted CO2aq would"
             " accumulate in the holdup, a regime this unit does not represent (the bound 10 is a"
             " declared modelling bound).  Raise the hydroxide concentration, or the slow regime is"
             " out of this model.";
        throw std::runtime_error(o.str());
    }
    c.valid = true;
    return c;
}

} // namespace packed
} // namespace Choupo
