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

Description
    The dose-to-pH law (C629): how much of a titrant brings an aqueous
    material to a target pH.

    At an IMPOSED pH the speciation drops H+'s mole balance, so the answer
    carries a net charge sum z_i m_i that nothing forced to zero.  With x
    the amount of titrant added,

        Q(x) = kg_water(x) * sum_i z_i m_i(x ; pH_target, T)      [eq]

    is the charge the mixed material lacks (Q < 0: it lacks positive charge,
    a base supplies it) or carries in excess.  The dose solves Q(x) = 0.

    WHY THIS FUNCTION AND NOT pH(x).  At a fixed pH every acid-base family's
    distribution is fixed up to activity coefficients, so one mole of
    titrant always brings the same charge e(pH) and Q is a straight line of
    slope e; pH(x), on the same system, is a sigmoid whose steep part holds
    the whole answer.  The secant on Q converges in a few speciations from
    x = 0; the sigmoid is rooted nowhere.

    SALTS NEED NO SPECIAL CASE.  e(pH) is the titrant's own distribution at
    the target (sodium carbonate brings about one equivalent of base per
    mole where bicarbonate dominates, about two below the first pK), and it
    is RETURNED (`eqPerUnit`), never assumed.

    METHOD.  Q(0); a first step from the titrant's formal charge on the
    master basis (or a probe when that estimate is unusable); secant,
    safeguarded by the bracket [0, maxDose]; closed when |sum z m| / sum
    |z| m (the solver's own normaliser, SpeciationResult::chargeResidual)
    is under `chargeTolerance`.  Then ONE `pH solve` speciation of the
    answer: its pH against the target is the second route to the same
    number, returned as `pHresidual`.

    ONE HOME, TWO CONSUMERS.  The props bench (`speciate` with a `titrant`
    block: totals per kg of water) and the flowsheet side
    (ReactiveVLE::doseToPH: apparent components through the declared
    bridge) both call this function.  It lives beside the SpeciationSolver
    and not inside ReactiveVLE because the bench holds a SpeciationSolver
    and master totals, with no reactive package to ask.

    The caller supplies the speciation as a function, so a caller that owns
    an admitted solid set routes it through its own door.

\*---------------------------------------------------------------------------*/

#ifndef Choupo_electrolyte_DoseToPH_H
#define Choupo_electrolyte_DoseToPH_H

#include "thermo/electrolyte/SpeciationSolver.H"

#include <functional>
#include <map>
#include <string>

namespace Choupo {
namespace electrolyte {

struct DoseToPHInput
{
    //  The material before dosing: totals [per kg of ITS water], T, and any
    //  atmosphere.  `pH`, `solvePH` and `stoichiometricTotals` are set by
    //  the law (the totals are neutral feeds on the master basis).
    SpeciationInput base;
    double kgWaterBase = 1.0;               // water the base totals refer to

    //  One UNIT of titrant: master totals it adds [amount per unit] and the
    //  water it brings [kg per unit].  The bench's unit is one mole per kg
    //  of water (no water); the flowsheet's is the titrant stream itself.
    std::map<SpeciesId, double> titrant;
    double kgWaterPerUnit = 0.0;

    double pHtarget = 7.0;
    double maxDose  = 0.0;                  // bound on x [units of titrant]

    //  How the dose reads in messages: "mol/kg water" on the bench.
    std::string doseUnit   = "units";
    //  The key a refusal names as the remedy for the bound.
    std::string boundKey   = "maximumDose";
    //  Who is asking (prefix of every refusal).
    std::string caller     = "doseToPH";

    double chargeTolerance = 1.0e-9;        // on |sum z m| / sum |z| m
    //  The material's own solved pH within this of the target = already
    //  there (row 12).
    double pHTolerance     = 1.0e-6;
    //  Below this many equivalents per formal mole of masters the titrant
    //  "carries no equivalents at the target" (refusal 11).
    double eqTolerance     = 1.0e-3;
};

struct DoseToPHResult
{
    double dose      = 0.0;     // x [units of titrant]
    double Q0        = 0.0;     // net charge of the base at the target pH [eq]
    double eqPerUnit = 0.0;     // e: eq supplied per unit of titrant at the target
    double Qclosed   = 0.0;     // net charge left at the answer [eq]
    double chargeNet = 0.0;     // the same per kg water [eq/kg]
    double pHbefore  = 0.0;     // the base's own solved pH
    double pHtarget  = 0.0;
    double pHresidual = 0.0;    // |confirmed.pH - pHtarget|
    bool   alreadyAtTarget = false;   // row 12: dose 0, announced
    int    givenPHSolves   = 0;       // work counter (printed, never pinned)
    SpeciationResult confirmed;       // the `pH solve` speciation of the answer
};

using SpeciateFn =
    std::function<SpeciationResult(const SpeciationInput&, int verbosity)>;

//  Throws std::runtime_error with the remedy named on: a target outside
//  [0, 14] or not finite; a titrant that moves the pH the wrong way; a
//  target not reached within the bound; a titrant that carries no
//  equivalents at the target.  An input already at the target returns dose
//  0 with `alreadyAtTarget` set.
DoseToPHResult doseToPH(const DoseToPHInput& in, const SpeciateFn& speciate,
                        int verbosity);

} // namespace electrolyte
} // namespace Choupo

#endif
