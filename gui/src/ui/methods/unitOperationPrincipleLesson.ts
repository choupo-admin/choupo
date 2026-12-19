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
  The chapter "The principle of a unit operation", as DATA (tool id
  `unit-operation-principle`, the entry chapter of the branch "Unit
  operations"; BACKLOG C747, design docs/design/c747-entry-chapters.md P8).

  THE TASK, in one sentence: say what every separation does to a feed and what
  is asked of it, on ONE declared feed taken to three separators: a flash (one
  stage), a shortcut design (many stages, a reflux) and a rigorous column.

  The chapter FOUNDS six concepts: purity, recovery, the separation factor, the
  separating agent, the equilibrium stage and countercurrent contact.  The
  relative volatility keeps its home (the Fenske-Underwood-Gilliland chapter)
  and is linked: it is the separation factor of ONE stage of a vapour-liquid
  separation.  The rate of transfer that a real stage falls short by, the
  equations of the operating line and the hardware are the chapters named in the
  last step.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Three live runs stand under it,
  read by unitOperationPrincipleFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const PRINCIPLE_OPENING = "Every separation takes one stream and returns two or more whose compositions differ from "
  + "it, and every one of them is judged by the same two numbers: how pure the product is and how much of the wanted "
  + "component it carries away.  What changes from one operation to the next is the way the difference is made.  A second "
  + "phase is created by energy or supplied as a separating agent, the two phases leave in equilibrium or short of it, and "
  + "the contact is repeated or not.  The chapter reads these on one feed of benzene and toluene that is taken to three "
  + "separators, so that what differs between the results is the principle and nothing else.";

export const PRINCIPLE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A feed, two products and the two numbers asked of them",
    defines: [
      { id: "purity", name: "Purity", terms: ["purity", "purities"],
        not: ["purity of the water", "water purity"] },
      { id: "recovery", name: "Recovery", terms: ["recovery", "recoveries"],
        not: ["heat recovery", "energy recovery", "solvent recovery", "pressure recovery", "waste heat recovery", "heat-recovery", "recovery of heat", "recovery of energy", "work recovery", "exergy recovery", "recovery boiler", "recovery factor", "recovery toy", "recovery ratio of the membrane", "recovery of the solvent"] },
    ],
    body: "The system of a separation is the whole equipment, with one feed entering and the products leaving; the first "
      + "question is what the products must be.  The purity of a product is the mole fraction of the wanted component in "
      + "that product stream, and it says how clean the product is.  The recovery of a component in a product is the "
      + "ratio of the flow of that component in the product to its flow in the feed, and it says how much of the feed "
      + "reached the product.  Two numbers are needed because one alone can be reached trivially: a tiny cut of the "
      + "best-purified fraction is pure and recovers almost nothing, and the whole feed taken as the product recovers "
      + "everything and is as impure as it started.  The three runs below take the same feed, 100 kmol/h of an equimolar "
      + "mixture of benzene and toluene at one temperature and pressure, and return a vapour or a distillate rich in "
      + "benzene; the table forms the purity and the recovery of each product from the engine's flows and compositions.",
    formula: String.raw`y_{A,P} = \frac{n_{A,P}}{n_P} \qquad \rho_{A,P} = \frac{n_{A,P}}{n_{A,F}}`,
    where: [
      { sym: "y_{A,P}", means: "Purity of component A in product P, a mole fraction.", unit: "-" },
      { sym: "n_{A,P}", means: "Molar flow of component A in product P.", unit: "kmol/h" },
      { sym: "n_P", means: "Total molar flow of product P.", unit: "kmol/h" },
      { sym: "\\rho_{A,P}", means: "Recovery of component A in product P.", unit: "-" },
      { sym: "n_{A,F}", means: "Molar flow of component A in the feed.", unit: "kmol/h" },
    ],
    note: "The purity is a composition the engine prints; the recovery is the page's division of two engine flows "
      + "(the flow of the component in the product by its flow in the feed), marked page.",
  },
  {
    n: 2,
    title: "One stage reaches a separation factor, not a separation",
    defines: [
      { id: "separation-factor", name: "Separation factor",
        terms: ["separation factor", "separation factors"] },
    ],
    body: "The separation factor of two components between two products is the ratio of their mole ratios in the one "
      + "product to their mole ratio in the other, and it measures the separation made, independently of how large a cut "
      + "is taken.  A flash drum, the first of the three separators, brings the feed to a temperature at which it splits "
      + "into a vapour and a liquid in equilibrium: the two products leave the same vessel at the same temperature and "
      + "pressure.  Equilibrium fixes the ratio of the two mole ratios, because the vapour mole fraction is the "
      + "{@k-value|K-value} times the liquid mole fraction for each component; the separation factor of the flash is "
      + "therefore the ratio of the two K-values, the {@relative-volatility|relative volatility}, and no choice of "
      + "temperature changes it much.  The temperature chooses only the cut.  The table forms the separation factor "
      + "from the two products' compositions and from the two K-values the engine prints, and the two agree.  A stage "
      + "of this kind returns a vapour that is richer in benzene than the feed and a liquid that is richer in toluene, "
      + "and neither is pure.",
    formula: String.raw`S_{AB} = \frac{y_A / y_B}{x_A / x_B} \qquad \alpha_{AB} = \frac{K_A}{K_B}`,
    where: [
      { sym: "S_{AB}", means: "Separation factor of components A and B between the two products.", unit: "-" },
      { sym: "y_A, y_B", means: "Mole fractions of A and B in the vapour product.", unit: "-" },
      { sym: "x_A, x_B", means: "Mole fractions of A and B in the liquid product.", unit: "-" },
      { sym: "\\alpha_{AB}", means: "Relative volatility of A to B.", unit: "-" },
      { sym: "K_A, K_B", means: "Equilibrium ratios y/x of A and B.", unit: "-" },
    ],
    note: "The separation factor of the page is formed from the engine's product compositions; the K-values are "
      + "the engine's own, and the identity S = K_A / K_B holds because the two products are in equilibrium.",
  },
  {
    n: 3,
    title: "Energy or a second phase brings the difference about",
    defines: [
      { id: "separating-agent", name: "Separating agent",
        terms: ["separating agent", "separating agents"] },
    ],
    body: "A mixture does not separate by itself: the second phase in which one component is richer has to be made, and "
      + "the means of making it is the separating agent.  The agent is either energy or a material.  With energy as the "
      + "agent, heat added to a liquid makes a vapour, and heat removed from a vapour makes a liquid; distillation and "
      + "the flash are of this kind, and the feed enters as one stream and leaves as two with no other material added.  With "
      + "a material as the agent, a solvent or an adsorbent is added, and the component moves into it; absorption, "
      + "extraction and adsorption are of this kind, and the agent must be regenerated or paid for.  A membrane is a "
      + "barrier: the component crosses it under a difference of pressure, of {@partial-pressure|partial pressure} or of electric potential, "
      + "which is the agent.  The energy balance of the rigorous column shows the energy as the agent: the "
      + "condenser removes one duty, the reboiler adds another, and their sum is the heat that crosses the boundary of the "
      + "whole column.  The table reads the two duties and the boundary heat from the engine.",
    formula: String.raw`Q_{boundary} = Q_{reboiler} + Q_{condenser}`,
    where: [
      { sym: "Q_{boundary}", means: "Heat that crosses the boundary of the column, positive when added.", unit: "kW" },
      { sym: "Q_{reboiler}", means: "Heat added in the reboiler.", unit: "kW" },
      { sym: "Q_{condenser}", means: "Heat added in the condenser, negative because heat is removed.", unit: "kW" },
    ],
    note: "The column's two duties and its boundary heat are the engine's; their sum is the page's, and the engine's "
      + "own energy report holds it to the boundary.",
  },
  {
    n: 4,
    title: "The equilibrium stage and the departure from it",
    defines: [
      { id: "equilibrium-stage", name: "Equilibrium stage",
        terms: ["equilibrium stage", "equilibrium stages", "theoretical stage", "theoretical stages", "ideal stage", "ideal stages"] },
    ],
    body: "An equilibrium stage is a piece of equipment from which the streams leave in equilibrium with one another: the "
      + "same temperature, the same pressure, and compositions related by the K-values, so that the separation factor of "
      + "the stage is the relative volatility.  The flash of the last step is one such stage, and every stage of a column "
      + "is counted the same way: the engine's count of the rigorous column is a count of equilibrium stages, and the "
      + "stage count of the shortcut design is the number of such stages that the specification needs.  A real stage "
      + "reaches equilibrium only in part, because the transfer between the phases takes time; the departure is the "
      + "efficiency of the stage, or, when the rate of transfer is written out, the height of the contact.  The "
      + "equilibrium stage is therefore the unit of design: the number of stages is fixed from the equilibrium alone, and "
      + "the hardware is sized afterwards.  The table sets the relative volatility the shortcut design used, at the "
      + "temperature it reports, beside the separation factor of one flash stage at the feed temperature.",
    note: "The relative volatility changes with the temperature, so the two values of the table belong to two "
      + "temperatures, each printed beside its value; they are not one quantity measured twice.",
    leadsTo: {
      tool: "equilibrium-or-rate-based",
      toolLabel: "Equilibrium or rate-based",
      stepTitle: "Murphree vapour efficiency",
      body: "That chapter sets the equilibrium stage against the rate-based model of the same column and shows where the departure from equilibrium changes the answer.",
    },
  },
  {
    n: 5,
    title: "Stages repeated against a flow",
    defines: [
      { id: "countercurrent-contact", name: "Countercurrent contact",
        terms: ["countercurrent contact", "countercurrent contacting", "countercurrent flow", "countercurrent cascade"],
        not: ["countercurrent heat exchanger", "countercurrent exchanger"] },
    ],
    body: "Countercurrent contact repeats the equilibrium stage with the two phases moving in opposite directions through "
      + "a sequence of stages, so that the vapour leaving each stage rises to a stage whose liquid is richer in the more "
      + "volatile component than the liquid it left, and is enriched again there.  The separation factors multiply from stage to stage.  At total reflux, with no "
      + "product drawn, N stages return a separation factor that is the power N of the relative volatility; the "
      + "minimum number of stages for a specification is therefore the logarithm of the wanted separation factor divided "
      + "by the logarithm of the relative volatility, which is the {@fenske-equation|equation of Fenske}.  A finite reflux needs more stages "
      + "than the minimum, and the shortcut design returns the minimum, the reflux and the number of stages together.  The "
      + "table forms the separation factor of the shortcut's products from the engine's compositions and shows that the "
      + "engine's minimum stage count follows from it and from the relative volatility.  The rigorous column is the same "
      + "cascade solved stage by stage; its separation factor is formed the same way.",
    formula: String.raw`N_{min} = \frac{\ln S_{AB}}{\ln \alpha_{AB}}`,
    where: [
      { sym: "N_{min}", means: "Minimum number of equilibrium stages, at total reflux.", unit: "-" },
      { sym: "S_{AB}", means: "Separation factor of A and B between the two products.", unit: "-" },
      { sym: "\\alpha_{AB}", means: "Relative volatility of A to B, taken as constant.", unit: "-" },
    ],
    note: "The equation holds for a constant relative volatility, which the shortcut design assumes; the page "
      + "forms the logarithm ratio and the engine's N_min is its own computation of the same equation.",
  },
  {
    n: 6,
    title: "Rating and design, and where the subject divides",
    body: "Two questions are asked of a unit operation, and the three runs answer one each.  Rating gives the equipment "
      + "and the operating point and asks what separation results: the flash, with its temperature and pressure given, and "
      + "the rigorous column, with its stages and reflux given, return the products.  Design gives the separation and asks "
      + "what equipment it needs: the shortcut is given the two recoveries and returns the stages and the reflux.  The "
      + "same principle, a feed, a separating agent, an equilibrium stage repeated against a flow and two numbers asked "
      + "of the result, divides into the operations of the table.  Each chapter named there takes one choice further: "
      + "which phase pair, which agent, and what the contact looks like in hardware.",
  },
];

export interface PrincipleVariant { id: string; question: string; answer: string; chapters: readonly import("./registry.js").MethodToolId[]; where: string }

export const PRINCIPLE_VARIANTS: readonly PrincipleVariant[] = [
  { id: "column-system", question: "Energy as the agent, a vapour and a liquid in a column",
    answer: "The column as a system: the feed, two products, the reflux and the two duties, and the balances that hold for every variant of it.",
    chapters: ["column-system"], where: "" },
  { id: "flash", question: "One stage, and how its cut is chosen",
    answer: "The flash as an operating line and a Rachford-Rice equation: the temperature or the vapour fraction chooses the cut.",
    chapters: ["flash-operating-line"], where: "" },
  { id: "shortcut", question: "Stages and reflux from a specification",
    answer: "The shortcut design in closed form: the minimum stages, the minimum reflux and the stage count.",
    chapters: ["fug"], where: "" },
  { id: "contact", question: "A material as the agent, two phases that never mix",
    answer: "Absorption, stripping and extraction on the operating line: the flow of the agent and the stages it needs.",
    chapters: ["phase-contact"], where: "" },
  { id: "adsorption", question: "A solid as the agent",
    answer: "The adsorbent bed, its equilibrium and its operation.",
    chapters: ["adsorption-operation"], where: "" },
  { id: "membrane", question: "A membrane as the agent, a permeation instead of a phase equilibrium",
    answer: "The membrane module: the flux, the recovery and the permeate purity.",
    chapters: ["membrane-separation"], where: "" },
  { id: "rate", question: "A stage that falls short of equilibrium",
    answer: "The rate of transfer, and what it does to the stage count of a column.",
    chapters: ["equilibrium-or-rate-based"], where: "" },
];

export const PRINCIPLE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "ideal-mixture",
    title: "An ideal liquid mixture and an ideal vapour",
    body: "The K-values of the three runs are those of an ideal liquid mixture and an ideal vapour, as the case "
      + "declares them; a mixture with an {@azeotrope|azeotrope} or a pair of liquid phases has a separation factor that changes "
      + "sign or vanishes inside the range, and the shortcut design of the chapter is not valid for it.",
  },
  {
    id: "one-feed",
    title: "One feed, three separators",
    body: "The feed is the declared one of the rigorous column's case.  The flash and the shortcut design are two "
      + "cases of the tutorial set whose feed is overridden by the page to this one, so that the three results are "
      + "comparable; their shipped feeds differ.",
  },
  {
    id: "feed-state",
    title: "A feed that is partly vapour",
    body: "At the chosen temperature the feed is already two-phase, and the three separators receive it that way.  The "
      + "shortcut design reports the feed's own vapour fraction; the energy report of that unit is raised as an alert "
      + "by the engine and is not read by the page.",
  },
  {
    id: "recovery-division",
    title: "The recovery is a division on the page",
    body: "The engine prints flows and compositions; the recovery is the page's division of the flow of a component in "
      + "a product by its flow in the feed, and the separation factor is the page's ratio of mole ratios, both marked "
      + "page.",
  },
  {
    id: "page-arithmetic",
    title: "Logarithms and ratios on the page",
    body: "The minimum stage count formed from the separation factor and the relative volatility is the page's "
      + "arithmetic on the engine's numbers; it tests the engine's own count against the equation, and nothing more.",
  },
];

export const PRINCIPLE_PROBLEM_DATA = {
  recovery: { F: 200, z: 0.30, P1: 55, y1: 0.95 },
  stages: { alpha: 1.8, xD: 0.98, xB: 0.02 },
  stage: { alpha: 2.2, x: 0.40 },
} as const;

export interface PrincipleProblem { n: number; title: string; statement: string }
const Q = PRINCIPLE_PROBLEM_DATA;
export const PRINCIPLE_PROBLEMS: readonly PrincipleProblem[] = [
  {
    n: 1, title: "Purity and recovery of a product",
    statement: `A feed of ${Q.recovery.F} kmol/h holds ${Q.recovery.z * 100} mol % of component A.  A separator returns ${Q.recovery.P1} kmol/h of a product that is ${Q.recovery.y1 * 100} mol % A.  `
      + "Calculate the purity and the recovery of A in that product, the flow and the composition of the other product, and say which of the two numbers a larger cut of the first product would raise and which it would lower.",
  },
  {
    n: 2, title: "Stages for a specification",
    statement: `Two components with a constant relative volatility of ${Q.stages.alpha} are to be separated into a top product of ${Q.stages.xD * 100} mol % of the more volatile one and a bottom product of ${Q.stages.xB * 100} mol % of it.  `
      + "Calculate the separation factor and the minimum number of equilibrium stages, and say why the number of stages of a real column is larger.",
  },
  {
    n: 3, title: "One stage",
    statement: `A liquid of ${Q.stage.x * 100} mol % of the more volatile component is brought to equilibrium with its vapour in one stage, and the relative volatility is ${Q.stage.alpha}.  `
      + "Calculate the vapour composition, and the separation factor of the stage; then calculate the composition of the vapour that leaves a second stage fed with that vapour condensed, and say what repeating the stage does to the separation factor.",
  },
];
