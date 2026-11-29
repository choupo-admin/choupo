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
  ColumnDecanter -- the overhead decanter of a distillation column (C538 B4).

  `condenser { type decanter; T <K>; reflux organic|aqueous; }`

  The condensate of a total condenser (the composition y_1 of the vapour
  leaving stage 1) is cooled to the decanter temperature T at the column-top
  pressure and split by the SAME liquid-liquid kernel the flash uses
  (IsothermalFlash::solveCore, phaseSet LL: Michelsen TPD decision, Gibbs
  minimisation, equal-activity Newton polish).  One home for the law.

  The WHOLE chosen layer (`organic`, or `aqueous` = the one richer in the
  component named `water`) is the reflux and the WHOLE other layer is the
  distillate: the decanter fixes the reflux, so `refluxRatio` is not a
  specification (it is refused with a decanter) but a RESULT, R = w_chosen /
  w_other of the condensate's lever rule, found by an outer iteration of the
  column and printed in the decanter block.  The column's specification is
  `distillateRate`.  A condensate that is ONE liquid at the decanter
  temperature has nothing to decant: the run is refused by name.

  What is not built: a split of the STAGE liquids (slice B2), a decanter on a
  partial condenser, a decanter in Wang-Henke or rate-based columns.
\*---------------------------------------------------------------------------*/

#pragma once

#include <string>

#include "core/Dictionary.H"
#include "core/Types.H"

namespace Choupo { class ThermoPackage; }

namespace Choupo::columnDecanter {

struct Spec
{
    bool        declared = false;
    scalar      T        = 0.0;      // [K]
    std::string word;                // "organic" | "aqueous" | "mix"
    scalar      fOrg     = 0.0;      // fraction of the reflux drawn from the organic liquid
    scalar      fAq      = 0.0;      // ... and from the aqueous liquid
};

struct Result
{
    bool    split    = false;        // two liquids at (T, P)?
    scalar  wOrg     = 1.0;          // mole fraction of the condensate that is the organic liquid
    scalar  wAq      = 0.0;
    sVector xOrg, xAq;               // liquid compositions (one liquid: both = z)
    sVector xAlpha, xBeta;           // the same two, in the kernel's order (phase 1, phase 2)
    sVector xReflux;                 // composition of the reflux
    bool    feasible = true;         // the declared liquid can supply the reflux flow
    std::string why;
};

//  Reads `condenser { T; reflux; }` (the block already verified to say
//  `type decanter`).  Throws by name on a missing T or a bad `reflux`.
Spec read(const DictPtr& condenserDict, const std::string& unit);

//  Splits the condensate z (normalised) and fixes the reflux composition for a
//  reflux flow `Lr` out of a condensate flow `C` (same units).  Throws
//  std::runtime_error when the package cannot split liquids (needs two named
//  liquid phases) or has no component `water` while the word needs one.
Result split(const ThermoPackage& thermo, const Spec& spec, scalar P_Pa,
             const sVector& z, scalar C, scalar Lr);

//  Printed block for the converged column.
void print(const ThermoPackage& thermo, const Spec& spec, scalar P_Pa,
           const Result& r, scalar C, scalar Lr, scalar D, const sVector& xDist);

//  max_i |ln(gamma^I x^I) - ln(gamma^II x^II)| (the equal-activity closure).
scalar closure(const ThermoPackage& thermo, scalar T, const Result& r);

}
