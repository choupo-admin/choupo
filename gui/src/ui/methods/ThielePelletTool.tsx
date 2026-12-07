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
  ThielePelletTool -- the chapter "Catalyst pellet: diffusion and reaction"
  (tool thiele), in the handbook form of C535
  (docs/design/c535-handbook-chapter.md): the text is DATA in thieleLesson.ts
  (opening paragraph, seven sections, problems, limits), the figure and its
  controls stand first and are drawn by the engine at once, and a worked
  example stands in each section where its quantity is defined.

  The engine's `thielePellet` property operation solves the isothermal
  first-order boundary-value problem inside one catalyst pellet and publishes
  the field, the effectiveness factor and the classical eta(phi) family.

  WHAT IS ON SCREEN, and which published column feeds it:

    * THREE CROSS-SECTIONS -- slab, cylinder, sphere -- each painted from its OWN
      run's `c_over_cs` column against `xi` (the normalised coordinate from the
      pellet CENTRE).  At one modulus the three carry different colour: the
      sphere has the most surface per unit volume, so its core is the least
      starved.
    * THE PROFILE CHART -- the same `c_over_cs` as a curve against `xi`, with
      `c_over_cs_closedForm` drawn over it dashed.  Both come out of the same
      CSV row, so the numerical method is checked on the figure.
    * ETA, beside each shape -- `eta` and `eta_closedForm` from the operation's
      own diagnostics.  eta is the volume integral of the field and nothing
      here integrates, differentiates or interpolates.
    * THE ETA(PHI) FAMILY (second view) -- the `pelletEtaPhi.csv` family over all
      three geometries, with the three runs' own (phi, eta) marked on it.

  ZERO PHYSICS IN TYPESCRIPT in the figure: the engine publishes the numerical
  answer AND its closed form in the same row.  Two VIEW transforms are declared
  where they happen -- a log10 abscissa on the family chart, and the stride that
  reduces a 401-row field to about ninety drawn bands (a stride DROPS published
  rows and never averages them).  The worked examples add arithmetic on
  published numbers, each marked as the chapter's own arithmetic.

  THREE RUNS, ONE WITNESS.  The field CSV carries one geometry because a case
  declares one pellet, so the comparison needs three runs of the witness with
  the catalyst record's `geometry` word swapped and, for the slab alone, the
  characteristic dimension's KEY renamed (the engine rejects `radius` on a
  slab).  Everything else about the three is identical.

  Inline SVG (the Merkel / Levenspiel precedent): the plotting bundle cannot
  load outside a browser, and the reading and the geometry live in a plain
  module (case/thielePellet.ts) that tests/thielePelletTool.test.ts pins with
  no mock.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, NumberInput, SegmentedControl, Slider,
  Stack, Table, Text, Title, Tooltip,
} from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { useMethodRun } from "../../case/methodRun.js";
import {
  FIELD_CSV, GEOMETRIES, RATE_CONSTANT_LADDER, SWEEP_CSV, THIELE_KNOBS,
  THIELE_WITNESS, WITNESS_CARRIER, WITNESS_CATALYST,
  WITNESS_SPECIES, defaultKnobValues, fieldBands, fieldColor,
  fieldTemperatureRange, temperatureColor,
  nearestLadderIndex, overridesFor, readEtaPhiSweep, readPelletDiagnostics,
  readPelletField,
  type FieldRead, type PelletDiagnostics, type PelletGeometry, type Read,
  type SweepRead, type ThieleKnobValues,
} from "../../case/thielePellet.js";
import { KnobField, KnobSlider } from "./knobPanel.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import {
  THIELE_LIMITS, THIELE_OPENING, THIELE_QUIZ, THIELE_STEPS,
} from "./thieleLesson.js";

// ---- palette ----------------------------------------------------------------

const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const GRID = "var(--mantine-color-default-border)";

/** One colour per shape, used for the cross-section outline, the profile curve
 *  and the family series — so a reader who has learned the shape from the
 *  drawing can follow it across all three panels. */
const C_GEO: Record<string, string> = {
  slab: "#ffb74d", cylinder: "#26c6da", sphere: "#ce93d8",
};

const fmt = (v: number | null | undefined, d = 4): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toPrecision(d) : "—";

const sci = (v: number | null | undefined, d = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toExponential(d) : "—";

// ---- the frame --------------------------------------------------------------

const FW = 920, FH = 664;
const CELL_W = 300;
const CELL_X = [4, 310, 616];
const STRIP_Y = 4, STRIP_H = 208;
const DISC_R = 52;
const SLAB_HW = 88, SLAB_HH = 50;
/** Where a cross-section's centre sits inside its cell.  The vertical budget
 *  is tight and was got wrong once: the disc's caption baseline and the eta
 *  line collided at 4 px.  Cell layout, top to bottom: name 18, moduli 32,
 *  shape centred at 104, caption 168, eta 190, its closed form 203, strip ends
 *  at 212. */
const CELL_CY = STRIP_Y + 100;
/** How many bands a cross-section is painted with.  A 401-point field would
 *  otherwise be 400 rings most of which are narrower than a pixel. */
const MAX_BANDS = 90;

const PLOT_L = 58, PLOT_R = FW - 14, PLOT_T = STRIP_Y + STRIP_H + 40;
const PLOT_B = FH - 34;

interface Run {
  geometry: PelletGeometry;
  result: RunResult | null;
  err: string | null;
  busy: boolean;
  field: Read<FieldRead> | null;
  diag: PelletDiagnostics | null;
}

// ---- one pellet cross-section ------------------------------------------------

/** Paint one shape from its own published field.  Bands are piecewise constant
 *  over intervals whose two ends are published `xi`, filled with one published
 *  `c_over_cs`; the rings are drawn outside-in so each visible annulus shows
 *  the value published at its inner edge. */
function CrossSection({ run, x, paint, tRange }: {
  run: Run; x: number;
  /** Which published quantity the SAME geometry is coloured by.  One picture,
   *  two stories: a toggle costs no layout, where a second strip of discs
   *  would have to come out of the height budget MenuBar.tsx measured. */
  paint: "concentration" | "temperature";
  /** Normalisation for the temperature ramp, shared across the three shapes so
   *  the same colour means the same kelvin in all of them.  An absolute ramp
   *  would paint every pellet identically; a PER-SHAPE one would make three
   *  different pellets look alike, which is worse. */
  tRange: { lo: number; hi: number } | null;
}): JSX.Element {
  const g = run.geometry;
  const colour = C_GEO[g] ?? TEXT;
  const cx = x + CELL_W / 2;
  const cy = CELL_CY;
  const read = run.field && run.field.ok ? run.field.read : null;
  const bands = read ? fieldBands(read.rows, MAX_BANDS) : [];
  const d = run.diag;

  //  A band with no published temperature keeps the CONCENTRATION colour
  //  rather than falling to the ramp's cold end: painting "no datum" as
  //  "coldest" is a number where there is none.
  const bandFill = (b: { u: number; tK?: number }): string => {
    if (paint === "concentration") return fieldColor(b.u);
    if (b.tK === undefined || !tRange || tRange.hi <= tRange.lo)
      return fieldColor(b.u);
    return temperatureColor((b.tK - tRange.lo) / (tRange.hi - tRange.lo));
  };

  return (
    <g>
      <text x={cx} y={STRIP_Y + 18} textAnchor="middle" fontSize={13}
        fill={colour} fontWeight={600}>{g}</text>
      <text x={cx} y={STRIP_Y + 32} textAnchor="middle" fontSize={10} fill={INK}>
        φ = {fmt(d?.phi, 4)} (on Λ = V/S) · φ_c = {fmt(d?.phiChar, 4)}
      </text>

      {bands.length === 0 ? (
        <text x={cx} y={cy} textAnchor="middle" fontSize={11} fill={INK}>
          {run.busy ? "solving…" : "no field published"}
        </text>
      ) : g === "slab" ? (
        <g>
          {/* Both halves of the slab, mirrored about the centre plane: the
              published field runs from the centre (xi = 0) to one face. */}
          {bands.map((b, i) => (
            <g key={i}>
              <rect x={cx + b.from * SLAB_HW} y={cy - SLAB_HH}
                width={Math.max(0.4, (b.to - b.from) * SLAB_HW)}
                height={2 * SLAB_HH} fill={bandFill(b)} />
              <rect x={cx - b.to * SLAB_HW} y={cy - SLAB_HH}
                width={Math.max(0.4, (b.to - b.from) * SLAB_HW)}
                height={2 * SLAB_HH} fill={bandFill(b)} />
            </g>
          ))}
          <rect x={cx - SLAB_HW} y={cy - SLAB_HH} width={2 * SLAB_HW}
            height={2 * SLAB_HH} fill="none" stroke={colour} strokeWidth={1.6} />
          <line x1={cx} y1={cy - SLAB_HH} x2={cx} y2={cy + SLAB_HH}
            stroke={GRID} strokeWidth={1} strokeDasharray="3 4" />
          <text x={cx} y={cy + SLAB_HH + 14} textAnchor="middle" fontSize={9}
            fill={INK}>centre plane · faces at ξ = 1</text>
        </g>
      ) : (
        <g>
          {[...bands].reverse().map((b, i) => (
            <circle key={i} cx={cx} cy={cy} r={Math.max(0.4, b.to * DISC_R)}
              fill={bandFill(b)} />
          ))}
          <circle cx={cx} cy={cy} r={DISC_R} fill="none" stroke={colour}
            strokeWidth={1.6} />
          <circle cx={cx} cy={cy} r={1.8} fill={GRID} />
          <text x={cx} y={cy + DISC_R + 14} textAnchor="middle" fontSize={9}
            fill={INK}>
            {g === "cylinder"
              ? "section ⊥ the axis · surface at ξ = 1"
              : "great-circle section · surface at ξ = 1"}
          </text>
        </g>
      )}

      {/* ETA, beside the shape it belongs to: the consequence the field has. */}
      <text x={cx} y={STRIP_Y + 186} textAnchor="middle" fontSize={12}
        fill={TEXT}>η = {fmt(d?.eta, 5)}</text>
      <text x={cx} y={STRIP_Y + 199} textAnchor="middle" fontSize={9.5}
        fill={INK}>
        closed form {fmt(d?.etaClosed, 5)} · c(centre)/c_s = {fmt(d?.cCentre, 4)}
      </text>
    </g>
  );
}

// ---- the colour legend -------------------------------------------------------

/*  THE LEGEND MUST DESCRIBE THE RAMP THAT IS ACTUALLY PAINTED.
 *
 *  It took no `paint` prop at all: switching the discs to temperature
 *  repainted them with `temperatureColor` while this went on drawing the
 *  concentration ramp and writing "fill = c/c_s".  A key that names the wrong
 *  quantity is worse than no key -- the reader has no way to see it is wrong,
 *  and every colour they read is mis-attributed.  */
function RampLegend({ y, paint, tRange }: {
  y: number;
  paint: "concentration" | "temperature";
  tRange: { lo: number; hi: number } | null;
}): JSX.Element {
  const x0 = PLOT_L, w = 190, steps = 40;
  const hot = paint === "temperature" && tRange !== null;
  const ramp = (t: number): string =>
    hot ? temperatureColor(t) : fieldColor(t);
  return (
    <g>
      {Array.from({ length: steps }, (_, i) => (
        <rect key={i} x={x0 + (i * w) / steps} y={y} width={w / steps + 0.6}
          height={9} fill={ramp(i / (steps - 1))} />
      ))}
      <rect x={x0} y={y} width={w} height={9} fill="none" stroke={GRID} />
      <text x={x0 - 6} y={y + 8} textAnchor="end" fontSize={9} fill={INK}>
        {hot ? tRange!.lo.toFixed(1) : "0"}
      </text>
      <text x={x0 + w + 6} y={y + 8} fontSize={9} fill={INK}>
        {hot ? tRange!.hi.toFixed(1) : "1"}
      </text>
      <text x={x0 + w + (hot ? 46 : 22)} y={y + 8} fontSize={9.5} fill={INK}>
        {hot ? "fill = T [K], as published" : "fill = c/c_s, as published"}
      </text>
    </g>
  );
}

/** What a solid line, a dashed line and each colour mean.  A LEGEND and not a
 *  tooltip: the whole claim of this drawing is that two curves lie on top of
 *  each other, and a reader who cannot tell which is which cannot check it. */
function TraceLegend({ y }: { y: number }): JSX.Element {
  const x0 = 440;
  return (
    <g>
      <line x1={x0} y1={y + 4} x2={x0 + 22} y2={y + 4} stroke={TEXT}
        strokeWidth={2.4} />
      <text x={x0 + 27} y={y + 8} fontSize={9.5} fill={INK}>numerical</text>
      <line x1={x0 + 92} y1={y + 4} x2={x0 + 114} y2={y + 4} stroke={TEXT}
        strokeWidth={1.1} strokeDasharray="5 4" />
      <text x={x0 + 119} y={y + 8} fontSize={9.5} fill={INK}>closed form</text>
      {GEOMETRIES.map((g, i) => (
        <g key={g}>
          <rect x={x0 + 205 + i * 76} y={y} width={9} height={9}
            fill={C_GEO[g] ?? TEXT} />
          <text x={x0 + 218 + i * 76} y={y + 8} fontSize={9.5}
            fill={INK}>{g}</text>
        </g>
      ))}
    </g>
  );
}

// ---- the profile chart -------------------------------------------------------

function ProfileChart({ runs }: { runs: readonly Run[] }): JSX.Element {
  const toX = (xi: number) => PLOT_L + xi * (PLOT_R - PLOT_L);
  const toY = (u: number) => PLOT_B - u * (PLOT_B - PLOT_T);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <g>
      {ticks.map((t) => (
        <g key={`gx${t}`}>
          <line x1={toX(t)} y1={PLOT_T} x2={toX(t)} y2={PLOT_B} stroke={GRID}
            strokeWidth={0.6} opacity={0.6} />
          <text x={toX(t)} y={PLOT_B + 14} textAnchor="middle" fontSize={10}
            fill={INK}>{t}</text>
        </g>
      ))}
      {ticks.map((t) => (
        <g key={`gy${t}`}>
          <line x1={PLOT_L} y1={toY(t)} x2={PLOT_R} y2={toY(t)} stroke={GRID}
            strokeWidth={0.6} opacity={0.6} />
          <text x={PLOT_L - 8} y={toY(t) + 3.5} textAnchor="end" fontSize={10}
            fill={INK}>{t}</text>
        </g>
      ))}
      <text x={(PLOT_L + PLOT_R) / 2} y={PLOT_B + 28} textAnchor="middle"
        fontSize={11} fill={INK}>
        ξ — normalised coordinate, 0 at the pellet centre, 1 at its surface
      </text>
      <text x={14} y={(PLOT_T + PLOT_B) / 2} fontSize={11} fill={INK}
        transform={`rotate(-90 14 ${(PLOT_T + PLOT_B) / 2})`}
        textAnchor="middle">c / c_s</text>

      {runs.map((r) => {
        if (!r.field || !r.field.ok) return null;
        const rows = r.field.read.rows;
        const colour = C_GEO[r.geometry] ?? TEXT;
        const num = rows.map((p) => `${toX(p.xi).toFixed(1)},${toY(p.u).toFixed(1)}`).join(" ");
        const cf = rows.map((p) => `${toX(p.xi).toFixed(1)},${toY(p.uClosed).toFixed(1)}`).join(" ");
        return (
          <g key={r.geometry}>
            <polyline points={num} fill="none" stroke={colour} strokeWidth={2.4} />
            <polyline points={cf} fill="none" stroke={TEXT} strokeWidth={1.1}
              strokeDasharray="5 4" opacity={0.85} />
          </g>
        );
      })}
    </g>
  );
}

// ---- the eta(phi) family -----------------------------------------------------

function FamilyChart({ sweep, runs }: {
  sweep: SweepRead; runs: readonly Run[];
}): JSX.Element {
  //  THE ABSCISSA IS log10(phi) — a VIEW transform over published numbers, and
  //  the only one on this chart.  The classical plot is read on a log modulus;
  //  drawing it linearly would put nine tenths of the family in the last inch.
  const all = sweep.series.flatMap((s) => s.points.map((p) => Math.log10(p.phi)));
  const lo = Math.min(...all), hi = Math.max(...all);
  const span = hi - lo > 1e-9 ? hi - lo : 1;
  const toX = (phi: number) =>
    PLOT_L + ((Math.log10(phi) - lo) / span) * (PLOT_R - PLOT_L);
  const toY = (eta: number) => PLOT_B - Math.min(1, Math.max(0, eta)) * (PLOT_B - PLOT_T);
  const decades: number[] = [];
  for (let e = Math.ceil(lo); e <= Math.floor(hi); ++e) decades.push(10 ** e);
  const yticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <g>
      {decades.map((p) => (
        <g key={`fx${p}`}>
          <line x1={toX(p)} y1={PLOT_T} x2={toX(p)} y2={PLOT_B} stroke={GRID}
            strokeWidth={0.6} opacity={0.6} />
          <text x={toX(p)} y={PLOT_B + 14} textAnchor="middle" fontSize={10}
            fill={INK}>{p}</text>
        </g>
      ))}
      {yticks.map((t) => (
        <g key={`fy${t}`}>
          <line x1={PLOT_L} y1={toY(t)} x2={PLOT_R} y2={toY(t)} stroke={GRID}
            strokeWidth={0.6} opacity={0.6} />
          <text x={PLOT_L - 8} y={toY(t) + 3.5} textAnchor="end" fontSize={10}
            fill={INK}>{t}</text>
        </g>
      ))}
      <text x={(PLOT_L + PLOT_R) / 2} y={PLOT_B + 28} textAnchor="middle"
        fontSize={11} fill={INK}>
        φ, the generalised modulus on Λ = V/S (log axis — a view transform over
        the published φ column)
      </text>
      <text x={14} y={(PLOT_T + PLOT_B) / 2} fontSize={11} fill={INK}
        transform={`rotate(-90 14 ${(PLOT_T + PLOT_B) / 2})`}
        textAnchor="middle">η</text>

      {sweep.series.map((s) => {
        const colour = C_GEO[s.geometry] ?? TEXT;
        const num = s.points.map((p) => `${toX(p.phi).toFixed(1)},${toY(p.eta).toFixed(1)}`).join(" ");
        const cf = s.points.map((p) => `${toX(p.phi).toFixed(1)},${toY(p.etaClosed).toFixed(1)}`).join(" ");
        return (
          <g key={s.geometry}>
            <polyline points={num} fill="none" stroke={colour} strokeWidth={2.2} />
            <polyline points={cf} fill="none" stroke={TEXT} strokeWidth={1.1}
              strokeDasharray="5 4" opacity={0.85} />
            <text x={toX(s.points[s.points.length - 1]!.phi) - 6}
              y={toY(s.points[s.points.length - 1]!.eta) - 6} textAnchor="end"
              fontSize={10} fill={colour}>{s.geometry}</text>
          </g>
        );
      })}

      {/* The three runs' OWN pellets, on the family they belong to. */}
      {runs.map((r) => {
        const phi = r.diag?.phi, eta = r.diag?.eta;
        if (!Number.isFinite(phi) || !Number.isFinite(eta)) return null;
        const colour = C_GEO[r.geometry] ?? TEXT;
        return (
          <g key={`m${r.geometry}`}>
            <circle cx={toX(phi!)} cy={toY(eta!)} r={5} fill="none"
              stroke={colour} strokeWidth={2.2} />
            <circle cx={toX(phi!)} cy={toY(eta!)} r={1.8} fill={colour} />
          </g>
        );
      })}
    </g>
  );
}

// ---- the rate-constant knob (exact entry + a half-decade ladder) -------------

/** The rate-constant knob's descriptor, resolved ONCE out of the registry the
 *  overrides are built from — never a second copy of its range or its
 *  default. */
const RATE_KNOB = THIELE_KNOBS.find((k) => k.id === "rateConstant")!;

function RateConstantKnob({ value, onChange }: {
  value: number; onChange: (v: number) => void;
}): JSX.Element {
  const knob = RATE_KNOB;
  return (
    <KnobField label={knob.label} hint={knob.why}>
      <NumberInput size="xs" value={value} min={knob.min} max={knob.max}
        step={knob.step} w="100%"
        onChange={(v) => {
          const n = typeof v === "number" ? v : Number(v);
          if (Number.isFinite(n) && n > 0) onChange(n);
        }} />
      {/* The slider walks a half-decade LADDER of literal values — four decades
          of k is unreachable on a linear handle, and every rung below is
          written into the dict verbatim. */}
      <Slider size="xs" mt={6} min={0} max={RATE_CONSTANT_LADDER.length - 1}
        step={1} value={nearestLadderIndex(value)} label={null}
        onChange={(i) => onChange(RATE_CONSTANT_LADDER[i]!)} />
      <Text size="xs" c="dimmed" mt={2}>
        ladder: {RATE_CONSTANT_LADDER.join(" · ")} 1/s
      </Text>
    </KnobField>
  );
}

// ---- the chapter's worked examples ---------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">
    The example is evaluated once the engine's runs of the three shapes are in hand.
  </Text>
);

/** A table of cells, scrolling sideways where the page is narrow. */
function Grid({ head, rows, tag }: {
  head: readonly string[]; rows: readonly (readonly string[])[]; tag: string;
}): JSX.Element {
  return (
    <Table.ScrollContainer minWidth={460}>
      <Table withTableBorder withColumnBorders fz="xs" data-example-table={tag}>
        <Table.Thead><Table.Tr>
          {head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i}>
              {r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

/** The shape factor s of a geometry: 0 slab, 1 cylinder, 2 sphere. */
const shapeFactor = (g: PelletGeometry): number => GEOMETRIES.indexOf(g);

// ---- the tool ----------------------------------------------------------------

export function ThielePelletTool(): JSX.Element {
  const [knobs, setKnobs] = useState<ThieleKnobValues>(defaultKnobValues);
  const [view, setView] = useState<"field" | "family">("field");
  //  WHICH published quantity paints the discs.  Defaults to concentration,
  //  so a witness with no `thermal {}` block behaves exactly as before.
  const [paint, setPaint] =
    useState<"concentration" | "temperature">("concentration");
  const knobsKey = JSON.stringify(knobs);

  //  THREE RUNS of ONE witness, one per shape.  The hooks are unconditional and
  //  in a fixed order; the geometry rides in the key so a shape change is a new
  //  run rather than a stale one.
  const slab = useMethodRun(THIELE_WITNESS, overridesFor(knobs, "slab"),
    `${knobsKey}|slab`, "choupoProps");
  const cylinder = useMethodRun(THIELE_WITNESS, overridesFor(knobs, "cylinder"),
    `${knobsKey}|cylinder`, "choupoProps");
  const sphere = useMethodRun(THIELE_WITNESS, overridesFor(knobs, "sphere"),
    `${knobsKey}|sphere`, "choupoProps");

  //  The memo depends on the RUN STATE, not on the hooks' return objects: those
  //  are fresh literals on every render, and a 401-row field would be re-parsed
  //  on every keystroke in the panel.
  const runs: Run[] = useMemo(() => {
    const raw = [
      { result: slab.result, err: slab.err, busy: slab.busy },
      { result: cylinder.result, err: cylinder.err, busy: cylinder.busy },
      { result: sphere.result, err: sphere.err, busy: sphere.busy },
    ];
    return GEOMETRIES.map((geometry, i) => {
      const r = raw[i]!;
      const csv = r.result?.csvFiles?.[FIELD_CSV];
      return {
        geometry, result: r.result, err: r.err, busy: r.busy,
        field: csv ? readPelletField(csv) : null,
        diag: readPelletDiagnostics(r.result?.operationResults),
      };
    });
  }, [slab.result, slab.err, slab.busy,
    cylinder.result, cylinder.err, cylinder.busy,
    sphere.result, sphere.err, sphere.busy]);

  const busy = runs.some((r) => r.busy);
  const bySphere = runs.find((r) => r.geometry === "sphere");
  const live: EngineRun = {
    mode: "live", case: THIELE_WITNESS, busy, runKey: knobsKey,
    responds: ["rate constant", "dimension", "tortuosity", "surface temperature", "grid points"],
  };

  //  ONE temperature range ACROSS THE THREE SHAPES, so the same colour means
  //  the same kelvin in all of them.  Null when no run published a
  //  temperature: the control then does not appear.
  const tRange = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    for (const r of runs) {
      const read = r.field && r.field.ok ? r.field.read : null;
      const range = read ? fieldTemperatureRange(read.rows) : null;
      if (!range) continue;
      if (range.lo < lo) lo = range.lo;
      if (range.hi > hi) hi = range.hi;
    }
    return Number.isFinite(lo) && Number.isFinite(hi) ? { lo, hi } : null;
  }, [runs]);
  const hasTemperature = tRange !== null;

  //  THE FAMILY IS PUBLISHED IDENTICALLY BY ALL THREE RUNS (it is parametric in
  //  phi and holds no pellet fixed), so it is read from the FIRST run that
  //  produced one, in the fixed geometry order.
  const family = useMemo(() => {
    for (const r of runs) {
      const csv = r.result?.csvFiles?.[SWEEP_CSV];
      if (csv) return { geometry: r.geometry, read: readEtaPhiSweep(csv) };
    }
    return null;
  }, [runs]);

  //  The engine's own advisories, de-duplicated by text (the three runs raise
  //  the same ones).
  const advisories = useMemo(() => {
    const seen = new Map<string, { locus: string; message: string; severity: string }>();
    for (const r of runs)
      for (const a of r.result?.advisories ?? [])
        if (!seen.has(a.message)) seen.set(a.message, a);
    return [...seen.values()];
  }, [runs]);

  const worstFieldDev = useMemo(() => {
    const v = runs.map((r) => r.diag?.fieldMaxAbsDeviation)
      .filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    return v.length > 0 ? Math.max(...v) : null;
  }, [runs]);
  const dEff = runs.map((r) => r.diag?.dEff).find((v) => typeof v === "number");

  //  The operation publishes `gates_pass`, and a failed verification exits 1;
  //  the browser worker harvests neither CSVs nor results on a non-zero exit
  //  (gui/public/workers/solverWorker.js), so a failed verification arrives as
  //  a failed RUN and is shown below with the engine's message.

  //  THE THREE RUNS FAIL THE SAME WAY when the engine rejects the operation
  //  rather than the pellet, so the failures are grouped by message: the shape
  //  names are kept and the engine is quoted once.
  const failures = useMemo(() => {
    const byMessage = new Map<string, PelletGeometry[]>();
    for (const r of runs) {
      if (!r.err) continue;
      const bucket = byMessage.get(r.err);
      if (bucket) bucket.push(r.geometry); else byMessage.set(r.err, [r.geometry]);
    }
    return [...byMessage.entries()];
  }, [runs]);

  const alerts: JSX.Element[] = [];
  for (const [message, shapes] of failures) {
    alerts.push(
      <Alert key={`e-${shapes.join("-")}`} color="red" variant="light" m={12}
        title={`The ${shapes.join(", ")} run${shapes.length > 1 ? "s" : ""} `
          + "failed: the engine's message, verbatim"}>
        {/* Bounded and scrollable: the whole message is shown. */}
        <Text size="xs" ff="monospace" component="div"
          style={{ whiteSpace: "pre-wrap", maxHeight: 96, overflow: "auto" }}>
          {message}
        </Text>
        <Text size="xs" mt={6}>
          An operation unknown to the engine indicates a build that predates it.  Otherwise the operation exits
          with failure when its numerical answer exceeds the case's declared verification tolerance (field 1e-4
          absolute, η 1e-4 relative), and a failed run returns no profile.  At a large rate constant the cause is
          the grid, since the boundary layer is of thickness 1/φ_c; the remedy is more grid points.
        </Text>
      </Alert>);
  }
  for (const r of runs) {
    if (!r.field || r.field.ok) continue;
    alerts.push(
      <Alert key={`f-${r.geometry}`} color="orange" variant="light" m={12}
        title={`The ${r.geometry} run published no readable field`}>
        <Text size="xs">{r.field.why}</Text>
      </Alert>);
  }
  for (const r of runs) {
    if (!r.field || !r.field.ok) continue;
    if (r.field.read.skippedRows > 0) alerts.push(
      <Alert key={`s-${r.geometry}`} color="yellow" variant="light" m={12}
        title={`${r.field.read.skippedRows} unreadable row(s) in the ${r.geometry} field`}>
        <Text size="xs">
          The rows are omitted from the drawing and counted here, since an omitted row is a gap in the picture.
        </Text>
      </Alert>);
    if (!r.field.read.xiMonotonic) alerts.push(
      <Alert key={`m-${r.geometry}`} color="orange" variant="light" m={12}
        title={`The ${r.geometry} field arrived out of order in ξ`}>
        <Text size="xs">
          The drawing follows the rows in file order and is therefore folded; the rows are kept in the order the
          engine wrote them so that a change in that order stays visible.
        </Text>
      </Alert>);
  }
  if (family && !family.read.ok) alerts.push(
    <Alert key="fam" color="orange" variant="light" m={12}
      title="The η(φ) family could not be read">
      <Text size="xs">{family.read.why}</Text>
    </Alert>);

  const advisoryNote = advisories.length === 0 ? null : (
    <Box component="details" data-engine-advisories={advisories.length}>
      <Box component="summary" style={{ cursor: "pointer",
        fontSize: "var(--mantine-font-size-sm)" }}>
        Engine advisories on the answer drawn: {advisories.length}
      </Box>
      {advisories.map((a) => (
        <Text key={a.message} size="xs" mt={4}
          style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>
          <Text span fw={600}>{a.locus}:</Text> {a.message}
        </Text>
      ))}
    </Box>);

  const knobRail = (
    <>
      <KnobField label="view">
        <SegmentedControl size="xs" value={view} fullWidth
          onChange={(v) => setView(v === "family" ? "family" : "field")}
          data={[
            { label: "pellet field", value: "field" },
            { label: "η(φ) family", value: "family" },
          ]} />
      </KnobField>
      {/* The colour control appears only when a run published a temperature. */}
      {hasTemperature && (
        <KnobField label="pellet coloured by">
          <SegmentedControl size="xs" value={paint} fullWidth
            onChange={(v) => setPaint(v === "temperature"
              ? "temperature" : "concentration")}
            data={[
              { label: "c / c_s", value: "concentration" },
              { label: "temperature", value: "temperature" },
            ]} />
        </KnobField>
      )}
      <RateConstantKnob value={knobs["rateConstant"] ?? RATE_KNOB.def}
        onChange={(v) => setKnobs((st) => ({ ...st, rateConstant: v }))} />
      {THIELE_KNOBS.filter((k) => k.id !== "rateConstant").map((k) => (
        <KnobSlider key={k.id} knob={k} value={knobs[k.id] ?? k.def} showWhy
          onChange={(v) => setKnobs((st) => ({ ...st, [k.id]: v }))} />
      ))}
    </>
  );

  // ---- the figure and its controls ------------------------------------------
  const figureBench = (
    <Box style={{ display: "grid", gap: 14,
      gridTemplateColumns: "minmax(210px, 250px) 1fr" }}>
      <Stack gap={6}>
        <OriginMark of="assumption" note="pellet values set in the controls" />
        {knobRail}
        {busy && (
          <Group gap={6} wrap="nowrap" align="center">
            <Loader size="xs" />
            <Text size="xs" c={INK}>solving the three shapes…</Text>
          </Group>
        )}
      </Stack>

      <Box style={{ minWidth: 0, position: "relative" }}>
        <OriginMark of="engine" run={live}
          note="three shapes solved by choupoProps; the dashed closed forms are the operation's own columns" />
        <Group gap="xs" wrap="wrap" align="center" mb={4}>
          <Tooltip withArrow multiline w={430}
            label={"D_eff is derived by the engine as (epsilon_p / tau) * D_molecular "
              + "from the catalyst record and Fuller's correlation for the CO/N2 "
              + "pair, and the rule that produced it is announced.  Knudsen "
              + "diffusion is outside the derived route."}>
            <Badge variant="light" color="teal" tt="none"
              styles={{ root: { cursor: "help" } }}>
              D_eff = {sci(dEff)} m²/s
            </Badge>
          </Tooltip>
          <Tooltip withArrow multiline w={430}
            label={"The largest |numerical - closed form| over every node of the "
              + "three fields, as each run published it in its own diagnostics."}>
            <Badge variant="light" color="cyan" tt="none"
              styles={{ root: { cursor: "help" } }}>
              worst field deviation = {sci(worstFieldDev)}
            </Badge>
          </Tooltip>
          <Badge variant="light" color="grape" tt="none">
            grid: {Number.isFinite(runs[0]?.diag?.nodes)
              ? runs[0]!.diag!.nodes : "—"} points
          </Badge>
          <Tooltip withArrow multiline w={430}
            label={"The generalised Weisz modulus (eta times phi squared) with phi "
              + "built on Lambda = V/S, as the engine publishes it.  For a "
              + "sphere Lambda = R/3, so the conventional Weisz-Prater number "
              + "on the radius is nine times this value."}>
            <Badge variant="light" color="orange" tt="none"
              styles={{ root: { cursor: "help" } }}>
              M_W = η·φ² (sphere) ={" "}
              {fmt(bySphere?.diag?.weiszPrater, 4)}
            </Badge>
          </Tooltip>
        </Group>
        {busy && (
          <Box style={{ position: "absolute", inset: 0, display: "flex",
            alignItems: "center", justifyContent: "center", zIndex: 1,
            background: "light-dark(rgba(255,255,255,0.5), "
              + "rgba(0,0,0,0.35))" }}>
            <Loader size="sm" />
          </Box>
        )}
        {/*  The height comes from the aspect ratio, never from an attribute:
             `height="auto"` is not a valid SVG length.  */}
        <svg viewBox={`0 0 ${FW} ${FH}`}
          style={{ width: "100%", height: "auto", display: "block" }}
          preserveAspectRatio="xMidYMid meet" role="img"
          aria-label={"Intraparticle field in a catalyst pellet: a slab, "
            + "a cylinder and a sphere painted from the engine's own "
            + (paint === "temperature"
              ? "temperature field in kelvin, "
              : "c/c_s concentration field, ")
            + "each with its Thiele modulus and effectiveness factor, "
            + "over a chart of the concentration field against the "
            + "normalised coordinate with the closed form drawn on top "
            + "of it"}>
          {runs.map((r, i) => (
            <CrossSection key={r.geometry} run={r} x={CELL_X[i]!}
              paint={paint} tRange={tRange} />
          ))}
          <RampLegend y={STRIP_Y + STRIP_H + 6} paint={paint}
            tRange={tRange} />
          <TraceLegend y={STRIP_Y + STRIP_H + 6} />
          {view === "field"
            ? <ProfileChart runs={runs} />
            : family && family.read.ok
              ? <FamilyChart sweep={family.read.read} runs={runs} />
              : (
                <text x={FW / 2} y={(PLOT_T + PLOT_B) / 2}
                  textAnchor="middle" fontSize={12} fill={INK}>
                  η(φ) family: awaiting the engine
                </text>
              )}
        </svg>
        <Text size="xs" c={INK} mt={4}>
          Engine output: every band and every solid curve is the <code>c_over_cs</code> column of{" "}
          <code>{FIELD_CSV}</code> against its own <code>xi</code>; every dashed curve is{" "}
          <code>c_over_cs_closedForm</code> from the same row; η, φ, φ_c, c(centre) and the deviations are the
          operation's published diagnostics.
          {view === "family" && family && family.read.ok && (
            <> The η(φ) family is <code>{SWEEP_CSV}</code> as the {family.geometry} run wrote it; the three runs
            publish it identically, because it is parametric in φ and holds no pellet fixed.</>)}
          {" "}Drawn by the view: the shapes, the stride that reduces the field to about {MAX_BANDS}{" "}
          piecewise-constant bands (published rows are dropped and never averaged), the colour ramp and, on the
          family chart, a log10 abscissa.  Case: {THIELE_WITNESS}, run once per shape with the control values
          written into its dictionaries; the species is {WITNESS_SPECIES} counter-diffusing against{" "}
          {WITNESS_CARRIER} in the {WITNESS_CATALYST} record.
        </Text>
      </Box>
    </Box>
  );

  // ---- the examples -----------------------------------------------------------
  const diagOf = (g: PelletGeometry): PelletDiagnostics | null =>
    runs.find((r) => r.geometry === g)?.diag ?? null;
  const ready = runs.every((r) => r.diag !== null && r.field !== null && r.field.ok);
  const kRate = knobs["rateConstant"] ?? RATE_KNOB.def;

  const engineMark = <OriginMark of="engine" run={live} />;
  const pageMark = (arithmetic: string) => <OriginMark of="page" arithmetic={arithmetic} />;

  const example1 = (
    <Example n={1} title="Moduli of the three shapes">
      {engineMark}
      {pageMark("L_c √(k/D_eff) from the published dimension and D_eff and the rate constant of the controls; φ_c Λ/L_c from the published φ_c, Λ and L_c")}
      {ready ? (
        <Grid tag="moduli"
          head={["shape", "L_c, m (engine)", "Λ, m (engine)", "φ_c (engine)",
            "L_c√(k/D_eff) (chapter)", "φ (engine)", "φ_c Λ/L_c (chapter)"]}
          rows={GEOMETRIES.map((g) => {
            const d = diagOf(g)!;
            const root = Math.sqrt(kRate / (d.dEff ?? NaN));
            return [g, sci(d.dimension), sci(d.lambda), fmt(d.phiChar, 5),
              fmt((d.dimension ?? NaN) * root, 5), fmt(d.phi, 5),
              fmt((d.phiChar ?? NaN) * (d.lambda ?? NaN) / (d.dimension ?? NaN), 5)];
          })} />
      ) : WAIT}
      <Text size="sm">
        The two columns computed from the published numbers reproduce φ_c and φ.  At one L_c the three shapes
        have different Λ, so their φ differ, and the three runs are compared at one φ_c.
      </Text>
    </Example>
  );

  const sphereDiag = diagOf("sphere");
  const dEffRoute = sphereDiag && sphereDiag.epsilonP !== undefined && sphereDiag.tau !== undefined
    && sphereDiag.dMolecular !== undefined && sphereDiag.dEff !== undefined
    ? {
      eps: sphereDiag.epsilonP, tau: sphereDiag.tau, dMol: sphereDiag.dMolecular,
      dEff: sphereDiag.dEff,
      derived: sphereDiag.epsilonP * sphereDiag.dMolecular / sphereDiag.tau,
    } : null;
  const example2 = (
    <Example n={2} title="Effective diffusivity of the pellet">
      {engineMark}
      {pageMark("ε_p D_mol/τ from the published porosity, molecular diffusivity and tortuosity; relative difference from the published D_eff")}
      {dEffRoute ? (
        <Grid tag="deff"
          head={["quantity", "value", "source"]}
          rows={[
            ["porosity ε_p", fmt(dEffRoute.eps, 4), "engine"],
            ["tortuosity τ", fmt(dEffRoute.tau, 4), "engine"],
            ["D_mol (Fuller, CO in N2), m²/s", sci(dEffRoute.dMol), "engine"],
            ["ε_p D_mol / τ, m²/s", sci(dEffRoute.derived), "chapter"],
            ["D_eff, m²/s", sci(dEffRoute.dEff), "engine"],
            ["relative difference", sci(Math.abs(dEffRoute.derived - dEffRoute.dEff) / dEffRoute.dEff), "chapter"],
            ["φ_c at this τ (sphere run)", fmt(sphereDiag?.phiChar, 5), "engine"],
          ]} />
      ) : WAIT}
      <Text size="sm">
        The derived value reproduces the engine's D_eff, which confirms that this run used the derived route.  A
        change of τ in the controls changes D_eff as 1/τ and φ_c as √τ.
      </Text>
    </Example>
  );

  const midRow = (g: PelletGeometry) => {
    const r = runs.find((x) => x.geometry === g);
    if (!r || !r.field || !r.field.ok) return null;
    let best = r.field.read.rows[0]!;
    for (const row of r.field.read.rows)
      if (Math.abs(row.xi - 0.5) < Math.abs(best.xi - 0.5)) best = row;
    return best;
  };
  const example3 = (
    <Example n={3} title="Profile at the centre and at ξ = 1/2">
      {engineMark}
      {ready ? (
        <Grid tag="profile"
          head={["shape", "φ_c", "u(0) numerical", "u(0) closed form", "ξ node", "u numerical", "u closed form",
            "max |Δu|"]}
          rows={GEOMETRIES.map((g) => {
            const r = runs.find((x) => x.geometry === g)!;
            const rows = r.field && r.field.ok ? r.field.read.rows : [];
            const c = rows[0];
            const m = midRow(g);
            return [g, fmt(r.diag?.phiChar, 5), fmt(c?.u, 5), fmt(c?.uClosed, 5), fmt(m?.xi, 4),
              fmt(m?.u, 5), fmt(m?.uClosed, 5), sci(r.diag?.fieldMaxAbsDeviation)];
          })} />
      ) : WAIT}
      <Text size="sm">
        The numerical and the closed-form profile agree to the deviation of the last column, which is the
        discretisation error of the grid shown in the figure.  At one φ_c the sphere has the highest centre
        value of the three, and the slab the lowest.
      </Text>
    </Example>
  );

  const example4 = (
    <Example n={4} title="Effectiveness factor by three routes">
      {engineMark}
      {pageMark("relative differences of the published η values; the sphere's closed form on the generalised modulus, (1/φ)[1/tanh(3φ) − 1/(3φ)], from the published φ")}
      {ready ? (
        <>
          <Grid tag="eta"
            head={["shape", "η volume integral", "η surface flux", "η closed form",
              "|η − η_cf|/η_cf (engine)", "|η − η_flux|/η (chapter)"]}
            rows={GEOMETRIES.map((g) => {
              const d = diagOf(g)!;
              const dv = d.eta !== undefined && d.etaFlux !== undefined
                ? Math.abs(d.eta - d.etaFlux) / d.eta : NaN;
              return [g, fmt(d.eta, 6), fmt(d.etaFlux, 6), fmt(d.etaClosed, 6),
                sci(d.etaRelDeviation), sci(dv)];
            })} />
          <Text size="sm">
            For the sphere the closed form on the generalised modulus, (1/φ)[1/tanh(3φ) − 1/(3φ)] with φ ={" "}
            {fmt(sphereDiag?.phi, 5)}, is{" "}
            {sphereDiag?.phi !== undefined
              ? fmt((1 / sphereDiag.phi) * (1 / Math.tanh(3 * sphereDiag.phi) - 1 / (3 * sphereDiag.phi)), 6)
              : "…"}
            , the value of the closed-form column.
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const sweepSeries = family && family.read.ok ? family.read.read.series : null;
  const regimeRow = (g: PelletGeometry): string[] | null => {
    const s = sweepSeries?.find((x) => x.geometry === g);
    if (!s || s.points.length < 3) return null;
    const lo = s.points[0]!;
    const hi = s.points[s.points.length - 1]!;
    let a = s.points[0]!;
    for (const p of s.points)
      if (Math.abs(Math.log(p.phi * 10 / hi.phi)) < Math.abs(Math.log(a.phi * 10 / hi.phi))) a = p;
    const sf = shapeFactor(g);
    const rateRatio = (hi.eta * hi.phi * hi.phi) / (a.eta * a.phi * a.phi);
    const kRatio = (hi.phi / a.phi) ** 2;
    return [g, fmt(lo.phiChar, 4), sci(1 - lo.eta), sci(lo.phiChar * lo.phiChar / ((sf + 1) * (sf + 3))),
      fmt(hi.phi, 4), fmt(hi.eta * hi.phi, 5), fmt(kRatio, 4), fmt(rateRatio, 4),
      fmt(Math.log(rateRatio) / Math.log(kRatio), 3)];
  };
  const regimeRows = GEOMETRIES.map(regimeRow);
  const example5 = (
    <Example n={5} title="Limiting regimes from the η(φ) family">
      {engineMark}
      {pageMark("1 − η and φ_c²/[(s+1)(s+3)] at the smallest published φ; η φ at the largest; the observed-rate ratio η φ² (largest)/(η φ² at a φ ten times smaller) for the k ratio (φ ratio)², and the exponent ln(rate ratio)/ln(k ratio)")}
      {regimeRows.every((r) => r !== null) ? (
        <Grid tag="regimes"
          head={["shape", "φ_c (smallest)", "1 − η", "φ_c²/[(s+1)(s+3)]", "φ (largest)", "η φ", "k ratio",
            "observed-rate ratio", "exponent"]}
          rows={regimeRows as string[][]} />
      ) : WAIT}
      <Text size="sm">
        The family is parametric in φ and holds no pellet fixed, so these rows describe the shapes and not the
        pellet of the controls.  At the smallest φ the deficit 1 − η equals the series term; at the largest, η φ
        approaches 1 for all three shapes; and across a hundredfold range of k the observed rate rises by a
        factor smaller than 100, with an exponent between 0.5 and 1 that tends to 1/2 as φ grows.
      </Text>
    </Example>
  );

  const example6 = (
    <Example n={6} title="Weisz modulus in two conventions">
      {engineMark}
      {pageMark("η φ² from the published η and φ; the conventional number on the characteristic dimension, M_W (L_c/Λ)², from the published M_W, L_c and Λ")}
      {ready ? (
        <Grid tag="weisz"
          head={["shape", "η (engine)", "φ (engine)", "η φ² (chapter)", "M_W (engine)",
            "conventional on L_c (chapter)", "ratio to M_W"]}
          rows={GEOMETRIES.map((g) => {
            const d = diagOf(g)!;
            const f = ((d.dimension ?? NaN) / (d.lambda ?? NaN)) ** 2;
            return [g, fmt(d.eta, 5), fmt(d.phi, 5),
              fmt((d.eta ?? NaN) * (d.phi ?? NaN) ** 2, 5), fmt(d.weiszPrater, 5),
              fmt((d.weiszPrater ?? NaN) * f, 5), fmt(f, 3)];
          })} />
      ) : WAIT}
      <Text size="sm">
        The generalised value M_W is η φ² on Λ.  The number built on the characteristic dimension is larger by
        the factor (L_c/Λ)², which is 1, 4 and 9 for the slab, the cylinder and the sphere.  A threshold
        belongs to one of the two conventions.
      </Text>
    </Example>
  );

  const tempRow = (g: PelletGeometry): string[] | null => {
    const r = runs.find((x) => x.geometry === g);
    if (!r || !r.field || !r.field.ok) return null;
    const rows = r.field.read.rows;
    const c = rows[0], w = rows[rows.length - 1];
    if (!c || !w || c.tK === undefined || w.tK === undefined) return null;
    const dT = c.tK - w.tK;
    const beta = Math.abs(1 - c.u) > 1e-12 ? dT / (w.tK * (1 - c.u)) : NaN;
    return [g, fmt(w.tK, 6), fmt(c.tK, 6), fmt(dT, 4), fmt(c.u, 5), sci(beta)];
  };
  const tempRows = GEOMETRIES.map(tempRow);
  const example7 = (
    <Example n={7} title="Temperature excursion in the pellet">
      {engineMark}
      {pageMark("T_centre − T_s from the published temperatures; β = (T_centre − T_s)/[T_s (1 − u_centre)] from the published temperature and concentration at the centre")}
      {tempRows.every((r) => r !== null) ? (
        <Grid tag="prater"
          head={["shape", "T_s, K (engine)", "T_centre, K (engine)", "T_centre − T_s, K (chapter)",
            "u(0) (engine)", "β (chapter)"]}
          rows={tempRows as string[][]} />
      ) : (
        <Text size="sm" c="dimmed">
          The temperature columns are published when the case declares a thermal block, and the runs of the
          three shapes are needed.
        </Text>
      )}
      <Text size="sm">
        β is the same for the three shapes, since it is formed from D_eff, c_s, k_eff and T_s alone, and the
        centre is hotter by the excursion β T_s (1 − u(0)); the shapes differ through u(0).
      </Text>
    </Example>
  );

  // ---- The chapter: one section per quantity, titled by it ---------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: THIELE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "thiele-modulus", title: THIELE_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    section("effective-diffusivity", 2, bench(example2)),
    section("concentration-profile", 3, bench(example3)),
    section("effectiveness-factor", 4, bench(example4)),
    section("limiting-regimes", 5, bench(example5)),
    section("weisz-modulus", 6, bench(example6)),
    section("temperature-in-the-pellet", 7, bench(example7), bench(advisoryNote)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Catalyst pellet: diffusion and reaction",
    question: THIELE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Effectiveness factor at the controls set: slab η = {fmt(diagOf("slab")?.eta, 4)}, cylinder η ={" "}
          {fmt(diagOf("cylinder")?.eta, 4)}, sphere η = {fmt(diagOf("sphere")?.eta, 4)}.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: THIELE_STEPS, quiz: THIELE_QUIZ, limits: THIELE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="thiele" doc={doc} alerts={alerts} />;
}

export default ThielePelletTool;
