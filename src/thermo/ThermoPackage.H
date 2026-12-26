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
    Choupo::ThermoPackage

Description
    The COMPUTE step of the property architecture: components + the phase
    models that turn a state (T, P, composition) into K-values, fugacities,
    enthalpies, densities and transport properties.

        a case DECLARES its system INLINE   (constant/thermoPhysPropDict,
                │                            recordType thermophysicalPropertySystem)
                ▼
        ThermoPackageBuilder  ASSEMBLES     (loads + verifies + announces,
                │                            NEVER estimates)
                ▼
        ThermoPackage         COMPUTES      <- this class
                ▼
        unit ops              flash · reactor · column · crystalliser · membrane

    A ThermoPackage is ASSEMBLED, never self-read from a dictionary: the
    builder calls assembleTwoPhase / assembleNamedPhases /
    adoptElectrolytePackage with model-config dicts it prepared from the
    authored v2 blocks.  (The former `readFromDict` reader of the retired v1
    grammar is gone; the v1 grammar itself is refused at the dispatch.)

    ONE GIBBS SURFACE PER PHASE.  `phases_` holds the real structure -- each
    Phase answers fEffective(T,P,x), so the generalised K between phases α
    and β is K_i = fEff_α / fEff_β.  A vapour phase carries φ, a liquid
    phase carries γ (or the same EoS in a phiPhi world), and a named second
    liquid phase carries its own γ surface (gammaGamma / LLE).  The
    activity_ / eos_ pointers are CONVENIENCE handles on the first liquid
    and first vapour, kept for the classic two-phase VLE call sites.

    The five formulations the builder assembles into this class:
    gammaPhi · gammaGamma · phiPhi · diluteSolution · electrolyteGammaPhi.
    Authority: docs/architecture/property-architecture.md (level 2).
\*---------------------------------------------------------------------------*/

#pragma once

#include "Component.H"
#include "core/Identifiers.H"
#include "PackageAudit.H"
#include "core/Dictionary.H"
#include "core/Types.H"
#include "solver/Convergence.H"
#include "thermo/VapourAssociation.H"
#include "thermo/transport/LiquidTransportDeclarations.H"   // C398 slice (d)
#include <atomic>       // the package serial (C378 pilot)
#include <map>
#include <memory>
#include <mutex>
#include "core/CacheGuard.H"
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

#include "thermo/electrolyte/SolventIdentity.H"   // C1015
#include "thermo/AqueousCaloric.H"   // C661 A1: S_liquid_formation's aqueous door
#include "thermo/DedicatedFormulation.H"   // C776 S2

namespace Choupo {

// The model families this interface holds by POINTER are forward-declared
// (build hygiene 4/6): 136 translation units include ThermoPackage.H, and
// none of them needs the concrete model headers to talk to the package.
// The .cpp defines the destructor, moves and every body that dereferences
// one of these, where the types are complete.
class ActivityModel;
class Database;
class DiffusivityModel;
class ElectrolyteModel;
class EquationOfState;
class LiquidConductivityModel; class LiquidConductivityMixingRule;
class LiquidDiffusivityModel;
class LiquidViscosityModel; class LiquidViscosityMixingRule;
class Phase;
class PureFluidModel;
class PurePhase; struct PhaseId;
class SurfaceTensionModel; class SurfaceTensionMixingRule; struct LiquidMixingContext;
class ThermalConductivityModel;
class TransportModel;
namespace electrolyte {
class  ReactiveVLE;
class  SpeciationSolver;
struct ReactiveVLEResult;
struct VolatileEquilibrium;
struct ReactiveVLEConfig;
struct SpeciationInput;
struct SpeciationResult;
struct DoseToPHResult;
struct GasEntry;
}

// Which bulk phase a density() request refers to.  The caller knows the phase
// from the stream's vapour fraction -- density() does NOT guess it.
enum class DensityPhase { Liquid, Vapour };

class ThermoPackage
{
public:
    ThermoPackage();       // out-of-line (= default in the .cpp): the inline
                           //   form would need the members' dtors complete
    // Custom MOVE: a LiquidPhase borrows `&components_` for its reference
    // fugacity, so a default member-wise move would leave the moved-in phases
    // pointing at the SOURCE's emptied vector -> a dangling read in fEffective
    // (seen when a molecular package built by value in ThermoPackageBuilder is
    // returned).  Move every member, then re-point the phases at THIS vector.
    // Copy stays deleted (phases_ holds unique_ptr).  KEEP THE MEMBER LIST BELOW
    // IN SYNC with the data members if any are added.
    ThermoPackage(ThermoPackage&& o) noexcept;
    ThermoPackage& operator=(ThermoPackage&& o) noexcept;
    ~ThermoPackage();      // out-of-line: unique_ptr members of fwd-declared types

    // ThermoPackageBuilder seam: adopt an already-assembled electrolyte
    // package (components + activity + EoS) without re-reading any data
    // file.  Used only by ThermoPackageBuilder.
    void adoptElectrolytePackage(std::vector<Component> comps,
                                 std::unique_ptr<ActivityModel> act,
                                 std::unique_ptr<EquationOfState> eos);

    // Two-phase (liquid, vapour) assembly.  Consumes MODEL CONFIG dicts
    // (the factory-input form -- activity model + pairs, EoS model + kij --
    // prepared by ThermoPackageBuilder::buildV2 from the authored
    // sub-blocks): loads/canonicalises the components, injects the
    // component-intrinsic UNIFAC groups / UNIQUAC r,q, builds the two
    // phases, runs the phiPhi coherence check + world announcement and the
    // audits.  `world` is "gammaPhi" or "phiPhi"; for phiPhi pass the
    // ideal-activity placeholder as activityDict.
    void assembleTwoPhase(const std::vector<std::string>& names,
                          const DictPtr& activityDict,
                          const DictPtr& eosDict,
                          const std::string& world,
                          const Database& db,
                          const DictPtr& transportDict = nullptr,
                          const DictPtr& pureFluidsDict = nullptr);

    // NAMED-phase assembly (gammaGamma LLE/VLLE): each config dict is one
    // phase ({name; type; activity{...}} or {name; type vapor; eos{...}}),
    // prepared by buildV2.  Every phase is built; the convenience
    // activity_/eos_ pointers come from the first liquid/vapour; audits run.
    void assembleNamedPhases(const std::vector<std::string>& names,
                             const std::vector<DictPtr>& phaseConfigs,
                             const Database& db,
                             const DictPtr& transportDict = nullptr);

    // The dissolution wiring (Henry solvent + solutes): validates every
    // declared
    // solute's pair file (fail-closed, never a silent Raoult fallback) and
    // prints the LOUD per-pair Henry announcement.  Call AFTER the
    // components are loaded (an assemble* call).
    void applySolution(const std::string& solvent,
                       const std::vector<std::string>& solutes);

    std::size_t n() const { return components_.size(); }
    const Component& comp(std::size_t i) const { return components_.at(i); }

    //  The ONE door for a component's pure-phase properties (named-phases
    //  slice S1a).  Lazy: h(), s(), g(), cp(), v() each compute only what is
    //  asked.  See thermo/phase/PurePhase.H (include it to use the handle).
    PurePhase purePhase(const PhaseId& id) const;
    PurePhase purePhase(std::size_t i, const std::string& phase) const;
    std::size_t indexOf(const std::string& name) const;

    // ----- Single-phase access (legacy VLE convenience) -------------------
    // K_i = γ_i Psat_i / (φ_i P), computed via the first liquid and first
    // vapor phases registered (typical VLE setup).
    scalar K(std::size_t i, scalar T_K, scalar P_Pa,
             const sVector& x, const sVector& y) const;

    sVector Kvec(scalar T_K, scalar P_Pa,
                 const sVector& x, const sVector& y) const;

    //  THE LIQUID SIDE OF K DOES NOT DEPEND ON THE VAPOUR.  In the gamma-phi
    //  world gamma(T, x) is a function of the liquid alone, so a caller that
    //  iterates the incipient vapour at a FIXED (T, x) -- incipientPhase::
    //  vapour, which re-asks K at a new y per pass -- computes gamma once and
    //  hands it to KvecAtGamma.  KvecAtGamma(T,P,x,y,gamma(T,x)) IS Kvec
    //  (same arithmetic, bit for bit); only valid when
    //  liquidGammaIndependentOfVapour() (a package with a vapour phase that is
    //  not the phi-phi world, where the liquid's phi carries the vapour's y).
    bool    liquidGammaIndependentOfVapour() const;
    sVector gammaForK(scalar T_K, const sVector& x) const;
    sVector KvecAtGamma(scalar T_K, scalar P_Pa, const sVector& x,
                        const sVector& y, const sVector& gamma) const;
    //  `z`, when given, is the composition: a gasData species absent from it takes the cap K
    //  (a zero flow never refuses a plant); present, it is refused by name.
    sVector Kvec_Raoult(scalar T_K, scalar P_Pa, const sVector* z = nullptr) const;

    //  ---- A GAS-ONLY SPECIES (DEV.md 4c C458) ---------------------------
    //
    //  A species with `role radical;` (Component::isGasOnly, the one home of
    //  the fact) exists only in the gas phase.  In a phase split it is a
    //  NON-CONDENSABLE: its K is this cap at every K-value site, the same
    //  cap the stage-K path already gives a component absent from the liquid
    //  but present in the vapour (one number, two readers), so Rachford-Rice
    //  keeps it in the vapour and a feed carrying it cannot be a subcooled
    //  liquid.  A `role nonvolatile;` salt or sugar keeps K = 0.
    static constexpr scalar kNoLiquidK = 1.0e12;
    //  THE TRACE LEVEL (C458 slice 2, point 6).  A gas-only species at or
    //  below this mole fraction in a state with no vapour does not make the
    //  state refuse: it is a trace, announced once.  1e-6 (one ppm) because a
    //  step that drops it from a saturated liquid and renormalises moves the
    //  other mole fractions by at most 1e-6 relative -- below the convergence
    //  tolerances the saturation solvers run at (1e-6 and tighter on T) --
    //  while the old edge (1/kNoLiquidK = 1e-12, the cap's own residue in a
    //  condensate) refused a 1e-10 radical trace a mechanism leaves
    //  (found by review of e537d5766).  Above it the refusal stands.
    static constexpr scalar kGasOnlyTrace = 1.0e-6;
    //  A species with NO liquid model (Component::hasNoLiquidModel) that is ABSENT from
    //  the state (x_i and y_i both <= 0) is a non-condensable at no cost: it takes the cap K
    //  instead of refusing.  Present, the K site reaches Psat and refuses by name.
    bool absentNoLiquidModel(std::size_t i, const sVector& x, const sVector& y) const
    {
        return components_[i].hasNoLiquidModel() && !pureFluid_.count(i)
            && !(i < x.size() && x[i] > 0.0) && !(i < y.size() && y[i] > 0.0);
    }
    //  A state with NO vapour phase to hold a gas-only species -- a
    //  saturated liquid, a liquid-liquid or liquid-solid split, a package
    //  that declares no vapour phase -- is refused HERE, naming the species,
    //  the state and the remedy.  `z` is the state's overall composition; a
    //  gas-only species at or below kGasOnlyTrace (1e-6) is a trace, announced
    //  once and not refused (the cap's own residue in a condensate, 1e-12, is far below).  `state` says which state, in the
    //  caller's words.  Returns normally when no gas-only species is present.
    //  The liquid of a saturation search (bubble point/pressure): refuses
    //  above kGasOnlyTrace and returns `x` with any gas-only trace dropped and
    //  renormalised (announced once), so the cap K = 1e12 never enters the
    //  bubble sum.  Byte-identical to `x` when no gas-only species is there.
    sVector saturatedLiquidBasis(const sVector& x, const std::string& state) const;
    void refuseGasOnlyWithoutVapour(const sVector& z,
                                    const std::string& state) const;

    //  ---- STAGE EQUILIBRIUM: the K-values an EQUILIBRIUM STAGE sees -----
    //
    //  `Kvec` is the MOLECULAR K-value surface and has no reactive branch,
    //  so a tray in a speciating world has no equilibrium to ask for.  A
    //  sour-water stripper is the case that needs one: strip CO2 and the
    //  liquid pH rises, the rising pH converts NH4+ back to free NH3, and
    //  the NH3 then strips -- the separation and the speciation are the
    //  same problem, which no molecular K can express.
    //
    //  This is the ONE entry a staged unit calls.  Under a molecular
    //  package it IS `Kvec` (bit-identical, so every existing column is
    //  untouched).  Under a reactive package it runs the reactive flash at
    //  the stage's own (T, P, z) and reads back the EFFECTIVE APPARENT
    //  K_i = y_i / x_i.
    //
    //  What that is, and is not.  The apparent components remain the
    //  state, as the two-bases doctrine requires -- the chemistry is
    //  internal to the stage exactly as it is internal to a flash, and the
    //  Jacobian above sees apparent components only.  It is NOT a rigorous
    //  species-basis MESH: the chemistry is re-solved inside each residual
    //  evaluation (the nested posture the two-liquid flash already uses),
    //  and it costs one reactive flash per stage per iteration.  A case
    //  that runs it must SAY so; scope:
    //  docs/design/sour-water-stripper-scope.md.
    //
    //  `zStage` is the stage's overall apparent composition (the feed to
    //  its own equilibrium).  A component absent from both phases returns
    //  K = 0 rather than a division by zero -- an absent species has no
    //  partition coefficient, and inventing one would put a number where
    //  the model has none.
    sVector stageK(scalar T_K, scalar P_Pa, const sVector& zStage,
                   const sVector& x, const sVector& y) const;   // .cpp

    //  ---- VAPOUR ASSOCIATION: a property of the VAPOUR MODEL -------------
    //  (DEV.md 4c C201 item 1, piece 2; docs/design/one-record-two-vapours-
    //  acetic-acid.md.)  When a component carries a curated vapour
    //  dimerisation (chemistry/ `vapourDimerisation`, read by the ONE parser
    //  thermo/VapourAssociation.H) and the package's vapour is an IDEAL GAS,
    //  that vapour is the equilibrium monomer + dimer mixture: the K-values
    //  divide by the association's fugacity coefficients
    //  (`vapourAssociationLnPhi`), the liquid side of the associating
    //  component is referenced to the MONOMER's saturation pressure
    //  (`PsatLiquidReference`, solved from the same K and the record's
    //  apparent Psat, so the pure limit p_m + p_d = Psat is exact), and
    //  H_real / S_real carry the association heat and entropy.  Every unit
    //  that asks this package for a K or a vapour enthalpy therefore sees one
    //  vapour.  An equation-of-state vapour keeps its EoS and ANNOUNCES once
    //  per run that the association is not priced.  A package with no such
    //  component is byte-identical.
    bool   vapourAssociationPriced() const;                    // .cpp
    //  false: a package of condensed phases only, where `eos()` has nothing to return.
    bool   hasVapourModel() const { return static_cast<bool>(eos_); }
    std::size_t associatingComponent() const;                  // n() when none
    scalar PsatLiquidReference(std::size_t i, scalar T_K) const;

    //  THE gamma-phi REFERENCE FUGACITY OF A PURE LIQUID, ONE HOME (C235):
    //      liquidReferenceFugacity = PsatLiquidReference * refFactor
    //  refFactor(i, T, P) = phi_sat * Poynting (thermo/phase/SaturatedVapour.H),
    //  phi_sat the pure-vapour fugacity coefficient of this package's own EoS
    //  at (T, Psat_i) -- 1 exactly (the code is not entered) for an ideal
    //  vapour, a component at or above its Tc, a phi-phi package, an electrolyte
    //  package, a component on a declared pure-fluid method, one with no
    //  vapour pressure or a nonvolatile.  Every K route that reads a Psat
    //  as a liquid reference (K, KvecAtGamma) calls this and nothing else;
    //  LiquidPhase/SolidPhase reach the same function through the borrowed
    //  EoS `bindVapourReference` hands them.
    scalar refFactor(std::size_t i, scalar T_K, scalar P_Pa) const;
    //  Psat * refFactor, WITHOUT the association monomer reference: the
    //  pure-liquid reference fugacity the Gibbs methods (DirectMin,
    //  GibbsMethod, ElementPotential, ReactiveFlash) and a records-derived
    //  K_a read where they assumed plain Psat.  Psat exactly for an ideal
    //  vapour.
    scalar pureLiquidReference(std::size_t i, scalar T_K, scalar P_Pa) const;
    scalar liquidReferenceFugacity(std::size_t i, scalar T_K, scalar P_Pa) const;
    bool   phiSatActive() const;
    void   bindVapourReference();      // hand the condensed phases the EoS (or null)
    sVector vapourAssociationLnPhi(scalar T_K, scalar P_Pa,
                                   const sVector& y) const;    // zeros when not priced
    vapourAssociation::AssociationResidual
           vapourAssociationResidual(scalar T_K, scalar P_Pa,
                                     const sVector& y) const;  // per mol of sum(y)
    //  True when the vapour's fugacity coefficients depend on the VAPOUR's own
    //  composition (a non-ideal EoS, or a priced association): a caller that
    //  asks for K at y = x must then iterate the incipient vapour.
    bool   vapourFugacityDependsOnComposition() const;
    //  The association's own departure, for the amounts y (sum(y) need not
    //  be one): H_real = H_ig + EoS residual + this, and the same for S.
    //  Exactly 0 when nothing associates or the vapour is not an ideal gas.
    //  Public so a reader that prints the residual split (propertyPoint)
    //  prints the vapour the package prices, not a second sum of its own.
    scalar associationResidualTotal(scalar T_K, scalar P_Pa, const sVector& y,
                                    bool enthalpy) const;

    // ----- Phase access (multi-phase generalisation) ---------------------
    std::size_t       nPhases()                       const { return phases_.size(); }
    const Phase&      phase(std::size_t k)            const;   // .cpp (fwd-decl Phase)
    std::size_t       phaseIndexByName(const std::string& name) const;
    std::vector<std::size_t> phasesOfType(const std::string& typeName) const;

    // Generalised K-value between phases α and β  (K_i = x_i^β / x_i^α):
    //     K_i = fEff_α(x_α)_i / fEff_β(x_β)_i
    sVector Kvec_phases(std::size_t alpha, std::size_t beta,
                        scalar T_K, scalar P_Pa,
                        const sVector& x_alpha,
                        const sVector& x_beta) const;

    // ---- Mixture enthalpy [J/mol of feed] -------------------------------
    scalar Hliquid (scalar T_K, const sVector& x, scalar Tref_K = 298.15) const;
    scalar Hvapour (scalar T_K, const sVector& y, scalar Tref_K = 298.15) const;
    scalar Hmixture(scalar T_K, scalar V_over_F,
                    const sVector& x, const sVector& y,
                    scalar Tref_K = 298.15) const;

    // ---- Ideal-gas mixture H and S (NIST/JANAF reference state) ---------
    //
    //   H_ig(T, y)     = Σ yᵢ · h_pure_ig_i(T)
    //                    = Σ yᵢ [ Hf°_i,298 + ∫_298^T Cp_ig_i(T') dT' ]
    //                                                              [J/mol]
    //
    //   S_ig(T, P, y)  = Σ yᵢ · s_pure_ig_i(T)              (pure-state)
    //                  −  R · Σ yᵢ · ln(yᵢ)                 (mixing)
    //                  −  R · ln(P / P_ref)                 (pressure)
    //                                                              [J/(mol·K)]
    //
    //   with P_ref = 1 bar = 1e5 Pa (convention of the S°_298 values in
    //   the.dat standardThermochemistry blocks --- JANAF / NIST reference state).
    //   Requires every component in the mixture to carry a `standardThermochemistry`
    //   block; otherwise the underlying h_pure_ig / s_pure_ig throw with
    //   a clear error.
    //
    //   The PAIR is reference-consistent --- δh = T δs along reversible
    //   paths --- so it is the right primitive for compressor / turbine
    //   work, where the isentropic step asks `S_ig(T_out_isen, P_out, y)
    //   = S_ig(T_in, P_in, y)`.
    scalar H_ig(scalar T_K, const sVector& y) const;
    scalar S_ig(scalar T_K, scalar P_Pa, const sVector& y) const;

    // Ideal-gas mixture Cp [J/(mol·K)] --- Σ yᵢ Cp_ig_i(T).  Cheap helper
    // for diagnostic output (γ = Cp/(Cp−R) etc.).
    scalar Cp_ig(scalar T_K, const sVector& y) const;

    // Real-gas mixture H and S, combining the ideal-gas reference with
    // the departure functions of the EoS:
    //
    //     H_real(T, P, y) = H_ig(T, y)        + eos.H_residual(T, P, y)
    //     S_real(T, P, y) = S_ig(T, P, y)     + eos.S_residual(T, P, y)
    //
    // For idealGas these coincide with the _ig methods (residuals = 0);
    // for SRK / PR they pick up the cubic-EoS departures.  These are the
    // primitives the compressor / turbine unit ops consume.
    scalar H_real(scalar T_K, scalar P_Pa, const sVector& y) const;
    scalar S_real(scalar T_K, scalar P_Pa, const sVector& y) const;

    // The same, for a caller that HOLDS the phase of the state it prices (a
    // pump's suction is liquid, a compressor's or a turbine's inlet vapour --
    // their declared acceptance; DEV.md 4c C378 pilot, defect 3).  On a
    // PURE-FLUID route below the critical temperature the state is the one
    // `pureFluidPhaseState` decides (pureFluid/PureFluidModel.H): on the
    // saturation line, inside its band or on the other side of it, the
    // SATURATED branch of the phase asked, never the other root; elsewhere
    // (T, P) as asked.  On any other route the phase argument is IGNORED and
    // the value is the three-argument one, bit for bit (the EoS root the
    // generic route takes is unchanged).  Without a phase: the formulation's
    // own router, unchanged.  (`DensityPhase` is the package's one phase word.)
    scalar H_real(scalar T_K, scalar P_Pa, const sVector& y, DensityPhase ph) const;
    scalar S_real(scalar T_K, scalar P_Pa, const sVector& y, DensityPhase ph) const;

    // ---- ABSOLUTE (elements-reference) enthalpy for energy balances ------
    //
    // The Hliquid / Hvapour pair above uses the SENSIBLE+latent datum
    // (h_liq_i(Tref) = 0 PER component), which is fine for non-reacting
    // units --- the per-component zero cancels in h_out - h_in.  But it
    // does NOT carry the heat of formation, so an energy balance ACROSS
    // a reactor misses the heat of reaction entirely.
    //
    // These methods use the ELEMENTS reference (Hf at 298.15 K, the same
    // datum as H_ig), so the reaction enthalpy emerges automatically as
    // the difference of formation enthalpies.  This is the datum an
    // energy balance must use to close through a reactor.
    //
    //   H_liquid_formation(T, x) = Σ xᵢ [ h_pure_ig_i(T) − Δhvap_i(T) ]
    //   H_stream_formation(T,P,vf,z) = (1−vf)·H_liquid_formation
    //                                + vf·H_real          [J/mol]
    //
    // Both require every component present to carry `standardThermochemistry`
    // (for h_pure_ig) and Watson data (for Δhvap); they throw otherwise,
    // and the energy-balance report falls back to the sensible datum
    // with a flagged note.
    scalar H_liquid_formation(scalar T_K, const sVector& x) const;

    // ---- THE PRESSURE TERM OF THE GENERIC LIQUID (DEV.md 4c C390) ---------
    //
    // The formation-datum liquid above is a function of T alone, so a pump's
    // useful work v dP appeared in no stream.  H_stream_formation and
    // S_stream_formation add, to the liquid leg of a package that does not
    // price its liquid on the equation of state, the isothermal departure of
    // each component from its own saturated liquid at T:
    //
    //   dh_i(T, P) = INT_{P_ref,i}^{P} [ v_i - T (dv_i/dT) ] dP'
    //   ds_i(T, P) = - INT_{P_ref,i}^{P} (dv_i/dT) dP'
    //   with P_ref,i = psat_i(T_ref,i), ONE pressure per component: T_ref,i the
    //   Kirchhoff datum temperature (298.15 K, or 0.9 Tc under a lower critical
    //   point).  The base surface is a fixed-pressure function, so with both limits
    //   fixed (dh/dT)_P = T (ds/dT)_P exactly (the architect's ruling, 2026-11-18; a
    //   lower limit psat(T) moved with T and added -v dpsat/dT to the isobaric Cp).
    //   Below psat(T) the leg is held at psat(T).
    //
    // v_i is the pure-component liquid volume the property kernel returns,
    // dv_i/dT its own temperature derivative (a central difference of 0.5 K),
    // psat_i the same Psat(i, T) the K-value uses; the integral is 3-point
    // Gauss where the volume carries pressure and closed form where it does
    // not.  A component with no saturation line at T (above Tc, a Henry
    // solute, a salt) or no liquid volume gets none.  Not in
    // speciesPhaseEnthalpy: no heat of reaction moves.  The Poynting factor is
    // NOT touched.  The run says, per component, which volume and so which
    // slope the term used, and a term that changed sign gets its own line.
    struct LiquidPressureLeg
    {
        bool        priced = false;     // false: no term for this component
        scalar      h = 0.0;            // J/mol
        scalar      s = 0.0;            // J/mol/K
        std::string source;             // the volume method that gave v and its slope
        bool        corrStates = false; // the slope is the corresponding-states (Rackett) one
        bool        signChanged = false;// 1 - alpha T < 0 on that slope
        std::string unpricedWhy;        // set when the leg COULD NOT be priced: said once per run, never swallowed
        scalar      Tref = 0.0;         // K, the component's reference temperature
        scalar      Pref = 0.0;         // Pa, psat(Tref): the ONE pressure the base surface lives at
        bool        clamped = false;    // P was at or below psat(T): the leg is held at psat(T)
    };
    LiquidPressureLeg liquidPressureLeg(std::size_t i, scalar T_K, scalar P_Pa) const;
    //  The same, with no interpolation: the leg at exactly (T, P).
    LiquidPressureLeg liquidPressureLegExact(std::size_t i, scalar T_K, scalar P_Pa) const;
    //  The exact leg; `metastable` follows the liquid root below psat(T) instead of
    //  holding the leg at psat(T) (the grid's nodes above the bubble point).
    LiquidPressureLeg liquidPressureLegAt(std::size_t i, scalar T_K, scalar P_Pa, bool metastable) const;
    //  THE SOLUTES' SHARE OF THE PRESSURE LEG IN AN AQUEOUS ELECTROLYTE LIQUID
    //  (C661 A3).  A dissolved ion or salt has no saturation line, so it has
    //  no leg of its own above; yet it occupies volume, a pump's work on the
    //  brine is v_solution dP, and an enthalpy that carries only the water's
    //  v_w dP turns the difference into heat that was never dissipated.  The
    //  water keeps its leg UNCHANGED; added, per mole of `x`, between the
    //  water's fixed P_ref and P (held at psat_w(T) where the water's is):
    //
    //      V_app(T, P) = v_door(x) - (1 - X_s) v_door(x with the solutes removed)
    //      h = [V_app - T (dV_app/dT)] (P - P_ref),   s = -(dV_app/dT) (P - P_ref)
    //
    //  v_door the ONE liquid-density door (liquidProperty::density, no use
    //  recorded), V_app and its slope taken at the mid pressure (exact for a
    //  V_app linear in P; held at 1.01 psat_w(T) where that is higher, the
    //  liquid's lower limit), the slope a central difference of 0.5 K (one-sided
    //  at the edge of the door's temperature domain).  Solutes: every
    //  component other than water that is priced on an aqueous-ion enthalpy
    //  rung (the single-salt electrolyte solute, the ion-derived leg, an
    //  aqueous-species master) and has no leg of its own.  A liquid whose
    //  solutes are ALL under the case's `massWithoutVolume` hypothesis has
    //  V_app = 0 by declaration: no term, nothing said.  Where the door
    //  refuses the volume the term is NOT priced and the run says so once.
    struct SolutePressureLeg
    {
        bool        priced = false;
        scalar      h = 0.0;            // J per mole of x
        scalar      s = 0.0;            // J/K per mole of x
        scalar      Vapp = 0.0;         // m3 per mole of x, at (T, mid pressure)
        scalar      dVappdT = 0.0;      // m3/K per mole of x
        scalar      Pref = 0.0;         // Pa, the water's reference pressure
        std::string solutes;            // the components the term stands for
        std::string source;             // the door's method
        std::string unpricedWhy;        // set when the term COULD NOT be priced
    };
    SolutePressureLeg aqueousSolutePressureLeg(scalar T_K, scalar P_Pa, const sVector& x) const;
    //  sum_i x_i leg_i + the solutes' share: the liquid leg's correction [J/mol] and [J/mol/K].
    scalar liquidPressureEnthalpy(scalar T_K, scalar P_Pa, const sVector& x) const;
    scalar liquidPressureEntropy(scalar T_K, scalar P_Pa, const sVector& x) const;

    // ---- THE LIQUID ON THE EQUATION OF STATE, phiPhi (DEV.md 4c C410) ----
    //
    // Under a phiPhi package ONE cubic prices both phases, so a liquid-phase
    // stream's enthalpy and entropy are the ideal-gas value plus the
    // departures at the cubic's LIQUID root:
    //
    //     H_liquid_eos(T, P, x) = H_ig(T, x)    + eos.H_residualLiquid(T, P, x)
    //     S_liquid_eos(T, P, x) = S_ig(T, P, x) + eos.S_residualLiquid(T, P, x)
    //
    // (the volume translation's -P c and a G^E mixing rule's H^E term are in
    // the departure, at either root).  H_stream_formation / S_stream_formation
    // route the liquid leg of a phiPhi package through these; every other
    // package keeps the formation-datum liquid (H_liquid_formation), whose
    // heat-capacity-and-latent-heat surface carries no pressure.
    // liquidOnEosRoot() says whether this route applies -- ONCE PER PACKAGE,
    // never per stream or per composition (a phiPhi world, an EoS with a
    // liquid root, no electrolyte, EVERY component with an ideal-gas leg).
    // When a phiPhi package cannot take it, the whole package keeps the
    // formation-datum liquid and the reason is announced once, by name;
    // liquidRouteFallbackReason() is that reason ("" when the route is taken
    // or the package is not phiPhi), which the resolved view prints too.
    bool        liquidOnEosRoot() const;
    std::string liquidRouteFallbackReason() const;
    scalar H_liquid_eos(scalar T_K, scalar P_Pa, const sVector& x) const;
    scalar S_liquid_eos(scalar T_K, scalar P_Pa, const sVector& x) const;
    scalar H_stream_formation(scalar T_K, scalar P_Pa, scalar vapFrac,
                              const sVector& z) const;

    // ---- THE LATENT HEAT A UNIT BALANCES WITH (W1c, 2026-12-19) ----------
    //
    // A unit that evaporates or condenses and closes a balance against its
    // streams takes the latent heat from HERE, for any species:
    //
    //   latentHeat(i, T, P, y) = hbar_i^V(T, P, y) - h_i^L(T, P)     [J/mol]
    //
    //   hbar_i^V  the partial molar enthalpy of i in the vapour `y`, on the
    //             surface H_real prices:  h_pure_ig_i(T) + d(N h_res)/dn_i,
    //             h_res the EoS departure plus the association residual
    //             (exactly 0 for an ideal, non-associating vapour);
    //   h_i^L     the pure liquid i as H_stream_formation prices it at (T, P)
    //             (its Cp and vaporisation datum, the pressure leg, or the
    //             cubic's liquid root on a phiPhi package).
    //
    // The two legs are the ones the streams carry, so sum n_i latentHeat is
    // the enthalpy the streams exchange and there is no second latent heat.
    // It is NOT `Component::Hvap_latent`, the record's Watson correlation
    // to the real vapour at saturation, which stays what it is: the property
    // `Hvap_<component>`, the solubility parameter, K_b, published
    // correlation inputs.
    //
    // A component on a pureFluids{} method takes BOTH legs from its own
    // formulation (the vapour at its partial pressure), whose enthalpy datum
    // is its own and must never be differenced with the elements datum.
    // 0 at or above Tc: there is no liquid to leave.
    //
    // A species the package cannot place on the elements datum as a gas (no
    // standardThermochemistry, no ideal-gas Cp, a datum on another rung) has
    // no stream enthalpy to agree with: the record's Watson correlation
    // answers, ANNOUNCED once by name (latentHeatOnSurface says which).
    scalar latentHeat(std::size_t i, scalar T_K, scalar P_Pa,
                      const sVector& y) const;
    //  The same for the pure vapour of i (y = e_i).
    scalar latentHeat(std::size_t i, scalar T_K, scalar P_Pa) const;
    bool   latentHeatOnSurface(std::size_t i) const;
    //  Does that vapour leg carry the real vapour's departure for i?  False
    //  for an ideal-gas vapour, whose latent heat is to the ideal gas: a
    //  reader that needs the REAL vapour (a relief load) asks this first.
    bool   latentHeatToRealVapour(std::size_t i) const;

    // ---- THE ENTROPY COMPANIONS of the two above (DEV.md 4c C214 W1) -----
    //
    // The energy report prices a liquid on the per-species rung of
    // `speciesPhaseEnthalpy` and a vapour on `H_real`; until 2026-11-03 the
    // tree had the vapour ENTROPY (`S_real`) and no liquid one, so a (P, S)
    // specification could not see a wet state.  These are built leg for leg
    // beside the enthalpy, so that g = h - T s on one phase is one potential:
    //
    //   S_liquid_formation(T, x) = sum x_i s_liq_i(T) - R sum x_i ln x_i
    //                              + S^E,
    //     s_liq_i = Component::s_formation(T, "liquid")   (declared liquid Cp:
    //               the partner of h_formation(T, "liquid"))
    //             = s_pure_ig(T) - R ln(Psat_i(T)/P0) - Hvap_i(T)/T
    //               (the partner of the Watson-slope fallback
    //               h_pure_ig - Hvap: vaporisation entropy Hvap/T at
    //               saturation, and y P = gamma x Psat the equality of the
    //               two potentials),
    //     S^E = (H^E - R T sum x ln gamma)/T, H^E the fitted excess enthalpy
    //           where H_liquid_formation adds one and 0 where it does not;
    //     no pressure term (the liquid enthalpy carries none);
    //   S_stream_formation(T, P, vf, z) = the same blend H_stream_formation
    //     makes, with S_real as the vapour leg (a quality blend at z: exact
    //     for a pure fluid only, as the enthalpy's is).
    //
    // A pureFluids{} method routes exactly as the enthalpy does.  REFUSED by
    // name where the enthalpy has a rung the entropy does not: an electrolyte
    // liquid, a dissolved molecular solute (dHsoln without dSsoln), a
    // nonvolatile at vf > 0.  Record:
    // docs/design/a-general-flash-specification.md §3.
    scalar S_liquid_formation(scalar T_K, const sVector& x) const;
    scalar S_stream_formation(scalar T_K, scalar P_Pa, scalar vapFrac,
                              const sVector& z) const;

    // ---- THE canonical per-species phase leg (forum #103/#105) ----------
    //
    // ONE function owns the species -> phase -> elements-datum enthalpy
    // rung, and every consumer -- H_liquid_formation's molecular loop,
    // reactionHeat's formation branch, and through them every balance,
    // duty and published stream H -- reads it, so two surfaces can never
    // drift again (the batch05/batch01 phantom-residual lesson).
    //
    //   liquid:  solution-tier solute -> Hf_crystal + dHsoln + INT cp_aq
    //            (the m->0 STANDARD state -- see ReferenceContext)
    //            declared liquid Cp    -> h_formation(T, "liquid")
    //            no liquid Cp          -> h_pure_ig(T) - Hvap(T), ANNOUNCED
    //                                     (the Watson-slope fallback) --
    //                                     REFUSED for a nonvolatile or a
    //                                     record with no ideal-gas Cp, by
    //                                     the ONE home both liquid legs call,
    //                                     Component::
    //                                     requireWatsonSlopeLiquidFallback
    //                                     (DEV.md 4c C162)
    //   gas:     h_pure_ig(T)
    //
    // ReferenceContext is the TYPED contract for what the returned number
    // means for composition-dependent chemistry (#103: never pretend a
    // per-species API carries a partial molar quantity):
    //   StandardPhase -- the species' STANDARD-state leg in the phase
    //     (infinite dilution for a dissolved solute; the only context
    //     today).  A real partial-molar evaluation needs the full mixture
    //     state and would be a FUTURE context, not an overload of this one.
    // Throws (never a silent fallback) when the species has no route in
    // the requested phase.
    enum class ReferenceContext { StandardPhase };
    scalar speciesPhaseEnthalpy(std::size_t i, scalar T_K, scalar P_Pa,
                                const std::string& phase,
                                ReferenceContext ctx) const;

    // ---- LEGACY per-natural-phase blend -- NOT a balance surface ---------
    //
    // The pre-unification blend (each component from ITS OWN tabulated
    // phase, blend-by-z): it drifts from the canonical surface by the
    // Watson-vs-Kirchhoff path difference and misses the solution tier,
    // which is exactly the phantom residual the batch ledger exposed
    // (forum #102.10/#103).  It SURVIVES under this deliberately awkward
    // name for TWO purposes only, both non-published:
    //   * the recycle TEAR residual (a convergence norm, any consistent
    //     surface works, robustness matters more than the datum);
    //   * the ANNOUNCED degraded fallback for a stream .H whose species
    //     cannot price on the canonical surface (the enthalpy-GAP path).
    // It must NEVER enter an energy balance, a duty, or a closed stream
    // .H -- the check_h_surface gate enforces the authorized-locus list.
    scalar H_blendPerNaturalPhase(scalar T_K, scalar P_Pa, scalar vapFrac,
                                  const sVector& z) const;

    const std::vector<Component>& components() const { return components_; }
    const ActivityModel&    activity() const { return *activity_; }
    bool hasActivity() const { return activity_ != nullptr; }

    // Does component i have ANY route to an ELEMENTS-datum enthalpy that the
    // H_*_formation kernels actually honour?  The two such routes:
    //   (1) a `standardThermochemistry{}` block (the normal formation datum), or
    //   (2) the electrolyte AQUEOUS infinite-dilution ion reference, when the
    //       package's salt is calorimetrically fitted AND its ions carry the
    //       slice-2 aqueous tier (hasAqueousReference()).
    // This is the predicate the ENERGY balance uses to tell a genuine
    // missing-DATA skip (a present species with no datum -> REFUSE, name it)
    // from a composition skip (z_i = 0 -> legitimately silent).  It must agree
    // with what H_liquid_formation / H_ig will compute, so it gates the
    // electrolyte route exactly as the kernel does (calorimetricFit) -- never
    // a false "has datum" that the kernel would then throw on.
    //   (3) C631 S3a: on the REACTIVE package, a strong electrolyte priced on
    //       the ion-derived leg (onIonDerivedLeg) -- its bridge species all
    //       carry hfAq, or the build refused.
    bool hasEnthalpyDatum(std::size_t i) const;

    //- C631 S3a.  Is component i priced on the ION-DERIVED leg?  True only on
    //  the reactive package, for an APPARENT ELECTROLYTE (a typed bridge to
    //  aqueous species and no `aqueousSpeciation` set: the classifier's own
    //  test, SystemClassifier.cpp) that is not the solvent AND is an acid or
    //  a base (its bridge names H+ or a species the solver derives, OH-); a
    //  neutral salt keeps its refusal (scope note in the .cpp).  The
    //  dissolved/crystalline rungs keep their precedence inside
    //  speciesPhaseEnthalpy; this leg wins over a component liquid Cp.
    bool onIonDerivedLeg(std::size_t i) const
    { return i < ionLegs_.size() && ionLegs_[i].on; }

    //- The leg itself [J/mol], design c631 section 4.3:
    //    h = sum nu_k h_k(T) over the bridge,
    //    h_k = hfAq_k + cpAq_k (T - 298.15 K)            k a master, or H+
    //    h_k = sum nu h_master + nuWater h_w(T) + d_k(T)  k a species the
    //          solver DERIVES (OH-): d_k = R T^2 d ln K_k / dT of its own K(T)
    //  so a derived bridge species has ONE enthalpy in H, its masters', never
    //  a second one from its own hfAq.
    scalar ionDerivedLeg(std::size_t i, scalar T_K) const;

    //- One line per component on the leg: the bridge, the leg at 298.15 K,
    //  and for a derived bridge species the species-table witness.  Empty
    //  when none.  (Printed by the builder beside the rung table.)
    std::string ionDerivedLegReport() const;

    //- THE SURFACE QUESTION units ask before choosing between the formation
    //  surface (H_stream_formation) and the sensible one: a
    //  standardThermochemistry block, or the ion-derived leg above.  It is
    //  comp(i).hasGibbsData() for every package but the reactive one.
    bool pricedOnFormationSurface(std::size_t i) const;

    //- C631 S3a-0: WHICH rung of `speciesPhaseEnthalpy` prices component i
    //  and the REFERENCE FORM (4.2 of docs/design/c631-heat-of-aqueous-
    //  reactions.md) that rung implies.  Reads only; announces nothing; moves
    //  no number.  The order below mirrors speciesPhaseEnthalpy's.
    struct EnthalpyRung
    {
        std::string rung;           // the leg speciesPhaseEnthalpy takes
        std::string referenceForm;  // what the leg prices the component AS
        //  C631 S3b-1: set on the molecular, gas-only and fallback rungs of a
        //  component that carries a bridge.  `neutralSpecies` is the network's
        //  neutral species whose formation equals the bridge ("" = none:
        //  refusal 3 of the design); `bridge` is the bridge as text.
        bool        wantsNeutralSpecies = false;
        std::string neutralSpecies;
        std::string bridge;
        //  C631 S3b-2: the reference form as (species, nu) pairs, the list
        //  the reaction heat is counted from.  Empty for the solvent and for
        //  a component with no bridge.
        std::vector<std::pair<std::string, scalar>> form;
    };
    EnthalpyRung enthalpyRung(std::size_t i) const;

    //- C631 S3b-1.  The `[reaction heats]` table of a reactive package: per
    //  aqueous formation the solver holds, dH_r = R T^2 d ln K / dT at
    //  298.15 K of the K(T) the run solves with, and the reference form of
    //  each bridged component, and what the term in H does NOT carry.  Empty
    //  off the reactive package.
    std::string reactionHeatsReport() const;

    //- C631 S3b-1, refusal 3 of the design: a component on a molecular,
    //  gas-only or fallback rung that carries a bridge, with NO neutral
    //  species of the network whose formation equals that bridge, has no
    //  reference form to count reaction progress from.  Throws at the build,
    //  naming the bridge and the species searched.
    void refuseBridgeWithoutNeutralSpecies() const;

    //- C631 S3b-2.  Hands the reactive engine the REFERENCE FORM of every
    //  component, read from the rung its enthalpy takes (enthalpyRung): the
    //  thing the leg prices, from which the reaction progress is counted.
    //  Called once by the builder, after refusal 3.
    void resolveReactionReferenceForms();

    //- C631 S3b-2.  The heat of the aqueous reactions of a LIQUID given as
    //  apparent amounts [J for those amounts; J/mol for mole fractions]:
    //  electrolyte::ReactiveVLE::reactionEnthalpy.  It is PART of
    //  H_liquid_formation (and, over T, of S_liquid_formation); exposed so a
    //  unit can show it apart.  Exactly 0, with no speciation, off the
    //  reactive package and when no bridged component is present.  On a
    //  set-owned eNRTL (C715 E4-0e) it also carries H^ex of the set's G*,
    //  from the same solve (ReactiveVLE::aqueousHeat).
    scalar reactionEnthalpy(scalar T, const sVector& nApp) const;
    //  C715 E4-0e: the reaction heat ALONE (no H^ex of a set-owned eNRTL):
    //  the entropy's exact partner (S = (H - G)/T at sum nu mu = 0).
    scalar aqueousReactionHeat(scalar T, const sVector& nApp) const;

    // ---- Aqueous-solution tier (data/standards/solution/) ----------------
    // Standard enthalpy of solution [J/mol] of a DISSOLVED molecular solute
    // (crystal -> solvent, the dissolved-vs-crystalline rung), resolved
    // through the package's default solvent.  Returns nullopt when component
    // `i` is not a solution-tier dissolved solute (volatile species, or a
    // solute with no solution/<solute>-<solvent>.dat entry).  ANNOUNCES the
    // default-solvent resolution on first use (deduped); FAILS WITH A REMEDY
    // if an off-default solvent is named but no matching pair exists (the
    // no-silent-crutch credo, applied to solvents).  The crystalliser reads
    // the SAME number so its duty and the elements-datum stream balance
    // reconcile from one sourced value.
    //  `announce` false = the same decision with no advisory and no stderr line
    //  (the rung table of C631 S3a-0 asks it at build time and must not print
    //  what the run would not); `source` receives where the number came from.
    std::optional<scalar> dHsolnForSolute(std::size_t i, bool announce = true,
                                          std::string* source = nullptr) const;

    // ---- The DEDICATED FORMULATION of the exact component set (C776 S2) ---
    //  Found once at build (ThermoPackageBuilder::buildV2) from the component
    //  set alone -- never chosen by state, never named by the case; see
    //  DedicatedFormulation.H.  The accessor returns the loaded formulation of
    //  kernel `model` or REFUSES naming what is missing (the components of the
    //  registered set this package lacks, or the case's `dedicatedFormulation
    //  off;`).  `who` opens the sentence (the operation asking).
    void setDedicatedFormulationLookup(DedicatedFormulationLookup l)
    { dedicated_ = std::make_shared<const DedicatedFormulationLookup>(std::move(l)); }
    const DedicatedFormulation& dedicatedFormulation(const std::string& model,
                                                     const std::string& who) const
    {
        if (dedicated_ && dedicated_->found && dedicated_->found->model == model)
            return *dedicated_->found;
        refuseDedicatedFormulation(dedicated_.get(), model, who);
    }

    // C377: the electrolyte SOLVENT's liquid enthalpy above its liquid-Cp
    // record's declared window, from the component's reference equation
    // (IAPWS-95 for water) on the elements datum: the polynomial's own value
    // at the window top plus the integral of the equation's isobaric heat
    // capacity of the saturated liquid from there to T.  nullopt = not
    // applicable (no window, T inside it, no reference equation, no liquid).
    std::optional<scalar> solventLiquidAboveWindow(std::size_t i, scalar T) const;
    // The entropy on the same path (C377): s(Tcap) + INT cp_ref/T dT.
    std::optional<scalar> solventLiquidEntropyAboveWindow(std::size_t i, scalar T) const;
    std::optional<std::pair<scalar, scalar>> solventLiquidAboveWindowHS(std::size_t i, scalar T) const;

    // Electrolyte (ionic) activity model.  It is just the activity model when an
    // electrolyte one (pitzer) was selected -- recovered by an interface downcast
    // over activity_, null for molecular cases.  (This MI bridge is Workstream
    // A2's target; the construction-time configure/setMolarVolumes downcasts are
    // gone -- models self-configure from the components in their constructors.)
    bool hasElectrolyte() const;                        // .cpp (ActivityModel)
    const ElectrolyteModel& electrolyte() const;        // .cpp
    const EquationOfState&  eos()      const;           // .cpp
    bool                    hasEos()   const { return eos_ != nullptr; }

    // ---- Declared aqueous chemistry (INDEPENDENT of the formulation) ------
    //  A case whose liquid IS an aqueous electrolyte solution declares that
    //  ONCE -- `equilibrium { aqueous { ... } }` -- whether or not it also
    //  computes a phase equilibrium.  Before this, the `aqueous` block was
    //  readable only inside `formulation electrolyteGammaPhi`, which demands
    //  `volatiles`; a liquid-only case (an RO vessel speciating its brine for
    //  scaling) therefore had NO way to declare its chemistry, wrote the
    //  harmless placeholder `gammaPhi / ideal`, and the unit invented an
    //  activity model of its own.  That is how a hidden default is born: not
    //  by carelessness, but by a grammar with no slot for the truth.
    //
    //  UNITS NEVER CHOOSE AN AQUEOUS ACTIVITY MODEL.  A unit needing aqueous
    //  chemistry reads this; when nothing is declared it REFUSES, naming the
    //  block the case must add.  Never a default, never a guess.
    struct AqueousChemistry
    {
        bool                     declared = false;
        std::string              activityModel;   // davies | Pitzer | eNRTL
        std::string              activitySet;     // C715 E4-0d: a set-owned model's set ("" = tree)
        std::string              activitySetReason; // low-T L1a: required for a Pitzer set
        std::vector<std::string> masters;         // the speciation network
        std::vector<std::string> solidPhases;     // admitted (constant/chemistryDict)
        DictPtr                  speciationBlock; // the case's raw speciation{}
                                                  // sub-dict -- carried WHOLE so
                                                  // the D-R1 networkScope parse
                                                  // has exactly one home
                                                  // (SpeciationSolver::applyNetworkScope)

        // THE component -> aqueous-species bridge, stoichiometric and
        // DECLARED (a component's `aqueousMapping` block, or its legacy
        // `dissociatesTo` converted at load; never name identity).  Built
        // once by the ThermoPackageBuilder, validated against the species
        // registry -- the ONLY place the two identity spaces meet.
        std::map<ComponentId, std::vector<SpeciesStoich>> aqueousMapping;

        //- The bridge for a unit that requires a one-to-one component: its
        //  single master species.  Refuses, by name, a component with no
        //  declared mapping or with a multi-species one.
        const SpeciesId& singleMaster(const ComponentId& c) const
        {
            auto it = aqueousMapping.find(c);
            if (it == aqueousMapping.end() || it->second.empty())
                throw std::runtime_error("aqueousMapping: component '" + c.key
                    + "' declares no aqueous mapping.  Add to its component"
                      " record:\n    aqueousMapping ( { species " + c.key
                    + "; nu 1; } );\n(or a dissociatesTo block for a salt)."
                      "  No name-identity fallback is applied.");
            if (it->second.size() > 1)
                throw std::runtime_error("aqueousMapping: component '" + c.key
                    + "' maps to " + std::to_string(it->second.size())
                    + " species -- this operation needs a single-master"
                      " component (feed the ions, not the salt).");
            return it->second.front().species;
        }
    };

    void declareAqueousChemistry(AqueousChemistry a)
    { aqueous_ = std::move(a); aqueous_.declared = true; }
    const AqueousChemistry& aqueousChemistry() const { return aqueous_; }

    //- THE aqueous speciation query.  The unit supplies the STATE it wants
    //  speciated (totals, T, the pH closure, which admitted solids to index);
    //  the PACKAGE supplies the model, because choosing one is not a unit's
    //  business.  Every consumer -- membrane scaling, ion exchange, a report --
    //  comes through here, so there is one speciation in a case, not one per
    //  unit.  Refuses when the case declared no aqueous chemistry: a missing
    //  declaration is an error to be fixed, never a default to be applied.
    electrolyte::SpeciationResult
    speciateAqueous(const electrolyte::SpeciationInput& in,
                    int verbosity) const;               // .cpp

    //- The speciation engine itself, for the queries that are not one solve
    //  (mineral molar masses, K(T) read-outs).  Same refusal, same single
    //  source of the model.
    const electrolyte::SpeciationSolver& speciator() const;   // .cpp

    // ---- Reactive equilibrium (unit-local speciation; section 6b) ---------
    //  Attached by the builder when the case declares the REACTIVE shape of
    //  electrolyteGammaPhi (aqueous speciation + volatile molecular species).
    //  UNITS NEVER IMPLEMENT CHEMISTRY: a unit op with a reactive package
    //  calls equilibrate() and receives the APPARENT phase split; the true
    //  species live only in the result's internal state (report-only).
    void adoptReactiveEngine(std::unique_ptr<electrolyte::ReactiveVLE> e);
    bool hasReactiveEquilibrium() const { return reactive_ != nullptr; }

    //  Install the case's declared convergence contract on the reactive
    //  engine (system/solverDict `reactiveEquilibrium { ... }`).  A no-op on
    //  a non-reactive package -- the DECLARATION is refused at read time, in
    //  the one place that reads it, not here.  See solver/Convergence.H.
    void setReactiveConvergence(const solver::ConvergenceControls& c,
                                bool defaulted);                    // .cpp
    electrolyte::ReactiveVLEResult equilibrate(scalar T_K, scalar P_Pa,
        scalar F, const sVector& zApparent, int verbosity,
        bool subsaturatedProbe = false) const;                      // .cpp

    //  The DECLARED component -> master bridge, read-only, for the code that
    //  has to cross the basis at the STREAM boundary: a feed written in the
    //  aqueous-species basis (a water analysis, measured in ions) has to be
    //  projected onto the components the flowsheet shares.  It is the same
    //  map `m = A n` the basis-rank test already validates, and exposing it
    //  is not a new authority -- reading it here is what stops the stream
    //  layer from re-deriving one (aqueous-stream-basis, 2026-07-27).
    //  Null when the package is not reactive.
    const electrolyte::ReactiveVLEConfig* reactiveConfig() const;   // .cpp
    //  The reactive engine itself, read-only (C661 A1b: the aqueous caloric
    //  door reads the solved speciation, the network and the activity model
    //  through it).  Null when the package is not reactive.
    const electrolyte::ReactiveVLE* reactiveEngine() const { return reactive_.get(); }
    //  C1015: the solvent's identity, handed down BY VALUE by the builder
    //  that resolved the package's chemistry (SolventIdentity::load, once);
    //  empty on a package built with no chemistry -- there no species is the
    //  solvent's ion.  Never re-loaded here.
    void setSolventIdentity(electrolyte::SolventIdentity s) { solvent_ = std::move(s); }
    const electrolyte::SolventIdentity& solventIdentity() const { return solvent_; }
    //  The gas-liquid K(T) of a declared volatile, read-only (C715 E0a; see
    //  ReactiveVLE::volatileEquilibrium).  Empty when not reactive or appIdx
    //  is not a declared volatile.
    std::optional<electrolyte::VolatileEquilibrium>
        volatileEquilibrium(std::size_t appIdx, scalar T_K) const;   // .cpp

    //  A species' composition in MASTERS, from the reactive engine's network
    //  (see ReactiveVLE::masterComposition).  Empty when not reactive or the
    //  name is unknown.
    std::vector<std::pair<std::string, scalar>>
    speciesMasterComposition(const std::string& species) const;    // .cpp

    //  Speciate a material AS A LIQUID (no flash) -- what a stream report
    //  needs, so the decomposition describes the material the stream carries.
    electrolyte::SpeciationResult
    speciateReactiveAsLiquid(scalar T_K, const sVector& nApp) const;  // .cpp
    //  The same material speciated with NO mineral allowed to form: the
    //  metastable solution as it stands (a supersaturated seawater is one).
    //  It is the speciation the membrane module and a properties run solve,
    //  and the one the report pass uses on a stream that carries no solid.
    electrolyte::SpeciationResult
    speciateReactivePlain(scalar T_K, const sVector& nApp,
                          const electrolyte::SpeciationResult* seed = nullptr) const;  // .cpp

    //  The dose-to-pH law on a material of this package (C629): the
    //  multiple of `nTitrant` that brings the liquid `nApp` to `pHtarget`
    //  at T_K.  See ReactiveVLE::doseToPH.
    electrolyte::DoseToPHResult
    doseReactiveToPH(scalar T_K, const sVector& nApp, const sVector& nTitrant,
                     scalar pHtarget, scalar maxMultiple,
                     const std::string& caller, int verbosity) const;  // .cpp

    // Minimum-parameter-set audit findings (per model x component x property:
    // MISSING / ESTIMATED / PLACEHOLDER), computed once at assembly.  Drives the
    // gap report + the result-JSON honesty surface.  See PackageAudit.H.
    const std::vector<AuditFinding>& auditFindings() const { return auditFindings_; }

    // Transport properties.  Canonical `transport { viscosity { model Chung; } }`
    // (bare legacy `model Chung;` at transport level still accepted).
    // in the thermo package.  `viscosityGas` mixes the pure-component gas
    // viscosities by Wilke's rule.  Throws if no transport block was set.
    bool   hasTransport() const { return transport_ != nullptr; }
    // C661 R: the electrolyte assemblies are built by the builder, not by
    // assembleTwoPhase, so the canonical transport hierarchy is handed to
    // the SAME reader afterwards (the components are loaded by then).
    // Null = no block declared = nothing happens.
    void applyDeclaredTransport(const DictPtr& td) { if (td) readTransportBlock(td); }
    // The declared gas-viscosity model object itself (null when none).  Read
    // by the transportBench so a conductivity model can be fed the mu the
    // CASE declared, not one the bench chose.
    const TransportModel* transportModel() const { return transport_.get(); }
    scalar viscosityGas(scalar T_K, const sVector& y) const;
    //  The same at a stated pressure: a phase pure in a pure-fluid component
    //  is evaluated at the vapour state at (T, P), refused where the state is
    //  liquid (C398 review row CN-04); otherwise the low-pressure model.
    scalar viscosityGas(scalar T_K, scalar P_Pa, const sVector& y) const;

    // Gas thermal conductivity: optional sub-block
    // `transport { thermalConductivity { model Eucken; } }`.  Eucken needs
    // the gas viscosity, so a viscosity model (e.g. Chung) must also be
    // present.  Wassiljewa / Mason-Saxena mixing rule.  Throws if no
    // thermalConductivity sub-block was set.
    bool   hasThermalConductivity() const { return thermalConductivity_ != nullptr; }
    scalar thermalConductivityGas(scalar T_K, const sVector& y) const;
    scalar thermalConductivityGas(scalar T_K, scalar P_Pa, const sVector& y) const;   // CN-04
    //  A pure fluid's vapour transport at (T, P); P < 0: the saturated vapour.
    scalar pureFluidVapourTransport(std::size_t i, scalar T_K, scalar P_Pa, bool viscosity,
                                    scalar share = 1.0) const;

    // Binary gas diffusivity: optional sub-block
    // `transport { diffusivity { model Fuller; } }`.  D_AB between
    // components i and j [m²/s].  Throws if no diffusivity sub-block was set.
    bool   hasDiffusivity() const { return diffusivity_ != nullptr; }
    scalar diffusivityGas(scalar T_K, scalar P_Pa,
                          std::size_t i, std::size_t j) const;

    // Liquid transport: optional sub-blocks of `transport { liquid { } }`
    //   viscosity           { model Andrade;    }   // ln μ = A + B/T  (Pa·s)
    //   thermalConductivity { model SatoRiedel; }   // W/(m·K)
    //   diffusivity { returns infiniteDilution;     // D°_AB [m²/s], i=solute, j=solvent
    //                 infiniteDilution { default { model WilkeChang; } } }
    // Mixture rules: selectable by `mixingRule` (C331) -- viscosity
    // logMoleAverage | GrunbergNissan, conductivity massFractionAverage |
    // Filippov | Li (transport/Liquid*MixingRule.H).
    // diffusivityLiquid needs the solvent viscosity, so a liquidViscosity
    // model must be present alongside.  Each throws if its sub-block is absent.
    bool   hasLiquidViscosity()    const { return !liquidViscosityLaws_.empty(); }
    //  C435 (4): the case's DECLARED temperature rule for the ions' D0 (`transport { liquid { ionDiffusivity { temperatureCorrection ...; reason "..."; } } }`);
    //  "" when none is declared (the default rule: Stokes-Einstein when a liquid viscosity is declared, none otherwise).
    const std::string& ionDiffusivityMode()   const { return ionDiffusivityMode_; }
    const std::string& ionDiffusivityReason() const { return ionDiffusivityReason_; }
    scalar viscosityLiquid(scalar T_K, const sVector& x) const;
    bool   hasLiquidConductivity() const { return !liquidConductivityLaws_.empty(); }
    scalar thermalConductivityLiquid(scalar T_K, const sVector& x) const;
    bool   hasLiquidDiffusivity()  const { return liquidDiffusivity_ != nullptr || !liquidDiffusionDecl_.entries.empty(); }
    scalar diffusivityLiquid(scalar T_K, std::size_t i, std::size_t j) const;
    //  THE DECLARED QUANTITY (C398 slice (d); transport/LiquidTransportDeclarations.H):
    //  the effective liquid diffusivity of the liquid x by the case's
    //  `composition { rule; }`, with the thermodynamic factor it declares
    //  taken.  Refused by name: no `returns effective`, three or more
    //  components present (the binary value is one number: a ternary's is one
    //  per component, the overload below), a pure liquid.
    scalar diffusivityLiquidEffective(scalar T_K, const sVector& x) const;
    //  C329 slice B2a: the effective diffusivity of the NAMED component i of a
    //  liquid of two or more components, by the case's rule and reduction
    //  (rule VignesKooijmanTaylor + reduction Wilke for three or more).  With
    //  two present it is the binary value above.
    scalar diffusivityLiquidEffective(scalar T_K, const sVector& x, std::size_t i) const;
    //  The pair (Maxwell-Stefan) value D_ij in the mixture, Kooijman & Taylor
    //  (1991) Eq. 23; refused unless the case declares that rule.
    scalar liquidPairDiffusivity(scalar T_K, const sVector& x, std::size_t i, std::size_t j) const;
    const liquidTransport::DiffusivityDeclaration& liquidDiffusivityDeclaration() const
    { return liquidDiffusionDecl_; }
    std::string liquidDiffusivityMethod() const;        // "effective.AndersonBabb[WilkeChang]" or ""
    std::string liquidConductivityMethod() const;       // "model/rule" or ""
    //  The case's measured mixture viscosities (`measured {}`), and the
    //  `use method` one whose constituent set is x's (nullptr when none).
    const std::vector<liquidTransport::ViscosityMeasurement>& liquidViscosityMeasurements() const
    { return liquidViscosityMeasured_; }
    const liquidTransport::ViscosityMeasurement* liquidViscosityMeasurementFor(const sVector& x) const;
    //  THE LIQUID'S FLOW CURVE (C421 (7), form 3 of the property door;
    //  transport/FlowCurve.H): the `rheology { measured }` record whose constituent
    //  set is x's, nullptr when the liquid is Newtonian (by absence).  A liquid
    //  that has one is refused by `viscosityLiquid`: the question is the apparent
    //  viscosity AT A SHEAR the unit supplies (liquidProperty::apparentViscosity).
    const rheology::FlowCurve* flowCurveFor(const sVector& x) const;
    const std::vector<rheology::FlowCurve>& flowCurves() const { return flowCurves_; }
    //  The same for the liquid thermal conductivity and the surface tension (C421 slice (8)),
    //  and the generic door: `property` is liquidViscosity, liquidThermalConductivity or
    //  surfaceTension.
    const std::vector<liquidTransport::MixtureMeasurement>& liquidConductivityMeasurements() const
    { return liquidConductivityMeasured_; }
    const std::vector<liquidTransport::MixtureMeasurement>& surfaceTensionMeasurements() const
    { return surfaceTensionMeasured_; }
    const liquidTransport::MixtureMeasurement* measuredMixtureFor(const std::string& property,
                                                                  const sVector& x) const;

    // Surface tension: optional sub-block `transport { surfaceTension {
    // model BrockBird; } }`.  A genuinely new property KIND.  When a phase
    // is effectively pure in a pure-fluid-flagged component (water + IF97),
    // the fundamental-equation package's own sigma(T) is used (R1-76);
    // otherwise the generic correlation; otherwise it throws asking for a
    // surfaceTension sub-block.  Mixture rule: selectable by `mixingRule`
    // (C331) -- moleFractionAverage | Butler (SurfaceTensionMixingRule.H).
    bool   hasSurfaceTension() const { return !surfaceTensionLaws_.empty(); }
    scalar surfaceTension(scalar T_K, const sVector& x) const;

    // ---- THE LAW EACH CONSTITUENT USES (DEV.md 4c C398, slice (b), A1) ----
    //  For liquid viscosity, liquid thermal conductivity and surface tension
    //  the package holds ONE law per constituent, built from that
    //  constituent's record (as vapour pressure and the heat capacities are),
    //  and the block's mixing rule consumes the pure values.  Chosen ONCE, at
    //  assembly, never by the state:
    //    - a case pin `pin ( { component; law; reason; } );` beside the property;
    //    - else the block's legacy word: Andrade, Vogel, chemsepEq101,
    //      chemsepEq16 = a pin of the law of that NAME for every constituent;
    //      SatoRiedel, BrockBird = predictive, no record law (SL-03);
    //      StoredCorrelation = the record's law, else Brock-Bird for that
    //      component, announced (SL-03);
    //    - else (no word) the record's preferred law.
    //  The law OBJECT is built at the constituent's first evaluation, so a
    //  constituent never priced (x = 0) is never refused; a law that is
    //  absent is refused THEN, naming property, constituent and remedy.
    //  key: "liquidViscosity", "liquidConductivity", "surfaceTension".
    struct LiquidLaw
    {
        std::string law;           // the record law's name ("" = a block's one unnamed law)
        std::string type;          // the type word its object is built from
        std::string by;            // who chose it, for the resolved view
        std::string absent;        // non-empty: refused at first use with this text
        bool        predictive = false;   // the block's predictive model, no record law
    };
    const std::vector<LiquidLaw>& liquidLaws(const std::string& key) const;

    //  A case pin of a vapour-pressure or heat-capacity law (held by the
    //  component), read from equilibrium.vaporPressure and caloric.<record
    //  block> and checked (C398 slice (b)); the builder holds them in a
    //  RecordLawPinScope for the whole assembly, so every copy of the
    //  component is built pinned (Database::loadComponent), then verifies
    //  that the package's own components carry each pin (SB-01).
    static std::vector<struct RecordLawPin> readRecordLawPins(const DictPtr& system);


    //  THE PACKAGE'S IDENTITY (C398 review CV-20): the fingerprint of the
    //  resolved definition it was built from -- the one its resolved view
    //  prints -- carried by every self-description of an object it holds.
    void setIdentity(const std::string& tag, const std::string& formulation)
    { identity_ = tag; formulation_ = formulation; }
    const std::string& identity() const { return identity_; }
    const std::string& formulationWord() const { return formulation_; }
    //  Every model this package holds describes itself (with CHOUPO_LAW_TRACE
    //  set, at assembly): the activity model, the vapour and liquid transport
    //  models, the mixing rules, each pure-fluid formulation, each Henry pair.
    void traceSelf() const;
    //  The identity: `definition` (the resolved dictionary's fingerprint)
    //  hashed with every input the assembly resolved (review CV-26).
    std::string resolvedIdentity(const std::string& definition, const std::string& pairsBase) const;
    //  One Henry pair, as the trace and the view both print it.
    static std::string henryLine(const std::string& solute, const std::string& solvent,
                                 double Href, double Tref, double dH);
    void verifyRecordLawPins(const std::vector<struct RecordLawPin>& pins,
                             const std::string& formulation) const;

    // Mass density rho [kg/m³] of a phase at (T, P, z).  Three branches that
    // mirror the pure-fluid routing idiom:
    //   (1) a pure-fluid-flagged component carrying the phase (IF97 water)
    //       -> MW / v_molar from the fundamental-equation package;
    //   (2) Vapour -> MW_avg / molarVolume from the EoS (idealGas/SRK/PR);
    //   (3) Liquid -> the saturated-liquid Rackett correlation, mole-weighted.
    // The phase is an EXPLICIT argument (the caller knows it from the vapour
    // fraction -- no phase guessing).  Throws with a clear message when the
    // chosen branch lacks the data it needs (no EoS for vapour; no Tc/Pc for
    // Rackett).
    scalar density(scalar T_K, scalar P_Pa, const sVector& z,
                   DensityPhase ph) const;

    //  The molar volume of component i's pure liquid at its NORMAL BOILING
    //  POINT, V_A of Wilke and Chang (Poling, Prausnitz and O'Connell, 5th ed.,
    //  Eq. 11-9.1, p. 11.22; the worked Example 11-5 takes it as M / rho at
    //  Tb).  C398 slice d2 (review row DF-03).  Evaluated ONCE per component
    //  and cached: the package's liquid density of the pure component at its
    //  declared Tb and 101325 Pa, through the same method the door reports
    //  (`route`).  `ok` false: no Tb in the record, or the package has no
    //  liquid density there -- `refusal` says which; the diffusivity path
    //  refuses by name and never falls back to the 25 C volume.
    struct SoluteVolumeAtTb
    {
        bool        ok = false;
        scalar      V_m3 = 0.0;       // m3/mol
        scalar      Tb = 0.0;         // K
        scalar      rho = 0.0;        // kg/m3
        std::string route;            // the density's route, in the door's words
        std::string refusal;
    };
    const SoluteVolumeAtTb& soluteVolumeAtTb(std::size_t i) const;

    // Designated solvent -----------------------------------------
    // The component name nominated by `solvent <name>;` in the thermo
    // package, used as the second key of the HenrysLaw lookup whenever a
    // solute-role component appears in the mixture.  Empty if absent;
    // in that case the Henry path is silently bypassed and a solute
    // falls back to the Raoult/γ-φ K-value.
    const std::string& solventName() const { return solventName_; }

    // The AQUEOUS solvent -- ONE home (DEV.md 4c C188) -------------------
    // The component every aqueous computation is built on: the molality
    // basis and the speciation of an electrolyte package, and the carrier
    // a membrane, an electrodialysis stack, a batch diafilter and an ion
    // exchanger price their solvent flux on.  It is DECLARED,
    // `equilibrium { aqueous { solvent <name>; } }`, read by ONE reader,
    // declaredAqueousSolventIn() below (both electrolyte assemblies call
    // it), and stamped on the package by stampAqueousSolvent(), which
    // refuses by name a solvent that is not a component of the package.
    //
    // A package built from any other declaration (no aqueous chemistry: a
    // gammaPhi membrane case, a legacy per-unit thermo{} dict) keeps the
    // meaning every unit gave it before this home existed -- the DEFAULT,
    // defaultAqueousSolvent() = water, the aqueous formulation's own
    // reference.  That default is not a recognition of a name: it is the
    // documented default of an undeclared key, and it lives HERE and
    // nowhere else (gate check_aqueous_solvent_home).
    //
    // NOT solventName() above.  That is the Henry-dilute solvent of the
    // diluteSolution formulation, whose PRESENCE switches the Henry K path
    // on for solute-role components; empty means "no Henry convention".
    // Folding the two would make every package carry a Henry solvent and
    // move every `role solute` K-value.  The two cannot both be declared
    // (they live in two different formulations); where a reader needs "the
    // liquid's solvent" it takes the Henry one when declared, else this.
    static const std::string& defaultAqueousSolvent();
    const std::string& aqueousSolventName() const;
    bool aqueousSolventDeclared() const { return declaredAqueousSolvent_.has_value(); }
    // Index of the aqueous solvent among the components; n() when the
    // package carries no such component (a unit decides what that means).
    std::size_t findAqueousSolvent() const;
    // The same, refusing by name when the solvent is not a component.
    std::size_t aqueousSolventIndex() const;
    // THE ONE READER of the declaration: `solvent` in the electrolyte
    // formulation's `aqueous {}` block, else the default.  The builder calls
    // it; nothing else reads the key.
    static std::string declaredAqueousSolventIn(const DictPtr& aqueousBlock);
    // Builder-only: stamp the DECLARED aqueous solvent of `aqueousBlock`
    // (nothing when it declares none, so the default stands).  Refuses by
    // name when the declared solvent is not a component of this package.
    // Returns *this so the builder can stamp the package it returns.
    ThermoPackage& stampAqueousSolvent(const DictPtr& aqueousBlock);

    // The VLE world in force ("gammaPhi" default, "phiPhi" when the package /
    // thermoPackage selected `liquid eos.<Model>` / `vleWorld phiPhi;`).  The
    // flash reads it to print the K-value header in the framing the K actually
    // uses (phi-phi shows NO gamma and NO Psat -- they play no part in its K).
    const std::string& vleWorld() const { return vleWorld_; }

    // True when component i takes the HENRY K path in Kvec: role `solute` or
    // assembly-declared in `solutes ( ... )`, a solvent is named, and the
    // (solute, solvent) Henry pair exists.  Lets the flash header say
    // "K from Henry pair ..." instead of showing a Psat the K never touched.
    bool isHenrySolute(std::size_t i) const;

    //  C729 S2: THE MIXED-SOLVENT HENRY GROUP (Theory Guide sec:henry-mixed).
    //  A `solutes` group declared inside a gammaPhi / gammaGamma liquid puts
    //  its components on  f_i = x_i H_i,mix(T, x)  through the Henry-aware
    //  decorator of the liquid's activity model.  This is a population
    //  DISJOINT from isHenrySolute above (that one needs the diluteSolution
    //  solvent, which is empty here): no component answers true to both, and
    //  isHenrySolute is not widened.  A consumer of either predicate decides
    //  for the other BY NAME (serve or refuse), never by falling through.
    bool hasMixedHenryGroup() const;
    bool isMixedHenrySolute(std::size_t i) const;
    //  The group's decorator (null: no group).
    const class HenryMixedSolventActivity* mixedHenry() const;
    //  The declared solvents of the group (empty: no group).
    const std::vector<std::string>& henrySolvents() const;
    //  Where ONE solvent name is needed (a liquid diffusivity's medium): the
    //  declared solvent with the largest mole fraction in the liquid x.
    const std::string& henryMixedLiquidSolvent(const sVector& x) const;
    //  A unit that assumes ONE Henry solvent refuses a package with the group.
    void refuseMixedHenryGroup(const std::string& who, const std::string& why) const;
    //  C729 S3: the composition-free caloric leg of a group solute is the
    //  one at infinite dilution in the REFERENCE solvent r (the first
    //  declared), the same bodies as C707 called with r's record:
    //    h = h_ig + DeltaH_i,r,   s = s_ig + DeltaH_i,r/T - R ln(H_i,r/P0).
    //  The solvent change (hHenry) and the unfitted h^E are MIXTURE terms of
    //  H_ / S_liquid_formation, never of this leg (Theory Guide sec:henry-mixed).
    scalar mixedHenryLegEnthalpy(std::size_t i, scalar T_K) const;
    scalar mixedHenryLegEntropy(std::size_t i, scalar T_K) const;
    //  hHenry of the group, J/mol of liquid; 0 without a group.
    scalar mixedHenryHeat(scalar T_K, const sVector& x) const;

    //  C707 S1: the caloric rung of a Henry solute (infinite dilution in the
    //  declared solvent, mole-fraction basis, H in Pa).  One surface with K:
    //    h_inf = h_ig(T) - R T^2 dlnH/dT              (= h_ig + dHdiss)
    //    s_inf = s_ig(T, P0) + dHdiss/T - R ln(H(T)/P0),  P0 = constant::Pref
    //  (the mixing term -R x ln x is the liquid loop's own).  REFUSED by name
    //  on a package whose activity model is not ideal.
    void    henryRungGuard(std::size_t i) const;
    scalar henryLegEnthalpy(std::size_t i, scalar T_K) const;
    scalar henryLegEntropy(std::size_t i, scalar T_K) const;
    //  C715 E4-0e: the Henry rung of a SET-owned gas (the Austgen 1989 eNRTL
    //  set's gasLiquidEquilibrium entry, its own ln H(T)).  On a set package a
    //  gas the set dissolves (CO2 -> CO2aq) is priced as that dissolved
    //  species at infinite dilution in water, h_ig(T) + dH_diss(T) with
    //  dH_diss = R T^2 d ln K_gas/dT of the K the speciation solves with (one
    //  surface with K, SpeciationSolver::dH_T); the ionic and non-ideal parts
    //  are the reaction heat and H^ex.  nullptr off a set, for a gas whose K
    //  is a component's psat (`fromComponent`), and with no analytic K(T).
    const electrolyte::GasEntry* setHenryEntry(std::size_t i) const;
    //  C715 E4-0g: its entropy twin, s_ig(T, P0) + dH_diss/T - R ln(H/P0),
    //  H [Pa] the set's RATIONAL Henry constant (p = H x gamma*), recovered
    //  from the same K the speciation solves with (the loader's x-to-m and
    //  atm shifts undone), so g = h - T s = g_ig + RT ln(H/P0) is the
    //  rational infinite-dilution reference of CO2aq.
    scalar setHenryLegEntropy(std::size_t i, scalar T_K) const;
    //  ln H [Pa, rational] of that entry at T (the witness of E4-0g's test).
    scalar setHenryLnH(std::size_t i, scalar T_K) const;
    //  The Krichevsky-Kasarnovsky Poynting partner of Kvec (v_inf anchored at
    //  the SOLVENT's Psat(T)): h += v (P - Ps) + T v dPs/dT, s += v dPs/dT.
    //  Zero for a record with no v_inf.
    void henryPressureLeg(std::size_t i, scalar T_K, scalar P_Pa,
                          scalar& h, scalar& s) const;

    // ---- Pure-fluid absolute-property override (IF97 et al.) -------------
    //
    // A `pureFluids { water { method IF97; } }` block in the thermoPackage
    // attaches a PureFluidModel to a component by index.  When a phase is
    // EFFECTIVELY PURE in that component (x_i >= 0.999), the enthalpy /
    // entropy / volume / cp contributions are taken from the fundamental-
    // equation package on ITS OWN datum, instead of the generic chain.
    // In a real mixture the flagged component is refused LOUDLY (v1: IF97
    // is a pure-water method).  Mirrors the electrolyte per-role branch.
    bool                     hasPureFluid(std::size_t i) const
    { return pureFluid_.count(i) > 0; }
    const PureFluidModel&    pureFluid(std::size_t i) const;   // .cpp

    // THE SATURATION PRESSURE [Pa] OF COMPONENT i AT T [K] -- the package's
    // ONE door to a component's saturation curve (C39, 2026-10-06).  A
    // declared pure-fluid method owns the curve inside its own window; the
    // component record's correlation answers otherwise (and, for a flagged
    // component, outside the method's window, announced).  The rule lives
    // in `saturationPressure` (thermo/pureFluid/SaturationCurve.H), which
    // LiquidPhase reaches too; every K-value, Poynting anchor, humidity and
    // Gibbs condensed-phase term that holds the package asks HERE, never
    // `comp(i).vp()` -- that would read the record past a declared method.
    scalar Psat(std::size_t i, scalar T_K) const;
    //  d ln Psat_i / dT [1/K], analytic, of the same surface (C545 step 3;
    //  `saturationPressureLnSlope`).
    scalar dlnPsatdT(std::size_t i, scalar T_K) const;
    // True when component i has a saturation curve to ask: a declared
    // pure-fluid method or a record vapour-pressure correlation.
    bool   hasSaturationCurve(std::size_t i) const;
    // True iff component i carries essentially all of the phase (x_i >= thr).
    static bool isEffectivelyPure(const sVector& z, std::size_t i,
                                  scalar thr = 0.999);
    // For the glass-box run header: list of "<component>: PureFluidModel <type>"
    // selections, in component order.  Empty when none are flagged.
    std::vector<std::string> pureFluidSelections() const;

    // ---- Predefined-mixture composition seeds (TRACK A: `air` et al.) ----
    //
    // When `components ( air )` is listed, the loader splices `air` open into
    // its member components (N2/O2/Ar) and captures the member mole fractions
    // here -- a per-component seed for any feed stream that omits an explicit
    // composition.  The map is keyed by COMPONENT INDEX (post-expansion) and
    // holds the renormalised seed over the components contributed by mixtures.
    // Empty when no predefined mixture was used (the overwhelmingly common
    // case).  Glass-box: the splice is announced on stderr at load time.
    //
    // A stream that DOES declare its own composition wins -- this is only a
    // default for the "I just wrote `components ( air )`" convenience.  The
    // seed sums to 1.0 over the mixture-contributed components.
    bool   hasMixtureSeed() const { return !mixtureSeed_.empty(); }
    const std::map<std::size_t, scalar>& mixtureSeed() const
    { return mixtureSeed_; }
    // The seed as a full z-vector over all components (0 for non-mixture
    // members), renormalised to sum 1.0; empty vector when no seed exists.
    sVector mixtureSeedVector() const;
    // Predefined-mixture MEMBERSHIP by token (`air` -> {N2:0.7808, O2:0.2095,
    // Ar:0.0093}) -- lets a STREAM write `air 50 kmol/h;` and have the reader
    // splice it into its member component flows.  Empty when no mixture was used.
    const std::map<std::string, std::map<std::string, scalar>>&
    mixtureMembersByToken() const { return mixtureMembersByToken_; }

    // ---- What the liquid-property door reads (C378 slice 0) -------------
    //  The route the liquid density takes for ONE component -- the same
    //  decision liquidMolarVolumeOf() switches on (one home).
    enum class LiquidVolumeRoute { anchoredRackett, flatVliq, bareRackett, none, recordLaw };
    LiquidVolumeRoute liquidVolumeRouteOf(std::size_t i) const;
    //  The liquid molar volume of ONE component at T [m3/mol], by the route
    //  the liquid density takes for it (its `Vliq` anchored on Rackett at the
    //  record's `VliqT`, 298.15 K when absent; a flat `Vliq`; or bare
    //  Rackett -- each announced once).  density() mixes these; the liquid
    //  mixing rules read them (C331); a reader of the stored datum that wants
    //  it at another temperature asks here (C378).
    scalar liquidMolarVolumeOf(std::size_t i, scalar T_K) const;
    //  The pure-fluid component that carries `z`, when a case selected one
    //  and the phase is effectively pure in it (throws on a mixture, as the
    //  property methods do).
    std::optional<std::size_t> pureFluidCarrying(const sVector& z) const;
    std::string pureFluidMethod(std::size_t i) const;      // "" when none
    const PureFluidModel* pureFluidModel(std::size_t i) const;   // nullptr when none
    std::string liquidViscosityMethod() const;             // "model/rule" or ""
    //  The per-constituent laws of a no-word viscosity block, with a table's
    //  file and source (C398 review row TG-07).
    std::string liquidViscosityLawsText(const sVector& x, std::string& origin,
                                        std::string& provenance) const;
    std::string surfaceTensionMethod() const;              // "model/rule" or ""
    //  What the package answers one transport property with (the resolved
    //  view, C398 slice (a)): `key` is the canonical flat name (viscosity,
    //  thermalConductivity, diffusivity, liquidViscosity, liquidConductivity,
    //  liquidDiffusivity, surfaceTension).  Empty fields: no model held.
    struct TransportMethodInfo
    {
        std::string model, modelCitation, modelWindow;
        std::string rule,  ruleCitation,  ruleWindow;    // a selectable mixing rule
    };
    TransportMethodInfo transportMethodInfo(const std::string& key) const;

private:
    // Load-time helper: expand any predefined-mixture tokens in `names`
    // (data/standards/mixtures/<token>.dat) into their member component
    // names, de-duplicated against names already present and across
    // mixtures, capturing member mole fractions into `seedByName`.  Announces
    // every splice + dedup reconciliation LOUDLY on stderr.  Leaves plain
    // component tokens untouched.
    // Shared config readers (used by the v2-native assemblies): the
    // canonical flat transport hierarchy and the pureFluids override.
    void readTransportBlock(const DictPtr& td);
    void readPureFluids(const DictPtr& pf);

    static std::vector<std::string>
    expandMixtures(const std::vector<std::string>& names,
                   const Database& db,
                   std::map<std::string, scalar>& seedByName,
                   std::map<std::string, std::map<std::string, scalar>>* membersByToken = nullptr);

    // Load-time helper for the v2-native assemblies:
    // mixture expansion + alias canonicalisation + flat-by-name component
    // load + mixture-seed re-keying.  Returns the post-expansion canonical
    // names (the vector the phases and pair-file builders consume).
    std::vector<std::string>
    loadComponentSet(std::vector<std::string> names, const Database& db);

    //  What a liquid mixing rule may read from this package.
    LiquidMixingContext liquidMixingContext() const;


    std::vector<Component>                 components_;
    std::vector<std::unique_ptr<Phase>>    phases_;
    // Legacy convenience pointers (also populated when phases are built):
    std::unique_ptr<ActivityModel>          activity_;
    std::unique_ptr<EquationOfState>        eos_;
    std::unique_ptr<TransportModel>           transport_;
    std::unique_ptr<ThermalConductivityModel> thermalConductivity_;
    std::unique_ptr<DiffusivityModel>         diffusivity_;
    std::unique_ptr<LiquidViscosityModel>     liquidViscosity_;
    std::unique_ptr<LiquidConductivityModel>  liquidConductivity_;
    std::unique_ptr<LiquidDiffusivityModel>   liquidDiffusivity_;
    liquidTransport::DiffusivityDeclaration   liquidDiffusionDecl_;        // C398 slice (d)
    std::string ionDiffusivityMode_;     // C435 (4): "", "stokesEinstein" or "none" (the case's declared choice)
    std::string ionDiffusivityReason_;
    std::vector<liquidTransport::ViscosityMeasurement> liquidViscosityMeasured_;
    std::vector<rheology::FlowCurve> flowCurves_;                                   // C421 (7)
    scalar measuredOrCheckedViscosity(scalar T, const sVector& x, const scalar* computed) const;
    std::vector<liquidTransport::MixtureMeasurement> liquidConductivityMeasured_;   // C421 slice (8)
    std::vector<liquidTransport::MixtureMeasurement> surfaceTensionMeasured_;
    scalar measuredOrChecked(const std::string& property, scalar T, const sVector& x,
                             const scalar* computed) const;
    const std::vector<liquidTransport::MixtureMeasurement>& measuredOf(const std::string& property) const;
    scalar infiniteDilutionInMixture(scalar T, std::size_t i, std::size_t j, scalar muMix) const;
    std::unique_ptr<SurfaceTensionModel>      surfaceTension_;
    //  The LIQUID MIXING RULES (DEV.md 4c C331), one per property, built
    //  from the same sub-block as the pure model (`mixingRule <name>;`).
    std::unique_ptr<LiquidViscosityMixingRule>    liquidViscosityMixing_;
    std::unique_ptr<LiquidConductivityMixingRule> liquidConductivityMixing_;
    std::unique_ptr<SurfaceTensionMixingRule>     surfaceTensionMixing_;
    //  One law per constituent (C398 slice (b)); the objects are built at
    //  first evaluation.
    std::vector<LiquidLaw> liquidViscosityLaws_, liquidConductivityLaws_, surfaceTensionLaws_;
    mutable std::map<std::size_t, SoluteVolumeAtTb>               soluteVolumeTb_;
    mutable std::vector<std::unique_ptr<LiquidViscosityModel>>    liquidViscosityObj_;
    mutable std::vector<std::unique_ptr<LiquidConductivityModel>> liquidConductivityObj_;
    mutable std::vector<std::unique_ptr<SurfaceTensionModel>>     surfaceTensionObj_;
    void   resolveLiquidLaws(const std::string& key, const DictPtr& block);
    std::string identity_, formulation_;
    scalar pureLiquidViscosity(std::size_t i, scalar T) const;
    scalar pureLiquidConductivity(std::size_t i, scalar T) const;
    scalar pureSurfaceTension(std::size_t i, scalar T) const;
    std::string                               solventName_;
    // The DECLARED aqueous solvent (see aqueousSolventName()); empty until
    // the builder stamps a declaration, and the default stands for it.
    std::optional<std::string>                declaredAqueousSolvent_;
    // Henry solutes declared at ASSEMBLY level: `solutes ( H2 N2 );` next to
    // `solvent`.  The USER-FACING convention is the propertyPackage's
    // solution{} block; the ThermoPackageBuilder translates it to this key
    // when synthesising the runtime dict.  A listed component takes the Henry
    // K path exactly as `role solute;` would, with NO component-file overlay.
    std::vector<std::string>                  declaredSolutes_;
    // The VLE world (forum 2026-07-04: THE LIQUID METHOD SLOT IS THE WORLD).
    // Assembly-level: the Builder writes `vleWorld phiPhi;` when the package
    // declares `liquid eos.<Model>` (same cubic both phases).  Default gammaPhi.
    std::string                               vleWorld_ = "gammaPhi";
    std::map<std::size_t,
             std::unique_ptr<PureFluidModel>> pureFluid_;   // by component index
    std::map<std::size_t, scalar>             mixtureSeed_;  // by component index
    std::map<std::string, std::map<std::string, scalar>> mixtureMembersByToken_;  // token -> {member:x}
    std::vector<AuditFinding>                 auditFindings_;
    // Reactive coupled speciation+VLE engine (null for every non-reactive
    // package; the flash delegates to it when present).
    std::unique_ptr<electrolyte::ReactiveVLE> reactive_;
    electrolyte::SolventIdentity solvent_;      // C1015: from the builder
    std::shared_ptr<const DedicatedFormulationLookup> dedicated_;   // C776 S2: the lookup's outcome
    //  C631 S3a: the ion-derived leg of each apparent electrolyte, resolved
    //  ONCE when the reactive engine is adopted (records are read there, not
    //  in the enthalpy call).  `plain` species are masters and H+; `derived`
    //  ones carry nu and take d_k(T) from the engine at each call.
    struct IonLeg
    {
        bool   on = false;
        scalar hfSum = 0.0, cpSum = 0.0, nuWater = 0.0;
        std::vector<std::pair<std::string, scalar>> derived;
        std::string bridgeText;
    };
    std::vector<IonLeg> ionLegs_;
    void resolveIonDerivedLegs();                          // .cpp
    //  C661 A2.  A component that IS an aqueous species (a charged master
    //  ion, or a neutral aqueous master such as H3BO3) cannot be a crystal:
    //  priced h = hfAq + cpAq (T - 298.15 K) of its own species record.
    //  Resolved lazily, once per component.  See speciesMasterLeg.
    struct SpeciesLeg { bool resolved = false, on = false, cpMissing = false;
                        scalar hf = 0.0, cp = 0.0; std::string species; };
    mutable std::vector<SpeciesLeg> speciesLegs_;
public:
    //- C661 A2.  Is component i priced on the aqueous-SPECIES rung?  True for
    //  a nonvolatile component with NO liquid Cp and NO formation datum whose
    //  record bridges (aqueousMapping) to exactly ONE aqueous species with
    //  nu = 1 and an hfAq: the master ion or neutral aqueous master used AS a
    //  flowsheet component.  A bridged neutral SALT (two or more species),
    //  a component with a liquid Cp, a Gibbs datum, a dissolved/crystalline
    //  rung or the ion-derived leg is NEVER taken by this rung: it refuses
    //  H today only where nothing else prices it, and only that refusal moves.
    bool onAqueousSpeciesLeg(std::size_t i) const;
    scalar aqueousSpeciesLeg(std::size_t i, scalar T) const;
private:
    AqueousChemistry                         aqueous_;
    // Built on first use from the DECLARED model; mutable so a const
    // query can materialise it without the case pre-paying for a
    // speciation it may never ask for.
    mutable std::unique_ptr<electrolyte::SpeciationSolver> speciator_;

    //  stageK's simplex projection, announced ONCE per process rather than
    //  once per trial: a column solver proposes hundreds of them and the
    //  student needs to know it happened, not to read it hundreds of times.
    mutable bool stageProjectionAnnounced_ = false;
    mutable bool stageIncipientAnnounced_  = false;
    //  The associating component, resolved on first use (see above).
    //  C390: the pressure leg of a component priced on a REFERENCE equation
    //  costs a saturation solve per new T, so it is computed on a 4 K grid and
    //  interpolated (4-point Lagrange, error <= (3/128) h^4 max|d4/dT4|): one
    //  column per (component, P) for the liquid at P, its nodes above the bubble
    //  point on the metastable liquid root, and ONE column per component (key
    //  P = -1) for the leg held at psat(T).  The contract and its measurement:
    //  ThermoPackage::liquidPressureLeg.  The three maps are filled lazily and
    //  shared by the threads of a parallel Jacobian: every access holds
    //  legLock_ (C556).  The lock is not moved with the package (a package is
    //  moved only while it is assembled, before any thread reads it).
    struct PressureLegNode { bool ok = false; scalar h = 0.0, s = 0.0; };
    mutable std::map<std::pair<std::size_t, scalar>, std::map<long, PressureLegNode>> pressureLegGrid_;
    mutable std::map<std::size_t, const PureFluidModel*> solventRefModel_;   // C377; nullptr = none
    mutable std::map<std::size_t, std::pair<scalar, scalar>> pressureRef_;   // i -> (Tref, Pref)
    mutable std::map<std::size_t, std::string> pressureLegExpensive_;   // "": cheap; else the volume method
    mutable std::recursive_mutex legLock_;
    mutable CacheFlag   associationResolved_;          // set LAST, under legLock_ (CacheGuard.H)
    mutable std::size_t associationIndex_    = 0;      // n() when none
    mutable vapourAssociation::Dimerisation associationDim_;

public:
    //  A NUMBER OF ITS OWN, drawn at construction and carried by a move
    //  (DEV.md 4c C378 pilot, ruling 6): the liquid-density resolver keys
    //  its per-run decisions on it, never on the package's address, so a
    //  package built where another one died inherits nothing from it.
    unsigned long long serial() const { return serial_; }
private:
    static unsigned long long nextSerial()
    { static std::atomic<unsigned long long> n{0}; return ++n; }
    unsigned long long serial_ = nextSerial();
};

} // namespace Choupo
