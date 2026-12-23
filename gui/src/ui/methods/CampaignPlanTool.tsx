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
  CampaignPlanTool -- "Batch plant organisation: lots, campaigns and the Gantt
  chart" (DEV.md 4c C249 c; C535 handbook form, 2026-12-07).

  A handbook chapter of the batch plan of src/postProcessing/BatchPlanPass.H.
  Its figure is an ILLUSTRATIVE plant whose plan is recomputed in this file's
  helpers (campaignPlanMath.ts, a second implementation held by a test to the
  plans the engine published for two cases) so that the Gantt chart answers
  a control at once.  Its worked examples read the plans the ENGINE published
  for two bundled cases, run in the browser, and set the chapter's relations
  beside them.  ONE DRAWING: both go through case/batchGantt.ts and
  ui/BatchPlanSection.tsx's BatchGanttSvg.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState, type ReactNode } from "react";

import {
  Alert, Badge, Box, Button, Group, Progress, SegmentedControl, Stack, Switch,
  Table, Text, Title, NumberInput,
} from "@mantine/core";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";

import { useMethodRun } from "../../case/methodRun.js";
import { ganttFigure } from "../../case/batchGantt.js";
import type {
  BatchPlan, BatchStage, MultiProductPlan, SingleProductPlan,
} from "../../adapters/batchPlanPayload.js";
import { BatchGanttSvg } from "../BatchPlanSection.js";
import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import {
  CAMPAIGN_PLAN_LIMITS, CAMPAIGN_PLAN_OPENING, CAMPAIGN_PLAN_QUIZ, CAMPAIGN_PLAN_STEPS,
} from "./campaignPlanLesson.js";
import {
  everyOrder, multiPlan, passLatency, singlePlan, TOY_DRYER_MISMATCH, yearHours,
} from "./campaignPlanMath.js";
import {
  CAMPAIGN_WITNESS_MULTI, CAMPAIGN_WITNESS_ONE, TOY_A_DEFAULT, TOY_A_DRYER_RATE,
  TOY_B_DEFAULT, toyASpec, toyBSpec,
  type ToyAKnobs, type ToyBKnobs,
} from "./campaignPlanToy.js";

const f = (x: number, p = 1): string => (Number.isFinite(x) ? x.toFixed(p) : "—");
const pct = (x: number, p = 1): string => (Number.isFinite(x) ? `${(100 * x).toFixed(p)} %` : "—");

// ---- the two kinds of plan, named -------------------------------------------

/** The note at the head of each kind of plan: which one is drawn. */
export function HalfBanner({ half, children }: {
  half: "toy" | "engine"; children: ReactNode;
}): JSX.Element {
  const toy = half === "toy";
  return (
    <Alert color={toy ? "orange" : "teal"} variant="light" mt="sm" data-half={half}
      title={toy ? "Illustrative plant, computed in this chapter" : "Plan published by the engine"}>
      <Text size="sm">{children}</Text>
    </Alert>
  );
}

function GanttBox({ plan, caseName }: { plan: BatchPlan; caseName: string }): JSX.Element | null {
  const fig = useMemo(() => ganttFigure(plan), [plan]);
  if (!fig) return null;
  return (
    <Box data-pan-x="" data-campaign-gantt="" mt={6}
      style={{ width: "100%", overflowX: "auto",
               border: "1px solid var(--mantine-color-default-border)" }}>
      <BatchGanttSvg plan={plan} fig={fig} caseName={caseName} />
    </Box>
  );
}

function PanTable({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

// ---- toy A -----------------------------------------------------------------

const KNOB_LOT: PanelKnob = { id: "lot", label: "lot size B", min: 20, max: 400, step: 10, unit: "kg" };
const KNOB_NC: PanelKnob = { id: "nc", label: "lots per campaign", min: 1, max: 20, step: 1 };
const KNOB_CO: PanelKnob = { id: "co", label: "changeover between campaigns", min: 0, max: 96, step: 2, unit: "h" };
const KNOB_DRY: PanelKnob = { id: "dry", label: "operating time of the spray dryer", min: 1, max: 12, step: 0.5, unit: "h" };
const KNOB_Q: PanelKnob = { id: "q", label: "demand Q", min: 1000, max: 20000, step: 500, unit: "kg/yr" };

export function ToyA({ k, setK }: { k: ToyAKnobs; setK: (k: ToyAKnobs) => void }): JSX.Element {
  const plan = useMemo(() => singlePlan(toyASpec(k)), [k]);
  const t = plan.trains[0]!;
  const over = t.requiredTime > t.availableTime;
  const dry = plan.stages.find((s) => s.name === "sprayDryer");
  const need = dry?.rate ?? NaN;
  const mismatch = Number.isFinite(need) && Math.abs(need / TOY_A_DRYER_RATE - 1) > TOY_DRYER_MISMATCH;
  return (
    <Box data-toy="a">
      <HalfBanner half="toy">
        Five stages invented for the chapter: a solution tank, a spray dryer, a blender, a press
        and a coater, in one train.  Every number is an illustration.  The chart is drawn by the
        code that draws the engine&apos;s plan, with the limiting stage outlined.
      </HalfBanner>
      <OriginMark of={["page", "assumption", "reference"]}
        note="the engine's method (BatchPlanPass.H) evaluated in this chapter; it reproduces the plans the engine published for two cases" />
      <Box mt="sm" style={{ display: "grid", gap: 12,
                            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
        <KnobSlider knob={KNOB_LOT} value={k.lot} onChange={(v) => setK({ ...k, lot: v })} />
        <KnobSlider knob={KNOB_NC} value={k.lotsPerCampaign}
          onChange={(v) => setK({ ...k, lotsPerCampaign: Math.round(v) })} />
        <KnobSlider knob={KNOB_CO} value={k.changeover} onChange={(v) => setK({ ...k, changeover: v })} />
        <KnobSlider knob={KNOB_DRY} value={k.dryerHours} onChange={(v) => setK({ ...k, dryerHours: v })} />
        <KnobSlider knob={KNOB_Q} value={k.perYear} onChange={(v) => setK({ ...k, perYear: v })} />
        <Box>
          <Text size="xs" c="dimmed" mb={2}>units of the solution tank (out of phase)</Text>
          <SegmentedControl size="xs" value={String(k.tanks)} data={["1", "2"]}
            data-knob="tanks"
            onChange={(v) => setK({ ...k, tanks: v === "2" ? 2 : 1 })} />
        </Box>
      </Box>
      <Text size="sm" mt="sm" data-toy-summary="">
        Lot {f(k.lot, 0)} kg: <b>{plan.summary.lotsPerYear} lots</b> a year in{" "}
        <b>{t.campaigns} campaigns</b>.{" "}
        <b>T<sub>L</sub> = {f(t.cycleTime, 2)} h</b>, set by <b data-limiting="">{t.limitingStage}</b>.
        A campaign of {Math.min(t.lotsPerCampaign, plan.summary.lotsPerYear)} lots spans{" "}
        {f(t.campaignSpan, 2)} h, then {f(t.changeover, 0)} h of changeover.{" "}
        The year needs <b data-required="">{f(t.requiredTime, 1)} h</b> of{" "}
        {f(t.availableTime, 0)} h available: occupancy{" "}
        <b data-occupancy="" style={{ color: over ? "var(--mantine-color-red-7)" : undefined }}>
          {pct(t.occupancy)}</b>.
      </Text>
      {over && (
        <Text size="xs" c="red" mt={4} data-over="">
          The engine refuses this plan: the train needs more hours than it has available.  The
          remedies are an out-of-phase unit, a larger lot or more hours.
        </Text>
      )}
      {mismatch && (
        <Text size="xs" c="orange" mt={4} data-mismatch="">
          The plan asks the dryer for {f(need, 1)} kg/h and the machine is rated for{" "}
          {f(TOY_A_DRYER_RATE, 1)} kg/h: the engine announces a rated stage whose required
          rate differs from the machine&apos;s by more than 1 %.
        </Text>
      )}
      <GanttBox plan={plan} caseName="illustrative plant: one product, one train" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>stage</Table.Th><Table.Th>type</Table.Th>
          <Table.Th>cycle t, h</Table.Th><Table.Th>t / N_op, h</Table.Th>
          <Table.Th>utilisation u</Table.Th><Table.Th>busy h/yr</Table.Th>
          <Table.Th>occupancy</Table.Th><Table.Th>size</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {plan.stages.map((s) => (
            <Table.Tr key={s.name} data-stage={s.name} data-limiting-row={s.limiting ? "yes" : "no"}
              style={s.limiting ? { background: "var(--mantine-color-yellow-light)" } : undefined}>
              <Table.Td>{s.name}{s.limiting ? <Badge ml={6} size="xs" color="orange">limiting</Badge> : null}</Table.Td>
              <Table.Td>{s.type}{s.outOfPhase > 1 ? ` (${s.outOfPhase} out of phase)` : ""}</Table.Td>
              <Table.Td>{f(s.cycleTime, 2)}</Table.Td>
              <Table.Td>{f(s.effectiveCycle, 2)}</Table.Td>
              <Table.Td style={{ minWidth: 110 }}>
                <Progress size="sm" value={100 * s.utilisation} color={s.limiting ? "orange" : "blue"} />
                <Text size="xs">{pct(s.utilisation, 0)}</Text>
              </Table.Td>
              <Table.Td>{f(s.busyHours, 1)}</Table.Td>
              <Table.Td>{pct(s.occupancy)}</Table.Td>
              <Table.Td>{s.volume !== undefined ? `${f(s.volume, 2)} m3` : `${f(s.rate ?? NaN, 1)} kg/h`}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

// ---- toy B -----------------------------------------------------------------

function OrderList({ order, onChange }: { order: string[]; onChange: (o: string[]) => void }): JSX.Element {
  const [drag, setDrag] = useState<number | null>(null);
  const move = (i: number, j: number) => {
    if (j < 0 || j >= order.length || i === j) return;
    const o = order.slice();
    const [x] = o.splice(i, 1);
    o.splice(j, 0, x!);
    onChange(o);
  };
  return (
    <Box data-order-list="">
      <Text size="xs" c="dimmed" mb={2}>campaign order (by drag or by the arrows)</Text>
      <Group gap={6} wrap="wrap">
        {order.map((p, i) => (
          <Box key={p} draggable data-order-item={p}
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
            style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6,
                     padding: "4px 8px", cursor: "grab", display: "flex", alignItems: "center", gap: 4 }}>
            <Text size="sm" fw={600}>{i + 1}. {p}</Text>
            <Button size="compact-xs" variant="subtle" aria-label={`${p} one place earlier`}
              data-move-up={p} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <IconChevronUp size={13} />
            </Button>
            <Button size="compact-xs" variant="subtle" aria-label={`${p} one place later`}
              data-move-down={p} disabled={i === order.length - 1} onClick={() => move(i, i + 1)}>
              <IconChevronDown size={13} />
            </Button>
          </Box>
        ))}
      </Group>
    </Box>
  );
}

export function ToyB({ k, setK }: { k: ToyBKnobs; setK: (k: ToyBKnobs) => void }): JSX.Element {
  const spec = useMemo(() => toyBSpec(k), [k]);
  const plan = useMemo(() => multiPlan(spec), [spec]);
  const orders = useMemo(() => everyOrder(spec), [spec]);
  const t = plan.trains[0]!;
  const hours = orders.map((o) => o.required);
  const lo = Math.min(...hours); const hi = Math.max(...hours);
  const same = hi - lo < 1e-9;
  const names = spec.products.map((p) => p.name);
  const setClean = (key: string, v: number) =>
    setK({ ...k, coatingClean: { ...k.coatingClean, [key]: v } });
  const toggleThird = (on: boolean) =>
    setK({ ...k, count: on ? 3 : 2, order: on && !k.order.includes("pink") ? [...k.order, "pink"] : k.order });
  return (
    <Box data-toy="b">
      <HalfBanner half="toy">
        Three stages and up to three products, invented for the chapter.  The coating pan has a
        clean that depends on the direction of the change (a colour carried over); every other
        clean depends on the stage alone.  Every number is an illustration.
      </HalfBanner>
      <OriginMark of={["page", "assumption", "reference"]}
        note="the same implementation as the first illustrative plant, in the several-product form" />
      <Group mt="sm" gap="lg" align="flex-end" wrap="wrap">
        <Switch size="sm" label="third product (pink)" checked={k.count === 3}
          data-third-toggle="" onChange={(e) => toggleThird(e.currentTarget.checked)} />
        <OrderList order={spec.order} onChange={(o) => setK({ ...k, order: o })} />
        <NumberInput size="xs" w={130} label="changeover, one product (h)" value={k.changeover} min={0}
          onChange={(v) => { if (typeof v === "number") setK({ ...k, changeover: v }); }} />
        <NumberInput size="xs" w={130} label="granulation clean (h)" value={k.granulationClean} min={0}
          onChange={(v) => { if (typeof v === "number") setK({ ...k, granulationClean: v }); }} />
        <NumberInput size="xs" w={130} label="press clean (h)" value={k.pressClean} min={0}
          onChange={(v) => { if (typeof v === "number") setK({ ...k, pressClean: v }); }} />
      </Group>
      <Text size="xs" c="dimmed" mt="sm">
        Clean at the coating pan after one product and before the next, in hours (rows: after,
        columns: before).  The train waits for the longest clean of any stage.
      </Text>
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>after \ before</Table.Th>
          {names.map((n) => <Table.Th key={n}>{n}</Table.Th>)}
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {names.map((a) => (
            <Table.Tr key={a}>
              <Table.Td>{a}</Table.Td>
              {names.map((b) => (
                <Table.Td key={b}>
                  {a === b ? "—" : (
                    <NumberInput size="xs" w={80} min={0} data-clean={`${a}>${b}`}
                      value={k.coatingClean[`${a}>${b}`] ?? 0}
                      onChange={(v) => { if (typeof v === "number") setClean(`${a}>${b}`, v); }} />
                  )}
                </Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" mt="sm" data-b-summary="">
        Order <b>{spec.order.join(" → ")} → {spec.order[0]}</b>: {plan.summary.lotsPerYear} lots, {t.campaigns}{" "}
        campaigns, <b data-b-required="">{f(t.requiredTime, 1)} h</b> of {f(t.availableTime, 0)} h
        (occupancy {pct(t.occupancy)}); of which {f(t.changeoverHours, 1)} h are changeovers.
      </Text>
      <Text size="sm" mt={4} data-b-verdict={same ? "same" : "differs"}>
        {same
          ? `Every order of ${names.length} products costs the same ${f(lo, 1)} h: the year pays each direction once whichever goes first, and the order changes only the chart.`
          : `The orders cost between ${f(lo, 1)} h and ${f(hi, 1)} h: the order is a decision, worth ${f(hi - lo, 1)} h of the year, and it matters through the directional cleans.`}
      </Text>
      <GanttBox plan={plan} caseName="illustrative plant: several products, one train" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>order</Table.Th><Table.Th>cycle</Table.Th><Table.Th>year needs, h</Table.Th><Table.Th></Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {orders.map((o) => (
            <Table.Tr key={o.order.join(">")} data-order-row={o.order.join(">")}
              style={o.order.join(">") === spec.order.join(">") ? { background: "var(--mantine-color-blue-light)" } : undefined}>
              <Table.Td>{o.order.join(" → ")}</Table.Td>
              <Table.Td>{o.cycle}</Table.Td>
              <Table.Td>{f(o.required, 1)}</Table.Td>
              <Table.Td>
                {!same && o.required <= lo + 1e-9 ? <Badge size="xs" color="teal">fewest hours</Badge> : null}
                {o.order.join(">") === spec.order.join(">") ? <Badge ml={4} size="xs" color="blue">on the chart</Badge> : null}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

// ---- the published plans -----------------------------------------------------

/** What the engine published, drawn: the plan's summary line, optionally the
 *  stage tables, and the chart.  Nothing is recomputed. */
export function PublishedPlan({ plan, caseName, tables = true }: {
  plan: BatchPlan; caseName: string; tables?: boolean;
}): JSX.Element {
  const stageRows = plan.multiProduct
    ? plan.stages.map((s) => ({ name: s.name, train: s.train, limiting: s.limiting, occ: s.occupancy,
        cycle: NaN, util: s.maxUtilisation, busy: s.busyHours }))
    : plan.stages.map((s) => ({ name: s.name, train: s.train, limiting: s.limiting, occ: s.occupancy,
        cycle: s.cycleTime, util: s.utilisation, busy: s.busyHours }));
  return (
    <Box data-published="">
      <Text size="sm" mt="xs" data-published-summary="">
        {plan.multiProduct
          ? <>Published: {plan.products.length} products in the order {plan.summary.campaignOrder.join(" → ")},{" "}
              {plan.summary.lotsPerYear} lots a year.</>
          : <>Published: product {plan.summary.product}, lot {f(plan.summary.lotSize, 1)} kg,{" "}
              {plan.summary.lotsPerYear} lots a year.</>}
        {" "}{plan.trains.map((t) => (
          <span key={t.name}>
            Train <b>{t.name}</b> needs <b>{f(t.requiredTime, 1)} h</b> of {f(t.availableTime, 0)} h ({pct(t.occupancy)}).{" "}
          </span>
        ))}
      </Text>
      {tables && plan.multiProduct && (
        <PanTable>
          <Table.Thead><Table.Tr>
            <Table.Th>product</Table.Th><Table.Th>train</Table.Th><Table.Th>limiting stage</Table.Th>
            <Table.Th>T_L, h</Table.Th><Table.Th>campaigns</Table.Th><Table.Th>needs, h</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {(plan as MultiProductPlan).productTrains.map((p) => (
              <Table.Tr key={`${p.product}:${p.train}`}>
                <Table.Td>{p.product}</Table.Td><Table.Td>{p.train}</Table.Td>
                <Table.Td>{p.limitingStage}</Table.Td><Table.Td>{f(p.cycleTime, 2)}</Table.Td>
                <Table.Td>{p.campaigns}</Table.Td><Table.Td>{f(p.requiredTime, 1)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      {tables && (
        <PanTable>
          <Table.Thead><Table.Tr>
            <Table.Th>stage</Table.Th><Table.Th>train</Table.Th>
            {!plan.multiProduct && <Table.Th>cycle, h</Table.Th>}
            <Table.Th>{plan.multiProduct ? "largest utilisation" : "utilisation"}</Table.Th>
            <Table.Th>busy h/yr</Table.Th><Table.Th>occupancy</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {stageRows.map((s) => (
              <Table.Tr key={s.name} data-published-stage={s.name}
                style={s.limiting ? { background: "var(--mantine-color-yellow-light)" } : undefined}>
                <Table.Td>{s.name}{s.limiting ? <Badge ml={6} size="xs" color="orange">limiting</Badge> : null}</Table.Td>
                <Table.Td>{s.train}</Table.Td>
                {!plan.multiProduct && <Table.Td>{f(s.cycle, 2)}</Table.Td>}
                <Table.Td>{pct(s.util, 0)}</Table.Td>
                <Table.Td>{f(s.busy, 1)}</Table.Td><Table.Td>{pct(s.occ)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      <GanttBox plan={plan} caseName={caseName} />
    </Box>
  );
}

/** True once the element has come within a screen of the viewport (the run of
 *  a bundled case starts then); true at once where no observer exists. */
function useNearScreen(): [(el: HTMLElement | null) => void, boolean] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!el || near) return undefined;
    if (typeof IntersectionObserver === "undefined") { setNear(true); return undefined; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el, near]);
  return [setEl, near];
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const pending = (what: string): JSX.Element => (
  <Text size="xs" c="dimmed" data-example-pending="">
    The lines of this example are read from the engine&apos;s run of {what} and appear when it has finished.
  </Text>
);

/** The stage of a train that feeds the dryer: a batch stage whose discharge is held through a rated one. */
function tankAndDryer(stages: readonly BatchStage[]): { tank: BatchStage; dryer: BatchStage } | null {
  for (const dryer of stages) {
    if (dryer.type !== "semicontinuous") continue;
    const tank = stages.find((s) => s.train === dryer.train && s.type === "batch" && s.feeds === dryer.name
      && Math.abs(s.dischargeTime - dryer.processTime) < 1e-9 && s.dischargeTime > 0);
    if (tank) return { tank, dryer };
  }
  return null;
}

const Th = ({ children }: { children: ReactNode }): JSX.Element => <Table.Th>{children}</Table.Th>;

function engineRun(witness: string, busy: boolean) {
  return { mode: "live" as const, case: witness, busy };
}

// ---- the chapter -------------------------------------------------------------

export function CampaignPlanTool(): JSX.Element {
  const [a, setA] = useState<ToyAKnobs>(TOY_A_DEFAULT);
  const [b, setB] = useState<ToyBKnobs>(TOY_B_DEFAULT);
  const [markOne, nearOne] = useNearScreen();
  const [markTwo, nearTwo] = useNearScreen();
  const run1 = useMethodRun(nearOne ? CAMPAIGN_WITNESS_ONE : null, [], "plain", "choupoSolve");
  const run2 = useMethodRun(nearTwo ? CAMPAIGN_WITNESS_MULTI : null, [], "plain", "choupoSolve");
  const one = run1.result?.batchPlan;
  const two = run2.result?.batchPlan;
  const plan1: SingleProductPlan | null = one && !one.multiProduct ? one : null;
  const plan2: MultiProductPlan | null = two && two.multiProduct ? two : null;
  const NAME1 = "apalutamide01_tablets";
  const NAME2 = "donepezil02_two_strengths";

  const status = (run: { busy: boolean; err: string | null }, plan: BatchPlan | null, name: string): ReactNode => {
    if (run.err) return <Text size="sm" c="red">{run.err}</Text>;
    if (run.busy) return <Text size="sm" c="dimmed">Running the engine in the browser…</Text>;
    if (!plan) return pending(name);
    return null;
  };

  // ---- the toy's own arithmetic for the out-of-phase example --------------
  const tankPair = useMemo(() => {
    const one1 = singlePlan(toyASpec({ ...TOY_A_DEFAULT, tanks: 1 }));
    const two2 = singlePlan(toyASpec({ ...TOY_A_DEFAULT, tanks: 2 }));
    return [one1, two2] as const;
  }, []);
  const cyclesB = useMemo(() => {
    const spec = toyBSpec({ ...TOY_B_DEFAULT, count: 3 });
    const rows = everyOrder(spec);
    const seen = new Map<string, { cycle: string; required: number; order: string[] }>();
    for (const r of rows) if (!seen.has(r.cycle)) seen.set(r.cycle, r);
    return { spec, cycles: [...seen.values()] };
  }, []);

  const Ex1 = (
    <Example n={1} title="Stages and trains of the apalutamide tablet plant">
      {status(run1, plan1, NAME1)}
      {plan1 && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Th>stage</Th><Th>train</Th><Th>type</Th><Th>feeds</Th><Th>units installed</Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {plan1.stages.map((s) => (
                <Table.Tr key={s.name} data-published-stage={s.name}>
                  <Table.Td>{s.name}</Table.Td><Table.Td>{s.train}</Table.Td><Table.Td>{s.type}</Table.Td>
                  <Table.Td>{s.feeds || "—"}</Table.Td><Table.Td>{s.unitsInstalled}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="xs" c="dimmed">
            {plan1.trains.length} trains: {plan1.trains.map((t) => `${t.name} (${t.stages.length} stages)`).join(", ")}.
          </Text>
        </>
      )}
      <OriginMark of="engine" run={engineRun(CAMPAIGN_WITNESS_ONE, run1.busy)}
        note={`the batchPlan of ${NAME1}, as the engine published it`} />
    </Example>
  );

  const batchRows = plan1 ? plan1.stages.filter((s) => s.type === "batch" && s.volume !== undefined) : [];
  const Ex2 = (
    <Example n={2} title="Lot, number of lots and vessel volumes of the apalutamide plant">
      {status(run1, plan1, NAME1)}
      {plan1 && (
        <>
          <Text size="sm" data-ex2="">
            Demand Q = {f(plan1.summary.productPerYear, 0)} kg/yr and lot B = {f(plan1.summary.lotSize, 1)} kg
            give Q/B = {f(plan1.summary.productPerYear / plan1.summary.lotSize, 2)}, so N = ⌈Q/B⌉ ={" "}
            {Math.ceil(plan1.summary.productPerYear / plan1.summary.lotSize - 1e-9 * plan1.summary.productPerYear / plan1.summary.lotSize)}
            ; the engine published N = {plan1.summary.lotsPerYear} lots and a production of{" "}
            {f(plan1.summary.production, 1)} kg/yr, which is N B = {f(plan1.summary.lotsPerYear * plan1.summary.lotSize, 1)} kg/yr.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Th>batch stage</Th><Th>m_j per lot, kg</Th><Th>f_j = m_j / B</Th><Th>V_j published, m3</Th>
              <Th>implied ρ_j φ_j = m_j / V_j, kg/m3</Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {batchRows.map((s) => (
                <Table.Tr key={s.name}>
                  <Table.Td>{s.name}</Table.Td>
                  <Table.Td>{f(s.massPerLot, 1)}</Table.Td>
                  <Table.Td>{f(s.massPerLot / plan1.summary.lotSize, 3)}</Table.Td>
                  <Table.Td>{f(s.volume ?? NaN, 3)}</Table.Td>
                  <Table.Td>{f(s.massPerLot / (s.volume ?? NaN), 0)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
        </>
      )}
      <Group gap={6}>
        <OriginMark of="engine" run={engineRun(CAMPAIGN_WITNESS_ONE, run1.busy)}
          note="Q, B, N, the production, m_j and V_j as published" />
        <OriginMark of="page"
          arithmetic="N = ceil(Q/B) with the engine's guard of one part in 1e9; f_j = m_j/B; the product rho_j phi_j = m_j/V_j that the published volume implies" />
      </Group>
    </Example>
  );

  // the train that holds a rated stage fed by a tank; else the first train
  const pair = plan1 ? tankAndDryer(plan1.stages) : null;
  const trainName = pair ? pair.dryer.train : plan1?.trains[0]?.name;
  const train1 = plan1?.trains.find((t) => t.name === trainName) ?? null;
  const stages1 = plan1 && train1 ? plan1.stages.filter((s) => s.train === train1.name) : [];
  const maxTerm = stages1.reduce((m, s) => Math.max(m, s.cycleTime / s.outOfPhase), 0);
  const Ex3 = (
    <Example n={3} title={`Cycles and limiting cycle time of train ${train1?.name ?? "of the apalutamide plant"}`}>
      {status(run1, plan1, NAME1)}
      {plan1 && train1 && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Th>stage</Th><Th>charge, h</Th><Th>process, h</Th><Th>discharge, h</Th><Th>clean, h</Th>
              <Th>t_j published, h</Th><Th>sum of the four, h</Th><Th>N_op</Th><Th>t_j / N_op, h</Th>
              <Th>u_j published</Th><Th>(t_j / N_op) / T_L</Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {stages1.map((s) => (
                <Table.Tr key={s.name} data-published-stage={s.name}
                  style={s.limiting ? { background: "var(--mantine-color-yellow-light)" } : undefined}>
                  <Table.Td>{s.name}{s.limiting ? <Badge ml={6} size="xs" color="orange">limiting</Badge> : null}</Table.Td>
                  <Table.Td>{f(s.chargeTime, 2)}</Table.Td><Table.Td>{f(s.processTime, 2)}</Table.Td>
                  <Table.Td>{f(s.dischargeTime, 2)}</Table.Td><Table.Td>{f(s.cleanTime, 2)}</Table.Td>
                  <Table.Td>{f(s.cycleTime, 2)}</Table.Td>
                  <Table.Td>{f(s.chargeTime + s.processTime + s.dischargeTime + s.cleanTime, 2)}</Table.Td>
                  <Table.Td>{s.outOfPhase}</Table.Td><Table.Td>{f(s.effectiveCycle, 2)}</Table.Td>
                  <Table.Td>{f(s.utilisation, 3)}</Table.Td>
                  <Table.Td>{f(s.effectiveCycle / train1.cycleTime, 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-ex3="">
            The largest t_j / N_op of the train is {f(maxTerm, 2)} h; the engine published T_L ={" "}
            {f(train1.cycleTime, 2)} h, held by stage {train1.limitingStage}.
          </Text>
        </>
      )}
      <Group gap={6}>
        <OriginMark of="engine" run={engineRun(CAMPAIGN_WITNESS_ONE, run1.busy)}
          note="the four times, the cycle, T_L, the limiting stage and u_j as published" />
        <OriginMark of="page"
          arithmetic="the sum t_ch + t_pr + t_di + t_cl, the ratio t_j/N_op, its maximum, and u_j = (t_j/N_op)/T_L are recomputed from the published times" />
      </Group>
    </Example>
  );

  const Ex4 = (
    <Example n={4} title="A second tank out of phase in the illustrative plant">
      <PanTable>
        <Table.Thead><Table.Tr>
          <Th>solution-tank units</Th><Th>tank t / N_op, h</Th><Th>dryer t / N_op, h</Th>
          <Th>T_L, h</Th><Th>limiting stage</Th><Th>dryer utilisation</Th><Th>year needs, h</Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {tankPair.map((p, i) => {
            const tank = p.stages.find((s) => s.name === "solutionTank")!;
            const dry = p.stages.find((s) => s.name === "sprayDryer")!;
            return (
              <Table.Tr key={i} data-tank-row={i + 1}>
                <Table.Td>{i + 1}</Table.Td><Table.Td>{f(tank.effectiveCycle, 2)}</Table.Td>
                <Table.Td>{f(dry.effectiveCycle, 2)}</Table.Td>
                <Table.Td>{f(p.trains[0]!.cycleTime, 2)}</Table.Td>
                <Table.Td>{p.trains[0]!.limitingStage}</Table.Td>
                <Table.Td>{f(dry.utilisation, 3)}</Table.Td>
                <Table.Td>{f(p.trains[0]!.requiredTime, 1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        With one tank the tank cycle of {f(tankPair[0].stages[0]!.cycleTime, 2)} h exceeds the dryer&apos;s{" "}
        {f(tankPair[0].stages[1]!.cycleTime, 2)} h and paces the train.  A second unit out of phase halves
        the tank&apos;s term to {f(tankPair[1].stages[0]!.effectiveCycle, 2)} h, below the dryer&apos;s, and the
        limit passes to the dryer at T_L = {f(tankPair[1].trains[0]!.cycleTime, 2)} h.
      </Text>
      <OriginMark of={["page", "assumption"]}
        arithmetic="the illustrative plant at its default controls, evaluated with one and with two tank units" />
    </Example>
  );

  const nFirst = plan1 && train1 ? Math.min(train1.lotsPerCampaign, plan1.summary.lotsPerYear) : 0;
  const hours1 = plan1 && train1
    ? yearHours(plan1.summary.lotsPerYear, train1.lotsPerCampaign, train1.changeover,
      train1.campaignSpan, nFirst, train1.cycleTime) : NaN;
  const Ex5 = (
    <Example n={5} title={`Campaigns, span and the year of train ${train1?.name ?? "of the apalutamide plant"}`}>
      {status(run1, plan1, NAME1)}
      {plan1 && train1 && (
        <>
          <Text size="sm" data-ex5="">
            N = {plan1.summary.lotsPerYear} lots in campaigns of n_c = {train1.lotsPerCampaign}: {train1.campaigns}{" "}
            campaigns, of which {Math.floor(plan1.summary.lotsPerYear / train1.lotsPerCampaign)} are full and the
            last holds {plan1.summary.lotsPerYear % train1.lotsPerCampaign || train1.lotsPerCampaign} lots.
            The published first campaign spans {f(train1.campaignSpan, 2)} h at T_L = {f(train1.cycleTime, 2)} h, which
            gives max<sub>j</sub>(o_j + t_j) = {f(passLatency(train1.campaignSpan, nFirst, train1.cycleTime), 2)} h, a
            latency of {f(passLatency(train1.campaignSpan, nFirst, train1.cycleTime) - train1.cycleTime, 2)} h beyond one
            limiting cycle.  With the changeover of {f(train1.changeover, 1)} h the relation H gives{" "}
            <b>{f(hours1, 2)} h</b>; the engine published <b>{f(train1.requiredTime, 2)} h</b> of{" "}
            {f(train1.availableTime, 0)} h available, an occupancy of {pct(train1.occupancy)} (the ratio H/H_av
            is {pct(hours1 / train1.availableTime)}).
          </Text>
          <PublishedPlan plan={plan1} caseName={NAME1} tables={false} />
        </>
      )}
      <Group gap={6}>
        <OriginMark of="engine" run={engineRun(CAMPAIGN_WITNESS_ONE, run1.busy)}
          note="n_c, the changeover, T_L, the first campaign's span, the year's hours and the chart as published" />
        <OriginMark of="page"
          arithmetic="max_j(o_j+t_j) = span(n) - (n-1) T_L; H = full campaigns x (span(n_c)+t_co) + (span(r)+t_co), with span(n) shifted from the published span by whole limiting cycles" />
      </Group>
    </Example>
  );

  const Ex6 = (
    <Example n={6} title="The solution tank and the spray dryer of the apalutamide plant">
      {status(run1, plan1, NAME1)}
      {plan1 && !pair && <Text size="sm" c="red">The published plan holds no tank feeding a rated stage.</Text>}
      {plan1 && pair && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Th>stage</Th><Th>charge, h</Th><Th>process, h</Th><Th>discharge, h</Th><Th>clean, h</Th>
              <Th>cycle, h</Th><Th>utilisation</Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {[pair.tank, pair.dryer].map((s) => (
                <Table.Tr key={s.name} data-published-stage={s.name}>
                  <Table.Td>{s.name}{s.limiting ? <Badge ml={6} size="xs" color="orange">limiting</Badge> : null}</Table.Td>
                  <Table.Td>{f(s.chargeTime, 2)}</Table.Td><Table.Td>{f(s.processTime, 2)}</Table.Td>
                  <Table.Td>{f(s.dischargeTime, 2)}</Table.Td><Table.Td>{f(s.cleanTime, 2)}</Table.Td>
                  <Table.Td>{f(s.cycleTime, 2)}</Table.Td><Table.Td>{f(s.utilisation, 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-ex6="">
            The tank&apos;s discharge time, {f(pair.tank.dischargeTime, 2)} h, equals the dryer&apos;s operating time,{" "}
            {f(pair.dryer.processTime, 2)} h.  The dryer handles {f(pair.dryer.massPerLot, 1)} kg per lot at the{" "}
            {f(pair.dryer.rate ?? NaN, 2)} kg/h that its machine is rated for, so t_op = m_j / r_j ={" "}
            {f(pair.dryer.massPerLot / (pair.dryer.rate ?? NaN), 2)} h (one unit in phase), as published.  The
            dryer&apos;s clean is {f(pair.dryer.cleanTime, 2)} h between lots.
          </Text>
        </>
      )}
      <Group gap={6}>
        <OriginMark of="engine" run={engineRun(CAMPAIGN_WITNESS_ONE, run1.busy)}
          note="the times, the dryer's rate and its mass per lot as published" />
        <OriginMark of="page" arithmetic="t_op = m_j / r_j for one unit in phase, from the published mass per lot and rate" />
      </Group>
    </Example>
  );

  const train2 = plan2?.trains[0] ?? null;
  const sumProducts = plan2 ? plan2.productTrains.reduce((s, p) => s + p.requiredTime, 0) : NaN;
  const Ex7 = (
    <Example n={8} title="Two strengths on one train: the donepezil plant">
      {status(run2, plan2, NAME2)}
      {plan2 && train2 && (
        <>
          <PublishedPlan plan={plan2} caseName={NAME2} tables={false} />
          <PanTable>
            <Table.Thead><Table.Tr>
              <Th>product</Th><Th>train</Th><Th>limiting stage</Th><Th>T_L, h</Th><Th>campaigns</Th>
              <Th>clean to the next product C_i, h</Th><Th>needs, h</Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {plan2.productTrains.map((p) => (
                <Table.Tr key={`${p.product}:${p.train}`} data-product-train={`${p.product}:${p.train}`}>
                  <Table.Td>{p.product}</Table.Td><Table.Td>{p.train}</Table.Td>
                  <Table.Td>{p.limitingStage}</Table.Td><Table.Td>{f(p.cycleTime, 2)}</Table.Td>
                  <Table.Td>{p.campaigns}</Table.Td><Table.Td>{f(p.productChangeover, 1)}</Table.Td>
                  <Table.Td>{f(p.requiredTime, 1)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-ex7="">
            In the order {plan2.summary.campaignOrder.join(" → ")}, the products of train {train2.name} need{" "}
            {plan2.productTrains.filter((p) => p.train === train2.name).map((p) => f(p.requiredTime, 1)).join(" + ")} h;{" "}
            the engine published {f(train2.requiredTime, 1)} h for the train, of {f(train2.availableTime, 0)} h
            available (occupancy {pct(train2.occupancy)}).  The sum of the products&apos; hours over every train is{" "}
            {f(sumProducts, 1)} h and the trains&apos; published hours add to{" "}
            {f(plan2.trains.reduce((s, t) => s + t.requiredTime, 0), 1)} h.  For two products the cycle
            contains both directions once, so reversing the declared order leaves these hours unchanged and
            changes only the chart.
          </Text>
        </>
      )}
      <Group gap={6}>
        <OriginMark of="engine" run={engineRun(CAMPAIGN_WITNESS_MULTI, run2.busy)}
          note={`the batchPlan of ${NAME2}: campaigns, cleans, hours and the chart as published`} />
        <OriginMark of="page" arithmetic="the hours of the products of a train are added and compared with the published hours of the train" />
      </Group>
    </Example>
  );

  const Ex8 = (
    <Example n={7} title="Cyclic orders of three products in the illustrative plant">
      <PanTable>
        <Table.Thead><Table.Tr>
          <Th>cyclic order</Th><Th>coating cleans paid, h</Th><Th>year needs, h</Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {cyclesB.cycles.map((c) => {
            const seq = c.cycle.split(" > ");
            const cleans = seq.map((p, i) => cyclesB.spec.changeoverTo!.coating![`${p}>${seq[(i + 1) % seq.length]!}`] ?? 0);
            return (
              <Table.Tr key={c.cycle} data-cycle={c.cycle}>
                <Table.Td>{seq.join(" → ")} → {seq[0]}</Table.Td>
                <Table.Td>{cleans.join(" + ")} = {f(cleans.reduce((s, x) => s + x, 0), 1)}</Table.Td>
                <Table.Td>{f(c.required, 1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The two cyclic orders differ by{" "}
        {f(Math.abs(cyclesB.cycles[0]!.required - cyclesB.cycles[1]!.required), 1)} h of the year, the difference
        of the directional cleans of the table, because every other term of H is the same in both.
      </Text>
      <OriginMark of={["page", "assumption"]}
        arithmetic="the three-product illustrative plant at its default cleans, every order evaluated and the orders that are rotations of one another grouped" />
    </Example>
  );

  // ---- the document -----------------------------------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => CAMPAIGN_PLAN_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "stages-and-trains", title: titleOf(1), pieces: [
      bench(<ToyA k={a} setK={setA} />), { kind: "step", n: 1 },
      bench(<Box ref={markOne}>{Ex1}</Box>)] },
    section("lot-size", 2, bench(Ex2)),
    section("limiting-cycle-time", 3, bench(Ex3)),
    section("units-in-and-out-of-phase", 4, bench(Ex4)),
    section("campaigns-and-year", 5, bench(Ex5)),
    section("spray-dryer", 6, bench(Ex6)),
    { id: "several-products", title: titleOf(7), pieces: [
      { kind: "step", n: 7 }, bench(<ToyB k={b} setK={setB} />), bench(Ex8),
      bench(<Box ref={markTwo}>{Ex7}</Box>)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Batch plant organisation: lots, campaigns and the Gantt chart",
    question: CAMPAIGN_PLAN_OPENING,
    steps: CAMPAIGN_PLAN_STEPS, quiz: CAMPAIGN_PLAN_QUIZ, limits: CAMPAIGN_PLAN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="campaign-plan" doc={doc} />;
}
