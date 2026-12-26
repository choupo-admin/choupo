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
    Choupo::Pipe

Description
    A single-phase incompressible PIPE / hydraulics element.  It computes
    the pressure DROP a liquid stream suffers flowing through a length of
    pipe, and hands on an outlet stream identical to the inlet except for
    the reduced pressure.

    THE CREDO (information follows the streams).  A pipe is NOT a machine:
    it has no shaft, no duty, no pressure knob.  ΔP is therefore a COMPUTED
    RESULT of the GEOMETRY (D, L, roughness, elevation, fittings) and the
    FLOW (velocity, density, viscosity) -- NEVER a spec.  Asking for a
    target ΔP or P_out would be a DesignSpec the topology cannot know; that
    is the job of a pump (raise P) or a valve (set a let-down P).  The pipe
    only DISSIPATES, exactly as much as the physics says.

    PHYSICS (v1, single-phase liquid).  Mechanical energy balance with the
    Darcy-Weisbach friction term, the minor-loss (fittings) term, and the
    static-head term:

        ΔP  =  [ f·(L/D) + Σ K ] · (ρ v² / 2)   +   ρ g Δz
               \________________/   \_______/       \_____/
                 distributed +        velocity        elevation
                 minor losses          head           (rise: +ΔP)

    with
        v   = Q_vol / A        ,  A = π D² / 4   ,  Q_vol = (F·MW)/ρ ... = ṅ·v̄
        Re  = ρ v D / μ
        ε/D = roughness / D    (relative roughness)

    The liquid is INCOMPRESSIBLE and the temperature is held (the viscous
    dissipation of a well-insulated short line raises T negligibly; the
    energy that disappears as ΔP is the irreversibility, accounted in the
    pressure, not re-injected as heat -- consistent with the valve credo).

    FRICTION-FACTOR sub-models (the `model` slot, like the cyclone's five):

        model Churchill;   // DEFAULT.  One explicit expression for every Re
                           //   and ε/D: the laminar law and a turbulent branch
                           //   blended smoothly.  Churchill (1977).  In the
                           //   transition band (2300 <= Re < 4000) its value
                           //   is an INTERPOLATION, not a prediction: there
                           //   the regime is not determined by Re (it depends
                           //   on the disturbances the line meets) and no
                           //   correlation predicts f.  A pipe in the band is
                           //   ANNOUNCED once, into the caveat block.
        model Haaland;     // explicit turbulent approximation to Colebrook,
                           //   ~2 % of it; laminar branch 64/Re below 2300.
        model Colebrook;   // implicit Colebrook-White, solved by fixed-point
                           //   iteration (the classical turbulent reference);
                           //   laminar branch 64/Re below 2300.

    In the laminar regime (Re < 2300) every model returns the exact 64/Re;
    the choice only matters in the turbulent regime.  The regime is
    ANNOUNCED in the report, and a pipe in the transition band also raises a
    `validity` advisory (DEV.md 4c C155): a design should move out of it.

    GAS LINE (C506).  An ALL-VAPOUR inlet (V/F = 1) takes the steady
    ISOTHERMAL compressible pipe equation, `solveGasLine` in Pipe.cpp:
    with c = P1/rho1 (= Z R T / M, Z held at its inlet value) and the mass
    flux G = mdot/A,

        P1^2 - P2^2 = c G^2 [ f L/D + SUM K + 2 ln(P1/P2) ]

    solved for P2 by a bracketed Newton iteration; the mean-density
    shortcut P2^2 = P1^2 - c G^2 (f L/D + SUM K) is printed beside it.  The
    unit REFUSES by name a horizontal-line violation (dz != 0), a missing gas
    viscosity, an inlet at or beyond the isothermal sonic limit P1 <= G sqrt(c)
    and a line longer than the one that chokes; adiabatic and Joule-Thomson
    effects are NOT modelled.  Theory Guide, section "Isothermal gas line".

    Dictionary form:

        {
            name        P1;
            type        pipe;
            model       Churchill;        // optional: Churchill (default) |
            in          feed;             //           Haaland | Colebrook
            outputs     ( downstream );

            operation
            {
                geometry
                {
                    D          0.1   m;      // internal diameter
                    L          50.0  m;      // straight length
                    roughness  4.6e-5 m;     // absolute wall roughness ε
                    dz         5.0   m;      // outlet-minus-inlet elevation
                                             //   (rise costs pressure)
                    fittings                 // optional minor losses
                    (
                        { K 0.9; count 2; }  // 2 elbows, K = 0.9 each
                        { K 10.0;         }  // 1 globe valve, K = 10
                    );
                }

                // viscosity  1.0e-3 Pa.s;   // optional override; otherwise
                //                            //   taken from the thermoPackage
                //                            //   liquidViscosity model
            }
        }

    KPIs:  deltaP, P_in, P_out, velocity, reynolds,
           frictionFactorDarcy (`frictionFactor` is the same number under
           its older name; the Fanning factor is a quarter of it),
           regime (0 = laminar, 1 = transition, 2 = turbulent), dP_friction,
           dP_fittings, dP_elevation, head_loss_m, density, viscosity.  A liquid
           with a flow curve adds viscosityEffective = tau_w D/(8 v), which is
           also its `viscosity`, and viscosityApparentWall = tau_w/rate_w.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/UnitOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class Pipe : public UnitOperation
{
public:
    Pipe() = default;

    const std::string& type() const override { return type_; }

    int solve(const DictPtr& dict,
              const ThermoPackage& thermo,
              int verbosity) override;

    std::vector<ProcessStream> producedStreams() const override
    {
        return produced_;
    }

    std::map<std::string, scalar> kpis() const override
    {
        return kpis_;
    }

private:
    //  The compressible isothermal GAS LINE (C506): Pipe.cpp, `solveGasLine`.
    int solveGasLine(const DictPtr& dict, const DictPtr& operDict, const ThermoPackage& thermo,
                     int verbosity, scalar F, scalar T, scalar Pin, const sVector& z,
                     scalar D, scalar L, scalar eps, scalar dz, scalar sumK, const std::string& regimeWords);

    //  The non-Newtonian path (a liquid that declares a flow curve): Pipe.cpp, `solveNonNewtonian`.
    int solveNonNewtonian(const rheology::FlowCurve& fc, const DictPtr& dict, const DictPtr& operDict,
                          const ThermoPackage& thermo, int verbosity, scalar F, scalar T, scalar Pin,
                          const sVector& z, scalar D, scalar L, scalar dz, scalar sumK, scalar rho);

    inline static const std::string type_ = "pipe";
    std::vector<ProcessStream>      produced_;
    std::map<std::string, scalar>   kpis_;
};

} // namespace Choupo
