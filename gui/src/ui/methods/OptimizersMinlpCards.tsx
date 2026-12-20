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
  OptimizersMinlpCards -- the exhibits of the group "Integer decisions (MINLP)"
  of the `optimizers` chapter (BACKLOG C1001; design
  docs/design/c1001-minlp-section.md).

  Every number drawn here is read through optimizersMinlpFacts.ts: golden rows
  of five shipped cases and two recorded runs (origin: engine), sums, ratios
  and counts of them (origin: page), the column of the 1993 paper (origin:
  reference).  Two boxes are SLOTS, named and empty: the engine's product over
  several integer variables and MT1 after its repair; both wait for lote 44.
\*---------------------------------------------------------------------------*/

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import type { EngineRun } from "./origin.js";
import { Cites } from "./OptimizersRelaxationFigures.js";
import { INTEGER_FAMILIES, MINLP_PROBLEMS, MINLP_RECALL, MT1_LOG } from "./optimizersLesson.js";
import {
  MINLP_CASE_DIR, MINLP_GENERATOR, MINLP_TABLE as T, MT1_PAPER, enumerationAgainstMads, f3, halfTray, integerCosts, mt1Counts,
  mt1Facts, mt1Split, mt1Start, mt1Visited, optim06BoxValues, stageBlock, thousands,
} from "./optimizersMinlpFacts.js";

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;
const SLOT = { border: "1px dashed var(--mantine-color-default-border)", borderRadius: 6 } as const;
const ACCENT = "var(--mantine-color-teal-6)";
const WARN = "var(--mantine-color-orange-6)";
const TEXT = "var(--mantine-color-text)";
const INK = "var(--mantine-color-dimmed)";

/** The engine build whose native runs the generator recorded (the two scratch runs of the table). */
export const MINLP_RECORD_COMMIT = "8d8511ff83";
const recorded = (c: string): EngineRun => ({ mode: "recorded", case: "steady/optimisation/" + c, commit: MINLP_RECORD_COMMIT });
const golden = (names: string): string => `golden rows of ${names} (${MINLP_CASE_DIR}<case>/expected), read by ${MINLP_GENERATOR}`;

function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-minlp-card={id}>
      <Title order={5}>{title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** A named, empty slot: what will stand here and what it waits for. */
function Slot({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={SLOT} data-minlp-slot={id}>
      <Text size="sm" fw={700}>{title}</Text>
      <Text size="sm" c="dimmed">{children}</Text>
    </Box>
  );
}

// ---- step 20: three cases, split into their two kinds of decision ------------------------------------------

export function MinlpCasesCard(): JSX.Element {
  const c = mt1Counts(), g = T.golden, d6 = T.declared.optim06, m = mt1Facts();
  const rows = [
    { id: "optim06", method: "sqp, the integer enumerated", integer: `stage count in ${d6.nStagesMin}..${d6.nStagesMax}`, continuous: `reflux ratio in [${d6.refluxMin}, ${d6.refluxMax}]`,
      result: `${g.optim06.nStages} stages, R ${g.optim06.R.toFixed(4)}` },
    { id: "optim07", method: "mads, one run", integer: `stage count in ${d6.nStagesMin}..${d6.nStagesMax}`, continuous: `reflux ratio in [${d6.refluxMin}, ${d6.refluxMax}]`,
      result: `${g.optim07.nStages} stages, R ${g.optim07.R.toFixed(4)}` },
    { id: "optim14", method: "columnRelaxation", integer: `stage count in ${c.stageCountMin}..${c.stageCountMax} and the stage of each of ${c.feedCandidates.length} feeds`,
      continuous: "reflux ratio and distillate rate", result: `${m.nStages} stages, feed on stage ${m.feedStageTop} from the top, R ${m.R.toFixed(4)}` },
  ];
  return (
    <Frame id="cases" title="Three shipped cases as mixed-integer programs">
      <OriginMark of={["engine", "page"]} note={golden("optim06, optim07 and optim14") + "; the boxes are the cases' own outerDict and flowsheetDict lists; the count of columns is the page's enumeration by the engine's rule"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-cases="">
          <Table.Thead><Table.Tr><Table.Th>case</Table.Th><Table.Th>integer decisions y</Table.Th><Table.Th>continuous decisions x</Table.Th><Table.Th>method declared</Table.Th><Table.Th>golden result</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.id}><Table.Td>{T.cases[r.id as "optim06"]}</Table.Td><Table.Td>{r.integer}</Table.Td><Table.Td>{r.continuous}</Table.Td><Table.Td>{r.method}</Table.Td><Table.Td>{r.result}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-minlp-space="">
        The integer space of optim14 as posed: a {c.nSuperstructure}-stage superstructure with the reflux on any of {c.refluxCandidates} candidate stages and each feed on any of {c.feedCandidates[0]}.
        An ordinary column of N stages has N - 2 admissible positions for each feed, so the columns number 1 + 4 + 9 + ... + {(c.stageCountMax - 2) ** 2} = {thousands(c.columns)}
        {" "}(closed form {c.stageCountMax - 2} x {c.stageCountMax - 1} x {2 * (c.stageCountMax - 2) + 1} / 6 = {thousands(c.byFormula)}).
        The relaxation exchanges them for {c.relaxationVariables} continuous variables: {c.declaredVariables} declared, {c.refluxCandidates} reflux shares and {c.feedCandidates.join(" + ")} feed shares, as the run lists them.
      </Text>
      <Cites ids={["optim07", "optim14", "relaxAdmissible"]} />
    </Frame>
  );
}

// ---- step 21: the count of equations and the recorded run of 12.5 -------------------------------------------

export function HalfTrayCard(): JSX.Element {
  const h = halfTray();
  const lo = stageBlock(Math.trunc(h.written)), hi = stageBlock(Math.trunc(h.written) + 1);
  return (
    <Frame id="half-tray" title={`A stage count of ${h.written}, as the engine ran it`}>
      <OriginMark of="page" note="the textbook count of one equilibrium stage, 2c + 3 unknowns and as many equations, times the number of stages; c is the number of components of optim06's feed" />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-blocks="">
          <Table.Thead><Table.Tr><Table.Th>stages N</Table.Th><Table.Th>components c</Table.Th><Table.Th>unknowns per stage</Table.Th><Table.Th>equations of the stage blocks</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {[[Math.trunc(h.written), lo], [Math.trunc(h.written) + 1, hi]].map(([n, b]) => {
              const blk = b as ReturnType<typeof stageBlock>;
              return <Table.Tr key={String(n)}><Table.Td>{String(n)}</Table.Td><Table.Td>{blk.components}</Table.Td><Table.Td>{blk.perStage}</Table.Td><Table.Td>{blk.unknowns}</Table.Td></Table.Tr>;
            })}
            <Table.Tr><Table.Td>{h.written}</Table.Td><Table.Td>{lo.components}</Table.Td><Table.Td>{lo.perStage}</Table.Td><Table.Td>a system of neither size</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Box data-minlp-half-tray="">
        <OriginMark of="engine" run={recorded(T.halfTray.case)} note={`recorded native run of a scratch copy of ${T.halfTray.case} (${T.halfTray.edit}), by ${MINLP_GENERATOR}; --check runs it again`} />
        <Text size="sm">
          Written: nStages {h.written}.  Result of the run: nStages {h.nStages}, feedStage {h.feedStage}, exit code {h.exitCode}; lines of the output that name the fraction: {h.linesNamingTheCount}.
          The engine reads the whole part of the count and simulates the column of {h.nStages} stages.
        </Text>
      </Box>
      <Cites ids={["stageCountRead", "enumeration"]} />
    </Frame>
  );
}

// ---- step 22: a fractional count by hand, and the corners ----------------------------------------------------

export function RelaxationStartCard(): JSX.Element {
  const s = mt1Start(), c = mt1Counts(), g = T.golden;
  return (
    <Frame id="relaxation-start" title="A fractional stage count computed by hand">
      <OriginMark of={["engine", "page"]} note={`the start listed by the recorded head of the run of ${T.mt1Head.case} (reflux shares on stages ${T.mt1Head.shares.reflux.first} to ${T.mt1Head.shares.reflux.last}, reflux ratio ${s.refluxStart}); the mean and the sum are the page's`} />
      <Text size="sm" data-minlp-start="">
        Equal reflux shares on stages 1 to {c.refluxCandidates} of {c.nSuperstructure}: the relaxed count is the mean of N - k + 1, ({c.nSuperstructure} + {c.nSuperstructure - c.refluxCandidates + 1}) / 2 = {s.activeStages.toFixed(1)} active stages.
        With the reflux ratio at its start, {s.refluxStart}, the objective (reflux ratio plus active stages) is {s.objective.toFixed(1)}.
      </Text>
      <OriginMark of="engine" note={golden("optim13, optim14 and optim15") + "; the relaxed count of optim14 is the line of its recorded log of 2026-12-08"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-corners="">
          <Table.Thead><Table.Tr><Table.Th>case</Table.Th><Table.Th>relaxed answer</Table.Th><Table.Th>golden column</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>{T.cases.optim15}</Table.Td><Table.Td>integral shares: an ordinary column</Table.Td><Table.Td>{g.optim15.nStages} stages, feed stage {g.optim15.feedStage}, R {g.optim15.R.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>{T.cases.optim13}</Table.Td><Table.Td>integral shares: an ordinary column</Table.Td><Table.Td>{g.optim13.nStages} stages, feed stage {g.optim13.feedStage}, R {g.optim13.R.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>{T.cases.optim14}</Table.Td><Table.Td>fractional: {MT1_LOG.relaxed.nActive} active stages at the tight step's convergence</Table.Td><Table.Td>{g.optim14.nStages} stages, the best of the neighbourhood</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Cites ids={["relaxShares", "relaxFrac"]} />
    </Frame>
  );
}

// ---- step 23: the families of search ---------------------------------------------------------------------------

export function IntegerFamiliesCard(): JSX.Element {
  const v = optim06BoxValues(), em = enumerationAgainstMads();
  return (
    <Frame id="families" title="Five families of search over integer variables">
      <OriginMark of={["engine", "reference"]} note="the engine column quotes what the cited lines of the source do; the last row is literature (Biegler, Grossmann and Westerberg 1997; Viswanathan and Grossmann 1990, 1993)" />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-families="">
          <Table.Thead><Table.Tr><Table.Th>family</Table.Th><Table.Th>what it evaluates</Table.Th><Table.Th>cost in simulations</Table.Th><Table.Th>what its end states</Table.Th><Table.Th>in the engine</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{INTEGER_FAMILIES.map((r) => (
            <Table.Tr key={r.id} data-minlp-family={r.id}><Table.Td>{r.family}</Table.Td><Table.Td>{r.evaluates}</Table.Td><Table.Td>{r.cost}</Table.Td><Table.Td>{r.certifies}</Table.Td><Table.Td>{r.engine}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Slot id="S-L44a" title="Slot S-L44a, after lote 44: several integer variables under sqp and interiorPoint">
        The engine's row for a product over several integer variables (backlog item C654) stands here once it is in the tree: its stop rule and its printed table.
        Today the engine answers a second `integer;` variable with this sentence, read from its source ({T.sentences.secondInteger.file}:{T.sentences.secondInteger.line}):
        {" "}<Text span ff="monospace" size="xs" data-minlp-second-integer="">{T.sentences.secondInteger.text}</Text>
      </Slot>
      <OriginMark of="page" note={`powers of the ${v} values of optim06's integer box; the ratio of two golden rows`} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-costs="">
          <Table.Thead><Table.Tr><Table.Th>integer variables p</Table.Th><Table.Th>exhaustive product, {v} values each</Table.Th><Table.Th>lattice neighbours of radius one</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{[1, 2, 3].map((p) => (
            <Table.Tr key={p}><Table.Td>{p}</Table.Td><Table.Td>{integerCosts(p, v).product}</Table.Td><Table.Td>{integerCosts(p, v).neighbours}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-minlp-h6="">
        One integer, both ends in the goldens: the enumeration (optim06) ends at V_strip {em.vEnumeration.toFixed(7)} kmol/s and one MADS run (optim07) at {em.vMads.toFixed(7)},
        a ratio of {em.ratio.toFixed(5)}, on the same stage count.
      </Text>
      <Cites ids={["integer", "secondInteger", "madsFloor", "madsIntStop", "relaxCounts", "bayesRound"]} />
    </Frame>
  );
}

// ---- step 24: the strip of the stage count ------------------------------------------------------------------------

export function Mt1StripCard(): JSX.Element {
  const c = mt1Counts(), m = mt1Facts(), v = mt1Visited(MT1_LOG.relaxed.nActive), s = mt1Split();
  const W = 760, H = 120, x0 = 24, x1 = W - 24, y = 62;
  const X = (n: number): number => x0 + (x1 - x0) * (n - c.stageCountMin) / (c.stageCountMax - c.stageCountMin);
  const all = Array.from({ length: c.stageCountMax - c.stageCountMin + 1 }, (_, i) => c.stageCountMin + i);
  return (
    <Frame id="mt1-strip" title="MT1: the stage counts posed, visited and published">
      <OriginMark of={["engine", "page", "reference"]} note={golden("optim14") + `; the visited counts are the engine's rule applied to the relaxed count of the recorded log (${MT1_LOG.relaxed.nActive}); the paper's column is Viswanathan and Grossmann 1993, Tables XV and XVI`} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: "block" }} role="img" data-minlp-strip=""
          aria-label={`Stage counts ${c.stageCountMin} to ${c.stageCountMax}: visited ${v.counts.join(", ")}; best found ${m.nStages}; paper ${MT1_PAPER.stages}`}>
          <line x1={x0} y1={y} x2={x1} y2={y} stroke={INK} strokeWidth={1} />
          {all.map((n) => {
            const visited = v.counts.includes(n);
            return (
              <g key={n}>
                <rect x={X(n) - 7} y={y - 7} width={14} height={14} rx={2} fill={visited ? ACCENT : "none"} stroke={visited ? ACCENT : INK} strokeWidth={1} />
                {(n % 3 === 0 || visited) && <text x={X(n)} y={y + 24} fontSize={10} textAnchor="middle" fill={TEXT}>{n}</text>}
              </g>
            );
          })}
          <rect x={X(MT1_PAPER.stages) - 9} y={y - 9} width={18} height={18} rx={2} fill="none" stroke={WARN} strokeWidth={2} />
          <text x={X(MT1_PAPER.stages)} y={y - 16} fontSize={11} textAnchor="middle" fill={TEXT}>paper: {MT1_PAPER.stages}</text>
          <rect x={X(m.nStages) - 9} y={y - 9} width={18} height={18} rx={2} fill="none" stroke={TEXT} strokeWidth={2} />
          <text x={X(m.nStages)} y={y - 16} fontSize={11} textAnchor="end" fill={TEXT}>best found: {m.nStages}</text>
          <text x={X(v.highest)} y={y + 40} fontSize={11} textAnchor="end" fill={TEXT}>visited: {v.lowest} to {v.highest} (filled)</text>
          <text x={x0} y={y + 40} fontSize={11} textAnchor="start" fill={TEXT}>stage count, {c.stageCountMin} to {c.stageCountMax}; empty squares were not tried</text>
        </svg>
      </Box>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-hand="">
          <Table.Thead><Table.Tr><Table.Th>hand check</Table.Th><Table.Th>arithmetic</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>objective, as the engine counts</Table.Td><Table.Td>R + stages = {m.R.toFixed(4)} + {m.nStages}</Table.Td><Table.Td>{f3(m.objectiveEngine)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>objective, the paper's form</Table.Td><Table.Td>one less (the reboiler); paper {MT1_PAPER.objective}</Table.Td><Table.Td>{f3(m.objectivePaperForm)}, ratio {m.ratioToPaper.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>distillate by the balance</Table.Td><Table.Td>{s.byBalance.F.toFixed(0)} x ({s.byBalance.z.toFixed(2)} - {s.xB}) / ({s.xD} - {s.xB})</Table.Td><Table.Td>{f3(s.byBalance.D)} kmol/h; golden {s.goldenD.toFixed(4)}; paper {MT1_PAPER.distillate_kmol_h}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>distillate plus bottoms</Table.Td><Table.Td>golden D + golden B, in kmol/h</Table.Td><Table.Td>{s.goldenSum.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>feed stage from the bottom</Table.Td><Table.Td>{m.nStages} - {m.feedStageTop} + 1</Table.Td><Table.Td>{m.feedFromBottom}; paper {MT1_PAPER.feedsFromBottom.join(" and ")}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>neighbourhood</Table.Td><Table.Td>{v.counts.length} counts x 3 x 3 feed positions, two starts each</Table.Td><Table.Td>{v.tuples} columns, {v.optimisations} optimisations</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>share of the posed space</Table.Td><Table.Td>{v.tuples} / {thousands(c.columns)}</Table.Td><Table.Td>{v.percentOfSpace.toFixed(2)} %</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Slot id="S-L44b" title="Slot S-L44b: after the repair (lote 44)">
        The same strip for the repaired search of backlog item C654 on MT1 and the run of the new case optim17 stand here once their golden rows exist.
        The strip above stays as the record of the run of 2026-12-07.
      </Slot>
      <Cites ids={["relaxCounts", "relaxAdmissible", "relaxMaxIter"]} />
    </Frame>
  );
}

// ---- step 25: what the engine prints at the end -----------------------------------------------------------------------

export function CertifiesCard(): JSX.Element {
  const m = mt1Facts();
  const rows = [
    { what: "global optimum", needs: "the whole integer space, each continuous subproblem at its own global optimum; or bounds on a convex problem", who: "outer approximation and branch and bound on a convex problem (reference)" },
    { what: "local optimum in a declared integer neighbourhood", needs: "every listed neighbour run, or a failed poll at the mesh floor", who: "the enumeration of optim06 (the whole box, local inside each count); MADS; the neighbourhood of the relaxation" },
    { what: "feasible design, closed and replayed", needs: "the balances closed and the replay identical to the table row", who: "every run of the engine, pass or fail" },
  ];
  return (
    <Frame id="certifies" title="Three statements, and the sentences the engine prints">
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-statements="">
          <Table.Thead><Table.Tr><Table.Th>statement</Table.Th><Table.Th>what it needs</Table.Th><Table.Th>which run makes it</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => <Table.Tr key={r.what}><Table.Td>{r.what}</Table.Td><Table.Td>{r.needs}</Table.Td><Table.Td>{r.who}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      <Box data-minlp-sentences="">
        <OriginMark of="engine" note={`the sentences as the source prints them, read by ${MINLP_GENERATOR} from the lines named`} />
        {[T.sentences.relaxedLocal, T.sentences.boundsNothing].map((s) => (
          <Text size="xs" key={s.line}><Text span ff="monospace" size="xs">{s.file}:{s.line}</Text>: <Text span ff="monospace" size="xs">{s.text}</Text></Text>
        ))}
      </Box>
      <Box data-minlp-gap="">
        <OriginMark of={["engine", "page"]} note={"the relaxed objective is the line of the recorded log of optim14 (2026-12-08); the best column's objective is the page's sum of two golden rows"} />
        <Text size="sm">
          MT1: relaxed objective {f3(MT1_LOG.relaxed.objective)}, best ordinary column {f3(m.objectiveEngine)}; the difference is {f3(MT1_LOG.relaxed.objective - m.objectiveEngine)}, the sign of a lower bound.
        </Text>
      </Box>
      <Box p="xs" style={CARD} data-minlp-mads-floor="">
        <OriginMark of="assumption" note="a reading of the engine's poll: its directions are a Householder matrix of a Halton vector, a set of directions and not the list of the 3^p - 1 lattice neighbours" />
        <Text size="sm" fw={700}>MADS at the floor</Text>
        <Text size="sm">
          The stop of MADS on an all-integer problem means that one poll at the mesh floor failed.  A poll is a set of directions and not the full list of lattice neighbours,
          so a better neighbour may stand beside the point returned.  The wording of this box is to be read again against the engine of lotes 43 and 44, which repair a stop beside a better neighbour (backlog item C781).
        </Text>
      </Box>
      <Cites ids={["relaxLocal", "relaxBounds", "relaxReplay", "closure", "madsIntStop", "madsDirections"]} />
    </Frame>
  );
}

// ---- step 26: recall and the two problems -----------------------------------------------------------------------------

export function MinlpRecallCard(): JSX.Element {
  return (
    <Frame id="recall" title="Recall">
      {MINLP_RECALL.map((r, i) => (
        <Box key={i} data-minlp-recall={i + 1}>
          <Text size="sm">{i + 1}. {r.q}</Text>
          <details><summary style={{ cursor: "pointer" }}>Answer</summary><Text size="sm" mt={4}>{r.a}</Text></details>
        </Box>
      ))}
    </Frame>
  );
}

export function MinlpProblemsCard(): JSX.Element {
  return (
    <Frame id="problems" title="Open problems on integer decisions, with worked solutions">
      <OriginMark of={["page", "assumption"]} note="counts and balances by the page; an equal cost for every continuous optimisation (problem 1) and the feeds and limits of problem 2 are declared inputs" />
      {MINLP_PROBLEMS.map((p, i) => (
        <Box key={p.id} mt="xs" data-minlp-problem={p.id}>
          <Text size="sm" fw={700}>Problem {i + 1}. {p.title}</Text>
          <Text size="sm">{p.statement}</Text>
          <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>{p.solution.map((s, k) => <Text size="sm" key={k}>{s}</Text>)}</Stack>
          </details>
        </Box>
      ))}
    </Frame>
  );
}
