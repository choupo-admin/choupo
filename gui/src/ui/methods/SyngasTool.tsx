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
  SyngasTool -- the chapter "Synthesis gas: one gas, many products" (C109;
  rewritten as a handbook chapter with a live engine, C535).

  The figure stands first: the equilibrium steam reformer, three controls, run
  at once.  The sixteen sections of `syngasLesson` follow, each with the
  worked example drawn from its own bench where its quantity is defined; the
  problems and the limits close.  Seven examples run the engine on an
  in-browser copy of a bundled tutorial (syngasExercise.ts), and each starts
  its run only when it comes near the viewport: seven solves at the opening of
  the chapter would hold the figure back (the C101 rule).

  THE ENGINE DECIDES, THE CHAPTER DRAWS.  Every example writes its edits into
  the host's declared text, runs the copy, and tabulates what the engine
  published: outlet flows, the reactor's KPIs, and two ratios of the outlet
  flows (H2/CO and the module) whose arithmetic is in syngasExercise.ts and is
  recomputed by the test from a native run.  The sentence each guided case
  carries sits beside the engine's answer and is held to it by the test.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Alert, Anchor, Box, Button, Code, Group, Loader, ScrollArea, Table, Text, Title,
} from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { caseTabSearch, openAppTab } from "../openInTab.js";
import { KnobNumber } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { setActiveMethodTool } from "./registry.js";
import {
  BENCHES, BENCH_STAGES, COLUMNS, KNOBS, MOVES, READOUTS, START,
  benchCase, fmtReadout, outletFlows, readout, runDataOf,
  type BenchId, type CaseEdit, type ReadoutId, type RunData, type Stage, type SyngasMove, type SyngasPart,
} from "./syngasExercise.js";
import { SYNGAS_LIMITS, SYNGAS_OPENING, SYNGAS_QUIZ, SYNGAS_STEPS } from "./syngasLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

const BORDER = "var(--mantine-color-default-border)";

/** The declaration a move changes, as a diff a reader can copy. */
function EditDiff({ edits, title }: { edits: readonly CaseEdit[]; title: string }): JSX.Element | null {
  if (edits.length === 0) return null;
  return (
    <Box mt={8}>
      <Text size="xs" fw={600}>{title}</Text>
      {edits.map((e, i) => (
        <Code key={i} block mt={4} style={{ whiteSpace: "pre-wrap", fontSize: 11 }}>
          {`// ${e.file}${e.unit ? `, unit ${e.unit}` : ""}\n`
            + `- ${e.from.trim()}\n+ ${e.to.trim()}`}
        </Code>
      ))}
    </Box>
  );
}

/** The readouts of each stage, and the outlet flows, as the engine published them. */
function StageTable({ data, stages, cols }: {
  data: RunData; stages: readonly Stage[]; cols: readonly ReadoutId[];
}): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }} mt={6}>
      <Table striped withTableBorder fz="xs">
        <Table.Thead><Table.Tr>
          <Table.Th>stage</Table.Th>
          {cols.map((c) => (
            <Table.Th key={c} ta="right" title={READOUTS[c].meaning}>
              {READOUTS[c].label}{READOUTS[c].unit !== "-" ? ` [${READOUTS[c].unit}]` : ""}
            </Table.Th>
          ))}
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {stages.map((s) => (
            <Table.Tr key={s.unit + s.out}>
              <Table.Td>{s.label}</Table.Td>
              {cols.map((c) => (
                <Table.Td key={c} ta="right" ff="monospace">{fmtReadout(c, readout(data, s, c))}</Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" fw={600} mt={8}>Outlet flows [kmol/h]</Text>
      <Table withTableBorder fz="xs" mt={2}>
        <Table.Tbody>
          {stages.map((s) => (
            <Table.Tr key={s.out}>
              <Table.Td style={{ whiteSpace: "nowrap" }}>{s.out}</Table.Td>
              <Table.Td ff="monospace">
                {outletFlows(data, s).map((f) => `${f.c} ${f.kmolh.toPrecision(4)}`).join("   ")}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** A point on the ratio map: the outlet of one route of Example 5. */
interface GasPoint { id: string; label: string; r: number; m: number }

/** H2/CO (log) against the module, with the stoichiometric targets of step 10.
 *  It draws only gases the engine produced in Example 5, and no line between
 *  them: a point is a run, and a line would carry a claim no run evaluated. */
function RatioMap({ points }: { points: readonly GasPoint[] }): JSX.Element {
  const W = 560, H = 300, L = 52, R = 16, T = 14, B = 40;
  const xMin = Math.log10(0.5), xMax = Math.log10(500);
  const X = (r: number) => L + ((Math.log10(r) - xMin) / (xMax - xMin)) * (W - L - R);
  const Y = (m: number) => T + (1 - m / 3.5) * (H - T - B);
  const INK = "var(--mantine-color-text)";
  const GUIDE = "var(--mantine-color-dimmed)";
  const ticks = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
  return (
    <Box mt={8} style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
        aria-label="H2/CO against the module for the gases of Example 5">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} />
        <line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={X(t)} y1={H - B} x2={X(t)} y2={H - B + 4} stroke={INK} />
            <text x={X(t)} y={H - B + 15} fontSize={10} fill={INK} textAnchor="middle">{t}</text>
          </g>
        ))}
        {[0, 1, 2, 3].map((m) => (
          <g key={m}>
            <line x1={L - 4} y1={Y(m)} x2={L} y2={Y(m)} stroke={INK} />
            <text x={L - 7} y={Y(m) + 3} fontSize={10} fill={INK} textAnchor="end">{m}</text>
          </g>
        ))}
        <text x={(L + W - R) / 2} y={H - 6} fontSize={11} fill={INK} textAnchor="middle">
          H₂/CO [mol/mol, log scale]
        </text>
        <text x={12} y={(T + H - B) / 2} fontSize={11} fill={INK} textAnchor="middle"
          transform={`rotate(-90 12 ${(T + H - B) / 2})`}>module M</text>
        <line x1={L} y1={Y(2)} x2={W - R} y2={Y(2)} stroke={GUIDE} strokeDasharray="4 3" />
        <text x={W - R - 2} y={Y(2) - 4} fontSize={10} fill={GUIDE} textAnchor="end">methanol: M ≈ 2</text>
        <line x1={X(2)} y1={T} x2={X(2)} y2={H - B} stroke={GUIDE} strokeDasharray="4 3" />
        <text x={X(2) + 3} y={T + 10} fontSize={10} fill={GUIDE}>Fischer-Tropsch: H₂/CO ≈ 2</text>
        <line x1={X(1)} y1={T} x2={X(1)} y2={H - B} stroke={GUIDE} strokeDasharray="4 3" />
        <text x={X(1) - 3} y={T + 10} fontSize={10} fill={GUIDE} textAnchor="end">oxo ≈ 1</text>
        {points.filter((p) => Number.isFinite(p.r) && Number.isFinite(p.m) && p.r > 0).map((p) => (
          <g key={p.id}>
            <circle cx={X(Math.min(Math.max(p.r, 0.5), 500))} cy={Y(Math.min(Math.max(p.m, 0), 3.5))}
              r={4.5} fill="var(--mantine-color-accent-6)" />
            <text x={X(Math.min(Math.max(p.r, 0.5), 500)) + 7}
              y={Y(Math.min(Math.max(p.m, 0), 3.5)) - 6} fontSize={10} fill={INK}>{p.label}</text>
          </g>
        ))}
      </svg>
      <Text size="xs" c="dimmed">
        {points.length === 0
          ? "No outlet placed yet; each case of the example is placed here when its run ends."
          : `${points.length} outlet(s) placed; each point is the last stage of one case of the example.`}
      </Text>
    </Box>
  );
}

/** True once the element has come within a screen of the viewport (and stays
 *  true); true at once where no IntersectionObserver exists. */
function useNearViewport(eager: boolean): [React.RefObject<HTMLDivElement>, boolean] {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || !ref.current) return undefined;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) setNear(true);
    }, { rootMargin: "600px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return [ref, near];
}

/** One bench's worked example (or, with no number, the figure): its guided
 *  cases, its numbers where it has them, and the engine's answer; in the
 *  destinations example the ratio map as well. */
function Exercise({ part, n, title, eager = false }: {
  part: SyngasPart; n?: number; title: string; eager?: boolean;
}): JSX.Element {
  const moves: readonly SyngasMove[] = [START[part], ...MOVES[part]];
  const kn = KNOBS[part];
  const [ref, near] = useNearViewport(eager);
  const [chosenState, setChosen] = useState<string | null>(null);
  const [values, setValues] = useState<{ [id: string]: number }>({});
  const [points, setPoints] = useState<GasPoint[]>([]);
  //  The example opens on the case as shipped, and runs once it is near.
  const chosen = chosenState ?? (near ? START[part].id : null);

  const move = chosen && chosen !== "knob" ? moves.find((m) => m.id === chosen) : undefined;
  const bench: BenchId | null = move ? move.bench : chosen === "knob" && kn ? kn.bench : null;
  const edits: readonly CaseEdit[] = move ? move.edits
    : chosen === "knob" && kn
      ? kn.knobs.filter((k) => values[k.id] !== undefined && values[k.id] !== k.shipped)
        .map((k) => k.edit(values[k.id]!))
      : [];
  const stageIdx = move?.stages ?? (chosen === "knob" ? kn?.stages : undefined);
  const stages: readonly Stage[] = bench
    ? (stageIdx ?? BENCH_STAGES[bench].map((_, i) => i)).map((i) => BENCH_STAGES[bench][i]!)
    : [];
  const run = useCaseFilesRun(bench ? () => benchCase(bench, edits) : null,
    `syngas\u0000${bench}\u0000${JSON.stringify(edits)}`, "choupoSolve");
  const data = useMemo(() => (run.result && run.err === null ? runDataOf(run.result) : null),
    [run.result, run.err]);
  const live: EngineRun | undefined = bench
    ? { mode: "live", case: BENCHES[bench].host, busy: run.busy,
      runKey: `${bench}:${JSON.stringify(edits)}` }
    : undefined;

  //  The destinations example collects each outlet it runs onto the ratio map.
  useEffect(() => {
    if (part !== "destinations" || !data || !move || stages.length === 0) return;
    const last = stages[stages.length - 1]!;
    const p: GasPoint = { id: move.id, label: move.label,
      r: readout(data, last, "H2_CO"), m: readout(data, last, "M") };
    setPoints((ps) => [...ps.filter((q) => q.id !== p.id), p]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return (
    <Box ref={ref} p="sm" style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }}
      data-syngas-exercise={part} {...(n !== undefined ? { "data-example": n } : { "data-card": "syngas-figure" })}>
      <Title order={5}>{n !== undefined ? `Example ${n}. ${title}` : title}</Title>
      <OriginMark of={["engine", "page", "assumption"]} run={live}
        note="the cases are declared edits of the host tutorial; the stage tables are the edited copy solved in the browser (choupoSolve); the ratios are computed from its streams by this chapter" />
      <Group gap={6} mt={8}>
        {moves.map((m) => (
          <Button key={m.id} size="compact-xs" variant={chosen === m.id ? "filled" : "default"}
            onClick={() => { setChosen(m.id); setValues({}); }}>
            {m.label}
          </Button>
        ))}
      </Group>
      {kn && (
        <Group mt={10} gap="md" align="flex-end">
          {kn.knobs.map((k) => (
            <Box key={k.id} w={200}>
              <KnobNumber label={`${k.label} [${k.unit}]`} value={values[k.id] ?? k.shipped}
                min={k.min} max={k.max} step={k.step} decimals={k.step < 1 ? 2 : 0}
                onChange={(v) => { setValues((vs) => ({ ...vs, [k.id]: v })); setChosen("knob"); }} />
            </Box>
          ))}
        </Group>
      )}
      {chosen === null ? (
        <Text size="sm" mt={10} c="dimmed">
          The engine is run on this bench when the example comes into view.
        </Text>
      ) : (
        <>
          {move && move.expect && (
            <Text size="sm" mt={10}><Text span fw={600}>Result. </Text>{move.expect}</Text>
          )}
          {chosen === "knob" && (
            <Text size="sm" mt={10} c="dimmed">Declared values: the engine&apos;s answer for them follows.</Text>
          )}
          {bench && <EditDiff edits={edits} title="Declaration changed" />}
          {run.err !== null ? (
            <Alert color="red" variant="light" mt={8} title="The engine stopped the run">
              <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
            </Alert>
          ) : run.busy || !data ? (
            <Group gap="sm" mt={8} wrap="nowrap">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">solving the bench</Text>
            </Group>
          ) : (
            <StageTable data={data} stages={stages} cols={COLUMNS[part]} />
          )}
          {bench && (
            <Text size="xs" c="dimmed" mt={6}>Bench: {BENCHES[bench].host}: {BENCHES[bench].about}</Text>
          )}
        </>
      )}
      {part === "destinations" && <RatioMap points={points} />}
    </Box>
  );
}

/** The benches: which tutorial each copies and what the copy changes. */
function Benches(): JSX.Element {
  const [open, setOpen] = useState<BenchId | null>(null);
  const ids = Object.keys(BENCHES) as BenchId[];
  return (
    <Box p="sm" style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }} data-card="syngas-benches">
      <Title order={5}>Benches and the edits of each copy</Title>
      <OriginMark of="assumption" note="the edits each copy makes to its host tutorial" />
      <Text size="xs" c="dimmed" mt={4}>
        No case was written for this chapter.  Each example runs an in-browser copy of a bundled
        tutorial, edited as shown; the tutorial on disk is unchanged and each opens in its own tab.
      </Text>
      {ids.map((id) => {
        const b = BENCHES[id];
        return (
          <Box key={id} mt={8}>
            <Text size="sm"><Text span fw={600}>{id}</Text>: {b.host}, {b.about}</Text>
            <Group gap={6} mt={4}>
              <Button size="compact-xs" variant="default"
                onClick={() => openAppTab(caseTabSearch(b.host))}>
                Host case in a new tab
              </Button>
              {(b.base.length > 0 || b.adds) && (
                <Button size="compact-xs" variant="default"
                  onClick={() => setOpen((o) => (o === id ? null : id))}>
                  {open === id ? "Hide the edits of the copy" : "Show the edits of the copy"}
                </Button>
              )}
            </Group>
            {open === id && (
              <ScrollArea.Autosize mah={360} mt={4}>
                <EditDiff edits={b.base} title="Edits to the host" />
                {Object.entries(b.adds ?? {}).map(([rel, body]) => (
                  <Box key={rel} mt={6}>
                    <Text size="xs" fw={600}>Added file {rel}</Text>
                    <Code block style={{ fontSize: 11 }}>{body}</Code>
                  </Box>
                ))}
              </ScrollArea.Autosize>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

export function SyngasTool(): JSX.Element {
  const link = (id: Parameters<typeof setActiveMethodTool>[0], label: string) => (
    <Anchor component="button" type="button" onClick={() => setActiveMethodTool(id)}>{label}</Anchor>
  );
  const related = (
    <Text size="sm" data-syngas-related="">
      The equilibrium methods used in the examples are treated in the chapters{" "}
      {link("approach-to-equilibrium", "Gibbs reactor and approach to equilibrium")},{" "}
      {link("declared-pathways", "Equilibrium over declared reactions")},{" "}
      {link("equilibrium-landscapes", "Equilibrium landscapes")} and{" "}
      {link("element-potential", "How a Gibbs reactor solves")}; the loop a syngas feeds is treated in{" "}
      {link("limiting-reactant", "Limiting reactant and feed ratio in a recycle loop")}.
    </Text>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const ex = (part: SyngasPart, n: number, title: string): Piece =>
    bench(<Exercise part={part} n={n} title={title} />);
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SYNGAS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "composition", title: SYNGAS_STEPS[0]!.title,
      pieces: [
        bench(<Exercise part="reformer" title="Equilibrium steam reformer: three controls and the engine's outlet" eager />),
        { kind: "step", n: 1 },
      ] },
    section("routes", 2),
    section("equilibrium-reformer", 3, bench(related)),
    section("adiabatic-routes", 4, ex("routes", 1, "Outlet of partial oxidation, autothermal reforming and CO2 reforming")),
    section("temperature-pressure", 5, ex("pressure", 2, "Methane conversion against pressure and temperature")),
    section("pressure-practice", 6),
    section("carbon", 7, ex("carbon", 3, "Carbon activity and deposited graphite against the steam ratio")),
    section("shift", 8, ex("shift", 4, "Carbon monoxide left after one and two shift stages")),
    section("shift-stages", 9),
    section("product-ratios", 10, ex("destinations", 5, "H2/CO and module of the gas of each route")),
    section("module", 11),
    section("cleaning", 12),
    section("psa", 13, ex("cleaning", 6, "Hydrogen purity and recovery against regeneration pressure and purge")),
    section("history", 14),
    section("reverse-shift", 15, ex("future", 7, "Reverse shift of CO2 and hydrogen")),
    section("loops", 16, bench(<Benches />)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Synthesis gas: one gas, many products",
    question: SYNGAS_OPENING,
    steps: SYNGAS_STEPS, quiz: SYNGAS_QUIZ, limits: SYNGAS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="syngas" doc={doc} />;
}

export default SyngasTool;

export { SYNGAS_LIMITS, SYNGAS_OPENING, SYNGAS_QUIZ, SYNGAS_STEPS };
