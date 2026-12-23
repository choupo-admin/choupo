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
  LocalBalanceTool -- the chapter "Local balances and fluxes", the entry chapter
  of the branch "Transport phenomena" (tool id `local-balance`; BACKLOG C747,
  design docs/design/c747-entry-chapters.md P7), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: write the balance on a small volume and the three
  flux laws, and read the balance, its boundary conditions and the flux at a wall
  on one catalyst pellet that the engine solves.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The coefficients are golden rows
  of headNumbers01; the pellet is two live runs (thiele01, thiele02).  The
  effective coefficient, the modulus, the centre concentration of the closed form,
  the temperature rise, the surface flux, the conductance, the layer thickness and
  the three problems are the page's declared arithmetic, marked so.  No property
  and no balance is solved here.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import { LOCAL_LIMITS, LOCAL_OPENING, LOCAL_PROBLEMS, LOCAL_PROBLEM_DATA, LOCAL_STEPS, LOCAL_VARIANTS } from "./localBalanceLesson.js";
import {
  COEFFICIENT_CASE, ISO_CASE, THERMAL_CASE, centreFromModulus, centreRow, coefficientRows, diffusivityRows, effectiveFromParts,
  layerThickness, modulusFromParts, pelletRun, praterRise, solveFilm, solvePellet, solveWall, surfaceConductance, surfaceFlux,
  surfaceRow, temperatureRise, volumeVsFlux, type PelletRun,
} from "./localBalanceFacts.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

export const LOCAL_THEORY_LABEL = "sec:local-balance";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const sci = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? v.toExponential(3) : "—");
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

function Frame({ id, title, busy, arithmetic, source, children }: {
  id: string; title: string; busy: boolean; arithmetic: string; source: { case: string; mode: "live" | "golden" }; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={source.mode === "live" ? liveRun(source.case, busy, id) : { mode: "recorded", case: source.case, commit: "stored result" }}
        note="the values marked engine are results of the run, or stored results of the case" />
      <OriginMark of="page" arithmetic={arithmetic} note="every quotient, product and difference marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- the cards -----------------------------------------------------------------------

function CoefficientCard(): JSX.Element {
  return (
    <Frame id="coefficients" title="Example 1. The three coefficients at 20 °C and 1 atm (stored results)" busy={false}
      arithmetic="viscosity over density, and conductivity over density times heat capacity, each from the same case's rows"
      source={{ case: COEFFICIENT_CASE, mode: "golden" }}>
      {coefficientRows().map((r) => <Row key={r.id} what={`${r.what} (${r.law})`} value={g4(r.value)} unit={r.unit} by="engine" />)}
      {diffusivityRows().map((r) => <Row key={r.id} what={r.what} value={g4(r.value)} unit={r.unit} by="page" />)}
    </Frame>
  );
}

/** The concentration field against the closed form, drawn from the engine's own columns. */
export function FieldChart({ p }: { p: PelletRun }): JSX.Element {
  const W = 360, H = 190, L = 40, B = 28, T = 8, Rr = 8;
  const rows = p.field.rows, stride = Math.max(1, Math.floor(rows.length / 120));
  const pick = rows.filter((_, i) => i % stride === 0 || i === rows.length - 1);
  const x = (xi: number): number => L + xi * (W - L - Rr);
  const y = (u: number): number => T + (1 - u) * (H - T - B);
  const path = (f: (r: (typeof rows)[number]) => number): string => pick.map((r, i) => `${i === 0 ? "M" : "L"}${x(r.xi).toFixed(1)},${y(f(r)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 420 }} role="img" data-chart="field"
      aria-label="Concentration of the reactant against the radius, engine and closed form">
      <line x1={L} y1={T} x2={L} y2={H - B} stroke="currentColor" strokeWidth={1} />
      <line x1={L} y1={H - B} x2={W - Rr} y2={H - B} stroke="currentColor" strokeWidth={1} />
      {[0, 0.5, 1].map((u) => <text key={u} x={L - 6} y={y(u) + 4} fontSize={10} textAnchor="end" fill="currentColor">{u}</text>)}
      {[0, 0.5, 1].map((xi) => <text key={xi} x={x(xi)} y={H - B + 14} fontSize={10} textAnchor="middle" fill="currentColor">{xi}</text>)}
      <text x={(L + W) / 2} y={H - 4} fontSize={10} textAnchor="middle" fill="currentColor">r / R</text>
      <text x={10} y={(T + H - B) / 2} fontSize={10} textAnchor="middle" fill="currentColor" transform={`rotate(-90 10 ${(T + H - B) / 2})`}>c / c_s</text>
      <path d={path((r) => r.uClosed)} fill="none" stroke="var(--mantine-color-gray-6)" strokeWidth={3} data-series="closed" />
      <path d={path((r) => r.u)} fill="none" stroke="var(--mantine-color-blue-6)" strokeWidth={1.5} strokeDasharray="4 3" data-series="engine" />
    </svg>
  );
}

function PelletCard({ p, busy }: { p: PelletRun | null; busy: boolean }): JSX.Element {
  const dg = p?.diag;
  const phiParts = p ? modulusFromParts(p) : null;
  return (
    <Frame id="pellet" title="Example 2. The species balance in a sphere (engine run)" busy={busy}
      arithmetic="molecular coefficient times porosity over tortuosity; radius times the root of rate constant over effective coefficient; the modulus over its hyperbolic sine; the relative difference of two effectivenesses"
      source={{ case: ISO_CASE, mode: "live" }}>
      <Row what="molecular diffusion coefficient of CO in N2" value={g6(dg?.dMolecular)} unit="m²/s" by="engine" />
      <Row what="porosity of the pellet" value={g6(dg?.epsilonP)} unit="-" by="engine" />
      <Row what="tortuosity of the pores" value={g6(dg?.tau)} unit="-" by="engine" />
      <Row what="effective diffusion coefficient" value={g6(dg?.dEff)} unit="m²/s" by="engine" />
      <Row what="effective coefficient formed from the three above" value={g6(p ? effectiveFromParts(p) : null)} unit="m²/s" by="page" />
      <Row what="modulus on the radius" value={g6(dg?.phiChar)} unit="-" by="engine" />
      <Row what="modulus formed from the radius, the rate constant and the effective coefficient" value={g6(phiParts)} unit="-" by="page" />
      <Row what="concentration at the center, finite differences" value={g6(dg?.cCentre)} unit="-" by="engine" />
      <Row what="concentration at the center, closed form" value={g6(dg?.cCentreClosed)} unit="-" by="engine" />
      <Row what="concentration at the center formed from the modulus" value={g6(dg?.phiChar !== undefined ? centreFromModulus(dg.phiChar) : null)} unit="-" by="page" />
      <Row what="effectiveness factor, volume integral of the field" value={g6(dg?.eta)} unit="-" by="engine" />
      <Row what="effectiveness factor, flux at the surface" value={g6(dg?.etaFlux)} unit="-" by="engine" />
      <Row what="relative difference of the two" value={sci(p ? volumeVsFlux(p) : null)} unit="-" by="page" />
      <Table.Tr data-number-of="engine"><Table.Td colSpan={4}>{p ? <FieldChart p={p} /> : <Text size="xs">—</Text>}</Table.Td></Table.Tr>
    </Frame>
  );
}

function BoundaryCard({ iso, th, busy }: { iso: PelletRun | null; th: PelletRun | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="boundary" title="Example 3. The boundary values and the heat balance of the same volume (engine runs)" busy={busy}
      arithmetic="the Prater number times the surface temperature times the fall of concentration between surface and center; the difference of two temperatures of the field"
      source={{ case: THERMAL_CASE, mode: "live" }}>
      <Row what="radial position of the first row of the field, center" value={g6(iso ? centreRow(iso).xi : null)} unit="r / R" by="engine" />
      <Row what="concentration at the center row" value={g6(iso ? centreRow(iso).u : null)} unit="-" by="engine" />
      <Row what="radial position of the last row, surface" value={g6(iso ? surfaceRow(iso).xi : null)} unit="r / R" by="engine" />
      <Row what="concentration at the surface row (the declared value, one)" value={g6(iso ? surfaceRow(iso).u : null)} unit="-" by="engine" />
      <Row what="Prater number of the thermal run" value={g6(th?.prater?.beta)} unit="-" by="engine" />
      <Row what="temperature at the surface row" value={g6(th ? surfaceRow(th).tK : null)} unit="K" by="engine" />
      <Row what="temperature at the center row" value={g6(th ? centreRow(th).tK : null)} unit="K" by="engine" />
      <Row what="temperature rise from the field, center less surface" value={g6(th ? temperatureRise(th) : null)} unit="K" by="page" />
      <Row what="temperature rise formed from the Prater number" value={g6(th ? praterRise(th) : null)} unit="K" by="page" />
    </Frame>
  );
}

function FluxCard({ th, busy }: { th: PelletRun | null; busy: boolean }): JSX.Element {
  const dg = th?.diag;
  return (
    <Frame id="flux" title="Example 4. From the flux at the surface to a coefficient and a layer (engine run)" busy={busy}
      arithmetic="effectiveness from the surface flux times rate constant times surface concentration times volume over surface; that flux over the surface concentration; the effective coefficient over that conductance"
      source={{ case: THERMAL_CASE, mode: "live" }}>
      <Row what="effectiveness factor, flux at the surface" value={g6(dg?.etaFlux)} unit="-" by="engine" />
      <Row what="rate constant" value={g6(dg?.rateConstant)} unit="1/s" by="engine" />
      <Row what="surface concentration" value={g6(th?.prater?.cSurface)} unit="kmol/m³" by="engine" />
      <Row what="volume over surface of the pellet" value={g6(dg?.lambda)} unit="m" by="engine" />
      <Row what="flux at the surface" value={sci(th ? surfaceFlux(th) : null)} unit="kmol/(m² s)" by="page" />
      <Row what="conductance of the pellet, flux over surface concentration" value={g6(th ? surfaceConductance(th) : null)} unit="m/s" by="page" />
      <Row what="effective diffusion coefficient" value={g6(dg?.dEff)} unit="m²/s" by="engine" />
      <Row what="length over which the concentration falls, coefficient over conductance" value={g6(th ? layerThickness(th) : null)} unit="m" by="page" />
      <Row what="radius of the pellet" value={g6(dg?.dimension)} unit="m" by="engine" />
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
            {LOCAL_VARIANTS.map((v) => (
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

const f2 = (v: number): string => v.toFixed(2);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const fi = solveFilm(), wa = solveWall(), pe = solvePellet();
  const F = LOCAL_PROBLEM_DATA.film, W = LOCAL_PROBLEM_DATA.wall, P = LOCAL_PROBLEM_DATA.pellet;
  return {
    1: {
      lines: [
        `J = D Δc / δ = ${F.D} × (${F.c1} − ${F.c2}) / ${F.delta_mm / 1000} = ${fi.flux.toExponential(3)} mol/(m² s), from the face of higher concentration to the lower.`,
        `As a coefficient times a driving force: k_c = D / δ = ${fi.kc.toExponential(3)} m/s, Δc = ${f2(fi.drive)} mol/m³; the product is the same flux.`,
      ],
      error: "Using the concentration of one face instead of the difference gives a flux that does not vanish when the two faces are equal.",
    },
    2: {
      lines: [
        `q = k (T1 − T2) / L = ${W.k} × ${W.T1 - W.T2} / ${W.L} = ${f2(wa.q)} W/m², from the warm face to the cold one.`,
        `T(x) = T1 − q x / k = ${W.T1} − ${f2(wa.q)} × ${W.x} / ${W.k} = ${f2(wa.Tx)} °C.`,
        "With no source and a constant conductivity the balance is d²T/dx² = 0: the flux is the same at every plane, so the gradient is constant.",
      ],
      error: "Taking the conductivity of the wall from the gas film next to it gives a flux that is smaller by orders of magnitude.",
    },
    3: {
      lines: [
        `φ = R √(k / D_eff) = ${P.R_mm / 1000} × √(${P.k} / ${P.D}) = ${f4(pe.phi)}; c_centre / c_s = φ / sinh φ = ${f4(pe.centre)}.`,
        `R = ${P.Rbig_mm} mm: φ = ${f4(pe.phiBig)}, c_centre / c_s = ${f4(pe.centreBig)}.`,
        "The modulus is proportional to the radius.  Doubling it moves the center from a concentration that is a third of the surface value to a few percent of it: the reaction consumes the reactant before diffusion carries it to the core.",
      ],
      error: "Taking the diameter for the radius in the modulus moves the answer to the other regime.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>steady state, constant coefficients and no source in the first two problems; a first-order reaction in a sphere in the third</>}
        arithmetic="the three flux laws, the modulus and the center concentration of the sphere, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {LOCAL_PROBLEMS.map((p) => (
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
export function localBlocks(parts: {
  coefficients: React.ReactNode; pellet: React.ReactNode; boundary: React.ReactNode; flux: React.ReactNode;
  variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LOCAL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("balance", 1),
    section("laws", 2),
    section("coefficients", 3, bench(parts.coefficients)),
    section("sphere", 4, bench(parts.pellet)),
    section("boundary", 5, bench(parts.boundary)),
    section("wall", 6, bench(parts.flux)),
    section("divides", 7, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface LocalRuns { iso?: RunResult | null; thermal?: RunResult | null }

export function LocalBalanceTool({ results }: { results?: LocalRuns } = {}): JSX.Element {
  const live = results === undefined;
  const runIso = useMethodRun(live ? ISO_CASE : null, [], "", "choupoProps");
  const runTh = useMethodRun(live ? THERMAL_CASE : null, [], "", "choupoProps");
  const iso = pelletRun(live ? runIso.result : results?.iso);
  const th = pelletRun(live ? runTh.result : results?.thermal);
  const busyIso = live && runIso.busy, busyTh = live && runTh.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Local balances and fluxes",
    question: LOCAL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          In a catalyst sphere of 3 mm, the reaction consumes {g4(iso?.diag.eta)} of what it would consume at the surface concentration throughout, and the flux
          through the surface gives {g4(iso?.diag.etaFlux)}: the balance on the small volume, integrated, closes on the whole pellet.
        </Text>
        <OriginMark of="engine" run={liveRun(ISO_CASE, busyIso, `open:${iso?.diag.eta ?? "-"}`)} />
      </Group>
    ),
    steps: LOCAL_STEPS,
    quiz: [],
    limits: LOCAL_LIMITS,
    blocks: localBlocks({
      coefficients: <CoefficientCard />,
      pellet: <PelletCard p={iso} busy={busyIso} />,
      boundary: <BoundaryCard iso={iso} th={th} busy={busyIso || busyTh} />,
      flux: <FluxCard th={th} busy={busyTh} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="local-balance" doc={doc} />;
}

export default LocalBalanceTool;
