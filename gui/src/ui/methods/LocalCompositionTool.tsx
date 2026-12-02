/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  THE LOCAL-COMPOSITION FAMILY, DERIVED -- Wilson, NRTL and UNIQUAC from one
  trunk.  Second page under the owner's textbook ruling (credo §10).

  ONE PAGE FOR THREE MODELS, deliberately, and the reason is pedagogical
  rather than economical: they are not three ideas.  They are one idea --
  that a molecule's neighbourhood is not the bulk composition -- carried
  three distances.  Three separate pages would repeat the trunk three times
  and hide what actually distinguishes them, which is the SHAPE of the
  correction each one is willing to pay for.

  Every equation is the one the engine runs, cited file:line.  Writing it
  meant reading Wilson.cpp, NRTL.cpp and UNIQUAC.cpp, which is where the
  ideal-fallback paragraph came from: a pair with no parameters does not
  fail here, it runs on a SUBSTITUTED neutral value (tau = 0 in NRTL, but
  Lambda = 1 set directly in Wilson -- not A = 0, which would leave the size
  ratio), and that is a lesson a textbook has no implementation to be
  honest about.

  ZERO PHYSICS IN TYPESCRIPT: nothing is computed on this page.
\*---------------------------------------------------------------------------*/

import { Alert, Box, Code, Text, Title } from "@mantine/core";
import type { QuizQuestion } from "./lessonQuiz.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";

/** The shared trunk, then one branch per model.  Order is historical AND
 *  pedagogical: each model answers a limitation the previous one has. */
export const LC_STEPS = [
  {
    n: 1,
    title: "The idea: a molecule does not see the bulk composition",
    body: "Raoult's law assumes two things: a molecule's neighbours are "
      + "drawn at random from the mixture, so a molecule of 1 in a 50/50 "
      + "mixture is surrounded by half 1 and half 2; and a like contact "
      + "costs the same energy as an unlike one.  Drop the second alone and "
      + "you have the regular solution, which already deviates from Raoult "
      + "with perfectly random neighbours (it is the α = 0 limit of NRTL "
      + "below, ln γ_1 = x_2² (τ_12 + τ_21)).  The local-composition family "
      + "drops the first as well: in a real liquid the neighbourhood is not "
      + "random whenever the molecules have preferences.  Ethanol and water deviate "
      + "positively from Raoult's law, and the local-composition picture "
      + "reads that deviation as each molecule preferring its own kind, so "
      + "that an ethanol molecule sits in a neighbourhood richer in ethanol "
      + "than the bulk is.  That is the model's picture, not a measurement "
      + "of the liquid's structure: a positive deviation alone does not "
      + "prove such a preference at every composition.  Call the "
      + "local mole fraction x_ji — the fraction of the molecules around a "
      + "central molecule i that are of type j.  Every model on this page "
      + "is one answer to: how is x_ji related to the bulk x_j?",
    assumes: "That a single 'local composition' is a meaningful average — "
      + "that we can speak of the neighbourhood without tracking where "
      + "each neighbour actually is.",
    cites: "the shared premise; each model below implements it differently",
  },
  {
    n: 2,
    title: "Boltzmann does the weighting",
    body: "If sitting next to a j costs energy g_ji rather than g_ii, then "
      + "at equilibrium the neighbourhood is populated by Boltzmann odds:",
    eq: "x_ji / x_ii = ( x_j / x_i ) · exp[ −(g_ji − g_ii) / RT ]",
    after: "That is the whole physical content of the family.  Everything "
      + "that follows is a choice about what to do with it — which excess "
      + "Gibbs energy to build from it, and how many parameters per pair "
      + "the answer is allowed to cost.  Note that only differences of "
      + "energy appear: no model here knows an absolute g, and none needs "
      + "one.",
    assumes: "The energy of a neighbourhood is the sum of independent "
      + "pairwise contributions, and the Boltzmann factor uses the same T "
      + "for all pairs.",
    cites: "Wilson.cpp:271 · NRTL.cpp:405 · UNIQUAC.cpp:257 — each of the "
      + "three exponentials below is this factor, differently dressed",
  },
  {
    n: 3,
    title: "Wilson — the cheapest branch, and what it cannot do",
    body: "Wilson (1964) folds the Boltzmann factor and the size ratio into "
      + "one quantity per ordered pair:",
    eq: "Λ_ij = ( V_j / V_i ) · exp( −A_ij / RT )\n"
      + "ln γ_i = 1 − ln( Σ_j x_j Λ_ij ) − Σ_j [ x_j Λ_ji / Σ_k x_k Λ_jk ]",
    after: "V_j and V_i are the pure liquid molar volumes, read from the "
      + "component records — so Wilson costs two energy parameters per "
      + "pair and borrows its size information from data already on the "
      + "shelf.  Its famous limitation is structural, not numerical: no "
      + "choice of A_12 and A_21 makes this expression predict a "
      + "liquid-liquid split.  The function simply cannot produce the "
      + "shape.  If your system separates into two liquid phases, Wilson "
      + "is not a bad fit for it — it is the wrong instrument.",
    assumes: "Local volume fractions, not local mole fractions; and "
      + "complete miscibility, which is where the LLE limitation comes "
      + "from rather than from any parameter.",
    cites: "Wilson.cpp:271 (Λ), Wilson.cpp:283-296 (γ)",
  },
  {
    n: 4,
    title: "NRTL — buy back the non-randomness with a third parameter",
    body: "Renon and Prausnitz (1968) keep the local-composition idea but "
      + "add a parameter α that says how non-random the neighbourhood is "
      + "(α = 0 recovers a random mixture; typical values are 0.2–0.47). "
      + "Two quantities per ordered pair:",
    eq: "τ_ij = a_ij + b_ij / T           (τ_ii = 0)\n"
      + "G_ij = exp( −α_ij · τ_ij )        (G_ii = 1)\n"
      + "ln γ_i = Σ_j τ_ji G_ji x_j / Σ_k G_ki x_k\n"
      + "       + Σ_j [ x_j G_ij / Σ_k G_kj x_k ]"
      + " · ( τ_ij − Σ_k τ_kj G_kj x_k / Σ_k G_kj x_k )",
    after: "The temperature dependence lives entirely in τ = a + b/T, so a "
      + "pair fitted at one temperature extrapolates by that form and by "
      + "nothing else — which is why the held-out lesson on the comparison "
      + "page matters. The payoff for the third parameter is the one "
      + "Wilson could not buy: NRTL can describe two liquid phases, and "
      + "this is why Choupo's extraction and LLE cases use it.",
    assumes: "The non-randomness parameter α is a property of the pair and "
      + "is symmetric (α_ij = α_ji), which is a modelling convention, not "
      + "a derived result.",
    cites: "NRTL.cpp:375-378 (τ, G), NRTL.cpp:400-413 (the two terms)",
  },
  {
    n: 5,
    title: "UNIQUAC — split the problem in two before modelling either half",
    body: "Abrams and Prausnitz (1975) make explicit what Wilson smuggled "
      + "in through V_j/V_i: two different things make a mixture "
      + "non-ideal, and they should not share a parameter.  Size and shape "
      + "change the entropy even with no energetic preference at all; "
      + "energy does the rest.  So γ is built from two pieces.",
    eq: "φ_i = r_i x_i / Σ_j r_j x_j        θ_i = q_i x_i / Σ_j q_j x_j\n"
      + "l_i = (z/2)(r_i − q_i) − (r_i − 1)\n"
      + "ln γ_i^C = ln(φ_i/x_i) + (z/2) q_i ln(θ_i/φ_i) + l_i"
      + " − (φ_i/x_i) Σ_j x_j l_j\n"
      + "ln γ_i^R = q_i [ 1 − ln( Σ_j θ_j τ_ji ) − Σ_j θ_j τ_ij / Σ_k θ_k τ_kj ]\n"
      + "τ_ij = exp[ −( a_ij + b_ij T + c_ij T² ) / T ]",
    after: "r_i and q_i are volume and surface-area parameters of the "
      + "molecule, tabulated once and reused for every pair it appears in "
      + "— which is the door UNIFAC walks through. The combinatorial half "
      + "is Staverman–Guggenheim, the same expression the COSMO-SAC page "
      + "derives: it is not a coincidence and not a borrowing, it is the "
      + "standard lattice answer to 'what does size alone cost?'.  Setting "
      + "c = 0 recovers the usual a + bT form; the quadratic exists so a "
      + "regressed pair can carry it.",
    assumes: "That the size and energy contributions are separable and "
      + "simply add — the same assumption the plus sign makes on the "
      + "COSMO-SAC page, and it is no better justified here.",
    cites: "UNIQUAC.cpp:257 (τ), UNIQUAC.cpp:267 (θ), "
      + "UNIQUAC.cpp:300-308 (φ/x and θ/φ, combinatorial), "
      + "UNIQUAC.cpp:317 (residual)",
  },
] as const;

/** The size-only Wilson pair of the "no parameters" card, worked from step 3's equation:
 *  equimolar binary, V2 = 2 V1, A_ij = 0 so that Lambda_12 = V2/V1 and Lambda_21 = V1/V2. */
const WILSON_SIZE_ONLY = (() => {
  const x1 = 0.5, x2 = 0.5, L12 = 2, L21 = 0.5;
  return { lnGamma1: 1 - Math.log(x1 + L12 * x2) - (x1 / (x1 + L12 * x2) + L21 * x2 / (L21 * x1 + x2)) };
})();

const stepNode = (s: (typeof LC_STEPS)[number]): JSX.Element => (
    <Box key={s.n} data-step={s.n}>
          <Title order={5}>{s.n} · {s.title}</Title>
          <Text size="sm" mt={4}>{s.body}</Text>
          {"eq" in s && s.eq && (
            <Box my={8} px="sm" py={8} style={{ borderLeft: `3px solid ${GRID}` }}>
              <Text size="sm" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
                {s.eq}
              </Text>
            </Box>
          )}
          {"after" in s && s.after && <Text size="sm">{s.after}</Text>}
          <Text size="xs" c={INK} mt={6}>
            <strong>Assumed here:</strong> {s.assumes}
          </Text>
          <Text size="xs" c={INK}>
            <strong>In the engine:</strong>{" "}
            <Code style={{ fontSize: 11 }}>{s.cites}</Code>
          </Text>
        </Box>
);

export function LocalCompositionTool(): JSX.Element {
  const lead = (
    <>
      The question: Wilson, NRTL and UNIQUAC all price a liquid pair from fitted numbers, so why
      three models, and what does each one add? The one idea: a molecule&apos;s neighbourhood is
      not the bulk composition, and each model carries that one idea a further distance. The first
      number: with no energy at all, only a size ratio V2 = 2 V1 in an equimolar binary, Wilson
      already gives ln γ1 = {WILSON_SIZE_ONLY.lnGamma1.toFixed(4)} (γ1 ≈{" "}
      {Math.exp(WILSON_SIZE_ONLY.lnGamma1).toFixed(3)}), not zero.
    </>
  );

  const alertNode = (
      <Alert variant="light" color="orange"
        title="What happens when a pair has no parameters — and why no textbook tells you">
        <OriginMark of="page" note="the two γ values are worked out by hand here from Wilson's equation" />
        <Text size="sm">
          Every model on this page needs numbers fitted to <em>your</em> pair.
          A textbook stops there.  An implementation cannot: it has to do
          something when the pair is not in the catalogue, and what this
          implementation does is <strong>substitute</strong> a neutral value
          for that pair: <Code>τ = 0</Code> in NRTL and <Code>τ = 1</Code> in
          UNIQUAC (both mean no interaction energy), and in Wilson{" "}
          <Code>Λ = 1</Code>, set directly.
        </Text>
        <Text size="sm" mt={6}>
          The Wilson substitution is not “zero energy”.  With{" "}
          <Code>A_ij = 0</Code> the equation of step 3 still leaves{" "}
          <Code>Λ_ij = V_j / V_i</Code>, a size term: for an equimolar binary
          with <Code>V_2 = 2 V_1</Code> it gives{" "}
          <Code>ln γ_1 = 1 − ln 1.5 − 1/1.5 = −0.0721</Code> (γ_1 ≈ 0.930) and
          {" "}<Code>ln γ_2 = 1 − ln 0.75 − 2/1.5 = −0.0457</Code> (γ_2 ≈
          0.955), not 1.  Λ = 1 is a separate choice the code makes
          (<Code>Wilson.cpp:270</Code>), and it is that choice, not a zero
          energy, that makes the pair neutral.
        </Text>
        <Text size="sm" mt={6}>
          In NRTL and Wilson the substituted pair, as a binary on its own, is
          then <strong>exactly ideal</strong> — γ = 1, Raoult's law.  Inside a
          multicomponent mixture it is not: that pair contributes nothing,
          but both of its molecules still meet the other components, whose
          parameters remain, so their γ are not 1.  UNIQUAC is the exception
          even for the binary: its combinatorial (size-and-shape) term does
          not vanish, so the pair is athermal, not ideal.
        </Text>
        <Text size="sm" mt={6}>
          That is a defensible choice and a dangerous one, so it is neither
          silent nor free: the run announces the pair, and if the case has not
          authorised the substitution the engine <strong>refuses</strong>
          {" "}rather than quietly answering a different question.  A declared
          NRTL system running two of its pairs as ideal is not an NRTL answer,
          and the reader is told so beside the number.
        </Text>
        <Text size="xs" c={INK} mt={6}>
          <Code style={{ fontSize: 11 }}>NRTL.cpp:194, NRTL.cpp:235-261,
          NRTL.cpp:320 · Wilson.cpp:270 · UNIQUAC.cpp:186 ·
          thermo/ApproximationAuthorisation</Code>
        </Text>
      </Alert>
  );

  const tailNode = (
      <Box>
        <Title order={5}>Which one, and the honest answer</Title>
        <Text size="sm" mt={4}>
          If the system stays one liquid phase and you have data for the
          pair, all three can usually represent it — but how well depends on
          the data, on each functional form and on what you then ask the
          model to predict (another temperature, a third component, the
          heat of mixing); one liquid phase does not make them
          equivalent.  If it splits into two liquid phases, <strong>Wilson cannot</strong> and
          the other two can.  If you have no data for the pair, none of the
          three can help you at all — and that absence, not a preference
          among them, is what sends you to UNIFAC, COSMO-SAC or PC-SAFT,
          each of which buys reach at a price shown on the comparison page.
        </Text>
      </Box>
  );

  const doc: LessonDoc = {
    title: "Local composition, derived",
    lead,
    question: "Wilson, NRTL and UNIQUAC are not three ideas.  They are one idea — that a "
      + "molecule's neighbourhood is not the bulk composition — carried three distances, "
      + "and each one exists because of something the previous one could not do.  Derived "
      + "here in that order, with every equation cited to the line of the engine that runs it.",
    steps: LC_STEPS, quiz: LC_QUIZ, limits: [],
    sections: {
      question: LC_STEPS.slice(0, 2).map((s) => ({ kind: "bench" as const, node: stepNode(s) })),
      try: [],
      see: LC_STEPS.slice(2).map((s) => ({ kind: "bench" as const, node: stepNode(s) })),
      why: [{ kind: "bench", node: alertNode }, { kind: "bench", node: tailNode }],
    },
  };
  return <LessonDocument tool="local-composition" doc={doc} />;
}

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const LC_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-assumptions", steps: [1],
    q: "Which two assumptions does Raoult's law make about the neighbours of a molecule?",
    options: [
      "Neighbours drawn at random from the bulk composition, and a like contact costing the same energy as an unlike one",
      "A fixed temperature and pressure",
      "No molecular size and no volume",
      "A single phase and a single component",
    ],
    correct: 0,
    feedback: "Dropping only the second gives the regular solution; the "
      + "local-composition family drops the first too, since the "
      + "neighbourhood in a real liquid is not random (step 1).",
  },
  {
    id: "boltzmann", steps: [2],
    q: "What weights the neighbourhood of a molecule in a local-composition model?",
    options: [
      "Boltzmann odds: sitting next to a j costs energy g_ji instead of g_ii, so unfavourable contacts are less populated",
      "The molar mass",
      "The critical temperature",
      "The vapour pressure",
    ],
    correct: 0,
    feedback: "At equilibrium the local composition is the bulk composition "
      + "weighted by the exponential of the energy difference (step 2).",
  },
  {
    id: "wilson", steps: [3],
    q: "What does Wilson fold into one quantity per ordered pair?",
    options: [
      "The Boltzmann factor and the size ratio",
      "The enthalpy and the entropy",
      "The pressure and the temperature",
      "The activity and the fugacity",
    ],
    correct: 0,
    feedback: "Wilson is the cheapest branch: two parameters per pair and "
      + "the size ratio hidden in the same quantity (step 3).",
  },
  {
    id: "nrtl-alpha", steps: [4],
    q: "What does the non-randomness parameter alpha in NRTL mean?",
    options: [
      "alpha = 0 recovers a random mixture; typical values 0.2 to 0.47 say how non-random the neighbourhood is",
      "alpha is the pressure ratio",
      "alpha counts the molecules",
      "alpha is always 1",
    ],
    correct: 0,
    feedback: "NRTL keeps the local-composition idea and buys back the "
      + "non-randomness with a third parameter (step 4).",
  },
  {
    id: "uniquac", steps: [5],
    q: "What does UNIQUAC split before modelling either half?",
    options: [
      "Size and shape, which change the entropy even with no energetic preference, from energy, which does the rest",
      "Liquid from vapour",
      "Components from phases",
      "Temperature from pressure",
    ],
    correct: 0,
    feedback: "Wilson smuggled size through V_j/V_i; UNIQUAC builds gamma "
      + "from a combinatorial piece and an energetic one so that they do "
      + "not share a parameter (step 5).",
  },
];
