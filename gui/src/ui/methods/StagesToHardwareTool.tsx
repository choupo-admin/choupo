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
  StagesToHardwareTool -- the chapter "How a column is designed: from ideal
  stages to hardware" (tool id `stages-to-hardware`; BACKLOG C755, slice A1:
  steps 1-7), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: follow one column through the decisions that
  turn an equilibrium model into equipment, and see which numbers each
  decision asks for.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Rows marked "golden" are
  the `expected` rows of a shipped case (stagesToHardwareTable.json, written
  by bin/curate/c755_stages_table.py); rows marked "live" are runs in this
  browser (the isomerisation loop and three copies of the splitter); the
  page's own arithmetic is a difference of two engine numbers and is marked.
\*---------------------------------------------------------------------------*/

import { Box, Group, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun, useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { refusalOf } from "./caseAssembly.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { STAGES_LIMITS, STAGES_OPENING, STAGES_STEPS } from "./stagesToHardwareLesson.js";
import { BedSlicesFigure, DiameterFigure } from "./StagesToHardwareFigures.js";
import { STAGES_QUIZ } from "./stagesToHardwareQuiz.js";
import {
  CASE_NAMES, LOOP_WITNESS, SPLITTER_WITNESS, caseText, deviceRows, diameterMargin, efficiencySpread, fastReaction, golden,
  loopFacts, packedPair, purityChange, splitterCopy, splitterRun, type CopyKind, type LoopFacts, type SplitterRun,
} from "./stagesToHardwareFacts.js";
import { ABSORBER_ROWS, COLUMN_TYPE_ROWS, type HeuristicRow } from "./stagesToHardwareHeuristics.js";

//  the chapter's own Theory Guide section.
export const STAGES_THEORY_LABEL = "sec:stages-to-hardware";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly never[] = [];

const GOLDEN = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "golden master" });
const live = (c: string, busy: boolean, key: string): EngineRun => ({ mode: "live", case: c, busy, runKey: key });

/** Who computed a row, in the reader's words; `data-number-of` keeps the kind. */
const BY_WORDS: Readonly<Record<string, string>> = { engine: "Choupo", golden: "Choupo", live: "Choupo, now", page: "this page" };

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{BY_WORDS[by] ?? by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>computed by</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, marks, children }: {
  id: string; title: string; marks: React.ReactNode; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {marks}
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}
const PRE = { whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0 } as const;
const Case = ({ id, text }: { id: string; text: string }): JSX.Element => (
  <Text size="xs" ff="monospace" component="pre" style={PRE} data-case-text={id}>{text}</Text>
);
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note={"worked out on this page from two computed numbers"} />;

const goldenMark = (c: string): JSX.Element => <OriginMark of="engine" run={GOLDEN(c)} />;

// ---- the live copies of the splitter ---------------------------------------------------------

interface Copies { ideal: SplitterRun | null; declared: SplitterRun | null; bothRefusal: string | null; busy: boolean }

function useCopies(enabled: boolean): Copies {
  const raw = enabled ? tutorialByName(SPLITTER_WITNESS)?.files.rawFiles ?? null : null;
  const run = (kind: CopyKind): ReturnType<typeof useCaseFilesRun> => useCaseFilesRun(
    raw ? () => filesToCaseFiles(SPLITTER_WITNESS, splitterCopy(raw, kind)) : null,
    `copy:${kind}`, "choupoSolve", kind === "both" ? { failure: "a declared and a computed efficiency together are rejected" } : undefined);
  const ideal = run("ideal"), declared = run("declared"), both = run("both");
  return {
    ideal: splitterRun(ideal.result), declared: splitterRun(declared.result),
    bothRefusal: refusalOf(both.log), busy: ideal.busy || declared.busy || both.busy,
  };
}

// ---- the cards ------------------------------------------------------------------------------

function LoopCard({ f, busy }: { f: LoopFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="loop" title="Example 1. One reactor, one column and a recycle (live run)"
      marks={<OriginMark of="engine" run={live(LOOP_WITNESS, busy, `loop:${f?.tearIterations.length ?? "-"}`)}
        note={"the units, the recycle iterations and the column report, from the log of the run"} />}>
      <Row what="units, in the order of the first pass" value={f ? f.order.join(" → ") : "—"} unit="" by="engine" />
      {(f ? Object.entries(f.solves) : []).map(([u, n]) => (
        <Row key={u} what={`solves of ${u}`} value={String(n)} unit="" by="engine" />
      ))}
      <Row what={"iterations on the recycle stream"} value={f ? String(f.tearIterations.length) : "—"} unit="" by="engine" />
      {(f?.tearIterations ?? []).map((t) => (
        <Row key={t.iter} what={`residual of the tear at iteration ${t.iter}`} value={g3(t.residual)} unit="relative" by="engine" />
      ))}
      <Row what={"did the loop converge"} value={f?.tearVerdict ?? "—"} unit="" by="engine" />
      <Row what="column, first solve: converged" value={f?.columnConverged ?? "—"} unit="" by="engine" />
      <Row what="column, first solve: its own outer iterations" value={f?.columnOuterIterations === null || !f ? "—" : String(f.columnOuterIterations)} unit="" by="engine" />
      <Row what="column, first solve: stage balance residual" value={f?.columnStageBalance ?? "—"} unit="of the feed" by="engine" />
    </Frame>
  );
}

function StageModelCard({ c }: { c: Copies }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="stage-model">
      <Title order={5}>Example 2. What the stage model of the splitter is given</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.splitter)} note={"lines of the case file, with its stored results"} />
      <Case id="stage-model" text={caseText("splitter", "stageModelText")} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="ideal-copy">{HEAD}<Table.Tbody>
          <Row what={"stages of the original column, feed stage"} value={`${g3(golden("splitter", "nStages"))}, ${g3(golden("splitter", "feedStage"))}`} unit="" by="golden" />
          <Row what="the copy with no efficiency and no hydraulics block: purity of the light key in the distillate" value={g4(c.ideal?.xD)} unit="mole fraction" by="live" />
          <Row what="the same copy: reboiler duty" value={g4(c.ideal?.QReb)} unit="kW" by="live" />
          <Row what="the same copy: converged" value={c.ideal?.converged === null || !c.ideal ? "—" : c.ideal.converged ? "yes" : "no"} unit="" by="live" />
        </Table.Tbody></Table>
      </Box>
      <OriginMark of="engine" run={live(SPLITTER_WITNESS, c.busy, "copy:ideal")} note={"the original case with the two hardware blocks removed"} />
    </Box>
  );
}

function CountCard({ c }: { c: Copies }): JSX.Element {
  return (
    <Frame id="count" title="Example 3. The estimate and the stage-by-stage column"
      marks={<OriginMark of="engine" run={GOLDEN(CASE_NAMES.shortcut)} note={"results of the shortcut case and of the splitter case"} />}>
      <Row what="minimum number of stages, shortcut" value={g4(golden("shortcut", "N_min"))} unit="" by="golden" />
      <Row what="minimum reflux ratio, shortcut" value={g4(golden("shortcut", "R_min"))} unit="" by="golden" />
      <Row what="theoretical stages at the operating reflux, shortcut" value={g4(golden("shortcut", "N_theoretical"))} unit="" by="golden" />
      <Row what="feed stage, shortcut" value={g4(golden("shortcut", "feed_stage"))} unit="" by="golden" />
      <Row what="reflux ratio of the shortcut and of the splitter" value={g4(golden("shortcut", "R"))} unit="" by="golden" />
      <Row what="stages of the splitter, with the reboiler" value={g4(golden("splitter", "nStages"))} unit="" by="golden" />
      <Row what="purity of the light key the shortcut was given" value={g4(golden("shortcut", "x_D_LK"))} unit="mole fraction" by="golden" />
      <Row what="purity of the splitter with its computed efficiencies" value={g4(golden("splitter", "x_D_LK"))} unit="mole fraction" by="golden" />
      <Row what="purity of the splitter at ideal stages (copy)" value={g4(c.ideal?.xD)} unit="mole fraction" by="live" />
    </Frame>
  );
}

function DiameterCard(): JSX.Element {
  return (
    <Frame id="diameter" title="Example 4. The diameter, rated and designed"
      marks={<><OriginMark of="engine" run={GOLDEN(CASE_NAMES.splitter)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.design)} />
        {pageMark("the built diameter less the larger of the two required diameters")}</>}>
      <Row what="splitter: diameter declared (built)" value={g4(golden("splitter", "diameter"))} unit="m" by="golden" />
      <Row what={"splitter: is the diameter designed"} value={golden("splitter", "diameterDesigned") === 1 ? "yes" : "no, given"} unit="" by="golden" />
      <Row what="splitter: diameter the rectifying section would need" value={g4(golden("splitter", "diameter_rectifying"))} unit="m" by="golden" />
      <Row what="splitter: diameter the stripping section would need" value={g4(golden("splitter", "diameter_stripping"))} unit="m" by="golden" />
      <Row what="splitter: approach to flooding of the busiest stage" value={g4(golden("splitter", "floodApproach_max"))} unit="" by="golden" />
      <Row what="splitter: margin of diameter" value={g3(diameterMargin())} unit="m" by="page" />
      <Row what={"ethanol column: is the diameter designed"} value={golden("design", "diameterDesigned") === 1 ? "yes" : "no, given"} unit="" by="golden" />
      <Row what="ethanol column: diameter" value={g4(golden("design", "diameter"))} unit="m" by="golden" />
      <Row what="ethanol column: approach to flooding of the busiest stage" value={g4(golden("design", "floodApproach_max"))} unit="" by="golden" />
    </Frame>
  );
}

function EfficiencyCard({ c }: { c: Copies }): JSX.Element {
  const xC = golden("splitter", "x_D_LK");
  return (
    <Box p="xs" style={CARD} data-card="efficiency">
      <Title order={5}>Example 5. One efficiency, or one for every tray</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.splitter)} note={"computed efficiencies and purity, from the stored results of the case"} />
      <OriginMark of="engine" run={live(SPLITTER_WITNESS, c.busy, "copy:declared")} note="the declared and the doubly declared copies are run in this browser" />
      {pageMark("a difference of two purities; the largest less the smallest efficiency")}
      <Case id="efficiency-block" text={caseText("splitter", "efficiencyText")} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="efficiency">{HEAD}<Table.Tbody>
          <Row what="computed efficiency, smallest over the trays" value={g4(golden("splitter", "E_MV_min"))} unit="" by="golden" />
          <Row what="computed efficiency, mean" value={g4(golden("splitter", "E_MV_mean"))} unit="" by="golden" />
          <Row what="computed efficiency, largest" value={g4(golden("splitter", "E_MV_max"))} unit="" by="golden" />
          <Row what="spread of the computed efficiencies" value={g3(efficiencySpread())} unit="" by="page" />
          <Row what="passes of the outer loop" value={g4(golden("splitter", "efficiencyPasses"))} unit="" by="golden" />
          <Row what="purity, computed efficiencies" value={g4(xC)} unit="mole fraction" by="golden" />
          <Row what="purity, one declared efficiency equal to the mean (copy)" value={g4(c.declared?.xD)} unit="mole fraction" by="live" />
          <Row what="purity, ideal stages (copy)" value={g4(c.ideal?.xD)} unit="mole fraction" by="live" />
          <Row what="declared less computed" value={g3(purityChange(c.declared?.xD ?? null, xC))} unit="mole fraction" by="page" />
        </Table.Tbody></Table>
      </Box>
      <Text size="xs" mt="xs">The answer of Choupo to a copy that gives an efficiency and also asks for it to be computed:</Text>
      <Text size="xs" ff="monospace" data-stop-text="" style={PRE}>
        {c.bothRefusal ?? (c.busy ? "running the copy" : "the run reported no error")}
      </Text>
    </Box>
  );
}

function PackingCard(): JSX.Element {
  const hogN = golden("absorber", "H_OG_CO2_m") * golden("absorber", "N_OG_CO2");
  return (
    <Box p="xs" style={CARD} data-card="packing">
      <Title order={5}>Example 6. What a bed is given, and what it returns</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.bed)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.absorber)} />
      {pageMark("the height of a transfer unit times the number of transfer units")}
      <Case id="bed-block" text={caseText("bed", "packingText")} />
      <Case id="absorber-block" text={caseText("absorber", "packingText")} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="packing">{HEAD}<Table.Tbody>
          <Row what="bed of the column: HETP" value={g4(golden("bed", "HETP"))} unit="m" by="golden" />
          <Row what="bed of the column: theoretical stages" value={g4(golden("bed", "theoreticalStages_bed"))} unit="" by="golden" />
          <Row what="bed of the column: vapor velocity over its flooding value, largest" value={g4(golden("bed", "uV_over_uVFl_max"))} unit="" by="golden" />
          <Row what="bed of the column: pressure drop per meter" value={g4(golden("bed", "dP_bed_mbar_per_m"))} unit="mbar/m" by="golden" />
          <Row what="absorber: height" value={g4(golden("absorber", "height_m"))} unit="m" by="golden" />
          <Row what="absorber: height of a transfer unit" value={g4(golden("absorber", "H_OG_CO2_m"))} unit="m" by="golden" />
          <Row what="absorber: transfer units" value={g4(golden("absorber", "N_OG_CO2"))} unit="" by="golden" />
          <Row what="absorber: transfer units times their height" value={g4(hogN)} unit="m" by="page" />
          <Row what="absorber: recovery of the solute" value={g4(golden("absorber", "recovery_CO2"))} unit="" by="golden" />
          <Row what="absorber: approach to flooding" value={g4(golden("absorber", "floodFraction_max"))} unit="" by="golden" />
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function SpecCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="spec">
      <Title order={5}>Example 7. The driver of the ethanol and water column, and its answer</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.design)} note={"the settings of the case's design specification, with its results"} />
      <Case id="spec-block" text={caseText("design", "specText")} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="spec">{HEAD}<Table.Tbody>
          <Row what="reflux ratio that meets both targets" value={g4(golden("design", "R"))} unit="" by="golden" />
          <Row what="distillate rate that meets both targets" value={g4(golden("design", "D"))} unit="kmol/s" by="golden" />
          <Row what="purity of the light key in the distillate" value={g4(golden("design", "x_D_LK"))} unit="mole fraction" by="golden" />
          <Row what="purity of the heavy key in the bottoms" value={g4(golden("design", "x_B_HK"))} unit="mole fraction" by="golden" />
          <Row what="stages, feed stage" value={`${g3(golden("design", "nStages"))}, ${g3(golden("design", "feedStage"))}`} unit="" by="golden" />
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function DeviceCard(): JSX.Element {
  const rows = deviceRows();
  return (
    <Box p="xs" style={CARD} data-card="device">
      <Title order={5}>Example 8. Pressure drop per theoretical stage on three devices</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.tray)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.bed)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.structured)} />
      {pageMark("pressure drop per stage: the product or the quotient of two numbers of one run")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="device">{HEAD}<Table.Tbody>
          {rows.map((r) => <Row key={r.id} what={`${r.label}: pressure drop per theoretical stage`} value={g4(r.dPperStage_mbar)} unit="mbar" by="page" />)}
          {rows.map((r) => <Row key={r.id + "n"} what={`${r.label}: theoretical stages`} value={g4(r.stages)} unit="" by="golden" />)}
          <Row what="trays: approach to flooding, largest" value={g4(golden("tray", "floodApproach_max"))} unit="" by="golden" />
          <Row what="structured packing: pressure drop over its flood value, largest" value={g4(golden("structured", "dP_over_dPflood_max"))} unit="" by="golden" />
          <Row what="random packing: liquid load, mean" value={g4(golden("bed", "uL_mean_m3_m2h"))} unit="m3/(m2 h)" by="golden" />
          <Row what="structured packing: liquid load, mean" value={g4(golden("structured", "uL_mean_m3_m2h"))} unit="m3/(m2 h)" by="golden" />
          <Row what="random packing: holdup, mean" value={g4(golden("bed", "holdup_mean"))} unit="" by="golden" />
          <Row what="structured packing: holdup, mean" value={g4(golden("structured", "holdup_mean"))} unit="" by="golden" />
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function ReactionCard(): JSX.Element {
  const f = fastReaction();
  return (
    <Box p="xs" style={CARD} data-card="reaction">
      <Title order={5}>Example 9. Film reaction and enhancement in a caustic absorber</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.reactive)} />
      {pageMark("enhancement factor over Hatta number at the same place of the bed")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="reaction">{HEAD}<Table.Tbody>
          <Row what="Hatta number, smallest along the bed" value={g4(f.haMin)} unit="" by="golden" />
          <Row what="Hatta number, largest along the bed" value={g4(f.haMax)} unit="" by="golden" />
          <Row what="enhancement factor, smallest" value={g4(f.eMin)} unit="" by="golden" />
          <Row what="enhancement factor, largest" value={g4(f.eMax)} unit="" by="golden" />
          <Row what="enhancement over Hatta, smallest" value={g4(f.ratioMin)} unit="" by="page" />
          <Row what="enhancement over Hatta, largest" value={g4(f.ratioMax)} unit="" by="page" />
        </Table.Tbody></Table>
      </Box>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.slowRegime)} note="the case's own description of the slow regime it asks for" />
      <Text size="xs" data-case-text="slow-regime">{caseText("slowRegime", "description").replace(/, C\d+ \w+$/, "")}</Text>
    </Box>
  );
}

function AbsorberCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="absorbers">
      <Title order={5}>Example 10. Three absorbers: solvent, device, recovery</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.absorber)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.reactive)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.stageAbsorber)} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="absorbers">{HEAD}<Table.Tbody>
          <Row what="water under pressure, structured bed: recovery of carbon dioxide" value={g4(golden("absorber", "recovery_CO2"))} unit="" by="golden" />
          <Row what="water under pressure, structured bed: gas pressure" value={g4(golden("absorber", "P_gasIn_Pa") / 1e5)} unit="bar" by="golden" />
          <Row what="water under pressure, structured bed: bed height" value={g4(golden("absorber", "height_m"))} unit="m" by="golden" />
          <Row what="caustic at atmospheric pressure, packed bed: recovery of carbon dioxide" value={g4(golden("reactive", "recovery_CO2"))} unit="" by="golden" />
          <Row what="caustic at atmospheric pressure, packed bed: bed height" value={g4(golden("reactive", "height_m"))} unit="m" by="golden" />
          <Row what="caustic at atmospheric pressure, packed bed: pressure drop" value={g4(golden("reactive", "dP_bed_Pa"))} unit="Pa" by="golden" />
          <Row what="water, stage absorber: recovery of ammonia" value={g4(golden("stageAbsorber", "recovery_NH3"))} unit="" by="golden" />
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function CatalogueCard(): JSX.Element {
  const rows = packedPair();
  return (
    <Box p="xs" style={CARD} data-card="catalogue">
      <Title order={5}>Example 11. One packing, two solutes: heights of a transfer unit</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.co2Water)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.nh3Water)} />
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.reactive)} note="the enhancement factors of the caustic absorber" />
      {pageMark("the height of a transfer unit times the number of transfer units")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="catalogue">{HEAD}<Table.Tbody>
          {rows.map((r) => <Row key={r.solute + "h"} what={`${r.label}: bed height`} value={g4(r.height)} unit="m" by="golden" />)}
          {rows.map((r) => <Row key={r.solute + "g"} what={`${r.label}: height of a transfer unit`} value={g4(r.hog)} unit="m" by="golden" />)}
          {rows.map((r) => <Row key={r.solute + "n"} what={`${r.label}: transfer units`} value={g4(r.nog)} unit="" by="golden" />)}
          {rows.map((r) => <Row key={r.solute + "p"} what={`${r.label}: transfer units times their height`} value={g4(r.hog * r.nog)} unit="m" by="page" />)}
          {rows.map((r) => <Row key={r.solute + "l"} what={`${r.label}: liquid-to-gas molar ratio`} value={g4(r.lOverV)} unit="" by="golden" />)}
          <Row what="caustic absorber: enhancement factor, smallest" value={g4(golden("reactive", "E_min"))} unit="" by="golden" />
          <Row what="caustic absorber: enhancement factor, largest" value={g4(golden("reactive", "E_max"))} unit="" by="golden" />
          {rows.map((r) => <Row key={r.solute + "a"} what={`${r.label}: absorption factor (liquid flow over slope times gas flow)`} value={g4(r.absorptionFactor)} unit="" by="golden" />)}
          {rows.map((r) => <Row key={r.solute + "e"} what={`${r.label}: height equivalent to a theoretical stage`} value={g4(r.hetp)} unit="m" by="golden" />)}
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function FilmCard(): JSX.Element {
  const rows = packedPair();
  return (
    <Box p="xs" style={CARD} data-card="film">
      <Title order={5}>Example 12. Which film controls: the same packing, two solutes</Title>
      <OriginMark of="engine" run={GOLDEN(CASE_NAMES.co2Water)} /><OriginMark of="engine" run={GOLDEN(CASE_NAMES.nh3Water)} />
      {pageMark("the ratio of the two heights of a transfer unit")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="film">{HEAD}<Table.Tbody>
          {rows.map((r) => <Row key={r.solute} what={`${r.label}: height of a transfer unit`} value={g4(r.hog)} unit="m" by="golden" />)}
          <Row what="ratio of the two heights" value={g4(rows.length === 2 ? rows[0]!.hog / rows[1]!.hog : null)} unit="" by="page" />
          {rows.map((r) => <Row key={r.solute + "r"} what={`${r.label}: recovery`} value={g4(r.recovery)} unit="" by="golden" />)}
          {rows.map((r) => <Row key={r.solute + "s"} what={`${r.label}: share of the resistance in the liquid film`} value={g4(r.liquidShare)} unit="" by="golden" />)}
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

// ---- the two heuristic tables ----------------------------------------------------------------

function HeuristicTable({ id, title, rows, runs }: {
  id: string; title: string; rows: readonly HeuristicRow[]; runs: readonly string[];
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {runs.map((c) => <OriginMark of="engine" key={c} run={GOLDEN(c)} />)}
      {pageMark("pressure drop per stage, where one exists: the product or ratio of two numbers of one run")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr>
            <Table.Th>service or choice</Table.Th><Table.Th>rule, and where it was read</Table.Th><Table.Th>computed number</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => {
              const nums = r.engine();
              return (
                <Table.Tr key={r.id} data-rule={r.id}>
                  <Table.Td>{r.criterion}</Table.Td>
                  <Table.Td>
                    {r.claims.map((c) => (
                      <Text key={c.source + c.rule} size="xs" mb={4}>{c.rule} <Text span size="xs" c="dimmed" data-source="">({c.source})</Text></Text>
                    ))}
                    {r.differ ? <Text size="xs" mb={4} data-differ=""><b>The books differ.</b> {r.differ}</Text> : null}
                  </Table.Td>
                  <Table.Td>
                    {nums.length === 0 ? <Text size="xs" data-engine="none">none</Text> : nums.map((n) => (
                      <Text key={n.what} size="xs" mb={4} data-engine={n.by}>
                        {n.what}: {g4(n.value)}{n.unit ? ` ${n.unit}` : ""} ({BY_WORDS[n.by] ?? n.by})
                      </Text>
                    ))}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems ---------------------------------------------------------------------------

function Problems(): JSX.Element {
  const rows = deviceRows(), [co2, nh3] = packedPair() as [ReturnType<typeof packedPair>[0], ReturnType<typeof packedPair>[0]];
  const fr = fastReaction();
  const need = Math.max(golden("splitter", "diameter_rectifying"), golden("splitter", "diameter_stripping"));
  const P: { id: string; statement: string; solution: JSX.Element }[] = [
    { id: "p1",
      statement: "The splitter is rated at the diameter built.  Read the built diameter, the diameters the rectifying and stripping sections would need and the largest approach to flooding, and say how much margin the built diameter leaves.",
      solution: <>The built diameter is {g4(golden("splitter", "diameter"))} m and the sections would need {g4(golden("splitter", "diameter_rectifying"))} m and {g4(golden("splitter", "diameter_stripping"))} m.  The larger required diameter is {g4(need)} m, so the margin is {g4(diameterMargin())} m. The largest approach to flooding is {g4(golden("splitter", "floodApproach_max"))}: a rated column below the design fraction is a column with margin.</> },
    { id: "p2",
      statement: "For the three devices of the device table, work out the pressure drop per theoretical stage for each, and say which device pays the most and which the least.",
      solution: <>{rows.map((r, i) => <span key={r.id}>{i > 0 ? "; " : ""}{r.label}: {g4(r.dPperStage_mbar)} mbar per stage over {g4(r.stages)} stages</span>)} ({rows.map((r) => r.of).join("; ")}).  The largest is {rows.reduce((a, b) => (b.dPperStage_mbar > a.dPperStage_mbar ? b : a)).label} and the smallest {rows.reduce((a, b) => (b.dPperStage_mbar < a.dPperStage_mbar ? b : a)).label}.  The three runs are at total reflux with different mixtures at different pressures, so the order is that of the three runs.</> },
    { id: "p3",
      statement: "For the carbon dioxide and ammonia beds of the same packing, multiply the height of a transfer unit by the number of transfer units and compare with the bed height; then say what the ratio of the two heights does and does not show.",
      solution: <>Carbon dioxide: {g4(co2.hog)} m times {g4(co2.nog)} gives {g4(co2.hog * co2.nog)} m against a bed of {g4(co2.height)} m; ammonia: {g4(nh3.hog)} m times {g4(nh3.nog)} gives {g4(nh3.hog * nh3.nog)} m against {g4(nh3.height)} m (from the bed heights). The ratio of the two heights is {g4(co2.hog / nh3.hog)}. It is not the liquid film's share of the resistance, which is {g4(co2.liquidShare)} for carbon dioxide and {g4(nh3.liquidShare)} for ammonia: the liquid-to-gas ratios are {g4(co2.lOverV)} and {g4(nh3.lOverV)}, and the height of a transfer unit moves with the flows as well.</> },
    { id: "p4",
      statement: "In the caustic absorber the smallest and largest Hatta number and the enhancement factor are computed at the same two places. Form the ratios and decide which regime the bed is in.",
      solution: <>The Hatta number runs from {g4(fr.haMin)} to {g4(fr.haMax)} and the enhancement factor from {g4(fr.eMin)} to {g4(fr.eMax)}; the quotients are {g4(fr.ratioMin)} and {g4(fr.ratioMax)}.  Near one, the enhancement is the film-limited value: the reaction is finished in the film and the device must buy interfacial area.</> },
  ];
  return (
    <Box p="xs" style={CARD} data-card="problems">
      <Title order={5}>Open problems, with worked solutions</Title>
      {pageMark("differences, ratios and products of computed values; each solution shows the working")}
      {P.map((p) => (
        <Box key={p.id} mt="xs" data-problem={p.id}>
          <Text size="sm">{p.statement}</Text>
          <details><summary style={{ cursor: "pointer" }}>Worked solution</summary><Text size="sm" mt={4}>{p.solution}</Text></details>
        </Box>
      ))}
    </Box>
  );
}

// ---- the chapter ---------------------------------------------------------------------------

export function stagesBlocks(parts: Record<"loop" | "stage" | "count" | "diameter" | "efficiency" | "packing" | "spec" | "device" | "reaction" | "absorbers" | "catalogue" | "film" | "problems", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, node: React.ReactNode, ...after: Piece[]): LessonBlock =>
    ({ id, title: STAGES_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, bench(node), ...after] });
  return [
    section("loop", 1, parts.loop), section("stage-model", 2, parts.stage), section("count", 3, parts.count),
    section("diameter", 4, parts.diameter), section("efficiency", 5, parts.efficiency),
    section("packing", 6, parts.packing), section("spec", 7, parts.spec),
    section("device", 8, parts.device), section("reaction", 9, parts.reaction), section("absorbers", 10, parts.absorbers),
    section("catalogue", 11, parts.catalogue), section("film", 12, parts.film, bench(parts.problems)),
  ];
}

export function StagesToHardwareTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? LOOP_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const res = result === undefined ? run.result : result;
  const f = loopFacts(res);
  const copies = useCopies(result === undefined);
  const busy = result === undefined && (run.busy || copies.busy);

  const doc: LessonDoc = {
    form: "handbook",
    title: "From ideal stages to hardware",
    question: STAGES_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The splitter at ideal stages gives {g4(copies.ideal?.xD)} of the light key in the distillate; with the computed tray efficiencies, {g4(golden("splitter", "x_D_LK"))}.
        </Text>
        <OriginMark of="engine" run={live(SPLITTER_WITNESS, busy, "open")} />
      </Group>
    ),
    steps: STAGES_STEPS,
    quiz: STAGES_QUIZ,
    limits: STAGES_LIMITS,
    blocks: stagesBlocks({
      loop: <LoopCard f={f} busy={busy} />, stage: <StageModelCard c={copies} />, count: <CountCard c={copies} />,
      diameter: <><DiameterFigure mark={<>{goldenMark(CASE_NAMES.splitter)}{pageMark("approach at another diameter = approach at the built one x (built / other)^2, at the same flows")}</>} /><DiameterCard /></>, efficiency: <EfficiencyCard c={copies} />, packing: <PackingCard />, spec: <SpecCard />,
      device: <><DeviceCard /><HeuristicTable id="column-type" title="Table 1. Trays, random or structured packing: which service favors which"
        rows={COLUMN_TYPE_ROWS} runs={[CASE_NAMES.tray, CASE_NAMES.bed, CASE_NAMES.structured]} /></>,
      reaction: <ReactionCard />,
      absorbers: <><AbsorberCard /><HeuristicTable id="absorber-choice" title="Table 2. Contactor and solvent of an absorber"
        rows={ABSORBER_ROWS} runs={[CASE_NAMES.absorber, CASE_NAMES.reactive, CASE_NAMES.stageAbsorber]} /></>,
      catalogue: <><BedSlicesFigure mark={<>{goldenMark(CASE_NAMES.co2Water)}{goldenMark(CASE_NAMES.nh3Water)}{pageMark("the bed cut at every multiple of its height of a transfer unit; the ratio of the two heights")}</>} /><CatalogueCard /></>, film: <FilmCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="stages-to-hardware" doc={doc} />;
}

export default StagesToHardwareTool;
