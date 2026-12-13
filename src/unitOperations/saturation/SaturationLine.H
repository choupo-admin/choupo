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
Namespace
    Choupo::saturationLine

Description
    THE PHASE BOUNDARY OF A FIXED COMPOSITION, BY CONTINUATION (C682 S1).

    A bubble or dew point near the critical region is not a problem a blind
    one-variable search can be trusted with: the number of solutions is not
    known in advance (none above the maximum pressure, two between the
    critical pressure and that maximum), and the trivial solution -- both
    phases the same phase, every K = 1 -- satisfies the equations over a wide
    range of the missing variable.  "The most reliable procedure for locating
    all solutions to a given set of specifications seems to be construction
    of the entire phase boundary" (Michelsen & Mollerup, Thermodynamic
    Models: Fundamentals & Computational Aspects, 2nd ed., 2007, Ch. 12,
    p. 298).  This kernel constructs it, and reads a saturation point at a
    requested pressure or temperature OFF THE LINE.

    EQUATIONS (M&M Ch. 12 sec. 2, p. 303, eqs. (12)-(14)).  Unknowns
    X = (ln K_1 .. ln K_C, ln T, ln P); the vapour fraction beta is fixed
    (0: the given composition z is the x phase, a line that starts as the
    bubble line; 1: it is the y phase).  With
        x_i = z_i / (1 - beta + beta K_i),   y_i = K_i x_i            (13)
    the C + 2 equations are
        f_i     = ln K_i + ln phi_i(T, P, y) - ln phi_i(T, P, x) = 0  (12)
        f_{C+1} = sum_i (y_i - x_i) = 0                               (12)
        f_{C+2} = X_s - S = 0                                         (14)
    where s is the SPECIFIED variable and S its value.  Only the components
    present in z are unknowns.

    WHICH ROOT PRICES A PHASE.  On a phi-phi package (one equation of state
    for both phases) each phase is priced on the root of the equation of
    state with the LOWER Gibbs energy at its own composition (the smaller
    sum_i w_i ln phi_i; M&M p. 232), never on a pseudo-root (CubicEoS.H).
    The line passes the critical point in ONE sequence (M&M p. 305: "the
    x-phase now becomes the lighter phase and the y-phase the heavier"), so
    a root labelled "liquid" for x would be the wrong one on the far side.
    On any other package f_i is written through the one K door,
    f_i = ln K_i - ln K_i^model(T, P, x, y); such a package has no critical
    point between its two models and its line simply ends.

    SENSITIVITIES AND PREDICTOR (p. 303-304, eqs. (16)-(17)).  At a converged
    point (df/dX) dX/dS = (0, .., 0, 1)^T: one more linear solve on the
    Jacobian of the point.  The next point is predicted by
    X(S + dS) = X + (dX/dS) dS for the second point and, afterwards, by the
    third-degree polynomial in S through the last two points and their
    sensitivities (p. 304).  The same polynomial interpolates between points.

    SPECIFICATION SWITCHING (sec. 3, p. 304).  After every point the
    specified variable becomes the one with the LARGEST |dX_k/dS|: every
    sensitivity is then at most 1 in magnitude and the pressure and
    temperature maxima are ordinary points.  Near the critical point the
    choice lands on ln K of the least or most volatile component, and
    "specifying the (non-zero) value of ln K for a component has the
    advantage that we eliminate the risk of arriving at the trivial solution".

    STEP (p. 304-305).  The step in S is set by the Newton iterations the
    last point took: few, enlarge; many, shrink; a corrector that fails,
    moves far from its prediction, or lands on the trivial solution is
    abandoned and the step halved.

    THE CRITICAL POINT is where every ln K changes sign.  It is not a
    solvable point of the system (there the two phases are one), so the line
    steps OVER it: it approaches to |ln K_s| = lnKjump and jumps to the
    mirror value; the critical temperature and pressure are read on the
    cubic at ln K = 0 of the component that was farthest from K = 1 at the
    start (one component's ln K alone crosses zero elsewhere, which is not a
    critical point).  The pressure maximum (cricondenbar) and temperature
    maximum (cricondentherm) are SOLVED on the line: the point where
    d ln P / dS (d ln T / dS) vanishes, by a secant on the line with the
    Newton corrector at every trial.

    CORRECTOR: solver::newtonND; sensitivities: solver::luFactor / luSolve.
    No second solver.  The Jacobian is assembled from the equation of
    state's ln phi derivatives (EquationOfState::lnPhiDerivatives) when the
    package is phi-phi and the model has them analytically; otherwise it is
    differenced.

    Theory fragment: docs/design/c682-s1-theory.tex.  Design:
    the C682 study, section 4.2.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cstddef>
#include <optional>
#include <string>
#include <vector>

namespace Choupo {

class ThermoPackage;

namespace saturationLine {

//  What the incipient phase is, read from the two molar volumes (phi-phi) or
//  from beta (any other package): `bubble` = the incipient phase is the
//  LIGHTER one (the given composition is the liquid), `dew` = it is the
//  denser.  Never read from the name of the routine that was called.
enum class Kind { bubble, dew };

struct Point
{
    scalar  T = 0.0;                //  [K]
    scalar  P = 0.0;                //  [Pa]
    sVector lnK;                    //  per component of the package; 0 where z_i = 0
    sVector incipient;              //  the incipient phase, mole fractions
    Kind    kind = Kind::bubble;
    //  The packed unknowns X = (ln K of the present components, ln T, ln P)
    //  and dX/dS per unit of the variable `spec` (so dXdS[spec] = 1).
    sVector X;
    sVector dXdS;
    int     spec = -1;              //  index into X of the variable with the largest sensitivity
    int     newtonIterations = 0;
    scalar  residual = 0.0;         //  max|f| of the converged point
};

struct Options
{
    scalar Pstart  = 5.0e5;         //  [Pa] the safe low-pressure start (M&M p. 303: 0.5 MPa)
    scalar Pfloor  = 1.0e5;         //  [Pa] the line is CLOSED when it falls below this
    scalar Tfloor  = 20.0;          //  [K]
    int    maxPoints = 600;
    scalar dS0     = 0.1;           //  first step, in ln P
    scalar dSmax   = 0.15;          //  largest step in the specified variable
    scalar lnKjump = 0.01;          //  half-width of the step over K = 1
    scalar tolerance = 1.0e-9;      //  on |f|, 0.1 x the fugacity tolerance of the verdict
    int    fewIterations  = 2;      //  at or below: the step grows by 1.5
    int    manyIterations = 5;      //  at or above: the step halves
};

struct Line
{
    std::vector<Point>       points;        //  in the order travelled; the maxima are among them
    std::vector<std::size_t> present;       //  the components that are unknowns (z_i > 0)
    sVector                  z;
    scalar                   beta = 0.0;    //  0: z is the x phase; 1: z is the y phase
    bool                     closed = false;    //  came back below Pfloor on the far branch
    std::optional<Point>     critical;      //  every ln K = 0 (T, P and the incipient = z)
    std::optional<Point>     maxP;          //  cricondenbar
    std::optional<Point>     cricondentherm;               //  maximum temperature of the envelope
    std::string              start;         //  how the first point was found
    std::string              stop;          //  why the line ended, in the physics' words
    bool                     analyticJacobian = false;
    int                      correctorSolves = 0;
    int                      abandoned = 0;     //  steps abandoned and halved
};

//  The whole line of z from a safe low-pressure point.  Throws
//  std::runtime_error with a named refusal when no starting point exists
//  ("no safe starting point") or z is a pure component.
Line trace(const ThermoPackage& thermo, const sVector& z, const Options& opts = Options());

enum class Target { pressure, temperature };

struct Crossing
{
    Point p;                        //  p.kind says bubble or dew
};

struct Answer
{
    std::vector<Crossing> crossings;    //  every crossing, in the order of the line
    std::string           none;         //  when empty: the named refusal, with the measured maximum
};

//  The saturation point(s) of the traced line at a pressure [Pa] or a
//  temperature [K]: every segment the target crosses is solved on the line
//  (secant on the specified variable, Newton corrector at each trial), then
//  finished with the TARGET specified.  No crossing is a named answer:
//  "no saturation point at 75 bar: the envelope of this mixture ends at its
//  cricondenbar, 69.80 bar at 248.11 K".
Answer locate(const ThermoPackage& thermo, const Line& line, Target target, scalar value,
              const Options& opts = Options());

//  trace + locate.  (The early stop of the study's rule 9 is an optimisation
//  left to the slice that makes this the fallback of the saturation units.)
Answer at(const ThermoPackage& thermo, const sVector& z, Target target, scalar value,
          const Options& opts = Options(), Line* lineOut = nullptr);

//  The largest |J_analytic - J_differenced| of the point's system, each entry
//  relative to the largest |J| of its row; NaN when the package has no
//  analytic ln phi derivatives.  A measurement for a test, never a refusal.
scalar jacobianMismatch(const ThermoPackage& thermo, const Line& line, const Point& p);

} // namespace saturationLine
} // namespace Choupo
