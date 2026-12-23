/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  aqueousCaloric -- THE ONE HOME for the caloric state of an aqueous
  electrolyte solution (C661 slice A1; docs/design/c661-a1-theory.tex,
  sec:aqueous-caloric).  Modelled on liquidProperty::evaluate
  (LiquidPropertyDoor.H): one door, a result that names its terms and its
  sources, and a refusal by name where the surface is not defined.

  What it prices, on the aqueous species j of the liquid (the solvent water w
  and the dissolved ions), on the hypothetical ideal 1 mol/kg, 1 bar standard
  state with H+(aq) = 0 (the convention cancels on an electroneutral basis):

      G = n_w [g*_w(T) + RT ln a_w] + sum_j n_j [g°_j(T) + RT ln(m_j gamma_j)]
      H = the enthalpy the package prices (H_liquid_formation), READ, never
          recomputed here
      S = (H - G) / T

  ln a_w and gamma_j come from the case's activity model -- the SAME surface
  the phase equilibrium used -- so the entropy is the partner of the state the
  flash solved.  The heat of dilution L that H may omit is printed as the
  Gibbs-Helmholtz residual (terms.omittedL), never silently added.  On a
  reactive package whose activity model supplies the temperature derivative
  of its own excess Gibbs energy for every interaction (AqueousActivity::
  heatOfMixing; X2, extendedUNIQUAC), H already carries L, said in the run
  log, and omittedL is the residual between the two.

  ELIGIBILITY.  The door prices only where every condition holds; otherwise
  it answers the named refusal and prices nothing:
    R1  the liquid is not a water-solvent electrolyte solution, or a solute is
        not ion-priced (a molecular co-solute on a pure-liquid datum, an ion
        with no aqueous entropy datum): the caller keeps its own path.
    R2  a MOLECULAR package with a lumped salt (gammaPhi; the flash counts the
        salt as ONE particle and the salt has no enthalpy datum).
    R3  Davies activity (the solver sets a_w with phi = 1, not the Gibbs-Duhem
        partner of ln gamma_Davies: its equilibrium is no minimum of any G).
    R4  x_solvent below the C631 reaction-heat bound (H steps there; S would
        inherit a step).
    R5  a charged aqueous-species basis, |sum z n| / sum |z| n > 1e-6 (H and S would then
        depend on the H+ convention).
    R6  OlssonNaOH: no ln-gamma accessor on ONE excess-Gibbs surface (its
        water activity and its enthalpy are separate fitted correlations;
        architect's decision 2026-12-09: refused, not implemented).
  Today (A1) the door is called only where S_liquid_formation refused before;
  where S was priced it is not consulted, so those values do not move.

  THE MULTI-SPECIES AQUEOUS-SPECIES BASIS (C661 A1b; sec:aqueous-caloric-speciated).  On
  a REACTIVE package whose solutes are all ion-priced (ion components, neutral
  masters, strong titrants) and whose activity model carries its own osmotic
  coefficient (pitzerHMW), j runs over the species of the package's OWN plain
  speciation -- the solve the heat of the aqueous reactions in H was priced
  on.  A master's g°_j comes from its species record (hfAq, sAq, cpAq); a
  derived species' from its masters and the K(T) the solver used,
  g° = sum nu g°_m + nu_w g*_w - RT ln K, so every formation's affinity is
  zero in this G exactly where the solver's mass action holds (I2, printed as
  terms.maxAffinity; a warning above affinityTolerance).  n_w is the
  element-true free water; ln gamma_j and phi are ONE evaluate of the solver's
  activity object at the solved state.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cmath>
#include <map>
#include <optional>
#include <string>
#include <vector>

namespace Choupo {

class ThermoPackage;

namespace electrolyte {
class  AqueousActivity;
struct IonState;
struct SpeciationReaction;
struct SpeciationResult;
}

namespace aqueousCaloric {

enum class Refusal
{
    none,
    notIonPriced,          // R1
    lumpedMolecularSalt,   // R2
    davies,                // R3
    belowSolventBound,     // R4
    chargedBasis,          // R5
    noLnGammaAccessor      // R6 (OlssonNaOH)
};

//  "R1_NOT_ION_PRICED", ... -- the stable word a refusal is printed under.
const char* code(Refusal r);

//  The relative charge bound of R5.
constexpr scalar chargeTolerance = 1.0e-6;

//  The affinity bound of I2 (|A/RT| per formation at the solved state).
constexpr scalar affinityTolerance = 1.0e-6;

//  Per mole of liquid [J/mol, J/(mol K)].  G = H - T S exactly; the split
//  is what a reader sees.
struct Terms
{
    scalar standardH = 0.0;   // solutes' standard part, sum n_j h°_j
    scalar standardS = 0.0;   // solutes' standard part, sum n_j s°_j
    scalar solventS  = 0.0;   // n_w s*_w (pure liquid water)
    scalar mixingS   = 0.0;   // -R [sum n_j ln m_j - n_w M_w sum m_j] (ideal dilute)
    scalar excessG   = 0.0;   // RT [sum n_j ln gamma_j + n_w (ln a_w + M_w sum m_j)]
    scalar relativeH = 0.0;   // H - n_w h*_w - sum n_j h°_j: the L the package prices
    scalar pressureH = 0.0;   // A3 (solutes' pressure leg); 0 in A1
    scalar pressureS = 0.0;   // A3; 0 in A1
    scalar omittedL  = 0.0;   // -T^2 d(G/T)/dT - H on the SOLUTION part (the
                              // water record's own residual, solventGH, taken
                              // out): the heat of dilution H lacks
    scalar solventGH = 0.0;   // n_w [-T^2 d(g*_w/T)/dT - h*_w]: the pure-water
                              // record's h and s are not an exact
                              // Gibbs-Helmholtz pair (a datum finding, printed)
    //  The multi-species aqueous-species basis only (C661 A1b); 0 on the single-salt path.
    scalar maxAffinity = 0.0; // I2: max |A/RT| over the formations present
    scalar affinityG   = 0.0; // sum n_j A_j [J/mol liquid]: G(species) - G(equilibrium)
    scalar trueCharge  = 0.0; // I4: |sum z m| / sum |z| m on the solved species
    scalar freeWater   = 0.0; // n_w^free: the solvent less the water bound by reaction progress
    std::size_t reactions = 0;// formations judged by I2
    std::size_t species   = 0;// aqueous species priced
};

struct AqueousState
{
    bool                     priced = false;
    bool                     saltFree = false;  // an electrolyte package's liquid
                                                // that carries no salt: the
                                                // molecular frame is exact there
    scalar                   G = 0.0, H = 0.0, S = 0.0;
    Terms                    terms;
    std::vector<std::string> sources;
    Refusal                  refusal = Refusal::none;
    std::string              reason;            // the sentence, naming the cause
};

//  ---- THE CORE (pure; no package) --------------------------------------
struct Species
{
    std::string name;
    scalar      n = 0.0;         // amount [mol]
    scalar      z = 0.0;         // charge
    scalar      lnGamma = 0.0;   // molality-scale activity coefficient
};

struct Solution
{
    scalar               nWater = 0.0;     // [mol]
    scalar               MwKg = 18.01528e-3;
    scalar               lnAw = 0.0;
    scalar               gWaterStar = 0.0; // g*_w(T) of pure liquid water [J/mol]
    scalar               standardG = 0.0;  // sum n_j g°_j(T) [J] (any granularity)
    std::vector<Species> species;
};

//  G of the amounts [J].  Throws when nWater <= 0 or a species has n < 0.
scalar gibbs(const Solution& s, scalar T);

//  |sum z n| / sum |z| n  (0 for an all-neutral set).
scalar relativeCharge(const std::vector<Species>& sp);

//  Gibbs-Duhem residual of a (ln a_w, ln gamma) pair along a direction of
//  composition: n_w d ln a_w + sum n_j d ln(m_j gamma_j), central difference,
//  divided by sum n_j |d ln m_j|.  `at(t)` returns the solution at the
//  perturbed composition (nWater held).  I1 of the design.
template <class F>
scalar gibbsDuhemResidual(const Solution& base, F at, scalar h);

//  ---- THE ACCESSOR FOR A MULTI-ION MODEL (PitzerHMW) -------------------
//  ln gamma_j per species of `st` and the osmotic coefficient phi, read from
//  the model's ONE evaluate() (gammaNamed + osmotic, the same virial set).
//  nullopt when the model supplies no osmotic coefficient (Davies: the
//  solver then takes phi = 1, refusal R3).
struct LnGammaPhi
{
    std::vector<scalar> lnGamma;
    scalar              phi = 1.0;
    scalar              lnAw = 0.0;   // -M_w phi sum m_j
};
std::optional<LnGammaPhi> lnGammaAndPhi(const electrolyte::AqueousActivity& model,
                                        const electrolyte::IonState& st, scalar T,
                                        scalar MwKg = 18.01528e-3);

//  I2: the affinity of every network reaction at a solved speciation,
//  A/RT = ln K(T) - [ln a_species - sum nu ln a_master - nu_w ln a_w], with
//  every ln a from the door's accessor (not the solver's).  Keyed by species.
std::map<std::string, scalar>
reactionAffinities(const electrolyte::SpeciationResult& res,
                   const std::vector<electrolyte::SpeciationReaction>& rxns,
                   const electrolyte::AqueousActivity& model, scalar T);

//  ---- THE DOOR ------------------------------------------------------------
//  The liquid of mole fractions x at (T, P).  Never throws for a refusal: it
//  answers it (refusal + reason).  Throws only on a malformed call.
//  `gibbsHelmholtz` also fills terms.omittedL (two more G evaluations).
AqueousState evaluate(const ThermoPackage& pkg, scalar T, scalar P, const sVector& x,
                      bool gibbsHelmholtz = false);

//  The eligibility alone (no pricing): what evaluate would refuse.
Refusal classify(const ThermoPackage& pkg, const sVector& x, std::string* why = nullptr);

//  Throw the refusal as the caller's error, naming the code and the reason.
[[noreturn]] void refuse(const AqueousState& st, const std::string& caller);

//  For a caller about to throw its OWN refusal (S_liquid_formation's
//  dissolved-solute and nonvolatile sites): throws the door's named refusal
//  instead when the cause is R2-R6; returns (the caller's text stands) on R1
//  or when nothing is refused.
void refuseIfNamed(const ThermoPackage& pkg, const sVector& x, const std::string& caller);

// ---------------------------------------------------------------------------

template <class F>
scalar gibbsDuhemResidual(const Solution& base, F at, scalar h)
{
    const Solution p = at(+h), m = at(-h);
    const scalar kgp = p.nWater * p.MwKg, kgm = m.nWater * m.MwKg;
    scalar r = base.nWater * (p.lnAw - m.lnAw);
    scalar scale = 0.0;
    for (std::size_t j = 0; j < base.species.size(); ++j)
    {
        const scalar np = p.species[j].n, nm = m.species[j].n;
        if (!(np > 0.0) || !(nm > 0.0)) continue;
        const scalar dlnm = std::log(np / kgp) - std::log(nm / kgm);
        r += base.species[j].n * (dlnm + p.species[j].lnGamma - m.species[j].lnGamma);
        scale += base.species[j].n * std::abs(dlnm);
    }
    return scale > 0.0 ? r / scale : 0.0;
}

} // namespace aqueousCaloric
} // namespace Choupo
