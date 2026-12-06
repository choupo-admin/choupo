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
  TieTriangleTool — the ternary tie-triangle with the Hunter-Nash stagewise
  construction.  Treybal's diagram: a composition triangle carrying the
  two-liquid region and its tie-lines, the four terminal streams of a
  counter-current extractor, the MIXING point M where the two overall-balance
  lines cross, the DIFFERENCE point Δ through which every operating line
  passes, and the staircase that alternates between the two.

  SELF-FEEDING, two witnesses, one run each (the Methods-workspace contract):
      tutorials/props/scan/ternary03_lle_water_ethanol_benzene   (choupoProps)
      tutorials/steady/absorption/extract01_ethanol_water_benzene (choupoSolve)
  They are the SAME SYSTEM — their thermoPhysPropDicts differ only in the two
  liquid-phase names and a vapour block the LL scan never reaches, and their
  sealed component records and UNIFAC pair tables are byte-identical (both
  pinned by tests/hunterNash.test.ts).  Without that, the tie-lines and the
  stage points would be two different chemistries on one sheet of paper.

  ZERO PHYSICS IN TYPESCRIPT.  Every composition drawn is engine output:
    * the two-liquid region and its tie-lines           — the scan's own rows;
    * every stage's tie-line R_j — E_j                  — the cascade's own
      profile columns xR_<comp> / xE_<comp>, which ARE the two phases the
      per-stage LL flash produced;
    * F and S                                           — the run's own inlet
      streams, bound to the cascade by the terminal FLOWS it published.
  The construction over them — the projection, two line intersections, and the
  perpendicular distances that MEASURE the method's colinearity claim — lives
  in case/hunterNash.ts, which imports nothing but types.  Its header
  enumerates each operation and what it is not.

  A HANDBOOK CHAPTER (C535, docs/design/c535-handbook-chapter.md): the diagram
  and its controls first, drawn at once; one section per quantity or method
  (hunterNashLesson.ts), each with a worked example read from the runs; the
  problems last.  A third run, the cascade case with `stages 1`, gives the
  single equilibrium stage of Example 4.

  WHAT IS PAGE GEOMETRY ON ENGINE OUTPUT, each marked as such where drawn:
    * the binodal curve appears as the published tie-line ENDS; no curve is
      joined through them, and no tie line is interpolated;
    * the plait point is bounded by the shortest published tie line;
    * the minimum solvent-to-feed ratio is the lever-rule construction on the
      two published tie lines nearest the feed point, given as an interval;
    * the staircase walks the cascade's OWN stages; the stage count for a
      required raffinate is read by setting N.

  Inline SVG (the Merkel / Levenspiel precedent): the plotting bundle cannot
  load outside a browser, and keeping the reading + geometry in a plain module
  lets the node test runner pin them with no mock at all.

  Chrome: the family skeleton (lessonDocument.tsx, handbook form) with the
  shared `KnobSlider`.  The
  knob descriptors carry the structural `PanelKnob` fields, so they are handed
  to the slider whole rather than re-shaped for it.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text,
  Title, Tooltip,
} from "@mantine/core";

import {
  COLUMN_WITNESS, MAP_CSV, MAP_WITNESS, TIE_TRIANGLE_KNOBS,
  WITNESS_CARRIER, WITNESS_COMPONENTS, WITNESS_SOLUTE, WITNESS_SOLVENT,
  bindInlets, buildConstruction, cornerOrder, defaultKnobValues,
  findExtractorFeeds, knobOverridesFor, leverArms, minimumSolvent,
  mixComposition, orientTies, project, readTernaryScan, shortestTie,
  unproject, worstResidual,
  type Construction, type OrientedTie, type PinchEstimate, type Pt,
  type ScanRead, type StageTie, type Tri, type TieTriangleKnobValues,
} from "../../case/hunterNash.js";
import { useMethodRun } from "../../case/methodRun.js";
import {
  HUNTER_NASH_LIMITS, HUNTER_NASH_OPENING, HUNTER_NASH_QUIZ, HUNTER_NASH_STEPS,
} from "./hunterNashLesson.js";
import {
  KnobField, KnobSlider, PanelNote,
} from "./knobPanel.js";
import { OriginMark, type EngineRun } from "./origin.js";

/** The engine's own stability advisory, raised by the LL flash on its OWN
 *  converged phases.  It is written to stderr, so the worker delivers it with
 *  a `[stderr] ` prefix; it qualifies every tie-line on the diagram and is
 *  therefore lifted onto the surface rather than left in a log the tool does
 *  not show. */
const TPD_RE = /TPD-unstable/;

function countMatching(log: string | undefined, re: RegExp): {
  count: number; first: string | null;
} {
  if (!log) return { count: 0, first: null };
  let count = 0; let first: string | null = null;
  for (const raw of log.split("\n")) {
    if (!re.test(raw)) continue;
    ++count;
    if (first === null) first = raw.replace(/^\s*\[stderr\]\s*/, "").trim();
  }
  return { count, first };
}

// ---- The drawn frame --------------------------------------------------------

const FW = 780, FH = 560;
const PAD = 54;

interface Transform { toX: (x: number) => number; toY: (y: number) => number }

/** Fit a world box into the frame, aspect preserved and centred.  Pure view
 *  arithmetic — it moves no composition, it chooses where the paper is. */
function fit(
  minX: number, maxX: number, minY: number, maxY: number,
): Transform {
  const w = Math.max(maxX - minX, 1e-9), h = Math.max(maxY - minY, 1e-9);
  const s = Math.min((FW - 2 * PAD) / w, (FH - 2 * PAD) / h);
  const ox = (FW - s * w) / 2 - s * minX;
  const oy = (FH - s * h) / 2 + s * maxY;
  return { toX: (x) => ox + s * x, toY: (y) => oy - s * y };
}

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const C_ONE = "#6b7a7d";          // one-phase nodes (the engine's word)
const C_LL = "#8d6e63";           // two-liquid nodes
const C_TIE = "#a1887f";          // published tie-lines
const C_STAGE = "#26c6da";        // the cascade's own stage tie-lines
const C_OPER = "#ffb74d";         // operating lines through Δ
const C_TERM = "#ce93d8";         // F, S, E1, RN
const C_DELTA = "#ff8a65";        // Δ and M

const fmt = (v: number | null | undefined, d = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toPrecision(d) : "—";

/** The full straight LINE through two published points, as a pair of far
 *  endpoints the frame will cut off.  Drawn rather than the bare segment
 *  because the operating line's whole content is that it goes on to Δ — and Δ
 *  can be on either side (it is a DIFFERENCE, so its flow may be negative and
 *  its position then lies beyond the extract rather than beyond the
 *  raffinate).  Extending both ways states that without deciding it. */
function throughLine(a: Pt, b: Pt, reach: number): [Pt, Pt] {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) return [a, b];
  const ux = (dx / len) * reach, uy = (dy / len) * reach;
  return [{ x: a.x - ux, y: a.y - uy }, { x: b.x + ux, y: b.y + uy }];
}

function TriangleSvg({ scan, stages, cons, corners, zoom, busy }: {
  scan: ScanRead | null;
  stages: readonly StageTie[];
  cons: Construction;
  corners: readonly [string, string, string];
  zoom: "triangle" | "delta";
  busy: boolean;
}): JSX.Element {
  const order = cons.order;
  const A = project([1, 0, 0] as Tri, [0, 1, 2]);   // frame corners are fixed
  const B = project([0, 1, 0] as Tri, [0, 1, 2]);
  const C = project([0, 0, 1] as Tri, [0, 1, 2]);

  // World box: the triangle always; Δ too when the reader asks for it.
  let minX = -0.04, maxX = 1.04, minY = -0.04, maxY = C.y + 0.06;
  if (zoom === "delta" && cons.delta) {
    minX = Math.min(minX, cons.delta.x - 0.08);
    maxX = Math.max(maxX, cons.delta.x + 0.08);
    minY = Math.min(minY, cons.delta.y - 0.08);
    maxY = Math.max(maxY, cons.delta.y + 0.08);
  }
  const deltaInFrame = !!cons.delta
    && cons.delta.x >= minX && cons.delta.x <= maxX
    && cons.delta.y >= minY && cons.delta.y <= maxY;
  const t = fit(minX, maxX, minY, maxY);
  const P = (p: Pt) => `${t.toX(p.x).toFixed(2)},${t.toY(p.y).toFixed(2)}`;
  const reach = Math.hypot(maxX - minX, maxY - minY);

  const tri = (x: Tri) => project(x, order);

  return (
    <Box style={{ flex: 1, minHeight: 0, position: "relative" }}>
      {busy && (
        <Box style={{ position: "absolute", inset: 0, display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 1,
          background: "light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.35))" }}>
          <Loader size="sm" />
        </Box>
      )}
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label={"Ternary tie-triangle with the Hunter-Nash construction: "
          + "the engine's two-liquid region and tie-lines, the extractor's "
          + "terminal streams, the mixing point, the difference point, and "
          + "the stagewise staircase between tie-lines and operating lines"}>

        {/* the composition triangle */}
        <polygon points={`${P(A)} ${P(B)} ${P(C)}`} fill="none"
          stroke={GRID} strokeWidth={1.4} />
        <text x={t.toX(A.x) - 6} y={t.toY(A.y) + 16} textAnchor="middle"
          fontSize={12} fill={INK}>{corners[0]}</text>
        <text x={t.toX(B.x) + 6} y={t.toY(B.y) + 16} textAnchor="middle"
          fontSize={12} fill={INK}>{corners[1]}</text>
        <text x={t.toX(C.x)} y={t.toY(C.y) - 8} textAnchor="middle"
          fontSize={12} fill={INK}>{corners[2]}</text>

        {/* the scan's node classification — the engine's own word per node */}
        {scan?.nodes.map((n, i) => {
          const p = tri(n.x);
          return (
            <circle key={`n${i}`} cx={t.toX(p.x)} cy={t.toY(p.y)} r={2}
              fill={n.region === "ONE_PHASE" ? C_ONE : C_LL} opacity={0.55} />
          );
        })}

        {/* the published tie-lines, exactly as published */}
        {scan?.ties.map((tie) => {
          const a = tri(tie.ends[0]), b = tri(tie.ends[1]);
          return (
            <g key={`t${tie.id}`}>
              <line x1={t.toX(a.x)} y1={t.toY(a.y)} x2={t.toX(b.x)} y2={t.toY(b.y)}
                stroke={C_TIE} strokeWidth={0.9} opacity={0.75} />
              <circle cx={t.toX(a.x)} cy={t.toY(a.y)} r={1.8} fill={C_TIE} />
              <circle cx={t.toX(b.x)} cy={t.toY(b.y)} r={1.8} fill={C_TIE} />
            </g>
          );
        })}

        {/* the two overall-balance lines and their crossing, M */}
        <line x1={t.toX(cons.F.x)} y1={t.toY(cons.F.y)}
          x2={t.toX(cons.S.x)} y2={t.toY(cons.S.y)}
          stroke={C_DELTA} strokeWidth={1.1} strokeDasharray="5 4" opacity={0.8} />
        <line x1={t.toX(cons.E1.x)} y1={t.toY(cons.E1.y)}
          x2={t.toX(cons.RN.x)} y2={t.toY(cons.RN.y)}
          stroke={C_DELTA} strokeWidth={1.1} strokeDasharray="5 4" opacity={0.8} />
        {cons.mixingGeometric && (
          <g>
            <circle cx={t.toX(cons.mixingGeometric.x)} cy={t.toY(cons.mixingGeometric.y)}
              r={4} fill="none" stroke={C_DELTA} strokeWidth={1.8} />
            <text x={t.toX(cons.mixingGeometric.x) + 7}
              y={t.toY(cons.mixingGeometric.y) - 6} fontSize={11} fill={C_DELTA}>M</text>
          </g>
        )}

        {/* the operating lines: every one of them passes through Δ */}
        {cons.delta && cons.legs.map((leg) => {
          const [p, q] = throughLine(leg.partner, leg.raffinate, reach);
          return (
            <line key={`o${leg.stage}`}
              x1={t.toX(p.x)} y1={t.toY(p.y)} x2={t.toX(q.x)} y2={t.toY(q.y)}
              stroke={C_OPER} strokeWidth={1.2}
              strokeDasharray={leg.byConstruction ? "2 3" : undefined}
              opacity={0.85} />
          );
        })}

        {/* the cascade's own stage tie-lines — the staircase's equilibrium legs */}
        {stages.map((s) => {
          const r = tri(s.raffinate), e = tri(s.extract);
          return (
            <g key={`s${s.stage}`}>
              <line x1={t.toX(r.x)} y1={t.toY(r.y)} x2={t.toX(e.x)} y2={t.toY(e.y)}
                stroke={C_STAGE} strokeWidth={2.2} />
              <circle cx={t.toX(r.x)} cy={t.toY(r.y)} r={3.2} fill={C_STAGE} />
              <circle cx={t.toX(e.x)} cy={t.toY(e.y)} r={3.2} fill={C_STAGE} />
              <text x={t.toX(r.x) + 6} y={t.toY(r.y) - 5} fontSize={10}
                fill={C_STAGE}>R{s.stage}</text>
              <text x={t.toX(e.x) - 6} y={t.toY(e.y) - 5} fontSize={10}
                textAnchor="end" fill={C_STAGE}>E{s.stage}</text>
            </g>
          );
        })}

        {/* the four terminal points */}
        {([[cons.F, "F"], [cons.S, "S"], [cons.E1, "E₁"],
          [cons.RN, "R_N"]] as [Pt, string][]).map(([p, lab]) => (
          <g key={lab}>
            <rect x={t.toX(p.x) - 3.6} y={t.toY(p.y) - 3.6} width={7.2} height={7.2}
              fill={C_TERM} />
            <text x={t.toX(p.x) + 8} y={t.toY(p.y) + 4} fontSize={11}
              fill={C_TERM}>{lab}</text>
          </g>
        ))}

        {/* Δ, whenever the frame actually contains it */}
        {cons.delta && deltaInFrame && (
          <g>
            <circle cx={t.toX(cons.delta.x)} cy={t.toY(cons.delta.y)} r={5}
              fill="none" stroke={C_DELTA} strokeWidth={2} />
            <line x1={t.toX(cons.delta.x) - 8} y1={t.toY(cons.delta.y)}
              x2={t.toX(cons.delta.x) + 8} y2={t.toY(cons.delta.y)}
              stroke={C_DELTA} strokeWidth={1} />
            <line x1={t.toX(cons.delta.x)} y1={t.toY(cons.delta.y) - 8}
              x2={t.toX(cons.delta.x)} y2={t.toY(cons.delta.y) + 8}
              stroke={C_DELTA} strokeWidth={1} />
            <text x={t.toX(cons.delta.x) + 10} y={t.toY(cons.delta.y) - 8}
              fontSize={11} fill={C_DELTA}>Δ</text>
          </g>
        )}
        {cons.delta && !deltaInFrame && (
          <text x={FW - 10} y={FH - 10} textAnchor="end" fontSize={10} fill={C_DELTA}>
            Δ lies outside this frame; the operating lines pass through it
            (frame &quot;include Δ&quot; shows it)
          </text>
        )}
        {!cons.delta && (
          <text x={FW - 10} y={FH - 10} textAnchor="end" fontSize={10} fill={C_DELTA}>
            the lines F–E₁ and R_N–S are parallel: Δ is at infinity and no
            operating line is drawn
          </text>
        )}
      </svg>
    </Box>
  );
}

// ---- The tool ---------------------------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const fx = (v: number | null | undefined, d = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

/** kmol/s as published to kmol/h: a change of unit. */
const perHour = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) ? 3600 * v : null;

/** A composition written out by component name, in the witnesses' own order. */
const written = (x: Tri | null | undefined, d = 3): string =>
  x ? WITNESS_COMPONENTS.map((c, i) => `${c} ${fx(x[i], d)}`).join(", ") : "—";

const I_CARRIER = WITNESS_COMPONENTS.indexOf(WITNESS_CARRIER);
const I_SOLUTE = WITNESS_COMPONENTS.indexOf(WITNESS_SOLUTE);

const ratioOf = (a: number | undefined, b: number | undefined): number | null =>
  typeof a === "number" && typeof b === "number" && Number.isFinite(a) && b > 0 ? a / b : null;

export function TieTriangleTool(): JSX.Element {
  const [knobs, setKnobs] = useState<TieTriangleKnobValues>(defaultKnobValues);
  const [zoom, setZoom] = useState<"triangle" | "delta">("triangle");
  const knobsKey = JSON.stringify(knobs);

  const mapRun = useMethodRun(
    MAP_WITNESS, knobOverridesFor(knobs, MAP_WITNESS), knobsKey, "choupoProps");
  const colRun = useMethodRun(
    COLUMN_WITNESS, knobOverridesFor(knobs, COLUMN_WITNESS), knobsKey,
    "choupoSolve");
  //  The same feed and solvent in ONE equilibrium stage (Example 4): the
  //  cascade witness with `stages 1`, every other value as set in the controls.
  const oneRun = useMethodRun(
    COLUMN_WITNESS, knobOverridesFor({ ...knobs, stages: 1 }, COLUMN_WITNESS),
    `${knobsKey}|one-stage`, "choupoSolve");
  const busy = mapRun.busy || colRun.busy;

  // ---- The map -------------------------------------------------------------
  const scanRead = useMemo(() => {
    const csv = mapRun.result?.csvFiles?.[MAP_CSV];
    return csv ? readTernaryScan(csv) : null;
  }, [mapRun.result]);
  const scan = scanRead?.ok ? scanRead.read : null;
  const order = useMemo(() => cornerOrder(WITNESS_COMPONENTS,
    [WITNESS_CARRIER, WITNESS_SOLVENT, WITNESS_SOLUTE]), []);
  const ties = useMemo(() => (scan ? orientTies(scan.ties, I_CARRIER) : []), [scan]);

  // ---- The cascade ---------------------------------------------------------
  const feed = useMemo(
    () => findExtractorFeeds(
      colRun.result?.profiles, colRun.result?.kpis, WITNESS_COMPONENTS)[0] ?? null,
    [colRun.result]);
  const inlets = useMemo(() => (feed
    ? bindInlets(colRun.result?.streams, feed.kpis, WITNESS_COMPONENTS) : null),
  [feed, colRun.result]);

  const built = useMemo(() => {
    if (!feed || !inlets) return null;
    if (!inlets.ok) return { ok: false as const, why: inlets.why };
    return buildConstruction(inlets.feed, inlets.solvent, feed.stages, order);
  }, [feed, inlets, order]);

  const cons = built?.ok ? built.construction : null;
  const worst = cons ? worstResidual(cons) : null;

  // ---- The single stage ----------------------------------------------------
  const one = useMemo(
    () => findExtractorFeeds(
      oneRun.result?.profiles, oneRun.result?.kpis, WITNESS_COMPONENTS)[0] ?? null,
    [oneRun.result]);

  // ---- The engine's own caveats, lifted onto the surface --------------------
  const tpdMap = countMatching(mapRun.result?.log, TPD_RE);
  const tpdCol = countMatching(colRun.result?.log, TPD_RE);
  const tpdTotal = tpdMap.count + tpdCol.count;
  const tpdFirst = tpdMap.first ?? tpdCol.first;

  const alerts: JSX.Element[] = [];
  if (mapRun.err) alerts.push(
    <Alert key="e1" color="red" variant="light" m={12}
      title="The scan of the two-liquid region failed. The engine's message:">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{mapRun.err}</Text>
    </Alert>);
  if (colRun.err) alerts.push(
    <Alert key="e2" color="red" variant="light" m={12}
      title="The cascade run failed. The engine's message:">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{colRun.err}</Text>
    </Alert>);
  if (scanRead && !scanRead.ok) alerts.push(
    <Alert key="e3" color="orange" variant="light" m={12}
      title="The scan produced no phase map">
      <Text size="xs">{scanRead.why}</Text>
    </Alert>);
  if (built && !built.ok) alerts.push(
    <Alert key="e4" color="orange" variant="light" m={12}
      title="The construction cannot be placed on the diagram">
      <Text size="xs">{built.why}</Text>
    </Alert>);
  if (tpdTotal > 0) alerts.push(
    <Alert key="tpd" color="yellow" variant="light" m={12}
      title={`Stability warnings of the two-liquid flash: ${tpdTotal}`}>
      <Text size="xs">
        The tangent-plane test of the flash finds that a converged liquid of the scan or of the
        cascade would itself separate further. The engine prints the warning and keeps the
        result, so the tie lines are drawn and qualified by it. The first warning:
      </Text>
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{tpdFirst}</Text>
    </Alert>);
  if (cons && cons.openCompositions.length > 0) alerts.push(
    <Alert key="open" color="yellow" variant="light" m={12}
      title="A published composition does not sum to one">
      <Text size="xs">
        {cons.openCompositions.join("; ")}. The compositions are drawn as published, without
        renormalisation.
      </Text>
    </Alert>);

  // ---- Origins ---------------------------------------------------------------
  const cascadeRun: EngineRun = { mode: "live", case: COLUMN_WITNESS, busy: colRun.busy, runKey: knobsKey };
  const scanRun: EngineRun = { mode: "live", case: MAP_WITNESS, busy: mapRun.busy, runKey: knobsKey };
  const stageRun: EngineRun = { mode: "live", case: COLUMN_WITNESS, busy: oneRun.busy, runKey: `${knobsKey}|one-stage` };
  const SET_FLOWS = ["the feed flows of water and ethanol", "the solvent rate"] as const;

  // The controls.  Knob descriptors are handed to the shared `KnobSlider`
  // whole (the tie-triangle knob type carries the structural `PanelKnob`
  // fields).
  const controls = (
    <>
      <OriginMark of="assumption" note="the frame and the cascade values set here" />
      <KnobField label="frame">
        <SegmentedControl size="xs" value={zoom} fullWidth
          onChange={(v) => setZoom(v === "delta" ? "delta" : "triangle")}
          data={[
            { label: "triangle", value: "triangle" },
            { label: "include Δ", value: "delta" },
          ]} />
      </KnobField>
      {busy && (
        <Group gap={6} wrap="nowrap" align="center">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">the engine is solving the scan and the cascade</Text>
        </Group>
      )}
      {TIE_TRIANGLE_KNOBS.map((k) => (
        <KnobSlider key={k.id} knob={k} value={knobs[k.id] ?? k.def} showWhy
          onChange={(v) => setKnobs((s) => ({ ...s, [k.id]: v }))} />
      ))}
      <PanelNote>
        Chapter cases: {MAP_WITNESS} (choupoProps) and {COLUMN_WITNESS} (choupoSolve), run in
        the browser with the values set here.
      </PanelNote>
      <PanelNote>
        The two cases declare the same components and the same UNIFAC model, with identical
        component records and group-interaction tables, so the tie lines of the scan and the
        stages of the cascade belong to one system.
      </PanelNote>
      <PanelNote>
        Temperature is fixed by the two cases at one common value: the scan and the cascade
        must share it for the stages to lie on the map.
      </PanelNote>
    </>
  );

  const stages = feed?.stages ?? [];
  const k = feed?.kpis;
  const recovery = k?.[`recovery_${WITNESS_SOLUTE}`];
  const T_K = k?.["T"], P_Pa = k?.["P"];

  const pending = (what: string): JSX.Element => (
    <Text size="sm" c="dimmed">The numbers of this example appear when the engine has solved {what}.</Text>
  );

  // ---- The figure: drawn by the engine at once --------------------------------
  const figure = (
    <Box data-figure="tie-triangle" style={{ display: "grid", gap: 14,
      gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
      <Stack gap={8}>{controls}</Stack>
      <Box style={{ minWidth: 0 }}>
        <OriginMark of={["engine", "page"]} run={cascadeRun}
          note="the tie lines and the stages are the engine's runs in this browser; M, Δ, the operating lines and the distances are the page's geometry on them" />
        {!cons ? (
          <Box style={{ display: "flex", alignItems: "center", justifyContent: "center",
            padding: 12, minHeight: 320 }}>
            {busy || (colRun.result === null && colRun.err === null) ? (
              <Group gap="sm" wrap="nowrap" align="center">
                <Loader size="sm" />
                <Text size="sm" c="dimmed">the engine is solving the scan and the cascade</Text>
              </Group>
            ) : (
              <Text size="sm" c="dimmed" ta="center" maw={520}>
                The diagram needs the stage profile of the extractor (the columns
                xE_&lt;component&gt; and xR_&lt;component&gt; by stage), its four terminal flows
                and the two inlet streams of the run.
              </Text>
            )}
          </Box>
        ) : (
          <>
            <Group gap="sm" wrap="wrap" align="center" py={6}>
              {typeof recovery === "number" && (
                <Badge variant="light" color="teal" tt="none">
                  {WITNESS_SOLUTE} recovery to the extract {(100 * recovery).toFixed(1)} %
                  {" "}in {stages.length} stage{stages.length === 1 ? "" : "s"}
                  {" "}at S/F = {fmt(k?.["solventToFeed"])}
                </Badge>
              )}
              <Tooltip withArrow multiline w={460}
                label={"Largest perpendicular distance of the engine's E_{j+1} from the line "
                  + "through Δ and the engine's R_j, over the sections that did not define Δ; "
                  + "the triangle edge is 1.  Δ is located from the lines F–E₁ and R_N–S, so "
                  + "the other sections test the construction."}>
                <Badge variant="light" color={worst === null ? "gray" : "cyan"} tt="none"
                  styles={{ root: { cursor: "help" } }}>
                  largest distance of a stage from its operating line {fmt(worst)}
                </Badge>
              </Tooltip>
              <Tooltip withArrow multiline w={460}
                label={"Distance between two determinations of M: the crossing of the line F–S "
                  + "with the line E₁–R_N, and the lever-rule point (F·x_F + S·x_S)/(F + S) "
                  + "from the flows and compositions of the run.  Triangle edge = 1."}>
                <Badge variant="light" color="grape" tt="none"
                  styles={{ root: { cursor: "help" } }}>
                  M by crossing against M by lever rule {fmt(cons.mixingGap)}
                </Badge>
              </Tooltip>
              {scan && (
                <Badge variant="light" color="orange" tt="none">
                  scan: {scan.ties.length} tie lines, {scan.nodes.length} grid nodes
                </Badge>
              )}
            </Group>

            <TriangleSvg scan={scan} stages={stages} cons={cons}
              corners={[WITNESS_CARRIER, WITNESS_SOLVENT, WITNESS_SOLUTE]}
              zoom={zoom} busy={busy} />

            <Text size="xs" c="dimmed" data-figure-caption="">
              Mole fractions at {fx(T_K, 2)} K and {fx(P_Pa, 0)} Pa. Dots: the grid nodes of the
              scan, classified by the flash as one liquid (grey) or two liquids (brown). Thin
              segments: the published tie lines; their ends are points of the binodal curve.
              Thick segments: the pairs R_j, E_j of the cascade, one per stage. Squares: the feed
              F, the solvent S, the final extract E₁ and the final raffinate R_N. Dashed lines:
              F–S and E₁–R_N, which cross at the mixing point M. Orange lines: the operating
              lines, each through Δ and one R_j; the dotted one is the section R_N–S, which
              located Δ.
              {scan && scan.skippedRows > 0
                && ` ${scan.skippedRows} row(s) of the scan file could not be read and are not drawn.`}
              {scan && scan.unpairedTies > 0
                && ` ${scan.unpairedTies} tie-line id(s) carried one end only and are not drawn.`}
            </Text>
          </>
        )}
      </Box>
    </Box>
  );

  // ---- Example 1: the mixing point ---------------------------------------------
  const fIn = inlets?.ok ? inlets.feed : null;
  const sIn = inlets?.ok ? inlets.solvent : null;
  const mix = fIn && sIn ? mixComposition(fIn, sIn) : null;
  const exampleMixing = (
    <Example n={1} title="Mixing point of the feed and the solvent">
      <OriginMark of={["engine", "assumption"]} run={cascadeRun} set={SET_FLOWS} />
      <OriginMark of="page"
        arithmetic="kmol/h = 3600 × kmol/s; M = F + S; x_M = (F·x_F + S·x_S)/(F + S); S/F = ratio of the two inlet flows"
        note="the mixture and the ratio are the page's arithmetic on the two inlet streams of the run" />
      {fIn && sIn && mix ? (
        <Text size="sm" data-example-mixing="">
          The feed is {fx(perHour(fIn.F), 1)} kmol/h ({written(fIn.x)}) and the solvent
          {" "}{fx(perHour(sIn.F), 1)} kmol/h ({written(sIn.x)}).  Their mixture is
          M = {fx(perHour(fIn.F + sIn.F), 1)} kmol/h with the composition {written(mix)}.  The ratio
          S/F = {fx(sIn.F / fIn.F, 3)} is the ratio of the segments FM/MS: M lies
          at {fx(100 * sIn.F / (fIn.F + sIn.F), 1)} % of the distance from F to S.
          {cons && cons.mixingGap !== null ? <> The crossing of the line F–S with the
          line E₁–R_N falls {fmt(cons.mixingGap)} triangle edges from this point.</> : null}
        </Text>
      ) : pending("the cascade")}
    </Example>
  );

  // ---- Example 2: the distribution ratio along the published tie lines -----------
  const byRaffinate = [...ties].sort((a, b) => a.raffinate[I_SOLUTE]! - b.raffinate[I_SOLUTE]!);
  const pick = byRaffinate.length >= 3
    ? [byRaffinate[0]!, byRaffinate[Math.floor(byRaffinate.length / 2)]!, byRaffinate[byRaffinate.length - 1]!]
    : byRaffinate;
  const kd = (t: OrientedTie): number | null => ratioOf(t.extract[I_SOLUTE], t.raffinate[I_SOLUTE]);
  const exampleDistribution = (
    <Example n={2} title="Distribution ratio along the published tie lines">
      <OriginMark of={["engine", "assumption"]} run={scanRun} set={["the tie-line stride of the scan"]} />
      <OriginMark of="page" arithmetic="K_D = x_solute(extract end) / x_solute(raffinate end); the raffinate end is the end richer in the carrier"
        note="one ratio of two mole fractions the scan published, per tie line" />
      {pick.length > 0 ? (
        <>
          <Table withTableBorder withColumnBorders fz="xs" data-example-distribution="">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>tie line</Table.Th>
                <Table.Th>x {WITNESS_SOLUTE}, raffinate end</Table.Th>
                <Table.Th>x {WITNESS_SOLUTE}, extract end</Table.Th>
                <Table.Th>x {WITNESS_CARRIER}, extract end</Table.Th>
                <Table.Th>K_D {WITNESS_SOLUTE}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {pick.map((t) => (
                <Table.Tr key={t.id}>
                  <Table.Td>{t.id}</Table.Td>
                  <Table.Td>{fx(t.raffinate[I_SOLUTE], 4)}</Table.Td>
                  <Table.Td>{fx(t.extract[I_SOLUTE], 4)}</Table.Td>
                  <Table.Td>{fx(t.extract[I_CARRIER], 4)}</Table.Td>
                  <Table.Td>{fx(kd(t), 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            The scan published {ties.length} tie lines; the table gives those with the least, the
            median and the most {WITNESS_SOLUTE} at the raffinate end.  The distribution ratio is
            the ratio of the two solute fractions of one tie line and sets its slope: a ratio
            below 1 on the molar basis means the solute stays preferentially in the carrier-rich
            liquid, and a ratio that changes from one tie line to the next means the tie lines
            are not parallel.
          </Text>
        </>
      ) : pending("the scan")}
    </Example>
  );

  // ---- Example 3: the shortest published tie line --------------------------------
  const shortest = shortestTie(ties, order);
  const examplePlait = (
    <Example n={3} title="Shortest published tie line">
      <OriginMark of={["engine", "assumption"]} run={scanRun} set={["the tie-line stride of the scan"]} />
      <OriginMark of="page" arithmetic="length = distance between the two ends on the triangle (edge = 1); minimum over the published tie lines"
        note="a length and a minimum over the scan's rows" />
      {shortest ? (
        <Text size="sm" data-example-plait="">
          The shortest of the {ties.length} published tie lines joins the raffinate end
          ({written(shortest.tie.raffinate)}) to the extract end ({written(shortest.tie.extract)}):
          its length is {fx(shortest.length, 3)} of a triangle edge and the distribution ratio of
          {" "}{WITNESS_SOLUTE} on it is {fx(kd(shortest.tie), 3)}.  The plait point lies beyond
          this tie line, where the length is zero.
          {scan && scan.minorBetaMin !== null ? <> The smallest fraction of the minor liquid among
          the two-liquid grid nodes is {fmt(scan.minorBetaMin, 2)}
          {" "}({scan.minorBetaMinCount} node{scan.minorBetaMinCount === 1 ? "" : "s"}).</> : null}
        </Text>
      ) : pending("the scan")}
    </Example>
  );

  // ---- Example 4: one equilibrium stage -------------------------------------------
  const st1 = one?.stages[0] ?? null;
  const oneK = one?.kpis;
  const oneLever = st1 && fIn && sIn && mix
    ? leverArms(project(mix, order), project(st1.raffinate, order), project(st1.extract, order)) : null;
  const oneSplit = oneK?.["splitStages"];
  const exampleStage = (
    <Example n={4} title="One equilibrium stage with the same feed and solvent">
      <OriginMark of={["engine", "assumption"]} run={stageRun} set={SET_FLOWS} />
      <OriginMark of="page"
        arithmetic="E/R = F_extract / F_raffinate; RM/ME = ratio of the two segments of the tie line R–E about M; distance of M from the line R–E (triangle edge = 1)"
        note="the lever-rule check is the page's geometry on the stage the engine solved" />
      {st1 && oneK ? (
        oneSplit === 0 ? (
          <Text size="sm" data-example-stage="">
            The mixture of the feed and the solvent is stable as one liquid: the engine reports
            no separation in the stage and the whole inlet leaves on the raffinate port.
          </Text>
        ) : (
          <Text size="sm" data-example-stage="">
            The engine solves the cascade case with one stage.  The extract
            is {fx(perHour(oneK["F_extract"]), 1)} kmol/h ({written(st1.extract)}) and the raffinate
            {" "}{fx(perHour(oneK["F_raffinate"]), 1)} kmol/h ({written(st1.raffinate)}); the distribution
            ratio of {WITNESS_SOLUTE} on this tie line
            is {fx(ratioOf(st1.extract[I_SOLUTE], st1.raffinate[I_SOLUTE]), 3)}.  The recovery
            of {WITNESS_SOLUTE} to the extract
            is {fx(100 * (oneK[`recovery_${WITNESS_SOLUTE}`] ?? NaN), 1)} %.
            {oneLever ? <> The mixing point lies {fmt(oneLever.offLine)} triangle edges from the
            line R–E and divides it in the ratio RM/ME = {fx(oneLever.ratio, 3)}, against
            E/R = {fx(ratioOf(oneK["F_extract"], oneK["F_raffinate"]), 3)} from the two flows.</> : null}
          </Text>
        )
      ) : pending("the single stage")}
    </Example>
  );

  // ---- Example 5: the cascade, stage by stage -------------------------------------
  const nShort = k?.["N_shortcut"];
  const exampleCascade = (
    <Example n={5} title="Stage compositions of the countercurrent cascade">
      <OriginMark of={["engine", "assumption"]} run={cascadeRun}
        set={["the number of stages", ...SET_FLOWS]} />
      <OriginMark of="page" arithmetic="K_D,j = x_solute(E_j) / x_solute(R_j); kmol/h = 3600 × kmol/s"
        note="one ratio per stage of two mole fractions of the engine's stage profile" />
      {stages.length > 0 && k ? (
        <>
          <Table withTableBorder withColumnBorders fz="xs" data-example-cascade="">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>stage j</Table.Th>
                <Table.Th>x {WITNESS_SOLUTE} in R_j</Table.Th>
                <Table.Th>x {WITNESS_SOLUTE} in E_j</Table.Th>
                <Table.Th>K_D,j</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {stages.map((s) => (
                <Table.Tr key={s.stage}>
                  <Table.Td>{s.stage}</Table.Td>
                  <Table.Td>{fx(s.raffinate[I_SOLUTE], 4)}</Table.Td>
                  <Table.Td>{fx(s.extract[I_SOLUTE], 4)}</Table.Td>
                  <Table.Td>{fx(ratioOf(s.extract[I_SOLUTE], s.raffinate[I_SOLUTE]), 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            With {stages.length} stage{stages.length === 1 ? "" : "s"} at
            S/F = {fx(k["solventToFeed"], 3)} the final extract
            is {fx(perHour(k["F_extract"]), 1)} kmol/h and the final raffinate
            {" "}{fx(perHour(k["F_raffinate"]), 1)} kmol/h; the recovery of {WITNESS_SOLUTE} to the
            extract is {fx(100 * (recovery ?? NaN), 1)} %
            {typeof oneK?.[`recovery_${WITNESS_SOLUTE}`] === "number"
              ? <>, against {fx(100 * oneK[`recovery_${WITNESS_SOLUTE}`]!, 1)} % in one stage with the
                same solvent (Example 4)</> : null}.
            The overall balance of the run closes to {fmt(k["massClosure"], 2)} of the throughput
            after {fx(k["iterations"], 0)} sweeps.  The engine&apos;s
            KPI distribution_{WITNESS_SOLUTE} is {fx(k[`distribution_${WITNESS_SOLUTE}`], 3)}: the
            ratio of the {WITNESS_SOLUTE} fractions of E₁ and R_N, which leave opposite ends and are
            not an equilibrium pair.
            {typeof nShort === "number"
              ? <> The engine&apos;s Kremser estimate on solute-free ratios
                gives {fx(nShort, 2)} stages with an extraction factor
                of {fx(k["E_shortcut"], 3)}.</>
              : null}
          </Text>
        </>
      ) : pending("the cascade")}
    </Example>
  );

  // ---- Example 6: the difference point ---------------------------------------------
  const netFlow = k && typeof k["F_feed"] === "number" && typeof k["F_extract"] === "number"
    ? k["F_feed"] - k["F_extract"] : null;
  const deltaTri = cons?.delta ? unproject(cons.delta, order) : null;
  const exampleDelta = (
    <Example n={6} title="Difference point of the cascade">
      <OriginMark of={["engine", "assumption"]} run={cascadeRun}
        set={["the number of stages", ...SET_FLOWS]} />
      <OriginMark of="page"
        arithmetic="Δ = F_feed − F_extract; the point Δ = crossing of the line F–E₁ with the line R_N–S, read back as coordinates; distance of E_{j+1} from the line through Δ and R_j"
        note="a subtraction of two flows of the run and plane geometry on its four terminal streams" />
      {cons && k ? (
        <Text size="sm" data-example-delta="">
          The net flow toward the raffinate end is Δ = F − E₁ = {fx(perHour(netFlow), 2)} kmol/h
          {netFlow !== null && netFlow < 0
            ? <>: negative, because the final extract is larger than the feed, so the net flow of
              the cascade is toward the feed end</> : null}.
          {deltaTri
            ? <> The lines F–E₁ and R_N–S cross at the coordinates {written(deltaTri)}; a coordinate
              outside the interval from 0 to 1 places the point outside the triangle.</>
            : <> The lines F–E₁ and R_N–S are parallel: the difference point is at infinity and no
              operating line is drawn.</>}
          {worst !== null
            ? <> Over the sections that did not locate Δ, the engine&apos;s E_j+1 lies at
              most {fmt(worst)} triangle edges from the line through Δ and R_j.</>
            : <> With one stage both sections locate Δ, and no section is left to test.</>}
        </Text>
      ) : pending("the cascade")}
    </Example>
  );

  // ---- Example 7: the minimum solvent-to-feed ratio --------------------------------
  const minS = cons && ties.length > 0 ? minimumSolvent(cons.F, cons.S, cons.RN, ties, order) : null;
  const rN = stages.length > 0 ? stages[stages.length - 1]!.raffinate : null;
  const side = (e: PinchEstimate | null): JSX.Element => (e
    ? <>{e.ratio !== null ? fx(e.ratio, 3) : "outside the segment FS"} (tie line {e.tieId}, passing
      {" "}{fmt(Math.abs(e.offset), 2)} triangle edges from F)</>
    : <>no published tie line on that side of F</>);
  const exampleMinimum = (
    <Example n={7} title="Minimum solvent-to-feed ratio for the raffinate of the run">
      <OriginMark of={["engine", "assumption"]} run={cascadeRun}
        set={["the number of stages", ...SET_FLOWS, "the tie-line stride of the scan"]} />
      <OriginMark of="page"
        arithmetic="for a published tie line: E₁,min = its extract end; M_min = crossing of the line E₁,min–R_N with the line F–S; (S/F)_min = FM_min / M_min S. The two tie lines used are those whose extensions pass nearest to F, one on each side"
        note="plane geometry on the published tie lines and on the F, S and R_N of the run; no tie line is interpolated" />
      {minS && rN && k ? (
        <Text size="sm" data-example-minimum="">
          The raffinate of the run holds a mole fraction {fx(rN[I_SOLUTE], 4)} of {WITNESS_SOLUTE}.
          With the pinch at the feed end, the two published tie lines nearest to the feed point
          give (S/F)min = {side(minS.below)} and {side(minS.above)}; the tie line through F, and
          with it the minimum ratio for this raffinate, lies between the two.  The run operates
          at S/F = {fx(k["solventToFeed"], 3)}.
        </Text>
      ) : pending("the scan and the cascade")}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: HUNTER_NASH_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The diagram stands before its own text: its top is on the first screen.
    { id: "diagram", title: HUNTER_NASH_STEPS[0]!.title, pieces: [bench(figure), { kind: "step", n: 1 }] },
    section("lever-rule", 2, bench(exampleMixing)),
    section("tie-lines", 3, bench(exampleDistribution)),
    section("plait-point", 4, bench(examplePlait)),
    section("single-stage", 5, bench(exampleStage)),
    section("cascade", 6, bench(exampleCascade)),
    section("difference-point", 7, bench(exampleDelta)),
    section("stepping", 8),
    section("minimum-solvent", 9, bench(exampleMinimum)),
    section("assumptions", 10),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Liquid-liquid extraction on the triangular diagram",
    question: HUNTER_NASH_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {typeof recovery === "number" && k
            ? <>With {stages.length} equilibrium stage{stages.length === 1 ? "" : "s"} and a
              solvent-to-feed ratio of {fx(k["solventToFeed"], 2)} mol/mol, the cascade of the
              controls recovers {(100 * recovery).toFixed(1)} % of the {WITNESS_SOLUTE} fed to the
              extract.</>
            : <>The recovery of {WITNESS_SOLUTE} by the cascade of the controls appears here when
              the engine has solved it.</>}
        </Text>
        <OriginMark of={["engine", "assumption"]} run={cascadeRun}
          set={["the number of stages", ...SET_FLOWS]} />
      </Group>
    ),
    steps: HUNTER_NASH_STEPS, quiz: HUNTER_NASH_QUIZ, limits: HUNTER_NASH_LIMITS,
    blocks,
  };
  return <LessonDocument tool="hunter-nash" doc={doc} alerts={<>{alerts}</>} />;
}
