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

#include "Extractor.H"
#include "ExtractionShortcut.H"
#include "unitOperations/flash/IsothermalFlash.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <limits>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {

// One theoretical stage = one liquid-liquid equilibrium.  We hand the
// two streams arriving at the stage (as COMPONENT-MOLAR vectors) to the
// shared Gibbs-min LL flash and read back the two equilibrium phase
// MOLAR vectors, with the solvent-rich phase labelled the "extract".
//
// The flash kernel is IsothermalFlash::solveCore --- called read-only;
// the Extractor never re-implements the equilibrium split.
namespace {

struct StageSplit
{
    sVector extractMol;     // solvent-rich phase, component molar flows
    sVector raffinateMol;   // feed-rich phase,    component molar flows
    sVector xExtract;       // extract mole fractions  (Sigma = 1)
    sVector xRaffinate;     // raffinate mole fractions
    bool    split = false;  // true if a genuine two-phase split was found
    //  The flash could not answer this stage: the stability test proved the
    //  stage's mixture splits and no split was found (IsothermalFlash.cpp,
    //  the LL branch).  The stage is NOT "one liquid" then, and the caller
    //  refuses rather than send the whole inlet down as raffinate.
    bool        failed = false;
    std::string why;
    sVector     K;      // x_beta / x_alpha of the split: the next sweep's warm start
};

// Sum two component-molar vectors.
sVector addMol(const sVector& a, const sVector& b)
{
    sVector r(a.size(), 0.0);
    for (std::size_t i = 0; i < a.size(); ++i) r[i] = a[i] + b[i];
    return r;
}

scalar totalOf(const sVector& m)
{
    scalar s = 0.0;
    for (auto v : m) s += v;
    return s;
}

// Equilibrate ONE stage.  `inMol` is the combined component-molar feed to
// the stage (raffinate-from-above + extract-from-below).  `iSolvent` is
// the index of the species that defines the extract phase (the phase with
// the higher mole fraction of it is the extract).
//  C550 S0: the stage flashes of one solve, counted (printed at verbosity
//  >= 4 only, so default logs are unchanged).
struct StageFlashWork
{
    long calls = 0, warm = 0, warmIters = 0, coldIters = 0;
};
static StageFlashWork g_stageWork;

StageSplit equilibrateStage(const sVector& inMol,
                            std::size_t iSolvent,
                            scalar T, scalar P,
                            const ThermoPackage& thermo,
                            std::size_t alphaRich,
                            std::size_t betaRich,
                            const sVector& warmK = sVector{})
{
    const std::size_t n = thermo.n();
    StageSplit out;
    out.extractMol.assign(n, 0.0);
    out.raffinateMol.assign(n, 0.0);

    const scalar Ftot = totalOf(inMol);
    if (Ftot <= 0.0)
    {
        out.xExtract.assign(n, 0.0);
        out.xRaffinate.assign(n, 0.0);
        return out;
    }

    FlashInput in;
    in.F = Ftot;
    in.T = T;
    in.P = P;
    in.z.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) in.z[i] = inMol[i] / Ftot;

    FlashOptions opts;
    opts.phaseSet        = PhaseSet::LL;
    opts.verbosity       = 0;        // the stage flash stays quiet
    opts.llAlphaRichComp = alphaRich;
    opts.llBetaRichComp  = betaRich;
    opts.accelerator     = OuterAccelerator::DirectSubstitution;
    opts.llWarmK         = warmK;   // this stage's split on the previous sweep

    // READ-ONLY call into the shared LL-flash kernel (Gibbs minimisation).
    const FlashSolution sol =
        IsothermalFlash::solveCore(in, thermo, opts);
    ++g_stageWork.calls;
    if (sol.regime.find("from the previous answer") != std::string::npos)
    { ++g_stageWork.warm; g_stageWork.warmIters += sol.iterations; }
    else
        g_stageWork.coldIters += sol.iterations;

    // LL convention of solveCore:  beta = V_over_F is the fraction in
    // phase beta; x = phase alpha; y = phase beta;
    //   z_i = (1 - beta) x_alpha_i + beta x_beta_i.
    if (!sol.converged)
    {
        out.failed = true;
        out.why    = sol.regime;
        out.xRaffinate = in.z;
        out.xExtract.assign(n, 0.0);
        return out;
    }

    const scalar beta = sol.V_over_F;
    const bool twoPhase =
        sol.converged && beta > 1.0e-6 && beta < 1.0 - 1.0e-6
        && sol.y.size() == n && sol.x.size() == n;

    if (!twoPhase)
    {
        // No split at this stage (the stability test found the stage's
        // mixture STABLE as one liquid): the whole inlet leaves as raffinate
        // (the feed-side phase) so the cascade mass balance stays exact.
        out.split        = false;
        out.raffinateMol = inMol;
        out.xRaffinate   = in.z;
        out.xExtract.assign(n, 0.0);
        return out;
    }

    // Molar flows of the two phases.
    sVector alphaMol(n, 0.0), betaMol(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        alphaMol[i] = Ftot * (1.0 - beta) * sol.x[i];
        betaMol[i]  = Ftot *        beta  * sol.y[i];
    }

    // The EXTRACT is the phase richer in the solvent species.
    const bool alphaIsExtract =
        (iSolvent < n) ? (sol.x[iSolvent] >= sol.y[iSolvent]) : false;

    if (alphaIsExtract)
    {
        out.extractMol   = alphaMol;  out.xExtract   = sol.x;
        out.raffinateMol = betaMol;   out.xRaffinate = sol.y;
    }
    else
    {
        out.extractMol   = betaMol;   out.xExtract   = sol.y;
        out.raffinateMol = alphaMol;  out.xRaffinate = sol.x;
    }
    out.split = true;
    out.K.assign(n, 1.0);
    for (std::size_t i = 0; i < n; ++i)
        if (sol.x[i] > 0.0) out.K[i] = sol.y[i] / sol.x[i];
    return out;
}

} // namespace

//  ---- THE INTERIOR THE CASE DECLARED, OR THE ONE THE UNIT INVENTS --------
//
//  The cascade's unknowns ARE its stage profile: the extract and raffinate
//  leaving every stage.  Until today this class wrote them in code -- "every
//  stage's extract = the fresh solvent, every stage's raffinate = the feed" --
//  and said nothing about it.  The seed is honest (it is built from the
//  streams the case declares, never from a universal constant) and it is the
//  2026-05-30 rule's other half that was missing: a solver aid is the
//  student's to own, and the solver announces what it does to converge.  So
//  the seed is now DECLARABLE -- a `stageProfile` block in
//  `0/internalStates/<SECTOR>/<unit>`, in the very grammar `converged/`
//  writes -- and BOTH routes speak.
//
//  A DECLARED PROFILE THAT DOES NOT SATISFY THE BALANCES IS A SEED, NOT AN
//  ANSWER.  Nothing here checks the profile against the stage equilibria --
//  the sweeps do that, and they move off any profile that is wrong.  What IS
//  checked is that the declaration describes THIS cascade: the stage count,
//  the component set, and that every number is a number.

void Extractor::seedCascade(const sVector&        feedMol,
                            const sVector&        solvMol,
                            int                   N,
                            std::vector<sVector>& Emol,
                            std::vector<sVector>& Rmol)
{
    for (int j = 0; j < N; ++j) { Emol[j] = solvMol; Rmol[j] = feedMol; }
}

UnitProfile Extractor::renderCascade(const std::vector<sVector>& Emol,
                                     const std::vector<sVector>& Rmol,
                                     const std::vector<sVector>& xE,
                                     const std::vector<sVector>& xR,
                                     const ThermoPackage&        thermo)
{
    const std::size_t n = thermo.n();
    const int         N = static_cast<int>(Emol.size());

    UnitProfile prof;
    prof.xAxis = "stage";
    std::vector<scalar> stageAxis(N), Eflow(N), Rflow(N);
    std::vector<std::vector<scalar>> xEcol(n, std::vector<scalar>(N, 0.0));
    std::vector<std::vector<scalar>> xRcol(n, std::vector<scalar>(N, 0.0));
    for (int j = 0; j < N; ++j)
    {
        stageAxis[j] = static_cast<scalar>(j + 1);
        Eflow[j]     = totalOf(Emol[j]);
        Rflow[j]     = totalOf(Rmol[j]);
        for (std::size_t i = 0; i < n; ++i)
        {
            xEcol[i][j] = (j < static_cast<int>(xE.size()) && xE[j].size() == n) ? xE[j][i] : 0.0;
            xRcol[i][j] = (j < static_cast<int>(xR.size()) && xR[j].size() == n) ? xR[j][i] : 0.0;
        }
    }
    prof.columns["stage"]      = stageAxis;
    prof.columns["F_extract"]  = Eflow;
    prof.columns["F_raffinate"]= Rflow;
    for (std::size_t i = 0; i < n; ++i)
    {
        const std::string& nm = thermo.comp(i).name();
        prof.columns["xE_" + nm] = xEcol[i];
        prof.columns["xR_" + nm] = xRcol[i];
    }
    return prof;
}

bool Extractor::seedFromDeclaredInterior(int                   N,
                                         const ThermoPackage&  thermo,
                                         const sVector&        feedMol,
                                         const sVector&        solvMol,
                                         std::vector<sVector>& Emol,
                                         std::vector<sVector>& Rmol,
                                         int                   verbosity) const
{
    const UnitProfile* p = declaredInterior("stageProfile");
    if (!p)
    {
        seedCascade(feedMol, solvMol, N, Emol, Rmol);
        if (verbosity >= 2)
            std::cout << "  [seed] interior seeded by the unit: the fresh"
                         " solvent as every stage's extract, the feed as every"
                         " stage's raffinate -- declare a stageProfile block in"
                         " 0/internalStates/<SECTOR>/<unit> to own it\n";
        return false;
    }

    const std::size_t n  = thermo.n();
    const std::size_t Nu = static_cast<std::size_t>(N);
    auto refuse = [&](const std::string& why) {
        throw std::runtime_error(
            "Extractor: the stageProfile block declared in"
            " 0/internalStates/<SECTOR>/<unit> does not describe this cascade -- "
            + why + ".  A declared interior is read as this unit's starting"
              " state; it must carry `stage`, `F_extract`, `F_raffinate` and one"
              " `xE_<component>` and `xR_<component>` column per component of the"
              " case, all of length `stages`."
              "  Re-copy the file from converged/internalStates/<SECTOR>/<unit>"
              " after a run of THIS case, run bin/choupo-init0 to materialise the"
              " unit's own seed, or delete it and let the unit seed itself.");
    };

    if (p->xAxis != "stage")
        refuse("its xAxis is `" + p->xAxis + "`, not `stage`");

    auto column = [&](const std::string& name) -> const sVector& {
        auto it = p->columns.find(name);
        if (it == p->columns.end())
            refuse("it carries no `" + name + "` column");
        return it->second;
    };

    const sVector& stageCol = column("stage");
    if (stageCol.size() != Nu)
        refuse("it carries " + std::to_string(stageCol.size())
               + " stages and this cascade declares stages "
               + std::to_string(N));

    const sVector& Ecol = column("F_extract");
    const sVector& Rcol = column("F_raffinate");
    if (Ecol.size() != Nu)
        refuse("its `F_extract` column has " + std::to_string(Ecol.size())
               + " values for " + std::to_string(N) + " stages");
    if (Rcol.size() != Nu)
        refuse("its `F_raffinate` column has " + std::to_string(Rcol.size())
               + " values for " + std::to_string(N) + " stages");

    //  THE COMPONENT SET IS THE CASE'S, both ways -- the column's rule, and
    //  for the same reason.  A missing component seeds a composition that is
    //  not one; an extra component is a profile written for a different case,
    //  and reading it silently would be name identity between two unrelated
    //  systems.
    std::vector<const sVector*> eCol(n, nullptr), rCol(n, nullptr);
    for (std::size_t i = 0; i < n; ++i)
    {
        eCol[i] = &column("xE_" + thermo.comp(i).name());
        rCol[i] = &column("xR_" + thermo.comp(i).name());
    }
    for (const auto& [cname, vals] : p->columns)
    {
        (void)vals;
        if (cname.rfind("xE_", 0) != 0 && cname.rfind("xR_", 0) != 0) continue;
        const std::string comp = cname.substr(3);
        bool known = false;
        for (std::size_t i = 0; i < n; ++i)
            if (thermo.comp(i).name() == comp) { known = true; break; }
        if (!known)
            refuse("it carries a column `" + cname + "` and this case has no"
                   " component `" + comp + "`");
    }
    for (std::size_t i = 0; i < n; ++i)
    {
        if (eCol[i]->size() != Nu)
            refuse("its `xE_" + thermo.comp(i).name() + "` column has "
                   + std::to_string(eCol[i]->size()) + " values for "
                   + std::to_string(N) + " stages");
        if (rCol[i]->size() != Nu)
            refuse("its `xR_" + thermo.comp(i).name() + "` column has "
                   + std::to_string(rCol[i]->size()) + " values for "
                   + std::to_string(N) + " stages");
    }

    //  EVERY VALUE FINITE, AND NO NEGATIVE FLOW.  A `nan` in a state file is
    //  a fact about the run that produced it, and seeding a cascade with one
    //  guarantees a stage flash that reads like a modelling failure; a
    //  negative molar flow is not a state at all.
    auto finite = [&](const sVector& v, const std::string& what) {
        for (std::size_t j = 0; j < v.size(); ++j)
            if (!std::isfinite(v[j]))
                refuse("its `" + what + "` column holds a non-finite value at"
                       " stage " + std::to_string(j + 1));
    };
    finite(Ecol, "F_extract");
    finite(Rcol, "F_raffinate");
    for (std::size_t i = 0; i < n; ++i)
    {
        finite(*eCol[i], "xE_" + thermo.comp(i).name());
        finite(*rCol[i], "xR_" + thermo.comp(i).name());
    }
    for (std::size_t j = 0; j < Nu; ++j)
    {
        if (Ecol[j] < 0.0)
            refuse("its `F_extract` at stage " + std::to_string(j + 1)
                   + " is negative");
        if (Rcol[j] < 0.0)
            refuse("its `F_raffinate` at stage " + std::to_string(j + 1)
                   + " is negative");
    }

    //  A PHASE WITH NO DECLARED COMPOSITION STARTS EMPTY, AND IT IS SAID.
    //  The writer emits exactly that for a stage where the LL flash found no
    //  split -- the extract columns are zero there while the flow column is
    //  not -- so refusing it would refuse this module's own output, which is
    //  the bug in both.  What must not happen is that the flow is kept and
    //  the composition invented; the phase is seeded empty and counted.
    std::size_t noE = 0, noR = 0;
    scalar worst = 0.0;
    std::size_t worstStage = 0;
    for (std::size_t j = 0; j < Nu; ++j)
    {
        scalar sE = 0.0, sR = 0.0;
        for (std::size_t i = 0; i < n; ++i) { sE += (*eCol[i])[j]; sR += (*rCol[i])[j]; }
        for (auto s : { sE, sR })
            if (s > 0.0 && std::abs(s - 1.0) > worst)
            { worst = std::abs(s - 1.0); worstStage = j + 1; }

        for (std::size_t i = 0; i < n; ++i)
        {
            Emol[j][i] = (sE > 0.0) ? Ecol[j] * (*eCol[i])[j] / sE : 0.0;
            Rmol[j][i] = (sR > 0.0) ? Rcol[j] * (*rCol[i])[j] / sR : 0.0;
        }
        if (sE <= 0.0) ++noE;
        if (sR <= 0.0) ++noR;
    }

    if (verbosity >= 2)
    {
        std::cout << "  [seed] interior read from 0/ (stageProfile): " << N
                  << " stages, extract F " << std::scientific
                  << std::setprecision(4) << Ecol.front() << " .. "
                  << Ecol.back() << " kmol/s -- a declared profile is a SEED,"
                     " not an answer: the balances still decide\n"
                  << std::defaultfloat;
        if (worst > 1.0e-9)
            std::cout << "  [seed] the declared mole fractions do not sum to 1"
                         " (worst " << worst << " at stage " << worstStage
                      << ") -- normalised on read\n";
        if (noE || noR)
            std::cout << "  [seed] " << noE << " stage(s) declare no extract"
                         " composition and " << noR << " no raffinate"
                         " composition (the phase did not split there) --"
                         " that phase starts empty\n";
    }
    return true;
}

std::map<std::string, UnitProfile>
Extractor::seedInterior(const DictPtr&                    unitDict,
                        const std::vector<ProcessStream>& inputs,
                        const ThermoPackage&              thermo) const
{
    if (inputs.size() != 2)
        throw std::runtime_error("Extractor: expected exactly 2 input streams"
            " (feed + solvent); got " + std::to_string(inputs.size()));

    const std::size_t n = thermo.n();
    auto molOf = [&](const ProcessStream& s) {
        sVector m(n, 0.0);
        for (std::size_t i = 0; i < n && i < s.z.size(); ++i) m[i] = s.F * s.z[i];
        return m;
    };
    const sVector feedMol = molOf(inputs[0]);
    const sVector solvMol = molOf(inputs[1]);

    const int N = unitDict->subDict("operation")->lookupCount("stages");
    if (N < 1) throw std::runtime_error("Extractor: `stages` must be >= 1");

    std::vector<sVector> Emol(N, sVector(n, 0.0)), Rmol(N, sVector(n, 0.0));
    seedCascade(feedMol, solvMol, N, Emol, Rmol);

    //  The compositions of the seed are the compositions of the two streams
    //  it is made of -- normalised, because a `stageProfile` carries mole
    //  fractions and the reader divides by their sum.
    auto fractions = [&](const sVector& mol) {
        sVector x(n, 0.0);
        const scalar F = totalOf(mol);
        if (F > 0.0) for (std::size_t i = 0; i < n; ++i) x[i] = mol[i] / F;
        return x;
    };
    const std::vector<sVector> xE(N, fractions(solvMol));
    const std::vector<sVector> xR(N, fractions(feedMol));

    return { { "stageProfile", renderCascade(Emol, Rmol, xE, xR, thermo) } };
}

int Extractor::solve(const DictPtr& dict,
                     const ThermoPackage& thermo,
                     int verbosity)
{
    g_stageWork = StageFlashWork();     // C550 S0
    // ---- Two inputs: feed (stage 1) + fresh solvent (stage N) ----------
    auto ins = dict->lookupDictList("inputStreams");
    if (ins.size() != 2)
        throw std::runtime_error("Extractor: expected exactly 2 input streams"
            " (feed + solvent); got " + std::to_string(ins.size())
            + ".  Declare in flowsheetDict as  inputs (feedName solventName );");

    const std::size_t n = thermo.n();

    auto readStream = [&](const DictPtr& sd, sVector& mol,
                          scalar& T, scalar& P)
    {
        const scalar F = sd->lookupScalar("F", Dims::molarFlow);
        T = sd->lookupScalar("T", Dims::temperature);
        P = sd->lookupScalar("P", Dims::pressure);
        sVector z(n, 0.0);
        auto cd = sd->subDict("composition");
        scalar s = 0.0;
        for (const auto& k : cd->keys()) z[thermo.indexOf(k)] = cd->lookupScalar(k);
        for (auto v : z) s += v;
        if (s > 0.0) for (auto& v : z) v /= s;
        mol.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) mol[i] = F * z[i];
    };

    sVector feedMol(n, 0.0), solvMol(n, 0.0);
    scalar T_feed = 0, P_feed = 0, T_solv = 0, P_solv = 0;
    readStream(ins[0], feedMol, T_feed, P_feed);
    readStream(ins[1], solvMol, T_solv, P_solv);

    const scalar F_feed = totalOf(feedMol);
    const scalar F_solv = totalOf(solvMol);
    if (F_feed <= 0.0) throw std::runtime_error("Extractor: feed F must be > 0");
    if (F_solv <= 0.0) throw std::runtime_error("Extractor: solvent F must be > 0");

    // ---- BOTH INLETS MUST BE LIQUIDS (C188 item 5, slice D) -------------
    //  The cascade equilibrates liquid against liquid; the inlet's phase was
    //  never read, so a vapour fed to either port entered the stage balances
    //  as if it were a liquid, at exit 0.  The rule is this unit's DECLARED
    //  acceptance (`Extractor::acceptance()` below); an authored inlet was
    //  judged before the first unit ran, a produced one is judged here.
    {
        const std::string locus = "extractor '"
            + (dict->name().empty() ? type() : dict->name()) + "'";
        auto asFraction = [&](const sVector& mol, scalar F)
        {
            sVector z(mol);
            for (auto& v : z) v /= F;
            return z;
        };
        checkAcceptance(*this, acceptanceInletOf(ins[0],
                        asFraction(feedMol, F_feed), thermo, locus,
                        acceptance(), 0), thermo, locus);
        checkAcceptance(*this, acceptanceInletOf(ins[1],
                        asFraction(solvMol, F_solv), thermo, locus,
                        acceptance(), 1), thermo, locus);
    }

    // ---- Operation block ----------------------------------------------
    auto oper = dict->subDict("operation");
    const int N = oper->lookupCount("stages");
    if (N < 1) throw std::runtime_error("Extractor: `stages` must be >= 1");

    // One isothermal temperature for the whole column (LLE is weakly
    // enthalpic --- the energy balance is intentionally out of scope).
    // Default: the feed temperature; overridable with `temperature`.
    scalar T = oper->found("temperature")
                 ? oper->lookupScalar("temperature", Dims::temperature)
                 : T_feed;
    const scalar P = P_feed;

    // ---- The two liquid phases + the solvent / split species -----------
    auto liqs = thermo.phasesOfType("liquid");
    if (liqs.size() < 2)
        throw std::runtime_error("Extractor: LL extraction needs >= 2 liquid "
            "phases in the thermoPackage (got " + std::to_string(liqs.size())
            + ").  Declare two `liquid` phases (extract + raffinate).");

    // The species that DEFINES the extract phase: by default the solvent
    // stream's dominant component; overridable with `solvent <name>;` in
    // the operation block.  Also seeds the LL flash's alpha/beta bias so
    // the Gibbs-min starts in the right basin.
    std::size_t iSolvent = n;
    if (oper->found("solvent"))
        iSolvent = thermo.indexOf(oper->lookupWord("solvent"));
    else
    {
        scalar best = -1.0;
        for (std::size_t i = 0; i < n; ++i)
            if (solvMol[i] > best) { best = solvMol[i]; iSolvent = i; }
    }
    // The feed's dominant carrier defines the raffinate-rich bias.
    std::size_t iCarrier = n;
    {
        scalar best = -1.0;
        for (std::size_t i = 0; i < n; ++i)
            if (feedMol[i] > best) { best = feedMol[i]; iCarrier = i; }
    }
    if (iCarrier == iSolvent)
        for (std::size_t i = 0; i < n; ++i)
            if (i != iSolvent) { iCarrier = i; break; }

    // ---- Cascade unknowns ----------------------------------------------
    //   Rmol[j] = raffinate leaving stage j  (flows toward stage N)
    //   Emol[j] = extract   leaving stage j  (flows toward stage 1)
    //   Inlets to stage j:  raffinate from j-1 (feed at j=0) and
    //                       extract   from j+1 (solvent at j=N+1).
    std::vector<sVector> Rmol(N, sVector(n, 0.0));
    std::vector<sVector> Emol(N, sVector(n, 0.0));
    std::vector<sVector> xR(N, sVector(n, 0.0));
    std::vector<sVector> xE(N, sVector(n, 0.0));

    // Where the cascade starts: the interior the CASE declared, or the seed
    // this unit invents (every stage's extract = the fresh solvent, every
    // stage's raffinate = the feed -- honest, topology-propagated).  Both
    // routes announce; a declaration that does not describe this cascade
    // refuses by name.
    seedFromDeclaredInterior(N, thermo, feedMol, solvMol, Emol, Rmol, verbosity);

    const int    maxIt = 800;
    const scalar relax = 0.5;
    // The cascade is judged on its OVERALL MASS CLOSURE --- the only
    // physically meaningful convergence metric here.  Each per-stage
    // Gibbs-min flash (Nelder-Mead, then a Newton on equal activities) splits its
    // inlet exactly, but under-relaxed Gauss-Seidel leaves a small
    // inter-stage imbalance that the sweeps grind down; the per-step
    // |Delta F| residual limit-cycles on the flash-noise floor and is a
    // poor proxy, so we stop when the column balance closes (or stalls).
    //
    // 1e-8, NOT the 1e-4 it was (DEV.md 4c C123, finding 4).  1e-4 was
    // the Nelder-Mead noise floor; the stage flash now finishes on a Newton
    // to equal activities (llSplit::polishEqualActivity), so the floor is
    // gone -- and what 1e-4 cost was the FIRST LAW: an isothermal cascade
    // with no excess-enthalpy model has H(out) = H(in) exactly once its
    // material closes, so the plant boundary residual was the tolerated
    // imbalance priced at the formation datum (extract01 -0.88 kW,
    // extract02 -1.03 kW at closures of 7.2e-5 and 5.4e-5; both 1e-4 kW
    // at 1e-8).
    const scalar throughput = F_feed + F_solv;
    const scalar closeTol   = 1.0e-8;                // relative mass-closure target
    const int    stallLimit = 60;                    // sweeps without closure improvement
    int    iters       = 0;
    scalar dMax        = 0.0;
    int    splitStages = 0;
    std::vector<int> oneLiquidStages;      // last sweep: stages that did not split
    //  Each stage's split on the previous sweep, handed to its flash as a
    //  warm start (FlashOptions::llWarmK): the flash accepts it only when
    //  both liquids it reaches are stable, so it changes the cost of a sweep
    //  and never its answer.
    std::vector<sVector> warmK(N);
    scalar bestClose   = std::numeric_limits<scalar>::infinity();
    int    stall       = 0;
    bool   converged   = false;

    auto columnClosure = [&]() -> scalar
    {
        const scalar fOut = totalOf(Emol[0]) + totalOf(Rmol[N - 1]);
        return std::abs(throughput - fOut) / std::max<scalar>(throughput, 1.0e-30);
    };

    for (iters = 0; iters < maxIt; ++iters)
    {
        dMax        = 0.0;
        splitStages = 0;
        oneLiquidStages.clear();

        // Gauss-Seidel sweep, stage 1 -> N (uses freshest neighbours).
        for (int j = 0; j < N; ++j)
        {
            const sVector& raffFromAbove = (j == 0)     ? feedMol : Rmol[j - 1];
            const sVector& extrFromBelow = (j == N - 1) ? solvMol : Emol[j + 1];
            const sVector  inMol         = addMol(raffFromAbove, extrFromBelow);

            const StageSplit ss = equilibrateStage(
                inMol, iSolvent, T, P, thermo, iSolvent, iCarrier, warmK[j]);
            warmK[j] = ss.split ? ss.K : sVector{};
            if (ss.failed)
            {
                std::ostringstream m;
                m << "Extractor: stage " << (j + 1) << " of " << N
                  << " (sweep " << (iters + 1) << ") has no answer -- " << ss.why
                  << ".\n  The stage's mixture:";
                const scalar Fst = totalOf(inMol);
                for (std::size_t i = 0; i < n; ++i)
                    m << "  " << thermo.comp(i).name() << " "
                      << std::setprecision(4) << (Fst > 0.0 ? inMol[i] / Fst : 0.0);
                m << "\n  A stage the flash cannot split is not a stage that"
                     " does not split, so the cascade is not published.";
                throw std::runtime_error(m.str());
            }
            if (ss.split) ++splitStages; else oneLiquidStages.push_back(j + 1);

            // Under-relaxed update of the two leaving streams.
            for (std::size_t i = 0; i < n; ++i)
            {
                const scalar newR = (1.0 - relax) * Rmol[j][i] + relax * ss.raffinateMol[i];
                const scalar newE = (1.0 - relax) * Emol[j][i] + relax * ss.extractMol[i];
                dMax = std::max(dMax, std::abs(newR - Rmol[j][i]));
                dMax = std::max(dMax, std::abs(newE - Emol[j][i]));
                Rmol[j][i] = newR;
                Emol[j][i] = newE;
            }
            xR[j] = ss.xRaffinate;
            xE[j] = ss.xExtract;
        }

        const scalar close = columnClosure();
        recordResidual(close);

        // Converged: the column mass balance closes to the target.
        if (close < closeTol) { ++iters; converged = true; break; }

        // Stall: closure has stopped improving --- the cascade is
        // limit-cycling on the per-stage flash noise floor; stop on the
        // best state, but only call it CONVERGED if the closure it
        // reached is acceptable (otherwise the `converged` KPI stays 0
        // and the report warns --- numerical honesty over a green light).
        //  (Multiplied, not subtracted: `bestClose` starts at infinity and
        //  inf - 1e-3 inf is NaN, which no closure is below -- so the best
        //  closure never moved, every sweep counted as a stall, and the
        //  "stall limit" was a silent 60-sweep cap.  DEV.md 4c C123, finding 4.)
        if (close < bestClose * (1.0 - 1.0e-3)) { bestClose = close; stall = 0; }
        else                                        { ++stall; }
        if (stall >= stallLimit)
        { ++iters; converged = (close < 10.0 * closeTol); break; }
    }

    // ---- Outlet streams ------------------------------------------------
    //   Extract   leaves stage 1     (top product, solvent-rich)
    //   Raffinate leaves stage N     (bottom product, feed-derived)
    const sVector extractMol   = Emol[0];
    const sVector raffinateMol = Rmol[N - 1];
    const scalar  F_extract    = totalOf(extractMol);
    const scalar  F_raffinate  = totalOf(raffinateMol);

    sVector zExtract(n, 0.0), zRaffinate(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (F_extract   > 0.0) zExtract[i]   = extractMol[i]   / F_extract;
        if (F_raffinate > 0.0) zRaffinate[i] = raffinateMol[i] / F_raffinate;
    }

    // ---- Recovery + distribution per species ---------------------------
    //   recovery_i = fraction of species i (fed) that leaves in the
    //   EXTRACT product.  distribution_i = z_extract,i / z_raffinate,i.
    const sVector totalInMol = addMol(feedMol, solvMol);
    sVector recovery(n, 0.0), distribution(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (totalInMol[i] > 0.0) recovery[i] = extractMol[i] / totalInMol[i];
        if (zRaffinate[i] > 1.0e-12) distribution[i] = zExtract[i] / zRaffinate[i];
    }

    // ---- Mass-closure check (glass-box honesty) ------------------------
    const scalar F_in_total  = F_feed + F_solv;
    const scalar F_out_total = F_extract + F_raffinate;
    const scalar closure_err = std::abs(F_in_total - F_out_total)
                             / std::max<scalar>(F_in_total, 1.0e-30);

    produced_.clear();
    {
        ProcessStream ex; ex.name = "extract";
        ex.F = F_extract; ex.T = T; ex.P = P; ex.z = zExtract; ex.vf = 0.0;
        produced_.push_back(ex);
        ProcessStream rf; rf.name = "raffinate";
        rf.F = F_raffinate; rf.T = T; rf.P = P; rf.z = zRaffinate; rf.vf = 0.0;
        produced_.push_back(rf);
    }

    kpis_.clear();
    kpis_["stages"]        = static_cast<scalar>(N);
    kpis_["splitStages"]   = static_cast<scalar>(splitStages);
    kpis_["F_feed"]        = F_feed;
    kpis_["F_solvent"]     = F_solv;
    kpis_["F_extract"]     = F_extract;
    kpis_["F_raffinate"]   = F_raffinate;
    kpis_["solventToFeed"] = F_solv / F_feed;
    kpis_["massClosure"]   = closure_err;
    kpis_["iterations"]    = static_cast<scalar>(iters);
    kpis_["converged"]     = converged ? 1.0 : 0.0;
    kpis_["T"]             = T;
    kpis_["P"]             = P;
    // The SOLUTE is the species (other than the solvent and the feed
    // carrier) that is most enriched into the extract --- report it
    // by name plus a generic per-species breakdown.
    std::size_t iSolute = n; scalar bestRec = -1.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        if (i == iSolvent || i == iCarrier) continue;
        if (recovery[i] > bestRec) { bestRec = recovery[i]; iSolute = i; }
    }
    if (iSolute < n)
    {
        kpis_["soluteRecovery"]     = recovery[iSolute];
        kpis_["soluteDistribution"] = distribution[iSolute];
    }
    for (std::size_t i = 0; i < n; ++i)
    {
        if (totalInMol[i] <= 0.0) continue;
        const std::string& nm = thermo.comp(i).name();
        kpis_["recovery_" + nm]     = recovery[i];      // -> extract
        kpis_["distribution_" + nm] = distribution[i];  // z_E / z_R
    }

    // ---- Kremser-Souders-Brown shortcut: a CHECK beside the rigorous N ---
    //  Perry's 9th ed. Eq. (15-43) (Example 15-1) on the solute-free mole
    //  ratios, with K' = Y/X read from the stage equilibria THIS cascade
    //  solved at its two ends and E = sqrt(K'_1 K'_r) S'/F' (Perry's own
    //  geometric mean).  It is a straight-line, immiscible-solvent (case A)
    //  estimate -- partial miscibility (Perry's pseudo-solute cases B/C) is
    //  NOT applied -- so it is printed beside the rigorous count and decides
    //  nothing.  Not published when a stage did not split or a ratio is
    //  undefined, and it says why.
    scalar shortcutN = std::numeric_limits<scalar>::quiet_NaN();
    scalar shortcutE = shortcutN, shortcutK1 = shortcutN, shortcutKr = shortcutN;
    std::string shortcutWhy;
    if (iSolute < n && converged)
    {
        const scalar Fc = feedMol[iCarrier], Sx = solvMol[iSolvent];
        const bool ratiosOk = Fc > 0.0 && Sx > 0.0 && raffinateMol[iCarrier] > 0.0
            && xR[0][iCarrier] > 0.0 && xR[N - 1][iCarrier] > 0.0
            && xE[0][iSolvent] > 0.0 && xE[N - 1][iSolvent] > 0.0;
        if (splitStages != N)
            shortcutWhy = "not every stage split into two liquids";
        else if (!ratiosOk)
            shortcutWhy = "a carrier or extractant ratio is undefined";
        else
        {
            const auto Kp = [&](int j)
            {
                return (xE[j][iSolute] / xE[j][iSolvent])
                     / std::max<scalar>(xR[j][iSolute] / xR[j][iCarrier], 1.0e-300);
            };
            shortcutK1 = Kp(0);
            shortcutKr = Kp(N - 1);
            shortcutE  = std::sqrt(shortcutK1 * shortcutKr) * Sx / Fc;
            const scalar Xf = feedMol[iSolute] / Fc;
            const scalar Ys = solvMol[iSolute] / Sx;
            const scalar Xr = raffinateMol[iSolute] / raffinateMol[iCarrier];
            shortcutN = extractionShortcut::stages(Xf, Xr, Ys, shortcutKr, shortcutE);
            if (std::isnan(shortcutN))
                shortcutWhy = "the shortcut has no finite answer here (E or the "
                              "driving force is not positive)";
        }
        if (!std::isnan(shortcutN))
        {
            kpis_["N_shortcut"] = shortcutN;
            kpis_["E_shortcut"] = shortcutE;
            kpis_["Kp_feedEnd"] = shortcutK1;
            kpis_["Kp_raffinateEnd"] = shortcutKr;
        }
    }

    // ---- Height from a DECLARED HETS (a rating on the case's own number) --
    //  height = N x HETS.  The number is the case's and so is its source;
    //  Perry's Sec. 15 tabulates HETS by column type, and none is shipped.
    //  A stage here is a THEORETICAL stage, so no stage efficiency enters.
    scalar hetsHeight = std::numeric_limits<scalar>::quiet_NaN();
    scalar hetsDeclared = hetsHeight;
    std::string hetsSource;
    if (oper->found("hets"))
    {
        if (!oper->found("hetsSource") || oper->lookupWord("hetsSource").empty())
            throw std::runtime_error("Extractor: `hets` is declared without "
                "`hetsSource \"...\";` -- a height is only as good as the number"
                " behind it, so the number must say where it comes from"
                " (Perry's Sec. 15 tabulates HETS by column type; none is shipped).");
        hetsDeclared = oper->lookupScalar("hets", Dims::length);
        if (!(hetsDeclared > 0.0))
            throw std::runtime_error("Extractor: `hets` must be > 0");
        hetsSource = oper->lookupWord("hetsSource");
        hetsHeight = static_cast<scalar>(N) * hetsDeclared;
        kpis_["hets_m"]   = hetsDeclared;
        kpis_["height_m"] = hetsHeight;
    }
    else if (oper->found("hetsSource"))
        throw std::runtime_error("Extractor: `hetsSource` is declared without `hets`.");

    // ---- Stage profile -------------------------------------------------
    //  The same rendering `choupo-init0` writes for the SEED: one home, so
    //  what `converged/` publishes and what `0/` may declare are two
    //  spellings of one object.
    profile_ = renderCascade(Emol, Rmol, xE, xR, thermo);

    // ---- Report --------------------------------------------------------
    if (verbosity >= 4)
        std::cout << "[extractor] stage LL flashes: " << g_stageWork.calls
                  << " calls, " << g_stageWork.warm
                  << " accepted from the previous answer (" << g_stageWork.warmIters
                  << " iterations), the other " << (g_stageWork.calls - g_stageWork.warm)
                  << " solved in full (" << g_stageWork.coldIters
                  << " search evaluations; restart runs are not in this count)\n";
    if (verbosity >= 2)
    {
        scalar mFeed = 0.0, mSolv = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            mFeed += feedMol[i] * thermo.comp(i).MW();
            mSolv += solvMol[i] * thermo.comp(i).MW();
        }
        const scalar massRatio = (mFeed > 0.0) ? mSolv / mFeed : 0.0;
        std::cout << "\n=============  Liquid-Liquid Extraction (counter-current)  ===========\n"
                  << "  Stages:  N = " << N << "   (equilibrium stages, the count the case declares)\n"
                  << "  Feed     F = " << std::scientific << std::setprecision(4) << F_feed
                  << " kmol/s  (stage 1, " << std::fixed << std::setprecision(1) << T_feed << " K)\n"
                  << "  Solvent  F = " << std::scientific << std::setprecision(4) << F_solv
                  << " kmol/s  (stage " << N << ", " << std::fixed << std::setprecision(1) << T_solv << " K)\n"
                  << "  Solvent / feed = " << std::setprecision(2) << (F_solv / F_feed)
                  << " kmol/kmol (molar basis; " << massRatio << " kg/kg)"
                  << ",  T = " << std::setprecision(1) << T << " K,  P = "
                  << std::setprecision(3) << (P / 1.0e5) << " bar\n";
        std::cout << "  Extract  F = " << std::scientific << std::setprecision(4) << F_extract
                  << " kmol/s  (solvent-rich, leaves stage 1)\n"
                  << "  Raffinate F = " << std::scientific << std::setprecision(4) << F_raffinate
                  << " kmol/s  (feed-derived, leaves stage " << N << ")\n";
        std::cout << "  Cascade: " << iters << " sweeps, |Delta F| = "
                  << std::scientific << std::setprecision(3) << dMax
                  << ",  two-phase stages = " << splitStages << " / " << N << "\n";
        std::cout << "  Mass closure: in = " << std::scientific << std::setprecision(6) << F_in_total
                  << "  out = " << F_out_total << "  (rel.err " << closure_err << ")\n";
        if (iSolute < n)
            std::cout << "  Solute '" << thermo.comp(iSolute).name()
                      << "':  recovery to extract = " << std::fixed << std::setprecision(1)
                      << (100.0 * recovery[iSolute]) << " %"
                      << ",  distribution z_E/z_R = " << std::setprecision(3)
                      << distribution[iSolute] << "\n";
        std::cout << "  ------  per species  (recovery to extract)  ------\n";
        for (std::size_t i = 0; i < n; ++i)
        {
            if (totalInMol[i] <= 0.0) continue;
            std::cout << "    " << std::setw(10) << thermo.comp(i).name()
                      << "   z_extract = " << std::fixed << std::setprecision(4) << zExtract[i]
                      << "   z_raffinate = " << std::setprecision(4) << zRaffinate[i]
                      << "   recovery = " << std::setprecision(1) << (100.0 * recovery[i]) << " %\n";
        }
        if (!std::isnan(shortcutN))
            std::cout << "  Shortcut ESTIMATE of the stage number (Perry Eq. 15-43, case A, straight\n"
                         "  line, solute-free mole ratios, solvent and carrier taken as immiscible):  N = "
                      << std::fixed << std::setprecision(2) << shortcutN
                      << " from K'(feed end) = " << std::setprecision(4) << shortcutK1
                      << ", K'(raffinate end) = " << shortcutKr
                      << ", E = " << std::setprecision(3) << shortcutE << " (molar)"
                      << "   (rigorous N = " << N << ";  a check, not a design)\n";
        else if (!shortcutWhy.empty())
            std::cout << "  Shortcut check not published: " << shortcutWhy << ".\n";
        if (!std::isnan(hetsHeight))
            std::cout << "  Height = N x HETS = " << N << " x " << std::setprecision(3)
                      << hetsDeclared << " m = " << hetsHeight
                      << " m  [RATING on the case's own HETS; source: " << hetsSource << "]\n";
        std::cout << "  Assumptions: counter-current, N equilibrium stages, isothermal,\n"
                  << "               per-stage split via the shared Gibbs-min LL flash.\n"
                  << "======================================================================\n\n";
    }

    //  A CASCADE THAT DID NOT CONVERGE IS NOT AN ANSWER (DEV.md 4c C123,
    //  finding 4).  This used to be a warning with exit 0: a column that
    //  created or lost a quarter of its throughput was published, and
    //  `converged/` written, beside a `converged 0` KPI nobody reads.  The
    //  rule is the recycle's (a non-converged recycle exits 1 and writes no
    //  `converged/`) and the Mixer's posture on how: THROW with the
    //  diagnosis, because the flowsheet turns a non-zero return into a
    //  generic sentence and the detail would be lost where it is needed.
    if (!converged)
    {
        std::ostringstream m;
        m << "Extractor: the counter-current cascade did not converge -- after "
          << iters << " Gauss-Seidel sweeps its column mass balance is off by "
          << std::scientific << std::setprecision(3) << closure_err
          << " of the throughput (target " << closeTol << "; best reached "
          << bestClose << "), with " << splitStages << " of " << N
          << " stages two-phase on the last sweep";
        if (!oneLiquidStages.empty())
        {
            m << " (one liquid at stage";
            if (oneLiquidStages.size() > 1) m << "s";
            for (std::size_t k = 0; k < oneLiquidStages.size(); ++k)
                m << (k ? ", " : " ") << oneLiquidStages[k];
            m << ": the stability test found the mixture there STABLE, so all"
                 " of it went down as raffinate and no extract went up)";
        }
        m << ".\n"
             "  The cascade is NOT published: its outlets would not conserve"
             " the material fed to it.\n"
             "  What to check: that the feed + solvent mixture splits at all"
             " under this thermophysical system at " << std::fixed
          << std::setprecision(2) << T << " K (an isothermalFlash with phaseSet"
             " LL on the mixed inlets answers it); the solvent-to-feed ratio"
             " (a cascade fed outside the two-liquid region has no counter-"
             "current solution); or declare a stageProfile seed in"
             " 0/internalStates/<SECTOR>/<unit> nearer the answer.";
        throw std::runtime_error(m.str());
    }
    if (closure_err > 1.0e-4)
        std::cerr << "Warning: Extractor mass closure off by " << closure_err
                  << " (rel.) --- check the stage balances.\n";

    return 0;
}

//  WHAT THE EXTRACTOR ACCEPTS (DEV.md 4c C188 item 5, slice D): two liquids.
//  Every component is split between the extract and the raffinate by the
//  package's liquid-liquid equilibrium at the column's one temperature.
UnitAcceptance Extractor::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    UnitAcceptance::Port feed, solvent;
    feed.name = "feed";
    solvent.name = "solvent";
    for (auto* p : { &feed, &solvent })
    {
        p->phases.liquid = true;
        p->phases.vapour = false;
        p->phases.why = "The cascade equilibrates LIQUID against liquid on the"
            " package's liquid-liquid model, at one temperature and with no"
            " energy balance; a vapour fed to it would enter the stage balances"
            " as if it were a liquid.";
        p->phases.remedy = "condense or cool the stream so it arrives liquid"
            " (a `heater` or `phaseChanger`, or a higher pressure), or separate"
            " its vapour with a `flash` first.";
    }
    a.ports = { feed, solvent };
    a.models.sentence = "every component of both streams, split between the"
        " extract and the raffinate by the package's liquid-liquid equilibrium"
        " at the column's one temperature";
    return a;
}

} // namespace Choupo
