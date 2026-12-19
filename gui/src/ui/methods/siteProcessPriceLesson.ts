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
  siteProcessPriceLesson -- the chapter "Where to build it, what to make, and
  what it sells for" (commission C212, the market side; a handbook chapter
  with a live engine since C535), as DATA.  Pinned by
  tests/siteProcessPrice.test.ts.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the margin chain, from the shelf price to the ex-factory price) and its
  controls come first; one section per quantity or method; worked examples
  where their quantity is defined; problems last.

  WHAT IS THE ENGINE'S.  One live run of the donepezil tablet plant
  (choupoSolve in the browser).  The engine computes none of the three
  calculations of this chapter; it publishes the quantities they are set
  beside: the mass balance of the plant (its process mass intensity), the
  batch plan (cycle times, the lot) and the price the case declares for the
  product.  Every other number is this chapter's arithmetic on declared
  inputs, marked so.  NO MARGIN, TAX RATE OR WEIGHT IS SHIPPED AS A FACT: the
  starting values are round numbers that show the arithmetic.

  SOURCES.  PMI: Jimenez-Gonzalez et al., Org. Process Res. Dev. 15 (2011)
  912; E-factor: Sheldon, Green Chem. 9 (2007) 1273 (both in
  lessonReferences.json, verified).  The engine's batch cycle:
  src/postProcessing/BatchPlanPass.cpp.  No figure is typed here from a run.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const SITE_PROCESS_PRICE_OPENING =
  "Three decisions precede the cost of a plant: where it is built, which route it runs and what its product earns at the plant gate. Each reduces to a short "
  + "calculation on quantities that the designer declares. A site is ranked by a weighted sum of scores, \\(S_i=\\sum_j w_j s_{ij}\\,/\\sum_j w_j\\), and the "
  + "ranking is judged by the weight at which the leader is overtaken. A route read from a patent example becomes a mass basis per kilogram of product, "
  + "\\(\\mathrm{PMI}=m_{\\mathrm{in}}/m_P\\), a yield and a cycle time. The ex-factory price follows from the shelf price by one operation per stage of the "
  + "distribution chain, and the same operations run backwards give the shelf price that a given ex-factory price requires. The engine computes none of the "
  + "three; it publishes the mass balance, the batch plan and the declared price of one tablet plant, and the chapter sets its own relations beside them. "
  + "The figure below draws the margin chain; every number is the engine's run, this chapter's arithmetic on it, or a round number that illustrates the "
  + "arithmetic, and is marked as such. No weight, margin or tax rate is shipped as a fact, and the chapter is neither a market study nor legal advice.";

export const SITE_PROCESS_PRICE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Weighted score of a site",
    body: "A site is chosen against criteria: proximity to raw materials and to customers, availability and price of utilities, qualification and cost of labour, "
      + "transport access, climate, incentives and land. The additive model of multi-criteria decision analysis gives each criterion \\(j\\) a non-negative weight "
      + "\\(w_j\\) and each candidate site \\(i\\) a score \\(s_{ij}\\) from 0 to 10 on it; the weighted score of the site is the sum of weight times score "
      + "divided by the sum of the weights, so that it remains on the scale of the scores. Weights and scores are judgements of the designer. A matrix of real "
      + "places would be a set of numbers that no source supplies, so the chapter ships none: the sites are letters and the starting values are round "
      + "numbers. The matrix does not decide; it makes the judgement explicit, so that each weight and score can be argued.",
    formula: String.raw`S_i=\frac{\sum_j w_j\,s_{ij}}{\sum_j w_j}`,
    where: [
      { sym: "S_i", means: "weighted score of site i, on the same 0 to 10 scale as the scores" },
      { sym: "w_j", means: "weight of criterion j: its relative importance, on any non-negative scale" },
      { sym: "s_{ij}", means: "score given to site i on criterion j", unit: "0 to 10" },
      { sym: "\\lambda", means: "a common factor applied to every weight" },
      { sym: "s", means: "the common score of a site that scores alike on every criterion", unit: "0 to 10" },
    ],
    derivation: [
      { step: "Scaling every weight by the same factor \\(\\lambda\\) leaves the score unchanged: only the ratios of the weights matter.",
        eq: String.raw`\frac{\sum_j \lambda w_j s_{ij}}{\sum_j \lambda w_j}=S_i` },
      { step: "If every score of a site is the same value \\(s\\), the score of the site is that value, which keeps \\(S_i\\) inside the interval of the scores.",
        eq: String.raw`S_i=\frac{s\sum_j w_j}{\sum_j w_j}=s` },
    ],
    note: "The engine computes no site ranking; the arithmetic of this section is the chapter's.",
  },
  {
    n: 2,
    title: "Crossing weight and the stability of a ranking",
    body: "A ranking that changes when one weight moves by a small fraction rests on that weight. With every other weight held, the score of each site is a "
      + "ratio of two functions that are linear in the weight \\(x\\) of criterion \\(j\\); two sites therefore have the same score at exactly one weight, "
      + "which has a closed form. The nearest weight at which the leader is overtaken, and the site that overtakes it, are computed for every criterion. A "
      + "crossing weight close to the declared weight marks a choice that depends on that weight, which is then defended or measured; a leader that is never "
      + "overtaken shows a criterion that does not matter to the ranking. Moving one weight at a time is not a measure of uncertainty: it orders the weights "
      + "by how much each one can change the answer.",
    formula: String.raw`x^{*}=\frac{R_a-R_b}{s_{bj}-s_{aj}}\qquad R_a=\sum_{k\neq j} w_k\,s_{ak}`,
    where: [
      { sym: "x^{*}", means: "the weight of criterion j at which sites a and b have the same score" },
      { sym: "R_a", means: "weighted sum of the scores of site a on every criterion except j" },
      { sym: "R_b", means: "the same sum for site b" },
      { sym: "s_{aj}", means: "score of site a on criterion j", unit: "0 to 10" },
      { sym: "s_{bj}", means: "score of site b on criterion j", unit: "0 to 10" },
      { sym: "w_k", means: "weight of criterion k, held fixed" },
      { sym: "s_{ak}", means: "score of site a on criterion k", unit: "0 to 10" },
      { sym: "D", means: "sum of the weights of the criteria other than j" },
      { sym: "x", means: "weight of criterion j, taken as a variable" },
      { sym: "S_a(x)", means: "weighted score of site a when criterion j carries the weight x" },
    ],
    derivation: [
      { step: "With the weight of criterion \\(j\\) equal to \\(x\\), the score of site \\(a\\) is a ratio linear in \\(x\\) in the numerator and in the denominator, \\(D\\) being the sum of the other weights.",
        eq: String.raw`S_a(x)=\frac{R_a+x\,s_{aj}}{D+x}` },
      { step: "Two sites have equal scores when the numerators are equal, because the denominator is common to both.",
        eq: String.raw`R_a+x\,s_{aj}=R_b+x\,s_{bj}` },
      { step: "Solving for \\(x\\) gives the crossing weight.",
        eq: String.raw`x^{*}=\frac{R_a-R_b}{s_{bj}-s_{aj}}` },
    ],
    note: "A negative \\(x^{*}\\) means that the two sites never tie at a real weight; equal scores on \\(j\\) mean that they never tie at all. The engine computes none of this.",
  },
  {
    n: 3,
    title: "Reading patents for a route",
    body: "A patent describes a route in order to defend it, not in order to build from it, so it is read by a method. The starting set is the patents cited in an "
      + "encyclopedia entry on the product or its class, which someone has already chosen. They are grouped by owner. Industrial examples are separated from "
      + "laboratory-scale ones by the batch size each example states. The Examples section gives the temperatures, pressures, times and yields, each copied "
      + "with its example number. One patent should cover the whole route from the raw material to the product sold; the steps it leaves out are named. The "
      + "public search services of the patent offices (a national office, the European Patent Office and the World Intellectual Property Organization each "
      + "publish one) locate the documents, and the register of the office concerned gives the status of each, recorded with the number read. Reading a patent "
      + "is not a freedom-to-operate opinion; only a patent attorney gives that.",
    leadsTo: {
      tool: "ip-strategy",
      toolLabel: "Patent or secret",
      stepTitle: "What a patent buys, and what it costs",
      body: "What a patent protects, and what the owner pays for it, is taught on the intellectual-property page.",
    },
  },
  {
    n: 4,
    title: "Process mass intensity, E-factor and yield",
    body: "An example of a patent reads as a recipe: so many kilograms of each reactant, reagent and solvent, and so many of product. To compare routes, or to size a "
      + "plant, every quantity is put per kilogram of isolated product. The ratio of everything charged to the product is the process mass intensity "
      + "(PMI), the metric of the pharmaceutical round table (Jimenez-Gonzalez et al., 2011); the same ratio without the product itself is the waste per kilogram, the "
      + "E-factor (Sheldon, 2007), and the two differ by exactly one. The yield compares the isolated product with what the {@limiting-reactant|limiting reactant} could give, "
      + "which needs its amount and the molar mass of the product, both taken from the example. Whether the solvent is counted is a convention to be stated: "
      + "a large solvent term is the usual finding, and it is where a route on paper becomes a different route on a plant.",
    formula: String.raw`\mathrm{PMI}=\frac{m_{\mathrm{in}}}{m_P}\qquad E=\frac{m_{\mathrm{in}}-m_P}{m_P}\qquad Y=\frac{m_P}{n_L\,M_P}`,
    where: [
      { sym: "\\mathrm{PMI}", means: "process mass intensity: everything charged per kg of product", unit: "kg per kg" },
      { sym: "m_{\\mathrm{in}}", means: "total mass charged: reactants, reagents, solvents and work-up", unit: "kg" },
      { sym: "m_P", means: "mass of isolated product", unit: "kg" },
      { sym: "E", means: "E-factor: waste per kg of product", unit: "kg per kg" },
      { sym: "Y", means: "yield: isolated product over the theoretical amount" },
      { sym: "n_L", means: "amount of limiting reactant charged", unit: "mol" },
      { sym: "M_P", means: "molar mass of the product", unit: "kg per mol" },
    ],
    derivation: [
      { step: "Everything charged either leaves as isolated product or is waste; the E-factor is the waste per kilogram of product.",
        eq: String.raw`E=\frac{m_{\mathrm{in}}-m_P}{m_P}` },
      { step: "Splitting the numerator shows that the two metrics differ by one.",
        eq: String.raw`E=\frac{m_{\mathrm{in}}}{m_P}-1=\mathrm{PMI}-1` },
      { step: "The theoretical product is the limiting amount times the molar mass of the product, \\(n_L M_P\\), and the yield is the isolated mass over it.",
        eq: String.raw`Y=\frac{m_P}{n_L\,M_P}` },
    ],
    note: "In the engine: the mass balance of a run is written by src/reporting/ (the balance report) and read from the published streams; the engine computes no PMI.",
  },
  {
    n: 5,
    title: "Cycle time and scale factor of a batch",
    body: "A patent states the reaction time; the cycle of a batch is the reaction, the work-up and the cleaning between batches, and the last two are declared. "
      + "The product divided by the cycle is the rate one vessel delivers, which is the input of the plant-cost and running-cost chapters. To reach a target "
      + "batch every charged quantity is multiplied by the ratio of the target to the product of the example, while the cycle time stays as it is. This is a "
      + "bookkeeping scale-up: heat removal, mixing and filtration scale by other laws, and the arithmetic is silent on them. The engine's batch plan "
      + "uses the same structure with the four parts of a cycle: charging, processing, discharging and cleaning.",
    formula: String.raw`\dot m_P=\frac{m_P}{t_R+t_W+t_C}\qquad f=\frac{m_{\mathrm{target}}}{m_P}`,
    where: [
      { sym: "\\dot m_P", means: "product per hour of the cycle", unit: "kg per hour" },
      { sym: "t_R", means: "reaction time", unit: "hour" },
      { sym: "t_W", means: "work-up time", unit: "hour" },
      { sym: "t_C", means: "cleaning and turnaround between batches", unit: "hour" },
      { sym: "f", means: "factor applied to every charged quantity" },
      { sym: "m_{\\mathrm{target}}", means: "the batch of product to be made", unit: "kg" },
    ],
    derivation: [
      { step: "One batch delivers \\(m_P\\) in one cycle; at a steady succession of cycles the mean rate is the product over the cycle.",
        eq: String.raw`\dot m_P=\frac{m_P}{t_R+t_W+t_C}` },
      { step: "If every charged quantity is multiplied by the same factor, the product is multiplied by it; the target is reached when the factor is the ratio of target to example.",
        eq: String.raw`f\,m_P=m_{\mathrm{target}}\;\Rightarrow\;f=\frac{m_{\mathrm{target}}}{m_P}` },
    ],
    note: "In the engine: src/postProcessing/BatchPlanPass.cpp sets the cycle of a stage as the sum of charge, process, discharge and clean times, and the rate of a continuous stage as the lot over its process time.",
  },
  {
    n: 6,
    title: "The margin chain from the shelf to the plant gate",
    body: "The price at the shelf is not the price at the plant gate. Between them stand taxes, a pharmacy, a wholesaler and, in some markets, fixed fees. A stage "
      + "takes its share in one of four ways, which are not interchangeable: a share of the price at which the stage sells, a markup on the price it pays, a "
      + "tax added on top, or a fixed amount per pack. A margin of one fifth gives two different prices according to which it is. Percentage stages commute; a "
      + "fixed amount per pack does not, because it is taken before or after a percentage with a different result, so the order that the rule gives is "
      + "declared. The chapter ships no stage: each is a declared input, read from the regulation of the market with its source. The walk from the shelf price "
      + "down to the ex-factory price shows what each stage takes.",
    formula: String.raw`P_{k+1}=P_k\,(1-r_k)\quad\text{or}\quad\frac{P_k}{1+r_k}\quad\text{or}\quad P_k-a_k`,
    where: [
      { sym: "P_k", means: "price entering stage k from above", unit: "currency per pack" },
      { sym: "P_{k+1}", means: "price leaving stage k below", unit: "currency per pack" },
      { sym: "r_k", means: "the share, markup or tax rate of stage k, as declared" },
      { sym: "a_k", means: "fixed amount per pack taken by stage k", unit: "currency per pack" },
    ],
    derivation: [
      { step: "A stage that takes a share \\(r_k\\) of its selling price \\(P_k\\) pays the rest.",
        eq: String.raw`P_{k+1}=P_k-r_kP_k=P_k(1-r_k)` },
      { step: "A stage that adds a markup \\(r_k\\) on what it pays sells at \\(P_k=P_{k+1}(1+r_k)\\); a tax added on top of the net price has the same form.",
        eq: String.raw`P_{k+1}=\frac{P_k}{1+r_k}` },
      { step: "A fixed amount per pack is subtracted from the price whatever the price is, so that it does not commute with a percentage: \\((P_k-a_k)(1-r_k)\\) differs from \\(P_k(1-r_k)-a_k\\) by \\(a_kr_k\\).",
        eq: String.raw`P_{k+1}=P_k-a_k` },
    ],
    leadsTo: {
      tool: "plant-running-cost",
      toolLabel: "Operating cost, cash flow and break-even of a plant",
      stepTitle: "Price levels, currency and market arithmetic",
      body: "The ex-factory price is the price of the running-cost page; its market step does the index, currency and unit-margin arithmetic.",
    },
  },
  {
    n: 7,
    title: "The margin chain from the plant gate to the shelf",
    body: "The chain also runs in the other direction, which is the direction of a business case: if the plant needs a given ex-factory price to pay, the shelf "
      + "price follows, and the question is whether the market pays it. The stages are walked in reverse with each inverse operation. The two directions "
      + "return the number they started from, which is a check on the declared stages. A shelf price far above the going price of competing products is a "
      + "result: the plant cannot pay with those margins. The volume that a price sells is the subject of the demand forecast, and the date from which "
      + "generics lower the price that of the patent expiry.",
    formula: String.raw`P_k=\frac{P_{k+1}}{1-r_k}\quad\text{or}\quad P_{k+1}(1+r_k)\quad\text{or}\quad P_{k+1}+a_k`,
    where: [
      { sym: "P_k", means: "price entering stage k from above", unit: "currency per pack" },
      { sym: "P_{k+1}", means: "price leaving stage k below", unit: "currency per pack" },
      { sym: "r_k", means: "the share, markup or tax rate of stage k, as declared" },
      { sym: "a_k", means: "fixed amount per pack taken by stage k", unit: "currency per pack" },
    ],
    derivation: [
      { step: "Each stage of the downward chain is a one-to-one map of the price, so that its inverse exists: solving the three forms of the previous section for \\(P_k\\) gives the three forms above.",
        eq: String.raw`P_k=\frac{P_{k+1}}{1-r_k}\;,\quad P_k=P_{k+1}(1+r_k)\;,\quad P_k=P_{k+1}+a_k` },
      { step: "Applying the inverses in reverse order undoes the downward chain exactly, so the round trip returns the shelf price to round-off." },
    ],
  },
];

export const SITE_PROCESS_PRICE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "weights-sum",
    q: "Two sites score 6 and 8 on criterion 1 (weight 3) and 9 and 5 on criterion 2 (weight 1). What are their weighted scores?",
    options: ["15 and 13", "7.5 and 6.5", "6.75 and 7.25", "6 and 8"],
    correct: 2,
    feedback: "(3 x 6 + 1 x 9)/4 = 6.75 and (3 x 8 + 1 x 5)/4 = 7.25. Dividing by the sum of the weights keeps the score on the 0 to 10 scale.",
    steps: [1],
  },
  {
    id: "crossing-weight",
    q: "Sites a and b score 9 and 5 on criterion j. The sums of weight times score over the other criteria are 40 for a and 52 for b. At what weight of criterion j do the two sites have the same score?",
    options: ["3", "-3", "12", "1.5"],
    correct: 0,
    feedback: "x* = (R_a - R_b)/(s_bj - s_aj) = (40 - 52)/(5 - 9) = 3. Check: (40 + 3 x 9) = 67 and (52 + 3 x 5) = 67, over the same denominator.",
    steps: [2],
  },
  {
    id: "flip-weight",
    q: "The crossing weight of a criterion lies close to the weight declared for it. What does that show?",
    options: [
      "The criterion is unimportant",
      "The scores are wrong",
      "The leader is certain",
      "The choice rests on that weight, because a small change of it changes the leader",
    ],
    correct: 3,
    feedback: "The crossing weight is where the leader is overtaken. Far from the declared weight, or absent, it shows a ranking that is robust to that criterion; near, it shows the opposite.",
    steps: [2],
  },
  {
    id: "patent-order",
    q: "Which is the first move in reading patents for a route?",
    options: [
      "Take the patents cited in an encyclopedia entry, then group them by owner",
      "Take the one with the highest yield",
      "Take the newest",
      "Take the one with the fewest pages",
    ],
    correct: 0,
    feedback: "Someone has chosen the cited patents already; grouping by owner shows who makes the product. The highest yield may be a laboratory example that nobody scaled.",
    steps: [3],
  },
  {
    id: "pmi",
    q: "An example charges 10, 6, 60 and 30 kg and isolates 7.5 kg of product. What are the process mass intensity and the E-factor?",
    options: ["106 and 98.5", "14.13 and 13.13", "13.13 and 14.13", "1.0 and 0"],
    correct: 1,
    feedback: "The total charged is 106 kg: 106/7.5 = 14.13 kg per kg, and (106 - 7.5)/7.5 = 13.13. The E-factor is one less than the PMI because the product is not waste.",
    steps: [4],
  },
  {
    id: "yield-fraction",
    q: "25 mol of the limiting reactant are charged and the product has a molar mass of 0.40 kg per mol. The example isolates 8.2 kg. What is the yield?",
    options: ["33 %", "122 %", "20.5 %", "82 %"],
    correct: 3,
    feedback: "The theoretical product is 25 x 0.40 = 10 kg, and the yield is 8.2/10 = 82 %. The quotient 8.2/25 mixes a mass with an amount, and 10/8.2 inverts the ratio.",
    steps: [4],
  },
  {
    id: "cycle-scale",
    q: "An example isolates 12 kg after 5 h of reaction, 3 h of work-up and 2 h of cleaning. What product per hour does one vessel deliver, and by what factor are the charges multiplied to reach 90 kg?",
    options: ["1.5 kg per h and 7.5", "1.2 kg per h and 7.5", "1.2 kg per h and 0.13", "2.4 kg per h and 7.5"],
    correct: 1,
    feedback: "The cycle is 5 + 3 + 2 = 10 h, so 12/10 = 1.2 kg per h; leaving the cleaning out gives 12/8 = 1.5. The factor is 90/12 = 7.5, and the cycle time is unchanged by it.",
    steps: [5],
  },
  {
    id: "margin-basis",
    q: "A pharmacy sells at 14.55 and states a margin of 20 %. What did it pay if the 20 % is a share of the selling price, and what if it is a markup on cost?",
    options: [
      "11.64 in both cases",
      "12.13 for a share, 11.64 for a markup",
      "14.55 less 20 in both cases",
      "11.64 for a share of the selling price, 12.13 for a markup on cost",
    ],
    correct: 3,
    feedback: "A share of the selling price: 14.55 x (1 - 0.2) = 11.64. A markup on cost: 14.55 / 1.2 = 12.125. The market's rule says which of the two applies.",
    steps: [6],
  },
  {
    id: "chain-up",
    q: "A plant needs an ex-factory price of 9.00 per pack. The wholesaler adds a markup of 10 % on its cost, and the pharmacy takes 25 % of its selling price. What shelf price follows?",
    options: ["12.15", "12.38", "13.20", "11.25"],
    correct: 2,
    feedback: "The wholesaler sells at 9.00 x 1.10 = 9.90. A pharmacy that takes 25 % of its selling price pays 75 % of it: 9.90/0.75 = 13.20. Reading the 25 % as a markup gives 12.38; adding the two rates gives 12.15.",
    steps: [7],
  },
  {
    id: "round-trip",
    q: "The chain is walked from the shelf price down to the ex-factory price and back up with the inverse operations. What is obtained?",
    options: [
      "A somewhat higher shelf price, because margins compound",
      "The ex-factory price",
      "The shelf price that was started from, to round-off",
      "A price that depends on the order of the stages",
    ],
    correct: 2,
    feedback: "The upward step of each stage is the inverse of its downward step, so the round trip returns the starting price. A difference shows a stage that is declared inconsistently.",
    steps: [6, 7],
  },
];

export const SITE_PROCESS_PRICE_LIMITS: readonly LessonLimit[] = [
  {
    id: "illustrations",
    title: "Illustrative starting values",
    body: "The criteria weights, the scores, the invented patent example and every margin and tax rate that the controls start from are round numbers chosen to show the "
      + "arithmetic. None is a figure about a place, a patent or a market. A margin or a tax rate that cannot be read from a primary source would be falsely "
      + "sourced, so each is a declared input.",
  },
  {
    id: "not-advice",
    title: "Scope of the chapter",
    body: "What a patent covers, whether it is in force and whether a route may be used are questions for a patent attorney. The regulation of prices and margins of medicines "
      + "differs between markets and changes with time. The chapter is neither legal advice nor a market study.",
  },
  {
    id: "judgement",
    title: "Weighted matrix",
    body: "The weighted score is as good as the weights and the scores, which are judgements. The crossing weight shows the sensitivity of the ranking to each weight alone, "
      + "never to several at once, and attaches no probability to any weight. The relation is the additive model of multi-criteria decision analysis; its source text was "
      + "not read for this chapter.",
  },
  {
    id: "engine-case",
    title: "The engine's case",
    body: "The tablet plant of the live examples is one case of the engine, whose production, lot, times and prices are declarations of the case. The engine computes the mass "
      + "balance, the batch plan and the revenue from them; the weighted matrix, the patent basis and the margin chain are evaluated here, and the engine evaluates none of them.",
  },
  {
    id: "bookkeeping-scale-up",
    title: "Bookkeeping scale-up",
    body: "Multiplying every charge by one factor conserves the proportions of the example and nothing else: heat removal, mixing and filtration follow other laws, and the "
      + "cycle time of a larger vessel is a separate declaration.",
  },
];
