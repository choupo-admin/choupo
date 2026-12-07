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

//  C566 S3: moved VERBATIM out of DistillationColumn.cpp; the shared declarations are in ColumnInternal.H.

#include "unitOperations/distillation/ColumnInternal.H"
#include <sstream>
#include <stdexcept>
#include <iomanip>

namespace Choupo
{
namespace columnInternal
{

// Thomas algorithm: solves a tridiagonal system in-place.
//   A_j * x_{j-1} + B_j * x_j + C_j * x_{j+1} = D_j
// A_0 and C_{N-1} are ignored.  All vectors have size N.
sVector thomas(const sVector& A,
               const sVector& B,
               const sVector& C,
               sVector D)
{
    const std::size_t N = B.size();
    sVector C_(N, 0.0), D_(N, 0.0);
    C_[0] = C[0] / B[0];
    D_[0] = D[0] / B[0];
    for (std::size_t j = 1; j < N; ++j)
    {
        scalar denom = B[j] - A[j] * C_[j-1];
        C_[j] = (j+1 < N) ? C[j] / denom : 0.0;
        D_[j] = (D[j] - A[j] * D_[j-1]) / denom;
    }
    sVector x(N);
    x[N-1] = D_[N-1];
    for (std::size_t k = 1; k < N; ++k)
    {
        std::size_t j = N - 1 - k;
        x[j] = D_[j] - C_[j] * x[j+1];
    }
    return x;
}

} // namespace columnInternal
} // namespace Choupo

namespace Choupo
{
using namespace columnInternal;

int DistillationColumn::solveWangHenke(const DictPtr& dict,
                                  const ThermoPackage& thermo,
                                  int verbosity)
{
    auto operDict = dict->subDict("operation");   columnTypedProperties::refuse(operDict, "DistillationColumn '" + dict->name() + "': ");   // C398 A4

    // Capability boundary, made LOUD (no silent crutch): multiple feeds and
    // side draws live only in the simultaneous MESH.  The Wang-Henke
    // tridiagonal sweep takes a single feed --- so REFUSE clearly here rather
    // than silently ignore a `feeds`/`sideDraws` block the user wrote.
    if (operDict->found("feeds") || operDict->found("sideDraws")
        || dict->found("reaction") || dict->found("inputStreams"))
        throw std::runtime_error("DistillationColumn: multiple feeds (`inputs (...)` / "
            "`feeds`), side draws, or reactive distillation require `model "
            "simultaneous;` --- the Wang-Henke method handles a single feed only.");

    // ---- Feed ----------------------------------------------------------
    auto feedDict = dict->subDict("feed");
    auto compDict = dict->subDict("composition");
    const scalar F  = feedDict->lookupScalar("F", Dims::molarFlow);
    const scalar Tf = feedDict->lookupScalar("T", Dims::temperature);
    const scalar P  = operDict->lookupScalarOrDefault("P",
                          feedDict->lookupScalar("P", Dims::pressure),
                          Dims::pressure);

    const std::size_t n = thermo.n();
    sVector z(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        std::size_t i = thermo.indexOf(key);
        z[i] = compDict->lookupScalar(key);
        zsum += z[i];
    }
    for (auto& v : z) v /= zsum;

    // ---- Column spec ---------------------------------------------------
    const int    Nint     = static_cast<int>(operDict->lookupScalar("nStages"));
    const int    NFint    = static_cast<int>(operDict->lookupScalar("feedStage"));
    const std::size_t N   = static_cast<std::size_t>(Nint);
    const std::size_t NF  = static_cast<std::size_t>(NFint);   // 1-based
    const scalar R        = operDict->lookupScalar("refluxRatio");
    const scalar D        = operDict->lookupScalar("distillateRate", Dims::molarFlow);
    //  THE FEED'S THERMAL STATE COMES FROM THE STREAM (2026-09-12).  It used
    //  to be `operDict->lookupScalarOrDefault("feedQuality", 1.0)` -- a second
    //  home, defaulted, never reconciled.  See `resolveFeedThermalState` above
    //  for what that cost.  `feedQuality` is now a CROSS-CHECK only: present
    //  and agreeing, it is silent; present and disagreeing, it refuses.
    //  C235: a stream feed is resolved and priced at ITS pressure, not the
    //  column's (the letdown is the stage's adiabatic flash).
    const scalar Pfeed = feedDict->lookupScalarOrDefault("P", P, Dims::pressure);
    const FeedThermalState feedState =
        resolveFeedThermalState(feedDict, Tf, Pfeed, z, thermo, dict->name());
    //  The column's one enthalpy surface, and the CMO q read off it (C169).
    const ColumnEnthalpy hs = columnEnthalpySurface(thermo, P, {{Tf, z}});
    const CmoFeedQuality feedQ = cmoFeedQuality(feedState, Tf, Pfeed, P, z, thermo, hs);
    announceFeedQuality(dict->name(),
                        feedDict->lookupWordOrDefault("streamName", "the feed"),
                        feedState, feedQ, Tf, verbosity);
    refuseContradictoryFeedQuality(operDict, feedDict, feedState, feedQ, Tf,
                                   dict->name());
    const scalar q        = feedQ.q;

    // Strictly INSIDE the cascade: NF == N (feed onto the bottom stage)
    // walked the Wang-Henke arrays out of bounds and SEGFAULTED (found live
    // by the Front-4c integer enumeration probing nStages below the feed).
    // The guard now states what the algorithm actually supports, with the
    // remedy in the message -- never a crash.
    if (NFint < 1 || NFint >= Nint)
        throw std::runtime_error("DistillationColumn: feedStage ("
            + std::to_string(NFint) + ") must lie in 1.." + std::to_string(Nint - 1)
            + " (strictly above the bottom stage; nStages = "
            + std::to_string(Nint) + ").  Raise nStages or lower feedStage.");

    const CondenserType condenser = readCondenserType(operDict, dict->name(), verbosity);
    if (condenser == CondenserType::decanter)
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `condenser { type decanter; }`"
            " is built for `model simultaneous;` and `model fullMESH;` only (%s)."
            "  Use one of those, or `type total` and a `splitter` after the distillate.");
    const bool partialCond = (condenser == CondenserType::partial);
    if (partialCond && NFint == 1)
        throw std::runtime_error("DistillationColumn '" + dict->name()
            + "': `feedStage 1` with `condenser { type partial; }` puts the feed"
            " INTO the partial condenser, which this column does not model (its"
            " duty would have to price the feed).  Feed stage 2, or declare a"
            " total condenser, under which stage 1 is the top tray.");

    const scalar B  = F - D;
    if (B <= 0.0)
        throw InfeasibleTrial(columnDiagnosis::noBottomsSentence(dict->name(), F, D, 0.0) + "  (B = F - D <= 0, infeasible trial)");

    //  SUBCOOLED REFLUX (`refluxTemperature`, total condenser).  A plant's
    //  condenser usually returns its reflux BELOW the bubble point.  The cold
    //  reflux is heated to saturation on the top tray by condensing vapour
    //  there, so the liquid that runs down the rectifying section is larger
    //  than the reflux that was pumped in:
    //
    //      L_internal = L_external (1 + phi)
    //      phi = [hL(x_D, T_bubble) - hL(x_D, T_reflux)]
    //            / [hV(x_D, T_1)     - hL(x_D, T_bubble)]
    //
    //  `refluxRatio` stays the EXTERNAL ratio (what a flow meter reads); the
    //  overhead vapour into the condenser stays (R + 1) D by the condenser's
    //  own balance.  With a total condenser y_1 = x_D, so the top tray's
    //  component balance is exact with the internal ratio.  phi needs the
    //  converged x_D and T_1, so the column is solved, phi is evaluated, and
    //  the column is solved again until phi stops moving (announced).
    const bool   hasRefluxT = operDict->found("refluxTemperature");
    const scalar T_reflux   = hasRefluxT
        ? operDict->lookupScalar("refluxTemperature", Dims::temperature) : 0.0;
    if (hasRefluxT && partialCond)
        throw std::runtime_error("DistillationColumn '" + dict->name()
            + "': `refluxTemperature` declares a subcooled reflux, which only a"
              " TOTAL condenser returns; a partial condenser is an equilibrium"
              " stage and its reflux leaves saturated.  Remove the key or"
              " declare `condenser total;`.");
    if (!hasRefluxT) { subcoolPhi_ = 0.0; subcoolPass_ = 0; }
    const scalar R_int = R * (1.0 + subcoolPhi_);

    const scalar Ll  = R_int * D;            // L above feed
    const scalar Vl  = (R_int + 1.0) * D;    // V above feed
    const scalar Lp  = Ll + q * F;       // L below feed (L')
    const scalar Vp  = Vl - (1.0 - q) * F;
    if (Vp <= 0.0)
        throw std::runtime_error(
            "DistillationColumn: vapour flow below feed is non-positive");
    if (Lp <= 0.0)
        throw std::runtime_error("DistillationColumn '" + dict->name()
            + "': the liquid flow below the feed is non-positive (L' = L + q F"
            " with q = " + std::to_string(q) + ", a superheated feed that"
            " evaporates more liquid than the reflux brings down).  Raise the"
            " reflux or feed the vapour lower.");

    // ---- Convergence config -------------------------------------------
    //  THE STOP IS DECIDED BY THE BALANCES, NOT BY THE STEP (2026-09-28,
    //  DEV.md §5 A7 item (5)).  Wang-Henke is successive substitution, not a
    //  Newton: each pass solves the stage balances EXACTLY at the previous
    //  pass's K, then normalises x and moves T to the bubble point, and the
    //  error contracts by a constant factor per pass (0.64 on column01, close
    //  to 1 on a close-boiling splitter).  It used to stop when max|dx|
    //  between passes fell under `compositionTol` -- a statement about the
    //  STEP -- and a slowly contracting column is still a long way from its
    //  fixed point when its step is small: the corpus published columns whose
    //  balances were open by 2.5e-8 of the feed (column01) and 8.6e-7
    //  (pareto01's representative pass) while saying "Converged: yes".
    //
    //  So the stop is the `solver/Convergence.H` rule applied by hand, the
    //  same one the MESH uses: normalise by the terms the equation balances.
    //  Summed over the stages a column's component balances telescope to
    //  feed = products, so each balance is measured as a fraction of the
    //  feed.  A pass is accepted only when, on the state it will PUBLISH,
    //    * every stage's component balance (y = K x, the published profile)
    //      closes to `balanceTol` of the feed,
    //    * the column's own balance over its ports (the published distillate
    //      and bottoms) closes to `balanceTol` of the feed,
    //    * every bubble point |Sum_i K_i x_i - 1| closes to `bubbleTol`,
    //    * and the step is under `compositionTol` -- a DECLARED control, so it
    //      is still honoured, now as one condition among four.
    //  1e-9 is the MESH's own number, so one fraction means the same on both
    //  column models.  The inner bubble-point Newton is solved to 1e-12,
    //  nested well under the outer test: at its old 1e-8 the bubble point
    //  stopped moving once the per-pass change in x put |Sum K x - 1| under
    //  1e-8 at the old T, and the balances stalled at ~4e-9 on column01.
    const int    maxOuter = solver::requireIterationBudget(dict->lookupScalarOrDefault("maxOuterIter", 200), "distillationColumn maxOuterIter");
    const scalar tolX     = dict->lookupScalarOrDefault("compositionTol", 1.0e-6);
    constexpr scalar balanceTol     = 1.0e-9;   // a fraction of the feed
    constexpr scalar bubbleTol      = 1.0e-9;   // |Sum_i K_i x_i - 1| on every stage
    constexpr scalar bubbleSolveTol = 1.0e-12;  // the nested bubble-point Newton

    // ---- Initial T profile (linear) -----------------------------------
    // Heuristic: T_top ≈ Tf - 10, T_bot ≈ Tf + 10 (refined by bubble-point)
    sVector T(N);
    for (std::size_t j = 0; j < N; ++j)
    {
        scalar a = static_cast<scalar>(j) / static_cast<scalar>(N - 1);
        T[j] = (Tf - 5.0) + a * 20.0;
    }

    // ---- Initial x profile (linear in z) ------------------------------
    // For light/heavy intuition we use the same feed composition at all
    // stages; the iteration refines it.
    std::vector<sVector> x(N, z);

    //  ...unless the CASE declared the interior.  Both routes announce; the
    //  declared one replaces T and x wholesale and refuses a declaration that
    //  does not describe this column.
    seedFromDeclaredInterior(N, thermo, T, x, verbosity, "WangHenke");
    //  A LATER SUBCOOLED-REFLUX PASS starts from the interior the previous
    //  pass converged to: only the internal traffic moved (phi), so the
    //  answer is near it, and the linear seed would cost the whole cascade's
    //  iterations again (the Klemola splitter: 762 + 597 + 597 outer passes).
    //  The stop is still decided by the balances, so the answer is unchanged.
    if (subcoolPass_ > 0 && subcoolWarmT_.size() == N && subcoolWarmX_.size() == N
        && !subcoolWarmX_.empty() && subcoolWarmX_[0].size() == z.size())
    {
        T = subcoolWarmT_;
        x = subcoolWarmX_;
        if (verbosity >= 2)
            std::cout << "  [seed] subcooled-reflux pass " << (subcoolPass_ + 1)
                      << ": the interior starts from the previous pass's converged"
                         " profile (only the internal traffic moved)\n";
    }
    if (verbosity >= 1)
        std::cout << cmoModelLine(dict->name());

    if (verbosity >= 2)
    {
        std::ostringstream m;                      // leave std::cout's format as found
        m << std::scientific << std::setprecision(1)
          << "  [solver] Wang-Henke: the stop is decided by the BALANCES, not"
             " the step -- every stage's component balance and the column's"
             " own balance over its ports close to " << balanceTol
          << " of the feed (" << std::setprecision(4) << F
          << " kmol/s), every bubble point |Sum K x - 1| to "
          << std::setprecision(1) << bubbleTol << ", and the composition step"
             " max|dx| is under compositionTol (" << tolX << ").  Successive"
             " substitution converges linearly, so a small step alone does"
             " not close a balance.\n";
        std::cout << m.str();
    }
    if (verbosity >= 3)
    {
        std::cout << "DistillationColumn  N=" << N
                  << "  feedStage=" << NF
                  << "  R=" << R << "  D=" << D
                  << "  B=" << B << "  q=" << q << "  P=" << (P * 1.0e-5) << " bar\n"
                  << "   Pass      max|Δx|      balance/F         T_top       T_bottom\n"
                  << "   ----    -----------   -----------    -----------    -----------\n";
    }

    // ---- MURPHREE TRAY EFFICIENCY (declared, never guessed) ------------
    //  Up to here every stage is an EQUILIBRIUM stage: the vapour leaving it is in
    //  equilibrium with the liquid leaving it.  No real tray achieves that -- the
    //  vapour spends a finite time in the froth.  Murphree measured the shortfall
    //  on the VAPOUR side:
    //
    //      y_j = E_MV . y*_j  +  (1 - E_MV) . y_{j+1},        y*_j = K_j x_j
    //
    //  i.e. the vapour leaving tray j travels a fraction E_MV of the way from what
    //  entered (y_{j+1}) to what equilibrium would give (y*_j).  E_MV = 1 is the
    //  ideal stage and every existing case keeps that default, byte for byte.
    //
    //  E_MV is a DECLARED number, like the orifice coefficient and the weep-point
    //  constant in the hydraulics: it comes from a correlation, a chart, or plant
    //  data, and it is the student's to own.  Choupo will not invent it.
    //
    //  With efficiency, `nStages` counts REAL TRAYS, not ideal stages -- which is
    //  what the hydraulics pass then sizes.  The condenser and the reboiler stay
    //  equilibrium devices (they are not trays).
    const scalar Emv = operDict->lookupScalarOrDefault("murphreeEfficiency", 1.0);
    if (Emv <= 0.0)
        throw std::runtime_error("DistillationColumn: murphreeEfficiency must be "
            "POSITIVE -- a tray that transfers nothing is not a tray");
    //  E_MV ABOVE 1 IS PHYSICAL, and refusing it was a modelling claim, not a
    //  guard.  The Murphree VAPOUR efficiency compares the vapour leaving a tray
    //  with equilibrium against that tray's OUTLET liquid.  On a large
    //  cross-flow tray the liquid is not well mixed: it enters rich and leaves
    //  lean, so the vapour has been in contact with liquid richer than the
    //  outlet, and E_MV > 1 follows without anything exceeding equilibrium
    //  anywhere.  Measured routinely on industrial trays -- Klemola & Ilme, IECR
    //  35 (1996) 4579 report 119.1 % on a 2.9 m i-butane/n-butane fractionator
    //  and cite Sakata & Yanagi (1979) measuring a little under 120 % on a
    //  1.2 m column.  The old bound (0, 1] would have refused that column's own
    //  measurement.
    //
    //  There is NO ceiling the engine can check from the declared inputs: the
    //  plug-flow limit depends on the point efficiency and on lambda = mV/L,
    //  neither of which a declared E_MV carries.  So this announces rather than
    //  bounds, and says which of the two it is doing.
    if (Emv > 1.0 && verbosity >= 1)
        std::cout << "  [column] Murphree vapour efficiency E_MV = " << Emv
                  << " EXCEEDS 1.  That is physical on a cross-flow tray whose"
                     " liquid is not well mixed (the vapour meets liquid richer"
                     " than the outlet), and is measured on industrial columns."
                     "  NOT CHECKED: the plug-flow ceiling, which needs the point"
                     " efficiency and mV/L -- neither is declared here.\n";
    if (Emv < 1.0 && verbosity >= 2)
        std::cout << "  Murphree vapour efficiency E_MV = " << Emv
                  << "  -- the " << (N - 1) << " trays are REAL trays, not ideal stages\n";

    int outerIt = 0;
    scalar maxDx = 0.0;
    bool   converged = false;

    //  y from the PREVIOUS outer pass.  The Murphree relation couples tray j to the
    //  vapour rising from j+1, which would destroy the tridiagonal structure if it
    //  were an unknown.  Lag it one pass: the linear solve keeps its shape, and at
    //  convergence y^old == y, so the converged profile satisfies Murphree EXACTLY.
    //  Honest, and visible: the outer loop is what pays for it.
    std::vector<sVector> yPrev(N, sVector(n, 0.0));
    bool haveY = false;
    std::vector<sVector> Keff(N, sVector(n, 1.0));
    //  THE STAGES' EQUILIBRIUM K AT THEIR OWN VAPOURS (C169 item 2), kept out
    //  of the loop so the published profile reads the K the stop was taken
    //  on.  `yVap` is each stage's incipient vapour from the previous pass:
    //  the warm seed of the next K, and the vapour the bubble-point update
    //  prices phi at (lagged one pass -- at a fixed point it is the vapour).
    const bool nonIdealVapour = vapourFugacityDependsOnY(thermo);
    std::vector<sVector> Kst(N, sVector(n, 1.0));
    std::vector<sVector> yVap;
    bool vapourConverged = true;

    //  THE RESIDUALS OF THE STATE THE COLUMN WOULD PUBLISH, as fractions of
    //  the feed (see the convergence config above).  The CMO traffic of the
    //  tridiagonal below: stage j (0-based) sends L_j down and V_j up, with the
    //  feed stage's liquid already L' and its vapour still V; the top stage
    //  sends D overhead (the total condenser returns the reflux), the reboiler
    //  sends B out.  y_j = Keff_j x_j is the vapour the profile publishes, and
    //  the distillate is y_1 normalised -- exactly what the report below
    //  writes -- so the port residual is the closure a reader recomputes from
    //  the result.
    const std::size_t jFeed = NF - 1;
    auto Lstage = [&](std::size_t j) { return (j < jFeed)  ? Ll : Lp; };
    auto Vstage = [&](std::size_t j) { return (j <= jFeed) ? Vl : Vp; };
    scalar resStage = 0.0, resPort = 0.0, resBubble = 0.0;
    auto residuals = [&](const std::vector<sVector>& Keq, const std::vector<sVector>& Kpub)
    {
        resStage = resPort = resBubble = 0.0;
        std::vector<sVector> y(N, sVector(n, 0.0));
        for (std::size_t j = 0; j < N; ++j)
        {
            scalar s = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                y[j][i] = Kpub[j][i] * x[j][i];
                s      += Keq[j][i]  * x[j][i];
            }
            resBubble = std::max(resBubble, std::abs(s - 1.0));
        }
        sVector yD = y[0];
        {
            scalar s = 0.0;
            for (auto v : yD) s += v;
            if (s > 0.0) for (auto& v : yD) v /= s;
        }
        for (std::size_t i = 0; i < n; ++i)
        {
            for (std::size_t j = 0; j < N; ++j)
            {
                scalar in = (j == jFeed) ? F * z[i] : 0.0;
                if (j > 0)     in += Lstage(j-1) * x[j-1][i];
                if (j + 1 < N) in += Vstage(j+1) * y[j+1][i];
                const scalar out = ((j + 1 < N) ? Lstage(j) : B) * x[j][i]
                                 + ((j == 0)     ? D : Vstage(j)) * y[j][i];
                resStage = std::max(resStage, std::abs(in - out) / F);
            }
            resPort = std::max(resPort,
                               std::abs(F * z[i] - D * yD[i] - B * x[N-1][i]) / F);
        }
    };

    for (outerIt = 0; ; ++outerIt)
    {
        // 1. K-matrix at current (T, x), each stage's at its own vapour
        std::vector<sVector>& K = Kst;
        vapourConverged = true;
        for (std::size_t j = 0; j < N; ++j)
        {
            bool okj = true;
            K[j] = stageVapourK(thermo, T[j], P, x[j],
                                yVap.empty() ? nullptr : &yVap[j], &okj);
            vapourConverged = vapourConverged && okj;
        }
        if (nonIdealVapour)
        {
            yVap.resize(N);
            for (std::size_t j = 0; j < N; ++j) yVap[j] = normalisedVapour(K[j], x[j]);
        }

        // 1b. Fold the tray efficiency into an EFFECTIVE K, so that y_j = Keff_j x_j
        //     carries the Murphree relation without changing a single equation below.
        Keff = K;
        if (Emv != 1.0)
            //  The reboiler is not a tray, and neither is a PARTIAL condenser:
            //  both are equilibrium stages by definition, so E_MV = 1 there.
            for (std::size_t j = partialCond ? 1 : 0; j + 1 < N; ++j)
                for (std::size_t i = 0; i < n; ++i)
                {
                    const scalar xj = x[j][i];
                    if (xj <= 1.0e-12) continue;           // absent component: y ~ 0 either way
                    const scalar yDown = haveY ? yPrev[j+1][i] : K[j+1][i] * x[j+1][i];
                    Keff[j][i] = std::max(0.0, Emv * K[j][i] + (1.0 - Emv) * yDown / xj);
                }

        // 1c. The stop, taken on the state the previous pass left (the one the
        //     report will publish if we stop here), never on the step alone.
        residuals(K, Keff);
        if (outerIt > 0)
        {
            const scalar balance = std::max(resStage, resPort);
            recordResidual(balance);                 // feed-normalised, like the MESH's
            converged = balance   <= balanceTol
                     && resBubble <= bubbleTol
                     && maxDx     <  tolX;
            if (verbosity >= 3 && (outerIt < 7 || outerIt % 5 == 0 || converged))
                std::cout << "   " << std::setw(4) << outerIt
                          << "    " << std::scientific << std::setprecision(3)
                          << std::setw(11) << maxDx
                          << "   " << std::setw(11) << balance
                          << "    " << std::fixed << std::setprecision(2)
                          << std::setw(11) << T[0]
                          << "    " << std::setw(11) << T[N-1] << "\n";
            if (converged) break;
        }
        if (outerIt >= maxOuter) break;

        // 2. Solve tridiagonal per component i
        std::vector<sVector> x_new(N, sVector(n, 0.0));
        for (std::size_t i = 0; i < n; ++i)
        {
            sVector A(N, 0.0), Bv(N, 0.0), C(N, 0.0), Dv(N, 0.0);
            // Stage 1 (top): A=0, B = L + D*K_1, C = -V*K_2
            Bv[0] =  Ll + D * Keff[0][i];
            C[0]  = -Vl * Keff[1][i];
            // Stages 2..NF-1 above feed
            for (std::size_t j = 1; j + 1 < NF; ++j)
            {
                A[j]  = -Ll;
                Bv[j] =  Ll + Vl * Keff[j][i];
                C[j]  = -Vl * Keff[j+1][i];
            }
            // Feed stage (NF, 1-based → index NF-1)
            std::size_t jf = NF - 1;
            if (jf > 0)
            {
                A[jf]  = -Ll;
                Bv[jf] =  Lp + Vl * Keff[jf][i];
                C[jf]  = -Vp * Keff[jf+1][i];
                Dv[jf] =  F * z[i];
            }
            else
            {
                // Feed is at stage 1 — treat similarly to top with feed term.
                Bv[0] = Lp + D * Keff[0][i];
                Dv[0] = F * z[i];
                C[0]  = -Vp * Keff[1][i];
            }
            // Stages NF+1.. N-1 below feed
            for (std::size_t j = jf + 1; j + 1 < N; ++j)
            {
                A[j]  = -Lp;
                Bv[j] =  Lp + Vp * Keff[j][i];
                C[j]  = -Vp * Keff[j+1][i];
            }
            // Stage N (reboiler): A = -L', B = V*K_N + B
            A[N-1]  = -Lp;
            Bv[N-1] =  Vp * Keff[N-1][i] + B;

            sVector xi = thomas(A, Bv, C, Dv);
            for (std::size_t j = 0; j < N; ++j) x_new[j][i] = std::max(xi[j], 0.0);
        }

        // 3. Normalise x at each stage
        for (std::size_t j = 0; j < N; ++j)
        {
            scalar s = 0.0;
            for (auto v : x_new[j]) s += v;
            if (s > 0.0) for (auto& v : x_new[j]) v /= s;
        }

        // 3b. The vapour this pass actually produced -- the lag term for the next.
        if (Emv != 1.0)
        {
            for (std::size_t j = 0; j < N; ++j)
            {
                scalar sy = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                { yPrev[j][i] = Keff[j][i] * x_new[j][i]; sy += yPrev[j][i]; }
                if (sy > 0.0) for (auto& v : yPrev[j]) v /= sy;
            }
            haveY = true;
        }

        // 4. Update T at each stage via bubble-point
        for (std::size_t j = 0; j < N; ++j)
            T[j] = bubbleT(thermo, x_new[j], P, T[j], bubbleSolveTol,
                           nonIdealVapour ? &yVap[j] : nullptr);

        // 5. Convergence
        maxDx = 0.0;
        for (std::size_t j = 0; j < N; ++j)
            for (std::size_t i = 0; i < n; ++i)
                maxDx = std::max(maxDx, std::abs(x_new[j][i] - x[j][i]));

        x = x_new;
    }

    // ---- Distillate composition: x_D = y_1, the vapour leaving the TOP TRAY.
    //  With E_MV < 1 that is Keff_1 x_1, not the equilibrium K_1 x_1: a real top
    //  tray hands the condenser a vapour it never fully equilibrated with.
    if (!vapourConverged) announceUnconvergedVapour(dict->name());
    auto K1 = (Emv != 1.0) ? Keff[0] : Kst[0];
    sVector xD(n);
    for (std::size_t i = 0; i < n; ++i) xD[i] = K1[i] * x[0][i];
    {
        scalar s = 0.0; for (auto v : xD) s += v;
        if (s > 0.0) for (auto& v : xD) v /= s;
    }

    // ---- Stage profile (consumed by the GUI's profile plot) -----------
    //  xAxis: 1-indexed stage number, matching the printed table.
    //  Columns: T, x_<comp>, y_<comp>.  y is the equilibrium vapour
    //  composition at the stage's (T, x), i.e. y_{j,i} = K_{j,i} x_{j,i}
    //  after a per-stage K solve.
    profile_ = UnitProfile{};
    profile_.xAxis = "stage";
    profile_.columns["stage"].reserve(N);
    profile_.columns["T"].reserve(N);
    for (std::size_t i = 0; i < n; ++i)
    {
        profile_.columns["x_" + thermo.comp(i).name()].reserve(N);
        profile_.columns["y_" + thermo.comp(i).name()].reserve(N);
    }
    for (std::size_t j = 0; j < N; ++j)
    {
        const auto Kj = (Emv != 1.0) ? Keff[j] : Kst[j];
        profile_.columns["stage"].push_back(static_cast<scalar>(j + 1));
        profile_.columns["T"].push_back(T[j]);
        for (std::size_t i = 0; i < n; ++i)
        {
            profile_.columns["x_" + thermo.comp(i).name()].push_back(x[j][i]);
            profile_.columns["y_" + thermo.comp(i).name()].push_back(Kj[i] * x[j][i]);
        }
    }
    profile_.markers.push_back({static_cast<scalar>(NF), "feed"});

    // ---- Report --------------------------------------------------------
    std::cout << "\n========================  DistillationColumn  =====================\n"
              << "  Converged:     " << (converged ? "yes" : "NO") << "\n"
              << "  Outer iter.:   " << outerIt << "\n"
              << "  Final max|Δx|: " << std::scientific << std::setprecision(3)
              << maxDx << "   (compositionTol " << tolX << ")\n"
              << "  Stage balance: " << resStage << "   of the feed (tolerance "
              << balanceTol << ")\n"
              << "  Port balance:  " << resPort << "   of the feed (tolerance "
              << balanceTol << ")\n"
              << "  Bubble point:  " << resBubble << "   |Sum K x - 1| (tolerance "
              << bubbleTol << ")\n\n"
              << "  Stage-by-stage profile  (T, x_i):\n"
              << "    stage      T [K]      ";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "x(" << thermo.comp(i).name() << ")  ";
    std::cout << "\n";
    for (std::size_t j = 0; j < N; ++j)
    {
        std::cout << "    " << std::setw(4) << (j+1) << "    "
                  << std::fixed << std::setprecision(2)
                  << std::setw(8) << T[j] << "   ";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << " " << std::setw(7) << std::setprecision(5)
                      << x[j][i];
        if (j+1 == NF) std::cout << "  ← feed";
        if (j+1 == 1)  std::cout << "  (top)";
        if (j+1 == N)  std::cout << "  (reboiler)";
        std::cout << "\n";
    }
    std::cout << "\n  Products:\n"
              << "    Distillate  D = " << std::fixed << std::setprecision(4)
              << (D * 3600.0) << " kmol/h  T = " << T[0] << " K\n"
              << "      x_D = ";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << thermo.comp(i).name() << "=" << std::setprecision(5)
                  << xD[i] << "  ";
    std::cout << "\n    Bottoms     B = " << (B * 3600.0) << " kmol/h  T = "
              << T[N-1] << " K\n"
              << "      x_B = ";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << thermo.comp(i).name() << "=" << x[N-1][i] << "  ";
    std::cout << "\n=====================================================================\n\n";

    // ---- Produced streams (order: distillate, bottoms) ----------------
    produced_.clear();
    ProcessStream dStream = makeDistillate(thermo, xD, D, P, T[0], condenser);
    scalar subcooling_K = 0.0;
    if (hasRefluxT)
    {
        const scalar T_bub = dStream.T;
        if (!dStream.phasePinned)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': `refluxTemperature` needs the distillate's bubble point,"
                  " and it was not solved for this package (see the"
                  " [distillate] announcement).  Remove the key.");
        if (T_reflux > T_bub)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': refluxTemperature " + std::to_string(T_reflux)
                + " K is ABOVE the distillate's bubble point "
                + std::to_string(T_bub) + " K at the column pressure; a total"
                  " condenser cannot return a liquid hotter than that.");
        const scalar sensible = hs.hL(xD, T_bub) - hs.hL(xD, T_reflux);
        const scalar latent   = hs.hV(xD, T[0])  - hs.hL(xD, T_bub);
        const scalar phiNew   = sensible / latent;
        if (std::abs(phiNew - subcoolPhi_) > 1.0e-7 && subcoolPass_ < 12)
        {
            std::cout << "  [subcooled reflux] pass " << (subcoolPass_ + 1)
                      << ": reflux " << (T_bub - T_reflux) << " K below its"
                         " bubble point; internal/external reflux = 1 + phi, phi "
                      << subcoolPhi_ << " -> " << phiNew
                      << "; solving the column again on that traffic.\n";
            subcoolPhi_ = phiNew;
            ++subcoolPass_;
            subcoolWarmT_ = T;
            subcoolWarmX_ = x;
            return solveModel(dict, thermo, verbosity);
        }
        if (std::abs(phiNew - subcoolPhi_) > 1.0e-7)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': the subcooled-reflux traffic did not settle in 12 passes.");
        subcoolPass_ = 0;
        subcoolWarmT_.clear();
        subcoolWarmX_.clear();
        subcooling_K = T_bub - T_reflux;
        //  The reflux and the distillate leave the same drum: the distillate
        //  is that subcooled liquid too, and the condenser removes its
        //  sensible heat as well.
        dStream.T = T_reflux;
    }
    produced_.push_back(dStream);

    ProcessStream bStream;
    bStream.name = "bottoms";
    bStream.F    = B;
    bStream.T    = T[N-1];
    bStream.P    = P;
    bStream.z    = x[N-1];
    bStream.vf   = 0.0;
    //  The reboiler is an EQUILIBRIUM STAGE, so its liquid leaves at that
    //  stage's own bubble point -- a declaration, for the same reason the
    //  distillate's is one.  See `makeDistillate`.
    bStream.phasePinned = true;
    produced_.push_back(bStream);

    // ---- KPIs --------------------------------------------------------
    kpis_.clear();
    kpis_["nStages"]    = static_cast<scalar>(N);
    kpis_["feedStage"]  = static_cast<scalar>(NF);
    kpis_["R"]          = R;
    kpis_["D"]          = D;
    if (hasRefluxT)
    {
        kpis_["R_internal"]          = R_int;
        kpis_["refluxSubcooling_K"]  = subcooling_K;
    }
    kpis_["B"]          = B;
    kpis_["T_top"]      = T[0];
    //  The DECLARED condenser kind, published for the sizer (C589 S1): present (1) only for `partial`.
    if (condenser == CondenserType::partial) kpis_["condenserPartial"] = 1.0;
    kpis_["T_bottom"]   = T[N-1];
    kpis_["V_rect"]     = Vl;       // vapour flow in rectifying section
    kpis_["L_rect"]     = Ll;
    kpis_["V_strip"]    = Vp;       // vapour flow at reboiler ~ Q_reboiler proxy
    kpis_["L_strip"]    = Lp;
    // Light-key purity in distillate, heavy-key purity in bottoms
    // (component 0 = light by convention for binary feed)
    {
        std::vector<sVector> Kk(N);
        for (std::size_t j = 0; j < N; ++j)
        {
            bool okk = true;
            Kk[j] = stageVapourK(thermo, T[j], P, x[j], nullptr, &okk);
        }
        publishKeyKpis(kpis_, thermo, operDict, dict->name(), xD, x[N-1], Kk);
    }
    kpis_["iterations"] = static_cast<scalar>(outerIt);
    //  Published whenever the trays are REAL, on either side of 1 -- the guard
    //  used to read `< 1.0`, so a column carrying a measured E_MV above unity
    //  would have hidden the very number that defines its run.  Exactly 1 stays
    //  silent: that is the ideal-stage default, and an absent key means it.
    if (Emv != 1.0) kpis_["murphreeEfficiency"] = Emv;

    // Energy items [kW].  Q_condenser is the condenser's own duty
    // (`condenserDuty`; its type decides which envelope); Q_reboiler then
    // CLOSES the column energy balance, Q_reb = dH_streams - Q_cond, so the
    // two reconcile with the stream enthalpy change (this is how a column
    // duty is reported).  Signed as energy added to the process: condenser
    // negative (removed), reboiler positive (supplied).  Every term is on the
    // surface the streams are priced on (`ColumnEnthalpy`, C169): the
    // condenser used to be on Hliquid / Hvapour while the plug beside it was
    // on the formation datum, so the SPLIT between the two duties was wrong
    // by 0.15-347 kW across the corpus although their sum was right.
    {
        CondenserTop top;
        top.D = D;  top.yD = xD;  top.T1 = T[0];
        top.Tcond = dStream.T;                  // the condensate's bubble point
        top.Vtop  = (R + 1.0) * D;              // overhead vapour [kmol/s]
        const scalar Hdist = distillateEnthalpy(dStream, hs, thermo);
        if (!partialCond && !dStream.phasePinned)
        {
            top.distillateCarried = true;
            top.Hdist = Hdist;
        }
        if (partialCond)
        {
            top.Vin = Vl;                       // NF >= 2 under a partial condenser
            top.y2  = normalisedVapour((Emv != 1.0) ? Keff[1] : Kst[1], x[1]);
            top.T2  = T[1];
            top.L1  = Ll;
            top.x1  = x[0];
        }
        //  ONE SURFACE (C169): the condenser, the products and the feed are
        //  priced by `columnEnthalpySurface`, the formation datum the streams
        //  carry, or the announced sensible fallback when a species has none.
        const scalar Q_cond = condenserDuty(hs, condenser, top);
        auto H = [&](scalar Fx, scalar Tx, scalar vfx, const sVector& zx) {
            return Fx * hs.hQuality(vfx, zx, Tx);
        };
        //  THE DUTY PRICES THE STATES THE STREAMS CARRY (2026-09-12).
        //  Two of these three terms used to price a state this unit does not
        //  publish:
        //    * the DISTILLATE was priced at the top tray's T[0] while
        //      `makeDistillate` publishes it at its own BUBBLE POINT -- a
        //      correction applied to the stream and not to the duty
        //      (1.095541 kW on column01, and live on every non-reactive
        //      column in the corpus);
        //    * the FEED was priced at `1 - feedQuality` on a quality blend --
        //      see `resolveFeedThermalState` and `feedEnthalpy` above.
        //  `dStream` is built above, so its temperature is the one this
        //  column actually hands downstream.  Nobody recomputes it here: a
        //  second bubble point would be a second home for the same answer.
        const scalar dH = (Hdist + H(B, T[N-1], 0.0, x[N-1]))
                        -  feedEnthalpy(feedState, F, Tf, Pfeed, z, thermo, hs);
        kpis_["Q_condenser_kW"] = Q_cond;
        kpis_["Q_reboiler_kW"]  = dH - Q_cond;                          // closes the balance
        //  BOIL-UP, READ FROM THE SOLVED TRAFFIC (not derived from the duty):
        //  the vapour leaving the reboiler stage, and its ratio to the bottoms.
        kpis_["V_boilup_kmol_h"] = Vp * 3600.0;
        kpis_["boilupRatio"]     = (B > 0.0) ? Vp / B : 0.0;

        //  THE PLUG IS NOT EVIDENCE (C174): publish the reboiler's own
        //  envelope on the CMO traffic beside it -- see `reboilerClosure`.
        //  Wang-Henke never puts the feed on the reboiler (NF < N, refused
        //  above), so the envelope is the boil-up and the bottoms against the
        //  stripping liquid from stage N-1.
        std::optional<scalar> Q_own;
        scalar terms = 0.0;
        if (N >= 2)
        {
            const sVector yN = normalisedVapour((Emv != 1.0) ? Keff[N-1] : Kst[N-1],
                                                x[N-1]);
            const scalar hVN = Vp * hs.hV(yN, T[N-1]);
            const scalar hBN = B  * hs.hL(x[N-1], T[N-1]);
            const scalar hLN = Lp * hs.hL(x[N-2], T[N-2]);
            Q_own = hVN + hBN - hLN;
            terms = std::abs(hVN) + std::abs(hBN) + std::abs(hLN);
        }
        closures_.clear();
        closures_.push_back(reboilerClosure(dH - Q_cond, Q_own,
                                            /*fullMesh=*/false, terms,
                                            "a column of fewer than two stages"));
        if (Q_own) kpis_["Q_reboiler_ownEnvelope_kW"] = *Q_own;
        //  THE PARTS' STREAMS (C589 slice 3a), on the CMO traffic this path
        //  solved: the top through the one helper, the bottom from the
        //  stripping liquid of stage N-1 (the feed never sits on the reboiler).
        {
            ColumnTopStates ts;
            ts.variant = partialCond ? "partial" : "total";
            ts.P = P;  ts.D = D;  ts.R = R;  ts.xD = xD;
            ts.Vtop = top.Vtop;  ts.T1 = T[0];  ts.Tcond = dStream.T;
            if (partialCond)
            {
                ts.Vin = Vl;  ts.y2 = top.y2;  ts.T2 = T[1];
                ts.L1 = Ll;   ts.x1 = x[0];
            }
            publishColumnTop(parts_, ts);
            if (N >= 2)
            {
                ColumnBottomStates bs;
                bs.P = P;  bs.Lsump = Lp;  bs.Tsump = T[N-2];  bs.xsump = x[N-2];
                bs.Vb = Vp;  bs.Tb = T[N-1];
                bs.yb = normalisedVapour((Emv != 1.0) ? Keff[N-1] : Kst[N-1], x[N-1]);
                bs.Q_env_kW = Q_own;
                publishColumnBottom(parts_, bs);
            }
        }
    }

    // ---- Optional sieve-tray hydraulics ------------------------------
    //  Under CMO the traffic is constant within each section, so V and L are
    //  section step-functions.  Stage N-1 is the reboiler; a TOTAL condenser
    //  is external to the stage list, so every stage above the reboiler is a
    //  tray -- and a PARTIAL condenser is stage 1, which is not.
    {
        std::vector<scalar> Vs(N, 0.0), Ls(N, 0.0);
        std::vector<sVector> yAll(N, sVector(n, 0.0));
        for (std::size_t j = 0; j < N; ++j)
        {
            const bool rect = (j + 1 < static_cast<std::size_t>(NFint));
            Vs[j] = rect ? Vl : Vp;
            Ls[j] = rect ? Ll : Lp;
            const auto Kj = (Emv != 1.0) ? Keff[j] : Kst[j];
            scalar sy = 0.0;
            for (std::size_t i = 0; i < n; ++i) { yAll[j][i] = Kj[i] * x[j][i]; sy += yAll[j][i]; }
            if (sy > 0.0) for (auto& v : yAll[j]) v /= sy;
        }
        Vs[N-1] = 0.0;                    // the reboiler is not a tray
        if (partialCond) Vs[0] = 0.0;     // nor is a partial condenser (stage 1)
        hydraulicsPass(operDict, dict->name(), thermo, P, T, x, yAll, Vs, Ls, NF, verbosity);
    }

    //  WHY IT DID NOT CONVERGE (DEV.md 4c C184 slice 1): the Wang-Henke
    //  method is a bubble-point sweep, not a simultaneous Newton, so only the
    //  declared specification and the final balances can be read.
    if (!converged)
    {
        columnDiagnosis::Layout lay;
        lay.N = N;  lay.n = n;  lay.partialCondenser = partialCond;
        lay.feedStage = NFint - 1;
        for (std::size_t i = 0; i < n; ++i) lay.comp.push_back(thermo.comp(i).name());
        columnDiagnosis::Facts fa;
        fa.unit = dict->name();  fa.model = "WangHenke";
        fa.totalFeed = F;  fa.distillate = D;  fa.reflux = R;
        fa.feedComponent.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) fa.feedComponent[i] = F * z[i];
        fa.iterations = outerIt;
        fa.residual = std::max(resStage, resPort);
        fa.stopReason = "the outer bubble-point sweep ran out of iterations (max|dx| = "
                        + std::to_string(maxDx) + ", bubble-point residual " + std::to_string(resBubble) + ")";
        const columnDiagnosis::Verdict vd = columnDiagnosis::diagnose(
            fa, lay, columnDiagnosis::ResidualFn(), sVector());
        std::cerr << columnDiagnosis::render(vd, dict->name());
        AdvisoryLog::instance().add("solver", "warning", "distillationColumn",
            "column '" + dict->name() + "' did not converge: "
            + (vd.cause == columnDiagnosis::Cause::couldNotTell
                   ? std::string("could not tell why")
                   : std::string("(") + columnDiagnosis::letter(vd.cause) + ") " + vd.headline));
    }

    return converged ? 0 : 1;
}

} // namespace Choupo
