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
  The quiz of the chapter `chemical-competition` (BACKLOG C779 slice K1).  Every
  keyed answer is COMPUTED here from the facts module (no typed key): the right
  option is the one the page functions produce, the distractors are the
  neighbouring values of the same kind.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { industry, marginal, marketPrice, verdict, verdictCounts, PRODUCERS, LUMP_ID, PUBLIC_PRICE } from "./chemicalCompetitionFacts.js";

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
  return [
    { id: "marginal-producer", steps: [3], q: `At a demand of ${QUIZ_DEMAND} kt/yr, which producer of the curve is the marginal producer?`, ...q1,
      feedback: "The marginal producer is the first one, in order of cash cost, at which the running sum of the capacities reaches the demand; its cash cost is the price of the constructed market." },
    { id: "lump", steps: [6], q: `Producer ${LUMP_ID} starts while the demand stays at ${QUIZ_LUMP_DEMAND} kt/yr.  What happens to the price of the constructed market?`, ...q2,
      feedback: "The lump moves the demand line to a cheaper step of the curve: the marginal producer changes, and the price is its cash cost.  The industry operating rate falls with it." },
    { id: "cash-loss", steps: [2, 4], q: `At a price of ${QUIZ_PRICE} EUR/kg, which producers run while losing cash (the price lies between their direct variable cost and their cash cost)?`, ...q3,
      feedback: "A producer between its short-run floor and its cash cost still runs and loses cash; below the floor it stops, and above the cash cost it covers its running cost." },
    { id: "public-price", steps: [5], q: "At the public price of the case, how many of the eight constructed producers earn their full cost?", ...q4,
      feedback: "The public price lies below the full cost of every producer of the curve: the cheapest covers its cash cost only, the others run at a cash loss or stop.  The reading is about the construction, not about the industry." },
  ];
}

export const COMPETITION_QUIZ: readonly QuizQuestion[] = competitionQuiz();
