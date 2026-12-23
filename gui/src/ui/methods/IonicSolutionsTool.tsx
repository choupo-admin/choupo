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


/*---------------------------------------------------------------------------*\
  IonicSolutionsTool -- the chapter "Ionic solutions", the entry chapter of the
  sub-branch "Electrolyte solutions" of Thermodynamics (tool id
  `ionic-solutions`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P6), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: say what an ion adds to a balance and to a scale of
  composition (the charge balance, the molality, the ionic strength, the mean
  activity coefficient, the pH) and read them on one dilute salt.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  One live run (the chapter's
  facts module names it).  The totals formed from the species, the two charge
  sums, the ionic strength, the activities, the mean coefficient, the pH formed
  from the activity and the three problems are the page's declared arithmetic,
  marked so.  No activity coefficient and no equilibrium is evaluated.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import { IonCloudFigure, SpeciesScaleFigure } from "./ionicSolutionsFigures.js";
import {
  IONIC_LIMITS, IONIC_OPENING, IONIC_PROBLEMS, IONIC_PROBLEM_DATA, IONIC_STEPS, IONIC_VARIANTS,
} from "./ionicSolutionsLesson.js";
import {
  ANALYSIS_NACL, IONIC_CASE, MASTERS, SPECIES, activity, charges, hydroxideExcess, ionicStrength, logSentences, masterTotal,
  meanGamma, pHFromActivity, solution, solveAcid, solveNeutral, solveStrength, type Solution,
} from "./ionicSolutionsFacts.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

export const IONIC_THEORY_LABEL = "sec:ionic-solutions";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function liveRun(c: string, busy: boolean, key: string): EngineRun { return { mode: "live", case: c, busy, runKey: key }; }

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, busy, arithmetic, children }: {
  id: string; title: string; busy: boolean; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(IONIC_CASE, busy, id)} note="the values marked engine are results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every sum, product and logarithm marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- the cards -----------------------------------------------------------------------

function SpeciesCard({ s, log, busy }: { s: Solution | null; log: ReturnType<typeof logSentences>; busy: boolean }): JSX.Element {
  return (
    <Frame id="species" title="Example 1. The species of a sodium chloride solution (engine run)" busy={busy}
      arithmetic="no arithmetic: each molality and each activity coefficient is the engine's own">
      {SPECIES.flatMap((sp) => [
        <Row key={`${sp.id}m`} what={`molality of ${sp.label}`} value={g6(s?.m[sp.id])} unit="mol/kg" by="engine" />,
        <Row key={`${sp.id}g`} what={`activity coefficient of ${sp.label}`} value={g6(s?.gamma[sp.id])} unit="-" by="engine" />,
      ])}
      <Table.Tr data-number-of="engine"><Table.Td colSpan={4} data-log-line="system">
        <Text size="xs" span>The engine's own sentence: </Text><Text size="xs" span ff="monospace">{log.system ?? "—"}</Text>
      </Table.Td></Table.Tr>
    </Frame>
  );
}

function BalanceCard({ s, busy }: { s: Solution | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="balances" title="Example 2. The two master totals formed from the species (engine run)" busy={busy}
      arithmetic="for each master total, the sum over the species of the units it holds times the molality of the species">
      {MASTERS.flatMap((k) => [
        <Row key={`${k.id}t`} what={`${k.label} total formed from the species`} value={g6(s ? masterTotal(s, k.id) : null)} unit="mol/kg" by="page" />,
      ])}
      <Row what="analysis declared by the case, each total" value={g6(ANALYSIS_NACL)} unit="mol/kg" by="page" />
    </Frame>
  );
}

function ChargeCard({ s, log, busy }: { s: Solution | null; log: ReturnType<typeof logSentences>; busy: boolean }): JSX.Element {
  const c = s ? charges(s) : null;
  return (
    <Frame id="charge" title="Example 3. The charge balance (engine run)" busy={busy}
      arithmetic="the charge number times the molality of each cation, added; the same for each anion; their difference">
      <Row what="positive charge, sum of z m over the cations" value={g6(c?.positive)} unit="eq/kg" by="page" />
      <Row what="negative charge, sum of |z| m over the anions" value={g6(c?.negative)} unit="eq/kg" by="page" />
      <Row what="difference, positive less negative" value={c ? c.difference.toExponential(1) : "—"} unit="eq/kg" by="page" />
      <Row what="residual of the charge balance, relative, as the engine prints it" value={g3(s?.chargeResidual)} unit="-" by="engine" />
      <Table.Tr data-number-of="engine"><Table.Td colSpan={4} data-log-line="charge">
        <Text size="xs" span>The engine's own sentence: </Text><Text size="xs" span ff="monospace">{log.charge ?? "—"}</Text>
      </Table.Td></Table.Tr>
    </Frame>
  );
}

function ActivityCard({ s, busy }: { s: Solution | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="activities" title="Example 4. From molality to activity (engine run)" busy={busy}
      arithmetic="the activity coefficient times the molality, over the standard molality of one mole per kilogram">
      <Row what="molality of Na+" value={g6(s?.m.Na)} unit="mol/kg" by="engine" />
      <Row what="activity coefficient of Na+" value={g6(s?.gamma.Na)} unit="-" by="engine" />
      <Row what="activity of Na+" value={g6(s ? activity(s, "Na") : null)} unit="-" by="page" />
      <Row what="molality of Cl-" value={g6(s?.m.Cl)} unit="mol/kg" by="engine" />
      <Row what="activity coefficient of Cl-" value={g6(s?.gamma.Cl)} unit="-" by="engine" />
      <Row what="activity of Cl-" value={g6(s ? activity(s, "Cl") : null)} unit="-" by="page" />
    </Frame>
  );
}

function StrengthCard({ s, busy }: { s: Solution | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="strength" title="Example 5. Ionic strength and the mean coefficient (engine run)" busy={busy}
      arithmetic="half the sum of the charge number squared times the molality over the ions; the geometric mean of the two coefficients">
      <Row what="ionic strength" value={g6(s?.I)} unit="mol/kg" by="engine" />
      <Row what="ionic strength formed from the molalities" value={g6(s ? ionicStrength(s) : null)} unit="mol/kg" by="page" />
      <Row what="mean ionic activity coefficient of NaCl" value={g6(s ? meanGamma(s.gamma.Na, s.gamma.Cl) : null)} unit="-" by="page" />
      <Row what="water activity" value={g6(s?.aw)} unit="-" by="engine" />
    </Frame>
  );
}

function PhCard({ s, busy }: { s: Solution | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="ph" title="Example 6. The pH is the activity of the hydrogen ion (engine run)" busy={busy}
      arithmetic="the activity coefficient times the molality of H+, its negative decimal logarithm, and the difference of two molalities">
      <Row what="molality of H+" value={g6(s?.m.H)} unit="mol/kg" by="engine" />
      <Row what="activity coefficient of H+" value={g6(s?.gamma.H)} unit="-" by="engine" />
      <Row what="pH formed from the activity of H+" value={g6(s ? pHFromActivity(s) : null)} unit="-" by="page" />
      <Row what="pH solved by the engine" value={g6(s?.pH)} unit="-" by="engine" />
      <Row what="molality of OH- less molality of H+" value={g6(s ? hydroxideExcess(s) : null)} unit="mol/kg" by="page" />
      <Row what="molality of the neutral pair HCl(aq)" value={g6(s?.m.HClaq)} unit="mol/kg" by="engine" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each case are the page's, written from the chapter" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr><Table.Th>question</Table.Th><Table.Th>what changes</Table.Th><Table.Th>chapter</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {IONIC_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.question}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.answer}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.chapters.length > 0 ? v.chapters.map((c) => label(c)).join(", ") : v.where}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems ---------------------------------------------------------------------

const f3 = (v: number): string => v.toFixed(3);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const st = solveStrength(), ne = solveNeutral(), ac = solveAcid();
  const R = IONIC_PROBLEM_DATA;
  return {
    1: {
      lines: [
        `Molalities: ${st.ions.map((i) => `${i.name} ${f3(i.m)} mol/kg (z = ${i.z})`).join("; ")}.`,
        `I = 1/2 Σ z² m = ${f3(st.I)} mol/kg.  With the calcium chloride replaced by the same molality of sodium chloride: ${f3(st.Ireplaced)} mol/kg.`,
        "The divalent cation counts four times its molality, and it brings twice as many anions: the same molality of salt gives a larger ionic strength.",
      ],
      error: "Taking the molality of calcium chloride as the molality of the chloride ion forgets that one formula unit gives two.",
    },
    2: {
      lines: [
        `Positive charge: ${R.neutral.cations.map((c) => `${c.z} × ${c.m}`).join(" + ")} = ${f3(ne.positive)} eq/kg; negative charge of the sulfate: ${R.neutral.anions[0]!.z} × ${R.neutral.anions[0]!.m} = ${f3(ne.negativeKnown)} eq/kg.`,
        `Chloride closes the difference: ${f3(ne.gapIon)} mol/kg.`,
        "A negative answer would mean that the analysis is wrong or that an ion was left out of it: electroneutrality cannot be met by any molality of chloride.",
      ],
      error: "Counting the sulfate with a charge of one gives a chloride that is too large by the molality of the sulfate.",
    },
    3: {
      lines: [
        `Molality: (${R.acid.grams} / ${R.acid.M}) mol over ${R.acid.water_g / 1000} kg = ${f4(ac.molality)} mol/kg.  The mass of the solvent, not of the solution, is in the denominator.`,
        `pH = −log₁₀(γ m) = ${f4(ac.pHActivity)}; from the molality alone ${f4(ac.pHConcentration)}.  A coefficient below one lowers the activity and raises the pH.`,
        `γ± = (${R.acid.gamma_Na} × ${R.acid.gamma_Cl})^(1/2) = ${f4(ac.mean)}.`,
      ],
      error: "Dividing by the mass of the solution, or by its volume taken as the volume of the water, gives a number that is not a molality.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>full dissociation in the first problem; the coefficients of the third as given</>}
        arithmetic="the ionic strength, the charge balance, the molality, the pH and the mean coefficient as defined in the sections above, evaluated on the numbers of each statement"
        note="the problems are on solutions that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {IONIC_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function ionicBlocks(parts: {
  species: React.ReactNode; balances: React.ReactNode; charge: React.ReactNode; activities: React.ReactNode;
  strength: React.ReactNode; ph: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: IONIC_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("species", 1, bench(parts.species)),
    section("balances", 2, bench(parts.balances)),
    section("charge", 3, bench(parts.charge)),
    section("molality", 4, bench(parts.activities)),
    section("strength", 5, bench(parts.strength)),
    section("ph", 6, bench(parts.ph)),
    section("divides", 7, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface IonicRuns { nacl?: RunResult | null }

export function IonicSolutionsTool({ results }: { results?: IonicRuns } = {}): JSX.Element {
  const live = results === undefined;
  const run = useMethodRun(live ? IONIC_CASE : null, [], "", "choupoProps");
  const r = live ? run.result : results?.nacl;
  const s = solution(r);
  const log = logSentences(r);
  const busy = live && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Ionic solutions",
    question: IONIC_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          A solution of {g4(ANALYSIS_NACL)} mol/kg of sodium chloride in water has an ionic strength of {g6(s?.I)} mol/kg and a pH of {g6(s?.pH)}, found from the charge balance.
        </Text>
        <OriginMark of="engine" run={liveRun(IONIC_CASE, busy, `open:${s?.pH ?? "-"}`)} />
      </Group>
    ),
    steps: IONIC_STEPS,
    quiz: [],
    limits: IONIC_LIMITS,
    blocks: ionicBlocks({
      species: <SpeciesCard s={s} log={log} busy={busy} />,
      balances: <BalanceCard s={s} busy={busy} />,
      charge: (
        <Stack gap="sm">
          <ChargeCard s={s} log={log} busy={busy} />
          <SpeciesScaleFigure s={s} mark={<><OriginMark of="engine" run={liveRun(IONIC_CASE, busy, "scale")} note="the five molalities of the run" />
            <OriginMark of="page" arithmetic="ratio of the molalities of Na+ and H+; difference of those of OH- and H+" /></>} />
        </Stack>
      ),
      activities: <ActivityCard s={s} busy={busy} />,
      strength: (
        <Stack gap="sm">
          <IonCloudFigure s={s} mark={<><OriginMark of="engine" run={liveRun(IONIC_CASE, busy, "cloud")} note="the molality and the activity coefficient of Na+" />
            <OriginMark of="page" arithmetic="activity = coefficient times molality over the standard molality" /></>} />
          <StrengthCard s={s} busy={busy} />
        </Stack>
      ),
      ph: <PhCard s={s} busy={busy} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="ionic-solutions" doc={doc} />;
}

export default IonicSolutionsTool;
