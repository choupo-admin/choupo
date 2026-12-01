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
Description
    The LIQUID-LIQUID residual of fitParameters (DEV.md 4c C226 A1).

    `residual { kind T_bubble+LLE; }` adds MEASURED BINODAL compositions to a
    bubble-temperature fit, in the SAME least-squares problem.  A partially
    miscible binary (water + 1-butanol) has two kinds of evidence about one
    pair of parameters: where its boiling liquid sits (T_bubble) and where
    its two liquids sit (the binodal).  A pair fitted to the first alone
    either splits the liquid wherever it likes or not at all (C16 slice 2,
    ethanol + cyclohexane); the second is the only measurement that pins the
    gap.

    ONE DATUM = ONE TIE LINE = TWO ROWS.  A tie line is (T, x_phase1,
    x_phase2): the mole fraction of the FIRST named component in each
    liquid, measured at T.  The model answers by the SAME liquid-liquid flash
    propertyScanBinary uses -- IsothermalFlash::solveCore with PhaseSet::LL,
    the Gibbs minimisation that DECIDES and the Newton that SOLVES -- and the
    two rows are

        r_lo = (x_lo,model - x_lo,meas) / sigma
        r_hi = (x_hi,model - x_hi,meas) / sigma

    the branches matched BY ORDER (the lean one with the lean one), so the
    labels alpha/beta of the flash never matter.  sigma is a MOLE FRACTION,
    DECLARED (`residual { liquidLiquid { sigma 0.01; origin "..."; } }`,
    no default): the residual is dimensionless, exactly as the T_bubble
    residual is under `weighting uncertainty` (dT/U), so the two kinds add in
    one chi2 with the weights the author chose.  Mixing therefore REQUIRES
    `weighting uncertainty;` -- a kelvin and a mole fraction cannot be summed
    unweighted, and the engine refuses by name instead of choosing a scale.

    A MODEL THAT PREDICTS ONE LIQUID WHERE TWO WERE MEASURED is not given a
    made-up residual: the row takes the 1.0e3 penalty the bubble-T rows take
    (counted as penalised, never in the statistics), and the run SAYS SO, tie
    line by tie line.  If EVERY tie line is penalised at the starting
    parameters the fit refuses by name: the penalty is flat, the search has
    no gradient, and a start that splits nothing cannot find the gap -- start
    from parameters that split (a fit to the T_bubble alone is not one).

    THE FEED OF THE FLASH is not an input: the tie line is the same for any
    feed inside the model's gap, so several feeds between the two measured
    compositions are tried and the first that splits is taken.

    THE HELD-OUT BAND is `acceptance { maxLLE <x>; }`, a mean absolute
    deviation of the binodal mole fractions (dimensionless), declared before
    the fit like `maxAAD` and part of the same fingerprint.

    WHY A SEPARATE FILE.  FitParameters.cpp is cited line by line by the
    EduTools least-squares lesson (gui/tests/numericsLessons.test.ts); the
    liquid-liquid logic lives here so the fitter gains it through one-line
    call sites.
\*---------------------------------------------------------------------------*/

#pragma once

#include "EvidencePartition.H"
#include "core/Dictionary.H"
#include "core/PublishedTable.H"
#include "core/Types.H"

#include <cstdio>
#include <functional>
#include <iosfwd>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo {

class ThermoPackage;

namespace lle {

constexpr const char* kindMixed   = "T_bubble+LLE";
constexpr const char* kindHE      = "T_bubble+HE";
constexpr const char* propertyHE  = "binaryHE.excessEnthalpy";
constexpr const char* kindTern    = "T_bubble+ternaryLLE";
constexpr const char* propertyTern = "ternaryLLE.tieLines";
constexpr const char* propertyLLE = "binaryLLE.binodal";
constexpr scalar      penalty     = 1.0e3;      // the bubble-T rows' sentinel

//  One measured tie line: comp-1 mole fractions of the two liquids, lean one
//  first.
struct Tie { scalar T = 0.0; scalar xLo = 0.0; scalar xHi = 0.0; };

//  The LLE rows of one fit (or held-out) set.  They sit AFTER `first` bubble
//  rows in the residual vector: row first+2t is the lean branch of tie t,
//  first+2t+1 the rich one.
//  One measured EXCESS ENTHALPY (heat of mixing) of the liquid: T [K], the
//  mole fraction of the FIRST named component, H^E [J/mol of mixture].
struct HeRow { scalar T = 0.0; scalar x = 0.0; scalar hE = 0.0; };

//  One measured TERNARY tie line (kind T_bubble+ternaryLLE): T [K] and the
//  mole fractions of the three named components in each liquid, in the
//  order of Rows::ternNames.  Three rows per tie line, the iso-activity
//  residuals  ln(gamma_i^I x_i^I) - ln(gamma_i^II x_i^II),  i = 1..3,
//  from the FULL package (every pair of it; only the fitted pair's parameters
//  move), dimensionless, over the declared sigma (in ln-activity units).
struct TernTie { scalar T = 0.0; scalar xI[3] = {0, 0, 0}; scalar xII[3] = {0, 0, 0}; };

struct Rows
{
    std::size_t      first = 0;
    scalar           sigma = 1.0;       // the divisor of a weighted row: sigma (absolute) or sigmaRelative
    bool             relative = false;  // C280: a weighted row is (model - meas)/meas, over `sigma`
    std::vector<Tie> ties;
    //  H^E rows (kind T_bubble+HE) sit AFTER the tie-line rows; each is
    //  (H^E_model - H^E)/sigmaHE, sigmaHE in J/mol, declared with its origin.
    std::vector<HeRow> he;
    scalar           sigmaHE = 1.0;
    //  Ternary tie-line rows sit AFTER the H^E rows, three per tie line.
    std::vector<TernTie>     tern;
    std::vector<std::string> ternNames;   // the three components, as the dataset names them
    scalar           sigmaTern = 1.0;     // ln-activity units, declared with its origin
    std::size_t size() const { return 2 * ties.size() + he.size() + 3 * tern.size(); }
    std::size_t ternFirst() const { return first + 2 * ties.size() + he.size(); }
    bool active() const { return !ties.empty() || !he.empty() || !tern.empty(); }
    std::size_t heFirst() const { return first + 2 * ties.size(); }
    bool isRow(std::size_t k) const { return k >= first && k < first + size(); }
};

//  The rows computeResiduals reads while a fit is running (the s_bubbleP
//  precedent: one operation runs at a time).  Scope restores it.
extern const Rows* current;
struct Scope
{
    explicit Scope(const Rows* r) { current = (r && r->active()) ? r : nullptr; }
    ~Scope() { current = nullptr; }
    void set(const Rows* r) { current = (r && r->active()) ? r : nullptr; }
};

//  fixed, 8 decimals: the proposal's own number format (any model's keys)
inline std::string fmt8(scalar v)
{
    char buf[64];
    std::snprintf(buf, sizeof buf, "%.8f", v);
    return buf;
}

bool isMixed(const std::string& kind);   // T_bubble+LLE or T_bubble+HE: evidence routed by `property`
bool isHE(const std::string& kind);
bool isTern(const std::string& kind);
bool inRows(const Rows& r, std::size_t k);

//  Evidence routing: a dataset is liquid-liquid when its header says
//  `property binaryLLE.binodal;`.  Under the mixed kind a dataset with any
//  other property that is not binaryVLE.T_bubble is REFUSED by name.
std::vector<EvidenceDataset> vleSets(const std::vector<EvidenceDataset>& all, bool mixed);
std::vector<EvidenceDataset> lleSets(const std::vector<EvidenceDataset>& all);

//  The excess-enthalpy datasets (`property binaryHE.excessEnthalpy;`), the
//  declared sigma of their rows (`residual { excessEnthalpy { sigma <J/mol>;
//  origin "..."; } }`, REQUIRED, no default) and the rows themselves
//  (columns T, x[<comp1>], H_E).  Datasets are FIT evidence only: a
//  validation-role H^E dataset is refused by name.
std::vector<EvidenceDataset> heSets(const std::vector<EvidenceDataset>& all);
scalar readSigmaHE(const DictPtr& resDict);
void   loadHE(Rows& r, const std::vector<EvidenceDataset>& sets,
              const std::string& comp1, const std::string& label);
void   refuseHEValidation(const EvidencePartition& part);

//  The ternary tie-line datasets (`property ternaryLLE.tieLines;`; columns T
//  and x_<comp>_phase1 / x_<comp>_phase2 for each of the three components of
//  `residual.ternaryLLE.components`), the declared sigma
//  (`residual { ternaryLLE { components ( a b c ); sigma <ln a>; origin
//  "..."; } }`, REQUIRED, no default) and the loader.  FIT evidence only: a
//  validation-role ternary dataset is refused by name.  A zero mole fraction
//  is refused (ln 0): drop the tie line or the trace component.
std::vector<EvidenceDataset> ternSets(const std::vector<EvidenceDataset>& all);
scalar readSigmaTern(const DictPtr& resDict);
std::vector<std::string> readTernComponents(const DictPtr& resDict);
void   loadTern(Rows& r, const std::vector<EvidenceDataset>& sets,
                const std::vector<std::string>& comps, const std::string& label);
void   refuseTernValidation(const EvidencePartition& part);
//  The three ln-activities ln(gamma_i x_i) of one liquid of a tie line, from the
//  FULL package (components found by name in the BUILT package).
void   ternLnActivity(const ThermoPackage& thermo, const Rows& r, scalar T,
                      const scalar* x3, scalar* lnA3);

//  THE FLASHED TIE LINE (block kind `tieLine` of a composite fit; DEV.md 4c
//  C564).  The iso-activity rows above are evaluated AT the measured
//  compositions: they are zero when the model's tie line passes through the
//  data and say nothing about where the model's OWN tie line lies when it
//  does not; with ternary terms free that objective ran to a set whose
//  flashed layers were far from the data and whose two-liquid region held an
//  unstable third liquid.  This block asks the question the user of the
//  parameters asks: the engine's own liquid-liquid flash
//  (IsothermalFlash::solveCore, phaseSet LL) of the tie line's MIDPOINT, at
//  the measured T, and its rows are, per tie line (tieLineRowsPer of them):
//      4  x_i^model - x_i^measured   in each layer for the two components
//                                    that are NOT that layer's largest
//                                    measured one (the third is minus their
//                                    sum, not a datum of its own), / sigmaX
//      1  ln D_model - ln D_measured  D = x_d^phase2 / x_d^phase1 of the
//                                    `distributed` component,     / sigmaLnD
//      1  max(0, -tm_min)             Michelsen's tangent-plane distance of
//                                    the two FLASHED liquids, with the binary
//                                    midpoints and the centroid as extra
//                                    starts: zero when both are stable, the
//                                    depth of the deeper well when a third
//                                    liquid lies below their tangent plane,
//                                                                / sigmaStability
//  The flashed liquids are an unordered pair: they are matched to the
//  measured phases by the smaller total |dx|.  A midpoint the model does not
//  split gives the five data rows the penalty (never a made-up number) and
//  the stability row zero.  Declared, never defaulted:
//      tieLine { components ( a b c ); distributed a; sigmaX <mole fraction>;
//                sigmaLnD <->; sigmaStability <->; origin "..."; }
constexpr std::size_t tieLineRowsPer = 6;
struct TieLineSpec
{
    std::vector<std::string> comps;      // the three components, dataset order
    std::size_t distributed = 0;         // index into comps
    scalar sigmaX = 1.0, sigmaLnD = 1.0, sigmaStability = 1.0;
    std::string origin;
};
TieLineSpec readTieLineSpec(const DictPtr& blockDict);
//  One tie line through the engine.  `unw` (6): the physical rows (dx, dx,
//  dx, dx, d ln D, max(0, -tm_min)); `xI`, `xII` (3 each): the flashed
//  layers matched to phase 1 / phase 2; `tmMin`: the smaller tangent-plane
//  distance of the two.  Returns false when the midpoint does not split
//  (the five data rows of `unw` are then the penalty).
bool tieLineFlash(const ThermoPackage& thermo, const TieLineSpec& spec,
                  const TernTie& tie, scalar* unw, scalar* xI, scalar* xII,
                  scalar& tmMin);

//  The declared sigma (REQUIRED, with its origin) and the mode's refusals.
//  `relative` (C280, objective.scale.binodal): the weight is `sigmaRelative`, a
//  dimensionless relative uncertainty, declared with its `origin` like `sigma`.
scalar readSigma(const DictPtr& resDict, bool relative = false);
void   requireFitMode(const std::string& kind, bool evalMode,
                      const std::string& weighting);

//  Read the tie lines; `first` = index of the first LLE row.
//  `relative` REFUSES a measured mole fraction that is not positive.
Rows load(const std::vector<EvidenceDataset>& sets, const std::string& comp1,
          scalar sigma, std::size_t first, const std::string& label,
          bool relative = false);

//  Append the rows to the (x, T, p) arrays the bubble engine keeps, so the
//  residual vector, the Jacobian and the statistics run over ONE index.
void append(const Rows& r, sVector& xExp, sVector& tExp, sVector& pExp);

//  The first `r.first` entries (the bubble rows) when r is active, else v.
sVector head(const sVector& v, const Rows& r);

//  The weights vector extended with 1/sigma for the LLE rows.
sVector withRows(sVector bubbleWeights, const Rows& r);

//  The residual of row k (called by computeResiduals).  The two rows of a tie
//  share ONE flash.
scalar row(const ThermoPackage& thermo, const Rows& r, std::size_t k,
           std::size_t i1, std::size_t i2, const sVector* weights);

//  One tie line through the engine: does the model split, and where.
struct Binodal { bool split = false; scalar xLo = 0.0; scalar xHi = 0.0; };
Binodal solveTie(const ThermoPackage& thermo, scalar T, scalar xLo, scalar xHi,
                 std::size_t i1, std::size_t i2);

//  Refuse (by name) a start that splits no measured tie line; announce the
//  ones it does not.  `residuals` = the first residual vector.
void requireSplitAtStart(const Rows& r, const sVector& residuals);

//  THE ENGINE FINDS ITS OWN START THAT SPLITS (C581, dialectic E9).  A fit of
//  a partially miscible pair cannot start from ideal mixing (all zero): no
//  liquid splits there, the penalty is flat and the search has no gradient.
//  When EVERY measured tie line is one liquid at the declared start, the
//  free interaction-energy parameters named by `which` (keys a_*, b_*, A_*;
//  an alpha is never scanned) are scanned on a grid inside their bounds
//  (b: at most +/-3000 K, a: +/-10, A: +/-25000 J/mol), and the start that
//  splits the most tie lines, then with the smallest sum of squares over
//  them, replaces the declared one.  ANNOUNCED on `os`: a numerical aid,
//  never a datum -- the fitted values are the result, and they are judged
//  by the data.  Returns true when `v` was replaced; refuses (the message of
//  requireSplitAtStart) when no grid point splits or nothing can be scanned.
//  `residualsAt(v)` gives the residual vector `residuals` is, at parameters v.
bool startThatSplits(const Rows& r, const sVector& residuals,
                     const std::vector<std::string>& paths,
                     const std::vector<std::size_t>& which,
                     const sVector& lo, const sVector& hi, sVector& v,
                     const std::function<sVector(const sVector&)>& residualsAt,
                     std::ostream& os, std::size_t* tried = nullptr);

//  One liquid of the tie lines (C280): the mean and the largest error, absolute
//  (mole fraction) and relative (to the measured mole fraction).  A measured
//  value <= 0 has no relative error; it is left out of the relative figures and
//  counted in relSkipped.
struct Branch
{
    std::size_t n = 0;
    std::size_t relSkipped = 0;
    scalar      aad = 0.0, max = 0.0;          // |dx|
    scalar      relAad = 0.0, relMax = 0.0;    // |dx|/x
};
struct Stats
{
    std::size_t ternN = 0;          // ternary tie lines
    scalar      ternAad = 0.0, ternMax = 0.0;   // |ln a^I - ln a^II| (unweighted)
    std::size_t heN = 0;            // H^E rows (J/mol)
    scalar      heAad = 0.0, heMax = 0.0, heMaxRel = 0.0;
    std::size_t ties = 0;
    std::size_t penalisedTies = 0;
    scalar      aad = 0.0;          // mean |dx| over the rows that split
    scalar      maxAbs = 0.0;
    Branch      lean, rich;         // the two liquids, reported apart
};
//  From UNWEIGHTED residuals r[first .. first+2t).
Stats statsOf(const Rows& r, const sVector& unweighted);

//  The H^E line of a Stats (nothing when it has no H^E rows).
void printHE(std::ostream& os, const Stats& s, const std::string& label);

//  The ternary line of a Stats (nothing when it has no ternary tie lines).
void printTern(std::ostream& os, const Stats& s, const std::string& label);

//  The PUBLISHED table of the ternary tie lines: one row per tie line and
//  component, the two ln-activities the model gives at the measured
//  compositions (equal at equilibrium).
PublishedTable fitPointsTableTern(const ThermoPackage& thermo, const Rows& r);

//  The per-liquid table of a Stats (fit or held-out), one block of lines.
void printBranches(std::ostream& os, const Stats& s, const std::string& label);

//  The held-out pass: tie lines the fitter never saw, solved with the fitted
//  parameters.  Prints each tie line that the model leaves one liquid.
Stats heldOut(const ThermoPackage& thermo, const Rows& r, std::size_t i1,
              std::size_t i2, int verbosity, scalar band);

//  Publish the in-sample statistics under lle_* keys, and (separately) the
//  held-out ones.
void publish(std::map<std::string, scalar>& diag, const Rows& fit,
             const sVector& unweighted);
void publishHeldOut(std::map<std::string, scalar>& diag, const Stats& held);

//  The verdict: the bubble-T rule (CurationDossier::verdictOf, passed in as
//  `bubbleVerdict`) AND the binodal band.  A held-out kind present must have
//  its band declared (refused by name before the fit), and a held-out tie
//  line the model leaves one liquid is a MISS, named.
std::string verdict(const EvidencePartition& part, const std::string& bubbleVerdict,
                    bool bubbleHeldOut, bool lleHeldOut, const Stats& held);

//  Refused BEFORE the fit: a held-out kind with no band declared.
void requireBands(const EvidencePartition& part, bool bubbleHeldOut, bool lleHeldOut);

//  The PUBLISHED table of the tie lines (measured and fitted branches).
//  Columns: tie, T_K, x_lo_meas, x_lo_model, x_hi_meas, x_hi_model.
PublishedTable fitPointsTable(const ThermoPackage& thermo, const Rows& r,
                              std::size_t i1, std::size_t i2);

//  The PUBLISHED table of the H^E rows: columns T_K, x, HE_measured_Jmol,
//  HE_model_Jmol.
PublishedTable fitPointsTableHE(const ThermoPackage& thermo, const Rows& r,
                                std::size_t i1, std::size_t i2);

//  The text the promotable record carries for a pair fitted with LLE
//  evidence (empty when `r` is not active): `liquidLiquid true;` and the
//  gap evidence + band the catalogue gate reads (arm f).
std::string recordBlock(const EvidencePartition& part, const Rows& fit,
                        const Stats& inSample, const Stats* held, scalar band);

} // namespace lle
} // namespace Choupo
