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
    Choupo::Component

Description
    A pure-component bundle: identification, critical constants, and the
    pure-component thermodynamic sub-models (vapour pressure, ideal-gas
    Cp, liquid Cp, latent heat).  Loaded from a single dictionary file
    typically stored in $CHOUPO_HOME/data/standards/components/
    (exact-name O(1) lookup; see docs/architecture/property-architecture.md).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/CacheGuard.H"
#include "core/Identifiers.H"
#include "core/Dictionary.H"
#include "core/Origin.H"
#include "core/Types.H"
#include "thermo/RecordLaws.H"

#include <functional>
#include <map>
#include <set>
#include <memory>
#include <optional>
#include "thermo/phase/FusionLaw.H"
#include "thermo/phase/DissolutionAnchor.H"
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

// The correlation models a component holds by POINTER are forward-declared
// (build hygiene 5/6): 174 translation units include Component.H and only
// ~30 evaluate a correlation -- those include the model header themselves.
class VaporPressureModel;
class HeatCapacityModel;

//  The per-value announcement of a record's provenance entry (an autoPromoted
//  status, a fit grade, a review block): one home, in Database.cpp, called at
//  loading for a record's scalar facts and at first use for a property held
//  by a record law (C398 review row CN-06).
void announceValueProvenance(const std::string& component, const std::string& key,
                             const DictPtr& entry);

class Component
{
public:
    // Special members are OUT-OF-LINE (defined = default in the .cpp): the
    // inline forms would need the fwd-declared members' dtors complete.
    Component();
    ~Component();
    Component(Component&&) noexcept;
    Component& operator=(Component&&) noexcept;
    Component(const Component&)            = delete;
    Component& operator=(const Component&) = delete;

    // Load from a dictionary representing a single component file.
    void readFromDict(const DictPtr& dict);

    // Mint a bare IDENTITY component (name + MW + role), for the
    // ThermoPackageBuilder: it assembles a package from the unified substance
    // records, and readFromDict above parses only the OLD inline form
    // (`MW 58.44;`).  The role carries volatility (a nonvolatile salt has
    // K_i = 0 and is not counted as a volatile by the evaporator/flash) --
    // the substance record declares it.
    static Component identity(const std::string& name, scalar MW,
                              const std::string& role = "volatile");

    // ---- Identification ----------------------------------------------------
    const std::string& name()    const { return name_;    }
    const std::vector<std::string>& aliases() const { return aliases_; }
    const std::string& formula() const { return formula_; }
    const std::string& cas()     const { return cas_;     }

    // ---- Bulk physical constants -------------------------------------------
    scalar MW()    const { return MW_;    }   // [kg/kmol]
    scalar Tc()    const { return Tc_;    }   // [K]
    scalar Pc()    const { return Pc_;    }   // [bar]
    scalar omega() const { if (!hasOmega_) refuseAbsentOmega_(); return omega_; }   // acentric factor [-]; refuses by name when absent
    bool   hasOmega() const { return hasOmega_; }
    scalar Tb()    const { return Tb_;    }   // normal boiling point [K]
    scalar Hvap_Tb() const { return Hvap_Tb_; } // latent heat at Tb [J/mol]
    scalar Vliq()  const { return Vliq_;  }   // liquid molar volume at VliqT() [m³/mol]
    //  THE TEMPERATURE THE `Vliq` DATUM BELONGS TO [K] (DEV.md 4c C378,
    //  review row TR-12; docs/design/liquid-volume-datum-temperature.md).
    //  Absent in the record, it is 298.15 K, so every record that does not
    //  write it reads exactly as before.  The cryogens and the gases stored
    //  a volume at their normal boiling point that the engine read as a
    //  25 C volume; `VliqT` says which temperature the number is at, and
    //  replaces no value.
    scalar VliqT() const { return VliqT_; }
    bool   hasVliqT() const { return hasVliqT_; }   // declared, not defaulted
    //  THE RECORD'S OWN LIQUID-DENSITY LAW (`liquidDensity { model
    //  polynomial; ... }`, non-volatile liquids, 2026-12-26): rho in kg/m3
    //  at T in K, evaluated as written (the window is soft; the density
    //  route announces a state outside it).  With the law, `Vliq()` is the
    //  law's volume at 298.15 K, derived.
    //  AN ASSUMED ENTHALPY DATUM (`assumedEnthalpyDatum pureLiquid;`,
    //  2026-12-26; docs/design/nonvolatile-liquid-records.md sec. 4): a
    //  non-volatile liquid whose formation enthalpy was never measured is
    //  placed at h = 0 for its pure liquid at 298.15 K.  An IDENTITY, not a
    //  datum: every balance it enters is a difference over a unit that
    //  conserves the component, where the constant cancels.  Valid only while
    //  conserved: the flowsheet checks each unit, a reaction naming it is
    //  refused (assumedDatumRefusal), and no gas, solid or entropy leg is
    //  ever priced from it.
    bool   hasAssumedEnthalpyDatum() const { return assumedEnthalpyDatum_; }
    std::string assumedDatumRefusal(const std::string& what) const;

    //  A PREDICTED FORMATION DATUM (`standardThermochemistry { origin
    //  predictive; ... }`): a number estimated from the structure, not
    //  measured.  It may price a heat, announced as predicted; it never
    //  replaces a heat the case declares, and it is refused where the Gibbs
    //  energy is read, because K is exponential in it: 14 kJ/mol is a factor
    //  of nearly 300 at 298 K.
    bool   hasPredictedFormation() const { return predictedFormation_; }
    std::string predictedFormationRefusal(const std::string& what) const;
    bool   hasLiquidDensityLaw() const { return !rhoLawCoeffs_.empty(); }
    scalar liquidDensityLaw(scalar T_K) const;
    scalar liquidDensityLawTlo() const { return rhoLawTlo_; }
    scalar liquidDensityLawThi() const { return rhoLawThi_; }

    //  The PUBLISHED Hildebrand solubility parameter [Pa^0.5], when the
    //  record declares one.  It is an ANCHOR, never an input: the engine
    //  DERIVES delta from the latent heat and the molar volume (the arity
    //  doctrine -- the tree never stores a derivative), and this value exists
    //  so the derivation can be checked against a compilation that computed
    //  it independently.  Absent = no such check is available, which is a
    //  different statement from agreeing, and `hasSolubilityParameter()` is
    //  what keeps the two apart.
    bool   hasSolubilityParameter() const { return solPar_ > 0; }
    scalar solubilityParameter()    const { return solPar_; }

    //  ---- The HANSEN TRIPLE: dispersion, polar, hydrogen-bonding ----------
    //
    //  `hansen { dD; dP; dH; }` in Pa^0.5, the same unit as the Hildebrand
    //  parameter beside it.  These are the three components the single
    //  Hildebrand number is the length of, and they are what a Teas diagram
    //  plots -- the picture that separates the polar solvent from the
    //  hydrogen-bonding one of the same cohesive energy density, which is
    //  exactly what one number cannot do (ethanol and water sit 22 MPa^0.5
    //  apart on the Hildebrand ladder and are miscible in all proportions).
    //
    //  AN INPUT, NOT A DERIVATIVE, and that is the difference from
    //  `solubilityParameter` above.  The Hildebrand delta is DERIVED from the
    //  latent heat and the molar volume, so a stored one is an anchor.  The
    //  split into three is NOT derivable from anything this record holds: it
    //  is measured or estimated by a named method, and there is nowhere else
    //  in the tree it could come from.
    //
    //  BUT IT IS AUDITABLE, and for free.  The three obey
    //      delta^2 = dD^2 + dP^2 + dH^2
    //  and the left-hand side is computed here by an INDEPENDENT route.  So a
    //  triple that arrives mistyped, in the wrong unit, or transcribed off by
    //  a row cannot agree with a number this repository derives from the
    //  enthalpy of vaporisation.  That is the redundant-column discipline --
    //  the thing that caught three false findings in the Poling parse --
    //  available on every Hansen triple the catalogue will ever carry.
    //
    //  ALL THREE OR NONE.  A partial triple refuses at load: dD alone is not
    //  "some information about the split", it is a number that will be read
    //  as a coordinate and plotted somewhere wrong.
    //
    //  THE BLOCK CARRIES ITS REFERENCE TEMPERATURE (2026-10-21, DEV.md 4c
    //  C128: "T is not decorative").  A Hansen triple is a placement made
    //  from solubility tests at ONE temperature and the engine has no
    //  correction to move it to another, so `Tref` is REQUIRED and a block
    //  without one refuses by name -- a triple with no temperature beside it
    //  is a number from an unstated state, exactly the table of unrelated
    //  deltas the solubilityParameter op refuses to print.  `R0`, the
    //  interaction radius of a SOLUTE (polymer, resin, dye) in Pa^0.5, is
    //  OPTIONAL: a solvent has none, and where a solute's record declares
    //  none the hansenMixture op publishes the distance Ra alone and no RED,
    //  because a cut-off the record did not measure would be invented.
    //
    //  ONE READER.  `readHansenBlock` parses the block for this class AND
    //  for the hansenMixture op's TARGET, which is a solute record that is
    //  not a loadable Component (a polymer has no MW a flash could use); a
    //  second parse in the op would be the arity sin on the grammar itself.
    struct HansenBlock
    {
        scalar dD = 0, dP = 0, dH = 0;   // Pa^0.5
        scalar Tref = 0;                 // K, the placement's temperature
        scalar R0 = 0;                   // Pa^0.5, 0 = the record declares none
        bool   hasR0 = false;
    };
    //  `owner` names the record in every refusal.  Throws on a partial
    //  triple, a negative component, a missing Tref, a non-positive R0.
    static HansenBlock readHansenBlock(const DictPtr& block,
                                       const std::string& owner);

    bool   hasHansen()  const { return hansenSet_; }
    scalar hansenD()    const { return hansenD_; }   // Pa^0.5, dispersion
    scalar hansenP()    const { return hansenP_; }   // Pa^0.5, polar
    scalar hansenH()    const { return hansenH_; }   // Pa^0.5, H-bonding
    scalar hansenTref() const { return hansenTref_; } // K
    bool   hasHansenR0() const { return hansenR0_ > 0; }
    scalar hansenR0()   const { return hansenR0_; }   // Pa^0.5

    // ---- Standard-state thermo (Gibbs reactor & related) -------------------
    // Standard enthalpy of formation at 298.15 K, ideal-gas reference [J/mol].
    // Standard absolute (third-law) molar entropy at 298.15 K, ideal-gas
    // reference [J/(mol·K)].  Both optional in the.dat file; their absence
    // is detected by `hasGibbsData()` so that thermal unit ops without a
    // chemistry need can still load the component.
    scalar Hf298() const { return Hf298_; }
    //  THE ENTROPY MAY BE ABSENT.  A record may state a formation enthalpy and
    //  no `s_298` (a crystal nobody measured to 0 K): it loads, and enthalpy
    //  works.  Every reader of the entropy goes through S298(), which refuses
    //  by the component's name and the field; hasS298() is for a reader that
    //  reports what a record holds.
    scalar S298()  const { return S298(refStateWord_); }
    scalar S298(const std::string& rungWord) const;   // .cpp -- refuses by name
    bool   hasS298() const { return S298_.has_value(); }
    bool   hasGibbsData() const { return hasGibbsData_; }
    // Phase in which Hf298_ is tabulated -- one of "gas" (default,
    // matches NIST/JANAF convention), "liquid" (some solvent
    // tables), or "solid" (crystalline nonvolatiles like sucrose).
    // Determines the reference path h_formation() walks to reach a
    // stream's (T, target_phase).
    const std::string& naturalPhase() const { return naturalPhase_; }
    //  The word the RECORD wrote, verbatim ("idealGas" when it wrote nothing
    //  and took the default).  A refusal quotes what the curator typed, not
    //  the engine's internal phase word -- otherwise the reader is told about
    //  a key they cannot find in their own file.
    const std::string& referenceStateWord() const { return refStateWord_; }
    //  Is this record's formation datum ON the ideal-gas rung?
    //
    //  Deliberately SEPARATE from `hasCpIdealGas()`, which answers a question
    //  about the Cp block alone.  A router needs both, and conflating them
    //  would have changed the routing of the 87 records that carry a gas Cp
    //  and no `standardThermochemistry{}` at all.  True when the record
    //  declares no rung, because the default IS idealGas.
    bool datumOnIdealGasRung() const { return naturalPhase_ == "gas"; }

    //  ---- THE RUNGS THIS RECORD KNOWS ------------------------------------
    //  A substance has one standard state per phase and a record may declare
    //  more than one.  Keyed by the DECLARED word (`idealGas` / `pureLiquid`
    //  / `pureSolid`), so a caller asks for the rung it needs rather than
    //  crossing to it and hoping.
    //
    //  This is what lets a potential become an INTERFACE rather than a
    //  primitive (`ice-as-a-solid-phase-of-the-solvent.md` step 2): you
    //  cannot ask a species for mu0 on a phase until its record can answer
    //  for that phase.
    struct Rung { scalar Hf298 = 0.0; std::optional<scalar> S298; };   // S298: read through S298(rung)
    bool hasRung(const std::string& r) const { return rungs_.count(r) != 0; }
    const Rung& rung(const std::string& r) const;   // .cpp -- throws by name
    std::vector<std::string> declaredRungs() const;  // .cpp

    //  The DISSOLUTION enthalpy of this substance's own solid phase [J/mol],
    //  read from its `solidPhases { <phase> { equilibrium { dH ... } } }` --
    //  the SAME curated number the speciation solver uses for K(T), never a
    //  second copy.  Absent when the record declares none, or when it
    //  declares SEVERAL solid phases with different values: polymorphs
    //  dissolve to the same ions but not with the same heat, and picking one
    //  would let the order of the file decide the energy.
    //  Keyed by PHASE NAME, because a substance may declare several and they
    //  do NOT share the heat: CaCO3 carries aragonite (-25731.6 J/mol) and
    //  calcite (-28078.8).  Which one applies is the CASE's declaration
    //  (`chemistryDict: solidPhases ( calcite )`), never this record's order.
    const std::map<std::string, scalar>& dHdissolutionByPhase() const
    { return dHdissByPhase_; }
    // Per-component enthalpy at (T, target_phase) referenced to the
    // formation datum at 298 K in the natural phase.  Reaction enthalpy
    // emerges naturally as h_out − h_in because every species carries
    // its own Hf°.  Throws when the path requires Cp / Hvap data that
    // the .dat does not provide.
    scalar h_formation(scalar T_K, const std::string& targetPhase) const;

    //  The ABSOLUTE entropy at (T, targetPhase), the companion h_formation
    //  never had -- and its absence is what made water's liquid datum look
    //  MISSING when it was merely underived (2026-08-07).
    //
    //  THE VAPORISATION LEG IS NOT Hvap/T, and that is the whole difficulty.
    //  dS = Hvap/Tb holds only where the two states are in EQUILIBRIUM.  At
    //  298 K liquid water and its 1-bar standard-state vapour are not: the
    //  vapour pressure is 0.0317 bar, so the transfer does work against the
    //  pressure difference and
    //
    //      dG_vap(T) = -R T ln(Psat(T)/P0)
    //      dS_vap(T) = (Hvap(T) - dG_vap(T)) / T
    //
    //  Measured on water at 298.15 K: this route gives S(liquid) = 68.06
    //  against CODATA's 69.95, while the enthalpy leg gives -286391 against
    //  -285830.  Both are off, and they are off in OPPOSITE directions, so
    //  G = H - TS closes to +2 J/mol and the derived logK25 of
    //  water-dissociation lands at -13.9975 against -13.9980 from the stored
    //  pair.  A potential is what the equilibrium needs, and the potential is
    //  right even where its two halves are each a little wrong.
    //
    //  Throws when the path needs a Psat the record does not carry -- a
    //  nonvolatile has no vaporisation leg and must not be given a fabricated
    //  one.
    scalar s_formation(scalar T_K, const std::string& targetPhase) const;

    //  g = h - T*s on ONE phase, from ONE datum: OpenFOAM's identity, and the
    //  surface a standard-state potential must present before it can be an
    //  interface rather than a primitive.  See
    //  docs/design/ice-as-a-solid-phase-of-the-solvent.md.
    scalar g_formation(scalar T_K, const std::string& targetPhase) const;

    // ---- Pure-component models ---------------------------------------------
    //  A volatile component whose record has no vapour pressure may be loaded (its
    //  UNIFAC groups or its heat capacity can still be used), but it is never
    //  taken for a non-volatile one: asking for its vapour pressure, or whether
    //  it has one, is refused by name.
    bool   hasVaporPressure() const { if (!vp_) refuseMissingVaporPressure_(); return vp_ != nullptr; }
    bool   recordsVaporPressure() const { return vp_ != nullptr; }   // what the record holds, for the audit
    const VaporPressureModel& vp() const;              // .cpp (fwd-decl model)
    bool   hasCpLiquid()   const { return cpLiq_  != nullptr; }
    bool   hasCpIdealGas() const { return cpGas_  != nullptr; }
    bool   hasCpSolid()    const { return cpSolid_ != nullptr; }
    const HeatCapacityModel& cpLiquid()   const;       // .cpp
    const HeatCapacityModel& cpIdealGas() const;       // .cpp
    const HeatCapacityModel& cpSolid()    const;       // .cpp

    // ---- SEVERAL NAMED LAWS PER PROPERTY (DEV.md 4c C398, slice (b)) ------
    //  The laws a property block of this record holds (RecordLaws.H), for
    //  vaporPressure, the three heat capacities and the three liquid
    //  transport blocks; nullptr when the record has no such block.  A
    //  transport block is parsed at its first request, never at reading, so
    //  a record that is never priced for that property is never refused for
    //  it.  `lawsError` holds why a block could not be read ("" when it was).
    const recordLaws::Block* recordLaws(const std::string& property) const;
    std::string lawsError(const std::string& property) const;

    //  Which law the component holds, and who chose it: "the record's one
    //  law", "the record's preferred law", or "case pin (reason ...)".  Set
    //  at reading for vapour pressure and the heat capacities, and changed
    //  only by pinLaw at package assembly.
    struct LawChoice { std::string law; std::string type; std::string by; };
    LawChoice lawChoice(const std::string& property) const;

    //  A CASE PIN of one of this record's laws (vaporPressure or a heat
    //  capacity), applied ONCE at package assembly: rebuilds the law object
    //  from the named law and, for a pinned ideal-gas law, the RowlinsonBondi
    //  liquid law that consumes it (SL-05).  Refused when the record has no
    //  law of that name, listing the laws it has.
    void pinLaw(const std::string& property, const std::string& law,
                const std::string& reason);

    //  A CASE'S TABLE (C398 slice (c)): a pin `{ component; table <name>;
    //  interpolation; reason; }` adds a law of type `table`, read from the
    //  case's constant/experiments/<name>.dat, to this constituent's block of
    //  `property` (under the file's name; refused when the record holds a law
    //  of that name), with the file's citation as its source.  The pin then
    //  chooses it like any law.  A record with no block of the property gets
    //  one holding the case's law alone.
    void addCaseLaw(const std::string& property, const recordLaws::Law& law,
                    const OriginInfo& source);

    //  Apply a case pin: add its table law when it names one, then pin.
    void applyPin(const struct RecordLawPin& pin);

    //  A RECORD'S TABLE LAW CARRIES ITS SOURCE in the provenance block, by
    //  property and law; refused by name otherwise (a case's table carries
    //  its file's citation).
    void requireTableSource(const std::string& property, const recordLaws::Law& law) const;

    //  WHERE THIS RECORD WAS READ FROM (review row CV-05): "catalogue
    //  data/standards", "sealed case copy <path>", "case copy <path> over the
    //  catalogue", "data/local (UNVERIFIED)".  Set by Database::loadComponent.
    const std::string& recordHome() const { return self_->home; }
    void setRecordHome(const std::string& h) { self_->home = h; }
    void setPackageTag(std::shared_ptr<std::string> t) { self_->pkg = std::move(t); }
    const std::string& packageTag() const { return *self_->pkg; }

    //  THE PROVENANCE OF ONE LAW of a property block (CV-05): the per-law
    //  entry `provenance { <property> { <law> { origin ...; } } }`, else the
    //  property's own entry when the law is the block's one or preferred law,
    //  else "no provenance entry for this law".
    std::string lawSource(const std::string& property, const std::string& law) const;

    //  A DATUM'S PROVENANCE IS VOICED WHEN A RUN CONSUMES IT (review row
    //  CN-06): the per-value announcement of a property held by a record law
    //  (an autoPromoted or graded entry) is kept here at loading and voiced at
    //  the law's first evaluation, never at loading.
    void deferProvenance(const std::string& property, const DictPtr& entry)
    { self_->deferred[property] = entry; }
    void consumeProperty(const std::string& property) const;

    // ---- Non-volatile / dissolved-solute extensions ---------------
    // Solutes like NaCl, glucose, MgSO4 are loaded as Components but with
    // `nonvolatile true;` in the.dat: Antoine / Cp blocks are then optional
    // and the VLE machinery treats them as never going to vapour (K_i = 0).
    // `dissociation nu` is the van't Hoff factor used by the osmotic-pressure
    // calculation in membrane modules (NaCl → ν = 2, MgCl2 → ν = 3, glucose
    // → ν = 1).  Derived from `dissociatesTo` or the dissolution masters;
    // otherwise read from `dissociation`; with neither it is ABSENT and
    // dissociation() refuses by name (readDissociation, Component.cpp).
    bool   isNonvolatile() const { return role_ == "nonvolatile"; }
    scalar dissociation() const { if (!hasNu_) refuseAbsentDissociation_(); return nu_; }
    bool   hasDissociation() const { return hasNu_; }
    void   readDissociation(const DictPtr& d);   // after readAqueousMapping

    // ---- The SUBSTANCE's volatility, orthogonal to the case's `role` ------
    //  `role` says how THIS CASE models the component; `volatility` states
    //  what the SUBSTANCE is, with the datum that makes the claim falsifiable.
    //  Empty class == UNKNOWN (absence is not a claim) -- the engine announces
    //  the gap where volatility matters and never reads it as "nonvolatile".
    //  Forum: docs/design/role-vocabulary-forum-2026-08-02.md.
    const std::string& volatilityClass() const { return volatilityClass_; }
    bool   hasVolatilityDeclaration() const { return !volatilityClass_.empty(); }
    //  The falsifying datum is the record's OWN canonical Tb -- one number,
    //  one home; this block never restates it (the reader refuses if it tries).
    scalar declaredBoilingPoint() const { return Tb_; }            // K, 0 = none
    //  The announceable contradiction: the case models K = 0 while the record
    //  says the substance boils.  LEGAL (a case-scoped simplification) and
    //  never silent.
    bool   modelledAgainstItsOwnVolatility() const
    { return isNonvolatile() && volatilityClass_ == "volatile"; }

    // ---- Solid phase ----------------------------------------------
    // Optional `solid { rho_p; k_v; }` block for particulate solids.
    //   rho_p : particle (true) density [kg/m^3] --- used by gas-solid
    //           separation (the cyclone d50).
    //   k_v : volume shape factor (V = k_v d^3; sphere = π/6 ≈ 0.5236).
    //           The number<->mass bridge a population balance will need;
    //           defaults to a sphere.
    // Reserved extension points (added when crystallisation/reaction-with-
    // solid land): dHf_solid, s_solid --- their heat will emerge from the
    // elements reference, like any reaction heat.  Cp_solid is now BUILT (a
    // real `solidHeatCapacity {}` block -> cpSolid(); see hasCpSolid()), and
    // the enthalpy of fusion already lives in sublimation{}.Hfus -> subHfus().
    bool   hasSolid() const { return hasSolid_; }
    scalar rho_p()    const { return rho_p_; }   // particle density [kg/m^3]
    scalar k_v()      const { return k_v_; }     // volume shape factor [-]
    // The ThermoPackageBuilder loads these from the substance record's linked
    // phases/solid record into the identity salt (the MSMPR/PSD crystalliser reads
    // them); for a readFromDict component they come from the `solid {}` block.
    void   setSolid(scalar rho_p, scalar k_v, bool kvDeclared = true)
    { rho_p_ = rho_p; k_v_ = k_v; kvDeclared_ = kvDeclared; }
    //  false when the record declared no k_v and the sphere pi/6 stands in
    //  (a shape ASSUMPTION; units that use k_v announce it, solidMixture).
    bool   kvDeclared() const { return kvDeclared_; }
    // Set the liquid heat capacity from a `liquidHeatCapacity {}` dict (the
    // builder loads it from the substance record into the identity salt -- needed
    // by the liquid sensible-enthalpy path in mixed-solvent / recycle cases).
    void   setLiquidCp(const DictPtr& d);

    // The crystal's thermochemistry from a substance record: its
    // `solidHeatCapacity {}` and its anchor to the dissolved ions.
    // readFromDict reads the same two; the builder calls this for the salt it
    // mints with identity(), which otherwise has no crystal to price.
    void   readCrystalThermo(const DictPtr& d);

    // Read the identity fields (aliases / formula / CAS) from a substance
    // record.  Same two callers and the same reason as readAqueousMapping
    // below: a component minted by identity() above carries name/MW/role only,
    // so the formula its record declares never reached the element balance,
    // and every brine reported "no molecular formula declared" about a record
    // that has one.  ONE parse, two callers.
    void   readIdentity(const DictPtr& d);
    void   readCubicAlpha(const DictPtr& d);   // C408 slice 0 (cubicAlpha {})
    void readLiquidDensityLaw(const DictPtr& d);
    void readAssumedEnthalpyDatum(const DictPtr& d);
    //  `VliqT`, the temperature of the `Vliq` datum (C378): one reader for
    //  both sites that read `Vliq`.
    void   readVliqT(const DictPtr& d);

    // Read the component -> aqueous-species bridge from a substance record
    // (`aqueousMapping`, or `dissociatesTo`, or a mineral's own dissolution).
    // readFromDict calls it; the ThermoPackageBuilder's electrolyte path calls
    // it too, because that path mints the salt with identity() above and would
    // otherwise carry no bridge -- which is why a Pitzer brine used to report
    // its apparent salt and not one ion.  ONE parse, two callers.
    void   readAqueousMapping(const DictPtr& d);

    // ---- Sublimation reference state (the solid-vapour P-T anchor) ---------
    // Optional `sublimation { tripleT <K>; tripleP <Pa>; Hfus <J/mol>;
    //   Hsub <J/mol>; }` block.  Intrinsic pure-compound constants that anchor
    //   the Clausius-Clapeyron sublimation line and the triple point of the
    //   P-T phase diagram (purePhaseDiagram reads them from HERE first, falling
    //   back to its op-dict `solid{}` block for backward compat).  ABSENT =
    //   today's behaviour exactly (L-V + critical only); every existing .dat is
    //   unaffected.  The fusion-line SLOPE needs deltaVfus, which stays an
    //   op-dict input (a sample/measurement quantity), so the component block
    //   carries the four sublimation/triple constants only.
    bool   hasSublimation() const { return hasSublimation_; }
    scalar subTripleT() const { return subTripleT_; }  // triple-point T [K]
    scalar subTripleP() const { return subTripleP_; }  // triple-point P [Pa]
    scalar subHfus()    const { return subHfus_; }     // enthalpy of fusion [J/mol]
    scalar subHsub()    const { return subHsub_; }     // enthalpy of sublimation [J/mol]

    // ---- Sorption isotherm ----------------------------------------
    // Optional `sorption { Xm; C; K; }` block --- the GAB water-sorption
    // isotherm of the MATERIAL: a THERMODYNAMIC EQUILIBRIUM relation
    // (equilibrium moisture vs water activity).  GAB:
    //   Xe = Xm·C·K·aw / [(1-K·aw)(1-K·aw+C·K·aw)]  (kg water / kg dry solid).
    // Sample-specific material data (the student supplies it).  NOTE: the
    // critical moisture Xc and the drying-RATE curve are KINETICS, not
    // equilibrium --- they live in constant/dryingKinetics, NOT here (the
    // same split between the isotherm and the drying curve).
    bool   hasSorption() const { return hasSorption_; }
    scalar sorpXm()      const { return sorpXm_; }   // GAB monolayer moisture
    scalar sorpC()       const { return sorpC_;  }   // GAB energy constant
    scalar sorpK()       const { return sorpK_;  }   // GAB multilayer factor

    // ---- Solubility: solid-liquid EQUILIBRIUM, c_sat(T) -----------
    // Optional `solubility { coefficients (a b c...); dHcryst X; }` block on a
    // crystallising SOLUTE.  Saturation concentration c_sat(T) = Σ a_i·(T-273.15)^i
    // in kg solute / kg solvent (assumes the usual solvent, water).  EQUILIBRIUM
    // data (like the sorption isotherm), used by the crystalliser's yield --- the
    // crystallisation KINETICS (k_n, k_g) are separate, in constant/crystallisation.
    bool   hasSolubility() const { return !solubilityCoeffs_.empty(); }
    scalar c_sat(scalar T_K) const;            // kg solute / kg solvent
    scalar dHcryst() const { return dHcryst_; } // J/mol released on crystallising
    // Provenance of dHcryst: "" = unstated, "asserted"/"disabled" = a DECLARED
    // simplification (an intentional value, e.g. 0, that is NOT measured -- the
    // crystalliser announces it so a false zero cannot pass as chemistry).
    const std::string& dHcrystOrigin() const { return dHcrystOrigin_; }

    // ---- Electrolyte: salt dissociation map (electrolyte activity) -----------
    // The salt's cation/anion are DERIVED from its `dissociatesTo` block (the old
    // `electrolyte { cation; anion; }` input is gone); the ion names resolve in
    // species/<name>.dat + parameters/Pitzer/.  Intrinsic salt chemistry,
    // declared once -- the electrolyte ActivityModel (pitzer) reads it.
    // ---- The component -> aqueous-species bridge (TYPED at load) ----------
    //  From the record's `aqueousMapping ( { species X; nu n; } ... )`, or its
    //  legacy `dissociatesTo { X n; }` converted at load.  NEVER inferred from
    //  the name -- a component with neither block has NO aqueous mapping, and
    //  a unit that needs one refuses by name (AqueousChemistry::singleMaster).
    bool hasAqueousMapping() const { return !aqueousMapping_.empty(); }
    const std::vector<SpeciesStoich>& aqueousMapping() const
    { return aqueousMapping_; }

    // Aqueous-speciation FACT (see the .cpp parse note): "none" = curated
    // non-participant; "<setName>" = its canonical equilibrium set; when
    // !aqueousSpeciationDeclared() the fact is UNKNOWN (absence-tolerant in
    // molecular systems, refused by the classifier in electrolyte ones).
    bool aqueousSpeciationDeclared() const { return aqueousSpeciationDeclared_; }
    const std::string& aqueousSpeciation() const { return aqueousSpeciation_; }

    // `noncondensable true;` -- a PERMANENT gas: above its critical
    // temperature at any condition the case describes, so it has no pure
    // liquid to reference and cannot be a member of a liquid mixture priced
    // on the Lewis-Randall (Raoult) basis.  Its dissolution is Henry's law,
    // which in the reactive shape is its gas-liquid record.  The fact was
    // curated on N2/O2/CO2 and read by the GUI catalogue long before the
    // property builder consulted it (2026-07-27).
    bool   isNoncondensable() const { return noncondensable_; }

    bool   hasElectrolyteSpec()  const { return hasElec_; }
    const std::string& electrolyteCation() const { return elecCation_; }
    const std::string& electrolyteAnion()  const { return elecAnion_; }
    scalar relativePermittivity() const { return relPermittivity_; }  // 0 if absent

    // ---- Transport: Fuller diffusion volume -----------------------
    // Σv, the sum of atomic diffusion increments used by the Fuller-
    // Schettler-Giddings binary gas diffusivity (e.g. N2 = 18.5, H2O = 13.1).
    // Optional top-level `diffusionVolume <Σv>;` in the.dat.  Zero if absent.
    scalar diffusionVolume()    const { return diffusionVolume_; }
    bool   hasDiffusionVolume() const { return diffusionVolume_ > 0.0; }

    // ---- Transport: Lennard-Jones (12-6) force constants (2026-09-06) ----
    // The record's `lennardJones { sigma [0 1 0 0 0] <m>; epsOverK <K> K;
    // provenance { sigma { origin; method; } epsOverK { origin; method; }
    // source "..."; licence publicDomain; } }` block, read by the
    // Chapman-Enskog gas viscosity (and, through it, the modified Eucken
    // conductivity).  sigma is stored in METRES -- the record writes the
    // bracket form because angstrom is not a named unit in core/Units.cpp --
    // and epsilon/k in kelvin.  The two values carry their OWN origins
    // (Svehla 1962 fits sigma and eps/k by separately coded methods); a
    // reader that announces an estimate asks per value.  Absent block: both
    // zero, `hasLennardJones()` false, and a model that needs them REFUSES
    // by name (never a default sigma).  A PARTIAL block refuses at load.
    scalar ljSigma()            const { return ljSigma_; }     // m
    scalar ljEpsOverK()         const { return ljEpsK_; }      // K
    bool   hasLennardJones()    const { return ljSigma_ > 0.0 && ljEpsK_ > 0.0; }
    Origin ljSigmaOrigin()      const { return ljSigmaOrigin_; }
    Origin ljEpsOverKOrigin()   const { return ljEpsKOrigin_; }
    const std::string& ljSigmaMethod()    const { return ljSigmaMethod_; }
    const std::string& ljEpsOverKMethod() const { return ljEpsKMethod_; }
    const std::string& ljSource()         const { return ljSource_; }
    const std::string& ljLicence()        const { return ljLicence_; }

    // ---- Transport: liquid-viscosity parameters -------------------
    // Optional `liquidViscosity { andrade { A; B; } vogel { A; B; C; } }`
    // block on the.dat.  The selected liquid-viscosity model (Andrade /
    // Vogel) reads its OWN named sub-block from here; the parameters are
    // FITTED per component.  The whole block is exposed raw so each model
    // picks what it needs (and so a new model can be added without touching
    // Component).
    bool           hasLiquidViscosity()   const { return liquidViscDict_ != nullptr; }
    const DictPtr& liquidViscosityDict()  const { return liquidViscDict_; }

    // ---- Transport: liquid thermal conductivity -------------------
    //  The SAME shape as the viscosity block above, and added for the same
    //  reason it was: a correlation whose parameters are FITTED per component
    //  cannot live in the package-level model, and the package-level model is
    //  where the CHOICE belongs.  SatoRiedel needs none of this -- it is
    //  predictive from MW, Tb and Tc -- which is why the block did not exist
    //  until a measured form (ChemSep's eqno 16, 420 of 431 records) arrived
    //  to need it.  Exposed raw so the next model needs no change here.
    bool           hasSurfaceTension()    const { return surfaceTensionDict_ != nullptr; }
    const DictPtr& surfaceTensionDict()   const { return surfaceTensionDict_; }
    bool           hasLiquidConductivity()   const { return liquidCondDict_ != nullptr; }
    const DictPtr& liquidConductivityDict()  const { return liquidCondDict_; }

    // ---- Transport: Wilke-Chang association factor ----------------
    // φ for the liquid-diffusivity Wilke-Chang correlation when this
    // component is the SOLVENT (water 2.6, methanol 1.9, ethanol 1.5,
    // unassociated 1.0).  Optional top-level `associationFactor <φ>;`;
    // defaults to 1.0 (unassociated).
    scalar associationFactor() const { return associationFactor_; }
    //  False when the record writes none and the 1.0 above is the default
    //  (printed by the resolved view as such, C398 slice (d); record debt).
    bool   associationFactorStated() const { return associationFactorStated_; }

    // ---- Role flag ------------------------------------------------
    // Selects which VLE machinery the thermo package applies to this
    // component when computing K-values:
    //
    //   "volatile"     (default)  K_i = gamma_i * P^sat_i / (phi_i * P)
    //   "solute"                  K_i = H_i(T) / P    when a HenrysLaw
    //                             entry exists for (this, solvent); else
    //                             falls back to the "volatile" path
    //   "nonvolatile"             K_i = 0  identically (NaCl, glucose, MgSO4)
    //   "gasOnly"                 GAS-ONLY (DEV.md 4c C458, renamed from
    //                             `radical` 2026-11-21): the species is
    //                             physically gas-only at the conditions a
    //                             process unit reaches -- a free radical
    //                             (odd electron count), a free atom, a short
    //                             listed set of biradicals (OH, H, O, CH2).
    //                             It stays in the vapour in every phase
    //                             split, a non-condensable (K =
    //                             ThermoPackage::kNoLiquidK), and a state
    //                             with no vapour to hold it is REFUSED by
    //                             name (ThermoPackage::refuseGasOnlyWithoutVapour).
    //                             `role radical;` is read as an old synonym
    //                             and announced once.
    //   "gasData"                 a CLOSED-SHELL molecule of the gas-species
    //                             table (S8, AlCl3, SiF4): ideal-gas data
    //                             only, NO liquid model.  Legal in every
    //                             computation that asks no liquid property
    //                             (a gas reactor); a K, a liquid fugacity or a
    //                             liquid enthalpy is REFUSED by name
    //                             (Component::refuseNoLiquidModel).
    //
    // Legacy compat: a.dat with `nonvolatile true;` and no `role` keyword
    // is mapped to role = "nonvolatile".  When both are present, an
    // explicit `role` takes precedence.
    const std::string& role() const { return role_; }
    //  THE ONE HOME of "is this species gas-only?" (C458).  The fact is the
    //  RECORD's `role radical;`, which the gas-species importer writes on
    //  every table record, so it travels with the record into a sealed or
    //  held case copy, where the home it was resolved from is no longer
    //  known.  Every K-value site and every no-vapour refusal reads THIS.
    bool isGasOnly() const { return role_ == "gasOnly"; }
    //  A table molecule that carries NO liquid model (role gasData and no
    //  vaporPressure block): the refusal home asks this (C458 slice 2).
    bool hasNoLiquidModel() const { return role_ == "gasData" && !vp_; }
    bool isGasData() const { return role_ == "gasData"; }
    //  THE ONE HOME of the refusal: `asked` is what the caller needed (a
    //  K-value, a liquid fugacity, a liquid enthalpy).  Names the species,
    //  the unit being solved (when one is) and the record that would serve.
    [[noreturn]] void refuseNoLiquidModel(const std::string& asked) const;

    // ---- Ebulioscopic / cryoscopic --------------------------------
    // Solvent-only properties: the molal boiling-point elevation constant
    //     K_b [K·kg/mol]   ΔT = K_b · m   for a dilute non-volatile solute,
    // and the molal freezing-point depression constant K_f.  Both default
    // to zero when the.dat does not declare them.  Pure-component datum,
    // independent of the dissolved species.
    //  K_b IS A DERIVATIVE, and since 2026-08-05 it is computed, not stored
    //  (Vitor's ruling on AR3).  For a dilute ideal solution the molal
    //  boiling-point elevation constant is DEFINED by
    //
    //        K_b = R * Tb^2 * M / dHvap(Tb)
    //
    //  and this record already declares all three inputs.  Storing K_b
    //  beside them was the arity sin in its textbook form -- and the copies
    //  HAD drifted: water.dat carried the rounded 0.512 against 0.512942
    //  from its own Tb/MW/HvapTb, 0.18 % apart, feeding straight into every
    //  evaporator's BPE.  `anchors{}` said so in a comment ("K_b is a
    //  stored derivative ... not written in new files") and nothing acted
    //  on it; a described contract is not a consolidated one.
    //
    //  A DECLARED K_b IS NOT DELETED -- it becomes what `anchors{}` always
    //  called it: a measured value that VALIDATES the derivation.  That is
    //  not a second home for the number, because it is never the answer;
    //  it is a cross-check, and the run announces the comparison.
    //  `K_b()` returns the derived value whenever the inputs exist.
    scalar K_b() const { return K_b_; }

    //  K_f IS DERIVED (2026-08-07), by the condition this comment set for
    //  itself one day earlier.
    //
    //  It was written on 2026-08-06 to say the opposite: the molal
    //  FREEZING-POINT DEPRESSION constant was parsed, exposed here, and
    //  consumed by NOTHING, while its twin K_b fed every evaporator's BPE --
    //  the parsed-and-never-read shape this project closed twice in two days
    //  (PolynomialCp's Tmin_/Tmax_, assigned and never compared;
    //  `reviewStatus`, sitting in a banner the parser discards).  A datum the
    //  engine reads and never uses is a promise the record makes and the
    //  engine breaks, so the STATUS was written down rather than the gap
    //  papered over.
    //
    //  THE PROMOTION HAPPENED BY THAT CONDITION, verbatim:
    //
    //        K_f = R * Tf^2 * M / dHfus(Tf)
    //
    //  exactly parallel to K_b.  When the old note was written, NO record in
    //  the tree declared a heat of fusion, and it said so and refused to
    //  supply 6.01 kJ/mol from memory -- a visible gap beats an invisible
    //  falsehood.  Its stated condition for promotion was "a record declaring
    //  `Hfus` with a primary citation, and a unit operation that needs
    //  freezing-point depression".  BOTH now hold: water.dat carries an
    //  IAPWS-cited `sublimation { Hfus 6008.0; }` and
    //  `triplePoint { T 273.16; }`, and SolidPhase's pure-crystal fugacity is
    //  the consumer.
    //
    //  So K_f follows K_b's shape: the DERIVATION is the value, the declared
    //  number becomes the validating anchor, and both are announced.  For
    //  water they differ by 0.39 % (1.8603 derived against 1.853 declared) --
    //  two independent primaries disagreeing, which is a finding and not an
    //  error, and the calorimetric datum is the one that wins.
    //
    //  A record with no Hfus keeps its declared K_f untouched: an absence
    //  must go on meaning what it meant.
    //
    //  ONE THING THE PROMOTION EXPOSED, worth carrying forward.  The gate
    //  guarding the old status was armed on THIS ACCESSOR -- it failed the
    //  day anything called `K_f()`.  Nothing ever did: SolidPhase consumes
    //  the INPUTS, `subHfus()` and `subTripleT()`, so the promotion walked
    //  straight past the trip-wire and `check_ebullioscopic` went on printing
    //  "K_f is REFERENCE-ONLY ... it cannot be derived" while the engine
    //  derived it.  A status guard armed on one of two routes guards neither.
    //  K_f's checks now live in `check_ice_freezing`, beside the phase that
    //  consumes it.
    scalar K_f() const { return K_f_; }

    //  The record's `solidPhases.<phase>.fusion` law (named-phases S2), or
    //  null.  The crystal's Gibbs energy is the liquid's minus dG_fus(T).
    bool hasFusionLaw() const { return static_cast<bool>(fusion_); }
    const FusionLaw& fusionLaw() const { return *fusion_; }
    const std::string& fusionPhase() const { return fusionPhase_; }

    //  The solid phase this record anchors to its DISSOLVED ions
    //  (`solidPhases.<phase>.calorimetric.dissolutionEnthalpy`, named-phases
    //  S4b), or null.  Null too when the record has a formation datum: the
    //  two routes to one solid do not coexist (settled-contracts.md).
    bool hasDissolutionAnchor() const { return static_cast<bool>(dissolution_); }
    const DissolutionAnchor& dissolutionAnchor() const { return *dissolution_; }

    //  The LIQUID's anchor: the record's sourced enthalpy from the liquid at
    //  1 bar to the IDEAL gas at 1 bar, 298.15 K
    //  (`standardThermochemistry { vaporisation { dH_298; } }`).  Without it
    //  the liquid is bridged by the Watson estimate (datumBridge298).
    bool   hasVaporisationDatum() const { return dHvap298_.has_value(); }
    scalar vaporisationDatum298() const;    // .cpp -- throws by name when absent

    //  The declared anchor, 0 if the record declares none, and whether K_b
    //  above came from the derivation or fell back to the anchor.  Both are
    //  for the glass-box report: a student must be able to see which.
    scalar K_b_anchor()  const { return K_b_anchor_;  }
    bool   K_b_derived() const { return K_b_derived_; }
    scalar K_f_anchor()  const { return K_f_anchor_;  }
    bool   K_f_derived() const { return K_f_derived_; }

    // ---- Review status (AP2, 2026-08-05) --------------------------
    //  A record's REVIEW STATE is a fact the engine must act on, so it
    //  lives in a PARSED field -- not in the banner comment.
    //
    //  67 records carried "PROPOSAL TIER -- UNVERIFIED" in a comment the
    //  parser discards, so the announce-or-refuse doctrine could never
    //  see it.  `interim_review_dossier.py` had already called
    //  `reviewStatus` the PREFERRED form and free-text markers "a legacy
    //  fallback" -- yet exactly ONE record used it and NO engine code
    //  read it.  Written, never consolidated.
    //
    //  `interim`  -- imported / unreviewed; announced on consumption.
    //  `reviewed` -- a human checked it against primary sources.
    //  ABSENT     -- unmarked.  That is the corpus default and it is NOT
    //                read as reviewed: an absence is not a claim either way.
    const std::string& reviewStatus() const { return reviewStatus_; }
    const std::string& reviewReason() const { return reviewReason_; }

    // ---- Enthalpy helpers ---------------------------------------------------
    // Reference state: pure liquid at Tref.
    // H_liq(T)  = ∫_{Tref}^T Cp_liq(T') dT'
    // H_vap(T)  = H_liq(T) + ΔHvap(T)
    //
    // Latent heat ΔHvap(T) is obtained from the Watson correlation
    //     ΔHvap(T) = HvapTb · ((Tc - T)/(Tc - Tb))^0.38
    // which requires Tc, Tb and HvapTb to be supplied in the.dat file.  It is
    // the RECORD'S correlation, to the real saturated vapour; a unit that
    // closes a balance against streams reads `ThermoPackage::latentHeat`, the
    // difference of the enthalpies the streams carry (W1c, 2026-12-19).

    //  A component with NO liquidHeatCapacity used to REFUSE here, while
    //  `ThermoPackage::speciesPhaseEnthalpy` answered the identical question
    //  with an ANNOUNCED Watson-slope fallback -- the same component and the
    //  same missing datum getting two different behaviours in one run, which
    //  is the arity defect one layer up from a value with two homes.  Both
    //  legs now take that fallback, `Cp_ig` integrated and the latent heat
    //  subtracted, announced once per component.
    //
    //  IT DOES NOT APPLY TO A NONVOLATILE, and that guard is not a detail:
    //  routing a dissolved salt's enthalpy through the ideal-gas reference is
    //  forbidden outright (settled 2026-06-29).  A nonvolatile, or a record
    //  with no ideal-gas Cp either, keeps the refusal it always had.
    //
    //  THE DECISION HAS ONE HOME, and it is the function below (DEV.md 4c
    //  C162).  The FORMATION leg used to announce the fallback for a
    //  nonvolatile and price it anyway while this leg refused -- the same
    //  defect as above, the other way round, on the leg the energy report and
    //  every `priceState` unit price on.  Both legs now ask
    //  `requireWatsonSlopeLiquidFallback` first; it returns when the fallback
    //  is admissible and THROWS the refusal when it is not.  `leg` names the
    //  caller's leg in the message ("sensible" / "formation-datum"), so a
    //  reader can tell which surface refused.
    void   requireWatsonSlopeLiquidFallback(const char* leg) const;
    //  C458: true for a gas-only species, whose liquid trace is priced on its
    //  ideal-gas leg (announced once); asked by every liquid leg first.
    bool   gasOnlyLiquidLeg(const char* leg) const;
    scalar Hliq_pure   (scalar T_K, scalar Tref_K = 298.15) const;
    scalar Hvap_pure   (scalar T_K, scalar Tref_K = 298.15) const;
    scalar Hvap_latent (scalar T_K) const;

    //  THE BRIDGE FROM THE LIQUID TO THE DATUM'S OWN VAPOUR (DEV.md 4c C201
    //  item 1).  `Hvap_latent` is the CALORIMETRIC latent heat, to the real
    //  vapour; the formation datum is the ideal-gas MONOMER.  For a gas with
    //  a curated vapour dimerisation (chemistry/ `vapourDimerisation`) the
    //  heat to the monomer is DERIVED at 298.15 K: Hvap_latent + xi*(-dH_dim),
    //  xi the dimers per mole vaporised in the saturated vapour.  `pRefPa` is
    //  the pressure the liquid is in equilibrium with AS MONOMER (pM, not
    //  Psat) -- the Gibbs term of the entropy leg.  A component with no
    //  declared association returns Hvap_latent(298.15) and Psat unchanged
    //  (byte-identical).  Announced once per run when the derivation is used.
    //  A record with a vaporisation datum answers THAT (already to the ideal
    //  gas) and never calls `Hvap_latent` -- the lock is not re-entered.
    struct DatumBridge298 { scalar H = 0.0; scalar pRefPa = 0.0; bool associated = false; };
    const DatumBridge298& datumBridge298() const;


    // ---- Absolute (ideal-gas) thermo at T -- Gibbs reactor consumers --------
    //   h_pure_ig(T)  = Hf298 + ∫_{298.15}^{T} cp_ig(T') dT'             [J/mol]
    //   s_pure_ig(T)  = S298  + ∫_{298.15}^{T} cp_ig(T')/T' dT'      [J/(mol·K)]
    //   g_pure_ig(T)  = h_pure_ig(T) − T · s_pure_ig(T)                  [J/mol]
    // Pressure dependence is the ideal-gas RT ln(P/P°) term, applied at the
    // call site rather than inside the Component so the convention stays
    // explicit.  Throws if hasGibbsData() == false or if cpGas_ is absent.
    scalar h_pure_ig(scalar T_K) const;
    scalar s_pure_ig(scalar T_K) const;
    scalar g_pure_ig(scalar T_K) const;
    //  g = h - T s with h = h_pure_ig(T) already in hand (a caller that needs both
    //  h and g at one T): g_pure_ig's own expression, in one place.
    scalar gibbsFromH_ig(scalar T_K, scalar h_pure_ig_T) const;

    // ---- Declared elemental composition (optional; validated at read) -------
    //  For a substance WITHOUT a single molecular formula (assay cut,
    //  polymer, mixture): basis massFraction (kg/kg + a MANDATORY
    //  unaccountedMassFraction, even when zero) or formulaUnit (atomCounts
    //  whose Sum n*AW must reproduce MW).  Parsed + refused loudly in
    //  readFromDict -- the resolver receives only validated data.
    struct ElementalDeclaration
    {
        enum class Basis { none, massFraction, formulaUnit };
        Basis                         basis = Basis::none;
        std::map<std::string, scalar> massFractions;   // kg/kg
        scalar                        unaccountedMassFraction = 0.0;
        std::map<std::string, scalar> atomCounts;      // per formula unit
    };
    bool hasElementalDeclaration() const
    { return elementalDecl_.basis != ElementalDeclaration::Basis::none; }
    const ElementalDeclaration& elementalDeclaration() const
    { return elementalDecl_; }

    // ---- Per-value provenance (the keystone) --------------------------------
    // Parsed from the .dat `provenance {}` block.  DATA/VALIDATION boundary
    // ONLY — NEVER read from a value accessor / phase / K-value / flash (THE
    // ONE RULE).  Used by the curation tools + the result-JSON emitter.
    bool hasProvenance() const { return !provenanceMap_.empty(); }
    const std::map<std::string, OriginInfo>& provenance() const { return provenanceMap_; }
    OriginInfo provenanceFor(const std::string& field) const   // never throws
    {
        auto it = provenanceMap_.find(field);
        return it == provenanceMap_.end() ? OriginInfo{} : it->second;
    }

    // Per-method molecular group decomposition, from the optional `groups {
    // joback ( {group; count;} ... ); unifac ( ... ); }` block.  Method-keyed
    // because Joback groups != UNIFAC groups.  It is the RECIPE a group-
    // contribution estimator / UNIFAC consumes (so the decomposition lives ONCE
    // with the compound, not re-typed per case).  Empty if the .dat omits it.
    // UNIQUAC structural parameters (van der Waals r, q) -- intrinsic, glass-box.
    scalar rUniquac()  const { return rUq_; }
    scalar qUniquac()  const { return qUq_; }
    bool   hasUniquac() const { return rUq_ > 0.0 && qUq_ > 0.0; }

    // PC-SAFT segment parameters (intrinsic, glass-box): segment number m,
    // segment diameter sigma [Angstrom], segment energy epsilon/k [K].  ONE
    // home in the component's `pcsaft { m; sigma; epsilonK; }` block.
    scalar pcsaftM()     const { return pcM_; }
    scalar pcsaftSigma() const { return pcSigma_; }   // Angstrom
    scalar pcsaftEpsK()  const { return pcEpsK_; }
    bool   hasPcsaft()   const { return pcM_ > 0.0 && pcSigma_ > 0.0
                                     && pcEpsK_ > 0.0; }

    // PC-SAFT association (Wertheim TPT1, approved 2026-08-02): the site
    // scheme NAME (Huang-Radosz vocabulary: 2B, 4C), the association energy
    // eps^AB/k [K] and the association volume kappa^AB [-].  All three live
    // together in the same `pcsaft {}` block; a PARTIAL trio refuses at load
    // (see the parse).  An empty scheme means non-associating -- exactly the
    // pre-association behaviour.
    const std::string& pcsaftAssocScheme() const { return pcAssocScheme_; }
    scalar pcsaftEpsABK()  const { return pcEpsAB_; }
    scalar pcsaftKappaAB() const { return pcKappaAB_; }
    bool   hasPcsaftAssociation() const { return !pcAssocScheme_.empty(); }

    // THE MATHIAS-COPEMAN alpha function of a cubic EoS (C408 slice 0): three
    // constants FITTED BY CURATION to this record's own vapour-pressure law,
    // stored here per cubic (`cubicAlpha { SRK { ... } PengRobinson { ... } }`).
    // Absent = the cubic runs Soave/PR78 as before; the selector
    // `alphaFunction MathiasCopeman;` on a case refuses a component without
    // the block, naming bin/curate/fit_alpha_function.py.
    struct CubicAlphaFit
    {
        std::string form;          // "MathiasCopeman"
        scalar c1 = 0.0, c2 = 0.0, c3 = 0.0;
        scalar Tlow = 0.0, Thigh = 0.0;   // the window it was fitted over [K]
    };
    const CubicAlphaFit* cubicAlphaFit(const std::string& cubic) const
    {
        auto it = cubicAlpha_.find(cubic);
        return it == cubicAlpha_.end() ? nullptr : &it->second;
    }

    // COSMO-SAC surface data (intrinsic).  A component may carry SEVERAL named
    // parameter SETS (unlike Joback's single set) -- one per source/variant --
    // in its `cosmo { <setName> { variant; source; area; volume; sigmaProfile (…); } }`
    // block; the case's `activityModel { model cosmoSAC; source <setName>; }` picks one.
    struct CosmoSet
    {
        std::string model;                // e.g. COSMOSAC (the family)
        std::string variant;              // e.g. 2002 -> which constants
        std::string source;               // provenance (databank + primary)
        std::string protocol;             // how the profile was built (checked against the variant)
        scalar area   = 0.0;              // cavity surface area [A^2]
        scalar volume = 0.0;              // cavity volume [A^3]
        std::vector<scalar> sigmaProfile; // p(sigma) [A^2 per bin] on the model grid
    };
    std::vector<std::string> cosmoSetNames() const;
    bool hasCosmoSet(const std::string& name) const { return cosmoSets_.count(name) > 0; }
    const CosmoSet& cosmoSet(const std::string& name) const;   // throws if absent
    // The lone set's name when exactly one is declared (the natural default); "" otherwise.
    std::string defaultCosmoSet() const
    { return cosmoSets_.size() == 1 ? cosmoSets_.begin()->first : std::string(); }

    bool hasGroups(const std::string& method) const { return groups_.count(method) > 0; }
    const std::vector<std::pair<std::string, int>>& groupsFor(const std::string& method) const
    {
        static const std::vector<std::pair<std::string, int>> empty;
        auto it = groups_.find(method);
        return it == groups_.end() ? empty : it->second;
    }
    std::vector<std::string> groupMethods() const   // which methods carry a decomposition
    {
        std::vector<std::string> m;
        for (const auto& kv : groups_) m.push_back(kv.first);
        return m;
    }

private:
    //  Refuses when the formation datum is NOT on the ideal-gas rung; `fn` is
    //  the caller's name, so the message says which surface was asked for.
    void requireIdealGasRung(const char* fn) const;

    std::string name_, formula_, cas_;
    std::vector<std::string> aliases_;   // friendly aliases (C4H10 for nButane, ...)
    scalar      MW_      = 0.0;
    scalar      Tc_      = 0.0;
    scalar      Pc_      = 0.0;
    scalar      omega_   = 0.0;
    bool        hasOmega_ = false;
    scalar      Tb_      = 0.0;
    scalar      Hvap_Tb_ = 0.0;
    mutable CacheGuard     bridgeGuard_;               // datumBridge298 is read by parallel Jacobians
    mutable bool           bridgeResolved_ = false;   // datumBridge298 cache
    mutable DatumBridge298 bridge_;
    scalar      K_b_anchor_ = 0.0;   // declared value, kept as a cross-check
    scalar      K_f_anchor_  = 0.0;  // ditto for the cryoscopic twin
    bool        K_f_derived_ = false;
    std::shared_ptr<const FusionLaw> fusion_;   // solidPhases.<p>.fusion
    std::string fusionPhase_;
    std::shared_ptr<const DissolutionAnchor> dissolution_;  // solidPhases.<p>, to the ions
    bool        K_b_derived_ = false; // true when K_b_ came from R Tb^2 M / dHvap
    std::string reviewStatus_;        // interim | reviewed | (absent = unmarked)
    bool   hansenSet_ = false;        // the `hansen {}` trio, all or none
    scalar hansenD_ = 0, hansenP_ = 0, hansenH_ = 0;   // Pa^0.5
    scalar hansenTref_ = 0;           // K, required beside the trio
    scalar hansenR0_ = 0;             // Pa^0.5, a solute's radius; 0 = none
    std::string reviewReason_;
    scalar      Vliq_    = 0.0;
    bool        predictedFormation_ = false;     // `standardThermochemistry { origin predictive; }`
    bool        assumedEnthalpyDatum_ = false;   // `assumedEnthalpyDatum pureLiquid;`
    std::vector<scalar> rhoLawCoeffs_;   // liquidDensity law, kg/m3 = sum c_i T^i
    scalar      rhoLawTlo_ = 0.0, rhoLawThi_ = 0.0;
    scalar      VliqT_   = 298.15;   // K, the datum's temperature (C378)
    bool        hasVliqT_ = false;
    scalar      solPar_  = 0.0;   // published Hildebrand delta [Pa^0.5]
    DictPtr     liquidCondDict_;  // liquidThermalConductivity{} block, raw
    //  THE gas leg of the standard-state enthalpy and entropy: Hf298 + int Cp dT,
    //  S298 + int Cp/T dT, on the ideal-gas heat capacity.  h_formation(T, "gas"),
    //  s_formation(T, "gas") and h_pure_ig / s_pure_ig all take it from here.
    scalar gasLegH_(scalar T) const;
    scalar gasLegS_(scalar T) const;
    scalar      Hf298_   = 0.0;
    std::optional<scalar> S298_;          // the declared rung's s_298; empty = the record states none
    bool        hasGibbsData_ = false;
    std::string naturalPhase_ = "gas";   // gas | liquid | solid (default IG/NIST/JANAF)
    std::string refStateWord_ = "idealGas";   // the record's own word, verbatim
    std::map<std::string, Rung> rungs_;   // every standard state the record declares
    std::optional<scalar> dHvap298_;      // standardThermochemistry.vaporisation.dH_298 [J/mol]
    std::map<std::string, scalar> dHdissByPhase_;   // phase -> dH [J/mol]

    // Solute support
    scalar      nu_          = 1.0;       // van't Hoff factor for osmotic pressure
    bool        hasNu_       = false;     // ABSENT unless derived or written
    [[noreturn]] void refuseAbsentDissociation_() const;
    [[noreturn]] void refuseAbsentOmega_() const;

    // Role / category:  volatile (default), solute, nonvolatile, gasOnly, gasData.
    // Populated by readFromDict from either `role <word>;` directly or from
    // the legacy `nonvolatile true;` shortcut.
    std::string role_ = "volatile";
    //  The substance's own volatility (see volatilityClass()).  Empty ==
    //  UNKNOWN: absence is not a claim, and must never be read as
    //  "nonvolatile" -- that conflation is the defect this block exists to
    //  end.  The falsifying datum stays the canonical Tb_ -- one home.
    std::string volatilityClass_;
    bool        noncondensable_ = false;

    // Ebulioscopic / cryoscopic constants: solvent-only.
    scalar      K_b_ = 0.0;               // [K·kg/mol]
    scalar      K_f_ = 0.0;               // [K·kg/mol]

    // Solid phase: optional `solid { rho_p; k_v; }` block.
    bool        hasSolid_ = false;
    scalar      rho_p_    = 0.0;          // particle density [kg/m^3]
    scalar      k_v_      = 0.5235987756; // volume shape factor (sphere = π/6)
    bool        kvDeclared_ = false;      // k_v read from a record (else sphere, announced)

    // Sublimation reference state: optional `sublimation { tripleT; tripleP;
    // Hfus; Hsub; }` block (solid-vapour P-T anchor).  Absent => unaffected.
    bool        hasSublimation_ = false;
    scalar      subTripleT_ = 0.0;       // triple-point T [K]
    scalar      subTripleP_ = 0.0;       // triple-point P [Pa]
    scalar      subHfus_    = 0.0;       // enthalpy of fusion [J/mol]
    scalar      subHsub_    = 0.0;       // enthalpy of sublimation [J/mol]

    // Sorption isotherm: optional `sorption { Xm; C; K; }` block
    // (thermodynamic equilibrium ONLY; Xc is kinetics -> constant/dryingKinetics).
    bool        hasSorption_ = false;
    scalar      sorpXm_   = 0.0;          // GAB monolayer moisture [kg/kg]
    scalar      sorpC_    = 0.0;          // GAB energy constant [-]
    scalar      sorpK_    = 0.0;          // GAB multilayer factor [-]

    // Solubility: optional `solubility { coefficients (...); dHcryst; }`.
    std::vector<scalar> solubilityCoeffs_;   // c_sat(T) = Σ a_i (T-273.15)^i [kg/kg]
    scalar      dHcryst_  = 0.0;          // J/mol released on crystallising
    std::string dHcrystOrigin_;          // "asserted"/"disabled" = declared simplification

    bool        hasElec_  = false;       // salt carries an electrolyte{} block
    std::string elecCation_, elecAnion_; // ion names, derived from dissociatesTo
    std::vector<SpeciesStoich> aqueousMapping_;  // the typed bridge (see accessor)
    bool        aqueousSpeciationDeclared_ = false;  // fact present on record
    std::string aqueousSpeciation_;                  // "none" | <setName>
    scalar      relPermittivity_ = 0.0;  // dielectric constant (mixed-solvent eNRTL)

    // Transport: Fuller diffusion volume Σv; 0 if not declared.
    scalar      diffusionVolume_ = 0.0;

    // Transport: Lennard-Jones sigma [m] and eps/k [K]; 0 if not declared.
    // Per-value origin + method, and the block's source/licence words.
    scalar      ljSigma_ = 0.0;
    scalar      ljEpsK_  = 0.0;
    Origin      ljSigmaOrigin_ = Origin::unattributed;
    Origin      ljEpsKOrigin_  = Origin::unattributed;
    std::string ljSigmaMethod_, ljEpsKMethod_, ljSource_, ljLicence_;

    // Transport: liquid-viscosity parameters; raw block, null if absent.
    DictPtr     liquidViscDict_     = nullptr;
    DictPtr     surfaceTensionDict_ = nullptr;   // surfaceTension{} block, raw
    scalar      associationFactor_  = 1.0;     // Wilke-Chang φ (solvent)
    bool        associationFactorStated_ = false;

    std::unique_ptr<VaporPressureModel> vp_;
    void refuseMissingVaporPressure_() const;   // throws for a volatile component or a dissolved gas
    std::unique_ptr<HeatCapacityModel>  cpLiq_;
    std::unique_ptr<HeatCapacityModel>  cpGas_;
    // Optional `solidHeatCapacity {}` (same factory as liquid/gas Cp).  When
    // ABSENT, the solid enthalpy path falls back to Cp_liquid -- so every
    // legacy .dat is byte-identical; only a .dat that ADDS the block changes.
    std::unique_ptr<HeatCapacityModel>  cpSolid_;

    // Several named laws per property (C398 slice (b)): the parsed blocks,
    // the choice per property, and the record dictionary the transport
    // blocks are parsed from on request.
    mutable CacheGuard                               lawsGuard_;   // recordLaws() parses lazily
    mutable std::map<std::string, recordLaws::Block> laws_;
    mutable std::map<std::string, std::string>       lawsError_;
    std::map<std::string, LawChoice>                 lawChoice_;
    //  The state a law object's first-use hook reads (CV-05/07, CN-06): the
    //  record's home, its provenance and the deferred announcements.  Shared
    //  by pointer, because a Component moves and a hook outlives the move.
    struct RecordSelf
    {
        std::string home;
        std::map<std::string, OriginInfo> prov;
        std::map<std::string, DictPtr>    deferred;
        std::shared_ptr<std::string> pkg = std::make_shared<std::string>();   // its package's identity (CV-20, CV-26)
    };
    std::shared_ptr<RecordSelf> self_ = std::make_shared<RecordSelf>();
    //  The first-use hook of a law object: it receives the object itself.
    template <class Model>
    std::function<void(const Model&)> firstUse_(const std::string& property, std::size_t lawIndex) const;
    void buildVP_(std::size_t lawIndex);
    void readCpBlock_(const std::string& key, const DictPtr& d);   // one heat-capacity block (C398 SB-02)
    void readDissolutionAnchor_(const DictPtr& d);
    void readVaporisationDatum_(const DictPtr& v);
    void buildCp_(const std::string& property, std::size_t lawIndex);
    void refreshTables_(const std::string& property, recordLaws::Block& blk) const;   // C398 TG-06
    void requireViscosityTableSources_() const;                                       // C398 TG-14

    // Per-value provenance, parsed-if-present (side-channel; never the hot path).
    std::map<std::string, OriginInfo> provenanceMap_;
    ElementalDeclaration elementalDecl_;
    std::map<std::string, std::vector<std::pair<std::string, int>>> groups_;

    // UNIQUAC van der Waals structural parameters (intrinsic; `uniquac { r; q; }`).
    // 0 when absent -> the case must supply them, else UNIQUAC throws.
    scalar rUq_ = 0.0;
    scalar qUq_ = 0.0;
    scalar pcM_ = 0.0, pcSigma_ = 0.0, pcEpsK_ = 0.0;   // PC-SAFT segment params
    std::string pcAssocScheme_;                          // "" = non-associating
    scalar pcEpsAB_ = 0.0, pcKappaAB_ = 0.0;             // PC-SAFT association
    std::map<std::string, CubicAlphaFit> cubicAlpha_;    // by cubic name

    // COSMO-SAC surface data (intrinsic): named parameter sets by set name.
    std::map<std::string, CosmoSet> cosmoSets_;
};

} // namespace Choupo
