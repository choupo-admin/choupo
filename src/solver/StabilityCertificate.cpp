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

#include "StabilityCertificate.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <deque>
#include <limits>
#include <stdexcept>

namespace Choupo::solver {

namespace {

const double INF = std::numeric_limits<double>::infinity();

//  The bound of one box.  h is enclosed once, at the feed.
class Bounder
{
public:
    Bounder(const ActivityModel& model, scalar T, const sVector& z, bool centred)
    :
        model_(model), T_(T), n_(z.size()), centred_(centred), h_(z.size())
    {
        std::vector<Interval> zi(n_), lg, e;
        for (std::size_t i = 0; i < n_; ++i) zi[i] = Interval(z[i]);
        model_.lnGammaInterval(T_, zi, lg, e);
        for (std::size_t i = 0; i < n_; ++i) h_[i] = ilog(zi[i]) + lg[i];
    }

    //  false: the box holds no point of the simplex.  lb: a lower bound of D
    //  on box-and-simplex.  Dc: the enclosure of D at the centre (upper end
    //  +infinity when the centre is not inside the simplex).  mid: the centre.
    bool bound(std::vector<Interval> b, double& lb, Interval& Dc, sVector& mid) const
    {
        const std::size_t n = n_;
        //  Tighten with y_n >= 0: y_i <= 1 - (the others' lower ends).
        Interval sumAll(0.0);
        for (std::size_t i = 0; i + 1 < n; ++i) sumAll = sumAll + b[i];
        if (sumAll.lo > 1.0) return false;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            Interval others(0.0);
            for (std::size_t k = 0; k + 1 < n; ++k)
                if (k != i) others = others + Interval(b[k].lo);
            const double cap = (Interval(1.0) - others).hi;
            if (cap < b[i].hi) b[i].hi = cap;
            if (b[i].hi < b[i].lo) return false;
        }
        std::vector<Interval> y(n);
        Interval s(0.0);
        for (std::size_t i = 0; i + 1 < n; ++i) { y[i] = b[i]; s = s + b[i]; }
        y[n - 1] = Interval(1.0) - s;
        if (y[n - 1].hi < 0.0) return false;
        if (y[n - 1].lo < 0.0) y[n - 1].lo = 0.0;

        std::vector<Interval> lg, e;
        model_.lnGammaInterval(T_, y, lg, e);
        lb = natural(y, e).lo;

        //  The centre as a point of the simplex: c_n = 1 - sum c_i, enclosed.
        std::vector<Interval> c(n);
        Interval cs(0.0);
        mid.assign(n, 0.0);
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            mid[i] = 0.5 * (b[i].lo + b[i].hi);
            c[i] = Interval(mid[i]);
            cs = cs + c[i];
        }
        c[n - 1] = Interval(1.0) - cs;
        mid[n - 1] = 0.5 * (c[n - 1].lo + c[n - 1].hi);
        Dc = Interval(-INF, INF);
        bool interior = c[n - 1].lo > 0.0;
        for (std::size_t i = 0; i + 1 < n; ++i)
            if (!(mid[i] > 0.0)) interior = false;
        if (!interior) return true;

        std::vector<Interval> lgc, ec;
        model_.lnGammaInterval(T_, c, lgc, ec);
        Dc = natural(c, ec);
        if (!centred_) return true;
        for (std::size_t i = 0; i < n; ++i)
            if (!(y[i].lo > 0.0)) return true;     // touches a face: first order

        //  Mean-value form on the simplex about c.
        std::vector<Interval> g(n);
        for (std::size_t i = 0; i < n; ++i) g[i] = ilog(y[i]) + lg[i] - h_[i];
        Interval mv = Dc;
        for (std::size_t i = 0; i + 1 < n; ++i)
            mv = mv + (g[i] - g[n - 1]) * (b[i] - c[i]);
        if (mv.lo > lb) lb = mv.lo;
        return true;
    }

private:
    //  Natural extension of D: sum_i ( y_i ln y_i + y_i (e_i - h_i) ).
    Interval natural(const std::vector<Interval>& y, const std::vector<Interval>& e) const
    {
        Interval d(0.0);
        for (std::size_t i = 0; i < n_; ++i)
            d = d + iylny(y[i]) + y[i] * (e[i] - h_[i]);
        return d;
    }

    const ActivityModel& model_;
    scalar T_;
    std::size_t n_;
    bool centred_;
    std::vector<Interval> h_;
};

//  "" when the feed can be certified; otherwise why not.
std::string feedRefusal(const ActivityModel& model, const sVector& z)
{
    if (z.size() != model.n())
        return "the feed has " + std::to_string(z.size())
             + " components and the activity model " + std::to_string(model.n());
    if (z.size() < 2)
        return "a single component has no composition to test";
    scalar s = 0.0;
    for (std::size_t i = 0; i < z.size(); ++i)
    {
        if (!(z[i] > 0.0))
            return "feed component " + std::to_string(i)
                 + " has z <= 0: the certificate needs every z_i > 0"
                   " (certify the mixture without that component)";
        s += z[i];
    }
    if (!(std::fabs(s - 1.0) < 1.0e-9))
        return "the feed mole fractions do not sum to 1";
    return "";
}

std::string num(const char* fmt, double v)
{
    char buf[64];
    std::snprintf(buf, sizeof buf, fmt, v);
    return buf;
}

} // namespace

const char* StabilityCertificate::verdictWord() const
{
    switch (verdict)
    {
        case StabilityVerdict::ProvenStable:   return "PROVEN STABLE";
        case StabilityVerdict::Unstable:       return "UNSTABLE";
        case StabilityVerdict::Undecided:      return "UNDECIDED";
        case StabilityVerdict::NotCertifiable: return "NOT CERTIFIABLE";
    }
    return "UNDECIDED";
}

std::string StabilityCertificate::sentence() const
{
    const std::string state = "(T = " + num("%.6g", T) + " K, P = " + num("%.6g", P) + " Pa)";
    const std::string scope = "the model and parameters as stored, at " + state;
    std::string s = verdictWord();
    switch (verdict)
    {
        case StabilityVerdict::ProvenStable:
            s += ": tm >= -" + num("%.0e", eps) + " for every trial composition ("
               + std::to_string(boxes) + " boxes of " + std::to_string(boxBudget)
               + "); proven for " + scope;
            break;
        case StabilityVerdict::Unstable:
        {
            s += ": tm <= " + num("%.4e", tmUpper) + " (below -" + num("%.0e", eps)
               + ") at y = (";
            for (std::size_t i = 0; i < point.size(); ++i)
                s += (i ? ", " : "") + num("%.6f", point[i]);
            s += "), D in [" + num("%.6e", DLower) + ", " + num("%.6e", DUpper) + "] ("
               + std::to_string(boxes) + " boxes); proven for " + scope;
            break;
        }
        case StabilityVerdict::Undecided:
            s += ": " + std::to_string(boxes) + " boxes used (budget "
               + std::to_string(boxBudget) + "), " + std::to_string(pending)
               + " pending, " + std::to_string(unresolved)
               + " unresolved; tm >= -" + num("%.0e", eps)
               + " neither proven nor refuted for " + scope;
            break;
        case StabilityVerdict::NotCertifiable:
            s += ": " + reason + "; nothing proven for " + scope;
            break;
    }
    return s;
}

std::string StabilityCertificate::assumptions()
{
    return "assumptions of the proof: + - * / in IEEE-754 round-to-nearest, each"
           " result widened one ulp outward (no assumption);\n"
           "exp, log and log1p of the C library ASSUMED accurate to 1 ulp and"
           " widened 2 ulp; parameters, T and feed as the stored doubles.";
}

StabilityCertificate certifyLiquidStability(
    const ActivityModel& model, scalar T, scalar P, const sVector& z,
    const StabilityCertificateOptions& opt)
{
    StabilityCertificate r;
    r.model = model.modelName();
    r.T = T; r.P = P; r.eps = opt.eps; r.boxBudget = opt.maxBoxes;
    r.lowestBound = INF;

    r.reason = model.notCertifiableReason();
    if (r.reason.empty()) r.reason = feedRefusal(model, z);
    if (r.reason.empty() && !(opt.eps > 0.0))
        r.reason = "eps must be positive";
    if (!r.reason.empty())
    {
        r.verdict = StabilityVerdict::NotCertifiable;
        return r;
    }

    const std::size_t n = z.size();
    const Bounder B(model, T, z, opt.centredForm);
    //  D >= thr proves tm >= -eps: thr is -ln(1 + eps) rounded UP.  D < thrDn
    //  at a point shows tm < -eps there: thrDn is the same number rounded DOWN.
    const double l = -std::log1p(opt.eps);
    const double thr = Interval::up(Interval::up(l));
    const double thrDn = Interval::down(Interval::down(Interval::down(Interval::down(l))));

    std::deque<std::vector<Interval>> stack;
    stack.push_back(std::vector<Interval>(n - 1, Interval(0.0, 1.0)));
    bool decided = true;
    sVector mid;
    while (!stack.empty())
    {
        if (r.boxes >= opt.maxBoxes) { decided = false; break; }
        std::vector<Interval> b;
        if (r.boxes < opt.breadthFirst) { b = std::move(stack.front()); stack.pop_front(); }
        else                            { b = std::move(stack.back());  stack.pop_back(); }
        ++r.boxes;
        double lb = 0.0;
        Interval Dc;
        if (!B.bound(b, lb, Dc, mid)) { ++r.infeasible; continue; }
        if (Dc.hi < thrDn)
        {
            r.verdict = StabilityVerdict::Unstable;
            r.point = mid;
            r.DLower = Dc.lo; r.DUpper = Dc.hi;
            //  tm at the best scale s = exp(-D): 1 - exp(-D), enclosed.
            const Interval tm = Interval(1.0) - iexp(-Dc);
            r.tmLower = tm.lo; r.tmUpper = tm.hi;
            r.pending = static_cast<long>(stack.size());
            return r;
        }
        if (lb >= thr) { r.lowestBound = std::min(r.lowestBound, lb); continue; }
        std::size_t k = 0;
        double w = -1.0;
        for (std::size_t i = 0; i + 1 < n; ++i)
            if (b[i].width() > w) { w = b[i].width(); k = i; }
        r.narrowest = std::min(r.narrowest, w);
        //  A box on the level set D = threshold can never be decided: under
        //  minWidth it is left unresolved and the verdict cannot be PROVEN.
        if (w < opt.minWidth) { ++r.unresolved; continue; }
        const double c = 0.5 * (b[k].lo + b[k].hi);
        std::vector<Interval> b2 = b;
        b[k].hi = c; b2[k].lo = c;
        stack.push_back(std::move(b));
        stack.push_back(std::move(b2));
    }
    r.pending = static_cast<long>(stack.size());
    r.verdict = (decided && r.unresolved == 0) ? StabilityVerdict::ProvenStable
                                               : StabilityVerdict::Undecided;
    return r;
}

bool stabilityBoxBound(const ActivityModel& model, scalar T, const sVector& z,
                       const std::vector<Interval>& box, bool centredForm,
                       scalar& lowerBound)
{
    const std::string why = model.notCertifiableReason();
    if (!why.empty()) throw std::runtime_error("stabilityBoxBound: " + why);
    const Bounder B(model, T, z, centredForm);
    Interval Dc;
    sVector mid;
    return B.bound(box, lowerBound, Dc, mid);
}

} // namespace Choupo::solver
