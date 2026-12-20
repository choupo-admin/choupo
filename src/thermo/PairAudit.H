/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    fillPairAudit -- THE parser of a binary-pair file's provenance{} block into
    the typed audit fields of PairResolution (forum #75-5): origin (typed,
    consistency-checked against the raw source word), method/methodVersion,
    the canonical `validity { temperature { min/max } }` grammar (legacy
    numeric validityRange{Tmin/Tmax} read during migration; half-declared
    blocks refuse), and promotedDespite (all four fields REQUIRED -- an
    override without justification, authorship and date is not auditable).
    ONE implementation, consumed by every family loader (NRTL, Wilson, ...);
    a copied parser is how grammars diverge.

    PairSpanGuard -- THE run-time reader of that validity span (C35 item 5,
    2026-10-05).  The span was parsed, emitted to the result JSON and read
    by nobody at evaluation time, so a pair used far below the temperatures
    of its own evidence -- where a two-parameter b/T NRTL pair can split a
    liquid that is miscible in every proportion -- ran in silence.  Now a
    pair used outside its declared temperature span is ANNOUNCED, once per
    pair per run, and changes no number.  ONE home for the three families
    that share this parser (NRTL, UNIQUAC, Wilson).  */

#pragma once

#include "core/Advisory.H"
#include "core/Dictionary.H"
#include "core/Origin.H"
#include "core/ThermoResolution.H"

#include "core/Types.H"
#include "FitGrade.H"
#include "ReviewRecord.H"

#include <cmath>
#include <iostream>
#include <optional>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
#include <utility>
namespace Choupo
{

inline void fillPairAudit(PairResolution&    r,
                          const DictPtr&     provDict,
                          const std::string& pairName,
                          bool               requireOrigin = false)
{
    if (!provDict) { r.origin = originFromWord(r.provSource); return; }

    // Forum #77-1: a CURATED (standards) pair file must declare its typed
    // `origin`; the source-word fallback survives only for case-local legacy,
    // announced -- never a second silent truth.
    if (!provDict->found("origin"))
    {
        if (requireOrigin)
            throw std::runtime_error("pair " + pairName + ": a curated pair "
                "file must declare `origin literature|regressed|predictive|"
                "estimated|assumed;` -- the source word is a citation label, "
                "not a class");
        if (!r.provSource.empty())
            AdvisoryLog::instance().add("provenance", "warning",
                "pair " + pairName,
                "legacy source-word origin ('" + r.provSource
                + "') -- declare a typed `origin`; deprecation");
    }
    r.origin        = originFromWord(provDict->lookupWordOrDefault("origin", r.provSource));
    r.method        = provDict->lookupWordOrDefault("method",
                          provDict->lookupWordOrDefault("algorithm", ""));
    r.methodVersion = provDict->lookupWordOrDefault("methodVersion", "");

    //  A PAIR RECORD'S `reviewStatus` IS READ, AND `interim` IS ANNOUNCED
    //  (2026-09-28).  The component loader has voiced it since 2026-08-05
    //  (Database.cpp, the `[unreviewed]` line); the pair loaders parsed
    //  nothing, so a pair record marked interim was indistinguishable at run
    //  time from a reviewed one -- the field was a comment.  The SAME word,
    //  the same once-per-process channel and the same tag, so a reader meets
    //  one convention for "somebody stated this is not yet reviewed" whatever
    //  kind of record carries it.  Only `interim` announces: an undeclared
    //  status makes no claim (the component loader's `[unmarked]` note is a
    //  catalogue fact, not a caveat on this run).
    if (provDict->lookupWordOrDefault("reviewStatus", "") == "interim")
    {
        const std::string why = provDict->lookupWordOrDefault("reviewReason", "");
        if (AdvisoryLog::instance().addAnnouncedOnce("interim:pair:" + pairName,
                "provenance", "warning", "pair " + pairName,
                "reviewStatus interim -- this pair record has not yet been"
                " reviewed against its evidence"))
            std::cerr << "[unreviewed] pair " << pairName
                      << ": reviewStatus interim -- not yet reviewed against its"
                         " evidence" << (why.empty() ? "" : " (" + why + ")")
                      << ".  Read its provenance{} block and the held-out verdict"
                         " it records before the result is cited, and mark"
                         " `reviewStatus reviewed;` once a human has.\n";
    }
    //  `autoPromoted` (DEV.md 4c C225/C226/C282, 2026-11-10): a record that
    //  its fitting pipeline (bin/choupo-curate) promoted into the catalogue
    //  WITHOUT a human reading it.  Same channel, same tag and the same
    //  once-per-process rule as `interim`, a different sentence: the reader
    //  must be able to tell "fitted by a machine" from "fitted, not yet read
    //  back", and neither from a reviewed record.  Any other word is, as
    //  before, read and not announced.
    //  ONE PAIR, SEVERAL MODELS (DEV.md 4c C294): the catalogue carries a
    //  pair's NRTL, UNIQUAC and Wilson records side by side, and a run may
    //  read more than one.  A machine-promoted record of a model other than
    //  NRTL is named WITH its model ("pair a-b (Wilson)"), so each record's
    //  status and grade are voiced once and nobody reads the NRTL record's
    //  grade as the Wilson one's.  The NRTL wording is unchanged.
    const std::string modelTag = (r.model.empty() || r.model == "NRTL")
                               ? pairName : pairName + " (" + r.model + ")";
    if (provDict->lookupWordOrDefault("reviewStatus", "") == "autoPromoted"
             && !announceReviewBlock("pair " + modelTag, "pair:" + modelTag, "", provDict))
    {
        if (AdvisoryLog::instance().addAnnouncedOnce("autoPromoted:pair:" + modelTag,
                "provenance", "warning", "pair " + modelTag,
                "reviewStatus autoPromoted -- promoted AUTOMATICALLY by its fitting"
                " pipeline; NO human has reviewed it"))
            std::cerr << "[unreviewed] pair " << modelTag
                      << ": reviewStatus autoPromoted -- this pair was promoted"
                         " into the catalogue AUTOMATICALLY by its fitting pipeline"
                         " (accepted by the acceptance its case declared before"
                         " the fit) and NO human has reviewed it"
                         " (humanReviewed false).  Read its provenance{} block and"
                         " the verdict it records before the result is"
                         " cited; a curator who has read it back marks"
                         " `reviewStatus reviewed; humanReviewed true;`.\n";
    }
    //  The GRADE the fit earned (DEV.md 4c C285, applied to pairs by C286):
    //  `fitGrade clean|warning|severe;` beside the review status, with the
    //  number that decided it.  The sentence has ONE home, shared with the
    //  component loader (FitGrade.H); a clean grade says nothing more.
    announceFitGrade("pair " + modelTag, "", provDict);

    auto readRange = [&](const DictPtr& blk, const char* lo, const char* hi,
                         const Dimensions& dims) -> std::optional<Range>
    {
        const bool hasLo = blk->found(lo), hasHi = blk->found(hi);
        if (!hasLo && !hasHi) return std::nullopt;
        if (hasLo != hasHi)
            throw std::runtime_error("pair " + pairName
                + ": validity block declares only one of "
                + lo + "/" + hi);
        Range rg{ blk->lookupScalar(lo, dims), blk->lookupScalar(hi, dims) };
        if (rg.lo > rg.hi)
            throw std::runtime_error("pair " + pairName + ": validity "
                + lo + " > " + hi);
        return rg;
    };
    if (provDict->found("validity"))
    {
        auto v = provDict->subDict("validity");
        if (v->found("temperature"))
            r.validity.temperature = readRange(v->subDict("temperature"),
                                               "min", "max", Dims::temperature);
        if (v->found("pressure"))
            r.validity.pressure = readRange(v->subDict("pressure"),
                                            "min", "max", Dims::pressure);
        r.validity.note = v->lookupWordOrDefault("note", "");
    }
    else if (provDict->found("validityRange"))
    {
        auto v = provDict->subDict("validityRange");
        r.validity.temperature = readRange(v, "Tmin", "Tmax", Dims::temperature);
    }

    if (provDict->found("promotedDespite"))
    {
        auto pd = provDict->subDict("promotedDespite");
        PromotionOverride po;
        po.identifiable =
            static_cast<int>(pd->lookupScalarOrDefault("identifiable", -1.0));
        po.reason = pd->lookupWordOrDefault("reason", "");
        po.by     = pd->lookupWordOrDefault("by", "");
        po.date   = pd->lookupWordOrDefault("date", "");
        if (po.reason.empty() || po.by.empty() || po.date.empty()
            || !pd->found("identifiable"))
            throw std::runtime_error("pair " + pairName
                + ": promotedDespite requires identifiable + reason + by + date"
                  " -- an override without them is not auditable");
        r.promotedDespite = po;
    }

    if (provDict->found("origin") && !r.provSource.empty())
    {
        const Origin fromSource = originFromWord(r.provSource);
        if (fromSource != Origin::unattributed && fromSource != r.origin)
            throw std::runtime_error("pair " + pairName
                + ": provenance origin '" + originToWord(r.origin)
                + "' contradicts source word '" + r.provSource
                + "' -- one truth, fix the file");
    }
}

//  A PAIR USED OUTSIDE ITS DECLARED TEMPERATURE SPAN IS ANNOUNCED (C35 item 5,
//  Vitor 2026-10-05).  The posture is the one the two existing extrapolation
//  channels already have, and the code mirrors them rather than inventing a
//  third: the vapour-pressure window (`VaporPressureModel::noteRange`,
//  src/thermo/vaporPressure/VaporPressureModel.cpp:161) and, closest in
//  shape because it is also a PAIR record, the Henry pair's Trange
//  (`HenrysLaw::announceOutsideWindow`, src/thermo/henrysLaw/HenrysLaw.cpp:136,
//  which already routes through `addAnnouncedOnce`).  Never a refusal --
//  extrapolation is a choice the student is entitled to make (I4) -- and it
//  moves no number: the guard reads T and x and writes only to the log.
//
//  WHAT "USED" MEANS HERE: both components of the pair carry composition
//  (x_i > 0 and x_j > 0) in the evaluated phase.  A pair whose components
//  are absent shapes nothing a run publishes; announcing it would fill the
//  caveat block of a big flowsheet with pairs that were never in play.  (An
//  infinite-dilution gamma of an ABSENT component does read the pair, and in a
//  FLASH or a column stage is deliberately not announced: no stream carries
//  that component.)
//
//  THE ONE PLACE WHERE ZERO COMPOSITION IS THE EVALUATION (PO-01, 2026-11-12).
//  The `activityCoefficients` operation publishes gamma_i for every component,
//  and for a component at exactly zero that number IS the infinite-dilution
//  coefficient -- the subject of the operation, not a by-product of a stream
//  that does not carry it.  Reproducer of the review: nButanol + nHeptane,
//  NRTL, 303.15 K (below the span), {nButanol 0; nHeptane 1}: gamma 9.4268
//  printed with no `[pair-span]`, and the same number with nButanol at 1e-9
//  WITH it.  That operation opens an `InfiniteDilutionScope`; inside it a
//  pair is used when EITHER component is present (gamma_i of an absent i reads
//  tau_ij of every present j; a pair with both absent is still not read).
//  The scope is explicit at the call site and thread-local: no flash, column
//  or stream evaluation opens one, so the rule above is unchanged for them.
//
//  A RECORD THAT DECLARES NO SPAN SAYS SO (PO-03, 2026-11-12).  Silence from a
//  span guard reads as "inside the span".  A catalogue record whose provenance
//  carries no validity temperature (three UNIQUAC records of Popken et al.,
//  2000) cannot be checked, and the engine does not invent a span for it: the
//  first use of the pair in a run (both components present) is announced once,
//  naming the record and saying that an out-of-span use cannot be detected.
//
//  ONCE PER PAIR PER RUN, as ruled: the key is the pair, not the side, so a
//  run that walks both below and above a span reports its FIRST excursion.
//  The log holds the key (`addAnnouncedOnce`, core/Advisory.H, "THE LOG IS
//  PER PASS"): every pass of a sweep records it, the console line is printed
//  once per process.  INLINE pairs carry no provenance and so no span; they
//  are not guarded -- the absence is the inline grammar's, not the guard's.
class PairSpanGuard
{
public:
    //  While one of these is alive on this thread, a component at EXACTLY zero
    //  composition counts as present for the guard: the caller's subject is the
    //  infinite-dilution value (PO-01, see the rationale above).  Opened by the
    //  `activityCoefficients` operation and by nothing else.
    class InfiniteDilutionScope
    {
    public:
        InfiniteDilutionScope()  { ++depth(); }
        ~InfiniteDilutionScope() { --depth(); }
        InfiniteDilutionScope(const InfiniteDilutionScope&)            = delete;
        InfiniteDilutionScope& operator=(const InfiniteDilutionScope&) = delete;
        static bool active() { return depth() > 0; }
    private:
        static int& depth() { static thread_local int d = 0; return d; }
    };

    //  Register the span a resolved pair record declares; a record that
    //  declares none is registered as such (PO-03) so its use can say so.
    void add(const std::string&    model,
             std::size_t           i,
             std::size_t           j,
             const std::string&    pairName,
             const PairResolution& r)
    {
        Span s;
        s.i = i;  s.j = j;
        s.declared = static_cast<bool>(r.validity.temperature);
        if (s.declared)
        {
            s.lo = r.validity.temperature->lo;
            s.hi = r.validity.temperature->hi;
        }
        s.locus = model + " pair '" + pairName + "'";
        s.key   = "pairSpan:" + model + ":" + pairName + (s.declared ? "" : ":undeclared");
        s.tag   = model + " pair " + pairName;
        spans_.push_back(std::move(s));
    }

    //  Called from the model's gamma(T, x).  Cheap inside the span: one
    //  comparison per guarded pair, no string built.
    void check(scalar T, const sVector& x) const
    {
        const bool zeroIsSubject = InfiniteDilutionScope::active();
        for (const auto& s : spans_)
        {
            if (s.declared && T >= s.lo && T <= s.hi) continue;
            if (s.i >= x.size() || s.j >= x.size()) continue;
            const bool used = zeroIsSubject ? (x[s.i] > 0.0 || x[s.j] > 0.0)
                                            : (x[s.i] > 0.0 && x[s.j] > 0.0);
            if (!used) continue;
            if (s.declared) announce(s, T); else announceUndeclared(s);
        }
    }

private:
    struct Span
    {
        std::size_t i = 0, j = 0;
        bool        declared = true;
        scalar      lo = 0.0, hi = 0.0;
        std::string locus, key, tag;
    };
    std::vector<Span> spans_;

    static void announceUndeclared(const Span& s)
    {
        if (AdvisoryLog::instance().passHas(s.key)) return;
        const std::string m =
            "the record declares no validity span, so the temperatures of the"
            " data its parameters were fitted to are not known to the engine and"
            " a use outside them -- at this temperature or any other -- cannot be"
            " announced; silence from this guard is NOT evidence that the pair is"
            " inside its data";
        if (!AdvisoryLog::instance().addAnnouncedOnce(s.key, "validity", "warning",
                                                       s.locus, m))
            return;
        std::cerr << "[pair-span] " << s.tag << ": " << m
                  << ".  Read the record's provenance before the result is cited.\n";
    }

    static void announce(const Span& s, scalar T)
    {
        //  A pass that has already recorded this pair stops here, before the
        //  sentence is built -- the Henry site's early exit, for the same
        //  reason (gamma is asked for on every K evaluation).
        if (AdvisoryLog::instance().passHas(s.key)) return;
        announceOutside(s.key, s.tag, s.locus, T, s.lo, s.hi,
            "outside the span of its evidence the"
            " pair may predict phase behaviour that evidence does not show"
            " (a two-parameter b/T pair can split a liquid miscible in every"
            " proportion), and every activity coefficient computed from it"
            " inherits that",
            "declared validity span",
            /*echoUnderTrial=*/false);     // PO-02: a visited state is not the answer
    }

public:
    //  THE ONE SENTENCE for "this pair is being used outside its temperature
    //  validity" (EL-01 / EL-02, 2026-11-12).  The molecular families above and
    //  the electrolyte kernels (Pitzer on all three of its routes, eNRTL) call
    //  it, so the prefix, the channel (`[pair-span]`, category `validity`) and
    //  the once-per-pair-per-run rule are one thing, and only `consequence` --
    //  what the extrapolation costs for THAT model -- differs.  `spanWord` is
    //  "declared validity span" when the record declares one and "validity
    //  span" when the span is the engine's reading of a record that declares
    //  none (the consequence sentence then says so).  Moves no number.
    //  Returns true when the line was printed.
    static bool announceOutside(const std::string& key, const std::string& tag,
                                const std::string& locus, scalar T,
                                scalar lo, scalar hi,
                                const std::string& consequence,
                                const std::string& spanWord
                                    = "declared validity span",
                                bool echoUnderTrial = true)
    {
        const bool   above = (T > hi);
        const scalar edge  = above ? hi : lo;
        std::ostringstream m;
        m << "used at T = " << T << " K, " << (above ? "ABOVE" : "BELOW")
          << " its " << spanWord << " (" << lo << " " << hi
          << " K) by " << std::abs(T - edge) << " K -- the parameters are"
             " extrapolated, still used; " << consequence;

        if (!AdvisoryLog::instance().addAnnouncedOnce(key, "validity",
                                                       "warning", locus,
                                                       m.str(), echoUnderTrial))
            return false;
        std::cerr << "[pair-span] " << tag << ": " << m.str()
                  << ".  Read the record's validity block and header before"
                     " the result is cited.\n";
        return true;
    }
};

//  WHERE A PAIR CAME FROM (C398, review row SA-03): a pair the builder loaded
//  from a record file carries `resolvedFrom`; only an authored inline block is
//  `inline`.  Returns {status, source}.
inline std::pair<std::string, std::string> pairSourceOf(const DictPtr& p)
{
    const std::string from = p->lookupWordOrDefault("resolvedFrom", "");
    if (from.empty()) return { "inline", "inline" };
    return { from.rfind("data/standards/", 0) == 0 ? "standard" : "caseRoot", from };
}

//  The provenance{} of the record a by-name pair was resolved to (the builder
//  carries it); null for a pair written inline, which has no record.
inline DictPtr declaredProvenance(const DictPtr& p)
{
    return (p->found("resolvedFrom") && p->found("provenance"))
         ? p->subDict("provenance") : nullptr;
}

//  Its `source` word, as the automatic lookup reads it; else `fallback`.
inline std::string declaredProvSource(const DictPtr& p, const std::string& fallback)
{
    const DictPtr prov = declaredProvenance(p);
    return prov ? prov->lookupWordOrDefault("source", "") : fallback;
}

} // namespace Choupo
