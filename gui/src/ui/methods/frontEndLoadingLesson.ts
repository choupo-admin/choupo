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
  Front-End Loading, as a handbook chapter (commission C58, 2026-10-10;
  converted C535, 2026-12-07).

  SOURCES.  Every statement about industry practice and about the standard
  comes from one research record, docs/design/how-a-process-design-is-staged.md,
  which carries a retrieved source for each (its section 9): AACE International
  Recommended Practice 18R-97 (2005 revision in full, 2020 revision through
  section 4) and Steven King, "Demystifying Engineering Projects Part 3", The
  Chemical Engineer (IChemE), 27 March 2025.  The quotations are the record's
  transcriptions and tests/frontEndLoading.test.ts finds each in it.  No
  outcome statistic and no cost-of-change curve is quoted: the record holds
  none.

  THE ARITHMETIC of sections 3, 4 and 6 is held to src/postProcessing/
  EstimateClass.H through the transcription in frontEndLoading.ts.  The
  correlated-difference relation of section 6 is statistics, not a claim about
  the standard or about practice; its numbers are recomputed by the test.

  NUMBERS OF THE ENGINE are not typed here: the worked examples of the Tool
  file carry them, as a live run (section 3) or as stored results of named
  cases (sections 7 and 8, held to their `expected` files by the test).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const FEL_OPENING =
  "A process design is bought in stages. At the end of each stage a gate stands, at which the owner examines what the stage produced and decides "
  + "whether to spend on the next one; this stage-gate governance of the early project is Front-End Loading (FEL), and the engineering done inside its "
  + "last front-end stage is front-end engineering design (FEED). What matures from stage to stage is the definition of the project, and with it the "
  + "accuracy of its cost estimate. AACE International Recommended Practice 18R-97 classifies an estimate by that definition, in five classes, and gives "
  + "each class not one accuracy but a range of ranges: a low side \\(L\\) in a stated interval and a high side \\(H\\) in another, so that the band "
  + "around a point estimate \\(C\\) is \\(C(1+L)\\) to \\(C(1+H)\\). The figure below draws the two ends of that range of ranges for every class around one "
  + "point estimate. The sections that follow give the stages and their numbering, the classes and their overlap, the deliverables that define the maturity, "
  + "the condition under which two estimates decide between two options, the sizing of equipment across the stages, and the position of the engine at each "
  + "stage, with the engine's numbers beside the relations.";

export const FEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Stages and gates",
    body: "A stage is a block of work with a stated output; a gate is the point at which the owner reviews that output and decides whether the "
      + "project proceeds, is changed or stops. The front end of a project is the sequence of stages before sanction. FEED, the engineering "
      + "work done inside the last front-end stage, is also called basic engineering; a practitioner's statement of the identity is that FEED is "
      + "\"also called 'basic engineering' or 'FEL-3'\" (King, The Chemical Engineer, 2025). FEL is the owner's governance frame and FEED is the "
      + "engineering carried out inside it. Three quantities change from one stage to the next: the completeness of the project definition, "
      + "the width of the cost estimate, and the fidelity of the process model, which follows the definition and does not lead it.",
    note: "In the engine: the stage cases of the green-ammonia family (tutorials/plant/ammoniaPEQ02_feasibility150bar, ammoniaPEQ03_basicDesign, "
      + "ammoniaPEQ_baseCase) carry the fidelity of one stage each; their economics blocks declare the estimate class (src/postProcessing/EconomicsPass.cpp).",
  },
  {
    n: 2,
    title: "Numbering of the stages",
    body: "Sources number the stages differently. One family, represented by the Wikipedia article on front-end loading (which carries no inline "
      + "citation for its list), counts five phases, FEL 0 to FEL 4: conceptualization, feasibility evaluation, preliminary design, basic design "
      + "and project execution. Other owner practice counts three front-end stages: FEL-1 concept screening, FEL-2 feasibility or pre-FEED, "
      + "FEL-3 FEED. The label FEL 1 therefore denotes a feasibility study in the first scheme and a concept screen in the second. In many widely "
      + "used three-stage schemes FEL-3 corresponds to FEED, basic engineering; the owner's own stage definitions govern. The cost standard states the same "
      + "of itself: \"each enterprise may have its own project and estimating processes and terminology, and may classify estimates in particular "
      + "ways\" (AACE 18R-97, 2005 revision). A stage label in a document is read together with the numbering that document uses.",
  },
  {
    n: 3,
    title: "Estimate classes",
    defines: [
      { id: "estimate-class", name: "Estimate class",
        terms: ["estimate class", "estimate classes", "class of estimate", "classes of estimate"] },
    ],
    body: "AACE 18R-97, written for the process industries, classifies a cost estimate by the maturity of the project definition, measured on its "
      + "engineering deliverables (flow diagrams, heat and material balances, equipment lists, datasheets). An estimate class carries an end usage, a typical "
      + "estimating method and an expected accuracy range. Class 5 is concept screening, 0 to 2 % of the definition complete, capacity factored (a whole "
      + "plant scaled from a reference plant) or judged by analogy; Class 4 is a study or feasibility estimate, factored from an equipment list; "
      + "Class 3 supports budget authorization; Classes 2 and 1 support control, bids and check estimates. The accuracy range is stated as a low side and "
      + "a high side around the point estimate, \"at an 80 % confidence interval\" in the 2020 revision, where the 2005 revision described a 90 % "
      + "confidence: the confidence basis is a convention and has been revised. The band is the point estimate multiplied by the two fractions, in the "
      + "units of the estimate. Turton et al., Analysis, Synthesis and Design of Chemical Processes, ch. 7, treat the classes in a design text.",
    formula: String.raw`C_\mathrm{low} = C\,(1 + L), \qquad C_\mathrm{high} = C\,(1 + H)`,
    where: [
      { sym: "C_\\mathrm{low}", means: "the low end of the accuracy band", unit: "M€" },
      { sym: "C", means: "the point estimate of the cost", unit: "M€" },
      { sym: "L", means: "the low-range fraction of the class (negative; Class 4 lies between -0.15 and -0.30)", unit: "-" },
      { sym: "C_\\mathrm{high}", means: "the high end of the accuracy band", unit: "M€" },
      { sym: "H", means: "the high-range fraction of the class (Class 4 lies between +0.20 and +0.50)", unit: "-" },
    ],
    note: "In the engine: src/postProcessing/EstimateClass.H holds Table 1 (rev. 2020-08-07); EconomicsPass.cpp prints the band of the declared class. "
      + "A case that declares `accuracyBand ( lo hi );` owns its band; otherwise the engine reports the pessimistic corner of the class and announces that it did.",
  },
  {
    n: 4,
    title: "Range of ranges and overlap of classes",
    body: "A Class 4 estimate carries a range of ranges in place of the single figure -30/+50. The standard gives each class a range of low ranges and a range of high ranges, "
      + "and the phrase \"range of ranges\" is its own: the low side of Class 4 lies somewhere in -15 to -30 %, its high side somewhere in +20 to +50 %. "
      + "Where a project lies in that box is a property of the project, driven by \"the technological complexity of the project, appropriate "
      + "reference information, and the inclusion of an appropriate contingency determination\". The 2020 revision adds that the range \"should "
      + "always be determined through risk analysis of the specific project and should never be pre-determined\", and that for weak project systems "
      + "or risky projects \"the high ranges may be two to three times the high range indicated\". The bands overlap across classes: \"a Class 5 "
      + "estimate for a particular project may be as accurate as a Class 3 estimate for a different project\". In the table the overlap is exact. "
      + "The optimistic band of class \\(i\\) coincides with the pessimistic band of class \\(j\\) when \\(L_{i,\\mathrm{opt}} = L_{j,\\mathrm{pess}}\\) and "
      + "\\(H_{i,\\mathrm{opt}} = H_{j,\\mathrm{pess}}\\); this holds for \\(i=5, j=3\\) (-20 %, +30 %) and for \\(i=4, j=2\\) (-15 %, +20 %). A ranking of classes "
      + "is therefore not a ranking of projects. When a case declares no band the engine takes the pessimistic corner and announces it, because "
      + "understating an interval of confidence is the one error that is not conservative.",
    formula: String.raw`L_{i,\mathrm{opt}} = L_{j,\mathrm{pess}}, \qquad H_{i,\mathrm{opt}} = H_{j,\mathrm{pess}}`,
    where: [
      { sym: "L_{i,\\mathrm{opt}}", means: "the low fraction of class i at the optimistic (narrow) end of its range", unit: "-" },
      { sym: "L_{j,\\mathrm{pess}}", means: "the low fraction of class j at the pessimistic (wide) end of its range", unit: "-" },
      { sym: "H_{i,\\mathrm{opt}}", means: "the high fraction of class i at the optimistic end", unit: "-" },
      { sym: "H_{j,\\mathrm{pess}}", means: "the high fraction of class j at the pessimistic end", unit: "-" },
    ],
    note: "In the engine: the pessimistic-corner default and its announcement are in src/postProcessing/EconomicsPass.cpp (section 9, the report); the header EstimateClass.H "
      + "explains why the default is the pessimistic corner.",
  },
  {
    n: 5,
    title: "Definition maturity and deliverables",
    body: "In the process industries the class is defined by which drawings exist and how finished they are, and the deliverable matrix of the "
      + "standard assigns a state to each deliverable at each class: not begun, started, preliminary, complete. Two rows bear on the model of a process: "
      + "the heat and material balances and the specifications and datasheets. At Class 5 neither exists, at Class 4 both are started, at Class 3 "
      + "both are preliminary to complete. A heat and material balance is what a process simulation is, so the simulation and the equipment "
      + "datasheets mature together, one class at a time, and neither is finished before the other. The table below is the matrix for six of its rows "
      + "(AACE 18R-97, Figure 4 of the 2005 revision).",
  },
  {
    n: 6,
    title: "Separation of two estimates",
    body: "Two options A and B have point estimates \\(C_A \\le C_B\\), each with its band at one class. If the high end of the cheaper option lies below "
      + "the low end of the dearer one, \\(C_A(1+H) < C_B(1+L)\\), the bands do not overlap and the range ends alone decide: wherever inside its "
      + "band each true cost falls, A is the cheaper. Dividing by \\(C_A(1+L)\\), which is positive, gives the condition on the cost ratio, a number "
      + "that belongs to the class alone. At the pessimistic corner of Class 4 it is \\(1.5/0.7 = 2.14\\), so B must cost more than twice A; at the "
      + "optimistic corner of Class 3 it is \\(1.1/0.9 = 1.22\\). These corners are generic, not a confidence interval calibrated for a project; the "
      + "standard states that such an interval comes from a risk analysis of the project. Separated bands are sufficient to decide, not necessary, "
      + "for three reasons. First, a class range is not a probability distribution: it states roughly where a confidence interval ends and "
      + "gives no shape inside it. Second, the errors of two options estimated on the same basis, by the same method and with the same prices are "
      + "correlated, and what is shared cancels in the difference: \\(\\mathrm{Var}(C_B - C_A) = \\sigma_A^2 + \\sigma_B^2 - 2\\,\\mathrm{Cov}(C_A, C_B)\\) with "
      + "\\(\\mathrm{Cov} = \\rho\\,\\sigma_A\\sigma_B\\), so the difference is known better than either total when \\(\\rho\\) is near 1. Third, most real "
      + "decisions rest on expected cost and risk, which remain meaningful while the bands overlap. If the two uncertainties are read as normal "
      + "distributions whose 10 to 90 % interval is the band, the probability that A is the cheaper is \\(\\Phi(\\Delta/\\sigma_D)\\), with "
      + "\\(\\Delta\\) the difference of the midpoints of the bands. The class fixes how wide each band is, and the width follows the maturity of the definition.",
    formula: String.raw`\begin{aligned}
&C_A\,(1 + H) < C_B\,(1 + L)
\quad\iff\quad \frac{C_B}{C_A} > \frac{1 + H}{1 + L}
&&\text{(sufficient, not necessary)}\\[4pt]
&\sigma_D^2 = \sigma_A^2 + \sigma_B^2 - 2\,\rho\,\sigma_A\,\sigma_B
&&\text{(the difference, when the errors are correlated)}\\[4pt]
&P(C_A < C_B) = \Phi\!\left(\frac{m_B - m_A}{\sigma_D}\right), \qquad
\sigma_i = \frac{C_{i,\mathrm{high}} - C_{i,\mathrm{low}}}{2\,z_{0.9}}
&&\text{(an illustration: normal errors)}
\end{aligned}`,
    where: [
      { sym: "C_A", means: "the point estimate of the cheaper option", unit: "M€" },
      { sym: "H", means: "the high-range fraction of the class", unit: "-" },
      { sym: "C_B", means: "the point estimate of the dearer option", unit: "M€" },
      { sym: "L", means: "the low-range fraction of the class (negative)", unit: "-" },
      { sym: "\\sigma_D", means: "the standard uncertainty of the difference C_B − C_A", unit: "M€" },
      { sym: "\\sigma_A", means: "the standard uncertainty of option A's total", unit: "M€" },
      { sym: "\\sigma_B", means: "the standard uncertainty of option B's total", unit: "M€" },
      { sym: "\\rho", means: "the correlation between the two estimates' errors: 0 when independent, near 1 when they share basis, prices and method", unit: "-" },
      { sym: "\\Phi", means: "the standard normal cumulative distribution", unit: "-" },
      { sym: "P", means: "the probability of the event in brackets", unit: "-" },
      { sym: "m_A", means: "the midpoint of option A's band", unit: "M€" },
      { sym: "m_B", means: "the midpoint of option B's band", unit: "M€" },
      { sym: "\\sigma_i", means: "the standard deviation of option i when its band is the 10 to 90 % interval", unit: "M€" },
      { sym: "C_{i,\\mathrm{high}}", means: "the high end of option i's band", unit: "M€" },
      { sym: "C_{i,\\mathrm{low}}", means: "the low end of option i's band", unit: "M€" },
      { sym: "z_{0.9}", means: "the 90th percentile of the standard normal (1.2816)", unit: "-" },
    ],
    note: "The decision chart and its table treat the two errors as independent and are a conservative reading: they show when the range ends decide and "
      + "leave open what else can. A difference between two designs of different detail is an estimate of the detail as well as of the cost.",
  },
  {
    n: 7,
    title: "Sizing of equipment at each stage",
    body: "A size is decided more than once. At concept no item is sized: the whole plant is scaled from a reference plant. At feasibility "
      + "per-item sizing first appears, because an equipment-factored estimate multiplies a purchased cost that a size produced. In FEED the sizes "
      + "become specifications, and in detailed design the size is the vendor's. A reactor volume is typically obtained three times by three "
      + "methods: from a space velocity, then from an integrated rate law, then from the licensor or catalyst supplier. The ammonia reactor ladder of "
      + "the engine shows the first two on one synthesis loop. The approach-to-equilibrium rung sizes its converter from a declared space velocity, "
      + "\\(V = \\dot V/\\mathrm{SV}\\); the kinetic rung solves the bed length on the rate law of Dyson and Simon until the outlet is 5 K short of "
      + "equilibrium. The kinetic rung does not size the reactor first; it refines a size that a space velocity had already produced.",
    formula: String.raw`V = \frac{\dot V}{\mathrm{SV}}`,
    where: [
      { sym: "V", means: "the catalyst volume of the converter", unit: "m3" },
      { sym: "\\dot V", means: "the inlet gas flow of the converter as a volume at normal conditions (273.15 K, 101 325 Pa, ideal gas)", unit: "m3/h" },
      { sym: "\\mathrm{SV}", means: "the declared space velocity, quoted on the normal gas volume", unit: "1/h" },
    ],
    note: "In the engine: src/postProcessing/sizing/VesselSize.cpp (the `spaceVelocity` branch) evaluates the relation for tutorials/steady/reactors/ammoniaReactor03_equilibriumApproach (declared `spaceVelocity` and `spaceVelocityBasis normal`) and ammoniaReactor04_kineticSizing (outerDict path `converter.approach_K`, value 5 K).",
  },
  {
    n: 8,
    title: "Choupo at each stage",
    body: "The natural home of the engine is feasibility: a converged heat and material balance, a specification sheet per sized item, an "
      + "equipment-factored {@capital-cost|capital cost} and a discounted-{@cash-flow|cash-flow} appraisal, which is what a Class 4 estimate is made of. Above and below that "
      + "it serves part of each stage, and the table below states which part. A kinetic bed whose volume the engine solves, and exchangers "
      + "designed tube by tube, are FEED-level process work. The capital cost beside them is still factored from an equipment list, which is the "
      + "method of Class 4. Individual process items solved at FEED-like fidelity do not make the project definition FEED: the class follows the "
      + "maturity of the whole multidisciplinary definition and estimating basis. A FEED package holds what a simulator does not produce: approved "
      + "piping and instrument diagrams, mechanical datasheets, relief studies, hydraulics and line sizing, and later vendor quotations.",
    note: "In the engine: each stage case declares `estimateClass 4` and `accuracyBand ( -30 50 )` in its system/postDict, as the author's statement of the definition reached, not as a consequence of the stage.",
  },
];

export const FEL_LIMITS: readonly LessonLimit[] = [
  {
    id: "independent",
    title: "Independence of the two errors",
    body: "The decision chart draws the bands of two options as if their errors were independent. Options estimated by the same team, on the same basis "
      + "and with the same method share much of their error, so their difference can be known better than either total. The comparison of bands is the "
      + "cautious reading; the estimate of the difference is made directly, item by item where the options differ.",
  },
  {
    id: "not-a-risk-analysis",
    title: "Class bands and risk analysis",
    body: "The standard states that the range of a specific project comes from a risk analysis of that project and is never pre-determined. The chapter draws "
      + "the corners of the table so that their shape can be seen; the position of a project inside the box is a separate determination.",
  },
  {
    id: "points",
    title: "Point estimates of the figures",
    body: "The starting values of the controls are round numbers chosen to make the arithmetic visible, not the cost of any plant. No price or cost of a real "
      + "project is curated in this repository. The fixed capitals of the stage cases are the engine's results on the cases' own, declared inputs.",
  },
  {
    id: "stage-cases",
    title: "Stage cases as designs",
    body: "The three green-ammonia cases differ in detail of design as well as in stage: the feasibility case prices duties only, the basic-design case "
      + "adds the converter beds and the exchanger network. Their fixed capitals differ by the added detail, and the ratio of two of them is not the ratio "
      + "of two estimates of one design.",
  },
  {
    id: "practice",
    title: "Practice between owners",
    body: "Every large operator runs a stage-gate process under its own names, with its own gates and deliverables. What is common is the shape: the "
      + "definition matures, the estimate narrows, and the model fidelity follows the definition.",
  },
  {
    id: "provenance",
    title: "Provenance of the quotations",
    body: "The passages of AACE 18R-97 are quoted from the research record docs/design/how-a-process-design-is-staged.md, which transcribes them from the "
      + "2005 and 2020 revisions; the textbook chapter cited for the classes is named by chapter, and its equations are not reproduced.",
  },
];

/** The problems at the foot of the chapter.  The first six keep the ids of
 *  the earlier questions; the rest are quantitative, each with its answer. */
export const FEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "fel-and-feed", steps: [1],
    q: "How are FEL and FEED related?",
    options: [
      "They are two names for the same thing, used by rival schools",
      "FEED comes first; FEL is the detailed design that follows it",
      "FEL is the owner's stage-gate governance of the early project; FEED is the engineering work done inside its last front-end stage",
    ],
    correct: 2,
    feedback: "FEL is the frame: a stage of work, then a gate at which the owner decides whether to spend more. FEED, front-end engineering design or "
      + "basic engineering, is the engineering inside its last front-end stage (section Stages and gates).",
  },
  {
    id: "which-numbering", steps: [2],
    q: "A document states that a study is at FEL 1. What follows?",
    options: [
      "It is a concept screen",
      "Little, until the numbering that the document uses is known",
      "It is a feasibility study",
      "It carries a Class 1 estimate",
    ],
    correct: 1,
    feedback: "One family of sources counts FEL 0 to FEL 4 and other owners count three front-end stages, so FEL 1 is a feasibility study in one company "
      + "and a concept screen in another. The estimate class is AACE's scale, a different one again (section Numbering of the stages).",
    origins: ["reference"],
  },
  {
    id: "range-of-ranges", steps: [3, 4],
    q: "What is the accuracy of a Class 4 estimate?",
    options: [
      "Exactly -30 % / +50 %",
      "A range of ranges: a low side somewhere in -15 to -30 % and a high side somewhere in +20 to +50 %, placed by the risk analysis of the project",
      "Better than that of any Class 5 estimate, on any project",
    ],
    correct: 1,
    feedback: "The standard gives each class a box, not a number, and the position of a project in it is a property of the project. The boxes overlap: a "
      + "Class 5 estimate for one project may be as accurate as a Class 3 for another. Where a case declares no band the engine reports the pessimistic "
      + "corner of the class and announces it (section Range of ranges and overlap of classes).",
    origins: ["reference"],
  },
  {
    id: "overlapping-bands", steps: [6],
    q: "The cost bands of two options overlap. Does that make the two options indistinguishable?",
    options: [
      "Yes: no decision can be taken until the bands separate",
      "Yes, unless one option costs more than twice the other",
      "No: separated bands are sufficient to decide, not necessary",
    ],
    correct: 2,
    feedback: "A class range is not a distribution; the errors of two options estimated on one basis are correlated and cancel in the difference; and "
      + "most decisions rest on expected cost and risk. Separated bands guarantee the order for every value inside both bands; they are not the only "
      + "route to a decision (section Separation of two estimates).",
    origins: ["page"],
  },
  {
    id: "size-more-than-once", steps: [7],
    q: "When is the volume of a reactor decided?",
    options: [
      "Once, by the kinetic model, at the start of the project",
      "Only in detailed design, by the vendor",
      "More than once: from a space velocity, then from an integrated rate law, then by the licensor or catalyst supplier",
      "Once, by the space velocity, and not revisited",
    ],
    correct: 2,
    feedback: "At concept no item is sized; the first per-item size comes with the equipment-factored estimate of feasibility. The ammonia ladder shows a "
      + "converter sized from a declared space velocity and then a bed solved on the rate law, which refines a size already produced (section Sizing of "
      + "equipment at each stage).",
  },
  {
    id: "choupo-class", steps: [8],
    q: "A case solves a kinetic bed and designs its exchangers tube by tube. What class is the capital cost it prints?",
    options: [
      "Class 3, because the process work is FEED-level",
      "Class 1, because the engine computed it",
      "A study, Class-4-type estimate: the cost is still factored from an equipment list",
    ],
    correct: 2,
    feedback: "Individual process items solved at FEED-like fidelity do not make the project definition FEED. The class follows the maturity of the whole "
      + "multidisciplinary definition and estimating basis, not the rigour of one process model (section Choupo at each stage).",
    origins: ["reference"],
  },
  {
    id: "band-class-5", steps: [3],
    q: "A Class 5 estimate of 50 M€ is taken at the pessimistic corner of its range (-50 %, +100 %). Between which costs does the band lie?",
    options: [
      "25 to 100 M€",
      "30 to 75 M€",
      "40 to 65 M€",
      "25 to 150 M€",
    ],
    correct: 0,
    feedback: "C(1+L) = 50(1 - 0.50) = 25 M€ and C(1+H) = 50(1 + 1.00) = 100 M€. The band is not symmetric about the point estimate (section Estimate classes).",
    origins: ["page"],
  },
  {
    id: "separating-ratio-class-3", steps: [3, 6],
    q: "What ratio of costs must two options exceed before the optimistic corner of Class 3 (-10 %, +10 %) separates their bands?",
    options: [
      "1.10",
      "1.22",
      "1.67",
      "2.14",
    ],
    correct: 1,
    feedback: "(1 + H)/(1 + L) = 1.10/0.90 = 1.22. The pessimistic corner of Class 4 (-30 %, +50 %) requires 1.5/0.7 = 2.14 (section Separation of two estimates).",
    origins: ["page"],
  },
  {
    id: "high-range-multiplied", steps: [4, 6],
    q: "The high range of Class 4 at the pessimistic corner is multiplied by 2 for a weak project system. What ratio of costs is then needed to separate two bands?",
    options: [
      "2.14",
      "3.57",
      "1.43",
      "2.86",
    ],
    correct: 3,
    feedback: "The multiplier acts on the high side only: H = 2(0.50) = 1.00 and L = -0.30, so the ratio is 2.00/0.70 = 2.86, against 2.14 with the range as printed "
      + "(sections Range of ranges and overlap of classes and Separation of two estimates).",
    origins: ["page"],
  },
  {
    id: "correlated-difference", steps: [6],
    q: "Two totals have equal uncertainty σ and their errors are correlated with ρ = 0.75. What is the uncertainty of their difference?",
    options: [
      "1.41 σ",
      "0.50 σ",
      "0.71 σ",
      "0.25 σ",
    ],
    correct: 2,
    feedback: "σ_D = σ√(2(1 - ρ)) = σ√0.5 = 0.71 σ. At ρ = 0 it is 1.41 σ and at ρ = 1 it is zero (section Separation of two estimates).",
    origins: ["page"],
  },
  {
    id: "stage-capital-ratio", steps: [8],
    q: "The fixed capital of the basic-design case is 1.50 times that of the 150 bar feasibility case. Do the Class 4 pessimistic bands (-30 %, +50 %) of the two separate?",
    options: [
      "Yes: the ratio exceeds 1.43",
      "No: the ratio is below 2.14, and the cases differ in detail of design as well",
      "Yes: the ratio exceeds 1.0",
    ],
    correct: 1,
    feedback: "Separation requires a ratio above 1.5/0.7 = 2.14; 1.50 does not reach it. The reference case, 2.87 times the feasibility case, does. The three cases "
      + "differ in the detail of the design, so the comparison is of two designs, not of two estimates of one (section Choupo at each stage).",
    origins: ["engine", "page"],
  },
];
