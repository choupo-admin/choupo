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
  The heterogeneous section of the residue-curves chapter: the map of water,
  ethanol and benzene (two liquids over part of the triangle), drawn from the
  tables of ONE choupoSolve run of a bundled case (the `ternary` view with
  `residueCurves on`; reading and arithmetic in gui/src/case/
  residueCurvesHetero.ts).  Only ResidueCurvesTool imports this file.

  The run starts when the section comes near the screen, not with the page:
  the case solves 325 grid nodes serially (a two-liquid package), and the
  chapter's first figure must not wait behind it.

  Colours come from the theme's inks (never a hex literal).
\*---------------------------------------------------------------------------*/

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Alert, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import {
  RCM_HETERO_COMPS, RCM_HETERO_WITNESS, readHetero, regionOfComposition,
  type HeteroRun, type HSingular, type HSplit,
} from "../../case/residueCurvesHetero.js";
import type { Vec3 } from "../../case/residueCurves.js";
import { ink, phaseInk } from "../../theme/inks.js";
import { OriginMark, type OriginKind } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const TEXT = "var(--mantine-color-text)";
const BODY = "var(--mantine-color-body)";

const fmt = (v: number, d = 2): string => {
  if (!Number.isFinite(v)) return "—";
  const s = v.toFixed(d);
  return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
};
const comp3 = (x: Vec3, d = 4): string => `${x.map((v) => fmt(v, d)).join(" / ")}`;

// ---- the run ------------------------------------------------------------------------------

export interface HeteroState {
  run: HeteroRun | null;
  busy: boolean;
  err: string | null;
  /** Attach to the section's first element: the run starts when it nears the screen. */
  watch: (el: Element | null) => void;
}

/** The run of the bundled case, started when the section is near the screen, and its tables read. */
export function useHeteroRun(): HeteroState {
  const [seen, setSeen] = useState(false);
  //  The watched element is held in state and observed from an effect, so the
  //  observer follows the element React actually keeps mounted and is
  //  disconnected on unmount (a callback ref that built its own observer never
  //  fired in the browser: the section stayed on "the run starts ...").
  const [el, setEl] = useState<Element | null>(null);
  const watch = useCallback((node: Element | null) => { if (node) setEl(node); }, []);
  useEffect(() => {
    if (seen || !el) return;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, seen]);
  const r = useMethodRun(seen ? RCM_HETERO_WITNESS : null, [], "heterogeneous", "choupoSolve");
  const run = useMemo(() => {
    const res = r.result;
    if (!res) return null;
    //  The view's tables ride csvFiles (every CSV the run wrote) and postProcessingFiles (the tree).
    return readHetero({ ...(res.postProcessingFiles ?? {}), ...(res.csvFiles ?? {}) }, res.log ?? r.log);
  }, [r.result, r.log]);
  return { run, busy: r.busy, err: r.err, watch };
}

/** The sentence added to the binodal-gap limit: the engine's own figures for the gap. */
export function heteroGapSentence(run: HeteroRun | null): string | null {
  if (!run || !run.gap) return null;
  const g = run.gap;
  const wat = [g.a.x[0], g.b.x[0]].sort((p, q) => p - q);
  return `From the run: the two branches of the table end ${fmt(g.length, 3)} apart (the triangle side is 1), `
    + `at water mole fractions ${fmt(wat[0]!, 3)} and ${fmt(wat[1]!, 3)} and ${fmt(g.a.T, 2)} K and `
    + `${fmt(g.b.T, 2)} K; the table holds ${run.ties.length} tie lines and the longest `
    + `spans the whole triangle.`;
}

// ---- small frames ---------------------------------------------------------------------------

function HExample({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-example={n} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={6}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

function Pending({ state, what }: { state: HeteroState; what: string }): JSX.Element {
  if (state.err)
    return (
      <Alert color="red" variant="light" title="The engine run did not finish">
        <Text size="sm">{state.err}</Text>
      </Alert>
    );
  return (
    <Group gap={8}>
      {state.busy ? <Loader size="xs" /> : null}
      <Text size="sm" c="dimmed">
        {state.busy ? `${what}  The case is running in choupoSolve (325 grid nodes).`
          : "The run starts when this section is near the screen."}
      </Text>
    </Group>
  );
}

// ---- the figure -----------------------------------------------------------------------------

const W = 640, H = 560, L = 470, X0 = 90, Y0 = 500;
const px = (X: number): number => X0 + L * X;
const py = (Y: number): number => Y0 - L * Y;
const path = (pts: readonly { X: number; Y: number }[]): string =>
  pts.map((p, k) => `${k ? "L" : "M"}${px(p.X).toFixed(1)},${py(p.Y).toFixed(1)}`).join(" ");

function SingularMarker({ s, colour }: { s: HSingular; colour: string }): JSX.Element {
  const X = px(s.X), Y = py(s.Y);
  if (s.type === "stable node")
    return <rect x={X - 5} y={Y - 5} width={10} height={10} fill={colour} stroke={TEXT} strokeWidth={1} />;
  if (s.type === "saddle")
    return <polygon points={`${X},${Y - 6.5} ${X + 6.5},${Y} ${X},${Y + 6.5} ${X - 6.5},${Y}`}
      fill={colour} stroke={TEXT} strokeWidth={1} />;
  return <circle cx={X} cy={Y} r={6} fill={colour} stroke={TEXT} strokeWidth={1} />;
}

/** The label of an azeotrope: its place (left edge, bottom edge, right edge, interior) sets the side. */
function SingularLabel({ s }: { s: HSingular }): JSX.Element | null {
  if (s.kind === 0) return null;
  const X = px(s.X), Y = py(s.Y);
  const text = `${s.name === "ternary" ? "ternary azeotrope" : `${s.name} azeotrope`}${s.liquids === 2 ? " (two liquids)" : ""}`;
  const T = `${fmt(s.T, 2)} K, ${s.type}`;
  //  Edge points keep their label inside the triangle (the left margin is narrow): the left edge
  //  writes to the right, the right edge to the left, the bottom edge below; the interior writes right.
  const bottom = s.x[0] === 0, onRight = s.kind === 1 && s.x[1] === 0;   // bottom: no water; right edge: no ethanol
  const [dx, dy, anchor]: [number, number, "start" | "end" | "middle"] =
    bottom ? [0, 26, "middle"] : onRight ? [-12, -2, "end"] : [12, -2, "start"];
  const common = { fontSize: 11, fill: TEXT, stroke: BODY, strokeWidth: 3, paintOrder: "stroke" } as const;
  return (
    <g>
      <text x={X + dx} y={Y + dy} textAnchor={anchor} {...common}>{text}</text>
      <text x={X + dx} y={Y + dy + 13} textAnchor={anchor} {...common}>{T}</text>
    </g>
  );
}

export function HeteroFigure({ run }: { run: HeteroRun }): JSX.Element {
  const cTie = ink("warning"), cCurve = ink("info"), cBin = ink("heat"), cLiquid = phaseInk("liquid");
  const typeColour = { "unstable node": ink("success"), "stable node": ink("experimental"), saddle: ink("model") };
  const corners = [
    { name: RCM_HETERO_COMPS[0], X: 0.5, Y: Math.sqrt(3) / 2, dx: 0, dy: -12, anchor: "middle" },
    { name: RCM_HETERO_COMPS[1], X: 0, Y: 0, dx: -8, dy: 18, anchor: "end" },
    { name: RCM_HETERO_COMPS[2], X: 1, Y: 0, dx: 8, dy: 18, anchor: "start" },
  ] as const;
  const gap = run.gap;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 680, display: "block" }}
      role="img" data-rcm-hetero-figure=""
      aria-label="Residue curve map of water, ethanol and benzene with the boiling two-liquid region, its envelope and tie lines">
      <path d={`M${px(0)},${py(0)} L${px(1)},${py(0)} L${px(0.5)},${py(Math.sqrt(3) / 2)} Z`}
        fill="none" stroke={GRID} strokeWidth={1.5} />
      {run.nodes.filter((n) => n.liquids === 2).map((n, k) => (
        <circle key={k} cx={px(n.X)} cy={py(n.Y)} r={4} fill={cLiquid} opacity={0.3} />
      ))}
      {run.curves.map((c) => (
        <path key={c.id} d={path(c.pts)} fill="none" stroke={cCurve} strokeWidth={1} opacity={0.75} />
      ))}
      {run.ties.map((t) => (
        <path key={t.id} d={path([t.I, t.II])} fill="none" stroke={cTie} strokeWidth={1.2} strokeDasharray="5 3" />
      ))}
      {run.branches.map((b, k) => (
        <path key={k} d={path(b)} fill="none" stroke={cBin} strokeWidth={2.4} />
      ))}
      {gap ? (
        <text x={px((gap.a.X + gap.b.X) / 2) - 8} y={py((gap.a.Y + gap.b.Y) / 2)} textAnchor="end"
          fontSize={11} fill={TEXT} stroke={BODY} strokeWidth={3} paintOrder="stroke">
          branches open: {fmt(gap.length, 3)}
        </text>
      ) : null}
      {run.singular.map((s, k) => <SingularMarker key={k} s={s} colour={typeColour[s.type]} />)}
      {run.singular.map((s, k) => <SingularLabel key={`l${k}`} s={s} />)}
      {corners.map((c) => (
        <text key={c.name} x={px(c.X) + c.dx} y={py(c.Y) + c.dy} textAnchor={c.anchor} fontSize={14}
          fontWeight={700} fill={TEXT}>{c.name}</text>
      ))}
    </svg>
  );
}

function Legend(): JSX.Element {
  const sw = (colour: string, dash?: string): JSX.Element => (
    <svg width={26} height={10} aria-hidden="true">
      <line x1={0} y1={5} x2={26} y2={5} stroke={colour} strokeWidth={2} strokeDasharray={dash} />
    </svg>
  );
  return (
    <Group gap="md" wrap="wrap" data-rcm-hetero-legend="">
      <Group gap={4}>{sw(ink("info"))}<Text size="xs">residue curves</Text></Group>
      <Group gap={4}>{sw(ink("heat"))}<Text size="xs">envelope of the boiling two-liquid region</Text></Group>
      <Group gap={4}>{sw(ink("warning"), "5 3")}<Text size="xs">tie lines</Text></Group>
      <Group gap={4}>
        <svg width={12} height={12} aria-hidden="true"><circle cx={6} cy={6} r={4} fill={phaseInk("liquid")} opacity={0.3} /></svg>
        <Text size="xs">grid node that boils as two liquids</Text>
      </Group>
      <Text size="xs">circle: unstable node; square: stable node; diamond: saddle</Text>
    </Group>
  );
}

/** The figure's block: the live summary, the drawing and its legend; the run's state while it waits. */
export function HeteroBlock({ state }: { state: HeteroState }): JSX.Element {
  const run = state.run;
  const types = run ? run.singular.reduce<Record<string, number>>((m, s) => {
    m[s.type] = (m[s.type] ?? 0) + 1; return m;
  }, {}) : {};
  const ended = run ? run.curves.filter((c) => c.pts.length > 0) : [];
  return (
    <Box px="sm" py="sm" ref={state.watch} data-rcm-hetero="" style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={4}>Water, ethanol and benzene: the heterogeneous map</Text>
      <Box mb={8}>
        <OriginMark of={["engine", "page"]}
          note="every curve, point and table is the engine's output of one choupoSolve run of the bundled case; the page draws it, and computes only the open gap of the envelope and the region readings" />
      </Box>
      <Stack gap={10}>
        {!run ? <Pending state={state} what="The heterogeneous map is being computed." /> : (
          <>
            <Text size="sm">
              {run.nTwo} of {run.nodes.length} grid nodes boil as two liquids (and {run.nNoPair} lack a
              stable pair of liquids); {run.singular.length} singular points ({types["stable node"] ?? 0} stable
              nodes, {types["saddle"] ?? 0} saddles, {types["unstable node"] ?? 0} unstable node);{" "}
              {ended.length} residue curves.
            </Text>
            <HeteroFigure run={run} />
            <Legend />
          </>
        )}
      </Stack>
    </Box>
  );
}

// ---- Example 7: the singular points ------------------------------------------------------------

export function HeteroSingularExample({ state }: { state: HeteroState }): JSX.Element {
  const run = state.run;
  return (
    <HExample n={7} title="Singular points of the water, ethanol and benzene map" origin="engine"
      originNote="the rows of the run's singular table, with the lines the run prints for them">
      {!run ? <Pending state={state} what="The singular points are being computed." /> : (
        <>
          <Text size="sm">
            The engine locates seven singular points: the three pure components, the three binary
            azeotropes and one ternary azeotrope.  A point whose liquid is two liquids is typed from the
            eigenvalues of the Jacobian only, because the boiling temperature is flat along its tie line.
          </Text>
          <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
            <Table withTableBorder fz="sm" data-rcm-hetero-singular="">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Point</Table.Th>
                  <Table.Th>x (water / ethanol / benzene)</Table.Th>
                  <Table.Th>T / K</Table.Th>
                  <Table.Th>Type</Table.Th>
                  <Table.Th>Liquids</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {run.singular.map((s, k) => (
                  <Table.Tr key={k}>
                    <Table.Td>{s.kind === 0 ? `pure ${s.name}` : s.kind === 1 ? `${s.name} azeotrope` : "ternary azeotrope"}</Table.Td>
                    <Table.Td>{comp3(s.x)}</Table.Td>
                    <Table.Td>{fmt(s.T, 2)}</Table.Td>
                    <Table.Td>{s.type}{s.jtype !== s.type ? ` (eigenvalues: ${s.jtype})` : ""}</Table.Td>
                    <Table.Td>{s.liquids}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
        </>
      )}
    </HExample>
  );
}

// ---- Example 8: the decanter --------------------------------------------------------------------

/** The point whose two liquids the example reads: the ternary azeotrope when it is heterogeneous. */
export function decanterSplit(run: HeteroRun): { s: HSingular; split: HSplit } | null {
  const s = run.singular.find((p) => p.kind === 2 && p.liquids === 2);
  const split = run.splits.find((p) => p.ternary);
  return s && split ? { s, split } : null;
}

export function HeteroDecanterExample({ state }: { state: HeteroState }): JSX.Element {
  const run = state.run;
  const d = run ? decanterSplit(run) : null;
  const regs = run && d
    ? [regionOfComposition(run.curves, d.split.xI), regionOfComposition(run.curves, d.split.xII)] : null;
  const name = (e: number): string => `${RCM_HETERO_COMPS[e]} (stable node)`;
  const close = d
    ? Math.max(...d.s.x.map((v, i) => Math.abs((1 - d.split.beta) * d.split.xI[i]! + d.split.beta * d.split.xII[i]! - v)))
    : NaN;
  const differ = regs && regs[0] && regs[1] ? regs[0].end !== regs[1].end : null;
  return (
    <HExample n={8} title="A decanter across the distillation boundary" origin={["engine", "page"]}
      originNote="the two liquids are the engine's, printed by the run for its heterogeneous azeotrope; the region of each is the end of the nearest drawn residue curve, the page's reading">
      {!run ? <Pending state={state} what="The heterogeneous azeotrope is being computed." /> : !d || !regs || !regs[0] || !regs[1] ? (
        <Text size="sm">
          The run did not print the two liquids of its ternary azeotrope, so the example is not drawn.
        </Text>
      ) : (
        <>
          <Text size="sm">
            The ternary azeotrope, an unstable node of the map at {fmt(d.s.T, 2)} K with the overall
            liquid {comp3(d.s.x)} (water / ethanol / benzene), boils as two liquids.  The tie line through
            it joins the liquids below; liquid II is the fraction {fmt(d.split.beta, 4)} of the overall
            liquid.  The lever rule returns the overall composition from them to within {close.toExponential(1)}{" "}
            (the print is rounded to four digits).
          </Text>
          <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
            <Table withTableBorder fz="sm" data-rcm-hetero-decanter="">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Liquid</Table.Th>
                  <Table.Th>x (water / ethanol / benzene)</Table.Th>
                  <Table.Th>Region (curves end at)</Table.Th>
                  <Table.Th>Nearest curve of another region</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {([["I", d.split.xI, regs[0]], ["II", d.split.xII, regs[1]]] as const).map(([lab, x, r]) => (
                  <Table.Tr key={lab}>
                    <Table.Td>{lab}</Table.Td>
                    <Table.Td>{comp3(x)}</Table.Td>
                    <Table.Td>{name(r.end)}; nearest curve {fmt(r.dist, 3)} away</Table.Td>
                    <Table.Td>{r.other ? `${RCM_HETERO_COMPS[r.other.end]}, ${fmt(r.other.dist, 3)} away` : "—"}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm">
            {differ
              ? `The two liquids lie in different distillation regions, the one whose curves end at ${RCM_HETERO_COMPS[regs[0].end]} and the one whose curves end at ${RCM_HETERO_COMPS[regs[1].end]}.  Distillation keeps the products of a feed in the feed's region; the decanter splits a liquid that boils as two liquids along its tie line into two liquids that stand in two regions, which is how a decanter crosses a boundary that distillation alone cannot cross.`
              : "On the nearest-curve reading the two liquids lie in the same region at this resolution, so the run does not show a crossing here."}
            {" "}The region is read from the sampled residue curves, not from the boundaries; the distance to
            the nearest curve of another region is the margin of the reading.
          </Text>
        </>
      )}
    </HExample>
  );
}
