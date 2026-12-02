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
Application
    _phiDerivativeProbe  (a curation probe, not a shipped binary)

Description
    The analytic d ln phi_i / d n_k, d/dT, d/dP of EquationOfState
    (C545, the phi side) against finite differences of the ENGINE's own ln phi,
    and the identities a derivative must satisfy, at seeded random states with
    catalogue components, on BOTH roots.  Printed as `RESULT` lines for
    check_phi_derivatives.py, which holds the limits.  The probe judges nothing.

    Convention (EquationOfState.H): M_ik = N d ln phi_i / d n_k, the derivative
    of the degree-0 homogeneous ln phi_i(T, P, x/sum x).  The finite
    differences perturb mole numbers and renormalise (the one-fluid cubic's
    phi is not degree 0 in a raw y).

    usage: probe <states> <seed>
\*---------------------------------------------------------------------------*/

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/equationOfState/PCSAFT.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <random>
#include <string>
#include <vector>

using namespace Choupo;

static Component fromCatalogue(const std::string& name)
{
    const char* h = std::getenv("CHOUPO_HOME");
    Component c;
    c.readFromDict(Dictionary::fromFile(
        std::string(h ? h : ".") + "/data/standards/components/" + name + ".dat"));
    return c;
}

namespace
{
using Vec = std::vector<double>;

struct Model
{
    std::string name;
    std::vector<std::string> comps;
    std::string dict;
    double Tlo, Thi;
    bool pcsaft = false;
    bool cycleAbsent = false;   // edge arm: the absent component cycles 0..n-1
    //  An excess-Gibbs (MHV) rule: the one-component arm needs its own
    //  activityModel block, and the model's H^E is compared FD vs analytic.
    bool mhv = false;
};

struct Worst
{
    double dx = 0, dT = 0, dP = 0, gd = 0, sym = 0, euler = 0, pid = 0, tid = 0,
           defvs = 0, lnphiVs = 0, defvsLiquid = 0;
    int states = 0, skipped = 0, pseudo = 0, identityStates = 0;
};

//  PC-SAFT arm: the engine's numeric ln phi (a finite difference of a_res) is
//  noise-limited near 1e-6, so the finite-difference arm differences the
//  ANALYTIC first derivative (PCSAFT::lnPhiAnalytic) instead, and a separate
//  row holds that first derivative to the engine's ln phi.  Null for cubics.
const PCSAFT* gAnalytic = nullptr;

//  ln phi of the engine at (T, P, x), x normalised here (degree-0 form).
Vec lnphi(const EquationOfState& e, bool liq, double T, double P, Vec x)
{
    double s = 0;
    for (double v : x) s += v;
    for (double& v : x) v /= s;
    if (gAnalytic) return gAnalytic->lnPhiAnalytic(T, P, x, liq);
    const Vec f = liq ? e.phiLiquid(T, P, x) : e.phi(T, P, x);
    Vec l(x.size());
    for (std::size_t i = 0; i < x.size(); ++i) l[i] = std::log(f[i]);
    return l;
}

bool isPseudo(const EquationOfState& e, bool liq, double T, double P, const Vec& x)
{
    return liq ? e.liquidRootIsPseudo(T, P, x) : e.vapourRootIsPseudo(T, P, x);
}

//  4th-order central difference of f at 0 with step h (one-sided 2nd order
//  forward when `forward`: used where x_k is at or near zero).
template <class F>
Vec diff(F f, double h, bool forward)
{
    if (forward)
    {
        const Vec f0 = f(0.0), f1 = f(h), f2 = f(2.0 * h);
        Vec d(f0.size());
        for (std::size_t i = 0; i < d.size(); ++i)
            d[i] = (-3.0 * f0[i] + 4.0 * f1[i] - f2[i]) / (2.0 * h);
        return d;
    }
    const Vec a = f(2.0 * h), b = f(h), c = f(-h), d4 = f(-2.0 * h);
    Vec d(a.size());
    for (std::size_t i = 0; i < d.size(); ++i)
        d[i] = (-a[i] + 8.0 * b[i] - 8.0 * c[i] + d4[i]) / (12.0 * h);
    return d;
}

struct Fd
{
    Vec M, dT, dP;           // M row-major
    bool noisy = false;      // the stencil straddles a switch of root
};

Fd fdOf(const EquationOfState& e, bool liq, double T, double P, const Vec& x)
{
    const std::size_t n = x.size();
    Fd out;
    out.M.assign(n * n, 0.0);
    bool noisy = false;
    for (std::size_t k = 0; k < n; ++k)
    {
        auto col = [&](double hh)
        {
            const bool fwd = x[k] < 4.0 * hh;
            auto f = [&](double d)
            {
                Vec xp = x;
                xp[k] += d;
                return lnphi(e, liq, T, P, xp);
            };
            return diff(f, hh, fwd);
        };
        const Vec c1 = col(1.0e-5), c2 = col(2.0e-5);
        for (std::size_t i = 0; i < n; ++i)
        {
            out.M[i * n + k] = c1[i];
            if (std::fabs(c1[i] - c2[i]) > 1.0e-5 * std::max(1.0, std::fabs(c1[i])))
                noisy = true;
        }
    }
    auto ft = [&](double hh)
    {
        return diff([&](double d) { return lnphi(e, liq, T + d, P, x); }, hh, false);
    };
    auto fp = [&](double hh)
    {
        return diff([&](double d) { return lnphi(e, liq, T, P + d, x); }, hh, false);
    };
    out.dT = ft(1.0e-5 * T);
    out.dP = fp(1.0e-5 * P);
    const Vec t2 = ft(2.0e-5 * T), p2 = fp(2.0e-5 * P);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (std::fabs(out.dT[i] - t2[i]) * T > 1.0e-5 * std::max(1.0, std::fabs(out.dT[i] * T)))
            noisy = true;
        if (std::fabs(out.dP[i] - p2[i]) * P > 1.0e-5 * std::max(1.0, std::fabs(out.dP[i] * P)))
            noisy = true;
    }
    out.noisy = noisy;
    return out;
}

//  max |a - b| / max(1, max |b|)
double relErr(const Vec& a, const Vec& b, double sa = 1.0)
{
    double m = 0, s = 1.0;
    for (std::size_t i = 0; i < a.size(); ++i)
    {
        m = std::max(m, std::fabs(a[i] - b[i]) * sa);
        s = std::max(s, std::fabs(b[i]) * sa);
    }
    return m / s;
}

//  One state, one root: update the worst-case record.
void checkStateImpl(const EquationOfState& e, bool liq, double T, double P,
                const Vec& x, Worst& w, bool compareDefault)
{
    const std::size_t n = x.size();
    const bool pseudo = isPseudo(e, liq, T, P, x);
    Vec M, dT, dP;
    e.lnPhiDerivatives(T, P, x, liq, M, dT, dP);
    const Fd fd = fdOf(e, liq, T, P, x);
    if (fd.noisy)
    {
        ++w.skipped;
        return;
    }
    ++w.states;
    if (pseudo) ++w.pseudo;

    //  PC-SAFT: the analytic first derivative against the engine's numeric ln phi.
    if (gAnalytic)
    {
        const Vec fa = gAnalytic->lnPhiAnalytic(T, P, x, liq);
        const Vec f = liq ? e.phiLiquid(T, P, x) : e.phi(T, P, x);
        for (std::size_t i = 0; i < n; ++i)
            w.lnphiVs = std::max(w.lnphiVs, std::fabs(fa[i] - std::log(f[i])));
    }
    //  (a) analytic against the engine's own finite difference.
    w.dx = std::max(w.dx, relErr(M, fd.M));
    Vec aT(n), fT(n), aP(n), fP(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        aT[i] = dT[i] * T; fT[i] = fd.dT[i] * T;
        aP[i] = dP[i] * P; fP[i] = fd.dP[i] * P;
    }
    w.dT = std::max(w.dT, relErr(aT, fT));
    w.dP = std::max(w.dP, relErr(aP, fP));

    //  base-class default (finite differences inside the model) against analytic.
    //  PC-SAFT: only on gas-like states (Z >= 0.7): the default differences the
    //  engine's NUMERIC ln phi, whose noise (about 1e-6 in a liquid) over a step
    //  of 1e-6 makes the default's liquid derivatives wrong by order one -- the
    //  reason the override exists, reported by the gate and not judged.
    double zGas = 1.0;
    if (gAnalytic)
        zGas = P * (liq ? e.molarVolumeLiquid(T, P, x) : e.molarVolume(T, P, x))
             / (constant::R * T);
    if (compareDefault && !pseudo && zGas >= 0.7)
    {
        Vec dM, ddT, ddP;
        e.EquationOfState::lnPhiDerivatives(T, P, x, liq, dM, ddT, ddP);
        Vec bT(n), bP(n);
        for (std::size_t i = 0; i < n; ++i) { bT[i] = ddT[i] * T; bP[i] = ddP[i] * P; }
        w.defvs = std::max({ w.defvs, relErr(dM, M), relErr(bT, aT), relErr(bP, aP) });
    }
    //  REPORTED, not judged: the same comparison on the liquid-like states
    //  (Z < 0.7) of a PC-SAFT package -- the figure that shows why the analytic
    //  override exists (the default's liquid derivatives are wrong by order one).
    if (compareDefault && gAnalytic && !pseudo && zGas < 0.7)
    {
        Vec dM, ddT, ddP;
        e.EquationOfState::lnPhiDerivatives(T, P, x, liq, dM, ddT, ddP);
        Vec bT(n), bP(n);
        for (std::size_t i = 0; i < n; ++i) { bT[i] = ddT[i] * T; bP[i] = ddP[i] * P; }
        w.defvsLiquid = std::max({ w.defvsLiquid, relErr(dM, M), relErr(bT, aT), relErr(bP, aP) });
    }

    //  No identity holds on a pseudo-root (Z is not a root of the pressure
    //  equation): the finite-difference arm alone judges those states.
    //  (a PC-SAFT pseudo-root is the other branch's density: still a root of
    //  P(rho) = P, so the identities hold there and are checked.)
    if (pseudo && !gAnalytic) return;
    ++w.identityStates;
    double scale = 1.0;
    for (double v : M) scale = std::max(scale, std::fabs(v));
    double gd = 0, eu = 0, sy = 0;
    for (std::size_t k = 0; k < n; ++k)
    {
        double s = 0, t = 0;
        for (std::size_t i = 0; i < n; ++i)
        {
            s += x[i] * M[i * n + k];
            t += x[i] * M[k * n + i];
            sy = std::max(sy, std::fabs(M[i * n + k] - M[k * n + i]));
        }
        gd = std::max(gd, std::fabs(s));
        eu = std::max(eu, std::fabs(t));
    }
    w.gd = std::max(w.gd, gd / scale);
    w.euler = std::max(w.euler, eu / scale);
    w.sym = std::max(w.sym, sy / scale);

    //  (c) sum x dlnphi/dP = (Z - 1)/P, sum x dlnphi/dT = -H^R/(R T^2), the
    //  engine's own Z (from its volume) and H^R at the root asked.
    const double RT = constant::R * T;
    const double v  = liq ? e.molarVolumeLiquid(T, P, x) : e.molarVolume(T, P, x);
    const double Zt = P * v / RT;
    const double HR = liq ? e.H_residualLiquid(T, P, x) : e.H_residual(T, P, x);
    double sP = 0, sT = 0;
    for (std::size_t i = 0; i < n; ++i) { sP += x[i] * dP[i]; sT += x[i] * dT[i]; }
    w.pid = std::max(w.pid, std::fabs(P * sP - (Zt - 1.0)) / std::max(1.0, std::fabs(Zt - 1.0)));
    w.tid = std::max(w.tid, std::fabs(T * sT + HR / RT) / std::max(1.0, std::fabs(HR / RT)));
}

//  A state the engine refuses (PC-SAFT outside its packing domain) is skipped
//  and counted, never silently dropped.
void checkState(const EquationOfState& e, bool liq, double T, double P,
                const Vec& x, Worst& w, bool compareDefault)
{
    try
    {
        checkStateImpl(e, liq, T, P, x, w, compareDefault);
    }
    catch (const std::exception&)
    {
        ++w.skipped;
    }
}

void printWorst(const std::string& tag, const Worst& w)
{
    std::printf("RESULT %s states=%d skipped=%d pseudo=%d identityStates=%d dx=%.3e dT=%.3e "
                "dP=%.3e gibbsDuhem=%.3e symmetry=%.3e euler=%.3e pIdentity=%.3e "
                "tIdentity=%.3e defaultVsAnalytic=%.3e lnphiVsEngine=%.3e "
                "defaultVsAnalyticLiquid=%.3e\n",
                tag.c_str(), w.states, w.skipped, w.pseudo, w.identityStates, w.dx,
                w.dT, w.dP, w.gd, w.sym, w.euler, w.pid, w.tid, w.defvs, w.lnphiVs,
                w.defvsLiquid);
}
} // namespace

int main(int argc, char** argv)
{
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    ActivityModel::registerBuiltins();
    EquationOfState::registerBuiltins();
    //  the catalogue root, so a `binaryParameters { a-b { } }` pair resolves its record
    const char* home = std::getenv("CHOUPO_HOME");
    Database database(std::string(home ? home : ".") + "/data");
    const int N = argc > 1 ? std::atoi(argv[1]) : 200;
    const unsigned long seed = argc > 2 ? std::strtoul(argv[2], nullptr, 10) : 545UL;

    const std::string kijHC =
        " binaryInteractions ( { i propane; j nButane; kij 0.011; }"
        " { i propane; j benzene; kij 0.023; } { i nHexane; j benzene; kij -0.007; } );";
    const std::string vtMC =
        " volumeTranslation { model JhaveriYoungren; components {"
        " methanol { s -0.05; source \"probe, illustrative\"; }"
        " water { s -0.10; source \"probe, illustrative\"; } } }";
    const std::vector<Model> models = {
        { "SRK", { "propane", "nButane", "nHexane", "benzene" },
          "model SRK; mixingRule vanDerWaalsOneFluid;" + kijHC, 250.0, 620.0 },
        { "PR", { "propane", "nButane", "nHexane", "benzene" },
          "model PR; mixingRule vanDerWaalsOneFluid;" + kijHC, 250.0, 620.0 },
        { "PR+MathiasCopeman+translation", { "methanol", "water" },
          "model PR; alphaFunction MathiasCopeman; binaryInteractions ( { i methanol;"
          " j water; kij -0.05; } );" + vtMC, 300.0, 620.0 },
        //  PC-SAFT hard chain + dispersion (non-associating components; the kij
        //  are ILLUSTRATIVE: they exercise the pair sums, they are not data).
        { "PC-SAFT", { "CH4", "propane", "nButane", "nHexane" },
          "model PCSAFT; binaryInteractions ( { i CH4; j propane; kij 0.02; }"
          " { i propane; j nHexane; kij 0.01; } { i CH4; j nHexane; kij 0.04; } );",
          200.0, 560.0, true },
        //  PC-SAFT with Wertheim association (C545 S4): ethanol and water carry
        //  the catalogue's pcsaft blocks (2B); the two kij are ILLUSTRATIVE.
        //  The edge arm cycles the absent component so ethanol (associating)
        //  is at x = 0 and 1e-10 on purpose.
        { "PC-SAFT+association", { "ethanol", "water", "nHexane", "propane" },
          "model PCSAFT; binaryInteractions ( { i ethanol; j water; kij -0.05; }"
          " { i ethanol; j nHexane; kij 0.03; } );",
          290.0, 520.0, true, true },
        //  C545 S2: the zero-pressure excess-Gibbs rules on SRK, G^E from the
        //  catalogue's NRTL pair (methanol-water), a UNIQUAC pair and a Wilson
        //  pair (benzene-ethanol).  T 300-600 K keeps the matched beta in the
        //  rule's fitted neighbourhood; the pairs are the catalogue's own.
        { "SRK-MHV1-NRTL", { "methanol", "water" },
          "model SRK; mixingRule MHV1; activityModel { model NRTL; binaryParameters {"
          " methanol-water { } } }", 300.0, 600.0, false, false, true },
        { "SRK-MHV2-NRTL", { "methanol", "water" },
          "model SRK; mixingRule MHV2; activityModel { model NRTL; binaryParameters {"
          " methanol-water { } } }", 300.0, 600.0, false, false, true },
        { "SRK-MHV1-UNIQUAC", { "benzene", "ethanol" },
          "model SRK; mixingRule MHV1; activityModel { model UNIQUAC; binaryParameters {"
          " benzene-ethanol { } } }", 300.0, 600.0, false, false, true },
        { "SRK-MHV2-Wilson", { "benzene", "ethanol" },
          "model SRK; mixingRule MHV2; activityModel { model Wilson; binaryParameters {"
          " benzene-ethanol { } } }", 300.0, 600.0, false, false, true } };

    for (const auto& m : models)
    {
        std::vector<Component> comps;
        for (const auto& c : m.comps) comps.push_back(fromCatalogue(c));
        auto eos = EquationOfState::New(Dictionary::fromString(m.dict), comps);
        gAnalytic = m.pcsaft ? dynamic_cast<const PCSAFT*>(eos.get()) : nullptr;
        if (m.pcsaft && !gAnalytic) return 2;
        const std::size_t n = comps.size();
        std::mt19937_64 rng(seed);
        std::uniform_real_distribution<double> U(0.0, 1.0);
        for (int liq = 0; liq < 2; ++liq)
        {
            Worst w;
            rng.seed(seed + 17 * liq);
            for (int s = 0; s < N; ++s)
            {
                const double T = m.Tlo + (m.Thi - m.Tlo) * U(rng);
                const double P = 1.0e5 * std::exp(std::log(0.5) + (std::log(80.0) - std::log(0.5)) * U(rng));
                Vec x(n);
                double sum = 0;
                for (auto& v : x) { v = -std::log(1.0 - U(rng) * 0.999); sum += v; }
                for (auto& v : x) v /= sum;
                checkState(*eos, liq == 1, T, P, x, w, true);
            }
            printWorst(m.name + (liq ? " liquid" : " vapour") + " random", w);
        }

        //  The standing inconsistency of the MHV rule (C545 S2): `mix` takes
        //  dbeta/dT from ActivityModel::excessEnthalpy (a 0.05 K central
        //  difference), the second partials from the analytic d ln gamma/dT.
        //  INFO line, not judged: |H^E_FD - H^E_analytic|/(R T) over random states.
        if (m.mhv && m.name.find("NRTL") != std::string::npos)
        {
            auto act = ActivityModel::New(Dictionary::fromString(
                "model NRTL; binaryParameters { methanol-water { } }"), comps);
            double worst = 0, worstRel = 0;
            std::mt19937_64 r2(seed + 313);
            for (int s = 0; s < N; ++s)
            {
                const double T = m.Tlo + (m.Thi - m.Tlo) * U(r2);
                Vec x(n);
                double sum = 0;
                for (auto& v : x) { v = -std::log(1.0 - U(r2) * 0.999); sum += v; }
                for (auto& v : x) v /= sum;
                Vec dn, dTg;
                act->lnGammaDerivatives(T, x, dn, dTg);
                double hAn = 0;
                for (std::size_t i = 0; i < n; ++i) hAn -= x[i] * dTg[i];
                hAn *= constant::R * T * T;
                const double hFd = act->excessEnthalpy(T, x);
                worst = std::max(worst, std::fabs(hFd - hAn) / (constant::R * T));
                worstRel = std::max(worstRel, std::fabs(hFd - hAn) / std::max(1.0, std::fabs(hAn)));
            }
            std::printf("INFO heFdVsAnalytic %s maxAbsOverRT=%.3e maxRel=%.3e\n",
                        m.name.c_str(), worst, worstRel);
        }

        //  (d) edge states: x_i = 0 and x_i = 1e-10 (one component absent or
        //  vanishing), both roots, 20 states each.
        for (const double eps : { 0.0, 1.0e-10 })
        {
            Worst w;
            for (int liq = 0; liq < 2; ++liq)
            {
                rng.seed(seed + 101 + liq);
                for (int s = 0; s < 20; ++s)
                {
                    const double T = m.Tlo + (m.Thi - m.Tlo) * U(rng);
                    const double P = 1.0e5 * std::exp(std::log(0.5) + (std::log(80.0) - std::log(0.5)) * U(rng));
                    Vec x(n);
                    double sum = 0;
                    const std::size_t absent = m.cycleAbsent
                        ? static_cast<std::size_t>(s + liq) % n
                        : static_cast<std::size_t>(U(rng) * n) % n;
                    for (std::size_t i = 0; i < n; ++i)
                    {
                        x[i] = (i == absent) ? 0.0 : -std::log(1.0 - U(rng) * 0.999);
                        sum += x[i];
                    }
                    for (auto& v : x) v /= sum;
                    x[absent] = eps;
                    sum = 0;
                    for (double v : x) sum += v;
                    for (auto& v : x) v /= sum;
                    checkState(*eos, liq == 1, T, P, x, w, false);
                }
            }
            printWorst(m.name + (eps == 0.0 ? " x_i=0" : " x_i=1e-10"), w);
        }

        //  (d) n = 1: the pure component, J = [0] exactly by Gibbs-Duhem.
        {
            std::vector<Component> one;
            one.push_back(fromCatalogue(m.comps[0]));
            //  a single-component package carries no pair list and only its own shift
            std::string d1b = m.dict.substr(0, m.dict.find("model ") + 6);
            d1b = "model " + std::string(m.pcsaft ? "PCSAFT" : m.name.compare(0, 3, "SRK") == 0 ? "SRK" : "PR") + ";";
            if (m.mhv)
                d1b += std::string(" mixingRule ") + (m.name.find("MHV2") != std::string::npos ? "MHV2" : "MHV1")
                     + "; activityModel { model NRTL; }";
            if (m.name.find("MathiasCopeman") != std::string::npos)
                d1b += " alphaFunction MathiasCopeman; volumeTranslation { model JhaveriYoungren;"
                       " components { " + m.comps[0] + " { s -0.05; source \"probe, illustrative\"; } } }";
            auto e1 = EquationOfState::New(Dictionary::fromString(d1b), one);
            gAnalytic = m.pcsaft ? dynamic_cast<const PCSAFT*>(e1.get()) : nullptr;
            Worst w;
            rng.seed(seed + 211);
            for (int liq = 0; liq < 2; ++liq)
                for (int s = 0; s < 20; ++s)
                {
                    const double T = m.Tlo + (m.Thi - m.Tlo) * U(rng);
                    const double P = 1.0e5 * std::exp(std::log(0.5) + (std::log(80.0) - std::log(0.5)) * U(rng));
                    checkState(*e1, liq == 1, T, P, Vec{ 1.0 }, w, false);
                    try
                    {
                        Vec M, dT, dP;
                        e1->lnPhiDerivatives(T, P, Vec{ 1.0 }, liq == 1, M, dT, dP);
                        w.gd = std::max(w.gd, std::fabs(M[0]));
                    }
                    catch (const std::exception&) { }   // counted by checkState above
                }
            printWorst(m.name + " n=1", w);
        }
    }
    return 0;
}
