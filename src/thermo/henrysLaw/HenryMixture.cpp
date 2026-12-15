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
\*---------------------------------------------------------------------------*/

#include "thermo/henrysLaw/HenryMixture.H"

#include <algorithm>
#include <cmath>
#include <stdexcept>

namespace Choupo {
namespace HenryMixture {

namespace {

[[noreturn]] void refuse(const std::string& name, const std::string& what)
{
    throw std::domain_error("HenryMixture: " + name + ": " + what);
}

} // namespace

Basis basis(const sVector& x, const Roles& roles)
{
    const std::size_t n = x.size();
    if (roles.solvents.empty())
        refuse("noSolventDeclared", "a Henry solute needs at least one declared solvent");
    if (roles.solutes.empty())
        refuse("noSoluteDeclared", "the mixed-solvent rule was called with no solute");

    std::vector<char> is_solute(n, 0);
    for (std::size_t i : roles.solutes)
    {
        if (i >= n) refuse("indexOutOfRange", "solute index " + std::to_string(i));
        if (is_solute[i]) refuse("duplicateRole", "solute index " + std::to_string(i) + " listed twice");
        is_solute[i] = 1;
    }
    std::vector<char> is_solvent(n, 0);
    for (std::size_t j : roles.solvents)
    {
        if (j >= n) refuse("indexOutOfRange", "solvent index " + std::to_string(j));
        if (is_solute[j])
            refuse("soluteIsSolvent", "component " + std::to_string(j) +
                   " is declared both a Henry solute and one of its solvents");
        if (is_solvent[j]) refuse("duplicateRole", "solvent index " + std::to_string(j) + " listed twice");
        is_solvent[j] = 1;
    }

    scalar total = 0.0;
    for (scalar v : x)
    {
        if (!std::isfinite(v) || v < 0.0)
            refuse("badComposition", "a mole fraction is negative or not finite");
        total += v;
    }
    if (!(total > 0.0)) refuse("badComposition", "the composition sums to zero");

    Basis b;
    //  Each sum runs over its own members only, so with one solvent and no
    //  spectator x_S == x_S+ == x_r to the bit and x'_r == 1 exactly.
    for (std::size_t k = 0; k < n; ++k)
    {
        const scalar xk = x[k] / total;
        if (is_solute[k]) { b.xH += xk; continue; }
        b.xSplus += xk;
        if (is_solvent[k]) b.xS += xk;
        b.reducedIndex.push_back(k);
    }
    const std::size_t n_reduced = b.reducedIndex.size();
    b.xReduced.resize(n_reduced);
    for (std::size_t m = 0; m < n_reduced; ++m)
        b.xReduced[m] = b.xSplus > 0.0 ? (x[b.reducedIndex[m]] / total) / b.xSplus
                                       : 1.0 / static_cast<scalar>(n_reduced);

    const std::size_t n_solvents = roles.solvents.size();
    b.xPrime.resize(n_solvents);
    b.solventInReduced.resize(n_solvents);
    for (std::size_t s = 0; s < n_solvents; ++s)
    {
        const std::size_t j = roles.solvents[s];
        b.xPrime[s] = b.xS > 0.0 ? (x[j] / total) / b.xS
                                 : 1.0 / static_cast<scalar>(n_solvents);
        b.solventInReduced[s] = static_cast<std::size_t>(
            std::find(b.reducedIndex.begin(), b.reducedIndex.end(), j) - b.reducedIndex.begin());
    }
    return b;
}

Result evaluate(const sVector& x, const Roles& roles, const Basis& b,
                const std::vector<sVector>& lnH,
                const std::vector<sVector>& dHdiss,
                const sVector& lnGammaInner,
                std::size_t reference)
{
    const std::size_t n = x.size();
    const std::size_t n_solutes = roles.solutes.size();
    const std::size_t n_solvents = roles.solvents.size();
    const std::size_t n_reduced = b.reducedIndex.size();

    if (b.xPrime.size() != n_solvents || n_reduced + n_solutes != n)
        refuse("shapeMismatch", "the basis was not formed from this composition and these roles");
    if (lnH.size() != n_solutes)
        refuse("shapeMismatch", "ln H has " + std::to_string(lnH.size()) + " solute rows, the roles " +
               std::to_string(n_solutes));
    if (!dHdiss.empty() && dHdiss.size() != n_solutes)
        refuse("shapeMismatch", "the dissolution enthalpies do not match the solutes");
    if (lnGammaInner.size() != n_reduced)
        refuse("shapeMismatch", "the inner model returned " + std::to_string(lnGammaInner.size()) +
               " coefficients for " + std::to_string(n_reduced) + " non-solute components");
    if (reference >= n_solvents)
        refuse("indexOutOfRange", "reference solvent slot " + std::to_string(reference));
    for (std::size_t i = 0; i < n_solutes; ++i)
    {
        if (lnH[i].size() != n_solvents)
            refuse("missingHenryPair", "solute slot " + std::to_string(i) + " has " +
                   std::to_string(lnH[i].size()) + " constants for " + std::to_string(n_solvents) +
                   " declared solvents (one measured H per solute-solvent pair)");
        for (scalar v : lnH[i])
            if (!std::isfinite(v)) refuse("nonFiniteInput", "a ln H is not finite");
        if (!dHdiss.empty())
        {
            if (dHdiss[i].size() != n_solvents)
                refuse("shapeMismatch", "the dissolution enthalpies do not match the solvents");
            for (scalar v : dHdiss[i])
                if (!std::isfinite(v)) refuse("nonFiniteInput", "a dissolution enthalpy is not finite");
        }
    }
    for (scalar v : lnGammaInner)
        if (!std::isfinite(v)) refuse("nonFiniteInput", "the inner activity model returned a non-finite ln gamma");

    scalar total = 0.0;
    for (scalar v : x) total += v;

    Result r;
    r.lnHmix.assign(n_solutes, 0.0);
    r.lnGamma.assign(n, 0.0);
    r.partner.assign(n, 0.0);

    //  g^E/RT of the solute-free liquid, from the gammas the inner model gave
    //  at x'' (Gibbs-Duhem: no second call, no second surface).
    for (std::size_t m = 0; m < n_reduced; ++m) r.gE += b.xReduced[m] * lnGammaInner[m];

    //  The solutes: Eq. 8-11.8.  L_i is the linear (8-11.7) part.
    sVector linear(n_solutes, 0.0);
    for (std::size_t i = 0; i < n_solutes; ++i)
    {
        for (std::size_t s = 0; s < n_solvents; ++s) linear[i] += b.xPrime[s] * lnH[i][s];
        r.lnHmix[i] = linear[i] - r.gE;
        r.lnGamma[roles.solutes[i]] = r.lnHmix[i] - lnH[i][reference];
    }

    //  The non-solutes: the inner gamma plus the Gibbs-Duhem partner.
    const scalar x_splus = std::max(b.xSplus, xFloor);
    const scalar x_s     = std::max(b.xS, xFloor);
    std::vector<std::size_t> solvent_slot(n_reduced, n_solvents);
    for (std::size_t s = 0; s < n_solvents; ++s) solvent_slot[b.solventInReduced[s]] = s;
    for (std::size_t m = 0; m < n_reduced; ++m)
    {
        const std::size_t k = b.reducedIndex[m];
        const std::size_t s = solvent_slot[m];
        scalar d = 0.0;
        for (std::size_t i = 0; i < n_solutes; ++i)
        {
            const scalar xi = x[roles.solutes[i]] / total;
            scalar term = (r.gE - lnGammaInner[m]) / x_splus;
            if (s < n_solvents) term += (lnH[i][s] - linear[i]) / x_s;
            d += xi * term;
        }
        scalar value = lnGammaInner[m] + d;
        if (value > lnGammaClamp)  { value = lnGammaClamp;  r.clamped = true; }
        if (value < -lnGammaClamp) { value = -lnGammaClamp; r.clamped = true; }
        r.lnGamma[k] = value;
        r.partner[k] = value - lnGammaInner[m];
    }

    //  The measured heat of moving each solute from r to the mixed solvent.
    if (!dHdiss.empty())
    {
        for (std::size_t i = 0; i < n_solutes; ++i)
        {
            scalar mean = 0.0;
            for (std::size_t s = 0; s < n_solvents; ++s) mean += b.xPrime[s] * dHdiss[i][s];
            r.hHenry += (x[roles.solutes[i]] / total) * (mean - dHdiss[i][reference]);
        }
    }
    r.excessEnthalpyWeight = b.xSplus - b.xH;

    r.noSolventPresent = !(b.xS > 0.0);
    r.outsideDiluteConvention = b.xH > xDiluteLimit;
    if (r.noSolventPresent)             r.domain = "noSolventPresent";
    else if (r.outsideDiluteConvention) r.domain = "outsideDiluteConvention";
    return r;
}

void requireInDomain(const Result& r, const std::string& where)
{
    if (r.noSolventPresent)
        refuse("noSolventPresent", where + ": the liquid holds none of the declared solvents, "
               "so the solute-free weights x' = x/x_S are 0/0; the Henry convention has no state here");
    if (r.outsideDiluteConvention)
        refuse("outsideDiluteConvention", where + ": the Henry solutes are more than half of the liquid; "
               "an infinite-dilution reference does not describe it");
}

} // namespace HenryMixture
} // namespace Choupo
