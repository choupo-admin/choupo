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
  gasEmissionsFacts -- what the chapter `gas-emissions` (BACKLOG C206) says and
  draws.  THE ENGINE'S: gasEmissionsTable.json, native runs recorded by
  bin/curate/c206_gas_rows.py.  THE PAGE'S: concentrations at a reference
  oxygen, the destruction that a limit asks for, heat returned by an exchanger,
  the reading of ice, Carnot's least work, interpolations; every function marked
  `page`.  QUOTED: the levels of one EU decision, one manual of the US EPA and
  one card of NIOSH.  The 99.99 % destruction of `LEFT` is DECLARED.
\*---------------------------------------------------------------------------*/

import table from "./gasEmissionsTable.json";

export { f, g, k, sci } from "./effluentTreatmentFacts.js";

// ---- the engine's rows ------------------------------------------------------------------------------

export const MOLAR = table.molar, STOICH_O2 = table.stoichiometricO2, DESTROYED = table.destroyed, HOLD = table.hold;
export const PURGE = table.streams.hda, FLASH = table.streams.acetonePlant, AMMONIA_GAS = table.streams.ammonia;
export type Burn = (typeof table.burn)[number];
export type Left = (typeof table.left)[number];
export type Cold = (typeof table.cold)[number];
export type Wash = (typeof table.wash)[number];
export type Clock = (typeof table.clock)[number];
export type Vessel = (typeof table.ammonia)[number];
export const BURN: readonly Burn[] = table.burn, LEFT: readonly Left[] = table.left, COLD_RUNS: readonly Cold[] = table.cold, WASH: readonly Wash[] = table.wash, CLOCK: readonly Clock[] = table.clock;
export const LEAN = table.lean, NO_AT = table.noAt, HEAT_OF = table.heatOf, METHANE_KW = table.methaneKW, DUST = table.dust, TSA = table.tsa;
/** The vessels between 1100 and 1500 K; colder ones do nothing. */
export const VESSELS: readonly Vessel[] = table.ammonia.filter((r) => r.t >= 1100);
export const burn = (ratio: number): Burn => BURN.find((r) => r.ratio === ratio)!;
export const left = (ratio: number): Left => LEFT.find((r) => r.ratio === ratio)!;
export const vessel = (t: number): Vessel => VESSELS.find((r) => r.t === t)!;
export const clock = (t: number): Clock => CLOCK.find((r) => r.t === t)!;
export const wash = (height: number, water = 120): Wash => WASH.find((r) => r.height === height && r.water === water)!;
export const heat = (ratio: number, t: number): number => table.heat.find((r) => r.ratio === ratio && r.t === t)!.kW;
/** bar: the plant's own pressure, one atmosphere, and ten bar. */
export const PRESSURES = [1.0132, 2.6345, 10] as const;
export const cold = (t: number, p: number = 2.6345): Cold => COLD_RUNS.find((r) => r.t === t && r.p === p)!;
export const coldLine = (p: number): readonly Cold[] => COLD_RUNS.filter((r) => r.p === p).slice().sort((a, b) => a.t - b.t);

// ---- quoted ---------------------------------------------------------------------------------------------

/** Commission Implementing Decision (EU) 2022/2427, annex: mg/Nm3, dry, daily average or average over the sampling period. */
export const LEVELS = {
  tvoc: [1, 20], tvocRecovery: 30, recoveryAbatement: 95, benzene: [0.5, 1], benzeneFlow: 1, dust: [1, 5], dustOther: 20, noxOxidizer: [5, 130], noxPrecursor: 200, noxFurnace: [30, 150],
  nh3: [2, 10], slip: [0.5, 8], refOxygen: 3, preconcentrate: 1, windowC: [800, 1000],
} as const;
/** NIOSH Pocket Guide, acetone: lower explosive limit in air, vol %, and freezing point, degF. */
export const LEL = 2.5, FREEZE_F = -140;
/** EPA Cost Manual, section 3.2, chapter 2: the part of that limit a vent is usually kept under; the lowest strength, as a part of it, at which some regenerative units need no fuel;
 *  99.99 % of benzene in 1 s, theoretical, degF; the field rule, degF, s and %. */
export const EPA = { quarter: 0.25, regenerative: [0.03, 0.1], benzeneF: 1350, fieldF: 1600, fieldS: 0.75, fieldPercent: 98 } as const;
export const kelvin = (fahrenheit: number): number => (fahrenheit + 459.67) / 1.8;

// ---- sections 1 and 2: streams and concentrations -----------------------------------------------------------

export const M = { ...PURGE.mw, ...FLASH.mw, NH3: 17.031, NO2: 46.005, CO2: 44.01, C: 12.011, air: 0.21 * 31.998 + 0.79 * 28.013 };
export const sum = (q: Record<string, number>): number => Object.values(q).reduce((a, b) => a + b, 0);
const dryOf = (q: Record<string, number>): number => sum(q) - (q.water ?? 0);
/** page: mg/Nm3 dry from kg/h and kmol/h of dry gas. */
export const mgNm3 = (kg: number, dryKmol: number): number => 1e6 * kg / (MOLAR * dryKmol);
/** page: mg/Nm3 of a substance from its ppm in the gas. */
export const fromPpm = (ppm: number, mass: number): number => ppm * mass / MOLAR;
export const PURGE_BENZENE = PURGE.kmol.benzene * PURGE.mw.benzene, PURGE_DRY = dryOf(PURGE.kmol), PURGE_MG = mgNm3(PURGE_BENZENE, PURGE_DRY);
export const FLASH_ACETONE = FLASH.kmol.acetone * FLASH.mw.acetone, FLASH_DRY = dryOf(FLASH.kmol), FLASH_MG = mgNm3(FLASH_ACETONE, FLASH_DRY);
/** page: mass of carbon in 1 mg of acetone, and the carbon of the two solvents of the gas, mg/Nm3. */
export const CARBON_SHARE = 3 * M.C / FLASH.mw.acetone;
export const CARBON_OF = { acetone: mgNm3(FLASH.kmol.acetone * 3 * M.C, FLASH_DRY), isopropanol: mgNm3(FLASH.kmol.isopropanol * 3 * M.C, FLASH_DRY) } as const;
export const NH3_MOL = AMMONIA_GAS.nh3 / M.NH3 / AMMONIA_GAS.kmol;

/** page: the correction to a reference oxygen, from an air balance. */
export const corrected = (c: number, o2: number, ref: number = LEVELS.refOxygen): number => c * (21 - ref) / (21 - o2);
/** page: dry flue gas of the purge with just enough air, kmol/h: its CO2 and the nitrogen of that air. */
export const V0 = LEFT[0]!.co2 / 100 * LEFT[0]!.dry + STOICH_O2 * 79 / 21;
/** page: air ratio that leaves the reference oxygen in the dry gas, and that gas. */
export const V_REF = V0 * 21 / (21 - LEVELS.refOxygen);
export const RATIO_REF = 1 + (V_REF - V0) / (STOICH_O2 / 0.21);

// ---- section 3: burning the purge ------------------------------------------------------------------------------

/** page: mg/Nm3 of benzene if NOTHING of it burned, and the part the flame must destroy to reach `limit`.  `dry` is the gas in which the level is read:
 *  the measured gas for an oxidizer, V_REF for a furnace, whose reading is corrected to the reference oxygen. */
export const unburned = (dry: number): number => mgNm3(PURGE_BENZENE, dry);
export const mustDestroy = (dry: number, limit: number = LEVELS.benzene[1]): number => 1 - limit / unburned(dry);
export const AIR_PER_KG = burn(2.5).air * M.air / PURGE.kg, FURNACE_AIR_PER_KG = RATIO_REF * STOICH_O2 / 0.21 * M.air / PURGE.kg;
export const CO2_KG = burn(2.5).co2 * M.CO2, CO2_PER_KG = CO2_KG / PURGE.kg;
/** page: mean molar heat capacity of the cold mixture from the run at air ratio 2.5, J/(mol K), and the flame at another ratio with it. */
export const CP_MEAN = left(2.5).warm * 3600 / (left(2.5).feed * (1123.15 - 298.15));
export const handFlame = (ratio: number): number => 298.15 + left(ratio).react * 3600 / (left(ratio).feed * CP_MEAN);

// ---- section 4: a lean vent ---------------------------------------------------------------------------------------

const first = LEAN[0]!, last = LEAN[LEAN.length - 1]!;
/** page: the straight line through the runs: kW = LINE.a - LINE.b g. */
export const LINE = (() => { const b = (first.kW - last.kW) / (last.g - first.g); return { a: first.kW + b * first.g, b }; })();
export const RISE = (LEAN[2]!.t - 298.15) / LEAN[2]!.g;
/** page: heat to be bought when an exchanger returns the part r of the heat that warms the gas, kW. */
export const bought = (gm3: number, r = 0): number => LINE.a * (1 - r) - LINE.b * gm3;
export const selfSustaining = (r = 0): number => LINE.a * (1 - r) / LINE.b;
export const VENT_NM3 = 1000 * MOLAR;
/** page: methane for the vent with 1 g/Nm3 and no exchanger. */
export const FUEL = (() => { const kmol = first.kW / METHANE_KW, kg = kmol * PURGE.mw.CH4; return { kmol, kg, perKg: kg / first.kg, co2PerKg: (kmol * M.CO2 + first.co2) / first.kg }; })();
/** page: the lower explosive limit of acetone in g/Nm3, and a quarter of it. */
export const LEL_G = LEL / 100 * FLASH.mw.acetone / MOLAR * 1000, QUARTER_G = EPA.quarter * LEL_G;
export const RICHER = TSA.rich.co2 / TSA.feed.co2;
/** page: heat that warms the air of the vent once a bed has left it RICHER times smaller, and what is then to be bought at the first strength; the heat that empties the bed is not in it. */
export const RICH_WARM = LINE.a / RICHER, RICH_KW = RICH_WARM - LINE.b * first.g;

// ---- section 5: NO ---------------------------------------------------------------------------------------------------

/** page: K of 1/2 N2 + 1/2 O2 = NO turned round from the run at 1000 K, and equilibrium NO by hand at that temperature. */
export const G_NO = 77.8;                                          // kJ/mol at 1000 K, NIST-JANAF, a second route
export const NO_BY_HAND = (() => { const r = burn(2.5), K = Math.exp(-G_NO * 1000 / (8.314 * 1000)), n2 = (r.air * 0.79) / r.wet, o2 = r.o2 / 100 * r.dry / r.wet, wet = 1e6 * K * Math.sqrt(n2 * o2); return { K, n2, o2, wet, dry: wet * r.wet / r.dry }; })();

/** page: factor by which 50 K more multiply what one second makes, between two temperatures of the clock. */
export const perFifty = (a: number, b: number): number => Math.pow(clock(b).s1 / clock(a).s1, 50 / (b - a));

// ---- section 6: ammonia --------------------------------------------------------------------------------------------------

export const NOX_IN = VESSELS[0]!.nox;
export const noxMg = (ppm: number): number => fromPpm(ppm, M.NO2), nh3Mg = (ppm: number): number => fromPpm(ppm, M.NH3);
export const BEST = VESSELS.reduce((a, b) => (b.nox < a.nox ? b : a));
export const SLIP_PPM = LEVELS.slip[1] * MOLAR / M.NH3, NOX_PPM = LEVELS.noxOxidizer[1] * MOLAR / M.NO2;
/** page: the vessels that meet both levels. */
export const BOTH = VESSELS.filter((r) => r.nox <= NOX_PPM && r.nh3 <= SLIP_PPM);
export const together = (t: number): number => noxMg(vessel(t).nox) + nh3Mg(vessel(t).nh3);

// ---- section 7: cold --------------------------------------------------------------------------------------------------------

export const FREEZE = kelvin(FREEZE_F);
export const recovered = (r: Cold): number => FLASH_ACETONE - r.acetone;
/** page: the line through the two coldest runs in ln(mg C) against 1/T, carried on to a level. */
export const reaches = (level: number, p: number = 2.6345): number => {
  const [a, b] = coldLine(p), slope = Math.log(b!.carbon / a!.carbon) / (1 / b!.t - 1 / a!.t); return 1 / (1 / a!.t + Math.log(level / a!.carbon) / slope);
};
/** page: least work of a refrigerator that rejects heat at 298 K, kW. */
export const leastWork = (r: Cold, t0 = 298): number => r.kW * (t0 / r.t - 1);
/** page: vapor pressure of ice, Pa, from the triple point and the heat of sublimation 51.06 kJ/mol. */
export const ICE = (t: number): number => 611.7 * Math.exp(-51060 / 8.314 * (1 / t - 1 / 273.16));
/** page: pressure of water vapor over the condensate of a run, as a part of that of ice. */
export const nearIce = (r: Cold): number => r.waterLeft / r.wet * r.p * 1e5 / ICE(r.t);
/** page: heat of burning the hydrogen that leaves the condenser, MW. */
export const HYDROGEN_MW = FLASH.kmol.H2 * HEAT_OF.H2 / 3600;

// ---- section 8: washing -------------------------------------------------------------------------------------------------------

export const perMeter = (h: number): number => wash(h).mg / wash(h + 1).mg;
/** page: bed height for a level, on the straight line between 4 and 5 m. */
export const heightFor = (mg: number): number => 4 + Math.log(wash(4).mg / mg) / Math.log(wash(4).mg / wash(5).mg);
export const WATER_KG = 120 * FLASH.mw.water, WATER_PER_KG = WATER_KG / wash(4).nh3Kg, NH3_WT = wash(4).nh3Kg / wash(4).liquidKg;
export const DUST_NEEDED = 1 - LEVELS.dust[1] / DUST.baghouse.in;

// ---- the last problem: two gases in one furnace --------------------------------------------------------------------------------------

/** page: the gas that leaves the condenser at 253 K burned beside the purge; its dry gas less its acetone is hydrogen. */
export const SHARED = (() => {
  const c = cold(253), acetone = c.acetone / FLASH.mw.acetone, h2 = c.dry - acetone, n2 = (h2 / 2 + 4 * acetone) * 79 / 21, co2 = 3 * acetone, v0 = V0 + n2 + co2, dry = v0 * 21 / (21 - LEVELS.refOxygen);
  return { h2, acetone, n2, co2, v0, dry, need: mustDestroy(dry) };
})();
