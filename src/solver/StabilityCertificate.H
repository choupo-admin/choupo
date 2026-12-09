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
Function
    Choupo::solver::certifyLiquidStability

Description
    The stability CERTIFIER (C550 S2b1; Theory Guide
    \\ref{sec:stability-certificate}).  Michelsen's test (StabilityTest.H)
    SEARCHES for a trial composition with a negative tangent-plane distance
    from a handful of starts; when it finds none, nothing has been proven.
    This function PROVES one of the two, or says it could not:

      PROVEN STABLE  tm(Y) >= -eps for EVERY trial Y > 0, eps declared;
      UNSTABLE       a composition y is exhibited at which tm < -eps;
      UNDECIDED      the box budget ran out, or a box narrower than
                     `minWidth` could not be decided.

    and a fourth answer that is not a verdict on the liquid:

      NOT CERTIFIABLE  the activity model has no interval enclosure of
                     ln gamma (named), or the feed is outside what is handled.

    What is bounded.  With Y = s y (sum y = 1) the tm of StabilityTest.cpp,
        tm(Y) = 1 + sum_i Y_i (ln Y_i + ln gamma_i(y) - h_i - 1),
        h_i = ln(z_i gamma_i(z)),
    is 1 + s (ln s + D(y) - 1), least over the scale at s = exp(-D):
        min_s tm = 1 - exp(-D(y)),
        D(y) = sum_i y_i ln y_i + g^E(y)/RT - sum_i y_i h_i.
    So "tm >= -eps for every Y" is "D(y) >= -ln(1 + eps) on the simplex".

    The bound on a box of (y_1 .. y_{n-1}), y_n = 1 - sum, is the larger of
      FIRST ORDER  the natural interval extension of D (closed-form range of
                   y ln y; g^E/RT = sum y_i e_i with the model's e_i);
      CENTRED      the mean-value form on the simplex about the box centre c,
                       D(y) >= D(c) + sum_{i<n} ([g_i] - [g_n]) (y_i - c_i),
                       g_i = ln y_i + ln gamma_i(y) - h_i  enclosed over the box
                   (dD/dy_i on the simplex is g_i - g_n: Gibbs-Duhem removes
                   the derivative of ln gamma).  Its error is second order in
                   the box width where the reduced gradient vanishes -- at the
                   feed itself, where the first-order form stalls.  A box that
                   touches a face y_i = 0 (where ln y_i is -infinity) runs the
                   same form in its other coordinates, about their centres,
                   with the face coordinates left as intervals (C655); a box
                   whose centre is not inside the simplex, or whose dependent
                   component touches 0, keeps the first-order bound alone.
    Two choices of the certifier change no bound's soundness and cut the
    boxes of a liquid with minor components (C655): the dependent component
    y_n is the feed's largest when the model's last is under half of it (the
    width of y_n is the sum of every edge's, relative to y_n), and each term
    y_i ln y_i + y_i a_i of the natural extension is enclosed whole (convex in
    y_i for the lower end: its minimum at exp(-1 - a_lo)), not as two ranges.
    A box whose bound is at or above the threshold is discarded; otherwise it
    is bisected along its widest edge.  Order: breadth first for the first
    `breadthFirst` boxes (coarse centres find an instability early), then
    depth first (bounded memory); the order does not change the count of a
    PROVEN run.

    WHAT "PROVEN" MEANS.  For the model and parameters AS STORED (the pair
    parameters, T and the feed as the doubles the run holds), at (T, P),
    under the arithmetic of core/Interval.H: + - * / widened one ulp outward
    (no assumption), exp/log/log1p of the C library ASSUMED accurate to 1 ulp
    and widened 2 ulp.  It is a statement about the MODEL's Gibbs-energy
    surface, not about the real mixture, not about the engine's
    double-precision evaluation of gamma, and not about any unit that uses
    the phase.  An activity model does not depend on P; P is carried so that
    the sentence names the state it was asked at.

    No caller in the engine yet (S2b2: the props operation; S2c: the flash
    and the column stage table, as information only).

\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/activityCoefficient/ActivityModel.H"

#include <string>

namespace Choupo::solver {

enum class StabilityVerdict { ProvenStable, Unstable, Undecided, NotCertifiable };

struct StabilityCertificateOptions
{
    //  tm >= -eps is what PROVEN STABLE proves and tm < -eps what UNSTABLE
    //  exhibits.  A DECLARED choice, printed with every verdict (1e-4 is the
    //  value of the S2a measurement's criterion, not a physical constant).
    scalar eps = 1.0e-4;
    //  Boxes whose bound may be evaluated (internal nodes, leaves and the
    //  ones outside the simplex all count).
    long maxBoxes = 200000;
    //  A box narrower than this that is still not decided is left
    //  unresolved, and the verdict cannot then be PROVEN STABLE.
    scalar minWidth = 1.0e-12;
    long breadthFirst = 20000;
    //  false = the first-order bound alone (kept so that the measurement of
    //  S2a can be repeated; the certifier's rule is the centred form).
    bool centredForm = true;
};

struct StabilityCertificate
{
    StabilityVerdict verdict = StabilityVerdict::Undecided;
    std::string model;            // ActivityModel::modelName()
    scalar T = 0.0, P = 0.0;      // K, Pa
    scalar eps = 0.0;
    long boxBudget = 0;
    long boxes = 0;               // bounds evaluated
    long infeasible = 0;          // of those, outside the simplex
    long pending = 0;             // boxes still queued when it stopped
    long unresolved = 0;          // boxes under minWidth, not decided
    scalar narrowest = 1.0;       // width of the narrowest box bisected
    scalar lowestBound = 0.0;     // least lower bound of D among discarded boxes
    //  UNSTABLE only: the composition, the enclosure of D there and of the
    //  tangent-plane distance at its best scale, tm = 1 - exp(-D), Y = y exp(-D).
    sVector point;
    scalar DLower = 0.0, DUpper = 0.0;
    scalar tmLower = 0.0, tmUpper = 0.0;
    //  NOT CERTIFIABLE: why, naming the model or the feed component.
    std::string reason;

    const char* verdictWord() const;
    //  One line: the verdict, its numbers, and "proven for the model and
    //  parameters as stored, at (T, P)".
    std::string sentence() const;
    //  The assumptions behind the word "proven" (two lines).
    static std::string assumptions();
};

StabilityCertificate certifyLiquidStability(
    const ActivityModel& model, scalar T_K, scalar P_Pa, const sVector& z,
    const StabilityCertificateOptions& opt = StabilityCertificateOptions());

//  Rigorous lower bound of D over one box of (y_1 .. y_{n-1}) intersected
//  with the simplex, exposed for the soundness tripwire and for teaching the
//  width of each form.  Returns false when the box holds no point of the
//  simplex.  `centredForm` as in the options.
bool stabilityBoxBound(const ActivityModel& model, scalar T_K, const sVector& z,
                       const std::vector<Interval>& box, bool centredForm,
                       scalar& lowerBound);

} // namespace Choupo::solver
