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
    Choupo::BatchReactor

Description
    Batch reactor with one or more Arrhenius-type reactions.  State:
    mole numbers n_i and (in adiabatic mode) temperature T.  Volume V
    is held constant (constant-density liquid assumption).

    Governing equations:

        dn_i/dt  =  Σ_r  ν_{i,r}  ·  r_r(T, n)  ·  V

    Mode `isothermal`  → T held at T_setpoint, no energy balance.
                         A recipe `setParameter <unit> adiabatic 1` takes
                         the cooling away mid-batch: from that instant the
                         reactor is adiabatic, starting at the T it was held
                         at (the thermal-safety cooling-failure scenario;
                         `adiabatic 0` keeps the jacket working).
    Mode `adiabatic`   → energy balance added:

        dT/dt  =  −  Σ_r  r_r(T, n) · V · ΔH_r   /   ( Σ_i n_i · Cp_liq_i(T) )

    The numerator and denominator share a factor of 1000 (mol/kmol)
    that cancels when n is in kmol and Cp in J/(mol·K), so dT/dt is
    in K/s as expected.

    Each reaction supplies its own kinetic parameters (A, Ea) and an
    optional `dH_rxn` (heat of reaction at the operating temperature,
    in J per mole of limiting reactant consumed; negative ⇒ exothermic).
    A heat resolved from the formation datum is re-read at the current T
    of every evaluation (liquidHeatAt_, C521), so the adiabatic liquid
    vessel integrates H = const; a declared override stays constant.

    Integration: classical RK4 on the packed state vector
    (n_0,..., n_{N-1}, T), with the time step set by `controlDict.deltaT`.
\*---------------------------------------------------------------------------*/

#pragma once

#include <map>
#include "thermo/reaction/ReactionRate.H"
#include "solver/ODE/ODEIntegrator.H"

#include <memory>
#include <vector>
#include <atomic>
#include <cstdint>

#include "BatchUnitOperation.H"

namespace Choupo {

class BatchReactor : public BatchUnitOperation
{
public:
    BatchReactor() = default;

    const std::string& type() const override { return type_; }

    void initialise(const DictPtr&        unitDict,
                    const ThermoPackage&  thermo,
                    const DictPtr&        reactionsDict) override;

    void step(scalar t, scalar dt) override;

    // ---- Packed-ODE form (the adaptive driver) ----------------------
    //   The reactor IS a clean autonomous ODE on (n_0..n_{N-1}, T), so it
    //   exposes the same packed state/derivatives the stiff step() path uses.
    bool    hasOdeForm() const override { return true; }
    sVector odeState()   const override;
    void    setOdeState(const sVector& y) override;
    sVector odeDerivative(const sVector& y) const override { return derivatives_(y); }
    std::size_t odeNPositive() const override { return state_.n.size(); }
    std::string odeRowLabel(std::size_t i) const override;
    //  The ANALYTIC Jacobian: the species columns from the rate laws' own
    //  derivatives, the energy row by the chain rule, the T column in closed
    //  form (dk/dT, d ln Kc/dT, the heat capacities' slope).  The DEFAULT for
    //  a vessel whose every reaction has an analytic derivative; `solver {
    //  jacobian finiteDifference; }` selects the integrator's dense
    //  difference; `jacobian analytic;` forces it, differencing reaction by
    //  reaction a law that has none.  See odeJacobian in BatchReactor.cpp and
    //  the Theory Guide section sec:batch-analytic-jacobian.
    bool hasOdeJacobian() const override { return jacobianAnalytic_; }
    bool odeJacobianDeclared() const override { return jacobianDeclared_; }
    std::vector<sVector> odeJacobian(const sVector& y, const sVector& f0,
                                     const sVector& typ) const override;
    //  The same Jacobian on its sparse pattern (J = S + u v^T), built from the
    //  reaction network once (buildJacobianStructure_).
    std::shared_ptr<const solver::SparsePattern> odeSparsePattern() const override
    { return jacPattern_; }
    bool odeSparseLinear() const override { return sparseLinear_; }
    std::size_t odeThreadsDeclared() const override { return sensThreads_; }
    bool odeVesselsCoupledDeclared() const override { return vesselsCoupled_; }
    bool odeDenseHermiteDeclared() const override { return denseHermite_; }
    bool odeVesselsKeyDeclared() const override { return vesselsDeclared_; }
    int  odeLinearSolverKey() const override
    { return linearSolverKey_ == LinearSolver::Dense ? 0 : linearSolverKey_ == LinearSolver::Sparse ? 1 : 2; }
    std::string odeStiffIntegratorDeclared() const override
    { return (integratorDeclared_ && solver::ODEIntegrator::readsAnalyticJacobian(integrator_))
             ? integrator_ : std::string(); }
    void odeJacobianSparse(const sVector& y, const sVector& f0, const sVector& typ,
                           solver::SparseJacobian& J) const override;
    //  The audit of the analytic Jacobian in the ADAPTIVE sweep is kept by
    //  the stepper; this one serves the fixed-deltaT stiff path (step()).
    const solver::ODEAnalyticJacobian& jacobianAudit() const { return jacAudit_; }
    sVector odeJacobianScale(const sVector& y) const override;
    std::vector<solver::ODEAnalyticJacobian::Exclusion>
        odeAuditExclusions(const sVector& y, const sVector& sc) const override;

    const BatchState& state() const override { return state_; }
    //- The reactor's whole integrated state IS its holdup (the inventory
    //  and T at its V and P): a time directory restarts it exactly.
    std::string holdupNotRestored() const override { return {}; }

    void setOperationParameter(const std::string& key, scalar value) override;

    // ---- Energy ledger (phase (a), forum #98.3/#99/#101) -----------------
    //   The isothermal jacket duty per SEGMENT of constant physics.  E is an
    //   EXACT state difference, never a quadrature: on the elements datum
    //   Sum_j dH_j*dXi_j == Sum_i dn_i*h_i(T), so a closed constant-P
    //   isothermal segment has Q = dH computed from the committed mole
    //   numbers alone -- the integrator is untouched and every existing
    //   trajectory stays byte-identical.  Segments close on setParameter
    //   (T change) and on any recipe material charge/discharge -- the
    //   close fires PRE-mutation (notifyStateWillChange) so the state
    //   difference is always PURELY reactive; notifyStateChanged then
    //   re-bases on the post-transfer state.  Adiabatic mode exchanges
    //   nothing (records none).
    void noteTimeAdvanced(scalar t) override;
    void setRunWindow(scalar t0, scalar t1) override;
    std::map<std::string, scalar> kpis() const override;

    //  Route integrals (see BatchUnitOperation.H).
    bool hasRouteIntegral() const override { return !routeNames_.empty(); }
    int  routeSpecies() const override { return routeSpecies_; }
    std::vector<scalar> routeRates(const sVector& packed) const override;
    void setRouteCumulative(const std::vector<scalar>& cum) override { routeCum_ = cum; }
    std::vector<std::pair<std::string, scalar>> trajectoryExtras() const override;
    void notifyStateWillChange() override;
    void notifyStateChanged() override;
    std::vector<SimulationResult::EnergyRecord>
         energyRecords(scalar tEnd) override;
    std::string energyLedgerGap() const override;
    scalar pricingVapourFraction_() const override
    { return isGas_() ? 1.0 : 0.0; }

protected:
    BatchState& mutableState() override { return state_; }

private:
    inline static const std::string type_ = "batchReactor";

    // The rate-constant form a reaction declares (CHEMKIN gas-phase set).
    //   Arrhenius     k = A·exp(−Ea/RT)                  (legacy, bit-identical)
    //   ModArrhenius  k = A·T^b·exp(−Ea/RT)              (the 3-parameter form)
    //   ThirdBody     k·[M], [M] = Σ eff_j·c_j           (explicit +M reactant)
    //   Falloff       Lindemann/Troe blend of kLow,kInf  (pressure dependence)
    // Every OTHER word -- LHHW, `type expression`, a law a case's code/
    // registered -- is a `Factory` law: built by the shared ReactionRate
    // factory (thermo/reaction/ReactionRate.H), so a batch reactor and a
    // steady CSTR cannot disagree about what an adsorption denominator, or a
    // formula written in the case, means.  The four CHEMKIN forms stay this
    // vessel's own: they carry the cm-mol-s unit conversion and the pressure
    // fall-off no factory law has.
    enum class RateForm { Arrhenius, ModArrhenius, ThirdBody, Falloff, Factory };

    // Per-reaction kinetic + thermo data
    struct ReactionSpec
    {
        std::string              name;
        std::vector<std::size_t> comps;   // component indices listed in stoichiometry
        std::vector<scalar>      nu;      // signed stoichiometric coefficients
        std::vector<scalar>      order;   // power-law orders (positive = reactant)
        // Reverse-leg orders (detailed balance): max(nu, 0) by default; a
        // species on BOTH sides declares `orderRev` = its product count
        // (Reaction::refuseNonMassActionDetailedBalance holds the pair).
        std::vector<scalar>      orderRev;
        RateForm                 form  = RateForm::Arrhenius;
        scalar                   A_pre = 0;     // pre-exponential (SI, kmol-m³-s)
        scalar                   b     = 0;     // temperature exponent (ModArrhenius)
        scalar                   Ea    = 0;     // activation energy [J/mol]
        scalar                   dH    = 0;     // heat of reaction at the CHARGE T [J/mol of limiting reactant]
        bool                     dHFormation = false; // dH came from the formation datum: re-resolved at the vessel's T (liquidDH adiabatic)
        bool                     reversible = false;  // k_rev = k_fwd / Kc (detailed balance)
        // Third-body / fall-off support:
        sVector                  tbEff;          // full-length efficiency vector (empty => all 1)
        scalar                   A_low = 0;      // low-pressure-limit Arrhenius (Falloff)
        scalar                   b_low = 0;
        scalar                   Ea_low = 0;
        sVector                  troe;           // (a T*** T* [T**]); empty => Lindemann
        sVector                  sri;            // (a b c [d e]); empty => not SRI
        int                      tbClass = -1;   // index into tbClasses_ (third-body / fall-off), else -1
        //  Indices into the distinct tables of one evaluation (buildTbClasses_): exp(-Ea/RT) per
        //  distinct Ea, T^b per distinct b != 0, c_std^sumNu per distinct sum(nu); -1: not used.
        int                      eaIdx = -1, bIdx = -1, eaLowIdx = -1, bLowIdx = -1, cfIdx = -1;
        // A Factory law (LHHW, expression, a user law), parsed once.
        std::shared_ptr<const ReactionRate> law;
    };

    enum class Mode { Isothermal, Adiabatic };

    //- The data the adiabatic energy balance reads; refuses by name.  Called
    //  at initialise (declared adiabatic) and at a recipe cooling failure.
    void requireAdiabaticData_() const;

    //- C458: the reaction library's two prints (K_c of a set's thermo against
    //  the run's; k_f/k_r of an explicit reverse against K_c).  Output only.
    void announceLibraryChecks_(const DictPtr& rxnLib) const;

    // Adiabatic energy basis:
    //   LiquidDH      Σ r·V·ΔH_rxn over liquid Cp (the legacy, default path).
    //   GasConstantV  closed fixed-volume gas: dT/dt from species internal
    //                 energy u_i = h_pure_ig − R_uT over gas Cv = Cp − R.  The
    //                 heat release comes from the species' FORMATION enthalpies
    //                 (curated thermo), not a per-reaction ΔH.  For combustion.
    //   GasConstantP  closed adiabatic gas at FIXED pressure (OpenFOAM's chemistry
    //                 cell): V = n R T / P at every state, dT/dt = -sum h_i
    //                 ndot_i / sum n_i Cp_i with h_i = h_pure_ig (the datum
    //                 gasConstantV reads u_i from).  Theory Guide,
    //                 sec:batch-gas-constp.
    enum class Energy { LiquidDH, GasConstantV, GasConstantP };

    //- Either gas basis: priced on the gas leg of the canonical surface.
    bool isGas_() const { return energy_ != Energy::LiquidDH; }
    //- gasConstantP: the volume is a CONSEQUENCE of (n, T, P), never an input.
    scalar constPVolume_(scalar nTotKmol, scalar T) const
    { return nTotKmol * 1000.0 * constant::R * T / state_.P; }
    void syncConstPVolume_();

    BatchState                  state_;
    const ThermoPackage*        thermo_ = nullptr;
    // kg of dry catalyst per m^3 of reactor.  Absent (0) => the LHHW rate constants
    // are already volumetric.  Declared, printed, never assumed.
    scalar                      catalystLoading_ = 0.0;
    std::vector<ReactionSpec>   reactions_;
    //  `routeIntegral { species NO; routes { thermal ( A232 ... ); ... } }`
    int                      routeSpecies_ = -1;
    std::vector<std::string> routeNames_;          // the declared routes, then "other"
    std::vector<std::size_t> routeOf_;             // per reaction: its route (routeNames_.size()-1 = other)
    std::vector<scalar>      routeCum_;            // running totals [kmol], set by the driver
    Mode                        mode_       = Mode::Isothermal;
    Energy                      energy_     = Energy::LiquidDH;
    scalar                      T_setpoint_ = 0;

    // Time integrator: RK4 (default, the classic explicit step) or a stiff
    // method (EulerSI / Rosenbrock23) selected via `solver { integrator … }`.
    // Default RK4 keeps every existing batch tutorial byte-identical.
    std::string                 integrator_ = "RK4";
    bool                        integratorDeclared_ = false;
    // Set in initialise() from the run's controlDict verbosity (via
    // thermoAnnounceLevel()); `solver { verbosity … }` overrides per unit.
    int                         verbosity_  = 1;

    // Rate r [kmol/(m³·s)] of a single reaction at (T, n, V).
    //  `g`, when non-null, is g_i(T) from gibbsAt_(T) for the SAME T: the
    //  detailed-balance Kc reads it instead of rebuilding each g (bit-identical).
    //  `ctx`, when non-null, carries what every reaction of ONE right-hand-side evaluation
    //  shares (c = n/V, [M] once per distinct efficiency list, the factory laws' clamped c
    //  and x): the same numbers the reaction would compute, computed once, not 235 times.
    struct KinCtx;
    //  T^b-and-exp tables: A T^b exp(-Ea/RT) as Reaction::modifiedArrheniusRate writes it (b == 0:
    //  no pow), read from the evaluation's tables.  The ONE home, for the rate and its gradient.
    static scalar kModArr_(const KinCtx& ctx, scalar A, int bIdx, int eaIdx);
    //  c = max(n,0)/V, the mole fractions, n_tot and P = n R T / V that a factory law's RateState
    //  carries: the ONE home (the evaluation's context, the context-less fallback and the gradient).
    static void factoryState_(const sVector& n, scalar V, scalar T, sVector& conc, sVector& x,
                              scalar& ntot, scalar& P);
    //  The sensitivity multiplier of one reaction; `ctx` (non-null) carries this thread's and is
    //  checked to be the context of THIS vessel.
    scalar multOf_(const ReactionSpec& rxn, const KinCtx* ctx) const;
    scalar rateOfReaction_(const ReactionSpec& rxn,
                           scalar T,
                           const sVector& n,
                           scalar V,
                           const sVector* g = nullptr,
                           const KinCtx* ctx = nullptr) const;
    //  Fills the evaluation's shared quantities into thread-local scratch (no allocation
    //  after the first call on a thread).
    const KinCtx& kinCtx_(scalar T, const sVector& n, scalar V) const;
    //  The distinct efficiency lists of the third-body / fall-off reactions (class 0: all
    //  ones), built once; each such reaction carries its class in `tbClass`.
    std::vector<sVector> tbClasses_;
    sVector arrEa_, arrB_, cfSumNu_;    // the distinct Ea [J/mol], b != 0 and sum(nu) over the reactions
    bool anyFactory_ = false;           // some reaction is a factory law (needs the clamped c and x)
    void buildTbClasses_();

    //  g_i(T) = comp(i).g_pure_ig(T) for the species of every reversible
    //  reaction, evaluated ONCE for one right-hand-side evaluation and passed
    //  down by the caller; empty when nothing is reversible.  The last (vessel, T)
    //  a thread asked for is kept (gibbsAt_ in the .cpp).
    //  INVARIANT (gibbsAt_, enthalpyAt_, energiesAt_): the returned reference points into the
    //  calling thread's memo and is valid only until the next call, on that thread, at another
    //  (vessel, T) -- a caller that needs the values across such a call copies them.
    const sVector& gibbsAt_(scalar T) const;
    //  h_i(T) and Cp_i(T) of EVERY species at T (the energy equation's u_i and Cv_i), memoised
    //  beside g_i: the same function values, read once per T instead of once per call site.
    void energiesAt_(scalar T, const sVector*& h, const sVector*& cp) const;
    //  The species whose g_i(T) / h_i(T) the reactions read (the union of the
    //  reversible reactions' and the laws' Gibbs stoichiometries), decided
    //  once when the reactions are read -- it was rebuilt, reaction by
    //  reaction, on every right-hand side.  Empty: no reaction reads one.
    std::vector<char> wantG_;
    void buildWantG_();
    //  A vessel's identity for the per-thread memo of gibbsAt_ below: a copy
    //  is a different vessel (its reactions may differ), so a copy draws a
    //  fresh number and the memo of the original is never read for it.
    struct MemoId
    {
        std::uint64_t v;
        MemoId() : v(next()) {}
        MemoId(const MemoId&) : v(next()) {}
        MemoId& operator=(const MemoId&) { v = next(); return *this; }
        static std::uint64_t next();
    };
    MemoId memoId_;

    // CHEMKIN unit helpers: convert a declared `units { A "cm3/mol/s"; Ea
    // "cal/mol"; }` to SI (kmol-m³-s, J/mol) on load, announcing the factor at
    // verbosity>=2.  No `units` block => value already SI (returned unchanged).
    scalar ckA_ (const DictPtr& kin, scalar A,  int molecularity) const;
    scalar ckEa_(const DictPtr& kin, scalar Ea) const;
    // Full-length third-body efficiency vector from a `thirdBody { sp eff; }`
    // sub-dict; an unlisted species takes `defaultEfficiency` (1.0 when the
    // key is absent; 0 with one species listed = a single collider, CHEMKIN's
    // `(+AR)`, Cantera's `default-efficiency: 0`).
    sVector thirdBodyEfficiencies_(const DictPtr& kin,
                                   const ThermoPackage& thermo) const;

    // ---- The analytic Jacobian (the default where every law has one) ----
    bool jacobianAnalytic_ = false;         // in effect (default or declared)
    bool jacobianDeclared_ = false;         // `solver { jacobian analytic; }`
    std::vector<char> fdLaw_;               // per reaction: no analytic derivative
    mutable long skipRxn_ = -1;             // the audit's exclusion: the reaction left out of f and J
    solver::ODEAnalyticJacobian jacAudit_;  // the step() path's audit record
    std::size_t jacAnnounced_ = 0;          // audits already printed
    mutable std::atomic<long> rhsEvals_{0};  // derivatives_ calls (a count only; atomic: the sensitivity threads)
    //  Where the time goes, for the glass box (verbosity >= 4): wall
    //  nanoseconds in the right-hand side, in the Jacobian and in the whole
    //  stiff integration of step(); the rest is the linear algebra.
    mutable std::atomic<long long> nsRhs_{0}, nsJac_{0};
    long long nsIntegrate_ = 0;
    //  The pattern of J on the packed state (n_0..n_{N-1}, T) and, per
    //  reaction, the species its rate reads (deps) and the position in the
    //  pattern of each (changed species, read species) pair -- built ONCE.
    std::shared_ptr<const solver::SparsePattern> jacPattern_;
    std::vector<std::vector<std::size_t>> jacDeps_;
    std::vector<std::vector<std::size_t>> jacPos_;   // [s * |deps| + d]
    std::vector<std::size_t> jacPosTrow_;            // (T, k), k = 0..N
    std::vector<std::size_t> jacPosTcol_;            // (i, T), i < N (or SIZE_MAX)
    bool jacRankOne_ = false;                        // J = S + u v^T needed
    //  The linear solver of W = I - h d J (`solver { linearSolver dense |
    //  sparse | auto; }`, Theory Guide sec:sparse-lu): sparse needs the
    //  analytic Jacobian (its pattern); auto = sparse from kSparseAutoRows rows.
    enum class LinearSolver { Dense, Sparse, Auto };
    LinearSolver linearSolverKey_ = LinearSolver::Auto;
    bool sparseLinear_ = false;                      // resolved
    static constexpr std::size_t kSparseAutoRows = 100;  // measured: docs/reviews/2026-11-21-large-mechanism
    void wireAnalytic_(solver::ODEAnalyticJacobian& A, const std::string& owner) const;
    //  The standalone timing program test/rhs_bench.cpp reads the right-hand side and the Jacobian
    //  through this declared access; nothing in the engine calls it.
    friend struct BatchReactorBenchAccess;
    void buildJacobianStructure_();
    //  h_i(T) for the same species as gibbsAt_ (d ln Kc / dT).
    const sVector& enthalpyAt_(scalar T) const;
    //  dH_j(T) and d dH_j / dT of every reaction on the canonical liquid enthalpy surface
    //  (adiabatic liquidDH: the energy equation integrates H = const, not a frozen dH).  A reaction
    //  whose heat is a declared override keeps it (constant) and has zero slope.  Thread-local memo.
    void liquidHeatAt_(scalar T, const sVector*& dH, const sVector*& dCp) const;
    //  d r / d c_k [kmol/(m3 s) per kmol/m3] of one reaction of the vessel's
    //  own forms, accumulated into `grad` (full length; only the reaction's
    //  dependencies are touched), and d r / d T at fixed c into dT, mirroring
    //  rateOfReaction_ term by term.  false (nothing touched): a power below
    //  one at zero concentration -- the caller differences that reaction.
    //  `ctx` (non-null from the Jacobian) carries the evaluation's shared c = n/V, [M] and
    //  rate-constant tables, as for rateOfReaction_.
    bool rateGradient_(const ReactionSpec& rxn, scalar T, const sVector& n,
                       scalar V, sVector& grad, scalar& dT,
                       const sVector* g, const sVector* h,
                       const KinCtx* ctx = nullptr,
                       const sVector* cFloor = nullptr) const;
    //  C468: with `cFloor` (per species, the concentration step the Jacobian
    //  resolves), a power below one is evaluated for c < cFloor_k at
    //  c = cFloor_k -- a finite slope p cFloor^(p-1) in the Newton matrix --
    //  and never returns false for it; without, false as before.
    //  The same for a factory law that has an analytic derivative
    //  (ElementaryRate: modifiedArrhenius, thirdBody, falloff, plog); dP is
    //  d r / d P (the PLOG table), false where the law declines.
    bool rateGradientLaw_(const ReactionSpec& rxn, scalar T, const sVector& n,
                          scalar V, sVector& grad, scalar& dT, scalar& dP,
                          const sVector* g, const sVector* h,
                          const KinCtx* ctx = nullptr,
                          const sVector* cFloor = nullptr) const;
    //  The per-reaction difference of the TOTAL derivative of r V (V moving
    //  with n and T at fixed P): every species column, and dT.
    void rateGradientFD_(const ReactionSpec& rxn, scalar T, const sVector& n,
                         const sVector& sc, scalar epsT, sVector& D, scalar& E) const;
    scalar volumeAt_(const sVector& n, scalar T) const;
    void announceJacobianAudits_(scalar tRun);

    // Combined derivatives for the packed state.
    //   packed[0..n-1] = mole numbers (kmol)
    //   packed[n]      = temperature (K)
    // Returns derivatives in the same packing.  For isothermal mode
    // the temperature derivative is forced to zero.
    sVector derivatives_(const sVector& packed) const;

    // ---- Energy-ledger segment bookkeeping (phase (a)) --------------------
    //  A segment is a stretch of constant physics: constant T_setpoint and
    //  no external material change.  segN0_ snapshots the mole numbers at
    //  the segment opening; closing prices E from the committed difference.
    scalar  lastTime_  = 0.0;    // latest committed time (noteTimeAdvanced)

    //  A LIQUID VESSEL THAT PASSES ITS BUBBLE POINT SAYS SO (C1067): once per
    //  run, at the first accepted step whose mass would boil at the vessel's
    //  declared P.  The model has no vapour space, so nothing else changes.
    void noteBoiling_(scalar t);
    bool    boilDone_ = false;   // announced, or the bubble pressure is not available
    scalar  boilT_    = 0.0;     // state of the last check
    sVector boilX_;
    bool    timeSeen_  = false;  // false until the driver's first clock call
    scalar  segStart_  = 0.0;
    sVector segN0_;
    scalar  segT_      = 0.0;    // the segment's pinned temperature
    std::vector<SimulationResult::EnergyRecord> energyLog_;

    //  Temporal demand (ratified 2026-08-03): per-step samples of the SAME
    //  exact state-difference pricing the segment record closes over --
    //  Q_iso is linear in dn at fixed T, so the samples telescope to the
    //  record EXACTLY (the driver's reconciliation closes at machine eps).
    std::vector<DemandSample> demandLog_;
    scalar isoMixH_(const sVector& nv) const;   // kJ at (segT_, P, vf)
    //  Sample basis: snapshot at the last accepted DRIVER step (the sampler
    //  lives in noteTimeAdvanced -- step() never fires for hasOdeForm()
    //  units, the stiff sweep advances them via setOdeState).  Reset by
    //  openSegment_ so a charge/impulse never leaks into a reaction sample.
    sVector demandN0_;
    scalar  demandTPrev_ = 0.0;
    bool    demandDead_  = false;  // unpriceable inventory: stop sampling
                                   // (the record goes invalid NAMED anyway)
    // Static duty resolution, decided once at initialise():
    //   dutyMissing_ non-empty  -> every segment is E-invalid, named.
    //   dutyByStateDiff_        -> all reacting species carry formation data:
    //                              E = Sum dn_i*h_i(T)  (Hess built in).
    //   otherwise               -> extent branch: solve N*xi = dn (least
    //                              squares, pivot-checked) and E = Sum
    //                              dH_j*xi_j with the announced overrides.
    std::vector<std::string> dutyMissing_;
    std::map<std::string, scalar> declaredHeatKpis_;   // of `heatOfReaction {}` blocks; empty without one
    bool                     dutyByStateDiff_ = false;

    // ---- Rates of production (the glass box of a mechanism, opt-in) --------
    //  `rateOfProduction { times (...); top N; }` on the unit.  At the first
    //  committed step that reaches each requested time the reactor prints, per
    //  species, which reactions make and destroy it, and appends the whole
    //  matrix c_ij = nu_ij * r_j * V [kmol/s] to rateOfProduction.csv.  Absent
    //  = nothing here runs and every existing case is byte-identical.
    std::vector<scalar> ropTimes_;     // sorted ascending
    std::size_t         ropNext_  = 0;
    std::size_t         ropTop_   = 5;
    bool                ropFileStarted_ = false;
    void reportRatesOfProduction_(scalar tRequested, scalar t);

    // ---- Ignition-delay sensitivity (brute force, opt-in) -----------------
    //  `sensitivity { response tauIgnition; factor 1.1; reactions all; top 10; }`
    //  N+1 integrations of the vessel from its initial state, each with one
    //  reaction's net rate multiplied by `factor`; S_j = d ln tau / d ln k_j.
    //  Absent = nothing here runs and every existing case is byte-identical.
    struct SensResult { std::string name; scalar tau = 0.0; scalar S = 0.0; scalar Tend = 0.0; };
    //  The sensitivity multiplier m_j on the NET rate of ONE reaction
    //  (forward AND reverse together, so the equilibrium is untouched),
    //  applied by multOf_ wherever the rate or its derivative takes k.
    //  THREAD-LOCAL, because runSensitivity_ integrates the perturbed runs on
    //  several threads at once, each with its own (reactor, reaction, factor);
    //  in every other run it is (none, -, 1).
    static constexpr std::size_t kNoSens = static_cast<std::size_t>(-1);
    inline static thread_local const BatchReactor* sensOwner_ = nullptr;
    inline static thread_local std::size_t         sensJ_     = kNoSens;
    inline static thread_local scalar              sensF_     = 1.0;
    scalar multOf_(const ReactionSpec& rxn) const
    {
        return (sensOwner_ == this
                && static_cast<std::size_t>(&rxn - reactions_.data()) == sensJ_)
               ? sensF_ : 1.0;
    }
    bool                     vesselsCoupled_  = false; // `solver { vessels coupled; }`
    bool                     denseHermite_    = false; // `solver { denseOutput hermite; }`
    bool                     vesselsDeclared_ = false; // `solver { vessels ...; }` present
    std::size_t              sensThreads_     = 0;    // `solver { threads N; }`, 0 = default
    std::size_t              sensThreadsUsed_ = 1;
    bool                     sensOn_     = false;
    scalar                   sensFactor_ = 1.1;
    scalar                   sensRise_   = 400.0;     // K above T0 that defines tau
    std::size_t              sensTop_    = 10;
    std::vector<std::string> sensReactions_;          // empty => all
    scalar                   sensTau0_   = 0.0;
    scalar                   sensTend0_  = 0.0;       // T at the run's end, base run
    std::vector<SensResult>  sensResults_;            // sorted by |S| descending
    //  tau [s] of one integration from `y0` over [0, tMax]; `why` says why not.
    bool sensitivityTau_(const sVector& y0, scalar tMax, scalar& tau, scalar& Tend,
                         std::string& why);
    void runSensitivity_(scalar tMax);

    //  Phase 2: `pathFlux ( H O );` in the same block -- the flux of an
    //  element's atoms from each reactant to each product of every reaction,
    //  summed to net species-to-species paths (pathFlux.csv + Graphviz).
    struct PathSplit
    {
        bool present = false;                                   // the element is in the reaction
        scalar N = 0.0;                                         // atoms of e per turnover
        std::vector<std::pair<std::size_t, scalar>> reactants;  // (species, nu' a_e)
        std::vector<std::pair<std::size_t, scalar>> products;   // (species, nu'' a_e)
    };
    PathSplit pathSplit_(std::size_t j, const std::string& e) const;
    std::vector<std::string> pfElements_;
    bool                     pfFileStarted_ = false;
    void reportPathFlux_(scalar tRequested, scalar t, const sVector& r, scalar V);

    void openSegment_(scalar t);
    void closeSegment_(scalar t);
    // The setParameter T IMPULSE (phase (e), #99-3): an instantaneous
    // temperature forcing is an energy intervention, priced as the state
    // difference E = H(n, T_new) - H(n, T_old) on the SAME elements datum
    // the duty uses -- never Sum n*Cp*dT when enthalpy is available.
    void emitImpulse_(scalar T_old, scalar T_new);

public:
    std::vector<DemandSample> takeDemandSamples() override
    { auto s = std::move(demandLog_); demandLog_.clear(); return s; }

private:
};

} // namespace Choupo
