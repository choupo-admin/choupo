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
File
    src/unitOperations/rotating/IsentropicCore.H

Description
    Shared isentropic-discharge solver for gas-phase rotating equipment
    (compressor and turbine).  Both machines transfer shaft work to/from
    a gas; the difference is only the SIGN of the work and the
    definition of isentropic efficiency:

        Compressor (W > 0, adds energy):
            eta = w_isen / w_real        =>  w_isen = eta * w_real
            (real work EXCEEDS ideal --- losses cost extra energy)

        Turbine (W < 0, extracts energy):
            eta = w_real / w_isen        =>  w_isen = w_real / eta
            (real work is LESS than ideal --- losses reduce the yield)

    Both end up calling the SAME machinery: find the discharge pressure
    P_out such that the isentropic path (constant entropy from the inlet)
    reaches the enthalpy  h_in + w_isen_target; then the real discharge
    temperature from the first-law balance at that P_out.

    The pump is NOT handled here --- it is incompressible (v ~ const) so
    its discharge is a closed-form expression with no EoS / Newton.

    Pedagogical credo: P_out is always a RESULT (a property of the
    outlet stream).  The OP hardware is W_shaft + eta only.
\*---------------------------------------------------------------------------*/

#pragma once

#include <functional>
#include "core/Types.H"
#include "thermo/ThermoPackage.H"

#include <string>

namespace Choupo {
namespace rotating {

struct DischargeResult
{
    scalar P_out      = 0.0;   // discharge pressure  [Pa]   (RESULT)
    scalar T_out      = 0.0;   // real discharge T    [K]    (RESULT)
    scalar T_out_isen = 0.0;   // isentropic discharge T [K] (diagnostic)
    scalar vf         = 1.0;   // vapour fraction of the discharge (C493)
    int    outerIters = 0;
    bool   converged  = false;
    //  A PURE-FLUID working fluid on an EXPANSION is resolved by the one
    //  state-inversion door (`flashState::specifiedFlash`, pairs PS and PH),
    //  because (T, P) does not name a state on the saturation plateau.  Then
    //  `vf` and `s_out` are the door's (the caller must not re-derive them
    //  from (T_out, P_out)) and `wet` says the exhaust is two-phase.
    bool   pureFluidState = false;
    bool   wet            = false;
    scalar s_out          = 0.0;   // J/(mol K), real discharge (pureFluidState only)
};

//  ---- THE OUTLET IS PRICED ON THE SURFACE THE ENERGY REPORT USES (C493) -----
//
//  A machine's discharge is priced at (T, P, y) on the EQUILIBRIUM state of
//  that point: when the gas crosses its dew point the state is a vapour plus
//  a condensate, and its enthalpy and entropy are those of the two phases
//  (`flashState::hOfState` / `sOfState`), exactly what the balance report and
//  the second-law ledger re-flash the published stream to.  Before C493 the
//  discharge was priced on `H_real` / `S_real` -- the all-vapour root -- and
//  published as vf 1, so a wet outlet carried a fictitious supersaturated
//  vapour and the report found the latent heat missing (proxy01's turbine:
//  3927 J/mol).  A DRY outlet (no second phase) returns `H_real` / `S_real`
//  themselves, bit for bit; so does a pure-fluid (IF97) working fluid, which
//  has its own saturation handling.
scalar outletH(const ThermoPackage& thermo, scalar T, scalar P_Pa,
               const sVector& y);
scalar outletS(const ThermoPackage& thermo, scalar T, scalar P_Pa,
               const sVector& y);

struct OutletPhase
{
    scalar vf        = 1.0;   // vapour fraction of the equilibrium state
    scalar condMW    = 0.0;   // mean molar mass of the condensate [kg/kmol]
    bool   condenses = false; // true when a second phase exists
};
OutletPhase outletPhase(const ThermoPackage& thermo, scalar T, scalar P_Pa,
                        const sVector& y);

// Announce, once, that the discharge condenses (unit, V/F, condensed mass).
void announceCondensing(const std::string& machine, const std::string& unit,
                        scalar F_kmol_s, scalar T, scalar P_Pa,
                        const OutletPhase& ph);

// Newton-1D in T such that S(T, P, y) = s_target  (warm-seeded), S on the
// outlet surface above.
scalar solveT_for_S(const ThermoPackage& thermo, scalar s_target,
                    scalar P_Pa, const sVector& y, scalar T_guess,
                    scalar tol = 1.0e-4);

// Newton-1D in T such that H(T, P, y) = h_target, H on the outlet surface.
scalar solveT_for_H(const ThermoPackage& thermo, scalar h_target,
                    scalar P_Pa, const sVector& y, scalar T_guess);

// The discharge at a KNOWN P_out: the isentropic state at (P_out, s_in) and the
// real one at (P_out, realTarget(h_isen)), each resolved by the branch that
// suits the fluid (mixture door, pure-fluid door with a wet exhaust, or the
// (T, P) search), a fully liquid discharge refused by name.  Used by
// `solveDischarge` after its outer Newton and by a turbine given P_out.
DischargeResult dischargeAtPressure(const ThermoPackage& thermo,
                                    const sVector& y, scalar s_in,
                                    scalar P_out, bool expansion,
                                    const std::function<scalar(scalar)>& realTarget,
                                    scalar T_isen_seed, int outerIters);

// Full discharge solve shared by compressor and turbine.
//
//   inlet:           (T_in, P_in, y), h_in, s_in
//   w_real_per_mol:  signed shaft work per mole [J/mol] (+comp, -turb)
//   w_isen_per_mol:  signed isentropic work per mole [J/mol]
//   expansion:       true for a turbine (search P_out < P_in)
//   verbosity:       >= 3 prints the outer Newton trace
//
// Returns the discharge state; `converged` is false if either the
// outer P_out Newton or an inner T solve failed.
DischargeResult solveDischarge(const ThermoPackage& thermo,
                               scalar T_in, scalar P_in, const sVector& y,
                               scalar h_in, scalar s_in,
                               scalar w_real_per_mol,
                               scalar w_isen_per_mol,
                               bool   expansion,
                               int    verbosity);

} // namespace rotating
} // namespace Choupo
