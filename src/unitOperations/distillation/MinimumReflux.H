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
    This file is part of Choupo (GPL-3.0-or-later).

    SPDX-License-Identifier: GPL-3.0-or-later
-------------------------------------------------------------------------------
Namespace
    Choupo::minimumReflux

Description
    MINIMUM REFLUX BY THE BOUNDARY VALUE METHOD (C582 slice 1), for a
    homogeneous binary or ternary mixture at a DECLARED product pair, under
    constant molar overflow (CMO), on whatever equilibrium y*(x) the caller
    hands in (the case's own package, or a constant relative volatility).

    Source: M. F. Doherty and M. F. Malone, Conceptual Design of Distillation
    Systems, McGraw-Hill, 2001.  Equation and page numbers below are the
    book's.  r = L/D (reflux ratio), s = V/B (reboil ratio), q = the feed's
    liquid fraction, total condenser, partial reboiler.

      overall balance      D/F from one component, the rest of x_B from the
                           others (Eqs. 4.4-4.7, p. 116; collinearity of
                           x_D, z_F, x_B, Eq. 4.13, p. 118)
      CMO                  D/B = (s + 1 - q)/(r + q)                (4.10, p. 117)
      rectifying line      y_(n-1) = r/(r+1) x_n + z_D/(r+1)        (4.11, p. 117)
      stripping line       y_n = (s+1)/s x_(n+1) - z_B/s            (4.12, p. 117)
      pinch (fixed point)  (r+1) y_p - r x_p - z_D = 0              (4.57, p. 139)
                           (s+1) x_p - s y_p - z_B = 0              (4.58, p. 139)
      minimum vapour rate  (V_B/F)_min = (r_min + q) D/F + (q - 1) B/F  (4.69, p. 144)

    THE METHOD (Sec. 4.2, pp. 117-121).  The liquid profile of each section
    is marched stage by stage from its product: the stripping profile from
    the reboiler liquid x_B (a bubble point per stage, then Eq. 4.12), the
    rectifying profile from the reflux x_D (Eq. 4.11, then a dew point per
    stage).  Each march ends at a pinch, where the stage-to-stage change
    falls below `tolPinch`.  The separation is FEASIBLE at r when the two
    profiles intersect; the stage counts of both sections and the feed stage
    are then RESULTS of the crossing, not inputs.  Below r_min the profiles
    do not intersect; at r_min one profile ends on the other (pp. 144-147).

    r_min is found as the definition says: a scan of tau = r/(r+1) on a grid
    (feasibility is NOT assumed monotone in r: every window is reported) and
    a bisection on the lowest infeasible/feasible edge.  A tangent pinch needs
    no special code: feasibility jumps there and the bisection lands on the
    jump; it shows as a distance between the profiles that is not small just
    below r_min (`controllingPinch` 2).

    WHY THE LIQUID PROFILES' CROSSING IS EXACT FOR ANY q UNDER CMO.  The feed
    stage's liquid obeys the stripping line with the stage below and its
    vapour obeys the rectifying line with the stage above, so it is a point
    of BOTH marches; q enters only through s(r), Eq. 4.10.

    VALIDITY.  Constant molar overflow (no energy balance: the book's own
    example moves from 0.559 to 0.786 when one enters, pp. 148-151);
    one liquid on every stage (a stage liquid is NOT tested for a second
    liquid in this slice); two or three components.  The answer is a first
    estimate for a rigorous column, never a replacement for it.

    This file includes NO header of DistillationColumn and the column
    solvers include none of it.
\*---------------------------------------------------------------------------*/
/* SPDX-License-Identifier: GPL-3.0-or-later */

#pragma once

#include "core/Types.H"

#include <functional>
#include <string>
#include <vector>

namespace Choupo { class ThermoPackage; }

namespace Choupo::minimumReflux {

//  y*(x) AND ITS INVERSE, as the marches need them.  Each returns false when
//  its solve did not converge; the march then ENDS there with that reason
//  (never a guessed point).  T is 0 for an equilibrium that has none.
struct Equilibrium
{
    std::function<bool(const sVector& x, sVector& y, scalar& T)> bubble;
    std::function<bool(const sVector& y, sVector& x, scalar& T)> dew;
};

//  The package's own bubble and dew points at P (thermo/SaturationCurves.H
//  `bubbleTSolve`, saturation/DewPoint.H `DewPoint::compute`): no second copy
//  of either residual lives here.
Equilibrium packageEquilibrium(const ThermoPackage& thermo, scalar P);

//  Constant relative volatilities: y_i = alpha_i x_i / sum(alpha x).
Equilibrium constantAlpha(const sVector& alpha);

struct Spec
{
    sVector zF, xD, xB;         // mole fractions, package order, each sums to 1
    scalar  q  = 1.0;           // liquid fraction of the feed
    scalar  DF = 0.0;           // D/F
    scalar  BF = 0.0;           // B/F
};

//  THE OVERALL BALANCE.  `xD` complete; of the bottoms ONE fraction is
//  declared (component kB, value xBk); D/F follows from that component and
//  the rest of x_B from the others.  Throws, naming the cause, when D/F is
//  outside (0,1) or a bottoms fraction comes out negative.
Spec balance(const sVector& zF, const sVector& xD, std::size_t kB, scalar xBk, scalar q);

struct Options
{
    int    nScan     = 60;      // tau_k = k/nScan, k = 0 .. nScan-1
    scalar tolR      = 1.0e-4;  // bisection: |r_hi - r_lo| <= tolR max(1, r_hi)
    scalar tolPinch  = 1.0e-9;  // a march ends when max|x_(n+1) - x_n| falls below it
    int    maxStages = 400;
};

struct Stage
{
    sVector x, y;               // the stage's liquid and its equilibrium vapour
    scalar  T = 0.0;
};

enum class End { pinch, maxStages, notConverged, crossed };

struct Profile
{
    std::vector<Stage> stages;  // [0] is the product: reboiler liquid / reflux
    End    end = End::maxStages;
    scalar pinchResidual = 0.0; // max-norm residual of 4.57 / 4.58 at the last stage
    scalar collinearity  = 0.0; // 4.60 / 4.62: |(z_P - x_p) x (y_p - x_p)| at the last stage
};

//  One intersection of the two liquid profiles.  nRect is the feed stage's
//  position counted from the top (the top tray is 1; the total condenser is
//  not a stage); nStrip is the number of stages below the feed stage, the
//  reboiler among them.  Both are fractional: the crossing falls between
//  two marched points.
struct Crossing
{
    scalar  nStrip = 0.0, nRect = 0.0;
    sVector x;
};

struct Evaluation
{
    scalar  r = 0.0, s = 0.0;
    Profile strip, rect;
    bool    feasible = false;
    //  Smallest distance between the two profiles (0 when they cross).  For
    //  a binary, the gap between the two pinches on the composition axis.
    scalar  distance = 0.0;
    std::vector<Crossing> crossings;
    //  Non-empty: the verdict at this reflux is UNKNOWN, not "infeasible": a
    //  march stopped before its pinch (maxStages, or an equilibrium solve that
    //  failed) and no crossing was seen in the stages it did make.  `feasible`
    //  is false then and `distance` is not a distance.
    std::string stalled;
};

struct ScanRow
{
    scalar tau, r;
    bool   feasible;
    scalar distance;
    int    stages;              // points marched, both sections
    bool   ended;               // both marches ended at a pinch
    bool   stalled = false;     // verdict unknown: a march stopped before its pinch
};

struct Result
{
    std::vector<ScanRow> scan;
    int    windows = 0;         // feasible windows of the scan (stalled rows are neither side)
    int    nStalled = 0;        // scan rows whose verdict is unknown
    std::string stalledReason;  // the first one's reason
    bool   bracketStalled = false;  // the r_min bracket touched a stalled reflux
    bool   found   = false;     // a feasible reflux exists on the scan
    bool   atZero  = false;     // feasible already at r = 0 (r_min is then 0)
    scalar rMin = 0.0, tauMin = 0.0, sMin = 0.0, VBFmin = 0.0;
    scalar distanceBelow = 0.0; // distance at the infeasible end of the final bracket
    int    controllingPinch = 0;// 0 the two pinches coincide (binary), 1 one profile
                                // ends on the other, 2 a jump (tangent pinch suspected)
    Evaluation atMin;           // at the FEASIBLE end of the final bracket

    bool   hasDesign = false;   // profiles crossed at refluxFactor * r_min
    Evaluation design;
    scalar nRect = 0.0, nStrip = 0.0;
    int    nTotal = 0, feedStage = 0;
};

//  The reboil ratio that CMO ties to r (Eq. 4.10).
scalar reboilRatio(const Spec& spec, scalar r);

//  Both marches and their crossing at one reflux ratio.
//  `testOnly`: a binary's rectifying march stops where it has crossed the far
//  end of the stripping profile (feasible; fewer stages beside a tangent pinch).
//  The design and the reported profiles use testOnly = false.
Evaluation evaluate(const Equilibrium& eq, const Spec& spec, scalar r, const Options& opt,
                    bool testOnly = false);

//  Scan, bisection, and the design at r = refluxFactor * r_min, or at the
//  declared `refluxRatio` when it is not negative.
Result solve(const Equilibrium& eq, const Spec& spec, scalar refluxFactor, const Options& opt,
             scalar refluxRatio = -1.0);

const char* endName(End e);

} // namespace Choupo::minimumReflux
