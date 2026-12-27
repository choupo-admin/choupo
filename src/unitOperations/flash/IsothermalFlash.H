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
    Choupo::IsothermalFlash

Description
    Isothermal (T,P) flash of a multicomponent mixture using K-values
    from the supplied ThermoPackage.  Solves the Rachford-Rice equation

        g(V) = Σ_i  z_i (K_i - 1) / [ 1 + V (K_i - 1) ]  =  0

    by a 1-D Newton-Raphson with bisection fall-back (delegated to
    Choupo::solver::newton1D).
\*---------------------------------------------------------------------------*/

#pragma once

#include "unitOperations/flash/SaturationVerdict.H"
#include "core/Dictionary.H"
#include "core/Types.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"
#include "streams/ProcessStream.H"
#include "unitOperations/flash/TwoLiquidState.H"

#include <functional>
#include <map>
#include <string>
#include <memory>
#include <optional>

namespace Choupo {

struct FlashInput
{
    scalar  F  = 0.0;    // total molar feed flow [kmol/h]
    scalar  T  = 0.0;    // operating temperature [K]
    scalar  P  = 0.0;    // operating pressure    [Pa] (SI)
    sVector z;           // feed mole fractions  (Σ z_i = 1)
};

struct FlashSolution
{
    scalar  V_over_F   = 0.0;
    sVector x;
    sVector y;
    sVector K;
    int     iterations = 0;
    scalar  residual   = 0.0;
    //  C669: max_i |ln f_i^L - ln f_i^V| at the published two-phase state
    //  (0 on a single phase and in an ideal world, where K does not depend
    //  on composition), and the Newton-on-ln-K iterations that finished the
    //  outer loop (0 when substitution alone met fugacityTol).
    scalar  equilibriumResidual = 0.0;
    int     newtonLnKIterations = 0;
    bool    converged  = false;
    std::string regime;   // "subcooled liquid" | "two-phase" | "superheated vapor"

    // THE KIND OF THE SPLIT, as a FACT the engine reads (2026-10-05).  true
    // when the two phases this solution carries are both LIQUIDS: `x` is
    // liquid alpha, `y` is liquid beta and `V_over_F` is the beta LIQUID
    // fraction, not a vapour fraction.  Set at the sites that produce such
    // a split (the LL Gibbs minimisation, and the VLLE search that finds no
    // vapour) and read by every caller that must tell a second liquid from
    // a vapour.  `regime` is prose for a human and is NEVER parsed for this:
    // the VLLE fallback's own string, "two-phase liquid (LL, VLLE attempt
    // ...)", contains "VL", and a substring test sent its beta liquid out
    // on the vapour port with vf = 1.
    bool    liquidLiquid = false;

    // C655: the liquid stability certificate found the search's answer
    // UNSTABLE and cleared `converged`; the unit refuses by name (LL or VLLE).
    bool    certificateRefused = false;

    // VLLE extension: when threePhase == true, x / y still
    // carry the two liquid compositions (α, β) and V_over_F carries
    // β_α; the vapour phase appears in `xVapor` with fraction
    // `betaVapor`.  betaBeta = 1 - betaVapor - V_over_F.
    bool    threePhase = false;
    scalar  betaVapor  = 0.0;
    sVector xVapor;

    // Path-specific observables published verbatim as unit KPIs (the
    // reactive package adds pH / p_eq_sum_atm / p_mono_atm / p_dimer_atm
    // so sweeps and outer drivers can read the chemistry acting with T).
    std::map<std::string, scalar> extraKpis;

    // Vapour-dimerisation enthalpy correction [J per mol FEED]: the
    // apparent (monomer-basis) vapour enthalpy plus this term is the TRUE
    // vapour enthalpy (h_dim = 2 h_mono + dH exactly) -- added to the duty,
    // announced, never silently monomer-priced.
    scalar dimerHeat_J_per_molFeed = 0.0;

    // The reactive package's SOLVED speciation of the liquid, as species
    // FLOWS -- attached to the liquid outlet as a report-only decomposition
    // (never state; see ProcessStream::Speciation).  Null on every other path.
    std::shared_ptr<const ProcessStream::Speciation> speciation;

    // The reactive package's SECOND LIQUID at the answer, per component
    // [kmol/s] -- report-only: the two liquids leave through ONE nozzle, so
    // this decomposes that stream, it does not add another.  Null when one
    // liquid.  Only the ORGANIC side; the aqueous is the liquid minus it, so
    // the pair closes by subtraction instead of by two roundings agreeing.
    std::shared_ptr<const sVector> organicLiquid;

    //  C1013: a VAPOUR-LIQUID answer whose liquid is two layers.  `x` is then
    //  the liquid as a whole and `V_over_F` stays the VAPOUR fraction; the two
    //  layers are here, for `hOfState` / `sOfState` and for a unit that says
    //  so.  Set by `flashState::resolveTwoLiquids` alone; null otherwise.
    std::shared_ptr<const LiquidLayers> twoLiquids;

    // The PRECIPITATED solid, per component [kmol/s].  Unlike the two above
    // this is NOT report-only: it becomes the stream's solid material, so the
    // liquid left behind is the liquid actually in solution.  Empty when
    // nothing precipitated, or when no component declares the mineral's
    // owning solid phase (that mineral stays in the speciation report).
    sVector solidFlows;

    // TRUE on the LIQUID+SOLID (SLE) branch (migration S4b): the answer came
    // from the crystallizing-solid complementarity, not from a fluid-fluid
    // split.  The duty block reads it: an SLE duty must price the crystal on
    // the SOLID formation rung, which h_formation cannot yet serve for a
    // gas-natural record (no gas -> solid leg) -- so when a crystal formed,
    // Q is withheld as a NAMED gap, never computed fluid-only (a fluid-only
    // number silently omits the heat of fusion, which is the whole duty of
    // a freezer).
    bool sleBranch = false;

    //  C776 S3b: a NOT converged answer of the one-volatile route
    //  (SingleVolatileSplit.H) whose last state the package accepted is a
    //  liquid still above its bubble point: the equilibrium at this T lies
    //  beyond the package's edge on the concentrated side.  At fixed P a
    //  stable liquid's bubble temperature rises with its nonvolatile content,
    //  so every equilibrium state of this feed the package accepts lies at a
    //  LOWER temperature.  A (P, H) or (P, S) search reads it as the top of
    //  its window (specifiedFlash); false everywhere else.
    bool aboveAcceptedStates = false;
};

enum class OuterAccelerator { DirectSubstitution, Wegstein };

// Phase-set selection for the flash:
//   VL    — vapour / liquid          (the legacy mode)
//   LL    — liquid / liquid          (ternary extraction, decanters)
//   VLLE  — vapour + 2 liquids       (heterazeotropic distillation)
enum class PhaseSet { VL, LL, VLLE };

struct FlashOptions
{
    scalar           tolerance      = 1.0e-8;
    int              maxIter        = 50;
    int              verbosity      = 3;
    OuterAccelerator accelerator    = OuterAccelerator::Wegstein;
    scalar           wegsteinQmin   = -5.0;
    scalar           wegsteinQmax   =  0.0;
    scalar           compositionTol = 1.0e-6;
    //  C669: the VL outer loop's VERDICT.  The loop is converged when the
    //  equilibrium residual of the PUBLISHED state,
    //      max_i | ln K_i(x, y) - ln(y_i / x_i) |
    //  (= max_i |ln f_i^L - ln f_i^V|: phi-phi  ln(x phi^L) - ln(y phi^V),
    //  gamma-phi  ln(x gamma f^0L) - ln(y phi^V P)), is below this value.
    //  `compositionTol` on the step |dx| is only the TRIGGER that asks the
    //  question; a small step is not an equilibrium (Theory Guide,
    //  sec:flash-equilibrium-residual).
    scalar           fugacityTol    = saturationVerdict::fugacityTolDefault;
    int              maxOuterIter   = 100;
    PhaseSet         phaseSet       = PhaseSet::VL;

    // LL/VLLE: which component liquid α (or β) is RICH in.  On the LL path
    // it NAMES the two liquids of the answer -- α is the one richer in
    // llAlphaRichComp relative to llBetaRichComp -- and never chooses them:
    // the minimisation's starts are built from the PAIR in index order, so
    // swapping the two hints swaps the labels and nothing else (DEV.md 4c
    // C123, finding 3; llSplit::labelByHints).  On the VLLE path it still
    // biases the starts.  SIZE_MAX = first / last component by default.
    std::size_t      llAlphaRichComp = static_cast<std::size_t>(-1);
    std::size_t      llBetaRichComp  = static_cast<std::size_t>(-1);

    // LL only: a WARM START -- a previous answer near this feed (an
    // extractor's previous sweep of the same stage), as K_i = x_beta_i /
    // x_alpha_i.  Tried before the minimisation: Rachford-Rice and the
    // equal-activity Newton from it, accepted only when the answer converges
    // AND both liquids pass the stability test -- the tangent-plane
    // condition that makes a two-liquid answer the stable one (Michelsen
    // 1982), so a warm start can never return what a cold one would not.
    // Empty = cold.  It names no phase, so the hints still label the answer.
    sVector          llWarmK;

    // LL and VLLE (C550 S3a; DEFAULT since S3c): `model tpdNewton;`.  The
    // stability-driven route first: the tangent-plane test finished at second order (S1), the
    // incipient phase -> Rachford-Rice -> successive substitution ->
    // equal-activity Newton with the liquids' ANALYTIC Jacobian when they
    // have one, then the verification every LL answer passes; the
    // Nelder-Mead Gibbs minimisation runs only when that route fails, and
    // says so.  Default TRUE since S3c (decided on the S3a..S3v3 tables);
    // `model gibbsMinimisation;` sets it false: the minimisation first, byte
    // for byte as before S3a.
    // VLLE (C550 S3v1): the same word replaces the five Nelder-Mead
    // restarts that polish the three-phase search by the equal-fugacity
    // Newton at the fixed set (llSplit::polishEqualFugacityVLLE), with the
    // restarts as the announced fall-back.
    bool             llTpdFirst = true;

    // VL (C550 S5): `model nonsmooth;` -- the inner equation in the nonsmooth
    // form of Watson (2018) eq. 4.26.  Default false: Rachford-Rice Newton.
    bool             vlNonsmooth = false;

    // LL and VLLE (C655): after the search, `solveCore` certifies the
    // published liquid (LiquidCertificate.H) and refuses an unstable answer.
    // false in the struct, so every solve that builds its own options (the
    // extractor stages, the column and its decanter, the scans) is what it was;
    // `readOptions` sets it true for LL and VLLE unless the unit says
    // `certifyLiquids no;`.  `Announced` = the unit said `yes`, whose older
    // information block prints the verdicts.
    bool             certifyLiquids          = false;
    bool             certifyLiquidsAnnounced = false;

    // C655 slice 1b: the restart.  When the certificate calls the search's
    // answer UNSTABLE, `solveCore` runs the search again with the exhibited
    // point (on the FULL component list) here; every stability test of the
    // search appends these to its probes (StabilityStarts::compositions) and
    // finishes them by the second-order Newton.  Empty (the default): the
    // tests are what they were, byte for byte.
    std::vector<sVector> extraLiquidTrials;

    // VL (C1002): the FINAL answer of a unit is held against a descent on the Gibbs
    // energy (GibbsDescent.H): a lower state replaces it, announced, and a liquid
    // that would split in two is warned about (`phaseSet VLLE;` looks for it).
    // False in the struct, so the inner flashes of a loop run the descent only when
    // their own iteration finds no state; `readOptions` sets it for VL.
    bool             stableLiquidVL = false;

    // Optional sink for the per-iteration composition residual |Δx|.
    // The unit-op layer wires this to UnitOperation::recordResidual so
    // the GUI's convergence plot can show the outer-loop history.
    std::function<void(scalar)> residualSink;
};

class IsothermalFlash : public UnitOperation
{
public:
    explicit IsothermalFlash() {}

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    //  What it accepts (C188 item 5, slice D): declared.
    UnitAcceptance acceptance() const override;

    std::vector<ProcessStream> producedStreams() const override
    {
        return produced_;
    }

    std::shared_ptr<const analytic::ChainView> chainView() const override
    {
        return chainView_;
    }

    std::map<std::string, scalar> kpis() const override
    {
        return kpis_;
    }

    //  THE HEADLINE (C736 S1a): the phase split the run published (the vapour
    //  share, or the second liquid's share of an LL split) and the temperature.
    std::vector<HeadlinePointer> headline() const override
    {
        std::vector<HeadlinePointer> out;
        if (kpis_.count("V_over_F"))
            out.push_back(HeadlinePointer::ofKpi("V_over_F", "vapour fraction of the feed"));
        else if (kpis_.count("betaFraction"))
            out.push_back(HeadlinePointer::ofKpi("betaFraction", "second-liquid fraction of the feed"));
        if (kpis_.count("T"))
            out.push_back(HeadlinePointer::ofKpi("T", "flash temperature"));
        return out;
    }

    // Lower-level call for use without a controlDict (e.g. unit tests).
    static FlashSolution solveCore(const FlashInput& in,
                                   const ThermoPackage& thermo,
                                   const FlashOptions& opts);

    // The search alone (C655: `solveCore` is the search followed by the
    // liquid certificate of LL and VLLE).
    static FlashSolution solveSearch(const FlashInput& in,
                                     const ThermoPackage& thermo,
                                     const FlashOptions& opts);

    //  THE OPTIONS A UNIT DICT DECLARES, read in ONE place (2026-10-05,
    //  DEV.md C35 item 4).  `solve()` reads them here, and so does
    //  `inletEquilibriumOptions` below, so the search the unit runs and the
    //  search the energy report runs on the unit's feed are one parse, not
    //  two that happen to agree.  `in` is the operating state the
    //  `phaseSet auto` decision is taken at (T, P and the feed z).
    static FlashOptions readOptions(const DictPtr&       unitDict,
                                    const ThermoPackage& thermo,
                                    const FlashInput&    in,
                                    int                  verbosity);

    //  THE SEARCH THIS UNIT RESOLVES ITS FEED WITH, when it is richer than
    //  the vapour-liquid default every other reader applies -- i.e. when the
    //  unit's phase set is (or `auto` resolves to) VLLE.  Nothing otherwise.
    //  An unpinned feed MEANS its own equilibrium (R-E2), and for a unit
    //  that admits two liquids and a vapour, that equilibrium is the
    //  three-phase one: the energy report must resolve the stream with THIS
    //  search or it prices a different state from the one the unit
    //  consumed (vlle03 on a datum: 186.48 kW of "duty" for an identity
    //  operation).  `T`, `P`, `z` are the stream's; the operating T and P
    //  are the unit's declared ones when it declares them, as in `solve()`.
    //  Quiet (verbosity 0) and with no residual sink.
    static std::optional<FlashOptions>
    inletEquilibriumOptions(const DictPtr&       unitDict,
                            const ThermoPackage& thermo,
                            scalar               T,
                            scalar               P,
                            const sVector&       z);

private:
    inline static const std::string type_ = "isothermalFlash";
    std::vector<ProcessStream>      produced_;
    std::shared_ptr<const analytic::ChainView> chainView_;   // S-C1, kept after solve
    std::map<std::string, scalar>   kpis_;
};

//  ---- WHICH PHASE A VLLE ANSWER PUTS ON WHICH PORT (2026-10-05) -----------
//
//  A `phaseSet VLLE` flash always emits three ports (vapour, liquid alpha,
//  liquid beta), and its solution packs them differently by KIND: a genuine
//  three-phase answer carries the vapour in `xVapor` / `betaVapor` and the
//  ALPHA fraction in `V_over_F`; a VL fallback carries the vapour in `y` /
//  `V_over_F`; an LL fallback carries the beta LIQUID there.  ONE home for
//  the unpacking: the unit's ports, its duty and its KPIs read it, and so
//  does `flashState::hOfState` when the energy report prices a feed it
//  resolved with the unit's own VLLE search (C35 item 4) -- which is why it
//  left the .cpp's anonymous namespace.
struct VllePhase
{
    scalar  beta = 0.0;   //  fraction of the feed on this port
    sVector z;            //  its composition
    scalar  vf   = 0.0;   //  1 for the vapour port, 0 for a liquid one
};
struct VllePorts { VllePhase vapour, alpha, beta; };

VllePorts vllePorts(const FlashSolution& sol, std::size_t n);

void printFlashResult(const FlashSolution& sol,
                      const ThermoPackage& thermo,
                      const FlashInput&    in);

} // namespace Choupo
