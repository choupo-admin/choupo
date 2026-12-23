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
  isopiesticFacts -- what the chapter `isopiestic-method` (BACKLOG C1046) says
  and draws.  THE ENGINE'S: isopiesticTable.json, native runs recorded by
  bin/curate/c1046_isopiestic_rows.py.  THE LITERATURE'S: the molalities that
  Stokes weighed (in the same table, with their source), the evaluated NaCl rows
  shipped with pitzer_gamma_hamer_wu, and `SERIES`, the ranges of the
  measurements on NaCl.  THE PAGE'S: every function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./isopiesticTable.json";
import type { PanelKnob } from "./knobPanel.js";

export const R = 8.314462618, FARADAY = 96485.33212, MW = 0.018015;
export const M_NACL = 58.443, M_CACL2 = 110.98;
export const g = (v: number | null | undefined, n = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))).replace("-", "−") : "—";
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");

/** A small number as d × 10^-n, for a tolerance. */
export const small = (v: number): string => { const [d, e] = v.toExponential(0).split("e"); return `${d} × 10⁻${[...e!.slice(1)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]).join("")}`; };

export type Salt = "NaCl" | "KCl" | "CaCl2";
export const SALTS: readonly { id: Salt; name: string }[] = [{ id: "NaCl", name: "NaCl" }, { id: "KCl", name: "KCl" }, { id: "CaCl2", name: "CaCl₂" }];
export const T = table.T, NU: Record<Salt, number> = table.nu;

// ---- the engine's rows ------------------------------------------------------------------------------

export const CURVES: Record<Salt, readonly { m: number; aw: number }[]> = table.curves;
/** Largest difference of water activity between two dishes that the page calls isopiestic. */
export const AW_RESIDUAL = table.residual;
export const LINE = table.line;
export const lineAt = (mRef: number): (typeof LINE)[number] => LINE.find((r) => r.NaCl.m === mRef)!;
export const STOKES = table.stokes;
export const stokesAt = (mRef: number): (typeof STOKES)[number] => STOKES.find((r) => r.mRef === mRef)!;
export const DISHES = table.dishes;
export const GD = table.gibbsDuhem;
export const gdAt = (m: number): (typeof GD.rows)[number] => GD.rows.find((r) => r.m === m)!;
export const PSAT = table.signal.psat[0]!;
/** Rise of the vapor pressure of water for 0.01 K, Pa. */
export const PER_HUNDREDTH = table.signal.psat[1]! - table.signal.psat[0]!;
export const FPD_AAD = table.signal.fpdAAD;
export const FIT = table.fit;
export const SIGNAL = table.signal.rows.map((r) => ({ ...r, pascal: r.lowering * PSAT }));
export const signalAt = (m: number): (typeof SIGNAL)[number] => SIGNAL.find((r) => r.m === m)!;

export const START_KNOB: PanelKnob & { def: number } = {
  id: "startMolality", label: "molality in every dish at the start", unit: "mol/kg", min: 0.5, max: 3, step: 0.5, def: 2,
  why: "six recorded starts; above 3 mol/kg the KCl dish would end near its saturation",
};

// ---- the literature's values --------------------------------------------------------------------------

export type Route = "cell" | "vapor" | "isopiestic";
/** Hamer and Wu 1972, pp. 1066 and 1067: molality range of measurements on NaCl at 25 °C.  "sat" is their saturated solution, 6.144 mol/kg. */
export const SERIES: readonly { who: string; route: Route; lo: number; hi: number }[] = [
  { who: "Janz, Gordon", route: "cell", lo: 0.001, hi: 0.1 }, { who: "Brown, MacInnes", route: "cell", lo: 0.005, hi: 0.1 }, { who: "Harned, Nims", route: "cell", lo: 0.05, hi: 4 },
  { who: "Pearce, Nelson", route: "vapor", lo: 0.1, hi: 6.144 }, { who: "Petit", route: "vapor", lo: 0.5, hi: 6 }, { who: "Negus", route: "vapor", lo: 1, hi: 5 }, { who: "Olynyk, Gordon", route: "vapor", lo: 2, hi: 6 },
  { who: "Robinson, Sinclair", route: "isopiestic", lo: 0.1, hi: 4 }, { who: "Scatchard et al.", route: "isopiestic", lo: 0.1, hi: 6.144 }, { who: "Robinson", route: "isopiestic", lo: 0.1, hi: 6 },
];
export const FIRST_ISOPIESTIC = Math.min(...SERIES.filter((s) => s.route === "isopiestic").map((s) => s.lo));

// ---- the page's arithmetic -----------------------------------------------------------------------------

/** page: osmotic coefficient of a solution from its molality and that of the reference in isopiestic equilibrium with it. */
export const phiFromRatio = (ref: { nu: number; m: number; phi: number }, nu: number, m: number): number => ref.nu * ref.m * ref.phi / (nu * m);
/** page: water activity of a solution. */
export const waterActivity = (nu: number, m: number, phi: number): number => Math.exp(-nu * m * MW * phi);
/** page: temperature difference between two dishes, K, whose effect equals the fraction `share` of the lowering at the molality m. */
export const temperatureFor = (m: number, share: number): number => 0.01 * share * signalAt(m).pascal / PER_HUNDREDTH;
/** page: what Stokes's weighings give for CaCl2, with the osmotic coefficient of NaCl of Hamer and Wu. */
export const STOKES_PHI = STOKES.map((r) => ({ m: r.m, phi: phiFromRatio({ nu: 2, m: r.mRef, phi: r.phiRef }, 3, r.m), engine: r.enginePhi }));
export const STOKES_WORST = Math.max(...STOKES.map((r) => Math.abs(r.engineM / r.m - 1)));
export const STOKES_MEAN = STOKES.reduce((s, r) => s + Math.abs(r.engineM / r.m - 1), 0) / STOKES.length;
/** page: share of ln gamma at 1 mol/kg that the integral gathers below 0.1 mol/kg. */
export const BELOW = { part: gdAt(0.1).integral, whole: Math.log(gdAt(1).gammaGD), without: Math.exp(gdAt(1).phi - 1 + gdAt(1).integral - gdAt(0.1).integral) };
/** page: change of the voltage of a cell of NaCl from the molality a to b, V: -(2RT/F) ln(m gamma) for electrodes reversible to both ions. */
export function cellStep(a: number, b: number): number {
  const p = signalAt(a), q = signalAt(b);
  return -2 * R * T / FARADAY * Math.log(q.m * q.gamma / (p.m * p.gamma));
}
/** page: grams of solution in a dish that holds `salt` grams of a salt of molar mass M at the molality m. */
export const dishMass = (salt: number, M: number, m: number): number => salt + 1000 * salt / M / m;
