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
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
Namespace
    Choupo::saturationVerdict

Description
    THE VERDICT OF A SATURATION POINT IS ITS EQUATIONS' RESIDUAL (C669).

    A bubble or a dew point is a state (T, P, given phase, incipient phase w)
    that satisfies, for every component the given phase carries,

        bubble (liquid x given, vapour w):   K_i(T, P, x, w) x_i = w_i
        dew    (vapour y given, liquid w):   y_i / K_i(T, P, w, y) = w_i

    with sum(w) = 1.  The first is the equality of fugacities, read through
    the one door every K goes through (phi-phi and gamma-phi alike); summed
    it is sum(K x) = 1 or sum(y / K) = 1.  ONE number carries both:

        r = max_i | ln( K_i x_i / w_i ) |      (dew:  | ln( y_i / (K_i w_i) ) | )

    at the NORMALISED incipient phase: = max_i |ln f_i^L - ln f_i^V|.

    The saturation routines used to stop on a STEP: the dew temperature's
    outer loop on |dx|2 < 1e-6 (dominant-eigenvalue accelerated), the
    incipient phase on max|dw| < 1e-13 inside a pass budget.  A step is the
    residual of the iteration, not of the equations: near a mixture's
    critical point the substitution contracts at a rate close to one, so a
    small step was published as a saturation point and a spent budget
    refused a point that exists.  It is the flash's defect (IsothermalFlash,
    C669) and it gets the flash's cure, with the flash's tolerance and the
    flash's honest failure:

      1. the routine's own search runs as before and only ASKS;
      2. `certify` reads r at the state that would be published;
      3. r >= fugacityTol: Newton (solver::newtonND, differenced Jacobian)
         on u = (ln K_i, ln T or ln P),
             F_i   = u_i - ln K_i(T, P, phases(u)),
             F_n+1 = sum(w(u)) - 1,
         from that state;
      4. the Newton's state is published when r < fugacityTol there; inside
         `resolutionBand` x fugacityTol (and better than the question) it is
         published WITH the named warning "saturation point at the
         K-function's resolution"; otherwise the point is NOT converged and
         the caller says so with the residual.

    The trivial root (every K = 1) satisfies these equations too: the
    callers keep their own refusals of it (thermo/SaturationCurves.H), run
    AFTER this verdict.

    WHAT THIS DOES NOT CURE (measured 2026-12-12, CH4 + ethane, PR, kij = 0).
    Near the critical point the 1-D search on S(T) = 1 can itself be lost
    (x_CH4 = 0.65, 64 bar: seed 230.73 K, a differenced slope of the wrong
    sign, next iterate 465 K in the one-root region; the bubble point is
    236.07 K).  That point is refused by name, before and after.  Newton
    from the search's best state was tried and REJECTED as a cure: in 9 of
    13 such points it reached a solution of these same equations that is no
    saturation point (a liquid root and a vapour root of almost one
    composition, K = 1.0002, inside the two-phase region: equal fugacities
    of an UNSTABLE phase).  Equal fugacities do not certify stability; a
    lost search needs a stability certificate or a continuation, which is a
    design of its own.  Hence `collapsed` below: a Newton that ends with its
    K-values a tenth as far from 1 as it began has left the point it was
    asked to finish, and is not accepted.

    THE STABILITY CERTIFICATE (C682 S4).  Equal fugacities are necessary, not
    sufficient (Michelsen & Mollerup 2007, Ch. 9; Michelsen 1982 Part I).  On
    a phi-phi package an accepted residual is therefore followed by the
    tangent-plane test of the GIVEN phase at the state to be published:

      (a) the Hessian of its tangent-plane distance at the phase itself,
          H_ij = delta_ij + sqrt(z_i z_j) N d ln phi_i / d n_j, must be
          positive definite (smallest eigenvalue > 0): otherwise the phase is
          on or inside its spinodal;
      (b) tm(W) = 1 + sum W_i (ln W_i + ln phi_i(W) - d_i - 1), d_i = ln z_i +
          ln phi_i(z) on the given phase's own root, minimised from the two
          Wilson trials z K_W and z / K_W, the incipient phase, one start per
          pure component and the perturbed feed (solver/StabilityTest.H:
          substitution, then the restricted-step Newton, both ended on the
          stationarity residual), must find no minimum below -eps, eps =
          max(tmMarginalFloor, 10 x the equations' residual): at a true
          saturation point the incipient phase is a minimum with tm = 0 to
          the residual, and nothing lies under the plane.

    A point that fails is REFUSED BY NAME with the tm value.  A point that
    passes says "no negative tangent-plane distance found from N starts": a
    search over a finite set of starts, not a proof of stability.  A gamma-phi
    package and a pure component are not asked (the test has no meaning for
    one component, and a gamma-phi liquid is judged by its own LL test).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Advisory.H"
#include "core/Types.H"
#include "solver/NewtonND.H"
#include "solver/StabilityTest.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"

#include <cmath>
#include <cstddef>
#include <iomanip>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

namespace Choupo {
namespace saturationVerdict {

//  ONE HOME for the two numbers the flash and the saturation routines judge
//  an equilibrium with (FlashOptions::fugacityTol defaults to the first).
inline constexpr scalar fugacityTolDefault = 1.0e-8;
inline constexpr scalar resolutionBand     = 100.0;

enum class Incipient { vapour, liquid };       // bubble point | dew point
enum class Unknown   { temperature, pressure };

//  How far `certify` goes: the residual alone (a hot inner loop), or the
//  residual and the stability certificate of the header (the default).
enum class Stability { certified, residualOnly };

struct StabilityCertificate
{
    bool    asked     = false;   // the test ran (phi-phi, two or more components)
    bool    refused   = false;   // the given phase is unstable at this state
    scalar  lambdaMin = std::numeric_limits<scalar>::quiet_NaN();  // of H at the given phase
    scalar  tmMin     = 0.0;     // lowest tangent-plane distance found
    sVector at;                  // composition of that trial phase
    int     starts    = 0;
    int     minima    = 0;       // distinct converged minima
    int     notConverged = 0;    // finishes that spent their budget
    scalar  threshold = 0.0;     // eps of the header
    std::string note;            // why the test did not run, when it did not

    static std::string composition(const sVector& y)
    {
        std::ostringstream m;
        m << "(";
        for (std::size_t i = 0; i < y.size(); ++i)
            m << (i ? ", " : "") << std::fixed << std::setprecision(6) << y[i];
        m << ")";
        return m.str();
    }
    //  The line a caller prints beside an accepted point.
    std::string line() const
    {
        std::ostringstream m;
        if (!asked)
        {
            m << "tangent-plane test: not run" << (note.empty() ? "" : " (" + note + ")");
            return m.str();
        }
        m << "tangent-plane test: " << starts << " starts, lowest tm "
          << std::scientific << std::setprecision(2) << tmMin;
        if (!at.empty()) m << " at " << composition(at);
        m << ", smallest Hessian eigenvalue of the given phase "
          << std::scientific << std::setprecision(2) << lambdaMin;
        if (!refused)
            m << "; no negative distance found from " << starts
              << " starts (a search, not a proof)";
        if (notConverged > 0) m << "; " << notConverged << " start(s) not converged";
        return m.str();
    }
    //  The sentence of a refused point.
    std::string refusal() const
    {
        std::ostringstream m;
        m << "the saturation equations are satisfied by an UNSTABLE phase: ";
        if (tmMin < -threshold)
            m << "a phase of composition " << composition(at)
              << " lowers the Gibbs energy of the given phase (tangent-plane"
                 " distance tm = " << std::scientific << std::setprecision(4)
              << tmMin << " < 0, found from " << starts << " starts)";
        if (!(lambdaMin > 0.0) && std::isfinite(lambdaMin))
            m << (tmMin < -threshold ? "; " : "")
              << "the given phase is intrinsically unstable here (smallest"
                 " eigenvalue of its tangent-plane Hessian "
              << std::scientific << std::setprecision(2) << lambdaMin
              << ": on or inside the spinodal; lowest tm found "
              << std::setprecision(4) << tmMin << ")";
        m << ".  Equal fugacities do not make a phase boundary: this is not"
             " the saturation point";
        return m.str();
    }
};

struct Verdict
{
    scalar residual      = std::numeric_limits<scalar>::infinity();  // at the published state
    scalar residualAsked = std::numeric_limits<scalar>::infinity();  // where the routine's own search stopped
    bool   met               = false;   // residual < fugacityTol
    bool   resolutionLimited = false;   // published inside the band, announced
    int    newtonIterations  = 0;       // 0: the routine's own search met it
    std::string why;                    // why the Newton was not accepted
    StabilityCertificate stability;     // of the state the residual accepted

    //  `met` and `resolutionLimited` speak of the equations' residual alone;
    //  a point is ACCEPTED when the residual holds and the given phase was
    //  not found unstable there.
    bool accepted() const { return (met || resolutionLimited) && !stability.refused; }
    //  The sentence a caller prints when the point is refused.
    std::string refusal(scalar tol = fugacityTolDefault) const
    {
        if ((met || resolutionLimited) && stability.refused)
            return stability.refusal();
        std::ostringstream m;
        m << "the saturation equations are not satisfied at the state found:"
             " max|d ln f| = " << std::scientific << std::setprecision(2)
          << residual << " against fugacityTol " << tol
          << " (where the search stopped: " << residualAsked << ")";
        if (!why.empty()) m << "; Newton on ln K was tried and not accepted: " << why;
        m << ".  A small step is not a solution: the point is near the"
             " critical point of the mixture or has no saturation state here";
        return m.str();
    }
};

//  K(T, P, liquid, vapour) with the phases in their places.
inline sVector modelK(const ThermoPackage& thermo, Incipient inc, scalar T,
                      scalar P, const sVector& given, const sVector& w)
{
    return inc == Incipient::vapour ? thermo.Kvec(T, P, given, w)
                                    : thermo.Kvec(T, P, w, given);
}

//  r of the header at (T, P, given, w); w need not be normalised on entry.
inline scalar residual(const ThermoPackage& thermo, Incipient inc, scalar T,
                       scalar P, const sVector& given, const sVector& wIn)
{
    const scalar inf = std::numeric_limits<scalar>::infinity();
    const std::size_t n = given.size();
    scalar s = 0.0;
    for (std::size_t i = 0; i < n; ++i) if (given[i] != 0.0) s += wIn[i];
    if (!(s > 0.0) || !std::isfinite(s) || !(T > 0.0) || !(P > 0.0)) return inf;
    sVector w(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) if (given[i] != 0.0) w[i] = wIn[i] / s;
    const sVector K = modelK(thermo, inc, T, P, given, w);
    scalar r = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        if (given[i] == 0.0) continue;
        if (inc == Incipient::vapour && K[i] == 0.0 && w[i] == 0.0) continue;  // nonvolatile
        const scalar m = (inc == Incipient::vapour) ? K[i] * given[i]
                                                    : given[i] / K[i];
        if (!(m > 0.0) || !std::isfinite(m) || !(w[i] > 0.0)) return inf;
        r = std::max(r, std::abs(std::log(m) - std::log(w[i])));
    }
    return r;
}

//  THE STABILITY CERTIFICATE of the header at (T, P [Pa], given, w), for a
//  state whose equation residual is `res`.  Never throws on a model failure:
//  a test that could not be evaluated is reported as not run, with the reason.
inline StabilityCertificate certifyStability(const ThermoPackage& thermo,
    Incipient inc, scalar T, scalar P, const sVector& given, const sVector& w,
    scalar res = 0.0)
{
    StabilityCertificate c;
    const std::size_t n = given.size();
    std::size_t present = 0;
    for (std::size_t i = 0; i < n; ++i) if (given[i] > 0.0) ++present;
    if (thermo.vleWorld() != "phiPhi" || !thermo.hasEos())
    { c.note = "not a phi-phi package"; return c; }
    if (present < 2) { c.note = "one component"; return c; }
    try
    {
        const EquationOfState& eos = thermo.eos();
        const solver::EosTrialPhase reference(eos, T, P,
            inc == Incipient::vapour ? solver::EosRoot::liquid
                                     : solver::EosRoot::vapour);
        const solver::EosTrialPhase trial(eos, T, P, solver::EosRoot::lowerGibbs);

        solver::StabilityStarts starts;
        //  wilsonK divides Component::Pc(), in BAR, by its pressure argument;
        //  P here is in pascal, so the seed is handed its pressure in bar.
        constexpr scalar pascalPerBar = 1.0e5;
        const sVector Kw = wilsonK(thermo, T, P / pascalPerBar);
        sVector up(n, 0.0), down(n, 0.0);
        bool wilson = Kw.size() == n;
        for (std::size_t i = 0; wilson && i < n; ++i)
        {
            if (!(Kw[i] > 0.0) || !std::isfinite(Kw[i])) { wilson = false; break; }
            up[i]   = given[i] * Kw[i];
            down[i] = given[i] / Kw[i];
        }
        if (wilson) { starts.compositions.push_back(up); starts.compositions.push_back(down); }
        if (w.size() == n) starts.compositions.push_back(w);

        c.threshold = std::max(solver::tmMarginalFloor,
                               std::isfinite(res) ? 10.0 * res : 0.0);
        const solver::StabilityResult r =
            solver::michelsenTPD(reference, trial, given, starts, -c.threshold);
        c.asked        = true;
        c.lambdaMin    = solver::tangentPlaneHessianLambdaMin(reference, given);
        c.tmMin        = r.tmMin;
        c.at           = r.trialY;
        c.starts       = r.starts;
        c.minima       = static_cast<int>(r.minima.size());
        c.notConverged = r.notConverged;
        c.refused      = r.unstable
                      || (std::isfinite(c.lambdaMin) && !(c.lambdaMin > 0.0));
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        c.asked = false;
        c.note  = e.what();
    }
    return c;
}

//  Steps 2-4 of the header, then the stability certificate.  On an accepted
//  Newton, T (or P) and w are replaced by its state; otherwise they are left
//  as given.
inline Verdict certify(const ThermoPackage& thermo, Incipient inc, Unknown unk,
                       const sVector& given, scalar& T, scalar& P, sVector& w,
                       scalar tol = fugacityTolDefault,
                       Stability stability = Stability::certified)
{
    Verdict v;
    const std::size_t n = given.size();
    v.residualAsked = v.residual = residual(thermo, inc, T, P, given, w);
    if (v.residual < tol)
    {
        v.met = true;
        if (stability == Stability::certified)
            v.stability = certifyStability(thermo, inc, T, P, given, w, v.residual);
        return v;
    }
    if (!std::isfinite(v.residual)) { v.why = "the state has no finite residual"; return v; }

    scalar s = 0.0;
    for (std::size_t i = 0; i < n; ++i) if (given[i] != 0.0) s += w[i];
    sVector w0(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) if (given[i] != 0.0) w0[i] = w[i] / s;
    const sVector K0 = modelK(thermo, inc, T, P, given, w0);
    std::vector<std::size_t> act;
    for (std::size_t i = 0; i < n; ++i)
        if (given[i] != 0.0 && K0[i] > 0.0 && std::isfinite(K0[i])) act.push_back(i);
    if (act.empty()) { v.why = "no volatile component"; return v; }
    const std::size_t m = act.size();

    auto state = [&](const sVector& u, scalar& Ts, scalar& Ps, sVector& ws,
                     scalar& S) -> bool
    {
        Ts = T;  Ps = P;
        (unk == Unknown::temperature ? Ts : Ps) = std::exp(u[m]);
        if (!std::isfinite(Ts) || !std::isfinite(Ps) || !(Ts > 0.0) || !(Ps > 0.0))
            return false;
        ws.assign(n, 0.0);
        S = 0.0;
        for (std::size_t k = 0; k < m; ++k)
        {
            const scalar K = std::exp(u[k]);
            if (!std::isfinite(K) || !(K > 0.0)) return false;
            ws[act[k]] = (inc == Incipient::vapour) ? given[act[k]] * K
                                                    : given[act[k]] / K;
            S += ws[act[k]];
        }
        if (!(S > 0.0) || !std::isfinite(S)) return false;
        for (auto& x : ws) x /= S;
        return true;
    };
    const scalar nan = std::numeric_limits<scalar>::quiet_NaN();
    auto F = [&](const sVector& u) -> sVector
    {
        sVector f(m + 1, nan), ws;
        scalar  Ts, Ps, S;
        if (!state(u, Ts, Ps, ws, S)) return f;
        const sVector Km = modelK(thermo, inc, Ts, Ps, given, ws);
        for (std::size_t k = 0; k < m; ++k)
        {
            const scalar km = Km[act[k]];
            if (km > 0.0 && std::isfinite(km)) f[k] = u[k] - std::log(km);
        }
        f[m] = S - 1.0;
        return f;
    };
    sVector u0(m + 1);
    for (std::size_t k = 0; k < m; ++k) u0[k] = std::log(K0[act[k]]);
    u0[m] = std::log(unk == Unknown::temperature ? T : P);

    solver::NDOptions no;
    no.tolerance = 0.1 * tol;
    no.maxIter   = 40;
    solver::NDResult nr;
    try { nr = solver::newtonND(F, u0, no); }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        v.why = e.what();
        return v;
    }
    v.newtonIterations = nr.iterations;
    scalar Tn, Pn, S;
    sVector wn;
    if (nr.x.size() != m + 1 || !state(nr.x, Tn, Pn, wn, S))
    { v.why = "its last iterate is not a state"; return v; }
    scalar rn;
    try { rn = residual(thermo, inc, Tn, Pn, given, wn); }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        v.why = e.what();
        return v;
    }
    if (rn < tol)
        v.met = true;
    else if (rn < resolutionBand * tol && rn < v.residualAsked)
        v.resolutionLimited = true;
    else
    {
        std::ostringstream msg;
        msg << "it stopped at max|d ln f| = " << std::scientific
            << std::setprecision(2) << rn
            << (nr.stopReason.empty() ? "" : " (" + nr.stopReason + ")");
        v.why = msg.str();
        return v;
    }
    //  `collapsed` (header): the Newton left for the trivial neighbourhood.
    {
        scalar spread0 = 0.0, spread1 = 0.0;
        for (std::size_t k = 0; k < m; ++k)
        {
            spread0 = std::max(spread0, std::abs(u0[k]));
            spread1 = std::max(spread1, std::abs(nr.x[k]));
        }
        if (spread1 < 0.1 * spread0)
        {
            v.met = v.resolutionLimited = false;
            v.why = "it collapsed towards the trivial root (every K near 1):"
                    " a solution of the equations that is not the saturation"
                    " point it was asked to finish";
            return v;
        }
    }
    v.residual = rn;
    if (stability == Stability::certified)
    {
        v.stability = certifyStability(thermo, inc, Tn, Pn, given, wn, rn);
        if (v.stability.refused) return v;      // T, P, w left as given
    }
    T = Tn;  P = Pn;  w = wn;
    if (v.resolutionLimited)
        AdvisoryLog::instance().add(
            "solver", "warning", "saturation point at the K-function's resolution",
            "bubble/dew point: the equation residual max|d ln f| could not be"
            " brought under fugacityTol by the routine's own search or by"
            " Newton on ln K; it stopped inside the declared band above it,"
            " which is the numerical resolution of this package's K-values."
            "  The point is published as converged at the residual reached");
    return v;
}

} // namespace saturationVerdict
} // namespace Choupo
