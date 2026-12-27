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
  Property Explorer — transient propsDict synthesizer.

  Pure: a spec (the components / models / axis / properties the student picks
  interactively) -> a `CaseFiles` the choupoProps WASM adapter runs, IDENTICAL
  in shape to a hand-authored `propertyScan1D` case.

  This is the ONLY explorer-specific "compute" code, and it computes NOTHING
  physical -- it builds a dict.  Every number the explorer plots comes from the
  engine running this case (the same `propertyScan1D` + `evaluateProperty` an
  authored case uses), rendered by the shared `gui/src/ui/plotting/` kit.  The
  reuse contract: reimplement zero physics in TS; the explorer drives the engine.
  See docs/property-architecture.md and docs/ai/gui-credo.md §3.

  Values are CANONICAL SI (raw scalars) -- the engine reads a raw scalar as SI
  (Pa, K, kmol/s, mole-fraction).  The student-facing UI converts for display;
  the synthesized dict stays SI, which sidesteps unit-suffix representation.
\*---------------------------------------------------------------------------*/

import type { CaseFiles } from "./types.js";
import type { JsonDict } from "../dict/index.js";
import { bjerrumOutput, bjerrumPhGrid } from "./bjerrumSweep.js";
import { mixtureShadowedBodies } from "./catalogue.js";

/** The swept axis: a single engine state variable over a range.
 *  `variable` is an engine keyword: "T", "P", or "x[<componentName>]". */
export interface ExploreAxis {
  variable: string;
  from: number; // canonical SI: K for T, Pa for P, mole-fraction for x[...]
  to: number;
  n: number; // number of grid points
}

export interface ExploreSpec {
  /** Component names (standard catalogue or case-local). */
  components: string[];
  /** Property keywords to plot (e.g. "Psat_ethanol", "gamma_water"). */
  properties: string[];
  /** The swept variable + range. */
  axis: ExploreAxis;
  /** Fixed state: axes NOT varying + the composition (SI / mole-fraction). */
  state: { P?: number; T?: number; composition: { [comp: string]: number } };
  /** Liquid activity model (default ideal). */
  activityModel?: JsonDict;
  /** Equation of state (default idealGas). */
  equationOfState?: JsonDict;
  /** Gibbs equilibrium map (forum 2026-07-02): iso-lines of a metric over
   *  T x P via the gibbsMap engine op.  Species/atoms derived by the caller
   *  (formula-parsed); metric restricted to moleFraction | elementYield. */
  gibbsmap?: {
    elements: string[];
    species: { name: string; atoms: number[] }[];
    feed: { [comp: string]: number };
    Tfrom: number; Tto: number; nT: number;      // K
    Pfrom: number; Pto: number; nP: number;      // Pa
    logP: boolean;
    metric: { type: "moleFraction" | "elementYield"; species?: string;
              product?: string; element?: string };
    deltaT?: number;                              // K (temperatureApproach)
  };
  /** Transport-property model selection → thermoPackage `transport {}` block.
   *  Each present field emits its sub-block; the engine reads it to pick the
   *  correlation (Andrade vs Vogel, …).  A SIBLING of the EOS — transport NEVER
   *  depends on the equation of state (PropertyEvaluator only Z/v/H_R/S_R call
   *  eos(); viscosity/conductivity/diffusivity take just (T,x)). */
  transport?: {
    model?: string;               // gas viscosity (Chung)
    liquidViscosity?: string;     // Andrade | Vogel
    liquidConductivity?: string;  // SatoRiedel | Latini
    thermalConductivity?: string; // gas thermal conductivity (Eucken)
    diffusivity?: string;         // gas diffusivity (Fuller)
  };
  /** Estimate a NEW component by group contribution — the in-Explorer create
   *  flow.  MUTUALLY EXCLUSIVE with the plot specs: synthesizes a one-op
   *  estimateComponent case that writes a reviewable .estimate-DATE.dat the
   *  student DOWNLOADS (guard-rail 6).  `reference` (optional) is SI: Tb,Tc in K,
   *  Pc in Pa, omega dimensionless. */
  estimate?: {
    component: string;
    groups: { group: string; count: number }[];
    estimator?: string;                      // default "Joback"
    reference?: { [key: string]: number };
    /** Polymer estimators (VanKrevelen, Yang2020) read the repeat unit's groups
     *  the same way Joback does, but VanKrevelen's density also needs the
     *  packing factor k (V = k*Vw).  Emitted as `polymer { packing k; }` only
     *  when present — the small-molecule (Joback) path stays byte-identical. */
    polymer?: { packing?: number; state?: string };
  };
  /** Raw .dat bodies for NON-standard components, keyed by relative path
   *  (e.g. "constant/components/myComp.dat") -> verbatim into MEMFS. */
  componentFiles?: { [relPath: string]: string };
  /** Scan semantics, for self-documentation of the synthesized case:
   *  "pure"    = per-component intrinsic curves (composition has NO effect),
   *  "mixture" = a true mixture scalar at the given composition (equimolar by
   *              default).  Undefined for VLE sweeps (composition is the axis). */
  mode?: "pure" | "mixture";
  /** Ternary diagram (overrides the 1D scan when set).  `bubbleT` = boiling-
   *  temperature surface (VLE, works with ideal binaries); `lle` = phase-region
   *  map + tie-lines (needs a VLLE-capable package).  `n` = grid intervals. */
  ternary?: { mode: "bubbleT" | "lle"; n: number; tieStride?: number;
    /** parallel work shard (round-robin over outer grid rows): node i runs iff
     *  i % shard.n === shard.k.  Omitted → the whole grid (one run). */
    shard?: { k: number; n: number } };
  /** Binary LLE: g_mix(x) + common-tangent binodal via a liquid-liquid flash
   *  (needs the same 2-liquid-phase package as the ternary LLE).  `n` = g_mix
   *  composition samples. */
  binaryLle?: { n: number };
  /** A binary VLE (T-x-y) that also runs the per-x liquid-liquid stability probe
   *  (the `liquid_stable` property): forces the 2-liquid-phase package so the LL
   *  flash can fire, and the diagram marks the immiscibility gap instead of
   *  drawing a phantom homogeneous curve through it. */
  vleTwoLiquid?: boolean;
  /** Pure-compound P-T phase diagram (single component).  `solid` adds the
   *  sublimation + fusion lines (triple point, ΔHfus/ΔHsub/ΔVfus); omitted →
   *  liquid-vapour + critical only. */
  phaseDiagram?: {
    grid: number;
    solid?: { tripleT: number; tripleP: number; Hfus: number; Hsub: number; deltaVfus: number };
  };
  /** Psychrometric chart (carrier gas + condensable vapour) via the
   *  psychrometricChart engine op.  Saturation + relative-humidity + adiabatic-
   *  saturation (wet-bulb) curves, for ANY pair at ANY P / T range. */
  psychrometry?: {
    carrier: string; condensable: string;
    P: number; TminC: number; TmaxC: number; gridN: number;
    rh: number[]; wetBulb: number[];
    /** optional ONE state point the ENGINE reads (dew point, wet bulb, h):
     *  dry-bulb T [degC] and relative humidity [%], or the humidity ratio Y
     *  [kg/kg dry gas] a stream carries (the engine's `state { T; Y; }`). */
    state?: { TC: number; RHpct?: number; Y?: number };
  };
  /** Membrane-scaling audit via the scalingScan engine op: speciate a water
   *  analysis at a series of RO/NF recoveries -> SI = log10(IAP/K) per mineral
   *  vs recovery.  `totals` are TOTAL master molalities [mol/kg water].
   *  `pH` is either a NUMBER (given, held across the scan) or the word
   *  "solve" (H+ joins the Newton unknowns; electroneutrality closes the
   *  system and the engine announces the feed charge imbalance) -> emits
   *  `pH <v>;` / `pH solve;`.  `pCO2atm` (optional) opens the system to the
   *  atmosphere -> `atmosphere { pCO2 <v> atm; }` (DIC set by Henry).  `T`
   *  (optional, K) -> `temperature <K>;` (engine default 298.15 K).  The
   *  speciation/mineral/ion catalogue resolves from data/standards/
   *  electrolyte/, which reaches the WASM worker EMBEDDED in the .wasm image
   *  (make/wasm.mk --embed-file) -- the identical mechanism the component
   *  catalogue uses; nothing is bundled here. */
  scaling?: {
    totals: { [ion: string]: number };
    pH: number | "solve";
    pCO2atm?: number;
    T?: number;
    /** Ionic-activity model the scalingScan op uses -> `activityModel <v>;`.
     *  "davies" (extended Debye-Hückel, quantitative to I ≈ 0.5 mol/kg) is the
     *  engine default, so it is OMITTED (undefined -> default path); "pitzer"
     *  (Pitzer-HMW, valid to I ≈ 6 mol/kg in brines) is emitted explicitly.
     *  The SI curves track at low I and FORK past I ≈ 1 — the flagship
     *  differentiator (the engineering recovery decision flips on the model). */
    activityModel?: "davies" | "pitzer";
    from: number; to: number; n: number;
    /** Equilibrium precipitation: when set, the named minerals are driven to
     *  SI = 0 (let supersaturation precipitate) -> `equilibrate { minerals
     *  ( <m> ); }`.  The engine then ADDS SIeq_<m> (clamped at 0), n_<m>
     *  (mol/kg concentrate water) and scale_<m> (mol/kg feed) columns and
     *  prints the non-suppressible EQUILIBRIUM-CEILING banner.  Omitted /
     *  undefined keeps the SI-only propensity path byte-identical. */
    equilibrate?: string[];
    /** Volumetric feed flow [m3/h] -> `feedFlow <v> m3/h;`, which enables the
     *  kgday_<m> scale-rate column.  Only meaningful with `equilibrate`
     *  (the engine REFUSES a bare feedFlow without it); optional even then —
     *  without it the engine still gives mol/kg, kg/day simply absent. */
    feedFlowM3h?: number;
  };
  /** Species distribution vs pH — the Bjerrum plot.  ONE `speciate` op PER pH
   *  point (the engine has no pH-sweep op; `scalingScan` sweeps recovery), each
   *  writing its own CSV, merged back by case/bjerrumSweep.ts.  The pH is
   *  IMPOSED at every point (`pH <v>;`, never `pH solve;`), which is what the
   *  classical distribution diagram is: the charge that closes the balance is
   *  supplied by a strong acid or base nobody declared, and the view says so.
   *  `atmosphere` (optional) opens the system — the pinned family's total then
   *  becomes a solved OUTCOME and `total` is only its initial guess, which the
   *  engine announces.  `T` is canonical SI (K), like every synthesized value;
   *  the partial pressure carries the MANDATORY `atm` basis. */
  bjerrum?: {
    /** The master ion the family is declared through (BJERRUM_FAMILIES). */
    master: string;
    /** That master's total [mol/kg water]. */
    total: number;
    /** An additional declared total [mol/kg water] — in practice the salt's
     *  counter-ion, so the feed can be neutral and the answer's net charge can
     *  cross zero.  Just another `totals {}` entry; omitted when zero. */
    counter?: { species: string; total: number };
    pHfrom: number; pHto: number; n: number;
    T: number;                                   // K
    atmosphere?: { gas: string; pAtm: number };  // gasLiquid catalogue name, atm
    /** GLOBAL index of this block's first point (see bjerrumChunks): the sweep
     *  may be split over several runs so one refusing point cannot take the
     *  whole diagram with it, and the op names + output files stay keyed by the
     *  global index so the blocks reassemble unambiguously.  Absent = 0, which
     *  is the whole-sweep case and the one the "Author this exploration"
     *  hand-off emits. */
    indexFrom?: number;
  };
  /** Steam tables via the steamTables engine op (IAPWS-IF97, R7-97(2012)) —
   *  water ONLY (IF97 is the water formulation).  `saturation` scans the
   *  region-4 line (from/to in K, regions 1/2 evaluated ON the line up to
   *  623.15 K, region 3's two branches above it, to Tc);
   *  `isobar` scans h,s,v,cp vs T at fixed P (Pa) — the engine announces the
   *  Tsat crossing.  All values canonical SI, like every synthesized scalar. */
  steam?: { mode: "saturation" | "isobar"; from: number; to: number; n: number; P?: number };
  /** Hildebrand solubility parameter for every selected component, plus the
   *  pairwise |delta_i - delta_j| table.  `T` in K; the engine defaults to
   *  298.15 and ANNOUNCES the default, because delta falls to zero at Tc and
   *  a table of deltas from unstated temperatures is a table of unrelated
   *  states.  No axis, no sweep: one evaluation per component. */
  solubility?: { T: number };
  /** UNIFAC group decompositions per component — used by the LLE ternary path to
   *  synthesize a predictive VLLE package (no fitted pairs).  A component absent
   *  here is omitted from the groups block → UNIFAC treats it as ideal (γ=1). */
  unifacGroups?: Record<string, { group: string; count: number }[]>;
}

export const EXPLORE_OUTPUT = "explore.csv";

/** Build the transient choupoProps case for one exploration. Never written to
 *  disk -- the explorer is a scratchpad; persisting is an authoring act. */
export function synthesizeExploreCase(spec: ExploreSpec): CaseFiles {
  // Estimate-a-new-component: a self-contained one-op case, mutually exclusive
  // with the plot specs.  estimateComponent reads its groups from the propsDict,
  // so the thermoPackage just needs a placeholder component to load.
  if (spec.estimate) {
    const e = spec.estimate;
    const propsDict: JsonDict = {
      operations: [
        {
          name: "estimate",
          type: "estimateComponent",
          component: e.component,
          model: e.estimator ?? "Joback",
          groups: e.groups.map((g) => ({ group: g.group, count: g.count })),
          ...(e.reference && Object.keys(e.reference).length > 0 ? { reference: { ...e.reference } } : {}),
          // Polymer (VanKrevelen) packing factor: V = k*Vw → ρ = M0/V.
          // Announced in the dict, never hidden (no-silent-crutch credo).
          ...(e.polymer && (e.polymer.packing !== undefined || e.polymer.state !== undefined)
            ? { polymer: {
                ...(e.polymer.packing !== undefined ? { packing: e.polymer.packing } : {}),
                ...(e.polymer.state !== undefined ? { state: e.polymer.state } : {}),
              } }
            : {}),
          output: { proposal: "auto" },
        },
      ],
    };
    const thermoPackage: JsonDict = {
      recordType: "thermophysicalPropertySystem",
      schemaVersion: 1,
      components: ["water"], // placeholder; the estimate reads its groups from the op
      equilibrium: {
        formulation: "gammaPhi",
        liquid: { activityModel: { model: "ideal" }, standardState: "pureLiquid" },
        vapour: { fugacityModel: "idealGas" },
      },
    };
    const controlDict: JsonDict = {
      application: "choupoProps",
      description: "Property Explorer -- estimate a new component (ephemeral)",
      verbosity: 2,
    };
    return { propsDict, thermoPackage, controlDict };
  }

  // Species distribution vs pH: N `speciate` ops, one per grid point.  It gets
  // its own early return because every other lens synthesizes exactly ONE
  // operation and the chain below picks between them — a sweep of N is a
  // different shape, not another link in that chain.  Same dict grammar as
  // tutorials/props/electrolyte/rainwater_air, one op per pH instead of one
  // op per temperature.
  if (spec.bjerrum) {
    const b = spec.bjerrum;
    const base = b.indexFrom ?? 0;
    const propsDict: JsonDict = {
      operations: bjerrumPhGrid(b.pHfrom, b.pHto, b.n).map((pH, k) => ({
        name: `pt${String(base + k).padStart(3, "0")}`,
        type: "speciate",
        // the mol/kg basis is MANDATORY engine-side (a water analysis must
        // declare its basis); under an open atmosphere this entry is an
        // initial guess and the run says so.
        totals: {
          [b.master]: `${b.total} mol/kg`,
          ...(b.counter && b.counter.total > 0
            ? { [b.counter.species]: `${b.counter.total} mol/kg` } : {}),
        },
        // A NUMBER, never the word `solve`: this lens draws the IMPOSED-pH
        // closure on purpose (see the ExploreWorkspace caption and the axis).
        pH,
        ...(b.atmosphere
          ? { atmosphere: { [b.atmosphere.gas]: `${b.atmosphere.pAtm} atm` } }
          : {}),
        temperature: b.T,                       // raw scalar = canonical SI (K)
        output: { file: bjerrumOutput(base + k) },
      })),
    };
    const thermoPackage: JsonDict = {
      // The speciation stack reads the aqueous surface as physics; the
      // activity model is declared here, exactly as the corpus cases do.
      recordType: "thermophysicalPropertySystem",
      schemaVersion: 1,
      components: [...spec.components],
      aqueousProperties: {
        solvent: "water",
        activityCoefficients: { model: "Davies", referenceBasis: "aqueousMolality" },
      },
    };
    const controlDict: JsonDict = {
      application: "choupoProps",
      // verbosity 2 is LOAD-BEARING here, not a default carried along: the
      // charge residual under an imposed pH and the K(T)-route announcements
      // are printed at >= 2 and reach no other surface.
      description: "Property Explorer -- species distribution vs pH (ephemeral)",
      verbosity: 2,
    };
    const files: CaseFiles = { propsDict, thermoPackage, controlDict };
    //  Mixture-shadowed selections (air) ship their component body so the
    //  engine loads the COMPONENT, not the expansion; explicit case files
    //  still win the spread.
    const extraBj = {
      ...mixtureShadowedBodies(spec.components),
      ...(spec.componentFiles ?? {}),
    };
    if (Object.keys(extraBj).length > 0) files.extraFiles = extraBj;
    return files;
  }

  const state: JsonDict = { composition: { ...spec.state.composition } };
  if (spec.state.P !== undefined) state.P = spec.state.P;
  if (spec.state.T !== undefined) state.T = spec.state.T;
  // The Explorer draws a liquid's transport as a curve over temperature at one
  // pressure, through its boiling point: that is the SATURATED liquid's curve,
  // and the engine is told so (a liquid key at a vapour state is refused).
  if (spec.properties.some((p) => p === "viscosity_liquid" || p === "thermal_conductivity_liquid"))
    state.liquidAt = "saturation";

  // Ternary: the grid IS the composition, so state carries only T/P.
  const ternaryState: JsonDict = {};
  if (spec.state.P !== undefined) ternaryState.P = spec.state.P;
  if (spec.state.T !== undefined) ternaryState.T = spec.state.T;

  const ternaryOp: JsonDict | null = spec.ternary
    ? {
        name: "explore",
        type: "propertyScanTernary",
        mode: spec.ternary.mode,            // bubbleT | lle
        state: ternaryState,
        grid: { n: spec.ternary.n },
        ...(spec.ternary.tieStride !== undefined ? { tieStride: spec.ternary.tieStride } : {}),
        ...(spec.ternary.shard ? { shard: { k: spec.ternary.shard.k, n: spec.ternary.shard.n } } : {}),
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  const binaryOp: JsonDict | null = spec.binaryLle
    ? {
        name: "explore",
        type: "propertyScanBinary",
        state: ternaryState,                 // T, P only (composition IS the sweep)
        grid: { n: spec.binaryLle.n },
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  const phaseOp: JsonDict | null = spec.phaseDiagram
    ? {
        name: "explore",
        type: "purePhaseDiagram",
        grid: { n: spec.phaseDiagram.grid },
        ...(spec.phaseDiagram.solid ? { solid: { ...spec.phaseDiagram.solid } } : {}),
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  const psychroOp: JsonDict | null = spec.psychrometry
    ? {
        name: "explore",
        type: "psychrometricChart",
        carrier: spec.psychrometry.carrier,
        condensable: spec.psychrometry.condensable,
        P: spec.psychrometry.P,
        TminC: spec.psychrometry.TminC,
        TmaxC: spec.psychrometry.TmaxC,
        grid: { n: spec.psychrometry.gridN },
        relativeHumidity: [...spec.psychrometry.rh],
        wetBulb: [...spec.psychrometry.wetBulb],
        ...(spec.psychrometry.state
          ? { state: spec.psychrometry.state.Y !== undefined
                ? { T: spec.psychrometry.state.TC, Y: spec.psychrometry.state.Y }
                : { T: spec.psychrometry.state.TC, RH: spec.psychrometry.state.RHpct ?? 50 } } : {}),
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  // Same dict grammar as tutorials/props/electrolyte/scaling_ro_brackish.
  const scalingOp: JsonDict | null = spec.scaling
    ? {
        name: "explore",
        type: "scalingScan",
        // ionic-activity model: emit only `pitzer` (the brine-grade fork);
        // `davies` is the engine default, so omitting keeps the default path.
        ...(spec.scaling.activityModel === "pitzer" ? { activityModel: "pitzer" } : {}),
        // mol/kg suffix: `totals` entries MUST declare their basis (engine units law)
        totals: Object.fromEntries(Object.entries(spec.scaling.totals).map(([ion, m]) => [ion, `${m} mol/kg`])),
        // `pH solve;` (word -> electroneutrality closure) or `pH <v>;` (given)
        pH: spec.scaling.pH,
        // open system: the atm suffix is MANDATORY engine-side (a partial
        // pressure must declare its basis) -> `atmosphere { pCO2 <v> atm; }`
        ...(spec.scaling.pCO2atm !== undefined
          ? { atmosphere: { pCO2: `${spec.scaling.pCO2atm} atm` } } : {}),
        // raw scalar = canonical SI (K), like every other synthesized value
        ...(spec.scaling.T !== undefined ? { temperature: spec.scaling.T } : {}),
        // equilibrium precipitation: name the allowed minerals -> each is driven
        // to SI = 0; omitted entirely keeps the SI-only path byte-identical.
        // Same grammar as tutorials/props/electrolyte/precipitation_ro_brackish.
        ...(spec.scaling.equilibrate && spec.scaling.equilibrate.length > 0
          ? { equilibrate: { minerals: [...spec.scaling.equilibrate] } } : {}),
        // feedFlow enables the kg/day scale-rate column (only legal WITH
        // equilibrate, which the engine enforces); the m3/h basis is mandatory.
        ...(spec.scaling.equilibrate && spec.scaling.equilibrate.length > 0
            && spec.scaling.feedFlowM3h !== undefined
          ? { feedFlow: `${spec.scaling.feedFlowM3h} m3/h` } : {}),
        recovery: { from: spec.scaling.from, to: spec.scaling.to, n: spec.scaling.n },
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  // Same dict grammar as tutorials/props/gibbs/nh3_equilibrium_map.
  const gibbsMapOp: JsonDict | null = spec.gibbsmap
    ? {
        name: "explore",
        type: "gibbsMap",
        elements: [...spec.gibbsmap.elements],
        species: spec.gibbsmap.species.map((sp) => ({ name: sp.name, atoms: [...sp.atoms] })),
        feed: { ...spec.gibbsmap.feed },
        Tgrid: { from: spec.gibbsmap.Tfrom, to: spec.gibbsmap.Tto, n: spec.gibbsmap.nT },
        Pgrid: { from: spec.gibbsmap.Pfrom, to: spec.gibbsmap.Pto, n: spec.gibbsmap.nP,
                 ...(spec.gibbsmap.logP ? { log: "true" } : {}) },
        ...(spec.gibbsmap.deltaT ? { temperatureApproach: spec.gibbsmap.deltaT } : {}),
        metric: { ...spec.gibbsmap.metric },
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  // Same dict grammar as tutorials/props/steam/steam01_if97_verification:
  // exactly ONE mode block (saturation { from to n } | isobar { P from to n }).
  const steamOp: JsonDict | null = spec.steam
    ? {
        name: "explore",
        type: "steamTables",
        ...(spec.steam.mode === "saturation"
          ? { saturation: { from: spec.steam.from, to: spec.steam.to, n: spec.steam.n } }
          : { isobar: { P: spec.steam.P ?? 1.0e5,
                        from: spec.steam.from, to: spec.steam.to, n: spec.steam.n } }),
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  //  Same dict grammar as
  //  tutorials/props/molecular/solubility01_hildebrand_ladder: the op takes
  //  the case's component set as given and needs nothing else but T.  It
  //  writes NO csv -- its result is the diagnostics map (delta_<name>,
  //  dev_<name>, gap_min, gap_max), which the panel reads directly.
  const solubilityOp: JsonDict | null = spec.solubility
    ? {
        name: "explore",
        type: "solubilityParameter",
        T: spec.solubility.T,
        output: { file: EXPLORE_OUTPUT },
      }
    : null;

  const propsDict: JsonDict = {
    operations: [
      phaseOp ?? psychroOp ?? ternaryOp ?? binaryOp ?? scalingOp ?? gibbsMapOp ?? steamOp ?? solubilityOp ?? {
        name: "explore",
        type: "propertyScan1D",
        vary: {
          variable: spec.axis.variable,
          from: spec.axis.from,
          to: spec.axis.to,
          n: spec.axis.n,
        },
        state,
        properties: [...spec.properties],
        output: { file: EXPLORE_OUTPUT },
      },
    ],
  };

  // A two-liquid package's liquid phases share one activity model.  LLE views are
  // PREDICTIVE (UNIFAC, γ from molecular groups, no fitted pairs).  A VLE
  // two-liquid PROBE (the T-x-y stability check) uses the student's CHOSEN model
  // (so its split verdict matches the curve they see); UNIFAC carries its groups.
  const liquidActivity = (): JsonDict => {
    const lleView = spec.binaryLle !== undefined || spec.ternary?.mode === "lle";
    if (lleView || spec.activityModel?.["model"] === "UNIFAC")
      return { model: "UNIFAC" };   // groups inject from the component .dats
    return spec.activityModel ?? { model: "ideal" };
  };
  // Transport model selection — only emitted when a transport property is
  // being scanned.  v2 grammar: models live under their PHASE block.
  const transportBlock = ((): JsonDict | null => {
    const t = spec.transport;
    if (!t) return null;
    const vap: JsonDict = {};
    if (t.model) vap.viscosity = { model: t.model };
    if (t.thermalConductivity) vap.thermalConductivity = { model: t.thermalConductivity };
    if (t.diffusivity) vap.diffusivity = { model: t.diffusivity };
    const liq: JsonDict = {};
    if (t.liquidViscosity) liq.viscosity = { model: t.liquidViscosity };
    if (t.liquidConductivity) liq.thermalConductivity = { model: t.liquidConductivity };
    const b: JsonDict = {};
    if (Object.keys(vap).length) b.vapour = vap;
    if (Object.keys(liq).length) b.liquid = liq;
    return Object.keys(b).length ? b : null;
  })();

  // v2 thermophysicalPropertySystem (the ONE case grammar).  UNIFAC group
  // decompositions are NOT inlined: the builder injects them from each
  // component's own .dat (one home; a component without groups refuses with
  // the remedy).
  const thermoPackage: JsonDict = (spec.ternary?.mode === "lle" || spec.binaryLle || spec.vleTwoLiquid)
    ? {
        recordType: "thermophysicalPropertySystem",
        schemaVersion: 1,
        components: [...spec.components],
        equilibrium: {
          formulation: "gammaGamma",
          liquidPhases: [
            { name: "liquid1", activityModel: liquidActivity() },
            { name: "liquid2", activityModel: liquidActivity() },
          ],
          vapour: { fugacityModel: "idealGas" },
        },
      }
    : spec.scaling
    ? {
        // The speciate family reads the aqueous surface as physics; the op's
        // own activityModel knob (davies | pitzer) selects the engine.
        recordType: "thermophysicalPropertySystem",
        schemaVersion: 1,
        components: [...spec.components],
        aqueousProperties: {
          solvent: "water",
          activityCoefficients: { model: "Davies", referenceBasis: "aqueousMolality" },
        },
      }
    : {
        recordType: "thermophysicalPropertySystem",
        schemaVersion: 1,
        components: [...spec.components],
        equilibrium: {
          formulation: "gammaPhi",
          liquid: {
            activityModel: spec.activityModel ?? { model: "ideal" },
            standardState: "pureLiquid",
          },
          vapour: {
            fugacityModel: String((spec.equationOfState ?? { model: "idealGas" })["model"]),
          },
        },
        ...(transportBlock ? { transport: transportBlock } : {}),
      };

  const modeNote =
    spec.mode === "pure" ? " -- pure-component curves (composition has no effect)"
      : spec.mode === "mixture" ? " -- mixture property at the stated composition"
        : "";
  const controlDict: JsonDict = {
    application: "choupoProps",
    description: `Property Explorer (interactive; ephemeral -- never written to disk)${modeNote}`,
    verbosity: 2,
  };

  const files: CaseFiles = { propsDict, thermoPackage, controlDict };
  //  Mixture-shadowed selections (air) ship their component body so the
  //  engine loads the COMPONENT, not the expansion; explicit case files
  //  still win the spread.
  const extra = {
    ...mixtureShadowedBodies(spec.components),
    ...(spec.componentFiles ?? {}),
  };
  if (Object.keys(extra).length > 0) files.extraFiles = extra;
  return files;
}
