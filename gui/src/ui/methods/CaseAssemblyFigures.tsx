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
  The drawn figures of the chapter "Assembly of a case from its dictionaries"
  (BACKLOG C1030).

    ReadingOrderFigure   which file each move of the assembly reads, and how far
                         each damaged copy gets before it stops
    RecordFigure         where each entry of a component record comes from, for a
                         delta laid on the catalogue and for a record read alone

  The moves, the files, their readers and the damaged copies are those of
  caseAssembly.ts; the records are the texts of the bundled files.
\*---------------------------------------------------------------------------*/

import { parse } from "../../dict/parser.js";
import { toJson } from "../../dict/json.js";
import { rawRecordFor } from "../../case/catalogue.js";
import { tutorialByName } from "../../cases/tutorials.js";
import { ASSEMBLY, BREAKS, FILE_ROLES, type CaseBreak, type CiteName, type FileRole } from "./caseAssembly.js";
import { COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, Panels, REJECT, T, wide } from "./figureMarks.js";

// ---- 1. the order of reading ---------------------------------------------------------------------------------

/** The move (its index in ASSEMBLY) in which each refusal of the chapter is thrown. */
const MOVE_OF: { readonly [s in CaseBreak["site"]]?: CiteName } = {
  completenessMissing: "completeness", activityRefusal: "thermoBuild", overSpecified: "stateRead", unitUnknown: "stateRead",
};
const moveIndex = (c: CiteName): number => ASSEMBLY.findIndex((m) => m.cite === c);
export const stopMove = (b: CaseBreak): number => moveIndex(MOVE_OF[b.site] ?? b.site);
/** The moves that open a file: those that name it, and those cited by its table of readers. */
export const readMoves = (r: FileRole): number[] =>
  ASSEMBLY.flatMap((m, i) => (m.reads === r.path || r.readers.some((q) => q.cite === m.cite) ? [i] : []));
/** The files the assembly opens, first one first. */
export const readFiles = (): { role: FileRole; at: number[] }[] =>
  FILE_ROLES.map((role) => ({ role, at: readMoves(role) })).filter((q) => q.at.length > 0).sort((a, b) => a.at[0]! - b.at[0]!);

export const MOVE_W = 14.5;
export function ReadingOrderFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const files = readFiles(), n = ASSEMBLY.length, x0 = 146, X = (i: number): number => x0 + i * MOVE_W, rowH = 17, y0 = 42;
  const pass = moveIndex("thermoBuild"), after = moveIndex("postChain"), y1 = y0 + rowH * files.length, y2 = y1 + 34, H = y2 + rowH * (BREAKS.length + 1);
  const phases = [{ name: "start-up", a: 0, b: pass }, { name: "one pass", a: pass, b: after }, { name: "after", a: after, b: n }];
  const model = BREAKS.find((b) => b.site === "activityRefusal")!, opened = files.find((f) => f.role.path === model.edit.file)!.at[0]!;
  return (
    <Frame id="reading-order" mark={mark} caption={`The ${n} moves of the list above, left to right.  Top: the file each move opens.  Bottom: how far a run gets, in the case as shipped and in the four damaged copies of the last section; the red square is the move that stops.  `
      + `The stop is at the first move that lacked something it needed, and every move to its left was completed.  It can come later than the first reading of the file at fault: the file with the misspelled word is opened at move ${opened + 1}, and the word is looked up at move ${stopMove(model) + 1}, when the package is built.  A scheme: one column is one move, whatever time it takes.`}>
      <svg viewBox={`0 0 400 ${H + 4}`} style={wide(660)} role="img" aria-label={`${files.length} files against ${n} moves of the assembly, with the move at which each of ${BREAKS.length} damaged copies stops`}>
        {phases.map((p) => <g key={p.name}><T x={(X(p.a) + X(p.b)) / 2} y={11} bold size={10}>{p.name}</T><line x1={X(p.a) + 2} x2={X(p.b) - 2} y1={16} y2={16} stroke={INK} /></g>)}
        {ASSEMBLY.map((_, i) => <T key={i} x={X(i) + MOVE_W / 2} y={30} size={9} fill={DIM}>{i + 1}</T>)}
        {phases.slice(1).map((p) => <line key={p.name} x1={X(p.a)} x2={X(p.a)} y1={20} y2={H} stroke={DIM} strokeDasharray="2 3" />)}
        {files.map((f, k) => {
          const y = y0 + k * rowH;
          return (
            <g key={f.role.path} data-file={f.role.path} data-moves={f.at.map((i) => i + 1).join(" ")}>
              <T x={x0 - 6} y={y + 4} anchor="end" size={9.5}>{f.role.path}</T>
              <line x1={x0} x2={X(n)} y1={y} y2={y} stroke={DIM} strokeOpacity={0.3} />
              {f.at.map((i) => <circle key={i} cx={X(i) + MOVE_W / 2} cy={y} r={4.6} fill={COLD} />)}
            </g>
          );
        })}
        <T x={x0 - 6} y={y1 + 20} anchor="end" size={10} bold>how far the run gets</T>
        {[null, ...BREAKS].map((b, k) => {
          const y = y2 + k * rowH, stop = b ? stopMove(b) : n;
          return (
            <g key={b?.id ?? "intact"} data-run={b?.id ?? "intact"} data-stop={b ? stop + 1 : 0}>
              <T x={x0 - 6} y={y + 4} anchor="end" size={9.5}>{b ? b.label.replace(" and vaporFraction declared", ", vaporFraction given") : "case as shipped"}</T>
              <rect x={x0} y={y - 5} width={stop * MOVE_W} height={10} fill={b ? REJECT : FLOW} opacity={b ? 0.45 : 0.85} data-width={stop * MOVE_W} />
              {b && <rect x={X(stop) + 1} y={y - 6} width={MOVE_W - 2} height={12} fill={LOSS} />}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 2. one record from two files -------------------------------------------------------------------------------

/** Two bundled cases that carry a record under a name of the catalogue: a delta, and a full record of their own. */
export const RECORD_EXAMPLES = [
  { case: "steady/distillation/totalReflux03_glass_pilot", component: "benzene" },
  { case: "batch/combustion/kinetics01_oh_decay", component: "water" },
] as const;
/** The words by which a case file says what it is (records::checkLocalShadow). */
const DECLARATIONS = ["overlayOf", "variationOf"] as const;
/** Entries that describe the record and carry no property. */
const ABOUT = new Set<string>([...DECLARATIONS, "variationReason", "reviewStatus", "reviewReason", "provenance"]);
export interface RecordRow { key: string; catalogue: boolean; own: boolean; from: "case" | "catalogue" | null }
export interface RecordRead { component: string; case: string; declaration: typeof DECLARATIONS[number]; rows: RecordRow[] }
const keysOf = (text: string, name: string): string[] => Object.keys(toJson(parse(text, { sourceName: name })));

/** PAGE: the entries of the two files side by side, and the file each one is taken from under the declaration of the case file. */
export function recordRead(e: { case: string; component: string }): RecordRead | null {
  const base = rawRecordFor(e.component), own = tutorialByName(e.case)?.files.rawFiles?.[`constant/components/${e.component}.dat`];
  if (!base || !own) return null;
  const a = keysOf(base, e.component), b = keysOf(own, e.component), declaration = DECLARATIONS.find((d) => b.includes(d));
  if (!declaration) return null;
  const rows = [...new Set([...a, ...b])].filter((k) => !ABOUT.has(k)).map((key): RecordRow => {
    const catalogue = a.includes(key), mine = b.includes(key);
    return { key, catalogue, own: mine, from: mine ? "case" : declaration === "overlayOf" ? "catalogue" : null };
  });
  return { component: e.component, case: e.case, declaration, rows };
}

function RecordPanel({ r }: { r: RecordRead }): JSX.Element {
  const x = [172, 226, 288], w = 34, rowH = 13, y0 = 50, H = y0 + rowH * r.rows.length;
  const cell = (cx: number, y: number, on: boolean, fill: string): JSX.Element => on
    ? <rect x={cx - w / 2} y={y - 5} width={w} height={10} fill={fill} />
    : <line x1={cx - 4} x2={cx + 4} y1={y} y2={y} stroke={DIM} />;
  return (
    <svg viewBox={`0 0 320 ${H}`} style={wide(430)} role="img" data-record={r.declaration} data-own={r.rows.filter((q) => q.from === "case").length} data-taken={r.rows.filter((q) => q.from === "catalogue").length}
      aria-label={`Entries of the record of ${r.component} under ${r.declaration}: in the catalogue, in the case file, and used by the run`}>
      <T x={160} y={13} bold size={12}>{`${r.declaration} ${r.component};`}</T>
      <T x={x[0]!} y={31} size={10} fill={DIM}>catalogue</T><T x={x[1]!} y={31} size={10} fill={DIM}>case file</T><T x={x[2]!} y={31} size={10} bold>run uses</T>
      <line x1={x[2]! - 27} x2={x[2]! - 27} y1={22} y2={H} stroke={DIM} strokeDasharray="2 3" />
      {r.rows.map((q, i) => {
        const y = y0 + i * rowH - 4;
        return (
          <g key={q.key} data-entry={q.key} data-from={q.from ?? "absent"}>
            <T x={146} y={y + 4} anchor="end" size={9.5} fill={q.from ? INK : DIM}>{q.key}</T>
            {cell(x[0]!, y, q.catalogue, COLD)}{cell(x[1]!, y, q.own, HEAT)}{cell(x[2]!, y, q.from !== null, q.from === "case" ? HEAT : COLD)}
          </g>
        );
      })}
    </svg>
  );
}
export function RecordFigure({ mark }: { mark?: React.ReactNode }): JSX.Element | null {
  const rs = RECORD_EXAMPLES.map(recordRead).filter((r): r is RecordRead => r !== null);
  if (rs.length < RECORD_EXAMPLES.length) return null;
  const [d, v] = rs as [RecordRead, RecordRead], count = (r: RecordRead, f: RecordRow["from"]): number => r.rows.filter((q) => q.from === f).length;
  return (
    <Frame id="record-tiers" mark={mark} caption={`Two bundled cases that hold a file under a name of the catalogue, entry by entry.  First (${d.case.split("/").pop()}): the file declares itself a delta, writes ${count(d, "case")} entry of ${d.component}, and the other ${count(d, "catalogue")} come from the catalogue.  `
      + `Second (${v.case.split("/").pop()}): the file declares a full record of its own for ${v.component} and is read alone, so the ${count(v, null)} entries that only the catalogue holds stay out of the run.  In both, an entry the case writes is the one used; what the file declares itself to be settles the rest.  Entries that describe the record itself are left out of the drawing.`}>
      <Panels min={300}>{rs.map((r) => <RecordPanel key={r.declaration} r={r} />)}</Panels>
      <Key items={[{ color: COLD, name: "from the catalogue" }, { color: HEAT, name: "from the case" }]} />
    </Frame>
  );
}
