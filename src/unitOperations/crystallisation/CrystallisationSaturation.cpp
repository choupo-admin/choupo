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
    This file is part of Choupo.  See CrystallisationSaturation.H for the
    full notice and for why this resolver is shared.

    SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/crystallisation/CrystallisationSaturation.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"

#include "thermo/ThermoPackage.H"
//  The electrolyte route calls gammaPM / saturationKsp / relativePermittivity
//  through the interface, so the COMPLETE type is needed here -- ThermoPackage
//  only forward-declares it.
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/electrolyte/UnmodelledSolutes.H"
#include "thermo/electrolyte/PitzerHMW.H"
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/solidEquilibrium/SolidEquilibriumService.H"

#include <cmath>
#include <iomanip>
#include <sstream>
#include <vector>
#include <stdexcept>
#include <string>

namespace Choupo {

// Identify solute / solvent / (antisolvent) and the saturation c_sat at T_op.
// Electrolyte (eNRTL/Pitzer m_sat(T), with the drowning-out mixed-solvent term)
// OR the per-component solubility curve -- the SAME saturation for every model.
//
// `soluteOverride` (empty = auto) names WHICH species to crystallise when the
// feed carries more than one crystallisable salt (e.g. two crystallisers in
// series, each pulling out a different salt).  The ELECTROLYTE saturation is used
// for that solute only when it IS the package's electrolyte salt; any other named
// solute falls back to its own solubility curve -- so KHT (solubility curve) and
// KCl (eNRTL) coexist in one package, each crystalliser targeting one.
std::size_t crystAutoSolute(const ThermoPackage& thermo, const sVector& z)
{
    const std::size_t n = thermo.n();
    if (thermo.hasElectrolyte())
        return thermo.indexOf(thermo.electrolyte().soluteName());
    for (std::size_t i = 0; i < n && i < z.size(); ++i)
        if (z[i] > 0.0 && thermo.comp(i).hasSolubility()) return i;
    return n;
}

bool crystHasCarrier(const ThermoPackage& thermo, const sVector& z,
                     std::size_t iSolute)
{
    for (std::size_t i = 0; i < thermo.n() && i < z.size(); ++i)
        if (z[i] > 0.0 && i != iSolute && thermo.comp(i).hasVaporPressure())
            return true;
    return false;
}

namespace {

std::string fmt(scalar v, int prec = 4)
{
    std::ostringstream o;  o << std::fixed << std::setprecision(prec) << v;
    return o.str();
}

//  `operation { saturation speciated; }` (C570 S6b): ONE product salt
//  saturated against ALL the ions of the liquor, through the package's
//  speciator (multi-ion Pitzer, HMW) and the one solid door; every other
//  admitted solid is checked in the liquor that leaves.
SatState crystSaturationSpeciated(const ThermoPackage& thermo, const sVector& z,
                                  scalar F, scalar T_op,
                                  const std::string& soluteOverride)
{
    using Service = solidEq::SolidEquilibriumService;
    const std::string who = "Crystalliser (saturation speciated): ";
    const std::size_t n = thermo.n();
    SatState r;  r.iSolute = n;  r.iSolv = n;  r.iAnti = n;
    r.speciated = true;

    // ---- the package this route can stand on -------------------------------
    const auto& aq = thermo.aqueousChemistry();
    if (!thermo.hasElectrolyte() || !aq.declared)
        throw std::runtime_error(who + "the package declares no aqueous"
            " electrolyte chemistry (`formulation electrolyteGammaPhi` with"
            " `aqueous { activityModel { model Pitzer; } }`).");
    if (aq.activityModel != "Pitzer" && aq.activityModel != "pitzerHMW")
        throw std::runtime_error(who + "the ionic model '" + aq.activityModel
            + "' is not multi-ion here -- the speciated saturation needs the"
            " activity of every ion of the liquor, which this package gives"
            " only under `model Pitzer;` (its speciator is the HMW multi-ion"
            " form).  Use `saturation singleSalt;` or declare Pitzer.");

    // ---- the product: the package's active salt -----------------------------
    r.iSolute = soluteOverride.empty()
        ? thermo.indexOf(thermo.electrolyte().soluteName())
        : thermo.indexOf(soluteOverride);
    if (r.iSolute >= n)
        throw std::runtime_error(who + "solute '" + soluteOverride
            + "' (operation.solute) is not a component of this package.");
    const Component& sol = thermo.comp(r.iSolute);
    if (thermo.electrolyte().soluteName() != sol.name())
        throw std::runtime_error(who + "the product '" + sol.name()
            + "' is not the salt the package's single-salt adapter represents"
            " ('" + thermo.electrolyte().soluteName() + "'), which prices the"
            " liquor's enthalpy and the heat of crystallisation.  Name the"
            " product's phase in constant/chemistryDict: `singleSaltPhase"
            " <phase>;`.");
    //  ONE KSP SOURCE.  A molecular `solubility {}` curve on the product's
    //  record is a second saturation law for the same salt in the same unit;
    //  the route does not choose between them in silence.
    if (sol.hasSolubility())
        throw std::runtime_error(who + "'" + sol.name() + "' also carries a"
            " `solubility {}` curve -- a second saturation source beside the"
            " phase's equilibrium constant.  One law per unit: remove the"
            " curve from the case's record, or use `saturation singleSalt;`.");
    r.useElec = true;

    // ---- solvent; an antisolvent is refused ---------------------------------
    for (std::size_t i = 0; i < n; ++i)
    {
        if (z[i] <= 0.0 || i == r.iSolute || !thermo.comp(i).hasVaporPressure()) continue;
        if (thermo.comp(i).relativePermittivity() > 0.0)
            throw std::runtime_error(who + "the feed carries the antisolvent '"
                + thermo.comp(i).name() + "' -- the equilibrium constant and"
                " the ion activities of this route are those of WATER; a"
                " mixed solvent is served by `saturation singleSalt;` only.");
        if (r.iSolv == n) r.iSolv = i;
    }
    if (r.iSolv == n)
        throw std::runtime_error("Crystalliser: no solvent in the feed (a volatile carrier, e.g. water).");
    r.MW_sol  = sol.MW();
    r.MW_solv = thermo.comp(r.iSolv).MW();
    r.solvent_mass = F * z[r.iSolv] * r.MW_solv;
    const scalar kgw = z[r.iSolv] * r.MW_solv * 1.0e-3;     // kg water per mol feed
    r.m_feed = z[r.iSolute] / kgw;

    // ---- totals through the DECLARED bridge, per kg of water ----------------
    auto mappingOf = [&](std::size_t i) -> const std::vector<SpeciesStoich>&
    {
        auto it = aq.aqueousMapping.find(ComponentId(thermo.comp(i).name()));
        if (it == aq.aqueousMapping.end() || it->second.empty())
            throw std::runtime_error(who + "component '" + thermo.comp(i).name()
                + "' is dissolved in the liquor and declares no aqueous"
                " mapping (`dissociatesTo` / `aqueousMapping` on its record),"
                " so its ions cannot enter the saturation.");
        return it->second;
    };
    const auto& productMap = mappingOf(r.iSolute);
    electrolyte::SpeciationInput feed;
    feed.T = T_op;
    feed.solvePH = true;                  // electroneutrality closes it
    feed.stoichiometricTotals = true;     // bridge-derived, not an analysis
    feed.announceClosure = false;
    for (std::size_t i = 0; i < n; ++i)
    {
        if (i == r.iSolv || z[i] <= 0.0) continue;
        for (const auto& leg : mappingOf(i))
            feed.totals[leg.species] += leg.nu * z[i] / kgw;
    }

    // ---- the product PHASE: the admitted phase with the product's own
    //      stoichiometry (anhydrous).  None or several: refused by name. -----
    const electrolyte::SpeciationSolver& spec = thermo.speciator();
    auto entryOf = [&](const std::string& ph) -> const electrolyte::MineralEntry&
    {
        for (const auto& m : spec.minerals()) if (m.mineral == ph) return m;
        throw std::runtime_error(who + "admitted solid phase '" + ph
            + "' (constant/chemistryDict) has no dissolution equilibrium the"
            " speciator can read (`solidPhases." + ph + ".equilibrium`).");
    };
    std::vector<std::string> owned;
    std::string admittedList;
    for (const auto& ph : aq.solidPhases)
    {
        admittedList += (admittedList.empty() ? "" : " ") + ph;
        const auto& m = entryOf(ph);
        bool same = m.masters.size() == productMap.size();
        for (const auto& leg : productMap)
        {
            bool found = false;
            for (const auto& [ion, nu] : m.masters)
                if (ion == leg.species.key && std::abs(nu - leg.nu) < 1e-12) found = true;
            same = same && found;
        }
        if (!same) continue;
        if (m.nuWater != 0.0)
            throw std::runtime_error(who + "the product phase '" + ph
                + "' is a hydrate (" + fmt(m.nuWater, 1) + " H2O per formula"
                " unit): the unit's crystal carries no water, so the balance"
                " would not close.  Not served by this route.");
        owned.push_back(ph);
    }
    if (owned.size() != 1)
        throw std::runtime_error(who + (owned.empty()
            ? "none of the admitted solid phases ( " + admittedList
              + " ) is the solid of '" + sol.name() + "'"
            : "more than one admitted phase is a solid of '" + sol.name() + "'")
            + ".  constant/chemistryDict must admit exactly ONE phase with"
            " the product's stoichiometry.");
    r.productPhase = owned.front();
    {
        bool has = false;
        r.logK_product = spec.mineralLogK_T(r.productPhase, T_op, has);
    }
    r.kspHome = "solidPhases." + r.productPhase + ".equilibrium of '"
        + sol.name() + "' (log10 K = " + fmt(r.logK_product) + " at T_op),"
        " activity by multi-ion Pitzer (HMW)";

    // ---- the saturation molality of the product in THIS liquor --------------
    //  Equilibrate the liquor with the product phase alone; what the solid
    //  takes is the crop and what stays is the saturation.  An undersaturated
    //  feed forms nothing, so the product is oversupplied (same ions per kg
    //  of water otherwise) until the phase forms -- the saturation is a
    //  property of the liquor, not of how much salt the feed happens to hold.
    auto saturationOf = [&](const char* label) -> scalar
    {
        const scalar base = std::max<scalar>(1.0, r.m_feed);
        for (const scalar extra : { 0.0, 1.0 * base, 3.0 * base, 7.0 * base })
        {
            electrolyte::SpeciationInput in = feed;
            for (const auto& leg : productMap)
                in.totals[leg.species] += leg.nu * extra;
            const auto out = Service::equilibrateMinerals(spec, in,
                { r.productPhase }, 0, Service::Route::coupled, /*narrate*/ false);
            auto it = out.formed.find(r.productPhase);
            const scalar formed = (it == out.formed.end()) ? 0.0 : it->second;
            if (formed > 0.0) return r.m_feed + extra - formed;
        }
        throw std::runtime_error(who + "'" + r.productPhase + "' did not form"
            " at eight times the feed's " + sol.name() + " (" + label
            + "): no saturation found in this liquor.");
    };
    r.m_sat = saturationOf("the records' theta and psi");

    // ---- the liquor that leaves, and every other admitted solid in it -------
    electrolyte::SpeciationInput liq = feed;
    const scalar crop = std::max<scalar>(0.0, r.m_feed - r.m_sat);
    for (const auto& leg : productMap) liq.totals[leg.species] -= leg.nu * crop;
    const electrolyte::SpeciationResult liquor = spec.solve(liq, 0);
    r.ionicStrength = liquor.I;
    for (const auto& ph : aq.solidPhases)
    {
        if (ph == r.productPhase) continue;
        auto it = liquor.SI.find(ph);
        if (it == liquor.SI.end())
        {
            r.notes.push_back("[speciated] admitted solid '" + ph + "' has no"
                " saturation index in this liquor (its ions are absent).");
            continue;
        }
        r.otherSI[ph] = it->second;
        if (it->second > 1.0e-9)
            throw std::runtime_error(who + "the liquor leaving at "
                + fmt(T_op, 2) + " K is SUPERSATURATED in '" + ph
                + "' (SI = " + fmt(it->second) + " > 0), a solid this unit"
                " does not crystallise: it has ONE product ('" + r.productPhase
                + "'), so a second salt would leave dissolved at a"
                " concentration it cannot hold.  The operating point is past"
                " the two-salt boundary: raise operatingTemperature, or feed"
                " less of that salt.");
    }

    // ---- (ii): the same saturation with every theta and psi at zero ---------
    //  A DIAGNOSTIC (announced below), one more pass through the same door
    //  inside a scoped override: what is left is the common ion and the
    //  binary (pair) terms alone.
    {
        electrolyte::PitzerHMW::ScopedMixingOverride zero;
        std::vector<const electrolyte::SpeciesRow*> ions;
        for (const auto& row : liquor.rows) if (row.z != 0.0) ions.push_back(&row);
        for (std::size_t a = 0; a < ions.size(); ++a)
            for (std::size_t b = a + 1; b < ions.size(); ++b)
            {
                if (ions[a]->z * ions[b]->z <= 0.0) continue;
                zero.setTheta(ions[a]->name, ions[b]->name, 0.0);
                for (const auto* c : ions)
                    if (c->z * ions[a]->z < 0.0)
                        zero.setPsi(ions[a]->name, ions[b]->name, c->name, 0.0);
            }
        r.m_sat_noMixing = saturationOf("theta and psi at zero");
    }

    // ---- (i): the OTHER home, pure salt in water (diagnostic) ---------------
    const auto& el = thermo.electrolyte();
    if (el.solubility() > 0.0)
    {
        const scalar Ksp = el.saturationKsp(T_op);
        scalar lo = 1.0e-9, hi = 1.5 * el.solubility();
        for (int it = 0; it < 80; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            const scalar g = el.gammaPM(mid, T_op);
            if ((g * mid) * (g * mid) - Ksp > 0.0) hi = mid; else lo = mid;
        }
        r.m_sat_single = 0.5 * (lo + hi);
    }
    r.c_sat = r.m_sat * r.MW_sol / 1000.0;

    r.notes.push_back("[speciated] Ksp home: " + r.kspHome + ".");
    r.notes.push_back("[speciated] saturation of " + sol.name() + " at T_op,"
        " mol/kg water:  (i) single-salt home, pure salt in water = "
        + (r.m_sat_single >= 0.0 ? fmt(r.m_sat_single)
             : std::string("not available (the record carries no"
                           " calorimetric.solubility)"))
        + ";  (ii) this liquor, theta = psi = 0 [diagnostic] = "
        + fmt(r.m_sat_noMixing) + ";  (iii) this liquor, the records' theta"
        " and psi = " + fmt(r.m_sat) + "  <- used.");
    r.notes.push_back("[speciated] (i) - (ii) is the common-ion effect;"
        " (ii) - (iii) is what the mixing parameters are worth.  Two"
        " separate numbers.");
    for (const auto& [ph, si] : r.otherSI)
        r.notes.push_back("[speciated] SI_" + ph + " = " + fmt(si)
            + " in the liquor that leaves (I = " + fmt(r.ionicStrength, 3)
            + " mol/kg): undersaturated, stays dissolved.");
    r.notes.push_back("[speciated] the heat of crystallisation and the"
        " liquor's enthalpy still come from the single-salt surface of '"
        + sol.name() + "' while the liquor is mixed.");
    return r;
}

} // namespace

SatState crystSaturation(const ThermoPackage& thermo, const sVector& z, scalar F, scalar T_op,
                         const std::string& soluteOverride, const std::string& consumerUnit,
                         bool speciated)
{
    if (speciated)
        return crystSaturationSpeciated(thermo, z, F, T_op, soluteOverride);

    const std::size_t n = thermo.n();
    SatState r;  r.iSolute = n;  r.iSolv = n;  r.iAnti = n;
    const bool pkgHasElec = thermo.hasElectrolyte();

    //  C570 S6b: a package that admits SEVERAL solid phases was built for the
    //  speciated route (ThermoPackageBuilder, `singleSaltPhase`).  Its
    //  single-salt saturation would price one salt as if the others' ions
    //  were not in the liquor, at exit 0 -- refused, on both time regimes.
    if (pkgHasElec && thermo.aqueousChemistry().solidPhases.size() > 1)
        throw std::runtime_error("Crystalliser: constant/chemistryDict admits "
            + std::to_string(thermo.aqueousChemistry().solidPhases.size())
            + " solid phases, and the single-salt saturation sees only one"
            " salt's ions.  A liquor of several salts is saturated by the"
            " steady crystalliser's `operation { saturation speciated; }`"
            " (model equilibrium); otherwise admit one phase.");

    // ---- Pick the target solute + decide its saturation route --------------
    if (!soluteOverride.empty())
    {
        r.iSolute = thermo.indexOf(soluteOverride);
        if (r.iSolute >= n)
            throw std::runtime_error("Crystalliser: solute '" + soluteOverride
                + "' (operation.solute) is not a component of this package.");
        r.useElec = pkgHasElec && thermo.electrolyte().soluteName() == soluteOverride;
    }
    else
    {
        r.iSolute = crystAutoSolute(thermo, z);
        r.useElec = pkgHasElec;
    }
    //  Without `operation.solute`, the steady crystalliser's DECLARED
    //  acceptance refuses these two feeds before it gets here (C188 item 5);
    //  this guard remains for the operation-selected solute and for the batch
    //  crystalliser, which has no contract yet.
    if (r.iSolute == n)
        throw std::runtime_error("Crystalliser: no crystallising solute in the feed"
            " (need a component with a `solubility {}` block, or an `electrolyte {}` block).");
    if (!r.useElec && !thermo.comp(r.iSolute).hasSolubility())
        throw std::runtime_error("Crystalliser: solute '" + thermo.comp(r.iSolute).name()
            + "' has neither the package's electrolyte model nor a `solubility {}` curve.");

    const scalar elecSolubility = r.useElec ? thermo.electrolyte().solubility() : 0.0;

    // ---- Solvent (water) + antisolvent (a volatile carrying relativePermittivity)
    for (std::size_t i = 0; i < n; ++i)
    {
        if (z[i] <= 0.0 || i == r.iSolute || !thermo.comp(i).hasVaporPressure()) continue;
        if (thermo.comp(i).relativePermittivity() > 0.0) { if (r.iAnti == n) r.iAnti = i; }
        else if (r.iSolv == n)                            r.iSolv = i;
    }
    if (r.iSolv == n)
        for (std::size_t i = 0; i < n; ++i)
            if (z[i] > 0.0 && i != r.iSolute && thermo.comp(i).hasVaporPressure()) { r.iSolv = i; break; }
    if (r.iAnti == r.iSolv) r.iAnti = n;
    if (r.iSolv == n)
        throw std::runtime_error("Crystalliser: no solvent in the feed (a volatile carrier, e.g. water).");

    r.MW_sol  = thermo.comp(r.iSolute).MW();
    r.MW_solv = thermo.comp(r.iSolv).MW();
    r.mixedSolvent = r.useElec && r.iAnti != n;
    r.solvent_mass = F * z[r.iSolv] * r.MW_solv;
    r.m_sat = elecSolubility;

    if (r.useElec)
    {
        scalar MwAnti = 0.0, epsAnti = 0.0, vAnti = 0.0;
        if (r.mixedSolvent)
        {
            const Component& anti = thermo.comp(r.iAnti);
            const scalar nSolv = z[r.iSolv], nAnti = z[r.iAnti];
            r.xAnti = (nSolv + nAnti > 0.0) ? nAnti / (nSolv + nAnti) : 0.0;
            MwAnti = anti.MW();  epsAnti = anti.relativePermittivity();
            //  THE ANTISOLVENT'S MOLAR VOLUME (the mixed-solvent activity term's
            //  input) is M / rho of the PURE antisolvent at T_op, rho asked of the
            //  property door (DEV.md 4c C421) -- not the record's stored 25 C
            //  volume.  The saturation carries no pressure: 1 atm.
            {
                sVector xPure(n, 0.0);  xPure[r.iAnti] = 1.0;
                const liquidProperty::Consumer who{ "crystalliser", consumerUnit };
                liquidProperty::Request ask;
                ask.thermo = &thermo; ask.T = T_op; ask.P = 101325.0; ask.x = xPure;
                ask.who = consumerUnit.empty() ? nullptr : &who;
                vAnti = (MwAnti * 1.0e-3) / liquidProperty::density(ask).value;   // m3/mol
            }
            r.vAnti = vAnti;
            r.solvent_mass = F * (z[r.iSolv] * r.MW_solv + z[r.iAnti] * MwAnti);
        }
        const scalar Ksp = thermo.electrolyte().saturationKsp(T_op);
        auto prod = [&](scalar m) {
            const scalar g = r.mixedSolvent
                ? thermo.electrolyte().gammaPMMixed(m, r.xAnti, MwAnti, epsAnti, vAnti, T_op)
                : thermo.electrolyte().gammaPM(m, T_op);
            return (g * m) * (g * m) - Ksp;
        };
        scalar lo = 1.0e-9, hi = 1.5 * std::max(elecSolubility, 1.0e-6);
        for (int it = 0; it < 80; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            if (prod(mid) > 0.0) hi = mid; else lo = mid;
        }
        r.m_sat = 0.5 * (lo + hi);
        r.c_sat = r.m_sat * r.MW_sol / 1000.0;

        //  Everything else dissolved in the same liquor.  A wine lee holding
        //  bitartrate while the package models potassium chloride, a brine
        //  holding sugar -- the single-salt model prices none of it, and the
        //  saturation it returns belongs to a cleaner liquid than the one in
        //  the vessel.  Measured and worded in one place; the evaporator says
        //  the identical thing about its own quantity.
        {
            std::vector<std::size_t> solventIdx{r.iSolv};
            if (r.mixedSolvent) solventIdx.push_back(r.iAnti);
            const auto foreign =
                unmodelledSolutes(thermo, z, solventIdx, r.iSolute);
            if (foreign.any())
                r.notes.push_back(foreign.note(thermo.comp(r.iSolute).name(),
                                               "The saturation"));
        }

        if (r.mixedSolvent)
        {
            //  The antisolvent is in the MATERIAL whatever the model does with
            //  it; whether it is in the SATURATION depends on the model having
            //  a mixed-solvent term.  The base-class gammaPMMixed ignores its
            //  antisolvent arguments and returns the aqueous gamma, so a
            //  pairwise Pitzer package reaches this point with m_sat exactly
            //  equal to the datum it started from -- a drowning-out that drowns
            //  nothing.  Detected by comparing, never by asking the model's
            //  name.
            if (std::abs(r.m_sat - elecSolubility) <= 1e-9 * std::abs(elecSolubility))
                r.notes.push_back(
                    "[drowningOut] m_sat is UNCHANGED from the aqueous datum:"
                    " this model carries no mixed-solvent term, so the"
                    " antisolvent is present in the material and absent from"
                    " the saturation.");

            //  THE TRANSFER TERM IS ABSENT, AND SAYS SO.
            //
            //  The mixed-solvent effect lives entirely in gamma_pm; the
            //  equilibrium constant it is solved against stays referenced to
            //  infinite dilution in PURE WATER, which is not the medium these
            //  ions are in.  Correcting that reference is the standard-state
            //  transfer term -- ratified as a NAMED next slice (D3), with no
            //  implementation authorised, and one condition attached: "never
            //  silently zero, never smuggled into a fitted constant".
            r.notes.push_back(
                "[standardState] the equilibrium constant stays"
                " WATER-REFERENCED (infinite dilution in pure water) while the"
                " solvent is not water: the transfer correction for that"
                " difference is NOT applied (D3,"
                " docs/design/standard-state-transfer-adr.md).  The"
                " mixed-solvent effect above is carried by gamma_pm alone.");
        }
    }
    else
        r.c_sat = thermo.comp(r.iSolute).c_sat(T_op);
    return r;
}

} // namespace Choupo
