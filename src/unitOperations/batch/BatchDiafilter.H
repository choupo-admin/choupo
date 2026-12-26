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
    A stirred RETENTATE vessel behind a membrane: the batch half of the
    pressure-driven separation the tree has only ever solved at steady state.

    WHY IT EXISTS.  Everything a membrane needs was already here -- the
    solution-diffusion and DSPM-DE transport laws, the van't Hoff and Pitzer
    osmotic models, the film polarisation, the membrane records -- and all of
    it served exactly one unit, the steady spiral-wound module.  Diafiltration
    and batch concentration are how membranes are actually run at laboratory
    and pilot scale, and how they are taught; `choupoBatch` had no membrane at
    all.  This unit adds no architecture.  It is a `BatchUnitOperation` that
    asks `TransportModel::localFluxes` the same question the module asks, once
    per instant instead of once per channel node.

    THE MODEL (Theory Guide, sec:batch-diafiltration, same symbols and order).
    The vessel is WELL MIXED, so there is one bulk composition and the local
    flux law is evaluated at it.  Three liquids are counted, and each has its
    OWN density, asked of the package at its own composition:

        rho_r    the retentate, at the CURRENT holdup composition
        rho_p    the permeate, at the permeate's own composition
        rho_d    the make-up (diafiltrate), the pure solvent

    With A the membrane area and alpha the make-up ratio, `diafiltrateRatio`:

        V        = sum_i n_i MW_i / rho_r(n)            (BulkConversion.H)
        c_i      = n_i / V
        J_w,J_s  = transport->localFluxes(c, TMP, T, k_film)
        Q_p      = J_w A
        Q_d      = alpha Q_p
        dn_s/dt  = -J_s A                               (solutes)
        w_out    = (Q_p rho_p - sum_s J_s A MW_s)/MW_w  (solvent leaving)
        w_in     = Q_d rho_d/MW_w                       (solvent entering)
        dn_w/dt  = w_in - w_out

    w_out is the permeate's MASS less the solutes in it, never a pure-water
    concentration times Q_p: that would add the solute on top of a full mass
    of water.

    ONE PRESSURE.  The three liquids are counted at the holdup's pressure on
    the feed side, P_feed.  The permeate really leaves at P_permeate; for
    water that is a density difference of about 2e-4 per 5 bar, and one
    pressure keeps the student's own balance dV/dt = Q_d - Q_p exact when the
    volumes are additive.

    ONE NUMBER SAYS WHAT THE VESSEL DOES, and the `mode` is where it starts:

      `concentration`    alpha = 0.  The vessel shrinks; solutes concentrate.
      `constantVolume`   alpha = 1.  Solvent enters at the permeate's
                         volumetric rate; solutes wash out.

    A recipe changes it while the vessel filters (C709), so one run
    concentrates and then washes, as a plant does:

        recipe
        (
            { time 18487; action setParameter; unit retentate;
              key diafiltrateRatio; value 1; }
        );

    Any value from 0 to 1 is a legal ratio.  An ARC is a stretch of the run at
    one ratio with no transfer: it begins at the start, at a change of ratio
    and at a recipe transfer.  A run of more than one arc publishes each arc's
    own numbers (`arc<k>_...`).

    `constantVolume` means EQUAL VOLUMES in and out, each liquid at its own
    density.  The level is then constant when the liquids mix with additive
    volumes, and drifts by the volume of mixing otherwise; the run publishes
    that drift as `V_drift_rel`.

    WHAT IT PUBLISHES, and why THAT.  The classical result a student derives
    by hand for constant-volume diafiltration is the exponential washout

        c/c_0 = exp( -(1 - R) N ),      N = diavolumes = integral Q_d/V dt

    and its derivation assumes the rejection R is a CONSTANT.  It is not.  R
    depends on the wall concentration, which depends on the flux, which
    depends on the osmotic pressure, which depends on the composition that is
    changing -- and with DSPM-DE it depends on the ion mixture as well.  So
    this unit publishes the OBSERVED rejection at every instant
    (`R_obs_<solute>`), the diavolumes, and -- in constant-volume mode -- both
    `washoutActual_<solute>` and `washoutIdeal_<solute>`, the latter evaluated
    from THIS RUN's own initial R and its own total diavolumes.

    When the volume moves as well, the law for the AMOUNT kept is

        n/n_0 = exp( -(1 - R) (N + ln(V_0/V)) )

    because d ln n = -(1 - R) Q_p dt/V and Q_p = Q_d - dV/dt.  It is the law
    above when V stands still.  (The concentration ratio is this times V_0/V;
    `washoutActual_` is an amount ratio, so its ideal is one too.)

    A RECIPE TRANSFER, in or out, moves the inventory without crossing the
    membrane.  The unit reads it between `notifyStateWillChange` and
    `notifyStateChanged`, so what a transfer brings is never negative permeate
    and what it takes is never permeate.  A solute's `recovery_` is what did not
    cross the membrane -- in the vessel or drawn from it -- over what was
    charged.  A continuous feed (another vessel's `dischargeTo`) is refused: it
    is a term this balance does not have.

    That pair is the whole pedagogical point, and it is deliberately not a
    number the case declares: the idealisation is computed from the run, so a
    student cannot be shown a gap that was arranged.  Where the two agree, the
    hand derivation was safe; where they part, the assumption that failed is
    named and visible in the R trajectory beside them.

    ENERGY.  The vessel's enthalpy is priced honestly on the liquid leg, but
    the PUMP WORK that drives the filtration is NOT ledgered -- it is shaft
    work on a recirculation loop this unit does not model, and the batch
    ledger's `shaftWork` kind is reserved and unimplemented.  So
    `energyLedgerGap()` names it rather than letting a campaign claim a first
    law it has not closed.  An unpriced term declared aloud is a gap; the same
    term omitted silently is a wrong answer.

    FOULING, and why it lives HERE and not in a transport law.  Both transport
    models read `ctx.A_w`, so a fouling resistance applied where the CONTEXT is
    assembled serves solution-diffusion and DSPM-DE alike and changes neither.
    Fouling is a property of what the membrane has been ASKED TO DO over time,
    not of the local flux law, and a steady module has no time in which to
    accumulate one -- which is why this is the only unit in the tree that
    carries it.

    The form is resistance in series, on the permeance the unit hands the law:

        1 / A_eff  =  1 / A_w  +  r_f(v),        v = V_permeated / A

    with `r_f` growing by one of HERMIA'S BLOCKING LAWS (Hermia, Trans. IChemE
    60:183-187, 1982), which is how flux decline is classified from data:

        law `cake`          r_f = k v            (a deposited layer)
        law `intermediate`  1/A_eff = e^{k v}/A_w  (progressive pore blocking)

    Two, not four.  `standard` (pore walls narrowing inside the membrane) and
    `complete` (pores sealed at their entrances) are not implemented, and
    they refuse by name rather than being approximated by a neighbour.

    **A BLOCKING LAW IS A CLAIM ABOUT A MECHANISM**, not a fitting exponent:
    `cake` asserts a deposited layer, `intermediate` asserts pores being
    covered.  A case cannot know which applies to its feed from the engine, so
    the block REQUIRES a `reason` -- the author states in writing why this law
    fits this material.  Absent the whole `fouling {}` block there is no
    fouling and the run is byte-identical to one built before this existed: an
    absence goes on meaning what it meant.

    NOT MODELLED, said here so the green run cannot imply it: the
    concentration-polarisation coefficient as a function of stirring (the case
    DECLARES k_film and the unit refuses without it rather than inventing a
    correlation for a geometry it was not told), any temperature transient,
    critical-flux behaviour, cleaning or backwash cycles, and any prediction of
    `k` itself -- the fouling constant is EQUIPMENT-AND-FEED data that belongs
    to a rig and a material, so the case declares it and no catalogue record is
    touched.
\*---------------------------------------------------------------------------*/

#pragma once

#include "BatchUnitOperation.H"
#include "core/Dictionary.H"
#include "core/Types.H"

#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo {

class Membrane;
class OsmoticModel;
namespace membrane { class TransportModel; class Polarisation; }

class BatchDiafilter : public BatchUnitOperation
{
public:
    BatchDiafilter();
    ~BatchDiafilter() override;   // out of line: the model unique_ptrs hold
                                  // incomplete types in this header

    const std::string& type() const override;
    UnitAcceptance     acceptance() const override;   // C188: an aqueous holdup
    void initialise(const DictPtr&       unitDict,
                    const ThermoPackage& thermo,
                    const DictPtr&       reactionsDict) override;

    void step(scalar t, scalar dt) override;      // classical RK4
    //  The last accepted instant, for a refusal that must say when.
    void noteTimeAdvanced(scalar t) override
    { tAccepted_ = t; midStep_ = false; watchGel(); }
    void setRunWindow(scalar t0, scalar t1) override;

    //  The recipe: `setParameter` of `diafiltrateRatio`, and a transfer in or
    //  out of the vessel (the two notices surround the move).
    void setOperationParameter(const std::string& key, scalar value) override;
    void notifyStateWillChange() override;
    void notifyStateChanged() override;

    //  A clean autonomous ODE on [n..., Vpermeated, S_solute..., D]: the
    //  adaptive driver owns the integration, as it does for the batch
    //  reactor.
    bool        hasOdeForm()   const override { return true; }
    sVector     odeState()     const override;
    void        setOdeState(const sVector& y) override;
    sVector     odeDerivative(const sVector& y) const override;
    std::size_t odeNPositive() const override;

    const BatchState& state() const override { return state_; }
    std::string holdupNotRestored() const override
    { return "the permeated volume V_perm (it sets the fouling resistance),"
             " the diavolume count, the diafiltrateRatio a recipe set, the arcs"
             " of the run so far, the largest c J of a gel-forming solute and the"
             " campaign's permeate-weighted"
             " integrals of the bulk concentration (the time-averaged"
             " rejection R_avg_<solute> restarts from the restart instant)"; }

protected:
    BatchState& mutableState() override { return state_; }

public:

    std::vector<std::pair<std::string, scalar>> trajectoryExtras() const override;
    std::map<std::string, scalar> kpis() const override;

    //  The permeate is a real external outlet and leaves continuously;
    //  the make-up solvent is a real external inlet and arrives the
    //  same way.  BOTH are declared -- a vessel that drank without
    //  saying so reads to the campaign balance as one fabricating mass.
    BatchState takeContinuousDischarge(scalar tNow) override;
    std::vector<DatumAmendment> takeDatumAmendments() override;

    //  vesselEnthalpy is NOT overridden.  A retentate is a plain liquid
    //  inventory and the base already prices exactly that through
    //  `packageEnthalpy_`; an override here would be a second copy of the
    //  base's own arithmetic, which is the defect, not the diligence.
    std::string energyLedgerGap() const override;

private:
    struct Fluxes
    {
        scalar              J_w   = 0.0;   // m/s
        scalar              Q_p   = 0.0;   // m^3/s
        scalar              Q_d   = 0.0;   // m^3/s
        scalar              V     = 0.0;   // m^3
        scalar              rho_r = 0.0;   // kg/m^3, the retentate
        scalar              rho_p = 0.0;   // kg/m^3, the permeate
        int                 rhoPasses = 0; // passes that filled 1 m^3 of it
        std::vector<scalar> c_b;           // kmol/m^3, per SOLUTE
        std::vector<scalar> c_p;           // kmol/m^3, per SOLUTE
        std::vector<scalar> J_s;           // kmol/(m^2.s), per SOLUTE
    };

    //  `accepted`: a state of the run, not a trial stage of the integrator.
    //  The densities are then always the package's own, and their use is
    //  written to the run's source table.
    Fluxes evaluate(const sVector& n, scalar Vperm, bool accepted) const;
    const Fluxes& acceptedFluxes() const;         // of state_, kept while it stands
    mutable Fluxes  evaluated_;
    mutable sVector nEvaluated_;
    mutable scalar  VpermEvaluated_ = 0.0;

    //  THE ONE PLACE this unit asks the package for a density: the liquid of
    //  composition `n` (any amounts) at the holdup's T and at P_feed.
    scalar densityOf(const sVector& n, const std::string& liquid, bool record) const;
    //  kmol of solvent in one m3 of permeate, at the permeate's own density.
    scalar permeateSolvent(const std::vector<scalar>& c_p, bool record, int& passes) const;

    //  v_i, m3/kmol, and whether V = sum n_i v_i is the package's answer,
    //  measured on the liquid now in the vessel.
    void   measurePartialVolumes();
    bool   volumesAdd(const sVector& n, scalar V) const;
    scalar additiveVolume(const sVector& n) const;
    sVector v_;
    bool    additive_ = false;

    scalar massOf(const sVector& n) const;        // kg
    scalar volumeOf(const sVector& n) const;      // m^3, at rho_r(n)

    //  THE MAKE-UP SINCE t = 0 [m3], one home for its total: each stretch of
    //  permeate at the ratio that held while it passed.  A change of ratio
    //  banks the stretch it ends.  The ledger's records are differences of this
    //  total, so none of them can be priced at a later ratio.
    scalar makeUpVolume() const { return makeUpBanked_ + ratio_ * (Vperm_ - VpermBanked_); }
    scalar makeUpMoles()  const { return makeUpVolume() * rhoDia_ / MW_[iWater_]; }  // kmol
    //  The permeate collected since t = 0 [kg]:  what was charged, and made
    //  up, less what a recipe drew and what the vessel holds.
    scalar massPermeated() const
    { return massOf(n0_) + massOf(nMoved_) + makeUpMoles() * MW_[iWater_] - massOf(state_.n); }
    //  An amount that left between two collections: refused by name when it
    //  is negative by more than round-off.
    scalar amountOut(std::size_t i, scalar out) const;

    //  THE ARCS.  An instant is what the unit's own states say at a switch; an
    //  arc is two of them and the ratio between.
    struct Instant
    {
        scalar t = 0.0, V = 0.0, Vperm = 0.0, D = 0.0, makeUp = 0.0;  // s, m3, m3, -, m3
        sVector n, S;
        std::vector<scalar> R;             // observed rejection, per solute
    };
    struct Arc { scalar ratio = 0.0; Instant start, end; };
    std::vector<Arc> arcs_;
    Instant instantNow() const;
    //  The run (or the arc about to begin) starts from what the vessel holds.
    void referTheRunToNow();
    void openArc();                        // the last arc's `end` is already set
    void publishArc(std::size_t k, std::map<std::string, scalar>& out) const;
    scalar idealKept(scalar R, scalar D, scalar Vstart, scalar Vend) const;

    //  THE GEL SOLUTE'S c J (C1009 E5), with a law that has a gel
    //  concentration.  c J is the polymer the film turns back per square meter
    //  and hour; at constant volume a diavolume takes N m/(A c J), so the wash
    //  is shortest where c J is largest.  The run keeps the largest it met and
    //  the instants on either side of it; the maximum between them is found on
    //  the flux law itself.
    struct GelSample
    { bool set = false; scalar cJ = 0.0, c = 0.0, Vperm = 0.0; sVector n; };  // g/(m2 h), kg/m3
    GelSample gelSample(const sVector& n, scalar Vperm, const Fluxes& f) const;
    GelSample gelMaximum() const;
    void      watchGel();
    std::size_t gel_ = npos_;                     // its place in soluteIdx_
    static constexpr std::size_t npos_ = static_cast<std::size_t>(-1);
    GelSample gelLast_, gelBefore_, gelBest_, gelAfter_;
    //  Lower before the best on its own path, and lower after; a transfer cuts
    //  the path.
    bool      gelRose_ = false, gelFell_ = false, gelJoined_ = false;

    const ThermoPackage* thermo_ = nullptr;
    BatchState           state_;
    std::vector<std::string> compNames_;
    sVector              MW_;

    std::unique_ptr<membrane::TransportModel> transport_;
    std::unique_ptr<OsmoticModel>             osmotic_;
    //  The wall, ONE home (unitOperations/membrane/massTransfer/
    //  Polarisation.H): the declared `polarisation {}` policy over the
    //  constant k_film this unit requires.  Built in initialise once the
    //  solute set is known; the transport law asks it for c_m.
    std::unique_ptr<membrane::Polarisation>   polarisation_;
    const Membrane*      membrane_ = nullptr;
    std::string          membraneName_;

    std::vector<std::size_t> soluteIdx_;
    std::vector<scalar>      B_s_;
    std::size_t              iWater_ = 0;

    scalar area_      = 0.0;   // m^2
    scalar P_feed_    = 0.0;   // Pa
    scalar P_perm_    = 0.0;   // Pa
    scalar kFilm_     = 0.0;   // m/s

    //  Fouling: absent by default, so a case that declares nothing runs
    //  exactly as it did before this existed.
    enum class FoulingLaw { None, Cake, Intermediate };
    FoulingLaw foulingLaw_ = FoulingLaw::None;
    scalar     foulingK_   = 0.0;
    std::string foulingReason_;
    scalar     effectivePermeance(scalar Vperm) const;
    scalar rhoDia_    = 0.0;   // kg/m^3, rho_d: the pure solvent at T, P_feed
    scalar ratio_     = 0.0;   // alpha = Q_d/Q_p, `mode` at the start, then the recipe

    scalar V0_        = 0.0;   // m^3, the volume of the charge
    scalar rho0_      = 0.0;   // kg/m^3, the retentate at the charge
    scalar tAccepted_ = 0.0;   // s, the last accepted instant
    sVector n0_;               // the initial charge, for the washout KPIs
    std::vector<scalar> R0_s_; // initial observed rejection per solute
    //  THE PERMEATED VOLUME IS A STATE: reading the permeate off an
    //  INTEGRATED volume makes the material records exact against the state
    //  the integrator accepted, instead of a first-order re-quadrature of the
    //  flux that disagrees with it at O(dt) -- which is what the first version
    //  did, while its own comment claimed otherwise.
    scalar Vperm_      = 0.0;   // m^3 permeated since t = 0
    //  THE DIAVOLUMES, D = INTEGRAL Q_d/V dt, a state too since C709: with the
    //  volume moving it is no longer the make-up over the charge's volume.
    //  While the volume stands still it is, and nothing reads it back.
    scalar D_          = 0.0;

    //  THE CAMPAIGN'S TIME AVERAGE, per solute: S_s = INTEGRAL c_b,s dV_perm
    //  = INTEGRAL c_b,s(t) Q_p(t) dt [kmol] -- the bulk concentration the
    //  membrane saw, weighted by what it let through at that instant.
    //  Integrated by the SAME integrator on the SAME accepted steps as the
    //  inventory and V_perm (rows N+1.. of the ODE state), so the average
    //  rejection R_avg = 1 - (n0 - n)/S is built from three integrated
    //  states and no quadrature of its own.  The permeated solute (n0 - n)
    //  is the inventory difference, the same difference the permeate
    //  ledger records.  See kpis() for the published definitions.
    sVector Sperm_;

    scalar  makeUpBanked_ = 0.0;    // m^3 of make-up of the ratios already left
    scalar  VpermBanked_  = 0.0;    // m^3, V_perm when the present ratio began

    //  The totals at the last boundary collection: every ledger record below
    //  is a DIFFERENCE against these, never a re-integration.
    sVector nLastDischarge_;
    scalar  VpermLastOut_  = 0.0;   // m^3
    scalar  makeUpLastOut_ = 0.0;   // m^3, what the permeate's record has used
    scalar  makeUpLastIn_  = 0.0;   // m^3, what the intake's record has booked

    //  Recipe transfers, kmol: net into the vessel, and what was drawn from it.
    sVector nMoved_, nDrawn_;
    bool    moved_   = false;
    sVector nBefore_;               // the inventory a transfer is about to change
    scalar  TBefore_ = 0.0;
    bool    midStep_ = false;       // a state accepted, its flows not yet routed

    int verbosity_ = 3;
};

} // namespace Choupo
