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
    Choupo::ActivityModel

Description
    Abstract base for liquid-phase activity-coefficient models γ_i(T, x).
    Built-in models (Ideal, NRTL, Wilson, UNIQUAC) register themselves
    through `ActivityModel::registerModel(name, factory)`.

        activityModel
        {
            model           ideal;     // or NRTL, Wilson,...
            // model-specific entries...
        }
\*---------------------------------------------------------------------------*/

#pragma once

#include <cmath>
#include <cstdlib>
#include <iostream>

#include "core/Dictionary.H"
#include "core/Interval.H"
#include "core/ThermoResolution.H"
#include "thermo/RecordLaws.H"
#include "core/Types.H"

#include <functional>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {

class Component;
class ElectrolyteModel;
class HenryMixedSolventActivity;

class ActivityModel
{
public:
    virtual ~ActivityModel() = default;

    // Number of components the model is configured for.
    virtual std::size_t n() const = 0;

    // Activity coefficients γ_i for all components at (T, x).
    virtual sVector gamma(scalar T_K, const sVector& x) const = 0;

    virtual const std::string& modelName() const = 0;

    // ---- Excess enthalpy: the MOLECULAR twin of the electrolyte L_phi ------
    // (docs/electrolyte-enthalpy-spec.md sec.8b).  For a molecular mixture the
    // SYMMETRIC frame is correct (pure-liquid references exist):
    //     G^E/RT = Sum_i x_i ln gamma_i,    H^E = -R T^2 d(G^E/RT)/dT
    // The default computes it by central FD on the model's OWN gamma(T,x) --
    // one identity for the whole family (NRTL tau(T), Wilson, UNIFAC psi(T)
    // all carry T-dependence).  CAVEAT, the same as the electrolyte arc: a
    // VLE-only fit's T-slope gives *an* H^E, not the measured one --
    // consistency is not correctness.  So it is GATED: calorimetricFit()
    // defaults false and flips only when EVERY pair among the present
    // components was regressed against measured heats of mixing (per-pair
    // `calorimetricFit true;` in the pair dict).  Until then H_liquid_formation
    // keeps ideal mixing and the omission stays announced.
    virtual bool calorimetricFit() const { return false; }
    virtual scalar excessEnthalpy(scalar T_K, const sVector& x) const
    {
        const scalar h = 0.05;                      // K, central difference
        auto gexRT = [&](scalar T) -> scalar
        {
            const sVector g = gamma(T, x);
            scalar s = 0.0;
            for (std::size_t i = 0; i < x.size(); ++i)
                if (x[i] > 0.0 && g[i] > 0.0) s += x[i] * std::log(g[i]);
            return s;
        };
        const scalar d = (gexRT(T_K + h) - gexRT(T_K - h)) / (2.0 * h);
        return -8.314462618 * T_K * T_K * d;        // J/mol
    }

    // ---- Derivatives of ln gamma (C545): the model supplies them -----------
    // A Newton solver (the column MESH, the flash, a stability test) needs
    // d ln gamma_i / d x_j and d ln gamma_i / dT.  Finite differences taken
    // OUTSIDE the model re-evaluate the whole package per column; the model
    // knows its own formula and can differentiate it.
    //
    //   dlng_dn[i*n + k] = M_ik = N d ln gamma_i / d n_k   (N = total moles,
    //     n_k the mole numbers, x = n/N; M depends on x only).  This is the
    //     MOLE-NUMBER form, the one every model satisfies exactly, whether or
    //     not its formula happens to be homogeneous of degree 0 in x (UNIQUAC's
    //     and Wilson's are not, so unconstrained x-partials of their formulas
    //     break Gibbs-Duhem by a constant):
    //         sum_i x_i M_ik = 0                     (Gibbs-Duhem),
    //         M_ik = M_ki                              (G^E is a state function),
    //         sum_k x_k M_ik = 0                     (Euler, degree 0 in n).
    //     CONVERSIONS.  Along a composition change with sum d = 0 (x stays on
    //     the simplex) d ln gamma_i = sum_k M_ik d_k.  Independent x_1..x_{n-1}
    //     with x_n = 1 - sum: the constrained derivative is M_ik - M_in.  The
    //     derivative with respect to n_k at fixed other n_j is M_ik / N.
    //     For a model whose ln gamma is degree 0 in x, M_ik equals the plain
    //     partial d ln gamma_i / d x_k.
    //   dlng_dT[i] = d ln gamma_i / dT  at fixed x.
    //
    // DEFAULT: central finite differences of gamma(T, x) inside the model, PERTURBING
    // MOLE NUMBERS (n_k + h, the composition renormalised; one-sided where x_k is
    // at or near zero), announced ONCE per run per
    // model as "finite-difference derivatives for <model>"; every model keeps
    // working.  NRTL overrides it analytically.  hasAnalyticDerivatives()
    // says which one a caller gets.
    virtual bool hasAnalyticDerivatives() const { return false; }
    virtual void lnGammaDerivatives(scalar T_K, const sVector& x,
                                    sVector& dlng_dn, sVector& dlng_dT) const;

    // ---- Interval enclosure of ln gamma (C550 S2b1): OPTIONAL ----------------
    // The stability certificate (solver/StabilityCertificate.H; Theory Guide
    // sec:stability-certificate) bounds the tangent-plane distance over a BOX
    // of compositions, so it needs ln gamma_i enclosed over a box, not at a
    // point.  A model that can enclose its own formula overrides both methods
    // below; one that cannot keeps the defaults and the certifier answers
    // "not certifiable" with the reason this model gives, by name.
    //
    //   notCertifiableReason()  "" when lnGammaInterval is implemented for
    //     the model AS CONFIGURED; otherwise the sentence the certifier prints.
    //   lnGammaInterval(T, x, lnGamma, excessPart)
    //     x[i] is an interval of the mole fraction of i (0 <= lo <= hi; a
    //     degenerate interval is a point).  On return, for EVERY composition
    //     in the box that lies on the simplex:
    //       lnGamma[i]     contains ln gamma_i;
    //       excessPart[i]  contains e_i, where g^E/RT = sum_i x_i e_i.
    //     e_i = ln gamma_i always qualifies; a model returns something tighter
    //     when its g^E has such a form (NRTL: e_i = N_i/D_i).
    virtual std::string notCertifiableReason() const
    {
        return "activity model '" + modelName()
             + "' has no interval enclosure of ln gamma";
    }
    virtual void lnGammaInterval(scalar /*T_K*/, const std::vector<Interval>& /*x*/,
                                 std::vector<Interval>& /*lnGamma*/,
                                 std::vector<Interval>& /*excessPart*/) const
    {
        throw std::runtime_error("ActivityModel::lnGammaInterval: "
                                 + notCertifiableReason());
    }

    // Minimum-parameter-set MANIFEST (validation boundary, NOT the hot path):
    // per-component property keys this model needs.  Default none.  (NRTL/Wilson/
    // UNIFAC requirements are PAIR/GROUP-level, not per-component scalars, so they
    // stay {} here — pair/group coverage is audited separately.)  See PackageAudit.H.
    virtual std::vector<std::string> requiredComponentProperties() const
    {
        return {};
    }

    // Composition-over-MI accessor (Workstream A2): an electrolyte activity model
    // exposes its ElectrolyteModel engine (the molality+charge surface) here;
    // molecular models return nullptr.  ThermoPackage reaches the engine through
    // THIS -- never an RTTI dynamic_cast.
    virtual const ElectrolyteModel* asElectrolyte() const { return nullptr; }

    //  The Henry-aware decorator of a `solutes` group inside a gammaPhi /
    //  gammaGamma liquid (C729 S2, HenryMixedSolventActivity.H) answers
    //  itself; every other model answers nullptr.  Same door as above: the
    //  package and the liquid phase reach the group through THIS, never RTTI.
    virtual const HenryMixedSolventActivity* asHenryMixedSolvent() const
    { return nullptr; }

    //  THE PAIRS THIS MODEL HOLDS (C398 review row CV-01): each binary pair the
    //  model resolved while it was built, with where it came from -- kept BY
    //  THE MODEL, so the resolved view of a package lists its own pairs and
    //  never the process-wide resolution log filtered by names (which printed
    //  another package's pair as this one's).  A model with no binary pairs
    //  (ideal, UNIFAC, the electrolyte engines) holds none.
    const std::vector<PairResolution>& resolvedPairs() const { return pairs_; }

protected:
    //  Record a pair: kept by the model AND written to the run's log (the
    //  result's thermoResolution block reads the log).
    void recordPair(PairResolution r)
    {
        //  The pair describes itself at its package's assembly
        //  (ThermoPackage::traceSelf, review CV-26), with the final identity.
        pairs_.push_back(r);
        ThermoResolutionLog::instance().add(std::move(r));
    }

private:
    std::vector<PairResolution> pairs_;

public:

    using Factory = std::function<std::unique_ptr<ActivityModel>(const DictPtr&, const std::vector<Component>&)>;

    static void registerModel(const std::string& name, Factory f);
    static std::unique_ptr<ActivityModel> New(const DictPtr& dict,
        const std::vector<Component>& components);

    static void registerBuiltins();

    //  THE UNIT OF A PAIR PARAMETER, as the MODEL declares it (DEV.md 4c
    //  C172).  Each model that reads pair parameters declares the unit of
    //  each key beside its own formula (e.g. NRTL::pairParameterUnits) and
    //  registerBuiltins registers that table under the model's name, next to
    //  its factory.  Returns "" for a model or a key that declares no unit:
    //  a caller publishes nothing then, never a unit guessed from the key.
    static void registerPairParameterUnits(
        const std::string& model,
        const std::map<std::string, std::string>& units);
    static std::string pairParameterUnit(const std::string& model,
                                         const std::string& key);

private:
    static std::map<std::string, Factory>& registry();
    static std::map<std::string, std::map<std::string, std::string>>& pairUnits();
};

} // namespace Choupo
