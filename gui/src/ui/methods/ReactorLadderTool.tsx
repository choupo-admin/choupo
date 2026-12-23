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
  ReactorLadderTool -- the chapter "Reactor models by the data available"
  (commission C23, 2026-09-28; handbook form, C535).

  THE PAGE IS A HANDBOOK CHAPTER WITH A LIVE ENGINE.  The figure and its
  controls stand first; the seven sections of `reactorLadderLesson` follow, the
  worked examples inside the sections where their quantity is defined; the
  problems and the limits close.

  THE DATA PATH.  ONE bundled witness,
  tutorials/steady/reactors/ladder01_wgs_three_rungs, run in the browser on
  the WASM build of `choupoSolve` through `useMethodRun`.  One run gives all
  five answers, because the case splits one feed to five reactors: `stoich`
  (a declared conversion), `limit` (the equilibrium reactor), `approach` (the
  same with a temperature approach), `gibbs` (Gibbs minimisation over the four
  species) and `kinetic` (a PFR, whose axial profile is drawn).

  The three knobs write DECLARED scalars (methodRun replaces a number and
  cannot add a key): the stoich reactor's `conversion`, the approach reactor's
  `temperatureApproach` (the SECOND of the two the case declares -- the first,
  on `limit`, stays 0), and the temperature, written into the three reactors
  that declare one and into the feed.  The conversion reactor and the PFR are
  isothermal at the temperature they are fed at, so the feed's T is theirs.

  ZERO PHYSICS IN TYPESCRIPT.  Every number is the engine's: the conversions
  are KPIs (`conversion`, `conversion_wgs`, `X_limiting`), the mole fractions
  come from the stream table and the curve is the PFR's own published
  profile.  The arithmetic of the chapter is marked as the chapter's: one
  subtraction (declared against equilibrium conversion), the hand check
  sqrt(K)/(1+sqrt(K)), the conversion of the Gibbs outlet from its published
  mole fractions and flows, the van 't Hoff check of the approach, and two
  reads of the PFR's published profile.  The measured values this chapter was
  written against are in reactorLadderLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Anchor, Badge, Alert, Box, Group, Loader, Stack, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult, UnitProfile } from "../../adapters/SolverAdapter.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  LADDER_LIMITS, LADDER_OPENING, LADDER_QUIZ, LADDER_STEPS,
} from "./reactorLadderLesson.js";
import { setActiveMethodTool } from "./registry.js";
import { OriginMark, type EngineRun } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** The bundled witness (no leading `tutorials/`). */
export const LADDER_WITNESS = "steady/reactors/ladder01_wgs_three_rungs";

/** The five reactors, in the order of the data they require.  `kpi` names the
 *  conversion the unit PUBLISHES; the Gibbs reactor publishes none. */
export interface LadderColumn {
  unit: string;
  stream: string;
  rung: 1 | 2 | 3;
  label: string;
  told: string;
  kpi: string | null;
}

export const LADDER_COLUMNS: readonly LadderColumn[] = [
  { unit: "stoich", stream: "outStoich", rung: 1, label: "conversion reactor",
    told: "stoichiometry and a declared X", kpi: "conversion" },
  { unit: "limit", stream: "outLimit", rung: 2, label: "equilibrium reactor",
    told: "the reaction; K(T) from formation data", kpi: "conversion_wgs" },
  { unit: "approach", stream: "outApproach", rung: 2,
    label: "equilibrium reactor with approach",
    told: "the same, with K taken at a temperature ΔT away from T", kpi: "conversion_wgs" },
  { unit: "gibbs", stream: "outGibbs", rung: 2, label: "Gibbs reactor",
    told: "elements and four species, no reaction", kpi: null },
  { unit: "kinetic", stream: "outKinetic", rung: 3, label: "plug-flow reactor",
    told: "the reaction and an illustrative rate law", kpi: "X_limiting" },
];

export const LADDER_SPECIES: readonly string[] = ["CO", "water", "CO2", "H2"];

/** The dict scalars one run writes.  `T` appears three times in the
 *  flowsheet (limit, approach, gibbs -- in that order) and once in the feed;
 *  `temperatureApproach` twice (limit, approach).  Units are ASSERTED, and
 *  methodRun refuses a mismatch by name. */
export function ladderOverrides(T_K: number, dT_K: number, X: number):
  DictOverride[] {
  return [
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K", occurrence: 1 },
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K", occurrence: 2 },
    { file: "system/flowsheetDict", key: "T", value: T_K, unit: "K", occurrence: 3 },
    { file: "0/feed", key: "T", value: T_K, unit: "K" },
    { file: "system/flowsheetDict", key: "temperatureApproach", value: dT_K,
      unit: "", occurrence: 2 },
    { file: "system/flowsheetDict", key: "conversion", value: X, unit: "" },
  ];
}

export const T_KNOB: PanelKnob = {
  id: "T", label: "temperature T of every reactor and of the feed",
  min: 550, max: 700, step: 25, unit: "K",
  why: "The shift is exothermic: a higher temperature raises the rate and lowers the equilibrium conversion.  "
    + "On the gas basis of this case the bed reaches the equilibrium conversion over the whole range.",
};

export const DT_KNOB: PanelKnob = {
  id: "dT", label: "approach |ΔT| of the approach reactor, a magnitude",
  min: 0, max: 50, step: 5, unit: "K",
  why: "The declared distance of the design from equilibrium, expressed as a temperature.  The engine takes the "
    + "side: the shift is exothermic, so K is taken above T.",
};

export const X_KNOB: PanelKnob = {
  id: "X", label: "declared conversion X of the conversion reactor",
  min: 0.5, max: 0.95, step: 0.05, unit: "",
  why: "Any value from 0 to 1 is accepted by the conversion reactor, whether or not equilibrium allows it.",
};

function num(r: RunResult | null, unit: string, key: string | null):
  number | null {
  if (!r || key === null) return null;
  const v = r.kpis?.[unit]?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function compositionOf(r: RunResult | null, stream: string):
  { [c: string]: number } | null {
  const s = r?.streams.find((x) => x.name === stream);
  return s ? s.composition : null;
}

function fmt(v: number | null | undefined, d = 4): string {
  return v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toFixed(d);
}

/** A difference of two printed numbers: an exact zero prints as 0, not 0.0e+0. */
function difference(v: number): string {
  return v === 0 ? "0" : v.toExponential(1);
}

/** THE DECLARED CONVERSION AGAINST THE EQUILIBRIUM CONVERSION, compared by
 *  the chapter (C112 point 12).
 *
 *  The conversion reactor checks only 0 <= X <= 1 and that no outlet goes
 *  negative (ConversionReactor.cpp, solve), so a declared X above the
 *  equilibrium conversion runs to exit 0.  The chapter holds both numbers the
 *  engine PUBLISHES for the same feed at the same T and P -- the `stoich`
 *  unit's echoed `conversion` and the `limit` unit's `conversion_wgs` (the
 *  equilibrium reactor with NO approach) -- and compares them.  No new
 *  engine evaluation and no solver: one subtraction.  `exceeds` is true when
 *  the declared conversion lies above the limit by more than `LIMIT_TOL`
 *  (a round-off allowance, far below the 0.05 step of the X knob). */
export const LIMIT_TOL = 1e-9;

export interface RungCheck {
  declared: number;
  limit: number;
  /** declared - limit: positive when the declared conversion exceeds the equilibrium one. */
  excess: number;
  exceeds: boolean;
}

export function declaredVersusLimit(xDeclared: number | null,
  xLimit: number | null): RungCheck | null {
  if (xDeclared === null || xLimit === null
      || !Number.isFinite(xDeclared) || !Number.isFinite(xLimit)) return null;
  const excess = xDeclared - xLimit;
  return { declared: xDeclared, limit: xLimit, excess, exceeds: excess > LIMIT_TOL };
}

/** The PFR's published profile, or null. */
export function kineticProfile(profiles: readonly UnitProfile[] | undefined):
  { V: number[]; X: number[] } | null {
  const p = profiles?.find((q) => q.unit === "kinetic");
  const V = p?.columns?.["V"];
  const X = p?.columns?.["X"];
  if (!V || !X || V.length !== X.length || V.length < 2) return null;
  return { V, X };
}

/** The fraction of the bed volume V/V_R at which the PFR's published
 *  conversion first reaches `target`, by the straight segment between the two
 *  published points that enclose it; null when the profile never reaches it.
 *  Arithmetic of the chapter on the engine's own points: nothing is
 *  evaluated beyond them. */
export function bedFractionAt(prof: { V: number[]; X: number[] } | null,
  target: number | null): number | null {
  if (!prof || target === null || !Number.isFinite(target)) return null;
  const Vend = prof.V[prof.V.length - 1] ?? 0;
  if (!(Vend > 0)) return null;
  for (let i = 0; i < prof.X.length; i++) {
    const xi = prof.X[i] ?? 0;
    if (xi >= target) {
      if (i === 0) return 0;
      const x0 = prof.X[i - 1] ?? 0, v0 = prof.V[i - 1] ?? 0, v1 = prof.V[i] ?? 0;
      const f = xi === x0 ? 1 : (target - x0) / (xi - x0);
      return (v0 + f * (v1 - v0)) / Vend;
    }
  }
  return null;
}

/** The conversion of CO of the Gibbs outlet from the two published flows and
 *  mole fractions: 1 - y_CO N_out / (z_CO,0 N_in).  The Gibbs reactor
 *  publishes no conversion; this is the chapter's arithmetic. */
export function gibbsConversion(yCO: number | null, zCO0: number | null,
  Nin: number | null, Nout: number | null): number | null {
  if (yCO === null || zCO0 === null || Nin === null || Nout === null) return null;
  if (!(zCO0 > 0) || !(Nin > 0)) return null;
  return 1 - (yCO * Nout) / (zCO0 * Nin);
}

// ---- visual pieces ----------------------------------------------------------

/** The PFR profile against the three horizontal lines of the other models.
 *  It plots the engine's points and joins them; nothing is interpolated
 *  beyond the straight segments between published points. */
function LadderPlot({ prof, limit, approach, declared }: {
  prof: { V: number[]; X: number[] } | null;
  limit: number | null; approach: number | null; declared: number | null;
}): JSX.Element {
  const W = 560, H = 260, L = 48, R = 150, T = 12, B = 36;
  const Vmax = (prof ? prof.V[prof.V.length - 1] : undefined) ?? 1;
  const Xend = (prof ? prof.X[prof.X.length - 1] : undefined) ?? 0;
  const x = (v: number) => L + (v / Vmax) * (W - L - R);
  const y = (X: number) => T + (1 - X) * (H - T - B);
  /* The labels at the right end stand at the heights of their lines, moved
   * apart to one text height where the lines are closer than that. */
  const ends = [
    ...(declared === null ? [] : [{ key: "declared", y: y(declared) + 4 }]),
    ...(limit === null ? [] : [{ key: "equilibrium", y: y(limit) + 4 }]),
    ...(approach === null ? [] : [{ key: "approach", y: y(approach) + 4 }]),
    ...(prof === null ? [] : [{ key: "PFR", y: y(Xend) + 4 }]),
  ].sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; ++i)
    ends[i]!.y = Math.max(ends[i]!.y, ends[i - 1]!.y + 13);
  const labelY = (key: string) => ends.find((e) => e.key === key)?.y ?? 0;
  const line = (X: number | null, color: string, dash: string, label: string) =>
    X === null ? null : (
      <g key={label}>
        <line x1={L} x2={W - R} y1={y(X)} y2={y(X)} stroke={color}
          strokeWidth={1.5} strokeDasharray={dash} />
        <text x={W - R + 6} y={labelY(label)} fontSize={11} fill={color}>
          {label} {X.toFixed(3)}
        </text>
      </g>
    );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
      aria-label="PFR conversion profile against the equilibrium conversion">
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke={GRID} />
      <line x1={L} x2={L} y1={T} y2={H - B} stroke={GRID} />
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <text x={L - 6} y={y(t) + 4} fontSize={10} textAnchor="end"
            fill="currentColor">{t.toFixed(2)}</text>
          <line x1={L - 3} x2={L} y1={y(t)} y2={y(t)} stroke={GRID} />
        </g>
      ))}
      <text x={(L + W - R) / 2} y={H - 8} fontSize={11} textAnchor="middle"
        fill="currentColor">bed volume fraction V / V_R (illustrative rate constant)</text>
      <text x={12} y={(T + H - B) / 2} fontSize={11} textAnchor="middle"
        fill="currentColor" transform={`rotate(-90 12 ${(T + H - B) / 2})`}>
        conversion of CO
      </text>
      {line(declared, "var(--mantine-color-red-6)", "2 3", "declared")}
      {line(limit, "var(--mantine-color-teal-7)", "6 3", "equilibrium")}
      {line(approach, "var(--mantine-color-orange-6)", "3 3", "approach")}
      {prof && (
        <polyline fill="none" stroke="var(--mantine-color-blue-6)"
          strokeWidth={2}
          points={prof.V.map((v, i) => `${x(v)},${y(prof.X[i] ?? 0)}`).join(" ")} />
      )}
      {prof && (
        <text x={x(Vmax) + 6} y={labelY("PFR")}
          fontSize={11} fill="var(--mantine-color-blue-6)">PFR</text>
      )}
    </svg>
  );
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated when the run of the engine has returned.</Text>
);

export function ReactorLadderTool(): JSX.Element {
  const [T, setT] = useState(600);
  const [dT, setDT] = useState(25);
  const [X, setX] = useState(0.9);

  const ov = useMemo(() => ladderOverrides(T, dT, X), [T, dT, X]);
  const run = useMethodRun(LADDER_WITNESS, ov, JSON.stringify([T, dT, X]),
    "choupoSolve");
  const r = run.result;
  const live: EngineRun = { mode: "live", case: LADDER_WITNESS, busy: run.busy, runKey: JSON.stringify([T, dT, X]) };
  const prof = kineticProfile(r?.profiles);
  const xLimit = num(r, "limit", "conversion_wgs");
  const xApproach = num(r, "approach", "conversion_wgs");
  const xDeclared = num(r, "stoich", "conversion");
  const xPfr = num(r, "kinetic", "X_limiting");
  const rungCheck = declaredVersusLimit(xDeclared, xLimit);
  const rateBinds = xPfr !== null && xLimit !== null && xLimit - xPfr > 1e-4;

  // ---- Gibbs conversion from published values ---------------------------------
  const yG = compositionOf(r, "outGibbs");
  const zS = compositionOf(r, "feedStoich");
  const xGibbs = gibbsConversion(yG?.["CO"] ?? null, zS?.["CO"] ?? null,
    num(r, "gibbs", "N_in_mol_s"), num(r, "gibbs", "N_out_mol_s"));

  const table = (
    <Table striped withTableBorder withColumnBorders fz="xs" data-ladder-table="">
      <Table.Thead>
        <Table.Tr>
          <Table.Th>model</Table.Th>
          <Table.Th>data supplied</Table.Th>
          <Table.Th>conversion of CO</Table.Th>
          {LADDER_SPECIES.map((sp) => <Table.Th key={sp}>y {sp}</Table.Th>)}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {LADDER_COLUMNS.map((c) => {
          const y = compositionOf(r, c.stream);
          return (
            <Table.Tr key={c.unit}>
              <Table.Td>
                <b>{c.label}</b>
              </Table.Td>
              <Table.Td><Text size="xs" c="dimmed">{c.told}</Text></Table.Td>
              <Table.Td>
                {c.kpi === null
                  ? <>{fmt(xGibbs)}<Text span size="xs" c="dimmed"> (from y)</Text></>
                  : fmt(num(r, c.unit, c.kpi))}
              </Table.Td>
              {LADDER_SPECIES.map((sp) => (
                <Table.Td key={sp}>{fmt(y?.[sp])}</Table.Td>
              ))}
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );

  const figureBench = (
    <Stack gap="xs" data-card="ladder-figure">
      <Text size="xs" c="dimmed">
        Water-gas shift, equimolar CO and steam at 10 bar, one fifth of the feed to each reactor.  The
        drawing plots the conversion profile of the plug-flow bed against the equilibrium conversion and the
        declared one.
      </Text>
      {run.err && (
        <Alert color="red" variant="light" title="The engine stopped the run">
          <Text size="sm">{run.err}</Text>
        </Alert>
      )}
      <Box style={{
        display: "grid", gap: 14,
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
      }}>
        <Stack gap={8} style={{ maxWidth: 300 }}>
          <OriginMark of="assumption" note="T, |ΔT| and X as set" />
          <KnobSlider knob={T_KNOB} value={T} onChange={setT} showWhy />
          <KnobSlider knob={DT_KNOB} value={dT} onChange={setDT} showWhy />
          <KnobSlider knob={X_KNOB} value={X} onChange={setX} showWhy />
          <PanelNote>
            Case <code>tutorials/{LADDER_WITNESS}</code>, run by <code>choupoSolve</code> in the browser.  The
            controls write numbers that the case declares; every value shown is computed by the engine.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live}
            note="the five reactors of the case solved by choupoSolve" />
          {run.busy && (
            <Group gap="sm" wrap="nowrap" align="center" mb={6}>
              <Loader size="xs" />
              <Text size="xs" c="dimmed">
                two Newton solutions, one Gibbs minimisation and one integration in progress
              </Text>
            </Group>
          )}
          <LadderPlot prof={prof} limit={xLimit} approach={xApproach} declared={xDeclared} />
          <Group gap="xs" wrap="wrap" mt={4}>
            {xPfr !== null && xLimit !== null && (
              <Badge variant="light" color={rateBinds ? "orange" : "teal"} tt="none">
                {rateBinds
                  ? `bed outlet ${fmt(xPfr)}, below the equilibrium conversion ${fmt(xLimit)}`
                  : `bed outlet ${fmt(xPfr)}, at the equilibrium conversion ${fmt(xLimit)}`}
              </Badge>
            )}
            <Badge variant="light" color="gray" tt="none">
              T = {T} K · |ΔT| = {dT} K · X declared = {X.toFixed(2)}
            </Badge>
          </Group>
        </Box>
      </Box>
      <Box>{table}</Box>
      <Text size="xs" c="dimmed">
        The conversion of the Gibbs row is 1 − y_CO N_out / (z_CO,0 N_in) on the published values.  The
        equilibrium and Gibbs rows coincide, and the plug-flow row meets them and does not exceed them.
      </Text>
    </Stack>
  );

  // ---- the worked examples: every number is read from the one run --------------
  const nCO0 = (() => {
    const F = num(r, "stoich", "F_in_kmol_h");
    const z = zS?.["CO"];
    return F !== null && z !== undefined ? F * z : null;
  })();
  const xi = num(r, "stoich", "extent_kmol_h");
  const dH = num(r, "stoich", "dHrxn_kJ_per_mol");
  const Qstoich = num(r, "stoich", "Q_kW");

  const example1 = (
    <Example n={1} title="Declared conversion against the equilibrium conversion">
      <OriginMark of="engine" run={live} set={["declared conversion X", "temperature T"]} />
      <OriginMark of="page" arithmetic="ξ = X n_CO,0 from the published feed flow and composition; excess = X − X_eq from the two published conversions" />
      {rungCheck && nCO0 !== null && xi !== null ? (
        <>
          <Text size="sm" data-example-conversion="">
            The conversion reactor receives n_CO,0 = {fmt(nCO0, 4)} kmol/h of CO.  Its declared conversion X
            = {rungCheck.declared.toFixed(4)} gives the extent ξ = {fmt(xi, 4)} kmol/h (X n_CO,0 =
            {" "}{fmt(rungCheck.declared * nCO0, 4)}), and the duty is Q = {fmt(Qstoich, 4)} kW with the enthalpy
            of reaction {fmt(dH, 2)} kJ/mol.  The equilibrium reactor, fed the same feed at {T} K and 10 bar,
            publishes the conversion {rungCheck.limit.toFixed(4)}.
          </Text>
          <Text size="sm">
            {rungCheck.exceeds
              ? <>The declared conversion exceeds it by {rungCheck.excess.toFixed(4)}.  No reactor of any size,
                  held at these conditions on this feed and removing no product, reaches the declared number:
                  the outlet of the conversion reactor is a hypothesis, not a reachable state.  The unit made
                  no comparison; the difference is taken here from the two published numbers.</>
              : <>The declared conversion lies at or below the equilibrium conversion by
                  {" "}{(-rungCheck.excess).toFixed(4)}: thermodynamics allows it, and whether a bed of a given
                  volume reaches it is the question of the plug-flow section.</>}
          </Text>
        </>
      ) : WAIT}
    </Example>
  );

  const Kl = num(r, "limit", "Kp_wgs");
  const itL = num(r, "limit", "newtonIterations");
  const sqrtK = Kl !== null ? Math.sqrt(Kl) : null;
  const xHand = sqrtK !== null ? sqrtK / (1 + sqrtK) : null;
  const example2 = (
    <Example n={2} title="Equilibrium conversion of the shift from K">
      <OriginMark of="engine" run={live} set={["temperature T"]} />
      <OriginMark of="page" arithmetic="X_eq = √K/(1 + √K) from the published K; difference to the published conversion" />
      {Kl !== null && xHand !== null && xLimit !== null ? (
        <Text size="sm" data-example-equilibrium="">
          At {T} K the equilibrium reactor publishes K = {fmt(Kl, 4)} after {fmt(itL, 0)} Newton iterations, and
          the conversion {fmt(xLimit, 6)}.  The hand relation of the derivation gives √K = {fmt(sqrtK, 4)} and
          X_eq = {fmt(xHand, 6)}; the two agree to {difference(Math.abs(xHand - xLimit))}.  The
          conversion falls as T rises because K does.
        </Text>
      ) : WAIT}
    </Example>
  );

  const yL = compositionOf(r, "outLimit");
  const maxDiff = yL && yG
    ? Math.max(...LADDER_SPECIES.map((sp) => Math.abs((yL[sp] ?? NaN) - (yG[sp] ?? NaN))))
    : null;
  const example3 = (
    <Example n={3} title="Gibbs outlet against the equilibrium outlet">
      <OriginMark of="engine" run={live} set={["temperature T"]} />
      <OriginMark of="page" arithmetic="largest difference of the four mole fractions; conversion of CO from y_CO, N_out, N_in and the feed composition" />
      {yL && yG && maxDiff !== null && Number.isFinite(maxDiff) ? (
        <Text size="sm" data-example-gibbs="">
          The Gibbs reactor, given no reaction, returns y_CO2 = {fmt(yG["CO2"], 6)}, y_H2 = {fmt(yG["H2"], 6)},
          y_CO = {fmt(yG["CO"], 6)} and y_H2O = {fmt(yG["water"], 6)}.  The equilibrium reactor gives y_CO2 =
          {" "}{fmt(yL["CO2"], 6)}.  The largest difference of the four mole fractions is
          {" "}{difference(maxDiff)}.  The conversion of CO of the Gibbs outlet is {fmt(xGibbs, 6)},
          against {fmt(xLimit, 6)} for the equilibrium reactor.
        </Text>
      ) : WAIT}
    </Example>
  );

  const Ka = num(r, "approach", "Kp_wgs");
  const TKa = num(r, "approach", "T_Kp_wgs");
  const dHa = dH;
  const sqrtKa = Ka !== null ? Math.sqrt(Ka) : null;
  const xHandA = sqrtKa !== null ? sqrtKa / (1 + sqrtKa) : null;
  const vh = Kl !== null && Ka !== null && TKa !== null && dHa !== null && dT > 0
    ? { lnRatio: Math.log(Kl / Ka),
        vanHoff: (-dHa * 1000 / 8.314462618) * (1 / T - 1 / TKa) }
    : null;
  const example4 = (
    <Example n={4} title="Equilibrium constant and conversion under an approach">
      <OriginMark of="engine" run={live} set={["temperature T", "approach |ΔT|"]} />
      <OriginMark of="page" arithmetic="X = √K/(1 + √K) at the published K of the approach reactor; ln(K_eq/K_design) against ΔH/R (1/T − 1/T_K) with ΔH taken constant" />
      {Ka !== null && TKa !== null && xApproach !== null && xLimit !== null ? (
        <>
          <Text size="sm" data-example-approach="">
            With |ΔT| = {dT} K declared at T = {T} K, the engine evaluates K at {fmt(TKa, 1)} K
            ({TKa > T ? "above" : TKa < T ? "below" : "at"} T, the direction it assigned) and publishes K =
            {" "}{fmt(Ka, 4)} against {fmt(Kl, 4)} at {T} K.  The conversion is {fmt(xApproach, 6)}, below the
            equilibrium conversion {fmt(xLimit, 6)} by {fmt(xLimit - xApproach, 6)}; the hand relation at the
            published K gives {fmt(xHandA, 6)}.
          </Text>
          {vh && (
            <Text size="sm">
              ln(K_eq/K_design) = {fmt(vh.lnRatio, 4)}.  The van 't Hoff estimate with the published enthalpy of
              reaction {fmt(dHa, 2)} kJ/mol held constant between {T} K and {fmt(TKa, 1)} K is
              {" "}{fmt(vh.vanHoff, 4)}: the engine's K moves with the temperature of its Gibbs-energy data,
              and the constant-enthalpy estimate follows it closely over this interval.
            </Text>
          )}
        </>
      ) : WAIT}
    </Example>
  );

  const tau = num(r, "kinetic", "tau_s");
  const Da = num(r, "kinetic", "Da_kTau");
  const VR = num(r, "kinetic", "V_R");
  const f99 = xPfr !== null ? bedFractionAt(prof, 0.99 * xPfr) : null;
  const fApp = bedFractionAt(prof, xApproach);
  const example5 = (
    <Example n={5} title="Plug-flow conversion against the equilibrium conversion and the volume used">
      <OriginMark of="engine" run={live} set={["temperature T"]} />
      <OriginMark of="page" arithmetic="V/V_R at which the published profile first reaches 0.99 of its end value, and the approach conversion, by the straight segment between published points" />
      {xPfr !== null && xLimit !== null && prof ? (
        <Text size="sm" data-example-pfr="">
          The bed of V_R = {fmt(VR, 4)} m³ has the residence time τ = {fmt(tau, 2)} s and k τ = {fmt(Da, 4)}
          {" "}(the numerical product of the forward constant and τ).  Its outlet conversion is {fmt(xPfr, 6)}
          {" "}against the equilibrium conversion {fmt(xLimit, 6)}, a difference of {difference(xLimit - xPfr)}:
          the profile ends {rateBinds ? "below" : "at"} the equilibrium conversion and never above it.
          {f99 !== null
            ? <>  It reaches 0.99 of its end value at V/V_R = {fmt(f99, 3)}</>
            : null}
          {fApp !== null
            ? <>{f99 !== null ? ", and" : "  It reaches"} the conversion of the approach reactor, {fmt(xApproach, 4)},
                at V/V_R = {fmt(fApp, 3)}</>
            : null}
          {(f99 !== null || fApp !== null) ? "; the remaining volume buys the last part of the conversion." : null}
        </Text>
      ) : WAIT}
    </Example>
  );

  // ---- the chapter: one section per model, titled by it ------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number) => LADDER_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "five-models", title: titleOf(1), pieces: [bench(figureBench), { kind: "step", n: 1 }] },
    { id: "conversion-reactor", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, bench(example1)] },
    { id: "equilibrium-reactor", title: titleOf(3), pieces: [{ kind: "step", n: 3 }, bench(example2)] },
    { id: "gibbs-reactor", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, bench(example3)] },
    { id: "temperature-approach", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, bench(example4)] },
    { id: "plug-flow-reactor-with-a-reversible-rate-law", title: titleOf(6), pieces: [{ kind: "step", n: 6 }, bench(example5)] },
    { id: "choosing-the-model", title: titleOf(7), pieces: [{ kind: "step", n: 7 }, bench(
      <Text size="sm" data-ladder-links="">
        Related chapters:{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("approach-to-equilibrium")}>
          Gibbs reactor and approach to equilibrium
        </Anchor>{" "}and{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("declared-pathways")}>
          Declared pathways
        </Anchor>.
      </Text>)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Reactor models by the data available",
    question: LADDER_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At T = {T} K and 10 bar the equilibrium conversion of CO is {fmt(xLimit, 4)}; the plug-flow bed
          ends at {fmt(xPfr, 4)}; the conversion reactor declared at {X.toFixed(2)} returns {fmt(xDeclared, 4)}.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: LADDER_STEPS, quiz: LADDER_QUIZ, limits: LADDER_LIMITS,
    blocks,
  };
  return <LessonDocument tool="reactor-ladder" doc={doc} />;
}

export default ReactorLadderTool;

export { LADDER_LIMITS, LADDER_OPENING, LADDER_QUIZ, LADDER_STEPS };
