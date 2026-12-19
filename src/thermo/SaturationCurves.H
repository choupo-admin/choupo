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
File
    src/thermo/SaturationCurves.H

Description
    Free helpers for saturation-locus calculations: single-point bubble-T
    and a binary T-x-y sweep that the GUI's Plots tab consumes.

    Why a free helper instead of going through the BubblePoint /
    DewPoint unit ops:  the unit-op wrapper carries a dict-driven
    setup, banners, KPIs, and a residual log.  For an inner
    convergence-style loop (binary sweep, distillation stage update,
    column flash interior) we just want the answer — pedagogy is
    served better by giving students one shared helper they can read.

    A binary T-x-y diagram is produced as a single Newton-per-point
    sweep:  for each x_1 in (0, 1), solve  Σ K_i(T, x) x_i = 1
    for T = T_bubble(x).  At that T the equilibrium vapour
    composition is  y_i = K_i(T, x) · x_i,  so each bubble-T solve
    delivers ONE point on the bubble curve (x_1, T) AND one point
    on the dew curve (y_1, T).  No separate dew-T solve is needed.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/ThermoPackage.H"

#include <cmath>
#include <cstddef>
#include <vector>

namespace Choupo {

/// Bubble-point temperature at the given liquid composition x and
/// pressure P.  Uses Newton-1D on  f(T) = Σ K_i(T, x) x_i - 1  with a
/// finite-difference derivative.  Tguess is the initial T; values near
/// the actual bubble-T speed convergence.  `tolerance` is on |f|, and the
/// Newton returns without a step once the SEED already meets it -- so a
/// caller that re-solves from its previous T (the Wang-Henke column, which
/// passes 1e-12) must ask for more than its own outer test, or T stops
/// moving once the per-pass change in x is small.
///
/// `yVapour`, when given, is the vapour composition the vapour's fugacity
/// coefficients are evaluated at: K_i(T, x, y).  Absent, K is taken at
/// y = x -- exact for an ideal vapour, whose fugacity does not depend on
/// its composition, and an approximation for any other (DEV.md 4c C169:
/// a column on SRK published states that did not satisfy the package's
/// equilibrium by 9.4e-4 in ln K).  A caller with a non-ideal vapour
/// passes the vapour its stage actually sends up.
///
/// `converged`, when given, receives the Newton's own verdict (DEV.md 4c
/// C186 item 6).  The returned T is the last iterate either way, and an
/// unconverged one is NOT a bubble point: with the bracket at 200..700 K a
/// liquid that boils below 200 K comes back as T = 200 K with sum K x far
/// from 1.  Every caller decides what that means for it (see
/// docs/design/an-unconverged-bubble-point-is-not-a-point.md, section 3).
//  A SEED, NEVER A PUBLISHED NUMBER: where the vapour-pressure CURVE of
//  component i (`ThermoPackage::Psat`) passes P.  The saturation temperature
//  of the package is `pureSaturationTemperature` (thermo/PureSaturation.H);
//  on an equation-of-state package the two differ (propane, Peng-Robinson,
//  3.45 bar: 262.2 K on the curve, 263.2 K on the package).  Bisected on
//  ln Psat between 100 K and the component's Tc (1000 K when it declares
//  none).  If even Tc does not reach P the answer is Tc (no saturation
//  above it); a component with no saturation curve returns 0.  It stays on
//  the curve because it always answers: a search needs a start for a species
//  above its critical pressure too.  Read by the MESH ramp, the bubble-T
//  Newton on a REAL vapour, where the normal boiling point is a subcooled
//  state (C235), the minimum-reflux march and the kettle's dew-T bracket.
scalar saturationCurveSeed(const ThermoPackage& thermo, std::size_t i,
                                 scalar P);

scalar bubbleT(const ThermoPackage& thermo,
               const sVector& x,
               scalar P,
               scalar Tguess,
               scalar tolerance = 1.0e-8,
               const sVector* yVapour = nullptr,
               bool* converged = nullptr);

/// The same solve, with the Newton's whole verdict: the last iterate, whether
/// it met `tolerance`, and its own final residual sum K x - 1.
struct BubbleTSolve
{
    scalar T;
    bool   converged;
    scalar residual;
};
BubbleTSolve bubbleTSolve(const ThermoPackage& thermo,
                          const sVector& x,
                          scalar P,
                          scalar Tguess,
                          scalar tolerance = 1.0e-8,
                          const sVector* yVapour = nullptr);

/// THE T-x-y DIAGRAM'S ACCEPTANCE TOLERANCE, the one home (C186 item 6, the
/// architect's ruling of 2026-10-31).  A point of the diagram is accepted on
/// the bubble-T Newton's OWN final residual, |sum K x - 1| <= this -- never on
/// T or y.  The Newton is asked for 1e-8; a package whose K carries numerical
/// noise above that floor (PC-SAFT's density root, flash20: residuals 6e-8 to
/// 3e-6 after the full 30 iterations) never meets it, and its points are
/// right to plotting precision.  The relation: dT ~ |f| / |d(sum K x)/dT|,
/// and the slope is d ln Psat / dT ~ dHvap / (R T^2), about 0.03-0.05 /K for
/// an ordinary liquid near its boiling point, so 1e-5 buys ~3e-4 K -- far
/// below a pixel.  A point accepted here but NOT converged is counted and
/// announced; a point above it is dropped.  The defect this tolerance must
/// still refuse is a point on the 200 K bracket floor, at |f| ~ 0.5.
constexpr scalar kTxyAcceptResidual = 1.0e-5;

/// THE TRIVIAL SATURATION ROOT (DEV.md 4c C131, family a).  A bubble or dew
/// residual sum K x - 1 (or sum y/K - 1) is satisfied IDENTICALLY when every
/// present K is 1: the two phases are the same phase.  That happens when both
/// fugacities are read on ONE root of a cubic -- phi-phi with the trial
/// phase at the given phase's own composition, above the mixture's
/// pseudo-critical, or a "vapour" root that the cubic only has as a liquid
/// one.  It is a root of the equation and not a saturation point: measured,
/// the equimolar propane + n-butane bubble AND dew temperature at 10 bar on
/// phi-phi Peng-Robinson both came back "converged" at the 251.8 K seed
/// (an independent iterated-incipient-phase solve gives 320.7 K and
/// 332.8 K), and N2 + CH4 at 20.6 bar at the 200 K bracket floor.
///
/// True when at least TWO components are present and every present K is 1
/// to `tol`.  A PURE component is excluded on purpose: its genuine
/// saturation point has K = 1 too, so the test cannot tell the two apart
/// there.
inline bool trivialSaturationK(const sVector& K, const sVector& comp,
                               scalar tol = 1.0e-9)
{
    std::size_t present = 0;
    for (std::size_t i = 0; i < comp.size() && i < K.size(); ++i)
    {
        if (comp[i] == 0.0) continue;
        ++present;
        if (!(std::abs(K[i] - 1.0) <= tol)) return false;
    }
    return present >= 2;
}

/// K = 1 FOR EVERY COMPONENT IS ALSO AN AZEOTROPE, so the K test above is
/// necessary and not sufficient (C131 refutation).  Measured: bubbleT02's
/// UNIQUAC ethanol + water at its own azeotrope (x_ethanol = 0.8310270237,
/// 1.01325 bar, a gamma-phi ideal-gas package with no cubic anywhere) gives
/// |K - 1| < 1e-12 at a GENUINE bubble point, and the K test alone refused it
/// as "the vapour was priced on the liquid's own root".  The trivial root
/// exists only where BOTH fugacities are read off ONE equation of state:
///   * a gamma-phi package prices the liquid on gamma Psat and the vapour on
///     its own EoS -- K = 1 there is an azeotrope, never a trivial root;
///   * a phi-phi package whose EoS can name its liquid root separately is
///     trivial only when the two roots at the given phase's composition are
///     the SAME root (one real root of the cubic); two distinct roots with
///     K = 1 are an EoS azeotrope.  A phi-phi EoS that cannot name its liquid
///     root (no `hasLiquidRoot()`) is judged by K alone.
bool trivialSaturationRoot(const ThermoPackage& thermo, scalar T, scalar P,
                           const sVector& comp, const sVector& K,
                           scalar tol = 1.0e-9);

/// THE TWO ROOTS OF THE CUBIC COINCIDE at (T, P, comp) on a phi-phi package: the
/// vapour and liquid roots are one root (or the EoS has no separate liquid
/// root), so a phase "at comp" priced on either is the SAME phase.  Unlike
/// trivialSaturationRoot this needs no K test and holds for ONE component:
/// the saturation point of a pure supercritical fluid (CH4 at 20 bar) is a
/// one-root plateau, never a dew or bubble point, while a pure fluid below its
/// critical point (two distinct roots) and an azeotrope (two distinct roots,
/// x = y) are genuine.  False off a phi-phi package.
bool coincidentEosRoots(const ThermoPackage& thermo, scalar T, scalar P,
                        const sVector& comp);

/// WILSON'S K-VALUES, the seed of an EoS saturation search (2026-11-15, EX-05).
/// K_i = (Pc_i/P) exp(5.373 (1 + omega_i)(1 - Tc_i/T)), a rule of the critical
/// constants.  A phi-phi saturation point cannot be started at the incipient
/// phase equal to the given one (the cubic then has ONE root and K = 1 is the
/// trivial solution); this seed is what places the incipient phase on the
/// OTHER side of the surface.  A component without critical constants falls
/// back to its own saturation curve over P, and to 1 when it has neither.
sVector wilsonK(const ThermoPackage& thermo, scalar T, scalar P);

/// Stored binary T-x-y locus.  Both vectors share the same temperature
/// axis: Tbubble[i] is the bubble-T of liquid xBubble[i] AND the dew-T
/// of vapour yDew[i].
struct BinaryTxy
{
    scalar              P;             // [bar]
    std::string         comp1;         // name of component plotted on the x-axis
    std::string         comp2;
    std::vector<scalar> xBubble;       // liquid mole fraction of comp1
    std::vector<scalar> Tbubble;       // [K]
    std::vector<scalar> yDew;          // vapour mole fraction of comp1
    std::vector<scalar> Tdew;          // [K]  (== Tbubble — same Newton solve)
    //  Compositions whose bubble-T Newton did NOT converge: not points of the
    //  diagram, so they are absent from the four vectors above and listed
    //  here for the caller to count aloud (DEV.md 4c C186 item 6).
    int                 nAttempted = 0;
    std::vector<scalar> xUnconverged;          // DROPPED: |f| > kTxyAcceptResidual
    //  Drawn although the Newton did not meet its own tolerance: accepted on
    //  |f| <= kTxyAcceptResidual, counted for the caller to announce.
    std::vector<scalar> xAcceptedUnconverged;
    scalar              worstAcceptedResidual = 0.0;
};

/// Sweep x_1 across (0, 1) using nPoints interior points and build a
/// binary T-x-y diagram at constant P.  Skips x_1 = 0 and x_1 = 1
/// exactly to avoid pure-component edge cases where some activity
/// models can be singular; the curve still extends close enough to the
/// boiling points for a clean plot.  Only valid when thermo.n() == 2.
/// A composition whose bubble-T Newton leaves |sum K x - 1| above
/// kTxyAcceptResidual is dropped and listed in `xUnconverged`; one inside it
/// that the Newton did not call converged is drawn and listed in
/// `xAcceptedUnconverged`.  The next solve starts from the last ACCEPTED
/// temperature, never from a dropped iterate.
BinaryTxy binaryTxy(const ThermoPackage& thermo,
                    scalar P,
                    int nPoints = 31);

} // namespace Choupo
