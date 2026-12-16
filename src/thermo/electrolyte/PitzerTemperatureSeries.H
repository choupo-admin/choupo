/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    PitzerTemperatureSeries -- ONE evaluator of the temperature function of a
    Pitzer parameter written as a SERIES of named basis terms (C696 S2a):

        X(T) = X(298.15 K) + sum_k c_k [ phi_k(T) - phi_k(298.15) ]

    a DEVIATION from the record's 25 C value, exactly zero at 298.15 K, so the
    validated 25 C surface is never moved (the doctrine of the linear slopes
    and of the Silvester-Pitzer 1977 form, which are two special cases).

    The nine basis words are the whole vocabulary (an unknown word refuses
    with the list):

        T      T              T2   T^2             T3   T^3
        invT   1/T            lnT  ln T
        invTminusT0  1/(T-T0)    invT0minusT  1/(T0-T)    lnTminusT0  ln(T-T0)
        invT2  1/T^2  (low-T design D6, slice L1a: the sixth term of the
               PHREEQC / Toner eq-32 Pitzer row, a5 (1/T^2 - 1/Tr^2))
        (the last three carry a pole temperature T0 [K] in the record)

    The conversion of each printed form (Silvester-Pitzer, Holmes-Mesmer,
    Lassin, Cheng, Spencer) to terms is done at CURATION, never here.

    ONE implementation for both Pitzer kernels (the single-salt kernel and the
    multi-ion HMW kernel): "the two surfaces must never diverge in T".

    Flat spelling (INTERNAL, written by bridgePitzerPair, read by readSeries):
        tSeries_<q>            <number of terms>;          q = beta0 beta1 beta2 Cphi
        tSeries_<q>_<word>     <coefficient>;
        tSeries_<q>_<word>_T0  <pole [K]>;                 pole words only
*/

#pragma once

#include "core/Dictionary.H"

#include <cmath>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo
{
namespace electrolyte
{

enum class SeriesBasis
{
    T, T2, T3, invT, lnT, invTminusT0, invT0minusT, lnTminusT0, invT2
};

constexpr int kSeriesBasisCount = 9;

inline const char* seriesBasisWord(SeriesBasis b)
{
    static const char* w[kSeriesBasisCount] =
        {"T", "T2", "T3", "invT", "lnT", "invTminusT0", "invT0minusT", "lnTminusT0", "invT2"};
    return w[static_cast<int>(b)];
}

inline bool seriesBasisHasPole(SeriesBasis b)
{
    return b == SeriesBasis::invTminusT0 || b == SeriesBasis::invT0minusT
        || b == SeriesBasis::lnTminusT0;
}

inline SeriesBasis seriesBasisFromWord(const std::string& word, const std::string& who)
{
    for (int i = 0; i < kSeriesBasisCount; ++i)
        if (word == seriesBasisWord(static_cast<SeriesBasis>(i)))
            return static_cast<SeriesBasis>(i);
    throw std::runtime_error(who + ": unknown temperature basis '" + word
        + "' (legal: T | T2 | T3 | invT | lnT | invTminusT0 | invT0minusT | lnTminusT0 | invT2)");
}

inline double seriesPhi(SeriesBasis b, double T, double T0)
{
    switch (b)
    {
        case SeriesBasis::T:           return T;
        case SeriesBasis::T2:          return T * T;
        case SeriesBasis::T3:          return T * T * T;
        case SeriesBasis::invT:        return 1.0 / T;
        case SeriesBasis::lnT:         return std::log(T);
        case SeriesBasis::invTminusT0: return 1.0 / (T - T0);
        case SeriesBasis::invT0minusT: return 1.0 / (T0 - T);
        case SeriesBasis::lnTminusT0:  return std::log(T - T0);
        case SeriesBasis::invT2:       return 1.0 / (T * T);
    }
    return 0.0;
}

inline double seriesDPhi(SeriesBasis b, double T, double T0)
{
    switch (b)
    {
        case SeriesBasis::T:           return 1.0;
        case SeriesBasis::T2:          return 2.0 * T;
        case SeriesBasis::T3:          return 3.0 * T * T;
        case SeriesBasis::invT:        return -1.0 / (T * T);
        case SeriesBasis::lnT:         return 1.0 / T;
        case SeriesBasis::invTminusT0: return -1.0 / ((T - T0) * (T - T0));
        case SeriesBasis::invT0minusT: return 1.0 / ((T0 - T) * (T0 - T));
        case SeriesBasis::lnTminusT0:  return 1.0 / (T - T0);
        case SeriesBasis::invT2:       return -2.0 / (T * T * T);
    }
    return 0.0;
}

inline double seriesD2Phi(SeriesBasis b, double T, double T0)
{
    switch (b)
    {
        case SeriesBasis::T:           return 0.0;
        case SeriesBasis::T2:          return 2.0;
        case SeriesBasis::T3:          return 6.0 * T;
        case SeriesBasis::invT:        return 2.0 / (T * T * T);
        case SeriesBasis::lnT:         return -1.0 / (T * T);
        case SeriesBasis::invTminusT0: return 2.0 / ((T - T0) * (T - T0) * (T - T0));
        case SeriesBasis::invT0minusT: return 2.0 / ((T0 - T) * (T0 - T) * (T0 - T));
        case SeriesBasis::lnTminusT0:  return -1.0 / ((T - T0) * (T - T0));
        case SeriesBasis::invT2:       return 6.0 / (T * T * T * T);
    }
    return 0.0;
}

struct TemperatureSeries
{
    static constexpr double Tref = 298.15;      // doctrine, not a setting
    static constexpr double poleMargin = 5.0;   // [K]: a pole this close to the span refuses

    struct Term
    {
        SeriesBasis basis;
        double      c;          // coefficient
        double      T0;         // pole [K] (pole words only)
        double      phiRef;     // phi(298.15)
    };
    std::vector<Term> terms;    // <= 9, one per basis word

    bool empty() const { return terms.empty(); }

    // One term per basis word; T0 required on the pole words and refused on
    // the others (each a refusal by name).
    void add(const std::string& word, double c, bool hasT0, double T0,
             const std::string& who)
    {
        const SeriesBasis b = seriesBasisFromWord(word, who);
        for (const Term& t : terms)
            if (t.basis == b)
                throw std::runtime_error(who + ": basis '" + word + "' appears twice;"
                    " sum the two coefficients at curation (one term per basis word)");
        if (seriesBasisHasPole(b) && !hasT0)
            throw std::runtime_error(who + ": basis '" + word + "' needs its pole"
                " temperature (write `T0 <kelvin>;` in the term)");
        if (!seriesBasisHasPole(b) && hasT0)
            throw std::runtime_error(who + ": basis '" + word + "' has no pole;"
                " remove `T0` from the term");
        const double pole = seriesBasisHasPole(b) ? T0 : 0.0;
        terms.push_back({b, c, pole, seriesPhi(b, Tref, pole)});
    }

    // sum c [phi(T) - phi(Tref)]; exactly 0.0 at Tref.
    double delta(double T) const
    {
        if (T == Tref) return 0.0;
        double s = 0.0;
        for (const Term& t : terms)
        {
            // a logarithm is differenced as ONE log of the ratio (no cancellation)
            if (t.basis == SeriesBasis::lnT)
                s += t.c * std::log(T / Tref);
            else if (t.basis == SeriesBasis::lnTminusT0)
                s += t.c * std::log((T - t.T0) / (Tref - t.T0));
            else
                s += t.c * (seriesPhi(t.basis, T, t.T0) - t.phiRef);
        }
        return s;
    }
    double dDelta(double T) const
    {
        double s = 0.0;
        for (const Term& t : terms) s += t.c * seriesDPhi(t.basis, T, t.T0);
        return s;
    }
    double d2Delta(double T) const      // written for Cp; no caller yet
    {
        double s = 0.0;
        for (const Term& t : terms) s += t.c * seriesD2Phi(t.basis, T, t.T0);
        return s;
    }

    // Refuse a pole inside or within poleMargin of the span [lo, hi].
    void guardPoles(double lo, double hi, const std::string& who) const
    {
        for (const Term& t : terms)
            if (seriesBasisHasPole(t.basis)
                && t.T0 >= lo - poleMargin && t.T0 <= hi + poleMargin)
                throw std::runtime_error(who + ": basis '" + seriesBasisWord(t.basis)
                    + "' has its pole T0 = " + std::to_string(t.T0) + " K inside or within "
                    + std::to_string(static_cast<int>(poleMargin)) + " K of the declared span "
                    + std::to_string(lo) + "-" + std::to_string(hi)
                    + " K; narrow the span or choose another form");
    }
};

// The quantities a pair record may give a series.
inline const char* const* seriesQuantities()
{
    static const char* q[] = {"beta0", "beta1", "beta2", "Cphi", nullptr};
    return q;
}

// The bridge writes the single presence key `tSeries` beside the per-quantity keys: ONE
// probe (a missing key is the common case on a hot path, and each probe costs).
inline bool flatHasAnySeries(const DictPtr& flat)
{
    return flat && flat->found("tSeries");
}

// Read the series of quantity `q` from the FLAT keys the bridge writes.
inline TemperatureSeries readSeries(const DictPtr& flat, const std::string& q,
                                    const std::string& who)
{
    TemperatureSeries s;
    if (!flat || !flat->found("tSeries_" + q)) return s;
    for (int i = 0; i < kSeriesBasisCount; ++i)
    {
        const std::string w = seriesBasisWord(static_cast<SeriesBasis>(i));
        const std::string key = "tSeries_" + q + "_" + w;
        if (!flat->found(key)) continue;
        const bool hasT0 = flat->found(key + "_T0");
        s.add(w, flat->lookupScalar(key), hasT0,
              hasT0 ? flat->lookupScalar(key + "_T0") : 0.0, who);
    }
    return s;
}

} // namespace electrolyte
} // namespace Choupo
