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
  DedicatedFormulation -- a correlation written for ONE exact mixture, found
  by the engine from the package's component set (C776 S2, 2026-12-23).

  A case chooses a GENERAL model (`activityModel { model Pitzer; }`, ...).
  Some mixtures also have a formulation fitted to that mixture alone (Patek
  & Klomfar 2006 for LiBr-water).  The case never names it.  At package
  build the engine forms the component set, sorted case-insensitively
  (`LiBr-water`, the solution tier's own file name, liquidProperty::
  setFileName), and reads `parameters/solution/<set>.dat` (case-local
  constant/ first).  If that record carries

      dedicatedFormulation { model <kernel>; }

  the kernel's coefficient record `parameters/<kernel>/<set>.dat` is loaded
  once, its citation and window are announced, and the package holds it.
  ONE lookup, keyed by the exact set: a third component, or one missing,
  finds a different file and therefore nothing.  Never chosen by state.

  `dedicatedFormulation off;` (top level of constant/thermoPhysPropDict)
  switches the lookup's RESULT off: the registration is still announced, as
  switched off, and a consumer that asks is refused.

  A consumer asks through ThermoPackage::dedicatedFormulation(model, who),
  which returns the loaded formulation or refuses naming what is missing
  (the components the registered set has and the package lacks, or the
  switch).  The kernels this lookup can load are listed in
  DedicatedFormulation.cpp (one entry per kernel, none per salt).
\*---------------------------------------------------------------------------*/

#pragma once

#include <memory>
#include <string>
#include <vector>

namespace Choupo {

namespace electrolyte { class PatekLiBr; }

struct DedicatedFormulation
{
    std::string model;          // the kernel, e.g. PatekLiBr
    std::string registration;   // parameters/solution/<set>.dat
    std::string record;         // parameters/<model>/<set>.dat
    std::string citation;       // the kernel's paper
    std::string window;         // its validity, as the kernel states it
    //  The loaded kernel (exactly one is set; the one `model` names).
    std::shared_ptr<const electrolyte::PatekLiBr> patekLiBr;
};

//  The lookup's outcome, kept on the package so that a request is answered
//  or refused by name.
struct DedicatedFormulationLookup
{
    std::string setName;                  // {LiBr, water}
    std::string setFile;                  // LiBr-water
    std::vector<std::string> components;  // the package's, as declared
    bool off = false;                     // `dedicatedFormulation off;`
    std::shared_ptr<const DedicatedFormulation> found;   // null: none registered, or off
    std::string registeredModel;          // set when one is registered (even when off)
};

//  The lookup at package build.  `offWord` is the value of the top-level
//  key `dedicatedFormulation` ("" when absent; only `off` is accepted).
//  Announces the result once per distinct sentence (thermoAnnounce()).
DedicatedFormulationLookup lookupDedicatedFormulation(
    const std::vector<std::string>& components, const std::string& setName,
    const std::string& setFile, const std::string& offWord,
    const std::string& generalModel);

//  After the route is built (C776 S3): says what the formulation answers --
//  the package's water activity, liquid enthalpy and entropy when the route
//  took it (`flowsheetAdapter`), else the property operations alone.
void announceDedicatedFormulationUse(const DedicatedFormulationLookup& l,
                                     bool flowsheetAdapter, const std::string& generalModel);

//  The refusal of a request the lookup cannot serve (thrown as runtime_error).
[[noreturn]] void refuseDedicatedFormulation(const DedicatedFormulationLookup* l,
                                             const std::string& model,
                                             const std::string& who);

} // namespace Choupo
