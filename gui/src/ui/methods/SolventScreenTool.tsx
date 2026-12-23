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
  SolventScreenTool -- the chapter "Every solvent in the catalogue" (tool id
  `solvent-screen`, BACKLOG C766).  The engine's `solventScreen` operation runs
  in the browser (choupoProps) on the bundled case
  props/solvents/solvent04_screen_polystyrene; the reader picks the solute (a
  word override of the op's `target`) and, for a solute without a measured
  radius, the radius (a scalar override of the op's `R0`).  Every distance, RED
  and blend row is the engine's CSV; the page's own arithmetic (one distance and
  one blend recomputed by hand) is marked `page`, and the counts are of rows.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import { soluteInSearch } from "./solventScreenSeed.js";
import { Box, Group, Loader, Select, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { tutorialByName } from "../../cases/tutorials.js";
import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { caseComponentRecord } from "../../case/caseRecordRead.js";
import { inkVar } from "../../theme/inks.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { SOLVENT_SCREEN_LIMITS, SOLVENT_SCREEN_OPENING, SOLVENT_SCREEN_QUIZ, SOLVENT_SCREEN_STEPS } from "./solventScreenLesson.js";
import { pureRow, readScreenCsv, rowLabel, solventName, type ScreenRow, type ScreenTable } from "./solventScreenRead.js";
import { readHansenRecord } from "./solventMixtureRead.js";
import { distance, mixTriple, type Triple } from "./solventMixtureHand.js";
import { BlendPlaneFigure, DistanceMapFigure } from "./SolventScreenFigures.js";

/** The bundled case the chapter runs and the CSV its propsDict declares. */
export const SCREEN_WITNESS = "props/solvents/solvent04_screen_polystyrene";
export const SCREEN_CSV = "solvent_screen.csv";
/** The solute the case ships with: its radius is a record's measurement. */
export const MEASURED_SOLUTE = "polystyrene";
/** The engine reads R0 in Pa^1/2; the page's control is in MPa^1/2. */
const PA_PER_MPA = 1000;

/** The engine's words of the one-liquid column, as the table prints them. */
const ONE_LIQUID_WORDS: Readonly<Record<string, string>> = { notChecked: "not checked", twoPhase: "two phases" };

const INK = "var(--mantine-color-dimmed)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

const fmt = (x: number, d = 2): string => (Number.isFinite(x) ? x.toFixed(d) : "\u2014");

const Waiting = ({ what }: { what: string }): JSX.Element => (
  <Group gap={8}><Loader size="xs" /><Text size="sm" c="dimmed">{what}</Text></Group>
);

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** A bar of RED, drawn to the scale of its own maximum; a row inside the sphere is green. */
function RedBar({ red, max }: { red: number; max: number }): JSX.Element {
  const w = Number.isFinite(red) && max > 0 ? Math.min(1, red / max) * 100 : 0;
  return (
    <Box style={{ width: 90, height: 8, background: "var(--mantine-color-default-border)" }}>
      <Box style={{ width: `${w}%`, height: 8, background: red < 1 ? inkVar.success : INK }} />
    </Box>
  );
}

function BlendTableView({ rows }: { rows: ScreenRow[] }): JSX.Element {
  return (
    <PanTable>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>rank</Table.Th><Table.Th>blend (volume fractions)</Table.Th><Table.Th>δd</Table.Th>
          <Table.Th>δp</Table.Th><Table.Th>δh</Table.Th><Table.Th>Ra</Table.Th><Table.Th>RED</Table.Th>
          <Table.Th>one liquid?</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((r) => (
          <Table.Tr key={`${r.kind}${r.rank}`}>
            <Table.Td>{r.rank}</Table.Td><Table.Td>{rowLabel(r)}</Table.Td>
            <Table.Td>{fmt(r.dD)}</Table.Td><Table.Td>{fmt(r.dP)}</Table.Td><Table.Td>{fmt(r.dH)}</Table.Td>
            <Table.Td>{fmt(r.Ra, 3)}</Table.Td><Table.Td>{fmt(r.RED, 3)}</Table.Td><Table.Td>{ONE_LIQUID_WORDS[r.oneLiquid] ?? r.oneLiquid}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
}

export function SolventScreenTool(): JSX.Element {
  const [solute, setSolute] = useState<string>(MEASURED_SOLUTE);
  const [radius, setRadius] = useState(5);
  const [shown, setShown] = useState(15);

  //  The shipped case, untouched: the measured solute, and the triple of every catalogue solvent.
  const base = useMethodRun(SCREEN_WITNESS, [], "", "choupoProps");
  const baseTable: ScreenTable = useMemo(
    () => readScreenCsv(base.result?.csvFiles?.[SCREEN_CSV] ?? ""), [base.result]);

  //  The reader's run: the op's `target`, and its `R0` for a solute without a measured radius.
  const measured = solute === MEASURED_SOLUTE;
  const overrides: DictOverride[] = measured ? [] : [
    { file: "system/propsDict", key: "target", word: solute },
    { file: "system/propsDict", key: "R0", value: radius * PA_PER_MPA, unit: "" },
  ];
  const run = useMethodRun(SCREEN_WITNESS, overrides, measured ? "" : `${solute}|${radius}`, "choupoProps");
  const table: ScreenTable = useMemo(
    () => readScreenCsv(run.result?.csvFiles?.[SCREEN_CSV] ?? ""), [run.result]);
  const ready = table.pure.length > 0 && baseTable.pure.length > 0;

  //  The solute's own triple: the record for the measured one, the shipped run's row for a solvent.
  const raw = tutorialByName(SCREEN_WITNESS)?.files.rawFiles;
  const rec = readHansenRecord(caseComponentRecord(raw, MEASURED_SOLUTE));
  const baseRow = pureRow(baseTable, solute);
  const soluteTriple: Triple | null = measured
    ? (rec ? { dD: rec.dD, dP: rec.dP, dH: rec.dH } : null)
    : (baseRow ? { dD: baseRow.dD, dP: baseRow.dP, dH: baseRow.dH } : null);
  const R0 = measured ? (rec?.R0 ?? NaN) : radius;

  const options = useMemo(
    () => [MEASURED_SOLUTE, ...baseTable.pure.map((r) => r.solvents[0]!).sort()], [baseTable]);
  //  SEEDED FROM THE ADDRESS (`&solute=`, the Explorer's link): taken once, and only when the
  //  catalogue's screen lists that name; any other word leaves the shipped solute.
  const seed = useMemo(() => (typeof window === "undefined" ? "" : soluteInSearch(window.location.search)), []);
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || !seed || options.length <= 1) return;
    setSeeded(true);
    if (options.includes(seed)) setSolute(seed);
  }, [seeded, seed, options]);
  const inside = table.pure.filter((r) => r.RED < 1).length;
  const maxRed = table.pure.reduce((m, r) => Math.max(m, r.RED), 0);

  // ---- the controls ---------------------------------------------------------------------------
  const controls = (
    <Box p="xs" style={CARD} data-controls="">
      <OriginMark of={["engine", "assumption"]}
        note="the screen is the engine's solventScreen run in the browser; the solute and, where the record has none, the radius are the reader's inputs"
        assumed={measured ? undefined : "the radius of a solute whose record carries none"}
        set={["solute", "radius"]} />
      <Group align="flex-end" wrap="wrap" mt={6}>
        <Select label="Solute" data={options.map((o) => ({ value: o, label: solventName(o) }))} value={solute} searchable
          onChange={(v) => v && setSolute(v)} style={{ minWidth: 220 }} data-solute="" />
        {measured ? (
          <Text size="sm" c="dimmed" style={{ flex: 1, minWidth: 220 }}>
            Radius R0 = {fmt(R0, 3)} MPa½, read from the record of the solute (a measured value, Hansen 1967).
          </Text>
        ) : (
          <Box style={{ flex: 1, minWidth: 220 }}>
            <Text size="sm">Radius R0 = {fmt(radius, 1)} MPa½ (the reader's assumption)</Text>
            <Slider min={1} max={12} step={0.5} value={radius} onChange={setRadius} data-radius="" />
          </Box>
        )}
        <Box style={{ flex: 1, minWidth: 200 }}>
          <Text size="sm">Rows shown: {shown}</Text>
          <Slider min={5} max={Math.max(5, table.pure.length)} step={1} value={shown} onChange={setShown} />
        </Box>
      </Group>
      {run.err && <Text size="sm" c="red" mt={4}>The engine stopped this run: {run.err}</Text>}
    </Box>
  );

  const openingNumber = ready ? (
    <Box data-opening-number="">
      <OriginMark of={["engine", "page"]} arithmetic="a count of the rows of the CSV whose RED is below 1"
        note={`the CSV of the solventScreen run for ${solventName(solute)}`} />
      <Text size="sm">
        For {solventName(solute)}, {inside} of the {table.pure.length} solvents of the catalogue lie inside the sphere
        (RED below 1); the nearest is {solventName(table.pure[0]!.solvents[0]!)} at RED {fmt(table.pure[0]!.RED, 3)}.
      </Text>
    </Box>
  ) : <Waiting what="Running the solventScreen operation with choupoProps in the browser." />;

  // ---- Example 2: the ranked list --------------------------------------------------------------
  const exList = (
    <Example n={2} title="Every solvent of the catalogue, ranked">
      <OriginMark of={["engine"]} note="the pure rows of the CSV: the parameters, the engine's distance and RED, in the engine's order" />
      {ready ? (
        <PanTable>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>rank</Table.Th><Table.Th>solvent</Table.Th><Table.Th>δd</Table.Th><Table.Th>δp</Table.Th>
              <Table.Th>δh</Table.Th><Table.Th>Ra</Table.Th><Table.Th>RED</Table.Th><Table.Th>RED, drawn</Table.Th>
              <Table.Th>position</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {table.pure.slice(0, shown).map((r) => (
              <Table.Tr key={r.solvents[0]}>
                <Table.Td>{r.rank}</Table.Td><Table.Td>{solventName(r.solvents[0]!)}</Table.Td>
                <Table.Td>{fmt(r.dD)}</Table.Td><Table.Td>{fmt(r.dP)}</Table.Td><Table.Td>{fmt(r.dH)}</Table.Td>
                <Table.Td>{fmt(r.Ra, 3)}</Table.Td><Table.Td>{fmt(r.RED, 3)}</Table.Td>
                <Table.Td><RedBar red={r.RED} max={maxRed} /></Table.Td>
                <Table.Td>{r.RED < 1 ? "inside" : "outside"}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      ) : <Waiting what="Waiting for the engine rows." />}
    </Example>
  );

  // ---- Example 1: one distance by hand -----------------------------------------------------------
  const best = table.pure[0];
  const exHand = (
    <Example n={1} title="The best solvent's distance, recomputed from its triple">
      <OriginMark of={["engine", "page"]}
        arithmetic="Ra² = 4 (δd − δd0)² + (δp − δp0)² + (δh − δh0)², then the square root"
        note="the triples are the engine's rows (the solute's from its record or its row of the shipped run); the engine's Ra is printed beside the hand value" />
      {ready && best && soluteTriple ? (
        <Text size="sm" data-example-hand="">
          {solventName(best.solvents[0]!)} at ({fmt(best.dD)}, {fmt(best.dP)}, {fmt(best.dH)}) against {solventName(solute)} at
          ({fmt(soluteTriple.dD)}, {fmt(soluteTriple.dP)}, {fmt(soluteTriple.dH)}) gives Ra =
          {" "}{fmt(distance({ dD: best.dD, dP: best.dP, dH: best.dH }, soluteTriple), 3)} MPa½ by hand; the
          engine prints {fmt(best.Ra, 3)} MPa½, and RED = {fmt(best.Ra, 3)} / {fmt(R0, 3)} = {fmt(best.RED, 3)}.
        </Text>
      ) : <Waiting what="Waiting for the engine rows." />}
    </Example>
  );

  // ---- Example 3: the blends ----------------------------------------------------------------------
  const b2 = table.blend2[0];
  const handBlend = (() => {
    if (!b2 || !soluteTriple) return null;
    const a = pureRow(table, b2.solvents[0]!) ?? pureRow(baseTable, b2.solvents[0]!);
    const c = pureRow(table, b2.solvents[1]!) ?? pureRow(baseTable, b2.solvents[1]!);
    if (!a || !c) return null;
    const m = mixTriple({ dD: a.dD, dP: a.dP, dH: a.dH }, { dD: c.dD, dP: c.dP, dH: c.dH }, b2.phi[1]!);
    return { a, c, m, Ra: distance(m, soluteTriple) };
  })();
  const exBlend = (
    <Example n={3} title="The best blends of two and of three">
      <OriginMark of={["engine", "page"]}
        arithmetic="the volume-fraction average of the two parents' triples, then the distance of the average"
        note="the rows are the engine's; the average of the best pair is recomputed by the page from the parents' rows" />
      {ready ? (
        <>
          <Text size="sm" fw={600}>Pairs</Text>
          <BlendTableView rows={table.blend2} />
          <Text size="sm" fw={600}>Triples</Text>
          <BlendTableView rows={table.blend3} />
          {b2 && handBlend && (
            <Text size="sm" data-example-blend="">
              The best pair, {rowLabel(b2)}, averages to ({fmt(handBlend.m.dD)}, {fmt(handBlend.m.dP)},
              {" "}{fmt(handBlend.m.dH)}) by hand; the engine's row prints ({fmt(b2.dD)}, {fmt(b2.dP)}, {fmt(b2.dH)}).
              The distance of the average is {fmt(handBlend.Ra, 3)} MPa½ by hand and {fmt(b2.Ra, 3)} in the
              engine's row.  The parents stand at RED {fmt(handBlend.a.RED, 3)} and {fmt(handBlend.c.RED, 3)}:
              {" "}{[handBlend.a, handBlend.c].every((p) => p.RED >= 1)
                ? "both outside the sphere, and the blend between them inside."
                : "at least one parent is inside the sphere."}
            </Text>
          )}
        </>
      ) : <Waiting what="Waiting for the engine rows." />}
    </Example>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const map = ready && soluteTriple && Number.isFinite(R0) ? [bench(
    <DistanceMapFigure rows={table.pure} solute={soluteTriple} name={solventName(solute)} R0={R0}
      mark={<OriginMark of={["engine", "page"]} set={["solute", "radius"]} arithmetic="abscissa = 2 (δd − δd0); ordinate = square root of (δp − δp0)² + (δh − δh0)²"
        note="the triples and the distances are the rows of the CSV" />} />)] : [];
  const plane = b2 && handBlend && soluteTriple && Number.isFinite(R0)
    ? [bench(<BlendPlaneFigure pair={b2} parents={[handBlend.a, handBlend.c]} solute={soluteTriple} name={solventName(solute)} R0={R0} />)] : [];

  const blocks: LessonBlock[] = [
    { id: "question", title: SOLVENT_SCREEN_STEPS[0]!.title,
      pieces: [{ kind: "bench", node: controls } as Piece, { kind: "step", n: 1 }] },
    { id: "distance", title: SOLVENT_SCREEN_STEPS[1]!.title, pieces: [{ kind: "step", n: 2 }, ...map, { kind: "bench", node: exHand }] },
    { id: "ranking", title: SOLVENT_SCREEN_STEPS[2]!.title, pieces: [{ kind: "step", n: 3 }, { kind: "bench", node: exList }] },
    { id: "blends", title: SOLVENT_SCREEN_STEPS[3]!.title, pieces: [{ kind: "step", n: 4 }, ...plane, { kind: "bench", node: exBlend }] },
    { id: "open", title: SOLVENT_SCREEN_STEPS[4]!.title, pieces: [{ kind: "step", n: 5 }] },
  ];
  const doc: LessonDoc = {
    form: "handbook",
    title: "Every solvent in the catalogue",
    question: SOLVENT_SCREEN_OPENING,
    openingNumber,
    steps: SOLVENT_SCREEN_STEPS, quiz: SOLVENT_SCREEN_QUIZ, limits: SOLVENT_SCREEN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="solvent-screen" doc={doc} />;
}

export default SolventScreenTool;
