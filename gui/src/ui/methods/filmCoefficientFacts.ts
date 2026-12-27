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
  filmCoefficientFacts -- what the chapter `film-coefficient` (BACKLOG C1062)
  says and draws.  THE ENGINE'S: filmCoefficientTable.json, runs of two shell
  and tube exchangers, a condenser and a boiler, recorded by
  bin/curate/c1062_film_rows.py.  THE RECORDER'S: `ROOM`, a pipe and a wire in
  still air, hand arithmetic on gas properties of a run.  THE PAGE'S: every
  function marked `page`.  No exchanger is computed here.
\*---------------------------------------------------------------------------*/

import table from "./filmCoefficientTable.json";

export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** `n` significant digits with the trailing zeros kept: 14.70, 0.8500. */
export const sig = (v: number, n = 3): string => (v === 0 ? "0" : Number(v.toPrecision(n)).toFixed(Math.max(0, n - 1 - Math.floor(Math.log10(Number(Math.abs(v).toPrecision(n)))))).replace("-", "−"));
/** A coefficient or a count with a thin space every three digits from ten thousand on, `n` significant digits. */
export const big = (v: number, n = 3): string => sig(v, n).replace(/^(\d{2,3})(\d{3})$/, "$1\u00a0$2");

// ---- the runs ------------------------------------------------------------------------------------------------

/** One exchanger run.  h W/(m2 K), R m2 K/W on the outer area, dP kPa (tubes) and dPs (shell), Q kW, volume m3/s of the tube side,
 *  fF Fanning factor of the pressure drop, fG the friction factor inside Gnielinski's law, De m of the shell side. */
export interface Run {
  hi: number; ho: number; U: number; Ri: number; Rw: number; Ro: number; Re: number; Pr: number; Nu: number; ReS: number; NuS: number; De: number;
  dP: number; dPs: number; Q: number; Tout: number; fF: number; fG: number; v: number; volume: number;
}
type Runs = Record<string, Run>;
export const BUNDLE = table.bundle;
export const GAS: Record<string, Runs> = table.gas, TUBE: Runs = table.tube, SHELL: Runs = table.shell;
export const WALLS: Record<"water" | "gas", Runs> = table.walls, WALL_K: Record<string, number> = table.wallK, HALVED: Runs = table.halved;
export const CONDENSING = table.condensing, BOILING = table.boiling, LAWS: Record<"Gnielinski" | "DittusBoelter", Run> = table.laws, TEXTBOOK = table.bench;
export const ROOM = table.room, WIRE_PEAK = table.room.wirePeak;

/** The flows of the gas cooler in the original case, kmol/h, and the recorded choices of the control. */
export const GAS_ASKED = "100", WATER_ASKED = "1500";
export const GAS_FLOWS: readonly string[] = ["25", "50", "100", "200"], WATER_FLOWS: readonly string[] = ["750", "1500", "3000", "6000"];
export const TIMES: readonly string[] = ["0.25", "0.5", "1", "2"];
export const cooler = (gas = GAS_ASKED, water = WATER_ASKED): Run => GAS[gas]![water]!;
/** The two exchangers of the original cases. */
export const NITROGEN = cooler(), WATERS = TUBE["1"]!;
export const at = (T: number): { cond: (typeof CONDENSING)[number]; boil: (typeof BOILING)[number] } => ({ cond: CONDENSING.find((r) => r.T === T)!, boil: BOILING.find((r) => r.T === T)! });
export const FIRST = <X,>(a: readonly X[]): X => a[0]!;
export const LAST = <X,>(a: readonly X[]): X => a[a.length - 1]!;

// ---- the page's arithmetic -------------------------------------------------------------------------------------

/** page: shares of the three resistances in their sum: tube side, wall, shell side. */
export const shares = (r: Run): [number, number, number] => { const s = r.Ri + r.Rw + r.Ro; return [r.Ri / s, r.Rw / s, r.Ro / s]; };
/** page: length of all the tubes of the gas cooler together, m, and their inner and outer surface, m2. */
export const TUBE_LENGTH = BUNDLE.tubes * BUNDLE.gasLength, AREA_IN = Math.PI * BUNDLE.Di * TUBE_LENGTH, AREA_OUT = Math.PI * BUNDLE.Do * TUBE_LENGTH;
/** page: resistances of the whole gas cooler, K/W, each with its own surface: inside film, wall, outside film.  The recorded ones are
 *  for one square meter outside, m2 K/W, so each is divided by the outer surface. */
export const whole = (r: Run): [number, number, number] => [r.Ri / AREA_OUT, r.Rw / AREA_OUT, r.Ro / AREA_OUT];
/** page: mean fall of temperature across each of the three, K: the recorded heat times the resistance. */
export const falls = (r: Run): [number, number, number] => { const [a, b, c] = whole(r); return [1000 * r.Q * a, 1000 * r.Q * b, 1000 * r.Q * c]; };
/** page: heat that the gas of the original case gives up for each kelvin it cools, kW/K, from two runs with the same gas flow. */
export const GAS_PER_KELVIN = (cooler(GAS_ASKED, "6000").Q - cooler(GAS_ASKED, "750").Q) / (cooler(GAS_ASKED, "750").Tout - cooler(GAS_ASKED, "6000").Tout);
/** page: thickness of the equivalent still layer of the tube side, D/Nu, m, and conductivity h D/Nu, W/(m K). */
export const layerIn = (r: Run): number => BUNDLE.Di / r.Nu;
export const kIn = (r: Run): number => r.hi * layerIn(r);
/** page: the same outside the tubes, on Kern's equivalent diameter. */
export const layerOut = (r: Run): number => r.De / r.NuS;
export const kOut = (r: Run): number => r.ho * layerOut(r);
/** page: the viscous sublayer of the tube side, 5 nu/u* = 5 D/(Re sqrt(f/2)) with the Fanning factor of the run, m. */
export const sublayer = (r: Run): number => (5 * BUNDLE.Di) / (r.Re * Math.sqrt(r.fF / 2));
/** page: power against friction, pressure drop times volume flow, kW. */
export const power = (r: Run): number => r.dP * r.volume;
/** page: exponent of a power law between two values. */
export const slope = (x0: number, x1: number, y0: number, y1: number): number => Math.log(y1 / y0) / Math.log(x1 / x0);
/** page: share of the wall's momentum and of the wall's heat, f/8 and Nu/(Re Pr^(1/3)). */
export const analogy = (r: Run): { heat: number; friction: number } => ({ heat: r.Nu / (r.Re * Math.cbrt(r.Pr)), friction: r.fG / 8 });
/** page: U of a run whose tube-side coefficient is multiplied by `m`. */
export const withFilm = (r: Run, m: number): number => 1 / (r.Ri / m + r.Rw + r.Ro);
/** page: 10 kW more against friction in the gas cooler, on the power laws between the original gas flow and twice that flow: the factors
 *  of the flow, of the film and of the heat, and the overall coefficient; and the overall coefficient with no water film at all. */
export const TEN_KW = ((): { before: number; flow: number; film: number; U: number; heat: number; noWater: number } => {
  const a = cooler(), b = cooler("200"), before = power(a), law = (of: (r: Run) => number, x: number): number => x ** slope(1, 2, of(a), of(b));
  const flow = ((before + 10) / before) ** (1 / slope(1, 2, power(a), power(b))), film = law((r) => r.hi, flow);
  return { before, flow, film, U: withFilm(a, film), heat: law((r) => r.Q, flow), noWater: 1 / (a.Ri + a.Rw) };
})();
/** page: superheat at which the cubic law of the runs reaches the critical flux, K, and the coefficient there. */
export const CEILING = ((): { dT: number; h: number } => { const r = LAST(BOILING), dT = r.dT * Math.cbrt(r.qMax / r.q); return { dT, h: r.qMax / dT }; })();
/** page: the temperature of the outside of a coat, degC. */
export const celsius = (K: number): number => K - 273.15;
export const coat = (kind: "pipe" | "wire", mm: number): (typeof ROOM.pipe)[number] => ROOM[kind].find((r) => r.mm === mm)!;
/** page: the rule k/h for the radius beyond which more coat loses less heat, m, with the coefficient of a recorded coat. */
export const ruleRadius = (r: { hc: number; hr: number }): number => ROOM.input.kRubber / (r.hc + r.hr);

/** The films of the chapter: conductivity W/(m K), equivalent still layer m and coefficient, each at its two ends. */
export interface Film { id: string; name: string; k: number; layer: readonly [number, number]; h: readonly [number, number]; hand?: boolean }
export const FILMS: readonly Film[] = ((): Film[] => {
  const pair = (id: string, name: string, k: number, a: number, b: number): Film => ({ id, name, k, h: [a, b], layer: [k / a, k / b] });
  const c = CONDENSING, b = BOILING, bare = ROOM.bare;
  return [
    { ...pair("still", "still air around a warm pipe, by hand", bare.k, bare.h, bare.h), hand: true },
    pair("nitrogen", "nitrogen in the tubes", kIn(NITROGEN), cooler("25").hi, cooler("200").hi),
    pair("across", "water across the tubes", kOut(WATERS), cooler("100", "750").ho, SHELL["2"]!.ho),
    pair("tubes", "water in the tubes", kIn(WATERS), TUBE["0.25"]!.hi, TUBE["2"]!.hi),
    pair("condensing", "steam condensing on a tube", FIRST(c).k, FIRST(c).h, LAST(c).h),
    pair("boiling", "water boiling on a tube", FIRST(b).k, FIRST(b).h, LAST(b).h),
  ];
})();
