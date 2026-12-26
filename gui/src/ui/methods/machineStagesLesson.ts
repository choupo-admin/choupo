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
  Turbine and compressor, stage by stage, as DATA (tool id `machine-stages`;
  BACKLOG C1004, slice S2a; design docs/design/c1004-turbine-compressor-stages-3d.md,
  decisions R1-R12 of its section 10).

  THE TASK, in one sentence: split one compressor and one turbine into stages
  of equal pressure ratio, read the state the engine prints at each station,
  and see what the split does to the efficiency of the whole machine, to the
  work of each stage and to the work of the compressor when the gas is cooled
  between stages.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is
  a row of machineStagesTable.json (read through machineStagesFacts.ts and
  machineStagesChapterFacts.ts); sums and quotients are page arithmetic.
  Live since 2026-12-21.  Quiz: machineStagesQuiz.ts;
  problems: MachineStagesTool.tsx, rows from machineStagesChapterFacts.ts (slice S2b).
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
export type { LessonStep };

export const MACHINE_OPENING = "A gas turbine or a compressor is not one blade row. It is a chain of stages, and each stage takes a "
  + "small step of pressure. This chapter splits one machine into more and more stages and follows the "
  + "pressure and temperature of the gas. A compressor of several stages is less efficient than each of "
  + "its stages. A turbine of several stages is more efficient than each of its stages. Cooling the gas "
  + "between compressor stages lowers the work, and one interstage pressure lowers it most. Choupo "
  + "computes the states of the gas. The blades of the glass machine are a drawing.";

export const MACHINE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A chain of stages at an equal pressure ratio",
    defines: [
      { id: "stage-pressure-ratio", name: "Pressure ratio of a stage",
        terms: ["pressure ratio of a stage", "stage pressure ratio"] },
    ],
    body: "The pressure ratio of a stage is its outlet pressure over its inlet pressure. Here every stage has "
      + "the same ratio. The outlet pressure of stage k is therefore the inlet pressure times the overall "
      + "ratio raised to the power k/N. The strip shows each station: the feed, the outlet of every stage "
      + "and, in the cooled compressor, the outlet of every cooler. The temperature climbs along a "
      + "compressor and falls along a turbine, a little at each stage. The controls choose the machine, the "
      + "number of stages and the cooling.",
    formula: String.raw`P_k = P_\mathrm{in}\left(\frac{P_\mathrm{out}}{P_\mathrm{in}}\right)^{k/N}`,
    where: [
      { sym: "P_k", means: "Pressure at the outlet of stage k of the chain.", unit: "Pa" },
      { sym: "P_\\mathrm{in}, P_\\mathrm{out}", means: "Pressure at the inlet and at the outlet of the whole machine.", unit: "Pa" },
      { sym: "k", means: "Index of the stage, counted from the inlet.", unit: "-" },
      { sym: "N", means: "Number of stages of the chain.", unit: "-" },
    ],
    note: "The gas is air, treated as an ideal gas. There is one computed run for each number of stages. The "
      + "strip is a sketch of the stages.",
  },
  {
    n: 2,
    title: "The path of the gas on the enthalpy-entropy plane",
    body: "Every station has a specific enthalpy and a specific {@entropy|entropy}, in kilojoules per "
      + "kilogram. Enthalpy is measured from the elements. Joining the stations gives the path of the gas. A "
      + "compressor stage raises the entropy a little, so the line leans to the right as it climbs. That "
      + "rise is the {@entropy-generation|entropy generated}. In a turbine the entropy also rises at each "
      + "stage, while the enthalpy falls. With more stages the steps are smaller.",
    note: "A cooler between compressor stages moves the gas down at nearly constant pressure. The path of a "
      + "cooled compressor is therefore a sawtooth.",
  },
  {
    n: 3,
    title: "The machine against its stage",
    defines: [
      { id: "stage-efficiency", name: "Stage efficiency",
        terms: ["isentropic stage efficiency", "stage isentropic efficiency"] },
      { id: "overall-machine-efficiency", name: "Overall efficiency of a machine",
        terms: ["overall isentropic efficiency", "overall efficiency of a machine", "overall efficiency of a compressor", "overall efficiency of a turbine"] },
    ],
    body: "The stage efficiency is the isentropic efficiency of one stage. For a compressor it is the ideal "
      + "work of the stage over the real work. For a turbine it is the real work over the ideal work. Every "
      + "stage has the same value. The overall efficiency of a machine compares the whole chain with one isentropic "
      + "machine over the same overall pressure ratio. For a compressor it is the work of that machine over "
      + "the work of the chain. For a turbine it is the work of the chain over the work of that machine. "
      + "With four stages over a pressure ratio of sixteen, the compressor is less efficient than its stages and "
      + "the turbine is more efficient. The reason is the heat each stage leaves in the gas. In a compressor "
      + "the next stage compresses hotter gas and needs more work. In a turbine the next stage expands "
      + "hotter gas and gives more work. The sum of the isentropic works of the stages over the isentropic "
      + "work of the whole machine is also shown. It is above one in both machines and grows with the number "
      + "of stages.",
    formula: String.raw`\eta_\mathrm{c} = \frac{\dot W_\mathrm{s,c}}{\dot W_\mathrm{chain,c}}, \qquad \eta_\mathrm{t} = \frac{\dot W_\mathrm{chain,t}}{\dot W_\mathrm{s,t}}`,
    where: [
      { sym: "\\eta_\\mathrm{c}, \\eta_\\mathrm{t}", means: "Overall efficiency of the compressor and of the turbine.", unit: "-" },
      { sym: "\\dot W_\\mathrm{s,c}, \\dot W_\\mathrm{s,t}", means: "Shaft work of the single isentropic machine over the same overall ratio, compressor and turbine; the case carries it as a unit of its own.", unit: "kW" },
      { sym: "\\dot W_\\mathrm{chain,c}, \\dot W_\\mathrm{chain,t}", means: "Shaft work of the chain of stages, compressor and turbine, in magnitude.", unit: "kW" },
    ],
    note: "For a turbine this ratio is called the reheat factor, and for a compressor the preheat factor. It "
      + "is the sum of the isentropic works of the stages over the isentropic work of one machine across the "
      + "same overall pressure ratio.",
  },
  {
    n: 4,
    title: "Where the work of the compressor goes",
    defines: [
      { id: "intercooling", name: "Intercooling",
        terms: ["intercooling", "intercooled", "intercooler"] },
    ],
    body: "Intercooling means cooling the gas between two compressor stages, here back to the feed "
      + "temperature. The shaft work of the chain is the sum of the shaft works of its stages. Without "
      + "cooling, each stage compresses hotter gas than the one before, so the work per stage grows along "
      + "the chain. With cooling back to the feed temperature, every stage starts at the same temperature "
      + "and does the same work, and the total is smaller. The coolers reject heat, so the adiabatic "
      + "efficiency is not defined for the cooled compressor.",
    formula: String.raw`\dot W_\mathrm{chain} = \sum_{k=1}^{N} \dot W_k`,
    where: [
      { sym: "\\dot W_\\mathrm{chain}", means: "Shaft work of the whole chain.", unit: "kW" },
      { sym: "\\dot W_k", means: "Shaft work of stage k.", unit: "kW" },
    ],
    note: "The work of the chain is the sum of the works of its stages, added up on this page. The energy "
      + "balance error of the whole run is shown beside it; it is not a second value of the work.",
  },
  {
    n: 5,
    title: "The best pressure between two stages",
    defines: [
      { id: "interstage-pressure", name: "Interstage pressure",
        terms: ["interstage pressure"] },
    ],
    body: "The interstage pressure is the pressure between two stages. With the gas cooled to the feed "
      + "temperature between them, it is the one free choice of a two-stage compressor. The table shows the "
      + "work of the two stages at several interstage pressures. The work is least where both stages have "
      + "the same pressure ratio. That pressure is the geometric mean of the inlet and outlet pressures. On "
      + "either side, one stage takes a larger ratio and the other a smaller one, and the total work rises.",
    formula: String.raw`P_\mathrm{mid} = \sqrt{P_\mathrm{in}\,P_\mathrm{out}}`,
    where: [
      { sym: "P_\\mathrm{mid}", means: "Interstage pressure at which the two stages take the same pressure ratio.", unit: "Pa" },
      { sym: "P_\\mathrm{in}, P_\\mathrm{out}", means: "Pressure at the inlet and at the outlet of the two-stage machine.", unit: "Pa" },
    ],
    note: "The minimum is found only to the spacing of the pressures computed.",
  },
];

export const MACHINE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "schematic",
    title: "The strip is a schematic",
    body: "The strip draws stations and stages, not blades. Choupo computes the states of the gas; the shapes "
      + "are only a sketch.",
  },
  {
    id: "ideal-gas-air",
    title: "Air as an ideal gas",
    body: "The gas is air, treated as an ideal gas with one heat capacity law. Real-gas effects and changes of "
      + "phase are not treated, so a steam turbine is not shown stage by stage. The Theory Guide works one "
      + "through, with its last stages fed with wet steam: 'A turbine stage fed with wet steam'.",
  },
  {
    id: "equal-ratio",
    title: "Equal ratio per stage, equal efficiency",
    body: "Every stage takes the same pressure ratio and has the same isentropic efficiency, by assumption. In "
      + "a real machine both vary from row to row.",
  },
  {
    id: "machine-size",
    title: "A large machine's efficiency",
    body: "The machines carry 100 kg/s of air, the flow of an industrial gas turbine. The stage efficiency of "
      + "0.85 is typical of a large machine and is an input of the case. A small machine has a lower value.",
  },
  {
    id: "no-blade-model",
    title: "No blade model",
    body: "Blade speeds, velocity triangles and the surge and choke lines are not computed. Why a compressor "
      + "stage takes a smaller pressure step than a turbine stage is a question of aerodynamics that this "
      + "chapter leaves open.",
  },
  {
    id: "stage-count-recorded",
    title: "Stage count and efficiency are computed cases",
    body: "The number of stages changes the flowsheet, so each value has its own computed run. The stage "
      + "efficiency is varied only for four stages without cooling; elsewhere it keeps its base value.",
  },
  {
    id: "chain-total",
    title: "How the total work is obtained",
    body: "The total work of the chain is added up on this page from the stages. The single isentropic "
      + "machine, used for comparison, is left out of that sum.",
  },
];
