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
Description
    Choupo::analytic::sensitivities -- the linking of C587 B.3 (PROVISIONAL).
\*---------------------------------------------------------------------------*/

#include "unitOperations/analytic/AnalyticUnit.H"
#include "solver/LU.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdlib>
#include <iomanip>
#include <ostream>
#include <string>
#include <vector>

namespace Choupo::analytic
{

SensitivityResult sensitivities(const AnalyticUnit& u)
{
    SensitivityResult res;
    const auto& vars = u.variables();
    const std::size_t nS = u.rows().size();
    std::size_t nCols = 0;
    for (std::size_t j = nS; j < vars.size(); ++j) ++nCols;
    for (std::size_t j = nS; j < vars.size(); ++j)
        res.columnNames.push_back(vars[j].name);

    const sVector v0 = u.solvedPoint();
    const std::size_t calls0 = u.residualCalls();
    sVector r0;
    res.status = u.residual(v0, r0);
    if (res.status != Status::ok)
    {
        res.message = "the solved point is not priced in this regime";
        return res;
    }
    for (scalar r : r0) res.residualNorm = std::max(res.residualNorm, std::abs(r));

    std::vector<Entry> J;
    res.status = u.jacobian(v0, StateBlock | InletBlock | DesignBlock, J);
    if (res.status != Status::ok)
    {
        res.message = "the Jacobian is not priced in this regime";
        return res;
    }
    std::vector<sVector> Js(nS, sVector(nS, 0.0));
    std::vector<sVector> Jx(nS, sVector(nCols, 0.0));
    for (const auto& e : J)
    {
        if (e.col < nS) Js[e.row][e.col] += e.value;
        else            Jx[e.row][e.col - nS] += e.value;
    }
    std::vector<sVector> JsT;                 // kept only when the view asks for the conditioning
    scalar normJs = 0.0;
    if (u.wantsCondition())
    {
        JsT.assign(nS, sVector(nS, 0.0));
        for (std::size_t i = 0; i < nS; ++i)
            for (std::size_t c = 0; c < nS; ++c) JsT[c][i] = Js[i][c];
        for (std::size_t c = 0; c < nS; ++c)
        {
            scalar s = 0.0;
            for (std::size_t i = 0; i < nS; ++i) s += std::abs(Js[i][c]);
            normJs = std::max(normJs, s);
        }
    }
    std::vector<std::size_t> piv;
    solver::luFactor(Js, piv);
    if (u.wantsCondition())
    {
        //  Hager (1984) / Higham (1988) estimate of |J_s^{-1}|_1: x -> J^{-1} x, sign, J^{-T}.
        std::vector<std::size_t> pivT;
        solver::luFactor(JsT, pivT);
        sVector x(nS, 1.0 / static_cast<scalar>(nS));
        scalar est = 0.0;
        for (int it = 0; it < 6; ++it)
        {
            const sVector y = solver::luSolve(Js, piv, x);
            scalar ny = 0.0;
            sVector xi(nS);
            for (std::size_t i = 0; i < nS; ++i) { ny += std::abs(y[i]); xi[i] = y[i] >= 0.0 ? 1.0 : -1.0; }
            if (it > 0 && ny <= est) break;
            est = ny;
            const sVector z = solver::luSolve(JsT, pivT, xi);
            std::size_t jm = 0;
            scalar zx = 0.0;
            for (std::size_t i = 0; i < nS; ++i)
            {
                zx += z[i] * x[i];
                if (std::abs(z[i]) > std::abs(z[jm])) jm = i;
            }
            if (std::abs(z[jm]) <= zx) break;
            x.assign(nS, 0.0);
            x[jm] = 1.0;
        }
        res.condJs = normJs * est;
    }

    res.dState.assign(nS, sVector(nCols, 0.0));
    for (std::size_t c = 0; c < nCols; ++c)
    {
        sVector b(nS);
        for (std::size_t i = 0; i < nS; ++i) b[i] = -Jx[i][c];
        const sVector d = solver::luSolve(Js, piv, b);
        for (std::size_t i = 0; i < nS; ++i) res.dState[i][c] = d[i];
    }

    res.status = u.outlet(v0, res.outletValue);
    std::vector<Entry> G;
    if (res.status == Status::ok) res.status = u.outletJacobian(v0, G);
    if (res.status != Status::ok)
    {
        res.message = "the outlets are not priced in this regime";
        return res;
    }
    res.nOutlets = res.outletValue.size();
    res.dOutlet.assign(res.nOutlets, sVector(nCols, 0.0));
    for (const auto& e : G)
    {
        if (e.col < nS)
            for (std::size_t c = 0; c < nCols; ++c)
                res.dOutlet[e.row][c] += e.value * res.dState[e.col][c];
        else
            res.dOutlet[e.row][e.col - nS] += e.value;
    }
    res.residualEvals = u.residualCalls() - calls0;
    return res;
}

void printSensitivities(std::ostream& os, const AnalyticUnit& u,
                        const SensitivityResult& s)
{
    const auto flags = os.flags();
    const auto prec  = os.precision();
    os << "\nAnalytic view (PROVISIONAL, C587): regime \"" << u.regime()
       << "\"\n";
    if (s.status != Status::ok)
    {
        os << "  sensitivities not available: " << s.message << "\n";
        os.flags(flags);
        return;
    }
    const auto& vars = u.variables();
    const std::size_t nS = u.rows().size();
    os << "  State block: " << nS << " variables, derivative "
       << (u.derivativeOf(0) == Derivative::analytic ? "analytic"
                                                     : "finite difference")
       << "; max |residual| at the solved point " << std::scientific
       << std::setprecision(2) << s.residualNorm << "\n";
    if (s.residualEvals > 0)
        os << "  cost: " << s.residualEvals << " residual evaluations for "
           << s.columnNames.size() << " sensitivity columns (one State "
              "Jacobian at the solved point, one dense factorisation, one "
              "back-substitution per column)\n";
    if (s.condJs > 0.0)
        os << "  State block conditioning: cond_1(J_s) >= " << std::scientific
           << std::setprecision(2) << s.condJs
           << " (Hager-Higham estimate, a lower bound)\n";
    if (u.outletDerivative() == Derivative::finiteDifference)
        os << "  outlet functions differenced (central); the sensitivities "
              "carry the differences' error through J_s^{-1}\n";
    for (const auto& p : u.inlets())
        if (!p.sensitivitiesAvailable)
            os << "  port " << p.stream << " refused: " << p.whyNot << "\n";
    for (const auto& p : u.outlets())
        if (!p.sensitivitiesAvailable)
            os << "  port " << p.stream << " refused: " << p.whyNot << "\n";
    os << "  d outlet / d column  (outlet index = port first + component; "
          "columns:";
    for (std::size_t c = 0; c < s.columnNames.size(); ++c)
        os << (c ? ", " : " ") << s.columnNames[c]
           << (u.derivativeOf(nS + c) == Derivative::analytic ? " [a]" : " [fd]");
    os << ")\n";
    //  CHOUPO_ANALYTIC_DIGITS (diagnostic, default 6): the digits of the table, for differencing
    //  whole solves against it (S-B3b).
    int digits = 6;
    if (const char* e = std::getenv("CHOUPO_ANALYTIC_DIGITS"))
        digits = std::max(3, std::min(17, std::atoi(e)));
    os << std::right << std::setprecision(digits);
    const std::vector<std::string> oNames = u.outletNames();
    for (std::size_t o = 0; o < s.nOutlets; ++o)
    {
        os << "  o[" << std::setw(2) << o << "]";
        if (o < oNames.size()) os << " " << oNames[o];
        os << " = " << std::setw(13) << s.outletValue[o] << " :";
        for (std::size_t c = 0; c < s.columnNames.size(); ++c)
            os << " " << std::setw(digits + 7) << s.dOutlet[o][c];
        os << "\n";
    }
    (void) vars;
    os.flags(flags);
    os.precision(prec);
}

} // namespace Choupo::analytic
