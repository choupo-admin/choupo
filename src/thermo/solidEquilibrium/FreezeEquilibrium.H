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


/*---------------------------------------------------------------------------*\
Class
    Choupo::FreezeEquilibrium

Description
    The ONE equilibrium of a freezing aqueous solution: ice and the admitted
    solids in contact with a liquid whose water activity is solved on the
    outer unknown ln W (kg of liquid water per kg of feed water), by Brent's
    method seeded from the previous temperature, the bracket stepping down in
    ln W and the step halving when the inner speciation fails.  Moved
    unchanged out of the freezePath property operation so that a flowsheet
    unit prices the same ice and the same brine with the same routine.

    The ice law is the caller's: IceLawProvider takes the CALLER's water
    component (the package's, in a unit; the record's, in the operation).

    Guards (a) (invariant point) and (b) (hydrate water not rising with W)
    live here; the T-march, the fractional bookkeeping, guards (c) (d) and
    the output stay with the caller.

SourceFiles
    FreezeEquilibrium.cpp
\*---------------------------------------------------------------------------*/

#ifndef Choupo_FreezeEquilibrium_H
#define Choupo_FreezeEquilibrium_H

#include "thermo/Component.H"
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/phase/SolidPhase.H"

#include <functional>
#include <map>
#include <string>
#include <vector>

namespace Choupo {

//  ln a_w of the ice-liquid equilibrium, from SolidPhase on the caller's water.
class IceLawProvider
{
public:
    //  names/comps are the caller's component list (BORROWED, must outlive
    //  the provider); `water` is the one named "water" in it.
    IceLawProvider(const std::vector<std::string>& names,
                   const std::vector<Component>& comps);
    double lnAwIce(double T, double P = 101325.0) const;
    double MW_kg_per_mol() const { return Mw_; }

private:
    const std::vector<Component>& comps_;
    std::size_t iw_;
    SolidPhase ice_;
    double Mw_;
};

//  The state of one inner solve or one freeze point.
struct FreezeState
{
    electrolyte::SpeciationResult res;
    std::map<std::string, double> formed;   // mol / kg liquid water
    double hyd = 0.0;                       // kg hydrate water
    double lnr = 0.0;                       // ln a_w - ln a_w,ice
    double W = 0.0;                         // kg liquid water
    bool   iceNow = false;
    bool   invariant = false;               // guard (a) fired
    double Te = 0.0;                        // invariant-point T when it did
};

class FreezeEquilibrium
{
public:
    //  base: the analysis (totals in mol/kg feed water); who: the caller's
    //  name for error messages.
    FreezeEquilibrium(const electrolyte::SpeciationSolver& solver,
                      const electrolyte::SpeciationInput& base,
                      const std::vector<std::string>& admitted,
                      const std::map<std::string, double>& nuW,
                      const IceLawProvider& ice, std::string who,
                      double W0 = 1.0);

    //  One inner solve at (N [mol], W [kg], T).
    FreezeState inner(const std::map<SpeciesId, double>& N,
                      double W, double T) const;

    //  The ice-free liquid water of the system (Wsys kg of water in all).
    FreezeState noIce(const std::map<SpeciesId, double>& N,
                      double Wsys, double T) const;

    //  Guard (b).
    void guardB(const std::map<SpeciesId, double>& N, double W,
                double T, const FreezeState& at) const;

    //  The liquidus: T between Tlo (ice present) and Thi (ice-free).
    double iceOnset(const std::map<SpeciesId, double>& N,
                    double Wsys, double Tlo, double Thi) const;

    //  The invariant point: bisect T in [Tlo, Thi] at fixed liquid water Ws.
    double invariantT(const std::map<SpeciesId, double>& N,
                      double Ws, double Tlo, double Thi) const;

    //  One freeze point.  Tlast is the previous grid temperature (bracket
    //  for the invariant point), Wseed the previous liquid water.
    //  afterIceFree, if given, is called with the ice-free state once iceNow
    //  is known (the caller's liquidus bisection).  When guard (a) fires the
    //  returned state has invariant = true and Te set; its res/formed are the
    //  last bracket point's.
    FreezeState freezeAt(const std::map<SpeciesId, double>& N,
                         double Wsys, double T, double Tlast, double Wseed,
                         const std::function<void(const FreezeState&)>&
                             afterIceFree = nullptr) const;

    //  Master stoichiometry of each solid met so far (mineral -> masterNu).
    const std::map<std::string,
                   std::vector<std::pair<std::string, double>>>&
        sinkNu() const { return sinkNu_; }

private:
    const electrolyte::SpeciationSolver& solver_;
    const electrolyte::SpeciationInput& base_;
    const std::vector<std::string>& admitted_;
    mutable std::map<std::string, double> nuW_;
    const IceLawProvider& ice_;
    std::string who_;
    double W0_;
    mutable std::map<std::string,
                     std::vector<std::pair<std::string, double>>> sinkNu_;
};

} // namespace Choupo

#endif
