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
  The quiz of the chapter `chemical-competition` (BACKLOG C1000 slice K1).  Every
  keyed answer is COMPUTED here from the facts module (no typed key): the right
  option is the one the page functions produce, the distractors are the
  neighbouring values of the same kind.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import {
  industry, marginal, marketPrice, verdict, verdictCounts, PRODUCERS, LUMP_ID, PUBLIC_PRICE, producerById, scaleExponent, costShares, indexedPrice,
  deliveredCost, regionOrder, tradeEquilibrium, DEMAND1_KNOB, DEMAND2_KNOB, FREIGHT_KNOB, DUTY_KNOB, royaltyPerYear,
} from "./chemicalCompetitionFacts.js";

const f4 = (x: number): string => x.toFixed(4);
/** The options with the key put at a position that does not give it away (a fixed rotation by the question's number). */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}

/** The demand of the first question and the price of the second, declared by the page. */
export const QUIZ_DEMAND = 2500;
export const QUIZ_PRICE = 0.575;
export const QUIZ_LUMP_DEMAND = 2300;

export function competitionQuiz(): QuizQuestion[] {
  const all = industry(true), rest = industry(false);
  const m = marginal(all, QUIZ_DEMAND);
  if (m === "short") throw new Error("quiz demand above the capacity");
  const ids = all.map((p) => p.id);
  const at = ids.indexOf(m.id);
  const q1 = place(m.id, [ids[at - 1]!, ids[at + 1] ?? ids[at - 2]!, ids[0]!].filter((x, i, a) => x !== m.id && a.indexOf(x) === i), 1);
  const before = marketPrice(rest, QUIZ_LUMP_DEMAND)!, after = marketPrice(all, QUIZ_LUMP_DEMAND)!;
  const q2 = place(`It falls from ${f4(before)} to ${f4(after)} EUR/kg`,
    [`It rises from ${f4(after)} to ${f4(before)} EUR/kg`, `It stays at ${f4(before)} EUR/kg`, `It falls to the full cost of producer ${LUMP_ID}`], 2);
  const loss = PRODUCERS.filter((p) => verdict(p, QUIZ_PRICE) === "cashLoss").map((p) => p.id).sort().join(", ");
  const all8 = PRODUCERS.map((p) => p.id).sort();
  const q3 = place(loss, [all8.slice(0, 2).join(", "), PRODUCERS.filter((p) => verdict(p, QUIZ_PRICE) === "earns").map((p) => p.id).join(", ") || "none", all8.join(", ")]
    .filter((x, i, a) => x !== loss && a.indexOf(x) === i), 0);
  const earns = verdictCounts(all, PUBLIC_PRICE).earns;
  const words = ["none", "one", "two", "all eight"];
  const q4 = place(words[earns]!, words.filter((w) => w !== words[earns]), 0);
  const n = scaleExponent(0.5, 1), nTxt = n.toFixed(2);
  const q5 = place(nTxt, ["0.60", "1.00", (n + 0.25).toFixed(2)].filter((x, i, a) => x !== nTxt && a.indexOf(x) === i), 2);
  const sh = costShares(), top = sh.reduce((a, b) => (b.share > a.share ? b : a));
  const q6 = place(top.label, sh.filter((s) => s.label !== top.label).map((s) => s.label), 0);
  const IDX_Q = { h: 2.8, share: 1 };
  const px = indexedPrice(IDX_Q.h, IDX_Q.share), p0 = indexedPrice(1.7, 0), pf = indexedPrice(IDX_Q.h, 0);
  const q7 = place(px.toFixed(4), [p0.toFixed(4), (px + 0.1).toFixed(4), (px * 1.23).toFixed(4)].filter((x, i, a) => x !== px.toFixed(4) && a.indexOf(x) === i), 3);
  const q8 = place("The ammonia plant, which pays for gas it does not take", ["The supplier of the gas, which delivers less than it is paid for",
    "The customers of the ammonia", "Neither: a clause removes the volume risk"], 1);
  const a = producerById("A"), fr = FREIGHT_KNOB.def, du = DUTY_KNOB.def;
  const dc = deliveredCost(a.cash, fr, du);
  const q9 = place(dc.toFixed(4), [(a.cash + fr / 1000).toFixed(4), (a.cash * (1 + du) + fr / 1000).toFixed(4), (a.cash * (1 + du)).toFixed(4)]
    .filter((x, i, arr) => x !== dc.toFixed(4) && arr.indexOf(x) === i), 0);
  const tr = tradeEquilibrium(regionOrder(1), regionOrder(2), DEMAND1_KNOB.def, DEMAND2_KNOB.def, fr, du);
  const parityText = "The import parity: the delivered cost of the marginal exporter", localText = "Its own marginal producer";
  const q10 = place(tr.setBy === "import parity" ? parityText : localText, [tr.setBy === "import parity" ? localText : parityText,
    "The public price of the case", "The full cost of the cheapest producer"], 1);
  const royalty = royaltyPerYear();
  const q11 = place(`${(royalty / 1e3).toFixed(0)} kEUR per year for the years of the window`, [`${(royalty * 6 / 1e3).toFixed(0)} kEUR per year for the life of the plant`,
    "Nothing: the allowance of the costing method replaces it", `${(royalty / 2e3).toFixed(0)} kEUR per year for the years of the window`], 0);
  return [
    { id: "marginal-producer", steps: [3], q: `At a demand of ${QUIZ_DEMAND} kt/yr, which producer of the curve is the marginal producer?`, ...q1,
      feedback: "The marginal producer is the first one, in order of cash cost, at which the running sum of the capacities reaches the demand; its cash cost is the price of the constructed market." },
    { id: "lump", steps: [6], q: `Producer ${LUMP_ID} starts while the demand stays at ${QUIZ_LUMP_DEMAND} kt/yr.  What happens to the price of the constructed market?`, ...q2,
      feedback: "The lump moves the demand line to a cheaper step of the curve: the marginal producer changes, and the price is its cash cost.  The industry operating rate falls with it." },
    { id: "cash-loss", steps: [2, 4], q: `At a price of ${QUIZ_PRICE} EUR/kg, which producers run while losing cash (the price lies between their direct variable cost and their cash cost)?`, ...q3,
      feedback: "A producer between its short-run floor and its cash cost still runs and loses cash; below the floor it stops, and above the cash cost it covers its running cost." },
    { id: "public-price", steps: [5], q: "At the public price of the case, how many of the eight constructed producers earn their full cost?", ...q4,
      feedback: "The public price lies below the full cost of every producer of the curve: the cheapest covers its cash cost only, the others run at a cash loss or stop.  The reading is about the construction, not about the industry." },
    { id: "capital-exponent", steps: [7], q: "From the fixed capital of the plants at half and at the shipped scale, what capital exponent does the costing method give?", ...q5,
      feedback: "The exponent is the logarithm of the capital ratio over the logarithm of the scale ratio.  It lies above the rule of thumb, and the engine's own announcements of cost correlations used outside their fitted sizes are on the card." },
    { id: "variable-share", steps: [8], q: "Which of the three cases has the largest variable share of its yearly cost in the break-even appraisal?", ...q6,
      feedback: "The share is the variable cost over the variable plus the fixed cost of the same method.  Where the feedstock decides, the variable share is large; where the plant decides, it is small." },
    { id: "formula-price", steps: [10], q: `A formula passes the whole hydrogen cost per kilogram of product through to the price (share one), from a base of ${p0.toFixed(4)} EUR/kg at the lowest hydrogen cost.  What is the quoted price at a hydrogen cost of ${IDX_Q.h} EUR/kg?`, ...q7,
      feedback: `The price is the base plus the share times the hydrogen bought per kilogram of product times the rise of the hydrogen cost; a fixed price would stay at the base, ${pf.toFixed(4)} EUR/kg at this hydrogen cost, whatever the hydrogen costs.` },
    { id: "take-or-pay", steps: [10], q: "A take-or-pay clause stands on the hydrogen and the nitrogen bought over the fence.  Who carries the volume risk it moves?", ...q8,
      feedback: "The clause protects the seller of the feed: the buyer pays for a minimum quantity whether or not it is taken, so the volume risk goes to the ammonia plant." },
    { id: "delivered-cost", steps: [11], q: `Producer A ships to the other region at ${fr} EUR per tonne with a duty of ${(du * 100).toFixed(0)} % on the customs value.  What is its delivered cost?`, ...q9,
      feedback: "The duty applies to the customs value, the cash cost plus the freight: (cash cost + freight) x (1 + duty)." },
    { id: "import-parity", steps: [11], q: "At the default demands, freight and duty of the geography card, what sets the price of the region that imports?", ...q10,
      feedback: "When trade flows and the importer's local producers are displaced, the price is the delivered cost of the marginal exporter, the import parity; otherwise the importer's own marginal producer sets it." },
    { id: "royalty-row", steps: [12], q: "The royalty block of the plant case of step 12 declares a share of sales for a window of years.  What does the engine's total make per year?", ...q11,
      feedback: "The total is paid over the years of the declared window and nothing after it; whether it adds to the costing method's own allowance is the open question the step names." },
  ];
}

export const COMPETITION_QUIZ: readonly QuizQuestion[] = competitionQuiz();
