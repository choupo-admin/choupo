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
    Choupo::HenryMixture

Description
    The KERNEL of a Henry solute dissolved in a MIXED solvent (C729 S1).
    Plain functions of numbers; no package state, no record, no file.

    The rule (Poling, Prausnitz & O'Connell, The Properties of Gases and
    Liquids, 5th ed., 2001, Sec. 8-11, Eq. 8-11.8, p. 8.117; the printed
    equation omits the "ln", the two-suffix Margules reduction fixes it):

        ln H_i,mix(T, x) = sum_{j in S} x'_j ln H_i,j(T)  -  g^E(T, x'') / RT

        x'_j = x_j / x_S      S  = the declared solvents (the weights)
        x''  = x  with the Henry solutes removed, renormalised
                              S+ = every non-solute component (spectators kept)
        g^E / RT = sum_{k in S+} x''_k ln gamma_k(T, x'')

    and the liquid fugacity of the solute is  f_i = x_i H_i,mix  (gamma*_i = 1
    with respect to the MIXED solvent).  Against a reference solvent r this is
    f_i = x_i gamma_i H_i,r  with  gamma_i = H_i,mix / H_i,r ; r is a
    normalisation, never a key.

    ONE Gibbs surface.  The liquid's Gibbs function is postulated once,

        G/RT = sum_{k in S+} n_k [mu_k^0/RT + ln x_k] + n_S+ g^E(x'')/RT
             + sum_{i in H}  n_i [mu_i^ig/RT + ln(H_i,mix/P0) + ln x_i]

    and both chemical potentials are its derivatives.  The solute's is the
    rule above.  The non-solute's carries a PARTNER term (Gibbs-Duhem):

        ln gamma_k^eff = ln gamma_k(x'')
            + sum_{i in H} x_i [ (g^E/RT - ln gamma_k) / x_S+
                                 + 1{k in S} (ln H_i,k - L_i) / x_S ]
        L_i = sum_{j in S} x'_j ln H_i,j

    With no spectator (x_S+ = x_S) the bracket is the design's
    D_ik = ln H_i,k - ln H_i,mix - ln gamma_k  over x_S.  The partner adds
    exactly zero to  sum_k x_k ln gamma_k^eff  (= x_S+ g^E/RT), so a direct-G
    objective does not see it; a K built from each solvent's own gamma does.

    Caloric partner (Gibbs-Helmholtz on the same G), per mole of liquid:

        h^excess = sum_i x_i DeltaH_i,r  +  hHenry  +  (x_S+ - x_H) h^E(x'')
        hHenry   = sum_i x_i ( sum_j x'_j DeltaH_i,j - DeltaH_i,r )

    with DeltaH_i,j = -R T^2 dlnH_i,j/dT.  hHenry is a MEASURED heat (the
    records' dissolution enthalpies); the kernel returns it and the weight
    (x_S+ - x_H) of the inner model's h^E.

    DOMAIN.  The convention is a dilute one.  The kernel returns FINITE
    numbers for every x on the simplex, x_S+ in [0, 1], and NAMES the state
    it does not stand behind:
      * x_S and x_S+ are floored at `xFloor` in the partner's quotients; at
        x_S = 0 the weights x' are uniform over S (any finite choice: the
        state is outside the convention), likewise x'' at x_S+ = 0;
      * ln gamma_k^eff is clamped to +-`lnGammaClamp`;
      * `Result::domain` is "inside", "outsideDiluteConvention" (x_H > 0.5)
        or "noSolventPresent" (x_S = 0, where the unfloored formula is 0/0);
        a search treats a trial that is not "inside" as infeasible, and
        `requireInDomain` REFUSES a converged liquid by that name.
    A malformed call (negative or non-finite composition, a solute declared
    as its own solvent, no solvent declared, shapes that disagree) throws
    `std::domain_error` whose message starts "HenryMixture: <name>:".

    One solvent r, no spectator: x'_r = 1, g^E = 0 and the kernel returns
    ln H_i,mix = ln H_i,r, gamma_i = 1, partner = 0, hHenry = 0 EXACTLY
    (bitwise), so x_i gamma_i H_i,r is today's single-solvent formula.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <cstddef>
#include <string>
#include <vector>

namespace Choupo {
namespace HenryMixture {

constexpr scalar xFloor       = 1.0e-12;
constexpr scalar lnGammaClamp = 50.0;
constexpr scalar xDiluteLimit = 0.5;

//  Who is what, by index into the phase's full component list.  Every
//  component that is not a solute is in S+; the ones not listed in
//  `solvents` are spectators.
struct Roles
{
    std::vector<std::size_t> solutes;
    std::vector<std::size_t> solvents;
};

//  The two solute-free compositions of one liquid.
struct Basis
{
    scalar xH     = 0.0;          // sum of the mixed-group solutes
    scalar xSplus = 0.0;          // sum of every non-solute component
    scalar xS     = 0.0;          // sum of the declared solvents
    sVector xPrime;               // weights, one per Roles::solvents entry
    sVector xReduced;             // x'': one per non-solute component
    std::vector<std::size_t> reducedIndex;   // full index of each x'' entry
    std::vector<std::size_t> solventInReduced;   // x'' slot of each solvent
};

struct Result
{
    sVector lnHmix;       // per solute: ln H_i,mix  (same unit as ln H_i,j)
    sVector lnGamma;      // full list: ln(H_i,mix/H_i,r) for a solute,
                          //            ln gamma_k^eff for every other one
    sVector partner;      // full list: ln gamma_k^eff - ln gamma_k (0: solute)
    scalar  gE = 0.0;     // g^E(T, x'') / RT
    scalar  hHenry = 0.0; // J/mol of liquid (see Description)
    scalar  excessEnthalpyWeight = 0.0;   // x_S+ - x_H, multiplies h^E(x'')
    bool    outsideDiluteConvention = false;   // x_H > xDiluteLimit
    bool    noSolventPresent = false;          // x_S = 0
    bool    clamped = false;                   // a ln gamma^eff hit the clamp
    std::string domain = "inside";
};

//  x' and x'' of a composition (x need not be normalised; it is, here).
//  Throws the named refusals of a malformed call.
Basis basis(const sVector& x, const Roles& roles);

//  The rule, its partner and its heat.
//    lnH[i][j]      ln H of solute i (Roles::solutes order) in solvent j
//                   (Roles::solvents order), at the caller's T
//    dHdiss[i][j]   -R T^2 dlnH_i,j/dT, J/mol (empty: hHenry = 0)
//    lnGammaInner   the phase's own model at x'' (Basis::xReduced order)
//    reference      slot in Roles::solvents of the reference solvent r
Result evaluate(const sVector& x, const Roles& roles, const Basis& b,
                const std::vector<sVector>& lnH,
                const std::vector<sVector>& dHdiss,
                const sVector& lnGammaInner,
                std::size_t reference = 0);

//  A CONVERGED liquid outside the convention is refused by name.
void requireInDomain(const Result& r, const std::string& where);

} // namespace HenryMixture
} // namespace Choupo
