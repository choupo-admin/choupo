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
    Choupo::electrolyte::SetSolids

Description
    THE SOLIDS OF A PARAMETER SET, ONE TYPE AND ONE LOADER (sec:set-solids).

    A solubility constant is valid only with the activity coefficients it was
    derived with.  So a parameter set brings its own: `<set>/solids.dat`, in the
    set's own directory, holds the CONSTANTS of the set's solids as its paper
    prints them; the component record keeps the solid's identity and its
    STOICHIOMETRY (`solidPhases.<phase>.dissolutionReaction`).  Whatever the
    activity model, the speciation asks it one question,
    AqueousActivity::setSolids(), and applies one rule to the answer:

      * null: the model reads the catalogue tree; the catalogue's constants
        are the ones its parameters go with (davies, pitzerHMW with no set);
      * an OPEN set: the set's constant replaces the catalogue's for every
        solid the set carries, and the catalogue serves the others;
      * a CLOSED set: only the set's own solids are priced.  A solid it does
        not carry is not priced, is named in the log, and is refused by name
        when the case asks for it.  A set with no solids.dat prices none.
        There is no fallback to the catalogue.

    THE PRINTED FORMS.  `form` names how the paper prints the constant; each is
    converted by ONE function (setSolidToAnalytic, SpeciationSolver.H) to the
    engine's log10 K(T), so K and its heat come from the same numbers:

      toner2017eq32        a solid's `lnK { form; coefficients ( a0..a5 ); }`:
                           ln K = a0 + a1 (1/T - 1/Tr) + a2 ln(T/Tr)
                           + a3 (T - Tr) + a4 (T^2 - Tr^2) + a5 (1/T^2 - 1/Tr^2);
      phreeqcAnalytic      a solid's `log10K { form; coefficients ( A1..A6 ); }`:
                           log10 K = A1 + A2 T + A3/T + A4 log10 T + A5/T^2
                           + A6 T^2, the engine's analytic form term for term
                           (the USGS pitzer.dat -analytical_expression);
      formationProperties  the file's `form`: Gibbs energy and enthalpy of
                           formation at Tref and Cp(T) = a + b T + c/(T - Theta)
                           of every solid, of every ion of its reaction and of
                           water (`standardStates`), on the molal scale.

    THE PRESSURE TERM.  ln K(P) = ln K(P0) + alpha (P - P0) + beta (P - P0)^2
    (P in bar).  alpha and beta are carried with the solid and NOT APPLIED: the
    speciation has no pressure input.  The run says so once.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"

#include <filesystem>
#include <map>
#include <set>
#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

//  Formation properties at Tref, as printed: G and H in kJ/mol, Cp in
//  J/(mol K) with Cp(T) = a + b T + c/(T - Theta).
struct FormationState
{
    double G = 0.0, H = 0.0;
    double a = 0.0, b = 0.0, c = 0.0;
};

//  A solid the set owns: its constant as the record prints it.
struct SetSolid
{
    std::string              name;      // the catalogue's solid phase name
    std::vector<std::string> aliases;   // the set's own names (starkeyite)
    std::string              form;      // the printed form (Description)
    std::vector<double>      coefficients;   // toner2017eq32 a0..a5; phreeqcAnalytic A1..A6
    FormationState           state;          // formationProperties
    double                   alpha = 0.0, beta = 0.0;   // 1/bar, 1/bar^2
    //  `check { logK25; tolerance; }`: the value the record says its own
    //  numbers give; the conversion recomputes it and refuses a mismatch.
    bool                     hasCheck = false;
    double                   checkLogK25 = 0.0, checkTol = 0.0;
    std::string              source;
};

struct SetSolids
{
    std::string kind;            // "Pitzer set", "extended UNIQUAC set"
    std::string set;             // the set's name
    bool        closed   = true; // the set owns the whole liquid
    bool        declared = false;            // it ships a solids.dat
    std::map<std::string, SetSolid> solids;  // by the catalogue's phase name
    std::set<std::string>           ions;    // the ions the set admits
    //  A solid the paper prints and the record does not serve, by the
    //  catalogue's phase name or the paper's formula -> the record's reason.
    std::map<std::string, std::string> withheld;

    //  formationProperties: the states of the ions and of water, the
    //  reference temperature and Theta of the Cp law, the printed window.
    std::map<std::string, FormationState> states;
    std::string water = "H2O";
    double      Tref = 298.15, theta = 0.0;
    std::vector<double> Trange;              // K; empty = none stated

    std::string label() const { return kind + " " + set; }
    //  The set's solid for a catalogue phase name OR one of its aliases, or null.
    const SetSolid* solid(const std::string& phase) const;
    bool admitsIon(const std::string& ion) const { return ions.count(ion) != 0; }
    //  The sentence a refusal gives for a phase this CLOSED set does not carry.
    std::string whyNotPriced(const std::string& phase) const;
};

//  `lnK { form toner2017eq32; coefficients ( ... ); }` as printed, for a solid
//  and for a set's ice row.
void readPrintedLnK(const DictPtr& host, const std::string& where, SetSolid& s);

//  THE LOADER.  Reads `file` (absent: nothing, `declared` stays false) into
//  `out`, whose kind, set and closed the caller has filled.
void readSetSolids(const std::filesystem::path& file, const std::string& recordType,
                   const std::string& convention, SetSolids& out);

} // namespace electrolyte
} // namespace Choupo
