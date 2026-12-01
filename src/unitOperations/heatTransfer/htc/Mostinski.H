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
    Choupo::Mostinski

Description
    The Mostinski (1963) REDUCED-PRESSURE nucleate pool-boiling correlation.
    It needs no surface-fluid constant: the fluid enters through its critical
    pressure alone (corresponding states).  In SI (h in W/m2/K, q in W/m2,
    Pc in kPa):

        h_nb = 0.00417 Pc^0.69 q^0.7 F_P                    (Serth eq. 9.2b)

    and, with q = h_nb dT_e, explicitly in the wall superheat,

        h_nb = (0.00417 Pc^0.69 F_P)^(1/0.3) dT_e^(0.7/0.3) (Serth eq. 9.3b)

    The pressure correction F_P, with P_r = P/Pc, is one of

        pressureFactor Mostinski;  F_P = 1.8 P_r^0.17 + 4 P_r^1.2 + 10 P_r^10
                                                                   (eq. 9.4)
        pressureFactor Palen;      F_P = 2.1 P_r^0.27
                                         + [9 + 1/(1 - P_r^2)] P_r^2
                                                                   (eq. 9.5)

    Palen's form is the one he recommends FOR DESIGN (it is the lower of the
    two over the usual range).  With Palen's mixture correction factor and
    P_r > 0.2 the factor is 1.8 P_r^0.17 (eq. 9.18), which the caller asks
    for through `PhaseChangeContext::wideBoilingFP`.

    For a mixture Pc is the mole-fraction-weighted pseudo-critical pressure
    (Serth Example 9.2 c).

    The correlation is published as h_nb = a q^n; the result carries `a_q`
    and `n_q` so that a caller which multiplies h_nb by a bundle or a mixture
    factor (both functions of q) can close q = h dT_e itself.

    References:
      * Mostinski, I. L. (1963) "Application of the rule of corresponding
        states for calculation of heat transfer and critical heat flux",
        Teploenergetika 4, 66 -- the primary; NOT READ.
      * Palen, J. W. (1988) "Shell-and-tube reboilers", Heat Exchanger Design
        Handbook vol. 3, Hemisphere -- the SI form and eq. 9.5; NOT READ.
      * Serth, R. W. & Lestina, T. G. (2014) Process Heat Transfer, 2nd ed.,
        Academic Press, sec. 9.2.1 eqs. (9.2)-(9.5) and Example 9.1 (b), (c)
        -- READ; the equations as implemented and the anchor of verify().
\*---------------------------------------------------------------------------*/

#pragma once

#include "PhaseChangeHTC.H"

#include <cmath>
#include <cstdio>
#include <stdexcept>

namespace Choupo {

class Mostinski : public PhaseChangeHTC
{
public:
    const std::string& type() const override { return type_; }
    const std::string& validityWindow() const override { return validity_; }

    void readParameters(const DictPtr& d) override
    {
        if (d && d->found("pressureFactor"))
            setPressureFactor(d->lookupWord("pressureFactor"));
    }

    void setPressureFactor(const std::string& w)
    {
        if (w != "Mostinski" && w != "Palen")
            throw std::runtime_error("Mostinski: unknown `pressureFactor "
                + w + ";`.  Accepted: Mostinski Palen");
        palen_ = (w == "Palen");
    }
    const char* pressureFactor() const { return palen_ ? "Palen" : "Mostinski"; }

    //  F_P at a reduced pressure.
    static scalar FP(scalar Pr, bool palen, bool wideBoiling)
    {
        if (wideBoiling && Pr > 0.2) return 1.8 * std::pow(Pr, 0.17);
        if (palen)
            return 2.1 * std::pow(Pr, 0.27)
                 + (9.0 + 1.0 / (1.0 - Pr * Pr)) * Pr * Pr;
        return 1.8 * std::pow(Pr, 0.17) + 4.0 * std::pow(Pr, 1.2)
             + 10.0 * std::pow(Pr, 10.0);
    }

    //  a of h_nb = a q^0.7 (Serth & Lestina eq. 9.2b), Pc in Pa.  ONE home:
    //  the kettle's pool and the thermosiphon's mixture route both read it.
    static scalar prefactor(scalar Pc, scalar F_P)
    { return 0.00417 * std::pow(Pc / 1000.0, 0.69) * F_P; }

    PhaseChangeResult evaluate(const PhaseChangeContext& c) const override
    {
        if (!(c.Pc > 0.0) || !(c.P > 0.0))
            throw std::runtime_error(
                "Mostinski nucleate boiling needs the pool pressure and the"
                " fluid's critical pressure (P and Pc > 0), which a"
                " phaseChanger does not supply; use `model Rohsenow;` (with Csf"
                " and a citation) in a phaseChanger boiling{} block.");
        const scalar Pr = c.P / c.Pc;
        if (!(Pr < 1.0))
            throw std::runtime_error(
                "Mostinski: the pool is at or above its critical pressure"
                " (P_r >= 1) -- there is no boiling to correlate.");
        if (c.dT_excess <= 0.0)
            throw std::runtime_error(
                "Mostinski: wall superheat dT_excess must be > 0.");

        PhaseChangeResult r;
        r.regime = "NUCLEATE";
        r.P_r = Pr;
        r.F_P = FP(Pr, palen_, c.wideBoilingFP);
        r.a_q = prefactor(c.Pc, r.F_P);
        r.n_q = 0.7;
        r.h = std::pow(r.a_q, 1.0 / 0.3) * std::pow(c.dT_excess, 0.7 / 0.3);
        r.q_flux = r.h * c.dT_excess;
        r.valid = true;
        r.validityNote =
            "corresponding-states correlation for a single plain tube; the"
            " source read states no scatter band (the worked example's four"
            " correlations span a factor of ten)";
        return r;
    }

    VerifyResult verify() const override
    {
        // Serth & Lestina Example 9.1: Pc 2550 kPa, P 310.3 kPa, dT_e 16.2 K.
        //   (b) Mostinski's F_P 1.5777 -> h_nb 2421 W/m2/K
        //   (c) Palen's    F_P 1.3375 -> h_nb 1396 W/m2/K
        PhaseChangeContext c;
        c.Pc = 2550.0e3;  c.P = 310.3e3;  c.dT_excess = 16.2;
        const scalar h = evaluate(c).h;
        const scalar h_pub = palen_ ? 1396.0 : 2421.0;
        VerifyResult v;
        v.dev = std::abs(h - h_pub) / h_pub;
        v.h_choupo = h;
        v.h_published = h_pub;
        char buf[320];
        std::snprintf(buf, sizeof(buf),
            "organic liquid on a horizontal tube, Pc 2550 kPa, P 310.3 kPa,"
            " dT_e 16.2 K, pressureFactor %s: h_nb = %.4g W/m2/K vs %.4g --"
            " Serth & Lestina (2014) Example 9.1 (%s).  FORMULA reproduction.",
            pressureFactor(), static_cast<double>(h),
            static_cast<double>(h_pub), palen_ ? "c" : "b");
        v.anchor = buf;
        return v;
    }

private:
    bool palen_ = false;
    inline static const std::string type_ = "Mostinski";
    inline static const std::string validity_ =
        "nucleate pool boiling on a single plain tube, 0 < P_r < 1"
        " (Mostinski 1963; SI form of Palen 1988 as printed by Serth &"
        " Lestina 2014 eq. 9.2b)";
};

} // namespace Choupo
