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

#include "PropertyEvaluator.H"
#include "propertyOps/PhasePlacement.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "thermo/LiquidPropertyDoor.H"   // rho_liquid_kernel (C378 pilot)
#include <algorithm>
#include <cmath>
#include <map>
#include <stdexcept>
#include <string>
#include <utility>
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

namespace Choupo {
namespace propertyOps {

namespace {

// The heteroazeotrope of a partially-miscible BINARY at fixed P (the flat
// three-phase L-L-V line of the T-x-y).  Binary Gibbs rule: F = 0 at fixed P, so
// the V+Lα+Lβ coexistence is at a single temperature T_het.  We get the binodal
// (xα, xβ) from an LL flash and T_het from the lowest temperature at which the
// VLLE flash brings up a vapour over the two liquids (bisection); y* is that
// incipient vapour.  Returns exists=false for a miscible binary (no flat line).
struct Hetero { bool exists = false; scalar Thet = 0.0; sVector yStar; scalar xa = 0.0, xb = 0.0; };

Hetero findHetero(const ThermoPackage& thermo, scalar P_Pa)
{
    Hetero h;
    if (thermo.n() != 2) return h;
    // binodal at z = 0.5 (LL flash -- P-independent, the liquid split)
    FlashInput in; in.F = 1.0; in.P = P_Pa; in.z = sVector{0.5, 0.5};
    FlashOptions lo; lo.phaseSet = PhaseSet::LL; lo.verbosity = 0;
    in.T = 298.15;
    try {
        const FlashSolution s = IsothermalFlash::solveCore(in, thermo, lo);
        if (!s.liquidLiquid               // the split's KIND, never parsed from `regime`
            || s.x.size() != 2 || s.y.size() != 2
            || std::abs(s.x[0] - s.y[0]) < 1.0e-3) return h;      // miscible
        h.xa = std::min(s.x[0], s.y[0]);
        h.xb = std::max(s.x[0], s.y[0]);
    } catch (...) { rethrowHardRefusal(); return h; }

    FlashOptions vo; vo.phaseSet = PhaseSet::VLLE; vo.verbosity = 0;
    auto hasVapour = [&](scalar Tk) -> bool {
        FlashInput f; f.F = 1.0; f.T = Tk; f.P = P_Pa; f.z = sVector{0.5, 0.5};
        try {
            const FlashSolution s = IsothermalFlash::solveCore(f, thermo, vo);
            return s.betaVapor > 1.0e-6
                || (s.V_over_F > 1.0e-6 && !s.liquidLiquid);
        } catch (...) { rethrowHardRefusal(); return false; }
    };
    // bisect T on the LL -> vapour boundary = T_het (heteroazeotrope bubble)
    scalar Tlo = 250.0, Thi = 600.0;
    if (hasVapour(Tlo) || !hasVapour(Thi)) return h;             // no clean bracket
    for (int it = 0; it < 40 && (Thi - Tlo) > 0.02; ++it) {
        const scalar Tm = 0.5 * (Tlo + Thi);
        if (hasVapour(Tm)) Thi = Tm; else Tlo = Tm;
    }
    h.Thet = Thi;
    FlashInput f; f.F = 1.0; f.T = Thi + 0.05; f.P = P_Pa; f.z = sVector{0.5, 0.5};
    try {
        const FlashSolution s = IsothermalFlash::solveCore(f, thermo, vo);
        h.yStar = s.threePhase && s.xVapor.size() == 2 ? s.xVapor
                : (s.y.size() == 2 ? s.y : sVector{0.5, 0.5});
        h.exists = true;
    } catch (...) { rethrowHardRefusal(); return h; }
    return h;
}

// Compute-once-per-scan: the heteroazeotrope is a global of (components, P), but a
// 1-D T-x-y scan calls evaluateProperty per node.  Cache by (thermo, P) so the
// VLLE bisection runs once, not once per node.  The propertyScan1D path is
// single-threaded, so the bare map needs no lock.
const Hetero& cachedHetero(const ThermoPackage& thermo, scalar P_Pa)
{
    static std::map<std::pair<const void*, long>, Hetero> cache;
    const auto key = std::make_pair(static_cast<const void*>(&thermo),
                                    static_cast<long>(std::llround(P_Pa)));
    auto it = cache.find(key);
    if (it == cache.end())
        it = cache.emplace(key, findHetero(thermo, P_Pa)).first;
    return it->second;
}

// is x1 inside the open immiscibility gap (xα, xβ)?
bool inGap(const Hetero& h, scalar x1)
{
    return h.exists && x1 > h.xa + 1.0e-6 && x1 < h.xb - 1.0e-6;
}

//  WHOSE KEY IS IT.  A transport key that is read at the state's own
//  composition belongs to one phase.  Not in the list: the keys that name
//  their own system and never read the composition (`D_gas`, the pair of the
//  first two components; `D_L_inf_<solute>_in_<solvent>`; every
//  `<key>_<component>` of a pure component).
enum class Owner { none, vapour, liquid };

Owner ownerOf(const std::string& k)
{
    auto starts = [&](const char* p) { return k.rfind(p, 0) == 0; };
    if (const auto p = transportKeys::phaseOf(k); p != transportKeys::Phase::none)
        return p == transportKeys::Phase::liquid ? Owner::liquid : Owner::vapour;
    if (k == "viscosity" || k == "viscosity_gas" || k == "mu"
        || k == "thermal_conductivity" || k == "thermalConductivity"
        || k == "k_gas" || k == "k" || starts("D_G_effective_"))
        return Owner::vapour;
    if (k == "viscosity_liquid" || k == "mu_L"
        || k == "thermal_conductivity_liquid" || k == "k_liquid" || k == "k_L"
        || k == "rho_liquid_kernel" || k == "diffusivity_liquid_effective"
        || starts("D_L_effective") || starts("D_L_MS_") || starts("D_L_Fick_"))
        return Owner::liquid;
    return Owner::none;
}

scalar valueOf(const std::string& propKey,
               const ThermoPackage& thermo,
               scalar T, scalar P_Pa,
               const sVector& xLiquid)
{
    // Per-component properties of the form <prefix>_<componentName>.
    auto matchPerComp = [&](const std::string& prefix,
                            std::size_t& compIdxOut) -> bool
    {
        if (propKey.size() <= prefix.size() + 1) return false;
        if (propKey.compare(0, prefix.size(), prefix) != 0) return false;
        if (propKey[prefix.size()] != '_') return false;
        const std::string name = propKey.substr(prefix.size() + 1);
        try {
            compIdxOut = thermo.indexOf(name);
            return true;
        } catch (...) { return false; }
    };

    std::size_t i = 0;

    if (matchPerComp("Psat", i))
    {
        // Guard: a component with no vaporPressure model (e.g. a combustion
        // radical, an ion, a nonvolatile solute) would otherwise dereference a
        // null model and SEGFAULT.  Fail loudly so callers (PropertyScan*) can
        // catch it and write nan instead of crashing the whole run.
        const Component& c = thermo.comp(i);
        if (!thermo.hasSaturationCurve(i))
            throw std::runtime_error(
                "Psat: '" + c.name()
                + "' has no vapour-pressure model (not a volatile component)");
        // PHYSICAL WALL: a vapour pressure does NOT exist above the critical
        // temperature -- there is no liquid/vapour coexistence past Tc.  The
        // Antoine/Wagner correlation, if asked, will happily extrapolate into a
        // meaningless number (N2 at 290 K -> ~600 bar).  Refuse it so the scan
        // writes nan and the curve BREAKS at Tc (no-silent-crutch credo).
        if (c.Tc() > 0.0 && T > c.Tc())
            throw std::runtime_error(
                "Psat: '" + c.name() + "' is supercritical over (part of) the "
                "range (Tc = " + std::to_string(c.Tc())
                + " K) -- no vapour pressure exists above the critical point");
        return thermo.Psat(i, T);
    }

    if (matchPerComp("gamma", i))
        return thermo.activity().gamma(T, xLiquid)[i];

    // s_ig_<comp> / h_ig_<comp>: the PURE-component ideal-gas entropy /
    // enthalpy at the scan T -- the per-component lines of the mixture
    // ledger (S_ig = sum y*s_ig - R sum y ln y - R ln(P/P0)).  PropertyPoint.H
    // documented both keys from the day it was written; the catalogue never
    // implemented them, so the entropy01 ledger witness was refused a key
    // the header promised (found 2026-08-30 building that witness).
    // Hvap_<comp>: the PURE-component latent heat of vaporisation [J/mol] at
    // the scan T -- Component::Hvap_latent, the record's HvapTb carried to T
    // by the Watson correlation, to the real saturated vapour.  It is the
    // RECORD'S correlation and not the difference of the two phase enthalpies
    // the package prices its streams with, which is
    // ThermoPackage::latentHeat (W1c, 2026-12-19).  Added 2026-10-11 (DEV.md 4c C61) for the
    // overpressure EduTool's fire case, whose relief load is the fire's heat
    // input divided by this number; a page typing it in TypeScript would be
    // a second home for it.  Two refusals, each by name: a record without
    // Tc, Tb and HvapTb (raised by Hvap_latent itself), and a T at or above
    // Tc, where no latent heat exists -- Hvap_latent returns 0 there for the
    // enthalpy legs, which is right for a sum and wrong for a divisor.  A
    // `pureFluids {}` package prices its own surface, which this key does
    // not consult.
    if (matchPerComp("Hvap", i))
    {
        const Component& c = thermo.comp(i);
        if (c.Tc() > 0.0 && T >= c.Tc())
            throw std::runtime_error(
                "Hvap: T = " + std::to_string(T) + " K is at or above the"
                " critical temperature of '" + c.name() + "' ("
                + std::to_string(c.Tc()) + " K) -- there is no latent heat"
                " above the critical point");
        return c.Hvap_latent(T);
    }

    // MW_<comp> and MW: the molar mass of one component, and the mole-fraction
    // mean of the state's composition [kg/kmol, the records' unit].  It is what
    // turns a molar number of this bench into one per kilogram (C656, C665).
    // It belongs to no phase and reads neither T nor P.
    if (matchPerComp("MW", i))
        return thermo.comp(i).MW();
    if (propKey == "MW")
    {
        scalar M = 0.0;
        for (std::size_t j = 0; j < thermo.n(); ++j)
            if (xLiquid[j] > 0.0) M += xLiquid[j] * thermo.comp(j).MW();
        return M;
    }

    if (matchPerComp("s_ig", i))
        return thermo.comp(i).s_pure_ig(T);
    if (matchPerComp("h_ig", i))
        return thermo.comp(i).h_pure_ig(T);

    // y_eq_<comp>: mole fraction of <comp> in the VAPOUR in equilibrium
    // with the supplied liquid composition `xLiquid` at the given P.
    // Solves the bubble-point internally and returns yᵢ.  Together with
    // T_bubble this gives the dew curve of a T-x-y diagram --- the
    // CsvAutoPlot recognises the (x[<comp>], T_bubble, y_eq_<comp>)
    // header trio and renders a classical T-x-y plot.
    if (matchPerComp("y_eq", i))
    {
        // Across the immiscibility gap the vapour is the FIXED heteroazeotrope y*
        // (the flat three-phase line), not the homogeneous bubble vapour.
        if (thermo.n() == 2)
        {
            const Hetero& h = cachedHetero(thermo, P_Pa);
            if (inGap(h, xLiquid[0]) && i < h.yStar.size()) return h.yStar[i];
        }
        auto r = BubblePoint::compute(thermo, xLiquid, P_Pa);
        if (!r.converged)
            throw std::runtime_error(
                "y_eq: bubble-point Newton did not converge at this point");
        return r.y[i];
    }

    // Cp_liquid_<comp>: PURE-component liquid molar heat capacity [J/(mol·K)]
    // at the scan T --- one curve per compound, composition-independent (the
    // Explorer's pure-component comparison).  Honest gap: a compound without a
    // liquidHeatCapacity block fails loudly rather than substituting Cp_ig.
    if (matchPerComp("Cp_liquid", i))
    {
        if (!thermo.comp(i).hasCpLiquid())
            throw std::runtime_error(
                "Cp_liquid: no liquidHeatCapacity model for '"
                + thermo.comp(i).name() + "' (it has only an ideal-gas Cp)");
        return thermo.comp(i).cpLiquid().Cp(T);
    }

    // rho_liquid_<comp>: PURE-component LIQUID mass density [kg/m3] at the
    // scan T and P, through the ONE liquid-density route the units use
    // (ThermoPackage::density, liquid branch: the record's Vliq at 25 C with
    // Rackett supplying the temperature dependence, or bare Rackett, each
    // announced there).  Composition-independent, like Cp_liquid_<comp>
    // (DEV.md 4c C287: the smoke test of the new components reads it).
    if (matchPerComp("rho_liquid", i))
    {
        sVector zi(thermo.n(), 0.0);
        zi[i] = 1.0;
        return thermo.density(T, P_Pa, zi, DensityPhase::Liquid);
    }

    // rho_liquid_kernel: the LIQUID mass density [kg/m3] of the state's
    // composition at the scan T and P through the property kernel's METHODS
    // (thermo/liquidProperty/, DEV.md 4c C378 pilot): the method the pump and
    // the CSTR use, resolved per constituent set.  The props bench of the
    // pilot: a set no method can price is REFUSED here with the kernel's own
    // words, as the units refuse it.  `rho_liquid_<comp>` above keeps the
    // slice-0 route.
    if (propKey == "rho_liquid_kernel")
    {
        liquidProperty::Request q;
        q.thermo = &thermo; q.T = T; q.P = P_Pa; q.x = xLiquid;
        return liquidProperty::density(q).value;
    }

    if (propKey == "T")        return T;
    if (propKey == "P")        return P_Pa;
    if (propKey == "Cp_ig")    return thermo.Cp_ig(T, xLiquid);
    if (propKey == "H_ig")     return thermo.H_ig(T, xLiquid);
    if (propKey == "S_ig")     return thermo.S_ig(T, P_Pa, xLiquid);
    //  `Z` and `Z_vapour` are the VAPOUR-label root of the equation of state
    //  (one number, two names: the explicit one says which root).
    //  `Z_liquid` is the LIQUID-label root of the same EoS at the same T, P
    //  and composition, P v_L / (R T) -- the formula propertyPoint prints for
    //  its labelled liquid root.  Where a phase has no real root of its kind
    //  the EoS returns its pseudo-root under the label and announces it
    //  itself (CubicEoS::announcePseudo, once per pass): nothing is added here.
    if (propKey == "Z" || propKey == "Z_vapour")
        return thermo.eos().Z(T, P_Pa, xLiquid);
    if (propKey == "Z_liquid")
    {
        if (!thermo.eos().hasLiquidRoot())
            throw std::runtime_error("property 'Z_liquid': the equation of state '"
                + thermo.eos().modelName() + "' does not resolve a distinct liquid root");
        return P_Pa * thermo.eos().molarVolumeLiquid(T, P_Pa, xLiquid)
               / (constant::R * T);
    }
    //  `molarVolume` is the schema's other documented spelling of the same
    //  quantity, and until 2026-08-12 the catalogue knew only `v_molar` --
    //  which nobody noticed, because propertyPoint never read its declared
    //  list at all, so three pcsaft cases have been asking for `molarVolume`
    //  and silently receiving the base set's `v_molar` instead.  One
    //  catalogue, both spellings.
    if (propKey == "v_molar" || propKey == "molarVolume")
        return thermo.eos().molarVolume(T, P_Pa, xLiquid);
    if (propKey == "H_R")      return thermo.eos().H_residual(T, P_Pa, xLiquid)
                                    + thermo.associationResidualTotal(T, P_Pa, xLiquid, true);
    if (propKey == "S_R")      return thermo.eos().S_residual(T, P_Pa, xLiquid)
                                    + thermo.associationResidualTotal(T, P_Pa, xLiquid, false);
    if (propKey == "H_real")   return thermo.H_real(T, P_Pa, xLiquid);
    if (propKey == "S_real")   return thermo.S_real(T, P_Pa, xLiquid);
    if (propKey == "viscosity" || propKey == "viscosity_gas" || propKey == "mu")
        return thermo.viscosityGas(T, P_Pa, xLiquid);   // Pa·s (vapour at T, P: CN-04)
    if (propKey == "thermal_conductivity" || propKey == "thermalConductivity"
        || propKey == "k_gas" || propKey == "k")
        return thermo.thermalConductivityGas(T, P_Pa, xLiquid);   // W/(m·K), vapour at T, P
    if (propKey == "diffusivity" || propKey == "D_gas" || propKey == "D")
        return thermo.diffusivityGas(T, P_Pa, 0, 1);        // m²/s (comps 0,1)
    if (propKey == "viscosity_liquid" || propKey == "mu_L")
        return liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity,
                                        T, P_Pa, xLiquid).value;          // Pa·s (sat. liquid)
    if (propKey == "thermal_conductivity_liquid" || propKey == "k_liquid"
        || propKey == "k_L")
        return liquidProperty::evaluate(thermo, liquidProperty::Property::thermalConductivity,
                                        T, P_Pa, xLiquid).value;          // W/(m·K)
    if (propKey == "diffusivity_liquid" || propKey == "D_liquid"
        || propKey == "D_L")
        return thermo.diffusivityLiquid(T, 0, 1);           // m²/s (solute 0, solvent 1)
    //  C398 slice (d).  `D_L_effective`: the quantity the property dictionary
    //  DECLARES (`returns effective`), at the state's composition -- the value
    //  a column's liquid film takes (refused for three components or more).
    //  `D_L_inf_<solute>_in_<solvent>`: one infinite-dilution value, the
    //  direction named (a declared entry where one exists, else the default
    //  correlation in the pure solvent's viscosity).
    if (propKey == "D_L_effective" || propKey == "diffusivity_liquid_effective")
        return thermo.diffusivityLiquidEffective(T, xLiquid);   // m²/s
    //  C329 slice B2a.  A liquid of three or more components, in the words of
    //  Kooijman & Taylor (1991) and Taylor & Krishna (1993):
    //    D_L_effective_<c>        the effective diffusivity of component c
    //                             (the case's reduction; Wilke, Eq. 6.1.14)
    //    D_L_MS_<i>_<j>           the pair (Maxwell-Stefan) value of i and j in
    //                             the mixture (Kooijman & Taylor Eq. 23)
    //    Gamma_<i>_<j>            the thermodynamic factor, i and j among the
    //                             first n-1 components (the LAST takes the change)
    //    D_L_Fick_<i>_<j>         the Fick matrix [B]^-1 [Gamma], same indexing
    //  Component names may hold underscores: the two names are found by trying
    //  every split.
    {
        auto twoNames = [&](const std::string& prefix, std::size_t& a, std::size_t& b,
                            bool allowSame) -> bool
        {
            if (propKey.compare(0, prefix.size(), prefix) != 0) return false;
            for (std::size_t i = 0; i < thermo.n(); ++i)
                for (std::size_t j = 0; j < thermo.n(); ++j)
                    if ((allowSame || i != j) && propKey == prefix + thermo.comp(i).name() + "_" + thermo.comp(j).name())
                    { a = i; b = j; return true; }
            throw std::runtime_error("property '" + propKey + "': write " + prefix
                + "<component>_<component>, two components of the package"
                + std::string(allowSame ? "." : ", different.") );
        };
        //  The same reduction of a GAS: the pair diffusivities of a low-pressure
        //  gas do not depend on composition and ARE the Maxwell-Stefan values
        //  (Taylor & Krishna 1993, p. 162); the state's composition is the
        //  vapour's.  D_G_effective_<c>, m2/s.
        if (propKey.compare(0, 14, "D_G_effective_") == 0)
        {
            const std::size_t i = thermo.indexOf(propKey.substr(14));
            if (!(xLiquid[i] > 0.0))
                throw std::runtime_error("property '" + propKey + "': the component is not present.");
            std::size_t nPresent = 0;
            for (const scalar v : xLiquid) if (v > 0.0) ++nPresent;
            if (nPresent < 2)
                throw std::runtime_error("property '" + propKey + "': a gas of one component has no"
                    " effective mixture diffusivity (Wilke's reduction is 0/0 there); give two components"
                    " or more.");
            std::vector<scalar> row(xLiquid.size(), 0.0);
            for (std::size_t j = 0; j < xLiquid.size(); ++j)
                if (j != i && xLiquid[j] > 0.0) row[j] = thermo.diffusivityGas(T, P_Pa, i, j);
            return liquidTransport::wilkeEffective(xLiquid, row, i);
        }
        if (propKey.compare(0, 14, "D_L_effective_") == 0)
            //  Through the DOOR, so the door's per-component request is exercised
            //  and held by the gate against the value by hand (review row B2-03).
            return liquidProperty::evaluate(thermo, liquidProperty::Property::diffusivity, T, P_Pa,
                       xLiquid, nullptr, "", static_cast<long>(thermo.indexOf(propKey.substr(14)))).value;   // m2/s
        std::size_t a = 0, b = 0;
        if (twoNames("D_L_MS_", a, b, false))
            return thermo.liquidPairDiffusivity(T, xLiquid, a, b);            // m2/s
        if (twoNames("Gamma_", a, b, true) || twoNames("D_L_Fick_", a, b, true))
        {
            const bool gam = propKey.compare(0, 6, "Gamma_") == 0;
            if (a + 1 >= thermo.n() || b + 1 >= thermo.n())
                throw std::runtime_error("property '" + propKey + "': the matrix is (n-1) x (n-1); "
                    + thermo.comp(thermo.n() - 1).name() + ", numbered last, takes the change and"
                    " has no row or column.");
            const auto M = gam ? liquidDiffusion::thermodynamicFactor(thermo, T, xLiquid)
                               : liquidDiffusion::fickMatrix(thermo, T, xLiquid);
            return M[a][b];                                                   // - or m2/s
        }
    }
    if (propKey.compare(0, 8, "D_L_inf_") == 0)
    {
        const std::string rest = propKey.substr(8);
        const auto cut = rest.find("_in_");
        if (cut == std::string::npos)
            throw std::runtime_error("property '" + propKey + "': write D_L_inf_<solute>_in_<solvent>.");
        return thermo.diffusivityLiquid(T, thermo.indexOf(rest.substr(0, cut)),
                                        thermo.indexOf(rest.substr(cut + 4)));   // m²/s
    }
    if (propKey == "surface_tension" || propKey == "surfaceTension"
        || propKey == "sigma")
        return thermo.surfaceTension(T, xLiquid);           // N/m

    if (propKey == "T_bubble")
    {
        // Across the immiscibility gap the boiling temperature is the FLAT
        // heteroazeotrope T_het (the three-phase L-L-V line), constant in x ---
        // not the phantom homogeneous bubble that a single-liquid solve would draw.
        if (thermo.n() == 2)
        {
            const Hetero& h = cachedHetero(thermo, P_Pa);
            if (inGap(h, xLiquid[0])) return h.Thet;
        }
        auto r = BubblePoint::compute(thermo, xLiquid, P_Pa);
        if (!r.converged)
            throw std::runtime_error(
                "T_bubble: Newton-1D did not converge at this point");
        return r.T;
    }

    // P_bubble and y_eqT_<comp>: the FIXED-T mirror of the pair above -- the
    // bubble PRESSURE of the liquid `xLiquid` at the scan T, and the incipient
    // vapour's mole fraction of <comp> at that pressure.  Scanned along
    // x[<comp>] they are the two curves of a P-x-y diagram.  Both come from
    // the engine's one bubble-pressure home, `BubblePoint::pressure` (the
    // incipient vapour iterated to its own composition); no residual is
    // written here.  The state P is only the bracket's starting pressure.
    // ONE liquid is assumed: the fixed-P heteroazeotrope above has no
    // fixed-T counterpart here, so a P-x-y through an immiscibility gap
    // draws the homogeneous (phantom) curve, and the Explorer says so.
    if (propKey == "P_bubble" || matchPerComp("y_eqT", i))
    {
        const auto r = BubblePoint::pressure(thermo, xLiquid, T, P_Pa);
        if (!r.converged)
            throw std::runtime_error(
                propKey + ": no bubble pressure found at T = " + std::to_string(T)
                + " K (no pressure up to 10 kbar makes the liquid stop boiling,"
                " or the equation of state has one root for both phases)");
        if (r.belowFloor)
            throw std::runtime_error(
                propKey + ": the liquid does not boil even at 0.01 bar at T = "
                + std::to_string(T) + " K -- below the bubble-pressure"
                " solver's floor, so no bubble pressure is reported");
        return propKey == "P_bubble" ? r.P : r.y[i];
    }

    // liquid_stable: 1 if the liquid at xLiquid is a single stable phase, 0 if a
    // Michelsen TPD finds a liquid-liquid split (the homogeneous bubble curve is a
    // PHANTOM there -- the T-x-y assumes one liquid).  Tested at the bubble-T so
    // the report matches the boiling envelope the student sees.  No silent crutch:
    // this is what lets the GUI mark the gap instead of drawing through it.
    if (propKey == "liquid_stable")
    {
        //  A PACKAGE WITH ONE LIQUID CANNOT ANSWER, AND MUST NOT SAY "STABLE"
        //  (2026-11-15).  The verdict below is a liquid-liquid flash, and that
        //  flash needs two liquid phases in the package; a gammaPhi package
        //  carries one by design.  The flash's refusal used to land in the
        //  catch at the end and come back as 1 -- water + benzene on UNIFAC
        //  reported as ONE stable liquid while the same model on a gammaGamma
        //  package splits at every pressure (envelope04).  A check that cannot
        //  run must not pass: it refuses here, by name, with the remedy.
        const std::size_t nLiquids = thermo.phasesOfType("liquid").size();
        if (nLiquids < 2)
            throw std::runtime_error(
                "liquid_stable: the package carries " + std::to_string(nLiquids)
                + " liquid phase(s), and the probe's verdict is a"
                " liquid-liquid flash that needs two -- so it cannot tell one"
                " liquid from two here, and does not answer \"stable\" in its"
                " place.  Declare `formulation gammaGamma;` with the same"
                " activity model on both `liquidPhases` (the Explorer builds"
                " exactly that package for this probe).");
        // A liquid-liquid verdict needs the FLASH, not the bare TPD: the TPD
        // proves a split exists, the flash says how distinct the two liquids
        // are (the 1e-3 test below).  (This comment used to call the TPD "a
        // permissive screen that over-triggers": its tm omitted ln gamma and
        // fired on every liquid with g^E > 1e-3 RT -- DEV.md 4c C123.)  Run the LL Gibbs-min at xLiquid at the bubble-T and report
        // a split only when the two liquids are genuinely distinct.  Same
        // criterion PropertyScanBinary uses for its binodal.
        auto r = BubblePoint::compute(thermo, xLiquid, P_Pa);
        const scalar Ttest = r.converged ? r.T : T;
        FlashInput in;
        in.F = 1.0; in.T = Ttest; in.P = P_Pa; in.z = xLiquid;   // FlashInput.P is Pa (SI)
        FlashOptions opts;
        opts.phaseSet = PhaseSet::LL;
        opts.verbosity = 0;
        try
        {
            const FlashSolution sol = IsothermalFlash::solveCore(in, thermo, opts);
            if (!sol.converged)
                throw std::runtime_error("the LL flash did not converge");
            const bool split = sol.liquidLiquid   // the KIND, never parsed from `regime`
                && sol.x.size() == 2 && sol.y.size() == 2
                && std::abs(sol.x[0] - sol.y[0]) > 1.0e-3;
            return split ? 0.0 : 1.0;
        }
        catch (const std::exception& e)
        {
            // A flash that REFUSED is not a flash that found no split: a
            // check that cannot run must not pass (CL-04).
            rethrowHardRefusal();
            throw std::runtime_error(
                std::string("liquid_stable: the LL flash refused: ") + e.what());
        }
    }

    throw std::runtime_error(
        "PropertyEvaluator: unknown property '" + propKey
      + "'.  See PropertyEvaluator.H for the catalogue.");
}

} // namespace

//  The value, then whether the state may be asked for it (C742): a package
//  with no model for the key says so in its own words first.
scalar evaluateProperty(const std::string& propKey,
                        const ThermoPackage& thermo,
                        scalar T, scalar P_Pa,
                        const sVector& xLiquid,
                        const Asked& asked)
{
    const Owner who = ownerOf(propKey);
    const auto phaseHolds = [&]
    {
        if (who == Owner::vapour)
            requireVapour(propKey, thermo, T, P_Pa, xLiquid);
        else if (who == Owner::liquid && asked.liquidAt == LiquidAt::state)
            requireLiquid(propKey, thermo, T, P_Pa, xLiquid);
    };
    //  The saturated liquid of one component stands at its own saturation
    //  pressure when the state's is below it (the density reads it).
    scalar P = P_Pa;
    if (who == Owner::liquid && asked.liquidAt == LiquidAt::saturation)
        P = std::max(P_Pa, placeState(thermo, T, P_Pa, xLiquid).saturationP);

    //  A group prints what entered it, so its phase is settled before.
    if (transportKeys::phaseOf(propKey) != transportKeys::Phase::none)
    {
        phaseHolds();
        return transportKeys::value(propKey, thermo, T, P, xLiquid, asked.scales);
    }
    const scalar v = valueOf(propKey, thermo, T, P, xLiquid);
    phaseHolds();
    return v;
}

Asked readAsked(const DictPtr& op)
{
    Asked a;
    const auto state = op->subDict("state");
    if (state->found("liquidAt"))
    {
        const std::string w = state->lookupWord("liquidAt");
        if (w != "saturation")
            throw std::runtime_error("state: `liquidAt " + w + ";` is not a word this block"
                " knows.  Write `liquidAt saturation;` to read the liquid keys on the"
                " saturated liquid at T whatever the pressure, or leave it out: the"
                " liquid keys are then refused where (T, P) is a vapour.");
        a.liquidAt = LiquidAt::saturation;
    }
    if (op->found("scales"))
    {
        const auto s = op->subDict("scales");
        a.scales.declared = true;
        a.scales.velocity = s->lookupScalar("velocity", Dims::velocity);
        a.scales.length   = s->lookupScalar("length", Dims::length);
        if (!(a.scales.velocity > 0.0) || !(a.scales.length > 0.0))
            throw std::runtime_error("scales: the velocity and the length must be above zero.");
        bool read = false;
        if (op->found("properties"))
            for (const auto& k : op->lookupWordList("properties"))
                read = read || transportKeys::readsScales(k);
        if (!read)
            throw std::runtime_error("scales: nothing in `properties` reads them.  Ask one of"
                " Re_liquid, Re, Pe_heat_liquid, Pe_heat, Pe_mass_liquid_<solute>_in_<solvent>,"
                " Pe_mass_gas_<component>, or delete the block.");
    }
    return a;
}

std::string propertyUnit(const std::string& k)
{
    if (const std::string u = transportKeys::unitOf(k); !u.empty()) return u;
    //  ONE line per keyword family above, in the unit the branch returns.
    auto perComp = [&](const char* prefix)
    {
        const std::string p = std::string(prefix) + "_";
        return k.size() > p.size() && k.compare(0, p.size(), p) == 0;
    };
    if (perComp("Psat"))                                  return "Pa";
    if (perComp("gamma") || perComp("y_eq"))              return "-";
    if (perComp("Hvap") || perComp("h_ig"))               return "J/mol";
    if (perComp("s_ig") || perComp("Cp_liquid"))          return "J/(mol*K)";
    if (k == "MW" || perComp("MW"))                       return "kg/kmol";
    if (k == "rho_liquid_kernel")                         return "kg/m3";
    if (perComp("rho_liquid"))                            return "kg/m3";
    if (k == "T" || k == "T_bubble")                      return "K";
    if (k == "P")                                         return "Pa";
    if (k == "P_bubble")                                  return "Pa";
    if (perComp("y_eqT"))                                 return "-";
    if (k == "H_ig" || k == "H_R" || k == "H_real")       return "J/mol";
    if (k == "S_ig" || k == "S_R" || k == "S_real" || k == "Cp_ig")
                                                          return "J/(mol*K)";
    if (k == "Z" || k == "Z_vapour" || k == "Z_liquid" || k == "gamma" || k == "liquid_stable") return "-";
    if (k.compare(0, 6, "Gamma_") == 0)                   return "-";
    if (k == "v_molar" || k == "molarVolume")             return "m3/mol";
    if (k == "viscosity" || k == "viscosity_gas" || k == "mu"
        || k == "viscosity_liquid" || k == "mu_L")        return "Pa*s";
    if (k == "thermal_conductivity" || k == "thermalConductivity"
        || k == "k_gas" || k == "k" || k == "thermal_conductivity_liquid"
        || k == "k_liquid" || k == "k_L")                 return "W/(m*K)";
    if (k == "diffusivity" || k == "D_gas" || k == "D"
        || k == "diffusivity_liquid" || k == "D_liquid" || k == "D_L"
        || k == "D_L_effective" || k == "diffusivity_liquid_effective"
        || k.compare(0, 14, "D_L_effective_") == 0 || k.compare(0, 14, "D_G_effective_") == 0 || k.compare(0, 7, "D_L_MS_") == 0
        || k.compare(0, 9, "D_L_Fick_") == 0
        || k.compare(0, 8, "D_L_inf_") == 0)                  return "m2/s";
    if (k == "surface_tension" || k == "surfaceTension" || k == "sigma")
                                                          return "N/m";
    return {};
}

} // namespace propertyOps
} // namespace Choupo
