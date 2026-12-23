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
  GmpLayoutTool -- "The GMP interior of a tablet plant: rooms, air and the
  ways through them" (DEV.md 4c C101), in the handbook form (C535).

  One chapter, one section per rule of the building check (grades, the
  declaration, the pressure cascade, airlocks, gowning, containment, flows,
  hazardous areas, escape, a building of the corpus).  ONE ENGINE RUN stands
  behind the figure and the tables: the teaching building as designed, run
  in the browser as the system/layoutDict of a copy of a bundled tutorial.
  Each example that changes a declaration (gmpLayoutExercise.ts) runs the
  engine again on the edited text.

  THE ENGINE DECIDES, THE CHAPTER DRAWS.  The chapter shows what the engine
  produced: its `[building]` lines and any stop, verbatim; the findings of its
  `building {}` block; the floor plan of that block.  Where a table holds the
  chapter's own arithmetic (gmpLayoutMath.ts: the pressure chain, the margin
  across a door, an airlock against its neighbours, the clear distance of two
  rooms, the gown along a flow), it stands beside the engine's resolved value
  or finding for the same quantity, so a disagreement would be visible.  No
  finding is decided in this file.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Box, Button, Code, Group, Loader, ScrollArea, SegmentedControl,
  Stack, Table, Text, Title,
} from "@mantine/core";

import type { GmpBuilding } from "../../adapters/buildingPayload.js";
import { floorPlans, ROLE_WORD, type FloorPlan } from "../../case/gmpBuilding.js";
import { useCaseFilesRun, type MethodRunState } from "../../case/methodRun.js";
import { layoutScene } from "../../case/plantLayout.js";
import { FloorPlanSvg, GmpBuildingSection } from "../GmpBuildingSection.js";
import { caseTabSearch, openAppTab } from "../openInTab.js";
import { KnobNumber, PanelNote } from "./knobPanel.js";
import {
  AS_DESIGNED, GMP_HOST, GMP_TEACHING_FILE, GMP_WITNESS, KNOBS, MOVES,
  TEACHING_LAYOUT, buildingLines, gmpCase, type GmpMove, type GmpPart, type LayoutEdit,
} from "./gmpLayoutExercise.js";
import {
  GMP_LAYOUT_LIMITS, GMP_LAYOUT_OPENING, GMP_LAYOUT_QUIZ, GMP_LAYOUT_STEPS, GMP_LAYOUT_TITLE,
  GMP_SOURCES, GMP_SOURCES_PROVENANCE,
} from "./gmpLayoutLesson.js";
import {
  OUTSIDE, airlockRows, chainRows, doorRows, escapeReach, gownWalk, roomGap, rankOf,
} from "./gmpLayoutMath.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { Tex } from "./lessonStep.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";

const fx = (v: number, d = 3): string => (Number.isFinite(v) ? String(Number(v.toFixed(d))) : "—");

/** Density of room air for the leakage velocity of the pressure section: an
 *  assumption of the chapter, 20 degrees C at atmospheric pressure. */
const AIR_DENSITY = 1.2;

const BOX = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, minWidth: 0 } as const;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** A table: a header row and body rows of cells, right-aligned where numeric. */
function Tab({ head, rows }: { head: readonly string[]; rows: readonly (readonly (string | number)[])[] }): JSX.Element {
  return (
    <PanTable>
      <Table.Thead><Table.Tr>
        {head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}
      </Table.Tr></Table.Thead>
      <Table.Tbody>
        {rows.map((r, i) => (
          <Table.Tr key={i}>
            {r.map((c, j) => (
              <Table.Td key={j} ta={typeof c === "number" ? "right" : undefined}>
                {typeof c === "number" ? fx(c) : c}
              </Table.Td>
            ))}
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
}

/** A worked example, headed "Example n"; the mark says whose numbers it holds. */
function Example({ n, title, origin, originNote, run, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[]; originNote: string;
  run?: EngineRun; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} style={BOX}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}><OriginMark of={origin} note={originNote} run={run} /></Box>
      <Stack gap={8}>{children}</Stack>
    </Box>
  );
}

function Pending({ run }: { run: MethodRunState }): JSX.Element {
  return (
    <Text size="sm" c="dimmed">
      {run.err !== null
        ? "The engine stopped on the building as designed (see the engine report of the figure)."
        : "Awaiting the engine's building for this case."}
    </Text>
  );
}

const has = (b: GmpBuilding, id: string): boolean => b.findings.some((f) => f.id === id);

// ---- what the engine said, and what it drew, for one run -----------------------------------

function EngineAnswer({ run, building, plans }: {
  run: MethodRunState; building: GmpBuilding | undefined; plans: FloorPlan[];
}): JSX.Element {
  const [floor, setFloor] = useState("ground");
  const lines = buildingLines(run.log);
  const plan = plans.find((p) => p.floor === floor) ?? plans[0];
  const flows = { personnel: true, material: true, waste: true } as const;
  return (
    <>
      <Title order={6} mt="sm">Engine report</Title>
      {run.err !== null ? (
        <Alert color="red" variant="light" mt={4} title="Stopped: the engine's message, verbatim">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
            {(() => {
              //  The message as the engine printed it; the run's own summary line only
              //  when the log carries none (it repeats the same sentence behind a prefix).
              const stop = lines.filter((l) => l.includes("layoutDict building: "));
              return (stop.length > 0 ? stop : [run.err]).join("\n");
            })()}
          </Text>
        </Alert>
      ) : run.busy || run.result === null ? (
        <Group gap="sm" mt={4} wrap="nowrap">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">solving the host case and checking the building …</Text>
        </Group>
      ) : lines.length === 0 ? (
        <Text size="sm" mt={4}>No announcement: every rule holds for this building.</Text>
      ) : (
        <Box mt={4} p={6}
          style={{ background: "var(--mantine-color-default-hover)", borderRadius: 4 }}>
          {lines.map((l, i) => (
            <Text key={i} size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{l}</Text>
          ))}
        </Box>
      )}
      {run.err === null && !run.busy && building && building.findings.length > 0 && (
        <Tab head={["finding", "about", "value", "limit"]}
          rows={building.findings.map((f) => [
            f.kind, [f.a, f.b].filter(Boolean).join(" · "), f.value, f.limit])} />
      )}
      {run.err === null && !run.busy && plan && (
        <Box mt={8}>
          {plans.length > 1 && (
            <SegmentedControl size="xs" mb={4} value={plan.floor} onChange={setFloor}
              data={plans.map((p) => ({ value: p.floor, label: `${p.floor} (${p.elevation} m)` }))} />
          )}
          <FloorPlanSvg plan={plan} flows={flows} />
        </Box>
      )}
    </>
  );
}

/** The declaration a move changes, as a diff that can be copied. */
function EditDiff({ edits }: { edits: readonly LayoutEdit[] }): JSX.Element | null {
  if (edits.length === 0) return null;
  return (
    <Box mt={8}>
      <Text size="xs" fw={600}>Declaration changed</Text>
      {edits.map((e, i) => (
        <Code key={i} block mt={4} style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>
          {(e.room ? `// in room ${e.room}\n` : "")
            + `- ${e.from.trim()}\n+ ${e.to.trim() || "(removed)"}`}
        </Code>
      ))}
    </Box>
  );
}

/** An example that edits one declaration of the teaching building: guided
 *  moves (and a typed value, where the section has one), the engine's answer
 *  and the plan. */
function Exercise({ n, part, base, title }: {
  n: number; part: GmpPart; base: MethodRunState; title: string;
}): JSX.Element {
  const moves = MOVES[part];
  const knob = KNOBS[part];
  const [chosen, setChosen] = useState<string>(AS_DESIGNED.id);
  const [value, setValue] = useState<number | null>(null);
  const move: GmpMove | undefined = chosen === "knob" ? undefined
    : [AS_DESIGNED, ...moves].find((m) => m.id === chosen);
  const edits: readonly LayoutEdit[] = chosen === "knob" && knob && value !== null
    ? [knob.edit(value)] : move?.edits ?? [];
  const own = useCaseFilesRun(edits.length > 0 ? () => gmpCase(edits) : null,
    `gmp\u0000${JSON.stringify(edits)}`, "choupoSolve");
  const run = edits.length > 0 ? own : base;
  const building = run.err === null ? run.result?.building : undefined;
  const plans = useMemo(() => (building ? floorPlans(building) : []), [building]);
  const pick = (id: string) => { setChosen(id); setValue(null); };
  const engine: EngineRun = {
    mode: "live", case: GMP_HOST, busy: run.busy, runKey: `${part}\u0000${chosen}\u0000${value}`,
    responds: ["the findings of the edited building"],
  };

  return (
    <Box px="sm" py={8} style={BOX} data-example={n} data-gmp-exercise={part}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}>
        <OriginMark of={["engine", "assumption"]} run={engine}
          note="the declaration changed is an assumption of the example; the findings are the engine's check of the edited building, run in this browser" />
      </Box>
      <Group gap={6} mt={4}>
        {[AS_DESIGNED, ...moves].map((m) => (
          <Button key={m.id} size="compact-xs"
            variant={chosen === m.id ? "filled" : "default"}
            onClick={() => pick(m.id)}>
            {m.label}
          </Button>
        ))}
      </Group>
      {knob && (
        <Box mt={10} maw={260}>
          <KnobNumber label={`${knob.label} [${knob.unit}]`}
            value={value ?? knob.shipped} min={knob.min} max={knob.max} step={knob.step}
            decimals={knob.step < 1 ? 1 : 0}
            onChange={(v) => { setValue(v); setChosen(v === knob.shipped ? AS_DESIGNED.id : "knob"); }} />
        </Box>
      )}
      {move && (
        <Text size="sm" mt={10}>
          <Text span fw={600}>Expected from the declaration: </Text>{move.expect}
        </Text>
      )}
      {chosen === "knob" && (
        <Text size="sm" mt={10} c="dimmed">
          Typed value: the engine&apos;s answer follows.
        </Text>
      )}
      <EditDiff edits={edits} />
      <EngineAnswer run={run} building={building} plans={plans} />
    </Box>
  );
}

// ---- the figure: the teaching building as the engine checked it -----------------------------

function TeachingBuilding({ base }: { base: MethodRunState }): JSX.Element {
  const [showFile, setShowFile] = useState(false);
  const layout = base.result?.layout;
  const scene = useMemo(() => layoutScene(layout), [layout]);
  const building = base.result?.building;
  return (
    <Box p="sm" style={BOX} data-testid="gmp-layout-figure">
      <Title order={5}>The teaching building, as the engine checked it</Title>
      <OriginMark of={["engine", "assumption"]}
        note="the rooms, grades and pressures are the building's declarations; the findings are the engine's check, run in this browser" />
      <Text size="xs" c="dimmed" mt={4}>
        A copy of the tutorial {GMP_HOST} (one sized spray dryer) is run in the browser with the
        teaching building written in as its system/layoutDict.  The tutorial on disk is unchanged;
        the building is the file {GMP_TEACHING_FILE}.
      </Text>
      <Button size="compact-xs" variant="default" mt={6}
        onClick={() => setShowFile((s) => !s)}>
        {showFile ? "Hide" : "Show"} the declaration (system/layoutDict)
      </Button>
      {showFile && (
        <ScrollArea h={360} mt={6}>
          <Code block style={{ fontSize: 11 }}>{TEACHING_LAYOUT}</Code>
        </ScrollArea>
      )}
      {base.err !== null ? (
        <Alert color="red" variant="light" mt={6} title="The engine did not finish">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{base.err}</Text>
        </Alert>
      ) : base.busy || !building || !scene ? (
        <Group gap="sm" mt={6} wrap="nowrap">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">solving the host case and checking the building …</Text>
        </Group>
      ) : (
        <GmpBuildingSection building={building} scene={scene} />
      )}
      <PanelNote>
        Every room, grade, pressure and distance of the teaching building is an author-set
        assumption of the examples, except the 10 Pa step, declared from EU GMP Annex 1 para 4.14.
        The dryer of the host tutorial evaporates water; its room is declared a solvent suite for
        the examples.
      </PanelNote>
    </Box>
  );
}

// ---- worked examples on the building as designed -------------------------------------------

type Ctx = { base: MethodRunState; b: GmpBuilding | undefined; engine: EngineRun };

function ExRooms({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  return (
    <Example n={1} title="Grade, rank and area of each room of the teaching building" origin={["engine", "page", "assumption"]}
      originNote="grades and areas are the building's declarations and the engine's reading of them; the rank is the engine's table, repeated here" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            Ranks follow <Tex mode="inline" src={String.raw`r(\text{D}) = 1,\; r(\text{CNC}) = 0`} />;
            {" "}{b.rooms.length} rooms stand on {b.floors.length} floors, {b.rooms.filter((r) => r.role !== "room").length} of
            them airlocks, {b.rooms.filter((r) => r.containment).length} contained, {b.rooms.filter((r) => rankOf(r.grade) >= 1).length} graded.
          </Text>
          <Tab head={["room", "floor", "role", "grade", "r", "area [m2]"]}
            rows={b.rooms.map((r) => [r.name, r.floor,
              r.role === "room" ? "room" : `${ROLE_WORD[r.role] ?? r.role} (${r.regime})`, r.grade, rankOf(r.grade), r.area])} />
        </>
      )}
    </Example>
  );
}

function ExChain({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const rows = b ? chainRows(b) : [];
  return (
    <Example n={3} title="Pressure of a room declared against another room" origin={["engine", "page", "assumption"]}
      originNote="the declared differences are the building's; the chain sum is the chapter's arithmetic, set beside the pressure the engine resolved" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            A room declared against another room carries <Tex mode="inline" src={String.raw`p_i = \Delta p_i + p_{\mathrm{ref}(i)}`} />.
            The teaching building declares {rows.length} such rooms; every other room is declared against outside.
          </Text>
          <Tab head={["room", "Δp declared [Pa]", "against", "p chain [Pa]", "p engine [Pa]", "check"]}
            rows={rows.map((r) => [r.room, r.declared, r.relativeTo, r.chapter, r.engine,
              Math.abs(r.chapter - r.engine) < 1e-9 ? "agree" : "DISAGREE"])} />
          {rows.map((r) => (
            <Text key={r.room} size="sm">
              {r.room}: <Tex mode="inline" src={`${fx(r.declared)} + ${fx(r.chapter - r.declared)} = ${fx(r.chapter)}\\ \\text{Pa}`} />
            </Text>
          ))}
        </>
      )}
    </Example>
  );
}

function ExCrack({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const step = b?.minimumStep;
  return (
    <Example n={4} title="Velocity of air in a door crack at the declared step" origin={["engine", "page", "assumption"]}
      originNote="the step is the engine's reading of the declared cascade block; the density is an assumption of the chapter; the velocity is the chapter's arithmetic" run={c.engine}>
      {!b || step === undefined ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            With <Tex mode="inline" src={String.raw`\rho = ${AIR_DENSITY}\ \text{kg/m}^3`} /> and the declared
            step <Tex mode="inline" src={String.raw`\Delta p_\mathrm{min} = ${fx(step)}\ \text{Pa}`} />,
            {" "}<Tex mode="inline" src={String.raw`v = \sqrt{2\,\Delta p/\rho}`} /> gives the velocity of the
            leak through a sharp-edged crack of a closed door.
          </Text>
          <Tab head={["Δp [Pa]", "v [m/s]"]}
            rows={[1, 2, 3].map((k) => [k * step, Math.sqrt((2 * k * step) / AIR_DENSITY)])} />
        </>
      )}
    </Example>
  );
}

function ExDoors({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const rows = b ? doorRows(b) : [];
  return (
    <Example n={5} title="Cascade margin between graded rooms, across a door or a cascade airlock" origin={["engine", "page", "assumption"]}
      originNote="the pressures are the engine's resolved values; the margin and the test are the chapter's arithmetic, set beside the engine's findings" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            For each pair of spaces that are not airlocks, joined by an opening or by a cascade airlock, of different rank, the cleaner one graded:{" "}
            <Tex mode="inline" src={String.raw`p_\mathrm{clean} - p_\mathrm{less} \ge \Delta p_\mathrm{min} = ${fx(b.minimumStep)}\ \text{Pa}`} />.
          </Text>
          <Tab head={["clean", "less clean", "through airlock", "p clean [Pa]", "p less [Pa]", "margin [Pa]", "holds", "engine finding"]}
            rows={rows.map((r) => [r.clean, r.less, r.via || "door", r.pClean, r.pLess, r.margin, r.holds ? "yes" : "no",
              has(b, `cascade:${r.clean}:${r.less}`) ? "announced" : "none"])} />
          <Text size="sm">
            {rows.length} pairs are asked; {rows.filter((r) => r.holds).length} hold by the
            chapter's arithmetic and the engine announces {b.findings.filter((f) => f.kind === "cascade").length} cascade findings.
          </Text>
        </>
      )}
    </Example>
  );
}

function ExAirlocks({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const rows = b ? airlockRows(b).filter((r) => r.regime !== "") : [];
  return (
    <Example n={7} title="Margin of each airlock against the spaces it opens on" origin={["engine", "page", "assumption"]}
      originNote="the pressures are the engine's resolved values; the margins are the chapter's arithmetic, set beside the engine's airlockRegime findings" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            Bubble: <Tex mode="inline" src={String.raw`p_\mathrm{AL} - \max_j p_j`} />; sink:{" "}
            <Tex mode="inline" src={String.raw`\min_j p_j - p_\mathrm{AL}`} />; cascade: the smaller distance to either neighbour,
            which must be positive.  The step is {fx(b.minimumStep)} Pa.
          </Text>
          <Tab head={["airlock", "regime", "p [Pa]", "min p_j [Pa]", "max p_j [Pa]", "margin [Pa]", "needs [Pa]", "holds", "engine finding"]}
            rows={rows.map((r) => [r.room, r.regime, r.p, r.pMin, r.pMax, r.margin,
              r.regime === "cascade" ? "> 0" : r.required, r.holds ? "yes" : "no",
              has(b, `airlockRegime:${r.room}:${r.regime}`) ? "announced" : "none"])} />
        </>
      )}
    </Example>
  );
}

function ExGown({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const flows = b ? b.flows.filter((f) => f.kind === "personnel") : [];
  return (
    <Example n={9} title="Gown carried along a personnel flow" origin={["engine", "page", "assumption"]}
      originNote="the path and the grades are the building's declarations; the walk is the chapter's arithmetic, set beside the engine's ungownedEntry findings" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          {flows.map((f) => (
            <Box key={f.name}>
              <Text size="sm">Flow {f.name}, {f.path.join(" → ")}.</Text>
              <Tab head={["room", "grade", "r room", "g carried", "r ≤ g", "engine finding"]}
                rows={gownWalk(f, b).map((s) => [s.room, s.grade || (s.room === OUTSIDE ? "outside" : ""),
                  s.rank, s.gown, s.ok === null ? "not asked" : s.ok ? "yes" : "no",
                  has(b, `ungownedEntry:${f.name}:${s.room}`) ? "announced" : "none"])} />
            </Box>
          ))}
        </>
      )}
    </Example>
  );
}

function ExContained({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const rows: (string | number)[][] = [];
  if (b) {
    const nb = (n: string): string[] => b.connections.filter((x) => x.a === n || x.b === n).map((x) => (x.a === n ? x.b : x.a));
    for (const r of b.rooms.filter((x) => x.containment))
      for (const n of nb(r.name)) {
        const o = b.rooms.find((x) => x.name === n);
        if (o?.containment) continue;
        const sink = o?.role !== "room" && o?.regime === "sink";
        const pn = o ? o.pressureToOutside : 0;
        rows.push([r.name, n, o ? (o.role === "room" ? "room" : `airlock, ${o.regime}`) : OUTSIDE,
          r.pressureToOutside, pn, pn - r.pressureToOutside, sink ? "exempt" : (pn - r.pressureToOutside >= b.minimumStep ? "holds" : "short")]);
      }
  }
  return (
    <Example n={11} title="Contained room against each neighbour it opens on" origin={["engine", "page", "assumption"]}
      originNote="the pressures are the engine's resolved values; the differences are the chapter's arithmetic" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            The rule <Tex mode="inline" src={String.raw`p_j - p_\mathrm{c} \ge \Delta p_\mathrm{min}`} /> is asked of every neighbour that is not a sink airlock.
          </Text>
          <Tab head={["contained room", "neighbour", "kind", "p room [Pa]", "p neighbour [Pa]", "p_j − p_c [Pa]", "rule"]} rows={rows} />
        </>
      )}
    </Example>
  );
}

function ExFlows({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  return (
    <Example n={13} title="The three flows of the teaching building" origin={["engine", "assumption"]}
      originNote="the paths are the building's declarations; whether each step crosses a declared opening is the engine's reading" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Tab head={["flow", "kind", "spaces on the path", "every step through an opening", "reason"]}
            rows={b.flows.map((f) => [f.name, f.kind, f.path.length,
              f.connected ? "yes" : "no", f.reason])} />
          {b.flows.map((f) => (
            <Text key={f.name} size="xs" ff="monospace">{f.name}: {f.path.join(" → ")}</Text>
          ))}
          <Text size="sm">
            {b.shared.length === 0 ? "No room is declared shared between flows." : `Shared rooms: ${b.shared.map((s) => s.room).join(", ")}.`}
          </Text>
        </>
      )}
    </Example>
  );
}

function ExGap({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const rows: (string | number)[][] = [];
  if (b) {
    const ax = b.rooms.filter((r) => r.atexZone !== undefined);
    const ig = b.rooms.filter((r) => r.ignition);
    for (const a of ax) for (const g of ig) {
      const q = roomGap(a, g);
      rows.push([a.name, g.name, q.gx, q.gy, q.gz, q.s,
        b.atexDistance ?? 0, q.s >= (b.atexDistance ?? 0) - 1e-9 ? "yes" : "no",
        has(b, `atexIgnition:${a.name}:${g.name}`) ? "announced" : "none"]);
    }
  }
  return (
    <Example n={15} title="Clear distance of a hazardous-area room from an ignition room" origin={["engine", "page", "assumption"]}
      originNote="the boxes are the building's declarations; the gaps and the distance are the chapter's arithmetic, set beside the engine's atexIgnition findings" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <>
          <Text size="sm">
            <Tex mode="inline" src={String.raw`s = \sqrt{g_x^2 + g_y^2 + g_z^2}`} />, held against the declared
            separation of {fx(b.atexDistance ?? 0)} m.
          </Text>
          <Tab head={["hazardous room", "ignition room", "g_x [m]", "g_y [m]", "g_z [m]", "s [m]", "declared [m]", "holds", "engine finding"]} rows={rows} />
        </>
      )}
    </Example>
  );
}

function ExReach({ c }: { c: Ctx }): JSX.Element {
  const { b } = c;
  const seen = b ? escapeReach(b) : new Set<string>();
  const lost = b ? b.rooms.filter((r) => !seen.has(r.name)) : [];
  return (
    <Example n={17} title="Rooms reached from outside through doors and stairs" origin={["engine", "page", "assumption"]}
      originNote="the openings are the building's declarations; the walk is the chapter's arithmetic, set beside the engine's noEscape findings" run={c.engine}>
      {!b ? <Pending run={c.base} /> : (
        <Text size="sm">
          The walk from outside, lifts left out, reaches {b.rooms.length - lost.length} of {b.rooms.length} rooms
          {lost.length > 0 ? `; unreached: ${lost.map((r) => r.name).join(", ")}` : ""}.
          The engine announces {b.findings.filter((f) => f.kind === "noEscape").length} noEscape findings
          for the building as designed, and {b.connections.filter((x) => x.type === "stair").length} stair and{" "}
          {b.connections.filter((x) => x.type === "lift").length} lifts are declared.
        </Text>
      )}
    </Example>
  );
}

// ---- the chapter ----------------------------------------------------------------------------

export function GmpLayoutTool(): JSX.Element {
  const base = useCaseFilesRun(() => gmpCase([]), "gmp\u0000as-designed", "choupoSolve");
  const b = base.err === null ? base.result?.building : undefined;
  const engine: EngineRun = {
    mode: "live", case: GMP_HOST, busy: base.busy, runKey: "as-designed",
    responds: ["the building as designed"],
  };
  const c: Ctx = { base, b, engine };
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const ex = (n: number, part: GmpPart, title: string): Piece =>
    bench(<Exercise n={n} part={part} base={base} title={title} />);
  const title = (n: number): string => GMP_LAYOUT_STEPS.find((s) => s.n === n)!.title;

  const sources = (
    <Box data-testid="gmp-layout-sources">
      <Text size="sm">{GMP_SOURCES_PROVENANCE}</Text>
      {GMP_SOURCES.map((s) => (
        <Box key={s.id} mt={6}>
          <Text size="sm">{s.cite}</Text>
          <Text size="xs" c="dimmed">{s.used}</Text>
        </Box>
      ))}
      <Text size="sm" mt={10}>
        The plot plan outside the building is the subject of{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("plant-layout")}>
          Plant layout: where each item stands, and why
        </Anchor>.
      </Text>
    </Box>
  );

  const blocks: LessonBlock[] = [
    //  The figure stands before the section's text: its top is on the first screen.
    { id: "grades", title: title(1),
      pieces: [bench(<TeachingBuilding base={base} />), { kind: "step", n: 1 },
        bench(<ExRooms c={c} />), ex(2, "grades", "One room raised a grade, and the neighbours it then asks for")] },
    { id: "declaration", title: title(2), pieces: [{ kind: "step", n: 2 }] },
    { id: "pressure", title: title(3),
      pieces: [{ kind: "step", n: 3 }, bench(<ExChain c={c} />), bench(<ExCrack c={c} />),
        bench(<ExDoors c={c} />), ex(6, "cascade", "Pressure of the coating room lowered")] },
    { id: "airlocks", title: title(4),
      pieces: [{ kind: "step", n: 4 }, bench(<ExAirlocks c={c} />),
        ex(8, "airlocks", "A sink airlock declared a bubble and a cascade")] },
    { id: "gowning", title: title(5),
      pieces: [{ kind: "step", n: 5 }, bench(<ExGown c={c} />),
        ex(10, "gowning", "The gowning room declared CNC, and a path round it")] },
    { id: "containment", title: title(6),
      pieces: [{ kind: "step", n: 6 }, bench(<ExContained c={c} />),
        ex(12, "containment", "A second room declared contained, and a door from the suite to the corridor")] },
    { id: "flows", title: title(7),
      pieces: [{ kind: "step", n: 7 }, bench(<ExFlows c={c} />),
        ex(14, "flows", "Routes changed: rejects, operators and product")] },
    { id: "hazardous-areas", title: title(8),
      pieces: [{ kind: "step", n: 8 }, bench(<ExGap c={c} />),
        ex(16, "atex", "Declared separation raised or removed")] },
    { id: "escape", title: title(9),
      pieces: [{ kind: "step", n: 9 }, bench(<ExReach c={c} />),
        ex(18, "escape", "The stair declared a lift and a door")] },
    { id: "corpus-plant", title: title(10),
      pieces: [{ kind: "step", n: 10 }, bench(
        <Group>
          <Button size="xs" variant="light" onClick={() => openAppTab(caseTabSearch(GMP_WITNESS))}>
            Open {GMP_WITNESS} in a new tab
          </Button>
        </Group>)] },
    { id: "sources", title: "Sources", pieces: [bench(sources)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: GMP_LAYOUT_TITLE,
    question: GMP_LAYOUT_OPENING,
    openingNumber: b ? (
      <Box data-opening-number="">
        <Text size="sm">
          The teaching building as designed: {b.rooms.length} rooms on {b.floors.length} floors,
          {" "}{b.findings.length} finding{b.findings.length === 1 ? "" : "s"}, a cascade step of {fx(b.minimumStep)} Pa.
        </Text>
        <OriginMark of="engine" run={engine} />
      </Box>
    ) : undefined,
    steps: GMP_LAYOUT_STEPS, quiz: GMP_LAYOUT_QUIZ, limits: GMP_LAYOUT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="gmp-layout" doc={doc} />;
}
