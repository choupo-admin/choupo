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
  FlashOperatingLineTool -- the chapter "Equilibrium flash" (a handbook
  chapter, docs/design/c535-handbook-chapter.md).

  The engine computes the equilibrium curve (a propertyScan1D of T_bubble and
  y_eq over x); `case/binaryFlash.ts` does the graphical construction on those
  rows: interpolation, inversion, the lever rule, the operating line.  A
  binary flash at a fixed P has a fixed curve, so the composition and
  vapour-fraction controls redraw the line, while the pressure control re-runs
  the engine because it moves the curve.  No thermodynamic property is
  evaluated in this file: the K-values of the examples are ratios of the
  engine's own x and y.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { Alert, Badge, Box, Group, Loader, Slider, Stack, Table, Text, Title }
  from "@mantine/core";

import {
  eqCurveFromTxyCsv, flashAtT, flashAtVF, invertMonotone, leverSegments, operatingLine, yStar,
  type EqCurve, type FlashSolution,
} from "../../case/binaryFlash.js";
import {
  FLASH_LIMITS, FLASH_OPENING, FLASH_QUIZ, FLASH_STEPS,
} from "./flashOperatingLineLesson.js";
import { useMethodRun } from "../../case/methodRun.js";
import { KnobField } from "./knobPanel.js";
import { OriginMark, type EngineRun } from "./origin.js";

const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-primary-color-filled)";
const HOT = "#e8590c";

/** The bundled case whose ONLY job is to publish the equilibrium curve. */
export const FLASH_WITNESS = "props/molecular/flash01_operating_line";
export const FLASH_CSV = "txy.csv";
const PROPS_DICT = "system/propsDict";

/** The engine's own answer for this pair, from a different case that flashes
 *  it (steady/flash/flash01_benzene_toluene at 370 K, 1 bar, z = 0.40): the
 *  recorded value the construction of Example 4 is set beside. */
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
      <text x={sx(0.90)} y={sy(0.86)} fontSize={10} fill={INK}>y = x</text>

      {eqRuns.map((pts, k) => (
        <polyline key={k} points={pts} fill="none" stroke={ACCENT} strokeWidth={2} />
      ))}
      <text x={sx(0.70)} y={sy(0.93)} textAnchor="end" fontSize={11} fill={ACCENT}>y*(x)</text>

      <line x1={sx(ax)} y1={sy(ay)} x2={sx(bx)} y2={sy(by)} stroke={HOT}
        strokeWidth={2} />
      <text x={sx(1) - 6} y={sy(0.03)} textAnchor="end" fontSize={11} fill={HOT}>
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

const fx = (v: number | null | undefined, d: number): string =>
  (v !== null && v !== undefined && Number.isFinite(v) ? v.toFixed(d) : "…");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

export function FlashOperatingLineTool(): JSX.Element {
  const [z, setZ] = useState(0.40);
  const [vf, setVf] = useState(0.30);
  const [pBar, setPBar] = useState(1.0);

  //  `unit` is declared and CHECKED: the substitution keeps the dict's unit
  //  and replaces only the number, so a Pa value written into a `bar` slot
  //  is refused rather than run.
  const overrides = useMemo(() => [{
    file: PROPS_DICT, key: "P", value: pBar, occurrence: 1, unit: "bar",
  }], [pBar]);
  const run = useMethodRun(FLASH_WITNESS, overrides, String(pBar), "choupoProps");
  const live: EngineRun = { mode: "live", case: FLASH_WITNESS, busy: run.busy, runKey: String(pBar) };

  const curve = useMemo(
    () => eqCurveFromTxyCsv(run.result?.csvFiles?.[FLASH_CSV] ?? ""),
    [run.result]);
  const sol = useMemo(
    () => (curve ? flashAtVF(curve, z, vf) : null), [curve, z, vf]);
  const arms = sol ? leverSegments(sol) : null;
  const two = sol !== null && sol.regime === "two-phase";

  const alerts = run.err ? (
    <Alert color="red" variant="light" title="The engine refused the run">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {run.err}
      </Text>
    </Alert>
  ) : null;

  // ---- the diagram and its controls: first on the page -----------------------
  const diagramBench = (
    <Stack gap="xs" data-card="flash-diagram">
      <Text size="xs" c={INK}>
        Benzene and toluene at {pBar.toFixed(2)} bar; x and y are mole fractions of benzene (mol/mol).  The
        pressure control re-runs the engine; the feed and vapour-fraction controls redraw the operating line.
      </Text>
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={10}>
          <OriginMark of="assumption" set={["feed composition z", "vapour fraction V/F", "pressure"]} />
          <KnobField label={`feed z = ${z.toFixed(3)}`}>
            <Slider min={0.02} max={0.98} step={0.01} value={z}
              onChange={setZ} label={null} />
          </KnobField>
          <KnobField label={`vapour fraction V/F = ${vf.toFixed(3)}`}>
            {/*  step 0.001: Example 4 quotes the engine's V/F = 0.30398, and at
                 a step of 0.01 the nearest reachable values are 0.30 and 0.31.  */}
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
              <Text size="xs" c={INK}>computing the equilibrium curve…</Text>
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
              {arms && two && (
                <Badge variant="light" color="grape" tt="none">
                  lever V/F = {arms.vfFromArms.toFixed(3)}
                </Badge>
              )}
            </Stack>
          )}
        </Stack>

        <Box style={{ minWidth: 0 }}>
          <OriginMark of={["engine", "page"]} run={live}
            arithmetic="operating line y = −((1−ψ)/ψ)·x + z/ψ; its intersection with the curve by linear interpolation between rows"
            note="the equilibrium curve is the engine's scan; the operating line and its intersection are the page's geometry on it" />
          {curve && sol && sol.regime === "withheld"
            ? (
              <Alert variant="light" color="red"
                title="The engine withheld part of this curve">
                <Text size="sm">{sol.note}.  Another feed composition or pressure is needed.</Text>
              </Alert>
            )
            : curve && sol
            ? <Diagram curve={curve} sol={sol} z={z} comp={curve.comp} />
            : (
              <Text size="sm" c={INK}>
                {run.busy ? "computing the equilibrium curve…"
                  : "the equilibrium curve has yet to arrive"}
              </Text>
            )}
        </Box>
      </Box>

      {sol && sol.regime !== "two-phase" && sol.regime !== "withheld" && (
        <Alert variant="light" color="yellow" title="Single phase at this setting">
          <Text size="sm">
            {sol.regime === "all-liquid"
              ? "Vapour fraction 0: the operating line is vertical, the liquid has the feed composition, "
                + "and the temperature is the bubble point of the feed."
              : "Vapour fraction 1: the operating line is horizontal, the vapour has the feed composition, "
                + "and the temperature is the dew point of the feed."}
          </Text>
        </Alert>
      )}
    </Stack>
  );

  // ---- Example 1: the operating line and its intersection ---------------------
  const line = operatingLine(z, vf);
  const exampleLine = (
    <Example n={1} title="Operating line and its intersection">
      <OriginMark of={["engine", "assumption"]} run={live} set={["z", "V/F", "pressure"]} />
      <OriginMark of="page" arithmetic="slope = −(1−ψ)/ψ; intercept = z/ψ; intersection with y*(x) on the linearly interpolated rows" />
      {sol && two && !line.vertical ? (
        <Text size="sm" data-example-line="">
          Feed z = {z.toFixed(3)}, vapour fraction ψ = {vf.toFixed(3)}, pressure {pBar.toFixed(2)} bar.  Slope
          −(1 − ψ)/ψ = {fx(line.m, 3)}; intercept z/ψ = {fx(line.b, 3)}.  The line y = {fx(line.m, 3)} x
          + {fx(line.b, 3)} meets the engine's equilibrium curve at x = {fx(sol.xLiq, 4)}, y = {fx(sol.yVap, 4)}.
          The bubble temperature of that liquid, read on the same rows, is the flash temperature:
          T = {fx(sol.T, 2)} K.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          The example is evaluated for a two-phase setting, 0 &lt; V/F &lt; 1, once the equilibrium curve is in hand.
        </Text>
      )}
    </Example>
  );

  // ---- Example 2: the lever rule ----------------------------------------------
  const exampleLever = (
    <Example n={2} title="Vapour fraction by the lever rule">
      <OriginMark of={["engine", "assumption"]} run={live} set={["z", "V/F", "pressure"]} />
      <OriginMark of="page" arithmetic="ψ = (z − x)/(y − x); L/V = (y − z)/(z − x)" />
      {sol && two ? (
        <Text size="sm" data-example-lever="">
          With x = {fx(sol.xLiq, 4)} and y = {fx(sol.yVap, 4)} from Example 1, the arms are
          z − x = {fx(z - sol.xLiq, 4)} and y − z = {fx(sol.yVap - z, 4)}.  Then
          ψ = {fx(z - sol.xLiq, 4)} / {fx(sol.yVap - sol.xLiq, 4)} = {fx(arms?.vfFromArms, 3)}, the value set,
          and L/V = {fx(sol.yVap - z, 4)} / {fx(z - sol.xLiq, 4)} = {fx((sol.yVap - z) / (z - sol.xLiq), 3)},
          the negative of the slope of the operating line.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          The lever rule is evaluated for a two-phase setting, 0 &lt; V/F &lt; 1.
        </Text>
      )}
    </Example>
  );

  // ---- Example 3: K-values and relative volatility ----------------------------
  const K1 = sol && two ? sol.yVap / sol.xLiq : null;
  const K2 = sol && two ? (1 - sol.yVap) / (1 - sol.xLiq) : null;
  const alphaAt = (i: number): number | null => {
    if (!curve) return null;
    const x = curve.x[i], y = curve.yEq[i];
    if (x === undefined || y === undefined || !(x > 0 && x < 1 && y > 0 && y < 1)) return null;
    return (y / x) / ((1 - y) / (1 - x));
  };
  const nRows = curve?.x.length ?? 0;
  const alphaLo = alphaAt(1), alphaHi = alphaAt(nRows - 2);
  const exampleK = (
    <Example n={3} title="K-values and relative volatility at the flash">
      <OriginMark of={["engine", "assumption"]} run={live} set={["z", "V/F", "pressure"]} />
      <OriginMark of="page" arithmetic="K₁ = y/x; K₂ = (1 − y)/(1 − x); α = K₁/K₂"
        note="the K-values are ratios of the engine's equilibrium compositions; the page evaluates no vapour pressure" />
      {K1 !== null && K2 !== null && sol ? (
        <>
          <Text size="sm" data-example-k="">
            At the intersection of Example 1, T = {fx(sol.T, 2)} K and {pBar.toFixed(2)} bar:
            K₁ = {fx(sol.yVap, 4)} / {fx(sol.xLiq, 4)} = {fx(K1, 3)} for benzene and
            K₂ = {fx(1 - sol.yVap, 4)} / {fx(1 - sol.xLiq, 4)} = {fx(K2, 3)} for toluene;
            α = {fx(K1 / K2, 3)}.  One K-value is above 1 and the other below, the condition for two phases.
          </Text>
          {curve && (
            <Text size="sm">
              Along the engine's curve the pure-component boiling temperatures at this pressure are
              {" "}{fx(curve.Tbub[nRows - 1], 1)} K for benzene and {fx(curve.Tbub[0], 1)} K for toluene, and the
              relative volatility runs from {fx(alphaLo, 2)} at x = {fx(curve.x[1], 2)} to {fx(alphaHi, 2)} at
              x = {fx(curve.x[nRows - 2], 2)}.
            </Text>
          )}
        </>
      ) : (
        <Text size="sm" c="dimmed">
          The K-values are evaluated for a two-phase setting, 0 &lt; V/F &lt; 1.
        </Text>
      )}
    </Example>
  );

  // ---- Example 4: Rachford-Rice, by hand and by the engine --------------------
  const a = K1 !== null ? K1 - 1 : null, b = K2 !== null ? K2 - 1 : null;
  const psiRR = a !== null && b !== null && a * b !== 0 ? -(z * a + (1 - z) * b) / (a * b) : null;
  const atOneBar = Math.abs(pBar - ENGINE_CHECK.P_bar) < 1e-9;
  const atT = curve && atOneBar ? flashAtT(curve, ENGINE_CHECK.z, ENGINE_CHECK.T_K) : null;
  const exampleRR = (
    <Example n={4} title="Rachford-Rice equation for the binary, and the engine's flash">
      <OriginMark of={["engine", "assumption"]} run={live} set={["z", "V/F", "pressure"]} />
      <OriginMark of="page" arithmetic="ψ = −[z₁(K₁ − 1) + z₂(K₂ − 1)] / [(K₁ − 1)(K₂ − 1)]" />
      {psiRR !== null && a !== null && b !== null ? (
        <Text size="sm" data-example-rr="">
          With the K-values of Example 3, K₁ − 1 = {fx(a, 4)} and K₂ − 1 = {fx(b, 4)}:
          ψ = −({z.toFixed(3)} × {fx(a, 4)} + {(1 - z).toFixed(3)} × {fx(b, 4)}) / ({fx(a, 4)} × {fx(b, 4)})
          = {fx(psiRR, 3)}, the vapour fraction set.  The agreement is an identity: these K-values were
          read at the intersection that the balance fixed.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          The closed form is evaluated for a two-phase setting, 0 &lt; V/F &lt; 1.
        </Text>
      )}
      <OriginMark of="engine" note="the recorded run of flash01_benzene_toluene, quoted" />
      <Text size="sm">
        An independent value is the engine's isothermal flash of the same pair, case{" "}
        <code>steady/flash/flash01_benzene_toluene</code>: at {ENGINE_CHECK.T_K} K, {ENGINE_CHECK.P_bar} bar
        and z = {ENGINE_CHECK.z} the Rachford-Rice solution is{" "}
        <strong>V/F = {ENGINE_CHECK.VF.toFixed(5)}</strong>.
      </Text>
      {atT && atT.regime === "two-phase" ? (
        <Text size="sm" data-example-engine-check="">
          The construction at the same temperature, on the curve of this page, gives x = {fx(atT.xLiq, 4)},
          y = {fx(atT.yVap, 4)} and V/F = {fx(atT.VF, 4)}, a difference
          of {fx(Math.abs(atT.VF - ENGINE_CHECK.VF), 4)} from the engine's flash.  The difference is the
          linear interpolation between 51 rows; it is a property of the drawing.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">
          The construction is set beside this value when the pressure control is at {ENGINE_CHECK.P_bar.toFixed(2)} bar.
        </Text>
      )}
    </Example>
  );

  // ---- Example 5: bubble and dew points of the feed ---------------------------
  const yFirst = curve ? yStar(curve, z) : null;
  const xLast = curve ? invertMonotone(curve.x, curve.yEq, z) : null;
  const exampleEnvelope = (
    <Example n={5} title="Bubble and dew points of the feed">
      <OriginMark of={["engine", "assumption"]} run={live} set={["z", "pressure"]} />
      <OriginMark of="page" arithmetic="T_bubble(z) and y*(z) by interpolation of the rows; the dew point as T_bubble of the liquid with y*(x) = z" />
      {sol && sol.regime !== "withheld" ? (
        <Table.ScrollContainer minWidth={420}>
          <Table withTableBorder withColumnBorders fz="xs" data-example-envelope="">
            <Table.Thead><Table.Tr>
              <Table.Th>state of the feed, z = {z.toFixed(3)}</Table.Th><Table.Th>T, K</Table.Th>
              <Table.Th>liquid x</Table.Th><Table.Th>vapour y</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr>
                <Table.Td>bubble point, V/F = 0</Table.Td><Table.Td>{fx(sol.Tbubble, 2)}</Table.Td>
                <Table.Td>{z.toFixed(4)}</Table.Td><Table.Td>{fx(yFirst, 4)}</Table.Td>
              </Table.Tr>
              <Table.Tr>
                <Table.Td>dew point, V/F = 1</Table.Td><Table.Td>{fx(sol.Tdew, 2)}</Table.Td>
                <Table.Td>{fx(xLast, 4)}</Table.Td><Table.Td>{z.toFixed(4)}</Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      ) : (
        <Text size="sm" c="dimmed">
          The two temperatures are read once the equilibrium curve is in hand.
        </Text>
      )}
      {sol && sol.regime !== "withheld" && (
        <Text size="sm">
          The feed is two-phase over {fx(sol.Tdew - sol.Tbubble, 2)} K at {pBar.toFixed(2)} bar.  The first
          bubble has the composition y*(z); the last drop is the liquid whose equilibrium vapour is the feed.
        </Text>
      )}
      <Text size="xs" c={TEXT}>
        Case <code>{FLASH_WITNESS}</code>, run in the browser.  The construction is computed
        in <code>case/binaryFlash.ts</code>.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it -------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: FLASH_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The diagram stands before its own text: its top is on the first screen.
    { id: "diagram", title: FLASH_STEPS[0]!.title, pieces: [bench(diagramBench), { kind: "step", n: 1 }] },
    section("operating-line", 2, bench(exampleLine)),
    section("vapour-fraction", 3, bench(exampleLever)),
    section("k-values", 4, bench(exampleK)),
    section("rachford-rice", 5, bench(exampleRR)),
    section("bubble-dew", 6, bench(exampleEnvelope)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Equilibrium flash",
    question: FLASH_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Benzene and toluene at {pBar.toFixed(2)} bar, z = {z.toFixed(2)}, V/F = {vf.toFixed(3)}:
          x = {fx(two ? sol?.xLiq : null, 3)}, y = {fx(two ? sol?.yVap : null, 3)}, T = {fx(sol?.T, 1)} K.
        </Text>
        <OriginMark of={["engine", "page"]} run={live} />
      </Group>
    ),
    steps: FLASH_STEPS, quiz: FLASH_QUIZ, limits: FLASH_LIMITS,
    blocks,
  };
  return <LessonDocument tool="flash-operating-line" doc={doc} alerts={alerts} />;
}

export default FlashOperatingLineTool;

export { FLASH_LIMITS, FLASH_OPENING, FLASH_QUIZ, FLASH_STEPS };
