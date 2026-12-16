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
-------------------------------------------------------------------------------
Function
    Choupo::packed::solveElectrolyteFilm

Description
    THE ELECTROLYTE REACTIVE FILM (C715 E1a-2, design 7.3.4-7.3.7).  A steady
    liquid film 0 <= s <= delta (delta = D_ref / kL, ONE thickness for every
    species, stated) between the gas interface (s = 0) and an axial bulk at
    FULL chemical equilibrium (s = delta).  Inside it the formations listed in
    the FilmSpeciation's KineticSteps are kinetic and every other formation is
    at equilibrium on the film-owned RESTRICTED solver.

    UNKNOWNS per node p = 0 .. N-1 (node N is the bulk, fixed):
        ln m(held species)              one per kinetic step
        ln T(master), H excluded        the restricted network's masters
        phi = F psi / (R T)             the dimensionless potential
    Each node is speciated by FilmSpeciation::solveNode with pH SOLVED, so
    electroneutrality is IMPOSED per node and TOTH is an output.

    ROWS per node: a finite-volume balance of EVERY transported quantity of
    the tableau (held species, masters, TOTH), node-centred, half cell at
    s = 0:
        F(k, p-1/2) - F(k, p+1/2) + V_p sum_steps source[step][k] r_step(p) = 0
    with the face flux of a transported quantity the sum over the node's
    species of (content of k in species i) x J_i, and J_i Scharfetter-Gummel
    on the dilute Nernst-Planck flux J_i = -D_i (dc_i/ds + z_i c_i dphi/ds)
    (the form of PoreNernstPlanck.H, bernoulli()):
        J_i = (D_i / h) [ B(z_i dphi) c_i,p - B(-z_i dphi) c_i,p+1 ],
        B(x) = x / (e^x - 1),  dphi = phi_p+1 - phi_p.
    Activity gradients are omitted from the flux (stated, design 7.3.4).
    c_i = m_i x kgwPerM3 with ONE kg-water-per-m3 across the film (the
    caller's, from the liquid door at the bulk: stated).

    BOUNDARIES.  s = delta: the bulk node (its totals, phi = 0).  s = 0: zero
    flux of every transported quantity except the gas solute (held step
    `gasHeld`), whose flux is J0 = kG (CGb - mcActivity a_0), a_0 the
    interface activity of the held species; kG = +inf replaces the row by
    a_0 = CGb / mcActivity (no gas resistance); kG = 0 closes the gas.

    NEWTON on the block-tridiagonal system.  The Jacobian blocks are finite
    differences that are FILM-LOCAL (design 7.3.7 route 2): perturbing node
    q's unknown re-speciates node q only (seeded from its own converged
    state, the "FD trial" seed of E1a-0), and only rows q-1, q, q+1 move.
    Cost per Newton pass: N base speciations + N (nHeld + nMasters) trials;
    the potential needs none.  The FD step is 1e-6 in ln m and in phi
    against the solver's 1e-12 Newton residual (E1a-0's usable window).  The
    SIGNIFICANT step (a held ln m weighted by m / (m + 1e-9 m_max), so CO2aq
    at 1e-12 deep in a fast film does not steer the Newton) is capped at 2,
    the raw ln step at 30; the step is halved while a trial state does not
    speciate or raises the scaled residual, except below the speciation's
    noise (scaled residual 1e-10).  Converged: significant step < tol, or
    residual at the noise and step < 1e3 tol.
    KNOWN (E1a-2): a warm start from the film at kf/10 failed at Ha 123 on
    160 uniform cells where the cold guess converges; a warm start after a
    1 % change of the gas converges in 4 passes.

    WHAT IT RETURNS (no claim beyond the run): the profiles, the face fluxes
    of every transported quantity and species, J0, E = J0 / (kL (C_I - C_b))
    on the gas solute, the consumption integral per step, the worst
    electroneutrality per node and charge flux per face, the transported
    closure across the film J_k(0) - J_k(delta) + source_k x integral(r) = 0,
    and the COST: Newton passes, speciations, wall seconds.

    Out of scope here (E1b): the column wiring, Da_b and the slow-regime
    refusal (7.3.1), the dJ0/d(bulk, gas) export from the factorised
    Jacobian.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "unitOperations/separation/packed/FilmSpeciation.H"

#include <limits>
#include <map>
#include <string>
#include <vector>

namespace Choupo {
namespace packed {

struct ElectrolyteFilmProblem
{
    const FilmSpeciation* film = nullptr;   // restricted (restrictOn done)
    scalar T  = 298.15;                     // K, isothermal film
    scalar kL = 0.0;                        // m/s, physical liquid coefficient
    //  Every species the restricted network can carry, m2/s (refused by name
    //  when one is missing).  D_ref = D[held species of step gasHeld].
    std::map<std::string, scalar> D;
    std::vector<scalar> kf;                 // one per step, (m3/mol)^(n-1)/s
    //  [step][term]: the constants of KineticStep::extraTerms (may be
    //  shorter than kf, or empty: no extra term).
    std::vector<std::vector<scalar>> kfExtra;
    scalar kgwPerM3 = 0.0;                  // kg water per m3 of solution
    FilmNodeTotals bulk;                    // s = delta (FilmSpeciation::split)
    //  Gas side, on the held species of step gasHeld.
    std::size_t gasHeld = 0;
    scalar kG = std::numeric_limits<scalar>::infinity();  // m/s
    scalar CGb = 0.0;                       // mol/m3 gas bulk
    scalar mcActivity = 1.0;                // C_G at the interface per unit a_0
};

struct ElectrolyteFilmSettings
{
    std::size_t cells   = 40;       // N; nodes 0..N, node N the bulk
    scalar      grading = 0.0;      // beta: s = delta (e^(beta xi)-1)/(e^beta-1)
    int         maxIter = 60;
    scalar      tol     = 1e-9;     // max significant |dx| of a full step
    scalar      fdStep  = 1e-6;
};

struct ElectrolyteFilmSolution
{
    bool converged = false;
    int  iterations = 0;
    long speciations = 0;
    scalar seconds = 0.0;
    scalar residual = 0.0;          // scaled max |R| at the answer

    std::vector<scalar> s;                                  // m, nodes 0..N
    std::vector<electrolyte::SpeciationResult> nodes;       // 0..N
    std::vector<std::vector<scalar>> x;                     // unknowns 0..N
    std::vector<std::string> species;                       // flux columns
    std::vector<std::vector<scalar>> speciesFlux;           // [face][i] mol/m2/s
    std::vector<std::vector<scalar>> faceFlux;              // [face][k] transported
    std::vector<std::vector<scalar>> rate;                  // [node][step] mol/m3/s

    scalar delta = 0.0, Ha = 0.0, kprime = 0.0;
    scalar J0 = 0.0;                // gas solute into the film, mol/m2/s
    scalar CI = 0.0, Cb = 0.0;      // gas solute, mol/m3 at s = 0 and delta
    scalar E = 0.0;                 // J0 / (kL (CI - Cb))
    std::vector<scalar> consumed;   // [step] integral of r ds, mol/m2/s
    std::vector<scalar> closure;    // [k] J_k(0) - J_k(delta) + src_k int r
    scalar worstNodeCharge = 0.0;   // max_p |sum z m| / sum |z| m
    scalar worstFaceCharge = 0.0;   // max_face |sum z J| / sum |z J|
};

//  Throws std::runtime_error naming the cause: a film not restricted, a
//  missing D, kL <= 0, a Newton that does not converge (with its residual).
//  `warm` (same cells and grading): its unknowns seed the Newton.
ElectrolyteFilmSolution solveElectrolyteFilm(
    const ElectrolyteFilmProblem& problem,
    const ElectrolyteFilmSettings& settings = {},
    const ElectrolyteFilmSolution* warm = nullptr);

} // namespace packed
} // namespace Choupo
