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
\*---------------------------------------------------------------------------*/

#include "LeithLicht.H"
#include "core/Constants.H"

#include <cmath>
#include <string>

namespace Choupo {

void LeithLicht::readParameters(const DictPtr& oper)
{
    C_given_ = oper->found("C");
    C_ = C_given_ ? oper->lookupScalar("C") : C_lapple_;
}

// Leith, D. & Licht, W. (1972), AIChE Symp. Ser. 68(126), 196-206:
//   C   = 8 K_c / (K_a K_b)^2   with K_a = a/Dc, K_b = b/Dc (the form paired
//         with ψ = ρ_p d² Q / (18 μ Dc³) below, Q = v_i a b),
//   K_c = (2 V_s + V_nl) / (2 Dc³),
//   V_s  = π/4 (S − a/2)(Dc² − De²)              annulus above the inlet mid-height,
//   L    = 2.3 De (Dc² / (a b))^(1/3)            natural vortex length (Alexander 1949),
//   V_nl = volume between the vortex-finder tip and the vortex end (or the
//          cone bottom when L ≥ H − S), less the core of diameter De.
// Checked against the standard-design table rows: Lapple general purpose
// -> 402.9, Stairmand high efficiency -> 551.2 (551.3), Swift general
// purpose -> 381.8, Peterson-Whitby -> 342.3.
scalar LeithLicht::designConstant(const CycloneContext& c)
{
    const scalar Dc = c.Dc;
    const scalar q  = 0.25 * constant::pi;
    const scalar L  = 2.3 * c.De * std::cbrt(Dc * Dc / (c.a * c.b));
    const scalar Vs = q * (c.S - 0.5 * c.a) * (Dc * Dc - c.De * c.De);
    scalar Vnl;
    if (L < c.H - c.S)
    {
        const scalar r = (Dc - (Dc - c.B) * (c.S + L - c.h) / (c.H - c.h)) / Dc;
        Vnl = q * Dc * Dc * (c.h - c.S)
            + q * Dc * Dc * (L + c.S - c.h) / 3.0 * (1.0 + r + r * r)
            - q * c.De * c.De * L;
    }
    else
    {
        const scalar r = c.B / Dc;
        Vnl = q * Dc * Dc * (c.h - c.S)
            + q * Dc * Dc * (c.H - c.h) / 3.0 * (1.0 + r + r * r)
            - q * c.De * c.De * (c.H - c.S);
    }
    const scalar Kc  = (2.0 * Vs + Vnl) / (2.0 * Dc * Dc * Dc);
    const scalar KaKb = (c.a / Dc) * (c.b / Dc);
    return 8.0 * Kc / (KaKb * KaKb);
}

scalar LeithLicht::constantFor(const CycloneContext& c) const
{
    if (C_given_ || !c.geometryDeclared) return C_;
    return designConstant(c);
}

std::string LeithLicht::assumedDesignConstants(const CycloneContext& c) const
{
    if (C_given_ || c.geometryDeclared) return "";
    return "Leith-Licht C = 402.88";
}

scalar LeithLicht::gradeEfficiency(scalar d, const CycloneContext& c) const
{
    // Vortex exponent (Dc in m, T in K)
    const scalar n = 1.0 - (1.0 - 0.67 * std::pow(c.Dc, 0.14))
                           * std::pow(c.T / 283.0, 0.3);
    // Inertia parameter ψ = ρ_p d^2 Q / (18 μ Dc^3)
    const scalar psi = c.rho_p * d * d * c.Q
                     / (18.0 * c.mu * c.Dc * c.Dc * c.Dc);
    const scalar arg = std::pow(constantFor(c) * psi, 1.0 / (2.0 * n + 2.0));
    scalar eta = 1.0 - std::exp(-2.0 * arg);
    if (eta < 0.0) eta = 0.0;
    if (eta > 1.0) eta = 1.0;
    return eta;
}

} // namespace Choupo
