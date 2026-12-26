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
Class
    Choupo::BatchDiafilter

Description
    Implementation.  The model, its closures and everything it does NOT
    claim are documented in BatchDiafilter.H -- read that first.
\*---------------------------------------------------------------------------*/

#include "BatchDiafilter.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/PropertyDomainError.H"
#include "unitOperations/membrane/MembraneTypedProperties.H"
#include "unitOperations/membrane/RecordedGelFilm.H"

#include "core/Advisory.H"
#include "core/Dimensions.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/membrane/Membrane.H"
#include "thermo/membrane/MembraneRegistry.H"
#include "streams/Composition.H"
#include "unitOperations/membrane/BulkConversion.H"
#include "unitOperations/membrane/massTransfer/Polarisation.H"
#include "unitOperations/membrane/osmotic/OsmoticModel.H"
#include "unitOperations/membrane/transport/TransportModel.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

//  Out of line so the unique_ptr destructors see complete model types.
BatchDiafilter::BatchDiafilter()  = default;
BatchDiafilter::~BatchDiafilter() = default;

const std::string& BatchDiafilter::type() const
{
    static const std::string t = "batchDiafilter";
    return t;
}

// ---------------------------------------------------------------------------
//  initialise
// ---------------------------------------------------------------------------
void BatchDiafilter::initialise(const DictPtr&       unitDict,
                                const ThermoPackage& thermo,
                                const DictPtr&       /*reactionsDict*/)
{
    thermo_ = &thermo;
    const std::size_t N = thermo.n();

    compNames_.clear();
    MW_.assign(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
    {
        compNames_.push_back(thermo.comp(i).name());
        MW_[i] = thermo.comp(i).MW();
    }

    verbosity_ = thermoAnnounceLevel();
    if (unitDict->found("solver"))
        verbosity_ = static_cast<int>(
            unitDict->subDict("solver")->lookupScalarOrDefault("verbosity",
                                                               verbosity_));

    auto op = unitDict->subDict("operation");

    // ---- the membrane, and the models that read it -----------------------
    membraneName_ = op->lookupWord("membrane");
    membrane_     = &MembraneRegistry::byName(membraneName_);

    if (op->found("osmotic"))
    {
        auto os  = op->subDict("osmotic");
        osmotic_ = OsmoticModel::New(
                       os->lookupWordOrDefault("model", "vanHoff"));
        osmotic_->setLocus("batchDiafilter '" + name() + "'");
        osmotic_->readParameters(os);
    }
    else
        osmotic_ = OsmoticModel::New("vanHoff");

    membrane::TransportModel::registerBuiltins();
    transport_ = membrane::TransportModel::New(
                     op->lookupWordOrDefault("transport", "solutionDiffusion"));
    //  Its own block, or the gel of the membrane record (RecordedGelFilm.H).
    membrane::readLawParameters(*transport_, op, membraneName_,
                                "batchDiafilter '" + name() + "'", verbosity_);

    area_   = op->lookupScalar("area", Dims::area);
    P_feed_ = op->lookupScalar("P_feed", Dims::pressure);
    P_perm_ = op->lookupScalarOrDefault("P_permeate", 0.0, Dims::pressure);

    //  THE POLARISATION COEFFICIENT IS DECLARED, NEVER INVENTED.
    //  k_film is a property of the hydrodynamics -- stirrer speed, cell
    //  geometry, crossflow velocity -- and this unit is told none of them.
    //  The steady module can correlate it because it knows its channel; a
    //  stirred cell's correlation depends on a geometry no dictionary here
    //  describes.  So it is required, and the refusal says why rather than
    //  quietly standing in a number.
    kFilm_ = membrane::filmCoefficient(*transport_, op, membraneName_, area_,
                                       unitDict->subDict("initial")->lookupScalar("T"),
                                       "batchDiafilter '" + name() + "'", verbosity_);
    if (std::isnan(kFilm_))
        throw std::runtime_error(
            "batchDiafilter '" + name() + "': `k_film` is REQUIRED and was not"
            " declared.  The concentration-polarisation coefficient is a"
            " property of this rig's hydrodynamics (stirrer speed, cell or"
            " loop geometry), and this unit is told none of them -- there is"
            " no correlation it could apply without inventing the geometry."
            "  Declare `k_film <value> m/s;` in `operation {}`; a large value"
            " (say 1e-3 m/s) is the un-polarised limit and says so out loud."
            "  With `transport gelPolarisation` a fitted membrane record may"
            " carry it in its `film {}`.");

    //  The three densities of this unit come from the package (densityOf):
    //  a `rho` or a `rho_diafiltrate` typed in this block is refused.
    unitTypedProperties::refuse(op, "batchDiafilter '" + name() + "': ", "membrane module",
                                membrane::typedPropertyWords(), membrane::diafilterOperationKeys());

    // ---- fouling: absent unless declared -----------------------------------
    if (op->found("fouling"))
    {
        auto fd = op->subDict("fouling");
        const std::string law = fd->lookupWord("law");
        if (law == "cake")              foulingLaw_ = FoulingLaw::Cake;
        else if (law == "intermediate") foulingLaw_ = FoulingLaw::Intermediate;
        else if (law == "standard" || law == "complete")
            throw std::runtime_error(
                "batchDiafilter '" + name() + "': Hermia's `" + law + "` law ("
                + (law == "standard" ? "pore walls narrowing inside the membrane"
                                     : "pores sealed at their entrances")
                + ") is not implemented in this unit.  It is REFUSED rather"
                " than approximated by a neighbouring law that would fit the"
                " data and mean something else.  Declare `cake` (a deposited"
                " layer) or `intermediate` (progressive pore blocking) if"
                " either describes your feed.");
        else
            throw std::runtime_error(
                "batchDiafilter '" + name() + "': unknown fouling law '" + law
                + "'.  Implemented: `cake`, `intermediate` (Hermia 1982);"
                  " `standard` and `complete` refuse by name with the reason.");

        foulingK_ = fd->lookupScalar("k");

        //  A BLOCKING LAW IS A CLAIM ABOUT A MECHANISM.  The engine cannot
        //  know whether a deposited layer or a blocked pore describes this
        //  feed, and picking one silently would put a mechanism in the
        //  reader's mouth.  The author states it, in writing, beside the
        //  number.
        if (!fd->found("reason"))
            throw std::runtime_error(
                "batchDiafilter '" + name() + "': the `fouling {}` block needs"
                " a `reason \"...\";`.  A blocking law is a claim about a"
                " MECHANISM -- `cake` asserts a deposited layer, `intermediate`"
                " asserts pores being covered -- and nothing in this engine can"
                " tell which describes your material.  Say why this law fits"
                " this feed, so a reader of the answer can judge it.");
        foulingReason_ = fd->lookupWordOrDefault("reason", "");
    }

    const std::string mode = op->lookupWordOrDefault("mode", "concentration");
    if (mode == "constantVolume")      ratio_ = 1.0;
    else if (mode == "concentration")  ratio_ = 0.0;
    else
        throw std::runtime_error(
            "batchDiafilter '" + name() + "': unknown mode '" + mode
            + "'.  Known modes: `concentration` (no diafiltrate; the vessel"
              " shrinks and solutes concentrate) and `constantVolume`"
              " (solvent made up as fast as it permeates; solutes wash out).");

    // ---- solutes and their permeabilities ---------------------------------
    //  The aqueous carrier, from its ONE home (water unless declared); what
    //  the vessel ACCEPTS is its declared contract (`acceptance()`, C188),
    //  judged on the initial holdup before anything is built on it.
    iWater_ = thermo.findAqueousSolvent();
    {   AcceptanceInlet in;  in.streamName = "initial holdup";
        auto i0 = unitDict->subDict("initial");  in.T = i0->lookupScalar("T");
        in.P = i0->lookupScalar("P");  in.z = readComposition(i0, thermo,
            "batchDiafilter '" + name() + "' init");
        checkAcceptance(acceptance(), type(), in, thermo, "batchDiafilter '" + name() + "'"); }

    soluteIdx_.clear();
    B_s_.clear();
    for (std::size_t i = 0; i < N; ++i)
    {
        if (i == iWater_) continue;
        if (!thermo.comp(i).isNonvolatile()) continue;
        soluteIdx_.push_back(i);
        const scalar Bi = membrane_->B_s(compNames_[i]);
        B_s_.push_back(Bi);
        if (Bi == 0.0 && verbosity_ >= 1 && transport_->readsMembranePermeabilities())
            std::cout << "  WARNING  membrane '" << membraneName_
                      << "' has no B_s entry for solute '" << compNames_[i]
                      << "' --- assuming perfect rejection (B_s = 0)\n";
    }

    if (const auto* g = transport_->gelLimit())
        for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
            if (compNames_[soluteIdx_[s]] == g->solute) gel_ = s;

    // ---- the initial charge, from 0/internalStates/<unit> -----------------
    //  choupoBatch re-inserts each vessel's `holdup {}` block as
    //  `initial{}` -- the SINGLE source of truth for a holdup; an inline
    //  block in flowsheetDict is refused by the driver.  Same grammar and
    //  the same `readComposition` helper every other vessel reads, so a
    //  student who can author a batch reactor can author this.
    auto init = unitDict->subDict("initial");
    state_.T  = init->lookupScalar("T");
    state_.P  = init->lookupScalar("P");
    state_.vf = 0.0;                              // a retentate is a liquid

    //  THE WALL, from the one home.  No correlation here (the case declares
    //  k_film, see above), so every solute sees the constant; the
    //  `polarisation {}` policy is read all the same, so a vessel fed ion by
    //  ion can couple its film by `ionCoupling electroneutral;`.  A neutral
    //  solute's diffusivity is not needed on a constant k and is passed as
    //  NaN; an ion's is resolved from its species record only if the
    //  coupling asks for it.
    polarisation_ = std::make_unique<membrane::Polarisation>(
        membrane::buildPolarisation(op, thermo, soluteIdx_, nullptr, kFilm_,
                                    std::numeric_limits<scalar>::quiet_NaN(),
                                    state_.T, "batchDiafilter '" + name() + "'",
                                    verbosity_, transport_->decomposesSaltsIntoIons()));
    const scalar nTot = init->lookupScalar("totalMoles");
    const sVector x   =
        readComposition(init, thermo, "batchDiafilter '" + name() + "' init");
    state_.n.assign(N, 0.0);
    for (std::size_t i = 0; i < N; ++i) state_.n[i] = nTot * x[i];

    if (state_.totalMoles() <= 0.0)
        throw std::runtime_error(
            "batchDiafilter '" + name() + "': the initial holdup is empty."
            "  A vessel's initial state lives in `0/internalStates/<unit>`.");

    //  rho_d, the make-up solvent alone.  A constant of the run (T and P_feed
    //  are), and the first guess of the permeate's density.  Its use is
    //  recorded only where make-up really enters.
    {
        sVector solvent(N, 0.0);
        solvent[iWater_] = 1.0;
        rhoDia_ = densityOf(solvent, "make-up solvent", ratio_ > 0.0);
    }

    Sperm_.assign(soluteIdx_.size(), 0.0);
    state_.V = volumeOf(state_.n);
    measurePartialVolumes();
    referTheRunToNow();

    //  The holdup file may state a volume.  The unit does not read it: the
    //  volume of the moles written beside it is a result.  Two values for one
    //  quantity are said out loud.
    if (init->found("V") && verbosity_ >= 1)
    {
        const scalar Vfile = init->lookupScalar("V", Dims::volume);
        if (std::abs(Vfile / V0_ - 1.0) > 1.0e-6)
            std::cout << "  [holdup] batchDiafilter '" << name() << "': the holdup"
                         " file states V " << std::setprecision(9) << Vfile
                      << " m3, which is NOT read; the moles it lists occupy "
                      << V0_ << " m3 at the density of their own composition\n"
                      << std::setprecision(6);
    }

    const Fluxes f0 = acceptedFluxes();
    if (verbosity_ >= 2)
    {
        std::cout << "\n=== batchDiafilter '" << name() << "' ===\n"
                  << "  membrane   " << membraneName_
                  << "   transport " << transport_->type()
                  << "   osmotic " << osmotic_->type() << "\n"
                  << "  mode       " << mode
                  << (ratio_ > 0.0
                          ? "  (make-up solvent enters at the permeate's"
                            " volumetric rate, Q_d = Q_p)\n"
                          : "  (no diafiltrate; the vessel shrinks)\n")
                  << "  area       " << area_ << " m2"
                  << "   TMP " << (P_feed_ - P_perm_) / 1.0e5 << " bar"
                  << "   k_film " << kFilm_ << " m/s\n"
                  //  A DECLARED model choice is announced with the reason
                  //  the author gave for it: a blocking law names a
                  //  mechanism, and the reader must be able to weigh it.
                  << (foulingLaw_ == FoulingLaw::None
                        ? std::string("  fouling    NONE declared -- the flux"
                                      " declines only through the physics"
                                      " (osmotic pressure, polarisation)\n")
                        : "  fouling    Hermia "
                          + std::string(foulingLaw_ == FoulingLaw::Cake
                                          ? "CAKE (a deposited layer)"
                                          : "INTERMEDIATE (pore blocking)")
                          + ", k = " + [&]{ std::ostringstream o;
                              o << std::scientific
                                << std::setprecision(3) << foulingK_;
                              return o.str(); }()
                          + "\n             declared because: " + foulingReason_
                          + "\n")
                  << "  V0         " << std::scientific << std::setprecision(4)
                  << V0_ << " m3" << std::defaultfloat << std::setprecision(4)
                  << "   J_w(0) " << f0.J_w * 3.6e6 << " LMH\n"
                  << "  density    each liquid at its OWN composition, all"
                     " counted at the holdup's pressure (P_feed "
                  << P_feed_ / 1.0e5 << " bar):\n"
                  << std::fixed << std::setprecision(2)
                  << "             retentate " << f0.rho_r
                  << "   permeate " << f0.rho_p
                  << (ratio_ > 0.0 ? "   make-up solvent " : "   pure solvent ")
                  << rhoDia_ << " kg/m3   (permeate closed in " << f0.rhoPasses
                  << (f0.rhoPasses == 1 ? " pass)\n" : " passes)\n")
                  << (additive_
                        ? "             the volumes ADD here, V = sum n_i v_i (tested"
                          " at every accepted state)\n"
                        : "             the volumes do NOT add here: the package is"
                          " asked at every stage of the integrator\n")
                  << std::defaultfloat << std::setprecision(6);
        for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
            std::cout << "  R(0) " << std::left << std::setw(12)
                      << compNames_[soluteIdx_[s]] << std::right
                      << std::fixed << std::setprecision(4) << R0_s_[s]
                      << "   c_b " << std::scientific << std::setprecision(4)
                      << f0.c_b[s] << " kmol/m3\n" << std::defaultfloat;
    }
}

// ---------------------------------------------------------------------------
//  the local problem: one bulk state -> the fluxes leaving it
// ---------------------------------------------------------------------------
scalar BatchDiafilter::massOf(const sVector& n) const
{
    scalar mass = 0.0;
    for (std::size_t i = 0; i < n.size(); ++i) mass += n[i] * MW_[i];
    return mass;
}

scalar BatchDiafilter::volumeOf(const sVector& n) const
{
    const scalar mass = massOf(n);
    return mass > 0.0 ? mass / densityOf(n, "retentate", false) : 0.0;
}

scalar BatchDiafilter::densityOf(const sVector& n, const std::string& liquid,
                                 bool record) const
{
    const liquidProperty::Consumer who{ type(), name() };
    scalar total = 0.0;
    for (auto v : n) total += v;

    liquidProperty::Request ask;
    ask.thermo = thermo_;
    ask.T      = state_.T;
    ask.P      = P_feed_;
    ask.who    = &who;
    ask.record = record;
    ask.x.assign(n.size(), 0.0);
    for (std::size_t i = 0; i < n.size(); ++i) ask.x[i] = n[i] / total;

    //  A refusal of the package's keeps its own words and its type; what it
    //  cannot know is which liquid was asked for, and when.
    const auto where = [&]
    {
        std::ostringstream o;
        o << "batchDiafilter '" << name() << "': the density of the " << liquid
          << " was refused";
        if (V0_ > 0.0 && state_.totalMoles() > 0.0)
            o << ", with the vessel down to 1/" << std::setprecision(4)
              << massOf(n0_) / massOf(state_.n) << " of its charge by mass at"
                 " the last accepted instant, t = " << tAccepted_ << " s";
        o << ".  ";
        return o.str();
    };
    try { return liquidProperty::density(ask).value; }
    catch (const PropertyDomainTrial& e)
    { throw PropertyDomainTrial(e.kind, where() + e.what(), e.remedy); }
    catch (const PropertyDomainError& e)
    { throw PropertyDomainError(e.kind, where() + e.what(), e.remedy); }
}

//  The solvent in one cubic meter of permeate, from the package's density at
//  the permeate's own composition.  c_p,s is known; the composition is not
//  until the solvent is.  So: fill the cubic meter with solvent, ask what
//  volume the mixture takes, and top it up (or take away) by what is missing.
//  With additive volumes the first correction is exact and the next pass
//  confirms it.
scalar BatchDiafilter::permeateSolvent(const std::vector<scalar>& c_p, bool record,
                                       int& passes) const
{
    constexpr scalar tolerance = 1.0e-14;       // m3 per m3
    constexpr int    maxPasses = 30;

    sVector c(state_.n.size(), 0.0);            // kmol per m3 of permeate
    for (std::size_t s = 0; s < soluteIdx_.size(); ++s) c[soluteIdx_[s]] = c_p[s];
    c[iWater_] = rhoDia_ / MW_[iWater_];

    scalar missing = 0.0;
    for (passes = 1; passes <= maxPasses; ++passes)
    {
        missing = 1.0 - massOf(c) / densityOf(c, "permeate", false);   // m3
        if (std::abs(missing) <= tolerance)
        {
            if (record) densityOf(c, "permeate", true);
            return c[iWater_];
        }
        c[iWater_] += missing * rhoDia_ / MW_[iWater_];
        if (!(c[iWater_] > 0.0)) break;         // the solutes alone overfill it
    }
    std::ostringstream o;
    o << "batchDiafilter '" << name() << "': the density of the permeate did not"
         " close in " << maxPasses << " passes (a cubic meter is still "
      << missing << " m3 short).  A permeate that concentrated is not the dilute"
         " liquid this unit's balance assumes.";
    throw std::runtime_error(o.str());
}

//  THE PARTIAL MOLAR VOLUMES, and whether they are constants here.  A density
//  of the package may solve an equation of state, and the integrator asks for
//  the volume tens of times per written instant.  When the package's volumes
//  are ADDITIVE,
//
//      V(n) = sum_i n_i v_i       with v_i constant at this T and P,
//
//  that sum IS the package's answer, so the trial stages of the integrator use
//  it.  The v_i come from the package's own densities: the pure solvent's,
//  and for each solute the volume the charge loses when that solute is taken
//  out.  Additivity is then TESTED, never assumed: on the charge, on the
//  charge with half its solutes, and on every accepted state of the run
//  (setOdeState).  A package that fails it is asked at every stage instead.
//  A recipe charge may bring a solute the vessel did not hold: measured again.
void BatchDiafilter::measurePartialVolumes()
{
    const sVector& n = state_.n;
    v_.assign(n.size(), 0.0);
    v_[iWater_] = MW_[iWater_] / rhoDia_;
    for (const std::size_t i : soluteIdx_)
    {
        if (!(n[i] > 0.0)) continue;
        sVector without = n;
        without[i] = 0.0;
        v_[i] = (state_.V - volumeOf(without)) / n[i];
    }
    sVector half = n;
    for (const std::size_t i : soluteIdx_) half[i] *= 0.5;
    additive_ = volumesAdd(n, state_.V) && volumesAdd(half, volumeOf(half));
}

bool BatchDiafilter::volumesAdd(const sVector& n, scalar V) const
{
    return std::abs(additiveVolume(n) / V - 1.0) <= 1.0e-12;
}

scalar BatchDiafilter::additiveVolume(const sVector& n) const
{
    scalar V = 0.0;
    for (std::size_t i = 0; i < n.size(); ++i) V += n[i] * v_[i];
    return V;
}

scalar BatchDiafilter::amountOut(std::size_t i, scalar out) const
{
    if (out >= 0.0) return out;
    const scalar scale = std::max(std::abs(nLastDischarge_[i]), std::abs(state_.n[i]));
    if (out >= -1.0e-12 * scale) return 0.0;               // round-off
    std::ostringstream o;
    o << "batchDiafilter '" << name() << "': " << -out << " kmol of "
      << compNames_[i] << " appeared in the vessel between two instants, after t = "
      << tAccepted_ << " s.  It did not come through the membrane, and no recipe"
         " transfer or make-up brought it.";
    throw std::runtime_error(o.str());
}

//  1/A_eff = 1/A_w + r_f(v),  v = permeated volume per unit area.
//  Applied where the CONTEXT is assembled, so both transport laws are served
//  and neither is touched -- see BatchDiafilter.H.
scalar BatchDiafilter::effectivePermeance(scalar Vperm) const
{
    const scalar Aw = membrane_->A_w();
    if (foulingLaw_ == FoulingLaw::None || area_ <= 0.0) return Aw;

    const scalar v = std::max(Vperm, 0.0) / area_;      // m3/m2 = m
    switch (foulingLaw_)
    {
        case FoulingLaw::Cake:
            //  r_f grows in proportion to what has been filtered.
            return 1.0 / (1.0 / Aw + foulingK_ * v);
        case FoulingLaw::Intermediate:
            //  the resistance grows in proportion to itself.
            return Aw * std::exp(-foulingK_ * v);
        default:
            return Aw;
    }
}

BatchDiafilter::Fluxes BatchDiafilter::evaluate(const sVector& n, scalar Vperm,
                                                bool accepted) const
{
    const std::size_t N  = n.size();
    const std::size_t Ns = soluteIdx_.size();

    Fluxes f;
    scalar total = 0.0;
    for (auto v : n) total += std::max(v, 0.0);
    if (!(total > 0.0))                     // a recipe emptied it: nothing filters
    {
        f.c_b.assign(Ns, 0.0);
        f.c_p.assign(Ns, 0.0);
        f.J_s.assign(Ns, 0.0);
        return f;
    }

    sVector z(N, 0.0);
    for (std::size_t i = 0; i < N; ++i) z[i] = std::max(n[i], 0.0) / total;

    //  V = M/rho_r(n),  c_b,s = n_s/V
    const bool addVolumes = additive_ && !accepted;
    f.rho_r = addVolumes ? massOf(z) / additiveVolume(z)
                         : densityOf(z, "retentate", accepted);
    const auto bulk = membrane::toBulk(total, z, MW_, f.rho_r, N);
    f.V = bulk.Q;

    f.c_b.assign(Ns, 0.0);
    for (std::size_t s = 0; s < Ns; ++s) f.c_b[s] = bulk.c[soluteIdx_[s]];

    membrane::TransportContext ctx{ *thermo_, soluteIdx_, B_s_,
                                    effectivePermeance(Vperm), *polarisation_,
                                    MassTransferContext{},
                                    P_feed_, P_perm_, state_.T, f.c_b,
                                    *osmotic_, membrane_, nullptr };
    const auto sol = transport_->localFluxes(ctx);

    f.J_w = sol.J_w;
    f.Q_p = sol.J_w * area_;
    f.c_p = sol.c_p;
    f.J_s = sol.J_s;
    f.Q_d = ratio_ * f.Q_p;

    //  One cubic meter of permeate:  c_p,w v_w + sum_s c_p,s v_s = 1, and
    //  rho_p = sum_i c_p,i MW_i.  With no permeate there is no composition
    //  (c_p = J_s/J_w) and nothing leaves.
    if (f.Q_p > 0.0)
    {
        scalar soluteVolume = 0.0, soluteMass = 0.0;       // m3/m3, kg/m3
        for (std::size_t s = 0; s < Ns; ++s)
        {
            soluteVolume += f.c_p[s] * v_[soluteIdx_[s]];
            soluteMass   += f.c_p[s] * MW_[soluteIdx_[s]];
        }
        const scalar c_pw = addVolumes ? (1.0 - soluteVolume) / v_[iWater_]
                                       : permeateSolvent(f.c_p, accepted, f.rhoPasses);
        f.rho_p = c_pw * MW_[iWater_] + soluteMass;
    }
    return f;
}

//  The columns, the time directory and the final report all print the same
//  accepted state: it is evaluated once.
const BatchDiafilter::Fluxes& BatchDiafilter::acceptedFluxes() const
{
    if (nEvaluated_ != state_.n || VpermEvaluated_ != Vperm_)
    {
        evaluated_      = evaluate(state_.n, Vperm_, true);
        nEvaluated_     = state_.n;
        VpermEvaluated_ = Vperm_;
    }
    return evaluated_;
}

// ---------------------------------------------------------------------------
//  the packed ODE:  Y = [ n_0 .. n_{N-1}, V_perm, S_0 .. S_{Ns-1}, D ]
// ---------------------------------------------------------------------------
sVector BatchDiafilter::odeState() const
{
    sVector y = state_.n;
    y.push_back(Vperm_);
    y.insert(y.end(), Sperm_.begin(), Sperm_.end());
    y.push_back(D_);
    return y;
}

std::size_t BatchDiafilter::odeNPositive() const
{
    //  Every mole number, and the permeated volume -- all monotone in the
    //  physics and all meaningless below zero.  (The rows after them, the
    //  permeate-weighted integrals S_s and the diavolumes D, are positive
    //  too, but they sit after V_perm and the integrator's guard marks a
    //  contiguous prefix; their derivatives c_b Q_p and Q_d/V are
    //  non-negative by construction.)
    return state_.n.size() + 1;
}

void BatchDiafilter::setOdeState(const sVector& y)
{
    const std::size_t N = state_.n.size();
    //  The package judges the new amounts before they become the state: a
    //  refusal then describes the last accepted instant.
    const sVector n(y.begin(), y.begin() + static_cast<long>(N));
    const scalar  V = volumeOf(n);
    state_.n = n;
    state_.V = V;
    Vperm_   = y[N];
    for (std::size_t s = 0; s < Sperm_.size(); ++s) Sperm_[s] = y[N + 1 + s];
    D_       = y[N + 1 + Sperm_.size()];
    midStep_ = true;
    if (additive_ && state_.V > 0.0 && !volumesAdd(state_.n, state_.V))
    {
        additive_ = false;
        if (verbosity_ >= 1)
            std::cout << "  [density] batchDiafilter '" << name() << "': the liquid"
                         " volumes stopped adding up; the package's density is now"
                         " asked at every stage of the integrator\n";
    }
}

sVector BatchDiafilter::odeDerivative(const sVector& y) const
{
    const std::size_t N  = state_.n.size();
    const std::size_t Ns = soluteIdx_.size();

    sVector n(y.begin(), y.begin() + static_cast<long>(N));
    //  V_perm is a state like the amounts: the fouling resistance of a stage is
    //  the stage's own, not that of the last accepted instant.
    const Fluxes f = evaluate(n, y[N], false);

    sVector d(N + 2 + Ns, 0.0);

    //  Solutes:  dn_s/dt = -J_s A.  The make-up is pure solvent and brings
    //  none.
    scalar soluteMassOut = 0.0;                    // kg/s
    for (std::size_t s = 0; s < Ns; ++s)
    {
        const scalar out = f.J_s[s] * area_;       // kmol/s
        d[soluteIdx_[s]] = -out;
        soluteMassOut   += out * MW_[soluteIdx_[s]];
    }

    //  Solvent:  dn_w/dt = w_in - w_out, each liquid at its own density.
    const scalar w_out = (f.Q_p * f.rho_p - soluteMassOut) / MW_[iWater_];   // kmol/s
    const scalar w_in  = f.Q_d * rhoDia_ / MW_[iWater_];                     // kmol/s
    d[iWater_] = w_in - w_out;

    //  The permeated VOLUME: the permeate's and the make-up's records are
    //  differences of it.
    d[N] = f.Q_p;

    //  The permeate-weighted integral of the bulk concentration, per
    //  solute: dS_s/dt = c_b,s Q_p.  It feeds nothing back (no derivative
    //  reads S), so it cannot change the trajectory; it is integrated here,
    //  beside the inventory and V_perm, so the time-averaged rejection in
    //  kpis() is built from states the integrator accepted together.
    for (std::size_t s = 0; s < Ns; ++s)
        d[N + 1 + s] = f.c_b[s] * f.Q_p;

    //  The diavolumes, dD/dt = Q_d/V.  Read back by nothing either.
    d[N + 1 + Ns] = (f.V > 0.0) ? f.Q_d / f.V : 0.0;
    return d;
}

// ---------------------------------------------------------------------------
//  step -- only reached if a driver advances this unit with a fixed dt.
// ---------------------------------------------------------------------------
void BatchDiafilter::step(scalar /*t*/, scalar dt)
{
    //  Classical RK4 on the packed vector, as every other batch vessel.
    const auto axpy = [](const sVector& a, scalar f, const sVector& b)
    {
        sVector r(a.size());
        for (std::size_t i = 0; i < a.size(); ++i) r[i] = a[i] + f * b[i];
        return r;
    };
    sVector y = odeState();
    const sVector k1 = odeDerivative(y);
    const sVector k2 = odeDerivative(axpy(y, 0.5 * dt, k1));
    const sVector k3 = odeDerivative(axpy(y, 0.5 * dt, k2));
    const sVector k4 = odeDerivative(axpy(y,       dt, k3));
    for (std::size_t i = 0; i < y.size(); ++i)
        y[i] += dt / 6.0 * (k1[i] + 2.0 * k2[i] + 2.0 * k3[i] + k4[i]);

    for (std::size_t i = 0; i < state_.n.size(); ++i)
        if (y[i] < 0.0)
            throw std::runtime_error(
                "batchDiafilter '" + name() + "': the fixed step overshot -- the"
                " amount of " + compNames_[i] + " went negative.  Reduce deltaT,"
                " or declare `timeStepping adaptive;`.");
    setOdeState(y);
}

// ---------------------------------------------------------------------------
//  the permeate leaves continuously and is a real external outlet
// ---------------------------------------------------------------------------
BatchState BatchDiafilter::takeContinuousDischarge(scalar tNow)
{
    (void) tNow;
    BatchState out;
    out.n.assign(state_.n.size(), 0.0);
    out.T  = state_.T;
    out.P  = P_perm_;           // Pa, as every other BatchState (C390)
    out.vf = 0.0;

    //  Every amount is a DIFFERENCE of accepted states, never a flux
    //  integrated a second time, so the campaign's balance closes as an
    //  identity.  A solute has no inlet: what left the vessel went through
    //  the membrane.  The solvent has one, the make-up of the same interval:
    //
    //      W_out = W_in - (n_w - n_w,previous)
    const scalar dV   = Vperm_ - VpermLastOut_;
    const scalar W_in = (makeUpVolume() - makeUpLastOut_) * rhoDia_ / MW_[iWater_];
    for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
    {
        const std::size_t i = soluteIdx_[s];
        out.n[i] = amountOut(i, nLastDischarge_[i] - state_.n[i]);
    }
    out.n[iWater_] = amountOut(iWater_, W_in - (state_.n[iWater_] - nLastDischarge_[iWater_]));

    VpermLastOut_   = Vperm_;
    makeUpLastOut_  = makeUpVolume();
    nLastDischarge_ = state_.n;
    out.V = dV;
    return out;
}

// ---------------------------------------------------------------------------
//  the make-up solvent crosses the boundary INTO the vessel
// ---------------------------------------------------------------------------
std::vector<BatchUnitOperation::DatumAmendment>
BatchDiafilter::takeDatumAmendments()
{
    //  Through the ONE boundary hook since 2026-08-30 (debt #15): the
    //  amendment declares its own kind word (`externalIntake` -- a flow,
    //  not a re-declared feed) and asks for the ACCUMULATING record shape
    //  (one ledger record per vessel, extended in place, not one per
    //  step).  Pure solvent at its own density rho_d, at `diafiltrateRatio`
    //  times the permeate's volumetric rate: the same Q_d the derivative
    //  integrates, over the same permeated volume.  Declaring it is not bookkeeping: without it the
    //  campaign balance sees the vessel hold its inventory while
    //  thousands of kilograms leave, and reports a leak it is right to
    //  report (diafilter01's first run: closure 0.998, 4996 kg
    //  unaccounted -- the balance was right and the unit was wrong).
    const scalar dV = makeUpVolume() - makeUpLastIn_;                  // m3
    makeUpLastIn_ = makeUpVolume();
    if (dV <= 0.0) return {};

    DatumAmendment am;
    am.into       = true;
    am.kind       = "externalIntake";
    am.accumulate = true;
    am.why        = (arcs_.size() == 1 && ratio_ == 1.0)
        ? "constant-volume make-up solvent (diafiltrate)"
        : "make-up solvent (diafiltrate), diafiltrateRatio times the permeate's volumetric rate";
    am.pkg.n.assign(state_.n.size(), 0.0);
    am.pkg.T  = state_.T;
    am.pkg.P  = state_.P;
    am.pkg.vf = 0.0;
    am.pkg.n[iWater_] = dV * rhoDia_ / MW_[iWater_];
    am.pkg.V = dV;
    return { am };
}

// ---------------------------------------------------------------------------
//  the arcs, and what a recipe may do to a vessel that is filtering
// ---------------------------------------------------------------------------
BatchDiafilter::Instant BatchDiafilter::instantNow() const
{
    const Fluxes& f = acceptedFluxes();
    Instant at;
    at.t      = tAccepted_;
    at.V      = f.V;
    at.Vperm  = Vperm_;
    at.D      = D_;
    at.makeUp = makeUpVolume();
    at.n      = state_.n;
    at.S      = Sperm_;
    at.R.assign(soluteIdx_.size(), 1.0);
    for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
        if (f.c_b[s] > 0.0) at.R[s] = 1.0 - f.c_p[s] / f.c_b[s];
    return at;
}

void BatchDiafilter::referTheRunToNow()
{
    n0_             = state_.n;
    V0_             = state_.V;
    nLastDischarge_ = state_.n;
    nMoved_.assign(state_.n.size(), 0.0);
    nDrawn_.assign(state_.n.size(), 0.0);
    moved_ = false;
    //  The initial observed rejection per solute -- the number the classical
    //  washout law would be evaluated at, taken from THIS run rather than
    //  declared, so the comparison it feeds cannot be arranged.
    const Instant at = instantNow();
    R0_s_ = at.R;
    rho0_ = acceptedFluxes().rho_r;
    arcs_ = { Arc{ ratio_, at, at } };
    gelLast_ = gelBefore_ = gelBest_ = gelAfter_ = GelSample{};
    gelRose_ = gelFell_ = gelJoined_ = false;
    watchGel();
}

void BatchDiafilter::setRunWindow(scalar t0, scalar /*t1*/)
{
    tAccepted_ = t0;
    arcs_.front().start.t = t0;
}

void BatchDiafilter::openArc()
{
    //  Nothing has filtered since the last arc began: this one replaces its
    //  start.  At the start of the run that is a second word on the charge.
    if (arcs_.back().start.t == tAccepted_)
    {
        if (arcs_.size() == 1) referTheRunToNow();
        else arcs_.back() = Arc{ ratio_, instantNow(), {} };
    }
    else
        arcs_.push_back(Arc{ ratio_, instantNow(), {} });

    if (verbosity_ < 1) return;
    std::ostringstream o;                    // its own number format
    o << std::setprecision(8) << "  [arc] batchDiafilter '" << name() << "': arc "
      << arcs_.size() << " begins at t = " << tAccepted_ << " s with "
      << arcs_.back().start.V << " m3; Q_d = " << ratio_ << " Q_p"
      << (arcs_.back().start.V > 0.0 ? "" : "  (EMPTY: nothing filters until it is charged)");
    std::cout << o.str() << "\n";
}

void BatchDiafilter::setOperationParameter(const std::string& key, scalar value)
{
    const std::string where = "batchDiafilter '" + name() + "': ";
    if (key == "mode")
        throw std::runtime_error(where + "`mode` is a word, and a recipe's"
            " setParameter carries a number.  Write `key diafiltrateRatio; value 0;`"
            " for `concentration` or `value 1;` for `constantVolume`.");
    if (key != "diafiltrateRatio")
        throw std::runtime_error(where + "does not accept runtime parameter '" + key
            + "'.  A recipe may set `diafiltrateRatio` (the make-up over the"
              " permeate, by volume, from 0 to 1).");
    if (!(value >= 0.0 && value <= 1.0))
    {
        std::ostringstream o;
        o << where << "`diafiltrateRatio` " << value << " is outside 0 to 1.  Above 1"
             " the make-up fills the vessel, and this unit is told no capacity to"
             " judge the level against (design C1009, R11, names the case that"
             " would need it); below 0 is not a make-up.";
        throw std::runtime_error(o.str());
    }
    if (value == ratio_)
    {
        std::ostringstream o;
        o << "  [arc] batchDiafilter '" << name() << "': diafiltrateRatio is already "
          << value << "; no new arc\n";
        if (verbosity_ >= 1) std::cout << o.str();
        return;
    }

    //  What permeated so far was made up at the ratio that held then.
    arcs_.back().end = instantNow();
    makeUpBanked_    = makeUpVolume();
    VpermBanked_     = Vperm_;
    ratio_           = value;
    nEvaluated_.clear();                     // the kept fluxes carry the old Q_d
    if (ratio_ > 0.0)
    {
        sVector solvent(state_.n.size(), 0.0);
        solvent[iWater_] = 1.0;
        densityOf(solvent, "make-up solvent", true);      // its use, on record
    }
    openArc();
}

void BatchDiafilter::notifyStateWillChange()
{
    if (midStep_)
        throw std::runtime_error("batchDiafilter '" + name() + "': another vessel's"
            " `dischargeTo` feeds this one while it filters.  A continuous feed is a"
            " term its balance does not have (the volume, the diavolumes and the"
            " washout law would all miss it).  Collect that stream in a"
            " batchAccumulator and bring it with a recipe `transfer`.");
    arcs_.back().end = instantNow();
    nBefore_ = state_.n;
    TBefore_ = state_.T;
}

void BatchDiafilter::notifyStateChanged()
{
    if (nBefore_.empty()) return;            // an empty package: nothing moved

    bool charged = false;
    for (std::size_t i = 0; i < state_.n.size(); ++i)
    {
        const scalar dn = state_.n[i] - nBefore_[i];
        nLastDischarge_[i] += dn;
        nMoved_[i]         += dn;
        if (dn < 0.0) nDrawn_[i] -= dn;
        if (dn > 0.0) charged = true;
    }
    nBefore_.clear();
    const bool first = !moved_;
    moved_ = true;

    if (charged)
    {
        //  The densities and the films of this unit are those of one
        //  temperature, and its contract is judged on what it holds.
        if (std::abs(state_.T - TBefore_) > 1.0e-4)
        {
            std::ostringstream o;
            o << "batchDiafilter '" << name() << "': a recipe charge took the vessel"
                 " from " << TBefore_ << " to " << state_.T << " K at t = " << tAccepted_
              << " s.  This unit filters at one temperature: bring the charge to "
              << TBefore_ << " K before it is transferred.";
            throw std::runtime_error(o.str());
        }
        AcceptanceInlet in;
        in.streamName = "holdup after the recipe charge";
        in.T = state_.T;
        in.P = state_.P;
        in.z = state_.n;
        const scalar total = state_.totalMoles();
        for (auto& z : in.z) z /= total;
        checkAcceptance(acceptance(), type(), in, *thermo_,
                        "batchDiafilter '" + name() + "'");
    }
    state_.V = volumeOf(state_.n);
    if (charged) measurePartialVolumes();
    gelLast_   = GelSample{};                // no path joins the two sides of a transfer
    gelJoined_ = false;
    openArc();
    watchGel();
    if (first && moved_ && verbosity_ >= 1)     // not a charge at the start of the run
        std::cout << "  [arc] batchDiafilter '" << name() << "': a transfer moves the"
                     " volume without the membrane, so this run publishes"
                     " concentrationFactor and the washout pair by arc only\n";
}

// ---------------------------------------------------------------------------
//  the gel solute's c J, and where the run met its largest
// ---------------------------------------------------------------------------
BatchDiafilter::GelSample BatchDiafilter::gelSample(const sVector& n, scalar Vperm,
                                                    const Fluxes& f) const
{
    GelSample g;
    g.set   = true;
    g.c     = f.c_b[gel_] * MW_[soluteIdx_[gel_]];      // kg/m3
    g.cJ    = g.c * (f.J_w * 3.6e6);                    // kg/m3 L/(m2 h) = g/(m2 h)
    g.Vperm = Vperm;
    g.n     = n;
    return g;
}

void BatchDiafilter::watchGel()
{
    if (gel_ == npos_) return;
    const GelSample now = gelSample(state_.n, Vperm_, acceptedFluxes());
    constexpr scalar same = 1.0e-9;          // relative: a level held is not a maximum
    if (!gelBest_.set || now.cJ > gelBest_.cJ)
    {
        if (!gelJoined_) gelRose_ = false;   // the first state, or a transfer's
        else if (now.cJ > gelBest_.cJ * (1.0 + same))
        {
            gelRose_ = true;
            gelFell_ = false;
        }
        gelBefore_ = gelLast_;
        gelBest_   = now;
        gelAfter_  = GelSample{};
        gelJoined_ = true;
    }
    else if (gelJoined_)
    {
        if (!gelAfter_.set) gelAfter_ = now;
        if (now.cJ < gelBest_.cJ * (1.0 - same)) gelFell_ = true;
    }
    gelLast_ = now;
}

//  The largest c J on the path through the three states kept.  Between two of
//  them the amounts are taken as linear in the path's own coordinate; c J is a
//  function of the bulk concentration, which passes through every value between,
//  so the maximum and the concentration at it are the law's and not the path's.
//  A golden section: a cJ of a pressure-controlled flux that meets the gel limit
//  has a corner, and no derivative there.
BatchDiafilter::GelSample BatchDiafilter::gelMaximum() const
{
    GelSample best = gelBest_;
    if (!gelRose_ || !gelFell_) return best;

    const auto between = [&](const GelSample& a, const GelSample& b, scalar w)
    {
        sVector n(a.n.size());
        for (std::size_t i = 0; i < n.size(); ++i) n[i] = (1.0 - w) * a.n[i] + w * b.n[i];
        const scalar Vperm = (1.0 - w) * a.Vperm + w * b.Vperm;
        return gelSample(n, Vperm, evaluate(n, Vperm, false));
    };
    const scalar golden = 0.5 * (std::sqrt(5.0) - 1.0);
    for (const auto& side : { std::pair{ &gelBefore_, &gelBest_ },
                              std::pair{ &gelBest_, &gelAfter_ } })
    {
        if (!side.first->set || !side.second->set) continue;
        const auto at = [&](scalar w) { return between(*side.first, *side.second, w); };
        scalar lo = 0.0, hi = 1.0;
        GelSample left = at(1.0 - golden), right = at(golden);
        while (hi - lo > 1.0e-10)
        {
            if (left.cJ < right.cJ)
            {
                lo    = hi - golden * (hi - lo);
                left  = right;
                right = at(lo + golden * (hi - lo));
            }
            else
            {
                hi    = lo + golden * (hi - lo);
                right = left;
                left  = at(hi - golden * (hi - lo));
            }
        }
        for (const auto& g : { left, right })
            if (g.cJ > best.cJ) best = g;
    }
    return best;
}

// ---------------------------------------------------------------------------
//  what the run publishes
// ---------------------------------------------------------------------------
std::vector<std::pair<std::string, scalar>>
BatchDiafilter::trajectoryExtras() const
{
    const Fluxes& f = acceptedFluxes();
    std::vector<std::pair<std::string, scalar>> x;
    x.emplace_back("V_m3",        f.V);
    x.emplace_back("rho_kgm3",    f.rho_r);
    x.emplace_back("J_w_LMH",     f.J_w * 3.6e6);   // m/s -> L/(m2.h)
    x.emplace_back("Q_p_m3s",     f.Q_p);
    x.emplace_back("diavolumes",  D_);
    x.emplace_back("diafiltrateRatio", ratio_);
    x.emplace_back("V_perm_m3",   Vperm_);
    //  What a balance under the permeate tank reads.
    x.emplace_back("m_perm_kg",   massPermeated());
    if (foulingLaw_ != FoulingLaw::None)
        x.emplace_back("A_eff_over_A_w",
                       effectivePermeance(Vperm_) / membrane_->A_w());
    x.emplace_back("TMP_bar",     (P_feed_ - P_perm_) / 1.0e5);
    for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
    {
        const std::string nm = compNames_[soluteIdx_[s]];
        x.emplace_back("c_b_" + nm, f.c_b[s]);
        x.emplace_back("c_p_" + nm, f.c_p[s]);
        //  THE OBSERVED REJECTION, which the classical washout law assumes
        //  is a constant and which this column exists to show is not.
        x.emplace_back("R_obs_" + nm,
                       (f.c_b[s] > 0.0) ? 1.0 - f.c_p[s] / f.c_b[s] : 1.0);
    }
    if (gel_ != npos_)                                      // g/(m2 h)
        x.emplace_back("cJ_" + compNames_[soluteIdx_[gel_]],
                       gelSample(state_.n, Vperm_, f).cJ);
    return x;
}

std::map<std::string, scalar> BatchDiafilter::kpis() const
{
    const Fluxes& f = acceptedFluxes();
    std::map<std::string, scalar> k;
    k["V_final_m3"]          = f.V;
    k["V_initial_m3"]        = V0_;
    if (!moved_)
        k["concentrationFactor"] = (f.V > 0.0) ? V0_ / f.V : 0.0;
    k["diavolumes"]          = D_;
    k["V_permeated_m3"]      = Vperm_;
    k["rho_initial_kgm3"]    = rho0_;
    if (f.V > 0.0) k["rho_final_kgm3"] = f.rho_r;
    k["m_permeated_kg"]      = massPermeated();
    k["m_diafiltrate_kg"]    = makeUpMoles() * MW_[iWater_];
    //  Equal volumes in and out hold the level only while the liquids mix
    //  with additive volumes; this is how far they did not.
    if (arcs_.size() == 1 && ratio_ == 1.0) k["V_drift_rel"] = f.V / V0_ - 1.0;
    if (foulingLaw_ != FoulingLaw::None)
        k["A_eff_over_A_w_final"] =
            effectivePermeance(Vperm_) / membrane_->A_w();
    k["J_w_final_LMH"]       = f.J_w * 3.6e6;

    for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
    {
        const std::size_t i  = soluteIdx_[s];
        const std::string nm = compNames_[i];
        const scalar R = (f.c_b[s] > 0.0) ? 1.0 - f.c_p[s] / f.c_b[s] : 1.0;
        k["R_initial_" + nm] = R0_s_[s];
        if (f.V > 0.0) k["R_final_" + nm] = R;
        //  What did not cross the membrane, over what was charged.
        const scalar charged = n0_[i] + nMoved_[i] + nDrawn_[i];
        const scalar kept    = charged > 0.0 ? (state_.n[i] + nDrawn_[i]) / charged : 0.0;
        k["recovery_"  + nm] = kept;

        //  THE CAMPAIGN'S REJECTION, a TIME average -- the batch counterpart
        //  of the spiral module's R_obs_<solute>, which is a SPATIAL average
        //  (the mixed permeate of the channel against the inlet feed).
        //  Three integrated states, no quadrature of its own:
        //
        //    c_permPooled  = (n0 - n) / V_perm      the pooled permeate:
        //                    every drop collected since t = 0, mixed.  Exact
        //                    -- a solute has no inlet here, so what left
        //                    the inventory went through the membrane (the
        //                    same difference the permeate ledger records); a
        //                    recipe transfer is taken out of the difference.
        //    c_bMeanPerm   = S / V_perm,  S = INTEGRAL c_b dV_perm
        //                    the retentate's bulk concentration averaged
        //                    over the campaign, weighted by the permeate
        //                    rate at each instant (dV_perm = Q_p dt).
        //    R_avg         = 1 - c_permPooled / c_bMeanPerm
        //                  = INTEGRAL R_obs(t) c_b Q_p dt / INTEGRAL c_b Q_p dt
        //                    so R_avg IS a weighted mean of the instantaneous
        //                    R_obs and lies between its extremes.
        //    R_avgVsInitialFeed = 1 - c_permPooled / c_bInitial
        //                    the pooled permeate against the CHARGE -- what a
        //                    rig reports when it analyses the collected
        //                    permeate and the feed it started from.  Not a
        //                    mean of R_obs: a concentrating retentate puts it
        //                    BELOW R_avg, a washed-out solute ABOVE it (for
        //                    0 <= R_obs <= 1) -- it describes the operation.
        //
        //  Published only once something has permeated: before that the
        //  pooled permeate is 0/0 and there is no rejection to state.
        if (Vperm_ > 0.0 && s < Sperm_.size() && Sperm_[s] > 0.0 && V0_ > 0.0)
        {
            const scalar cPool  = (n0_[i] + nMoved_[i] - state_.n[i]) / Vperm_;
            const scalar cMean  = Sperm_[s] / Vperm_;
            const scalar cInit  = n0_[i] / V0_;
            k["c_permPooled_"       + nm] = cPool;
            k["c_bMeanPerm_"        + nm] = cMean;
            k["c_bInitial_"         + nm] = cInit;
            k["R_avg_"              + nm] = 1.0 - cPool / cMean;
            k["R_avgVsInitialFeed_" + nm] = 1.0 - cPool / cInit;
        }

        //  THE LESSON, published where solvent was made up.  Constant-volume
        //  diafiltration is the case a student derives by hand:  c/c_0 =
        //  exp(-(1 - R) N).  With the volume moving too, the amount kept
        //  follows idealKept().  A run that only concentrates has no wash to
        //  compare, and a transfer moves the volume without the membrane: both
        //  leave the pair out.
        const bool washed = std::any_of(arcs_.begin(), arcs_.end(),
                                        [](const Arc& a) { return a.ratio > 0.0; });
        if (washed && !moved_ && f.V > 0.0)
        {
            k["washoutActual_" + nm] = kept;
            k["washoutIdeal_"  + nm] = idealKept(R0_s_[s], D_, V0_, f.V);
        }
    }
    //  WHERE TO WASH, for a solute that forms a gel.  With S = 0 and the flux
    //  at the gel limit, d/dc [c k ln(c_g/c)] = 0 at c_g/e.  The run's own
    //  maximum is beside it, and `cJ_max_passed_` says whether the run went
    //  through a maximum or only stopped at its largest value.
    if (gel_ != npos_)
    {
        const std::string nm = compNames_[soluteIdx_[gel_]];
        const GelSample   g  = gelMaximum();
        k["c_gelOverE_"     + nm] = transport_->gelLimit()->c_gel / std::exp(1.0);  // kg/m3
        k["cJ_max_"         + nm] = g.cJ;                                           // g/(m2 h)
        k["c_atCJmax_"      + nm] = g.c;                                            // kg/m3
        k["cJ_max_passed_"  + nm] = (gelRose_ && gelFell_) ? 1.0 : 0.0;
    }
    if (arcs_.size() > 1)
        for (std::size_t a = 0; a < arcs_.size(); ++a) publishArc(a, k);
    return k;
}

//  THE AMOUNT KEPT AT A CONSTANT REJECTION, over any path of the volume:
//
//      d ln n = -(1 - R) Q_p dt/V ,     Q_p = Q_d - dV/dt
//      n_end/n_start = exp[ -(1 - R) ( D + ln(V_start/V_end) ) ]
//
//  It is an AMOUNT ratio, as `washoutActual_` and `recovery_` are; the ratio of
//  concentrations is this one times V_start/V_end.
scalar BatchDiafilter::idealKept(scalar R, scalar D, scalar Vstart, scalar Vend) const
{
    return std::exp(-(1.0 - R) * (D + std::log(Vstart / Vend)));
}

void BatchDiafilter::publishArc(std::size_t a, std::map<std::string, scalar>& k) const
{
    const Arc&    arc = arcs_[a];
    const Instant b   = arc.start;
    const Instant e   = (a + 1 == arcs_.size()) ? instantNow() : arc.end;
    if (!(e.t > b.t)) return;                       // a switch at the last instant

    const std::string p = "arc" + std::to_string(a + 1) + "_";
    const scalar dVperm = e.Vperm - b.Vperm;                             // m3
    const scalar mDia   = (e.makeUp - b.makeUp) * rhoDia_;               // kg
    k[p + "tStart_s"]         = b.t;
    k[p + "tEnd_s"]           = e.t;
    k[p + "diafiltrateRatio"] = arc.ratio;
    k[p + "V_initial_m3"]     = b.V;
    k[p + "V_final_m3"]       = e.V;
    k[p + "V_permeated_m3"]   = dVperm;
    k[p + "diavolumes"]       = e.D - b.D;
    k[p + "m_permeated_kg"]   = massOf(b.n) + mDia - massOf(e.n);
    k[p + "m_diafiltrate_kg"] = mDia;
    k[p + "J_w_mean_LMH"]     = dVperm / area_ / (e.t - b.t) * 3.6e6;    // m/s -> L/(m2.h)
    if (!(b.V > 0.0)) return;                       // it stood empty
    if (arc.ratio == 1.0) k[p + "V_drift_rel"] = e.V / b.V - 1.0;
    for (std::size_t s = 0; s < soluteIdx_.size(); ++s)
    {
        const std::size_t i  = soluteIdx_[s];
        const std::string nm = compNames_[i];
        if (!(b.n[i] > 0.0)) continue;
        const scalar seen = e.S[s] - b.S[s];
        if (seen > 0.0) k[p + "R_avg_" + nm] = 1.0 - (b.n[i] - e.n[i]) / seen;
        k[p + "recovery_"     + nm] = e.n[i] / b.n[i];
        k[p + "washoutIdeal_" + nm] = idealKept(b.R[s], e.D - b.D, b.V, e.V);
    }
}

// ---------------------------------------------------------------------------
//  energy: priced where it can be, refused by name where it cannot
// ---------------------------------------------------------------------------
std::string BatchDiafilter::energyLedgerGap() const
{
    //  NOT a placeholder.  The filtration is driven by a pump against the
    //  transmembrane pressure, and that shaft work is done on a
    //  recirculation loop this unit does not model -- it is told a TMP, not
    //  a pump, a flow or an efficiency.  The batch ledger's `shaftWork` kind
    //  is reserved and unimplemented.  A campaign containing this unit
    //  therefore CANNOT claim a first law, and says so, rather than closing
    //  a balance with a term quietly set to zero.
    return "batchDiafilter '" + name() + "': the pump work driving the"
           " filtration is NOT ledgered.  This unit is declared a"
           " transmembrane pressure, not a pump -- no flow, no efficiency, no"
           " recirculation loop -- so the shaft work has no honest value here"
           " and the `shaftWork` ledger kind is reserved and unimplemented."
           "  The material and the vessel enthalpy ARE priced; the campaign"
           " energy balance is UNAVAILABLE until a pump is modelled.";
}

//  WHAT THE VESSEL ACCEPTS (DEV.md 4c C188 item 5).  The aqueous carrier
//  (slice B: the one refusal its initialise wrote) and, since slice C, the
//  components its transport carries: the solvent and the `role nonvolatile`
//  solutes it builds a permeance for (`soluteIdx_` in initialise).  Any
//  other holdup component never permeated and was retained whole, in
//  silence -- the spiral-wound module's defect (1), one unit along; the rule
//  is the module's, judged on the initial holdup.
UnitAcceptance BatchDiafilter::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.solvent.aqueousRequired = true;
    a.solvent.why = "the transport laws in this tree assume an aqueous carrier"
        " and price the solvent flux on it.";
    a.solvent.remedy = "add the aqueous solvent (water unless the case"
        " declares another) to the components and to the holdup, or use a"
        " unit that does not make that assumption.";
    a.models.rule = UnitAcceptance::ModelsRule::aqueousSolventAndNonvolatileSolutes;
    a.models.sentence = "the aqueous solvent (water unless the case declares"
        " another) and the solutes the case declares `role nonvolatile;`, each"
        " with its own permeance";
    a.models.why = "any other component would never permeate -- it would stay"
        " in the vessel whole, through every diavolume, with no permeance and"
        " no word said.";
    a.models.remedy = "if the component is a solute this membrane rejects or"
        " passes (ethanol in a wine, say), declare it `role nonvolatile;` in"
        " the case and give the membrane its `B_s` permeance -- it then enters"
        " the transport and the osmotic pressure like any solute (`role` is the"
        " CASE's, so every other unit then also reads it as nonvolatile -- a"
        " flash downstream would no longer boil it); otherwise remove it from"
        " the holdup.";
    return a;
}

} // namespace Choupo
