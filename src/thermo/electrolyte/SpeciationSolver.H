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
    Choupo::electrolyte::SpeciationSolver

Description
    Aqueous SPECIATION at a given (totals, pH, T) --- the glass-box chemical
    equilibrium kernel behind the `speciate` / `scalingScan` choupoProps ops
    and (later) the membrane-scaling audits.

    Speciation is MORE d/dn of the same Gibbs surface (docs/thermo-hierarchy.md):
    each dissolved complex / acid-base species is a mass-action minimum of G,

        m_s gamma_s = K_s(T) * prod_j a_j^nu_sj          (a_j = gamma_j m_j)

    written against a small set of MASTER ions (Ca, Mg, Na, K, Cl, SO4, HCO3,
    ...).  The solver's unknowns are the free master molalities; everything
    else is algebra:

      * INPUTS   totals per master ion [mol/kg water], pH (given, OR solved --
                 see below), T [K].
      * H+       two closures, the case picks one:
                   - pH GIVEN  (`pH 7.8;`)   a_H = 10^-pH, H+ never an unknown
                     (the original v1 behaviour, unchanged);
                   - pH SOLVED (`pH solve;`) H+ (free) JOINS the Newton
                     unknowns and ELECTRONEUTRALITY
                         sum_i z_i m_i = 0   (ALL species: masters, H, OH,
                                              every complex)
                     joins the equations.  A real analysis is rarely
                     perfectly balanced, so the feed charge imbalance
                     (PHREEQC percent-error convention,
                     200 |S+ - S-| / (S+ + S-)) is computed and ANNOUNCED
                     BEFORE solving -- above ~5 % the solver warns loudly
                     that the solved pH absorbs the analysis error (no
                     silent crutch).
      * GASES    two systems, the case picks one:
                   - CLOSED (default, no `atmosphere {}`): every master total
                     is conserved -- DIC concentrates with the water (the
                     original behaviour, byte-identical);
                   - OPEN   (`atmosphere { pCO2 4.2e-4 atm; O2 0.2095 atm;
                     ... }`): EACH listed gas pins its dissolved species by
                     Henry's law, a(dissolved) = K_H(T) * p_gas.  THE SWAP,
                     per gas: the pinned species' unique non-H master has its
                     MOLE BALANCE DROPPED and REPLACED by the pin equation
                         ln a(dissolved) = ln( K_H(T) * p_gas )
                     (linear in the log unknowns -- Newton solves it
                     exactly).  Two shapes resolve:
                       (a) the dissolved species is a COMPUTED species with
                           exactly one non-H master (CO2 -> CO2aq pins the
                           HCO3 row): the family exchanges matter with the
                           gas, its total becomes a solved OUTCOME and the
                           `totals` entry is only the initial guess
                           (announced);
                       (b) the dissolved species IS a master itself (inert
                           neutrals O2 / N2 / CH4 / H2): its own row is
                           replaced -- the dissolved concentration is set by
                           the gas phase directly.
                     Each pinned master must appear in `totals` (the guess);
                     two gases may not pin the same master (refused).  A gas
                     whose dissolution has several aqueous legs (H2S(g) =
                     H+ + HS-) is REFUSED as a named gap -- it needs the
                     neutral H2Saq species curated first.  K_H per gas from
                     chemistry/ (recordType gasLiquidEquilibrium)  (PHREEQC PHASES, public domain).
      * SPECIES  from `speciation.dat` mass-action entries (each lists its
                 masters + stoichiometry nu, optional nuWater on the formation
                 -- a_w enters the mass action -- logK25, optional dH).
      * K(T)     priority analytic > dH > flat, ALL anchored on logK25:
                   - ANALYTIC (PHREEQC -analytical_expression A1..A5):
                       logK(T) = logK25 + [ana(T) - ana(298.15)]
                     so logK(298.15) == logK25 EXACTLY (byte-stable at 25 C even
                     if the published fit does not reproduce logK25); the
                     analytic carries an optional fitted-range [Tlo,Thi] in C and
                     the run ANNOUNCES "K(T) extrapolated" outside it (no silent
                     extrapolation);
                   - else VAN'T HOFF (constant dH, UNCHANGED path):
                       logK(T) = logK25 + dH/(R ln10) (1/298.15 - 1/T);
                   - else FLAT (genuinely bare): K held at 25 C.
                 Each form is announced at verbosity >= 2; the flat banner
                 shrinks to only the truly-bare entries.
      * ACTIVITY Davies (the teaching rung below Pitzer/eNRTL):
                     log10 gamma_i = -A z_i^2 ( sqrt(I)/(1+sqrt(I)) - 0.3 I )
                 A = 0.51 at 25 C, scaled in T by the SAME water-property
                 factor as the Pitzer/eNRTL kernels
                 (SolventProperties::debyeHuckelFactor).  Neutral species:
                 gamma = 1 (no Setchenow b*I term in v1 -- stated honestly).
                 Trustworthy to I ~ 0.5 mol/kg (gamma_pm within 10 % for the
                 median 1-1 or 2-1 salt; some salts exceed it from I ~ 0.15),
                 indicative beyond -- the band and its criterion are the
                 MODEL's declaration (AqueousActivity::validityDomain),
                 and the solver raises the model's own advisory beyond it.
      * a_w      ln a_w = -(M_w/1000) sum_i m_i  (osmotic coefficient phi = 1
                 -- the dilute-solution approximation, announced).
      * NEWTON   on the master mole balances in LOG space (x_j = ln m_j keeps
                 molalities positive), analytic Jacobian, dense Gauss solve
                 (solver::gaussSolve); the Davies gammas are frozen per outer
                 pass and the ionic strength is iterated to self-consistency.

    Mineral saturation indices, per `minerals.dat` entry whose ions are all
    present in the computed state:

        SI = log10(IAP / K(T)),   IAP = prod a_ion^nu * a_w^nuWater

    (an entry's `masters` may reference a master ion OR a computed species,
    e.g. calcite against CO3 --- both resolve in the final activity table).

    DATA: the curated tree (chemistry/ (recordType aqueousSpeciation) , components/ solidPhases,
    species/<ion>.dat charges).  A case-local speciation.dat carries the case DELTA;
    its `speciationMode` decides how it meets the tree: `extend` (DEFAULT) MERGES the
    case reactions over the tree (override same-species, add new -- e.g. an organic
    acid on top of the inorganic catalogue), `replace` ECLIPSES the tree entirely
    (a self-contained coherent network, e.g. an HMW verification's restricted set),
    announced loudly either way.  The USGS PHREEQC databases behind the tree are
    public domain.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Identifiers.H"
#include "thermo/electrolyte/SolventIdentity.H"
#include <array>
#include <limits>
#include <functional>
#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>

namespace Choupo { class Dictionary;
                   using DictPtr = std::shared_ptr<Dictionary>; }

namespace Choupo {
namespace electrolyte {

class AqueousActivity;   // the per-ion aqueous gamma model (default: Davies)
class PitzerSet;       // low-T L1a: a Pitzer parameter set (PitzerSet.H)

// ---- catalogue rows ---------------------------------------------------------

// Analytic K(T) coefficients (PHREEQC -analytical_expression, A1..A5; A6*T^2 is
// in slot [5] when present), USED AS AN ANCHORED CORRECTION on logK25:
//   logK(T) = logK25 + [ analytic(T) - analytic(298.15) ]
// so logK(298.15) == logK25 EXACTLY (byte-stable at 25 C even when the published
// A1..A5 do not perfectly reproduce logK25).  hasAnalytic gates the path; the
// optional [Tlo,Thi] in CELSIUS is the fitted validity range (announced, never a
// silent extrapolation).  An entry carries AT MOST one of {analytic, dH}; the
// priority is analytic > dH > flat (each announced).
// The record-level per-value provenance of a reaction enthalpy, read from
// `provenance { dH { origin; method; } }` (ES-01, 2026-11-13).  Empty = the
// record declares none.  Read beside the number, announced only where the
// van 't Hoff term moves log K with it (SaltFromCatalogue.H, one home).
struct DatumMark
{
    std::string origin;
    std::string method;
};

struct KTcorrection
{
    bool                hasAnalytic = false;
    std::array<double,6> a{};                          // A1..A6 (A6 usually 0)
    bool                hasRange = false;
    double              Tlo_C = 0.0, Thi_C = 0.0;       // validity range [C]
    //  C715 E4-H: a log10 K term beside the analytic form, for a set record
    //  printed on the infinite-dilution reference of a species the set takes
    //  as a solvent (ln gamma^inf(T) from the set's own taus).  Empty: none.
    std::function<double(double)> extraLog10;
};

//  THE EQ-32 LOADER, ONE FUNCTION (low-T D6, slice L1b).  Toner & Catling
//  2017 eq 32 as printed, ln K = a0 + a1 (1/T - 1/Tr) + a2 ln(T/Tr)
//  + a3 (T - Tr) + a4 (T^2 - Tr^2) + a5 (1/T^2 - 1/Tr^2), Tr = 298.15 K,
//  becomes the engine's analytic log10 K (A1 + A2 T + A3/T + A4 log10 T
//  + A5/T^2 + A6 T^2) EXACTLY: logK25 = a0/ln10, A2 = a3/ln10, A3 = a1/ln10,
//  A4 = a2 (NOT divided: a2 ln T = a2 ln10 log10 T), A5 = a5/ln10,
//  A6 = a4/ln10, and A1 the constant that makes the analytic curve equal
//  logK25 at Tr (the anchored form logK25 + ana(T) - ana(Tr) does not read
//  it; ColdChem.dat prints it).  Defined beside setAnalyticK.
void toner32ToAnalytic(const std::vector<double>& a, KTcorrection& kt, double& logK25);

struct SetSolids;      // SetSolids.H
struct SetSolid;

//  THE CONSTANT OF A SET'S SOLID, ONE FUNCTION: dispatches on the printed form
//  (SetSolids.H).  `masters` and `nuWater` are the catalogue's dissolution
//  reaction.  toner2017eq32 goes to the loader above.  formationProperties:
//  D_r = sum nu (ions, water) - solid for G, H, a, b, c, and
//    ln K = -DG/(R Tr) + (1/R) [ (DH - a Tr - b/2 Tr^2)(1/Tr - 1/T)
//           + a ln(T/Tr) + b/2 (T - Tr)
//           + c (L/Th - L/T - ln(T/Tr)/Th) ],  L = ln((T - Th)/(Tr - Th)),
//  the exact integral of Cp = a + b T + c/(T - Th).  The a, b and DH terms are
//  the engine's analytic form exactly; the c term goes in kt.extraLog10.  A
//  state the record does not carry, or a `check` it does not meet, is refused.
void setSolidToAnalytic(const SetSolids& set, const SetSolid& s,
                        const std::vector<std::pair<std::string, double>>& masters,
                        double nuWater, KTcorrection& kt, double& logK25);

//  THE SOLVENT'S IDENTITY (C1015): SolventIdentity.H, its one loader
//  SolventIdentity::load (defined in SpeciationSolver.cpp).

struct SpeciationReaction
{
    std::string species;                              // dict-safe key (CaHCO3p, ...)
    double      z = 0.0;                              // species charge
    std::vector<std::pair<std::string, double>> masters;  // (master ion, nu)
    double      nuWater = 0.0;                        // H2O in the formation (OH: +1)
    double      logK25 = 0.0;                         // formation constant, 25 C
    bool        hasDH  = false;                       // van't Hoff slope present?
    double      dH     = 0.0;                         // [J/mol] reaction enthalpy
    DatumMark   dHmark;                               // its provenance (ES-01)
    KTcorrection kt;                                  // analytic K(T) (optional)
    std::string source;
    std::string record;                               // source file STEM
                                                      // (chemistry/<record>.dat) --
                                                      // the D-R1 admitted-list key
};

struct GasEntry
{
    std::string gas;                                  // CO2 (the gas name)
    std::string species;                              // dissolved species pinned (CO2aq)
    double      logK25 = 0.0;                         // dissolution: K = a_species / p_gas [atm]
    bool        hasDH  = false;
    double      dH     = 0.0;                         // [J/mol]
    DatumMark   dHmark;                               // its provenance (ES-01)
    KTcorrection kt;                                  // analytic K(T) (optional)
    std::string source;
    //  C715 E4-0d: a set's gas entry whose K is 1/psat of a COMPONENT at run
    //  time (`fromComponent monoethanolamine;`, the set's symmetric solvent:
    //  a = p/psat).  logK25/kt are NOT set; the reactive flash evaluates the
    //  component's own law (one home of psat).  Empty: an ordinary record.
    std::string fromComponent;
    // Optional VAPOUR DIMERISATION of the gas (carboxylic acids):
    //   2 A(g) = A2(g),   K_dim = p_dim / p_mono^2   [atm^-1]
    // read from the record's `vapourDimerisation { logK25; dH; source; }`.
    bool        hasDimer   = false;
    double      dimLogK25  = 0.0;
    double      dimDH      = 0.0;                     // [J/mol] (van't Hoff)
    std::string dimSource;
};

struct MineralEntry
{
    std::string mineral;                              // gypsum, calcite, ...
    std::string formula;                              // "CaSO4:2H2O" (display)
    std::vector<std::pair<std::string, double>> masters;  // (ion-or-species, nu)
    double      nuWater = 0.0;                        // H2O per formula unit
    double      logK25  = 0.0;                        // dissolution K, 25 C
    bool        hasDH   = false;
    double      dH      = 0.0;                        // [J/mol]
    DatumMark   dHmark;                               // its provenance (ES-01)
    KTcorrection kt;                                  // analytic K(T) (optional)
    std::string source;
    //  ONE SOLID, ONE SATURATION INDEX (C697).  A phase that declares
    //  `sameSolidAs gypsum;` is another solubility constant of the SAME solid,
    //  fitted with a named parameter set.  It is never a row of its own: when
    //  the activity model's pair record names it (`solidPhases ( ... );`) its
    //  constant becomes the constant of the solid it names, and `constantOf`
    //  on that solid's entry records whose constant is in use.
    std::string sameSolidAs;
    std::string constantOf;
    //  low-T D3: an IDENTITY-ONLY phase (no `equilibrium` in its record), a
    //  mineral only under a set whose solids.dat owns it.
    bool        identityOnly = false;
};

//  The resolved TRANSFER STOICHIOMETRY of one mineral (migration S2a, ruled
//  2026-08-08): its formation legs distributed onto the MASTER mole
//  balances -- a leg naming a computed species (CO3) chains through that
//  species' mass action onto the masters, exactly as the internal
//  equilibrate path resolves it, from the SAME code (one home; the
//  SolidEquilibriumService consumes this rather than re-deriving the
//  chaining, which would be a second copy of the stoichiometry
//  resolution).  `masterNu` is the net moles of each master RELEASED per
//  mol dissolved; precipitation SINKS -nu * n from the master total.
struct MineralSinks
{
    std::string mineral;
    std::vector<std::pair<std::string, double>> masterNu;
    double nuH     = 0.0;    // net H+ released per mol dissolved
    bool   hasHleg = false;  // a { ion H; nu -1; } formation leg present
    double logK    = 0.0;    // dissolution logK at the run T
};

// ---- cation-exchange (ion-exchange softener) -------------------------------
// A Gaines-Thomas exchange half-reaction  Me(z+) + z X- = MeX(z) read from
// exchange.dat.  `ion` is the aqueous cation master that binds (Na, Ca, ...);
// `nuSite` is its site stoichiometry z (the `{ site X; nu z; }` leg).  The
// bound-species activity is its EQUIVALENT FRACTION beta = z*m_sX/CEC; the
// aqueous-ion activity stays Davies.  NaX is the reference (logK 0).
struct ExchangeReaction
{
    std::string species;                              // NaX, CaX2, MgX2, KX, ...
    std::string ion;                                  // aqueous master that binds
    double      nuSite = 1.0;                         // z = sites consumed (= |z_ion|)
    bool        reference = false;                    // NaX: the logK-0 anchor
    double      logK25 = 0.0;
    bool        hasDH  = false;
    double      dH     = 0.0;                          // [J/mol]
    std::string source;
};

// The exchanger spec handed to the solver (built by propertyOps::readExchange
// from a resin .dat + the exchange.dat network).  EMPTY (network empty) = the
// no-exchange path, byte-identical to today BY CONSTRUCTION.
struct ExchangeSpec
{
    std::string resin;                                // SAC_Na (display / refusals)
    std::string exchanger = "X";                      // the fixed site name
    std::string form;                                 // ionic form as regenerated
                                                      //   (Na for a softener): the
                                                      //   resin starts holding CEC
                                                      //   equivalents of THIS ion,
                                                      //   released eq-for-eq on uptake
    double      CEC = 0.0;                             // [eq / kg WATER] (converted)
    std::string cecBasisNote;                         // how CEC was derived (announce)
    std::vector<ExchangeReaction> network;            // exchange.dat half-reactions
    bool empty() const { return network.empty() || CEC <= 0.0; }
};

// ---- problem / result -------------------------------------------------------

struct SpeciationResult;

struct SpeciationInput
{
    std::map<SpeciesId, double> totals;     // master species -> total molality [mol/kg w]
    double pH = 7.0;                        // used when !solvePH (the given-pH closure)
    bool   solvePH = false;                 // `pH solve;` -- H+ joins the unknowns,
                                            //   electroneutrality joins the equations
    // The totals came from NEUTRAL apparent components via the declared
    // stoichiometric bridge (ReactiveVLE), not from a lab water analysis.
    // A neutral acid delivered as its conjugate-base master LOOKS 200%
    // imbalanced to the PHREEQC convention (H/OH are excluded from analysis
    // sums), yet the feed is charge-balanced by construction -- the solved
    // pH is the weak-acid answer, not an absorbed lab error.  When true the
    // imbalance announce/advisory does not apply (noted at verbosity >= 3).
    bool   stoichiometricTotals = false;

    //  Print the network ACTIVATION TRACE with the rest of the verbose
    //  output.  A caller that solves the same network many times (the
    //  reactive flash's outer Newton) prints the trace on its FIRST call and
    //  clears this for the final, converged one -- so the trace appears once
    //  while the RESULT diagnostics report the answer instead of the first
    //  guess.  Defaults on: a single-shot caller announces everything.
    bool   announceClosure = true;

    //  The caller ROOTS the net charge of a given-pH answer (the dose-to-pH
    //  law, DoseToPH.H): there the charge is the unknown being driven to
    //  zero at trial doses, not a caveat on a finished answer, so the
    //  "pH was GIVEN ... carries a net charge" advisory does not apply.
    //  Defaults off: every other caller keeps the advisory, unchanged.
    bool   chargeIsRooted = false;
    // `atmosphere { pCO2 4.2e-4 atm; O2 0.2095 atm; ... }` -- OPEN system:
    // (gas name, partial pressure [atm]) per listed gas; each pins its
    // dissolved species by Henry and replaces that species' master mole
    // balance (see the class doc).  Empty = CLOSED (all totals conserved).
    std::vector<std::pair<std::string, double>> atmosphere;
    double T  = 298.15;                     // [K]

    // `equilibrate { minerals ( calcite gypsum ); }` -- the ALLOWED solid set
    // that may precipitate to its SI = 0 ceiling (empty = today, the phase-free
    // path is byte-identical BY CONSTRUCTION; EVERY new code branch is gated on
    // non-empty).  The amounts returned are the thermodynamic MAXIMUM (SI -> 0,
    // infinite time, no nucleation barrier) -- a CEILING, not a deposit
    // prediction (see SpeciationResult::precipitated + the honesty banner).
    std::vector<std::string> equilibrate;

    //  Report-only PROVIDER surface (migration S2a): minerals whose resolved
    //  master-sink stoichiometry the caller wants on
    //  SpeciationResult::sinks.  NO equilibration, NO transfer, NO change to
    //  the solve -- pure resolution through the same code the internal
    //  equilibrate path uses, so a client (SolidEquilibriumService) can
    //  build its `remove` closures without a second copy of the chaining.
    //  Empty = today's path, byte-identical BY CONSTRUCTION.
    std::vector<std::string> sinksFor;

    // `exchange { resin SAC_Na; CEC ...; }` -- a fixed-capacity cation
    // exchanger the water equilibrates with (Gaines-Thomas).  EMPTY = today's
    // path, byte-identical BY CONSTRUCTION; every new code branch is gated on
    // !exchange.empty().  The result is the LIMITING (fully-equilibrated)
    // effluent, NOT a bed in service (see the honesty banner in Exchange.cpp).
    ExchangeSpec exchange;

    //  WARM START (C695): a previous answer of a NEIGHBOURING state (the last
    //  node of a march, the last trial at the same node), or null.  The
    //  iterate starts from its free molalities, I and a_w instead of from the
    //  totals; equations and tolerances are the same, so the answer agrees
    //  with the unseeded one to the solver's tolerance, not bit for bit.
    //  Null (the default) = the unseeded path, byte-identical.  Not owned;
    //  must outlive the call.  Ignored with solids, an exchanger or an
    //  atmosphere, and when it does not carry every master of this state.
    const SpeciationResult* seed = nullptr;
    //  C715 E4-0d: moles of OXYGEN in the APPARENT material per kg of
    //  apparent water (water's own 1000/M_w included).  Read only when the
    //  activity model wants TRUE water (a set-owned eNRTL): r_w comes from
    //  n_w,true = apparentOxygen - sum_j m_j O_j over the non-water species,
    //  O_j from each species record's formula.  NaN: not given (refused
    //  by such a model, ignored by every other).
    double apparentOxygen = std::numeric_limits<double>::quiet_NaN();
};

struct SpeciesRow
{
    std::string name;
    double      z        = 0.0;
    double      molality = 0.0;             // [mol/kg water]
    double      gamma    = 1.0;
    double      activity = 0.0;
    bool        isMaster = false;
};

struct SpeciationResult
{
    std::vector<SpeciesRow>       rows;     // masters + H + OH + complexes
    double                        I  = 0.0; // ionic strength [mol/kg]
    double                        aw = 1.0; // water activity (phi = 1 approx.)
    double                        waterRatio = 1.0; // r_w = n_w,true/n_w,app (true-water models; else 1)
    double                        A  = 0.51;// Davies A at the run T
    double                        pH = 7.0; // echoed (given) or SOLVED (electroneutrality)
    //  WHICH pH.  A pH is -log10(gamma_H * m_H), so it is only defined once
    //  the single-ion convention of gamma_H is named -- and that convention
    //  is the ACTIVE activity model's (AqueousActivity::pHScale).  Carried
    //  here so no consumer has to guess, and so the number can never be
    //  reported bare.  At I = 0.68 the free / total / NBS scales differ by
    //  0.1 - 0.3 units.
    std::string                   pHScale;
    double                        imbalancePct = 0.0;  // feed charge imbalance %
                                            //   (PHREEQC convention; solvePH only)
    //  Charge balance ON THE ANSWER: sum z_i m_i over the SOLVED aqueous
    //  species, normalised by sum |z_i| m_i.  Two different readings by mode,
    //  and the reader must not confuse them:
    //    pH SOLVED  -- electroneutrality was IMPOSED, so this is the residual
    //                  of an equation the solver claims to satisfy.  Anything
    //                  above round-off is a bug in the row, not a property of
    //                  the water (a precipitating solid is neutral and must
    //                  not move it).  Gated in bin/runTests.
    //    pH GIVEN   -- nothing forced it, so this IS the net charge the
    //                  analysis carries, reported rather than hidden.
    double                        chargeResidual = 0.0;
    //  The same sum NOT normalised: sum z_i m_i [eq/kg water].  This is the
    //  number the dose-to-pH law roots (DoseToPH.H): at a GIVEN pH it is the
    //  charge the material lacks or carries in excess, in equivalents, and a
    //  titrant supplies it mole for mole of its own charge at that pH.
    double                        chargeNet      = 0.0;
    bool                          chargeImposed  = false;  // true iff pH solved
    //  low-T D4: false under a Pitzer set declaring `reportsPH no;` (its H
    //  and OH are trace ions with zero terms; no pH row is written).
    bool                          reportsPH      = true;
    std::map<std::string, double> SI;      // mineral -> log10(IAP/K)  (available only;
                                            //   POST-equilibration when equilibrate set:
                                            //   0.000 for precipitated phases, free-water
                                            //   value otherwise)
    int                           newtonIters = 0;   // total inner Newton steps
    int                           gammaIters  = 0;   // outer I-self-consistency passes
    std::vector<std::string>      flatK;    // genuinely-bare entries (no dH, no
                                            //   analytic): K held at 25 C
    std::vector<std::string>      analyticK;// entries using the analytic K(T) form
    std::vector<std::string>      vantHoffK;// entries using constant-dH van't Hoff
    std::vector<std::string>      extrapolated;  // analytic used beyond its fitted
                                            //   range (announced, never silent)
    //  The state lies beyond the ACTIVE activity model's DECLARED validity
    //  domain (AqueousActivity::validityDomain; C188 item 4).  Model-neutral:
    //  the solver never decides a band by a model's name, and a consumer
    //  prints `activityDomainNote` -- the model's own sentence -- instead of
    //  restating a number.  (Was `daviesExceeded`, a C++ field only: no
    //  result JSON key, golden or GUI reader ever carried it.)
    bool                          activityBeyondDomain = false;
    std::string                   activityDomainNote;  // the model's sentence at I

    //  D-R1 label (Vitor's 2026-08-02 condition 2): a result computed on a
    //  deliberately RESTRICTED network says so, and carries the declared
    //  reason -- every consumer can (and the speciate op does) surface it.
    bool                          restrictedNetwork = false;
    std::string                   restrictionReason;

    // Equilibrium precipitation (only when SpeciationInput::equilibrate set).
    // mineral -> n_p [mol transferred to the solid per kg water]; an ALLOWED
    // mineral that stayed dissolved (evicted, n < 0 -> 0) reports 0.0.
    std::map<std::string, double> precipitated;
    //  The resolved sinks requested via SpeciationInput::sinksFor (S2a) --
    //  report-only, in request order; empty unless asked for.
    std::vector<MineralSinks>     sinks;
    int                           activeSetPasses = 0;  // admit/evict outer iterations
    //  Hydrate swaps of this solve (C697), one sentence each: "anhydrite
    //  replaces gypsum at a_w = 0.7741 (transition 0.7755)".  Two solids of
    //  the same anhydrous compound never hold SI = 0 together.
    std::vector<std::string>      hydrateSwaps;
    //  Every pair of ALLOWED solids that are one anhydrous compound with
    //  two water contents, and the water activity at which they coexist:
    //  log10 a_w,tr = (logK_a - logK_b) / (nuW_a - nuW_b), at the run T.
    //  `a` is the more hydrated one (stable above a_w,tr).
    struct HydratePair { std::string a, b; double awTransition = 0.0; };
    std::vector<HydratePair>      hydratePairs;
    std::map<std::string, double> totalsBefore;  // master -> dissolved total BEFORE (mol/kg)
    std::map<std::string, double> totalsAfter;   // master -> dissolved total AFTER  (mol/kg)
    double                        pHbefore = 7.0; // free-water pH (no solids)
    double                        Ibefore  = 0.0; // free-water I
    bool                          pHstatRisk = false; // given-pH + H-leg mineral precipitated

    // Cation exchange (only when SpeciationInput::exchange is non-empty).  The
    // equilibrium loading of the resin and the eq-for-eq salt penalty.
    bool                          exchangeActive = false;
    double                        CEC = 0.0;       // [eq/kg water] (the basis used)
    double                        m_X = 0.0;       // free-site molality [mol/kg w]
    std::map<std::string, double> bound;           // bound species -> m_sX [mol/kg w]
    std::map<std::string, double> beta;            // bound species -> equiv fraction
    std::map<std::string, double> aqBefore;        // aqueous cation total IN  [mol/kg]
    std::map<std::string, double> aqAfter;         // aqueous cation total OUT [mol/kg]
    double                        cecUtilisedPct = 0.0; // 100*(sum z*m_sX)/CEC ~ 100

    const SpeciesRow* find(const std::string& name) const
    {
        for (const auto& r : rows) if (r.name == name) return &r;
        return nullptr;
    }
};

// ---- the solver --------------------------------------------------------------

class SpeciationSolver
{
public:
    // Loads the speciation network + minerals (case overlay first, then the
    // curated tree: chemistry/ (recordType aqueousSpeciation) , components/ solidPhases) and the
    // master ion charges from species/<name>.dat.
    // Throws with a how-to-obtain message when no catalogue exists.
    //
    // `activityModel` selects the aqueous per-ion gamma model (AqueousActivity);
    // it defaults to "davies" (the only builtin in S1) and refuses an unknown
    // name listing the available ones.  Pitzer joins the registry in slice S2.
    //  C715 E4-0d: `set` names a SET-OWNED model's parameter set; the model is
    //  then built from the key `<activityModel>/<set>` and the network is the
    //  set's own records plus the tree records its set.dat admits by stem
    //  (`admitsTreeRecords`).  Refusals, one home: R-A1 eNRTL with no set;
    //  R-A7 a set with another model's word; R-A2 a hybrid record; R-A3 a
    //  record without the set's `convention` (and the tree loader refuses an
    //  Austgen1989-x record).  Empty set: today's path, byte-identical.
    //  Low-T L1a: with `activityModel pitzerHMW` the set is a PITZER set
    //  (PitzerSet.H): the model is built on it, `setReason` is required, the
    //  selection is written once per process (R-P3), and the network stays
    //  the tree's (the set's own network is slice L1b).
    explicit SpeciationSolver(const std::string& activityModel = "davies",
                              const std::string& set = "",
                              const std::string& setReason = "");
    const std::string& set() const { return set_; }
    //  The COMPONENT names a set declares as its symmetric solvents (set.dat
    //  `solvents`, e.g. water monoethanolamine): read by the builder for the
    //  classifier's note, before any solver exists.  Throws if no set.dat.
    static std::vector<std::string> setSolventComponents(const std::string& set);
    //  Forwarded to the activity model (liquidProperty::evaluate's density of
    //  a pure solvent, kg/m3, as a function of T in K).
    void setSolventDensity(const std::string& solvent, std::function<double(double)> rho);
    //  The densities this solver was given (C715 E4a: a twin built from it
    //  receives the same ones, so its activity is the master's).
    const std::map<std::string, std::function<double(double)>>& solventDensities() const
    { return solventDensity_; }
    //  Oxygen atoms of a species from its record's formula (H 0, H2O 1): the
    //  true-water oxygen balance's own count, for a caller that builds
    //  SpeciationInput::apparentOxygen on another basis (C715 E4a, the film).
    static double oxygenOfSpecies(const std::string& species);
    //  The elemental formula of a species from its record ("" when no record
    //  carries one): a caller that needs atoms reads this, never the NAME
    //  (MEA is C2H7NO, C715 E4a).
    static std::string formulaOfSpecies(const std::string& species);

    ~SpeciationSolver();

    // Solve one state.  verbosity >= 2 prints the honest model header
    // (the model's declared domain, phi = 1 water activity, flat-K list at
    // off-25 C);
    // >= 3 prints the Newton iteration trace (the pedagogical default).
    SpeciationResult solve(const SpeciationInput& in, int verbosity) const;

    //  The solvent's identity, from SolventIdentity::load on the network's
    //  set, called once in the constructor (C1015).  Never empty on a constructed solver.
    const SolventIdentity& solventIdentity() const { return solvent_; }
    const std::vector<SpeciationReaction>& reactions() const { return reactions_; }
    //  The aqueous activity model this solver equilibrates with (C661 A1b): the
    //  aqueous caloric door reads ln gamma and phi from the SAME object, so
    //  its G is the G whose equilibrium the solver found.  Read only.
    const AqueousActivity& activity() const { return *activity_; }
    const std::vector<MineralEntry>&       minerals()  const { return minerals_;  }
    //  Under a set closed over solids, the sentence a refusal gives for a phase
    //  the set does not carry (SetSolids.H); empty otherwise.
    std::string whyNotPriced(const std::string& mineral) const;
    //  Every ion a catalogue solid's dissolution names, priced here or not: a
    //  closed set drops a solid's constant, and its ions stay masters.
    const std::set<std::string>& dissolutionMasters() const { return dissolutionMasters_; }
    const std::vector<GasEntry>&           gases()     const { return gases_;     }

    //  The charge of a master's model-species record (case overlay /
    //  standards species/<name>.dat), cached; THROWS when no record
    //  resolves.  PUBLIC because it doubles as the provider-side existence
    //  test a client may need: a SPECTATOR master (a fully dissociated
    //  salt's free ion, referenced by no equilibrium at all) is legitimate
    //  exactly when this call resolves -- the same condition solve()
    //  enforces (promoted from private 2026-08-10, sealing marcilla01).
    double chargeOf(const std::string& master) const;

    // D-R1 (approved 2026-08-02): a case may declare its speciation network
    // DELIBERATELY SMALLER than the reachable curated closure --
    //     speciation { networkScope restricted;
    //                  network ( water-dissociation ... );   // record stems
    //                  reason  "..."; }
    // ONE parse, every caller (the props speciate op and the reactive
    // builder both route through here -- never a second copy).  Refusals:
    // restricted without `network`; restricted without `reason`; a name that
    // matches no loaded chemistry record; `full` alongside a `network` list
    // (two authorities on one set).  Reachability of every admitted record
    // is verified at solve() -- a restriction that admits an unreachable
    // record is a false claim about the model.  The reduced network passes
    // the SAME per-record charge/stoichiometry verification as the full one
    // (it is the same loader); results carry the restricted label + reason.
    void applyNetworkScope(const DictPtr& speciationBlock);
    bool restricted() const { return restricted_; }
    const std::string& restrictionReason() const { return restrictionReason_; }

    // Load the cation-exchange half-reaction network from exchange.dat (case
    // overlay first, then standards; nearest wins WHOLE -- same eclipse rule as
    // speciation.dat).  Returns the network keyed by bound-species name.  Throws
    // a how-to-obtain message when no exchange.dat exists.  The CEC is NOT read
    // here (it is resin/case data; the caller fills ExchangeSpec::CEC).
    std::vector<ExchangeReaction> loadExchangeNetwork() const;

    // Mineral molar mass [g/mol] = sum nu*MW(ion) + nuWater*MW(H2O), derived
    // from ions.dat masters (NO minerals.dat MW field -- the equilibrium ledger
    // and scalingScan kg/day use this).  Throws if a master MW is missing.
    double mineralMW(const std::string& mineral) const;

    // The dissolution log K of a catalogue mineral at temperature T [K], via the
    // full analytic > dH > flat priority (logK_T).  Used by the industry scaling
    // indices (ScalingIndices), which anchor pHs on the HCO3-basis calcite log K
    // = pK2 - pKsp -- so the empirical index shares the rigorous SI's K(T).
    // hasEntry=false (out param) when the mineral is absent (caller then omits
    // the indices honestly).  Returns 0 when absent.
    double mineralLogK_T(const std::string& mineral, double T, bool& hasEntry) const;

    // Davies activity coefficient for charge z at ionic strength I and T.

    // Davies A(T): 0.51 at 25 C, scaled by the water-property factor shared
    // with the Pitzer/eNRTL kernels (byte-identical at 298.15 K).
    static double daviesA(double T);

    // van't Hoff K(T) from a (logK25, dH) pair; flat when hasDH is false.
    static double logK_T(double logK25, bool hasDH, double dH_Jmol, double T);

    // K(T) with the FULL priority analytic > dH > flat, all ANCHORED on logK25
    //   - analytic present:  logK25 + [ana(T) - ana(298.15)]  (byte-stable at 25C)
    //   - else dH present:   van't Hoff (unchanged path)
    //   - else:              flat logK25
    // Pure (no I/O); the call sites classify the form for the announcements.
    static double logK_T(double logK25, bool hasDH, double dH_Jmol,
                         const KTcorrection& kt, double T);

    // The PHREEQC analytic log_k(T) at T [K]:
    //   A1 + A2 T + A3/T + A4 log10(T) + A5/T^2 + A6 T^2.
    static double analyticLogK(const std::array<double,6>& a, double T);

    //- C631: the heat of a reaction, dH_r(T) = R T^2 ln(10) d(log10 K)/dT
    //  [J/mol], the analytic T-derivative of logK_T above with the SAME
    //  arguments and the same priority (analytic > van't Hoff > flat), so K(T)
    //  and the heat cannot be given different data (Gibbs-Helmholtz):
    //  analytic  R T^2 ln10 (A2 - A3/T^2 + A4/(T ln10) - 2 A5/T^3 + 2 A6 T);
    //  van't Hoff  dH, constant;  flat  0.
    static double dH_T(bool hasDH, double dH_Jmol, const KTcorrection& kt,
                       double T);

private:
    std::vector<SpeciationReaction> reactions_;
    std::vector<MineralEntry>       minerals_;
    std::set<std::string>           dissolutionMasters_;
    SolventIdentity                 solvent_;   // C1015: SolventIdentity::load(set_)
    std::vector<GasEntry>           gases_;     // optional `gases` section
    //  C697: network records NOT activated because the activity model's
    //  parameter set carries that association in its virial coefficients
    //  (record stem, species, masters, the pair record that says so).
    struct VirialCarried
    {
        std::string record, species, pair;
        std::vector<std::string> masters;
    };
    std::vector<VirialCarried>      virialCarried_;
    //  Pair records with no `complexes` declaration that a network complex
    //  meets (legacy copies): left active, announced.
    std::vector<std::string>        undeclaredPairs_;
    //  Solids judged on the constant of the parameter set in use (solid,
    //  the phase whose constant it is, log K at 25 C, the catalogue's own
    //  log K it replaces, the pair record that names it, masters).
    struct SetConstant
    {
        std::string solid, phase, pair;
        double logK = 0.0, logKcatalogue = 0.0;
        std::vector<std::string> masters;
        //  low-T D3: a set's own solid (pair empty): the set's label, the
        //  set's name for it when it differs (starkeyite for leonhardite),
        //  and whether the catalogue had a constant at all (an identity-only
        //  hydrate has none).
        std::string set, alias;
        bool        catalogueHad = true;
        std::string form;                   // the printed form (SetSolids.H)
    };
    std::vector<SetConstant>        setConstants_;
    //  low-T D4/D3 under a closed set: the network's complexes the set
    //  does not admit, and the catalogue solids within the set's ions that it
    //  does not own (each said once in the run header); the count of the
    //  other catalogue solids, which carry an ion foreign to the set.
    std::vector<std::string>        setDroppedComplexes_;
    std::vector<std::string>        setExcludedSolids_;
    std::size_t                     setExcludedForeign_ = 0;
    bool                            restricted_ = false;   // D-R1 declared scope
    std::string                     restrictionReason_;    // the declared why
    mutable std::map<std::string, double> masterCharge_;  // ions.dat cache (lazy)
    //  ion sets whose PitzerHMW single-salt self-check already passed (C695)
    mutable std::set<std::set<std::string>> pitzerVerified_;
    std::shared_ptr<AqueousActivity> activity_;  // per-ion aqueous gamma model
    std::string                     activityName_;  // its registered name (announce)
    std::string                     set_;           // C715 E4-0d: set-owned network ("" = tree)
    std::map<std::string, std::function<double(double)>> solventDensity_;   // as forwarded
    std::shared_ptr<const PitzerSet> pitzerSet_;    // low-T L1a: a Pitzer set (null = tree)
};

} // namespace electrolyte
} // namespace Choupo
