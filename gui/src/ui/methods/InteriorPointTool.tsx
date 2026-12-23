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
  InteriorPointTool -- "How does an interior-point method find the minimum?",
  a handbook chapter (C535) on the optimizer of src/solver/ip/, drawn from
  RECORDED engine runs (gui/src/case/interiorPointRecorded.json, written by
  bin/curate/interior_point_edutool_table.py).  The test binary is not in the
  browser's bundle, so the chapter runs no optimizer; the level curves of HS21,
  the slack of each iterate, the position of a filter corner, the update rule of
  the barrier parameter and the counts of the finishing-correction table are the
  chapter's own arithmetic, said where each is drawn.  Every text is in
  interiorPointLesson.ts; this file draws.

  ACCESSIBILITY.  A mark is a SHAPE and a WORD in the table, never a colour
  alone: circle = the step decreased phi (filter unchanged), square = the point
  was accepted and a corner added, triangle = the iteration that left restoration.
\*---------------------------------------------------------------------------*/

import { useState } from "react";

import { Anchor, Box, Button, Code, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  GIBBS, HS116, HS21, HS38, HS6, HS7, IPM_QUIZ, IPM_STEPS, IP_LIMITS, IP_OPENING, IP_STEP_IDS, R1_ROWS, WB2000,
  attemptRows, corner, iterates, largestDw, lastPush, muRule, muUpdates, r1Case, r1Summary, sci, wallDistances,
  type IPRun,
} from "./interiorPointLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

const BORDER = "1px solid var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const ACCENT = "var(--mantine-color-teal-6)";
const WARN = "var(--mantine-color-orange-6)";

function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: BORDER, borderRadius: 4 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

function Grid({ head, rows, id, hi }: { head: readonly string[]; rows: readonly (readonly string[])[]; id: string; hi?: number }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }} data-ip-table={id}>
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
        <Table.Thead>
          <Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i} style={i === hi ? { background: "var(--mantine-color-teal-light)" } : undefined}>
              {r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function Stepper({ k, setK, max, label }: { k: number; setK: (n: number) => void; max: number; label: string }): JSX.Element {
  return (
    <Group gap={6} data-ip-stepper="">
      <Button size="compact-xs" variant="default" disabled={k <= 0} onClick={() => setK(k - 1)}>previous</Button>
      <Button size="compact-xs" variant="default" disabled={k >= max} onClick={() => setK(k + 1)}>next</Button>
      <Button size="compact-xs" variant="subtle" onClick={() => setK(max)}>all</Button>
      <Text size="xs">{label} {k} of {max}</Text>
    </Group>
  );
}

// ---- Example 1: the barrier minimiser approaching its bound ---------------------

const PW = 440, PH = 400, PM = 36;
const X1: [number, number] = [1.9, 2.9], X2: [number, number] = [-1.15, 0.15];
const px = (x1: number): number => PM + ((x1 - X1[0]) / (X1[1] - X1[0])) * (PW - 2 * PM);
const py = (x2: number): number => PH - PM - ((x2 - X2[0]) / (X2[1] - X2[0])) * (PH - 2 * PM);
const LEVELS = [0.1, 0.3, 0.6, 1.1];   // f + 100 = 0.01 x1^2 + x2^2

function levelPath(L: number, sign: 1 | -1): string {
  const pts: string[] = [];
  for (let i = 0; i <= 80; i += 1) {
    const x1 = X1[0] + ((X1[1] - X1[0]) * i) / 80;
    const r = L - 0.01 * x1 * x1;
    if (r < 0) continue;
    pts.push(`${pts.length === 0 ? "M" : "L"}${px(x1).toFixed(1)},${py(sign * Math.sqrt(r)).toFixed(1)}`);
  }
  return pts.join(" ");
}

/** One label for a run of consecutive marks that stand on top of one another: "5-7". */
function pointLabels(at: readonly { x: number; y: number; n: number }[]): { x: number; y: number; text: string }[] {
  const runs: { x: number; y: number; from: number; to: number }[] = [];
  for (const p of at) {
    const r = runs[runs.length - 1];
    if (r && Math.hypot(p.x - r.x, p.y - r.y) < 9) r.to = p.n;
    else runs.push({ x: p.x, y: p.y, from: p.n, to: p.n });
  }
  return runs.map((r) => ({ x: r.x, y: r.y, text: r.from === r.to ? String(r.from) : `${r.from}\u2013${r.to}` }));
}

function PathPlot({ k }: { k: number }): JSX.Element {
  const pts = iterates(HS21);
  const wall = HS21.activeBound?.at ?? 2;
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }} data-ip-path="">
      <svg viewBox={`0 0 ${PW} ${PH}`} width="100%" style={{ maxWidth: PW, display: "block" }} role="img"
        aria-label="HS21: level curves of the objective, the bound at x1 equal to 2, and the iterates of the run">
        <defs>
          <clipPath id="ip-clip"><rect x={PM} y={PM / 2} width={PW - 2 * PM} height={PH - 1.5 * PM} /></clipPath>
          <pattern id="ip-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke={INK} strokeWidth="1" opacity="0.55" />
          </pattern>
        </defs>
        <g clipPath="url(#ip-clip)">
          {LEVELS.map((L) => (
            <g key={L}>
              <path d={levelPath(L, 1)} fill="none" stroke={INK} strokeWidth="1" opacity="0.7" />
              <path d={levelPath(L, -1)} fill="none" stroke={INK} strokeWidth="1" opacity="0.7" />
            </g>
          ))}
          <rect x={PM} y={PM / 2} width={px(wall) - PM} height={PH - 1.5 * PM} fill="url(#ip-hatch)" />
          <line x1={px(wall)} x2={px(wall)} y1={PM / 2} y2={PH - PM} stroke={TEXT} strokeWidth="2" strokeDasharray="6 4" />
          <polyline fill="none" stroke={ACCENT} strokeWidth="1.5"
            points={pts.slice(0, k + 1).map((p) => `${px(p[0] ?? 0).toFixed(1)},${py(p[1] ?? 0).toFixed(1)}`).join(" ")} />
          {pts.slice(0, k + 1).map((p, i) => (
            <g key={i}>
              <circle cx={px(p[0] ?? 0)} cy={py(p[1] ?? 0)} r={i === k ? 5.5 : 3.5}
                fill={i === k ? ACCENT : "var(--mantine-color-body)"} stroke={TEXT} strokeWidth="1.2" />
            </g>
          ))}
          {pointLabels(pts.slice(0, k + 1).map((p, i) => ({ x: px(p[0] ?? 0), y: py(p[1] ?? 0), n: i }))).map((l) => (
            <text key={l.text} x={l.x + 7} y={l.y - 6} fontSize="10" fill={TEXT}>{l.text}</text>
          ))}
        </g>
        <rect x={PM} y={PM / 2} width={PW - 2 * PM} height={PH - 1.5 * PM} fill="none" stroke={INK} />
        {[2, 2.25, 2.5, 2.75].map((v) => (
          <text key={v} x={px(v)} y={PH - PM + 14} fontSize="10" textAnchor="middle" fill={INK}>{v}</text>
        ))}
        {[-1, -0.5, 0].map((v) => (
          <text key={v} x={PM - 4} y={py(v) + 3} fontSize="10" textAnchor="end" fill={INK}>{v}</text>
        ))}
        <text x={PW / 2} y={PH - 6} fontSize="11" textAnchor="middle" fill={INK}>x1 (dashed: the bound x1 = 2; hatched: excluded)</text>
        <text x={14} y={py(-0.25)} fontSize="11" textAnchor="middle" fill={INK} transform={`rotate(-90 14 ${py(-0.25)})`}>x2</text>
      </svg>
    </Box>
  );
}

function logY(v: number): number { return Math.log10(Math.max(v, 1e-12)); }

/** Two series against the iteration number on a log axis: distance and mu. */
function CushionChart({ k }: { k: number }): JSX.Element {
  const W = 440, H = 210, ML = 40, MT = 10, MB = 28, MR = 14;
  const n = HS21.rows.length;                       // iterations 0..n; the last iterate ends the run
  const d = wallDistances(HS21);
  const mu = [...HS21.rows.map((r) => r.mu), HS21.rows[n - 1]?.mu ?? 0];
  const lo = -9, hi = 0;
  const X = (i: number): number => ML + (i / n) * (W - ML - MR);
  const Y = (v: number): number => MT + (1 - (logY(v) - lo) / (hi - lo)) * (H - MT - MB);
  const upto = (a: number[]): number[] => a.slice(0, k + 1);
  const line = (a: number[]): string => upto(a).map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }} data-ip-cushion="">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: "block" }} role="img"
        aria-label="slack of the bound and barrier parameter against the iteration, on a log axis">
        <rect x={ML} y={MT} width={W - ML - MR} height={H - MT - MB} fill="none" stroke={INK} />
        {[-8, -6, -4, -2, 0].map((e) => (
          <g key={e}>
            <line x1={ML} x2={W - MR} y1={MT + (1 - (e - lo) / (hi - lo)) * (H - MT - MB)} y2={MT + (1 - (e - lo) / (hi - lo)) * (H - MT - MB)} stroke={INK} opacity="0.2" />
            <text x={ML - 4} y={MT + (1 - (e - lo) / (hi - lo)) * (H - MT - MB) + 3} fontSize="10" textAnchor="end" fill={INK}>1e{e}</text>
          </g>
        ))}
        {Array.from({ length: n + 1 }, (_, i) => (
          <text key={i} x={X(i)} y={H - 12} fontSize="10" textAnchor="middle" fill={INK}>{i}</text>
        ))}
        <text x={ML + (W - ML - MR) / 2} y={H - 1} fontSize="11" textAnchor="middle" fill={INK}>iteration</text>
        <polyline fill="none" stroke={ACCENT} strokeWidth="1.6" points={line(d)} />
        <polyline fill="none" stroke={WARN} strokeWidth="1.6" strokeDasharray="5 3" points={line(mu)} />
        {upto(d).map((v, i) => <circle key={`d${i}`} cx={X(i)} cy={Y(v)} r="3.2" fill={ACCENT} stroke={TEXT} />)}
        {upto(mu).map((v, i) => <rect key={`m${i}`} x={X(i) - 3} y={Y(v) - 3} width="6" height="6" fill="var(--mantine-color-body)" stroke={TEXT} />)}
        <text x={ML + 8} y={H - MB - 22} fontSize="10" fill={TEXT}>solid line, circles: slack s</text>
        <text x={ML + 8} y={H - MB - 8} fontSize="10" fill={TEXT}>dashed line, squares: barrier parameter μ</text>
      </svg>
    </Box>
  );
}

function CushionCard(): JSX.Element {
  const n = HS21.rows.length;
  const [k, setK] = useState(n);
  const pts = iterates(HS21), d = wallDistances(HS21);
  const rows = pts.map((p, i) => {
    const mu = HS21.rows[Math.min(i, n - 1)]?.mu ?? 0;
    return [String(i), sci(mu), (p[0] ?? 0).toPrecision(6), (p[1] ?? 0).toPrecision(3), sci(d[i] ?? 0)];
  });
  const mu = HS21.rows[n - 1]?.mu ?? 0;
  return (
    <Stack gap={8} data-ip-card="cushion">
      <OriginMark of={["engine", "page"]}
        note="recorded run of HS21 (test/interior_point_hs.cpp --iterates); the level curves and the slack x1 minus 2 are the chapter's arithmetic" />
      <Stepper k={k} setK={setK} max={n} label="iterate" />
      <Group align="flex-start" gap="md" grow>
        <PathPlot k={k} />
        <CushionChart k={k} />
      </Group>
      <Grid id="cushion" head={["iterate", "barrier parameter μ", "x1", "x2", "slack s = x1 − 2"]} rows={rows} hi={k} />
      <Text size="xs" c="dimmed">
        The problem is HS21: minimise 0.01·x1² + x2² − 100 with x1 ≥ 2 and 10·x1 − x2 ≥ 10; the second constraint is inactive
        along the iterates, so the bound x1 ≥ 2 alone acts.  The last iterate is the end of the run and takes the μ of the last
        row.  The engine prints the multiplier of the bound as z = {HS21.activeBound?.z}.  At the end, with μ = {sci(mu)} and
        s = {sci(d[d.length - 1] ?? 0)}, the quotient μ/s = {lastPush(HS21).toPrecision(3)} agrees with that z (the chapter's
        arithmetic), and s/μ = {((d[d.length - 1] ?? 0) / mu).toPrecision(3)} agrees with the predicted 1/z = 25.  The early steps are long: iterate 2 lies at
        s = {(d[2] ?? 0).toFixed(2)}, farther from the bound than the start (s = {(d[0] ?? 0).toFixed(2)}); the iterates settle
        against the bound only as μ falls.
      </Text>
    </Stack>
  );
}

// ---- Example 2: the barrier parameter ---------------------------------------------

function MuCard(): JSX.Element {
  const ups = muUpdates(WB2000);
  const rows = ups.map((u) => {
    const r = muRule(u.from);
    return [String(u.it), sci(u.from), sci(u.to), sci(r.value), r.term === "linear" ? "0.2 μ" : "μ^1.5"];
  });
  return (
    <Stack gap={8} data-ip-card="mu">
      <OriginMark of={["engine", "page"]}
        note="the updates are the event lines of the recorded WB2000 trace; the rule's value and its smaller term are the chapter's arithmetic" />
      <Grid id="mu" head={["iteration", "μ before", "μ after (engine)", "min(0.2 μ, μ^1.5), floor 1e-9", "smaller term"]} rows={rows} />
      <Text size="xs" c="dimmed">
        One iteration may lower μ more than once, since the trace prints each update.  The first update, 0.1 to 0.02, takes the
        linear term because μ exceeds 0.04; the later ones take the power.
      </Text>
    </Stack>
  );
}

const FW = 460, FH = 340, FL = 44, FR = 14, FT = 12, FB = 40;
const TH: [number, number] = [-8.5, 1.2], PHI: [number, number] = [-3.2, 6];
const fx = (t: number): number => FL + ((Math.log10(Math.max(t, 1e-12)) - TH[0]) / (TH[1] - TH[0])) * (FW - FL - FR);
const fy = (p: number): number => FT + (1 - (p - PHI[0]) / (PHI[1] - PHI[0])) * (FH - FT - FB);

const TYPE_WORD: Record<string, string> = {
  phi: "φ decreased, filter unchanged", theta: "entered the filter", resto: "left restoration",
};

function FilterPlot({ k }: { k: number }): JSX.Element {
  const rows = WB2000.rows;
  const cur = rows[k];
  const alive = rows.slice(0, k + 1).filter((r) => r.type === "theta" && r.mu === cur?.mu);
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }} data-ip-filter="">
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" style={{ maxWidth: FW, display: "block" }} role="img"
        aria-label="WB2000: each iterate by its constraint violation (log axis) and its barrier objective, with the corners of the filter">
        <rect x={FL} y={FT} width={FW - FL - FR} height={FH - FT - FB} fill="none" stroke={INK} />
        {alive.map((r) => {
          const [ct, cp] = corner(r.theta, r.phi);
          return (
            <rect key={`c${r.it}`} x={fx(ct)} y={fy(PHI[1])} width={Math.max(0, FW - FR - fx(ct))} height={Math.max(0, fy(cp) - fy(PHI[1]))}
              fill={INK} fillOpacity={0.12} stroke="none" />
          );
        })}
        {alive.map((r) => {
          const [ct, cp] = corner(r.theta, r.phi);
          return <path key={`l${r.it}`} d={`M${fx(ct)},${fy(PHI[1])}L${fx(ct)},${fy(cp)}L${FW - FR},${fy(cp)}`} fill="none" stroke={TEXT} strokeWidth="1" strokeDasharray="3 2" />;
        })}
        <polyline fill="none" stroke={INK} strokeWidth="1"
          points={rows.slice(0, k + 1).map((r) => `${fx(r.theta).toFixed(1)},${fy(r.phi).toFixed(1)}`).join(" ")} />
        {rows.slice(0, k + 1).map((r) => {
          const x = fx(r.theta), y = fy(r.phi), a = r.it === k ? 6 : 4.5;
          const mark = r.type === "theta"
            ? <rect x={x - a} y={y - a} width={2 * a} height={2 * a} fill={ACCENT} stroke={TEXT} strokeWidth="1.2" />
            : r.type === "resto"
              ? <polygon points={`${x},${y - a - 1} ${x - a - 1},${y + a} ${x + a + 1},${y + a}`} fill={WARN} stroke={TEXT} strokeWidth="1.2" />
              : <circle cx={x} cy={y} r={a} fill="var(--mantine-color-body)" stroke={TEXT} strokeWidth="1.2" />;
          return <g key={r.it}>{mark}</g>;
        })}
        {pointLabels(rows.slice(0, k + 1).map((r) => ({ x: fx(r.theta), y: fy(r.phi), n: r.it }))).map((l) => (
          <text key={l.text} x={l.x > FW - FR - 18 ? l.x - 8 : l.x + 8} y={l.y - 6} fontSize="10" fill={TEXT}
            textAnchor={l.x > FW - FR - 18 ? "end" : "start"}>{l.text}</text>
        ))}
        {[-8, -6, -4, -2, 0].map((e) => (
          <text key={e} x={FL + ((e - TH[0]) / (TH[1] - TH[0])) * (FW - FL - FR)} y={FH - FB + 14} fontSize="10" textAnchor="middle" fill={INK}>1e{e}</text>
        ))}
        {[-2, 0, 2, 4, 6].map((v) => (
          <text key={v} x={FL - 4} y={fy(v) + 3} fontSize="10" textAnchor="end" fill={INK}>{v}</text>
        ))}
        <text x={FL + (FW - FL - FR) / 2} y={FH - 6} fontSize="11" textAnchor="middle" fill={INK}>constraint violation θ (log axis)</text>
        <text x={10} y={FH / 2} fontSize="11" textAnchor="middle" fill={INK} transform={`rotate(-90 10 ${FH / 2})`}>barrier objective φ</text>
      </svg>
    </Box>
  );
}

// ---- Example 3: the filter and the restoration phase -------------------------------

function FilterCard(): JSX.Element {
  const n = WB2000.rows.length - 1;
  const [k, setK] = useState(n);
  const rows = WB2000.rows.map((r) => {
    const notes = r.events.filter((e) => e.kind !== "attempt" && !/^mu /.test(e.text ?? "")).map((e) => e.text ?? "").join("; ");
    return [String(r.it), sci(r.theta), r.phi.toFixed(3), String(r.ls), TYPE_WORD[r.type] ?? r.type, String(r.filter),
      notes];
  });
  return (
    <Stack gap={8} data-ip-card="filter">
      <OriginMark of={["engine", "page"]}
        note="recorded run of WB2000 (a three-variable problem of the collection that needs restoration); the position of a corner is the chapter's arithmetic on the row" />
      <Stepper k={k} setK={setK} max={n} label="iteration" />
      <FilterPlot k={k} />
      <Text size="xs" c="dimmed">
        Circle: the step decreased φ and the filter is unchanged.  Square: the point was accepted by the margin test and
        entered the filter as a corner ((1 − 1e-5)θ, φ − 1e-5 θ), drawn with the excluded quarter shaded.  Triangle: the
        iteration that left restoration.  The filter is reset whenever μ is lowered, so only the corners of the current μ are drawn.
      </Text>
      <Grid id="filter" head={["iteration", "θ", "φ", "trials", "step", "filter size", "events"]} rows={rows} hi={k} />
    </Stack>
  );
}

// ---- Example 4: the stiffness ladder -------------------------------------------------

function Landscapes(): JSX.Element {
  const bowl = Array.from({ length: 41 }, (_, i) => { const x = -1 + i / 20; return `${105 + 50 * x},${90 - 55 * x * x}`; }).join(" ");
  const saddle = Array.from({ length: 41 }, (_, i) => { const x = -1 + i / 20; return `${315 + 50 * x},${40 + 55 * x * x}`; }).join(" ");
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }} data-ip-landscapes="">
      <svg viewBox="0 0 420 140" width="100%" style={{ maxWidth: 420, display: "block" }} role="img"
        aria-label="a cross-section with positive curvature and one with negative curvature">
        <polyline fill="none" stroke={TEXT} strokeWidth="2" points={bowl} />
        <circle cx="105" cy="90" r="4.5" fill={ACCENT} stroke={TEXT} />
        <text x="105" y="117" fontSize="11" textAnchor="middle" fill={TEXT}>positive curvature:</text>
        <text x="105" y="131" fontSize="11" textAnchor="middle" fill={TEXT}>the stationary point is a minimum</text>
        <polyline fill="none" stroke={TEXT} strokeWidth="2" strokeDasharray="6 4" points={saddle} />
        <circle cx="315" cy="40" r="4.5" fill={WARN} stroke={TEXT} />
        <text x="315" y="117" fontSize="11" textAnchor="middle" fill={TEXT}>negative curvature:</text>
        <text x="315" y="131" fontSize="11" textAnchor="middle" fill={TEXT}>the stationary point is a maximum</text>
      </svg>
    </Box>
  );
}

const word = (t: readonly number[] | undefined): string =>
  t ? `${t[0]} positive, ${t[1]} negative, ${t[2]} zero` : "";

function LadderCard(): JSX.Element {
  const runs: Record<string, IPRun> = { HS6, HS7, HS38, WB2000 };
  const [name, setName] = useState("HS6");
  const run = runs[name] as IPRun;
  const rows = attemptRows(run).slice(0, 14);
  const first = run.rows.find((r) => r.events.some((e) => e.kind === "attempt"));
  const want = first?.events.find((e) => e.kind === "attempt")?.wanted;
  return (
    <Stack gap={8} data-ip-card="ladder">
      <OriginMark of="engine" note="recorded runs; each failed try is an event line of the engine's own trace (InertiaCorrection.cpp)" />
      <Landscapes />
      <SegmentedControl size="xs" value={name} onChange={setName} data={["HS6", "HS7", "HS38", "WB2000"]} aria-label="recorded run" />
      <Text size="sm" data-ip-ladder-summary="">
        {name}: {run.iterations} iterations; stiffness was needed in {run.inertiaCorrections} of them; the largest stiffness
        any iteration settled on was {sci(largestDw(run))}.  Required inertia of the first failing system: {word(want)}.
      </Text>
      <Grid id="ladder" head={["iteration", "stiffness tried → inertia found (failed tries)", "stiffness used"]}
        rows={rows.map((r) => [String(r.it),
          r.attempts.map((a) => `${sci(a.dw ?? 0)} → ${word(a.got)}`).join(";  "), sci(r.settled)])} />
      {attemptRows(run).length > rows.length && (
        <Text size="xs" c="dimmed">The first {rows.length} of {attemptRows(run).length} iterations that needed stiffness are listed.</Text>
      )}
      <Text size="xs" c="dimmed">
        For a problem with n unknowns and m equalities the required inertia is n positive, m negative and none zero; a zero
        eigenvalue is a direction of no curvature and also fails the test.  The matrix count is treated in{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("linear-algebra-without-pain")}>
          Linear algebra without pain
        </Anchor>.
      </Text>
    </Stack>
  );
}

// ---- Example 5: the Gibbs reactor ---------------------------------------------------

const ELEMENTS = ["C", "H", "O"];

function GibbsCard(): JSX.Element {
  const its = GIBBS.iterations;
  const rows = its.map((r) => [String(r["it"]), sci(r["mu"] ?? 0), (r["phi_mu"] ?? 0).toPrecision(6), sci(r["theta"] ?? 0),
    sci(r["inf_du"] ?? 0), sci(r["alpha_pr"] ?? 0), String(r["line_search_trials"] ?? "")]);
  const bridge = ELEMENTS.filter((e) => GIBBS.bridge[`lambda_${e}`] !== undefined).map((e) => {
    const l = GIBBS.bridge[`lambda_${e}`] as number, p = GIBBS.bridge[`pi_${e}`] as number;
    return [e, l.toPrecision(8), (-l).toPrecision(8), p.toPrecision(8), sci(Math.abs(p + l) / Math.abs(p))];
  });
  return (
    <Stack gap={8} data-ip-card="gibbs">
      <OriginMark of={["engine", "page"]} note="recorded run of tutorials/steady/gibbs/gibbs14_interior_point and its ipLog.csv; the relative difference of the last column is the chapter's arithmetic" />
      <Text size="sm">
        CO + 3 H2O at 350 K and 1 bar, <Code>model interiorPoint;</Code>.  The barrier is on the liquid water only.  Each row is one
        iteration of the engine's log: the barrier parameter μ, the barrier objective φ (the Gibbs energy plus the barrier term, in
        the optimizer's scaled units), the violation θ of the atom balances, the dual infeasibility, the primal step length and the
        number of line-search trials.
      </Text>
      <Grid id="gibbs-log" head={["iteration", "μ", "φ", "θ (atom balances)", "dual infeasibility", "step length", "trials"]} rows={rows} />
      <Text size="xs" c="dimmed" data-ip-gibbs-polish="">
        The finishing Newton step of the element-potential method then changed the amounts of the interior point by at most
        {" "}{sci(GIBBS.polish["largest_relative_change"] ?? 0)} (relative).
      </Text>
      <Text size="sm" fw={600}>Multipliers of the atom balances and element potentials</Text>
      <Grid id="gibbs-bridge" head={["element", "multiplier λ", "−λ", "element potential π (finishing Newton step)", "|π + λ| / |π|"]} rows={bridge} />
    </Stack>
  );
}

// ---- Example 6: the mixture ---------------------------------------------------------

function MixtureCard(): JSX.Element {
  const def = r1Summary("condensedPhases"), all = r1Summary("everyAmount");
  const cases = Array.from(new Set(R1_ROWS.map(r1Case)));
  const value = (c: string, v: string): string => {
    const r = R1_ROWS.find((x) => r1Case(x) === c && x.variant === v);
    return r ? sci(r.polish) : "not run";
  };
  return (
    <Stack gap={8} data-ip-card="mixture">
      <OriginMark of={["engine", "page"]}
        note="recorded solves of the Gibbs reactors of the tutorials; the counts and maxima are the chapter's arithmetic on them" />
      <Text size="sm">
        The finishing step of the Gibbs reactor changes the amounts found by the interior point by a relative amount, the
        finishing correction.  A small value means that the interior point's own answer was already the solution.  With the
        barrier on the condensed phase only (the default), <b data-ip-r1-default="">{def.within} of {def.n}</b> recorded solves
        need a change of 1e-6 or less (largest {sci(def.max)}; the others are in the table: one reactor whose interior
        point the finishing step had to correct, and two solves at the edge of the phase boundary).  With a barrier on every
        amount, <b data-ip-r1-every="">{all.within} of {all.n}</b> are within 1e-6 and the largest change is {sci(all.max)}: trace
        species had been left that far from where the finish put them.
      </Text>
      <Grid id="r1" head={["case and reactor", "correction, default (condensed phases)", "correction, barrier on every amount"]}
        rows={cases.map((c) => [c, value(c, "condensedPhases"), value(c, "everyAmount")])} />
    </Stack>
  );
}

// ---- Example 7: published optima ----------------------------------------------------

function BookCard(): JSX.Element {
  const f = (x: number | undefined): string => (x ?? NaN).toPrecision(10);
  return (
    <Stack gap={8} data-ip-card="book">
      <OriginMark of={["engine", "reference"]} note="the test binary's rows (test/interior_point_hs.cpp) and the collection's listed optimum as the test file quotes it" />
      <Grid id="hs116" head={["problem", "listed optimum", "engine, recorded run"]}
        rows={[
          ["HS116", String(HS116.published), String(HS116.f)],
          ["HS21", f(HS21.fStar), f(HS21.f)],
          ["WB2000", f(WB2000.fStar), f(WB2000.f)],
        ]} />
      <Text size="xs" c="dimmed">
        For HS116 the engine's value lies below the listed one by {(HS116.published - HS116.f).toExponential(2)}; the listed
        point is strictly inside every active constraint.  For HS21 and WB2000 the values are those of the test binary's
        reference rows.
      </Text>
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------------

export function InteriorPointTool(): JSX.Element {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const step = (n: number): Piece => ({ kind: "step", n });
  const section = (n: number, ...extra: Piece[]): LessonBlock => ({
    id: IP_STEP_IDS[n] as string,
    title: IPM_STEPS.find((s) => s.n === n)!.title,
    pieces: [step(n), ...extra],
  });
  const blocks: LessonBlock[] = [
    //  The figure of Example 1 stands before the text of its section: its top is on the first screen.
    { id: IP_STEP_IDS[1] as string, title: IPM_STEPS[0]!.title, pieces: [
      bench(<Example n={1} title="Barrier minimiser of HS21 approaching its bound"><CushionCard /></Example>), step(1)] },
    section(2, bench(<Example n={2} title="Barrier-parameter sequence of WB2000"><MuCard /></Example>)),
    section(3, bench(<Example n={3} title="Filter and restoration on WB2000"><FilterCard /></Example>)),
    section(4),
    section(5, bench(<Example n={4} title="Stiffness ladder of the recorded runs"><LadderCard /></Example>)),
    section(6, bench(<Example n={5} title="Gibbs reactor gibbs14: iterations and element potentials"><GibbsCard /></Example>)),
    section(7, bench(<Example n={6} title="Finishing correction of the recorded Gibbs solves"><MixtureCard /></Example>)),
    section(8, bench(<Example n={7} title="Engine optima beside the listed ones"><BookCard /></Example>),
      bench(
        <Text size="sm">
          Related chapters:{" "}
          <Anchor component="button" type="button" onClick={() => setActiveMethodTool("linear-algebra-without-pain")}>
            Linear algebra without pain
          </Anchor>{" "}(the algebra of the factorisation) and{" "}
          <Anchor component="button" type="button" onClick={() => setActiveMethodTool("optimizers")}>
            Optimisation of a flowsheet
          </Anchor>{" "}(the other optimisers of the engine).
        </Text>)),
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: "How does an interior-point method find the minimum?",
    question: IP_OPENING,
    steps: IPM_STEPS,
    quiz: IPM_QUIZ,
    limits: IP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="interior-point" doc={doc} />;
}

export default InteriorPointTool;
