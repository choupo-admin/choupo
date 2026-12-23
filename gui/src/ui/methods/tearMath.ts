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
  tearMath — the GRAPH construction behind choosing a tear, and a careful
  statement of what it is not.

  WHAT THE ENGINE DOES AND DOES NOT DO, because the whole page is about that
  division of labour.  Choupo executes the flattened units IN DECLARED ORDER
  and never topologically sorts them, and
  `Flowsheet::validateSequentialPlan`
  (src/unitOperations/flowsheet/Flowsheet.cpp:5830) validates that order
  against the declared tears after 0/ is seeded and before any unit is solved
  (called at src/unitOperations/flowsheet/Flowsheet.cpp:2875).  It DETECTS every material
  cycle, names the chain it found, and refuses SEVEN ways by name — MISSING
  TEAR, INVALID ORDER, FORWARD TEAR, OFF-CYCLE TEAR, INLET TEAR, UNKNOWN TEAR,
  UNCONSUMED TEAR (src/unitOperations/flowsheet/Flowsheet.cpp:5921-6038) — and
  where the problem is the order it prints a valid one to paste
  (src/unitOperations/flowsheet/Flowsheet.cpp:5921-5952).  SEVEN.
  The engine's own source is the authority on the list.  What it will NOT do is CHOOSE the cut:
  `tearSelection auto` is named and deliberately deferred.  Cycle detection is
  the engine's job; tear choice is the author's.

  THE CONSEQUENCE THE TEXTBOOKS DO NOT DRAW, and it is what this module
  computes.  Because the solver walks the DECLARED order, an edge needs a cut
  exactly when it points BACKWARDS in that order — and the engine enforces
  both halves of that: a backward edge left undeclared refuses (MISSING TEAR
  when it closes a cycle, INVALID ORDER when it does not), and a FORWARD edge
  declared as a tear refuses too, in those words, because a forward stream
  needs no cut (:5141-5149).  So for a given order the admissible tear set is
  not a choice at all: IT IS EXACTLY THE SET OF BACKWARD EDGES.  Choosing the
  tear in Choupo means choosing the ORDER, and a graph's minimum tear set is
  reachable only if some order makes exactly those edges the backward ones.
  `judgePlan` and `bestOrder` below are that statement made computable.

  WHY THIS MODULE IS NOT A SECOND HOME FOR THE CONTRACT, which is the question
  to ask of any TypeScript that reasons about a Choupo case.  It never reads a
  Choupo case.  It operates on TEACHING GRAPHS declared below — named boxes
  and named arrows, no thermodynamics, no dicts — and answers the classical
  questions of the tear problem over them.  The ENGINE'S OWN contract is
  exercised on the page beside it, by running a real case with and without its
  tear declared and showing Choupo's own words verbatim.  If the two ever
  disagree, the engine is right and this file is wrong, and the page is
  arranged so a reader can see both at once.

  WHAT IS DELIBERATELY ABSENT.  No heuristic that RANKS candidate tears.  The
  fewest tears is cheap to compute and is NOT the same thing as the best
  choice — the criteria that matter (a stream whose composition barely moves
  round the loop, a stream the loop does not amplify, a stream whose state an
  author can actually guess) are facts about the plant, not about the graph,
  and nothing here can see them.  Inventing a ranking would put a number on
  the judgement the engine deliberately declines to make.
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";

// ---- The teaching graph ----------------------------------------------------

export interface TeachUnit {
  /** As a flowsheetDict would name it. */
  name: string;
  /** The unit-operation type, for the box's caption. */
  kind: string;
}

export interface TeachEdge {
  /** The stream name. */
  name: string;
  /** Producing unit index, or null for a domain inlet. */
  from: number | null;
  /** Consuming unit index, or null for a domain outlet. */
  to: number | null;
}

export interface TeachGraph {
  id: string;
  label: string;
  /** One paragraph: what this flowsheet is and what it is here to show. */
  blurb: string;
  units: TeachUnit[];
  edges: TeachEdge[];
  /** How many components the stream table carries — it sets the COST of a
   *  cut, and nothing else about the graph. */
  nComponents: number;
  /** The unit order the case as written declares, as indices into `units`.
   *  The panel opens on it, and the tear set follows from it. */
  declaredOrder: number[];
}

/** An INTERNAL edge — one with a producer and a consumer — is the only kind
 *  that can be torn.  A domain inlet has no producer to disagree with and a
 *  domain outlet has no consumer waiting on it; the engine refuses both by
 *  name (INLET TEAR at :5126-5130, UNCONSUMED TEAR at :5133-5136). */
export const isInternal = (e: TeachEdge): boolean =>
  e.from !== null && e.to !== null;

export const TEACH_GRAPHS: readonly TeachGraph[] = [
  {
    id: "rsr",
    label: "Reactor - separator - recycle",
    blurb: "Reaction, separation and a recycle of unconverted material: one "
      + "loop, one backward edge in the declared order, and one tear. This is "
      + "the structure of the bundled case process03_recycle, which the "
      + "engine sections of this chapter run.",
    nComponents: 4,
    units: [
      { name: "mixer01", kind: "mixer" },
      { name: "reactor", kind: "cstr" },
      { name: "separator", kind: "isothermalFlash" },
      { name: "split01", kind: "splitter" },
    ],
    edges: [
      { name: "freshFeed", from: null, to: 0 },
      { name: "mixed", from: 0, to: 1 },
      { name: "reactorOut", from: 1, to: 2 },
      { name: "vapProd", from: 2, to: null },
      { name: "liqOut", from: 2, to: 3 },
      { name: "recycle", from: 3, to: 0 },
      { name: "liqProd", from: 3, to: null },
    ],
    declaredOrder: [0, 1, 2, 3],
  },
  {
    id: "shared",
    label: "Two loops sharing one edge",
    blurb: "A recycle round the whole train and a shorter loop from the "
      + "flash back to the mixer: two cycles, and two tears in the declared "
      + "order. Both cycles pass through the mixer's outlet, so one cut "
      + "there opens both; the declared order cannot use it, because that "
      + "edge points forward and the engine refuses a forward tear by name. "
      + "With the mixer last in the order the same edge points backward and "
      + "the plan needs one tear.",
    nComponents: 3,
    units: [
      { name: "mixer01", kind: "mixer" },
      { name: "reactor", kind: "pfr" },
      { name: "flash01", kind: "isothermalFlash" },
      { name: "column01", kind: "distillationColumn" },
      { name: "split01", kind: "splitter" },
    ],
    edges: [
      { name: "feed", from: null, to: 0 },
      { name: "toReactor", from: 0, to: 1 },
      { name: "toFlash", from: 1, to: 2 },
      { name: "vent", from: 2, to: null },
      { name: "toColumn", from: 2, to: 3 },
      { name: "product", from: 3, to: null },
      { name: "bottoms", from: 3, to: 4 },
      { name: "purge", from: 4, to: null },
      { name: "longRecycle", from: 4, to: 0 },
      { name: "shortRecycle", from: 2, to: 0 },
    ],
    declaredOrder: [0, 1, 2, 3, 4],
  },
  {
    id: "independent",
    label: "Two loops that share nothing",
    blurb: "Two recycles in series with no edge in common. No order opens "
      + "both cycles with fewer than two tears. Whether one cut can serve "
      + "two cycles is a property of the topology, and the exhaustive search "
      + "over orders decides it.",
    nComponents: 5,
    units: [
      { name: "mix1", kind: "mixer" },
      { name: "react1", kind: "cstr" },
      { name: "sep1", kind: "isothermalFlash" },
      { name: "mix2", kind: "mixer" },
      { name: "react2", kind: "cstr" },
      { name: "sep2", kind: "isothermalFlash" },
    ],
    edges: [
      { name: "feed", from: null, to: 0 },
      { name: "s1", from: 0, to: 1 },
      { name: "s2", from: 1, to: 2 },
      { name: "recycleA", from: 2, to: 0 },
      { name: "inter", from: 2, to: 3 },
      { name: "s3", from: 3, to: 4 },
      { name: "s4", from: 4, to: 5 },
      { name: "recycleB", from: 5, to: 3 },
      { name: "product", from: 5, to: null },
    ],
    declaredOrder: [0, 1, 2, 3, 4, 5],
  },
];

// ---- Cycles ----------------------------------------------------------------

/** One elementary cycle, as the sequence of EDGE names that closes it.  Edge
 *  names rather than unit names because a tear cuts an edge, and two units
 *  may be joined by more than one stream. */
export interface Cycle {
  /** The edges traversed, in order. */
  edges: string[];
  /** The units visited, in order — for naming the cycle the way the engine
   *  does ("mixer01 -> reactor -> separator -> split01 --recycle--> mixer01"). */
  units: string[];
}

/** Every elementary cycle of the unit graph, found by depth-first search from
 *  each unit in turn and keeping only the cycles whose lowest-numbered unit is
 *  the one it started from — the standard way of enumerating each cycle once.
 *  These graphs have a handful of units, so nothing cleverer is warranted. */
export function cyclesOf(g: TeachGraph): Cycle[] {
  const out: Cycle[] = [];
  const n = g.units.length;
  const outEdges: TeachEdge[][] = Array.from({ length: n }, () => []);
  for (const e of g.edges)
    if (isInternal(e)) outEdges[e.from as number]!.push(e);

  const walk = (start: number, at: number, path: TeachEdge[],
    seen: Set<number>): void => {
    for (const e of outEdges[at] ?? []) {
      const nxt = e.to as number;
      if (nxt === start) {
        out.push({
          edges: [...path, e].map((x) => x.name),
          units: [...path.map((x) => g.units[x.from as number]!.name),
            g.units[at]!.name],
        });
        continue;
      }
      if (nxt < start || seen.has(nxt)) continue;
      seen.add(nxt);
      walk(start, nxt, [...path, e], seen);
      seen.delete(nxt);
    }
  };
  for (let s = 0; s < n; ++s) walk(s, s, [], new Set([s]));
  return out;
}

// ---- Judging a PLAN: an order, and the tears it forces ---------------------

/** One backward edge of a declared order, with the only question that decides
 *  what it is: does it close a real cycle?
 *
 *  A backward edge ON a cycle is a genuine recycle and MUST be declared a
 *  tear.  A backward edge on NO cycle is a declaration-order mistake — the
 *  producer simply runs too late — and declaring it a tear would compensate a
 *  mistake with an artificial iteration, which the engine refuses in those
 *  words (OFF-CYCLE TEAR, :5200-5206). */
export interface BackwardEdge {
  name: string;
  producer: string;
  consumer: string;
  onCycle: boolean;
  /** The cycle it closes, for naming it the way a refusal does. */
  cycle: Cycle | null;
}

export interface PlanVerdict {
  /** Every backward edge of this order, in the order the edges are declared. */
  backward: BackwardEdge[];
  /** The tears this order FORCES: the backward edges that close a cycle.  Not
   *  a choice — declare fewer and the engine refuses MISSING TEAR, declare a
   *  forward stream as well and it refuses FORWARD TEAR. */
  tears: string[];
  /** Backward edges that close no cycle: order mistakes, not recycles. */
  orderMistakes: BackwardEdge[];
  /** True when the order can be walked: every backward edge is a real
   *  recycle, so the tears above are a complete and admissible plan. */
  valid: boolean;
  /** Tear VARIABLES this plan costs, per solver.  Wegstein packs
   *  (F, z_1..z_Nc, T, P) per torn stream
   *  (src/unitOperations/flowsheet/Flowsheet.cpp:2028-2061) and Newton packs
   *  (F_1..F_Nc, T, P) (src/unitOperations/flowsheet/Flowsheet.cpp:4077-4086):
   *  the pressure has been a tear variable since DEV.md 4c C186 (5). */
  variablesWegstein: number;
  variablesNewton: number;
  /** Sweeps ONE Newton step costs to build its central-difference Jacobian:
   *  two full flowsheet passes per tear variable.  A Wegstein step costs one
   *  sweep whatever the size of the vector — the trade the page is about. */
  sweepsPerNewtonStep: number;
}

/** Position of each unit in a declared order. */
const positions = (order: readonly number[]): Map<number, number> => {
  const p = new Map<number, number>();
  order.forEach((u, i) => p.set(u, i));
  return p;
};

export function judgePlan(
  g: TeachGraph, order: readonly number[],
): PlanVerdict {
  const pos = positions(order);
  const cycles = cyclesOf(g);
  const backward: BackwardEdge[] = [];
  for (const e of g.edges) {
    if (!isInternal(e)) continue;
    const p = pos.get(e.from as number) ?? 0;
    const c = pos.get(e.to as number) ?? 0;
    //  `c <= p` and not `c < p`: a unit consuming its own output is a genuine
    //  one-unit cycle, and the engine counts it as backward for that reason
    //  (src/unitOperations/flowsheet/Flowsheet.cpp:5969-5972).
    if (c > p) continue;
    const cyc = cycles.find((y) => y.edges.includes(e.name)) ?? null;
    backward.push({
      name: e.name,
      producer: g.units[e.from as number]!.name,
      consumer: g.units[e.to as number]!.name,
      onCycle: cyc !== null,
      cycle: cyc,
    });
  }
  const tears = backward.filter((b) => b.onCycle).map((b) => b.name);
  const orderMistakes = backward.filter((b) => !b.onCycle);
  //  Per tear: Newton N_c component flows + T + P; Wegstein F + N_c
  //  fractions + T + P (the pressure joined both with C186 (5)).
  const varsNewton = tears.length * (g.nComponents + 2);
  return {
    backward, tears, orderMistakes,
    valid: orderMistakes.length === 0,
    variablesWegstein: tears.length * (g.nComponents + 3),
    variablesNewton: varsNewton,
    sweepsPerNewtonStep: 2 * varsNewton,
  };
}

export interface BestOrder {
  /** The fewest tears any VALID declaration order of this flowsheet needs. */
  fewest: number;
  /** One order achieving it.  There may be several and this is only one; the
   *  page says so rather than calling it "the" answer. */
  order: number[];
  /** The tears that order forces. */
  tears: string[];
  /** How many of the orders searched were valid at all — an order mistake is
   *  far commoner than a reader expects, which is the point of printing it. */
  validOrders: number;
  ordersSearched: number;
}

/** THE FEWEST TEARS ANY ORDER CAN ACHIEVE, by exhaustive search.
 *
 *  These graphs have at most six units, so 720 permutations is the whole
 *  search and no algorithm is warranted.  It is exhaustive on purpose: a
 *  heuristic answer here would be a number a reader could not check, on a
 *  page whose subject is a decision the engine refuses to take for them. */
export function bestOrder(g: TeachGraph): BestOrder {
  const n = g.units.length;
  let fewest = Number.POSITIVE_INFINITY;
  let order: number[] = [...g.declaredOrder];
  let tears: string[] = [];
  let validOrders = 0, ordersSearched = 0;

  const perm = (rest: number[], acc: number[]): void => {
    if (rest.length === 0) {
      ++ordersSearched;
      const v = judgePlan(g, acc);
      if (!v.valid) return;
      ++validOrders;
      if (v.tears.length < fewest) {
        fewest = v.tears.length;
        order = [...acc];
        tears = [...v.tears];
      }
      return;
    }
    for (let i = 0; i < rest.length; ++i)
      perm([...rest.slice(0, i), ...rest.slice(i + 1)],
        [...acc, rest[i] as number]);
  };
  perm(Array.from({ length: n }, (_, i) => i), []);
  if (!Number.isFinite(fewest)) fewest = judgePlan(g, g.declaredOrder).tears.length;
  return { fewest, order, tears, validOrders, ordersSearched };
}

/** The engine's own way of naming a cycle in a refusal, reproduced so the
 *  construction and the run beside it read in one vocabulary
 *  (src/unitOperations/flowsheet/Flowsheet.cpp:5419-5428). */
// ---- Judging a DECLARATION: an order, and the tears the reader chose --------

/*  WHY THIS EXISTS BESIDE `judgePlan`, and why it is not the same function.
 *
 *  `judgePlan` answers "which tears does this ORDER force?".  It is a fact
 *  about the graph, and the page has always drawn it.  What a student
 *  actually has to do is the other half: WRITE a `tearStreams ( ... );` list
 *  and find out whether it is right -- and get it wrong, which is where the
 *  learning is.  The engine has seven named refusals for that, each carrying
 *  its own remedy, and until now the only way to meet ONE of them on this
 *  page was the single button that withdraws the witness case's declaration.
 *
 *  So this is a TRANSCRIPTION of `Flowsheet::validateSequentialPlan`
 *  (src/unitOperations/flowsheet/Flowsheet.cpp:5830-5959), in the same two
 *  passes and the same order: the ordered walk first (:5074-5106), then the
 *  declared-tear pass (:5110-5210).  It is the same posture `wegsteinStep`
 *  takes toward `Wegstein::step` -- the arithmetic is the engine's, the toy
 *  it runs on is this file's own, and neither invents a rule.
 *
 *  IT DOES NOT RE-DERIVE WHAT A CYCLE IS.  The engine asks `pathBetween`
 *  whether the consumer reaches the producer; here that same question is
 *  already answered, once, by `cyclesOf` -- an edge lies on a cycle exactly
 *  when some enumerated cycle contains it -- and both this function and
 *  `judgePlan` ask it that way.  A second traversal would be a second home
 *  for the one fact the whole page turns on.
 *
 *  THE MESSAGES ARE THE ENGINE'S OWN SENTENCES with this graph's names
 *  substituted, not paraphrases: they carry the cycle that was found and the
 *  remedy that closes it, and a page that rewrote them in friendlier words
 *  would be teaching a refusal the reader will never actually see.
 *
 *  ONE REFUSAL IS NOT REACHABLE HERE, and it is named rather than faked:
 *  UNKNOWN TEAR (:5123-5125) fires on a name that is not a stream of the graph at
 *  all -- a spelling mistake in the dict.  Every name a reader can click on
 *  this page IS a stream, so the class is implemented (a declaration naming
 *  no edge still returns it) and simply has no button.  */
export type TearFault =
  | "MISSING TEAR" | "INVALID ORDER" | "UNKNOWN TEAR" | "INLET TEAR"
  | "UNCONSUMED TEAR" | "FORWARD TEAR" | "OFF-CYCLE TEAR";

export interface TearFinding {
  kind: TearFault;
  /** The stream the refusal is about. */
  stream: string;
  /** The engine's own sentence, this graph's names in it. */
  message: string;
}

/** What the drawing should say about one stream under this declaration. */
export type StreamMark = "tear" | "forward" | TearFault;

export interface DeclarationVerdict {
  findings: TearFinding[];
  /** Declared tears the engine would accept. */
  accepted: string[];
  /** Every stream of the graph, marked. */
  marks: { [stream: string]: StreamMark };
  /** True when the engine would run this plan. */
  ok: boolean;
}

export function judgeDeclaration(
  g: TeachGraph, order: readonly number[], declared: readonly string[],
): DeclarationVerdict {
  const pos = positions(order);
  const cycles = cyclesOf(g);
  const cycleOf = (name: string): Cycle | null =>
    cycles.find((y) => y.edges.includes(name)) ?? null;
  const tearSet = new Set(declared);
  const findings: TearFinding[] = [];
  const marks: { [stream: string]: StreamMark } = {};
  for (const e of g.edges) marks[e.name] = "forward";

  //  PASS ONE -- the ordered walk (:5074-5106).  Every input that is not
  //  declared a tear must already have been produced by an earlier unit, or
  //  be a domain inlet.  Anything else is a backward edge nobody cut.
  const produced = new Set<string>();
  for (const u of order) {
    for (const e of g.edges) {
      if (e.to !== u || !isInternal(e)) continue;
      if (tearSet.has(e.name)) continue;          // judged in pass two
      if (produced.has(e.name)) continue;         // an earlier unit's output
      const cyc = cycleOf(e.name);
      const producer = g.units[e.from as number]!.name;
      const consumer = g.units[e.to as number]!.name;
      if (cyc) {
        marks[e.name] = "MISSING TEAR";
        findings.push({ kind: "MISSING TEAR", stream: e.name,
          message: `MISSING TEAR: stream '${e.name}' closes the material `
            + `cycle  ${cycleString(cyc, e.name)}  but is not declared a `
            + `tear.  Declare it (solverDict: tearStreams ( ${e.name} );) `
            + `and give it a 0/ seed (bin/choupo-init0 derives one).` });
      } else {
        marks[e.name] = "INVALID ORDER";
        findings.push({ kind: "INVALID ORDER", stream: e.name,
          message: `INVALID ORDER: unit '${consumer}' consumes stream `
            + `'${e.name}' but is declared BEFORE its producer `
            + `'${producer}', and the edge lies on no cycle -- it would `
            + `silently read the 0/ seed instead of the computed stream.  `
            + `This is a declaration-order mistake, not a recycle.` });
      }
    }
    for (const e of g.edges) if (e.from === u) produced.add(e.name);
  }

  //  PASS TWO -- the declared-tear pass (:5110-5210).  Each declared tear
  //  must be a backward edge lying on a real cycle; the four ways it can
  //  fail are four different mistakes with four different remedies.
  const accepted: string[] = [];
  for (const t of declared) {
    //  A stream may have ONE producer and SEVERAL consumers, and in that
    //  case it is several `TeachEdge` rows sharing a name -- so the producer
    //  is the row that HAS one, never simply the first row found.  Today's
    //  three teaching graphs have no such stream; writing it the other way
    //  would work on all three and break on the first graph that does.
    const known = g.edges.some((e) => e.name === t);
    const edge = g.edges.find((e) => e.name === t && e.from !== null);
    const consumers = g.edges.filter((e) => e.name === t && e.to !== null);
    if (!known || !edge || edge.from === null) {
      const kind: TearFault = !known ? "UNKNOWN TEAR" : "INLET TEAR";
      marks[t] = kind;
      findings.push({ kind, stream: t,
        message: kind === "UNKNOWN TEAR"
          ? `UNKNOWN TEAR: '${t}' is declared a tear but is not a stream of `
            + `this graph (nothing produces or consumes it) -- check the `
            + `spelling in tearStreams.`
          : `INLET TEAR: '${t}' is declared a tear but has no producer -- `
            + `it is a domain INLET, not a recycle; remove it from `
            + `tearStreams.` });
      continue;
    }
    if (consumers.length === 0) {
      marks[t] = "UNCONSUMED TEAR";
      findings.push({ kind: "UNCONSUMED TEAR", stream: t,
        message: `UNCONSUMED TEAR: '${t}' is declared a tear but no unit `
          + `consumes it -- an outlet needs no cut; remove it from `
          + `tearStreams.` });
      continue;
    }
    const producer = g.units[edge.from]!.name;
    //  `<=` and not `<`: a unit consuming its own output is a genuine
    //  one-unit cycle, and the engine counts it backward for that reason
    //  (:5138-5140).
    const pProd = pos.get(edge.from) ?? 0;
    const backward = consumers.filter((c) => (pos.get(c.to!) ?? 0) <= pProd);
    if (backward.length === 0) {
      marks[t] = "FORWARD TEAR";
      findings.push({ kind: "FORWARD TEAR", stream: t,
        message: `FORWARD TEAR: '${t}' (producer '${producer}') is only `
          + `consumed AFTER its producer -- a forward stream needs no cut; `
          + `remove it from tearStreams.  (Deliberate lagging of a forward `
          + `stream would be a separate, explicit feature, never a tear.)` });
      continue;
    }
    if (!cycleOf(t)) {
      marks[t] = "OFF-CYCLE TEAR";
      findings.push({ kind: "OFF-CYCLE TEAR", stream: t,
        message: `OFF-CYCLE TEAR: '${t}' points backwards (producer `
          + `'${producer}' is declared after consumer `
          + `'${g.units[backward[0]!.to!]!.name}') but lies on NO material cycle -- a `
          + `declaration-order mistake compensated by an artificial `
          + `iteration.  Fix the unit order instead of declaring a tear.` });
      continue;
    }
    marks[t] = "tear";
    accepted.push(t);
  }

  return { findings, accepted, marks, ok: findings.length === 0 };
}

export function cycleString(c: Cycle, tearStream: string): string {
  return `${c.units.join(" -> ")} --${tearStream}--> ${c.units[0] ?? ""}`;
}

// ---- Plane A: the engine's own contract, run -------------------------------

/** The same flowsheet as the `rsr` graph above, as a real case. */
export const TEAR_WITNESS = "steady/flowsheets/process03_recycle";
export const TEAR_SOLVER_DICT = "system/solverDict";
export const TEAR_DECLARED = "recycle";

/** WITHDRAW THE TEAR DECLARATION, and let the engine say what it says.
 *
 *  A knob on this page may not add, delete or re-nest a dict block — that is
 *  the standing rule of `methodRun`, and a GUI that assembles blocks has
 *  become an editor.  What it MAY do is rename a declared key in place, which
 *  is exactly the edit a reader would make with a text editor to try the case
 *  without its tear: the list is still there, the engine no longer reads it,
 *  and the plan is the one the author would have written if they had
 *  forgotten to declare the cut.  The engine then refuses with MISSING TEAR,
 *  names the cycle it found and names the declaration that would close it. */
export function withdrawTearOverrides(): DictOverride[] {
  return [{ file: TEAR_SOLVER_DICT, from: "tearStreams", to: TEAR_WITHDRAWN_KEY }];
}

/** The name the declaration is renamed to.  The engine refuses a top-level
 *  solverDict key it does not read (`'<key>' is not a key choupoSolve reads`,
 *  Flowsheet.cpp, the check on the recycle keys), so a rename to an arbitrary
 *  word stops the run before the plan is validated and the plan refusal never
 *  appears.  A unit-type name is a key the engine does read, as the block of
 *  that type's numerics; the list under it is not a tear list, and the plan
 *  is validated with no tear declared. */
export const TEAR_WITHDRAWN_KEY = "mixer";

/** The same witness under Wegstein's method instead of the default Newton. */
export const WEGSTEIN_OVERRIDES: DictOverride[] = [
  { file: TEAR_SOLVER_DICT, key: "recycleSolver", word: "Wegstein" },
];

/** Variables of the tear vector the engine prints for the Newton branch:
 *  `Recycle outer loop (Newton over 1 tear stream(s), 6 variables):`. */
export function newtonTearVariables(log: string | null | undefined): number | null {
  const m = /Recycle outer loop \(Newton over (\d+) tear stream\(s\), (\d+) variables\)/
    .exec(log ?? "");
  return m ? Number(m[2]) : null;
}

/** Iterations of the recycle loop, from the engine's closing line:
 *  `Recycle converged in 2 Newton iteration(s)`. */
export function recycleIterations(log: string | null | undefined): number | null {
  const m = /Recycle converged in (\d+) (?:Newton|Wegstein|direct substitution)/
    .exec(log ?? "");
  return m ? Number(m[1]) : null;
}

/** The order the engine prints as `A valid declaration order`: the units in
 *  declared position order, a unit released when every stream it consumes is
 *  a feed, a declared tear or the output of a unit already placed; ties go to
 *  the lowest declared position (Flowsheet.cpp, validateSequentialPlan, the
 *  ready-set loop).  Null when a cycle remains. */
export function validOrder(
  g: TeachGraph, tears: readonly string[], order: readonly number[],
): number[] | null {
  const n = g.units.length;
  const pos = positions(order);
  const tearSet = new Set(tears);
  const fwd: Set<number>[] = Array.from({ length: n }, () => new Set<number>());
  const indeg = new Array<number>(n).fill(0);
  for (const e of g.edges) {
    if (!isInternal(e) || tearSet.has(e.name)) continue;
    const p = e.from as number, c = e.to as number;
    if (p !== c && !fwd[p]!.has(c)) { fwd[p]!.add(c); indeg[c]!++; }
  }
  const lowest = (set: Set<number>): number =>
    [...set].reduce((m, u) => ((pos.get(u) ?? 0) < (pos.get(m) ?? 0) ? u : m));
  const ready = new Set<number>();
  for (let i = 0; i < n; ++i) if (indeg[i] === 0) ready.add(i);
  const out: number[] = [];
  while (ready.size > 0) {
    const v = lowest(ready);
    ready.delete(v);
    out.push(v);
    for (const w of fwd[v]!) { indeg[w]!--; if (indeg[w] === 0) ready.add(w); }
  }
  return out.length === n ? out : null;
}

// ---- The invariance of the loop's iteration matrix under the cut -------------

export type Mat2 = readonly [readonly [number, number], readonly [number, number]];

export const mul2 = (a: Mat2, b: Mat2): Mat2 => [
  [a[0][0] * b[0][0] + a[0][1] * b[1][0], a[0][0] * b[0][1] + a[0][1] * b[1][1]],
  [a[1][0] * b[0][0] + a[1][1] * b[1][0], a[1][0] * b[0][1] + a[1][1] * b[1][1]],
];

/** Real eigenvalues of a 2 x 2 matrix, larger first (the examples use
 *  non-negative matrices, whose discriminant is positive). */
export function eig2(m: Mat2): [number, number] {
  const tr = m[0][0] + m[1][1];
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const d = Math.sqrt(Math.max(0, tr * tr / 4 - det));
  return [tr / 2 + d, tr / 2 - d];
}

/** Two units' Jacobians of one loop, as the example of the chapter states them. */
export const LOOP_J1: Mat2 = [[0.6, 0.1], [0.2, 0.5]];
export const LOOP_J2: Mat2 = [[0.5, 0.3], [0.1, 0.4]];

/** The engine's own findings, lifted out of a run's log verbatim.
 *
 *  Verbatim is the point: these sentences are the contract, they carry the
 *  cycle the engine found and the remedy it recommends, and paraphrasing them
 *  here would be a second home for a refusal message.  The prefixes are the
 *  engine's own words (src/unitOperations/flowsheet/Flowsheet.cpp:5921-6038)
 *  and the leading sentence is at :2684-2686. */
const FINDING_WORDS = [
  "MISSING TEAR", "INVALID ORDER", "FORWARD TEAR", "OFF-CYCLE TEAR",
  "INLET TEAR", "UNKNOWN TEAR", "UNCONSUMED TEAR", "DUPLICATE unit name",
  "A valid declaration order",
];

export function planFindings(log: string | null | undefined): string[] {
  if (!log) return [];
  //  In the browser each standard-error line of the engine arrives marked.
  return log.split("\n").map((l) => l.replace(/^\[stderr\]/, "").trim())
    .filter((l) => FINDING_WORDS.some((w) => l.startsWith(w)));
}

/** The engine ANNOUNCING a valid plan: `[plan] material recycle: tear 'x'
 *  cuts A -> B --x--> A`, printed at verbosity 2 and above
 *  (src/unitOperations/flowsheet/Flowsheet.cpp:6087-6088).  A valid recycle
 *  shows its cut; it is never implicit. */
export function planAnnouncements(log: string | null | undefined): string[] {
  if (!log) return [];
  return log.split("\n").map((l) => l.trim())
    .filter((l) => l.startsWith("[plan] material recycle"));
}
