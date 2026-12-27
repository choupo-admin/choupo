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
    Choupo::packed::ReactiveFilmInterface

Description
    THE ELECTROLYTE REACTIVE FILM IN THE PACKED ABSORBER (C715 slice E1b,
    design 7.3.1, 7.3.6, 7.3.7).  `interface reactiveFilm;` on the packed
    absorber: per cell, the BULK liquid is speciated at full chemical
    equilibrium on the package's reactive network (pH solved, as
    `speciatedBulk`), and the liquid film between the gas interface and that
    bulk is solved by solveElectrolyteFilm (ElectrolyteFilm.H) with the step
    CO2aq + OH- -> HCO3- KINETIC (KineticStep::co2Hydroxide) and every other
    formation at equilibrium.  It returns the gas solute's interface flux J0
    [mol/(m2 s)], the enhancement E = J0 / (kL (C_I - C_b)) and Ha.

    BOOKKEEPING (7.3.6).  The column's unknowns are APPARENT component flows,
    which are reaction invariants: every carbon that crosses the interface
    reaches the bulk in a steady film, so BOTH phases take W = A_k J0 and
    nothing else.  The bulk's SPECIATION changes (equilibrium), its apparent
    totals do not.  The per-cell check is the apparent element closure
    (C, Na, H, O ...) of the cell's flows, and of each bulk speciation
    against its apparent liquid.

    THE RATE CONSTANT, declared in the case (records come in slice E2):
        log10 k_f [m3/(kmol s)] = A - B / T + sum_ion b_ion I_ion
        I_ion = 0.5 c_ion z_ion^2  [kmol/m3]  at the cell's bulk speciation
    (Pohorecki and Moniuk 1988, eq 33-34).  An ion carrying more than 1e-3 of
    the bulk's ionic strength with no declared b_ion is refused by name.

    THE BULK HYPOTHESIS (7.3.1).  Each cell prints Ha = sqrt(k' D)/kL and
    Da_b = k' h_L / (kL a_e), k' = k_f c_OH,bulk.  When Ha < 3 AND Da_b < 10
    the reaction neither completes in the film nor keeps the holdup at
    equilibrium: the run REFUSES with both numbers (the bound 10 is a
    declared modelling bound).

    DIFFUSIVITIES.  The gas solute's species from the package's liquid door
    (liquidProperty::soluteDiffusivity, the case's declared value); every ion
    from its species record's D0 (ionD0) times the Stokes-Einstein factor of
    the door (ionDiffusivityFactor); a species with no D0 is refused by name.
    kg of water per m3 = rho_L (the solvent's, the dilute-liquid rule of the
    unit) x the water mass fraction of the apparent liquid: ONE value across
    the film (stated, ElectrolyteFilm.H).
\*---------------------------------------------------------------------------*/

#ifndef Choupo_PackedReactiveFilmInterface_H
#define Choupo_PackedReactiveFilmInterface_H

#include "core/Types.H"
#include "core/Dictionary.H"
#include "unitOperations/separation/packed/ElectrolyteFilm.H"
#include "unitOperations/separation/packed/FilmSpeciation.H"

#include <map>
#include <memory>
#include <string>

namespace Choupo {

class ThermoPackage;

namespace packed {

//  The apparent element closure of a speciation (mol per kg water): for each
//  element other than H and O, |sum species - sum apparent| / sum apparent;
//  O fixes the water consumed, then H closes against it (the residual is the
//  charge residual by construction).  Species names are read as formulas
//  (an `aq` suffix stripped); a name that does not parse is refused.
struct ElementClosure
{
    scalar heavy = 0.0;               // max over elements other than H, O
    std::string heavyElement;
    scalar H = 0.0;                   // per apparent heavy-atom total
    std::map<std::string, scalar> perElement;
};
ElementClosure speciationElementClosure(const ThermoPackage& thermo,
                                        const electrolyte::SpeciationResult& r,
                                        const sVector& nApp, std::size_t solvent,
                                        const std::string& who);

//  Kinetics of the film's step, read from the unit's `kinetics { }` block.
//  `model PohoreckiMoniuk1988;` with A, B, b declared in the case (CO2-NaOH);
//  or `record <name>;`, a `kind filmKinetics;` record of data/standards/assets/
//  or the case's constant/assets/ (C715 E4a: `model termolecularAmine;`, the
//  CO2-MEA law of Aboudheir et al. 2003, Aboudheir2003-CO2-MEA.dat).
struct FilmKinetics
{
    std::string model;                // PohoreckiMoniuk1988 | termolecularAmine
    scalar A = 0.0, B = 0.0;          // log10 k_inf = A - B/T, k in m3/(kmol s)
    std::map<std::string, scalar> b;  // m3/kmol per ion
    //  `kinetics { record <name>; }` reads the constants from a `kind filmKinetics;` record
    //  (data/standards/assets/ or the case's constant/assets/); `A`, `B`, `b` written beside a
    //  record are refused (one home).  Without `record` the three are the case's own.
    static FilmKinetics read(const Dictionary& d, const std::string& who);

    std::string recordName, recordPath;     // empty when the case declares the constants itself
    std::vector<std::string> statedB;       // ions whose b the CASE states beside the record
    std::string source;                     // the record's citation
    std::map<std::string, scalar> z;        // |valence| per ion (the record's)
    struct CheckRow { scalar k_kmol = 0.0; std::map<std::string, scalar> ions; };   // k in m3/(kmol s), c in kmol/m3
    scalar checkT = 0.0, checkTol = 0.0;
    std::vector<CheckRow> checks;
    //  k_OH, m3/(kmol s), eq (33)-(34) at T for ions in kmol/m3 (I_ion = c z^2 / 2)
    scalar kOH(scalar T, const std::map<std::string, scalar>& ions) const;
    //  The record's Table 5 rows, evaluated: one line per row and the AAD (empty without checks).
    std::string checkReport(scalar* aadPercent = nullptr) const;
    //  ---- termolecularAmine (Aboudheir et al. 2003 eq 41-43) -------------
    scalar aAmine = 0.0, eAmine = 0.0;   // k_RNH2 = a exp(-e/T), dm6/(mol2 s)
    scalar aWater = 0.0, eWater = 0.0;   // k_H2O
    scalar Tmin = 0.0, Tmax = 0.0;       // K, the data's window
    struct AmineCheckRow { scalar T = 0.0, kAmine = 0.0, kWater = 0.0; };
    std::vector<AmineCheckRow> identity, fitted;
    std::vector<scalar> uncT, uncAAD;    // Table 4's AAD % of k_app per T
    bool termolecular() const { return model == "termolecularAmine"; }
    //  m6/(mol2 s)
    scalar kAmine(scalar T) const;
    scalar kWater(scalar T) const;
    //  The AAD % of the record's nearest temperature row (the stated uncertainty).
    scalar uncertaintyPercent(scalar T) const;
    //  The check rows evaluated: identity (tolerance half the last digit)
    //  and fitted (deviation printed).  `worstIdentity` the largest
    //  |relative deviation| / tolerance of the identity rows.
    std::string amineCheckReport(scalar* worstIdentity = nullptr) const;
};

struct ReactiveCell
{
    electrolyte::SpeciationResult bulk;
    ElectrolyteFilmSolution film;
    scalar kf = 0.0;                  // m3/(mol s)
    scalar log10kRatio = 0.0;         // sum b I
    scalar kprime = 0.0, Ha = 0.0, Da_b = 0.0, E = 0.0, J0 = 0.0;
    scalar pStar_Pa = 0.0;            // the bulk's free-species p*
    scalar mFree = 0.0, I = 0.0, pH = 7.0;
    ElementClosure closure;
    bool warm = false, valid = false;
    bool extrapolated = false;        // T outside the kinetics record's window
    scalar Damine = 0.0;              // m2/s, termolecularAmine: the amine's D (MEA, MEAH+, MEACOO-)
    //  what turns a film node's molalities into the numbers the unit publishes (C677 S0b):
    //  c = m kgwPerM3, p* = pStarPerActivity a(dissolved gas), the film's D per species
    scalar kgwPerM3 = 0.0;            // kg water per m3 of liquid, one value across the film
    scalar pStarPerActivity = 0.0;    // Pa
    std::map<std::string, scalar> D;  // m2/s
};

class ReactiveFilmInterface
{
public:
    ReactiveFilmInterface(const ThermoPackage& thermo, std::size_t solute,
                          std::size_t solvent, FilmKinetics kin,
                          ElectrolyteFilmSettings settings, const std::string& who);
    ~ReactiveFilmInterface();

    //  Restrict the film's network on a reference equilibrium state (built
    //  from the liquid inlet with the solute at >= 0.01 mol/kg so the
    //  carbonate records are active).  Must precede evaluate.
    void restrictOn(scalar T, const sVector& nApp);

    struct CellInput
    {
        scalar T = 298.15;            // K, isothermal
        sVector xl;                   // apparent liquid mole fractions (package order)
        scalar ybar = 0.0;            // gas-solute mole fraction
        scalar cG = 0.0;              // kmol/m3 gas molar density
        scalar P = 0.0;               // Pa
        scalar kG = 0.0;              // m/s, drift included
        scalar kL = 0.0;              // m/s
        scalar ae = 0.0;              // m2/m3
        scalar hL = 0.0;              // m3/m3 holdup
        scalar rhoL = 0.0;            // kg/m3 (the solvent's)
        scalar DL = 0.0;              // m2/s, the gas solute in the liquid
    };
    //  `prev` (may be null): the cell's last answer, its film a warm start
    //  when k_f moved by less than 30 % (cold otherwise, and cold again if the
    //  warm Newton fails: ElectrolyteFilm.H KNOWN).
    ReactiveCell evaluate(const CellInput& in, const ReactiveCell* prev,
                          const std::string& where) const;

    long filmSolves() const { return filmSolves_; }
    long coldStarts() const { return coldStarts_; }
    long speciations() const { return speciations_; }
    const ElectrolyteFilmSettings& settings() const { return settings_; }
    const FilmKinetics& kinetics() const { return kin_; }
    //  The dissolved species of the gas solute (CO2aq).
    const std::string& dissolvedSpecies() const { return dissolved_; }
    //  The species the film holds kinetic, in step order (report).
    std::vector<std::string> heldSpecies() const;

    static constexpr scalar kHaBound  = 3.0;    // design 7.3.1
    static constexpr scalar kDaBound  = 10.0;   // design 7.3.1, a declared modelling bound

private:
    const ThermoPackage& thermo_;
    std::size_t solute_, solvent_;
    FilmKinetics kin_;
    ElectrolyteFilmSettings settings_;
    std::string who_, dissolved_;
    //  termolecularAmine: the amine and its two ions take the AMINE's D
    //  (the door's solute diffusivity of `amine_`), announced.
    std::size_t amine_ = static_cast<std::size_t>(-1);
    std::unique_ptr<FilmSpeciation> film_;
    mutable long filmSolves_ = 0, coldStarts_ = 0, speciations_ = 0;
};

} // namespace packed
} // namespace Choupo

#endif
