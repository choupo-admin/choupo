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

#include "Units.H"

#include <cmath>
#include <map>
#include <stdexcept>

namespace Choupo::units {

namespace {

// =====================================================================
//  Single source of truth: every alias the parser may see, mapped to
//  its UnitSpec (factor + dimensions, plus an affine flag for the
//  temperature scales that need a translation rather than a scaling).
//
//  Grouped by quantity for readability.  When you add a new alias,
//  drop it here and the parser picks it up automatically.
// =====================================================================
const std::map<std::string, UnitSpec>& table()
{
    static const std::map<std::string, UnitSpec> t = {
        // ----- pressure → Pa --------------------------------------------
        { "Pa",      UnitSpec{ Pa_to_Pa,    Dims::pressure } },
        { "kPa",     UnitSpec{ kPa_to_Pa,   Dims::pressure } },
        { "MPa",     UnitSpec{ MPa_to_Pa,   Dims::pressure } },
        { "bar",     UnitSpec{ bar_to_Pa,   Dims::pressure } },
        { "atm",     UnitSpec{ atm_to_Pa,   Dims::pressure } },
        { "psi",     UnitSpec{ psi_to_Pa,   Dims::pressure } },
        { "mmHg",    UnitSpec{ mmHg_to_Pa,  Dims::pressure } },
        { "torr",    UnitSpec{ torr_to_Pa,  Dims::pressure } },

        // ----- molar flow → kmol/s --------------------------------------
        { "kmol/s",  UnitSpec{ kmol_per_s_to_kmol_per_s, Dims::molarFlow } },
        { "kmol/h",  UnitSpec{ kmol_per_h_to_kmol_per_s, Dims::molarFlow } },
        { "mol/s",   UnitSpec{ mol_per_s_to_kmol_per_s,  Dims::molarFlow } },
        { "mol/h",   UnitSpec{ mol_per_h_to_kmol_per_s,  Dims::molarFlow } },

        // ----- mass flow → kg/s -----------------------------------------
        { "kg/s",    UnitSpec{ 1.0,         Dims::massFlow } },
        { "kg/h",    UnitSpec{ 1.0/3600.0,  Dims::massFlow } },
        { "g/s",     UnitSpec{ 1.0e-3,      Dims::massFlow } },
        { "g/h",     UnitSpec{ 1.0e-3/3600.0, Dims::massFlow } },
        { "t/h",     UnitSpec{ 1000.0/3600.0, Dims::massFlow } },
        { "t/day",   UnitSpec{ 1000.0/86400.0, Dims::massFlow } },

        // ----- volumetric flow → m³/s -----------------------------------
        { "m3/s",    UnitSpec{ 1.0,         Dims::volumetricFlow } },
        { "m3/h",    UnitSpec{ 1.0/3600.0,  Dims::volumetricFlow } },
        { "L/s",     UnitSpec{ 1.0e-3,      Dims::volumetricFlow } },
        { "L/h",     UnitSpec{ 1.0e-3/3600.0, Dims::volumetricFlow } },
        { "L/min",   UnitSpec{ 1.0e-3/60.0, Dims::volumetricFlow } },
        { "m3/d",    UnitSpec{ 1.0/86400.0, Dims::volumetricFlow } },   // a membrane element's rated permeate flow (data sheets quote gpd (m3/d))
        //  An ANNUAL volume (a plant's purified-water demand on its
        //  specification sheet, CleanUtilitiesPass `V_year`).  The year is
        //  365 d, the engineering convention, stated here because nothing
        //  else in the engine defines one; the sheet keeps the number as
        //  written and only a reader converting to SI meets the factor.
        //  Added 2026-11-09 (DEV.md 4c C269) with `yr`, `um` and `rpm`: the
        //  sizers wrote these words and neither this table nor the GUI's
        //  mirror knew them, so the app refused the whole sheet.
        { "m3/yr",   UnitSpec{ 1.0/(365.0*86400.0), Dims::volumetricFlow } },

        // ----- time → s -------------------------------------------------
        { "s",       UnitSpec{ s_to_s,      Dims::time } },
        { "sec",     UnitSpec{ s_to_s,      Dims::time } },
        { "min",     UnitSpec{ min_to_s,    Dims::time } },
        { "h",       UnitSpec{ h_to_s,      Dims::time } },
        { "hr",      UnitSpec{ h_to_s,      Dims::time } },
        { "ms",      UnitSpec{ 1.0e-3,      Dims::time } },   // millisecond (a tablet press's dwell time, DEV.md 4c C270)

        // ----- inverse time -> 1/s -------------------------------------
        //  A rate of events (tablets per hour, revolutions per minute),
        //  added with the rated machines (DEV.md 4c C195) so a design sheet
        //  can declare one; no named unit spelled it before.
        { "1/s",     UnitSpec{ 1.0,          Dims::inverseTime } },
        { "1/min",   UnitSpec{ 1.0 / 60.0,   Dims::inverseTime } },
        { "1/h",     UnitSpec{ 1.0 / 3600.0, Dims::inverseTime } },
        { "rpm",     UnitSpec{ 1.0 / 60.0,   Dims::inverseTime } },   // revolutions per minute = 1/min (an atomiser wheel's speed)
        { "day",     UnitSpec{ day_to_s,    Dims::time } },
        { "yr",      UnitSpec{ 365.0 * day_to_s, Dims::time } },     // 365 d (see m3/yr)

        // ----- length → m -----------------------------------------------
        { "m",       UnitSpec{ m_to_m,      Dims::length } },
        { "mm",      UnitSpec{ mm_to_m,     Dims::length } },
        { "um",      UnitSpec{ 1.0e-6,      Dims::length } },   // micrometre (a droplet's d32 on a spray-dryer sheet)
        { "cm",      UnitSpec{ cm_to_m,     Dims::length } },
        { "km",      UnitSpec{ km_to_m,     Dims::length } },
        { "in",      UnitSpec{ inch_to_m,   Dims::length } },
        { "inch",    UnitSpec{ inch_to_m,   Dims::length } },
        { "ft",      UnitSpec{ ft_to_m,     Dims::length } },

        // ----- force → N (DEV.md 4c C270: the force on a press punch) ----
        { "N",       UnitSpec{ 1.0,         Dims::force } },
        { "kN",      UnitSpec{ 1.0e3,       Dims::force } },

        // ----- inverse pressure → 1/Pa (the Heckel slope K, DEV.md 4c C270)
        { "1/MPa",   UnitSpec{ 1.0e-6,      Dimensions{ -1, 1, 2, 0, 0 } } },

        // ----- inverse molar flow → s/kmol (C587 S-B4a: the weight of a
        //  molar-flow term in a `weightedSum` objective, `weight 1 h/kmol;`)
        { "s/kmol",  UnitSpec{ 1.0,         Dimensions{ 0, 0, 1, 0, -1 } } },
        { "h/kmol",  UnitSpec{ 3600.0,      Dimensions{ 0, 0, 1, 0, -1 } } },
        { "s/kg",    UnitSpec{ 1.0,         Dimensions{ -1, 0, 1, 0, 0 } } },   // C1012 E5: a mass flow's weight
        { "h/kg",    UnitSpec{ 3600.0,      Dimensions{ -1, 0, 1, 0, 0 } } },

        // ----- area → m² ------------------------------------------------
        { "m2",      UnitSpec{ 1.0,         Dims::area } },
        { "m^2",     UnitSpec{ 1.0,         Dims::area } },
        { "cm2",     UnitSpec{ 1.0e-4,      Dims::area } },
        { "mm2",     UnitSpec{ 1.0e-6,      Dims::area } },

        // ----- volume → m³ ----------------------------------------------
        { "m3",      UnitSpec{ m3_to_m3,    Dims::volume } },
        { "m^3",     UnitSpec{ m3_to_m3,    Dims::volume } },
        { "L",       UnitSpec{ L_to_m3,     Dims::volume } },
        { "l",       UnitSpec{ L_to_m3,     Dims::volume } },
        { "mL",      UnitSpec{ mL_to_m3,    Dims::volume } },
        { "ml",      UnitSpec{ mL_to_m3,    Dims::volume } },

        // ----- mass → kg ------------------------------------------------
        { "kg",      UnitSpec{ kg_to_kg,    Dims::mass } },
        { "g",       UnitSpec{ g_to_kg,     Dims::mass } },
        { "t",       UnitSpec{ t_to_kg,     Dims::mass } },
        { "ton",     UnitSpec{ t_to_kg,     Dims::mass } },
        { "tonne",   UnitSpec{ t_to_kg,     Dims::mass } },

        // ----- temperature ---------------------------------------------
        //  K is multiplicative.  C and F are affine; we still register
        //  them in the table (with affine=true) so lookupUnit() sees
        //  them and the parser routes to affineToK().
        { "K",       UnitSpec{ 1.0,         Dims::temperature } },
        { "degC",    UnitSpec{ 1.0,         Dims::temperature, /*affine=*/true } },
        { "C",       UnitSpec{ 1.0,         Dims::temperature, /*affine=*/true } },
        { "Celsius", UnitSpec{ 1.0,         Dims::temperature, /*affine=*/true } },
        { "degF",    UnitSpec{ 1.0,         Dims::temperature, /*affine=*/true } },
        { "F",       UnitSpec{ 1.0,         Dims::temperature, /*affine=*/true } },
        { "Fahrenheit", UnitSpec{ 1.0,      Dims::temperature, /*affine=*/true } },

        // ----- velocity → m/s -------------------------------------------
        { "m/s",     UnitSpec{ 1.0,         Dims::velocity } },
        { "cm/s",    UnitSpec{ 1.0e-2,      Dims::velocity } },
        { "mm/s",    UnitSpec{ 1.0e-3,      Dims::velocity } },

        // ----- concentration → kmol/m³ ----------------------------------
        { "kmol/m3", UnitSpec{ 1.0,         Dims::concentration } },
        { "mol/m3",  UnitSpec{ 1.0e-3,      Dims::concentration } },
        { "mol/L",   UnitSpec{ 1.0,         Dims::concentration } },   // mol/L = kmol/m³
        { "mmol/L",  UnitSpec{ 1.0e-3,      Dims::concentration } },
        { "M",       UnitSpec{ 1.0,         Dims::concentration } },   // molar
        // an equivalent (eq) = one mole of CHARGE (= one mole of exchange sites
        // for a monovalent ion); numerically a mole, so eq/L reads as a
        // concentration -- the volumetric basis an ion-exchange CEC is quoted in.
        { "eq/L",    UnitSpec{ 1.0,         Dims::concentration } },
        { "meq/L",   UnitSpec{ 1.0e-3,      Dims::concentration } },

        // ----- molality → kmol/kg (solvent) ------------------------------
        //   Water analyses / electrolyte totals.  Canonical is kmol/kg
        //   (the kmol convention), so mol/kg carries the 1e-3.
        { "mol/kg",  UnitSpec{ 1.0e-3,      Dims::molality } },
        { "mmol/kg", UnitSpec{ 1.0e-6,      Dims::molality } },
        // exchange capacity per mass (eq = mole of charge; eq/kg = mol/kg)
        { "eq/kg",   UnitSpec{ 1.0e-3,      Dims::molality } },
        { "meq/kg",  UnitSpec{ 1.0e-6,      Dims::molality } },

        // ----- specific volume → m³/kg -----------------------------------
        //   A resin DOSE (litres of settled bed contacted per kg of water)
        //   is dimensionally a specific volume; canonical is m³/kg.
        { "m3/kg",   UnitSpec{ 1.0,         Dims::specificVolume } },
        { "L/kg",    UnitSpec{ 1.0e-3,      Dims::specificVolume } },
        { "mL/g",    UnitSpec{ 1.0e-3,      Dims::specificVolume } },

        // ----- density → kg/m³ ------------------------------------------
        { "kg/m3",   UnitSpec{ 1.0,         Dims::density } },
        { "g/cm3",   UnitSpec{ 1.0e3,       Dims::density } },
        //   Mass flux per volume (vapour loading of a kettle shell):
        //   kg/(s m3) = M L^-3 T^-1.
        { "kg/s/m3", UnitSpec{ 1.0,         Dimensions{ 1, -3, -1, 0, 0 } } },
        //   Mass flux (a thermosiphon's tubes): kg/(s m2) = M L^-2 T^-1; and
        //   the slope of a saturation line, K/Pa = M^-1 L T^2 Theta.
        { "kg/s/m2", UnitSpec{ 1.0,         Dimensions{ 1, -2, -1, 0, 0 } } },
        { "K/Pa",    UnitSpec{ 1.0,         Dimensions{ -1, 1, 2, 1, 0 } } },
        { "g/mL",    UnitSpec{ 1.0e3,       Dims::density } },
        //   Mass concentration of a solute (water-analysis lab sheets) is
        //   dimensionally a density.  `ppm` here is the w/v water-analysis
        //   convention (1 ppm = 1 mg/L, dilute aqueous) -- NOT a fraction;
        //   a dim-checked dimensionless lookup will refuse it loudly.
        { "mg/L",    UnitSpec{ 1.0e-3,      Dims::density } },
        { "g/L",     UnitSpec{ 1.0,         Dims::density } },
        { "ppm",     UnitSpec{ 1.0e-3,      Dims::density } },   // = mg/L (w/v)

        // ----- energy, power -------------------------------------------
        { "J",       UnitSpec{ 1.0,         Dims::energy } },
        { "kJ",      UnitSpec{ 1.0e3,       Dims::energy } },
        { "MJ",      UnitSpec{ 1.0e6,       Dims::energy } },
        { "W",       UnitSpec{ 1.0,         Dims::power } },
        { "kW",      UnitSpec{ 1.0e3,       Dims::power } },
        { "MW_power", UnitSpec{ 1.0e6,      Dims::power } },   // disambiguates from MPa
        // NOTE: molar-energy units (J/mol, kJ/mol, J/kmol, kJ/kmol) already
        // live further down -- Choupo's molarEnergy is J/mol NUMERICALLY.

        // ----- molar amount → kmol --------------------------------------
        { "mol",     UnitSpec{ 1.0e-3,      Dims::amount } },
        { "kmol",    UnitSpec{ 1.0,         Dims::amount } },

        // ----- membrane permeability  J_w = A_w · ΔP --------------------
        //   J_w in m/s, ΔP in Pa  →  A_w in m/(s·Pa).  We register
        //   `m/s/Pa` and `m/s/bar` so manufacturer data sheets in either
        //   convention can be expressed as named units.  Both convert
        //   into the same SI canonical [-1 2 1 0 0].
        { "m/s/Pa",  UnitSpec{ 1.0,    Dims::permeabilityWater } },
        { "m/s/bar", UnitSpec{ 1.0e-5, Dims::permeabilityWater } },

        // ----- viscosity → Pa·s -----------------------------------------
        { "Pa.s",    UnitSpec{ 1.0,         Dims::viscosity } },
        { "cP",      UnitSpec{ 1.0e-3,      Dims::viscosity } },   // centipoise
        //   The spellings measured liquid viscosities are printed in, for a
        //   table column (C398 slice (c)): mPa s (= cP) and uPa s, the unit of
        //   the evaluated water tables ("u" for the micro sign, which is not a
        //   word character of the dictionary tokenizer).
        { "mPa.s",   UnitSpec{ 1.0e-3,      Dims::viscosity } },
        { "uPa.s",   UnitSpec{ 1.0e-6,      Dims::viscosity } },

        // ----- diffusivity → m²/s (C398 slice (d): a liquid infinite-dilution datum) --
        //   cm2/s is the unit of the published tables (1e-4: the scale error
        //   a unit-less column would hide, THIRD ADDENDUM U2).
        { "m2/s",    UnitSpec{ 1.0,         Dims::diffusivity } },
        { "cm2/s",   UnitSpec{ 1.0e-4,      Dims::diffusivity } },

        // ----- overall heat-transfer coefficient → W/(m²·K) -------------
        //   Used by Evaporator (and any future two-stream heat
        //   exchanger).  Aliases keep the case files readable across
        //   conventions.
        { "W/(m^2.K)",  UnitSpec{ 1.0,      Dims::heatTransfer_h } },
        { "W/(m2.K)",   UnitSpec{ 1.0,      Dims::heatTransfer_h } },
        { "W/m^2/K",    UnitSpec{ 1.0,      Dims::heatTransfer_h } },
        { "W/m2/K",     UnitSpec{ 1.0,      Dims::heatTransfer_h } },
        { "kW/(m^2.K)", UnitSpec{ 1.0e3,    Dims::heatTransfer_h } },
        { "kW/(m2.K)",  UnitSpec{ 1.0e3,    Dims::heatTransfer_h } },

        // ----- area-specific thermal resistance -> m2.K/W ---------------
        //   A TEMA fouling factor, and the film/wall/fouling resistances an
        //   exchanger specification sheet publishes (2026-10-07, DEV.md 4c
        //   C48).  The spelling is made of tokenizer word characters only.
        { "m2.K/W",     UnitSpec{ 1.0,      Dims::thermalResistance } },

        // ----- thermal conductivity -> W/(m.K) ---------------------------
        //   A tube wall's conductivity on the same sheet; `W/(m.K)` would
        //   not survive the tokenizer (`(` is not a word character).
        { "W/m/K",      UnitSpec{ 1.0,      Dims::thermalCond } },

        // ----- the phase-change films of a designed column exchanger -----
        //   (2026-10-20, DEV.md 4c C124): a condensing or boiling film's
        //   latent heat per kg, the liquid's mass heat capacity, the surface
        //   tension a nucleate-boiling and a critical-heat-flux correlation
        //   read, and the heat flux a reboiler is held to.  Spellings made of
        //   tokenizer word characters only, like the two above.
        { "J/kg",       UnitSpec{ 1.0,      Dims::specificEnergy } },
        //   Comminution (2026-11-12, DEV.md 4c C361): a mill's specific
        //   energy in the unit the literature quotes it in (kWh per metric
        //   tonne), Bond's work index in its OWN unit (kWh per SHORT ton,
        //   907.18474 kg -- Wills & Napier-Munn p. 111), and the
        //   Herbst-Fuerstenau energy-specific rate S^E in t/kWh.
        { "kWh/t",        UnitSpec{ 3.6e6 / 1000.0,       Dims::specificEnergy } },
        { "kWh/shortTon", UnitSpec{ 3.6e6 / 907.18474,    Dims::specificEnergy } },
        { "t/kWh",        UnitSpec{ 1000.0 / 3.6e6,       Dimensions{ 0, -2, 2, 0, 0 } } },
        //   The same in SHORT tons (C361 slice 3): Herbst & Fuerstenau (1980)
        //   print k^E in (kWh/ton)^-1 and their circuit in TPH, US short tons.
        { "shortTon/kWh", UnitSpec{ 907.18474 / 3.6e6,    Dimensions{ 0, -2, 2, 0, 0 } } },
        { "shortTon/h",   UnitSpec{ 907.18474 / 3600.0,   Dims::massFlow } },
        { "J/kg/K",     UnitSpec{ 1.0,      Dims::heatCapacity } },
        //   A SPECIFIC heat capacity as laboratories and handbooks print it
        //   (C398 slice (c)); a molar Cp table in it is converted with the
        //   record's molar mass, and the conversion is printed.
        { "J/g/K",      UnitSpec{ 1.0e3,    Dims::heatCapacity } },
        //   The molar heat capacity in a spelling the dictionary tokenizer
        //   reads (`(` is not a word character, so `J/(mol.K)` cannot be
        //   written as a table column's unit).
        { "J/mol/K",    UnitSpec{ 1.0,      Dims::molarHeatCap } },
        { "N/m",        UnitSpec{ 1.0,      Dims::surfaceTension } },
        { "W/m2",       UnitSpec{ 1.0,      Dims::heatFlux } },
        //   A pressure gradient: the drop per metre a header is sized to (C199).
        { "Pa/m",       UnitSpec{ 1.0,      Dimensions{ 1, -2, -2, 0, 0 } } },

        // ----- molar mass → kg/kmol -------------------------------------
        { "kg/kmol", UnitSpec{ 1.0,         Dims::molarMass } },
        { "g/mol",   UnitSpec{ 1.0,         Dims::molarMass } },   // numerically equal

        // ----- molar energy ---------------------------------------------
        //   Convention: Choupo uses J/mol internally for molar enthalpies
        //   and Gibbs energies (it lines up with `constant::R = 8.314
        //   J/(mol*K)` and the existing dHf_298 / s_298.dat values).
        //   The Dims tag is `[1 2 -2 0 -1]` (molar energy on N=kmol);
        //   the conversion factors below reflect that the *canonical*
        //   numerical unit is J/mol, so J/kmol and kJ/mol scale relative
        //   to it.
        { "J/mol",   UnitSpec{ 1.0,         Dims::molarEnergy } },
        { "kJ/mol",  UnitSpec{ 1.0e3,       Dims::molarEnergy } },
        { "J/kmol",  UnitSpec{ 1.0e-3,      Dims::molarEnergy } },
        { "kJ/kmol", UnitSpec{ 1.0,         Dims::molarEnergy } },
        //   The THERMOCHEMICAL calorie, 4.184 J exactly (NIST SP 811, 2008,
        //   B.8): the unit a 1960s rate law writes its activation energy in
        //   (Dyson & Simon 1968, Eq 18).  A law that forms E/(R T) with both
        //   in calories sees the calorie's definition cancel; R gets the
        //   unit too, below, so the two never have to be mixed.
        { "cal/mol",  UnitSpec{ 4.184,      Dims::molarEnergy } },
        { "kcal/mol", UnitSpec{ 4184.0,     Dims::molarEnergy } },

        // ----- molar heat capacity → J/(mol*K) --------------------------
        { "J/(mol.K)",   UnitSpec{ 1.0,     Dims::molarHeatCap } },
        { "J/(kmol.K)",  UnitSpec{ 1.0e-3,  Dims::molarHeatCap } },
        { "kJ/(kmol.K)", UnitSpec{ 1.0,     Dims::molarHeatCap } },
        { "cal/mol/K",   UnitSpec{ 4.184,   Dims::molarHeatCap } },   // thermochemical, above; spelled like W/m2/K because ( ) are not word characters

        // ----- reaction rate (a `type expression` rate law's value) ------
        //   Per reactor volume, canonical kmol/(m3 s); per catalyst mass,
        //   canonical kmol/(kg s) -- numerically mol/(g s), the unit a
        //   heterogeneous rate constant is reported in.
        { "kmol/m3/s", UnitSpec{ 1.0,            Dims::reactionRate } },
        { "kmol/m3/h", UnitSpec{ 1.0 / 3600.0,   Dims::reactionRate } },
        { "mol/m3/s",  UnitSpec{ 1.0e-3,         Dims::reactionRate } },
        { "mol/L/s",   UnitSpec{ 1.0,            Dims::reactionRate } },
        { "kmol/kg/s", UnitSpec{ 1.0,            Dims::specificReactionRate } },
        { "kmol/kg/h", UnitSpec{ 1.0 / 3600.0,   Dims::specificReactionRate } },
        { "mol/g/s",   UnitSpec{ 1.0,            Dims::specificReactionRate } },
        { "mol/kg/s",  UnitSpec{ 1.0e-3,         Dims::specificReactionRate } },

        // ----- dimensionless / percent ----------------------------------
        { "-",       UnitSpec{ 1.0,         Dims::dimensionless } },
        { "%",       UnitSpec{ 1.0e-2,      Dims::dimensionless } },
        //  The SPELLED-OUT twin.  A laboratory sheet writes "+/- 2 percent"
        //  and a tolerance reads better spelled than punctuated
        //  (`closureTolerance 0.5 percent;`); same factor, same dimensions,
        //  so the two can never mean different things.
        { "percent", UnitSpec{ 1.0e-2,      Dims::dimensionless } },
        //  THE BASIS BELONGS TO THE WORD (C736 S2a): a summary prints a product's
        //  purity as `wt%` or `mol%`; the factor is the one of `%`, the word
        //  says which fraction (mass or mole) the author asked to read.
        { "wt%",     UnitSpec{ 1.0e-2,      Dims::dimensionless } },
        { "mol%",    UnitSpec{ 1.0e-2,      Dims::dimensionless } },
        //  THE PERCENTAGE POINT (DEV.md 4c C172).  The unit of a difference
        //  of two percentages: a membrane fit scores |R_model - R_measured|
        //  x 100 in rejection POINTS, never a per cent of the measured R
        //  (a relative error of a rejection near zero means nothing).  Same
        //  factor as `percent`, a different measure -- see UnitSpec::measure;
        //  `sameUnit` is what keeps a band declared in one from judging a
        //  statistic published in the other.
        { "points",  UnitSpec{ 1.0e-2,      Dims::dimensionless, false, "percentagePoint" } },
        { "kg/kg",   UnitSpec{ 1.0,         Dims::dimensionless } },   // mass ratio (e.g. dry resin per kg water)
        { "kg/t",    UnitSpec{ 1.0e-3,      Dims::dimensionless } },   // kg of one stream per metric tonne of another
        //  THE DEGREE OF ARC (2026-10-17, DEV.md 4c C75).  An angle is
        //  dimensionless and its canonical form is the radian, so `deg`
        //  converts to radians; a layout's wind bearing is read in degrees off
        //  a wind rose, and a reader that left the unit off would otherwise be
        //  read in radians -- which is why the layout REQUIRES the unit.
        { "deg",     UnitSpec{ 3.14159265358979323846 / 180.0, Dims::dimensionless } },
        //  THE RADIAN, the canonical form itself: a sizing sheet that publishes an
        //  angle in radians names the unit, and the sheet reader must accept the word.
        { "rad",     UnitSpec{ 1.0,         Dims::dimensionless } },
    };
    return t;
}

} // anonymous namespace

std::optional<UnitSpec> lookupUnit(const std::string& suffix)
{
    const auto& t = table();
    auto it = t.find(suffix);
    if (it == t.end()) return std::nullopt;
    return it->second;
}

bool sameUnit(const std::string& a, const std::string& b)
{
    const auto ua = lookupUnit(a);
    const auto ub = lookupUnit(b);
    if (!ua || !ub) return false;
    return ua->factor == ub->factor && ua->dims == ub->dims
        && ua->affine == ub->affine
        && std::string(ua->measure) == std::string(ub->measure);
}

scalar affineToK(scalar value, const std::string& suffix)
{
    auto s = lookupUnit(suffix);
    if (!s || !s->affine)
        throw std::runtime_error("units::affineToK: '" + suffix +
            "' is not an affine temperature unit (expected C / degC /"
            " Celsius / F / degF / Fahrenheit)");

    if (suffix == "C" || suffix == "degC" || suffix == "Celsius")
        return celsius_to_K(value);
    if (suffix == "F" || suffix == "degF" || suffix == "Fahrenheit")
        return fahrenheit_to_K(value);
    return std::nan("");
}

//  THE INVERSE, and it is here rather than in a caller for a reason.  A
//  report wanting to SHOW a kelvin value in degC needs the reverse of
//  affineToK; ComputedReport instead wrote its own conversion, forgot that
//  an affine unit has no factor, and printed the raw kelvin number under the
//  user's own label -- `T_out = 373.15 degC` for boiling water, in the CSV
//  and on the console.  Undetectable: the label is exactly what was asked
//  for and the number is plausible.
//
//  So the conversion has ONE home, both directions, and a caller cannot
//  half-implement it.
scalar fromSI(scalar si, const std::string& suffix)
{
    auto s = lookupUnit(suffix);
    if (!s)
        throw std::runtime_error("units::fromSI: unknown unit '" + suffix
            + "' -- a value cannot be shown in a unit the catalogue does not"
              " define (it would print the SI number under that label)");
    if (s->affine)
    {
        if (suffix == "C" || suffix == "degC" || suffix == "Celsius")
            return K_to_celsius(si);
        if (suffix == "F" || suffix == "degF" || suffix == "Fahrenheit")
            return K_to_fahrenheit(si);
        return std::nan("");
    }
    if (s->factor == 0.0)
        throw std::runtime_error("units::fromSI: unit '" + suffix
            + "' has a zero factor");
    return si / s->factor;
}

} // namespace Choupo::units
