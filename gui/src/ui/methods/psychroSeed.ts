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
  psychroSeed -- the ways INTO the psychrometric chart from a run (C598).

  One home for the chart: the engine's psychrometricChart operation, run by
  the Psychrometrics tool.  A stream of humid gas and a unit that carries one
  open that tool in a new tab (`openAppTab(search)`), and the tool reads its
  preset from the address, the convention of the Explorer's pair
  (`?carrier=&condensable=`) and of the solvent screen (solventScreenSeed).

  No physics here.  The state marked on the chart is the stream's own T and P
  as the run printed them and its humidity ratio Y, the ratio of the two mass
  flows of the stream's composition (the `page` arithmetic: Y = (x_v M_v) /
  (x_c M_c) with the run's own molar masses; the chart's engine run turns that
  Y into every other number).  Pure functions, so the node test runner pins
  them without a window.
\*---------------------------------------------------------------------------*/

import { toolsTabSearch } from "../openInTab.js";
import { metaByName, type ComponentMeta } from "../../case/catalogue.js";

/** One state on the chart: dry bulb in degC, humidity ratio in kg/kg dry gas. */
export interface PsychroState { TC: number; Y: number; label?: string }

/** The pair the chart is drawn for. */
export interface PsychroPair { carrier: string; condensable: string }

/** The chart's pair out of a set of component names, or null.  ONE rule, the
 *  Explorer's: exactly two names, one permanent gas (the carrier) and one
 *  condensable (water, else a vapour-pressure component that is no permanent gas). */
export function psychroPairOf(names: readonly string[], catalogue: readonly ComponentMeta[]): PsychroPair | null {
  if (names.length !== 2) return null;
  const cat = catalogue as ComponentMeta[];
  const gas = names.find((c) => metaByName(c, cat)?.isPermanentGas);
  const vap = names.find((c) => c === "water")
    ?? names.find((c) => { const m = metaByName(c, cat); return !!m && m.vleAble && !m.isPermanentGas; });
  return gas && vap ? { carrier: gas, condensable: vap } : null;
}

/** The fields of a run's stream this module reads. */
export interface AirStreamLike {
  name: string; T: number; P: number; vf?: number;
  composition: { [component: string]: number };
}

/** A stream that carries humid gas, with the state to mark; null otherwise.
 *  The rule: the stream's components of positive fraction are exactly a pair
 *  of `psychroPairOf` and the stream is gas (vf undefined or at least 0.999). */
export function streamAirState(
  s: AirStreamLike, molarMass: { [component: string]: number } | undefined,
  catalogue: readonly ComponentMeta[],
): (PsychroPair & { state: PsychroState; P: number }) | null {
  const present = Object.keys(s.composition).filter((c) => (s.composition[c] ?? 0) > 0);
  const pair = psychroPairOf(present, catalogue);
  if (!pair || !molarMass) return null;
  if (s.vf !== undefined && s.vf < 0.999) return null;
  const xc = s.composition[pair.carrier]!, xv = s.composition[pair.condensable]!;
  const mc = molarMass[pair.carrier], mv = molarMass[pair.condensable];
  if (!(mc && mv && xc > 0)) return null;
  // page: humidity ratio, kg vapour per kg dry gas, from the stream's own composition
  const Y = (xv * mv) / (xc * mc);
  // page: the run's kelvin shown in degC, the chart's unit
  const TC = s.T - 273.15;
  return { ...pair, P: s.P, state: { TC, Y, label: s.name } };
}

const num = (v: number): string => String(Number(v.toPrecision(10)));

/** The address of the Psychrometrics tab with the pair, the pressure and one
 *  or two marked states (the second is the end of an air path). */
export function psychroSearch(pair: PsychroPair, P: number, states: readonly PsychroState[]): string {
  let q = `${toolsTabSearch("psychro")}&carrier=${encodeURIComponent(pair.carrier)}`
    + `&condensable=${encodeURIComponent(pair.condensable)}&P=${num(P)}`;
  const [a, b] = states;
  if (a) q += `&T=${num(a.TC)}&Y=${num(a.Y)}${a.label ? `&s1=${encodeURIComponent(a.label)}` : ""}`;
  if (b) q += `&T2=${num(b.TC)}&Y2=${num(b.Y)}${b.label ? `&s2=${encodeURIComponent(b.label)}` : ""}`;
  return q;
}

/** What an address asks of the tool; every field optional. */
export interface PsychroSeed {
  carrier?: string; condensable?: string; P?: number;
  state?: PsychroState; second?: PsychroState;
}

/** Read an address back (the inverse of `psychroSearch`); junk fields are dropped. */
export function psychroSeedOf(search: string): PsychroSeed {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { return {}; }
  const f = (k: string): number | undefined => {
    const v = q.get(k); if (v === null || v === "") return undefined;
    const n = Number(v); return Number.isFinite(n) ? n : undefined;
  };
  const st = (t: string, y: string, l: string): PsychroState | undefined => {
    const TC = f(t), Y = f(y);
    if (TC === undefined || Y === undefined || !(Y > 0)) return undefined;
    const label = q.get(l);
    return label ? { TC, Y, label } : { TC, Y };
  };
  const out: PsychroSeed = {};
  const carrier = q.get("carrier"), condensable = q.get("condensable"), P = f("P");
  if (carrier) out.carrier = carrier;
  if (condensable) out.condensable = condensable;
  if (P !== undefined && P > 0) out.P = P;
  const a = st("T", "Y", "s1"), b = a ? st("T2", "Y2", "s2") : undefined;
  if (a) out.state = a;
  if (b) out.second = b;
  return out;
}

/** One link offered by a panel: the words and the address. */
export interface PsychroLink { label: string; search: string }

/** The link of ONE stream's panel, or null when the stream carries no humid gas. */
export function streamPsychroLink(
  s: AirStreamLike, molarMass: { [component: string]: number } | undefined,
  catalogue: readonly ComponentMeta[],
): PsychroLink | null {
  const a = streamAirState(s, molarMass, catalogue);
  return a ? { label: "See on the psychrometric chart", search: psychroSearch(a, a.P, [a.state]) } : null;
}

/** The links of a unit's Plots row: the air path when the unit has exactly one
 *  humid-gas inlet and one outlet of the same pair, and one link per humid-gas
 *  stream (inlet state, outlet state) always.  `find` resolves a port name to
 *  the run's stream (the engine's alias map is the caller's). */
export function unitPsychroLinks(
  inNames: readonly string[], outNames: readonly string[],
  find: (name: string) => AirStreamLike | undefined,
  molarMass: { [component: string]: number } | undefined,
  catalogue: readonly ComponentMeta[],
): PsychroLink[] {
  const pick = (names: readonly string[]) => names.flatMap((n) => {
    const s = find(n); const a = s ? streamAirState(s, molarMass, catalogue) : null;
    return a ? [a] : [];
  });
  const ins = pick(inNames), outs = pick(outNames);
  const links: PsychroLink[] = [];
  const i = ins[0], o = outs[0];
  if (ins.length === 1 && outs.length === 1 && i && o
      && i.carrier === o.carrier && i.condensable === o.condensable) {
    links.push({ label: `Air path ${i.state.label} \u2192 ${o.state.label} on the psychrometric chart`,
                 search: psychroSearch(i, i.P, [i.state, o.state]) });
  }
  for (const a of ins) links.push({ label: `Inlet state ${a.state.label}`, search: psychroSearch(a, a.P, [a.state]) });
  for (const a of outs) links.push({ label: `Outlet state ${a.state.label}`, search: psychroSearch(a, a.P, [a.state]) });
  return links;
}
