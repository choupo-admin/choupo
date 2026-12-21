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

export const MACHINE_OPENING = "A gas turbine or a compressor is not one blade row.  It is a chain of stages, each a "
  + "small step of pressure, and the whole machine is the sum of its steps.  The chapter takes the same chain at "
  + "several stage counts, in the compressor and in the turbine, and reads from the engine the pressure and the "
  + "temperature at every station, the shaft work of every stage and the work of the whole.  Three things come out of "
  + "the table.  A compressor stage of a given efficiency makes a machine worse than the stage; a turbine stage makes it "
  + "better.  The work of a compressor falls when the gas is cooled between stages, and it falls most at one interstage "
  + "pressure.  The stages are drawn as a schematic strip: the states are the engine's, the blades are not drawn.";

export const MACHINE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A chain of stages at an equal pressure ratio",
    defines: [
      { id: "stage-pressure-ratio", name: "Pressure ratio of a stage",
        terms: ["pressure ratio of a stage", "stage pressure ratio"] },
    ],
    body: "The pressure ratio of a stage is its outlet pressure over its inlet pressure, and a machine split into stages of "
      + "equal pressure ratio gives every stage the same one: the outlet pressure of a "
      + "stage is the inlet pressure times the overall ratio to the power of the stage's share of the chain.  The strip "
      + "shows the stations the engine printed: the feed, the outlet of every stage and, in the intercooled "
      + "compressor, the outlet of every cooler.  Pressure and temperature at each station are rows of the run.  The "
      + "temperature climbs along a compressor and falls along a turbine, a little at each stage; the knobs choose the "
      + "machine, the number of stages and the intercooling, and the strip redraws from the recorded run.",
    formula: String.raw`P_k = P_\mathrm{in}\left(\frac{P_\mathrm{out}}{P_\mathrm{in}}\right)^{k/N}`,
    where: [
      { sym: "P_k", means: "Pressure at the outlet of stage k of the chain.", unit: "Pa" },
      { sym: "P_\\mathrm{in}, P_\\mathrm{out}", means: "Pressure at the inlet and at the outlet of the whole machine.", unit: "Pa" },
      { sym: "k", means: "Index of the stage, counted from the inlet.", unit: "-" },
      { sym: "N", means: "Number of stages of the chain.", unit: "-" },
    ],
    note: "The runs are recorded for air treated as an ideal gas, one at each stage count of the table.  The strip is "
      + "a schematic of the stages; the blades are not drawn.",
  },
  {
    n: 2,
    title: "The path of the gas on the enthalpy-entropy plane",
    body: "Every station has a specific enthalpy and a specific {@entropy|entropy}, both rows of the run in kilojoules per kilogram "
      + "(the enthalpy datum is the elements').  Joining the stations gives the path of the gas.  A compressor "
      + "stage raises the entropy a little: the line leans to the right as it climbs, and the "
      + "{@entropy-generation|entropy generated} is the engine's own second-law row.  In a turbine the entropy rises along each stage too, while the enthalpy falls.  With more stages the steps are "
      + "smaller and the line follows the curve of constant entropy more closely at each step.",
    note: "A cooler between compressor stages moves the gas down at nearly constant pressure, so the intercooled path "
      + "is a sawtooth.",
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
    body: "The stage efficiency is the isentropic efficiency of one stage: the work of the ideal stage over the work of the "
      + "real one for a compressor, and the real work over the ideal for a turbine; the case declares it and every stage of "
      + "the chain carries the same value.  The overall efficiency of a compressor is the work of one isentropic machine over the same "
      + "overall ratio divided by the work of the chain; for a turbine it is the work of the chain divided by the work of the "
      + "isentropic machine.  Both works are rows of ONE run: the case carries the isentropic machine as a unit of "
      + "its own beside the chain.  Four stages of one efficiency over a ratio of sixteen give a compressor whose "
      + "overall efficiency is lower than the stage's and a turbine whose overall efficiency is higher.  The reason is "
      + "in the work the stage leaves behind as heat: in a compressor the heat of one stage raises the temperature at "
      + "which the next stage compresses, so the next stage needs more work; in a turbine the heat of one stage "
      + "raises the temperature at which the next expands, so the next stage gives more.  The sum of the stage "
      + "isentropic works over the whole machine's own is printed beside: it is above one in both machines and "
      + "grows with the number of stages.",
    formula: String.raw`\eta_\mathrm{c} = \frac{\dot W_\mathrm{s,c}}{\dot W_\mathrm{chain,c}}, \qquad \eta_\mathrm{t} = \frac{\dot W_\mathrm{chain,t}}{\dot W_\mathrm{s,t}}`,
    where: [
      { sym: "\\eta_\\mathrm{c}, \\eta_\\mathrm{t}", means: "Overall efficiency of the compressor and of the turbine.", unit: "-" },
      { sym: "\\dot W_\\mathrm{s,c}, \\dot W_\\mathrm{s,t}", means: "Shaft work of the single isentropic machine over the same overall ratio, compressor and turbine; the case carries it as a unit of its own.", unit: "kW" },
      { sym: "\\dot W_\\mathrm{chain,c}, \\dot W_\\mathrm{chain,t}", means: "Shaft work of the chain of stages, compressor and turbine, in magnitude.", unit: "kW" },
    ],
    note: "The textbook name of this ratio waits for a source read in hand; here it is called what it is, the sum of "
      + "the stage isentropic works over the whole machine's.",
  },
  {
    n: 4,
    title: "Where the work of the compressor goes",
    defines: [
      { id: "intercooling", name: "Intercooling",
        terms: ["intercooling", "intercooled", "intercooler"] },
    ],
    body: "Intercooling is the cooling of the gas between two compressor stages, here back to the feed temperature, "
      + "and it decides where the work goes.  The shaft work of the chain is the sum of the shaft work of the stages, and the table lists each stage's "
      + "share.  Without cooling every stage compresses hotter gas than the one before, so the work per stage grows "
      + "along the chain.  With the gas cooled back to the feed temperature between stages every stage starts from the "
      + "same temperature, the work of every stage is the same, and the total is smaller.  The "
      + "coolers reject heat, so the overall efficiency of the adiabatic comparison is not drawn for the intercooled "
      + "chain.",
    formula: String.raw`\dot W_\mathrm{chain} = \sum_{k=1}^{N} \dot W_k`,
    where: [
      { sym: "\\dot W_\\mathrm{chain}", means: "Shaft work of the whole chain.", unit: "kW" },
      { sym: "\\dot W_k", means: "Shaft work of stage k, a unit row of the run.", unit: "kW" },
    ],
    note: "The total of the chain is the page's sum of the stage rows; the engine's own energy {@residual|residual} of the case "
      + "is shown beside it and is not a second value of the total.",
  },
  {
    n: 5,
    title: "The best pressure between two stages",
    defines: [
      { id: "interstage-pressure", name: "Interstage pressure",
        terms: ["interstage pressure"] },
    ],
    body: "The interstage pressure is the pressure of the gas between two stages, and two compressor stages with the gas "
      + "cooled to the feed temperature between them have it as their one free number.  The recorded sweep runs it from a low value to a high one and prints the work of "
      + "the chain at each.  The work is least where the two stages take the same ratio, which is the geometric mean of "
      + "the inlet and outlet pressures; the table shows the engine's minimum next to that mean.  Either side of it "
      + "one stage works over a larger ratio and the other over a smaller one, and the sum rises.",
    formula: String.raw`P_\mathrm{mid} = \sqrt{P_\mathrm{in}\,P_\mathrm{out}}`,
    where: [
      { sym: "P_\\mathrm{mid}", means: "Interstage pressure at which the two stages take the same pressure ratio.", unit: "Pa" },
      { sym: "P_\\mathrm{in}, P_\\mathrm{out}", means: "Pressure at the inlet and at the outlet of the two-stage machine.", unit: "Pa" },
    ],
    note: "The sweep is on the grid of the table, so the minimum is read to the grid's spacing.",
  },
];

export const MACHINE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "schematic",
    title: "The strip is a schematic",
    body: "The strip draws stations and stages, not blades.  The states are the engine's; the shapes are the page's.",
  },
  {
    id: "ideal-gas-air",
    title: "Air as an ideal gas",
    body: "The three cases run air as an ideal gas with one heat capacity law.  Real-gas effects and any change of "
      + "phase are outside the chapter; a steam turbine waits for the engine to price a wet inlet (engine request E1).",
  },
  {
    id: "equal-ratio",
    title: "Equal ratio per stage, equal efficiency",
    body: "Every stage takes the same pressure ratio and has the same isentropic efficiency, by declaration.  A real "
      + "machine has a different ratio and efficiency in each row.",
  },
  {
    id: "machine-size",
    title: "A large machine's efficiency",
    body: "The three cases carry 100 kg/s of air, the flow of an industrial gas turbine, and the stage efficiency "
      + "0.85 is that of a large machine; it is the case's input.  A small machine has a lower one, and the "
      + "engine uses the value the case gives it.",
  },
  {
    id: "no-blade-model",
    title: "No blade model",
    body: "The runs carry no velocity triangles, no tip speed and no surge or choke line.  Why a compressor stage is "
      + "given a smaller pressure step than a turbine stage is an aerodynamic question the chapter does not answer.",
  },
  {
    id: "stage-count-recorded",
    title: "Stage count and efficiency are recorded runs",
    body: "A stage cannot be added by a scalar override, so the stage count is a table of recorded runs.  The "
      + "efficiency sweep is recorded at four stages without intercooling only; at other positions of the knobs the "
      + "efficiency is the base value.",
  },
  {
    id: "chain-total",
    title: "The chain total is the page's sum of the stage rows",
    body: "The engine's energy boundary counts the isentropic reference unit with the chain, so the total of the chain "
      + "is the page's sum of the stage rows (engine request E4).  The engine's residual row is shown beside it.",
  },
  {
    id: "factor-name",
    title: "The name of the ratio",
    body: "The textbook name of the sum of the stage isentropic works over the whole machine's waits for a source read "
      + "in hand.",
  },
];
