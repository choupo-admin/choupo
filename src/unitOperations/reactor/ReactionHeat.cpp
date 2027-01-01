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
\*---------------------------------------------------------------------------*/

#include "ReactionHeat.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/Component.H"

#include <algorithm>
#include <cmath>
#include <exception>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {

namespace {

//  THE FORMATION ROUTE, once: Σ νᵢ·hᵢ(T) on the named phase leg, or nothing.
//  Both `reactionHeat` and the declared block read it.  `missing` lists the
//  species without a formation datum; when every species has one and a leg
//  cannot be priced, `why` says which and the announcement ends in `fallback`.
std::optional<scalar> formationHeat(const ThermoPackage&            thermo,
                                    const std::vector<std::size_t>& comps,
                                    const std::vector<scalar>&      nu,
                                    scalar                          T,
                                    const std::string&              phase,
                                    const std::string&              context,
                                    int                             verbosity,
                                    const std::string&              fallback,
                                    std::string&                    missing,
                                    std::string&                    why)
{
    const std::size_t m = comps.size();

    //  A reaction that creates or consumes a component placed by an ASSUMED
    //  datum is refused by name: the constant cancels only where the
    //  component is conserved, and here it would be the heat of reaction.
    for (std::size_t s = 0; s < m; ++s)
        if (nu[s] != 0.0 && thermo.comp(comps[s]).hasAssumedEnthalpyDatum())
            throw std::runtime_error(context + ": " + thermo.comp(comps[s])
                .assumedDatumRefusal("the heat of this reaction"));

    // Does EVERY reacting species (ν ≠ 0) carry the elements/formation datum?
    bool allFormation = (m > 0);
    for (std::size_t s = 0; s < m; ++s)
    {
        if (nu[s] == 0.0) continue;
        if (!thermo.comp(comps[s]).hasGibbsData())
        {
            allFormation = false;
            if (!missing.empty()) missing += ", ";
            missing += thermo.comp(comps[s]).name();
        }
    }
    if (!allFormation) return std::nullopt;

    scalar dH = 0.0;
    try
    {
        for (std::size_t s = 0; s < m; ++s)
        {
            if (nu[s] == 0.0) continue;
            // THE canonical per-species leg (forum #103/#105): the SAME
            // rung every balance and ledger duty reads, so the announced
            // dH_rxn and the ledger's E/dXi can never diverge again (the
            // 0.9% Watson-vs-Kirchhoff gap of the old h_formation path).
            // This is DeltaH_rxn on the STANDARD phase legs (#103's
            // distinction 1); a segment's real duty is the ledger's
            // extensive state difference (distinction 2), which adds
            // mixing enthalpy only when a calorimetric H^E is active.
            dH += nu[s] * thermo.speciesPhaseEnthalpy(
                comps[s], T, 1.0e5, phase,
                ThermoPackage::ReferenceContext::StandardPhase);
        }
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        // standardThermochemistry present but a Cp / Hvap leg is missing for this
        // phase -- announce and leave the caller its fallback.
        why = e.what();
        std::cout << "  [reaction heat] " << context
                  << ": formation datum present but incomplete for the "
                  << phase << " phase (" << why << ")" << fallback << "\n";
        return std::nullopt;
    }
    if (verbosity >= 2)
        std::cout << "  [reaction heat] " << context
                  << ": from FORMATION datum (Σ νᵢ·hᵢ(T)) = "
                  << (dH / 1000.0) << " kJ/mol  (T = " << T << " K, "
                  << phase << " basis)\n";
    return dH;
}

std::string declaredWords(const DeclaredHeat& d)
{
    std::ostringstream o;
    o << (d.value_J_per_mol / 1000.0) << " kJ/mol at T = " << d.T_K << " K, "
      << d.phase << " (" << d.method << ", " << d.source << ")";
    return o.str();
}

//  The reacting species whose formation datum is a prediction, by name.
std::string predictedSpecies(const ThermoPackage&            thermo,
                             const std::vector<std::size_t>& comps,
                             const std::vector<scalar>&      nu)
{
    std::string out;
    for (std::size_t s = 0; s < comps.size(); ++s)
        if (nu[s] != 0.0 && thermo.comp(comps[s]).hasPredictedFormation())
            out += (out.empty() ? "" : ", ") + thermo.comp(comps[s]).name();
    return out;
}

//  The entry of the result's divergence list for a heat that was declared and
//  not used.  True the first time: a recycle solves the unit many times.
bool recordNotApplied(const std::string& context, const DeclaredHeat& d,
                      const std::string& solved)
{
    return ProblemDivergence::instance().add("substitution", context,
        "a measured heat of reaction, " + declaredWords(d), solved, "");
}

} // namespace

scalar reactionHeat(const ThermoPackage&            thermo,
                    const std::vector<std::size_t>& comps,
                    const std::vector<scalar>&      nu,
                    scalar                          T,
                    const std::string&              phase,
                    std::optional<scalar>           dictOverride,
                    const std::string&              context,
                    int                             verbosity,
                    std::string&                    sourceOut,
                    std::string*                    whyUnpriced)
{
    // -- (0) A PREDICTED formation datum never outranks a declared heat. -----
    std::string missing, why;
    const std::string predicted = predictedSpecies(thermo, comps, nu);
    if (!predicted.empty() && dictOverride.has_value())
    {
        sourceOut = "dict-override";
        std::cout << "  [reaction heat] " << context << ": the DECLARED heat, "
                  << (*dictOverride / 1000.0) << " kJ/mol, is used: the formation datum of "
                  << predicted << " is a prediction and never replaces it.\n";
        return *dictOverride;
    }

    // -- (a) Formation datum is complete: it is authoritative. --------------
    if (const auto f = formationHeat(thermo, comps, nu, T, phase, context, verbosity,
                                     " -- using the dict override if any.", missing, why))
    {
        const scalar dH = *f;
        sourceOut = "formation";
        if (!predicted.empty())
            std::cout << "  [reaction heat] WARNING " << context << ": " << (dH / 1000.0)
                      << " kJ/mol rests on a PREDICTED formation datum (" << predicted
                      << ").  Declare a measured `heatOfReaction {}` to replace it.\n";

        // Cross-check (never silently override) an explicit dict value.
        if (dictOverride.has_value())
        {
            const scalar d   = *dictOverride;
            const scalar tol = std::max<scalar>(1.0e3, 0.02 * std::abs(dH));
            if (std::abs(d - dH) > tol)
                std::cout << "  [reaction heat] WARNING " << context
                          << ": dict dH_rxn = " << (d / 1000.0)
                          << " kJ/mol disagrees with the formation datum "
                          << (dH / 1000.0) << " kJ/mol by "
                          << ((d - dH) / 1000.0)
                          << " kJ/mol -- the curated formation value is"
                          << " authoritative (the dict value is IGNORED).\n";
        }
        return dH;
    }

    // -- (b) Explicit dict override (announced). ----------------------------
    if (dictOverride.has_value())
    {
        sourceOut = "dict-override";
        std::cout << "  [reaction heat] " << context
                  << ": from dict OVERRIDE dH_rxn = " << (*dictOverride / 1000.0)
                  << " kJ/mol  (no formation datum";
        if (!missing.empty()) std::cout << " for " << missing;
        std::cout << ")\n";
        return *dictOverride;
    }

    // -- (c) Neither: the heat is UNKNOWN, and the source word says why.  The
    //    0 returned is no heat: a caller whose energy balance needs one must
    //    refuse (`unknownReactionHeat` writes the sentence).
    sourceOut = missing.empty() ? "unpriced" : "none";
    if (whyUnpriced) *whyUnpriced = why;
    std::cout << "  [reaction heat] WARNING " << context << ": "
              << unknownReactionHeat(thermo, comps, nu, phase, why)
              << ".  No duty can be computed from it, and a temperature that needs"
                 " it is refused.\n";
    return 0.0;
}

std::string unknownReactionHeat(const ThermoPackage&            thermo,
                                const std::vector<std::size_t>& comps,
                                const std::vector<scalar>&      nu,
                                const std::string&              phase,
                                const std::string&              why)
{
    std::string missing;
    for (std::size_t s = 0; s < comps.size(); ++s)
        if (nu[s] != 0.0 && !thermo.comp(comps[s]).hasGibbsData())
            missing += (missing.empty() ? "" : ", ") + thermo.comp(comps[s]).name();
    if (!missing.empty())
        return "the heat of reaction is UNKNOWN: no formation datum for " + missing
            + " and no declared heat.  Add standardThermochemistry to the species, or"
              " declare `heatOfReaction {}` (or `dH_rxn`) on the reaction";
    return "the heat of reaction is UNKNOWN: every species has a formation datum, but"
           " its enthalpy cannot be priced in the " + phase + " phase"
        + (why.empty() ? std::string() : " (" + why + ")")
        + " and the reaction declares no heat.  Add the missing data to the species"
          " record, or declare `heatOfReaction {}` on the reaction";
}

std::optional<DeclaredHeat> parseDeclaredHeat(const Dictionary& rxn,
                                              const std::string& context)
{
    const bool hasBare  = rxn.found("dH_rxn");
    const bool hasBlock = rxn.found("heatOfReaction");
    if (hasBare && hasBlock)
        throw std::runtime_error(context + ": the reaction declares BOTH `dH_rxn`"
            " and `heatOfReaction {}` -- two homes for one number.  Keep the"
            " `heatOfReaction` block (value, T, phase, method, source, reason)"
            " and remove `dH_rxn`.");
    DeclaredHeat d;
    if (hasBare)
    {
        d.bare = true;
        d.value_J_per_mol = rxn.lookupScalar("dH_rxn");
        return d;
    }
    if (!hasBlock) return std::nullopt;

    const auto b = rxn.subDict("heatOfReaction");
    for (const char* k : {"value", "T", "phase", "method", "source", "reason"})
        if (!b->found(k))
            throw std::runtime_error(context + ": heatOfReaction is missing the"
                " required field `" + std::string(k) + "`.  All six of value, T,"
                " phase, method, source and reason are required: a declared heat"
                " must say what was measured, where, how and why it is"
                " declared.");
    d.value_J_per_mol = b->lookupScalar("value", Dims::molarEnergy);
    d.T_K             = b->lookupScalar("T", Dims::temperature);
    if (!(d.T_K > 0.0))
        throw std::runtime_error(context + ": heatOfReaction.T must be a"
            " positive absolute temperature (got " + std::to_string(d.T_K) + " K).");
    d.phase  = b->lookupWord("phase");
    if (d.phase != "liquid" && d.phase != "gas")
        throw std::runtime_error(context + ": heatOfReaction.phase '" + d.phase
            + "' is not accepted.  Accepted: liquid, gas (the two rungs the"
            " formation route is priced on).");
    d.method = b->lookupWord("method");
    if (d.method != "calorimetry" && d.method != "vantHoff")
        throw std::runtime_error(context + ": heatOfReaction.method '" + d.method
            + "' is not accepted.  Accepted: calorimetry, vantHoff.");
    d.source = b->lookupWord("source");
    d.reason = b->lookupWord("reason");
    if (d.source.empty())
        throw std::runtime_error(context + ": heatOfReaction.source is empty --"
            " cite the measurement.");
    if (d.reason.empty())
        throw std::runtime_error(context + ": heatOfReaction.reason is empty --"
            " say why the formation route is not trusted for this reaction.");
    return d;
}

HeatCorrection resolveDeclaredHeat(const ThermoPackage&            thermo,
                                   const std::vector<std::size_t>& comps,
                                   const std::vector<scalar>&      nu,
                                   const std::optional<DeclaredHeat>& decl,
                                   const std::string&              context,
                                   int                             verbosity)
{
    HeatCorrection hc;
    if (!decl) return hc;
    hc.decl     = *decl;
    hc.declared = decl->value_J_per_mol;
    // The bare key: unchanged behaviour, no evaluation, no output.
    if (decl->bare) { hc.overrideForResolver = decl->value_J_per_mol; return hc; }

    if (const std::string p = predictedSpecies(thermo, comps, nu); !p.empty())
    {
        hc.overrideForResolver = decl->value_J_per_mol;   // measured beats predicted
        std::cout << "  [reaction heat] " << context << ": heatOfReaction (" << decl->method
                  << ", " << decl->source << ") is the heat of this reaction: the formation"
                  << " datum of " << p << " is a prediction\n";
        return hc;
    }

    std::string missing, why;
    const auto f = formationHeat(thermo, comps, nu, decl->T_K, decl->phase, context, verbosity,
                                 " -- the declared heatOfReaction is the only heat.", missing, why);
    if (!f)
    {
        // Nothing to compare with: the declared value IS the heat.
        hc.overrideForResolver = decl->value_J_per_mol;
        std::cout << "  [reaction heat] " << context << ": heatOfReaction ("
                  << decl->method << ", " << decl->source << ") is the heat of this"
                  << " reaction (" << (missing.empty()
                         ? "the formation route cannot be priced in the " + decl->phase + " phase"
                         : "no formation datum for " + missing)
                  << "), " << (decl->value_J_per_mol / 1000.0)
                  << " kJ/mol at T = " << decl->T_K << " K, " << decl->phase << "\n";
        return hc;
    }
    hc.active    = true;
    hc.formation = *f;
    hc.delta     = decl->value_J_per_mol - *f;
    return hc;
}

std::string declaredHeatComparison(const HeatCorrection& hc)
{
    std::ostringstream o;
    o << "declared " << declaredWords(hc.decl) << " against " << (hc.formation / 1000.0)
      << " kJ/mol on the formation route at the same T and phase: difference "
      << (hc.delta / 1000.0) << " kJ/mol of extent";
    return o.str();
}

void announceNotApplied(const HeatCorrection& hc, const std::string& context,
                        const std::string& what)
{
    if (!hc.active) return;
    std::ostringstream solved;
    solved << what << " on the formation route, " << (hc.formation / 1000.0)
           << " kJ/mol at the same T and phase; the difference of " << (hc.delta / 1000.0)
           << " kJ/mol of extent is reported and NOT applied";
    if (recordNotApplied(context, hc.decl, solved.str()))
        std::cout << "  [reaction heat] " << context << ": "
                  << declaredHeatComparison(hc) << " (compared, NOT applied: "
                  << what << " of this run is on the formation route)\n";
}

void publishDeclaredHeat(const HeatCorrection& hc, const std::string& reaction,
                         std::map<std::string, scalar>& kpis)
{
    if (hc.decl.bare || hc.decl.phase.empty()) return;   // no block on this reaction
    kpis["dHrxnDeclared_" + reaction + "_kJ_per_mol"] = hc.declared / 1000.0;
    kpis["T_dHrxnDeclared_" + reaction + "_K"]        = hc.decl.T_K;
    if (!hc.active) return;                              // nothing to compare with
    kpis["dHrxnFormation_" + reaction + "_kJ_per_mol"]  = hc.formation / 1000.0;
    kpis["dHrxnDifference_" + reaction + "_kJ_per_mol"] = hc.delta / 1000.0;
}

std::map<std::string, scalar> steadyDeclaredHeats(const ThermoPackage&            thermo,
                                                  const std::vector<DictPtr>&     rxns,
                                                  const std::vector<std::string>& names,
                                                  const std::vector<sVector>&     nu,
                                                  const std::string&              unitType,
                                                  const std::string&              unitName,
                                                  const std::string&              thermalMode)
{
    std::map<std::string, scalar> kpis;
    for (std::size_t j = 0; j < rxns.size(); ++j)
    {
        const std::string context = unitType + " '" + unitName + "' reaction '" + names[j] + "'";
        //  A steady balance is written on the formation route, so a predicted
        //  datum decides here.  Beside a declared heat it may not decide a
        //  temperature; elsewhere it is said.
        std::string predicted;
        for (std::size_t i = 0; i < nu[j].size(); ++i)
            if (nu[j][i] != 0.0 && thermo.comp(i).hasPredictedFormation())
                predicted += (predicted.empty() ? "" : ", ") + thermo.comp(i).name();
        if (!predicted.empty())
        {
            const bool declaredHere = rxns[j]->found("heatOfReaction") || rxns[j]->found("dH_rxn");
            if (declaredHere && thermalMode != "isothermal")
                throw std::runtime_error(context + ": the reaction declares its heat, and this"
                    " unit runs `thermalMode " + thermalMode + "` on the formation route, where"
                    " the formation datum of " + predicted + " is a PREDICTION.  A prediction"
                    " never replaces a declared heat: give the record a measured formation"
                    " datum, or run the reactor isothermal.");
            std::cout << "  [reaction heat] WARNING " << context << ": the duty rests on a"
                      << " PREDICTED formation datum (" << predicted << ")"
                      << (declaredHere ? "; the declared heat is NOT used by a steady balance" : "")
                      << ".\n";
        }
        if (!rxns[j]->found("heatOfReaction")) continue;
        const auto decl = parseDeclaredHeat(*rxns[j], context);
        std::vector<std::size_t> comps;
        std::vector<scalar>      nuR;
        for (std::size_t i = 0; i < nu[j].size(); ++i)
            if (nu[j][i] != 0.0) { comps.push_back(i); nuR.push_back(nu[j][i]); }

        std::string missing, why;
        const auto f = formationHeat(thermo, comps, nuR, decl->T_K, decl->phase, context,
                                     /*verbosity*/ 0, ".", missing, why);
        HeatCorrection hc;
        hc.decl     = *decl;
        hc.declared = decl->value_J_per_mol;
        if (f) { hc.active = true; hc.formation = *f; hc.delta = hc.declared - *f; }

        if (thermalMode != "isothermal")
            throw std::runtime_error(context + ": the reaction declares `heatOfReaction {}`"
                " and this unit runs `thermalMode " + thermalMode + "`, where the heat of"
                " reaction decides the temperature.  That balance is written on the"
                " formation route and would not use the declared value ("
                + (f ? declaredHeatComparison(hc) : "declared " + declaredWords(*decl))
                + ").  Remove the block to run on the formation route, or run the reactor"
                " isothermal, where the two values are compared and reported.");

        publishDeclaredHeat(hc, names[j], kpis);
        if (f) announceNotApplied(hc, context, "the duty");
        else if (recordNotApplied(context, *decl,
                     "no duty for this reaction: a steady reactor's duty is the enthalpy"
                     " difference of its streams, and the formation route cannot be priced ("
                     + (missing.empty() ? why : "no formation datum for " + missing)
                     + "); the declared heat is not used"))
            std::cout << "  [reaction heat] " << context << ": declared "
                      << declaredWords(*decl) << " is NOT used: this reactor's duty is the"
                         " enthalpy difference of its streams, and the formation route"
                         " cannot be priced\n";
    }
    return kpis;
}

void refuseDeclaredHeat(const Dictionary& rxn, const std::string& unitType,
                        const std::string& physicalReason)
{
    if (!rxn.found("heatOfReaction")) return;
    throw std::runtime_error(unitType + ": a reaction declares `heatOfReaction {}`"
        " and this unit REFUSES it.  " + physicalReason);
}

void announceDeclaredHeatDivergence(const Dictionary& rxn, const std::string& context)
{
    if (!rxn.found("heatOfReaction")) return;
    std::cout << "  [problem divergence] " << context << ": the reaction declares a"
        " measured `heatOfReaction {}`, but the column's stage balances price the"
        " streams on the formation datum and do NOT apply it; the reboiler and"
        " condenser duties here come from the formation route.\n";
    ProblemDivergence::instance().add("substitution", context,
        "a measured heat of reaction (heatOfReaction {}) on the reaction",
        "the column's stage balances on the formation datum; the declared heat"
        " is not applied",
        "");
}

} // namespace Choupo
