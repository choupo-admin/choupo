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
    Choupo::packed::SpeciatedBulkInterface  (see InterfaceModel.H)
\*---------------------------------------------------------------------------*/

#include "InterfaceModel.H"
#include "ReactiveFilmInterface.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/ReactiveVLE.H"

#include <cmath>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace packed {

namespace {

//  Element counts of the species the NH3-water network can carry, for the
//  per-cell element closure (N, H, O).  A species with molality and no row
//  here is refused by name: the closure is a gate, never a guess.
const std::map<std::string, std::map<char, int>>& elementTable()
{
    static const std::map<std::string, std::map<char, int>> t = {
        { "NH3",   { { 'N', 1 }, { 'H', 3 } } },
        { "NH3aq", { { 'N', 1 }, { 'H', 3 } } },
        { "NH4",  { { 'N', 1 }, { 'H', 4 } } },
        { "OH",   { { 'O', 1 }, { 'H', 1 } } },
        { "H",    { { 'H', 1 } } },
        { "Cl",   { } },
        { "Na",   { } },
    };
    return t;
}

constexpr scalar kAtm = 101325.0;     // Pa per atm: a = K p[atm]
constexpr scalar kXFloor = 1.0e-7;    // the secant's reference mole fraction at an empty liquid

} // namespace

InterfaceKind interfaceKindFromWord(const std::string& word, const std::string& who)
{
    if (word == "molecularHenry") return InterfaceKind::MolecularHenry;
    if (word == "speciatedBulk")  return InterfaceKind::SpeciatedBulk;
    if (word == "reactiveFilm")   return InterfaceKind::ReactiveFilm;
    throw std::runtime_error(who + "`interface` is `molecularHenry` (the default),"
        " `speciatedBulk` or `reactiveFilm`; read '" + word + "'.");
}

SpeciatedBulkInterface::SpeciatedBulkInterface(const ThermoPackage& thermo, std::size_t solute,
                                               std::size_t solvent, const std::string& who)
    : thermo_(thermo), solute_(solute), solvent_(solvent), who_(who)
{
    if (!thermo.hasReactiveEquilibrium())
        throw std::runtime_error(who + "`interface speciatedBulk;` needs a reactive package"
            " (`formulation electrolyteGammaPhi;` with the network of the solute); this package"
            " declares none.  The molecular absorber is `interface molecularHenry;`.");
    const auto ve = thermo.volatileEquilibrium(solute, 298.15);
    if (!ve)
        throw std::runtime_error(who + "`interface speciatedBulk;`: '" + thermo.comp(solute).name()
            + "' is not a declared volatile of the reactive package (`volatiles ( .. );`), so it"
            " has no gas-liquid record to price p* from.");
    dissolved_ = ve->dissolvedSpecies;
}

SpeciatedFilmState SpeciatedBulkInterface::evaluate(scalar T, const sVector& xl,
                                                    const SpeciatedFilmState* seed,
                                                    const std::string& where) const
{
    SpeciatedFilmState st;
    const std::size_t n = thermo_.n();
    sVector nApp = xl;
    const scalar xv = std::max(xl[solute_], kXFloor);
    nApp[solute_] = xv;      // floored: the secant's reference at an empty liquid
    st.xApparent = xv;
    const scalar kgw = nApp[solvent_] * thermo_.comp(solvent_).MW() * 1.0e-3;

    st.speciation = thermo_.speciateReactivePlain(T, nApp,
        (seed && seed->valid) ? &seed->speciation : nullptr);
    ++speciations_;
    const auto& r = st.speciation;
    if (r.activityBeyondDomain)
        throw std::runtime_error(who_ + "`interface speciatedBulk;` refused at " + where
            + ": the ionic strength I = " + std::to_string(r.I) + " mol/kg lies beyond the"
            " activity model's declared domain (" + r.activityDomainNote + ").  The film's"
            " free-species activity would be an extrapolation; use `ionic pitzerHMW` or a"
            " dilute liquid.");
    st.I = r.I; st.pH = r.pH; st.chargeResidual = r.chargeResidual;

    const auto ve = thermo_.volatileEquilibrium(solute_, T);
    st.K = std::pow(10.0, ve->log10K);
    bool found = false;
    for (const auto& row : r.rows)
        if (row.name == dissolved_) { st.mFree = row.molality; st.gammaFree = row.gamma;
                                      st.aFree = row.activity; found = true; }
    if (!found)
        throw std::runtime_error(who_ + "the speciation of the liquid has no row for the dissolved"
            " species '" + dissolved_ + "' of " + thermo_.comp(solute_).name() + ".");
    st.mApparent = nApp[solute_] / kgw;
    st.freeFraction = st.mFree / st.mApparent;
    st.pStar_Pa = kAtm * st.aFree / st.K;
    st.Hc = kAtm * st.gammaFree / st.K;

    //  A liquid with other apparent components (a base, a salt): the general closure over
    //  every element (ReactiveFilmInterface.H), the NH3-water table below otherwise.
    for (std::size_t i = 0; i < n; ++i)
        if (i != solute_ && i != solvent_ && xl[i] > 0.0)
        {
            const ElementClosure ec = speciationElementClosure(thermo_, r, nApp, solvent_, who_);
            st.closureN = ec.heavy; st.closureH = ec.H; st.closureElement = ec.heavyElement;
            st.valid = true;
            return st;
        }

    //  ELEMENT CLOSURE of the speciation against the apparent liquid (per kg water).
    //  N: the species carrying N against the apparent solute.  O fixes the water consumed
    //  (the solvent is the only O the network does not list); H then closes against it, and
    //  the difference is the charge residual by construction.
    scalar Nsp = 0.0, Hsp = 0.0, Osp = 0.0;
    for (const auto& row : r.rows)
    {
        if (!(row.molality > 0.0)) continue;
        const auto it = elementTable().find(row.name);
        if (it == elementTable().end())
            throw std::runtime_error(who_ + "the element closure has no formula for the species '"
                + row.name + "' (InterfaceModel.cpp elementTable); add it before using the species.");
        for (const auto& [e, c] : it->second)
        {
            if (e == 'N') Nsp += c * row.molality;
            else if (e == 'H') Hsp += c * row.molality;
            else if (e == 'O') Osp += c * row.molality;
        }
    }
    const scalar nw = nApp[solvent_] / kgw;                      // mol water / kg water (= 1/MW)
    const scalar Napp = nApp[solute_] / kgw;
    scalar Happ = 2.0 * nw + 3.0 * Napp;
    for (std::size_t i = 0; i < n; ++i)
        if (i != solute_ && i != solvent_ && xl[i] > 0.0)
            throw std::runtime_error(who_ + "the element closure is written for the solute and the"
                " solvent only; the liquid carries '" + thermo_.comp(i).name() + "'.");
    //  water consumed w from O: n_w - w + Osp = n_w  =>  w = Osp ; H: 2 (n_w - w) + Hsp = Happ
    const scalar wO = Osp;
    const scalar wH = (Hsp + 2.0 * nw - Happ) / 2.0;
    st.closureN = std::fabs(Nsp - Napp) / Napp;
    st.closureH = std::fabs(wH - wO) / Napp;
    st.valid = true;
    return st;
}

SpeciatedBulkInterface::Effective
SpeciatedBulkInterface::effective(const SpeciatedFilmState& st, scalar P, scalar kL,
                                  scalar rhoL, scalar wWater) const
{
    Effective e;
    e.rhoW = rhoL * wWater;
    e.m = st.pStar_Pa / (P * st.xApparent);
    //  m P kL rhoW / Hc is in mol/(m2 s) (Pa x m/s x kg/m3 / (Pa kg/mol)); the section kernel's kx is
    //  kmol/(m2 s) (PackedSection.H), hence the 1e-3.  Without it the liquid film resists 1000x too little.
    e.kx = 1.0e-3 * e.m * P * kL * e.rhoW / st.Hc;
    return e;
}

} // namespace packed
} // namespace Choupo
