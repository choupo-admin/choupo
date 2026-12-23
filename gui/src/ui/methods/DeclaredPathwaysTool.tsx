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
  DeclaredPathwaysTool -- equilibrium over the declared reactions, as a
  handbook chapter with a live engine (commission C11, 2026-09-27; rewritten
  under C535, docs/design/c535-handbook-chapter.md).

  THE CHAPTER is a LessonDocument in handbook form: the opening paragraph,
  the figure and its controls, then one section per quantity or method, each
  worked example standing where its quantity is defined.  Examples 1-3 read
  the live run of the witness; nothing in them is typed from memory.

  THE DATA PATH.  ONE bundled witness,
  tutorials/steady/reactors/equil02_methanol_declared_pathways, run in the
  browser on the WASM build of `choupoSolve` through `useMethodRun` -- one
  run gives all three answers, because the case splits one syngas to three
  equilibrium reactors: `gibbs` (every species), `complete` (all three
  independent reactions declared) and `declared` (methanation left off the
  list).  The approach slider writes the NUMBER of the `temperatureApproach
  0;` the witness declares on `declared` (methodRun can replace a declared
  scalar and cannot add a key, which is why the key is declared at zero);
  the temperature slider writes the three reactors' `T` and the feed's,
  held together.

  ZERO PHYSICS IN TYPESCRIPT.  Every number of the figure and the examples is the engine's: the
  outlet mole fractions come from the result's stream table, the conversion,
  the Kp and the `T_Kp_<name>` evaluation temperatures from the declared
  reactor's KPI row.  The chapter forms no conversion, reads no enthalpy and
  decides no sign; the only arithmetic is one subtraction (T_Kp − T) to say
  which side of T each reaction's K was taken on.

  MEASURED on the native build before this file was written (2026-09-27):

      525 K, 50 bar, no approach
        gibbs     y_CH4 0.451305381529   y_methanol 1.75947464097e-10
        complete  y_CH4 0.451305381529   y_methanol 1.75947464088e-10
        declared  conversion_methanolSynthesis 0.609773723464, y_CH4 0
      525 K, temperatureApproach 20
        declared  T_Kp_methanolSynthesis 545, T_Kp_waterGasShift 505,
                  conversion_methanolSynthesis 0.442082369415
      625 K: declared conversion 0.0565289611462; gibbs y_CH4 0.446936366161
      the corners 525/625 K x 0/50 K all run.  (500 K did not when this was
      written -- the complete set's extent Newton stalled; on the ln n solver
      it runs, measured 2026-09-27 at 350-525 K.  The slider keeps its range
      for the reason the lesson's limits give: water condensing in the Gibbs
      column below about 450 K.)
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import { Alert, Anchor, Badge, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  PATHWAYS_LIMITS, PATHWAYS_OPENING, PATHWAYS_QUIZ, PATHWAYS_STEPS,
} from "./declaredPathwaysLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

/** The bundled witness (no leading `tutorials/`). */
export const PATHWAYS_WITNESS =
  "steady/reactors/equil02_methanol_declared_pathways";

/** The three reactors of the witness, in the order the chapter reads them:
 *  every pathway open, every independent reaction declared, one closed. */
export interface PathwayColumn {
  unit: string;
  stream: string;
  label: string;
  what: string;
}

export const PATHWAY_COLUMNS: readonly PathwayColumn[] = [
  { unit: "gibbs", stream: "outGibbs", label: "Gibbs",
    what: "every species, no reaction declared" },
  { unit: "complete", stream: "outComplete", label: "all three reactions",
    what: "methanol synthesis + shift + methanation" },
  { unit: "declared", stream: "outDeclared", label: "methanation omitted",
    what: "methanol synthesis + shift only" },
];

/** The species the table shows, in the order the chapter treats them. */
export const PATHWAY_SPECIES: readonly string[] =
  ["methanol", "CH4", "water", "CO", "CO2", "H2"];

/** The reactions the `declared` reactor carries (its KPI suffixes). */
export const DECLARED_REACTIONS: readonly string[] =
  ["methanolSynthesis", "waterGasShift"];

/** The dict scalars one run writes.  `T` appears three times in the
 *  flowsheet (gibbs, declared, complete -- in that order) and once in the
 *  feed; every slot declares `K`, and the unit is ASSERTED rather than
 *  assumed -- methodRun refuses a mismatch by name.  The approach slot is a
 *  bare number, as the engine reads it. */
export function pathwaysOverrides(T_K: number, dT_K: number): DictOverride[] {
  return [
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K", occurrence: 1 },
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K", occurrence: 2 },
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K", occurrence: 3 },
    { file: "0/feed", key: "T", value: T_K, unit: "K" },
    { file: "system/flowsheetDict", key: "temperatureApproach", value: dT_K, unit: "" },
  ];
}

/** Which side of T a reaction's K was taken on: one subtraction between
 *  two engine numbers. */
export function sideOf(T_Kp: number | null, T: number): "above" | "below" | "at" | null {
  if (T_Kp === null) return null;
  if (T_Kp > T) return "above";
  if (T_Kp < T) return "below";
  return "at";
}

export const T_KNOB: PanelKnob = {
  id: "T", label: "reactor temperature T, all three reactors",
  min: 525, max: 625, step: 25, unit: "K",
  why: "Temperature of the three reactors and of the feed.  The range starts at 525 K, above the "
    + "temperature at which water condenses in the Gibbs reactor (see the limits).",
};

export const DT_KNOB: PanelKnob = {
  id: "dT", label: "approach |ΔT| on the declared reactor (magnitude)",
  min: 0, max: 50, step: 5, unit: "K",
  why: "Declared as a magnitude.  The engine assigns each declared reaction its own sign from the "
    + "way it runs: methanol synthesis runs forward and is exothermic, so its K is taken above T; the "
    + "shift runs backward here, so its K is taken below.",
};

function fmtY(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  if (v === 0) return "0";
  return Math.abs(v) >= 1e-3 ? v.toFixed(4) : v.toExponential(2);
}

function compositionOf(r: RunResult | null, stream: string):
  { [c: string]: number } | null {
  const s = r?.streams.find((x) => x.name === stream);
  return s ? s.composition : null;
}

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

export function DeclaredPathwaysTool(): JSX.Element {
  const [T, setT] = useState(T_KNOB.min);
  const [dT, setDT] = useState(0);

  const ov = useMemo(() => pathwaysOverrides(T, dT), [T, dT]);
  const run = useMethodRun(PATHWAYS_WITNESS, ov, JSON.stringify([T, dT]),
    "choupoSolve");
  const r = run.result;
  const live: EngineRun = {
    mode: "live", case: PATHWAYS_WITNESS, busy: run.busy, runKey: `${T}:${dT}`,
  };
  const decl = r?.kpis?.["declared"] ?? null;
  const pick = (key: string): number | null => {
    const v = decl?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const conversion = pick("conversion_methanolSynthesis");
  const yOf = (unit: string, sp: string): number | null => {
    const col = PATHWAY_COLUMNS.find((c) => c.unit === unit)!;
    const v = compositionOf(r, col.stream)?.[sp];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };

  const table = (
    <Table striped withTableBorder withColumnBorders fz="xs">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>outlet mole fraction</Table.Th>
          {PATHWAY_COLUMNS.map((c) => (
            <Table.Th key={c.unit}>
              {c.label}
              <Text size="xs" c="dimmed" fw={400}>{c.what}</Text>
            </Table.Th>
          ))}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {PATHWAY_SPECIES.map((sp) => (
          <Table.Tr key={sp}>
            <Table.Td>{sp}</Table.Td>
            {PATHWAY_COLUMNS.map((c) => (
              <Table.Td key={c.unit}>
                {fmtY(compositionOf(r, c.stream)?.[sp])}
              </Table.Td>
            ))}
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );

  const alerts = run.err ? (
    <Alert color="red" variant="light" title="The engine stopped the run">
      <Text size="sm">{run.err}</Text>
    </Alert>
  ) : null;

  // ---- the figure and its controls: first on the page -------------------------
  const figureBench = (
    <Stack gap="xs" data-card="declared-pathways-figure">
      <Text size="xs" c="dimmed">
        Outlet mole fractions of one synthesis gas (70 H₂ : 25 CO : 5 CO₂, 50 bar) in the three reactors of
        the witness, at {T} K and an approach of {dT} K on the declared reactor.
      </Text>
      <Box style={{
        display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 250px) 1fr",
      }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="T and |ΔT| as set on the controls" />
          <KnobSlider knob={T_KNOB} value={T} onChange={setT} showWhy />
          <KnobSlider knob={DT_KNOB} value={dT} onChange={setDT} showWhy />
          <PanelNote>
            Witness case <code>tutorials/{PATHWAYS_WITNESS}</code>, run by <code>choupoSolve</code> in the
            browser.  The approach control writes the number of the <code>temperatureApproach 0;</code> that
            the witness declares on its <code>declared</code> reactor; the engine assigns each reaction's
            sign and announces it in the run log.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live}
            note="one Gibbs minimization and two reaction-set solutions in one run of the witness" />
          {run.busy && (
            <Group gap="sm" wrap="nowrap" align="center" mb={6}>
              <Loader size="xs" />
              <Text size="xs" c="dimmed">solving the three reactors…</Text>
            </Group>
          )}
          {table}
          <Group gap="xs" wrap="wrap" mt={8}>
            <Badge variant="light" color="teal" tt="none">
              declared: methanol synthesis converts{" "}
              {conversion === null ? "—" : `${(100 * conversion).toFixed(1)} %`} of the CO fed
            </Badge>
            <Badge variant="light" color="gray" tt="none">T = {T} K · |ΔT| = {dT} K</Badge>
          </Group>
        </Box>
      </Box>
    </Stack>
  );

  // ---- Example 1: the complete set against the Gibbs reactor -------------------
  const relDiff = (sp: string): number | null => {
    const g = yOf("gibbs", sp), c = yOf("complete", sp);
    return g !== null && c !== null && g !== 0 ? Math.abs(c - g) / Math.abs(g) : null;
  };
  const exampleComplete = (
    <Example n={1} title="Complete set against the Gibbs reactor">
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature"]} />
      <OriginMark of="page" arithmetic="relative difference = |y(complete) − y(Gibbs)| / y(Gibbs), species by species" />
      <Text size="sm">
        Outlet mole fractions of the Gibbs reactor and of the equilibrium reactor that declares the three
        independent reactions, at {T} K and 50 bar.
      </Text>
      <Table withTableBorder withColumnBorders fz="xs" data-example-complete="">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>species</Table.Th><Table.Th>y, Gibbs</Table.Th>
            <Table.Th>y, all three reactions</Table.Th><Table.Th>relative difference</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {["methanol", "CH4", "water", "H2"].map((sp) => {
            const d = relDiff(sp);
            return (
              <Table.Tr key={sp}>
                <Table.Td>{sp}</Table.Td>
                <Table.Td>{fmtY(yOf("gibbs", sp))}</Table.Td>
                <Table.Td>{fmtY(yOf("complete", sp))}</Table.Td>
                <Table.Td>{d === null ? "—" : d === 0 ? "0" : d.toExponential(1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Example>
  );

  // ---- Example 2: methanation omitted -----------------------------------------
  const exampleOmitted = (
    <Example n={2} title="Methanation omitted from the list">
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "approach"]} />
      <Text size="sm" data-example-omitted="">
        At {T} K and an approach of {dT} K the Gibbs reactor gives y(CH₄) = {fmtY(yOf("gibbs", "CH4"))} and
        y(methanol) = {fmtY(yOf("gibbs", "methanol"))}; the reactor that omits methanation gives
        y(CH₄) = {fmtY(yOf("declared", "CH4"))} and y(methanol) = {fmtY(yOf("declared", "methanol"))}, with
        {" "}{conversion === null ? "—" : `${(100 * conversion).toFixed(1)} %`} of the CO fed converted to
        methanol.
      </Text>
    </Example>
  );

  // ---- Example 3: the evaluation temperature of each K -------------------------
  const approachRows = DECLARED_REACTIONS.map((rx) => {
    const tkp = pick(`T_Kp_${rx}`);
    //  With no approach active the engine publishes no T_Kp at all: K was
    //  taken at T, and the chapter says so rather than inventing the number.
    const at = tkp ?? (dT === 0 ? T : null);
    const side = sideOf(at, T);
    const ext = pick(`extent_${rx}_kmol_h`);
    return (
      <Text size="sm" key={rx}>
        <code>{rx}</code>: extent {fmtY(ext)} kmol/h
        {" "}({(ext ?? 0) < 0 ? "runs backward" : "runs forward"}),
        K = {fmtY(pick(`Kp_${rx}`))} taken at{" "}
        <b>{at === null ? "—" : `${at.toFixed(0)} K`}</b>
        {side === "above" ? " (above T)" : side === "below" ? " (below T)" : ""}
      </Text>
    );
  });
  const exampleApproach = (
    <Example n={3} title="Evaluation temperature of each equilibrium constant">
      <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "approach"]} />
      <OriginMark of="page" arithmetic="side of T = sign of (T_Kp − T), both published by the engine; a K taken at T itself is reported as unshifted" />
      <Text size="sm">
        Reactor at {T} K with an approach of {dT} K.  Direction, equilibrium constant and the temperature at
        which the constant was taken, for each reaction of the declared list.
      </Text>
      <Box>{approachRows}</Box>
    </Example>
  );

  const related = (
    <Text size="sm" data-related="">
      Related chapters: equilibrium of a single reaction across temperature and pressure (
      <Anchor component="button" type="button"
        onClick={() => setActiveMethodTool("equilibrium-landscapes")}>
        Equilibrium landscapes
      </Anchor>
      ); the origin of synthesis gas and the ratio each product requires (
      <Anchor component="button" type="button"
        onClick={() => setActiveMethodTool("syngas")}>
        Synthesis gas: one gas, many products
      </Anchor>
      ).
    </Text>
  );

  // ---- the chapter: one section per quantity or method, titled by it ----------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => PATHWAYS_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "species-and-reactions", title: titleOf(1),
      pieces: [bench(figureBench), { kind: "step", n: 1 }] },
    { id: "independent-reactions", title: titleOf(2),
      pieces: [{ kind: "step", n: 2 }, bench(exampleComplete)] },
    { id: "constrained-minimum", title: titleOf(3),
      pieces: [{ kind: "step", n: 3 }, bench(exampleOmitted)] },
    { id: "approach-temperature", title: titleOf(4),
      pieces: [{ kind: "step", n: 4 }, bench(exampleApproach)] },
    { id: "gibbs-bound", title: titleOf(5),
      pieces: [{ kind: "step", n: 5 }, bench(related)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Equilibrium over declared reactions",
    question: PATHWAYS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Synthesis gas at {T} K and 50 bar: methanol conversion {conversion === null ? "—" : conversion.toFixed(3)}
          {" "}with methanation omitted, y(CH₄) = {fmtY(yOf("gibbs", "CH4"))} with every pathway open.
        </Text>
        <OriginMark of={["engine", "assumption"]} run={live} set={["temperature", "approach"]} />
      </Group>
    ),
    steps: PATHWAYS_STEPS, quiz: PATHWAYS_QUIZ, limits: PATHWAYS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="declared-pathways" doc={doc} alerts={alerts} />;
}

export default DeclaredPathwaysTool;
