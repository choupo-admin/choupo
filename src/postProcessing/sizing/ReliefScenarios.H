/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
Namespace
    Choupo::reliefScenario

Description
    ONE CAUSE OF OVERPRESSURE, EVALUATED (C645).  `ReliefValveSize` reads the
    protected item, its set pressure and the declared list; each cause of that
    list is one function here.  A function fills one `ReliefScenario` (the
    words and the four numbers of its row) and publishes the row's numbers on
    the valve's item under the row's prefix.  Nothing here chooses the
    governing cause.

    THE THREE STEPS EVERY CAUSE SHARES have one function each:

      * `passVapour`   the area for a gas or vapour at (T1, P1), with Z and k
                       from the case's package;
      * `passLiquid`   the area for a liquid, and whether that liquid FLASHES
                       in the valve: its bubble pressure at T1 above the back
                       pressure means it leaves as two phases, for which the
                       liquid equation gives a LOWER BOUND.  The number is
                       kept, the row says so (no two-phase method exists here);
      * `relievedAt`   the temperature of a vapour at the relieving pressure:
                       the larger of the run's temperature and its DEW POINT at
                       P1.  A vapour in equilibrium with a liquid at the
                       pressure of the run would be a liquid at P1 at the run's
                       temperature; what reaches the valve is the vapour the
                       item holds at P1, which is at its dew point.  A gas with
                       no dew point at P1 keeps its temperature, and the row
                       says it.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/FlatUnit.H"
#include "core/ResultRecords.H"
#include "core/Types.H"
#include "result/SimulationResult.H"

#include <set>
#include <string>

namespace Choupo {

class ThermoPackage;

namespace reliefScenario {

//  What every cause reads: the converged run, the protected item, the two
//  pressures of the device, and the valve's own item being filled.
struct Context
{
    const SimulationResult& result;
    const ThermoPackage&    tp;
    const DictPtr&          rules;       // the entry's `designRules {}`
    const EquipmentSizing&  item;        // the protected item
    const FlatUnit&         unit;        // the protected unit (or sector), or
                                         // the one side of an exchanger
    std::string             unitName;
    std::string             who;         // how a refusal names the valve
    scalar                  Pset_g;      // [Pa] gauge
    scalar                  P2;          // [Pa] absolute, the back pressure
    scalar                  Kc;
    EquipmentSizing&        d;           // the valve's item
    std::set<std::string>   prefixes;    // the rows already declared
    std::string             side;        // tube | shell; empty elsewhere
    std::string             otherInlet;  // the stream that enters the OTHER side
    scalar                  otherPset_g = 0.0;   // [Pa] gauge, its design pressure

    //  A row's prefix is declared once.
    void claim(const std::string& prefix);
};

std::string fmt(scalar v, int significant = 6);
std::string keyFragment(const std::string& name);

void blockedOutlet(Context& c, const DictPtr& entry, ReliefScenario& row);
void fire(Context& c, const DictPtr& entry, ReliefScenario& row);
void coolingFailure(Context& c, const DictPtr& entry, ReliefScenario& row);

void tubeRupture(Context& c, const DictPtr& entry, ReliefScenario& row);
void thermalExpansion(Context& c, const DictPtr& entry, ReliefScenario& row);
void controlValveFailure(Context& c, const DictPtr& entry, ReliefScenario& row);

//  The words a row carries when its liquid flashes in the valve.
extern const char* const flashingWords;

} // namespace reliefScenario
} // namespace Choupo
