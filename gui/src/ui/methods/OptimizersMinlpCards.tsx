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
  of six shipped cases and the recorded runs of the generator (origin:
  engine), sums, ratios and counts of them (origin: page), the column of the
  1993 paper (origin: reference).
\*---------------------------------------------------------------------------*/

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import type { EngineRun } from "./origin.js";
import { Cites } from "./OptimizersRelaxationFigures.js";
import { INTEGER_FAMILIES, MINLP_PROBLEMS, MINLP_RECALL } from "./optimizersLesson.js";
import {
  MINLP_CASE_DIR, MINLP_GENERATOR, MINLP_RECORD_COMMIT, MINLP_TABLE as T, MT1_PAPER, enumerationAgainstMads, f3, halfTray, integerCosts, integerSearchFacts, mt1Counts,
  mt1Facts, mt1Split, mt1Start, mt1Visited, optim06BoxValues, stageBlock, thousands,
} from "./optimizersMinlpFacts.js";

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;
const ACCENT = "var(--mantine-color-teal-6)";
const WARN = "var(--mantine-color-orange-6)";
const TEXT = "var(--mantine-color-text)";
const INK = "var(--mantine-color-dimmed)";

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: "steady/optimisation/" + c, commit: MINLP_RECORD_COMMIT });
const golden = (names: string): string => `stored results of ${names} (${MINLP_CASE_DIR}<case>/expected), read by ${MINLP_GENERATOR}`;

function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-minlp-card={id}>
      <Title order={5}>{title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

// ---- step 20: four cases, split into their two kinds of decision ------------------------------------------

export function MinlpCasesCard(): JSX.Element {
  const c = mt1Counts(), g = T.golden, d6 = T.declared.optim06, m = mt1Facts(), q = integerSearchFacts(), r17 = T.declared.optim17.variables.refluxRatio;
  const rows = [
    { id: "optim06", method: "sqp, the integer enumerated", integer: `stage count in ${d6.nStagesMin}..${d6.nStagesMax}`, continuous: `reflux ratio in [${d6.refluxMin}, ${d6.refluxMax}]`,
      result: `${g.optim06.nStages} stages, R ${g.optim06.R.toFixed(4)}` },
    { id: "optim07", method: "mads, one run", integer: `stage count in ${d6.nStagesMin}..${d6.nStagesMax}`, continuous: `reflux ratio in [${d6.refluxMin}, ${d6.refluxMax}]`,
      result: `${g.optim07.nStages} stages, R ${g.optim07.R.toFixed(4)}` },
    { id: "optim14", method: "columnRelaxation", integer: `stage count in ${c.stageCountMin}..${c.stageCountMax} and the stage of each of ${c.feedCandidates.length} feeds`,
      continuous: "reflux ratio and distillate rate", result: `${m.nStages} stages, feed on stage ${m.feedStageTop} from the top, R ${m.R.toFixed(4)}` },
    { id: "optim17", method: "sqp, the integers searched", integer: `stage count in ${q.stages.min}..${q.stages.max} and feed stage in ${q.feeds.min}..${q.feeds.max}`,
      continuous: `reflux ratio in [${r17.min}, ${r17.max}]`, result: `${g.optim17.nStages} stages, feed on stage ${g.optim17.feedStage} from the top, R ${g.optim17.R.toFixed(4)}` },
  ];
  return (
    <Frame id="cases" title="Four shipped cases as mixed-integer programs">
      <OriginMark of={["engine", "page"]} note={golden("optim06, optim07, optim14 and optim17") + "; the boxes are the cases' own outerDict and flowsheetDict lists; the count of columns is the page's enumeration by the engine's rule"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-cases="">
          <Table.Thead><Table.Tr><Table.Th>case</Table.Th><Table.Th>integer decisions y</Table.Th><Table.Th>continuous decisions x</Table.Th><Table.Th>method declared</Table.Th><Table.Th>stored result</Table.Th></Table.Tr></Table.Thead>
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
      <Cites ids={["optim07", "optim14", "optim17", "relaxAdmissible"]} />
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
  const s = mt1Start(), c = mt1Counts(), g = T.golden, m = mt1Facts();
  return (
    <Frame id="relaxation-start" title="A fractional stage count computed by hand">
      <OriginMark of={["engine", "page"]} note={`the start listed by the recorded head of the run of ${T.mt1Head.case} (reflux shares on stages ${T.mt1Head.shares.reflux.first} to ${T.mt1Head.shares.reflux.last}, reflux ratio ${s.refluxStart}); the mean and the sum are the page's`} />
      <Text size="sm" data-minlp-start="">
        Equal reflux shares on stages 1 to {c.refluxCandidates} of {c.nSuperstructure}: the relaxed count is the mean of N - k + 1, ({c.nSuperstructure} + {c.nSuperstructure - c.refluxCandidates + 1}) / 2 = {s.activeStages.toFixed(1)} active stages.
        With the reflux ratio at its start, {s.refluxStart}, the objective (reflux ratio plus active stages) is {s.objective.toFixed(1)}.
      </Text>
      <OriginMark of="engine" note={golden("optim13, optim14 and optim15") + "; the relaxed count of optim14 is read from its recorded run"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-corners="">
          <Table.Thead><Table.Tr><Table.Th>case</Table.Th><Table.Th>relaxed answer</Table.Th><Table.Th>ordinary column stored</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>{T.cases.optim15}</Table.Td><Table.Td>integral shares: an ordinary column</Table.Td><Table.Td>{g.optim15.nStages} stages, feed stage {g.optim15.feedStage}, R {g.optim15.R.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>{T.cases.optim13}</Table.Td><Table.Td>integral shares: an ordinary column</Table.Td><Table.Td>{g.optim13.nStages} stages, feed stage {g.optim13.feedStage}, R {g.optim13.R.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>{T.cases.optim14}</Table.Td><Table.Td>fractional: {m.relaxed.nActive} active stages at a converged tight step</Table.Td><Table.Td>{g.optim14.nStages} stages, the best of the neighbourhood</Table.Td></Table.Tr>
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
    <Frame id="families" title="Six families of search over integer variables">
      <OriginMark of={["engine", "reference"]} note="the engine column quotes what the cited lines of the source do; the last row is literature (Biegler, Grossmann and Westerberg 1997; Viswanathan and Grossmann 1990, 1993)" />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-families="">
          <Table.Thead><Table.Tr><Table.Th>family</Table.Th><Table.Th>what it evaluates</Table.Th><Table.Th>cost in simulations</Table.Th><Table.Th>what its end states</Table.Th><Table.Th>in the engine</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{INTEGER_FAMILIES.map((r) => (
            <Table.Tr key={r.id} data-minlp-family={r.id}><Table.Td>{r.family}</Table.Td><Table.Td>{r.evaluates}</Table.Td><Table.Td>{r.cost}</Table.Td><Table.Td>{r.certifies}</Table.Td><Table.Td>{r.engine}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <OriginMark of="page" note={`powers of the ${v} values of optim06's integer box; the ratio of two stored results`} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-costs="">
          <Table.Thead><Table.Tr><Table.Th>integer variables p</Table.Th><Table.Th>exhaustive product, {v} values each</Table.Th><Table.Th>lattice neighbours of radius one</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{[1, 2, 3].map((p) => (
            <Table.Tr key={p}><Table.Td>{p}</Table.Td><Table.Td>{integerCosts(p, v).product}</Table.Td><Table.Td>{integerCosts(p, v).neighbours}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-minlp-h6="">
        One integer, both ends in the stored results: the enumeration (optim06) ends at V_strip {em.vEnumeration.toFixed(7)} kmol/s and one MADS run (optim07) at {em.vMads.toFixed(7)},
        a ratio of {em.ratio.toFixed(5)}, on the same stage count.
      </Text>
      <Cites ids={["integer", "severalIntegers", "searchUpTo", "madsFloor", "madsAxial", "madsIntStop", "relaxCounts", "bayesRound"]} />
    </Frame>
  );
}

// ---- step 23: optim17 by both searches -------------------------------------------------------------------------------

export function IntegerSearchCard(): JSX.Element {
  const q = integerSearchFacts();
  const runs = [{ id: "neighbourhood", word: "neighbourhood (as shipped)", r: q.near }, { id: "exhaustive", word: "exhaustive", r: q.all }];
  const Ns = [...new Set(q.around.map((p) => p.stages))].sort((a, b) => a - b), fs = [...new Set(q.around.map((p) => p.feed))].sort((a, b) => a - b);
  const at = (N: number, f: number): string => {
    const p = q.around.find((x) => x.stages === N && x.feed === f);
    return p === undefined ? "-" : p.objective === null ? "no state" : p.status === "solved" ? p.objective.toFixed(4) : p.status;
  };
  return (
    <Frame id="integer-search" title="optim17: two integers, searched by neighbourhood and exhaustively">
      <OriginMark of="engine" run={recorded(T.cases.optim17)} note={`recorded native runs of optim17 as shipped and of a scratch copy with integerSearch exhaustive, by ${MINLP_GENERATOR}; the design is the one in the case's stored results`} />
      <Text size="sm">
        Objective: the stage count plus {q.weightVstrip} times the stripping vapour in kmol/s, with at least {q.purity} of the light component in the distillate.
        The {q.stagesValues} stage counts and {q.feedValues} feed stages make {q.combinations} combinations.
      </Text>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-searches="">
          <Table.Thead><Table.Tr><Table.Th>integerSearch</Table.Th><Table.Th>combinations tried</Table.Th><Table.Th>simulations</Table.Th><Table.Th>solved</Table.Th><Table.Th>infeasible</Table.Th><Table.Th>no state</Table.Th><Table.Th>best design</Table.Th><Table.Th>objective</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{runs.map(({ id, word, r }) => (
            <Table.Tr key={id}><Table.Td>{word}</Table.Td><Table.Td>{r.subproblems} of {r.combinations}</Table.Td><Table.Td>{thousands(r.simulations)}</Table.Td><Table.Td>{r.byStatus.solved}</Table.Td><Table.Td>{r.byStatus.infeasible}</Table.Td><Table.Td>{r.byStatus.failed}</Table.Td>
              <Table.Td>{r.best.stages} stages, feed on stage {r.best.feed}, R {r.best.R.toFixed(4)}</Table.Td><Table.Td>{r.best.objective.toFixed(4)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">How each run ends, as printed:</Text>
      {runs.map(({ id, r }) => <Text key={id} size="xs" ff="monospace" data-minlp-claim={id}>{r.claim}</Text>)}
      <Text size="sm" data-minlp-unknown="">
        The exhaustive run also prints that {q.all.unknown} combinations gave no state, so their value is unknown and not worse.
        Of these, {q.feedOutside} put the feed on the last stage or below it, where a column cannot be built.
      </Text>
      <Text size="sm">The objective at the best design and at the combinations beside it (exhaustive run; rows: stages, columns: feed stage):</Text>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-around="">
          <Table.Thead><Table.Tr><Table.Th>stages</Table.Th>{fs.map((f) => <Table.Th key={f}>feed {f}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{Ns.map((N) => (
            <Table.Tr key={N}><Table.Td>{N}</Table.Td>{fs.map((f) => <Table.Td key={f} fw={N === q.all.best.stages && f === q.all.best.feed ? 700 : undefined}>{at(N, f)}</Table.Td>)}</Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The next best of these is {q.secondBest.stages} stages with the feed on stage {q.secondBest.feed}, at {q.secondBest.objective!.toFixed(4)}.
      </Text>
      <Cites ids={["severalIntegers", "searchEvery", "searchNeighbours", "searchUnknown", "optim17"]} />
    </Frame>
  );
}

// ---- step 24: the strip of the stage count ------------------------------------------------------------------------

export function Mt1StripCard(): JSX.Element {
  const c = mt1Counts(), m = mt1Facts(), v = mt1Visited(), s = mt1Split(), p = m.paperDesign;
  const W = 760, H = 126, x0 = 24, x1 = W - 24, y = 62;
  const X = (n: number): number => x0 + (x1 - x0) * (n - c.stageCountMin) / (c.stageCountMax - c.stageCountMin);
  const all = Array.from({ length: c.stageCountMax - c.stageCountMin + 1 }, (_, i) => c.stageCountMin + i);
  return (
    <Frame id="mt1-strip" title="MT1: the stage counts posed, run, skipped and published">
      <OriginMark of={["engine", "page", "reference"]} note={golden("optim14") + `; the counts run and skipped are those of its recorded run (${MINLP_GENERATOR}), around the relaxed count ${m.relaxed.nActive}; the paper's column is Viswanathan and Grossmann 1993, Tables XV and XVI`} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: "block" }} role="img" data-minlp-strip=""
          aria-label={`Stage counts ${c.stageCountMin} to ${c.stageCountMax}: run ${[...v.infeasibleCounts, ...v.feasibleCounts].join(", ")}; skipped ${v.skippedCounts.join(", ")}; best found ${m.nStages}; paper ${MT1_PAPER.stages}`}>
          <line x1={x0} y1={y} x2={x1} y2={y} stroke={INK} strokeWidth={1} />
          {all.map((n) => {
            const skipped = v.skippedCounts.includes(n), visited = v.counts.includes(n) && !skipped;
            return (
              <g key={n}>
                <rect x={X(n) - 7} y={y - 7} width={14} height={14} rx={2} fill={visited ? ACCENT : "none"} stroke={visited || skipped ? ACCENT : INK} strokeWidth={1} strokeDasharray={skipped ? "3 2" : undefined} />
                {(n % 3 === 0 || visited || skipped) && <text x={X(n)} y={y + 24} fontSize={10} textAnchor="middle" fill={TEXT}>{n}</text>}
              </g>
            );
          })}
          <rect x={X(MT1_PAPER.stages) - 9} y={y - 9} width={18} height={18} rx={2} fill="none" stroke={WARN} strokeWidth={2} />
          <text x={X(MT1_PAPER.stages)} y={y - 16} fontSize={11} textAnchor="middle" fill={TEXT}>paper: {MT1_PAPER.stages}</text>
          <rect x={X(m.nStages) - 9} y={y - 9} width={18} height={18} rx={2} fill="none" stroke={TEXT} strokeWidth={2} />
          <text x={X(m.nStages)} y={y - 16} fontSize={11} textAnchor="end" fill={TEXT}>best found: {m.nStages}</text>
          <text x={x0} y={y + 55} fontSize={11} textAnchor="start" fill={TEXT}>run: {[...v.infeasibleCounts, ...v.feasibleCounts].join(", ")} (filled); skipped: {v.skippedCounts.join(", ")} (dashed)</text>
          <text x={x0} y={y + 40} fontSize={11} textAnchor="start" fill={TEXT}>stage count, {c.stageCountMin} to {c.stageCountMax}; empty squares are outside the neighbourhood</text>
        </svg>
      </Box>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-hand="">
          <Table.Thead><Table.Tr><Table.Th>hand check</Table.Th><Table.Th>arithmetic</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>objective, as the engine counts</Table.Td><Table.Td>R + stages = {m.R.toFixed(4)} + {m.nStages}</Table.Td><Table.Td>{f3(m.objectiveEngine)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>objective, the paper's form</Table.Td><Table.Td>one less (the reboiler); paper {MT1_PAPER.objective}</Table.Td><Table.Td>{f3(m.objectivePaperForm)}, ratio {m.ratioToPaper.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>distillate by the balance</Table.Td><Table.Td>{s.byBalance.F.toFixed(0)} x ({s.byBalance.z.toFixed(2)} - {s.xB}) / ({s.xD} - {s.xB})</Table.Td><Table.Td>{f3(s.byBalance.D)} kmol/h; stored result {s.goldenD.toFixed(4)}; paper {MT1_PAPER.distillate_kmol_h}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>distillate plus bottoms</Table.Td><Table.Td>stored D + stored B, in kmol/h</Table.Td><Table.Td>{s.goldenSum.toFixed(4)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>feed stages from the bottom</Table.Td><Table.Td>{m.feedsFromTop.map((f) => `${m.nStages} - ${f} + 1`).join("; ")}</Table.Td><Table.Td>{m.feedsFromBottom.join(" and ")}; paper {MT1_PAPER.feedsFromBottom.join(" and ")}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>neighbourhood</Table.Td><Table.Td>{v.counts.length} counts x 3 x 3 feed positions, two starts each; {v.skipped} skipped</Table.Td><Table.Td>{v.tuples} columns, {v.ran} run, {v.optimisationsRun} optimisations</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>share of the posed space</Table.Td><Table.Td>{v.ran} / {thousands(c.columns)}</Table.Td><Table.Td>{v.percentOfSpace.toFixed(2)} %</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-minlp-counts="">
          <Table.Thead><Table.Tr><Table.Th>stages</Table.Th><Table.Th>columns run</Table.Th><Table.Th>meet the purities</Table.Th><Table.Th>least R</Table.Th><Table.Th>least objective, engine form</Table.Th><Table.Th>column solves</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {v.rows.map((r) => (
              <Table.Tr key={r.stages}><Table.Td>{r.stages}</Table.Td><Table.Td>{r.columns > 0 ? r.columns : `none; ${r.skipped} skipped`}</Table.Td><Table.Td>{r.columns > 0 ? r.feasible : "not known"}</Table.Td>
                <Table.Td>{r.leastR === null ? "-" : r.leastR.toFixed(4)}</Table.Td><Table.Td>{r.leastR === null ? "-" : f3(r.leastR + r.stages)}</Table.Td><Table.Td>{thousands(r.solves)}</Table.Td></Table.Tr>
            ))}
            <Table.Tr data-minlp-paper-design=""><Table.Td>{p.stages} (the paper's design)</Table.Td><Table.Td>1, a run of its own</Table.Td><Table.Td>1</Table.Td><Table.Td>{p.R.toFixed(4)}</Table.Td><Table.Td>{f3(p.objectiveEngine)}</Table.Td><Table.Td>-</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The last row is the paper's design, {MT1_PAPER.stages} stages with the feeds {MT1_PAPER.feedsFromBottom.join(" and ")} from the bottom, solved in the case's model, which has one pressure where the paper has four.
        The paper prints R = {MT1_PAPER.reflux}.  Whether fewer than {MT1_PAPER.stages} trays are feasible in the paper's own model is not determined.
      </Text>
      <Cites ids={["relaxCounts", "relaxAdmissible", "relaxSkip"]} />
    </Frame>
  );
}

// ---- step 25: what the engine prints at the end -----------------------------------------------------------------------

export function CertifiesCard(): JSX.Element {
  const m = mt1Facts();
  const rows = [
    { what: "global optimum", needs: "the whole integer space, each continuous subproblem at its own global optimum; or bounds on a convex problem", who: "outer approximation and branch and bound on a convex problem (reference)" },
    { what: "local optimum in a declared integer neighbourhood", needs: "every listed neighbour run, or a failed poll at the mesh floor", who: "the enumeration of optim06 and an exhaustive integer search (the whole box, local inside each combination); the neighbourhood search of optim17 as shipped; MADS; the neighbourhood of the relaxation, its skipped columns excepted" },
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
        <OriginMark of={["engine", "page"]} note={"the relaxed objective is read from the recorded run of optim14; the best column's objective is the page's sum of two stored results"} />
        <Text size="sm">
          MT1: relaxed objective {f3(m.relaxed.objective)}, best ordinary column {f3(m.objectiveEngine)}.  The relaxed value lies {f3(m.relaxedBelowBest)} below, the right sign for a lower bound.  It is a local optimum of the relaxed problem, so it proves no bound.
        </Text>
      </Box>
      <Box p="xs" style={CARD} data-minlp-mads-floor="">
        <OriginMark of="engine" note="the cited lines of src/solver/MADS.cpp; the count of lattice neighbours is the page's" />
        <Text size="sm" fw={700}>MADS at the floor</Text>
        <Text size="sm">
          A poll is a set of directions and not the list of the 3 to the power p, less one, lattice neighbours.  Before the engine lets MADS stop it also tries one unit up and one unit down along each integer.
          So no better point stands one unit away in a single integer; a better one may stand where two integers change together.
        </Text>
      </Box>
      <Cites ids={["relaxLocal", "relaxBounds", "relaxReplay", "closure", "madsAxial", "madsIntStop", "madsDirections"]} />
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
