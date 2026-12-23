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
  OptimizersRelaxationFigures -- the schematics and the engine cards of the
  closing group of the `optimizers` chapter (C587): MADS in parallel blocks,
  its search step, and column design by relaxation.

  THE SCHEMATICS (origin: page).  Drawn from SVG primitives, in the theme's
  colours, with a number or a word beside every mark (never a colour alone):
  the poll list cut into blocks across processes, the search beside the poll,
  a cost curve through integer stage counts with the relaxed count between.
  THE ENGINE CARDS.  optim12, optim13 and optim15 run in the page (origin:
  engine, parsed by optimizersMath.ts from the run's own log); optim11 and
  optim14 are quoted from their case headers and from the Theory Guide
  (origin: reference), because one takes tens of seconds on a laptop and the
  other several minutes.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./origin.js";
import {
  CITATIONS, MT1_LOG, MT1_RECORD, PARALLEL_RECORD, SEARCH_RECORD, TRICKS, type Trick,
} from "./optimizersLesson.js";
import { MINLP_RECORD_COMMIT, mt1Facts } from "./optimizersMinlpFacts.js";
import {
  SEARCH_EXAMPLE, activeStages, parseMadsSearchLog, parseRelaxationLog, pollBlockExample, quadraticThrough,
} from "./optimizersMath.js";

export const OPTIM12_CASE = "steady/optimisation/optim12_mads_search";
export const OPTIM13_CASE = "steady/optimisation/optim13_column_relaxation_biegler";
export const OPTIM15_CASE = "steady/optimisation/optim15_column_relaxation_optim06_twin";

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;
const INK = "var(--mantine-color-dimmed)";
const TEXT = "var(--mantine-color-text)";
const ACCENT = "var(--mantine-color-teal-6)";
const WARN = "var(--mantine-color-orange-6)";
const FILL = "var(--mantine-color-blue-light)";
const BODY = "var(--mantine-color-body)";

const e3 = (v: number | null | undefined, d = 3): string => (v === null || v === undefined || !Number.isFinite(v) ? "n/a" : v.toExponential(d));
const f = (v: number | null | undefined, d = 3): string => (v === null || v === undefined || !Number.isFinite(v) ? "n/a" : v.toFixed(d));

// ---- the schematics ------------------------------------------------------------------------------------

function Svg({ w, h, label, children }: { w: number; h: number; label: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w, display: "block" }} role="img" aria-label={label}>
        <defs>
          <marker id="orf-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L8,4 L0,8 z" fill={TEXT} />
          </marker>
        </defs>
        {children}
      </svg>
    </Box>
  );
}

const T = (p: { x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; bold?: boolean; size?: number }): JSX.Element => (
  <text x={p.x} y={p.y} fontSize={p.size ?? 11} textAnchor={p.anchor ?? "start"} fill={TEXT} fontWeight={p.bold ? 700 : 400}>{p.children}</text>
);

/** The poll list, cut into blocks, run on two processes, read in list order. */
export function PollBlocksFigure(): JSX.Element {
  const cx = 120, cy = 118, d = 62;
  const pts: [number, number, string][] = [[cx + d, cy, "1"], [cx - d, cy, "2"], [cx, cy - d, "3"], [cx, cy + d, "4"]];
  return (
    <Svg w={600} h={270} label="a poll of four points, cut into blocks and run on two processes, read in list order">
      <T x={10} y={16} bold>The poll: a list fixed before any run starts</T>
      {Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_, j) => (
        <circle key={`${i}-${j}`} cx={cx - 120 + 30 * i + 0} cy={cy - 90 + 22.5 * j} r={1.2} fill={INK} opacity={0.5} />
      )))}
      {pts.map(([x, y, n]) => (
        <g key={n}>
          <line x1={cx} y1={cy} x2={x} y2={y} stroke={INK} strokeDasharray="3 3" />
          <circle cx={x} cy={y} r={11} fill={n === "3" ? ACCENT : BODY} stroke={TEXT} />
          <T x={x} y={y + 4} anchor="middle" bold>{n}</T>
        </g>
      ))}
      <rect x={cx - 6} y={cy - 6} width={12} height={12} fill={WARN} stroke={TEXT} />
      <T x={cx + 12} y={cy + 18}>centre</T>
      <T x={10} y={250}>numbers = list order; filled = the first to improve</T>

      <T x={310} y={16} bold>Blocks of 2 on 2 processes</T>
      {[0, 1].map((lane) => (
        <g key={lane}>
          <T x={310} y={52 + lane * 36} anchor="start">process {lane + 1}</T>
          {[0, 1].map((round) => {
            const n = round * 2 + lane + 1;
            return (
              <g key={n}>
                <rect x={390 + round * 100} y={36 + lane * 36} width={96} height={28} fill={n === 3 ? ACCENT : FILL} stroke={TEXT} />
                <T x={438 + round * 100} y={55 + lane * 36} anchor="middle">simulate {n}</T>
              </g>
            );
          })}
        </g>
      ))}
      <line x1={390} y1={112} x2={590} y2={112} stroke={TEXT} markerEnd="url(#orf-arrow)" />
      <T x={590} y={128} anchor="end">time: round 1, round 2</T>
      <T x={310} y={160} bold>Read back in list order, whatever finished first</T>
      {["1", "2", "3", "4"].map((n, i) => (
        <g key={n}>
          <rect x={310 + i * 70} y={170} width={62} height={26} fill={n === "3" ? ACCENT : BODY} stroke={TEXT} />
          <T x={341 + i * 70} y={188} anchor="middle">{n}</T>
        </g>
      ))}
      <T x={310} y={220}>The history depends on the block size and the list;</T>
      <T x={310} y={236}>the number of processes changes the clock only.</T>
    </Svg>
  );
}

/** The search beside the poll: a speculative point, and the bottom of a bowl fitted to simulated points. */
export function SearchFigure(): JSX.Element {
  const gx = (i: number): number => 20 + 22 * i;
  return (
    <Svg w={600} h={270} label="the search step: a speculative point beyond the last success, and the minimiser of a quadratic model fitted to simulated points">
      <T x={10} y={16} bold>Speculative: the same step again</T>
      {Array.from({ length: 11 }, (_, i) => Array.from({ length: 8 }, (_, j) => (
        <circle key={`${i}-${j}`} cx={gx(i)} cy={40 + 24 * j} r={1.3} fill={INK} opacity={0.5} />
      )))}
      <circle cx={gx(1)} cy={196} r={6} fill={BODY} stroke={TEXT} />
      <T x={gx(1)} y={216} anchor="middle">old centre</T>
      <circle cx={gx(4)} cy={148} r={6} fill={ACCENT} stroke={TEXT} />
      <T x={gx(4) + 4} y={170}>last success</T>
      <polygon points={`${gx(7)},${100 - 8} ${gx(7) + 8},100 ${gx(7)},${100 + 8} ${gx(7) - 8},100`} fill={WARN} stroke={TEXT} />
      <T x={gx(7) + 12} y={96}>x + d: one simulation</T>
      <line x1={gx(1)} y1={196} x2={gx(4) - 6} y2={152} stroke={TEXT} markerEnd="url(#orf-arrow)" />
      <line x1={gx(4)} y1={148} x2={gx(7) - 7} y2={106} stroke={TEXT} strokeDasharray="4 3" markerEnd="url(#orf-arrow)" />
      <T x={10} y={250}>if x + d improves, the poll is skipped</T>

      <T x={310} y={16} bold>Quadratic: the bottom of a fitted bowl</T>
      {[22, 40, 60].map((r) => (
        <ellipse key={r} cx={470} cy={125} rx={r * 1.5} ry={r} fill="none" stroke={INK} strokeDasharray="2 3" transform="rotate(-18 470 125)" />
      ))}
      {[[420, 170], [450, 150], [500, 160], [440, 110], [520, 120], [470, 185], [410, 135]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3.5} fill={TEXT} />
      ))}
      <circle cx={470} cy={150} r={6} fill={BODY} stroke={TEXT} strokeWidth={2} />
      <T x={466} y={168} anchor="middle" size={10}>best point</T>
      <rect x={485 - 6} y={127 - 6} width={12} height={12} fill={WARN} stroke={TEXT} />
      <T x={548} y={54} anchor="middle" size={10}>bottom of the bowl</T>
      <line x1={545} y1={60} x2={489} y2={120} stroke={TEXT} strokeWidth={0.8} />
      {([[496, 150], [444, 150], [470, 176], [470, 124]] as const).map(([x, y], i) => (
        <path key={i} d={`M${x - 4},${y - 4}L${x + 4},${y + 4}M${x - 4},${y + 4}L${x + 4},${y - 4}`} stroke={INK} strokeWidth={1.4} />
      ))}
      <T x={310} y={230}>dots: simulations already paid for; x: the poll, run</T>
      <T x={310} y={246}>only if the search fails; the bowl costs no simulation</T>
    </Svg>
  );
}

/** A cost curve through the integer stage counts with the relaxed count between them. */
export function RelaxationFigure(): JSX.Element {
  const X0 = 60, X1 = 560, Y0 = 220, Y1 = 30;
  const nLo = 11.5, nHi = 15.5, cLo = 1050, cHi = 2000;
  const sx = (n: number): number => X0 + ((n - nLo) / (nHi - nLo)) * (X1 - X0);
  const sy = (c: number): number => Y0 - ((c - cLo) / (cHi - cLo)) * (Y0 - Y1);
  const P: [number, number][] = [[12, 1868.22], [13, 1402.44], [14, 1167.2]];
  const lag = (n: number): number => P.reduce((s, [ni, ci], i) => s + ci * P.reduce((p, [nj], j) => (i === j ? p : p * (n - nj) / (ni - nj)), 1), 0);
  const path = Array.from({ length: 36 }, (_, i) => 11.7 + (i * (14.3 - 11.7)) / 35).map((n, i) => `${i === 0 ? "M" : "L"}${sx(n).toFixed(1)},${sy(lag(n)).toFixed(1)}`).join(" ");
  const nStar = activeStages(14, [0.5, 0.5]);
  return (
    <Svg w={600} h={292} label="the reboiler duty against the number of active stages: three integer columns, a continuous curve between them, the relaxed count 13.5 and its rounding to 13 and 14">
      <line x1={X0} y1={Y0} x2={X1} y2={Y0} stroke={INK} />
      <line x1={X0} y1={Y0} x2={X0} y2={Y1} stroke={INK} />
      {[12, 13, 14, 15].map((n) => (<g key={n}><line x1={sx(n)} y1={Y0} x2={sx(n)} y2={Y0 + 4} stroke={INK} /><T x={sx(n)} y={Y0 + 16} anchor="middle" size={10}>{n}</T></g>))}
      <T x={(X0 + X1) / 2} y={Y0 + 31} anchor="middle">active stages N</T>
      <text x={14} y={(Y0 + Y1) / 2} fontSize={11} textAnchor="middle" fill={TEXT} transform={`rotate(-90 14 ${(Y0 + Y1) / 2})`}>reboiler duty, kW</text>
      <rect x={sx(14.5)} y={Y1} width={X1 - sx(14.5)} height={Y0 - Y1} fill={INK} opacity={0.15} />
      <T x={sx(14.5) + 6} y={Y1 + 14} size={10}>15: inadmissible</T>
      <T x={sx(14.5) + 6} y={Y1 + 27} size={10}>(no reflux</T>
      <T x={sx(14.5) + 6} y={Y1 + 39} size={10}>candidate</T>
      <T x={sx(14.5) + 6} y={Y1 + 51} size={10}>above stage 1)</T>
      <path d={path} fill="none" stroke={TEXT} strokeWidth={1.6} strokeDasharray="6 4" />
      {P.map(([n, c]) => (<g key={n}><circle cx={sx(n)} cy={sy(c)} r={5.5} fill={ACCENT} stroke={TEXT} /><T x={sx(n) + 8} y={sy(c) - 6} size={10}>{c.toFixed(0)} kW</T></g>))}
      <line x1={sx(nStar)} y1={Y0} x2={sx(nStar)} y2={sy(lag(nStar))} stroke={TEXT} strokeDasharray="2 3" />
      <rect x={sx(nStar) - 6} y={sy(lag(nStar)) - 6} width={12} height={12} fill={WARN} stroke={TEXT} />
      <T x={sx(nStar) + 10} y={sy(lag(nStar)) - 8}>relaxed N = {nStar.toFixed(1)}: a column that does not exist</T>
      <line x1={sx(nStar)} y1={Y0 - 22} x2={sx(13) + 4} y2={Y0 - 22} stroke={TEXT} markerEnd="url(#orf-arrow)" />
      <line x1={sx(nStar)} y1={Y0 - 22} x2={sx(14) - 4} y2={Y0 - 22} stroke={TEXT} markerEnd="url(#orf-arrow)" />
      <T x={sx(13) - 10} y={Y0 - 26} anchor="end" size={10}>round, then solve</T>
      <T x={sx(13) - 10} y={Y0 - 14} anchor="end" size={10}>each ordinary column</T>
      <T x={X0} y={271} size={10}>dots: the enumeration of the same problem with the feed on stage 8 (Theory Guide);</T>
      <T x={X0} y={284} size={10}>the dashed curve and the relaxed point are a sketch</T>
    </Svg>
  );
}

// ---- small helpers --------------------------------------------------------------------------------------

const citeOf = (id: string) => CITATIONS.find((c) => c.id === id)!;

/** The engine lines a statement is read from, one line each: file:line and what that line says. */
export function Cites({ ids }: { ids: readonly string[] }): JSX.Element {
  return (
    <Box data-orf-cites="" px="sm" py={6} style={CARD}>
      <Text size="xs" fw={700} c="dimmed">In the engine</Text>
      {ids.map((id) => {
        const c = citeOf(id);
        return <Text size="xs" key={id}><Text span ff="monospace" size="xs">{c.file}:{c.line}</Text>: {c.says}.</Text>;
      })}
    </Box>
  );
}

const run = (c: string, busy: boolean): EngineRun => ({ mode: "live", case: c, busy, responds: [] });
const OPTIM14_CASE = "steady/optimisation/optim14_column_relaxation_mt1";

// ---- optim11: the pool, as the case header records it -------------------------------------------------------

export function ParallelCard(): JSX.Element {
  const ex = useMemo(() => pollBlockExample(), []);
  return (
    <Box data-orf-card="parallel" p="xs" style={CARD}>
      <Stack gap={8}>
        <Box>
          <OriginMark of="page" note="the worked poll of the section, four points and the cost 2(u1 - 0.5)^2 + (u2 - 0.8)^2; the page's arithmetic" />
          <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-orf-block-table="">
            <Table.Thead><Table.Tr><Table.Th>evaluationBlock b</Table.Th><Table.Th>simulations</Table.Th><Table.Th>rounds of waiting</Table.Th><Table.Th>point kept</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{ex.rows.map((r) => (
              <Table.Tr key={r.b} data-orf-block-row={r.b}><Table.Td>{r.b}</Table.Td><Table.Td>{r.simulations}</Table.Td><Table.Td>{r.rounds}</Table.Td><Table.Td>{r.chosen}</Table.Td></Table.Tr>
            ))}</Table.Tbody>
          </Table>
        </Box>
        <Box>
          <OriginMark of="reference" note="the wall-time table of the header of optim11_mads_parallel_recycle (ammonia loop, laptop of 10 cores, machine not idle, one run per cell); recorded by the engine's maintainers, not run in the page" />
          <Box data-pan-x="" style={{ overflowX: "auto" }}>
            <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-orf-parallel-record="">
              <Table.Thead><Table.Tr><Table.Th>evaluationBlock</Table.Th><Table.Th>wall s, 1 thread</Table.Th><Table.Th>wall s, 4 threads</Table.Th><Table.Th>wall s, 8 threads</Table.Th><Table.Th>simulations</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>{PARALLEL_RECORD.rows.map((r) => (
                <Table.Tr key={r.block}><Table.Td>{r.block}</Table.Td>{r.wall.map((w, i) => <Table.Td key={i}>{w.toFixed(1)}</Table.Td>)}<Table.Td>{r.simulations}</Table.Td></Table.Tr>
              ))}</Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" mt={4}>
            At block 4, four threads wait 21.5 s against 27.5 s on one thread (22 % less) for the same 106 simulations; against block 1 on one thread
            the run is 22 % faster with 29 more simulations.  The pool pays here because {PARALLEL_RECORD.perEvaluation}.
          </Text>
        </Box>
        <Cites ids={["optim11", "blockKeys", "poolAnnounce"]} />
      </Stack>
    </Box>
  );
}

// ---- optim12: the search step, run in the page ---------------------------------------------------------------------

export function SearchCard(): JSX.Element {
  const st = useMethodRun(OPTIM12_CASE, [], "", "choupoSolve");
  const L = useMemo(() => parseMadsSearchLog(st.log ?? ""), [st.log]);
  const q = useMemo(() => quadraticThrough(SEARCH_EXAMPLE.fm, SEARCH_EXAMPLE.f0, SEARCH_EXAMPLE.fp), []);
  const have = L.simulations !== null;
  const r0 = SEARCH_RECORD.seeds[0]!;
  return (
    <Box data-orf-card="search" p="xs" style={CARD}>
      <Stack gap={8}>
        <Box data-orf-engine-run="optim12">
          <OriginMark of="engine" run={run(OPTIM12_CASE, st.busy)} note="optim12_mads_search at seed 0 with `search quadratic;`, run in the page by the engine's own WASM build" />
          {st.err && <Text size="xs" c="red">{st.err}</Text>}
          {st.busy && !have && <Text size="xs" c="dimmed">the engine is running</Text>}
          <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3}>
            <Table.Tbody>
              <Table.Tr><Table.Td>status</Table.Td><Table.Td>{L.status ?? "-"}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>iterations / simulations / cache hits</Table.Td><Table.Td>{L.iterations ?? "-"} / {L.simulations ?? "-"} / {L.cacheHits ?? "-"}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>search points simulated / iterations won by the search</Table.Td><Table.Td>{L.searchPoints ?? "-"} / {L.searchWins ?? "-"}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>models built: LS / MFN / none; speculative stand-in</Table.Td><Table.Td>{L.modelsLS ?? "-"} / {L.modelsMFN ?? "-"} / {L.modelsNone ?? "-"}; {L.fallbacks ?? "-"} iteration(s)</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>best V_strip (kmol/s) at</Table.Td><Table.Td>{L.best === null ? "-" : e3(L.best, 6)} at {L.nStages ?? "-"} stages, R {f(L.reflux, 4)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
          {L.searchLines.length > 0 && (
            <Box mt={4} data-orf-search-lines="">
              <Text size="xs" fw={700} c="dimmed">The search: lines of the first iterations, as the run prints them</Text>
              {L.searchLines.slice(0, 6).map((l, i) => <Text size="xs" ff="monospace" key={i} style={{ overflowWrap: "anywhere" }}>{l}</Text>)}
            </Box>
          )}
          {have && (
            <Text size="sm" mt={4} data-orf-search-verdict="">
              {L.simulations === r0.quadratic[0]
                ? `The run reproduces the header's seed 0 row: ${r0.quadratic[0]} simulations.`
                : `The run spent ${L.simulations} simulations; the header's seed 0 row reads ${r0.quadratic[0]}.`}{" "}
              The search: lines of the first iterations name why a search is sometimes impossible: fewer than three simulated points cannot fit a bowl, and the speculative point stands in.
            </Text>
          )}
        </Box>
        <Box>
          <OriginMark of="reference" note="the table of the header of optim12_mads_search, seeds 0 to 3 of the direction offset, same tolerance and budget; final V_strip as a percentage above optim06's enumerated optimum" />
          <Box data-pan-x="" style={{ overflowX: "auto" }}>
            <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-orf-search-record="">
              <Table.Thead><Table.Tr><Table.Th>seed</Table.Th><Table.Th>no search</Table.Th><Table.Th>speculative</Table.Th><Table.Th>quadratic</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {SEARCH_RECORD.seeds.map((s) => (
                  <Table.Tr key={s.seed}><Table.Td>{s.seed}</Table.Td>
                    {[s.none, s.speculative, s.quadratic].map((c, i) => <Table.Td key={i}>{c[0]} sims, +{(100 * c[1] * 1e-6 / SEARCH_RECORD.optim06).toFixed(2)} %</Table.Td>)}</Table.Tr>
                ))}
                <Table.Tr><Table.Td>mean simulations</Table.Td><Table.Td>{SEARCH_RECORD.mean.none}</Table.Td><Table.Td>{SEARCH_RECORD.mean.speculative}</Table.Td><Table.Td>{SEARCH_RECORD.mean.quadratic}</Table.Td></Table.Tr>
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" mt={4}>
            Read honestly: the quadratic search used fewer simulations at every seed (88 to 108 against 127 to 174), and the price is where it stops.  At seed 3 it ends 0.18 % above
            optim06's enumerated optimum, the worst answer of the twelve.  The poll-size tolerance, not the model, decides where a run stops, so a shorter run is a coarser one.
            On the two analytic problems of the engine's self-check the same search needed more simulations than none (728 against 580, 239 against 145).  Four seeds of one problem are not a rule.
            The one-variable model of the worked example has curvature {q.h.toFixed(1)}, positive, so its minimiser is a minimum.
          </Text>
        </Box>
        <Cites ids={["optim12", "searchWord", "searchLine", "searchSummary"]} />
      </Stack>
    </Box>
  );
}

// ---- optim15 and optim13: the relaxation, run in the page ---------------------------------------------------------

function NeighbourTable({ L }: { L: ReturnType<typeof parseRelaxationLog> }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }}>
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-orf-neighbours="">
        <Table.Thead><Table.Tr><Table.Th>stages</Table.Th><Table.Th>feed stage, top [bottom]</Table.Th><Table.Th>start</Table.Th><Table.Th>objective</Table.Th><Table.Th>R</Table.Th><Table.Th>status</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>{L.neighbours.map((n, i) => (
          <Table.Tr key={i}><Table.Td>{n.stages}</Table.Td><Table.Td>{n.feedTop}</Table.Td><Table.Td>{n.start}</Table.Td><Table.Td>{f(n.objective, 4)}</Table.Td><Table.Td>{f(n.R, 5)}</Table.Td><Table.Td>{n.note}</Table.Td></Table.Tr>
        ))}</Table.Tbody>
      </Table>
    </Box>
  );
}

export function RelaxationCard(): JSX.Element {
  const a = useMethodRun(OPTIM15_CASE, [], "", "choupoSolve");
  const b = useMethodRun(OPTIM13_CASE, [], "", "choupoSolve");
  const La = useMemo(() => parseRelaxationLog(a.log ?? ""), [a.log]);
  const Lb = useMemo(() => parseRelaxationLog(b.log ?? ""), [b.log]);
  const verdict = (L: ReturnType<typeof parseRelaxationLog>): string =>
    L.replay === null ? "-" : L.replay.identical ? "the replay's fingerprint equals its table row's (bit for bit)" : "the replay differs from its table row";
  return (
    <Box data-orf-card="relaxation" p="xs" style={CARD}>
      <Stack gap={10}>
        <Box data-orf-engine-run="optim15">
          <Text size="sm" fw={700}>optim15: optim06's question by relaxation</Text>
          <OriginMark of="engine" run={run(OPTIM15_CASE, a.busy)} note="optim15_column_relaxation_optim06_twin, run in the page by the engine's own WASM build" />
          {a.err && <Text size="xs" c="red">{a.err}</Text>}
          {a.busy && La.loose.length === 0 && <Text size="xs" c="dimmed">the engine is running</Text>}
          {La.loose.length > 0 && (
            <Box data-pan-x="" style={{ overflowX: "auto" }}>
              <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-orf-loose="">
                <Table.Thead><Table.Tr><Table.Th>loose step, iteration</Table.Th><Table.Th>objective, kW</Table.Th><Table.Th>KKT error E_0</Table.Th><Table.Th>active stages</Table.Th><Table.Th>largest fractional share</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>{La.loose.map((r) => (
                  <Table.Tr key={r.it}><Table.Td>{r.it}</Table.Td><Table.Td>{f(r.objective, 2)}</Table.Td><Table.Td>{e3(r.e0, 2)}</Table.Td><Table.Td>{f(r.nActive, 3)}</Table.Td><Table.Td>{f(r.frac, 4)}</Table.Td></Table.Tr>
                ))}</Table.Tbody>
              </Table>
            </Box>
          )}
          {La.looseLine && <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }} data-orf-loose-line="">{La.looseLine}</Text>}
          {La.tightLine && <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{La.tightLine}</Text>}
          {La.neighbours.length > 0 && <NeighbourTable L={La} />}
          {La.best && (
            <Text size="sm" mt={4} data-orf-relax-verdict="optim15">
              Best ordinary column: {La.best.stages} stages, reboiler duty {f(La.best.objective, 3)} kW; relaxed answer integral to {e3(La.fractionalAtEnd, 1)};
              {" "}{La.solves ?? "-"} column solves in the relaxation, {La.failed ?? "-"} failed; {verdict(La)}.  The gap between the relaxed and the best ordinary objective is {e3(La.gap, 2)} kW, printed and not attributed.
            </Text>
          )}
        </Box>
        <Box data-orf-engine-run="optim13">
          <Text size="sm" fw={700}>optim13: the feed tray of Biegler, Grossmann and Westerberg, Table 17.4</Text>
          <OriginMark of="engine" run={run(OPTIM13_CASE, b.busy)} note="optim13_column_relaxation_biegler, run in the page; a comparison with the book, whose pressures and vapour pressures differ from the case's" />
          {b.err && <Text size="xs" c="red">{b.err}</Text>}
          {b.busy && Lb.neighbours.length === 0 && <Text size="xs" c="dimmed">the engine is running</Text>}
          {Lb.neighbours.length > 0 && <NeighbourTable L={Lb} />}
          {Lb.best && (
            <Text size="sm" mt={4} data-orf-relax-verdict="optim13">
              Best ordinary column: {Lb.best.stages} stages, objective P1 - 50 r = {f(Lb.best.objective, 4)}; the book prints 13.144 at four tray pressures, the case runs one: a comparison and not a check.  {verdict(Lb)}.
            </Text>
          )}
        </Box>
        <Cites ids={["optim15", "optim13", "relaxLoose", "relaxTight", "relaxInadm", "relaxReplay"]} />
      </Stack>
    </Box>
  );
}

// ---- optim14: the MT1 problem, as recorded -------------------------------------------------------------

export function Mt1Card(): JSX.Element {
  const m = mt1Facts();
  return (
    <Box data-orf-card="mt1" p="xs" style={CARD}>
      <Stack gap={6}>
        <OriginMark of={["engine", "reference"]} note="the Choupo columns are stored results and recorded runs of optim14_column_relaxation_mt1 with hessian rowSecant, as in the Theory Guide, 'The witnesses as tutorials'; the paper's column is Viswanathan and Grossmann 1993, Tables XV and XVI.  Not run in the page: over ten minutes natively" />
        <Box data-pan-x="" style={{ overflowX: "auto" }}>
          <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-orf-mt1="">
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>paper</Table.Th><Table.Th>Choupo</Table.Th><Table.Th>paper's design in the case's model</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{MT1_RECORD.rows.map((r) => (
              <Table.Tr key={r.what}><Table.Td>{r.what}</Table.Td><Table.Td>{r.paper}</Table.Td><Table.Td>{r.choupo}</Table.Td><Table.Td>{r.same}</Table.Td></Table.Tr>
            ))}</Table.Tbody>
          </Table>
        </Box>
        <Box data-orf-mt1-log="">
          <OriginMark of="engine" run={{ mode: "recorded", case: OPTIM14_CASE, commit: MINLP_RECORD_COMMIT }} note="the lines of the log of the recorded run (native, over ten minutes), quoted as printed" />
          <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{MT1_LOG.looseLine}</Text>
          <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{MT1_LOG.tightLine}</Text>
          <Text size="sm" mt={4}>
            The relaxed answer: objective {MT1_LOG.relaxed.objective.toFixed(3)}, {MT1_LOG.relaxed.nActive} active stages, largest fractional share {MT1_LOG.relaxed.fractional} (the run marks it FRACTIONAL), {MT1_LOG.relaxed.solves} column solves.
            The neighbourhood ran {MT1_LOG.best.neighbourhoodSolves} more; its best column has {MT1_LOG.best.stages} stages and objective {MT1_LOG.best.objective.toFixed(3)}, so it lies above the relaxed value by {MT1_LOG.best.gap.toFixed(3)} and the replay equals its table row.
          </Text>
        </Box>
        <Text size="sm">
          The engine counts the reboiler, so its objective is the paper's plus one: {m.paperObjectiveEngineForm.toFixed(3)} for the paper's design, {m.objectiveEngine.toFixed(3)} for the best column found.  The distillate rate equals the paper's, which the two purities and the feeds force.
          The case has one pressure where the paper has four.  The last column of the table solves the paper's design in the case's model: the reflux ratio differs by {m.paperDesign.refluxBelowPaper.toFixed(3)}, so the models nearly agree there.  Whether fewer than 30 trays are feasible in the paper's own model is not determined.
        </Text>
        <Cites ids={["optim14", "relaxMaxIter", "ipLimit", "relaxLocal"]} />
      </Stack>
    </Box>
  );
}

// ---- the tricks --------------------------------------------------------------------------------------------------------------------

const GROUP: Record<Trick["group"], string> = { parallel: "MADS in blocks", search: "The search step", relaxation: "Column design by relaxation" };

export function TrickCards(): JSX.Element {
  return (
    <Stack gap="sm" data-orf-tricks="">
      {TRICKS.map((t) => (
        <Box key={t.n} p="xs" data-orf-trick={t.n} style={CARD}>
          <Text size="xs" c="dimmed" fw={700} tt="uppercase">{GROUP[t.group]}</Text>
          <Title order={5}>{t.n}. {t.name}</Title>
          <Stack gap={3} mt={4}>
            <Text size="sm"><Text span fw={700}>The device. </Text>{t.plain}</Text>
            <Text size="sm"><Text span fw={700}>Why it is needed. </Text>{t.why}</Text>
            <Text size="sm"><Text span fw={700}>What it can hide. </Text>{t.hides}</Text>
            <Text size="sm"><Text span fw={700}>What the run says. </Text>{t.log}</Text>
          </Stack>
          <Cites ids={t.cites} />
        </Box>
      ))}
    </Stack>
  );
}

