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

#include "PhaseEnvelope.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "core/Advisory.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"
#include "unitOperations/saturation/SaturationLine.H"
#include "unitOperations/flash/SaturationVerdict.H"

#include "thermo/RecordResolver.H"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

struct Pt { scalar P = 0, T = 0; };

std::string fmt(scalar v, int prec = 3)
{
    std::ostringstream os;
    os << std::fixed << std::setprecision(prec) << v;
    return os.str();
}

//  A traced branch, plus WHY it stopped.  The reason is a first-class field
//  and not a log line, because "the curve turns back here" and "the solver
//  needed a better guess" are different findings and the reader must be able
//  to tell them apart from the output alone.
struct Branch
{
    std::vector<Pt> pts;
    scalar          stoppedAt = 0.0;    // Pa, the first pressure that failed
    bool            ranOut    = false;  // reached the requested top instead
    bool            rootJump  = false;  // it CONVERGED -- to another root
    bool            pseudoRoot = false; // it converged on a vapour PSEUDO-root
    //  Every pressure tried BELOW the branch's first converged point and
    //  failed there (EX-01, 2026-11-15).  A branch is not ended by a failure
    //  before it has started: a light feed's bubble line lies below the
    //  saturation solvers' 200 K bracket at low pressure and enters it higher
    //  up, so the march keeps trying until the first point converges, and
    //  only from then on does a failure END the branch.
    std::vector<scalar> failedBefore;   // Pa
};

} // namespace

//  THE TRACED ENVELOPE (C682 S3).  On a phi-phi package -- one equation of
//  state for both phases -- the whole boundary of the feed is ONE line, and
//  saturationLine::trace walks it: up the bubble side, over the critical
//  point, down the dew side (Michelsen & Mollerup 2007, Ch. 12; theory
//  fragment docs/design/c682-s3-theory.tex).  Nothing is solved here: the
//  points, the critical point and the two maxima are the kernel's, the
//  temperatures at the two requested pressures are read off its line
//  (saturationLine::locate), and every point is handed to the stability
//  certificate of the saturation units before it is drawn.
//
//  Returns false, having SAID WHY, when the kernel has no starting point for
//  this feed; the caller then marches as it always did.
bool PhaseEnvelope::traceByContinuation(const DictPtr& dict,
                                        const ThermoPackage& thermo,
                                        const sVector& z,
                                        scalar P0, scalar P1)
{
    namespace sl = saturationLine;
    namespace sv = saturationVerdict;

    sl::Options opts;
    //  A safe low-pressure start (M&M p. 303: 0.5 MPa), never above the
    //  pressure the reader asked the drawing to begin at; the line is closed
    //  when it comes back below 0.4 of it, so the far branch crosses `from`.
    opts.Pstart = std::min(P0, opts.Pstart);
    opts.Pfloor = 0.4 * opts.Pstart;

    sl::Line line;
    try { line = sl::trace(thermo, z, opts); }
    catch (const std::exception& e)
    {
        std::ostringstream m;
        m << "the envelope could not be traced by continuation (" << e.what()
          << "); it is marched in pressure instead, and a marched envelope"
             " does not close.";
        if (AdvisoryLog::instance().add("approximation", "warning",
                                        "phaseEnvelope route", m.str()))
            std::cout << "\n      " << m.str() << "\n";
        return false;
    }

    // ---- every point is certified before it is drawn ----------------------
    //  The certificate of the saturation units (Hessian of the given phase,
    //  tangent-plane distance from several starts): a point it refuses is a
    //  solution of the equations that is not a phase boundary, and is left
    //  out by name.
    struct Row { scalar P, T; sl::Kind kind; };
    int certified = 0, refused = 0, notAsked = 0;
    std::string firstRefusal;
    auto stable = [&](const sl::Point& p) -> bool
    {
        const auto c = sv::certifyStability(thermo,
            p.kind == sl::Kind::bubble ? sv::Incipient::vapour : sv::Incipient::liquid,
            p.T, p.P, z, p.incipient, p.residual);
        if (!c.asked) { ++notAsked; return true; }
        if (!c.refused) { ++certified; return true; }
        ++refused;
        if (firstRefusal.empty())
            firstRefusal = fmt(p.T, 3) + " K, " + fmt(p.P / 1.0e5, 3)
                         + " bar (tangent-plane distance " + fmt(c.tmMin * 1.0e3, 4)
                         + "e-3, lowest eigenvalue " + fmt(c.lambdaMin, 4) + ")";
        return false;
    };

    // ---- the temperatures AT the two requested pressures, off the line ----
    const auto atFrom = sl::locate(thermo, line, sl::Target::pressure, P0, opts);
    const auto atTo   = sl::locate(thermo, line, sl::Target::pressure, P1, opts);

    // ---- the rows, in the order travelled, drawn from `from` upwards ------
    //  The line itself starts below `from`; the drawing begins and ends ON
    //  `from`, at the points located there.
    std::vector<Row> rows;
    int criticalAfter = -1;          // index in `rows` after which the kind flips
    const scalar Pedge = P0 * (1.0 - 1.0e-9);
    for (std::size_t i = 0; i < line.points.size(); ++i)
    {
        const sl::Point& p = line.points[i];
        if (i > 0)
        {
            const sl::Point& q = line.points[i - 1];
            if ((q.P < Pedge) != (p.P < Pedge))
            {
                //  the located point of THIS segment: the one whose
                //  temperature lies between the segment's two ends
                const sl::Point* c = nullptr;
                const scalar lo = std::min(q.T, p.T) - 1.0e-6, hi = std::max(q.T, p.T) + 1.0e-6;
                for (const auto& x : atFrom.crossings)
                    if (x.p.T >= lo && x.p.T <= hi) c = &x.p;
                if (c && stable(*c)) rows.push_back({ c->P, c->T, c->kind });
            }
            if (q.kind != p.kind && criticalAfter < 0 && line.critical)
                criticalAfter = static_cast<int>(rows.size()) - 1;
        }
        if (p.P < Pedge) continue;
        if (std::fabs(p.P - P0) <= 1.0e-9 * P0 && !rows.empty()
            && std::fabs(rows.back().T - p.T) < 1.0e-6) continue;   // the located point again
        if (stable(p)) rows.push_back({ p.P, p.T, p.kind });
    }
    if (rows.empty())
    {
        std::ostringstream m;
        m << "the traced envelope of this feed has no point at or above the"
             " requested `from` (" << fmt(P0 / 1.0e5, 3) << " bar)";
        if (line.maxP)
            m << ": it ends at its cricondenbar, " << fmt(line.maxP->P / 1.0e5, 3)
              << " bar at " << fmt(line.maxP->T, 3) << " K";
        throw std::runtime_error("phaseEnvelope: " + m.str() + ".  Lower"
            " `pressure { from; }` to see it.");
    }

    std::size_t nb = 0, nd = 0;
    for (const auto& r : rows) (r.kind == sl::Kind::bubble ? nb : nd)++;
    hasBub_ = nb > 0; hasDew_ = nd > 0;
    const bool showCritical = line.critical && line.critical->P >= Pedge;
    const bool showMaxP = line.maxP && line.maxP->P >= Pedge;
    const bool showMaxT = line.cricondentherm && line.cricondentherm->P >= Pedge;
    hasCritical_ = showCritical; hasMaxP_ = showMaxP; hasMaxT_ = showMaxT;
    traced_ = true;
    closed_ = line.closed && showCritical;

    // ---- the published table: the line, and the three marked points -------
    {
        PublishedTable tab;
        tab.name = "envelope";
        tab.description = "one row per point of the traced boundary, in the order"
            " travelled: T, P and the family (0 bubble, 1 dew; the critical point"
            " ends one branch and begins the other; 2 critical point, 3"
            " cricondenbar, 4 cricondentherm)";
        tab.columns = { { "T_K", "K" }, { "P_bar", "bar" }, { "family", "-" } };
        for (std::size_t i = 0; i < rows.size(); ++i)
        {
            tab.rows.push_back({ rows[i].T, rows[i].P / 1.0e5,
                                 rows[i].kind == sl::Kind::bubble ? 0.0 : 1.0 });
            if (showCritical && static_cast<int>(i) == criticalAfter)
            {
                //  the critical point belongs to BOTH branches: it is where
                //  they meet, so each drawn branch ends on it
                tab.rows.push_back({ line.critical->T, line.critical->P / 1.0e5,
                                     rows[i].kind == sl::Kind::bubble ? 0.0 : 1.0 });
                tab.rows.push_back({ line.critical->T, line.critical->P / 1.0e5,
                                     rows[i].kind == sl::Kind::bubble ? 1.0 : 0.0 });
            }
        }
        if (showCritical) tab.rows.push_back({ line.critical->T, line.critical->P / 1.0e5, 2.0 });
        if (showMaxP)     tab.rows.push_back({ line.maxP->T, line.maxP->P / 1.0e5, 3.0 });
        if (showMaxT)     tab.rows.push_back({ line.cricondentherm->T, line.cricondentherm->P / 1.0e5, 4.0 });
        tables_.clear();
        tables_.push_back(std::move(tab));
    }

    // ---- the CSV: the same columns, the line in the order travelled -------
    if (dict->found("output"))
    {
        const std::string file = dict->subDict("output")->lookupWord("file");
        records::refuseStandardsWrite("phaseEnvelope", "file", file);
        std::ofstream csv(file);
        if (!csv.is_open())
            throw std::runtime_error("phaseEnvelope: cannot open output file '"
                                     + file + "'");
        csv << "P_Pa,T_K,curve\n";
        for (std::size_t i = 0; i < rows.size(); ++i)
        {
            csv << rows[i].P << ',' << rows[i].T
                << (rows[i].kind == sl::Kind::bubble ? ",bubble\n" : ",dew\n");
            if (showCritical && static_cast<int>(i) == criticalAfter)
                csv << line.critical->P << ',' << line.critical->T << ",critical\n";
        }
        if (showMaxP) csv << line.maxP->P << ',' << line.maxP->T << ",cricondenbar\n";
        if (showMaxT) csv << line.cricondentherm->P << ',' << line.cricondentherm->T << ",cricondentherm\n";
    }

    // ---- the console ------------------------------------------------------
    std::cout << "\n  P-T PHASE ENVELOPE at fixed feed, TRACED BY CONTINUATION\n"
                 "      One equation of state prices both phases, so the boundary"
                 " of this feed is one line: it is\n"
                 "      followed from " << line.start << ",\n"
                 "      with the specified variable switched to the one that"
                 " changes fastest (Michelsen, Fluid Phase\n"
                 "      Equilib. 4 (1980) 1; Michelsen & Mollerup 2007, Ch. 12),"
                 " so the pressure and temperature\n"
                 "      maxima are ordinary points and the critical point is"
                 " stepped over and read on the line.\n"
                 "      The line is drawn from `from` ("
              << fmt(P0 / 1.0e5, 3) << " bar) upwards; `to` and `n` do not"
                 " limit it (the temperatures at\n"
                 "      `from` and `to` are read off the line).  Jacobian: "
              << (line.analyticJacobian ? "analytic ln phi derivatives" : "differenced")
              << "; " << line.correctorSolves << " corrector solves, "
              << line.abandoned << " step(s) abandoned and halved.\n"
                 "      Where it ended: " << line.stop << ".\n\n"
                 "      bubble: " << nb << " point(s)      dew: " << nd << " point(s)\n\n"
              << "      " << std::left << std::setw(12) << "P [bar]"
              << std::right << std::setw(14) << "T [K]" << std::setw(10) << "kind" << "\n";
    const std::size_t stride = rows.size() > 28 ? rows.size() / 24 : 1;
    for (std::size_t i = 0; i < rows.size(); i += stride)
        std::cout << "      " << std::left << std::setw(12) << fmt(rows[i].P / 1.0e5, 3)
                  << std::right << std::setw(14) << fmt(rows[i].T, 3) << std::setw(10)
                  << (rows[i].kind == sl::Kind::bubble ? "bubble" : "dew") << "\n";

    diag_["bubble_points"] = static_cast<scalar>(nb);
    diag_["dew_points"]    = static_cast<scalar>(nd);
    diag_["closed"]        = closed_ ? 1.0 : 0.0;

    if (showCritical)
    {
        std::cout << "\n      CRITICAL POINT of the feed: " << fmt(line.critical->T, 3)
                  << " K, " << fmt(line.critical->P / 1.0e5, 3) << " bar.  Here the"
                     " bubble and dew branches meet: the two phases\n      become"
                     " one, every K is 1.  It is read on the line where ln K"
                     " changes sign, not solved as a\n      point (the system is"
                     " singular there).\n";
        diag_["critical_T_K"]   = line.critical->T;
        diag_["critical_P_bar"] = line.critical->P / 1.0e5;
    }
    if (showMaxP)
    {
        std::cout << "\n      CRICONDENBAR: " << fmt(line.maxP->P / 1.0e5, 3)
                  << " bar at " << fmt(line.maxP->T, 3) << " K, the highest"
                     " pressure at which this feed can be two phases\n      (solved"
                     " on the line: d ln P / dS = 0).  Above it there is no"
                     " saturation point at any temperature.\n";
        diag_["cricondenbar_bar"] = line.maxP->P / 1.0e5;
        diag_["cricondenbar_T_K"] = line.maxP->T;
    }
    if (showMaxT)
    {
        std::cout << "\n      CRICONDENTHERM: " << fmt(line.cricondentherm->T, 3)
                  << " K at " << fmt(line.cricondentherm->P / 1.0e5, 3) << " bar, the"
                     " highest temperature at which this feed can hold any"
                     " liquid\n      (solved on the line: d ln T / dS = 0)."
                     "  Between it and the critical temperature a gas CONDENSES"
                     " on being\n      depressurised (the retrograde region).\n";
        diag_["cricondentherm_K"]     = line.cricondentherm->T;
        diag_["cricondentherm_P_bar"] = line.cricondentherm->P / 1.0e5;
    }

    // ---- the two requested pressures --------------------------------------
    auto atPressure = [&](const sl::Answer& a, scalar P, const char* which)
    {
        std::vector<scalar> Tb, Td;
        for (const auto& c : a.crossings)
            (c.p.kind == sl::Kind::bubble ? Tb : Td).push_back(c.p.T);
        //  the line may START on `from`: its first point is then the answer
        if (!line.points.empty() && std::fabs(line.points.front().P - P) <= 1.0e-9 * P)
        {
            const auto& f = line.points.front();
            auto& v = (f.kind == sl::Kind::bubble ? Tb : Td);
            bool have = false;
            for (scalar t : v) have = have || std::fabs(t - f.T) < 1.0e-6;
            if (!have) v.push_back(f.T);
        }
        std::sort(Tb.begin(), Tb.end());
        std::sort(Td.begin(), Td.end(), [](scalar x, scalar y) { return x > y; });
        std::cout << "\n      At `" << (std::string(which) == "first" ? "from" : "to")
                  << "`, " << fmt(P / 1.0e5, 3) << " bar:";
        if (Tb.empty() && Td.empty())
        { std::cout << " " << (a.none.empty() ? "no saturation point" : a.none) << ".\n"; return; }
        for (scalar t : Tb) std::cout << "  bubble point " << fmt(t, 3) << " K;";
        for (scalar t : Td) std::cout << "  dew point " << fmt(t, 3) << " K;";
        if (Td.size() > 1)
            std::cout << "  two dew points: the pressure lies between the critical"
                         " pressure and the cricondenbar";
        if (Tb.size() > 1)
            std::cout << "  two bubble points: the pressure lies between the critical"
                         " pressure and the cricondenbar";
        std::cout << "\n";
        if (!Tb.empty()) diag_[std::string("bubble_") + which + "_K"] = Tb.front();
        if (Tb.size() > 1) diag_[std::string("bubble_") + which + "_second_K"] = Tb[1];
        if (!Td.empty()) diag_[std::string("dew_") + which + "_K"] = Td.front();
        if (Td.size() > 1) diag_[std::string("dew_") + which + "_second_K"] = Td[1];
    };
    atPressure(atFrom, P0, "first");
    atPressure(atTo,   P1, "last");

    // ---- the certificate's count, and what the line did not do ------------
    diag_["certified_points"] = static_cast<scalar>(certified);
    if (refused > 0) diag_["refused_points"] = static_cast<scalar>(refused);
    std::cout << "\n      Stability certificate (tangent-plane test of the feed's"
                 " phase at every point): " << certified << " point(s)"
                 " certified, " << refused << " refused";
    if (notAsked > 0) std::cout << ", " << notAsked << " not tested";
    std::cout << ".  A certified point is one where the\n      search found no"
                 " phase of lower Gibbs energy from its starts: a search, not a"
                 " proof.\n";
    if (refused > 0)
    {
        std::ostringstream m;
        m << refused << " traced point(s) satisfy the saturation equations and"
             " are NOT a phase boundary: the feed's own phase is unstable"
             " there (first at " << firstRefusal << ").  They are left out of"
             " the drawing; the usual cause is a second liquid, which this"
             " two-phase line does not describe.";
        if (AdvisoryLog::instance().add("approximation", "warning",
                                        "phaseEnvelope certificate", m.str()))
            std::cout << "\n      " << m.str() << "\n";
    }
    if (!closed_)
    {
        std::ostringstream m;
        m << "the traced envelope is NOT closed: " << line.stop
          << (line.critical ? "" : "; no critical point was passed")
          << ".  What is drawn is the part of the line that was reached, and"
             " no critical point, cricondenbar or cricondentherm is claimed"
             " beyond the ones printed above.";
        if (AdvisoryLog::instance().add("approximation", "warning",
                                        "phaseEnvelope closure", m.str()))
            std::cout << "\n      " << m.str() << "\n";
    }
    return true;
}

int PhaseEnvelope::run(const DictPtr& dict,
                       const ThermoPackage& thermo,
                       int verbosity)
{
    const std::size_t n = thermo.n();

    // ---- the feed, which is the whole point: an envelope belongs to ONE z --
    auto zdict = dict->subDict("composition");
    sVector z(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& k : zdict->keys())
    {
        z[thermo.indexOf(k)] = zdict->lookupScalar(k);
        zsum += z[thermo.indexOf(k)];
    }
    if (zsum <= 0.0)
        throw std::runtime_error("phaseEnvelope: the `composition {}` block is"
            " empty or sums to zero -- an envelope is a curve for ONE feed and"
            " there is no default feed to fall back on.");
    if (std::fabs(zsum - 1.0) > 1.0e-9)
    {
        //  NORMALISED AND SAID SO.  Silently rescaling a feed changes which
        //  curve is drawn, and the reader compares it against a published
        //  envelope for the composition they typed.
        std::cout << "  [envelope] the feed sums to " << fmt(zsum, 6)
                  << ", normalised to 1.\n";
        for (auto& v : z) v /= zsum;
    }
    if (n < 2)
        throw std::runtime_error("phaseEnvelope: a P-T envelope needs at least"
            " two components.  A pure compound has no envelope -- its"
            " liquid-vapour coexistence is a single LINE, which is what the"
            " `purePhaseDiagram` op draws.");

    auto pd = dict->subDict("pressure");
    const scalar P0 = pd->lookupScalar("from", Dims::pressure);
    const scalar P1 = pd->lookupScalar("to",   Dims::pressure);
    const int    np = static_cast<int>(pd->lookupScalarOrDefault("n", 40.0));
    if (!(P1 > P0) || np < 2)
        throw std::runtime_error("phaseEnvelope: `pressure { from; to; n; }`"
            " needs to > from and n >= 2.");

    diag_.clear();
    traced_ = closed_ = hasCritical_ = hasMaxP_ = hasMaxT_ = false;

    // ---- the route ---------------------------------------------------------
    //  ONE equation of state for both phases (phi-phi): the envelope is one
    //  line with a critical point on it, and it is TRACED (C682 S3).  Any
    //  other package prices the liquid and the vapour with two models: no
    //  critical point exists between them, the line simply ends, and it is
    //  marched in pressure as before.
    if (thermo.vleWorld() == "phiPhi" && traceByContinuation(dict, thermo, z, P0, P1))
    {
        (void)verbosity;
        return 0;
    }

    // ---- march each branch, and remember WHERE each one died --------------
    //
    //  THE MARCH IS IN PRESSURE, and that choice is what bounds the answer.
    //  T_bubble(P) is single-valued to the critical point, so the bubble
    //  branch traces cleanly.  The dew branch is NOT single-valued in P: above
    //  the cricondenbar no dew point exists, and below it there are two --
    //  the retrograde pair.  So the dew march is expected to stop, and where
    //  it stops is a RESULT, not a failure to tune away.
    //  A CONVERGED POINT IS NOT NECESSARILY A POINT ON THIS CURVE, and the
    //  first version of this op learned that the hard way.  Both saturation
    //  solvers bracket T in [200, 700] K and are warm-started from the
    //  previous step; with a wide bracket, Newton can converge to a DIFFERENT
    //  root and report success.  On a C3/C4/C5 feed the bubble branch rose
    //  243 -> 332 K to 16 bar and then came back at 268 K -- a bubble
    //  temperature FALLING as pressure rises, which is thermodynamically
    //  impossible -- and the cricondentherm detector duly read the resulting
    //  spike on the dew branch as a maximum and published 371.492 K.  A
    //  plausible number, confidently reported, from a root nobody asked for.
    //
    //  So each accepted point must be CONTINUOUS with the branch it joins:
    //
    //    * the BUBBLE curve is monotonically increasing in P up to the
    //      critical point -- that is physics, not a heuristic -- so a step
    //      that lowers T is rejected outright;
    //    * the DEW curve is NOT monotone (the cricondentherm is an interior
    //      maximum), so it gets a continuity test instead: a step far larger
    //      than the branch's own recent steps is a jump, not a curve.
    //
    //  A rejected step ENDS the branch and is recorded as a ROOT JUMP, which
    //  is a different finding from a turning point and is reported as one.
    auto typicalStep = [](const std::vector<Pt>& v) -> scalar
    {
        if (v.size() < 3) return 0.0;
        std::vector<scalar> d;
        for (std::size_t i = 1; i < v.size(); ++i)
            d.push_back(std::fabs(v[i].T - v[i-1].T));
        std::sort(d.begin(), d.end());
        return d[d.size() / 2];
    };

    Branch bub, dew;
    scalar Tguess_b = 0.0, Tguess_d = 0.0;
    for (int i = 0; i < np; ++i)
    {
        const scalar P = P0 + (P1 - P0) * i / (np - 1);

        if (bub.stoppedAt == 0.0)
        {
            auto r = BubblePoint::compute(thermo, z, P, Tguess_b);
            const bool ok = r.converged && r.T > 0.0;
            const bool falls = ok && !bub.pts.empty() && r.T < bub.pts.back().T;
            //  A gamma-phi cubic vapour whose incipient phase has NO vapour
            //  root at (T, P, y) is priced on the cubic's flagged
            //  pseudo-root (CubicEoS.H): the iteration may converge there, but
            //  the point is not a bubble point of a vapour.  The branch ENDS
            //  at the first such point (CL-01).
            const bool pseudo = ok && !falls && thermo.hasEos()
                && thermo.vleWorld() != "phiPhi"
                && thermo.eos().vapourRootIsPseudo(r.T, P, r.y);
            if (pseudo)
            { bub.stoppedAt = P; bub.pseudoRoot = true; }
            else if (ok && !falls)
            { bub.pts.push_back({P, r.T}); Tguess_b = r.T; }
            else if (bub.pts.empty())
                bub.failedBefore.push_back(P);      // not started yet: march on
            else
            { bub.stoppedAt = P; bub.rootJump = falls; }
        }
        if (dew.stoppedAt == 0.0)
        {
            auto r = DewPoint::compute(thermo, z, P, Tguess_d);
            const bool ok = r.converged && r.T > 0.0;
            const scalar typ = typicalStep(dew.pts);
            const bool jump = ok && typ > 0.0 && !dew.pts.empty()
                           && std::fabs(r.T - dew.pts.back().T) > 8.0 * typ;
            if (ok && !jump)
            { dew.pts.push_back({P, r.T}); Tguess_d = r.T; }
            else if (dew.pts.empty())
                dew.failedBefore.push_back(P);      // not started yet: march on
            else
            { dew.stoppedAt = P; dew.rootJump = jump; }
        }
    }
    bub.ranOut = (bub.stoppedAt == 0.0);
    dew.ranOut = (dew.stoppedAt == 0.0);

    if (bub.pts.empty() && dew.pts.empty())
        throw std::runtime_error("phaseEnvelope: neither branch converged at"
            " any pressure in the requested range.  That is a statement about"
            " the RANGE, not about the mixture: check that `pressure { from;"
            " to; }` brackets the two-phase region for this feed.");

    //  the published table (C480): the same rows, P in bar
    {
        PublishedTable tab;
        tab.name = "envelope";
        tab.description = "one row per converged point of the marched branches: T, P and the branch (family 0 bubble, 1 dew)";
        tab.columns = { { "T_K", "K" }, { "P_bar", "bar" }, { "family", "-" } };
        for (const auto& p : bub.pts) tab.rows.push_back({ p.T, p.P / 1.0e5, 0.0 });
        for (const auto& p : dew.pts) tab.rows.push_back({ p.T, p.P / 1.0e5, 1.0 });
        hasBub_ = !bub.pts.empty(); hasDew_ = !dew.pts.empty();
        tables_.clear();
        tables_.push_back(std::move(tab));
    }

    // ---- the CSV, which is what a plot consumes ---------------------------
    if (dict->found("output"))
    {
        const std::string file = dict->subDict("output")->lookupWord("file");
        records::refuseStandardsWrite("phaseEnvelope", "file", file);
        std::ofstream csv(file);
        if (!csv.is_open())
            throw std::runtime_error("phaseEnvelope: cannot open output file '"
                                     + file + "'");
        csv << "P_Pa,T_K,curve\n";
        for (const auto& p : bub.pts) csv << p.P << ',' << p.T << ",bubble\n";
        for (const auto& p : dew.pts) csv << p.P << ',' << p.T << ",dew\n";
    }

    // ---- the console table ------------------------------------------------
    //  THE METHOD'S BOUNDARY IS STATED ALWAYS, not only when a branch happens
    //  to stop at a turning point.  The first version put it inside the
    //  stopped-branch message, so neither witness printed it: one branch ran
    //  out of range, the others stopped on a root jump, and both paths return
    //  before it.  A limitation that only announces itself on one of three
    //  outcomes is a limitation the reader meets by luck.
    std::cout << "\n  P-T PHASE ENVELOPE at fixed feed, marched in PRESSURE\n"
                 "      This trace does NOT close the nose.  A"
                 " pressure-marched specification cannot pass the\n"
                 "      cricondenbar, where the dew curve ceases to be"
                 " single-valued in P.  Closing an envelope\n"
                 "      is done by continuation with a switching"
                 " specification (Michelsen, Fluid Phase Equilib.\n"
                 "      4 (1980) 1) -- a different algorithm, not a"
                 " tolerance -- and Choupo runs it when ONE\n"
                 "      equation of state prices both phases (a phi-phi"
                 " package).  This package prices its two\n"
                 "      phases with two models: there is no critical point"
                 " between them for a line to close\n"
                 "      through, so its envelope is marched and ends where"
                 " the march does.\n\n"
                 "      bubble: " << bub.pts.size() << " point(s)"
                 "      dew: " << dew.pts.size() << " point(s)\n\n"
              << "      " << std::left << std::setw(12) << "P [bar]"
              << std::right << std::setw(14) << "T_bubble [K]"
              << std::setw(14) << "T_dew [K]" << "\n";
    const std::size_t rows = std::max(bub.pts.size(), dew.pts.size());
    const std::size_t stride = rows > 14 ? rows / 12 : 1;
    for (std::size_t i = 0; i < rows; i += stride)
    {
        const scalar P = (i < bub.pts.size()) ? bub.pts[i].P
                       : (i < dew.pts.size()) ? dew.pts[i].P : 0.0;
        std::cout << "      " << std::left << std::setw(12) << fmt(P / 1.0e5, 3)
                  << std::right << std::setw(14)
                  << (i < bub.pts.size() ? fmt(bub.pts[i].T, 3) : "--")
                  << std::setw(14)
                  << (i < dew.pts.size() ? fmt(dew.pts[i].T, 3) : "--") << "\n";
    }

    diag_["bubble_points"] = static_cast<scalar>(bub.pts.size());
    diag_["dew_points"]    = static_cast<scalar>(dew.pts.size());
    //  The temperature at each end of each drawn branch, so a case that
    //  marches two pressures pins the temperature AT those pressures against
    //  an independent calculation (envelope05, EX-05).
    if (!bub.pts.empty())
    { diag_["bubble_first_K"] = bub.pts.front().T; diag_["bubble_last_K"] = bub.pts.back().T; }
    if (!dew.pts.empty())
    { diag_["dew_first_K"] = dew.pts.front().T; diag_["dew_last_K"] = dew.pts.back().T; }

    // ---- WHERE IT STOPPED, AND WHY -- the part that is the deliverable ----
    //
    //  A branch that ends is the normal outcome of this method, not an
    //  incident.  What must never happen is the reader taking the last point
    //  for the cricondentherm: the true extremum is PAST where a
    //  pressure-marched trace can look, so the last point is a lower bound on
    //  it and nothing more.
    //  THE CRICONDENTHERM, WHEN THE TRACE ACTUALLY BRACKETS IT.  Marching in
    //  PRESSURE, the temperature maximum is NOT a turning point for the
    //  specification -- T_dew(P) stays single-valued through it -- so the
    //  trace walks straight over it and the maximum is visible in the data.
    //  (The first version of this op claimed the opposite in its own
    //  announcement, and the first run refuted it: the dew branch peaked at
    //  274.687 K and came back down.  What a P-march cannot pass is the
    //  CRICONDENBAR.)  Reported only when an INTERIOR point is higher than
    //  both neighbours -- an endpoint maximum means the range stops there,
    //  which is a statement about the range.
    auto cricondentherm = [&](const Branch& b, const char* what)
    {
        if (b.pts.size() < 3) return;
        std::size_t best = 0;
        for (std::size_t i = 1; i + 1 < b.pts.size(); ++i)
            if (b.pts[i].T > b.pts[best].T) best = i;
        if (best == 0 || best + 1 >= b.pts.size()) return;
        if (!(b.pts[best].T > b.pts[best-1].T && b.pts[best].T > b.pts[best+1].T))
            return;
        std::cout << "\n      CRICONDENTHERM on the " << what << " branch:"
                     " the highest temperature at which this feed can hold\n"
                     "      any " << (std::string(what) == "dew" ? "liquid" : "vapour")
                  << " is bracketed at " << fmt(b.pts[best].T, 3) << " K near "
                  << fmt(b.pts[best].P / 1.0e5, 3) << " bar -- a BRACKETED"
                     " maximum of the traced points,\n      not a refined"
                     " extremum: the true peak lies between "
                  << fmt(b.pts[best-1].P / 1.0e5, 3) << " and "
                  << fmt(b.pts[best+1].P / 1.0e5, 3) << " bar and this op does"
                     " not solve for it.\n";
        diag_[std::string(what) + "_cricondentherm_K"] = b.pts[best].T;
    };
    cricondentherm(dew, "dew");
    cricondentherm(bub, "bubble");

    auto report = [&](const char* what, const Branch& b, const char* turning)
    {
        //  A BRANCH THAT NEVER STARTED IS NOT A BRANCH THAT STOPPED, and the
        //  first version conflated them: it reported "stopped at 1.000 bar,
        //  last converged point 0.000 K at 0.000 bar", which is a sentence
        //  about nothing.  The distinction is not cosmetic -- an empty branch
        //  usually means the range or the solver's own temperature bracket
        //  excludes it, and that is a different remedy from a turning point.
        if (b.pts.empty())
        {
            std::ostringstream m;
            m << "the " << what << " branch produced NO converged point at any"
              << " of the " << b.failedBefore.size() << " pressure(s) tried in"
              << " the requested range, every one of them attempted.  This is"
              << " not a turning point: the branch never started.  The usual causes are a"
              << " pressure range that does not reach it, or a "
              << what << " temperature outside the saturation solver's own"
              << " bracket (200-700 K; 100-700 K on a phi-phi package), which a light feed's bubble line sits"
              << " below.  Nothing is drawn for it and nothing is claimed"
              << " about it.";
            if (AdvisoryLog::instance().add("approximation", "warning",
                                            std::string("phaseEnvelope ") + what,
                                            m.str()))
                std::cout << "\n      " << m.str() << "\n";
            return;
        }
        if (!b.failedBefore.empty())
        {
            //  A LATE START (EX-01): the pressures below the first converged
            //  point, every one tried, each named in the console, the range
            //  and count on the advisory log.
            std::ostringstream m;
            m << "the " << what << " branch produced no point at the "
              << b.failedBefore.size() << " pressure(s) from "
              << fmt(b.failedBefore.front() / 1.0e5, 3) << " to "
              << fmt(b.failedBefore.back() / 1.0e5, 3) << " bar, every one"
              << " tried, and first converged at "
              << fmt(b.pts.front().P / 1.0e5, 3) << " bar ("
              << fmt(b.pts.front().T, 3) << " K); it is drawn from there.  The"
              << " usual cause is a " << what << " temperature outside the"
              << " saturation solver's own bracket (200-700 K; 100-700 K on a phi-phi package) at the lower"
              << " pressures, which a light feed's bubble line sits below.  The"
              << " missing low-pressure part is not drawn and nothing is"
              << " claimed about it.";
            if (AdvisoryLog::instance().add("approximation", "warning",
                                            std::string("phaseEnvelope ") + what
                                            + " start", m.str()))
            {
                std::cout << "\n      " << m.str() << "\n      pressures tried"
                             " below the first point [bar]:";
                for (std::size_t k = 0; k < b.failedBefore.size(); ++k)
                    std::cout << (k % 12 == 0 ? "\n        " : " ")
                              << fmt(b.failedBefore[k] / 1.0e5, 3);
                std::cout << "\n";
            }
        }
        if (b.ranOut)
        {
            std::cout << "\n      The " << what << " branch reached the top of"
                         " the requested range without stopping.  That means\n"
                         "      the range does not yet contain its turning"
                         " point -- not that the branch has none.\n";
            return;
        }
        const scalar lastT = b.pts.back().T;
        const scalar lastP = b.pts.back().P;
        std::ostringstream m;
        if (b.pseudoRoot)
        {
            m << "the " << what << " branch stopped at "
              << fmt(b.stoppedAt / 1.0e5, 3) << " bar because the incipient"
              << " vapour has NO vapour root of the equation of state there"
              << " (the cubic has one root, a liquid-like one; any value it"
              << " would return under the vapour label is a flagged"
              << " pseudo-root, CubicEoS.H).  The point was DISCARDED rather"
              << " than drawn.  The last kept point is " << fmt(lastT, 3)
              << " K at " << fmt(lastP / 1.0e5, 3) << " bar.";
            if (AdvisoryLog::instance().add("approximation", "warning",
                                            std::string("phaseEnvelope ") + what,
                                            m.str()))
                std::cout << "\n      " << m.str() << "\n";
            return;
        }
        if (b.rootJump)
        {
            m << "the " << what << " branch stopped at "
              << fmt(b.stoppedAt / 1.0e5, 3) << " bar because the saturation"
              << " solve CONVERGED THERE TO A DIFFERENT ROOT -- the step was"
              << " discontinuous with the curve it would have joined ("
              << (std::string(what) == "bubble"
                    ? "a bubble temperature falling as pressure rises, which"
                      " is impossible"
                    : "a step many times the branch's own recent steps")
              << ").  Both saturation solvers bracket T in 200-700 K (100-700 K on a phi-phi package) and are"
              << " warm-started, so a wide bracket lets Newton land elsewhere"
              << " and report success.  The point was DISCARDED rather than"
              << " drawn: a converged point is not necessarily a point on this"
              << " curve.  The last kept point is " << fmt(lastT, 3) << " K at "
              << fmt(lastP / 1.0e5, 3) << " bar, and it is where the trace"
              << " became untrustworthy -- not a feature of the mixture.";
            if (AdvisoryLog::instance().add("approximation", "warning",
                                            std::string("phaseEnvelope ") + what,
                                            m.str()))
                std::cout << "\n      " << m.str() << "\n";
            return;
        }
        m << "the " << what << " branch stopped at "
          << fmt(b.stoppedAt / 1.0e5, 3) << " bar; the last converged point is "
          << fmt(lastT, 3) << " K at " << fmt(lastP / 1.0e5, 3) << " bar.  A"
          << " pressure-marched trace cannot pass " << turning << ", where the"
          << " curve ceases to be single-valued in P, nor the critical point,"
          << " where the two branches merge and the Jacobian degenerates."
          << "  The last point is therefore a STOPPING point and not an"
          << " extremum of anything: it is where this specification runs out,"
          << " which the physics does not mark.  Closing the nose needs"
          << " arc-length continuation with a switching specification"
          << " (Michelsen 1980) -- a different algorithm, not a tolerance --"
          << " which runs on a phi-phi package, where one equation of state"
          << " prices both phases and the envelope has a critical point to"
          << " close through.";
        if (AdvisoryLog::instance().add("approximation", "warning",
                                        std::string("phaseEnvelope ") + what,
                                        m.str()))
            std::cout << "\n      " << m.str() << "\n";
    };
    report("bubble", bub, "the cricondenbar");
    report("dew", dew, "the cricondenbar");

    if (!bub.ranOut) diag_["bubble_stopped_bar"] = bub.stoppedAt / 1.0e5;
    if (!dew.ranOut) diag_["dew_stopped_bar"]    = dew.stoppedAt / 1.0e5;
    //  A late start (EX-01): where the branch first converged and how many
    //  pressures below it were tried and failed.  Only when the branch has
    //  points: a branch with none "never started" and says so.
    for (const Branch* pb : { &bub, &dew })
    {
        const std::string what = (pb == &bub) ? "bubble" : "dew";
        if (!pb->pts.empty() && !pb->failedBefore.empty())
        {
            diag_[what + "_first_bar"]     = pb->pts.front().P / 1.0e5;
            diag_[what + "_failed_before"] = static_cast<scalar>(pb->failedBefore.size());
        }
    }

    (void)verbosity;
    return 0;
}

std::string PhaseEnvelope::defaultViews(const std::string& op) const
{
    if (!hasBub_ && !hasDew_) return {};
    std::string ser;
    if (hasBub_) ser += " { name bubble; label \"bubble curve (liquid begins to boil)\"; op " + op + "; table envelope; select { family 0; } x T_K; y P_bar; style lines; }";
    if (hasDew_) ser += " { name dew; label \"dew curve (vapour begins to condense)\"; op " + op + "; table envelope; select { family 1; } x T_K; y P_bar; style lines; }";
    if (!traced_)
        return "{ name envelope; type series; title \"" + op + ": P-T phase envelope of the feed (marched in pressure; the trace does not close the nose)\";"
               " xAxis { label \"temperature, T\"; } yAxis { label \"pressure, P\"; } series (" + ser + " ); }\n";
    //  THE THREE MARKED POINTS, one sentence each: what the student reads.
    if (hasCritical_) ser += " { name critical; label \"critical point: the two branches meet, liquid and vapour become one phase\"; op " + op + "; table envelope; select { family 2; } x T_K; y P_bar; style markers; }";
    if (hasMaxP_) ser += " { name cricondenbar; label \"cricondenbar: above this pressure the feed is one phase at every temperature\"; op " + op + "; table envelope; select { family 3; } x T_K; y P_bar; style markers; }";
    if (hasMaxT_) ser += " { name cricondentherm; label \"cricondentherm: above this temperature no liquid forms at any pressure\"; op " + op + "; table envelope; select { family 4; } x T_K; y P_bar; style markers; }";
    return "{ name envelope; type series; title \"" + op + ": P-T phase envelope of the feed (traced by continuation"
           + (closed_ ? "; closed through the critical point" : "; not closed") + ")\";"
           " xAxis { label \"temperature, T\"; } yAxis { label \"pressure, P\"; } series (" + ser + " ); }\n";
}
} // namespace Choupo
