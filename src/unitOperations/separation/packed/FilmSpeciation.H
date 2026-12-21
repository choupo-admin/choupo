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

#include <functional>
#include <limits>
#include <map>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {
namespace packed {

//  One formation held kinetic and the pathway its rate is written on.
//  `H2O` may appear in a pathway (the solvent: activity a_w, concentration
//  kgwPerM3 / M_w, formally one water on the master basis); it is never
//  transported.
struct KineticStep
{
    //  chemistry stem held kinetic (CO2aq-formation); EMPTY: the network's
    //  one record that forms `heldSpecies` (a parameter set names its records
    //  by its paper's numbering, 4a-CO2-dissociation), found at construction.
    std::string heldRecord;
    std::string heldSpecies;    // the species it forms (CO2aq)
    //  The rate pathway, forward: reactants -> products (species names).
    //  The held species must be among the reactants.
    std::vector<std::pair<std::string, scalar>> reactants;
    std::vector<std::pair<std::string, scalar>> products;
    //  Further FORWARD terms of the same step (C715 E4a, a termolecular law):
    //  r = (kf prod_reactants c^nu + sum_t kExtra_t prod_(term t) c^nu)(1 - Omega).
    //  Each term is the list of its concentration orders; its constant is the
    //  caller's (ElectrolyteFilmProblem::kfExtra), in mol/m3 units.
    std::vector<std::vector<std::pair<std::string, scalar>>> extraTerms;

    //  CO2aq + OH- -> HCO3-  (Pohorecki & Moniuk; the CO2-NaOH film).
    static KineticStep co2Hydroxide();
    //  CO2aq + 2 MEA -> MEACOO- + HMEA+ on the termolecular law of Aboudheir
    //  et al. 2003 eq (41): k_RNH2 c_CO2 c_MEA^2 + k_H2O c_CO2 c_MEA c_H2O
    //  (the second the extra term).  Holds CO2aq.
    static KineticStep co2Carbamate();
    //  MEACOO- + H2O -> MEA + HCO3-, the carbamate reversion, HELD so the
    //  carbamate formed in the film is not reverted there by equilibrium
    //  (E4-0a design: the MEA film holds CO2aq and MEACOO).  Its kf is the
    //  caller's (0: frozen inside the film, a declared hypothesis).
    static KineticStep carbamateReversion();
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
    //  C715 E4a, a true-water activity model (a parameter set): the oxygen of
    //  the water the node's totals are written on, mol O per kg water, a
    //  CONSTANT of the film (water is the solvent, never transported; the
    //  transported quantities carry their own O).  split() sets it so that
    //  the bulk node's apparent oxygen is the bulk's; NaN on the tree path.
    scalar waterO = std::numeric_limits<scalar>::quiet_NaN();
};

class FilmSpeciation
{
public:
    //  `master` is the package's own solver (ReactiveVLE::speciation()); only
    //  its activity-model name and record list are read.  `steps` may be
    //  empty (then the restricted instance is the twin's network on the
    //  reference state, nothing held).  Throws when a held record is not in
    //  the master's network or a step does not balance on masters.
    //  `solventMW` [kg/mol] is the solvent component's molar mass, read by the
    //  unit from its record (thermo.comp(solvent).MW()); the film holds none.
    FilmSpeciation(const electrolyte::SpeciationSolver& master,
                   std::vector<KineticStep> steps, scalar solventMW);
    ~FilmSpeciation();

    //  ---- the twin (the master's network, film-owned) --------------------
    const electrolyte::SpeciationSolver& twin() const { return *twin_; }
    //  Solve totals (mol/kg water, master basis, H ignored) with pH solved.
    //  `apparentOxygen` (mol O per kg water, SpeciationInput's) is required by
    //  a true-water set and ignored otherwise; apparentOxygen(s) of the state
    //  the totals were collapsed from gives it.
    electrolyte::SpeciationResult solveTwin(
        const std::map<std::string, scalar>& totals, scalar T_K,
        const electrolyte::SpeciationResult* seed = nullptr,
        scalar apparentOxygen = std::numeric_limits<scalar>::quiet_NaN()) const;
    //  The O of a solved state's apparent material per kg water: r_w 1000/M_w
    //  + sum_j m_j O_j over its species (NaN when the model is not on true
    //  water, r_w = 1 and no set).
    scalar apparentOxygen(const electrolyte::SpeciationResult& s) const;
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
    //  kExtra: one constant per KineticStep::extraTerms entry (may be empty
    //  when the step has none).
    scalar rate(std::size_t k, const electrolyte::SpeciationResult& node,
                scalar T_K, scalar kf, scalar kgwPerM3,
                const std::vector<scalar>& kExtra = {}) const;
    //  The forward pseudo-first-order constant k' [1/s] of step k on its held
    //  species at a node: (kf prod_(others) c^nu + sum_t kExtra_t prod ...),
    //  the held species' own order taken out (order 1 assumed, checked).
    scalar kprime(std::size_t k, const electrolyte::SpeciationResult& node,
                  scalar kf, scalar kgwPerM3,
                  const std::vector<scalar>& kExtra = {}) const;
    //  The species' concentration at a node, mol/m3 (H2O: kgwPerM3 / M_w).
    scalar concentration(const electrolyte::SpeciationResult& node,
                         const std::string& species, scalar kgwPerM3) const;

private:
    std::string                                  model_;
    std::string                                  set_;   // a parameter set (Austgen1989): the twin is built on it
    std::map<std::string, std::function<double(double)>> density_;   // the master's solvent densities
    std::vector<std::string>                     masterRecords_; // when restricted
    std::string                                  masterReason_;
    std::vector<KineticStep>                     steps_;
    scalar                                       solventMW_;   // kg/mol, the solvent record's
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
