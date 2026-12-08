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
        bool face = false;
        for (std::size_t i = 0; i < n; ++i)
            if (!(y[i].lo > 0.0)) face = true;
        if (face) return partialCentred(b, y, lg, c, lb);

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
    //  A box that touches a face y_i = 0 (the set F, free coordinates only):
    //  the gradient has ln y_i = -infinity there, so the centred form cannot
    //  run in those directions.  It runs in the OTHER free coordinates v
    //  (those with y_j.lo > 0), about their centres c_v, with the F
    //  coordinates u left as intervals:
    //      D(u, v) = D(u, c_v) + sum_{j in v} dD/dy_j (u, xi) (v_j - c_j),
    //      dD/dy_j = g_j - g_n  (enclosed over the whole box, finite because
    //      y_j and y_n are bounded away from 0),
    //  the segment from (u, v) to (u, c_v) lies in the box and, since
    //  y_n.lo > 0 (the box is inside the simplex whatever v), in the simplex.
    //  D(u, c_v) is a function of u alone (y_n = 1 - sum u - sum c_v), bounded
    //  by the natural extension, whose width is that of the F edges only.
    //  Requires y_n.lo > 0; otherwise nothing is added.
    bool partialCentred(const std::vector<Interval>& b, const std::vector<Interval>& y,
                        const std::vector<Interval>& lg,
                        const std::vector<Interval>& /*c*/, double& lb) const
    {
        const std::size_t n = n_;
        if (!(y[n - 1].lo > 0.0)) return true;
        std::vector<Interval> yp(n);
        Interval sp(0.0);
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            if (y[i].lo > 0.0) yp[i] = Interval(0.5 * (b[i].lo + b[i].hi));
            else               yp[i] = y[i];
            sp = sp + yp[i];
        }
        yp[n - 1] = Interval(1.0) - sp;
        if (!(yp[n - 1].lo > 0.0)) return true;
        std::vector<Interval> lgp, ep;
        model_.lnGammaInterval(T_, yp, lgp, ep);
        Interval mv = natural(yp, ep);
        const Interval gn = ilog(y[n - 1]) + lg[n - 1] - h_[n - 1];
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            if (!(y[i].lo > 0.0)) continue;
            const Interval gi = ilog(y[i]) + lg[i] - h_[i];
            mv = mv + (gi - gn) * (b[i] - yp[i]);
        }
        if (mv.lo > lb) lb = mv.lo;
        return true;
    }

    //  Natural extension of D: sum_i ( y_i ln y_i + y_i a_i ),  a_i = e_i - h_i.
    //  Each term is enclosed AS ONE function of y_i, not as a sum of the range
    //  of y ln y and the range of y a: for a >= a_lo and y >= 0 the term is at
    //  least f(y) = y ln y + a_lo y, convex with its minimum at exp(-1 - a_lo),
    //  and at most its larger end value with a_hi.  (The sum of two ranges
    //  charges the 1.2e-2 that y ln y spans on [0, 2e-3] to a bound whose
    //  true range there is a fraction of that.)
    Interval natural(const std::vector<Interval>& y, const std::vector<Interval>& e) const
    {
        Interval d(0.0);
        for (std::size_t i = 0; i < n_; ++i)
            d = d + term(y[i], e[i] - h_[i]);
        return d;
    }

    static Interval term(const Interval& y, const Interval& a)
    {
        const Interval loose = iylny(y) + y * a;
        if (!(std::isfinite(a.lo) && std::isfinite(a.hi) && y.lo >= 0.0)) return loose;
        auto f = [](double yv, double av) -> Interval
        {
            if (yv <= 0.0) return Interval(0.0);
            return Interval(yv) * (ilog(Interval(yv)) + Interval(av));
        };
        double lo = std::min(f(y.lo, a.lo).lo, f(y.hi, a.lo).lo);
        const double hi = std::max(f(y.lo, a.hi).hi, f(y.hi, a.hi).hi);
        const Interval ys = intersect(iexp(Interval(-1.0) - Interval(a.lo)), y);
        if (ys.lo <= ys.hi)
            lo = std::min(lo, (iylny(ys) + ys * Interval(a.lo)).lo);
        return Interval(std::max(lo, loose.lo), std::min(hi, loose.hi));
    }

    const ActivityModel& model_;
    scalar T_;
    std::size_t n_;
    bool centred_;
    std::vector<Interval> h_;
};

//  The model with its components reordered, so that the certifier's DEPENDENT
//  component (the last, y_n = 1 - sum of the others) is the feed's largest.
//  The centred form needs g_n = ln y_n + ln gamma_n - h_n over the box, and
//  y_n carries the sum of every edge's width: relative to a minor component
//  that width is what the first-order bound pays for (C655: butanol at 0.008
//  as the dependent one made rad g_n 1.1; water at 0.97 makes it 0.01).
//  perm[k] = the model's index of position k.  The model is not copied.
class PermutedActivityModel : public ActivityModel
{
public:
    PermutedActivityModel(const ActivityModel& full, std::vector<std::size_t> perm)
    : full_(full), perm_(std::move(perm)), name_(full.modelName()) {}

    std::size_t n() const override { return perm_.size(); }

    sVector gamma(scalar T, const sVector& x) const override
    {
        sVector xf(x.size());
        for (std::size_t k = 0; k < perm_.size(); ++k) xf[perm_[k]] = x[k];
        const sVector g = full_.gamma(T, xf);
        sVector r(x.size());
        for (std::size_t k = 0; k < perm_.size(); ++k) r[k] = g[perm_[k]];
        return r;
    }

    const std::string& modelName() const override { return name_; }

    std::string notCertifiableReason() const override
    {
        return full_.notCertifiableReason();
    }

    void lnGammaInterval(scalar T, const std::vector<Interval>& x,
                         std::vector<Interval>& lnGamma,
                         std::vector<Interval>& excessPart) const override
    {
        std::vector<Interval> xf(x.size());
        for (std::size_t k = 0; k < perm_.size(); ++k) xf[perm_[k]] = x[k];
        std::vector<Interval> lg, ex;
        full_.lnGammaInterval(T, xf, lg, ex);
        lnGamma.resize(x.size());
        excessPart.resize(x.size());
        for (std::size_t k = 0; k < perm_.size(); ++k)
        {
            lnGamma[k]    = lg[perm_[k]];
            excessPart[k] = ex[perm_[k]];
        }
    }

private:
    const ActivityModel& full_;
    std::vector<std::size_t> perm_;
    std::string name_;
};

//  The order of the certifier: the feed's largest component last.
std::vector<std::size_t> dependentLast(const sVector& z)
{
    std::size_t dep = 0;
    for (std::size_t i = 1; i < z.size(); ++i)
        if (z[i] > z[dep]) dep = i;
    //  The model's own last component stays dependent unless it is clearly
    //  minor (under half the largest): then the order of the boxes, and the
    //  composition an UNSTABLE answer exhibits, are those of the caller's.
    if (z.back() >= 0.5 * z[dep]) dep = z.size() - 1;
    std::vector<std::size_t> perm;
    for (std::size_t i = 0; i < z.size(); ++i)
        if (i != dep) perm.push_back(i);
    perm.push_back(dep);
    return perm;
}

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
    const std::vector<std::size_t> perm = dependentLast(z);
    const PermutedActivityModel pmodel(model, perm);
    sVector zp(n);
    for (std::size_t k = 0; k < n; ++k) zp[k] = z[perm[k]];
    const Bounder B(pmodel, T, zp, opt.centredForm);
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
            r.point.assign(n, 0.0);
            for (std::size_t k = 0; k < n; ++k) r.point[perm[k]] = mid[k];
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
    //  The box is given on the first n-1 components of the MODEL's order;
    //  the certifier works with the feed's largest component dependent, so
    //  the box is re-expressed on that order: the component that was the
    //  dependent one gets the interval 1 - sum of the others (a superset of
    //  the box-and-simplex, hence a bound that holds on the original set).
    const std::size_t n = z.size();
    const std::vector<std::size_t> perm = dependentLast(z);
    const PermutedActivityModel pmodel(model, perm);
    sVector zp(n);
    for (std::size_t k = 0; k < n; ++k) zp[k] = z[perm[k]];
    std::vector<Interval> full(n);
    Interval s(0.0);
    for (std::size_t i = 0; i + 1 < n; ++i) { full[i] = box[i]; s = s + box[i]; }
    full[n - 1] = Interval(1.0) - s;
    if (full[n - 1].lo < 0.0) full[n - 1].lo = 0.0;
    std::vector<Interval> bp(n - 1);
    for (std::size_t k = 0; k + 1 < n; ++k) bp[k] = full[perm[k]];
    const Bounder B(pmodel, T, zp, centredForm);
    Interval Dc;
    sVector mid;
    return B.bound(bp, lowerBound, Dc, mid);
}

} // namespace Choupo::solver
