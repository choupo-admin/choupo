/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS.  Required legal notices: see NOTICE.
-------------------------------------------------------------------------------
    The phase boundary of a fixed composition by continuation: the method,
    its equations and their source are in SaturationLine.H.
\*---------------------------------------------------------------------------*/

#include "SaturationLine.H"

#include "core/Advisory.H"
#include "solver/LU.H"
#include "solver/NewtonND.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <limits>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace saturationLine {

namespace {

const scalar kInf = std::numeric_limits<scalar>::infinity();
const scalar kNaN = std::numeric_limits<scalar>::quiet_NaN();

//  A converged point whose every |ln K| is below this is the trivial
//  solution (the two phases are one phase): refused, the step halved.
constexpr scalar kTrivialLnK = 1.0e-6;
//  The step in the specified variable below which the line is given up.
constexpr scalar kStepFloor = 1.0e-7;
//  A corrector that ends farther than this (in any ln variable) from its
//  prediction is abandoned (M&M p. 305: "too large steps being taken
//  during the iterative solution").
constexpr scalar kMaxMove = 0.5;

scalar sgn(scalar v) { return v > 0.0 ? 1.0 : (v < 0.0 ? -1.0 : 0.0); }

struct PhaseEval
{
    sVector lnphi;
    bool    liquidRoot = false;
};

struct Corrected
{
    sVector X;
    int     iterations = 0;
    bool    ok = false;
    scalar  residual = kInf;
};

//  The (C+2) system of the header for one composition and one beta.
struct System
{
    const ThermoPackage&     thermo;
    const EquationOfState*   eos = nullptr;     //  phi-phi: the one equation of state; else the K door
    sVector                  z;
    std::vector<std::size_t> act;               //  components present in z
    std::size_t              n = 0, m = 0;
    scalar                   beta = 0.0;
    bool                     analytic = false;
    scalar                   tol = 1.0e-9;
    mutable int              solves = 0;

    System(const ThermoPackage& th, const sVector& zIn, scalar tolIn) : thermo(th), tol(tolIn)
    {
        n = th.n();
        if (zIn.size() != n)
            throw std::runtime_error("saturationLine: the composition has "
                + std::to_string(zIn.size()) + " entries and the package "
                + std::to_string(n) + " components");
        scalar s = 0.0;
        for (scalar v : zIn)
        {
            if (!(v >= 0.0) || !std::isfinite(v))
                throw std::runtime_error("saturationLine: a mole fraction is negative or not finite");
            s += v;
        }
        if (!(s > 0.0)) throw std::runtime_error("saturationLine: the composition is empty");
        z.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            z[i] = zIn[i] / s;
            if (z[i] > 0.0) act.push_back(i);
        }
        m = act.size();
        if (m < 2)
            throw std::runtime_error("saturationLine: a pure component has a"
                " vapour-pressure curve, not a phase envelope; ask its saturation pressure");
        if (th.vleWorld() == "phiPhi")
        {
            eos = &th.eos();
            analytic = eos->hasAnalyticPhiDerivatives();
        }
    }

    //  ln phi of a phase at its own (normalised) composition, on the root
    //  with the lower Gibbs energy, never a pseudo-root (header).
    PhaseEval phase(scalar T, scalar P, const sVector& w) const
    {
        PhaseEval e;
        sVector phi;
        if (!eos->hasLiquidRoot()) phi = eos->phi(T, P, w);
        else
        {
            //  a label whose root is a pseudo-root here is not priced at all
            //  (pricing it would announce an extrapolation nobody uses)
            const bool pseudoV = eos->vapourRootIsPseudo(T, P, w);
            const bool pseudoL = eos->liquidRootIsPseudo(T, P, w);
            if (pseudoV && !pseudoL) { phi = eos->phiLiquid(T, P, w); e.liquidRoot = true; }
            else if (pseudoL && !pseudoV) phi = eos->phi(T, P, w);
            else
            {
                phi = eos->phi(T, P, w);
                const sVector phiL = eos->phiLiquid(T, P, w);
                scalar gV = 0.0, gL = 0.0;
                for (std::size_t i : act)
                {
                    gV += w[i] * std::log(phi[i]);
                    gL += w[i] * std::log(phiL[i]);
                }
                if (gL < gV) { phi = phiL; e.liquidRoot = true; }
            }
        }
        e.lnphi.assign(n, 0.0);
        for (std::size_t i : act)
            e.lnphi[i] = (phi[i] > 0.0 && std::isfinite(phi[i])) ? std::log(phi[i]) : kNaN;
        return e;
    }

    scalar molarVolume(scalar T, scalar P, const sVector& w, bool liquidRoot) const
    {
        return liquidRoot ? eos->molarVolumeLiquid(T, P, w) : eos->molarVolume(T, P, w);
    }

    //  eq. (13); x and y are NOT normalised (their sums differ from 1 until
    //  f_{C+1} = 0), Sx and Sy are their sums.
    bool state(const sVector& X, scalar& T, scalar& P, sVector& x, sVector& y,
               scalar& Sx, scalar& Sy) const
    {
        T = std::exp(X[m]);
        P = std::exp(X[m + 1]);
        if (!std::isfinite(T) || !std::isfinite(P) || !(T > 0.0) || !(P > 0.0)) return false;
        x.assign(n, 0.0);
        y.assign(n, 0.0);
        Sx = Sy = 0.0;
        for (std::size_t k = 0; k < m; ++k)
        {
            const scalar K = std::exp(X[k]);
            if (!std::isfinite(K) || !(K > 0.0)) return false;
            const std::size_t i = act[k];
            x[i] = z[i] / (1.0 - beta + beta * K);
            y[i] = K * x[i];
            Sx += x[i];
            Sy += y[i];
        }
        return Sx > 0.0 && Sy > 0.0 && std::isfinite(Sx) && std::isfinite(Sy);
    }

    //  eqs. (12) and (14).
    sVector F(const sVector& X, int s, scalar S) const
    {
        sVector f(m + 2, kNaN);
        scalar T, P, Sx, Sy;
        sVector x, y;
        if (!state(X, T, P, x, y, Sx, Sy)) return f;
        sVector xn(x), yn(y);
        for (auto& v : xn) v /= Sx;
        for (auto& v : yn) v /= Sy;
        try
        {
            if (eos)
            {
                const PhaseEval px = phase(T, P, xn), py = phase(T, P, yn);
                for (std::size_t k = 0; k < m; ++k)
                    f[k] = X[k] + py.lnphi[act[k]] - px.lnphi[act[k]];
            }
            else
            {
                const sVector Km = thermo.Kvec(T, P, xn, yn);
                for (std::size_t k = 0; k < m; ++k)
                {
                    const scalar km = Km[act[k]];
                    if (km > 0.0 && std::isfinite(km)) f[k] = X[k] - std::log(km);
                }
            }
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();
            return sVector(m + 2, kNaN);
        }
        f[m]     = Sy - Sx;
        f[m + 1] = X[s] - S;
        return f;
    }

    //  df/dX by central differences of F.
    bool jacobianDifferenced(const sVector& X, int s, std::vector<sVector>& J) const
    {
        const std::size_t N = m + 2;
        J.assign(N, sVector(N, 0.0));
        const scalar h = 1.0e-6;
        for (std::size_t c = 0; c < N; ++c)
        {
            sVector Xp(X), Xm(X);
            Xp[c] += h;
            Xm[c] -= h;
            const sVector fp = F(Xp, s, X[s]), fm = F(Xm, s, X[s]);
            for (std::size_t r = 0; r < N; ++r)
            {
                J[r][c] = (fp[r] - fm[r]) / (2.0 * h);
                if (!std::isfinite(J[r][c])) return false;
            }
        }
        return true;
    }

    //  df/dX from the equation of state's ln phi derivatives.  With
    //  M_ij = N d ln phi_i / d n_j (EquationOfState.H) and, from eq. (13),
    //  dy_j/dlnK_j = (1 - beta) x_j y_j / z_j,  dx_j/dlnK_j = -beta x_j y_j / z_j:
    //    df_i/dlnK_j = delta_ij + [ (1 - beta) M^y_ij / Sy + beta M^x_ij / Sx ] x_j y_j / z_j
    //    df_i/dlnT   = T ( dlnphi_i(y)/dT - dlnphi_i(x)/dT ),   likewise ln P
    //    df_{C+1}/dlnK_j = x_j y_j / z_j
    bool jacobianAnalytic(const sVector& X, int s, std::vector<sVector>& J) const
    {
        const std::size_t N = m + 2;
        J.assign(N, sVector(N, 0.0));
        scalar T, P, Sx, Sy;
        sVector x, y;
        if (!state(X, T, P, x, y, Sx, Sy)) return false;
        sVector xn(x), yn(y);
        for (auto& v : xn) v /= Sx;
        for (auto& v : yn) v /= Sy;
        const PhaseEval px = phase(T, P, xn), py = phase(T, P, yn);
        sVector Mx, My, dTx, dTy, dPx, dPy;
        eos->lnPhiDerivatives(T, P, xn, px.liquidRoot, Mx, dTx, dPx);
        eos->lnPhiDerivatives(T, P, yn, py.liquidRoot, My, dTy, dPy);
        for (std::size_t r = 0; r < m; ++r)
        {
            const std::size_t i = act[r];
            for (std::size_t c = 0; c < m; ++c)
            {
                const std::size_t j = act[c];
                const scalar g = x[j] * y[j] / z[j];
                J[r][c] = (r == c ? 1.0 : 0.0)
                        + ((1.0 - beta) * My[i * n + j] / Sy + beta * Mx[i * n + j] / Sx) * g;
            }
            J[r][m]     = T * (dTy[i] - dTx[i]);
            J[r][m + 1] = P * (dPy[i] - dPx[i]);
        }
        for (std::size_t c = 0; c < m; ++c)
        {
            const std::size_t j = act[c];
            J[m][c] = x[j] * y[j] / z[j];
        }
        J[m + 1][static_cast<std::size_t>(s)] = 1.0;
        for (const auto& row : J)
            for (scalar v : row)
                if (!std::isfinite(v)) return false;
        return true;
    }

    bool jacobian(const sVector& X, int s, std::vector<sVector>& J) const
    {
        try
        {
            return analytic ? jacobianAnalytic(X, s, J) : jacobianDifferenced(X, s, J);
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();
            return false;
        }
    }

    scalar maxAbsLnK(const sVector& X) const
    {
        scalar v = 0.0;
        for (std::size_t k = 0; k < m; ++k) v = std::max(v, std::abs(X[k]));
        return v;
    }

    //  Newton on the system with X_s = S, from `guess`.  A failed corrector
    //  inside a continuation is the path, not the answer: its advisories are
    //  filed under a trial frame.
    Corrected correct(const sVector& guess, int s, scalar S, int maxIter, scalar maxMove) const
    {
        Corrected c;
        ++solves;
        AdvisoryFrame frame("saturation-line corrector", true);
        solver::NDOptions no;
        no.tolerance = tol;
        no.maxIter   = maxIter;
        if (analytic)
        {
            no.denseJacobian = [this, s](const sVector& X, std::vector<sVector>& J)
            {
                if (!jacobianAnalytic(X, s, J))
                    throw std::runtime_error("saturationLine: no Jacobian at this iterate");
            };
            no.denseAudit = false;
        }
        solver::NDResult nr;
        try
        {
            nr = solver::newtonND([this, s, S](const sVector& X) { return F(X, s, S); }, guess, no);
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();
            return c;
        }
        if (nr.x.size() != m + 2) return c;
        c.X = nr.x;
        c.iterations = nr.iterations;
        const sVector f = F(c.X, s, S);
        scalar r = 0.0, move = 0.0;
        for (scalar v : f) r = std::isfinite(v) ? std::max(r, std::abs(v)) : kInf;
        for (std::size_t k = 0; k < m + 2; ++k) move = std::max(move, std::abs(c.X[k] - guess[k]));
        c.residual = r;
        c.ok = nr.converged && r < 10.0 * tol && move <= maxMove;
        return c;
    }

    //  The point of a converged X: sensitivities by one linear solve on its
    //  Jacobian (eq. (16)), the specified variable switched to the largest.
    //  `perOld` receives d X_{new spec} / d S_{old spec}, the number that
    //  carries the direction of travel across the switch.
    std::optional<Point> point(const sVector& X, int s, int iterations, scalar residual,
                               scalar* perOld = nullptr) const
    {
        std::vector<sVector> J;
        if (!jacobian(X, s, J)) return std::nullopt;
        sVector d;
        try
        {
            std::vector<std::size_t> piv;
            solver::luFactor(J, piv);
            sVector rhs(m + 2, 0.0);
            rhs[m + 1] = 1.0;
            d = solver::luSolve(J, piv, rhs);
        }
        catch (const std::exception&)
        {
            return std::nullopt;
        }
        std::size_t sNew = 0;
        for (std::size_t k = 0; k < m + 2; ++k)
        {
            if (!std::isfinite(d[k])) return std::nullopt;
            if (std::abs(d[k]) > std::abs(d[sNew])) sNew = k;
        }
        if (!(std::abs(d[sNew]) > 0.0)) return std::nullopt;
        if (perOld) *perOld = d[sNew];
        const scalar scale = d[sNew];
        for (auto& v : d) v /= scale;

        Point p;
        p.X = X;
        p.dXdS = d;
        p.spec = static_cast<int>(sNew);
        p.newtonIterations = iterations;
        p.residual = residual;
        scalar Sx, Sy;
        sVector x, y;
        if (!state(X, p.T, p.P, x, y, Sx, Sy)) return std::nullopt;
        for (auto& v : x) v /= Sx;
        for (auto& v : y) v /= Sy;
        p.lnK.assign(n, 0.0);
        for (std::size_t k = 0; k < m; ++k) p.lnK[act[k]] = X[k];
        const bool incipientIsY = beta < 0.5;
        p.incipient = incipientIsY ? y : x;
        p.kind = incipientIsY ? Kind::bubble : Kind::dew;
        if (eos)
        {
            try
            {
                const sVector& given = incipientIsY ? x : y;
                const scalar vInc = molarVolume(p.T, p.P, p.incipient,
                                                phase(p.T, p.P, p.incipient).liquidRoot);
                const scalar vGiv = molarVolume(p.T, p.P, given, phase(p.T, p.P, given).liquidRoot);
                p.kind = vInc > vGiv ? Kind::bubble : Kind::dew;
            }
            catch (const std::exception&)
            {
                rethrowHardRefusal();
            }
        }
        return p;
    }

    //  The third-degree polynomial through two points and their
    //  sensitivities (M&M p. 304), parametrised by the variable q:
    //  X_q = X0_q + t (X1_q - X0_q); t in [0, 1] interpolates, t > 1 extrapolates.
    sVector cubic(const Point& p0, const Point& p1, std::size_t q, scalar t) const
    {
        const std::size_t N = m + 2;
        const scalar h = p1.X[q] - p0.X[q];
        sVector X(N);
        const bool own0 = std::abs(p0.dXdS[q]) > 1.0e-8, own1 = std::abs(p1.dXdS[q]) > 1.0e-8;
        const scalar h00 = 2*t*t*t - 3*t*t + 1, h10 = t*t*t - 2*t*t + t,
                     h01 = -2*t*t*t + 3*t*t,    h11 = t*t*t - t*t;
        for (std::size_t k = 0; k < N; ++k)
        {
            const scalar secant = (p1.X[k] - p0.X[k]);
            const scalar m0 = own0 ? h * p0.dXdS[k] / p0.dXdS[q] : secant;
            const scalar m1 = own1 ? h * p1.dXdS[k] / p1.dXdS[q] : secant;
            X[k] = h00 * p0.X[k] + h10 * m0 + h01 * p1.X[k] + h11 * m1;
        }
        X[q] = p0.X[q] + t * h;
        return X;
    }

    //  The ln K that moves most between two points: the variable a segment
    //  is walked in (monotone across a pressure or temperature maximum and
    //  across the critical point).
    std::size_t walkVariable(const Point& p0, const Point& p1) const
    {
        std::size_t q = 0;
        for (std::size_t k = 1; k < m; ++k)
            if (std::abs(p1.X[k] - p0.X[k]) > std::abs(p1.X[q] - p0.X[q])) q = k;
        return q;
    }

    //  The point of the segment (p0, p1) where g vanishes, g(p0) g(p1) < 0:
    //  a secant (Illinois) on the value of the walk variable, the Newton
    //  corrector at every trial from the cubic's estimate.
    std::optional<Point> onSegment(const Point& p0, const Point& p1,
                                   const std::function<scalar(const Point&, std::size_t)>& g,
                                   scalar gTol) const
    {
        const std::size_t q = walkVariable(p0, p1);
        scalar a = p0.X[q], b = p1.X[q];
        if (!(std::abs(b - a) > 1.0e-14)) return std::nullopt;
        scalar ga = g(p0, q), gb = g(p1, q);
        if (!(ga * gb < 0.0)) return std::nullopt;
        const bool overOne = a * b < 0.0;       //  the segment steps over K_q = 1
        std::optional<Point> best;
        int side = 0;
        for (int it = 0; it < 80; ++it)
        {
            scalar S = (a * gb - b * ga) / (gb - ga);
            if (!(std::min(a, b) < S && S < std::max(a, b))) S = 0.5 * (a + b);
            std::optional<Point> pt;
            for (int attempt = 0; attempt < 2 && !pt; ++attempt)
            {
                if (attempt == 1) S = 0.5 * (a + b);
                if (overOne && std::abs(S) < 1.0e-5) S = (S >= 0.0 ? 1.0e-5 : -1.0e-5);
                const scalar t = (S - p0.X[q]) / (p1.X[q] - p0.X[q]);
                const Corrected c = correct(cubic(p0, p1, q, t), static_cast<int>(q), S, 25, kMaxMove);
                if (c.ok && maxAbsLnK(c.X) > kTrivialLnK)
                    pt = point(c.X, static_cast<int>(q), c.iterations, c.residual);
            }
            if (!pt) return best;
            const scalar gs = g(*pt, q);
            best = pt;
            if (std::abs(gs) < gTol) return best;
            if (gs * gb < 0.0) { a = b; ga = gb; side = 0; }
            else
            {
                if (side == -1) ga *= 0.5;
                side = -1;
            }
            b = S;
            gb = gs;
            if (std::abs(b - a) < 1.0e-13) return best;
        }
        return best;
    }
};

std::string fixed(scalar v, int digits)
{
    std::ostringstream o;
    o << std::fixed << std::setprecision(digits) << v;
    return o.str();
}

//  ---- the starting point (study rule 1; M&M p. 303) ------------------------
//  Wilson's K gives the temperature at P0 (sum z K = 1 for a bubble point,
//  sum z / K = 1 for a dew point), a few substitutions through the K door
//  with labelled roots place the incipient phase on the other side of the
//  surface, and Newton with ln P specified finishes.
bool startPoint(const System& sys, scalar P0, sVector& X, int& iterations, scalar& residual)
{
    const std::size_t m = sys.m;
    const bool bubble = sys.beta < 0.5;
    //  wilsonK divides Component::Pc(), which is in bar, by its pressure
    //  argument: the pressure is handed in bar.  (BubblePoint and DewPoint
    //  hand it pascal and normalise the composition they make of it, where
    //  the factor cancels; here the SUM is the equation.)
    const scalar P0bar = P0 / 1.0e5;
    auto wilsonSum = [&](scalar T)
    {
        const sVector K = wilsonK(sys.thermo, T, P0bar);
        scalar s = 0.0;
        for (std::size_t i : sys.act) s += bubble ? sys.z[i] * K[i] : sys.z[i] / K[i];
        return s - 1.0;
    };
    //  sum z K rises with T, sum z / K falls: bisection on ln T.
    scalar lo = std::log(10.0), hi = std::log(3000.0);
    sVector K;
    scalar T;
    try
    {
        const scalar flo = wilsonSum(std::exp(lo)), fhi = wilsonSum(std::exp(hi));
        if (!std::isfinite(flo) || !std::isfinite(fhi) || !(flo * fhi < 0.0)) return false;
        for (int it = 0; it < 80; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            if (wilsonSum(std::exp(mid)) * flo > 0.0) lo = mid; else hi = mid;
        }
        T = std::exp(0.5 * (lo + hi));
        K = wilsonK(sys.thermo, T, P0bar);
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();
        return false;
    }
    //  the substitution visits states with labelled roots: a path, not an answer
    AdvisoryFrame frame("saturation-line start", true);
    for (int pass = 0; pass < 8; ++pass)
    {
        try
        {
            sVector w(sys.n, 0.0);
            scalar s = 0.0;
            for (std::size_t i : sys.act) { w[i] = bubble ? sys.z[i] * K[i] : sys.z[i] / K[i]; s += w[i]; }
            for (auto& v : w) v /= s;
            const sVector Kn = bubble ? sys.thermo.Kvec(T, P0, sys.z, w) : sys.thermo.Kvec(T, P0, w, sys.z);
            scalar sn = 0.0;
            bool fine = true;
            for (std::size_t i : sys.act)
            {
                if (!(Kn[i] > 0.0) || !std::isfinite(Kn[i])) { fine = false; break; }
                sn += bubble ? sys.z[i] * Kn[i] : sys.z[i] / Kn[i];
            }
            if (!fine || !(sn > 0.0)) break;
            K = Kn;
            //  a damped temperature correction: sum > 1 means T too high for
            //  a bubble point, too low for a dew point
            const scalar f = 0.1 * std::log(sn);
            T *= bubble ? (1.0 - std::max(-0.1, std::min(0.1, f))) : (1.0 + std::max(-0.1, std::min(0.1, f)));
        }
        catch (const std::exception&)
        {
            rethrowHardRefusal();
            break;
        }
    }
    sVector X0(m + 2);
    for (std::size_t k = 0; k < m; ++k)
    {
        const scalar Kk = K[sys.act[k]];
        if (!(Kk > 0.0) || !std::isfinite(Kk)) return false;
        X0[k] = std::log(Kk);
    }
    X0[m] = std::log(T);
    X0[m + 1] = std::log(P0);
    const Corrected c = sys.correct(X0, static_cast<int>(m + 1), X0[m + 1], 50, 5.0);
    if (!c.ok || sys.maxAbsLnK(c.X) < 1.0e-3) return false;
    X = c.X;
    iterations = c.iterations;
    residual = c.residual;
    return true;
}

//  d(X_idx)/d(arc) with the sign of the direction travelled, for the test
//  "does X_idx pass a maximum inside this segment".
scalar orientedSlope(const std::vector<Point>& pts, std::size_t k, std::size_t idx)
{
    const Point& p = pts[k];
    const std::size_t s = static_cast<std::size_t>(p.spec);
    const scalar dir = (k + 1 < pts.size()) ? sgn(pts[k + 1].X[s] - p.X[s])
                                            : sgn(p.X[s] - pts[k - 1].X[s]);
    return p.dXdS[idx] * dir;
}

//  The maxima of X_idx along the line, each SOLVED on its segment
//  (d X_idx / d X_q = 0) and returned with the index of the point it follows.
std::vector<std::pair<std::size_t, Point>> maxima(const System& sys, const std::vector<Point>& pts,
                                                  std::size_t idx)
{
    std::vector<std::pair<std::size_t, Point>> out;
    for (std::size_t k = 0; k + 1 < pts.size(); ++k)
    {
        if (!(orientedSlope(pts, k, idx) > 0.0 && orientedSlope(pts, k + 1, idx) < 0.0)) continue;
        auto slope = [idx](const Point& p, std::size_t q)
        {
            const scalar den = std::abs(p.dXdS[q]) > 1.0e-12 ? p.dXdS[q] : 1.0e-12;
            return p.dXdS[idx] / den;
        };
        std::optional<Point> pt = sys.onSegment(pts[k], pts[k + 1], slope, 1.0e-9);
        if (!pt)
        {
            //  the slope in the walk variable does not bracket (the walk
            //  variable itself turns here): the cubic's own maximum, corrected
            const std::size_t q = sys.walkVariable(pts[k], pts[k + 1]);
            scalar tBest = 0.0, vBest = -kInf;
            for (int i = 1; i < 200; ++i)
            {
                const scalar t = i / 200.0;
                const scalar v = sys.cubic(pts[k], pts[k + 1], q, t)[idx];
                if (v > vBest) { vBest = v; tBest = t; }
            }
            const sVector Xg = sys.cubic(pts[k], pts[k + 1], q, tBest);
            if (std::abs(Xg[q]) < 1.0e-5) continue;
            const Corrected c = sys.correct(Xg, static_cast<int>(q), Xg[q], 25, kMaxMove);
            if (c.ok && sys.maxAbsLnK(c.X) > kTrivialLnK)
                pt = sys.point(c.X, static_cast<int>(q), c.iterations, c.residual);
        }
        if (pt && pt->X[idx] >= std::max(pts[k].X[idx], pts[k + 1].X[idx]) - 1.0e-12)
            out.emplace_back(k, *pt);
    }
    return out;
}

} // namespace

Line trace(const ThermoPackage& thermo, const sVector& z, const Options& opts)
{
    System sys(thermo, z, opts.tolerance);
    const std::size_t m = sys.m;
    const std::size_t iT = m, iP = m + 1;

    Line L;
    L.z = sys.z;
    L.present = sys.act;
    L.analyticJacobian = sys.analytic;

    //  ---- start: bubble side first, then the dew side (rule 1) -------------
    sVector X;
    int it0 = 0;
    scalar res0 = 0.0;
    bool started = false;
    for (int side = 0; side < 2 && !started; ++side)
    {
        sys.beta = side == 0 ? 0.0 : 1.0;
        for (scalar P0 = opts.Pstart; P0 >= 1.5 * opts.Pfloor && !started; P0 *= 0.5)
        {
            if (startPoint(sys, P0, X, it0, res0))
            {
                started = true;
                L.start = std::string(side == 0 ? "a bubble point" : "a dew point") + " at "
                        + fixed(P0 / 1.0e5, 3) + " bar, " + fixed(std::exp(X[iT]), 3)
                        + " K (Wilson's K, substitution, Newton)";
            }
        }
    }
    if (!started)
        throw std::runtime_error("saturationLine: no safe starting point: neither a bubble"
            " point nor a dew point of this composition was found between "
            + fixed(opts.Pfloor / 1.0e5, 2) + " and " + fixed(opts.Pstart / 1.0e5, 2)
            + " bar (Wilson's K, substitution, Newton on ln K with ln P specified)");
    L.beta = sys.beta;

    //  the component farthest from K = 1 at the start: the one whose ln K
    //  marks the critical point (every ln K changes sign there together)
    std::size_t href = 0;
    for (std::size_t k = 1; k < m; ++k)
        if (std::abs(X[k]) > std::abs(X[href])) href = k;

    int    s  = static_cast<int>(iP);
    scalar dS = std::abs(opts.dS0);         //  towards higher pressure
    scalar perOld = 1.0;
    std::optional<Point> p = sys.point(X, s, it0, res0, &perOld);
    if (!p) throw std::runtime_error("saturationLine: the Jacobian of the starting point is singular");

    for (;;)
    {
        L.points.push_back(*p);
        const Point& cur = L.points.back();
        if (L.points.size() > 5 && cur.P < opts.Pfloor)
        {
            L.closed = true;
            L.stop = "the line came back below " + fixed(opts.Pfloor / 1.0e5, 2) + " bar";
            break;
        }
        if (cur.T < opts.Tfloor)
        {
            L.stop = "the line fell below " + fixed(opts.Tfloor, 1) + " K";
            break;
        }
        if (static_cast<int>(L.points.size()) >= opts.maxPoints)
        {
            L.stop = "the budget of " + std::to_string(opts.maxPoints) + " points was spent at "
                   + fixed(cur.T, 2) + " K, " + fixed(cur.P / 1.0e5, 3) + " bar";
            break;
        }

        //  the direction of travel carried across the switch of specification
        dS = std::abs(dS) * (sgn(dS * perOld) == 0.0 ? 1.0 : sgn(dS * perOld));
        s = cur.spec;

        Corrected c;
        bool ended = false, linearOnly = false;
        for (;;)
        {
            const std::size_t su = static_cast<std::size_t>(s);
            scalar S = X[su] + dS;
            //  stepping over K_s = 1: approach to lnKjump, then jump to the mirror value
            if (su < m && X[su] * S <= 0.0)
                S = std::abs(X[su]) <= 1.1 * opts.lnKjump ? -X[su]
                                                         : opts.lnKjump * sgn(X[su]);
            //  predictor: the cubic through the last two points, else eq. (17)
            sVector guess;
            const std::size_t np = L.points.size();
            const scalar ds = std::abs(cur.dXdS[su]) > 1.0e-12 ? cur.dXdS[su] : 1.0e-12;
            if (!linearOnly && np >= 2 && std::abs(cur.X[su] - L.points[np - 2].X[su]) > 1.0e-9
                && std::abs(L.points[np - 2].dXdS[su]) > 1.0e-6
                && L.points[np - 2].X[href] * cur.X[href] > 0.0)
            {
                const Point& prev = L.points[np - 2];
                const scalar t = (S - prev.X[su]) / (cur.X[su] - prev.X[su]);
                if (t > 1.0 && t <= 3.0) guess = sys.cubic(prev, cur, su, t);
            }
            if (guess.empty())
            {
                guess = X;
                for (std::size_t k = 0; k < m + 2; ++k) guess[k] += cur.dXdS[k] / ds * (S - X[su]);
                guess[su] = S;
            }
            c = sys.correct(guess, s, S, 20, kMaxMove);
            bool ok = c.ok && sys.maxAbsLnK(c.X) > kTrivialLnK;
            //  a step that carried the reference ln K far over zero: the
            //  critical point must be stepped over SHORT (study, trap (b)),
            //  with that ln K specified
            if (ok && X[href] * c.X[href] < 0.0
                && std::abs(c.X[href] - X[href]) > 3.0 * opts.lnKjump && su != href
                && std::abs(cur.dXdS[href]) > 1.0e-12)
            {
                ++L.abandoned;
                s = static_cast<int>(href);
                dS = -std::abs(dS) * sgn(X[href]);
                linearOnly = true;
                continue;
            }
            if (ok) break;
            ++L.abandoned;
            dS *= 0.5;
            linearOnly = true;
            if (std::abs(dS) < kStepFloor)
            {
                L.stop = "the line could not be continued past " + fixed(cur.T, 3) + " K, "
                       + fixed(cur.P / 1.0e5, 4) + " bar (step below 1e-7): a cusp of the line,"
                         " where a liquid-liquid split is likely, or the end of the model's range";
                ended = true;
                break;
            }
        }
        if (ended) break;

        X = c.X;
        if (c.iterations <= opts.fewIterations) dS *= 1.5;
        else if (c.iterations >= opts.manyIterations) dS *= 0.5;
        dS = sgn(dS) * std::min(std::abs(dS), opts.dSmax);
        p = sys.point(X, s, c.iterations, c.residual, &perOld);
        if (!p)
        {
            L.stop = "the Jacobian became singular at " + fixed(std::exp(X[iT]), 3) + " K, "
                   + fixed(std::exp(X[iP]) / 1.0e5, 4) + " bar";
            break;
        }
    }

    //  ---- pressure and temperature maxima, solved and placed on the line ----
    {
        auto mP = maxima(sys, L.points, iP);
        auto mT = maxima(sys, L.points, iT);
        for (const auto& e : mP) if (!L.maxP || e.second.P > L.maxP->P) L.maxP = e.second;
        for (const auto& e : mT) if (!L.cricondentherm || e.second.T > L.cricondentherm->T) L.cricondentherm = e.second;
        std::vector<std::pair<std::size_t, Point>> all(mP);
        all.insert(all.end(), mT.begin(), mT.end());
        const std::vector<Point> base = L.points;
        std::stable_sort(all.begin(), all.end(),
            [&](const auto& a, const auto& b)
            {
                if (a.first != b.first) return a.first > b.first;       //  insert from the end
                const std::size_t q = sys.walkVariable(base[a.first], base[a.first + 1]);
                return std::abs(a.second.X[q] - base[a.first].X[q])
                     > std::abs(b.second.X[q] - base[b.first].X[q]);
            });
        for (const auto& e : all)
            L.points.insert(L.points.begin() + static_cast<std::ptrdiff_t>(e.first) + 1, e.second);
    }

    //  ---- the critical point: the cubic at ln K_ref = 0 ---------------------
    for (std::size_t k = 0; k + 1 < L.points.size(); ++k)
    {
        const Point& a = L.points[k];
        const Point& b = L.points[k + 1];
        if (!(a.X[href] * b.X[href] < 0.0)) continue;
        const scalar t = -a.X[href] / (b.X[href] - a.X[href]);
        Point cp;
        cp.X = sys.cubic(a, b, href, t);
        cp.T = std::exp(cp.X[iT]);
        cp.P = std::exp(cp.X[iP]);
        cp.lnK.assign(sys.n, 0.0);
        cp.incipient = sys.z;
        cp.kind = a.kind;
        L.critical = cp;
        break;
    }
    L.correctorSolves = sys.solves;
    return L;
}

Answer locate(const ThermoPackage& thermo, const Line& line, Target target, scalar value,
              const Options& opts)
{
    Answer ans;
    if (!(value > 0.0) || !std::isfinite(value))
        throw std::runtime_error("saturationLine: the requested pressure or temperature must be positive");
    System sys(thermo, line.z, opts.tolerance);
    sys.beta = line.beta;
    const std::size_t m = sys.m;
    const std::size_t idx = target == Target::pressure ? m + 1 : m;
    const scalar lnv = std::log(value);
    const auto& pts = line.points;

    auto finish = [&](const Point& found) -> Point
    {
        //  finished with the TARGET specified, from an estimate that is now
        //  an excellent one; kept only if it stayed on this branch
        const Corrected c = sys.correct(found.X, static_cast<int>(idx), lnv, 20, 0.05);
        if (c.ok)
        {
            const scalar k0 = sys.maxAbsLnK(found.X), k1 = sys.maxAbsLnK(c.X);
            if (k1 > 0.5 * k0 && k1 < 2.0 * k0 && k1 > kTrivialLnK)
                if (auto p = sys.point(c.X, static_cast<int>(idx), c.iterations, c.residual)) return *p;
        }
        return found;
    };

    for (std::size_t k = 0; k + 1 < pts.size(); ++k)
    {
        const scalar g0 = pts[k].X[idx] - lnv, g1 = pts[k + 1].X[idx] - lnv;
        if (g0 == 0.0) { ans.crossings.push_back({pts[k]}); continue; }
        if (!(g0 * g1 < 0.0)) continue;
        auto g = [idx, lnv](const Point& p, std::size_t) { return p.X[idx] - lnv; };
        const std::optional<Point> pt = sys.onSegment(pts[k], pts[k + 1], g, 1.0e-11);
        if (pt && std::abs(pt->X[idx] - lnv) < 1.0e-7) ans.crossings.push_back({finish(*pt)});
    }
    if (!pts.empty() && pts.back().X[idx] == lnv) ans.crossings.push_back({pts.back()});

    if (ans.crossings.empty())
    {
        const bool isP = target == Target::pressure;
        const std::string asked = isP ? fixed(value / 1.0e5, 3) + " bar" : fixed(value, 3) + " K";
        std::ostringstream o;
        o << "no saturation point at " << asked << ": ";
        const std::optional<Point>& top = isP ? line.maxP : line.cricondentherm;
        scalar lowest = kInf;
        for (const auto& p : pts) lowest = std::min(lowest, isP ? p.P : p.T);
        if (top && value > (isP ? top->P : top->T))
            o << "the envelope of this mixture ends at its "
              << (isP ? "cricondenbar, " : "cricondentherm, ")
              << (isP ? fixed(top->P / 1.0e5, 3) + " bar at " + fixed(top->T, 2) + " K"
                      : fixed(top->T, 3) + " K at " + fixed(top->P / 1.0e5, 2) + " bar");
        else if (value < lowest)
            o << "the traced line begins at " << (isP ? fixed(lowest / 1.0e5, 3) + " bar"
                                                      : fixed(lowest, 2) + " K")
              << " (" << line.start << ")";
        else
            o << "the traced line does not cross it (" << line.stop << ")";
        ans.none = o.str();
    }
    return ans;
}

Answer at(const ThermoPackage& thermo, const sVector& z, Target target, scalar value,
          const Options& opts, Line* lineOut)
{
    const Line line = trace(thermo, z, opts);
    Answer a = locate(thermo, line, target, value, opts);
    if (lineOut) *lineOut = line;
    return a;
}

scalar jacobianMismatch(const ThermoPackage& thermo, const Line& line, const Point& p)
{
    System sys(thermo, line.z, 1.0e-9);
    sys.beta = line.beta;
    if (!sys.analytic) return kNaN;
    std::vector<sVector> Ja, Jd;
    if (!sys.jacobianAnalytic(p.X, p.spec, Ja) || !sys.jacobianDifferenced(p.X, p.spec, Jd)) return kNaN;
    scalar worst = 0.0;
    for (std::size_t r = 0; r < Ja.size(); ++r)
    {
        scalar big = 0.0;
        for (scalar v : Ja[r]) big = std::max(big, std::abs(v));
        for (std::size_t c = 0; c < Ja[r].size(); ++c)
            //  Relative to the row's largest analytic entry; a row that is
            //  identically zero has no scale, so its residual stays absolute.
            worst = std::max(worst, big > 0.0 ? std::abs(Ja[r][c] - Jd[r][c]) / big
                                              : std::abs(Ja[r][c] - Jd[r][c]));
    }
    return worst;
}

} // namespace saturationLine
} // namespace Choupo
