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
  TitrationCurveTool -- the chapter "Titration and dosing" (tool id
  `titration-curve`; BACKLOG C629), handbook form.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every pH, dose, heat and
  refusal is a native run stored in titrationCurveTable.json: the curves from
  the bench (`speciate` on the trees of four shipped cases), the plant waters
  from the dosing unit and from mixers.  The hand routes of the examples (one
  activity coefficient, a charge balance, a ratio) are page arithmetic in
  titrationCurveFacts.ts, each shown line by line beside the run it meets.
  The two controls choose stored rows, never a value between two rows.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import {
  ACETIC_UNIT, C, C3, CHARGE, ERROR, ERRORS, HCL_UNIT, HEAT, HESS, IMPLIED_CP, INVERSE, KG_PER_MOLE, MIXED_UNIT, NAOH, NH3, PARKER, PERMIT, PUMP, REAGENTS, RECORDS, RISE_PER_MOLALITY, SHIPPED, STAGES, TARGET_KNOB, TRIM_I, UNIT, UNREACTED,
  WARM, WATERS, WINDOW_FROM_IONS, apparentPK, betaOfWater, betaPeakByHand, between, bufferByHand, dosed, doseFromCharge, equivalenceByHand, extra, f, g, gamma, ionized, landsAt, logGamma, lowest, peak, perMole, protonated, reagent,
  rx, sci, secondPlateauByHand, slopes, solved, solvedAt, stageReach, strongByHand, target, tenthByHand, unitWindow, water, weakAloneByHand, windowByHand, windowShare, type WaterId,
} from "./titrationCurveFacts.js";
import { ChargeFigure, ErrorFigure, HeatFigure, ProtonsFigure, ReagentFigure, SlopeFigure, StagesFigure, StrongLineFigure, ThreeCurvesFigure, WeakCurveFigure } from "./TitrationCurveFigures.js";
import { TITRATION_LIMITS, TITRATION_OPENING, TITRATION_QUIZ, TITRATION_STEPS, TITRATION_TITLE } from "./titrationCurveLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const ACETIC = "props/electrolyte/titrate01_acetic_to_pH", LADDERS = "props/electrolyte/inorganicLadders01_goldberg", CITRIC = "props/electrolyte/citricAcid01_speciation", CARBONATE = "props/electrolyte/bjerrum01_carbonate_pH";
const NEUTRAL = "steady/flowsheets/neutralisation01_hcl_naoh_heat", DOSER = "steady/flowsheets/doser01_acetic_ammonia_pH", DOSER2 = "steady/flowsheets/doser02_acetic_koh";
const runMark = (of: string, note: string): JSX.Element => <OriginMark of="engine" run={{ mode: "recorded", case: of, commit: "stored results" }} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} />;
const declared = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
const read = (note: string): JSX.Element => <OriginMark of="reference" note={note} />;
const DAVIES = "activity coefficient of an ion by the Davies formula at the ionic strength of the run";

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <Box>{marks}</Box>
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}

function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: string }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

const pct = (v: number, n = 2): string => `${g(100 * v, n)} %`;
const p4 = (v: number): string => v.toPrecision(4);
const moles = (v: number): string => (v < 10 ? f(v, 3) : g(v, 3));
const signed = (v: number, d: number): string => `${v > 0 ? "+" : ""}${f(v, d)}`;

// ---- section 1 ------------------------------------------------------------------------------------------

function WatersCard(): JSX.Element {
  const p6 = target("phosphoric", PERMIT.lo), p9 = target("phosphoric", PERMIT.hi);
  return (
    <Card id="waters" title="Example 1. Three waters side by side"
      marks={<>{runMark(LADDERS, "hydrochloric and phosphoric acid with caustic soda: `speciate`, the pH solved and the dose solved for a target")}{runMark(ACETIC, "acetic acid with caustic soda, the same two operations")}{declared(`a permit from pH ${PERMIT.lo} to pH ${PERMIT.hi}`)}</>}>
      <ThreeCurvesFigure />
      <Grid id="waters" head={["water", "acid, mol/kg", "protons for each mole", "pH before any base", `caustic soda to pH ${PERMIT.lo}, mol/kg`, "to pH 7", `to pH ${PERMIT.hi}`]}
        rows={WATERS.map((w) => [w.acid, g(w.moles, 4), w.id === "phosphoric" ? "3" : "1", f(INVERSE[w.id].pHBefore, 2), p4(target(w.id, PERMIT.lo).dose), p4(target(w.id, 7).dose), p4(target(w.id, PERMIT.hi).dose)])} />
      <Text size="sm">Each water holds {C} equivalents, and each takes {g(C, 2)} mol/kg of caustic soda in all.  Read the last three columns.  For the hydrochloric water the three doses are the same number to four digits: the whole permit lies inside the last digit.  For the acetic water they differ in the second digit.
        The phosphoric water is inside the permit from {g(p6.dose, 3)} to {g(p9.dose, 3)} mol/kg, a stretch of {pct(windowShare("phosphoric"), 2)} of the dose at pH {PERMIT.hi}.</Text>
    </Card>
  );
}

// ---- section 2 ------------------------------------------------------------------------------------------

function StrongCard(): JSX.Element {
  const run = solved("hcl", 0.09), h = strongByHand(C - 0.09, run.I), y = gamma(run.I), past = solved("hcl", 0.1001), at = solved("hcl", C), warm = WARM[WARM.length - 1]!;
  const rows = [0.09, 0.099, 0.0999, 0.09999].map((x) => { const r = solved("hcl", x), q = strongByHand(C - x, r.I); return [pct(x / C, 4), sci(C - x, 1), f(q.ideal, 3), f(q.active, 3), f(q.paired, 3), f(r.pH, 3)]; });
  return (
    <Card id="strong" title="Example 2. Nine tenths of a strong acid are gone"
      marks={<>{runMark(LADDERS, "hydrochloric acid 0.10 mol/kg with caustic soda added, pH solved")}{pageMark(`${DAVIES}; the ion pair from the constant of the record`)}</>}>
      <StrongLineFigure />
      <Text size="sm">With {g(0.09, 2)} mol/kg of caustic soda, {g(C - 0.09, 2)} mol/kg of acid is left.  If the pH were the logarithm of the molality it would be −log₁₀({g(C - 0.09, 2)}) = {f(h.ideal, 3)}.</Text>
      <Text size="sm">Now the salt.  The water holds ions for an ionic strength of {g(run.I, 3)} mol/kg.  The Davies formula gives log₁₀ γ = −0.51 × (√I/(1 + √I) − 0.3 I) = {f(logGamma(run.I), 4)}, so γ = {f(y, 4)}.  The pH is −log₁₀({f(y, 4)} × {g(C - 0.09, 2)}) = {f(h.active, 3)}.</Text>
      <Text size="sm">Last, the ion pair.  The record of the bench lets a hydrogen ion and a chloride ion join in a neutral pair, with a constant of 10^{f(RECORDS.logKpairHCl, 2)}.  In this water the pair holds {pct(h.share, 3)} of the acid left.  The free acid is {g(h.free, 4)} mol/kg and the pH is {f(h.paired, 3)}.  The run gives {f(run.pH, 3)}.</Text>
      <Grid id="strong" head={["part of the dose", "acid left, mol/kg", "logarithm alone", "with γ", "with γ and the pair", "run"]} rows={rows} />
      <Text size="sm">Each row has ten times less acid and one more unit of pH.  The equivalent dose itself gives pH {f(at.pH, 2)} on the bench.  One part in a thousand more gives {f(past.pH, 2)}: the last thousandth before the equivalence point and the first thousandth after it move the pH by {f(past.pH - solved("hcl", 0.0999).pH, 1)} units.
        And in warm water?  The insulated mixer of Example 8 that reaches {f(warm.rise + 25, 1)} °C is neutral at pH {f(warm.pH, 2)}.</Text>
    </Card>
  );
}

// ---- section 3 ------------------------------------------------------------------------------------------

function WeakCard(): JSX.Element {
  const a = weakAloneByHand(), half = solved("acetic", C / 2), nine = solved("acetic", 0.09), one = solved("acetic", 0.01), e = equivalenceByHand(), end = solved("acetic", C), t7 = target("acetic", 7), K = 10 ** -RECORDS.pKacetic;
  return (
    <Card id="weak" title="Example 3. Three points of the acetic curve, by hand"
      marks={<>{runMark(ACETIC, "acetic acid 0.10 mol/kg with caustic soda added: pH solved, and the dose solved for pH 7")}{pageMark(`${DAVIES}; the ratio of the two forms; the salt of a weak acid in water`)}</>}>
      <WeakCurveFigure />
      <Text size="sm"><b>The start.</b>  With every coefficient at one, the ionized part m obeys m² = K (C − m), and m ≈ √(K C) = √({sci(K, 3)} × {C}) = {sci(Math.sqrt(K * C), 3)} mol/kg: pH {f(a.ideal, 3)}.  At so small an ionic strength γ is {f(a.y, 4)}, the molality rises to {sci(a.m, 3)} mol/kg and the pH is −log₁₀({f(a.y, 4)} × {sci(a.m, 3)}) = {f(a.pH, 3)}.  The run gives {f(INVERSE.acetic.pHBefore, 3)}.</Text>
      <Text size="sm"><b>Half-way.</b>  With {g(C / 2, 2)} mol/kg of caustic soda the two forms are equal and the ratio is one.  The salt gives an ionic strength of {g(C / 2, 2)} mol/kg and log₁₀ γ = {f(logGamma(C / 2), 4)}.  So pH = pK′ = {f(RECORDS.pKacetic, 3)} − {f(-logGamma(C / 2), 4)} = {f(bufferByHand(C / 2), 3)}.  The run gives {f(half.pH, 3)}.
        At nine tenths of the dose the ratio is 9: {f(apparentPK(RECORDS.pKacetic, 0.09), 3)} + log₁₀ 9 = {f(bufferByHand(0.09), 3)}, and the run gives {f(nine.pH, 3)}.  From one tenth to nine tenths the pH of the runs moves from {f(one.pH, 2)} to {f(nine.pH, 2)}: {f(nine.pH - one.pH, 2)} units for eight tenths of the reagent.</Text>
      <Text size="sm"><b>The equivalence point.</b>  The water is now {C} mol/kg of sodium acetate.  The reaction {rx("acetate")} has for constant that of water over that of the acid, 10^({f(RECORDS.pKacetic, 3)} − {f(RECORDS.pKw25, 0)}) = {sci(e.Kb, 3)}.  Both ions carry one charge, so their coefficients cancel.  If y mol/kg of acetate react, y² = {sci(e.Kb, 3)} × {C} and y = {sci(e.oh, 3)} mol/kg of hydroxide.
        The pH is {f(RECORDS.pKw25, 0)} + log₁₀({f(gamma(C), 4)} × {sci(e.oh, 3)}) = {f(e.pH, 3)}.  The run gives {f(end.pH, 3)}.</Text>
      <Text size="sm"><b>Neutral is not equivalent.</b>  The dose that the engine solves for pH 7 is {g(t7.dose, 4)} mol/kg, {pct(t7.dose / C, 4)} of the equivalent dose.  The acetic water is inside the permit from {pct(target("acetic", PERMIT.lo).dose / C, 3)} of that dose on, and it reaches pH {PERMIT.hi} only {sci(target("acetic", PERMIT.hi).dose - C, 1)} mol/kg past it.</Text>
    </Card>
  );
}

// ---- section 4 ------------------------------------------------------------------------------------------

function ProtonsCard(): JSX.Element {
  const mid = solvedAt("phosphoric", 1.5), l1 = logGamma(mid.I), third = solvedAt("phosphoric", 3), rs = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5];
  const cell = (id: "phosphoric" | "citric", r: number): string => f(solvedAt(id, r).pH, 2);
  return (
    <Card id="protons" title="Example 4. The tread at pH 7"
      marks={<>{runMark(LADDERS, `phosphoric acid ${g(C3, 3)} mol/kg with caustic soda added, pH solved`)}{runMark(CITRIC, `citric acid ${g(C3, 3)} mol/kg, the same`)}{pageMark(`${DAVIES}, for charges one and two`)}</>}>
      <ProtonsFigure />
      <Text size="sm">One and a half moles of caustic soda for each mole of phosphoric acid: the first proton is gone and half of the second.  The two forms {"H₂PO₄⁻"} and {"HPO₄²⁻"} are equal, so the pH is the second pK as it shows in this water.  The two ions do not carry the same charge, and the Davies logarithm grows with the square of the charge: four times for the ion of charge two.
        At the ionic strength of the run, {g(mid.I, 3)} mol/kg, log₁₀ γ is {f(l1, 4)} for charge one and {f(4 * l1, 4)} for charge two.  pH = {f(RECORDS.pKphosphoric[1]!, 3)} + ({f(4 * l1, 4)}) − ({f(l1, 4)}) = {f(secondPlateauByHand(mid.I), 3)}.  The run gives {f(mid.pH, 3)}.</Text>
      <Grid id="protons" head={["caustic soda, mol for each mole", ...rs.map(String)]} rows={[["phosphoric acid, pH", ...rs.map((r) => cell("phosphoric", r))], ["citric acid, pH", ...rs.map((r) => cell("citric", r))]]} />
      <Text size="sm">Phosphoric acid jumps {f(solvedAt("phosphoric", 1.1).pH - solvedAt("phosphoric", 0.9).pH, 1)} units between 0.9 and 1.1 and {f(solvedAt("phosphoric", 2.1).pH - solvedAt("phosphoric", 1.9).pH, 1)} units between 1.9 and 2.1.  At three it stands at pH {f(third.pH, 2)}, still below its third pK of {f(RECORDS.pKphosphoric[2]!, 2)}: less than half of the last proton has left at the dose that should have taken all of it.
        Citric acid moves only from {f(solvedAt("citric", 0).pH, 2)} to {f(solvedAt("citric", 2.9).pH, 2)} over the first 2.9 moles and then jumps {f(solvedAt("citric", 3.1).pH - solvedAt("citric", 2.9).pH, 1)} units.</Text>
    </Card>
  );
}

// ---- section 5 ------------------------------------------------------------------------------------------

function SlopeCard(): JSX.Element {
  const [raw, setT] = useState<number>(TARGET_KNOB.def), pH = Math.min(TARGET_KNOB.max, Math.max(TARGET_KNOB.min, Math.round(raw * 10) / 10)), t7 = tenthByHand(), y = gamma(C);
  const hill = peak("acetic", 3, 7), hillP = peak("phosphoric", 5, 9), pKa = apparentPK(RECORDS.pKacetic, C), pK2 = secondPlateauByHand(target("phosphoric", 7).I), h7 = target("hcl", 7).tenth!;
  return (
    <Card id="slope" title="Example 5. What one tenth of a pH unit costs"
      marks={<>{runMark(LADDERS, "doses solved for targets 0.1 pH apart, hydrochloric and phosphoric water")}{runMark(ACETIC, "the same for the acetic water")}{pageMark(`differences of neighboring doses; ${DAVIES}; the ionized part of a weak acid at two pH`)}{declared(`a permit from pH ${PERMIT.lo} to pH ${PERMIT.hi}`)}</>}>
      <Box w={320} maw="100%"><KnobSlider knob={TARGET_KNOB} value={raw} used={pH} onChange={setT} showWhy /></Box>
      <SlopeFigure pH={pH} />
      <Grid id="slope" head={["water", `dose for pH ${f(pH, 1)}, mol/kg`, `from pH ${f(pH - 0.1, 1)} to ${f(pH, 1)}, mol/kg`, "buffer capacity, mol/kg for one pH unit"]}
        rows={WATERS.map((w) => { const r = target(w.id, pH); return [w.acid, p4(r.dose), sci(r.tenth!), sci(r.beta!)]; })} />
      <Text size="sm" data-reading="">At pH {f(pH, 1)} the last tenth of a unit costs {sci(target("hcl", pH).tenth!)} mol/kg on the hydrochloric water, {sci(target("acetic", pH).tenth!)} on the acetic water and {sci(target("phosphoric", pH).tenth!)} on the phosphoric water.</Text>
      <Text size="sm"><b>The floor of the valley, by hand.</b>  At pH 7 the water holds 10⁻⁷/γ mol/kg of free hydrogen ion and as much hydroxide, with γ = {f(y, 4)}.  The buffer capacity of water alone is 2.303 × 2 × 10⁻⁷/{f(y, 4)} = {sci(betaOfWater(7, C))} mol/kg for a unit.  The runs give {sci(lowest("hcl").beta!)} at pH {f(lowest("hcl").pH, 1)}, the lowest value of the whole curve.</Text>
      <Text size="sm"><b>The hill.</b>  A weak acid buffers most where half of it is ionized: 2.303 × {C}/4 = {g(betaPeakByHand(C), 3)} mol/kg for a unit.  The acetic runs reach {g(hill.beta!, 3)} at pH {f(hill.pH, 1)}.  The few percent more come from the salt, which grows with the dose and lowers γ on the way.  The phosphoric hill reaches {g(hillP.beta!, 3)} at pH {f(hillP.pH, 1)}, with a third of the moles.</Text>
      <Text size="sm"><b>From 6.9 to 7.0.</b>  Hydrochloric: the free base less the free acid goes from −({sci(10 ** -6.9, 3)} − {sci(10 ** -7.1, 3)})/γ to zero, {sci(t7.hcl)} mol/kg; the runs give {sci(h7)}.  Acetic: with pK′ = {f(pKa, 3)} the ionized part rises from {f(ionized(pKa, 6.9), 5)} to {f(ionized(pKa, 7), 5)}, times {C}: {sci(t7.acetic, 3)}; the runs give {sci(target("acetic", 7).tenth!, 3)}.
        Phosphoric: with a second pK′ of {f(pK2, 3)} the part rises from {f(ionized(pK2, 6.9), 3)} to {f(ionized(pK2, 7), 3)}, times {g(C3, 3)}: {sci(t7.phosphoric, 3)}; the runs give {sci(target("phosphoric", 7).tenth!, 3)}.  The three costs stand as 1 to {g(target("acetic", 7).tenth! / h7, 2)} to {g(target("phosphoric", 7).tenth! / h7, 2)}.</Text>
      <Text size="sm"><b>The price of a buffer.</b>  Between pH {PERMIT.lo} and pH {PERMIT.hi} the hydrochloric water takes {pct(windowShare("hcl"), 2)} of its dose, the acetic water {pct(windowShare("acetic"), 2)} and the phosphoric water {pct(windowShare("phosphoric"), 2)}.  The wide window that makes the phosphoric water easy is reagent bought and spent.</Text>
    </Card>
  );
}

// ---- section 6 ------------------------------------------------------------------------------------------

const WATER_CHOICES = WATERS.map((w) => ({ value: w.id, label: w.name }));
const ERROR_TEXT = (e: number): string => (e === 0 ? "exact" : `${e > 0 ? "+" : "−"}${g(100 * Math.abs(e), 2)} %`);

function ErrorCard(): JSX.Element {
  const [id, setId] = useState<WaterId>("hcl"), [err, setErr] = useState<string>(String(PUMP));
  const e = ERRORS.find((q) => String(q) === err) ?? PUMP, w = water(id), dose = ERROR[`${id}7`].dose, pH = landsAt(id, e), where = pH < PERMIT.lo ? "below the permit" : pH > PERMIT.hi ? "above the permit" : "inside the permit";
  const last = STAGES[2]!, feed = ERROR.feed;
  return (
    <Card id="dose-error" title="Example 6. A pump within one percent, and three tanks"
      marks={<>{runMark(LADDERS, "pH solved for the dose for pH 7 times 0.9 to 1.1, hydrochloric and phosphoric water; the stages; the acid 1 % low or high")}{runMark(ACETIC, "the same for the acetic water")}{declared(`a pump that repeats within ${f(100 * PUMP, 0)} %; a permit from pH ${PERMIT.lo} to pH ${PERMIT.hi}`)}{pageMark("a stage cannot cut the acid by more than one over its error")}</>}>
      <Box style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <Box><Text size="xs">water</Text><SegmentedControl size="xs" aria-label="acid water" value={id} data={WATER_CHOICES} onChange={(v) => setId(v as WaterId)} /></Box>
        <Box style={{ overflowX: "auto", maxWidth: "100%" }}><Text size="xs">error of the dose</Text><SegmentedControl size="xs" aria-label="error of the dose" value={String(e)} data={ERRORS.map((q) => ({ value: String(q), label: ERROR_TEXT(q) }))} onChange={setErr} /></Box>
      </Box>
      <ErrorFigure water={id} error={e} />
      <Text size="sm" data-reading="">The {w.name} water, aimed at pH 7 with a dose that is {e === 0 ? "exact" : `${g(100 * Math.abs(e), 2)} % too ${e > 0 ? "large" : "small"}`}, lands at pH {f(pH, 2)}: {where}.</Text>
      <ThreeCurvesFigure id="landing" mark={{ id, x: dose * (1 + e), pH, label: `pH ${f(pH, 2)}` }} caption={`The three curves again, with the landing point of the ${w.name} water for the chosen error.  Shaded: the permit.`} />
      <Grid id="dose-error" mark={w.acid} head={["water", ...ERRORS.map(ERROR_TEXT)]} rows={WATERS.map((q) => [q.acid, ...ERRORS.map((x) => f(landsAt(q.id, x), 2))])} />
      <Text size="sm">With {f(100 * PUMP, 0)} % the hydrochloric water lands at pH {f(landsAt("hcl", -PUMP), 2)} or {f(landsAt("hcl", PUMP), 2)}, the phosphoric water at {f(landsAt("phosphoric", -PUMP), 2)} or {f(landsAt("phosphoric", PUMP), 2)}.  The acetic water is safe on one side only: {f(landsAt("acetic", -PUMP), 2)} below, {f(landsAt("acetic", PUMP), 2)} above.
        Aimed at pH 5, on its hill, the same water lands between {f(ERROR.acetic5.pH[ERRORS.indexOf(-PUMP)]!, 2)} and {f(ERROR.acetic5.pH[ERRORS.indexOf(PUMP)]!, 2)}.</Text>
      <StagesFigure />
      <Grid id="stages" head={["stage", "part of the caustic soda", `lands with ${f(100 * PUMP, 0)} %`, "lands with 10 %"]}
        rows={STAGES.map((s) => [`pH ${f(s.from, 1)} to ${s.to}`, pct(s.share, s.share > 0.5 ? 4 : s.share > 0.005 ? 3 : 2), `${f(s.low1, 2)} to ${f(s.high1, 2)}`, `${f(s.low10, 2)} to ${f(s.high10, 2)}`])} />
      <Text size="sm">The rule by hand: a dose known within {f(100 * PUMP, 0)} % leaves at least a hundredth of what the stage removes, so one stage crosses at most log₁₀(1/{PUMP}) = {f(stageReach(PUMP), 0)} units.  The last stage handles {pct(last.share, 2)} of the reagent and lands between {f(last.low1, 2)} and {f(last.high1, 2)}, inside the permit.  The first stage does the coarse work with {pct(STAGES[0]!.share, 4)}.</Text>
      <Text size="sm">And the feed?  With the dose for pH 7 held and the acid of the feed 1 % lower or higher, the hydrochloric water lands at {f(feed.hcl.low, 2)} or {f(feed.hcl.high, 2)}, the acetic water at {f(feed.acetic.low, 2)} or {f(feed.acetic.high, 2)}, the phosphoric water at {f(feed.phosphoric.low, 2)} or {f(feed.phosphoric.high, 2)}.  A swing of the feed is a dose error with the other sign.</Text>
    </Card>
  );
}

// ---- section 7 ------------------------------------------------------------------------------------------

function ChargeCard(): JSX.Element {
  const ops = SHIPPED.titrate01, six = ops.to_pH6, back = ops.back_to_pH5, s6 = slopes("to_pH6"), sh = slopes("to_half"), s8 = slopes("to_pH8");
  const names: [keyof typeof ops, string, string][] = [["to_half", "acetic acid, caustic soda", f(CHARGE.lines.find((l) => l.id === "to_half")!.pH, 3)], ["to_pH6", "acetic acid, caustic soda", "6"], ["to_pH8", "acetic acid, caustic soda", "8"], ["back_to_pH5", "sodium acetate, acetic acid", "5"]];
  return (
    <Card id="charge" title="Example 7. One shipped case, line by line"
      marks={<>{runMark(ACETIC, "the case as shipped: four doses to a target pH; and the net charge at three given pH for eleven amounts of sodium")}{pageMark("sum of charge times molality over the species table of each run; slopes between neighbors; charge over equivalents")}</>}>
      <ChargeFigure />
      <Grid id="charge" head={["water, reagent", "target pH", "pH before", "charge before, eq/kg", "equivalents for each mole", "dose, mol/kg", "pH solved again less target"]}
        rows={names.map(([k, n, t]) => { const o = ops[k]; return [n, t, f(o.pHBefore, 3), f(o.chargeBefore, 5), f(o.eq, 4), g(o.dose, 4), sci(o.residual, 1)]; })} />
      <Text size="sm">Take the target of pH 6.  Held at pH 6 before any sodium, the acetic water would carry {f(six.chargeBefore, 5)} eq/kg: {pct(six.ion / (six.ion + six.acid), 3)} of the acid is acetate at that pH, and the acetate is still without a partner.  One mole of caustic soda supplies {f(six.eq, 4)} equivalents, so the dose is {f(-six.chargeBefore, 5)}/{f(six.eq, 4)} = {g(doseFromCharge(six), 4)} mol/kg.  The run prints {g(six.dose, 4)}.</Text>
      <Text size="sm">Why not exactly one equivalent?  The sodium is salt as well.  It lowers γ, and at the same pH a little more acid ionizes, which eats part of the charge just brought.  The slopes between neighboring points of the lower plot say the same: {f(Math.min(...s6), 4)} to {f(Math.max(...s6), 4)} at pH 6, {f(Math.min(...sh), 4)} to {f(Math.max(...sh), 4)} at the half-way pH, where the acid can still ionize a lot, and {f(Math.min(...s8), 4)} at pH 8, where it is all ionized already.</Text>
      <Text size="sm">The last row runs backward.  Sodium acetate at pH {f(back.pHBefore, 2)} is brought down to pH 5 with acetic acid, a weak reagent.  At pH 5 only {pct(-back.eq, 3)} of each mole added ionizes.  The water has {f(back.chargeBefore, 5)} eq/kg too much, and the dose is {f(back.chargeBefore, 5)}/{f(-back.eq, 4)} = {g(doseFromCharge(back), 4)} mol/kg, well above the charge to remove.</Text>
    </Card>
  );
}

// ---- section 8 ------------------------------------------------------------------------------------------

function HeatCard(): JSX.Element {
  const s = perMole(HEAT.strong), wa = perMole(HEAT.weakAcid), wb = perMole(HEAT.weakBase), last = WARM[WARM.length - 1]!, cool = HEAT.cooled[HEAT.cooled.length - 1]!, d1 = SHIPPED.doser01, d2 = SHIPPED.doser02, L = HEAT.listed;
  return (
    <Card id="heat" title="Example 8. Three heats from their steps"
      marks={<>{runMark(NEUTRAL, "the mixer as shipped, the same with acetic acid, and with 5 and 10 kmol/h of each feed, held at 25 °C and insulated")}{runMark(DOSER, "its unit replaced by a mixer: acetic acid with ammonia; and the case as shipped")}{runMark(DOSER2, "the case as shipped")}
        {read("heat of ionization of water: Parker (1965), p. 1, through the anchor of the shipped case")}{pageMark("duty over moles; sums of the listed reaction heats; warming over molality; duty over mass flow and warming")}</>}>
      <HeatFigure />
      <Text size="sm"><b>Strong with strong.</b>  The mixer receives 1 kmol/h of hydrochloric acid and 1 kmol/h of caustic soda, each in 1000 kmol/h of water, and is held at 25 °C.  Its duty is {f(HEAT.strong.Q, 2)} kW, which is {f(-HEAT.strong.Q, 2)} × 3600/1000 = {f(s, 2)} kJ for each mole.  The run lists {f(L.water, 2)} kJ/mol for the ionization of water.
        Parker's calorimetric value is {f(PARKER, 2)} kJ/mol: the run stands {f(100 * (s / PARKER - 1), 2)} % above it.</Text>
      <Text size="sm"><b>A weak acid.</b>  The run lists {f(L.aceticFormation, 2)} kJ/mol for the acetate ion taking its proton, so the acid gives {f(L.aceticFormation, 2)} kJ/mol away when it ionizes.  The sum is {f(L.water, 2)} + {f(L.aceticFormation, 2)} = {f(HESS.weakAcid, 2)}.  The mixer gives {f(wa, 2)}: more than the strong pair, by {f(wa - s, 2)} kJ/mol.</Text>
      <Text size="sm"><b>A weak base.</b>  The proton now goes to ammonia, worth {f(L.ammonium, 2)} kJ/mol in the list.  The sum is {f(L.ammonium, 2)} + {f(L.aceticFormation, 2)} = {f(HESS.weakBase, 2)}.  The mixer gives {f(wb, 2)}, a little less than the sum: at equal moles {pct(UNREACTED, 2)} of each partner stays a molecule, and the mixture stands at pH {f(HEAT.weakBase.pH, 2)}.
        Against the strong pair the weak base gives {f(s - wb, 1)} kJ/mol less.</Text>
      <Text size="sm"><b>The warming.</b>  Ten kmol/h of each feed make {g(last.molality, 4)} mol of salt in each kilogram of water.  Insulated, the mixture warms by {f(last.rise, 2)} K: {f(last.rise, 2)}/{g(last.molality, 4)} = {f(RISE_PER_MOLALITY, 1)} K for each mol/kg.  Held at 25 °C, the same mixer gives off {f(-cool.Q, 1)} kW, still {f(perMole(cool, cool.salt), 2)} kJ/mol.
        The two runs together imply a heat capacity: {f(-cool.Q, 1)} kW over {f(last.mass, 2)} kg/s and {f(last.rise, 2)} K is {f(IMPLIED_CP, 2)} kJ/(kg K), close to that of water.</Text>
      <Text size="sm">Two shipped dosing cases show the range.  A trim of {d1.acid} kmol/h of acetic acid with dilute ammonia warms the stream by {f(d1.tOut - 298.15, 2)} K.  A dose of 10 % potassium hydroxide into thirty times as much acid warms it by {f(d2.tOut - d2.tIn, 1)} K.</Text>
    </Card>
  );
}

// ---- section 9 ------------------------------------------------------------------------------------------

function WindowCard(): JSX.Element {
  const w = windowByHand(), u = UNIT.hcl, at7 = dosed(HCL_UNIT, 7), rel = (r: { dose: number }): string => { const d = 1000 * (r.dose - at7.dose); return Math.abs(d) < 5e-4 ? "0" : `${d > 0 ? "+" : "−"}${g(Math.abs(d), 4)}`; };
  const ts = [5, 6, 6.9, 7, 7.1, 8, 9, 10], a7 = dosed(ACETIC_UNIT, 7), m7 = dosed(MIXED_UNIT, 7), kg = (rows: readonly { pH: number; dose: number }[], ref: { dose: number }, t: number): string => { const r = rows.find((q) => q.pH === t); return r ? signed(r.dose - ref.dose, Math.abs(r.dose - ref.dose) < 10 ? 2 : 1) : "–"; };
  const trim = UNIT.strengths;
  return (
    <Card id="window" title="Example 9. The window of the opening question"
      marks={<>{runMark(NEUTRAL, "a dosing unit written into a copy of the case: caustic soda of 4 % by mass into 1 kmol/h of hydrochloric acid, of acetic acid, and of half of each, in 1000 kmol/h of water; and caustic soda of six strengths into a dilute acetic water")}
        {declared(`a permit from pH ${PERMIT.lo} to pH ${PERMIT.hi}`)}{pageMark(`free acid at pH ${PERMIT.lo} and free base at pH ${PERMIT.hi} in the water of the outlet; ${DAVIES}; the ionization constant of water moved to the outlet temperature with the listed heat`)}</>}>
      <Grid id="window" head={["target pH", ...ts.map(String)]}
        rows={[["hydrochloric acid: caustic solution less that for pH 7, g/h", ...ts.map((t) => rel(dosed(HCL_UNIT, t)))], ["acetic acid: the same, kg/h", ...ts.map((t) => kg(ACETIC_UNIT, a7, t))], ["half of each: the same, kg/h", ...ts.map((t) => kg(MIXED_UNIT, m7, t))]]} />
      <Text size="sm">The hydrochloric water takes {g(at7.dose, 4)} kg/h of caustic solution for pH 7.  The first row counts in grams from there.  Between pH {PERMIT.lo} and pH {PERMIT.hi} lie {f(1000 * unitWindow(HCL_UNIT), 0)} g/h, {pct(unitWindow(HCL_UNIT) / at7.dose, 2)} of the flow, and between 6.9 and 7.0 lie {f(1000 * (at7.dose - dosed(HCL_UNIT, 6.9).dose), 1)} g/h.
        The acetic water spans {f(unitWindow(ACETIC_UNIT), 1)} kg/h for the same permit, {f(unitWindow(ACETIC_UNIT) / unitWindow(HCL_UNIT), 0)} times more.  The water with half of each acid spans {f(unitWindow(MIXED_UNIT), 1)} kg/h: its acetic half does the buffering.</Text>
      <Text size="sm"><b>By hand.</b>  The outlet holds {g(u.waterOut / 1000, 4)} t/h of water with 1 kmol/h of salt: an ionic strength of {g(w.I, 3)} mol/kg and γ = {f(w.y, 3)}.  At pH {PERMIT.lo} the free acid still to be met is 10⁻⁶/{f(w.y, 3)} = {sci(w.acid, 3)} mol/kg.  At pH {PERMIT.hi} the free base is 10^({PERMIT.hi} − pKw)/γ, where pKw is the pK of water.
        The outlet is {f(at7.tOut - 298.15, 2)} K warmer than 25 °C, and with {f(HEAT.listed.water, 1)} kJ/mol the pK of water falls by {f(-w.shift, 3)} to {f(w.pKw, 3)}: the free base is {sci(w.base, 3)} mol/kg.  Together, ({sci(w.acid, 3)} + {sci(w.base, 3)}) × {f(u.waterOut, 0)} kg/h = {f(w.molPerHour, 3)} mol/h.
        One mole of caustic soda is {g(u.molarMassNaOH, 4)}/{UNIT.strength} g = {f(KG_PER_MOLE, 3)} kg of solution, so the window is {f(1000 * w.kgPerHour, 0)} g/h.  The unit gives {f(1000 * unitWindow(HCL_UNIT), 0)} g/h, and the free ions that its two outlets list give {f(WINDOW_FROM_IONS, 3)} mol/h.</Text>
      <Grid id="strength" head={["caustic soda in the solution, % by mass", ...trim.map((r) => g(100 * r.w, 2))]}
        rows={[["solution to pH 6, kg/h", ...trim.map((r) => g(r.dose, 4))], ["caustic soda, mol for each mole of acid", ...trim.map((r) => f(r.perMole, 5))]]} />
      <Text size="sm"><b>Strength.</b>  The table doses a water with {UNIT.trim.acid} kmol/h of acetic acid to pH 6.  A solution fifty times stronger needs a pump fifty times smaller, {g(trim[trim.length - 1]!.dose, 3)} against {g(trim[0]!.dose, 3)} kg/h.  The moles change by {pct(trim[trim.length - 1]!.perMole / trim[0]!.perMole - 1, 1)}.  The bench, where the reagent brings no water at all, gives {f(UNIT.benchPerMole, 5)}.</Text>
    </Card>
  );
}

function ReagentCard(): JSX.Element {
  const d = SHIPPED.doser01, ts = [6, 7, 8, 9, 10, 11], I9 = TRIM_I(9), n9 = dosed(NH3, 9), ca = REAGENTS.carbonate, co = REAGENTS.co2, hc = REAGENTS.hcl;
  return (
    <Card id="reagents" title="Example 10. The same water with a strong and a weak base"
      marks={<>{runMark(DOSER, "the case as shipped, and its target moved from pH 4 to pH 11; three runs that the unit stops")}{runMark(NEUTRAL, "a dosing unit with caustic soda of 0.5 % by mass on the same water")}{runMark(CARBONATE, "sodium carbonate into 0.01 mol/kg of hydrochloric acid; carbon dioxide and hydrochloric acid into 0.01 mol/kg of caustic soda; closed liquid")}
        {pageMark(`part of the ammonia that holds a proton, from the pK of the record and ${DAVIES}`)}</>}>
      <Text size="sm">The shipped case trims {d.acid} kmol/h of acetic acid in {g(d.feed / 1000, 3)} t/h of water to pH 6 with ammonia of 0.5 % by mass.  The unit reports in its own words:</Text>
      <Box component="pre" fz="xs" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0, maxWidth: "100%" }} data-block="">{d.block.join("\n")}</Box>
      <Text size="sm">The inlet stands at pH {f(d.pHIn, 2)}.  At pH 6 it lacks {f(d.eqPerHour, 2)} eq/h, each mole of ammonia supplies {f(d.eq, 4)}, and the dose is {f(d.dose, 1)} kg/h of solution.  That is {g(d.moles / d.acid, 3)} mole for each mole of acid: at pH 6 a part of the acetic acid is still a molecule.</Text>
      <ReagentFigure />
      <Grid id="reagents" head={["target pH", ...ts.map(String)]}
        rows={[["caustic soda, mol for each mole of acid", ...ts.map((t) => moles(dosed(NAOH, t).perMole))], ["ammonia, mol for each mole of acid", ...ts.map((t) => moles(dosed(NH3, t).perMole))], ["ammonia, equivalents for each mole", ...ts.map((t) => f(dosed(NH3, t).eq, 3))]]} />
      <Text size="sm">From pH 7 to pH 9 caustic soda needs {pct(extra(NAOH, 7, 9), 2)} more reagent and ammonia {pct(extra(NH3, 7, 9), 2)} more.  From 7 to 10 caustic soda needs {pct(extra(NAOH, 7, 10), 2)} more, and ammonia {f(dosed(NH3, 10).perMole, 1)} moles for each mole of acid.  For pH 11 the unit asks for {g(dosed(NH3, 11).dose / 1000, 3)} t/h of ammonia solution on a feed of {g(d.feed / 1000, 3)} t/h.</Text>
      <Text size="sm"><b>By hand, at pH 9.</b>  The pK of ammonium is {f(RECORDS.pKammonium, 3)} in the record.  The water holds about {g(I9, 2)} mol/kg of ions, so log₁₀ γ = {f(logGamma(I9), 3)}.  The part of the ammonia that holds a proton is 1/(1 + 10^(9 − {f(RECORDS.pKammonium, 3)} − {f(-logGamma(I9), 3)})) = {f(protonated(9, I9), 3)}.  The unit prints {f(n9.eq, 3)} equivalents for each mole.</Text>
      <Grid id="weak-reagents" head={["target pH", "sodium carbonate into acid, mol for each mole of acid", "equivalents for each mole", "carbon dioxide into caustic soda, mol for each mole of base", "equivalents for each mole", "hydrochloric acid into caustic soda, mol for each mole"]}
        rows={[5, 6, 7, 8.3, 9, 10].map((t) => { const a = reagent(ca, t), b = reagent(co, t), h = hc.find((r) => r.pH === t); return [String(t), f(a.perMole, 3), f(a.eq, 2), g(b.perMole, 4), f(-b.eq, 2), h ? f(h.perMole, 4) : "–"]; })} />
      <Text size="sm">Sodium carbonate takes {f(reagent(ca, 5).eq, 2)} protons for each mole at pH 5 and {f(reagent(ca, 8.3).eq, 2)} at pH 8.3, where it stops at bicarbonate.  Carbon dioxide into a caustic water of pH {f(REAGENTS.baseBefore, 2)} keeps the outlet between pH {PERMIT.hi} and pH {PERMIT.lo} for any dose from {f(reagent(co, PERMIT.hi).perMole, 2)} to {f(reagent(co, PERMIT.lo).perMole, 2)} moles for each mole of base.
        Hydrochloric acid does it only from {f(reagent(hc, PERMIT.hi).perMole, 4)} to {f(reagent(hc, PERMIT.lo).perMole, 4)}.  The second reaction of each gas or salt is the reserve: {rx("gas2")} at high pH, {rx("gas1")} near the permit.</Text>
      <Text size="sm">The unit stops when it is asked for what the reagent cannot do.  Three runs, in its words:</Text>
      {UNIT.stopped.map((r) => <Text key={`${r.pH}-${r.bound}`} size="xs" data-stopped={r.pH} style={{ overflowWrap: "anywhere" }}>Target pH {r.pH}, limit {r.bound} kg for each kg of inlet: “{r.words}”</Text>)}
    </Card>
  );
}

// ---- the problems ----------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const t5 = target("acetic", 5), pk5 = apparentPK(RECORDS.pKacetic, t5.I), a5 = ionized(pk5, 5), hi5 = ERROR.acetic5.pH[ERRORS.indexOf(0.1)]!;
  const p7 = target("phosphoric", 7), last = STAGES[2]!, co = REAGENTS.co2, hc = REAGENTS.hcl, start = INVERSE.hcl.pHBefore;
  const list: { id: string; q: string; a: React.ReactNode }[] = [
    { id: "p1", q: `The acetic water (${C} mol/kg) is to be brought to pH 5.0.  The pK of the record is ${f(RECORDS.pKacetic, 3)}, and at that dose the ionic strength is about ${g(t5.I, 2)} mol/kg.  Estimate the dose by hand.  Then find, in the table of Example 6, the pH if the pump delivers 10 % too much.`,
      a: <>At an ionic strength of {g(t5.I, 2)} mol/kg, log₁₀ γ = {f(logGamma(t5.I), 4)} and pK′ = {f(pk5, 3)}.  The ionized part at pH 5 is 1/(1 + 10^({f(pk5, 3)} − 5)) = {f(a5, 3)}, so the dose is {f(a5, 3)} × {C} = {g(a5 * C, 3)} mol/kg.  The engine solves {g(t5.dose, 4)}.  With 10 % too much the water lands at pH {f(hi5, 2)}: on its hill, the acetic water forgives.</> },
    { id: "p2", q: `The permit is pH ${PERMIT.lo} to pH ${PERMIT.hi}.  For each of the three waters, how wide is the window of dose as a part of the dose at pH ${PERMIT.hi}?  Which water needs no stages with a pump that repeats within ${f(100 * PUMP, 0)} %, and what does that comfort cost?`,
      a: <>From the doses of Example 1: hydrochloric ({sci(between("hcl", 6, 9))} mol/kg) {pct(windowShare("hcl"), 2)}, acetic ({g(between("acetic", 6, 9), 3)}) {pct(windowShare("acetic"), 2)}, phosphoric ({g(between("phosphoric", 6, 9), 3)}) {pct(windowShare("phosphoric"), 2)}.  Only the phosphoric window is wider than the pump's {f(100 * PUMP, 0)} % on both sides of the target: aimed at 7 it lands between {f(landsAt("phosphoric", -PUMP), 2)} and {f(landsAt("phosphoric", PUMP), 2)}.
        The cost is reagent.  Its dose for pH 7 is {g(p7.dose, 3)} mol/kg, where the first proton alone would need {g(C3, 3)}: the second proton is half neutralized for nothing but the buffer.</> },
    { id: "p3", q: `The pumps of a plant repeat only within 10 %.  Where does the last of the three stages of Example 6 land?  How many stages does the rule ask for, from pH ${f(start, 1)} to 7?  Why does the first stage need the largest tank?`,
      a: <>With 10 % the last stage lands between {f(last.low10, 2)} and {f(last.high10, 2)}: its low end touches the edge of the permit.  The rule allows log₁₀(1/0.1) = {f(stageReach(0.1), 0)} unit for each stage, so the {f(7 - start, 1)} units from {f(start, 1)} to 7 ask for six stages, or for better pumps.
        The first stage takes {pct(STAGES[0]!.share, 4)} of the reagent and meets the feed as it comes.  A swing of the acid by 1 % is, for that stage, a dose error of 1 %, and only a volume that averages the feed can remove it.</> },
    { id: "p4", q: `A caustic water (${REAGENTS.molality} mol/kg of sodium hydroxide, pH ${f(REAGENTS.baseBefore, 2)}) must leave between pH ${PERMIT.lo} and pH ${PERMIT.hi}.  From the table of Example 10, give the range of dose for hydrochloric acid and for carbon dioxide.  Why does carbon dioxide need about one mole for each mole of base at pH 8.3, and not one half?`,
      a: <>Hydrochloric acid: from {f(reagent(hc, PERMIT.hi).perMole, 4)} to {f(reagent(hc, PERMIT.lo).perMole, 4)} moles for each mole of base, a range of {pct(reagent(hc, PERMIT.lo).perMole / reagent(hc, PERMIT.hi).perMole - 1, 2)}.  Carbon dioxide: from {f(reagent(co, PERMIT.hi).perMole, 3)} to {f(reagent(co, PERMIT.lo).perMole, 3)}, a factor of {f(reagent(co, PERMIT.lo).perMole / reagent(co, PERMIT.hi).perMole, 1)}.
        At pH 8.3 the dose is {f(reagent(co, 8.3).perMole, 3)}.  Half a mole would make sodium carbonate, {rx("gas2")}, and a carbonate solution is strongly basic: in the table {f(reagent(co, 10).perMole, 2)} mole brings the water only to pH 10.  At pH 8.3 the sodium is held by bicarbonate, {rx("gas1")}, one mole of gas for each mole of base.
        The runs keep the gas dissolved.  An open tank would lose part of it, and the pH would drift up again.</> },
  ];
  return (
    <Card id="problems" title="Four problems, each with its solution" marks={<>{runMark(ACETIC, "doses and landing points of the acetic water")}{runMark(LADDERS, "those of the hydrochloric and the phosphoric water; the stages")}{runMark(CARBONATE, "carbon dioxide and hydrochloric acid into dilute caustic soda")}{declared(`pumps within ${f(100 * PUMP, 0)} % or 10 %; a permit from pH ${PERMIT.lo} to pH ${PERMIT.hi}`)}{pageMark("each solution shows its working")}</>}>
      {list.map((p, i) => (
        <Box key={p.id} data-problem={p.id}>
          <Text size="sm"><b>{i + 1}.</b> {p.q}</Text>
          <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary><Text size="sm" mt={4}>{p.a}</Text></details>
        </Box>
      ))}
    </Card>
  );
}

// ---- the chapter ------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: TITRATION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function TitrationCurveTool(): JSX.Element {
  const at7 = dosed(HCL_UNIT, 7);
  const doc: LessonDoc = {
    form: "handbook",
    title: TITRATION_TITLE,
    question: TITRATION_OPENING,
    openingNumber: (
      <Text component="div" size="sm" data-opening-number="">
        On the dosing unit of the engine, pH {PERMIT.lo} and pH {PERMIT.hi} lie {f(1000 * unitWindow(HCL_UNIT), 0)} g/h apart on a flow of {g(at7.dose, 4)} kg/h of caustic solution: {pct(unitWindow(HCL_UNIT) / at7.dose, 2)}.  From pH 6.9 to pH 7.0 the flow changes by {f(1000 * (at7.dose - dosed(HCL_UNIT, 6.9).dose), 1)} g/h.
        With acetic acid in place of hydrochloric acid the same permit spans {f(unitWindow(ACETIC_UNIT), 1)} kg/h, {f(unitWindow(ACETIC_UNIT) / unitWindow(HCL_UNIT), 0)} times more. {runMark(NEUTRAL, "a dosing unit written into a copy of the case, caustic soda of 4 % by mass")}{declared(`a permit from pH ${PERMIT.lo} to pH ${PERMIT.hi}`)}{pageMark("differences of solved flows")}
      </Text>
    ),
    steps: TITRATION_STEPS, quiz: TITRATION_QUIZ, limits: TITRATION_LIMITS, predictions: [],
    blocks: [
      section("waters", 1, bench(<WatersCard />)),
      section("strong", 2, bench(<StrongCard />)),
      section("weak", 3, bench(<WeakCard />)),
      section("protons", 4, bench(<ProtonsCard />)),
      section("slope", 5, bench(<SlopeCard />)),
      section("dose-error", 6, bench(<ErrorCard />)),
      section("inverse", 7, bench(<ChargeCard />)),
      section("heat", 8, bench(<HeatCard />)),
      section("doser", 9, bench(<WindowCard />), bench(<ReagentCard />)),
      { id: "worked-problems", title: "Worked problems", pieces: [bench(<Problems />)] },
    ],
  };
  return <LessonDocument tool="titration-curve" doc={doc} />;
}

export default TitrationCurveTool;
