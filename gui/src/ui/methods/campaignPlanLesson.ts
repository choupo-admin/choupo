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
  campaignPlanLesson -- the chapter of the `campaign-plan` EduTool (DEV.md 4c
  C249 c; C535 handbook form, 2026-12-07): how a batch plant is organised, and
  how a continuous machine sits inside a lot regime.

  Every claim about the engine is read from src/postProcessing/BatchPlanPass.H
  and .cpp and from the two cases' postDict; tests/campaignPlan.test.ts holds
  each claim to the line it was read at (CAMPAIGN_SOURCES in campaignPlanMath.ts).
  The prose names files, never line numbers.  The two textbooks are cited by
  title, as the engine's header does.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const CAMPAIGN_PLAN_OPENING = "A batch plant makes its product in lots, one lot being the quantity "
  + "made, tested and released as a unit.  The recipe is a list of stages in order, and the stages that run "
  + "lot by lot together form a train.  Each stage holds a lot for its cycle time \\(t_j\\); the stage with "
  + "the largest cycle per unit sets the limiting cycle time \\(T_\\mathrm{L}\\), the interval at which a lot "
  + "can enter the train.  Lots of one product are made in campaigns of \\(n_\\mathrm{c}\\) lots, separated by "
  + "a clean, and the hours the train needs in a year are the campaigns and cleans added, set against the "
  + "hours the plant is available.  A continuous machine such as a spray dryer fits the lot regime by taking "
  + "a lot from the tank that feeds it.  Several products share the equipment in single-product campaigns, "
  + "and their order changes the year's hours only where a clean depends on the direction of the change.  "
  + "The Gantt chart of an illustrative plant follows, then the same chart drawn from the plans that the "
  + "engine published for an apalutamide and a donepezil tablet plant.";

export const CAMPAIGN_PLAN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Stages and trains",
    body: "A drug-product plant makes a lot, not a flow.  The recipe is an ordered list of stages "
      + "(dissolve, spray-dry, blend, press, coat, pack).  A stage is a batch stage, a vessel that is "
      + "charged, processed, discharged and cleaned, or a semicontinuous stage, a machine that runs through "
      + "the lot.  The stages that run lot by lot together form a train: inside a train a lot passes from "
      + "stage to stage as one discharges into the next.  Two trains are decoupled by a store, for example "
      + "a bin of dried powder that quality control releases, so each has its own hours, cycle time and "
      + "campaigns.  The steady flowsheet of the plant remains the material balance per kilogram of "
      + "product: the flowsheet gives how much each stage handles, and the plan laid over it gives when.",
    note: "In the engine: src/postProcessing/BatchPlanPass.H states the method and BatchPlanPass.cpp "
      + "evaluates it on the converged flowsheet, which it never re-runs.",
  },
  {
    n: 2,
    title: "Lot size and number of lots",
    defines: [
      { id: "production-lot", name: "Lot",
        terms: ["lot size", "lot sizes"] },
    ],
    body: "The lot is the mass of product released as one unit, \\(B\\).  Each batch stage handles a fixed "
      + "mass per kilogram of product, \\(f_j\\), read from the flowsheet, so a lot sends \\(f_jB\\) "
      + "through stage \\(j\\).  The vessel is the volume that this mass occupies at the bulk density, "
      + "filled to the fill fraction.  The plant makes a whole number of lots, so the year's lots are the "
      + "demand divided by the lot, rounded up, and the plant makes slightly more than the demand unless "
      + "\\(Q/B\\) is an integer.  The lot is an equipment choice and a regulatory one: halving it doubles "
      + "the lots.",
    derivation: [
      { step: "The mass through stage j in one lot is the lot's product mass times the stage's factor.",
        eq: String.raw`m_j=f_j\,B` },
      { step: "The volume that mass occupies at the bulk density, and the vessel that holds it filled to the "
          + "fill fraction (size factor \\(S_j\\), in m3 per kg of product).",
        eq: String.raw`V_j=\frac{m_j}{\rho_j\,\varphi_j}=S_j\,B,\qquad S_j=\frac{f_j}{\rho_j\,\varphi_j}` },
      { step: "Whole lots only: the smallest integer that makes at least the demand.",
        eq: String.raw`N=\left\lceil \frac{Q}{B}\right\rceil,\qquad NB\ge Q` },
    ],
    formula: String.raw`N=\left\lceil \frac{Q}{B}\right\rceil,\qquad V_j=\frac{f_j\,B}{\rho_j\,\varphi_j}`,
    where: [
      { sym: "j", means: "index of a stage of the train" },
      { sym: "N", means: "lots made in a year, a whole number" },
      { sym: "Q", means: "product demanded in a year", unit: "kg/yr" },
      { sym: "B", means: "product in one lot, the unit that quality control releases", unit: "kg" },
      { sym: "m_j", means: "mass that passes through stage j in one lot", unit: "kg" },
      { sym: "V_j", means: "volume of the vessel of batch stage j", unit: "m3" },
      { sym: "f_j", means: "kilograms stage j handles per kilogram of product", unit: "kg/kg" },
      { sym: "\\rho_j", means: "bulk density of what the stage holds", unit: "kg/m3" },
      { sym: "\\varphi_j", means: "fill fraction of the vessel" },
      { sym: "S_j", means: "size factor of stage j: vessel volume per kilogram of product in the lot", unit: "m3/kg" },
    ],
    note: "In the engine: the lot is declared as a mass of one stream, B = M_lot r_P / r_lotStream, and "
      + "the ceiling carries a guard of one part in 10^9 (BatchPlanPass.cpp), so that Q/B = 50 gives 50 "
      + "lots, not 51.",
  },
  {
    n: 3,
    title: "Cycle time, limiting cycle time and utilisation",
    defines: [
      { id: "limiting-cycle-time", name: "Limiting cycle time",
        terms: ["limiting cycle time"] },
    ],
    body: "The cycle of a stage is the time one lot occupies one unit of it: charging, processing, "
      + "discharging and cleaning.  Lots enter the train at a common interval, and a stage with "
      + "\\(N_\\mathrm{op}\\) units out of phase can accept a lot every \\(t_j/N_\\mathrm{op}\\) at best, "
      + "so the interval cannot be shorter than the largest of these.  That largest value is the limiting "
      + "cycle time \\(T_\\mathrm{L}\\), and the stage that holds it is the limiting stage.  Utilisation "
      + "is a stage's share of the limit: the limiting stage is at 1 and every other stage waits for it.  "
      + "The Gantt chart outlines the limiting stage.  The method is the single-product batch-plant "
      + "method of Biegler, Grossmann and Westerberg, Systematic Methods of Chemical Process Design "
      + "(Prentice Hall, 1997), and of Seider, Seader, Lewin and Widagdo, Product and Process Design "
      + "Principles (Wiley).",
    derivation: [
      { step: "One unit of stage j is occupied for \\(t_j\\) per lot.  With \\(N_\\mathrm{op}\\) units taking alternate lots, "
          + "a unit receives every \\(N_\\mathrm{op}\\)-th lot, so the stage can accept lots at the interval \\(t_j/N_\\mathrm{op}\\).",
        eq: String.raw`T\ge \frac{t_j}{N_{\mathrm{op},j}}\quad\text{for every stage }j` },
      { step: "The smallest interval that every stage can sustain is the largest of these terms.",
        eq: String.raw`T_{\mathrm{L}}=\max_j\frac{t_j}{N_{\mathrm{op},j}}` },
      { step: "The utilisation of stage j is the interval it needs against the interval of the train.",
        eq: String.raw`u_j=\frac{t_j/N_{\mathrm{op},j}}{T_{\mathrm{L}}}\le 1` },
    ],
    formula: String.raw`t_j=t_{\mathrm{ch},j}+t_{\mathrm{pr},j}+t_{\mathrm{di},j}+t_{\mathrm{cl},j},\qquad T_{\mathrm{L}}=\max_j\frac{t_j}{N_{\mathrm{op},j}},\qquad u_j=\frac{t_j}{N_{\mathrm{op},j}\,T_{\mathrm{L}}}`,
    where: [
      { sym: "t_j", means: "cycle of stage j: the time one lot occupies one unit", unit: "h" },
      { sym: "t_{\\mathrm{ch},j}", means: "charging time of stage j", unit: "h" },
      { sym: "t_{\\mathrm{pr},j}", means: "processing time of stage j (the operating time of a semicontinuous stage)", unit: "h" },
      { sym: "t_{\\mathrm{di},j}", means: "discharging time of stage j", unit: "h" },
      { sym: "t_{\\mathrm{cl},j}", means: "cleaning time between two lots at stage j", unit: "h" },
      { sym: "T_{\\mathrm{L}}", means: "limiting cycle time of the train: the interval at which a lot can enter it", unit: "h" },
      { sym: "T", means: "interval at which lots enter the train", unit: "h" },
      { sym: "N_{\\mathrm{op},j}", means: "units of stage j that run out of phase, taking alternate lots" },
      { sym: "u_j", means: "utilisation of stage j: its share of the limiting cycle" },
    ],
    note: "In the engine: T_L and u_j are evaluated per train in BatchPlanPass.cpp; a later stage takes "
      + "the title of limiting stage only by exceeding the earlier by more than 1e-12 h.",
  },
  {
    n: 4,
    title: "Units in phase and out of phase",
    body: "Two identical units can be used in two ways.  In phase they take the same lot together and each "
      + "handles half of it: the vessels are half the size and the cycle is unchanged, so the effect is on "
      + "size, \\(V_j/N_{\\mathrm{ip},j}\\) per unit.  Out of phase they take alternate lots: the vessels "
      + "keep their size, and a lot can enter the stage every half cycle, so the stage's term in the limit "
      + "is \\(t_j/N_{\\mathrm{op},j}\\).  Units out of phase are the cheapest way to unload a limiting "
      + "stage, and the remedy the engine names first when it refuses a plan.  In the Gantt chart an "
      + "out-of-phase stage has one lane per unit, and its lots alternate between the lanes.",
    formula: String.raw`V_{j,\mathrm{unit}}=\frac{V_j}{N_{\mathrm{ip},j}},\qquad \frac{t_j}{N_{\mathrm{op},j}}`,
    where: [
      { sym: "V_{j,\\mathrm{unit}}", means: "volume of one vessel of stage j", unit: "m3" },
      { sym: "V_j", means: "volume that the lot requires at stage j (all units in phase together)", unit: "m3" },
      { sym: "N_{\\mathrm{ip},j}", means: "units of stage j that take the same lot together, each handling a part of it" },
      { sym: "t_j", means: "cycle of stage j", unit: "h" },
      { sym: "N_{\\mathrm{op},j}", means: "units of stage j that run out of phase" },
    ],
    note: "In the engine: inPhase and outOfPhase are declared per stage in system/postDict; the engine "
      + "installs inPhase x outOfPhase units, and the remedies of a refused plan are listed in "
      + "BatchPlanPass.H.",
  },
  {
    n: 5,
    title: "Campaign span, changeover and occupancy",
    defines: [
      { id: "changeover", name: "Changeover",
        terms: ["changeover", "changeovers"] },
    ],
    body: "Lots of one product are made in campaigns of at most \\(n_\\mathrm{c}\\) lots, and a clean, "
      + "the changeover, separates two campaigns.  A campaign of \\(n\\) lots takes the time for the first "
      + "lot to pass through every stage plus one limiting cycle for each lot after it.  The start "
      + "\\(o_j\\) of stage \\(j\\) in the campaign follows from the transfers: a stage fed by earlier ones "
      + "starts when their discharge starts.  The hours the train needs in the year are the campaigns plus "
      + "their changeovers, and the ratio to the available hours is the occupancy.  For many lots the span "
      + "approaches \\(nT_\\mathrm{L}\\), the textbook simplification; the engine keeps the latency "
      + "\\(\\max_j(o_j+t_j)-T_\\mathrm{L}\\) of the first lot through the train, which matters for a short campaign.  A plan whose hours exceed the available ones is refused, with the "
      + "number and the remedies.",
    derivation: [
      { step: "Lot l of a campaign (l = 1 ... n) enters the train (l-1) limiting cycles after the first, so "
          + "it starts at stage j at \\(o_j + (l-1)\\,T_\\mathrm{L}\\) and leaves it \\(t_j\\) later.",
        eq: String.raw`\text{end of lot }l\text{ at stage }j=o_j+(l-1)\,T_{\mathrm{L}}+t_j` },
      { step: "The campaign ends when the last lot leaves the last stage to finish.",
        eq: String.raw`\mathrm{span}(n)=\max_j\left(o_j+t_j\right)+(n-1)\,T_{\mathrm{L}}` },
      { step: "N lots make \\(c = \\lceil N/n_\\mathrm{c}\\rceil\\) campaigns, of \\(n_\\mathrm{c}\\) lots each except the last, which holds the "
          + "remainder; each ends with a changeover.",
        eq: String.raw`H=\left\lfloor \tfrac{N}{n_{\mathrm{c}}}\right\rfloor\left[\mathrm{span}(n_{\mathrm{c}})+t_{\mathrm{co}}\right]+\left[\mathrm{span}(r)+t_{\mathrm{co}}\right]_{r>0},\quad r=N-n_{\mathrm{c}}\left\lfloor \tfrac{N}{n_{\mathrm{c}}}\right\rfloor` },
    ],
    formula: String.raw`\mathrm{span}(n)=\max_j\left(o_j+t_j\right)+(n-1)\,T_{\mathrm{L}},\qquad H=\sum_{\mathrm{campaigns}}\left[\mathrm{span}(n)+t_{\mathrm{co}}\right],\qquad \omega=\frac{H}{H_{\mathrm{av}}}`,
    where: [
      { sym: "\\mathrm{span}(n)", means: "time to make n lots in one campaign, from the first charge to the last discharge", unit: "h" },
      { sym: "n", means: "lots in the campaign" },
      { sym: "n_{\\mathrm{c}}", means: "lots per campaign, declared" },
      { sym: "r", means: "lots in the last campaign when N is not a multiple of n_c" },
      { sym: "o_j", means: "start of stage j in the campaign, counted from the first stage", unit: "h" },
      { sym: "l", means: "index of a lot in the campaign" },
      { sym: "H", means: "hours the train needs in the year", unit: "h/yr" },
      { sym: "t_{\\mathrm{co}}", means: "changeover: the clean between two campaigns of one product", unit: "h" },
      { sym: "H_{\\mathrm{av}}", means: "hours the train is available in the year (shifts, days, the plant's calendar)", unit: "h/yr" },
      { sym: "\\omega", means: "occupancy of the train: the share of its available hours the plan uses" },
    ],
    note: "In the engine: the offsets \\(o_j\\) are scheduled in BatchPlanPass.cpp (a side feed backwards, so "
      + "that its discharge starts when the stage it feeds starts processing); a stage's busy hours add "
      + "its own cycles, \\(N t_j/N_\\mathrm{op}\\) plus the changeovers, and are compared with the available hours.",
  },
  {
    n: 6,
    title: "A continuous machine in a lot regime: the spray dryer",
    body: "A spray dryer runs continuously, yet the plant sells lots.  The arrangement that the engine "
      + "encodes gives the dryer a lot by the tank that feeds it.  The dryer is a semicontinuous stage "
      + "whose operating time is fixed by its hardware, \\(t_\\mathrm{op}=f_jB/(N_{\\mathrm{ip},j}r_j)\\), "
      + "and the solution tank is held until the dryer has taken the whole lot.  The tank's cycle is "
      + "then its own steps plus the dryer's run, and the tank, not the dryer, is the stage that paces "
      + "the train while the dryer's run is long against the other stages.  The dryer is cleaned at the "
      + "campaign changeover, not between lots.  What carries the lot's identity is the tank: the "
      + "dryer's output over the run belongs to the lot in the tank.  ICH Q13 allows a batch to be "
      + "defined by a quantity, a time or the input; the plan uses the input definition.",
    formula: String.raw`t_{\mathrm{op}}=\frac{f_j\,B}{N_{\mathrm{ip},j}\,r_j},\qquad t_{\mathrm{di,tank}}=t_{\mathrm{pr,dryer}}`,
    where: [
      { sym: "t_{\\mathrm{op}}", means: "operating time of a semicontinuous stage when it runs at the machine's own rate", unit: "h" },
      { sym: "f_j", means: "kilograms stage j handles per kilogram of product", unit: "kg/kg" },
      { sym: "B", means: "product in one lot", unit: "kg" },
      { sym: "N_{\\mathrm{ip},j}", means: "units of stage j that take the same lot together" },
      { sym: "r_j", means: "mass rate of the machine of stage j", unit: "kg/h" },
      { sym: "t_{\\mathrm{di,tank}}", means: "discharging time of the tank that feeds the dryer", unit: "h" },
      { sym: "t_{\\mathrm{pr,dryer}}", means: "operating time of the dryer it feeds", unit: "h" },
    ],
    note: "In the engine: tutorials/batch/plant/apalutamide01_tablets/system/postDict declares the dryer "
      + "with operatingTime fromFlowsheet and cleanTime 0 h, and the tank with dischargeTime "
      + "throughFedStage; BatchPlanPass.H states both.",
  },
  {
    n: 7,
    title: "Several products: campaign order and directional cleans",
    body: "Several products on one set of equipment are made in single-product campaigns, in an order "
      + "that the case declares and the engine never chooses.  Between two products every stage is "
      + "cleaned at once, so the train waits for the longest of the stage cleans, \\(C_i\\).  A clean may "
      + "depend on the direction of the change: a trace of a yellow pigment must be rinsed from a pan "
      + "before a white coat, while a trace of white hides in a yellow one.  The year is the campaigns of "
      + "each product plus those cleans, and the clean after the last campaign wraps to the first product.  "
      + "With cleans that depend on the stage alone, every order costs the same.  With directional cleans "
      + "two products pay both directions once whichever goes first; from three products the cyclic "
      + "order selects which directions are paid, and the order is a decision.  The fewest hours is not "
      + "necessarily the best plan: demand, shelf life and safety stock decide the rest.",
    derivation: [
      { step: "Product i makes \\(c_i\\) campaigns; \\(c_i - 1\\) changeovers separate them and the clean \\(C_i\\) follows "
          + "the last, so the year is the sum over products.",
        eq: String.raw`H=\sum_i\left[S_i+\left(c_i-1\right)t_{\mathrm{co}}+C_i\right]` },
      { step: "All stages are cleaned at once after the last campaign of i, before the next product k in "
          + "the cyclic order, so the train waits for the longest clean.",
        eq: String.raw`C_i=\max_j\,c_{ij}^{\,(i\to k)}` },
      { step: "When \\(c_{ij}\\) depends on j alone, \\(C_i\\) is the same for every i and every successor: H does not "
          + "depend on the order.  When \\(c_{ij}\\) depends on the pair, H changes with the set of directed pairs "
          + "(i to k) that the cyclic order contains; n products have (n-1)! cyclic orders.",
        eq: String.raw`\sum_i C_i=\sum_{(i\to k)\in\text{cycle}}\ \max_j\,c_{j}^{\,(i\to k)}` },
    ],
    formula: String.raw`H=\sum_i\left[S_i+\left(c_i-1\right)t_{\mathrm{co}}+C_i\right],\qquad C_i=\max_j\,c_{ij}`,
    where: [
      { sym: "i", means: "a product, in the order of the campaigns" },
      { sym: "k", means: "the product whose campaign follows that of i" },
      { sym: "S_i", means: "sum of the spans of all the campaigns of product i", unit: "h" },
      { sym: "c_i", means: "campaigns of product i in the year" },
      { sym: "t_{\\mathrm{co}}", means: "changeover between two campaigns of one product", unit: "h" },
      { sym: "C_i", means: "clean after the last campaign of product i, before the next product", unit: "h" },
      { sym: "c_{ij}", means: "clean at stage j after product i, before the next one: declared for that direction or the stage's own", unit: "h" },
      { sym: "c_{j}", means: "clean at stage j for the pair of products i and k", unit: "h" },
    ],
    note: "In the engine: productChangeover is the stage's own clean and changeoverTo the directional "
      + "one, both in system/postDict; BatchPlanPass.H states that the order moves the year only through "
      + "changeoverTo.  A mixed sequencing inside a campaign is outside the plan.",
  },
];

export const CAMPAIGN_PLAN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "limiting",
    q: "A train has stages of cycle 7 h, 4 h and 3 h, one unit each, and the 7 h stage receives a second unit out of phase.  What is the limiting cycle time, and what is the utilisation of the former limiting stage?",
    options: [
      "7 h; 1.00",
      "3.5 h; 1.00",
      "4 h; 0.875",
      "3 h; 1.17",
    ],
    correct: 2,
    feedback: "The terms t/N_op are 7/2 = 3.5 h, 4 h and 3 h; the largest, 4 h, is the limiting "
      + "cycle time and belongs to the 4 h stage.  The former limiting stage has u = 3.5/4 = 0.875.",
    steps: [3, 4],
  },
  {
    id: "tank",
    q: "A solution tank has charge 1 h, processing 1 h and clean 1 h, and empties through a spray dryer whose operating time is 4 h (cycle 4 h).  Which stage limits a train of these two stages, and at what utilisation does the other work?",
    options: [
      "The tank, at a cycle of 7 h; the dryer at 4/7 = 0.57",
      "The dryer, at a cycle of 4 h; the tank at 3/4 = 0.75",
      "The tank, at a cycle of 3 h; the dryer at 1.00",
      "Both limit equally, at 7 h",
    ],
    correct: 0,
    feedback: "The tank discharges through the stage it feeds, so its discharge time is the dryer's "
      + "4 h and its cycle is 1 + 1 + 4 + 1 = 7 h.  The dryer's cycle is its run, 4 h, and its "
      + "utilisation is 4/7 = 0.57.",
    steps: [6],
  },
  {
    id: "lots",
    q: "A plant is to make 9 000 kg a year in lots of 350 kg.  How many lots does it make, and how much does it produce?",
    options: [
      "25 lots; 8 750 kg",
      "25 lots; 9 000 kg",
      "26 lots; 9 100 kg",
      "26 lots; 9 000 kg",
    ],
    correct: 2,
    feedback: "9 000/350 = 25.71, and the plant makes whole lots, so N = 26 and it produces "
      + "26 x 350 = 9 100 kg, 100 kg above the demand.",
    steps: [2],
  },
  {
    id: "campaign-hours",
    q: "A train has max(o + t) = 14 h and T_L = 5 h.  It makes 12 lots in campaigns of 6 lots with a changeover of 20 h.  How many hours does the year need?",
    options: [
      "2 x (30 + 20) = 100 h",
      "2 x (39 + 20) = 118 h",
      "2 x (14 + 5 x 6 + 20) = 128 h",
      "12 x 5 + 20 = 80 h",
    ],
    correct: 1,
    feedback: "span(6) = 14 + 5 x 5 = 39 h, so one campaign and its changeover take 59 h and the two "
      + "campaigns 118 h.  The option of 100 h uses n T_L and omits the latency of 14 - 5 = 9 h of "
      + "each campaign.",
    steps: [5],
  },
  {
    id: "two-products",
    q: "Two products are cleaned at the coating pan 8 h from yellow to white and 2 h from white to yellow, and the other stages' cleans are 1 h.  How many hours of product-change cleans does the year contain, in the order yellow then white and in the order white then yellow?",
    options: [
      "6 h in the first order, 12 h in the second",
      "8 h in the first order, 2 h in the second",
      "10 h in each order",
      "2 h in the first order, 8 h in the second",
    ],
    correct: 2,
    feedback: "The clean after the last campaign wraps round to the first product, so the cycle of two "
      + "products always contains both directions: 8 + 2 = 10 h in either order.  The order changes "
      + "the Gantt chart, not the hours.",
    steps: [7],
  },
  {
    id: "three-products",
    q: "Three products have coating cleans of 2 h (A to B), 6 h (B to C), 3 h (C to A), 4 h (A to C), 5 h (C to B) and 8 h (B to A); every other clean is shorter.  How many hours of the year does the better of the two cyclic orders save?",
    options: [
      "11 h",
      "3 h",
      "17 h",
      "6 h",
    ],
    correct: 3,
    feedback: "The order A, B, C pays 2 + 6 + 3 = 11 h of directional cleans and the order A, C, B pays "
      + "4 + 5 + 8 = 17 h, so the better order saves 17 - 11 = 6 h.",
    steps: [7],
  },
  {
    id: "occupancy",
    q: "A train needs 3 900 h in a year and is available 3 840 h.  What is its occupancy, and what does the engine do?",
    options: [
      "101.6 %; it refuses the plan and names the number and the remedies",
      "101.6 %; it prints the plan and marks it over-booked",
      "98.5 %; it prints the plan",
      "101.6 %; it removes the last campaign",
    ],
    correct: 0,
    feedback: "3 900/3 840 = 1.016.  A plan whose hours exceed the available ones is refused, naming "
      + "the hours and the remedies (an out-of-phase unit, a larger lot, more hours); the engine "
      + "keeps every campaign.",
    steps: [5],
  },
];

export const CAMPAIGN_PLAN_LIMITS: readonly LessonLimit[] = [
  {
    id: "two-halves",
    title: "Illustrative plants and published plans",
    body: "The two illustrative plants are computed in this chapter by the engine's method, written "
      + "again here; it reproduces the plans the engine published for two cases.  Every "
      + "number of an illustrative plant is an illustration, marked as the chapter's own.  The published "
      + "plans are the case's: the engine ran them, the chapter draws them with the same bars and "
      + "recomputes only the checks it labels.",
  },
  {
    id: "one-train",
    title: "One train per illustrative plant",
    body: "A real plant has several trains decoupled by stores, each with its own hours.  The method "
      + "repeats per train; the illustrative plants show one.  Intermediate storage policies (zero "
      + "wait, no intermediate storage, unlimited intermediate storage) are named in the design guide, "
      + "and the engine assumes a store where the case declares a train boundary.",
  },
  {
    id: "no-sequencing",
    title: "Single-product campaigns",
    body: "The engine plans single-product campaigns and takes the order as declared.  The chapter lists "
      + "every order and its hours; the order of fewest hours bounds the choice from one side and "
      + "leaves demand and shelf life to decide.  Mixed sequencing inside a campaign lies outside the method.",
  },
  {
    id: "cleaning",
    title: "Cleans as hours",
    body: "A changeover is treated as hours in which the plant makes no product.  What a clean must "
      + "achieve, and how it is validated, belongs to the case's cleaning-validation work (EU GMP "
      + "Annex 15); the directional hours of the illustrative plants are illustrations.",
  },
  {
    id: "provenance",
    title: "Sources of the method",
    body: "The method follows the two textbooks named in the section on cycle time; they are cited by title, as "
      + "the engine's source cites them, and the chapter and equation numbers of the relations are "
      + "unchecked.  The derivations above stand on the stated assumptions alone.",
  },
];
