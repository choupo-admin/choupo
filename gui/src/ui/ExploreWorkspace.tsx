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
  ExploreWorkspace — the interactive Property Explorer.

  A visualiser scratchpad (gui-credo.md §3; design in docs/property-explorer-
  design.md): browse the standard catalogue, build a SET, pick a PLOT TYPE
  (gated by set size, disabled-with-reason — the "see, then decide" pedagogy),
  SEE the curve.  Reimplements ZERO physics: each plot synthesizes a transient
  choupoProps case (case/exploreSynth.ts), runs it via the WASM adapter (the
  SAME engine op an authored case uses), renders with CsvAutoPlot.  Nothing is
  written to disk; "Author this exploration" is the hand-off.

  PURE vs MIXTURE (the pedagogy that drives the layout): composition is shown
  ONLY where it changes the answer.  A per-component property (Psat, ...) is an
  intrinsic PURE-component curve — one curve per selected compound, composition
  irrelevant; the controls hide composition and say so.  A mixture scalar
  (Z, v_molar, H, S, ...) is evaluated at a composition (equimolar by default),
  shown with a loud badge.  Binary VLE sweeps composition along the x-axis, so
  composition appears there as the axis.  Ternary is gated until the engine op
  lands (Fase B) — never faked in TS.

  PROPERTY-PURE since 2026-08-15: the two METHOD CONSTRUCTIONS this workspace
  used to host (McCabe-Thiele, the psychrometric chart) moved to the EduTools
  workspace (MethodsWorkspace.tsx — the module keeps its `methods` name, which
  is the URL key and a deep-link contract; EduTools is the word on screen).
  Criterion: method-construction → EduTools; property-surface → Explorer.  The
  shared engine feeds live in case/methodFeeds.ts — the T-x-y / γ(x) / flash
  lenses here consume the SAME binaryVleSpec the EduTools McCabe tool does (one
  home, no drift).
\*---------------------------------------------------------------------------*/

import type { ReactNode } from "react";
import { Children, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { openAppTab, toolsTabSearch } from "./openInTab.js";
import { psychroPairOf } from "./methods/psychroSeed.js";
import { screenLinkLabel, screenSoluteFor, solventScreenSearch } from "./methods/solventScreenSeed.js";
import {
  ActionIcon, Alert, Anchor, Badge, Box, Button, Chip, Code, Collapse, CopyButton, Group, Loader, NumberInput,
  Popover, SegmentedControl, Select, Stack, Switch, Text, Tooltip,
} from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import {
  IconAdjustmentsHorizontal, IconBook, IconChartLine, IconChevronDown, IconListDetails,
} from "@tabler/icons-react";

import { resolveAdapter } from "../adapters/index.js";
import { EXPLORE_OUTPUT, synthesizeExploreCase, type ExploreSpec } from "../case/exploreSynth.js";
import { CATALOGUE, caseComponentFiles, caseComponents, mergeCatalogue, metaByName, rawRecordFor, type ComponentMeta } from "../case/catalogue.js";
import { readComponentRecord } from "../case/componentRecord.js";
import { fromJson, serialize } from "../dict/index.js";
import { CsvAutoPlot, axisDisplay } from "./plotting/CsvAutoPlot.js";
import { GibbsMapPanel } from "./GibbsMapPanel.js";
import type { JsonDict } from "../dict/index.js";
import { PurePhaseDiagram } from "./plotting/PurePhaseDiagram.js";
import { PxyPlot } from "./plotting/PxyPlot.js";
import { BinaryLlePlot } from "./plotting/BinaryLlePlot.js";
import { dropCsvColumn } from "./plotting/csvShape.js";
import {
  shapeSteamCsv, steamViewKey, steamViews, type SteamMode,
} from "./plotting/steamViews.js";
import { CompoundBrowser } from "./explore/CompoundBrowser.js";
import { predictedAmong, predictedRecord } from "../case/predictedCatalogue.js";
import {
  EXPLORER_GUIDE_CATALOGUE, componentsInSearch, exploreViewInSearch, lensInSearch, type ExploreView,
} from "./explore/selectionLink.js";
import { guideUrl } from "../help/guideLinks.js";
import { EstimateForm } from "./explore/EstimateForm.js";
import { ComponentInspector } from "./explore/ComponentInspector.js";
import { EvidenceLens } from "./explore/EvidenceLens.js";
import { PhaseSplitLens } from "./explore/PhaseSplitLens.js";
import { EnvelopeLens } from "./explore/EnvelopeLens.js";
import {
  CATALOGUE_BROWSER_PANEL, EXPLORE_SET_PANEL, PanelCollapseButton, PanelReopenStrip, PanelResizeHandle,
  panelBoxProps, usePanel, usePanelShortcut, type PanelHandle,
} from "./panelContract.js";
import { useMeasuredBoxWidth, useNarrowViewport } from "./methods/methodsChrome.js";
import { binaryPxySpec, binaryVleSpec, orderBinaryByVolatility, readPxyCsv, supercriticalNotes } from "../case/methodFeeds.js";
import { buildLocalUnifac, unifacGroupsBlock, hasUnifacGroups } from "../case/unifacGroups.js";
import {
  ACTIVITY_MODELS, EOS_MODELS, TRANSPORT_MODELS, activityVerdict, chooseActivity, chooseEos, chooseTransport,
  eosVerdict, refusalAdvice, transportVerdict,
  type ApplicabilityCtx,
} from "../case/modelApplicability.js";
import { EngineRefusal } from "./explore/EngineRefusal.js";
import { PLOT_KINDS, type PlotKind, viewsFor } from "../case/exploreViews.js";
import { LENS_SHORT, PLOT_TYPES, defaultLensFor, type PlotType } from "../case/exploreLenses.js";
import { defaultMapMetric, gibbsMapAtoms, mapMetricCandidates, parseFormulaAtoms } from "../case/gibbsMapSpec.js";
import { PURE_PROPS, isPureProp, scanPropertyKeys } from "../case/scanProperties.js";
import { theoryUrl } from "../case/exploreTheory.js";
import { hasPair } from "../case/pairsCatalogue.js";
import { mergeTernaryCsvs, workerCount } from "../case/ternaryParallel.js";
import {
  BJERRUM_FAMILIES, bjerrumChunks, bjerrumEngineNotes, bjerrumOutput, bjerrumPhGrid,
  collapseChargeAdvisories, familyById, mergeBjerrumCsvs, parseChargeResiduals,
  parseRefusalPoint, splitPhMarkers,
} from "../case/bjerrumSweep.js";
import { BjerrumPlot } from "./plotting/BjerrumPlot.js";
import { familyForProperty, mergeMethodCsvs, methodSpread, specForModel } from "../case/methodCompare.js";
import { PLOT_COLORS } from "./plotting/plotly.js";
import { useStore } from "../state/store.js";
import {
  kToDisplay, paToDisplay, parseTemperature, parsePressure, temperatureLabel, pressureLabel,
} from "../state/displayUnits.js";

// PLOT_TYPES (the lens catalogue), LENS_SHORT (its toolbar words) and the
// PlotType shape moved to case/exploreLenses.ts (2026-09-21), beside the
// PLOT_KINDS enumeration they label.  They had lived 150 lines into this
// component, where no test could reach them, so a lens could join the union,
// be gated correctly, and still arrive on the strip with no word of its own.


// PURE_PROPS / isPureProp and the rule for WHICH per-component curves a scan
// asks for moved to case/scanProperties.ts (2026-09-21): the property list and
// the `skipped` note were two homes for one fact, and they disagreed.
const MIXTURE_PROPS = ["Z", "v_molar", "Cp_ig", "H_real", "S_real"];
// Transport properties are their OWN family: the engine computes them from
// (T, x) only — they NEVER call the EOS (PropertyEvaluator.cpp:117-131).  The
// model is chosen WITHIN a family (Andrade vs Vogel), never across to the EOS.
const TRANSPORT_PROPS = ["viscosity_liquid", "viscosity_gas", "thermal_conductivity_liquid", "thermal_conductivity"];
// The ONLY scan properties that actually call eos() (PropertyEvaluator.cpp:111-114);
// the EOS picker shows for these alone (positive allowlist, not subtraction).
const EOS_PROPS = ["Z", "v_molar", "H_real", "S_real"];
const isTransportProp = (p: string) => TRANSPORT_PROPS.includes(p);
// Pretty labels for the transport keys (the engine keys are long/underscored).
const TRANSPORT_LABEL: Record<string, string> = {
  viscosity_liquid: "μ liquid", viscosity_gas: "μ gas",
  thermal_conductivity_liquid: "k liquid", thermal_conductivity: "k gas",
};
// Transport correlations with a real within-family CHOICE — the picker appears
// ONLY where choosing moves the curve.  Gas viscosity/conductivity are pinned
// to Chung / Eucken here: since 2026-09-06 the engine also registers
// ChapmanEnskog and modifiedEucken, but Chapman-Enskog reads a `lennardJones {}`
// block that NO public catalogue record carries yet (the blocks live in
// data/local/ and in one case-local witness), so a picker offering it would
// offer a model that refuses on every record the Explorer can select.  The
// picker for the gas families is the named absence, not the models.
//  The liquid families offer what the ENGINE registers and what the records hold
//  (case/modelApplicability.ts TRANSPORT_MODELS).  Until 2026-11-25 the screen offered
//  Andrade/Vogel (a form 6 records carry; 396 carry chemsepEq101, which the picker
//  did not list: 1301 of 1312 catalogue runs refused) and Latini (not registered:
//  591 of 656 refused).
function transportModelsFor(property: string): string[] {
  return TRANSPORT_MODELS[property]?.models ?? [];
}

// Scaling (SI vs recovery): the editable water analysis.  Master ions the
// standards speciation catalogue covers, with MW [g/mol] copied from
// data/standards/electrolyte/ions.dat ONLY for the mg/L <-> mol/kg display
// conversion (at rho ~ 1 kg/L, dilute) — the synthesized dict always carries
// mol/kg water; the engine never sees mg/L.  Defaults = the representative
// brackish groundwater of tutorials/props/electrolyte/scaling_ro_brackish
// (~1500 mg/L TDS, charge-balanced).
const SCALING_IONS: { ion: string; mw: number }[] = [
  { ion: "Ca", mw: 40.078 }, { ion: "Mg", mw: 24.305 }, { ion: "Na", mw: 22.99 },
  { ion: "K", mw: 39.098 }, { ion: "Cl", mw: 35.453 }, { ion: "SO4", mw: 96.06 },
  { ion: "HCO3", mw: 61.02 },
];
const BRACKISH_DEFAULT: { [ion: string]: number } = {
  Ca: 0.0021, Mg: 0.0011, Na: 0.0158, K: 0.0003,
  Cl: 0.0124, SO4: 0.0026, HCO3: 0.0030,
};
// The minerals the equilibrium toggle drives to SI = 0 — the canonical RO/NF
// scaling pair (carbonate + sulfate) the scan already reports SI for, matching
// tutorials/props/electrolyte/precipitation_ro_brackish.  NOT a user picker:
// equilibrate the same minerals the scaling kind tracks (credo — no extra
// mineral selector).  calcite ACIDIFIES (releases H+ into the pH-solve row);
// gypsum couples through the shared Ca.
const SCALING_EQUIL_MINERALS = ["calcite", "gypsum"];

// SI = log10(IAP/K): the zero crossing IS the lesson (max safe recovery).
const SI_REFERENCE = [
  { y: 0, label: "saturation — above this line the mineral precipitates" },
];


// (dropCsvColumn moved to plotting/csvShape.ts 2026-08-15 — it is shared with
// the Methods workspace's McCabe tool now.  The scaling CSV's ionic-strength
// column I [mol/kg] is dropped there so it reads out as text, not on the SI
// axis; the T-x-y family drops the liquid_stable probe column the same way.)

// (The IF97 view tables + shapeSteamCsv moved to plotting/steamViews.ts — the
// "which property view is in force" decision had a copy here and a copy in the
// toolbar, and after a mode switch they disagreed.  One home, unit-tested.)

/** First and last value of a named CSV column (the scan end-points). */
function csvColumnEnds(csv: string, name: string): { first: number; last: number } | null {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const i = lines[0]!.split(",").map((s) => s.trim()).indexOf(name);
  if (i < 0) return null;
  const first = parseFloat(lines[1]!.split(",")[i] ?? "");
  const last = parseFloat(lines[lines.length - 1]!.split(",")[i] ?? "");
  return Number.isFinite(first) && Number.isFinite(last) ? { first, last } : null;
}

// (theoryAnchor / theoryUrl moved to case/exploreTheory.ts on 2026-08-18 —
// a pure decision a test can import without a React tree, which is what let it
// be gated at last.  See that file's header and tests/exploreTheoryAnchors.)

function num(v: number | string, fallback: number): number {
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

export function ExploreWorkspace() {
  //  THE SET COMES FROM THE ADDRESS (2026-09-03).  The Compounds tab chooses
  //  and hands over by link (`?workspace=properties&components=water,ethanol`;
  //  `?workspace=explore` with a set reaches here too -- the first build's
  //  spelling, honoured in state/workspaceUrl.ts and REWRITTEN to the
  //  canonical word at boot, so the address a student copies out names the
  //  screen it shows);
  //  one-tab-one-thing forbids a tab that depends on state its own address
  //  does not name, so there is no shared store and no localStorage here.
  //  An EMPTY address is the normal case and not a lesser one -- this tab is a
  //  door, not the second half of a wizard.
  //
  //  A name the catalogue cannot resolve is DROPPED FROM THE SET AND SAID
  //  ALOUD, in its own alert: silently plotting two of the three components a
  //  URL asked for is the failure mode a shared link makes likely (a typo, a
  //  case-local component that only exists inside somebody's case), and the
  //  reader would have no way to notice.
  const boot = useMemo(() => {
    const asked = typeof window === "undefined"
      ? [] : componentsInSearch(window.location.search);
    const known = asked.filter((n) => !!rawRecordFor(n));
    return { known, missing: asked.filter((n) => !known.includes(n)) };
  }, []);
  const [selected, setSelected] = useState<string[]>(boot.known);
  const [linkRefused, setLinkRefused] = useState<string[]>(boot.missing);
  //  THE VIEW (2026-10-21, DEV.md 4c C116).  Explore is ONE tab with two
  //  views of this one set: the CATALOGUE (browse the substances, read a
  //  record, estimate a missing one) and the SURFACES (every lens).  They
  //  used to be two tabs -- "Explore" and "Property surfaces" -- labelled
  //  against their internal keys, and the catalogue's only act the surfaces
  //  lacked was a wider inspector and a link.  The view is switched IN PLACE
  //  and written to the address with the set, so the picture a professor
  //  pastes is the one a student gets; absent from the address, the set
  //  decides (selectionLink `exploreViewInSearch`).
  const [view, setView] = useState<ExploreView>(() =>
    (typeof window === "undefined"
      ? (boot.known.length ? "surfaces" : "catalogue")
      : exploreViewInSearch(window.location.search)));
  //  D1 (2026-09-21): the boot lens is a DECISION, not a literal.  Every
  //  selection used to open on the property scan, whose own boot property is
  //  Psat -- so `?components=water,NaCl` opened on the engine refusing
  //  `Psat_NaCl`, a red banner before the student had touched anything.  The
  //  class knows better, and `defaultLensFor` only ever names a lens
  //  `viewsFor` agrees applies.  Boot-ONLY: the lens must not move under a
  //  reader who then adds a compound.
  //
  //  CATALOGUE, not the merged pool: `boot.known` is filtered through
  //  `rawRecordFor`, which resolves the SHARED catalogue only, so a name that
  //  reached this state is one CATALOGUE holds.  The merged pool is a memo
  //  declared further down anyway, and a boot decision must not wait for it.
  //
  //  `lens=<kind>` in the address (2026-10-20, DEV.md 4c C117) names the lens
  //  to open on, honoured only where the strip would offer it for this set
  //  (a pasted link must not open a lens the set cannot answer); absent, the
  //  class default as before, so every older address boots as it did.
  const [plotType, setPlotType] = useState<PlotKind>(() => {
    const asked = typeof window === "undefined" ? null : lensInSearch(window.location.search);
    const noLocal = buildLocalUnifac({});
    if (asked && (PLOT_KINDS as readonly string[]).includes(asked)
        && viewsFor(boot.known, CATALOGUE, noLocal).has(asked as PlotKind))
      return asked as PlotKind;
    return defaultLensFor(boot.known, CATALOGUE, noLocal);
  });
  /* The resizable left-component-bar (Vítor's ask) — drag the right border,
   * double-click to reset, `[` to fold, persisted per reader.
   *
   * It USED to be `useRailWidth()`, a hook written for this rail alone with
   * this rail's three numbers baked in.  Its mechanics were the best in the
   * app and are exactly what `ui/panelContract.tsx` now gives every rail and
   * the bottom window; what it could not do was be reused, which is why five
   * other panels had no resize at all.  Nothing here changed for the reader:
   * same keys, same clamp, same lossless fold. */
  const host = useMeasuredBoxWidth<HTMLDivElement>();
  const rail = usePanel(EXPLORE_SET_PANEL, { availablePx: host.width });
  usePanelShortcut(rail);
  //  The CATALOGUE view's browser: the same CompoundBrowser, on the wider
  //  panel the catalogue tab had (`contentMin: 0`, no shortcut -- a catalogue
  //  you cannot pick from is a different screen, so nothing folds it).  Two
  //  handles because the two views want two widths, each remembered.
  const catRail = usePanel(CATALOGUE_BROWSER_PANEL);
  //  The phone posture, read from its ONE home (methodsChrome).  It decides
  //  one thing here: whether the lens's controls sit inline in the toolbar or
  //  fold behind a single menu-button (ToolbarFold).
  const narrow = useNarrowViewport();
  // scan controls
  const [property, setProperty] = useState("Psat");
  const [axisVar, setAxisVar] = useState<"T" | "P">("T");
  // Swept-axis range kept PER DIMENSION (K vs Pa) so switching the axis or the
  // plot kind never re-reads a pressure as a temperature: the psychrometric
  // chart reads the T-range in Kelvin even right after a P-scan.
  const [tFrom, setTFrom] = useState(290);    // K
  const [tTo, setTTo] = useState(380);        // K
  const [pFrom, setPFrom] = useState(5e4);    // Pa (0.5 bar)
  const [pTo, setPTo] = useState(5e5);        // Pa (5 bar)
  const fromV = axisVar === "T" ? tFrom : pFrom;
  const toV = axisVar === "T" ? tTo : pTo;
  const setFromV = axisVar === "T" ? setTFrom : setPFrom;
  const setToV = axisVar === "T" ? setTTo : setPTo;
  const [fixedT, setFixedT] = useState(298.15); // K, when P is swept
  // shared
  const [nPts, setNPts] = useState(60);
  const [tieStride, setTieStride] = useState(4);  // ternary LLE tie-line density
  const [fixedP, setFixedP] = useState(101325); // Pa (canonical SI; display via the Units menu)
  const [eosPick, setEos] = useState("idealGas");
  const [transportPick, setTransportModel] = useState("chemsepEq101"); // the student's pick; the model that runs is `transportModel`
  // (v) multi-method comparison
  const [compareOn, setCompareOn] = useState(false);
  const [compareModels, setCompareModels] = useState<string[]>([]);
  const [compareInfo, setCompareInfo] = useState<{ models: string[]; spread: { absMax: number; relMaxPct: number }; property: string } | null>(null);
  const [activityPick, setActivity] = useState("NRTL"); // for VLE templates: the student's pick; `activity` below is what RUNS
  // (Psychrometry state left with the psychro lens for the Methods workspace,
  // 2026-08-15.)
  // Scaling: the water analysis (TOTAL molalities, mol/kg water — canonical;
  // the unit select converts for DISPLAY only), pH, recovery range.  Setting
  // an ion to 0 drops it from the synthesized `totals {}`.
  const [ionTotals, setIonTotals] = useState<{ [ion: string]: number }>({ ...BRACKISH_DEFAULT });
  const [ionUnit, setIonUnit] = useState<"mg/L" | "mol/kg">("mg/L");
  // pH default = SOLVED from electroneutrality (`pH solve;` — the honest
  // flagship: the engine announces the feed charge imbalance the solved pH
  // absorbs).  "given" holds the numeric pH across the scan instead.
  const [scalingPHMode, setScalingPHMode] = useState<"solve" | "given">("solve");
  const [scalingPH, setScalingPH] = useState(7.8);
  // closed (default): DIC concentrates with the water.  open: the analysis
  // equilibrates with CO2(g) at pCO2 -> `atmosphere { pCO2 <v> atm; }`.
  const [scalingAtm, setScalingAtm] = useState<"closed" | "open">("closed");
  const [scalingPCO2, setScalingPCO2] = useState(4.2e-4);  // atm
  const [scalingT, setScalingT] = useState(298.15);        // K (engine default)
  // Ionic-activity model: davies (extended-DH, default, to I ≈ 0.5) vs pitzer
  // (Pitzer-HMW, brine-grade, to I ≈ 6).  The SI curves FORK at high I — the
  // flagship differentiator the engineering recovery decision flips on.
  const [scalingActivity, setScalingActivity] = useState<"davies" | "pitzer">("davies");
  // Equilibrium precipitation: off (default) = SI-only propensity curve; on =
  // let the canonical RO scaling minerals (calcite, gypsum) precipitate to
  // SI = 0 and report the amount (the thermodynamic CEILING, not a deposit
  // prediction).  Same mineral set the scan already reports SI for; no picker.
  const [scalingEquil, setScalingEquil] = useState(false);
  // Optional feed flow [m3/h] -> the kg/day scale-rate column (only with equil).
  const [scalingFeedFlow, setScalingFeedFlow] = useState(10);

  // ---- Species distribution vs pH (Bjerrum) state --------------------------
  // The FAMILY is a master ion of the curated speciation network, not a
  // flowsheet component, so it lives here beside the scaling analysis rather
  // than in the compound rail.  `bjTotal` is the master's total [mol/kg water]
  // — under an OPEN atmosphere the engine announces that it is only an initial
  // guess, because the pin then decides that total.
  const [bjFamily, setBjFamily] = useState(BJERRUM_FAMILIES[0]!.id);
  const [bjTotal, setBjTotal] = useState(BJERRUM_FAMILIES[0]!.total);   // mol/kg
  // The salt's counter-ion, as a second `totals {}` entry.  Its DEFAULT makes
  // the feed the neutral salt the family's note names; the number is the
  // reader's to change, and setting it to 0 declares a bare master ion — which
  // pins the net charge at a whole equivalent everywhere, honestly and
  // uselessly.  See BjerrumFamily.counter for why it is offered.
  const [bjCounter, setBjCounter] = useState(
    (BJERRUM_FAMILIES[0]!.counter?.perMaster ?? 0) * BJERRUM_FAMILIES[0]!.total);
  const [bjPhFrom, setBjPhFrom] = useState(2);
  const [bjPhTo, setBjPhTo] = useState(12);
  const [bjT, setBjT] = useState(298.15);                               // K
  const [bjOpen, setBjOpen] = useState(false);
  const [bjPgas, setBjPgas] = useState(4.2e-4);                         // atm
  // What the last sweep actually delivered.  Counts, not booleans: "38 of 41
  // points answered" and "41 of 41" are different facts, and so are "the
  // titrant was measured at every point" and "at some".  `refusals` quotes the
  // engine verbatim — a band the model refused is a STATED gap in the diagram,
  // never a silently shortened curve.
  const [bjRun, setBjRun] = useState<{
    points: number; total: number; charged: number;
    refusals: { pH: number; message: string }[];
  } | null>(null);

  // ---- Gibbs equilibrium map state ----------------------------------------
  const [gmFeed, setGmFeed] = useState<{ [c: string]: number }>({});
  const [gmTfrom, setGmTfrom] = useState(573.15);   // K
  const [gmTto, setGmTto] = useState(973.15);
  const [gmPfrom, setGmPfrom] = useState(1.0e5);    // Pa
  const [gmPto, setGmPto] = useState(3.0e7);
  const [gmMetricSp, setGmMetricSp] = useState<string | null>(null);
  const [gmDeltaT, setGmDeltaT] = useState(0);      // K, advanced-only
  const [gmAdvanced, setGmAdvanced] = useState(false);
  const [recFrom, setRecFrom] = useState(0);
  const [recTo, setRecTo] = useState(0.85);
  // Steam tables (IF97): mode + per-mode T range (canonical SI, K) + isobar P.
  // Saturation defaults span regions 1/2 on the line (0.01–350 °C); the op
  // itself runs to the critical point (region 3's two branches above 350 °C);
  // the isobar defaults match the tutorial's 1 bar / 20–300 °C scan.
  const [steamMode, setSteamMode] = useState<SteamMode>("saturation");
  const [steamProp, setSteamProp] = useState("h");   // display-side column pick
  const [satFrom, setSatFrom] = useState(273.16);    // K (0.01 °C)
  const [satTo, setSatTo] = useState(623.15);        // K (350 °C)
  const [isoFrom, setIsoFrom] = useState(293.15);    // K (20 °C)
  const [isoTo, setIsoTo] = useState(573.15);        // K (300 °C)
  const [steamP, setSteamP] = useState(1.0e5);       // Pa (1 bar)

  const [csv, setCsv] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Op advisories lifted off the run LOG (the Explorer has no log tab — the
  // engine's honesty lines, e.g. scalingScan's Davies trust-range warning,
  // must not be swallowed).
  const [opAdvisories, setOpAdvisories] = useState<string[]>([]);
  //  EX-06 (2026-11-15): the engine's own "ABOVE its critical temperature"
  //  sentences from a binary-VLE run (T-x-y, y-x, P-x-y), shown ON THE FIGURE
  //  as well as in the footer: a component above its Tc has no vapour
  //  pressure, and the curve drawn on a continued law is not a saturation
  //  curve.  Not refused -- said where the curve is.
  const [supercritNotes, setSupercritNotes] = useState<string[]>([]);
  const [snippetOpen, setSnippetOpen] = useState(false);
  // The honesty footer (alerts + validity readouts) collapses to a `⚠ N` pill
  // so it never pushes the plot's top origin down — but it stays VISIBLE
  // (numerical-honesty credo), defaulting OPEN whenever there is something to
  // say.  A user can fold it; a NEW alert re-expands it (see the effect below).
  const [footerOpen, setFooterOpen] = useState(true);

  // Display units (the TopBar Units menu) — state stays canonical SI; the inputs
  // convert for DISPLAY only, so the synthesized propsDict is always SI.
  const prefs = useStore((s) => s.displayPrefs);
  const Tu = prefs.temperature, Pu = prefs.pressure;
  // from/to carry the SWEPT-axis dimension: K (T-axis) or Pa (P-axis), in SI.
  const axisToDisp = (si: number) => (axisVar === "T" ? kToDisplay(si, Tu) : paToDisplay(si, Pu));
  const axisToSI   = (d: number)  => (axisVar === "T" ? parseTemperature(d, Tu) : parsePressure(d, Pu));
  const axisUnit   = axisVar === "T" ? temperatureLabel(Tu) : pressureLabel(Pu);

  // Scaling analysis: mol/kg (canonical, what the dict carries) <-> the chosen
  // display unit.  mg/L converts at rho ~ 1 kg/L (a dilute analysis) — a
  // DISPLAY convenience exactly like kToDisplay, not engine physics.
  const ionToDisp = (m: number, mw: number) =>
    ionUnit === "mg/L" ? Number((m * mw * 1000).toFixed(2)) : m;
  const ionToMolal = (d: number, mw: number) =>
    ionUnit === "mg/L" ? d / (mw * 1000) : d;

  // Case-local components (G1/G2): when a case is open, its constant/components/
  // *.dat appear in the browser, supply UNIFAC groups, and ship to the WASM run.
  // With no case open, all three are empty → behaviour identical to the
  // standalone Explorer (mergeCatalogue returns the same CATALOGUE reference).
  const openCaseRaw = useStore((s) => s.caseFiles.rawFiles);
  //  A compound picked from the predicted catalogue: its record travels with the
  //  run as a component file of the case, under its own header, so every lens
  //  reads it as it reads any other.  The open case's own files win.
  const [predictedFiles, setPredictedFiles] = useState<Record<string, string>>({});
  const caseRaw = useMemo(() => Object.keys(predictedFiles).length === 0 ? openCaseRaw
    : { ...predictedFiles, ...openCaseRaw }, [openCaseRaw, predictedFiles]);
  const addPredicted = useCallback(async (name: string) => {
    const body = await predictedRecord(name);
    setPredictedFiles((f) => ({ ...f, [`constant/components/${name}.dat`]: body }));
  }, []);
  //  An address may name compounds of the predicted catalogue: their records are
  //  fetched, and only a name neither catalogue holds stays refused.
  useEffect(() => {
    let live = true;
    void (async () => {
      const found = await predictedAmong(boot.missing);
      await Promise.all(found.map(addPredicted));
      if (!live || found.length === 0) return;
      setSelected((s) => [...s, ...found.filter((n) => !s.includes(n))]);
      setLinkRefused((r) => r.filter((n) => !found.includes(n)));
    })().catch(() => { /* catalogue not served: the names stay refused, and said */ });
    return () => { live = false; };
  }, [boot, addPredicted]);
  //  the pH each membrane pass of the OPEN case solved (kpi split_pH): drawn as markers on the Bjerrum plot
  const runKpisForBjerrum = useStore((s) => s.runResult?.kpis);
  // catalogue (merged) = the flat NAME-LOOKUP pool (gating, metaByName);
  // caseList = the SEPARATE case-component list the browser shows apart from
  // the standard catalogue; localComponentFiles = those bodies flattened to the
  // case root so the synthesized flat run resolves a sector-nested component.
  const catalogue = useMemo<ComponentMeta[]>(() => mergeCatalogue(caseRaw), [caseRaw]);

  // Default metric species (ONE home, case/gibbsMapSpec.ts): the one spanning
  // the MOST distinct elements among those that HAVE a fluid mole fraction --
  // a pure solid is never offered.  Used identically by the dropdown value
  // and the spec target so they never disagree.
  const gmMetricOptions = useMemo(() => mapMetricCandidates(selected, catalogue),
    [selected, catalogue]);
  const gmDefaultSpecies = useMemo(() => defaultMapMetric(selected, catalogue),
    [selected, catalogue]);
  const gmMetricShown = gmMetricSp && gmMetricOptions.includes(gmMetricSp)
    ? gmMetricSp : gmDefaultSpecies;

  const caseList = useMemo<ComponentMeta[]>(() => caseComponents(caseRaw), [caseRaw]);
  const localUnifac = useMemo(() => buildLocalUnifac(caseRaw), [caseRaw]);
  const localComponentFiles = useMemo<Record<string, string>>(() => caseComponentFiles(caseRaw), [caseRaw]);
  const hasLocal = Object.keys(localComponentFiles).length > 0;

  // Honest DEFAULT model: a fitted-pair model (NRTL/Wilson) with NO curated pair
  // silently collapses to ideal — a meaningless lens.  When a freshly-selected
  // binary has no such pair but DOES have UNIFAC groups, default to UNIFAC
  // (predictive, shows the real non-ideality + any split) instead of ideal-garbage.
  // Fires only on a COMPONENT change (not on model change), so a manual pick of
  // NRTL for the same pair is respected.
  const unifacAble = useCallback((c: string) =>
    (metaByName(c, catalogue)?.hasUnifac ?? false) || hasUnifacGroups(c, localUnifac),
    [catalogue, localUnifac]);
  useEffect(() => {
    if (selected.length !== 2) return;
    const a = selected[0]!, b = selected[1]!;
    if (!unifacAble(a) || !unifacAble(b)) return;
    setActivity((prev) =>
      (prev === "NRTL" || prev === "Wilson") && !hasPair(prev, a, b) ? "UNIFAC" : prev);
  }, [selected, unifacAble]);

  //  WHAT RUNS (2026-11-25): the student's pick when it can price the set, else
  //  the nearest model that can -- and the sentence saying so is on screen
  //  (`activityChoice.note`), the picker shows the model that runs, and a model
  //  that cannot price the set is listed DISABLED with the reason.  The pick
  //  itself is kept, so removing the offending component hands the student's
  //  model back.
  const applyCtx = useMemo<ApplicabilityCtx>(() => ({
    metaOf: (c) => metaByName(c, catalogue), hasUnifac: unifacAble, hasPair,
  }), [catalogue, unifacAble]);
  const activityChoice = useMemo(() => chooseActivity(activityPick, selected, applyCtx), [activityPick, selected, applyCtx]);
  const eosChoice = useMemo(() => chooseEos(eosPick, selected, applyCtx), [eosPick, selected, applyCtx]);
  const activity = activityChoice.model;
  const eos = eosChoice.model;
  //  A liquid-transport pick that the chosen records cannot answer moves to the first
  //  listed model that can -- said on screen, the picker shows the one that runs.
  const transportChoice = useMemo(() => {
    const ms = transportModelsFor(property);
    const pick = ms.includes(transportPick) ? transportPick : (ms[0] ?? "");
    return ms.length === 0 ? { model: pick, changed: false, note: null as string | null }
      : chooseTransport(property, pick, selected, applyCtx);
  }, [property, transportPick, selected, applyCtx]);
  const transportModel = transportChoice.model;

  const addComp = useCallback((n: string) => setSelected((s) => (s.includes(n) ? s : [...s, n])), []);
  const removeComp = useCallback((n: string) => setSelected((s) => s.filter((x) => x !== n)), []);

  // G3: the in-Explorer "estimate a missing component" modal.
  const [estimateOpen, setEstimateOpen] = useState(false);
  const [estimatePrefill, setEstimatePrefill] = useState("");
  const openEstimate = useCallback((nm: string) => { setEstimatePrefill(nm); setEstimateOpen(true); }, []);

  // The Component Inspector (2026-08-11): double click a compound to inspect it
  // as a scientific object.  A PANEL, not a workspace -- a workspace in this GUI
  // answers "what am I doing", and inspection answers "what is this", so making
  // it one would put an object beside nine verbs AND make the student leave the
  // property task to look at a component.  The panel resolves the record by
  // NAME, at open time: a case-local file shadows the catalogue exactly as the
  // engine resolves it, so the inspector cannot show a record the solver would
  // not use.
  //  On the CATALOGUE view an address that carries a set opens on the record
  //  of its LAST compound (the panel follows the reading, and a pasted
  //  `view=catalogue&components=a,b` is a reading somebody wants to share);
  //  the surfaces open with the inspector closed, as they always did.
  const [inspecting, setInspecting] = useState<string | null>(
    () => (view === "catalogue" && boot.known.length ? boot.known[boot.known.length - 1]! : null));
  const openInspector = useCallback((nm: string) => setInspecting(nm), []);
  //  In the CATALOGUE view a click both adds the compound to the set and
  //  shows its record: the panel follows the reading (a student walking a
  //  family reads one record after another).  The surfaces keep the record
  //  behind a double click, as before -- their subject is the plot.
  const addAndRead = useCallback((nm: string) => { addComp(nm); setInspecting(nm); }, [addComp]);
  const inspected = useMemo(() => {
    if (!inspecting) return null;
    const local = localComponentFiles[`constant/components/${inspecting}.dat`];
    return readComponentRecord(local ?? rawRecordFor(inspecting) ?? "");
  }, [inspecting, localComponentFiles]);

  //  (`ownsHeader` lived here until 2026-09-21.  It existed for ONE lens --
  //  the binary flash, which opened with five badges, the Duhem sentence and
  //  two sliders, so the caption ribbon drawn absolutely over the top-left of
  //  the figure area landed on them.  That lens is a method construction and
  //  moved to EduTools; with it gone, every lens here starts its figure at the
  //  top of the box and the overlay's assumption holds again.  If a lens ever
  //  grows a header, it does not belong on this plane -- the chrome budget
  //  says its knobs go in the toolbar, and the plot's top-left origin is
  //  FIXED.)
  //  `pxy` (2026-11-15) is a member of the binary-VLE family for every
  //  purpose but one: it holds T, not P (the toolbar shows a T menu for it).
  const isVle = plotType === "txy" || plotType === "yx" || plotType === "gamma" || plotType === "pxy";
  const isTernary = plotType === "ternary" || plotType === "ternaryLle";
  //  THE LABEL MUST NAME THE PAIR THE SPEC RAN, not the order they were picked
  //  in.  `binaryVleSpec` puts the MORE VOLATILE component on the x axis
  //  (orderBinaryByVolatility, so y*(x) sits above the diagonal), so the
  //  engine's CSV is `x[<volatile>] , T_bubble , y_eq_<volatile>` whichever way
  //  the reader chose the two.  Labelling from `selected` instead drew the
  //  T-x-y title as "ethanol / ethanol" and labelled the flash's x AND y axes
  //  for the component that is NOT on them (picking water first, then ethanol).
  //  MethodsWorkspace already reorders here for exactly this reason; this is
  //  the same read of the same ONE home, not a second rule.
  const vlePair = useMemo<[string, string] | null>(
    () => (selected.length === 2
      ? orderBinaryByVolatility([selected[0]!, selected[1]!], catalogue)
      : null),
    [selected, catalogue]);
  // Scan mode is DERIVED from the property (correct-by-construction): a
  // per-component property is a pure-component comparison; anything else is a
  // mixture scalar.  No manual toggle that could pick a physically-wrong combo.
  const scanMode: "pure" | "mixture" = isPureProp(property) ? "pure" : "mixture";
  //  WHICH per-component curves this scan asks the engine for, and which of the
  //  SET cannot answer — ONE call, two halves of one return value
  //  (case/scanProperties.ts).  Declared here because `run()` below needs the
  //  reason derived from it.
  const scanKeys = useMemo(() => scanPropertyKeys(property, selected, catalogue),
    [property, selected, catalogue]);
  //  EVERY selected compound is unable to answer -> there is no run to make.
  //  Say so, instead of sending the engine an empty property list and
  //  reporting back whatever it says about that.
  const noCurveReason = (plotType === "scan" && scanKeys.keys.length === 0
                         && selected.length > 0)
    ? `None of the selected compounds carries ${property}`
      + `${scanKeys.skipped.length ? ` (${scanKeys.skipped.join(", ")})` : ""} — pick `
      + "a compound that does, or choose another property."
    : null;

  // availability + reason per plot type (the gating IS the pedagogy)
  // Single source: a view is applicable iff it is in viewsFor(classify(sel)).
  // (Inapplicable views DISAPPEAR from the strip; reasonFor's string only shows
  // for the ACTIVE view, if the selection drifts out from under it.)
  const reasonFor = useCallback((pt: PlotType): string | null => {
    if (pt.comingSoon) return pt.comingSoon;
    if (viewsFor(selected, catalogue, localUnifac, caseRaw).has(pt.id)) return null;
    if (selected.length < pt.min || selected.length > pt.max) return pt.why;
    // applicable count but wrong physical class -> the view's own hint says why
    return pt.why;
  }, [selected, catalogue, localUnifac, caseRaw]);

  const active = PLOT_TYPES.find((p) => p.id === plotType) ?? PLOT_TYPES[0]!;
  const activeReason = reasonFor(active);

  // The lenses that currently APPLY (single source: viewsFor).  Drives the
  // strip grouping, the "what unlocks next" line, and the new-lens pulse.
  const currentViews = useMemo(
    () => viewsFor(selected, catalogue, localUnifac, caseRaw),
    [selected, catalogue, localUnifac, caseRaw]);

  // New-lens PULSE — when a lens NEWLY appears in the strip (diff the previous
  // viewsFor set via a ref), give it a 600ms accent ring so the unlock is felt,
  // not silent.  The single most important discoverability addition.
  const prevViewsRef = useRef<Set<PlotKind>>(currentViews);
  const [pulsing, setPulsing] = useState<Set<PlotKind>>(new Set());
  useEffect(() => {
    const prev = prevViewsRef.current;
    const fresh = new Set<PlotKind>();
    currentViews.forEach((v) => { if (!prev.has(v)) fresh.add(v); });
    prevViewsRef.current = currentViews;
    if (fresh.size === 0) return;
    setPulsing(fresh);
    const t = setTimeout(() => setPulsing(new Set()), 650);
    return () => clearTimeout(t);
  }, [currentViews]);

  // "What unlocks next" — a structural fact (not a recommendation): what ONE
  // more pick of each selection-class would materialise, diffed over the SAME
  // exploreViews source.  States teaching ("two VLE compounds HAVE a McCabe
  // diagram"), never a black-box "recommended" nudge.
  const unlockLine = useMemo<string | null>(() => {
    if (selected.length === 0) return null;
    const has = (n: string) => metaByName(n, catalogue);
    const vleCount = selected.filter((c) => has(c)?.vleAble).length;
    const allVle = selected.every((c) => has(c)?.vleAble);
    const hasWater = selected.includes("water");
    const hasElectrolyte = selected.some((c) => has(c)?.isElectrolyte);
    if (selected.length === 1 && vleCount === 1)
      //  Names what the STRIP will say (LENS_SHORT), plus the two EduTools
      //  constructions that read the same run on the other plane.  The binary
      //  flash joined McCabe-Thiele there 2026-09-21.
      return "+1 VLE compound → T-x-y, P-x-y, y-x, activity γ, envelope (and McCabe-Thiele + flash in EduTools)";
    if (selected.length === 2 && allVle && !currentViews.has("ternary"))
      return "+1 VLE compound → ternary boiling surface";
    if (hasWater && !hasElectrolyte && !currentViews.has("scaling"))
      return "+ a dissolved salt (e.g. NaCl) → RO-scaling audit";
    return null;
  }, [selected, catalogue, currentViews]);

  //  THE PSYCHROMETRIC CHART IS ONE CLICK AWAY for a gas + water set (walk-through
  //  2026-12-01: the Explorer said "no vapour pressure in the record ... nitrogen"
  //  and never mentioned that the chart lives in EduTools).  The chart, the state
  //  point and its dew point / wet bulb / enthalpy are the ENGINE's
  //  (psychrometricChart op); this only opens that tool on the student's pair,
  //  in a NEW tab, and says so.
  //  THE RECORD PANEL DOES NOT FOLLOW A STUDENT INTO THE PLOT (walk-through
  //  2026-12-01: after "Plot 1 compound" the last record stayed open at 460 px
  //  and clipped the toolbar).  Entering the surfaces closes it; a double click
  //  there still opens one on purpose.
  useEffect(() => { if (view === "surfaces") setInspecting(null); }, [view]);
  //  the rule is psychroSeed.psychroPairOf, the one the streams and units use as well (C598)
  const psychroPair = useMemo(() => psychroPairOf(selected, catalogue), [selected, catalogue]);
  //  THE SOLVENT SCREEN, one click from one component that carries a Hansen triple (the same way in
  //  as the chart above: a new tab on the tool with the component in the address).
  const screenSolute = useMemo(() => screenSoluteFor(selected, catalogue), [selected, catalogue]);
  const railLine = useMemo<ReactNode>(() => (
    <>
      {unlockLine}
      {screenSolute && (
        <Box mt={unlockLine ? 4 : 0}>
          <Anchor component="button" type="button" size="xs" data-testid="open-solvent-screen"
            onClick={() => openAppTab(solventScreenSearch(screenSolute))}>
            {screenLinkLabel(screenSolute)} — opens a new tab {"\u2197"}
          </Anchor>
        </Box>
      )}
      {psychroPair && (
        <Box mt={unlockLine ? 4 : 0}>
          <Anchor component="button" type="button" size="xs" data-testid="open-psychro"
            onClick={() => openAppTab(`${toolsTabSearch("psychro")}&carrier=${encodeURIComponent(psychroPair.carrier)}&condensable=${encodeURIComponent(psychroPair.condensable)}`)}>
            Psychrometric chart for {psychroPair.carrier} + {psychroPair.condensable} (dew point, wet bulb, enthalpy) — opens a new tab {"\u2197"}
          </Anchor>
        </Box>
      )}
    </>
  ), [unlockLine, psychroPair, screenSolute]);

  const spec = useMemo<ExploreSpec>(() => {
    const composition: { [c: string]: number } = {};
    selected.forEach((c) => { composition[c] = 1 / Math.max(selected.length, 1); });

    if (plotType === "phase") {
      // Pure-compound P-T via the purePhaseDiagram engine op (Clapeyron physics
      // lives there).  Saturation uses AmbroseWalton (valid to Tc) via a
      // case-local overlay; a record with a `fusion` law (water: solidPhases.iceIh) adds sublimation + fusion, read by the engine through the pure-phase door.
      const c = selected[0] ?? "";
      return {
        components: [c],
        properties: [],
        axis: { variable: "T", from: 0, to: 1, n: 2 },   // unused
        state: { composition: { [c]: 1 } },
        phaseDiagram: { grid: Math.max(20, Math.round(nPts)) },
        componentFiles: {
          ...localComponentFiles,   // case-local components reach the run too
          //  A case copy that shadows a catalogue record must say what it is, or the
          //  engine refuses the whole run by name ("shadows the catalogue record of
          //  the same name without declaring what it is" -- the pure P-T diagram
          //  was refused for EVERY catalogue component until 2026-11-25, measured).
          //  An overlay takes every key it lacks from the catalogue and changes
          //  the one that is the point of this lens: the vapour-pressure model.
          //  A case-local record of the same name stays as the case wrote it.
          ...(`constant/components/${c}.dat` in localComponentFiles ? {} : {
            [`constant/components/${c}.dat`]:
              `name ${c};\noverlayOf ${c};\nvariationReason "Explorer P-T diagram: vapor pressure from Ambrose-Walton corresponding states";\nvaporPressure { model AmbroseWalton; }\n`,
          }),
        },
      };
    }

    // (The psychrometric-chart spec moved to case/methodFeeds.ts psychroSpec —
    // the Methods workspace feeds PsychroPlot with it now, 2026-08-15.)

    if (plotType === "gibbsmap") {
      // Elements + atoms derived from each component's FORMULA (glass-box:
      // the same numbers a student would write in the gibbsReactor dict).
      // ONE home (case/gibbsMapSpec.ts): the gate that decides whether this
      // lens is offered at all counts the SAME elements, so the lens cannot
      // be offered on one parse and run on another.
      const { elements, species } = gibbsMapAtoms(selected, catalogue);
      const feed: { [c: string]: number } = {};
      for (const c of selected) feed[c] = gmFeed[c] ?? 1;
      const target = gmMetricShown ?? selected[selected.length - 1]!;
      return {
        components: [...selected],
        properties: [],
        axis: { variable: "T", from: 0, to: 1, n: 2 },   // unused
        state: { composition: Object.fromEntries(selected.map((c) => [c, 1 / selected.length])) },
        gibbsmap: {
          elements, species, feed,
          Tfrom: gmTfrom, Tto: gmTto, nT: 25,
          Pfrom: gmPfrom, Pto: gmPto, nP: 25, logP: true,
          metric: { type: "moleFraction", species: target },
          ...(gmDeltaT !== 0 ? { deltaT: gmDeltaT } : {}),
        },
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "scaling") {
      // The scalingScan op: ions live in the op's `totals {}` (the analysis),
      // NOT in the component set — water alone is the thermoPackage.  The
      // speciation/mineral catalogue resolves engine-side from the embedded
      // data/standards/electrolyte/ (same mechanism as the component .dats).
      const totals: { [ion: string]: number } = {};
      for (const { ion } of SCALING_IONS) {
        const m = ionTotals[ion] ?? 0;
        if (m > 0) totals[ion] = m;
      }
      return {
        components: ["water"],
        properties: [],
        axis: { variable: "T", from: 0, to: 1, n: 2 },   // unused
        state: { composition: { water: 1 } },
        scaling: {
          totals,
          pH: scalingPHMode === "solve" ? ("solve" as const) : scalingPH,
          ...(scalingAtm === "open" ? { pCO2atm: scalingPCO2 } : {}),
          T: scalingT,
          activityModel: scalingActivity,
          // equilibrium ON -> let the canonical scaling minerals precipitate to
          // SI = 0; OFF -> omit, keeping the SI-only path byte-identical.  The
          // optional feedFlow (kg/day column) rides only when equilibrium is on.
          ...(scalingEquil
            ? { equilibrate: [...SCALING_EQUIL_MINERALS],
                ...(scalingFeedFlow > 0 ? { feedFlowM3h: scalingFeedFlow } : {}) }
            : {}),
          from: recFrom, to: recTo, n: Math.max(2, Math.round(nPts)),
        },
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "bjerrum") {
      // The `speciate` op, once per pH point: the family's master ion lives in
      // the op's `totals {}` (the analysis), NOT in the component set — water
      // alone is the thermoPackage, exactly as the corpus carbonate cases are
      // (tutorials/props/electrolyte/rainwater_air declares `components
      // ( water )`).  The chemistry network resolves engine-side from the
      // embedded data/standards/chemistry/ records.
      const fam = familyById(bjFamily);
      return {
        components: ["water"],
        properties: [],
        axis: { variable: "T", from: 0, to: 1, n: 2 },   // unused
        state: { composition: { water: 1 } },
        bjerrum: {
          master: fam.master,
          total: bjTotal,
          ...(fam.counter && bjCounter > 0
            ? { counter: { species: fam.counter.species, total: bjCounter } } : {}),
          pHfrom: bjPhFrom, pHto: bjPhTo, n: Math.max(2, Math.round(nPts)),
          T: bjT,
          // The atmosphere knob only exists for a family the gas-liquid
          // catalogue can pin; a family without one keeps the closed system.
          ...(bjOpen && fam.gas ? { atmosphere: { gas: fam.gas, pAtm: bjPgas } } : {}),
        },
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "steam") {
      // The steamTables op: IF97 is a water-only formulation — the op ignores
      // the thermoPackage models entirely; water alone is the component set.
      return {
        components: ["water"],
        properties: [],
        axis: { variable: "T", from: 0, to: 1, n: 2 },   // unused
        state: { composition: { water: 1 } },
        steam: steamMode === "saturation"
          ? { mode: "saturation", from: satFrom, to: satTo, n: Math.max(2, Math.round(nPts)) }
          : { mode: "isobar", P: steamP, from: isoFrom, to: isoTo, n: Math.max(2, Math.round(nPts)) },
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "solubility") {
      //  No axis and no sweep: one delta per component at one temperature.
      //  The composition is irrelevant to a pure-component property and is
      //  sent only because the spec shape requires a state.
      return {
        components: selected,
        properties: [],
        axis: { variable: "T", from: 0, to: 1, n: 2 },   // unused
        state: { T: fixedT, P: fixedP, composition },
        solubility: { T: fixedT },
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "ternary" || plotType === "ternaryLle") {
      // The grid IS the composition; state carries only T/P.
      const g = Math.max(8, Math.min(28, Math.round(nPts)));
      const axis = { variable: "T", from: 0, to: 1, n: 2 };  // unused for ternary
      if (plotType === "ternaryLle") {
        // LLE solubility map — predictive UNIFAC activity (no fitted pairs).
        return {
          components: selected,
          properties: [],
          axis,
          state: { T: fixedT, P: fixedP, composition },
          ternary: { mode: "lle", n: g, tieStride: Math.max(1, Math.round(tieStride)) },
          unifacGroups: unifacGroupsBlock(selected, localUnifac),
          ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
        };
      }
      // VLE boiling-temperature surface.
      return {
        components: selected,
        properties: [],
        axis,
        state: { P: fixedP, composition },
        ternary: { mode: "bubbleT", n: g },
        activityModel: { model: activity },
        equationOfState: { model: eos },
        ...(activity === "UNIFAC" ? { unifacGroups: unifacGroupsBlock(selected, localUnifac) } : {}),
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "binaryLle") {
      // binary LLE: g_mix(x) curve + the common-tangent binodal from an LL flash,
      // at fixed (T,P).  Predictive UNIFAC γ (groups come from the components' .dat).
      return {
        components: selected,
        properties: [],
        axis: { variable: "x", from: 0, to: 1, n: 2 },   // unused; the op sweeps x internally
        state: { T: fixedT, P: fixedP, composition },
        binaryLle: { n: Math.max(11, Math.round(nPts)) },
        unifacGroups: unifacGroupsBlock(selected, localUnifac),
        ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
      };
    }

    if (plotType === "pxy") {
      // The FIXED-T mirror of the T-x-y: P_bubble + y_eqT_<c1> along x at
      // the toolbar's T, the more volatile component on the axis (the same
      // ordering rule as binaryVleSpec, so vlePair labels it correctly).
      return binaryPxySpec({
        pair: [selected[0] ?? "", selected[1] ?? ""],
        catalogue, activity, eos, T: fixedT, n: nPts, localUnifac,
        componentFiles: hasLocal ? localComponentFiles : undefined,
      });
    }

    if (plotType === "txy" || plotType === "yx" || plotType === "gamma") {
      // binary VLE: sweep x of the more volatile component 0->1 at fixed P.
      // The T-x-y and the equilibrium curve y(x) are TWO READINGS of ONE
      // engine run (T_bubble + y_eq_<c1> + the per-x liquid-liquid stability
      // probe); γ(x) sweeps the two activity coefficients instead.  The spec
      // construction is SHARED with the EduTools McCabe-Thiele and flash tools
      // (the same run feeds them) via case/methodFeeds.ts — one home, no drift.
      return binaryVleSpec({
        pair: [selected[0] ?? "", selected[1] ?? ""],
        catalogue,
        kind: plotType,
        activity,
        eos,
        P: fixedP,
        n: nPts,
        localUnifac,
        componentFiles: hasLocal ? localComponentFiles : undefined,
      });
    }
    // scan: property vs T or P.  PURE -> one curve per compound (Psat_<c>),
    // composition irrelevant; MIXTURE -> the single mixture scalar at
    // composition.  The KEY LIST and the `skipped` note come from ONE call
    // (case/scanProperties.ts), so the run asks only for curves that exist and
    // the note describes exactly the rest.  CALLED here rather than read off
    // `scanKeys` above so this memo's dependency list stays the one place
    // every knob is enumerated -- property, selected and catalogue are all
    // already in it, and the function is pure.
    const pure = isPureProp(property);
    const properties = scanPropertyKeys(property, selected, catalogue).keys;
    const state: ExploreSpec["state"] = { composition };
    if (axisVar === "T") state.P = fixedP; else state.T = fixedT;
    // Transport: emit the matching `transport {}` sub-block (the model selection
    // the engine needs).  NEVER an EOS — transport is computed from (T,x) alone.
    const tMods = transportModelsFor(property);
    const tMod = tMods.includes(transportModel) ? transportModel : (tMods[0] ?? "");
    const transportSpec: ExploreSpec["transport"] | undefined =
      property === "viscosity_liquid" ? { liquidViscosity: tMod }
        : property === "thermal_conductivity_liquid" ? { liquidConductivity: tMod }
          : property === "viscosity_gas" ? { model: "Chung" }
            : property === "thermal_conductivity" ? { model: "Chung", thermalConductivity: "Eucken" }
              : undefined;
    return {
      components: selected,
      properties,
      axis: {
        variable: axisVar,
        from: fromV,
        to: toV,
        n: Math.max(2, Math.round(nPts)),
      },
      state,
      mode: pure ? "pure" : "mixture",
      activityModel: { model: "ideal" },
      // EOS only for properties that actually call eos(); transport gets a
      // transport block; everything else neither (no stale knob riding along).
      ...(EOS_PROPS.includes(property) ? { equationOfState: { model: eos } } : {}),
      ...(transportSpec ? { transport: transportSpec } : {}),
      ...(hasLocal ? { componentFiles: localComponentFiles } : {}),
    };
  }, [selected, plotType, property, axisVar, tFrom, tTo, pFrom, pTo, nPts, tieStride, fixedP, fixedT, eos, transportModel, activity, ionTotals, scalingPHMode, scalingPH, scalingAtm, scalingPCO2, scalingT, scalingActivity, scalingEquil, scalingFeedFlow, recFrom, recTo, steamMode, satFrom, satTo, isoFrom, isoTo, steamP, localUnifac, localComponentFiles, hasLocal,
    gmFeed, gmTfrom, gmTto, gmPfrom, gmPto, gmMetricSp, gmDefaultSpecies, gmMetricShown, gmDeltaT, catalogue,
    bjFamily, bjTotal, bjCounter, bjPhFrom, bjPhTo, bjT, bjOpen, bjPgas]);

  const snippet = useMemo(() => {
    try { return serialize(fromJson(synthesizeExploreCase(spec).propsDict!)); }
    catch { return "(invalid spec)"; }
  }, [spec]);

  // (v) multi-method — scan of ONE component on a family with several models
  // (Antoine vs AmbroseWalton, idealGas/SRK/PR, Andrade vs Vogel, …).  Declared
  // BEFORE run() (which references them in its fan-out branch).
  const compareFamily = (plotType === "scan" && selected.length === 1)
    ? familyForProperty(property) : null;
  const cmpModels = compareModels.filter((m) => compareFamily?.models.includes(m));
  const comparing = compareOn && !!compareFamily && cmpModels.length >= 2;
  const cmpFam = compareFamily?.family;

  // Reactive auto-plot: no Plot button — every spec change recomputes (the runs
  // are fast).  A run-sequence counter discards stale results and an
  // AbortController cancels the previous in-flight run when a new one starts.
  const runSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async () => {
    //  The Evidence view runs its OWN engine calls (one per candidate, inside
    //  EvidenceLens); the generic scan run has nothing to ask for it.
    //  So does the phase-split lens (one phaseSplitScan, inside
    //  PhaseSplitLens, DEV.md 4c C118).
    if (plotType === "evidence" || plotType === "phaseSplit" || plotType === "envelope") {
      abortRef.current?.abort();
      setCsv(null); setErr(null); setCompareInfo(null); setOpAdvisories([]);
      setBusy(false); return;
    }
    if (activeReason || noCurveReason) {
      abortRef.current?.abort();
      setCsv(null); setErr(noCurveReason); setCompareInfo(null); setOpAdvisories([]);
      setBusy(false); return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const seq = ++runSeq.current;
    setBusy(true); setErr(null); setSupercritNotes([]);
    try {
      const resolved = await resolveAdapter("wasm");
      if (seq !== runSeq.current) return;
      if (resolved.kind === "unavailable") {
        setErr(resolved.fallbackReason ?? "The real solver could not be loaded (build the WASM).");
        setBusy(false); return;
      }
      // (v) multi-method: one run per model, curves overlaid via a merged CSV.
      if (comparing && compareFamily) {
        setOpAdvisories([]);
        const models = compareModels.filter((m) => compareFamily.models.includes(m));
        const results = await Promise.all(models.map((m) =>
          resolved.adapter.run(
            synthesizeExploreCase(specForModel(spec, compareFamily.family, m, selected)),
            () => {}, ctrl.signal, "choupoProps")));
        if (seq !== runSeq.current) return;
        const got = results
          .map((r, i) => ({ model: models[i]!, csv: r.csvFiles?.[EXPLORE_OUTPUT] ?? "" }))
          .filter((x) => x.csv.length > 0);
        if (got.length >= 2) {
          const merged = mergeMethodCsvs(got);
          setCsv(merged); setErr(null);
          setCompareInfo({ models: got.map((g) => g.model), spread: methodSpread(merged), property });
        } else {
          // Stale chips/spread must never persist under the error banner.
          setCompareInfo(null);
          setErr("multi-method: too few curves returned — a model may lack data for this compound.");
        }
        return;
      }
      setCompareInfo(null);

      // Species distribution vs pH: N `speciate` operations, N CSVs, run in a
      // few contiguous BLOCKS.  The engine has no pH-sweep op, so the sweep IS
      // the operation list; the worker harvests every *.csv the run left in
      // MEMFS and the merge in case/bjerrumSweep.ts reshapes them.  The blocks
      // exist because a non-converging point is FATAL for its whole process and
      // the worker harvests nothing from a non-zero exit — see bjerrumChunks
      // for why that point is easy to reach and is not a bug.  Its own branch
      // because the rest of run() assumes exactly one output file.
      if (plotType === "bjerrum" && spec.bjerrum) {
        const b = spec.bjerrum;
        const grid = bjerrumPhGrid(b.pHfrom, b.pHto, b.n);
        const blocks = bjerrumChunks(grid.length);
        const results = await Promise.all(blocks.map((blk) =>
          resolved.adapter.run(
            synthesizeExploreCase({ ...spec, bjerrum: {
              ...b,
              pHfrom: grid[blk.lo]!, pHto: grid[blk.hi - 1]!,
              n: blk.hi - blk.lo, indexFrom: blk.lo,
            } }),
            () => {}, ctrl.signal, "choupoProps")));
        if (seq !== runSeq.current) return;

        const pts: { pH: number; csv: string; netCharge: number | null }[] = [];
        const refusals: { pH: number; message: string }[] = [];
        const notes: string[] = [];
        results.forEach((r, bi) => {
          const blk = blocks[bi]!;
          //  READ, never computed: the charge residual the engine prints beside
          //  every imposed-pH answer.  Operation indices restart per block, so
          //  the parse is per block and mapped back through blk.lo.
          const q = parseChargeResiduals(r.log, blk.hi - blk.lo);
          for (let k = blk.lo; k < blk.hi; ++k) {
            const csvText = r.csvFiles?.[bjerrumOutput(k)] ?? "";
            if (csvText.trim().length === 0) continue;
            pts.push({ pH: grid[k]!, csv: csvText, netCharge: q[k - blk.lo] ?? null });
          }
          const ref = parseRefusalPoint(r.log);
          if (ref) refusals.push(ref);
          notes.push(...bjerrumEngineNotes(r.log));
        });
        pts.sort((a, c) => a.pH - c.pH);
        setBjRun({ points: pts.length, total: grid.length,
                   charged: pts.filter((p) => p.netCharge !== null).length,
                   refusals });
        //  The engine's own sentences (K(T) route, activity-model scope, the
        //  pH-scale statement, the Henry pin, every advisory), deduplicated —
        //  the sweep prints each of them once PER POINT and once per block.
        //  Deduplicated by exact string, THEN collapsed: the charge advisory
        //  quotes each point's own percentage, so no two are equal and 43
        //  points filled the whole viewport with one sentence.  ONE line with
        //  the range (case/bjerrumSweep.ts); the per-point number is already
        //  on the picture, as the titrant curve on the right-hand axis.
        setOpAdvisories(collapseChargeAdvisories([...new Set(notes)]));
        const merged = mergeBjerrumCsvs(pts);
        if (merged) { setCsv(merged); setErr(null); }
        else {
          setCsv(null);
          setErr(refusals.length > 0
            ? `The engine answered none of the ${grid.length} points.  ${refusals[0]!.message}`
            : "No species table came back from any point of the sweep.");
        }
        return;
      }
      setBjRun(null);

      let out: string | undefined;
      let notDone = false;
      let failureDetail: string | undefined;
      let advisories: string[] = [];
      const N = isTernary && spec.ternary ? workerCount(spec.ternary.n) : 1;
      if (isTernary && spec.ternary && N > 1) {
        // fan the simplex across N WASM workers (each its own instance) + merge
        const results = await Promise.all(
          Array.from({ length: N }, (_, k) =>
            resolved.adapter.run(
              synthesizeExploreCase({ ...spec, ternary: { ...spec.ternary!, shard: { k, n: N } } }),
              () => {}, ctrl.signal, "choupoProps")));
        if (seq !== runSeq.current) return;   // superseded by a newer change
        const csvs = results
          .map((r) => r.csvFiles?.[EXPLORE_OUTPUT])
          .filter((x): x is string => typeof x === "string" && x.length > 0);
        if (csvs.length === N) out = mergeTernaryCsvs(csvs);
        else notDone = results.some((r) => r.status !== "done");
      } else {
        const result = await resolved.adapter.run(synthesizeExploreCase(spec), () => {}, ctrl.signal, "choupoProps");
        if (seq !== runSeq.current) return;   // superseded by a newer change
        setSupercritNotes(supercriticalNotes(isVle && plotType !== "gamma", result.advisories));
        out = result.csvFiles?.[EXPLORE_OUTPUT];
        notDone = result.status !== "done";
        //  The engine's reason, in order of how specific it is: a fatal error, then
        //  the refusal the scan itself prints ("property X produced NO value ...
        //  Reason at the first point: ...", which stderr never repeats -- the
        //  last line of a refused scan is only "Operation returned rc = 1"),
        //  then any error-looking line.
        const logLines = result.log.split("\n").map((line) => line.trim()).reverse();
        failureDetail = logLines.find((line) => /fatal error/i.test(line))
          ?? logLines.find((line) => /produced NO value|Reason at the first point/.test(line))?.replace(/^-\s*/, "")
          ?? logLines.find((line) => /(?:error|fatal|refused|failed)/i.test(line) && !/returned rc = \d/.test(line))
          ?? logLines.find((line) => /(?:error|fatal|refused|failed)/i.test(line));
        // Honesty: lift the op's "[advisory]" lines off the run log (e.g.
        // scalingScan's Davies-beyond-trust-range flag) — the Explorer shows
        // no log tab, and a swallowed advisory is a silent crutch.  The
        // pH-solve charge-imbalance announcement is lifted the same way (the
        // solved pH absorbs exactly that analysis error — it must be SEEN).
        // The steamTables Tsat-crossing announcement is lifted too: a
        // subcritical isobar JUMPS in h/s/v at Tsat, and the student should
        // read why from the engine's own words, not guess from the kink.
        // The scalingScan EQUILIBRIUM-CEILING banner (printed when equilibrate
        // is on) is lifted as well — the precipitated amount is a thermodynamic
        // maximum, never a deposit prediction; that honesty must SURFACE.
        advisories = (result.log.match(/^\s*(\[advisory\]|speciation: feed charge imbalance|steamTables: the .* isobar crosses|EQUILIBRATE allowed|.*precipitation CEILING).*$/gm) ?? []).map((s) => s.trim());
      }
      setOpAdvisories(advisories);
      if (out) { setCsv(out); setErr(null); }
      else setErr(notDone
        ? `choupoProps did not finish${failureDetail ? `: ${failureDetail}` : ". Try a narrower range or a curated compound."}`
        : `No data — ${property} may not be defined for the selected compound(s) over this range.`);
    } catch (e) {
      if (seq === runSeq.current && !ctrl.signal.aborted) {
        setErr(e instanceof Error ? e.message : String(e));
        setCompareInfo(null);   // no stale spread chips under an error banner
      }
    } finally {
      if (seq === runSeq.current) setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, activeReason, noCurveReason, property, comparing, compareOn, compareModels, cmpFam, plotType]);

  // Switching plot type clears the chart immediately: each plot kind owns a
  // DIFFERENT CSV schema (a scan is `T,prop`, psychro is `T_C,Y,curve`).  If a
  // new run returns empty we keep showing the PREVIOUS csv -- which, rendered by
  // the new plot's parser, would be garbage (the psychro renderer choking on a
  // stale scan CSV froze the tab).  Drop it so the new run starts from blank.
  // steamMode joins the deps: saturation and isobar own DIFFERENT CSV schemas
  // (h_f/h_g/… vs h/s/v/cp), so a stale CSV must not survive the mode switch.
  useEffect(() => { setCsv(null); setErr(null); setOpAdvisories([]); setSupercritNotes([]); }, [plotType, steamMode]);

  //  THE ADDRESS NAMES THE VIEW, THE SET AND THE LENS (2026-10-20 the lens,
  //  2026-10-21 the view and the set, C116).  Written in place, never pushed
  //  (a change of view, set or lens is not a navigation); the lens and the
  //  Evidence view's own keys are dropped when the screen does not show
  //  them, so a copied address never carries a selection the screen does not
  //  show.  The one word for this screen is `explore` (state/workspaceUrl.ts).
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.history?.replaceState !== "function") return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("workspace", "explore");
      url.searchParams.set("view", view);
      if (selected.length) url.searchParams.set("components", selected.join(","));
      else url.searchParams.delete("components");
      if (view === "surfaces") url.searchParams.set("lens", plotType);
      else url.searchParams.delete("lens");
      if (view !== "surfaces" || plotType !== "evidence") {
        url.searchParams.delete("datasets"); url.searchParams.delete("models");
      }
      window.history.replaceState(window.history.state, "", url.toString().replace(/%2C/g, ",").replace(/%40/g, "@"));
    } catch { /* an address that cannot be written changes nothing on screen */ }
  }, [plotType, view, selected]);

  // Debounced so dragging a number field fires ONE run after the user pauses,
  // not one per keystroke; `run` itself aborts any prior in-flight run.
  useEffect(() => {
    const t = setTimeout(() => { void run(); }, 300);
    return () => clearTimeout(t);
  }, [run]);

  // Reset the compared model set to the family's first two when the family
  // changes (or vanishes) — keeps the multi-select coherent with the property.
  useEffect(() => {
    setCompareModels(compareFamily ? compareFamily.models.slice(0, 2) : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmpFam]);

  // F1 = open the Theory Guide at the section matching the active plot (a
  // keyboard accelerator; the visible "Theory" link is the primary path).
  //
  // `[` USED to be handled here too, with its own text-field guard.  It is the
  // panel contract's now (`usePanelShortcut` above), for the reason the
  // contract exists: the Control Room advertised the same key in two tooltips
  // and nothing bound it there, because the binding lived in this file and
  // belonged to this rail.  A shortcut declared beside the panel it folds
  // cannot go missing from another panel that claims it.
  //  The CATALOGUE view answers with the Explorer Guide's section on the
  //  catalogue (how to read a record, what a dossier verdict means); the
  //  SURFACES answer with the Theory Guide section of the active lens.
  const helpUrl = view === "catalogue"
    ? guideUrl("explorerGuide", EXPLORER_GUIDE_CATALOGUE)
    : theoryUrl(plotType, property);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") { e.preventDefault(); window.open(helpUrl, "_blank"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpUrl]);

  //  Components that can't yield the chosen pure property (so no curve of
  //  theirs exists) — surfaced as a note instead of a silent gap.  The SAME
  //  call decides which keys the run asks for (case/scanProperties.ts), so the
  //  note and the run cannot disagree about what was asked.
  //  `bjerrum` joins `scaling` in the exemption for the same reason: neither
  //  lens reads the scan property at all, so listing the compounds that have no
  //  vapour pressure would be a warning about a curve nobody asked for.
  //  `phaseSplit` too (C118): it asks for no curve, and the engine names a
  //  component it cannot flash in its own refusal, inside the lens.
  const skipped = (!isVle && plotType !== "scaling" && plotType !== "bjerrum" && plotType !== "phaseSplit"
                   && plotType !== "envelope")
    ? scanKeys.skipped : [];

  // Scaling validity surface: the ionic strength at the scan end-points, read
  // off the engine's CSV (column I) — the number Davies' trust hinges on.
  const iEnds = plotType === "scaling" && csv ? csvColumnEnds(csv, "I") : null;

  // which curated binary pairs back the chosen activity model (so the student
  // SEES whether a pair is found → non-ideal, or absent → ideal fallback)
  const pairNote = (() => {
    if (isVle === false && plotType !== "ternary") return null;   // only VLE / bubble-T use γ pairs
    if (activity === "ideal") return null;
    if (activity === "UNIFAC") {                                   // predictive: group coverage, not pairs
      const missing = selected.filter((c) => !unifacAble(c));
      return missing.length
        ? `UNIFAC groups — missing for ${missing.join(", ")} (treated as ideal); try water, ethanol, benzene, nHexane, nButanol…`
        : `UNIFAC groups — all ${selected.length} components covered ✓ (predictive, no fitted pairs)`;
    }
    const combos: [string, string][] = [];
    if (selected.length === 2) combos.push([selected[0]!, selected[1]!]);
    else if (selected.length === 3)
      combos.push([selected[0]!, selected[1]!], [selected[0]!, selected[2]!], [selected[1]!, selected[2]!]);
    if (!combos.length) return null;
    const parts = combos.map(([a, b]) =>
      `${a}–${b}: ${hasPair(activity, a, b) ? `${activity} ✓` : "absent → ideal"}`);
    return `pairs — ${parts.join("  ·  ")}`;
  })();

  // Slice 0 — the "no-lie" state: a binary VLE diagram with a fitted-pair model
  // but NO curated pair silently falls back to IDEAL, which by construction can
  // show neither an azeotrope nor a liquid-liquid split.  Announce it loudly
  // (no silent crutch) instead of drawing a clean, misleading single-liquid lens.
  const idealLieWarning = (() => {
    if (!isVle || selected.length !== 2) return null;
    if (activity !== "NRTL" && activity !== "Wilson") return null;
    const a = selected[0]!, b = selected[1]!;
    if (hasPair(activity, a, b)) return null;
    return `No curated ${activity} pair covers ${a}–${b}, so this diagram assumes IDEAL mixing — `
      + `it cannot show an azeotrope or a liquid-liquid split. Switch γ to UNIFAC (predictive, `
      + `from the components' groups), or curate a ${activity} pair for this system.`;
  })();

  // T-x-y liquid-liquid split (from the `liquid_stable` probe): the homogeneous
  // boiling envelope is a PHANTOM where the liquid splits.  Report it (model +
  // run named) and steer to the Binary LLE view — never silently draw through it.
  const lleInTxy = (() => {
    if (plotType !== "txy" || !csv) return null;
    const rows = csv.trim().split("\n");
    const col = (rows[0] ?? "").split(",").indexOf("liquid_stable");
    if (col < 0) return null;
    let split = 0, total = 0;
    for (let i = 1; i < rows.length; i++) {
      const v = Number(rows[i]!.split(",")[col]);
      if (Number.isFinite(v)) { total++; if (v === 0) split++; }
    }
    return split > 0
      ? `${activity} predicts a liquid-liquid split over ${split} of ${total} compositions — `
        + `the FLAT segment is the heteroazeotrope (the three-phase L-L-V line: constant boiling T `
        + `and a fixed vapor, the same across the gap). Open “Binary LLE (g_mix + tangent)” to read `
        + `the two coexisting liquid compositions.`
      : null;
  })();

  // P-x-y compositions the engine gave no bubble pressure for (a nan row:
  // `BubblePoint::pressure` found none, or the liquid does not boil even at
  // its 0.01 bar floor).  COUNTED from the engine's CSV and said, because a
  // curve with a hole in it otherwise reads as a curve that was never asked
  // there.  The reason sentence is the engine's, in the run's log.
  const pxyGap = (() => {
    if (plotType !== "pxy" || !csv) return null;
    const r = readPxyCsv(csv);
    if (!r || r.missing === 0) return null;
    return `The engine found no bubble pressure at ${r.missing} of ${r.missing + r.rows.length} `
      + `compositions at this temperature (no pressure up to 10 kbar stops the liquid boiling, the `
      + `equation of state has one root for both phases, or the liquid does not boil even at `
      + `0.01 bar).  Those points are left out, never interpolated.`;
  })();

  // The honesty footer re-expands whenever a NEW alert appears (an error,
  // advisory, or model-lie warning), so a folded footer never SWALLOWS a fresh
  // honesty signal — the student always SEES the new flag.
  // `bjerrum` joins the list for the same reason `gibbsmap` did: its footer
  // carries a standing statement (what the imposed pH costs in charge, and
  // whether that cost was measured or only asserted), not an occasional alarm —
  // and a folded footer must never be where that statement first appears.
  const hasAlert = !!err || !!activeReason || opAdvisories.length > 0 || linkRefused.length > 0
    || !!idealLieWarning || !!lleInTxy || !!pxyGap
    || plotType === "gibbsmap" || (plotType === "bjerrum" && !!bjRun);
  useEffect(() => { if (hasAlert) setFooterOpen(true); }, [hasAlert]);

  // context: which model pickers are physically relevant for the active plot
  const showGamma = isVle || plotType === "ternary";       // γ model drives VLE + bubble-T (LLE uses UNIFAC)
  // EOS picker: ONLY for properties that actually consume the EOS (positive
  // allowlist) — and hidden when its family is being multi-method compared.
  const showEos = (isVle || plotType === "ternary" || (plotType === "scan" && EOS_PROPS.includes(property)))
    && !(compareOn && cmpFam === "equationOfState");
  // Transport-model picker: only where a within-family choice exists (hidden
  // when that transport family is being compared).
  const tModels = transportModelsFor(property);
  const tModel = tModels.includes(transportModel) ? transportModel : (tModels[0] ?? "");
  const showTransport = plotType === "scan" && tModels.length > 1
    && !(compareOn && (cmpFam === "transportLiquidVisc" || cmpFam === "transportLiquidCond"));

  // a plain-words subtitle of what is being computed (T6)
  const axisLabel = axisVar === "T" ? "T" : "P";
  const subtitle = plotType === "gibbsmap"
    ? `Equilibrium map — iso-lines of ${gmMetricShown ?? "product"} mole fraction over T × log-P by Gibbs-energy minimization (the ATOMS fed, redistributed to minimum G at each cell). Labeled industrial window + a user-declared kinetic band; unconverged cells marked, never interpolated. Click any cell for its full composition + the gibbsReactor dict.${gmDeltaT !== 0 ? ` ΔT approach = ${gmDeltaT} K: reaction equilibrium at T+ΔT, physical state at T (empirical; ghost ΔT=0 contours underneath).` : ""}`
    : plotType === "phase"
    ? `Pure-compound P–T phase diagram — liquid–vapor saturation curve to the critical point (AmbroseWalton corresponding states; marks Tc, Pc, normal b.p.). Solid region omitted — needs triple-point / ΔHfus data.`
    : plotType === "scaling"
    ? `Membrane-scaling audit — SI = log₁₀(IAP/K) per mineral vs water recovery; concentrate totals = feed/(1−r) (pure water removal), ${
        scalingPHMode === "solve"
          ? "pH solved from electroneutrality per point (the dashed pH curve rides the right axis)"
          : `pH held at ${scalingPH} across the scan`
      }, ${
        scalingAtm === "open"
          ? `open to CO₂(g) at pCO₂ = ${scalingPCO2} atm — DIC set by gas–liquid equilibrium (degassing allowed)`
          : "closed system — DIC concentrates with the water"
      }. ${
        scalingActivity === "pitzer"
          ? "Pitzer-HMW activity (validated vs HMW-1984 seawater) — quantitative to I ≈ 6 mol/kg in brines"
          : "Davies activity — quantitative to I ≈ 0.5 mol/kg (γ± within 10 % of measured for a typical 1-1 or 2-1 salt), indicative beyond"
      }. SI > 0 ⇒ the mineral precipitates.${
        scalingEquil
          ? ` Equilibrium ON: ${SCALING_EQUIL_MINERALS.join(", ")} driven to SI = 0 — plot SIeq_<m> (clamped) or scale_<m> (the deposit curve${scalingFeedFlow > 0 ? ", kgday_<m> rated by feed flow" : ""}). EQUILIBRIUM CEILING — the thermodynamic maximum, NOT a kinetic deposit prediction.`
          : ""
      }`
    : plotType === "solubility"
    //  WHAT THE PICTURE CLAIMS (rewritten 2026-10-21, DEV.md 4c C128 slice
    //  1, after a second opinion Vitor consulted found it "ainda confuso"
    //  with methanol + water selected).  Three things, in this order: each
    //  bar is ONE PURE liquid at the stated T, and a larger value is NOT a
    //  larger dissolving power -- no mixture property is computed here; the
    //  cohesive energy INCLUDES hydrogen bonding (the old line said it
    //  carried none), what the single parameter cannot do is separate it
    //  from dispersion and polarity, so a close pair is a candidate and
    //  never a verdict (water sits 22 MPa^0.5 from ethanol and the two are
    //  miscible in all proportions); and the sources and limits live in
    //  the Details below, not on the figure.  The old caption also said
    //  Hansen "is not implemented", false on the engine and true on the
    //  data: SolubilityParameter.cpp:180 reads `hansen { dD; dP; dH; }`,
    //  :315-410 draws the Teas coordinates with a sum-rule check (gate
    //  check_hansen_teas), and no standards record carries the block.
    ? `Cohesion of the pure liquids -- Hildebrand parameter delta at ${fixedT.toFixed(2)} K.  `
      + `Each bar is ONE PURE liquid at that T: a larger delta is NOT a larger dissolving `
      + `power, and no mixture property is computed here.  The cohesive energy it measures `
      + `INCLUDES hydrogen bonding; the single parameter does not separate it from dispersion `
      + `and polarity, so two close values make a pair a candidate, never a verdict (water sits `
      + `22 MPa^0.5 from ethanol and the two are miscible in all proportions).  Sources and `
      + `limits: Details, below.`
    : plotType === "bjerrum"
    // WHAT THE PICTURE CLAIMS.  The one thing this lens must say is that its
    // x-axis is an INPUT: `pH` carries two meanings and the `speciate` op's own
    // grammar separates them.  `pH solve;` makes it a RESULT of
    // electroneutrality; a NUMBER imposes it, and imposing a pH asserts a
    // strong acid or base nobody declared, supplying the charge that closes the
    // balance.  The classical Bjerrum plot is drawn exactly the second way —
    // drawing it without saying so is the defect, and it is the same class as
    // the reduced-identity and η = 1 silences: a declared fact the reader never
    // meets.  Said HERE and on the x-axis (BjerrumPlot); the axis carries the
    // short form because that is what a reader is looking at.
    ? `Species distribution vs pH — one \`speciate\` run per point over the curated `
      + `chemistry network, at ${kToDisplay(bjT, Tu).toFixed(1)} ${temperatureLabel(Tu)}. `
      + `THE pH IS IMPOSED, not solved: \`pH <number>;\` fixes a_H = 10^-pH and drops H⁺'s `
      + `mole balance, so the solution is NOT neutral by itself — it is neutral because of `
      + `an implicit strong acid or base that no total declares. `
      + `${bjRun && bjRun.charged === bjRun.points && bjRun.points > 0
          ? "The dashed curve on the right axis IS that titrant: the engine's own charge residual Σz·m / Σ|z|·m over the answer's species (positive ⇒ the acid's anion is missing, negative ⇒ the base's cation is).  Where it CROSSES ZERO no titrant is needed — that pH is the one `pH solve;` would have returned for this feed, so the two closures meet at a point that can be read off the picture. "
          : "The engine's per-point charge residual could not be read from this run, so the titrant is stated but not measured here — see the footer. "}`
      + `Switch to \`pH solve;\` (the Scaling lens, or an authored case) to see the other `
      + `closure, where the pH is the answer instead of the question. `
      + `${familyById(bjFamily).note}.`
    : plotType === "steam"
    ? steamMode === "saturation"
      ? `Saturated-steam table — IAPWS-IF97 (R7-97(2012)), the industrial water formulation; regions 1/2 evaluated ON the region-4 saturation line up to 350 °C, region 3's liquid and vapor branches above it (valid 0.01 °C to the critical point, 373.946 °C). Mass-basis SI columns; pick the property family above.`
      : `Steam isobar at ${paToDisplay(steamP, Pu)} ${pressureLabel(Pu)} — IAPWS-IF97 (R7-97(2012)), the industrial water formulation; h, s, v, cp vs T (mass-basis SI). A subcritical isobar jumps at the Tsat crossing — the engine announces it.`
    : plotType === "binaryLle"
    // WHAT THE PICTURE CLAIMS, and what is simply not in it.  This branch was
    // missing until 2026-08-18, so a g_mix LLE diagram carried the property
    // scan's caption — "Pure-component Psat vs T — composition has no effect"
    // — over a curve that is nothing but a composition effect.
    //
    // The wording of the last sentence is deliberate.  The spinodal and the
    // metastable band are ABSENT, not hidden: `propertyScanBinary` publishes
    // x1, g_mix, role and beta, with role ∈ {curve, binodal} — there is no
    // second derivative and no spinodal row to draw.  "Not shown for clarity"
    // would describe a choice, and a reader who believes a curve was merely
    // suppressed reads this picture as more complete than it is.  Choupo does
    // NOT differentiate the published nodes here to supply one: a finite
    // difference across them is arithmetic dressed as thermodynamics (ZERO
    // physics in TypeScript), and it would disagree with the chord it appears
    // to check.  Closing the gap is an engine slice — see
    // docs/design/edutools-curriculum-survey.md.
    ? `Binary liquid-liquid at ${kToDisplay(fixedT, Tu).toFixed(1)} ${temperatureLabel(Tu)}, ${paToDisplay(fixedP, Pu)} ${pressureLabel(Pu)} — the molar Gibbs energy of mixing g_mix(x) of ${selected[0] ?? "A"}/${selected[1] ?? "B"}; activity from UNIFAC (group contribution, no fitted pairs). The two markers are the compositions the engine's LL flash (Gibbs minimization) returned, each with its phase fraction β; the dashed line is the chord through them — the common tangent that equal chemical potentials in both liquids require, drawn from the flash result rather than fitted to the curve. A feed between them splits, and its Gibbs energy is read ON the chord: where the chord runs below the curve, two liquids beat one. The spinodal (d²g/dx² = 0) and the metastable band between it and the binodal are NOT DRAWN: the engine publishes the curve and the two coexisting compositions, and no curvature — so there is nothing here to draw them from. No markers ⇒ the LL flash found no split at this T and P.`
    : plotType === "ternaryLle"
    ? `Ternary solubility (LLE) at ${kToDisplay(fixedT, Tu).toFixed(1)} ${temperatureLabel(Tu)}, ${paToDisplay(fixedP, Pu)} ${pressureLabel(Pu)} — miscibility regions + tie-lines; activity from UNIFAC (group contribution, no fitted pairs)`
    : isTernary
    ? `Ternary boiling-temperature SURFACE at P = ${paToDisplay(fixedP, Pu)} ${pressureLabel(Pu)} — color = T_bubble at each composition (a continuous surface, not contours or phase regions)`
    : isVle
      ? plotType === "txy"
        ? `Binary VLE — liquid composition swept 0→1 at ${paToDisplay(fixedP, Pu)} ${pressureLabel(Pu)}`
        //  THE MIRROR, and the one thing it does not carry: the T-x-y's
        //  liquid-liquid probe is a fixed-P construction, so the P-x-y
        //  assumes ONE liquid and says so (pxyNote below).
        : plotType === "pxy"
        ? `Binary VLE at fixed T = ${kToDisplay(fixedT, Tu).toFixed(1)} ${temperatureLabel(Tu)} — the bubble PRESSURE of each liquid composition (upper curve) and the incipient vapor at it (lower curve); liquid above, vapor below. One liquid is assumed: no liquid-liquid probe at fixed T.`
        //  WHAT THE PICTURE CLAIMS, and what is deliberately NOT on it.  This
        //  is the equilibrium SURFACE — the engine's y*(x) against the y = x
        //  reference, on equal axes so the diagonal is drawn at 45 degrees and
        //  the vertical gap reads as the enrichment it is.  No feed, no
        //  operating line, no lever: a construction ON this curve answers a
        //  DESIGN question and belongs in EduTools (gui-credo §9).
        : plotType === "yx"
        ? `Equilibrium curve y*(x) at ${paToDisplay(fixedP, Pu)} ${pressureLabel(Pu)} — the vapor in equilibrium with each liquid composition, against the y = x reference; the vertical gap IS the enrichment, and a crossing is an azeotrope. Equal axis scale, so the diagonal is 45°.`
        : `Activity coefficients γ(x) — composition swept 0→1`
      : isTransportProp(property)
        ? `${TRANSPORT_LABEL[property] ?? property} — transport correlation${tModel ? ` (${tModel})` : ""}, computed from (T, x) only — independent of the equation of state · ${selected.length >= 2 ? `mixture xᵢ = 1/${selected.length}` : "pure"} vs ${axisLabel}`
        : scanMode === "pure"
          ? `Pure-component ${property} vs ${axisLabel} — composition has no effect`
          : selected.length >= 2
            ? `Equimolar mixture (xᵢ = 1/${selected.length}) — ${property} vs ${axisLabel}`
            : `${property} vs ${axisLabel}`;

  // ---- the CATALOGUE view (C116): browse, read, estimate ----
  //  The same CompoundBrowser, ComponentInspector (through InspectorPanel)
  //  and EstimateForm the surfaces use -- ONE mount of each per render, in
  //  this one component -- laid out for reading: the browser wide on the
  //  left (stacked over the record on a phone), the record of the compound
  //  last touched filling the rest.
  if (view === "catalogue") {
    const evidenceOffered = currentViews.has("evidence");
    return (
      <Box ref={host.ref} style={{ position: "absolute", inset: 0, display: "flex", minHeight: 0,
        flexDirection: narrow ? "column" : "row" }}>
        <EstimateForm opened={estimateOpen} onClose={() => setEstimateOpen(false)} prefillName={estimatePrefill} />
        {narrow ? (
          <Box style={{ flex: "0 0 45%", minHeight: 0, width: "100%", padding: 10,
            borderBottom: "1px solid var(--mantine-color-default-border)" }}>
            <CompoundBrowser selected={selected} onAdd={addAndRead} onRemove={removeComp}
              caseComponents={caseList} onEstimate={openEstimate} onInspect={openInspector} onPredicted={addPredicted} />
          </Box>
        ) : (
          <>
            <LeftRail selected={selected} onAdd={addAndRead} onRemove={removeComp} caseComponents={caseList}
              onEstimate={openEstimate} onInspect={openInspector} onPredicted={addPredicted} rail={catRail} title="CATALOGUE" setFirst={false} unlockLine={railLine} />
            <PanelResizeHandle panel={catRail} />
            {catRail.collapsed && <PanelReopenStrip panel={catRail} scent={`CATALOGUE · ${selected.length}`} />}
          </>
        )}
        <Box style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}>
          <Group gap={8} wrap={narrow ? "wrap" : "nowrap"} align="center"
            style={{ flexShrink: 0, padding: "6px 12px", minHeight: 44,
              borderBottom: "1px solid var(--mantine-color-default-border)" }}>
            <ExploreViewSwitch view={view} onChange={setView} />
            {/*  THE ACTION SITS WITH THE SET: the set is chosen in the
                 browser, and what it is for is the surfaces -- in place now,
                 not a new browser tab.  Enabled with an empty set: the
                 surfaces are a door, not the second step of a wizard. */}
            <Button size="compact-sm" color="accent" variant="light"
              leftSection={<IconChartLine size={14} />} onClick={() => setView("surfaces")}>
              {selected.length === 0
                ? "Plot properties"
                : `Plot ${selected.length} compound${selected.length === 1 ? "" : "s"}`}
            </Button>
            {evidenceOffered && (
              <Tooltip label="Measured data for this pair against every candidate model" withArrow>
                <Button size="compact-sm" variant="subtle" color="accent"
                  onClick={() => { setPlotType("evidence"); setView("surfaces"); }}>
                  Compare with measured data
                </Button>
              </Tooltip>
            )}
            <Box style={{ flex: 1, minWidth: 8 }} />
            <Tooltip label="Open the Explorer Guide at the catalogue (or press F1)" withArrow>
              <ActionIcon component="a" href={helpUrl} target="_blank" rel="noopener noreferrer"
                variant="subtle" size="md" color="gray" aria-label="open the Explorer Guide">
                <IconBook size={16} />
              </ActionIcon>
            </Tooltip>
          </Group>
          {inspecting ? (
            <InspectorPanel record={inspected} name={inspecting} onClose={() => setInspecting(null)} wide />
          ) : (
            <Box style={{ flex: 1, minHeight: 0, overflow: "auto", padding: 16 }}>
              <Stack gap={6} maw={600}>
                <Text fw={600}>The compound catalogue</Text>
                <Text size="sm" c="dimmed">
                  Every substance the shared catalogue carries, grouped by the
                  family its own record declares — the UNIFAC groups it decomposes
                  into where it has them, its elemental formula otherwise — after
                  the two classes a substance is named by its STATE: the gases at
                  25 °C and the salts &amp; minerals.  Click one to add it to the
                  set and read its record: identity, how each value was produced,
                  the curation dossier's verdict, and the warnings that come with it.
                </Text>
                <Text size="sm" c="dimmed">
                  The set gathers in the browser.  <b>Surfaces</b> (above) plots it —
                  a scan, T-x-y, γ(x), the measured data for a pair against every
                  candidate model — in this same tab; it opens with or without a
                  set.
                </Text>
                {linkRefused.length > 0 && (
                  <Alert color="orange" variant="light" p="xs">
                    <Text size="xs">
                      Not in the catalogue, so not in the set: {linkRefused.join(", ")}.
                    </Text>
                  </Alert>
                )}
              </Stack>
            </Box>
          )}
        </Box>
      </Box>
    );
  }

  // ---- empty state (T3): no compounds picked yet ----
  if (selected.length === 0) {
    return (
      <Box ref={host.ref} style={{ position: "absolute", inset: 0, display: "flex", minHeight: 0 }}>
        <LeftRail selected={selected} onAdd={addComp} onRemove={removeComp} vleContext={isVle || isTernary} caseComponents={caseList} onEstimate={openEstimate} onInspect={openInspector} onPredicted={addPredicted} rail={rail} unlockLine={railLine} />
        <PanelResizeHandle panel={rail} />
        {rail.collapsed && <PanelReopenStrip panel={rail} scent={`SET · ${selected.length}`} />}
        <EstimateForm opened={estimateOpen} onClose={() => setEstimateOpen(false)} prefillName={estimatePrefill} />
        <InspectorPanel record={inspected} name={inspecting} onClose={() => setInspecting(null)} />
        <Box style={{ flex: 1, minWidth: 0, height: "100%", display: "flex",
          alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Stack gap="xs" align="center" maw={420} style={{ textAlign: "center" }}>
            <ExploreViewSwitch view={view} onChange={setView} />
            <Text fw={600} size="lg">Property surfaces</Text>
            <Text size="sm" c="dimmed">
              Pick one or more compounds from the browser on the left to compare
              their <b>pure-component</b> properties (Psat, Cp, …) or a
              <b> mixture</b> scalar (Z, v_molar, …).  Pick exactly two VLE-able
              compounds for a binary <b>T-x-y</b> diagram.  The <b>Catalogue</b>{" "}
              view reads each compound's record first.
            </Text>
            <Text size="xs" c="dimmed">Tip: try benzene + toluene, or ethanol + water.</Text>
          </Stack>
        </Box>
      </Box>
    );
  }

  // The mode pill (PURE vs MIXTURE) becomes an ON-PLOT overlay (top-left) — it
  // annotates the curve's state, so it rides ON the curve rather than as a
  // pre-plot row.  Computed once, consumed in the plot region below.
  const modeBadge = plotType === "scan" ? (
    <Badge size="sm" variant="light" tt="none"
      color={scanMode === "pure" ? "teal" : "accent"}>
      {scanMode === "pure"
        ? "PURE · one curve per compound · composition ignored"
        : selected.length >= 2
          ? `MIXTURE · equimolar (xᵢ = 1/${selected.length})`
          : "MIXTURE · single component (x = 1.0)"}
    </Badge>
  ) : null;

  return (
    <Box ref={host.ref} style={{ position: "absolute", inset: 0, display: "flex", minHeight: 0 }}>
      <LeftRail selected={selected} onAdd={addComp} onRemove={removeComp} vleContext={isVle || isTernary} caseComponents={caseList} onEstimate={openEstimate} onInspect={openInspector} onPredicted={addPredicted} rail={rail} unlockLine={railLine} />
      <PanelResizeHandle panel={rail} />
      {rail.collapsed && <PanelReopenStrip panel={rail} scent={`SET · ${selected.length}`} />}
      <EstimateForm opened={estimateOpen} onClose={() => setEstimateOpen(false)} prefillName={estimatePrefill} />
      <InspectorPanel record={inspected} name={inspecting} onClose={() => setInspecting(null)} />

      {/* RIGHT — the VIEW column.  Chrome lives in exactly THREE homes (see the
          NO-REBLOAT invariant below): (1) the collapsible left SET rail; (2) the
          ONE non-wrapping toolbar right below; (3) the collapsible honesty
          footer under the plot.  The plot is the one primary surface — flex:1,
          its top-left origin FIXED (it never lurches when a lens or option
          changes).

          ───────────────────────────────────────────────────────────────────
          NO-REBLOAT RULE (invariant — do NOT break).  Any NEW control goes into
          the toolbar as a menu-button / popover, or into an existing popover —
          NEVER a new stacked row above the plot.  The toolbar is `wrap:nowrap`:
          a control that would force it to wrap is wrong by construction — fold
          it into a popover.  The plot's top edge must not move when lenses or
          options change.  (See docs/ai/gui-credo.md, Explorer clause.)
          ─────────────────────────────────────────────────────────────────── */}
      <Box style={{ flex: 1, minWidth: 0, height: "100%", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* THE ONE TOOLBAR — non-wrapping, ~44px.  Left→right: the lens
            SegmentedControl, the active lens's curve-moving controls (menu-
            buttons + inline fields + the analysis/steam popovers), the ⚙
            overflow, then (right-pinned) Theory. */}
        <Box style={{
          flexShrink: 0, minHeight: 44, padding: "6px 12px", overflowX: "auto", overflowY: "hidden",
          borderBottom: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))",
        }}>
        <Group gap="sm" wrap="nowrap" align="center" style={{ minWidth: "fit-content" }}>
          {/* the VIEW switch leads the toolbar (C116): Catalogue | Surfaces,
              in place.  It is the one control that leaves the plot, so it
              sits first, before the lenses that move it. */}
          <ExploreViewSwitch view={view} onChange={setView} />
          {/* lens picker — SegmentedControl (same idiom as McCabe's
              Construction|Sensitivity).  Gating UNCHANGED: only the views that
              APPLY are shown; the active view stays even if it just became
              invalid (so the control never vanishes under you).  A lens that
              NEWLY materialises pulses for ~600ms (the unlock, felt) via the
              accent ring on the wrapper. */}
          {(() => {
            const lenses = PLOT_TYPES.filter((pt) => reasonFor(pt) === null || pt.id === plotType);
            const anyPulse = lenses.some((pt) => pulsing.has(pt.id));
            return (
              <Box className={anyPulse ? "choupo-lens-pulse" : undefined} style={{ borderRadius: 6 }}>
                {/* On a phone the segments of a binary set alone are wider
                    than the screen; the same lenses are offered as a Select
                    (same gating, same value, same short names). */}
                {narrow ? (
                  <Select size="xs" w={124} aria-label="lens" allowDeselect={false}
                    value={plotType} onChange={(v) => { if (v) setPlotType(v as PlotKind); }}
                    data={lenses.map((pt) => ({ value: pt.id, label: LENS_SHORT[pt.id] ?? pt.label }))} />
                ) : (
                <SegmentedControl size="xs" color="accent" value={plotType}
                  onChange={(v) => setPlotType(v as PlotKind)}
                  data={lenses.map((pt) => ({
                    value: pt.id,
                    label: (
                      <Tooltip label={pt.label} withArrow openDelay={400}>
                        <span>{LENS_SHORT[pt.id] ?? pt.label}</span>
                      </Tooltip>
                    ),
                  }))} />
                )}
              </Box>
            );
          })()}

          {/* ON A PHONE the lens's own controls fold behind ONE menu-button
              (ToolbarFold, below): the row they make is ~1000 px wide and the
              toolbar may not wrap, so the credo's remedy for a control that
              would force a second row -- fold it into a popover -- is applied
              to the whole lineup at once.  The desk renders them inline,
              unchanged.  (Not re-indented, to keep this change readable.) */}
          {/* THE WAY TO THE MEASURED POINTS, FROM THE EQUILIBRIUM VIEWS (walk-through
              2026-12-01: T-x-y drew the model only and nothing said the data
              were one lens away).  Same lens as the strip's "measured data". */}
          {currentViews.has("evidence") && (plotType === "txy" || plotType === "pxy" || plotType === "yx" || plotType === "gamma") && (
            <Button size="compact-sm" variant="light" color="accent" data-testid="to-measured"
              onClick={() => setPlotType("evidence")}>
              Compare with measured data
            </Button>
          )}
          <ToolbarFold fold={narrow}>
          {plotType === "scan" && (
            <>
              <ToolField label="Property">
                <Select size="xs"
                  data={[
                    { group: "pure component", items: PURE_PROPS },
                    { group: "mixture scalar", items: MIXTURE_PROPS },
                    { group: "transport (no EOS)",
                      items: TRANSPORT_PROPS.map((v) => ({ value: v, label: TRANSPORT_LABEL[v] ?? v })) },
                  ]}
                  value={property} onChange={(v) => setProperty(v ?? "Psat")} w={170} allowDeselect={false} />
              </ToolField>
              <ToolField label="Axis">
                <Select size="xs" data={["T", "P"]} value={axisVar}
                  onChange={(v) => setAxisVar((v as "T" | "P") ?? "T")} w={64} allowDeselect={false} />
              </ToolField>
              <ToolField label={`from (${axisUnit})`}>
                <NumberInput size="xs" value={axisToDisp(fromV)}
                  onChange={(v) => setFromV(axisToSI(num(v, axisToDisp(fromV))))} w={96} />
              </ToolField>
              <ToolField label={`to (${axisUnit})`}>
                <NumberInput size="xs" value={axisToDisp(toV)}
                  onChange={(v) => setToV(axisToSI(num(v, axisToDisp(toV))))} w={96} />
              </ToolField>
              {axisVar === "P" && (
                <ToolField label={`T (${temperatureLabel(Tu)})`}>
                  <NumberInput size="xs" value={kToDisplay(fixedT, Tu)}
                    onChange={(v) => setFixedT(parseTemperature(num(v, kToDisplay(fixedT, Tu)), Tu))} w={90} />
                </ToolField>
              )}
            </>
          )}
          {plotType === "gibbsmap" && (
            <>
              {selected.map((c) => (
                <ToolField key={c} label={`feed ${c} [mol]`}>
                  <NumberInput size="xs" w={80} min={0} step={0.5}
                    value={gmFeed[c] ?? 1}
                    onChange={(v) => setGmFeed({ ...gmFeed, [c]: num(v, gmFeed[c] ?? 1) })} />
                </ToolField>
              ))}
              <ToolField label="T range [°C]">
                <Group gap={4} wrap="nowrap">
                  <NumberInput size="xs" w={72} value={Math.round(gmTfrom - 273.15)}
                    onChange={(v) => setGmTfrom(num(v, gmTfrom - 273.15) + 273.15)} />
                  <Text size="xs" c="dimmed">–</Text>
                  <NumberInput size="xs" w={72} value={Math.round(gmTto - 273.15)}
                    onChange={(v) => setGmTto(num(v, gmTto - 273.15) + 273.15)} />
                </Group>
              </ToolField>
              <ToolField label="P range [bar]">
                <Group gap={4} wrap="nowrap">
                  <NumberInput size="xs" w={72} value={gmPfrom / 1e5}
                    onChange={(v) => setGmPfrom(num(v, gmPfrom / 1e5) * 1e5)} />
                  <Text size="xs" c="dimmed">–</Text>
                  <NumberInput size="xs" w={72} value={gmPto / 1e5}
                    onChange={(v) => setGmPto(num(v, gmPto / 1e5) * 1e5)} />
                </Group>
              </ToolField>
              <ToolField label="map of">
                <Select size="xs" w={110} data={gmMetricOptions}
                  value={gmMetricShown}
                  onChange={(v) => setGmMetricSp(v)} />
              </ToolField>
              <ToolField label="advanced">
                <Switch size="xs" checked={gmAdvanced}
                  onChange={(e) => { setGmAdvanced(e.currentTarget.checked);
                    if (!e.currentTarget.checked) setGmDeltaT(0); }} />
              </ToolField>
              {gmAdvanced && (
                <ToolField label="ΔT approach [K]">
                  {/* SNAPS (no animation, forum): equilibrium at T+ΔT, physics at T.
                      Empirical + calibrated; 0 = true equilibrium.  Ghost ΔT=0
                      contours appear underneath when ΔT ≠ 0. */}
                  <NumberInput size="xs" w={80} min={-100} max={100} step={5}
                    value={gmDeltaT} onChange={(v) => setGmDeltaT(num(v, gmDeltaT))} />
                </ToolField>
              )}
            </>
          )}
          {plotType === "scaling" && (
            <>
              {/* The activity-model fork (Davies/Pitzer) stays INLINE as a
                  segment — it is the one scaling control that FORKS the SI
                  curve, and SEEING the fork is the lesson.  Everything else in
                  the water analysis folds into the "Water analysis ▾" popover. */}
              <Tooltip label="Davies (extended Debye-Hückel): single I-controlled curve, quantitative to I ≈ 0.5 mol/kg (γ± within 10 % of measured for a typical 1-1 or 2-1 salt), indicative beyond.  A salt with a 2- anion (a sulfate) is off already at I ≈ 0.3 unless the speciation carries its ion pair.  Pitzer HMW: ion-specific virial interactions (e.g. the Ca-SO4 2:2 pairing), validated vs HMW-1984 seawater to I ≈ 6 mol/kg.  The SI curves track at low I and FORK in brine — the recovery decision flips on the model." multiline w={320} withArrow>
                <Box>
                  <SegmentedControl size="xs" color="accent" value={scalingActivity}
                    onChange={(v) => setScalingActivity((v as "davies" | "pitzer") ?? "davies")}
                    data={[
                      { value: "davies", label: "Davies" },
                      { value: "pitzer", label: "Pitzer" },
                    ]} />
                </Box>
              </Tooltip>
              <ToolMenu label="Water analysis" value="" wide>
                <Stack gap="xs" style={{ width: 320 }}>
                  {/* The water analysis: total (element) molalities; 0 drops the
                      ion.  Defaults = the tutorial's brackish groundwater. */}
                {/* The water analysis: total (element) molalities; 0 drops the
                    ion.  Defaults = the tutorial's brackish groundwater. */}
                  <Tooltip label="analysis units — mg/L converts to molality at ρ ≈ 1 kg/L (dilute); the synthesized dict always carries mol/kg water" multiline w={260} withArrow>
                    <Select label="analysis" data={["mg/L", "mol/kg"]} value={ionUnit}
                      onChange={(v) => setIonUnit((v as "mg/L" | "mol/kg") ?? "mg/L")} allowDeselect={false} />
                  </Tooltip>
                  <Group gap="xs" grow>
                    {SCALING_IONS.map(({ ion, mw }) => (
                      <NumberInput key={ion} label={ion} min={0}
                        value={ionToDisp(ionTotals[ion] ?? 0, mw)}
                        step={ionUnit === "mg/L" ? 10 : 0.001}
                        decimalScale={ionUnit === "mg/L" ? 2 : 6}
                        onChange={(v) => setIonTotals((t) => ({
                          ...t,
                          [ion]: Math.max(0, ionToMolal(num(v, ionToDisp(t[ion] ?? 0, mw)), mw)),
                        }))} />
                    ))}
                  </Group>
                  <Group gap="xs" grow>
                    <Tooltip label="solved (electroneutrality): H+ joins the unknowns, charge balance closes the system per point — the engine announces the feed charge imbalance the solved pH absorbs.  given: the numeric pH is held across the scan (no degassing / alkalinity shift)." multiline w={300} withArrow>
                      <Select label="pH" allowDeselect={false}
                        data={[
                          { value: "solve", label: "solved (electroneutrality)" },
                          { value: "given", label: "given" },
                        ]}
                        value={scalingPHMode}
                        onChange={(v) => setScalingPHMode((v as "solve" | "given") ?? "solve")} />
                    </Tooltip>
                    <NumberInput label="pH value" value={scalingPH} min={0} max={14} step={0.1}
                      disabled={scalingPHMode === "solve"}
                      onChange={(v) => setScalingPH(num(v, scalingPH))} />
                  </Group>
                  <Group gap="xs" grow>
                    <Tooltip label="closed: every total (DIC included) concentrates as feed/(1−r).  open (CO₂): the concentrate equilibrates with the atmosphere — a(CO2aq) pinned by Henry, DIC a solved outcome (degassing / invasion allowed)." multiline w={300} withArrow>
                      <Select label="system" allowDeselect={false}
                        data={[
                          { value: "closed", label: "closed" },
                          { value: "open", label: "open (CO₂)" },
                        ]}
                        value={scalingAtm}
                        onChange={(v) => setScalingAtm((v as "closed" | "open") ?? "closed")} />
                    </Tooltip>
                    {scalingAtm === "open" && (
                      <NumberInput label="pCO₂ (atm)" value={scalingPCO2} min={0}
                        step={1e-4} decimalScale={6}
                        onChange={(v) => setScalingPCO2(Math.max(0, num(v, scalingPCO2)))} />
                    )}
                    <NumberInput label={`T (${temperatureLabel(Tu)})`}
                      value={Number(kToDisplay(scalingT, Tu).toFixed(2))}
                      onChange={(v) => setScalingT(parseTemperature(num(v, kToDisplay(scalingT, Tu)), Tu))} />
                  </Group>
                  <Tooltip label="off: SI only — how supersaturated each mineral is vs recovery (the propensity curve).  on: let the scaling minerals (calcite, gypsum) precipitate to SI = 0 — the engine reports SIeq_<m> (clamped at 0), n_<m> and scale_<m> (the deposit curve).  EQUILIBRIUM CEILING: the thermodynamic maximum (SI→0, infinite time, no nucleation barrier), NOT a kinetic deposit prediction — real scale ≤ ceiling, antiscalants act on kinetics this cannot see." multiline w={320} withArrow>
                    <Select label="equilibrium" allowDeselect={false}
                      data={[
                        { value: "off", label: "off — SI only (propensity)" },
                        { value: "on", label: "on — precipitate to SI = 0" },
                      ]}
                      value={scalingEquil ? "on" : "off"}
                      onChange={(v) => setScalingEquil(v === "on")} />
                  </Tooltip>
                  {scalingEquil && (
                    <Tooltip label="feed volumetric flow — enables the kg/day scale-rate column (kgday_<m>).  Optional even with equilibrium on: without it the engine still gives the precipitated amount in mol/kg." multiline w={280} withArrow>
                      <NumberInput label="feed flow (m³/h)" value={scalingFeedFlow} min={0} step={1}
                        onChange={(v) => setScalingFeedFlow(Math.max(0, num(v, scalingFeedFlow)))} />
                    </Tooltip>
                  )}
                  <Group gap="xs" grow>
                    <NumberInput label="recovery from" value={recFrom} min={0} max={0.98} step={0.05}
                      onChange={(v) => setRecFrom(num(v, recFrom))} />
                    <NumberInput label="to" value={recTo} min={0.01} max={0.99} step={0.05}
                      onChange={(v) => setRecTo(num(v, recTo))} />
                  </Group>
                </Stack>
              </ToolMenu>
            </>
          )}
          {plotType === "bjerrum" && (() => {
            const fam = familyById(bjFamily);
            return (
              <>
                {/* The FAMILY stays INLINE, on the same rule that keeps the
                    Davies/Pitzer segment inline: it FORKS the curve (a
                    different acid, a different set of bands, different
                    crossings), and seeing the fork is the lesson.  Everything
                    else folds into the popover so the one toolbar row cannot
                    grow a second (gui-credo §3, the no-rebloat invariant). */}
                {/* w=170 so the ONE toolbar row cannot be pushed into a second
                    by a long family name; the full label is in the dropdown,
                    the tooltip and the caption.  The comment sits OUTSIDE the
                    Tooltip on purpose: Mantine's Tooltip takes exactly one
                    child. */}
                <ToolField label="family">
                  <Tooltip label={`${fam.label} — ${fam.note}`} multiline w={300} withArrow openDelay={300}>
                  <Select size="xs" w={170} allowDeselect={false}
                    data={BJERRUM_FAMILIES.map((f) => ({ value: f.id, label: f.label }))}
                    value={bjFamily}
                    onChange={(v) => {
                      const next = familyById(v ?? bjFamily);
                      setBjFamily(next.id);
                      setBjTotal(next.total);
                      setBjCounter((next.counter?.perMaster ?? 0) * next.total);
                      if (!next.gas) setBjOpen(false);   // no gas -> no open system
                    }} />
                  </Tooltip>
                </ToolField>
                <ToolMenu label="analysis"
                  value={`${fam.master} · pH ${bjPhFrom}–${bjPhTo}`}
                  wide
                  tip="the family's MASTER total, the pH range the sweep imposes, the temperature every point is solved at, and (where a gas can pin the family) the open-system partial pressure">
                  <Stack gap="xs" w={340}>
                    <Tooltip multiline w={320} withArrow
                      label="The total of the master ion the family is declared through — the same `totals { … }` entry an authored speciate case carries, on the mandatory mol/kg water basis.  Under an OPEN atmosphere the Henry pin REPLACES this mole balance and the engine says so: the entry is then only an initial guess.">
                      <NumberInput label={`total ${fam.master} (mol/kg water)`}
                        value={bjTotal} min={0} step={1e-3} decimalScale={6}
                        onChange={(v) => setBjTotal(Math.max(0, num(v, bjTotal)))} />
                    </Tooltip>
                    {fam.counter && (
                      <Tooltip multiline w={340} withArrow
                        label={`A second totals{} entry, nothing more.  A master ion declared alone is a bare charge, so the answer's net charge sits at one whole equivalent at EVERY pH and the titrant curve teaches nothing.  Declare the counter-ion the salt actually brings and the curve CROSSES ZERO — and the pH where it crosses is the pH \`pH solve;\` would have returned for this feed.  The default makes the feed ${fam.counter.salt}; the number may be changed, and 0 declares the bare ion.`}>
                        <NumberInput
                          label={`counter-ion ${fam.counter.species} (mol/kg) — default = ${fam.counter.salt}`}
                          value={bjCounter} min={0} step={1e-3} decimalScale={6}
                          onChange={(v) => setBjCounter(Math.max(0, num(v, bjCounter)))} />
                      </Tooltip>
                    )}
                    <Group gap="xs" grow>
                      <NumberInput label="pH from" value={bjPhFrom} min={0} max={14} step={0.5}
                        onChange={(v) => setBjPhFrom(num(v, bjPhFrom))} />
                      <NumberInput label="to" value={bjPhTo} min={0} max={14} step={0.5}
                        onChange={(v) => setBjPhTo(num(v, bjPhTo))} />
                    </Group>
                    {/* 0–100 °C on purpose: the range CROSSES declared validity
                        bands (each equilibrium's K(T) route, the activity
                        model's own trust band), and the engine announces every
                        crossing.  The announcements are lifted into the honesty
                        footer, which turns the range from a hazard into the
                        demonstration of numerical honesty it is. */}
                    <Tooltip multiline w={320} withArrow
                      label="0–100 °C crosses the declared validity bands: each equilibrium's K(T) is analytic, van't Hoff or held at 25 °C, and the activity model states its own trust range.  The engine announces all of it — read the footer below the plot, it is not decoration.">
                      <NumberInput label={`T (${temperatureLabel(Tu)})`}
                        value={Number(kToDisplay(bjT, Tu).toFixed(2))}
                        min={kToDisplay(273.15, Tu)} max={kToDisplay(373.15, Tu)}
                        onChange={(v) => setBjT(parseTemperature(num(v, kToDisplay(bjT, Tu)), Tu))} />
                    </Tooltip>
                    {fam.gas ? (
                      <>
                        <Tooltip multiline w={320} withArrow
                          label={`open: the solution equilibrates with ${fam.gas}(g) by Henry's law — the pinned family's total stops being an input and becomes a solved OUTCOME (the engine announces which mole balance the pin replaced).  closed: the total above is held.`}>
                          <Select label="system" allowDeselect={false}
                            data={[
                              { value: "closed", label: "closed — total held" },
                              { value: "open", label: `open — ${fam.gas}(g) pins the family` },
                            ]}
                            value={bjOpen ? "open" : "closed"}
                            onChange={(v) => setBjOpen(v === "open")} />
                        </Tooltip>
                        {bjOpen && (
                          <NumberInput label={`p(${fam.gas}) (atm)`} value={bjPgas} min={0}
                            step={1e-4} decimalScale={8}
                            onChange={(v) => setBjPgas(Math.max(0, num(v, bjPgas)))} />
                        )}
                      </>
                    ) : (
                      <Text size="xs" c="dimmed">
                        No gas in the gas–liquid catalogue pins this family, so the
                        system is closed and the total above is held.
                      </Text>
                    )}
                  </Stack>
                </ToolMenu>
              </>
            );
          })()}
          {plotType === "steam" && (() => {
            // Per-mode T range (different defaults + validity), shared inputs.
            // The mode (saturation|isobar) FORKS the table schema, so it stays
            // INLINE as a segment; the ranges + property pick fold into "Steam ▾".
            const sFrom = steamMode === "saturation" ? satFrom : isoFrom;
            const sTo = steamMode === "saturation" ? satTo : isoTo;
            const setSFrom = steamMode === "saturation" ? setSatFrom : setIsoFrom;
            const setSTo = steamMode === "saturation" ? setSatTo : setIsoTo;
            const views = steamViews(steamMode);
            // ONE home (plotting/steamViews.ts): the SAME resolution the plot
            // applies, so the label here and the columns drawn cannot diverge.
            const propPick = steamViewKey(steamMode, steamProp);
            return (
              <>
                <Tooltip label="saturation curve: the region-4 line with the f/g property pairs (regions 1/2 evaluated on the line to 350 °C, region 3 above it, valid to the critical point 373.946 °C).  isobar: h, s, v, cp vs T at fixed P — crossing Tsat jumps the properties." multiline w={280} withArrow>
                  <Box>
                    <SegmentedControl size="xs" color="accent" value={steamMode}
                      onChange={(v) => setSteamMode((v as SteamMode) ?? "saturation")}
                      data={[
                        { value: "saturation", label: "saturation" },
                        { value: "isobar", label: "isobar" },
                      ]} />
                  </Box>
                </Tooltip>
                <ToolMenu label="Steam" value={views[propPick]?.label ?? propPick}>
                  <Stack gap="xs" style={{ width: 240 }}>
                    {steamMode === "isobar" && (
                      <NumberInput label={`P (${pressureLabel(Pu)})`} value={paToDisplay(steamP, Pu)}
                        onChange={(v) => setSteamP(parsePressure(num(v, paToDisplay(steamP, Pu)), Pu))} />
                    )}
                    <Group gap="xs" grow>
                      <NumberInput label={`from (${temperatureLabel(Tu)})`}
                        value={Number(kToDisplay(sFrom, Tu).toFixed(2))}
                        onChange={(v) => setSFrom(parseTemperature(num(v, kToDisplay(sFrom, Tu)), Tu))} />
                      <NumberInput label={`to (${temperatureLabel(Tu)})`}
                        value={Number(kToDisplay(sTo, Tu).toFixed(2))}
                        onChange={(v) => setSTo(parseTemperature(num(v, kToDisplay(sTo, Tu)), Tu))} />
                    </Group>
                    <Tooltip label="one property family at a time — the full table mixes magnitudes (psat ~10⁷ Pa beside v_f ~10⁻³ m³/kg) that flatten each other on a shared axis" multiline w={260} withArrow>
                      <Select label="property" allowDeselect={false}
                        data={Object.entries(views).map(([value, vw]) => ({ value, label: vw.label }))}
                        value={propPick}
                        onChange={(v) => setSteamProp(v ?? "h")} />
                    </Tooltip>
                  </Stack>
                </ToolMenu>
              </>
            );
          })()}
          {/* The fixed (T,P) the lens evaluates at — compact menu-buttons that
              SHOW their value (`P 1 bar`, `T 25 °C`); they MOVE the curve, so
              they sit in the toolbar, each opening a stable popover. */}
          {(plotType === "ternaryLle" || plotType === "pxy") && (
            <ToolMenu label="T" value={`${kToDisplay(fixedT, Tu).toFixed(1)} ${temperatureLabel(Tu)}`}>
              <NumberInput size="xs" label={`T (${temperatureLabel(Tu)})`} value={kToDisplay(fixedT, Tu)} w={130}
                onChange={(v) => setFixedT(parseTemperature(num(v, kToDisplay(fixedT, Tu)), Tu))} />
            </ToolMenu>
          )}
          {((isVle && plotType !== "pxy") || isTernary || (plotType === "scan" && axisVar === "T")) && (
            <ToolMenu label="P" value={`${paToDisplay(fixedP, Pu)} ${pressureLabel(Pu)}`}>
              <NumberInput size="xs" label={`P (${pressureLabel(Pu)})`} value={paToDisplay(fixedP, Pu)} w={130}
                onChange={(v) => setFixedP(parsePressure(num(v, paToDisplay(fixedP, Pu)), Pu))} />
            </ToolMenu>
          )}
          {/* The curve-moving model pickers (γ / EoS / transport) — each a
              menu-button showing the committed value, opening its Select. */}
          {showGamma && (
            <ToolMenu label="γ" value={activity}
              tip="liquid activity model: ideal = Raoult (no azeotrope); NRTL/Wilson need a curated binary pair for every pair; UNIFAC is PREDICTIVE (γ from molecular groups, no fitted pairs) and needs a group decomposition for every component.  A model that cannot price the chosen components is listed disabled, with the reason.">
              <Select size="xs" label="γ model" value={activity}
                data={ACTIVITY_MODELS.map((m) => {
                  const v = activityVerdict(m, selected, applyCtx);
                  return { value: m, label: v.ok ? m : `${m} — ${v.reason}`, disabled: !v.ok };
                })}
                onChange={(v) => setActivity(v ?? "NRTL")} w={150} allowDeselect={false}
                comboboxProps={{ width: 380, position: "bottom-start" }} />
            </ToolMenu>
          )}
          {showEos && (
            <ToolMenu label="EoS" value={eos}
              tip="vapor equation of state: idealGas ⇒ Z = 1; SRK/PR are cubic real-gas models">
              <Select size="xs" label="EoS" value={eos}
                data={EOS_MODELS.map((m) => {
                  const v = eosVerdict(m, selected, applyCtx);
                  return { value: m, label: v.ok ? m : `${m} — ${v.reason}`, disabled: !v.ok };
                })}
                onChange={(v) => setEos(v ?? "idealGas")} w={150} allowDeselect={false}
                comboboxProps={{ width: 380, position: "bottom-start" }} />
            </ToolMenu>
          )}
          {showTransport && (
            <ToolMenu label="model" value={tModel}
              tip="transport correlation, chosen WITHIN a family (e.g. Andrade vs Vogel) — a sibling of the EOS, never driven by it; both move the curve, so that the committed choice is SEEN">
              <Select size="xs" label="model" value={tModel}
                data={tModels.map((m) => {
                  const v = transportVerdict(property, m, selected, applyCtx);
                  return { value: m, label: v.ok ? m : `${m} — ${v.reason}`, disabled: !v.ok };
                })}
                onChange={(v) => setTransportModel(v ?? tModels[0]!)} w={150} allowDeselect={false}
                comboboxProps={{ width: 380, position: "bottom-start" }} />
            </ToolMenu>
          )}
          {/* (v) multi-method: overlay several models of the same family and
              SEE the spread.  Only for a scan of ONE component on a comparable
              family; opt-in (single-model is the default). */}
          {compareFamily && (
            <Group gap={8} align="center" wrap="nowrap">
              <Tooltip label="overlay several models of the same family and SEE the spread (≤3)" withArrow multiline w={240}>
                <Switch size="xs" checked={compareOn} onChange={(e) => setCompareOn(e.currentTarget.checked)}
                  label="compare" styles={{ label: { fontSize: 11 } }} />
              </Tooltip>
              {compareOn && (
                <Chip.Group multiple value={cmpModels}
                  onChange={(v) => setCompareModels((v as string[]).slice(0, 3))}>
                  <Group gap={4} wrap="nowrap">
                    {compareFamily.models.map((m) => (
                      <Chip key={m} size="xs" value={m} color="accent">{m}</Chip>
                    ))}
                  </Group>
                </Chip.Group>
              )}
            </Group>
          )}
          </ToolbarFold>

          {/* resolution / performance knobs in the ⚙ overflow — not the
              physics, so they don't clutter the row.  size md → fits 44px. */}
{/* The phase-split lens carries its own points (inside the lens). */}
          {plotType !== "phaseSplit" && plotType !== "envelope" && (
                    <Popover position="bottom-end" withArrow shadow="md">
            <Popover.Target>
              <Tooltip label="resolution & display options" withArrow>
                <ActionIcon variant="default" size="md" aria-label="options">
                  <IconAdjustmentsHorizontal size={16} />
                </ActionIcon>
              </Tooltip>
            </Popover.Target>
            <Popover.Dropdown>
              <Stack gap="xs">
                <NumberInput label={isTernary ? "grid (intervals per edge)" : "points"} value={nPts}
                  onChange={(v) => setNPts(num(v, nPts))} w={260} min={2}
                  description={isTernary ? "more = finer triangle, slower"
                    : plotType === "scaling" ? "recovery points across the scan"
                    : plotType === "bjerrum" ? "pH points — ONE speciate run each"
                    : "samples along the axis"} />
                {plotType === "ternaryLle" && (
                  <NumberInput label="tie-line stride" value={tieStride}
                    onChange={(v) => setTieStride(num(v, tieStride))} w={260} min={1}
                    description="draw a tie-line every Nth split node (higher = fewer lines)" />
                )}
              </Stack>
            </Popover.Dropdown>
          </Popover>
          )}

          {/* No Plot button — the view recomputes live on any change. */}
          {/* On a phone the row has no room for it, and the plot below says
              "computing" (or "recomputing", over a drawn plot) with its own
              spinner already. */}
          {busy && !narrow && (
            <Group gap={6} wrap="nowrap">
              <Loader size="xs" /><Text size="xs" c="dimmed">computing…</Text>
            </Group>
          )}

          {/* spacer pushes the trailing affordances to the right edge */}
          <Box style={{ flex: 1, minWidth: 8 }} />

          {/* trailing: Theory (the McCabe pop-out moved to Methods, 2026-08-15) */}
          <Tooltip label="Open the matching section of the Theory Guide (or press F1)" withArrow>
            <ActionIcon component="a" href={helpUrl} target="_blank" rel="noopener noreferrer"
              variant="subtle" size="md" color="gray" aria-label="open the Theory Guide">
              <IconBook size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
        </Box>

        {/* VIEW — the plot is the one primary surface: flex:1, its top-left
            origin FIXED (it never lurches when a lens / option changes; chrome
            is evicted to the toolbar above + the honesty footer below).  The
            SET pill, the PURE/MIXTURE badge and the plain-words caption ride as
            on-plot overlays (top-left), annotating the curve ON the curve. */}
        <Box style={{ flex: 1, minWidth: 0, overflow: "hidden", padding: 16, paddingTop: 12, display: "flex", flexDirection: "column" }}>
        <Stack gap="sm" style={{ flex: 1, minHeight: 0 }}>
          {plotType === "envelope" && !activeReason ? (
            //  The P-T envelope of one feed (2026-11-15): its own component,
            //  one choupoProps run of one phaseEnvelope op, the figure and
            //  the engine's report of where each branch stopped and why.
            <EnvelopeLens components={selected} catalogue={catalogue} localUnifac={localUnifac}
              componentFiles={hasLocal ? localComponentFiles : undefined} narrow={narrow} />
          ) : plotType === "phaseSplit" && !activeReason ? (
            //  The phase split of one feed along T or P (DEV.md 4c C118):
            //  its own component, one choupoProps run of one phaseSplitScan,
            //  three figures and the engine's sentences.
            <PhaseSplitLens components={selected} catalogue={catalogue}
              caseRaw={caseRaw} localUnifac={localUnifac}
              componentFiles={hasLocal ? localComponentFiles : undefined} narrow={narrow} />
          ) : plotType === "evidence" && selected.length === 2 ? (
            //  Measured datasets vs every candidate model, the engine asked AT
            //  the measured points (DEV.md 4c C117).  Its own component: it
            //  runs one choupoProps case per candidate and draws two figures
            //  and a table, which the single-CSV path above cannot hold.
            <EvidenceLens pair={[selected[0]!, selected[1]!]} catalogue={catalogue}
              caseRaw={caseRaw} localUnifac={localUnifac}
              componentFiles={hasLocal ? localComponentFiles : undefined} narrow={narrow} />
          ) : csv ? (
            <Box style={{ flex: 1, minHeight: 360, position: "relative" }}>
              {/*  ON-PLOT OVERLAY.  The SET pill (load-bearing when the rail is
                  collapsed), the PURE/MIXTURE badge and the caption ride
                  top-left, absolutely positioned so they never push the figure
                  down -- which assumes the FIGURE starts at the top of this
                  box.  It did not, for one lens: the binary flash opened with
                  five badges, the Duhem sentence and two sliders, so the
                  overlay landed ON them and Vitor got the SET pill written
                  across `x (acetone) = 0.284`.  An absolute overlay is a claim
                  about what is underneath it, and 2026-09-12 bought the claim
                  a `ownsHeader` exception.  Since 2026-09-21 the claim is TRUE
                  again for every lens here: the flash is a method construction
                  and lives in EduTools, and the exception went with it.  A
                  lens that wants a header of its own is a lens whose knobs
                  belong in the toolbar (chrome budget, gui-credo §3). */}
              <Box style={{ position: "absolute", top: 4, left: 8, zIndex: 4,
                    display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start",
                    pointerEvents: "none", maxWidth: "70%" }}>
                <Group gap={6} align="center" style={{ pointerEvents: "auto" }}>
                  <Badge size="sm" variant="outline" color="gray" tt="none"
                    style={{ background: "light-dark(rgba(255,255,255,0.7), rgba(0,0,0,0.5))" }}>
                    {selected.join(" · ")}
                  </Badge>
                  {modeBadge}
                </Group>
                <Text size="xs" c="dimmed"
                  style={{ background: "light-dark(rgba(255,255,255,0.6), rgba(0,0,0,0.45))",
                    borderRadius: 4, padding: "1px 4px", lineHeight: 1.3 }}>
                  {subtitle}
                </Text>
                {supercritNotes.length > 0 && (plotType === "txy" || plotType === "yx" || plotType === "pxy") && (
                  <Text size="xs" c="orange" fw={600}
                    style={{ background: "light-dark(rgba(255,255,255,0.85), rgba(0,0,0,0.65))",
                      borderRadius: 4, padding: "2px 6px", lineHeight: 1.3 }}>
                    Above a critical temperature — this part of the curve is not a saturation curve:{" "}
                    {supercritNotes.join("  ")}
                  </Text>)}
              </Box>
              {plotType === "phase" ? (
                <PurePhaseDiagram csv={csv} comp={selected[0] ?? ""}
                  tc={metaByName(selected[0] ?? "", catalogue)?.tc}
                  pc={metaByName(selected[0] ?? "", catalogue)?.pc}
                  tb={metaByName(selected[0] ?? "", catalogue)?.tb} />
              ) : plotType === "pxy" ? (
                <PxyPlot csv={csv} partner={vlePair?.[1] ?? selected[1]} T={fixedT} />
              ) : plotType === "binaryLle" ? (
                <BinaryLlePlot csv={csv} compA={selected[0] ?? ""} compB={selected[1] ?? ""} />
              ) : plotType === "bjerrum" && spec.bjerrum ? (
                // Its own renderer, not CsvAutoPlot: the generic 1-D scan can
                // draw these curves but cannot say on the axis that its x is an
                // IMPOSED input, which is this picture's whole lesson.
                <BjerrumPlot csv={csv} family={familyById(bjFamily).label}
                  T={spec.bjerrum.T} master={spec.bjerrum.master}
                  open={spec.bjerrum.atmosphere
                    ? { gas: spec.bjerrum.atmosphere.gas, pAtm: spec.bjerrum.atmosphere.pAtm }
                    : null}
                  markers={splitPhMarkers(runKpisForBjerrum as never)} />
              ) : plotType === "gibbsmap" && spec.gibbsmap ? (
                <GibbsMapPanel
                  op={{
                    elements: spec.gibbsmap.elements,
                    species: spec.gibbsmap.species.map((sp) => ({ name: sp.name, atoms: sp.atoms })),
                    feed: spec.gibbsmap.feed,
                    metric: spec.gibbsmap.metric as unknown as JsonDict,
                  } as unknown as JsonDict}
                  csv={csv} />
              ) : (
                <CsvAutoPlot
                  // Scaling: the SI columns share the axis; the I column (its
                  // own unit, mol/kg) is read out as text above instead, and
                  // the pH column (≈7–9 would flatten the SI curves) rides a
                  // dashed right-hand axis — SEEN, never silently dropped.
                  // Steam: one property family at a time (mixed magnitudes
                  // flatten each other), renamed to the mass-basis SI labels.
                  csv={plotType === "scaling" ? dropCsvColumn(csv, "I")
                    : (plotType === "txy" || plotType === "yx") ? dropCsvColumn(csv, "liquid_stable")
                    : plotType === "steam" ? shapeSteamCsv(csv, steamMode, steamProp) : csv}
                  filename={EXPLORE_OUTPUT}
                  referenceLines={plotType === "scaling" ? SI_REFERENCE : undefined}
                  secondaryColumn={plotType === "scaling" ? "pH" : undefined}
                  //  ONE PICTURE, ONE FRONT DOOR.  `yx` IS the equilibrium
                  //  curve, so it offers that representation and no switch at
                  //  all; `txy` keeps the two temperature readings of the same
                  //  run and no longer carries `x-y`, which used to be the
                  //  only way to reach the diagram now on the strip.
                  defaultTxyMode={plotType === "yx" ? "x-y" : "T-x-y"}
                  txyModes={plotType === "yx" ? ["x-y"] : ["T-x-y", "T-x", "T-y"]}
                  txyPartner={(plotType === "txy" || plotType === "yx") ? (vlePair?.[1] ?? selected[1]) : undefined}
                  txyP={(plotType === "txy" || plotType === "yx") ? fixedP : undefined}
                  ternaryLabels={selected.length === 3
                    ? [selected[0]!, selected[1]!, selected[2]!] : undefined} />
              )}
              {/* keep the last plot visible, dimmed, while the next recompute runs */}
              {busy && (
                <Box style={{ position: "absolute", inset: 0, display: "flex",
                  alignItems: "center", justifyContent: "center",
                  background: "light-dark(rgba(255,255,255,0.45), rgba(0,0,0,0.45))" }}>
                  <Group gap={8}><Loader size="sm" /><Text size="sm" c="dimmed">recomputing…</Text></Group>
                </Box>
              )}
            </Box>
          ) : busy ? (
            <Box style={{ flex: 1, minHeight: 200, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Group gap={8}><Loader size="sm" /><Text size="sm" c="dimmed">computing — {subtitle}</Text></Group>
            </Box>
          ) : (
            <Box style={{ flex: 1, minHeight: 200, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Text size="sm" c="dimmed" ta="center" maw={460}>{subtitle}</Text>
            </Box>
          )}

          {/* (v) per-curve method chips (colour === trace colour) + the spread */}
          {compareInfo && csv && (() => {
            // Unit-tag the spread in the SAME display unit as the plotted axis.
            // absMax is a DIFFERENCE in canonical SI: conv(x)−conv(0) converts
            // a delta correctly for any affine unit map (Pa→bar, K→°C, …).
            const ax = axisDisplay(compareInfo.property, prefs);
            const dAbs = ax.conv(compareInfo.spread.absMax) - ax.conv(0);
            const unitTag = ax.unit && ax.unit !== "—" ? ` ${ax.unit}` : "";
            return (
              <Group gap={8} align="center" wrap="wrap">
                {compareInfo.models.map((m, i) => (
                  <Badge key={m} size="sm" variant="light" tt="none"
                    styles={{ root: {
                      color: PLOT_COLORS.series[i % PLOT_COLORS.series.length],
                      borderColor: PLOT_COLORS.series[i % PLOT_COLORS.series.length],
                      border: "1px solid",
                    } }}>
                    {m}
                  </Badge>
                ))}
                <Text size="xs" c="dimmed">
                  spread: max Δ {dAbs.toPrecision(3)}{unitTag} ({compareInfo.spread.relMaxPct.toFixed(1)}%)
                </Text>
              </Group>
            );
          })()}
        </Stack>
        </Box>

        {/* THE HONESTY FOOTER — chrome home #3.  The run-level honesty (which γ
            pairs resolved / op advisories / the ideal-mixing lie / the
            heteroazeotrope / validity readouts) + the "Author this exploration"
            hand-off live BELOW the plot in a collapsible strip, so they STAY
            VISIBLE (numerical-honesty credo) but never push the plot's top
            origin down.  A `⚠ N` pill folds it; a new alert re-expands it. */}
        {(() => {
          const alerts: React.ReactNode[] = [];
          if (showGamma && activityChoice.note) alerts.push(
            <Alert key="gammaMoved" color="blue" variant="light" title="The γ model was moved for this set"
              data-testid="model-moved"><Text size="xs">{activityChoice.note}  The picker lists each model with the reason it is off.</Text></Alert>);
          if (showTransport && transportChoice.note) alerts.push(
            <Alert key="transportMoved" color="blue" variant="light" title="The correlation was moved for this set"
              data-testid="model-moved-transport"><Text size="xs">{transportChoice.note}</Text></Alert>);
          if (showEos && eosChoice.note) alerts.push(
            <Alert key="eosMoved" color="blue" variant="light" title="The equation of state was moved for this set"
              data-testid="model-moved-eos"><Text size="xs">{eosChoice.note}</Text></Alert>);
          if (err && /^choupoProps did not finish/.test(err)) alerts.push(
            <EngineRefusal key="err" advice={refusalAdvice(err, { activity, eos, comps: selected }, applyCtx)}
              onTryActivity={(m) => setActivity(m)} onTryEos={(m) => setEos(m)} />);
          else if (err) alerts.push(<Alert key="err" color="red" variant="light">{err}</Alert>);
          if (activeReason) alerts.push(<Alert key="reason" color="yellow" variant="light" title="Cannot plot">{activeReason}</Alert>);
          //  Its OWN cell, never folded into "Solver advisory": this one says
          //  the question was altered before any solver ran.
          if (linkRefused.length > 0) alerts.push(
            <Alert key="link" color="orange" variant="light"
              title="This link asked for components the catalogue does not have">
              <Text size="xs">
                Not in the SET: {linkRefused.join(", ")}.  Names resolve EXACTLY
                (the engine looks for <code>&lt;name&gt;.dat</code>); a case-local
                component cannot be reached from a link, because it lives in a case.
              </Text>
            </Alert>);
          if (opAdvisories.length > 0) alerts.push(
            <Alert key="adv" color="yellow" variant="light"
              // The Bjerrum sweep lifts MORE than advisories: which K(T) route
              // each equilibrium took over the 0–100 °C range, the activity
              // model's own trust band, the scale the imposed pH is READ on,
              // the Henry pin.  Calling all of that "Solver advisory" would
              // under-title the honest half and over-title the routine half.
              title={plotType === "bjerrum"
                ? "What the engine announced (each line once — the sweep prints it per point)"
                : "Solver advisory"}>
              {opAdvisories.map((a) => (<Text key={a} size="xs">{a}</Text>))}
            </Alert>);
          if (plotType === "bjerrum" && bjRun) {
            //  THE MEASUREMENT BESIDE THE CLAIM — or its absence, said plainly.
            //  The engine DOES compute the imposed-pH charge residual
            //  (SpeciationSolver::solve, `out.chargeResidual`) and prints it at
            //  verbosity >= 2, but `Speciate::run` copies only I / aw / pH into
            //  the operation diagnostics — so it reaches neither the CSV nor
            //  the result JSON, and this lens reads it off the log.  When the
            //  read is partial the curve is NOT drawn: a titrant curve covering
            //  some of the points would be a worse claim than none.
            const measured = bjRun.points > 0 && bjRun.charged === bjRun.points;
            //  Nothing answered => nothing to say about the titrant; the error
            //  banner and the refusal alert below carry that run on their own.
            if (bjRun.points > 0) alerts.push(measured
              ? (
                <Alert key="titrant" color="blue" variant="light"
                  title="The implicit titrant, measured">
                  <Text size="xs">
                    Every one of the {bjRun.points} answered points carries the engine's
                    own charge balance on the answer, Σz·m / Σ|z|·m — the dashed curve on
                    the right axis.  It is not zero because nothing forced it to be:
                    with the pH imposed, H⁺ is known and its mole balance is dropped,
                    so the net charge is whatever the analysis carries.  That charge is
                    the strong acid or base the diagram assumes and no total declares.
                    Read off the LOG, not the result: the solver computes this number
                    and prints it, but the <Code>speciate</Code> op publishes only I,
                    a_w and pH as diagnostics — the residual reaches no machine-readable
                    surface (an engine gap, not a view choice).
                  </Text>
                </Alert>
              )
              : (
                <Alert key="titrant" color="orange" variant="light"
                  title="The implicit titrant is stated, NOT measured here">
                  <Text size="xs">
                    The engine's charge balance on the answer was read for {bjRun.charged} of
                    the {bjRun.points} answered points, so the titrant curve is not drawn — a
                    curve over some of the points would claim more than was read.  The
                    number exists (<Code>SpeciationSolver</Code> computes Σz·m / Σ|z|·m and
                    prints it beside every imposed-pH answer) but the <Code>speciate</Code> op
                    publishes only I, a_w and pH as diagnostics, so this view has nothing to
                    read but the log.  Nothing here recomputes it from the species list.
                  </Text>
                </Alert>
              ));
            //  A REFUSED BAND IS A STATED GAP, never a quietly shortened curve.
            //  A point the model cannot answer is fatal for its whole block, so
            //  the diagram loses that band — and the reader is told how many
            //  points, from where, in the engine's own sentence.
            if (bjRun.points < bjRun.total) alerts.push(
              <Alert key="bjgap" color="yellow" variant="light"
                title={`The model refused ${bjRun.total - bjRun.points} of ${bjRun.total} points — the diagram stops where it does`}>
                <Text size="xs">
                  {bjRun.refusals.length > 0
                    ? <>The first refusal was at pH {bjRun.refusals[0]!.pH}: “{bjRun.refusals[0]!.message}”.  </>
                    : <>The run returned no species table for those points and named no reason.  </>}
                  This is usually the model meeting its own limit rather than a
                  fault: an imposed pH far from neutrality asks for a mole of
                  strong acid or base per kilogram, the ionic strength leaves the
                  activity model’s band, and at 100 °C, where K<sub>w</sub> is
                  10<sup>−12.24</sup>, pH 14 is not a solution at all.  Narrow the
                  pH range, or move the temperature back toward 25 °C.
                </Text>
              </Alert>);
          }
          if (idealLieWarning) alerts.push(
            <Alert key="ideal" color="orange" variant="light" title="Assuming ideal mixing — not the real system">
              <Text size="xs">{idealLieWarning}</Text>
            </Alert>);
          if (pxyGap) alerts.push(
            <Alert key="pxygap" color="orange" variant="light" title="No bubble pressure at some compositions">
              <Text size="xs">{pxyGap}</Text>
            </Alert>);
          if (lleInTxy) alerts.push(
            <Alert key="lle" color="orange" variant="light" title="Heteroazeotrope — flat three-phase line">
              <Text size="xs">{lleInTxy}</Text>
            </Alert>);
          if (plotType === "gibbsmap") {
            // The undergrad's #1 confusion, answered BEFORE the map: Gibbs
            // needs no reaction -- it redistributes the ATOMS you fed.  The
            // live element balance makes that concrete.
            const bal: { [el: string]: number } = {};
            for (const c of selected) {
              const atoms = parseFormulaAtoms(metaByName(c, catalogue)?.formula ?? "");
              const f = gmFeed[c] ?? 1;
              for (const [el, k] of Object.entries(atoms)) bal[el] = (bal[el] ?? 0) + k * f;
            }
            const balStr = Object.entries(bal).map(([el, n]) => `${el}: ${n.toPrecision(3)}`).join(" · ");
            const unparsed = selected.filter((c) => Object.keys(parseFormulaAtoms(metaByName(c, catalogue)?.formula ?? "")).length === 0);
            alerts.push(
              <Alert key="gm-explain" color="blue" variant="light"
                title="A Gibbs map needs no reaction — it redistributes atoms">
                <Text size="xs">
                  Equilibrium finds the composition of minimum Gibbs energy given the
                  atoms fed; no reaction is written.  Fed atoms (mol): <b>{balStr || "—"}</b>.
                  Each map cell holds those totals fixed and solves for the composition
                  that minimizes G at that (T, P); click any cell for its full answer.
                </Text>
                {unparsed.length > 0 && (
                  <Text size="xs" c="orange" mt={4}>
                    Formula not parseable for: {unparsed.join(", ")} — the atom matrix
                    will be wrong.  Pick species with plain formulas (e.g. N2, H2, NH3).
                  </Text>
                )}
              </Alert>);
          }
          const notes: React.ReactNode[] = [];
          if (pairNote) notes.push(<Text key="pair" size="xs" c="dimmed">{pairNote}</Text>);
          {/*  SAY WHAT HAPPENED, which is not what this line used to say.
               "curve not shown" described an engine that answered the rest and
               drew what it could; since the REFUSED-CALCULATIONS posture, a run
               whose question is refused fails AS A WHOLE, and asking `Psat` of
               a nonvolatile refused the whole scan -- so the sentence sat under
               a red banner and an empty plot, describing behaviour the engine
               no longer had.  The run does not ask any more (scanProperties.ts)
               and the note says exactly that. */}
          //  The delta lens's SOURCES AND LIMITS (C128 slice 1): what the
          //  number is derived from, what the `published` column is, and the
          //  measured state of the Hansen split -- read by the engine,
          //  absent from every shipped record.
          if (plotType === "solubility") notes.push(
            <Text key="delta" size="xs" c="dimmed">
              delta = sqrt((dH_vap(T) − RT)/V_m), MPa^0.5 — DERIVED per component from the record's
              HvapTb, Tc and Vliq (Watson for dH_vap at T), never stored.  `published` is an
              independently reported value carried as an ANCHOR: it checks the derivation and is never
              an input to it; an empty cell means nothing checks that row.
            </Text>,
            <Text key="hansen" size="xs" c="dimmed">
              Hansen's three-parameter split (dD, dP, dH) is what tells a polar liquid from a
              hydrogen-bonding one of the same cohesive energy.  The engine READS it from a
              `hansen {"{"} dD; dP; dH; {"}"}` block on the component record and draws the Teas
              coordinates with a sum-rule check, but no record in the shipped catalogue carries the
              block yet: the split is unavailable for want of license-clean data, not of code, and
              none is invented.
            </Text>);
          if (skipped.length > 0) notes.push(
            <Text key="skip" size="xs" c="dimmed">
              No vapor pressure in the record, so no curve was asked for: {skipped.join(", ")}
            </Text>);
          if (iEnds) notes.push(
            <Text key="i" size="xs" c="dimmed">
              ionic strength I = {iEnds.first.toPrecision(3)} → {iEnds.last.toPrecision(3)} mol/kg
              across the scan — {scalingActivity === "pitzer"
                ? "Pitzer-HMW activity is quantitative to I ≈ 6 mol/kg (brine-grade)"
                : "Davies activity is quantitative to I ≈ 0.5 mol/kg (γ± within 10 % for a typical 1-1 or 2-1 salt)"}
            </Text>);
          const nFlags = alerts.length;
          return (
            <Box style={{ flexShrink: 0, padding: "4px 12px 8px",
              borderTop: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))" }}>
              <Group gap="xs" wrap="nowrap" align="center">
                <Button variant="subtle" size="compact-xs" color="gray"
                  onClick={() => setFooterOpen((o) => !o)}
                  leftSection={nFlags > 0
                    ? <Badge size="xs" circle color="orange" variant="filled">{nFlags}</Badge>
                    : undefined}>
                  {footerOpen ? "Hide details" : nFlags > 0 ? "Honesty & details" : "Details"}
                </Button>
                {/*  Not for the envelope lens: it builds its own case inside
                     EnvelopeLens, and `spec` here would hand over a property
                     scan nobody asked for (the phase-split and evidence
                     lenses carry the same defect, recorded, not changed here). */}
                {plotType !== "envelope" && (
                <Button variant="subtle" size="compact-xs" onClick={() => setSnippetOpen((o) => !o)}>
                  {snippetOpen ? "Hide propsDict" : "Author → copy propsDict"}
                </Button>)}
                {!footerOpen && nFlags === 0 && isVle && (
                  <Text size="xs" c="dimmed" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    NRTL/Wilson pairs auto-resolve by name; absent → ideal (no azeotrope).
                  </Text>
                )}
              </Group>
              {/*  THE FOOTER MUST NEVER PUSH THE PLOT DOWN (gui-credo §3), and
                   until 2026-09-21 it could: the box has `flexShrink: 0` and
                   carried whatever the engine said, so the Bjerrum lens -- one
                   advisory per pH point, forced OPEN because it is a standing
                   statement -- left the diagram a 10-px sliver under the
                   toolbar.  The repetition itself is fixed upstream
                   (collapseChargeAdvisories); this is the STRUCTURAL guard, so
                   the next verbose lens costs the plot a scrollbar and not its
                   height.  A share of the column, not a pixel count, so it
                   scales with the window. */}
              <Collapse in={footerOpen}>
                <Stack gap={6} mt={6}
                  style={{ maxHeight: "35vh", overflowY: "auto", overflowX: "hidden" }}>
                  {alerts}
                  {notes}
                  {isVle && <Text size="xs" c="dimmed">NRTL/Wilson pairs auto-resolve by name; absent → ideal (no azeotrope).</Text>}
                </Stack>
              </Collapse>
              <Collapse in={snippetOpen && plotType !== "envelope"}>
                <Stack gap={4} mt={6}>
                  <Text size="xs" c="dimmed">
                    Create or open a case, then put this block in <code>system/propsDict</code> under
                    <code> operations ( … )</code>; keep <code>constant/thermoPhysPropDict</code> in sync with the
                    components/models above, and <code>runCase</code>.
                  </Text>
                  <Group gap="xs">
                    <CopyButton value={snippet}>
                      {({ copied, copy }) => (
                        <Button size="xs" variant={copied ? "filled" : "light"} color="accent" onClick={copy}>
                          {copied ? "Copied ✓" : "Copy propsDict"}
                        </Button>
                      )}
                    </CopyButton>
                  </Group>
                  <Code block style={{ fontSize: 11, maxHeight: 200, overflow: "auto" }}>{snippet}</Code>
                </Stack>
              </Collapse>
            </Box>
          );
        })()}
      </Box>
    </Box>
  );
}

/** The compound browser rail (SET region) — shared by the empty state and the
 *  live view.  Since 2026-08-18 it is a PANEL CONTRACT panel like every other
 *  rail (ui/panelContract.tsx): the box geometry, the fold, the draggable width
 *  and the `[` shortcut are the contract's, and what is left here is the rail's
 *  own CONTENT — the SET header and the compound browser under it.
 *
 *  This rail is where the contract's drag came from; the only thing that
 *  changed for it is that the splitter is no longer clipped to 3 px of its 6
 *  (see rule 1 in the contract's header) and the collapse chevron's tooltip is
 *  now derived from the same field that binds the key. */
function LeftRail({
  selected, onAdd, onRemove, vleContext = false, caseComponents, onEstimate, onInspect, onPredicted, rail, unlockLine,
  title = "SET", setFirst = true,
}: {
  selected: string[];
  onAdd: (n: string) => void;
  onRemove: (n: string) => void;
  vleContext?: boolean;
  caseComponents: ComponentMeta[];
  onEstimate: (name: string) => void;
  onInspect: (name: string) => void;
  onPredicted: (name: string) => Promise<void>;
  rail: PanelHandle;
  unlockLine?: ReactNode;
  /** The rail's heading: `SET` on the surfaces (its subject is the set being
   *  plotted), `CATALOGUE` on the catalogue view (its subject is the tree). */
  title?: string;
  /** Draw the set above the catalogue (the surfaces) or the catalogue first
   *  (the catalogue view).  See CompoundBrowser's prop doc. */
  setFirst?: boolean;
}) {
  const collapsed = rail.collapsed;
  // Animate WIDTH (not translateX — a transform would slide the rail OVER the
  // plot and the plot would jump at the end); reduced-motion → instant.  Fire
  // a window resize on transitionend (Plotly's useResizeHandler listens for it)
  // so the figure re-fits the new width once the fold settles.  A one-shot rAF
  // covers the reduced-motion case where no transition event fires.
  const reduce = useReducedMotion();
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!reduce) return;   // animated path resizes on transitionend instead
    const id = window.requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    return () => window.cancelAnimationFrame(id);
  }, [collapsed, reduce]);
  const box = panelBoxProps(rail, !!reduce);
  return (
    <Box
      onTransitionEnd={(e) => { if (e.propertyName === "width") window.dispatchEvent(new Event("resize")); }}
      data-panel={box["data-panel"]}
      style={{
        ...box.style,
        padding: collapsed ? 0 : 12,
        position: "relative",
        transition: reduce ? "none" : "width 180ms ease, padding 180ms ease",
        borderRight: collapsed
          ? "none"
          : "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))",
      }}>
      <Group justify="space-between" align="center" mb={6} wrap="nowrap" gap={4}>
        {/*  The header used to say SET while the set itself was rendered at the
             BOTTOM of the browser, with ~20 catalogue nodes in between: the
             word at the top and its subject out of sight.  The browser now
             draws the set directly beneath this header, so the label finally
             names what is under it. */}
        <Text size="xs" fw={700} c="dimmed" style={{ letterSpacing: 0.5 }}>{title}</Text>
        <PanelCollapseButton panel={rail} />
      </Group>
      <Box style={{ height: "calc(100% - 28px)" }}>
        {/*  `setFirst`: this rail's subject is the SET being plotted, not the
             catalogue.  See CompoundBrowser's prop doc -- the tab is reached
             from the catalogue with the set already chosen, and it used to
             re-present the whole tree with that set at the bottom. */}
        <CompoundBrowser selected={selected} onAdd={onAdd} onRemove={onRemove} vleContext={vleContext} caseComponents={caseComponents} onEstimate={onEstimate} onInspect={onInspect} onPredicted={onPredicted} unlockLine={unlockLine} setFirst={setFirst} />
      </Box>
    </Box>
  );
}

/** Catalogue | Surfaces -- the Explore tab's two views of one set (C116).
 *  The same control in both views, so the way back is where the way in was.
 *  Icons carry the words on a phone, where the toolbar has no room for both. */
function ExploreViewSwitch({ view, onChange }: {
  view: ExploreView;
  onChange: (v: ExploreView) => void;
}) {
  const narrow = useNarrowViewport();
  const item = (v: ExploreView, word: string, icon: React.ReactNode) => ({
    value: v,
    label: narrow
      ? <Tooltip label={word} withArrow><Box aria-label={word} style={{ display: "flex" }}>{icon}</Box></Tooltip>
      : <Group gap={4} wrap="nowrap">{icon}<span>{word}</span></Group>,
  });
  return (
    <SegmentedControl size="xs" value={view} aria-label="Explore view"
      onChange={(v) => onChange(v as ExploreView)} style={{ flexShrink: 0 }}
      data={[
        item("catalogue", "Catalogue", <IconListDetails size={14} />),
        item("surfaces", "Surfaces", <IconChartLine size={14} />),
      ]} />
  );
}

/** The Component Inspector as a right-hand panel over the Explore view: a
 *  DEEPER VIEW of the object the browser row names, never a task of its own.
 *
 *  It refuses honestly.  A name whose record cannot be resolved or parsed gets
 *  a stated refusal naming the component, not an empty shell -- an inspector
 *  that renders blank sections for a record it could not read is claiming the
 *  record is empty, which is a different (and false) statement. */
function InspectorPanel({ record, name, onClose, wide = false }: {
  record: ReturnType<typeof readComponentRecord>;
  name: string | null;
  onClose: () => void;
  /** The CATALOGUE view's form: the record IS the view, so it fills the
   *  column and scrolls, instead of a 460-px panel beside a plot. */
  wide?: boolean;
}) {
  if (!name) return null;
  return (
    <Box style={wide
      ? { flex: 1, minHeight: 0, minWidth: 0, padding: 16, overflow: "auto" }
      : {
      width: "min(460px, 34%)", flexShrink: 0, height: "100%", padding: 12, overflow: "hidden",
      borderLeft: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-4))",
      order: 3,
    }}>
      {record
        ? <ComponentInspector record={record} onClose={onClose} />
        : (
          <Stack gap="xs">
            <Group justify="space-between">
              <Text fw={700} size="sm">{name}</Text>
              <Button size="compact-xs" variant="subtle" onClick={onClose}>close</Button>
            </Group>
            <Text size="xs" c="dimmed">
              No record could be read for <b>{name}</b>.  The compound browser
              lists it, so either the file resolves outside the shared catalogue
              (a case-local component in a case that is not open) or its
              <Code> .dat </Code> does not parse.  Nothing is shown rather than
              an empty inspector: a blank record would read as “this component
              declares nothing”.
            </Text>
          </Stack>
        )}
    </Box>
  );
}

/** An inline toolbar field: a small dimmed label beside a compact control, so
 *  the scan Property / Axis / from / to read on ONE 44px toolbar row instead of
 *  the label-on-top stack the standalone Mantine inputs default to. */
function ToolField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Group gap={4} wrap="nowrap" align="center" style={{ flexShrink: 0 }}>
      <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>{label}</Text>
      {children}
    </Group>
  );
}

/** True inside ToolbarFold's popover: a ToolMenu there draws its control open
 *  rather than as a second, nested popover. */
const ToolbarFoldContext = createContext(false);

/** THE PHONE FOLD of the one toolbar row.  On the desk (`fold` false) the
 *  lens's controls render inline, exactly as before.  On a phone the same
 *  controls -- property, axis, ranges, the (T, P) menu-buttons, the model
 *  pickers, compare -- would lay out ~1000 px wide in a row that may not wrap
 *  (gui-credo, the NO-REBLOAT invariant), so they are moved behind ONE
 *  menu-button and listed in a column inside its popover.  The row keeps the
 *  lens picker, this button, the options and Theory, and fits 390 px; the
 *  plot's top edge does not move.  Measured 2026-10-10 with bin/checkGui:
 *  the controls reached x = 1187 on a 390 px screen. */
function ToolbarFold({ fold, children }: { fold: boolean; children: React.ReactNode }) {
  //  The Selects inside open their OWN dropdowns, portaled out of this one,
  //  and Mantine's click-outside would read a tap on one of their options as
  //  a tap outside -- the fold would shut after every pick.  So the fold
  //  closes on a tap outside its button AND outside every popover dropdown
  //  (the Escape key and the button itself still close it).  Controlled, so
  //  the button toggles it itself: Popover.Target does not, in that mode.
  const [opened, setOpened] = useState(false);
  const targetRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!opened) return;
    const onDown = (e: Event) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (targetRef.current?.contains(t)) return;
      if (t.closest(".mantine-Popover-dropdown")) return;
      setOpened(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [opened]);
  if (!fold) return <>{children}</>;
  //  A lens with no controls of its own gets no empty button.
  if (Children.toArray(children).length === 0) return null;
  return (
    <Popover position="bottom-start" withArrow shadow="md"
      opened={opened} onChange={setOpened} closeOnClickOutside={false}>
      <Popover.Target>
        <Button ref={targetRef} size="xs" variant="default" rightSection={<IconChevronDown size={13} />}
          onClick={() => setOpened((o) => !o)} style={{ flexShrink: 0 }}>
          <Text span size="xs">controls</Text>
        </Button>
      </Popover.Target>
      <Popover.Dropdown style={{ maxWidth: "calc(100vw - 16px)" }}>
        <ToolbarFoldContext.Provider value={true}>
          <Stack gap="xs" style={{ maxHeight: "calc(var(--choupo-vh) * 0.7)", overflowY: "auto" }}>
            {children}
          </Stack>
        </ToolbarFoldContext.Provider>
      </Popover.Dropdown>
    </Popover>
  );
}

/** A curve-moving toolbar control folded into a menu-button: the button SHOWS
 *  its committed value (`P 1 bar`, `γ NRTL`) and opens a fixed-position popover
 *  with the real Select / NumberInput — spatial stability (the control never
 *  wraps or jumps), the value stays SEEN.  The popover is what keeps the one
 *  toolbar row from growing into the stacked-rows it replaced. */
function ToolMenu({
  label, value, tip, wide = false, children,
}: {
  label: string;
  value: string;
  tip?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  //  Inside the phone fold the menu-button would be a popover inside a
  //  popover; there the control is drawn OPEN, under its label, instead.
  if (useContext(ToolbarFoldContext)) {
    return (
      <Box>
        <Text size="xs" c="dimmed" mb={2}>{label}</Text>
        {children}
      </Box>
    );
  }
  const btn = (
    <Button size="xs" variant="default" rightSection={<IconChevronDown size={13} />}
      style={{ flexShrink: 0 }}>
      <Text span size="xs" c="dimmed" mr={value ? 4 : 0}>{label}</Text>
      {value && <Text span size="xs" fw={600}>{value}</Text>}
    </Button>
  );
  return (
    <Popover position="bottom-start" withArrow shadow="md" width={wide ? undefined : 220}>
      <Popover.Target>
        {tip ? <Tooltip label={tip} multiline w={280} withArrow openDelay={300}>{btn}</Tooltip> : btn}
      </Popover.Target>
      <Popover.Dropdown>{children}</Popover.Dropdown>
    </Popover>
  );
}

/* The 28 px vertical re-open tab MOVED to `PanelReopenStrip`
 * (ui/panelContract.tsx) on 2026-08-18, unchanged in shape and behaviour: the
 * whole strip is the click target, it carries the `SET · N` scent, and it is
 * tabbable with Enter / Space.  It was one of the two implementations the
 * contract was derived from — the other being MethodsWorkspace's
 * SetupCollapsedStrip — and it is now what every folded panel leaves behind,
 * including the Control Room's rail, whose own strip could not be reached
 * without a mouse. */
