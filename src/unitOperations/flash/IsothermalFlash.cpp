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
\*---------------------------------------------------------------------------*/

#include "thermo/phase/PurePhase.H"
#include "IsothermalFlash.H"
#include "thermo/activityCoefficient/HenryMixedSolventActivity.H"
#include <algorithm>
#include "thermo/PropertyDomainError.H"
#include "core/Advisory.H"
#include "core/Constants.H"
#include "thermo/phase/SolidPhase.H"
#include "thermo/solidEquilibrium/SolidEquilibrium.H"
#include "solver/NelderMead.H"
#include "solver/NewtonND.H"
#include "solver/NewtonRaphson.H"
#include "solver/StabilityTest.H"
#include "solver/StabilityCertificate.H"
#include "unitOperations/flash/LiquidCertificate.H"
#include "unitOperations/flash/LiquidLiquidSplit.H"
#include "unitOperations/flash/GibbsDescent.H"
#include "unitOperations/flash/SingleVolatileSplit.H"
#include "solver/Wegstein.H"

#include <cstdlib>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <memory>
#include <sstream>
#include <stdexcept>
#include "streams/SpeciationBlock.H"
#include "unitOperations/flash/StreamEquilibrium.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "unitOperations/analytic/FlashAnalytic.H"
#include "unitOperations/analytic/ChainJacobian.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

namespace Choupo {

namespace {
//  C729 S2: the default rich-end component of an LL / VLLE search, stepped
//  past the solutes of a mixed-solvent Henry group.  With no group these
//  return their argument.
std::size_t firstNotMixedHenry(const ThermoPackage& thermo, std::size_t i, std::size_t n)
{
    for (std::size_t k = i; k < n; ++k)
        if (!thermo.isMixedHenrySolute(k)) return k;
    return i;
}
std::size_t lastNotMixedHenry(const ThermoPackage& thermo, std::size_t i)
{
    for (std::size_t k = i + 1; k-- > 0;)
        if (!thermo.isMixedHenrySolute(k)) return k;
    return i;
}
} // namespace

namespace {

//  AN ABSENT COMPONENT IS NOT A TERM (2026-10-05, DEV.md C35 / 4d D1).  Every
//  sum over z_i below SKIPS z_i = 0.  The term it drops is exactly zero
//  wherever it is defined, so every other state sums the same numbers, bit for
//  bit; where it is NOT defined -- a nonvolatile (K = 0) the stream carries
//  none of, at V = 1 -- it was 0 * (-1) / 0 = NaN, and one NaN poisons the
//  sum.  A superheated evaporator chest (water, and zero of the liquor's
//  sucrose or salt) then never read as vapour: the dew test `g(V=1)` was NaN,
//  the flash returned an unconverged "two-phase" answer, and the engine
//  refused a plainly superheated chest on every corpus package.
scalar RR(const sVector& z, const sVector& K, scalar V)
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < z.size(); ++i)
    {
        if (z[i] == 0.0) continue;
        s += z[i] * (K[i] - 1.0) / (1.0 + V * (K[i] - 1.0));
    }
    return s;
}

scalar dRR_dV(const sVector& z, const sVector& K, scalar V)
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < z.size(); ++i)
    {
        if (z[i] == 0.0) continue;   // an absent component is not a term (above)
        scalar d = 1.0 + V * (K[i] - 1.0);
        s -= z[i] * (K[i] - 1.0) * (K[i] - 1.0) / (d * d);
    }
    return s;
}

//  ---- The NONSMOOTH VL equation (C550 S5, opt-in `model nonsmooth;`) -----
//
//  Watson (2018, PhD thesis, MIT, section 4.4, eq. 4.26, p. 116):
//      mid{ alpha, -g(alpha), alpha - 1 } = 0,
//  g the Rachford-Rice function and mid the median of three numbers.  ONE
//  equation for all three regimes: alpha = 0 (subcooled: g(0) <= 0),
//  alpha in (0,1) with g = 0 (two-phase), alpha = 1 (superheated: g(1) >= 0);
//  p. 116 gives the three cases, p. 108-109 the mid operator.
//  Here F(alpha) = mid{...} is nondecreasing, F < 0 for alpha < 0 and
//  F > 0 for alpha > 1 (mid clamps -g into [alpha-1, alpha]), so the root
//  lies in [0,1] and 1 + alpha (K-1) > 0 there: g has no pole.  The solve is
//  a semismooth Newton (the generalized derivative of the median is that of
//  the argument it selects: 1, -g', 1) kept inside a sign-bracket of F, with
//  a bisection step when the Newton step leaves the bracket.
struct NonsmoothVL
{
    scalar alpha;
    int    iterations;
    scalar residual;
    bool   converged;
};

scalar midOf3(scalar a, scalar b, scalar c)
{
    return std::max(std::min(a, b), std::min(std::max(a, b), c));
}

NonsmoothVL solveNonsmoothVL(const sVector& z, const sVector& K,
                             scalar alpha0, scalar tol, int maxIter)
{
    auto F = [&](scalar a, scalar& dF)
    {
        const scalar b = -RR(z, K, a), c = a - 1.0;
        const scalar f = midOf3(a, b, c);
        //  the selected argument's derivative: 1, -g', 1
        dF = (f == b && b != a && b != c) ? -dRR_dV(z, K, a) : 1.0;
        return f;
    };
    scalar lo = 0.0, hi = 1.0, dF = 1.0;
    scalar a = std::min(std::max(alpha0, 0.0), 1.0);
    NonsmoothVL out{a, 0, 0.0, false};
    for (int it = 0; it < maxIter; ++it)
    {
        const scalar f = F(a, dF);
        out.alpha = a; out.iterations = it; out.residual = std::abs(f);
        if (!std::isfinite(f)) return out;
        if (std::abs(f) <= tol) { out.converged = true; return out; }
        if (f < 0.0) lo = a; else hi = a;
        scalar an = (dF > 0.0) ? a - f / dF : 0.5 * (lo + hi);
        if (!(an >= lo && an <= hi)) an = 0.5 * (lo + hi);
        if (hi - lo < 1.0e-15) { out.converged = true; return out; }
        a = an;
    }
    scalar d = 1.0;
    out.residual = std::abs(F(a, d)); out.alpha = a;
    out.converged = out.residual <= tol;
    return out;
}

//  ---- The LIQUID+SOLID (SLE) branch -- migration S4b (2026-08-09) --------
//
//  A declared crystallizing SolidPhase beside ONE liquid and NO vapour is a
//  freeze-concentration problem: the liquid concentrates until the crystal
//  component's activity satisfies  gamma_c x_c = exp(-dG_fus/(R T))  --
//  the K = 1 identity SolidPhase::fEffective derives (and check_ice_freezing
//  pins in closed form).  Presence is decided by THE ONE solid-equilibrium
//  mechanism (solidEq::equilibrate, ruling R1's active-set + simultaneous
//  damped Newton): each solid phase becomes a SolidCandidate whose lnSI is
//  ln(f_liquid_c / f_solid_c) at the CURRENT liquid inventory and whose
//  `remove` pulls the owning component out of that inventory -- the one
//  ledger.  Nothing here knows what the crystal is; the model lives entirely
//  behind the two fEffective calls, which share the SAME Psat reference by
//  construction.
//
//  The solve runs on a per-MOLE-OF-FEED basis: the solver's Jacobian probes
//  are ABSOLUTE transfers (1e-8..1e-4 mol), so a normalised inventory keeps
//  them well-scaled whatever the case's F.
FlashSolution solveSLE(const FlashInput&    in,
                       const ThermoPackage& thermo,
                       const FlashOptions&  opts,
                       std::size_t          liqIdx,
                       const std::vector<std::size_t>& solidIdxs)
{
    const std::size_t n = in.z.size();
    sVector nLiq = in.z;                     // liquid inventory, mol / mol feed

    std::vector<solidEq::SolidCandidate> cands;
    std::vector<std::size_t> crystalOf;      // candidate -> component index
    std::vector<std::size_t> solidOf;        // candidate -> solid phase index
    for (auto si : solidIdxs)
    {
        const auto& sp = dynamic_cast<const SolidPhase&>(thermo.phase(si));
        const std::size_t c = sp.crystalIndex();
        //  A crystal of a component the feed does not carry: absent means
        //  absent -- no candidate, no announcement (the same posture stageK
        //  takes for an exact zero).
        if (!(in.z[c] > 0.0)) continue;

        solidEq::SolidCandidate cd;
        cd.name = sp.name();
        cd.lnSI = [&thermo, &nLiq, &in, liqIdx, si, c](scalar T) -> scalar
        {
            scalar tot = 0.0;
            for (auto v : nLiq) tot += v;
            if (!(nLiq[c] > 0.0) || !(tot > 0.0))
                throw std::runtime_error("IsothermalFlash[SLE]: the liquid's "
                    "inventory of '" + thermo.comp(c).name() + "' is exhausted "
                    "-- complete solidification leaves no liquid phase, and a "
                    "LIQUID+SOLID equilibrium needs both.  A pure (or nearly "
                    "pure) feed below its melting point freezes entirely; that "
                    "answer is outside this phase set.  Raise T, or add "
                    "solute.");
            sVector x(nLiq);
            for (auto& v : x) v /= tot;
            //  fEffective is the X-FREE effective fugacity (the K-value
            //  convention: gamma_i * Psat_i for a liquid), so the liquid's
            //  actual fugacity needs the mole fraction back:
            //  f_liq_c = x_c * gamma_c * Psat_c.  The solid side is a PURE
            //  crystal (activity 1) and stays as returned.  Getting this
            //  wrong reads as d lnSI/dn = +d ln(gamma)/dn and the solver's
            //  own consistency guard refuses -- which is how this line was
            //  first written wrong and caught in the same minute.
            const scalar fL = x[c]
                * thermo.phase(liqIdx).fEffective(T, in.P, x)[c];
            const scalar fS = thermo.phase(si).fEffective(T, in.P, x)[c];
            return std::log(fL / fS);
        };
        cd.remove = [&nLiq, c](scalar dn) { nLiq[c] -= dn; };
        //  The liquid holds nLiq[c] of the crystal's component; the solver
        //  keeps a step inside it (fraction to the boundary, C173).
        cd.capacity = [&nLiq, c]() -> scalar { return nLiq[c]; };
        cands.push_back(std::move(cd));
        crystalOf.push_back(c);
        solidOf.push_back(si);
    }

    //  Glass-box: at verbosity 4 show each candidate's opening state -- the
    //  two fugacities and the lnSI the complementarity starts from.
    if (opts.verbosity >= 4)
        for (std::size_t j = 0; j < cands.size(); ++j)
        {
            const std::size_t c = crystalOf[j];
            sVector x(nLiq);
            scalar tot = 0.0; for (auto v : x) tot += v;
            for (auto& v : x) v /= tot;
            const scalar fL = x[c]
                * thermo.phase(liqIdx).fEffective(in.T, in.P, x)[c];
            const scalar fS = thermo.phase(solidOf[j]).fEffective(in.T, in.P, x)[c];
            std::cout << "  [sle:debug] candidate '" << cands[j].name
                      << "' (crystal of " << thermo.comp(c).name() << "): "
                      << "f_liquid = x*gamma*Psat = " << fL
                      << " Pa, f_solid = " << fS
                      << " Pa, lnSI = " << std::log(fL / fS) << "\n";
        }

    std::vector<std::string> events;
    int iters = 0;
    try
    {
        iters = solidEq::equilibrate(cands, in.T, 400, 1.0e-10, &events);
    }
    catch (...)
    {
        //  The narration up to the failure is evidence; a throw must not
        //  swallow it (and the buffer must not either -- hence the flush).
        if (opts.verbosity >= 2)
            for (const auto& e : events)
                std::cout << "  [sle] " << e << "\n";
        std::cout.flush();
        throw;
    }
    if (opts.verbosity >= 2)
        for (const auto& e : events)
            std::cout << "  [sle] " << e << "\n";

    FlashSolution sol;
    sol.sleBranch  = true;
    sol.converged  = true;                   // equilibrate throws otherwise
    sol.iterations = iters;
    sol.V_over_F   = 0.0;
    //  The chemistry-route convention, kept deliberately: sol.x is the
    //  apparent LIQUID+SOLID material (the crystal still inside), and the
    //  stream assembly subtracts solidFlows to leave the fluid -- so the
    //  outlet's overall material equals the feed exactly, by construction.
    sol.x = in.z;
    sol.y.assign(n, 0.0);
    sol.K.assign(n, 0.0);

    sVector s(n, 0.0);
    scalar  nSolid = 0.0, rMax = 0.0;
    bool    any = false;
    for (std::size_t j = 0; j < cands.size(); ++j)
        if (cands[j].n > 0.0)
        {
            s[crystalOf[j]] += cands[j].n * in.F;
            nSolid += cands[j].n;
            rMax = std::max(rMax, std::fabs(cands[j].lnSI(in.T)));
            any = true;
        }
    sol.residual = rMax;
    if (any) sol.solidFlows = s;
    sol.regime = any
        ? "liquid + solid (SLE: crystallizing solid at equilibrium)"
        : "subcooled liquid (declared solid stays subsaturated)";

    //  Glass-box observables: the crystal component's ACTIVITY in the liquor
    //  beside the closed-form saturation value it must equal when the solid
    //  is present -- the freezing-point-depression identity, published so a
    //  reader (and the gate) can check K = 1 without rerunning anything.
    sol.extraKpis["solidFraction"] = nSolid;         // mol solid / mol feed
    {
        scalar tot = 0.0;
        for (auto v : nLiq) tot += v;
        sVector x(nLiq);
        if (tot > 0.0) for (auto& v : x) v /= tot;
        const auto gamma = thermo.phase(liqIdx).activityCoefficients(in.T, x);
        for (std::size_t j = 0; j < cands.size(); ++j)
        {
            const std::size_t c = crystalOf[j];
            const Component& comp = thermo.comp(c);
            sol.extraKpis["a_" + comp.name()] = gamma[c] * x[c];
            //  The crystal's own dG_fus (one home: SolidPhase::fusionGibbs),
            //  never a second copy of the law (Murphy & Koop for ice, lowT E1).
            const auto& sp = dynamic_cast<const SolidPhase&>(
                thermo.phase(solidOf[j]));
            const scalar dGfus = sp.fusionGibbs(in.T);
            sol.extraKpis["aEq_" + comp.name()] =
                std::exp(-dGfus / (constant::R * in.T));
        }
    }
    return sol;
}

//  ONE LIQUID GIBBS SURFACE, OR A REFUSAL (2026-10-26, DEV.md 4c C173).  The
//  grammar lets each named liquid of a gammaGamma package carry its OWN
//  activity model, and the LL / VLLE machinery of this unit assumes the two
//  share one: the stability test measures the feed against ONE surface, the
//  starts and the incipient-phase route draw both liquids on it, the hints
//  relabel the two liquids by SWAPPING COMPOSITIONS (which moves a
//  composition onto the other model), and the closing TPD tests beta on
//  alpha's model.  On two different surfaces the answer was "one liquid on
//  whichever surface is listed FIRST" -- ideal first and NRTL second
//  (Gmix/RT -0.6931 against -1.8905) published one ideal liquid, at exit 0.
//  Two surfaces are refused by name until the machinery carries them; the
//  reactive second liquid already refuses the same thing (CLAUDE.md, THE
//  SECOND LIQUID).  The test is the models' own answer: gamma at the feed,
//  at the equimolar point and near each pure component -- two surfaces that
//  agree everywhere this looks are the same surface for every purpose here.
void refuseTwoLiquidSurfaces(const ThermoPackage& thermo, std::size_t pA,
                             std::size_t pB, scalar T, const sVector& z)
{
    const std::size_t n = z.size();
    std::vector<sVector> probes{ z, sVector(n, 1.0 / static_cast<scalar>(n)) };
    for (std::size_t k = 0; k < n; ++k)
    {
        sVector c(n, 0.02 / static_cast<scalar>(std::max<std::size_t>(n - 1, 1)));
        c[k] = (n > 1) ? 0.98 : 1.0;
        probes.push_back(c);
    }
    for (const auto& x : probes)
    {
        const sVector gA = thermo.phase(pA).activityCoefficients(T, x);
        const sVector gB = thermo.phase(pB).activityCoefficients(T, x);
        for (std::size_t i = 0; i < n; ++i)
            if (std::abs(gA[i] - gB[i]) > 1.0e-10 * std::max<scalar>(1.0, std::abs(gA[i])))
            {
                std::ostringstream m;
                m << "isothermalFlash: the liquid phases '"
                  << thermo.phase(pA).name() << "' and '"
                  << thermo.phase(pB).name() << "' are on DIFFERENT activity"
                     " surfaces (gamma_" << thermo.comp(i).name() << " = "
                  << gA[i] << " against " << gB[i] << " at the same T and"
                     " composition).  The liquid-liquid stability test, the"
                     " multi-start and the labelling of the two liquids all"
                     " assume ONE liquid Gibbs surface shared by both, so two"
                     " surfaces are refused rather than answered on whichever"
                     " liquid is listed first.  Declare one shared"
                     " `equilibrium.liquid.activityModel` (or the same model in"
                     " both liquidPhases entries).";
                throw std::runtime_error(m.str());
            }
    }
}

} // anonymous namespace

//  The VLLE port unpacking: its ONE home, declared in IsothermalFlash.H
//  (the comment there says why it left the anonymous namespace).
VllePorts vllePorts(const FlashSolution& sol, std::size_t n)
{
    VllePorts p;
    p.vapour.vf = 1.0;
    if (sol.threePhase)
    {
        p.vapour.beta = sol.betaVapor;
        p.vapour.z    = sol.xVapor;
        p.alpha.beta  = sol.V_over_F;
        p.alpha.z     = sol.x;
        p.beta.beta   = 1.0 - sol.betaVapor - sol.V_over_F;
        p.beta.z      = sol.y;
    }
    else if (sol.liquidLiquid)
    {
        //  LL fallback: x = alpha, y = beta, V_over_F = the beta fraction.
        //  Read off the solution's KIND, never off `sol.regime`: that string
        //  is prose for a human, and the LL fallback's own wording
        //  ("... VLLE attempt ...") contains "VL", so a substring test sent
        //  its beta LIQUID out on the vapour port with vf = 1 (DEV.md
        //  section 5, 2026-10-05).
        p.vapour.z.assign(n, 0.0);
        p.alpha.beta  = 1.0 - sol.V_over_F;
        p.alpha.z     = sol.x;
        p.beta.beta   = sol.V_over_F;
        p.beta.z      = sol.y;
    }
    else
    {
        //  V+L fallback: x is the liquid, y the vapour.  A single liquid
        //  (V_over_F = 0, y all zero) lands here too: everything on alpha.
        p.vapour.beta = sol.V_over_F;
        p.vapour.z    = sol.y;
        p.alpha.beta  = 1.0 - sol.V_over_F;
        p.alpha.z     = sol.x;
        p.beta.z.assign(n, 0.0);
    }
    return p;
}

//  C550 S2c, FLASH HALF: `operation { certifyLiquids yes; }`.  INFORMATION
//  ONLY: each liquid the flash PUBLISHES (and the feed when it is one single
//  liquid) is handed to solver::certifyLiquidStability at the flash's own
//  (T, P) and the verdict line is printed.  Read after the answer is final,
//  never read by the flash: the solution, the regime and every exit code are
//  what they were without the key.  A verdict is a statement about the
//  activity model's Gibbs surface as stored (Theory Guide
//  \\ref{sec:stability-certificate}), not about the real mixture and not
//  about the engine's own evaluation of gamma.  NOT CERTIFIABLE is printed
//  with its reason (a model with no interval enclosure, a liquid with a
//  component at z <= 0, a reactive package) and is never an error.
static void printLiquidCertificates(const FlashSolution&  sol,
                             const ThermoPackage&  thermo,
                             const FlashInput&     in)
{
    struct Liq { std::string label; sVector x; };
    std::vector<Liq> liqs;
    if (sol.threePhase)
    {
        const auto ports = vllePorts(sol, thermo.n());
        liqs.push_back({"liquid alpha", ports.alpha.z});
        liqs.push_back({"liquid beta",  ports.beta.z});
    }
    else if (sol.liquidLiquid)
    {
        liqs.push_back({"liquid alpha", sol.x});
        liqs.push_back({"liquid beta",  sol.y});
    }
    else if (sol.V_over_F <= 0.0)
        liqs.push_back({"feed (one single liquid)", sol.x});
    else if (sol.V_over_F < 1.0)
        liqs.push_back({"liquid", sol.x});
    std::cout << "  [flash] liquid stability certificate (C550 S2c, `certifyLiquids yes;`;"
                 " information only: the answer above is unchanged)\n";
    if (liqs.empty())
    {
        std::cout << "    no liquid is published (single vapour): nothing to certify\n\n";
        return;
    }
    const bool reactive = thermo.hasReactiveEquilibrium();
    for (const auto& l : liqs)
    {
        std::cout << "    " << l.label << ": ";
        if (reactive || !thermo.hasActivity())
        {
            std::cout << "NOT CERTIFIABLE: "
                      << (reactive ? "the package resolves a reactive electrolyte"
                                     " equilibrium (speciation is solved jointly)"
                                   : "the package has no activity-coefficient model"
                                     " (equation-of-state liquid)")
                      << "; nothing proven at T = " << in.T << " K, P = " << in.P
                      << " Pa\n";
            continue;
        }
        sVector x = l.x;
        scalar sum = 0.0;
        for (auto v : x) sum += v;
        if (sum > 0.0) for (auto& v : x) v /= sum;
        const auto c = solver::certifyLiquidStability(thermo.activity(), in.T, in.P, x);
        std::cout << c.sentence() << "\n";
    }
    std::cout << "    " << solver::StabilityCertificate::assumptions() << "\n\n";
}


//  A MARGINAL PUBLISHED LIQUID (C550 S0b).  The tangent-plane test of each
//  published liquid may land in the marginal band (tm between -1e-3 and
//  -1e-8, a trial distinct from the liquid): a proof that a further liquid
//  lowers G, too weak to refuse.  The answer is kept (acceptance unchanged)
//  and SAID, by one sentence for every path (LL, warm start, VLLE sub-answers).
//  Empty when neither liquid is marginal.
static std::string marginalPublishedSentenceFor(
    const ThermoPackage& thermo, const std::vector<std::size_t>& act,
    const char* nameA, bool mA, scalar tmA, const sVector& yA,
    const char* nameB, bool mB, scalar tmB, const sVector& yB)
{
    if (!mA && !mB) return std::string();
    std::ostringstream m;
    m << "a published liquid is marginal";
    int cnt = 0;
    auto one = [&](const char* nm, scalar tm, const sVector& y)
    {
        scalar sw = 0.0;
        for (std::size_t i : act) if (i < y.size()) sw += y[i];
        m << (cnt++ ? "; and in liquid " : ": in liquid ") << nm
          << " a further liquid at (";
        bool first = true;
        for (std::size_t i : act)
            if (i < y.size())
            {
                if (!first) m << ", ";
                first = false;
                m << thermo.comp(i).name() << " " << std::defaultfloat
                  << std::setprecision(3) << (sw > 0.0 ? y[i] / sw : y[i]);
            }
        m << ") has tm = " << std::scientific
          << std::setprecision(3) << tm;
    };
    if (mA) one(nameA, tmA, yA);
    if (mB) one(nameB, tmB, yB);
    m << "; above the refusal threshold -1.0e-3";
    return m.str();
}

//  C655 slice 1b: the stability tests of the search with the restart's extra
//  trial compositions (FlashOptions::extraLiquidTrials, the certificate's
//  exhibited point).  With none, `base` is returned untouched: the probes of
//  every test are what they were.  With some they are appended after the
//  default probes (StabilityStarts::compositions) and the second-order
//  finish is asked for, so the probe converges to the true minimum.
static solver::StabilityStarts
withExtraTrials(const FlashOptions& opts, solver::StabilityStarts base = {})
{
    if (opts.extraLiquidTrials.empty()) return base;
    for (const auto& c : opts.extraLiquidTrials) base.compositions.push_back(c);
    base.secondOrder = true;
    return base;
}

FlashSolution
IsothermalFlash::solveSearch(const FlashInput&    in,
                             const ThermoPackage& thermo,
                             const FlashOptions&  opts)
{
    FlashSolution sol;
    const std::size_t n = in.z.size();
    if (n != thermo.n())
        throw std::runtime_error("Flash: feed composition length ("
            + std::to_string(n) + ") differs from thermo components ("
            + std::to_string(thermo.n()) + ")");

    // ---- REACTIVE package: delegate WHOLE equilibrium to the ThermoPackage.
    //  The unit implements no chemistry (the ratified contract, section 6b):
    //  a reactive-electrolyte package resolves speciation + phase transfer +
    //  electroneutrality jointly inside equilibrate(); the flash receives the
    //  APPARENT phase split.  Non-convergence throws there (never exit 0).
    if (thermo.hasReactiveEquilibrium())
    {
        const auto r = thermo.equilibrate(in.T, in.P, in.F, in.z,
                                          opts.verbosity);
        sol.converged  = r.converged;
        sol.V_over_F   = r.V_over_F;
        sol.x          = r.xApp;
        sol.y          = r.yApp;
        sol.K.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
            sol.K[i] = (r.xApp[i] > 0.0) ? r.yApp[i] / r.xApp[i] : 0.0;
        sol.iterations = r.iterations;
        sol.residual   = r.resPhaseMax;
        // The chemistry's own observables, KPI-bound: sweeps and outer
        // drivers read these to SEE T act through both van't Hoff legs
        // (dissolution AND -- when declared -- vapour dimerisation).
        sol.extraKpis["pH"]           = r.pH;
        sol.extraKpis["p_eq_sum_atm"] = r.pEqSumAtm;
        for (const auto& [nm, pI] : r.pMolecularAtm)
            sol.extraKpis["p_" + nm + "_atm"] = pI;
        sol.dimerHeat_J_per_molFeed =
            r.vapDimerMolPerMolFeed * r.dimDH_J;
        if (r.dimerOn)
        {
            sol.extraKpis["p_mono_atm"]  = r.pMonoAtm;
            sol.extraKpis["p_dimer_atm"] = r.pDimerAtm;
            sol.extraKpis["dimer_share"] =
                (r.pMonoAtm + r.pDimerAtm > 0.0)
                    ? r.pDimerAtm / (r.pMonoAtm + r.pDimerAtm) : 0.0;
        }
        sol.regime     = r.V_over_F > 0.0
            ? "reactive electrolyte VLE (simultaneous speciation + phase"
              " equilibrium; pH " + std::to_string(r.pH).substr(0, 5) + ")"
            : "single liquid (reactive: subsaturated at T,P; fully speciated)";

        //  ---- The SOLVED speciation, as species FLOWS ----------------------
        //  The kernel works in molality (mol per kg of solvent water) because
        //  that is the reference the activity models use.  A stream carries
        //  FLOWS, so the conversion runs here, once, against the liquid's own
        //  water: n_i = m_i * (F_liq * x_water * MW_water).  This is a
        //  DECOMPOSITION of the liquid, attached to the liquid outlet below,
        //  and it is report-only -- nothing reads it back to build a stream.
        if (const auto* cfg = thermo.reactiveConfig())
        {
            const std::size_t wi = cfg->solventIdx;
            const scalar Fliq = in.F * (1.0 - r.V_over_F);
            scalar kgw  = (wi < r.xApp.size())
                ? Fliq * r.xApp[wi] * thermo.comp(wi).MW() : 0.0;
            //  WET organic (marcilla02, 2026-08-10): the kernel's molalities
            //  are per kg of the AQUEOUS liquid's water ALONE -- water held
            //  by the organic liquid dissolves no ions -- so the conversion
            //  basis excludes it.  On the total-water basis the crystal was
            //  overstated by exactly the organic water's share (0.317 vs
            //  0.264 kmol/h on the first three-phase answer), and the
            //  dissolved salt correspondingly halved, while every closure
            //  still balanced -- a wrong basis conserves mass perfectly.
            if (!r.nOrgApp.empty() && wi < r.nOrgApp.size())
                kgw -= r.nOrgApp[wi] * in.F * thermo.comp(wi).MW();
            //  THE PRECIPITATE IS A PHASE, not an aqueous species.  Each
            //  mineral whose OWNING component the package declares moves into
            //  the stream's solid material -- "dissolved CaCO3 and solid
            //  CaCO3 are the same flowsheet component, so precipitation moves
            //  nothing between components; it moves material between PHASES"
            //  (ReactiveVLE.H).  That sentence was written before there was
            //  anywhere to move it TO; there is now.
            //
            //  The apparent basis is untouched: componentMolarFlows still
            //  carries the whole CaCO3.  What changes is that the crystal
            //  stops being reported as if it were in solution.
            sVector solidFlows(thermo.n(), 0.0);
            bool anyPlaced = false;
            for (const auto& [mineral, molal] : r.trueState.precipitated)
            {
                auto it = cfg->solidOwner.find(mineral);
                if (it == cfg->solidOwner.end() || molal <= 0.0) continue;
                solidFlows[it->second] += molal * kgw / 1000.0;
                anyPlaced = true;
            }
            sol.speciation = speciationBlock(
                thermo, r.trueState, kgw, r.pH,
                [&](const std::string& m)
                { return cfg->solidOwner.count(m) > 0; });
            if (anyPlaced) sol.solidFlows = solidFlows;

            //  The second liquid, on the stream's own basis.  `nOrgApp` is
            //  per mole of FEED (like xApp), so it scales by in.F -- the same
            //  conversion the kgw line above performs for the molalities.
            if (!r.nOrgApp.empty())
            {
                auto org = std::make_shared<sVector>(r.nOrgApp);
                for (auto& v : *org) v *= in.F;
                sol.organicLiquid = org;
            }
        }
        return sol;
    }

    // ----------------------------------------------------------------------
    //  Outer loop on composition.
    //
    //  Direct substitution:
    //      x_{k+1} = g(x_k)        where g(x) = z / (1 + V·(K(x) - 1))
    //  This converges linearly with rate g'(x), which for strongly
    //  non-ideal mixtures is close to 1 (very slow).
    //
    //  Wegstein acceleration (default):
    //      uses a secant approximation of g' to produce a Newton-like
    //      over-relaxation.  Typically cuts the iteration count
    //      from O(20-40) to O(5-10).
    // ----------------------------------------------------------------------
    sVector x = in.z;
    sVector y = in.z;

    //  Identify which two phases the flash equilibrates.
    //
    //  BY TYPE, NEVER BY POSITION (2026-08-07).  This used to default to
    //  `phaseAlpha = 0, phaseBeta = 1` -- the first two phases in DECLARATION
    //  ORDER -- and only the LL and VLLE branches asked what type they had
    //  got.  For the flat reader that was invisibly correct, because it builds
    //  liquid then vapour itself.  The `gammaGamma` reader pushes whatever the
    //  case declares, in the case's order, so
    //
    //      phases ( liquid solid vapour )
    //
    //  gave a VL flash that equilibrated the liquid against the SOLID and
    //  reported it as the vapour.  It converges, it closes, it exits 0.  The
    //  same class of defect as reading a datum on the wrong reference rung:
    //  the arithmetic is fine and the answer is about something else.
    //
    //  Selecting by type is byte-identical for every package whose order was
    //  already (liquid, vapour), which is the whole corpus -- the point is
    //  that it now cannot stop being true without saying so.
    const auto liqAll = thermo.phasesOfType("liquid");
    const auto vapAll = thermo.phasesOfType("vapor");
    const auto solAll = thermo.phasesOfType("solid");

    //  A DECLARED PHASE THAT NO FLASH CONSUMES MUST NOT BE SILENTLY DROPPED.
    //
    //  SERVED SINCE S4b (2026-08-09), for exactly ONE shape: crystallizing
    //  solid(s) beside ONE liquid with NO vapour phase and the default VL
    //  phase set -- the freeze-concentration (SLE) flash, solveSLE above,
    //  presence decided by THE ONE solid-equilibrium mechanism.  Every other
    //  solid-bearing shape still refuses below with its route named:
    //    * solid BESIDE a vapour (a triple-point / sublimation-adjacent
    //      problem: which fluid the crystal equilibrates against is a design
    //      question) -- the NAMED S4c gap, not an oversight;
    //    * solid beside TWO liquids (LL/VLLE phase sets) -- same gap family;
    //    * `mode inert` -- the stub SolidPhase::fEffective itself refuses
    //      (propagate-but-skip is not built);
    //    * a mineral precipitating FROM SOLUTION -- the CHEMISTRY route
    //      (chemistryDict solidPhases + the component's own solidPhases{}
    //      dissolution K), live since flash16/flash19, NOT this Phase.
    //  Contract: docs/architecture/solid-formation-routes.md.
    if (!solAll.empty())
    {
        bool allCryst = true;
        for (auto si : solAll)
        {
            const auto* sp = dynamic_cast<const SolidPhase*>(&thermo.phase(si));
            if (!sp || sp->mode() != SolidPhase::Mode::Crystallizing)
            { allCryst = false; break; }
        }
        if (allCryst && vapAll.empty() && liqAll.size() == 1
            && opts.phaseSet == PhaseSet::VL)
        {
            thermo.refuseGasOnlyWithoutVapour(in.z,     // C458
                "a liquid-solid (SLE) flash");
            sol = solveSLE(in, thermo, opts, liqAll[0], solAll);
            return sol;
        }
        throw std::runtime_error(
            "IsothermalFlash: this package declares a solid phase ('"
            + thermo.phase(solAll[0]).name() + "') in a shape the flash does "
            "not serve.  The LIQUID+SOLID (SLE) branch serves crystallizing "
            "solid(s) beside ONE liquid with NO vapour phase; here the "
            "package has " + std::to_string(liqAll.size()) + " liquid(s), "
            + std::to_string(vapAll.size()) + " vapour phase(s), and "
            "phaseSet " + std::to_string(static_cast<int>(opts.phaseSet))
            + " (0 = VL).\n"
            "  A solid BESIDE a vapour or a second liquid is the NAMED S4c "
            "gap (docs/design/solid-equilibrium-migration.md): which fluid "
            "the crystal equilibrates against is a design question, not a "
            "default.  An `inert` solid is a separate unbuilt stub.\n"
            "  If the solid PRECIPITATES FROM SOLUTION (a mineral -- calcite, "
            "gypsum), it is not a Phase here at all: declare it in "
            "constant/chemistryDict `equilibria { solidPhases ( ... ); }` and "
            "give the owning component its own `solidPhases{}` dissolution "
            "equilibrium.  That route is live and flash19 exercises it.\n"
            "  Contract: docs/architecture/solid-formation-routes.md.");
    }

    //  The VL default, now stated as what it means rather than as 0 and 1.
    //  Where a type is absent the old index survives, so a package with an
    //  unusual phase set behaves exactly as it did before this change.
    std::size_t phaseAlpha = liqAll.empty() ? 0 : liqAll[0];
    std::size_t phaseBeta  = vapAll.empty() ? 1 : vapAll[0];
    if (opts.phaseSet == PhaseSet::LL)
    {
        thermo.refuseGasOnlyWithoutVapour(in.z,         // C458
            "a liquid-liquid flash (phaseSet LL)");
        const auto& liqs = liqAll;
        if (liqs.size() < 2)
            throw std::runtime_error("LL flash needs >= 2 liquid phases in "
                "the thermoPackage (got " + std::to_string(liqs.size()) + ")");
        phaseAlpha = liqs[0];
        phaseBeta  = liqs[1];
        refuseTwoLiquidSurfaces(thermo, phaseAlpha, phaseBeta, in.T, in.z);

        // -----------------------------------------------------------------
        //  LL flash via direct minimisation of the Gibbs energy of
        //  mixing on the simplex of compositions.  Variables in
        //  Nelder-Mead (length n):
        //
        //      v[0]         =  β                         in (0, 1)
        //      v[1..n-1]    =  x_α[0..n-2]               in (0, 1)
        //
        //  x_α[n-1] is set by Σ x_α = 1 (penalty if any x_α < 0).
        //  x_β is set by overall mass balance:
        //      x_β_i = (z_i − (1−β) x_α_i) / β
        //  (penalty if any x_β < 0).
        //
        //  Objective (per mole of feed, divided by RT):
        //      G(β, x_α) = (1−β) Σ x_α_i [ln x_α_i + ln γ_α_i(x_α)]
        //                +   β   Σ x_β_i [ln x_β_i + ln γ_β_i(x_β)]
        //
        //  Direct minimisation cannot fall into the K=1 saddle of g(Y)
        //  that traps Newton-on-fixed-point methods --- the simplex
        //  algorithm probes g values, not roots of its gradient.
        //  Multi-start gives global-search robustness over symmetric
        //  LLE landscapes.
        // -----------------------------------------------------------------

        // Decision-only Michelsen TPD (cheap pre-check).
        //  `model tpdNewton;` runs the test with the second-order finish of
        //  each probe (C550 S1); otherwise the defaults, call for call.
        solver::StabilityStarts tpdStarts;
        tpdStarts.secondOrder = opts.llTpdFirst;
        auto stab = solver::michelsenTPD(thermo.phase(phaseAlpha), in.T, in.P,
                                         in.z, -1.0e-3, 100, 1.0e-6,
                                         withExtraTrials(opts, tpdStarts));

        if (opts.verbosity >= 3)
        {
            std::cout << "\nMichelsen TPD stability test on phase '"
                      << thermo.phase(phaseAlpha).name() << "':\n"
                      << "  tm_min   = " << std::scientific << std::setprecision(4)
                      << stab.tmMin
                      << "       unstable = "
                      << (stab.unstable ? "YES" : stab.marginal
                          ? "MARGINAL (a split is attempted; it decides)" : "no")
                      << "\n\n";
        }
        //  THE MARGINAL BAND (C553 a).  Between the decision threshold and
        //  the arithmetic floor the test has found a distinct trial phase
        //  with tm < 0: near a plait point that is the whole region where the
        //  layers differ by less than about 0.2 in mole fraction.  The split
        //  is then ATTEMPTED by the same chain as for an unstable feed, and
        //  it decides: two liquids only when a verified split below the
        //  feed's Gibbs energy is found; otherwise ONE liquid, announced as
        //  marginal with its tm (never silent, never a refusal: a weak
        //  instability whose split is below the solver's resolution is
        //  one liquid to within that resolution).
        const bool marginalFeed = stab.marginal;
        auto marginalOneLiquid = [&](const std::string& why) -> FlashSolution&
        {
            std::ostringstream m;
            m << "single liquid (MARGINAL: the stability test found a weakly"
                 " favourable second liquid, tm = " << std::scientific
              << std::setprecision(3) << stab.tmMin << ", inside the band ["
              << -1.0e-3 << ", " << -solver::tmMarginalFloor << "), and the"
                 " split attempt did not confirm it: " << why
              << "; the feed is published as one liquid, near a critical"
                 " point of the liquid-liquid region)";
            sol.regime    = m.str();
            sol.V_over_F  = 0.0;
            sol.x         = in.z;
            sol.y.assign(n, 0.0);
            sol.K.assign(n, 1.0);
            sol.converged = true;
            std::cerr << "WARNING: LL flash: " << m.str() << ".\n";
            AdvisoryLog::instance().add("solver", "warning",
                "isothermalFlash LL", m.str());
            return sol;
        };
        if (!stab.unstable && !marginalFeed)
        {
            sol.regime    = "single liquid (no LL split detected by TPD)";
            sol.V_over_F  = 0.0;
            sol.x         = in.z;
            sol.y.assign(n, 0.0);
            sol.K.assign(n, 1.0);
            sol.converged = true;
            return sol;
        }

        //  C729 S2: a mixed-group Henry solute is never a DEFAULT rich end (a
        //  liquid rich in the dissolved gas is outside the dilute convention);
        //  with no group the defaults are 0 and n-1 as before.
        const std::size_t iA =
            (opts.llAlphaRichComp == static_cast<std::size_t>(-1))
            ? firstNotMixedHenry(thermo, 0, n)     : opts.llAlphaRichComp;
        const std::size_t iB =
            (opts.llBetaRichComp == static_cast<std::size_t>(-1))
            ? lastNotMixedHenry(thermo, n - 1)     : opts.llBetaRichComp;

        // ACTIVE components: restrict the Gibbs minimisation to species actually
        // present in the feed (z > 0).  A stream in a large flowsheet carries
        // many components that are ZERO here; searching the full simplex over
        // them makes the LL split unfindable in high dimension.  Inactive
        // species stay 0 in both phases -> mass is conserved EXACTLY.  When all
        // species are active (nA == n) the search is identical to the full one,
        // so every existing LL case is byte-unchanged.
        std::vector<std::size_t> act;
        for (std::size_t i = 0; i < n; ++i)
            if (in.z[i] > 1.0e-10) act.push_back(i);
        const std::size_t nA = act.size();
        auto posInAct = [&](std::size_t full) -> std::size_t
        {
            for (std::size_t a = 0; a < nA; ++a) if (act[a] == full) return a;
            return 0;
        };

        const scalar INFEASIBLE_PENALTY = 1.0e8;
        const scalar EPS_SIMPLEX        = 1.0e-9;

        // Fewer than two present species cannot split -> single liquid.
        if (nA < 2)
        {
            sol.regime    = "single liquid (one component present)";
            sol.V_over_F  = 0.0;
            sol.x         = in.z;
            sol.y.assign(n, 0.0);
            sol.K.assign(n, 1.0);
            sol.converged = true;
            return sol;
        }

        // Pack (β, x_α[0..n-2]) -> (β, x_α[0..n-1], x_β[0..n-1])  or  fail.
        auto unpack = [&](const sVector& v,
                          scalar& beta, sVector& xA, sVector& xB) -> bool
        {
            beta = v[0];
            if (beta < EPS_SIMPLEX || beta > 1.0 - EPS_SIMPLEX) return false;

            xA.assign(n, 0.0);
            scalar sumA = 0.0;
            for (std::size_t a = 0; a < nA - 1; ++a)
            {
                xA[act[a]] = v[1 + a];
                if (xA[act[a]] < EPS_SIMPLEX) return false;
                sumA += xA[act[a]];
            }
            xA[act[nA - 1]] = 1.0 - sumA;
            if (xA[act[nA - 1]] < EPS_SIMPLEX) return false;

            xB.assign(n, 0.0);
            for (std::size_t a = 0; a < nA; ++a)
            {
                const std::size_t i = act[a];
                xB[i] = (in.z[i] - (1.0 - beta) * xA[i]) / beta;
                if (xB[i] < EPS_SIMPLEX) return false;
            }
            return true;
        };

        auto gibbsObjective = [&](const sVector& v) -> scalar
        {
            scalar beta;
            sVector xA, xB;
            if (!unpack(v, beta, xA, xB)) return INFEASIBLE_PENALTY;

            const auto gA = thermo.phase(phaseAlpha).activityCoefficients(in.T, xA);
            const auto gB = thermo.phase(phaseBeta ).activityCoefficients(in.T, xB);

            scalar G = 0.0;
            for (std::size_t a = 0; a < nA; ++a)
            {
                const std::size_t i = act[a];
                const scalar lnAi = std::log(xA[i])
                                  + std::log(std::max<scalar>(gA[i], 1.0e-30));
                const scalar lnBi = std::log(xB[i])
                                  + std::log(std::max<scalar>(gB[i], 1.0e-30));
                G += (1.0 - beta) * xA[i] * lnAi
                   +        beta  * xB[i] * lnBi;
            }
            return G;
        };

        // Reference: Gibbs of staying in a single phase at the feed.  The
        // TPD has PROVED a state below it exists; a minimisation that finds
        // nothing below it has failed (see the refusal after the starts).
        scalar gFeed = INFEASIBLE_PENALTY;
        {
            auto gZ = thermo.phase(phaseAlpha).activityCoefficients(in.T, in.z);
            gFeed = 0.0;
            for (std::size_t a = 0; a < nA; ++a)
            {
                const std::size_t i = act[a];
                gFeed += in.z[i] * (std::log(std::max<scalar>(in.z[i], 1.0e-30))
                                  + std::log(std::max<scalar>(gZ[i], 1.0e-30)));
            }
        }

        auto marginalPublishedSentence = [&](const char* nameA, bool mA,
            scalar tmA, const sVector& yA, const char* nameB, bool mB,
            scalar tmB, const sVector& yB) -> std::string
        {
            return marginalPublishedSentenceFor(thermo, act, nameA, mA, tmA, yA,
                                                nameB, mB, tmB, yB);
        };
        auto announceMarginalPublished = [&](const std::string& sentence)
        {
            if (sentence.empty()) return;
            AdvisoryLog::instance().add("solver", "warning",
                "isothermalFlash LL", sentence);
        };

        // A WARM START (FlashOptions::llWarmK), accepted only when both
        // liquids it reaches pass the stability test -- then it IS the stable
        // two-liquid answer and the minimisation would add nothing.
        if (opts.llWarmK.size() == n)
        {
            auto warm = llSplit::splitFromK(thermo.phase(phaseAlpha),
                                            thermo.phase(phaseBeta), in.T, in.z,
                                            act, opts.llWarmK, gFeed,
                                            opts.llTpdFirst);
            solver::StabilityResult wsA, wsB;
            if (warm.accepted)
            {
                wsA = solver::michelsenTPD(thermo.phase(phaseAlpha), in.T, in.P, warm.xA,
                    -1.0e-3, 100, 1.0e-6, withExtraTrials(opts));
                wsB = solver::michelsenTPD(thermo.phase(phaseAlpha), in.T, in.P, warm.xB,
                    -1.0e-3, 100, 1.0e-6, withExtraTrials(opts));
            }
            if (warm.accepted && !wsA.unstable && !wsB.unstable)
            {
                llSplit::labelByHints(iA, iB, warm.beta, warm.xA, warm.xB);
                const std::string wMarg = marginalPublishedSentence(
                    "alpha", wsA.marginal, wsA.tmMin, wsA.trialY,
                    "beta", wsB.marginal, wsB.tmMin, wsB.trialY);
                sol.regime       = wMarg.empty()
                    ? "two-phase liquid (LL from the previous answer, both liquids stable)"
                    : "two-phase liquid (LL from the previous answer, accepted to"
                      " tm > -1.0e-3; " + wMarg + ")";
                announceMarginalPublished(wMarg);
                sol.liquidLiquid = true;
                sol.V_over_F     = warm.beta;
                sol.x            = warm.xA;
                sol.y            = warm.xB;
                sol.K            = thermo.Kvec_phases(phaseAlpha, phaseBeta,
                                                      in.T, in.P, warm.xA, warm.xB);
                sol.iterations   = warm.iterations;
                sol.residual     = warm.residual;
                sol.converged    = true;
                return sol;
            }
        }

        // Multi-start.  THE STARTS DO NOT DEPEND ON WHICH HINT IS WHICH
        // (DEV.md 4c C123, finding 3).  Three of the four used to be biased
        // toward `alphaRich` alone, so the same feed split with one hint
        // order and returned ONE liquid with the other.  The starts are now
        // built from the PAIR of hinted components in INDEX order (the same
        // four as before when alphaRich precedes betaRich), plus two seeded
        // by the stability test's own incipient phase -- Michelsen's
        // practice: the TPD minimum IS the second liquid's first estimate.
        // The hints decide only which of the two liquids is called alpha,
        // on the answer (llSplit::labelByHints, below).
        std::vector<sVector> starts;
        auto pushStart = [&](scalar betaG, std::size_t richPos) {
            sVector s(nA, 0.0);
            s[0] = betaG;
            for (std::size_t a = 0; a < nA - 1; ++a)
                s[1 + a] = (a == richPos) ? 0.92 : 0.04;
            // If x_α[last] would come out negative or >1, renormalise.
            scalar sumA = 0.0;
            for (std::size_t a = 0; a < nA - 1; ++a) sumA += s[1 + a];
            if (sumA >= 1.0)
            {
                const scalar scale = 0.95 / sumA;
                for (std::size_t a = 0; a < nA - 1; ++a) s[1 + a] *= scale;
            }
            starts.push_back(s);
        };
        const std::size_t iLo = std::min(iA, iB), iHi = std::max(iA, iB);
        pushStart(0.50, posInAct(iLo));
        pushStart(0.50, posInAct(iHi));
        pushStart(0.25, posInAct(iLo));
        pushStart(0.75, posInAct(iLo));

        //  The incipient phase w as liquid beta, the other from the mass
        //  balance -- at a beta small enough that the start already lies
        //  below the feed's Gibbs energy (tm < 0 guarantees it for beta -> 0)
        //  and at half the largest admissible beta.
        {
            sVector w(n, 0.0);
            scalar sw = 0.0;
            for (std::size_t i : act)
                if (i < stab.trialY.size()) { w[i] = std::max<scalar>(stab.trialY[i], 1.0e-9); sw += w[i]; }
            if (sw > 0.0)
            {
                for (std::size_t i : act) w[i] /= sw;
                scalar betaMax = 1.0;
                for (std::size_t i : act)
                    if (w[i] > in.z[i]) betaMax = std::min(betaMax, in.z[i] / w[i]);
                for (scalar frac : { 0.5, 0.02 })
                {
                    const scalar b = frac * betaMax;
                    if (!(b > 1.0e-6 && b < 1.0 - 1.0e-6)) continue;
                    sVector other(n, 0.0);
                    bool ok = true;
                    for (std::size_t i : act)
                    {
                        other[i] = (in.z[i] - b * w[i]) / (1.0 - b);
                        if (!(other[i] > 1.0e-6)) ok = false;
                    }
                    if (!ok) continue;
                    sVector sB(nA, 0.0);
                    sB[0] = b;           // w is liquid beta
                    for (std::size_t a = 0; a < nA - 1; ++a)
                        sB[1 + a] = other[act[a]];
                    starts.push_back(sB);
                }
            }
        }

        // Bounds
        sVector lo(nA, 1.0e-4), hi(nA, 1.0 - 1.0e-4);

        solver::NMOptions nmo;
        nmo.maxIter           = 400;
        nmo.tolX              = 1.0e-5;
        nmo.tolF              = 1.0e-7;
        nmo.simplexInitFactor = 0.10;

        scalar bestG     = std::numeric_limits<scalar>::infinity();
        llSplit::Polished viaTpd;
        sVector bestV;
        int     totalEvals  = 0;
        int     bestStart   = -1;
        bool    bestConv    = false;

        //  C550 S3a, `model tpdNewton;`: the stability-driven route FIRST.
        //  The second-order tangent-plane test has named the incipient phase;
        //  Rachford-Rice, successive substitution and the equal-activity
        //  Newton (analytic Jacobian where the model has one) turn it into
        //  a split, and the verification below judges it like any other.
        //  The Nelder-Mead minimisation runs only if this route gives no
        //  split below the feed, and that is announced.
        llSplit::Polished viaFirst;
        bool tpdFirstOk = false;
        if (opts.llTpdFirst)
        {
            if (opts.verbosity >= 3)
                std::cout << solver::secondOrderWorkLine(stab) << "\n";
            sVector w(n, 0.0);
            for (std::size_t i : act)
                if (i < stab.trialY.size()) w[i] = stab.trialY[i];
            viaFirst = llSplit::splitFromIncipientPhase(
                thermo.phase(phaseAlpha), thermo.phase(phaseBeta), in.T, in.z,
                act, w, gFeed, true);
            tpdFirstOk = viaFirst.accepted;
            if (!tpdFirstOk && opts.verbosity >= 1)
                std::cerr << "NOTE: LL flash (model tpdNewton): the route from"
                             " the incipient phase gave no split ("
                          << viaFirst.reason << "); falling back to the Gibbs"
                             " minimisation (Nelder-Mead).\n";
        }
        if (tpdFirstOk)
        {
            viaTpd = viaFirst;
            bestG  = llSplit::gibbsOfSplit(thermo.phase(phaseAlpha),
                thermo.phase(phaseBeta), in.T, act, viaFirst.beta,
                viaFirst.xA, viaFirst.xB);
            bestConv = true;
        }
        for (std::size_t k = 0; k < starts.size() && !tpdFirstOk; ++k)
        {
            auto res = solver::nelderMead(gibbsObjective, starts[k], lo, hi, nmo);
            totalEvals += res.evaluations;
            if (res.f < bestG)
            {
                bestG     = res.f;
                bestV     = res.x;
                bestStart = static_cast<int>(k);
                bestConv  = res.converged;
            }
        }

        const int llSearchEvals = totalEvals;       // C550 S0: search count
        int llRestartEvals = 0, llRestartRuns = 0;  // C550 S0: restart count
        if (opts.verbosity >= 3 && !tpdFirstOk)
        {
            std::cout << "LL flash via Gibbs minimisation (Nelder-Mead, "
                      << starts.size() << " multi-starts):\n"
                      << "  evaluations  : " << totalEvals  << "\n"
                      << "  best start   : #" << bestStart  << "\n"
                      << "  G(LL split)  : " << std::scientific
                      << std::setprecision(6) << bestG  << "\n"
                      << "  G(feed only) : " << gFeed << "\n"
                      << "  ΔG = G_LL − G_z: " << (bestG - gFeed) << "\n\n";
        }

        // THE TPD SAID UNSTABLE, so a two-liquid state below the feed's
        // Gibbs energy EXISTS (tm < 0 is a proof, not a hint).  A minimiser
        // that finds none has FAILED to find it -- it has not found that the
        // feed is stable.  Its box keeps every liquid-alpha mole fraction
        // above 1e-4, so a feed with a component below that may have no
        // admissible split near its answer; Michelsen's own route from the
        // incipient phase has no box (llSplit::splitFromIncipientPhase).
        // If that fails too, the answer is NOT converged.  This used to
        // return "single liquid" with converged = true, which every caller
        // published as the answer (DEV.md 4c C123, finding 3).
        if (!(bestG < gFeed - 1.0e-10))
        {
            sVector w(n, 0.0);
            for (std::size_t i : act)
                if (i < stab.trialY.size()) w[i] = stab.trialY[i];
            viaTpd = llSplit::splitFromIncipientPhase(
                thermo.phase(phaseAlpha), thermo.phase(phaseBeta), in.T, in.z,
                act, w, gFeed, opts.llTpdFirst);
            if (opts.verbosity >= 3)
                std::cout << "  the minimisation found nothing below the feed;"
                             " Michelsen's route from the incipient phase: "
                          << (viaTpd.accepted ? std::string("split found")
                                              : "no split -- " + viaTpd.reason)
                          << "\n";
        }
        if (!(bestG < gFeed - 1.0e-10) && !viaTpd.accepted)
        {
            if (marginalFeed)
                return marginalOneLiquid("the Gibbs minimisation found no"
                    " two-liquid state below the feed and the route from the"
                    " incipient phase ended with: "
                    + (viaTpd.reason.empty() ? std::string("no reason given")
                                             : viaTpd.reason));
            std::ostringstream m;
            m << "LL flash: the stability test found this feed UNSTABLE as one"
                 " liquid (tm = " << std::scientific << std::setprecision(3)
              << stab.tmMin << ") and the Gibbs minimisation found no two-liquid"
                 " state below it (its best split is " << (bestG - gFeed)
              << " in G/RT from the feed, " << totalEvals
              << " evaluations); the route from the incipient phase ended"
                 " with: " << (viaTpd.reason.empty() ? std::string("no reason given")
                                                     : viaTpd.reason)
              << " (equal-activity residual max |ln a_alpha - ln a_beta| "
              << viaTpd.residual << " after " << viaTpd.iterations
              << " Newton iterations) -- the split was NOT found, so no"
                 " answer is published as one";
            sol.regime     = m.str();
            //  The refusal carries the numbers of the solve that failed, so
            //  a caller that prints `residual ... after ... iterations` does
            //  not print an unfilled default (C553 b).
            sol.residual   = viaTpd.residual;
            sol.iterations = totalEvals + viaTpd.iterations;
            sol.V_over_F  = 0.0;
            sol.x         = in.z;
            sol.y.assign(n, 0.0);
            sol.K.assign(n, 1.0);
            sol.converged = false;
            if (opts.verbosity >= 1) std::cerr << "WARNING: " << m.str() << ".\n";
            return sol;
        }

        scalar betaFinal; sVector xA, xB;
        if (!viaTpd.accepted) unpack(bestV, betaFinal, xA, xB);

        // GIBBS DECIDED, THE NEWTON SOLVES: equal activities from the
        // minimisation's basin to 1e-12 (llSplit::polishEqualActivity).
        const auto pol = viaTpd.accepted ? viaTpd
            : llSplit::polishEqualActivity(
                thermo.phase(phaseAlpha), thermo.phase(phaseBeta), in.T, in.z,
                act, betaFinal, xA, xB, bestG, 1.0e-12, 60, opts.llTpdFirst);
        if (pol.accepted)
        {
            betaFinal = pol.beta; xA = pol.xA; xB = pol.xB;
        }
        if (opts.verbosity >= 3)
            std::cout << "  equal-activity Newton: "
                      << (pol.accepted ? "converged" : "NOT accepted -- " + pol.reason
                                         + "; the minimisation's answer stands")
                      << " (max |ln a_alpha - ln a_beta| " << std::scientific
                      << std::setprecision(3) << pol.residual0
                      << " where the minimisation stopped, " << pol.residual
                      << " after " << pol.iterations << " Newton iterations)\n"
                      << std::defaultfloat;

        // The hints NAME the two liquids; they never choose them.
        llSplit::labelByHints(iA, iB, betaFinal, xA, xB);

        // ---- VERIFY THE ANSWER, RESTART IF IT FAILS (C538 slice C) -------
        //  A Gibbs minimiser with a handful of starts can stop in a LOCAL
        //  minimum of the split (ethanol/water/benzene at 298 K, feed
        //  .55/.05/.40: a split whose layers still differ in activity by
        //  ln a = 0.4, published at exit 0 with only a warning).  The answer
        //  is therefore verified, never trusted: (1) equal activities,
        //  max_i |ln(x_i gamma_i)^alpha - ln(x_i gamma_i)^beta| <= LL_RES_TOL;
        //  (2) Michelsen's tangent-plane test of each published liquid is
        //  stable (solver::michelsenTPD, the one home of that test).  A
        //  failure restarts from the negative-TPD trial compositions (the
        //  incipient phase of the unstable liquid is the seed of the new
        //  phase), polishes by the equal-activity Newton, and keeps the
        //  verified state of lowest Gibbs energy.  The restart is ANNOUNCED
        //  on stderr; when nothing verifies the run is REFUSED (not
        //  converged), never published as an equilibrium.
        const scalar LL_RES_TOL = 1.0e-6;
        struct LLCheck
        {
            scalar res = 0.0;
            scalar tmA = 0.0, tmB = 0.0;
            bool   uA = false, uB = false;
            bool   mA = false, mB = false;      // marginal band (accepted)
            sVector yA, yB;                      // the further liquids' trials
        };
        auto llOk = [&](const LLCheck& c)
        { return c.res <= LL_RES_TOL && !c.uA && !c.uB; };
        sVector tpdTrialA, tpdTrialB;
        auto verifyLL = [&](const sVector& xa, const sVector& xb,
                            sVector* trialA, sVector* trialB) -> LLCheck
        {
            LLCheck c;
            const auto gA = thermo.phase(phaseAlpha).activityCoefficients(in.T, xa);
            const auto gB = thermo.phase(phaseBeta ).activityCoefficients(in.T, xb);
            for (std::size_t i : act)
            {
                const scalar d = (std::log(std::max<scalar>(xa[i], 1.0e-300))
                                  + std::log(std::max<scalar>(gA[i], 1.0e-300)))
                               - (std::log(std::max<scalar>(xb[i], 1.0e-300))
                                  + std::log(std::max<scalar>(gB[i], 1.0e-300)));
                c.res = std::max(c.res, std::abs(d));
            }
            const auto sa = solver::michelsenTPD(thermo.phase(phaseAlpha), in.T, in.P, xa,
                -1.0e-3, 100, 1.0e-6, withExtraTrials(opts));
            const auto sb = solver::michelsenTPD(thermo.phase(phaseAlpha), in.T, in.P, xb,
                -1.0e-3, 100, 1.0e-6, withExtraTrials(opts));
            c.tmA = sa.tmMin; c.uA = sa.unstable;
            c.tmB = sb.tmMin; c.uB = sb.unstable;
            c.mA = sa.marginal && !sa.unstable;
            c.mB = sb.marginal && !sb.unstable;
            c.yA = sa.trialY; c.yB = sb.trialY;
            if (trialA) *trialA = sa.trialY;
            if (trialB) *trialB = sb.trialY;
            return c;
        };
        LLCheck chk = verifyLL(xA, xB, &tpdTrialA, &tpdTrialB);
        if (opts.llTpdFirst && tpdFirstOk && opts.verbosity >= 3)
        {
            //  THE ROUND TABLE the student reads: what each step of the
            //  stability-driven route did, in order.
            std::cout << std::scientific << std::setprecision(3)
                << "[flash] LL model tpdNewton: stability-driven route, no Nelder-Mead\n"
                << "  1 tangent-plane test (second order): tm_min " << stab.tmMin
                << " (" << stab.tmMinFirstOrder << " by substitution alone), "
                << stab.minima.size() << " minima, "
                << stab.newtonIterations << " Newton iterations, "
                << stab.derivativeEvaluations << " derivative evaluations ("
                << (stab.analyticDerivatives ? "analytic" : "finite-difference")
                << ")\n"
                << "  2 incipient phase -> Rachford-Rice -> successive"
                   " substitution -> equal-activity Newton: "
                << viaFirst.iterations << " Newton iterations, "
                << viaFirst.jacobian << " Jacobian, max |ln a_alpha - ln a_beta| "
                << viaFirst.residual << ", beta " << viaFirst.beta << "\n"
                << "  3 verification: equal-activity residual " << chk.res
                << ", tm alpha " << chk.tmA << ", tm beta " << chk.tmB << " -> "
                << (llOk(chk) ? "verified" : "NOT verified (restart follows)")
                << "\n" << std::defaultfloat;
            //  G/RT of the pair this route found and of the feed as one
            //  liquid, in the SAME two lines the Nelder-Mead route prints
            //  above (one format for the glass box; the how-many-phases
            //  EduTool quotes them).  bestG is the Gibbs energy of the
            //  route's own split (llSplit::gibbsOfSplit), not a minimiser's.
            std::cout << "  G(LL split)  : " << std::scientific
                      << std::setprecision(6) << bestG  << "\n"
                      << "  G(feed only) : " << gFeed << "\n"
                      << "  ΔG = G_LL − G_z: " << (bestG - gFeed) << "\n"
                      << std::defaultfloat;
        }
        bool restarted = false;
        if (!llOk(chk))
        {
            restarted = true;
            std::ostringstream hdr;
            hdr << std::scientific << std::setprecision(3)
                << (tpdFirstOk ? "LL flash: the stability-driven split did not verify"
                               : "LL flash: the Gibbs minimisation's split did not verify")
                << " (equal-activity residual " << chk.res << ", TPD tm "
                << chk.tmA << " / " << chk.tmB << "); restarting from the"
                   " negative-TPD trial compositions";
            std::cerr << "NOTE: " << hdr.str() << ".\n";

            scalar bestGr = std::numeric_limits<scalar>::infinity();
            sVector bxA, bxB; scalar bbeta = 0.0; LLCheck bchk;
            bool haveBest = false;
            //  the best stationary split that failed ONLY the tangent-plane
            //  test: a third liquid is favoured, the refusal says so
            bool haveStat = false; LLCheck statChk; sVector statTrial;
            scalar statG = 0.0;
            auto consider = [&](scalar b0, const sVector& a0, const sVector& b0v)
            {
                const auto pr = llSplit::polishEqualActivity(
                    thermo.phase(phaseAlpha), thermo.phase(phaseBeta), in.T,
                    in.z, act, b0, a0, b0v,
                    std::numeric_limits<scalar>::infinity(),
                    1.0e-12, 60, opts.llTpdFirst);
                if (!pr.accepted) return;
                const LLCheck c = verifyLL(pr.xA, pr.xB, nullptr, nullptr);
                if (!llOk(c))
                {
                    const scalar gs = llSplit::gibbsOfSplit(thermo.phase(phaseAlpha),
                        thermo.phase(phaseBeta), in.T, act, pr.beta, pr.xA, pr.xB);
                    if (c.res <= LL_RES_TOL && (!haveStat || gs < statG))
                    {
                        haveStat = true; statChk = c; statG = gs;
                        verifyLL(pr.xA, pr.xB, &statTrial, nullptr);
                    }
                    return;
                }
                const scalar g = llSplit::gibbsOfSplit(thermo.phase(phaseAlpha),
                    thermo.phase(phaseBeta), in.T, act, pr.beta, pr.xA, pr.xB);
                if (g < bestGr)
                {
                    bestGr = g; bxA = pr.xA; bxB = pr.xB; bbeta = pr.beta;
                    bchk = c; haveBest = true;
                }
            };
            std::vector<sVector> trials;
            if (chk.uA) trials.push_back(tpdTrialA);
            if (chk.uB) trials.push_back(tpdTrialB);
            trials.push_back(stab.trialY);
            std::vector<sVector> seeds;      // packed (beta, xA[act 0..nA-2])
            for (const auto& wt : trials)
            {
                sVector w(n, 0.0); scalar sw = 0.0;
                for (std::size_t i : act)
                    if (i < wt.size()) { w[i] = std::max<scalar>(wt[i], 1.0e-9); sw += w[i]; }
                if (!(sw > 0.0)) continue;
                for (std::size_t i : act) w[i] /= sw;
                const auto viaW = llSplit::splitFromIncipientPhase(
                    thermo.phase(phaseAlpha), thermo.phase(phaseBeta), in.T,
                    in.z, act, w, gFeed, opts.llTpdFirst);
                if (viaW.accepted) consider(viaW.beta, viaW.xA, viaW.xB);
                scalar betaMax = 1.0;
                for (std::size_t i : act)
                    if (w[i] > in.z[i]) betaMax = std::min(betaMax, in.z[i] / w[i]);
                for (scalar frac : { 0.9, 0.5, 0.2, 0.02 })
                {
                    const scalar b = frac * betaMax;
                    if (!(b > 1.0e-6 && b < 1.0 - 1.0e-6)) continue;
                    sVector other(n, 0.0); bool ok = true;
                    for (std::size_t i : act)
                    {
                        other[i] = (in.z[i] - b * w[i]) / (1.0 - b);
                        if (!(other[i] > 1.0e-6)) ok = false;
                    }
                    if (!ok) continue;
                    //  w as liquid beta (packed state carries x_alpha)
                    sVector sB(nA, 0.0);
                    sB[0] = b;
                    for (std::size_t a = 0; a < nA - 1; ++a) sB[1 + a] = other[act[a]];
                    seeds.push_back(sB);
                    //  w as liquid alpha, the rest as beta
                    sVector sA(nA, 0.0);
                    sA[0] = 1.0 - b;
                    for (std::size_t a = 0; a < nA - 1; ++a) sA[1 + a] = w[act[a]];
                    seeds.push_back(sA);
                }
            }
            //  C550 S3a2, `model tpdNewton;`: the restart of the route from
            //  the verification's own negative-TPD trial (above) is the one
            //  second try; the Nelder-Mead seeds run only if it verified
            //  nothing, and that is announced.
            //  First the two outer trial compositions TOGETHER: the feed
            //  projected between them gives the fraction, and both liquids
            //  lie outside the unstable middle of the tangent-plane test (a
            //  split from ONE incipient phase keeps the feed's own phase as
            //  its other liquid, which can sit between the two minima).
            if (opts.llTpdFirst && !haveBest)
            {
                std::vector<sVector> tn;     // the trials, normalised on act
                for (const auto& wt : trials)
                {
                    sVector w(n, 0.0); scalar sw = 0.0;
                    for (std::size_t i : act)
                        if (i < wt.size()) { w[i] = std::max<scalar>(wt[i], 1.0e-9); sw += w[i]; }
                    if (!(sw > 0.0)) continue;
                    for (std::size_t i : act) w[i] /= sw;
                    bool dup = false;
                    for (const auto& o : tn)
                    {
                        scalar d = 0.0;
                        for (std::size_t i : act) d = std::max(d, std::abs(o[i] - w[i]));
                        if (d < 0.05) dup = true;
                    }
                    if (!dup) tn.push_back(w);
                }
                for (std::size_t a = 0; a < tn.size(); ++a)
                    for (std::size_t c = a + 1; c < tn.size(); ++c)
                    {
                        scalar num = 0.0, den = 0.0;
                        for (std::size_t i : act)
                        {
                            num += (in.z[i] - tn[a][i]) * (tn[c][i] - tn[a][i]);
                            den += (tn[c][i] - tn[a][i]) * (tn[c][i] - tn[a][i]);
                        }
                        const scalar bt = den > 0.0 ? num / den : -1.0;
                        if (!(bt > 1.0e-6 && bt < 1.0 - 1.0e-6)) continue;
                        consider(bt, tn[a], tn[c]);
                    }
            }
            //  The seeds the Nelder-Mead restart would start from (each
            //  negative-TPD trial as either liquid, the other liquid by the
            //  mass balance) go to the equal-activity Newton DIRECTLY first.
            //  A split built from the ONE incipient phase keeps the feed's
            //  own phase as its other liquid, and that liquid can sit between
            //  the two minima of the tangent-plane test (unstable); the
            //  trial taken as either liquid of a two-liquid seed is what
            //  puts both liquids outside.
            if (opts.llTpdFirst && !haveBest)
                for (const auto& sd : seeds)
                {
                    scalar b2; sVector a2, b2v;
                    if (unpack(sd, b2, a2, b2v)) consider(b2, a2, b2v);
                }
            const bool routeRestartHeld = opts.llTpdFirst && haveBest;
            if (opts.llTpdFirst && opts.verbosity >= 1)
                std::cerr << "NOTE: LL flash (model tpdNewton): restarted the"
                             " stability-driven route from the negative-TPD"
                             " trial; "
                          << (routeRestartHeld
                              ? "it verified a split, no Nelder-Mead restart."
                              : "it verified nothing, the Nelder-Mead restart"
                                " follows.") << "\n";
            for (const auto& sd : seeds)
            {
                if (routeRestartHeld) break;
                const auto res = solver::nelderMead(gibbsObjective, sd, lo, hi, nmo);
                llRestartEvals += res.evaluations; ++llRestartRuns;
                scalar b2; sVector a2, b2v;
                if (!unpack(res.x, b2, a2, b2v)) continue;
                consider(b2, a2, b2v);
            }
            if (haveBest)
            {
                betaFinal = bbeta; xA = bxA; xB = bxB; chk = bchk;
                //  The hints name the restart's liquids too: a restart seeds
                //  each trial as either liquid, so the verified split can
                //  arrive under the other pair of names (C553 b).
                if (llSplit::labelByHints(iA, iB, betaFinal, xA, xB))
                {
                    std::swap(chk.tmA, chk.tmB);
                    std::swap(chk.mA, chk.mB);
                    std::swap(chk.yA, chk.yB);
                }
                std::ostringstream ok;
                const std::string rMarg = marginalPublishedSentence(
                    "alpha", chk.mA, chk.tmA, chk.yA,
                    "beta", chk.mB, chk.tmB, chk.yB);
                ok << std::scientific << std::setprecision(3)
                   << "LL flash: restart "
                   << (rMarg.empty() ? "verified" : "accepted")
                   << " a split (equal-activity"
                      " residual " << chk.res << ", TPD tm " << chk.tmA << " / "
                   << chk.tmB << ", G/RT " << bestGr << ")";
                if (!rMarg.empty()) ok << "; " << rMarg;
                std::cerr << "NOTE: " << ok.str() << ".\n";
            }
            else if (marginalFeed)
            {
                return marginalOneLiquid("the split found failed its"
                    " verification and the restart found no verified split");
            }
            else
            {
                std::ostringstream m;
                m << std::scientific << std::setprecision(3)
                  << "LL flash did not reach equilibrium: residual " << chk.res
                  << ", TPD " << std::min(chk.tmA, chk.tmB);
                if (haveStat)
                {
                    m << " (a two-liquid split with equal activities exists"
                         " (residual " << statChk.res << ") but its liquids are"
                         " TPD-unstable, tm " << std::min(statChk.tmA, statChk.tmB)
                      << ", toward";
                    for (std::size_t i : act)
                        if (i < statTrial.size())
                        {
                            scalar sw = 0.0;
                            for (scalar t : statTrial) sw += t;
                            m << " " << thermo.comp(i).name() << " "
                              << std::defaultfloat << std::setprecision(3)
                              << statTrial[i] / sw;
                        }
                    m << ": a third liquid is favoured and phaseSet LL cannot"
                         " represent three liquids)";
                }
                else
                    m << " (the Gibbs minimisation's split failed verification"
                         " and the restart from the negative-TPD trial found"
                         " no verified split)";
                m << "; no answer is published as an equilibrium";
                sol.regime     = m.str();
                sol.residual   = chk.res;
                sol.iterations = totalEvals;
                sol.V_over_F  = 0.0;
                sol.x         = in.z;
                sol.y.assign(n, 0.0);
                sol.K.assign(n, 1.0);
                sol.converged = false;
                if (opts.verbosity >= 1) std::cerr << "WARNING: " << m.str() << ".\n";
                return sol;
            }
        }

        //  C550 S0: the work of this solve, split.  Verbosity >= 4 ONLY (the
        //  default is 3, so default logs are unchanged).
        if (opts.verbosity >= 4)
            std::cout << "[flash] LL work: search " << llSearchEvals
                      << " evaluations (" << starts.size() << " starts), restart "
                      << llRestartEvals << " evaluations (" << llRestartRuns
                      << " runs), Newton polish " << pol.iterations
                      << " iterations, route from incipient phase "
                      << (viaTpd.accepted ? "used" : "not used") << "\n";
        const std::string pubMarg = marginalPublishedSentence(
            "alpha", chk.mA, chk.tmA, chk.yA,
            "beta", chk.mB, chk.tmB, chk.yB);
        sol.regime     = restarted
            ? (pubMarg.empty()
               ? "two-phase liquid (LL, restarted from the negative-TPD trial and verified)"
               : "two-phase liquid (LL, restarted from the negative-TPD trial and accepted to tm > -1.0e-3)")
            : viaTpd.accepted
            ? "two-phase liquid (LL via the stability test's incipient phase)"
            : "two-phase liquid (LL via Gibbs minimisation)";
        if (!pubMarg.empty())
        {
            sol.regime += "; " + pubMarg;
            announceMarginalPublished(pubMarg);
        }
        if (marginalFeed)
        {
            std::ostringstream m;
            m << std::scientific << std::setprecision(3)
              << "; feed tm = " << stab.tmMin << " is in the marginal band,"
                 " the split was confirmed by solving it";
            sol.regime += m.str();
        }
        sol.liquidLiquid = true;
        sol.V_over_F   = betaFinal;
        sol.x          = xA;
        sol.y          = xB;
        sol.K          = thermo.Kvec_phases(phaseAlpha, phaseBeta,
                                            in.T, in.P, xA, xB);
        sol.iterations = totalEvals;
        sol.residual   = pol.accepted ? pol.residual : bestG;
        sol.converged  = pol.accepted || bestConv || restarted;
        if (!sol.converged)
            sol.regime = "two-phase liquid (LL), NOT converged: the Gibbs"
                         " minimisation stopped at its iteration cap and the"
                         " equal-activity Newton was not accepted (" + pol.reason + ")";
        return sol;
    }

    // ============================================================
    //                  VLLE (vapour + 2 liquids)
    // ============================================================
    if (opts.phaseSet == PhaseSet::VLLE)
    {
        const auto& vaps = vapAll;
        const auto& liqs = liqAll;
        if (vaps.empty())
            throw std::runtime_error("VLLE flash needs >= 1 vapor phase "
                "in the thermoPackage (got 0)");
        if (liqs.size() < 2)
            throw std::runtime_error("VLLE flash needs >= 2 liquid phases "
                "in the thermoPackage (got " + std::to_string(liqs.size()) + ")");
        const std::size_t pAlpha = liqs[0];
        const std::size_t pBeta  = liqs[1];
        refuseTwoLiquidSurfaces(thermo, pAlpha, pBeta, in.T, in.z);

        // -----------------------------------------------------------------
        //  VLLE via direct Gibbs minimisation on the composition simplex of
        //  the PRESENT components.  Free variables (nA = present count):
        //
        //      v[0]                 =  β_V       in (0, 1)
        //      v[1]                 =  β_α       in (0, 1-β_V)
        //      v[2..nA]             =  y[act 0..nA-2]      (nA-1 entries)
        //      v[nA+1..2nA-1]       =  x_α[act 0..nA-2]    (nA-1 entries)
        //
        //  Derived:
        //      β_β  = 1 - β_V - β_α            (penalty if ≤ 0)
        //      y[last], x_α[last] from Σ x = 1 (penalty if ≤ 0)
        //      x_β  from overall mass balance per component
        //
        //  Objective (per mole feed, ÷ RT, reference = pure liquid):
        //
        //      G = β_V Σ y_i [ln y_i + ln(P φ_i(y) / Psat_i(T))]
        //        + β_α Σ x_α_i [ln x_α_i + ln γ_α_i(x_α)]
        //        + β_β Σ x_β_i [ln x_β_i + ln γ_β_i(x_β)]
        //
        //  Same logic as the 2-phase LL branch, with one extra phase
        //  contribution.  The ln(P φ/Psat_i) term is the vapour's chemical
        //  potential against the pure-liquid reference in the package's own
        //  gamma-phi convention (K = γ Psat/(φ P), the convention Kvec uses).
        //
        //  TWO DEFECTS THIS BLOCK USED TO CARRY (2026-10-26, DEV.md 4c C173,
        //  gate check_vlle_fallback arms (f)-(h)):
        //   * THE VAPOUR WAS AN IDEAL GAS WHATEVER THE PACKAGE DECLARED --
        //     the term stopped at ln(P/Psat_i), so `fugacityModel SRK;` gave
        //     an answer identical to idealGas to every printed digit, while
        //     the K the package itself prints for that answer was 1.6-3.4 %
        //     away from y/x.  A declared model silently ignored.  The φ is
        //     evaluated only where the package's vapour is not ideal, so an
        //     ideal-gas package sums exactly what it summed before.
        //   * AN ABSENT COMPONENT MADE THE SEARCH INFEASIBLE.  The simplex
        //     required every component positive in every phase, so a feed
        //     with z_i = 0 had no admissible point at all; every start
        //     returned the penalty and the block reported "single liquid"
        //     with converged = true.  The search now runs on the PRESENT
        //     components (inactive ones stay 0 in every phase -- mass
        //     conserved exactly; the LL branch's rule), and a minimisation
        //     that finds nothing below the feed no longer CONCLUDES that the
        //     feed is one liquid: that is decided by the two stability tests
        //     (below the starts) and, failing them, the answer is NOT
        //     converged.
        // -----------------------------------------------------------------

        const bool realVapour = thermo.hasEos() && !thermo.eos().isIdeal();
        if (realVapour && opts.verbosity >= 2)
            std::cout << "  [flash] VLLE: the vapour term carries ln phi_i"
                         " from the declared "
                      << thermo.eos().modelName() << " (not an ideal gas)\n";

        //  `act` = the present CONDENSABLE components, the ones the three-phase
        //  simplex searches over; `gasAct` = the present GAS-ONLY species (C458
        //  slice 2, point 2), which are NOT variables: a gas-only species has
        //  no liquid, so every mole of it sits in the vapour, y_g = z_g / beta_V
        //  (the cap K = kNoLiquidK of the VL paths, taken to its limit, the
        //  liquids carrying exactly zero of it).  With none present `gasAct`
        //  is empty and every line below is the pre-slice arithmetic.
        std::vector<std::size_t> act, gasAct;
        for (std::size_t i = 0; i < n; ++i)
            if (in.z[i] > 1.0e-10)
                (thermo.comp(i).isGasOnly() ? gasAct : act).push_back(i);
        const std::size_t nA = act.size();
        //  C550 S0b: the one-liquid sub-answers below (VL / LL re-solves) are
        //  held by the tangent-plane test of their liquid.  Acceptance is
        //  `!unstable`, as before; a MARGINAL liquid is also SAID, once, by
        //  the same sentence as the LL branch (`subMarg`, appended to the
        //  published regime and put on AdvisoryLog where the sub-answer is
        //  returned).
        std::string subMarg;
        auto subLiquidStable = [&](const sVector& x) -> bool
        {
            const auto st = solver::michelsenTPD(thermo.phase(pAlpha),
                                                 in.T, in.P, x,
                                                 -1.0e-3, 100, 1.0e-6,
                                                 withExtraTrials(opts));
            if (!st.unstable && st.marginal)
            {
                const std::string w = marginalPublishedSentenceFor(
                    thermo, act, "alpha", true, st.tmMin, st.trialY,
                    "", false, 0.0, sVector());
                if (subMarg.find(w) == std::string::npos)
                    subMarg += (subMarg.empty() ? "" : "; ") + w;
            }
            return !st.unstable;
        };
        auto announceSubMarg = [&](FlashSolution& s)
        {
            if (subMarg.empty()) return;
            s.regime += "; " + subMarg;
            AdvisoryLog::instance().add("solver", "warning",
                "isothermalFlash VLLE", subMarg);
        };
        if (!gasAct.empty() && nA == 0)
        {
            //  ONLY gas-only species present: one vapour, nothing to split.
            sol.regime    = "single vapour (only gas-only species present)";
            sol.V_over_F  = 1.0;
            sol.y         = in.z;
            sol.x.assign(n, 0.0);
            sol.K.assign(n, ThermoPackage::kNoLiquidK);
            sol.converged = true;
            return sol;
        }
        if (!gasAct.empty() && nA < 2)
            throw std::runtime_error("VLLE flash with a gas-only species ('"
                + thermo.comp(gasAct[0]).name() + "'): the three-phase search"
                " needs at least TWO condensable components present (found "
                + std::to_string(nA) + ").  A gas-only species is a"
                " non-condensable in the vapour; with one condensable the"
                " question is a vapour-liquid flash -- use `phaseSet VL`.");

        //  ln(P/f_ref_i), formed exactly as before (one log of the ratio), so
        //  an ideal-gas package's objective is the same number, bit for bit;
        //  f_ref is the package's ONE liquid reference (Psat, the association
        //  monomer reference, and phi_sat/Poynting on a real vapour -- C235),
        //  so this Gibbs search and `Kvec` cannot disagree about one liquid.
        sVector lnPoverPsat(n, 0.0);
        //  A GAS-ONLY species (C458 slice 2, point 2) has no liquid reference:
        //  the VL paths give it K = kNoLiquidK, so here its vapour term
        //  carries the same cap, ln(P/f_ref) = -ln kNoLiquidK (f_ref = K P).
        //  It is not searched (see `gasAct`): it stays wholly in the vapour.
        //  Before, its absent Psat refused the whole VLLE flash with a message
        //  asking for a vapour-pressure record a radical cannot have (and a
        //  Nelder-Mead search over it left 3e-4 of it in a liquid and never
        //  converged).
        bool gasOnlyHeld = false;         // a gas-only species above the trace level
        for (std::size_t i : gasAct)
        {
            lnPoverPsat[i] = -std::log(ThermoPackage::kNoLiquidK);
            if (in.z[i] > ThermoPackage::kGasOnlyTrace) gasOnlyHeld = true;
        }
        for (std::size_t i : act)
            lnPoverPsat[i] = std::log(in.P
                / std::max<scalar>(thermo.liquidReferenceFugacity(i, in.T, in.P), 1.0e-30));
        //  The associated ideal-gas vapour (DEV.md 4c C201 item 1) enters the
        //  vapour term the same way an EoS phi does; PsatLiquidReference is
        //  Psat itself when nothing associates (bit-identical).
        const bool assocVapour = thermo.vapourAssociationPriced();
        auto lnPhiVap = [&](const sVector& y) -> sVector {
            sVector lp(n, 0.0);
            if (assocVapour)
            {
                const sVector la = thermo.vapourAssociationLnPhi(in.T, in.P, y);
                for (std::size_t i : act) lp[i] = la[i];
                for (std::size_t i : gasAct) lp[i] = la[i];
            }
            if (!realVapour) return lp;
            const sVector phi = thermo.eos().phi(in.T, in.P, y);
            for (std::size_t i : act)
                lp[i] = std::log(std::max<scalar>(phi[i], 1.0e-300));
            for (std::size_t i : gasAct)
                lp[i] = std::log(std::max<scalar>(phi[i], 1.0e-300));
            return lp;
        };

        //  ONE present component cannot split into two liquids; it is a pure
        //  fluid, liquid or vapour by the sign of ln(P φ/Psat) (the vapour's
        //  chemical potential against the pure-liquid reference).  Decided,
        //  not searched -- the simplex has no interior here.
        if (nA < 2)
        {
            sVector y1(n, 0.0);
            if (nA == 1) y1[act[0]] = 1.0;
            const scalar gV = (nA == 1)
                ? lnPoverPsat[act[0]] + lnPhiVap(y1)[act[0]] : 0.0;
            sol.converged = true;
            sol.x = in.z;
            sol.K.assign(n, 1.0);
            if (nA == 1 && gV < 0.0)
            {
                sol.regime   = "single vapour (one component present, P phi < Psat)";
                sol.V_over_F = 1.0;
                sol.y        = in.z;
                sol.x.assign(n, 0.0);
            }
            else
            {
                sol.regime   = "single liquid (one component present, P phi >= Psat)";
                sol.V_over_F = 0.0;
                sol.y.assign(n, 0.0);
            }
            return sol;
        }

        const scalar INFEAS    = 1.0e8;
        const scalar EPS_VLLE  = 1.0e-9;
        const std::size_t nVars = 2 * nA;         // (β_V, β_α, y[..], x_α[..])

        auto unpackVLLE = [&](const sVector& v,
                              scalar& bV, scalar& bA, scalar& bB,
                              sVector& y, sVector& xA, sVector& xB) -> bool
        {
            bV = v[0]; bA = v[1];
            bB = 1.0 - bV - bA;
            if (bV < EPS_VLLE || bA < EPS_VLLE || bB < EPS_VLLE) return false;
            if (bV > 1.0 - EPS_VLLE || bA > 1.0 - EPS_VLLE
                || bB > 1.0 - EPS_VLLE) return false;

            y.assign(n, 0.0);
            xA.assign(n, 0.0);
            scalar sumY = 0.0, sumA = 0.0;
            for (std::size_t a = 0; a < nA - 1; ++a)
            {
                const std::size_t i = act[a];
                y [i] = v[2 + a];
                xA[i] = v[2 + (nA - 1) + a];
                if (y[i] < EPS_VLLE || xA[i] < EPS_VLLE) return false;
                sumY += y [i];
                sumA += xA[i];
            }
            const std::size_t last = act[nA - 1];
            y [last] = 1.0 - sumY;
            xA[last] = 1.0 - sumA;
            if (y[last] < EPS_VLLE || xA[last] < EPS_VLLE) return false;
            //  The gas-only species, wholly in the vapour (y_g = z_g / beta_V);
            //  the searched y is the CONDENSABLE part of the vapour, scaled by
            //  what the gas-only species leave.
            if (!gasAct.empty())
            {
                scalar sumYg = 0.0;
                for (std::size_t g : gasAct) { y[g] = in.z[g] / bV; sumYg += y[g]; }
                if (sumYg > 1.0 - EPS_VLLE) return false;
                for (std::size_t i : act) y[i] *= (1.0 - sumYg);
            }

            xB.assign(n, 0.0);
            for (std::size_t i : act)
            {
                xB[i] = (in.z[i] - bV * y[i] - bA * xA[i]) / bB;
                if (xB[i] < EPS_VLLE) return false;
            }
            // Consistency: Σ xB should equal 1 (auto if mass balance holds).
            scalar sumB = 0.0;
            for (auto v2 : xB) sumB += v2;
            if (std::abs(sumB - 1.0) > 1.0e-4) return false;
            return true;
        };

        auto vlleObjective = [&](const sVector& v) -> scalar
        {
            scalar bV, bA, bB;
            sVector y, xA, xB;
            if (!unpackVLLE(v, bV, bA, bB, y, xA, xB)) return INFEAS;

            const auto gA = thermo.phase(pAlpha).activityCoefficients(in.T, xA);
            const auto gB = thermo.phase(pBeta ).activityCoefficients(in.T, xB);
            const sVector lnPhi = lnPhiVap(y);

            scalar G = 0.0;
            for (std::size_t i : act)
            {
                const scalar lnY = std::log(y [i]) + lnPoverPsat[i] + lnPhi[i];
                const scalar lnA = std::log(xA[i]) + std::log(std::max<scalar>(gA[i], 1.0e-30));
                const scalar lnB = std::log(xB[i]) + std::log(std::max<scalar>(gB[i], 1.0e-30));
                G += bV * y [i] * lnY
                   + bA * xA[i] * lnA
                   + bB * xB[i] * lnB;
            }
            for (std::size_t g : gasAct)
                G += bV * y[g] * (std::log(y[g]) + lnPoverPsat[g] + lnPhi[g]);
            return G;
        };

        // Reference Gibbs of the feed-as-single-liquid.
        scalar gFeed = INFEAS;
        {
            auto gZ = thermo.phase(pAlpha).activityCoefficients(in.T, in.z);
            gFeed = 0.0;
            for (std::size_t i : act)
                gFeed += in.z[i] * (std::log(std::max<scalar>(in.z[i], 1.0e-30))
                                  + std::log(std::max<scalar>(gZ[i], 1.0e-30)));
            for (std::size_t i : gasAct)       // the feed held as ONE liquid: no cap
                gFeed += in.z[i] * (std::log(std::max<scalar>(in.z[i], 1.0e-30))
                                  + std::log(std::max<scalar>(gZ[i], 1.0e-30)));
        }

        // -----------------------------------------------------------------
        //  Multi-start.  Canonical configurations bracketing the region
        //  where 3-phase coexistence can occur.
        // -----------------------------------------------------------------
        //  (the default end components must be CONDENSABLE: a gas-only species
        //  is not in the search, so the defaults fall to the first and last
        //  present condensable)
        const bool dfA = (opts.llAlphaRichComp == static_cast<std::size_t>(-1));
        const bool dfB = (opts.llBetaRichComp == static_cast<std::size_t>(-1));
        const std::size_t iA = dfA ? firstNotMixedHenry(thermo, gasAct.empty() ? 0 : act.front(), n)
                                   : opts.llAlphaRichComp;
        const std::size_t iB = dfB ? lastNotMixedHenry(thermo, gasAct.empty() ? n - 1 : act.back())
                                   : opts.llBetaRichComp;

        // Mass-balance-derived multi-start.  For each candidate
        // (β_V, β_α, x_α, x_β) we solve for y by overall mass balance:
        //
        //     y_i = (z_i − β_α x_α_i − β_β x_β_i) / β_V
        //
        // If all y_i ∈ (0, 1), the start is admissible AND feasible
        // (no INFEAS penalty on the first evaluation).  This is
        // essential for ternaries: with naive component-by-component
        // bias the projected x_β often comes out negative and every
        // start returns the penalty, leaving Nelder-Mead with no
        // gradient to follow.
        auto packStart = [&](scalar bV, scalar bA, const sVector& yFull,
                             const sVector& xAFull) {
            sVector s(nVars, 0.0);
            s[0] = bV;
            s[1] = bA;
            for (std::size_t a = 0; a < nA - 1; ++a)
            {
                s[2 + a]            = yFull [act[a]];
                s[2 + (nA - 1) + a] = xAFull[act[a]];
            }
            return s;
        };

        //  A composition rich in `richIdx`, over the PRESENT components only
        //  (an absent one stays exactly zero).  When every component is
        //  present this is the pre-C173 vector, entry for entry.
        auto compRich = [&](scalar bias, std::size_t richIdx) {
            sVector c(n, 0.0);
            const bool richPresent = in.z[richIdx] > 1.0e-10
                && std::find(act.begin(), act.end(), richIdx) != act.end();
            const std::size_t others = richPresent ? nA - 1 : nA;
            for (std::size_t i : act)
                c[i] = (1.0 - bias) / static_cast<scalar>(std::max<std::size_t>(others, 1));
            if (richPresent) c[richIdx] = bias;
            return c;
        };

        std::vector<sVector> starts;
        auto pushDerivedStart = [&](scalar bV, scalar bA,
                                    const sVector& xA, const sVector& xB) {
            const scalar bB = 1.0 - bV - bA;
            if (bV < 0.02 || bA < 0.02 || bB < 0.02) return;
            sVector y(n, 0.0);
            scalar sumY = 0.0, sumYg = 0.0;
            for (std::size_t g : gasAct) sumYg += in.z[g] / bV;   // wholly in the vapour
            if (sumYg > 1.0 - 1.0e-3) return;
            for (std::size_t i : act)
            {
                y[i] = (in.z[i] - bA * xA[i] - bB * xB[i]) / bV;
                if (y[i] < 1.0e-4 || y[i] > 1.0 - 1.0e-4) return;
                sumY += y[i];
            }
            if (std::abs(sumY - (1.0 - sumYg)) > 1.0e-3) return;
            if (!gasAct.empty())                    // the searched y: condensable fractions
                for (std::size_t i : act) y[i] /= (1.0 - sumYg);
            starts.push_back(packStart(bV, bA, y, xA));
        };

        // Canonical heteroazeotrope seed: α extremely rich in iA, β
        // extremely rich in iB.  Sweep over a grid of (β_V, β_α) so
        // at least one falls inside the simplex of feasible mass
        // balances for the given feed composition.
        for (scalar bV : { 0.20, 0.35, 0.50, 0.65, 0.80 })
        {
            for (scalar bA : { 0.10, 0.15, 0.25, 0.40 })
            {
                pushDerivedStart(bV, bA,
                                 compRich(0.95, iA), compRich(0.95, iB));
                pushDerivedStart(bV, bA,
                                 compRich(0.99, iA), compRich(0.99, iB));
            }
        }
        if (starts.empty())
        {
            // Last-ditch fallback: rich-iA in one liquid, rich-iB in the
            // other, vapour = feed.  Rarely feasible but better than
            // nothing.
            starts.push_back(packStart(0.20, 0.40, in.z,
                                        compRich(0.90, iA)));
        }

        sVector lo(nVars, 1.0e-4), hi(nVars, 1.0 - 1.0e-4);

        solver::NMOptions nmo;
        nmo.maxIter           = 500;
        nmo.tolX              = 1.0e-5;
        nmo.tolF              = 1.0e-7;
        nmo.simplexInitFactor = 0.10;

        scalar  bestG    = std::numeric_limits<scalar>::infinity();
        sVector bestV;
        int     totalEvals = 0;
        int     bestStart  = -1;
        bool    bestConv   = false;

        //  C550 S3v2, `model tpdNewton;`: STABILITY-DRIVEN PHASE ADDITION
        //  instead of the multi-start search.  Michelsen & Mollerup (2007),
        //  Thermodynamic Models, 2nd ed., Ch. 11: the phase split at a GIVEN
        //  number of phases is a local minimisation by a second-order method
        //  (sec. 4, pp. 289-290, eqs. 27-30); the number of phases is decided
        //  by the stability analysis of the converged F-phase state (sec. 5,
        //  pp. 290-291), and "a composition w with a negative tangent plane
        //  distance ... can be utilised for generating initial estimates for
        //  an F+1-phase calculation" (sec. 6, pp. 291-292, eqs. 33-34).  Two
        //  routes to a two-phase state and its third phase, in this order:
        //   LL first  (1) the tangent-plane test of the feed as one liquid,
        //                 second-order finish (C550 S1);
        //             (2) the liquid-liquid split from its negative-tm trial
        //                 (llSplit::splitFromIncipientPhase);
        //             (3) the vapour as the trial phase over that pair: the
        //                 incipient vapour y_i ~ x_i gamma_i f_ref_i/(phi_i P)
        //                 has tm = 1 - sum_i (...) < 0 when the sum exceeds 1;
        //             (4) the three phase fractions at the K-values of (2)-(3)
        //                 (llSplit::threePhaseFractions, p. 288 eqs. 25-26);
        //   VL first  (1) the vapour-liquid flash of the feed (the VL branch);
        //             (2) the tangent-plane test of its liquid;
        //             (3) that liquid split in two from the negative-tm trial;
        //                 with the vapour of (1), the three-phase estimate.
        //  Then, either way: the equal-fugacity Newton at the fixed set (C550
        //  S3v1) and the verification -- the root inside the search's box,
        //  its Gibbs energy (the search's own objective) below the feed's and
        //  not above the two-phase state's, and its alpha liquid not unstable
        //  to a further liquid (at equal fugacities one phase's tangent plane
        //  is every phase's, eq. 33).  A route that does not hold names
        //  itself; when neither holds today's search runs, announced.  What
        //  follows the search (the phase-dropping re-solves, the publication)
        //  reads `bestV` / `bestG` and is unchanged.
        llSplit::PolishedVLLE vlleNewton;           // C550 S3v1 (opt-in)
        bool        seqDone = false;                // the sequence published bestV
        std::string seqWhy, seqRoute;               // why it did not; which route did
        int seqVlIter = 0, seqTpdSubst = 0, seqTpdGamma = 0, seqTpdDeriv = 0,
            seqTpdNewton = 0, seqLlK = 0, seqLlNewton = 0, seqObj = 0,
            seqRr = 0, seqStates = 0, seqDeriv = 0, seqGammaOther = 0;
        scalar seqTm = 0.0, seqTmAfter = 0.0, seqG2 = 0.0;
        if (opts.llTpdFirst)
        {
            solver::StabilityStarts so;
            so.secondOrder = true;
            so.compositions = opts.extraLiquidTrials;   // C655 1b (empty: unchanged)
            auto tally = [&](const solver::StabilityResult& r)
            {
                seqTpdSubst  += r.firstOrderIterations;
                seqTpdNewton += r.newtonIterations;
                seqTpdGamma  += r.gammaEvaluations;
                seqTpdDeriv  += r.derivativeEvaluations;
            };
            //  G/RT of one liquid x (per mole of it), the objective's reference
            auto gLiquid = [&](const sVector& x) -> scalar
            {
                ++seqGammaOther;
                const auto gX = thermo.phase(pAlpha).activityCoefficients(in.T, x);
                scalar g = 0.0;
                for (std::size_t i : act)
                    g += x[i] * (std::log(std::max<scalar>(x[i], 1.0e-30))
                               + std::log(std::max<scalar>(gX[i], 1.0e-30)));
                return g;
            };
            //  the Newton from a three-phase estimate, and the verification
            auto newtonAndVerify = [&](scalar bV0, scalar bA0, const sVector& y0,
                                       const sVector& xA0, scalar g2,
                                       std::string& why) -> bool
            {
                llSplit::PolishedVLLE nw = llSplit::polishEqualFugacityVLLE(
                    thermo.phase(pAlpha), thermo.phase(pBeta), in.T, in.z,
                    act, gasAct, lnPoverPsat, lnPhiVap,
                    !realVapour && !assocVapour,
                    bV0, bA0, y0, xA0, 1.0e-12, 60);
                seqStates += nw.evaluations;  seqDeriv += nw.derivEvals;
                if (!nw.accepted)
                { why = "the three-phase Newton was not accepted (" + nw.reason + ")";
                  return false; }
                scalar sumYg = 0.0;
                for (std::size_t g : gasAct) sumYg += nw.y[g];
                sVector yc = nw.y;
                for (std::size_t i : act) yc[i] /= (1.0 - sumYg);
                const sVector vN = packStart(nw.bV, nw.bA, yc, nw.xA);
                for (std::size_t q = 0; q < nVars; ++q)
                    if (!(vN[q] >= lo[q] && vN[q] <= hi[q]))
                    { why = "the three-phase root lies outside the search's box"
                            " (a phase or a mole fraction below 1e-4)"; return false; }
                const scalar gN = vlleObjective(vN);
                ++seqObj;
                if (!(gN < gFeed - 1.0e-10))
                { why = "the three-phase root is not below the feed's"
                        " single-liquid Gibbs energy"; return false; }
                if (!(gN <= g2 + 1.0e-12))
                { why = "the three-phase root is above the two-phase state's"
                        " Gibbs energy"; return false; }
                const auto st3 = solver::michelsenTPD(thermo.phase(pAlpha),
                    in.T, in.P, nw.xA, -1.0e-3, 100, 1.0e-6, so);
                tally(st3);
                seqTmAfter = st3.tmMin;
                if (st3.unstable)
                { why = "the alpha liquid of the three-phase root is still"
                        " unstable (a further liquid lowers G)"; return false; }
                vlleNewton = nw;
                seqG2 = g2;
                bestV = vN;  bestG = gN;  bestConv = true;
                return true;
            };

            std::string whyLL, whyVL;
            //  ---- LL first ----
            do
            {
                if (!gasAct.empty())
                { whyLL = "a gas-only species is present"; break; }
                const auto st = solver::michelsenTPD(thermo.phase(pAlpha),
                    in.T, in.P, in.z, -1.0e-3, 100, 1.0e-6, so);
                tally(st);
                seqTm = st.tmMin;
                if (!st.unstable)
                { whyLL = "the feed as one liquid is not unstable"; break; }
                llSplit::Polished ll = llSplit::splitFromIncipientPhase(
                    thermo.phase(pAlpha), thermo.phase(pBeta), in.T, in.z, act,
                    st.trialY, gFeed, true);
                seqLlK += ll.kSteps;  seqLlNewton += ll.iterations;
                if (!ll.accepted)
                { whyLL = "the feed's split from the negative-tm trial was not"
                          " accepted (" + ll.reason + ")"; break; }
                llSplit::labelByHints(iA, iB, ll.beta, ll.xA, ll.xB);
                //  the vapour as the trial phase over the pair (alpha read)
                ++seqGammaOther;
                const auto gX = thermo.phase(pAlpha).activityCoefficients(in.T, ll.xA);
                //  A present component absent from the alpha liquid has no
                //  liquid-liquid K (xB / xA is undefined, not large): the
                //  LL-first route is refused by name and VL first is tried.
                for (std::size_t i : act)
                    if (!(ll.xA[i] > 0.0))
                    { whyLL = "'" + thermo.comp(i).name() + "' is absent from"
                              " the alpha liquid of the feed's split, so its"
                              " liquid-liquid K is undefined"; break; }
                if (!whyLL.empty()) break;
                sVector yI(n, 0.0), KV(n, 1.0), KB(n, 1.0);
                scalar sI = 0.0, sK = 0.0;
                for (std::size_t i : act)
                { yI[i] = ll.xA[i] * gX[i] * std::exp(-lnPoverPsat[i]); sI += yI[i]; }
                for (std::size_t i : act) yI[i] /= sI;
                const sVector lpI = lnPhiVap(yI);
                for (std::size_t i : act)
                {
                    KV[i] = gX[i] * std::exp(-lnPoverPsat[i] - lpI[i]);
                    KB[i] = ll.xB[i] / ll.xA[i];   // xA > 0: checked above
                    sK += ll.xA[i] * KV[i];
                }
                if (!(sK > 1.0 + 1.0e-8))
                { whyLL = "no vapour is favourable over the feed's two liquids"
                          " (the vapour trial's tm is not negative)"; break; }
                scalar bV0 = 0.2, bA0 = 0.8 * (1.0 - ll.beta), bB0 = 0.8 * ll.beta;
                sVector y0, xA0, xB0;
                const scalar g2 = (1.0 - ll.beta) * gLiquid(ll.xA)
                                + ll.beta * gLiquid(ll.xB);
                if (!llSplit::threePhaseFractions(in.z, act, KV, KB, bV0, bA0, bB0,
                                                  y0, xA0, xB0, seqRr))
                    whyLL = "the three phase fractions at the two-phase K-values"
                            " leave one phase absent";
                else if (newtonAndVerify(bV0, bA0, y0, xA0, g2, whyLL))
                { seqDone = true; seqRoute = "LL first"; }
                //  C1013: the pair's K-values are those of liquids that still
                //  hold every mole of the volatile, and a favourable vapour
                //  that takes a good share of it is far from them.  So a share
                //  of the incipient vapour is taken out of the feed, what is
                //  left is split, and the Newton starts there.  Measured
                //  (vlle05's ternary): without it the search that ran instead
                //  found no state from 348 to 348.5 K, between temperatures
                //  where the same root is found.
                for (const scalar bV : { 0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8 })
                {
                    if (seqDone) break;
                    sVector rest(n, 0.0);
                    bool feasible = true;
                    for (std::size_t i : act)
                    {
                        rest[i] = (in.z[i] - bV * yI[i]) / (1.0 - bV);
                        if (!(rest[i] > 1.0e-6)) feasible = false;
                    }
                    if (!feasible) break;               // a larger share takes more
                    llSplit::Polished lr = llSplit::splitFromIncipientPhase(
                        thermo.phase(pAlpha), thermo.phase(pBeta), in.T, rest,
                        act, ll.xB, gLiquid(rest), true);
                    seqLlK += lr.kSteps;  seqLlNewton += lr.iterations;
                    if (!lr.accepted) continue;
                    llSplit::labelByHints(iA, iB, lr.beta, lr.xA, lr.xB);
                    std::string whyShare;
                    if (newtonAndVerify(bV, (1.0 - bV) * (1.0 - lr.beta), yI,
                                        lr.xA, g2, whyShare))
                    { seqDone = true; seqRoute = "LL first, a share of the vapour taken out"; }
                }
            } while (false);
            //  ---- VL first ----
            if (!seqDone) do
            {
                FlashOptions sub = opts; sub.certifyLiquids = false;
                sub.phaseSet   = PhaseSet::VL;
                sub.verbosity  = 0;
                sub.llTpdFirst = false;
                const FlashSolution vl = solveCore(in, thermo, sub);
                seqVlIter = vl.iterations;
                if (!vl.converged)
                { whyVL = "the vapour-liquid flash of the feed did not converge"; break; }
                const scalar V0 = vl.V_over_F;
                if (!(V0 > 1.0e-4 && V0 < 1.0 - 1.0e-4))
                { whyVL = "the vapour-liquid flash of the feed is not two-phase"; break; }
                sVector xL(n, 0.0);               // its liquid, present condensables
                scalar sx = 0.0;
                for (std::size_t i : act) { xL[i] = vl.x[i]; sx += xL[i]; }
                if (!(sx > 0.0))
                { whyVL = "the vapour-liquid flash left no condensable liquid"; break; }
                for (std::size_t i : act) xL[i] /= sx;
                const auto st = solver::michelsenTPD(thermo.phase(pAlpha),
                    in.T, in.P, xL, -1.0e-3, 100, 1.0e-6, so);
                tally(st);
                seqTm = st.tmMin;
                if (!st.unstable)
                { whyVL = "the liquid of the vapour-liquid flash is not unstable"; break; }
                const scalar gL = gLiquid(xL);
                scalar g2 = (1.0 - V0) * gL;
                {
                    const sVector lp = lnPhiVap(vl.y);
                    for (std::size_t i : act)
                        if (vl.y[i] > 0.0)
                            g2 += V0 * vl.y[i] * (std::log(vl.y[i]) + lnPoverPsat[i] + lp[i]);
                    for (std::size_t g : gasAct)
                        if (vl.y[g] > 0.0)
                            g2 += V0 * vl.y[g] * (std::log(vl.y[g]) + lnPoverPsat[g] + lp[g]);
                }
                llSplit::Polished ll = llSplit::splitFromIncipientPhase(
                    thermo.phase(pAlpha), thermo.phase(pBeta), in.T, xL, act,
                    st.trialY, gL, true);
                seqLlK += ll.kSteps;  seqLlNewton += ll.iterations;
                if (!ll.accepted)
                { whyVL = "that liquid's split from the negative-tm trial was not"
                          " accepted (" + ll.reason + ")"; break; }
                llSplit::labelByHints(iA, iB, ll.beta, ll.xA, ll.xB);
                if (newtonAndVerify(V0, (1.0 - V0) * (1.0 - ll.beta), vl.y, ll.xA,
                                    g2, whyVL))
                { seqDone = true; seqRoute = "VL first"; }
            } while (false);
            if (!seqDone)
            {
                seqWhy = "LL first: " + whyLL + "; VL first: " + whyVL;
                if (opts.verbosity >= 1)
                    std::cerr << "NOTE: VLLE flash (model tpdNewton): the"
                                 " stability-driven phase addition did not verify ("
                              << seqWhy << "); the multi-start Gibbs search runs"
                                 " instead (announced).\n";
                AdvisoryLog::instance().add("solver", "info",
                    "isothermalFlash VLLE",
                    "model tpdNewton: the stability-driven phase addition did not"
                    " verify (" + seqWhy + "); the multi-start Gibbs search ran"
                    " instead.");
            }
        }
        //  one count per property call or iteration, added as they are
        const int seqWork = seqVlIter + seqTpdSubst + seqTpdGamma + seqTpdDeriv
                          + 2 * seqLlK + seqLlNewton + seqGammaOther + seqRr
                          + seqStates + seqDeriv + seqObj;

        for (std::size_t k = 0; !seqDone && k < starts.size(); ++k)
        {
            auto res = solver::nelderMead(vlleObjective, starts[k], lo, hi, nmo);
            totalEvals += res.evaluations;
            if (res.f < bestG)
            {
                bestG     = res.f;
                bestV     = res.x;
                bestStart = static_cast<int>(k);
                bestConv  = res.converged;
            }
        }

        //  POLISH THE BEST START (C514).  The multi-start simplexes stop at
        //  tolX 1e-5 / tolF 1e-7, i.e. at a Gibbs energy within 1e-7 of the
        //  minimum, which on a flat minimum is a composition within ~4e-4:
        //  vlle03 published F_alpha 0.011308 or 0.011306 (K of A in the
        //  alpha liquid 0.04978 or 0.04965) according to the ORDER of the
        //  component list, which only decides how the same starts are packed.
        //  The winning start is restarted from its own point at the tight
        //  tolerances the trace-component branch below already uses, so the
        //  published split is the minimum, not where one simplex tired.
        const int vlleSearchEvals = totalEvals;     // C550 S0: search count
        if (!bestV.empty() && !seqDone)
        {
            solver::NMOptions np = nmo;
            np.maxIter           = 4000;
            np.tolX              = 1.0e-10;
            np.tolF              = 1.0e-14;
            np.simplexInitFactor = 0.01;
            sVector x0 = bestV;
            scalar  g0 = bestG;
            //  C550 S3v1, `model tpdNewton;`: the equal-fugacity Newton at
            //  the fixed set (V, L_alpha, L_beta) from the best start
            //  (llSplit::polishEqualFugacityVLLE) INSTEAD of the five
            //  restarts.  Its answer stands only if it converged, G did not
            //  rise, it lies inside the search's box and the search's own
            //  objective at it is not above the start; otherwise the five
            //  restarts run, announced.  Everything after this block (the
            //  phase-dropping re-solves, the publication) is unchanged.
            if (opts.llTpdFirst)
            {
                scalar b1, b2, b3; sVector sy, sxa, sxb;
                if (unpackVLLE(bestV, b1, b2, b3, sy, sxa, sxb))
                {
                    vlleNewton = llSplit::polishEqualFugacityVLLE(
                        thermo.phase(pAlpha), thermo.phase(pBeta), in.T, in.z,
                        act, gasAct, lnPoverPsat, lnPhiVap,
                        !realVapour && !assocVapour,
                        b1, b2, sy, sxa, 1.0e-12, 60);
                    (void) b3; (void) sxb;
                }
                else
                    vlleNewton.reason = "the best start is not a three-phase state";
                totalEvals += vlleNewton.evaluations + vlleNewton.derivEvals;
                if (vlleNewton.accepted)
                {
                    //  back in the search's variables (the searched y is the
                    //  condensable part of the vapour)
                    scalar sumYg = 0.0;
                    for (std::size_t g : gasAct) sumYg += vlleNewton.y[g];
                    sVector yc = vlleNewton.y;
                    for (std::size_t i : act) yc[i] /= (1.0 - sumYg);
                    const sVector vN = packStart(vlleNewton.bV, vlleNewton.bA,
                                                 yc, vlleNewton.xA);
                    bool inBox = true;
                    for (std::size_t q = 0; q < nVars; ++q)
                        if (!(vN[q] >= lo[q] && vN[q] <= hi[q])) inBox = false;
                    const scalar gN = inBox ? vlleObjective(vN) : INFEAS;
                    if (inBox) ++totalEvals;
                    if (!inBox)
                    {
                        vlleNewton.accepted = false;
                        vlleNewton.reason = "its root lies outside the search's box"
                                            " (a phase or a mole fraction below 1e-4)";
                    }
                    else if (!(gN <= g0 + 1.0e-12))
                    {
                        vlleNewton.accepted = false;
                        vlleNewton.reason = "the search's objective at its root is"
                                            " above the best start";
                    }
                    else { x0 = vN; g0 = gN; }
                }
                if (!vlleNewton.accepted)
                {
                    if (opts.verbosity >= 1)
                        std::cerr << "NOTE: VLLE flash (model tpdNewton): the"
                                     " equal-fugacity Newton was not accepted ("
                                  << vlleNewton.reason << "); the five Nelder-Mead"
                                     " restarts of the best start run instead"
                                     " (announced).\n";
                    AdvisoryLog::instance().add("solver", "info",
                        "isothermalFlash VLLE",
                        "model tpdNewton: the equal-fugacity Newton at the fixed"
                        " three-phase set was not accepted (" + vlleNewton.reason
                        + "); the five Nelder-Mead restarts polished the best"
                          " start instead.");
                }
            }
            if (!vlleNewton.accepted)
                for (int rep = 0; rep < 5; ++rep)
                {
                    auto res = solver::nelderMead(vlleObjective, x0, lo, hi, np);
                    totalEvals += res.evaluations;
                    if (res.f <= g0) { x0 = res.x; g0 = res.f; }
                }
            bestV = x0;
            bestG = g0;
        }

        //  C550 S3v2: the sequence's own lines (model tpdNewton only).
        if (opts.llTpdFirst && opts.verbosity >= 3)
        {
            std::cout << "VLLE flash, stability-driven phase addition (model"
                         " tpdNewton): ";
            if (seqDone)
                std::cout << "verified (" << seqRoute << "), no Nelder-Mead search\n"
                          << "  tm of the two-phase state's trial "
                          << std::scientific << std::setprecision(3) << seqTm
                          << "; three-phase Newton: " << vlleNewton.iterations
                          << " iterations, max |d ln f| " << vlleNewton.residual0
                          << " -> " << vlleNewton.residual << " ("
                          << vlleNewton.jacobian << ")\n"
                          << "  G/RT: two-phase state " << std::setprecision(6) << seqG2
                          << ", three phases " << bestG << ", feed as one liquid "
                          << gFeed << "; tm of the alpha liquid at the root "
                          << std::setprecision(3) << seqTmAfter << "\n\n";
            else
                std::cout << "NOT verified (" << seqWhy
                          << "); the multi-start search below ran\n\n";
        }
        if (opts.llTpdFirst && opts.verbosity >= 4)
            std::cout << "[flash] VLLE sequence work: " << seqWork
                      << " (stability tests " << seqTpdSubst
                      << " substitution steps, " << seqTpdNewton
                      << " Newton iterations, " << seqTpdGamma << " ln gamma, "
                      << seqTpdDeriv << " derivative calls; liquid split "
                      << seqLlK << " K steps of 2 ln gamma, " << seqLlNewton
                      << " Newton iterations; " << seqGammaOther
                      << " other ln gamma; phase fractions " << seqRr
                      << " iterations; VL flash " << seqVlIter
                      << " iterations; three-phase Newton " << seqStates
                      << " states, " << seqDeriv
                      << " differenced property calls; " << seqObj
                      << " objective); " << (seqDone ? "verified, " + seqRoute
                                                     : std::string("NOT verified"))
                      << "\n";
        if (opts.verbosity >= 3 && !seqDone)
        {
            std::cout << "VLLE flash via Gibbs minimisation (Nelder-Mead, "
                      << starts.size() << " multi-starts):\n"
                      << "  vars          : " << nVars << "  (β_V, β_α, y, x_α)\n"
                      << "  evaluations   : " << totalEvals << "\n"
                      << "  best start    : #" << bestStart << "\n"
                      << "  G(3-phase split): " << std::scientific
                      << std::setprecision(6) << bestG  << "\n"
                      << "  G(feed only)  : " << gFeed << "\n"
                      << "  ΔG = G_split - G_z: " << (bestG - gFeed) << "\n\n";
        }
        //  C550 S0: search and polish apart.  Verbosity >= 4 ONLY.
        if (opts.llTpdFirst && !seqDone && opts.verbosity >= 3)
        {
            std::cout << "  equal-fugacity Newton (model tpdNewton): ";
            if (vlleNewton.accepted)
                std::cout << "accepted, replaces the five restarts";
            else
                std::cout << "NOT accepted (" << vlleNewton.reason
                          << "), the five restarts polished";
            std::cout << "; " << vlleNewton.iterations << " iterations, max |d ln f| "
                      << std::scientific << std::setprecision(3)
                      << vlleNewton.residual0 << " -> " << vlleNewton.residual
                      << ", G/RT change " << (vlleNewton.gibbs - vlleNewton.gibbs0)
                      << " (" << vlleNewton.jacobian << ")\n\n";
        }
        if (opts.verbosity >= 4 && !opts.llTpdFirst)
            std::cout << "[flash] VLLE work: search " << vlleSearchEvals
                      << " evaluations (" << starts.size()
                      << " starts), polish " << (totalEvals - vlleSearchEvals)
                      << " evaluations (5 restarts of the best start)\n";
        else if (opts.verbosity >= 4 && !seqDone)
            std::cout << "[flash] VLLE work: search " << vlleSearchEvals
                      << " evaluations (" << starts.size()
                      << " starts), polish " << (totalEvals - vlleSearchEvals)
                      << " evaluations (equal-fugacity Newton: "
                      << vlleNewton.iterations << " iterations, "
                      << vlleNewton.evaluations << " states, "
                      << vlleNewton.derivEvals << " differenced property calls"
                      << (vlleNewton.accepted ? "" : "; NOT accepted, then 5 restarts")
                      << ")\n";

        //  C550 S3v2: the sequence's work enters the published count (0 when
        //  the word is not declared), after the lines that print the search's.
        totalEvals += seqWork;

        bool   tpdUnstable = false, vapourForms = false;
        bool   tpdMarginal = false;
        scalar tmMinFeed = 0.0, sumK = 0.0;
        if (!(bestG < gFeed - 1.0e-10))
        {
            //  NOTHING BELOW THE FEED WAS FOUND -- WHICH IS NOT A PROOF THAT
            //  THE FEED IS ONE LIQUID (C173).  Two tests decide it, each a
            //  proof when it fires: Michelsen's TPD on the liquid (tm < 0 =>
            //  a second liquid lowers G) and the incipient-vapour test
            //  sum_i z_i γ_i Psat_i/(φ_i P) > 1 (the feed is above its bubble
            //  point => a vapour lowers G; φ at the incipient vapour).  Only
            //  when both are silent is "single liquid" the answer.  When
            //  either fires, the minimisation has FAILED to find a state that
            //  exists, and the answer is NOT converged -- the LL branch's
            //  posture since C123.
            const auto stab = solver::michelsenTPD(thermo.phase(pAlpha),
                                                   in.T, in.P, in.z,
                                                   -1.0e-3, 100, 1.0e-6,
                                                   withExtraTrials(opts));
            const auto gZ = thermo.phase(pAlpha).activityCoefficients(in.T, in.z);
            sVector yInc(n, 0.0);
            scalar sIdeal = 0.0;
            for (std::size_t i : act)
            {
                yInc[i] = in.z[i] * gZ[i] * std::exp(-lnPoverPsat[i]);
                sIdeal += yInc[i];
            }
            for (std::size_t i : act) yInc[i] /= sIdeal;
            const sVector lpInc = lnPhiVap(yInc);
            for (std::size_t i : act)
                sumK += in.z[i] * gZ[i] * std::exp(-lnPoverPsat[i] - lpInc[i]);
            vapourForms = sumK > 1.0 + 1.0e-8 || gasOnlyHeld;
            //  A MARGINAL feed (C553 a) is sent to the LL branch like an
            //  unstable one: that branch confirms the split or announces
            //  one liquid as marginal.
            tpdUnstable = stab.unstable || stab.marginal;
            tpdMarginal = stab.marginal;
            tmMinFeed   = stab.tmMin;
            if (!tpdUnstable && !vapourForms)
            {
                thermo.refuseGasOnlyWithoutVapour(in.z,          // C458
                    "a VLLE flash that found a single liquid");
                sol.regime    = "single liquid (stable: the TPD finds no second"
                                " liquid and the feed is below its bubble point)";
                sol.V_over_F  = 0.0;
                sol.x         = in.z;
                sol.y.assign(n, 0.0);
                sol.K.assign(n, 1.0);
                sol.converged = true;
                return sol;
            }
            //  ONE TEST FIRED: THE NARROWER QUESTION IS ASKED, AND ITS ANSWER
            //  IS HELD TO THE OTHER TEST.  The three-phase simplex keeps every
            //  composition above 1e-9 and its canonical starts above 1e-4, so a
            //  feed carrying a trace component can have no admissible point
            //  near its answer.  When only the TPD fires, the LL branch -- the
            //  stability test, its incipient-phase route with no box, and the
            //  equal-activity Newton -- solves the split, and the answer
            //  stands only if no vapour is favourable over it.  When only the
            //  vapour test fires, the VL branch solves the flash, and the
            //  answer stands only if its liquid is TPD-stable.  Gibbs decided
            //  that neither one liquid nor the searched three phases is the
            //  answer; the narrower solve is ANNOUNCED, never silent.  When
            //  BOTH fire, nothing narrower can be the answer, and the block
            //  below refuses.
            if (tpdUnstable != vapourForms)
            {
                FlashOptions sub = opts; sub.certifyLiquids = false;
                sub.phaseSet  = tpdUnstable ? PhaseSet::LL : PhaseSet::VL;
                sub.stableLiquidVL = !tpdUnstable;
                sub.verbosity = 0;
                FlashSolution s2 = solveCore(in, thermo, sub);
                bool holds = s2.converged;
                //  The LL branch did not confirm a MARGINAL feed's split and
                //  published one liquid, announced (C553 a); with no vapour
                //  favourable that is this flash's answer too.
                if (holds && tpdMarginal && !vapourForms && !s2.liquidLiquid)
                    return s2;
                if (holds && tpdUnstable)
                {
                    //  a vapour over the split?  At equal activities the test
                    //  reads the same against either liquid; alpha is used.
                    holds = s2.liquidLiquid;
                    if (holds)
                    {
                        const auto gX = thermo.phase(pAlpha).activityCoefficients(in.T, s2.x);
                        sVector yI(n, 0.0);
                        scalar sI = 0.0;
                        for (std::size_t i : act)
                        { yI[i] = s2.x[i] * gX[i] * std::exp(-lnPoverPsat[i]); sI += yI[i]; }
                        for (std::size_t i : act) yI[i] /= sI;
                        const sVector lpI = lnPhiVap(yI);
                        scalar sK = 0.0;
                        for (std::size_t i : act)
                            sK += s2.x[i] * gX[i] * std::exp(-lnPoverPsat[i] - lpI[i]);
                        holds = !(sK > 1.0 + 1.0e-8);
                    }
                }
                else if (holds)
                {
                    //  a second liquid under the vapour?  (A V/F of 1 has no
                    //  liquid to test.)
                    holds = !(s2.V_over_F < 1.0 - 1.0e-12)
                         || subLiquidStable(s2.x);
                }
                if (holds)
                {
                    const std::string what = tpdUnstable
                        ? "a liquid-liquid split (the LL branch; no vapour is"
                          " favourable over it)"
                        : "a vapour-liquid flash (the VL branch; its liquid is"
                          " TPD-stable)";
                    if (opts.verbosity >= 1)
                        std::cerr << "[flash] VLLE: the three-phase search found"
                                     " nothing below the feed and the feed is not"
                                     " one stable liquid; the answer is " << what
                                  << " (announced).\n";
                    AdvisoryLog::instance().add("solver", "info",
                        "isothermalFlash VLLE",
                        "the three-phase search found no state below the feed,"
                        " which is not one stable liquid; the answer is " + what
                        + ".");
                    s2.regime = s2.regime + " -- VLLE: the three-phase search"
                                " found nothing; the stability tests chose this"
                                " narrower solve (announced)";
                    announceSubMarg(s2);
                    return s2;
                }
            }
        }
        if (!(bestG < gFeed - 1.0e-10))
        {
            std::ostringstream m;
            m << "VLLE flash: the Gibbs minimisation found no state below the"
                 " feed's single-liquid Gibbs energy, yet the feed is NOT stable"
                 " as one liquid (";
            if (tpdUnstable)
                m << "TPD tm = " << std::scientific << std::setprecision(3)
                  << tmMinFeed << ": a second liquid lowers G";
            if (tpdUnstable && vapourForms) m << "; ";
            if (vapourForms)
                m << "sum z gamma Psat/(phi P) = " << std::setprecision(6)
                  << std::defaultfloat << sumK << " > 1: a vapour lowers G";
            m << ") -- the search did not find the state that exists, so no"
                 " answer is published as one.  phaseSet LL (no vapour) or VL"
                 " (one liquid) asks a narrower question this feed may answer";
            sol.regime    = m.str();
            sol.V_over_F  = 0.0;
            sol.x         = in.z;
            sol.y.assign(n, 0.0);
            sol.K.assign(n, 1.0);
            sol.converged = false;
            if (opts.verbosity >= 1) std::cerr << "WARNING: " << m.str() << ".\n";
            return sol;
        }

        scalar bV, bA, bB;
        sVector y, xA, xB;
        unpackVLLE(bestV, bV, bA, bB, y, xA, xB);

        //  A PHASE THE SEARCH CANNOT JUSTIFY IS DROPPED BY RE-SOLVING, NEVER BY
        //  RENORMALISING (DEV.md 4c C467 slices 3-4; the defect: the three-phase
        //  answer was truncated to two phases -- the small phase's moles thrown
        //  onto the others, the compositions kept -- so the published state
        //  broke the component balance (ethanol 3.6e-6 of F on vlle04, 7e-5 at
        //  z = 0.3) and the Nelder-Mead "converged" flag certified a state
        //  nobody had re-solved; and an IDEAL binary, whose Gibbs surface is
        //  strictly convex, was published as V + two copies of one liquid
        //  because the objective is flat against splitting one liquid in two).
        //  Three candidates are tested, each by the narrower solve itself:
        //    (1) the vapour is below PHASE_EPS            -> LL branch,
        //    (2) one liquid is below PHASE_EPS            -> VL branch,
        //    (3) the two liquids are near copies
        //        (max |x_a - x_b| < SAME_LIQUID)          -> VL branch;
        //        a CANDIDATE only: the VL answer stands only if its liquid is
        //        Michelsen-TPD stable (a gap whose TPD minimum is below the
        //        stability tolerance survives); if it is not, the state is
        //        refused, never published as two copies of one liquid.
        //  The re-solved state is published (it closes the balance by
        //  construction).  An LL answer must carry no favourable vapour; an LL
        //  answer that is ONE liquid must also be below its bubble point at z
        //  (otherwise the VL branch is solved).  When the vapour test REFUTES
        //  the LL split, the answer is a real three-phase state with a small
        //  vapour: the search is re-run from the LL liquids plus the incipient
        //  vapour and published only if it passes (component balance by
        //  construction, no phase at the 1e-4 box floor, equal fugacity of
        //  every component in the three phases); otherwise it is REFUSED
        //  (converged = false), never published as converged at the floor.
        const scalar PHASE_EPS    = 1.0e-2;
        const scalar SAME_LIQUID  = 5.0e-2;
        const scalar FLOOR_FRAC   = 1.0e-3;   // 10x the box floor: a fraction below this IS the floor
        const scalar EQ_TOL       = 2.0e-3;   // max |ln f_i(phase) - ln f_i(phase')|
        scalar dLiq = 0.0;
        for (std::size_t i : act) dLiq = std::max(dLiq, std::abs(xA[i] - xB[i]));

        if (bV < PHASE_EPS && !gasAct.empty())
        {
            //  A present gas-only species lives in the vapour this demotion would
            //  discard (it would vanish from the outlets): the vapour-liquid flash
            //  answers instead, announced (review of 8b0a2df85, S2-d).
            FlashOptions sub = opts; sub.certifyLiquids = false;
            sub.phaseSet  = PhaseSet::VL;
            sub.verbosity = 0;
            FlashSolution s2 = solveCore(in, thermo, sub);
            s2.regime += " -- VLLE: the three-phase search found a vapour fraction"
                         " below 1 % with a gas-only species present; the"
                         " vapour-liquid flash answers (announced)";
            AdvisoryLog::instance().add("solver", "info", "isothermalFlash VLLE",
                "VLLE with a gas-only species and a vapour fraction below 1 %: the"
                " vapour-liquid flash answers, so the species is not lost.");
            return s2;
        }
        const bool dropVapour = bV < PHASE_EPS;
        const bool dropLiquid = !dropVapour && (bA < PHASE_EPS || bB < PHASE_EPS);
        const bool sameLiquid = !dropVapour && !dropLiquid && dLiq < SAME_LIQUID;
        if (dropVapour || dropLiquid || sameLiquid)
        {
            //  sum x gamma exp(-ln(P/Psat) - ln phi) of a liquid x; > 1 means a
            //  vapour is favourable over it.  yI: the incipient vapour.
            auto bubbleSum = [&](const sVector& x, sVector& yI) -> scalar
            {
                const auto gX = thermo.phase(pAlpha).activityCoefficients(in.T, x);
                yI.assign(n, 0.0);
                scalar sI = 0.0;
                for (std::size_t i : act)
                { yI[i] = x[i] * gX[i] * std::exp(-lnPoverPsat[i]); sI += yI[i]; }
                for (std::size_t i : act) yI[i] /= sI;
                const sVector lpI = lnPhiVap(yI);
                scalar sK = 0.0;
                for (std::size_t i : act)
                    sK += x[i] * gX[i] * std::exp(-lnPoverPsat[i] - lpI[i]);
                return sK;
            };
            auto refuse = [&](const std::string& why) -> FlashSolution
            {
                std::ostringstream m;
                m << "VLLE flash: " << why << " -- no answer is published as"
                     " one; phaseSet LL or VL asks a narrower question this feed"
                     " may answer";
                sol.regime    = m.str();
                sol.V_over_F  = 0.0;
                sol.x         = in.z;
                sol.y.assign(n, 0.0);
                sol.K.assign(n, 1.0);
                sol.converged = false;
                if (opts.verbosity >= 1) std::cerr << "WARNING: " << m.str() << ".\n";
                return sol;
            };
            //  max |ln f_i| difference between the three phases of a state
            auto eqResidual = [&](const sVector& v) -> scalar
            {
                scalar b1, b2, b3; sVector yy, xa, xb;
                if (!unpackVLLE(v, b1, b2, b3, yy, xa, xb)) return INFEAS;
                const auto gA = thermo.phase(pAlpha).activityCoefficients(in.T, xa);
                const auto gB = thermo.phase(pBeta ).activityCoefficients(in.T, xb);
                const sVector lnPhi = lnPhiVap(yy);
                scalar r = 0.0;
                for (std::size_t i : act)
                {
                    const scalar lnY = std::log(yy[i]) + lnPoverPsat[i] + lnPhi[i];
                    const scalar lnA = std::log(xa[i]) + std::log(std::max<scalar>(gA[i], 1.0e-30));
                    const scalar lnB = std::log(xb[i]) + std::log(std::max<scalar>(gB[i], 1.0e-30));
                    r = std::max(r, std::max(std::abs(lnY - lnA), std::abs(lnA - lnB)));
                }
                return r;
            };
            //  Re-run the three-phase search from an LL answer + its incipient
            //  vapour.  On success the outer (bV, bA, bB, y, xA, xB, bestG,
            //  bestConv) are the verified state.
            auto reseed = [&](const sVector& xa, const sVector& yInc,
                              scalar betaFrac) -> bool
            {
                solver::NMOptions n2 = nmo;
                n2.maxIter = 4000;
                n2.tolX    = 1.0e-10;
                n2.tolF    = 1.0e-14;
                n2.simplexInitFactor = 0.05;
                sVector bestX;
                scalar  bestR = INFEAS, bestGg = 0.0;
                for (scalar bV0 : {0.02, 0.10, 0.25})
                {
                    const scalar bL = 1.0 - bV0;
                    sVector x0 = packStart(bV0, bL * (1.0 - betaFrac), yInc, xa);
                    scalar g = INFEAS;
                    for (int rep = 0; rep < 5; ++rep)
                    {
                        auto res = solver::nelderMead(vlleObjective, x0, lo, hi, n2);
                        totalEvals += res.evaluations;
                        x0 = res.x;
                        g  = res.f;
                    }
                    const scalar r = eqResidual(x0);
                    if (r < bestR) { bestR = r; bestX = x0; bestGg = g; }
                }
                if (bestX.empty() || !(bestR < EQ_TOL)) return false;
                scalar c1, c2, c3; sVector cy, cxa, cxb;
                if (!unpackVLLE(bestX, c1, c2, c3, cy, cxa, cxb)) return false;
                if (c1 < FLOOR_FRAC || c2 < FLOOR_FRAC || c3 < FLOOR_FRAC) return false;
                bV = c1; bA = c2; bB = c3; y = cy; xA = cxa; xB = cxb;
                bestG = bestGg; bestConv = true;
                return true;
            };

            FlashOptions sub = opts; sub.certifyLiquids = false;
            sub.phaseSet  = dropVapour ? PhaseSet::LL : PhaseSet::VL;
            sub.stableLiquidVL = !dropVapour;
            sub.verbosity = 0;
            FlashSolution s2 = solveCore(in, thermo, sub);
            bool holds = false;
            const char* what = "";
            if (s2.converged)
            {
                if (dropVapour)
                {
                    sVector yI;
                    if (s2.liquidLiquid)
                    {
                        if (!(bubbleSum(s2.x, yI) > 1.0 + 1.0e-8))
                        {
                            holds = true;
                            what = "vapour below 1 % of the feed: re-solved as LL";
                        }
                        else if (reseed(s2.x, yI, s2.V_over_F))
                        {
                            what = "vapour small but favoured over the LL split:"
                                   " three-phase search re-run from it and verified";
                            if (opts.verbosity >= 1)
                                std::cerr << "[flash] VLLE: " << what << " (announced).\n";
                        }
                        else
                            return refuse("the vapour is favoured over the liquid-"
                                          "liquid split, yet the re-run three-phase"
                                          " search found no verified state (a phase"
                                          " at the search floor, or fugacities not"
                                          " equal)");
                    }
                    else
                    {
                        //  ONE liquid: below its bubble point at z, or VL.
                        if (!(bubbleSum(in.z, yI) > 1.0 + 1.0e-8))
                        {
                            holds = true;
                            what = "vapour below 1 % of the feed: re-solved as LL (one liquid)";
                        }
                        else
                        {
                            FlashOptions sv = opts; sv.certifyLiquids = false;
                            sv.phaseSet  = PhaseSet::VL;
                            sv.stableLiquidVL = true;
                            sv.verbosity = 0;
                            FlashSolution s3 = solveCore(in, thermo, sv);
                            if (s3.converged && (s3.V_over_F > 1.0 - 1.0e-12
                                || subLiquidStable(s3.x)))
                            {
                                s2 = s3;
                                holds = true;
                                what = "the one liquid is above its bubble point:"
                                       " re-solved as VL";
                            }
                            else
                                return refuse("the LL re-solve gave one liquid above"
                                              " its bubble point and the VL solve"
                                              " did not give a stable liquid");
                        }
                    }
                }
                else
                {
                    holds = s2.V_over_F > 1.0 - 1.0e-12
                         || subLiquidStable(s2.x);
                    what = dropLiquid
                        ? "one liquid below 1 % of the feed: re-solved as VL"
                        : "the two liquids are one phase: re-solved as VL";
                    if (!holds && sameLiquid)
                        return refuse("the two liquids are near copies, but the"
                                      " one-liquid VL answer is TPD-unstable");
                }
            }
            if (holds)
            {
                if (opts.verbosity >= 1)
                    std::cerr << "[flash] VLLE: " << what << " (announced).\n";
                AdvisoryLog::instance().add("solver", "info",
                    "isothermalFlash VLLE",
                    std::string("the three-phase search found ") + what
                    + "; the published state is the re-solved one.");
                s2.regime = s2.regime + " -- VLLE: " + what;
                s2.iterations = totalEvals;
                announceSubMarg(s2);
                return s2;
            }
        }

        // Genuine 3-phase
        sol.threePhase = true;
        sol.regime     = "three-phase (V + Lα + Lβ via Gibbs minimisation)";
        sol.betaVapor  = bV;
        sol.V_over_F   = bA;                  // β_α (alpha liquid fraction)
        sol.xVapor     = y;
        sol.x          = xA;
        sol.y          = xB;
        sol.K          = thermo.Kvec_phases(pAlpha, pBeta, in.T, in.P, xA, xB);
        sol.iterations = totalEvals;
        sol.residual   = bestG;
        sol.converged  = bestConv;
        return sol;
    }

    auto computeK = [&](const sVector& xA, const sVector& xB) -> sVector
    {
        if (opts.phaseSet == PhaseSet::VL)
            return thermo.Kvec(in.T, in.P, xA, xB);
        return thermo.Kvec_phases(phaseAlpha, phaseBeta,
                                  in.T, in.P, xA, xB);
    };

    // Short-circuit on phaseSet first — thermo.eos() may be null for LL.
    const bool isIdeal =
        (opts.phaseSet == PhaseSet::VL)
        && (thermo.activity().modelName() == "ideal")
        && (thermo.eos     ().modelName() == "idealGas")
        //  An associated ideal-gas vapour's K depends on y (DEV.md 4c C201).
        && !thermo.vapourAssociationPriced();
    const bool useWegstein =
        (opts.accelerator == OuterAccelerator::Wegstein) && !isIdeal;

    solver::Wegstein accel(n, opts.wegsteinQmin, opts.wegsteinQmax);

    bool   phaseTrivial = false;
    //  R-007: set when a pass met the residual test on a flat g(V) (see below)
    bool   illConditioned = false;
    bool   illBracketLost = false;
    scalar illGp = 0.0, illWidth = 0.0;
    int    outerIt      = 0;
    scalar compDelta    = 0.0;

    //  C669: THE VERDICT IS THE EQUILIBRIUM RESIDUAL, NOT THE STEP.
    //
    //  The loop below is a fixed-point iteration x -> g(x) (K refresh, then
    //  Rachford-Rice).  It used to stop on |x_next - x|2 < compositionTol.
    //  A step is the residual of the ITERATION, not of the equations: with
    //  a contraction rate lambda the distance to the fixed point is
    //  |dx| * lambda/(1 - lambda), and near a critical point lambda -> 1;
    //  Wegstein's bounded q shortens the step further.  Measured 2026-12-12
    //  (methane + ethane, Peng-Robinson, kij = 0, 295 K, 53 bar, z_CH4 =
    //  0.15): V/F 0.730568 published "converged after 6 composition
    //  iterations (|dx|2 = 6.2e-07)" against 0.794556 where the fugacities
    //  are equal.
    //
    //  So the small step (or a spent share of the budget) only ASKS the
    //  question.  The answer is read at the state that would be published
    //  -- (x_subst, y_new, V): it closes the material balance and has
    //  y_i/x_i = K_i by construction -- as
    //      r = max_i | ln K_i(x, y) - ln(y_i/x_i) |  =  max_i |d ln f_i|,
    //  and the loop is converged when r < fugacityTol.  When r is not met,
    //  the loop is finished by NEWTON ON ln K (solver::newtonND on
    //  F(u) = u - ln K(x(u), y(u)), x(u), y(u) from Rachford-Rice at
    //  K = exp u; differenced Jacobian), tried once; when that is not
    //  accepted the substitution goes on, and an exhausted budget is an
    //  UNCONVERGED flash, by name.
    bool   eqMet        = false;
    bool   newtonTried  = false;
    scalar eqResidual   = std::numeric_limits<scalar>::infinity();
    scalar eqResidualAtFirstAsk = -1.0;
    int    newtonIters  = 0;
    std::string newtonWhy;
    constexpr int stallPass = 30;   // passes before Newton is asked anyway
    //  THE RESOLUTION OF THE K FUNCTION (CLAUDE.md rule 4g: a number is
    //  judged against its own uncertainty).  A package whose K carries
    //  numerical noise (a density root or a differenced ln phi resolved to
    //  ~1e-7: PC-SAFT on flash20) cannot show a residual below that noise,
    //  by substitution or by Newton.  When the Newton stops ABOVE fugacityTol
    //  but inside `resolutionBand` times it, its best state is published as
    //  converged WITH a named warning carrying the residual reached; above
    //  the band the flash is unconverged.  Never silent.
    constexpr scalar resolutionBand = saturationVerdict::resolutionBand;   // one home
    bool   newtonStateValid  = false;
    bool   resolutionLimited = false;

    //  ---- C669: the equilibrium residual and the root of g(V) to round-off ---
    //
    //  lnKResidual: max_i |ln Kmodel_i - ln Kstate_i| over the components the
    //  feed carries.  With Kstate_i = y_i/x_i of a state and Kmodel = K(x, y)
    //  the package's own K at that state, this is max_i |ln f_i^L - ln f_i^V|:
    //  the equations the flash claims to solve, read through the ONE door every
    //  K goes through (phi-phi and gamma-phi alike).  A component nonvolatile in
    //  both (K = 0, 0) contributes nothing; one that is nonvolatile in only one
    //  of them is an infinite residual.
    auto lnKResidual = [](const sVector& z, const sVector& Kstate,
                              const sVector& Kmodel) -> scalar
    {
        scalar r = 0.0;
        for (std::size_t i = 0; i < z.size(); ++i)
        {
            if (z[i] == 0.0) continue;
            const scalar a = Kstate[i], b = Kmodel[i];
            if (a == 0.0 && b == 0.0) continue;
            if (!(a > 0.0) || !(b > 0.0) || !std::isfinite(a) || !std::isfinite(b))
                return std::numeric_limits<scalar>::infinity();
            r = std::max(r, std::abs(std::log(b) - std::log(a)));
        }
        return r;
    };

    //  rrRoot: the root of the Rachford-Rice g(V), bracketed Newton to round-off,
    //  on the NEGATIVE-FLASH window (Whitson & Michelsen 1989)
    //      1/(1 - Kmax) < V < 1/(1 - Kmin),
    //  where every x_i = z_i/(1 + V (K_i - 1)) is positive and g falls
    //  monotonically from +inf to -inf.  The Newton on ln K differences its
    //  residual, so the inner root must be a SMOOTH function of K: the outer
    //  loop's `tolerance` on |g| is not, and neither is a root confined to
    //  [0,1] at a feed that sits on its bubble or dew point (cavett01's
    //  saturated recycle liquids: a differenced probe moved g(0) from +3e-9 to
    //  -3e-9 and the residual had no value).  The caller accepts a final state
    //  only with 0 < V < 1.  false when no window exists (all K on one side of
    //  1) or g is not finite.
    auto rrRoot = [](const sVector& z, const sVector& K, scalar& V) -> bool
    {
        scalar Kmax = 0.0, Kmin = std::numeric_limits<scalar>::infinity();
        for (std::size_t i = 0; i < z.size(); ++i)
        {
            if (z[i] == 0.0) continue;
            Kmax = std::max(Kmax, K[i]);
            Kmin = std::min(Kmin, K[i]);
        }
        if (!(Kmax > 1.0) || !(Kmin < 1.0) || !std::isfinite(Kmax)) return false;
        const scalar a = 1.0 / (1.0 - Kmax), b = 1.0 / (1.0 - Kmin);
        scalar lo = a + 1.0e-12 * (b - a), hi = b - 1.0e-12 * (b - a);
        if (!(RR(z, K, lo) > 0.0) || !(RR(z, K, hi) < 0.0)) return false;
        if (!(V > lo && V < hi)) V = 0.5 * (std::max(lo, 0.0) + std::min(hi, 1.0));
        for (int it = 0; it < 200; ++it)
        {
            const scalar g = RR(z, K, V);
            if (!std::isfinite(g)) return false;
            (g > 0.0 ? lo : hi) = V;
            const scalar dg = dRR_dV(z, K, V);
            scalar Vn = (dg < 0.0) ? V - g / dg : 0.5 * (lo + hi);
            if (!(Vn > lo && Vn < hi)) Vn = 0.5 * (lo + hi);
            const bool done = std::abs(Vn - V) <= 4.0e-16 * std::max(1.0, std::abs(V));
            V = Vn;
            if (done) break;
        }
        return std::isfinite(V);
    };

    auto newtonOnLnK = [&](const sVector& Kstart, scalar Vstart,
                           sVector& Kout, scalar& Vout,
                           sVector& xo, sVector& yo, scalar& resOut) -> bool
    {
        std::vector<std::size_t> act;
        for (std::size_t i = 0; i < n; ++i)
            if (in.z[i] > 0.0 && Kstart[i] > 0.0 && std::isfinite(Kstart[i]))
                act.push_back(i);
        if (act.empty()) { newtonWhy = "no volatile component"; return false; }
        sVector Kw = Kstart;
        scalar  Vw = Vstart;
        auto state = [&](const sVector& u, scalar& V, sVector& xs, sVector& ys) -> bool
        {
            for (std::size_t k = 0; k < act.size(); ++k)
            {
                Kw[act[k]] = std::exp(u[k]);
                if (!std::isfinite(Kw[act[k]])) return false;
            }
            V = Vw;
            if (!rrRoot(in.z, Kw, V)) return false;
            xs.assign(n, 0.0); ys.assign(n, 0.0);
            for (std::size_t i = 0; i < n; ++i)
            {
                if (in.z[i] == 0.0) continue;
                xs[i] = in.z[i] / (1.0 + V * (Kw[i] - 1.0));
                ys[i] = Kw[i] * xs[i];
            }
            return true;
        };
        const scalar nan = std::numeric_limits<scalar>::quiet_NaN();
        auto F = [&](const sVector& u) -> sVector
        {
            sVector f(u.size(), nan), xs, ys;
            scalar  V = 0.5;
            if (!state(u, V, xs, ys)) return f;
            const sVector Km = computeK(xs, ys);
            for (std::size_t k = 0; k < act.size(); ++k)
            {
                const scalar km = Km[act[k]];
                if (km > 0.0 && std::isfinite(km)) f[k] = u[k] - std::log(km);
            }
            return f;
        };
        sVector u0(act.size());
        for (std::size_t k = 0; k < act.size(); ++k) u0[k] = std::log(Kstart[act[k]]);
        solver::NDOptions no;
        no.tolerance = 0.1 * opts.fugacityTol;
        no.maxIter   = 40;
        solver::NDResult nr;
        try { nr = solver::newtonND(F, u0, no); }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();
            newtonWhy = e.what();
            return false;
        }
        newtonIters += nr.iterations;
        if (nr.x.size() != act.size())
        { newtonWhy = "no iterate returned"; return false; }
        scalar V = 0.5;
        if (!state(nr.x, V, xo, yo) || !(V > 0.0 && V < 1.0))
        { newtonWhy = "its last iterate has no Rachford-Rice root inside 0 < V/F < 1"; return false; }
        Vw = V;
        resOut = lnKResidual(in.z, Kw, computeK(xo, yo));
        Kout = Kw; Vout = V;
        newtonStateValid = true;
        if (!(resOut < opts.fugacityTol))
        {
            std::ostringstream m;
            m << "it stopped at max|d ln f| = " << std::scientific
              << std::setprecision(2) << resOut
              << (nr.stopReason.empty() ? "" : " (" + nr.stopReason + ")");
            newtonWhy = m.str();
            return false;
        }
        return true;
    };

    // The outer-loop table header prints LAZILY, right before its first row:
    // the K-value block, the phase test and the outer-0 Rachford-Rice table
    // all print between here and that row, so an up-front header would sit
    // orphaned from the rows it labels.
    bool outerHeaderPrinted = false;

    //  ---- C776 S3b: ONE VOLATILE COMPONENT, ONE EQUATION ---------------------
    //
    //  Taken ONLY where the loop below has failed (the package refused one of
    //  its trial states; or it fell back to one liquid `maxPhaseTests` times
    //  while the phase test said a split exists; or its budget ran out), so
    //  every case the loop already solves keeps its path and its numbers.  With
    //  exactly one volatile component the split is one scalar equation in the
    //  liquid composition, solved by a bracket from the feed that never asks
    //  the package for a state outside what it accepts
    //  (unitOperations/flash/SingleVolatileSplit.H).  0: not this route (the
    //  caller's own failure stands, unchanged); 1: found, `sol` is the split;
    //  2: the root lies beyond the package's edge -- `sol` is published NOT
    //  converged with the package's sentence, never a crash, never silent.
    auto singleVolatileRoute = [&](const std::string& failure) -> int
    {
        if (opts.phaseSet != PhaseSet::VL) return 0;
        sVector Kfeed;
        try { Kfeed = computeK(in.z, in.z); }
        catch (const std::exception&) { return 0; }
        const auto r = singleVolatile::solve(
            in.z, Kfeed,
            [&](const sVector& xs, const sVector& ys) { return computeK(xs, ys); },
            0.1 * opts.fugacityTol);
        if (r.outcome == singleVolatile::Outcome::notEligible
            || r.outcome == singleVolatile::Outcome::notBoiling)
            return 0;
        const std::string vname = thermo.comp(r.v).name();
        std::ostringstream head;
        head << "flash: one volatile component (" << vname << "): the"
                " composition loop failed (" << failure << "); the split is"
                " solved as ONE equation in the liquid composition, the bubble"
                " condition K_" << vname << " x_" << vname << " = 1 at the"
                " flash's T and P with a pure " << vname << " vapour, by a"
                " bracket from the feed";
        if (r.outcome == singleVolatile::Outcome::found)
        {
            sol.x = r.x; sol.y = r.y; sol.K = r.K;
            x = r.x; y = r.y;
            sol.V_over_F  = r.V;
            sol.regime    = "two-phase";
            sol.converged = true;
            sol.iterations += r.evaluations;
            sol.residual  = std::abs(RR(in.z, sol.K, r.V));
            sol.liquidLiquid = false;
            eqResidual = r.residual;
            eqMet = true;
            phaseTrivial = false;
            illConditioned = false;
            sol.equilibriumResidual = eqResidual;
            AdvisoryLog::instance().add("solver", "info",
                "flash one-volatile route", head.str());
            if (opts.verbosity >= 1)
            {
                const auto f0 = std::cout.flags();
                const auto p0 = std::cout.precision();
                std::cout << "\n  [flash] " << head.str() << ": x_" << vname
                          << " = " << std::fixed << std::setprecision(10) << r.s
                          << ", V/F = " << r.V << " in " << r.evaluations
                          << " K evaluations (" << r.refused << " refused by the"
                          " package), max|d ln f| = " << std::scientific
                          << std::setprecision(3) << r.residual << std::fixed
                          << std::setprecision(2) << " (T = " << in.T
                          << " K, P = " << in.P << " Pa).\n";
                std::cout.flags(f0);
                std::cout.precision(p0);
            }
            return 1;
        }
        //  The edge.
        std::ostringstream m;
        m << head.str() << ", and the root lies beyond the states the package"
             " accepts: the last accepted liquid has x_" << vname << " = "
          << std::fixed << std::setprecision(10) << r.s << " and is still above its bubble"
             " point; the package refused the next trial (" << r.refusal
          << ")";
        sol.regime    = m.str();
        sol.converged = false;
        sol.aboveAcceptedStates = r.boilingAtEdge;
        sol.V_over_F  = 0.0;
        sol.x = in.z; sol.y = in.z;
        AdvisoryLog::instance().add("solver", "warning",
            "flash one-volatile route at the package's edge", m.str());
        if (opts.verbosity >= 1)
        {
            const auto f0 = std::cout.flags();
            const auto p0 = std::cout.precision();
            std::cout << "\n  [flash] " << m.str() << " (T = " << std::fixed
                      << std::setprecision(2) << in.T << " K, P = " << in.P
                      << " Pa).\n";
            std::cout.flags(f0);
            std::cout.precision(p0);
        }
        return 2;
    };
    int singleVolatileTaken = 0;

    int phaseTests = 0;                     // overturned single-phase verdicts
    constexpr int maxPhaseTests = 3;
    //  The loop runs inside a try: a trial state the package refuses is
    //  handed to the one-volatile route (above); when that route does not
    //  apply the refusal propagates exactly as before.  Body not re-indented.
    try
    {
    for (outerIt = 0; outerIt < opts.maxOuterIter; ++outerIt)
    {
        sol.K = computeK(x, y);

        // TRIVIAL-K SEED (phi-phi near-critical; Stryjek points exposed it).
        // At the UNSPLIT first iteration (x = y = z) a single-root cubic gives
        // K_i = phi_L/phi_V = 1 identically, the Rachford-Rice gate reads
        // g(0) = g(1) = 0 and declares a fake single phase inside a measured
        // two-phase region.  A trivial K is USELESS in any world, so seed the
        // FIRST iteration with the Wilson (1968) estimate
        //     K_i = (Pc_i/P) exp[5.373 (1+omega_i)(1 - Tc_i/T)]
        // to break the symmetry -- the next iteration re-evaluates the REAL
        // K(x,y) on the split.  gamma-phi/Henry K's are never all-1 (Psat/P,
        // H/P), so this fires ONLY on the phi-phi single-root pathology.
        // (The seed lives HERE, in the flash's initialisation -- an earlier
        // attempt inside Kvec corrupted the Gibbs phase comparison.)
        if (outerIt == 0)
        {
            bool trivial = true;
            for (std::size_t i = 0; i < n; ++i)
                if (std::abs(sol.K[i] - 1.0) > 1.0e-9) { trivial = false; break; }
            if (trivial)
            {
                for (std::size_t i = 0; i < n; ++i)
                {
                    const auto& c = thermo.comp(i);
                    if (c.Tc() > 0.0 && c.Pc() > 0.0)
                        sol.K[i] = (c.Pc() * 1.0e5 / in.P)
                                 * std::exp(5.373 * (1.0 + c.omega())
                                            * (1.0 - c.Tc() / in.T));
                }
                if (opts.verbosity >= 2)
                    std::cout << "  trivial K at the unsplit feed "
                                 "(single-root cubic) -- seeding iteration 0 "
                                 "with the Wilson correlation.\n";
            }
        }

        // ---- Phase test on current K's --------------------------------
        //  A component the feed carries NONE of is skipped (see `RR`): its
        //  term is 0 where defined and 0/0 = NaN for a nonvolatile (K = 0)
        //  in g(V=1), which used to make a superheated evaporator chest
        //  (water + zero sucrose) unclassifiable.
        scalar g_at_0 = 0.0, g_at_1 = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (in.z[i] == 0.0) continue;
            g_at_0 += in.z[i] * (sol.K[i] - 1.0);
            g_at_1 += in.z[i] * (sol.K[i] - 1.0) / sol.K[i];
        }

        if (outerIt == 0 && opts.verbosity >= 3)
        {
            // The header prints in the framing the K-value ACTUALLY uses.
            // phi-phi world: K = phi_L/phi_V from the same cubic -- gamma and
            // Psat play NO part, so neither is shown.  gamma-phi world: the
            // classic gamma*Psat/(phi*P) header, except a declared Henry
            // solute whose K comes from H(T), not Psat -- name its pair file.
            const bool phiPhi = (opts.phaseSet == PhaseSet::VL)
                             && (thermo.vleWorld() == "phiPhi");
            if (phiPhi)
            {
                std::cout << "K-values  (K = φ_L/φ_V, "
                          << thermo.eos().modelName()
                          << " both phases,  evaluated at x = y = z initially):\n";
                for (std::size_t i = 0; i < n; ++i)
                    std::cout << "  " << std::left << std::setw(12)
                              << thermo.comp(i).name()
                              << "    K = " << sol.K[i] << "\n";
            }
            else
            {
            const std::string gammaModel = thermo.activity().modelName();
            const std::string phiModel   = (opts.phaseSet == PhaseSet::VL)
                ? thermo.eos().modelName() : std::string("LL-mode");
            std::cout << "K-values  (γ = " << gammaModel
                      << ",  φ = " << phiModel
                      << ",  evaluated at x = z initially):\n";
            for (std::size_t i = 0; i < n; ++i)
            {
                std::cout << "  " << std::left << std::setw(12)
                          << thermo.comp(i).name();
                if (thermo.isMixedHenrySolute(i))          // C729 S2
                {
                    std::cout << "  K from H_mix over "
                              << thermo.mixedHenry()->solventList()
                              << " (mixed-solvent Henry group)";
                }
                else if (thermo.isHenrySolute(i))
                {
                    std::cout << "  K from Henry pair parameters/Henry/"
                              << thermo.comp(i).name() << "-"
                              << thermo.solventName() << ".dat";
                }
                else if (thermo.hasSaturationCurve(i))
                {
                    scalar Psat = thermo.Psat(i, in.T);
                    std::cout << "  Psat = " << std::fixed << std::setprecision(4)
                              << (Psat * 1.0e-5) << " bar";
                }
                else if (thermo.comp(i).isGasOnly())        // C458
                {
                    std::cout << "  gas-only (non-condensable)   ";
                }
                else
                {
                    std::cout << "  Psat = (nonvolatile)         ";
                }
                std::cout << "    K = " << sol.K[i] << "\n";
            }
            }
            std::cout << "\nPhase test:\n"
                      << "  g(V=0) = " << std::scientific
                      << std::setprecision(4) << g_at_0
                      << "    g(V=1) = " << g_at_1 << "\n\n";
        }

        //  ---- THE INCIPIENT PHASE, ITERATED (DEV.md 4c C110, G7) ---------
        //
        //  The test above evaluates every K at x = y = z: the would-be
        //  vapour's fugacity at the LIQUID's composition (and, the mirror,
        //  the would-be liquid's activity at the VAPOUR's).  Where K depends
        //  on the trial phase that is not the question.  ammonia02's let-down
        //  liquid (NH3 with dissolved H2, N2, Ar, 250 K) read as SUBCOOLED
        //  down to 16.7 bar against the 20 bar bubble pressure of the drum it
        //  left, because SRK was asked for the vapour root of a dense NH3
        //  liquid; the vapour that forms is rich in the dissolved gases.
        //
        //  So on the FIRST iteration, and only where the x = y = z test says
        //  "single phase", the single-phase verdict must survive the trial
        //  phase iterated to its own composition (`incipientPhase`, the one
        //  home BubblePoint::pressure also reads, so the bubble pressure and
        //  this test cannot disagree).  The test can only turn a
        //  single-phase verdict into a split -- never the reverse -- and in
        //  an ideal world (K independent of composition) it is not run.  A
        //  sum within the flash's own tolerance of 1 is ON the saturation
        //  curve, which the single-phase verdict already describes.
        bool liquidVerdict = (g_at_0 <= 0.0);
        bool vapourVerdict = (!liquidVerdict && g_at_1 >= 0.0);
        //  C1002: the test runs on WHATEVER pass collapses to one phase, not on
        //  the first one alone.  A first pass that read "two-phase" and a later
        //  one whose trial liquid crossed the miscibility gap gave g(V=1) >= 0 at
        //  a composition that is no equilibrium, and one vapour of the feed's
        //  composition was published untested (water + benzene, 0.4 K above the
        //  three-phase temperature).  `maxPhaseTests` bounds the restarts; a feed
        //  that still collapses while its incipient phase says S > 1 is refused.
        if (opts.phaseSet == PhaseSet::VL && !isIdeal
            && (liquidVerdict || vapourVerdict))
        {
            const bool saidVapour = vapourVerdict;
            //  The seed is the package's IDEAL K (Psat/P, or H/P for a Henry
            //  solute), never the x = y = z one; in a phi-phi world the
            //  Wilson estimate the trivial-K seed above uses.  A component
            //  either seed cannot price keeps the K already computed.
            sVector K0 = sol.K;
            if (thermo.vleWorld() == "phiPhi")
            {
                for (std::size_t i = 0; i < n; ++i)
                {
                    const auto& c = thermo.comp(i);
                    if (c.Tc() > 0.0 && c.Pc() > 0.0)
                        K0[i] = (c.Pc() * 1.0e5 / in.P)
                              * std::exp(5.373 * (1.0 + c.omega())
                                         * (1.0 - c.Tc() / in.T));
                }
            }
            else
            {
                try
                {
                    const sVector Kr = thermo.Kvec_Raoult(in.T, in.P, &in.z);
                    for (std::size_t i = 0; i < n; ++i)
                        if (std::isfinite(Kr[i]) && Kr[i] > 0.0) K0[i] = Kr[i];
                }
                catch (const std::exception&) { rethrowHardRefusal(); /* keep sol.K as the seed */ }
            }
            const scalar band = opts.tolerance;
            bool    splitL = false, splitV = false;
            sVector yTrial = in.z, xTrial = in.z;
            sVector KL, KV;
            if (liquidVerdict)
            {
                const auto r = incipientPhase::vapour(thermo, in.T, in.P,
                                                      in.z, K0);
                if (opts.verbosity >= 3)
                    std::cout << "  incipient vapour iterated to its own"
                                 " composition: sum K z = "
                              << std::setprecision(10) << r.S << " ("
                              << r.iterations << " iterations)\n";
                if (r.S > 1.0 + band && std::isfinite(r.S))
                {
                    splitL = true; yTrial = r.trial; KL = r.K;
                    liquidVerdict = false;
                    //  Below its bubble pressure the feed may still be
                    //  above its dew pressure: ask the mirror question.
                    vapourVerdict = true;
                }
            }
            if (vapourVerdict)
            {
                const auto r = incipientPhase::liquidFromEveryCorner(
                    thermo, in.T, in.P, in.z, K0);
                if (opts.verbosity >= 3)
                    std::cout << "  incipient liquid iterated to its own"
                                 " composition: sum z / K = "
                              << std::setprecision(10) << r.S << " ("
                              << r.iterations << " iterations)\n";
                if (std::isfinite(r.S) && r.S > 1.0 + band && !r.K.empty())
                {
                    splitV = true; xTrial = r.trial; KV = r.K;
                    vapourVerdict = false;
                }
                else if (!std::isfinite(r.S) && splitL)
                {
                    //  S = +inf: a present component has K = 0 (a
                    //  nonvolatile), so no vapour-only state exists and the
                    //  liquid split found above stands; `r.K` is EMPTY here
                    //  and must not seed anything.
                    vapourVerdict = false;
                }
            }
            if ((splitL || splitV) && ++phaseTests > maxPhaseTests)
            {
                singleVolatileTaken = singleVolatileRoute(
                    "it fell to one " + std::string(saidVapour ? "vapour" : "liquid")
                    + " " + std::to_string(phaseTests) + " times while the"
                    " incipient phase said a split exists");
                if (singleVolatileTaken == 1) break;
                if (singleVolatileTaken == 2) return sol;
                sol.regime = std::string("the iteration fell to one ")
                    + (saidVapour ? "vapour" : "liquid") + " "
                    + std::to_string(phaseTests) + " times, and that phase is"
                    " unstable (its incipient phase lowers the Gibbs energy):"
                    " the split exists and was not found";
                sol.converged = false;
                sol.V_over_F  = saidVapour ? 1.0 : 0.0;
                sol.x = in.z; sol.y = in.z;
                AdvisoryLog::instance().add("solver", "warning",
                    "flash single phase refused", "flash: " + sol.regime);
                if (opts.verbosity >= 1)
                    std::cout << "\n  [flash] " << sol.regime << " (T = " << in.T
                              << " K, P = " << in.P << " Pa).\n";
                return sol;
            }
            if (splitL || splitV)
            {
                if (outerIt > 0) accel = solver::Wegstein(n, opts.wegsteinQmin, opts.wegsteinQmax);
                if (splitL && splitV) sol.K = computeK(xTrial, yTrial);
                else                  sol.K = splitL ? KL : KV;
                x = xTrial;
                y = yTrial;
                g_at_0 = 0.0; g_at_1 = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                {
                    if (in.z[i] == 0.0) continue;
                    g_at_0 += in.z[i] * (sol.K[i] - 1.0);
                    g_at_1 += in.z[i] * (sol.K[i] - 1.0) / sol.K[i];
                }
                if (opts.verbosity >= 3)
                    std::cout << "  the x = y = z test's single-phase verdict"
                                 " is overturned: the "
                              << (splitL ? "liquid" : "vapour")
                              << " is unstable; the split starts from the"
                                 " incipient phase (g(V=0) = "
                              << std::scientific << std::setprecision(4)
                              << g_at_0 << ", g(V=1) = " << g_at_1 << ")\n\n";
            }
        }

        if (liquidVerdict)
        {
            if (opts.vlNonsmooth)
            {
                const auto ns = solveNonsmoothVL(in.z, sol.K, 0.5, opts.tolerance, opts.maxIter);
                sol.iterations += ns.iterations;
                if (opts.verbosity >= 3)
                    std::cout << "  nonsmooth mid{a, -g, a-1}: alpha = " << ns.alpha
                              << " (" << ns.iterations << " iterations)\n";
            }
            //  C458: never reached with a gas-only species above its trace
            //  (z > 1/kNoLiquidK makes g(V=0) > 0); a condensate holding
            //  only the cap's own trace is a liquid (ThermoPackage::
            //  refuseGasOnlyWithoutVapour says why).
            sol.regime    = "subcooled liquid";
            sol.V_over_F  = 0.0;
            sol.x         = in.z;
            sol.y.assign(n, 0.0);
            sol.converged = true;
            phaseTrivial  = true;
            break;
        }
        if (vapourVerdict)
        {
            if (opts.vlNonsmooth)
            {
                const auto ns = solveNonsmoothVL(in.z, sol.K, 0.5, opts.tolerance, opts.maxIter);
                sol.iterations += ns.iterations;
                if (opts.verbosity >= 3)
                    std::cout << "  nonsmooth mid{a, -g, a-1}: alpha = " << ns.alpha
                              << " (" << ns.iterations << " iterations)\n";
            }
            sol.regime    = "superheated vapor";
            sol.V_over_F  = 1.0;
            sol.y         = in.z;
            sol.x.assign(n, 0.0);
            sol.converged = true;
            phaseTrivial  = true;
            break;
        }

        sol.regime = "two-phase";

        // ---- Inner Newton-Raphson on Rachford-Rice --------------------
        solver::NROptions nro;
        nro.tolerance = opts.tolerance;
        nro.maxIter   = opts.maxIter;
        nro.lower     = 0.0;
        nro.upper     = 1.0;
        nro.bracket   = true;

        const bool showInner = (opts.verbosity >= 4)
                            || (opts.verbosity >= 3 && outerIt == 0);
        if (showInner)
        {
            std::cout << "  [outer " << outerIt
                      << "] Rachford-Rice Newton (inner):\n"
                      << "    it          V           g(V)         dg/dV"
                      << "         ΔV\n"
                      << "    ----  -----------  -------------  -------------"
                      << "  -------------\n";
            nro.onIter = [&](const solver::NRTrace& tr)
            {
                std::cout << "    " << std::setw(4) << tr.iteration
                          << "  " << std::fixed << std::setprecision(8)
                          << std::setw(11) << tr.x
                          << "  " << std::scientific << std::setprecision(5)
                          << std::setw(13) << tr.f
                          << "  " << std::setw(13) << tr.dfdx
                          << "  " << std::setw(13) << tr.dx << "\n";
            };
        }
        auto fres = [&](scalar V) { return RR    (in.z, sol.K, V); };
        auto dres = [&](scalar V) { return dRR_dV(in.z, sol.K, V); };

        scalar V0 = (outerIt == 0) ? 0.5 : sol.V_over_F;
        solver::NRResult r;
        if (opts.vlNonsmooth)
        {
            //  C550 S5: Watson eq. 4.26 in place of the bracketed Newton.
            const auto ns = solveNonsmoothVL(in.z, sol.K, V0, opts.tolerance,
                                             opts.maxIter);
            r.x = ns.alpha; r.iterations = ns.iterations;
            r.residual = ns.residual; r.converged = ns.converged;
            if (showInner)
                std::cout << "    nonsmooth mid{a, -g, a-1}: alpha = "
                          << std::fixed << std::setprecision(10) << ns.alpha
                          << ", |F| = " << std::scientific << ns.residual
                          << ", " << ns.iterations << " iterations\n";
        }
        else
            r = solver::newton1D(fres, dres, V0, nro);
        //  The one equation also decides the boundary regimes: a root AT the
        //  end of [0,1] is a single phase (Watson eq. 4.26, the other two
        //  cases), named as the pre-test names it.
        if (opts.vlNonsmooth && r.converged && (r.x == 0.0 || r.x == 1.0))
        {
            const bool liq = (r.x == 0.0);
            sol.regime    = liq ? "subcooled liquid" : "superheated vapor";
            sol.V_over_F  = r.x;
            sol.iterations += r.iterations;
            sol.residual  = r.residual;
            sol.converged = true;
            if (liq) { sol.x = in.z; sol.y.assign(n, 0.0); }
            else     { sol.y = in.z; sol.x.assign(n, 0.0); }
            phaseTrivial = true;
            break;
        }

        //  CONVERGENCE ON V, NOT ONLY ON g (external review R-007, DEV.md 4c
        //  C467; the architect's ruling after the first review).  The residual
        //  test |g| < tolerance bounds g, and V/F only through the slope:
        //  the Newton step dV = g/g' at the accepted V is what says how far
        //  the root can be.  Where g(V) is nearly flat (a nearly pure feed;
        //  K all close to 1, i.e. a close boiler or a near-azeotrope) the
        //  seed V = 0.5 passes the residual test with dV of order one, and
        //  V/F = 0.5 was published as converged against a root of 0.275.
        //  So: when |dV| > vTol the root is located by bisection of g on
        //  [0,1] (g falls from g(0) > 0 to g(1) < 0; no slope needed) until
        //  it is fixed to machine resolution.  A NAMED advisory is raised
        //  ONLY when the V the residual test accepted differs from the
        //  located root by more than illMoveTol: that is the defect class,
        //  and it never fires on a well-solved close boiler, whose Newton
        //  root already is the located root.
        constexpr scalar vTol       = 1.0e-10;
        constexpr scalar illMoveTol = 1.0e-6;
        scalar Vroot = r.x;
        int    extraIters = 0;
        bool   bracketLost = false;
        illConditioned = false;   // per outer pass: describes the published state
        if (r.converged)
        {
            const scalar gp = std::abs(dres(r.x));
            const scalar dV = (gp > 0.0) ? std::abs(fres(r.x)) / gp
                                         : std::numeric_limits<scalar>::infinity();
            if (dV > vTol)
            {
                scalar lo = 0.0, hi = 1.0;
                const scalar glo = fres(lo), ghi = fres(hi);
                if (glo > 0.0 && ghi < 0.0)
                {
                    for (int bi = 0; bi < 200; ++bi)
                    {
                        const scalar mid = 0.5 * (lo + hi);
                        (fres(mid) > 0.0 ? lo : hi) = mid;
                        ++extraIters;
                    }
                    Vroot = 0.5 * (lo + hi);
                }
                else
                    bracketLost = true;
                if (std::abs(Vroot - r.x) > illMoveTol || (bracketLost && dV > illMoveTol))
                {
                    illConditioned = true;
                    illBracketLost = bracketLost;
                    const scalar gpRoot = std::abs(dres(Vroot));
                    illGp    = gpRoot;
                    illWidth = (gpRoot > 0.0) ? opts.tolerance / gpRoot
                                              : std::numeric_limits<scalar>::infinity();
                }
            }
        }

        sol.V_over_F   = Vroot;
        sol.iterations += r.iterations + extraIters;   // CUMULATIVE across outer passes (pass-4: 14-vs-1 confusion)
        sol.residual   = (Vroot == r.x) ? r.residual : std::abs(fres(Vroot));
        sol.converged  = r.converged && !(bracketLost && illConditioned);

        // ---- g(x) = direct-substitution image of current x -------------
        sVector x_subst(n), y_new(n);
        for (std::size_t i = 0; i < n; ++i)
        {
            if (in.z[i] == 0.0) { x_subst[i] = 0.0; y_new[i] = 0.0; continue; }
            x_subst[i] = in.z[i] / (1.0 + sol.V_over_F * (sol.K[i] - 1.0));
            y_new[i]   = sol.K[i] * x_subst[i];
        }

        // ---- Wegstein acceleration on x ------------------------------
        sVector x_next = useWegstein
            ? accel.step(x, x_subst)
          : x_subst;

        // Normalise (Wegstein may push slightly off the simplex)
        scalar s = 0.0;
        for (auto v : x_next) s += v;
        if (s > 0.0)
            for (auto& v : x_next) v /= s;

        // |Δx|_2 between iterates (convergence metric)
        scalar dsum = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar d = x_next[i] - x[i];
            dsum += d*d;
        }
        compDelta = std::sqrt(dsum);
        if (opts.residualSink) opts.residualSink(compDelta);

        if (opts.verbosity >= 3 && !isIdeal)
        {
            if (!outerHeaderPrinted)
            {
                std::cout << "Composition outer loop  ["
                          << (useWegstein ? "Wegstein-accelerated"
                                          : "direct substitution")
                          << "]:\n"
                          << "   it     |Δx|2         γ_1         γ_2";
                for (std::size_t i = 2; i < n; ++i)
                    std::cout << "         γ_" << (i+1);
                std::cout << (useWegstein ? "         q_1        q_2" : "")
                          << "\n"
                          << "  ----  -----------  ----------  ----------"
                          << (useWegstein ? "  ----------  ---------" : "")
                          << "\n";
                outerHeaderPrinted = true;
            }
            auto gam = thermo.activity().gamma(in.T, x_next);
            std::cout << "  " << std::setw(4) << outerIt
                      << "  " << std::scientific << std::setprecision(3)
                      << std::setw(11) << compDelta;
            std::cout << std::fixed << std::setprecision(5);
            for (std::size_t i = 0; i < n; ++i)
                std::cout << "  " << std::setw(10) << gam[i];
            if (useWegstein && accel.callCount() >= 2)
            {
                std::cout << std::fixed << std::setprecision(3);
                for (std::size_t i = 0; i < std::min<std::size_t>(n, 2); ++i)
                    std::cout << "  " << std::setw(10) << accel.lastQ()[i];
            }
            std::cout << "\n";
        }

        const bool smallStep = compDelta < opts.compositionTol;
        if (isIdeal)
        {
            //  K does not depend on composition: the Rachford-Rice state IS
            //  the equilibrium at these K, residual 0 by construction.
            x = x_next; y = y_new;
            sol.x = x;  sol.y = y;
            if (smallStep) { eqMet = true; eqResidual = 0.0; break; }
            continue;
        }

        const bool lastPass = (outerIt + 1 == opts.maxOuterIter);
        const bool stalled  = (outerIt + 1 >= stallPass) && !newtonTried;
        if (smallStep || lastPass || stalled)
        {
            //  The question, at the state that would be published.
            const sVector Kchk = computeK(x_subst, y_new);
            eqResidual = lnKResidual(in.z, sol.K, Kchk);
            if (eqResidualAtFirstAsk < 0.0) eqResidualAtFirstAsk = eqResidual;
            if (eqResidual < opts.fugacityTol && sol.converged)
            {
                x = x_subst; y = y_new;
                sol.x = x;   sol.y = y;
                eqMet = true;
                break;
            }
            if (!newtonTried && sol.converged && std::isfinite(eqResidual))
            {
                newtonTried = true;
                sVector Kn, xn, yn;
                scalar  Vn = sol.V_over_F, rn = eqResidual;
                //  One substitution step is already paid for: start at Kchk.
                newtonStateValid = false;
                bool met = newtonOnLnK(Kchk, sol.V_over_F, Kn, Vn, xn, yn, rn);
                //  C1002: a substitution that wanders inside a miscibility gap
                //  leaves Newton no useful start.  The incipient liquids of the
                //  feed's vapour, one per component, are tried in turn.
                if (!met && opts.phaseSet == PhaseSet::VL)
                {
                    const std::string why = newtonWhy;
                    for (const auto& c : incipientPhase::liquidCorners(
                             thermo, in.T, in.P, in.z))
                    {
                        if (!(c.S > 1.0)) continue;
                        sVector Kc, xc, yc;
                        scalar  Vc = 0.5, rc = eqResidual;
                        if (!newtonOnLnK(c.K, 0.5, Kc, Vc, xc, yc, rc)) continue;
                        met = true;
                        Kn = Kc; Vn = Vc; xn = xc; yn = yc; rn = rc;
                        break;
                    }
                    if (!met) newtonWhy = why;
                }
                if (!met && newtonStateValid
                    && rn < resolutionBand * opts.fugacityTol && rn < eqResidual)
                    resolutionLimited = true;
                if (met || resolutionLimited)
                {
                    sol.K = Kn; sol.V_over_F = Vn;
                    x = xn; y = yn;
                    sol.x = x; sol.y = y;
                    sol.residual  = std::abs(RR(in.z, sol.K, Vn));
                    sol.converged = true;
                    illConditioned = false;    // V is the root to round-off
                    eqResidual = rn;
                    eqMet = true;
                    break;
                }
                if (opts.verbosity >= 3)
                    std::cout << "  Newton on ln K was not accepted ("
                              << newtonWhy << "); the substitution goes on.\n";
            }
            //  Go on by plain substitution from the consistent state.
            x = x_subst; y = y_new;
            sol.x = x;   sol.y = y;
            continue;
        }

        x = x_next; y = y_new;
        sol.x = x;
        sol.y = y;
    }
    }
    catch (const std::exception& e)
    {
        singleVolatileTaken = singleVolatileRoute(
            std::string("the package refused one of its trial states: ") + e.what());
        if (singleVolatileTaken == 0) throw;
        if (singleVolatileTaken == 2) return sol;
    }
    if (singleVolatileTaken == 0 && !phaseTrivial && !eqMet)
    {
        std::ostringstream why;
        why << "its " << opts.maxOuterIter << " passes ended at max|d ln f| = "
            << std::scientific << std::setprecision(3) << eqResidual;
        singleVolatileTaken = singleVolatileRoute(why.str());
        if (singleVolatileTaken == 2) return sol;
    }
    sol.equilibriumResidual = phaseTrivial ? 0.0 : eqResidual;
    if (resolutionLimited)
    {
        const std::string general =
            "flash: the equilibrium residual max|d ln f| could not be brought"
            " under fugacityTol by substitution or by Newton on ln K; it"
            " stopped inside the declared band above it, which is the"
            " numerical resolution of this package's K-values.  The state is"
            " published as converged at the residual reached (printed in the"
            " unit's log)";
        const bool isNew = AdvisoryLog::instance().add(
            "solver", "warning", "flash equilibrium at the K-function's resolution",
            general);
        if (isNew && opts.verbosity >= 1)
            std::cout << "\n  [flash] " << general << ": first at T = " << in.T
                      << " K, P = " << in.P << " Pa, max|d ln f| = "
                      << std::scientific << std::setprecision(2) << eqResidual
                      << " against fugacityTol " << opts.fugacityTol
                      << " (band " << std::fixed << std::setprecision(0)
                      << resolutionBand << "x; " << newtonWhy << ").\n";
    }
    sol.newtonLnKIterations = newtonIters;

    //  AN EXHAUSTED OUTER LOOP IS NOT A CONVERGED FLASH (DEV.md 4c C131,
    //  family a).  `sol.converged` above is the INNER Rachford-Rice verdict on
    //  the LAST K-values; the equilibrium the flash claims is the OUTER loop's
    //  fixed point, which is reached only when |dx| falls below the declared
    //  compositionTol.  The loop used to fall out at maxOuterIter with the
    //  inner verdict standing and print "converged after N iterations": on
    //  flash02 with `maxOuterIter 1;` it published V/F 0.890 against the
    //  converged 0.798, "Converged: yes", exit 0.
    //  C669: and "reached" is read on the equilibrium residual of the
    //  published state (fugacityTol), never on the step |dx| (see the note
    //  at the loop's head).
    if (illConditioned && !phaseTrivial)
    {
        //  The recorded advisory carries NO per-call number (T, P, V/F, |g'|
        //  change on every inner solve of an adiabatic loop, and the log
        //  dedups on the exact message); the detailed line is printed once,
        //  when the advisory is new.
        const std::string cause =
            "flash: the Rachford-Rice function g(V) is nearly flat (a nearly"
            " pure feed, or K-values all close to 1: a close boiler or a"
            " near-azeotrope), so the residual test |g| < tolerance accepted a"
            " vapour fraction that is not the root; ";
        const std::string general = illBracketLost
            ? cause + "g(0) and g(1) do not bracket a root, so V/F could not be"
                      " located and the flash is published UNCONVERGED"
            : cause + "V/F was located by bisection of g(V) alone";
        const bool isNew = AdvisoryLog::instance().add(
            "solver", "warning", "flash Rachford-Rice ill-conditioned", general);
        if (isNew && opts.verbosity >= 1)
        {
            std::ostringstream msg;
            msg << std::scientific << std::setprecision(2)
                << "first at T = " << in.T << " K, P = " << in.P
                << " Pa: |dg/dV| = " << illGp << " at the published state, so the"
                   " declared tolerance " << opts.tolerance
                << " alone fixes V/F only to +-" << illWidth;
            std::cout << "\n  [flash] " << general << " (" << msg.str() << ").\n";
        }
    }

    const bool outerExhausted = !phaseTrivial && !eqMet;
    if (outerExhausted)
    {
        sol.converged = false;
        std::ostringstream msg;
        msg << "flash: the composition outer loop did NOT converge in "
            << opts.maxOuterIter << " iteration(s) at T = " << in.T
            << " K, P = " << in.P << " Pa (equilibrium residual max|d ln f| = "
            << std::scientific << std::setprecision(3) << eqResidual
            << " against fugacityTol " << opts.fugacityTol
            << "; last |dx|2 = " << compDelta << " against compositionTol "
            << opts.compositionTol
            << (newtonTried ? "; Newton on ln K was tried and not accepted: " + newtonWhy
                            : std::string())
            << "); the phase split published is the"
               " last iterate, not an equilibrium";
        AdvisoryLog::instance().add("solver", "warning",
                                    "flash outer loop exhausted", msg.str());
        if (opts.verbosity >= 1)
            std::cout << "\n  [flash] " << msg.str() << ".\n";
    }
    else if (singleVolatileTaken == 1 && opts.verbosity >= 3)
        std::cout << "\nComposition outer loop (gamma/K refresh) replaced by the"
                     " one-volatile bracket (announced above).\n";
    else if (!phaseTrivial && opts.verbosity >= 3 && newtonIters > 0)
        std::cout << "\nComposition outer loop (gamma/K refresh) converged by the Newton finish on ln K after "
                  << (outerIt + 1) << " substitution pass"
                  << ((outerIt + 1 == 1) ? "" : "es")
                  << " (last |Δx|2 = " << std::scientific << std::setprecision(3)
                  << compDelta << "); equilibrium residual " << eqResidual << ".\n";
    else if (!phaseTrivial && opts.verbosity >= 3)
        std::cout << "\nComposition outer loop (gamma/K refresh) converged after " << (outerIt + 1)
                  << " composition iteration"
                  << ((outerIt + 1 == 1) ? "" : "s")
                  << "  (|Δx|2 = " << std::scientific << std::setprecision(3)
                  << compDelta << ").\n";
    if (!outerExhausted && !phaseTrivial && !isIdeal && opts.verbosity >= 3)
    {
        std::cout << "  equilibrium residual at the published state:"
                     " max_i |ln f_i^L - ln f_i^V| = "
                  << std::scientific << std::setprecision(3) << eqResidual
                  << "  (fugacityTol " << opts.fugacityTol << ")"
                  << (resolutionLimited ? "  ABOVE it: the K-function's resolution, announced" : "");
        if (newtonIters > 0)
            std::cout << ";\n  the small step was NOT the solution (residual "
                      << eqResidualAtFirstAsk << " when |Δx|2 fell under"
                         " compositionTol or the pass budget asked): finished by"
                         " Newton on ln K, " << newtonIters << " iteration"
                      << (newtonIters == 1 ? "" : "s");
        std::cout << ".\n";
    }

    return sol;
}

FlashOptions IsothermalFlash::readOptions(const DictPtr&       dict,
                                          const ThermoPackage& thermo,
                                          const FlashInput&    in,
                                          int                  verbosity)
{
    auto operDict = dict->subDict("operation");
    FlashOptions opts;
    opts.verbosity = verbosity;

    if (dict->found("outerAccelerator"))
    {
        std::string acc = dict->lookupWord("outerAccelerator");
        if      (acc == "wegstein"            ) opts.accelerator = OuterAccelerator::Wegstein;
        else if (acc == "directSubstitution"  ) opts.accelerator = OuterAccelerator::DirectSubstitution;
        else throw std::runtime_error("Unknown outerAccelerator: '" + acc + "'");
    }
    if (dict->found("compositionTol"))
        opts.compositionTol = dict->lookupScalar("compositionTol");
    if (dict->found("fugacityTol"))
    {
        opts.fugacityTol = dict->lookupScalar("fugacityTol");
        if (!(opts.fugacityTol > 0.0))
            throw std::runtime_error("flash fugacityTol must be positive");
    }
    if (dict->found("maxOuterIter"))
        opts.maxOuterIter   = solver::requireIterationBudget(
            dict->lookupScalar("maxOuterIter"), "flash maxOuterIter");

    if (operDict->found("phaseSet"))
    {
        const std::string ps = operDict->lookupWord("phaseSet");
        if      (ps == "VL"  ) opts.phaseSet = PhaseSet::VL;
        else if (ps == "LL"  ) opts.phaseSet = PhaseSet::LL;
        else if (ps == "VLLE") opts.phaseSet = PhaseSet::VLLE;
        else if (ps == "auto")
        {
            /*---------------------------------------------------------------*\
              `phaseSet auto` -- the phase set as a RESULT, not an input.

              This repository has said for a while, in its own case dicts,
              that "the phase set is a RESULT, not an input", and then made
              the author type it.  Under `auto` the engine decides, and it
              decides from two things it already trusts -- never from a new
              heuristic:

                * WHAT THE PACKAGE ADMITS.  A formulation that declares one
                  liquid phase has no second liquid to split into, and one
                  that declares no vapour cannot boil.  The phase set can
                  never be richer than the declared thermophysical system,
                  and the VLLE path already refuses when it is asked for a
                  vapour the package does not have.
                * MICHELSEN's TANGENT-PLANE DISTANCE on the liquid -- the
                  same test the LL path runs before it minimises anything.
                  tm < 0 means a composition exists whose chemical potential
                  lies below the tangent plane at z: the feed is not stable
                  as one liquid.

              A first cut of this asked a THIRD question -- the
              Rachford-Rice bracket (sum z K, sum z/K) at the feed's own
              composition -- to decide whether a vapour would appear.  It was
              wrong, and wrong in the way that matters: on vlle03 it read
              sum zK = 0.965 and chose LL over the declared VLLE, losing a
              vapour the Gibbs minimisation does find.  K-values evaluated at
              the FEED are not the K-values at the split, and a strongly
              non-ideal system is exactly where they differ.  So the vapour
              question is not asked here at all: when a second liquid exists
              and the package has a vapour, the richest set is handed to the
              Gibbs minimisation, and GIBBS decides whether the vapour is
              populated.  That is the settled posture, not a new one.

              Opt-in, and it cannot move a case that does not ask: absent,
              the phase set stays VL exactly as before, and an explicit
              VL/LL/VLLE remains the author's override.
            \*---------------------------------------------------------------*/
            const std::size_t nLiq = thermo.phasesOfType("liquid").size();
            const std::size_t nVap = thermo.phasesOfType("vapor").size();
            bool   llSplit = false;
            scalar tmMin   = 0.0;
            if (nLiq >= 2)
            {
                refuseTwoLiquidSurfaces(thermo,
                    thermo.phasesOfType("liquid")[0],
                    thermo.phasesOfType("liquid")[1], in.T, in.z);
                const auto st = solver::michelsenTPD(
                    thermo.phase(thermo.phasesOfType("liquid")[0]),
                    in.T, in.P, in.z);
                llSplit = st.unstable;
                tmMin   = st.tmMin;
            }
            //  A package with NO vapour cannot be asked a vapour-liquid
            //  question: a liquid-only package whose feed is one stable liquid
            //  goes to LL, whose stability test publishes that single liquid
            //  (C173 -- it used to go to VL, and Kvec then refused the case,
            //  exit 2, over a feed whose answer is one converged liquid).
            opts.phaseSet = !llSplit
                ? ((nVap == 0 && nLiq >= 2) ? PhaseSet::LL : PhaseSet::VL)
                : (nVap >= 1 ? PhaseSet::VLLE : PhaseSet::LL);
            if (verbosity >= 2)
            {
                std::cout << "  [flash] phaseSet auto -> "
                          << (opts.phaseSet == PhaseSet::VL   ? "VL"
                            : opts.phaseSet == PhaseSet::LL   ? "LL" : "VLLE")
                          << "  (package admits " << nLiq << " liquid phase(s)"
                          << (nVap ? " + vapour" : ", no vapour") << "; ";
                if (nLiq >= 2)
                    std::cout << "TPD tm_min " << std::scientific
                              << std::setprecision(3) << tmMin
                              << (llSplit ? " -- second liquid"
                                          : " -- stable as one liquid")
                              << std::defaultfloat;
                else
                    std::cout << "one liquid declared -- nothing to split into";
                std::cout << ")\n";
                if (opts.phaseSet == PhaseSet::VLLE)
                    std::cout << "  [flash] the vapour is NOT asserted here --"
                                 " the richest admissible set goes to the Gibbs"
                                 " minimisation and Gibbs decides whether it is"
                                 " populated\n";
            }
        }
        else throw std::runtime_error("Unknown phaseSet '" + ps
            + "' (expected 'VL', 'LL', 'VLLE' or 'auto')");
    }
    if (operDict->found("alphaRich"))
        opts.llAlphaRichComp = thermo.indexOf(operDict->lookupWord("alphaRich"));
    if (operDict->found("betaRich"))
        opts.llBetaRichComp  = thermo.indexOf(operDict->lookupWord("betaRich"));
    opts.stableLiquidVL = opts.phaseSet == PhaseSet::VL;             // C1002
    //  C550 S3v3: the unit's declared `model tpdNewton;` is part of the
    //  unit's recipe, so it is read HERE, in the one place every solve made
    //  on behalf of the unit takes its options from: the unit's own solve,
    //  the resolution of its feed (`inletEquilibriumOptions`, which the
    //  energy report and the stream equilibrium reuse) and the re-solves.
    //  A solve made for ANOTHER unit reads that unit's dictionary and so its
    //  word; a stream no consumer owns keeps `FlashOptions{}`.  Validation
    //  of the word stays in `solve()`.
    //  C550 S3c: the stability-driven route is the DEFAULT of LL and VLLE
    //  (FlashOptions::llTpdFirst = true); `model gibbsMinimisation;` is the
    //  word that selects the Nelder-Mead minimisation first, for teaching.
    if (dict->lookupWordOrDefault("model", "") == "gibbsMinimisation"
        && opts.phaseSet != PhaseSet::VL)
        opts.llTpdFirst = false;
    //  C655: the liquid stability certificate is the DEFAULT of LL and VLLE.
    const std::string certWord = operDict->lookupWordOrDefault("certifyLiquids", "");
    if (!certWord.empty() && certWord != "yes" && certWord != "no")
        throw std::runtime_error("isothermalFlash"
            + (dict->found("name") ? " '" + dict->lookupWord("name") + "'"
                                   : std::string())
            + ": `certifyLiquids " + certWord
            + ";` is not a word (expected 'yes' or 'no')");
    opts.certifyLiquids = opts.phaseSet != PhaseSet::VL && certWord != "no";
    opts.certifyLiquidsAnnounced = certWord == "yes";
    return opts;
}

std::optional<FlashOptions>
IsothermalFlash::inletEquilibriumOptions(const DictPtr&       unitDict,
                                         const ThermoPackage& thermo,
                                         scalar               T,
                                         scalar               P,
                                         const sVector&       z)
{
    if (!unitDict || !unitDict->found("operation")) return std::nullopt;
    auto operDict = unitDict->subDict("operation");
    if (!operDict->found("phaseSet")) return std::nullopt;   // VL: the default
    //  The operating state the `auto` decision is taken at, exactly as
    //  `solve()` builds it: the declared T and P, else the feed's.
    FlashInput in;
    in.F = 1.0;
    in.T = operDict->found("T") ? operDict->lookupScalar("T", Dims::temperature) : T;
    in.P = operDict->found("P") ? operDict->lookupScalar("P", Dims::pressure)    : P;
    in.z = z;
    FlashOptions o = readOptions(unitDict, thermo, in, 0);
    if (o.phaseSet != PhaseSet::VLLE) return std::nullopt;
    o.verbosity    = 0;
    o.residualSink = nullptr;
    return o;
}

int IsothermalFlash::solve(const DictPtr& dict,
                           const ThermoPackage& thermo,
                           int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    FlashInput in;
    in.F = feedDict->lookupScalar("F", Dims::molarFlow);
    // T and P fall back to the feed stream values if the user did
    // not set them explicitly under `operation` — natural propagation
    // in a flowsheet, override possible per unit.
    in.T = operDict->found("T")
             ? operDict->lookupScalar("T", Dims::temperature)
           : feedDict->lookupScalar("T", Dims::temperature);
    in.P = operDict->found("P")
             ? operDict->lookupScalar("P", Dims::pressure)
           : feedDict->lookupScalar("P", Dims::pressure);

    in.z.assign(thermo.n(), 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        std::size_t i = thermo.indexOf(key);
        in.z[i] = compDict->lookupScalar(key);
        zsum   += in.z[i];
    }
    if (std::abs(zsum - 1.0) > 1.0e-6)
    {
        std::cerr << "Warning: feed composition sums to " << zsum
                  << "; normalising.\n";
        for (auto& v : in.z) v /= zsum;
    }

    //  The declared options -- ONE parse, shared with the energy report's
    //  resolution of this unit's feed (`inletEquilibriumOptions`).
    FlashOptions opts = readOptions(dict, thermo, in, verbosity);

    /*-----------------------------------------------------------------------*\
      THE `model` SLOT: which MACHINE solves the flash.

      Four numerical worlds have always lived in this one unit and NONE of
      them had a name in the dictionary -- a student found out which one ran
      by reading the C++.  The distillation column settled the convention
      (`type` = which unit, `model` = which variant, `operation` = the
      values), and this is the same move, with the same posture: the DEFAULT
      is what already ran, so every existing case is untouched.

        rachfordRice       K-value iteration: Rachford-Rice inside, Wegstein
                           (or direct substitution) outside on composition.
        tpdNewton          (C550 S3c, the DEFAULT of LL and VLLE) stability
                           test, equal-activity Newton; the minimisation only
                           as the announced fall-back.
        gibbsMinimisation  direct minimisation of the Gibbs energy of mixing.
                           Not an optimisation of taste: for a SYMMETRIC
                           gamma-model the K-value iteration converges to the
                           trivial K = 1 saddle -- two phases of identical
                           composition, which satisfies every equality and is
                           not a split.  This is why LL and VLLE take it.

      WHAT IS *NOT* IN THE LIST is the reactive path, and deliberately.  It
      is chosen by `thermo.hasReactiveEquilibrium()` -- a consequence of the
      formulation the case DECLARED (the one-knob rule), never a unit's
      choice.  Units never implement chemistry (the ratified section 6b).
      Naming it here would give one decision two homes and let a case declare
      a machine its package cannot run; so a reactive package with a declared
      `model` is REFUSED, by name, rather than silently overridden.
    \*-----------------------------------------------------------------------*/
    const bool reactivePkg = thermo.hasReactiveEquilibrium();
    const std::string declaredModel = dict->lookupWordOrDefault("model", "");
    const char* impliedModel =
        (opts.phaseSet == PhaseSet::VL) ? "rachfordRice" : "tpdNewton";

    if (!declaredModel.empty())
    {
        if (reactivePkg)
            throw std::runtime_error("flash: `model " + declaredModel
                + ";` was declared, but this case's thermophysical package"
                  " resolves a REACTIVE electrolyte equilibrium -- speciation,"
                  " phase transfer and electroneutrality are solved jointly by"
                  " the package, and the unit implements no chemistry.  Which"
                  " machine runs is a consequence of the declared formulation,"
                  " not a unit-level choice: remove the `model` line (the"
                  " package's own announce says what it solved), or declare a"
                  " non-reactive formulation in constant/thermoPhysPropDict.");
        if (declaredModel != "rachfordRice" && declaredModel != "gibbsMinimisation"
            && declaredModel != "tpdNewton" && declaredModel != "nonsmooth")
            throw std::runtime_error("flash: unknown `model " + declaredModel
                + ";`.  Available: rachfordRice (K-value iteration:"
                  " Rachford-Rice + Wegstein) | nonsmooth (vapour-liquid only: the"
                  " Rachford-Rice function in the nonsmooth form of Watson"
                  " 2018 eq. 4.26, one equation for subcooled, two-phase and"
                  " superheated, solved by a semismooth Newton) |"
                  " gibbsMinimisation (direct"
                  " Gibbs minimisation -- required for a liquid-liquid split,"
                  " where the K-value iteration converges to the trivial"
                  " K = 1 saddle; selected, it runs the minimisation FIRST) |"
                  " tpdNewton (the DEFAULT of liquid-liquid and VLLE since"
                  " C550 S3c; liquid-liquid: the"
                  " stability test and the equal-activity Newton first,"
                  " the Gibbs minimisation only if they fail; VLLE: the"
                  " third phase added from the stability test of the"
                  " two-phase state and solved by an equal-fugacity"
                  " Newton, the three-phase search only if that does"
                  " not verify).");
        //  C550 S3v1 / S3v2: the word also runs on `phaseSet VLLE;` (the
        //  stability-driven phase addition before the three-phase search,
        //  the Newton polish of that search when it runs, and S3a's route
        //  in the LL re-solves the search hands over to).
        if (declaredModel == "tpdNewton" && opts.phaseSet == PhaseSet::VL)
            throw std::runtime_error("flash: `model tpdNewton;` is the"
                " Newton route of the liquid-liquid split and of the"
                " three-phase polish and needs `phaseSet LL;` or `phaseSet"
                " VLLE;` (VL runs the K-value iteration).");
        //  C550 S3c: `tpdNewton` is the default's own name (accepted for
        //  the dictionaries written before it became the default);
        //  `gibbsMinimisation` selects the minimisation-first route.
        if (declaredModel == "nonsmooth") opts.vlNonsmooth = true;
        if (declaredModel == "tpdNewton") opts.llTpdFirst = true;
        if (declaredModel == "gibbsMinimisation") opts.llTpdFirst = false;
        if (declaredModel == "rachfordRice" && opts.phaseSet != PhaseSet::VL)
            throw std::runtime_error("flash: `model rachfordRice;` with"
                " `phaseSet " + operDict->lookupWord("phaseSet") + ";`.  A"
                " liquid-liquid split cannot be reached by K-value iteration:"
                " for a symmetric activity model it converges to the trivial"
                " K = 1 saddle -- two phases of identical composition, which"
                " satisfies every equality and is not a split.  Declare"
                " `model gibbsMinimisation;` or drop the line (that is the"
                " default for this phase set).");
        if (declaredModel == "nonsmooth" && opts.phaseSet != PhaseSet::VL)
            throw std::runtime_error("flash: `model nonsmooth;` is the"
                " vapour-liquid equation (Watson 2018, eq. 4.26) and needs"
                " the default `phaseSet VL;`.");
        if (declaredModel == "gibbsMinimisation" && opts.phaseSet == PhaseSet::VL)
            throw std::runtime_error("flash: `model gibbsMinimisation;` with"
                " a VL phase set.  The Gibbs path of this unit resolves the"
                " LIQUID phases; a vapour-liquid flash runs the K-value"
                " iteration.  Drop the line, or declare the phase set the"
                " machine is for (`phaseSet LL;` / `phaseSet VLLE;`).");
    }
    if (opts.verbosity >= 2 && !reactivePkg)
        std::cout << "  [flash] model "
                  << (declaredModel.empty() ? std::string(impliedModel) : declaredModel)
                  << (declaredModel.empty() ? "  (implied by the phase set)"
                                            : "  (declared)") << "\n";

    // Pipe per-iteration composition residuals into UnitOperation's
    // recordResidual so the GUI's convergence plot can see them.
    opts.residualSink = [this](scalar r) { recordResidual(r); };

    if (opts.verbosity >= 3)
    {
        std::cout << "Feed: F = " << (in.F * 3600.0) << " kmol/h\n"
                  << "Operation: T = " << in.T << " K, P = "
                  << (in.P * 1.0e-5) << " bar\n"
                  << "Feed composition (z):\n";
        for (std::size_t i = 0; i < thermo.n(); ++i)
            std::cout << "  " << thermo.comp(i).name() << "  = " << in.z[i] << "\n";
        std::cout << "\n";
    }

    auto sol = solveCore(in, thermo, opts);
    //  AN LL FLASH WITH NO ANSWER SAYS WHY (DEV.md 4c C123, finding 3) --
    //  the flowsheet turns a non-zero return into "failed to converge" and
    //  a recycle's quiet passes print nothing, so the reason would be lost
    //  exactly where it is needed (the Mixer's posture).
    if ((opts.phaseSet == PhaseSet::LL || sol.certificateRefused) && !sol.converged)
    {
        std::ostringstream m;
        m << "isothermalFlash (phaseSet "
          << (opts.phaseSet == PhaseSet::LL ? "LL" : "VLLE") << ") at T = " << in.T << " K: "
          << sol.regime << ".\n  Feed:";
        for (std::size_t i = 0; i < thermo.n(); ++i)
            m << "  " << thermo.comp(i).name() << " " << std::setprecision(6)
              << in.z[i];
        throw std::runtime_error(m.str());
    }
    //  THE OPERATING RESOLUTION READS THE SAME RULE AS THE FEED'S (C34).  A
    //  drum OPERATED above every present component's Tc would otherwise
    //  publish a liquid product that cannot exist (DEV.md §5, 2026-09-26,
    //  named there): the root is discarded through the one home and the
    //  drum's answer is the single fluid phase.  Not for a liquid-liquid
    //  split, whose fraction is not a vapour fraction and which the rule's
    //  replacement (the vapour leg) would misdescribe.
    if (opts.phaseSet != PhaseSet::LL)
    {
        std::string scDiscarded;
        if (flashState::takeSupercriticalAsSinglePhase(sol, in.T, in.P, in.z, thermo,
                                                       scDiscarded))
            flashState::reportSupercriticalDiscard(scDiscarded, "flash",
                "isothermalFlash operating state", opts.verbosity);
    }
    if (opts.verbosity >= 2) printFlashResult(sol, thermo, in);
    //  C550 S2c: the opt-in certificate of the published liquids (read-only).
    if (opts.verbosity >= 2
        && operDict->lookupWordOrDefault("certifyLiquids", "no") == "yes")
        printLiquidCertificates(sol, thermo, in);

    //  THE ANALYTIC VIEW (C587 S-B1, PROVISIONAL): the sensitivities of the
    //  outlets to the feed flows and to T, P at this solved two-phase
    //  regime.  OFF unless asked twice -- verbosity >= 3 AND the environment
    //  variable CHOUPO_ANALYTIC_SENSITIVITIES -- because tutorials at
    //  verbosity 3 pin their log and this is new output.
    if (opts.verbosity >= 3 && std::getenv("CHOUPO_ANALYTIC_SENSITIVITIES"))
    {
        std::string why;
        if (analytic::FlashAnalytic::describes(sol, opts, reactivePkg, why))
        {
            analytic::FlashAnalytic view(in, sol, thermo);
            analytic::printSensitivities(std::cout, view,
                                         analytic::sensitivities(view));
        }
        else
            std::cout << "\nAnalytic view (PROVISIONAL, C587): not available: "
                      << why << "\n";
    }

    //  THE VIEW THE RECYCLE LOOP READS (C587 S-C1, PROVISIONAL): the same
    //  sensitivities, kept on the unit, ONLY while the flowsheet is
    //  recording for its chain-product tear Jacobian (`recycleJacobian
    //  chain;`).  Nothing is printed and nothing flows back into the solve.
    chainView_.reset();
    if (analytic::chainRecording())
    {
        std::string why;
        std::vector<std::string> outs;
        if (dict->found("outputs")) outs = dict->lookupWordList("outputs");
        if (!analytic::FlashAnalytic::describes(sol, opts, reactivePkg, why))
            chainView_ = analytic::unavailableChainView(why);
        else if (outs.size() != 2)
            chainView_ = analytic::unavailableChainView(
                "the flash does not have a liquid and a vapour outlet");
        else
        {
            analytic::FlashAnalytic view(in, sol, thermo);
            const auto s = analytic::sensitivities(view);
            const long n = static_cast<long>(thermo.n());
            //  T and P fall back to the feed's when `operation` omits them:
            //  then the feed's T, P ARE the design columns
            std::vector<long> cols;
            for (long j = 0; j < n; ++j) cols.push_back(j);
            cols.push_back(operDict->found("T") ? -1 : n);
            cols.push_back(operDict->found("P") ? -1 : n + 1);
            chainView_ = analytic::makeChainView(s, view.regime(), thermo.n(),
                {outs[0], outs[1]}, {0, thermo.n() + 2}, {""}, {cols},
                analytic::Derivative::finiteDifference, s.residualEvals);
        }
    }

    // ---- Duty Q (the heat exchanged) -----------------------------------
    //   Q = F · (H_out - H_in).  H_in is the FEED at its inlet conditions
    //   (T_feed, P_feed, vf_feed); H_out is the equilibrium mixture at the
    //   operating (T, P).  For an isothermal flash with the feed already at
    //   T this is just the latent heat of the vaporised fraction; when the
    //   operation moves T (e.g. a condenser at T < T_feed) it is the full
    //   sensible + latent duty.  Sign: + = heating, - = cooling.  This makes
    //   the heat VISIBLE (a result), so the utility-allocation pass can size
    //   the steam / cooling-water it implies.  Q = 0 (adiabatic) emerges
    //   naturally when the operation does not move the stream's state.
    scalar Q_W = 0.0;
    bool   Q_valid = false;
    std::string Q_gap;                    // why the duty is unavailable
    try
    {
        const scalar T_feed  = feedDict->lookupScalar("T", Dims::temperature);
        const scalar P_feed  = feedDict->lookupScalarOrDefault("P", in.P, Dims::pressure);
        const scalar vf_feed = feedDict->lookupScalarOrDefault("vf", 0.0);
        const bool   pinned  =
            feedDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;

        //  ---- R-E1: AN UNPINNED FEED *IS* ITS OWN EQUILIBRIUM ---------------
        //  (docs/design/tp-stream-energy-coherence.md, ratified 2026-08-09.)
        //  The constitution already says an unpinned TP stream's phase is a
        //  RESULT of equilibrium at (T, P, z); the MATERIAL side has always
        //  honoured that, and the duty did not -- it priced whatever `vf`
        //  happened to hold, which for an unpinned stream is the struct's 0.0,
        //  i.e. an undeclared `phase liquid;`.  flash19 paid +13.3 kW for
        //  "vaporising" a liquid that was never declared liquid.
        //
        //  So the re-flash runs whenever the feed is NOT pinned: the feed's
        //  own (T_feed, P_feed, z) resolved by the SAME solveCore this unit
        //  uses, which is what makes the identity operation cost zero (feed at
        //  the drum's own conditions => H_in == H_out, exactly).  A converged
        //  single-phase answer changes nothing (idempotent), so the cost of
        //  the extra solve buys coherence and never a different number where
        //  the old one was already right.
        //
        //  R-E2: a PINNED feed keeps its declared reading.  `vaporFraction q`
        //  still splits at q (the saturation pin), `phase liquid|gas` prices
        //  that phase -- and if that costs energy at unchanged (T, P), the
        //  case DECLARED a constrained/metastable inlet and the price is
        //  announced below rather than hidden.
        const bool wantSplit = pinned
            ? (vf_feed > 1.0e-9 && vf_feed < 1.0 - 1.0e-9)
            : true;
        //  The search this unit resolves its feed with when it is richer than
        //  vapour-liquid (a `phaseSet VLLE` unit) -- the SAME call the energy
        //  report makes on the stream (`reporting::streamSplit`).  Only for
        //  a feed that means it: an authored inlet, or one a three-phase
        //  search published.  A heater's or a mixer's outlet keeps the
        //  state its producer priced (DEV.md C37 item 4), and the report
        //  reads it the same way, by the same rule: the vapour-liquid door,
        //  which gives two layers where the liquid splits (C1013).
        const bool feedMeansThreePhase =
            flashState::consumerSearchApplies(feedDict);
        const std::optional<FlashOptions> feedRecipe = feedMeansThreePhase
            ? inletEquilibriumOptions(dict, thermo, T_feed, P_feed, in.z)
            : std::nullopt;
        //  C776 S4: the SAME predicate `equilibriumAt` uses (StreamEquilibrium.H,
        //  `hasVapourToResolve`): a package with no phase object and a vapour
        //  model (the adopted electrolyte assembly) has a vapour too, so a
        //  boiling feed is split here as the energy report splits it.
        bool feedSplit = wantSplit && flashState::hasVapourToResolve(thermo);
        FlashSolution feedSol;
        if (feedSplit)
        {
            FlashInput fin; fin.F = 1.0; fin.T = T_feed; fin.P = P_feed; fin.z = in.z;
            FlashOptions fopts; fopts.verbosity = 0; fopts.phaseSet = opts.phaseSet;
            fopts.llTpdFirst = opts.llTpdFirst;   // C550 S3v3: this unit's own feed
            //  A VLLE feed is resolved by a Gibbs minimisation whose answer
            //  depends on its tolerances and its alpha/beta seeds; resolved
            //  under the DEFAULTS it landed 1.7 % of the vapour fraction away
            //  from the unit's own answer for the SAME state (vlle03:
            //  beta_V 0.18891 vs 0.18580), a -3.16 kW duty for an identity
            //  operation.  "The SAME solveCore this unit uses" (R-E1 above)
            //  means the same options too.
            //  And "the same options" has ONE home: the search the energy
            //  report runs on this very stream (C35 item 4), so the unit and
            //  the report resolve one state, not two that agree today.
            if (feedRecipe) fopts = *feedRecipe;
            else if (!feedMeansThreePhase && opts.phaseSet == PhaseSet::VLLE)
            {
                fopts.phaseSet = PhaseSet::VL;   // the producer's search
                fopts.llTpdFirst = false;
            }
            //  A feed state the package cannot resolve is a NAMED gap, never a
            //  crashed case and never a silent fall-back to the old pricing:
            //  the duty would then be a number about a state the engine just
            //  said it could not compute.  (Caveat C2 -- column13's stage-mix
            //  state refuses under the reactive package.)
            try
            {
                feedSol = solveCore(fin, thermo, fopts);
            }
            catch (const std::exception& fe)
            {
                rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
                //  ONE CONVENTION IN THE REFUSAL CASE TOO (R-E5).  The balance
                //  report prices a stream whose own equilibrium will not
                //  resolve on the state it CARRIES and announces that; a duty
                //  that instead withheld itself would put the two surfaces
                //  back into disagreement on exactly the states where a reader
                //  most needs them to agree.  So: price the carried state, say
                //  so, and let the advisory carry the refusal verbatim.
                //  (Caveat C2 -- column13's stage-mix state under the reactive
                //  package is the corpus witness.)
                AdvisoryLog::instance().add(
                    "duty", "info", "feed of an isothermalFlash",
                    std::string("priced on the state it CARRIES (vf = ")
                    + std::to_string(vf_feed) + "): its own equilibrium at "
                    "(T, P, z) could not be resolved -- " + fe.what());
                feedSplit = false;
            }
            //  A TWO-PHASE ROOT ABOVE EVERY Tc IS NOT A SPLIT (2026-09-26).
            //  The balance report resolves this same feed through
            //  `flashState::equilibriumAt`, which has discarded such a root
            //  since 2026-09-08 and said so; this duty resolved it through
            //  `solveCore` directly and ACCEPTED it -- blending a liquid
            //  that cannot exist into H_in.  Two readers of one state, two
            //  answers: ammoniaReactor04's separator, fed at 844.86 K and
            //  200 bar (N2/H2/NH3/Ar, highest Tc present 405.4 K), closed at
            //  90.32 % and carried the whole plant residual, -22 274.7 kW.
            //  ONE home for the criterion and the sentence; the unit does
            //  what the report does: the split is discarded, the feed is
            //  priced on the state it CARRIES (its `vf`), and the discard is
            //  announced at the site and on AdvisoryLog.  Judged: nothing --
            //  the root is a correlation's answer far outside its window,
            //  and the [henry]/[psat] lines for this run say which.
            //  The advisory names the STREAM (the report's own locus shape,
            //  `stream '<name>'`) and not the trial T: this duty is re-solved
            //  on every recycle pass, and `AdvisoryLog` dedups on the exact
            //  message -- with T in it, one fact became 18 caveat lines.  The
            //  site line below carries T, once per pass, like [psat] does.
            if (feedSol.converged)
            {
                const std::string feedName =
                    feedDict->lookupWordOrDefault("streamName", "");
                if (const auto said = flashState::supercriticalSplitDiscarded(
                        feedSol, T_feed, P_feed, in.z, thermo,
                        "feed" + (feedName.empty() ? std::string()
                                                   : " '" + feedName + "'")
                            + " of an isothermalFlash",
                        "duty", nullptr, /*nameT=*/false))
                {
                    if (opts.verbosity >= 1)
                        std::cout << "  [duty] the feed at T = " << T_feed
                                  << " K " << *said << "\n";
                    feedSol = FlashSolution{};   // not a split: nothing of it
                                                 // may reach the pricing below
                }
            }
            feedSplit = feedSol.converged
                     && feedSol.V_over_F > 1.0e-9
                     && feedSol.V_over_F < 1.0 - 1.0e-9;
        }

        // For an LL flash BOTH product phases are LIQUIDS: the `sol.y` slot
        // carries the second liquid (β-phase), NOT a vapour.  Its vapour
        // fraction is therefore 0, not 1 --- blending it as a vapour would add a
        // phantom latent heat to the β fraction (a large spurious duty for an
        // otherwise isothermal, equal-T liquid split).
        //  The KIND is read per solution: a `phaseSet VLLE` search that
        //  finds no vapour returns an LL split too (`liquidLiquid`), and its
        //  beta phase is just as much a liquid as an LL flash's.
        auto betaVfOf = [&](const FlashSolution& s) -> scalar
        {
            return (opts.phaseSet == PhaseSet::LL || s.liquidLiquid) ? 0.0 : 1.0;
        };

        //  The vf the SINGLE-PHASE branch prices on.  Pinned: the declaration.
        //  Unpinned: what the feed's own equilibrium resolved to -- an
        //  all-vapour feed must not be priced as liquid merely because the
        //  struct's default said 0 (the same defect one branch further down).
        scalar vf_priced = vf_feed;
        if (!pinned && feedSol.converged)
            vf_priced = (feedSol.V_over_F >= 1.0 - 1.0e-9) ? 1.0
                      : (feedSol.V_over_F <= 1.0e-9)       ? 0.0
                                                           : feedSol.V_over_F;

        bool useForm = true;
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (!thermo.pricedOnFormationSurface(i)) { useForm = false; break; }
        scalar H_in, H_out;
        if (useForm)
        {
            // ONE enthalpy surface everywhere: the duty is computed on the
            // SAME canonical elements-datum form (h_ig − ΔHvap_latent(T)) that
            // the energy-balance report reads (H_stream_formation), NOT the
            // Watson-at-298 + ∫cpLiq variant H_stream.  The two differ by the
            // liquid latent model, which surfaced as a phantom ~24 % gap
            // between this flash's reported Q and its own stream dH.  The
            // SPLIT (V_over_F) is unchanged -- an isothermal flash sets it from
            // the VLE, not from Q -- so this moves only the reported DUTY
            // (an energy KPI), never the material flows.  We still weight by the
            // equilibrium PHASE compositions (x α-phase, y β-phase) so a feed
            // already at the drum's conditions reads Q = 0, not a phantom latent.
            const scalar bV = sol.V_over_F;
            const bool twoLiquids = flashState::declaresTwoLiquids(thermo);
            if (sol.threePhase || feedSol.threePhase || twoLiquids)
            {
                //  A THREE-PHASE ANSWER IS PRICED PORT BY PORT, THE WAY THE
                //  ENERGY REPORT PRICES THOSE PORTS (2026-10-05).  The two-
                //  phase blend below reads `V_over_F` as a vapour fraction
                //  and `y` as a vapour; a three-phase solution carries the
                //  ALPHA liquid fraction there and the BETA liquid in `y`, so
                //  the blend charged a latent heat to a liquid and left the
                //  real vapour out.  Each port -- and the feed -- goes through
                //  `flashState::priceState`, the one home the report's
                //  `streamH_elements` applies to the same streams, so the
                //  duty and the unit's report row cannot part.  Per mole of
                //  feed (F = the port's fraction), J/mol.
                std::vector<std::string> notes;   // the report says these
                H_in = flashState::priceState(T_feed, P_feed, in.z, 1.0,
                                              pinned, vf_feed, thermo,
                                              "feed of an isothermalFlash",
                                              &notes,
                                              feedRecipe ? &*feedRecipe
                                                         : nullptr);
                if (sol.threePhase)
                {
                    const auto ports = vllePorts(sol, thermo.n());
                    H_out = 0.0;
                    for (const VllePhase* ph : { &ports.vapour, &ports.alpha,
                                                 &ports.beta })
                        if (ph->beta > 0.0)
                            H_out += flashState::priceState(
                                in.T, in.P, ph->z, ph->beta,
                                /*pinned=*/false, ph->vf, thermo,
                                "outlet of an isothermalFlash", &notes);
                }
                else
                {
                    //  C1013: a liquid port of a package that declares two
                    //  liquids is priced as the state the report resolves for
                    //  that stream, two layers when it splits.
                    const auto portH = [&](const sVector& z, scalar beta, scalar vf)
                    {
                        if (beta <= 0.0) return 0.0;
                        FlashSolution one;
                        one.converged = true;
                        one.V_over_F  = vf;
                        one.x = one.y = z;
                        FlashInput pin;
                        pin.F = 1.0; pin.T = in.T; pin.P = in.P; pin.z = z;
                        if (twoLiquids) flashState::resolveTwoLiquids(one, pin, thermo);
                        return beta * flashState::hOfState(one, in.T, in.P, z, thermo);
                    };
                    H_out = portH(sol.x, 1.0 - bV, 0.0) + portH(sol.y, bV, betaVfOf(sol));
                }
            }
            else
            {
                if (feedSplit)
                {
                    const scalar bF = feedSol.V_over_F;
                    H_in = (1.0 - bF) * thermo.H_stream_formation(T_feed, P_feed, 0.0, feedSol.x)
                         +        bF  * thermo.H_stream_formation(T_feed, P_feed,
                                                                   betaVfOf(feedSol), feedSol.y);
                }
                else
                    H_in = thermo.H_stream_formation(T_feed, P_feed, vf_priced, in.z);
                H_out = (1.0 - bV) * thermo.H_stream_formation(in.T, in.P, 0.0, sol.x)
                      +        bV  * thermo.H_stream_formation(in.T, in.P, betaVfOf(sol), sol.y);
            }
        }
        else if (opts.phaseSet == PhaseSet::LL || sol.liquidLiquid)
        {
            // Both phases liquid: blend two liquid enthalpies (no latent heat).
            H_out = (1.0 - sol.V_over_F) * thermo.Hliquid(in.T, sol.x, T_feed)
                  +        sol.V_over_F  * thermo.Hliquid(in.T, sol.y, T_feed);
            H_in  = thermo.Hliquid(T_feed, in.z, T_feed);   // sensible datum @ T_feed
        }
        else
        {
            //  No elements datum, so no report to agree with: a three-phase
            //  state (outlet or the feed's own resolution) is the sum of its
            //  three ports on the sensible datum -- the vapour as a vapour,
            //  BOTH liquids as liquids (Hmixture would read the alpha
            //  fraction as V/F and price the beta liquid as a vapour).
            const auto hSensible = [&](const FlashSolution& s, scalar T) -> scalar
            {
                if (!s.threePhase)
                    return thermo.Hmixture(T, s.V_over_F, s.x, s.y, T_feed);
                const auto ports = vllePorts(s, thermo.n());
                return ports.vapour.beta * thermo.Hvapour(T, ports.vapour.z, T_feed)
                     + ports.alpha.beta  * thermo.Hliquid(T, ports.alpha.z, T_feed)
                     + ports.beta.beta   * thermo.Hliquid(T, ports.beta.z, T_feed);
            };
            H_out = hSensible(sol, in.T);
            if (feedSplit)
                H_in = hSensible(feedSol, T_feed);
            else
                H_in = thermo.Hliquid(T_feed, in.z, T_feed);   // sensible datum @ T_feed
        }
        Q_W = in.F * 1000.0 * (H_out - H_in);                // kmol/s -> mol/s; J/mol -> W
        //  Vapour dimerisation: the association enthalpy is priced ONCE, in
        //  the vapour's own enthalpy (ThermoPackage::H_real, the associated
        //  ideal-gas vapour, DEV.md 4c C201 item 1) -- which H_out above
        //  already read.  It used to be added here on top of a liquid derived
        //  from the apparent latent heat, which already contained it: the
        //  latent double count of docs/design/one-record-two-vapours-acetic-
        //  acid.md section 6.  Said, not added.
        if (sol.dimerHeat_J_per_molFeed != 0.0 && opts.verbosity >= 2)
            std::cout << "  [duty] vapour dimer association heat "
                      << in.F * sol.dimerHeat_J_per_molFeed
                      << " kW is inside the vapour enthalpy (h_dim = 2 h_mono"
                         " + dH, ThermoPackage::H_real) -- not added again\n";
        //  R-E3 (docs/design/tp-stream-energy-coherence.md): ONE solid rung
        //  everywhere.  H_out above priced sol.x with any crystallised
        //  share still inside as APPARENT dissolved/liquid material (the
        //  chemistry-route convention; the SLE branch keeps the same
        //  shape), while the balance report prices the same crystal on the
        //  solid formation rung (solidH_elements).  Re-price each
        //  crystallised mole from the liquid formation rung onto
        //  h_formation(T,"solid") -- the SAME leg the report reads -- so
        //  the unit duty and the report agree on solids by construction.
        //  A missing transition datum throws into the catch below: a NAMED
        //  gap, never a fake number.
        //  BOTH SIDES, or the rung itself becomes a phantom duty (R-E5,
        //  measured 2026-08-09).  H_out gains the crystal's rung correction;
        //  so must H_in when the FEED's own resolved state carries crystals --
        //  otherwise an unpinned feed already at the drum's conditions reads
        //  exactly the rung difference as its duty (flash19: 0.156 kW, the
        //  same number the report's closure gap used to be) and the R-E1
        //  identity misses zero by the width of slice 1.  The feed's solids
        //  come from the SAME re-flash that priced its phases; per mole the
        //  correction is identical, so at identical (T, P, z) the two sides
        //  cancel exactly and the identity operation costs nothing.
        const auto rungCorrection =
            [&](const sVector& solids, scalar T_at) -> scalar
        {
            scalar acc = 0.0;
            sVector e(thermo.n(), 0.0);
            for (std::size_t i = 0; i < solids.size() && i < thermo.n(); ++i)
            {
                const scalar s_i = solids[i];             // kmol/s, absolute
                if (s_i <= 0.0) continue;
                e.assign(thermo.n(), 0.0);
                e[i] = 1.0;
                acc += 1000.0 * s_i                       // kmol/s -> mol/s
                     * (thermo.purePhase(i, "solid").h(T_at)
                        - thermo.H_liquid_formation(T_at, e));
            }
            return acc;
        };
        if (!sol.solidFlows.empty())
            Q_W += rungCorrection(sol.solidFlows, in.T);
        //  The feed's crystals are per mole of FEED inside feedSol (F = 1),
        //  so they scale by in.F to reach the same kmol/s basis as sol's.
        if (!feedSol.solidFlows.empty())
        {
            sVector fs = feedSol.solidFlows;
            for (auto& v : fs) v *= in.F;
            Q_W -= rungCorrection(fs, T_feed);
        }
        Q_valid = std::isfinite(Q_W);
        if (!Q_valid) Q_gap = "enthalpy evaluated non-finite";

        //  R-E2: A DECLARED CONSTRAINT MAY COST ENERGY, AND SAYS SO.  At
        //  unchanged (T, P) an UNPINNED feed now prices to Q = 0 by
        //  construction (it is its own equilibrium), so a duty surviving here
        //  is the price of the case's own pin -- a constrained or metastable
        //  inlet relaxing to equilibrium.  That is legitimate physics and
        //  legitimate teaching; what it may never be is invisible.
        if (Q_valid && pinned && std::fabs(Q_W) > 1.0
            && std::fabs(in.T - T_feed) < 1.0e-9
            && std::fabs(in.P - P_feed) < 1.0e-6
            && opts.verbosity >= 1)
            std::cout << "  [duty] the feed is PINNED (vf = " << vf_feed
                      << ") and the flash operates at the feed's own T and P,"
                         " so this duty is priced as declared: the "
                         "constrained inlet relaxing to equilibrium ("
                      << Q_W / 1000.0 << " kW).  An UNPINNED feed at these "
                         "conditions would read 0 -- the pin is the physics "
                         "here, not the operation.\n";
    }
    catch (const std::exception& e) { rethrowHardRefusal(); Q_valid = false; Q_gap = e.what(); }

    // ---- Produced streams ----------------------------------------------
    //   VL:    (liquid, vapor)                  — vf = 0, vf = 1
    //   LL:    (liquid_alpha, liquid_beta)      — both vf = 0
    //   VLLE:  (vapor, liquid_alpha, liquid_beta)
    //          when sol.threePhase == true; otherwise demoted to one
    //          of the two-phase forms above by the solver.
    produced_.clear();
    if (opts.phaseSet == PhaseSet::VLLE)
    {
        // VLLE always emits THREE streams (vapor, liquid_alpha,
        // liquid_beta) so that the flowsheet's output names list can
        // remain fixed even when the optimum collapses to a 2-phase
        // configuration --- the absent phase appears with F = 0.
        //  The port mapping has ONE home (`vllePorts`), which the duty and
        //  the KPIs read too.
        const auto ports = vllePorts(sol, thermo.n());
        const scalar bV = ports.vapour.beta, bA = ports.alpha.beta,
                     bB = ports.beta.beta;
        const sVector& yV = ports.vapour.z;
        const sVector& xA = ports.alpha.z;
        const sVector& xB = ports.beta.z;

        ProcessStream vap;
        vap.name = "vapor";
        vap.F    = in.F * bV;
        vap.T    = in.T;
        vap.P    = in.P;
        vap.z    = yV;
        vap.vf   = 1.0;
        //  Published by a three-phase search: a VLLE consumer downstream
        //  may read it with its own (DEV.md C37 item 4).
        vap.fromThreePhaseSearch = true;
        produced_.push_back(vap);

        ProcessStream alpha;
        alpha.name = "liquid_alpha";
        alpha.F    = in.F * bA;
        alpha.T    = in.T;
        alpha.P    = in.P;
        alpha.z    = xA;
        alpha.vf   = 0.0;
        alpha.fromThreePhaseSearch = true;
        produced_.push_back(alpha);

        ProcessStream beta;
        beta.name  = "liquid_beta";
        beta.F     = in.F * bB;
        beta.T     = in.T;
        beta.P     = in.P;
        beta.z     = xB;
        beta.vf    = 0.0;
        beta.fromThreePhaseSearch = true;
        produced_.push_back(beta);
    }
    else
    {
        const bool isLL = (opts.phaseSet == PhaseSet::LL);

        ProcessStream alpha;
        alpha.name = isLL ? "liquid_alpha" : "liquid";
        alpha.F    = in.F * (1.0 - sol.V_over_F);
        alpha.T    = in.T;
        alpha.P    = in.P;
        alpha.z    = sol.x;
        alpha.vf   = 0.0;
        //  The speciation belongs to the LIQUID and to nothing else: ions do
        //  not enter a vapour, and a decomposition attached to a stream that
        //  cannot carry it would be a decoration.
        alpha.speciation = sol.speciation;
        //  ...and so do the liquid-liquid split and the precipitate: both
        //  describe THIS stream, neither adds another.
        alpha.organicLiquid = sol.organicLiquid;
        if (!sol.solidFlows.empty())
        {
            //  The crystal rides with the liquid it grew in, and it rides as
            //  a SOLID: alpha.F/z describe the fluid, alpha.s the crystals.
            //  The apparent total is unchanged -- the material only changes
            //  phase.
            alpha.s = sol.solidFlows;
            scalar liqTot = 0.0;
            for (std::size_t i = 0; i < alpha.z.size(); ++i)
            {
                const scalar fluid = alpha.F * alpha.z[i]
                                   - (i < alpha.s.size() ? alpha.s[i] : 0.0);
                alpha.z[i] = fluid; liqTot += fluid;
            }
            alpha.F = liqTot;
            if (liqTot > 0.0) for (auto& zi : alpha.z) zi /= liqTot;
        }
        produced_.push_back(alpha);

        ProcessStream beta;
        beta.name  = isLL ? "liquid_beta" : "vapor";
        beta.F     = in.F * sol.V_over_F;
        beta.T     = in.T;
        beta.P     = in.P;
        beta.z     = sol.y;
        beta.vf    = isLL ? 0.0 : 1.0;
        produced_.push_back(beta);
    }

    // ---- KPIs ----------------------------------------------------------
    kpis_.clear();
    //  LL vocabulary whenever the answer IS a liquid-liquid split -- an LL
    //  flash, or a VLLE search that found no vapour (`liquidLiquid`): its
    //  second phase is a liquid, so V_over_F, a K-value and a duty priced
    //  without an excess-enthalpy route would each misdescribe it.
    const bool isLL = (opts.phaseSet == PhaseSet::LL) || sol.liquidLiquid;
    kpis_["T"]         = in.T;
    kpis_["P"]         = in.P;
    kpis_["F_in"]      = in.F;
    // LL vocabulary (Codex tutorial-audit P0.2): the second LIQUID is not a
    // vapour -- V_over_F is reserved for a real vapour fraction; an LL split
    // publishes betaFraction (= L_beta/F).  Same number, honest name.
    //  A THREE-PHASE answer's V_over_F field is the ALPHA liquid fraction
    //  (the solution's packing); the KPI of that name is the VAPOUR's share
    //  of the feed, which is what every reader of `V_over_F` takes it for.
    if (isLL)                kpis_["betaFraction"] = sol.V_over_F;
    else if (sol.threePhase) kpis_["V_over_F"]     = sol.betaVapor;
    else                     kpis_["V_over_F"]     = sol.V_over_F;
    if (Q_valid && !isLL)                 // duty: + heating, - cooling [W]
    {
        // LL: two Hliquid calls WITHOUT an excess-enthalpy route coherent
        // with the activity model make Q=0 a non-conclusion -- the duty is
        // UNAVAILABLE for an LL split until that route exists (announced),
        // never a fake zero.
        kpis_["Q"]    = Q_W;
        kpis_["Q_kW"] = Q_W / 1000.0;
    }
    else if (isLL && opts.verbosity >= 2)
        std::cout << "  [duty] LL split: duty UNAVAILABLE -- the liquid"
                     " enthalpy carries no excess-of-mixing term coherent"
                     " with the activity model, so a numeric Q would be a"
                     " non-conclusion (not published).\n";
    else if (!Q_valid && opts.verbosity >= 1)
        // The caloric contract: a missing enthalpy route is a NAMED gap,
        // never a silent absence (and never a fake Q = 0).
        std::cout << "  [duty] duty UNAVAILABLE -- " << Q_gap
                  << " (Q not published).\n";
    if (opts.phaseSet == PhaseSet::VLLE)
    {
        //  Each phase flow IS its port's flow: read off the same mapping the
        //  ports are built from.  (The two-phase formulas below published
        //  F_alpha = F(1 - beta_alpha) for a three-phase answer, against an
        //  alpha port carrying F beta_alpha -- vlle03: 0.01647 vs 0.01131
        //  kmol/s -- and F_beta = the ALPHA flow.)
        const auto ports = vllePorts(sol, thermo.n());
        kpis_["F_alpha"] = in.F * ports.alpha.beta;
        kpis_["F_beta"]  = in.F * ports.beta.beta;
        kpis_["F_vapor"] = in.F * ports.vapour.beta;
        if (sol.threePhase) kpis_["beta_vapor"] = sol.betaVapor;
    }
    else
    {
        kpis_["F_alpha"] = in.F * (1.0 - sol.V_over_F);
        kpis_["F_beta"]  = in.F * sol.V_over_F;
    }
    kpis_["phaseSet"]  =
          (opts.phaseSet == PhaseSet::VLLE) ? 2.0
      : (opts.phaseSet == PhaseSet::LL  ) ? 1.0
                                          : 0.0;  // 0 VL / 1 LL / 2 VLLE

    //  THE DISTRIBUTION RATIO, per component: K_i = y_i / x_i (2026-08-10).
    //  A flash's agreement with a measured isotherm is stated in K -- it is
    //  what Stryjek, Wiebe and every VLE table publish -- but the unit
    //  published only aggregate flows, so flash09's cited K_N2 = 3.047 lived
    //  in a header comment where nothing could check it.  A quantity a case
    //  wants to ANCHOR must first be published; this is that publication.
    //
    //  Emitted only where the ratio MEANS something: both phases present
    //  (a single-phase answer has no partition), and the component actually
    //  in the liquid (x -> 0 sends K -> inf, which is a division, not a
    //  measurement -- such a component is simply omitted rather than given
    //  a large number that reads like a result).  The KPI set is therefore
    //  composition-dependent by design; existing goldens are untouched
    //  because the checker reads the rows a case already declares.
    //  A THREE-PHASE answer has TWO vapour-liquid pairs, and the bare K_i
    //  slot would have to pick one; it used to publish x_beta/x_alpha -- a
    //  LIQUID-LIQUID distribution ratio under the vapour-liquid name.  Each
    //  pair is named instead: K_vapor_alpha_<i> = y_i/x_alpha,i and
    //  K_vapor_beta_<i> = y_i/x_beta,i (their quotient is the liquid-liquid
    //  ratio, which is therefore not published a third time).
    if (sol.threePhase)
    {
        const auto ports = vllePorts(sol, thermo.n());
        for (std::size_t i = 0; i < thermo.n(); ++i)
        {
            const scalar y = i < ports.vapour.z.size() ? ports.vapour.z[i] : 0.0;
            if (i < ports.alpha.z.size() && ports.alpha.z[i] > 1.0e-12)
                kpis_["K_vapor_alpha_" + thermo.comp(i).name()] = y / ports.alpha.z[i];
            if (i < ports.beta.z.size() && ports.beta.z[i] > 1.0e-12)
                kpis_["K_vapor_beta_" + thermo.comp(i).name()] = y / ports.beta.z[i];
        }
    }
    else if (!isLL && sol.V_over_F > 1.0e-12 && sol.V_over_F < 1.0 - 1.0e-12)
        for (std::size_t i = 0; i < thermo.n() && i < sol.x.size()
                                && i < sol.y.size(); ++i)
            if (sol.x[i] > 1.0e-12)
                kpis_["K_" + thermo.comp(i).name()] = sol.y[i] / sol.x[i];
    for (const auto& [k, v] : sol.extraKpis)
        kpis_[k] = v;

    return sol.converged ? 0 : 1;
}

void printFlashResult(const FlashSolution& sol,
                      const ThermoPackage& thermo,
                      const FlashInput&    in)
{
    std::cout << "\n=========================  Flash Result  ==========================\n";
    std::cout << "  Regime:        " << sol.regime  << "\n";
    std::cout << "  Converged:     " << (sol.converged ? "yes" : "NO")  << "\n";
    std::cout << "  Iterations:    " << sol.iterations
              << "   (CUMULATIVE Rachford-Rice Newton steps across ALL composition-outer passes; only the [outer 0] table prints at verbosity 3)\n";
    std::cout << "  Final |g(V)|:  " << std::scientific << std::setprecision(3)
              << sol.residual << "\n";
    // LL split: the beta phase is a LIQUID -- never print it as "Vapor"
    // (Codex P0.2: V/F is reserved for a real vapour fraction).
    //  Read off the solution's KIND, never parsed out of `sol.regime`.
    const bool llSplit = sol.liquidLiquid;
    if (sol.threePhase)
    {
        //  Three phases: V_over_F holds the ALPHA fraction (the solution's
        //  packing), so the two-phase lines below would print it as V/F.
        const auto ports = vllePorts(sol, thermo.n());
        std::cout << "  V/F:           " << std::fixed << std::setprecision(6)
                  << ports.vapour.beta << "\n";
        std::cout << "  alpha (La/F):  " << ports.alpha.beta << "\n";
        std::cout << "  beta (Lb/F):   " << ports.beta.beta  << "\n";
        std::cout << "  Vapor flow V:  " << (in.F * ports.vapour.beta * 3600.0)
                  << " kmol/h\n";
        std::cout << "  L_alpha flow:  " << (in.F * ports.alpha.beta * 3600.0)
                  << " kmol/h\n";
        std::cout << "  L_beta flow:   " << (in.F * ports.beta.beta * 3600.0)
                  << " kmol/h\n";
        std::cout << "\n  Component         z    x_alpha     x_beta          y\n";
        std::cout <<   "  -----------------------------------------------------------\n";
        for (std::size_t i = 0; i < in.z.size(); ++i)
            std::cout << "  " << std::left << std::setw(14)
                      << thermo.comp(i).name()
                      << std::right << std::fixed << std::setprecision(6)
                      << "  " << std::setw(8) << in.z[i]
                      << "  " << std::setw(9) << ports.alpha.z[i]
                      << "  " << std::setw(9) << ports.beta.z[i]
                      << "  " << std::setw(9) << ports.vapour.z[i] << "\n";
        std::cout << "====================================================================\n\n";
        return;
    }
    if (llSplit)
    {
        std::cout << "  beta (Lb/F):   " << std::fixed << std::setprecision(6)
                  << sol.V_over_F << "\n";
        std::cout << "  alpha (La/F):  " << (1.0 - sol.V_over_F) << "\n";
        std::cout << "  L_beta flow:   " << (in.F * sol.V_over_F * 3600.0)
                  << " kmol/h\n";
        std::cout << "  L_alpha flow:  " << (in.F * (1.0 - sol.V_over_F) * 3600.0)
                  << " kmol/h\n";
    }
    else
    {
        std::cout << "  V/F:           " << std::fixed << std::setprecision(6)
                  << sol.V_over_F << "\n";
        std::cout << "  L/F:           " << (1.0 - sol.V_over_F) << "\n";
        std::cout << "  Vapor flow V:  " << (in.F * sol.V_over_F * 3600.0) << " kmol/h\n";
        std::cout << "  Liquid flow L: " << (in.F * (1.0 - sol.V_over_F) * 3600.0)
                  << " kmol/h\n";
    }

    std::cout << "\n  Component         z          x          y          K\n";
    std::cout <<   "  -----------------------------------------------------------\n";
    for (std::size_t i = 0; i < in.z.size(); ++i)
    {
        std::cout << "  " << std::left << std::setw(14)
                  << thermo.comp(i).name()
                  << std::right << std::fixed
                  << "  " << std::setprecision(6) << std::setw(8) << in.z[i]
                  << "  " << std::setprecision(6) << std::setw(8) << sol.x[i]
                  << "  " << std::setprecision(6) << std::setw(8) << sol.y[i]
                  << "  " << std::setprecision(4) << std::setw(8) << sol.K[i]
                  << "\n";
    }
    std::cout << "====================================================================\n\n";
}

//  WHAT THE UNIT ACCEPTS (DEV.md 4c C188 item 5, slice D): the unit models
//  whatever component it is handed, in any phase, as its sentence says; it
//  has no component-subset rule, so the sentence is the whole contract.
UnitAcceptance IsothermalFlash::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.models.sentence =
        "every component of the feed, split among the phases the package's "
        "equilibrium finds at the specified conditions (a vapour, one or "
        "two liquids, and any solid phase the case declares); a nonvolatile "
        "stays in the liquid (K = 0)";
    return a;
}


//  C1002: THE ANSWER HELD AGAINST THE GIBBS DESCENT (GibbsDescent.H).  A search
//  that found nothing takes the descent's lowest state; one that answered keeps its
//  answer unless the descent holds a LOWER one by more than `margin` (dG/RT per mole
//  of feed).  VLLE: the state must have a stable liquid, or it is no rival.
static FlashSolution againstDescent(FlashSolution sol, const FlashInput& in,
                                    const ThermoPackage& thermo,
                                    const FlashOptions& opts)
{
    if (!gibbsDescent::applies(thermo, in.z) || !sol.solidFlows.empty()) return sol;
    constexpr scalar margin = 1.0e-9;
    const bool vl = opts.phaseSet == PhaseSet::VL;
    const auto& liquid = thermo.phase(thermo.phasesOfType("liquid")[0]);
    scalar  tm = 0.0;
    sVector trialY;
    auto stable = [&](const sVector& x) -> bool
    {
        solver::StabilityStarts more;
        more.binaryMidpoints = true;
        const auto st = solver::michelsenTPD(liquid, in.T, in.P, x,
                                             solver::tmRefusalThreshold, 100, 1.0e-6, more);
        tm = st.tmMin;
        trialY = st.trialY;
        return !st.unstable;
    };

    scalar G = std::numeric_limits<scalar>::infinity();
    if (sol.converged)
    {
        auto amounts = [&](const VllePhase& f) {
            sVector a(thermo.n(), 0.0);
            if (f.beta > 0.0) for (std::size_t i = 0; i < a.size(); ++i) a[i] = f.beta * f.z[i];
            return a;
        };
        VllePorts q;
        if (vl)
        {
            q.vapour = {sol.V_over_F, sol.y, 1.0};
            q.alpha  = {1.0 - sol.V_over_F, sol.x, 0.0};
        }
        else q = vllePorts(sol, thermo.n());
        G = 0.0;
        if (q.vapour.beta > 0.0) G += gibbsDescent::mixing(amounts(q.vapour));
        if (q.alpha.beta  > 0.0) G += gibbsDescent::liquidG(thermo, in.T, in.P, amounts(q.alpha));
        if (q.beta.beta   > 0.0) G += gibbsDescent::liquidG(thermo, in.T, in.P, amounts(q.beta));
    }

    //  Every two-phase and one-phase state found, lowest first.
    auto all = gibbsDescent::states(thermo, in.T, in.P, in.z, opts.fugacityTol);
    if (!vl)
    {
        auto pairs = gibbsDescent::liquidPairs(thermo, in.T, in.P, in.z, opts.fugacityTol);
        //  A trial the stability test finds under the best pair is one more start.
        for (int round = 0; round < 2 && !pairs.empty() && !stable(pairs.front().x); ++round)
        {
            auto more = gibbsDescent::liquidPairs(thermo, in.T, in.P, in.z,
                                                  opts.fugacityTol, {trialY});
            if (more.empty() || !(more.front().G < pairs.front().G)) break;
            pairs = std::move(more);
        }
        all.insert(all.end(), pairs.begin(), pairs.end());
        std::stable_sort(all.begin(), all.end(),
                         [](const gibbsDescent::State& p, const gibbsDescent::State& q)
                         { return p.G < q.G; });
    }
    if (all.empty()) return sol;
    gibbsDescent::State s = all.front();
    if (s.G < G - margin)
    {
        //  Is the lowest state an equilibrium?  Its liquid must not split, and no
        //  vapour may form over two liquids.  If it is not, three phases lie lower:
        //  the search's own answer stands unless it is proved higher than this one
        //  (1e-6: what the three-phase search's tolerance leaves in G).
        bool holds = vl || (!s.liquidLiquid && s.V >= 1.0) || stable(s.x);
        if (holds && s.liquidLiquid)
            holds = incipientPhase::vapour(thermo, in.T, in.P, s.x,
                        thermo.Kvec(in.T, in.P, s.x, s.x)).S <= 1.0 + 1.0e-8;
        if (!holds)
        {
            if (sol.converged && s.G < G - 1.0e-6)
            {
                sol.converged = false;
                sol.regime = "VLLE flash: the state found is not the one of lowest Gibbs"
                             " energy, and the lower one was not found -- no answer is"
                             " published as one (" + sol.regime + ")";
            }
            return sol;
        }
        if (s.liquidLiquid)
        {
            const std::size_t none = static_cast<std::size_t>(-1);
            llSplit::labelByHints(opts.llAlphaRichComp == none ? 0 : opts.llAlphaRichComp,
                                  opts.llBetaRichComp == none ? thermo.n() - 1 : opts.llBetaRichComp,
                                  s.V, s.x, s.y);
            s.K.assign(thermo.n(), 1.0);
            for (std::size_t i = 0; i < thermo.n(); ++i)
                if (s.x[i] > 0.0) s.K[i] = s.y[i] / s.x[i];
        }
        const bool had = sol.converged;
        FlashSolution r;
        r.V_over_F = s.V; r.x = s.x; r.y = s.y; r.K = s.K;
        r.liquidLiquid = s.liquidLiquid;
        r.iterations = sol.iterations + s.iterations;
        r.equilibriumResidual = s.residual;
        r.residual  = (s.V > 0.0 && s.V < 1.0) ? std::abs(RR(in.z, s.K, s.V)) : 0.0;
        r.converged = true;
        r.regime = std::string(s.liquidLiquid ? "two-phase liquid (LL)"
                             : s.V <= 0.0 ? "subcooled liquid"
                             : s.V >= 1.0 ? "superheated vapor" : "two-phase")
                 + (had ? " -- of lower Gibbs energy than the state the iteration found (announced)"
                        : " -- by descent on the Gibbs energy; the iteration found no state (announced)");
        AdvisoryLog::instance().add("solver", "info", "isothermalFlash",
            had ? "the flash's iteration ended on a state that is not the one of lowest"
                  " Gibbs energy; the published one comes from a descent on it."
                : "the flash's iteration found no state; the published one comes from a"
                  " descent on the Gibbs energy.");
        if (opts.verbosity >= 2)
        {
            std::cout << "  [flash] " << r.regime << ": fraction " << std::fixed
                      << std::setprecision(6) << r.V_over_F;
            if (had) std::cout << " (dG/RT = " << std::scientific << std::setprecision(3)
                               << s.G - G << " per mole of feed)";
            std::cout << std::defaultfloat << "\n";
        }
        sol = std::move(r);
    }

    if (vl && opts.stableLiquidVL && sol.converged && sol.V_over_F < 1.0 - 1.0e-12
        && !stable(sol.x))
    {
        const bool isNew = AdvisoryLog::instance().add("solver", "warning",
            "flash liquid unstable",
            "flash: the liquid of a vapour-liquid answer is not stable: it would form"
            " two liquids, which `phaseSet VL` does not look for.  Ask for `phaseSet"
            " VLLE;` with two liquid phases in the package");
        if (isNew && opts.verbosity >= 1)
            std::cout << "\n  [flash] the liquid at T = " << in.T << " K, P = " << in.P
                      << " Pa is not stable (tm = " << std::scientific
                      << std::setprecision(3) << tm << std::defaultfloat
                      << "): it would form two liquids, which `phaseSet VL` does not"
                         " look for; `phaseSet VLLE;` does.\n";
    }
    return sol;
}

//  C1006: a VLLE search that found nothing, asked through its narrower questions.
static FlashSolution fromNarrower(FlashSolution sol, const FlashInput& in,
                                  const ThermoPackage& thermo, const FlashOptions& opts)
{
    if (sol.converged || thermo.hasReactiveEquilibrium() || thermo.vleWorld() == "phiPhi"
        || !thermo.hasVapourModel() || !thermo.phasesOfType("solid").empty()) return sol;
    const auto liquids = thermo.phasesOfType("liquid");
    if (liquids.size() < 2) return sol;
    FlashOptions o = opts;
    o.verbosity = 0; o.certifyLiquids = false; o.stableLiquidVL = false;
    o.phaseSet = PhaseSet::VL;
    const FlashSolution vl = IsothermalFlash::solveCore(in, thermo, o);
    if (!vl.converged || !(vl.V_over_F > 0.0 && vl.V_over_F < 1.0)) return sol;
    FlashInput drum = in;
    drum.z = vl.x;
    o.phaseSet = PhaseSet::LL;
    const FlashSolution ll = IsothermalFlash::solveCore(drum, thermo, o);
    if (!ll.converged || !ll.liquidLiquid) return sol;
    const auto r = gibbsDescent::threePhases(thermo, in.T, in.P, in.z, vl.y, ll.x, ll.y,
                                             opts.fugacityTol);
    if (!r.converged) return sol;
    for (const auto& x : {r.xA, r.xB})
        if (solver::michelsenTPD(thermo.phase(liquids[0]), in.T, in.P, x).unstable) return sol;
    FlashSolution s;
    s.threePhase = true;
    s.V_over_F   = r.betaA;                      // the packing of a three-phase answer
    s.betaVapor  = r.betaV;
    s.x = r.xA; s.y = r.xB; s.xVapor = r.y;
    s.K.assign(thermo.n(), 1.0);
    for (std::size_t i = 0; i < thermo.n(); ++i) if (s.x[i] > 0.0) s.K[i] = s.y[i] / s.x[i];
    s.iterations = sol.iterations + vl.iterations + ll.iterations + r.iterations;
    s.equilibriumResidual = s.residual = r.residual;
    s.converged  = true;
    s.regime     = "three-phase (V + L\u03b1 + L\u03b2, from the vapour-liquid answer and its"
                   " liquid's split; the search found no state, announced)";
    AdvisoryLog::instance().add("solver", "info", "isothermalFlash VLLE",
        "the three-phase search found no state; the published one starts from the"
        " vapour-liquid answer and the split of its liquid, all three phases at equal"
        " fugacities, both liquids passing the stability test.");
    if (opts.verbosity >= 2)
        std::cout << "  [flash] " << s.regime << ": max |d ln f| = " << std::scientific
                  << std::setprecision(2) << r.residual << std::defaultfloat << " after "
                  << r.iterations << " passes.\n";
    return s;
}

//  C655: the search, then the liquid stability certificate (see
//  LiquidCertificate.H).  Sub-solves of the search clear the flag.
FlashSolution
IsothermalFlash::solveCore(const FlashInput&    in,
                           const ThermoPackage& thermo,
                           const FlashOptions&  opts)
{
    FlashSolution sol = solveSearch(in, thermo, opts);
    if (opts.phaseSet == PhaseSet::VL)
        return opts.stableLiquidVL || !sol.converged
            ? againstDescent(std::move(sol), in, thermo, opts) : sol;
    if (opts.phaseSet == PhaseSet::VLLE)
        sol = fromNarrower(againstDescent(std::move(sol), in, thermo, opts), in, thermo, opts);
    if (!(opts.certifyLiquids && opts.phaseSet != PhaseSet::VL)) return sol;
    //  C655 slice 1b: an UNSTABLE verdict restarts the search from the
    //  certificate's point, at most twice, then re-certifies.
    constexpr int maxRounds = 2;
    int round = 0;
    FlashOptions o = opts;
    for (;;)
    {
        const bool restartable = round < maxRounds;
        const LiquidCertificateVerdict v = applyLiquidCertificate(
            sol, thermo, in.T, in.P, opts.verbosity,
            opts.certifyLiquidsAnnounced, restartable);
        if (!(restartable && sol.converged
              && v.cert.verdict == solver::StabilityVerdict::Unstable
              && v.cert.point.size() == thermo.n()))
        {
            noteRestartInRefusal(sol, round);
            return sol;
        }
        ++round;
        const FlashSolution before = sol;
        o.extraLiquidTrials.push_back(v.cert.point);
        //  The route that consumes trial compositions is the stability-driven
        //  one, whatever the case declared (announced below).
        const bool routeChanged = !o.llTpdFirst;
        o.llTpdFirst = true;
        sol = solveSearch(in, thermo, o);
        announceCertificateRestart(sol, v.cert.point, thermo, opts.verbosity, round,
                                   routeChanged);
        if (!sol.converged)
        {
            //  the restarted search found nothing: refuse the first answer by name
            sol = before;
            applyLiquidCertificate(sol, thermo, in.T, in.P, opts.verbosity,
                                   opts.certifyLiquidsAnnounced, false);
            noteRestartInRefusal(sol, round);
            return sol;
        }
    }
}

} // namespace Choupo
