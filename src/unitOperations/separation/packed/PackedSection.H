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
    Choupo::packed::solveSection

Description
    The packed-section kernel (C715 slice S2a, design Revision 1.2 section
    2.3): pure numerics on per-cell coefficient arrays, no thermodynamics, no
    packing record, no unit.  A section of M cells, gas rising and liquid
    falling in plug flow, n_s transferring solutes, the carrier gas and the
    solvent confined (N = 0).  Cell k = 0 is the TOP; the gas inlet is the
    face below cell M-1, the liquid inlet the face above cell 0.

    Unknowns per cell and solute: the gas component flow leaving upward G, the
    liquid component flow leaving downward L, the cell transfer W (kmol/s,
    positive LIQUID -> GAS, so absorption has W < 0).  Rows (box scheme, the
    average of a cell's inlet and outlet mole fractions):

        G_k - G_{k+1} - W_k                      = 0
        L_k - L_{k-1} + W_k                      = 0
        W_k - A_k Ky (m xbar - ybar)             = 0,
        1/Ky = 1/(ky drift) + m/kx

    The interface is eliminated in closed form (linear equilibrium at fixed T);
    `drift` is the gas-side factor 1/(1 - ytilde_t), supplied by the caller and
    1 under the declared dilute limit.  `dilute = true` freezes the total flows
    at the inlets (y = G_s/G_in, x = L_s/L_in), so the model is exactly linear
    (the external note's test A); `dilute = false` uses the running totals and
    is solved by Newton with the analytic block-tridiagonal Jacobian.
    Stripping is the same equations with the opposite sign of m x - y.

    THE THERMAL BLOCK (C715 slice S3a, design section 2.4 with Rev 1 B5),
    selected by `thermal = true`.  The solvent w now transfers (gas film only)
    and three temperatures join each cell: T_G and T_L of the leaving streams
    and T_I of the interface.  Block b = 3 (n_s + 1) + 3:

        G_k,i - G_k+1,i - W_k,i                          = 0   (i = solutes, w)
        L_k,i - L_k-1,i + W_k,i                          = 0
        W_k,s - A_k Ky (m_s(T_I) xbar_s - ybar_s)        = 0   (as above)
        W_k,w - A_w ky_w drift_w (K_w(T_I) xbar_w - ybar_w) = 0
        G_k h_V(y_k, T_G,k) - G_k+1 h_V(y_k+1, T_G,k+1) - e_V,k = 0
        L_k h_L(x_k, T_L,k) - L_k-1 h_L(x_k-1, T_L,k-1) + e_L,k = 0
        e_V,k - e_L,k                                     = 0
          e_V = Gam_V (T_I - Tbar_G) + sum_i W_i Hbar_i^V(T_I)
          e_L = Gam_L (Tbar_L - T_I) + sum_i W_i Hbar_i^L(T_I, x_I)

    h_V, h_L are the caller's surface (the package's H_stream_formation, the
    elements datum).  Hbar^V is the caller's ideal-gas pure enthalpy;
    Hbar^L is the DERIVATIVE of the caller's h_L at the interface
    (partialMolarEnthalpies below), so the interface row cannot drift from the
    surface the bulk rows close on.  The heat of absorption is NOT a term of
    any row: it is W_s (Hbar_s^V - Hbar_s^L), reported per cell as
    `absorptionHeat`, never added.  Composition vectors handed to the
    surface are ordered [solutes 0..n_s-1, solvent, inert] (size n_s + 2); the
    gas inert is the carrier, the liquid inert any non-transferring liquid.
    The Jacobian is the central difference of the cell rows (each row reads
    three cells), so Newton is quadratic to the difference's error.  The
    running totals are used (`dilute` must be false: a frozen total would not
    close the energy).  `thermal = false` is the S2 kernel, unchanged.

    THE REACTION SOURCE (C715 slice R1b, design section 7b.2), thermal block
    only: `source(k, Tbar_L, xbar, S)` returns the moles of species 0..n_s
    (solutes, solvent) PRODUCED in the liquid of cell k per second, from the
    cell's own box means only, and the liquid row becomes

        L_k,i - L_k-1,i + W_k,i - S_k,i = 0.

    No unknown is added and no energy term: the rows price on the elements
    datum (h of formation), which already holds the heat of reaction.  An
    empty `source` is the physical section, byte for byte.

    THE LINEAR REACTIVE FILM OF ONE SOLUTE (C677 S1), thermal block only.  For the
    solute A = `filmSolute` the liquid film is not inert: A is consumed inside it
    by r = k' c_A, solved in closed form (LinearReactiveFilm.H) with
    a = Ha coth Ha, b = Ha/sinh Ha per cell (`filmA`, `filmB`).  Its rows become

        W - A_k Ky' ((b/a) m xbar - ybar)        = 0,   1/Ky' = 1/(ky drift) + m/(a kx)
        L_k,q - L_k-1,q + W_k,q - S_k,q - nu_q X_k = 0,   nu = `filmNu`, nu_A = -1
        X_k = (1 - b/a)(-W) + A_k kx ((a^2 - b^2)/a) xbar  =  A_k (N_0 - N_delta)

    X_k is what the film consumes: the flux N_0 = -W/A_k that enters it at the
    interface less the flux N_delta that leaves it into the bulk (negative when the
    bulk feeds the film).  X_k is linear in the cell's own W and xbar: no unknown
    and no derivative code is added.  `source` then holds the bulk's share alone.
    The products are released into the bulk liquid and their heat with them (the
    elements datum again).  Empty arrays are the inert film, byte for byte, and so
    is a = b = 1 (Ha = 0).
\*---------------------------------------------------------------------------*/

#ifndef Choupo_PackedSection_H
#define Choupo_PackedSection_H

#include <functional>
#include <string>
#include <vector>

namespace Choupo
{
namespace packed
{

struct SectionInput
{
    int nCells = 0;
    int nSpecies = 0;
    std::vector<double> gasInlet;      // [s] solute flows entering at the bottom, kmol/s
    std::vector<double> liquidInlet;   // [s] solute flows entering at the top, kmol/s
    double gasInert = 0.0;             // non-transferring gas flow (carrier), kmol/s
    double liquidInert = 0.0;          // non-transferring liquid flow (solvent), kmol/s
    // per cell and species, index k*nSpecies + s
    std::vector<double> area;          // A_k = a_e A_T dz, m2
    std::vector<double> ky, kx;        // kmol/(m2 s)
    std::vector<double> m;             // y* = m x
    std::vector<double> drift;         // 1/(1 - ytilde_t); empty means 1
    bool dilute = true;
    double tol = 1e-12;                // inf-norm of the residual relative to the solute scale
    int maxIter = 60;

    // ---- thermal block (S3a); read only when thermal = true -------------
    bool thermal = false;
    double gasSolventInlet = 0.0;      // solvent vapour in the gas inlet, kmol/s
    double liquidSolventInlet = 0.0;   // solvent in the liquid inlet, kmol/s
    double gasInletT = 0.0, liquidInletT = 0.0;   // K
    std::vector<double> areaSolvent;   // [k] A_k for the solvent, m2
    std::vector<double> kySolvent;     // [k] gas-film coefficient of the solvent
    std::vector<double> driftSolvent;  // [k] empty means 1
    std::vector<double> gamV, gamL;    // [k] h a_e A_T dz, in (flow x enthalpy)/K units
    // The caller's surface; compositions [solutes, solvent, inert], sum 1.
    std::function<double(double T, const std::vector<double>& z)> hGas, hLiq;
    std::function<double(int i, double T)> hBarGas;          // i in 0..n_s (n_s = solvent)
    std::function<double(int i, double T, const std::vector<double>& x)> kValue;
    double partialMolarStep = 1e-5;    // mole step of the Hbar^L difference
    double tStep = 1e-3;               // K, Jacobian difference of a temperature
    // ---- the high-flux gas film (C715 E4b; thermal block only) ------------
    //  true: every transferring species (solutes and solvent) crosses the gas
    //  film as N_i = y_I,i N_t + ky_i Xi(N_t/ky_i) (y_I,i - ybar_i), N_t the
    //  sum of the cell's fluxes (the carrier stagnant), and the gas-side
    //  conductance carries Ackermann's Xi(sum_i W_i Cp_i / Gam_V); `drift` and
    //  `driftSolvent` must then be empty (HighFluxFilm.H).
    bool highFlux = false;

    // ---- the reaction source (R1b); thermal block only, empty = none ------
    // S[q], q = 0..n_s: kmol/s of species q produced in cell k's liquid at the
    // box-mean liquid temperature and composition xbar [solutes, solvent, inert].
    std::function<void(int k, double TL, const std::vector<double>& xbar,
                       std::vector<double>& S)> source;

    // ---- the linear reactive film of ONE solute (C677 S1); thermal block only -----
    int filmSolute = -1;               // the solute s it acts on; -1 = none
    std::vector<double> filmA, filmB;  // [k] a = Ha coth Ha, b = Ha/sinh Ha
    std::vector<double> filmNu;        // [q] q = 0..n_s: moles of q made per mole of A consumed
};

struct SectionResult
{
    bool converged = false;
    int iterations = 0;                // Newton steps taken
    double residual = 0.0;             // inf-norm of the rows at the answer, kmol/s
    std::string message;
    std::vector<double> G, L, W;       // [k*nSpecies + s]
    std::vector<double> yBar, xBar;    // the box averages used by the rate law
    std::vector<double> yI, xI;        // interface compositions, computed afterwards

    // ---- thermal block ----------------------------------------------------
    std::vector<double> GW, LW, WW;    // [k] solvent flows and transfer
    std::vector<double> TG, TL, TI;    // [k] K
    std::vector<double> eV;            // [k] energy crossing the interface into the gas
    std::vector<double> absorptionHeat; // [k] sum_i W_i (Hbar_i^L - Hbar_i^V): released in the
                                        //     liquid when > 0; REPORTED, not a term of any row
    std::vector<double> xIfull;        // [k*(n_s+2) + i] the interface liquid of Hbar^L
    std::vector<double> hBarLiq;       // [k*(n_s+2) + i] Hbar_i^L there
    std::vector<double> source;        // [k*(n_s+1) + q] S of the answer, kmol/s (empty: none)
    std::vector<double> filmExtent;    // [k] X: kmol/s of the film solute consumed in the film (empty: none)
    bool continued = false;            // the reaction was brought in by steps (the direct solve failed)
    std::vector<double> newtonHistory; // scaled residual inf-norm before each step
    std::vector<double> phiMass;       // [k] N_t / ky_solvent (high flux only)
    std::vector<double> phiHeat;       // [k] sum W Cp / Gam_V (Ackermann; high flux only)
    double energyIn = 0.0, energyOut = 0.0;   // sum of the inlet / outlet G h + L h
};

SectionResult solveSection(const SectionInput& in);

// Hbar_i = dH/dn_i of H(n) = (sum n) h(T, n / sum n) at x, by central
// differences of step `step` mol per mol of mixture (Rev 1: the note's
// h + sum_k (delta_ik - x_k) dh/dx_k).  A component below `step` is
// differenced about x_i = step (a dilute surface is linear there).
std::vector<double> partialMolarEnthalpies(
    const std::function<double(double, const std::vector<double>&)>& h,
    double T, const std::vector<double>& x, double step);

} // namespace packed
} // namespace Choupo

#endif
