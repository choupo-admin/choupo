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
    Choupo::PureFluidModel

Description
    A PURE-COMPONENT ABSOLUTE-PROPERTY method: given (T, p) for a phase that
    is effectively pure in ONE component, it returns that component's molar
    enthalpy, entropy, volume and heat capacity as ABSOLUTE values measured
    from the model's OWN reference datum (e.g. the IAPWS-IF97 triple-point
    state for water).

    -- Why a NEW model KIND (the "no parallel taxonomy" carve-out) --

    The repo's settled property contract forbids inventing a parallel
    interface taxonomy.  PureFluidModel is the explicit, forum-anticipated
    EXCEPTION: it is a genuinely NEW kind of model, not a re-skin of an
    existing one.  Every existing thermo interface returns something the
    generic Choupo chain already covers:

      * VaporPressureModel  -> Psat(T)                  (a coefficient curve)
      * HeatCapacityModel   -> Cp_ig(T)                 (one channel of h/s)
      * ActivityModel       -> gamma(T,x)               (mixture non-ideality)
      * EquationOfState     -> residuals/phi            (departure from ideal)

    NONE of them returns an ABSOLUTE h/s/v from a single self-contained
    multi-region fundamental equation tied to its own datum.  The generic
    Choupo enthalpy is BUILT UP (ideal-gas Hf + ∫Cp − Δhvap + EoS residual);
    a fundamental-equation property package is the inverse philosophy -- one
    closed thermodynamic surface, already self-consistent, that you read at
    (T,p).  That is a new abstraction, so it earns its own base class rather
    than being bent into VaporPressureModel or EquationOfState.

    -- Datum --

    The returned h/s/v are NOT on the elements (Hf) datum that the generic
    H_*_formation chain uses; they sit on the package's own datum.  In v1
    (this slice) PureFluidModel is therefore valid ONLY for a phase that is
    EFFECTIVELY PURE in the flagged component (x_i >= 0.999), where the
    package datum cancels in h_out − h_in just as the sensible per-component
    zero does in Hliquid/Hvapour.  Mixing two different datums in one stream
    is hard-refused at production time (the x>=0.999 guard in pureFluidRoute).

    A DATUM FLIP across a model boundary -- a per-unit thermo{} override that
    adds/removes a pure-fluid between adjacent units, so a pure-fluid datum
    meets the formation/sensible datum at a junction -- is HARD-REFUSED by the
    model-boundary audit (ModelBoundaryAudit.H: "datum change ... dH
    ill-posed"), because the two absolute-H gauges are incommensurable.  A
    closed single-package loop (e.g. rankine02_water) never triggers it: the
    constant offset cancels around the loop.
    The refusal ENDS THE RUN by name (stream, both ends, both datums;
    Flowsheet::solve) and is held by bin/curate/check_datum_flip_refused.py
    (two sectors, and the per-unit `thermo <variant>;` route).  The bridge
    (the formation enthalpy of the pure fluid's reference state) is not
    built; it is the declared way to lift the refusal.

    -- Factory --

    Explicit registration only (registerType / New / registerBuiltins),
    mirroring every other Choupo model base.  No auto-registration macros.

SourceFiles
    PureFluidModel.cpp
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"

#include <functional>
#include <limits>
#include <map>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

class PureFluidModel
{
public:
    virtual ~PureFluidModel() = default;

    // Selector name as written in the dict (e.g. "IF97").
    virtual std::string type() const = 0;

    // ABSOLUTE molar properties on the model's OWN datum.
    //   h_molar  [J/mol]       T [K], p [Pa]
    //   s_molar  [J/(mol·K)]
    //   v_molar  [m³/mol]
    //   cp_molar [J/(mol·K)]
    virtual scalar h_molar (scalar T_K, scalar p_Pa) const = 0;
    virtual scalar s_molar (scalar T_K, scalar p_Pa) const = 0;
    virtual scalar v_molar (scalar T_K, scalar p_Pa) const = 0;
    virtual scalar cp_molar(scalar T_K, scalar p_Pa) const = 0;

    // Saturation pressure [Pa] at T.  A pure fluid has a saturation line;
    // the sensible-datum Hliquid/Hvapour convenience paths (which carry no
    // pressure) read the SATURATED state here, so ThermoPackage need never
    // reach into a specific kernel.
    virtual scalar p_sat(scalar T_K) const = 0;

    // The sign of  p - factor * p_sat(T):  +1, -1, or 0 on equality -- the
    // question pureFluidPhaseState asks of the line.  The default evaluates
    // p_sat.  A kernel whose p_sat is an iterative solve may answer from a
    // cheaper exact criterion wherever that DECIDES the sign, and must fall
    // back on this default wherever it does not (the Helmholtz kernel: the
    // sign of g_L - g_V at p / factor; C545).  Inside the saturation window.
    virtual int compareToSaturation(scalar T_K, scalar p_Pa, scalar factor) const;

    // d ln p_sat / dT [1/K] at T, on the kernel's own saturation line (C545
    // step 3).  A kernel overrides it with its closed form (IF97: the
    // derivative of the region-4 equation; a Helmholtz fluid: the Clapeyron
    // slope of its own Maxwell solution).  The default differences `p_sat`
    // (central, fourth order, one-sided at a window edge): a documented
    // local fallback, exact to ~1e-9 on a smooth line.
    virtual scalar dlnp_sat_dT(scalar T_K) const;

    // Saturation TEMPERATURE [K] at p -- the inverse of p_sat.  The dome-
    // crossing phaseChanger needs Tsat(P) directly (the superheat / subcool /
    // saturated-state targets are anchored to it).  Default implementation
    // inverts p_sat by bisection so any kernel works; IF97 overrides it with
    // its frozen, closed-form region-4 quadratic (Release Table 36).  Additive
    // -- existing kernels keep working untouched via the default.
    virtual scalar T_sat(scalar p_Pa) const;

    // The LIQUID branch's h and s at (T, p), also where p lies below psat(T) and the
    // liquid is metastable (C390: the pressure leg of the generic liquid integrates
    // from a fixed reference pressure, which for T above the reference temperature
    // lies below psat(T)).  Default: the stable state (a model with no metastable
    // branch).  A model that has the branch but no root at (T, p) THROWS.
    virtual scalar h_molarLiquid(scalar T_K, scalar p_Pa) const { return h_molar(T_K, p_Pa); }
    virtual scalar s_molarLiquid(scalar T_K, scalar p_Pa) const { return s_molar(T_K, p_Pa); }

    // The temperature window [T_lo, T_hi] on which p_sat(T) is DEFINED -- for
    // IF97, region 4: the triple point to the critical point.  Pure virtual:
    // a kernel that cannot say where its saturation curve ends cannot be
    // asked for it by the package (C39, 2026-10-06).  The package's ONE home
    // for a component's saturation pressure (`saturationPressure`,
    // thermo/pureFluid/SaturationCurve.H) reads p_sat inside this window and
    // the component record's own correlation outside it, ANNOUNCED -- above
    // the critical point there is no saturation curve to ask, and below the
    // triple point the liquid line this kernel draws does not exist.
    virtual std::pair<scalar, scalar> saturationWindow() const = 0;

    // The temperature range [T_lo, T_hi] on which the model answers h, s, v at
    // all (a state outside it THROWS) -- the package declares its domain and a
    // search (specifiedFlash) cuts its window to it.  Default: unbounded.  For
    // IF97 it is the regions 1-3-2 range, [273.15, 1073.15] K (region 5 is not
    // implemented).
    virtual std::pair<scalar, scalar> temperatureDomain() const
    { return {0.0, std::numeric_limits<scalar>::infinity()}; }

    // ----- Transport properties on the model's OWN formulation -----------
    //
    // A fundamental-equation package usually ships matching transport
    // releases (for water: IAPWS R12-08 viscosity, R15-11 conductivity,
    // R1-76 surface tension).  The CONTRACT here is (T, p) -- never (rho, T):
    // the wrapper fetches its own density from the thermodynamic kernel
    // internally and feeds the (rho, T) transport kernels.  sigma is a
    // saturation-line property and takes only T.
    //
    //   mu     [Pa.s]       dynamic viscosity        T [K], p [Pa]
    //   lambda [W/(m.K)]    thermal conductivity     T [K], p [Pa]
    //   sigma  [N/m]        surface tension          T [K]
    //
    // Default base impls THROW (mirroring the T_sat precedent's additive
    // spirit, but transport has no universal fallback): a kernel that does
    // not ship its own transport releases inherits a clear refusal rather
    // than a silently-wrong number.  IF97WaterFluid overrides all three.
    virtual scalar mu    (scalar T_K, scalar p_Pa) const;
    virtual scalar lambda(scalar T_K, scalar p_Pa) const;
    virtual scalar sigma (scalar T_K) const;

    // WHICH FORMULATION gives each property this model returns (C378 slice 0,
    // review DR-01).  One name per property, read by BOTH the package's
    // announcement and the liquid-property door, so the label a student reads
    // is the one of the object that computed -- IF97 defines a density, not a
    // viscosity or a surface tension.
    virtual std::string densityFormulation() const { return type(); }
    virtual std::string viscosityFormulation() const
    { return "none (" + type() + " ships no viscosity formulation)"; }
    virtual std::string conductivityFormulation() const
    { return "none (" + type() + " ships no thermal-conductivity formulation)"; }
    virtual std::string surfaceTensionFormulation() const
    { return "none (" + type() + " ships no surface-tension formulation)"; }

    // Self-check: maximum relative deviation against the underlying
    // formulation's published verification states.  Delegates to the frozen
    // kernel(s) where one exists.  For the thermodynamic + viscosity +
    // conductivity releases <= 1e-8 means the transcription is intact; a
    // bundled surface-tension table carries fewer digits, so the folded
    // figure is table-grade (~1e-5) when sigma dominates.
    virtual double verify() const = 0;

    // ----- Explicit factory (no auto-registration macros) ----------------
    // The factory takes the dict naming the method and the molar mass of the
    // component the model serves [g/mol] -- a pure-fluid kernel speaks per
    // unit MASS, so the wrapper needs MW to bridge to per-mole.
    using Factory =
        std::function<std::unique_ptr<PureFluidModel>(const DictPtr&, scalar /*MW_g_per_mol*/)>;

    static void registerType(const std::string& name, Factory f);
    static std::unique_ptr<PureFluidModel> New(const DictPtr& dict,
                                               scalar MW_g_per_mol);
    static std::vector<std::string> availableTypes();
    static void registerBuiltins();

private:
    static std::map<std::string, Factory>& registry();
};

// ---------------------------------------------------------------------------
//  THE PHASE A PURE FLUID IS ASKED FOR (DEV.md 4c C378, pilot plan section
//  11 step 2; defects 1 and 3).  A formulation draws both phases and, at a
//  given (T, P) below its critical temperature, answers with the one that is
//  stable there.  A consumer that asks for the LIQUID density of a stream
//  sitting on the saturation line (a pump suction is saturated liquid by
//  construction) got the vapour root whenever the last bit of P fell below
//  p_sat(T): water on IF97 at 446.52 K returned 4.45 kg/m3 for 893.99; the
//  pump's suction ENTHALPY did the same and heated the "liquid" by 125 K.
//  The ONE decision of the state a pure fluid is evaluated at when the
//  caller names the phase -- density, enthalpy and entropy alike (the
//  package has no separate pure-fluid heat capacity: it is a derivative of
//  the same enthalpy).  Read by ThermoPackage::density, H_real and S_real
//  (their phase-taking overloads) and by the liquid-property door's label:
//    * no saturation line at T (at or above the critical temperature, or
//      below the triple point): (T, P) as asked -- one fluid;
//    * LIQUID asked: P above p_sat (1 + band) -> the liquid branch at (T, P);
//      otherwise the SATURATED LIQUID at T (evaluated at p = p_sat, which
//      every formulation's router puts on the liquid side, the state the
//      liquid viscosity and conductivity routes already use);
//    * VAPOUR asked, symmetric: P below p_sat (1 - band) -> (T, P); otherwise
//      the SATURATED VAPOUR at T (just below p_sat, as Hvapour does).
//  `farAcross` is set when the state asked is more than the band on the
//  other side of the line -- a state the phase asked does not have, which
//  the caller announces: density() keeps the saturated branch above, while
//  H_real / S_real price (T, P) by pureFluidStreamPressure (review TD-04),
//  and an AUTHORED stream declaring such a phase is refused before any unit
//  runs (flashState::declaredPhaseBeyondBandRefusal).
// ---------------------------------------------------------------------------
enum class PureFluidPhaseBranch
{
    oneFluid, liquidBranch, saturatedLiquid, vapourBranch, saturatedVapour
};

struct PureFluidPhaseState
{
    scalar                 pEval     = 0.0;    // Pa: the pressure to evaluate v at
    PureFluidPhaseBranch branch    = PureFluidPhaseBranch::oneFluid;
    bool                   farAcross = false;
};

//  Relative band around p_sat(T) inside which a state is ON the line.
constexpr scalar pureFluidSaturationBand = 1.0e-6;

PureFluidPhaseState pureFluidPhaseState(const PureFluidModel& m, scalar T_K,
                                            scalar p_Pa, bool liquidAsked);

//  THE PRESSURE A PURE STREAM AT vf = 0 OR 1 IS PRICED AT (C378 pilot, the
//  fourth item; read by H_stream_formation, S_stream_formation and
//  H_blendPerNaturalPhase).  On the saturation line T and P are ONE variable
//  and do not fix the branch; the stream's CARRIED vapour fraction is the
//  only information it holds about its branch -- a declaration, the run's
//  own flash, or a default, and inside the band it is still all there is.
//  So INSIDE the band (pureFluidPhaseState's, not farAcross) vf = 0 is the
//  saturated liquid and vf = 1 the saturated vapour; OUTSIDE it the stream
//  is priced at (T, P) as before, bit for bit, whatever the fraction says
//  (the phase-taking H_real / S_real price by this rule too, TD-04; a
//  DECLARED fraction that T and P contradict there is refused upstream).
//  0 < vf < 1 is not handled here (the callers' split).
scalar pureFluidStreamPressure(const PureFluidModel& m, scalar T_K,
                               scalar p_Pa, scalar vapFrac);

//  The same for a phase that carries a trace of another species (`share` is
//  the fluid's mole fraction in the phase, < 1): a vapour above the band by
//  total pressure but not by its partial pressure is priced as the vapour it
//  is.  The mirror holds for a liquid carrying a LESS volatile trace: stable
//  for P above share*psat (Raoult), it is priced on the liquid branch inside
//  the window psat(1 - band) > P > share*psat.  Equal to
//  pureFluidStreamPressure for every other state.
scalar pureFluidPhasePressure(const PureFluidModel& m, scalar T_K,
                              scalar p_Pa, scalar vapFrac, scalar share);

} // namespace Choupo
