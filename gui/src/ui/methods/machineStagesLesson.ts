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

  THE TASK, in one sentence: split one compressor and two turbines (air and
  steam) into stages
  of equal pressure ratio, read the state the engine prints at each station,
  and see what the split does to the efficiency of the whole machine, to the
  work of each stage and to the work of the compressor when the gas is cooled
  between stages.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is
  a row of machineStagesTable.json (read through machineStagesFacts.ts and
  machineStagesChapterFacts.ts); sums and quotients are page arithmetic.
  Live since 2026-12-21.  Quiz: machineStagesQuiz.ts;
  problems: MachineStagesTool.tsx, rows from machineStagesChapterFacts.ts (slice S2b).
  Steps 6 and 7 are the steam turbine (slice S4, 2026-12-26).
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
export type { LessonStep };

export const MACHINE_OPENING = "A turbine or a compressor is not one blade row. It is a chain of stages, and each stage takes a "
  + "small step of pressure. This chapter splits one machine into more and more stages and follows the "
  + "pressure and temperature of the fluid. A compressor of several stages is less efficient than each of "
  + "its stages. A turbine of several stages is more efficient than each of its stages. Cooling the gas "
  + "between compressor stages lowers the work, and one interstage pressure lowers it most. In a steam "
  + "turbine the steam cools until drops of water appear, and the last stages run on a mixture of vapor "
  + "and drops. Choupo computes the states of the fluid. The blades and the drops of the glass machine are "
  + "a drawing.";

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
    note: "The compressor and the gas turbine carry air, treated as an ideal gas. The steam turbine carries "
      + "water, with the properties of the steam tables. There is one computed run for each number of stages. "
      + "The strip is a sketch of the stages.",
  },
  {
    n: 2,
    title: "The path of the gas on the enthalpy-entropy plane",
    body: "Every station has a specific enthalpy and a specific {@entropy|entropy}, in kilojoules per "
      + "kilogram. The enthalpy of air is measured from the elements, and that of steam from liquid water at "
      + "its freezing point. Joining the stations gives the path of the gas. A "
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
    note: "For a turbine this ratio is called the {@reheat-factor|reheat factor}, and for a compressor the preheat factor. It "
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
  {
    n: 6,
    title: "A steam turbine and its first drops",
    body: "The steam turbine takes hot, dry steam from a boiler and lets it expand to the low pressure of a "
      + "condenser. It is a chain of stages of equal pressure ratio, as before. The steam cools as it "
      + "expands. For each pressure there is one {@saturation|saturation temperature}, the temperature at "
      + "which vapor and liquid water are in equilibrium. When the steam has cooled to it, drops of water "
      + "appear. A mixture of vapor and drops is called wet steam. The {@vapour-quality|quality} x is the "
      + "part of the mass that is still vapor: it is one in dry steam and falls as water condenses. In wet "
      + "steam the temperature follows the pressure, so the thermometers after the first drops read the "
      + "saturation temperature. On the diagram below, the path of the steam crosses the line of dry vapor "
      + "about to condense. The stage where it crosses is fed with dry steam and gives wet steam. Every "
      + "later stage is fed with wet steam. A chain of few stages places the first drops only between two "
      + "distant pressures; with more stages the two pressures come closer. Hotter steam at the inlet moves "
      + "the first drops to a later stage and leaves less water at the outlet.",
    formula: String.raw`x = \frac{m_\mathrm{v}}{m_\mathrm{v} + m_\mathrm{l}}`,
    where: [
      { sym: "x", means: "Quality of the steam: vapor fraction by mass. Water is one substance, so the fraction by moles is the same number.", unit: "-" },
      { sym: "m_\\mathrm{v}, m_\\mathrm{l}", means: "Mass of vapor and mass of liquid water in the same portion of steam.", unit: "kg" },
    ],
    note: "The drops of the glass machine stand where the computed steam is wet, and there are more of them "
      + "where more water has condensed. Their size and number are a drawing.",
  },
  {
    n: 7,
    title: "Why each steam stage gives less work than the one before",
    defines: [
      { id: "reheat-factor", name: "Reheat factor", terms: ["reheat factor"] },
    ],
    body: "All the stages take the same pressure ratio, yet each gives less work than the one before. The "
      + "ideal work of a stage is the volume of the steam times its fall of pressure, summed along the stage. "
      + "Vapor fills almost all the volume, and drops almost none. One mole of dry vapor has a volume close "
      + "to RT/P, so one mole of wet steam has a volume close to xRT/P. The ideal work is then close to the "
      + "logarithm of the pressure ratio times R times the mean of xT along the stage. The logarithm is the "
      + "same in every stage. The temperature falls from stage to stage, and after the first drops x falls "
      + "too, so the work falls. The reheat factor is the sum of the ideal works of the stages over the ideal "
      + "work of one machine between the same two pressures. It is above one. What friction takes from the "
      + "work of a stage stays in the steam as heat. Dry steam then leaves the stage hotter, and wet steam "
      + "leaves it with fewer drops. Either way xT is larger at the next inlet, and the next ideal work is "
      + "larger. When all the stages have the same efficiency, the overall efficiency of the turbine is that "
      + "efficiency times the reheat factor. Only a part of the loss comes back, so the turbine stays below "
      + "the ideal machine.",
    formula: String.raw`\frac{\dot W_{\mathrm{s},k}}{\dot n} \approx R\,\overline{xT}\,\ln r, \qquad R_\mathrm{h} = \frac{\sum_{k=1}^{N}\dot W_{\mathrm{s},k}}{\dot W_\mathrm{s,t}}, \qquad \eta_\mathrm{t} = \eta\,R_\mathrm{h}`,
    where: [
      { sym: "\\dot W_{\\mathrm{s},k}", means: "Ideal (isentropic) work of stage k, from the real inlet state of that stage.", unit: "kW" },
      { sym: "\\dot n", means: "Molar flow of steam.", unit: "kmol/s" },
      { sym: "R", means: "Gas constant. With the work in kW and the flow in kmol/s, both sides of the relation are in J/mol.", unit: "J/(mol K)" },
      { sym: "\\overline{xT}", means: "Mean of the product of quality and temperature between the inlet and the outlet of the stage.", unit: "K" },
      { sym: "r", means: "Pressure ratio of one stage, inlet pressure over outlet pressure.", unit: "-" },
      { sym: "R_\\mathrm{h}", means: "Reheat factor.", unit: "-" },
      { sym: "\\dot W_\\mathrm{s,t}", means: "Work of the single isentropic turbine between the same two pressures.", unit: "kW" },
      { sym: "\\eta", means: "Isentropic efficiency of each stage.", unit: "-" },
      { sym: "\\eta_\\mathrm{t}", means: "Overall efficiency of the turbine.", unit: "-" },
    ],
    note: "The first relation is an estimate that treats the vapor as an ideal gas. The works in the table come "
      + "from the steam tables.",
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
    body: "In the compressor and in the gas turbine the gas is air, treated as an ideal gas with one heat "
      + "capacity law. Only the steam turbine changes phase; its properties come from the steam tables.",
  },
  {
    id: "equilibrium-drops",
    title: "Drops form at the saturation line",
    body: "The computed steam is in equilibrium: the first drops appear exactly at the saturation temperature. "
      + "In a real nozzle the steam expands so fast that it stays dry some way below that temperature, and "
      + "the drops then form almost at once. The real first drops therefore appear at a lower pressure than "
      + "the one shown.",
  },
  {
    id: "no-moisture-loss",
    title: "Drops take no work here",
    body: "Drops move more slowly than the vapor, strike the blades and brake the rotor. A real stage gives "
      + "less work as its steam gets wetter. Here a wet stage keeps the efficiency of a dry one, so the works "
      + "of the wet stages are optimistic. Real turbines also drain the water between stages or reheat the "
      + "steam; here all the water goes through all the stages.",
  },
  {
    id: "no-measured-machine",
    title: "Computed machines, not measured ones",
    body: "The three machines are examples. None of the results is compared with the measurements of a "
      + "real compressor or turbine.",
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
    body: "The compressor and the gas turbine carry 100 kg/s of air, the flow of an industrial gas turbine. The "
      + "steam turbine carries one mole of water per second (18 g/s), so its works are in kilowatts; they grow in "
      + "proportion to the flow. The stage efficiency of "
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
