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
  OptimizersKktCards -- the exhibits of the group "Optimality conditions
  (KKT)" of the `optimizers` chapter (BACKLOG C1012, slice S1).

  Every number drawn here is read through optimizersKktFacts.ts: native SQP
  runs of copies of optim04 (origin: engine), and sums, quotients and
  means of them (origin: page).  The price of an equality is read on the
  pooling problem (globalOptimisationFacts.ts), because optim04 has none.  Step 23's last box is a NAMED SLOT: the
  gradients and the bound multipliers wait for the engine.  A run that stopped
  is drawn as stopped, with no objective.
\*---------------------------------------------------------------------------*/

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import type { EngineRun } from "./origin.js";
import {
  CALCITE, KKT_CASE, KKT_GENERATOR, KKT_TABLE as T, backwardStep, certificateRows, complementarityRows, convergedOf, convergedRuns, f4, f5, f6,
  insidePiece, plateauAt, plainRuns, priceOver, runOf, sci, secondPlateauStep, stoppedRuns, variablesOnBounds, multiplierOf,
} from "./optimizersKktFacts.js";
import { FLOW_CASE, FLOW_HAND, ORDERS, g4, g6 } from "./globalOptimisationFacts.js";
import { KKT_PROBLEM } from "./optimizersKktLesson.js";

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;
const SLOT = { border: "1px dashed var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** The engine build whose native runs the generator recorded (the tree the table was written from). */
export const KKT_RECORD_COMMIT = "57616c0255";
const recorded: EngineRun = { mode: "recorded", case: "steady/optimisation/" + T.case, commit: KKT_RECORD_COMMIT };
const FROM = `native runs of copies of ${KKT_CASE}, parsed by ${KKT_GENERATOR} from what the engine prints`;

function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-kkt-card={id}>
      <Title order={5}>{title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Slot({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={SLOT} data-kkt-slot={id}>
      <Text size="sm" fw={700}>{title}</Text>
      <Text size="sm" c="dimmed">{children}</Text>
    </Box>
  );
}

const Cell = ({ children }: { children: React.ReactNode }): JSX.Element => <Table.Td>{children}</Table.Td>;

// ---- step 21: the five lines of the certificate ----------------------------------------------------------------

export function KktCertificateCard(): JSX.Element {
  const rows = certificateRows();
  const run = convergedOf("shipped");
  return (
    <Frame id="certificate" title={`The five lines of the certificate, shipped run of ${T.case}`}>
      <OriginMark of="engine" run={recorded} note={FROM + "; the lines are those of src/outerDriver/OptimizationDriver.cpp:2129-2145"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-certificate="">
          <Table.Thead><Table.Tr><Table.Th>condition</Table.Th><Table.Th>printed quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>tolerance</Table.Th><Table.Th>within</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.condition}><Cell>{r.condition}</Cell><Cell>{r.quantity}</Cell><Cell>{sci(r.value, 3)}</Cell><Cell>{r.tol}</Cell><Cell>{r.holds ? "yes" : "no"}</Cell></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" c="dimmed">
        Status as printed: {run.status}, {run.reason}; {run.iterations} iterations, {run.simulatorRuns} simulator runs.  Objective (the recovery, maximized) {f6(run.objective)}.
      </Text>
    </Frame>
  );
}

// ---- step 22: the two rows ------------------------------------------------------------------------------------

export function KktComplementarityCard(): JSX.Element {
  const rows = complementarityRows();
  return (
    <Frame id="complementarity" title="Two scaling rows of the shipped run: the slack one and the active one">
      <OriginMark of={["engine", "page"]} run={recorded} note={FROM + "; the product is the page's arithmetic on the printed multiplier and the constraint value of the history CSV"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-complementarity="">
          <Table.Thead><Table.Tr><Table.Th>row</Table.Th><Table.Th>g</Table.Th><Table.Th>μ (printed lambda)</Table.Th><Table.Th>μ g</Table.Th><Table.Th>marked</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.path}><Cell>{r.path}</Cell><Cell>{sci(r.g, 3)}</Cell><Cell>{f4(r.lambda)}</Cell><Cell>{sci(r.product, 3)}</Cell><Cell>{r.active ? "ACTIVE" : "slack"}</Cell></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

// ---- step 23: stationarity, what is printed, and the slot ------------------------------------------------------------

export function KktStationarityCard(): JSX.Element {
  const run = convergedOf("shipped"), b = variablesOnBounds()[0]!;
  const box = (T.variableBounds as Record<string, { min: number; max: number }>)[b.path]!;
  return (
    <Frame id="stationarity" title="What is printed of the balance">
      <OriginMark of={["engine", "page"]} run={recorded} note={FROM + "; the bound is the case's own outerDict box, compared by the page with the variable the engine prints"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-balance="">
          <Table.Thead><Table.Tr><Table.Th>term of the balance</Table.Th><Table.Th>what the run prints</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Cell>objective gradient</Cell><Cell>its size only, inside the residual ||∇L||∞ = {sci(run.certificate.stationarity, 3)} (tolerance {sci(run.certificate.stationarityTol, 0)})</Cell></Table.Tr>
            <Table.Tr><Cell>calcite row, μ ∇g</Cell><Cell>μ = {f4(multiplierOf("shipped", CALCITE).lambda)}; the gradient ∇g is not printed</Cell></Table.Tr>
            <Table.Tr><Cell>bound of {b.path}</Cell><Cell>{b.path} = {b.value.toFixed(0)} Pa, on its {b.bound === "min" ? "minimum" : "maximum"} ({box.min.toFixed(0)} Pa to {box.max.toFixed(0)} Pa); the bound's multiplier is not printed</Cell></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Slot id="S-K29" title="What is needed to add the balance up">
        The objective gradient, the gradient of each active row and the multiplier of the active bound, in the units of the case.
        The engine does not print these parts, so the sum is not shown; the largest component of that sum in magnitude is the printed norm.
      </Slot>
    </Frame>
  );
}

// ---- step 24: the five recorded limits ---------------------------------------------------------------------------

export function KktPriceCard(): JSX.Element {
  const order = ["minus001", "shipped", "plus001", "plus002", "plus005"];
  const rows = order.map((id) => ({ id, run: convergedOf(id), mu: multiplierOf(id, CALCITE).lambda }));
  const steps = [["shipped", "plus001"], ["plus001", "plus002"], ["plus002", "plus005"]] as const;
  return (
    <Frame id="price" title="The calcite limit moved, everything else as shipped">
      <OriginMark of={["engine", "page"]} run={recorded} note={FROM + "; the slope and the mean are the page's arithmetic on two runs"} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-runs="">
          <Table.Thead><Table.Tr><Table.Th>limit</Table.Th><Table.Th>recovery (objective)</Table.Th><Table.Th>modules</Table.Th><Table.Th>μ printed</Table.Th><Table.Th>iterations</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.id}><Cell>{f4(r.run.limit)}</Cell><Cell>{f6(r.run.objective)}</Cell><Cell>{r.run.nMods.toFixed(6)}</Cell><Cell>{f4(r.mu)}</Cell><Cell>{r.run.iterations}</Cell></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-forward="">
          <Table.Thead><Table.Tr><Table.Th>step</Table.Th><Table.Th>change of limit</Table.Th><Table.Th>change of recovery</Table.Th><Table.Th>slope</Table.Th><Table.Th>mean of the end μ</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{steps.map(([a, b]) => {
            const p = priceOver(a, b);
            return <Table.Tr key={a + b}><Cell>{f4(convergedOf(a).limit)} to {f4(convergedOf(b).limit)}</Cell><Cell>{f4(p.dLimit)}</Cell><Cell>{f6(p.dObjective)}</Cell><Cell>{f5(p.slope)}</Cell><Cell>{f5(p.lambdaMean)}</Cell></Table.Tr>;
          })}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

// ---- step 24, second exhibit: the price of an equality ------------------------------------------------------------------

export function KktEqualityCard(): JSX.Element {
  return (
    <Frame id="equality" title="An order that must be delivered: the price of an equality">
      <OriginMark of={["engine", "page"]} run={{ mode: "recorded", case: `steady/optimisation/${FLOW_CASE}`, commit: "stored results" }} note="each order solved three times; the difference is worked out on this page" />
      <Text size="sm">
        A blending problem earns money from two products, X and Y.  A customer now asks for an exact amount of one of them.  In the problem that is an equality.  Its multiplier says what one more
        kmol/h of the order does to the profit, and it can have either sign.
      </Text>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-equality="">
          <Table.Thead><Table.Tr><Table.Th>order</Table.Th><Table.Th>profit, money/h</Table.Th><Table.Th>with 1 kmol/h less</Table.Th><Table.Th>with 1 kmol/h more</Table.Th><Table.Th>half the difference</Table.Th><Table.Th>price printed, per kmol</Table.Th><Table.Th>by hand</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{ORDERS.map((o) => (
            <Table.Tr key={o.product} data-row={o.product}><Cell>{o.product}, exactly {o.order} kmol/h</Cell><Cell>{g6(o.profit)}</Cell><Cell>{g6(o.below)}</Cell><Cell>{g6(o.above)}</Cell>
              <Cell>{g4(o.resolved)}</Cell><Cell>{g4(o.pricePerKmol)}</Cell><Cell>{g4(o.product === "Y" ? FLOW_HAND.Y.margin : FLOW_HAND.marginXfromC)}</Cell></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        More of Y earns: the price is positive.  More of X costs: the pool is already used for Y, so X is made of the feed C alone, bought at {-FLOW_HAND.prices.C} and sold at {FLOW_HAND.prices.X}.  The price is negative, and it
        tells the least that the customer should pay on top.
      </Text>
      <Text size="sm">
        Choupo prints this price on a line of its own, as the change of the objective per unit of the order, so no sign has to be remembered.  The run prints it per kmol/s; the table divides by 3600.
        In a minimization the multiplier itself has the opposite sign of the price.
      </Text>
    </Frame>
  );
}

// ---- step 25: the plateau, the jump and the stopped run -----------------------------------------------------------------

export function KktLocalCard(): JSX.Element {
  const b = backwardStep(), p6 = plateauAt(6), p7 = plateauAt(7), inside = insidePiece(), second = secondPlateauStep();
  const plain = plainRuns();
  return (
    <Frame id="local" title="Where the price holds, and where the optimal value jumps">
      <OriginMark of={["engine", "page"]} run={recorded} note={`plain runs of the same copy (no outerDict) at fixed module counts, feed pressure ${T.plainFeedPressure_Pa.toFixed(0)} Pa; the differences are the page's arithmetic`} />
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-plain="">
          <Table.Thead><Table.Tr><Table.Th>modules</Table.Th><Table.Th>recovery</Table.Th><Table.Th>calcite response</Table.Th><Table.Th>on the plateau</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{plain.map((r) => {
            const flat = [p6, p7].some((p) => p.flat.some((f) => f.nMods === r.nMods));
            return <Table.Tr key={r.nMods}><Cell>{r.nMods.toFixed(3)}</Cell><Cell>{f6(r.water_recovery)}</Cell><Cell>{sci(r.maxSI_calcite_wall, 5)}</Cell><Cell>{flat ? "flat" : ""}</Cell></Table.Tr>;
          })}</Table.Tbody>
        </Table>
      </Box>
      <Box data-pan-x="" style={{ overflowX: "auto" }}>
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-kkt-backward="">
          <Table.Thead><Table.Tr><Table.Th>reading</Table.Th><Table.Th>arithmetic</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Cell>backward step, limits {f4(convergedOf("minus001").limit)} to {f4(convergedOf("shipped").limit)}</Cell><Cell>change of recovery</Cell><Cell>{f6(b.dObjective)}, slope {f4(b.slope)}</Cell></Table.Tr>
            <Table.Tr><Cell>the price part</Cell><Cell>{f4(Math.abs(b.dLimit))} x mean μ {f4(b.lambdaMean)}</Cell><Cell>{f6(b.pricePart)}</Cell></Table.Tr>
            <Table.Tr><Cell>the rest, the jump</Cell><Cell>change less price part</Cell><Cell>{f6(b.rest)}; bracket {f6(p6.gainAtLastFlat)} to {f6(p6.gainAtRising)}</Cell></Table.Tr>
            <Table.Tr><Cell>inside one piece, limits {f4(convergedOf("minus006").limit)} to {f4(convergedOf("minus004").limit)}</Cell><Cell>slope against mean μ</Cell><Cell>{f5(inside.slope)} against {f5(inside.lambdaMean)}</Cell></Table.Tr>
            <Table.Tr><Cell>across the second element, limits {f4(convergedOf("plus002").limit)} to {f4(convergedOf("plus005").limit)}</Cell><Cell>change less trapezoid</Cell><Cell>{f6(second.missed)}; bracket of the plateau at {second.whole}: {f6(p7.gainAtLastFlat)} to {f6(p7.gainAtRising)}</Cell></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <StoppedBox />
    </Frame>
  );
}

function StoppedBox(): JSX.Element {
  const run = runOf("minus002");
  return (
    <Box p="xs" style={CARD} data-kkt-stopped="">
      <OriginMark of="engine" run={recorded} note={FROM + "; no objective is stored for a run that did not converge"} />
      <Text size="sm" fw={700}>The run at limit {f4(run.limit)}: {run.status.toLowerCase()}</Text>
      <Text size="sm">
        Status: {run.status.toLowerCase()} ({run.reason}) after {run.iterations} iterations and {run.simulatorRuns} simulator runs.
        {" "}The engine prints <Text span ff="monospace" size="sm">{T.sentences.noCertificate.text}</Text> ({T.sentences.noCertificate.file}:{T.sentences.noCertificate.line}); its returned point is {String(run.returnedPoint).toLowerCase()}.
        {" "}Stopped runs of the table: {stoppedRuns().length} of {stoppedRuns().length + convergedRuns().length}.
      </Text>
    </Box>
  );
}

// ---- step 26: the problem --------------------------------------------------------------------------------------------

export function KktProblemCard(): JSX.Element {
  return (
    <Frame id="problem" title="Problem: a limit relaxed across a whole element">
      <OriginMark of={["page", "engine"]} note="the arithmetic is the page's, on the recorded multipliers and objectives of the table" />
      <Box data-kkt-problem={KKT_PROBLEM.id}>
        <Text size="sm">{KKT_PROBLEM.statement}</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Stack gap={2} mt={4}>{KKT_PROBLEM.solution.map((s, k) => <Text size="sm" key={k}>{s}</Text>)}</Stack>
        </details>
      </Box>
    </Frame>
  );
}
