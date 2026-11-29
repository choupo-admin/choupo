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
    Choupo::EquationOfState

Description
    Abstract base for vapour-phase EoS — supplies fugacity coefficients
    φ_i(T, P, y) and molar volume v(T, P, y).  Built-in models register
    via `EquationOfState::registerModel(name, factory)`.

        equationOfState
        {
            model           idealGas;     // or PR, SRK,...
        }
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "core/Types.H"

#include <functional>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {

class Component;

class EquationOfState
{
public:
    virtual ~EquationOfState() = default;

    virtual std::size_t n() const = 0;

    // Fugacity coefficients φ_i for all components in the vapour phase.
    virtual sVector phi(scalar T_K, scalar P_Pa, const sVector& y) const = 0;

    // Liquid-root fugacity coefficients φ_i^L (the phi-phi / EOS-EOS world:
    // K_i = φ_i^L/φ_i^V).  Only a cubic (SRK/PR) has a liquid root; the base
    // REFUSES so an ideal-gas package can never silently fake a liquid.
    virtual sVector phiLiquid(scalar, scalar, const sVector&) const
    {
        throw std::runtime_error("EquationOfState '" + modelName() + "': no"
            " liquid root -- phi-phi VLE needs a cubic EoS (SRK/PengRobinson).");
    }

    // True for the ideal-gas law (φ ≡ 1).  Lets callers (e.g. the Gibbs
    // reactor's equilibrium) skip the fugacity correction when it is a no-op,
    // keeping the ideal path byte-identical.  Real EoS keep the base `false`.
    virtual bool isIdeal() const { return false; }

    // Molar volume of the mixture [m³/mol]
    virtual scalar molarVolume(scalar T_K, scalar P_Pa, const sVector& y) const = 0;

    // Departure (residual) functions H^R, S^R = real − ideal-gas.
    //
    //     H_real(T, P, y) = H_ig(T, y)        + H_residual(T, P, y)
    //     S_real(T, P, y) = S_ig(T, P, y)     + S_residual(T, P, y)
    //
    // For idealGas both are identically 0 (default).  Cubic EoS like SRK
    // / PR override them with departure integrals derived from a(T) and
    // its temperature derivative.  Units: [J/mol] and [J/(mol·K)].
    virtual scalar H_residual(scalar /*T_K*/, scalar /*P_Pa*/, const sVector&) const
    {
        return 0.0;
    }
    virtual scalar S_residual(scalar /*T_K*/, scalar /*P_Pa*/, const sVector&) const
    {
        return 0.0;
    }

    // THE LIQUID ROOT'S DEPARTURES (C410, 2026-11-17).  The same two functions
    // priced at the LIQUID root (H_R(T,P,x;Z_L), S_R likewise): what a
    // liquid-phase stream of a phiPhi package is priced on, so that one
    // equation of state prices both phases and G = H - T S closes on each
    // root.  Guard with hasLiquidRoot(); the base REFUSES, so an ideal-gas
    // package can never silently fake a liquid enthalpy.
    virtual scalar H_residualLiquid(scalar, scalar, const sVector&) const
    {
        throw std::runtime_error("EquationOfState '" + modelName() + "': no"
            " liquid root -- a liquid enthalpy on the equation of state needs"
            " a model that resolves one (SRK/PengRobinson/LKP/PC-SAFT).");
    }
    virtual scalar S_residualLiquid(scalar, scalar, const sVector&) const
    {
        throw std::runtime_error("EquationOfState '" + modelName() + "': no"
            " liquid root -- a liquid entropy on the equation of state needs"
            " a model that resolves one (SRK/PengRobinson/LKP/PC-SAFT).");
    }

    // ---- the mixing-rule ledger (glass-box surface, not the hot path) ----
    //
    // The van der Waals one-fluid decomposition at (T, y), for models that
    // HAVE one:
    //
    //     a_mix(T) = ΣΣ y_i y_j (1 − k_ij) √(a_i a_j),   b_mix = Σ y_i b_i
    //
    // Filled by the SAME private code the hot path runs (SRK/PR buildMix),
    // never a second transcription of the rule -- the ledger is a WINDOW on
    // the arithmetic, and a window that recomputed would be a second home.
    // Default: the model prices mixtures another way (ideal gas has no a at
    // all; PC-SAFT mixes inside its segment dispersion sum) -- returns
    // false, and the CALLER owns the honest refusal that names the reason.
    struct MixingLedger
    {
        std::vector<scalar>              a;        // a_i(T)  [Pa·m^6/mol²]
        std::vector<scalar>              b;        // b_i     [m³/mol]
        std::vector<std::vector<scalar>> kij;      // n×n, symmetric, 0 default
        scalar a_mix    = 0.0;                     // [Pa·m^6/mol²]
        scalar b_mix    = 0.0;                     // [m³/mol]
        scalar dadT_mix = 0.0;                     // [Pa·m^6/(mol²·K)]
    };
    virtual bool mixingLedger(scalar /*T_K*/, const sVector& /*y*/,
                              MixingLedger& /*out*/) const
    {
        return false;
    }

    // The cubic's MIXING RULE in force, one line per fact, for the resolved
    // view (C408 (b)).  Empty for a model with no cubic mixing rule.
    virtual std::vector<std::string> mixingRuleLines() const { return {}; }

    // Compressibility Z = P·v / (R·T) at the vapour root.  Default ~ 1
    // for ideal gas; cubic EoS override.  Useful as a diagnostic and
    // as a single number callers can read instead of v.
    // CONTRACT: Z, molarVolume, H_residual, S_residual all report the SAME
    // (vapour) root -- one coherent state, never a silent mix of roots.
    virtual scalar Z(scalar T_K, scalar P_Pa, const sVector& y) const
    {
        return P_Pa * molarVolume(T_K, P_Pa, y) / (constant::R * T_K);
    }

    // A one-line statement of a declared VOLUME TRANSLATION (Peneloux 1982),
    // "" for a model that carries none.  The resolved view prints it, so the
    // choice is recorded in the result (C408 (a)).
    virtual std::string volumeTranslationNote() const { return ""; }

    // A one-line statement of the MIXING RULE and its binary constants, "" for
    // a model whose rule needs no statement (the cubics' van der Waals rule is
    // listed with their pairs).  The resolved view prints it, so a default the
    // model took for an undeclared pair is in the result, not only the log
    // (C408 (d), Lee-Kesler-Ploecker).
    virtual std::string mixingRuleNote() const { return ""; }

    // LIQUID-root molar volume [m³/mol], for EoS whose density solve
    // distinguishes a liquid root at (T,P,y) (cubics, SAFT).  Explicitly
    // labelled access -- the vapour-root family above never silently swaps
    // root.  Guard with hasLiquidRoot(); the default REFUSES loudly.
    virtual bool hasLiquidRoot() const { return false; }
    virtual scalar molarVolumeLiquid(scalar /*T_K*/, scalar /*P_Pa*/,
                                     const sVector&) const
    {
        throw std::runtime_error("EquationOfState '" + modelName()
            + "': molarVolumeLiquid not available -- this model does not"
              " resolve a distinct liquid density root.");
    }

    // PSEUDO-ROOT flags (C245 slice 4): true when the requested phase has NO
    // root of its kind at (T, P, y) -- past that phase's spinodal -- and the
    // value the EoS returns under that label is an extrapolation (the
    // generic cubic's pseudo-root, CubicEoS.H).  Default false: a model that
    // never extrapolates a root (ideal gas) or does not yet say so.
    virtual bool vapourRootIsPseudo(scalar, scalar, const sVector&) const
    {
        return false;
    }
    virtual bool liquidRootIsPseudo(scalar, scalar, const sVector&) const
    {
        return false;
    }

    // ---- Derivatives of ln phi (C545): the model supplies them -----------
    // A Newton solver (the column MESH, the flash, a stability test) needs
    // d ln phi_i / d x_k, d ln phi_i / dT and d ln phi_i / dP.  The mirror of
    // ActivityModel::lnGammaDerivatives, in the same convention.
    //
    //   dlnphi_dn[i*n + k] = M_ik = N d ln phi_i / d n_k   (row-major n x n;
    //     N = total moles, n_k the mole numbers, x = n/N, T and P fixed; M
    //     depends on x only).  This is the MOLE-NUMBER form: the derivative of
    //     the DEGREE-0 homogeneous ln phi_i(T, P, x/sum x).  The engine's own
    //     phi is NOT degree 0 in a raw y (the one-fluid cubic's a and b are
    //     not normalised), so the mole-number form is the only well-posed one.
    //     Identities (all held by the gate bin/curate/check_phi_derivatives.py
    //     at the root asked, vapour or liquid):
    //         sum_i x_i M_ik = 0                  (Gibbs-Duhem, fixed T, P)
    //         M_ik = M_ki                          (G^R is a state function)
    //         sum_k x_k M_ik = 0                  (Euler, degree 0 in n)
    //         sum_i x_i dlnphi_i/dP = (Z - 1)/P
    //         sum_i x_i dlnphi_i/dT = -H^R/(R T^2)
    //     CONVERSIONS as on the gamma side: along sum d = 0,
    //     d ln phi_i = sum_k M_ik d_k; independent x_1..x_{n-1} with x_n = 1 -
    //     sum: M_ik - M_in; the derivative with respect to n_k is M_ik / N.
    //     Per component dlnphi_i/dT = -Hbar_i^R/(R T^2) and
    //     dlnphi_i/dP = Vbar_i/(R T) - 1/P.  The sum identities are BLIND to an
    //     error in the implicit root step (sum x ln phi = G^R/RT is stationary
    //     in Z), so the per-component finite-difference arm of the gate is the
    //     one that cannot be dropped.
    //   dlnphi_dT[i] = d ln phi_i / dT at fixed P and x;  dlnphi_dP[i] likewise.
    //   `liquidRoot` selects the root exactly as phi / phiLiquid do (phiLiquid
    //   for true); a model without a liquid root refuses, as phiLiquid does.
    //
    // DEFAULT: central finite differences of phi / phiLiquid, PERTURBING MOLE
    // NUMBERS (n_k + h, the composition renormalised; one-sided where x_k is at
    // or near zero), T and P by a relative step; announced ONCE per run per
    // model as "finite-difference phi derivatives for <model>"; every model
    // keeps working.  hasAnalyticPhiDerivatives() says which one a caller gets.
    virtual bool hasAnalyticPhiDerivatives() const { return false; }
    virtual void lnPhiDerivatives(scalar T_K, scalar P_Pa, const sVector& y,
                                  bool liquidRoot, sVector& dlnphi_dn,
                                  sVector& dlnphi_dT, sVector& dlnphi_dP) const;

    virtual const std::string& modelName() const = 0;

    // A NON-DEFAULT choice inside the model that the resolved view and the
    // run must name (C408 slice 0: a cubic's alpha function).  Empty = the
    // model's default, so every existing run prints exactly what it printed.
    virtual std::string alphaFunctionNote() const { return std::string(); }

    // Minimum-parameter-set MANIFEST (validation boundary, NOT the hot path):
    // the per-component property keys this model needs to be trustworthy
    // (e.g. {"Tc","Pc","omega"} for a cubic EoS).  PackageAudit checks each
    // component against this at load and warns on a MISSING or ESTIMATED value.
    // Default: none (idealGas needs only MW, always present).  See PackageAudit.H.
    virtual std::vector<std::string> requiredComponentProperties() const
    {
        return {};
    }

    using Factory = std::function<std::unique_ptr<EquationOfState>(const DictPtr&,
                          const std::vector<Component>&)>;
    static void registerModel(const std::string& name, Factory f);
    static std::unique_ptr<EquationOfState> New(const DictPtr& dict,
                                                const std::vector<Component>& comps);
    static void registerBuiltins();

private:
    static std::map<std::string, Factory>& registry();
};

} // namespace Choupo
