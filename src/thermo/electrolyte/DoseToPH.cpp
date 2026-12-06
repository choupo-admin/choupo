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

#include "thermo/electrolyte/DoseToPH.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

namespace {

struct Point
{
    double x = 0.0;
    double Q = 0.0;          // kg_water * sum z m        [eq]
    double residual = 0.0;   // sum z m / sum |z| m       [-]
    double chargeNet = 0.0;  // sum z m                   [eq/kg water]
};

std::string fmt(double v, int digits = 6)
{
    std::ostringstream o;
    o << std::setprecision(digits) << v;
    return o.str();
}

std::string fmtPH(double v)
{
    std::ostringstream o;
    o << std::fixed << std::setprecision(3) << v;
    return o.str();
}

} // anonymous namespace

DoseToPHResult doseToPH(const DoseToPHInput& in, const SpeciateFn& speciate,
                        int verbosity)
{
    const std::string who = in.caller + ": ";

    // -- refusal 5: the target ----------------------------------------------
    if (!std::isfinite(in.pHtarget) || in.pHtarget < 0.0 || in.pHtarget > 14.0)
        throw std::runtime_error(who + "the target pH (" + fmt(in.pHtarget)
            + ") must be a finite number in [0, 14] -- give the pH the dosed"
            " material is to reach, e.g. `pH 6.0;`.");
    if (in.titrant.empty())
        throw std::runtime_error(who + "the titrant is empty -- name the"
            " master totals one mole of it adds, e.g. `titrant { Na 1; }`"
            " (caustic) or `titrant { Cl 1; }` (hydrochloric acid).");
    double formalMoles = 0.0;
    for (const auto& [master, nu] : in.titrant)
    {
        if (!std::isfinite(nu) || nu == 0.0)
            throw std::runtime_error(who + "titrant master '" + master.key
                + "' has coefficient " + fmt(nu) + " -- give the moles of"
                " that master per mole of titrant (a non-zero number).");
        formalMoles += std::fabs(nu);
    }
    if (!(in.maxDose > 0.0) || !std::isfinite(in.maxDose))
        throw std::runtime_error(who + in.boundKey + " (" + fmt(in.maxDose)
            + " " + in.doseUnit + ") must be a positive finite number.");
    if (!(in.kgWaterBase > 0.0))
        throw std::runtime_error(who + "the material carries no solvent"
            " water -- there is no aqueous phase to dose.");

    // -- the material after x of titrant ---------------------------------------
    auto kgWater = [&](double x)
    { return in.kgWaterBase + x * in.kgWaterPerUnit; };
    auto inputAt = [&](double x, bool solvePH)
    {
        SpeciationInput s = in.base;
        const double kgw = kgWater(x);
        if (in.kgWaterPerUnit != 0.0)
            for (auto& [master, total] : s.totals)
            { (void)master; total *= in.kgWaterBase / kgw; }
        if (x != 0.0)
            for (const auto& [master, nu] : in.titrant)
                s.totals[master] += nu * x / kgw;
        s.pH = in.pHtarget;
        s.solvePH = solvePH;
        s.stoichiometricTotals = true;     // neutral feeds on the master basis
        s.chargeIsRooted = !solvePH;       // the charge is the unknown here
        s.announceClosure = false;
        return s;
    };

    DoseToPHResult out;
    out.pHtarget = in.pHtarget;

    auto evalQ = [&](double x)
    {
        const SpeciationResult r = speciate(inputAt(x, false), 0);
        ++out.givenPHSolves;
        Point p;
        p.x = x;
        p.chargeNet = r.chargeNet;
        p.Q = kgWater(x) * r.chargeNet;
        p.residual = r.chargeResidual;
        return p;
    };
    auto closed = [&](const Point& p)
    { return std::fabs(p.residual) <= in.chargeTolerance; };

    //  The base's own pH (one `pH solve` speciation): printed, and quoted by
    //  the wrong-sign refusal.
    out.pHbefore = speciate(inputAt(0.0, true), 0).pH;

    const Point p0 = evalQ(0.0);
    out.Q0 = p0.Q;

    //  Row 12: the material is already at the target when its own solved pH
    //  is the target to `pHTolerance`, or its charge at the target pH is
    //  closed.  Dose 0, announced, never refused as a wrong-sign titrant.
    const bool atTarget = closed(p0)
        || std::fabs(out.pHbefore - in.pHtarget) <= in.pHTolerance;

    //  First step: one equivalent per formal mole of the titrant's masters
    //  is the estimate of e (exact for a strong monoprotic acid or base); a
    //  probe of a thousandth of the bound when that step would leave the
    //  bound.  Either way the first slope is MEASURED, not assumed.
    double x1 = 1.0e-3 * in.maxDose;
    if (!atTarget)
    {
        const double guess = std::fabs(p0.Q) / formalMoles;
        if (guess > 0.0 && guess < in.maxDose) x1 = guess;
    }
    const Point p1 = evalQ(x1);
    const double e1 = (p1.Q - p0.Q) / x1;

    Point answer = p0;
    if (atTarget)
    {
        // -- row 12: already at the target: dose 0, announced, not refused --
        out.alreadyAtTarget = true;
        out.eqPerUnit = e1;
    }
    else
    {
        // -- refusal 11: the titrant carries no equivalents at the target ----
        if (std::fabs(e1) < in.eqTolerance * formalMoles)
            throw std::runtime_error(who + "this titrant supplies "
                + fmt(e1, 3) + " eq per mol at pH " + fmtPH(in.pHtarget)
                + " -- it carries no equivalents there (a buffer at its own"
                " pH, a neutral salt, or an amphoteric salt at its own pH)."
                "  Dose a titrant that is an acid or a base at the target:"
                " `titrant { Na 1; }` raises the pH, `titrant { Cl 1; }`"
                " lowers it.");
        // -- refusal 9: wrong sign ------------------------------------------------
        if (p0.Q * e1 > 0.0)
            throw std::runtime_error(who + "the material is at pH "
                + fmtPH(out.pHbefore) + " and the target is pH "
                + fmtPH(in.pHtarget) + ", but this titrant "
                + (e1 > 0.0 ? "RAISES" : "LOWERS") + " the pH (it supplies "
                + fmt(e1, 4) + " eq per mol at the target).  Dose "
                + (e1 > 0.0 ? "an acid (e.g. `titrant { Cl 1; }`)"
                            : "a base (e.g. `titrant { Na 1; }`)")
                + " or change the target.");

        //  Safeguarded secant.  `a` keeps Q(0)'s sign, `b` the opposite one
        //  once a point of that sign exists; an iterate outside (a, b) is
        //  replaced by the midpoint, and one beyond the bound by the bound.
        const bool neg0 = p0.Q < 0.0;
        auto sameSide = [&](const Point& p) { return (p.Q < 0.0) == neg0; };
        Point a = p0, b;
        bool  haveB = false;
        Point prev = p0, cur = p1;
        bool  done = closed(p1);
        if (sameSide(p1)) a = p1; else { b = p1; haveB = true; }
        const int maxIter = 60;
        int it = 0;
        while (!done)
        {
            if (++it > maxIter)
                throw std::runtime_error(who + "the dose did not close in "
                    + std::to_string(maxIter) + " speciations (|sum z m| /"
                    " sum |z| m = " + fmt(std::fabs(cur.residual), 3)
                    + " at dose " + fmt(cur.x) + " " + in.doseUnit + ").");
            double xn = (cur.Q != prev.Q)
                      ? cur.x - cur.Q * (cur.x - prev.x) / (cur.Q - prev.Q)
                      : in.maxDose;
            if (haveB)
            {
                if (!(xn > a.x && xn < b.x)) xn = 0.5 * (a.x + b.x);
            }
            else if (!(xn > a.x) || xn >= in.maxDose)
            {
                // -- refusal 10: not reached within the bound ----------------
                const Point pb = evalQ(in.maxDose);
                if (!closed(pb) && sameSide(pb))
                {
                    const double pHb =
                        speciate(inputAt(in.maxDose, true), 0).pH;
                    throw std::runtime_error(who + "the target pH "
                        + fmtPH(in.pHtarget) + " is not reached within the"
                        " bound: at " + in.boundKey + " = " + fmt(in.maxDose)
                        + " " + in.doseUnit + " the pH is " + fmtPH(pHb)
                        + " (from " + fmtPH(out.pHbefore) + "; the titrant"
                        " supplies " + fmt((pb.Q - p0.Q) / in.maxDose, 4)
                        + " eq per mol there).  Raise " + in.boundKey
                        + " or strengthen the titrant.");
                }
                prev = cur; cur = pb;
                if (closed(pb)) { done = true; break; }
                b = pb; haveB = true;
                continue;
            }
            const Point pn = evalQ(xn);
            prev = cur; cur = pn;
            if (closed(pn)) { done = true; break; }
            if (sameSide(pn)) a = pn; else { b = pn; haveB = true; }
            //  A bracket that can no longer be split is the answer to the
            //  precision the inner speciation holds.
            if (haveB && (b.x - a.x) <= 1.0e-14 * std::max(b.x, 1.0e-300))
                done = true;
        }
        answer = cur;
        out.eqPerUnit = (answer.x > 0.0) ? -p0.Q / answer.x : e1;
    }

    out.dose      = answer.x;
    out.Qclosed   = answer.Q;
    out.chargeNet = answer.chargeNet;

    //  The second route to the same number: electroneutrality solved on the
    //  dosed material.  This is also the result the caller reports.
    out.confirmed  = speciate(inputAt(out.dose, true), verbosity);
    out.pHresidual = std::fabs(out.confirmed.pH - in.pHtarget);

    if (verbosity >= 1)
    {
        const double perKg = out.Q0 / in.kgWaterBase;
        std::cout << "  [doseToPH] target pH " << fmtPH(in.pHtarget);
        if (!out.confirmed.pHScale.empty())
            std::cout << "   (scale: " << out.confirmed.pHScale << ")";
        std::cout << "\n"
                  << "      before        pH " << fmtPH(out.pHbefore) << "\n";
        if (out.alreadyAtTarget)
            std::cout << "      the material is ALREADY at the target (|sum z"
                         " m| / sum |z| m = "
                      << fmt(std::fabs(p0.residual), 3)
                      << " at the target pH, |pH - target| = "
                      << fmt(std::fabs(out.pHbefore - in.pHtarget), 3)
                      << "): dose 0\n";
        else
            std::cout << "      at the target pH the material "
                      << (perKg < 0.0 ? "lacks " : "carries an excess of ")
                      << fmt(std::fabs(perKg)) << " eq/kg water of positive"
                         " charge\n";
        std::cout << "      the titrant supplies " << fmt(out.eqPerUnit)
                  << " eq per mol at this pH\n"
                  << "      dose          " << fmt(out.dose, 8) << " "
                  << in.doseUnit << "  (bound " << fmt(in.maxDose) << ")\n"
                  << "      closed        sum z m = " << fmt(out.chargeNet, 3)
                  << " eq/kg water after " << out.givenPHSolves
                  << " given-pH speciations\n"
                  << "      confirmed     pH solved on the dosed material = "
                  << std::fixed << std::setprecision(6) << out.confirmed.pH
                  << std::defaultfloat << ", |pH - target| = "
                  << fmt(out.pHresidual, 3) << "\n";
    }
    return out;
}

} // namespace electrolyte
} // namespace Choupo
