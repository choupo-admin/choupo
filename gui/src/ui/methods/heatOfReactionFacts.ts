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
  heatOfReactionFacts -- what the chapter `heat-of-reaction` (BACKLOG C288)
  says and draws.  THE ENGINE'S: heatOfReactionTable.json, native runs recorded
  by bin/curate/c288_reaction_heat_rows.py; the heat of neutralization and the
  boiling of acetic acid are those of calorimetryFacts.ts.  THE LITERATURE'S:
  `STATED`, `RATE_LAW`, the measured rises of `OXIDE` as the shipped cases quote them, `PARKER`, and
  the checks the component records carry.  THE PAGE'S: every value marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./heatOfReactionTable.json";
import type { PanelKnob } from "./knobPanel.js";
import { NEUTRAL, PARKER, boil, f, g } from "./calorimetryFacts.js";

export { NEUTRAL, PARKER, f, g };
export const R = 8.314462618, T25 = 298.15;
export type ReactionId = keyof typeof table.heats.liquid;
export type SpeciesId = (typeof table.heats.formation)[number]["species"];

// ---- the engine's rows ------------------------------------------------------------------------------

export const TEMPS: readonly number[] = table.heats.T;
export const TANK = table.tank, BATCH = table.batch, MISSING = table.missing, FAILURE = table.failure;
export const heat = (phase: "gas" | "liquid", id: ReactionId, T: number): number => table.heats[phase][id][TEMPS.indexOf(T)]!;
export const heatsOf = (phase: "gas" | "liquid", id: ReactionId): readonly number[] => table.heats[phase][id];
export const NAMES: Readonly<Record<string, string>> = {
  methanol: "methanol", aceticAcid: "acetic acid", methylAcetate: "methyl acetate", water: "water", ethanol: "ethanol", ethylAcetate: "ethyl acetate",
  ethyleneOxide: "ethylene oxide", ethyleneGlycol: "ethylene glycol",
};
/** page: `latent` is the enthalpy of the gas less that of the liquid at 298.15 K. */
export const SPECIES = table.heats.formation.map((s) => ({ ...s, name: NAMES[s.species]!, latent: s.gas - s.liquid }));
export const species = (id: string): (typeof SPECIES)[number] => SPECIES.find((s) => s.species === id)!;

export const ESTER = [{ s: species("methanol"), nu: -1 }, { s: species("aceticAcid"), nu: -1 }, { s: species("methylAcetate"), nu: 1 }, { s: species("water"), nu: 1 }] as const;
export const GLYCOL = [{ s: species("ethyleneOxide"), nu: -1 }, { s: species("water"), nu: -1 }, { s: species("ethyleneGlycol"), nu: 1 }] as const;
type Terms = readonly { s: (typeof SPECIES)[number]; nu: number }[];
/** page: products less reactants. */
export const hess = (t: Terms, of: (s: (typeof SPECIES)[number]) => number): number => t.reduce((a, x) => a + x.nu * of(x.s), 0);
/** page: the tolerances added as independent errors, one for each species that states one. */
export const spread = (t: Terms): number => Math.sqrt(t.reduce((a, x) => a + (x.s.tolerance ?? 0) ** 2, 0));

// ---- the literature's, as shipped cases quote it --------------------------------------------------------

/** kJ/mol: steady/distillation/column05_reactive_methylacetate, README, from Pöpken, Götze and Gmehling (2000); the slope of the equilibrium constant. */
export const STATED = TANK.stated.declared, STATED_K = 38.7;
/** kJ/mol: activation energies of the forward and the reverse step, constant/reactions of the tank, Table 11 of the same paper. */
export const RATE_LAW = { Ea: 60.47, EaRev: 63.73, heat: 60.47 - 63.73 } as const;
/** kJ/mol: heat of vaporization of acetic acid at its boiling point, to its real vapor. */
export const ACID_BOILING = boil("aceticAcid").Hvap / 1000;

/** K: rise of the hydration of propylene oxide at complete conversion with no heat lost, measured in an insulated vessel and in the running reactor by
 *  Furusawa, Nishimura and Miyauchi (1969), as the case quotes them; and the engine's own. */
export const OXIDE = { ...table.oxide, rise: table.oxide.ceiling - table.oxide.feed, vessel: 45.5, running: 48.6 } as const;

// ---- page arithmetic ----------------------------------------------------------------------------------------

export const LIQ = heat("liquid", "methylAcetate", T25), GAS = heat("gas", "methylAcetate", T25);
export const HYDRATION = heat("liquid", "glycol", T25), HYDRATION_GAS = heat("gas", "glycol", T25);
export const ESTER_SPREAD = spread(ESTER), HYDRATION_SPREAD = spread(GLYCOL);
export const HYDRATION_CHECK = hess(GLYCOL, (s) => s.check!);
export const ESTER_SIZE = ESTER.reduce((a, x) => a + Math.abs(x.s.liquid), 0);
/** The heat with the measured enthalpy of formation wherever a record carries one. */
export const ESTER_CHECK = hess(ESTER, (s) => s.check ?? s.liquid);
/** The change of the equilibrium constant between two temperatures for a heat in kJ/mol. */
export const ratioK = (dH: number, T1: number, T2: number): number => Math.exp(-dH * 1000 / R * (1 / T2 - 1 / T1));
/** The heat, kJ/mol, that a ratio of two equilibrium constants stands for. */
export const heatFromRatio = (ratio: number, T1: number, T2: number): number => -R * Math.log(ratio) / (1 / T2 - 1 / T1) / 1000;
export const kWperKmolh = (dH: number): number => dH / 3.6;
export const EXTENT = TANK.shipped.extent, DUTY = TANK.shipped.Q;
/** The duty with the declared heat in place of the tables' one. */
export const corrected = (difference: number): number => DUTY + EXTENT * difference;

export const CP = table.heats.cp;
export const COLD = (() => {
  const a = BATCH.adiabatic, left = a.total / 2 - a.moles, dH = heat("liquid", "ethylAcetate", a.T0);
  const C = (left * (CP.ethanol + CP.aceticAcid) + a.moles * (CP.ethylAcetate + CP.water)) / 1000;     // kJ/K, the charge as it ends
  return { left, dH, C, released: -a.moles * dH, rise: -a.moles * dH / C };
})();

export const FAIL = (() => {
  const base = FAILURE.rows.find((r) => r.factor === 1)!, T0 = 330;
  const rise = base.T - T0, limit = 1 + (FAILURE.boiling - base.T) / rise;
  const converted = base.removed / -base.heat, left = FAILURE.charge[1]!.moles - converted, C = FAILURE.charge.reduce((a, c) => a + c.moles * c.cp, 0) / 1000;   // mol, mol, kJ/K
  return { base, T0, rise, limit, converted, left, C, hand: left * -base.heat / C };
})();

// ---- the controls ------------------------------------------------------------------------------------------------

export const SHIFTED = table.shifted;
export const SHIFT_KNOB: PanelKnob & { def: number } = {
  id: "formationShift", label: "error in the enthalpy of formation of methyl acetate", unit: "kJ/mol", min: -5, max: 5, step: 1, def: 0,
  why: "eleven recorded runs; the record of methyl acetate allows an error of 4.7 kJ/mol",
};
export const DECLARED = [...TANK.grid].sort((a, b) => a.declared - b.declared);
export const DECLARED_KNOB: PanelKnob & { def: number } = {
  id: "declaredHeat", label: "declared heat of reaction at 298.15 K", unit: "kJ/mol", min: -8, max: -4, step: 1, def: -6,
  why: "five recorded runs of the tank, one for each declared value",
};
