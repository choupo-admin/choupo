/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  c550_interval_tm_measure -- C550 slice S2a: a MEASUREMENT, not a capability.

  Question.  Can interval bound-and-bisect PROVE that a liquid is stable, i.e.
  that the tangent-plane distance of the stored NRTL model is nowhere below
  -eps, within a declared box budget?  Criterion of the slice (design section
  4, row S2a): water/ethanol/benzene 0.3/0.6/0.1 at 298.15 K proven
  tm >= -1e-4 within 200 000 boxes.

  What is bounded.  With Y = s y (sum y = 1) the engine's
      tm(Y) = 1 + sum_i Y_i (ln Y_i + ln gamma_i(y) - h_i - 1),
      h_i = ln(z_i gamma_i(z))               (src/solver/StabilityTest.cpp)
  is 1 + s (ln s + D(y) - 1), smallest at s = exp(-D):  min_s tm = 1 - exp(-D),
      D(y) = sum_i y_i ln y_i + g^E(y)/RT - sum_i y_i h_i .
  So  tm >= -eps for every Y > 0  <=>  D(y) >= -ln(1 + eps) on the simplex.
  g^E/RT = sum_i y_i N_i/D_i,  N_i = sum_j tau_ji G_ji y_j,
  D_i = sum_k G_ki y_k  (Renon & Prausnitz direction, NRTL.cpp).

  Two bounds on a box of (y_1 .. y_{n-1}), y_n = 1 - sum:
   FIRST ORDER  the natural interval extension of D: closed-form range of
                y ln y, each quotient N_i/D_i by interval division clamped to
                [min_j tau_ji, max_j tau_ji] (a weighted mean of the tau_ji).
   CENTRED      (the ONE improvement measured here) the mean-value form on the
                simplex about the box centre c:
                    D(y) >= D(c) + sum_{i<n} ([g_i] - [g_n]) (y_i - c_i),
                    g_i = ln y_i + ln gamma_i(y) - h_i   (interval over the box)
                which uses sum (y_i - c_i) = 0 exactly.  At the tangent point
                the reduced gradient is zero, so its enclosure has width O(w)
                and the bound errs by O(w^2): second order where the first
                order form stalls.  It needs the interval of ln gamma (first
                derivatives of g^E), NOT an interval Hessian and NOT the
                interval-Newton test; the lower bound used is the larger of
                the two forms.  Where a box touches y_i = 0 the centred form
                is not defined and the first-order bound stands alone.

  Rigor and its assumptions (printed by the run):
   * + - * / are IEEE-754 round-to-nearest, each result widened outward by one
     ulp (nextafter) -- an enclosure with no assumption on the rounding mode;
   * libm exp, log, log1p are ASSUMED accurate to 1 ulp; each is widened by
     2 ulp.  This is an assumption about the C library, not a proof;
   * the model is the stored one: the decimal parameters below converted to
     doubles, T = 298.15 as a double, the feed as doubles.
  A verdict PROVEN is therefore "for the model and parameters as stored, at
  T, under the libm assumption".

  Parameters: the preferred (`binary`) sets of the catalogue records, which
  the VLLE cases vlle07 / vlle08 carry verbatim:
    data/standards/parameters/NRTL/ethanol-water.dat:62-68
    data/standards/parameters/NRTL/benzene-ethanol.dat:77-83
    data/standards/parameters/NRTL/benzene-water.dat:91-97
  The point evaluation is checked against the engine (NRTL::gamma and
  solver::michelsenTPD with maxIter 0) to 1e-10.

  Build (after `make all`, project root; one job, low priority):
    nice -n 19 g++ -std=c++17 -O2 -I src test/c550_interval_tm_measure.cpp \
        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc \
        -o build/linux64Gcc/c550_interval_tm_measure
  Run:  build/linux64Gcc/c550_interval_tm_measure [budget=200000]
\*---------------------------------------------------------------------------*/
#include "core/Dictionary.H"
#include "solver/StabilityTest.H"
#include "thermo/activityCoefficient/NRTL.H"
#include "thermo/phase/Phase.H"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <deque>
#include <limits>
#include <random>
#include <string>
#include <vector>

using namespace Choupo;

// ---------------------------------------------------------------- intervals
static const double INF = std::numeric_limits<double>::infinity();
static inline double dn(double v) { return std::nextafter(v, -INF); }
static inline double up(double v) { return std::nextafter(v,  INF); }

struct I
{
    double lo, hi;
    I() : lo(0), hi(0) {}
    I(double v) : lo(v), hi(v) {}
    I(double a, double b) : lo(a), hi(b) {}
    double width() const { return hi - lo; }
};
static inline I operator+(const I& a, const I& b) { return I(dn(a.lo + b.lo), up(a.hi + b.hi)); }
static inline I operator-(const I& a, const I& b) { return I(dn(a.lo - b.hi), up(a.hi - b.lo)); }
static inline I operator-(const I& a) { return I(-a.hi, -a.lo); }
static inline I operator*(const I& a, const I& b)
{
    const double p1 = a.lo * b.lo, p2 = a.lo * b.hi, p3 = a.hi * b.lo, p4 = a.hi * b.hi;
    return I(dn(std::min(std::min(p1, p2), std::min(p3, p4))),
             up(std::max(std::max(p1, p2), std::max(p3, p4))));
}
//  Division by a strictly positive interval only (checked by the caller).
static inline I operator/(const I& a, const I& b)
{
    const double q1 = a.lo / b.lo, q2 = a.lo / b.hi, q3 = a.hi / b.lo, q4 = a.hi / b.hi;
    return I(dn(std::min(std::min(q1, q2), std::min(q3, q4))),
             up(std::max(std::max(q1, q2), std::max(q3, q4))));
}
static inline I intersect(const I& a, const I& b) { return I(std::max(a.lo, b.lo), std::min(a.hi, b.hi)); }
//  libm ASSUMED within 1 ulp; widened by 2.
static inline I iexp(const I& a) { return I(std::max(0.0, dn(dn(std::exp(a.lo)))), up(up(std::exp(a.hi)))); }
static inline I ilog(const I& a) { return I(dn(dn(std::log(a.lo))), up(up(std::log(a.hi)))); }  // a.lo > 0
//  Closed-form range of y ln y on [a, b], 0 <= a <= b: convex, minimum -1/e
//  at 1/e, so max at an endpoint, min at an endpoint unless 1/e is inside.
static inline I ylny(const I& y)
{
    auto f = [](double v) -> I
    {
        if (v <= 0.0) return I(0.0);
        return I(v) * ilog(I(v));
    };
    const I fa = f(y.lo), fb = f(y.hi);
    double lo = std::min(fa.lo, fb.lo);
    const double hi = std::max(fa.hi, fb.hi);
    static const double E_LO = dn(dn(std::exp(-1.0))), E_HI = up(up(std::exp(-1.0)));
    if (y.lo <= E_HI && y.hi >= E_LO) lo = std::min(lo, -E_HI);   // -1/e >= -E_HI
    return I(lo, hi);
}

// -------------------------------------------------------------------- model
struct Pair { int i, j; double a_ij, b_ij, a_ji, b_ji, alpha; const char* ni; const char* nj; };

struct Model
{
    int n = 0;
    double T = 298.15;
    std::vector<std::string> names;
    std::vector<Pair> pairs;
    std::vector<double> tau, G;      // point values, row-major [i*n+j]
    std::vector<I> tauI, GI;         // enclosures
    std::vector<I> tauCol;           // [min_j tau_ji, max_j tau_ji] per i

    void build()
    {
        tau.assign(n * n, 0.0); G.assign(n * n, 1.0);
        tauI.assign(n * n, I(0.0)); GI.assign(n * n, I(1.0));
        for (const auto& p : pairs)
        {
            auto set = [&](int i, int j, double a, double b)
            {
                tau[i * n + j] = a + b / T;
                G[i * n + j] = std::exp(-p.alpha * tau[i * n + j]);
                tauI[i * n + j] = I(a) + I(b) / I(T);
                GI[i * n + j] = iexp(-(I(p.alpha) * tauI[i * n + j]));
            };
            set(p.i, p.j, p.a_ij, p.b_ij);
            set(p.j, p.i, p.a_ji, p.b_ji);
        }
        tauCol.assign(n, I(0.0));
        for (int i = 0; i < n; ++i)
        {
            double lo = INF, hi = -INF;
            for (int j = 0; j < n; ++j)
            {
                lo = std::min(lo, tauI[j * n + i].lo);
                hi = std::max(hi, tauI[j * n + i].hi);
            }
            tauCol[i] = I(lo, hi);
        }
    }

    // ---- point evaluation (plain doubles)
    std::vector<double> lnGamma(const std::vector<double>& x) const
    {
        std::vector<double> N(n, 0.0), D(n, 0.0), out(n, 0.0);
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j)
            {
                N[i] += tau[j * n + i] * G[j * n + i] * x[j];
                D[i] += G[j * n + i] * x[j];
            }
        for (int i = 0; i < n; ++i)
        {
            double s = N[i] / D[i];
            for (int j = 0; j < n; ++j)
                s += x[j] * G[i * n + j] / D[j] * (tau[i * n + j] - N[j] / D[j]);
            out[i] = s;
        }
        return out;
    }
    std::vector<double> hOf(const std::vector<double>& z) const
    {
        auto lg = lnGamma(z);
        std::vector<double> h(n);
        for (int i = 0; i < n; ++i) h[i] = std::log(z[i]) + lg[i];
        return h;
    }
    //  The engine's tm at a raw Y (StabilityTest.cpp evalTm).
    double tmPoint(const std::vector<double>& Y, const std::vector<double>& h) const
    {
        double s = 0.0;
        for (double v : Y) s += v;
        std::vector<double> y(n);
        for (int i = 0; i < n; ++i) y[i] = Y[i] / s;
        auto lg = lnGamma(y);
        double tm = 1.0;
        for (int i = 0; i < n; ++i) tm += Y[i] * (std::log(Y[i]) + lg[i] - h[i] - 1.0);
        return tm;
    }
    double DPoint(const std::vector<double>& y, const std::vector<double>& h) const
    {
        auto lg = lnGamma(y);
        double d = 0.0;
        for (int i = 0; i < n; ++i)
            if (y[i] > 0.0) d += y[i] * (std::log(y[i]) + lg[i] - h[i]);
        return d;
    }

    // ---- interval evaluation
    //  q_i = N_i/D_i, clamped to the range of the tau_ji it is a mean of.
    void quotients(const std::vector<I>& y, std::vector<I>& q, std::vector<I>& t) const
    {
        q.assign(n, I(0.0)); t.assign(n, I(0.0, 1.0));
        for (int i = 0; i < n; ++i)
        {
            I N(0.0), D(0.0), S(0.0);
            for (int j = 0; j < n; ++j)
            {
                const I gy = GI[j * n + i] * y[j];
                N = N + tauI[j * n + i] * gy;
                D = D + gy;
                if (j != i) S = S + gy;
            }
            q[i] = tauCol[i];
            if (D.lo > 0.0) q[i] = intersect(N / D, tauCol[i]);
            //  t_i = y_i / D_i = y_i / (y_i + S): increasing in y_i,
            //  decreasing in S; its exact range over the box.
            double tlo = 0.0, thi = 1.0;
            if (y[i].lo > 0.0) tlo = std::max(0.0, (I(y[i].lo) / (I(y[i].lo) + I(S.hi))).lo);
            if (S.lo > 0.0)    thi = std::min(1.0, (I(y[i].hi) / (I(y[i].hi) + I(S.lo))).hi);
            t[i] = I(tlo, thi);
        }
    }
    I lnGammaI(int i, const std::vector<I>& q, const std::vector<I>& t) const
    {
        I s = q[i];
        for (int j = 0; j < n; ++j)
            s = s + t[j] * GI[i * n + j] * (tauI[i * n + j] - q[j]);
        return s;
    }
    std::vector<I> hI(const std::vector<double>& z) const
    {
        std::vector<I> y(n), q, t, h(n);
        for (int i = 0; i < n; ++i) y[i] = I(z[i]);
        quotients(y, q, t);
        for (int i = 0; i < n; ++i) h[i] = ilog(I(z[i])) + lnGammaI(i, q, t);
        return h;
    }
    //  Natural extension of D over the n intervals y.
    I DNatural(const std::vector<I>& y, const std::vector<I>& q, const std::vector<I>& h) const
    {
        I d(0.0);
        for (int i = 0; i < n; ++i) d = d + ylny(y[i]) + y[i] * (q[i] - h[i]);
        return d;
    }
};

// ------------------------------------------------------------ the bisection
static const double MIN_WIDTH = 1.0e-12;
enum class Verdict { Proven, Unstable, Undecided };
struct Run
{
    Verdict v = Verdict::Undecided;
    long boxes = 0;          // boxes whose bound was evaluated
    long infeasible = 0;     // of those, discarded as outside the simplex
    long pending = 0;        // boxes left on the stack at the budget
    long unresolved = 0;     // boxes narrower than MIN_WIDTH, not decided
    double minWidth = 1.0;   // narrowest box bisected
    double worstLB = INF;    // lowest bound among discarded boxes
    double seconds = 0.0;
    std::vector<double> point;   // the unstable point, if found
    double Dpoint = 0.0;
};

struct Bounder
{
    const Model& m;
    std::vector<I> h;
    bool centred;
    Bounder(const Model& mm, const std::vector<double>& z, bool c) : m(mm), h(mm.hI(z)), centred(c) {}

    //  Returns false when the box holds no point of the simplex.  lb is a
    //  rigorous lower bound of D on box-and-simplex; ubMid an upper bound of
    //  D at the centre (INF when the centre is not on the simplex).
    bool bound(std::vector<I> b, double& lb, double& ubMid, std::vector<double>& mid) const
    {
        const int n = m.n;
        //  Tighten with y_n >= 0: y_i <= 1 - sum of the others' lower ends.
        I sumAll(0.0);
        for (int i = 0; i < n - 1; ++i) sumAll = sumAll + b[i];
        if (sumAll.lo > 1.0) return false;
        for (int i = 0; i < n - 1; ++i)
        {
            I others(0.0);
            for (int k = 0; k < n - 1; ++k) if (k != i) others = others + I(b[k].lo);
            const double cap = (I(1.0) - others).hi;
            if (cap < b[i].hi) b[i].hi = cap;
            if (b[i].hi < b[i].lo) return false;
        }
        std::vector<I> y(n);
        I s(0.0);
        for (int i = 0; i < n - 1; ++i) { y[i] = b[i]; s = s + b[i]; }
        y[n - 1] = I(1.0) - s;
        if (y[n - 1].hi < 0.0) return false;
        if (y[n - 1].lo < 0.0) y[n - 1].lo = 0.0;

        std::vector<I> q, t;
        m.quotients(y, q, t);
        lb = m.DNatural(y, q, h).lo;

        //  The centre, as a point of the simplex: c_n = 1 - sum c_i enclosed.
        std::vector<I> c(n);
        I cs(0.0);
        mid.assign(n, 0.0);
        for (int i = 0; i < n - 1; ++i)
        {
            mid[i] = 0.5 * (b[i].lo + b[i].hi);
            c[i] = I(mid[i]); cs = cs + c[i];
        }
        c[n - 1] = I(1.0) - cs;
        mid[n - 1] = 0.5 * (c[n - 1].lo + c[n - 1].hi);
        ubMid = INF;
        bool interior = c[n - 1].lo > 0.0;
        for (int i = 0; i < n - 1; ++i) if (!(mid[i] > 0.0)) interior = false;
        if (!interior) return true;

        std::vector<I> qc, tc;
        m.quotients(c, qc, tc);
        const I Dc = m.DNatural(c, qc, h);
        ubMid = Dc.hi;
        if (!centred) return true;
        for (int i = 0; i < n; ++i) if (!(y[i].lo > 0.0)) return true;

        //  Mean-value form on the simplex about c.
        std::vector<I> g(n);
        for (int i = 0; i < n; ++i) g[i] = ilog(y[i]) + m.lnGammaI(i, q, t) - h[i];
        I mv = Dc;
        for (int i = 0; i < n - 1; ++i)
            mv = mv + (g[i] - g[n - 1]) * (b[i] - c[i]);
        if (mv.lo > lb) lb = mv.lo;
        return true;
    }
};

static Run certify(const Model& m, const std::vector<double>& z, double eps, long budget, bool centred)
{
    Run r;
    const auto t0 = std::chrono::steady_clock::now();
    Bounder B(m, z, centred);
    //  D >= thr proves tm >= -eps;  thr >= -ln(1+eps) rounded UP.
    const double thr = up(up(-std::log1p(eps)));
    const double thrDn = dn(dn(dn(dn(-std::log1p(eps)))));
    //  Order: breadth first for the first BREADTH boxes (coarse centres find
    //  an instability early, as the engine's starts do), then depth first
    //  (bounded memory).  The order does not change the count of a PROVEN run:
    //  every box is bounded once whatever the order.
    const long BREADTH = 20000;
    std::deque<std::vector<I>> stack;
    stack.push_back(std::vector<I>(m.n - 1, I(0.0, 1.0)));
    bool decided = true;
    std::vector<double> mid;
    while (!stack.empty())
    {
        if (r.boxes >= budget) { decided = false; break; }
        std::vector<I> b;
        if (r.boxes < BREADTH) { b = std::move(stack.front()); stack.pop_front(); }
        else                   { b = std::move(stack.back());  stack.pop_back(); }
        ++r.boxes;
        double lb = 0.0, ubMid = INF;
        if (!B.bound(b, lb, ubMid, mid)) { ++r.infeasible; continue; }
        if (ubMid < thrDn)
        {
            r.v = Verdict::Unstable; r.point = mid; r.Dpoint = ubMid;
            r.pending = static_cast<long>(stack.size());
            r.seconds = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
            return r;
        }
        if (lb >= thr) { r.worstLB = std::min(r.worstLB, lb); continue; }
        int k = 0; double w = -1.0;
        for (int i = 0; i < m.n - 1; ++i)
            if (b[i].width() > w) { w = b[i].width(); k = i; }
        r.minWidth = std::min(r.minWidth, w);
        //  A box on the level set D = threshold can never be decided: below
        //  MIN_WIDTH it is left unresolved and the verdict cannot be PROVEN.
        if (w < MIN_WIDTH) { ++r.unresolved; continue; }
        const double c = 0.5 * (b[k].lo + b[k].hi);
        std::vector<I> b2 = b;
        b[k].hi = c; b2[k].lo = c;
        stack.push_back(std::move(b));
        stack.push_back(std::move(b2));
    }
    r.pending = static_cast<long>(stack.size());
    r.v = (decided && r.unresolved == 0) ? Verdict::Proven : Verdict::Undecided;
    r.seconds = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
    return r;
}

// ------------------------------------------------------- the engine's model
class ProbePhase : public Phase
{
public:
    ProbePhase(const NRTL& m) : m_(m) {}
    const std::string& name() const override { return name_; }
    const std::string& typeName() const override { return type_; }
    sVector fEffective(scalar, scalar, const sVector& x) const override { return x; }
    sVector activityCoefficients(scalar T, const sVector& x) const override { return m_.gamma(T, x); }
private:
    const NRTL& m_;
    std::string name_ = "probe", type_ = "liquid";
};

static NRTL engineModel(const Model& m)
{
    std::string s = "pairs ( ";
    char buf[512];
    for (const auto& p : m.pairs)
    {
        std::snprintf(buf, sizeof buf,
            "{ i %s; j %s; a_ij %.10f; b_ij %.10f; a_ji %.10f; b_ji %.10f; alpha %.10f; } ",
            p.ni, p.nj, p.a_ij, p.b_ij, p.a_ji, p.b_ji, p.alpha);
        s += buf;
    }
    s += ");\n";
    return NRTL(Dictionary::fromString(s, "c550_interval_tm_measure"), m.names);
}

//  Engine tmMin with maxIter 0 = the minimum of tm over the starts as given
//  (the n biased vertices, the perturbed feed, then the extra raw Y); the
//  same minimum from this file's point evaluation.
static double engineCheck(const Model& m, const NRTL& eng, const std::vector<double>& z,
                          const std::vector<double>& Yextra, double& mine, int& probe)
{
    ProbePhase ph(eng);
    solver::StabilityStarts st;
    st.compositions.push_back(Yextra);
    const auto res = solver::michelsenTPD(ph, m.T, 101325.0, z, -1.0e-3, 0, 1.0e-6, st);
    probe = res.probeIndex;
    const auto h = m.hOf(z);
    const int n = m.n;
    mine = INF;
    for (int k = 0; k < n; ++k)
    {
        std::vector<double> Y(n, (1.0 - 0.99) / std::max(n - 1, 1));
        Y[k] = 0.99;
        mine = std::min(mine, m.tmPoint(Y, h));
    }
    {
        std::vector<double> Y(n);
        double s = 0.0;
        for (int i = 0; i < n; ++i) { Y[i] = std::max(1.0e-6, z[i] + (i == 0 ? 0.05 : -0.05)); s += Y[i]; }
        for (auto& v : Y) v /= s;
        mine = std::min(mine, m.tmPoint(Y, h));
    }
    mine = std::min(mine, m.tmPoint(Yextra, h));
    return res.tmMin;
}

static const char* word(Verdict v)
{
    return v == Verdict::Proven ? "PROVEN" : v == Verdict::Unstable ? "UNSTABLE" : "UNDECIDED";
}

int main(int argc, char** argv)
{
    const long budget = argc > 1 ? std::atol(argv[1]) : 200000;

    //  The catalogue's preferred sets (file:line in the header).
    const Pair EW{0, 1, -2.30868844, 804.73962627, 5.12458889, -1255.41078574, 0.30000000, "ethanol", "water"};
    const Pair EB{0, 1, 0.0, 158.84169614, 0.0, 529.37627733, 0.30000000, "ethanol", "benzene"};
    const Pair BW{0, 1, -4.81337487, 2998.99064462, 1.73792402, 1556.88047758, 0.32352424, "benzene", "water"};
    auto at = [](Pair p, int i, int j) { p.i = i; p.j = j; return p; };

    Model tern;                       // water, ethanol, benzene
    tern.n = 3; tern.names = {"water", "ethanol", "benzene"};
    tern.pairs = {at(EW, 1, 0), at(EB, 1, 2), at(BW, 2, 0)};
    tern.build();
    Model binEW;                      // ethanol, water
    binEW.n = 2; binEW.names = {"ethanol", "water"};
    binEW.pairs = {at(EW, 0, 1)};
    binEW.build();
    Model binEB;                      // ethanol, benzene
    binEB.n = 2; binEB.names = {"ethanol", "benzene"};
    binEB.pairs = {at(EB, 0, 1)};
    binEB.build();

    std::printf("C550 S2a -- interval bound-and-bisect of the tangent-plane distance (NRTL, 298.15 K)\n");
    std::printf("assumptions: + - * / round-to-nearest, widened 1 ulp outward per operation;\n");
    std::printf("             exp, log, log1p of libm ASSUMED within 1 ulp, widened 2 ulp;\n");
    std::printf("             parameters, T and feed as stored doubles.  Budget %ld boxes.\n\n", budget);

    // ---- 1. point evaluation against the engine
    int fail = 0;
    {
        const NRTL eng = engineModel(tern);
        std::mt19937 rng(7);
        std::uniform_real_distribution<double> U(0.01, 1.0);
        double worst = 0.0;
        for (int it = 0; it < 200; ++it)
        {
            std::vector<double> x{U(rng), U(rng), U(rng)};
            const double s = x[0] + x[1] + x[2];
            for (auto& v : x) v /= s;
            const auto ge = eng.gamma(tern.T, x);
            const auto lg = tern.lnGamma(x);
            for (int i = 0; i < 3; ++i) worst = std::max(worst, std::fabs(std::log(ge[i]) - lg[i]));
        }
        std::printf("1. ln gamma, this file against NRTL::gamma, 200 random ternary points: max |diff| %.3e\n", worst);
        if (!(worst < 1.0e-10)) ++fail;

        struct Chk { std::vector<double> z, Y; const char* what; };
        const std::vector<Chk> chk = {
            {{0.3, 0.6, 0.1},    {0.28, 0.61, 0.10},   "feed .3/.6/.1, Y near the feed (sum 0.99)"},
            {{0.55, 0.05, 0.40}, {0.02, 0.03, 0.95},   "feed .55/.05/.40, Y benzene-rich"},
            {{0.3, 0.6, 0.1},    {0.60, 0.25, 0.20},   "feed .3/.6/.1, Y water-rich (sum 1.05)"}};
        for (const auto& c : chk)
        {
            double mine = 0.0; int probe = -1;
            const double e = engineCheck(tern, eng, c.z, c.Y, mine, probe);
            std::printf("   tm, engine michelsenTPD(maxIter 0) %.15e  this file %.15e  |diff| %.2e  (start %d; %s)\n",
                        e, mine, std::fabs(e - mine), probe, c.what);
            if (!(std::fabs(e - mine) < 1.0e-10)) ++fail;
        }
        std::printf("   (start 0-2 = the biased vertices, 3 = the perturbed feed, 4 = the extra Y: three distinct points)\n");
    }

    // ---- 2. soundness of both bounds by sampling (not a proof; a tripwire)
    {
        std::mt19937 rng(11);
        std::uniform_real_distribution<double> U(0.0, 1.0);
        const std::vector<double> z{0.3, 0.6, 0.1};
        const auto h = tern.hOf(z);
        Bounder Bn(tern, z, false), Bc(tern, z, true);
        long viol = 0, tested = 0;
        for (int it = 0; it < 20000; ++it)
        {
            const double w = std::pow(10.0, -4.0 + 3.7 * U(rng));
            double c0 = U(rng), c1 = U(rng);
            if (c0 + c1 > 1.0) { c0 = 1.0 - c0; c1 = 1.0 - c1; }
            std::vector<I> b{I(std::max(0.0, c0 - w), std::min(1.0, c0 + w)),
                             I(std::max(0.0, c1 - w), std::min(1.0, c1 + w))};
            double lbN = 0, lbC = 0, ub = 0; std::vector<double> mid;
            if (!Bn.bound(b, lbN, ub, mid)) continue;
            Bc.bound(b, lbC, ub, mid);
            for (int s = 0; s < 20; ++s)
            {
                const double y0 = b[0].lo + U(rng) * b[0].width();
                const double y1 = b[1].lo + U(rng) * b[1].width();
                if (y0 + y1 >= 1.0) continue;
                const double D = tern.DPoint({y0, y1, 1.0 - y0 - y1}, h);
                ++tested;
                if (D < lbN - 1e-13 || D < lbC - 1e-13) ++viol;
            }
        }
        std::printf("2. soundness tripwire: %ld sampled points in 20000 random boxes, %ld below a bound\n", tested, viol);
        if (viol) ++fail;
    }

    // ---- 3. width against box size, box centred on the feed .3/.6/.1
    {
        const std::vector<double> z{0.3, 0.6, 0.1};
        Bounder Bn(tern, z, false), Bc(tern, z, true);
        std::printf("3. lower bound of D on a box of half-width w about the feed .3/.6/.1 (D = 0 at the feed)\n");
        std::printf("   %-9s %-14s %-14s\n", "w", "first order", "centred");
        for (double w : {1e-1, 3e-2, 1e-2, 3e-3, 1e-3, 1e-4, 1e-5})
        {
            std::vector<I> b{I(z[0] - w, z[0] + w), I(z[1] - w, z[1] + w)};
            double lbN = 0, lbC = 0, ub = 0; std::vector<double> mid;
            Bn.bound(b, lbN, ub, mid); Bc.bound(b, lbC, ub, mid);
            std::printf("   %-9.0e %-14.4e %-14.4e\n", w, lbN, lbC);
        }
    }

    // ---- 4. the table
    struct Case { const Model* m; std::vector<double> z; const char* label; };
    const std::vector<Case> cases = {
        {&binEW, {0.5, 0.5},          "ethanol/water .5/.5"},
        {&binEB, {0.5, 0.5},          "ethanol/benzene .5/.5"},
        {&tern,  {0.3, 0.6, 0.1},     "water/ethanol/benzene .3/.6/.1"},
        {&tern,  {0.55, 0.05, 0.40},  "water/ethanol/benzene .55/.05/.40"}};
    std::printf("4. verdicts (tm >= -eps for every Y; boxes = bounds evaluated)\n");
    std::printf("   %-34s %-7s %-11s %-10s %9s %9s %10s %9s\n",
                "feed", "eps", "bound", "verdict", "boxes", "pending", "minWidth", "wall s");
    Verdict criterion = Verdict::Undecided; long criterionBoxes = 0;
    for (const auto& c : cases)
        for (double eps : {1.0e-4, 1.0e-6, 1.0e-8})
            for (int centred = 0; centred < 2; ++centred)
            {
                const Run r = certify(*c.m, c.z, eps, budget, centred != 0);
                std::printf("   %-34s %-7.0e %-11s %-10s %9ld %9ld %10.2e %9.3f",
                            c.label, eps, centred ? "centred" : "first order", word(r.v),
                            r.boxes, r.pending, r.minWidth, r.seconds);
                if (r.v == Verdict::Unstable)
                {
                    std::printf("  D <= %.4e at (", r.Dpoint);
                    for (std::size_t i = 0; i < r.point.size(); ++i)
                        std::printf("%s%.4f", i ? ", " : "", r.point[i]);
                    std::printf(")");
                }
                std::printf("\n");
                std::fflush(stdout);
                if (c.m == &tern && c.z[0] == 0.3 && eps == 1.0e-4)
                {
                    if (r.v == Verdict::Proven && (criterion != Verdict::Proven || r.boxes < criterionBoxes))
                    { criterion = r.v; criterionBoxes = r.boxes; }
                }
            }
    std::printf("\nCRITERION (ternary .3/.6/.1, eps 1e-4, budget %ld): %s", budget,
                criterion == Verdict::Proven ? "MET" : "NOT MET");
    if (criterion == Verdict::Proven) std::printf(" in %ld boxes", criterionBoxes);
    std::printf("\n");
    return fail ? 1 : 0;
}
