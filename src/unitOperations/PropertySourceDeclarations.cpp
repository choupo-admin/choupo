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
\*---------------------------------------------------------------------------*/

#include "PropertySourceDeclarations.H"

#include "core/PropertySourceLog.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {
namespace propertySourceDeclarations {

namespace {

struct Row { const char* property; std::vector<const char*> classes; };

//  The inventory of docs/design/thermophysical-slice0-plan.md section 1,
//  per unit type.
const std::map<std::string, std::vector<Row>>& table()
{
    static const std::map<std::string, std::vector<Row>> t = {
        { "pump",              { { "liquidDensity",     { "kernel" } } } },   // C378 pilot: the kernel's methods
        { "pressureExchanger", { { "liquidDensity",     { "kernel" } } } },      // C421: the door
        { "cstr",              { { "liquidDensity",     { "kernel" } },   // C378 pilot: the kernel's methods
                                 { "vapourVolume",      { "kernel" } } } },
        //  C421: the liquid basis asks the door; a gas feed's volume is the
        //  equation of state's (as the cstr's); the catalyst pellet's liquid
        //  diffusivity is the door's too.
        { "pfr",               { { "liquidDensity",     { "kernel" } },
                                 { "vapourVolume",      { "kernel" } },
                                 { "liquidDiffusivity", { "kernel" } } } },
        { "catalystPellet",    { { "liquidDiffusivity", { "kernel" } } } },
        { "crystalliser",      { { "liquidDensity",     { "kernel" } } } },
        { "sprayDryer",        { { "liquidDensity",     { "bypass" } },
                                 { "liquidViscosity",   { "kernel", "declared", "bypass" } },
                                 { "surfaceTension",    { "kernel", "declared", "bypass" } } } },
        { "spiralWoundModule", { { "liquidDensity",     { "declared", "bypass" } },
                                 { "liquidViscosity",   { "kernel", "declared", "bypass" } },
                                 { "liquidDiffusivity", { "kernel", "declared", "bypass", "record" } } } },
        { "electrodialysisStack", { { "liquidDensity",  { "kernel" } },   // C421: the kernel's methods
                                    { "liquidViscosity", { "kernel" } } } },
        { "batchElectrodialysis", { { "liquidDensity",  { "kernel" } },
                                    { "liquidViscosity", { "kernel" } } } },
        { "batchDiafilter",    { { "liquidDensity",     { "declared", "bypass" } } } },
        { "valve",             { { "liquidDensity",     { "kernel" } } } },
        { "storageTank",       { { "liquidDensity",     { "kernel" } } } },
        { "heatExchanger",     { { "liquidDensity",     { "kernel" } },
                                 { "liquidViscosity",   { "kernel" } } } },
        //  C421 (7): the stirred vessel's power asks the door for the density and, form 3, the apparent viscosity
        { "agitatedVessel",    { { "liquidDensity",     { "kernel" } },
                                 { "liquidViscosity",   { "kernel" } } } },
        { "pipe",              { { "liquidDensity",     { "kernel" } },
                                 { "liquidViscosity",   { "kernel", "declared" } },
                                 { "surfaceTension",    { "kernel", "declared" } } } },
        { "phaseChanger",      { { "liquidDensity",     { "kernel" } },
                                 { "liquidViscosity",   { "kernel" } },
                                 { "surfaceTension",    { "kernel" } } } },
        //  C398 slice (d): the liquid viscosity, diffusivity, thermal
        //  conductivity and surface tension through the door (a `sigma` typed
        //  in `hydraulics {}` is refused since review row DG-01).
        { "distillationColumn",{ { "liquidDensity",     { "kernel" } },
                                 { "liquidViscosity",   { "kernel" } },
                                 { "surfaceTension",    { "kernel" } },
                                 { "liquidDiffusivity", { "kernel" } },
                                 { "liquidThermalConductivity", { "kernel" } } } },
        //  The time-integrated vessels (the dynamic driver declares as the
        //  steady path does; review DX-06).  The variable-volume vessels
        //  price their liquid through the kernel; the Williams-Otto plant
        //  carries the benchmark's density in the case's own Vliq records (C421).
        { "dynamicTank",       { { "liquidDensity",     { "kernel" } } } },
        { "dynamicCSTR",       { { "liquidDensity",     { "kernel" } } } },
        { "williamsOttoPlant", { { "liquidDensity",     { "kernel" } } } },   // C421: the door, over the case's Vliq records
        { "ejector",           { { "liquidDensity",     { "kernel" } },   // C777: the nozzle's throat and exit, when wet
                                 { "vapourVolume",      { "kernel" } } } },
        { "hydrocyclone",      { { "liquidDensity",     { "kernel" } } } },
        { "cakeFilter",        { { "liquidDensity",     { "kernel" } },
                                 { "liquidViscosity",   { "kernel" } } } },
        { "thickener",         { { "liquidDensity",     { "kernel" } } } },
        { "sedimentingCentrifuge", { { "liquidDensity", { "kernel" } },
                                     { "liquidViscosity", { "kernel" } } } },
    };
    return t;
}

} // namespace

void declareFor(const std::string& type, const std::string& unit)
{
    const auto it = table().find(type);
    if (it == table().end()) return;
    for (const auto& row : it->second)
        for (const char* cls : row.classes)
            PropertySourceLog::instance().declare(type, unit, row.property, cls);
}

} // namespace propertySourceDeclarations
} // namespace Choupo
