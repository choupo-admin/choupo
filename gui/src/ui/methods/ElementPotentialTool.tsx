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
  ElementPotentialTool -- "Element potentials: how a Gibbs reactor solves", a
  handbook chapter with a live engine (commission C15; C535 handbook form).

  Two runs in the browser, on the WASM build of `choupoSolve`:

    * steady/gibbs/gibbs12_element_potential_newton -- three Gibbs reactors,
      each writing its `newtonLog`: the shift (the figure and Examples 2-3,
      control on its T), the steam-lean reformer (Examples 1 and 5), and 10 %
      ammonia in air (Example 6, control on its T);
    * steady/gibbs/gibbs07_wgs_cooled -- the condensing reactor of Example 4,
      which declares its own `newtonLog`.

  No Newton is computed in TypeScript.  Every iterate, residual, step, test
  and search drawn here is a row of the engine's own log, selected by
  elementPotentialRun.ts.  The arithmetic of the chapter, marked as such, is
  the addition of Example 3 (g/RT + ln(P/P0) + ln y beside sum pi_k A_ki), the
  base-10 logarithm of |F| in Example 2 and the counts of Example 1.

  The log is newer than some WASM builds (2026-09-27).  A build that writes
  no `newtonLog` file is named and draws nothing in its place.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import { Alert, Badge, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import { EP_LIMITS, EP_OPENING, EP_QUIZ, EP_QUOTED, EP_STEPS } from "./elementPotentialLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  AMMONIA_T, EP_LIQUID_WITNESS, EP_LOGS, EP_UNITS, EP_WITNESS, SHIFT_ATOMS,
  SHIFT_T, bisection, elementPotentialOverrides, newtonRoute, pick,
  readNewtonLog, routeEnd, stagesOf, type LogRecord,
} from "./elementPotentialRun.js";
import { CarbonFigure, PricesFigure, carbonPrice, priceRows } from "./ElementPotentialFigures.js";
import { OriginMark, type EngineRun } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** Commit of the engine at which the recorded numbers of the chapter were taken. */
const RECORDED_COMMIT = "5646549a51";

function fmt(v: number | null | undefined, digits = 4): string {
  if (v === null || v === undefined) return "—";
  if (!Number.isFinite(v)) return "non-finite";
  if (v === 0) return "0";
  const a = Math.abs(v);
  return a >= 1e-3 && a < 1e5 ? v.toFixed(digits) : v.toExponential(2);
}

/** The records of one log, or the reason there are none. */
function useLog(r: RunResult | null, file: string):
  { recs: LogRecord[] | null; why: string | null } {
  return useMemo(() => {
    if (!r) return { recs: null, why: null };
    const csv = r.csvFiles?.[file];
    if (csv === undefined)
      return { recs: null, why: `The run wrote no ${file}: the in-browser engine build predates the `
        + "`newtonLog` key (2026-09-27), and the log is not drawn." };
    const read = readNewtonLog(csv);
    if (!read.ok) return { recs: null, why: read.why };
    return { recs: read.read.records,
             why: read.read.skipped > 0
               ? `${read.read.skipped} row(s) of ${file} could not be read and are not drawn` : null };
  }, [r, file]);
}

function RunNotice({ why }: { why: string | null }): JSX.Element | null {
  return why
    ? <Alert color="orange" variant="light" mt={6}><Text size="sm">{why}</Text></Alert>
    : null;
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

const WAIT = <Text size="sm" c="dimmed">The example is evaluated once the engine's run is in hand.</Text>;

/** The routes of the log in words. */
const ROUTE_WORDS: { readonly [stage: string]: string } = {
  leastSquaresSeed: "from the least-squares seed", primalSeed: "primal iteration",
  primalReseed: "from the primal re-seed",
};

/** A Newton route as the engine logged it: unknowns, |F|, and the step. */
function NewtonTable({ recs, stage, elements, species, showLnn }: {
  recs: readonly LogRecord[]; stage: string;
  elements: readonly string[]; species: readonly string[]; showLnn: boolean;
}): JSX.Element {
  const rows = newtonRoute(recs, stage, elements, species);
  const end = routeEnd(recs, stage);
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>iteration</Table.Th>
            {elements.map((e) => <Table.Th key={e}>π_{e}</Table.Th>)}
            <Table.Th>ln N</Table.Th>
            <Table.Th>|F| [mol/s]</Table.Th>
            <Table.Th>α</Table.Th>
            {showLnn && species.map((s) => <Table.Th key={s}>ln n_{s}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.iteration}>
              <Table.Td>{r.iteration}</Table.Td>
              {r.pi.map((v, k) => <Table.Td key={k}>{fmt(v)}</Table.Td>)}
              <Table.Td>{fmt(r.lnN)}</Table.Td>
              <Table.Td>{fmt(r.normF, 5)}</Table.Td>
              <Table.Td>{r.alpha === null ? "none" : fmt(r.alpha, 6)}</Table.Td>
              {showLnn && r.lnn.map((v, k) => <Table.Td key={k}>{fmt(v, 3)}</Table.Td>)}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4}>
        {end === null ? "The log records no end for this route."
          : end.converged
            ? `Converged at iteration ${end.iteration}: |F| below 10⁻⁸ of the feed's moles.`
            : `Stopped at iteration ${end.iteration}, not converged.`}
        {" "}α is the fraction of the Newton step taken from that iterate; the last row takes none.
      </Text>
    </Box>
  );
}

/** Example 3's table, on the last iterate of the shift route. */
function StationarityTable({ recs }: { recs: readonly LogRecord[] }): JSX.Element | null {
  const end = routeEnd(recs, "leastSquaresSeed");
  if (!end) return null;
  const it = end.iteration;
  const els = EP_UNITS.shift.elements;
  const lnN = pick(recs, "leastSquaresSeed", it, "lnN");
  const lnP = pick(recs, "standardState", 0, "lnP");
  const pi = els.map((e) => pick(recs, "leastSquaresSeed", it, `pi_${e}`));
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>species (atoms)</Table.Th>
            <Table.Th>g°/RT</Table.Th>
            <Table.Th>ln(P/P°)</Table.Th>
            <Table.Th>ln y = ln n − ln N</Table.Th>
            <Table.Th>μ/RT (sum of the three)</Table.Th>
            <Table.Th>Σ π_k A_ki</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {EP_UNITS.shift.species.map((sp) => {
            const g = pick(recs, "standardState", 0, `gRT_${sp}`);
            const lnn = pick(recs, "leastSquaresSeed", it, `lnn_${sp}`);
            const lnY = lnn !== null && lnN !== null ? lnn - lnN : null;
            const mu = g !== null && lnP !== null && lnY !== null ? g + lnP + lnY : null;
            const atoms = SHIFT_ATOMS[sp]!;
            const sum = pi.every((v) => v !== null)
              ? atoms.reduce((s, a, k) => s + a * (pi[k] as number), 0) : null;
            return (
              <Table.Tr key={sp}>
                <Table.Td>{sp} ({els.map((e, k) => `${e}${atoms[k]}`).join(" ")})</Table.Td>
                <Table.Td>{fmt(g)}</Table.Td>
                <Table.Td>{fmt(lnP)}</Table.Td>
                <Table.Td>{fmt(lnY)}</Table.Td>
                <Table.Td>{fmt(mu)}</Table.Td>
                <Table.Td>{fmt(sum)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4}>
        Every term is a number the engine logged at the converged iterate
        (π_C = {fmt(pi[0])}, π_H = {fmt(pi[1])}, π_O = {fmt(pi[2])}); the addition is the
        chapter's arithmetic.
      </Text>
    </Box>
  );
}

/** A one-dimensional phase search, first and last few fluid solves. */
function SearchTable({ rows, xLabel, rLabel }: {
  rows: { iteration: number; x: number; r: number }[];
  xLabel: string; rLabel: string;
}): JSX.Element {
  const shown = rows.length <= 8 ? rows : [...rows.slice(0, 4), ...rows.slice(-3)];
  return (
    <Table striped withTableBorder withColumnBorders fz="xs" mt={4}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>fluid solve</Table.Th><Table.Th>{xLabel}</Table.Th><Table.Th>{rLabel}</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {shown.map((r, i) => (
          <Table.Tr key={r.iteration}>
            <Table.Td>{i === 4 && rows.length > 8 ? `… ${r.iteration}` : r.iteration}</Table.Td>
            <Table.Td>{fmt(r.x, 6)}</Table.Td>
            <Table.Td>{fmt(r.r, 6)}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

export function ElementPotentialTool(): JSX.Element {
  const [shiftT, setShiftT] = useState<number>(SHIFT_T.default);
  const [ammoniaT, setAmmoniaT] = useState<number>(AMMONIA_T.default);

  const ov = useMemo(() => elementPotentialOverrides(shiftT, ammoniaT), [shiftT, ammoniaT]);
  const runKey = JSON.stringify([shiftT, ammoniaT]);
  const run = useMethodRun(EP_WITNESS, ov, runKey, "choupoSolve");
  const liquidRun = useMethodRun(EP_LIQUID_WITNESS, [], "liquid", "choupoSolve");

  const shift = useLog(run.result, EP_LOGS.shift);
  const coking = useLog(run.result, EP_LOGS.coking);
  const ammonia = useLog(run.result, EP_LOGS.ammonia);
  const liquid = useLog(liquidRun.result, EP_LOGS.liquid);

  const live: EngineRun = { mode: "live", case: EP_WITNESS, busy: run.busy, runKey };
  const liveLiquid: EngineRun = { mode: "live", case: EP_LIQUID_WITNESS, busy: liquidRun.busy, runKey: "liquid" };
  const recorded: EngineRun = { mode: "recorded", case: EP_WITNESS, commit: RECORDED_COMMIT };

  const shiftEnd = shift.recs ? routeEnd(shift.recs, "leastSquaresSeed") : null;
  const shiftRows = shift.recs
    ? newtonRoute(shift.recs, "leastSquaresSeed", EP_UNITS.shift.elements, EP_UNITS.shift.species) : [];

  const errs = [run.err, liquidRun.err].filter((e): e is string => !!e);
  const alerts = (
    <>
      {errs.length > 0 && (
        <Alert color="red" variant="light" title="The engine did not finish">
          <Text size="sm">{errs[0]}</Text>
        </Alert>
      )}
      {(run.busy || liquidRun.busy) && (
        <Group gap="sm"><Loader size="xs" />
          <Text size="xs" c="dimmed">The witness cases are running in the browser.</Text></Group>
      )}
    </>
  );

  // ---- the figure: the shift reactor's Newton log, with its control -----------
  const figure = (
    <Box data-figure="shift-newton">
      <Title order={5}>Shift reactor: the Newton iterates as the engine logged them</Title>
      <Box mt={8} style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the shift reactor temperature, set by the control" />
          <KnobSlider knob={SHIFT_T} value={shiftT} onChange={setShiftT} showWhy />
          <PanelNote>
            Case <code>{EP_WITNESS}</code>, reactor <code>shift</code>, which declares{" "}
            <code>newtonLog {EP_LOGS.shift};</code>; the table is that file.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live} set={["shift reactor temperature"]}
            note="the Newton log of the shift reactor" />
          <RunNotice why={shift.why} />
          {shift.recs && (
            <NewtonTable recs={shift.recs} stage="leastSquaresSeed"
              elements={EP_UNITS.shift.elements} species={EP_UNITS.shift.species} showLnn />
          )}
        </Box>
      </Box>
    </Box>
  );

  // ---- Example 1: the unknowns against the species -----------------------------
  const exampleUnknowns = (() => {
    const recs = coking.recs;
    const quantities = recs ? Array.from(new Set(recs.filter((r) => r.stage === "leastSquaresSeed"
      && r.iteration === 0).map((r) => r.quantity))) : [];
    const nPi = quantities.filter((q) => q.startsWith("pi_")).length;
    const nGas = quantities.filter((q) => q.startsWith("lnn_")).length;
    const nSolid = EP_UNITS.coking.species.length - nGas;
    return (
      <Example n={1} title="Unknowns of the steam-lean reformer">
        <OriginMark of="engine" run={live} note="the log of the reformer reactor, stage leastSquaresSeed, iteration 0" />
        <OriginMark of="page" arithmetic="counts of the quantities pi_*, lnn_* and lnN of the log's first iterate" />
        <RunNotice why={coking.why} />
        {recs ? (
          <Text size="sm" data-example-unknowns="">
            The reformer declares {EP_UNITS.coking.elements.length} elements ({EP_UNITS.coking.elements.join(", ")}) and{" "}
            {EP_UNITS.coking.species.length} species ({EP_UNITS.coking.species.join(", ")}).  The log of its first
            iterate carries {nPi} element potentials and ln N, so the Newton has {nPi + 1} unknowns, and{" "}
            {nGas} logged amounts ln n, those of the gas species; the remaining {nSolid} species, graphite, is a
            separate phase and is handled by the search of the section on liquid and solid phases.  The number of unknowns equals M + 1 = {EP_UNITS.coking.elements.length + 1}.
          </Text>
        ) : WAIT}
      </Example>
    );
  })();

  // ---- Example 2: the iterations --------------------------------------------------
  const exampleNewton = (
    <Example n={2} title="Convergence of the shift reactor's Newton">
      <OriginMark of="engine" run={live} set={["shift reactor temperature"]} note="the iterates and steps of the log" />
      <OriginMark of="page" arithmetic="log10 of the logged |F| at each iterate" />
      {shiftRows.length > 0 && shiftEnd ? (
        <>
          <Text size="sm" data-example-newton="">
            At {shiftT} K the route {shiftEnd.converged ? "converged" : "stopped without converging"} at iteration{" "}
            {shiftEnd.iteration}.  The residual fell from {fmt(shiftRows[0]!.normF, 5)} mol/s at the seed to{" "}
            {fmt(shiftRows[shiftRows.length - 1]!.normF, 5)} mol/s; the first step was taken with α = {fmt(shiftRows[0]!.alpha, 6)}.
          </Text>
          <Table withTableBorder withColumnBorders fz="xs" w="auto">
            <Table.Thead><Table.Tr>
              <Table.Th>iteration</Table.Th><Table.Th>log10 |F|</Table.Th><Table.Th>α</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {shiftRows.map((r) => (
                <Table.Tr key={r.iteration}>
                  <Table.Td>{r.iteration}</Table.Td>
                  <Table.Td>{r.normF !== null && r.normF > 0 ? Math.log10(r.normF).toFixed(2) : "—"}</Table.Td>
                  <Table.Td>{r.alpha === null ? "none" : fmt(r.alpha, 6)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </>
      ) : <>{WAIT}<RunNotice why={shift.why} /></>}
      <Stack gap={4} data-example-recorded="">
        <OriginMark of="engine" run={recorded} note="the case at its own controls (shift reactor at 800 K, 1 bar)" />
        <Text size="sm">
          Stored result of the case at its own controls: converged in {EP_QUOTED.shiftIterations} iterations;
          |F| = {EP_QUOTED.shiftSeedNormF} mol/s at the seed, then {EP_QUOTED.shiftNormF.join(", ")} mol/s; first
          step α = {EP_QUOTED.shiftFirstAlpha}.
        </Text>
      </Stack>
    </Example>
  );

  // ---- Example 3: the element potentials against the species' potentials ----------
  const exampleMu = (() => {
    const recs = shift.recs;
    const end = recs ? routeEnd(recs, "leastSquaresSeed") : null;
    let lnK: number | null = null, ratio: number | null = null, worst: number | null = null;
    if (recs && end) {
      const it = end.iteration;
      const g = (sp: string) => pick(recs, "standardState", 0, `gRT_${sp}`);
      const lnN = pick(recs, "leastSquaresSeed", it, "lnN");
      const lny = (sp: string) => {
        const v = pick(recs, "leastSquaresSeed", it, `lnn_${sp}`);
        return v !== null && lnN !== null ? v - lnN : null;
      };
      const gs = [g("CO2"), g("H2"), g("CO"), g("water")];
      const ys = [lny("CO2"), lny("H2"), lny("CO"), lny("water")];
      if (gs.every((v) => v !== null) && ys.every((v) => v !== null)) {
        lnK = -(gs[0]! + gs[1]! - gs[2]! - gs[3]!);
        ratio = ys[0]! + ys[1]! - ys[2]! - ys[3]!;
      }
      const lnP = pick(recs, "standardState", 0, "lnP");
      const pi = EP_UNITS.shift.elements.map((e) => pick(recs, "leastSquaresSeed", it, `pi_${e}`));
      if (lnP !== null && pi.every((v) => v !== null)) {
        worst = 0;
        for (const sp of EP_UNITS.shift.species) {
          const gg = g(sp), yy = lny(sp);
          if (gg === null || yy === null) { worst = null; break; }
          const sum = SHIFT_ATOMS[sp]!.reduce((s, a, k) => s + a * (pi[k] as number), 0);
          worst = Math.max(worst, Math.abs(gg + lnP + yy - sum));
        }
      }
    }
    return (
      <Example n={3} title="Chemical potentials of the shift outlet from the element potentials">
        <OriginMark of="engine" run={live} set={["shift reactor temperature"]}
          note="the standard Gibbs energies, the potentials and the amounts of the last iterate" />
        <OriginMark of="page" arithmetic="μ/RT = g°/RT + ln(P/P°) + ln y beside Σ π_k A_ki for each species; ln K = −Σ ν g°/RT; the outlet's ln of y_CO2 y_H2 / (y_CO y_H2O)" />
        <RunNotice why={shift.why} />
        {shift.recs ? <StationarityTable recs={shift.recs} /> : WAIT}
        {lnK !== null && ratio !== null && (
          <Text size="sm" data-example-lnk="">
            For CO + H₂O → CO₂ + H₂ at {shiftT} K: ln K = −Σ ν g°/RT = {fmt(lnK, 4)}, K = {fmt(Math.exp(lnK), 3)}; the
            outlet gives ln[y_CO₂ y_H₂ / (y_CO y_H₂O)] = {fmt(ratio, 4)}.  The largest difference between the two
            columns μ/RT and Σ π_k A_ki is {worst === null ? "—" : worst.toExponential(1)}.
          </Text>
        )}
        <Stack gap={4}>
          <OriginMark of="engine" run={recorded} note="the case at its own controls (shift reactor at 800 K, 1 bar)" />
          <Text size="sm">
            Stored result at 800 K: ln K = {EP_QUOTED.shiftLnK}, K = {EP_QUOTED.shiftK}; μ/RT of CO₂ = π_C + 2 π_O = {EP_QUOTED.shiftMuCO2}.
          </Text>
        </Stack>
      </Example>
    );
  })();

  // ---- Examples 4 and 5: the liquid and the solid -----------------------------------
  const exampleLiquid = (
    <Example n={4} title="Condensation of water in the cooled shift reactor (350 K)">
      <OriginMark of="engine" run={liveLiquid} note="the log of the case gibbs07, stages liquidTest and liquidBisection" />
      <RunNotice why={liquid.why} />
      {liquid.recs ? (() => {
        const L = bisection(liquid.recs, "liquidBisection", "L", "r");
        return (
          <Box>
            <Text size="sm" data-example-liquid="">
              The test on the gas-only answer: y_water P = {fmt(pick(liquid.recs, "liquidTest", 0, "yP_water"), 1)} Pa
              against P^sat = {fmt(pick(liquid.recs, "liquidTest", 0, "Psat_water"), 1)} Pa.  The search on the liquid
              amount L made {L.length} gas solves (r is the water the gas holds beyond saturation):
            </Text>
            <SearchTable rows={L} xLabel="L [mol/s]" rLabel="r [mol/s]" />
          </Box>
        );
      })() : WAIT}
    </Example>
  );

  const exampleSolid = (
    <Example n={5} title="Deposition of graphite in the steam-lean reformer (1000 K)">
      <OriginMark of="engine" run={live} note="the log of the reformer reactor, stages solidTest and solidBisection" />
      <RunNotice why={coking.why} />
      {coking.recs ? (() => {
        const S = bisection(coking.recs, "solidBisection", "n_graphite", "lnActivity_graphite");
        const it = routeEnd(coking.recs, "leastSquaresSeed")?.iteration ?? -1;
        return (
          <Box>
            <Text size="sm" data-example-solid="">
              The test on the graphite-free gas: π_C = {fmt(pick(coking.recs, "leastSquaresSeed", it, "pi_C"))},
              g°_graphite/RT = {fmt(pick(coking.recs, "solidTest", 0, "gRT_graphite"))}, so
              ln a_C = {fmt(pick(coking.recs, "solidTest", 0, "lnActivity_graphite"))}.  The search on the deposited
              amount made {S.length} gas solves:
            </Text>
            <SearchTable rows={S} xLabel="n_graphite [mol/s]" rLabel="ln a_C" />
          </Box>
        );
      })() : WAIT}
    </Example>
  );

  // ---- Example 6: the route that answered ----------------------------------------------
  const exampleRoute = (
    <Example n={6} title="Route to the answer for 10 % ammonia in air at 5 bar">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(200px, 250px) 1fr" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the ammonia reactor temperature, set by the control" />
          <KnobSlider knob={AMMONIA_T} value={ammoniaT} onChange={setAmmoniaT} showWhy />
        </Stack>
        <Box style={{ minWidth: 0 }}>
          <OriginMark of="engine" run={live} set={["ammonia reactor temperature"]} note="the routes the engine's log records" />
          <RunNotice why={ammonia.why} />
          {ammonia.recs && (() => {
            const recs = ammonia.recs;
            const stages = stagesOf(recs).filter((s) =>
              ["leastSquaresSeed", "primalSeed", "primalReseed"].includes(s));
            return (
              <Stack gap={6} data-example-route="">
                <Group gap="xs">
                  {stages.map((s) => {
                    const e = routeEnd(recs, s);
                    return (
                      <Badge key={s} variant="light" color={e?.converged ? "teal" : "red"} tt="none">
                        {ROUTE_WORDS[s] ?? s}: {e?.converged ? "converged" : "stopped"} at iteration {e?.iteration ?? "—"}
                      </Badge>
                    );
                  })}
                </Group>
                <Text size="xs" c="dimmed">The first route, from the least-squares seed:</Text>
                <NewtonTable recs={recs} stage="leastSquaresSeed"
                  elements={EP_UNITS.ammonia.elements} species={EP_UNITS.ammonia.species} showLnn />
                {stages.includes("primalReseed") && (
                  <>
                    <Text size="xs" c="dimmed">
                      The primal re-seed took {routeEnd(recs, "primalSeed")?.iteration ?? "—"} primal iterations;
                      the same Newton from where it left off:
                    </Text>
                    <NewtonTable recs={recs} stage="primalReseed"
                      elements={EP_UNITS.ammonia.elements} species={EP_UNITS.ammonia.species} showLnn />
                  </>
                )}
              </Stack>
            );
          })()}
        </Box>
      </Box>
    </Example>
  );

  // ---- the chapter: one section per quantity or method -----------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const prices = shift.recs && shiftEnd?.converged ? priceRows(shift.recs, shiftEnd.iteration) : null;
  const carbon = coking.recs ? carbonPrice(coking.recs, routeEnd(coking.recs, "leastSquaresSeed")?.iteration ?? -1) : null;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: EP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "unknowns", title: EP_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(exampleUnknowns)] },
    section("newton", 2, bench(exampleNewton)),
    section("element-potentials", 3, ...(prices ? [bench(<PricesFigure rows={prices} T_K={shiftT}
      mark={<OriginMark of={["engine", "page"]} run={live} set={["shift reactor temperature"]} arithmetic="sum of pi_k over the atoms; ln y = ln n - ln N; y = exp(ln y)"
        note="the potentials, the standard Gibbs energies and the amounts of the last iterate" />} />)] : []), bench(exampleMu)),
    section("phases", 4, bench(exampleLiquid), ...(carbon ? [bench(<CarbonFigure p={carbon} />)] : []), bench(exampleSolid)),
    section("seed", 5, bench(exampleRoute)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Element potentials: how a Gibbs reactor solves",
    question: EP_OPENING,
    openingNumber: shiftEnd ? (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At {shiftT} K the Newton of the shift reactor has {shiftRows.length > 0 ? EP_UNITS.shift.elements.length + 1 : 4} unknowns
          and {shiftEnd.converged ? "converges" : "stops"} at iteration {shiftEnd.iteration}.
        </Text>
        <OriginMark of="engine" run={live} set={["shift reactor temperature"]} />
      </Group>
    ) : undefined,
    steps: EP_STEPS, quiz: EP_QUIZ, limits: EP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="element-potential" doc={doc} alerts={alerts} />;
}

export default ElementPotentialTool;
