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
    Choupo::analytic::ColumnAnalytic -- see ColumnAnalytic.H.  PROVISIONAL.
\*---------------------------------------------------------------------------*/

#include "unitOperations/analytic/ColumnAnalytic.H"

#include "core/InfeasibleTrial.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/distillation/ColumnInternal.H"
#include "unitOperations/distillation/ColumnResidual.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <exception>
#include <string>
#include <vector>

namespace Choupo::analytic
{

namespace
{
//  The full MESH Newton's own difference step (NDOptions::fdStep, no typX).
scalar stateStep(scalar x) { return 1.0e-7 * std::max(std::abs(x), 1.0); }

sVector normalised(const sVector& y)
{
    sVector yn(y);
    scalar s = 0.0;
    for (scalar v : yn) s += v;
    if (s > 0.0) for (scalar& v : yn) v /= s;
    return yn;
}
} // namespace

bool ColumnAnalytic::describes(const columnState::FullEval& fe, bool converged,
                               bool splitSet, std::string& why)
{
    if (!converged) { why = "the full MESH did not converge"; return false; }
    if (fe.ev.decant)
    { why = "a decanter (its unknowns and its two liquids are not outlets of this view yet)"; return false; }
    if (splitSet || fe.lay.padded)
    { why = "`liquidPhases two` (the split set of two-liquid stages is a regime this view does not carry yet)"; return false; }
    if (fe.ev.reactive && !fe.ev.kinetic && (!fe.sw.rxnOn || fe.sw.s != 1.0))
    { why = "the reaction's continuation is not at its end"; return false; }
    if (fe.ev.kinetic && fe.ev.cont.mCatScale != 1.0)
    { why = "the catalyst-mass continuation is not at its end"; return false; }
    if (fe.lay.size() != fe.mU || fe.ev.N < 2)
    { why = "the layout does not describe this unknown vector"; return false; }
    return true;
}

ColumnAnalytic::ColumnAnalytic(const columnState::FullEval& fe,
                               const std::vector<columnInternal::FeedRecord>& feeds,
                               const sVector& w, bool blockTri)
    : src_(fe), feeds_(feeds),
      N_(fe.ev.N), n_(fe.ev.n), mv_(fe.mv), mU_(fe.mU),
      blockTri_(blockTri && !(fe.ev.refluxShare != nullptr)), specBoil_(fe.specBoil), partial_(fe.partialCond),
      traffic_(fe.ev.traffic),
      R_(fe.ev.R), Bspec_(fe.Bspec), boilup_(fe.boilup), totFeed_(fe.totFeed),
      Ffeed_(fe.ev.Ffeed), zfeed_(fe.ev.zfeed),
      stageFeedH_(fe.stageFeedEnthalpy),
      ev_{ fe.ev.thermo, fe.ev.Pstage, fe.ev.lay, rec_, traffic_, fe.ev.cont,
           fe.ev.N, fe.ev.n, fe.ev.nv, fe.ev.nU, fe.ev.iDec, fe.ev.nDec, fe.ev.nRx,
           R_, fe.ev.Rseed, fe.ev.balanceScale,
           Ffeed_, zfeed_, fe.ev.Udraw, fe.ev.Wdraw,
           fe.ev.murphreeMesh, fe.ev.applyMurphree,
           fe.ev.decant, fe.ev.decSpec,
           fe.ev.reactive, fe.ev.kinetic, fe.ev.extentOf, fe.ev.rxStages,
           fe.ev.nu, fe.ev.mCatPerStage, fe.ev.lnKaAt, fe.ev.rateAt },
      fe_{ ev_, fe.lay, fe.hs, fe.sw, fe.mv, fe.iXi, fe.iD, fe.iDecF, fe.mU,
           fe.specBoil, fe.partialCond, Bspec_, boilup_, totFeed_,
           fe.sumNuAll, fe.totDrawF, fe.energyScale, stageFeedH_ }
{
    rec_.seedPriced.store(true);
    ev_.exchange = fe.ev.exchange;             // C1016: the declared stage duties are in the rows
    const std::size_t N = N_, n = n_, mv = mv_;
    const sVector& Pstage = fe.ev.Pstage;      // C765: a feed with no P takes its stage's

    // ---- State ---------------------------------------------------------
    for (std::size_t c = 0; c < mU_; ++c)
    {
        Variable v;
        v.name = fe.lay.unknownName(c);
        v.kind = VarKind::State;
        v.typical = std::abs(w[c]);
        if (c < N * mv)
        {
            const std::size_t k = c % mv;
            v.unit = k + 1 < n ? "-" : (k == n - 1 ? "K" : "kmol/s");
            if (k + 1 < n) { v.lo = 0.0; v.hi = 1.0; }
        }
        else v.unit = "kmol/s";
        vars_.push_back(v);
    }
    // ---- Rows ----------------------------------------------------------
    for (std::size_t r = 0; r < mU_; ++r)
    {
        Row row;
        row.name = fe.lay.rowName(r);
        if (r < N * mv)
        {
            const std::size_t j = r / mv, k = r % mv;
            if (k + 1 < n)       { row.law = "material";  row.scale = fe.ev.balanceScale; }
            else if (k == n - 1) { row.law = "summation"; row.scale = 1.0; }
            else if (k == n)     { row.law = "material";  row.scale = fe.ev.balanceScale; }
            else if ((j == 0 && partial_) || j == N - 1)
                                 { row.law = "specification"; row.scale = fe.ev.balanceScale; }
            else                 { row.law = "energy";    row.scale = fe.energyScale; }
        }
        else if (r >= fe.iXi && r < fe.iD) { row.law = "equilibrium"; row.scale = 1.0; }
        else                               { row.law = "material"; row.scale = fe.ev.balanceScale; }
        rows_.push_back(row);
    }
    // ---- Inlet: one material port per feed -----------------------------
    std::size_t col = mU_;
    feedFirst_.assign(feeds.size(), -1);
    for (std::size_t k = 0; k < feeds.size(); ++k)
    {
        const auto& r = feeds[k];
        Port p;
        p.stream = r.name + " (stage " + std::to_string(r.j + 1) + ")";
        p.first = col;
        const scalar vf = r.state ? r.state->vf : 1.0 - r.q;
        const bool twoPhase = (r.state && r.state->split) || (vf > 0.0 && vf < 1.0);
        if (!(r.F > 0.0))
        { p.sensitivitiesAvailable = false; p.whyNot = "the feed carries no flow"; }
        else if (twoPhase)
        {
            p.sensitivitiesAvailable = false;
            p.whyNot = "two-phase feed (vapour fraction " + std::to_string(vf)
                     + "): its split re-resolves with (T, P, z), which this view"
                       " does not do; a pure two-phase stream is fixed by its"
                       " vaporFraction pin, not by (T, P) (settled-contracts.md,"
                       " A STREAM IS FIXED BY TWO VARIABLES)";
        }
        if (p.sensitivitiesAvailable)
        {
            feedFirst_[k] = static_cast<long>(col);
            p.n = n + 2;
            p.declaredPhase = vf > 0.5 ? "vapour" : "liquid";
            for (std::size_t i = 0; i < n; ++i)
                vars_.push_back({r.name + "@" + std::to_string(r.j + 1) + ".F["
                                 + fe.lay.compName(i) + "]", VarKind::Inlet, false,
                                 0.0, 0.0, r.F, "kmol/s"});
            vars_.push_back({r.name + "@" + std::to_string(r.j + 1) + ".T",
                             VarKind::Inlet, false, 0.0, 0.0, r.T, "K"});
            vars_.push_back({r.name + "@" + std::to_string(r.j + 1) + ".P",
                             VarKind::Inlet, false, 0.0, 0.0,
                             r.P > 0.0 ? r.P : Pstage[r.j], "Pa"});
            col += n + 2;
        }
        inPorts_.push_back(p);
    }
    // ---- Design --------------------------------------------------------
    iDesign_ = col;
    if (!specBoil_)
    {
        vars_.push_back({"refluxRatio", VarKind::Design, false, 0.0, 0.0, R_, "-"});
        vars_.push_back({"distillateRate", VarKind::Design, false, 0.0, 0.0,
                         traffic_.D, "kmol/s"});
    }
    else
    {
        vars_.push_back({"bottomsRate", VarKind::Design, false, 0.0, 0.0, Bspec_, "kmol/s"});
        vars_.push_back({"boilupRatio", VarKind::Design, false, 0.0, 0.0, boilup_, "-"});
    }

    // ---- Shares (S-B3b): closed-form Design columns --------------------
    const std::size_t nFixedDesign = vars_.size();
    feedShareCol_.assign(feeds.size(), {});
    bool anySplit = false;
    for (const auto& r : feeds) if (!r.split.empty()) anySplit = true;
    shares_ = (fe.ev.refluxShare != nullptr || anySplit) && !partial_;
    if (shares_)
    {
        //  Feed shares only: the whole reflux on stage 1 is c = (1, 0, ...), and the share rows
        //  at it are the default rows to rounding (so the reflux columns are real derivatives).
        cShare_.assign(N, 0.0);
        cShare_[0] = 1.0;
        if (fe.ev.refluxShare) cShare_ = *fe.ev.refluxShare;
        ev_.refluxShare = &cShare_;
        iShare_ = vars_.size();
        for (std::size_t j = 0; j + 1 < N; ++j)
            vars_.push_back({"refluxShare[stage " + std::to_string(j + 1) + "]",
                             VarKind::Design, false, 0.0, 1.0, 1.0, "-"});
        for (std::size_t k = 0; k < feeds.size(); ++k)
            for (const auto& [s, phi] : feeds[k].split)
            {
                (void) phi;
                feedShareCol_[k].push_back(static_cast<long>(vars_.size()));
                vars_.push_back({"feedShare[" + feeds[k].name + "][stage "
                                 + std::to_string(s + 1) + "]",
                                 VarKind::Design, false, 0.0, 1.0, 1.0, "-"});
            }
        iShareEnd_ = vars_.size();
    }
    (void) nFixedDesign;

    // ---- The solved point ----------------------------------------------
    v0_.assign(vars_.size(), 0.0);
    for (std::size_t c = 0; c < mU_; ++c) v0_[c] = w[c];
    for (std::size_t k = 0; k < feeds.size(); ++k)
    {
        if (feedFirst_[k] < 0) continue;
        const auto& r = feeds[k];
        const std::size_t c = static_cast<std::size_t>(feedFirst_[k]);
        for (std::size_t i = 0; i < n; ++i) v0_[c + i] = r.F * r.z[i];
        v0_[c + n]     = r.T;
        v0_[c + n + 1] = r.P > 0.0 ? r.P : Pstage[r.j];
    }
    if (!specBoil_) { v0_[iDesign_] = R_;     v0_[iDesign_ + 1] = traffic_.D; }
    else            { v0_[iDesign_] = Bspec_; v0_[iDesign_ + 1] = boilup_; }

    if (shares_)
    {
        for (std::size_t j = 0; j + 1 < N; ++j)
            v0_[iShare_ + j] = cShare_[j];
        for (std::size_t k = 0; k < feeds.size(); ++k)
            for (std::size_t m = 0; m < feeds[k].split.size(); ++m)
                v0_[static_cast<std::size_t>(feedShareCol_[k][m])] = feeds[k].split[m].second;
    }
    regime_ = "fullMESH, " + std::to_string(N) + " stages, " + std::to_string(n)
            + " components, " + (partial_ ? "partial" : "total") + " condenser, "
            + (fe.ev.kinetic ? "kinetic reaction on "
               : fe.ev.reactive ? "equilibrium reaction on " : "no reaction on ")
            + std::to_string(fe.ev.nRx) + " stages, "
            + (fe.ev.murphreeMesh ? "Murphree trays, " : "")
            + (specBoil_ ? "specification (bottomsRate, boilupRatio)"
                         : "specification (refluxRatio, distillateRate)")
            + (shares_ ? ", shares (reflux candidates " + std::to_string(N - 1)
                         + ", feed shares " + std::to_string(iShareEnd_ - iShare_ - (N - 1))
                         + "; design columns closed form)" : std::string())
            + ", State Jacobian "
            + (blockTri_ ? "three-colour differences" : "dense differences");
}

void ColumnAnalytic::apply(const sVector& v) const
{
    const std::size_t N = N_, n = n_;
    if (!specBoil_) { R_ = v[iDesign_];     traffic_.D = v[iDesign_ + 1]; }
    else            { Bspec_ = v[iDesign_]; boilup_ = v[iDesign_ + 1]; }

    const sVector& Pstage = src_.ev.Pstage;
    if (shares_)
    {
        for (std::size_t j = 0; j + 1 < N; ++j) cShare_[j] = v[iShare_ + j];
        cShare_[N - 1] = 0.0;
    }
    std::vector<sVector> comp(N, sVector(n, 0.0));
    std::fill(Ffeed_.begin(), Ffeed_.end(), 0.0);
    std::fill(stageFeedH_.begin(), stageFeedH_.end(), 0.0);
    for (std::size_t k = 0; k < feeds_.size(); ++k)
    {
        const auto& r = feeds_[k];
        scalar F = r.F, T = r.T, Pk = r.P > 0.0 ? r.P : Pstage[r.j];
        sVector z = r.z;
        if (feedFirst_[k] >= 0)
        {
            const std::size_t c = static_cast<std::size_t>(feedFirst_[k]);
            F = 0.0;
            for (std::size_t i = 0; i < n; ++i) F += v[c + i];
            for (std::size_t i = 0; i < n; ++i) z[i] = v[c + i] / F;
            T = v[c + n];  Pk = v[c + n + 1];
        }
        auto hOf = [&](scalar Fpart) {
            return r.state
                ? columnInternal::feedEnthalpy(*r.state, Fpart, T, Pk, z, src_.ev.thermo, src_.hs)
                : Fpart * src_.hs.hQualityAt(1.0 - r.q, z, T, Pstage[r.j]); };
        if (r.split.empty())
        {
            Ffeed_[r.j] += F;
            for (std::size_t i = 0; i < n; ++i) comp[r.j][i] += F * z[i];
            stageFeedH_[r.j] += hOf(F);
        }
        else
            for (std::size_t m = 0; m < r.split.size(); ++m)
            {
                const std::size_t s = r.split[m].first;
                const scalar phi = v[static_cast<std::size_t>(feedShareCol_[k][m])];
                Ffeed_[s] += phi * F;
                for (std::size_t i = 0; i < n; ++i) comp[s][i] += phi * F * z[i];
                stageFeedH_[s] += hOf(phi * F);
            }
    }
    totFeed_ = 0.0;
    for (std::size_t j = 0; j < N; ++j)
    {
        totFeed_ += Ffeed_[j];
        if (Ffeed_[j] > 0.0)
            for (std::size_t i = 0; i < n; ++i) zfeed_[j][i] = comp[j][i] / Ffeed_[j];
        else
            zfeed_[j] = src_.ev.zfeed[j];
    }
}

Status ColumnAnalytic::residual(const sVector& v, sVector& r) const
{
    ++calls_;
    try
    {
        apply(v);
        const sVector w(v.begin(), v.begin() + static_cast<std::ptrdiff_t>(mU_));
        r = columnResidual::residualFullWith(fe_, w, nullptr, false);
    }
    catch (const InfeasibleTrial&) { return Status::leftRegime; }
    catch (const std::exception&)  { return Status::cannotPrice; }
    for (scalar x : r) if (!std::isfinite(x)) return Status::cannotPrice;
    return Status::ok;
}

solver::BlockTri ColumnAnalytic::stateStructure() const
{
    solver::BlockTri b;
    if (blockTri_) { b.nBlocks = N_;  b.blockSize = mv_; }
    return b;
}

Status ColumnAnalytic::jacobian(const sVector& v, unsigned blocks,
                                std::vector<Entry>& J) const
{
    J.clear();
    const std::size_t N = N_, mv = mv_, mU = mU_;
    //  One difference column: central, or forward where the backward step
    //  would make an amount or a fraction negative.
    struct Probe { std::size_t col; scalar den; };
    auto perturb = [&](sVector& vp, sVector& vm, std::size_t c, scalar h) -> Probe
    {
        const bool oneSided = v[c] >= 0.0 && v[c] - h < 0.0;
        vp[c] += h;
        if (!oneSided) vm[c] -= h;
        return {c, oneSided ? h : 2.0 * h};
    };
    auto single = [&](std::size_t c, scalar h) -> Status
    {
        sVector vp = v, vm = v, rp, rm;
        const Probe p = perturb(vp, vm, c, h);
        Status s = residual(vp, rp);
        if (s != Status::ok) return s;
        s = residual(vm, rm);
        if (s != Status::ok) return s;
        for (std::size_t i = 0; i < mU; ++i)
        {
            const scalar d = (rp[i] - rm[i]) / p.den;
            if (d != 0.0) J.push_back({i, c, d});
        }
        return Status::ok;
    };
    if (blocks & StateBlock)
    {
        if (blockTri_)
        {
            //  Three colours: the stages j = c (mod 3) move together; the rows
            //  of stage i read stages i-1, i, i+1, exactly one of which has
            //  the colour (Curtis, Powell & Reid; the structure was MEASURED
            //  by the column's own Newton before it was declared).
            for (std::size_t c = 0; c < 3; ++c)
                for (std::size_t k = 0; k < mv; ++k)
                {
                    sVector vp = v, vm = v, rp, rm;
                    std::vector<scalar> den(N, 0.0);
                    for (std::size_t j = c; j < N; j += 3)
                        den[j] = perturb(vp, vm, j * mv + k, stateStep(v[j * mv + k])).den;
                    Status s = residual(vp, rp);
                    if (s != Status::ok) return s;
                    s = residual(vm, rm);
                    if (s != Status::ok) return s;
                    for (std::size_t i = 0; i < N; ++i)
                    {
                        std::size_t j = N;            // the stage of this colour among i-1, i, i+1
                        for (std::size_t t = (i > 0 ? i - 1 : 0); t <= i + 1 && t < N; ++t)
                            if (t % 3 == c) j = t;
                        if (j == N) continue;
                        for (std::size_t q = 0; q < mv; ++q)
                        {
                            const scalar d = (rp[i * mv + q] - rm[i * mv + q]) / den[j];
                            if (d != 0.0) J.push_back({i * mv + q, j * mv + k, d});
                        }
                    }
                }
        }
        else
            for (std::size_t c = 0; c < mU; ++c)
            {
                const Status s = single(c, stateStep(v[c]));
                if (s != Status::ok) return s;
            }
    }
    const std::size_t lo = (blocks & InletBlock) ? mU : iDesign_;
    const std::size_t hi = (blocks & DesignBlock) ? vars_.size() : iDesign_;
    for (std::size_t c = lo; c < hi; ++c)
    {
        if (shares_ && c >= iShare_ && c < iShareEnd_) continue;      // closed form below
        const scalar h = 1.0e-6 * std::max(std::abs(v[c]), vars_[c].typical);
        const Status s = single(c, h);
        if (s != Status::ok) return s;
    }
    if (shares_ && (blocks & DesignBlock)) return shareColumns(v, J);
    return Status::ok;
}

//  The share columns in closed form (rows linear in every share; see the header).
Status ColumnAnalytic::shareColumns(const sVector& v, std::vector<Entry>& J) const
{
    const std::size_t N = N_, n = n_, mv = mv_;
    const scalar bs = src_.ev.balanceScale, es = src_.energyScale;
    try
    {
        apply(v);
        const sVector w(v.begin(), v.begin() + static_cast<std::ptrdiff_t>(mU_));
        // ---- reflux candidates: y_1 (unnormalised, as the rows read it), hR ----
        sVector x0, y0;
        scalar T0 = 0.0, V0 = 0.0, L0 = 0.0;
        src_.lay.unpackStage(w, 0, x0, T0, V0, L0);
        {
            std::vector<sVector> xs(N), ys(N);
            sVector Ts(N), Vs(N), Ls(N);
            const bool all = src_.ev.murphreeMesh;
            for (std::size_t j = 0; j < N; ++j)
            {
                src_.lay.unpackStage(w, j, xs[j], Ts[j], Vs[j], Ls[j]);
                if (!(all || j == 0)) continue;
                const sVector K = columnResidual::stageKOnTrial(ev_, j, Ts[j], xs[j]);
                ys[j].assign(n, 0.0);
                for (std::size_t i = 0; i < n; ++i) ys[j][i] = K[i] * xs[j][i];
            }
            if (all) src_.ev.applyMurphree(ys);
            y0 = ys[0];
        }
        const sVector yD = normalised(y0);
        bool ok = true;
        const scalar Tr = columnInternal::bubbleTWithItsVapour(src_.ev.thermo, yD, src_.ev.Pstage[0],   // the reflux: top
                                                               T0, 1.0e-12, &ok);
        if (!ok) return Status::leftRegime;
        const scalar hR = src_.hs.hL(yD, Tr);
        const scalar D = specBoil_ ? w[src_.iD] : traffic_.D;
        const scalar RD = R_ * D;
        for (std::size_t j = 0; j + 1 < N; ++j)
        {
            const std::size_t c = iShare_ + j;
            for (std::size_t i = 0; i + 1 < n; ++i)
                J.push_back({j * mv + i, c, -RD * y0[i] * bs});
            if (j >= 1) J.push_back({j * mv + n, c, -RD * bs});
            J.push_back({j * mv + n + 1, c, RD * hR * es});
        }
        // ---- feed shares ----
        for (std::size_t k = 0; k < feeds_.size(); ++k)
        {
            const auto& r = feeds_[k];
            if (r.split.empty()) continue;
            scalar F = r.F, T = r.T, Pk = r.P > 0.0 ? r.P : src_.ev.Pstage[r.j];
            sVector Fz(n);
            for (std::size_t i = 0; i < n; ++i) Fz[i] = r.F * r.z[i];
            if (feedFirst_[k] >= 0)
            {
                const std::size_t c0 = static_cast<std::size_t>(feedFirst_[k]);
                F = 0.0;
                for (std::size_t i = 0; i < n; ++i) { Fz[i] = v[c0 + i]; F += Fz[i]; }
                T = v[c0 + n];  Pk = v[c0 + n + 1];
            }
            sVector z(n);
            for (std::size_t i = 0; i < n; ++i) z[i] = Fz[i] / F;
            const scalar hF = r.state
                ? columnInternal::feedEnthalpy(*r.state, F, T, Pk, z, src_.ev.thermo, src_.hs)
                : F * src_.hs.hQualityAt(1.0 - r.q, z, T, src_.ev.Pstage[r.j]);
            for (std::size_t m = 0; m < r.split.size(); ++m)
            {
                const std::size_t s = r.split[m].first;
                const std::size_t c = static_cast<std::size_t>(feedShareCol_[k][m]);
                for (std::size_t i = 0; i + 1 < n; ++i)
                    J.push_back({s * mv + i, c, -Fz[i] * bs});
                J.push_back({s * mv + n, c, -F * bs});
                if (s + 1 < N) J.push_back({s * mv + n + 1, c, hF * es});
                else if (!specBoil_) J.push_back({s * mv + n + 1, c, -F * bs});   // B = sum F - D - draws
            }
        }
    }
    catch (const InfeasibleTrial&) { return Status::leftRegime; }
    catch (const std::exception&)  { return Status::cannotPrice; }
    return Status::ok;
}

Status ColumnAnalytic::outlet(const sVector& v, sVector& o) const
{
    ++outletCalls_;
    const std::size_t N = N_, n = n_;
    const auto& hs = src_.hs;
    const sVector& Pstage = src_.ev.Pstage;
    const scalar P = Pstage[0];                 // the condenser and the distillate: top
    try
    {
        apply(v);
        const sVector w(v.begin(), v.begin() + static_cast<std::ptrdiff_t>(mU_));
        std::vector<sVector> xs(N), ys(N);
        sVector Ts(N, 0.0), Vs(N, 0.0), Ls(N, 0.0);
        const bool all = src_.ev.murphreeMesh;
        for (std::size_t j = 0; j < N; ++j)
        {
            src_.lay.unpackStage(w, j, xs[j], Ts[j], Vs[j], Ls[j]);
            if (!(all || shares_ || j <= 1 || j == N - 1)) continue;
            const sVector K = columnResidual::stageKOnTrial(ev_, j, Ts[j], xs[j]);
            ys[j].assign(n, 0.0);
            for (std::size_t i = 0; i < n; ++i) ys[j][i] = K[i] * xs[j][i];
        }
        if (all) src_.ev.applyMurphree(ys);
        const scalar D = specBoil_ ? w[src_.iD] : traffic_.D;
        const sVector yD = normalised(ys[0]);
        const std::size_t r = N - 1;
        const sVector yN = normalised(ys[r]);

        o.assign(2 * (n + 2) + 2 + (shares_ ? 1 + (N - 1) * n : 0), 0.0);
        scalar Tdist = Ts[0], Qc = 0.0;
        if (partial_)
        {
            const sVector y2 = normalised(ys[1]);
            Qc = -(Vs[1] * hs.hV(y2, Ts[1]) - Ls[0] * hs.hL(xs[0], Ts[0])
                   - D * hs.hV(yD, Ts[0]));
        }
        else
        {
            bool ok = true;
            Tdist = columnInternal::bubbleTWithItsVapour(src_.ev.thermo, yD, P,
                                                         Ts[0], 1.0e-12, &ok);
            if (!ok) return Status::leftRegime;
            Qc = -Vs[0] * (hs.hV(yD, Ts[0]) - hs.hL(yD, Tdist));
        }
        for (std::size_t i = 0; i < n; ++i)
        {
            o[i]         = D * yD[i];
            o[n + 2 + i] = Ls[r] * xs[r][i];
        }
        o[n] = Tdist;          o[n + 1] = P;
        o[2 * n + 2] = Ts[r];  o[2 * n + 3] = Pstage[r];   // the bottoms: the reboiler's P
        //  The reboiler's own envelope on the stage traffic (the full MESH's
        //  bottoms row is L_N = B).
        scalar Qr = Vs[r] * hs.hVat(yN, Ts[r], Pstage[r]) + Ls[r] * hs.hLat(xs[r], Ts[r], Pstage[r])
                  - Ls[r - 1] * hs.hLat(xs[r - 1], Ts[r - 1], Pstage[r - 1]) - stageFeedH_[r];
        if (src_.ev.Udraw[r] > 0.0) Qr += src_.ev.Udraw[r] * hs.hLat(xs[r], Ts[r], Pstage[r]);
        if (src_.ev.Wdraw[r] > 0.0) Qr += src_.ev.Wdraw[r] * hs.hVat(yN, Ts[r], Pstage[r]);
        o[2 * n + 4] = Qc;
        o[2 * n + 5] = Qr;
        if (shares_)
        {
            //  Kraemer et al. 2009, eq. 12: N - sum_k k c_k (k from 0 at stage 1; the reboiler
            //  stage counted), and eq. 17's y_k: the normalised vapour of each candidate stage.
            scalar act = static_cast<scalar>(N);
            for (std::size_t k = 0; k + 1 < N; ++k) act -= static_cast<scalar>(k) * cShare_[k];
            o[2 * n + 6] = act;
            for (std::size_t k = 0; k + 1 < N; ++k)
            {
                const sVector yk = normalised(ys[k]);
                for (std::size_t i = 0; i < n; ++i) o[2 * n + 7 + k * n + i] = yk[i];
            }
        }
    }
    catch (const InfeasibleTrial&) { return Status::leftRegime; }
    catch (const std::exception&)  { return Status::cannotPrice; }
    for (scalar x : o) if (!std::isfinite(x)) return Status::cannotPrice;
    return Status::ok;
}

Status ColumnAnalytic::outletJacobian(const sVector& v, std::vector<Entry>& G) const
{
    G.clear();
    const std::size_t N = N_, n = n_, mv = mv_, mU = mU_;
    //  The columns an outlet function reads: the top two and the bottom two
    //  stage blocks (every block under Murphree), the tail, the Inlet and
    //  Design columns.
    std::vector<std::size_t> cols;
    for (std::size_t j = 0; j < N; ++j)
        if (src_.ev.murphreeMesh || shares_ || j <= 1 || j + 2 >= N)
            for (std::size_t k = 0; k < mv; ++k) cols.push_back(j * mv + k);
    for (std::size_t c = N * mv; c < vars_.size(); ++c)
        if (!(shares_ && c >= iShare_ && c < iShare_ + (N - 1))) cols.push_back(c);
    //  The reflux candidates' columns: no outlet reads a share but nStagesActive, linearly.
    if (shares_)
        for (std::size_t k = 0; k + 1 < N; ++k)
            G.push_back({2 * n + 6, iShare_ + k, -static_cast<scalar>(k)});
    for (std::size_t c : cols)
    {
        const scalar h = c < mU ? stateStep(v[c])
                                : 1.0e-6 * std::max(std::abs(v[c]), vars_[c].typical);
        const bool oneSided = v[c] >= 0.0 && v[c] - h < 0.0;
        sVector vp = v, vm = v, op, om;
        vp[c] += h;
        if (!oneSided) vm[c] -= h;
        Status s = outlet(vp, op);
        if (s != Status::ok) return s;
        s = outlet(vm, om);
        if (s != Status::ok) return s;
        const scalar den = oneSided ? h : 2.0 * h;
        for (std::size_t i = 0; i < op.size(); ++i)
        {
            const scalar d = (op[i] - om[i]) / den;
            if (d != 0.0) G.push_back({i, c, d});
        }
    }
    return Status::ok;
}

std::vector<Port> ColumnAnalytic::outlets() const
{
    const std::size_t n = n_;
    Port d, b, qc, qr;
    d.stream = "distillate";  d.first = 0;      d.n = n + 2;
    d.declaredPhase = partial_ ? "vapour" : "liquid";
    b.stream = "bottoms";     b.first = n + 2;  b.n = n + 2;
    b.declaredPhase = "liquid";
    if (n <= 1)
    {
        d.sensitivitiesAvailable = b.sensitivitiesAvailable = false;
        d.whyNot = b.whyNot =
            "single-component saturated product: fixed by its vaporFraction "
            "pin, not by (T, P) (settled-contracts.md, A STREAM IS FIXED BY "
            "TWO VARIABLES)";
    }
    qc.stream = "condenser duty";  qc.kind = Port::Kind::heat;
    qc.first = 2 * (n + 2);        qc.n = 1;
    qr.stream = "reboiler duty";   qr.kind = Port::Kind::heat;
    qr.first = 2 * (n + 2) + 1;    qr.n = 1;
    return {d, b, qc, qr};
}

std::vector<std::string> ColumnAnalytic::outletNames() const
{
    std::vector<std::string> names;
    for (const char* s : {"distillate", "bottoms"})
    {
        for (std::size_t i = 0; i < n_; ++i)
            names.push_back(std::string(s) + ".F[" + src_.lay.compName(i) + "] kmol/s");
        names.push_back(std::string(s) + ".T K");
        names.push_back(std::string(s) + ".P Pa");
    }
    names.push_back("Q_condenser kW");
    names.push_back("Q_reboiler kW");
    if (shares_)
    {
        names.push_back("nStagesActive (reboiler counted; trays = nStagesActive - 1)");
        for (std::size_t k = 0; k + 1 < N_; ++k)
            for (std::size_t i = 0; i < n_; ++i)
                names.push_back("y[stage " + std::to_string(k + 1) + "][" + src_.lay.compName(i) + "]");
    }
    return names;
}

} // namespace Choupo::analytic
