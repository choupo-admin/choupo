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
  BatchAdsorptionTool — the EduTool `batch-adsorption`, a handbook chapter
  (C535, docs/design/c535-handbook-chapter.md; `form: "handbook"`).

  The reader's task, in one sentence: "Given a tank of solution and an
  adsorbent of known isotherm, find the adsorbent dose, the gain from
  staging it, and the time to approach equilibrium."

  FORM.  The opening paragraph is the summary; the controls (isotherm and
  tank) and the figure (isotherm and operating line of one stage) follow at
  once; then one section per quantity or method, titled by it, each with its
  worked example where the quantity is defined; optional problems; limits and
  sources.  Nothing waits for an answer.

  ALL OF IT IS THIS PAGE'S ARITHMETIC (gui/src/case/batchAdsorption.ts, on
  the isotherm functions of gui/src/case/adsorptionIsotherms.ts), and every
  panel and example is marked so: the engine's batch adsorber contacts a gas
  (the last section states its relations).  The measurement and the proposal
  are in docs/design/batch-adsorption-in-a-stirred-tank.md.  The plot, the
  panel and the table wrapper are the isotherm page's, imported, not redrawn.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import {
  Alert, Box, Group, NumberInput, Select, Stack, Table, Text, Title,
} from "@mantine/core";

import { MODELS, MODEL_LABEL, PARAM_NAMES, type ModelId } from "../../case/adsorptionIsotherms.js";
import {
  EXAMPLES, bestTwoStageSplit, biot, closedFormC, countercurrent, crossflow, doseFor,
  equalSplit, equilibriumFloor, filmCoefficients, filmTrajectory, isothermRefusal, qStar,
  removalPct, stageEquilibrium, timeToTarget, type FilmInput, type Isotherm,
} from "../../case/batchAdsorption.js";
import { MODEL_COLOR, Panel, Wide, XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import { BATCH_LIMITS, BATCH_OPENING, BATCH_QUIZ, BATCH_STEPS } from "./batchAdsorptionLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type OriginKind } from "./origin.js";

type XY = readonly [number, number];
const TEXT = "var(--mantine-color-text)";
const INK = "var(--mantine-color-dimmed)";
const CROSS = "#2a78d6", COUNTER = "#d4572a", ANSWER = "#1baf7a";

/** Parameter units in the page's one basis (mg/L, mg/g). */
const PARAM_UNIT: Readonly<Record<ModelId, readonly string[]>> = {
  linear: ["L/g"],
  langmuir: ["mg/g", "mg/L"],
  freundlich: ["(mg/g)(mg/L)^(−n)", "–"],
};

const DEFAULT_PARAMS: Readonly<Record<ModelId, readonly number[]>> = {
  linear: [5], langmuir: [200, 4], freundlich: [30, 0.3],
};

/** A duration in the largest unit that keeps it above one. */
export function fmtTime(s: number): string {
  if (!Number.isFinite(s)) return "—";
  if (s < 120) return `${fmt(s, 3)} s`;
  if (s < 7200) return `${fmt(s / 60, 3)} min`;
  if (s < 172800) return `${fmt(s / 3600, 3)} h`;
  return `${fmt(s / 86400, 3)} d`;
}

const num = (v: number | string): number => (v === "" ? NaN : Number(v));

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its
 *  quantity is defined, with the origin of its numbers under the heading. */
function Example({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ ...CARD, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box mt={4} mb={4}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={6}>{children}</Stack>
    </Box>
  );
}

/** The parameters of an isotherm, named, with their units. */
function isoText(iso: Isotherm): string {
  return PARAM_NAMES[iso.model].map((nm, k) => `${nm} = ${iso.params[k]}${
    PARAM_UNIT[iso.model][k] === "–" ? "" : ` ${PARAM_UNIT[iso.model][k]}`}`).join(", ");
}

function grid(lo: number, hi: number, n: number, log = false): number[] {
  return Array.from({ length: n }, (_, k) => (log
    ? lo * Math.pow(hi / lo, k / (n - 1)) : lo + ((hi - lo) * k) / (n - 1)));
}

export function BatchAdsorptionTool(): JSX.Element {
  // ---- the isotherm and the tank ----
  const [system, setSystem] = useState<string>(EXAMPLES[0]!.id);
  const [customModel, setCustomModel] = useState<ModelId>("langmuir");
  const [customParams, setCustomParams] = useState<(number | string)[]>([...DEFAULT_PARAMS.langmuir]);
  const ex = EXAMPLES.find((e) => e.id === system) ?? null;
  const iso: Isotherm = ex ? ex.iso : { model: customModel, params: customParams.map(num) };
  const isoRefused = isothermRefusal(iso);
  const isoKey = `${iso.model}:${iso.params.join(",")}`;

  const [Vs, setV] = useState<number | string>(100);
  const [c0s, setC0] = useState<number | string>(50);
  const [Ms, setM] = useState<number | string>(20);
  const [q0s, setQ0] = useState<number | string>(0);
  const V = num(Vs), c0 = num(c0s), M = num(Ms), q0 = num(q0s);
  const tankRefused = isoRefused ?? (!(V > 0) ? "the volume must be positive"
    : !(c0 > 0) ? "the initial concentration must be positive"
      : !(M > 0) ? "the adsorbent mass must be positive"
        : !(q0 >= 0) ? "the initial loading cannot be negative" : null);
  const ok = tankRefused === null;

  // ---- single stage ----
  const s1 = useMemo(() => (ok ? stageEquilibrium(iso, V, M, c0, q0) : null),
    [ok, isoKey, V, M, c0, q0]);   // eslint-disable-line react-hooks/exhaustive-deps
  const cf1 = ok ? closedFormC(iso, V, M, c0, q0) : null;

  // ---- dose ----
  const [targetS, setTarget] = useState<number | string>(90);
  const target = num(targetS) / 100;
  const dose = ok ? doseFor(iso, V, c0, target, q0) : null;
  const floor = ok ? equilibriumFloor(iso, q0) : NaN;
  const doseCurve = useMemo(() => {
    if (!ok) return [] as XY[];
    const rs = [...grid(1, 90, 60), ...grid(90.5, 99.9, 40)];
    return rs.map((r): XY => [r, doseFor(iso, V, c0, r / 100, q0).M_g])
      .filter((p) => Number.isFinite(p[1]) && p[1] > 0);
  }, [ok, isoKey, V, c0, q0]);   // eslint-disable-line react-hooks/exhaustive-deps

  const doseRows = useMemo(() => {
    if (!ok) return [];
    const row = (name: string, i: Isotherm) => {
      const at = (r: number) => doseFor(i, V, c0, r, q0).M_g;
      return { name, m90: at(0.9), m99: at(0.99), m999: at(0.999) };
    };
    return [
      ...(ex ? [] : [row(`controls: ${MODEL_LABEL[iso.model]}, ${isoText(iso)}`, iso)]),
      ...EXAMPLES.map((e) => row(`${MODEL_LABEL[e.iso.model]}, ${isoText(e.iso)}${e.id === system ? " (controls)" : ""}`, e.iso)),
    ];
  }, [ok, isoKey, V, c0, q0, system]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ---- stages (fresh adsorbent) ----
  const staged = useMemo(() => {
    if (!ok) return null;
    const Ns = [1, 2, 3, 4];
    return {
      cross: Ns.map((N) => crossflow(iso, V, M, c0, equalSplit(N))),
      counter: Ns.map((N) => countercurrent(iso, V, M, c0, N)),
      best: bestTwoStageSplit(iso, V, M, c0),
      splitCurve: grid(0.2, 0.8, 61).map((f): XY => [f, crossflow(iso, V, M, c0, [f, 1 - f]).cOut]),
    };
  }, [ok, isoKey, V, M, c0]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ---- film uptake (fresh adsorbent) ----
  const [dMm, setD] = useState<number | string>(0.5);
  const [rhoP, setRho] = useState<number | string>(800);
  const [DAB9, setDAB] = useState<number | string>(1);   // in 1e-9 m2/s
  const [Sh, setSh] = useState<number | string>(2);
  const [cTargetS, setCTarget] = useState<number | string>("");
  const film: FilmInput | null = ok && num(dMm) > 0 && num(rhoP) > 0 && num(DAB9) > 0 && num(Sh) > 0
    ? { iso, V_L: V, M_g: M, c0, d_m: num(dMm) / 1000, rhoP: num(rhoP), DAB: num(DAB9) * 1e-9, Sh: num(Sh) }
    : null;
  const cInfFresh = ok ? stageEquilibrium(iso, V, M, c0).c : NaN;
  const cTargetDefault = Number((cInfFresh + 0.05 * (c0 - cInfFresh)).toPrecision(3));
  const cTarget = cTargetS === "" ? cTargetDefault : num(cTargetS);
  const kin = useMemo(() => {
    if (!film) return null;
    const coef = filmCoefficients(film);
    const tt = timeToTarget(film, cTarget);
    //  Draw to 99 % of the approach to equilibrium, or past the target if later.
    const cInf = stageEquilibrium(iso, V, M, c0).c;
    const t99 = timeToTarget(film, cInf + 0.01 * (c0 - cInf)).t;
    const tEnd = Math.max(Number.isFinite(t99) ? t99 : 0, Number.isFinite(tt.t) ? 1.3 * tt.t : 0) || 10 / coef.kLa;
    const traj = filmTrajectory(film, tEnd);
    const sizes = [0.25, 0.5, 1, 2, 4].map((m) => {
      const f = { ...film, d_m: film.d_m * m };
      return { d_mm: f.d_m * 1000, t: timeToTarget(f, cTarget) };
    });
    return { coef, tt, traj, tEnd, sizes };
  }, [film?.d_m, film?.rhoP, film?.DAB, film?.Sh, ok, isoKey, V, M, c0, cTarget]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Biot number ----
  const [De9, setDe] = useState<number | string>(0.1);   // in 1e-9 m2/s
  const bi = kin && num(De9) > 0 ? biot(kin.coef.kL, film!.d_m, num(De9) * 1e-9) : null;

  const tankPlotMax = ok ? Math.max(c0, s1 ? s1.c : 0) * 1.08 : 1;


  const isoPanel = (
<Panel title="controls: the isotherm and the tank" origin="assumption"
          originNote={ex ? "an example isotherm with this page's own illustrative numbers, and the tank set here"
            : "the isotherm and the tank set here"}>
          <Select label="isotherm" allowDeselect={false} value={system}
            onChange={(v) => { if (v) setSystem(v); }}
            data={[...EXAMPLES.map((e) => ({ value: e.id, label: e.label })),
              { value: "custom", label: "Isotherm entered by its parameters (for example one fitted to laboratory data)" }]} />
          {ex ? (
            <Text size="sm">
              {MODEL_LABEL[ex.iso.model]}: {isoText(ex.iso)}.  {ex.story}
              {" "}Illustrative values chosen for this page, not measurements.
            </Text>
          ) : (
            <Group gap="sm" align="flex-end" wrap="wrap">
              <Select label="model" allowDeselect={false} value={customModel} w={150}
                onChange={(v) => {
                  if (v) { setCustomModel(v as ModelId); setCustomParams([...DEFAULT_PARAMS[v as ModelId]]); }
                }}
                data={MODELS.map((m) => ({ value: m, label: MODEL_LABEL[m] }))} />
              {PARAM_NAMES[customModel].map((nm, k) => (
                <NumberInput key={`${customModel}${nm}`} w={150} min={0} decimalScale={6}
                  label={`${nm}${PARAM_UNIT[customModel][k] === "–" ? "" : `, ${PARAM_UNIT[customModel][k]}`}`}
                  value={customParams[k]}
                  onChange={(v) => setCustomParams((p) => p.map((x, i) => (i === k ? v : x)))} />
              ))}
            </Group>
          )}
          <Group gap="sm" align="flex-end" wrap="wrap">
            <NumberInput label="V, L" value={Vs} onChange={setV} min={0} w={110} />
            <NumberInput label="c₀, mg/L" value={c0s} onChange={setC0} min={0} w={120} />
            <NumberInput label="M, g" value={Ms} onChange={setM} min={0} w={110} />
            <NumberInput label="q₀ as added, mg/g" value={q0s} onChange={setQ0} min={0} w={150} />
          </Group>
          <Text size="xs" c="dimmed">
            c in mg/L, q in mg/g, V in L, M in g.  q₀ is the loading of the adsorbent as added
            (0 when fresh); it enters the single stage and the dose.  The staged arrangements
            and the rate model use fresh adsorbent.
          </Text>
          {tankRefused && (
            <Alert color="red" variant="light" title="Refused">
              <Text size="sm">{tankRefused}</Text>
            </Alert>
          )}
        </Panel>
  );

  const stagePanel = ok && s1 ? (
          <Panel title="figure: isotherm and operating line of one stage" origin="page"
            originNote="the isotherm of the controls and the root of the balance by bisection, by this page">
            <Text size="sm">
              {fmt(M)} g in {fmt(V)} L at {fmt(c0)} mg/L: equilibrium at <b>c = {fmt(s1.c)} mg/L</b>,
              q = {fmt(s1.q)} mg/g; <b>{fmt(removalPct(c0, s1.c), 4)} % removed</b>
              {s1.c > c0 ? " (negative: the loaded adsorbent releases solute to this liquid)" : ""}.
              Axes: liquid concentration c, mg/L; loading q, mg/g.
            </Text>
            <XYPlot ariaLabel="isotherm with the operating line of one stage"
              xLabel="c, mg/L" yLabel="q, mg/g"
              series={[
                { name: `${MODEL_LABEL[iso.model]} isotherm`, color: MODEL_COLOR[iso.model],
                  line: grid(0, tankPlotMax, 160).map((c): XY => [c, qStar(iso, c)]) },
                { name: "operating line, slope −V/M", color: TEXT, dash: "6 4",
                  line: [[c0, q0], [s1.c, s1.q]] as XY[] },
                { name: "start (c₀, q₀)", color: INK, points: [[c0, q0]] },
                { name: "equilibrium", color: ANSWER, points: [[s1.c, s1.q]] },
              ]} />
          </Panel>
  ) : null;

  const exStage = ok && s1 ? (
          <Example n={1} title="Single stage at equilibrium" origin="page"
            originNote="the root of the balance by bisection, and the closed form where one exists, by this page">
            <Text size="sm">
              Tank of the controls: V = {fmt(V)} L, c₀ = {fmt(c0)} mg/L, M = {fmt(M)} g,
              q₀ = {fmt(q0)} mg/g; {MODEL_LABEL[iso.model]} isotherm, {isoText(iso)}.  Operating
              line of slope −V/M = {fmt(-V / M)} g⁻¹ L through ({fmt(c0)}, {fmt(q0)}).
            </Text>
            <Text size="sm">
              Bisection on the residual f(c) over the bracket [0, {fmt(c0 + (M * q0) / V)}] mg/L,
              {" "}{s1.iterations} halvings: c = {fmt(s1.c, 6)} mg/L.  Loading from the balance:
              q = q₀ + (V/M)(c₀ − c) = {fmt(s1.q, 6)} mg/g; the isotherm at that concentration
              gives {fmt(qStar(iso, s1.c), 6)} mg/g.  Solute lost by the liquid, V (c₀ − c)
              = {fmt(V * (c0 - s1.c), 6)} mg; removal R = {fmt(removalPct(c0, s1.c), 4)} %.
            </Text>
            <Text size="sm">
              {cf1 !== null
                ? `Closed form (${iso.model === "linear" ? "c = (V c₀ + M q₀)/(V + M K)" : "the positive root of the quadratic"}): c = ${fmt(cf1, 10)} mg/L, against ${fmt(s1.c, 10)} mg/L from the bisection, a relative difference of ${fmt(Math.abs(cf1 - s1.c) / cf1, 2)}.`
                : "The Freundlich isotherm has no closed form for this intersection; the bisection is the solution."}
            </Text>
          </Example>
  ) : null;

  const dosePanel = ok && dose ? (
          <Example n={2} title="Dose for a specified removal, and for 90, 99 and 99.9 %" origin={["page", "assumption"]}
            originNote="the balance solved for M on the isotherm of the controls, by this page; the target removal is set here">
            <Group gap="sm" align="flex-end" wrap="wrap">
              <NumberInput label="target removal, %" value={targetS} onChange={setTarget} min={0} max={100}
                decimalScale={4} w={160} />
            </Group>
            {dose.refused ? (
              <Alert color="red" variant="light" title="Refused: this target cannot be reached">
                <Text size="sm">{dose.refused}</Text>
              </Alert>
            ) : (
              <Text size="sm">
                Final concentration c = c₀ (1 − R/100) = <b>{fmt(dose.c)} mg/L</b>; isotherm there,
                q* = {fmt(dose.q)} mg/g; dose M = V (c₀ − c)/(q* − q₀) = <b>{fmt(dose.M_g)} g</b>
                {" "}({fmt(dose.M_g / V)} g per litre).
              </Text>
            )}
            {q0 > 0 && (
              <Text size="sm">
                The adsorbent as added carries {fmt(q0)} mg/g and is in equilibrium with
                c*(q₀) = {fmt(floor)} mg/L, the equilibrium limit: no dose brings the liquid below it
                ({fmt(removalPct(c0, floor), 4)} % removal{floor >= c0 ? ", that is, none" : ""}).
              </Text>
            )}
            {doseCurve.length > 1 && (
              <XYPlot ariaLabel="adsorbent dose against target removal" ylog
                xLabel="target removal, %" yLabel="M, g (log scale)"
                series={[
                  { name: "dose for the removal", color: MODEL_COLOR[iso.model], line: doseCurve },
                  ...(dose.refused ? [] : [{ name: "specified removal", color: ANSWER, points: [[100 * target, dose.M_g]] as XY[] }]),
                ]} />
            )}
            <Text size="xs" c="dimmed">The vertical axis is logarithmic.</Text>
            <Wide>
              <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }} styles={{ th: { whiteSpace: "nowrap" } }}>
                <Table.Thead><Table.Tr>
                  <Table.Th>isotherm</Table.Th>
                  <Table.Th>M at 90 %, g</Table.Th>
                  <Table.Th>M at 99 %, g (÷ M at 90 %)</Table.Th>
                  <Table.Th>M at 99.9 %, g (÷ M at 99 %)</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  {doseRows.map((r) => (
                    <Table.Tr key={r.name}>
                      <Table.Td>{r.name}</Table.Td>
                      <Table.Td>{fmt(r.m90)}</Table.Td>
                      <Table.Td>{fmt(r.m99)} ({fmt(r.m99 / r.m90, 3)})</Table.Td>
                      <Table.Td>{fmt(r.m999)} ({fmt(r.m999 / r.m99, 3)})</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Wide>
            <Text size="xs" c="dimmed">
              The isotherm of the controls and the three example isotherms, each at the V, c₀ and
              q₀ of the controls.  A dash marks a removal beyond the equilibrium limit of a
              pre-loaded adsorbent.
            </Text>
          </Example>
  ) : null;

  const aLin = iso.model === "linear" ? (M * iso.params[0]!) / V : NaN;

  const exCross = ok && staged ? (
          <Example n={3} title="Cross-current stages: equal shares, and the best split of two" origin="page"
            originNote="each stage by the single-stage bisection, the best split by golden-section search, by this page; fresh adsorbent">
            <Wide>
              <Table fz="xs" striped withTableBorder style={{ minWidth: 420 }} styles={{ th: { whiteSpace: "nowrap" } }}>
                <Table.Thead><Table.Tr>
                  <Table.Th>stages N</Table.Th>
                  <Table.Th>M/N each: c out, mg/L</Table.Th>
                  <Table.Th>removal, %</Table.Th>
                  <Table.Th>largest balance error</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  {staged.cross.map((cf, k) => (
                    <Table.Tr key={k}>
                      <Table.Td>{k + 1}</Table.Td>
                      <Table.Td>{fmt(cf.cOut)}</Table.Td>
                      <Table.Td>{fmt(cf.removal, 4)}</Table.Td>
                      <Table.Td>{fmt(Math.max(cf.balanceError, cf.stageBalanceError), 2)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Wide>
            <Text size="xs" c="dimmed">
              {fmt(M)} g in total, {fmt(V)} L at {fmt(c0)} mg/L.  The balance error is
              |V c₀ − (V c_out + solute on the solid)| / (V c₀), over the whole arrangement and
              over each stage, recomputed from the stage states.
            </Text>
            <Text size="sm">
              <b>Best split of {fmt(M)} g between two stages:</b>{" "}
              {fmt(100 * staged.best.fraction, 3)} % in the first stage, leaving{" "}
              {fmt(staged.best.cOut)} mg/L ({fmt(staged.best.removal, 5)} % removed), against{" "}
              {fmt(staged.best.cEqual)} mg/L ({fmt(staged.best.removalEqual, 5)} %) for equal shares.{" "}
              {iso.model === "linear"
                ? `Linear isotherm: the optimum is equal shares, and c₂/c₀ = 1/(1 + a/2)² = ${fmt(1 / Math.pow(1 + aLin / 2, 2), 6)} with a = M K/V = ${fmt(aLin)}, against ${fmt(staged.best.cEqual / c0, 6)} from the stage solution.`
                : Math.abs(staged.best.fraction - 0.5) < 5e-3
                  ? "The optimum is within half a percent of equal shares: the isotherm is nearly linear over the concentrations of this charge."
                  : `The optimum is not equal shares: it lowers the outlet concentration by ${fmt(100 * (staged.best.cEqual - staged.best.cOut) / staged.best.cEqual, 3)} % of the equal-share value.`}
            </Text>
            <XYPlot ariaLabel="outlet concentration against the share of adsorbent in the first stage"
              xLabel="share of the adsorbent in stage 1" yLabel="c out vs equal shares, %"
              series={[
                { name: "two cross-current stages", color: CROSS,
                  line: staged.splitCurve.map(([f, c]): XY => [f, (100 * (c - staged.best.cEqual)) / staged.best.cEqual]) },
                { name: "best split", color: ANSWER,
                  points: [[staged.best.fraction, (100 * (staged.best.cOut - staged.best.cEqual)) / staged.best.cEqual]] },
                { name: "equal shares", color: INK, points: [[0.5, 0]] },
              ]} />
            <Text size="xs" c="dimmed">
              The outlet concentration of the second stage, as a percentage above or below the
              equal-share value: below zero the split removes more than equal shares.
            </Text>
          </Example>
  ) : null;

  const exCounter = ok && staged ? (
          <Example n={4} title="Countercurrent and cross-current stages at equal total mass" origin="page"
            originNote="cross-current by the single-stage bisection, countercurrent by bisection on the outlet concentration, both by this page; fresh adsorbent">
            <Wide>
              <Table fz="xs" striped withTableBorder style={{ minWidth: 520 }} styles={{ th: { whiteSpace: "nowrap" } }}>
                <Table.Thead><Table.Tr>
                  <Table.Th>stages N</Table.Th>
                  <Table.Th>cross-current, M/N each: c out, removal</Table.Th>
                  <Table.Th>countercurrent, M through all: c out, removal</Table.Th>
                  <Table.Th>largest balance error</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  {staged.cross.map((cf, k) => {
                    const cc = staged.counter[k]!;
                    return (
                      <Table.Tr key={k}>
                        <Table.Td>{k + 1}</Table.Td>
                        <Table.Td>{fmt(cf.cOut)} mg/L, {fmt(cf.removal, 4)} %</Table.Td>
                        <Table.Td>{cc.refused ? `refused: ${cc.refused}` : `${fmt(cc.cOut)} mg/L, ${fmt(cc.removal, 4)} %`}</Table.Td>
                        <Table.Td>{fmt(Math.max(cf.balanceError, cf.stageBalanceError, cc.balanceError, cc.stageBalanceError), 2)}</Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Wide>
            {iso.model === "linear" && Number.isFinite(staged.counter[1]!.cOut) && (
              <Text size="sm">
                Linear isotherm, two stages, a = M K/V = {fmt(aLin)}: countercurrent
                c₂/c₀ = 1/(1 + a + a²) = {fmt(1 / (1 + aLin + aLin * aLin), 6)}, against{" "}
                {fmt(staged.counter[1]!.cOut / c0, 6)} from the stage solution; cross-current
                1/(1 + a/2)² = {fmt(1 / Math.pow(1 + aLin / 2, 2), 6)}, against{" "}
                {fmt(staged.cross[1]!.cOut / c0, 6)}.
              </Text>
            )}
            <XYPlot ariaLabel="removal gained over one stage against number of stages, cross-current and countercurrent"
              xLabel="number of stages N" yLabel="removal gained over 1 stage, % points"
              series={[
                { name: "cross-current, equal shares", color: CROSS,
                  points: staged.cross.map((r, k): XY => [k + 1, r.removal - staged.cross[0]!.removal]),
                  line: staged.cross.map((r, k): XY => [k + 1, r.removal - staged.cross[0]!.removal]), dash: "2 3" },
                { name: "countercurrent", color: COUNTER,
                  points: staged.counter.map((r, k): XY => [k + 1, r.removal - staged.cross[0]!.removal]),
                  line: staged.counter.map((r, k): XY => [k + 1, r.removal - staged.cross[0]!.removal]), dash: "2 3" },
              ]} />
            <Text size="xs" c="dimmed">
              Drawn as the gain over one stage ({fmt(staged.cross[0]!.removal, 4)} % removed), so that a
              small gain is visible; the table gives the removals themselves.
            </Text>
          </Example>
  ) : null;

  const filmPanel = ok ? (
          <Example n={5} title="Time to a target concentration, film resistance only" origin={["page", "assumption"]}
            originNote="the film model by this page; the particle diameter, particle density, diffusivity, Sherwood number and target are set here">
            <Group gap="sm" align="flex-end" wrap="wrap">
              <NumberInput label="d, mm" value={dMm} onChange={setD} min={0} decimalScale={4} w={110} />
              <NumberInput label="ρ_p (particle), kg/m³" value={rhoP} onChange={setRho} min={0} w={170} />
              <NumberInput label="D_AB, 10⁻⁹ m²/s" value={DAB9} onChange={setDAB} min={0} decimalScale={4} w={150} />
              <NumberInput label="Sh" value={Sh} onChange={setSh} min={0} decimalScale={3} w={90} />
              <NumberInput label="target c, mg/L" value={cTargetS === "" ? cTargetDefault : cTargetS}
                onChange={setCTarget} min={0} decimalScale={6} w={140} />
            </Group>
            <Text size="xs" c="dimmed">
              ρ_p is the particle density (the mass of a particle over its own volume, pores
              included); with the diameter it converts the mass of adsorbent into external area.
              Sh = 2 is a sphere in a stagnant liquid, the lower bound; in a stirred tank Sh is
              tens to about a hundred for particles of this size (Limits and sources), so the
              times at Sh = 2 are more than ten times too long for a well-stirred tank and are
              upper bounds.  The default target is 95 % of the way from c₀ to the equilibrium of
              this dose, {fmt(cInfFresh)} mg/L.
            </Text>
            {!film && (
              <Alert color="red" variant="light" title="Refused">
                <Text size="sm">the diameter, density, diffusivity and Sherwood number must all be positive</Text>
              </Alert>
            )}
            {kin && (
              <>
                <Text size="sm">
                  k_L = {fmt(kin.coef.kL, 3)} m/s, a = {fmt(kin.coef.a, 3)} 1/m, k_L a = {fmt(kin.coef.kLa, 3)} 1/s.
                  {" "}{kin.traj.method === "closed form"
                    ? "Linear isotherm: the curve is the closed form c(t) = (c₀/β)[exp(−k_L a β t) + α]."
                    : `${MODEL_LABEL[iso.model]} isotherm: no closed form; the curve is a numerical integral of the ODE (fourth-order Runge-Kutta with step doubling, ${kin.traj.t.length - 1} accepted steps).`}
                </Text>
                {kin.tt.refused ? (
                  <Alert color="red" variant="light" title="Refused: this target is never reached">
                    <Text size="sm">{kin.tt.refused}</Text>
                  </Alert>
                ) : (
                  <Text size="sm">
                    Time to reach {fmt(cTarget)} mg/L: <b>{fmtTime(kin.tt.t)}</b> ({kin.tt.method}).
                  </Text>
                )}
                <XYPlot ariaLabel="bulk concentration against time"
                  xLabel="t, h" yLabel="c, mg/L"
                  series={[
                    { name: "c(t)", color: MODEL_COLOR[iso.model],
                      line: kin.traj.t.map((t, i): XY => [t / 3600, kin.traj.c[i]!]) },
                    { name: "single-stage equilibrium (fresh adsorbent)", color: INK, dash: "6 4",
                      line: [[0, kin.traj.cInf], [kin.tEnd / 3600, kin.traj.cInf]] as XY[] },
                    ...(kin.tt.refused ? [] : [{ name: "target reached", color: ANSWER, points: [[kin.tt.t / 3600, cTarget]] as XY[] }]),
                  ]} />
                <Wide>
                  <Table fz="xs" striped withTableBorder style={{ minWidth: 360 }}>
                    <Table.Thead><Table.Tr>
                      <Table.Th>d, mm</Table.Th><Table.Th>time to target</Table.Th><Table.Th>÷ time at the d set</Table.Th>
                    </Table.Tr></Table.Thead>
                    <Table.Tbody>
                      {kin.sizes.map((s) => (
                        <Table.Tr key={s.d_mm}>
                          <Table.Td>{fmt(s.d_mm, 3)}</Table.Td>
                          <Table.Td>{s.t.refused ? "—" : fmtTime(s.t.t)}</Table.Td>
                          <Table.Td>{s.t.refused || kin.tt.refused ? "—" : fmt(s.t.t / kin.tt.t, 4)}</Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Wide>
                <Text size="xs" c="dimmed">
                  With Sh fixed every time scales as d², for every isotherm, because d enters only
                  through k_L a.  This is the stagnant-liquid result.  In a stirred tank Sh itself
                  rises with d (Sh − 2 as d^0.83 for particles under 2 mm), k_L falls only as
                  d^−0.17, and the time rises nearer d^1.2 than d².
                </Text>
              </>
            )}
          </Example>
  ) : null;

  const biotPanel = kin ? (
          <Example n={6} title="Biot number and the resistance in series" origin={["page", "assumption"]}
            originNote="the Biot number and Glueckauf's series resistance by this page; the effective pore diffusivity is an assumption set here">
            <Group gap="sm" align="flex-end" wrap="wrap">
              <NumberInput label="D_e, effective pore diffusivity, 10⁻⁹ m²/s" value={De9} onChange={setDe} min={0}
                decimalScale={4} w={300} />
            </Group>
            {bi ? (
              <>
                <Text size="sm">
                  Bi = k_L R_p / D_e = {fmt(bi.Bi, 3)}, so the resistance inside the particle is about{" "}
                  <b>{fmt(bi.internalOverFilm, 3)} times</b> the film's (Bi/5, Glueckauf).  The film-only
                  times of Example 5 would be multiplied by about {fmt(1 + bi.internalOverFilm, 3)} if the
                  particle's resistance were added in series.  With Sh = {fmt(num(Sh), 3)}, Bi = (Sh/2)(D_AB/D_e)
                  = {fmt((num(Sh) / 2) * (num(DAB9) / num(De9)), 3)}: the same at every diameter while Sh is held fixed (in a stirred tank Sh grows with the diameter, and Bi with it).
                </Text>
                {bi.unreliable ? (
                  <Alert color="yellow" variant="light" title="The film-only model is unreliable here">
                    <Text size="sm">
                      Diffusion inside the particle adds more than 10 % to the film's resistance at
                      the Sherwood number set, and the film-only times omit it.  At Sh = 2 the film is
                      itself slower than in a stirred tank, which partly compensates the omission; at
                      the larger Sh of a stirred tank the film is faster and the particle controls
                      further.  For these particles the film-only times are too short.  The page
                      does not solve the diffusion inside the particle.
                    </Text>
                  </Alert>
                ) : (
                  <Text size="sm">
                    The internal resistance adds less than 10 % to the film's: the film-only model is a
                    fair description of these particles.
                  </Text>
                )}
              </>
            ) : (
              <Alert color="red" variant="light" title="Refused">
                <Text size="sm">the effective pore diffusivity must be positive</Text>
              </Alert>
            )}
          </Example>
  ) : null;

  // ---- Example 7: the solid-phase rate constant equivalent to the film model ----
  //  Defined for a linear isotherm only; with another isotherm in the controls
  //  the linear example isotherm is used, on the same tank and particles.
  const linIso: Isotherm = iso.model === "linear" ? iso : EXAMPLES.find((e) => e.iso.model === "linear")!.iso;
  const exLdf = kin && film ? (() => {
    const alpha = V / (M * linIso.params[0]!), beta = 1 + alpha;
    const k = alpha * kin.coef.kLa;
    const tHalf = Math.log(2) / (kin.coef.kLa * beta);
    return (
          <Example n={7} title="Solid-phase rate constant equivalent to the film model" origin={["page", "assumption"]}
            originNote="k_LDF = α k_L a with the film rate constant of Example 5, by this page; the tank and the particles are set in the controls and in Example 5">
            <Text size="sm">
              {iso.model === "linear"
                ? `Linear isotherm of the controls, K = ${fmt(linIso.params[0]!)} L/g.`
                : `The ${MODEL_LABEL[iso.model]} isotherm of the controls is not linear, and no single rate constant makes the two rate laws equal; the linear example isotherm, K = ${fmt(linIso.params[0]!)} L/g, is used here on the same tank and particles.`}
              {" "}α = V/(M K) = {fmt(alpha)}, k_L a = {fmt(kin.coef.kLa, 3)} 1/s, so
              k_LDF = α k_L a = <b>{fmt(k, 3)} 1/s</b>.  Both forms approach equilibrium as
              exp(−k_L a β t) with β = 1 + α = {fmt(beta)}: the distance to equilibrium halves
              every ln 2/(k_L a β) = {fmtTime(tHalf)}.
            </Text>
            <Text size="xs" c="dimmed">
              The engine&apos;s batch adsorber takes its rate constant from the case, per species;
              it does not compute it from a film coefficient.  The value above is the one that
              makes a solid-phase linear driving force reproduce this page&apos;s film model in a
              liquid tank with a linear isotherm.
            </Text>
          </Example>
    );
  })() : null;

  // ---- the chapter: one section per quantity or method, titled by it ---------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: BATCH_STEPS.find((st) => st.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The controls and the figure stand before their own text: the figure's top is on the first screen.
    { id: "operating-line", title: BATCH_STEPS[0]!.title,
      pieces: [bench(isoPanel), bench(stagePanel), { kind: "step", n: 1 }, bench(exStage)] },
    section("dose", 2, bench(dosePanel)),
    section("cross-current", 3, bench(exCross)),
    section("countercurrent", 4, bench(exCounter)),
    section("film", 5, bench(filmPanel)),
    section("intraparticle", 6, bench(biotPanel)),
    section("engine", 7, bench(exLdf)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Batch adsorption in a stirred tank",
    question: BATCH_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {ok && s1
            ? <>With the isotherm and the tank of the controls, {fmt(M)} g of adsorbent in{" "}
              {fmt(V)} L at {fmt(c0)} mg/L gives c = {fmt(s1.c)} mg/L and q = {fmt(s1.q)} mg/g at
              equilibrium, a removal of {fmt(removalPct(c0, s1.c), 4)} %.</>
            : <>The single-stage equilibrium appears here when the controls hold a valid
              isotherm and tank.</>}
        </Text>
        <OriginMark of="page" arithmetic="root of V (c₀ − c) + M (q₀ − q*(c)) = 0 by bisection" />
      </Group>
    ),
    steps: BATCH_STEPS, quiz: BATCH_QUIZ, limits: BATCH_LIMITS,
    blocks,
  };
  return <LessonDocument tool="batch-adsorption" doc={doc} />;
}
