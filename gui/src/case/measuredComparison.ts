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
  MEASURED AGAINST PREDICTED -- the points and the statistics of one run, for
  the comparison view (ui/MeasuredComparison.tsx, C718).

  Every number here was published by the run or by the case:

    * a fit's points: its `parity` and `residuals` views (measured, model and
      the variable the residual is drawn against), held-out points apart;
    * a table the run wrote with a measured and a model column side by side;
    * an operation's `reference {}` block: published values with their source;
    * the case's ANCHOR rows: independent published values, set beside the
      diagnostic, kpi, stream property or table cell of the same name.

  Two operations are done on them and no other: the deviation of a point (the
  ratio of two published numbers less one, in per cent; for a temperature the
  difference, in kelvin) and the mean of its absolute value.  Where the ENGINE
  publishes the statistic of the same points, the engine's is shown and the
  mean is not taken.
\*---------------------------------------------------------------------------*/

import type { JsonDict } from "../dict/index.js";
import { scalarToSI } from "../dict/scalarSI.js";
import type { RunResult } from "../adapters/SolverAdapter.js";
import { plotSeries, type PostPlot } from "./postProcessing.js";

export interface MeasuredPoint {
  /** what is compared, without its unit */
  quantity: string;
  unit: string;
  model: string;
  /** the operation or unit that published the prediction */
  by: string;
  /** the data set, or what kind of published value it is */
  source: string;
  measured: number;
  predicted: number;
  /** the explanatory variable, when the run published it beside the point */
  x?: number;
  xLabel?: string;
  heldOut?: boolean;
}

export interface MeanDeviation {
  quantity: string;
  model: string;
  by: string;
  source: string;
  /** "%", "K" or another unit; one bar chart per unit */
  unit: string;
  value: number;
  /** points behind it; undefined when the run does not say */
  n?: number;
  /** who took the mean: the engine published it, or it is the mean of the
   *  points drawn above */
  origin: "engine" | "points";
}

export interface MeasuredComparison {
  points: MeasuredPoint[];
  means: MeanDeviation[];
  /** anchor rows the run published no counterpart for, by name */
  unmatched: string[];
}

export type AnchorRow = readonly [kind: string, name: string, key: string, value: number];

/** What an anchor row is, in the reader's words.  Its file does not say which
 *  publication, and it is not always a measurement. */
export const ANCHOR_SOURCE = "independent published value";

const isDict = (v: unknown): v is JsonDict => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const fileStem = (p: string) => (p.split("/").pop() ?? p).replace(/\.[^.]+$/, "");

/** Is a deviation in this unit a difference in kelvin?  A per cent of an
 *  absolute temperature says nothing about a boiling point. */
export const deviatesInKelvin = (unit: string): boolean => unit === "K";

/** The deviation of one point, or null when it has none (a measured zero). */
export function deviationOf(p: Pick<MeasuredPoint, "unit" | "measured" | "predicted">): number | null {
  if (deviatesInKelvin(p.unit)) return p.predicted - p.measured;
  return p.measured === 0 ? null : 100 * (p.predicted / p.measured - 1);
}

/** The data sets an operation names, by the role it gives them. */
function datasetsOf(op: JsonDict | undefined): { fit: string[]; heldOut: string[] } {
  const out = { fit: [] as string[], heldOut: [] as string[] };
  const visit = (v: unknown, depth: number) => {
    if (depth > 5) return;
    if (Array.isArray(v)) { for (const x of v) visit(x, depth + 1); return; }
    if (!isDict(v)) return;
    const d = text(v["dataset"]);
    if (d) {
      const list = text(v["role"]) === "validation" ? out.heldOut : out.fit;
      if (!list.includes(fileStem(d))) list.push(fileStem(d));
    }
    for (const x of Object.values(v)) visit(x, depth + 1);
  };
  visit(op, 0);
  return out;
}

const sourceWord = (names: readonly string[], otherwise: string): string =>
  names.length === 0 ? otherwise : names.length === 1 ? names[0]! : `${names.length} data sets`;

/** The model an operation declares, else what kind of operation it is. */
function modelOf(op: JsonDict | undefined, type: string): string {
  const res = op?.["residual"];
  return text(op?.["model"]) || (isDict(res) ? text(res["model"]) : "") || type;
}

/** A fit is a model of its own: the parameters it found.  Its name says which. */
function fittedModel(op: JsonDict | undefined, by: string): string {
  const m = modelOf(op, "");
  return m ? `${m} (${by})` : by;
}

/** `gamma_nButanol` and `gamma_2Butanol` are one quantity on two species: the
 *  families whose key ends in a species name are read as the family. */
const FAMILY = /^(x|y|m|gamma|gamma_inf|c_perm)_(?=.)/;
export function quantityOfKey(key: string): { quantity: string; unit: string } {
  const fam = FAMILY.exec(key);
  if (fam) return { quantity: `${fam[1]} (by species)`, unit: "" };
  return { quantity: key, unit: key === "T" || /^T_(?!.*(ratio|pct))/.test(key) || /_K$/.test(key) ? "K" : "" };
}

const cells = (csv: string): string[][] => csv.split(/\r?\n/)
  .filter((l) => l.trim() && !l.startsWith("#")).map((l) => l.split(","));

const same = (a: number, b: number) => a === b || Math.abs(a - b) <= 2e-5 * Math.max(Math.abs(a), Math.abs(b));

/** A fit's points: each `parity` view an operation published by default. */
function fitPoints(result: RunResult, opOf: (n: string) => JsonDict | undefined): MeasuredPoint[] {
  const out: MeasuredPoint[] = [];
  const csv = result.csvFiles ?? {};
  const items = result.postProcessing?.items ?? [];
  for (const it of items) {
    if (it.type !== "parity" || it.kind !== "plot" || !it.op || it.origin !== "default") continue;
    const residuals = items.find((r): r is PostPlot =>
      r.kind === "plot" && r.type === "residuals" && r.op === it.op && r.origin === "default");
    const body = csv[it.file];
    if (body === undefined) continue;
    const xs = residuals && csv[residuals.file] !== undefined ? plotSeries(residuals, csv[residuals.file]!) : undefined;
    const pts = plotSeries(it, body);
    const op = opOf(it.op);
    const type = result.operationResults?.find((o) => o.name === it.op)?.type ?? "";
    const sets = datasetsOf(op);
    const res = op?.["residual"];
    it.series.forEach((s, k) => {
      const p = pts.get(s.name)!;
      const r = residuals?.series[k] ? xs?.get(residuals.series[k]!.name) : undefined;
      const heldOut = /heldOut/i.test(s.name);
      p.x.forEach((measured, i) => out.push({
        quantity: (isDict(res) && text(res["kind"])) || type || it.op, unit: it.xAxis.unit === "-" ? "" : it.xAxis.unit,
        model: fittedModel(op, it.op), by: it.op,
        source: heldOut ? `${sourceWord(sets.heldOut, "case data")} (held out)` : sourceWord(sets.fit, "case data"),
        measured, predicted: p.y[i]!, ...(heldOut ? { heldOut } : {}),
        ...(r && r.x.length === p.x.length
          ? { x: r.x[i]!, xLabel: residuals!.xAxis.unit && residuals!.xAxis.unit !== "-"
              ? `${residuals!.xAxis.label.replace(new RegExp(`_${residuals!.xAxis.unit}$`), "")} [${residuals!.xAxis.unit}]`
              : residuals!.xAxis.label } : {}),
      }));
    });
  }
  return out;
}

/** The measured and model columns of a table's header, or null. */
export function measuredColumns(header: readonly string[]): { measured: number; model: number; quantity: string } | null {
  const plain = header.indexOf("measured");
  if (plain >= 0 && header.includes("model")) return { measured: plain, model: header.indexOf("model"), quantity: "" };
  for (let i = 0; i < header.length; i++) {
    const q = /^(.+)_exp$/.exec(header[i]!)?.[1];
    if (!q) continue;
    const j = header.findIndex((h) => h === `${q}_model` || h === `${q}_calc`);
    if (j >= 0) return { measured: i, model: j, quantity: q };
  }
  return null;
}

/** The points of every table with a measured and a model column. */
function tablePoints(result: RunResult, ops: readonly JsonDict[]): MeasuredPoint[] {
  const out: MeasuredPoint[] = [];
  for (const [path, body] of Object.entries(result.csvFiles ?? {})) {
    if (path.startsWith("constant/") || path.startsWith("postProcessing/")) continue;
    const rows = cells(body);
    const head = (rows[0] ?? []).map((h) => h.trim());
    const col = measuredColumns(head);
    if (!col) continue;
    const data = rows.slice(1);
    const number = (r: string[], i: number) => (r[i]?.trim() ? Number(r[i]) : NaN);
    //  the explanatory variable: the numeric column that takes most values
    const spread = head.map((h, i) => (i === col.measured || i === col.model
      || /ratio|residual|err|dev/i.test(h) || data.some((r) => !Number.isFinite(number(r, i)))
      ? 0 : new Set(data.map((r) => r[i])).size));
    const x = Math.max(...spread) > 1 ? spread.indexOf(Math.max(...spread)) : -1;
    const kind = head.indexOf("kind");
    const group = head.indexOf("group");
    const op = ops.find((o) => isDict(o["output"]) && text((o["output"] as JsonDict)["file"]) === path
      || text(o["name"]) === fileStem(path));
    for (const r of data) {
      const measured = number(r, col.measured), predicted = number(r, col.model);
      if (!Number.isFinite(measured) || !Number.isFinite(predicted)) continue;
      const quantity = kind >= 0 ? r[kind]! : col.quantity || fileStem(path);
      out.push({ quantity, unit: quantity === "T" ? "K" : "",
        model: fittedModel(op, text(op?.["name"]) || fileStem(path)), by: text(op?.["name"]) || fileStem(path),
        source: group >= 0 ? `${fileStem(path)} ${r[group]}` : sourceWord(datasetsOf(op).fit, fileStem(path)),
        measured, predicted, ...(x >= 0 ? { x: number(r, x), xLabel: head[x]! } : {}) });
    }
  }
  return out;
}

/** The run's own value of an anchored quantity, by the row's kind. */
export function publishedValue(result: RunResult, [kind, name, key]: AnchorRow): number | undefined {
  if (kind === "diag") return result.operationResults?.find((o) => o.name === name)?.diagnostics[key];
  if (kind === "kpi") return result.kpis?.[name]?.[key];
  if (kind === "stream") {
    const s = result.streams.find((q) => q.name === name);
    if (!s) return undefined;
    return key === "T" ? s.T : key === "P" ? s.P : key === "F" ? s.F : key === "vf" ? s.vf : s.composition[key];
  }
  if (kind === "csv") {
    const at = key.indexOf(":");
    const body = result.csvFiles?.[name];
    if (at < 0 || body === undefined) return undefined;
    const rows = cells(body);
    const c = rows[0]?.map((h) => h.trim()).indexOf(key.slice(at + 1)) ?? -1;
    const v = c < 0 ? undefined : rows[1 + Number(key.slice(0, at))]?.[c];
    return v === undefined || v.trim() === "" ? undefined : Number(v);
  }
  return undefined;
}

function anchorPoints(result: RunResult, anchors: readonly AnchorRow[], opOf: (n: string) => JsonDict | undefined,
  unitType: (n: string) => string | undefined, unmatched: string[]): MeasuredPoint[] {
  const out: MeasuredPoint[] = [];
  for (const row of anchors) {
    const [kind, name, key, measured] = row;
    //  an anchored STATISTIC is the engine's own mean deviation, not a point
    if (/(^|_)AAD(_|$)/i.test(key)) continue;
    const predicted = publishedValue(result, row);
    if (predicted === undefined || !Number.isFinite(predicted)) { unmatched.push(`${name} ${key}`); continue; }
    const type = result.operationResults?.find((o) => o.name === name)?.type ?? "";
    const bare = kind === "csv" ? key.slice(key.indexOf(":") + 1).split(".").pop()! : key;
    const q = kind === "stream" && !/^(T|P|F|vf)$/.test(key) ? { quantity: "x (by species)", unit: "" } : quantityOfKey(bare);
    out.push({ ...q, by: `${name}${q.quantity === bare ? "" : ` ${bare}`}`,
      model: kind === "diag" ? modelOf(opOf(name), type) : kind === "kpi" ? unitType(name) ?? name
        : kind === "stream" ? "stream" : fileStem(name),
      source: ANCHOR_SOURCE, measured, predicted });
  }
  return out;
}

/** The `reference {}` block of an operation: published values, with their
 *  source, that the dictionary itself sets beside the operation's answer. */
function referencePoints(result: RunResult, ops: readonly JsonDict[], taken: readonly MeasuredPoint[]): MeasuredPoint[] {
  const out: MeasuredPoint[] = [];
  for (const op of ops) {
    const ref = op["reference"];
    const name = text(op["name"]);
    const r = isDict(ref) ? result.operationResults?.find((o) => o.name === name) : undefined;
    if (!isDict(ref) || !r) continue;
    for (const [key, v] of Object.entries(ref)) {
      const measured = key === "tol" ? NaN : scalarToSI(v);
      const predicted = r.diagnostics[key];
      if (!Number.isFinite(measured) || predicted === undefined || !Number.isFinite(predicted)) continue;
      const q = quantityOfKey(key);
      const by = `${name}${q.quantity === key ? "" : ` ${key}`}`;
      if (taken.some((p) => p.by === by && p.quantity === q.quantity)) continue;
      out.push({ ...q, by, model: modelOf(op, r.type), source: text(ref["source"]) || "reference value", measured, predicted });
    }
  }
  return out;
}

/** THE ENGINE'S OWN STATISTIC of a fit's points, when it publishes one. */
function engineMeanOf(d: { [k: string]: number } | undefined, heldOut: boolean, kelvin: boolean): number | undefined {
  if (!d) return undefined;
  if (kelvin) return heldOut ? d["bubble_aad_heldout"] ?? d["aad_heldout_K"] : d["bubble_aad_fit"];
  return heldOut ? d["aad_heldout_pct"] : undefined;
}

/** Statistics the engine publishes with no table of points behind them. */
function engineMeans(result: RunResult, opOf: (n: string) => JsonDict | undefined): MeanDeviation[] {
  const out: MeanDeviation[] = [];
  for (const b of result.validation ?? [])
    for (const a of b.aad) {
      if (!a.property || a.status === "abscissaMismatch") continue;
      const kelvin = a.aadAbsUnit === "K" || deviatesInKelvin(quantityOfKey(a.property).unit);
      const absolute = a.aadRelPct === null || kelvin;
      const value = absolute ? a.aadAbs : a.aadRelPct;
      if (value === null || !Number.isFinite(value)) continue;
      out.push({ quantity: a.property, model: a.model, by: a.model, source: b.dataset, value, n: a.nUsed, origin: "engine",
        unit: !absolute ? "%" : kelvin ? "K" : a.aadAbsUnit && a.aadAbsUnit !== "-" ? a.aadAbsUnit : "absolute" });
    }
  for (const o of result.operationResults ?? []) {
    const set = sourceWord(datasetsOf(opOf(o.name)).fit, o.name);
    for (const [k, value] of Object.entries(o.diagnostics)) {
      const m = /^(?:(inSample|heldOut)_)?(?:(.+)_)?AAD(?:_total)?(?:_rel)?_pct$/.exec(k);
      if (!m || !Number.isFinite(value)) continue;
      const n = m[2] ? o.diagnostics[`${m[2]}_nMeas`] : undefined;
      out.push({ quantity: m[2] ?? "", model: modelOf(opOf(o.name), o.type), by: o.name,
        source: m[1] === "heldOut" ? `${set} (held out)` : set,
        unit: "%", value, origin: "engine", ...(n ? { n } : {}) });
    }
  }
  return out;
}

/** The mean absolute deviation of a group of points: null when none has one. */
export function meanAbsDeviation(points: readonly MeasuredPoint[]): { value: number; n: number } | null {
  const d = points.map(deviationOf).filter((v): v is number => v !== null && Number.isFinite(v));
  return d.length === 0 ? null : { value: d.reduce((a, v) => a + Math.abs(v), 0) / d.length, n: d.length };
}

/** The whole comparison of one run, or null when it has no measured or
 *  published value to compare with: then there is no view. */
export function measuredComparison(result: RunResult | null | undefined, o: {
  propsDict?: JsonDict | null;
  flowsheet?: JsonDict | null;
  anchors?: readonly AnchorRow[];
} = {}): MeasuredComparison | null {
  if (!result || result.status !== "done") return null;
  const ops = (Array.isArray(o.propsDict?.["operations"]) ? o.propsDict!["operations"] : []) as JsonDict[];
  const opOf = (n: string) => ops.find((x) => isDict(x) && x["name"] === n);
  const units = (Array.isArray(o.flowsheet?.["units"]) ? o.flowsheet!["units"] : []) as JsonDict[];
  const unitType = (n: string) => text(units.find((u) => isDict(u) && u["name"] === n)?.["type"]) || undefined;
  const unmatched: string[] = [];
  const fits = fitPoints(result, opOf);
  //  the same points in the operation's own file are the same points
  const tables = tablePoints(result, ops.filter(isDict)).filter((t) =>
    !fits.some((f) => same(f.measured, t.measured) && same(f.predicted, t.predicted)));
  const anchored = anchorPoints(result, o.anchors ?? [], opOf, unitType, unmatched);
  const points = [...fits, ...tables, ...anchored, ...referencePoints(result, ops.filter(isDict), anchored)];

  const published = engineMeans(result, opOf);
  const hasTotal = new Set((result.operationResults ?? [])
    .filter((r) => Object.keys(r.diagnostics).some((k) => /^AAD_total_pct$/.test(k))).map((r) => r.name));
  const groups = new Map<string, MeasuredPoint[]>();
  for (const p of points) {
    if (hasTotal.has(p.by)) continue;
    //  a fit's statistic is one operation's; an anchor's is its model's
    const k = [p.quantity, p.unit, p.model, p.source, p.x === undefined ? "" : p.by].join("\u0001");
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const means: MeanDeviation[] = [];
  for (const g of groups.values()) {
    const p = g[0]!;
    const kelvin = deviatesInKelvin(p.unit);
    const engine = p.source === ANCHOR_SOURCE ? undefined
      : engineMeanOf(result.operationResults?.find((r) => r.name === p.by)?.diagnostics, p.heldOut === true, kelvin);
    const own = meanAbsDeviation(g);
    if (engine === undefined && !own) continue;
    means.push({ quantity: p.quantity, model: p.model, by: p.x === undefined ? "" : p.by,
      source: p.source, unit: kelvin ? "K" : "%", value: engine ?? own!.value, n: own?.n ?? g.length,
      origin: engine === undefined ? "points" : "engine" });
  }
  for (const m of published) {
    //  a total with no name of its own is about the operation's own points
    const quantity = m.quantity || points.find((p) => p.by === m.by)?.quantity || m.model;
    //  two operations of one model on one data set are told apart by name
    const twin = published.some((q) => q !== m && q.quantity === m.quantity && q.model === m.model && q.source === m.source);
    means.push({ ...m, quantity, ...(twin && m.model !== m.by ? { model: `${m.model} (${m.by})` } : {}) });
  }
  return points.length === 0 && means.length === 0 ? null : { points, means, unmatched };
}

/** What the drawing offers: each quantity with its unit, most points first. */
export function quantitiesOf(points: readonly MeasuredPoint[]): { key: string; label: string; n: number }[] {
  const n = new Map<string, number>();
  for (const p of points) {
    const k = quantityKey(p);
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  return [...n].map(([key, count]) => ({ key, label: key, n: count })).sort((a, b) => b.n - a.n);
}

export const quantityKey = (p: Pick<MeasuredPoint, "quantity" | "unit">): string =>
  (p.unit ? `${p.quantity} [${p.unit}]` : p.quantity);

/** A log axis is asked for when every value is positive and they span more
 *  than `decades` powers of ten. */
export function wantsLog(values: readonly number[], decades = 1.5): boolean {
  if (values.length < 2 || values.some((v) => !(v > 0))) return false;
  return Math.log10(Math.max(...values) / Math.min(...values)) >= decades;
}

/** The points as a CSV, for the download. */
export function pointsCsv(points: readonly MeasuredPoint[]): string {
  const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = "quantity,unit,model,published_by,source,x_name,x,measured,predicted,deviation,deviation_unit";
  return [head, ...points.map((p) => [cell(p.quantity), p.unit, cell(p.model), cell(p.by), cell(p.source),
    cell(p.xLabel ?? ""), p.x ?? "", p.measured, p.predicted, deviationOf(p) ?? "",
    deviatesInKelvin(p.unit) ? "K" : "%"].join(","))].join("\n") + "\n";
}
