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

#include "propertyOps/TransportKeys.H"

#include "core/PropertySourceLog.H"
#include "core/TransportGroups.H"
#include "propertyOps/PropertyEvaluator.H"
#include "thermo/Dimensionless.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/phase/PurePhase.H"
#include "thermo/pureFluid/PureFluidModel.H"

#include <functional>
#include <iostream>
#include <set>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {
namespace propertyOps {
namespace transportKeys {

namespace {

enum class Group { none, nu, alpha, Pr, Sc, Le, rho, cp, Re, PeHeat, PeMass };

struct Key
{
    Group       group = Group::none;
    Phase       phase = Phase::none;
    std::string pair;        // what follows the prefix of a per-component key
};

Key parse(const std::string& k)
{
    struct Fixed { const char* word; Group g; Phase p; };
    static const Fixed fixed[] = {
        { "kinematic_viscosity_liquid", Group::nu,     Phase::liquid },
        { "nu_L",                       Group::nu,     Phase::liquid },
        { "thermal_diffusivity_liquid", Group::alpha,  Phase::liquid },
        { "alpha_L",                    Group::alpha,  Phase::liquid },
        { "Pr_liquid",                  Group::Pr,     Phase::liquid },
        { "cp_mass_liquid",             Group::cp,     Phase::liquid },
        { "Re_liquid",                  Group::Re,     Phase::liquid },
        { "Pe_heat_liquid",             Group::PeHeat, Phase::liquid },
        { "kinematic_viscosity",        Group::nu,     Phase::vapour },
        { "nu",                         Group::nu,     Phase::vapour },
        { "thermal_diffusivity",        Group::alpha,  Phase::vapour },
        { "alpha",                      Group::alpha,  Phase::vapour },
        { "Pr",                         Group::Pr,     Phase::vapour },
        { "rho_vapour",                 Group::rho,    Phase::vapour },
        { "cp_mass_vapour",             Group::cp,     Phase::vapour },
        { "Re",                         Group::Re,     Phase::vapour },
        { "Pe_heat",                    Group::PeHeat, Phase::vapour } };
    for (const auto& f : fixed)
        if (k == f.word) return { f.g, f.p, "" };
    static const Fixed prefixed[] = {
        { "Sc_liquid_",      Group::Sc,     Phase::liquid },
        { "Le_liquid_",      Group::Le,     Phase::liquid },
        { "Pe_mass_liquid_", Group::PeMass, Phase::liquid },
        { "Sc_gas_",         Group::Sc,     Phase::vapour },
        { "Le_gas_",         Group::Le,     Phase::vapour },
        { "Pe_mass_gas_",    Group::PeMass, Phase::vapour } };
    for (const auto& f : prefixed)
        if (k.rfind(f.word, 0) == 0) return { f.g, f.p, k.substr(std::string(f.word).size()) };
    return {};
}

struct Input
{
    const char* symbol;
    const char* name;
    const char* unit;
    scalar      value = 0.0;
    std::string source;
};

//  One state of one phase, and the inputs a group asks of it.
class State
{
public:
    State(const std::string& key, const Key& k, const ThermoPackage& th, scalar T,
          scalar P, const sVector& z)
        : key_(key), k_(k), th_(th), T_(T), P_(P), z_(z) {}

    scalar rho() { return take({ "rho", "density", "kg/m3", 0, "" }, [&](Input& r) {
        if (liquid()) return door(liquidProperty::Property::density, r);
        r.source = pure() ? "the formulation " + pure()->densityFormulation()
                          : "the equation of state " + th_.eos().modelName();
        return th_.density(T_, P_, z_, DensityPhase::Vapour); }); }

    scalar mu() { return take({ "mu", "viscosity", "Pa s", 0, "" }, [&](Input& r) {
        if (liquid()) return door(liquidProperty::Property::viscosity, r);
        r.source = pure() ? "the formulation " + pure()->viscosityFormulation()
                          : model("viscosity");
        return th_.viscosityGas(T_, P_, z_); }); }

    scalar k() { return take({ "k", "thermal conductivity", "W/(m K)", 0, "" }, [&](Input& r) {
        if (liquid()) return door(liquidProperty::Property::thermalConductivity, r);
        r.source = pure() ? "the formulation " + pure()->conductivityFormulation()
                          : model("thermalConductivity");
        return th_.thermalConductivityGas(T_, P_, z_); }); }

    scalar cp() { return take({ "cp", "heat capacity per mass", "J/(kg K)", 0, "" }, [&](Input& r) {
        return cpMolar(r) / meanMolarMass(); }); }

    scalar D() { return take({ "D", "diffusivity", "m2/s", 0, "" }, [&](Input& r) {
        if (!liquid())
        {
            r.source = model("diffusivity") + ", the effective value of " + k_.pair
                     + " in the mixture (`D_G_effective_" + k_.pair + "`)";
            return evaluateProperty("D_G_effective_" + k_.pair, th_, T_, P_, z_);
        }
        std::size_t s = 0, v = 0;
        solutePair(s, v);
        const auto d = liquidProperty::soluteDiffusivity(th_, T_, s, v);
        r.source = d.label;
        return d.value; }); }

    //  The group, printed once for each composition and set of sources.
    scalar say(const char* formula, scalar v) const
    {
        const std::string unit = unitOf(key_);
        std::ostringstream id, m;
        id << PropertySourceLog::instance().generation() << '|' << key_;
        for (const auto& i : in_) id << '|' << i.source;
        m << "[transport key] " << key_ << " = " << formula << " = " << v
          << (unit == "-" ? "" : " " + unit) << "   at T = " << T_ << " K, P = " << P_ << " Pa,";
        for (std::size_t i = 0; i < z_.size(); ++i)
            if (z_[i] > 0.0)
            {
                m << ' ' << th_.comp(i).name() << ' ' << z_[i];
                id << '|' << th_.comp(i).name();
            }
        m << '\n';
        for (const auto& i : in_)
            m << "    " << i.symbol << " = " << i.value << ' ' << i.unit << "   " << i.source << '\n';
        static std::set<std::string> said;
        if (said.insert(id.str()).second) std::cout << m.str();
        return v;
    }

private:
    bool liquid() const { return k_.phase == Phase::liquid; }

    //  The formulation of a phase pure in a `pureFluids {}` component, or null.
    const PureFluidModel* pure() const
    {
        for (std::size_t i = 0; i < z_.size(); ++i)
            if (const PureFluidModel* m = th_.pureFluidModel(i))
                if (ThermoPackage::isEffectivelyPure(z_, i)) return m;
        return nullptr;
    }

    std::string model(const char* property) const
    {
        const auto m = th_.transportMethodInfo(property);
        return "the package's vapour model " + (m.model.empty() ? std::string("(none)") : m.model);
    }

    scalar door(liquidProperty::Property p, Input& r) const
    {
        const auto v = liquidProperty::evaluate(th_, p, T_, P_, z_);
        r.source = v.label;
        return v.value;
    }

    scalar meanMolarMass() const                              // kg/mol
    {
        scalar M = 0.0;
        for (std::size_t i = 0; i < z_.size(); ++i)
            if (z_[i] > 0.0) M += z_[i] * th_.comp(i).MW();
        return M / 1000.0;
    }

    scalar cpMolar(Input& r) const                            // J/(mol K)
    {
        if (const PureFluidModel* m = pure())
        {
            r.source = "the formulation " + m->type() + " at the "
                     + (liquid() ? "liquid" : "vapour") + " state";
            return m->cp_molar(T_, pureFluidPhaseState(*m, T_, P_, liquid()).pEval);
        }
        if (liquid())
        {
            r.source = "the records' liquid heat capacity at T, the mole-fraction mean (no excess term)";
            scalar cp = 0.0;
            for (std::size_t i = 0; i < z_.size(); ++i)
                if (z_[i] > 0.0) cp += z_[i] * th_.purePhase(i, "liquid").cp(T_, P_);
            return cp;
        }
        auto residual = [&](scalar T)
        { return th_.eos().H_residual(T, P_, z_) + th_.associationResidualTotal(T, P_, z_, true); };
        const scalar h = 1.0e-4 * T_;
        const scalar up = residual(T_ + h), dn = residual(T_ - h);
        const bool ideal = (up == 0.0 && dn == 0.0);
        r.source = std::string("the records' ideal-gas heat capacity at T, the mole-fraction mean")
                 + (ideal ? "" : ", plus d(H_residual)/dT of " + th_.eos().modelName()
                                 + " by a central difference of 1e-4 T");
        return th_.Cp_ig(T_, z_) + (ideal ? 0.0 : (up - dn) / (2.0 * h));
    }

    void solutePair(std::size_t& s, std::size_t& v) const
    {
        bool found = false;
        for (std::size_t i = 0; i < th_.n() && !found; ++i)
            for (std::size_t j = 0; j < th_.n() && !found; ++j)
                if (i != j && k_.pair == th_.comp(i).name() + "_in_" + th_.comp(j).name())
                { s = i; v = j; found = true; }
        if (!found)
            throw std::runtime_error("write <solute>_in_<solvent>, two different components of the"
                                     " package; got '" + k_.pair + "'");
        for (std::size_t i = 0; i < z_.size(); ++i)
            if (z_[i] > 0.0 ? (i != s && i != v) : i == v)
                throw std::runtime_error("the value is " + th_.comp(s).name() + " at infinite dilution in "
                    + th_.comp(v).name() + ", so the liquid is that solvent with at most that solute in it; "
                    + (i == v ? "the composition holds no " : "the composition also holds ") + th_.comp(i).name());
    }

    scalar take(Input r, const std::function<scalar(Input&)>& f)
    {
        const std::string head = "property '" + key_ + "' needs the " + (liquid() ? "liquid's " : "vapour's ")
                               + r.name + ", which is refused: ";
        try { r.value = f(r); }
        catch (const PropertyDomainError& e)
        { throw PropertyDomainError(e.kind, head + e.what(), e.remedy); }
        catch (const std::exception& e) { throw std::runtime_error(head + e.what()); }
        if (!(r.value > 0.0))
            throw std::runtime_error(head + "the value is " + std::to_string(r.value) + ", not a positive number");
        in_.push_back(r);
        return r.value;
    }

    std::string          key_;
    Key                  k_;
    const ThermoPackage& th_;
    scalar               T_, P_;
    const sVector&       z_;
    std::vector<Input>   in_;
};

} // namespace

Phase phaseOf(const std::string& key) { return parse(key).phase; }

bool readsScales(const std::string& key)
{
    const Group g = parse(key).group;
    return g == Group::Re || g == Group::PeHeat || g == Group::PeMass;
}

std::string unitOf(const std::string& key)
{
    switch (parse(key).group)
    {
        case Group::none:                    return "";
        case Group::nu: case Group::alpha:   return "m2/s";
        case Group::rho:                     return "kg/m3";
        case Group::cp:                      return "J/(kg*K)";
        default:                             return "-";
    }
}

scalar value(const std::string& key, const ThermoPackage& thermo, scalar T,
             scalar P, const sVector& z, const Scales& L)
{
    const Key k = parse(key);
    if (readsScales(key) && !L.declared)
        throw std::runtime_error("property '" + key + "' compares the fluid with a flow: declare the flow's"
            " two scales in the operation, `scales { velocity <u> m/s; length <L> m; }`.");
    State s(key, k, thermo, T, P, z);
    auto alphaOf = [&] { const scalar lam = s.k(), r = s.rho(), c = s.cp();
                         return dimensionless::thermalDiffusivity(lam, r, c); };
    auto flow = [&](const char* f)
    {   std::ostringstream m; m << f << " (u = " << L.velocity << " m/s, L = " << L.length << " m)"; return m.str(); };
    switch (k.group)
    {
        case Group::rho: return s.say("rho", s.rho());
        case Group::cp:  return s.say("cp",  s.cp());
        case Group::nu:
        { const scalar mu = s.mu(), rho = s.rho();
          return s.say("mu / rho", dimensionless::kinematicViscosity(mu, rho)); }
        case Group::alpha:
            return s.say("k / (rho cp)", alphaOf());
        case Group::Pr:
        { const scalar cp = s.cp(), mu = s.mu(), lam = s.k();
          return s.say("cp mu / k", dimensionless::prandtl(cp, mu, lam)); }
        case Group::Sc:
        { const scalar mu = s.mu(), rho = s.rho(), D = s.D();
          return s.say("mu / (rho D)", dimensionless::schmidt(mu, rho, D)); }
        case Group::Le:
        { const scalar a = alphaOf(), D = s.D();
          return s.say("k / (rho cp D)", dimensionless::lewis(a, D)); }
        case Group::Re:
        { const scalar rho = s.rho(), mu = s.mu();
          return s.say(flow("rho u L / mu").c_str(), dimensionless::reynolds(rho, L.velocity, L.length, mu)); }
        case Group::PeHeat:
          return s.say(flow("u L rho cp / k").c_str(), dimensionless::peclet(L.velocity, L.length, alphaOf()));
        case Group::PeMass:
          return s.say(flow("u L / D").c_str(), dimensionless::peclet(L.velocity, L.length, s.D()));
        case Group::none: break;
    }
    throw std::runtime_error("property '" + key + "' is not a transport group");
}

} // namespace transportKeys
} // namespace propertyOps
} // namespace Choupo
