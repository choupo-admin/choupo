/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * columnPage -- what the first page of a column's internals draws (C589):
 * tower, condenser, reflux drum or decanter, reboiler, every stream between
 * them and both utilities, at fixed places.  docs/gui-internals.md "The column
 * page".
 *
 * PURE, and it computes no physics.  The streams are the engine's
 * (`columnParts`, the unit's ports, `utilityAllocation`); the mass flow is the
 * Streams table's own (case/streamComposition.ts).  The STRUCTURE comes from
 * the published parts, or before a run from the dictionary.  A stream the run
 * did not publish keeps its pipe and has no state; the reason is in `notes`.
 */
import type {
  ColumnPartsRecord, ColumnPartStream, StreamResult, UtilityAllocationRow,
} from "../adapters/SolverAdapter.js";
import type { UnitSpec } from "./types.js";
import { columnTopView } from "./columnPartsView.js";
import { declaredFeedsAndDraws } from "./columnStageSheet.js";
import { decanterOf, decanterRun, dominant } from "./decanterView.js";
import { COLUMN_TYPES } from "./dutyTypes.js";
import { dutyUtilityLabel } from "./dutyUtility.js";
import { computePerStream } from "./streamComposition.js";

/** Towers with no condenser and no reboiler of their own: four ports. */
const CONTACTORS = new Set(["absorber", "stripper", "packedAbsorber"]);

export const hasColumnPage = (type: string): boolean => COLUMN_TYPES.has(type) || CONTACTORS.has(type);

/** What the parent tab stashed (ui/unitFocus.ts UnitClone), as far as this needs it. */
export interface ColumnPageInput {
  name: string; type: string;
  unit: { [k: string]: unknown };
  kpis: { [k: string]: number };
  ports?: { [declaredName: string]: StreamResult };
  columnParts?: ColumnPartsRecord;
  utilities?: UtilityAllocationRow[];
  componentMolarMass?: { [c: string]: number };
}

export type Pt = [number, number];

export interface PageStream {
  id: string; name: string; from: string; to: string;
  /** Molar state as published; absent = not published (or no run yet). */
  state?: Omit<ColumnPartStream, "vf"> & { vf?: number };
  /** kg/s */
  mass?: number;
  stage?: number;
  /** A utility: mass flow only, drawn in its duty's colour. */
  tier?: "heating" | "cooling";
  detail?: string | null;
  pipes: Pt[][];
  /** Where the label stands; `compact` = the name line alone (crowded side). */
  label: { x: number; y: number; end?: boolean; compact?: boolean };
}

export interface PageExchanger { part: "condenser" | "reboiler"; title: string; cx: number; cy: number; duty?: number }

export interface ColumnPage {
  hasRun: boolean;
  streams: PageStream[];
  exchangers: PageExchanger[];
  receiver?: { kind: "refluxDrum" | "decanter"; layers?: [string, string] };
  /** The decanter's return heater, on the reflux pipe. */
  returnHeater?: { T_whole: number; T_split: number; wholeShare: number; Q_kW: number };
  facts: { stages?: number; R?: number; P?: [number, number]; partial: boolean };
  notes: string[];
}

// ---- the sheet: one fixed drawing, in px at scale 1 -----------------------------
export const SHEET = { w: 1020, h: 486 };
export const TOWER = { x0: 230, x1: 290, top: 130, bottom: 372 };
export const DRUM = { x0: 630, x1: 770, y0: 100, y1: 144 };
export const XR = 24;                      // exchanger radius
const CX = (TOWER.x0 + TOWER.x1) / 2;
const EX = 480, TOP = 80, BASE = 412;      // exchangers' axis; overhead and bottoms lines
const REFLUX = 178, BOILUP = 338;          // the two returns to the tower
const IN = 20, OUT = 1000, OUT_LABEL = 812;
const ROW = 40;                            // a two-line label and its pipe

/** Nozzle heights between `lo` and `hi`, in stage order, at least `gap` apart.
 *  The order is the plant's; the distance is for reading, not to scale. */
export function spread(stages: (number | undefined)[], N: number | undefined, lo: number, hi: number, gap = ROW): number[] {
  const n = stages.length;
  const g = n > 1 ? Math.min(gap, (hi - lo) / (n - 1)) : 0;
  const at = stages.map((s, i) => ({ i, y: s !== undefined && N !== undefined && N > 1
    ? lo + (Math.min(Math.max(s, 1), N) - 1) / (N - 1) * (hi - lo) : (lo + hi) / 2 }))
    .sort((a, b) => a.y - b.y || a.i - b.i);
  for (let j = 1; j < n; ++j) at[j]!.y = Math.max(at[j]!.y, at[j - 1]!.y + g);
  for (let j = n - 1, top = hi; j >= 0; --j, top -= g) at[j]!.y = Math.min(at[j]!.y, top);
  const out = new Array<number>(n);
  for (const a of at) out[a.i] = a.y;
  return out;
}

const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : v === undefined || v === null ? [] : [String(v)];

export function columnPage(c: ColumnPageInput): ColumnPage | null {
  if (!hasColumnPage(c.type)) return null;
  const hasRun = Object.keys(c.kpis).length > 0;
  const unit = { ...c.unit, type: c.type } as unknown as UnitSpec;
  const ins = asList(c.unit["in"] ?? c.unit["inputs"]);
  const outs = asList(c.unit["outputs"]);
  const streams: PageStream[] = [];
  const notes = hasRun ? [] : ["Run the case to see the values, then open this page again from the flowsheet."];
  const page: ColumnPage = { hasRun, streams, exchangers: [], facts: { partial: false }, notes };

  const add = (id: string, name: string, from: string, to: string, state: PageStream["state"],
               pipes: Pt[][], label: PageStream["label"], stage?: number) =>
    streams.push({ id, name, from, to, pipes, label,
      ...(state ? { state, mass: massOf(state) } : {}), ...(stage !== undefined ? { stage } : {}) });
  const massOf = (s: NonNullable<PageStream["state"]>): number | undefined => {
    const own = (s as StreamResult).F_mass;
    if (own !== undefined) return own;
    const t = computePerStream([{ ...s, name: "s", role: "intermediate" }], c.componentMolarMass)["s"]!.totMass;
    return t > 0 ? t : undefined;
  };
  const port = (n: string) => (hasRun ? c.ports?.[n] as PageStream["state"] : undefined);

  if (CONTACTORS.has(c.type)) {
    //  Port order of the engine: gas first, except the stripper (liquid first).
    const gas = c.type === "stripper" ? 1 : 0, liq = 1 - gas;
    const put = (n: string | undefined, inlet: boolean, isGas: boolean) => {
      if (!n) return;
      const top = inlet !== isGas;               // counter-current: liquid in and gas out at the top
      const y = top ? (inlet ? REFLUX : TOP) : (inlet ? BOILUP : BASE);
      add((inlet ? "in:" : "out:") + n, n, inlet ? "plant" : "tower", inlet ? "tower" : "plant", port(n),
        [inlet ? [[IN, y], [TOWER.x0, y]] : [[CX, top ? TOWER.top : TOWER.bottom], [CX, y], [OUT, y]]],
        { x: inlet ? IN : OUT_LABEL, y });
    };
    put(ins[liq], true, false); put(ins[gas], true, true);
    put(outs[gas], false, true); put(outs[liq], false, false);
    notes.push("This tower has no condenser and no reboiler: its streams come from the flowsheet.");
    return page;
  }

  // ---- what there is to draw ---------------------------------------------------
  const cp = c.columnParts;
  const view = columnTopView(cp);
  const dec = decanterOf(unit);
  const variant = view ? view.condensers[0]?.variant
    : dec ? "decanter" : String((unit.operation as { condenser?: { type?: unknown } } | undefined)?.condenser?.type ?? "total");
  const s = (n: string) => cp?.streams?.[n];
  const declaredKind = c.type === "distillationColumn" ? (dec ? "decanter" : "refluxDrum") : undefined;
  const receiver = (view ? view.receiver?.kind : declaredKind) as "refluxDrum" | "decanter" | undefined;
  const names = (cp?.parts ?? []).flatMap((p) => p.out);
  const drawn = (role: string) => !view || names.some((n) => n.startsWith(`product:${role}`));

  const stages = c.kpis["nStages"] ?? numberOf(unit.operation?.["nStages"]);
  const R = c.kpis["R"];
  const pTop = s("overhead")?.P, pBot = s("boilup")?.P;
  page.facts = {
    partial: variant === "partial",
    ...(stages !== undefined ? { stages } : {}), ...(hasRun && R !== undefined && Number.isFinite(R) ? { R } : {}),
    ...(pTop !== undefined ? { P: [pTop, pBot ?? pTop] as [number, number] } : {}),
  };

  // ---- feeds and side draws, at their stage --------------------------------------
  const decl = declaredFeedsAndDraws({ in: ins, outputs: outs, operation: unit.operation } as never, c.kpis);
  const stageOf = (n: string) => decl.feeds.find((f) => f.name === n)?.stage;
  const fy = spread(ins.map(stageOf), stages, 160, 345);
  const draws = outs.slice(2).map((n) => ({ n, stage: decl.draws.find((d) => d.name === n)?.stage }));
  const dy = spread(draws.map((d) => d.stage), stages, 214, 300);
  const feedCompact = ins.length > 5, drawCompact = draws.length > 3;
  ins.forEach((n, i) => add("in:" + n, n, "plant", "tower", port(n),
    [[[IN, fy[i]!], [TOWER.x0, fy[i]!]]], { x: IN, y: fy[i]!, compact: feedCompact }, stageOf(n)));

  // ---- the top -------------------------------------------------------------------
  add("overhead", "overhead", "tower", "condenser", s("overhead"),
    [[[CX, TOWER.top], [CX, TOP], [EX - XR, TOP]]], { x: CX + 18, y: TOP });
  const rec = receiver === "decanter" ? "decanter" : receiver ? "reflux drum" : "split";
  const midX = (DRUM.x0 + DRUM.x1) / 2, TEE = DRUM.x0 - 10;
  add("condensate", "condensate", "condenser", rec, s("condensate"),
    [receiver ? [[EX + XR, TOP], [midX, TOP], [midX, DRUM.y0]] : [[EX + XR, TOP], [TEE, TOP], [TEE, REFLUX]]],
    { x: EX + 40, y: TOP });
  //  The organic layer is the upper one (as ui/DecanterNode.tsx draws it): it
  //  leaves through the wall, the aqueous layer through the bottom.
  const upper = DRUM.y0 + 11;
  const organicBack = receiver === "decanter" && dec?.reflux !== "aqueous";
  add("reflux", "reflux", rec, "tower", s("reflux"), [
    !receiver ? [[TEE, REFLUX], [TOWER.x1, REFLUX]]
      : organicBack ? [[DRUM.x0, upper], [DRUM.x0 - 12, upper], [DRUM.x0 - 12, REFLUX], [TOWER.x1, REFLUX]]
        : [[DRUM.x0 + 30, DRUM.y1], [DRUM.x0 + 30, REFLUX], [TOWER.x1, REFLUX]]],
    { x: TOWER.x1 + 14, y: REFLUX });
  if (outs[0] && drawn("distillate")) {
    const st = port(outs[0]);
    const x = DRUM.x1 - 30;
    const vapour = variant === "partial";          // the drum's vapour is the product
    const overWall = receiver === "decanter" && !organicBack;
    const y = vapour ? TOP : REFLUX;
    add("distillate", outs[0], rec, "plant", st, [
      !receiver ? [[TEE, REFLUX], [OUT, REFLUX]]
        : vapour ? [[x, DRUM.y0], [x, TOP], [OUT, TOP]]
          : overWall ? [[DRUM.x1, upper], [DRUM.x1 + 24, upper], [DRUM.x1 + 24, REFLUX], [OUT, REFLUX]]
            : [[x, DRUM.y1], [x, REFLUX], [OUT, REFLUX]]],
      { x: OUT_LABEL, y });
  }
  draws.forEach((d, i) => add("out:" + d.n, d.n, "tower", "plant", port(d.n),
    [[[TOWER.x1, dy[i]!], [OUT, dy[i]!]]], { x: OUT_LABEL, y: dy[i]!, compact: drawCompact }, d.stage));

  // ---- the bottom ----------------------------------------------------------------
  add("sumpLiquid", "sump liquid", "tower", "reboiler", s("sumpLiquid"),
    [[[CX, TOWER.bottom], [CX, BASE], [EX - XR, BASE]]], { x: CX + 18, y: BASE });
  add("boilup", "boil-up", "reboiler", "tower", s("boilup"),
    [[[EX, BASE - XR], [EX, BOILUP], [TOWER.x1, BOILUP]]], { x: TOWER.x1 + 14, y: BOILUP });
  if (outs[1] && drawn("bottoms"))
    add("bottoms", outs[1], "reboiler", "plant", port(outs[1]),
      [[[EX + XR, BASE], [OUT, BASE]]], { x: OUT_LABEL, y: BASE });

  // ---- the two exchangers and their utilities ------------------------------------
  const zones = view?.condensers ?? [];
  for (const part of ["condenser", "reboiler"] as const) {
    const cold = part === "condenser";
    const cy = cold ? TOP : BASE;
    const row = c.utilities?.find((r) => r.port === part);
    const declared = (unit.operation?.[part] as { utility?: unknown } | undefined)?.utility;
    const word = dutyUtilityLabel(row, typeof declared === "string" ? declared : undefined);
    const duty = c.kpis[(cold ? zones[0] : view?.reboiler)?.dutyKpi || `Q_${part}_kW`] ?? row?.duty_kW;
    page.exchangers.push({
      part, cx: EX, cy, ...(duty !== undefined ? { duty } : {}),
      title: !cold ? "Reboiler" : zones.length > 1 ? `Condenser, ${zones.length} zones`
        : variant === "partial" ? "Partial condenser" : "Condenser",
    });
    //  In on the left nozzle, out on the right one, on the side away from the tower line.
    const near = cold ? cy - XR + 2 : cy + XR - 2, far = cold ? 14 : SHEET.h - 12;
    streams.push({
      id: part + "Utility", name: word && word.kind !== "unserved" && word.kind !== "unknown" ? word.word : `${cold ? "cooling" : "heating"} utility`,
      from: "utilities", to: part, tier: cold ? "cooling" : "heating",
      detail: word?.detail ?? null,
      ...(row?.allocated && row.kg_s > 0 ? { mass: row.kg_s } : {}),
      pipes: [[[EX - 9, far], [EX - 9, near]], [[EX + 9, near], [EX + 9, far]]],
      label: { x: EX - 20, y: cold ? 45 : SHEET.h - 7, end: true },
    });
  }
  if (receiver) {
    const run = decanterRun(hasRun ? c.kpis : undefined);
    const layer = (n: "organic" | "aqueous") => {
      const top = run ? dominant(run[n]) : undefined;
      return top ? `${n}, ${top} ${(100 * run![n][top]!).toFixed(0)} %` : n;
    };
    page.receiver = { kind: receiver, ...(receiver === "decanter" ? { layers: [layer("organic"), layer("aqueous")] } : {}) };
  }
  if (cp?.refluxHeated) page.returnHeater = cp.refluxHeated;

  // ---- what is missing, and why ---------------------------------------------------
  if (hasRun) {
    if (view && !drawn("distillate") && !drawn("bottoms"))
      notes.push("Total reflux: nothing is fed and nothing is drawn, so there is no feed and no product.");
    if (!view)
      notes.push(c.type === "shortcutColumn"
        ? "The shortcut method solves no stages, so it gives no states for the streams inside the column."
        : "This run published no column parts, so the streams inside the column have no values.");
    else if (!s("overhead") && !s("sumpLiquid"))
      notes.push("This column model publishes no states for the streams inside the column.");
    else if (!s("sumpLiquid"))
      notes.push("The run gives no sump liquid and no boil-up: that happens with a feed or a draw on the reboiler stage.");
    if (streams.some((x) => x.tier && x.mass === undefined))
      notes.push("No utility was assigned to a duty, so its flow is not known.");
    if (streams.some((x) => x.tier && x.mass !== undefined))
      notes.push("The run gives each utility's flow, not its temperatures.");
  }
  return page;
}

const numberOf = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
