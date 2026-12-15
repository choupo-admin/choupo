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
-------------------------------------------------------------------------------
Class
    Choupo::packed::FilmSpeciation

Description
    The ELECTROLYTE FILM's own speciation (C715 E1a-1, design 7.1 seam 4 and
    7.3.2-7.3.3).  The film holds one or more aqueous formations KINETIC
    (CO2-NaOH: CO2aq-formation; MEA: CO2aq-formation and MEACOO-formation)
    and keeps every other formation at equilibrium.  It does that on solver
    instances it OWNS, so the package's solver and every electrolyte case are
    untouched (zero reach):

    * the TWIN: a SpeciationSolver built from the master's activity-model name,
      exactly as the engine builds its own (ReactiveVLE.cpp:123), carrying the
      master's own network (and its restriction, when the master has one).
      Proof it is the same network: on the bulk state it reproduces the
      package's speciateReactivePlain to the solver tolerance.

    * the RESTRICTED instance: a second solver of the same model restricted by
      applyNetworkScope (SpeciationSolver.cpp:3202) to the records the
      reference bulk state activates, minus the held formations.  Each held
      species enters it as a SPECTATOR master with its own total (its molality
      is a film unknown), so the activity model still sees it (a Pitzer lambda
      of CO2aq on the ions is kept).  The admitted set is read from the
      reference state, because a restriction must admit only reachable records
      (SpeciationSolver.cpp:1312).

    THE TABLEAU, derived (never typed).  Transported quantities: the held
    species, then the restricted network's masters other than H, then H
    (TOTH, an output of electroneutrality when pH is solved).  Per mole of
    kinetic step, the source is the step written in masters through the twin's
    network: reactants and products expanded recursively onto masters (OH ->
    H -1, H2O +1; CO3 -> HCO3 +1, H -1), H2O kept apart (the solvent is not
    transported).  It must equal nu_held x (the held record's master list):
    for CO2aq + OH- -> HCO3- that is CO2aq -1, HCO3 +1, H +1, Na 0, and it is
    CHECKED against the record at construction.  Charge of the source:
    sum_k s_k z_k = 0 by construction of a charge-balanced record.

    THE RATE, in activities (review B2):
        r = k_f prod_reactants c_i^nu_i (1 - Omega),  Omega = Q_a / K
        log10 Q_a = sum_products nu log10 a - sum_reactants nu log10 a
                    - nuWater_step log10 a_w
        log10 K   = the same combination of the records' log K(T) (the K(T) the
                    speciation solves with, SpeciationSolver::logK_T)
    Omega = 1 wherever the node is at the equilibrium of the master network,
    whatever the gamma model, so r = 0 there to round-off.  c_i = m_i x
    (kg water per m3 of solution), supplied by the caller (the liquid door).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <map>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {
namespace packed {

//  One formation held kinetic and the pathway its rate is written on.
struct KineticStep
{
    std::string heldRecord;     // chemistry stem held kinetic (CO2aq-formation)
    std::string heldSpecies;    // the species it forms (CO2aq)
    //  The rate pathway, forward: reactants -> products (species names).
    //  The held species must be among the reactants.
    std::vector<std::pair<std::string, scalar>> reactants;
    std::vector<std::pair<std::string, scalar>> products;

    //  CO2aq + OH- -> HCO3-  (Pohorecki & Moniuk; the CO2-NaOH film).
    static KineticStep co2Hydroxide();
};

//  A species written on masters: log10 a = logK + sum nu log10 a_m
//  + nuWater log10 a_w.  A master is itself, logK 0.
struct SpeciesForm
{
    std::map<std::string, scalar> masters;
    scalar nuWater = 0.0;
    scalar logK    = 0.0;
};

struct FilmTableau
{
    //  Held species first (one per step, in step order), then the masters
    //  other than H (sorted), then "H" (TOTH).
    std::vector<std::string> transported;
    std::vector<scalar>      charge;        // z of each transported quantity
    std::vector<std::vector<scalar>> source;// [step][transported], per mole
    std::vector<scalar>      sourceWater;   // [step] formal H2O on the master basis
    std::size_t nHeld = 0;

    //  sum_k source[step][k] charge[k]: zero for a charge-balanced step.
    scalar chargeOfSource(std::size_t step) const;
};

//  A film node's transported state on the RESTRICTED basis.
struct FilmNodeTotals
{
    std::map<std::string, scalar> masters;  // mol/kg water, H excluded
    std::vector<scalar>           held;     // mol/kg water, one per step
};

class FilmSpeciation
{
public:
    //  `master` is the package's own solver (ReactiveVLE::speciation()); only
    //  its activity-model name and record list are read.  `steps` may be
    //  empty (then the restricted instance is the twin's network on the
    //  reference state, nothing held).  Throws when a held record is not in
    //  the master's network or a step does not balance on masters.
    FilmSpeciation(const electrolyte::SpeciationSolver& master,
                   std::vector<KineticStep> steps);
    ~FilmSpeciation();

    //  ---- the twin (the master's network, film-owned) --------------------
    const electrolyte::SpeciationSolver& twin() const { return *twin_; }
    //  Solve totals (mol/kg water, master basis, H ignored) with pH solved.
    electrolyte::SpeciationResult solveTwin(
        const std::map<std::string, scalar>& totals, scalar T_K,
        const electrolyte::SpeciationResult* seed = nullptr) const;
    //  A solved state collapsed back on the twin's masters (H excluded): the
    //  totals that, solved again, give the same state.
    std::map<std::string, scalar> collapse(
        const electrolyte::SpeciationResult& s) const;
    //  A species on masters through the twin's network at T.
    SpeciesForm form(const std::string& species, scalar T_K) const;

    //  ---- the restricted instance --------------------------------------
    //  Build it on a reference equilibrium state (the bulk): admits every
    //  record that state activates, minus the held ones.  Builds the tableau.
    void restrictOn(const electrolyte::SpeciationResult& reference);
    bool ready() const { return static_cast<bool>(restricted_); }
    const std::vector<std::string>& admitted() const { return admitted_; }
    const FilmTableau& tableau() const;
    const std::vector<KineticStep>& steps() const { return steps_; }

    //  An equilibrium state written on the restricted basis: held molalities
    //  taken out of the masters' totals.
    FilmNodeTotals split(const electrolyte::SpeciationResult& eq) const;
    //  Speciate a node: held species are spectator masters at their total.
    electrolyte::SpeciationResult solveNode(
        const FilmNodeTotals& node, scalar T_K,
        const electrolyte::SpeciationResult* seed = nullptr) const;

    //  ---- the rate ------------------------------------------------------
    //  Omega = Q_a / K of step `k` at a solved node (any solver's result that
    //  carries every species of the step).
    scalar omega(std::size_t k, const electrolyte::SpeciationResult& node,
                 scalar T_K) const;
    //  r [mol/(m3 s)] = kf prod c^nu (1 - Omega); kf in (m3/mol)^(n-1)/s,
    //  kgwPerM3 the kg of water per m3 of solution at the node.
    scalar rate(std::size_t k, const electrolyte::SpeciationResult& node,
                scalar T_K, scalar kf, scalar kgwPerM3) const;

private:
    std::string                                  model_;
    std::vector<std::string>                     masterRecords_; // when restricted
    std::string                                  masterReason_;
    std::vector<KineticStep>                     steps_;
    std::unique_ptr<electrolyte::SpeciationSolver> twin_;
    std::unique_ptr<electrolyte::SpeciationSolver> restricted_;
    std::vector<std::string>                     admitted_;
    FilmTableau                                  tableau_;

    const electrolyte::SpeciationReaction* recordOf(const std::string& stem) const;
    static const electrolyte::SpeciesRow* row(
        const electrolyte::SpeciationResult& s, const std::string& name);
};

} // namespace packed
} // namespace Choupo
