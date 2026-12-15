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
    Choupo::packed::SpeciatedBulkInterface

Description
    The interface model of the packed absorber (C715 slice E0b-1, design
    section 7.2).  `MolecularHenry` (the default) is the S2/S3 unit, byte for
    byte.  `SpeciatedBulk` speciates the BULK liquid of each cell (the
    package's reactive network, pH solved) and runs the PHYSICAL film on the
    FREE species of the volatile:

        p*       = 101325 a_free / K_v(T)                      [Pa]
        H_c      = d p* / d m_free = 101325 gamma_v / K_v       [Pa kg/mol]
        N        = (p* - p) / ( R T_G / k_G + H_c / (k_L rho_w) ) [mol/(m2 s)]

    with a = gamma m = K p[atm] (ReactiveVLE.H) and rho_w the kg of water per
    m3 of liquid.  The liquid film is PHYSICAL (enhancement E = 1) on the free
    species: a LOWER BOUND for a reacting liquid, said in the run.

    The section kernel keeps its linear row W = A Ky (m xbar - ybar) with
    1/Ky = 1/(ky drift) + m/kx; this class supplies the two numbers that put
    the speciated law into that form at the cell's bulk state (a secant, so
    frozen per outer pass and iterated to a fixed point by the outer passes):

        m_eff  = p* / (P xbar)                  (p* at the apparent xbar)
        kx_eff = m_eff P k_L rho_w / H_c        (so m_eff/kx_eff = H_c/(P k_L rho_w))

    Isothermal only: no Hbar, no heat of reaction (the next slice).
    The activity model must be inside its declared domain in every cell
    (`activityBeyondDomain` refuses by name: Davies, I < 0.5).
\*---------------------------------------------------------------------------*/

#ifndef Choupo_PackedInterfaceModel_H
#define Choupo_PackedInterfaceModel_H

#include "core/Types.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <string>

namespace Choupo {

class ThermoPackage;

namespace packed {

enum class InterfaceKind { MolecularHenry, SpeciatedBulk, ReactiveFilm };

//  `molecularHenry` | `speciatedBulk` | `reactiveFilm` (C715 E1b,
//  ReactiveFilmInterface.H); anything else is refused by name.
InterfaceKind interfaceKindFromWord(const std::string& word, const std::string& who);

//  One cell's bulk, speciated.
struct SpeciatedFilmState
{
    electrolyte::SpeciationResult speciation;
    scalar xApparent    = 0.0;   // apparent mole fraction of the volatile the state was solved at
    scalar mApparent    = 0.0;   // apparent molality of the volatile [mol/kg water]
    scalar mFree        = 0.0;   // the free (molecular) species' molality
    scalar gammaFree    = 1.0;
    scalar aFree        = 0.0;   // activity of the free species
    scalar freeFraction = 1.0;   // mFree / mApparent
    scalar pStar_Pa     = 0.0;   // 101325 a / K
    scalar Hc           = 0.0;   // Pa kg/mol
    scalar K            = 0.0;   // 10^log10K, a = K p[atm]
    scalar I            = 0.0;   // ionic strength [mol/kg]
    scalar pH           = 7.0;
    scalar closureN     = 0.0;   // |N_species - N_apparent| / N_apparent
    scalar closureH     = 0.0;   // water consumed by the H balance vs by the O balance, per apparent N
    //  A liquid carrying components besides the solute and the solvent (a base,
    //  a salt): closureN is then the worst element other than H and O, named here.
    std::string closureElement = "N";
    scalar chargeResidual = 0.0;
    bool   valid        = false;
};

class SpeciatedBulkInterface
{
public:
    //  `solute` and `solvent` are the package's component indices.  Refuses by
    //  name when the package is not reactive, the solute is not a declared
    //  volatile, or the activity model carries no ionic-strength domain.
    SpeciatedBulkInterface(const ThermoPackage& thermo, std::size_t solute,
                           std::size_t solvent, const std::string& who);

    //  Speciate the liquid of apparent mole fractions `xl` (all components of
    //  the package) at T and read the free species.  `seed` (may be null) is
    //  the neighbour cell's state, a warm start only.  Throws by name when the
    //  state lies beyond the activity model's domain.
    SpeciatedFilmState evaluate(scalar T, const sVector& xl,
                                const SpeciatedFilmState* seed,
                                const std::string& where) const;

    //  The two numbers the kernel row needs.  P and kL are the cell's, rhoL the
    //  liquid's mass density, wWater the water mass fraction of the apparent liquid.
    struct Effective { scalar m = 0.0; scalar kx = 0.0; scalar rhoW = 0.0; };
    Effective effective(const SpeciatedFilmState& st, scalar P, scalar kL,
                        scalar rhoL, scalar wWater) const;

    //  Elapsed counters (printed by the unit).
    long speciations() const { return speciations_; }
    const std::string& domainName() const { return domain_; }

private:
    const ThermoPackage& thermo_;
    std::size_t solute_, solvent_;
    std::string who_, domain_, dissolved_;
    mutable long speciations_ = 0;
};

} // namespace packed
} // namespace Choupo

#endif
