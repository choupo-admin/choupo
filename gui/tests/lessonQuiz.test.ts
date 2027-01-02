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
  lessonQuiz.test -- every EduTool ends with a learning quiz (DEV.md 4c C158).

  THE COVERAGE REQUIREMENT IS THE TABLE `QUIZZES` BELOW.  C158's first wave
  is a sample for Vitor's review: standard-state (C32) and six tools from
  six disciplines.  The other tools wait for that review, so the test does
  not yet require a quiz of every tool; it requires one of every tool in the
  table, holds each to the shape, and refuses a quiz that is drawn without
  being in the table.  When every tool has one, the requirement becomes
  "every live tool in the registry" -- arm (e) says so NOW (C158, 2026-11-23):
  a live tool with no quiz fails by name.  The shrink-only list of tools
  still owing one (NO_QUIZ_YET) held the last two and was removed with them:
  an empty list checks nothing.

    (a) every tool in the table is a LIVE tool of the registry;
    (b) every question: an id unique in its quiz, a question ending in a
        question mark, 3 to 5 distinct options (standard-state's six are
        Yes/No and are the one named exception), one `correct` in range,
        a feedback that explains (not a word), at least one step, and every
        step a step THAT LESSON HAS; a declared origin is one the tool's
        registry entry declares;
    (c) the source draws it: each quiz is rendered by exactly one
        <LessonQuiz> in the tool's own file, with the lesson it names, and
        no file draws a quiz the table does not hold;
    (d) the rendered tool shows it, every question, for the tools that
        render in the node test environment (McCabe lives inside
        MethodsWorkspace, which reaches Plotly at module scope, so (c) is
        its arm).

  WHAT THIS DOES NOT CHECK, and cannot: whether a question tests a concept
  rather than trivia, whether its distractors are the misconceptions the
  lesson warns against, whether its feedback is right, and whether a number
  in a question needed an origin.  That is the pedagogy, and it is Vitor's.
\*---------------------------------------------------------------------------*/

import { EFZ_QUIZ } from "../src/ui/methods/economicsFromZeroQuiz.js";
import { EFZ_STEPS } from "../src/ui/methods/economicsFromZeroLesson.js";
import { EconomicsFromZeroTool } from "../src/ui/methods/EconomicsFromZeroTool.js";
import { CHOOSING_QUIZ } from "../src/ui/methods/choosingAModelQuiz.js";
import { CHOOSING_STEPS } from "../src/ui/methods/choosingAModelLesson.js";
import { ORDERS_QUIZ } from "../src/ui/methods/ordersOfMagnitudeQuiz.js";
import { ORDERS_STEPS } from "../src/ui/methods/ordersOfMagnitudeLesson.js";
import { OrdersOfMagnitudeTool } from "../src/ui/methods/OrdersOfMagnitudeTool.js";
import { ChemicalNetworkTool } from "../src/ui/methods/ChemicalNetworkTool.js";
import { NETWORK_QUIZ, NETWORK_STEPS } from "../src/ui/methods/chemicalNetworkLesson.js";
import { ChemicalCompetitionTool } from "../src/ui/methods/ChemicalCompetitionTool.js";
import { COMPETITION_QUIZ } from "../src/ui/methods/chemicalCompetitionQuiz.js";
import { COMPETITION_STEPS } from "../src/ui/methods/chemicalCompetitionLesson.js";
import { TANK_QUIZ, TANK_STEPS } from "../src/ui/methods/tankResponseLesson.js";
import { LOGIC_STEPS } from "../src/ui/methods/logicAndMeasurementLesson.js";
import { LOGIC_QUIZ } from "../src/ui/methods/logicAndMeasurementQuiz.js";
import { HEATPUMP_QUIZ, HEATPUMP_STEPS } from "../src/ui/methods/heatPumpCycleLesson.js";
import { COLD_QUIZ, COLD_STEPS } from "../src/ui/methods/coldFromHeatLesson.js";
import { CONVERGENCE_QUIZ, CONVERGENCE_STEPS } from "../src/ui/methods/columnConvergenceLesson.js";
import { EFFLUENT_QUIZ, EFFLUENT_STEPS } from "../src/ui/methods/effluentTreatmentLesson.js";
import { EMISSION_QUIZ, EMISSION_STEPS } from "../src/ui/methods/gasEmissionsLesson.js";
import { VACUUM_QUIZ, VACUUM_STEPS } from "../src/ui/methods/vacuumSystemLesson.js";
import { CHILLER_QUIZ, CHILLER_STEPS } from "../src/ui/methods/absorptionChillerLesson.js";
import { UFOC_QUIZ, UFOC_STEPS } from "../src/ui/methods/ufOptimalControlLesson.js";
import { TITRATION_QUIZ, TITRATION_STEPS } from "../src/ui/methods/titrationCurveLesson.js";
import { FITTING_QUIZ, FITTING_STEPS } from "../src/ui/methods/modelFittingLesson.js";
import { NETWORKS_QUIZ, NETWORKS_STEPS } from "../src/ui/methods/networksInThermodynamicsLesson.js";
import { WINDOW_QUIZ, WINDOW_STEPS } from "../src/ui/methods/operatingWindowLesson.js";
import { LAYERS_QUIZ, LAYERS_STEPS } from "../src/ui/methods/layersOfProtectionLesson.js";
import { PLANT_TEST_QUIZ, PLANT_TEST_STEPS } from "../src/ui/methods/plantTestLesson.js";
import { PLANT_HISTORIAN_QUIZ, PLANT_HISTORIAN_STEPS } from "../src/ui/methods/plantHistorianLesson.js";
import { LOOP_INSTRUMENTS_QUIZ, LOOP_INSTRUMENTS_STEPS } from "../src/ui/methods/loopInstrumentsLesson.js";
import { REACTIVE_QUIZ, REACTIVE_STEPS } from "../src/ui/methods/reactiveAbsorptionLesson.js";
import { BIOREFINERY_QUIZ, BIOREFINERY_STEPS } from "../src/ui/methods/biorefineryReactionsLesson.js";
import { DIFFUSION_QUIZ, DIFFUSION_STEPS } from "../src/ui/methods/diffusionFilmsLesson.js";
import { PROFILE_QUIZ, PROFILE_STEPS } from "../src/ui/methods/velocityProfileLesson.js";
import { CONDENSING_QUIZ, CONDENSING_STEPS } from "../src/ui/methods/condensingThroughAirLesson.js";
import { EXTRACTOR_QUIZ, EXTRACTOR_STEPS } from "../src/ui/methods/extractorHardwareLesson.js";
import { FILM_QUIZ, FILM_STEPS } from "../src/ui/methods/filmCoefficientLesson.js";
import { QUALITY_QUIZ, QUALITY_STEPS } from "../src/ui/methods/qualityControlLesson.js";
import { STEAMDIST_QUIZ, STEAMDIST_STEPS } from "../src/ui/methods/steamDistillationLesson.js";
import { TankResponseTool } from "../src/ui/methods/TankResponseTool.js";
import { RecycleAndPurgeTool } from "../src/ui/methods/RecycleAndPurgeTool.js";
import { RECYCLE_QUIZ, RECYCLE_STEPS } from "../src/ui/methods/recycleAndPurgeLesson.js";
import { LogicAndMeasurementTool } from "../src/ui/methods/LogicAndMeasurementTool.js";
import { readFileSync, readdirSync } from "node:fs";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

//  Four tools whose lesson steps live in their own file import the plot
//  module, which needs a browser; the plot is not under test here.
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: { series: ["#26c6da", "#ffb74d"] },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {}, margin: {} },
}));


import { NOT_VILLAIN_QUIZ, NOT_VILLAIN_STEPS } from "../src/ui/methods/notVillainLesson.js";
import { CASE_STUDY_QUIZ, CASE_STUDY_STEPS } from "../src/ui/methods/columnCaseStudyLesson.js";
import { PACKING_QUIZ, PACKING_STEPS } from "../src/ui/methods/packingCorrelationsLesson.js";
import { RC_QUIZ, RC_STEPS } from "../src/ui/methods/reboilerCondenserChoiceLesson.js";
import { commitPrediction } from "../src/ui/methods/lessonPredict.js";
import { pickStatus, QuizQuestionView, type QuizQuestion, type QuizStepRef } from "../src/ui/methods/lessonQuiz.js";
import { METHOD_TOOLS, type MethodToolId } from "../src/ui/methods/registry.js";
import { STANDARD_STATE_QUIZ, STANDARD_STATE_STEPS } from "../src/ui/methods/standardStateLesson.js";
import { MCCABE_QUIZ, MCCABE_STEPS } from "../src/ui/methods/mccabeLesson.js";
import { DR_QUIZ, DR_STEPS } from "../src/ui/methods/dataReconciliationLesson.js";
import { SIMPLICITY_QUIZ, SIMPLICITY_STEPS } from "../src/ui/methods/correlationSimplicityLesson.js";
import { DIMENSIONLESS_QUIZ, DIMENSIONLESS_STEPS } from "../src/ui/methods/dimensionlessGroupsLesson.js";
import { BUND_QUIZ, BUND_STEPS } from "../src/ui/methods/bundLesson.js";
import { LADDER_QUIZ, LADDER_STEPS } from "../src/ui/methods/reactorLadderLesson.js";
import { FEL_QUIZ, FEL_STEPS } from "../src/ui/methods/frontEndLoadingLesson.js";
import { IP_QUIZ, IP_STEPS } from "../src/ui/methods/ipStrategyLesson.js";
import { StandardStateTool } from "../src/ui/methods/StandardStateTool.js";
import { DataReconciliationTool } from "../src/ui/methods/DataReconciliationTool.js";
import { CorrelationSimplicityTool } from "../src/ui/methods/CorrelationSimplicityTool.js";
import { DimensionlessGroupsTool } from "../src/ui/methods/DimensionlessGroupsTool.js";
import { BundTool } from "../src/ui/methods/BundTool.js";
import { ReactorLadderTool } from "../src/ui/methods/ReactorLadderTool.js";
import { FrontEndLoadingTool } from "../src/ui/methods/FrontEndLoadingTool.js";
import { IpStrategyTool } from "../src/ui/methods/IpStrategyTool.js";
import { TREE_QUIZ, TREE_STEPS } from "../src/ui/methods/treeOfChemistryLesson.js";
import { TreeOfChemistryTool } from "../src/ui/methods/TreeOfChemistryTool.js";
import { PATENT_QUIZ, PATENT_STEPS } from "../src/ui/methods/patentExpiryLesson.js";
import { PatentExpiryTool } from "../src/ui/methods/PatentExpiryTool.js";
import { ECON_ERRORS_QUIZ, ECON_ERRORS_STEPS } from "../src/ui/methods/economicsErrorsLesson.js";
import { EconomicsErrorsTool } from "../src/ui/methods/EconomicsErrorsTool.js";
import { PLANT_RUN_QUIZ, PLANT_RUN_STEPS } from "../src/ui/methods/plantRunLesson.js";
import { PlantRunTool } from "../src/ui/methods/PlantRunTool.js";
import { SITE_PROCESS_PRICE_QUIZ, SITE_PROCESS_PRICE_STEPS } from "../src/ui/methods/siteProcessPriceLesson.js";
import { SiteProcessPriceTool } from "../src/ui/methods/SiteProcessPriceTool.js";
import { DEMAND_QUIZ, DEMAND_STEPS } from "../src/ui/methods/demandForecastLesson.js";
import { DemandForecastTool } from "../src/ui/methods/DemandForecastTool.js";
import { PlantCostTool } from "../src/ui/methods/PlantCostTool.js";
import { PLANT_COST_QUIZ, PLANT_COST_STEPS } from "../src/ui/methods/plantCostLesson.js";
import { FaultDiagnosisTool } from "../src/ui/methods/FaultDiagnosisTool.js";
import { FAULT_DIAGNOSIS_QUIZ, FAULT_DIAGNOSIS_STEPS } from "../src/ui/methods/faultDiagnosisLesson.js";
import { LoopPlacementTool } from "../src/ui/methods/LoopPlacementTool.js";
import { LOOP_PLACEMENT_QUIZ, LOOP_PLACEMENT_STEPS } from "../src/ui/methods/loopPlacementLesson.js";
import { DryerSelectionTool } from "../src/ui/methods/DryerSelectionTool.js";
import { DRYER_SELECTION_QUIZ, DRYER_SELECTION_STEPS } from "../src/ui/methods/dryerSelectionLesson.js";
import { STACK_QUIZ, STACK_STEPS } from "../src/ui/methods/stackDispersionLesson.js";
import { CampaignPlanTool } from "../src/ui/methods/CampaignPlanTool.js";
import { TransferUnitTool } from "../src/ui/methods/TransferUnitTool.js";
import {
  TRANSFER_UNIT_QUIZ, TRANSFER_UNIT_STEPS,
} from "../src/ui/methods/transferUnitLesson.js";
import { SD_QUIZ, SD_STEPS } from "../src/ui/methods/sentenceToDecisionLesson.js";
import { SentenceToDecisionTool } from "../src/ui/methods/SentenceToDecisionTool.js";
import { CAMPAIGN_PLAN_QUIZ, CAMPAIGN_PLAN_STEPS } from "../src/ui/methods/campaignPlanLesson.js";
import { AdsorbentSelectionTool } from "../src/ui/methods/AdsorbentSelectionTool.js";
import { ADS_SEL_QUIZ, ADS_SEL_STEPS } from "../src/ui/methods/adsorbentSelectionLesson.js";
import { FOUR_WAYS_QUIZ, FOUR_WAYS_STEPS, FourWaysMixtureTool } from "../src/ui/methods/FourWaysMixtureTool.js";
import { SC_QUIZ, SC_STEPS } from "../src/ui/methods/stiffChemistryLesson.js";
import { WHY_QUIZ, WHY_STEPS } from "../src/ui/methods/whyDidItNotDryLesson.js";
import { TOWEL_QUIZ, TOWEL_STEPS } from "../src/ui/methods/whichTowelLesson.js";
import { WhyDidItNotDryTool } from "../src/ui/methods/WhyDidItNotDryTool.js";
import { ISOP_QUIZ } from "../src/ui/methods/isopiesticQuiz.js";
import { ISOP_STEPS } from "../src/ui/methods/isopiesticLesson.js";
import { TER_QUIZ } from "../src/ui/methods/twoElectrolyteRulersQuiz.js";
import { TER_STEPS } from "../src/ui/methods/twoElectrolyteRulersLesson.js";
import { EPL_QUIZ } from "../src/ui/methods/electrolytePropertyLedgerQuiz.js";
import { EPL_STEPS } from "../src/ui/methods/electrolytePropertyLedgerLesson.js";
import { EXC_QUIZ } from "../src/ui/methods/excessPropertiesQuiz.js";
import { EXC_STEPS } from "../src/ui/methods/excessPropertiesLesson.js";
import { HEAT_QUIZ } from "../src/ui/methods/heatOfReactionQuiz.js";
import { KINETIC_QUIZ } from "../src/ui/methods/kineticTheoryQuiz.js";
import { HEAT_STEPS } from "../src/ui/methods/heatOfReactionLesson.js";
import { KINETIC_STEPS } from "../src/ui/methods/kineticTheoryLesson.js";
import { CAL_QUIZ } from "../src/ui/methods/calorimetryQuiz.js";
import { CAL_STEPS } from "../src/ui/methods/calorimetryLesson.js";
import { FD_QUIZ } from "../src/ui/methods/freezeDryingQuiz.js";
import { FD_STEPS } from "../src/ui/methods/freezeDryingLesson.js";
import { CRYST_QUIZ } from "../src/ui/methods/crystallizationQuiz.js";
import { CRYST_STEPS } from "../src/ui/methods/crystallizationLesson.js";
import { PRESS_QUIZ, PRESS_STEPS } from "../src/ui/methods/filterPressCycleLesson.js";
import { FilterPressTool } from "../src/ui/methods/FilterPressTool.js";
import { PHASES_QUIZ, PHASES_STEPS } from "../src/ui/methods/howManyPhasesLesson.js";
import { HowManyPhasesTool } from "../src/ui/methods/HowManyPhasesTool.js";
import { TwoRootsTool } from "../src/ui/methods/TwoRootsTool.js";
import { TWO_ROOTS_QUIZ, TWO_ROOTS_STEPS } from "../src/ui/methods/twoRootsLesson.js";
import { GAS_QUIZ, GAS_STEPS } from "../src/ui/methods/gasLineLesson.js";
import { GasLineTool } from "../src/ui/methods/GasLineTool.js";
import { MINLP_QUIZ, MINLP_STEPS } from "../src/ui/methods/minlpLesson.js";
import { MinlpTool } from "../src/ui/methods/MinlpTool.js";
import { OPT_QUIZ_ALL, OPT_STEPS_ALL } from "../src/ui/methods/bayesOpt/optimizersWithBayes.js";
import { StiffChemistryTool } from "../src/ui/methods/StiffChemistryTool.js";
import { IPM_QUIZ, IPM_STEPS } from "../src/ui/methods/interiorPointLesson.js";
import { InteriorPointTool } from "../src/ui/methods/InteriorPointTool.js";
import { OptimizersTool } from "../src/ui/methods/OptimizersTool.js";
import { METHANE_QUIZ, METHANE_STEPS } from "../src/ui/methods/methaneAssemblyLesson.js";
import { MethaneAssemblyTool } from "../src/ui/methods/MethaneAssemblyTool.js";
import { LinearAlgebraTool } from "../src/ui/methods/LinearAlgebraTool.js";
import { LA_QUIZ, LA_STEPS } from "../src/ui/methods/linearAlgebraLesson.js";

import { QP_QUIZ, QP_STEPS } from "../src/ui/methods/activeSetQpLesson.js";
import { ActiveSetQpTool } from "../src/ui/methods/ActiveSetQpTool.js";
import { QN_QUIZ, QN_STEPS } from "../src/ui/methods/quasiNewtonLesson.js";
import { QuasiNewtonTool } from "../src/ui/methods/QuasiNewtonTool.js";

import { ISO_QUIZ, ISO_STEPS } from "../src/ui/methods/adsorptionIsothermsLesson.js";
import { AdsorptionIsothermsTool } from "../src/ui/methods/AdsorptionIsothermsTool.js";

import { PROGRAM_QUIZ, PROGRAM_STEPS } from "../src/ui/methods/optimalTemperatureLesson.js";
import { APPROACH_QUIZ, APPROACH_STEPS } from "../src/ui/methods/approachToEquilibriumLesson.js";
import { ApproachToEquilibriumTool } from "../src/ui/methods/ApproachToEquilibriumTool.js";

import { BATCH_QUIZ, BATCH_STEPS } from "../src/ui/methods/batchAdsorptionLesson.js";
import { BatchAdsorptionTool } from "../src/ui/methods/BatchAdsorptionTool.js";

import { BJERRUM_QUIZ, BJERRUM_STEPS } from "../src/ui/methods/bjerrumLesson.js";
import { BjerrumTool } from "../src/ui/methods/BjerrumTool.js";

import { BODE_QUIZ, BODE_STEPS } from "../src/ui/methods/bodeLesson.js";
import { BodeTool } from "../src/ui/methods/BodeTool.js";

import { BATCH_MEMBRANE_QUIZ, BATCH_MEMBRANE_STEPS } from "../src/ui/methods/batchMembraneLesson.js";

import { BREAKTHROUGH_QUIZ, BREAKTHROUGH_STEPS } from "../src/ui/methods/breakthroughLesson.js";

import { CASE_ASSEMBLY_QUIZ, CASE_ASSEMBLY_STEPS } from "../src/ui/methods/caseAssemblyLesson.js";
import { CaseAssemblyTool } from "../src/ui/methods/CaseAssemblyTool.js";

import { CHROM_QUIZ, CHROM_STEPS } from "../src/ui/methods/chromatographyLesson.js";
import { ChromatographyTool } from "../src/ui/methods/ChromatographyTool.js";

import { COMPRESSION_QUIZ, COMPRESSION_STEPS } from "../src/ui/methods/compressionLesson.js";
import { CompressionTool } from "../src/ui/methods/CompressionTool.js";

import { COLUMN_CONTROL_QUIZ, COLUMN_CONTROL_STEPS } from "../src/ui/methods/columnControlLesson.js";
import { ColumnControlTool } from "../src/ui/methods/ColumnControlTool.js";

import { DP_QUIZ, DP_STEPS } from "../src/ui/methods/databaseToParametersLesson.js";
import { DatabaseToParametersTool } from "../src/ui/methods/DatabaseToParametersTool.js";

import { PATHWAYS_QUIZ, PATHWAYS_STEPS } from "../src/ui/methods/declaredPathwaysLesson.js";
import { DeclaredPathwaysTool } from "../src/ui/methods/DeclaredPathwaysTool.js";

import { DRYING_QUIZ, DRYING_STEPS } from "../src/ui/methods/dryingLesson.js";
import { DryingCurveTool } from "../src/ui/methods/DryingCurveTool.js";

import { EM_QUIZ, EM_STEPS } from "../src/ui/methods/electrolyteModelsLesson.js";
import { ElectrolyteModelsTool } from "../src/ui/methods/ElectrolyteModelsTool.js";

import { EP_QUIZ, EP_STEPS } from "../src/ui/methods/elementPotentialLesson.js";
import { ElementPotentialTool } from "../src/ui/methods/ElementPotentialTool.js";

import { ENTU_QUIZ, ENTU_STEPS } from "../src/ui/methods/epsilonNtuLesson.js";
import { EpsilonNtuTool } from "../src/ui/methods/EpsilonNtuTool.js";

import { LANDSCAPE_QUIZ, LANDSCAPE_STEPS } from "../src/ui/methods/equilibriumLandscapesLesson.js";
import { EquilibriumLandscapesTool } from "../src/ui/methods/EquilibriumLandscapesTool.js";

import { EQ_RB_QUIZ, EQ_RB_STEPS } from "../src/ui/methods/equilibriumOrRateBasedLesson.js";
import { EquilibriumOrRateBasedTool } from "../src/ui/methods/EquilibriumOrRateBasedTool.js";

import { FAST_SLOW_QUIZ, FAST_SLOW_STEPS } from "../src/ui/methods/fastSlowLesson.js";
import { FastSlowTool } from "../src/ui/methods/FastSlowTool.js";

import { FUG_QUIZ, FUG_STEPS } from "../src/ui/methods/fugLesson.js";
import { FugShortcutTool } from "../src/ui/methods/FugShortcutTool.js";

import { FLUID_QUIZ, FLUID_STEPS } from "../src/ui/methods/fluidisedBedsLesson.js";
import { FluidisedBedsTool } from "../src/ui/methods/FluidisedBedsTool.js";

import { GMP_LAYOUT_QUIZ, GMP_LAYOUT_STEPS } from "../src/ui/methods/gmpLayoutLesson.js";
import { GmpLayoutTool } from "../src/ui/methods/GmpLayoutTool.js";

import { KNOW_K_QUIZ, KNOW_K_STEPS } from "../src/ui/methods/knowKLesson.js";
import { KnowKTool } from "../src/ui/methods/KnowKTool.js";

import { HUNTER_NASH_QUIZ, HUNTER_NASH_STEPS } from "../src/ui/methods/hunterNashLesson.js";
import { TieTriangleTool } from "../src/ui/methods/TieTriangleTool.js";

import { LS_QUIZ, LS_STEPS } from "../src/ui/methods/leastSquaresLesson.js";
import { LeastSquaresTool } from "../src/ui/methods/LeastSquaresTool.js";

import { LETDOWN_QUIZ, LETDOWN_STEPS } from "../src/ui/methods/letdownLesson.js";
import { CV_QUIZ, CV_STEPS } from "../src/ui/methods/controlValveLesson.js";
import { CC_QUIZ, CC_STEPS } from "../src/ui/methods/compressorChoiceLesson.js";
import { CompressorChoiceTool } from "../src/ui/methods/CompressorChoiceTool.js";
import { ControlValveTool } from "../src/ui/methods/ControlValveTool.js";
import { CB_QUIZ, CB_STEPS } from "../src/ui/methods/calculatedToBoughtLesson.js";
import { CalculatedToBoughtTool } from "../src/ui/methods/CalculatedToBoughtTool.js";
import { LetdownTool } from "../src/ui/methods/LetdownTool.js";

import { LEVENSPIEL_QUIZ, LEVENSPIEL_STEPS } from "../src/ui/methods/levenspielLesson.js";

import { LIMITING_QUIZ, LIMITING_STEPS } from "../src/ui/methods/limitingReactantLesson.js";
import { LimitingReactantTool } from "../src/ui/methods/LimitingReactantTool.js";

import { KREMSER_QUIZ, KREMSER_STEPS } from "../src/ui/methods/kremserLesson.js";
import { KremserTool } from "../src/ui/methods/KremserTool.js";

import { LUB_SCALEUP_QUIZ, LUB_SCALEUP_STEPS } from "../src/ui/methods/lubScaleupLesson.js";
import { LubScaleupTool } from "../src/ui/methods/LubScaleupTool.js";

import { MATERIALS_QUIZ, MATERIALS_STEPS } from "../src/ui/methods/materialsLesson.js";
import { MaterialsTool } from "../src/ui/methods/MaterialsTool.js";

import { CLAUS_QUIZ, CLAUS_STEPS } from "../src/ui/methods/ClausGibbsTool.js";

import { COSMO_QUIZ, COSMO_STEPS } from "../src/ui/methods/CosmoSacTheoryTool.js";

import { LC_QUIZ, LC_STEPS } from "../src/ui/methods/LocalCompositionTool.js";

import { FLASH_QUIZ, FLASH_STEPS } from "../src/ui/methods/FlashOperatingLineTool.js";
import { POOL_QUIZ, POOL_STEPS } from "../src/ui/methods/poolFireLesson.js";
import { SAFETY_QUIZ, SAFETY_STEPS } from "../src/ui/methods/processSafetyLesson.js";
import { DS_QUIZ, DS_STEPS } from "../src/ui/methods/dataSourcesLesson.js";
import { DataSourcesTool } from "../src/ui/methods/DataSourcesTool.js";
import { ORIGINS_QUIZ, ORIGINS_SECTIONS, PropertyOriginsTool } from "../src/ui/methods/PropertyOriginsTool.js";
import { PropertyTrustTool } from "../src/ui/methods/PropertyTrustTool.js";
import { TRUST_QUIZ, TRUST_STEPS } from "../src/ui/methods/propertyTrustLesson.js";
import { PSYCHRO_QUIZ, PSYCHRO_STEPS } from "../src/ui/methods/psychroLesson.js";
import { PUMP_QUIZ, PUMP_STEPS } from "../src/ui/methods/pumpSystemLesson.js";
import { RAYLEIGH_QUIZ, RAYLEIGH_STEPS } from "../src/ui/methods/rayleighLesson.js";
import { ENTHALPY_QUIZ, ENTHALPY_STEPS } from "../src/ui/methods/reactionEnthalpyLesson.js";
import { ReactionEnthalpyTool } from "../src/ui/methods/ReactionEnthalpyTool.js";
import { RELAXATION_QUIZ, RELAXATION_STEPS } from "../src/ui/methods/relaxationLesson.js";
import { RCM_QUIZ, RCM_STEPS } from "../src/ui/methods/residueCurvesLesson.js";
import { ResidueCurvesTool } from "../src/ui/methods/ResidueCurvesTool.js";
import { COLUMN_DESIGN_QUIZ, COLUMN_DESIGN_STEPS } from "../src/ui/methods/columnDesignLesson.js";
import { ColumnDesignTool } from "../src/ui/methods/ColumnDesignTool.js";
import { FEED_STAGE_QUIZ, FEED_STAGE_STEPS } from "../src/ui/methods/feedStageLesson.js";
import { FeedStageTool } from "../src/ui/methods/FeedStageTool.js";
import { FITTED_LIMITS_QUIZ, FITTED_LIMITS_STEPS } from "../src/ui/methods/fittedModelLimitsLesson.js";
import { FittedModelLimitsTool } from "../src/ui/methods/FittedModelLimitsTool.js";
import { COLUMN_NETWORK_QUIZ, COLUMN_NETWORK_STEPS } from "../src/ui/methods/columnNetworkLesson.js";
import { ColumnNetworkTool } from "../src/ui/methods/ColumnNetworkTool.js";
import { SCREEN_QUIZ, SCREEN_SECTIONS } from "../src/ui/methods/routeScreeningLesson.js";
import { RouteScreeningTool } from "../src/ui/methods/RouteScreeningTool.js";
import { RULES_OF_THUMB_QUIZ, RULES_OF_THUMB_STEPS } from "../src/ui/methods/rulesOfThumbQuiz.js";
import { RulesOfThumbTool } from "../src/ui/methods/RulesOfThumbTool.js";
import { RUN_LOG_QUIZ, RUN_LOG_STEPS } from "../src/ui/methods/runLogLesson.js";
import { RunLogTool } from "../src/ui/methods/RunLogTool.js";
import { SALT_MIXING_QUIZ, SALT_MIXING_STEPS } from "../src/ui/methods/saltMixingLesson.js";
import { SINES_QUIZ, SINES_STEPS } from "../src/ui/methods/sinesPtaLesson.js";
import { SLE_QUIZ, SLE_STEPS } from "../src/ui/methods/slePairLesson.js";
import { SOLVENT_QUIZ, SOLVENT_STEPS } from "../src/ui/methods/solventMixtureLesson.js";
import { SOLVENT_SCREEN_QUIZ, SOLVENT_SCREEN_STEPS } from "../src/ui/methods/solventScreenLesson.js";
import { SOURWATER_QUIZ, SOURWATER_STEPS, SourWaterTool } from "../src/ui/methods/SourWaterTool.js";
import { SYNGAS_QUIZ, SYNGAS_STEPS } from "../src/ui/methods/syngasLesson.js";
import { SyngasTool } from "../src/ui/methods/SyngasTool.js";
import { TEAR_QUIZ, TEAR_STEPS } from "../src/ui/methods/tearLesson.js";
import { TearStreamsTool } from "../src/ui/methods/TearStreamsTool.js";
import { THERMOMETER_QUIZ, THERMOMETER_STEPS } from "../src/ui/methods/ThermometerTrustTool.js";
import { THIELE_QUIZ, THIELE_STEPS } from "../src/ui/methods/thieleLesson.js";
import { UNIFAC_QUIZ, UNIFAC_STEPS, UnifacTheoryTool } from "../src/ui/methods/UnifacTheoryTool.js";
import { VAN_HEERDEN_QUIZ, VAN_HEERDEN_STEPS } from "../src/ui/methods/vanHeerdenLesson.js";
import { WEGSTEIN_QUIZ, WEGSTEIN_STEPS } from "../src/ui/methods/wegsteinLesson.js";
import { WHAT_IS_ENTROPY_QUIZ, WHAT_IS_ENTROPY_STEPS, WhatIsEntropyTool } from "../src/ui/methods/WhatIsEntropyTool.js";
import { WHAT_IS_EXERGY_QUIZ, WHAT_IS_EXERGY_STEPS, WhatIsExergyTool } from "../src/ui/methods/WhatIsExergyTool.js";
import { WHAT_IS_TEMPERATURE_QUIZ, WHAT_IS_TEMPERATURE_STEPS, WhatIsTemperatureTool } from "../src/ui/methods/WhatIsTemperatureTool.js";
import { MERKEL_QUIZ, MERKEL_STEPS } from "../src/ui/methods/merkelLesson.js";
import { OFMU_QUIZ, OFMU_STEPS } from "../src/ui/methods/oneFluxManyUnitsLesson.js";
import { OT_QUIZ, OT_STEPS } from "../src/ui/methods/openMolecularToolsLesson.js";
import { OpenMolecularToolsTool } from "../src/ui/methods/OpenMolecularToolsTool.js";
import { PANEL_QUIZ, PANEL_STEPS } from "../src/ui/methods/operatorPanelsLesson.js";
import { OperatorPanelsTool } from "../src/ui/methods/OperatorPanelsTool.js";
import { OVERPRESSURE_QUIZ, OVERPRESSURE_STEPS } from "../src/ui/methods/overpressureLesson.js";
import { PCSAFT_QUIZ, PCSAFT_STEPS, PcSaftTheoryTool } from "../src/ui/methods/PcSaftTheoryTool.js";
import { PINCH_QUIZ, PINCH_STEPS } from "../src/ui/methods/pinchLesson.js";
import { UTILITIES_QUIZ, UTILITIES_STEPS } from "../src/ui/methods/utilitiesHeatLesson.js";
import { UtilitiesHeatQualityTool } from "../src/ui/methods/UtilitiesHeatQualityTool.js";
import { PLANT_LAYOUT_QUIZ, PLANT_LAYOUT_STEPS } from "../src/ui/methods/plantLayoutLesson.js";
import { PONCHON_QUIZ, PONCHON_STEPS } from "../src/ui/methods/ponchonLesson.js";
import { MACHINE_QUIZ } from "../src/ui/methods/machineStagesQuiz.js";
import { MACHINE_STEPS } from "../src/ui/methods/machineStagesLesson.js";
import { STEAM_EQUIPMENT_QUIZ } from "../src/ui/methods/steamCycleEquipmentQuiz.js";
import { STEAM_EQUIPMENT_STEPS } from "../src/ui/methods/steamCycleEquipmentLesson.js";
import { STAGES_QUIZ } from "../src/ui/methods/stagesToHardwareQuiz.js";
import { STAGES_STEPS } from "../src/ui/methods/stagesToHardwareLesson.js";
import { HEN_QUIZ, HEN_STEPS } from "../src/ui/methods/henNetworkLesson.js";
import { USEFUL_QUIZ, USEFUL_STEPS } from "../src/ui/methods/usefulModelLesson.js";
import { MILLING_QUIZ, MILLING_STEPS } from "../src/ui/methods/particleSizeMillingLesson.js";
import { CYCLONES_QUIZ } from "../src/ui/methods/cyclonesQuiz.js";
import { CYCLONES_STEPS } from "../src/ui/methods/cyclonesLesson.js";
import { SEPARATION_QUIZ } from "../src/ui/methods/solidLiquidSeparationQuiz.js";
import { SEPARATION_STEPS } from "../src/ui/methods/solidLiquidSeparationLesson.js";
import { WATER_QUIZ, WATER_STEPS } from "../src/ui/methods/waterNetworkLesson.js";
import { GLOBAL_QUIZ, GLOBAL_STEPS } from "../src/ui/methods/globalOptimisationLesson.js";

const GUI = new URL("../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, GUI), "utf-8");

interface QuizEntry {
  quiz: readonly QuizQuestion[];
  quizName: string;
  lesson: readonly QuizStepRef[];
  lessonName: string;
  /** The file (under gui/) that draws the quiz. */
  file: string;
  /** The tool's component, when it renders in the node environment. */
  tool?: FunctionComponent;
  /** A named exception to the 3-5 options rule. */
  minOptions?: { n: number; why: string };
  /** A named exception to the 4-7 questions rule. */
  maxQuestions?: { n: number; why: string };
}

/** THE COVERAGE REQUIREMENT: the tools that must end with a quiz. */
const QUIZZES: Partial<Record<MethodToolId, QuizEntry>> = {
  //  C535 handbook form: no `tool` here; tests/whichTowel.test.ts renders the chapter and
  //  finds every problem under "Problems" (check (d) there).
  "equilibrium-moisture": {
    quiz: TOWEL_QUIZ, quizName: "TOWEL_QUIZ",
    lesson: TOWEL_STEPS, lessonName: "TOWEL_STEPS",
    file: "src/ui/methods/WhichTowelTool.tsx",
  },
  "dryer-diagnosis": {
    quiz: WHY_QUIZ, quizName: "WHY_QUIZ",
    lesson: WHY_STEPS, lessonName: "WHY_STEPS",
    file: "src/ui/methods/WhyDidItNotDryTool.tsx", tool: WhyDidItNotDryTool,
  },
  "isopiestic-method": {
    quiz: ISOP_QUIZ, quizName: "ISOP_QUIZ", lesson: ISOP_STEPS, lessonName: "ISOP_STEPS",
    file: "src/ui/methods/IsopiesticMethodTool.tsx",
  },
  "two-electrolyte-rulers": {
    quiz: TER_QUIZ, quizName: "TER_QUIZ", lesson: TER_STEPS, lessonName: "TER_STEPS",
    file: "src/ui/methods/TwoElectrolyteRulersTool.tsx",
  },
  "electrolyte-property-ledger": {
    quiz: EPL_QUIZ, quizName: "EPL_QUIZ", lesson: EPL_STEPS, lessonName: "EPL_STEPS",
    file: "src/ui/methods/ElectrolytePropertyLedgerTool.tsx",
  },
  "excess-properties": {
    quiz: EXC_QUIZ, quizName: "EXC_QUIZ", lesson: EXC_STEPS, lessonName: "EXC_STEPS",
    file: "src/ui/methods/ExcessPropertiesTool.tsx",
  },
  "heat-of-reaction": {
    quiz: HEAT_QUIZ, quizName: "HEAT_QUIZ", lesson: HEAT_STEPS, lessonName: "HEAT_STEPS",
    file: "src/ui/methods/HeatOfReactionTool.tsx",
  },
  "kinetic-theory": {
    quiz: KINETIC_QUIZ, quizName: "KINETIC_QUIZ", lesson: KINETIC_STEPS, lessonName: "KINETIC_STEPS",
    file: "src/ui/methods/KineticTheoryTool.tsx",
  },
  "calorimetry": {
    quiz: CAL_QUIZ, quizName: "CAL_QUIZ", lesson: CAL_STEPS, lessonName: "CAL_STEPS",
    file: "src/ui/methods/CalorimetryTool.tsx",
  },
  "freeze-drying": {
    quiz: FD_QUIZ, quizName: "FD_QUIZ", lesson: FD_STEPS, lessonName: "FD_STEPS",
    file: "src/ui/methods/FreezeDryingTool.tsx",
  },
  "crystallization": {
    quiz: CRYST_QUIZ, quizName: "CRYST_QUIZ", lesson: CRYST_STEPS, lessonName: "CRYST_STEPS",
    file: "src/ui/methods/CrystallizationTool.tsx",
  },
  "filter-press-cycle": {
    quiz: PRESS_QUIZ, quizName: "PRESS_QUIZ",
    lesson: PRESS_STEPS, lessonName: "PRESS_STEPS",
    file: "src/ui/methods/FilterPressTool.tsx", tool: FilterPressTool,
  },
  "gas-line": {
    quiz: GAS_QUIZ, quizName: "GAS_QUIZ",
    lesson: GAS_STEPS, lessonName: "GAS_STEPS",
    file: "src/ui/methods/GasLineTool.tsx", tool: GasLineTool,
  },
  "how-many-phases": {
    quiz: PHASES_QUIZ, quizName: "PHASES_QUIZ",
    lesson: PHASES_STEPS, lessonName: "PHASES_STEPS",
    file: "src/ui/methods/HowManyPhasesTool.tsx", tool: HowManyPhasesTool,
    maxQuestions: { n: 10, why: "C550 S4: the six questions of the page keep their ids; three on the certificate (search against proof, the floor of a box, the certificate's point against the converged minimum) and one on the two routes of the liquid-liquid flash are added" },
  },
  "two-roots": {
    quiz: TWO_ROOTS_QUIZ, quizName: "TWO_ROOTS_QUIZ",
    lesson: TWO_ROOTS_STEPS, lessonName: "TWO_ROOTS_STEPS",
    file: "src/ui/methods/TwoRootsTool.tsx", tool: TwoRootsTool,
  },
  optimizers: {
    quiz: OPT_QUIZ_ALL, quizName: "OPT_QUIZ_ALL",
    lesson: OPT_STEPS_ALL, lessonName: "OPT_STEPS_ALL",
    file: "src/ui/methods/OptimizersTool.tsx", tool: OptimizersTool,
    maxQuestions: { n: 23, why: "C499, C535, C587, C1012: the chapter carries four lessons: the three optimisers with their quantitative problems (10 questions), the Bayesian sections (5), the closing group on MADS in blocks, the quadratic search and the relaxed stage count (3) and the group on the optimality conditions (5)" },
  },
  minlp: {
    quiz: MINLP_QUIZ, quizName: "MINLP_QUIZ",
    lesson: MINLP_STEPS, lessonName: "MINLP_STEPS",
    file: "src/ui/methods/MinlpTool.tsx", tool: MinlpTool,
  },
  "stiff-chemistry": {
    quiz: SC_QUIZ, quizName: "SC_QUIZ",
    lesson: SC_STEPS, lessonName: "SC_STEPS",
    file: "src/ui/methods/StiffChemistryTool.tsx", tool: StiffChemistryTool,
  },
  "interior-point": {
    quiz: IPM_QUIZ, quizName: "IPM_QUIZ",
    lesson: IPM_STEPS, lessonName: "IPM_STEPS",
    file: "src/ui/methods/InteriorPointTool.tsx", tool: InteriorPointTool,
  },
  "methane-assembly": {
    quiz: METHANE_QUIZ, quizName: "METHANE_QUIZ",
    lesson: METHANE_STEPS, lessonName: "METHANE_STEPS",
    file: "src/ui/methods/MethaneAssemblyTool.tsx", tool: MethaneAssemblyTool,
  },
  "four-ways-mixture": {
    quiz: FOUR_WAYS_QUIZ, quizName: "FOUR_WAYS_QUIZ",
    lesson: FOUR_WAYS_STEPS, lessonName: "FOUR_WAYS_STEPS",
    file: "src/ui/methods/FourWaysMixtureTool.tsx", tool: FourWaysMixtureTool,
  },
  "standard-state": {
    quiz: STANDARD_STATE_QUIZ, quizName: "STANDARD_STATE_QUIZ",
    lesson: STANDARD_STATE_STEPS, lessonName: "STANDARD_STATE_STEPS",
    file: "src/ui/methods/StandardStateTool.tsx", tool: StandardStateTool,
    minOptions: { n: 2, why: "C32's six questions are Yes/No, as the brief asked" },
  },
  mccabe: {
    quiz: MCCABE_QUIZ, quizName: "MCCABE_QUIZ",
    lesson: MCCABE_STEPS, lessonName: "MCCABE_STEPS",
    file: "src/ui/methods/McCabeTool.tsx",
  },
  "data-reconciliation": {
    quiz: DR_QUIZ, quizName: "DR_QUIZ", lesson: DR_STEPS, lessonName: "DR_STEPS",
    file: "src/ui/methods/DataReconciliationTool.tsx", tool: DataReconciliationTool,
  },
  "dimensionless-groups": {
    quiz: DIMENSIONLESS_QUIZ, quizName: "DIMENSIONLESS_QUIZ",
    lesson: DIMENSIONLESS_STEPS, lessonName: "DIMENSIONLESS_STEPS",
    file: "src/ui/methods/DimensionlessGroupsTool.tsx", tool: DimensionlessGroupsTool,
  },
  "correlation-simplicity": {
    quiz: SIMPLICITY_QUIZ, quizName: "SIMPLICITY_QUIZ",
    lesson: SIMPLICITY_STEPS, lessonName: "SIMPLICITY_STEPS",
    file: "src/ui/methods/CorrelationSimplicityTool.tsx", tool: CorrelationSimplicityTool,
  },
  bund: {
    quiz: BUND_QUIZ, quizName: "BUND_QUIZ", lesson: BUND_STEPS, lessonName: "BUND_STEPS",
    file: "src/ui/methods/BundTool.tsx", tool: BundTool,
  },
  "reactor-ladder": {
    quiz: LADDER_QUIZ, quizName: "LADDER_QUIZ",
    lesson: LADDER_STEPS, lessonName: "LADDER_STEPS",
    file: "src/ui/methods/ReactorLadderTool.tsx", tool: ReactorLadderTool,
  },
  "front-end-loading": {
    quiz: FEL_QUIZ, quizName: "FEL_QUIZ", lesson: FEL_STEPS, lessonName: "FEL_STEPS",
    file: "src/ui/methods/FrontEndLoadingTool.tsx", tool: FrontEndLoadingTool,
    maxQuestions: { n: 11, why: "C535 handbook chapter: the six questions of the earlier page keep their ids, five numerical problems are added with their answers" },
  },
  "ip-strategy": {
    quiz: IP_QUIZ, quizName: "IP_QUIZ", lesson: IP_STEPS, lessonName: "IP_STEPS",
    file: "src/ui/methods/IpStrategyTool.tsx", tool: IpStrategyTool,
    maxQuestions: { n: 12, why: "C535 handbook chapter: the seven questions of the earlier page keep their ids, five numerical problems on the filing clock and the salt passage are added with their answers" },
  },
  "tree-of-chemistry": {
    quiz: TREE_QUIZ, quizName: "TREE_QUIZ", lesson: TREE_STEPS, lessonName: "TREE_STEPS",
    file: "src/ui/methods/TreeOfChemistryTool.tsx", tool: TreeOfChemistryTool,
    maxQuestions: { n: 9, why: "C1075: the seven problems of the chapter keep their ids, and the section on the families of routes adds two" },
  },
  "patent-expiry": {
    quiz: PATENT_QUIZ, quizName: "PATENT_QUIZ", lesson: PATENT_STEPS, lessonName: "PATENT_STEPS",
    file: "src/ui/methods/PatentExpiryTool.tsx", tool: PatentExpiryTool,
    maxQuestions: { n: 9, why: "C535 handbook chapter: the five questions of the earlier page keep their ids, four numerical problems are added with their answers" },
  },
  "economics-errors": {
    quiz: ECON_ERRORS_QUIZ, quizName: "ECON_ERRORS_QUIZ", lesson: ECON_ERRORS_STEPS, lessonName: "ECON_ERRORS_STEPS",
    file: "src/ui/methods/EconomicsErrorsTool.tsx", tool: EconomicsErrorsTool,
  },
  "plant-running-cost": {
    quiz: PLANT_RUN_QUIZ, quizName: "PLANT_RUN_QUIZ", lesson: PLANT_RUN_STEPS, lessonName: "PLANT_RUN_STEPS",
    file: "src/ui/methods/PlantRunTool.tsx", tool: PlantRunTool,
  },
  "site-process-price": {
    quiz: SITE_PROCESS_PRICE_QUIZ, quizName: "SITE_PROCESS_PRICE_QUIZ", lesson: SITE_PROCESS_PRICE_STEPS, lessonName: "SITE_PROCESS_PRICE_STEPS",
    file: "src/ui/methods/SiteProcessPriceTool.tsx", tool: SiteProcessPriceTool,
    maxQuestions: { n: 10, why: "C535 handbook chapter: the six questions of the earlier page keep their ids, four numerical problems (crossing weight, yield, cycle and scale, shelf price) are added with their answers" },
  },
  "demand-forecast": {
    quiz: DEMAND_QUIZ, quizName: "DEMAND_QUIZ", lesson: DEMAND_STEPS, lessonName: "DEMAND_STEPS",
    file: "src/ui/methods/DemandForecastTool.tsx", tool: DemandForecastTool,
    maxQuestions: { n: 9, why: "C535 handbook chapter: the five questions of the earlier page keep their ids, four numerical problems (least-squares slope and forecast, dose count, logistic share, whole lots) are added with their answers" },
  },
  "sentence-to-decision": {
    quiz: SD_QUIZ, quizName: "SD_QUIZ", lesson: SD_STEPS, lessonName: "SD_STEPS",
    file: "src/ui/methods/SentenceToDecisionTool.tsx", tool: SentenceToDecisionTool,
  },
  "campaign-plan": {
    quiz: CAMPAIGN_PLAN_QUIZ, quizName: "CAMPAIGN_PLAN_QUIZ", lesson: CAMPAIGN_PLAN_STEPS, lessonName: "CAMPAIGN_PLAN_STEPS",
    file: "src/ui/methods/CampaignPlanTool.tsx", tool: CampaignPlanTool,
  },
  "transfer-unit": {
    quiz: TRANSFER_UNIT_QUIZ, quizName: "TRANSFER_UNIT_QUIZ", lesson: TRANSFER_UNIT_STEPS, lessonName: "TRANSFER_UNIT_STEPS",
    file: "src/ui/methods/TransferUnitTool.tsx", tool: TransferUnitTool,
  },
  "adsorbent-selection": {
    quiz: ADS_SEL_QUIZ, quizName: "ADS_SEL_QUIZ", lesson: ADS_SEL_STEPS, lessonName: "ADS_SEL_STEPS",
    file: "src/ui/methods/AdsorbentSelectionTool.tsx", tool: AdsorbentSelectionTool,
  },
  "linear-algebra-without-pain": {
    quiz: LA_QUIZ, quizName: "LA_QUIZ", lesson: LA_STEPS, lessonName: "LA_STEPS",
    file: "src/ui/methods/LinearAlgebraTool.tsx", tool: LinearAlgebraTool,
    maxQuestions: { n: 11, why: "C652: the seven problems of the page keep their ids; four are added that test the four sentences (Newton in one unknown, the step length from the curvature, a saddle from the Hessian's eigenvalues, why a forced bowl is not cheating)" },
  },
  //  No `tool`: its figures need Plotly, which does not load under node; the
  //  rendered quiz is checked in stackDispersion.test.ts, with the plot mocked.
  "stack-dispersion": {
    quiz: STACK_QUIZ, quizName: "STACK_QUIZ", lesson: STACK_STEPS, lessonName: "STACK_STEPS",
    file: "src/ui/methods/StackDispersionTool.tsx",
  },
  "plant-cost": {
    quiz: PLANT_COST_QUIZ, quizName: "PLANT_COST_QUIZ", lesson: PLANT_COST_STEPS, lessonName: "PLANT_COST_STEPS",
    file: "src/ui/methods/PlantCostTool.tsx", tool: PlantCostTool,
  },
  "dryer-selection": {
    quiz: DRYER_SELECTION_QUIZ, quizName: "DRYER_SELECTION_QUIZ",
    lesson: DRYER_SELECTION_STEPS, lessonName: "DRYER_SELECTION_STEPS",
    file: "src/ui/methods/DryerSelectionTool.tsx", tool: DryerSelectionTool,
  },
  "loop-placement": {
    quiz: LOOP_PLACEMENT_QUIZ, quizName: "LOOP_PLACEMENT_QUIZ",
    lesson: LOOP_PLACEMENT_STEPS, lessonName: "LOOP_PLACEMENT_STEPS",
    file: "src/ui/methods/LoopPlacementTool.tsx", tool: LoopPlacementTool,
  },
  "fault-diagnosis": {
    quiz: FAULT_DIAGNOSIS_QUIZ, quizName: "FAULT_DIAGNOSIS_QUIZ",
    lesson: FAULT_DIAGNOSIS_STEPS, lessonName: "FAULT_DIAGNOSIS_STEPS",
    file: "src/ui/methods/FaultDiagnosisTool.tsx", tool: FaultDiagnosisTool,
  },
  "active-set-qp": {
    quiz: QP_QUIZ, quizName: "QP_QUIZ", lesson: QP_STEPS, lessonName: "QP_STEPS",
    file: "src/ui/methods/ActiveSetQpTool.tsx", tool: ActiveSetQpTool,
    maxQuestions: { n: 9, why: "C535 handbook chapter: the four questions of the earlier page keep their ids, five numerical problems are added" },
  },
  "quasi-newton": {
    quiz: QN_QUIZ, quizName: "QN_QUIZ", lesson: QN_STEPS, lessonName: "QN_STEPS",
    file: "src/ui/methods/QuasiNewtonTool.tsx", tool: QuasiNewtonTool,
  },
  "adsorption-isotherms": {
    quiz: ISO_QUIZ, quizName: "ISO_QUIZ", lesson: ISO_STEPS, lessonName: "ISO_STEPS",
    file: "src/ui/methods/AdsorptionIsothermsTool.tsx", tool: AdsorptionIsothermsTool,
  },
  "approach-to-equilibrium": {
    quiz: APPROACH_QUIZ, quizName: "APPROACH_QUIZ", lesson: APPROACH_STEPS, lessonName: "APPROACH_STEPS",
    file: "src/ui/methods/ApproachToEquilibriumTool.tsx", tool: ApproachToEquilibriumTool,
  },
  "optimal-temperature": {
    quiz: PROGRAM_QUIZ, quizName: "PROGRAM_QUIZ", lesson: PROGRAM_STEPS, lessonName: "PROGRAM_STEPS",
    file: "src/ui/methods/OptimalTemperatureTool.tsx",
  },
  "batch-adsorption": {
    quiz: BATCH_QUIZ, quizName: "BATCH_QUIZ", lesson: BATCH_STEPS, lessonName: "BATCH_STEPS",
    file: "src/ui/methods/BatchAdsorptionTool.tsx", tool: BatchAdsorptionTool,
  },
  bjerrum: {
    quiz: BJERRUM_QUIZ, quizName: "BJERRUM_QUIZ", lesson: BJERRUM_STEPS, lessonName: "BJERRUM_STEPS",
    file: "src/ui/methods/BjerrumTool.tsx", tool: BjerrumTool,
  },
  "economics-from-zero": {
    quiz: EFZ_QUIZ, quizName: "EFZ_QUIZ", lesson: EFZ_STEPS, lessonName: "EFZ_STEPS",
    file: "src/ui/methods/EconomicsFromZeroTool.tsx", tool: EconomicsFromZeroTool,
  },
  "chemical-network": {
    quiz: NETWORK_QUIZ, quizName: "NETWORK_QUIZ", lesson: NETWORK_STEPS, lessonName: "NETWORK_STEPS",
    file: "src/ui/methods/ChemicalNetworkTool.tsx", tool: ChemicalNetworkTool,
  },
  "chemical-competition": {
    quiz: COMPETITION_QUIZ, quizName: "COMPETITION_QUIZ", lesson: COMPETITION_STEPS, lessonName: "COMPETITION_STEPS",
    file: "src/ui/methods/ChemicalCompetitionTool.tsx", tool: ChemicalCompetitionTool,
    maxQuestions: { n: 11, why: "C1000 K2+K3: the four questions of steps 1-6 keep their ids; seven are added for the capital exponent, the variable share, the formula price, take-or-pay, the delivered cost, the import parity and the royalty row, each computed by a page function" },
  },
  "choosing-a-model": {
    quiz: CHOOSING_QUIZ, quizName: "CHOOSING_QUIZ", lesson: CHOOSING_STEPS, lessonName: "CHOOSING_STEPS",
    file: "src/ui/methods/ChoosingAModelTool.tsx",
  },
  "orders-of-magnitude": {
    quiz: ORDERS_QUIZ, quizName: "ORDERS_QUIZ", lesson: ORDERS_STEPS, lessonName: "ORDERS_STEPS",
    file: "src/ui/methods/OrdersOfMagnitudeTool.tsx", tool: OrdersOfMagnitudeTool,
  },
  "logic-and-measurement": {
    quiz: LOGIC_QUIZ, quizName: "LOGIC_QUIZ", lesson: LOGIC_STEPS, lessonName: "LOGIC_STEPS",
    file: "src/ui/methods/LogicAndMeasurementTool.tsx", tool: LogicAndMeasurementTool,
  },
  "recycle-and-purge": {
    quiz: RECYCLE_QUIZ, quizName: "RECYCLE_QUIZ", lesson: RECYCLE_STEPS, lessonName: "RECYCLE_STEPS",
    file: "src/ui/methods/RecycleAndPurgeTool.tsx", tool: RecycleAndPurgeTool,
  },
  "tank-response": {
    quiz: TANK_QUIZ, quizName: "TANK_QUIZ", lesson: TANK_STEPS, lessonName: "TANK_STEPS",
    file: "src/ui/methods/TankResponseTool.tsx", tool: TankResponseTool,
  },
  "machine-stages": {
    quiz: MACHINE_QUIZ, quizName: "MACHINE_QUIZ", lesson: MACHINE_STEPS, lessonName: "MACHINE_STEPS",
    file: "src/ui/methods/MachineStagesTool.tsx",
  },
  "steam-cycle-equipment": {
    quiz: STEAM_EQUIPMENT_QUIZ, quizName: "STEAM_EQUIPMENT_QUIZ", lesson: STEAM_EQUIPMENT_STEPS, lessonName: "STEAM_EQUIPMENT_STEPS",
    file: "src/ui/methods/SteamCycleEquipmentTool.tsx",
    maxQuestions: { n: 12, why: "C1005 S2: a handbook chapter of three machines (boiler, condensers, deaerator), one question for each result a step reads off a recorded run" },
  },
  "stages-to-hardware": {
    quiz: STAGES_QUIZ, quizName: "STAGES_QUIZ", lesson: STAGES_STEPS, lessonName: "STAGES_STEPS",
    file: "src/ui/methods/StagesToHardwareTool.tsx",
    maxQuestions: { n: 9, why: "C755 A3: nine questions, one for each hardware decision of the chapter, every key computed from a golden row" },
  },
  "heat-exchanger-network": {
    quiz: HEN_QUIZ, quizName: "HEN_QUIZ", lesson: HEN_STEPS, lessonName: "HEN_STEPS",
    file: "src/ui/methods/HeatExchangerNetworkTool.tsx",
  },
  "useful-model": {
    quiz: USEFUL_QUIZ, quizName: "USEFUL_QUIZ", lesson: USEFUL_STEPS, lessonName: "USEFUL_STEPS",
    file: "src/ui/methods/UsefulModelTool.tsx",
  },
  "particle-size-milling": {
    quiz: MILLING_QUIZ, quizName: "MILLING_QUIZ", lesson: MILLING_STEPS, lessonName: "MILLING_STEPS",
    file: "src/ui/methods/ParticleSizeMillingTool.tsx",
  },
  "cyclones": {
    quiz: CYCLONES_QUIZ, quizName: "CYCLONES_QUIZ", lesson: CYCLONES_STEPS, lessonName: "CYCLONES_STEPS",
    file: "src/ui/methods/CyclonesTool.tsx",
  },
  "solid-liquid-separation": {
    quiz: SEPARATION_QUIZ, quizName: "SEPARATION_QUIZ", lesson: SEPARATION_STEPS, lessonName: "SEPARATION_STEPS",
    file: "src/ui/methods/SolidLiquidSeparationTool.tsx",
  },
  "water-network": {
    quiz: WATER_QUIZ, quizName: "WATER_QUIZ", lesson: WATER_STEPS, lessonName: "WATER_STEPS",
    file: "src/ui/methods/WaterNetworkTool.tsx",
  },
  "global-optimisation": {
    quiz: GLOBAL_QUIZ, quizName: "GLOBAL_QUIZ", lesson: GLOBAL_STEPS, lessonName: "GLOBAL_STEPS",
    file: "src/ui/methods/GlobalOptimisationTool.tsx",
  },
  "heat-pump-cycle": {
    quiz: HEATPUMP_QUIZ, quizName: "HEATPUMP_QUIZ", lesson: HEATPUMP_STEPS, lessonName: "HEATPUMP_STEPS",
    file: "src/ui/methods/HeatPumpCycleTool.tsx",
  },
  "cold-from-heat": {
    quiz: COLD_QUIZ, quizName: "COLD_QUIZ", lesson: COLD_STEPS, lessonName: "COLD_STEPS",
    file: "src/ui/methods/ColdFromHeatTool.tsx",
  },
  "operating-window": {
    quiz: WINDOW_QUIZ, quizName: "WINDOW_QUIZ", lesson: WINDOW_STEPS, lessonName: "WINDOW_STEPS",
    file: "src/ui/methods/OperatingWindowTool.tsx",
  },
  "column-convergence": {
    quiz: CONVERGENCE_QUIZ, quizName: "CONVERGENCE_QUIZ", lesson: CONVERGENCE_STEPS, lessonName: "CONVERGENCE_STEPS",
    file: "src/ui/methods/ColumnConvergenceTool.tsx",
  },
  "effluent-treatment": {
    quiz: EFFLUENT_QUIZ, quizName: "EFFLUENT_QUIZ", lesson: EFFLUENT_STEPS, lessonName: "EFFLUENT_STEPS",
    file: "src/ui/methods/EffluentTreatmentTool.tsx",
  },
  "vacuum-system": {
    quiz: VACUUM_QUIZ, quizName: "VACUUM_QUIZ", lesson: VACUUM_STEPS, lessonName: "VACUUM_STEPS",
    file: "src/ui/methods/VacuumSystemTool.tsx",
  },
  "gas-emissions": {
    quiz: EMISSION_QUIZ, quizName: "EMISSION_QUIZ", lesson: EMISSION_STEPS, lessonName: "EMISSION_STEPS",
    file: "src/ui/methods/GasEmissionsTool.tsx",
  },
  "absorption-chiller": {
    quiz: CHILLER_QUIZ, quizName: "CHILLER_QUIZ", lesson: CHILLER_STEPS, lessonName: "CHILLER_STEPS",
    file: "src/ui/methods/AbsorptionChillerTool.tsx",
  },
  "uf-optimal-control": {
    quiz: UFOC_QUIZ, quizName: "UFOC_QUIZ", lesson: UFOC_STEPS, lessonName: "UFOC_STEPS",
    file: "src/ui/methods/UfOptimalControlTool.tsx",
  },
  "titration-curve": {
    quiz: TITRATION_QUIZ, quizName: "TITRATION_QUIZ", lesson: TITRATION_STEPS, lessonName: "TITRATION_STEPS",
    file: "src/ui/methods/TitrationCurveTool.tsx",
  },
  "model-fitting": {
    quiz: FITTING_QUIZ, quizName: "FITTING_QUIZ", lesson: FITTING_STEPS, lessonName: "FITTING_STEPS",
    file: "src/ui/methods/ModelFittingTool.tsx",
  },
  "networks-in-thermodynamics": {
    quiz: NETWORKS_QUIZ, quizName: "NETWORKS_QUIZ", lesson: NETWORKS_STEPS, lessonName: "NETWORKS_STEPS",
    file: "src/ui/methods/NetworksInThermodynamicsTool.tsx",
  },
  "layers-of-protection": {
    quiz: LAYERS_QUIZ, quizName: "LAYERS_QUIZ", lesson: LAYERS_STEPS, lessonName: "LAYERS_STEPS",
    file: "src/ui/methods/LayersOfProtectionTool.tsx",
  },
  "plant-test": {
    quiz: PLANT_TEST_QUIZ, quizName: "PLANT_TEST_QUIZ", lesson: PLANT_TEST_STEPS, lessonName: "PLANT_TEST_STEPS",
    file: "src/ui/methods/PlantTestTool.tsx",
  },
  "film-coefficient": {
    quiz: FILM_QUIZ, quizName: "FILM_QUIZ", lesson: FILM_STEPS, lessonName: "FILM_STEPS",
    file: "src/ui/methods/FilmCoefficientTool.tsx",
  },
  "velocity-profile": {
    quiz: PROFILE_QUIZ, quizName: "PROFILE_QUIZ", lesson: PROFILE_STEPS, lessonName: "PROFILE_STEPS",
    file: "src/ui/methods/VelocityProfileTool.tsx",
  },
  "plant-historian": {
    quiz: PLANT_HISTORIAN_QUIZ, quizName: "PLANT_HISTORIAN_QUIZ", lesson: PLANT_HISTORIAN_STEPS, lessonName: "PLANT_HISTORIAN_STEPS",
    file: "src/ui/methods/PlantHistorianTool.tsx",
  },
  "loop-instruments": {
    quiz: LOOP_INSTRUMENTS_QUIZ, quizName: "LOOP_INSTRUMENTS_QUIZ", lesson: LOOP_INSTRUMENTS_STEPS, lessonName: "LOOP_INSTRUMENTS_STEPS",
    file: "src/ui/methods/LoopInstrumentsTool.tsx",
  },
  "quality-control": {
    quiz: QUALITY_QUIZ, quizName: "QUALITY_QUIZ", lesson: QUALITY_STEPS, lessonName: "QUALITY_STEPS",
    file: "src/ui/methods/QualityControlTool.tsx",
  },
  "biorefinery-reactions": {
    quiz: BIOREFINERY_QUIZ, quizName: "BIOREFINERY_QUIZ", lesson: BIOREFINERY_STEPS, lessonName: "BIOREFINERY_STEPS",
    file: "src/ui/methods/BiorefineryReactionsTool.tsx",
  },
  "reactive-absorption": {
    quiz: REACTIVE_QUIZ, quizName: "REACTIVE_QUIZ", lesson: REACTIVE_STEPS, lessonName: "REACTIVE_STEPS",
    file: "src/ui/methods/ReactiveAbsorptionTool.tsx",
    maxQuestions: { n: 8, why: "C677: the seven questions of the page keep their ids, and the section between the film and the bulk adds one" },
  },
  "diffusion-and-films": {
    quiz: DIFFUSION_QUIZ, quizName: "DIFFUSION_QUIZ", lesson: DIFFUSION_STEPS, lessonName: "DIFFUSION_STEPS",
    file: "src/ui/methods/DiffusionFilmsTool.tsx",
  },
  "extractor-hardware": {
    quiz: EXTRACTOR_QUIZ, quizName: "EXTRACTOR_QUIZ", lesson: EXTRACTOR_STEPS, lessonName: "EXTRACTOR_STEPS",
    file: "src/ui/methods/ExtractorHardwareTool.tsx",
  },
  "condensing-through-air": {
    quiz: CONDENSING_QUIZ, quizName: "CONDENSING_QUIZ", lesson: CONDENSING_STEPS, lessonName: "CONDENSING_STEPS",
    file: "src/ui/methods/CondensingThroughAirTool.tsx",
  },
  "steam-distillation": {
    quiz: STEAMDIST_QUIZ, quizName: "STEAMDIST_QUIZ", lesson: STEAMDIST_STEPS, lessonName: "STEAMDIST_STEPS",
    file: "src/ui/methods/SteamDistillationTool.tsx",
  },
  bode: {
    quiz: BODE_QUIZ, quizName: "BODE_QUIZ", lesson: BODE_STEPS, lessonName: "BODE_STEPS",
    file: "src/ui/methods/BodeTool.tsx", tool: BodeTool,
  },
  "batch-membrane": {
    quiz: BATCH_MEMBRANE_QUIZ, quizName: "BATCH_MEMBRANE_QUIZ", lesson: BATCH_MEMBRANE_STEPS, lessonName: "BATCH_MEMBRANE_STEPS",
    file: "src/ui/methods/BatchMembraneTool.tsx",
  },
  breakthrough: {
    quiz: BREAKTHROUGH_QUIZ, quizName: "BREAKTHROUGH_QUIZ", lesson: BREAKTHROUGH_STEPS, lessonName: "BREAKTHROUGH_STEPS",
    file: "src/ui/methods/BreakthroughTool.tsx",
  },
  "case-assembly": {
    quiz: CASE_ASSEMBLY_QUIZ, quizName: "CASE_ASSEMBLY_QUIZ", lesson: CASE_ASSEMBLY_STEPS, lessonName: "CASE_ASSEMBLY_STEPS",
    file: "src/ui/methods/CaseAssemblyTool.tsx", tool: CaseAssemblyTool,
  },
  chromatography: {
    quiz: CHROM_QUIZ, quizName: "CHROM_QUIZ", lesson: CHROM_STEPS, lessonName: "CHROM_STEPS",
    file: "src/ui/methods/ChromatographyTool.tsx", tool: ChromatographyTool,
  },
  compression: {
    quiz: COMPRESSION_QUIZ, quizName: "COMPRESSION_QUIZ", lesson: COMPRESSION_STEPS, lessonName: "COMPRESSION_STEPS",
    file: "src/ui/methods/CompressionTool.tsx", tool: CompressionTool,
  },
  "column-control": {
    quiz: COLUMN_CONTROL_QUIZ, quizName: "COLUMN_CONTROL_QUIZ", lesson: COLUMN_CONTROL_STEPS, lessonName: "COLUMN_CONTROL_STEPS",
    file: "src/ui/methods/ColumnControlTool.tsx", tool: ColumnControlTool,
  },
  "database-to-parameters": {
    quiz: DP_QUIZ, quizName: "DP_QUIZ", lesson: DP_STEPS, lessonName: "DP_STEPS",
    file: "src/ui/methods/DatabaseToParametersTool.tsx", tool: DatabaseToParametersTool,
  },
  "declared-pathways": {
    quiz: PATHWAYS_QUIZ, quizName: "PATHWAYS_QUIZ", lesson: PATHWAYS_STEPS, lessonName: "PATHWAYS_STEPS",
    file: "src/ui/methods/DeclaredPathwaysTool.tsx", tool: DeclaredPathwaysTool,
  },
  drying: {
    quiz: DRYING_QUIZ, quizName: "DRYING_QUIZ", lesson: DRYING_STEPS, lessonName: "DRYING_STEPS",
    file: "src/ui/methods/DryingCurveTool.tsx", tool: DryingCurveTool,
  },
  "electrolyte-models": {
    quiz: EM_QUIZ, quizName: "EM_QUIZ", lesson: EM_STEPS, lessonName: "EM_STEPS",
    file: "src/ui/methods/ElectrolyteModelsTool.tsx", tool: ElectrolyteModelsTool,
    maxQuestions: { n: 8, why: "C535 handbook chapter: the five questions of the earlier page keep their ids, three numerical problems (limiting law, Davies, osmotic pressure) are added with their answers" },
  },
  "element-potential": {
    quiz: EP_QUIZ, quizName: "EP_QUIZ", lesson: EP_STEPS, lessonName: "EP_STEPS",
    file: "src/ui/methods/ElementPotentialTool.tsx", tool: ElementPotentialTool,
  },
  entu: {
    quiz: ENTU_QUIZ, quizName: "ENTU_QUIZ", lesson: ENTU_STEPS, lessonName: "ENTU_STEPS",
    file: "src/ui/methods/EpsilonNtuTool.tsx", tool: EpsilonNtuTool,
  },
  "equilibrium-landscapes": {
    quiz: LANDSCAPE_QUIZ, quizName: "LANDSCAPE_QUIZ", lesson: LANDSCAPE_STEPS, lessonName: "LANDSCAPE_STEPS",
    file: "src/ui/methods/EquilibriumLandscapesTool.tsx", tool: EquilibriumLandscapesTool,
  },
  "equilibrium-or-rate-based": {
    quiz: EQ_RB_QUIZ, quizName: "EQ_RB_QUIZ", lesson: EQ_RB_STEPS, lessonName: "EQ_RB_STEPS",
    file: "src/ui/methods/EquilibriumOrRateBasedTool.tsx", tool: EquilibriumOrRateBasedTool,
  },
  "fast-and-slow": {
    quiz: FAST_SLOW_QUIZ, quizName: "FAST_SLOW_QUIZ", lesson: FAST_SLOW_STEPS, lessonName: "FAST_SLOW_STEPS",
    file: "src/ui/methods/FastSlowTool.tsx", tool: FastSlowTool,
  },
  fug: {
    quiz: FUG_QUIZ, quizName: "FUG_QUIZ", lesson: FUG_STEPS, lessonName: "FUG_STEPS",
    file: "src/ui/methods/FugShortcutTool.tsx", tool: FugShortcutTool,
  },
  "fluidised-beds": {
    quiz: FLUID_QUIZ, quizName: "FLUID_QUIZ", lesson: FLUID_STEPS, lessonName: "FLUID_STEPS",
    file: "src/ui/methods/FluidisedBedsTool.tsx", tool: FluidisedBedsTool,
  },
  "gmp-layout": {
    quiz: GMP_LAYOUT_QUIZ, quizName: "GMP_LAYOUT_QUIZ", lesson: GMP_LAYOUT_STEPS, lessonName: "GMP_LAYOUT_STEPS",
    file: "src/ui/methods/GmpLayoutTool.tsx", tool: GmpLayoutTool,
  },
  "how-do-we-know-k": {
    quiz: KNOW_K_QUIZ, quizName: "KNOW_K_QUIZ", lesson: KNOW_K_STEPS, lessonName: "KNOW_K_STEPS",
    file: "src/ui/methods/KnowKTool.tsx", tool: KnowKTool,
  },
  "hunter-nash": {
    quiz: HUNTER_NASH_QUIZ, quizName: "HUNTER_NASH_QUIZ", lesson: HUNTER_NASH_STEPS, lessonName: "HUNTER_NASH_STEPS",
    file: "src/ui/methods/TieTriangleTool.tsx", tool: TieTriangleTool,
  },
  "least-squares": {
    quiz: LS_QUIZ, quizName: "LS_QUIZ", lesson: LS_STEPS, lessonName: "LS_STEPS",
    file: "src/ui/methods/LeastSquaresTool.tsx", tool: LeastSquaresTool,
    maxQuestions: { n: 12, why: "C535 handbook chapter: the six questions of the earlier page keep their ids, six numerical problems (reduced sum, interval, held-out deviation and verdict, damping history, finite-difference step, damped step) are added with their answers" },
  },
  "control-valve": {
    quiz: CV_QUIZ, quizName: "CV_QUIZ", lesson: CV_STEPS, lessonName: "CV_STEPS",
    file: "src/ui/methods/ControlValveTool.tsx", tool: ControlValveTool,
  },
  "compressor-choice": {
    quiz: CC_QUIZ, quizName: "CC_QUIZ", lesson: CC_STEPS, lessonName: "CC_STEPS",
    file: "src/ui/methods/CompressorChoiceTool.tsx", tool: CompressorChoiceTool,
  },
  "calculated-to-bought": {
    quiz: CB_QUIZ, quizName: "CB_QUIZ", lesson: CB_STEPS, lessonName: "CB_STEPS",
    file: "src/ui/methods/CalculatedToBoughtTool.tsx", tool: CalculatedToBoughtTool,
  },
  letdown: {
    quiz: LETDOWN_QUIZ, quizName: "LETDOWN_QUIZ", lesson: LETDOWN_STEPS, lessonName: "LETDOWN_STEPS",
    file: "src/ui/methods/LetdownTool.tsx", tool: LetdownTool,
  },
  levenspiel: {
    quiz: LEVENSPIEL_QUIZ, quizName: "LEVENSPIEL_QUIZ", lesson: LEVENSPIEL_STEPS, lessonName: "LEVENSPIEL_STEPS",
    file: "src/ui/methods/LevenspielTool.tsx",
  },
  "limiting-reactant": {
    quiz: LIMITING_QUIZ, quizName: "LIMITING_QUIZ", lesson: LIMITING_STEPS, lessonName: "LIMITING_STEPS",
    file: "src/ui/methods/LimitingReactantTool.tsx", tool: LimitingReactantTool,
  },
  kremser: {
    quiz: KREMSER_QUIZ, quizName: "KREMSER_QUIZ", lesson: KREMSER_STEPS, lessonName: "KREMSER_STEPS",
    file: "src/ui/methods/KremserTool.tsx", tool: KremserTool,
  },
  "lub-scaleup": {
    quiz: LUB_SCALEUP_QUIZ, quizName: "LUB_SCALEUP_QUIZ", lesson: LUB_SCALEUP_STEPS, lessonName: "LUB_SCALEUP_STEPS",
    file: "src/ui/methods/LubScaleupTool.tsx", tool: LubScaleupTool,
  },
  materials: {
    quiz: MATERIALS_QUIZ, quizName: "MATERIALS_QUIZ", lesson: MATERIALS_STEPS, lessonName: "MATERIALS_STEPS",
    file: "src/ui/methods/MaterialsTool.tsx", tool: MaterialsTool,
    maxQuestions: { n: 14, why: "C535 handbook chapter: the six questions of the earlier page keep their ids, eight numerical problems (wall, allowance, material, cost ratio, creep, PREN, carbon equivalent, weight) are added with their answers" },
  },
  "claus-gibbs": {
    quiz: CLAUS_QUIZ, quizName: "CLAUS_QUIZ", lesson: CLAUS_STEPS, lessonName: "CLAUS_STEPS",
    file: "src/ui/methods/ClausGibbsTool.tsx",
  },
  "cosmo-sac-theory": {
    quiz: COSMO_QUIZ, quizName: "COSMO_QUIZ", lesson: COSMO_STEPS, lessonName: "COSMO_STEPS",
    file: "src/ui/methods/CosmoSacTheoryTool.tsx",
  },
  "local-composition": {
    quiz: LC_QUIZ, quizName: "LC_QUIZ", lesson: LC_STEPS, lessonName: "LC_STEPS",
    file: "src/ui/methods/LocalCompositionTool.tsx",
  },
  "flash-operating-line": {
    quiz: FLASH_QUIZ, quizName: "FLASH_QUIZ", lesson: FLASH_STEPS, lessonName: "FLASH_STEPS",
    file: "src/ui/methods/FlashOperatingLineTool.tsx",
  },
  "pool-fire": {
    quiz: POOL_QUIZ, quizName: "POOL_QUIZ", lesson: POOL_STEPS, lessonName: "POOL_STEPS",
    file: "src/ui/methods/PoolFireTool.tsx",
  },
  "process-safety": {
    quiz: SAFETY_QUIZ, quizName: "SAFETY_QUIZ", lesson: SAFETY_STEPS, lessonName: "SAFETY_STEPS",
    file: "src/ui/methods/ProcessSafetyTool.tsx",
  },
  "property-data-sources": {
    quiz: DS_QUIZ, quizName: "DS_QUIZ", lesson: DS_STEPS, lessonName: "DS_STEPS",
    file: "src/ui/methods/DataSourcesTool.tsx", tool: DataSourcesTool,
  },
  "property-origins": {
    quiz: ORIGINS_QUIZ, quizName: "ORIGINS_QUIZ", lesson: ORIGINS_SECTIONS, lessonName: "ORIGINS_SECTIONS",
    file: "src/ui/methods/PropertyOriginsTool.tsx", tool: PropertyOriginsTool,
    maxQuestions: { n: 8, why: "C535 handbook chapter: the four questions of the earlier page keep their ids, four numerical problems (Tb of 2-butanone, Tc at the cited Tb, Pc of n-hexane, omega from its definition) are added with their answers" },
  },
  "property-trust": {
    quiz: TRUST_QUIZ, quizName: "TRUST_QUIZ", lesson: TRUST_STEPS, lessonName: "TRUST_STEPS",
    file: "src/ui/methods/PropertyTrustTool.tsx", tool: PropertyTrustTool,
  },
  psychro: {
    quiz: PSYCHRO_QUIZ, quizName: "PSYCHRO_QUIZ", lesson: PSYCHRO_STEPS, lessonName: "PSYCHRO_STEPS",
    file: "src/ui/methods/PsychroTool.tsx",
  },
  "pump-system": {
    quiz: PUMP_QUIZ, quizName: "PUMP_QUIZ", lesson: PUMP_STEPS, lessonName: "PUMP_STEPS",
    file: "src/ui/methods/PumpSystemTool.tsx",
  },
  rayleigh: {
    quiz: RAYLEIGH_QUIZ, quizName: "RAYLEIGH_QUIZ", lesson: RAYLEIGH_STEPS, lessonName: "RAYLEIGH_STEPS",
    file: "src/ui/methods/RayleighTool.tsx",
  },
  "reaction-enthalpy": {
    quiz: ENTHALPY_QUIZ, quizName: "ENTHALPY_QUIZ", lesson: ENTHALPY_STEPS, lessonName: "ENTHALPY_STEPS",
    file: "src/ui/methods/ReactionEnthalpyTool.tsx", tool: ReactionEnthalpyTool,
  },
  relaxation: {
    quiz: RELAXATION_QUIZ, quizName: "RELAXATION_QUIZ", lesson: RELAXATION_STEPS, lessonName: "RELAXATION_STEPS",
    file: "src/ui/methods/RelaxationTool.tsx",
  },
  "residue-curves": {
    quiz: RCM_QUIZ, quizName: "RCM_QUIZ", lesson: RCM_STEPS, lessonName: "RCM_STEPS",
    file: "src/ui/methods/ResidueCurvesTool.tsx", tool: ResidueCurvesTool,
  },
  "column-design": {
    quiz: COLUMN_DESIGN_QUIZ, quizName: "COLUMN_DESIGN_QUIZ",
    lesson: COLUMN_DESIGN_STEPS, lessonName: "COLUMN_DESIGN_STEPS",
    file: "src/ui/methods/ColumnDesignTool.tsx", tool: ColumnDesignTool,
  },
  "fitted-model-limits": {
    quiz: FITTED_LIMITS_QUIZ, quizName: "FITTED_LIMITS_QUIZ",
    lesson: FITTED_LIMITS_STEPS, lessonName: "FITTED_LIMITS_STEPS",
    file: "src/ui/methods/FittedModelLimitsTool.tsx", tool: FittedModelLimitsTool,
  },
  "feed-stage": {
    quiz: FEED_STAGE_QUIZ, quizName: "FEED_STAGE_QUIZ",
    lesson: FEED_STAGE_STEPS, lessonName: "FEED_STAGE_STEPS",
    file: "src/ui/methods/FeedStageTool.tsx", tool: FeedStageTool,
  },
  "column-network": {
    quiz: COLUMN_NETWORK_QUIZ, quizName: "COLUMN_NETWORK_QUIZ",
    lesson: COLUMN_NETWORK_STEPS, lessonName: "COLUMN_NETWORK_STEPS",
    file: "src/ui/methods/ColumnNetworkTool.tsx", tool: ColumnNetworkTool,
  },
  "route-screening": {
    quiz: SCREEN_QUIZ, quizName: "SCREEN_QUIZ", lesson: SCREEN_SECTIONS, lessonName: "SCREEN_SECTIONS",
    file: "src/ui/methods/RouteScreeningTool.tsx", tool: RouteScreeningTool,
  },
  "rules-of-thumb": {
    quiz: RULES_OF_THUMB_QUIZ, quizName: "RULES_OF_THUMB_QUIZ", lesson: RULES_OF_THUMB_STEPS, lessonName: "RULES_OF_THUMB_STEPS",
    file: "src/ui/methods/RulesOfThumbTool.tsx", tool: RulesOfThumbTool,
  },
  "run-log": {
    quiz: RUN_LOG_QUIZ, quizName: "RUN_LOG_QUIZ", lesson: RUN_LOG_STEPS, lessonName: "RUN_LOG_STEPS",
    file: "src/ui/methods/RunLogTool.tsx", tool: RunLogTool,
  },
  "salt-mixing": {
    quiz: SALT_MIXING_QUIZ, quizName: "SALT_MIXING_QUIZ", lesson: SALT_MIXING_STEPS, lessonName: "SALT_MIXING_STEPS",
    file: "src/ui/methods/SaltMixingTool.tsx",
    maxQuestions: { n: 8, why: "C535 handbook chapter: the four earlier questions keep their ids; four numerical problems with answers are added" },
  },
  "sines-pta": {
    quiz: SINES_QUIZ, quizName: "SINES_QUIZ", lesson: SINES_STEPS, lessonName: "SINES_STEPS",
    file: "src/ui/methods/SinesPtaTool.tsx",
  },
  "sle-pair": {
    quiz: SLE_QUIZ, quizName: "SLE_QUIZ", lesson: SLE_STEPS, lessonName: "SLE_STEPS",
    file: "src/ui/methods/SlePairTool.tsx",
  },
  "solvent-mixture": {
    quiz: SOLVENT_QUIZ, quizName: "SOLVENT_QUIZ", lesson: SOLVENT_STEPS, lessonName: "SOLVENT_STEPS",
    file: "src/ui/methods/SolventMixtureTool.tsx",
    maxQuestions: { n: 8, why: "C535 handbook chapter: the four questions of the earlier page keep their ids, four numerical problems (distance, blend, basis conversion, variance identity) are added with their answers" },
  },
  "solvent-screen": {
    quiz: SOLVENT_SCREEN_QUIZ, quizName: "SOLVENT_SCREEN_QUIZ", lesson: SOLVENT_SCREEN_STEPS, lessonName: "SOLVENT_SCREEN_STEPS",
    file: "src/ui/methods/SolventScreenTool.tsx",
  },
  "sour-water": {
    quiz: SOURWATER_QUIZ, quizName: "SOURWATER_QUIZ", lesson: SOURWATER_STEPS, lessonName: "SOURWATER_STEPS",
    file: "src/ui/methods/SourWaterTool.tsx", tool: SourWaterTool,
  },
  syngas: {
    quiz: SYNGAS_QUIZ, quizName: "SYNGAS_QUIZ", lesson: SYNGAS_STEPS, lessonName: "SYNGAS_STEPS",
    file: "src/ui/methods/SyngasTool.tsx", tool: SyngasTool,
  },
  "tear-streams": {
    quiz: TEAR_QUIZ, quizName: "TEAR_QUIZ", lesson: TEAR_STEPS, lessonName: "TEAR_STEPS",
    file: "src/ui/methods/TearStreamsTool.tsx", tool: TearStreamsTool,
  },
  "thermometer-trust": {
    quiz: THERMOMETER_QUIZ, quizName: "THERMOMETER_QUIZ", lesson: THERMOMETER_STEPS, lessonName: "THERMOMETER_STEPS",
    file: "src/ui/methods/ThermometerTrustTool.tsx",
  },
  thiele: {
    quiz: THIELE_QUIZ, quizName: "THIELE_QUIZ", lesson: THIELE_STEPS, lessonName: "THIELE_STEPS",
    file: "src/ui/methods/ThielePelletTool.tsx",
  },
  "unifac-theory": {
    quiz: UNIFAC_QUIZ, quizName: "UNIFAC_QUIZ", lesson: UNIFAC_STEPS, lessonName: "UNIFAC_STEPS",
    file: "src/ui/methods/UnifacTheoryTool.tsx", tool: UnifacTheoryTool,
  },
  vanheerden: {
    quiz: VAN_HEERDEN_QUIZ, quizName: "VAN_HEERDEN_QUIZ", lesson: VAN_HEERDEN_STEPS, lessonName: "VAN_HEERDEN_STEPS",
    file: "src/ui/methods/VanHeerdenTool.tsx",
  },
  wegstein: {
    quiz: WEGSTEIN_QUIZ, quizName: "WEGSTEIN_QUIZ", lesson: WEGSTEIN_STEPS, lessonName: "WEGSTEIN_STEPS",
    file: "src/ui/methods/WegsteinTool.tsx",
  },
  "what-is-entropy": {
    quiz: WHAT_IS_ENTROPY_QUIZ, quizName: "WHAT_IS_ENTROPY_QUIZ", lesson: WHAT_IS_ENTROPY_STEPS, lessonName: "WHAT_IS_ENTROPY_STEPS",
    file: "src/ui/methods/WhatIsEntropyTool.tsx", tool: WhatIsEntropyTool,
  },
  "what-is-exergy": {
    quiz: WHAT_IS_EXERGY_QUIZ, quizName: "WHAT_IS_EXERGY_QUIZ", lesson: WHAT_IS_EXERGY_STEPS, lessonName: "WHAT_IS_EXERGY_STEPS",
    file: "src/ui/methods/WhatIsExergyTool.tsx", tool: WhatIsExergyTool,
  },
  "what-is-temperature": {
    quiz: WHAT_IS_TEMPERATURE_QUIZ, quizName: "WHAT_IS_TEMPERATURE_QUIZ", lesson: WHAT_IS_TEMPERATURE_STEPS, lessonName: "WHAT_IS_TEMPERATURE_STEPS",
    file: "src/ui/methods/WhatIsTemperatureTool.tsx", tool: WhatIsTemperatureTool,
  },
  merkel: {
    quiz: MERKEL_QUIZ, quizName: "MERKEL_QUIZ", lesson: MERKEL_STEPS, lessonName: "MERKEL_STEPS",
    file: "src/ui/methods/MerkelTool.tsx",
  },
  "one-flux-many-units": {
    quiz: OFMU_QUIZ, quizName: "OFMU_QUIZ", lesson: OFMU_STEPS, lessonName: "OFMU_STEPS",
    file: "src/ui/methods/OneFluxManyUnitsTool.tsx",
  },
  "open-molecular-tools": {
    quiz: OT_QUIZ, quizName: "OT_QUIZ", lesson: OT_STEPS, lessonName: "OT_STEPS",
    file: "src/ui/methods/OpenMolecularToolsTool.tsx", tool: OpenMolecularToolsTool,
    maxQuestions: { n: 11, why: "C535 handbook chapter: the four questions of the earlier page keep their ids, seven numerical problems (entropy at 101325 Pa, symmetry number, vibrational population, size term, Gibbs-ensemble acceptance, xtb deviation, molar mass) are added with their answers" },
  },
  "operator-panels": {
    quiz: PANEL_QUIZ, quizName: "PANEL_QUIZ", lesson: PANEL_STEPS, lessonName: "PANEL_STEPS",
    file: "src/ui/methods/OperatorPanelsTool.tsx", tool: OperatorPanelsTool,
  },
  overpressure: {
    quiz: OVERPRESSURE_QUIZ, quizName: "OVERPRESSURE_QUIZ", lesson: OVERPRESSURE_STEPS, lessonName: "OVERPRESSURE_STEPS",
    file: "src/ui/methods/OverpressureTool.tsx",
  },
  "pcsaft-theory": {
    quiz: PCSAFT_QUIZ, quizName: "PCSAFT_QUIZ", lesson: PCSAFT_STEPS, lessonName: "PCSAFT_STEPS",
    file: "src/ui/methods/PcSaftTheoryTool.tsx", tool: PcSaftTheoryTool,
  },
  "pinch-composite": {
    quiz: PINCH_QUIZ, quizName: "PINCH_QUIZ", lesson: PINCH_STEPS, lessonName: "PINCH_STEPS",
    file: "src/ui/methods/PinchCompositeTool.tsx",
  },
  "utilities-heat-quality": {
    quiz: UTILITIES_QUIZ, quizName: "UTILITIES_QUIZ", lesson: UTILITIES_STEPS, lessonName: "UTILITIES_STEPS",
    file: "src/ui/methods/UtilitiesHeatQualityTool.tsx", tool: UtilitiesHeatQualityTool,
  },
  "column-case-study": {
    quiz: CASE_STUDY_QUIZ, quizName: "CASE_STUDY_QUIZ", lesson: CASE_STUDY_STEPS, lessonName: "CASE_STUDY_STEPS",
    file: "src/ui/methods/ColumnCaseStudyTool.tsx",
  },
  "column-exergy-heat-pump": {
    quiz: NOT_VILLAIN_QUIZ, quizName: "NOT_VILLAIN_QUIZ", lesson: NOT_VILLAIN_STEPS, lessonName: "NOT_VILLAIN_STEPS",
    file: "src/ui/methods/NotVillainTool.tsx",
  },
  "reboiler-condenser-choice": {
    quiz: RC_QUIZ, quizName: "RC_QUIZ", lesson: RC_STEPS, lessonName: "RC_STEPS",
    file: "src/ui/methods/ReboilerCondenserChoiceTool.tsx",
  },
  "packing-correlations": {
    quiz: PACKING_QUIZ, quizName: "PACKING_QUIZ", lesson: PACKING_STEPS, lessonName: "PACKING_STEPS",
    file: "src/ui/methods/PackingCorrelationsTool.tsx",
  },
  "plant-layout": {
    quiz: PLANT_LAYOUT_QUIZ, quizName: "PLANT_LAYOUT_QUIZ", lesson: PLANT_LAYOUT_STEPS, lessonName: "PLANT_LAYOUT_STEPS",
    file: "src/ui/methods/PlantLayoutTool.tsx",
  },
  "ponchon-savarit": {
    quiz: PONCHON_QUIZ, quizName: "PONCHON_QUIZ", lesson: PONCHON_STEPS, lessonName: "PONCHON_STEPS",
    file: "src/ui/methods/PonchonSavaritTool.tsx",
  },
};

const live = METHOD_TOOLS.filter((t) => t.status === "live");
const quizzed = live.filter((t) => QUIZZES[t.id] !== undefined);

describe("the quiz coverage (C158)", () => {
  it("(a) every tool the table requires is a live tool of the registry", () => {
    const ids = new Set(live.map((t) => t.id));
    for (const id of Object.keys(QUIZZES)) expect(ids.has(id as MethodToolId), id).toBe(true);
    expect(quizzed.length).toBe(Object.keys(QUIZZES).length);
    expect(quizzed.length).toBeGreaterThanOrEqual(7);
  });
  it("(e) every live tool has a quiz", () => {
    //  ONE NAMED EXCEPTION (C674, the owner's ruling of 2026-12-10 for the entry chapter of Drying):
    //  `drying-balance` ends with OPEN problems on new states, the worked solution apart from the
    //  statement, and no multiple choice.  tests/dryingBalance.test.ts holds that they are drawn
    //  and that their numbers close; a tool is added here only with a test that does the same.
    //  `glass-adsorber`: tests/glassBedCompare.test.ts (problems drawn, numbers closed on the fixtures).
    const WORKED_PROBLEMS: readonly MethodToolId[] = ["drying-balance", "column-system", "process-formulation", "gibbs-chemical-potential", "pure-fluid-states", "phases-in-contact", "ionic-solutions", "unit-operation-principle", "glass-column", "membrane-separation", "laval-nozzle", "heat-between-two-streams", "flow-in-a-line", "reactor-balances", "thermodynamic-system", "rankine-cycle", "thermo-experiments", "uf-virtual-lab", "phase-contact", "adsorption-operation", "mixture-equilibrium", "glass-adsorber", "electrolyte-parameter-sets", "electrolyte-temperature", "electrolyte-side-by-side", "local-balance", "product-to-investment", "reaction-equilibrium", "equations-to-result"];
    const missing = live.filter((t) => QUIZZES[t.id] === undefined && !WORKED_PROBLEMS.includes(t.id)).map((t) => t.id);
    expect(missing, `live tool(s) with no quiz: ${missing.join(", ")}`).toEqual([]);
  });
});

describe.each(quizzed.map((t) => [t.id, t] as const))("%s: its quiz", (id, t) => {
  const e = QUIZZES[id]!;
  it("(b) has the shape, and every step it names is a step of its lesson", () => {
    expect(e.quiz.length, "about five questions").toBeGreaterThanOrEqual(4);
    expect(e.quiz.length, "about five questions").toBeLessThanOrEqual(e.maxQuestions?.n ?? 7);
    expect(new Set(e.quiz.map((q) => q.id)).size).toBe(e.quiz.length);
    const steps = new Set(e.lesson.map((s) => s.n));
    const lo = e.minOptions?.n ?? 3;
    for (const q of e.quiz) {
      expect(q.q.trim().endsWith("?"), q.id).toBe(true);
      expect(q.options.length, `${q.id}: options`).toBeGreaterThanOrEqual(lo);
      expect(q.options.length, `${q.id}: options`).toBeLessThanOrEqual(5);
      expect(new Set(q.options).size, `${q.id}: repeated option`).toBe(q.options.length);
      expect(Number.isInteger(q.correct), q.id).toBe(true);
      expect(q.correct, q.id).toBeGreaterThanOrEqual(0);
      expect(q.correct, q.id).toBeLessThan(q.options.length);
      expect(q.feedback.trim().length, `${q.id}: feedback`).toBeGreaterThan(40);
      expect(q.steps.length, `${q.id}: names no step`).toBeGreaterThan(0);
      for (const n of q.steps) expect(steps.has(n), `${q.id}: step ${n} is not in the lesson`).toBe(true);
      for (const k of q.origins ?? [])
        expect(t.origins as readonly string[], `${q.id}: origin "${k}" the tool does not declare`)
          .toContain(k);
    }
  });
  it("(c) is drawn by its own tool, with its own lesson", () => {
    const src = read(e.file);
    if (src.includes("<LessonDocument")) {
      //  Document pages: the tool hands its quiz and steps to the one
      //  renderer, which draws the single <LessonQuiz> (checked below).
      expect(src, `${e.file} hands ${e.quizName} to the document`)
        .toMatch(new RegExp(`quiz:\\s*${e.quizName}\\b`));
      expect(src, `${e.file} hands ${e.lessonName} to the document`)
        .toMatch(new RegExp(`steps:\\s*${e.lessonName}\\b`));
      return;
    }
    const calls = [...src.matchAll(/<LessonQuiz\b[^>]*?questions=\{(\w+)\}[^>]*?lesson=\{(\w+)\}/gs)];
    const mine = calls.filter((c) => c[1] === e.quizName);
    expect(mine.length, `${e.file} draws ${e.quizName}`).toBe(1);
    expect(mine[0]?.[2]).toBe(e.lessonName);
  });
  if (e.tool) {
    it("(d) the rendered tool shows every question", () => {
      //  C535 pilot pages draw nothing of their checks before the prediction is committed.
      commitPrediction("why-time", 1);
      //  the Chart and the Curve chapters of Drying are handbook chapters: no prediction
      const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(e.tool!)));
      expect(html).toContain("data-lesson-quiz");
      for (const q of e.quiz) expect(html, q.id).toContain(`data-quiz-question="${q.id}"`);
    });
  }
});

describe("no quiz outside the table", () => {
  it("(c) every <LessonQuiz> in the GUI draws a quiz the table holds", () => {
    const files = ["src/ui/MethodsWorkspace.tsx",
      ...readdirSync(new URL("src/ui/methods/", GUI))
        .filter((f) => f.endsWith(".tsx") && f !== "lessonQuiz.tsx" && f !== "lessonDocument.tsx")
        .map((f) => `src/ui/methods/${f}`)];
    const known = new Set(Object.values(QUIZZES).map((e) => e!.quizName));
    //  The document renderer draws exactly one quiz, from doc.quiz.
    const docSrc = read("src/ui/methods/lessonDocument.tsx");
    expect((docSrc.match(/<LessonQuiz\b/g) ?? []).length).toBe(1);
    expect(docSrc).toMatch(/<LessonQuiz\b[^>]*questions=\{doc\.quiz\}/s);
    const viaDocument = Object.values(QUIZZES).filter((e) => read(e!.file).includes("<LessonDocument")).length;
    let seen = viaDocument;
    for (const f of files) {
      const src = read(f);
      for (const m of src.matchAll(/<LessonQuiz\b[^>]*?questions=\{(\w+)\}/gs)) {
        seen++;
        expect(known.has(m[1] ?? ""), `${f} draws ${m[1]}, which no QUIZZES entry holds`).toBe(true);
      }
      //  A quiz drawn any other way would escape the table.
      expect((src.match(/<LessonQuiz\b/g) ?? []).length, f)
        .toBe([...src.matchAll(/<LessonQuiz\b[^>]*?questions=\{\w+\}/gs)].length);
    }
    expect(seen).toBe(Object.keys(QUIZZES).length);
  });
});

//  C535 pilot S2: hint, second try, decision.  All optional; the pure
//  `pickStatus` holds the logic, `QuizQuestionView` draws a given state.
describe("recovery and decision (C535 S2)", () => {
  const LESSON: QuizStepRef[] = [{ n: 1, title: "First" }, { n: 2, title: "Second" }];
  const plain: QuizQuestion = {
    id: "plain", q: "Which is right?", options: ["Alpha one", "Beta two", "Gamma three"],
    correct: 1, feedback: "Because beta.", steps: [1],
  };
  const hinted: QuizQuestion = { ...plain, id: "hinted", hint: "Compare the two columns.", hintStep: 2 };
  const decision: QuizQuestion = {
    ...hinted, id: "decision",
    data: [{ label: "Y_s", value: "0.040", origin: "assumption" }],
    justify: { q: "Why?", options: ["Reason A", "Reason B", "Reason C", "Reason D"], correct: 2,
      feedback: "Y_s beats Y_air." },
  };
  const html = (qq: QuizQuestion, tries: number[], just: number[] = []): string =>
    renderToStaticMarkup(createElement(MantineProvider, null,
      createElement(QuizQuestionView, { qq, index: 0, tries, justTries: just, lesson: LESSON,
        onPick: () => undefined, onPickJustify: () => undefined })));

  it("(a) no hint: the first pick resolves, right or wrong, as before", () => {
    expect(pickStatus(plain, [])).toBe("open");
    expect(pickStatus(plain, [0])).toBe("resolved");
    expect(pickStatus(plain, [1])).toBe("resolved");
    const h = html(plain, [0]);
    expect(h).toContain("No — Beta two.");
    expect(h).toContain("Because beta.");
    expect(h).toContain("Back to: ");
    expect(h).not.toContain("Not yet");
    expect(h).not.toContain("data-struck");
    expect(html(plain, [1])).toContain("Yes.");
  });

  it("(b) hint: a wrong first pick shows the hint and no right option; the second resolves", () => {
    expect(pickStatus(hinted, [1])).toBe("resolved");
    expect(pickStatus(hinted, [0])).toBe("hint");
    expect(pickStatus(hinted, [0, 2])).toBe("resolved");
    const h = html(hinted, [0]);
    expect(h).toContain("Not yet.");
    expect(h).toContain("Compare the two columns.");
    expect(h).toContain("Look at: 2 · Second");
    expect(h).toContain("data-struck");
    expect(h).not.toContain("Because beta.");
    expect(h).not.toContain("No — ");
    expect(h).not.toContain("Yes.");
    const done = html(hinted, [0, 1]);
    expect(done).toContain("Yes.");
    expect(done).toContain("Because beta.");
    expect(html(hinted, [0, 2])).toContain("No — Beta two.");
  });

  it("(c) justify appears only after the choice resolves and is checked the same way", () => {
    expect(html(decision, [])).not.toContain("data-quiz-justify");
    expect(html(decision, [0])).not.toContain("data-quiz-justify");
    expect(html(decision, [])).toContain("data-quiz-data");
    const h = html(decision, [1]);
    expect(h).toContain("data-quiz-justify");
    expect(h).toContain("Reason C");
    expect(h).not.toContain("data-quiz-decision");
    const wrong = html(decision, [1], [0]);
    expect(wrong).toContain("Not yet.");
    expect(wrong).not.toContain("data-quiz-decision");
    const both = html(decision, [1], [0, 2]);
    expect(both).toContain("data-quiz-decision");
    expect(both).toContain("Decision: Beta two. Reason: Reason C.");
    expect(both).toContain("Y_s beats Y_air.");
  });
});

describe("no question of any chapter repeats an option (every exported quiz, whether or not the table holds it)", () => {
  const modules = (import.meta as unknown as { glob: (p: string, o: { eager: boolean }) => Record<string, Record<string, unknown>> })
    .glob("../src/ui/methods/*{Lesson,Quiz}.ts", { eager: true });
  const quizzes = Object.entries(modules).flatMap(([file, m]) => Object.entries(m)
    .filter(([name, v]) => /QUIZ$/.test(name) && Array.isArray(v))
    .map(([name, v]) => ({ file, name, questions: v as { id: string; options?: readonly string[] }[] })));
  it("finds the quizzes", () => { expect(quizzes.length).toBeGreaterThan(50); });
  it("has distinct option texts in every question", () => {
    const repeated = quizzes.flatMap((z) => z.questions
      .filter((q) => q.options && new Set(q.options.map((o) => o.trim())).size !== q.options.length)
      .map((q) => `${z.file} ${q.id}: ${q.options!.join(" | ")}`));
    expect(repeated).toEqual([]);
  });
});
