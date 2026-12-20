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

/*---------------------------------------------------------------------------*\
  throttleModel -- Experiment 3 of the page `thermo-experiments`: the valve
  beside the piston (docs/design/c679-thermo-virtual-labs.md section 5.2;
  BACKLOG C679, slice L4).

  A gas at 300 K and a chosen pressure passes through an insulated valve to
  1 bar.  The valve does no work and exchanges no heat, so the enthalpy is
  kept.

  ENGINE (one run of props/thermo/throttle01_gas_inversion, read from the
  diagnostics of its operations, SRK package):
    up_<gas>_<bar>      propertyPoint: H_real, S_real of the upstream state
    valve_<gas>_<bar>   flashSpec PH, targetFrom the upstream state: T, S out
    piston_<gas>_<bar>  flashSpec PS, targetFrom the upstream state: the
                        reversible piston between the same two pressures
    inv_<gas>_<T>       the valve from 100 bar at several upstream temperatures
    ref<gas>_*          referenceEoS: h of the upstream state and of the 1 bar
                        isobar on a short temperature grid (J/kg)

  PAGE (marked `page` on the screen):
    change of temperature        T_out - T_in
    mean coefficient             (T_out - T_in) / (P_out - P_in), a FINITE
                                 DIFFERENCE of two engine rows (the engine
                                 evaluates no coefficient)
    entropy generated            s_out - s_in, and the ideal-gas value
                                 R ln (P_in / P_out)
    ideal gas                    T_out = T_in (the enthalpy of an ideal gas
                                 has no pressure term: a declared statement)
    the inversion                the upstream temperature at which T_out - T_in
                                 changes sign, linear between two engine rows
    the reference route          the temperature at 1 bar at which the
                                 reference equation returns the enthalpy of the
                                 upstream state, linear between two engine rows
\*---------------------------------------------------------------------------*/

export const THROTTLE_WITNESS = "props/thermo/throttle01_gas_inversion";
export const GASES = ["N2", "H2", "CO2"] as const;
export type Gas = (typeof GASES)[number];
export const GAS_NAME: Readonly<Record<Gas, string>> = { N2: "nitrogen", H2: "hydrogen", CO2: "carbon dioxide" };
export const T_UP = 300;
export const P_OUT_BAR = 1;
/** the upstream pressures of the case, bar */
export const THROTTLE_BAR: Readonly<Record<Gas, readonly number[]>> = { N2: [10, 20, 50, 100, 200], H2: [10, 20, 50, 100, 200], CO2: [5, 10, 20, 30, 40] };
/** the pressure of the reversible piston beside the valve, bar */
export const PISTON_BAR: Readonly<Record<Gas, number>> = { N2: 10, H2: 10, CO2: 5 };
export const INVERSION_BAR = 100;
export const INVERSION_T: Readonly<Record<"H2" | "N2", readonly number[]>> = { H2: [100, 150, 200, 250, 300, 400], N2: [300, 400, 500, 600, 700, 800] };
/** the states with a reference equation: the upstream pressure (bar) and the 1 bar temperature grid, K */
export const REFERENCE: Readonly<Partial<Record<Gas, { bar: number; grid: readonly number[]; op: string; equation: string }>>> = {
  N2: { bar: 200, grid: [266, 268, 270, 272], op: "refN2", equation: "Span 2000" },
  CO2: { bar: 20, grid: [276, 277, 278, 279], op: "refCO2", equation: "Span and Wagner 1996" },
};
export const R_GAS = 8.314462618;

/** The diagnostics of one operation, by name (a RunResult's operationResults, or a recorded fixture). */
export type OpSource = (name: string) => Readonly<Record<string, number>> | undefined;

const num = (d: Readonly<Record<string, number>> | undefined, k: string): number | null => {
  const v = d?.[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

export interface ValveRow {
  gas: Gas; bar: number;
  /** K */ Tin: number; Tout: number;
  /** J/mol */ Hin: number; Hout: number;
  /** J/(mol K) */ Sin: number; Sout: number;
  /** PAGE: K */ dT: number;
  /** PAGE: K/bar, finite difference of two engine rows */ mu: number;
  /** PAGE: J/(mol K) */ Sgen: number; SgenIdeal: number;
}

/** ENGINE rows and PAGE differences of one valve state; null when the run lacks it. */
export function valveRow(src: OpSource, gas: Gas, bar: number): ValveRow | null {
  const up = src(`up_${gas}_${bar}`), v = src(`valve_${gas}_${bar}`);
  const Tin = num(up, "T"), Hin = num(up, "H_real"), Sin = num(up, "S_real");
  const Tout = num(v, "T"), Hout = num(v, "H"), Sout = num(v, "S");
  if ([Tin, Hin, Sin, Tout, Hout, Sout].some((x) => x === null)) return null;
  const dT = Tout! - Tin!;
  return {
    gas, bar, Tin: Tin!, Tout: Tout!, Hin: Hin!, Hout: Hout!, Sin: Sin!, Sout: Sout!, dT,
    mu: dT / (P_OUT_BAR - bar), Sgen: Sout! - Sin!, SgenIdeal: R_GAS * Math.log(bar / P_OUT_BAR),
  };
}

export interface PistonRow { gas: Gas; bar: number; Tout: number; vaporFraction: number }
/** ENGINE: the reversible expansion between the same pressures from the same state. */
export function pistonRow(src: OpSource, gas: Gas): PistonRow | null {
  const d = src(`piston_${gas}_${PISTON_BAR[gas]}`);
  const T = num(d, "T"), vf = num(d, "vaporFraction");
  return T === null ? null : { gas, bar: PISTON_BAR[gas], Tout: T, vaporFraction: vf ?? 1 };
}

export interface InversionRow { Tin: number; Tout: number; dT: number }
export function inversionRows(src: OpSource, gas: "H2" | "N2"): InversionRow[] {
  const out: InversionRow[] = [];
  for (const T of INVERSION_T[gas]) {
    const To = num(src(`inv_${gas}_${T}`), "T");
    if (To !== null) out.push({ Tin: T, Tout: To, dT: To - T });
  }
  return out;
}

/** PAGE: the upstream temperature at which the change of temperature goes from cooling to warming (or back), linear between two rows; null when no sign change. */
export function inversionTemperature(rows: readonly InversionRow[]): number | null {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, b = rows[i]!;
    if (a.dT * b.dT < 0) return a.Tin + (b.Tin - a.Tin) * (0 - a.dT) / (b.dT - a.dT);
  }
  return null;
}

export interface ReferenceRow {
  equation: string; bar: number;
  /** J/kg, ENGINE */ hUp: number;
  /** K, PAGE: the 1 bar temperature at which the reference equation returns hUp */ Tout: number;
  /** K, PAGE: against the upstream temperature */ dT: number;
}
export function referenceRow(src: OpSource, gas: Gas): ReferenceRow | null {
  const r = REFERENCE[gas];
  if (!r) return null;
  const hUp = num(src(`${r.op}_up_${r.bar}`), "h");
  if (hUp === null) return null;
  const pts = r.grid.map((T) => ({ T, h: num(src(`${r.op}_1bar_${T}`), "h") })).filter((p) => p.h !== null) as { T: number; h: number }[];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!;
    if ((a.h - hUp) * (b.h - hUp) <= 0 && a.h !== b.h) {
      const Tout = a.T + (b.T - a.T) * (hUp - a.h) / (b.h - a.h);
      return { equation: r.equation, bar: r.bar, hUp, Tout, dT: Tout - T_UP };
    }
  }
  return null;
}

/** PAGE: the SRK change of temperature as a fraction short of the reference equation's. */
export const shortfall = (srk: number, ref: number): number => (ref - srk) / ref;
