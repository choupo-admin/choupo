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

#include "thermo/electrolyte/PitzerHMW.H"

#include "core/Advisory.H"
#include "thermo/electrolyte/PitzerForm.H"
#include "thermo/electrolyte/PitzerSingleSalt.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/ReviewRecord.H"

#include <algorithm>
#include <cmath>
#include <iostream>
#include <map>
#include <memory>
#include <numeric>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

// ---- the binary (cation,anion) virial set ----------------------------------
namespace {

// Pitzer pair parameters for one (cation,anion).  Absent pairs default to all
// zeros -> no specific interaction (the long-range DH term still applies).
// (T-slot fields + applyT below close the HMW half of the Pitzer-T gap:
//  the single-salt kernel already evaluates beta(T)/Cphi(T), and the two
//  surfaces must never diverge in T -- forum 100.2/#101/#103.)
struct Pair
{
    double beta0 = 0.0, beta1 = 0.0, beta2 = 0.0, Cphi = 0.0;
    double alpha1 = 2.0, alpha2 = 12.0;
    bool   found  = false;

    // Temperature slots (same record keys the single-salt kernel reads):
    // linear Parker-calorimetric slopes, or the FULL Silvester-Pitzer 1977
    // eqs 30-32 when the record carries sp_q1..q14.  Both are DEVIATIONS
    // from the validated 25 C surface, exactly zero at 298.15 K.
    double dbeta0_dT = 0.0, dbeta1_dT = 0.0, dCphi_dT = 0.0;
    double dbeta2_dT = 0.0;     // 2-2 sulfates (Silvester & Pitzer 1978 eq. 11); linear form only
    bool   spForm = false;
    bool   seriesForm = false;  // tCorrelationForm temperatureSeries (C696 S2a)
    TemperatureSeries sB0, sB1, sB2, sCp;   // empty unless seriesForm
    double spB0[5] = {0,0,0,0,0};
    double spB1[3] = {0,0,0};
    double spCp[4] = {0,0,0,0};
    double TvalidLo = 273.15, TvalidHi = 573.15;
    std::string name;                       // "cation|anion" for advisories
    TemperatureSpan span;                   // the record's temperature validity (EL-02)

    // d/dT [1/K] of the four virials at T (C696 S2a-4a).  LAZY and NOT stored in
    // Pair (a Pair is copied per cell of the parameter table on every reset, and
    // four extra doubles there cost 9 % of an evaluate): a caller that wants the
    // slopes (verifyTemperatureForms, the dump, the future L^E path) asks.  The
    // same forms as the single-salt kernel's dbeta0T_dT .. dCphiT_dT.
    struct Slopes { double dB0 = 0.0, dB1 = 0.0, dB2 = 0.0, dCp = 0.0; };
    Slopes slopes(double T) const
    {
        Slopes d;
        if (seriesForm)
        {
            d.dB0 = sB0.dDelta(T); d.dB1 = sB1.dDelta(T);
            d.dB2 = sB2.dDelta(T); d.dCp = sCp.dDelta(T);
        }
        else if (spForm)
        {
            d.dB0 = PitzerSingleSalt::spDeriv30(spB0, T);
            d.dB1 = PitzerSingleSalt::spDeriv31(spB1, T);
            d.dB2 = 0.0;
            d.dCp = PitzerSingleSalt::spDeriv32(spCp, T);
        }
        else
        {
            d.dB0 = dbeta0_dT; d.dB1 = dbeta1_dT; d.dB2 = dbeta2_dT; d.dCp = dCphi_dT;
        }
        return d;
    }

    // Shift the virials to T (mutating: applied ONCE on cache insert).
    // The formulas are the single-salt kernel's own statics -- ONE source.
    void applyT(double T)
    {
        if (!found) return;
        span.check(T);                      // the shared line, once per pair per run
        if (T == 298.15) return;
        if (seriesForm)
        {
            beta0 += sB0.delta(T);
            beta1 += sB1.delta(T);
            beta2 += sB2.delta(T);
            Cphi  += sCp.delta(T);
        }
        else if (spForm)
        {
            beta0 += PitzerSingleSalt::spEval30(spB0, T)
                   - PitzerSingleSalt::spEval30(spB0, 298.15);
            beta1 += PitzerSingleSalt::spEval31(spB1, T)
                   - PitzerSingleSalt::spEval31(spB1, 298.15);
            Cphi  += PitzerSingleSalt::spEval32(spCp, T)
                   - PitzerSingleSalt::spEval32(spCp, 298.15);
        }
        else
        {
            beta0 += dbeta0_dT * (T - 298.15);
            beta1 += dbeta1_dT * (T - 298.15);
            Cphi  += dCphi_dT  * (T - 298.15);
            if (dbeta2_dT != 0.0) beta2 += dbeta2_dT * (T - 298.15);
        }
    }
};

// Read a (cation,anion) pair from the SHARED pairs.dat (case-local overlay
// honoured by findPair).  Missing -> all-zero (announced once by the caller).
// Under a Pitzer SET (low-T L1a): the set's member first; a CLOSED set never
// reads the tree; an OPEN set reads the tree for a pair it does not hold.
Pair readPair(const std::string& cation, const std::string& anion,
              const PitzerSet* set = nullptr)
{
    Pair p;
    p.name = cation + "|" + anion;
    DictPtr d = set ? set->pair(cation, anion) : DictPtr();
    if (!d && (!set || !set->closed)) d = findPitzerPair(cation, anion);
    if (!d) return p;
    p.beta0  = d->lookupScalar("beta0");
    p.beta1  = d->lookupScalar("beta1");
    p.beta2  = d->lookupScalarOrDefault("beta2", 0.0);
    p.Cphi   = d->lookupScalar("Cphi");
    p.alpha1 = d->lookupScalarOrDefault("alpha1", 2.0);
    p.alpha2 = d->lookupScalarOrDefault("alpha2", 12.0);
    p.found  = true;
    // The record's DECLARED T-correlation form (shared resolver: the same
    // contract + refusals the single-salt loadSalt applies).
    const std::string tForm = resolveTCorrelationForm(d, p.name);
    // T slots (absent -> frozen 25 C virials, the historical behaviour).
    p.dbeta0_dT = d->lookupScalarOrDefault("dbeta0_dT", 0.0);
    p.dbeta1_dT = d->lookupScalarOrDefault("dbeta1_dT", 0.0);
    p.dCphi_dT  = d->lookupScalarOrDefault("dCphi_dT",  0.0);
    p.dbeta2_dT = d->lookupScalarOrDefault("dbeta2_dT", 0.0);
    if (tForm == "temperatureSeries")
    {
        p.seriesForm = true;
        p.sB0 = readSeries(d, "beta0", p.name);
        p.sB1 = readSeries(d, "beta1", p.name);
        p.sB2 = readSeries(d, "beta2", p.name);
        p.sCp = readSeries(d, "Cphi",  p.name);
    }
    if (tForm == "silvesterPitzer1977")
    {
        p.spForm = true;
        p.spB0[0] = d->lookupScalar("sp_q1");
        p.spB0[1] = d->lookupScalar("sp_q2");
        p.spB0[2] = d->lookupScalar("sp_q3");
        p.spB0[3] = d->lookupScalar("sp_q4");
        p.spB0[4] = d->lookupScalar("sp_q5");
        p.spB1[0] = d->lookupScalar("sp_q6");
        p.spB1[1] = d->lookupScalar("sp_q9");
        p.spB1[2] = d->lookupScalar("sp_q10");
        p.spCp[0] = d->lookupScalar("sp_q11");
        p.spCp[1] = d->lookupScalar("sp_q12");
        p.spCp[2] = d->lookupScalar("sp_q13");
        p.spCp[3] = d->lookupScalar("sp_q14");
    }
    p.TvalidLo = d->lookupScalarOrDefault("TvalidLo", 273.15);
    p.TvalidHi = d->lookupScalarOrDefault("TvalidHi", 573.15);
    p.span     = pitzerSpan(d, cation + "-" + anion);   // the SAME span loadSalt reads (EL-02)
    return p;
}

// ---- ternary MIXING terms (theta / psi) from mixing.dat (slice S3) -----------
// theta_ij : the LIKE-SIGN ion-pair mixing parameter (cation-cation or
//   anion-anion).  The full mixing parameter is Phi_ij = theta_ij + E_theta_ij(I)
//   and Phi'_ij = E_theta'_ij(I); the higher-order electrostatic E_theta(I) is
//   computed in evaluate() from PitzerForm::Etheta (non-zero only for unlike-
//   charge same-sign pairs).  Absent theta -> 0 (E_theta may still apply).
// psi_ijk : the TRIPLET parameter (two like-sign i,j + one opposite k).
//
// The mixing kinds are stored ONLY as per-(kind) per-key records under
// parameters/Pitzer/<kind>/<name>.dat (the monolithic
// electrolyte/mixing.dat is gone), with the same per-entry nearest-wins
// case-local overlay the pair records use.  Read one record's `value`,
// or NaN if absent.
// EVERY reader below is called from inside evaluate()'s triple loops over the
// ions, i.e. on every single gamma evaluation, and each one used to open, read
// and PARSE a file to answer.  A 17-point scaling scan spent over two minutes in
// the tokenizer.  These parameters are curated constants for the run: read them
// once, keyed by the ion names, and remember the ABSENT ones too (a missing
// theta is a fact, and re-discovering it a million times costs the same as
// finding a present one).
static const DictPtr& parsedOnceHMW(const fs::path& p)
{
    static std::map<std::string, DictPtr> cache;
    auto it = cache.find(p.string());
    if (it == cache.end())
        it = cache.emplace(p.string(), Dictionary::fromFile(p.string())).first;
    return it->second;
}

// ---- trial values and declared evidence of the mixing records (C570 S1) ----
// The scope alive on THIS thread, or null.  Consulted by readTheta / readPsi
// before their memos; see PitzerHMW::ScopedMixingOverride in the header.
static thread_local const PitzerHMW::ScopedMixingOverride* activeMixingOverride = nullptr;

static std::string likeKey(const std::string& a, const std::string& b)
{
    return a < b ? a + "|" + b : b + "|" + a;
}

// What a mixing record DECLARES about its own evidence (both blocks optional;
// a record with neither never enters these maps, so the 68 records that
// predate C570 cost one empty() test per evaluation and say nothing).
struct MixingMeta
{
    std::string label;                  // "theta(NH4,Na)" / "psi(NH4,Na,Cl)"
    bool        hasT = false;
    bool        hasSeries = false;      // the record carries a temperatureSeries list (C696 S2a-2E)
    double      Tmin = 0.0, Tmax = 0.0; // [K]
    double      Imax = std::nan("");    // [mol/kg]; NaN = not declared
    std::string reviewStatus;           // "" | interim | autoPromoted | ...
    std::string reviewReason;
    DictPtr     provenance;
};

// Keyed by the record ("theta/NH4-Na"): filled when the file is first read.
static std::map<std::string, MixingMeta>& mixingMetaByRecord()
{
    static std::map<std::string, MixingMeta> m;
    return m;
}

// Keyed by the reader's own memo key ("theta:i|j", "psi:l1|l2|opp"): the
// record that ANSWERED that lookup, so a case-local legacy mixing.dat entry
// that wins the precedence never borrows the catalogue record's statements.
static std::map<std::string, const MixingMeta*>& mixingMetaInPlay()
{
    static std::map<std::string, const MixingMeta*> m;
    return m;
}

static void noteMixingMeta(const std::string& kind, const std::string& name,
                           const DictPtr& d, bool hasSeries)
{
    const bool hasValidity = d->found("validity");
    const bool hasProv     = d->found("provenance");
    if (!hasValidity && !hasProv && !hasSeries) return;
    MixingMeta m;
    std::string ions = name;
    std::replace(ions.begin(), ions.end(), '-', ',');
    m.label = kind + "(" + ions + ")";
    m.hasSeries = hasSeries;
    const std::string rec = "Pitzer mixing record " + kind + "/" + name + ".dat";
    //  The span has two homes (C696 S2a-2E): the top-level `validity { Tmin; Tmax; }`
    //  (C570) and the pair records' `provenance.validity.temperature { min; max; }`.
    //  Both present and different refuses; one end without the other refuses.
    bool   haveTop = false, haveProvT = false;
    double topLo = 0.0, topHi = 0.0, provLo = 0.0, provHi = 0.0;
    if (hasValidity)
    {
        const DictPtr v = d->subDict("validity");
        if (v->found("Tmin") != v->found("Tmax"))
            throw std::runtime_error(rec + ": `validity` declares one of Tmin / Tmax"
                " without the other -- a temperature span has two ends");
        if (v->found("Tmin"))
        {
            haveTop = true;
            topLo = v->lookupScalar("Tmin");
            topHi = v->lookupScalar("Tmax");
        }
        if (v->found("ionicStrengthMax"))
            m.Imax = v->lookupScalar("ionicStrengthMax");
    }
    if (hasProv)
    {
        m.provenance   = d->subDict("provenance");
        m.reviewStatus = m.provenance->lookupWordOrDefault("reviewStatus", "");
        m.reviewReason = m.provenance->lookupWordOrDefault("reviewReason", "");
        if (m.provenance->found("validity"))
        {
            const DictPtr pv = m.provenance->subDict("validity");
            if (pv->found("temperature"))
            {
                const DictPtr t = pv->subDict("temperature");
                if (t->found("min") != t->found("max"))
                    throw std::runtime_error(rec + ": provenance.validity.temperature"
                        " declares one of min / max without the other");
                if (t->found("min"))
                {
                    haveProvT = true;
                    provLo = t->lookupScalar("min", Dims::temperature);
                    provHi = t->lookupScalar("max", Dims::temperature);
                }
            }
        }
    }
    if (haveTop && haveProvT
        && (std::fabs(topLo - provLo) > 1e-9 || std::fabs(topHi - provHi) > 1e-9))
        throw std::runtime_error(rec + ": the two declared temperature spans differ ("
            + std::to_string(topLo) + "-" + std::to_string(topHi) + " K in `validity`, "
            + std::to_string(provLo) + "-" + std::to_string(provHi)
            + " K in provenance.validity.temperature) -- declare it once");
    if (haveTop || haveProvT)
    {
        m.hasT = true;
        m.Tmin = haveTop ? topLo : provLo;
        m.Tmax = haveTop ? topHi : provHi;
    }
    if (hasSeries && !m.hasT)
        throw std::runtime_error(rec + ": carries a temperatureSeries but declares no"
            " temperature span (provenance { validity { temperature { min ..; max ..; } } })"
            " -- a function of T without the window it was fitted for is a lie");
    if (!m.hasT && std::isnan(m.Imax)
        && m.reviewStatus != "autoPromoted" && m.reviewStatus != "interim")
        return;                                    // nothing this record would ever say
    mixingMetaByRecord().emplace(kind + "/" + name, std::move(m));
}

// The reader found its value in record `kind/name`: remember which record
// answered memo key `memoKey` (no-op for a record that declares nothing).
//  Bumped whenever the in-play map gains or rewrites an entry, so a cache of
//  what the map answers for an ion list (evaluate()'s announcement list) knows
//  when to read it again.
static std::size_t& mixingInPlayGeneration()
{
    static std::size_t g = 0;
    return g;
}

static void noteMixingInPlay(const std::string& kind, const std::string& name,
                             const std::string& memoKey)
{
    const auto& all = mixingMetaByRecord();
    if (all.empty()) return;
    auto it = all.find(kind + "/" + name);
    if (it != all.end())
    {
        mixingMetaInPlay()[kind + ":" + memoKey] = &it->second;
        ++mixingInPlayGeneration();
    }
}

// One record, used at (T, I) with its ions present: say what it declares.
// Moves no number.  Once per record per run (core/Advisory.H, the per-pass
// log with a process latch for the console line).
static void announceMixingUse(const MixingMeta& m, double T, double I)
{
    AdvisoryLog& log = AdvisoryLog::instance();
    const std::string subject = "mixing " + m.label;
    if (m.reviewStatus == "autoPromoted" || m.reviewStatus == "interim")
    {
        const std::string key = m.reviewStatus + ":mixing:" + m.label;
        if (!log.passHas(key)
            && !(m.reviewStatus == "autoPromoted"
                 && announceReviewBlock(subject, "mixing:" + m.label, "", m.provenance)))
        {
            const bool machine = (m.reviewStatus == "autoPromoted");
            if (log.addAnnouncedOnce(key, "provenance", "warning", subject,
                    machine ? "reviewStatus autoPromoted -- promoted AUTOMATICALLY by its"
                              " fitting pipeline; NO human has reviewed it"
                            : "reviewStatus interim -- this mixing record has not yet"
                              " been reviewed against its evidence"))
                std::cerr << "[unreviewed] " << subject << ": reviewStatus "
                          << m.reviewStatus
                          << (machine
                              ? " -- this Pitzer mixing parameter was promoted into the"
                                " catalogue AUTOMATICALLY by its fitting pipeline and NO"
                                " human has reviewed it"
                              : " -- not yet reviewed against its evidence")
                          << (m.reviewReason.empty() ? "" : " (" + m.reviewReason + ")")
                          << ".  Read its provenance{} block and the verdict it"
                             " records before the result is cited.\n";
        }
    }

    constexpr double tolT = 0.01;                  // K, the pair spans' own tolerance
    const bool outT = m.hasT && (T < m.Tmin - tolT || T > m.Tmax + tolT);
    const bool outI = !std::isnan(m.Imax) && I > m.Imax * (1.0 + 1e-9);
    if (!outT && !outI) return;
    const std::string key = "mixingSpan:" + m.label;
    if (log.passHas(key)) return;                  // hot path: stop before building text
    std::ostringstream msg;
    if (outT)
    {
        const bool above = (T > m.Tmax);
        msg << "used at T = " << T << " K, " << (above ? "ABOVE" : "BELOW")
            << " its declared validity span (" << m.Tmin << " " << m.Tmax
            << " K) by " << std::fabs(T - (above ? m.Tmax : m.Tmin)) << " K";
    }
    if (outI)
        msg << (outT ? " and " : "used ") << "at I = " << I
            << " mol/kg, ABOVE the ionic strength of its evidence ("
            << m.Imax << " mol/kg)";
    if (m.hasSeries)
        msg << " -- its temperature function is used beyond the window it was fitted"
               " for, so the term is extrapolated in T (still used)";
    else
        msg << " -- the value is extrapolated, still used; a Pitzer mixing term"
               " without a temperatureSeries carries no temperature dependence, so"
               " it is the record's one value at every T and I";
    //  echoUnderTrial = false (PO-02): a state a search visited is not the answer.
    if (log.addAnnouncedOnce(key, "validity", "warning", "Pitzer " + subject,
                             msg.str(), /*echoUnderTrial=*/false))
        std::cerr << "[mixing-span] Pitzer " << subject << ": " << msg.str()
                  << ".  Read the record's validity{} and provenance{} before the"
                     " result is cited.\n";
}

// A mixing value as the readers return it: the record's 25 C `value` and, when
// the record carries a `temperatureSeries ( { basis ..; coefficient ..; } ... )`
// list, its series (pointer into the per-file cache; null for a record without
// one and for a case-local legacy entry or a fit's trial value).  at(T) is the
// deviation form of the pair records: exactly `v` at 298.15 K.
struct MixVal
{
    double v = std::nan("");
    const TemperatureSeries* series = nullptr;
    double at(double T) const { return series ? v + series->delta(T) : v; }
    double dAt(double T) const { return series ? series->dDelta(T) : 0.0; }   // d/dT [1/K]
};

static MixVal mixingFileValue(const std::string& kind, const std::string& name)
{
    struct Rec { MixVal mv; TemperatureSeries ts; };
    static std::map<std::string, Rec> cache;
    const std::string key = kind + "/" + name;
    auto it = cache.find(key);
    if (it != cache.end()) return it->second.mv;

    // ONE resolver (sealing redesign): case-local mirrored home
    // (constant/parameters/Pitzer/<kind>/<name>.dat) -> legacy snapshot ->
    // standards; a strictly sealed case reads its OWN closure ONLY (resolveRecord
    // returns empty), never the catalogue.  Absence-tolerant: a genuinely absent
    // mixing term stays NaN -> 0 (the historical behaviour); the closure walker
    // pulls every mixing record the run enumerates, so a sealed run never
    // silently drops a present term.
    const fs::path tp = records::resolveRecord(
        std::string("parameters/Pitzer/") + kind + "/" + name + ".dat");
    Rec rec;
    if (!tp.empty() && fs::exists(tp))
    {
        const DictPtr& d = parsedOnceHMW(tp);
        rec.mv.v = d->lookupScalar("value");
        const std::string who = "Pitzer mixing record " + kind + "/" + name
                              + ".dat temperatureSeries";
        bool hasSeries = false;
        if (d->found("temperatureSeries"))
        {
            for (const auto& t : d->lookupDictList("temperatureSeries"))
                rec.ts.add(t->lookupWord("basis"), t->lookupScalar("coefficient"),
                           t->found("T0"), t->found("T0") ? t->lookupScalar("T0") : 0.0,
                           who);
            hasSeries = !rec.ts.empty();
        }
        noteMixingMeta(kind, name, d, hasSeries);
        if (hasSeries)
        {
            const MixingMeta& m = mixingMetaByRecord().at(kind + "/" + name);
            //  1/(T - 263) at 264 K is not an extrapolated number: a pole in or
            //  within 5 K of the declared span refuses, naming record and term.
            rec.ts.guardPoles(m.Tmin, m.Tmax, who);
        }
    }
    auto ins = cache.emplace(key, std::move(rec)).first;
    if (!ins->second.ts.empty()) ins->second.mv.series = &ins->second.ts;
    return ins->second.mv;
}

// theta_ij : order-independent (a,b) like-sign lookup.  Dual leg -- case-local
// mixing.dat list (overlay, as before) then standards per-file.  Absent -> 0.
MixVal readTheta(const std::string& i, const std::string& j)
{
    if (activeMixingOverride)                  // a fit's trial value: never memoised
    {
        double trial = 0.0;
        if (activeMixingOverride->findTheta(i, j, trial)) return MixVal{trial, nullptr};
    }
    static std::map<std::string, MixVal> memo;
    const std::string memoKey = i + "|" + j;
    { auto it = memo.find(memoKey); if (it != memo.end()) return it->second; }
    const MixVal memoVal = [&]() -> MixVal
    {
        const fs::path cl = caseElectrolytePath("mixing.dat");
        if (!cl.empty())
        {
            const DictPtr& d = parsedOnceHMW(cl);
            for (const auto& e : d->lookupDictList("mixing"))
            {
                if (e->lookupWord("kind") != "theta") continue;
                const std::string a = e->lookupWord("a"), b = e->lookupWord("b");
                if ((a == i && b == j) || (a == j && b == i))
                    return MixVal{e->lookupScalar("theta"), nullptr};
            }
        }
        MixVal v = mixingFileValue("theta", i + "-" + j);
        if (!std::isnan(v.v)) { noteMixingInPlay("theta", i + "-" + j, memoKey); return v; }
        v = mixingFileValue("theta", j + "-" + i);
        if (std::isnan(v.v)) return MixVal{0.0, nullptr};
        noteMixingInPlay("theta", j + "-" + i, memoKey);
        return v;
    }();
    memo.emplace(memoKey, memoVal);
    return memoVal;
}

// psi_ijk : (a,b) are the like-sign pair (order-independent), c the opposite ion.
MixVal readPsi(const std::string& like1, const std::string& like2,
               const std::string& opp)
{
    if (activeMixingOverride)                  // a fit's trial value: never memoised
    {
        double trial = 0.0;
        if (activeMixingOverride->findPsi(like1, like2, opp, trial)) return MixVal{trial, nullptr};
    }
    static std::map<std::string, MixVal> memo;
    const std::string memoKey = like1 + "|" + like2 + "|" + opp;
    { auto it = memo.find(memoKey); if (it != memo.end()) return it->second; }
    const MixVal memoVal = [&]() -> MixVal
    {
        const fs::path cl = caseElectrolytePath("mixing.dat");
        if (!cl.empty())
        {
            const DictPtr& d = parsedOnceHMW(cl);
            for (const auto& e : d->lookupDictList("mixing"))
            {
                if (e->lookupWord("kind") != "psi") continue;
                const std::string a = e->lookupWord("a"), b = e->lookupWord("b"),
                                  c = e->lookupWord("c");
                if (c != opp) continue;
                if ((a == like1 && b == like2) || (a == like2 && b == like1))
                    return MixVal{e->lookupScalar("psi"), nullptr};
            }
        }
        const std::string n1 = like1 + "-" + like2 + "-" + opp;
        const std::string n2 = like2 + "-" + like1 + "-" + opp;
        MixVal v = mixingFileValue("psi", n1);
        if (!std::isnan(v.v)) { noteMixingInPlay("psi", n1, memoKey); return v; }
        v = mixingFileValue("psi", n2);
        if (std::isnan(v.v)) return MixVal{0.0, nullptr};
        noteMixingInPlay("psi", n2, memoKey);
        return v;
    }();
    memo.emplace(memoKey, memoVal);
    return memoVal;
}

// ---- NEUTRAL interactions (slice S4) ----------------------------------------
// lambda_n,ion : a neutral solute n (by species KEY, e.g. CO2aq) with one ION.
//   Enters the neutral's ln gamma (2 sum_ion m_ion lambda) and the ion's own
//   ln gamma (2 m_n lambda) -- the CO2-brine salting-out.  Absent -> 0.
MixVal readLambda(const std::string& n, const std::string& ion)
{
    static std::map<std::string, MixVal> memo;
    const std::string memoKey = n + "|" + ion;
    { auto it = memo.find(memoKey); if (it != memo.end()) return it->second; }
    const MixVal memoVal = [&]() -> MixVal
    {
        const fs::path cl = caseElectrolytePath("mixing.dat");
        if (!cl.empty())
        {
            const DictPtr& d = parsedOnceHMW(cl);
            for (const auto& e : d->lookupDictList("mixing"))
            {
                if (e->lookupWord("kind") != "lambda") continue;
                if (e->lookupWord("n") == n && e->lookupWord("ion") == ion)
                    return MixVal{e->lookupScalar("lambda"), nullptr};
            }
        }
        const MixVal v = mixingFileValue("lambda", n + "-" + ion);
        if (std::isnan(v.v)) return MixVal{0.0, nullptr};
        noteMixingInPlay("lambda", n + "-" + ion, memoKey);
        return v;
    }();
    memo.emplace(memoKey, memoVal);
    return memoVal;
}

// zeta_n,c,a : the neutral-cation-anion triplet (n by key, c a cation, a an
//   anion).  Enters the neutral's ln gamma (sum_c sum_a m_c m_a zeta) and the
//   symmetric ion legs.  Absent -> 0.
MixVal readZeta(const std::string& n, const std::string& cation,
                const std::string& anion)
{
    static std::map<std::string, MixVal> memo;
    const std::string memoKey = n + "|" + cation + "|" + anion;
    { auto it = memo.find(memoKey); if (it != memo.end()) return it->second; }
    const MixVal memoVal = [&]() -> MixVal
    {
        const fs::path cl = caseElectrolytePath("mixing.dat");
        if (!cl.empty())
        {
            const DictPtr& d = parsedOnceHMW(cl);
            for (const auto& e : d->lookupDictList("mixing"))
            {
                if (e->lookupWord("kind") != "zeta") continue;
                if (e->lookupWord("n") == n && e->lookupWord("c") == cation
                    && e->lookupWord("a") == anion)
                    return MixVal{e->lookupScalar("zeta"), nullptr};
            }
        }
        const MixVal v = mixingFileValue("zeta", n + "-" + cation + "-" + anion);
        if (std::isnan(v.v)) return MixVal{0.0, nullptr};
        noteMixingInPlay("zeta", n + "-" + cation + "-" + anion, memoKey);
        return v;
    }();
    memo.emplace(memoKey, memoVal);
    return memoVal;
}

} // namespace

// ---- the set leg of the mixing readers (low-T L1a) ---------------------------
// A set's term (value + series, the deviation form) replaces the tree's.  A
// CLOSED set reads nothing else: an absent term is 0.  An OPEN set falls back
// to the tree readers, and the first tree term it uses is printed.
static MixVal setTermVal(const PitzerSet::Term* t)
{
    MixVal mv;
    mv.v = t->value;
    mv.series = t->ts.empty() ? nullptr : &t->ts;
    return mv;
}
static void noteOpenFallback(const PitzerSet& s, const std::string& what)
{
    if (announceOnce("pitzer-set-open:" + s.name + ":" + what))
        std::cerr << "[set-open] Pitzer set " << s.name << " holds no " << what
                  << "; the tree's record is used (the set is `closed no`)\n";
}
static MixVal setTheta(const PitzerSet& s, const std::string& i, const std::string& j)
{
    if (activeMixingOverride) return readTheta(i, j);
    if (const auto* t = s.term("theta", i + "-" + j)) return setTermVal(t);
    if (const auto* t = s.term("theta", j + "-" + i)) return setTermVal(t);
    if (s.closed) return MixVal{0.0, nullptr};
    const MixVal v = readTheta(i, j);
    if (v.v != 0.0) noteOpenFallback(s, "theta " + i + "-" + j);
    return v;
}
static MixVal setPsi(const PitzerSet& s, const std::string& l1, const std::string& l2,
                     const std::string& opp)
{
    if (activeMixingOverride) return readPsi(l1, l2, opp);
    if (const auto* t = s.term("psi", l1 + "-" + l2 + "-" + opp)) return setTermVal(t);
    if (const auto* t = s.term("psi", l2 + "-" + l1 + "-" + opp)) return setTermVal(t);
    if (s.closed) return MixVal{0.0, nullptr};
    const MixVal v = readPsi(l1, l2, opp);
    if (v.v != 0.0) noteOpenFallback(s, "psi " + l1 + "-" + l2 + "-" + opp);
    return v;
}
static MixVal setLambda(const PitzerSet& s, const std::string& n, const std::string& ion)
{
    if (const auto* t = s.term("lambda", n + "-" + ion)) return setTermVal(t);
    if (s.closed) return MixVal{0.0, nullptr};
    const MixVal v = readLambda(n, ion);
    if (v.v != 0.0) noteOpenFallback(s, "lambda " + n + "-" + ion);
    return v;
}
static MixVal setZeta(const PitzerSet& s, const std::string& n, const std::string& c,
                      const std::string& a)
{
    if (const auto* t = s.term("zeta", n + "-" + c + "-" + a)) return setTermVal(t);
    if (s.closed) return MixVal{0.0, nullptr};
    const MixVal v = readZeta(n, c, a);
    if (v.v != 0.0) noteOpenFallback(s, "zeta " + n + "-" + c + "-" + a);
    return v;
}

const std::string& PitzerHMW::modelName() const
{
    static const std::string n = "pitzerHMW";
    return n;
}

const std::string& PitzerHMW::pHScale() const
{
    static const std::string s =
        "free H+ activity, single-ion convention of the HMW parameterisation";
    return s;
}

ActivityDomain PitzerHMW::validityDomain() const
{
    ActivityDomain d;                 // I_max = 0: no stated bound (see header)
    d.subject = "Pitzer HMW";
    d.source  = "none stated: the HMW pair records carry no molality or "
                "ionic-strength range";
    return d;
}

// ----------------------------------------------------------------------------
ActivityResult PitzerHMW::evaluate(const IonState& st, double T) const
{
    //  The Pitzer A_phi(T) (= 0.3915 at 25 C); under a set, the set's own
    //  (low-T L1a), which every A site below reads through this one value.
    const PitzerSet* set = set_.get();
    const double A = set ? set->aPhi(T) : PitzerForm::aPhi(T);
    const double I = st.I;

    ActivityResult r;
    r.A = A;

    // The charge-only fallback (used for any species absent from the named map,
    // and as the gamma(z) accessor the report path still calls).  Davies it is
    // NOT -- but for a neutral (z == 0) gamma = 1, and for the limiting law the
    // named path is what the solver uses; this fallback is a last resort that
    // applies F (the DH + B' part) with no specific B/C, i.e. the activity of an
    // ion of charge z carrying no tabulated pair.  Kept simple and honest.
    // (In practice the solver always names its species, so this is rarely hit.)
    const std::size_t nsp = st.molality.size();

    // Partition the named species into cations / anions / neutrals.  Charged
    // ions feed the binary + ternary sums.  Neutrals (z == 0) feed ONLY the
    // S4 lambda/zeta neutral terms (and are otherwise excluded from I / a_w /
    // the ionic sums) -- a neutral with NO lambda/zeta still gets gamma = 1.
    std::vector<std::size_t> cats, ans, neus;
    for (std::size_t i = 0; i < nsp; ++i)
    {
        const double z = st.charge[i];
        if (z > 0.0)      cats.push_back(i);
        else if (z < 0.0) ans.push_back(i);
        else              neus.push_back(i);
    }

    // Z = sum_i |z_i| m_i  over the aqueous ions.
    double Z = 0.0;
    for (std::size_t i = 0; i < nsp; ++i)
        Z += std::fabs(st.charge[i]) * st.molality[i];

    // THE PARAMETER TABLE OF THIS ION SET (C661 slice C1).  Every virial the
    // sums below read -- the (cation, anion) pair at T, theta, psi, lambda,
    // zeta -- is a function of the species NAMES and of T only, so it is kept
    // in dense arrays indexed by the species' positions and REUSED across
    // calls while the name list and T are the same.  Before, each call built
    // five string-keyed maps (a key concatenated and compared per term): on a
    // 14-ion seawater that was most of a speciation's time, and a membrane
    // module asks for one speciation per wall state.  The values are the ones
    // the same readers return, so no number moves.  A fit's trial mixing
    // value (activeMixingOverride) is never kept: such a call fills a table of
    // its own, as before.
    struct ParamTable
    {
        std::vector<std::string> names;
        const PitzerSet* set = nullptr;     // the set the table was filled under
        double T = -1.0;
        std::size_t n = 0;
        std::vector<Pair>   pair;    std::vector<char> pairSet;     // n*n   [c*n + a]
        std::vector<double> theta;   std::vector<char> thetaSet;    // n*n   [lo*n + hi]
        std::vector<double> psi;     std::vector<char> psiSet;      // n^3   [(lo*n + hi)*n + opp]
        std::vector<double> lambda;  std::vector<char> lambdaSet;   // n*n   [neutral*n + ion]
        std::vector<double> zeta;    std::vector<char> zetaSet;     // n^3   [(neutral*n + c)*n + a]
        // d/dT of the mixing values, parallel to the arrays above (C696 S2a-4a).
        // Allocated on the FIRST nonzero slope only (a record with a temperatureSeries
        // is rare), so the common reset pays four clears and nothing else; an empty
        // array means every slope is 0.  Read by S2a-4b (L^E of the multi-ion model).
        std::vector<double> dtheta, dpsi, dlambda, dzeta;
        // LAZY: the slope arrays are filled only when a caller sets this (the future
        // L^E path); the value path of every evaluate() pays nothing for them.
        bool needSlopes = false;
        // The mixing records IN PLAY for this name list, in the order the
        // announcement walk below visits them, each with the species that
        // must carry molality for it to be "in use" (npos = no third/fourth).
        // A function of the names and of the in-play map only, so it is built
        // once per name list and map generation; per call the walk is then a
        // few molality tests instead of thousands of concatenated keys looked
        // up in a string map (swro01: about three quarters of the run).
        struct Note { const MixingMeta* meta; std::size_t i, j, k; };
        std::vector<Note> notes;
        std::size_t notesGen = 0;
        bool notesBuilt = false;
        // out of line: keeps the value path's lambdas small enough to inline
        [[gnu::noinline]] static void putSlope(std::vector<double>& v, std::size_t size, std::size_t k, const MixVal& mv, double T)
        {
            const double d = mv.dAt(T);
            if (d == 0.0) return;
            if (v.empty()) v.assign(size, 0.0);
            v[k] = d;
        }
        void reset(const std::vector<std::string>& nm, double T_, const PitzerSet* s)
        {
            if (needSlopes) { dtheta.clear(); dpsi.clear(); dlambda.clear(); dzeta.clear(); }
            names = nm;  T = T_;  n = nm.size();  set = s;
            notes.clear();  notesBuilt = false;
            pair.assign(n * n, Pair());        pairSet.assign(n * n, 0);
            theta.assign(n * n, 0.0);          thetaSet.assign(n * n, 0);
            psi.assign(n * n * n, 0.0);        psiSet.assign(n * n * n, 0);
            lambda.assign(n * n, 0.0);         lambdaSet.assign(n * n, 0);
            zeta.assign(n * n * n, 0.0);       zetaSet.assign(n * n * n, 0);
        }
    };
    static thread_local ParamTable keptTable;
    ParamTable ownTable;
    //  A call with NO species (the solver asks for A alone, once per
    //  speciation) reads no virial, so it must not throw the kept table away
    //  (C695: it did, and every speciation re-read its whole ion set).
    const bool keep = !activeMixingOverride && nsp > 0;
    ParamTable& tab = keep ? keptTable : ownTable;
    if (!keep || tab.T != T || tab.set != set || tab.names != st.name)
    {
        //  R-P1, once per new ion list: a closed set refuses a foreign ion.
        if (set && (!keep || tab.set != set || tab.names != st.name))
            set->checkIonsInPlay(st.name, st.charge);
        tab.reset(st.name, T, set);
    }
    const std::size_t nT = tab.n;

    // One Pair per (cation, anion), virials at THIS T (deviation form; exact 0
    // at 25 C); read once per ion set and T.
    auto pairOf = [&](std::size_t c, std::size_t a) -> const Pair&
    {
        const std::size_t k = c * nT + a;
        if (!tab.pairSet[k])
        {
            Pair p = readPair(st.name[c], st.name[a], set);
            p.applyT(T);
            tab.pair[k] = std::move(p);
            tab.pairSet[k] = 1;
        }
        return tab.pair[k];
    };

    // The ternary mixing parameters (slice S3): theta_ij (like-sign pair),
    // psi_ijk (two like-sign ions and one of the opposite sign).  For a SINGLE
    // salt there is at most one cation and one anion, so EVERY theta/psi sum
    // below is empty -- the model collapses to the S2 binaries-only path
    // EXACTLY (the single-salt oracle stays at 1.57e-14).
    auto thetaOf = [&](std::size_t i, std::size_t j) -> double
    {
        const std::size_t k = (i < j ? i * nT + j : j * nT + i);
        if (!tab.thetaSet[k])
        {
            const MixVal mv = set ? setTheta(*set, st.name[i], st.name[j]) : readTheta(st.name[i], st.name[j]);
            tab.theta[k] = mv.at(T);
            if (tab.needSlopes) ParamTable::putSlope(tab.dtheta, nT * nT, k, mv, T);
            tab.thetaSet[k] = 1;
        }
        return tab.theta[k];
    };
    auto psiOf = [&](std::size_t l1, std::size_t l2, std::size_t opp) -> double
    {
        const std::size_t k = (l1 < l2 ? l1 * nT + l2 : l2 * nT + l1) * nT + opp;
        if (!tab.psiSet[k])
        {
            const MixVal mv = set ? setPsi(*set, st.name[l1], st.name[l2], st.name[opp]) : readPsi(st.name[l1], st.name[l2], st.name[opp]);
            tab.psi[k] = mv.at(T);
            if (tab.needSlopes) ParamTable::putSlope(tab.dpsi, nT * nT * nT, k, mv, T);
            tab.psiSet[k] = 1;
        }
        return tab.psi[k];
    };

    // Neutral interactions (S4): lambda_n,ion and zeta_n,c,a.  With NO neutral
    // present (the S2/S3 path) these are never queried, so the single-salt
    // oracle is untouched (1.57e-14).
    auto lambdaOf = [&](std::size_t nu, std::size_t ion) -> double
    {
        const std::size_t k = nu * nT + ion;
        if (!tab.lambdaSet[k])
        {
            const MixVal mv = set ? setLambda(*set, st.name[nu], st.name[ion]) : readLambda(st.name[nu], st.name[ion]);
            tab.lambda[k] = mv.at(T);
            if (tab.needSlopes) ParamTable::putSlope(tab.dlambda, nT * nT, k, mv, T);
            tab.lambdaSet[k] = 1;
        }
        return tab.lambda[k];
    };
    auto zetaOf = [&](std::size_t nu, std::size_t c, std::size_t a) -> double
    {
        const std::size_t k = (nu * nT + c) * nT + a;
        if (!tab.zetaSet[k])
        {
            const MixVal mv = set ? setZeta(*set, st.name[nu], st.name[c], st.name[a]) : readZeta(st.name[nu], st.name[c], st.name[a]);
            tab.zeta[k] = mv.at(T);
            if (tab.needSlopes) ParamTable::putSlope(tab.dzeta, nT * nT * nT, k, mv, T);
            tab.zetaSet[k] = 1;
        }
        return tab.zeta[k];
    };

    // E_theta(I) higher-order electrostatic mixing (Pitzer 1975) for like-sign
    // pairs of DIFFERENT charge.  Kept per like-sign index pair this pass (I is
    // fixed within a pass, not across passes).  Returns {Phi_extra = E_theta,
    // Phi' = E_theta'}; for same-charge pairs (and single salts) both are 0 --
    // the oracle is untouched.  Phi_ij = theta_ij + E_theta_ij; Phi'_ij = E_theta'_ij.
    std::vector<std::pair<double, double>> ethetaVal(nT * nT);
    std::vector<char> ethetaSet(nT * nT, 0);
    auto ethetaOf = [&](std::size_t i, std::size_t j)
        -> const std::pair<double, double>&
    {
        const std::size_t k = (i < j ? i * nT + j : j * nT + i);
        if (!ethetaSet[k])
        {
            ethetaVal[k] = PitzerForm::Etheta(st.charge[i], st.charge[j], I, A);
            ethetaSet[k] = 1;
        }
        return ethetaVal[k];
    };

    // F = -A_phi[...] + sum_c sum_a m_c m_a B'_ca
    //     + sum_{c<c'} m_c m_c' Phi'_cc' + sum_{a<a'} m_a m_a' Phi'_aa'
    // The Phi' (= E_theta') like-sign terms were ZERO under constant-theta; they
    // now carry the I-derivative of the higher-order electrostatic mixing.
    double F = PitzerForm::fGamma(I, A);
    for (std::size_t ci : cats)
        for (std::size_t ai : ans)
        {
            const Pair& p = pairOf(ci, ai);
            F += st.molality[ci] * st.molality[ai]
               * PitzerForm::Bprime(I, p.beta1, p.beta2, p.alpha1, p.alpha2);
        }
    for (std::size_t p = 0; p < cats.size(); ++p)
        for (std::size_t q = p + 1; q < cats.size(); ++q)
            F += st.molality[cats[p]] * st.molality[cats[q]]
               * ethetaOf(cats[p], cats[q]).second;
    for (std::size_t p = 0; p < ans.size(); ++p)
        for (std::size_t q = p + 1; q < ans.size(); ++q)
            F += st.molality[ans[p]] * st.molality[ans[q]]
               * ethetaOf(ans[p], ans[q]).second;

    // The trailing |z_M| sum_c sum_a m_c m_a C_ca term is common to every ion
    // (only |z| differs); compute the double sum of m_c m_a C_ca once.
    double sumMMC = 0.0;
    for (std::size_t ci : cats)
        for (std::size_t ai : ans)
        {
            const Pair& p = pairOf(ci, ai);
            sumMMC += st.molality[ci] * st.molality[ai]
                    * PitzerForm::Cgamma(p.Cphi, st.charge[ci], st.charge[ai]);
        }

    // Per-ion ln gamma, stored by NAME.
    std::map<std::string, double> lnG;

    // cations: ln gamma_M = z_M^2 F + sum_a m_a (2 B_Ma + Z C_Ma) + |z_M| sumMMC
    //   + sum_c m_c (2 Phi_Mc + sum_a m_a psi_Mca)        (cation-cation mixing)
    //   + sum_{a<a'} m_a m_a' psi_Maa'                    (anion-anion triplets)
    // with Phi_Mc = theta_Mc + E_theta_Mc(I) (the higher-order electrostatic
    // mixing term, non-zero only for unlike-charge same-sign pairs).  For a single
    // salt cats has one entry, so the c-loop skips M itself, the a<a' loop is
    // empty, and E_theta vanishes -> identical to the S2 path (the oracle).
    for (std::size_t ci : cats)
    {
        const double zc = st.charge[ci];
        double s = zc * zc * F;
        for (std::size_t ai : ans)
        {
            const Pair& p = pairOf(ci, ai);
            const double B = PitzerForm::Bgamma(I, p.beta0, p.beta1, p.beta2,
                                                p.alpha1, p.alpha2);
            const double C = PitzerForm::Cgamma(p.Cphi, zc, st.charge[ai]);
            s += st.molality[ai] * (2.0 * B + Z * C);
        }
        s += std::fabs(zc) * sumMMC;
        // cation-cation mixing: 2 Phi_Mc + the psi triplets over the anions, with
        // Phi_Mc = theta_Mc + E_theta_Mc(I) (the higher-order electrostatic term,
        // non-zero only for unlike-charge same-sign pairs).
        for (std::size_t cj : cats)
        {
            if (cj == ci) continue;
            const double Phi = thetaOf(ci, cj)
                             + ethetaOf(ci, cj).first;
            double t = 2.0 * Phi;
            for (std::size_t ai : ans)
                t += st.molality[ai] * psiOf(ci, cj, ai);
            s += st.molality[cj] * t;
        }
        // anion-anion triplets seen by this cation: sum_{a<a'} m_a m_a' psi_Maa'
        for (std::size_t p = 0; p < ans.size(); ++p)
            for (std::size_t q = p + 1; q < ans.size(); ++q)
                s += st.molality[ans[p]] * st.molality[ans[q]]
                   * psiOf(ans[p], ans[q], ci);
        // NEUTRAL legs (S4): + 2 sum_n m_n lambda_n,c + sum_n sum_a m_n m_a zeta_n,c,a
        for (std::size_t ni : neus)
        {
            s += 2.0 * st.molality[ni] * lambdaOf(ni, ci);
            for (std::size_t ai : ans)
                s += st.molality[ni] * st.molality[ai]
                   * zetaOf(ni, ci, ai);
        }
        lnG[st.name[ci]] = s;
    }

    // anions: ln gamma_X = z_X^2 F + sum_c m_c (2 B_cX + Z C_cX) + |z_X| sumMMC
    //   + sum_a m_a (2 Phi_Xa + sum_c m_c psi_Xac)        (anion-anion mixing)
    //   + sum_{c<c'} m_c m_c' psi_Xcc'                    (cation-cation triplets)
    for (std::size_t ai : ans)
    {
        const double za = st.charge[ai];
        double s = za * za * F;
        for (std::size_t ci : cats)
        {
            const Pair& p = pairOf(ci, ai);
            const double B = PitzerForm::Bgamma(I, p.beta0, p.beta1, p.beta2,
                                                p.alpha1, p.alpha2);
            const double C = PitzerForm::Cgamma(p.Cphi, st.charge[ci], za);
            s += st.molality[ci] * (2.0 * B + Z * C);
        }
        s += std::fabs(za) * sumMMC;
        // anion-anion mixing: 2 Phi_Xa + the psi triplets over the cations, with
        // Phi_Xa = theta_Xa + E_theta_Xa(I) (the higher-order electrostatic term,
        // non-zero only for unlike-charge same-sign pairs).
        for (std::size_t aj : ans)
        {
            if (aj == ai) continue;
            const double Phi = thetaOf(ai, aj)
                             + ethetaOf(ai, aj).first;
            double t = 2.0 * Phi;
            for (std::size_t ci : cats)
                t += st.molality[ci] * psiOf(ai, aj, ci);
            s += st.molality[aj] * t;
        }
        // cation-cation triplets seen by this anion: sum_{c<c'} m_c m_c' psi_Xcc'
        for (std::size_t p = 0; p < cats.size(); ++p)
            for (std::size_t q = p + 1; q < cats.size(); ++q)
                s += st.molality[cats[p]] * st.molality[cats[q]]
                   * psiOf(cats[p], cats[q], ai);
        // NEUTRAL legs (S4): + 2 sum_n m_n lambda_n,a + sum_n sum_c m_n m_c zeta_n,c,a
        for (std::size_t ni : neus)
        {
            s += 2.0 * st.molality[ni] * lambdaOf(ni, ai);
            for (std::size_t ci : cats)
                s += st.molality[ni] * st.molality[ci]
                   * zetaOf(ni, ci, ai);
        }
        lnG[st.name[ai]] = s;
    }

    // NEUTRALS (z == 0), S4: ln gamma_n = 2 sum_ion m_ion lambda_n,ion
    //   + sum_c sum_a m_c m_a zeta_n,c,a.  A neutral with no tabulated lambda/zeta
    //   leaves s = 0 -> gamma = 1 (the S2/S3 behaviour, byte-identical).  There is
    //   NO long-range DH term for a neutral (z^2 F = 0), as before.
    for (std::size_t ni : neus)
    {
        double s = 0.0;
        for (std::size_t ci : cats)
            s += 2.0 * st.molality[ci] * lambdaOf(ni, ci);
        for (std::size_t ai : ans)
            s += 2.0 * st.molality[ai] * lambdaOf(ni, ai);
        for (std::size_t ci : cats)
            for (std::size_t ai : ans)
                s += st.molality[ci] * st.molality[ai]
                   * zetaOf(ni, ci, ai);
        if (s != 0.0) lnG[st.name[ni]] = s;   // keep gamma=1 fallback when empty
    }

    // ---- the OSMOTIC coefficient phi (the SOLVENT's non-ideality) --------------
    // Pitzer 1991 "Activity Coefficients in Electrolyte Solutions" 2nd ed. ch.3;
    // Harvie, Moller & Weare 1984 for the HMW assembly.  The SAME virials as the
    // gammas, in the OSMOTIC combining form, so a_w is Pitzer-consistent (NOT the
    // phi = 1 dilute approximation):
    //
    //   (phi - 1) sum_i m_i = 2 [  -A_phi I^{3/2}/(1 + b sqrt I)         (= I fPhi)
    //       + sum_c sum_a m_c m_a (B^phi_ca + Z C_ca)
    //       + sum_{c<c'} m_c m_c' (Phi^phi_cc' + sum_a m_a psi_cc'a)
    //       + sum_{a<a'} m_a m_a' (Phi^phi_aa' + sum_c m_c psi_aa'c)
    //       + sum_n sum_ion m_n m_ion lambda_n,ion
    //       + sum_n sum_c sum_a m_n m_c m_a zeta_n,c,a ]
    //
    // with Phi^phi_ij = theta_ij + E_theta_ij(I) + I E_theta'_ij(I)  (the osmotic
    // mixing form -- it CARRIES the I E_theta' term that the gamma form Phi_ij =
    // theta + E_theta does not), B^phi_ca = beta0 + beta1 e^{-a1 sqrt I} +
    // beta2 e^{-a2 sqrt I}, C_ca = C^phi/(2 sqrt|z_c z_a|), Z = sum_i |z_i| m_i.
    // The water activity is then a_w = exp(-(M_w/1000) phi sum_i m_i).  As I -> 0
    // every specific term dies faster than f^phi, so phi -> 1 (the dilute limit);
    // for ONE salt the double sums collapse to the closed single-salt phi.
    {
        double sumM = 0.0;
        for (std::size_t i = 0; i < nsp; ++i) sumM += st.molality[i];

        double osm = I * PitzerForm::fPhi(I, A);   // -A_phi I^{3/2}/(1 + b sqrt I)

        // binary cation-anion: B^phi_ca + Z C_ca
        for (std::size_t ci : cats)
            for (std::size_t ai : ans)
            {
                const Pair& p = pairOf(ci, ai);
                const double Bp = PitzerForm::Bphi(I, p.beta0, p.beta1, p.beta2,
                                                   p.alpha1, p.alpha2);
                const double C  = PitzerForm::Cgamma(p.Cphi, st.charge[ci],
                                                     st.charge[ai]);
                osm += st.molality[ci] * st.molality[ai] * (Bp + Z * C);
            }
        // cation-cation mixing (strict c<c'): Phi^phi_cc' + sum_a m_a psi_cc'a
        for (std::size_t p = 0; p < cats.size(); ++p)
            for (std::size_t q = p + 1; q < cats.size(); ++q)
            {
                const auto& et = ethetaOf(cats[p], cats[q]);   // {E_theta, E_theta'}
                const double phiPhi = thetaOf(cats[p], cats[q])
                                    + et.first + I * et.second;
                double t = phiPhi;
                for (std::size_t ai : ans)
                    t += st.molality[ai]
                       * psiOf(cats[p], cats[q], ai);
                osm += st.molality[cats[p]] * st.molality[cats[q]] * t;
            }
        // anion-anion mixing (strict a<a'): Phi^phi_aa' + sum_c m_c psi_aa'c
        for (std::size_t p = 0; p < ans.size(); ++p)
            for (std::size_t q = p + 1; q < ans.size(); ++q)
            {
                const auto& et = ethetaOf(ans[p], ans[q]);
                const double phiPhi = thetaOf(ans[p], ans[q])
                                    + et.first + I * et.second;
                double t = phiPhi;
                for (std::size_t ci : cats)
                    t += st.molality[ci]
                       * psiOf(ans[p], ans[q], ci);
                osm += st.molality[ans[p]] * st.molality[ans[q]] * t;
            }
        // neutral legs: lambda_n,ion (n with every ion) + zeta_n,c,a triplets
        for (std::size_t ni : neus)
        {
            for (std::size_t ci : cats)
                osm += st.molality[ni] * st.molality[ci]
                     * lambdaOf(ni, ci);
            for (std::size_t ai : ans)
                osm += st.molality[ni] * st.molality[ai]
                     * lambdaOf(ni, ai);
            for (std::size_t ci : cats)
                for (std::size_t ai : ans)
                    osm += st.molality[ni] * st.molality[ci] * st.molality[ai]
                         * zetaOf(ni, ci, ai);
        }

        const double phi = (sumM > 0.0) ? 1.0 + 2.0 * osm / sumM : 1.0;
        r.osmotic = [phi]() { return phi; };
    }

    // The per-identity accessor (the solver prefers this).  A neutral (z == 0)
    // not in the map (no tabulated lambda/zeta) -> gamma = 1; a neutral WITH a
    // lambda/zeta term is in lnG and gets its salting-out gamma below.
    r.gammaNamed = [lnG = std::move(lnG)](const std::string& name, double /*z*/) -> double
    {
        // A neutral with a lambda/zeta term IS in lnG (its salting-out gamma);
        // every neutral WITHOUT one is absent -> gamma = 1, exactly as before.
        // An unnamed / non-interacting ion is likewise absent -> gamma = 1.
        auto it = lnG.find(name);
        if (it == lnG.end()) return 1.0;
        return std::exp(it->second);
    };

    // The charge-only fallback: F applied to z (DH + B' long-range), no B/C.
    // Only reached for a species the solver could not name (rare); gives the
    // pure long-range part, never a wrong specific term.
    r.gamma = [F](double z) -> double
    {
        if (z == 0.0) return 1.0;
        return std::exp(z * z * F);
    };

    // What the mixing records in play DECLARE (C570 S1): validity span and
    // review status, announced once.  "In play" = both like-sign ions carry
    // molality (and the opposite ion, for psi).  Empty map for every record
    // that predates the two optional blocks; silent under a fit's scope.
    if (!mixingMetaInPlay().empty() && !activeMixingOverride)
    {
        const auto& inPlay = mixingMetaInPlay();
        constexpr std::size_t none = static_cast<std::size_t>(-1);
        //  The list of (record, species that must be present), in the walk's
        //  order, for this name list; rebuilt when the names or the in-play
        //  map change.  Only the kept table caches it (keep is true whenever
        //  activeMixingOverride is null and a species is named, so always here
        //  with nsp > 0); the announcement order and conditions are the
        //  per-call walk's exactly.
        std::vector<ParamTable::Note> local;
        std::vector<ParamTable::Note>* notes = &local;
        const bool cache = keep;
        if (cache && tab.notesBuilt && tab.notesGen == mixingInPlayGeneration())
            notes = &tab.notes;
        else
        {
            if (cache) { tab.notes.clear(); notes = &tab.notes; }
            auto find = [&](const std::string& k1, const std::string& k2)
                -> const MixingMeta*
            {
                auto it = inPlay.find(k1);
                if (it == inPlay.end()) it = inPlay.find(k2);
                return it != inPlay.end() ? it->second : nullptr;
            };
            auto walk = [&](const std::vector<std::size_t>& like,
                            const std::vector<std::size_t>& opp)
            {
                for (std::size_t p = 0; p < like.size(); ++p)
                    for (std::size_t q = p + 1; q < like.size(); ++q)
                    {
                        const std::size_t i = like[p], j = like[q];
                        const std::string& ni = st.name[i];
                        const std::string& nj = st.name[j];
                        if (const MixingMeta* m = find("theta:" + ni + "|" + nj,
                                                       "theta:" + nj + "|" + ni))
                            notes->push_back({m, i, j, none});
                        for (std::size_t o : opp)
                        {
                            const std::string& no = st.name[o];
                            if (const MixingMeta* m = find("psi:" + ni + "|" + nj + "|" + no,
                                                           "psi:" + nj + "|" + ni + "|" + no))
                                notes->push_back({m, i, j, o});
                        }
                    }
            };
            walk(cats, ans);
            walk(ans, cats);
            //  Neutral legs (C696 S2a-2E): each neutral present with each ion, and
            //  with each cation-anion pair present.
            for (std::size_t ni : neus)
            {
                const std::string& nn = st.name[ni];
                for (const std::vector<std::size_t>* g : {&cats, &ans})
                    for (std::size_t io : *g)
                    {
                        const std::string k = "lambda:" + nn + "|" + st.name[io];
                        if (const MixingMeta* m = find(k, k))
                            notes->push_back({m, ni, io, none});
                    }
                for (std::size_t ci : cats)
                    for (std::size_t ai : ans)
                    {
                        const std::string k = "zeta:" + nn + "|" + st.name[ci] + "|"
                                            + st.name[ai];
                        if (const MixingMeta* m = find(k, k))
                            notes->push_back({m, ni, ci, ai});
                    }
            }
            if (cache)
            {
                tab.notesGen   = mixingInPlayGeneration();
                tab.notesBuilt = true;
            }
        }
        //  "In use" = every named species carries molality (the walk's own
        //  conditions: both like-sign ions, and the opposite ion for psi; the
        //  neutral and its ion or pair).
        for (const ParamTable::Note& e : *notes)
        {
            if (!(st.molality[e.i] > 0.0 && st.molality[e.j] > 0.0)) continue;
            if (e.k != none && !(st.molality[e.k] > 0.0)) continue;
            announceMixingUse(*e.meta, T, I);
        }
    }

    return r;
}

// ---- PitzerHMW::ScopedMixingOverride (C570 S1) ------------------------------
PitzerHMW::ScopedMixingOverride::ScopedMixingOverride()
{
    if (activeMixingOverride)
        throw std::runtime_error("PitzerHMW::ScopedMixingOverride: a scope is"
            " already alive on this thread -- one set of trial theta / psi"
            " values at a time");
    activeMixingOverride = this;
}

PitzerHMW::ScopedMixingOverride::~ScopedMixingOverride()
{
    activeMixingOverride = nullptr;
}

void PitzerHMW::ScopedMixingOverride::setTheta(const std::string& a,
                                               const std::string& b, double value)
{
    theta_[likeKey(a, b)] = value;
}

void PitzerHMW::ScopedMixingOverride::setPsi(const std::string& a,
                                             const std::string& b,
                                             const std::string& opposite,
                                             double value)
{
    psi_[likeKey(a, b) + "|" + opposite] = value;
}

bool PitzerHMW::ScopedMixingOverride::findTheta(const std::string& a,
                                                const std::string& b,
                                                double& value) const
{
    if (theta_.empty()) return false;
    auto it = theta_.find(likeKey(a, b));
    if (it == theta_.end()) return false;
    value = it->second;
    return true;
}

bool PitzerHMW::ScopedMixingOverride::findPsi(const std::string& a,
                                              const std::string& b,
                                              const std::string& opposite,
                                              double& value) const
{
    if (psi_.empty()) return false;
    auto it = psi_.find(likeKey(a, b) + "|" + opposite);
    if (it == psi_.end()) return false;
    value = it->second;
    return true;
}

bool PitzerHMW::ScopedMixingOverride::active()
{
    return activeMixingOverride != nullptr;
}

// ----------------------------------------------------------------------------
// Glass-box parameter dump: list the ACTIVE (non-zero) Pitzer parameters for the
// present ion set.  Printed ONCE per solve at verbosity >= 3.  Pure read of the
// SAME catalogue the gammas use (case-local overlay honoured), so what is printed
// is exactly what is in play -- nothing is recomputed or approximated.
AqueousActivity::PairComplexes PitzerHMW::pairComplexes(
    const std::string& cation, const std::string& anion) const
{
    PairComplexes pc;
    //  A declaration is read, no coefficient is used: not "in play", so the
    //  record's provenance is not announced for ions the system may lack.
    DictPtr d = set_ ? set_->pair(cation, anion) : DictPtr();
    if (!d && (!set_ || !set_->closed)) d = findPitzerPair(cation, anion, /*inPlay=*/false);
    if (!d) return pc;
    pc.hasRecord = true;
    pc.declared  = d->found("complexes");
    if (pc.declared) pc.complexes = d->lookupWordList("complexes");
    if (d->found("solidPhases"))
        pc.solidPhases = d->lookupWordList("solidPhases");
    return pc;
}

void PitzerHMW::announceParameters(const IonState& st, std::ostream& os) const
{
    std::vector<std::string> cats, ans, neus;
    for (std::size_t i = 0; i < st.charge.size(); ++i)
    {
        if      (st.charge[i] > 0.0) cats.push_back(st.name[i]);
        else if (st.charge[i] < 0.0) ans.push_back(st.name[i]);
        else                         neus.push_back(st.name[i]);
    }

    os << "  [pitzer] ACTIVE parameters for this ion set ("
       << cats.size() << " cations, " << ans.size() << " anions, "
       << neus.size() << " neutral(s)) -- the glass-box anchor:\n";

    // binaries: beta0/beta1/beta2/Cphi per (cation, anion) present
    os << "    binaries (cation-anion beta0/beta1/beta2/Cphi):\n";
    int nBin = 0;
    for (const auto& c : cats)
        for (const auto& a : ans)
        {
            Pair p = readPair(c, a);
            if (!p.found) continue;
            ++nBin;
            os << "      " << c << "-" << a
               << "  b0=" << p.beta0 << " b1=" << p.beta1;
            if (p.beta2 != 0.0) os << " b2=" << p.beta2;
            os << " Cphi=" << p.Cphi;
            //  The slope column (C696 S2a-4a): d/dT at THIS T [1/K], printed for a
            //  pair whose record gives the virials any temperature dependence.
            const Pair::Slopes q = p.slopes(st.T);
            if (q.dB0 != 0.0 || q.dB1 != 0.0 || q.dB2 != 0.0 || q.dCp != 0.0)
            {
                os << "  d/dT[1/K]@" << st.T << "K: db0=" << q.dB0 << " db1=" << q.dB1;
                if (q.dB2 != 0.0) os << " db2=" << q.dB2;
                os << " dCphi=" << q.dCp;
            }
            os << "\n";
        }
    if (nBin == 0) os << "      (none tabulated -- long-range DH term only)\n";

    //  A mixing term with a temperatureSeries prints its value AT T beside the
    //  25 C record value (the function in play, not only its constant).
    auto atT = [&](const MixVal& mv) -> std::string
    {
        if (!mv.series) return std::string();
        std::ostringstream o;
        o.precision(15);
        o << "   [temperatureSeries: " << mv.at(st.T) << " at T = " << st.T
          << " K, d/dT = " << mv.dAt(st.T) << " 1/K]";
        return o.str();
    };

    // ternaries: theta (like-sign mixing) + psi (triplets), non-zero only
    auto listTheta = [&](const std::vector<std::string>& g, const char* tag)
    {
        for (std::size_t i = 0; i < g.size(); ++i)
            for (std::size_t j = i + 1; j < g.size(); ++j)
            {
                const MixVal mv = set_ ? setTheta(*set_, g[i], g[j]) : readTheta(g[i], g[j]);
                const double th = mv.v;
                if (th != 0.0)
                    os << "      theta(" << tag << ") " << g[i] << "-" << g[j]
                       << " = " << th << atT(mv) << "\n";
            }
    };
    os << "    ternary theta (theta + E_theta(I) higher-order electrostatic "
          "mixing for unlike-charge same-sign pairs):\n";
    listTheta(cats, "cc"); listTheta(ans, "aa");
    os << "    ternary psi (like-sign pair + opposite ion):\n";
    int nPsi = 0;
    auto listPsi = [&](const std::vector<std::string>& g,
                       const std::vector<std::string>& opp, const char* tag)
    {
        for (std::size_t i = 0; i < g.size(); ++i)
            for (std::size_t j = i + 1; j < g.size(); ++j)
                for (const auto& o : opp)
                {
                    const MixVal mv = set_ ? setPsi(*set_, g[i], g[j], o) : readPsi(g[i], g[j], o);
                    const double ps = mv.v;
                    if (ps != 0.0)
                    {
                        os << "      psi(" << tag << ") " << g[i] << "-" << g[j]
                           << "-" << o << " = " << ps << atT(mv) << "\n";
                        ++nPsi;
                    }
                }
    };
    listPsi(cats, ans, "cc.a"); listPsi(ans, cats, "aa.c");
    if (nPsi == 0) os << "      (none non-zero for this set)\n";

    // neutral terms: lambda (neutral-ion) + zeta (neutral-cation-anion)
    if (!neus.empty())
    {
        os << "    neutral lambda / zeta (salting-out):\n";
        int nNeu = 0;
        for (const auto& n : neus)
        {
            for (const auto& c : cats)
            {
                const MixVal mv = set_ ? setLambda(*set_, n, c) : readLambda(n, c);
                const double l = mv.v;
                if (l != 0.0) { os << "      lambda " << n << "-" << c << " = " << l << atT(mv) << "\n"; ++nNeu; }
            }
            for (const auto& a : ans)
            {
                const MixVal mv = set_ ? setLambda(*set_, n, a) : readLambda(n, a);
                const double l = mv.v;
                if (l != 0.0) { os << "      lambda " << n << "-" << a << " = " << l << atT(mv) << "\n"; ++nNeu; }
            }
            for (const auto& c : cats)
                for (const auto& a : ans)
                {
                    const MixVal mv = set_ ? setZeta(*set_, n, c, a) : readZeta(n, c, a);
                    const double zt = mv.v;
                    if (zt != 0.0) { os << "      zeta " << n << "-" << c << "-" << a << " = " << zt << atT(mv) << "\n"; ++nNeu; }
                }
        }
        if (nNeu == 0) os << "      (none non-zero for the present neutral(s))\n";
    }
}

// ----------------------------------------------------------------------------
// Enumerate the (cation,anion) key-set of the Pitzer pairs for the loop-all
// oracle.  Case-local list -> RETURN (XOR: a 1-pair case verifies ONLY its pair,
// never the standards set); else a sorted *.dat directory listing of the
// standards per-pair records -- the DIRECTORY is the authoritative set (no index,
// no second store; arity-1 safe).  The by-name value read stays O(1) via
// findPitzerPair; this enumeration runs once inside verify() only.
static std::vector<std::pair<std::string, std::string>> enumeratePitzerPairs()
{
    std::vector<std::pair<std::string, std::string>> out;
    const fs::path cl = caseElectrolytePath("pairs.dat");
    if (!cl.empty())
    {
        auto d = Dictionary::fromFile(cl.string());
        for (const auto& p : d->lookupDictList("pairs"))
            out.emplace_back(p->lookupWord("cation"), p->lookupWord("anion"));
        return out;                       // overlay XOR: case wins WHOLE
    }
    // ONE resolver (F2 audit find, 2026-07-26): this enumeration pointed at
    // the STANDARDS directory unconditionally, so a SEALED case's verify()
    // silently read the installation catalogue -- the exact leak the sealing
    // contract forbids.  Surfaced by the standards-hidden proof of the F2
    // campaign; scanRecordDir carries the sealed/local/merge semantics every
    // other record consumer already obeys.
    {
        auto files = Choupo::records::scanRecordDir("parameters/Pitzer/pairs");
        std::sort(files.begin(), files.end());     // deterministic logs only
        for (const auto& f : files)
        {
            auto d = Dictionary::fromFile(f.string());
            if (d->found("pair"))
            {
                auto pr = d->subDict("pair");
                out.emplace_back(pr->lookupWord("cation"), pr->lookupWord("anion"));
            }
        }
    }
    return out;
}

// TIER-1 oracle: the multi-ion model reduced to a single salt MUST equal the
// closed single-salt kernel to floating point (catches summation/index bugs),
// and must reduce to the Debye-Huckel limiting law as I -> 0.
double PitzerHMW::verify(int verbosity, const std::set<std::string>* onlyIons,
                         const PitzerSet* set)
{
    double maxDev = 0.0;
    double maxDevPhi = 0.0;            // osmotic-coefficient oracle (phi)
    std::string worstPhiPair;
    //  Under a set the oracle is the set's: its pairs, its A_phi in both
    //  kernels (a non-owning handle; the caller keeps the set alive).
    PitzerHMW hmw(set ? std::shared_ptr<const PitzerSet>(std::shared_ptr<const PitzerSet>(), set)
                      : std::shared_ptr<const PitzerSet>());
    const double T = 298.15;

    // ---- single-salt reduction across the binaries in pairs.dat --------------
    // Enumerate the pairs straight from the catalogue (case-local overlay or
    // standard, same resolution the model uses).  With `onlyIons`, restrict to
    // the pairs the CASE can actually form -- the per-run gate; the FULL sweep
    // is the dedicated validation case's job.
    int nPairs = 0;
    std::string worstPair;
    for (const auto& ca : set ? set->pairs() : enumeratePitzerPairs())
    {
            const std::string& cation = ca.first;
            const std::string& anion  = ca.second;
            if (onlyIons && (!onlyIons->count(cation) || !onlyIons->count(anion)))
                continue;

            // Charges from ions.dat; skip a pair whose ions are not catalogued
            // (a few exotic complex ions in pairs.dat have no ions.dat row).
            int zc = 0, za = 0;
            try { zc = ionCharge(SpeciesId(cation)); za = ionCharge(SpeciesId(anion)); }
            catch (const std::exception&) { continue; }
            if (zc <= 0 || za >= 0) continue;

            // Configure the single-salt kernel exactly as loadSalt would.
            PitzerSingleSalt ss = loadSalt(cation, anion, set ? set->pair(cation, anion) : DictPtr());
            if (set) { ss.setAPhiSeries = &set->aPhiSeries(); ss.setAPhi25 = set->aPhi25(); }
            ++nPairs;

            // Single-salt solution at a few molalities; the HMW model on the
            // SAME (m_c, m_a) must give the same mean ln gamma_pm.
            for (double m : {0.1, 0.5, 1.0, 3.0})
            {
                const double mc = ss.nu_c * m, ma = ss.nu_a * m;
                IonState pass;
                pass.name   = {cation, anion};
                pass.charge = {double(zc), double(za)};
                pass.molality = {mc, ma};
                pass.I = 0.5 * (double(zc) * zc * mc + double(za) * za * ma);
                pass.T = T;

                ActivityResult ar = hmw.evaluate(pass, T);
                const double lnGc = std::log(ar.gammaNamed(cation, zc));
                const double lnGa = std::log(ar.gammaNamed(anion,  za));
                // mean ionic: (nu_c ln g_c + nu_a ln g_a)/nu
                const double nu = ss.nu_c + ss.nu_a;
                const double lnPM_hmw = (ss.nu_c * lnGc + ss.nu_a * lnGa) / nu;
                const double lnPM_ref = ss.lnGammaPM(m, T);

                const double dev = std::fabs(lnPM_hmw - lnPM_ref)
                                 / std::max(1.0e-12, std::fabs(lnPM_ref));
                if (dev > maxDev) { maxDev = dev; worstPair = cation + anion; }

                // OSMOTIC oracle: the HMW osmotic coefficient phi (the new sibling
                // sum) MUST equal the closed single-salt phi to floating point for
                // one salt -- the same gate the gammas pass, now for the solvent.
                // (2 I/sum_m = |z_c z_a| and the B/C groupings collapse exactly by
                // electroneutrality, so any mismatch is a summation/sign bug.)
                const double phiHmw = ar.osmotic ? ar.osmotic() : 1.0;
                const double phiRef = ss.osmoticCoefficient(m, T);
                const double devPhi = std::fabs(phiHmw - phiRef)
                                    / std::max(1.0e-12, std::fabs(phiRef));
                if (devPhi > maxDevPhi)
                { maxDevPhi = devPhi; worstPhiPair = cation + anion; }
            }
    }

    if (nPairs == 0)
    {
        // Subset gate with no formable pair (a case whose ions have no
        // catalogued Pitzer binary -- HMW contributes 0 for them): nothing to
        // oracle, legitimately.  The FULL sweep (onlyIons == nullptr) with an
        // empty catalogue is still a hard error.
        if (onlyIons) return 0.0;
        throw std::runtime_error("PitzerHMW::verify: no binary pairs found in the "
            "pitzer pairs catalogue -- the single-salt oracle has nothing to test");
    }

    // ---- Debye-Huckel limiting law (the dilute anchor) -----------------------
    // As I -> 0 the Pitzer F-bracket [sqrt I/(1+b sqrt I) + (2/b) ln(1+b sqrt I)]
    // -> 3 sqrt I, so ln gamma_M -> -A_phi z_M^2 (3 sqrt I) = -A_gamma z_M^2 sqrt I
    // with A_gamma = 3 A_phi (the ln-scale Debye-Huckel slope).  Use a 1:1 salt
    // at a vanishing molality so the specific (B, C) terms die faster than the DH
    // term.  NaCl is always present in the catalogue.  Ratio -> 1.
    double llRatio = 0.0;
    {
        const double m = 1.0e-8;                 // I = 1e-8 for NaCl (deep dilute)
        //  Under a set: its first pair, its charges, its A_phi (low-T L1a).
        std::string cN = "Na", aN = "Cl";
        double zc = 1.0, za = -1.0;
        if (set)
        {
            const auto first = set->pairs().front();
            cN = first.first;  aN = first.second;
            zc = ionCharge(SpeciesId(cN));  za = ionCharge(SpeciesId(aN));
        }
        const double mc = m * std::fabs(za), ma = m * zc;   // electroneutral
        IonState pass;
        pass.name = {cN, aN};
        pass.charge = {zc, za};
        pass.molality = {mc, ma};
        pass.I = set ? 0.5 * (zc * zc * mc + za * za * ma) : m;
        pass.T = T;
        ActivityResult ar = hmw.evaluate(pass, T);
        const double lnGNa = std::log(ar.gammaNamed(cN, zc));
        const double A = set ? set->aPhi(T) : PitzerForm::aPhi(T);
        const double llaw = -3.0 * A * zc * zc * std::sqrt(pass.I);   // -A_gamma z^2 sqrt I
        llRatio = lnGNa / llaw;
    }

    // ---- J(x) higher-order electrostatic kernel vs quadrature of its integral --
    // The exact J is good to ~1e-15; a departure above 1e-12 is a broken kernel
    // (the 1975 approximation it replaced was 5e-3 off at x = 1), never a run's
    // circumstance, so it refuses every run.
    const double jDev = PitzerForm::verifyJ();
    if (!(jDev <= 1.0e-12))
    {
        std::ostringstream os; os << std::scientific << jDev;
        throw std::runtime_error("PitzerHMW::verify: the E-theta kernel J(x) departs from the "
                                 "quadrature of its defining integral by " + os.str()
                                 + " relative (limit 1e-12; PitzerForm::verifyJ)");
    }

    // ---- every analytic dX/dT against a difference of its own value (S2a-4a) --
    // Two limits, one function.  A per-run call (onlyIons given: every
    // speciation run) refuses only above 1e-5 relative: the reference is a
    // finite difference and carries its own truncation error (1.2e-8 on the
    // K-OH record, whose temperature form has a pole near the span), which must
    // never refuse a user's run; a wrong analytic slope (sign, factor, a
    // dropped term) is orders of magnitude larger.  The FULL sweep (onlyIons ==
    // nullptr: the dedicated verifyGlobal case pitzer_hmw_hot_agreement, run by
    // the suite) holds the tight 1e-8 limit, three Richardson levels, and
    // prints the worst departure at verbosity 3.
    const double slopeLimit = onlyIons ? 1.0e-5 : 1.0e-8;
    const double slopeDev = verifyTemperatureForms(verbosity, onlyIons);
    if (slopeDev > slopeLimit)
    {
        verifyTemperatureForms(3, onlyIons);      // name the worst entry before refusing
        std::ostringstream lim; lim << slopeLimit;
        throw std::runtime_error("PitzerHMW::verify: an analytic temperature slope departs from"
            " a central difference of its own value by " + std::to_string(slopeDev)
            + " (relative, limit " + lim.str() + "); see the line above");
    }

    if (verbosity >= 3)
    {
        std::cout << "  [pitzer] HMW self-check:\n"
                  << "    single-salt oracle (gamma): max rel deviation vs "
                     "PitzerSingleSalt = " << std::scientific << maxDev
                  << " over " << nPairs << " binaries";
        if (!worstPair.empty()) std::cout << " (worst " << worstPair << ")";
        std::cout << std::defaultfloat << "\n"
                  << "    single-salt oracle (phi/osmotic): max rel deviation vs "
                     "PitzerSingleSalt = " << std::scientific << maxDevPhi;
        if (!worstPhiPair.empty()) std::cout << " (worst " << worstPhiPair << ")";
        std::cout << std::defaultfloat << "\n"
                  << "    Debye-Huckel limiting law (I -> 0): "
                     "ln gamma_Na / (-3 A_phi z^2 sqrt I) = "
                  << llRatio << "  (-> 1)\n"
                  << "    E_theta J(x) kernel (exact; series x <= 2, Chebyshev above): "
                     "max rel deviation vs quadrature at 8 x in [1e-6, 1e3] = "
                  << std::scientific << jDev << std::defaultfloat << "\n";
    }

    // BOTH oracles are the gate (EL-07, 2026-11-12 review): the osmotic one
    // was computed and printed but not returned, so neither caller's
    // threshold ever tested phi.  The returned number is the larger of the
    // two relative deviations; the verbosity-3 lines above name which.
    return std::max(maxDev, maxDevPhi);
}

// ----------------------------------------------------------------------------
// C696 S2a-4a: the analytic temperature slopes against differences of their own
// value functions.  Richardson on two central differences:
//   D(h) = [f(T+h) - f(T-h)]/(2h),  R = (4 D(0.5) - D(1)) / 3   (error O(h^4)).
double PitzerHMW::verifyTemperatureForms(int verbosity, const std::set<std::string>* onlyIons)
{
    double worst = 0.0;
    std::string worstName;
    int nChecks = 0;
    auto rel = [](double a, double fd)
    { return std::fabs(a - fd) / std::max({std::fabs(a), std::fabs(fd), 1.0e-6}); };   // floor 1e-6 /K: below it the difference itself is roundoff-limited (eps|f|/h)
    auto note = [&](double analytic, double fd, const std::string& what)
    {
        const double d = rel(analytic, fd);
        ++nChecks;
        if (d > worst) { worst = d; worstName = what; }
    };
    auto richardson = [](const auto& f, double T)
    {
        auto D = [&](double h) { return (f(T + h) - f(T - h)) / (2.0 * h); };
        // h = 1, 0.5 (the contract) and 0.25: a second Richardson level, so a record
        // with a pole near the span (K-OH) is limited by its own value, not by the
        // O(h^4) truncation of the two-step difference (1.2e-8 there).
        const double r1 = (4.0 * D(0.5) - D(1.0)) / 3.0;
        const double r2 = (4.0 * D(0.25) - D(0.5)) / 3.0;
        return (16.0 * r2 - r1) / 15.0;
    };
    const double Ts[5] = {298.15, 283.15, 323.15, 373.15, 473.15};

    // One pair record (any form): the four slopes of Pair and, for a synthetic
    // record, of the single-salt kernel built from the same parameters.
    auto checkPair = [&](const Pair& base, const std::string& label, bool kernelToo)
    {
        Pair b = base;
        b.span.active = false;                  // the catalogue spans are not under test
        PitzerSingleSalt ks;
        if (kernelToo)
        {
            ks.beta0 = b.beta0; ks.beta1 = b.beta1; ks.beta2 = b.beta2; ks.Cphi = b.Cphi;
            ks.dbeta0_dT = b.dbeta0_dT; ks.dbeta1_dT = b.dbeta1_dT;
            ks.dCphi_dT = b.dCphi_dT;   ks.dbeta2_dT = b.dbeta2_dT;
            ks.seriesForm = b.seriesForm;
            ks.sB0 = b.sB0; ks.sB1 = b.sB1; ks.sB2 = b.sB2; ks.sCp = b.sCp;
            ks.spForm = b.spForm;
            for (int i = 0; i < 5; ++i) ks.spB0[i] = b.spB0[i];
            for (int i = 0; i < 3; ++i) ks.spB1[i] = b.spB1[i];
            for (int i = 0; i < 4; ++i) ks.spCp[i] = b.spCp[i];
        }
        auto at = [&](double TT) { Pair p = b; p.applyT(TT); return p; };
        for (double T : Ts)
        {
            const Pair p = at(T);
            const Pair::Slopes ps = p.slopes(T);
            const double fdB0 = richardson([&](double x) { return at(x).beta0; }, T);
            const double fdB1 = richardson([&](double x) { return at(x).beta1; }, T);
            const double fdB2 = richardson([&](double x) { return at(x).beta2; }, T);
            const double fdCp = richardson([&](double x) { return at(x).Cphi;  }, T);
            const std::string w = label + " T=" + std::to_string(T);
            note(ps.dB0, fdB0, w + " dB0"); note(ps.dB1, fdB1, w + " dB1");
            note(ps.dB2, fdB2, w + " dB2"); note(ps.dCp, fdCp, w + " dCphi");
            if (kernelToo)
            {
                note(ks.dbeta0T_dT(T), richardson([&](double x) { return ks.beta0T(x); }, T), w + " kernel dB0");
                note(ks.dbeta1T_dT(T), richardson([&](double x) { return ks.beta1T(x); }, T), w + " kernel dB1");
                note(ks.dbeta2T_dT(T), richardson([&](double x) { return ks.beta2T(x); }, T), w + " kernel dB2");
                note(ks.dCphiT_dT(T),  richardson([&](double x) { return ks.CphiT(x);  }, T), w + " kernel dCphi");
                note(ks.dbeta0T_dT(T), ps.dB0, w + " kernel=HMW dB0");
                note(ks.dCphiT_dT(T),  ps.dCp, w + " kernel=HMW dCphi");
            }
        }
    };

    // ---- synthetic records, one per form (poles outside every tested T) -------
    {
        Pair lin;  lin.found = true;
        lin.beta0 = 0.0765; lin.beta1 = 0.2664; lin.beta2 = -1.2; lin.Cphi = 0.00127;
        lin.dbeta0_dT = 7.1e-4; lin.dbeta1_dT = 1.3e-3; lin.dCphi_dT = -4.0e-5; lin.dbeta2_dT = 2.0e-3;
        checkPair(lin, "linear", true);

        Pair sp;   sp.found = true;
        sp.beta0 = 0.0765; sp.beta1 = 0.2664; sp.Cphi = 0.00127;
        sp.spForm = true;
        const double q30[5] = {0.0, -5.0, 0.3, 1.0e-3, -2.0e-6};
        const double q31[3] = {0.0, 2.0e-3, 1.0e-6};
        const double q32[4] = {0.0, -1.0, 1.0e-2, 1.0e-4};
        for (int i = 0; i < 5; ++i) sp.spB0[i] = q30[i];
        for (int i = 0; i < 3; ++i) sp.spB1[i] = q31[i];
        for (int i = 0; i < 4; ++i) sp.spCp[i] = q32[i];
        checkPair(sp, "silvesterPitzer1977", true);

        Pair se;   se.found = true; se.seriesForm = true;
        se.beta0 = 0.0765; se.beta1 = 0.2664; se.beta2 = 0.3; se.Cphi = 0.00127;
        const char* words[8] = {"T", "T2", "T3", "invT", "lnT",
                                "invTminusT0", "invT0minusT", "lnTminusT0"};
        TemperatureSeries* tgt[4] = {&se.sB0, &se.sB1, &se.sB2, &se.sCp};
        for (int k = 0; k < 4; ++k)
            for (int i = 0; i < 8; ++i)
            {
                const bool pole = (i >= 5);
                // poles at 200 K (below) and 650 K (above) every tested T
                const double T0 = (i == 6) ? 650.0 : 200.0;
                tgt[k]->add(words[i], (0.3 + 0.1 * k) * (i % 2 ? -1.0 : 1.0)
                            * std::pow(10.0, -2.0 * (i < 5 ? i : 2) - (i == 2 ? 3 : 0)),
                            pole, pole ? T0 : 0.0, "verifyTemperatureForms");
            }
        checkPair(se, "temperatureSeries", true);

        // the mixing terms use the same evaluator: one series per MixVal
        for (int k = 0; k < 4; ++k)
        {
            MixVal mv; mv.v = 0.01; mv.series = tgt[k];
            for (double T : Ts)
                note(mv.dAt(T), richardson([&](double x) { return mv.at(x); }, T),
                     std::string("mixing series ") + std::to_string(k) + " T=" + std::to_string(T));
        }
    }

    // ---- every catalogue pair that carries a temperature dependence ----------
    int nCat = 0;
    for (const auto& ca : enumeratePitzerPairs())
    {
        if (onlyIons && (!onlyIons->count(ca.first) || !onlyIons->count(ca.second))) continue;
        const Pair p = readPair(ca.first, ca.second);
        if (!p.found) continue;
        if (!(p.seriesForm || p.spForm || p.dbeta0_dT != 0.0 || p.dbeta1_dT != 0.0
              || p.dCphi_dT != 0.0 || p.dbeta2_dT != 0.0)) continue;
        checkPair(p, ca.first + "-" + ca.second, false);
        ++nCat;
    }

    // ---- dA_phi/dT against aPhi (inside the fitted window) --------------------
    for (double T : Ts)
        note(PitzerForm::daPhi_dT(T), richardson([](double x) { return PitzerForm::aPhi(x); }, T),
             "daPhi_dT T=" + std::to_string(T));

    // ---- dE_theta/dA against a difference in A --------------------------------
    {
        const double A0 = PitzerForm::aPhi(298.15);
        const double zs[2][2] = {{1.0, 2.0}, {1.0, 3.0}};
        for (const auto& z : zs)
            for (double I : {0.5, 3.0})
            {
                const auto d = PitzerForm::dEtheta_dA(z[0], z[1], I, A0);
                for (int part = 0; part < 2; ++part)
                {
                    auto f = [&](double A)
                    {
                        const auto e = PitzerForm::Etheta(z[0], z[1], I, A);
                        return part == 0 ? e.first : e.second;
                    };
                    auto D = [&](double h) { return (f(A0 + h) - f(A0 - h)) / (2.0 * h); };
                    const double h1 = 1.0e-3 * A0, h2 = 0.5e-3 * A0;
                    const double fd = (4.0 * D(h2) - D(h1)) / 3.0;
                    note(part == 0 ? d.first : d.second, fd,
                         "dEtheta_dA z=(" + std::to_string(static_cast<int>(z[0])) + ","
                         + std::to_string(static_cast<int>(z[1])) + ") I=" + std::to_string(I)
                         + (part == 0 ? " Etheta" : " Etheta'"));
                }
            }
    }

    if (verbosity >= 3)
        std::cout << "  [pitzer] temperature-slope self-check: worst relative departure of "
                     "an analytic dX/dT from a Richardson difference (h = 1, 0.5 K) = "
                  << std::scientific << worst << std::defaultfloat << " over " << nChecks
                  << " checks (3 synthetic forms, 4 mixing series, " << nCat
                  << " catalogue pairs with a form, aPhi, E_theta); worst: "
                  << worstName << "\n";
    return worst;
}

} // namespace electrolyte
} // namespace Choupo
