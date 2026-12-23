/*---------------------------------------------------------------------------*\
  CasePackage -- the case's AQUEOUS-SPECIATION surface, typed, for the
  speciation-family ops (speciate / scalingScan / exchange).  The surface is
  read from the RESOLVED authored system (the entry point resolves the
  `inherits` chain ONCE and hands the object to every op) -- one reader,
  no filesystem walking here.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/
#pragma once

#include "core/Dictionary.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include <stdexcept>
#include <string>
#include <utility>
#include <variant>
#include <vector>

namespace Choupo { namespace propertyOps {

// The aqueous-speciation SURFACE: which gamma model the ops run (op-key
// form: davies | pitzerHMW) and the declared solvent.  present is false when
// the system declares no aqueousProperties block.
struct AqueousSurface
{
    bool        present = false;
    std::string model;      // op-key form: "davies" | "pitzerHMW" | "edwardsPitzer"
    std::string solvent;    // authored solvent word ("" when undeclared)
};

// Read the surface from the RESOLVED authored system:
//   aqueousProperties { activityCoefficients { model Davies|PitzerHMW|EdwardsPitzer;
//                       [referenceBasis aqueousMolality;] } [solvent water;] }
// Unknown model and any non-molality basis refuse loudly
// (declared+verified, never decorative).
inline AqueousSurface aqueousSurfaceOf(const DictPtr& authored)
{
    AqueousSurface out;
    if (!authored || !authored->found("aqueousProperties")) return out;
    auto aq = authored->subDict("aqueousProperties");
    auto ac = aq->subDict("activityCoefficients");
    //  ONE table, read twice: it maps the DECLARED name to the factory key AND
    //  generates the refusal's list of what is implemented.  Written this way
    //  because the if-chain it replaces had the two facts in two places, and a
    //  model added to one and not the other refuses by naming itself as
    //  unimplemented -- the arity sin in its most confusing form.
    static const std::vector<std::pair<std::string, std::string>> kModels = {
        {"Davies",        "davies"},
        {"PitzerHMW",     "pitzerHMW"},
        {"EdwardsPitzer", "edwardsPitzer"},
    };
    const std::string m = ac->lookupWord("model");
    //  A retired model (Bromley, Meissner) is refused by name, never mapped.
    const std::string retired = electrolyte::retiredActivityModelRefusal(m);
    if (!retired.empty())
        throw std::runtime_error("thermophysicalPropertySystem: "
            "aqueousProperties.activityCoefficients.model: " + retired);
    for (const auto& [declared, key] : kModels)
        if (m == declared) { out.model = key; break; }
    if (out.model.empty())
    {
        std::string avail;
        for (const auto& [declared, key] : kModels)
        { (void)key; avail += (avail.empty() ? " " : " | ") + declared; }
        throw std::runtime_error("thermophysicalPropertySystem: "
            "aqueousProperties.activityCoefficients.model '" + m
            + "' -- implemented:" + avail + ".");
    }
    if (ac->found("referenceBasis")
        && ac->lookupWord("referenceBasis") != "aqueousMolality")
        throw std::runtime_error("thermophysicalPropertySystem: the aqueous"
            " activity surface is molality-based (referenceBasis"
            " aqueousMolality) -- any other basis is a named gap.");
    out.solvent = aq->lookupWordOrDefault("solvent", "");
    out.present = true;
    return out;
}

// The aqueous-activity model for a speciate/scalingScan/exchange op:
//  - the op's own `activityModel` if present (an explicit override -- the
//    model-CONTRAST mechanism: davies vs pitzerHMW on ONE feed), ELSE
//  - the system surface's model (aqueousProperties.activityCoefficients), ELSE
//  - davies (the dilute default).
inline std::string resolveAqueousActivity(const DictPtr& opDict,
                                          const DictPtr& authored)
{
    if (opDict->found("activityModel"))
        return opDict->lookupWord("activityModel");
    const AqueousSurface s = aqueousSurfaceOf(authored);
    return s.present ? s.model : "davies";
}

//  C715 E4-0d: the parameter SET of a set-owned aqueous model (eNRTL
//  Austgen1989) for the same ops: the op's own `activitySet <name>;`, else
//  the system's `equilibrium { aqueous { activityModel { set <name>; } } }`,
//  else "" (the tree path).  The SpeciationSolver owns the refusals.
inline std::string resolveAqueousSet(const DictPtr& opDict,
                                     const DictPtr& authored)
{
    if (opDict->found("activitySet")) return opDict->lookupWord("activitySet");
    if (!authored || !authored->found("equilibrium")) return "";
    const DictPtr eq = authored->subDict("equilibrium");
    if (!eq->found("aqueous")) return "";
    const DictPtr aq = eq->subDict("aqueous");
    if (!aq->found("activityModel")
        || std::holds_alternative<std::string>(aq->entryValue("activityModel")))
        return "";
    return aq->subDict("activityModel")->lookupWordOrDefault("set", "");
}

//  Low-T L1a (design D1): the `reason` that must accompany a PITZER set, read
//  from the SAME dictionary that named the set: the op's `activitySetReason
//  "...";` beside its `activitySet`, else the system's `activityModel { set
//  <name>; reason "..."; }`.  "" when none (the solver refuses for a Pitzer
//  set; an eNRTL set does not need one).
inline std::string resolveAqueousSetReason(const DictPtr& opDict,
                                           const DictPtr& authored)
{
    if (opDict->found("activitySet"))
        return opDict->lookupWordOrDefault("activitySetReason", "");
    if (!authored || !authored->found("equilibrium")) return "";
    const DictPtr eq = authored->subDict("equilibrium");
    if (!eq->found("aqueous")) return "";
    const DictPtr aq = eq->subDict("aqueous");
    if (!aq->found("activityModel")
        || std::holds_alternative<std::string>(aq->entryValue("activityModel")))
        return "";
    return aq->subDict("activityModel")->lookupWordOrDefault("reason", "");
}

}} // namespace Choupo::propertyOps
