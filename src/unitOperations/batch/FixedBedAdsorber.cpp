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

#include "FixedBedAdsorber.H"
#include "BedTransportCorrelations.H"
#include "unitOperations/hydraulics/packedBed/ErgunEquation.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/RegistryRefusal.H"
#include "io/SolutionWriter.H"
#include "solver/ODE/ODEIntegrator.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/adsorbent/Adsorbent.H"
#include "thermo/adsorbent/AdsorbentRegistry.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

#include <cstring>
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

// Resolve an adsorbent by name (same fallback as batchAdsorber: choupoBatch
// does not pre-load the adsorbent catalogue at start-up, so when byName --
// including its case-local constant/adsorbents/ overlay -- cannot answer,
// load the standards catalogue explicitly, ANNOUNCED, then retry).
const Adsorbent& resolveAdsorbent(const std::string& name, int verbosity)
{
    namespace fs = std::filesystem;
    try
    {
        return AdsorbentRegistry::byName(name);
    }
    catch (const std::exception&)
    {
        fs::path dataRoot;
        if (const char* env = std::getenv("CHOUPO_HOME"))
            dataRoot = fs::path(env) / "data";
        else
        {
            fs::path p = fs::current_path();
            for (int up = 0; up < 8; ++up)
            {
                if (fs::exists(p / "data" / "standards" / "assets"))
                {
                    dataRoot = p / "data";
                    break;
                }
                if (!p.has_parent_path() || p == p.parent_path()) break;
                p = p.parent_path();
            }
        }
        if (dataRoot.empty()) throw;
        if (verbosity >= 2)
            std::cout << "  [fixedBedAdsorber] adsorbent catalogue loaded from "
                      << (dataRoot / "standards" / "assets").string()
                      << "\n";
        AdsorbentRegistry::loadFrom(dataRoot.string());
        return AdsorbentRegistry::byName(name);
    }
}

//  C375: the van Leer limited slope of a cell from its two one-sided
//  differences dm = c_j - c_{j-1}, dp = c_{j+1} - c_j:
//      s = 2 dm dp / (dm + dp)   when dm dp > 0,   0 otherwise
//  -- the harmonic mean of the two differences (twice it, as a slope times
//  dz), zero at an extremum.  |s| <= 2 min(|dm|, |dp|), so the face value
//  c_j + s/2 lies between c_j and c_{j+1}: no new extremum, no negative
//  concentration from non-negative cells.  In ratio form s = phi(r) dp with
//  r = dm/dp and phi(r) = (r + |r|)/(1 + |r|), the van Leer limiter.
inline scalar vanLeerSlope(scalar dm, scalar dp)
{
    const scalar p = dm * dp;
    return p > 0.0 ? 2.0 * p / (dm + dp) : 0.0;
}

} // anonymous namespace

void FixedBedAdsorber::initialise(const DictPtr&       unitDict,
                                  const ThermoPackage& thermo,
                                  const DictPtr&       /*reactionsDict*/)
{
    thermo_ = &thermo;
    const std::size_t n = thermo.n();
    compNames_.clear();
    compNames_.reserve(n);
    for (std::size_t i = 0; i < n; ++i)
        compNames_.push_back(thermo.comp(i).name());

    verbosity_ = thermoAnnounceLevel();
    if (unitDict->found("solver"))
    {
        auto solverDict = unitDict->subDict("solver");
        verbosity_ = static_cast<int>(
            solverDict->lookupScalarOrDefault("verbosity", verbosity_));
        rtol_             = solverDict->lookupScalarOrDefault("rtol", rtol_);
        samplingInterval_ = solverDict->lookupScalarOrDefault(
                                "samplingInterval", samplingInterval_);
        if (samplingInterval_ <= 0.0)
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': solver.samplingInterval must be > 0 s (it is the"
                " declared breakthrough-sampler resolution)");
        //  The stiff integrator: the 2(3) Rosenbrock pair (default) or the
        //  order-4 Rodas4 -- same Jacobian, same positivity guard.
        {
            const std::string m = solverDict->lookupWordOrDefault(
                                      "method", "rosenbrock23");
            if (m == "rosenbrock23")  method_ = "Rosenbrock23";
            else if (m == "rodas4")   method_ = "Rodas4";
            else
                throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                    + registryRefusal::message("solver.method", m,
                          {"rosenbrock23", "rodas4"}, "Accepted"));
        }
        //  The Jacobian structure the unit declares to Rosenbrock23 -- a
        //  solver aid, so the student may switch it off and compare.
        jacobianDeclared_ = solverDict->found("jacobian");
        jacobian_ = solverDict->lookupWordOrDefault("jacobian", jacobian_);
        if (jacobian_ != "blockTridiagonal" && jacobian_ != "dense")
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                + registryRefusal::message("solver.jacobian structure",
                      jacobian_, {"blockTridiagonal", "dense"}, "Accepted"));
    }

    auto opDict = unitDict->subDict("operation");

    // -----------------------------------------------------------------
    //  Declared mesh -- no silent default, no silent minimum.
    // -----------------------------------------------------------------
    if (!opDict->found("nCells"))
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.nCells is MISSING -- the axial mesh is the"
            " student's declared discretisation choice (no silent default)."
            "  Declare e.g. `nCells 100;` and do a mesh study (25/50/100/200)"
            " to see the convergence of the declared convection scheme.");
    const scalar nCellsRaw = opDict->lookupScalar("nCells");
    N_ = static_cast<std::size_t>(nCellsRaw + 0.5);
    if (nCellsRaw < 3.0 || std::abs(nCellsRaw - static_cast<scalar>(N_)) > 1e-9)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.nCells = " + std::to_string(nCellsRaw)
            + " -- must be an integer >= 3 (the Danckwerts inlet, interior"
            " and outlet stencils need three distinct cells).  Remedy:"
            " declare nCells 25 or more and refine.");

    // -----------------------------------------------------------------
    //  C375: the convection scheme of the face values, a declared modelling
    //  choice beside the mesh it acts on.  `upwind` (first order: adds
    //  v dz/2 to the dispersion, announced below) or `vanLeer` (MUSCL
    //  reconstruction with the van Leer limiter: second order where the
    //  profile is smooth, bounded at fronts; the stated default, said so).
    // -----------------------------------------------------------------
    convectionDeclared_ = opDict->found("convectionScheme");
    convectionScheme_ = opDict->lookupWordOrDefault("convectionScheme",
                                                    convectionScheme_);
    if (convectionScheme_ != "upwind" && convectionScheme_ != "vanLeer")
        throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
            + registryRefusal::message("operation.convectionScheme",
                  convectionScheme_, {"upwind", "vanLeer"}, "Accepted"));
    secondOrder_ = (convectionScheme_ == "vanLeer");
    if (opDict->found("schemeDiagnostics"))
    {
        const std::string w = opDict->lookupWord("schemeDiagnostics");
        if (w != "true" && w != "false")
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                + registryRefusal::message("operation.schemeDiagnostics", w,
                      {"true", "false"}, "Accepted"));
        schemeDiagnostics_ = (w == "true");
    }

    // -----------------------------------------------------------------
    //  Declared geometry + operating constants (u, P, T constant is the
    //  A3 contract: Ergun / energy land in A4).
    // -----------------------------------------------------------------
    L_   = opDict->lookupScalar("L",    Dims::length);
    A_   = opDict->lookupScalar("area", Dims::area);
    eps_ = opDict->lookupScalar("eps");
    u_   = opDict->lookupScalar("u",    Dims::velocity);
    T_   = opDict->lookupScalar("T",    Dims::temperature);
    P_   = opDict->lookupScalar("P",    Dims::pressure);
    //  Dax is on the BED (superficial) basis: Dax = eps * D_L, with D_L the
    //  interstitial dispersion of the textbook correlations.  A D_L pasted
    //  here overstates the dispersion by 1/eps (C451).
    //  C450: a DECLARED Dax always wins.  Absent, a dispersion correlation
    //  chosen in operation.transportCorrelations.dispersion fills it (after
    //  the gas state and the adsorbent are known, see "C450" below); absent
    //  both, the lookup throws exactly as before.
    const bool daxDeclared = opDict->found("Dax");
    const bool daxFromCorrelation = !daxDeclared
        && opDict->found("transportCorrelations")
        && opDict->subDict("transportCorrelations")->found("dispersion");
    Dax_ = daxFromCorrelation
         ? -1.0 : opDict->lookupScalar("Dax",  Dims::diffusivity);
    const std::string flowModel =
        opDict->lookupWordOrDefault("flowModel", "constantVelocity");
    if (flowModel != "constantVelocity" && flowModel != "ergun")
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.flowModel must be constantVelocity or ergun");
    ergun_ = (flowModel == "ergun");
    Pout_ = ergun_ ? opDict->lookupScalar("P_out", Dims::pressure) : P_;
    muGas_ = opDict->found("muGas")
           ? opDict->lookupScalar("muGas", Dims::viscosity) : 0.0;

    if (L_ <= 0.0 || A_ <= 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.L and operation.area must be > 0");
    if (eps_ <= 0.0 || eps_ >= 1.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.eps = " + std::to_string(eps_)
            + " -- the interparticle void fraction must lie in (0, 1)");
    if (u_ <= 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.u = " + std::to_string(u_)
            + " m/s -- the declared superficial velocity must be > 0"
            " (flow reversal is an A5 cycle step, not an A3 state)");
    if (T_ <= 0.0 || P_ <= 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.T and operation.P must be positive"
            " (declared absolute temperature and pressure)");
    if (Dax_ < 0.0 && !daxFromCorrelation)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.Dax = " + std::to_string(Dax_)
            + " m2/s -- a negative axial dispersion is anti-diffusion and"
              " is refused.  Declare Dax >= 0 (0 = pure advection).");
    if (ergun_ && Pout_ <= 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.P_out must be positive for flowModel ergun");
    if (muGas_ < 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': operation.muGas cannot be negative");

    dz_   = L_ / static_cast<scalar>(N_);
    cTot_ = P_ / (constant::R * T_);

    // -----------------------------------------------------------------
    //  Adsorbent: by NAME from the curated catalogue (case overlay first).
    // -----------------------------------------------------------------
    adsorbentName_ = opDict->lookupWord("adsorbent");
    ads_ = &resolveAdsorbent(adsorbentName_, verbosity_);
    rhoB_ = ads_->rho_bulk();
    if (rhoB_ <= 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': adsorbent '" + adsorbentName_ + "' carries no rho_bulk --"
            " the packed bulk density is the bed's solid inventory basis"
            " (contract section 1.3) and must be curated in the adsorbent"
            " identity file");
    dParticle_ = ads_->dParticle();
    sphericity_ = ads_->sphericity();
    if (ergun_ && dParticle_ <= 0.0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': flowModel ergun requires a positive dParticle in adsorbent '"
            + adsorbentName_ + "' identity; curate it case-locally when it"
              " describes the packed sample");
    if (ergun_ && muGas_ == 0.0 && !thermo.hasTransport())
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': flowModel ergun needs gas viscosity. Add a transport"
              " viscosity model to thermoPhysPropDict, or declare operation.muGas"
              " only for a controlled test anchor");

    // -----------------------------------------------------------------
    //  Feed + initial gas compositions.  Sum y != 1 is FATAL (spec gate):
    //  the constant-c_tot closure hangs on exact declared fractions.
    // -----------------------------------------------------------------
    auto readY = [&](const DictPtr& block, const std::string& what) -> sVector
    {
        if (!block->found("molarComposition"))
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                + what + " has no molarComposition{} block");
        auto mc = block->subDict("molarComposition");
        sVector yv(n, 0.0);
        scalar sum = 0.0;
        for (const auto& key : mc->keys())
        {
            auto it = std::find(compNames_.begin(), compNames_.end(), key);
            if (it == compNames_.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                    + what + ".molarComposition lists '" + key + "' but it"
                    " is not a component of this case (constant/thermoPhysPropDict"
                    " components)");
            const scalar v = mc->lookupScalar(key);
            if (v < 0.0)
                throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                    + what + ".molarComposition." + key + " = "
                    + std::to_string(v) + " -- mole fractions must be >= 0");
            yv[static_cast<std::size_t>(it - compNames_.begin())] = v;
            sum += v;
        }
        if (std::abs(sum - 1.0) > 1.0e-6)
        {
            std::ostringstream os;
            os << "fixedBedAdsorber '" << name_ << "': " << what
               << ".molarComposition sums to " << std::setprecision(12) << sum
               << " != 1 -- FATAL (the c_total = P/(RT) closure needs exact"
                  " declared fractions; renormalising silently would move the"
                  " anchor)";
            throw std::runtime_error(os.str());
        }
        return yv;
    };

    const sVector yFeed = readY(opDict->subDict("feed"),    "operation.feed");
    const sVector yInit = readY(opDict->subDict("initial"), "operation.initial");

    // -----------------------------------------------------------------
    //  kLDF: EQUIPMENT/SAMPLE kinetics -- the A2 schema verbatim (basis
    //  solidFilm + MANDATORY scope/source).  A3 addition: an EXPLICIT
    //  `k <comp> 0;` is the transport-only diagnostic (gate G1) -- a
    //  declared zero is not a silent default; k < 0 is refused.
    // -----------------------------------------------------------------
    sVector kAll(n, 0.0);
    std::vector<bool> hasK(n, false);
    std::vector<std::string> kFromSeries;   // C450: species whose k is the series estimate
    if (opDict->found("kLDF"))
    {
        auto kldf = opDict->subDict("kLDF");

        const std::string basis =
            kldf->lookupWordOrDefault("basis", "(missing)");
        if (basis != "solidFilm")
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': kLDF.basis '" + basis + "' is not accepted -- the"
                " accepted set is { solidFilm } (solid-film linear driving"
                " force, dq/dt = k*(q* - q)).  Declare `basis solidFilm;`");

        if (!kldf->found("scope") || !kldf->found("source"))
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': kLDF is equipment/sample data -- declare scope (what"
                " pellet/sample this k describes) and source (where the"
                " number came from)");

        auto kdict = kldf->subDict("k");
        for (const auto& sp : kdict->keys())
        {
            auto it = std::find(compNames_.begin(), compNames_.end(), sp);
            if (it == compNames_.end())
            {
                if (!ads_->has(sp))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': operation.kLDF.k lists '" + sp + "' but"
                        " adsorbent '" + adsorbentName_ + "' carries no"
                        " isotherm record for it"
                        " (data/standards/parameters/adsorption/equilibria/"
                        + adsorbentName_ + "/, or the case-local"
                        " constant/parameters/adsorption/equilibria/"
                        + adsorbentName_ + "/ overlay)");
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': operation.kLDF.k lists '" + sp + "' but it is not"
                    " a component of this case (constant/thermoPhysPropDict"
                    " components)");
            }
            const std::size_t i =
                static_cast<std::size_t>(it - compNames_.begin());
            if (!ads_->has(sp))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': operation.kLDF.k lists '" + sp + "' but adsorbent '"
                    + adsorbentName_ + "' carries no isotherm record for it"
                    " (data/standards/parameters/adsorption/equilibria/"
                    + adsorbentName_ + "/, or the case-local"
                    " constant/parameters/adsorption/equilibria/"
                    + adsorbentName_ + "/ overlay)");
            const scalar kv = kdict->lookupScalar(sp, Dims::inverseTime);
            if (kv < 0.0)
            {
                std::ostringstream os;
                os << "fixedBedAdsorber '" << name_ << "': operation.kLDF.k."
                   << sp << " = " << kv << " 1/s -- must be >= 0 (an EXPLICIT"
                      " 0 is the announced transport-only diagnostic;"
                      " negative is unphysical)";
                throw std::runtime_error(os.str());
            }
            kAll[i]  = kv;
            hasK[i]  = true;
        }
    }

    // -----------------------------------------------------------------
    //  C450: operation.transportCorrelations{} -- the bed's transport
    //  numbers from correlations, ONLY when the case chooses them.
    //
    //    transportCorrelations
    //    {
    //        dispersion { model <Dax correlation>; species <adsorbate>; }
    //        film       { model <film correlation> | none; }
    //        series { <adsorbate> { epsP; tauP; micropore { DcOverRc2; } } }
    //        Dm { <adsorbate> <m2/s>; }       // else the thermo's Fuller pair
    //        compare true | false;            // default true: every model's
    //    }                                    // estimate is published
    //
    //  A declared Dax or kLDF.k.<sp> keeps winning; a correlation fills a
    //  missing one, announced as an ESTIMATE with its window verdict, and
    //  its estimate is published beside the declared value.  Parsed here
    //  (the series species need a k to be classified as adsorbing); the
    //  numbers are computed after the gas state is known (see below).
    // -----------------------------------------------------------------
    struct SeriesSpec
    {
        scalar epsP = 0.0;
        scalar tauP = 0.0;
        scalar DcOverRc2 = 0.0;
        bool   hasMicro = false;
    };
    std::map<std::string, SeriesSpec> seriesSpec;
    std::map<std::string, scalar> declaredDm;
    std::string dispersionModel, dispersionSpecies, filmModel;
    bool compareAll = true;
    const bool hasTC = opDict->found("transportCorrelations");
    if (hasTC)
    {
        auto tc = opDict->subDict("transportCorrelations");
        static const std::vector<std::string> tcKeys =
            {"dispersion", "film", "series", "Dm", "compare"};
        for (const auto& key : tc->keys())
            if (std::find(tcKeys.begin(), tcKeys.end(), key) == tcKeys.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': operation.transportCorrelations." + key
                    + " is not a key of this block; accepted: dispersion,"
                      " film, series, Dm, compare");
        if (tc->found("compare"))
        {
            const std::string w = tc->lookupWord("compare");
            if (w != "true" && w != "false")
                throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                    + registryRefusal::message(
                          "operation.transportCorrelations.compare", w,
                          {"true", "false"}, "Accepted"));
            compareAll = (w == "true");
        }
        if (tc->found("dispersion"))
        {
            auto d = tc->subDict("dispersion");
            dispersionModel = d->lookupWord("model");
            if (d->found("species")) dispersionSpecies = d->lookupWord("species");
            const auto av = BedDispersionCorrelation::availableTypes();
            if (std::find(av.begin(), av.end(), dispersionModel) == av.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                    + registryRefusal::message(
                          "operation.transportCorrelations.dispersion.model",
                          dispersionModel, av, "Accepted"));
        }
        if (tc->found("film"))
        {
            filmModel = tc->subDict("film")->lookupWord("model");
            auto av = BedFilmCorrelation::availableTypes();
            av.push_back("none");
            if (std::find(av.begin(), av.end(), filmModel) == av.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_ + "': "
                    + registryRefusal::message(
                          "operation.transportCorrelations.film.model",
                          filmModel, av, "Accepted"));
        }
        if (tc->found("Dm"))
        {
            auto dm = tc->subDict("Dm");
            for (const auto& sp : dm->keys())
            {
                const scalar v = dm->lookupScalar(sp, Dims::diffusivity);
                if (!(v > 0.0))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': operation.transportCorrelations.Dm." + sp
                        + " must be > 0 m2/s");
                declaredDm[sp] = v;
            }
        }
        if (tc->found("series"))
        {
            if (filmModel.empty())
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': operation.transportCorrelations.series needs a"
                      " film model -- the film resistance is never dropped"
                      " silently.  Declare film { model WakaoFunazkri; } (or"
                      " WilsonGeankoplis for a liquid bed), or"
                      " film { model none; } to say there is none");
            auto sr = tc->subDict("series");
            for (const auto& sp : sr->keys())
            {
                auto it = std::find(compNames_.begin(), compNames_.end(), sp);
                if (it == compNames_.end() || !ads_->has(sp))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': transportCorrelations.series lists '" + sp
                        + "' but it is not a component of this case with an"
                          " isotherm record on adsorbent '" + adsorbentName_
                        + "'");
                auto d = sr->subDict(sp);
                if (!d->found("scope") || !d->found("source"))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': transportCorrelations.series." + sp
                        + " is sample data (porosity, tortuosity, crystal"
                          " diffusivity of THIS bead) -- declare scope (what"
                          " pellet it describes) and source (where the"
                          " numbers came from), the kLDF rule");
                SeriesSpec ss;
                ss.epsP = d->lookupScalar("epsP");
                ss.tauP = d->lookupScalar("tauP");
                if (!(ss.epsP > 0.0 && ss.epsP < 1.0))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': series." + sp + ".epsP = "
                        + std::to_string(ss.epsP)
                        + " -- the particle (macropore) porosity must lie in"
                          " (0, 1)");
                if (!(ss.tauP > 0.0))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': series." + sp + ".tauP must be > 0 (D_p ="
                          " D_m/tauP, Ruthven 1984 p. 217)");
                if (d->found("micropore"))
                {
                    ss.DcOverRc2 = d->subDict("micropore")
                        ->lookupScalar("DcOverRc2", Dims::inverseTime);
                    if (!(ss.DcOverRc2 > 0.0))
                        throw std::runtime_error("fixedBedAdsorber '" + name_
                            + "': series." + sp + ".micropore.DcOverRc2 must"
                              " be > 0 1/s (omit the micropore block for a"
                              " macropore-controlled particle)");
                    ss.hasMicro = true;
                }
                seriesSpec[sp] = ss;
                const std::size_t i =
                    static_cast<std::size_t>(it - compNames_.begin());
                if (!hasK[i])
                {
                    hasK[i] = true;      // filled from the series below
                    kAll[i] = 1.0;       // placeholder, never read
                    kFromSeries.push_back(sp);
                }
            }
        }
    }

    // -----------------------------------------------------------------
    //  Species classification (I = isotherm record, K = kLDF.k entry) --
    //  the A2 refusal table, plus the ONE-carrier rule of the constant
    //  c_total closure.
    // -----------------------------------------------------------------
    adsIdx_.clear();
    k_.clear();
    std::vector<std::size_t> inertsPresent;
    for (std::size_t i = 0; i < n; ++i)
    {
        const bool hasIso  = ads_->has(compNames_[i]);
        const bool present = (yFeed[i] > 0.0 || yInit[i] > 0.0);
        if (hasIso && hasK[i])
        {
            adsIdx_.push_back(i);
            k_.push_back(kAll[i]);
            if (verbosity_ >= 2)
            {
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] "
                          << compNames_[i] << ": "
                          << ads_->isotherm(compNames_[i])->model()
                          << " isotherm on " << adsorbentName_
                          << ", k_LDF = ";
                if (std::find(kFromSeries.begin(), kFromSeries.end(),
                              compNames_[i]) != kFromSeries.end())
                    std::cout << "(series estimate, see below)";
                else
                    std::cout << kAll[i] << " 1/s (basis solidFilm)";
                if (kAll[i] == 0.0)
                    std::cout << "  -> k = 0 DECLARED: transport-only"
                                 " diagnostic, the solid is frozen (q holds"
                                 " its initial loading; gate G1 mode)";
                std::cout << "\n";
            }
        }
        else if (hasIso && !hasK[i])
        {
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': component '" + compNames_[i] + "' has an isotherm"
                " record on '" + adsorbentName_ + "' but no LDF constant --"
                " declare operation.kLDF.k." + compNames_[i]
                + " (equipment data, no default; an explicit 0 selects the"
                " transport-only diagnostic)");
        }
        else
        {
            if (present) inertsPresent.push_back(i);
            if (verbosity_ >= 1 && present)
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] "
                          << compNames_[i] << ": no isotherm record on "
                          << adsorbentName_ << " -> inert CARRIER candidate"
                          " (transported, never adsorbed)\n";
        }
    }

    if (!ergun_ && inertsPresent.size() != 1)
    {
        std::ostringstream os;
        os << "fixedBedAdsorber '" << name_ << "': the constant-(u, P, T)"
              " contract of A3 closes c_total = P/(RT) through exactly ONE"
              " inert carrier, but " << inertsPresent.size()
           << " non-adsorbing species are present in feed/initial";
        if (inertsPresent.empty())
            os << ".  A fully-adsorbing feed needs the A4 velocity update"
                  " (Ergun) -- declare an inert carrier for this phase.";
        else
        {
            os << " (";
            for (std::size_t i = 0; i < inertsPresent.size(); ++i)
                os << (i ? ", " : "") << compNames_[inertsPresent[i]];
            os << ").  Give the extra species an isotherm record + k, or"
                  " remove it from the feed.";
        }
        throw std::runtime_error(os.str());
    }
    if (!inertsPresent.empty()) carrierIdx_ = inertsPresent[0];
    cInCarrier_ = (!inertsPresent.empty())
                ? yFeed[carrierIdx_] * cTot_ : 0.0;

    const std::size_t nAds = adsIdx_.size();
    if (!ergun_ && nAds == 0)
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': no integrated species at all -- declare at least one"
            " component with an isotherm record + operation.kLDF.k entry"
            " (a bed of pure carrier has nothing to break through)");

    cIn_.assign(nAds, 0.0);
    c0_.assign(nAds, 0.0);
    q0_.assign(nAds, 0.0);
    for (std::size_t a = 0; a < nAds; ++a)
    {
        cIn_[a] = yFeed[adsIdx_[a]] * cTot_;
        c0_[a]  = yInit[adsIdx_[a]] * cTot_;
    }
    cInAll_.assign(n, 0.0);
    c0All_.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        cInAll_[i] = yFeed[i] * cTot_;
        c0All_[i]  = yInit[i] * cTot_;
    }

    // Initial loading: default 0 (regenerated bed), ANNOUNCED; override
    // via operation.initial.initialLoading{} [mol/kg] (the A2 schema).
    auto initBlock = opDict->subDict("initial");
    if (initBlock->found("initialLoading"))
    {
        auto ql = initBlock->subDict("initialLoading");
        for (const auto& sp : ql->keys())
        {
            auto it = std::find(compNames_.begin(), compNames_.end(), sp);
            if (it == compNames_.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': initial.initialLoading lists '" + sp + "' but it"
                    " is not a component of this case");
            const std::size_t ci =
                static_cast<std::size_t>(it - compNames_.begin());
            auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), ci);
            if (ait == adsIdx_.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': initial.initialLoading lists '" + sp + "' but it"
                    " is not an integrated (isotherm + k) species -- an"
                    " inert cannot carry a loading");
            const scalar q0v = lookupLoadingMolPerKg(ql, sp);
            if (q0v < 0.0)
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': initial.initialLoading." + sp + " must be >= 0");
            q0_[static_cast<std::size_t>(ait - adsIdx_.begin())] = q0v;
        }
    }
    else if (verbosity_ >= 2)
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] initialLoading:"
                     " 0 (regenerated bed) -- declare"
                     " operation.initial.initialLoading{} to override\n";

    // -----------------------------------------------------------------
    //  Case time control (the unit owns its sub-stepping, profile grid
    //  and the open-boundary feed commitment -- all read HERE, announced;
    //  we run chdir'ed into the case, same convention as batchAdsorber).
    // -----------------------------------------------------------------
    {
        auto cd = Dictionary::fromFile("system/controlDict");
        startTime_     = cd->lookupScalarOrDefault("startTime", 0.0);
        endTime_       = cd->lookupScalar("endTime");
        deltaT_        = cd->lookupScalar("deltaT");
        adaptive_      =
            (cd->lookupWordOrDefault("timeStepping", "fixed") == "adaptive");
        //  The axial profiles are <t>/ files: they obey the declared
        //  `solutionControl { write ...; }` switch, read by the drivers'
        //  own parser (C375 (b)).
        writeProfiles_ = SolutionWriter::readTimeDirectoryControl(
                             *cd, "choupoBatch").write;
    }

    // -----------------------------------------------------------------
    //  A5-T1: the adiabatic one-temperature energy balance, DECLARED.
    //  Design record: docs/design/fixed-bed-thermal-a5.md.  Every scope
    //  decision refuses out loud; nothing thermal happens in silence.
    // -----------------------------------------------------------------
    if (opDict->found("energyBalance"))
    {
        const std::string eb = opDict->lookupWord("energyBalance");
        if (eb == "isothermal")
        {
            /* the explicit default -- identical to saying nothing */
        }
        else if (eb == "adiabatic" || eb == "wallCooled")
        {
            if (!ergun_)
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': energyBalance " + eb + " requires flowModel ergun"
                    " -- the constant-(u,P,T) closure pins c_tot = P/(RT)"
                    " BY DECLARATION, and a temperature field would"
                    " contradict the declared constant (A3 stays the"
                    " isothermal teaching model)");
            if (!adaptive_)
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': energyBalance " + eb + " requires timeStepping"
                    " adaptive -- the printed Gershgorin bound covers the"
                    " ISOTHERMAL rows only, and a fixed step validated by"
                    " it would run the energy rows unguarded");
            if (!opDict->found("solidHeatCapacity"))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': energyBalance " + eb + " needs"
                    " operation.solidHeatCapacity { value; scope; source; }"
                    " -- the solid's cp is DECLARED case data (the kLDF"
                    " pattern; curating a primary-cited cp onto the"
                    " adsorbent's asset record is a separate curation act)");
            auto shc = opDict->subDict("solidHeatCapacity");
            cpS_ = shc->lookupScalar("value", Dims::heatCapacity);
            if (cpS_ <= 0.0)
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': solidHeatCapacity.value must be > 0 J/(kg K)");
            //  A declared teaching value must SAY it is one (the kLDF
            //  presence contract: scope + source travel with the number).
            if (!shc->found("scope") || !shc->found("source"))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': solidHeatCapacity needs scope and source"
                    " entries -- a declared value states where it came"
                    " from (the kLDF pattern)");
            thermal_ = true;

            //  T2: wall heat exchange -- one-knob discipline (design
            //  section 6): wallCooled REQUIRES its block, adiabatic
            //  REFUSES it (a contradiction), h <= 0 is refused because
            //  `adiabatic` is the way to SAY zero.
            if (eb == "wallCooled")
            {
                if (!opDict->found("wallHeatTransfer"))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': energyBalance wallCooled needs"
                        " operation.wallHeatTransfer { h; T_wall; dBed; }"
                        " -- the wall's film coefficient, temperature and"
                        " the DECLARED bed diameter (never derived from"
                        " the cross-section by a silent circle"
                        " assumption)");
                auto wht = opDict->subDict("wallHeatTransfer");
                wallH_  = wht->lookupScalar("h", Dims::heatTransfer_h);
                wallTw_ = wht->lookupScalar("T_wall", Dims::temperature);
                const scalar dBed = wht->lookupScalar("dBed", Dims::length);
                if (wallH_ <= 0.0)
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': wallHeatTransfer.h must be > 0 -- a zero"
                        " wall is spelled `energyBalance adiabatic;`");
                if (wallTw_ <= 0.0 || dBed <= 0.0)
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': wallHeatTransfer needs positive T_wall and"
                        " dBed");
                wallAv_ = 4.0 / dBed;
                wallCooled_ = true;
            }
            else if (opDict->found("wallHeatTransfer"))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': energyBalance adiabatic CONTRADICTS a"
                    " wallHeatTransfer block -- declare `energyBalance"
                    " wallCooled;` to use the wall, or remove the block");
        }
        else
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': energyBalance must be isothermal, adiabatic or"
                " wallCooled -- got '" + eb + "'");
    }
    if (!thermal_ && opDict->found("wallHeatTransfer"))
        throw std::runtime_error("fixedBedAdsorber '" + name_
            + "': wallHeatTransfer is read only by the THERMAL bed --"
            " declare `energyBalance wallCooled;` (flowModel ergun,"
            " docs/design/fixed-bed-thermal-a5.md) or remove the block");
    //  T1.5: the feed starts at the declared T; in thermal mode
    //  `setParameter feed.T` may later move it (the TSA hot purge).
    Tfeed_    = T_;
    cFeedTot_ = cTot_;
    if (thermal_)
        cpgFeed_ = thermo.Cp_ig(T_, yFeed);

    // -----------------------------------------------------------------
    //  Packed state Y (spec section 2.1): c | q | M_in | M_out
    //  (+ T_j per cell in thermal mode, appended after the ledger rows;
    //  + the Q_wall LEDGER STATE in wallCooled mode; + in thermal mode the
    //  H_out LEDGER STATE and the cell INTERNAL ENERGIES U_j (C258: the
    //  conserved quantity, integrated in its finite-volume form; T_j is
    //  re-projected onto it after every chunk) -- each integrated in the
    //  same ODE, never a posterior quadrature).
    // -----------------------------------------------------------------
    const std::size_t nFlow = ergun_ ? n : nAds;
    y_.assign(nFlow * N_ + nAds * N_ + 2 * nFlow
              + (thermal_ ? 2 * N_ + 1 : 0) + (wallCooled_ ? 1 : 0), 0.0);
    hold0_.assign(nAds, 0.0);
    if (ergun_)
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = 0; j < N_; ++j)
                y_[i * N_ + j] = c0All_[i];
    for (std::size_t a = 0; a < nAds; ++a)
    {
        for (std::size_t j = 0; j < N_; ++j)
        {
            if (!ergun_) y_[a * N_ + j] = c0_[a];
            y_[qOffset_() + a * N_ + j] = q0_[a];
        }
        hold0_[a] = eps_ * A_ * L_ * c0_[a] + rhoB_ * A_ * L_ * q0_[a];
    }
    //  CI-00: what is in play by DECLARATION (never by the state, which is
    //  what round-off moves).  A component that has rows of its own and is
    //  neither fed nor held is announced once and held at zero.
    inPlay_.assign(n, false);
    for (std::size_t i = 0; i < n; ++i)
    {
        auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), i);
        const bool adsorbing = (ait != adsIdx_.end());
        const scalar held = adsorbing
            ? hold0_[static_cast<std::size_t>(ait - adsIdx_.begin())]
            : c0All_[i];
        inPlay_[i] = cInAll_[i] > 0.0 || held > 0.0;
        if (inPlay_[i] || (!ergun_ && !adsorbing)) continue;
        const std::string msg = "component '" + compNames_[i] + "' is"
            " neither fed nor held (zero feed, zero initial gas, zero"
            " initial loading): its amount is exactly zero, and its rows"
            " are held at exactly zero after every accepted step until a"
            " recipe feeds it (the integrator's linear solve would"
            " otherwise leave round-off there); it gets no relative"
            " closure, its residual is published in mol";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "fixedBed-absent:" + name_ + ":" + compNames_[i],
                "numerics", "info", "fixedBedAdsorber '" + name_ + "'", msg)
            && verbosity_ >= 1)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] " << msg
                      << ".\n";
    }
    shedMark_.assign(nFlow, 0.0);
    shedMarkCarrier_ = 0.0;

    // ---- A4 energy: the isosteric heat per integrated species, read ONCE
    //      from the same isotherm records the equilibrium runs on.  dH_ads
    //      is a MANDATORY field of every isotherm model (it is what the
    //      van't Hoff b(T) is built from), so there is no missing-datum
    //      branch here: a bed that loaded is a bed whose duty is priceable.
    dHAds_.assign(nAds, 0.0);
    nAds0_.assign(nAds, 0.0);
    for (std::size_t a = 0; a < nAds; ++a)
    {
        dHAds_[a] = ads_->isotherm(compNames_[adsIdx_[a]])->dHAds();
        nAds0_[a] = adsorbedKmol_(a);
    }

    //  C258: the T rows start at the declared T and the U rows at the
    //  cell's internal energy there (cellU_).  The sensible enthalpy of
    //  every gas is read from its OWN idealGasHeatCapacity record (the
    //  datum Cp_ig already consumed); a species present in the feed or the
    //  initial gas with no such record cannot carry energy and refuses by
    //  name.  A U row is STORED as U_j / uScale_ [K], uScale_ the cell heat
    //  capacity at the feed state: the integrator's W solve pivots by
    //  magnitude, and an energy row in J/m3 beside concentration rows in
    //  mol/m3 out-pivots them, mixing round-off into the rows of a species
    //  that sits at exactly zero (the case never feeds it) -- which the
    //  positivity guard then rejects.  The scale is a constant, so the
    //  stored rows conserve exactly what U conserves.
    if (thermal_)
    {
        hasCpG_.assign(n, false);
        hS0_.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            hasCpG_[i] = thermo.comp(i).hasCpIdealGas();
            if (!hasCpG_[i] && (cInAll_[i] > 0.0 || c0All_[i] > 0.0))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': the thermal bed carries the enthalpy of every gas"
                    " it holds, and component '" + compNames_[i] + "' has"
                    " no idealGasHeatCapacity block in its record");
            if (hasCpG_[i])
                hS0_[i] = thermo.comp(i).cpIdealGas().H(T_, 298.15);
        }
        hOutShed_ = 0.0;
        uScale_ = eps_ * cTot_ * (cpgFeed_ - constant::R) + rhoB_ * cpS_;
        for (std::size_t j = 0; j < N_; ++j)
        {
            scalar C = 0.0;
            y_[tOffset_() + j] = T_;
            y_[uOffset_() + j] = cellU_(y_, j, T_, C) / uScale_;
        }
    }

    // Reusable partial-pressure map (values rewritten per cell through
    // cached iterators -- Adsorbent::loading is the ONLY isotherm locus).
    pMap_.clear();
    pIt_.clear();
    for (std::size_t a = 0; a < nAds; ++a)
        pMap_[compNames_[adsIdx_[a]]] = 0.0;
    for (std::size_t a = 0; a < nAds; ++a)
        pIt_.push_back(pMap_.find(compNames_[adsIdx_[a]]));

    // -----------------------------------------------------------------
    //  C450: the transport correlations, evaluated at the FEED state
    //  (T, P, y_feed, u -- the constants of this phase), the one state the
    //  bed's pre-run announcements already use.  Basis, said once: Dax is
    //  the BED (superficial) dispersion eps D_L; every textbook D_L below is
    //  converted (Dax = eps D_L) and both are printed.
    // -----------------------------------------------------------------
    corrKpis_.clear();
    if (hasTC)
    {
        auto say = [&](const std::string& msg, bool warn)
        {
            const bool fresh = AdvisoryLog::instance().add("model",
                warn ? "warning" : "info",
                "fixedBedAdsorber '" + name_ + "'", msg);
            if (verbosity_ >= 2 || (warn && fresh && verbosity_ >= 1))
                std::cout << "  [fixedBedAdsorber '" << name_
                          << "'] correlations: " << msg << "\n";
        };
        if (!(dParticle_ > 0.0))
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': operation.transportCorrelations needs the particle"
                  " diameter (Re = rho u dp / mu): adsorbent '"
                + adsorbentName_ + "' carries no dParticle -- curate it"
                  " case-locally for the packed sample");
        scalar Mw = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            Mw += yFeed[i] * thermo.comp(i).MW() / 1000.0;   // kg/mol
        const scalar rhoG = cTot_ * Mw;
        scalar muG = muGas_;
        if (!(muG > 0.0))
        {
            if (!thermo.hasTransport())
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': operation.transportCorrelations needs the gas"
                      " viscosity.  Add a transport viscosity model to"
                      " thermoPhysPropDict, or declare operation.muGas");
            muG = thermo.viscosityGas(T_, yFeed);
        }
        const scalar Re = rhoG * u_ * dParticle_ / muG;
        corrKpis_["corr_Re"] = Re;
        corrKpis_["corr_rho_gas"] = rhoG;
        corrKpis_["corr_mu_gas"] = muG;
        {
            std::ostringstream os;
            os << std::setprecision(6) << "evaluated at the feed state"
               << " (T = " << T_ << " K, P = " << P_ << " Pa, u = " << u_
               << " m/s superficial): rho = " << rhoG << " kg/m3, mu = "
               << muG << " Pa s, dp = " << dParticle_ << " m, eps = " << eps_
               << " -> Re = " << Re << ".  Dax is stored on the BED basis"
                  " Dax = eps D_L; the correlations' interstitial D_L is"
                  " converted";
            say(os.str(), false);
        }

        //  Molecular diffusivity of species i in the carrier: declared, or
        //  the thermo's binary gas diffusivity against the inert carrier.
        auto dmOf = [&](std::size_t comp) -> scalar
        {
            const std::string& sp = compNames_[comp];
            auto it = declaredDm.find(sp);
            if (it != declaredDm.end()) return it->second;
            if (thermo.hasDiffusivity() && !inertsPresent.empty())
                return thermo.diffusivityGas(T_, P_, comp, inertsPresent[0]);
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': the correlations need the molecular diffusivity of '"
                + sp + "' in the carrier.  Declare"
                  " operation.transportCorrelations.Dm." + sp
                + " [m2/s], or add transport { diffusivity { model Fuller; } }"
                  " to thermoPhysPropDict (and keep one inert carrier)");
        };
        auto ctxOf = [&](scalar Dm)
        {
            BedContext c;
            c.Re = Re; c.Sc = muG / (rhoG * Dm); c.eps = eps_;
            c.dp = dParticle_; c.U = u_; c.Dm = Dm; c.gasPhase = true;
            return c;
        };

        // ---- axial dispersion ------------------------------------------
        if (!dispersionModel.empty() || compareAll)
        {
            std::size_t dispComp = adsIdx_.empty() ? 0 : adsIdx_[0];
            if (!dispersionSpecies.empty())
            {
                auto it = std::find(compNames_.begin(), compNames_.end(),
                                    dispersionSpecies);
                const std::size_t ci = static_cast<std::size_t>(
                    it - compNames_.begin());
                if (it == compNames_.end()
                    || std::find(adsIdx_.begin(), adsIdx_.end(), ci)
                       == adsIdx_.end())
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': transportCorrelations.dispersion.species '"
                        + dispersionSpecies + "' is not an adsorbing species"
                          " of this bed");
                dispComp = ci;
            }
            else if (adsIdx_.size() != 1)
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': the bed has several adsorbing species; name the one"
                      " whose molecular diffusivity sets the dispersion:"
                      " transportCorrelations.dispersion.species");
            const std::string& dsp = compNames_[dispComp];
            const scalar Dm = dmOf(dispComp);
            const BedContext c = ctxOf(Dm);
            corrKpis_["corr_Sc_" + dsp] = c.Sc;
            corrKpis_["corr_Dm_" + dsp] = Dm;
            for (const auto& m : BedDispersionCorrelation::availableTypes())
            {
                if (!compareAll && m != dispersionModel) continue;
                auto corr = BedDispersionCorrelation::New(m);
                const BedDispersionResult r = corr->evaluate(c);
                corrKpis_["corr_Dax_" + m] = r.Dax;
                corrKpis_["corr_Dax_inWindow_" + m] = r.inWindow ? 1.0 : 0.0;
                const BedAnchor an = corr->verify();
                corrKpis_["corr_anchor_dev_disp_" + m] = an.dev;
                std::ostringstream os;
                os << std::setprecision(6) << "Dax[" << m << "] = " << r.Dax
                   << " m2/s (D_L = " << r.DL << " m2/s interstitial), "
                   << (r.inWindow ? "inside its window" : "OUTSIDE its window: "
                       + r.note)
                   << "; " << corr->citation() << "; anchor (" << an.kind
                   << ") " << an.anchor << ": dev = " << an.dev;
                say(os.str(), !r.inWindow && m == dispersionModel);
            }
            if (daxDeclared)
                corrKpis_["corr_Dax_declared"] = Dax_;
            if (daxFromCorrelation)
            {
                auto corr = BedDispersionCorrelation::New(dispersionModel);
                const BedDispersionResult r = corr->evaluate(c);
                Dax_ = r.Dax;
                if (!(Dax_ > 0.0))
                    throw std::runtime_error("fixedBedAdsorber '" + name_
                        + "': the " + dispersionModel + " estimate of Dax is"
                          " not positive");
                std::ostringstream os;
                os << std::setprecision(6) << "operation.Dax is absent, so"
                   << " Dax = " << Dax_ << " m2/s is the " << dispersionModel
                   << " ESTIMATE (bed basis, species " << dsp << ", "
                   << (r.inWindow ? "inside its window"
                                  : "OUTSIDE its window: " + r.note) << ")";
                say(os.str(), !r.inWindow);
            }
            else if (!dispersionModel.empty())
            {
                std::ostringstream os;
                os << std::setprecision(6) << "operation.Dax = " << Dax_
                   << " m2/s is DECLARED and wins; the " << dispersionModel
                   << " estimate " << corrKpis_["corr_Dax_" + dispersionModel]
                   << " m2/s is published beside it, not used";
                say(os.str(), false);
            }
            corrKpis_["corr_Dax_used"] = Dax_;
        }

        // ---- film coefficient and the LDF series ------------------------
        std::vector<std::string> filmModels;
        if (compareAll) filmModels = BedFilmCorrelation::availableTypes();
        else if (!filmModel.empty() && filmModel != "none")
            filmModels.push_back(filmModel);
        const scalar rhoP = rhoB_ / (1.0 - eps_);
        for (std::size_t a = 0; a < adsIdx_.size(); ++a)
        {
            const std::size_t ci = adsIdx_[a];
            const std::string& sp = compNames_[ci];
            const bool wantsSeries = seriesSpec.count(sp) > 0;
            if (!wantsSeries && filmModels.empty()) continue;
            const scalar Dm = dmOf(ci);
            const BedContext c = ctxOf(Dm);
            corrKpis_["corr_Sc_" + sp] = c.Sc;
            corrKpis_["corr_Dm_" + sp] = Dm;
            scalar kfChosen = 0.0;
            for (const auto& m : filmModels)
            {
                auto corr = BedFilmCorrelation::New(m);
                const BedFilmResult r = corr->evaluate(c);
                corrKpis_["corr_Sh_" + sp + "_" + m] = r.Sh;
                corrKpis_["corr_kf_" + sp + "_" + m] = r.kf;
                corrKpis_["corr_kf_inWindow_" + sp + "_" + m] =
                    r.inWindow ? 1.0 : 0.0;
                const BedAnchor an = corr->verify();
                corrKpis_["corr_anchor_dev_film_" + m] = an.dev;
                if (m == filmModel) kfChosen = r.kf;
                std::ostringstream os;
                os << std::setprecision(6) << sp << ": k_f[" << m << "] = "
                   << r.kf << " m/s (Sh = " << r.Sh << ", Sc = " << c.Sc
                   << "), " << (r.inWindow ? "inside its window"
                                           : "OUTSIDE its window: " + r.note)
                   << "; " << corr->citation() << "; anchor (" << an.kind
                   << ") " << an.anchor << ": dev = " << an.dev;
                say(os.str(), !r.inWindow && m == filmModel);
            }
            if (!wantsSeries) continue;

            if (!(cIn_[a] > 0.0))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': transportCorrelations.series." + sp + ": the"
                      " species is absent from the feed, so the equilibrium"
                      " slope K = q*/c (Ruthven eq 8.41) at the feed state is"
                      " undefined -- declare operation.kLDF.k." + sp
                    + " instead");
            const SeriesSpec& ss = seriesSpec.at(sp);
            const scalar qs = qStarFeed_(a);
            LdfSeriesInput in;
            in.Rp = 0.5 * dParticle_;
            in.kf = kfChosen;
            in.epsP = ss.epsP;
            in.Dp = Dm / ss.tauP;
            in.DcOverRc2 = ss.hasMicro ? ss.DcOverRc2 : 0.0;
            in.K = ss.epsP + rhoP * qs / cIn_[a];
            const LdfSeriesResult sr = ldfSeries(in);
            const BedAnchor an = ldfSeriesVerify();
            corrKpis_["corr_anchor_dev_ldf"] = an.dev;
            corrKpis_["corr_K_" + sp] = in.K;
            corrKpis_["corr_kLDF_series_" + sp] = sr.k;
            corrKpis_["corr_kLDF_share_film_" + sp] = sr.shareFilm;
            corrKpis_["corr_kLDF_share_macropore_" + sp] = sr.shareMacro;
            corrKpis_["corr_kLDF_share_micropore_" + sp] = sr.shareMicro;
            const bool filled = std::find(kFromSeries.begin(),
                kFromSeries.end(), sp) != kFromSeries.end();
            if (filled) k_[a] = sr.k;
            else corrKpis_["corr_kLDF_declared_" + sp] = k_[a];
            std::ostringstream os;
            os << std::setprecision(6) << sp << ": k_LDF series = " << sr.k
               << " 1/s from 1/k = K Rp/(3 kf) + K Rp^2/(15 epsP Dp) +"
                  " rc^2/(15 Dc) with K = epsP + rho_p q*/c = " << in.K
               << " (rho_p = " << rhoP << " kg/m3, q* = " << qs
               << " mol/kg at the feed), Dp = Dm/tauP = " << in.Dp
               << " m2/s; shares of 1/k: film " << 100.0 * sr.shareFilm
               << " %" << (kfChosen > 0.0 ? "" : " (NO film model: term"
                                                  " omitted)")
               << ", macropore " << 100.0 * sr.shareMacro << " %, micropore "
               << 100.0 * sr.shareMicro << " %"
               << (ss.hasMicro ? "" : " (no micropore block: term omitted)")
               << ".  " << (filled ? "operation.kLDF.k." + sp + " is absent:"
                                     " the series ESTIMATE is used"
                                   : "operation.kLDF.k." + sp + " is DECLARED"
                                     " and wins; the estimate is published"
                                     " beside it, not used")
               << ".  " << ldfSeriesCitation() << "; anchor (" << an.kind
               << ") " << an.anchor << ": dev = " << an.dev
               << ".  Window: " << ldfSeriesWindow();
            say(os.str(), false);
        }
    }

    // Per-row absolute tolerances (spec section 2.5): 1e-9*c_in for c rows,
    // 1e-9*q_ref for q rows, 1e-6*A*u*c_in*t_span for the ledger rows.
    atol_.assign(y_.size(), 1.0e-12);
    const scalar tSpan = endTime_ - startTime_;
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const scalar cRef = std::max(cIn_[a], 1.0e-3 * cTot_);
        const IsothermModel* iso = ads_->isotherm(compNames_[adsIdx_[a]]);
        const scalar qRef = iso->saturates()
            ? iso->q_sat()
            : std::max(iso->q(T_, cTot_ * constant::R * T_), 1.0e-6);
        for (std::size_t j = 0; j < N_; ++j)
        {
            if (!ergun_) atol_[a * N_ + j] = 1.0e-9 * cRef;
            atol_[qOffset_() + a * N_ + j] = 1.0e-9 * qRef;
        }
        const scalar ledScale =
            std::max(1.0e-6 * A_ * u_ * cRef * std::max(tSpan, 1.0), 1.0e-12);
        if (!ergun_)
        {
            atol_[inOffset_() + a]  = ledScale;
            atol_[outOffset_() + a] = ledScale;
        }
    }
    if (ergun_)
        for (std::size_t i = 0; i < n; ++i)
        {
            const scalar cRef = std::max(cInAll_[i], 1.0e-3 * cTot_);
            for (std::size_t j = 0; j < N_; ++j)
                atol_[i * N_ + j] = 1.0e-9 * cRef;
            const scalar ledScale = std::max(
                1.0e-6 * A_ * u_ * cRef * std::max(tSpan, 1.0), 1.0e-12);
            atol_[inOffset_() + i]  = ledScale;
            atol_[outOffset_() + i] = ledScale;
        }
    if (thermal_)
    {
        //  T rows [K] and the scaled U rows [K]: the spec-2.5 posture.
        for (std::size_t j = 0; j < N_; ++j)
        {
            atol_[tOffset_() + j] = 1.0e-7 * T_;
            atol_[uOffset_() + j] = 1.0e-7 * T_;
        }
        //  H_out ledger row [J]: the outlet enthalpy over the span at a
        //  nominal 10 K -- the same 1e-6 posture as the M_out rows.
        atol_[hoOffset_()] = std::max(
            1.0e-6 * A_ * u_ * cTot_ * cpgFeed_ * 10.0
                * std::max(tSpan, 1.0), 1.0e-9);
    }
    if (wallCooled_)
        //  Q_wall ledger row [J]: scale on the full-bed wall duty over the
        //  span at a nominal 10 K approach -- same 1e-6 posture as M_in.
        atol_[qwOffset_()] = std::max(
            1.0e-6 * wallH_ * wallAv_ * A_ * L_ * 10.0
                * std::max(tSpan, 1.0), 1.0e-9);

    // -----------------------------------------------------------------
    //  Visible state: gas hold-up per component, declared T/P, bed volume.
    // -----------------------------------------------------------------
    state_.n.assign(n, 0.0);
    state_.T = T_;
    state_.P = P_;
    state_.V = A_ * L_;
    commit_(y_);

    // Breakthrough sampler seed + analytic anchors.
    tPrev_ = startTime_;
    tNow_  = startTime_;
    uIntegral_ = 0.0;
    uSegStart_ = startTime_;
    startProfileDone_ = false;
    fPrev_.assign(nAds, 0.0);
    integral_.assign(nAds, 0.0);
    tCross5_.assign(nAds, -1.0);
    tCross50_.assign(nAds, -1.0);
    tCross95_.assign(nAds, -1.0);
    tStoich_.assign(nAds, -1.0);
    feedSwitched_.assign(nAds, false);
    pendingAmendments_.clear();
    mom0_.assign(nAds, 0.0);
    mom1_.assign(nAds, 0.0);
    mom2_.assign(nAds, 0.0);
    cOutPrev_.assign(nAds, 0.0);
    cMaxField_.assign(nAds, 0.0);
    cMinField_.assign(nAds, 0.0);
    cFeedMax_.assign(nAds, 0.0);
    qMaxField_.assign(nAds, 0.0);
    qMinField_.assign(nAds, 0.0);
    qStarFeedMax_.assign(nAds, 0.0);
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const std::size_t rq = qOffset_() + a * N_;
        qMaxField_[a] = *std::max_element(y_.begin() + long(rq),
                                          y_.begin() + long(rq + N_));
        qMinField_[a] = *std::min_element(y_.begin() + long(rq),
                                          y_.begin() + long(rq + N_));
        if (cIn_[a] > 0.0) qStarFeedMax_[a] = qStarFeed_(a);
        const std::size_t r = (ergun_ ? adsIdx_[a] : a) * N_;
        cOutPrev_[a] = y_[r + N_ - 1];
        cFeedMax_[a] = cIn_[a];
        cMaxField_[a] = *std::max_element(y_.begin() + long(r),
                                          y_.begin() + long(r + N_));
        cMinField_[a] = *std::min_element(y_.begin() + long(r),
                                          y_.begin() + long(r + N_));
    }
    for (std::size_t a = 0; a < nAds; ++a)
        if (cIn_[a] > 0.0)
        {
            fPrev_[a] = y_[(ergun_ ? adsIdx_[a] : a) * N_ + N_ - 1] / cIn_[a];
            tStoich_[a] = (L_ / u_)
                * (eps_ + rhoB_ * qStarFeed_(a) / cIn_[a]);
        }

    //  A5-T1 frozen pre-run claims (computed UNCONDITIONALLY -- the KPIs
    //  report them at any verbosity, and a T1.5 feed switch must never
    //  silently rewrite them).
    if (thermal_)
    {
        //  C451: the heat wave travels through the LOADED bed, so the
        //  denominator carries the adsorbed phase's heat capacity
        //  rho_b sum_a q*_a Cp_ig,a (the term the energy row and the
        //  Delta T_ad announcement carry since C258).
        scalar cpAds = 0.0;
        for (std::size_t a = 0; a < nAds; ++a)
            if (cIn_[a] > 0.0)
                cpAds += qStarFeed_(a) * cpG_(adsIdx_[a], T_);
        uThAnn_ = u_ * cTot_ * cpgFeed_
            / (eps_ * cTot_ * cpgFeed_ + rhoB_ * (cpS_ + cpAds));
        dTadAnn_.assign(nAds, -1.0);
        for (std::size_t a = 0; a < nAds; ++a)
        {
            if (cIn_[a] <= 0.0 || k_[a] <= 0.0) continue;
            //  C258: the loaded solid carries the adsorbate's own Cp_ig
            //  (the energy row's adsorbed-phase term), so the all-heat-
            //  retained bound divides by it too.
            const std::size_t ia = adsIdx_[a];
            const scalar qs = qStarFeed_(a);
            dTadAnn_[a] = qs * (-dHAds_[a])
                / (cpS_ + qs * cpG_(ia, T_)
                   + eps_ * cTot_ * cpgFeed_ / rhoB_);
        }
    }

    // -----------------------------------------------------------------
    //  C375: THE SCHEME'S OWN DISPERSION, said at the start of every run.
    //  First-order upwind face values add v dz/2 to the axial dispersion
    //  (the modified equation: the upwind flux u c_L differs from the
    //  centred u (c_L + c_R)/2 by -u dz/2 dc/dz, a Fickian flux).  The
    //  front width, the breakthrough times and the unused bed length carry
    //  it; the mean (the stoichiometric time) does not.  Interstitial
    //  basis, the one the moments obey: D_L = Dax/eps, v = u/eps.
    // -----------------------------------------------------------------
    dPhysAnn_ = Dax_ / eps_;
    dNumAnn_  = numericalDispersion_();
    {
        const std::string msg = convectionSchemeSentence_();
        const bool matters = dNumAnn_ > 0.0
            && (dPhysAnn_ <= 0.0 || dNumAnn_ >= 0.1 * dPhysAnn_);
        if (AdvisoryLog::instance().add("model",
                matters ? "warning" : "info",
                "fixedBedAdsorber '" + name_ + "'", msg)
            && verbosity_ >= 1 && verbosity_ < 2)
            std::cout << "  [advisory] " << msg << "\n";
    }

    // -----------------------------------------------------------------
    //  The GLASS-BOX header: declared hypotheses, derived densities,
    //  dimensionless groups, the stiffness verdict and the Gershgorin
    //  bound term by term (spec sections 1.3 + 2.4).
    // -----------------------------------------------------------------
    if (verbosity_ >= 2)
    {
        std::cout << std::setprecision(10);
        if (ergun_)
            std::cout << "  [fixedBedAdsorber '" << name_
                      << "'] 1-D isothermal fixed bed (A4-flow): ALL species"
                         " concentrations are states; P_j=RT*sum(c_ij) is"
                         " derived and every interior/outlet face velocity"
                         " is the signed Ergun root. Feed superficial u = "
                      << u_ << " m/s at P_feed = " << P_
                      << " Pa; P_out = " << Pout_ << " Pa; dParticle = "
                      << dParticle_ << " m, sphericity = " << sphericity_
                      << ". No carrier-by-difference closure exists.\n";
        else
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] 1-D isothermal"
                         " fixed bed (A3 compatibility mode).  DECLARED constants: u = " << u_
                      << " m/s (superficial), P = " << P_ << " Pa, T = " << T_
                      << " K; ideal gas p_i = c_i R T; c_tot = P/(RT) = " << cTot_
                      << " mol/m3 (constant -> carrier '"
                      << compNames_[carrierIdx_] << "' closes by difference.\n";
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] mesh: nCells = "
                  << N_ << " (declared), dz = " << dz_ << " m; L = " << L_
                  << " m, A = " << A_ << " m2, eps = " << eps_
                  << "; rho_bulk = " << rhoB_ << " kg/m3 (catalogue) ->"
                     " rho_p = rho_b/(1-eps) = " << rhoB_ / (1.0 - eps_)
                  << " kg/m3 (derived -- never asked for, contract 1.3)\n";
        if (Dax_ > 0.0)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] Pe = u L /"
                         " Dax = " << u_ * L_ / Dax_ << "  (Dax = " << Dax_
                      << " m2/s, declared)\n";
        else
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] Dax = 0"
                         " (declared): pure advection, no dispersive flux\n";
        //  C375: the scheme's own dispersion, said beside the declared one.
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] convection"
                     " scheme: " << convectionSchemeSentence_() << "\n";
        if (thermal_)
        {
            //  A5-T1 anchors, printed BEFORE the run (design section 4;
            //  computed unconditionally just above -- frozen claims a
            //  later T1.5 feed switch must never silently rewrite).
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] A5-"
                      << (wallCooled_ ? "T2 WALL-COOLED" : "T1 ADIABATIC")
                      << " energy balance: one T per cell,"
                         " cp_s = " << cpS_ << " J/(kg K) (DECLARED case"
                         " data), feed-gas Cp_ig(T_feed) = " << cpgFeed_
                      << " J/(mol K); the adsorbed phase carries its gas's"
                         " own Cp_ig (a constant isosteric heat implies"
                         " it: h_ads = h_gas(T) + dH_ads).  CONSERVATIVE"
                         " form: each cell's state is its internal energy"
                         " U_j (gas n(h - RT) + adsorbed n(h + dH_ads) +"
                         " solid cp_s), the faces carry the enthalpy of"
                         " the species fluxes (the cells telescope to the"
                         " boundary), and T_j is projected back onto U_j"
                         " after every chunk.  Pure thermal-wave"
                         " velocity u_th = " << uThAnn_ << " m/s; the bed"
                         " needs L/u_th = " << L_ / uThAnn_ << " s for the"
                         " heat to LEAVE.\n";
            if (wallCooled_)
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] T2"
                             " wall: h = " << wallH_ << " W/(m2 K),"
                             " T_wall = " << wallTw_ << " K, a_w = 4/dBed"
                             " = " << wallAv_ << " 1/m (dBed DECLARED);"
                             " wall NTU = h a_w L/(u c_feed cpg) = "
                          << wallH_ * wallAv_ * L_
                             / (u_ * cFeedTot_ * cpgFeed_)
                          << ".  Removed heat accumulates in the Q_wall"
                             " STATE row of the same ODE (never a"
                             " posterior quadrature); h -> 0 recovers the"
                             " adiabatic bed, large h approaches the"
                             " isothermal one -- the model CONTAINS its"
                             " limits.\n";
            for (std::size_t a = 0; a < nAds; ++a)
            {
                if (dTadAnn_[a] < 0.0) continue;
                const scalar uSh = u_
                    / (eps_ + rhoB_ * qStarFeed_(a) / cIn_[a]);
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] "
                          << compNames_[adsIdx_[a]] << ": adiabatic LIMIT"
                             " DT_ad = q*(-dH_ads)/(cp_s + q* cpg_i +"
                             " eps c_tot cpg/rho_b) = " << dTadAnn_[a]
                          << " K -- the all-heat-retained BOUND; "
                          << (uThAnn_ < uSh
                              ? "u_th < u_sh: the heat LAGS the isothermal"
                                " front, the coupled plateau sits BELOW"
                                " this bound and the warm bed breaks"
                                " through EARLIER"
                              : "u_th >= u_sh: the heat leads the front")
                          << " (u_sh,isothermal = " << uSh << " m/s)\n";
            }
        }
        for (std::size_t a = 0; a < nAds; ++a)
        {
            if (cIn_[a] <= 0.0) continue;
            const std::string& nm = compNames_[adsIdx_[a]];
            const scalar qs  = qStarFeed_(a);
            const scalar Rf  = eps_ + rhoB_ * qs / cIn_[a];
            if (k_[a] > 0.0)
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] " << nm
                          << ": q*(c_in) = " << qs << " mol/kg, R_f = eps +"
                             " rho_b q*/c_in = " << Rf << ", u_sh = u/R_f = "
                          << u_ / Rf << " m/s, t_st = (L/u) R_f = "
                          << (L_ / u_) * Rf << " s  <- expect the front"
                             " here (stoichiometric time, printed BEFORE"
                             " the run)\n";
            else
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] " << nm
                          << ": transport-only (k = 0) -- tracer mean"
                             " residence time L/u_i = "
                          << L_ * eps_ / u_ << " s\n";
        }

        scalar adv = 0.0, disp = 0.0, ldf = 0.0;
        const scalar rho = gershgorin_(adv, disp, ldf);
        const scalar dtBound = 0.5 * 2.78 / rho;
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] Gershgorin"
                     " bound on the RK4 step, term by term: advection"
                  << (secondOrder_ ? " 6 u_i/dz (van Leer stencil) = "
                                   : " 2 u_i/dz = ") << adv << " 1/s; dispersion 4 D_i/dz^2 = "
                  << disp << " 1/s; LDF k(1 + rho_b q*'(0)/eps) = " << ldf
                  << " 1/s  -> rho(J) <= " << rho << " 1/s, dt_RK4 <="
                     " safety*2.78/rho = " << dtBound
                  << " s (safety 0.5, declared)\n";
        if (ldf > 0.0)
        {
            scalar tScale = endTime_ - startTime_;
            for (std::size_t a = 0; a < nAds; ++a)
                if (tStoich_[a] > 0.0 && k_[a] > 0.0)
                    tScale = tStoich_[a];
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] stiffness:"
                         " |lambda_LDF| = " << ldf << " 1/s over a front"
                         " time of " << tScale << " s -> ratio "
                      << ldf * tScale
                      << (ldf * tScale > 1.0e3 ? "  (STIFF: Rosenbrock23"
                          " recommended -- timeStepping adaptive)"
                          : "  (mildly stiff)") << "\n";
        }
        if (adaptive_)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] time"
                         " integration: "
                      << (method_ == "Rodas4"
                              ? "Rodas4 (L-stable, order 4(3))"
                              : "Rosenbrock23 (L-stable)")
                      << ", sub-stepped by this unit in samplingInterval = "
                      << samplingInterval_ << " s chunks (declared"
                         " breakthrough-sampler resolution), rtol = " << rtol_
                      << ", atol per row (1e-9 c_in | 1e-9 q_ref | 1e-6"
                         " ledger scale).  The Gershgorin bound above is a"
                         " stiffness DIAGNOSTIC here, not a limit.\n";
        if (adaptive_)
        {
            if (jacobian_ == "blockTridiagonal")
            {
                buildOdeStructure_();
                const std::size_t nv = odeStructure_.blockSize;
                const std::size_t nB = odeStructure_.nBlocks;
                std::size_t nPad = 0;
                for (std::size_t r : odeStructure_.blockRows)
                    if (r == solver::ODEBlockStructure::kPad) ++nPad;
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] Jacobian:"
                             " solver.jacobian blockTridiagonal ("
                          << (jacobianDeclared_ ? "declared"
                                                : "stated default");
                if (secondOrder_)
                    std::cout << ") -- the van Leer stencil reaches two"
                                 " cells upstream, so the unit gathers TWO"
                                 " cells per block and DECLARES " << nB
                              << " blocks of " << nv << " unknowns ("
                              << nPad << " padding slots) and "
                              << y_.size() - (nB * nv - nPad);
                else
                    std::cout << ") -- each cell couples only to its two"
                                 " neighbors, so the unit DECLARES " << N_
                              << " blocks of " << nv << " unknowns (one per"
                                 " cell) and " << y_.size() - N_ * nv;
                std::cout << " border ledger rows; colored finite"
                             " differences cost " << nv * std::min<std::size_t>(3, nB)
                          << " derivative evaluations per Jacobian against "
                          << y_.size() << " dense, and W is factored by"
                             " block-Thomas.  The declaration is AUDITED"
                             " against a dense Jacobian on the first step"
                             " and refused if false.  `solver { jacobian"
                             " dense; }` integrates it dense.\n";
            }
            else
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] Jacobian:"
                             " solver.jacobian dense (declared) -- "
                          << y_.size() << " derivative evaluations per"
                             " Jacobian and a dense LU of W.\n";
        }
        if (writeProfiles_)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] axial profiles:"
                         " <t>/" << profileLeaf_() << " in every <t>/ this run"
                         " writes (solutionControl cadence), and 0/"
                      << profileLeaf_() << " at the start (columns z, "
                      << (ergun_ ? "P, " : "") << "c_i, q_i"
                      << (thermal_ ? ", T" : "") << ")\n";
        else
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] axial profiles:"
                         " NOT written -- solutionControl { write false; } is"
                         " declared, and the profiles are <t>/ files\n";
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] open-boundary"
                     " campaign accounting: materialInventory = bed hold-up"
                     " (gas + solid) + remaining DECLARED feed commitment"
                     " A u c_in (endTime - t); the raffinate leaves as a"
                     " continuous external-outlet ledger record\n";
        if (!ergun_) std::cout << "  [fixedBedAdsorber '" << name_ << "'] carrier"
                     " make-up stream: the constant-(u, P, T) closure ASSUMES"
                     " the outlet carrier flux stays constant while the bed"
                     " removes adsorbate, which implies carrier nobody fed"
                     " (at exactly the net uptake rate).  That matter is"
                     " booked as a NAMED INLET of the bed, `carrierMakeUp`,"
                     " one ledger record carrying exactly it -- so the"
                     " campaign mass and element balances close and the"
                     " stream is the explanation.  Its size is the"
                     " assumption's size: carrier_fabricated_mol and"
                     " carrier_makeup_rel (fraction of the matter fed);"
                     " `flowModel ergun` needs no such stream.\n";
        if (ergun_)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] energy (A4):"
                         " adsorption duty LEDGERED -- Q = Sum dH_ads*dn_ads"
                         " (exact state difference, isosteric heats from the"
                         " isotherm records), inventory priced gas +"
                         " (gas + dH_ads) adsorbed at the held T\n";
        else
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] energy: the"
                         " adsorption duty is ledgered, but the campaign"
                         " energy claim stays UNAVAILABLE under the"
                         " constant-(u, P, T) closure -- the fabricated"
                         " carrier's enthalpy is a real error of the flow"
                         " model (declare `flowModel ergun` to close it)\n";
    }

    // Fixed-step RK4 must sit under the printed bound -- REFUSED otherwise
    // (no silent sub-stepping crutch).
    if (!adaptive_)
    {
        scalar adv = 0.0, disp = 0.0, ldf = 0.0;
        const scalar dtBound = 0.5 * 2.78 / gershgorin_(adv, disp, ldf);
        if (deltaT_ > dtBound)
        {
            std::ostringstream os;
            os << std::setprecision(10)
               << "fixedBedAdsorber '" << name_ << "': timeStepping fixed"
                  " (explicit RK4) with deltaT = " << deltaT_
               << " s EXCEEDS the Gershgorin stability bound " << dtBound
               << " s (advection " << adv << " + dispersion " << disp
               << " + LDF " << ldf << " 1/s, safety 0.5).  Remedy: reduce"
                  " deltaT below the bound, or select `timeStepping"
                  " adaptive;` (Rosenbrock23, L-stable).";
            throw std::runtime_error(os.str());
        }
    }
}

// -----------------------------------------------------------------------
//  The declared Jacobian structure (ODEBlockStructure).  Block j holds the
//  rows of CELL j: every integrated gas concentration, every loading, and
//  in thermal mode the cell temperature and internal energy -- exactly what
//  rhs_ reads from cells j-1, j and j+1 to compute cell j (U_j reads its
//  neighbours' T and c through the face fluxes; nothing reads U_j).
//  Everything else (M_in, M_out, Q_wall, H_out) is a LEDGER row: it reads
//  the cells and nothing reads it, which is the border the integrator closes
//  directly.  The integrator audits this claim against a dense Jacobian and
//  refuses it if false.
// -----------------------------------------------------------------------
void FixedBedAdsorber::buildOdeStructure_()
{
    const std::size_t nFlow = ergun_ ? compNames_.size() : adsIdx_.size();
    const std::size_t nAds  = adsIdx_.size();
    const std::size_t nv    = nFlow + nAds + (thermal_ ? 2 : 0);
    //  C375: the van Leer stencil reads two cells upstream (face j-1/2 needs
    //  c_{j-2}), and two downstream on backflow, so ONE cell per block is no
    //  longer block-tridiagonal; TWO cells per block are (cells 2b and 2b+1
    //  read 2b-2 ... 2b+3, i.e. blocks b-1 ... b+1).  An odd cell count
    //  leaves the last block half filled with PADDING slots (identity rows
    //  of W, never perturbed).
    const std::size_t cpb   = secondOrder_ ? 2 : 1;      // cells per block
    const std::size_t nB    = (N_ + cpb - 1) / cpb;
    const std::size_t bs    = cpb * nv;
    odeStructure_ = solver::ODEBlockStructure{};
    odeStructure_.nBlocks   = nB;
    odeStructure_.blockSize = bs;
    odeStructure_.blockRows.assign(nB * bs, solver::ODEBlockStructure::kPad);
    for (std::size_t j = 0; j < N_; ++j)
    {
        std::size_t k = (j / cpb) * bs + (j % cpb) * nv;
        for (std::size_t i = 0; i < nFlow; ++i)
            odeStructure_.blockRows[k++] = i * N_ + j;
        for (std::size_t a = 0; a < nAds; ++a)
            odeStructure_.blockRows[k++] = qOffset_() + a * N_ + j;
        if (thermal_)
        {
            odeStructure_.blockRows[k++] = tOffset_() + j;
            odeStructure_.blockRows[k++] = uOffset_() + j;
        }
    }
    //  The ledger rows say what they read: M_in integrates the IMPOSED
    //  inlet flux (no cell), M_out the outlet face flux (the last cell).
    //  Q_wall sums every cell and is left undeclared (wide).  H_out (thermal)
    //  integrates the outlet face's enthalpy flux, which reads the last cell
    //  alone, exactly as M_out does.
    const long last = long((N_ - 1) / cpb);   // the block of the last cell
    for (std::size_t i = 0; i < nFlow; ++i)
    {
        odeStructure_.borderReads.push_back({inOffset_() + i, 0, -1});
        odeStructure_.borderReads.push_back({outOffset_() + i, last, last});
    }
    if (thermal_)
        odeStructure_.borderReads.push_back({hoOffset_(), last, last});
    structureAnnounced_ = false;
}

// -----------------------------------------------------------------------
//  Analytic helpers.
// -----------------------------------------------------------------------
std::size_t FixedBedAdsorber::qOffset_() const
{
    return (ergun_ ? compNames_.size() : adsIdx_.size()) * N_;
}

std::size_t FixedBedAdsorber::inOffset_() const
{
    return qOffset_() + adsIdx_.size() * N_;
}

std::size_t FixedBedAdsorber::outOffset_() const
{
    return inOffset_() + (ergun_ ? compNames_.size() : adsIdx_.size());
}

std::size_t FixedBedAdsorber::tOffset_() const
{
    return outOffset_() + (ergun_ ? compNames_.size() : adsIdx_.size());
}

std::size_t FixedBedAdsorber::qwOffset_() const
{
    return tOffset_() + N_;   // after the T rows (wallCooled only)
}

std::size_t FixedBedAdsorber::hoOffset_() const
{
    return tOffset_() + N_ + (wallCooled_ ? 1 : 0);   // thermal only
}

std::size_t FixedBedAdsorber::uOffset_() const
{
    return hoOffset_() + 1;   // the N cell internal energies (thermal only)
}

// -----------------------------------------------------------------------
//  C258: the thermal bed's ENERGY STATE.  Symbols (per m3 of BED):
//    eps        bed void fraction [-]
//    c_ij       gas concentration of species i in cell j [mol/m3 of gas]
//    q_aj       loading of adsorbing species a in cell j [mol/kg solid]
//    rho_b      bulk density [kg solid / m3 bed]
//    cp_s       declared solid heat capacity [J/(kg K)]
//    hs_i(T)    sensible ideal-gas enthalpy INT_{T_ref}^{T} Cp_ig,i dT
//               [J/mol], T_ref = the declared initial T_ (hSens_);
//               the formation datum is a per-species constant that the
//               species balances conserve on their own, so it is carried
//               by the material ledger and kept out of the state (which
//               keeps U well scaled for the error control)
//    dH_a       isosteric heat of adsorption [J/mol, < 0], constant -- the
//               van't Hoff datum of the isotherm record
//  The cell's internal energy, the conserved quantity:
//    U_j(T) = eps Sum_i c_ij (hs_i(T) - R T)          gas: u = h - RT
//           + rho_b Sum_a q_aj (hs_a(T) + dH_a)       adsorbed: h_gas + dH
//           + rho_b cp_s (T - T_ref)                  solid
//  and its heat capacity C_j = dU_j/dT
//           = eps Sum_i c_ij (Cp_ig,i - R) + rho_b Sum_a q_aj Cp_ig,a
//             + rho_b cp_s  > 0.
//  A constant dH_a in T means h_ads,a - h_gas,a is constant, i.e. the
//  adsorbed phase's Cp IS the gas's (Kirchhoff) -- the term the old
//  temperature form neglected while the vessel pricing carried it.
// -----------------------------------------------------------------------
scalar FixedBedAdsorber::hSens_(std::size_t i, scalar T) const
{
    if (!hasCpG_[i]) return 0.0;   // never present (refused at initialise)
    return thermo_->comp(i).cpIdealGas().H(T, 298.15) - hS0_[i];
}

scalar FixedBedAdsorber::cpG_(std::size_t i, scalar T) const
{
    if (i < hasCpG_.size() && !hasCpG_[i]) return 0.0;
    return thermo_->comp(i).cpIdealGas().Cp(T);
}

scalar FixedBedAdsorber::cellU_(const sVector& y, std::size_t j, scalar T,
                                scalar& C) const
{
    scalar U = rhoB_ * cpS_ * (T - T_);
    C = rhoB_ * cpS_;
    for (std::size_t i = 0; i < compNames_.size(); ++i)
    {
        const scalar c = y[i * N_ + j];
        if (c == 0.0) continue;
        U += eps_ * c * (hSens_(i, T) - constant::R * T);
        C += eps_ * c * (cpG_(i, T) - constant::R);
    }
    for (std::size_t a = 0; a < adsIdx_.size(); ++a)
    {
        const scalar q = y[qOffset_() + a * N_ + j];
        if (q == 0.0) continue;
        U += rhoB_ * q * (hSens_(adsIdx_[a], T) + dHAds_[a]);
        C += rhoB_ * q * cpG_(adsIdx_[a], T);
    }
    return U;
}

scalar FixedBedAdsorber::cellT_(const sVector& y, std::size_t j) const
{
    //  Isothermal: the declared constant.  Thermal (A5-T1): the cell's own
    //  state row, floored at 1 K so a transient undershoot can never feed
    //  the ideal-gas law a non-physical temperature.
    return thermal_ ? std::max(y[tOffset_() + j], scalar(1.0)) : T_;
}

void FixedBedAdsorber::projectT_(sVector& y) const
{
    //  C258: the conserved quantity is U_j; T_j is the integrator's working
    //  variable for the cell.  Both rows carry the SAME conservative
    //  balance (T's is U's by the chain rule), so they agree to within the
    //  integrator's local error; after each accepted chunk T_j is put back
    //  ON the energy it must have -- the root of U_j(T) = U_j state, by
    //  Newton from the integrated T_j (C_j = dU/dT > 0: rho_b cp_s alone
    //  guarantees it, so the root is unique).  Converged to 1e-9 T and
    //  polished by one more step, which lands at round-off.  The step is a
    //  projection onto the energy the finite-volume rows conserved: it
    //  never moves U, so the first law stays the identity the rows make it.
    for (std::size_t j = 0; j < N_; ++j)
    {
        const scalar Uj = y[uOffset_() + j] * uScale_;
        scalar T = std::max(y[tOffset_() + j], scalar(1.0));
        bool polish = false;
        for (int it = 0; it < 60; ++it)
        {
            scalar C = 0.0;
            const scalar r = cellU_(y, j, T, C) - Uj;
            if (!(C > 0.0)) break;
            const scalar dT = r / C;
            T = std::max(T - dT, scalar(1.0));
            if (polish) break;
            if (std::abs(dT) <= 1.0e-9 * T) polish = true;
        }
        y[tOffset_() + j] = T;
    }
}

scalar FixedBedAdsorber::mixingCupT_(const sVector& nKmol, scalar dHs,
                                     scalar Tguess) const
{
    //  The temperature at which the collected package (nKmol) holds the
    //  sensible enthalpy dHs [J] the H_out ledger integrated over the
    //  window: Sum_i n_i hs_i(T) = dHs.  This is the package's own mixing-
    //  cup temperature, so pricing it at (n, T) returns exactly the
    //  enthalpy that crossed the outlet face -- never an end-of-window
    //  cell T stamped on matter that left at other temperatures.
    scalar T = Tguess;
    bool polish = false;
    for (int it = 0; it < 60; ++it)
    {
        scalar g = -dHs, dg = 0.0;
        for (std::size_t i = 0; i < nKmol.size(); ++i)
        {
            if (nKmol[i] == 0.0) continue;
            g  += 1000.0 * nKmol[i] * hSens_(i, T);
            dg += 1000.0 * nKmol[i] * cpG_(i, T);
        }
        if (!(dg > 0.0)) return Tguess;   // net backflow: no cup to mix
        const scalar dT = g / dg;
        T = std::max(T - dT, scalar(1.0));
        if (polish) break;
        if (std::abs(dT) <= 1.0e-9 * T) polish = true;
    }
    //  A window whose flow reversed can ask for a temperature no gas has
    //  (the floor): it has no cup, and the outlet cell's T is the label.
    return (T > 1.0) ? T : Tguess;
}

scalar FixedBedAdsorber::pressureCell_(const sVector& y, std::size_t j) const
{
    scalar c = 0.0;
    for (std::size_t i = 0; i < compNames_.size(); ++i)
        c += std::max(y[i * N_ + j], scalar(0.0));
    return constant::R * cellT_(y, j) * c;
}

scalar FixedBedAdsorber::ergunVelocity_(scalar pLeft, scalar pRight,
                                        scalar distance, scalar Tface,
                                        const sVector& cLeft,
                                        const sVector& cRight) const
{
    const scalar dP = pLeft - pRight;
    if (dP == 0.0) return 0.0;

    sVector yMix(compNames_.size(), 0.0);
    scalar cSum = 0.0, rho = 0.0;
    for (std::size_t i = 0; i < compNames_.size(); ++i)
    {
        const scalar ci = 0.5 * (std::max(cLeft[i], scalar(0.0))
                               + std::max(cRight[i], scalar(0.0)));
        yMix[i] = ci;
        cSum += ci;
        rho += ci * thermo_->comp(i).MW() / 1000.0; // mol/m3 * kg/mol
    }
    if (cSum <= 0.0)
        //  A face with no gas carries no flux -- the correct physical
        //  limit, and the state that reaches it is a TRIAL state of the
        //  adaptive integrator overdraining a cell during blowdown (P1):
        //  returning 0 lets the local-error control reject that step,
        //  where the old hard throw killed the run mid-trial.  A real
        //  (accepted) zero-gas cell cannot exist at P > 0: P_j = R T c.
        return 0.0;
    for (scalar& yi : yMix) yi /= cSum;
    scalar mu = muGas_;
    if (!(muGas_ > 0.0))
    {
        //  Memo of the gas viscosity on the EXACT (T_, y) the face saw.  A
        //  Jacobian column perturbs a few cells, so most faces repeat the
        //  last evaluation's composition bit for bit; the same inputs give
        //  the same viscosityGas, so the result is byte-identical.
        std::string key(sizeof(scalar) * (yMix.size() + 1), '\0');
        std::memcpy(&key[0], &Tface, sizeof(scalar));
        std::memcpy(&key[sizeof(scalar)], yMix.data(),
                    sizeof(scalar) * yMix.size());
        auto it = muMemo_.find(key);
        if (it == muMemo_.end())
        {
            if (muMemo_.size() >= 8192) muMemo_.clear();
            it = muMemo_.emplace(std::move(key),
                                 thermo_->viscosityGas(Tface, yMix)).first;
        }
        mu = it->second;
    }
    const scalar de = sphericity_ * dParticle_;
    const ergun::Coefficients k = ergun::coefficients(eps_, de, mu, rho);   // one home
    const scalar a = k.viscous;
    const scalar b = k.inertial;
    const scalar g = std::abs(dP) / distance;
    const scalar root = std::sqrt(a * a + 4.0 * b * g);
    // 2g/(a+root) is algebraically the positive quadratic root without
    // cancellation and tends smoothly to Darcy's g/a as g or b -> 0.
    const scalar speed = (b > 0.0) ? 2.0 * g / (a + root) : g / a;
    return std::copysign(speed, dP);
}

scalar FixedBedAdsorber::qStarFeed_(std::size_t a) const
{
    // Competitive equilibrium loading at the FEED gas (all integrated
    // species at their feed partial pressures).  pMap_ values are scratch.
    for (std::size_t b = 0; b < adsIdx_.size(); ++b)
        pIt_[b]->second = cIn_[b] * constant::R * T_;
    return ads_->loading(compNames_[adsIdx_[a]], pMap_, T_);
}

// -----------------------------------------------------------------------
//  C375: the advected face value -- THE ONE HOME of the convection scheme.
//  Face f (1 <= f <= N-1) separates cell f-1 (left) and cell f (right).
//    upwind:  the upwind cell's value.
//    vanLeer: a linear profile reconstructed in the UPWIND cell, its slope
//             limited by van Leer (vanLeerSlope above), evaluated at the
//             face: c_L + s_L/2 for u >= 0, c_R - s_R/2 for u < 0.
//  The two ends of the bed, where a slope would need a cell that is not
//  there:
//    inlet  -- cell 0's slope reads the FEED c_in as the cell upstream of
//              it (the matter that enters is at c_in; the inlet face flux
//              itself stays the imposed Danckwerts u c_in);
//    outlet -- the last cell's slope reads a zero-gradient ghost (dc/dz =
//              0 at L), so the slope there is zero and the outlet face
//              carries the last cell's value, as the upwind scheme does.
// -----------------------------------------------------------------------
scalar FixedBedAdsorber::faceValue_(const sVector& y, std::size_t row0,
                                    std::size_t f, scalar uf,
                                    scalar cIn) const
{
    const scalar* c = &y[row0];
    if (uf >= 0.0)
    {
        const std::size_t L = f - 1;
        if (!secondOrder_) return c[L];
        const scalar cm = (L == 0) ? cIn : c[L - 1];
        return c[L] + 0.5 * vanLeerSlope(c[L] - cm, c[f] - c[L]);
    }
    const std::size_t R = f;
    if (!secondOrder_) return c[R];
    const scalar cp = (R + 1 < N_) ? c[R + 1] : c[R];
    return c[R] - 0.5 * vanLeerSlope(c[R] - c[R - 1], cp - c[R]);
}

scalar FixedBedAdsorber::numericalDispersion_() const
{
    //  The leading truncation term of the scheme's convective flux, read as
    //  a dispersion (interstitial basis).  Upwind: the face value c_L where
    //  the centred one is (c_L + c_R)/2 + O(dz^2), so the flux carries an
    //  extra -u (dz/2) dc/dz and, divided by eps, D_num = v dz/2.  A
    //  second-order reconstruction has no such term (its leading error is
    //  O(dz^2), dispersive, and the limiter falls back to first order only
    //  at extrema and fronts).
    if (secondOrder_) return 0.0;
    return 0.5 * (u_ / eps_) * dz_;
}

scalar FixedBedAdsorber::nCellsForTenth_() const
{
    //  D_num/D_L = (v L / (2 N D_L)) < 0.1  <=>  N > 5 v L / D_L = 5 Pe.
    if (dPhysAnn_ <= 0.0) return 0.0;
    return std::floor(5.0 * (u_ / eps_) * L_ / dPhysAnn_) + 1.0;
}

std::string FixedBedAdsorber::convectionSchemeSentence_() const
{
    std::ostringstream os;
    os << std::setprecision(4);
    if (!convectionDeclared_)
        os << "(stated default, operation.convectionScheme absent) ";
    if (dNumAnn_ <= 0.0)
    {
        os << convectionScheme_ << " (second order, van Leer-limited):"
              " no first-order numerical dispersion -- its leading error is"
              " O(dz^2); the declared D_L = Dax/eps = " << dPhysAnn_
           << " m2/s is the dispersion the front sees, except where the"
              " limiter falls back to first order at a front or an"
              " extremum";
        return os.str();
    }
    os << convectionScheme_ << " (first order) adds a NUMERICAL dispersion"
          " D_num = v dz/2 = " << dNumAnn_ << " m2/s (v = u/eps = "
       << u_ / eps_ << " m/s, dz = " << dz_ << " m) to the declared D_L ="
          " Dax/eps = " << dPhysAnn_ << " m2/s";
    if (dPhysAnn_ > 0.0)
        os << " -- ratio " << dNumAnn_ / dPhysAnn_ << "; nCells >= "
           << std::setprecision(10) << nCellsForTenth_()
           << " would bring it under 0.1";
    else
        os << " -- the bed declares no physical dispersion, so every bit of"
              " spreading is the grid's";
    os << ".  The front width, the breakthrough times and the unused bed"
          " length carry the grid's dispersion; the mean (stoichiometric"
          " time) does not";
    return os.str();
}

scalar FixedBedAdsorber::gershgorin_(scalar& adv, scalar& disp,
                                     scalar& ldf) const
{
    const scalar ui = u_ / eps_;
    const scalar Di = Dax_ / eps_;
    //  advection: the row sum of |d(flux divergence)/dc| over the stencil.
    //  Upwind: |dF/dc| = u per face, two faces -> 2u/dz.  van Leer: the
    //  face value c_L + s/2 has partial derivatives (-a, 1 + a - b, b) on
    //  (c_{L-1}, c_L, c_R) with a, b in [0, 1] (the limited slope's own
    //  derivatives, each between 0 and 2, halved), whose absolute sum is
    //  at most 3 -> 6u/dz (C375).
    adv  = (secondOrder_ ? 6.0 : 2.0) * ui / dz_;
    disp = 4.0 * Di / (dz_ * dz_);
    ldf  = 0.0;
    for (std::size_t a = 0; a < adsIdx_.size(); ++a)
    {
        if (k_[a] <= 0.0) continue;
        const IsothermModel* iso = ads_->isotherm(compNames_[adsIdx_[a]]);
        const scalar qprime0 = iso->dq_dp(T_, 0.0) * constant::R * T_; // m3/kg
        ldf = std::max(ldf, k_[a] * (1.0 + rhoB_ * qprime0 / eps_));
    }
    return adv + disp + ldf;
}

scalar FixedBedAdsorber::carrierFabricated_() const
{
    if (ergun_)
    {
        const std::size_t i = carrierIdx_;
        scalar cs = 0.0;
        for (std::size_t j = 0; j < N_; ++j) cs += y_[i * N_ + j];
        const scalar hold = eps_ * A_ * dz_ * cs;
        const scalar holdInitial = eps_ * A_ * L_ * c0All_[i];
        return y_[inOffset_() + i] + holdInitial
             - hold - y_[outOffset_() + i];
    }
    // Net uptake [mol] = the carrier moles the constant-(u, P, T)
    // difference closure has created so far (exact identity: d(fab)/dt =
    // rho_b A dz Sum dq/dt -- see materialInventory()).
    const std::size_t nAds = adsIdx_.size();
    scalar fab = 0.0;
    for (std::size_t a = 0; a < nAds; ++a)
    {
        scalar qs = 0.0;
        for (std::size_t j = 0; j < N_; ++j)
            qs += y_[nAds * N_ + a * N_ + j];
        fab += rhoB_ * A_ * dz_ * qs - rhoB_ * A_ * L_ * q0_[a];
    }
    return fab;
}

scalar FixedBedAdsorber::carrierCell_(std::size_t j) const
{
    scalar c = cTot_;
    for (std::size_t a = 0; a < adsIdx_.size(); ++a)
        c -= y_[a * N_ + j];
    return c;
}

// -----------------------------------------------------------------------
//  The audited FV stencil (spec section 2.3, implemented LITERALLY):
//  Danckwerts inlet as the imposed face flux F_1/2 = u*c_in; interior
//  faces upwind + central dispersion; outlet face advective only; source
//  rho_b*k*(q* - q) with NO (1-eps); ledger rows integrated in the ODE.
// -----------------------------------------------------------------------
sVector FixedBedAdsorber::rhs_(const sVector& y)
{
    const std::size_t nAds = adsIdx_.size();
    sVector dy(y.size(), 0.0);

    if (ergun_)
    {
        const std::size_t n = compNames_.size();
        const std::size_t qOff = qOffset_();

        // LDF source, with partial pressures derived from every integrated
        // gas concentration. Carrier matter can no longer be fabricated by
        // a difference closure because it owns its own continuity equation.
        // A5-T1: p_i and the isotherm are evaluated at the CELL's own T --
        // the van't Hoff machinery the records already carry, now fed the
        // local temperature instead of the declared constant.  The cell
        // temperatures and pressures are evaluated ONCE per call and read
        // by every term.
        sVector Tc(N_), Pc(N_);
        for (std::size_t j = 0; j < N_; ++j)
        {
            Tc[j] = cellT_(y, j);
            scalar c = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                c += std::max(y[i * N_ + j], scalar(0.0));
            Pc[j] = constant::R * Tc[j] * c;     // == pressureCell_(y, j)
        }
        for (std::size_t j = 0; j < N_; ++j)
        {
            const scalar Tj = Tc[j];
            for (std::size_t i = 0; i < n; ++i)
                pMap_[compNames_[i]] = std::max(y[i * N_ + j], scalar(0.0))
                                     * constant::R * Tj;
            for (std::size_t a = 0; a < nAds; ++a)
                if (k_[a] > 0.0)
                {
                    const scalar qs = ads_->loading(
                        compNames_[adsIdx_[a]], pMap_, Tj);
                    dy[qOff + a * N_ + j] = k_[a]
                        * (qs - y[qOff + a * N_ + j]);
                }
        }

        std::vector<sVector> flux(n, sVector(N_ + 1, 0.0));
        sVector uface(N_ + 1, 0.0);
        for (std::size_t i = 0; i < n; ++i)
            flux[i][0] = u_ * cInAll_[i]; // imposed Danckwerts inlet flux
        uface[0] = u_;

        //  cface[i][f]: the ADVECTED concentration at interior face f --
        //  the convection scheme's one answer, read by the species flux
        //  here and by the energy flux below (the advected moles carry
        //  their enthalpy, so the two must be the same moles).
        std::vector<sVector> cface(n, sVector(N_ + 1, 0.0));
        sVector cL(n), cR(n);
        for (std::size_t f = 1; f < N_; ++f)
        {
            for (std::size_t i = 0; i < n; ++i)
            {
                cL[i] = y[i * N_ + f - 1];
                cR[i] = y[i * N_ + f];
            }
            //  C451: the gas viscosity is taken at the FACE's own T (the
            //  mean of its two cells; the declared T_ when isothermal).
            const scalar uf = ergunVelocity_(Pc[f - 1], Pc[f], dz_,
                                             0.5 * (Tc[f - 1] + Tc[f]),
                                             cL, cR);
            uface[f] = uf;
            for (std::size_t i = 0; i < n; ++i)
            {
                const scalar cup = secondOrder_
                    ? faceValue_(y, i * N_, f, uf, cInAll_[i])
                    : (uf >= 0.0 ? cL[i] : cR[i]);
                cface[i][f] = cup;
                flux[i][f] = uf * cup - Dax_ * (cR[i] - cL[i]) / dz_;
            }
        }
        for (std::size_t i = 0; i < n; ++i)
            cL[i] = cR[i] = y[i * N_ + N_ - 1];
        const scalar uOut = ergunVelocity_(Pc[N_ - 1], Pout_,
                                           0.5 * dz_, Tc[N_ - 1], cL, cR);
        uface[N_] = uOut;
        //  Backflow through the outlet face comes from the DOWNSTREAM
        //  reservoir: the feed composition at the feed T (the convention),
        //  at the reservoir's OWN pressure P_out -- c_in P_out/P_feed.  The
        //  factor is exactly 1 until a P1 outlet switch moves P_out; before
        //  C258 it was missing, so a drained bed at rest drew its backflow
        //  at the FEED density (twice the bed's after batch25's halving),
        //  and the round-off flicker of u about zero pumped matter and heat
        //  in and out of the outlet cell.
        const scalar resFactor = Pout_ / P_;
        for (std::size_t i = 0; i < n; ++i)
            flux[i][N_] = uOut * (uOut >= 0.0 ? cL[i]
                                              : cInAll_[i] * resFactor);

        for (std::size_t i = 0; i < n; ++i)
        {
            auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), i);
            const bool adsorbing = (ait != adsIdx_.end());
            const std::size_t a = adsorbing
                ? static_cast<std::size_t>(ait - adsIdx_.begin()) : 0;
            for (std::size_t j = 0; j < N_; ++j)
            {
                const scalar source = adsorbing
                    ? rhoB_ * dy[qOff + a * N_ + j] : 0.0;
                dy[i * N_ + j] = ((flux[i][j] - flux[i][j + 1]) / dz_
                                  - source) / eps_;
            }
            dy[inOffset_() + i]  = A_ * flux[i][0];
            dy[outOffset_() + i] = A_ * flux[i][N_];
        }

        // -------------------------------------------------------------
        //  THE ENERGY ROWS, CONSERVATIVE (C258).  Cell j of volume
        //  A dz holds the internal energy U_j defined at cellU_ (gas
        //  eps c_i (hs_i - R T), adsorbed rho_b q_a (hs_a + dH_a), solid
        //  rho_b cp_s (T - T_ref)).  Its balance is a finite volume,
        //  exactly like the species rows:
        //
        //    dU_j/dt = (E_{j-1/2} - E_{j+1/2}) / dz  -  h a_w (T_j - T_w)
        //
        //    E_f = Sum_i F_i,f hs_i(T_f)    [J/(m2 s)]
        //
        //  F_i,f is THE SAME species flux the material rows just used
        //  (mol/(m2 s)), each mole carrying an enthalpy read at ONE face
        //  temperature T_f: the advected moles the upwind side's (the
        //  upwind cell by the sign of the face velocity, the feed at
        //  T_feed through the inlet face, the downstream reservoir at
        //  T_feed on outlet backflow -- the species flux's own
        //  convention), the dispersed moles the mean of the two cells'
        //  (they move down their own gradient whatever the sign of u, and
        //  an upwind price would make E_f jump each time u crosses zero).
        //  ONE E_f is shared by the two cells of each face, so
        //
        //    Sum_j A dz dU_j/dt = A E_in - A E_out - Q_wall rate
        //
        //  is an identity of the discrete equations.  The U_j rows are
        //  integrated in exactly that form, with the outlet flux into the
        //  H_out ledger row (A E_out, the M_out pattern) and the wall heat
        //  into Q_wall: their sum is a LINEAR invariant of the ODE, which
        //  the Rosenbrock stages preserve at any step size up to the
        //  round-off of their finite-difference Jacobian -- energy is
        //  conserved by construction (the thermal witnesses close to 1e-15
        //  of the energy moved; batch25's blowdown, which moves 2.3 J
        //  against ~200 J of gross holdup energy, to 4e-10).  The U rows
        //  are stored divided by uScale_ (see initialise).  There is no explicit
        //  heat-of-adsorption or expansion source: both live inside U.
        //
        //  THE TEMPERATURE ROW is the same balance read through the chain
        //  rule, dU_j/dt = Sum_i eps (hs_i - R T) dc_ij/dt
        //                + Sum_a rho_b (hs_a + dH_a) dq_aj/dt + C_j dT_j/dt:
        //
        //    C_j dT_j/dt = dU_j/dt - Sum_i eps (hs_i - R T) dc_ij/dt
        //                          - Sum_a rho_b (hs_a + dH_a) dq_aj/dt
        //
        //  It drives the physics (p, the isotherm, Ergun) and is projected
        //  back onto U after every chunk (projectT_), so the two never
        //  part by more than one chunk's local error -- and the campaign
        //  balance prices U, not the drift.  (Integrating U ALONE, with T
        //  recovered by Newton inside every evaluation, was built first: it
        //  closes to round-off too, but a bed at rest after a blowdown then
        //  needs ~40 times the steps, the recovered T coupling every
        //  species row -- an absent one included -- to the energy state.)
        //
        //  WHAT THE OLD TEMPERATURE FORM WAS.  Substituting the species
        //  rows (eps dc_i/dt = -dF_i/dz - rho_b dq_i/dt) into the chain
        //  rule above gives, in the continuum,
        //
        //    C_j dT_j/dt = -Sum_i F_i dhs_i/dz          (1) advected heat
        //                + rho_b Sum_a (-dH_a) dq_a/dt  (2) adsorption heat
        //                + eps R T dc_tot/dt            (3) expansion work
        //                - h a_w (T - T_w)              (4) wall
        //
        //  with C_j = eps c_tot cv_g + rho_b Sum q_a Cp_a + rho_b cp_s.
        //  That is the old row term by term: its `adv` was (1) with the
        //  advective part of F only and Cp_up (T_up - T_j) for the
        //  enthalpy difference, its `src` was (2), its `expand` was (3)
        //  and its `wall` (4); its denominator lacked rho_b Sum q_a Cp_a.
        //  Each departure is small in the continuum, but no discrete
        //  energy was balanced by it: the cells did not telescope, and
        //  through batch25's blowdown the first law missed by 7.9 % of the
        //  energy moved, at every step size.
        // -------------------------------------------------------------
        if (thermal_)
        {
            const std::size_t tOff = tOffset_();
            const std::size_t uOff = uOffset_();
            sVector E(N_ + 1, 0.0);                     // J/(m2 s)
            //  Boundary faces carry advection only (the imposed feed flux
            //  at T_feed; the outlet upwind, the reservoir's gas at T_feed
            //  on backflow).
            for (std::size_t i = 0; i < n; ++i)
            {
                if (flux[i][0] != 0.0)
                    E[0] += flux[i][0] * hSens_(i, Tfeed_);
                if (flux[i][N_] != 0.0)
                    E[N_] += flux[i][N_] * hSens_(i,
                        (uface[N_] >= 0.0) ? Tc[N_ - 1] : Tfeed_);
            }
            //  Interior faces: advected moles at the upwind T, dispersed
            //  moles at the mean of the two cells' enthalpies.
            for (std::size_t f = 1; f < N_; ++f)
            {
                const scalar uf = uface[f];
                const scalar TL = Tc[f - 1], TR = Tc[f];
                const scalar Tup = (uf >= 0.0) ? TL : TR;
                scalar e = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                {
                    const scalar cl = y[i * N_ + f - 1];
                    const scalar cr = y[i * N_ + f];
                    const scalar adv = uf * cface[i][f];
                    const scalar disp = -Dax_ * (cr - cl) / dz_;
                    if (adv != 0.0) e += adv * hSens_(i, Tup);
                    if (disp != 0.0)
                        e += disp * 0.5 * (hSens_(i, TL) + hSens_(i, TR));
                }
                E[f] = e;
            }
            for (std::size_t j = 0; j < N_; ++j)
            {
                const scalar Tj = Tc[j];
                //  T2: the wall term -h a_w (T_j - T_wall), and the SAME
                //  heat accumulating in the Q_wall ledger state (one ODE,
                //  telescopic -- the M_in/M_out pattern).
                scalar wall = 0.0;                      // J/(m3 s)
                if (wallCooled_)
                {
                    wall = wallH_ * wallAv_ * (Tj - wallTw_);
                    dy[qwOffset_()] += wall * A_ * dz_; // W
                }
                const scalar dU = (E[j] - E[j + 1]) / dz_ - wall;
                dy[uOff + j] = dU / uScale_;

                //  The chain rule: what of dU went into moving matter
                //  (gas and adsorbed, each at its own molar energy), the
                //  rest into the cell's temperature through C_j.
                scalar C = 0.0;
                cellU_(y, j, Tj, C);
                scalar moved = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                    moved += eps_ * (hSens_(i, Tj) - constant::R * Tj)
                           * dy[i * N_ + j];
                for (std::size_t a = 0; a < nAds; ++a)
                    moved += rhoB_ * (hSens_(adsIdx_[a], Tj) + dHAds_[a])
                           * dy[qOff + a * N_ + j];
                dy[tOff + j] = (dU - moved) / C;
            }
            dy[hoOffset_()] = A_ * E[N_];               // W, sensible basis
        }
        return dy;
    }

    // Pass 1: LDF source dq/dt per (species, cell) -- the competitive q*
    // comes from Adsorbent::loading, the ONE isotherm locus (never
    // reimplemented here).
    for (std::size_t j = 0; j < N_; ++j)
    {
        bool anyK = false;
        for (std::size_t a = 0; a < nAds; ++a)
        {
            pIt_[a]->second = y[a * N_ + j] * constant::R * T_;   // Pa
            if (k_[a] > 0.0) anyK = true;
        }
        if (!anyK) continue;   // transport-only: solid frozen, dq = 0
        for (std::size_t a = 0; a < nAds; ++a)
        {
            if (k_[a] <= 0.0) continue;
            const scalar qs =
                ads_->loading(compNames_[adsIdx_[a]], pMap_, T_);
            dy[nAds * N_ + a * N_ + j] =
                k_[a] * (qs - y[nAds * N_ + a * N_ + j]);
        }
    }

    // Pass 2: conservative flux divergence + source per species.
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const scalar* c  = &y[a * N_];
        const scalar* dq = &dy[nAds * N_ + a * N_];
        scalar*       dc = &dy[a * N_];
        const scalar  ci = cIn_[a];

        if (secondOrder_)
        {
            //  C375: the same finite volume with REconstructed face values.
            //  F_{1/2} = u c_in imposed (Danckwerts), interior faces
            //  u c_face - Dax (c_R - c_L)/dz with c_face from faceValue_,
            //  outlet face u c_N (zero gradient: the reconstruction there
            //  IS the last cell's value).  One face flux leaves one cell
            //  and enters the next, so the sum telescopes exactly.
            sVector F(N_ + 1);
            F[0] = u_ * ci;
            for (std::size_t f = 1; f < N_; ++f)
                F[f] = u_ * faceValue_(y, a * N_, f, u_, ci)
                     - Dax_ * (c[f] - c[f - 1]) / dz_;
            F[N_] = u_ * c[N_ - 1];
            for (std::size_t j = 0; j < N_; ++j)
                dc[j] = ((F[j] - F[j + 1]) / dz_ - rhoB_ * dq[j]) / eps_;
            dy[2 * nAds * N_ + a]        = A_ * F[0];
            dy[2 * nAds * N_ + nAds + a] = A_ * F[N_];
            continue;
        }

        // cell 1 (j = 0): F_1/2 = u*c_in imposed (Danckwerts, exact
        // conservative form -- no ghost cell)
        dc[0] = ((u_ * ci - u_ * c[0] + Dax_ * (c[1] - c[0]) / dz_) / dz_
                 - rhoB_ * dq[0]) / eps_;

        // interior cells j = 2 ... N-1
        for (std::size_t j = 1; j + 1 < N_; ++j)
            dc[j] = ((u_ * (c[j - 1] - c[j])
                      + Dax_ * (c[j + 1] - 2.0 * c[j] + c[j - 1]) / dz_) / dz_
                     - rhoB_ * dq[j]) / eps_;

        // cell N: outlet face F_{N+1/2} = u*c_N (dc/dz|L = 0 -- no
        // dispersive term through the outlet)
        dc[N_ - 1] = ((u_ * (c[N_ - 2] - c[N_ - 1])
                       - Dax_ * (c[N_ - 1] - c[N_ - 2]) / dz_) / dz_
                      - rhoB_ * dq[N_ - 1]) / eps_;

        // Ledger rows (mol; area included): dM_in = A u c_in,
        // dM_out = A F_{N+1/2} = A u c_N -- part of the SAME ODE, so the
        // closure is telescopic, never a posterior quadrature (gate G3).
        dy[2 * nAds * N_ + a]        = A_ * u_ * ci;
        dy[2 * nAds * N_ + nAds + a] = A_ * u_ * c[N_ - 1];
    }

    return dy;
}

// -----------------------------------------------------------------------
//  Commit + sampling.
// -----------------------------------------------------------------------
void FixedBedAdsorber::commit_(const sVector& y)
{
    y_ = y;
    const std::size_t nAds = adsIdx_.size();
    std::fill(state_.n.begin(), state_.n.end(), 0.0);
    if (ergun_)
    {
        scalar pAvg = 0.0;
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            scalar cs = 0.0;
            for (std::size_t j = 0; j < N_; ++j) cs += y_[i * N_ + j];
            state_.n[i] = eps_ * A_ * dz_ * cs / 1000.0;
        }
        for (std::size_t j = 0; j < N_; ++j) pAvg += pressureCell_(y_, j);
        if (thermal_)
        {
            scalar tAvg = 0.0;
            for (std::size_t j = 0; j < N_; ++j) tAvg += cellT_(y_, j);
            state_.T = tAvg / static_cast<scalar>(N_);   // vessel readout
        }
        else
            state_.T = T_;
        state_.P = pAvg / static_cast<scalar>(N_);
        return;
    }
    scalar cSum = 0.0;   // Sum over cells and species of integrated c
    for (std::size_t a = 0; a < nAds; ++a)
    {
        scalar cs = 0.0;
        for (std::size_t j = 0; j < N_; ++j) cs += y_[a * N_ + j];
        cSum += cs;
        state_.n[adsIdx_[a]] = eps_ * A_ * dz_ * cs / 1000.0;   // kmol, gas
    }
    state_.n[carrierIdx_] =
        eps_ * A_ * (L_ * cTot_ - dz_ * cSum) / 1000.0;         // kmol
    state_.T = T_;
    state_.P = P_;
}

void FixedBedAdsorber::sample_(scalar t)
{
    const std::size_t nAds = adsIdx_.size();
    const scalar dt = t - tPrev_;
    if (dt <= 0.0) return;
    //  C375: the scheme's witnesses -- outlet moments by the trapezoid over
    //  this chunk (they run through feed switches: a pulse IS a switch),
    //  and the field's extremes at this instant.
    if (schemeDiagnostics_)
        for (std::size_t a = 0; a < nAds; ++a)
        {
            const std::size_t r = (ergun_ ? adsIdx_[a] : a) * N_;
            const scalar c0 = cOutPrev_[a], c1 = y_[r + N_ - 1];
            mom0_[a] += 0.5 * (c0 + c1) * dt;
            mom1_[a] += 0.5 * (tPrev_ * c0 + t * c1) * dt;
            mom2_[a] += 0.5 * (tPrev_ * tPrev_ * c0 + t * t * c1) * dt;
            cOutPrev_[a] = c1;
            cFeedMax_[a] = std::max(cFeedMax_[a], cIn_[a]);
            if (cIn_[a] > 0.0)
                qStarFeedMax_[a] = std::max(qStarFeedMax_[a], qStarFeed_(a));
            const std::size_t rq = qOffset_() + a * N_;
            for (std::size_t j = 0; j < N_; ++j)
            {
                cMaxField_[a] = std::max(cMaxField_[a], y_[r + j]);
                cMinField_[a] = std::min(cMinField_[a], y_[r + j]);
                qMaxField_[a] = std::max(qMaxField_[a], y_[rq + j]);
                qMinField_[a] = std::min(qMinField_[a], y_[rq + j]);
            }
        }
    for (std::size_t a = 0; a < nAds; ++a)
    {
        //  A switched feed changes the sampler's reference basis: the
        //  crossings/integral stay FROZEN at their pre-switch values (they
        //  describe the first feed step, which is well-defined); the
        //  desorption wave itself lives on in c_out/y_out.
        if (cIn_[a] <= 0.0 || feedSwitched_[a]) continue;
        const scalar f = y_[(ergun_ ? adsIdx_[a] : a) * N_ + N_ - 1] / cIn_[a];
        integral_[a] += 0.5 * ((1.0 - fPrev_[a]) + (1.0 - f)) * dt;
        auto cross = [&](scalar level, scalar& tc)
        {
            if (tc >= 0.0 || f < level) return;
            tc = (f > fPrev_[a])
                ? tPrev_ + (level - fPrev_[a]) * dt / (f - fPrev_[a])
                : t;
        };
        cross(0.05, tCross5_[a]);
        const bool had50 = (tCross50_[a] >= 0.0);
        cross(0.50, tCross50_[a]);
        cross(0.95, tCross95_[a]);
        // The stoichiometric comparison, PRINTED the moment the front
        // arrives: the pre-run t_st claim meets the computed t_50.
        if (!had50 && tCross50_[a] >= 0.0 && tStoich_[a] > 0.0
            && k_[a] > 0.0 && verbosity_ >= 2)
        {
            const scalar dev =
                (tCross50_[a] - tStoich_[a]) / tStoich_[a];
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] "
                      << compNames_[adsIdx_[a]]
                      << ": front arrived -- t_50 = " << std::setprecision(10)
                      << tCross50_[a] << " s vs stoichiometric t_st = "
                      << tStoich_[a] << " s (deviation "
                      << std::setprecision(3) << dev * 100.0
                      << "%; LDF + dispersion set the width, stoichiometry"
                         " sets the centre)\n";
        }
        fPrev_[a] = f;
    }
    tPrev_ = t;
}

// -----------------------------------------------------------------------
//  Time integration, OWNED by the unit.
// -----------------------------------------------------------------------
void FixedBedAdsorber::rk4Step_(scalar dt)
{
    sVector& y = y_;
    const auto k1 = rhs_(y);
    sVector ytmp(y.size());
    for (std::size_t i = 0; i < y.size(); ++i)
        ytmp[i] = y[i] + 0.5 * dt * k1[i];
    const auto k2 = rhs_(ytmp);
    for (std::size_t i = 0; i < y.size(); ++i)
        ytmp[i] = y[i] + 0.5 * dt * k2[i];
    const auto k3 = rhs_(ytmp);
    for (std::size_t i = 0; i < y.size(); ++i)
        ytmp[i] = y[i] + dt * k3[i];
    const auto k4 = rhs_(ytmp);
    for (std::size_t i = 0; i < y.size(); ++i)
        y[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);
}

void FixedBedAdsorber::holdAbsentAtZero_(sVector& y) const
{
    //  CI-00 (2026-11-13).  A component nothing feeds or holds has the exact
    //  answer zero, and every term of its own rows is exactly zero; but the
    //  Rosenbrock W solve pivots by magnitude, and on some math libraries a
    //  last-bit change in one pow() leaves 1e-25 mol of it in the bed and in
    //  the outlet ledger.  Its gas, loading and two ledger rows are put back
    //  on the exact answer after every accepted chunk (announced once at
    //  initialise); the round-off they carried is far below eps of the rows
    //  in play, so no other row is touched.
    for (std::size_t i = 0; i < compNames_.size(); ++i)
    {
        if (inPlay_[i]) continue;
        auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), i);
        const bool adsorbing = (ait != adsIdx_.end());
        const std::size_t a = adsorbing
            ? static_cast<std::size_t>(ait - adsIdx_.begin()) : 0;
        if (!ergun_ && !adsorbing) continue;     // the by-difference carrier
        const std::size_t g = ergun_ ? i : a;
        for (std::size_t j = 0; j < N_; ++j)
        {
            y[g * N_ + j] = 0.0;
            if (adsorbing) y[qOffset_() + a * N_ + j] = 0.0;
        }
        y[inOffset_() + g]  = 0.0;
        y[outOffset_() + g] = 0.0;
    }
}

void FixedBedAdsorber::releaseIfFed_(std::size_t ci)
{
    //  CI-00: a recipe that feeds a held component releases it -- from this
    //  instant it is integrated, and its closure has a scale.
    if (inPlay_[ci] || !(cInAll_[ci] > 0.0)) return;
    inPlay_[ci] = true;
    if (verbosity_ >= 1)
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] component '"
                  << compNames_[ci] << "' is fed from t = " << tNow_
                  << " s on: released from the zero hold, integrated from"
                     " here.\n";
}

void FixedBedAdsorber::step(scalar t, scalar dt)
{
    if (dt <= 0.0) return;

    if (!adaptive_)
    {
        // Fixed explicit RK4 at the case deltaT (validated against the
        // Gershgorin bound at start-up); sampling = every step.
        rk4Step_(dt);
        holdAbsentAtZero_(y_);         // CI-00 (exact already: no solve)
        commit_(y_);
        sample_(t + dt);
        return;
    }

    // Adaptive: the stiff Rosenbrock23 sweeps [t, t+dt] in chunks of
    // samplingInterval so the breakthrough sampler sees every chunk end.
    if (!solver::ODEIntegrator::known(method_))
        solver::ODEIntegrator::registerBuiltins();
    auto integ = solver::ODEIntegrator::New(method_);

    solver::DerivFn f =
        [this](scalar /*tt*/, const sVector& yy) { return rhs_(yy); };

    const std::size_t nAds = adsIdx_.size();
    std::size_t acc = 0, rej = 0;
    scalar tl = t;
    const scalar tEnd = t + dt;
    while (tl < tEnd - 1.0e-12 * std::max(std::abs(tEnd), 1.0))
    {
        const scalar sub = std::min(samplingInterval_, tEnd - tl);
        solver::ODEControls ctrl;
        ctrl.atol      = atol_;
        ctrl.rtol      = rtol_;
        ctrl.hInit     = (hCarry_ > 0.0) ? std::min(hCarry_, sub) : 0.0;
        ctrl.positiveRows.assign((ergun_ ? compNames_.size() + nAds : 2 * nAds) * N_, true);
        //  CI-00: a row held at zero is not guarded (its round-off is reset
        //  after the chunk; rejecting a step for it would let round-off
        //  steer the step sequence of the species that ARE in play).
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            if (inPlay_[i]) continue;
            auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), i);
            const bool adsorbing = (ait != adsIdx_.end());
            const std::size_t a = adsorbing
                ? static_cast<std::size_t>(ait - adsIdx_.begin()) : 0;
            if (!ergun_ && !adsorbing) continue;
            const std::size_t g = ergun_ ? i : a;
            for (std::size_t j = 0; j < N_; ++j)
            {
                ctrl.positiveRows[g * N_ + j] = false;
                if (adsorbing)
                    ctrl.positiveRows[qOffset_() + a * N_ + j] = false;
            }
        }
        //  C375: the van Leer flux is nonlinear, and the Rosenbrock stages
        //  put the clean bed ahead of a front a round-off below zero; that
        //  is accepted (unclipped: the ledger stays exact) down to -atol,
        //  and anything below still rejects the step.
        ctrl.positiveWithinAtol = secondOrder_;
        ctrl.verbosity = 0;               // the unit prints its own summary
        if (jacobian_ == "blockTridiagonal")
        {
            if (!odeStructure_.declared()) buildOdeStructure_();
            ctrl.structure = &odeStructure_;
        }
        const auto st = integ->integrate(y_, tl, tl + sub, f, ctrl);
        if (!st.ok)
        {
            std::ostringstream os;
            os << "fixedBedAdsorber '" << name_ << "': " << method_ << " gave up"
                  " at t = " << tl << " s (" << st.failure << ") --"
                  " loosen rtol, refine the mesh, or reduce"
                  " samplingInterval";
            throw std::runtime_error(os.str());
        }
        //  Warm-start the next chunk from the step the controller PROPOSED,
        //  not from the one it grew out of the step shortened to land on
        //  the chunk end (that one overshoots, and the first step of every
        //  chunk was rejected for it: 5274 of 20139 steps, each paying a
        //  full Jacobian, measured on batch13 before the change).
        hCarry_ = (st.hNext > 0.0) ? st.hNext : st.hLast;
        acc += st.accepted;
        rej += st.rejected;
        if (ctrl.structure && odeStructure_.audited && !structureAnnounced_)
        {
            structureAnnounced_ = true;
            std::ostringstream os;   // its own stream: cout's format stays
            os << "  [fixedBedAdsorber '" << name_ << "'] Jacobian"
                  " structure VERIFIED on the first step ("
               << odeStructure_.nBlocks << " blocks of "
               << odeStructure_.blockSize << ", "
               << y_.size() - (odeStructure_.nBlocks
                              * odeStructure_.blockSize
                              - std::size_t(std::count(
                                    odeStructure_.blockRows.begin(),
                                    odeStructure_.blockRows.end(),
                                    solver::ODEBlockStructure::kPad)))
               << " border rows): max |J| outside it = "
               << std::scientific << std::setprecision(2)
               << odeStructure_.offStructureMax
               << " against " << odeStructure_.inStructureMax
               << " inside; colored vs dense in the bands = "
               << odeStructure_.coloredMismatch
               << " (audit: " << odeStructure_.auditEvals
               << " dense evaluations, once)\n";
            if (verbosity_ >= 1) std::cout << os.str();
        }
        tl  += sub;
        holdAbsentAtZero_(y_);         // CI-00: before T is re-projected
        if (thermal_) projectT_(y_);   // C258: T back onto the conserved U
        commit_(y_);
        sample_(tl);
    }
    if (verbosity_ >= 3)
        std::cout << "  [fixedBedAdsorber '" << name_ << "'] t = "
                  << std::setprecision(6) << tEnd << " s: " << method_ << " "
                  << acc << " accepted, " << rej << " rejected sub-steps,"
                     " h_next = " << hCarry_ << " s"
                  << (odeStructure_.audited && jacobian_ == "blockTridiagonal"
                      ? "; cumulative: " + std::to_string(odeStructure_.jacobians)
                        + " colored Jacobians, "
                        + std::to_string(odeStructure_.jacobianEvals)
                        + " evaluations, "
                        + std::to_string(odeStructure_.borderEvals)
                        + " border products"
                      : std::string())
                  << "\n";
}

// -----------------------------------------------------------------------
//  Profiles: <name>.profile, a RESULT of one instant (nothing reads it back).
//  One text, two roads to the disk: the snapshot writer publishes it with
//  every <t>/ (instantFiles); 0/ is the authored state, which the driver
//  never publishes, so the start profile is the unit's one direct write.
// -----------------------------------------------------------------------
std::string FixedBedAdsorber::profileLeaf_() const
{
    //  A unit may be named with a '/'; a file of the instant may not be.
    std::string leaf = name_ + ".profile";
    std::replace(leaf.begin(), leaf.end(), '/', '.');
    return leaf;
}

std::vector<std::pair<std::string, std::string>>
FixedBedAdsorber::instantFiles(scalar t) const
{
    if (!writeProfiles_) return {};
    return {{profileLeaf_(), profileText_(t)}};
}

void FixedBedAdsorber::writeStartProfile_(scalar t) const
{
    const std::string dir = SolutionWriter::formatTime(t);
    std::error_code ec;
    std::filesystem::create_directories(dir, ec);
    std::ofstream f(dir + "/" + profileLeaf_());
    f << profileText_(t);
    f.close();
    //  Profile IO never kills the physics run; it does not fail in silence.
    if (!f)
        std::cerr << "WARNING: fixedBedAdsorber '" << name_ << "': " << dir
                  << "/" << profileLeaf_() << " could not be written.\n";
}

std::string FixedBedAdsorber::profileText_(scalar t) const
{
    std::ostringstream f;
    const std::size_t nAds = adsIdx_.size();
    f << "# fixedBedAdsorber '" << name_ << "' axial profile at t = " << t
      << " s  (z [m]; c [mol/m3]; q [mol/kg])\n";
    f << "z";
    if (ergun_) f << " P";
    if (ergun_)
        for (const auto& nm : compNames_) f << " c_" << nm;
    else
    {
        for (std::size_t a = 0; a < nAds; ++a)
            f << " c_" << compNames_[adsIdx_[a]];
        f << " c_" << compNames_[carrierIdx_];
    }
    for (std::size_t a = 0; a < nAds; ++a)
        f << " q_" << compNames_[adsIdx_[a]];
    if (thermal_) f << " T";
    f << "\n" << std::setprecision(10);
    for (std::size_t j = 0; j < N_; ++j)
    {
        f << (static_cast<scalar>(j) + 0.5) * dz_;
        if (ergun_) f << " " << pressureCell_(y_, j);
        if (ergun_)
            for (std::size_t i = 0; i < compNames_.size(); ++i)
                f << " " << y_[i * N_ + j];
        else
        {
            for (std::size_t a = 0; a < nAds; ++a)
                f << " " << y_[a * N_ + j];
            f << " " << carrierCell_(j);
        }
        for (std::size_t a = 0; a < nAds; ++a)
            f << " " << y_[qOffset_() + a * N_ + j];
        if (thermal_) f << " " << cellT_(y_, j);
        f << "\n";
    }
    return f.str();
}

sVector FixedBedAdsorber::cycleState() const
{
    //  c rows + q rows + (thermal) T rows -- everything up to the ledger
    //  block.  inOffset_() is exactly where the accumulators begin, so the
    //  cut is the layout's own boundary and cannot drift from it.
    sVector s(y_.begin(), y_.begin() + static_cast<long>(inOffset_()));
    if (thermal_)
        for (std::size_t j = 0; j < N_; ++j)
            s.push_back(cellT_(y_, j));
    return s;
}

void FixedBedAdsorber::noteTimeAdvanced(scalar t)
{
    tNow_ = t;
    //  The driver's own test for the instant it does not publish.
    if (writeProfiles_ && !startProfileDone_ && std::abs(t) <= 1.0e-9)
    {
        startProfileDone_ = true;
        writeStartProfile_(t);
    }
}

// -----------------------------------------------------------------------
//  Campaign accounting (open boundary -- see class header).
// -----------------------------------------------------------------------
sVector FixedBedAdsorber::materialInventory() const
{
    const std::size_t nAds = adsIdx_.size();
    sVector inv(state_.n.size(), 0.0);
    if (ergun_)
    {
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            scalar cs = 0.0, qs = 0.0;
            for (std::size_t j = 0; j < N_; ++j) cs += y_[i * N_ + j];
            auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), i);
            if (ait != adsIdx_.end())
            {
                const std::size_t a = static_cast<std::size_t>(ait - adsIdx_.begin());
                for (std::size_t j = 0; j < N_; ++j)
                    qs += y_[qOffset_() + a * N_ + j];
            }
            const scalar holdup = eps_ * A_ * dz_ * cs + rhoB_ * A_ * dz_ * qs;
            //  Remaining commitment at the CURRENT feed over the remaining
            //  window.  For a constant feed this equals total - M_in exactly
            //  (M_in = A u c_in (t - start), telescopic); under an A5 feed
            //  switch it stays the REAL remaining matter -- the switch-time
            //  jump is ledgered as a feedAmendment record, never phantom
            //  inventory.
            const scalar feedRemaining =
                A_ * u_ * cInAll_[i] * (endTime_ - tNow_);
            inv[i] = (holdup + feedRemaining) / 1000.0;
        }
        return inv;
    }
    for (std::size_t a = 0; a < nAds; ++a)
    {
        scalar cs = 0.0, qs = 0.0;
        for (std::size_t j = 0; j < N_; ++j)
        {
            cs += y_[a * N_ + j];
            qs += y_[nAds * N_ + a * N_ + j];
        }
        const scalar holdup = eps_ * A_ * dz_ * cs + rhoB_ * A_ * dz_ * qs;
        //  Same switch-safe form as the carrier below: the CURRENT feed
        //  over the remaining window (== total - M_in for a constant feed,
        //  since M_in = A u c_in (t - start) exactly; an A5 switch's jump
        //  in the commitment is ledgered as a feedAmendment record).
        const scalar feedRemaining =
            A_ * u_ * cIn_[a] * (endTime_ - tNow_);
        inv[adsIdx_[a]] = (holdup + feedRemaining) / 1000.0;  // kmol
    }
    // Carrier: gas hold-up by difference + its remaining feed commitment.
    // The constant-(u, P, T) closure FABRICATES carrier at exactly the net
    // uptake rate (the hidden roll-up: the bed removes adsorbate but u and
    // c_tot are pinned, so the difference closure invents carrier at the
    // outlet).  That fabrication is NOT discounted here (forum #119): the
    // inventory reports REAL matter, so the campaign balance shows the
    // fabrication as a genuine residual on the carrier -- the named error
    // bites the equation that owns it.  Its size is pinned as the
    // carrier_fabricated_mol KPI and as carrier_makeup_rel; A4's
    // velocity update (Ergun) removes it physically.
    {
        scalar cSum = 0.0;
        for (std::size_t a = 0; a < nAds; ++a)
            for (std::size_t j = 0; j < N_; ++j) cSum += y_[a * N_ + j];
        const scalar holdup = eps_ * A_ * (L_ * cTot_ - dz_ * cSum);
        const scalar feedRemaining =
            A_ * u_ * cInCarrier_ * (endTime_ - tNow_);
        inv[carrierIdx_] = (holdup + feedRemaining) / 1000.0;
    }
    return inv;
}

BatchState FixedBedAdsorber::takeContinuousDischarge(scalar tNow)
{
    const std::size_t nAds = adsIdx_.size();
    BatchState out;
    out.n.assign(state_.n.size(), 0.0);
    out.T = T_;
    out.P = P_;
    out.V = 0.0;
    out.vf = 1.0;   // the raffinate is a GAS -- priced on the gas leg

    if (ergun_)
    {
        out.P = Pout_;
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            const scalar mOut = y_[outOffset_() + i];
            out.n[i] = (mOut - shedMark_[i]) / 1000.0;
            shedMark_[i] = mOut;
        }
        //  Thermal (C258): the package carries the enthalpy the H_out ledger
        //  row integrated through the outlet face over this window -- the
        //  sensible part dHs plus each species' datum at T_ref -- and leaves
        //  at its MIXING-CUP T, the temperature at which the collected
        //  matter holds that enthalpy.  The old end-of-window outlet-cell T
        //  was a first-order quadrature of a varying stream (the #99-P0 sin
        //  in its last form).  The integral, not the cup T, is what the
        //  campaign books (BatchState::hasH): once the bed has equalised
        //  with P_out the outlet flow flickers in sign at round-off rates,
        //  gas leaving at the bed's T and the reservoir's coming back at
        //  T_feed, and such a window's enthalpy has no (n, T) at all.
        if (thermal_)
        {
            const scalar dHs = y_[hoOffset_()] - hOutShed_;   // J
            hOutShed_ = y_[hoOffset_()];
            out.T = mixingCupT_(out.n, dHs, cellT_(y_, N_ - 1));
            bool priced = true;
            scalar H = dHs;                                   // J
            for (std::size_t i = 0; i < compNames_.size(); ++i)
            {
                if (out.n[i] == 0.0) continue;
                if (!thermo_->hasEnthalpyDatum(i)) { priced = false; break; }
                H += 1000.0 * out.n[i] * thermo_->speciesPhaseEnthalpy(
                         i, T_, P_, "gas",
                         ThermoPackage::ReferenceContext::StandardPhase);
            }
            if (priced)
            {
                out.hasH = true;
                out.H_kJ = H / 1000.0;
            }
        }
        return out;
    }

    scalar mOutSum = 0.0;
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const scalar mOut = y_[2 * nAds * N_ + nAds + a];   // mol, cumulative
        out.n[adsIdx_[a]] = (mOut - shedMark_[a]) / 1000.0; // kmol since last
        shedMark_[a] = mOut;
        mOutSum += mOut;
    }
    // Carrier outlet by difference: total outlet flow is A*u*c_tot exactly
    // (the constant-c_tot closure), so its cumulative is algebraic.
    const scalar mOutCarrier =
        A_ * u_ * cTot_ * (tNow - startTime_) - mOutSum;
    out.n[carrierIdx_] = (mOutCarrier - shedMarkCarrier_) / 1000.0;
    shedMarkCarrier_ = mOutCarrier;
    return out;
}

// -----------------------------------------------------------------------
//  A4 energy (roadmap #7, first half): the adsorption duty and the priced
//  open-boundary inventory.
//
//  The bed is isothermal by declaration, so the whole energy story is the
//  crystalliser's, one phase over: taking up dn moles releases the isosteric
//  heat, and the environment must remove it to hold T.  The adsorbed
//  inventory n_ads,i = rho_b*A*dz*Sum_cells q_ij is PURE STATE, so the duty
//  is an exact state difference (the batch-ledger doctrine: never a
//  quadrature), and dH_ads comes from the SAME isotherm record whose van't
//  Hoff b(T) already consumes it -- one datum, two readers, no second home.
// -----------------------------------------------------------------------
scalar FixedBedAdsorber::adsorbedKmol_(std::size_t a) const
{
    scalar qs = 0.0;
    for (std::size_t j = 0; j < N_; ++j)
        qs += y_[qOffset_() + a * N_ + j];
    return rhoB_ * A_ * dz_ * qs / 1000.0;                 // mol -> kmol
}

std::vector<SimulationResult::EnergyRecord>
FixedBedAdsorber::energyRecords(scalar tEnd)
{
    //  T2 wallCooled: the removed heat is a STATE ROW of the same ODE --
    //  the record READS it (heat ADDED to the bed is negative when the
    //  wall cools), never re-integrates anything.
    if (wallCooled_)
    {
        SimulationResult::EnergyRecord er;
        er.tStart      = startTime_;
        er.tEnd        = tEnd;
        er.unit        = name_;
        er.kind        = "wallHeat";
        er.T_service_K = wallTw_;
        er.E_kJ        = -y_[qwOffset_()] / 1000.0;   // J -> kJ
        er.E_valid     = true;
        er.basis       = "wall-cooled bed: Q_wall = INT Sum_j h a_w"
                         " (T_j - T_wall) A dz dt, integrated as a state"
                         " row of the SAME ODE (the M_in/M_out ledger"
                         " pattern) -- E is the heat ADDED to the bed";
        return { er };
    }
    //  A5-T1 adiabatic: NOTHING is exchanged with the environment -- the
    //  isosteric heat stays in the bed as the thermal wave, priced by
    //  vesselEnthalpy's per-cell sensible terms, and an "adsorption duty"
    //  record here would double-count it.  No record is the honest ledger.
    if (thermal_) return {};

    scalar E = 0.0;                                        // kJ, heat ADDED
    for (std::size_t a = 0; a < adsIdx_.size(); ++a)
        E += dHAds_[a] * (adsorbedKmol_(a) - nAds0_[a]);   // J/mol * kmol

    SimulationResult::EnergyRecord er;
    er.tStart      = startTime_;
    er.tEnd        = tEnd;
    er.unit        = name_;
    er.kind        = "adsorption";
    er.T_service_K = T_;   // isothermal: the coolant serves at the held T
    er.E_kJ        = E;    // dH_ads < 0: adsorbing RELEASES heat, so the
                           // heat ADDED to hold T is negative
    er.E_valid     = true;
    er.basis       = "isothermal fixed bed: Q = Sum_i dH_ads,i * dn_ads,i,"
                     " n_ads = rho_b*A*Sum_cells(q_i*dz) (exact state"
                     " difference); dH_ads isosteric, from the adsorbent's"
                     " own isotherm records (the van't Hoff datum)";
    std::vector<SimulationResult::EnergyRecord> recs{ er };

    //  THE ISOTHERMAL DUTY (C258, 2026-11-09).  `energyBalance` absent holds
    //  T_ at its declared value, which is a wall duty nobody paid: when the
    //  gas holdup changes (a pressure profile building, a blowdown) the
    //  isothermal bed must be heated or cooled by exactly R T (-dn_gas),
    //  because its internal energy is n (h - R T) at fixed volume and the gas
    //  that leaves carries h.  Booked as a NAMED HEAT STREAM so the first law
    //  closes and the stream is the explanation -- heat is a stream, not a
    //  label.  Derived from the two gas holdups alone (never from the
    //  closure residual).  Ergun only: the constant-(u, P, T) closure refuses
    //  the energy claim by name already (energyLedgerGap).
    if (ergun_)
    {
        scalar hold0 = 0.0, holdF = 0.0;                  // mol/m3 -> kmol
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            hold0 += c0All_[i];
            for (std::size_t j = 0; j < N_; ++j)
                holdF += std::max(y_[i * N_ + j], scalar(0.0)) / scalar(N_);
        }
        const scalar nGas0 = eps_ * A_ * L_ * hold0 / 1000.0;
        const scalar nGasF = eps_ * A_ * L_ * holdF / 1000.0;
        SimulationResult::EnergyRecord id;
        id.tStart      = startTime_;
        id.tEnd        = tEnd;
        id.unit        = name_;
        id.kind        = "isothermalDuty";
        id.T_service_K = T_;
        id.E_kJ        = -constant::R * T_ * (nGasF - nGas0);   // kJ, added
        id.E_valid     = true;
        id.named       = true;
        id.basis       = "heat implied by the isothermal assumption: the bed"
                         " is held at its declared T, so its walls must"
                         " supply Q = -R T (n_gas,final - n_gas,initial) --"
                         " the gas holdup's internal energy is n (h - R T)"
                         " at fixed volume and the gas that leaves carries h";
        recs.push_back(id);
    }
    return recs;
}

scalar FixedBedAdsorber::vesselEnthalpy(bool& ok, std::string& why) const
{
    //  The A3 constant-(u, P, T) closure FABRICATES carrier at the net
    //  uptake rate (the carrierMakeUp stream).  Matter and its enthalpy
    //  cannot be made to close by pricing harder -- the error is the flow
    //  model's, and the honest verdict is the named refusal until the case
    //  declares the A4 velocity update.
    if (!ergun_)
    {
        ok  = false;
        why = "the declared constant-(u,P,T) closure fabricates carrier at"
              " the net uptake rate, so the inventory's enthalpy differs"
              " from real matter by construction -- declare `flowModel"
              " ergun` (A4) for a physically conserved bed";
        return 0.0;
    }

    //  Ergun mode: everything in the open-boundary inventory is either GAS
    //  at the held (T, P) or ADSORBED at h_gas + dH_ads (the isosteric
    //  convention: the differential heat is the whole phase distinction this
    //  slice carries).  Isothermal: one T prices everything.  A5-T1
    //  thermal: each CELL's gas is priced at its own T, the remaining feed
    //  commitment at the feed's declared T, and the SOLID carries its
    //  sensible term rho_b*A*dz*cp_s*(T_j - T_ref) with T_ref = the
    //  declared initial T (a constant reference -- it cancels in every
    //  campaign difference; at t = 0 the term is exactly 0).
    ok = true;
    scalar H = 0.0;
    for (std::size_t i = 0; i < compNames_.size(); ++i)
        if (!thermo_->hasEnthalpyDatum(i))
        {
            ok  = false;
            why = "no elements-datum enthalpy for gas '" + compNames_[i]
                + "' (needs standardThermochemistry)";
            return 0.0;
        }

    if (!thermal_)
    {
        const sVector inv = materialInventory();           // kmol, ALL matter
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            if (inv[i] == 0.0) continue;
            H += inv[i] * thermo_->speciesPhaseEnthalpy(
                     i, T_, P_, "gas",
                     ThermoPackage::ReferenceContext::StandardPhase);   // kJ
        }
        //  RIGID-VESSEL basis (P-swing widening): the IN-VESSEL gas holdup
        //  is priced u = h - RT (see the thermal branch for the full
        //  rationale) -- only the holdup, never the boundary commitment
        //  (a flow term, whose enthalpy IS the right function).
        for (std::size_t j = 0; j < N_; ++j)
        {
            scalar ct = 0.0;
            for (std::size_t i = 0; i < compNames_.size(); ++i)
                ct += std::max(y_[i * N_ + j], scalar(0.0));
            H -= (eps_ * A_ * dz_ * ct / 1000.0) * constant::R * T_;
        }
    }
    else
    {
        //  Per-cell hold-up at the cell's own T: the gas, the ADSORBED
        //  moles' gas-reference base term (their dH_ads shift is the
        //  global sum below, unchanged), and the solid's sensible term.
        //  C258: this is the cell's internal energy U_j (cellU_) re-priced
        //  on the elements datum at the T_j projectT_ holds on it -- the SAME
        //  state function the conservative energy rows integrate, on the
        //  same unclipped concentrations the species rows conserve, so the
        //  campaign closure tests the scheme and the T recovery together.
        for (std::size_t j = 0; j < N_; ++j)
        {
            const scalar Tj = cellT_(y_, j);
            for (std::size_t i = 0; i < compNames_.size(); ++i)
            {
                const scalar kmol =
                    eps_ * A_ * dz_ * y_[i * N_ + j] / 1000.0;
                if (kmol == 0.0) continue;
                H += kmol * thermo_->speciesPhaseEnthalpy(
                         i, Tj, P_, "gas",
                         ThermoPackage::ReferenceContext::StandardPhase);
            }
            for (std::size_t a = 0; a < adsIdx_.size(); ++a)
            {
                const scalar kmolAds = rhoB_ * A_ * dz_
                    * y_[qOffset_() + a * N_ + j] / 1000.0;
                if (kmolAds == 0.0) continue;
                H += kmolAds * thermo_->speciesPhaseEnthalpy(
                         adsIdx_[a], Tj, P_, "gas",
                         ThermoPackage::ReferenceContext::StandardPhase);
            }
            H += rhoB_ * A_ * dz_ * cpS_ * (Tj - T_) / 1000.0;   // kJ, solid
            //  RIGID-VESSEL basis (P-swing widening): the bed's volume is
            //  fixed, so the state function the first law closes on is the
            //  INTERNAL ENERGY -- the in-vessel gas is priced u = h - RT
            //  (ideal gas: PV = nRT per cell).  At pinned P the subtracted
            //  Sum P_j V_cell is a campaign constant and every prior
            //  difference is unchanged; in a blowdown it is exactly the
            //  V dP the enthalpy basis mis-booked (batch25: 0.100 kJ).
            {
                scalar ct = 0.0;
                for (std::size_t i = 0; i < compNames_.size(); ++i)
                    ct += y_[i * N_ + j];
                H -= (eps_ * A_ * dz_ * ct / 1000.0) * constant::R * Tj;
            }
        }
        //  The remaining feed commitment enters at the CURRENT feed T
        //  (T1.5: a hot purge re-declares both the matter and its
        //  enthalpy; the switch-time jump is ledgered as amendments).
        for (std::size_t i = 0; i < compNames_.size(); ++i)
        {
            const scalar kmol =
                A_ * u_ * cInAll_[i] * std::max(endTime_ - tNow_, scalar(0.0))
                / 1000.0;
            if (kmol == 0.0) continue;
            H += kmol * thermo_->speciesPhaseEnthalpy(
                     i, Tfeed_, P_, "gas",
                     ThermoPackage::ReferenceContext::StandardPhase);
        }
    }
    //  The adsorbed share of that inventory sits h = h_gas + dH_ads below
    //  the gas it came from (dH_ads < 0).
    for (std::size_t a = 0; a < adsIdx_.size(); ++a)
        H += dHAds_[a] * adsorbedKmol_(a);                 // kJ
    return H;
}

std::string FixedBedAdsorber::energyLedgerGap() const
{
    //  Ergun (A4-flow) mode: the duty is ledgered above and the vessel
    //  prices -- nothing withheld.  The A3 closure keeps a NAMED gap for
    //  the same reason vesselEnthalpy refuses there: the fabricated carrier
    //  makes the physical energy balance wrong by construction, and a
    //  verdict on it would be decorative.
    if (ergun_) return "";
    return "constant-(u,P,T) closure: fabricated carrier (the"
           " carrierMakeUp stream books its matter, not its enthalpy) makes the physical energy balance"
           " unclaimable -- declare `flowModel ergun` (A4) to close it";
}

void FixedBedAdsorber::chargeFrom(const BatchState& /*src*/)
{
    throw std::runtime_error("fixedBedAdsorber '" + name_ + "': recipe"
        " transfer INTO a fixed bed is refused -- the bed is a flow-through"
        " unit fed by its declared feed{}; to CHANGE that feed use the A5"
        " isothermal feed switch (recipe setParameter, key"
        " feed.<component>, value = new feed mole fraction)");
}

BatchState FixedBedAdsorber::dischargeAll()
{
    throw std::runtime_error("fixedBedAdsorber '" + name_ + "': recipe"
        " transfer OUT of a fixed bed is refused -- the raffinate already"
        " leaves continuously (route it with dischargeTo); emptying a bed"
        " (blowdown) is a pressure-swing step this isothermal constant-P"
        " slice does not carry");
}

BatchState FixedBedAdsorber::discharge(scalar /*fraction*/)
{
    return dischargeAll();   // same named refusal
}

// -----------------------------------------------------------------------
//  A5, first step: the ISOTHERMAL feed switch (concentration-swing
//  regeneration).  `feed.<component>` re-declares that species' feed mole
//  fraction -- the SAME quantity the author declared in
//  feed{molarComposition{}} -- so a loaded bed can be purged with clean
//  carrier without leaving the physics this slice actually solves.  The
//  swings that change a DECLARED CONSTANT of the model (T, u, P) refuse
//  by name: each needs an equation this unit does not carry.
//
//  Every switch AMENDS the declared feed commitment: the campaign datum
//  owned A*u*c_in*(endTime - t) of future feed at the old composition and
//  owns a different amount at the new one.  That difference is real
//  declared matter crossing the campaign boundary at the switch instant,
//  and it leaves here as priced DatumAmendment packages the driver
//  ledgers (kind `feedAmendment`) -- the balance reads a record, never a
//  jump.  Under the A3 constant-(u, P, T) closure the carrier follows by
//  difference (c_tot is pinned), so its counter-amendment ships too.
// -----------------------------------------------------------------------
void FixedBedAdsorber::setOperationParameter(const std::string& key,
                                             scalar value)
{
    if (key == "T" || key == "T_setpoint")
        throw std::runtime_error("fixedBedAdsorber '" + name_ + "': the"
            " BED temperature cannot be set -- it is a DECLARED CONSTANT"
            " of the isothermal slice and a computed STATE of the"
            " adiabatic one (A5-T1); the control that exists is the FEED"
            " (feed.<component>, and feed.T in thermal mode)");
    if (key == "feed.T")
    {
        if (!thermal_)
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': feed.T is refused here -- T is a DECLARED CONSTANT"
                " of this isothermal slice, and a thermal-swing (TSA)"
                " step needs the non-isothermal bed energy balance:"
                " declare `energyBalance adiabatic;` (A5-T1, flowModel"
                " ergun) and feed.T becomes the hot-purge control");
        if (value <= 0.0)
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': feed.T must be a positive absolute temperature");
        if (value == Tfeed_) return;    // no-op re-declaration

        //  T1.5, the TSA hot purge.  A feed at a NEW temperature is a
        //  re-declaration of the WHOLE remaining commitment: at the
        //  pinned feed pressure the total concentration moves to
        //  P/(R T_new) (composition preserved), and even unchanged
        //  matter changes ENTHALPY.  So the ledger takes the honest
        //  full form -- RETIRE the old commitment (one OUT package, all
        //  species, at T_old) and DECLARE the new one (one IN package
        //  at T_new); the repricing rides in the packages' own T.
        const scalar Told    = Tfeed_;
        const scalar horizon = std::max(endTime_ - tNow_, 0.0);
        const std::size_t n  = compNames_.size();

        DatumAmendment outAm, inAm;
        outAm.into = false;  outAm.pkg.n.assign(n, 0.0);
        outAm.pkg.T = Told;  outAm.pkg.P = P_;  outAm.pkg.vf = 1.0;
        inAm.into  = true;   inAm.pkg.n.assign(n, 0.0);
        inAm.pkg.T = value;  inAm.pkg.P = P_;   inAm.pkg.vf = 1.0;

        //  Ideal gas at the pinned feed P: every declared feed
        //  concentration scales by T_old/T_new (composition preserved,
        //  a clean-purge deficit preserved too -- cFeedTot_ is always
        //  the ACTUAL Sum of cInAll_, never a nominal).
        sVector yComp(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
            outAm.pkg.n[i] = A_ * u_ * cInAll_[i] * horizon / 1000.0;
        Tfeed_ = value;
        cFeedTot_ = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            cInAll_[i] *= Told / Tfeed_;
            cFeedTot_  += cInAll_[i];
            inAm.pkg.n[i] = A_ * u_ * cInAll_[i] * horizon / 1000.0;
        }
        for (std::size_t i = 0; i < n; ++i)
            yComp[i] = (cFeedTot_ > 0.0) ? cInAll_[i] / cFeedTot_ : 0.0;
        for (std::size_t a = 0; a < adsIdx_.size(); ++a)
        {
            cIn_[a] = cInAll_[adsIdx_[a]];
            //  Every integrated species' c_in just moved (same y, new
            //  c_tot): the sampler's reference basis is gone for all.
            feedSwitched_[a] = true;
        }
        cpgFeed_ = thermo_->Cp_ig(Tfeed_, yComp);

        {
            std::ostringstream w;
            w << "hot-purge feed switch on '" << name_ << "': T_feed "
              << Told << " -> " << Tfeed_ << " K at pinned P (c_feed,tot "
              << (cFeedTot_ * Tfeed_ / Told) << " -> " << cFeedTot_
              << " mol/m3, composition preserved), commitment re-declared"
                 " over the remaining " << horizon << " s";
            outAm.why = w.str() + " (old commitment retired)";
            inAm.why  = w.str() + " (new commitment declared)";
        }
        if (outAm.pkg.totalMoles() > 0.0)
            pendingAmendments_.push_back(std::move(outAm));
        if (inAm.pkg.totalMoles() > 0.0)
            pendingAmendments_.push_back(std::move(inAm));

        if (verbosity_ >= 2)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] T1.5"
                         " HOT-PURGE feed switch: T_feed " << Told
                      << " -> " << Tfeed_ << " K; c_feed,tot -> "
                      << cFeedTot_ << " mol/m3 (P pinned, composition"
                         " preserved), feed Cp_ig -> " << cpgFeed_
                      << " J/(mol K).  The WHOLE remaining commitment is"
                         " re-declared (OUT at " << Told << " K, IN at "
                      << Tfeed_ << " K -- ledgered feedAmendment"
                         " records); breakthrough crossings/integral"
                         " FROZEN for every integrated species.\n";
        return;
    }
    if (key == "u")
    {
        //  P2 -- the FEED-VALVE CLOSURE (design note section 8).  In ergun
        //  mode u_ is nothing but the imposed inlet flux: every interior
        //  and outlet velocity is already algebraic from the pressure
        //  field, so closing the valve re-poses NO interior problem.  The
        //  old blanket "transient Ergun" refusal was written for the A3
        //  constant-velocity closure and over-reached here.
        if (!ergun_)
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "': u"
                " is a DECLARED CONSTANT of the constant-velocity closure"
                " -- the feed-valve closure (setParameter u = 0) is an"
                " ergun-mode control (flowModel ergun)");
        if (value != 0.0)
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "':"
                " only FULL feed-valve closure (u = 0) is carried -- a"
                " THROTTLED feed re-poses the imposed-flux commitment and"
                " its frozen pre-run claims; got u = "
                + std::to_string(value));
        if (u_ == 0.0) return;          // valve already closed

        //  The remaining declared feed commitment retires WHOLE: one OUT
        //  package at the current feed T/composition (the T1.5 pattern,
        //  OUT leg only) -- the balance reads a record, never a jump.
        const scalar horizon = std::max(endTime_ - tNow_, 0.0);
        const std::size_t n  = compNames_.size();
        DatumAmendment outAm;
        outAm.into = false;  outAm.pkg.n.assign(n, 0.0);
        outAm.pkg.T = Tfeed_;  outAm.pkg.P = P_;  outAm.pkg.vf = 1.0;
        for (std::size_t i = 0; i < n; ++i)
            outAm.pkg.n[i] = A_ * u_ * cInAll_[i] * horizon / 1000.0;
        {
            std::ostringstream w;
            w << "feed-valve closure on '" << name_ << "' at t = " << tNow_
              << " s: the whole remaining feed commitment (" << horizon
              << " s at the declared feed) retires";
            outAm.why = w.str();
        }
        if (outAm.pkg.totalMoles() > 0.0)
            pendingAmendments_.push_back(std::move(outAm));
        uIntegral_ += u_ * std::max(tNow_ - uSegStart_, 0.0);
        uSegStart_  = tNow_;
        u_ = 0.0;
        if (verbosity_ >= 2)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] P2"
                         " FEED-VALVE CLOSURE at t = " << tNow_
                      << " s: u -> 0 (inlet flux stops; interior/outlet"
                         " velocities stay algebraic from the pressure"
                         " field); remaining commitment retired as a"
                         " ledgered feedAmendment record.\n";
        return;
    }
    if (key == "P_out")
    {
        //  P1 -- the OUTLET-PRESSURE SWITCH (blowdown / repressurisation
        //  boundary; design note section 8).  Pout_ is the downstream
        //  boundary of the SAME Ergun pressure field every face velocity
        //  already reads -- switching it re-drains (or refills) the bed
        //  through the existing machinery, the vented gas flows through
        //  the telescopic M_out ledger rows, and no boundary changes KIND.
        if (!ergun_)
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "':"
                " P_out is a boundary of the ergun PRESSURE FIELD -- the"
                " constant-velocity closure has none (flowModel ergun)");
        if (value <= 0.0)
            throw std::runtime_error("fixedBedAdsorber '" + name_ + "':"
                " P_out must be a positive absolute pressure; got "
                + std::to_string(value));
        if (value == Pout_) return;     // no-op re-declaration
        const scalar Pold = Pout_;
        Pout_ = value;
        if (verbosity_ >= 2)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] P1"
                         " OUTLET-PRESSURE SWITCH at t = " << tNow_
                      << " s: P_out " << Pold << " -> " << Pout_
                      << " Pa; the bed " << (Pout_ < Pold ? "drains"
                                                          : "refills")
                      << " toward the new boundary through the existing"
                         " face machinery (vented gas rides the M_out"
                         " ledger rows).\n";
        return;
    }
    if (key == "P")
        throw std::runtime_error("fixedBedAdsorber '" + name_ + "': P (the"
            " FEED pressure) is a DECLARED CONSTANT -- the pressure-swing"
            " boundary this unit carries is the DOWNSTREAM one"
            " (setParameter P_out, ergun mode); repressurising through the"
            " feed is a different control with its own commitment claims");

    if (key.rfind("feed.", 0) == 0)
    {
        const std::string comp = key.substr(5);
        auto it = std::find(compNames_.begin(), compNames_.end(), comp);
        if (it == compNames_.end())
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': feed switch names '" + comp + "', which is not a"
                " component of this case");
        if (value < 0.0 || value > 1.0)
            throw std::runtime_error("fixedBedAdsorber '" + name_
                + "': feed." + comp + " is a feed MOLE FRACTION -- got "
                + std::to_string(value) + ", need 0 <= y <= 1");
        const std::size_t ci =
            static_cast<std::size_t>(it - compNames_.begin());

        const scalar horizon = std::max(endTime_ - tNow_, 0.0);
        auto amend = [&](std::size_t cj, scalar dc, const std::string& why)
        {
            const scalar dKmol = A_ * u_ * std::abs(dc) * horizon / 1000.0;
            if (dKmol <= 0.0) return;
            DatumAmendment am;
            am.into = (dc > 0.0);
            am.pkg.n.assign(compNames_.size(), 0.0);
            am.pkg.n[cj] = dKmol;
            am.pkg.T  = T_;
            am.pkg.P  = P_;
            am.pkg.V  = 0.0;
            am.pkg.vf = 1.0;   // the commitment is FEED GAS
            am.why    = why;
            pendingAmendments_.push_back(std::move(am));
        };
        auto sayWhy = [&](const std::string& nm, scalar cOld, scalar cNew)
        {
            std::ostringstream os;
            os << "feed switch on '" << name_ << "': " << nm << " c_in "
               << cOld << " -> " << cNew << " mol/m3 over the remaining "
               << horizon << " s";
            return os.str();
        };

        if (!ergun_)
        {
            //  A3 constant-(u, P, T): the carrier closes by difference from
            //  the pinned c_tot -- it is DERIVED, so it cannot be set.
            if (ci == carrierIdx_)
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': '" + comp + "' is the by-difference CARRIER of"
                    " the constant-(u,P,T) closure -- set the adsorbing"
                    " species' feed fractions; the carrier follows");
            auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), ci);
            if (ait == adsIdx_.end())
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': '" + comp + "' is not an integrated species of"
                    " this bed -- only isotherm-carrying (or declared"
                    " transport-only) species have a switchable feed");
            const std::size_t a =
                static_cast<std::size_t>(ait - adsIdx_.begin());

            const scalar cOld = cIn_[a];
            const scalar cNew = value * cTot_;
            scalar sumNew = 0.0;
            for (std::size_t b = 0; b < adsIdx_.size(); ++b)
                sumNew += (b == a) ? cNew : cIn_[b];
            if (sumNew > cTot_ * (1.0 + 1.0e-12))
                throw std::runtime_error("fixedBedAdsorber '" + name_
                    + "': feed." + comp + " = " + std::to_string(value)
                    + " drives the integrated feed fractions above 1 -- the"
                    " by-difference carrier would go negative");
            if (cNew == cOld) return;   // a no-op re-declaration: nothing
                                        //   amends, nothing freezes

            const scalar carOld = cInCarrier_;
            cIn_[a]        = cNew;
            cInAll_[ci]    = cNew;
            cInCarrier_    = cTot_ - sumNew;
            cInAll_[carrierIdx_] = cInCarrier_;
            releaseIfFed_(ci);

            amend(ci, cNew - cOld, sayWhy(comp, cOld, cNew));
            amend(carrierIdx_, cInCarrier_ - carOld,
                  sayWhy(compNames_[carrierIdx_], carOld, cInCarrier_)
                  + " (carrier, by difference)");
            feedSwitched_[a] = true;

            if (verbosity_ >= 2)
                std::cout << "  [fixedBedAdsorber '" << name_ << "'] A5 feed"
                             " switch: " << comp << " y_feed -> " << value
                          << " (c_in " << cOld << " -> " << cNew
                          << " mol/m3); carrier '"
                          << compNames_[carrierIdx_]
                          << "' follows by difference (" << carOld << " -> "
                          << cInCarrier_ << " mol/m3).  Feed commitment"
                             " amended over the remaining " << horizon
                          << " s (ledgered as feedAmendment records);"
                             " breakthrough crossings/integral for " << comp
                          << " FROZEN at their pre-switch values.\n";
            return;
        }

        //  Ergun (A4-flow): every species is integrated, no difference
        //  closure -- the named species amends alone.  The new fraction
        //  reads against the NOMINAL feed total at the CURRENT feed T
        //  (T1.5: a hot purge lowered it), and cFeedTot_ stays the ACTUAL
        //  sum the energy faces advect.
        const scalar cOld = cInAll_[ci];
        const scalar cNew = value * P_ / (constant::R * Tfeed_);
        if (cNew == cOld) return;
        cInAll_[ci] = cNew;
        cFeedTot_  += cNew - cOld;
        releaseIfFed_(ci);
        auto ait = std::find(adsIdx_.begin(), adsIdx_.end(), ci);
        if (ait != adsIdx_.end())
        {
            const std::size_t a =
                static_cast<std::size_t>(ait - adsIdx_.begin());
            cIn_[a] = cNew;
            feedSwitched_[a] = true;
        }
        if (thermal_ && cFeedTot_ > 0.0)
        {
            //  The feed's mixture Cp follows its new composition.
            sVector yComp(compNames_.size(), 0.0);
            for (std::size_t i = 0; i < compNames_.size(); ++i)
                yComp[i] = cInAll_[i] / cFeedTot_;
            cpgFeed_ = thermo_->Cp_ig(Tfeed_, yComp);
        }
        amend(ci, cNew - cOld, sayWhy(comp, cOld, cNew));
        if (verbosity_ >= 2)
            std::cout << "  [fixedBedAdsorber '" << name_ << "'] A5 feed"
                         " switch: " << comp << " y_feed -> " << value
                      << " (c_in " << cOld << " -> " << cNew
                      << " mol/m3, no difference closure in ergun mode)."
                         "  Feed commitment amended over the remaining "
                      << horizon << " s (ledgered as feedAmendment"
                         " records); breakthrough crossings/integral"
                         " FROZEN where the species is integrated.\n";
        return;
    }

    BatchUnitOperation::setOperationParameter(key, value);
}

std::vector<BatchUnitOperation::DatumAmendment>
FixedBedAdsorber::takeDatumAmendments()
{
    std::vector<DatumAmendment> out;
    out.swap(pendingAmendments_);

    //  THE CARRIER MAKE-UP STREAM (C258, 2026-11-09).  The constant-(u, P, T)
    //  closure ASSUMES the carrier flux stays constant while the bed removes
    //  adsorbate, so the outlet carries carrier nobody fed: exactly
    //  d(fab)/dt = rho_b A dz Sum dq/dt (carrierFabricated_).  A modelling
    //  assumption that creates matter is not allowed to show as a violated
    //  balance: it is booked as its own NAMED INLET of the bed
    //  (`carrierMakeUp`), one accumulating ledger record carrying exactly
    //  that mass, so mass and element closures hold and the stream is the
    //  explanation.  net desorption (a purge) books the same stream the
    //  other way.  The Ergun closure fabricates nothing and books nothing.
    if (!ergun_)
    {
        const scalar fab_kmol = carrierFabricated_() / 1000.0;
        const scalar d = fab_kmol - carrierBooked_kmol_;
        carrierBooked_kmol_ = fab_kmol;
        if (d != 0.0)
        {
            DatumAmendment am;
            am.into       = d > 0.0;
            am.kind       = "carrierMakeUp";
            am.accumulate = true;
            am.named      = true;
            am.why        = "carrier implied by the constant-(u, P, T)"
                            " assumption";
            am.pkg.n.assign(state_.n.size(), 0.0);
            am.pkg.n[carrierIdx_] = std::abs(d);
            am.pkg.T  = T_;
            am.pkg.P  = P_;
            am.pkg.vf = 1.0;
            out.push_back(std::move(am));
        }
    }
    return out;
}

// -----------------------------------------------------------------------
//  Trajectory extras, KPIs, status events.
// -----------------------------------------------------------------------
std::vector<std::pair<std::string, scalar>>
FixedBedAdsorber::trajectoryExtras() const
{
    const std::size_t nAds = adsIdx_.size();
    std::vector<std::pair<std::string, scalar>> ex;
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const std::string& nm = compNames_[adsIdx_[a]];
        const scalar cOut = y_[(ergun_ ? adsIdx_[a] : a) * N_ + N_ - 1];
        ex.emplace_back("c_out_" + nm, cOut);
        ex.emplace_back("y_out_" + nm, cOut / cTot_);
    }
    if (!ergun_)
    {
        const scalar cOutCar = carrierCell_(N_ - 1);
        ex.emplace_back("c_out_" + compNames_[carrierIdx_], cOutCar);
        ex.emplace_back("y_out_" + compNames_[carrierIdx_], cOutCar / cTot_);
        //  the carrierMakeUp stream, cumulative, per time (C258)
        ex.emplace_back("carrier_makeup_mol", carrierFabricated_());
    }
    for (std::size_t a = 0; a < nAds; ++a)
    {
        scalar qs = 0.0;
        for (std::size_t j = 0; j < N_; ++j)
            qs += y_[qOffset_() + a * N_ + j];
        ex.emplace_back("qbar_" + compNames_[adsIdx_[a]],
                        qs / static_cast<scalar>(N_));
    }
    if (thermal_)
    {
        scalar tMax = 0.0;
        for (std::size_t j = 0; j < N_; ++j)
            tMax = std::max(tMax, cellT_(y_, j));
        ex.emplace_back("T_out", cellT_(y_, N_ - 1));
        ex.emplace_back("T_max", tMax);
    }
    for (std::size_t a = 0; a < nAds; ++a)
    {
        // MODEL-EQUATION closure (telescopic, forum #119): this tests the
        // DISCRETISATION identity of the solved equations, not physical
        // conservation -- the physical residual of the constant-(u, P, T)
        // assumption lives in carrier_makeup_rel, where it BITES.  CI-00:
        // no ratio without a scale (not in play, or fed but nothing in yet):
        // the cell is EMPTY (NaN here; the CSV writes nothing).
        const LedgerClosure lc = ledgerClosure_(a);
        ex.emplace_back("model_closure_" + compNames_[adsIdx_[a]],
            (lc.inPlay && lc.scale > 0.0) ? std::abs(lc.residual) / lc.scale
                      : std::numeric_limits<scalar>::quiet_NaN());
    }
    return ex;
}

FixedBedAdsorber::LedgerClosure
FixedBedAdsorber::ledgerClosure_(std::size_t a) const
{
    // Ledger closure (spec 4d, generalised for a pre-loaded bed):
    // M_in + hold0 - (holdup + M_out), over M_in + hold0.
    scalar cs = 0.0, qs = 0.0;
    for (std::size_t j = 0; j < N_; ++j)
    {
        cs += y_[(ergun_ ? adsIdx_[a] : a) * N_ + j];
        qs += y_[qOffset_() + a * N_ + j];
    }
    const scalar holdup = eps_ * A_ * dz_ * cs + rhoB_ * A_ * dz_ * qs;
    const std::size_t fi = ergun_ ? adsIdx_[a] : a;
    const scalar mIn    = y_[inOffset_() + fi];
    const scalar mOut   = y_[outOffset_() + fi];
    return { mIn + hold0_[a] - holdup - mOut, mIn + hold0_[a],
             bool(inPlay_[adsIdx_[a]]) };
}

std::map<std::string, scalar> FixedBedAdsorber::kpis() const
{
    const std::size_t nAds = adsIdx_.size();
    std::map<std::string, scalar> k;
    if (Dax_ > 0.0) k["Pe"] = u_ * L_ / Dax_;
    for (const auto& kv : corrKpis_) k[kv.first] = kv.second;   // C450
    //  C375: the scheme's numerical dispersion beside the declared one
    //  (interstitial basis, frozen at initialise).
    k["D_axial_interstitial"] = dPhysAnn_;
    k["D_numerical"]          = dNumAnn_;
    if (dPhysAnn_ > 0.0)
        k["numerical_dispersion_ratio"] = dNumAnn_ / dPhysAnn_;
    if (dNumAnn_ > 0.0 && dPhysAnn_ > 0.0)
        k["nCells_numerical_ratio_0p1"] = nCellsForTenth_();
    if (ergun_)
    {
        k["P_first_cell_Pa"] = pressureCell_(y_, 0);
        k["P_mid_cell_Pa"] = pressureCell_(y_, N_ / 2);
        k["P_last_cell_Pa"] = pressureCell_(y_, N_ - 1);
        k["P_out_boundary_Pa"] = Pout_;
        k["deltaP_first_to_out_Pa"] = pressureCell_(y_, 0) - Pout_;
        //  End-state GAS-phase inventory (mol): the P-swing witnesses pin
        //  the ideal-gas inventory ratio n_end/n_0 = P_end/P_0 against it.
        {
            scalar nGas = 0.0;
            for (std::size_t j = 0; j < N_; ++j)
            {
                scalar ct = 0.0;
                for (std::size_t i = 0; i < compNames_.size(); ++i)
                    ct += std::max(y_[i * N_ + j], scalar(0.0));
                nGas += eps_ * A_ * dz_ * ct;
            }
            k["gasInventory_mol"] = nGas;
        }
    }
    // The carrier moles the declared constant-(u, P, T) closure fabricated
    // (= net uptake; announced in the header, NOT discounted anywhere --
    // forum #119: the campaign balance shows it as a real residual).  The
    // relative form is the HONEST physical closure of this phase: fabricated
    // matter over total matter fed -- visibly non-zero until A4's velocity
    // update removes the assumption.
    if (thermal_)
    {
        //  The A5-T1 verdict trio: where the outlet T ended, how hot the
        //  bed got, and the pre-run equilibrium-theory anchors the run
        //  had to respect -- FROZEN claims (stored at initialise; a T1.5
        //  feed switch must not silently rewrite what was announced).
        scalar tMax = 0.0, tMin = 1.0e30;
        for (std::size_t j = 0; j < N_; ++j)
        {
            tMax = std::max(tMax, cellT_(y_, j));
            tMin = std::min(tMin, cellT_(y_, j));
        }
        k["T_out_final_K"] = cellT_(y_, N_ - 1);
        k["T_max_final_K"] = tMax;
        //  The blowdown witness pins expansion COOLING against this one.
        k["T_min_final_K"] = tMin;
        k["u_thermal_wave_m_s"] = uThAnn_;
        if (wallCooled_)
            k["Q_wall_removed_kJ"] = y_[qwOffset_()] / 1000.0;
        for (std::size_t a = 0; a < nAds; ++a)
            if (a < dTadAnn_.size() && dTadAnn_[a] >= 0.0)
                k["dT_adiabatic_" + compNames_[adsIdx_[a]] + "_K"] =
                    dTadAnn_[a];
    }
    k["carrier_fabricated_mol"] = carrierFabricated_();
    {
        //  Fed-total reference = A c_tot INTEGRAL(u dt): identical to the
        //  old A u c_tot (t - t0) while u never moves, and it stays the
        //  honest pre-closure total after a P2 valve event (a current-u
        //  formula would divide the closure by zero).
        const scalar uInt = uIntegral_
                          + u_ * std::max(tNow_ - uSegStart_, scalar(0.0));
        const scalar fedTot = A_ * cTot_ * uInt;
        k["carrier_makeup_rel"] =
            carrierFabricated_() / std::max(fedTot, scalar(1.0e-30));
    }
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const std::string& nm = compNames_[adsIdx_[a]];
        //  Two families (A5): FROZEN claims describe the first feed step
        //  and survive a feed switch (crossings, integral, the pre-run
        //  t_st); LIVE feed-referenced diagnostics need the CURRENT feed
        //  as their basis and retire the moment it is switched.
        const bool liveFeed = (cIn_[a] > 0.0 && !feedSwitched_[a]);
        if (liveFeed && k_[a] > 0.0 && tStoich_[a] > 0.0)
            k["retention_factor_" + nm] =
                eps_ + rhoB_ * qStarFeed_(a) / cIn_[a];
        if (k_[a] > 0.0 && tStoich_[a] > 0.0)
            k["t_stoichiometric_" + nm] = tStoich_[a];
        if (tCross5_[a]  >= 0.0) k["t_breakthrough_5pct_" + nm]  = tCross5_[a];
        if (tCross50_[a] >= 0.0) k["t_50_" + nm]                 = tCross50_[a];
        if (tCross95_[a] >= 0.0) k["t_breakthrough_95pct_" + nm] = tCross95_[a];
        if (cIn_[a] > 0.0 || feedSwitched_[a])
            k["integral_anchor_" + nm] = integral_[a];
        if (liveFeed)
            k["c_out_over_cin_final_" + nm] =
                y_[(ergun_ ? adsIdx_[a] : a) * N_ + N_ - 1] / cIn_[a];
        if (schemeDiagnostics_)
        {
            //  Moments of c_out about t = 0 (mol s/m3, s, s2): mean m1/m0,
            //  variance m2/m0 - mean^2.
            k["outlet_m0_" + nm] = mom0_[a];
            if (mom0_[a] > 0.0)
            {
                const scalar mean = mom1_[a] / mom0_[a];
                k["outlet_mean_" + nm]     = mean;
                k["outlet_variance_" + nm] = mom2_[a] / mom0_[a] - mean * mean;
            }
            if (cFeedMax_[a] > 0.0)
                k["c_max_over_feed_" + nm] = cMaxField_[a] / cFeedMax_[a];
            k["c_min_" + nm] = cMinField_[a];
            //  The loading against the equilibrium loading of the largest
            //  feed declared (isothermal: the top of the isotherm's range
            //  this run can reach).
            if (qStarFeedMax_[a] > 0.0)
                k["q_max_over_qstar_feed_" + nm] =
                    qMaxField_[a] / qStarFeedMax_[a];
            k["q_min_" + nm] = qMinField_[a];
        }
        //  Closure (the trajectory column's home, ledgerClosure_).  CI-00:
        //  no ratio where there is no scale -- a species not in play (or
        //  fed with nothing in yet) publishes its residual in mol, never a
        //  residual over a floor.
        const LedgerClosure lc = ledgerClosure_(a);
        if (lc.inPlay && lc.scale > 0.0)
            k["mass_closure_" + nm] = std::abs(lc.residual) / lc.scale;
        else
            k["mass_residual_" + nm + "_mol"] = lc.residual;
        scalar qs = 0.0;
        for (std::size_t j = 0; j < N_; ++j)
            qs += y_[qOffset_() + a * N_ + j];
        k["qbar_" + nm + "_final"] = qs / static_cast<scalar>(N_);
    }
    return k;
}

std::vector<SimulationResult::TimelineEvent>
FixedBedAdsorber::statusEvents() const
{
    std::vector<SimulationResult::TimelineEvent> ev;
    const std::size_t nAds = adsIdx_.size();
    auto add = [&](scalar t, const std::string& nm, const char* lvl)
    {
        if (t < 0.0) return;
        std::ostringstream d;
        d << name_ << ": " << nm << " breakthrough " << lvl
          << " (c_out/c_in) at t = " << std::setprecision(8) << t << " s";
        ev.push_back({ t, "status", "breakthrough", d.str(), "", name_, "" });
    };
    for (std::size_t a = 0; a < nAds; ++a)
    {
        const std::string& nm = compNames_[adsIdx_[a]];
        add(tCross5_[a],  nm, "5%");
        add(tCross50_[a], nm, "50%");
        add(tCross95_[a], nm, "95%");
    }
    return ev;
}

} // namespace Choupo
