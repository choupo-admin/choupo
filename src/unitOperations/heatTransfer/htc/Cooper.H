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
    Choupo::Cooper

Description
    The Cooper (1984) REDUCED-PRESSURE nucleate pool-boiling correlation.
    The fluid enters through its reduced pressure and molar mass, the surface
    through its roughness.  In SI (h in W/m2/K, q in W/m2, M in kg/kmol,
    R_p in micrometres, P_r = P/Pc):

        h_nb = 55 q^0.67 P_r^(0.12 - 0.2 log10 R_p) (-log10 P_r)^-0.55 M^-0.5

    With R_p = 1 um -- Cooper's value for an unspecified surface -- the
    exponent of P_r is 0.12, which is the form Serth & Lestina print
    (eq. 9.6b: "a surface roughness term in the exponent on P_r has been
    omitted because it is usually dropped in practice").  With q = h_nb dT_e,

        h_nb = [55 dT_e^0.67 P_r^m (-log10 P_r)^-0.55 M^-0.5]^(1/0.33)

    For a mixture Pc is the mole-fraction-weighted pseudo-critical pressure
    and M the mean molar mass.

    The result carries `a_q` and `n_q` (h_nb = a q^n) for a caller that
    multiplies h_nb by a bundle or a mixture factor.

    References:
      * Cooper, M. G. (1984) "Saturation nucleate pool boiling: a simple
        correlation", IChemE Symp. Ser. 86 (2), 785-793 -- the primary;
        READ, p. 204: the form and the roughness exponent match this file.
        Cooper's factor 1.7 for horizontal copper cylinders is NOT applied (a
        reboiler bundle is usually steel, and the factor is Cooper's own).
        The window quoted in the validity note (0.001 <= P_r <= 0.9,
        2 <= M <= 200) is as commonly cited, not checked against it.
      * Serth, R. W. & Lestina, T. G. (2014) Process Heat Transfer, 2nd ed.,
        Academic Press, sec. 9.2.1 eq. (9.6b) and Example 9.1 (d) -- READ;
        the equation as implemented at R_p = 1 um and the anchor of verify().
\*---------------------------------------------------------------------------*/

#pragma once

#include "PhaseChangeHTC.H"

#include <cmath>
#include <cstdio>
#include <stdexcept>

namespace Choupo {

class Cooper : public PhaseChangeHTC
{
public:
    const std::string& type() const override { return type_; }
    const std::string& validityWindow() const override { return validity_; }

    PhaseChangeResult evaluate(const PhaseChangeContext& c) const override
    {
        if (!(c.Pc > 0.0) || !(c.P > 0.0) || !(c.molarMass > 0.0))
            throw std::runtime_error(
                "Cooper nucleate boiling needs the pool pressure, the fluid's"
                " critical pressure and its molar mass (P, Pc, M > 0), which a"
                " phaseChanger does not supply; use `model Rohsenow;` (with Csf"
                " and a citation) in a phaseChanger boiling{} block.");
        if (!(c.roughness > 0.0))
            throw std::runtime_error(
                "Cooper: the surface roughness R_p must be > 0 micrometres.");
        const scalar Pr = c.P / c.Pc;
        if (!(Pr < 1.0))
            throw std::runtime_error(
                "Cooper: the pool is at or above its critical pressure"
                " (P_r >= 1) -- there is no boiling to correlate.");
        if (c.dT_excess <= 0.0)
            throw std::runtime_error(
                "Cooper: wall superheat dT_excess must be > 0.");

        PhaseChangeResult r;
        r.regime = "NUCLEATE";
        r.P_r = Pr;
        r.F_P = std::pow(Pr, 0.12 - 0.2 * std::log10(c.roughness))
              * std::pow(-std::log10(Pr), -0.55);
        r.a_q = 55.0 * r.F_P / std::sqrt(c.molarMass);
        r.n_q = 0.67;
        r.h = std::pow(r.a_q * std::pow(c.dT_excess, 0.67), 1.0 / 0.33);
        r.q_flux = r.h * c.dT_excess;
        r.valid = (Pr >= 0.001 && Pr <= 0.9
                   && c.molarMass >= 2.0 && c.molarMass <= 200.0);
        r.validityNote = r.valid
            ? "single plain tube or plate; in the source's worked example it"
              " gives about ten times Mostinski's coefficient"
            : "outside the window commonly cited for the primary"
              " (0.001 <= P_r <= 0.9, 2 <= M <= 200; window as commonly cited)";
        return r;
    }

    VerifyResult verify() const override
    {
        // Serth & Lestina Example 9.1 (d): Pc 2550 kPa, P 310.3 kPa,
        // M 110.37, dT_e 16.2 K -> h_nb 23 214 W/m2/K.
        PhaseChangeContext c;
        c.Pc = 2550.0e3;  c.P = 310.3e3;  c.molarMass = 110.37;
        c.roughness = 1.0;  c.dT_excess = 16.2;
        const scalar h = evaluate(c).h;
        const scalar h_pub = 23214.0;
        VerifyResult v;
        v.dev = std::abs(h - h_pub) / h_pub;
        v.h_choupo = h;
        v.h_published = h_pub;
        char buf[320];
        std::snprintf(buf, sizeof(buf),
            "organic liquid on a horizontal tube, Pc 2550 kPa, P 310.3 kPa,"
            " M 110.37, R_p 1 um, dT_e 16.2 K: h_nb = %.5g W/m2/K vs %.5g --"
            " Serth & Lestina (2014) Example 9.1 (d), which rounds 1/0.33 to"
            " 3.03.  FORMULA reproduction.",
            static_cast<double>(h), static_cast<double>(h_pub));
        v.anchor = buf;
        return v;
    }

private:
    inline static const std::string type_ = "Cooper";
    inline static const std::string validity_ =
        "nucleate pool boiling on a single plain tube or plate (Cooper 1984;"
        " SI form as printed by Serth & Lestina 2014 eq. 9.6b)";
};

} // namespace Choupo
