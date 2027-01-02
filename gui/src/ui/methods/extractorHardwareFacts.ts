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
  extractorHardwareFacts -- the numbers of the chapter `extractor-hardware`
  (BACKLOG C218, C219).  THE ENGINE'S: the cascades and the densities and
  viscosities of their liquids, in extractorHardwareTable.json.  THE PAGE'S: the
  drop, the slip relation, the flooding point, the diameter and the settler,
  worked in bin/curate/c218_extractor_rows.py because the engine sizes no
  extractor, and every function marked `page` here, which repeats one step of
  that arithmetic so that a card can show its working.
\*---------------------------------------------------------------------------*/

import table from "./extractorHardwareTable.json";
import { f, g } from "./diffusionFilmsFacts.js";

export { f, g };

export type Choice = "solvent" | "water";
export type CurveId = "0.2" | "solvent" | "1" | "water" | "5";
export interface DesignRow { VK: number; part: number; Vdf: number; Vcf: number; area: number; D: number; phi: number }
export interface Run { run: number; Qc: number; Qd: number; rpm: number; d32: number; phi: number; slipPrinted: number; areaPrinted: number; extracted: number; Vc: number; Vd: number; slip: number; VK: number; area: number; part: number; phiFromMean?: number }

export const CASCADE = table.cascade, STOP = table.stop, STREAMS = table.streams, ENDS = table.ends, SOLVENT = table.solvent, HETS_RUN = table.hets;
export const PAIR = table.pair, DROPS = table.drops, DROP_CURVE = table.dropCurve, RISE = table.rise, DESIGN = table.design, TOLUENE = table.toluene, TENSION = table.tension, READ_HETS = table.readHets, TESTS = table.tests, EFFICIENCY = table.efficiency;
export const CURVES = table.flood.curves, CURVE_VK = table.flood.VK, RUNS: readonly Run[] = table.measured.runs, MEAN_VK = table.measured.meanVK, RUN_SECTION = table.measured.section, RUN_DIAMETER = table.measured.diameter;

export const pct = (v: number, d = 0): string => f(100 * v, d);
export const t = (kg: number, d = 1): string => f(kg / 1000, d);
export const cascade = (N: number): (typeof CASCADE)[number] => { const c = CASCADE.find((r) => r.N === N); if (!c) throw new Error(`no accepted run with ${N} stages`); return c; };
export const drop = (d: number): (typeof DROPS)[number] => { const r = DROPS.find((q) => q.d === d); if (!r) throw new Error(`no drop of ${d} mm`); return r; };
export const ratio = (r: number): (typeof SOLVENT)[number] => { const q = SOLVENT.find((s) => s.ratio === r); if (!q) throw new Error(`no run at ${r}`); return q; };
export const curve = (id: CurveId): (typeof CURVES)[number] => CURVES.find((c) => c.id === id)!;
export const run = (n: number): Run => RUNS[n - 1]!;
export const PARTS: readonly number[] = [0.4, 0.5, 0.6, 0.7], VKS: readonly number[] = [100, 50, 20];
export function pick(rows: readonly DesignRow[], VK: number, part = 0.5): DesignRow { const r = rows.find((q) => q.VK === VK && Math.abs(q.part - part) < 1e-9); if (!r) throw new Error(`no design at ${VK} and ${part}`); return r; }
export const design = (c: Choice, VK: number, part = 0.5): DesignRow => pick(DESIGN[c].rows, VK, part);

/** page: diameter for any characteristic velocity (mm/s); at one flow ratio and part of flood it goes with V_K to the power -1/2. */
export const diameterAt = (c: Choice, VK: number, part = 0.5): number => design(c, 100, part).D * Math.sqrt(100 / VK);
/** page: surface of drops of d mm in a cubic meter of column, m2/m3. */
export const areaOf = (phi: number, d: number): number => (6000 * phi) / d;
/** page: holdup at the top of the curve for a ratio V_c/V_d. */
export const phiFlood = (R: number): number => 2 / (3 + Math.sqrt(1 + 8 * R));
/** page: slip of the two liquids, in the unit of the two superficial velocities. */
export const slip = (Vd: number, Vc: number, phi: number): number => Vd / phi + Vc / (1 - phi);

/** The seven runs at one rotor speed and the four at one pair of flows. */
export const AT_180 = RUNS.filter((r) => r.rpm === 180), BY_SPEED = RUNS.filter((r) => r.Qc === 36 && r.Qd === 36);
/** page: largest deviation of the holdup that one characteristic velocity gives, as a fraction. */
export const holdupOff = Math.max(...AT_180.map((r) => Math.abs(r.phiFromMean! / r.phi - 1)));

/** page: the heights that the ends of the read HETS give to five stages, m. */
export const HETS_LOW = Math.min(...READ_HETS.map((h) => h.low)), HETS_HIGH = Math.max(...READ_HETS.map((h) => h.high));
/** Columns tested with the liquids of the chapter: ends of their HETS, m, and of the diameters that their throughputs give, m. */
export const OWN_LOW = Math.min(...TESTS.map((q) => q.hets)), OWN_HIGH = Math.max(...TESTS.map((q) => q.hets)), TEST_D_LOW = Math.min(...TESTS.map((q) => q.D)), TEST_D_HIGH = Math.max(...TESTS.map((q) => q.D));
/** The widest of them, fed with water of almost the acid content of the example. */
export const NEAREST = TESTS.reduce((a, b) => (b.width > a.width ? b : a));
/** page: number of real units for N ideal stages at an efficiency. */
export const units = (N: number, eff: number): number => Math.ceil(N / eff - 1e-9);

/** page: one settler that gives drops of d mm the time to rise the recorded half meter. */
export const TOTAL_M3 = STREAMS.extract.m3 + STREAMS.feed.m3;
export const settler = (d: number): { minutes: number; volume: number; floor: number } => { const s = drop(d).seconds, volume = (TOTAL_M3 * s) / 3600; return { minutes: s / 60, volume, floor: volume / RISE }; };
export const time = (s: number): string => (s < 100 ? `${g(s, 2)} s` : `${g(s / 60, 2)} min`);
export const DECLARED_HETS: readonly number[] = [0.2, 0.5, 1];

/** The design of the chapter, solvent as drops at half of flooding: ideal stages, declared HETS, m, and the characteristic velocity of its middle, mm/s. */
export const BASE = { N: 5, HETS: 0.5, VK: 50, part: 0.5 } as const;
/** page: its height, m; the allowed velocity of the drops, mm/s; and the diameter, m; the last two at the three declared characteristic velocities, slowest drops first. */
export const HEIGHT = BASE.N * BASE.HETS;
const byDrops = [...VKS].reverse().map((v) => design("solvent", v, BASE.part));
export const ALLOWED = byDrops.map((r) => r.part * r.Vdf), DIAMETERS = byDrops.map((r) => r.D);
/** page: the design with both flows doubled at the same ratio, drop speed and part of flooding: section, m2, and diameter, m. */
export const DOUBLED = ((): { area: number; D: number } => { const area = 2 * design("solvent", BASE.VK, BASE.part).area; return { area, D: Math.sqrt((4 * area) / Math.PI) }; })();
