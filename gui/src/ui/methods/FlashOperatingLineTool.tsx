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
  FlashOperatingLineTool -- the single stage, and the line that solves it.

  WHY THIS IS FIRST.  Until it existed the EduTools list went straight from
  "what is a temperature" to McCabe-Thiele: the student met the STAIRCASE
  before ever meeting one STEP.  A flash is that step -- one equilibrium
  curve, one material balance drawn as a straight line, and their intersection
  is the answer.  Kremser, Rayleigh and Hunter-Nash are the same idea on other
  axes; McCabe-Thiele is this construction repeated down a column.

  ZERO PHYSICS IN THIS FILE, and almost none in the module under it.  The
  engine computes the equilibrium curve (a propertyScan1D of T_bubble and
  y_eq over x); `case/binaryFlash.ts` does the graphical construction on those
  rows -- interpolation, inversion, the lever rule, the operating line.  A
  binary flash at frozen P has a frozen curve (Duhem: two of {T, P, V/F} fix
  it), so the composition and vapour-fraction knobs are pure redraws, while
  the PRESSURE knob re-runs the engine because it moves the curve itself.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Text, Title }
  from "@mantine/core";

import {
  eqCurveFromTxyCsv, flashAtVF, leverSegments, operatingLine,
  type EqCurve, type FlashSolution,
} from "../../case/binaryFlash.js";
import {
  FLASH_LEAD, FLASH_LIMITS, FLASH_QUIZ, FLASH_STEPS,
} from "./flashOperatingLineLesson.js";
import { useMethodRun } from "../../case/methodRun.js";
import { KnobField } from "./knobPanel.js";
import { OriginMark } from "./origin.js";

const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-primary-color-filled)";
const HOT = "#e8590c";

/** The bundled case whose ONLY job is to publish the equilibrium curve. */
export const FLASH_WITNESS = "props/molecular/flash01_operating_line";
export const FLASH_CSV = "txy.csv";
const PROPS_DICT = "system/propsDict";

/** The engine's own answer for this pair, from a DIFFERENT case that actually
 *  flashes it (tutorials/steady/flash/flash01_benzene_toluene at 370 K, 1 bar,
 *  z = 0.40).  It is the check on the construction: the geometry on this page
 *  must land where the solver did. */
export const ENGINE_CHECK =
  { z: 0.40, T_K: 370.0, P_bar: 1.0, VF: 0.30398357314 } as const;

// ---- the drawing ------------------------------------------------------------

const PW = 560, PH = 470, ML = 62, MR = 22, MT = 18, MB = 52;
const sx = (x: number): number => ML + x * (PW - ML - MR);
const sy = (y: number): number => PH - MB - y * (PH - MT - MB);

function Diagram({ curve, sol, z, comp }: {
  curve: EqCurve; sol: FlashSolution; z: number; comp: string;
}): JSX.Element {
  const L = operatingLine(z, sol.VF);
  //  The operating line, clipped to the unit box.  Drawn from its two
  //  crossings of the frame rather than from x = 0 to 1, because at small ψ
  //  the intercept z/ψ is far above the box and a naive segment would leave
  //  the plot entirely.
  let ax = 0, ay = 0, bx = 1, by = 1;
  if (L.vertical) { ax = bx = z; ay = 0; by = 1; }
  else {
    const pts: { x: number; y: number }[] = [];
    for (const x of [0, 1]) {
      const y = L.m * x + L.b;
      if (y >= -1e-9 && y <= 1 + 1e-9) pts.push({ x, y });
    }
    for (const y of [0, 1]) {
      const x = (y - L.b) / L.m;
      if (x >= -1e-9 && x <= 1 + 1e-9) pts.push({ x, y });
    }
    if (pts.length >= 2) { ax = pts[0]!.x; ay = pts[0]!.y; bx = pts[1]!.x; by = pts[1]!.y; }
  }
  //  One polyline per continuous run of nodes: a withheld interval is a hole
  //  in the curve, never a chord.
  const eqRuns: string[] = [];
  {
    let cur: string[] = [];
    curve.x.forEach((x, i) => {
      const g = (curve.gaps ?? []).some(([a, b]) => i > 0 && curve.x[i - 1]! <= a && x >= b);
      if (g && cur.length) { eqRuns.push(cur.join(" ")); cur = []; }
      cur.push(`${sx(x)},${sy(curve.yEq[i]!)}`);
    });
    if (cur.length) eqRuns.push(cur.join(" "));
  }
  const two = sol.regime === "two-phase";
  const tick = (v: number): string => v.toFixed(2);

  return (
    <svg viewBox={`0 0 ${PW} ${PH}`}
      style={{ width: "100%", height: "auto", display: "block" }}
      role="img"
      aria-label={"Equilibrium diagram for a binary flash: the equilibrium "
        + "curve y*(x), the 45 degree diagonal, the operating line through "
        + "the feed point on the diagonal, and their intersection marking the "
        + "liquid and vapour compositions"}>
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={sx(v)} y1={sy(0)} x2={sx(v)} y2={sy(1)} stroke={GRID}
            strokeWidth={0.5} />
          <line x1={sx(0)} y1={sy(v)} x2={sx(1)} y2={sy(v)} stroke={GRID}
            strokeWidth={0.5} />
          <text x={sx(v)} y={sy(0) + 16} textAnchor="middle" fontSize={10}
            fill={INK}>{tick(v)}</text>
          <text x={sx(0) - 8} y={sy(v) + 3.5} textAnchor="end" fontSize={10}
            fill={INK}>{tick(v)}</text>
        </g>
      ))}
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke={INK}
        strokeWidth={1} strokeDasharray="3 3" />
      <text x={sx(0.86)} y={sy(0.90)} fontSize={10} fill={INK}>y = x</text>

      {eqRuns.map((pts, k) => (
        <polyline key={k} points={pts} fill="none" stroke={ACCENT} strokeWidth={2} />
      ))}
      <text x={sx(0.30)} y={sy(0.62)} fontSize={11} fill={ACCENT}>y*(x)</text>

      <line x1={sx(ax)} y1={sy(ay)} x2={sx(bx)} y2={sy(by)} stroke={HOT}
        strokeWidth={2} />
      <text x={sx(0.03)} y={sy(0.06)} fontSize={11} fill={HOT}>
        operating line
      </text>

      {/* the pivot: the feed, always on the diagonal */}
      <circle cx={sx(z)} cy={sy(z)} r={4.5} fill="none" stroke={TEXT}
        strokeWidth={1.6} />
      <text x={sx(z) + 8} y={sy(z) + 14} fontSize={10} fill={TEXT}>
        feed z = {z.toFixed(3)}
      </text>

      {two && (
        <g>
          <line x1={sx(sol.xLiq)} y1={sy(0)} x2={sx(sol.xLiq)} y2={sy(sol.yVap)}
            stroke={TEXT} strokeWidth={0.8} strokeDasharray="2 3" />
          <line x1={sx(0)} y1={sy(sol.yVap)} x2={sx(sol.xLiq)} y2={sy(sol.yVap)}
            stroke={TEXT} strokeWidth={0.8} strokeDasharray="2 3" />
          <circle cx={sx(sol.xLiq)} cy={sy(sol.yVap)} r={5} fill={HOT} />
          <text x={sx(sol.xLiq) + 9} y={sy(sol.yVap) - 7} fontSize={10.5}
            fill={TEXT}>
            x = {sol.xLiq.toFixed(3)}, y = {sol.yVap.toFixed(3)}
          </text>
        </g>
      )}

      <text x={(sx(0) + sx(1)) / 2} y={PH - 12} textAnchor="middle"
        fontSize={11} fill={TEXT}>
        x — liquid mole fraction of {comp}
      </text>
      <text x={16} y={(sy(0) + sy(1)) / 2} fontSize={11} fill={TEXT}
        transform={`rotate(-90 16 ${(sy(0) + sy(1)) / 2})`}
        textAnchor="middle">
        y — vapour mole fraction of {comp}
      </text>
    </svg>
  );
}

// ---- the page ---------------------------------------------------------------

export function FlashOperatingLineTool(): JSX.Element {
  const [z, setZ] = useState(0.40);
  const [vf, setVf] = useState(0.30);
  const [pBar, setPBar] = useState(1.0);

  //  `unit` is declared and CHECKED: the substitution keeps the dict's unit
  //  and replaces only the number, so a Pa value written into an `atm` slot
  //  would read 200000 atm and run happily.  Found on this tool's first test.
  const overrides = useMemo(() => [{
    file: PROPS_DICT, key: "P", value: pBar, occurrence: 1, unit: "bar",
  }], [pBar]);
  const run = useMethodRun(FLASH_WITNESS, overrides, String(pBar), "choupoProps");

  const curve = useMemo(
    () => eqCurveFromTxyCsv(run.result?.csvFiles?.[FLASH_CSV] ?? ""),
    [run.result]);
  const sol = useMemo(
    () => (curve ? flashAtVF(curve, z, vf) : null), [curve, z, vf]);
  const arms = sol ? leverSegments(sol) : null;

  const alerts = run.err ? (
    <Alert color="red" variant="light" title="the engine refused">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {run.err}
      </Text>
    </Alert>
  ) : null;

  const bench = (
    <Stack gap="md">
      <Box>
        <Title order={5}>Turn the vapour fraction and watch it pivot</Title>
        <Text size="sm" mt={4}>
          The <strong>feed</strong> knob slides the pivot along the diagonal.
          The <strong>vapour fraction</strong> knob rotates the line about
          it — vertical at 0, horizontal at 1.  The{" "}
          <strong>pressure</strong> knob is the only one that re-runs the
          engine, because it is the only one that moves the equilibrium
          curve; the other two are geometry on a curve already computed.
          The badges give the flash temperature and this feed's bubble and
          dew points; to reproduce the lead, set z = 0.40, V/F = 0.304 and
          1 bar.
        </Text>
      </Box>

      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" note="z, V/F and P you choose" />
          <KnobField label={`feed z = ${z.toFixed(3)}`}>
            <Slider min={0.02} max={0.98} step={0.01} value={z}
              onChange={setZ} label={null} />
          </KnobField>
          <KnobField label={`vapour fraction V/F = ${vf.toFixed(3)}`}>
            {/*  step 0.001, not 0.01: the check tells the reader to dial the
                 witness's own V/F = 0.30398, and at 0.01 the nearest
                 reachable values are 0.30 and 0.31.  An instruction the
                 control cannot obey is a defect in the control.  */}
            <Slider min={0} max={1} step={0.001} value={vf} onChange={setVf}
              label={null} />
          </KnobField>
          <KnobField label={`pressure = ${pBar.toFixed(2)} bar`}>
            <Slider min={0.2} max={4} step={0.1} value={pBar}
              onChange={setPBar} label={null} />
          </KnobField>
          {run.busy && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c={INK}>re-solving the curve…</Text>
            </Group>
          )}
          {sol && (
            <Stack gap={4}>
              <Badge variant="light" color="orange" tt="none">
                T = {sol.T.toFixed(2)} K
              </Badge>
              <Badge variant="light" color="teal" tt="none">
                bubble {sol.Tbubble.toFixed(1)} · dew {sol.Tdew.toFixed(1)} K
              </Badge>
              {arms && sol.regime === "two-phase" && (
                <Badge variant="light" color="grape" tt="none">
                  lever V/F = {arms.vfFromArms.toFixed(3)}
                </Badge>
              )}
            </Stack>
          )}
        </Stack>

        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["engine", "page"]} note="the T-x-y curve is a choupoProps run in this browser; the operating line and its intersection are this page's geometry on it" />
          {curve && sol && sol.regime === "withheld"
            ? (
              <Alert variant="light" color="red"
                title="The engine withheld part of this curve">
                <Text size="sm">{sol.note}.  Change z or the pressure.</Text>
              </Alert>
            )
            : curve && sol
            ? <Diagram curve={curve} sol={sol} z={z} comp={curve.comp} />
            : (
              <Text size="sm" c={INK}>
                {run.busy ? "solving the equilibrium curve…"
                  : "the equilibrium curve has not arrived yet"}
              </Text>
            )}
        </Box>
      </Box>

      {sol && sol.regime !== "two-phase" && sol.regime !== "withheld" && (
        <Alert variant="light" color="yellow"
          title="At this setting the feed does not split">
          <Text size="sm">
            {sol.regime === "all-liquid"
              ? "Nothing has boiled: the operating line is vertical, the "
                + "liquid is the feed, and there is no vapour to read.  This "
                + "is the bubble point, and it is a limit of the "
                + "construction rather than a failure of it."
              : "Everything has boiled: the line is horizontal, the vapour "
                + "is the feed, and there is no liquid to read.  This is the "
                + "dew point."}
          </Text>
        </Alert>
      )}
    </Stack>
  );

  const check = (
    <Alert variant="light" title="Does the drawing agree with the solver?">
      <OriginMark of="engine" note="the recorded run of flash01_benzene_toluene, quoted" />
      <Text size="sm">
        The corpus carries the same pair flashed by the engine — not by
        this construction — in{" "}
        <code>tutorials/steady/flash/flash01_benzene_toluene</code>: at{" "}
        {ENGINE_CHECK.T_K} K, {ENGINE_CHECK.P_bar} bar and z ={" "}
        {ENGINE_CHECK.z}, Rachford-Rice returns{" "}
        <strong>V/F = {ENGINE_CHECK.VF.toFixed(5)}</strong>.
      </Text>
      <Text size="sm" mt={6}>
        Set the knobs to that feed and vapour fraction and the intersection
        should land at that temperature.  Any gap is the price of reading a
        curve sampled at 51 points with straight lines between them — which
        is a property of the drawing, not of the physics, and is the
        honest thing this page can show you about its own method.
      </Text>
    </Alert>
  );

  const next = (
    <Box>
      <Title order={5}>Why this comes first</Title>
      <Text size="sm" mt={4}>
        Look at what you just did: put one balance line on one equilibrium
        curve and read the intersection.  <strong>McCabe-Thiele is that
        step repeated down a column</strong> — a staircase between the
        same two curves, with the operating line replaced by one per
        section.  Kremser is the same idea on absorption axes;
        Hunter-Nash on a ternary triangle; the Rayleigh still is the same
        balance integrated in time.
      </Text>
      <Text size="xs" c={TEXT} mt={6}>
        Runs tutorials/{FLASH_WITNESS} in your browser.  The equilibrium
        curve is the engine’s; the operating line, the intersection and the
        lever rule are geometry on it, computed in{" "}
        <code>case/binaryFlash.ts</code> and nowhere else.
      </Text>
    </Box>
  );

  const doc: LessonDoc = {
    title: "The flash, and the line that solves it",
    lead: `The question. ${FLASH_LEAD.question}  The one idea. ${FLASH_LEAD.idea}  One number. ${FLASH_LEAD.number}`,
    question: "A drum heats a liquid mixture until part of it boils and "
      + "sends the vapour and the liquid away as two products.  "
      + "Boil too little and you have made almost no vapour; boil too much "
      + "and the vapour is hardly richer than the feed.  One expects the "
      + "vapour to carry the feed's composition; it does not, and how far "
      + "it differs depends on how much has boiled.  So what do the two "
      + "products contain, and how much of each is there?",
    steps: FLASH_STEPS, quiz: FLASH_QUIZ, limits: FLASH_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }, { kind: "step", n: 2 }],
      try: [{ kind: "step", n: 3 }, { kind: "bench", node: bench }],
      see: [
        { kind: "step", n: 4 },
        { kind: "bench", node: check },
        { kind: "bench", node: next },
      ],
      why: [],
    },
  };
  return <LessonDocument tool="flash-operating-line" doc={doc} alerts={alerts} />;
}

export default FlashOperatingLineTool;

export { FLASH_LEAD, FLASH_LIMITS, FLASH_QUIZ, FLASH_STEPS };
