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
  lessonDocument -- the one chapter renderer (C535 S1): fixed h4 titles in a
  fixed order, ascending steps, quiz, limits and references placed by the
  renderer, an empty section drawing no heading.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { METHOD_FAMILIES } from "../src/ui/methods/registry.js";
import { LessonDocument, type LessonDoc } from "../src/ui/methods/lessonDocument.js";
import { WhyDidItNotDryTool } from "../src/ui/methods/WhyDidItNotDryTool.js";
import { WHY_LIMITS, WHY_QUIZ, WHY_STEPS } from "../src/ui/methods/whyDidItNotDryLesson.js";

const wrap = (c: () => JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));
const h4s = (html: string): string[] =>
  [...html.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => m[1]!);

describe("LessonDocument on the diagnose chapter", () => {
  //  The chapter took the handbook form (C535 rollout): nothing waits for a prediction, the
  //  sections are titled by their subject, the problems stand at the foot.
  const html = wrap(WhyDidItNotDryTool);

  it("draws the h4 titles in the sections' order, the foot last", () => {
    const strip = (s: string): string => s.replace(/<[^>]+>/g, "");
    expect(h4s(html).map(strip)).toEqual([
      ...WHY_STEPS.map((s) => s.title), "Problems", "Limits and sources",
    ]);
    expect(WHY_STEPS.length).toBe(6);
  });

  it("draws its steps without a number", () => {
    expect([...html.matchAll(/<h5[^>]*>(\d+) · /g)]).toEqual([]);
  });

  it("places the quiz, the limits and the references", () => {
    expect(html).toContain("data-lesson-section=\"check\"");   // the problems, at the foot
    expect(html).not.toContain("data-lesson-anchor");
    expect(html).toContain("data-lesson-limits");
    expect(html).toContain("data-lesson-references");
    expect(WHY_QUIZ.length).toBeGreaterThan(0);
    expect(WHY_LIMITS.length).toBeGreaterThan(0);
  });
});

describe("LessonDocument omits an empty section", () => {
  it("draws no heading for a section without pieces", () => {
    const doc: LessonDoc = {
      title: "T", question: "Q", steps: WHY_STEPS, quiz: [], limits: [],
      sections: {
        question: [{ kind: "step", n: 1 }], try: [], see: [], why: [{ kind: "step", n: 4 }],
      },
    };
    const html = wrap(() => createElement(LessonDocument, { tool: "dryer-diagnosis", doc }));
    expect(h4s(html)).toEqual(["The question", "Why it goes wrong", "Limits and sources"]);
    expect(html).not.toContain("Check yourself");
  });
});

describe("LessonDocument lead (the ten-minute box)", () => {
  const base: LessonDoc = {
    title: "T", question: "QUESTION-TEXT", steps: WHY_STEPS, quiz: [], limits: [],
    sections: { question: [{ kind: "step", n: 1 }], try: [], see: [], why: [] },
  };
  const draw = (doc: LessonDoc): string =>
    wrap(() => createElement(LessonDocument, { tool: "dryer-diagnosis", doc }));
  const dir = join(__dirname, "../src/ui/methods");
  const declaresLead = (f: string): boolean =>
    /^\s+lead[:,]|<LessonLead\b/m.test(readFileSync(join(dir, f), "utf8"));
  //  A handbook chapter (C535 pilot, docs/design/c535-handbook-chapter.md) has no lead box by
  //  design: its first paragraph is its summary.  It is admitted BY ITS FORM, never by omission.
  const isHandbook = (f: string): boolean =>
    /^\s+form: "handbook"/m.test(readFileSync(join(dir, f), "utf8"));

  it("renders the lead once, titled, after the question text and before the first step", () => {
    const html = draw({ ...base, lead: "LEAD-TEXT" });
    expect(html.split("LEAD-TEXT").length - 1).toBe(1);
    expect(html.split("In ten minutes").length - 1).toBe(1);
    const q = html.indexOf("QUESTION-TEXT");
    const l = html.indexOf("LEAD-TEXT");
    const step = html.indexOf("data-lesson-section=\"question\"");
    expect(q).toBeLessThan(l);
    expect(l).toBeLessThan(step);
  });

  it("renders no empty box for a doc without a lead", () => {
    const html = draw(base);
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("In ten minutes");
  });

  it("every chapter that renders through LessonDocument declares a lead", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith("Tool.tsx"))
      .filter((f) => /<LessonDocument\b/.test(readFileSync(join(dir, f), "utf8")));
    expect(files.length).toBeGreaterThanOrEqual(9);
    for (const f of files) expect(declaresLead(f) || isHandbook(f), `${f} has no lead`).toBe(true);
    // the pilot, then the rollout of docs/design/c535-handbook-chapter.md section 6, a chapter at a time
    expect(files.filter(isHandbook)).toEqual(["AbsorptionChillerTool.tsx", "ActiveSetQpTool.tsx", "AdsorbentSelectionTool.tsx", "AdsorptionIsothermsTool.tsx", "AdsorptionOperationTool.tsx", "ApproachToEquilibriumTool.tsx", "BatchAdsorptionTool.tsx", "BatchMembraneTool.tsx", "BiorefineryReactionsTool.tsx", "BjerrumTool.tsx", "BodeTool.tsx", "BreakthroughTool.tsx", "BundTool.tsx", "CalculatedToBoughtTool.tsx", "CalorimetryTool.tsx", "CampaignPlanTool.tsx", "CaseAssemblyTool.tsx", "ChemicalCompetitionTool.tsx", "ChemicalNetworkTool.tsx", "ChoosingAModelTool.tsx", "ChromatographyTool.tsx", "ClausGibbsTool.tsx", "ColdFromHeatTool.tsx", "ColumnCaseStudyTool.tsx", "ColumnControlTool.tsx", "ColumnConvergenceTool.tsx", "ColumnDesignTool.tsx", "ColumnNetworkTool.tsx", "ColumnSystemTool.tsx", "CompressionTool.tsx", "CompressorChoiceTool.tsx", "CondensingThroughAirTool.tsx", "ControlValveTool.tsx", "CorrelationSimplicityTool.tsx", "CosmoSacTheoryTool.tsx", "CrystallizationTool.tsx", "CyclonesTool.tsx", "DataReconciliationTool.tsx", "DataSourcesTool.tsx", "DatabaseToParametersTool.tsx", "DeclaredPathwaysTool.tsx", "DemandForecastTool.tsx", "DiffusionFilmsTool.tsx", "DimensionlessGroupsTool.tsx", "DryerSelectionTool.tsx", "DryingBalanceTool.tsx", "DryingCurveTool.tsx", "EconomicsErrorsTool.tsx", "EconomicsFromZeroTool.tsx", "EffluentTreatmentTool.tsx", "ElectrolyteModelsTool.tsx", "ElectrolyteParameterSetsTool.tsx", "ElectrolytePropertyLedgerTool.tsx", "ElectrolyteSideBySideTool.tsx", "ElectrolyteTemperatureTool.tsx", "ElementPotentialTool.tsx", "EpsilonNtuTool.tsx", "EquationsToResultTool.tsx", "EquilibriumLandscapesTool.tsx", "EquilibriumOrRateBasedTool.tsx", "ExcessPropertiesTool.tsx", "ExtractorHardwareTool.tsx", "FastSlowTool.tsx", "FaultDiagnosisTool.tsx", "FeedStageTool.tsx", "FilmCoefficientTool.tsx", "FilterPressTool.tsx", "FittedModelLimitsTool.tsx", "FlashOperatingLineTool.tsx", "FlowInALineTool.tsx", "FluidisedBedsTool.tsx", "FourWaysMixtureTool.tsx", "FreezeDryingTool.tsx", "FrontEndLoadingTool.tsx", "FugShortcutTool.tsx", "GasEmissionsTool.tsx", "GasLineTool.tsx", "GibbsChemicalPotentialTool.tsx", "GlassAdsorberTool.tsx", "GlassColumnTool.tsx", "GlobalOptimisationTool.tsx", "GmpLayoutTool.tsx", "HeatBetweenTwoStreamsTool.tsx", "HeatExchangerNetworkTool.tsx", "HeatOfReactionTool.tsx", "HeatPumpCycleTool.tsx", "HowManyPhasesTool.tsx", "InteriorPointTool.tsx", "IonicSolutionsTool.tsx", "IpStrategyTool.tsx", "IsopiesticMethodTool.tsx", "KineticTheoryTool.tsx", "KnowKTool.tsx", "KremserTool.tsx", "LavalNozzleTool.tsx", "LayersOfProtectionTool.tsx", "LeastSquaresTool.tsx", "LetdownTool.tsx", "LevenspielTool.tsx", "LimitingReactantTool.tsx", "LinearAlgebraTool.tsx", "LocalBalanceTool.tsx", "LocalCompositionTool.tsx", "LogicAndMeasurementTool.tsx", "LoopInstrumentsTool.tsx", "LoopPlacementTool.tsx", "LubScaleupTool.tsx", "MachineStagesTool.tsx", "MaterialsTool.tsx", "McCabeTool.tsx", "MembraneSeparationTool.tsx", "MerkelTool.tsx", "MethaneAssemblyTool.tsx", "MinlpTool.tsx", "MixtureEquilibriumTool.tsx", "ModelFittingTool.tsx", "NetworksInThermodynamicsTool.tsx", "NotVillainTool.tsx", "OneFluxManyUnitsTool.tsx", "OpenMolecularToolsTool.tsx", "OperatingWindowTool.tsx", "OperatorPanelsTool.tsx", "OptimalTemperatureTool.tsx", "OptimizersTool.tsx", "OrdersOfMagnitudeTool.tsx", "OverpressureTool.tsx", "PackingCorrelationsTool.tsx", "ParticleSizeMillingTool.tsx", "PatentExpiryTool.tsx", "PcSaftTheoryTool.tsx", "PhaseContactTool.tsx", "PhasesInContactTool.tsx", "PinchCompositeTool.tsx", "PlantCostTool.tsx", "PlantHistorianTool.tsx", "PlantLayoutTool.tsx", "PlantRunTool.tsx", "PlantTestTool.tsx", "PonchonSavaritTool.tsx", "PoolFireTool.tsx", "ProcessFormulationTool.tsx", "ProcessSafetyTool.tsx", "ProductToInvestmentTool.tsx", "PropertyOriginsTool.tsx", "PropertyTrustTool.tsx", "PsychroTool.tsx", "PumpSystemTool.tsx", "PureFluidStatesTool.tsx", "QualityControlTool.tsx", "QuasiNewtonTool.tsx", "RankineCycleTool.tsx", "RayleighTool.tsx", "ReactionEnthalpyTool.tsx", "ReactionEquilibriumTool.tsx", "ReactiveAbsorptionTool.tsx", "ReactorBalancesTool.tsx", "ReactorLadderTool.tsx", "ReboilerCondenserChoiceTool.tsx", "RecycleAndPurgeTool.tsx", "RelaxationTool.tsx", "ResidueCurvesTool.tsx", "RouteScreeningTool.tsx", "RulesOfThumbTool.tsx", "RunLogTool.tsx", "SaltMixingTool.tsx", "SentenceToDecisionTool.tsx", "SinesPtaTool.tsx", "SiteProcessPriceTool.tsx", "SlePairTool.tsx", "SolidLiquidSeparationTool.tsx", "SolventMixtureTool.tsx", "SolventScreenTool.tsx", "SourWaterTool.tsx", "StackDispersionTool.tsx", "StagesToHardwareTool.tsx", "StandardStateTool.tsx", "SteamCycleEquipmentTool.tsx", "SteamDistillationTool.tsx", "StiffChemistryTool.tsx", "SyngasTool.tsx", "TankResponseTool.tsx", "TearStreamsTool.tsx", "ThermoExperimentsTool.tsx", "ThermodynamicSystemTool.tsx", "ThermometerTrustTool.tsx", "ThielePelletTool.tsx", "TieTriangleTool.tsx", "TitrationCurveTool.tsx", "TransferUnitTool.tsx", "TreeOfChemistryTool.tsx", "TwoElectrolyteRulersTool.tsx", "TwoRootsTool.tsx", "UfBenchTool.tsx", "UfOptimalControlTool.tsx", "UnifacTheoryTool.tsx", "UnitOperationPrincipleTool.tsx", "UsefulModelTool.tsx", "UtilitiesHeatQualityTool.tsx", "VacuumSystemTool.tsx", "VanHeerdenTool.tsx", "VelocityProfileTool.tsx", "WaterNetworkTool.tsx", "WegsteinTool.tsx", "WhatIsEntropyTool.tsx", "WhatIsExergyTool.tsx", "WhatIsTemperatureTool.tsx", "WhichTowelTool.tsx", "WhyDidItNotDryTool.tsx"]);
    expect(declaresLead("DryingCurveTool.tsx")).toBe(false);
    expect(declaresLead("PsychroTool.tsx")).toBe(false);
  });

  it("every tool of every family sits in a chapter that declares a lead", () => {
    const ws = readFileSync(join(__dirname, "../src/ui/MethodsWorkspace.tsx"), "utf8");
    for (const fam of METHOD_FAMILIES) {
      for (const s of fam.steps) {
        const m = new RegExp(`tool === "${s.tool}" \\? \\(?\\s*<(\\w+)`).exec(ws);
        expect(m, `no component found for ${s.tool}`).not.toBeNull();
        expect(declaresLead(`${m![1]}.tsx`) || isHandbook(`${m![1]}.tsx`), `${m![1]} has no lead`).toBe(true);
      }
    }
  });
});

describe("LessonDocument handbook form (C535 pilot, opt-in)", () => {
  //  The defect this would have caught: the handbook form leaking coaching chrome (the lead
  //  box, the anchor tags, "Check yourself", numbered steps) into a chapter that asked for none,
  //  or the form changing a page that did not ask for it.
  const doc: LessonDoc = {
    form: "handbook", title: "T", question: "OPENING-TEXT", lead: "LEAD-TEXT",
    openingNumber: "OPENING-NUMBER",
    steps: WHY_STEPS, quiz: WHY_QUIZ, limits: WHY_LIMITS,
    blocks: [
      { id: "a", title: WHY_STEPS[0]!.title, pieces: [{ kind: "step", n: 1 }] },
      { id: "b", title: "Section B", pieces: [{ kind: "step", n: 2 }] },
    ],
  };
  const draw = (d: LessonDoc): string =>
    wrap(() => createElement(LessonDocument, { tool: "dryer-diagnosis", doc: d }));
  const html = draw(doc);
  const plain = draw({ ...doc, form: undefined });
  const text = (s: string): string => s.replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  const h5s = (h: string): string[] => [...h.matchAll(/<h5[^>]*>([\s\S]*?)<\/h5>/g)].map((m) => text(m[1]!));

  it("draws each block as a plain section under its own title, then Problems, then the limits", () => {
    expect(h4s(html).map(text)).toEqual([WHY_STEPS[0]!.title, "Section B", "Problems", "Limits and sources"]);
    expect(html).not.toContain("data-lesson-anchor");      // neither the tag nor the attribute
    expect(html).not.toContain("Check yourself");
    expect(html).not.toContain("Check your understanding");
  });

  it("draws the opening in normal ink, its number under it, and no lead box even when the doc carries a lead", () => {
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("LEAD-TEXT");
    expect(html).not.toContain("In ten minutes");
    const open = (h: string): string => h.slice(h.lastIndexOf("<p", h.indexOf("OPENING-TEXT")), h.indexOf("OPENING-TEXT"));
    expect(open(html)).not.toContain("dimmed");
    expect(open(plain)).toContain("dimmed");               // the control: today's question paragraph is dimmed
    expect(html.indexOf("OPENING-TEXT")).toBeLessThan(html.indexOf("OPENING-NUMBER"));
    expect(html.indexOf("OPENING-NUMBER")).toBeLessThan(html.indexOf("data-handbook-section"));
    expect(plain).not.toContain("OPENING-NUMBER");
  });

  it("draws a step without its number, and without its title where the section's title says the same", () => {
    expect(h5s(html).some((t) => /^\d+ · /.test(t))).toBe(false);
    expect(h5s(html)).not.toContain(WHY_STEPS[0]!.title);   // the section's h4 carries it
    expect(h5s(html)).toContain(WHY_STEPS[1]!.title);       // "Section B" is other words: the step keeps its title
    expect(h5s(plain)).toContain(`1 · ${WHY_STEPS[0]!.title}`);
    expect(h5s(plain)).toContain(`2 · ${WHY_STEPS[1]!.title}`);
  });

  it("places every question under Problems, after the sections and before the limits, pointing back by title", () => {
    const at = (s: string): number => html.indexOf(s);
    expect(at("data-handbook-section=\"b\"")).toBeLessThan(at(">Problems</h4>"));
    for (const q of WHY_QUIZ) {
      expect(at(`data-quiz-question="${q.id}"`), q.id).toBeGreaterThan(at(">Problems</h4>"));
      expect(at(`data-quiz-question="${q.id}"`), q.id).toBeLessThan(at(">Limits and sources</h4>"));
    }
    // a link written to a one-quiz page still opens the problems
    expect(html).toContain("data-chapter-anchor=\"check-your-understanding\"");
  });

  it("is opt-in: the same doc without the form draws the anchor tags and the foot quiz as before", () => {
    expect(plain).toContain("data-lesson-anchor-tag");
    expect(plain).toContain("Check yourself");
    expect(plain).toContain("LEAD-TEXT");
    expect(plain).not.toContain("data-handbook-section");
    expect(plain).not.toContain(">Problems</h4>");
  });
});
