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

#include "DeclaredSeparator.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <cmath>
#include <exception>
#include <iostream>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace
{
    std::string fmt(scalar v, int prec = 6)
    {
        std::ostringstream o;
        o.precision(prec);
        o << v;
        return o.str();
    }

    //  One declared removal per component of the package; the names the case
    //  left out are returned in `silent`, for the run to say.
    sVector readRemoval(const DictPtr& dict, const ThermoPackage& thermo,
                        const std::string& who, std::vector<std::string>& silent)
    {
        const std::string form = "        operation { removal { <component>"
            " <fraction between 0 and 1>; ... } }";
        if (!dict->found("operation") || !dict->subDict("operation")->found("removal"))
            throw std::runtime_error(who + ": no `removal {}` block.  This unit"
                " predicts nothing: it is told the fraction of each component"
                " that leaves with the removed stream.  REMEDY:\n" + form);
        const DictPtr op = dict->subDict("operation");
        for (const auto& key : op->keys())
            if (key != "removal")
                throw std::runtime_error(who + ": `operation { " + key + " ...; }`"
                    " is not read by this unit; it reads `removal {}` only (T and"
                    " P are the inlet's, and it has no hardware).  REMEDY: take"
                    " the key out, or change T or P in a unit of its own.");
        const DictPtr rem = op->subDict("removal");
        if (rem->keys().empty())
            throw std::runtime_error(who + ": `removal {}` names no component, so"
                " the unit would remove nothing.  REMEDY:\n" + form);

        sVector r(thermo.n(), 0.0);
        for (const auto& key : rem->keys())
        {
            bool known = true;
            try { (void)thermo.indexOf(key); }
            catch (const std::exception&) { known = false; }
            if (!known)
                throw std::runtime_error(who + ": `removal { " + key + " ...; }`"
                    " names no component of this case's package.  REMEDY: use a"
                    " name of `components ( ... )` in constant/thermoPhysPropDict.");
            const scalar f = rem->lookupScalar(key);
            if (!(f >= 0.0 && f <= 1.0))
                throw std::runtime_error(who + ": `removal { " + key + " "
                    + fmt(f) + "; }` is outside [0, 1].  It is the fraction of the"
                    " inlet's " + key + " that leaves with the removed stream;"
                    " a percentage is divided by 100.");
            r[thermo.indexOf(key)] = f;
        }
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (!rem->found(thermo.comp(i).name()))
                silent.push_back(thermo.comp(i).name());
        return r;
    }
}

int DeclaredSeparator::solve(const DictPtr& dict,
                             const ThermoPackage& thermo,
                             int verbosity)
{
    const std::size_t n = thermo.n();
    const std::string unitName = dict->name().empty() ? type() : dict->name();
    const std::string who = "declaredSeparator '" + unitName + "'";

    std::vector<std::string> outs;
    if (dict->found("outputs")) outs = dict->lookupWordList("outputs");
    if (outs.size() != 2)
        throw std::runtime_error(who + ": needs two outlets, `outputs ( <treated>"
            " <removed> );`, and the case gives " + std::to_string(outs.size())
            + ".  What is removed is matter: it leaves the unit in a stream with"
            " a name, or the mass balance shows it destroyed.");
    if (dict->found("solids"))
        throw std::runtime_error(who + ": the inlet carries solids, and `removal`"
            " is declared for the fluid's components.  REMEDY: separate the"
            " solids upstream (`gasSolidSplitter` states a solid recovery).");

    std::vector<std::string> silent;
    const sVector r = readRemoval(dict, thermo, who, silent);

    // ---- the inlet ---------------------------------------------------------
    const DictPtr feedDict = dict->subDict("feed");
    const scalar F = feedDict->lookupScalar("F");      // kmol/s
    const scalar T = feedDict->lookupScalar("T");      // K
    const scalar P = feedDict->lookupScalar("P");      // Pa
    const bool   pinned = feedDict->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
    sVector z(n, 0.0);
    {
        const DictPtr cd = dict->subDict("composition");
        scalar sum = 0.0;
        for (const auto& key : cd->keys())
        {
            z[thermo.indexOf(key)] = cd->lookupScalar(key);
            sum += cd->lookupScalar(key);
        }
        if (sum > 0.0) for (auto& v : z) v /= sum;
    }
    const scalar vfIn = (F > 0.0) ? flashState::resolvedInletVaporFraction(
        feedDict, T, P, z, thermo, who + " inlet") : 0.0;

    // ---- the split: one fraction per component -----------------------------
    //  removed = r n, treated = n - removed (not (1 - r) n): the two add to the
    //  inlet to the last bit of the subtraction.
    std::vector<sVector> flows(2, sVector(n, 0.0));     // kmol/s
    for (std::size_t i = 0; i < n; ++i)
    {
        flows[1][i] = r[i] * F * z[i];
        flows[0][i] = F * z[i] - flows[1][i];
    }

    //  Each outlet at the inlet's T and P.  A pinned inlet (a declared phase)
    //  hands its declaration on; any other outlet is its own equilibrium there,
    //  for its composition is not the inlet's.
    produced_.clear();
    for (std::size_t k = 0; k < 2; ++k)
    {
        ProcessStream s;
        s.name = outs[k];
        s.T = T;
        s.P = P;
        s.z.assign(n, 0.0);
        for (scalar v : flows[k]) s.F += v;
        if (s.F > 0.0)
        {
            for (std::size_t i = 0; i < n; ++i) s.z[i] = flows[k][i] / s.F;
            auto own = std::make_shared<Dictionary>(outs[k]);
            own->insert("vf", vfIn);
            if (pinned) own->insert("phasePinned", 1.0);
            s.vf = flashState::resolvedInletVaporFraction(
                own, T, P, s.z, thermo, who + " outlet '" + outs[k] + "'");
        }
        produced_.push_back(std::move(s));
    }

    // ---- the duty that holds both outlets at the inlet's T -----------------
    std::vector<std::string> notes;
    scalar      Q_kW = 0.0, H_scale = 0.0;
    std::string unpriced;
    try
    {
        for (const auto& s : produced_)
            if (s.F > 0.0)
                Q_kW += flashState::priceState(T, P, s.z, s.F, pinned, s.vf,
                    thermo, who + " outlet '" + s.name + "'", &notes);
        if (F > 0.0)
        {
            H_scale = flashState::priceState(T, P, z, F, pinned, vfIn,
                thermo, who + " inlet", &notes);
            Q_kW -= H_scale;
        }
        //  A difference of enthalpies below their own round-off is no heat.
        if (std::abs(Q_kW) <= 1.0e-12 * std::abs(H_scale)) Q_kW = 0.0;
    }
    catch (const std::exception& ex) { unpriced = ex.what(); }

    kpis_.clear();
    scalar kgIn = 0.0, kgOut = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        kgIn  += F * z[i] * thermo.comp(i).MW();
        kgOut += flows[1][i] * thermo.comp(i).MW();
        kpis_["removal_" + thermo.comp(i).name()] = r[i];
    }
    kpis_["removedMassFlow"] = kgOut;                    // kg/s
    if (kgIn > 0.0) kpis_["removedMassFraction"] = kgOut / kgIn;
    if (unpriced.empty())
    {
        kpis_["Q"]    = Q_kW * 1000.0;
        kpis_["Q_kW"] = Q_kW;
    }

    if (verbosity >= 1)
    {
        std::ostringstream o;
        o << "[declaredSeparator " << unitName << "]  the removal fractions are"
             " DECLARED by the case, not predicted\n"
             "    (no equipment, size or energy use is implied; nothing here"
             " shows that the separation can be done)\n";
        for (std::size_t i = 0; i < n; ++i)
            if (F * z[i] > 0.0 || r[i] > 0.0)
                o << "    " << thermo.comp(i).name() << ": " << fmt(100.0 * r[i])
                  << " % removed; in " << fmt(F * z[i] * 3600.0) << " = treated "
                  << fmt(flows[0][i] * 3600.0) << " + removed "
                  << fmt(flows[1][i] * 3600.0) << " kmol/h\n";
        if (!silent.empty())
        {
            o << "    not named in `removal`, so nothing of it is removed:";
            for (const auto& s : silent) o << " " << s;
            o << "\n";
        }
        o << "    both outlets keep the inlet's T " << fmt(T) << " K and P "
          << fmt(P * 1.0e-5) << " bar; ";
        if (unpriced.empty())
            o << "heat that holds them there " << fmt(Q_kW) << " kW (+ into the"
                 " unit)\n";
        else
            o << "their heat is NOT computed: " << unpriced << "\n";
        o << "    separating a mixture needs work, and none is declared here: the"
             " run's second-law\n    table marks this unit, and its entropy times"
             " T0 is the least power a real separation spends\n";
        for (const auto& nt : notes) o << "    note: " << nt << "\n";
        std::cout << o.str() << "\n";
    }
    return 0;
}

std::map<std::string, std::string> DeclaredSeparator::kpiUnits() const
{
    std::map<std::string, std::string> u = { {"removedMassFlow", "kg/s"},
        {"removedMassFraction", "-"}, {"Q", "W"}, {"Q_kW", "kW"} };
    for (const auto& [key, value] : kpis_)
    {
        (void)value;
        if (key.rfind("removal_", 0) == 0) u[key] = "-";
    }
    return u;
}

UnitAcceptance DeclaredSeparator::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.models.sentence =
        "every component of the one inlet, in any fluid phase, divided between "
        "two outlets by the fraction the case declares for it (none declared: "
        "all of it stays in the treated stream); the split is declared, never "
        "predicted, and both outlets keep the inlet's temperature and pressure";
    return a;
}

} // namespace Choupo
