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
  MethodsWorkspace — the body of EDUTOOLS, the classical METHOD CONSTRUCTIONS
  plane (ratified 2026-08-15; renamed and re-chromed 2026-08-16 on Vítor's
  order).  The file name and the `?workspace=methods` URL key are UNCHANGED —
  a deep link already in a student's notes is a contract, and a caption is not
  a reason to break one.

  The criterion that splits this plane from the Property Explorer:
      method-construction → EduTools;  property-surface → Explorer.
  A property surface answers "what does this system's property look like?"
  (T-x-y, γ(x), a Psat scan — the Explorer).  A method construction answers
  "what does the CLASSICAL GRAPHICAL METHOD say about a design question?"
  (operating lines + staircase, process paths on a state chart — here).

  Inherits the Explorer's guard-rails unchanged (gui-credo §3 + §9):
  ephemeral, on-demand (Esc closes via the AppShell), and above all ZERO
  physics in TS — every curve is an engine (WASM choupoProps) run over a
  transient synthesized case, or an engine-written CSV.  The construction
  drawn ON the engine's curve (staircase walking, tie-lines) is pure geometry
  in the shared plotting kit.  The "Author → copy propsDict" hand-off stays:
  dict-on-disk remains the one authoring channel.

  THE CHOOSER IS BACK IN THIS FILE, AND IT IS NOT THE RAIL (2026-08-17).

  Read the two rulings in order, because the second does not reverse the first.
  On 2026-08-16 Vítor OVERRULED the rail design: the tool list had been a
  permanent 252 px left band, an absolutely-positioned tool panel painted
  straight over it (the cooling tower did), and with the rail covered there was
  nothing left to select with.  The overlap was a bug and was fixed on its own;
  the RAIL was a separate judgement, and the ruling was that **a chooser does
  not get to own a permanent band**.  The top bar's EduTools dropdown replaced
  it — zero pixels when shut.

  On 2026-08-17 EduTools became its own TAB (docs/design/one-tab-one-thing.md),
  and that top-bar dropdown left the case tab's menu with it: Vítor, "E no
  flowsheet eu não quero no menu EduTools nem Explore!".  Which removes the
  only chooser there was.  The record names this exactly (§4, and the third
  falsifier written into modes-and-views-in-the-top-row.md §7.5 an hour before
  the decision): "If the tools live in their own tab, that tab must be able to
  change tool without the app's workspace menu."

  So the chooser returns as ONE SLIM ROW IN NORMAL FLOW — a labelled `Select`,
  ~34 px tall, capped at 340 px wide and shrinking to the viewport below that.
  It obeys the 2026-08-16 ruling rather than working around it:

    * it owns NO permanent band — a row, not a column, and the diagram keeps
      the full width the rail's removal gave it;
    * it CANNOT be painted over, because it is a flow sibling of the tool and
      not a box the tool's absolute panels can be positioned above.  That was
      the concrete failure the rail died of, and the fix is structural rather
      than a z-index;
    * its list is the SAME `METHOD_TOOLS` — one home, and the planned entries
      stay VISIBLE and disabled, which is the registry's own stated rule (the
      list is the roadmap, stated rather than implied).

  A `Select` and not a Menu: it is a form control, so it is keyboard- and
  touch-native without any of that being re-implemented, its closed footprint
  is one row, and its dropdown is a portal that exists only while open.

  AND ON A TOOL TAB THAT ROW IS GONE AGAIN (2026-08-18) — not reversed, moved.
  The row above it had meanwhile lost `File` (ui/tabChrome.ts: a tool tab has
  no case to operate on), which left a tool tab wearing TWO bands of chrome,
  the upper one nearly empty: measured at 1400x900, one control in it (Help,
  49 px) against the top bar's 293 px minimum — 362 px spoken for, 1038 px
  free — over a second full-width band holding one Select and costing the
  construction 39 px (45 px at 390x844, where the touch posture's input is
  taller).  Vítor: "a selecção da tool escusa de ocupar uma linha, quando a
  linha do menu de cima está quase vazia!"

  So on a TOOL tab the chooser leads the chrome row (MenuBar's `ToolMenu`) and
  this row does not render; on a CASE tab showing EduTools in its body it stays
  exactly as described above, because that row belongs to the case.  The
  placement is `tabKindFor` — the SAME derivation MenuBar reads, asked twice
  rather than handed over — see the note at the render.

  What stays: the one-line "teaches" caption + the Theory Guide link
  (TeachesLine), now rendered above EVERY tool from this one place.  The McCabe
  R/q controls pane is INSIDE the shared plotting/McCabePlot.tsx and is not
  reachable from this host.

  THE SETUP CONTROLS ARE A LEFT PANEL (2026-08-18, Vítor's decision).  Every
  tool's knobs used to be a horizontal strip above its diagram, folding to a
  slim restore bar under `choupo.methods.controlsCollapsed`.  They are now the
  docked, resizable, keyboard-reachable setup panel every other rail in this app
  already had — ui/methods/knobPanel.tsx, declared once in ui/panelContract.tsx
  as METHOD_KNOBS_PANEL, stored once in state/prefs.ts as PANELS.methodKnobsRail
  (which KEEPS that same fold key: same question, same spelling, one home).  The
  two tools in this file follow the same rule as the ten lazy ones — inputs on
  the left, the construction and everything that reports a number on the right —
  so `ToolField`, `SetupCollapseButton` and `SetupCollapsedStrip` left with the
  strip they served; see the note where they stood.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useRef } from "react";
import {
  ActionIcon, Alert, Badge, Box, Button,
  Group, Loader, Select, Text, Tooltip,
} from "@mantine/core";
import { IconBook, IconSearch } from "@tabler/icons-react";
import { ChapterIndex } from "./methods/ChapterIndex.js";
import { ReturnLine } from "./methods/ConceptLink.js";
import { OriginLegend, OriginWordsProvider } from "./methods/origin.js";
import { originWordsMode } from "./methods/originKinds.js";
import { EngineCaveats } from "./methods/EngineCaveats.js";
import { EduToolsFind, openEduToolsFind } from "./methods/EduToolsFind.js";
import { PathBar } from "./methods/PathBar.js";
import { EduToolsHome } from "./methods/EduToolsHome.js";
import { isChapterRef, type ChapterRef } from "./methods/curriculumTree.js";

import {
  caseComponentFiles, mergeCatalogue,
} from "../case/catalogue.js";
import { buildLocalUnifac } from "../case/unifacGroups.js";
import { useCoarsePointer, useNarrowViewport } from "./methods/methodsChrome.js";
import {
  METHOD_TOOLS, familyOf, treeIndex, setActiveMethodTool, theoryUrl, wordsFamilyId,
  useActiveMethodTool,
  type MethodTool, type MethodToolId,
} from "./methods/registry.js";
import { hasCaseOpen, useStore } from "../state/store.js";
import { tabKindFor } from "./tabChrome.js";

// The three run-fed tools are lazy: BreakthroughTool reaches the plotly seam
// at module scope (plotly.js-cartesian-dist-min cannot load under node), and
// deferring all three keeps this module importable by the vitest node
// environment and the initial bundle unchanged until a tool is opened.
const McCabeTool = lazy(() =>
  import("./methods/McCabeTool.js").then((m) => ({ default: m.McCabeTool })));
const PsychroTool = lazy(() =>
  import("./methods/PsychroTool.js").then((m) => ({ default: m.PsychroTool })));
const KremserTool = lazy(() =>
  import("./methods/KremserTool.js").then((m) => ({ default: m.KremserTool })));
const EpsilonNtuTool = lazy(() =>
  import("./methods/EpsilonNtuTool.js").then((m) => ({ default: m.EpsilonNtuTool })));
const BreakthroughTool = lazy(() =>
  import("./methods/BreakthroughTool.js").then((m) => ({ default: m.BreakthroughTool })));
const PinchCompositeTool = lazy(() =>
  import("./methods/PinchCompositeTool.js").then((m) => ({ default: m.PinchCompositeTool })));
const CompressionTool = lazy(() =>
  import("./methods/CompressionTool.js").then((m) => ({ default: m.CompressionTool })));
const DryerSelectionTool = lazy(() =>
  import("./methods/DryerSelectionTool.js").then((m) => ({ default: m.DryerSelectionTool })));
const PlantHistorianTool = lazy(() =>
  import("./methods/PlantHistorianTool.js").then((m) => ({ default: m.PlantHistorianTool })));
const PlantTestTool = lazy(() =>
  import("./methods/PlantTestTool.js").then((m) => ({ default: m.PlantTestTool })));
const LoopInstrumentsTool = lazy(() =>
  import("./methods/LoopInstrumentsTool.js").then((m) => ({ default: m.LoopInstrumentsTool })));
const BiorefineryReactionsTool = lazy(() =>
  import("./methods/BiorefineryReactionsTool.js").then((m) => ({ default: m.BiorefineryReactionsTool })));
const ReactiveAbsorptionTool = lazy(() =>
  import("./methods/ReactiveAbsorptionTool.js").then((m) => ({ default: m.ReactiveAbsorptionTool })));
const DiffusionFilmsTool = lazy(() =>
  import("./methods/DiffusionFilmsTool.js").then((m) => ({ default: m.DiffusionFilmsTool })));
const VelocityProfileTool = lazy(() =>
  import("./methods/VelocityProfileTool.js").then((m) => ({ default: m.VelocityProfileTool })));
const ExtractorHardwareTool = lazy(() =>
  import("./methods/ExtractorHardwareTool.js").then((m) => ({ default: m.ExtractorHardwareTool })));
const CondensingThroughAirTool = lazy(() =>
  import("./methods/CondensingThroughAirTool.js").then((m) => ({ default: m.CondensingThroughAirTool })));
const FilmCoefficientTool = lazy(() =>
  import("./methods/FilmCoefficientTool.js").then((m) => ({ default: m.FilmCoefficientTool })));
const QualityControlTool = lazy(() =>
  import("./methods/QualityControlTool.js").then((m) => ({ default: m.QualityControlTool })));
const LayersOfProtectionTool = lazy(() =>
  import("./methods/LayersOfProtectionTool.js").then((m) => ({ default: m.LayersOfProtectionTool })));
const FaultDiagnosisTool = lazy(() =>
  import("./methods/FaultDiagnosisTool.js").then((m) => ({ default: m.FaultDiagnosisTool })));
const LoopPlacementTool = lazy(() =>
  import("./methods/LoopPlacementTool.js").then((m) => ({ default: m.LoopPlacementTool })));
const PumpSystemTool = lazy(() =>
  import("./methods/PumpSystemTool.js").then((m) => ({ default: m.PumpSystemTool })));
const MerkelTool = lazy(() =>
  import("./methods/MerkelTool.js").then((m) => ({ default: m.MerkelTool })));
const RayleighTool = lazy(() =>
  import("./methods/RayleighTool.js").then((m) => ({ default: m.RayleighTool })));
const LevenspielTool = lazy(() =>
  import("./methods/LevenspielTool.js").then((m) => ({ default: m.LevenspielTool })));
const VanHeerdenTool = lazy(() =>
  import("./methods/VanHeerdenTool.js").then((m) => ({ default: m.VanHeerdenTool })));
const OptimalTemperatureTool = lazy(() =>
  import("./methods/OptimalTemperatureTool.js")
    .then((m) => ({ default: m.OptimalTemperatureTool })));
const ApproachToEquilibriumTool = lazy(() =>
  import("./methods/ApproachToEquilibriumTool.js")
    .then((m) => ({ default: m.ApproachToEquilibriumTool })));
const LimitingReactantTool = lazy(() =>
  import("./methods/LimitingReactantTool.js")
    .then((m) => ({ default: m.LimitingReactantTool })));
const ReactionEnthalpyTool = lazy(() =>
  import("./methods/ReactionEnthalpyTool.js")
    .then((m) => ({ default: m.ReactionEnthalpyTool })));
const StandardStateTool = lazy(() =>
  import("./methods/StandardStateTool.js")
    .then((m) => ({ default: m.StandardStateTool })));
const EquilibriumLandscapesTool = lazy(() =>
  import("./methods/EquilibriumLandscapesTool.js")
    .then((m) => ({ default: m.EquilibriumLandscapesTool })));
const RouteScreeningTool = lazy(() =>
  import("./methods/RouteScreeningTool.js")
    .then((m) => ({ default: m.RouteScreeningTool })));
const ReactorLadderTool = lazy(() =>
  import("./methods/ReactorLadderTool.js")
    .then((m) => ({ default: m.ReactorLadderTool })));
const DeclaredPathwaysTool = lazy(() =>
  import("./methods/DeclaredPathwaysTool.js")
    .then((m) => ({ default: m.DeclaredPathwaysTool })));
const ElementPotentialTool = lazy(() =>
  import("./methods/ElementPotentialTool.js")
    .then((m) => ({ default: m.ElementPotentialTool })));
const DryingCurveTool = lazy(() =>
  import("./methods/DryingCurveTool.js").then((m) => ({ default: m.DryingCurveTool })));
const TieTriangleTool = lazy(() =>
  import("./methods/TieTriangleTool.js").then((m) => ({ default: m.TieTriangleTool })));
const ColumnControlTool = lazy(() =>
  import("./methods/ColumnControlTool.js").then((m) => ({ default: m.ColumnControlTool })));
const ThielePelletTool = lazy(() =>
  import("./methods/ThielePelletTool.js").then((m) => ({ default: m.ThielePelletTool })));
const FugShortcutTool = lazy(() =>
  import("./methods/FugShortcutTool.js").then((m) => ({ default: m.FugShortcutTool })));
const WhatIsTemperatureTool = lazy(() =>
  import("./methods/WhatIsTemperatureTool.js")
    .then((m) => ({ default: m.WhatIsTemperatureTool })));
const WhatIsEntropyTool = lazy(() =>
  import("./methods/WhatIsEntropyTool.js")
    .then((m) => ({ default: m.WhatIsEntropyTool })));
const UtilitiesHeatQualityTool = lazy(() =>
  import("./methods/UtilitiesHeatQualityTool.js")
    .then((m) => ({ default: m.UtilitiesHeatQualityTool })));
const WhatIsExergyTool = lazy(() =>
  import("./methods/WhatIsExergyTool.js")
    .then((m) => ({ default: m.WhatIsExergyTool })));
const ThermometerTrustTool = lazy(() =>
  import("./methods/ThermometerTrustTool.js")
    .then((m) => ({ default: m.ThermometerTrustTool })));
const PropertyTrustTool = lazy(() =>
  import("./methods/PropertyTrustTool.js")
    .then((m) => ({ default: m.PropertyTrustTool })));
const DatabaseToParametersTool = lazy(() =>
  import("./methods/DatabaseToParametersTool.js")
    .then((m) => ({ default: m.DatabaseToParametersTool })));
const DataSourcesTool = lazy(() =>
  import("./methods/DataSourcesTool.js")
    .then((m) => ({ default: m.DataSourcesTool })));
const PropertyOriginsTool = lazy(() =>
  import("./methods/PropertyOriginsTool.js")
    .then((m) => ({ default: m.PropertyOriginsTool })));
const FourWaysMixtureTool = lazy(() =>
  import("./methods/FourWaysMixtureTool.js")
    .then((m) => ({ default: m.FourWaysMixtureTool })));
const InteriorPointTool = lazy(() =>
  import("./methods/InteriorPointTool.js")
    .then((m) => ({ default: m.InteriorPointTool })));
const StiffChemistryTool = lazy(() =>
  import("./methods/StiffChemistryTool.js")
    .then((m) => ({ default: m.StiffChemistryTool })));
const OpenMolecularToolsTool = lazy(() =>
  import("./methods/OpenMolecularToolsTool.js")
    .then((m) => ({ default: m.OpenMolecularToolsTool })));
const CosmoSacTheoryTool = lazy(() =>
  import("./methods/CosmoSacTheoryTool.js")
    .then((m) => ({ default: m.CosmoSacTheoryTool })));
const LocalCompositionTool = lazy(() =>
  import("./methods/LocalCompositionTool.js")
    .then((m) => ({ default: m.LocalCompositionTool })));
const SlePairTool = lazy(() =>
  import("./methods/SlePairTool.js")
    .then((m) => ({ default: m.SlePairTool })));
const UnifacTheoryTool = lazy(() =>
  import("./methods/UnifacTheoryTool.js")
    .then((m) => ({ default: m.UnifacTheoryTool })));
const PcSaftTheoryTool = lazy(() =>
  import("./methods/PcSaftTheoryTool.js")
    .then((m) => ({ default: m.PcSaftTheoryTool })));
const RulesOfThumbTool = lazy(() =>
  import("./methods/RulesOfThumbTool.js")
    .then((m) => ({ default: m.RulesOfThumbTool })));

const SourWaterTool = lazy(() =>
  import("./methods/SourWaterTool.js")
    .then((m) => ({ default: m.SourWaterTool })));

const ClausGibbsTool = lazy(() =>
  import("./methods/ClausGibbsTool.js")
    .then((m) => ({ default: m.ClausGibbsTool })));

const PonchonSavaritTool = lazy(() =>
  import("./methods/PonchonSavaritTool.js")
    .then((m) => ({ default: m.PonchonSavaritTool })));
const FlashOperatingLineTool = lazy(() =>
  import("./methods/FlashOperatingLineTool.js")
    .then((m) => ({ default: m.FlashOperatingLineTool })));
const BjerrumTool = lazy(() =>
  import("./methods/BjerrumTool.js").then((m) => ({ default: m.BjerrumTool })));
const SaltMixingTool = lazy(() =>
  import("./methods/SaltMixingTool.js").then((m) => ({ default: m.SaltMixingTool })));
const BodeTool = lazy(() =>
  import("./methods/BodeTool.js").then((m) => ({ default: m.BodeTool })));
const TearStreamsTool = lazy(() =>
  import("./methods/TearStreamsTool.js")
    .then((m) => ({ default: m.TearStreamsTool })));
const CaseAssemblyTool = lazy(() =>
  import("./methods/CaseAssemblyTool.js")
    .then((m) => ({ default: m.CaseAssemblyTool })));
const RunLogTool = lazy(() =>
  import("./methods/RunLogTool.js")
    .then((m) => ({ default: m.RunLogTool })));
const FrontEndLoadingTool = lazy(() =>
  import("./methods/FrontEndLoadingTool.js")
    .then((m) => ({ default: m.FrontEndLoadingTool })));
const SinesPtaTool = lazy(() =>
  import("./methods/SinesPtaTool.js")
    .then((m) => ({ default: m.SinesPtaTool })));
const IpStrategyTool = lazy(() =>
  import("./methods/IpStrategyTool.js")
    .then((m) => ({ default: m.IpStrategyTool })));
const TreeOfChemistryTool = lazy(() =>
  import("./methods/TreeOfChemistryTool.js")
    .then((m) => ({ default: m.TreeOfChemistryTool })));
const PatentExpiryTool = lazy(() =>
  import("./methods/PatentExpiryTool.js")
    .then((m) => ({ default: m.PatentExpiryTool })));
const PlantRunTool = lazy(() =>
  import("./methods/PlantRunTool.js")
    .then((m) => ({ default: m.PlantRunTool })));
const SiteProcessPriceTool = lazy(() =>
  import("./methods/SiteProcessPriceTool.js")
    .then((m) => ({ default: m.SiteProcessPriceTool })));
const EconomicsErrorsTool = lazy(() =>
  import("./methods/EconomicsErrorsTool.js")
    .then((m) => ({ default: m.EconomicsErrorsTool })));
const DemandForecastTool = lazy(() =>
  import("./methods/DemandForecastTool.js")
    .then((m) => ({ default: m.DemandForecastTool })));
const SentenceToDecisionTool = lazy(() =>
  import("./methods/SentenceToDecisionTool.js")
    .then((m) => ({ default: m.SentenceToDecisionTool })));
const CampaignPlanTool = lazy(() =>
  import("./methods/CampaignPlanTool.js")
    .then((m) => ({ default: m.CampaignPlanTool })));
const TransferUnitTool = lazy(() =>
  import("./methods/TransferUnitTool.js")
    .then((m) => ({ default: m.TransferUnitTool })));
const PlantCostTool = lazy(() =>
  import("./methods/PlantCostTool.js")
    .then((m) => ({ default: m.PlantCostTool })));
const ProcessSafetyTool = lazy(() =>
  import("./methods/ProcessSafetyTool.js")
    .then((m) => ({ default: m.ProcessSafetyTool })));
const OverpressureTool = lazy(() =>
  import("./methods/OverpressureTool.js")
    .then((m) => ({ default: m.OverpressureTool })));
const StackDispersionTool = lazy(() =>
  import("./methods/StackDispersionTool.js")
    .then((m) => ({ default: m.StackDispersionTool })));
const ElectrolyteSideBySideTool = lazy(() =>
  import("./methods/ElectrolyteSideBySideTool.js")
    .then((m) => ({ default: m.ElectrolyteSideBySideTool })));
const ElectrolyteTemperatureTool = lazy(() =>
  import("./methods/ElectrolyteTemperatureTool.js")
    .then((m) => ({ default: m.ElectrolyteTemperatureTool })));
const ElectrolyteParameterSetsTool = lazy(() =>
  import("./methods/ElectrolyteParameterSetsTool.js")
    .then((m) => ({ default: m.ElectrolyteParameterSetsTool })));
const ElectrolyteModelsTool = lazy(() =>
  import("./methods/ElectrolyteModelsTool.js")
    .then((m) => ({ default: m.ElectrolyteModelsTool })));
const ResidueCurvesTool = lazy(() =>
  import("./methods/ResidueCurvesTool.js")
    .then((m) => ({ default: m.ResidueCurvesTool })));
const ColumnDesignTool = lazy(() =>
  import("./methods/ColumnDesignTool.js")
    .then((m) => ({ default: m.ColumnDesignTool })));
const FittedModelLimitsTool = lazy(() =>
  import("./methods/FittedModelLimitsTool.js")
    .then((m) => ({ default: m.FittedModelLimitsTool })));
const FeedStageTool = lazy(() =>
  import("./methods/FeedStageTool.js")
    .then((m) => ({ default: m.FeedStageTool })));
const ColumnNetworkTool = lazy(() =>
  import("./methods/ColumnNetworkTool.js")
    .then((m) => ({ default: m.ColumnNetworkTool })));
const AdsorptionIsothermsTool = lazy(() =>
  import("./methods/AdsorptionIsothermsTool.js")
    .then((m) => ({ default: m.AdsorptionIsothermsTool })));
const BatchAdsorptionTool = lazy(() =>
  import("./methods/BatchAdsorptionTool.js")
    .then((m) => ({ default: m.BatchAdsorptionTool })));
const AdsorbentSelectionTool = lazy(() =>
  import("./methods/AdsorbentSelectionTool.js")
    .then((m) => ({ default: m.AdsorbentSelectionTool })));
const ChromatographyTool = lazy(() =>
  import("./methods/ChromatographyTool.js")
    .then((m) => ({ default: m.ChromatographyTool })));
const OperatorPanelsTool = lazy(() =>
  import("./methods/OperatorPanelsTool.js")
    .then((m) => ({ default: m.OperatorPanelsTool })));
const FastSlowTool = lazy(() =>
  import("./methods/FastSlowTool.js")
    .then((m) => ({ default: m.FastSlowTool })));
const KnowKTool = lazy(() =>
  import("./methods/KnowKTool.js")
    .then((m) => ({ default: m.KnowKTool })));
const MethaneAssemblyTool = lazy(() =>
  import("./methods/MethaneAssemblyTool.js")
    .then((m) => ({ default: m.MethaneAssemblyTool })));
const EquilibriumOrRateBasedTool = lazy(() =>
  import("./methods/EquilibriumOrRateBasedTool.js")
    .then((m) => ({ default: m.EquilibriumOrRateBasedTool })));
const FluidisedBedsTool = lazy(() =>
  import("./methods/FluidisedBedsTool.js")
    .then((m) => ({ default: m.FluidisedBedsTool })));
const OneFluxManyUnitsTool = lazy(() =>
  import("./methods/OneFluxManyUnitsTool.js")
    .then((m) => ({ default: m.OneFluxManyUnitsTool })));
const PoolFireTool = lazy(() =>
  import("./methods/PoolFireTool.js")
    .then((m) => ({ default: m.PoolFireTool })));
const BundTool = lazy(() =>
  import("./methods/BundTool.js")
    .then((m) => ({ default: m.BundTool })));
const LetdownTool = lazy(() =>
  import("./methods/LetdownTool.js")
    .then((m) => ({ default: m.LetdownTool })));
const ControlValveTool = lazy(() =>
  import("./methods/ControlValveTool.js")
    .then((m) => ({ default: m.ControlValveTool })));
const CompressorChoiceTool = lazy(() =>
  import("./methods/CompressorChoiceTool.js")
    .then((m) => ({ default: m.CompressorChoiceTool })));
const PlantLayoutTool = lazy(() =>
  import("./methods/PlantLayoutTool.js")
    .then((m) => ({ default: m.PlantLayoutTool })));
const GmpLayoutTool = lazy(() =>
  import("./methods/GmpLayoutTool.js")
    .then((m) => ({ default: m.GmpLayoutTool })));
const SyngasTool = lazy(() =>
  import("./methods/SyngasTool.js")
    .then((m) => ({ default: m.SyngasTool })));
const CorrelationSimplicityTool = lazy(() =>
  import("./methods/CorrelationSimplicityTool.js")
    .then((m) => ({ default: m.CorrelationSimplicityTool })));
const DataReconciliationTool = lazy(() =>
  import("./methods/DataReconciliationTool.js")
    .then((m) => ({ default: m.DataReconciliationTool })));
const SolventMixtureTool = lazy(() =>
  import("./methods/SolventMixtureTool.js")
    .then((m) => ({ default: m.SolventMixtureTool })));
const SolventScreenTool = lazy(() =>
  import("./methods/SolventScreenTool.js")
    .then((m) => ({ default: m.SolventScreenTool })));
const MaterialsTool = lazy(() =>
  import("./methods/MaterialsTool.js")
    .then((m) => ({ default: m.MaterialsTool })));
const LinearAlgebraTool = lazy(() =>
  import("./methods/LinearAlgebraTool.js")
    .then((m) => ({ default: m.LinearAlgebraTool })));
const RelaxationTool = lazy(() =>
  import("./methods/RelaxationTool.js")
    .then((m) => ({ default: m.RelaxationTool })));
const WegsteinTool = lazy(() =>
  import("./methods/WegsteinTool.js")
    .then((m) => ({ default: m.WegsteinTool })));
const ActiveSetQpTool = lazy(() =>
  import("./methods/ActiveSetQpTool.js")
    .then((m) => ({ default: m.ActiveSetQpTool })));
const OptimizersTool = lazy(() =>
  import("./methods/OptimizersTool.js")
    .then((m) => ({ default: m.OptimizersTool })));
const QuasiNewtonTool = lazy(() =>
  import("./methods/QuasiNewtonTool.js")
    .then((m) => ({ default: m.QuasiNewtonTool })));
const HeatBetweenTwoStreamsTool = lazy(() =>
  import("./methods/HeatBetweenTwoStreamsTool.js")
    .then((m) => ({ default: m.HeatBetweenTwoStreamsTool })));
const FlowInALineTool = lazy(() =>
  import("./methods/FlowInALineTool.js")
    .then((m) => ({ default: m.FlowInALineTool })));
const ReactorBalancesTool = lazy(() =>
  import("./methods/ReactorBalancesTool.js")
    .then((m) => ({ default: m.ReactorBalancesTool })));
const GlassAdsorberTool = lazy(() =>
  import("./methods/GlassAdsorberTool.js")
    .then((m) => ({ default: m.GlassAdsorberTool })));
const GlassColumnTool = lazy(() =>
  import("./methods/GlassColumnTool.js")
    .then((m) => ({ default: m.GlassColumnTool })));
const LogicAndMeasurementTool = lazy(() =>
  import("./methods/LogicAndMeasurementTool.js")
    .then((m) => ({ default: m.LogicAndMeasurementTool })));
const RecycleAndPurgeTool = lazy(() =>
  import("./methods/RecycleAndPurgeTool.js")
    .then((m) => ({ default: m.RecycleAndPurgeTool })));
const TankResponseTool = lazy(() =>
  import("./methods/TankResponseTool.js")
    .then((m) => ({ default: m.TankResponseTool })));
const ChemicalNetworkTool = lazy(() =>
  import("./methods/ChemicalNetworkTool.js")
    .then((m) => ({ default: m.ChemicalNetworkTool })));
const ChemicalCompetitionTool = lazy(() =>
  import("./methods/ChemicalCompetitionTool.js")
    .then((m) => ({ default: m.ChemicalCompetitionTool })));
const ChoosingAModelTool = lazy(() =>
  import("./methods/ChoosingAModelTool.js")
    .then((m) => ({ default: m.ChoosingAModelTool })));
const OrdersOfMagnitudeTool = lazy(() =>
  import("./methods/OrdersOfMagnitudeTool.js")
    .then((m) => ({ default: m.OrdersOfMagnitudeTool })));
const HeatPumpCycleTool = lazy(() =>
  import("./methods/HeatPumpCycleTool.js")
    .then((m) => ({ default: m.HeatPumpCycleTool })));
const SteamDistillationTool = lazy(() =>
  import("./methods/SteamDistillationTool.js")
    .then((m) => ({ default: m.SteamDistillationTool })));
const ColdFromHeatTool = lazy(() =>
  import("./methods/ColdFromHeatTool.js")
    .then((m) => ({ default: m.ColdFromHeatTool })));
const OperatingWindowTool = lazy(() =>
  import("./methods/OperatingWindowTool.js")
    .then((m) => ({ default: m.OperatingWindowTool })));
const ColumnConvergenceTool = lazy(() =>
  import("./methods/ColumnConvergenceTool.js")
    .then((m) => ({ default: m.ColumnConvergenceTool })));
const VacuumSystemTool = lazy(() =>
  import("./methods/VacuumSystemTool.js")
    .then((m) => ({ default: m.VacuumSystemTool })));
const GasEmissionsTool = lazy(() =>
  import("./methods/GasEmissionsTool.js")
    .then((m) => ({ default: m.GasEmissionsTool })));
const EffluentTreatmentTool = lazy(() =>
  import("./methods/EffluentTreatmentTool.js")
    .then((m) => ({ default: m.EffluentTreatmentTool })));
const ModelFittingTool = lazy(() =>
  import("./methods/ModelFittingTool.js")
    .then((m) => ({ default: m.ModelFittingTool })));
const NetworksInThermodynamicsTool = lazy(() =>
  import("./methods/NetworksInThermodynamicsTool.js")
    .then((m) => ({ default: m.NetworksInThermodynamicsTool })));
const UfOptimalControlTool = lazy(() =>
  import("./methods/UfOptimalControlTool.js")
    .then((m) => ({ default: m.UfOptimalControlTool })));
const TitrationCurveTool = lazy(() =>
  import("./methods/TitrationCurveTool.js")
    .then((m) => ({ default: m.TitrationCurveTool })));
const AbsorptionChillerTool = lazy(() =>
  import("./methods/AbsorptionChillerTool.js")
    .then((m) => ({ default: m.AbsorptionChillerTool })));
const MachineStagesTool = lazy(() =>
  import("./methods/MachineStagesTool.js")
    .then((m) => ({ default: m.MachineStagesTool })));
const ElectrolytePropertyLedgerTool = lazy(() =>
  import("./methods/ElectrolytePropertyLedgerTool.js")
    .then((m) => ({ default: m.ElectrolytePropertyLedgerTool })));
const ExcessPropertiesTool = lazy(() =>
  import("./methods/ExcessPropertiesTool.js")
    .then((m) => ({ default: m.ExcessPropertiesTool })));
const TwoElectrolyteRulersTool = lazy(() =>
  import("./methods/TwoElectrolyteRulersTool.js")
    .then((m) => ({ default: m.TwoElectrolyteRulersTool })));
const KineticTheoryTool = lazy(() =>
  import("./methods/KineticTheoryTool.js")
    .then((m) => ({ default: m.KineticTheoryTool })));
const HeatOfReactionTool = lazy(() =>
  import("./methods/HeatOfReactionTool.js")
    .then((m) => ({ default: m.HeatOfReactionTool })));
const CalorimetryTool = lazy(() =>
  import("./methods/CalorimetryTool.js")
    .then((m) => ({ default: m.CalorimetryTool })));
const IsopiesticMethodTool = lazy(() =>
  import("./methods/IsopiesticMethodTool.js")
    .then((m) => ({ default: m.IsopiesticMethodTool })));
const FreezeDryingTool = lazy(() =>
  import("./methods/FreezeDryingTool.js")
    .then((m) => ({ default: m.FreezeDryingTool })));
const UsefulModelTool = lazy(() =>
  import("./methods/UsefulModelTool.js")
    .then((m) => ({ default: m.UsefulModelTool })));
const CrystallizationTool = lazy(() =>
  import("./methods/CrystallizationTool.js")
    .then((m) => ({ default: m.CrystallizationTool })));
const ParticleSizeMillingTool = lazy(() =>
  import("./methods/ParticleSizeMillingTool.js")
    .then((m) => ({ default: m.ParticleSizeMillingTool })));
const SolidLiquidSeparationTool = lazy(() =>
  import("./methods/SolidLiquidSeparationTool.js")
    .then((m) => ({ default: m.SolidLiquidSeparationTool })));
const CyclonesTool = lazy(() =>
  import("./methods/CyclonesTool.js")
    .then((m) => ({ default: m.CyclonesTool })));
const WaterNetworkTool = lazy(() =>
  import("./methods/WaterNetworkTool.js")
    .then((m) => ({ default: m.WaterNetworkTool })));
const MinlpTool = lazy(() =>
  import("./methods/MinlpTool.js")
    .then((m) => ({ default: m.MinlpTool })));
const GlobalOptimisationTool = lazy(() =>
  import("./methods/GlobalOptimisationTool.js")
    .then((m) => ({ default: m.GlobalOptimisationTool })));
const HeatExchangerNetworkTool = lazy(() =>
  import("./methods/HeatExchangerNetworkTool.js")
    .then((m) => ({ default: m.HeatExchangerNetworkTool })));
const SteamCycleEquipmentTool = lazy(() =>
  import("./methods/SteamCycleEquipmentTool.js")
    .then((m) => ({ default: m.SteamCycleEquipmentTool })));
const StagesToHardwareTool = lazy(() =>
  import("./methods/StagesToHardwareTool.js")
    .then((m) => ({ default: m.StagesToHardwareTool })));
const ProcessFormulationTool = lazy(() =>
  import("./methods/ProcessFormulationTool.js")
    .then((m) => ({ default: m.ProcessFormulationTool })));
const GibbsChemicalPotentialTool = lazy(() =>
  import("./methods/GibbsChemicalPotentialTool.js")
    .then((m) => ({ default: m.GibbsChemicalPotentialTool })));
const PureFluidStatesTool = lazy(() =>
  import("./methods/PureFluidStatesTool.js")
    .then((m) => ({ default: m.PureFluidStatesTool })));
const PhasesInContactTool = lazy(() =>
  import("./methods/PhasesInContactTool.js")
    .then((m) => ({ default: m.PhasesInContactTool })));
const NotVillainTool = lazy(() =>
  import("./methods/NotVillainTool.js")
    .then((m) => ({ default: m.NotVillainTool })));
const ReboilerCondenserChoiceTool = lazy(() =>
  import("./methods/ReboilerCondenserChoiceTool.js")
    .then((m) => ({ default: m.ReboilerCondenserChoiceTool })));
const PackingCorrelationsTool = lazy(() =>
  import("./methods/PackingCorrelationsTool.js")
    .then((m) => ({ default: m.PackingCorrelationsTool })));
const ColumnCaseStudyTool = lazy(() =>
  import("./methods/ColumnCaseStudyTool.js")
    .then((m) => ({ default: m.ColumnCaseStudyTool })));
const UnitOperationPrincipleTool = lazy(() =>
  import("./methods/UnitOperationPrincipleTool.js")
    .then((m) => ({ default: m.UnitOperationPrincipleTool })));
const LocalBalanceTool = lazy(() =>
  import("./methods/LocalBalanceTool.js")
    .then((m) => ({ default: m.LocalBalanceTool })));
const ProductToInvestmentTool = lazy(() =>
  import("./methods/ProductToInvestmentTool.js")
    .then((m) => ({ default: m.ProductToInvestmentTool })));
const ReactionEquilibriumTool = lazy(() =>
  import("./methods/ReactionEquilibriumTool.js")
    .then((m) => ({ default: m.ReactionEquilibriumTool })));
const EquationsToResultTool = lazy(() =>
  import("./methods/EquationsToResultTool.js")
    .then((m) => ({ default: m.EquationsToResultTool })));
const EconomicsFromZeroTool = lazy(() =>
  import("./methods/EconomicsFromZeroTool.js")
    .then((m) => ({ default: m.EconomicsFromZeroTool })));
const IonicSolutionsTool = lazy(() =>
  import("./methods/IonicSolutionsTool.js")
    .then((m) => ({ default: m.IonicSolutionsTool })));
const ColumnSystemTool = lazy(() =>
  import("./methods/ColumnSystemTool.js")
    .then((m) => ({ default: m.ColumnSystemTool })));
const DryingBalanceTool = lazy(() =>
  import("./methods/DryingBalanceTool.js")
    .then((m) => ({ default: m.DryingBalanceTool })));
const AdsorptionOperationTool = lazy(() =>
  import("./methods/AdsorptionOperationTool.js")
    .then((m) => ({ default: m.AdsorptionOperationTool })));
const MixtureEquilibriumTool = lazy(() =>
  import("./methods/MixtureEquilibriumTool.js")
    .then((m) => ({ default: m.MixtureEquilibriumTool })));
const PhaseContactTool = lazy(() =>
  import("./methods/PhaseContactTool.js")
    .then((m) => ({ default: m.PhaseContactTool })));
const ThermoExperimentsTool = lazy(() =>
  import("./methods/ThermoExperimentsTool.js")
    .then((m) => ({ default: m.ThermoExperimentsTool })));
const RankineCycleTool = lazy(() =>
  import("./methods/RankineCycleTool.js")
    .then((m) => ({ default: m.RankineCycleTool })));
const DimensionlessGroupsTool = lazy(() =>
  import("./methods/DimensionlessGroupsTool.js")
    .then((m) => ({ default: m.DimensionlessGroupsTool })));
const ThermodynamicSystemTool = lazy(() =>
  import("./methods/ThermodynamicSystemTool.js")
    .then((m) => ({ default: m.ThermodynamicSystemTool })));
const WhichTowelTool = lazy(() =>
  import("./methods/WhichTowelTool.js")
    .then((m) => ({ default: m.WhichTowelTool })));
const WhyDidItNotDryTool = lazy(() =>
  import("./methods/WhyDidItNotDryTool.js")
    .then((m) => ({ default: m.WhyDidItNotDryTool })));
const CalculatedToBoughtTool = lazy(() =>
  import("./methods/CalculatedToBoughtTool.js")
    .then((m) => ({ default: m.CalculatedToBoughtTool })));
const FilterPressTool = lazy(() =>
  import("./methods/FilterPressTool.js")
    .then((m) => ({ default: m.FilterPressTool })));
const GasLineTool = lazy(() =>
  import("./methods/GasLineTool.js")
    .then((m) => ({ default: m.GasLineTool })));
const LavalNozzleTool = lazy(() =>
  import("./methods/LavalNozzleTool.js")
    .then((m) => ({ default: m.LavalNozzleTool })));
const HowManyPhasesTool = lazy(() =>
  import("./methods/HowManyPhasesTool.js")
    .then((m) => ({ default: m.HowManyPhasesTool })));
const TwoRootsTool = lazy(() =>
  import("./methods/TwoRootsTool.js")
    .then((m) => ({ default: m.TwoRootsTool })));
const LubScaleupTool = lazy(() =>
  import("./methods/LubScaleupTool.js")
    .then((m) => ({ default: m.LubScaleupTool })));
const MembraneSeparationTool = lazy(() =>
  import("./methods/MembraneSeparationTool.js")
    .then((m) => ({ default: m.MembraneSeparationTool })));
const UfBenchTool = lazy(() =>
  import("./methods/UfBenchTool.js")
    .then((m) => ({ default: m.UfBenchTool })));
const BatchMembraneTool = lazy(() =>
  import("./methods/BatchMembraneTool.js")
    .then((m) => ({ default: m.BatchMembraneTool })));
const LeastSquaresTool = lazy(() =>
  import("./methods/LeastSquaresTool.js")
    .then((m) => ({ default: m.LeastSquaresTool })));


// ---- Workspace shell --------------------------------------------------------

export function MethodsWorkspace() {
  // The active tool lives in methods/registry.ts, not here: the chooser is now
  // the top bar's EduTools dropdown (MenuBar), which is a SIBLING of this
  // component, not a child.  One selection, two readers.
  const tool = useActiveMethodTool();

  /* WHERE THE CHOOSER IS DRAWN, decided by the ONE derivation (2026-08-18).
   *
   * On a TOOL tab the chrome row is this tool's own -- no File, no views, one
   * Help menu -- and it leads with `Tool: <name>` (MenuBar.ToolMenu).  The row
   * below would then be a second home for one control, so it does not render
   * at all and the construction gets the height back: measured the same day,
   * 39 px at 1400x900 and 45 px at 390x844 (the touch posture's taller input).
   *
   * On a CASE tab showing EduTools in its body (`?case=…&workspace=methods`)
   * the chrome row belongs to the CASE -- File, its nine views, Help -- so the
   * chooser stays here, where it has been since it came back from the rail.
   *
   * Both readers ask `tabKindFor`, the same function MenuBar asks; neither
   * tells the other what to draw.  A flag passed between them would be one
   * decision with two homes, and the day they disagreed the tab would have two
   * choosers or none. */
  const tutorialName = useStore((s) => s.tutorialName);
  const activeWorkspace = useStore((s) => s.activeWorkspace);
  const chromeLeadsWithTheTool =
    tabKindFor({ hasCase: hasCaseOpen(tutorialName), activeWorkspace }) === "tool";

  // Case-local components reach the runs exactly as in the Explorer: merged
  // into the name-lookup catalogue, and their .dat bodies shipped to MEMFS.
  const caseRaw = useStore((s) => s.caseFiles.rawFiles);
  const catalogue = useMemo(() => mergeCatalogue(caseRaw), [caseRaw]);
  const localUnifac = useMemo(() => buildLocalUnifac(caseRaw), [caseRaw]);
  const componentFiles = useMemo(() => caseComponentFiles(caseRaw), [caseRaw]);

  // The tool's page: the chapter index reads its headings and scrolls it.
  const pageRef = useRef<HTMLDivElement>(null);

  /* NO TOOL OPEN: THE HOME (DEV.md 4c C251).  The workspace used to open on
   * McCabe-Thiele whenever the address named no tool; it now opens on the
   * home -- what an EduTool is, the guided sequences, the shelves.  The home
   * is the LAST element child, as the tool's page is (the exposure probe). */
  if (tool === null) {
    return (
      <Box style={{ position: "absolute", inset: 0, display: "flex",
        flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden" }}>
        {!chromeLeadsWithTheTool && <ToolChooser tool={null} />}
        <EduToolsFind />
        <EduToolsHome />
      </Box>
    );
  }
  const active = METHOD_TOOLS.find((m) => m.id === tool) ?? METHOD_TOOLS[0]!;

  return (
    // THE STUDENT'S WORDS (C535 S3): the origin marks below speak the
    // student's words on the families of STUDENT_WORDS_FAMILIES (Drying
    // only); every other tool keeps the kind names.  A context, no DOM.
    //   The active tool gets the WHOLE WIDTH of the workspace: the chooser is
    // one row above it, never a band beside it.  One column, no rail, no
    // reopen strip.
    <OriginWordsProvider value={originWordsMode(wordsFamilyId(tool))}>
      <Box style={{ position: "absolute", inset: 0, display: "flex",
        flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden" }}>
        {/* THE GUIDED SEQUENCE BAR (DEV.md 4c C221, C251): one compact row, only while a sequence is walked, on
            every tab kind -- a reading order over the same tools, no panel. */}
        <PathBar />
        {!chromeLeadsWithTheTool && <ToolChooser tool={tool} />}
        {/* The pedagogy line (teaches + the Theory Guide link) is rendered HERE
            for EVERY tool — every tool states its theory destination or it is
            not finished.  It used to sit inside the two in-file tools' own
            fragments and above the ten lazy ones; since the setup controls
            became a docked left panel (ui/methods/knobPanel.tsx) the tools have
            one shape, so this line has one home too.

            IT ALSO KEEPS checkGui's SABOTAGE ARM NON-VACUOUS, which is worth
            stating because it is load-bearing: the exposure probe puts `inset: 0`
            on the workspace container's LAST element child and counts what that
            covers.  With every control inside the tool's own subtree the count
            would be 0 and the harness would refuse the run as vacuous.  This
            caption sits OUTSIDE that last child, which is the one control the
            other ten pages have always rested on (exposure.mjs: reach 1). */}
        <TeachesLine tool={active} pageRef={pageRef} />
        {/* C719 S2: "Back to ..." while a concept link or a "continue to" has left a chapter. */}
        <ReturnLine />
        {/* THE ORIGIN LEGEND (DEV.md 4c C112, points 15 and 18), drawn here
            once for every tool: which of the five origins this page's numbers
            have -- read from the tool's own registry entry -- and what each
            word means.  Every result panel inside the tool carries its own
            OriginMark; tests/methodOrigins.test.ts holds the two together. */}
        <OriginLegend origins={active.origins} />
        {/* The engine's own warnings on the runs behind this page -- a model
            used outside its validity when a knob reaches an extreme, in the
            engine's words (DEV.md 4c C112, point 17).  Drawn only when there
            is something to say. */}
        <EngineCaveats />
        {/* "Find in EduTools" -- drawn once here, opened from the Find button
            on the line above and from the tab's Tool menu (DEV.md 4c C113). */}
        <EduToolsFind />
        {/* A bounded full-height flex column for the tool: each manages its own
            setup panel, and this container keeps it inside the workspace
            whatever the viewport does — never reached into, only sized. */}
        {/* `data-method-tool` names the tool the dispatch below renders, and
            `data-method-loading` marks the lazy chunk still on its way: the site
            smoke (`bin/drive-app --edutools`, DEV.md 4c C122) reads both to know
            the page it opened is the page it asked for, rendered, before it
            judges anything.  Read by nothing in the app. */}
        <Box ref={pageRef} data-method-tool={tool} style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex",
          flexDirection: "column", overflow: "hidden" }}>
          <Suspense fallback={
            <Group data-method-loading="" justify="center" mt="xl"><Loader size="sm" /></Group>
          }>
            {/* THE DISPATCH REFUSES WHAT IT DOES NOT KNOW (2026-08-18).
                This chain used to END in `<BreakthroughTool/>`, so ANY tool id it
                did not name rendered the adsorption breakthrough curve under that
                tool's caption, its "teaches" line and its Theory-Guide link — a
                page that looks finished and draws someone else's physics.  It
                nearly shipped: the Hunter-Nash tool was built, its registry entry
                written, and the only thing that stopped a Hunter-Nash page
                drawing a breakthrough curve was a human noticing.  A visible gap
                is strictly better than an invisible falsehood, so an unmounted id
                now SAYS SO, by name, where the construction would have been. */}
            {tool === "mccabe" ? (
              <McCabeTool catalogue={catalogue}
                localUnifac={localUnifac} componentFiles={componentFiles} />
            ) : tool === "psychro" ? <PsychroTool catalogue={catalogue} componentFiles={componentFiles} />
              : tool === "kremser" ? <KremserTool />
              : tool === "entu" ? <EpsilonNtuTool />
              : tool === "pinch-composite" ? <PinchCompositeTool />
              : tool === "pump-system" ? <PumpSystemTool />
              : tool === "compression" ? <CompressionTool />
              : tool === "dryer-selection" ? <DryerSelectionTool />
              : tool === "fault-diagnosis" ? <FaultDiagnosisTool />
              : tool === "plant-historian" ? <PlantHistorianTool />
              : tool === "quality-control" ? <QualityControlTool />
              : tool === "layers-of-protection" ? <LayersOfProtectionTool />
              : tool === "plant-test" ? <PlantTestTool />
              : tool === "loop-instruments" ? <LoopInstrumentsTool />
              : tool === "diffusion-and-films" ? <DiffusionFilmsTool />
              : tool === "velocity-profile" ? <VelocityProfileTool />
              : tool === "condensing-through-air" ? <CondensingThroughAirTool />
              : tool === "film-coefficient" ? <FilmCoefficientTool />
              : tool === "loop-placement" ? <LoopPlacementTool />
              : tool === "merkel" ? <MerkelTool />
              : tool === "rayleigh" ? <RayleighTool />
              : tool === "levenspiel" ? <LevenspielTool />
              : tool === "vanheerden" ? <VanHeerdenTool />
              : tool === "approach-to-equilibrium" ? <ApproachToEquilibriumTool />
              : tool === "optimal-temperature" ? <OptimalTemperatureTool />
              : tool === "limiting-reactant" ? <LimitingReactantTool />
              : tool === "reaction-enthalpy" ? <ReactionEnthalpyTool />
              : tool === "standard-state" ? <StandardStateTool />
              : tool === "equilibrium-landscapes" ? <EquilibriumLandscapesTool />
              : tool === "declared-pathways" ? <DeclaredPathwaysTool />
              : tool === "reactor-ladder" ? <ReactorLadderTool />
              : tool === "route-screening" ? <RouteScreeningTool />
              : tool === "element-potential" ? <ElementPotentialTool />
              : tool === "drying" ? <DryingCurveTool />
              : tool === "breakthrough" ? <BreakthroughTool />
              : tool === "hunter-nash" ? <TieTriangleTool />
              : tool === "extractor-hardware" ? <ExtractorHardwareTool />
              : tool === "column-control" ? <ColumnControlTool />
              : tool === "thiele" ? <ThielePelletTool />
              : tool === "fug" ? <FugShortcutTool />
              : tool === "what-is-temperature" ? <WhatIsTemperatureTool />
              : tool === "what-is-entropy" ? <WhatIsEntropyTool />
              : tool === "what-is-exergy" ? <WhatIsExergyTool />
              : tool === "utilities-heat-quality" ? <UtilitiesHeatQualityTool />
              : tool === "thermometer-trust" ? <ThermometerTrustTool />
              : tool === "property-trust" ? <PropertyTrustTool />
              : tool === "property-origins" ? <PropertyOriginsTool />
              : tool === "property-data-sources" ? <DataSourcesTool />
              : tool === "database-to-parameters" ? <DatabaseToParametersTool />
              : tool === "sentence-to-decision" ? <SentenceToDecisionTool />
              : tool === "open-molecular-tools" ? <OpenMolecularToolsTool />
              : tool === "stiff-chemistry" ? <StiffChemistryTool />
              : tool === "interior-point" ? <InteriorPointTool />
              : tool === "four-ways-mixture" ? <FourWaysMixtureTool />
              : tool === "cosmo-sac-theory" ? <CosmoSacTheoryTool />
              : tool === "local-composition" ? <LocalCompositionTool />
              : tool === "sle-pair" ? <SlePairTool />
              : tool === "unifac-theory" ? <UnifacTheoryTool />
              : tool === "pcsaft-theory" ? <PcSaftTheoryTool />
              : tool === "claus-gibbs" ? <ClausGibbsTool />
              : tool === "sour-water" ? <SourWaterTool />
              : tool === "rules-of-thumb" ? <RulesOfThumbTool />
              : tool === "ponchon-savarit" ? <PonchonSavaritTool />
              : tool === "flash-operating-line" ? <FlashOperatingLineTool />
              : tool === "bjerrum" ? <BjerrumTool />
              : tool === "salt-mixing" ? <SaltMixingTool />
              : tool === "bode" ? <BodeTool />
              : tool === "tear-streams" ? <TearStreamsTool />
              : tool === "case-assembly" ? <CaseAssemblyTool />
              : tool === "run-log" ? <RunLogTool />
              : tool === "front-end-loading" ? <FrontEndLoadingTool />
              : tool === "sines-pta" ? <SinesPtaTool />
              : tool === "ip-strategy" ? <IpStrategyTool />
              : tool === "tree-of-chemistry" ? <TreeOfChemistryTool />
              : tool === "patent-expiry" ? <PatentExpiryTool />
              : tool === "economics-errors" ? <EconomicsErrorsTool />
              : tool === "plant-running-cost" ? <PlantRunTool />
              : tool === "site-process-price" ? <SiteProcessPriceTool />
              : tool === "demand-forecast" ? <DemandForecastTool />
              : tool === "plant-cost" ? <PlantCostTool />
              : tool === "campaign-plan" ? <CampaignPlanTool />
              : tool === "transfer-unit" ? <TransferUnitTool />
              : tool === "process-safety" ? <ProcessSafetyTool />
              : tool === "overpressure" ? <OverpressureTool />
              : tool === "pool-fire" ? <PoolFireTool />
              : tool === "stack-dispersion" ? <StackDispersionTool />
              : tool === "residue-curves" ? <ResidueCurvesTool />
              : tool === "column-design" ? <ColumnDesignTool />
              : tool === "feed-stage" ? <FeedStageTool />
              : tool === "fitted-model-limits" ? <FittedModelLimitsTool />
              : tool === "column-network" ? <ColumnNetworkTool />
              : tool === "adsorption-isotherms" ? <AdsorptionIsothermsTool />
              : tool === "electrolyte-models" ? <ElectrolyteModelsTool />
              : tool === "electrolyte-parameter-sets" ? <ElectrolyteParameterSetsTool />
              : tool === "electrolyte-temperature" ? <ElectrolyteTemperatureTool />
              : tool === "electrolyte-side-by-side" ? <ElectrolyteSideBySideTool />
              : tool === "batch-adsorption" ? <BatchAdsorptionTool />
              : tool === "adsorbent-selection" ? <AdsorbentSelectionTool />
              : tool === "chromatography" ? <ChromatographyTool />
              : tool === "operator-panels" ? <OperatorPanelsTool />
              : tool === "fluidised-beds" ? <FluidisedBedsTool />
              : tool === "fast-and-slow" ? <FastSlowTool />
              : tool === "how-do-we-know-k" ? <KnowKTool />
              : tool === "methane-assembly" ? <MethaneAssemblyTool />
              : tool === "equilibrium-or-rate-based" ? <EquilibriumOrRateBasedTool />
              : tool === "column-convergence" ? <ColumnConvergenceTool />
              : tool === "one-flux-many-units" ? <OneFluxManyUnitsTool />
              : tool === "bund" ? <BundTool />
              : tool === "letdown" ? <LetdownTool />
              : tool === "control-valve" ? <ControlValveTool />
              : tool === "compressor-choice" ? <CompressorChoiceTool />
              : tool === "plant-layout" ? <PlantLayoutTool />
              : tool === "gmp-layout" ? <GmpLayoutTool />
              : tool === "syngas" ? <SyngasTool />
              : tool === "materials" ? <MaterialsTool />
              : tool === "correlation-simplicity" ? <CorrelationSimplicityTool />
              : tool === "data-reconciliation" ? <DataReconciliationTool />
              : tool === "solvent-mixture" ? <SolventMixtureTool />
              : tool === "solvent-screen" ? <SolventScreenTool />
              : tool === "linear-algebra-without-pain" ? <LinearAlgebraTool />
              : tool === "relaxation" ? <RelaxationTool />
              : tool === "wegstein" ? <WegsteinTool />
              : tool === "active-set-qp" ? <ActiveSetQpTool />
              : tool === "optimizers" ? <OptimizersTool />
              : tool === "minlp" ? <MinlpTool />
              : tool === "quasi-newton" ? <QuasiNewtonTool />
              : tool === "recycle-and-purge" ? <RecycleAndPurgeTool />
              : tool === "tank-response" ? <TankResponseTool />
              : tool === "logic-and-measurement" ? <LogicAndMeasurementTool />
              : tool === "process-formulation" ? <ProcessFormulationTool />
              : tool === "machine-stages" ? <MachineStagesTool />
              : tool === "steam-cycle-equipment" ? <SteamCycleEquipmentTool />
              : tool === "calorimetry" ? <CalorimetryTool />
              : tool === "heat-of-reaction" ? <HeatOfReactionTool />
              : tool === "kinetic-theory" ? <KineticTheoryTool />
              : tool === "excess-properties" ? <ExcessPropertiesTool />
              : tool === "electrolyte-property-ledger" ? <ElectrolytePropertyLedgerTool />
              : tool === "two-electrolyte-rulers" ? <TwoElectrolyteRulersTool />
              : tool === "isopiestic-method" ? <IsopiesticMethodTool />
              : tool === "freeze-drying" ? <FreezeDryingTool />
              : tool === "crystallization" ? <CrystallizationTool />
              : tool === "water-network" ? <WaterNetworkTool />
              : tool === "global-optimisation" ? <GlobalOptimisationTool />
              : tool === "heat-exchanger-network" ? <HeatExchangerNetworkTool />
              : tool === "stages-to-hardware" ? <StagesToHardwareTool />
              : tool === "chemical-competition" ? <ChemicalCompetitionTool />
              : tool === "chemical-network" ? <ChemicalNetworkTool />
              : tool === "choosing-a-model" ? <ChoosingAModelTool />
              : tool === "orders-of-magnitude" ? <OrdersOfMagnitudeTool />
              : tool === "gibbs-chemical-potential" ? <GibbsChemicalPotentialTool />
              : tool === "pure-fluid-states" ? <PureFluidStatesTool />
              : tool === "phases-in-contact" ? <PhasesInContactTool />
              : tool === "column-case-study" ? <ColumnCaseStudyTool />
              : tool === "column-exergy-heat-pump" ? <NotVillainTool />
              : tool === "reboiler-condenser-choice" ? <ReboilerCondenserChoiceTool />
              : tool === "packing-correlations" ? <PackingCorrelationsTool />
              : tool === "biorefinery-reactions" ? <BiorefineryReactionsTool />
              : tool === "reactive-absorption" ? <ReactiveAbsorptionTool />
              : tool === "unit-operation-principle" ? <UnitOperationPrincipleTool />
              : tool === "reaction-equilibrium" ? <ReactionEquilibriumTool />
              : tool === "ionic-solutions" ? <IonicSolutionsTool />
              : tool === "economics-from-zero" ? <EconomicsFromZeroTool />
              : tool === "local-balance" ? <LocalBalanceTool />
              : tool === "product-to-investment" ? <ProductToInvestmentTool />
              : tool === "equations-to-result" ? <EquationsToResultTool />
              : tool === "column-system" ? <ColumnSystemTool />
              : tool === "glass-column" ? <GlassColumnTool />
              : tool === "glass-adsorber" ? <GlassAdsorberTool />
              : tool === "drying-balance" ? <DryingBalanceTool />
              : tool === "mixture-equilibrium" ? <MixtureEquilibriumTool />
              : tool === "phase-contact" ? <PhaseContactTool />
              : tool === "adsorption-operation" ? <AdsorptionOperationTool />
              : tool === "heat-between-two-streams" ? <HeatBetweenTwoStreamsTool />
              : tool === "flow-in-a-line" ? <FlowInALineTool />
              : tool === "reactor-balances" ? <ReactorBalancesTool />
              : tool === "thermodynamic-system" ? <ThermodynamicSystemTool />
              : tool === "rankine-cycle" ? <RankineCycleTool />
              : tool === "heat-pump-cycle" ? <HeatPumpCycleTool />
              : tool === "cold-from-heat" ? <ColdFromHeatTool />
              : tool === "operating-window" ? <OperatingWindowTool />
              : tool === "effluent-treatment" ? <EffluentTreatmentTool />
              : tool === "gas-emissions" ? <GasEmissionsTool />
              : tool === "vacuum-system" ? <VacuumSystemTool />
              : tool === "absorption-chiller" ? <AbsorptionChillerTool />
              : tool === "titration-curve" ? <TitrationCurveTool />
              : tool === "uf-optimal-control" ? <UfOptimalControlTool />
              : tool === "model-fitting" ? <ModelFittingTool />
              : tool === "networks-in-thermodynamics" ? <NetworksInThermodynamicsTool />
              : tool === "steam-distillation" ? <SteamDistillationTool />
              : tool === "dimensionless-groups" ? <DimensionlessGroupsTool />
              : tool === "thermo-experiments" ? <ThermoExperimentsTool />
              : tool === "equilibrium-moisture" ? <WhichTowelTool />
              : tool === "dryer-diagnosis" ? <WhyDidItNotDryTool />
              : tool === "calculated-to-bought" ? <CalculatedToBoughtTool />
              : tool === "filter-press-cycle" ? <FilterPressTool />
              : tool === "useful-model" ? <UsefulModelTool />
              : tool === "particle-size-milling" ? <ParticleSizeMillingTool />
              : tool === "solid-liquid-separation" ? <SolidLiquidSeparationTool />
              : tool === "cyclones" ? <CyclonesTool />
              : tool === "gas-line" ? <GasLineTool />
              : tool === "laval-nozzle" ? <LavalNozzleTool />
              : tool === "how-many-phases" ? <HowManyPhasesTool />
              : tool === "two-roots" ? <TwoRootsTool />
              : tool === "lub-scaleup" ? <LubScaleupTool />
              : tool === "membrane-separation" ? <MembraneSeparationTool />
              : tool === "batch-membrane" ? <BatchMembraneTool />
              : tool === "uf-virtual-lab" ? <UfBenchTool />
              : tool === "least-squares" ? <LeastSquaresTool />
              : <UnmountedTool tool={active} />}
          </Suspense>
        </Box>
      </Box>
    </OriginWordsProvider>
  );
}

/** What a tool id the dispatch does not render shows instead of a diagram.
 *
 *  It names the id, says what is missing (the two lines in this file), and
 *  draws nothing.  The registry is the roadmap — a `planned` entry is meant to
 *  be selectable and honest about being planned — and this is the same posture
 *  one layer down: the tool the reader asked for is not here, and no other
 *  tool's construction is offered in its place. */
function UnmountedTool({ tool }: { tool: MethodTool }): JSX.Element {
  return (
    <Box data-method-unmounted={tool.id} style={{ flex: 1, display: "flex", alignItems: "center",
      justifyContent: "center", padding: 24 }}>
      <Alert color="yellow" variant="light" maw={560}
        title={`${tool.label} is not mounted in this build`}>
        <Text size="sm">
          The registry carries <code>{tool.id}</code>
          {tool.status === "planned" ? " as PLANNED" : ""}, and this workspace
          has no component wired to it — so there is nothing to draw.  It is
          said here rather than drawn as some other tool&apos;s construction:
          a page captioned with one method and showing another is worse than
          an empty one.
          {tool.fedBy ? ` What it waits on: ${tool.fedBy}` : ""}
        </Text>
      </Alert>
    </Box>
  );
}

// ---- The tool chooser (this tab's own, see the file header) -----------------

/** How wide the chooser is allowed to get.  A cap and not a width: below it
 *  the Select takes what the viewport has (390 px phone → ~300 px of Select),
 *  above it the row stops growing because a longer control does not read
 *  better — the longest label in the registry ("Ignition / extinction (Van
 *  Heerden)") sits inside 340 px at the `xs` font. */
const TOOL_CHOOSER_MAX_PX = 340;

/** The EduTools tab's own tool chooser: ONE row, in normal flow, above the
 *  tool.  See the file header for why it is a row and not the 252 px rail that
 *  was overruled, and why a Select rather than a Menu.
 *
 *  It reads `METHOD_TOOLS` — the ONE home — and does not keep a list of its
 *  own; a `planned` entry is rendered and DISABLED rather than filtered out,
 *  because the registry's rule is that the list is the roadmap, stated rather
 *  than implied.  Picking writes through `setActiveMethodTool`, which is also
 *  what updates the `?workspace=methods&tool=<id>` address — so the tab's URL
 *  goes on being a shareable bookmark of what is on screen. */
function ToolChooser({ tool }: { tool: MethodToolId | null }) {
  // The pointer decides TARGET SIZE and nothing else (methodsChrome.tsx: the
  // fit question and the pointer question are separate).  One Mantine size
  // step up under a finger; the lineup is identical either way.
  const coarse = useCoarsePointer();
  //  GROUPED BY THE TREE (C674 S2, 2026-12-12; before: by discipline, owner
  //  2026-08-30).  One group per node that holds chapters, titled with its
  //  path ("Unit operations > Separations > Distillation"), in tree order: the
  //  tree (curriculumTree.ts) is the one home of the arrangement.  A tool
  //  planned and not live keeps its place in its old discipline group.
  const data = useMemo(() => {
    const ix = treeIndex();
    const groups: { group: string; items: { value: string; label: string; disabled: boolean }[] }[] = [];
    for (const { node, path } of ix.nodes) {
      const items = node.children
        .filter((c): c is ChapterRef => isChapterRef(c) && ix.homeOf.get(c.tool) === node)
        .map((c) => METHOD_TOOLS.find((m) => m.id === c.tool))
        .filter((m): m is NonNullable<typeof m> => !!m)
        .map((m) => ({ value: m.id as string, label: m.label, disabled: false }));
      if (items.length > 0)
        groups.push({ group: path.slice(1).map((n) => n.title).join(" > ") || node.title, items });
    }
    const planned = METHOD_TOOLS.filter((m) => m.status !== "live")
      .map((m) => ({ value: m.id as string, label: `${m.label} (planned)`, disabled: true }));
    if (planned.length > 0) groups.push({ group: "Planned", items: planned });
    return groups;
  }, []);
  return (
    <Box style={{
      flexShrink: 0, display: "flex", alignItems: "center", gap: 8,
      padding: "4px 12px", minWidth: 0,
      borderBottom: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))",
    }}>
      <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap", flexShrink: 0 }}>
        Tool
      </Text>
      <Select
        size={coarse ? "sm" : "xs"}
        aria-label="choose an EduTools construction"
        data={data}
        placeholder="Pick a tool, or start from the home"
        value={tool}
        onChange={(v) => { if (v) setActiveMethodTool(v as MethodToolId); }}
        allowDeselect={false}
        searchable
        nothingFoundMessage="No construction by that name"
        comboboxProps={{ withinPortal: true }}
        style={{ flex: 1, minWidth: 0, maxWidth: TOOL_CHOOSER_MAX_PX }}
      />
    </Box>
  );
}

// ---- Shared panel chrome ----------------------------------------------------
//
// THREE PIECES LEFT WITH THE STRIP THEY SERVED (2026-08-18).  `ToolField` laid
// a label beside its control in a horizontal row; `SetupCollapseButton` folded
// that row; `SetupCollapsedStrip` was what the fold left behind.  All three are
// now the panel contract's own — `KnobField`, `PanelCollapseButton`,
// `PanelReopenStrip` — because the setup bar became a docked left panel
// (ui/methods/knobPanel.tsx) and a panel has ONE answer to those questions for
// the whole app.
//
// The note that used to sit on `SetupCollapsedStrip` said it "deliberately
// STAYS here rather than becoming a `PanelReopenStrip`: a docked panel folds an
// area that also has a SIZE the reader drags, and this bar has none".  That
// reasoning was right about a strip and expired the moment the strip became a
// panel; the record of it is in ui/panelContract.tsx beside METHOD_KNOBS_PANEL,
// where the next reader will be standing when the question comes up again.
//
// What the contract took from this file is unchanged and worth restating: the
// WHOLE strip is the click target, it carries a SCENT of what is folded away,
// and it is keyboard-reachable.  What was LOST with the strip is its summary
// line ("benzene / toluene · γ NRTL · P 1.013 bar") and its `⚠ N` alert pill:
// the panel's scent is one word.  That is not a silent loss — the alerts
// themselves never lived in the strip, they live in the content column and stay
// on screen whether the panel is folded or not, which is strictly more visible
// than a counted pill.

/** The one-line "what this construction teaches" caption + the tool's Theory
 *  Guide link — rendered directly under the toolbar so the pedagogy is stated
 *  before the plot. */
export function TeachesLine({ tool, pageRef }: {
  tool: MethodTool; pageRef: React.RefObject<HTMLDivElement>;
}) {
  /* Narrow viewports wrap to two clamped lines instead of an ellipsis that
   * would eat most of the sentence on a phone-width screen.
   *
   * THIS ONE STAYS A BREAKPOINT, deliberately (audited 2026-08-17).  It is a
   * width question — it never had anything to do with the pointer, and the
   * coarse term that used to ride inside `useNarrowViewport` was pure harm
   * here: a tablet with 1800 px of room clamped a one-line caption to two.
   * But it is not a question `fitsRow` can answer either, because there is
   * nothing fixed to measure: the sentence is a different length for each of
   * the twelve tools, and the honest measurement (does THIS caption fit?)
   * would have to be taken on the wrapped shape it produces, which is the
   * measurement that cannot be taken.  What is being declared is a READING
   * judgement — below `sm` a column is too narrow for an elided sentence to
   * survive — so a declared breakpoint is the right instrument and it is
   * stated as a judgement rather than dressed as a measurement. */
  const narrow = useNarrowViewport();
  //  C535 Drying pilot: on a family in the pilot (STUDENT_WORDS_FAMILIES) the
  //  chapter asks for a PREDICTION, and the tool's `teaches` sentence states the
  //  answer above it (the external review, point 3).  There the line reads the
  //  family and the chapter's one-line `why` instead; `teaches` still serves
  //  the catalogue, the home and Find.
  const fam = familyOf(tool.id);
  //  2026-12-21: every family, not the pilot alone.  `teaches` is a catalogue
  //  paragraph; on a page it was cut by the ellipsis after a dozen words.
  //  2026-12-23: a node with one chapter has no family, so its page fell back to
  //  the paragraph; its line is read from the node that holds the chapter.
  const home = fam ?? treeIndex().homeOf.get(tool.id) ?? null;
  const why = fam ? fam.steps.find((s) => s.tool === tool.id)?.why
    : treeIndex().homeOf.get(tool.id)?.children.filter(isChapterRef).find((c) => c.tool === tool.id)?.why;
  const caption = why !== undefined ? `${home!.title}: ${why}` : tool.teaches;
  return (
    <Group gap={6} wrap="nowrap" align={narrow ? "flex-start" : "center"} px={12} py={4}
      style={{ flexShrink: 0 }}>
      {/* Phone: the caption is not drawn -- its content is the chapter's own
          first paragraph (handbook chapters) or the family's `why`; the first
          screen belongs to the page. */}
      {!narrow && (
        <Text size="xs" c="dimmed"
          style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {caption}
        </Text>
      )}
      {/*  THE CURATOR, NAMED WHERE THE STUDENT IS.  Vitor, 2026-09-24: the
          person who curates an EduTool should be mentioned on it, not only
          on the guide's front matter -- a student opens the TOOL.  The name
          is VISIBLE rather than hidden behind the hover, because being
          mentioned is the whole point; the tooltip carries the affiliation
          and what curation means.  Only tools that declare one draw it, so
          silence keeps meaning "nobody has reviewed this".  */}
      {tool.curator && (
        <Tooltip withArrow multiline w={320}
          label={`${tool.curator.name}, ${tool.curator.affiliation} — reviewed `
            + "this tool for correctness and answers for that review.  "
            + "Curation is not authorship: curators hold no copyright in "
            + "this work."}>
          <Badge size="xs" variant="light" color="gray" style={{ flexShrink: 0 }}
            aria-label={`Curated by ${tool.curator.name}`}>
            curated by {tool.curator.name}
          </Badge>
        </Tooltip>
      )}
      {tool.theory && (
        <Tooltip label="Open the matching section of the Theory Guide" withArrow>
          <ActionIcon component="a" href={theoryUrl(tool.theory)} target="_blank"
            rel="noopener noreferrer" variant="subtle" size="sm" color="gray"
            aria-label="open the Theory Guide">
            <IconBook size={14} />
          </ActionIcon>
        </Tooltip>
      )}
      {/*  FIND AND CHAPTERS (DEV.md 4c C113).  The Find searches every
          EduTool and opens one AT a chapter; the chapter index (shown on a
          long page only) jumps inside this one.  Both sit at the END of the
          line so the caption keeps the room it reads in, and both are
          visible words on a desk -- hover is never load-bearing (§9). */}
      <Group gap={4} wrap="nowrap" ml="auto" style={{ flexShrink: 0 }}>
        {narrow ? (
          <ActionIcon variant="default" size="md" onClick={openEduToolsFind}
            aria-label="find in EduTools: every tool and chapter">
            <IconSearch size={14} />
          </ActionIcon>
        ) : (
          <Button size="compact-xs" variant="default"
            leftSection={<IconSearch size={12} />}
            onClick={openEduToolsFind}
            aria-label="find in EduTools: every tool and chapter">
            Find
          </Button>
        )}
        <ChapterIndex rootRef={pageRef} tool={tool.id} />
      </Group>
    </Group>
  );
}



