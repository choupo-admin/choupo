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
#include <set>
#include <stdexcept>
#include <iomanip>

namespace Choupo
{
namespace columnInternal
{

FeedThermalState resolveFeedThermalState(const DictPtr&       feedDict,
                                         scalar               T,
                                         scalar               P,
                                         const sVector&       z,
                                         const ThermoPackage& thermo,
                                         const std::string&   unitName)
{
    const std::string sName =
        feedDict->lookupWordOrDefault("streamName", "the feed");
    const std::string locus =
        "distillationColumn '" + unitName + "' feed '" + sName + "'";
    FeedThermalState st = flashState::resolveStreamThermalState(
        feedDict, T, P, z, thermo, locus, "model");
    //  A SINGLE-PHASE FEED IS READ AS WHAT IT MEANS TOO (2026-10-05, DEV.md
    //  §4d D1, decided by Vítor in C35).  `resolveStreamThermalState` answers
    //  "is there a split to price"; on a converged single-phase answer it
    //  keeps the CARRIED vapour fraction, whose default is 0 -- so an unpinned
    //  authored feed that resolves single-phase VAPOUR reached the MESH as a
    //  saturated liquid (q = 1), the phasechange01 trap one unit over.  The
    //  single-phase reading is `resolvedInletVaporFraction`, the one home
    //  every other inlet reader went through in C33/C34; it returns the
    //  carried value for a PINNED feed (a declaration is never re-solved) and
    //  for a PRODUCED one (its producer's answer stands).
    if (!st.split)
    {
        const scalar vfMeant = flashState::resolvedInletVaporFraction(
            feedDict, T, P, z, thermo, locus);
        if (vfMeant != st.vf)
        {
            st.vf     = vfMeant;
            st.origin = "resolved single phase at its own (T, P, z)";
        }
    }
    return st;
}

//  Price a feed on the state that was RESOLVED for it, by the rule
//  `reporting/BalanceMath.H::streamH_elements` uses on the very same stream:
//  a two-phase split is priced at the equilibrium compositions (x, y), and
//  anything else on the state the stream carries.
//
//  WHY THE SPLIT MATTERS AND A VAPOUR FRACTION DOES NOT SUFFICE.
//  `ThermoPackage::H_stream_formation(T, P, vf, z)` returns
//  (1-vf)*H_liquid_formation(T, z) + vf*H_real(T, P, z) -- BOTH legs at the
//  OVERALL composition z.  That is a quality blend: exact for a pure fluid,
//  and for a mixture it is not the enthalpy of the two-phase state, whose
//  phases have different compositions.  Measured on `column01` with its feed
//  state corrected: the blend says 1785.050057 kW where the equilibrium says
//  1779.540826 kW, a 5.509232 kW phantom that would have been left behind by a
//  fix that corrected only the vapour fraction.
//
//  ONE HOME FOR A FEED'S ENTHALPY, read by the duty block AND by the full
//  MESH's stage energy rows (C169): the rows used to price a feed on
//  Hliquid / Hvapour while the duty priced the same feed here, so the
//  profile was solved against one feed enthalpy and the reboiler closed
//  against another.  On the sensible fallback the split is still priced at
//  its own phases (the old fallback priced every feed as a LIQUID at z,
//  vapour or not; no corpus column reached it with a vapour feed).
scalar feedEnthalpy(const FeedThermalState& st,
                    scalar                  F,
                    scalar                  T,
                    scalar                  P,
                    const sVector&          z,
                    const ThermoPackage&    thermo,
                    const ColumnEnthalpy&   h)
{
    if (h.formation)
    {
        if (st.split) return F * flashState::hOfState(*st.split, T, P, z, thermo);
        return F * thermo.H_stream_formation(T, P, st.vf, z);
    }
    if (st.split && !st.split->liquidLiquid && !st.split->threePhase)
    {
        const scalar b = st.split->V_over_F;
        return F * ((1.0 - b) * h.hL(st.split->x, T) + b * h.hV(st.split->y, T));
    }
    return F * h.hQuality(st.vf, z, T);
}

//  C235: THE FEED IS PRICED AT ITS OWN PRESSURE.  `Pfeed` is the stream's
//  pressure (H_F is the enthalpy of what arrives), `P` the column's: the
//  bubble and dew points are those of the stage the feed is let down onto, an
//  adiabatic flash, so the q-line compares H_F(Pfeed) with H_L,sat and H_V,sat
//  at the column's P.
CmoFeedQuality cmoFeedQuality(const FeedThermalState& st, scalar T,
                              scalar Pfeed, scalar P,
                              const sVector& z, const ThermoPackage& thermo,
                              const ColumnEnthalpy& h)
{
    CmoFeedQuality fq;
    fq.q = 1.0 - st.vf;
    if (st.split) return fq;                       // two-phase: its liquid fraction
    try
    {
        //  A SPECIATING FEED'S SATURATION POINTS ARE THE REACTIVE FLASH'S.
        //  Its bubble point on the apparent molecular K is not the
        //  equilibrium the column solves (the sour-water feed of column13
        //  read a bubble point BELOW its own 350 K and so q = 0.885 for a
        //  subcooled liquid) -- the same reason `makeDistillate` does not
        //  price a reactive distillate at its bubble point.  Kept at
        //  1 - vf, and said.
        if (thermo.hasReactiveEquilibrium())
            throw std::runtime_error("the package resolves reactive"
                " equilibrium, so this feed's bubble and dew points are the"
                " reactive flash's, which the column does not compute");
        const std::size_t n = z.size();
        bool okb = false;
        sVector yb;
        const scalar Tb = bubbleTWithItsVapour(thermo, z, P, T, 1.0e-12, &okb, &yb);
        const sVector Kb = thermo.Kvec(Tb, P, z, yb.empty() ? z : yb);
        scalar S = 0.0;
        for (std::size_t i = 0; i < n; ++i) S += Kb[i] * z[i];
        if (!okb || !(std::abs(S - 1.0) <= 1.0e-8))
            throw std::runtime_error("its bubble point did not converge");
        //  The volatile part (K > 0) and the part that stays liquid.
        sVector zV(n, 0.0), zN(n, 0.0);
        scalar sV = 0.0, sN = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (z[i] <= 0.0) continue;
            if (Kb[i] > 0.0) { zV[i] = z[i]; sV += z[i]; }
            else             { zN[i] = z[i]; sN += z[i]; }
        }
        if (!(sV > 0.0)) throw std::runtime_error("nothing in it is volatile");
        sVector zVn = zV;
        for (auto& v : zVn) v /= sV;
        const auto dew = DewPoint::compute(thermo, zVn, P, Tb);
        if (!dew.converged || !(dew.T >= Tb - 1.0e-6))
            throw std::runtime_error("its dew point did not converge");
        const scalar HF = feedEnthalpy(st, 1.0, T, Pfeed, z, thermo, h);
        const scalar HL = h.hLat(z, Tb, P);            // C765: at the receiving stage's P
        scalar HV = h.hVat(zV, dew.T, P);                 // extensive: sV mol of vapour
        if (sN > 0.0)
        {
            sVector zNn = zN;
            for (auto& v : zNn) v /= sN;
            HV += sN * h.hLat(zNn, dew.T, P);             // what cannot vaporise, as liquid
        }
        if (!(HV - HL > 0.0))
            throw std::runtime_error("its saturated vapour is not above its"
                                     " saturated liquid on this surface");
        fq.q         = (HV - HF) / (HV - HL);
        fq.enthalpic = true;
        fq.Tbubble   = Tb;
        fq.Tdew      = dew.T;
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        fq.q        = 1.0 - st.vf;
        fq.fellBack = true;
        fq.why      = e.what();
    }
    return fq;
}

//  The words that say which q a feed got: the stream's resolved liquid
//  fraction, or its enthalpy.  One sentence for the refusals and the banner.
std::string feedQualityOrigin(const FeedThermalState& st, const CmoFeedQuality& fq)
{
    std::ostringstream os;
    os.setf(std::ios::fixed);
    if (fq.enthalpic)
        os << std::setprecision(2) << "the enthalpic q = (H_V,sat - H_F)/"
              "(H_V,sat - H_L,sat): saturated liquid at its bubble point "
           << fq.Tbubble << " K, saturated vapour at its dew point "
           << fq.Tdew << " K";
    else if (st.split)
        os << "its resolved liquid fraction, the feed being two-phase";
    else
        os << "1 - vf: the enthalpic q could not be formed (" << fq.why << ")";
    return os.str();
}

//  Said once per column feed per process: a q that is not 1 - vf, and a
//  fall-back to 1 - vf, are both facts the CMO profile is built on.
void announceFeedQuality(const std::string& unit, const std::string& feed,
                         const FeedThermalState& st, const CmoFeedQuality& fq,
                         scalar T, int verbosity)
{
    static std::mutex lock;
    static std::set<std::string> said;
    const scalar q0 = 1.0 - st.vf;
    const bool differs  = fq.enthalpic && std::abs(fq.q - q0) > 1.0e-4;
    if (!differs && !fq.fellBack) return;
    {
        std::lock_guard<std::mutex> g(lock);
        if (!said.insert(unit + "|" + feed).second) return;
    }
    std::ostringstream os;
    os.setf(std::ios::fixed);
    if (fq.fellBack)
    {
        os << "distillationColumn '" << unit << "' feed '" << feed << "': the"
              " CMO feed quality is 1 - vf = " << std::setprecision(4) << q0
           << " because the enthalpic q could not be formed (" << fq.why
           << "); a single-phase feed away from saturation is then treated as"
              " saturated by the CMO profile.";
        AdvisoryLog::instance().add("model", "warning",
                                    "distillationColumn feed quality", os.str());
        if (verbosity >= 1) std::cout << "  [column] " << os.str() << "\n";
        return;
    }
    if (verbosity < 1) return;
    std::cout << "  [column] " << unit << " feed '" << feed << "': CMO q = "
              << std::fixed << std::setprecision(4) << fq.q << " from its"
                 " enthalpy at " << std::setprecision(2) << T << " K, "
              << feedQualityOrigin(st, fq) << "; 1 - vf = "
              << std::setprecision(4) << q0 << ".  "
              << (fq.q > 1.0 ? "A subcooled liquid condenses vapour on the"
                               " feed stage: V' = V + (q - 1) F."
                             : fq.q < 0.0
                               ? "A superheated vapour evaporates liquid on"
                                 " the feed stage: L' = L + q F < L."
                               : "Under CMO, L' = L + q F, V' = V - (1 - q) F.")
              << std::defaultfloat << "\n";
}

//  The refusal.  A `feedQuality` that disagrees with the stream is not a
//  parameter the engine may prefer one way or the other: the case says two
//  things and only its author knows which is true.
//
//  The message names BOTH numbers and BOTH remedies with the values filled in,
//  deliberately.  Eleven shipped tutorials reached a converged answer through
//  this contradiction, so anyone holding a case of their own is likely to meet
//  this refusal cold -- and a refusal that states a rule without stating the
//  edit is the shape invariant I5 exists to stop.
void refuseContradictoryFeedQuality(const DictPtr&     operDict,
                                    const DictPtr&     feedDict,
                                    const FeedThermalState& st,
                                    const CmoFeedQuality&   fq,
                                    scalar             T,
                                    const std::string& unitName)
{
    if (!operDict->found("feedQuality")) return;

    //  THE q THE COLUMN USES (C169 item 4): the enthalpic q of a single-phase
    //  feed, the liquid fraction of a two-phase one.  Compared against 1 - vf
    //  this refusal called the textbook q of a subcooled feed a contradiction.
    const scalar qDecl = operDict->lookupScalar("feedQuality");
    const scalar qRes  = fq.q;
    if (std::abs(qDecl - qRes) <= 1.0e-3) return;

    const std::string sName =
        feedDict->lookupWordOrDefault("streamName", "the feed");
    std::ostringstream os;
    os.setf(std::ios::fixed);
    os << std::setprecision(6);
    os << "DistillationColumn '" << unitName << "': operation.feedQuality = "
       << qDecl << " contradicts the feed stream '" << sName << "', whose"
          " thermal state at T = " << T << " K is vapour fraction " << st.vf
       << " (" << st.origin << ")  =>  q = " << qRes << " ("
       << feedQualityOrigin(st, fq) << ").\n"
          "  A feed's thermal state lives in the STREAM, not in the column --"
          " so this case says two different things and the engine will not"
          " choose between them.  Pick the one that is TRUE of your feed:\n"
          "    * the stream is right  -> DELETE `feedQuality` from the unit's"
          " `operation {}` block; the column will use q = " << qRes << ".\n"
          "    * the dict is right    -> set the feed stream's state file so it"
          " says so: ";
    //  THE STREAM-SIDE REMEDY NAMES A LINE THE READER WILL ACCEPT (2026-10-03).
    //  It used to say `vaporFraction <1-q>;`, which on a mixture beside T and
    //  P is the over-specification the reader now refuses -- a remedy that
    //  creates the next refusal is advice that creates the bug.  A saturated
    //  liquid or vapour feed is the `phase` pin; a two-phase quality is the
    //  (T, P) that gives it, which this engine does not solve from q.
    const scalar vfDecl = 1.0 - qDecl;
    if (std::abs(qDecl - 1.0) <= 1.0e-9)
        os << "`phase liquid;` (a declared saturated-liquid feed, R-E2) at its"
              " bubble point -- q = 1 IS a saturated liquid; a colder one has"
              " q > 1";
    else if (std::abs(qDecl) <= 1.0e-9)
        os << "`phase gas;` (a declared vapour feed, R-E2) at its dew point --"
              " q = 0 IS a saturated vapour; a hotter one has q < 0";
    else if (qDecl > 1.0 || qDecl < 0.0)
        os << "a T at which its own enthalpy gives q = " << qDecl
           << " (q > 1 a subcooled liquid, q < 0 a superheated vapour; the"
              " engine does not solve T from a declared q)";
    else
        os << "a T and P at which its own equilibrium gives vapour fraction "
           << vfDecl << " (a mixture's (T, P) fix its split, so"
              " `vaporFraction` beside them is refused as over-specified; the"
              " engine does not solve T from a declared quality)";
    os << " -- at " << T << " K it is not so.\n"
          "  Deleting the key is the recommended fix: it leaves ONE home for"
          " the feed's thermal state and this contradiction cannot recur.";
    throw std::runtime_error(os.str());
}

} // namespace columnInternal
} // namespace Choupo
