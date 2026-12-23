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
  BundTool -- "Secondary containment: designing a bund" (DEV.md 4c C136,
  commissioned by Vitor 2026-10-21), on the "Process safety" shelf beside
  the pool-fire and overpressure pages, in the handbook form (C535).

  One chapter, one section per quantity (geometric, displaced, net and
  useful capacity, rain, the rule, the level, the scenarios, the wall), each
  with a worked example at the controls of the first section's figure.

  NO ENGINE RUN.  The arithmetic is bund.ts, whose engine half is
  BundArithmetic.H's twin and is held to it by check_bund_arithmetic; the
  page is self-contained in the browser and edits no case.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Box, SegmentedControl, Slider, Stack, Switch, Table, Text, Title,
} from "@mantine/core";

import { guideUrl, openGuide } from "../../help/guideLinks.js";
import { DESIGN_GUIDE_CONTAINMENT } from "../../case/layoutTables.js";
import { BundSection, LevelChart, type SectionState } from "./bundDrawings.js";
import {
  CLOSING_REFLECTION, DRAIN_CD, EXERCISE_BUND, EXERCISE_RAIN_M, EXERCISE_TANKS, RULES,
  bundForWall, designCheck, displacedStanding, floorAt, footprint, freeVolume, levelOf, problems,
  scenarioDefaults, shellHeight, simulate, tankBody, tankPositions, wallClearances,
  wallForEngineRule, wallLoad,
  type Basis, type Bund, type CapacityRule, type ScenarioInput, type Tank,
} from "./bund.js";
import {
  BUND_LIMITS, BUND_OPENING, BUND_QUIZ, BUND_SOURCES, BUND_STEPS, RULE_IS_AN_EXAMPLE,
} from "./bundLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { KnobField, KnobNumber, PanelNote } from "./knobPanel.js";
import { Tex } from "./lessonStep.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type OriginKind } from "./origin.js";

export const BUND_TITLE = "Secondary containment: designing a bund";

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, 100%), 1fr))",
} as const;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

/** A worked example, headed "Example n", standing where its quantity is defined; the mark says whose
 *  arithmetic its numbers are. */
function Example({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[]; originNote: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={8}>{children}</Stack>
    </Box>
  );
}

const ruleOf = (id: string): CapacityRule => RULES.find((r) => r.id === id) ?? RULES[0]!;

function Verdict({ ok }: { ok: boolean }): JSX.Element {
  return <Text span fw={700} c={ok ? "teal" : "red"}>{ok ? "adequate" : "short"}</Text>;
}

function BundKnobs({ bund, onBund, slope = true }: {
  bund: Bund; onBund: (b: Bund) => void; slope?: boolean;
}): JSX.Element {
  return (
    <Box style={KNOB_GRID}>
      <KnobNumber label="length L [m]" value={bund.L} min={1} max={60} step={0.5} decimals={2}
        onChange={(v) => onBund({ ...bund, L: v })} />
      <KnobNumber label="width W [m]" value={bund.W} min={1} max={60} step={0.5} decimals={2}
        onChange={(v) => onBund({ ...bund, W: v })} />
      <KnobNumber label="wall height h_w at the sump [m]" value={bund.wall} min={0.05} max={5}
        step={0.05} decimals={3} onChange={(v) => onBund({ ...bund, wall: v })} />
      <KnobNumber label="freeboard f [m]" value={bund.freeboard} min={0} max={1} step={0.05}
        decimals={3} onChange={(v) => onBund({ ...bund, freeboard: v })} />
      {slope && (
        <KnobNumber label="floor slope s to the sump [m/m]" value={bund.slope} min={0} max={0.05}
          step={0.005} decimals={4} onChange={(v) => onBund({ ...bund, slope: v })} />
      )}
    </Box>
  );
}

function RuleSelect({ value, onChange }: { value: string; onChange: (id: string) => void }): JSX.Element {
  return (
    <KnobField label="capacity rule (an example)">
      <SegmentedControl size="xs" fullWidth value={value}
        data={RULES.map((r) => ({ value: r.id, label: r.id === "110-25" ? "110 % / 25 %" : "100 % of the largest" }))}
        onChange={onChange} />
    </KnobField>
  );
}

interface Design {
  bund: Bund; onBund: (b: Bund) => void; ruleId: string; onRule: (id: string) => void;
  basis: Basis; onBasis: (b: Basis) => void; rain: number; onRain: (d: number) => void;
}

// ---- The figure and its controls: the bund of the exercise's three tanks -------------

/** The largest tank, ruptured full, in the declared bund: the section the figure draws. */
function DesignFigure({ bund, rain }: { bund: Bund; rain: number }): JSX.Element {
  const tanks = EXERCISE_TANKS;
  const bad = problems(bund, tanks);
  if (bad.length > 0) {
    return (
      <Alert color="red" variant="light" title="Bund that cannot be built as drawn">
        {bad.map((p) => <Text key={p} size="xs">{p}</Text>)}
      </Alert>
    );
  }
  const largest = tanks.reduce((a, t) => (t.capacity > a.capacity ? t : a));
  const k = tanks.findIndex((t) => t.id === largest.id);
  const intact = tanks.map((_, i) => i !== k);
  const spilled = largest.capacity * largest.fill + rain * bund.L * bund.W;
  const r = levelOf(bund, tanks, intact, spilled);
  const xs = tankPositions(bund, tanks);
  const inside = tanks.map((t, i) => (i === k ? r.level
    : floorAt(bund, xs[i]!) + t.plinth + t.capacity * t.fill / footprint(t)));
  return (
    <Box data-testid="bund-figure">
      <OriginMark of={["page", "assumption"]} note="the section is drawn from this chapter's arithmetic for the three tanks of Example 9, the largest ruptured full; the bund and the rain are inputs" />
      <BundSection bund={bund} tanks={tanks} state={{
        level: r.level, inside, intact, overtopped: r.overtop, drainOpen: false, drained: 0,
        title: `${largest.id} ruptured full, level ${fx(r.level, 3)} m`,
      }} />
    </Box>
  );
}

function DesignControls({ bund, onBund, ruleId, onRule, basis, onBasis, rain, onRain }: Design): JSX.Element {
  return (
    <Box data-testid="bund-design">
      <Box style={KNOB_GRID}>
        <RuleSelect value={ruleId} onChange={onRule} />
        <KnobField label="volume a tank counts">
          <SegmentedControl size="xs" fullWidth value={basis}
            data={[{ value: "capacity", label: "its capacity" }, { value: "held", label: "what it holds" }]}
            onChange={(v) => onBasis(v as Basis)} />
        </KnobField>
        <KnobNumber label="rain the bund must hold, d [mm]" value={rain * 1000} min={0} max={300}
          step={10} decimals={0} onChange={(v) => onRain(v / 1000)} />
      </Box>
      <Box mt={8}><BundKnobs bund={bund} onBund={onBund} /></Box>
      <PanelNote>
        The tanks are those of Example 9 (20, 15 and 10 m3; D = 2.6, 2.4 and 2.0 m), full, standing on the
        floor in one row, evenly spaced.  The rows marked as Choupo&apos;s in the examples are what its layout
        check computes for this bund (BundArithmetic.H): a flat floor, every footprint deducted at the wall
        top.  The slope, the freeboard and the useful capacity belong to this chapter&apos;s arithmetic.
      </PanelNote>
    </Box>
  );
}

const BAD = (bad: readonly string[]): JSX.Element => (
  <Alert color="red" variant="light" title="Bund that cannot be built as drawn">
    {bad.map((p) => <Text key={p} size="xs">{p}</Text>)}
  </Alert>
);

function Example1({ d: { bund, ruleId, basis, rain } }: { d: Design }): JSX.Element {
  const bad = problems(bund, EXERCISE_TANKS);
  const d = designCheck(bund, EXERCISE_TANKS, ruleOf(ruleId), basis, rain);
  return (
    <Example n={1} title="Geometric capacity of the declared bund" origin={["page", "assumption"]}
      originNote="this chapter's arithmetic at the controls above; the engine's gross volume is the flat-floor row">
      {bad.length > 0 ? BAD(bad) : (
        <>
          <Text size="sm">
            The floor is {fx(bund.L, 2)} m by {fx(bund.W, 2)} m, so <Tex mode="inline" src={"A = L W"} /> = {fx(d.area, 2)} m2.
            The flat-floor formula gives <Tex mode="inline" src={"V_\\mathrm{geo} = A\\,h_\\mathrm{w}"} /> = {fx(d.gross, 3)} m3
            (Choupo&apos;s gross volume).  {bund.slope > 0
              ? `A floor rising ${fx(bund.slope * bund.L, 3)} m from the sump takes ${fx(d.gross - d.geometric, 3)} m3 of it, which leaves ${fx(d.geometric, 3)} m3.`
              : "The floor is flat, and the two forms are the same."}
          </Text>
        </>
      )}
    </Example>
  );
}

function Example2({ d: { bund } }: { d: Design }): JSX.Element {
  const tanks = EXERCISE_TANKS;
  const bad = problems(bund, tanks);
  const xs = tankPositions(bund, tanks);
  const flat: Bund = { ...bund, slope: 0 };
  const rows = tanks.map((t, i) => {
    const body = tankBody(flat, t, xs[i]!);
    return { t, H: shellHeight(t), v: displacedStanding(t.D, body.z, body.H, bund.wall) };
  });
  const sum = rows.reduce((a, r) => a + r.v, 0);
  return (
    <Example n={2} title="Volume displaced by the three tanks" origin={["page", "assumption"]}
      originNote="displacedStanding of this chapter, the twin of the engine's function, at the declared wall height">
      {bad.length > 0 ? BAD(bad) : (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>tank</Table.Th><Table.Th>D [m]</Table.Th><Table.Th>shell height H [m]</Table.Th><Table.Th>footprint [m2]</Table.Th><Table.Th>displaced at the wall top [m3]</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.t.id}><Table.Td>{r.t.id}</Table.Td><Table.Td>{fx(r.t.D, 2)}</Table.Td><Table.Td>{fx(r.H, 3)}</Table.Td><Table.Td>{fx(footprint(r.t), 3)}</Table.Td><Table.Td>{fx(r.v, 3)}</Table.Td></Table.Tr>
              ))}
              <Table.Tr><Table.Td><b>sum</b></Table.Td><Table.Td /><Table.Td /><Table.Td /><Table.Td><b>{fx(sum, 3)}</b></Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm">
            Each tank displaces its footprint times the smaller of the wall height, {fx(bund.wall, 3)} m, and its own height.
          </Text>
        </>
      )}
    </Example>
  );
}

function Example3({ d: { bund, ruleId, basis, rain } }: { d: Design }): JSX.Element {
  const tanks = EXERCISE_TANKS;
  const bad = problems(bund, tanks);
  const d = useMemo(() => designCheck(bund, tanks, ruleOf(ruleId), basis, rain),
    [bund, tanks, ruleId, basis, rain]);
  return (
    <Example n={3} title="Net volume and useful capacity against the rule" origin={["page", "reference", "assumption"]}
      originNote="this chapter's arithmetic; the rows marked Choupo's reproduce the engine's BundArithmetic.H, which is not run here; the rule is the cited guidance">
      {bad.length > 0 ? BAD(bad) : (
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value [m3]</Table.Th><Table.Th>how</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>geometric capacity, flat floor</Table.Td><Table.Td>{fx(d.gross, 3)}</Table.Td><Table.Td><Tex mode="inline" src={"A\\,h_\\mathrm{w}"} /></Table.Td></Table.Tr>
            <Table.Tr><Table.Td>displaced by every tank below the wall top</Table.Td><Table.Td>{fx(d.displacedAll, 3)}</Table.Td><Table.Td>Example 2</Table.Td></Table.Tr>
            <Table.Tr><Table.Td><b>net volume (Choupo&apos;s layout check)</b></Table.Td><Table.Td><b>{fx(d.net, 3)}</b></Table.Td><Table.Td>gross less displaced, flat floor, no freeboard</Table.Td></Table.Tr>
            <Table.Tr><Table.Td><b>required (Choupo&apos;s layout check)</b></Table.Td><Table.Td><b>{fx(d.required, 3)}</b></Table.Td><Table.Td>governing term plus rain (Example 5): <Verdict ok={d.engineAdequate} /> by {fx(d.net - d.required, 3)} m3</Table.Td></Table.Tr>
            <Table.Tr><Table.Td><b>useful capacity, {d.failing} failing</b></Table.Td><Table.Td><b>{fx(d.useful, 3)}</b></Table.Td><Table.Td>free volume to <Tex mode="inline" src={"h_\\mathrm{w} - f"} />, the other tanks deducted, less the rain: <Verdict ok={d.usefulAdequate} /> against {fx(d.rule.governingVolume, 3)} by {fx(d.useful - d.rule.governingVolume, 3)} m3</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>safe-side margin of the engine&apos;s net volume</Table.Td><Table.Td>{fx(d.engineCredit, 3)}</Table.Td><Table.Td>{d.failing}&apos;s footprint times <Tex mode="inline" src={"\\min(h_\\mathrm{w}, \\text{its height})"} />: deducted by the net volume, free in the useful capacity</Table.Td></Table.Tr>
          </Table.Tbody>
        </PanTable>
      )}
    </Example>
  );
}

function Example4({ d: { bund, ruleId, basis, rain } }: { d: Design }): JSX.Element {
  const bad = problems(bund, EXERCISE_TANKS);
  const d = designCheck(bund, EXERCISE_TANKS, ruleOf(ruleId), basis, rain);
  return (
    <Example n={4} title="Rain standing in the bund" origin={["page", "assumption"]}
      originNote="depth times area, as the engine's depthAllowance; the depth is an input">
      {bad.length > 0 ? BAD(bad) : (
        <Text size="sm">
          A depth of {fx(rain * 1000, 0)} mm over {fx(d.area, 1)} m2 is{" "}
          <Tex mode="inline" src={"V_\\mathrm{rain} = d\\,A"} /> = {fx(d.rain, 3)} m3.  The useful capacity of Example 3 is
          already less this volume; the required volume of Example 5 adds it.
        </Text>
      )}
    </Example>
  );
}

function Example5({ d: { bund, ruleId, basis, rain } }: { d: Design }): JSX.Element {
  const bad = problems(bund, EXERCISE_TANKS);
  const d = designCheck(bund, EXERCISE_TANKS, ruleOf(ruleId), basis, rain);
  return (
    <Example n={5} title="Required volume from the capacity rule" origin={["page", "reference", "assumption"]}
      originNote="the rule is cited guidance used as an example; each term is computed as the engine's termVolume and requiredVolume">
      {bad.length > 0 ? BAD(bad) : (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>term</Table.Th><Table.Th>value [m3]</Table.Th><Table.Th>of</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {d.rule.terms.map((t) => (
                <Table.Tr key={`${t.fraction}${t.of}`}><Table.Td>{fx(t.fraction * 100, 0)} % of the {t.of}</Table.Td><Table.Td>{fx(t.volume, 3)}</Table.Td><Table.Td>{t.of === "largest" ? `largest ${fx(d.rule.largest, 2)}` : `total ${fx(d.rule.total, 2)}`} m3{t.of === d.rule.governing && t.volume === d.rule.governingVolume ? ", governs" : ""}</Table.Td></Table.Tr>
              ))}
              <Table.Tr><Table.Td>rain, d A</Table.Td><Table.Td>{fx(d.rain, 3)}</Table.Td><Table.Td>{fx(rain * 1000, 0)} mm over {fx(d.area, 1)} m2</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><b>required</b></Table.Td><Table.Td><b>{fx(d.required, 3)}</b></Table.Td><Table.Td>governing term plus rain</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <PanelNote>{RULE_IS_AN_EXAMPLE}</PanelNote>
        </>
      )}
    </Example>
  );
}

function Example6({ d: { bund, ruleId, basis, rain } }: { d: Design }): JSX.Element {
  const tanks = EXERCISE_TANKS;
  const bad = problems(bund, tanks);
  const d = designCheck(bund, tanks, ruleOf(ruleId), basis, rain);
  const largest = tanks.reduce((a, t) => (t.capacity > a.capacity ? t : a));
  const k = tanks.findIndex((t) => t.id === largest.id);
  const intact = tanks.map((_, i) => i !== k);
  const spilled = largest.capacity * largest.fill + d.rain;
  const r = levelOf(bund, tanks, intact, spilled);
  return (
    <Example n={6} title="Level reached by the rupture of the largest tank" origin={["page", "assumption"]}
      originNote="levelOf of this chapter, a bisection on the free volume, at the declared bund and rain">
      {bad.length > 0 ? BAD(bad) : (
        <Text size="sm">
          {largest.id} holds {fx(largest.capacity * largest.fill, 2)} m3 and the rain is {fx(d.rain, 3)} m3, so {fx(spilled, 3)} m3 enter the
          pool with {largest.id}&apos;s footprint free.  {r.overtop > 1e-9
            ? `The free volume at the wall top is exceeded: the level is the wall top, ${fx(bund.wall, 3)} m, and ${fx(r.overtop, 3)} m3 go over the wall.`
            : `The pool stands ${fx(r.level, 3)} m above the sump, ${fx((bund.wall - r.level) * 100, 1)} cm under the wall top.`}
        </Text>
      )}
    </Example>
  );
}

// ---- Example 7: the four scenarios ----

// ---- Bench 2: the four scenarios --------------------------------------------------

type ScenarioId = "A" | "B" | "C" | "D";

const SCENARIO_LABEL: Record<ScenarioId, string> = {
  A: "A · rupture", B: "B · leak", C: "C · rain first", D: "D · drain open",
};

function scenarioInput(id: ScenarioId, bund: Bund, tanks: readonly Tank[], tank: string,
  knobs: { qStart: number; qEnd: number; stopAt: number | null; rain: number; dDrain: number; hours: number }): ScenarioInput {
  const s = scenarioDefaults(bund, tanks, tank);
  s.duration = knobs.hours;
  s.dt = Math.max(1, knobs.hours * 3600 / 4000);
  if (id === "B" || id === "D") {
    s.kind = "leak"; s.qStart = knobs.qStart; s.qEnd = knobs.qEnd; s.leakEnd = knobs.hours;
    s.stopAt = knobs.stopAt;
  }
  if (id === "C") s.rainDepth = knobs.rain;
  if (id === "D") { s.drainOpen = true; s.drainDiameter = knobs.dDrain; s.drainCd = DRAIN_CD; }
  return s;
}

function ScenarioBody({ bund }: { bund: Bund }): JSX.Element {
  const tanks = EXERCISE_TANKS;
  const [id, setId] = useState<ScenarioId>("A");
  const [tank, setTank] = useState("T1");
  const [qStart, setQStart] = useState(30);
  const [qEnd, setQEnd] = useState(10);
  const [stop, setStop] = useState(false);
  const [stopAt, setStopAt] = useState(0.25);
  const [rain, setRain] = useState(0.1);
  const [dDrain, setDDrain] = useState(0.1);
  const [hours, setHours] = useState(1);
  const [cursor, setCursor] = useState(1000);
  const bad = problems(bund, tanks);
  const res = useMemo(() => (bad.length ? null : simulate(scenarioInput(id, bund, tanks, tank,
    { qStart, qEnd, stopAt: stop ? stopAt : null, rain, dDrain, hours }))),
  [id, bund, tanks, tank, qStart, qEnd, stop, stopAt, rain, dDrain, hours, bad.length]);
  const i = tanks.findIndex((t) => t.id === tank);
  const xs = tankPositions(bund, tanks);
  const normalInside = tanks.map((t, k) => floorAt(bund, xs[k]!) + t.plinth + t.capacity * t.fill / footprint(t));
  const last = res ? res.points.length - 1 : 0;
  const at = res ? res.points[Math.min(last, cursor)]! : null;
  const failed = tanks.find((t) => t.id === tank)!;
  const what = id === "A" || id === "C" ? "the rupture" : "the leak";
  const normalState: SectionState = {
    level: res ? levelOf(bund, tanks, tanks.map(() => true), res.rain).level : 0,
    inside: normalInside, intact: tanks.map(() => true), overtopped: 0,
    drainOpen: id === "D", drained: 0, title: "normal operation",
  };
  const accident: SectionState | null = at ? {
    level: at.level,
    inside: normalInside.map((v, k) => (k === i ? at.tankLevel : v)),
    intact: tanks.map((_, k) => (k === i ? at.shellIntact : true)),
    overtopped: at.overtopped, drainOpen: id === "D", drained: at.drained,
    title: `t = ${fx(at.t, 2)} h after ${what} of ${tank}`,
  } : null;
  return (
    <Box data-testid="bund-scenarios">
      <Box mt={8} style={KNOB_GRID}>
        <KnobField label="scenario">
          <SegmentedControl size="xs" fullWidth value={id}
            data={(Object.keys(SCENARIO_LABEL) as ScenarioId[]).map((k) => ({ value: k, label: SCENARIO_LABEL[k] }))}
            onChange={(v) => setId(v as ScenarioId)} />
        </KnobField>
        <KnobField label="the tank that fails">
          <SegmentedControl size="xs" fullWidth value={tank}
            data={tanks.map((t) => ({ value: t.id, label: `${t.id} ${t.capacity} m3` }))}
            onChange={setTank} />
        </KnobField>
        <KnobNumber label="time integrated [h]" value={hours} min={0.05} max={24} step={0.25}
          decimals={2} onChange={setHours} />
        {(id === "B" || id === "D") && (
          <>
            <KnobNumber label="leak flow at the start [m3/h]" value={qStart} min={0} max={500}
              step={5} decimals={1} onChange={setQStart} />
            <KnobNumber label="leak flow at the end [m3/h]" value={qEnd} min={0} max={500}
              step={5} decimals={1} onChange={setQEnd} />
            <KnobField label="isolated by an operator">
              <Switch size="sm" checked={stop} onChange={(e) => setStop(e.currentTarget.checked)}
                label={stop ? `at ${fx(stopAt, 2)} h` : "never"} />
            </KnobField>
            {stop && <KnobNumber label="isolated at [h]" value={stopAt} min={0} max={24}
              step={0.05} decimals={2} onChange={setStopAt} />}
          </>
        )}
        {id === "C" && <KnobNumber label="rain standing in the bund first [mm]" value={rain * 1000}
          min={0} max={500} step={10} decimals={0} onChange={(v) => setRain(v / 1000)} />}
        {id === "D" && <KnobNumber label="open drain diameter [m]" value={dDrain} min={0.01}
          max={0.5} step={0.01} decimals={3} onChange={setDDrain} />}
      </Box>
      {bad.length > 0 && (
        <Alert color="red" variant="light" mt={8} title="Bund that cannot be built as set in the controls of the first section">
          {bad.map((p) => <Text key={p} size="xs">{p}</Text>)}
        </Alert>
      )}
      {res && at && accident && (
        <>
          <Box mt={8}><BundSection bund={bund} tanks={tanks} state={normalState} /></Box>
          <Box mt={4}><BundSection bund={bund} tanks={tanks} state={accident} /></Box>
          <KnobField label="time after the failure">
            <Slider size="xs" min={0} max={last} value={Math.min(last, cursor)} onChange={setCursor}
              label={(v) => `${fx(res.points[v]?.t, 2)} h`} />
          </KnobField>
          <Box mt={6}><LevelChart points={res.points} bund={bund} cursor={Math.min(last, cursor)} /></Box>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>where the liquid is, at t = {fx(at.t, 3)} h</Table.Th><Table.Th>[m3]</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>still in {tank}</Table.Td><Table.Td>{fx(at.inTank, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>standing in the bund (spill and rain)</Table.Td><Table.Td>{fx(at.inBund, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>gone over the wall</Table.Td><Table.Td>{fx(at.overtopped, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>gone through the drain</Table.Td><Table.Td>{fx(at.drained, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><b>sum</b></Table.Td><Table.Td><b>{fx(at.inTank + at.inBund + at.overtopped + at.drained, 3)}</b></Table.Td></Table.Tr>
              <Table.Tr><Table.Td>{tank} held V_0, plus the rain present</Table.Td><Table.Td>{fx(res.initial, 3)} + {fx(res.rain, 3)} = {fx(res.initial + res.rain, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>largest imbalance over the whole run</Table.Td><Table.Td>{res.imbalance === 0 ? "0" : res.imbalance.toExponential(1)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm" mt={6}>
            {at.overtopped > 1e-9
              ? `The bund has overtopped: ${fx(at.overtopped, 2)} m3 of the ${fx(failed.capacity * failed.fill, 1)} m3 ${tank} held is outside the wall.`
              : at.drained > 1e-9
                ? `The wall has held, and ${fx(at.drained, 2)} m3 has left through the open drain: the bund stands and does not act as a barrier.`
                : `The bund holds: the pool stands ${fx(at.level, 3)} m above the sump, ${fx((bund.wall - at.level) * 100, 1)} cm under the wall top.`}
          </Text>
        </>
      )}
      <PanelNote>
        The bund is the one of the first section&apos;s controls; the time step is
        {" "}{res ? fx(Math.max(1, hours * 3600 / 4000), 1) : "—"} s.  A rupture empties the
        shell at once; a leak flows at the declared flow while the inside
        stands above the pool, and joins it when the two levels meet.  The
        imbalance is rounding: every transfer leaves one store as it enters
        another.  The wave of a sudden failure is not modelled (see the failure scenarios).
      </PanelNote>
    </Box>
  );
}

function ScenarioExample({ bund }: { bund: Bund }): JSX.Element {
  return (
    <Example n={7} title="The four scenarios, balanced to the cubic metre" origin={["page", "assumption"]}
      originNote="a volume balance integrated in this chapter from the declared flows; the engine runs nothing here">
      <ScenarioBody bund={bund} />
    </Example>
  );
}

// ---- Example 8: wall height ----

// ---- After step 11: one volume, four walls ----------------------------------------

function GeometryBody(): JSX.Element {
  const V = 22, Af = EXERCISE_TANKS.reduce((s, t) => s + footprint(t), 0), rho = 1000;
  const walls = [0.3, 0.6, 1.2, 2.0];
  return (
    <Box>

      <PanTable>
        <Table.Thead>
          <Table.Tr><Table.Th>wall h_w [m]</Table.Th><Table.Th>floor area [m2]</Table.Th><Table.Th>side of a square [m]</Table.Th><Table.Th>pool surface [m2]</Table.Th><Table.Th>thrust F [kN/m]</Table.Th><Table.Th>moment M [kN m/m]</Table.Th></Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {walls.map((h) => {
            const g = bundForWall(V, h, Af);
            const l = wallLoad(rho, h);
            return (
              <Table.Tr key={h}><Table.Td>{fx(h, 1)}</Table.Td><Table.Td>{fx(g.area, 1)}</Table.Td><Table.Td>{fx(g.side, 2)}</Table.Td><Table.Td>{fx(g.pool, 1)}</Table.Td><Table.Td>{fx(l.F / 1000, 2)}</Table.Td><Table.Td>{fx(l.M / 1000, 3)}</Table.Td></Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <PanelNote>
        22 m3 (110 % of the exercise&apos;s largest tank) round the three tanks&apos;
        footprints ({fx(Af, 2)} m2, which they occupy to above every wall here),
        a liquid of density {rho} kg/m3.  Each doubling of the wall halves the
        pool and multiplies the moment on the wall by eight.
      </PanelNote>
    </Box>
  );
}

function WallExample({ bund }: { bund: Bund }): JSX.Element {
  const clear = wallClearances(bund, EXERCISE_TANKS);
  const bad = problems(bund, EXERCISE_TANKS);
  return (
    <Example n={8} title="One volume held by four walls, and the clearance to the wall" origin={["page", "reference", "assumption"]}
      originNote="computed in this chapter for an author-set 22 m3 and density; the clearances are the cited guidance">
      <GeometryBody />
      {bad.length === 0 && (
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>tank</Table.Th><Table.Th>clearance to the nearest wall of the declared bund [m]</Table.Th><Table.Th>HSG176 para 161 recommends at least [m]</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {clear.map((c) => (
              <Table.Tr key={c.id}><Table.Td>{c.id}</Table.Td><Table.Td>{fx(c.clearance, 2)}</Table.Td><Table.Td>{c.recommended}{c.clearance < c.recommended - 1e-9 ? ", the clearance is smaller" : ""}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
    </Example>
  );
}

// ---- Example 9: the exercise ----

// ---- Bench 3: the exercise -----------------------------------------------------------

function ExerciseBody(): JSX.Element {
  const tanks = EXERCISE_TANKS;
  const [ruleId, setRuleId] = useState("110-25");
  const [bund, setBund] = useState<Bund>(EXERCISE_BUND);
  const [wet, setWet] = useState(false);
  const rule = ruleOf(ruleId);
  const bad = problems(bund, tanks);
  const rows = ([false, true] as const).map((w) => {
    const rain = w ? EXERCISE_RAIN_M : 0;
    const d = designCheck(bund, tanks, rule, "capacity", rain);
    const need = wallForEngineRule(bund, tanks, rule, "capacity", rain);
    const largest = tanks.reduce((a, t) => (t.capacity > a.capacity ? t : a));
    const intact = tanks.map((t) => t.id !== largest.id);
    const spilled = largest.capacity * largest.fill + d.rain;
    const r = levelOf(bund, tanks, intact, spilled);
    const margin = freeVolume(bund, tanks, intact, bund.wall) - spilled;
    return { w, rain, d, need, largest, r, margin };
  });
  const row = rows[wet ? 1 : 0]!;
  const fail = tanks.findIndex((t) => t.id === row.largest.id);
  const xs = tankPositions(bund, tanks);
  const inside = tanks.map((t, k) => (k === fail ? row.r.level
    : floorAt(bund, xs[k]!) + t.plinth + t.capacity * t.fill / footprint(t)));
  return (
    <Box data-testid="bund-exercise">

      <Box mt={8} style={KNOB_GRID}>
        <RuleSelect value={ruleId} onChange={setRuleId} />
        <KnobField label="rain standing before the rupture">
          <Switch size="sm" checked={wet} onChange={(e) => setWet(e.currentTarget.checked)}
            label={wet ? `${fx(EXERCISE_RAIN_M * 1000, 0)} mm standing` : "a dry day"} />
        </KnobField>
      </Box>
      <Box mt={8}><BundKnobs bund={bund} onBund={setBund} slope={false} /></Box>
      {bad.length > 0 ? (
        <Alert color="red" variant="light" mt={8} title="This bund cannot be built as drawn">
          {bad.map((p) => <Text key={p} size="xs">{p}</Text>)}
        </Alert>
      ) : (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>a dry day</Table.Th><Table.Th>after {fx(EXERCISE_RAIN_M * 1000, 0)} mm of rain</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>required by the rule [m3]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{fx(q.d.required, 3)}</Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>wall the engine&apos;s check needs on this floor [m]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{q.need === null ? "none up to 20 m" : fx(q.need, 3)}</Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>geometric capacity A h_w [m3]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{fx(q.d.gross, 3)}</Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>net volume, every footprint deducted [m3]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{fx(q.d.net, 3)} <Verdict ok={q.d.engineAdequate} /></Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>useful capacity, {row.largest.id} failing [m3]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{fx(q.d.useful, 3)} <Verdict ok={q.d.usefulAdequate} /></Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>{row.largest.id} ruptures full: the pool stands at [m]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{fx(q.r.level, 3)}</Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>margin to the wall top [cm]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{q.r.overtop > 0 ? "none" : fx((bund.wall - q.r.level) * 100, 1)}</Table.Td>)}</Table.Tr>
              <Table.Tr><Table.Td>margin to the wall top [m3]</Table.Td>{rows.map((q) => <Table.Td key={String(q.w)}>{q.r.overtop > 0 ? `overtops ${fx(q.r.overtop, 3)}` : fx(q.margin, 3)}</Table.Td>)}</Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Box mt={8}>
            <BundSection bund={bund} tanks={tanks} state={{
              level: row.r.level, inside, intact: tanks.map((_, k) => k !== fail),
              overtopped: row.r.overtop, drainOpen: false, drained: 0,
              title: `${row.largest.id} ruptured, ${wet ? "after rain" : "a dry day"}`,
            }} />
          </Box>
        </>
      )}
      <PanelNote>
        The useful capacity already has the rain taken out, so it is compared with
        the rule alone; the net volume is compared with the rule plus the rain.
        The wall height the engine&apos;s check needs is found by bisection on
        net minus required (bund.ts, function wallForEngineRule).  The rupture is the
        largest tank, full, its footprint left free.  The rain is an
        author-set number for the exercise, not a design rainfall.
      </PanelNote>
    </Box>
  );
}

function ExerciseExample(): JSX.Element {
  return (
    <Example n={9} title="Three tanks in one bund, on a dry day and after rain" origin={["page", "reference", "assumption"]}
      originNote="this chapter's arithmetic on the three tanks, the cited rule and an author-set rain">
      <ExerciseBody />
    </Example>
  );
}

// ---- The chapter ---------------------------------------------------------------------------

export function BundTool(): JSX.Element {
  const [bund, setBund] = useState<Bund>({ ...EXERCISE_BUND, slope: 0.01, freeboard: 0.05 });
  const [ruleId, setRuleId] = useState("110-25");
  const [basis, setBasis] = useState<Basis>("capacity");
  const [rain, setRain] = useState(0);
  const d: Design = { bund, onBund: setBund, ruleId, onRule: setRuleId, basis, onBasis: setBasis, rain, onRain: setRain };

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => BUND_STEPS.find((s) => s.n === n)!.title;
  const related = (
    <Box data-testid="bund-related">
      <Text size="sm">
        The{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("plant-layout")}>
          plant-layout chapter
        </Anchor>{" "}
        places the items; Choupo&apos;s layout check is where a case declares its bunds and has their capacity
        checked, and the Design Guide&apos;s{" "}
        <Anchor component="button" type="button"
          onClick={() => openGuide(guideUrl("designGuide", DESIGN_GUIDE_CONTAINMENT))}>
          secondary-containment section
        </Anchor>{" "}
        describes that declaration.  Nothing in this chapter is a compliance check or a certified risk analysis.
      </Text>
    </Box>
  );
  const sources = (
    <Box data-testid="bund-sources">
      {BUND_SOURCES.map((s) => (
        <Box key={s.id} mt={6}>
          <Text size="sm"><b>{s.kind}</b>: {s.cite}</Text>
          <Text size="xs" c="dimmed">{s.used}</Text>
        </Box>
      ))}
      <Box data-testid="bund-closing" mt={10}>
        <Text size="sm">{CLOSING_REFLECTION}</Text>
      </Box>
    </Box>
  );

  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the section's text: its top is on the first screen.
    { id: "containment-and-layers", title: "Secondary containment and the layers of protection",
      pieces: [bench(<DesignFigure bund={bund} rain={rain} />), bench(<DesignControls {...d} />),
        { kind: "step", n: 1 }, { kind: "step", n: 2 }] },
    { id: "volume-balance", title: title(3), pieces: [{ kind: "step", n: 3 }] },
    { id: "geometric-capacity", title: title(4), pieces: [{ kind: "step", n: 4 }, bench(<Example1 d={d} />)] },
    { id: "displaced-volume", title: title(5), pieces: [{ kind: "step", n: 5 }, bench(<Example2 d={d} />)] },
    { id: "net-and-useful-capacity", title: title(6), pieces: [{ kind: "step", n: 6 }, bench(<Example3 d={d} />)] },
    { id: "freeboard-rain-and-fire-water", title: title(7), pieces: [{ kind: "step", n: 7 }, bench(<Example4 d={d} />)] },
    { id: "capacity-rule", title: title(8), pieces: [{ kind: "step", n: 8 }, bench(<Example5 d={d} />)] },
    { id: "level-and-overtopping", title: title(9), pieces: [{ kind: "step", n: 9 }, bench(<Example6 d={d} />)] },
    { id: "failure-scenarios", title: title(10), pieces: [{ kind: "step", n: 10 }, bench(<ScenarioExample bund={bund} />)] },
    { id: "wall-height-and-load", title: title(11), pieces: [{ kind: "step", n: 11 }, bench(<WallExample bund={bund} />)] },
    { id: "flammable-liquids", title: title(12), pieces: [{ kind: "step", n: 12 }] },
    { id: "remote-impounding", title: title(13), pieces: [{ kind: "step", n: 13 }, bench(related)] },
    { id: "construction-and-inspection", title: title(14), pieces: [{ kind: "step", n: 14 }] },
    { id: "three-tanks", title: "Three tanks in one bund",
      pieces: [{ kind: "step", n: 15 }, { kind: "step", n: 16 }, bench(<ExerciseExample />)] },
    { id: "sources-and-authority", title: "Sources and the authority of each", pieces: [bench(sources)] },
  ];
  const op = designCheck(bund, EXERCISE_TANKS, ruleOf(ruleId), basis, rain);
  const doc: LessonDoc = {
    form: "handbook",
    title: BUND_TITLE,
    question: BUND_OPENING,
    openingNumber: problems(bund, EXERCISE_TANKS).length > 0 ? undefined : (
      <Box data-opening-number="">
        <Text size="sm">
          The declared bund: V_geo = {fx(op.geometric, 2)} m3, V_net = {fx(op.net, 2)} m3 (on a flat floor), V_use = {fx(op.useful, 2)} m3
          against V_req = {fx(op.required, 2)} m3 (largest tank {op.failing} failing).
        </Text>
        <OriginMark of="page" arithmetic="the geometric, net, useful and required volumes of Examples 1 to 5 at the controls of the first section" />
      </Box>
    ),
    steps: BUND_STEPS, quiz: BUND_QUIZ, limits: BUND_LIMITS,
    blocks,
  };
  return <LessonDocument tool="bund" doc={doc} />;
}
