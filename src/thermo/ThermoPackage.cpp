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

#include "ThermoPackage.H"
#include "activityCoefficient/HenryMixedSolventActivity.H"
#include "PropertyDomainError.H"

// The concrete model families the interface only forward-declares (build
// hygiene 4/6): the bodies that dereference them live HERE, where the
// types are complete.
#include "Database.H"
#include "SurfaceTensionModel.H"
#include "activityCoefficient/ActivityModel.H"
#include "electrolyte/ElectrolyteModel.H"
#include "electrolyte/PatekLiBr.H"   // B_h named in the dedicated announcement (C776 S3)
#include "electrolyte/ReactiveVLE.H"
#include "electrolyte/SaltFromCatalogue.H"   // ionAqReference: the one home of the ion sum (C631 S3a)
#include "core/ReadLog.H"                    // the witness column asks only records already parsed (C631 S3b-1)
#include "electrolyte/SpeciationSolver.H"
#include "electrolyte/ENRTLActivity.H"
#include "equationOfState/EquationOfState.H"
#include "phase/Phase.H"
#include "phase/SaturatedVapour.H"
#include "pureFluid/PureFluidModel.H"
#include "transport/GasMixingRules.H"
#include "transport/TransportModel.H"
#include "transport/ThermalConductivityModel.H"
#include "transport/DiffusivityModel.H"
#include "transport/LiquidViscosityModel.H"
#include "transport/LiquidViscosityMixingRule.H"
#include "transport/LiquidConductivityMixingRule.H"
#include "transport/SurfaceTensionMixingRule.H"
#include "transport/LiquidConductivityModel.H"
#include "transport/LiquidDiffusivityModel.H"

#include "PackageAudit.H"
#include "ThermoAnnounce.H"   // load-phase announcement gate (verbosity contract)
#include "activityCoefficient/Wilson.H"
#include "activityCoefficient/UNIFAC.H"
#include "activityCoefficient/UNIQUAC.H"
#include "activityCoefficient/ElectrolyteActivity.H"
#include "core/Constants.H"
#include "henrysLaw/HenrysLawRegistry.H"
#include "activityCoefficient/IdealSolution.H"
#include "solution/SolutionRegistry.H"
#include "thermo/DerivedClosures.H"   // closures::rackettVliq (liquid Vm)
#include "core/Advisory.H"
#include "thermo/pureFluid/SaturationCurve.H"
#include "thermo/liquidProperty/DensityResolver.H"   // C390: the pure-component liquid volume
#include "thermo/LiquidPropertyDoor.H"                // C661 A3: the solution's density, for the solutes' apparent volume
#include "thermo/liquidProperty/PureFluidLeaf.H"       // C390: a reference equation's own h(T, P)
#include "thermo/RecordResolver.H"   // case-local mirrored constant/mixtures/ (sealing)

#include <limits>
#include <sstream>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <map>
#include <set>
#include <memory>
#include <cstdint>
#include <optional>
#include <stdexcept>
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

namespace Choupo {

// ---- Out-of-line special members + fwd-decl-type bodies (hygiene 4/6) ------
//  Custom MOVE: a LiquidPhase borrows `&components_` for its reference
//  fugacity, so a default member-wise move would leave the moved-in phases
//  pointing at the SOURCE's emptied vector -> a dangling read in fEffective.
//  Move every member, then re-point the phases at THIS vector.  Copy stays
//  deleted (phases_ holds unique_ptr).  KEEP THE MEMBER LIST IN SYNC.
ThermoPackage::ThermoPackage() = default;
ThermoPackage::ThermoPackage(ThermoPackage&& o) noexcept { *this = std::move(o); }
ThermoPackage::~ThermoPackage() = default;
ThermoPackage& ThermoPackage::operator=(ThermoPackage&& o) noexcept
{
    if (this != &o)
    {
        components_          = std::move(o.components_);   serial_ = o.serial_;   // the package serial (C378)
        phases_             = std::move(o.phases_);
        activity_           = std::move(o.activity_);
        eos_                = std::move(o.eos_);
        transport_          = std::move(o.transport_);
        thermalConductivity_= std::move(o.thermalConductivity_);
        diffusivity_        = std::move(o.diffusivity_);
        liquidViscosity_    = std::move(o.liquidViscosity_);
        liquidConductivity_ = std::move(o.liquidConductivity_);
        liquidDiffusivity_  = std::move(o.liquidDiffusivity_);   liquidDiffusionDecl_ = std::move(o.liquidDiffusionDecl_);   ionDiffusivityMode_ = std::move(o.ionDiffusivityMode_);   ionDiffusivityReason_ = std::move(o.ionDiffusivityReason_);   liquidViscosityMeasured_ = std::move(o.liquidViscosityMeasured_);   flowCurves_ = std::move(o.flowCurves_);   // C398 (d); C421 (7)
        surfaceTension_     = std::move(o.surfaceTension_);   liquidConductivityMeasured_ = std::move(o.liquidConductivityMeasured_);   surfaceTensionMeasured_ = std::move(o.surfaceTensionMeasured_);   // C421 (8)
        liquidViscosityMixing_    = std::move(o.liquidViscosityMixing_);
        liquidConductivityMixing_ = std::move(o.liquidConductivityMixing_);
        surfaceTensionMixing_     = std::move(o.surfaceTensionMixing_);
        liquidViscosityLaws_      = std::move(o.liquidViscosityLaws_);
        liquidConductivityLaws_   = std::move(o.liquidConductivityLaws_);
        surfaceTensionLaws_       = std::move(o.surfaceTensionLaws_);
        liquidViscosityObj_       = std::move(o.liquidViscosityObj_);   soluteVolumeTb_ = std::move(o.soluteVolumeTb_);   // C398 d2: the moved-in package's own cache
        liquidConductivityObj_    = std::move(o.liquidConductivityObj_);
        surfaceTensionObj_        = std::move(o.surfaceTensionObj_);   identity_ = std::move(o.identity_);   formulation_ = std::move(o.formulation_);   // C398 CV-20
        solventName_        = std::move(o.solventName_);
        declaredAqueousSolvent_ = std::move(o.declaredAqueousSolvent_);
        declaredSolutes_    = std::move(o.declaredSolutes_);
        vleWorld_           = std::move(o.vleWorld_);
        pureFluid_          = std::move(o.pureFluid_);
        mixtureSeed_        = std::move(o.mixtureSeed_);
        mixtureMembersByToken_ = std::move(o.mixtureMembersByToken_);
        auditFindings_      = std::move(o.auditFindings_);
        reactive_           = std::move(o.reactive_);
        ionLegs_            = std::move(o.ionLegs_);
        aqueous_            = std::move(o.aqueous_);
        speciator_          = std::move(o.speciator_);
        dedicated_          = std::move(o.dedicated_);   // C776 S2
        for (auto& p : phases_) if (p) p->rebindComponents(&components_);
        for (auto& p : phases_) if (p) p->rebindPureFluids(&pureFluid_);
        bindVapourReference();
    }
    return *this;
}

const Phase& ThermoPackage::phase(std::size_t k) const
{ return *phases_.at(k); }

bool ThermoPackage::hasElectrolyte() const
{ return activity_ && activity_->asElectrolyte() != nullptr; }

const ElectrolyteModel& ThermoPackage::electrolyte() const
{ return *activity_->asElectrolyte(); }

const EquationOfState& ThermoPackage::eos() const
{ return *eos_; }

const PureFluidModel& ThermoPackage::pureFluid(std::size_t i) const
{ return *pureFluid_.at(i); }

scalar ThermoPackage::Psat(std::size_t i, scalar T_K) const
{
    const auto it = pureFluid_.find(i);
    return saturationPressure(components_.at(i),
                              it == pureFluid_.end() ? nullptr
                                                     : it->second.get(),
                              T_K);
}

scalar ThermoPackage::dlnPsatdT(std::size_t i, scalar T_K) const
{
    const auto it = pureFluid_.find(i);
    return saturationPressureLnSlope(components_.at(i),
                                     it == pureFluid_.end() ? nullptr
                                                            : it->second.get(),
                                     T_K);
}

bool ThermoPackage::hasSaturationCurve(std::size_t i) const
{
    return pureFluid_.count(i) > 0 || components_.at(i).hasVaporPressure();
}

electrolyte::SpeciationResult
ThermoPackage::speciateAqueous(const electrolyte::SpeciationInput& in,
                               int verbosity) const
{
    return speciator().solve(in, verbosity);
}

const electrolyte::SpeciationSolver& ThermoPackage::speciator() const
{
    if (!aqueous_.declared || aqueous_.activityModel.empty())
        throw std::runtime_error("ThermoPackage::speciateAqueous refused:"
            " this case declares no aqueous chemistry.  Add to"
            " constant/thermoPhysPropDict:\n"
            "    equilibrium { aqueous { activityModel { model davies; } } }\n"
            "(independent of `formulation`).  No default is applied.");
    //  built once, by one thread (a parallel Jacobian shares this const package;
    //  the package's ONE lock, legLock_)
    std::lock_guard<std::recursive_mutex> speciatorLock(legLock_);
    if (!speciator_)
    {
        //  C570 S6a: ONE Pitzer surface.  `Pitzer` is the key of the
        //  single-salt phase-equilibrium adapter; the speciation kernel's
        //  factory knows the same equation, for any number of ions, as
        //  `pitzerHMW` (it reduces to the single-salt form for one salt to
        //  floating point: PitzerHMW::verify).  Measured before this line: a
        //  `Pitzer` package asked for its speciator refused with "unknown
        //  aqueous activity model 'Pitzer'", so no run could reach here and
        //  none moves.  Any other key goes to the factory as declared (an
        //  `eNRTL` package still refuses there, by name: its multi-ion
        //  speciation is not built).
        const std::string kernelModel =
            aqueous_.activityModel == "Pitzer" ? std::string("pitzerHMW")
                                               : aqueous_.activityModel;
        speciator_ = std::make_unique<electrolyte::SpeciationSolver>(
            kernelModel, aqueous_.activitySet, aqueous_.activitySetReason);
        //  D-R1: a declared `networkScope restricted` travels with the case's
        //  speciation{} block; the parse (and its four refusals) lives in the
        //  solver -- one home, both callers.
        speciator_->applyNetworkScope(aqueous_.speciationBlock);
    }
    return *speciator_;
}

void ThermoPackage::adoptReactiveEngine(
    std::unique_ptr<electrolyte::ReactiveVLE> e)
{
    reactive_ = std::move(e);
    resolveIonDerivedLegs();
}

//  C631 S3a.  See the header.  Refusal 1 of the design fires here, at the
//  build: a bridge species with no record or no hfAq is named with the key to
//  curate, never priced as zero.
void ThermoPackage::resolveIonDerivedLegs()
{
    ionLegs_.assign(n(), IonLeg{});
    if (!reactive_) return;
    const std::size_t solvent = reactive_->config().solventIdx;
    for (std::size_t i = 0; i < n(); ++i)
    {
        const Component& c = components_[i];
        if (i == solvent || c.aqueousSpeciationDeclared()
         || !c.hasAqueousMapping())
            continue;
        IonLeg leg;
        std::vector<std::pair<std::string, double>> plain;
        for (const auto& st : c.aqueousMapping())
        {
            std::ostringstream o; o << st.nu;
            leg.bridgeText += (leg.bridgeText.empty() ? "" : " + ")
                            + st.species.key + " " + o.str();
            std::vector<std::pair<std::string, scalar>> masters;
            scalar nuW = 0.0, dH = 0.0;
            if (st.species.key != reactive_->speciation().solventIdentity().lyonium
             && reactive_->derivedSpeciesFormation(st.species.key, 298.15,
                                                   masters, nuW, dH))
            {
                leg.derived.emplace_back(st.species.key, st.nu);
                leg.nuWater += st.nu * nuW;
                for (const auto& [m, k] : masters)
                    plain.emplace_back(m, st.nu * k);
            }
            else
                plain.emplace_back(st.species.key, st.nu);
        }
        //  SCOPE (S3a, measured 2026-12-06): the leg is taken by an ACID or a
        //  BASE -- a bridge that names H+ or a species the solver derives
        //  (OH-) -- which is what a titrant is.  A NEUTRAL SALT with a bridge
        //  to masters only (NaCl, CaCl2, CaCO3 as Ca + HCO3) keeps today's
        //  refusal: the same sum would price it, and it was measured to move
        //  three shipped cases (flash21_brine_co2_pitzer, analysis01, analysis02:
        //  stream enthalpies, an energy report where none was).  Widening is
        //  deleting this test; it is the architect's decision, not this
        //  slice's.
        bool acidOrBase = !leg.derived.empty();
        for (const auto& st : c.aqueousMapping())
            if (st.species.key == reactive_->speciation().solventIdentity().lyonium) acidOrBase = true;
        if (!acidOrBase) continue;
        std::string missing;
        if (!electrolyte::ionAqReference(plain, leg.hfSum, leg.cpSum, &missing))
            throw std::runtime_error("reactive electrolyteGammaPhi: apparent"
                " electrolyte '" + c.name() + "' is priced on the ion-derived"
                " enthalpy leg, sum nu (hfAq + cpAq (T - 298.15 K)) over its"
                " bridge (" + leg.bridgeText + "), and aqueous species '"
                + missing + "' carries no `hfAq` -- curate `hfAq { value"
                " <J/mol>; unit J/mol; }` in species/" + missing + ".dat (the"
                " aqueous standard enthalpy of formation, H+(aq) = 0"
                " convention).  A missing datum is never priced as zero.");
        for (const auto& [sp, nu] : plain)
        {
            auto row = electrolyte::findIon(sp);
            if (row && !row->found("cpAq")
             && AdvisoryLog::instance().add("thermo", "warning",
                    "ionDerivedLeg cpAq " + sp,
                    "no cpAq: the ion-derived leg is flat in T for this"
                    " species"))
                std::cerr << "[thermo] species '" << sp << "': no cpAq -- the"
                    " ion-derived leg of " << c.name() << " is flat in T for"
                    " it (" << std::abs(nu) << " x its heat capacity"
                    " [J/(mol K)] of sensible heat per kelvin from 298.15 K is"
                    " not carried)\n";
        }
        leg.on = true;
        ionLegs_[i] = std::move(leg);
    }
}

scalar ThermoPackage::ionDerivedLeg(std::size_t i, scalar T) const
{
    const IonLeg& leg = ionLegs_.at(i);
    scalar h = leg.hfSum + leg.cpSum * (T - 298.15);
    if (leg.derived.empty()) return h;
    if (leg.nuWater != 0.0)
        h += leg.nuWater * speciesPhaseEnthalpy(reactive_->config().solventIdx,
                 T, 101325.0, "liquid", ReferenceContext::StandardPhase);
    for (const auto& [sp, nu] : leg.derived)
    {
        std::vector<std::pair<std::string, scalar>> masters;
        scalar nuW = 0.0, dH = 0.0;
        reactive_->derivedSpeciesFormation(sp, T, masters, nuW, dH);
        h += nu * dH;
    }
    return h;
}

std::string ThermoPackage::ionDerivedLegReport() const
{
    std::string out;
    char buf[160];
    for (std::size_t i = 0; i < ionLegs_.size(); ++i)
    {
        const IonLeg& leg = ionLegs_[i];
        if (!leg.on) continue;
        std::snprintf(buf, sizeof buf, "%.3f", ionDerivedLeg(i, 298.15) * 1.0e-3);
        out += "[enthalpy rung] " + components_[i].name()
             + ": ion-derived leg over " + leg.bridgeText + " = " + buf
             + " kJ/mol at 298.15 K (aqueous, infinite dilution; the activity"
               " coefficients' own enthalpy is not included)\n";
        for (const auto& [sp, nu] : leg.derived)
        {
            (void)nu;
            std::vector<std::pair<std::string, scalar>> masters;
            scalar nuW = 0.0, dH = 0.0;
            reactive_->derivedSpeciesFormation(sp, 298.15, masters, nuW, dH);
            scalar hk = nuW * speciesPhaseEnthalpy(
                reactive_->config().solventIdx, 298.15, 101325.0, "liquid",
                ReferenceContext::StandardPhase) + dH;
            double hfM = 0.0, cpM = 0.0;
            std::vector<std::pair<std::string, double>> m2(masters.begin(),
                                                           masters.end());
            if (electrolyte::ionAqReference(m2, hfM, cpM)) hk += hfM;
            auto row = electrolyte::findIon(sp);
            std::snprintf(buf, sizeof buf, "%.3f", hk * 1.0e-3);
            out += "[enthalpy rung]     " + sp + " is a species the solver"
                   " DERIVES: priced from its masters, water and its own K(T),"
                   " " + buf + " kJ/mol at 298.15 K";
            if (row && row->found("hfAq"))
            {
                const scalar hf = row->lookupScalar("hfAq");
                std::snprintf(buf, sizeof buf, "%.3f (difference %.3f)",
                              hf * 1.0e-3, (hk - hf) * 1.0e-3);
                out += "; species table hfAq " + std::string(buf)
                     + " kJ/mol, a witness, not a source";
            }
            out += "\n";
        }
    }
    return out;
}

void ThermoPackage::refuseBridgeWithoutNeutralSpecies() const
{
    if (!reactive_) return;
    for (std::size_t i = 0; i < n(); ++i)
    {
        const EnthalpyRung rr = enthalpyRung(i);
        if (!rr.wantsNeutralSpecies || !rr.neutralSpecies.empty()) continue;
        std::string searched;
        for (const auto& h : reactive_->reactionHeats(298.15))
            searched += (searched.empty() ? "" : ", ") + h.equation;
        throw std::runtime_error(
            "reactive package: component '" + components_[i].name()
            + "' is priced on the " + rr.rung + " and carries the bridge ("
            + rr.bridge + ") to aqueous species, but NO neutral species of the"
              " aqueous network is formed with that stoichiometry, so the"
              " component has no reference form to count the progress of its"
              " reactions from.  Formations searched (masters reduced, water"
              " ignored): " + (searched.empty() ? "none" : searched)
            + ".  Remedy: add the neutral species' formation to the case's"
              " chemistry (as HAc is for aceticAcid and NH3aq for NH3), or"
              " correct the component's aqueousMapping.");
    }
}

void ThermoPackage::resolveReactionReferenceForms()
{
    if (!reactive_) return;
    std::vector<std::vector<std::pair<std::string, scalar>>> forms(n());
    for (std::size_t i = 0; i < n(); ++i) forms[i] = enthalpyRung(i).form;
    reactive_->setReferenceForms(std::move(forms));
}

scalar ThermoPackage::reactionEnthalpy(scalar T, const sVector& nApp) const
{
    //  Refusal 6 of the design: with no bridged component present the engine
    //  is not even asked (exactly 0, no speciation).
    if (!reactive_ || !reactive_->carriesBridgedComponent(nApp)) return 0.0;
    //  C715 E4-0e: on a set-owned eNRTL the SAME solve returns the excess
    //  enthalpy of its G* too; the package's liquid H carries both (the S
    //  side is E4-0g: the entropy reads aqueousReactionHeat alone).
    const auto q = reactive_->aqueousHeat(T, nApp);
    return q.reaction + q.excess;
}

scalar ThermoPackage::aqueousReactionHeat(scalar T, const sVector& nApp) const
{
    if (!reactive_ || !reactive_->carriesBridgedComponent(nApp)) return 0.0;
    return reactive_->reactionEnthalpy(T, nApp);
}

std::string ThermoPackage::reactionHeatsReport() const
{
    if (!reactive_) return {};
    const auto heats = reactive_->reactionHeats(298.15);
    if (heats.empty()) return {};
    std::string out = "[reaction heats] dH_r = R T^2 d ln K / dT of the K(T)"
                      " this run solves with, at 298.15 K\n";
    std::size_t wSp = 0, wEq = 0;
    for (const auto& h : heats)
    {
        wSp = std::max(wSp, h.species.size());
        wEq = std::max(wEq, h.equation.size());
    }
    char buf[200];
    for (const auto& h : heats)
    {
        std::snprintf(buf, sizeof buf, "[reaction heats]     %-*s  %-*s  %-10s  ",
                      static_cast<int>(wSp), h.species.c_str(),
                      static_cast<int>(wEq), h.equation.c_str(), h.form.c_str());
        out += buf;
        if (h.form == "flat") out += "flat K: no heat";
        else
        {
            std::snprintf(buf, sizeof buf, "%10.3f kJ/mol", h.dH_Jmol * 1.0e-3);
            out += buf;
        }
        //  The witness (two routes, the difference printed; refuses nothing):
        //  the same heat from the species table, where the species formed and
        //  every master carry hfAq (H+ is 0 by convention) and the solvent its
        //  liquid datum.  Only species records the run has ALREADY parsed
        //  are asked (core/ReadLog.H): a record is never read for the sake
        //  of this column, so it cannot add a consumed record to a case's
        //  pins nor ask a sealed case for a file it does not carry.
        if (h.form != "flat")
        {
            bool ok = true;
            scalar sum = 0.0;
            auto hf = [&](const std::string& sp, scalar& v)
            {
                if (sp == reactive_->speciation().solventIdentity().lyonium) { v = 0.0; return true; }
                const auto f = records::resolveRecord("species/" + sp + ".dat");
                if (f.empty() || readlog::state().paths.count(f.string()) == 0)
                    return false;
                auto row = electrolyte::findAqueousSpecies(sp);
                if (!row || !row->found("hfAq")) return false;
                v = row->lookupScalar("hfAq");
                return true;
            };
            scalar v = 0.0;
            if (hf(h.species, v)) sum += v; else ok = false;
            for (const auto& [m, nu] : h.masters)
            {
                if (!ok) break;
                if (hf(m, v)) sum -= nu * v; else ok = false;
            }
            if (ok && h.nuWater != 0.0)
            {
                try
                {
                    sum -= h.nuWater * speciesPhaseEnthalpy(
                        reactive_->config().solventIdx, 298.15, 101325.0,
                        "liquid", ReferenceContext::StandardPhase);
                }
                catch (const std::exception&) { ok = false; }
            }
            if (ok)
            {
                std::snprintf(buf, sizeof buf,
                              "   species table: %.3f (difference %+.3f)",
                              sum * 1.0e-3, (h.dH_Jmol - sum) * 1.0e-3);
                out += buf;
            }
        }
        out += "\n";
    }
    std::string forms;
    for (std::size_t i = 0; i < n(); ++i)
    {
        const EnthalpyRung rr = enthalpyRung(i);
        std::string f;
        if (rr.wantsNeutralSpecies && !rr.neutralSpecies.empty())
            f = components_[i].name() + " as " + rr.neutralSpecies;
        else if (onIonDerivedLeg(i))
            f = components_[i].name() + " as " + ionLegs_[i].bridgeText
              + " (ion-derived leg)";
        if (!f.empty()) forms += (forms.empty() ? "" : ", ") + f;
    }
    if (!forms.empty())
        out += "[reaction heats] reference forms: " + forms + "\n";
    //  C631 S3b-2: the heats are in the liquid enthalpy; what is NOT.
    out += "[reaction heats] in the liquid enthalpy and entropy of this"
           " package: H_rx = sum of (reaction progress x dH_r) counted from"
           " the reference forms; the entropy carries H_rx/T\n";
    if (reactive_->carriesExcessEnthalpy())
        out += "[reaction heats] the activity coefficients' own enthalpy IS"
               " included: H^ex = -R T^2 d(nG*/RT)/dT of set "
             + reactiveConfig()->activitySet + " at the solved true state\n";
    else if (reactive_->heatOfMixingRule().supplied)
        out += "[reaction heats] the activity coefficients' own enthalpy IS"
               " included: the heat of mixing L = -R T^2 sum_j n_j d ln gamma_j/dT"
               " of " + reactiveConfig()->activityModel + " on the solved species"
               " (the model supplies the temperature derivative of its own"
               " excess Gibbs energy for every interaction)\n";
    else
        out += "[reaction heats] the activity coefficients' own enthalpy is NOT"
               " included (valid at low molality)\n";
    std::string vol;
    for (std::size_t i = 0; i < n(); ++i)
    {
        const EnthalpyRung rr = enthalpyRung(i);
        if (!rr.wantsNeutralSpecies || rr.neutralSpecies.empty()) continue;
        if (rr.rung.rfind("set Henry", 0) == 0) continue;   // dHdiss is in its leg
        const std::string datum =
            rr.rung.rfind("molecular liquid", 0) == 0 ? "liquid datum"
          : rr.rung.rfind("ideal-gas", 0) == 0        ? "ideal-gas datum"
          :                                             "Watson-slope fallback";
        vol += (vol.empty() ? "" : ", ") + components_[i].name()
             + " (" + datum + ")";
    }
    if (!vol.empty())
        out += "[reaction heats] heat of solution of the volatile solutes is"
               " NOT in the liquid leg: " + vol + "\n";
    if (reactive_->carriesExcessEnthalpy())
        out += "[reaction heats] entropy of the reactive liquid (set "
               "eNRTL, C715 E4-0g): S = (H - G)/T on the set's own G, "
               "(H_rx + H^ex)/T - R sum x_i ln a_i of each reference form "
               "(true speciation); the served gamma lacks differential "
               "Gibbs-Duhem (sec:enrtl-austgen-entropy)\n";
    else
        out += "[reaction heats] entropy of the reactive liquid: reaction term"
               " H_rx/T included; the mixing term uses apparent mole fractions"
               " (C612)\n";
    return out;
}

bool ThermoPackage::pricedOnFormationSurface(std::size_t i) const
{
    if (i >= n()) return false;
    //  C776 S3: the salt of a DEDICATED formulation is priced on the elements
    //  datum by H_liquid_formation (n_s [Phi_H + B_h], B_h from the NBS
    //  anchor): it IS on the formation surface.  Scoped to the dedicated
    //  route, so no other package's surface question changes.
    if (hasElectrolyte() && electrolyte().dedicated() && i == electrolyte().soluteIndex())
        return true;
    //  An ASSUMED enthalpy datum (Component::hasAssumedEnthalpyDatum) places
    //  the pure liquid on the same surface, at a stipulated constant that
    //  cancels from every balance over a unit that conserves it.
    return components_[i].hasGibbsData() || components_[i].hasAssumedEnthalpyDatum()
        || onIonDerivedLeg(i);
}

void ThermoPackage::setReactiveConvergence(
    const solver::ConvergenceControls& c, bool defaulted)
{ if (reactive_) reactive_->setConvergence(c, defaulted); }

electrolyte::ReactiveVLEResult ThermoPackage::equilibrate(scalar T_K,
    scalar P_Pa, scalar F, const sVector& zApparent, int verbosity,
    bool subsaturatedProbe) const
{ return reactive_->solve(T_K, P_Pa, F, zApparent, verbosity,
                          subsaturatedProbe); }

const electrolyte::ReactiveVLEConfig* ThermoPackage::reactiveConfig() const
{ return reactive_ ? &reactive_->config() : nullptr; }

std::optional<electrolyte::VolatileEquilibrium>
ThermoPackage::volatileEquilibrium(std::size_t appIdx, scalar T_K) const
{
    if (!reactive_) return std::nullopt;
    return reactive_->volatileEquilibrium(appIdx, T_K);
}

electrolyte::SpeciationResult
ThermoPackage::speciateReactiveAsLiquid(scalar T_K, const sVector& nApp) const
{
    if (!reactive_)
        throw std::runtime_error("ThermoPackage::speciateReactiveAsLiquid:"
            " the package declares no reactive chemistry.");
    return reactive_->speciateAsLiquid(T_K, nApp);
}

electrolyte::SpeciationResult
ThermoPackage::speciateReactivePlain(scalar T_K, const sVector& nApp,
    const electrolyte::SpeciationResult* seed) const
{
    if (!reactive_)
        throw std::runtime_error("ThermoPackage::speciateReactivePlain:"
            " the package declares no reactive chemistry.");
    return reactive_->speciatePlain(T_K, nApp, seed);
}

electrolyte::DoseToPHResult
ThermoPackage::doseReactiveToPH(scalar T_K, const sVector& nApp,
    const sVector& nTitrant, scalar pHtarget, scalar maxMultiple,
    const std::string& caller, int verbosity) const
{
    if (!reactive_)
        throw std::runtime_error(caller + ": the package declares no"
            " reactive aqueous chemistry -- there is no network to solve a"
            " pH from.");
    return reactive_->doseToPH(T_K, nApp, nTitrant, pHtarget, maxMultiple,
                               caller, verbosity);
}

std::vector<std::pair<std::string, scalar>>
ThermoPackage::speciesMasterComposition(const std::string& species) const
{
    if (!reactive_) return {};
    return reactive_->masterComposition(species);
}

// Pure-fluid routing helper (defined below): returns the component index to
// route through when the phase is effectively pure in a flagged component;
// throws LOUDLY when a flagged component is present but mixed; nullopt = use
// the generic chain.
static std::optional<std::size_t>
pureFluidRoute(const std::map<std::size_t, std::unique_ptr<PureFluidModel>>& pf,
               const std::vector<Component>& comps,
               const sVector& z);

//  The volatility cross-check, ONE locus for every path that installs a
//  component set (there are two, and a second copy of this text would be the
//  arity sin the doctrine names).  `role` is the CASE's modelling class;
//  `volatility {}` is the SUBSTANCE's physics.  When the case models K = 0
//  for something its own record says boils, that is a LEGAL case-scoped
//  simplification -- and it is ANNOUNCED, never silent.  Absence of the
//  block is UNKNOWN, announced as such, never read as "nonvolatile".
//  Forum: docs/design/role-vocabulary-forum-2026-08-02.md.
static void announceVolatility(const std::vector<Component>& comps)
{
    if (!thermoAnnounce()) return;
    for (const auto& c : comps)
    {
        if (c.modelledAgainstItsOwnVolatility())
            std::cout << "[volatility] component '" << c.name()
                      << "' is MODELLED nonvolatile (K = 0) although its"
                         " record declares it VOLATILE with Tb = "
                      << c.declaredBoilingPoint() << " K -- a case-scoped"
                         " simplification, legal and announced (it is the"
                         " model's choice, not the substance's physics).\n";
        else if (c.isNonvolatile() && !c.hasVolatilityDeclaration())
            std::cout << "[volatility] component '" << c.name()
                      << "' is modelled nonvolatile (K = 0) and its record"
                         " declares no volatility{} block -- the physics is"
                         " UNKNOWN, not established.  Curation remedy:"
                         " declare volatility { class volatile|nonvolatile|"
                         "decomposes; provenance {…} } (the class only -- the"
                         " falsifying Tb keeps its one home at record"
                         " level).\n";
    }
}

void ThermoPackage::adoptElectrolytePackage(std::vector<Component> comps,
                                            std::unique_ptr<ActivityModel> act,
                                            std::unique_ptr<EquationOfState> eos)
{
    components_ = std::move(comps);
    activity_   = std::move(act);
    eos_        = std::move(eos);
    announceVolatility(components_);
}

std::vector<std::string>
ThermoPackage::loadComponentSet(std::vector<std::string> names,
                                const Database& db)
{
    // ----- TRACK A: predefined-mixture expansion (`air`, ...) -------------
    // Splice any token that names a data/standards/mixtures/<token>.dat file
    // into its member component names (de-duplicated), capturing the member
    // mole fractions to seed a feed stream's composition.  Plain component
    // tokens pass through untouched; the normal flat-by-name load then runs
    // on the expanded list.  Announced LOUDLY (see expandMixtures).
    std::map<std::string, scalar> seedByName;
    names = expandMixtures(names, db, seedByName, &mixtureMembersByToken_);

    // ALIAS canonicalisation (forum 2026-06-29) -- THE single chokepoint, reusing
    // the expandMixtures token-rewrite slot.  Map each token to its canonical
    // component stem BEFORE the names vector fans out to loadComponent, to the
    // binary-pair filename builder, to indexOf/name_, and to the Henry lookup --
    // so the WHOLE engine (pairs included) only ever sees canonical names and the
    // pair/Henry files stay alive with zero registry change.  Announced LOUD.
    for (auto& nm : names)
    {
        const std::string canon = db.canonicalName(nm);
        if (canon != nm)
        {
            if (thermoAnnounce())
                std::cerr << "[alias] component '" << nm << "' -> canonical '"
                          << canon << "'\n";
            nm = canon;
        }
    }

    components_.clear();
    components_.reserve(names.size());
    for (const auto& n : names) components_.push_back(db.loadComponent(n));
    announceVolatility(components_);

    // Re-key the captured mixture seeds by post-expansion component index.
    mixtureSeed_.clear();
    if (!seedByName.empty())
    {
        scalar sum = 0.0;
        for (const auto& [nm, x] : seedByName)
            sum += x;
        for (const auto& [nm, x] : seedByName)
        {
            const std::size_t i = indexOf(nm);   // present by construction
            mixtureSeed_[i] = (sum > 0.0) ? x / sum : 0.0;
        }
    }
    return names;
}

namespace
{
    // ONE home for the empty-components refusal (two assembly paths raise it).
    // A freshly scaffolded case (bin/newCase) ships with this list DELIBERATELY
    // empty, so this is the first refusal a new author meets -- it must name
    // the file and the form of the remedy, not just the fact.
    const char* emptyComponentsMsg =
        "thermophysicalPropertySystem: 'components' list is empty -- declare"
        " the case's components in constant/thermoPhysPropDict, e.g."
        " components ( water ethanol ); (valid names: data/standards/components/)";
}

void ThermoPackage::assembleTwoPhase(const std::vector<std::string>& namesIn,
                                     const DictPtr& activityDict,
                                     const DictPtr& eosDict,
                                     const std::string& world,
                                     const Database& db,
                                     const DictPtr& transportDict,
                                     const DictPtr& pureFluidsDict)
{
    // v2-NATIVE two-phase assembly: the (liquid, vapour) world invariants,
    // built straight from the model-config dicts the builder prepared.
    if (namesIn.empty())
        throw std::runtime_error(emptyComponentsMsg);
    const auto names = loadComponentSet(namesIn, db);

    solventName_.clear();
    declaredSolutes_.clear();
    vleWorld_ = world;

    phases_.clear();
    auto liqDict = std::make_shared<Dictionary>("liquid");
    liqDict->insert("type",     std::string("liquid"));
    liqDict->insert("name",     std::string("liquid"));
    // The Phase gets the RAW config and injects its OWN private copy (forum
    // #69 idempotence: two consumers -> two copies), same as the flat reader.
    liqDict->insert("activity", EntryValue(activityDict));
    phases_.push_back(Phase::New(liqDict, names, components_));
    auto vapDict = std::make_shared<Dictionary>("vapor");
    vapDict->insert("type", std::string("vapor"));
    vapDict->insert("name", std::string("vapor"));
    vapDict->insert("eos",  EntryValue(eosDict));
    phases_.push_back(Phase::New(vapDict, names, components_));

    // Intrinsic component data rides into the legacy activity_ pointer's
    // config exactly as the flat reader does: UNIFAC groups + UNIQUAC r/q
    // live ONCE in each component's .dat, never re-declared per case.
    DictPtr activityRef = injectUnifacGroups(activityDict, names, components_);
    injectUniquacRQ(activityRef, names, components_);
    activity_ = ActivityModel::New(activityRef, components_);
    eos_      = EquationOfState::New(eosDict, components_);
    bindVapourReference();
    if (vleWorld_ == "phiPhi")
    {
        if (!eos_ || eos_->isIdeal())
            throw std::runtime_error("thermoPackage: vleWorld phiPhi needs a"
                " real cubic EoS (SRK/PengRobinson), not idealGas.");
        if (thermoAnnounce())
            std::cout << "VLE world: phi-phi (K = phi_L/phi_V, "
                      << eos_->modelName() << " both phases)\n";
        (void) liquidOnEosRoot();       // announces a package-wide fallback, once (C410, LR-01)
    }

    auditFindings_ = collectAuditFindings(components_, activity_.get(), eos_.get());
    auditPackage(components_, activity_.get(), eos_.get());
    if (transportDict) readTransportBlock(transportDict);
    pureFluid_.clear();
    if (pureFluidsDict) readPureFluids(pureFluidsDict);
}

void ThermoPackage::assembleNamedPhases(const std::vector<std::string>& namesIn,
                                        const std::vector<DictPtr>& phaseConfigs,
                                        const Database& db,
                                        const DictPtr& transportDict)
{
    // v2-NATIVE named-phase assembly (gammaGamma LLE/VLLE): the invariants of
    // the flat `phases (...)` reader path, built from config dicts directly.
    if (namesIn.empty())
        throw std::runtime_error(emptyComponentsMsg);
    if (phaseConfigs.empty())
        throw std::runtime_error("thermophysicalPropertySystem: gammaGamma"
            " declares no phases");
    const auto names = loadComponentSet(namesIn, db);

    solventName_.clear();
    declaredSolutes_.clear();
    vleWorld_ = "gammaPhi";      // the K path default; the LL split is the
                                 // flash's direct Gibbs minimisation.

    phases_.clear();
    for (const auto& pd : phaseConfigs)
        phases_.push_back(Phase::New(pd, names, components_));

    // Legacy convenience pointers, same rule as the flat reader: the FIRST
    // liquid's activity, the first declared eos.
    DictPtr activityRef, eosRef;
    for (const auto& pd : phaseConfigs)
    {
        if (!activityRef && pd->found("activity"))
            activityRef = pd->subDict("activity");
        if (!eosRef && pd->found("eos"))
            eosRef = pd->subDict("eos");
    }
    if (activityRef)
    {
        activityRef = injectUnifacGroups(activityRef, names, components_);
        injectUniquacRQ(activityRef, names, components_);
        activity_ = ActivityModel::New(activityRef, components_);
    }
    if (eosRef) eos_ = EquationOfState::New(eosRef, components_);
    bindVapourReference();
    if (!eosRef)        // C458: no vapour phase anywhere in this package
        refuseGasOnlyWithoutVapour(sVector(n(), 1.0),
            "a property system whose declared phases hold no vapour");

    auditFindings_ = collectAuditFindings(components_, activity_.get(), eos_.get());
    auditPackage(components_, activity_.get(), eos_.get());
    if (transportDict) readTransportBlock(transportDict);   // C574: same reader as assembleTwoPhase
    pureFluid_.clear();
}

void ThermoPackage::applySolution(const std::string& solvent,
                                  const std::vector<std::string>& solutes)
{
    // The ONE home for the dissolution wiring (called by the v2-native
    // assemblies after the components are loaded).  Assembly-level Henry solutes: each MUST have
    // a pair file for the declared solvent -- an explicit request with
    // missing data is an ERROR, never a silent Raoult fallback.
    solventName_    = solvent;
    declaredSolutes_ = solutes;
    //  A Henry solvent is declared: read the Henry registry NOW (it is deferred
    //  by loadFrom), so a malformed record refuses here, at start-up, for every
    //  case that uses Henry -- never inside a later catch (a Newton step, a
    //  sweep pass).  A case with no solvent never reads the 486 files.
    if (!solvent.empty() || !solutes.empty()) HenrysLawRegistry::ensureLoaded();
    if (!declaredSolutes_.empty())
    {
        if (solventName_.empty())
            throw std::runtime_error("thermoPackage: `solutes (...)` declared"
                " but no `solvent <name>;` -- name the solvent they dissolve in.");
        for (const auto& sol : declaredSolutes_)
        {
            (void)indexOf(sol);   // throws if not a package component
            if (!HenrysLawRegistry::has(sol, solventName_))
                throw std::runtime_error("thermoPackage: solute '" + sol
                    + "' declared but no Henry pair parameters/Henry/" + sol + "-"
                    + solventName_ + ".dat exists -- add the pair (or remove '"
                    + sol + "' from `solutes`).");
        }
    }

    // LOUD Henry announcement (no silent physics): the moment a solvent is
    // declared, say WHICH solutes will dissolve by Henry's law, with WHICH
    // constants, from WHICH pair file -- the "juice" a 2-line role overlay
    // points at.  Anyone reading the run log sees the dissolution physics.
    // Gated at the load-phase announce level (verbosity 0/1 runs stay silent).
    if (!solventName_.empty() && thermoAnnounce())
    {
        for (const auto& c : components_)
        {
            const bool declared = std::find(declaredSolutes_.begin(),
                declaredSolutes_.end(), c.name()) != declaredSolutes_.end();
            if (c.role() != "solute" && !declared) continue;
            if (!HenrysLawRegistry::has(c.name(), solventName_)) continue;
            const auto& hl = HenrysLawRegistry::byPair(c.name(), solventName_);
            if (!announceOnce("henryPair:" + c.name() + "-" + solventName_))
                continue;   // pass-7: a second configure in the same run
                            // re-printed the line with different printf --
                            // the student asked if H had CHANGED mid-run
            std::cout << "[henry] " << c.name() << " in " << solventName_
                      << ":  H_ref = " << hl.H_ref() << " Pa (" << hl.T_ref()
                      << " K),  dH_diss = " << hl.dHdiss() / 1000.0 << " kJ/mol";
            if (hl.v_inf() > 0.0)
                std::cout << ",  v_inf = " << hl.v_inf() * 1.0e6
                          << " cm^3/mol (Krichevsky-Kasarnovsky Poynting)";
            if (hl.margulesA() != 0.0)
                std::cout << ",  Margules A = " << hl.margulesA()
                          << " J/mol (Krichevsky-Ilinskaya gamma*)";
            std::cout << "  --- pair file parameters/Henry/" << c.name() << "-"
                      << solventName_ << ".dat\n";
        }
    }
}

void ThermoPackage::readTransportBlock(const DictPtr& td)
{
    // CANONICAL hierarchy (Vitor 2026-07-04: "poe ordem nisto!"): every
    // transport property gets its own named sub-block,
    //     transport { viscosity { model Chung; }
    //                 thermalConductivity { model Eucken; } ... }
    // The bare legacy `model Chung;` at transport level (gas viscosity
    // implied) stays ACCEPTED for old cases -- a degenerate form, like the
    // flat pre-v2 grammar.  The v2-native assembly maps the phase-structured
    // authored form onto this canonical config first.
    //  A block that names no vapour viscosity gets NONE (C398, SL-04): the
    //  factory's Chung default was a number nobody declared.  A consumer that
    //  asks is refused at first use, naming the property and the line to write.
    if (td->found("viscosity"))
        transport_ = TransportModel::New(td->subDict("viscosity"));
    else if (td->found("model"))
        transport_ = TransportModel::New(td);
    if (td->found("thermalConductivity"))
        thermalConductivity_ =
            ThermalConductivityModel::New(td->subDict("thermalConductivity"));
    if (td->found("diffusivity"))
        diffusivity_ = DiffusivityModel::New(td->subDict("diffusivity"));
    if (td->found("ionDiffusivity"))   // C435 (4): the ions' D0 temperature rule, declared
    {
        const DictPtr b = td->subDict("ionDiffusivity");
        ionDiffusivityMode_   = b->lookupWord("temperatureCorrection");
        ionDiffusivityReason_ = b->lookupWord("reason");
    }
    if (td->found("liquidRheology")) flowCurves_ = rheology::readFlowCurves(td->subDict("liquidRheology"), components_);   // Liquid transport; the flow curve, C421 (7)
    //  Each liquid property's block also names its MIXING RULE (C331):
    //  `mixingRule <name>;` beside `model`, the factory's default otherwise.
    //  The block's WORD, when it writes one, is built as the package's model
    //  (it names a predictive model, or the law every constituent is pinned
    //  to); with no word the block is read per constituent from the records
    //  (C398 slice (b)).  The laws of each constituent: resolveLiquidLaws.
    if (td->found("liquidViscosity"))
    {
        const DictPtr b = td->subDict("liquidViscosity");
        if (b->found("model")) liquidViscosity_ = LiquidViscosityModel::New(b);
        liquidViscosityMixing_ = LiquidViscosityMixingRule::New(b);
        resolveLiquidLaws("liquidViscosity", b);   liquidViscosityMeasured_ = liquidTransport::readViscosityMeasurements(b, components_);   // C398 (d)
    }
    if (td->found("liquidConductivity"))
    {
        const DictPtr b = td->subDict("liquidConductivity");
        if (b->found("model")) liquidConductivity_ = LiquidConductivityModel::New(b);
        liquidConductivityMixing_ = LiquidConductivityMixingRule::New(b);
        resolveLiquidLaws("liquidConductivity", b);   liquidConductivityMeasured_ = liquidTransport::readMeasurements(b, components_, "liquidThermalConductivity");   // C421 (8)
    }
    if (td->found("liquidDiffusivity"))   // the declared quantity, C398 (d): LiquidTransportDeclarations.H
        if (!(liquidDiffusionDecl_ = liquidTransport::readDiffusivity(td->subDict("liquidDiffusivity"), components_)).defaultModel.empty())
            { auto md = std::make_shared<Dictionary>("liquidDiffusivity"); md->insert("model", EntryValue(liquidDiffusionDecl_.defaultModel)); liquidDiffusivity_ = LiquidDiffusivityModel::New(md); }
    if (td->found("surfaceTension"))
    {
        const DictPtr b = td->subDict("surfaceTension");
        if (b->found("model")) surfaceTension_ = SurfaceTensionModel::New(b);
        surfaceTensionMixing_ = SurfaceTensionMixingRule::New(b);
        resolveLiquidLaws("surfaceTension", b);   surfaceTensionMeasured_ = liquidTransport::readMeasurements(b, components_, "surfaceTension");   // C421 (8)
    }
}

void ThermoPackage::readPureFluids(const DictPtr& pf)
{
    // ----- Pure-fluid absolute-property override (IF97 et al.) ------------
    //   pureFluids { water { method IF97; } }
    // Attach a PureFluidModel to a named component by index.  The kernel
    // speaks per-mass, so hand it the component's MW [g/mol] to bridge.
    // Called by the v2-native assembly with the authored pureFluids{} block.
    for (const auto& key : pf->keys())
    {
        const std::size_t i = indexOf(key);   // throws if not a component
        pureFluid_[i] = PureFluidModel::New(pf->subDict(key),
                                            components_[i].MW());
    }
    //  The liquid's reference fugacity reads the same saturation curve the
    //  package's K-values do (C39): hand every phase the methods.
    for (auto& p : phases_) if (p) p->rebindPureFluids(&pureFluid_);
    // Glass-box: announce the override as loudly as the per-unit thermo
    // cascade.  IF97 carries the IAPWS triple-point datum, regions 1/2/3/4.
    for (std::size_t i = 0; i < n(); ++i)
        if (pureFluid_.count(i))
        {
            const std::string t = pureFluid_.at(i)->type();
            std::cout << components_[i].name() << ": PureFluidModel " << t;
            if (t == "IF97")
                std::cout << " (IAPWS-IF97, triple-point datum, regions 1/2/3/4)";
            std::cout << '\n';
        }
}


std::size_t ThermoPackage::phaseIndexByName(const std::string& name) const
{
    for (std::size_t k = 0; k < phases_.size(); ++k)
        if (phases_[k]->name() == name) return k;
    throw std::runtime_error("ThermoPackage: no phase named '" + name + "'");
}

std::vector<std::size_t>
ThermoPackage::phasesOfType(const std::string& typeName) const
{
    std::vector<std::size_t> out;
    for (std::size_t k = 0; k < phases_.size(); ++k)
        if (phases_[k]->typeName() == typeName) out.push_back(k);
    return out;
}

sVector ThermoPackage::Kvec_phases(std::size_t alpha, std::size_t beta,
    scalar T, scalar P,
    const sVector& xA, const sVector& xB) const
{
    const auto fA = phases_.at(alpha)->fEffective(T, P, xA);
    const auto fB = phases_.at(beta) ->fEffective(T, P, xB);
    sVector K(n());
    for (std::size_t i = 0; i < n(); ++i) K[i] = fA[i] / fB[i];
    return K;
}

std::size_t ThermoPackage::indexOf(const std::string& name) const
{
    for (std::size_t i = 0; i < components_.size(); ++i)
        if (components_[i].name() == name) return i;
    // Alias fallback (forum 2026-06-29): a component referenced by a friendly
    // alias ('C4H10' for nButane, ...) resolves here too, so a composition,
    // reaction or stream may use any alias, not only the canonical name.
    for (std::size_t i = 0; i < components_.size(); ++i)
        for (const auto& a : components_[i].aliases())
            if (a == name) return i;
    throw std::runtime_error("ThermoPackage: component '" + name + "' not loaded");
}

// ---- TRACK A: predefined-mixture expansion ------------------------------
//
// A mixture file (data/standards/mixtures/<token>.dat) is an EXPANSION
// TABLE, not a component.  For each token in `names` that resolves to such a
// file, replace it with its member component names (de-duplicated against the
// names already present AND across mixtures) and accumulate the member mole
// fractions into `seedByName`.  Plain component tokens are passed through.
// Glass-box: every splice + every dedup reconciliation prints on stderr,
// mirroring the [overlay]/[local] style in Database.cpp.
std::vector<std::string>
ThermoPackage::expandMixtures(const std::vector<std::string>& names,
                             const Database& db,
                             std::map<std::string, scalar>& seedByName,
                             std::map<std::string, std::map<std::string, scalar>>* membersByToken)
{
    namespace fs = std::filesystem;
    (void)db;   // mixtures now resolve through RecordResolver (case-local first)

    std::vector<std::string> out;
    out.reserve(names.size());
    auto already = [&out](const std::string& n)
    {
        for (const auto& e : out) if (e == n) return true;
        return false;
    };

    for (const auto& token : names)
    {
        //  A NAME WITH TWO OWNERS.  Since the ChemSep import the catalogue
        //  holds BOTH a mixture expansion table (mixtures/air.dat -> N2 +
        //  O2 + Ar) and a pseudo-COMPONENT (components/air.dat, the lumped
        //  MW-28.96 carrier the psychrometric menu offers) under the same
        //  token -- and this loop expanded the mixture unconditionally, so
        //  a case that DECLARED the component (constant/components/air.dat)
        //  still got the expansion and the psychrometric op then refused
        //  "carrier 'air' is not a component" (found 2026-08-31, in the
        //  GUI's own chart).  The settled precedence rules the tie: the
        //  case always overrides.  A case-local component file is the case
        //  declaring the token to BE a component; the catalogue's expansion
        //  sugar must not fire over it.  Announced, both ways visible.
        const fs::path caseComp =
            records::localRecord("components/" + token + ".dat");
        if (!caseComp.empty())
        {
            const fs::path mixAlso =
                records::resolveRecord("mixtures/" + token + ".dat");
            if (!mixAlso.empty() && fs::exists(mixAlso) && thermoAnnounce())
                std::cerr << "[mixture] token '" << token << "' is BOTH a"
                             " catalogue mixture and a case-local component"
                             " -- the case wins: loaded as the component ("
                          << caseComp.string() << "), no expansion.\n";
            if (!already(token)) out.push_back(token);
            continue;
        }

        // Sealing redesign: a predefined mixture is a property record like any
        // other -- resolve it through RecordResolver so a SEALED case reads its
        // own MIRRORED constant/mixtures/<token>.dat and NEVER the installation
        // catalogue (resolveRecord returns an empty path when sealedStrict and
        // the record is absent locally -> the token is treated as a plain
        // component, exactly as an unknown catalogue file would be).
        const fs::path mixFile =
            records::resolveRecord("mixtures/" + token + ".dat");
        if (mixFile.empty() || !fs::exists(mixFile))
        {
            // Plain component token -- keep it (dedup defensively).
            if (!already(token)) out.push_back(token);
            else if (thermoAnnounce())
                std::cerr << "[mixture] component '" << token
                          << "' already present -- duplicate dropped.\n";
            continue;
        }

        // It is a predefined mixture: read members + fractions.
        DictPtr mix = Dictionary::fromFile(mixFile.string());
        auto members = mix->lookupDictList("members");
        if (members.empty())
            throw std::runtime_error(
                "mixture '" + token + "': 'members' list is empty ("
                + mixFile.string() + ")");

        std::string announce = "[mixture] '" + token + "' -> ";
        bool first = true;
        for (const auto& m : members)
        {
            const std::string comp = m->lookupWord("component");
            const scalar      x    = m->lookupScalar("x");

            if (!first) announce += " + ";
            first = false;
            announce += comp + " (" + std::to_string(x) + ")";

            // Seed accumulates even across mixtures sharing a member.
            seedByName[comp] += x;
            if (membersByToken) (*membersByToken)[token][comp] = x;   // per-token membership

            if (already(comp))
            {
                if (thermoAnnounce())
                    std::cerr << "[mixture] reconciliation: '" << token
                              << "' member '" << comp << "' is already in the "
                                 "component set -- expanded ONCE (its mole "
                                 "fraction still seeds the feed).\n";
                continue;
            }
            out.push_back(comp);
        }
        announce += "  [" + mixFile.string() + "]";
        if (thermoAnnounce()) std::cerr << announce << "\n";
    }

    return out;
}

sVector ThermoPackage::mixtureSeedVector() const
{
    if (mixtureSeed_.empty()) return {};
    sVector z(components_.size(), 0.0);
    scalar sum = 0.0;
    for (const auto& [i, x] : mixtureSeed_) { z[i] = x; sum += x; }
    if (sum > 0.0) for (auto& v : z) v /= sum;
    return z;
}

bool ThermoPackage::isHenrySolute(std::size_t i) const
{
    // MIRRORS the Henry branch in Kvec below (same predicate, one truth): a
    // `role solute;` component OR an assembly-declared solute, with a named
    // solvent and an existing (solute, solvent) Henry pair.
    if (i >= n() || solventName_.empty()) return false;
    const std::string& role = components_[i].role();
    const bool declared = std::find(declaredSolutes_.begin(),
        declaredSolutes_.end(), components_[i].name()) != declaredSolutes_.end();
    return (role == "solute" || declared)
        && HenrysLawRegistry::has(components_[i].name(), solventName_);
}

const HenryMixedSolventActivity* ThermoPackage::mixedHenry() const
{
    return activity_ ? activity_->asHenryMixedSolvent() : nullptr;
}

bool ThermoPackage::hasMixedHenryGroup() const { return mixedHenry() != nullptr; }

bool ThermoPackage::isMixedHenrySolute(std::size_t i) const
{
    const HenryMixedSolventActivity* hm = mixedHenry();
    return hm && hm->isSolute(i);
}

const std::vector<std::string>& ThermoPackage::henrySolvents() const
{
    static const std::vector<std::string> none;
    const HenryMixedSolventActivity* hm = mixedHenry();
    return hm ? hm->solventNames() : none;
}

const std::string& ThermoPackage::henryMixedLiquidSolvent(const sVector& x) const
{
    const HenryMixedSolventActivity* hm = mixedHenry();
    if (!hm)
        throw std::runtime_error("ThermoPackage::henryMixedLiquidSolvent: the"
            " package declares no mixed-solvent Henry group");
    return components_[hm->dominantSolvent(x)].name();
}

void ThermoPackage::refuseMixedHenryGroup(const std::string& who,
                                          const std::string& why) const
{
    const HenryMixedSolventActivity* hm = mixedHenry();
    if (!hm) return;
    std::string su;
    for (const auto& s : hm->soluteNames()) su += (su.empty() ? "" : ", ") + s;
    throw std::runtime_error(who + ": the package declares a mixed-solvent"
        " Henry group (solutes " + su + " over the solvents "
        + hm->solventList() + "); " + why);
}

scalar ThermoPackage::mixedHenryLegEnthalpy(std::size_t i, scalar T) const
{
    const HenrysLaw& hl = mixedHenry()->record(i, 0);      // r
    return components_[i].h_pure_ig(T) + hl.dissolutionEnthalpy(T);
}

scalar ThermoPackage::mixedHenryLegEntropy(std::size_t i, scalar T) const
{
    const HenrysLaw& hl = mixedHenry()->record(i, 0);      // r
    return components_[i].s_pure_ig(T) + hl.dissolutionEnthalpy(T) / T
         - constant::R * (hl.lnH(T) - std::log(constant::Pref));
}

scalar ThermoPackage::mixedHenryHeat(scalar T, const sVector& x) const
{
    const HenryMixedSolventActivity* hm = mixedHenry();
    return hm ? hm->hHenry(T, x) : 0.0;
}

void ThermoPackage::henryRungGuard(std::size_t i) const
{
    if (activity_ && !dynamic_cast<const IdealSolution*>(activity_.get()))
        throw std::runtime_error("Henry caloric rung: solute '"
            + components_[i].name() + "' in solvent '" + solventName_
            + "' is priced at infinite dilution (h_ig + dHdiss, s_ig + dHdiss/T"
              " - R ln(H/P0)); a package whose activity model is not ideal would"
              " count G^E on top of it.  Use `model ideal` with the diluteSolution"
              " formulation.");
}

scalar ThermoPackage::henryLegEnthalpy(std::size_t i, scalar T) const
{
    henryRungGuard(i);
    const auto& hl = HenrysLawRegistry::byPair(components_[i].name(), solventName_);
    return components_[i].h_pure_ig(T) + hl.dissolutionEnthalpy(T);
}

const electrolyte::GasEntry* ThermoPackage::setHenryEntry(std::size_t i) const
{
    if (!reactive_ || i >= n() || !reactive_->carriesExcessEnthalpy()) return nullptr;
    for (const auto& g : reactive_->speciation().gases())
        if (g.gas == components_[i].name() && g.fromComponent.empty()
            && g.kt.hasAnalytic && g.source.rfind("set ", 0) == 0)
            return &g;
    return nullptr;
}

scalar ThermoPackage::setHenryLnH(std::size_t i, scalar T) const
{
    const auto* g = setHenryEntry(i);
    if (!g)
        throw std::logic_error("setHenryLnH: component '" + components_[i].name()
            + "' is not a set-Henry gas of this package");
    //  log10 K = -log10 H + log10(1000/M_w) + log10(101325) (the loader,
    //  SpeciationSolver.cpp, gasLiquidEquilibrium entries).
    const scalar l10 = std::log(10.0);
    return l10 * (std::log10(1000.0 / electrolyte::ENRTLActivity::Mw)
                  + std::log10(101325.0)
                  - electrolyte::SpeciationSolver::analyticLogK(g->kt.a, T));
}

scalar ThermoPackage::setHenryLegEntropy(std::size_t i, scalar T) const
{
    const auto* g = setHenryEntry(i);
    if (!g)
        throw std::logic_error("setHenryLegEntropy: component '"
            + components_[i].name() + "' is not a set-Henry gas of this package");
    return components_[i].s_pure_ig(T)
         + electrolyte::SpeciationSolver::dH_T(false, 0.0, g->kt, T) / T
         - constant::R * (setHenryLnH(i, T) - std::log(constant::Pref));
}

scalar ThermoPackage::henryLegEntropy(std::size_t i, scalar T) const
{
    henryRungGuard(i);
    const auto& hl = HenrysLawRegistry::byPair(components_[i].name(), solventName_);
    return components_[i].s_pure_ig(T) + hl.dissolutionEnthalpy(T) / T
         - constant::R * (hl.lnH(T) - std::log(constant::Pref));
}

void ThermoPackage::henryPressureLeg(std::size_t i, scalar T, scalar P,
                                     scalar& h, scalar& s) const
{
    h = 0.0; s = 0.0;
    const auto& hl = HenrysLawRegistry::byPair(components_[i].name(), solventName_);
    const scalar v = hl.v_inf();
    if (!(v > 0.0)) return;
    scalar Ps = 0.0, dPs = 0.0;
    const std::size_t sIdx = indexOf(solventName_);
    if (hasSaturationCurve(sIdx))
    {
        Ps  = Psat(sIdx, T);
        dPs = Ps * dlnPsatdT(sIdx, T);
    }
    h = v * (P - Ps) + T * v * dPs;
    s = v * dPs;
}

// ---- VAPOUR ASSOCIATION (DEV.md 4c C201 item 1, piece 2) ----------------
//
//  Which component associates is resolved ONCE per package, from the
//  component's own formula and CAS against the chemistry/ records the case's
//  resolver sees (`vapourAssociation::find`, the ONE parser -- the same call
//  `Component::datumBridge298` makes, so the liquid bridge and the vapour can
//  never disagree about whether a substance dimerises).
std::size_t ThermoPackage::associatingComponent() const
{
    //  Read by every thread of a parallel Jacobian: the latch is a CacheFlag
    //  (no lock on a hit), the one resolution runs under legLock_ and sets the
    //  latch LAST, so a reader that sees it sees the index and the record.
    if (associationResolved_.get()) return associationIndex_;
    std::lock_guard<std::recursive_mutex> associationLock(legLock_);
    if (!associationResolved_.get())
    {
        associationIndex_    = n();
        for (std::size_t i = 0; i < n(); ++i)
        {
            const std::string& f = components_[i].formula();
            if (f.empty() || !components_[i].hasVaporPressure()) continue;
            if (auto d = vapourAssociation::find(f, components_[i].cas()))
            {
                if (associationIndex_ != n())
                    throw std::runtime_error("ThermoPackage: two components"
                        " carry a curated vapour dimerisation ('"
                        + components_[associationIndex_].name() + "' and '"
                        + components_[i].name() + "').  The associated"
                        " ideal-gas vapour is built for ONE (cross-"
                        "association is a later, deliberate slice).");
                associationIndex_ = i;
                associationDim_   = *d;
            }
        }
        associationResolved_.set();
    }
    return associationIndex_;
}

bool ThermoPackage::vapourAssociationPriced() const
{
    const std::size_t a = associatingComponent();
    if (a >= n() || !eos_) return false;
    const std::string& nm = components_[a].name();
    if (vleWorld_ == "phiPhi" || !eos_->isIdeal())
    {
        //  An EoS vapour keeps its EoS: the association is NOT added on top
        //  of a model that was never fitted with it (no silent double
        //  treatment) -- and that is said, once per run.
        const std::string key = "vapourAssociationNotPriced:" + nm;
        if (!AdvisoryLog::instance().passHas(key)
            && AdvisoryLog::instance().addAnnouncedOnce(key, "thermo",
                   "warning", "vapour association " + nm,
                   "the vapour of '" + nm + "' associates (" +
                   associationDim_.record + ") but this package's vapour is "
                   + eos_->modelName() + ", which keeps its own fugacity and"
                   " enthalpy: the dimerisation is NOT priced in this vapour"
                   " (the liquid stays bridged to the monomer datum)."))
            std::cerr << "[thermo] vapour association of " << nm
                      << " NOT priced: the vapour model is "
                      << eos_->modelName() << " (an equation of state keeps"
                         " its own fugacity and enthalpy)\n";
        return false;
    }
    const std::string key = "vapourAssociationPriced:" + nm;
    if (!AdvisoryLog::instance().passHas(key)
        && AdvisoryLog::instance().addAnnouncedOnce(key, "thermo", "info",
               "vapour association " + nm,
               "ideal-gas vapour of '" + nm + "' is the equilibrium monomer +"
               " dimer mixture (logK25 = "
               + std::to_string(associationDim_.logK25) + " atm^-1, dH = "
               + std::to_string(associationDim_.dH / 1000.0)
               + " kJ/mol dimer, " + associationDim_.record + ", source: "
               + associationDim_.source + "): fugacity = the monomer partial"
               " pressure, liquid referenced to the monomer saturation"
               " pressure, vapour enthalpy carries the association heat."))
        std::cerr << "[thermo] vapour association of " << nm
                  << " priced in the ideal-gas vapour (chemical theory:"
                     " monomer + dimer at equilibrium; "
                  << associationDim_.record << ")\n";
    return true;
}

bool ThermoPackage::phiSatActive() const
{
    return eos_ && !eos_->isIdeal() && vleWorld_ != "phiPhi"
        && !hasElectrolyte();
}

scalar ThermoPackage::refFactor(std::size_t i, scalar T, scalar P) const
{
    if (!phiSatActive()) return 1.0;
    if (pureFluid_.count(i) || !components_[i].hasVaporPressure()) return 1.0;
    //  No liquid reference to correct: a nonvolatile (K = 0) and a gas-only
    //  species (K = kNoLiquidK) never read one.
    if (components_[i].isNonvolatile() || components_[i].isGasOnly()) return 1.0;
    return liquidReferenceFactor(*eos_, components_[i], i, n(), T, P,
                                 Psat(i, T),
                                 [this, i](scalar Tx) { return Psat(i, Tx); });
}

scalar ThermoPackage::pureLiquidReference(std::size_t i, scalar T,
                                          scalar P) const
{
    const scalar ps = Psat(i, T);
    return phiSatActive() ? ps * refFactor(i, T, P) : ps;
}

scalar ThermoPackage::liquidReferenceFugacity(std::size_t i, scalar T,
                                              scalar P) const
{
    //  C729 S2: a mixed-group Henry solute is referenced to infinite dilution
    //  in the group's first solvent, f_ref = H_i,r(T); gamma_i carries the rest.
    if (const HenryMixedSolventActivity* hm = mixedHenry(); hm && hm->isSolute(i))
        return hm->referenceFugacity(i, T);
    const scalar ref = PsatLiquidReference(i, T);
    return phiSatActive() ? ref * refFactor(i, T, P) : ref;
}

void ThermoPackage::bindVapourReference()
{
    const EquationOfState* e = phiSatActive() ? eos_.get() : nullptr;
    for (auto& p : phases_) if (p) p->rebindVapourEos(e);
}

scalar ThermoPackage::PsatLiquidReference(std::size_t i, scalar T) const
{
    const scalar ps = Psat(i, T);
    if (i != associatingComponent() || !vapourAssociationPriced()
        || !(ps > 0.0))
        return ps;
    constexpr scalar atm = 101325.0;
    return vapourAssociation::saturated(associationDim_, T, ps / atm)
               .pMonoAtm * atm;
}

vapourAssociation::AssociationResidual
ThermoPackage::vapourAssociationResidual(scalar T, scalar P,
                                         const sVector& y) const
{
    vapourAssociation::AssociationResidual r;
    const std::size_t a = associatingComponent();
    if (a >= n() || !vapourAssociationPriced()) return r;
    scalar s = 0.0;
    for (std::size_t i = 0; i < n() && i < y.size(); ++i)
        if (y[i] > 0.0) s += y[i];
    if (!(s > 0.0)) return r;
    const scalar yA = (a < y.size() && y[a] > 0.0) ? y[a] / s : 0.0;
    return vapourAssociation::idealGasResidual(associationDim_, T, P, yA);
}

sVector ThermoPackage::vapourAssociationLnPhi(scalar T, scalar P,
                                              const sVector& y) const
{
    sVector lp(n(), 0.0);
    const std::size_t a = associatingComponent();
    if (a >= n() || !vapourAssociationPriced()) return lp;
    const auto r = vapourAssociationResidual(T, P, y);
    for (std::size_t i = 0; i < n(); ++i)
        lp[i] = (i == a) ? r.lnPhiA : r.lnPhiOther;
    return lp;
}

bool ThermoPackage::vapourFugacityDependsOnComposition() const
{
    return (eos_ && !eos_->isIdeal()) || vapourAssociationPriced();
}

//  One formulation, one K: the component of the vector (a phi-phi package used to
//  answer a gamma-phi K here, 18.8 % away on propane/n-butane).
scalar ThermoPackage::K(std::size_t i, scalar T, scalar P,
                        const sVector& x, const sVector& y) const
{
    return Kvec(T, P, x, y).at(i);
}

sVector ThermoPackage::Kvec(scalar T, scalar P,
                            const sVector& x, const sVector& y) const
{
    //  A VAPOUR-LIQUID K-VALUE NEEDS A VAPOUR PHASE, AND A PACKAGE WITHOUT
    //  ONE MUST SAY SO RATHER THAN SEGFAULT (2026-09-08).
    //
    //  `eos_` is a CONVENIENCE HANDLE on the first vapour phase (see the
    //  header, line 57), so it is null in a package that declares none --
    //  the SLE shape one liquid + one crystallising solid, which
    //  `flash21_freeze_concentration` is the witness for.  Every other site
    //  that reads it guards with `hasEos()`; this one dereferenced it, and
    //  `H_residual`/`S_residual` two hundred lines away already carry the
    //  `eos_ ? ... : 0.0` that shows the handle was always known to be
    //  nullable here.
    //
    //  Nothing had ever asked, which is why it stood: the energy report's
    //  incipient-phase test was the first caller to reach a vapourless
    //  package, and it arrived by being allowed to run on every unit rather
    //  than only on units that declare a duty.  The caller now asks
    //  `hasEos()` first -- but a null dereference behind a public method is
    //  a crash the next caller inherits in silence, and a SIGSEGV cannot be
    //  caught by the `catch (const std::exception&)` that surrounds most
    //  callers of this function.  So it refuses by name, here, once.
    if (!eos_)
        throw std::runtime_error(
            "ThermoPackage::Kvec: this package declares NO vapour phase, so"
            " there is no vapour-liquid K-value to compute.  A K-value is the"
            " ratio of a component's fugacity in the vapour to its fugacity in"
            " the liquid; with no vapour phase the numerator does not exist."
            "  If two condensed phases were meant, ask for the pair"
            " explicitly (Kvec_phases); if a vapour was meant, declare one in"
            " the case's thermoPhysPropDict.");

    // World 2 (phi-phi): K_i = phi_i^L(x)/phi_i^V(y), the SAME cubic both
    // phases -- one Gibbs surface, two roots.  Composition dependence is
    // handled by the flash's own outer iteration (it re-calls Kvec at the
    // current x,y exactly as it does for gamma(x)).
    if (vleWorld_ == "phiPhi")
    {
        const auto phiV = eos_->phi      (T, P, y);
        const auto phiL = eos_->phiLiquid(T, P, x);
        sVector Kpp(n());
        for (std::size_t i = 0; i < n(); ++i)
        {
            if (components_[i].hasNoLiquidModel() && !pureFluid_.count(i)
                && !absentNoLiquidModel(i, x, y))
                components_[i].refuseNoLiquidModel(          // C458 slice 2
                    "its liquid-root fugacity coefficient (a phi-phi K-value)");
        }
        for (std::size_t i = 0; i < n(); ++i)
            Kpp[i] = (components_[i].isGasOnly() || absentNoLiquidModel(i, x, y))
                   ? kNoLiquidK      // C458
                   : (phiV[i] > 0.0) ? phiL[i] / phiV[i] : 0.0;
        return Kpp;
    }
    return KvecAtGamma(T, P, x, y, activity_->gamma(T, x));
}

sVector ThermoPackage::gammaForK(scalar T, const sVector& x) const
{
    return activity_->gamma(T, x);
}

bool ThermoPackage::liquidGammaIndependentOfVapour() const
{
    return eos_ != nullptr && vleWorld_ != "phiPhi";
}

sVector ThermoPackage::KvecAtGamma(scalar T, scalar P,
                                   const sVector& x, const sVector& y,
                                   const sVector& gam) const
{
    auto phi = eos_     ->phi  (T, P, y);
    sVector K(n());
    const HenryMixedSolventActivity* mixedHenryGroup = mixedHenry();
    for (std::size_t i = 0; i < n(); ++i)
    {
        //  C729 S2: a solute of the liquid's mixed-solvent Henry group,
        //  K = gamma_i H_i,r(T) / (phi_i P) with gamma_i = H_i,mix/H_i,r from
        //  the decorator (the product, never exp(ln H_mix): it is the form
        //  the fixed-gamma callers and the named liquid phases use too).
        if (mixedHenryGroup && mixedHenryGroup->isSolute(i))
        {
            K[i] = gam[i] * mixedHenryGroup->referenceFugacity(i, T) / (phi[i] * P);
            continue;
        }
        // Nonvolatile solutes (NaCl, glucose,...) never enter the
        // vapour: K = 0 identically.  A GAS-ONLY species (OH, H, O; C458)
        // never enters the liquid: the non-condensable cap.
        const std::string& role = components_[i].role();
        if (components_[i].isNonvolatile()) { K[i] = 0.0; continue; }
        if (components_[i].isGasOnly())     { K[i] = kNoLiquidK; continue; }
        if (absentNoLiquidModel(i, x, y))   { K[i] = kNoLiquidK; continue; }

        // Solutes (CO2, NH3, O2, H2S,...) follow Henry's law when an
        // entry exists for (solute, solvent).  Otherwise fall back to
        // the Raoult/γ-φ form below.
        const bool henrySolute = (role == "solute"
             || std::find(declaredSolutes_.begin(), declaredSolutes_.end(),
                          components_[i].name()) != declaredSolutes_.end());
        if (henrySolute && !solventName_.empty()
         && HenrysLawRegistry::has(components_[i].name(), solventName_))
        {
            const auto& hl = HenrysLawRegistry::byPair(components_[i].name(), solventName_);
            // Full unsymmetric-convention gas solubility (Prausnitz Ch. 10):
            //   y phi^V P = x gamma2* H(T) exp[ v_inf (P - Ps_solvent)/RT ]
            // -> K = gamma2* H(T) Poynting / (phi^V P).  With v_inf = A = 0
            // this is the textbook H/P at low P (phi^V -> 1), byte-identical;
            // v_inf > 0 adds the Krichevsky-Kasarnovsky Poynting term and
            // margulesA != 0 the Krichevsky-Ilinskaya activity coefficient.
            scalar Hcorr = hl.H(T);
            if (hl.v_inf() > 0.0)
            {
                // Poynting anchored at the SOLVENT's saturation pressure.
                scalar Ps = 0.0;
                const std::size_t sIdx = indexOf(solventName_);
                if (hasSaturationCurve(sIdx))
                    Ps = Psat(sIdx, T);
                Hcorr *= std::exp(hl.v_inf() * (P - Ps)
                                  / (constant::R * T));
            }
            if (hl.margulesA() != 0.0)
            {
                // Unsymmetric gamma2*: ln g2* = (A/RT)(x1^2 - 1), x1 = solvent.
                const scalar x1 = x[indexOf(solventName_)];
                Hcorr *= std::exp(hl.margulesA() / (constant::R * T)
                                  * (x1 * x1 - 1.0));
            }
            K[i] = Hcorr / (phi[i] * P);
            continue;
        }

        K[i] = gam[i] * (phiSatActive() ? Psat(i, T) * refFactor(i, T, P)
                                        : Psat(i, T)) / (phi[i] * P);
    }
    //  THE ASSOCIATED IDEAL-GAS VAPOUR (DEV.md 4c C201 item 1, piece 2):
    //  K_i = gamma_i Psat_ref,i / (phi_i phi_assoc,i P), with the associating
    //  component referenced to its MONOMER saturation pressure.  Applied to
    //  every volatile (the dimer changes the true mole count every partial
    //  pressure is taken over); a Henry solute takes the vapour factor only,
    //  its liquid side is the Henry constant.  Skipped entirely -- not
    //  multiplied by 1 -- when nothing associates, so every other package is
    //  byte-identical.
    if (associatingComponent() < n() && vapourAssociationPriced())
    {
        const std::size_t a = associatingComponent();
        const sVector lp = vapourAssociationLnPhi(T, P, y);
        for (std::size_t i = 0; i < n(); ++i)
        {
            if (K[i] == 0.0) continue;
            K[i] /= std::exp(lp[i]);
            if (i == a && !isHenrySolute(i) && !isMixedHenrySolute(i))
            {
                const scalar ps = Psat(i, T);
                if (ps > 0.0) K[i] *= PsatLiquidReference(i, T) / ps;
            }
        }
    }
    return K;
}

//  ---- The K-values an equilibrium STAGE sees (sour-water scope S1) ------
//
//  Molecular package: this IS Kvec, forwarded, so every existing column is
//  bit-identical.  Reactive package: the stage's own flash, read back as
//  effective apparent K.  The dispatch is on what the PACKAGE declares,
//  never on the calling unit -- a tray and a flash in the same world must
//  get the same chemistry.
sVector ThermoPackage::stageK(scalar T, scalar P, const sVector& zStage,
                              const sVector& x, const sVector& y) const
{
    if (!hasReactiveEquilibrium())
        return Kvec(T, P, x, y);

    //  The stage's own equilibrium, on its own overall composition.  F is
    //  the per-mole-of-feed basis the result's xApp/yApp already use, so 1
    //  is not a placeholder: it is the basis.
    //
    //  A REFUSAL FROM IN HERE MUST NAME THE STATE THAT PROVOKED IT.  The
    //  caller is a column solver taking finite differences: it asks for
    //  equilibrium at hundreds of trial compositions the author never
    //  wrote, and a bare "the chemistry set does not form species X"
    //  sends them auditing curated records that are perfectly correct.
    //  The trial (T, z) is the missing half of the sentence, so it is
    //  appended -- the exception is re-thrown, never swallowed.
    //  THE TRIAL COMPOSITION IS PROJECTED ONTO THE SIMPLEX, AND IT SAYS SO.
    //  A Newton taking finite differences on a column overshoots, and a
    //  minor component is where it overshoots first: on the sour-water
    //  witness CO2 was proposed at -8.5e-4 while it is fed at 8e-3.  A
    //  NEGATIVE AMOUNT IS NOT A STATE -- there is no liquid whose CO2
    //  content is minus a thousandth, and pricing one is not something the
    //  model can be asked to do.  The choice is between refusing (which
    //  stops a column solve that was going to converge) and pricing the
    //  nearest physical composition (which is what a MESH needs).  We price
    //  it, and we ANNOUNCE it -- the no-silent-crutch rule: a solver aid is
    //  allowed, disguising one is not.
    //
    //  The rule is deliberately narrow.  A NEGATIVE entry is clamped to a
    //  floor, because negative means the solver overshot a component that
    //  is genuinely in the problem.  An entry that is EXACTLY ZERO stays
    //  zero, because zero means absent, and absent means absent.
    constexpr scalar kSimplexFloor = 1.0e-12;
    sVector zTrial = zStage;
    bool projected = false;
    for (auto& v : zTrial)
        if (v < 0.0) { v = kSimplexFloor; projected = true; }
    if (projected)
    {
        scalar s = 0.0;
        for (auto v : zTrial) s += v;
        if (s > 0.0) for (auto& v : zTrial) v /= s;
        if (!stageProjectionAnnounced_)
        {
            stageProjectionAnnounced_ = true;
            std::cout << "  [stageK] a trial stage composition arrived with a"
                         " NEGATIVE amount and was projected onto the physical"
                         " simplex (negatives -> " << kSimplexFloor
                      << ", renormalised) before the chemistry was solved.\n"
                         "           Announced once, and declared: the column's"
                         " Newton proposes states that are not liquids on its"
                         " way to one that is.  It does not touch the converged"
                         " answer, whose composition is positive -- if it did,"
                         " the residual could not have reached zero.\n";
        }
    }

    auto withStageState = [&](const std::exception& ex) -> std::runtime_error
    {
        std::ostringstream st;
        st << ex.what() << "\n  [stage state] T = " << T << " K, P = "
           << (P * 1.0e-5) << " bar, z =";
        for (std::size_t i = 0; i < n() && i < zStage.size(); ++i)
            st << "  " << components_[i].name() << "=" << zStage[i];
        st << "\n  (this equilibrium was asked for by a STAGE, at a trial"
              " composition the solver proposed -- not by the case's own"
              " input.  A negative or vanishing amount here is a solver"
              " excursion, not a curation gap.)";
        return std::runtime_error(st.str());
    };

    electrolyte::ReactiveVLEResult r;
    try
    {
        r = equilibrate(T, P, 1.0, zTrial, 0);
    }
    catch (const electrolyte::ReactiveVLE::NonConvergence&)
    {
        //  THE TWO-PHASE NEWTON HAS NO INTERIOR ANSWER AT EVERY TRIAL A
        //  COLUMN PROPOSES.  A MESH initialisation ramps T across the
        //  column, and the hot end of the ramp can sit ABOVE the mixture's
        //  two-phase band -- there is no V/F in (0,1) there, and the
        //  reactive Newton stalls (measured: stripper01's 8-stage ramp put
        //  its bottom guess at Tf + 15 = 375 K on a feed whose band ends
        //  lower; column13's 4-stage ramp never visited such a point, which
        //  is why the hole was invisible).  Refusing to price the trial
        //  refuses to solve the column, exactly like the subsaturated case.
        //
        //  So the SAME construction is used from the other side: the stage K
        //  is taken INCIPIENT over the fully speciated v = 0 liquid --
        //  hypothetical at this T, in precisely the sense gamma*Psat above
        //  the bubble point is -- through the probe that skips the two-phase
        //  Newton.  K_i = (p_i^eq/P)/x_i, the formula the subsaturated
        //  branch below already applies; the K surface is then continuous
        //  across the whole band and the MESH can walk home.  At a CONVERGED
        //  stage the bubble-point residual pins the state to saturation,
        //  where the incipient and two-phase constructions agree -- so this
        //  aid shapes the path, never the answer.  Announced once (the
        //  no-silent-crutch rule); a REFUSAL (missing record, unpriceable
        //  species) is NOT of this type and is never absorbed here.
        if (!stageIncipientAnnounced_)
        {
            stageIncipientAnnounced_ = true;
            std::cout << "  [stageK] a trial state's two-phase equilibrium"
                         " did not converge (a trial T outside the mixture's"
                         " two-phase band -- no interior V/F exists there)."
                         "  K taken INCIPIENT over the hypothetical speciated"
                         " liquid, the same construction the subsaturated"
                         " branch uses, so the K surface is continuous and"
                         " the MESH can walk home.\n"
                         "           Announced once, and declared: this aid"
                         " shapes the solver's path, never the answer -- a"
                         " converged stage sits at saturation, where the two"
                         " constructions agree.\n";
        }
        try
        {
            r = equilibrate(T, P, 1.0, zTrial, 0, /*subsaturatedProbe*/ true);
        }
        catch (const std::exception& ex2)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            throw withStageState(ex2);
        }
    }
    catch (const std::exception& ex)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        throw withStageState(ex);
    }

    //  A STAGE K-VALUE IS AN INCIPIENT QUANTITY.  This is the definition,
    //  and getting it wrong is invisible in a flash and fatal in a column.
    //
    //  The first version read K = yApp/xApp off the flash.  That is right
    //  whenever the trial state is two-phase and WRONG the moment it is
    //  not: a subsaturated liquid has yApp == 0 for every component, so the
    //  column receives a column of zeros, every bubble-point residual reads
    //  -1, the Jacobian is singular in T, and the MESH stops without moving
    //  ("Newton iters: 0", measured on the sour-water witness).  A column
    //  ASKS ABOUT LIQUIDS, most of which are below their bubble point on
    //  the way to the answer; refusing to price them is refusing to solve.
    //
    //  So the subsaturated branch uses the equilibrium partial pressures
    //  the reactive VLE already computes over the fully speciated liquid:
    //
    //      K_i = (p_i^eq / P) / x_i
    //
    //  which is the ordinary gamma-phi K generalised to a liquid whose
    //  speciation sets the volatility.  The two branches AGREE where they
    //  meet -- at a two-phase state the partials sum to P by construction,
    //  so p_i/P is y_i -- and the two-phase branch is kept because there
    //  the partials must be taken over the CONVERGED liquid, which is not
    //  the feed the pre-check speciated.
    const bool incipient = (r.V_over_F <= 0.0) && (r.pEqAtm.size() >= n());
    constexpr scalar kAtm = 101325.0;

    sVector K(n(), 0.0);
    for (std::size_t i = 0; i < n() && i < r.xApp.size(); ++i)
    {
        //  ABSENT MEANS ABSENT.  A component in neither phase has no
        //  partition coefficient; returning 0 says that, where y/x would
        //  divide by zero and any invented finite value would put a number
        //  where the model has none.
        if (r.xApp[i] <= 0.0)
        {
            const scalar up = incipient
                ? r.pEqAtm[i]
                : (i < r.yApp.size() ? r.yApp[i] : 0.0);
            //  A volatile exhausted from the liquid has K -> infinity; the
            //  stage K is a FINITE cap, announced once (audit H1, C245
            //  slice 3: an inf poisons a finite-difference Jacobian row).
            constexpr scalar kCap = kNoLiquidK;   // one cap, two readers (C458)
            if (up > 0.0)
            {
                static bool capAnnounced = false;
                if (!capAnnounced)
                {
                    capAnnounced = true;
                    std::cout << "  [stageK] a component absent from the"
                                 " liquid but present in the vapour has no"
                                 " finite K; priced at the cap K = 1e12"
                                 " (announced once).\n";
                }
            }
            K[i] = (up > 0.0) ? kCap : 0.0;
            continue;
        }
        K[i] = incipient
             ? (r.pEqAtm[i] * kAtm / P) / r.xApp[i]
             : (i < r.yApp.size() ? r.yApp[i] : 0.0) / r.xApp[i];
    }
    return K;
}

sVector ThermoPackage::Kvec_Raoult(scalar T, scalar P, const sVector* z) const
{
    sVector K(n());
    for (std::size_t i = 0; i < n(); ++i)
    {
        //  C729 S2: a mixed-group Henry solute seeds at H_i,r(T)/P.
        if (isMixedHenrySolute(i))
        {
            K[i] = mixedHenry()->referenceFugacity(i, T) / P;
            continue;
        }
        if (z && absentNoLiquidModel(i, *z, *z)) { K[i] = kNoLiquidK; continue; }
        const std::string& role = components_[i].role();
        if (components_[i].isNonvolatile()) { K[i] = 0.0; continue; }
        if (components_[i].isGasOnly())     { K[i] = kNoLiquidK; continue; }
        const bool henrySolute = (role == "solute"
             || std::find(declaredSolutes_.begin(), declaredSolutes_.end(),
                          components_[i].name()) != declaredSolutes_.end());
        if (henrySolute && !solventName_.empty()
         && HenrysLawRegistry::has(components_[i].name(), solventName_))
        {
            const auto& hl = HenrysLawRegistry::byPair(components_[i].name(), solventName_);
            K[i] = hl.H(T) / P;
            continue;
        }
        K[i] = Psat(i, T) / P;
    }
    return K;
}

sVector ThermoPackage::saturatedLiquidBasis(const sVector& x,
                                            const std::string& state) const
{
    refuseGasOnlyWithoutVapour(x, state);
    bool any = false;
    for (std::size_t i = 0; i < n() && i < x.size(); ++i)
        if (components_[i].isGasOnly() && x[i] > 0.0) any = true;
    if (!any) return x;
    sVector b = x;
    scalar s = 0.0;
    for (std::size_t i = 0; i < b.size(); ++i)
    {
        if (i < n() && components_[i].isGasOnly()) b[i] = 0.0;
        s += b[i];
    }
    if (!(s > 0.0)) return x;
    for (auto& v : b) v /= s;
    return b;
}

void ThermoPackage::refuseGasOnlyWithoutVapour(const sVector& z,
                                               const std::string& state) const
{
    //  THE ONE HOME of the no-vapour refusal (DEV.md 4c C458).  Until the
    //  ruling a radical carried `role nonvolatile;` and K = 0 sent it to the
    //  LIQUID; a gas-only species has no condensed phase and no data for
    //  one, so a state that offers it none is not a state the model can
    //  price.  It is named and refused, never re-routed.
    //
    //  PRESENT means above the cap's own trace.  A flash that keeps the
    //  species in its vapour leaves at most z / kNoLiquidK of it in the
    //  liquid outlet; that condensate is a liquid with a dissolved trace
    //  (priced on the species' ideal-gas leg, Component::gasOnlyLiquidLeg),
    //  and a later step that re-flashes or bubble-points it must not refuse
    //  over a number the model itself put there (found on the witness's
    //  condensate, flash23).  Above 1/kNoLiquidK the cap alone makes
    //  g(V=0) > 0, which is why the flash's subcooled verdict never needs
    //  this call.
    //
    //  THE TRACE LEVEL (point 6, slice 2).  PRESENT means above
    //  kGasOnlyTrace (1 ppm), not above the cap's own residue: a radical
    //  trace a mechanism leaves (1e-10) carried into a later bubble point is
    //  not a state the model should refuse at the edge.  At or below the
    //  level the species is announced once (saturatedLiquidBasis drops it
    //  from the bubble sum; an LL/SLE split carries it on its ideal-gas leg).
    std::string names, traces;
    for (std::size_t i = 0; i < n() && i < z.size(); ++i)
    {
        if (!components_[i].isGasOnly() || !(z[i] > 0.0)) continue;
        if (z[i] > kGasOnlyTrace)
            names += (names.empty() ? "'" : ", '") + components_[i].name() + "'";
        else if (z[i] > 1.0 / kNoLiquidK)
            traces += (traces.empty() ? "'" : ", '") + components_[i].name() + "'";
    }
    if (names.empty() && !traces.empty()
        && AdvisoryLog::instance().add("thermo", "info",
               "gasOnlyTrace " + traces,
               "gas-only trace " + traces + " (<= 1e-6) in " + state
               + ": carried as a trace, not refused"))
        std::cerr << "[thermo] gas-only trace " << traces << " (mole fraction"
                     " <= " << kGasOnlyTrace << ") in " << state << ": not"
                     " refused (announced once)\n";
    if (names.empty()) return;
    throw std::runtime_error(
        "gas-only species " + names + " (role gasOnly: it exists only in the"
        " gas phase, DEV.md 4c C458) present in " + state + ", which has no"
        " vapour phase to hold it.  A gas-only species is never sent to a"
        " liquid or a solid, and it has no condensed-phase data to price one."
        "  Remedy: keep the state above its dew point (raise T or lower P, or"
        " give the step a vapour outlet), or remove the species from the"
        " stream before the condensed-phase step (let its mechanism consume"
        " it).");
}

scalar ThermoPackage::Hliquid(scalar T, const sVector& x, scalar Tref) const
{
    // Pure-fluid override (IF97 et al.): a phase effectively pure in a flagged
    // component reads the fundamental-equation package on its own datum.  No
    // pressure is supplied here (sensible-datum convenience path), so we take
    // the saturated-liquid state p = psat(T) -- region 1, or region 3's liquid
    // branch above 623.15 K (the router's liquid-side convention on the line).
    // The package datum
    // cancels in h_out - h_in, exactly as the per-component sensible zero does.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, x))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            return m.h_molar(T, m.p_sat(T));
        }

    scalar h = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        // Skip components that are not present (x = 0).  Component
        // property evaluation may throw on missing data (a nonvolatile
        // solute has no Antoine / Hvap), and a multiplication by zero
        // does not save us if the call throws BEFORE the multiplication.
        if (x[i] <= 0.0) continue;
        h += x[i] * components_[i].Hliq_pure(T, Tref);
    }
    return h;
}

scalar ThermoPackage::Hvapour(scalar T, const sVector& y, scalar Tref) const
{
    // Pure-fluid override: saturated-vapour state p = psat(T) -- region 2, or
    // region 3's vapour branch above 623.15 K.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            // Just below psat, so the router lands on the vapour side of the
            // saturation line (region 2, or region 3's vapour branch).
            const scalar ps = m.p_sat(T);
            return m.h_molar(T, ps * (1.0 - 1.0e-9));
        }

    //  THE SENSIBLE DATUM HAS NO PRESSURE, so it cannot price the dimer split
    //  of an associated vapour (DEV.md 4c C201 item 1): its latent heat is
    //  the calorimetric one, to the real vapour at saturation, and that is
    //  what this surface keeps.  Said once, because the formation surface
    //  (H_real) does price it and the two then describe different vapours.
    {
        const std::size_t a = associatingComponent();
        if (a < n() && a < y.size() && y[a] > 0.0 && vapourAssociationPriced())
        {
            const std::string nm = components_[a].name();
            const std::string key = "vapourAssociationSensible:" + nm;
            if (!AdvisoryLog::instance().passHas(key)
                && AdvisoryLog::instance().addAnnouncedOnce(key, "thermo",
                       "warning", "vapour association " + nm,
                       "the sensible-datum vapour enthalpy (Hvapour, no"
                       " pressure) cannot price the dimer split of '" + nm
                       + "': it keeps the calorimetric latent heat; the"
                       " formation surface (H_real) prices the association."))
                std::cerr << "[thermo] " << nm << ": sensible-datum vapour"
                             " enthalpy keeps the calorimetric latent heat"
                             " (no pressure to split the dimer at)\n";
        }
    }
    scalar h = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        if (y[i] <= 0.0) continue;
        //  The SENSIBLE datum, asked only by a state some species of which has
        //  no formation datum: no stream enthalpy exists to agree with, and
        //  Hvap_pure adds the record's Watson latent heat (W1c).
        h += y[i] * components_[i].Hvap_pure(T, Tref);
    }
    return h;
}

scalar ThermoPackage::Hmixture(scalar T, scalar V,
                               const sVector& x, const sVector& y,
                               scalar Tref) const
{
    return (1.0 - V) * Hliquid(T, x, Tref) + V * Hvapour(T, y, Tref);
}

// ---- Pure-fluid override helpers ----------------------------------------

bool ThermoPackage::isEffectivelyPure(const sVector& z, std::size_t i,
                                      scalar thr)
{
    return i < z.size() && z[i] >= thr;
}

std::vector<std::string> ThermoPackage::pureFluidSelections() const
{
    std::vector<std::string> out;
    for (std::size_t i = 0; i < n(); ++i)
        if (pureFluid_.count(i))
            out.push_back(components_[i].name()
                          + ": PureFluidModel " + pureFluid_.at(i)->type());
    return out;
}

// A flagged pure-fluid component (IF97 water) in a REAL mixture is a hard
// error in v1 -- the method has no mixture meaning.  No silent fallback.
// Returns the component index to route through if (and only if) the phase is
// effectively pure in a flagged component; otherwise std::nullopt (= generic
// chain).  Throws LOUDLY when a flagged component is present but NOT pure.
static std::optional<std::size_t>
pureFluidRoute(const std::map<std::size_t, std::unique_ptr<PureFluidModel>>& pf,
               const std::vector<Component>& comps,
               const sVector& z)
{
    for (const auto& kv : pf)
    {
        const std::size_t i = kv.first;
        const scalar zi = (i < z.size()) ? z[i] : 0.0;
        if (zi <= 1.0e-12) continue;                 // absent: nothing to route
        if (ThermoPackage::isEffectivelyPure(z, i))
            return i;                                // pure -> use the package
        // present but mixed -> refuse, naming the component and its fraction.
        char buf[64];
        std::snprintf(buf, sizeof(buf), "%.3g", static_cast<double>(zi));
        throw std::runtime_error(
            std::string("PureFluidModel ") + kv.second->type()
            + " is a pure-water property method; component '" + comps[i].name()
            + "' is x=" + buf + " in this phase -- " + kv.second->type()
            + " cannot do mixtures (v1). Remove the pureFluids "
            + kv.second->type()
            + " selection for this case or use the generic thermo.");
    }
    return std::nullopt;
}

// ---- Ideal-gas mixture H and S (NIST/JANAF reference state) -------------
//
// Both h_pure_ig and s_pure_ig in Component throw if `standardThermochemistry` is
// absent --- the error propagates here so the caller sees exactly which
// component is missing data.

scalar ThermoPackage::H_ig(scalar T, const sVector& y) const
{
    scalar h = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        // Skip absent components (y = 0).  h_pure_ig THROWS for a species with
        // no idealGasHeatCapacity (a nonvolatile solute -- sucrose -- never in
        // the vapour), and C++ evaluates h_pure_ig(T) BEFORE the multiply, so
        // the *= 0 does not save us.  Without this guard the elements datum
        // threw on every vapour-bearing unit and the balance silently fell to
        // sensible -- the SAME guard Hliquid/Hvapour already carry.  One datum
        // everywhere (elements, 25 C); no sensible fallback.
        if (y[i] <= 0.0) continue;
        h += y[i] * components_[i].h_pure_ig(T);
    }
    return h;
}

scalar ThermoPackage::S_ig(scalar T, scalar P_Pa, const sVector& y) const
{
    constexpr scalar P_ref = 1.0e5;        // 1 bar, JANAF / NIST convention

    scalar s = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        if (y[i] != 0.0) s += y[i] * components_[i].s_pure_ig(T);   // an ABSENT species needs no ideal-gas rung (C97)
        if (y[i] > 1.0e-30)
            s -= constant::R * y[i] * std::log(y[i]);     // mixing term
    }
    s -= constant::R * std::log(P_Pa / P_ref);            // pressure term
    return s;
}

scalar ThermoPackage::Cp_ig(scalar T, const sVector& y) const
{
    scalar cp = 0.0;
    for (std::size_t i = 0; i < n(); ++i) if (y[i] != 0.0)   // an ABSENT species is skipped, as in H_ig (C97)
    {
        if (!components_[i].hasCpIdealGas())
            throw std::runtime_error(
                "ThermoPackage::Cp_ig: component '" + components_[i].name()
                + "' has no idealGasHeatCapacity block in its.dat");
        cp += y[i] * components_[i].cpIdealGas().Cp(T);
    }
    return cp;
}

//  The association residual of the ideal-gas vapour, scaled by the amount
//  the caller handed in (H_stream_formation passes the vapour half with its
//  nonvolatile share zeroed, so sum(y) need not be one).  Exactly 0 -- not a
//  computed zero -- when nothing associates.
scalar ThermoPackage::associationResidualTotal(scalar T, scalar P_Pa,
                                               const sVector& y,
                                               bool enthalpy) const
{
    const ThermoPackage& tp = *this;
    const std::size_t a = tp.associatingComponent();
    if (a >= tp.n() || a >= y.size() || !(y[a] > 0.0)
        || !tp.vapourAssociationPriced())
        return 0.0;
    scalar s = 0.0;
    for (std::size_t i = 0; i < tp.n() && i < y.size(); ++i)
        if (y[i] > 0.0) s += y[i];
    const auto r = tp.vapourAssociationResidual(T, P_Pa, y);
    return s * (enthalpy ? r.H : r.S);
}

scalar ThermoPackage::H_real(scalar T, scalar P_Pa, const sVector& y) const
{
    // Pure-fluid override (IF97 et al.): a phase effectively pure in a flagged
    // component reads the fundamental-equation package's ABSOLUTE molar
    // enthalpy directly at (T, P).  Mirrors the routing in H_stream /
    // H_stream_formation / Hliquid / Hvapour so the SAME IF97 datum is used on
    // every channel -- here it lets the rotating-machinery isentropic core
    // (Turbine / Compressor, which consume H_real / S_real) run on real steam
    // instead of the ideal gas.  Additive: only fires when a pureFluids{}
    // component is selected AND the phase is effectively pure in it; the
    // generic ideal-gas + EoS-residual path is byte-identical otherwise.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
            return pureFluid_.at(*i)->h_molar(T, P_Pa);

    return H_ig(T, y)
         + (eos_ ? eos_->H_residual(T, P_Pa, y) : 0.0)
         + associationResidualTotal(T, P_Pa, y, /*enthalpy*/ true);
}

// Default-solvent resolver for the aqueous-solution tier.  A DISSOLVED
// molecular solute (nonvolatile, crystalline-Hf datum) whose heat of solution
// lives in data/standards/solution/<solute>-<solvent>.dat sits one rung ABOVE
// the crystal on the SAME elements floor:  h_aq = Hf_crystal + dHsoln + INTcp.
// This resolves WHICH solvent the dHsoln is read for and returns dHsoln [J/mol]
// (nullopt when the component is not such a solute).
std::optional<scalar> ThermoPackage::dHsolnForSolute(std::size_t i, bool announce,
                                                     std::string* source) const
{
    if (i >= n()) return std::nullopt;
    const Component& c = components_[i];

    // Only a dissolved molecular solute with a CRYSTALLINE formation datum
    // (standardThermochemistry.referenceState pureSolid) takes the aqueous rung.  Volatile species
    // and liquid/gas-datum components are untouched (byte-identical path).
    if (!c.isNonvolatile() || !c.hasGibbsData() || c.naturalPhase() != "solid")
        return std::nullopt;

    // Resolve the solvent.  The declared Henry `solvent` wins; else DEFAULT to
    // the aqueous solvent (aqueousSolventName(), water unless declared), ANNOUNCED.
    const bool   defaulted = solventName_.empty();
    const std::string solvent = defaulted ? aqueousSolventName() : solventName_;

    if (SolutionRegistry::has(c.name(), solvent))
    {
        const SolutionPair& sp = SolutionRegistry::byPair(c.name(), solvent);
        if (source) *source = "solution/" + c.name() + "-" + solvent + ".dat";
        if (defaulted && announce)
            if (AdvisoryLog::instance().add("thermo", "info", "solution",
                    "dHsoln(" + c.name() + "): solvent not named -> DEFAULT = "
                    + solvent + "; solution/" + c.name() + "-" + solvent + ".dat"
                    + (sp.source().empty() ? "" : "  [" + sp.source() + "]")))
                std::cerr << "[thermo] dHsoln(" << c.name() << "): solvent not"
                          << " named -> DEFAULT = " << solvent << "; solution/"
                          << c.name() << "-" << solvent << ".dat\n";
        return sp.dHsoln();
    }

    // Off-default solvent named, but no matching pair -> FAIL WITH A REMEDY
    // (never silently substitute the water number).
    if (!defaulted)
        throw std::runtime_error(
            "dHsoln(" + c.name() + ") requested in solvent '" + solvent
            + "'; only the standard solution/ pairs exist (e.g. "
            + c.name() + "-water).  Provide solution/" + c.name() + "-"
            + solvent + ".dat or set `solvent water;` explicitly.");

    // Default solvent (water), no solution/ pair -- but the SUBSTANCE'S OWN
    // record may carry the dissolution heat of the solid phase THIS CASE
    // ADMITS, in the
    // `solidPhases { <phase> { equilibrium { dH ... } } }` block the
    // speciation solver already reads for K(T).  Using it here is
    // SINGLE-SOURCING, not new physics: the alternative was the caloric path
    // falling through to the ideal-gas leg, which for a nonvolatile salt is
    // forbidden outright (CLAUDE.md sec.5) -- and did not merely bend the
    // number, it made the DUTY UNAVAILABLE.  A flash that precipitates
    // 1096 mg/kg of calcite published no first law at all.
    //
    // WHICH PHASE is the CASE's declaration, never the record's order.  CaCO3
    // carries TWO polymorphs and they do not share the heat -- aragonite
    // -25731.6 J/mol, calcite -24509.8 -- so "the component's dH" would let
    // the order of the file decide the energy.  The case says
    // `chemistryDict: solidPhases ( calcite )`; a system admitting none, or
    // several that disagree, keeps its honest gap.
    //
    // The datum is the reaction the record curates (calcite + H+ = Ca2+ +
    // HCO3-, dH = -28078.8 J/mol, USGS PHREEQC).  On the elements datum with
    // the H+(aq) = 0 convention, Hf_solid + dH IS the aqueous rung of the
    // component in the master basis its own `dissolutionReaction` declares --
    // which is the same basis the speciation collapses onto.
    //
    // It comes LAST on purpose.  A curated solution/ pair wins, and so does
    // the electrolyte branch's aqueous ION reference upstream of this call:
    // NaCl and KCl keep the Parker-refit path they already had, byte for
    // byte.  This only reaches substances that had NO caloric route at all.
    {
        const auto& byPhase = c.dHdissolutionByPhase();
        if (!byPhase.empty())
        {
            bool seen = false, clash = false; scalar dh = 0.0;
            for (const auto& ph : aqueous_.solidPhases)
            {
                auto it = byPhase.find(ph);
                if (it == byPhase.end()) continue;
                if (!seen) { dh = it->second; seen = true; }
                else if (std::abs(it->second - dh)
                         > 1.0e-6 * std::max(std::abs(dh), 1.0)) clash = true;
            }
            if (seen && !clash)
            {
                if (source)
                {
                    *source = "admitted solid phase";
                    for (const auto& ph : aqueous_.solidPhases)
                        if (byPhase.count(ph)) { *source += " " + ph; break; }
                }
                if (announce && AdvisoryLog::instance().add("thermo", "info",
                        "dHsoln-solidPhase " + c.name(),
                        "from the admitted solid phase's equilibrium dH"))
                    std::cerr << "[thermo] dHsoln(" << c.name() << "): "
                              << dh * 1.0e-3 << " kJ/mol from the ADMITTED"
                                 " solid phase's own equilibrium dH (the same"
                                 " datum the speciation reads for K(T)) -- no"
                                 " solution/ pair curated\n";
                return dh;
            }
        }
    }

    // No curated heat of solution anywhere -> stays on the crystal rung.
    return std::nullopt;
}

bool ThermoPackage::hasEnthalpyDatum(std::size_t i) const
{
    if (i >= n()) return false;
    // Route 1: the ordinary formation datum.  A standardThermochemistry{} block lets
    // h_pure_ig / h_formation place the species on the elements reference
    // (the generic loop in H_liquid_formation / H_ig).
    if (components_[i].hasGibbsData()) return true;
    // Route 1b (2026-12-26): an ASSUMED datum, the identity for a conserved
    // non-volatile liquid with no measured formation enthalpy.  Opt-in by the
    // record (`assumedEnthalpyDatum pureLiquid;`); the flowsheet refuses any
    // unit that creates or consumes the component.
    if (components_[i].hasAssumedEnthalpyDatum()) return true;
    // Route 2: the electrolyte aqueous infinite-dilution ion reference.  A
    // strong electrolyte has no pure-liquid datum; H_liquid_formation places
    // its salt via aqueousSaltEnthalpy() -- but ONLY when calorimetricFit() is
    // on AND the ions carry the aqueous tier.  Gate identically so this
    // predicate never claims a datum the kernel would throw on.
    if (hasElectrolyte())
    {
        const ElectrolyteModel& el = electrolyte();
        // Gate IDENTICALLY to the kernel (forum 2026-06-28): the aqueous ion
        // reference is a datum whenever the ions carry it, independent of the
        // calorimetric L_phi fit -- else the predicate denies a datum the kernel
        // now places, resurrecting the silent sensible fallback.
        if (el.hasAqueousReference() && i == el.soluteIndex())
            return true;
    }
    // Route 3 (C631 S3a): the ion-derived leg of a strong electrolyte on the
    // REACTIVE package.  Gated by the same fact as the rung in
    // speciesPhaseEnthalpy; a bridge species without hfAq refused the build.
    if (onIonDerivedLeg(i)) return true;
    // Route 4 (C661 A2): a component that IS an aqueous species (master ion).
    if (onAqueousSpeciesLeg(i)) return true;
    return false;
}

bool ThermoPackage::onAqueousSpeciesLeg(std::size_t i) const
{
    if (i >= n()) return false;
    if (speciesLegs_.size() != n()) speciesLegs_.assign(n(), SpeciesLeg{});
    SpeciesLeg& L = speciesLegs_[i];
    if (L.resolved) return L.on;
    L.resolved = true;
    const Component& c = components_[i];
    if (!c.isNonvolatile() || c.hasCpLiquid() || c.hasGibbsData()
     || !c.hasAqueousMapping() || c.aqueousSpeciationDeclared()
     || onIonDerivedLeg(i))
        return false;
    if (c.aqueousMapping().size() != 1) return false;
    const auto& st = c.aqueousMapping().front();
    if (st.nu != 1.0 || st.species.key == solvent_.lyonium) return false;
    if (hasElectrolyte() && i == electrolyte().solventIndex()) return false;
    double hf = 0.0, cp = 0.0;
    if (!electrolyte::ionAqReference({ { st.species.key, 1.0 } }, hf, cp))
        return false;
    L.on = true; L.hf = hf; L.cp = cp; L.species = st.species.key;
    //  A species record with hfAq and NO cpAq (Mg, Ca, SO4, HCO3 in the
    //  catalogue today) is read by ionAqReference as cpAq = 0: h = hfAq at
    //  every T.  Kept (the datum and the balance still close), never silent:
    //  aqueousSpeciesLeg announces it the first time it prices away from
    //  298.15 K, where the missing term would have acted (C661 A2b).
    //  findAqueousSpecies, not findIon: a NEUTRAL master (H3BO3, H4SiO4) is on
    //  this rung too, and findIon refuses a charge-0 species (C661 C1).
    const DictPtr rec = electrolyte::findAqueousSpecies(L.species);
    L.cpMissing = !(rec && rec->found("cpAq"));
    return true;
}

scalar ThermoPackage::aqueousSpeciesLeg(std::size_t i, scalar T) const
{
    onAqueousSpeciesLeg(i);
    const SpeciesLeg& L = speciesLegs_.at(i);
    if (L.cpMissing && std::abs(T - 298.15) > 1.0e-9)
    {
        const std::string locus = "component '" + components_[i].name() + "'";
        const std::string msg = "aqueous species '" + L.species + "' has hfAq"
            " but no cpAq: its enthalpy is priced h = hfAq at every T (cpAq"
            " taken as 0), so its own sensible heat is missing from the"
            " stream's; curate cpAq in species/" + L.species + ".dat";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "aqueousSpeciesNoCp:" + L.species, "thermo", "warning",
                locus, msg))
            std::cerr << "[thermo] " << locus << ": " << msg << "\n";
    }
    return L.hf + L.cp * (T - 298.15);
}

scalar ThermoPackage::H_liquid_formation(scalar T, const sVector& x) const
{
    // Pure-fluid override (IF97 et al.): a phase effectively pure in a flagged
    // component reads the fundamental-equation package on ITS OWN datum.  For
    // a pure neutral substance the elements (Hf) datum and the package datum
    // differ only by a CONSTANT offset, which cancels in h_out - h_in for a
    // pure-water case -- the v1 contract.  Saturated-liquid pressure (region 1).
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, x))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            return m.h_molar(T, m.p_sat(T));
        }

    // Liquid on the ELEMENTS reference: ideal gas (which carries Hf via
    // h_pure_ig) minus the latent heat of vaporisation.
    //
    // PER-ROLE BRANCH (electrolyte-enthalpy slice 4, settled design +
    // Vitor's framing -- docs/electrolyte-enthalpy-spec.md sec.2-3): a strong
    // electrolyte has NO pure-liquid reference (no liquid NaOH at 80 C), so
    // its molecular term is physically empty.  When the package carries a
    // CALORIMETRICALLY FITTED salt with the aqueous ion tier, the salt
    // contributes  h_ions_aq(T) + L_phi(m,T)  (the infinite-dilution ion
    // reference + the measured-and-fitted heat-of-dilution curve) and the
    // SOLVENT stays molecular.  Same elements datum (the H+(aq)=0 convention
    // cancels for a neutral salt), so reaction enthalpies still emerge as
    // h_out - h_in.  Unfitted salts (calorimetricFit false -- e.g. a case-local
    // overlay without the T-slots; the STANDARDS NaCl/KCl are fitted since the
    // 2026-07-02 Parker refit) keep
    // the legacy path BYTE-IDENTICAL -- and keep announcing the omission.
    if (hasElectrolyte())
    {
        const ElectrolyteModel& el = electrolyte();
        const std::size_t is = el.soluteIndex(), iw = el.solventIndex();
        // GATE DECOUPLED (forum 2026-06-28): the aqueous infinite-dilution ION
        // REFERENCE (hfAqSum + cpAqSum*(T-298), exact, calorimetry-FREE) triggers
        // on hasAqueousReference() ALONE; the finite-concentration L_phi term is
        // gated SEPARATELY (inside aqueousSaltEnthalpy, by calorimetricFit).  The
        // old `calorimetricFit() &&` conflated the two, so an unfitted salt (one WITHOUT the Parker-refit T-slots; NaCl/KCl are both FITTED since 2026-07-02)
        // fell through to h_pure_ig and threw -> silently caught -> sensible.  The
        // ion sum lands on the SAME elements datum (H+(aq)=0 cancels, neutral salt).
        if (el.hasAqueousReference()
            && is < n() && iw < n() && x[is] > 1.0e-12 && x[iw] > 1.0e-12)
        {
            const scalar m = x[is] / (x[iw] * components_[iw].MW() * 1.0e-3);
            scalar h = x[is] * el.aqueousSaltEnthalpy(m, T);
            // LOUD per-species announcement (forum 2026-06-28: the pedagogical win
            // the rejected `liquidEnthalpy` menu was reaching for -- SEE the
            // reference, never PICK it).  Deduped once per salt per run.
            if (el.dedicated())
            {
                //  C776 S3: the salt is the dedicated formulation's, not the
                //  ion reference's: say which, once.
                if (AdvisoryLog::instance().add("thermo", "info",
                        "H_liquid '" + el.soluteName() + "'",
                        "dedicated formulation " + el.dedicated()->model))
                    std::cerr << "[thermo] H_liquid(" << el.soluteName() << "): dedicated"
                                 " formulation " << el.dedicated()->model << ", H = n_w h_w(T)"
                                 " + n_s [Phi_H(T,m) + B_h], h_w the engine's liquid water,"
                                 " B_h = " << el.dedicated()->patekLiBr->Bh() << " J/mol"
                                 " (engine datum, the record's NBS anchor)\n";
            }
            else if (AdvisoryLog::instance().add("thermo", "info",
                    "H_liquid '" + el.soluteName() + "'",
                    "aqueous infinite-dilution ion reference"))
                std::cerr << "[thermo] H_liquid(" << el.soluteName()
                          << "): aqueous infinite-dilution ION reference, "
                          << "sum(nu*hfAq) = " << el.aqueousSaltEnthalpy(0.0, 298.15) * 1.0e-3
                          << " kJ/mol (ions.dat, elements/25C datum); "
                          << (el.calorimetricFit()
                                  ? "L_phi heat-of-dilution ON (calorimetric fit)"
                                  : "L_phi OFF (no calorimetricFit -- valid at low molality)")
                          << "\n";
            //  A MIXED SOLVENT: L_phi is the aqueous curve.  Dropping it for the
            //  mixture would make the enthalpy jump between a brine and the
            //  same brine with antisolvent, so it is kept, and said aloud.
            if (el.calorimetricFit())
                for (std::size_t i = 0; i < n(); ++i)
                {
                    if (i == is || i == iw || x[i] <= 1.0e-12
                        || !components_[i].hasVaporPressure()) continue;
                    const std::string msg = "the heat of dilution L_phi is the"
                        " AQUEOUS curve, read at mol of salt per kg of WATER, in a"
                        " liquid that also holds " + components_[i].name()
                        + ": a mixed-solvent curve is an unfitted gap";
                    if (AdvisoryLog::instance().addAnnouncedOnce(
                            "LphiMixedSolvent:" + el.soluteName(), "thermo",
                            "warning", "H_liquid '" + el.soluteName() + "'", msg))
                        std::cerr << "[thermo] H_liquid(" << el.soluteName()
                                  << "): " << msg << "\n";
                    break;
                }
            for (std::size_t i = 0; i < n(); ++i)
            {
                if (i == is) continue;
                if (x[i] <= 1.0e-12) continue;   // skip negligible (FP noise / absent co-salt)
                // A co-dissolved nonvolatile salt (e.g. KHT alongside KCl) has no
                // pure-liquid datum either; route it through the crystalline rung
                // when it carries one, else the generic molecular leg.
                if (auto dHsoln = dHsolnForSolute(i))
                {
                    const Component& c = components_[i];
                    scalar cpAq = c.hasCpLiquid() ? c.cpLiquid().H(T, 298.15) : 0.0;
                    h += x[i] * (c.Hf298() + *dHsoln + cpAq);
                    continue;
                }
                // Canonical phase leg (#106): the SAME Kirchhoff-
                // consistent liquid rung every balance reads.
                h += x[i] * speciesPhaseEnthalpy(i, T, 1.0e5, "liquid",
                                        ReferenceContext::StandardPhase);
            }
            return h;
        }
    }
    scalar h = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        if (x[i] <= 0.0) continue;
        // ONE canonical leg per species (forum #103/#105): the body moved
        // verbatim into speciesPhaseEnthalpy so reactionHeat and every
        // balance read the SAME rung -- byte-identical here by construction.
        h += x[i] * speciesPhaseEnthalpy(i, T, 1.0e5, "liquid",
                                         ReferenceContext::StandardPhase);
    }
    // MOLECULAR twin (spec sec.8b): for a molecular mixture the symmetric
    // frame IS correct -- ideal mixing + H^E from the SAME G^E that gives the
    // VLE.  Gated exactly like the electrolyte branch: only when EVERY pair of
    // the activity model carries a measured-H_E calorimetric refit
    // (`calorimetricFit true;` per pair).  Default false everywhere today ->
    // byte-identical; the heats of mixing stay an announced omission until a
    // pair is genuinely refit.
    if (!hasElectrolyte() && activity_ && activity_->calorimetricFit())
        h += activity_->excessEnthalpy(T, x);
    //  C729 S3: the measured heat of moving each mixed-group solute from the
    //  reference solvent to the mixed solvent (the records' dissolution
    //  enthalpies; sec:henry-mixed).  OUTSIDE the calorimetric gate: it is
    //  data, not an unfitted h^E.  Exactly 0 without a group.
    if (hasMixedHenryGroup()) h += mixedHenryHeat(T, x);
    //  C631 S3b-2: the heat of the aqueous reactions, the solved speciation
    //  measured from each component's reference form (sec:reactive-reaction-
    //  heat).  Exactly 0, and no speciation, off the reactive package and for
    //  a liquid with no bridged component.
    h += reactionEnthalpy(T, x);
    return h;
}

scalar ThermoPackage::speciesPhaseEnthalpy(std::size_t i, scalar T,
                                           scalar /*P_Pa*/,
                                           const std::string& phase,
                                           ReferenceContext /*ctx*/) const
{
    // THE canonical per-species phase leg (forum #103/#105/#106) -- the ONE
    // place a species' elements-datum enthalpy in a phase is defined.
    // ReferenceContext::StandardPhase is the only context today (the
    // enum exists so a future partial-molar evaluation is a NEW context
    // with the full mixture state, never a reinterpretation of this one).
    // P is unused by the ideal legs but part of the contract.
    //
    // THE STATE IDENTITY (#106, the reopened gate): the leg is anchored on
    // the 298.15 K formation datum and integrated with the TARGET PHASE's
    // OWN Cp -- Component::h_formation -- so dh_phase/dT == Cp_phase by
    // construction and Hvap_state(T) = h_g(T) - h_liq(T) obeys Kirchhoff
    // automatically.  The earlier h_pure_ig - Hvap_Watson(T) liquid leg is
    // GONE: its slope was Cp_ig - dHvap_W/dT, silently overriding the
    // component's declared liquid Cp (the mheatx +10% was the executable
    // proof).  Watson survives as the independent latentHeat correlation
    // for estimation/validation/announced fallback -- it never defines the
    // state enthalpy used by a balance when both phases' Cp exist.
    if (i >= n())
        throw std::runtime_error("speciesPhaseEnthalpy: component index "
            + std::to_string(i) + " out of range");
    const Component& c = components_[i];

    if (phase == "gas")
        return c.h_formation(T, "gas");

    // DISSOLVED-vs-CRYSTALLINE rung (aqueous-solution tier): a nonvolatile
    // solute with a crystalline Hf datum and a solution/<solute>-<solvent>
    // entry sits one rung ABOVE the crystal on the SAME elements floor:
    //   h_aq(T) = Hf_crystal + dHsoln + INT_298^T cp_aq dT'
    // (cp_aq from the solution/ entry when given, else the component's
    // liquidHeatCapacity -- the dissolved-solute Cp).  This is the m->0
    // STANDARD state: for chemistry whose enthalpy genuinely depends on
    // molality, the finite-concentration part lives in the MIXTURE calls
    // (L_phi in the electrolyte branch), never here.
    if (auto dHsoln = dHsolnForSolute(i))
    {
        scalar cpAq;
        if (SolutionRegistry::has(c.name(),
                solventName_.empty() ? aqueousSolventName() : solventName_)
         && SolutionRegistry::byPair(c.name(),
                solventName_.empty() ? aqueousSolventName() : solventName_).hasCpAq())
            cpAq = SolutionRegistry::byPair(c.name(),
                solventName_.empty() ? aqueousSolventName() : solventName_).cpAq()
                * (T - 298.15);
        else
            cpAq = c.hasCpLiquid() ? c.cpLiquid().H(T, 298.15) : 0.0;
        return c.Hf298() + *dHsoln + cpAq;
    }
    //  HENRY rung (C707 S1): a gas solute of the diluteSolution package is at
    //  infinite dilution in the solvent, h_ig + dHdiss (the heat of solution
    //  the K-value's own H(T) carries).  Before the ion and liquid-Cp rungs: a
    //  Henry solute with a liquid Cp (NH3, acetone, CO2) must take this one.
    //  C729 S3: a mixed-group solute's leg is the one at infinite dilution
    //  in the reference solvent r (composition-free, so the CSTR datum and
    //  reactionHeat read a defined state); the solvent change is hHenry, a
    //  mixture term of H_liquid_formation.  Before the C707 guard, whose
    //  sentence is not true of it.
    if (isMixedHenrySolute(i)) return mixedHenryLegEnthalpy(i, T);
    if (isHenrySolute(i)) return henryLegEnthalpy(i, T);
    //  SET HENRY rung (C715 E4-0e): a gas the package's eNRTL set dissolves
    //  is priced as its dissolved species at infinite dilution, from the
    //  set's own ln H(T) (the K the speciation solves with), never from a
    //  hypothetical pure-liquid datum.  Its reference form (CO2aq) is the
    //  same dissolved species, so the reaction heat counts on from here.
    if (const auto* g = setHenryEntry(i))
        return c.h_pure_ig(T)
             + electrolyte::SpeciationSolver::dH_T(false, 0.0, g->kt, T);
    //  ION-DERIVED rung (C631 S3a): a strong electrolyte on the reactive
    //  package is the sum of its bridge species at infinite dilution.  It
    //  comes BEFORE a component liquid Cp on purpose: a nonvolatile's
    //  "liquid Cp" is a solid-datum proxy (KOH), never the dissolved state.
    if (onIonDerivedLeg(i)) return ionDerivedLeg(i, T);
    //  AQUEOUS-SPECIES rung (C661 A2): a master ion used as a component.
    if (onAqueousSpeciesLeg(i)) return aqueousSpeciesLeg(i, T);
    //  Refusal 11: a nonvolatile on the reactive package with no bridge and
    //  no liquid leg.  The generic text below offers a liquid Cp, which does
    //  not get a run here (the next stop is the missing liquid datum); the
    //  remedy that works is the bridge.
    if (reactive_ && c.isNonvolatile() && !c.hasCpLiquid()
        && !c.hasAqueousMapping())
        throw std::runtime_error("Component '" + c.name() + "': a nonvolatile"
            " on the reactive electrolyteGammaPhi package with no enthalpy"
            " leg -- declare its bridge to aqueous species on the record"
            " (`dissociatesTo { <ion> <nu>; ... }` or `aqueousMapping`), and"
            " it is priced on the ion-derived leg, sum nu (hfAq + cpAq (T -"
            " 298.15 K)).  (Refused on the formation-datum liquid leg.)");
    if (c.hasCpLiquid())
    {
        if (hasElectrolyte() && i == electrolyte().solventIndex())
            if (auto hRef = solventLiquidAboveWindow(i, T)) return *hRef;
        return c.h_formation(T, "liquid");
    }
    // A species with NO liquid Cp (a permanent / supercritical gas -- H2,
    // N2 -- appearing as a dissolved trace in a liquid stream) has no
    // pure-liquid rung to integrate.  The honest future home is the
    // dissolved-gas HENRY rung; until it exists, the Watson-slope leg
    // survives as the ANNOUNCED fallback (#106: estimation/validation/
    // fallback -- explicitly announced, never the silent state surface).
    //
    // NOT FOR A NONVOLATILE, and not for a record with no ideal-gas Cp
    // either: the ONE home of that decision is
    // Component::requireWatsonSlopeLiquidFallback, which the sensible leg
    // (Component::Hliq_pure) calls too (DEV.md 4c C162).  Until 2026-10-25
    // this leg announced the fallback for a `role nonvolatile;` component
    // and priced it through h_pure_ig -- the reference CLAUDE.md sec.5
    // forbids for a nonvolatile -- while the sensible leg refused.  It
    // refuses BEFORE announcing: an announcement of a fallback that is then
    // refused describes a computation that does not happen.  The rungs
    // above (the dissolved/crystalline rung, a declared liquid Cp) are
    // untouched, and the electrolyte branch of H_liquid_formation prices its
    // salt before this leg is ever asked.
    if (c.gasOnlyLiquidLeg("formation-datum")) return c.h_pure_ig(T);   // C458
    c.requireWatsonSlopeLiquidFallback("formation-datum");
    if (AdvisoryLog::instance().add("thermo", "warning",
            "speciesPhaseEnthalpy " + c.name(),
            "no liquidHeatCapacity: liquid leg falls back to the"
            " Watson-slope form h_ig - Hvap(T) (a dissolved-gas Henry rung"
            " is the honest future home)"))
        std::cerr << "[thermo] " << c.name() << ": no liquidHeatCapacity --"
                     " liquid leg uses the ANNOUNCED Watson-slope fallback\n";
    return c.h_pure_ig(T) - c.Hvap_latent(T);
}

ThermoPackage::EnthalpyRung ThermoPackage::enthalpyRung(std::size_t i) const
{
    //  C631 S3a-0.  The order IS speciesPhaseEnthalpy's: dissolved/crystalline
    //  rung, then a declared liquid Cp, then the gas-only trace, then the
    //  announced Watson-slope fallback (refused for a nonvolatile or a record
    //  with no liquid model).  Nothing is announced and nothing is priced.
    EnthalpyRung r;
    if (i >= n()) { r.rung = r.referenceForm = "out of range"; return r; }
    const Component& c = components_[i];
    auto fmt = [](const std::vector<std::pair<std::string, scalar>>& v)
    {
        std::string s;
        for (const auto& [sp, nu] : v)
        {
            std::ostringstream o; o << nu;
            s += (s.empty() ? "" : " + ") + sp + " " + o.str();
        }
        return s.empty() ? std::string("-") : s;
    };
    std::vector<std::pair<std::string, scalar>> bridge;
    {
        auto it = aqueous_.aqueousMapping.find(ComponentId(c.name()));
        if (it != aqueous_.aqueousMapping.end())
            for (const auto& st : it->second)
                bridge.emplace_back(st.species.key, st.nu);
    }
    const std::string bridgeTxt = fmt(bridge);
    const auto* rcfg = reactiveConfig();
    auto neutral = [&]() -> std::string
    {
        if (bridge.empty()) return "no bridge: not in any reaction";
        const std::string m = reactive_->neutralSpeciesForBridge(bridge);
        r.wantsNeutralSpecies = true;
        r.neutralSpecies = m;
        r.bridge = bridgeTxt;
        if (!m.empty()) r.form = {{ m.substr(0, m.find('|')), 1.0 }};
        return m.empty() ? "NO neutral species matches the bridge ("
                           + bridgeTxt + ")"
                         : "neutral species " + m + " (= " + bridgeTxt + ")";
    };
    if (rcfg && i == rcfg->solventIdx)
    {
        r.rung = "solvent liquid";
        r.referenceForm = "itself; enters no reaction";
        return r;
    }
    std::optional<scalar> dh;
    std::string src;
    try { dh = dHsolnForSolute(i, /*announce*/ false, &src); }
    catch (const std::exception& e)
    {
        r.rung = "dissolved/crystalline: REFUSES at pricing";
        r.referenceForm = e.what();
        return r;
    }
    if (dh)
    {
        r.rung = "dissolved/crystalline, " + src;
        if (src.rfind("admitted solid phase", 0) == 0 && reactive_)
        {
            const std::string ph = src.substr(src.rfind(' ') + 1);
            r.form = reactive_->masterComposition(ph);
            r.referenceForm = "products of the dissolution of " + ph + ": "
                + fmt(r.form);
        }
        else
        {
            r.form = bridge;
            r.referenceForm = "dissociated ions: " + bridgeTxt;
        }
        return r;
    }
    if (isMixedHenrySolute(i))                 // C729 S2
    {
        r.rung = "mixed-solvent Henry group over " + mixedHenry()->solventList()
               + ": infinite dilution in " + mixedHenry()->solventNames().front()
               + " (the reference solvent), h_ig + dHdiss (Henry/" + c.name() + "-"
               + mixedHenry()->solventNames().front() + ".dat); the solvent change"
                 " is the mixture's hHenry";
        r.referenceForm = "itself, the ideal gas at the same T (dHdiss from the record's H(T))";
        return r;
    }
    if (isHenrySolute(i))
    {
        r.rung = "Henry infinite dilution in " + solventName_ + ", h_ig + dHdiss (Henry/"
               + c.name() + "-" + solventName_ + ".dat)";
        r.referenceForm = "itself, the ideal gas at the same T (dHdiss from the record's H(T))";
        return r;
    }
    if (const auto* g = setHenryEntry(i))
    {
        r.rung = "set Henry infinite dilution as " + g->species
               + ", h_ig + dHdiss (dHdiss = R T^2 dlnK/dT of " + g->source + ")";
        r.referenceForm = neutral();
        return r;
    }
    if (onIonDerivedLeg(i))
    {
        r.rung = "ion-derived leg, sum nu (hfAq + cpAq (T - 298.15 K))";
        r.referenceForm = "dissociated ions: " + bridgeTxt;
        r.form = bridge;
        return r;
    }
    if (onAqueousSpeciesLeg(i))
    {
        r.rung = "aqueous-species leg, hfAq + cpAq (T - 298.15 K)";
        r.referenceForm = "itself, aqueous species " + speciesLegs_.at(i).species;
        return r;
    }
    if (c.hasCpLiquid())
    {
        r.rung = "molecular liquid leg (liquid Cp)";
        r.referenceForm = neutral();
        return r;
    }
    if (c.isGasOnly())
    {
        r.rung = "ideal-gas leg (gas-only trace)";
        r.referenceForm = neutral() + "; for the progress only";
        return r;
    }
    if (c.hasNoLiquidModel() || c.isNonvolatile())
    {
        r.rung = "REFUSED at pricing (no liquid Cp, "
               + std::string(c.isNonvolatile() ? "nonvolatile" : "no liquid model")
               + ")";
        r.referenceForm = bridge.empty() ? "-" : bridgeTxt;
        r.form = bridge;
        return r;
    }
    r.rung = "Watson-slope fallback h_ig - Hvap (announced)";
    r.referenceForm = neutral() + "; for the progress only";
    return r;
}

//  C377: the electrolyte solvent above its liquid-Cp window.  See the header.
//  Water's polynomial (75.5 J/mol/K, window 273-373 K) is out of its range at
//  130 C steam-heated effects; the reference equation prices the liquid there.
//  The base surface stays a fixed-pressure one (dh/dT = Cp_p), as the pressure
//  leg expects: the integrand is the isobaric Cp of the saturated liquid, the
//  lowest-pressure liquid state the equation carries at each T.
std::optional<scalar> ThermoPackage::solventLiquidAboveWindow(std::size_t i, scalar T) const
{
    const auto hs = solventLiquidAboveWindowHS(i, T);
    if (!hs) return std::nullopt;
    return hs->first;
}

//  The entropy partner on the SAME path: s(Tcap) from the polynomial plus the
//  integral of cp_ref/T' dT', so G = H - TS is the one surface.  The electrolyte
//  liquid has no entropy the tree prices today (S_liquid_formation refuses it),
//  so this has no consumer yet; it is here so the leg cannot be written on a
//  different path later.
std::optional<scalar> ThermoPackage::solventLiquidEntropyAboveWindow(std::size_t i, scalar T) const
{
    const auto hs = solventLiquidAboveWindowHS(i, T);
    if (!hs) return std::nullopt;
    return hs->second;
}

std::optional<std::pair<scalar, scalar>>
ThermoPackage::solventLiquidAboveWindowHS(std::size_t i, scalar T) const
{
    const Component& c = components_[i];
    const scalar Tcap = c.cpLiquid().windowTmax();
    if (!(Tcap > 0.0) || !(T > Tcap)) return std::nullopt;
    if (c.Tc() > 0.0 && T >= c.Tc()) return std::nullopt;   // no liquid: polynomial, as before

    //  the memo is shared by the threads of a parallel Jacobian: legLock_
    //  (recursive: resolveDensity may come back into this package)
    std::unique_lock<std::recursive_mutex> refLock(legLock_);
    auto it = solventRefModel_.find(i);
    if (it == solventRefModel_.end())
    {
        const PureFluidModel* pm = nullptr;
        if (const auto pf = pureFluid_.find(i); pf != pureFluid_.end()) pm = pf->second.get();
        else
        {
            sVector e(n(), 0.0);
            e[i] = 1.0;
            try
            {
                const auto res = liquidProperty::resolveDensity(*this, e);
                if (res.method == "referenceEquation" && !res.record.empty())
                    pm = &liquidProperty::referenceFluidModel(res.record, c.MW());
            }
            catch (const std::exception&) { pm = nullptr; }
        }
        it = solventRefModel_.emplace(i, pm).first;
    }
    const PureFluidModel* pm = it->second;
    refLock.unlock();
    if (!pm) return std::nullopt;

    scalar dh = 0.0, ds = 0.0;
    try
    {
        static const scalar xg[5] = { -0.9061798459386640, -0.5384693101056831, 0.0,
                                       0.5384693101056831,  0.9061798459386640 };
        static const scalar wg[5] = {  0.2369268850561891,  0.4786286704993665, 0.5688888888888889,
                                       0.4786286704993665,  0.2369268850561891 };
        const int nseg = std::max(1, static_cast<int>(std::ceil((T - Tcap) / 40.0)));
        const scalar dT = (T - Tcap) / nseg;
        for (int s = 0; s < nseg; ++s)
        {
            const scalar lo = Tcap + s * dT, mid = lo + 0.5 * dT;
            for (int q = 0; q < 5; ++q)
            {
                const scalar Tq = mid + 0.5 * dT * xg[q];
                const scalar cp = pm->cp_molar(Tq, pm->p_sat(Tq) * (1.0 + 1.0e-6));
                dh += 0.5 * dT * wg[q] * cp;
                ds += 0.5 * dT * wg[q] * cp / Tq;
            }
        }
    }
    catch (const std::exception&) { return std::nullopt; }
    if (!std::isfinite(dh) || !std::isfinite(ds)) return std::nullopt;

    if (AdvisoryLog::instance().add("thermo", "info", "solvent liquid Cp " + c.name(),
            "reference equation above the polynomial window"))
        std::cerr << "[thermo] " << c.name() << ": liquid Cp above " << Tcap
                  << " K (the end of its liquidHeatCapacity window) is the reference equation's"
                     " isobaric Cp of the saturated liquid, " << pm->type()
                  << "; h anchored on the polynomial at " << Tcap << " K (continuous; Cp steps there)\n";
    return std::make_pair(c.h_formation(Tcap, "liquid") + dh,
                          c.s_formation(Tcap, "liquid") + ds);
}

//  THE LIQUID ON THE EQUATION OF STATE (C410).  See the header.  The route is
//  chosen ONCE PER PACKAGE, never per stream (review LR-01): the liquid root
//  prices every liquid stream when the world is phiPhi, the EoS has a liquid
//  root, there is no electrolyte and EVERY component has an ideal-gas leg;
//  otherwise the whole package keeps the formation-datum liquid, and says so
//  once, naming the reason.  No composition ever switches the route.
std::string ThermoPackage::liquidRouteFallbackReason() const
{
    if (vleWorld_ != "phiPhi") return "";           // not a phiPhi package: no claim
    if (!eos_ || !eos_->hasLiquidRoot())
        return "the equation of state has no liquid root";
    if (hasElectrolyte())
        return "the package carries an electrolyte (its liquid is the aqueous ion reference)";
    for (std::size_t i = 0; i < n(); ++i)
        if (!components_[i].hasCpIdealGas() || !components_[i].datumOnIdealGasRung())
            return "component '" + components_[i].name() + "' has no ideal-gas leg"
                   " (no idealGasHeatCapacity, or its datum is a liquid or solid rung)";
    return "";
}

bool ThermoPackage::liquidOnEosRoot() const
{
    if (vleWorld_ != "phiPhi") return false;
    const std::string why = liquidRouteFallbackReason();
    if (why.empty()) return true;
    if (AdvisoryLog::instance().add("thermo", "warning", "phiPhi liquid route", why))
        std::cerr << "[thermo] phiPhi liquid enthalpy: the WHOLE package keeps the"
                     " formation-datum liquid (liquid Cp, latent heat, no pressure"
                     " term) for every stream, not the equation of state's liquid"
                     " root, because " << why << "\n";
    return false;
}

scalar ThermoPackage::H_liquid_eos(scalar T, scalar P_Pa, const sVector& x) const
{
    return H_ig(T, x) + eos_->H_residualLiquid(T, P_Pa, x);
}

scalar ThermoPackage::S_liquid_eos(scalar T, scalar P_Pa, const sVector& x) const
{
    return S_ig(T, P_Pa, x) + eos_->S_residualLiquid(T, P_Pa, x);
}

scalar ThermoPackage::H_stream_formation(scalar T, scalar P_Pa,
                                         scalar vapFrac,
                                         const sVector& z) const
{
    // Pure-fluid override: here the actual stream pressure IS known, so route
    // the whole stream through the fundamental-equation package at (T, P_Pa).
    // The IF97 router picks region 1/2/3 from (p,T); a single-phase pure-water
    // stream gets its absolute h directly.  (A genuinely two-phase pure-water
    // stream on the saturation line is handled by the per-phase liquid/vapour
    // routing in H_liquid_formation / Hvapour; the well-conditioned default
    // single-phase path is this one.)
    if (!pureFluid_.empty())
    {
        if (auto i = pureFluidRoute(pureFluid_, components_, z))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            if (vapFrac <= 0.0 || vapFrac >= 1.0)
                return m.h_molar(T, pureFluidPhasePressure(m, T, P_Pa, vapFrac, z[*i]));
            // Two-phase pure water: split on the saturation line.
            return (1.0 - vapFrac) * m.h_molar(T, m.p_sat(T))
                 +        vapFrac  * m.h_molar(T, m.p_sat(T) * (1.0 - 1.0e-9));
        }
    }

    //  phiPhi: the liquid leg is the cubic's liquid root (C410).
    const bool onEos = liquidOnEosRoot();
    if (vapFrac <= 0.0)
        return onEos ? H_liquid_eos(T, P_Pa, z)
                     : H_liquid_formation(T, z) + liquidPressureEnthalpy(T, P_Pa, z);

    // NONVOLATILE species (no priceable ideal-gas leg -- sucrose, salts)
    // are WHOLLY liquid at ANY vapour fraction: their share contributes the
    // liquid leg at full weight and is zeroed out of the vapour half, so a
    // solute-bearing stream never routes through h_pure_ig (which throws).
    // All-volatile streams are BYTE-IDENTICAL to the plain blend -- hNonvol
    // is 0 and zV == z.  This replaces the old blend surface's silent
    // "skip the impossible phase" with an explicit, conserving rule.
    sVector zV = z;
    scalar  hNonvol = 0.0;
    for (std::size_t i = 0; i < n() && i < z.size(); ++i)
    {
        if (z[i] <= 0.0) continue;
        //  The rung joins the Cp block here: a component whose datum is
        //  declared solid or liquid has no ideal-gas leg to price even when a
        //  Cp block is present, and routing it through the vapour half would
        //  hit h_pure_ig's rung refusal mid-solve.  Byte-identical on today's
        //  catalogue -- no record declares a non-gas rung AND carries an
        //  idealGasHeatCapacity{} block (measured 2026-08-06) -- so the second
        //  clause is the routing a FUTURE such record will need.
        //  C631 S3a: an apparent electrolyte on the ion-derived leg is
        //  wholly liquid too.  HCl carries an ideal-gas Cp and a gas datum
        //  and would otherwise sit in the vapour half about 75 kJ/mol from
        //  its ions.
        if (!components_[i].hasCpIdealGas()
            || !components_[i].datumOnIdealGasRung()
            || onIonDerivedLeg(i))
        {
            hNonvol += z[i] * speciesPhaseEnthalpy(
                i, T, P_Pa, "liquid", ReferenceContext::StandardPhase);
            zV[i] = 0.0;
        }
    }
    if (vapFrac >= 1.0) return hNonvol + H_real(T, P_Pa, zV);
    return (1.0 - vapFrac) * (onEos ? H_liquid_eos(T, P_Pa, z)
                                    : H_liquid_formation(T, z)
                                      + liquidPressureEnthalpy(T, P_Pa, z))
         + vapFrac * (hNonvol + H_real(T, P_Pa, zV));
}

//  ---- THE LATENT HEAT A UNIT BALANCES WITH (W1c) ---------------------------
//  The header states the formula and who reads the record's Watson
//  correlation instead.
bool ThermoPackage::latentHeatOnSurface(std::size_t i) const
{
    if (i >= n()) return false;
    if (pureFluid_.count(i)) return true;
    const Component& c = components_[i];
    return c.hasGibbsData() && c.hasCpIdealGas() && c.datumOnIdealGasRung()
        && !c.isNonvolatile() && !onIonDerivedLeg(i);
}

bool ThermoPackage::latentHeatToRealVapour(std::size_t i) const
{
    if (!latentHeatOnSurface(i)) return false;
    return pureFluid_.count(i) || (eos_ && !eos_->isIdeal())
        || (i == associatingComponent() && vapourAssociationPriced());
}

scalar ThermoPackage::latentHeat(std::size_t i, scalar T, scalar P) const
{
    sVector e(n(), 0.0);
    if (i < n()) e[i] = 1.0;
    return latentHeat(i, T, P, e);
}

scalar ThermoPackage::latentHeat(std::size_t i, scalar T, scalar P,
                                 const sVector& y) const
{
    if (i >= n() || y.size() != n())
        throw std::runtime_error("ThermoPackage::latentHeat: component index or"
            " vapour composition does not match the package");
    const Component& c = components_[i];
    if (c.Tc() > 0.0 && T >= c.Tc()) return 0.0;

    scalar sumY = 0.0;
    for (const scalar v : y) sumY += v;

    if (const auto pf = pureFluid_.find(i); pf != pureFluid_.end())
    {
        const PureFluidModel& m = *pf->second;
        const scalar share = (sumY > 0.0) ? y[i] / sumY : 0.0;
        const scalar ps = m.p_sat(T) * (1.0 - 1.0e-9);
        const scalar pV = (share > 0.0) ? std::min(share * P, ps) : ps;
        return m.h_molar(T, pureFluidStreamPressure(m, T, pV, 1.0))
             - m.h_molar(T, pureFluidStreamPressure(m, T, P, 0.0));
    }

    if (!latentHeatOnSurface(i))
    {
        if (AdvisoryLog::instance().add("thermo", "info",
                "latent heat " + c.name(),
                "the package cannot place its vapour on the elements datum, so"
                " no stream enthalpy exists to agree with: the latent heat is"
                " the record's Watson correlation (Hvap_latent)"))
            std::cerr << "[thermo] " << c.name() << ": no gas enthalpy on the"
                         " elements datum -- latent heat from the record's"
                         " Watson correlation\n";
        return c.Hvap_latent(T);
    }

    scalar hV = c.h_pure_ig(T);
    if (vapourFugacityDependsOnComposition())
    {
        //  d(N h_res)/dn_i at constant T, P and the other amounts, N = 1: a
        //  central difference, one-sided (second order) for a trace.  Only the
        //  RESIDUAL is differentiated, so the ideal-gas leg keeps every digit;
        //  for y = e_i the residual is homogeneous and the result exact.
        auto NhRes = [&](scalar dn) -> scalar
        {
            sVector w(y);
            const scalar base = (sumY > 0.0) ? sumY : 1.0;
            for (scalar& v : w) v /= base;
            w[i] += dn;
            scalar N = 0.0;
            for (const scalar v : w) N += v;
            if (!(N > 0.0)) return 0.0;
            for (scalar& v : w) v /= N;
            return N * ((eos_ ? eos_->H_residual(T, P, w) : 0.0)
                        + associationResidualTotal(T, P, w, /*enthalpy*/ true));
        };
        const scalar e = 1.0e-4;
        const scalar share = (sumY > 0.0) ? y[i] / sumY : 0.0;
        hV += (share >= e) ? (NhRes(e) - NhRes(-e)) / (2.0 * e)
                           : (4.0 * NhRes(e) - NhRes(2.0 * e) - 3.0 * NhRes(0.0))
                             / (2.0 * e);
    }
    sVector pure(n(), 0.0);
    pure[i] = 1.0;
    return hV - H_stream_formation(T, P, 0.0, pure);
}

//  ---- THE ENTROPY COMPANIONS (DEV.md 4c C214 W1, 2026-11-03) ---------------
//
//  Leg for leg beside H_liquid_formation / H_stream_formation (the header
//  states the formulas).  Every refusal names the rung the ENTHALPY has and
//  the entropy does not, because the alternative -- pricing the entropy on a
//  neighbouring rung -- would hand a (P, S) specification a state on a
//  surface no energy balance in the tree uses.
scalar ThermoPackage::S_liquid_formation(scalar T, const sVector& x) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, x))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            return m.s_molar(T, m.p_sat(T));     // the saturated liquid, as h
        }

    //  C661 A1: an ELECTROLYTE liquid is priced by the aqueous caloric door,
    //  S = (H - G)/T with H the enthalpy H_liquid_formation prices and G from
    //  the activity model the flash used (sec:aqueous-caloric), or refused
    //  there by name.  A salt-free liquid of this package takes the
    //  molecular loop below, the exact partner of H's molecular loop.
    //  C715 E4-0g: a liquid of a SET-owned eNRTL package (Austgen 1989) is
    //  priced below on its own G (sec:enrtl-austgen-entropy); the door's R1
    //  stays its answer for such a liquid, so it is not asked.
    const bool onSet = reactive_ && reactive_->carriesExcessEnthalpy();
    electrolyte::ReactiveVLE::AqueousHeat setHeat;
    if (onSet && reactive_->carriesBridgedComponent(x))
        setHeat = reactive_->aqueousHeat(T, x);
    if (!onSet && hasElectrolyte())
    {
        const aqueousCaloric::AqueousState st =
            aqueousCaloric::evaluate(*this, T, constant::Pref, x);
        if (st.priced) return st.S;
        if (!st.saltFree) aqueousCaloric::refuse(st, "S_liquid_formation");
    }
    //  C661 A1b: a REACTIVE package whose liquid is a multi-species true
    //  basis (ion components, neutral masters, strong titrants) under an
    //  activity model with its own osmotic coefficient is priced by the same
    //  door, on the speciation H was priced at.  Such a liquid threw below
    //  before (an ion component has no liquid heat capacity); every other
    //  reactive liquid keeps the loop below, unchanged.
    else if (!onSet && hasReactiveEquilibrium())
    {
        const aqueousCaloric::AqueousState st =
            aqueousCaloric::evaluate(*this, T, constant::Pref, x);
        if (st.priced) return st.S;
    }

    scalar s = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        if (x[i] <= 0.0) continue;
        const Component& c = components_[i];
        if (dHsolnForSolute(i))
        {
            aqueousCaloric::refuseIfNamed(*this, x, "S_liquid_formation");
            throw std::runtime_error("S_liquid_formation: component '"
                + c.name() + "' is a DISSOLVED solute priced on the"
                " crystalline rung (Hf_crystal + dHsoln); the solution record"
                " carries no entropy of solution, so its liquid entropy is not"
                " defined on this surface.");
        }
        if (isMixedHenrySolute(i))                         // C729 S3: r-leg
            s += x[i] * mixedHenryLegEntropy(i, T);
        else if (isHenrySolute(i))                         // C707 S1, FIRST arm
            s += x[i] * henryLegEntropy(i, T);
        else if (onSet && setHenryEntry(i))                // C715 E4-0g
            s += x[i] * setHenryLegEntropy(i, T);
        else if (c.hasCpLiquid())
            s += x[i] * c.s_formation(T, "liquid");
        else if (c.gasOnlyLiquidLeg("formation-datum entropy"))   // C458
            s += x[i] * c.s_pure_ig(T);
        else
        {
            //  The partner of the Watson-slope enthalpy fallback: the same
            //  refusal decides whether that leg may be taken at all.  For a
            //  nonvolatile (refused there) the door names the cause first
            //  when it is R2-R6 (C661 A1).
            if (c.isNonvolatile())
                aqueousCaloric::refuseIfNamed(*this, x, "S_liquid_formation");
            c.requireWatsonSlopeLiquidFallback("formation-datum entropy");
            const scalar Ps = Psat(i, T);
            if (!(Ps > 0.0))
                throw std::runtime_error("S_liquid_formation: component '"
                    + c.name() + "' has no positive saturation pressure at T = "
                    + std::to_string(T) + " K; the Watson-slope liquid entropy"
                    " s_ig - R ln(Psat/P0) - Hvap/T cannot be taken.");
            s += x[i] * (c.s_pure_ig(T)
                         - constant::R * std::log(Ps / constant::Pref)
                         - c.Hvap_latent(T) / T);
        }
        //  Ideal mixing of the apparent components -- except where the set
        //  liquid's own activities replace it below.
        if (!setHeat.hasActivity)
            s -= constant::R * x[i] * std::log(x[i]);
    }
    //  The excess entropy the enthalpy surface IMPLIES: G^E = RT sum x ln
    //  gamma from the activity model the flash equilibrates with, H^E the
    //  fitted excess enthalpy where H_liquid_formation adds one, else 0.
    if (activity_)
    {
        const sVector g = activity_->gamma(T, x);
        scalar gE_RT = 0.0;
        for (std::size_t i = 0; i < n() && i < g.size(); ++i)
            if (x[i] > 0.0 && g[i] > 0.0) gE_RT += x[i] * std::log(g[i]);
        const scalar hE = activity_->calorimetricFit()
                        ? activity_->excessEnthalpy(T, x) : 0.0;
        s += hE / T - constant::R * gE_RT;
    }
    //  C729 S3: the partner of hHenry in H_liquid_formation (a MEASURED heat,
    //  outside the calorimetric gate); exactly 0 without a group.
    if (hasMixedHenryGroup()) s += mixedHenryHeat(T, x) / T;
    //  C631 S3b-2: the exact partner of the reaction term of
    //  H_liquid_formation.  At equilibrium sum nu mu = 0 for every reaction,
    //  so G is that of the reference forms and S = (H - G)/T gains H_rx/T.
    //  The mixing term above still uses the APPARENT mole fractions (C612).
    //  C715 E4-0g: on a set the SAME solve gives H_rx, H^ex and each
    //  reference form's activity: G = sum x_i (g_i^rung + RT ln a_i), so
    //  S = (H - G)/T adds (H_rx + H^ex)/T - R sum x_i ln a_i (the apparent
    //  ideal mixing above is then skipped: ln a_i carries it).  Below the
    //  bound (salt-free) S^ex = (H^ex - G^ex)/T of the salt-free G*.
    if (onSet)
    {
        if (setHeat.hasActivity)
            s += (setHeat.reaction + setHeat.excess) / T
               - constant::R * setHeat.lnActivity;
        else
            s += setHeat.reaction / T
               + setHeat.excess / T - constant::R * setHeat.excessGRT;
        return s;
    }
    s += aqueousReactionHeat(T, x) / T;
    return s;
}

scalar ThermoPackage::S_stream_formation(scalar T, scalar P_Pa,
                                         scalar vapFrac,
                                         const sVector& z) const
{
    if (!pureFluid_.empty())
    {
        if (auto i = pureFluidRoute(pureFluid_, components_, z))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            if (vapFrac <= 0.0 || vapFrac >= 1.0)
                return m.s_molar(T, pureFluidPhasePressure(m, T, P_Pa, vapFrac, z[*i]));
            //  Two-phase pure fluid: split on the saturation line, the same
            //  two evaluation points H_stream_formation uses.
            return (1.0 - vapFrac) * m.s_molar(T, m.p_sat(T))
                 +        vapFrac  * m.s_molar(T, m.p_sat(T) * (1.0 - 1.0e-9));
        }
    }

    const bool onEos = liquidOnEosRoot();      // C410
    if (vapFrac <= 0.0)
        return onEos ? S_liquid_eos(T, P_Pa, z)
                     : S_liquid_formation(T, z) + liquidPressureEntropy(T, P_Pa, z);

    for (std::size_t i = 0; i < n() && i < z.size(); ++i)
        if (z[i] > 0.0 && (!components_[i].hasCpIdealGas()
                           || !components_[i].datumOnIdealGasRung()))
            throw std::runtime_error("S_stream_formation: component '"
                + components_[i].name() + "' has no ideal-gas leg, and the"
                " stream carries a vapour fraction " + std::to_string(vapFrac)
                + ".  The enthalpy moves such a species to the liquid leg at"
                " full weight; an entropy would need its mixing term in a"
                " phase it is not in, so the entropy of this carried state is"
                " refused.  Price the EQUILIBRIUM phases instead (sOfState).");

    if (vapFrac >= 1.0) return S_real(T, P_Pa, z);
    return (1.0 - vapFrac) * (onEos ? S_liquid_eos(T, P_Pa, z)
                                    : S_liquid_formation(T, z)
                                      + liquidPressureEntropy(T, P_Pa, z))
         + vapFrac * S_real(T, P_Pa, z);
}

scalar ThermoPackage::H_blendPerNaturalPhase(scalar T, scalar P_Pa,
                               scalar vapFrac, const sVector& z) const
{
    // Pure-fluid override: same routing as H_stream_formation (the actual
    // stream pressure is known here too).
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, z))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            if (vapFrac <= 0.0 || vapFrac >= 1.0)
                return m.h_molar(T, pureFluidPhasePressure(m, T, P_Pa, vapFrac, z[*i]));
            return (1.0 - vapFrac) * m.h_molar(T, m.p_sat(T))
                 +        vapFrac  * m.h_molar(T, m.p_sat(T) * (1.0 - 1.0e-9));
        }

    // NOTE: H_stream is the blend-by-z form (each component smeared over BOTH
    // phases by the SAME vapFrac); the energy-balance report and the published
    // stream .H now run on H_stream_formation (the canonical h_ig − ΔHvap
    // surface), so this path is no longer on the closure hot path.  It survives
    // for the recycle tear residual and PhaseChanger duty steps.
    //
    // The per-phase guards below are by PHASE VALIDITY, not a swallowed data
    // gap: under blend-by-z a NONVOLATILE solute (sucrose, NaCl) is nominally
    // "in the vapour half" at vf>0 even though it has no gas phase -- its
    // h_formation(T,"gas") legitimately has no path, and the correct physics is
    // to omit that (non-existent) vapour contribution, NOT to throw.  This is a
    // real phase fact (the species cannot be a vapour), the OPPOSITE of the
    // datum-fallback the energy balance deleted: there we throw on a genuine
    // missing-Hf gap; here we skip a phase the species cannot occupy.  Absent
    // species (z=0) are skipped first by composition.
    scalar H = 0.0;
    for (std::size_t i = 0; i < n(); ++i)
    {
        if (z[i] <= 0.0) continue;
        if (vapFrac < 1.0)
        {
            try {
                H += z[i] * (1.0 - vapFrac)
                   * components_[i].h_formation(T, "liquid");
            } catch (const std::exception&) { rethrowHardRefusal(); }   // species cannot be liquid here
        }
        if (vapFrac > 0.0)
        {
            try {
                H += z[i] * vapFrac
                   * components_[i].h_formation(T, "gas");
            } catch (const std::exception&) { rethrowHardRefusal(); }    // species cannot be vapour here
        }
    }
    return H;
}

scalar ThermoPackage::S_real(scalar T, scalar P_Pa, const sVector& y) const
{
    // Pure-fluid override: same routing as H_real -- the fundamental-equation
    // package gives the ABSOLUTE molar entropy at (T, P) on its own datum.
    // The isentropic step (S_out = S_in) is datum-independent, so a pure-water
    // turbine/compressor expands on the IF97 entropy surface.  Additive:
    // byte-identical when no pureFluids{} component is effectively pure here.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
            return pureFluid_.at(*i)->s_molar(T, P_Pa);

    return S_ig(T, P_Pa, y)
         + (eos_ ? eos_->S_residual(T, P_Pa, y) : 0.0)
         + associationResidualTotal(T, P_Pa, y, /*enthalpy*/ false);
}

namespace {
void tracePureFluid(const std::string& tag, const std::string& comp, const std::string& key,
                    const std::string& form, const std::string& method, const std::string& window);   // below
} // namespace

scalar ThermoPackage::viscosityGas(scalar T, const sVector& y) const
{
    // Pure-fluid override (e.g. water + IF97): a phase effectively pure in a
    // flagged component is served by its own fundamental-equation transport
    // release, at the SATURATED VAPOUR (this accessor carries no pressure).
    // Until the C398 review (row CN-04) it evaluated the kernel AT p_sat,
    // where the router takes the liquid branch: the "vapour" viscosity of
    // steam was the saturated liquid's, 8 times too large.
    // Mixed-but-flagged -> pureFluidRoute throws.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
            return pureFluidVapourTransport(*i, T, -1.0, true);
    if (!transport_)
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "ThermoPackage::viscosityGas: the vapour viscosity has no model ---"
            " the property dictionary declares no `transport { vapour {"
            " viscosity { model <word>; } } }` (Chung or ChapmanEnskog), and"
            " since C398 (SL-04) no factory default answers in its place.");
    const std::size_t N = n();
    sVector eta(N, 0.0), M(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
    {
        M[i] = components_[i].MW();
        //  Only species PRESENT in the gas (y > 0), as the conductivity path
        //  always did: the rule below skips absent species on both indices,
        //  so evaluating them changed no number -- but since 2026-09-05 Chung
        //  ANNOUNCES each component it prices, and a suspended crystal that
        //  never enters the gas must not be named as one it did.
        if (y[i] <= 0.0) continue;
        eta[i] = transport_->viscosityGasPure(components_[i], T);
    }

    // Wilke mixing rule for low-pressure gas viscosity.  The phi_ij lives in
    // transport/GasMixingRules.H -- ONE home, shared with the conductivity
    // rule below, which used to carry its own copy (2026-09-05).
    return gasMixing::wilkeSum(y, eta, eta, M);
}

scalar ThermoPackage::thermalConductivityGas(scalar T, const sVector& y) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
            return pureFluidVapourTransport(*i, T, -1.0, false);   // the saturated vapour (CN-04)
    if (!thermalConductivity_)
        throw std::runtime_error("ThermoPackage::thermalConductivityGas: no"
            " model --- add `transport { vapour { thermalConductivity { model Eucken;"
            " } viscosity { model Chung; } } }` to the property dictionary"
            " (Eucken reads the vapour viscosity).");
    if (!transport_)
        throw std::runtime_error("ThermoPackage::thermalConductivityGas: Eucken"
            " needs the gas viscosity --- add `viscosity { model Chung; }` beside"
            " `thermalConductivity` in `transport { vapour { ... } }` of the"
            " property dictionary.");
    const std::size_t N = n();
    sVector lam(N, 0.0), eta(N, 0.0), M(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
    {
        M[i] = components_[i].MW();
        if (y[i] <= 0.0) continue;          // only species actually present
        if (!components_[i].hasCpIdealGas())
            throw std::runtime_error("ThermoPackage::thermalConductivityGas:"
                " component '" + components_[i].name() + "' has no"
                " idealGasHeatCapacity block (Eucken needs Cp).");
        eta[i] = transport_->viscosityGasPure(components_[i], T);
        const scalar cp = components_[i].cpIdealGas().Cp(T);
        lam[i] = thermalConductivity_->conductivityGasPure(components_[i], T, eta[i], cp);
    }

    // Wassiljewa mixing rule, with Mason-Saxena interaction factors A_ij
    // identical to the Wilke phi_ij used for viscosity -- the SAME function,
    // not a second transcription of it (transport/GasMixingRules.H).
    return gasMixing::wilkeSum(y, lam, eta, M);
}

//  THE VAPOUR AT (T, P) (C398 review row CN-04): a phase pure in a pure-fluid
//  component is evaluated by its formulation at the vapour density the
//  thermodynamic kernel gives at (T, P); a state the kernel places in the
//  liquid (below the critical temperature, above the saturation pressure) has
//  no vapour viscosity or conductivity, and the call is refused by name.  Any
//  other phase: the low-pressure models, which carry no pressure.
scalar ThermoPackage::viscosityGas(scalar T, scalar P_Pa, const sVector& y) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
            return pureFluidVapourTransport(*i, T, P_Pa, true, y[*i]);
    return viscosityGas(T, y);
}

scalar ThermoPackage::thermalConductivityGas(scalar T, scalar P_Pa, const sVector& y) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
            return pureFluidVapourTransport(*i, T, P_Pa, false, y[*i]);
    return thermalConductivityGas(T, y);
}

scalar ThermoPackage::pureFluidVapourTransport(std::size_t i, scalar T, scalar P_Pa, bool mu,
                                               scalar share) const
{
    const PureFluidModel& m = *pureFluid_.at(i);
    const std::string what = mu ? "vapour viscosity" : "vapour thermal conductivity";
    const std::string form = mu ? m.viscosityFormulation() : m.conductivityFormulation();
    const std::string nm = components_[i].name();
    const scalar Tc = m.saturationWindow().second;
    scalar p = P_Pa;
    if (T < Tc)
    {
        const scalar ps = m.p_sat(T);
        if (P_Pa < 0.0) p = ps * (1.0 - 1.0e-9);           // the saturated vapour at T
        else if (P_Pa > ps && share < 1.0
                 && pureFluidPhasePressure(m, T, P_Pa, 1.0, share) != P_Pa)
            p = pureFluidPhasePressure(m, T, P_Pa, 1.0, share);   // the trace's partial-pressure rule
        else if (P_Pa > ps)
            throw PropertyDomainError(PropertyDomainError::Kind::invalidState,
                "the " + what + " of " + nm + " at T = " + std::to_string(T) + " K and P = "
                + std::to_string(P_Pa) + " Pa is not defined: " + m.type() + " places that state"
                " in the LIQUID (saturation pressure " + std::to_string(ps) + " Pa at that T).  Ask"
                " the liquid property (`viscosity_liquid`, `thermal_conductivity_liquid`), or a"
                " state at or below the saturation pressure.");
        else p = std::min(P_Pa, ps * (1.0 - 1.0e-9));       // on the vapour branch
    }
    else if (P_Pa < 0.0)
        throw PropertyDomainError(PropertyDomainError::Kind::invalidState,
            "the " + what + " of " + nm + " at T = " + std::to_string(T) + " K, above the"
            " critical temperature: there is no saturated vapour, and this accessor carries"
            " no pressure -- ask it with the state's pressure.");
    static std::set<std::string> announced;
    if (announced.insert(nm + (mu ? ":mu" : ":lambda")).second)
        std::cout << nm << (mu ? " viscosity: " : " thermal conductivity: ") << form << "\n";
    tracePureFluid(identity_, nm, mu ? "vapourViscosity" : "vapourConductivity", form, m.type(),
                   "the formulation's own (T, density); at the vapour state");
    return mu ? m.mu(T, p) : m.lambda(T, p);
}

scalar ThermoPackage::diffusivityGas(scalar T, scalar P_Pa,
                                     std::size_t i, std::size_t j) const
{
    if (!diffusivity_)
        throw std::runtime_error("ThermoPackage::diffusivityGas: no model ---"
            " add `transport { vapour { diffusivity { model Fuller; } } }` to the"
            " property dictionary.");
    return diffusivity_->diffusivityGasBinary(components_.at(i), components_.at(j), T, P_Pa);
}

scalar ThermoPackage::viscosityLiquid(scalar T, const sVector& x) const
{   if (const rheology::FlowCurve* fc = flowCurveFor(x)) rheology::refuseNewtonianAsk(*fc, components_, x);   // C421 (7): a non-Newtonian liquid has no one viscosity
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, x))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            static bool announced = false;
            if (!announced)
            {
                std::cout << components_[*i].name() << " viscosity: "
                          << m.viscosityFormulation() << "\n";
                announced = true;
            }
            tracePureFluid(identity_, components_[*i].name(), "liquidViscosity", m.viscosityFormulation(), m.type(),
                           "the formulation's own (T, density); at the saturated liquid");
            return m.mu(T, m.p_sat(T));   // saturated-liquid state
        }
    if (liquidViscosityMeasurementFor(x)) { return measuredOrCheckedViscosity(T, x, nullptr); }   if (liquidViscosityLaws_.empty())   // a measured mixture value first (C398 (d))
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, "ThermoPackage::viscosityLiquid: no model ---"
            " add `transport { liquid { viscosity { } } }` to the property"
            " dictionary (each constituent then takes its record's preferred"
            " law), or name a law for all with `model <word>;`.");
    // The pure values at T, then the declared mixing rule (C331;
    // transport/LiquidViscosityMixingRule.H).
    const std::size_t N = n();
    sVector mu(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
        if (x[i] > 0.0)
            mu[i] = pureLiquidViscosity(i, T);
    const scalar mixed = liquidViscosityMixing_->mix(T, x, mu, liquidMixingContext());   return liquidViscosityMeasured_.empty() ? mixed : measuredOrCheckedViscosity(T, x, &mixed);   // Pa·s; a `use check` beside it (C398 (d))
}

scalar ThermoPackage::thermalConductivityLiquid(scalar T, const sVector& x) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, x))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            static bool announced = false;
            if (!announced)
            {
                std::cout << components_[*i].name() << " thermal conductivity: "
                          << m.conductivityFormulation() << "\n";
                announced = true;
            }
            tracePureFluid(identity_, components_[*i].name(), "liquidThermalConductivity", m.conductivityFormulation(), m.type(),
                           "the formulation's own (T, density); at the saturated liquid");
            return m.lambda(T, m.p_sat(T));   // saturated-liquid state
        }
    if (measuredMixtureFor("liquidThermalConductivity", x)) { return measuredOrChecked("liquidThermalConductivity", T, x, nullptr); }   if (liquidConductivityLaws_.empty())   // a measured mixture table first (C421 (8))
        throw std::runtime_error("ThermoPackage::thermalConductivityLiquid: no"
            " model --- add `transport { liquid { thermalConductivity { } } }`"
            " to the property dictionary (each constituent then takes its"
            " record's preferred law), or name a model with `model <word>;`.");
    // The pure values at T, then the declared mixing rule (C331;
    // transport/LiquidConductivityMixingRule.H).
    const std::size_t N = n();
    sVector lam(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
        if (x[i] > 0.0)
            lam[i] = pureLiquidConductivity(i, T);
    { const scalar mixed = liquidConductivityMixing_->mix(T, x, lam, liquidMixingContext());   return liquidConductivityMeasured_.empty() ? mixed : measuredOrChecked("liquidThermalConductivity", T, x, &mixed); }   // W/(m·K)
}

scalar ThermoPackage::diffusivityLiquid(scalar T, std::size_t i, std::size_t j) const
{
    //  D0 of solute i at infinite dilution in solvent j, in j's PURE viscosity
    //  (the textbook definition of the correlation).  ONE home since C398 (d):
    //  infiniteDilutionInMixture, which takes a declared entry first, refuses
    //  the default Wilke-Chang with water as the solute (Poling 5th ed.
    //  p. 11.22, review row DF-01), and names the slice's grammar in every
    //  remedy (review row DG-05).  `muMix` <= 0 asks for the pure solvent's
    //  viscosity.
    //
    //  (kept to the line count it had, so that no line an EduTool lesson
    //  cites below it moved)
    return infiniteDilutionInMixture(T, i, j, -1.0);
}

scalar ThermoPackage::surfaceTension(scalar T, const sVector& x) const
{
    // Pure-fluid override (water + IF97 -> R1-76).  sigma is a saturation-
    // line property, so it takes only T -- no pressure to bridge.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, x))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            static bool announced = false;
            if (!announced)
            {
                std::cout << components_[*i].name() << " surface tension: "
                          << m.surfaceTensionFormulation() << "\n";
                announced = true;
            }
            tracePureFluid(identity_, components_[*i].name(), "surfaceTension", m.surfaceTensionFormulation(), m.type(),
                           "the formulation's own (the saturation line)");
            return m.sigma(T);
        }
    if (measuredMixtureFor("surfaceTension", x)) { return measuredOrChecked("surfaceTension", T, x, nullptr); }   if (surfaceTensionLaws_.empty())   // a measured mixture table first (C421 (8))
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, "ThermoPackage::surfaceTension: no model ---"
            " add `transport { interface { surfaceTension { } } }` to the"
            " property dictionary (each constituent then takes its record's"
            " preferred law), or name a model with `model <word>;`.");
    // The pure values at T, then the declared mixing rule (C331;
    // transport/SurfaceTensionMixingRule.H).
    const std::size_t N = n();
    sVector sig(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
        if (x[i] > 0.0)
            sig[i] = pureSurfaceTension(i, T);
    { const scalar mixed = surfaceTensionMixing_->mix(T, x, sig, liquidMixingContext());   return surfaceTensionMeasured_.empty() ? mixed : measuredOrChecked("surfaceTension", T, x, &mixed); }   // N/m
}

namespace {
//  A pure-fluid state asked beyond the saturation band on the OTHER side of
//  the line from the phase the caller holds (`farAcross`): a density takes
//  the saturated branch of the phase asked (a property of THAT phase); an
//  enthalpy or entropy takes (T, P), the state the stream functions price
//  (`pureFluidStreamPressure`, TD-04); via `AdvisoryLog::addAnnouncedOnce`.
void announceAcross(const char* what, const std::string& comp,
                    DensityPhase ph, scalar T, scalar P, scalar ps, bool atTP)
{
    const bool liq = (ph == DensityPhase::Liquid);
    const std::string key = std::string("pureFluidAcross:") + what + ":"
                          + comp + (liq ? ":liquid" : ":vapour");
    AdvisoryLog& log = AdvisoryLog::instance();
    if (log.passHas(key)) return;
    std::ostringstream m;
    m << "a pure-fluid " << (liq ? "LIQUID" : "VAPOUR") << " " << what
      << " was asked at T = " << T << " K, P = " << P
      << " Pa, on the other side of the saturation pressure (" << ps
      << " Pa, beyond the 1e-6 band); " << (atTP
          ? std::string("the phase held is one its T and P contradict, so"
                        " (T, P) is used, as the stream functions price it")
          : std::string("the saturated ") + (liq ? "liquid" : "vapour")
                + " at T is used");
    if (log.addAnnouncedOnce(key, "thermo", "warning",
                             "component '" + comp + "'", m.str()))
        std::cout << what << ": " << m.str() << "\n";
}
} // namespace

scalar ThermoPackage::density(scalar T, scalar P_Pa, const sVector& z,
                              DensityPhase ph) const
{
    const std::size_t N = n();

    // Mean molar mass [kg/mol] (MW() is kg/kmol, so /1000).
    scalar Mbar = 0.0, zsum = 0.0;
    for (std::size_t i = 0; i < N; ++i)
        if (z[i] > 0.0) { Mbar += z[i] * components_[i].MW(); zsum += z[i]; }
    if (zsum <= 0.0)
        throw PropertyDomainError(PropertyDomainError::Kind::invalidState, "ThermoPackage::density: empty composition");
    Mbar = (Mbar / zsum) / 1000.0;                       // kg/mol

    // (1) Pure-fluid override (water + IF97 -> rho = MW / v_molar).  IF97's
    //     own kg/m³ density is reached here through the (T,P) v_molar contract.
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, z))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            static bool announced = false;
            if (!announced)
            {
                std::cout << "density: the pure-fluid formulation "
                          << m.densityFormulation() << " (rho = MW / v_molar)\n";
                announced = true;
            }
            //  THE PHASE ASKED IS HONOURED (C378 pilot, defect 1): on or
            //  across the saturation line, the saturated branch of the phase
            //  asked, never the other root (pureFluid/PureFluidModel.H).
            const PureFluidPhaseState st = pureFluidPhaseState(
                m, T, P_Pa, ph == DensityPhase::Liquid);
            //  a trace VAPOUR (partial pressure) or a trace LIQUID (Raoult
            //  share x*Psat) inside the window is a real phase, not a crossing
            const bool traceVapour = ph == DensityPhase::Vapour && st.farAcross
                && z[*i] < 1.0
                && pureFluidPhasePressure(m, T, P_Pa, 1.0, z[*i]) != P_Pa;
            const bool traceLiquid = ph == DensityPhase::Liquid && st.farAcross
                && z[*i] < 1.0
                && pureFluidPhasePressure(m, T, P_Pa, 0.0, z[*i]) != P_Pa;
            if (st.farAcross && !traceVapour && !traceLiquid)
                announceAcross("density", components_[*i].name(), ph, T,
                               P_Pa, m.p_sat(T), false);
            const scalar Mi = components_[*i].MW() / 1000.0;   // kg/mol
            const scalar vm = m.v_molar(T, st.pEval);         // m³/mol
            if (!(vm > 0.0) || !std::isfinite(vm))
                throw PropertyDomainError(PropertyDomainError::Kind::invalidState, "ThermoPackage::density: pure-fluid"
                    " v_molar is not a finite positive number");
            return Mi / vm;                                    // kg/m³
        }

    // (2) Vapour -> MW_avg / molar volume from the EoS.
    if (ph == DensityPhase::Vapour)
    {
        if (!eos_)
            throw std::runtime_error("ThermoPackage::density: vapour density"
                " needs an equationOfState block (idealGas/SRK/PR).");
        // Normalised composition for the EoS.
        sVector y(N, 0.0);
        for (std::size_t i = 0; i < N; ++i) y[i] = z[i] / zsum;
        const scalar vm = eos_->molarVolume(T, P_Pa, y);      // m³/mol
        if (!(vm > 0.0) || !std::isfinite(vm))
            throw std::runtime_error("ThermoPackage::density: EoS molar volume"
                " is not a finite positive number");
        return Mbar / vm;                                     // kg/m³
    }

    // (3) Liquid -> mole-weighted molar volume, per component by the best
    //     route that component's own record supports.
    //
    //  THIS USED TO BE RACKETT FOR EVERYTHING, and Rackett is a GENERIC
    //  saturated-liquid correlation that fails on exactly the substance this
    //  engine uses most: it returns 877 kg/m3 for water at 25 C against a
    //  measured 997, ~12 % low, and the branch announced that about itself
    //  while doing it anyway.  Meanwhile `Pump` read the component record's
    //  own `Vliq` and got 997 -- so a pump and a pipe carrying the SAME water
    //  sat on two densities 12 % apart, and the heads either published could
    //  not be compared with the other's.
    //
    //  THE FIX IS NOT TO PICK ONE.  A measured `Vliq` is the better LEVEL
    //  (it is a datum, at 25 C) and Rackett is the better SHAPE (it is a
    //  function of T, which a stored constant is not).  So where the record
    //  declares `Vliq`, the correlation is ANCHORED on it:
    //
    //      V(T) = Vliq_declared * Rackett(T) / Rackett(298.15 K)
    //
    //  which is exactly the declared value at 25 C and carries Rackett's
    //  thermal expansion away from it.  A component with no `Vliq` keeps
    //  bare Rackett; one with `Vliq` but no critical constants keeps the
    //  declared constant and is told it has no temperature dependence.
    //  Each route ANNOUNCES itself, because three routes reported as one
    //  number is the thing this engine exists not to do.
    scalar Vmix = 0.0;                                          // m³/mol
    for (std::size_t i = 0; i < N; ++i)
    {
        if (z[i] <= 0.0) continue;
        Vmix += (z[i] / zsum) * liquidMolarVolumeOf(i, T);
    }
    if (!(Vmix > 0.0) || !std::isfinite(Vmix))
        throw PropertyDomainError(PropertyDomainError::Kind::invalidState, "ThermoPackage::density: liquid molar volume"
            " is not a finite positive number");
    return Mbar / Vmix;                                         // kg/m³
}

// ---- THE AQUEOUS SOLVENT -- one home (DEV.md 4c C188) -----------------------
//  Placed at the end of the file so that no line an EduTool lesson cites by
//  `file:line` above it moved when it arrived.
const std::string& ThermoPackage::defaultAqueousSolvent()
{
    //  THE ONE HOME of the default aqueous solvent: the value an undeclared
    //  `equilibrium { aqueous { solvent ...; } }` takes.
    static const std::string w = "water";
    return w;
}

const std::string& ThermoPackage::aqueousSolventName() const
{
    return declaredAqueousSolvent_ ? *declaredAqueousSolvent_
                                   : defaultAqueousSolvent();
}

std::size_t ThermoPackage::findAqueousSolvent() const
{
    const std::string& name = aqueousSolventName();
    for (std::size_t i = 0; i < components_.size(); ++i)
        if (components_[i].name() == name) return i;
    for (std::size_t i = 0; i < components_.size(); ++i)
        for (const auto& a : components_[i].aliases())
            if (a == name) return i;
    return components_.size();
}

std::size_t ThermoPackage::aqueousSolventIndex() const
{
    const std::size_t i = findAqueousSolvent();
    if (i < components_.size()) return i;
    const std::string& name = aqueousSolventName();
    throw std::runtime_error("ThermoPackage: the aqueous solvent '" + name
        + "' is not a component of this package ("
        + (declaredAqueousSolvent_
             ? "declared by `equilibrium { aqueous { solvent " + name + "; } }`"
             : std::string("the default: no `equilibrium { aqueous {"
                 " solvent <name>; } }` is declared"))
        + ").  Add it to `components ( ... )`, or declare the aqueous"
          " solvent the system carries.");
}

std::string ThermoPackage::declaredAqueousSolventIn(const DictPtr& aq)
{
    return (aq && aq->found("solvent")) ? aq->lookupWord("solvent")
                                        : defaultAqueousSolvent();
}

ThermoPackage& ThermoPackage::stampAqueousSolvent(const DictPtr& aq)
{
    //  Stamped only when DECLARED, so an undeclared case keeps the default
    //  and says nothing it did not say before.
    if (aq && aq->found("solvent"))
    {
        declaredAqueousSolvent_ = declaredAqueousSolventIn(aq);
        (void)aqueousSolventIndex();   // refuses by name when not a component
    }
    return *this;
}


// ---- ONE COMPONENT'S LIQUID MOLAR VOLUME (C331) ----------------------------
//  The per-component body of density()'s liquid branch, moved here VERBATIM
//  so the liquid mixing rules (Li's volume fractions, Butler's molar areas)
//  read the SAME volume the density does -- one route, announced once.  The
//  refusals keep their `ThermoPackage::density:` prefix because density()
//  is still their first caller.  Placed at the end of the file so that no
//  line an EduTool lesson cites above it moved twice.
scalar ThermoPackage::liquidMolarVolumeOf(std::size_t i, scalar T) const
{
    static bool announcedAnchored = false, announcedBare = false,
                announcedFlat     = false;
    static std::map<std::string, bool> announcedDatumT;
    const Component& c = components_[i];
    //  THE DATUM'S OWN TEMPERATURE (C378, TR-12): `VliqT` when the record
    //  states it, 298.15 K when it does not -- so a record without the key
    //  computes exactly what it computed before.
    const scalar Tref_Vliq = c.VliqT();                         // `Vliq` datum
    const scalar Tc = c.Tc(), Pc_Pa = c.Pc() * 1.0e5, omega = c.omega();
    const scalar Vdecl = c.Vliq();
    const bool   hasCrit = (Tc > 0.0 && Pc_Pa > 0.0);
    //  WHICH ROUTE: one home, read by the liquid-property door too (C378).
    const LiquidVolumeRoute route = liquidVolumeRouteOf(i);

    scalar Vi = 0.0;
    if (route == LiquidVolumeRoute::recordLaw)
    {
        //  THE RECORD'S OWN DENSITY LAW (Component::liquidDensityLaw): the
        //  measured density in T, so V = M / rho(T).  Outside its window the
        //  value is returned and the state is announced once per component
        //  -- the soft window every polynomial law of a record has.
        static std::map<std::string, bool> announcedLaw, announcedOut;
        if (!announcedLaw[c.name()])
        {
            announcedLaw[c.name()] = true;
            std::cout << "liquid density: component '" << c.name()
                      << "' -- the record's own density law rho(T), valid "
                      << c.liquidDensityLawTlo() << "-" << c.liquidDensityLawThi()
                      << " K (V = M / rho(T))\n";
        }
        if ((T < c.liquidDensityLawTlo() || T > c.liquidDensityLawThi())
            && !announcedOut[c.name()])
        {
            announcedOut[c.name()] = true;
            const std::string msg = "the liquid-density law of '" + c.name()
                + "' evaluated at T = " + std::to_string(T) + " K, OUTSIDE its"
                " declared Trange (" + std::to_string(c.liquidDensityLawTlo()) + " "
                + std::to_string(c.liquidDensityLawThi()) + ") -- extrapolated,"
                " still returned";
            if (AdvisoryLog::instance().add("validity", "warning",
                    "liquidDensity " + c.name(), msg))
                std::cout << "[density] " << msg << "\n";
        }
        const scalar rho = c.liquidDensityLaw(T);
        if (!(rho > 0.0) || !std::isfinite(rho))
            throw PropertyDomainError(PropertyDomainError::Kind::invalidState,
                "ThermoPackage::density: the liquid-density law of component '"
                + c.name() + "' gives " + std::to_string(rho) + " kg/m3 at T = "
                + std::to_string(T) + " K, which is not a density.");
        Vi = c.MW() * 1.0e-3 / rho;
    }
    else if (route == LiquidVolumeRoute::anchoredRackett)
    {
        const scalar Vr  = closures::rackettVliq(T, Tc, Pc_Pa, omega);
        const scalar Vr0 = closures::rackettVliq(Tref_Vliq, Tc, Pc_Pa, omega);
        if ((!(Vr0 > 0.0) || !std::isfinite(Vr0)) && T < Tc)
            throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, "ThermoPackage::density: Rackett"
                " cannot anchor component '" + c.name() + "''s "
                + (c.hasVliqT() ? "`Vliq` at its VliqT = "
                                  + std::to_string(Tref_Vliq) + " K"
                                : std::string("25 C `Vliq`"))
                + " (its reference volume at "
                + (c.hasVliqT() ? std::to_string(Tref_Vliq) + " K"
                                : std::string("298.15 K"))
                + " is not a finite positive number; Tc = "
                + std::to_string(Tc) + " K).");
        Vi = Vdecl * (Vr / Vr0);
        if (c.hasVliqT())
        {
            bool& said = announcedDatumT[c.name()];
            if (!said)
            {
                said = true;
                std::cout << "liquid density: component '" << c.name()
                          << "' -- the record's own Vliq at "
                          << c.VliqT() << " K (its VliqT), with Rackett"
                             " supplying only the temperature dependence"
                             " (V = Vliq * Rackett(T)/Rackett(VliqT))\n";
            }
        }
        else if (!announcedAnchored)
        {
            std::cout << "liquid density: the record's own Vliq at 25 C,"
                         " with Rackett supplying only the temperature"
                         " dependence (V = Vliq * Rackett(T)/Rackett(298.15))"
                         " -- the measured value sets the level, the"
                         " correlation sets the shape\n";
            announcedAnchored = true;
        }
    }
    else if (route == LiquidVolumeRoute::flatVliq)
    {
        Vi = Vdecl;
        if (!announcedFlat)
        {
            std::cout << "liquid density: component '" << c.name()
                      << "' declares Vliq but no critical constants, so its"
                         " molar volume is held CONSTANT at the "
                      << (c.hasVliqT() ? std::to_string(c.VliqT()) + " K"
                                       : std::string("25 C"))
                      << " datum -- no thermal expansion is modelled for it\n";
            announcedFlat = true;
        }
    }
    else if (route == LiquidVolumeRoute::bareRackett)
    {
        Vi = closures::rackettVliq(T, Tc, Pc_Pa, omega);
        if (!announcedBare)
        {
            std::cout << "liquid density: component '" << c.name()
                      << "' declares no Vliq, so its molar volume is bare"
                         " Rackett -- a generic saturated-liquid ESTIMATE,"
                         " unanchored to any measurement of this substance\n";
            announcedBare = true;
        }
    }
    else
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, "ThermoPackage::density: liquid density"
            " for component '" + c.name() + "' needs either a `Vliq` in its"
            " record or the critical constants Tc and Pc for Rackett;"
            " it declares neither.");

    //  A COMPONENT ABOVE ITS CRITICAL TEMPERATURE HAS NO LIQUID MOLAR
    //  VOLUME HERE (DEV.md 4c C76/C79, C110 G7).  Rackett is a
    //  SATURATED-liquid correlation: at T > Tc, (1 - T/Tc) is negative
    //  and its 2/7 power is NaN, and a NaN fails every `<=` guard, so the
    //  mixture's density used to come back NaN in silence (a liquid
    //  acetic acid carrying dissolved CO: the lights column's rating
    //  printed dP -nan at exit 0; a pipe carrying liquid ammonia with
    //  dissolved H2, N2 and Ar printed rho = -nan).  A dissolved gas DOES
    //  occupy volume in a liquid -- its partial molar volume at infinite
    //  dilution, the Krichevsky-Kasarnovsky `v_inf` a Henry pair record
    //  may carry (parameters/Henry/N2-NH3.dat does) -- but this route
    //  does not read it, and inventing a volume for it here would be a
    //  second, unannounced model.  So it REFUSES, by name; a caller that
    //  can do without the component asks over the others
    //  (`pricedDensity::select`) and says so in its own words.
    if (hasCrit && T >= Tc)
        throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain, "ThermoPackage::density: no liquid molar"
            " volume for component '" + c.name() + "' at T = "
            + std::to_string(T) + " K: it is above its critical"
            " temperature (Tc = " + std::to_string(Tc) + " K), where Rackett"
            " -- a saturated-liquid correlation -- describes no liquid."
            "  A gas dissolved in a liquid occupies its partial molar"
            " volume, which this density route does not model (a Henry"
            " pair's `v_inf` is that datum, read today only for the"
            " Poynting correction).  Ask for the density over the"
            " components that have a liquid volume, and say which were"
            " left out.").markedAboveCriticalTemperature();
    if (!(Vi > 0.0) || !std::isfinite(Vi))
        throw PropertyDomainError(PropertyDomainError::Kind::invalidState, "ThermoPackage::density: the liquid molar"
            " volume of component '" + c.name() + "' at T = "
            + std::to_string(T) + " K is not a finite positive number.");
    return Vi;                                                  // m³/mol
}

LiquidMixingContext ThermoPackage::liquidMixingContext() const
{
    LiquidMixingContext ctx;
    ctx.components = &components_;
    if (activity_)
    {
        ctx.gamma = [this](scalar T, const sVector& x) { return activity_->gamma(T, x); };
        ctx.activityModelName = activity_->modelName();
    }
    ctx.molarVolume = [this](std::size_t i, scalar T) { return liquidMolarVolumeOf(i, T); };
    return ctx;
}

// ---- WHAT THE LIQUID-PROPERTY DOOR READS (C378 slice 0) --------------------
//  Placed at the end of the file so no line an EduTool lesson cites moves.
ThermoPackage::LiquidVolumeRoute ThermoPackage::liquidVolumeRouteOf(std::size_t i) const
{
    const Component& c = components_.at(i);
    //  The record's own density law wins: it IS the measurement, in T.
    if (c.hasLiquidDensityLaw()) return LiquidVolumeRoute::recordLaw;
    const bool hasCrit = (c.Tc() > 0.0 && c.Pc() * 1.0e5 > 0.0);
    if (c.Vliq() > 0.0) return hasCrit ? LiquidVolumeRoute::anchoredRackett
                                       : LiquidVolumeRoute::flatVliq;
    return hasCrit ? LiquidVolumeRoute::bareRackett : LiquidVolumeRoute::none;
}

std::optional<std::size_t> ThermoPackage::pureFluidCarrying(const sVector& z) const
{
    if (pureFluid_.empty()) return std::nullopt;
    return pureFluidRoute(pureFluid_, components_, z);
}

std::string ThermoPackage::pureFluidMethod(std::size_t i) const
{
    const auto it = pureFluid_.find(i);
    return it == pureFluid_.end() ? std::string() : it->second->type();
}

const PureFluidModel* ThermoPackage::pureFluidModel(std::size_t i) const
{
    const auto it = pureFluid_.find(i);
    return it == pureFluid_.end() ? nullptr : it->second.get();
}

std::string ThermoPackage::liquidViscosityMethod() const
{
    if (!liquidViscosity_) return "";
    return liquidViscosity_->modelName() + "/" + liquidViscosityMixing_->ruleName();
}

std::string ThermoPackage::surfaceTensionMethod() const
{
    if (!surfaceTension_) return "";
    return surfaceTension_->modelName() + "/" + surfaceTensionMixing_->ruleName();
}

// ---- THE CALORIC FUNCTIONS AT A PHASE THE CALLER HOLDS (C378 defect 3) ------
//  Placed at the end of the file so that no line an EduTool lesson cites by
//  `file:line` above it moved.  The pressure is pureFluidPhasePressure's
//  (pureFluidStreamPressure's, with the partial-pressure rule of a vapour that
//  carries a trace), the ONE rule the stream functions price by: on or inside the band the
//  saturated branch of the phase held, beyond it (T, P) (review TD-04: a
//  pump holding a "liquid" its T and P put on the vapour side priced the
//  saturated liquid while the energy report priced the vapour).  The
//  generic route ignores the phase.
scalar ThermoPackage::H_real(scalar T, scalar P_Pa, const sVector& y,
                             DensityPhase ph) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            const bool liq = (ph == DensityPhase::Liquid);
            const scalar pp = pureFluidPhasePressure(m, T, P_Pa,
                                                     liq ? 0.0 : 1.0, y[*i]);
            if (pp == P_Pa && pureFluidPhaseState(m, T, P_Pa, liq).farAcross)
                announceAcross("enthalpy", components_[*i].name(), ph, T, P_Pa,
                               m.p_sat(T), true);
            return m.h_molar(T, pp);
        }
    return H_real(T, P_Pa, y);
}

scalar ThermoPackage::S_real(scalar T, scalar P_Pa, const sVector& y,
                             DensityPhase ph) const
{
    if (!pureFluid_.empty())
        if (auto i = pureFluidRoute(pureFluid_, components_, y))
        {
            const PureFluidModel& m = *pureFluid_.at(*i);
            const bool liq = (ph == DensityPhase::Liquid);
            const scalar pp = pureFluidPhasePressure(m, T, P_Pa,
                                                     liq ? 0.0 : 1.0, y[*i]);
            if (pp == P_Pa && pureFluidPhaseState(m, T, P_Pa, liq).farAcross)
                announceAcross("entropy", components_[*i].name(), ph, T, P_Pa,
                               m.p_sat(T), true);
            return m.s_molar(T, pp);
        }
    return S_real(T, P_Pa, y);
}

//  ---- WHAT THE PACKAGE ANSWERS A TRANSPORT PROPERTY WITH (C398 slice (a)) --
//  Read from the objects the package holds, never from the dictionary, so the
//  resolved view says what runs -- including the gas-viscosity model a
//  `transport {}` block without a vapour viscosity still gets from its
//  factory's default (readTransportBlock above, TransportModel::New).
//  Placed at the end of the file so no line a lesson cites above it moved.
ThermoPackage::TransportMethodInfo
ThermoPackage::transportMethodInfo(const std::string& key) const
{
    TransportMethodInfo r;
    if (key == "viscosity" && transport_)
    { r.model = transport_->modelName(); r.modelCitation = transport_->citation();
      r.modelWindow = transport_->validityWindow(); }
    else if (key == "thermalConductivity" && thermalConductivity_)
    { r.model = thermalConductivity_->modelName();
      r.modelCitation = thermalConductivity_->citation();
      r.modelWindow = thermalConductivity_->validityWindow(); }
    else if (key == "diffusivity" && diffusivity_)
    { r.model = diffusivity_->modelName(); r.modelCitation = diffusivity_->citation();
      r.modelWindow = diffusivity_->validityWindow(); }
    //  A block with no model word (C398 slice (b)) has no package model but
    //  still has its mixing rule: the view must name the rule either way.
    else if (key == "liquidViscosity" && (liquidViscosity_ || liquidViscosityMixing_))
    {
        if (liquidViscosity_)
        { r.model = liquidViscosity_->modelName();
          r.modelCitation = liquidViscosity_->citation();
          r.modelWindow = liquidViscosity_->validityWindow(); }
        if (liquidViscosityMixing_)
        { r.rule = liquidViscosityMixing_->ruleName();
          r.ruleCitation = liquidViscosityMixing_->citation();
          r.ruleWindow = liquidViscosityMixing_->validityWindow(); }
    }
    else if (key == "liquidConductivity" && (liquidConductivity_ || liquidConductivityMixing_))
    {
        if (liquidConductivity_)
        { r.model = liquidConductivity_->modelName();
          r.modelCitation = liquidConductivity_->citation();
          r.modelWindow = liquidConductivity_->validityWindow(); }
        if (liquidConductivityMixing_)
        { r.rule = liquidConductivityMixing_->ruleName();
          r.ruleCitation = liquidConductivityMixing_->citation();
          r.ruleWindow = liquidConductivityMixing_->validityWindow(); }
    }
    else if (key == "liquidDiffusivity" && liquidDiffusivity_)
        r.model = liquidDiffusivity_->modelName();
    else if (key == "surfaceTension" && (surfaceTension_ || surfaceTensionMixing_))
    {
        if (surfaceTension_) r.model = surfaceTension_->modelName();
        if (surfaceTensionMixing_)
        { r.rule = surfaceTensionMixing_->ruleName();
          r.ruleCitation = surfaceTensionMixing_->citation();
          r.ruleWindow = surfaceTensionMixing_->validityWindow(); }
    }
    return r;
}

//  ---- ONE LAW PER CONSTITUENT FOR THE LIQUID TRANSPORT PROPERTIES ------------
//  (DEV.md 4c C398, slice (b), addendum A1.)  Placed at the end of the file so
//  no line a lesson cites above it moved.

namespace {

//  The record block a package key reads.
std::string recordKeyOf(const std::string& key)
{
    return key == "liquidConductivity" ? std::string("liquidThermalConductivity") : key;
}

std::string propertyWords(const std::string& key)
{
    return key == "liquidViscosity"    ? "liquid viscosity"
         : key == "liquidConductivity" ? "liquid thermal conductivity" : "surface tension";
}

//  THE LEGACY WORDS (SL-03), one table.  A word of the first kind is a pin of
//  the record law of that NAME for every constituent (the words are
//  case-insensitive aliases, so word -> law name is this table, not an
//  identity); a predictive word names no record law; StoredCorrelation reads
//  the record's law and falls back, per component and announced, to
//  Brock-Bird.
enum class WordKind { pin, predictive, stored };
WordKind wordKind(const std::string& key, const std::string& w, std::string& law)
{
    if (key == "liquidViscosity")
    {
        if (w == "Andrade" || w == "andrade") { law = "andrade"; return WordKind::pin; }
        if (w == "Vogel"   || w == "vogel")   { law = "vogel";   return WordKind::pin; }
        law = w;   // chemsepEq101: the sub-block of the same name
        return WordKind::pin;
    }
    if (key == "liquidConductivity")
    {
        if (w == "SatoRiedel" || w == "satoRiedel") return WordKind::predictive;
        law = w;   // chemsepEq16
        return WordKind::pin;
    }
    if (w == "StoredCorrelation" || w == "storedCorrelation") return WordKind::stored;
    //  The record law TYPE written as a word: the record's own law, with no
    //  Brock-Bird fallback (a record without the block is refused there).
    if (w == "tauPower") return WordKind::stored;
    return WordKind::predictive;   // BrockBird and its spellings
}

} // namespace

const std::vector<ThermoPackage::LiquidLaw>& ThermoPackage::liquidLaws(const std::string& key) const
{
    if (key == "liquidViscosity")    return liquidViscosityLaws_;
    if (key == "liquidConductivity") return liquidConductivityLaws_;
    return surfaceTensionLaws_;
}

void ThermoPackage::resolveLiquidLaws(const std::string& key, const DictPtr& block)
{
    const std::string rkey  = recordKeyOf(key);
    const std::string words = propertyWords(key);
    const std::size_t N = components_.size();
    std::vector<LiquidLaw> laws(N);

    //  THE CASE'S PINS, beside the property: refused when the component is
    //  not in the system, when one component is pinned twice, when the
    //  reason is missing, and when its record holds no law of that name.
    std::map<std::size_t, std::pair<std::string, std::string>> pins;   // i -> (law, reason)
    if (block->found("pin"))
    {
        if (!block->hasDictList("pin"))
            throw std::runtime_error("transport " + words + ": `pin` is a list of"
                " entries, `pin ( { component <name>; law <name>; reason \"...\"; } );`");
        for (const auto& e : block->lookupDictList("pin"))
        {
            const std::string c = e->lookupWordOrDefault("component", "");
            std::string l = e->lookupWordOrDefault("law", "");
            const std::string r = e->lookupWordOrDefault("reason", "");
            std::size_t i = N;
            for (std::size_t k = 0; k < N; ++k) if (components_[k].name() == c) { i = k; break; }
            if (i == N)
            {
                std::string have;
                for (const auto& comp : components_) have += (have.empty() ? "" : ", ") + comp.name();
                throw std::runtime_error("transport " + words + ": pin names component '" + c
                    + "', which is not in the system (" + have + ").");
            }
            //  `table <name>` instead of `law <name>` (C398 slice (c)): the case's
            //  points become a law of this constituent's block, then the pin
            //  chooses it like any law.
            {
                RecordLawPin tp;
                tp.component = c;
                readCaseTablePin(e, rkey, tp, "transport " + words + ": pin of '" + c + "'");
                if (tp.caseLaw)
                {
                    components_[i].addCaseLaw(rkey, *tp.caseLaw, tp.caseSource);
                    l = tp.law;
                }
            }
            if (l.empty() || r.empty())
                throw std::runtime_error("transport " + words + ": the pin of '" + c + "' needs"
                    " both `law <name>;` and `reason \"...\";` -- a pin displaces the record's"
                    " preferred law, and the run says why.");
            if (pins.count(i))
                throw std::runtime_error("transport " + words + ": '" + c + "' is pinned twice;"
                    " one constituent holds one law.");
            const recordLaws::Block* blk = components_[i].recordLaws(rkey);
            if (!blk)
            {
                const std::string err = components_[i].lawsError(rkey);
                throw std::runtime_error("transport " + words + ": pin of '" + c + "' law `" + l
                    + "`: " + (err.empty() ? "the record has no " + rkey + " block, so it has"
                                             " no law to pin." : err));
            }
            if (blk->indexOf(l) < 0)
                throw std::runtime_error("transport " + words + ": pin of '" + c + "' law `" + l
                    + "`: the record has no law of that name -- its laws are: " + blk->names());
            pins[i] = { l, r };
        }
    }

    const std::string word = block->found("model") ? block->lookupWord("model") : std::string();
    for (std::size_t i = 0; i < N; ++i)
    {
        LiquidLaw& L = laws[i];
        const Component& c = components_[i];
        if (pins.count(i))
        {
            const recordLaws::Block* blk = c.recordLaws(rkey);
            const auto& law = blk->laws[std::size_t(blk->indexOf(pins.at(i).first))];
            L.law  = law.name;
            L.type = law.type;
            L.by   = "case pin (reason: " + pins.at(i).second + ")";
            continue;
        }
        if (!word.empty())
        {
            std::string lawName;
            switch (wordKind(key, word, lawName))
            {
            case WordKind::predictive:
                L.law = word; L.type = word; L.predictive = true;
                L.by = "the block's word `" + word + "`: predictive, no record law";
                break;
            case WordKind::pin:
                L.law = lawName; L.type = word;
                L.by = "the block's word `" + word + "`: a pin of the law `" + lawName
                     + "` for every constituent";
                break;
            case WordKind::stored:
            {
                L.type = word;
                const recordLaws::Block* blk = c.recordLaws(rkey);
                if (!c.hasSurfaceTension() && word == "tauPower")
                    L.absent = "surface tension of " + c.name() + ": the record has no"
                               " surfaceTension block, so the law type `tauPower` has no law"
                               " to read -- add the block with its source, or name a"
                               " predictive model (`model BrockBird;`)";
                else if (!c.hasSurfaceTension())
                    L.by = "the block's word `" + word + "`: the record has no surfaceTension"
                           " block, so Brock-Bird answers for this component (announced)";
                else if (!blk)
                    L.absent = c.lawsError(rkey);
                else if (blk->preferred < 0)
                    L.absent = "surface tension of " + c.name() + ": the record holds laws ("
                             + blk->names() + ") and marks none preferred -- mark one in the"
                               " record, or pin one beside the property";
                else
                {
                    L.law = blk->laws[std::size_t(blk->preferred)].name;
                    L.by  = "the block's word `" + word + "`: the record's "
                          + std::string(blk->laws.size() == 1 ? "one law" : "preferred law");
                }
                break;
            }
            }
            continue;
        }
        //  NO WORD: the record's preferred law.  An absence is a NAMED refusal
        //  at the constituent's first evaluation (SL-04: no factory default).
        const recordLaws::Block* blk = c.recordLaws(rkey);
        if (!blk)
        {
            const std::string err = c.lawsError(rkey);
            L.absent = !err.empty() ? err
                : words + " of " + c.name() + ": the record has no " + rkey + " block, so no"
                  " law of it prices this property -- add the block with its source, or"
                  " name a predictive model for the property (`model <word>;`)";
            continue;
        }
        if (blk->preferred < 0)
        {
            L.absent = words + " of " + c.name() + ": the record holds " + std::to_string(blk->laws.size())
                     + " laws (" + blk->names() + ") and marks none preferred -- mark one in the"
                       " record (`preferred <name>;`), or pin one beside the property"
                       " (`pin ( { component " + c.name() + "; law <name>; reason \"...\"; } );`)";
            continue;
        }
        const auto& law = blk->laws[std::size_t(blk->preferred)];
        L.law  = law.name;
        L.type = law.type;
        L.by   = blk->laws.size() == 1 ? "the record's one law" : "the record's preferred law";
    }
    if (key == "liquidViscosity")
    { liquidViscosityLaws_ = std::move(laws); liquidViscosityObj_.clear(); liquidViscosityObj_.resize(N); }
    else if (key == "liquidConductivity")
    { liquidConductivityLaws_ = std::move(laws); liquidConductivityObj_.clear(); liquidConductivityObj_.resize(N); }
    else
    { surfaceTensionLaws_ = std::move(laws); surfaceTensionObj_.clear(); surfaceTensionObj_.resize(N); }
}

namespace {

//  The hard window of a constituent's record law (`domain`), checked at every
//  evaluation; the law never switches.
void checkLiquidDomain(const Component& c, const std::string& rkey,
                       const ThermoPackage::LiquidLaw& L, scalar T, const std::string& words)
{
    if (L.predictive) return;
    const recordLaws::Block* blk = c.recordLaws(rkey);
    if (!blk) return;
    const int idx = blk->indexOf(L.law);
    if (idx < 0) return;
    const auto& law = blk->laws[std::size_t(idx)];
    //  A law has no hard window (C398: a future slice); its soft window is
    //  announced below where the type does not announce it itself.
    //  THE SOFT WINDOW OF A TYPE THAT DOES NOT READ ONE (review row SB-04).
    //  Andrade's and Vogel's forms check nothing themselves, so a `Tmin`/`Tmax`
    //  written in their law was printed by the view as "announced outside"
    //  and announced by nobody.  Announced here, once per law and component.
    const bool readsNoWindow = law.type == "andrade" || law.type == "Andrade"
                            || law.type == "vogel"   || law.type == "Vogel";
    if (readsNoWindow && law.hasSoft && (T < law.softLo || T > law.softHi))
        AdvisoryLog::instance().addAnnouncedOnce(
            "softWindow:" + rkey + ":" + L.law + "@" + c.name(), "validity", "warning",
            "component '" + c.name() + "'",
            words + " law " + law.label() + " evaluated at T = " + std::to_string(T)
            + " K, OUTSIDE its declared range (" + std::to_string(law.softLo) + " "
            + std::to_string(law.softHi) + ") -- extrapolated, still returned");
}

//  The self-description of a pure fluid's transport formulation (C398 review
//  row CV-07), once per component and property, with CHOUPO_LAW_TRACE set.
void tracePureFluid(const std::string& tag, const std::string& comp, const std::string& key,
                    const std::string& form, const std::string& method, const std::string& window)
{
    if (!recordLaws::traceOn()) return;
    static std::set<std::string> seen;
    if (!seen.insert(tag + ":" + comp + ":" + key).second) return;
    recordLaws::traceCall(tag, recordLaws::selfLine(comp, key, "none (pure fluid)", form,
        "pureFluids method " + method, window, form, "state-dependent", "pure-fluid kernel"));
}

//  pure*(): the first evaluation of a constituent's record law (C398 review):
//  the law describes itself (CV-07) and its datum's provenance is voiced
//  (CN-06).
template <class Eval>
void firstUse(const std::string& tag, const Component& c, const std::string& rkey,
              const ThermoPackage::LiquidLaw& L, Eval&& eval)
{
    c.consumeProperty(rkey);
    if (!recordLaws::traceOn()) return;
    const recordLaws::Block* blk = c.recordLaws(rkey);
    const recordLaws::Law* law = blk ? blk->find(L.law) : nullptr;
    const double Tp = law ? recordLaws::probeT(*law, c.Tc()) : 300.0;
    double v = std::numeric_limits<double>::quiet_NaN();
    try { v = eval(Tp); } catch (const std::exception&) {}
    recordLaws::traceCall(tag, recordLaws::selfLine(c.name(), rkey,
        law ? law->token() : std::string("its one law"), L.type, L.by,
        law ? law->windowText(recordLaws::familyOf(rkey)) : std::string("no window declared"),
        c.lawSource(rkey, L.law), recordLaws::valueText(v, Tp),
        law && !law->home.empty() ? law->home : c.recordHome()));
}

//  A predictive model a constituent runs on (review CV-20), once per package.
void firstUsePredictive(const std::string& tag, const Component& c, const std::string& rkey,
                        const ThermoPackage::LiquidLaw& L, const std::string& citation)
{
    if (!recordLaws::traceOn()) return;
    static std::set<std::string> seen;
    if (!seen.insert(tag + ":" + c.name() + ":" + rkey).second) return;
    recordLaws::traceCall(tag, recordLaws::selfLine(c.name(), rkey, "none (predictive)", L.type,
        L.by, "predictive: none per record", citation.empty() ? std::string("not stated by the model") : citation,
        "predictive", "no record law"));
}

DictPtr modelDict(const std::string& type)
{
    auto d = std::make_shared<Dictionary>("law");
    d->insert("model", EntryValue(type));
    return d;
}

} // namespace

scalar ThermoPackage::pureLiquidViscosity(std::size_t i, scalar T) const
{
    const LiquidLaw& L = liquidViscosityLaws_.at(i);
    if (!L.absent.empty())
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, L.absent);
    if (L.predictive) { firstUsePredictive(identity_, components_[i], "liquidViscosity", L, transportMethodInfo("liquidViscosity").modelCitation); return liquidViscosity_->viscosityLiquidPure(components_[i], T); }
    checkLiquidDomain(components_[i], "liquidViscosity", L, T, "liquid viscosity");
    auto& obj = liquidViscosityObj_.at(i);
    if (!obj)
    {
        //  A record's table carries its source (C398 slice (c)).
        if (const auto* blk = components_[i].recordLaws("liquidViscosity"))
            if (const auto* law = blk->find(L.law))
                components_[i].requireTableSource("liquidViscosity", *law);
        obj = LiquidViscosityModel::New(modelDict(L.type)); obj->bindLaw(L.law);
        const auto* o = obj.get(); const Component& ci = components_[i];
        firstUse(identity_, ci, "liquidViscosity", L, [o, &ci](double t) { return o->viscosityLiquidPure(ci, t); });
    }
    return obj->viscosityLiquidPure(components_[i], T);
}

scalar ThermoPackage::pureLiquidConductivity(std::size_t i, scalar T) const
{
    const LiquidLaw& L = liquidConductivityLaws_.at(i);
    if (!L.absent.empty())
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, L.absent);
    if (L.predictive) { firstUsePredictive(identity_, components_[i], "liquidThermalConductivity", L, transportMethodInfo("liquidConductivity").modelCitation); return liquidConductivity_->conductivityLiquidPure(components_[i], T); }
    checkLiquidDomain(components_[i], "liquidThermalConductivity", L, T, "liquid thermal conductivity");
    auto& obj = liquidConductivityObj_.at(i);
    if (!obj)
    {
        obj = LiquidConductivityModel::New(modelDict(L.type)); obj->bindLaw(L.law);
        const auto* o = obj.get(); const Component& ci = components_[i];
        firstUse(identity_, ci, "liquidThermalConductivity", L, [o, &ci](double t) { return o->conductivityLiquidPure(ci, t); });
    }
    return obj->conductivityLiquidPure(components_[i], T);
}

scalar ThermoPackage::pureSurfaceTension(std::size_t i, scalar T) const
{
    const LiquidLaw& L = surfaceTensionLaws_.at(i);
    if (!L.absent.empty())
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum, L.absent);
    if (L.predictive) { firstUsePredictive(identity_, components_[i], "surfaceTension", L, transportMethodInfo("surfaceTension").modelCitation); return surfaceTension_->sigmaPure(components_[i], T); }
    checkLiquidDomain(components_[i], "surfaceTension", L, T, "surface tension");
    auto& obj = surfaceTensionObj_.at(i);
    if (!obj)
    {
        obj = SurfaceTensionModel::New(modelDict(L.type)); obj->bindLaw(L.law);
        const auto* o = obj.get(); const Component& ci = components_[i];
        firstUse(identity_, ci, "surfaceTension", L, [o, &ci](double t) { return o->sigmaPure(ci, t); });
    }
    return obj->sigmaPure(components_[i], T);
}

//  ---- A CASE PIN OF A RECORD LAW HELD BY THE COMPONENT (C398 slice (b)) ----
//  The vapour-pressure and heat-capacity laws are built by the component; a
//  pin beside the property replaces the record's preferred law ONCE:
//      equilibrium { vaporPressure { pin ( { component; law; reason; } ); } }
//      caloric { idealGasHeatCapacity | liquidHeatCapacity | solidHeatCapacity
//                { pin ( ... ); } }
//  (A variant that changes `equilibrium` or `caloric` replaces the block and
//  is announced as a model boundary: THE RULING, point 2.)
//
//  WHERE IT IS APPLIED (review row SB-01).  Not here: a formulation may take
//  its own copy of a component during assembly -- the reactive electrolyte
//  engine captured one for its vapour pressures -- and a pin applied to the
//  package's copy afterwards never reached it, while the view printed "case
//  pin".  The builder reads the pins here, holds them in a RecordLawPinScope
//  around the whole assembly, and Database::loadComponent applies each one to
//  every copy it builds; verifyRecordLawPins then checks the package.
std::vector<RecordLawPin> ThermoPackage::readRecordLawPins(const DictPtr& system)
{
    struct Home { const char* block; const char* property; };
    static const Home homes[] = {
        { "equilibrium", "vaporPressure" },
        { "caloric",     "idealGasHeatCapacity" },
        { "caloric",     "liquidHeatCapacity" },
        { "caloric",     "solidHeatCapacity" },
    };
    std::vector<RecordLawPin> out;
    for (const auto& h : homes)
    {
        if (!system->found(h.block)) continue;
        const DictPtr outer = system->subDict(h.block);
        if (!outer->found(h.property)) continue;
        const std::string where = std::string(h.block) + "." + h.property;
        const DictPtr b = outer->subDict(h.property);
        for (const auto& k : b->keys())
            if (k != "pin")
                throw std::runtime_error(where + ": `" + k + "` is read by nothing -- this"
                    " block holds the case's pins of the records' laws, `pin ( { component"
                    " <name>; law <name>; reason \"...\"; } );`.");
        if (!b->found("pin") || !b->hasDictList("pin"))
            throw std::runtime_error(where + ": write `pin ( { component <name>; law <name>;"
                " reason \"...\"; } );`.");
        std::set<std::string> seen;
        for (const auto& e : b->lookupDictList("pin"))
        {
            RecordLawPin p;
            p.component = e->lookupWordOrDefault("component", "");
            p.property  = h.property;
            p.law       = e->lookupWordOrDefault("law", "");
            p.reason    = e->lookupWordOrDefault("reason", "");
            //  A component the system does not hold is named as such (review
            //  row TG-14), before its table file is read.
            if (!p.component.empty() && system->found("components"))
            {
                const auto comps = system->lookupWordList("components");
                if (std::find(comps.begin(), comps.end(), p.component) == comps.end())
                {
                    std::string held;
                    for (const auto& c : comps) held += (held.empty() ? "" : ", ") + c;
                    throw std::runtime_error(where + ": pin names component '" + p.component
                        + "', which is not in the system (" + held + ").");
                }
            }
            //  `table <name>` instead of `law <name>`: the case's points
            //  (C398 slice (c)), read from constant/experiments/<name>.dat.
            if (!p.component.empty())
                readCaseTablePin(e, h.property, p, where + ": pin of '" + p.component + "'");
            if (p.component.empty() || p.law.empty() || p.reason.empty())
                throw std::runtime_error(where + ": a pin needs `component <name>;`,"
                    " `law <name>;` (or `table <name>;`) and `reason \"...\";`.");
            if (!seen.insert(p.component).second)
                throw std::runtime_error(where + ": '" + p.component + "' is pinned twice;"
                    " one constituent holds one law.");
            out.push_back(p);
        }
    }
    return out;
}

std::string ThermoPackage::resolvedIdentity(const std::string& definition, const std::string& pairsBase) const
{
    std::string in = definition + "|" + pairsBase;
    if (hasActivity())
        for (const auto& e : activity().resolvedPairs())
            in += "|pair " + e.i + "-" + e.j + ":" + e.status + ":" + e.source + ":" + e.provSource
                  + (e.set.empty() ? std::string() : ":set " + e.set);
    for (std::size_t i = 0; i < n(); ++i)
    {
        const Component& c = components_[i];
        in += "|" + c.name() + "@" + c.recordHome();
        //  A table law (C398 slice (c)) adds its own description -- points,
        //  span, interpolation, columns, a case's extension -- so two
        //  packages that pin one table differently are two identities.  ACROSS
        //  SECTORS it is the guard for the TG-02 shape (review row TG-15): two
        //  sector dictionaries with one pin text over two files.  Today the
        //  per-node pairs base already differs between two sectors, so this
        //  line is the guard that does not depend on that base.
        auto tableOf = [&](const std::string& rkey, const std::string& law)
        {
            const recordLaws::Block* b = c.recordLaws(rkey);
            const recordLaws::Law* L = b ? b->find(law) : nullptr;
            return (L && L->isTable) ? "|" + L->tableText + "@" + L->home : std::string();
        };
        for (const char* p : { "vaporPressure", "idealGasHeatCapacity", "liquidHeatCapacity", "solidHeatCapacity" })
        {
            const auto ch = c.lawChoice(p);
            in += std::string(";") + p + "=" + ch.law + "/" + ch.type + "/" + ch.by;
            if (ch.type == "table") in += tableOf(p, ch.law);
        }
        for (const auto* t : { &liquidViscosityLaws_, &liquidConductivityLaws_, &surfaceTensionLaws_ })
            if (i < t->size())
            {
                in += ";" + (*t)[i].law + "/" + (*t)[i].type + "/" + (*t)[i].by;
                if ((*t)[i].type == "table" && t == &liquidViscosityLaws_) in += tableOf("liquidViscosity", (*t)[i].law);
            }
        if (const auto it = pureFluid_.find(i); it != pureFluid_.end()) in += ";pure " + it->second->type();
    }
    std::uint64_t h = 1469598103934665603ULL;     // FNV-1a, as the definition's fingerprint
    for (unsigned char ch : in) { h ^= ch; h *= 1099511628211ULL; }
    char b[24];
    std::snprintf(b, sizeof b, "%016llx", static_cast<unsigned long long>(h));
    return b;
}

void ThermoPackage::traceSelf() const
{
    if (!recordLaws::traceOn()) return;
    const std::string tag = identity_;
    auto emit = [&](const std::string& line) { recordLaws::traceCall(tag, line); };
    //  The binary pairs the activity model holds (review CV-26).
    if (hasActivity())
        for (const auto& e : activity().resolvedPairs())
            std::cerr << "[pair-call] #" << (tag.empty() ? std::string("?") : tag) << " pair " << e.i << "-"
                      << e.j << ": " << e.status << (e.source.empty() ? std::string() : " (" + e.source + ")")
                      << (e.provSource.empty() ? std::string() : ", provenance " + e.provSource)
                      << (e.set.empty() ? std::string() : ", set " + e.set) << "\n";
    auto orNone = [](const std::string& x, const char* none) { return x.empty() ? std::string(none) : x; };
    //  The activity model, where the formulation is one the view describes.
    if (hasActivity() && (formulation_ == "gammaPhi" || formulation_ == "gammaGamma"))
        emit(recordLaws::modelLine("mixture", "liquidActivity", activity().modelName(),
             "the formulation's liquid activity model", "none declared", "its pairs, listed under equilibrium"));
    //  The transport models and the mixing rules.
    static const char* keys[][2] = { { "viscosity", "vapourViscosity" }, { "thermalConductivity", "vapourConductivity" },
                                     { "diffusivity", "vapourDiffusivity" }, { "liquidDiffusivity", "liquidDiffusivity" },
                                     { "liquidViscosity", "liquidViscosity" }, { "liquidConductivity", "liquidThermalConductivity" },
                                     { "surfaceTension", "surfaceTension" } };
    for (const auto& k : keys)
    {
        const auto info = transportMethodInfo(k[0]);
        const bool perConstituent = std::string(k[0]) == "liquidViscosity"
            || std::string(k[0]) == "liquidConductivity" || std::string(k[0]) == "surfaceTension";
        if (!perConstituent && !info.model.empty())
            emit(recordLaws::modelLine("mixture", k[1], info.model, "the block's word",
                 orNone(info.modelWindow, "none declared"), orNone(info.modelCitation, "not stated by the model")));
        if (!info.rule.empty())
            emit(recordLaws::modelLine("mixture", std::string(k[1]) + ".mixingRule", info.rule, "the package's rule",
                 orNone(info.ruleWindow, "none declared"), orNone(info.ruleCitation, "not stated by the rule")));
    }
    //  C398 (d), C421 (8): the measured mixture values, in the lines the view prints.
    for (const auto* ms : { &liquidViscosityMeasured_, &liquidConductivityMeasured_, &surfaceTensionMeasured_ })
        for (const auto& m : *ms)
            for (const auto& line : liquidTransport::describeLines(m, components_)) emit(line);
    for (const auto& line : liquidTransport::describe(liquidDiffusionDecl_, components_)) emit(line);
    if (!transportMethodInfo("viscosity").model.empty())
        emit(recordLaws::modelLine("mixture", "vapourViscosity.mixingRule", "Wilke", "fixed in code",
             "none declared", "transport/GasMixingRules.H"));
    if (!transportMethodInfo("thermalConductivity").model.empty())
        emit(recordLaws::modelLine("mixture", "vapourConductivity.mixingRule", "Wassiljewa (Mason-Saxena)",
             "fixed in code", "none declared", "transport/GasMixingRules.H"));
    //  Each pure-fluid formulation: saturation, density, enthalpy.
    for (const auto& [i, m] : pureFluid_)
    {
        const auto w = m->saturationWindow();
        const std::string win = "saturation line " + std::to_string(w.first) + "-" + std::to_string(w.second) + " K";
        for (const char* aspect : { "vaporPressure", "density", "enthalpy" })
            emit(recordLaws::selfLine(components_[i].name(), std::string("pureFluid.") + aspect,
                 "none (pure fluid)", m->densityFormulation(), "pureFluids method " + m->type(), win,
                 m->densityFormulation(), "state-dependent", "pure-fluid kernel"));
    }
    //  Each Henry pair the package uses.
    if (const HenryMixedSolventActivity* hm = mixedHenry())
        for (std::size_t i = 0; i < n(); ++i)
            for (std::size_t j = 0; hm->isSolute(i) && j < hm->solventNames().size(); ++j)
            {
                const auto& hl = hm->record(i, j);
                std::cerr << "[pair-call] #" << (tag.empty() ? std::string("?") : tag) << " "
                          << henryLine(components_[i].name(), hm->solventNames()[j],
                                       hl.H_ref(), hl.T_ref(), hl.dHdiss()) << "\n";
            }
    for (std::size_t i = 0; i < n(); ++i)
        if (isHenrySolute(i) && HenrysLawRegistry::has(components_[i].name(), solventName_))
        {
            const auto& hl = HenrysLawRegistry::byPair(components_[i].name(), solventName_);
            std::cerr << "[pair-call] #" << (tag.empty() ? std::string("?") : tag) << " "
                      << henryLine(components_[i].name(), solventName_, hl.H_ref(), hl.T_ref(), hl.dHdiss()) << "\n";
        }
}

std::string ThermoPackage::henryLine(const std::string& solute, const std::string& solvent,
                                     double Href, double Tref, double dH)
{
    char b[160];
    std::snprintf(b, sizeof b, ": H_ref %.8g Pa at %.6g K, dH_diss %.8g J/mol", Href, Tref, dH);
    return "henry pair " + solute + "-" + solvent + b + " (pair file parameters/Henry/" + solute + "-"
         + solvent + ".dat)";
}

void ThermoPackage::verifyRecordLawPins(const std::vector<RecordLawPin>& pins,
                                        const std::string& formulation) const
{
    for (const auto& p : pins)
    {
        const Component* c = nullptr;
        for (const auto& comp : components_)
            if (comp.name() == p.component) { c = &comp; break; }
        if (!c)
        {
            std::string have;
            for (const auto& comp : components_) have += (have.empty() ? "" : ", ") + comp.name();
            throw std::runtime_error("pin of " + p.property + " law `" + p.law + "`: component '"
                + p.component + "' is not in the system (" + have + ").");
        }
        const Component::LawChoice ch = c->lawChoice(p.property);
        if (ch.law != p.law || ch.by.rfind("case pin", 0) != 0)
            throw std::runtime_error("formulation " + formulation + " did not apply the pin of "
                + p.component + "'s " + p.property + " law `" + p.law + "` (its package holds `"
                + (ch.law.empty() ? std::string("its one law") : ch.law) + "`): a pin this"
                " formulation cannot honour is refused rather than printed as applied.");
    }
}

// ---- THE LIQUID DIFFUSIVITY A PACKAGE RETURNS, AND A MEASURED MIXTURE VISCOSITY ----
//  DEV.md 4c C398 slice (d); the grammar and its refusals:
//  transport/LiquidTransportDeclarations.H.  Placed at the end of the file so
//  that no line an EduTool lesson cites above it moved.
namespace {
std::string fmtG(const char* f, double v)
{
    char b[64];
    std::snprintf(b, sizeof b, f, v);
    return b;
}
std::string setWords(const std::vector<Component>& comps, const std::vector<std::size_t>& set)
{
    std::string s;
    for (const std::size_t i : set) s += (s.empty() ? "" : " + ") + comps[i].name();
    return s;
}
} // namespace

const std::vector<liquidTransport::MixtureMeasurement>&
ThermoPackage::measuredOf(const std::string& property) const
{
    if (property == "liquidThermalConductivity") return liquidConductivityMeasured_;
    if (property == "surfaceTension")            return surfaceTensionMeasured_;
    return liquidViscosityMeasured_;
}

const liquidTransport::ViscosityMeasurement*
ThermoPackage::liquidViscosityMeasurementFor(const sVector& x) const
{
    return measuredMixtureFor("liquidViscosity", x);
}

const liquidTransport::MixtureMeasurement*
ThermoPackage::measuredMixtureFor(const std::string& property, const sVector& x) const
{
    const auto& measured = measuredOf(property);
    if (measured.empty()) return nullptr;
    const std::string quantity = liquidTransport::quantityWord(property);
    std::vector<std::size_t> set;
    for (std::size_t i = 0; i < x.size() && i < components_.size(); ++i)
        if (x[i] > 0.0) set.push_back(i);
    //  AN EXACT SET WINS (C402: a case with two feeds of different sets -- a
    //  nanofiltration and a seawater unit, a feed with and without a trace
    //  constituent -- declares one stated value per set; the refusal below is
    //  for a liquid that NONE of them describes).
    for (const auto& m : measured)
        if (m.use == "method" && m.set == set) return &m;
    //  THE COMPONENTS A RECORD IGNORES (C421 slice (8), F): the liquid's set
    //  is the record's set plus members of its `ignores`; the share is
    //  checked against the bound where the value is taken.
    for (const auto& m : measured)
    {
        if (m.use != "method" || m.ignored.empty()) continue;
        std::vector<std::size_t> core;
        for (const std::size_t i : set)
            if (std::find(m.ignored.begin(), m.ignored.end(), i) == m.ignored.end()) core.push_back(i);
        if (core == m.set) return &m;
    }
    for (const auto& m : measured)
    {
        if (m.use != "method") continue;
        if (m.set == set) return &m;
        //  THE SET IS PART OF THE BOX (review row DG-02).  A liquid that shares
        //  a constituent with the stated value's set but is not that set -- a
        //  trace of another component, or one of the set's components gone --
        //  is OUTSIDE the box: refused, never handed over to a law.  A liquid
        //  that shares none is another liquid, and this value says nothing of it.
        bool shares = false;
        for (const std::size_t i : set)
            if (std::find(m.set.begin(), m.set.end(), i) != m.set.end()) shares = true;
        if (!shares) continue;
        //  A PURE CONSTITUENT of the stated set is not a mixture the statement
        //  describes (review row DG-11): it is priced by its own record law,
        //  said once per run -- a stated mixture value never makes its pure
        //  constituents unpriceable.
        if (set.size() == 1)
        {
            const std::string msg = "the " + liquidTransport::statedWords(m) + " does not describe pure "
                + components_[set.front()].name() + "; its record law is used";
            if (AdvisoryLog::instance().addAnnouncedOnce("statedViscosityPure:" + m.name + ":"
                    + components_[set.front()].name(), "approximation", "info", quantity, msg))
                std::cout << "  [" << quantity << "] " << msg << "\n";
            continue;
        }
        std::vector<std::size_t> extra, missing;
        for (const std::size_t i : set)
            if (std::find(m.set.begin(), m.set.end(), i) == m.set.end()
                && std::find(m.ignored.begin(), m.ignored.end(), i) == m.ignored.end()) extra.push_back(i);
        for (const std::size_t i : m.set)
            if (std::find(set.begin(), set.end(), i) == set.end()) missing.push_back(i);
        throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain,
            quantity + " of " + setWords(components_, set) + ": the case's "
            + liquidTransport::statedWords(m) + " (" + m.where + ") describes "
            + setWords(components_, m.set) + ", and this liquid "
            + (extra.empty() ? std::string() : "also holds " + setWords(components_, extra))
            + (!extra.empty() && !missing.empty() ? " and " : "")
            + (missing.empty() ? std::string() : "holds no " + setWords(components_, missing))
            + " -- outside the box of the stated value (its set is part of its box); a stated"
              " value is never handed over to a law.",
            "a liquid of exactly the stated set, or a stated value for this set"
            + std::string(m.ignored.empty() ? ", or `ignores ( <components> ); ignoresReason \"...\";"
                                              " ignoresUpTo <mass fraction>;` on the entry" : ""));
    }
    return nullptr;
}

//  `computed` null: the `use method` measurement of x's set IS the value
//  inside its authorised box, and a state outside the box is refused (never
//  handed over to a law).  `computed` given: the value stands, and each
//  `use check` measurement of x's set inside its box is printed beside it,
//  once.
scalar ThermoPackage::measuredOrCheckedViscosity(scalar T, const sVector& x,
                                                 const scalar* computed) const
{
    return measuredOrChecked("liquidViscosity", T, x, computed);
}

scalar ThermoPackage::measuredOrChecked(const std::string& property, scalar T, const sVector& x,
                                        const scalar* computed) const
{
    const std::string quantity = liquidTransport::quantityWord(property);
    const std::string unit = liquidTransport::valueUnit(property);
    if (!computed)
    {
        const liquidTransport::MixtureMeasurement& m = *measuredMixtureFor(property, x);
        //  F: what the record ignores is present up to its bound, or the run refuses.
        const scalar share = liquidTransport::ignoredShare(components_, m, x);
        if (share > 0.0)
        {
            if (share > m.ignoresUpTo)
                throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain,
                    quantity + " of " + setWords(components_, m.set) + ": the components table "
                    + m.name + " ignores make up a mass fraction of " + fmtG("%.6g", share)
                    + " of this liquid, beyond the " + fmtG("%.6g", m.ignoresUpTo) + " the case declared"
                    " (ignoresUpTo; reason for ignoring: " + m.ignoresReason + ").",
                    "a liquid with less of the ignored components, or a larger `ignoresUpTo` with its"
                    " reason (a hypothesis), or a record that describes them");
            liquidTransport::announceIgnored(m, components_, share);
        }
        const std::map<std::string, scalar> w = liquidTransport::massFractionsOf(components_, m.set, x);
        const std::string out = liquidTransport::outsideBox(m, T, w);
        if (!out.empty())
            throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain,
                quantity + " of " + setWords(components_, m.set) + ": " + out
                + " is outside the " + liquidTransport::boxName(m) + " the case declared for its " + liquidTransport::statedWords(m)
                + " (" + m.where + ").  A stated value the case marks as the set's method is never"
                  " extrapolated nor handed over to another.",
                "a state inside the " + liquidTransport::boxName(m) + ", or a wider one with its reason (a hypothesis)");
        return liquidTransport::valueAt(m, T, w);
    }
    std::vector<std::size_t> set;
    for (std::size_t i = 0; i < x.size() && i < components_.size(); ++i)
        if (x[i] > 0.0) set.push_back(i);
    for (const auto& m : measuredOf(property))
    {
        if (m.use != "check" || m.set != set) continue;
        const auto w = liquidTransport::massFractionsOf(components_, m.set, x);
        const std::string out = liquidTransport::outsideBox(m, T, w);
        const scalar v = out.empty() ? liquidTransport::valueAt(m, T, w) : m.mu;
        const std::string msg = out.empty()
            ? liquidTransport::statedWords(m) + " " + fmtG("%.6g ", v) + unit + " beside the computed "
              + fmtG("%.6g ", *computed) + unit + " (" + fmtG("%+.3g %%", (*computed / v - 1.0) * 100.0)
              + "), at " + fmtG("%.6g K", T) + "; checked, not used"
            : liquidTransport::statedWords(m) + ": not at its conditions (" + out + ")";
        if (AdvisoryLog::instance().addAnnouncedOnce("liquidViscosityChecked:" + m.name,
                "approximation", "info", quantity, msg))
            std::cout << "  [" << quantity << "] " << msg << "\n";
    }
    return *computed;
}

//  D0 of solute i in solvent j.  `muMix` > 0: as a VISCOSITY-CORRECTED rule
//  needs it, D0_ij mu_j / mu -- for a correlation in 1/mu_j (Wilke-Chang)
//  that IS the correlation evaluated in the mixture's viscosity, computed so,
//  term for term; for a declared datum, the datum times its solvent's pure
//  viscosity over the mixture's.  `muMix` <= 0: D0_ij as declared.
scalar ThermoPackage::infiniteDilutionInMixture(scalar T, std::size_t i, std::size_t j,
                                                scalar muMix) const
{
    //  V_A at the normal boiling point (slice d2), or the refusal by name.
    auto soluteVolumeOrRefuse = [&](std::size_t a, std::size_t b)
    {
        const SoluteVolumeAtTb& v = soluteVolumeAtTb(a);
        if (!v.ok)
            throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
                "liquid diffusivity of " + components_[a].name() + " at infinite dilution in "
                + components_[b].name() + ": " + v.refusal + ".  The record's 25 C volume is"
                  " never substituted for it.",
                "an entry for the pair with a value and its source: `infiniteDilution { entries ("
                " { solute " + components_[a].name() + "; solvent " + components_[b].name()
                + "; kind infiniteDilution; ... } ); }`");
        return v.V_m3;
    };
    //  The pure solvent's viscosity, for a correlation in its textbook form.
    auto pureSolvent = [&]()
    {
        if (liquidViscosityLaws_.empty())
            throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
                "liquid diffusivity of " + components_[i].name() + " at infinite dilution in "
                + components_[j].name() + ": the correlation reads the solvent's viscosity, and"
                  " the property dictionary declares no liquid viscosity.",
                "`transport { liquid { viscosity { } } }` (each record's law) beside the"
                " diffusivity block");
        return pureLiquidViscosity(j, T);
    };
    if (const auto* e = liquidDiffusionDecl_.entryFor(i, j))
    {
        if (!e->model.empty())
        {
            //  THE CORRELATION NAMED FOR THIS PAIR (an entry with `model` and its
            //  reason; e.g. Wilke-Chang with water as the solute, outside the
            //  method's stated scope, which the view marks).
            auto md = std::make_shared<Dictionary>("liquidDiffusivity");
            md->insert("model", EntryValue(e->model));
            const auto mdl = LiquidDiffusivityModel::New(md);
            return mdl->diffusivityLiquidBinary(components_.at(i), components_.at(j), T,
                                                muMix > 0.0 ? muMix : pureSolvent(),
                                                soluteVolumeOrRefuse(i, j));
        }
        if (T < e->boxT.first || T > e->boxT.second)
            throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain,
                "liquid diffusivity of " + components_[i].name() + " at infinite dilution in "
                + components_[j].name() + ": T = " + fmtG("%.6g K", T) + " is outside the box ("
                + fmtG("%.6g", e->boxT.first) + fmtG("-%.6g K", e->boxT.second) + ") the case"
                " declared for its datum (" + e->where + ").  A declared datum is never"
                " extrapolated nor handed over to the default correlation.",
                "a state inside the box, or a wider box with its reason (a hypothesis)");
        //  ONE TEMPERATURE RULE (C402, review MB-04): a declared entry is stated at ITS OWN temperature, and the
        //  run's temperature takes it there by the same Stokes-Einstein factor an ion's D0 gets,
        //  D(T) = D(T_entry) (T/T_entry)(mu(T_entry)/mu(T)) on the solvent's pure viscosity -- priced only when the
        //  case declares a liquid viscosity, and said once per entry and temperature either way.
        scalar Dt = e->D;
        if (std::fabs(T - e->T) > 1.0e-9)
        {
            std::string said;
            if (!liquidViscosityLaws_.empty())
            {
                const scalar f = (T / e->T) * pureLiquidViscosity(j, e->T) / pureLiquidViscosity(j, T);
                Dt = e->D * f;
                said = "declared D of " + components_[i].name() + " in " + components_[j].name() + ": "
                     + fmtG("%.5g", e->D) + " m2/s at " + fmtG("%.6g K", e->T)
                     + " x Stokes-Einstein (T/T_entry)(mu(T_entry)/mu(T)) = "
                     + fmtG("%.6f", f) + " at " + fmtG("%.6g K", T) + " -> " + fmtG("%.5g", Dt) + " m2/s";
            }
            else
                said = "declared D of " + components_[i].name() + " in " + components_[j].name() + " (stated at "
                     + fmtG("%.6g K", e->T) + ") is NOT temperature-corrected to " + fmtG("%.6g K", T)
                     + ": the case declares no liquid viscosity (`transport { liquid { viscosity { ... } } }`)";
            if (AdvisoryLog::instance().add("model", liquidViscosityLaws_.empty() ? "warning" : "info",
                    "liquid diffusivity (" + components_[i].name() + " at " + fmtG("%.4f K", T) + ")", said))
                std::cout << "  [D(T)] " << said << "\n";
        }
        if (!(muMix > 0.0)) return Dt;
        return Dt * pureLiquidViscosity(j, T) / muMix;
    }
    if (!liquidDiffusivity_)
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity of " + components_[i].name() + " at infinite dilution in "
            + components_[j].name() + ": " + (liquidDiffusionDecl_.declared
                ? "the property dictionary declares entries but none for this pair and"
                  " direction, and no default correlation"
                : "the property dictionary declares no liquid diffusivity")
            + " -- write `transport { liquid { diffusivity { returns infiniteDilution;"
              " infiniteDilution { default { model WilkeChang; } entries ( { solute "
            + components_[i].name() + "; solvent " + components_[j].name()
            + "; kind infiniteDilution; ... } ); } } } }`.",
            "`transport { liquid { diffusivity { returns infiniteDilution; infiniteDilution {"
            " default { model WilkeChang; } entries ( { solute " + components_[i].name()
            + "; solvent " + components_[j].name() + "; kind infiniteDilution; ... } ); } } } }`");
    if (liquidTransport::isWater(components_[i]))
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity of " + components_[i].name() + " at infinite dilution in "
            + components_[j].name() + ": " + liquidTransport::waterSoluteRefusal(
                liquidDiffusivity_->modelName(), components_[j].name()),
            "an entry for the pair (a value with its source, or the correlation named with its reason)");
    return liquidDiffusivity_->diffusivityLiquidBinary(components_.at(i), components_.at(j), T,
                                                        muMix > 0.0 ? muMix : pureSolvent(),
                                                        soluteVolumeOrRefuse(i, j));
}

scalar ThermoPackage::diffusivityLiquidEffective(scalar T, const sVector& x) const
{
    using namespace liquidTransport;
    const DiffusivityDeclaration& d = liquidDiffusionDecl_;
    if (!d.declared)
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity: the property dictionary declares no `transport { liquid {"
            " diffusivity { } } }`.",
            "`diffusivity { returns effective; composition { rule <name>; } infiniteDilution {"
            " default { model WilkeChang; } } thermodynamicFactor { take 1; } }`");
    if (d.returns != Returns::effective)
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity: the property dictionary returns `" + std::string(returnsName(d.returns))
            + "` values, and this consumer takes the EFFECTIVE diffusivity of the liquid.",
            "`returns effective;` with its `composition { rule <name>; }` and"
            " `thermodynamicFactor { take 1; }`");
    std::vector<std::size_t> present;
    for (std::size_t k = 0; k < x.size() && k < components_.size(); ++k)
        if (x[k] > 0.0) present.push_back(k);
    if (present.size() >= 3)
    {
        if (d.rule != Rule::VignesKooijmanTaylor)
            throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
                "liquid diffusivity: an effective diffusivity of a constituent in a liquid of "
                + std::to_string(present.size()) + " components (" + setWords(components_, present)
                + ") is refused for rule " + ruleName(d.rule) + ": no multicomponent form of it has"
                  " been read (Kooijman & Taylor 1991 say arithmetic and mole-fraction-weighted"
                  " averages were tried and none was better than their Eq. 23).  DEV.md 4c C329"
                  " slice B2, ruling 1.",
                "`composition { rule VignesKooijmanTaylor; reduction Wilke; }`, or a binary liquid");
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity: a liquid of " + std::to_string(present.size()) + " components ("
            + setWords(components_, present) + ") has one effective diffusivity PER COMPONENT"
            " (Taylor & Krishna 1993, Eq. 6.1.14), and this request names none.",
            "the component: `D_L_effective_<component>` in a props case, or the request's"
            " component in `liquidProperty::evaluate`");
    }
    if (present.size() < 2)
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity: the liquid is pure, so its diffusivity is a self-diffusion"
            " coefficient (kind `self`), which no datum or rule of this slice provides.",
            "a liquid of two components");
    const std::size_t a = present[0], b = present[1];
    scalar Dab = 0.0, Dba = 0.0;     // D0 of a in b, D0 of b in a
    if (ruleIsViscosityCorrected(d.rule))
    {
        const scalar mu = viscosityLiquid(T, x);
        Dab = infiniteDilutionInMixture(T, a, b, mu);
        Dba = infiniteDilutionInMixture(T, b, a, mu);
    }
    else
    {
        Dab = diffusivityLiquid(T, a, b);
        Dba = diffusivityLiquid(T, b, a);
    }
    //  Gamma is taken as 1 (`thermodynamicFactor { take 1; }`, required with
    //  `returns effective`): nothing multiplies.
    switch (d.rule)
    {
        case Rule::CaldwellBabb:
        case Rule::AndersonBabb:
            return x[a] * Dba + x[b] * Dab;
        case Rule::Vignes:
        case Rule::LefflerCullinan:
        case Rule::VignesKooijmanTaylor:    // Eq. 23 with no third component IS Vignes
            return std::pow(Dba, x[a]) * std::pow(Dab, x[b]);
        case Rule::none: break;
    }
    throw std::logic_error("diffusivityLiquidEffective: no rule (the reader refuses this)");
}

//  C329 slice B2a.  The pair (Maxwell-Stefan) value D_ij of i and j in the
//  mixture x, Kooijman & Taylor (1991) Eq. 23:
//      D_ij = (D0_ij)^x_j (D0_ji)^x_i  prod_{k != i,j} (D0_ik D0_jk)^(x_k/2).
//  A D0 is asked for only when its exponent is positive, so a component that
//  is absent asks for nothing and a binary is exactly the shipped Vignes
//  product (the gate holds both to 1e-12).
scalar ThermoPackage::liquidPairDiffusivity(scalar T, const sVector& x,
                                            std::size_t i, std::size_t j) const
{
    using namespace liquidTransport;
    const DiffusivityDeclaration& d = liquidDiffusionDecl_;
    if (!d.declared || d.returns != Returns::effective || d.rule != Rule::VignesKooijmanTaylor)
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity: the pair values of a mixture are the Maxwell-Stefan values of"
            " Kooijman & Taylor (1991) Eq. 23, and the property dictionary does not declare"
            " `returns effective` with `rule VignesKooijmanTaylor`.",
            "`diffusivity { returns effective; composition { rule VignesKooijmanTaylor; reduction"
            " Wilke; } infiniteDilution { ... } thermodynamicFactor { take 1; } }`");
    if (i == j || i >= components_.size() || j >= components_.size() || i >= x.size() || j >= x.size())
        throw std::invalid_argument("liquidPairDiffusivity: two different components of the package");
    scalar D = 1.0;
    if (x[j] > 0.0) D *= std::pow(diffusivityLiquid(T, i, j), x[j]);
    if (x[i] > 0.0) D *= std::pow(diffusivityLiquid(T, j, i), x[i]);
    for (std::size_t k = 0; k < components_.size() && k < x.size(); ++k)
    {
        if (k == i || k == j || !(x[k] > 0.0)) continue;
        D *= std::pow(diffusivityLiquid(T, i, k) * diffusivityLiquid(T, j, k), 0.5 * x[k]);
    }
    return D;
}

//  The effective diffusivity of component i, by the case's rule and reduction.
//  Two components present: the binary value (every reduction returns it).
//  Three or more: Wilke, Taylor & Krishna (1993) Eq. 6.1.14,
//      D_i,eff = (1 - x_i) / sum_{j != i} x_j / D_ij,
//  written with the sum of the others' mole fractions for (1 - x_i), the same
//  number for a normalised x and exact when only two are present.
scalar ThermoPackage::diffusivityLiquidEffective(scalar T, const sVector& x, std::size_t i) const
{
    using namespace liquidTransport;
    const DiffusivityDeclaration& d = liquidDiffusionDecl_;
    std::vector<std::size_t> present;
    for (std::size_t k = 0; k < x.size() && k < components_.size(); ++k)
        if (x[k] > 0.0) present.push_back(k);
    if (i >= components_.size() || i >= x.size() || !(x[i] > 0.0))
        throw PropertyDomainError(PropertyDomainError::Kind::missingDatum,
            "liquid diffusivity: the effective diffusivity of a component asks for a component"
            " present in the liquid (" + setWords(components_, present) + " are).",
            "a component with a positive mole fraction");
    if (present.size() == 2) return diffusivityLiquidEffective(T, x);
    if (present.size() < 2) return diffusivityLiquidEffective(T, x);    // refuses, naming why
    if (!d.declared || d.returns != Returns::effective || d.rule != Rule::VignesKooijmanTaylor
        || d.reduction != Reduction::Wilke)
        return diffusivityLiquidEffective(T, x);    // refuses, naming why
    std::vector<scalar> row(x.size(), 0.0);
    for (const std::size_t j : present)
        if (j != i) row[j] = liquidPairDiffusivity(T, x, i, j);
    return wilkeEffective(x, row, i);
}


std::string ThermoPackage::liquidDiffusivityMethod() const
{
    const auto& d = liquidDiffusionDecl_;
    if (!d.declared) return "";
    std::string base = d.defaultModel;
    if (!d.entries.empty()) base += std::string(base.empty() ? "" : "+") + "entries";
    if (d.returns == liquidTransport::Returns::infiniteDilution) return "infiniteDilution[" + base + "]";
    return std::string("effective.") + liquidTransport::ruleName(d.rule)
         + (d.reduction == liquidTransport::Reduction::none ? std::string()
                : std::string(".") + liquidTransport::reductionName(d.reduction))
         + "[" + base + "]";
}

std::string ThermoPackage::liquidConductivityMethod() const
{
    //  review row DF-05: a block with no model word reads each record's law;
    //  the source then names that, never an empty string.
    if (!liquidConductivityMixing_) return "";
    return (liquidConductivity_ ? liquidConductivity_->modelName() : std::string("recordLaws"))
         + "/" + liquidConductivityMixing_->ruleName();
}

//  THE LAWS A NO-WORD VISCOSITY BLOCK TOOK, for the per-unit [liquid
//  properties] line (review row TG-07): each present constituent's law, its
//  type and, for a table, its file; the mixing rule.  `origin` and
//  `provenance` are the quality the line records: a table's declared source
//  where one prices a constituent, never "regressed".
std::string ThermoPackage::liquidViscosityLawsText(const sVector& x, std::string& origin,
                                                   std::string& provenance) const
{
    std::string out, tables;
    for (std::size_t i = 0; i < n() && i < x.size() && i < liquidViscosityLaws_.size(); ++i)
    {
        if (!(x[i] > 0.0)) continue;
        const LiquidLaw& L = liquidViscosityLaws_[i];
        std::string one = components_[i].name() + " law `" + (L.law.empty() ? std::string("(one)") : L.law)
                        + "` (" + L.type;
        if (L.type == "table")
            if (const auto* b = components_[i].recordLaws("liquidViscosity"))
                if (const auto* law = b->find(L.law))
                {
                    const std::string home = law->home.empty() ? "record " + components_[i].recordHome() : law->home;
                    one += ", " + home;
                    tables += (tables.empty() ? "" : "; ") + components_[i].name() + ": "
                            + components_[i].lawSource("liquidViscosity", L.law) + " (" + home + ")";
                }
        out += (out.empty() ? "" : "; ") + one + ")";
    }
    if (liquidViscosityMixing_) out += "; mixing " + liquidViscosityMixing_->ruleName();
    if (!tables.empty()) { origin = "literature"; provenance = "a table of measured points -- " + tables; }
    else                 { origin = "regressed";  provenance = "the component records' transport blocks"; }
    return out;
}

//  (placed at the end of the file so that no line an EduTool lesson cites by
//  `file:line` moved when it arrived, as for the aqueous-solvent home above)
//  ---- THE PRESSURE TERM OF THE GENERIC LIQUID (C390) -----------------------
//  See the header.  v_i(T, P) is the property kernel's pure-component liquid
//  volume (the resolver's one-constituent set: the case's pure-fluid
//  selection, a reference equation that names the fluid, the record's own
//  volume route), asked at a pressure above psat so that the enthalpy never
//  asks the kernel for a liquid on the vapour side (a flash trial).
ThermoPackage::LiquidPressureLeg
ThermoPackage::liquidPressureLeg(std::size_t i, scalar T, scalar P) const
{
    //  A component whose volume is a REFERENCE equation (or a case's pure-fluid
    //  selection) costs a saturation solve per new T: grid and interpolate.
    //  The three lazily filled maps are shared by the threads of a parallel
    //  Jacobian: every access is under legLock_ (C556).  A node's value depends
    //  on its key alone, so the answer does not depend on which thread filled it.
    std::string expensive;                           // the volume method; empty: cheap
    {
        std::lock_guard<std::recursive_mutex> lock(legLock_);
        const auto known = pressureLegExpensive_.find(i);
        if (known != pressureLegExpensive_.end() && known->second == "\x01never")
            return LiquidPressureLeg();              // no saturation line or no liquid volume, for good
        if (known == pressureLegExpensive_.end())
        {
            const LiquidPressureLeg first = liquidPressureLegExact(i, T, P);
            if (!first.priced) return first;                       // undecided: ask again
            const bool exp = first.source.find("referenceEquation") != std::string::npos
                          || first.source.find("pureFluid") != std::string::npos;
            pressureLegExpensive_[i] = exp ? first.source : std::string();
            return first;
        }
        expensive = known->second;
    }
    if (expensive.empty()) return liquidPressureLegExact(i, T, P);

    //  THE GRID AND ITS ACCURACY CONTRACT.  At fixed P the leg is two smooth
    //  functions of T joined at the bubble point T_b (psat_i(T_b) = P):
    //      below T_b   f(T; P) = h_liq(T, P)       - h_liq(T, P_ref)   (the liquid branch at P)
    //      above T_b   g(T)    = h_liq(T, psat(T)) - h_liq(T, P_ref)   (held at psat: no P in it)
    //  Each is tabulated every hGrid = 4 K and read by 4-point Lagrange
    //  interpolation on the nodes k-1 .. k+2 around T (error <= (3/128) h^4 max|d4/dT4|,
    //  i.e. 6 max|d4/dT4| at h = 4 K).  f is tabulated per (component, P); its
    //  nodes above T_b are the METASTABLE liquid at P (the branch the leg already
    //  uses at P_ref), so a stencil next to the bubble point never straddles the
    //  kink.  g is tabulated once per component, for every P.  A node that could
    //  not be priced on its branch sends the query to the exact leg.
    //  CONTRACT, for the two branches this grid added (g, and f read through
    //  metastable nodes), up to 0.77 Tc:  |grid - exact| <= 5e-4 J/mol in h and
    //  1e-6 J/(mol K) in s.  MEASURED 2026-11-30, water on IAPWS-95, every
    //  0.37 K from 275 K to 0.77 Tc (498 K) at 0.5, 1.01325, 10 and 20 bar:
    //  g 1.5e-4 J/mol and 2.7e-7 J/(mol K); f next to the bubble point 1.9e-5
    //  and 3.2e-8.  (f away from the bubble point is the grid as it was, its
    //  numbers unmoved: 2.6e-4 J/mol at 20 bar on the same scan.)  Above
    //  0.77 Tc the exact leg's own low-pressure tail stops being smooth in T
    //  and no interpolation of the held leg is offered.
    constexpr scalar hGrid = 4.0;                    // K
    scalar ps = 0.0;
    try { ps = Psat(i, T); }
    catch (const std::exception&) { return liquidPressureLegExact(i, T, P); }
    if (!(ps > 0.0) || !std::isfinite(ps)) return liquidPressureLegExact(i, T, P);
    const bool clamped = !(P > ps);                  // the same test the exact leg makes
    constexpr scalar saturationKey = -1.0;           // the column of g(T): no pressure is negative
    const long k = static_cast<long>(std::floor(T / hGrid));
    //  The ceiling of the two branches this grid added (g, and f's metastable
    //  nodes): 0.77 Tc, the range the contract was measured on.  Above it a
    //  held leg is the exact one, as it always was.
    const scalar Tc = components_[i].Tc();
    const scalar Tceiling = (Tc > 0.0) ? 0.77 * Tc : 0.0;
    if (clamped && !((k + 2) * hGrid <= Tceiling)) return liquidPressureLegExact(i, T, P);
    scalar hv[4], sv[4];
    bool onGrid = true;
    LiquidPressureLeg leg;
    {
        std::lock_guard<std::recursive_mutex> lock(legLock_);
        auto& col = pressureLegGrid_[{ i, clamped ? saturationKey : P }];
        if (col.size() > 4000) col.clear();
        for (int q = 0; q < 4 && onGrid; ++q)
        {
            const long n = k - 1 + q;
            auto it = col.find(n);
            if (it == col.end())
            {
                PressureLegNode node;
                const LiquidPressureLeg e = clamped ? liquidPressureLegAt(i, n * hGrid, 0.0, false)
                                                    : liquidPressureLegAt(i, n * hGrid, P, n * hGrid <= Tceiling);
                node.ok = e.priced && (e.clamped == clamped);
                node.h = e.h; node.s = e.s;
                it = col.emplace(n, node).first;
            }
            onGrid = it->second.ok;                  // false: window edge, or no liquid root there
            hv[q] = it->second.h; sv[q] = it->second.s;
        }
        const auto refIt = pressureRef_.find(i);
        if (refIt != pressureRef_.end()) { leg.Tref = refIt->second.first; leg.Pref = refIt->second.second; }
    }
    if (!onGrid) return liquidPressureLegExact(i, T, P);
    const scalar t = T / hGrid - static_cast<scalar>(k);
    const scalar w[4] = { -t * (t - 1.0) * (t - 2.0) / 6.0,
                          (t + 1.0) * (t - 1.0) * (t - 2.0) / 2.0,
                          -(t + 1.0) * t * (t - 2.0) / 2.0,
                          (t + 1.0) * t * (t - 1.0) / 6.0 };
    leg.priced = true;
    for (int q = 0; q < 4; ++q) { leg.h += w[q] * hv[q]; leg.s += w[q] * sv[q]; }
    leg.source = expensive;
    leg.corrStates = false;
    leg.clamped = clamped;
    return leg;
}

ThermoPackage::LiquidPressureLeg
ThermoPackage::liquidPressureLegExact(std::size_t i, scalar T, scalar P) const
{
    return liquidPressureLegAt(i, T, P, false);
}

//  `metastable`: below psat(T) do NOT hold the leg at psat(T) but follow the
//  equation's own liquid root down to P (a grid node of f(T; P) above the
//  bubble point).  Honoured only by a reference equation or a pure-fluid
//  selection that has that root; otherwise the leg is the held one, flagged
//  `clamped` as ever.
ThermoPackage::LiquidPressureLeg
ThermoPackage::liquidPressureLegAt(std::size_t i, scalar T, scalar P, bool metastable) const
{
    //  THE REFERENCE PRESSURE IS ONE PRESSURE (the architect's ruling, 2026-11-18, on
    //  the Maxwell identity dH = T dS at fixed P): the base liquid surface is a
    //  fixed-pressure function (dh/dT = cp_liq, anchored at the component's Kirchhoff
    //  datum), so it lives at P_ref,i = psat_i(T_ref,i), T_ref,i the datum temperature
    //  (298.15 K, or 0.9 Tc for a component whose critical point lies below it).  The
    //  leg integrates from P_ref,i to P with BOTH limits fixed, so (dh/dT)_P = T (ds/dT)_P
    //  exactly and G = H - T S is the integral of v dP.  The earlier lower limit psat(T)
    //  moved with T and added -v dpsat/dT to the isobaric heat capacity.  Below psat(T)
    //  the leg is held at P = psat(T) (the liquid does not exist further down).
    LiquidPressureLeg leg;
    if (i >= n()) return leg;
    auto never = [&]()
    {
        std::lock_guard<std::recursive_mutex> lock(legLock_);
        pressureLegExpensive_[i] = "\x01never";
    };
    if (isMixedHenrySolute(i)) { never(); return leg; }   // C729 S2: no pure-liquid leg
    const Component& c = components_[i];
    //  A NON-VOLATILE LIQUID ON AN ASSUMED ENTHALPY DATUM (2026-12-26) has no
    //  saturation line, and without this leg the pump's stream balance turned
    //  its useful work v dP into heat (0.221 K instead of the loss's 0.066 K on
    //  ionicLiquid01).  Its base surface is the liquid at P_ref = 0.1 MPa, the
    //  pressure its heat capacity and density laws were measured at; the leg is
    //  the integral of v (1 - alpha T) dP from there, never clamped (the liquid
    //  exists at any pressure).  Only a record that opts in reaches it, so no
    //  other component's leg changes.
    const bool noSatLiquid = !hasSaturationCurve(i) && c.hasAssumedEnthalpyDatum()
                          && !isHenrySolute(i) && !isMixedHenrySolute(i);
    if (!noSatLiquid && (!hasSaturationCurve(i) || isHenrySolute(i))) { never(); return leg; }
    if (c.Tc() > 0.0 && T >= c.Tc()) return leg;           // no saturation line at T
    scalar ps = 0.0;
    if (!noSatLiquid)
    {
        try { ps = Psat(i, T); }
        catch (const std::exception& ex) { leg.unpricedWhy = std::string("the saturation pressure could not be evaluated: ") + ex.what(); return leg; }
        if (!(ps > 0.0) || !std::isfinite(ps)) return leg;
    }

    std::pair<scalar, scalar> ref;
    if (noSatLiquid) ref = std::make_pair(scalar(298.15), scalar(1.0e5));
    else
    {
        std::lock_guard<std::recursive_mutex> lock(legLock_);
        auto refIt = pressureRef_.find(i);
        if (refIt == pressureRef_.end())
        {
            const scalar Tr = (c.Tc() > 0.0) ? std::min<scalar>(298.15, 0.9 * c.Tc()) : 298.15;
            scalar Pr = 0.0;
            try { Pr = Psat(i, Tr); } catch (const std::exception&) { Pr = 0.0; }
            if (!(Pr > 0.0) || !std::isfinite(Pr)) { pressureLegExpensive_[i] = "\x01never"; return leg; }
            refIt = pressureRef_.emplace(i, std::make_pair(Tr, Pr)).first;
        }
        ref = refIt->second;
    }
    const scalar Pref = ref.second;
    leg.Tref = ref.first; leg.Pref = Pref;
    bool clamped = !(P > ps);
    scalar Peff = clamped ? ps : P;
    leg.clamped = clamped;

    sVector e(n(), 0.0);
    e[i] = 1.0;
    //  Resolved and built ONCE per component and thread (liquidProperty::boundPureDensity):
    //  the same resolution and the same method as before, no longer rebuilt on every call.
    std::shared_ptr<const liquidProperty::BoundDensity> bound;
    try { bound = liquidProperty::boundPureDensity(*this, i); }
    catch (const std::exception& ex)
    {
        //  No liquid volume: no term, for good -- but SAID, never swallowed (a probe that had not
        //  registered the density methods landed here silently and hid 43 findings, C390).
        never();
        leg.unpricedWhy = std::string("no liquid volume could be resolved: ") + ex.what();
        return leg;
    }
    const liquidProperty::DensityResolution& res = bound->resolution;
    const auto& method = bound->method;
    const scalar M = c.MW() * 1.0e-3;                       // kg/mol

    //  A FLUID WITH A REFERENCE EQUATION (or a case's own pure-fluid selection): at
    //  fixed T the integral of v (1 - alpha T) dP between two pressures IS the
    //  equation's h(T, P2) - h(T, P1) on the LIQUID branch (metastable below psat),
    //  and the entropy's -INT (dv/dT) dP its s(T, P2) - s(T, P1).  Where the branch
    //  has no root at the reference pressure (near the critical point) the slope at
    //  the lowest root carries the tail.
    {
        const PureFluidModel* pm = nullptr;
        std::string srcName;
        if (const auto it = pureFluid_.find(i); it != pureFluid_.end())
        { pm = it->second.get(); srcName = "pureFluid." + pm->type(); }
        else if (res.method == "referenceEquation" && !res.record.empty())
        { pm = &liquidProperty::referenceFluidModel(res.record, c.MW()); srcName = "referenceEquation." + res.record; }
        //  The liquid root below psat(T), where a grid node asks for it and the
        //  model has one; with no such root the node is the held leg.
        if (pm && metastable && clamped)
        {
            bool root = false;
            try { root = std::isfinite(pm->h_molarLiquid(T, P)) && std::isfinite(pm->s_molarLiquid(T, P)); }
            catch (const std::exception&) { root = false; }
            if (root) { clamped = false; Peff = P; leg.clamped = false; }
        }
        if (pm)
        {
            try
            {
                //  The model's own saturation pressure (a Maxwell solve on a
                //  reference equation, the dearest call of this leg) serves only
                //  the tail: it is asked when a liquid root is missing, never
                //  before.  Where the root exists the answer is the same number,
                //  bit for bit, as when the tail was prepared on every call.
                //  Outside the model's saturation window it is asked at once, as
                //  it always was (it refuses there and the volume route answers).
                bool   haveTail = false;
                scalar pLow = 0.0, hSlope = 0.0, sSlope = 0.0;
                auto tail = [&]()
                {
                    if (haveTail) return;
                    const scalar psr = pm->p_sat(T);
                    pLow = std::max(ps, psr * (1.0 + 1.0e-9));
                    const scalar dPp = 1.0e3;
                    hSlope = (pm->h_molarLiquid(T, pLow + dPp) - pm->h_molarLiquid(T, pLow)) / dPp;
                    sSlope = (pm->s_molarLiquid(T, pLow + dPp) - pm->s_molarLiquid(T, pLow)) / dPp;
                    haveTail = true;
                };
                const std::pair<scalar, scalar> window = pm->saturationWindow();
                if (!(T >= window.first && T < window.second)) tail();
                auto H = [&](scalar x) -> scalar
                {
                    try { return pm->h_molarLiquid(T, x); }
                    catch (const std::exception&)
                    {
                        tail();
                        if (x >= pLow) throw;
                        return pm->h_molarLiquid(T, pLow) + hSlope * (x - pLow);
                    }
                };
                auto Sx = [&](scalar x) -> scalar
                {
                    try { return pm->s_molarLiquid(T, x); }
                    catch (const std::exception&)
                    {
                        tail();
                        if (x >= pLow) throw;
                        return pm->s_molarLiquid(T, pLow) + sSlope * (x - pLow);
                    }
                };
                const scalar h = H(Peff) - H(Pref);
                const scalar s = Sx(Peff) - Sx(Pref);
                if (std::isfinite(h) && std::isfinite(s))
                {
                    leg.priced = true; leg.h = h; leg.s = s; leg.source = srcName;
                    leg.corrStates = false;
                    leg.signChanged = false;
                    return leg;
                }
            }
            catch (const std::exception&) { /* fall through to the volume route */ }
        }
        //  The volume route below has no metastable branch: back to the held leg.
        if (!clamped && !(P > ps)) { clamped = true; Peff = ps; leg.clamped = true; }
    }

    bool pressureApplied = false;
    std::string source;
    auto vAt = [&](scalar Tq, scalar Pq) -> scalar
    {
        const liquidProperty::DensityAnswer a = method->evaluate(Tq, Pq, e);
        pressureApplied = a.pressureApplied;
        if (source.empty()) source = a.methodId;
        return M / a.rho;
    };
    constexpr scalar dT = 0.5;
    scalar alphaT = 0.0;
    auto gf = [&](scalar Pq, scalar& g, scalar& f)
    {
        //  A BACKWARD second-order difference: T, T - dT and T - 2 dT are liquid
        //  whenever Pq >= psat(T); T + dT would cross the line next to the bubble point.
        const scalar v  = vAt(T, Pq);
        const scalar v1 = vAt(T - dT, Pq);
        const scalar v2 = vAt(T - 2.0 * dT, Pq);
        f = (3.0 * v - 4.0 * v1 + v2) / (2.0 * dT);
        g = v - T * f;
        alphaT = T * f / v;
    };
    try
    {
        scalar g0 = 0.0, f0 = 0.0, h = 0.0, s = 0.0;
        const scalar Pl = ps * (1.0 + 1.0e-6);             // the lowest pressure the kernel is asked
        gf(std::max(Peff, Pl), g0, f0);                    // also tells whether P matters
        if (!pressureApplied)
        {
            h = g0 * (Peff - Pref);
            s = -f0 * (Peff - Pref);
        }
        else
        {
            //  2-point Gauss--Legendre on the liquid part of [P_ref, Peff]; below psat the
            //  integrand is held at its value there
            const scalar lo = std::min(Peff, Pref), hi = std::max(Peff, Pref);
            const scalar sgn = (Peff >= Pref) ? 1.0 : -1.0;
            const scalar liqLo = std::max(lo, Pl);
            static const scalar xg[2] = { -0.5773502691896257, 0.5773502691896257 };
            if (hi > liqLo)
            {
                const scalar half = 0.5 * (hi - liqLo), mid = 0.5 * (hi + liqLo);
                for (int q = 0; q < 2; ++q)
                {
                    scalar g = 0.0, f = 0.0;
                    gf(mid + half * xg[q], g, f);
                    h += sgn * half * g;
                    s -= sgn * half * f;
                }
            }
            if (lo < liqLo)                                // the tail below the liquid's lower limit
            {
                scalar g = 0.0, f = 0.0;
                gf(Pl, g, f);
                h += sgn * g * (liqLo - lo);
                s -= sgn * f * (liqLo - lo);
            }
        }
        leg.priced = true; leg.h = h; leg.s = s; leg.source = source;
        leg.corrStates = res.record.empty() && res.partRecords.empty()
                      && source.find("referenceEquation") == std::string::npos
                      && source.find("pureFluid") == std::string::npos;
        leg.signChanged = (alphaT > 1.0);
    }
    catch (const std::exception& ex)
    {
        LiquidPressureLeg failed;
        failed.unpricedWhy = std::string("the leg could not be priced: ") + ex.what();
        return failed;
    }
    return leg;
}

namespace {
//  The once-per-run lines: which volume (so which slope) each component's
//  term took, and a term that has changed sign on the corresponding-states
//  slope.
void announcePressureLeg(const std::string& comp,
                         const ThermoPackage::LiquidPressureLeg& l)
{
    if (!l.priced)
    {
        if (!l.unpricedWhy.empty())
        {
            static std::set<std::string> saidNot;
            if (saidNot.insert(comp).second)
                std::cerr << "[thermo] liquid pressure term (" << comp << "): NOT PRICED, so this component's"
                             " liquid enthalpy carries no pressure term -- " << l.unpricedWhy.substr(0, 300) << "\n";
        }
        return;
    }
    //  SAID ONCE PER RUN ON stderr, NOT FILED AS AN ADVISORY: the term is the model, not a
    //  caveat, and a run whose only note is this line would otherwise stop printing
    //  "ASSUMPTIONS AND CAVEATS: none raised".  A term that changed sign (below) IS a caveat
    //  and is filed.
    static std::set<std::string> said;
    if (said.insert(comp + "|" + l.source).second)
        std::cerr << "[thermo] liquid pressure term (" << comp << "): v (1 - alpha T) dP"
                     " from the reference pressure P_ref = psat(" << l.Tref << " K) = "
                  << l.Pref * 1.0e-3 << " kPa (the one pressure the base liquid enthalpy lives at) to P; volume and its temperature slope from "
                  << l.source
                  << (l.corrStates ? " (the corresponding-states slope: not checked"
                                     " against a reference equation for this fluid)"
                                   : " (a reference equation or a declared volume route)")
                  << "\n";
    if (l.signChanged
        && AdvisoryLog::instance().add("thermo", "warning",
            "liquid pressure term sign " + comp,
            "1 - alpha T < 0: the term has changed sign"))
        std::cerr << "[thermo] liquid pressure term (" << comp << "): alpha T > 1 on this"
                     " slope, so the compressed liquid's enthalpy FALLS with pressure here;"
                  << (l.corrStates ? " the slope is the corresponding-states one and nobody"
                                     " has checked it against this fluid" : "")
                  << "\n";
}
} // namespace

//  C661 A3: the contract is in the header.
ThermoPackage::SolutePressureLeg
ThermoPackage::aqueousSolutePressureLeg(scalar T, scalar P, const sVector& x) const
{
    SolutePressureLeg leg;
    const std::size_t N = std::min(n(), x.size());
    std::size_t iw = findAqueousSolvent();               // the declared solvent (default water)
    if (iw >= N || !(x[iw] > 0.0)) return leg;

    const std::size_t iSalt = hasElectrolyte() ? electrolyte().soluteIndex() : n();
    std::vector<std::size_t> sol;
    for (std::size_t i = 0; i < N; ++i)
    {
        if (i == iw || !(x[i] > 0.0)) continue;
        if (i != iSalt && !onIonDerivedLeg(i) && !onAqueousSpeciesLeg(i)) continue;
        if (liquidPressureLeg(i, T, P).priced) continue;      // it has its own v (1 - alpha T) dP
        sol.push_back(i);
    }
    if (sol.empty()) return leg;

    //  One answer per state: H and S ask in turn, and a temperature solve
    //  asks each state twice.
    struct Memo { const ThermoPackage* pkg = nullptr; scalar T = 0.0, P = 0.0; sVector x; SolutePressureLeg leg; };
    thread_local Memo memo;
    if (memo.pkg == this && memo.T == T && memo.P == P && memo.x == x) return memo.leg;
    auto keep = [&](const SolutePressureLeg& l)
    { memo.pkg = this; memo.T = T; memo.P = P; memo.x = x; memo.leg = l; return l; };

    for (std::size_t i : sol)
        leg.solutes += (leg.solutes.empty() ? "" : " ") + components_[i].name();

    const LiquidPressureLeg lw = liquidPressureLeg(iw, T, P);
    if (!lw.priced)
    {
        leg.unpricedWhy = "the water's own pressure term is not priced, so there is no"
                          " reference pressure to integrate from";
        return keep(leg);
    }
    leg.Pref = lw.Pref;
    scalar Peff = P;
    if (lw.clamped) Peff = Psat(iw, T);          // held where the water's leg is held
    //  The volume is read at the mid pressure, held just above psat_w(T) where
    //  that lies higher (a hot brine: the door refuses pure water as a liquid
    //  below its own saturation line; the water's leg holds its integrand at
    //  the liquid's lower limit in the same way).
    scalar Pmid = 0.5 * (Peff + leg.Pref);
    {
        scalar ps = 0.0;
        try { ps = Psat(iw, T); } catch (const std::exception&) { ps = 0.0; }
        if (std::isfinite(ps) && Pmid < 1.01 * ps) Pmid = 1.01 * ps;
    }

    scalar zAll = 0.0, zSolv = 0.0, mAll = 0.0, mSolv = 0.0;
    sVector xa(n(), 0.0), x0(n(), 0.0);
    for (std::size_t i = 0; i < N; ++i)
    {
        if (!(x[i] > 0.0)) continue;
        const bool isSol = std::find(sol.begin(), sol.end(), i) != sol.end();
        xa[i] = x[i]; zAll += x[i]; mAll += x[i] * components_[i].MW() * 1.0e-3;
        if (!isSol) { x0[i] = x[i]; zSolv += x[i]; mSolv += x[i] * components_[i].MW() * 1.0e-3; }
    }
    for (auto& v : xa) v /= zAll;
    for (auto& v : x0) v /= zSolv;

    bool allWithoutVolume = true;
    auto Vapp = [&](scalar Tq)
    {
        liquidProperty::Request q;
        q.thermo = this; q.T = Tq; q.P = Pmid; q.record = false;
        q.x = xa;
        const liquidProperty::Result all = liquidProperty::density(q);
        if (leg.source.empty())
        {
            leg.source = all.methodId;
            for (std::size_t i : sol)
            {
                bool without = false;
                for (const auto& lf : all.leaves)
                    if (lf.component == components_[i].name() && lf.methodId == "massWithoutVolume")
                        without = true;
                if (!without) allWithoutVolume = false;
            }
        }
        if (allWithoutVolume) return scalar(0.0);
        q.x = x0;
        const liquidProperty::Result solv = liquidProperty::density(q);
        return mAll / all.value - mSolv / solv.value;       // m3 per mole of x
    };
    try
    {
        const scalar V = Vapp(T);
        if (allWithoutVolume) return keep(leg);             // V_app = 0 by the case's declaration
        const scalar d = 0.5;
        bool up = true, down = true;
        scalar Vp = V, Vm = V;
        try { Vp = Vapp(T + d); } catch (const std::exception&) { up = false; }
        try { Vm = Vapp(T - d); } catch (const std::exception&) { down = false; }
        if (!up && !down)
            throw std::runtime_error("the apparent volume has no temperature slope: the door"
                                     " answers at T and at neither T + 0.5 K nor T - 0.5 K");
        const scalar dVdT = (Vp - Vm) / ((up ? d : 0.0) + (down ? d : 0.0));
        if (!std::isfinite(V) || !std::isfinite(dVdT))
            throw std::runtime_error("the apparent volume is not finite");
        leg.Vapp = V; leg.dVappdT = dVdT;
        leg.h = (V - T * dVdT) * (Peff - leg.Pref);
        leg.s = -dVdT * (Peff - leg.Pref);
        leg.priced = true;
    }
    catch (const std::exception& ex)
    {
        leg.priced = false; leg.h = 0.0; leg.s = 0.0;
        leg.unpricedWhy = std::string("the density door gave no apparent volume: ") + ex.what();
    }
    return keep(leg);
}

namespace {
void announceSolutePressureLeg(const ThermoPackage::SolutePressureLeg& l)
{
    if (l.solutes.empty()) return;
    static std::mutex m;
    static std::set<std::string> said;
    std::lock_guard<std::mutex> lock(m);
    if (!l.priced)
    {
        if (!l.unpricedWhy.empty() && said.insert("not|" + l.solutes).second)
            std::cerr << "[thermo] liquid pressure term (aqueous solutes " << l.solutes
                      << "): NOT PRICED, so the liquid enthalpy carries the water's v dP only"
                         " and a pump's work on the solutes' volume appears as heat -- "
                      << l.unpricedWhy.substr(0, 300) << "\n";
        return;
    }
    if (said.insert(l.solutes + "|" + l.source).second)
        std::cerr << "[thermo] liquid pressure term (aqueous solutes " << l.solutes
                  << "): V_app (1 - alpha_app T) dP from the water's reference pressure "
                  << l.Pref * 1.0e-3 << " kPa to P, added to the water's own term; V_app ="
                     " v(solution) - v(solvent alone) and its temperature slope from the"
                     " liquid-density door (" << l.source << ")\n";
}
} // namespace

scalar ThermoPackage::liquidPressureEnthalpy(scalar T, scalar P, const sVector& x) const
{
    scalar h = 0.0;
    for (std::size_t i = 0; i < n() && i < x.size(); ++i)
    {
        if (x[i] <= 0.0) continue;
        const LiquidPressureLeg l = liquidPressureLeg(i, T, P);
        announcePressureLeg(components_[i].name(), l);
        h += x[i] * l.h;
        if (isHenrySolute(i))
        {
            scalar hp, sp;
            henryPressureLeg(i, T, P, hp, sp);
            h += x[i] * hp;
        }
    }
    const SolutePressureLeg sl = aqueousSolutePressureLeg(T, P, x);
    announceSolutePressureLeg(sl);
    if (sl.priced) h += sl.h;
    return h;
}

scalar ThermoPackage::liquidPressureEntropy(scalar T, scalar P, const sVector& x) const
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < n() && i < x.size(); ++i)
    {
        if (x[i] <= 0.0) continue;
        s += x[i] * liquidPressureLeg(i, T, P).s;
        if (isHenrySolute(i))
        {
            scalar hp, sp;
            henryPressureLeg(i, T, P, hp, sp);
            s += x[i] * sp;
        }
    }
    const SolutePressureLeg sl = aqueousSolutePressureLeg(T, P, x);     // C661 A3
    if (sl.priced) s += sl.s;
    return s;
}

} // namespace Choupo
