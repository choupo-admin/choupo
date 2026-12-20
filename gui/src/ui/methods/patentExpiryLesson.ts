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
  Patent expiry and generic entry -- the lesson (commission C195; a handbook
  chapter since C535).

  THE TASK, in one sentence (CLAUDE.md section 10): a student in a
  pharmaceutical plant-design group, whose business case is a generic entrant
  at loss of exclusivity, must decide what volume and what price per year the
  plant's economics should read, and how much of the revenue is at risk if
  the entry is late or the price falls further; the theory (discounting) is
  the economics chapter of the Theory Guide, `ch:economics`.

  Every statement about the engine or the case cites where it was read:
  `rampUp`, `projectLife`, `discountRate`, `streamFactor fromBatchPlan` and
  the single `price` of a product are the grammar of system/postDict and
  constant/economics of tutorials/batch/plant/apalutamide01_tablets
  (src/postProcessing/EconomicsPass.cpp reads `rampUp` as a production
  fraction of the first operating years, each in [0, 1]).  Every number
  about the market is in patentExpiryMath.ts with its origin word, and the
  sources actually read are PATENT_SOURCES there.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const PATENT_NOT_ADVICE =
  "This chapter is not a freedom-to-operate analysis and gives no legal advice.  "
  + "Whether a generic may be sold on a given date depends on patents, "
  + "supplementary protection certificates, data and market exclusivity and "
  + "litigation in each country, and only a patent attorney's reading of the "
  + "claims can say.  The apalutamide dossier itself lists the European "
  + "counterparts and their certificates as not verified (section 3.6).";

export const PATENT_OPENING =
  "When the patents, supplementary certificates and regulatory protection of a medicine end, generic producers enter, the price falls "
  + "and the volume moves from the originator to the generics. A plant built for that market sells \\(N_j\\) tablets at the price "
  + "\\(p_j\\) in operating year \\(j\\), so its revenue is \\(R_j=N_j\\,p_j\\); the economics block of a case reads the volume as a fraction "
  + "\\(u_j\\) of the design production and the price as one constant \\(p^{*}\\). This chapter computes \\(N_j\\) and \\(p_j\\) from declared "
  + "curves (generic price ratio against the number of producers or against time, generic share against time, the producers on the "
  + "market, the newcomer's share of the generic volume), derives the pair \\(u_j\\) and \\(p^{*}\\) the case can hold, and sets the "
  + "engine's appraisal of a plant with a ramp-up beside those relations. Every curve point is marked stated, when a published "
  + "study gives it, or assumed. The chapter is not a freedom-to-operate analysis; the limits are listed at its end.";

export const PATENT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Market volume before loss of exclusivity",
    body: "While a patent, a certificate or a regulatory protection holds, the originator is the only seller and sets the price; when "
      + "the last of them ends, generics enter. Loss of exclusivity for a generic is set by the compound patent with its extensions "
      + "(a patent term restoration in the United States, a supplementary protection certificate in the European Union) and by data and "
      + "market protection, which may end earlier or later; a generic that does not copy a protected formulation is not held by that "
      + "patent family at all. The date is therefore an input of the chapter and not a property of the molecule. The apalutamide case "
      + "declares the dispersion claimed by US 12,303,493 B2 with an anticipated expiry on 3 December 2035 (an assumption by Google "
      + "Patents, not a legal conclusion), and lists the European counterparts and their certificates as not verified. The plant is "
      + "built to launch when exclusivity ends, and year 0 of its {@cash-flow|cash flow} is that launch. The first generic entry follows loss of "
      + "exclusivity by a lag, more than seven months on average in the European Commission's sector inquiry (EC 2009, p. 2). "
      + "The volume the market consumes before that date is the originator's annual net sales in the market divided by its net "
      + "ex-factory price per tablet; it is held constant in this chapter, because the volume response to a lower price is not modelled.",
    formula: String.raw`V_0=\frac{S_0}{P_0}`,
    where: [
      { sym: "V_0", means: "volume of the molecule the market consumes before loss of exclusivity", unit: "tablets per year" },
      { sym: "S_0", means: "the originator's annual net sales in the market before loss of exclusivity", unit: "EUR per year" },
      { sym: "P_0", means: "the originator's net ex-factory price per tablet before loss of exclusivity", unit: "EUR per tablet" },
    ],
  },
  {
    n: 2,
    title: "Generic price ratio",
    body: "A generic enters below the originator's price and falls further as rivals arrive. Two published readings index the ratio "
      + "\\(\\rho\\) of the generic price to the originator's price before loss of exclusivity. The first indexes it by the number of "
      + "generic producers: the median generic price of the United States FDA study was 39 % below the brand's pre-entry price with one "
      + "producer, 54 % with two, 79 % with four and more than 95 % with six or more (Conrad and Lutter 2019, p. 2; manufacturer-level "
      + "prices of retail-channel drugs, entries of 2015-2017). The second indexes it by the years since the first generic entry: in the "
      + "European Commission's sector inquiry generics entered about 25 % below the originator's price and were 40 % below it after two "
      + "years (EC 2009, p. 1; an average over medicines, entries of 2000-2007). The two readings differ widely at four producers, and "
      + "neither is a forecast for one product: the launch price is a range that depends on the number of rivals. A point a study states "
      + "is marked stated; a point interpolated, extended or chosen is marked assumed with its reason. Between two points the curve is "
      + "read piecewise linearly and is held at its first and last values. A depth factor \\(f\\) multiplies the ratio to stress the erosion.",
    formula: String.raw`p = P_0\,\rho\,f`,
    where: [
      { sym: "p", means: "the generic's net ex-factory price per tablet", unit: "EUR per tablet" },
      { sym: "P_0", means: "the originator's net ex-factory price per tablet before loss of exclusivity", unit: "EUR per tablet" },
      { sym: "\\rho", means: "generic price divided by the originator's price before loss of exclusivity, read from the chosen curve" },
      { sym: "f", means: "depth factor of the sensitivity: 1 follows the curve, 0.5 makes every price half the curve's" },
    ],
  },
  {
    n: 3,
    title: "Generic share and the newcomer's volume",
    body: "The generics' share of the molecule's volume grows after the first entry: about 30 % at the end of the first year and 45 % "
      + "after two (EC 2009, p. 2). The curve \\(G\\) is cumulative and read at the end of each year, so the share during market year "
      + "\\(k\\) is the mean of its two ends (the trapezoid of the cumulative curve). The study states nothing later, so the points after "
      + "year two are an illustration chosen for this chapter and marked assumed. The generic volume is shared among the producers on "
      + "the market; the default is an equal split among the producers, because no study read states a share by entrant for a product "
      + "class, and the split is a curve that can be edited. The newcomer sells what the market gives it, up to the plant's design production.",
    formula: String.raw`g_k=\frac{G(k-1)+G(k)}{2}\qquad N_j=\min\!\big(V_0\,g_k\,w(n_k),\;Q\big)`,
    where: [
      { sym: "g_k", means: "generic share of the molecule's volume, averaged over market year k" },
      { sym: "G", means: "cumulative generic share at the end of a market year (the curve)" },
      { sym: "k", means: "market year: years since the first generic entry, 1 for the first twelve months" },
      { sym: "N_j", means: "tablets the plant sells in operating year j", unit: "tablets per year" },
      { sym: "j", means: "operating year of the cash flow, 1 to the project life (year 0 is the launch)" },
      { sym: "V_0", means: "volume of the molecule the market consumes before loss of exclusivity", unit: "tablets per year" },
      { sym: "w", means: "the newcomer's share of the generic volume, a curve of the number of producers" },
      { sym: "n_k", means: "generic producers on the market in year k, the newcomer included" },
      { sym: "Q", means: "the plant's design production", unit: "tablets per year" },
      { sym: "t", means: "time since the first generic entry, within market years k - 1 to k" },
      { sym: "d", means: "years between the first generic entry and the launch of the newcomer" },
    ],
    derivation: [
      { step: "If the cumulative share rises linearly within a year, the share sold during the year is the mean of the values at its two ends.",
        eq: String.raw`g_k=\int_{k-1}^{k}G(t)\,\mathrm{d}t=\frac{G(k-1)+G(k)}{2}` },
      { step: "A plant launching d years after the first entry has its first operating year in market year d + 1, so operating year j is market year k = d + j.",
        eq: String.raw`k=d+j` },
    ],
  },
  {
    n: 4,
    title: "Revenue and present value",
    body: "The revenue of operating year \\(j\\) is the product of what is sold and the price it is sold at. The cash flow of a case is "
      + "discounted to the launch, year 0, at the {@discount-rate|discount rate} over the project life \\(L\\). Discounting to the launch gives every "
      + "case the same starting date, so a late entrant and an on-time one compare on a common date only when both are brought to the "
      + "first generic entry, which the present value \\(\\mathrm{PV}_{e}\\) does. The sensitivities of Example 5 each move one input from "
      + "the base on the same curves: the launch one or two years later, and the price ratio multiplied by a depth factor. They are "
      + "readings of the model and carry no probability.",
    formula: String.raw`R_j = N_j\,p_j\qquad \mathrm{PV}=\sum_{j=1}^{L}\frac{R_j}{(1+i)^{j}}\qquad \mathrm{PV}_{e}=\frac{\mathrm{PV}}{(1+i)^{d}}`,
    where: [
      { sym: "R_j", means: "revenue of operating year j", unit: "EUR per year" },
      { sym: "N_j", means: "tablets the plant sells in operating year j", unit: "tablets per year" },
      { sym: "p_j", means: "net ex-factory price per tablet in operating year j", unit: "EUR per tablet" },
      { sym: "\\mathrm{PV}", means: "present value of the revenues at the launch (year 0)", unit: "EUR" },
      { sym: "L", means: "operating years of the project (the case's projectLife)" },
      { sym: "i", means: "discount rate (the case's discountRate)" },
      { sym: "d", means: "years between the first generic entry and the launch of the newcomer" },
      { sym: "\\mathrm{PV}_{e}", means: "the same revenues brought back to the first generic entry", unit: "EUR" },
    ],
    derivation: [
      { step: "A sum due d years after the first entry and discounted from there at rate i is worth, at the first entry, its value at the launch divided by the factor of the d years between them.",
        eq: String.raw`\mathrm{PV}_{e}=\mathrm{PV}\,(1+i)^{-d}` },
    ],
  },
  {
    n: 5,
    title: "The ramp-up list and the single price of the case",
    body: "The economics block of a case does not model a market. It reads a production in kilograms of packaged tablets a year (the batch "
      + "plan's production), a fraction of that production reached in each of the first operating years (`rampUp`, each between 0 and 1, "
      + "one entry per year, 1 afterwards), and one price per kilogram for the whole life (`price` in constant/economics). The engine "
      + "discounts year \\(t\\) by \\((1+i)^{-t}\\) with year 0 at the end of construction, scales revenue and variable costs by the "
      + "production fraction, and invests the {@working-capital|working capital} in full at year 0, so the working capital does not follow the ramp-up. "
      + "A price that falls year by year cannot be written in that grammar. The volume profile is carried by the list \\(u_j=N_j/Q\\). "
      + "The single price must reproduce the present value of the revenue of the falling price for the same volumes, which makes it the "
      + "discounted-volume-weighted mean of the yearly prices. It differs from the volume-weighted mean of the yearly prices, because "
      + "the early years, when the price is highest, are discounted least and so weigh more. It is the right constant only for the "
      + "discount rate used in computing it.",
    formula: String.raw`u_j=\frac{N_j}{Q}\qquad p^{*}=\frac{\sum_{j} N_j\,p_j\,(1+i)^{-j}}{\sum_{j} N_j\,(1+i)^{-j}}`,
    where: [
      { sym: "u_j", means: "the rampUp entry of operating year j: the fraction of the design production sold" },
      { sym: "N_j", means: "tablets the plant sells in operating year j", unit: "tablets per year" },
      { sym: "Q", means: "the plant's design production", unit: "tablets per year" },
      { sym: "p^{*}", means: "the constant price that gives the same present value as the falling prices, for the same volumes", unit: "EUR per tablet" },
      { sym: "p_j", means: "net ex-factory price per tablet in operating year j", unit: "EUR per tablet" },
      { sym: "j", means: "operating year of the cash flow, 1 to the project life (year 0 is the launch)" },
      { sym: "i", means: "discount rate (the case's discountRate)" },
    ],
    derivation: [
      { step: "The present value of the revenue of the falling price is the sum of the discounted yearly revenues.",
        eq: String.raw`\mathrm{PV}=\sum_{j} N_j\,p_j\,(1+i)^{-j}` },
      { step: "The same volumes sold at one constant price p* have the present value p* times the discounted volume.",
        eq: String.raw`\mathrm{PV}^{*}=p^{*}\sum_{j} N_j\,(1+i)^{-j}` },
      { step: "Equating the two present values and solving for p* gives the discounted-volume-weighted mean of the prices.",
        eq: String.raw`p^{*}=\frac{\mathrm{PV}}{\sum_{j} N_j\,(1+i)^{-j}}` },
    ],
  },
];

export const PATENT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "rampup-meaning",
    q: "In the case's economics, what does an entry of `rampUp` mean?",
    options: [
      "The fraction of the design production reached in that operating year",
      "The price in that operating year, as a fraction of the launch price",
      "The share of the molecule's market won in that year",
      "The discount factor applied to that year",
    ],
    correct: 0,
    feedback: "It is the fraction of the design production sold in that "
      + "year, between 0 and 1; the economics scales revenue and the "
      + "variable costs with it. The grammar carries no price "
      + "by year, which is why one constant price accompanies the list.",
    steps: [5],
  },
  {
    id: "stated-assumed",
    q: "A point on a price curve is marked assumed. What does that mark state?",
    options: [
      "The study measured it but with a large error",
      "It was taken from a commercial database",
      "The point was interpolated, extended or chosen, with a reason given; the study read does not state that number",
      "It has been checked against the product class",
    ],
    correct: 2,
    feedback: "`stated` means a published study read gives that "
      + "very number, with its page. `assumed` is everything else: a "
      + "straight line between two stated points, a plateau, an equal "
      + "split. None is presented as literature.",
    steps: [2, 3],
    origins: ["assumption"],
  },
  {
    id: "two-curves",
    q: "The US curve by number of producers and the EU curve by time give different prices at four producers. What follows?",
    options: [
      "One of the studies is wrong and is discarded",
      "The average of the two is exact",
      "The launch price is a range that depends on the market and the product, so a report states which curve it uses and shows the other as a sensitivity",
      "The EU curve applies only to antibiotics",
    ],
    correct: 2,
    feedback: "They measure different things in different markets and "
      + "years: US medians (manufacturer-level and invoice prices) by entrants, an EU average of "
      + "medicines by time. Neither is a forecast for one tablet. The "
      + "choice and its reason are stated, and the sensitivity shows what the "
      + "other curve gives.",
    steps: [2],
  },
  {
    id: "late-entry",
    q: "An entrant launches one year late. Discounted to its own launch, the revenue is almost unchanged, yet the entrant is worse off. Why?",
    options: [
      "The table has a rounding error",
      "The price rises when the entrant is late",
      "A late entrant meets a market already shared among more producers, and only revenue brought to the same date, the first generic entry, shows the loss",
      "The discount rate changes with the date",
    ],
    correct: 2,
    feedback: "Discounting to the launch makes every case start at year "
      + "0, so lateness disappears from the number. With both "
      + "revenue streams brought to the first generic entry, the late one is "
      + "discounted for the year it waited, which is the second present value in Example 5.",
    steps: [4],
  },
  {
    id: "not-fto",
    q: "The default loss-of-exclusivity date of the apalutamide case is 3 December 2035. Does the date establish that a generic may lawfully be sold from then?",
    options: [
      "Yes, patent expiry is the only barrier",
      "No: it is the case's declared assumption; counterparts, certificates and litigation in each country decide, and the dossier lists them as not verified",
      "Yes, if the EC curve is selected",
      "No, because the date is a US date and Europe has no patents",
    ],
    correct: 1,
    feedback: "The date is Google Patents' anticipated expiry of one US "
      + "patent, an assumption by that service. European patents, "
      + "supplementary protection certificates and data protection can "
      + "all move the date, and only a patent attorney's reading of the "
      + "claims can say. The chapter is not a freedom-to-operate analysis.",
    steps: [1],
    origins: ["reference"],
  },
  {
    id: "volume-v0",
    q: "A medicine's originator has net sales of 500 million EUR a year at a net price of 10 EUR a tablet. What volume does the market consume?",
    options: [
      "5 million tablets a year",
      "0.02 million tablets a year",
      "500 million tablets a year",
      "50 million tablets a year",
    ],
    correct: 3,
    feedback: "V_0 = S_0 / P_0 = 500 x 10^6 EUR / 10 EUR = 50 x 10^6 tablets a year.",
    steps: [1],
  },
  {
    id: "share-year-two",
    q: "The market consumes 48 million tablets a year; the cumulative generic share is 0.30 at the end of market year 1 and 0.45 at the end of year 2; three producers split the generic volume equally in year 2. What does the newcomer sell in market year 2?",
    options: [
      "7.2 million tablets",
      "6.0 million tablets",
      "21.6 million tablets",
      "4.8 million tablets",
    ],
    correct: 1,
    feedback: "g_2 = (0.30 + 0.45)/2 = 0.375 and w = 1/3, so N = 48 x 0.375 / 3 = 6.0 million tablets. The end-of-year value 0.45 alone would give 7.2 million.",
    steps: [3],
  },
  {
    id: "pv-first-entry",
    q: "The revenues of a newcomer that launches two years after the first generic entry have a present value of 100 million EUR at its launch, at a discount rate of 10 %. What is their present value at the first generic entry?",
    options: [
      "121.0 million EUR",
      "100.0 million EUR",
      "90.9 million EUR",
      "82.6 million EUR",
    ],
    correct: 3,
    feedback: "PV_e = PV (1 + i)^-d = 100 / 1.1^2 = 82.64 million EUR. Dividing by 1.1 once gives 90.9, the value one year before the launch.",
    steps: [4],
  },
  {
    id: "pstar-two-years",
    q: "A plant sells 2 million tablets in year 1 at 6 EUR and 4 million in year 2 at 3 EUR; the discount rate is 10 %. What single price over the same volumes has the same present value of revenue?",
    options: [
      "4.50 EUR, the mean of the two prices",
      "4.00 EUR, the volume-weighted mean of the prices",
      "4.06 EUR, the discounted-volume-weighted mean",
      "3.00 EUR, the final price",
    ],
    correct: 2,
    feedback: "p* = (2 x 6 / 1.1 + 4 x 3 / 1.21) / (2 / 1.1 + 4 / 1.21) = 20.826 / 5.124 = 4.065 EUR. The undiscounted volume-weighted mean, (12 + 12) / 6 = 4.00, gives the early expensive year less weight than discounting does.",
    steps: [5],
  },
];

export const PATENT_LIMITS: readonly LessonLimit[] = [
  {
    id: "not-fto",
    title: "Freedom to operate",
    body: PATENT_NOT_ADVICE,
  },
  {
    id: "curves",
    title: "Curve provenance",
    body: "The price curves come from two studies of other medicines in "
      + "other years; the generic volume share is stated for the first "
      + "two years only; the number of rivals and the newcomer's share "
      + "carry no source and are marked assumed. A commercial database "
      + "would give a curve for a given product class; its figures cannot "
      + "be redistributed here, so the chapter ships none. The curve a report defends is the one it cites itself. "
      + "The two published studies were read online on 2026-11-01.",
  },
  {
    id: "frozen-market",
    title: "Constant market volume",
    body: "Lower prices raise the volume in practice, and the originator "
      + "cuts its price, launches an authorised generic or switches "
      + "patients to a new formulation; the model includes none of that. "
      + "The originator's price also falls after entry (EC 2009 says so "
      + "without a figure), which is why the generic's price ratio is "
      + "taken against the originator's price before loss of exclusivity.",
  },
  {
    id: "grammar",
    title: "One price in the case's grammar",
    body: "The single price reproduces the present value of the falling "
      + "revenue at the discount rate it was computed for. Changing the discount "
      + "rate in the case breaks the equivalence; undiscounted "
      + "totals, taxes and the working capital, which does not follow "
      + "the ramp-up, are not reproduced exactly. The pair is recomputed with the "
      + "case's own rate.",
  },
  {
    id: "engine-example",
    title: "Witness plant of the engine examples",
    body: "Examples 6 and 7 run the bundled ammonia plant with a three-year construction and a two-year ramp-up, because it is the shipped "
      + "case that declares `rampUp`; its price and volume are not the tablet plant's. The price schedule applied to it is the "
      + "price-ratio profile of the model above, held at its last value after year 10. The check concerns the engine's revenue, "
      + "discount and ramp-up arithmetic, not the plant's merit.",
  },
];
