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
  UNIFAC, DERIVED -- third page under the textbook ruling (credo §10), and
  deliberately written to be read AFTER `local-composition`: UNIFAC is not a
  new theory, it is UNIQUAC's residual term evaluated one level down, on
  groups instead of molecules.  The page says so rather than re-deriving the
  lattice from scratch, because a student who has just met Staverman-
  Guggenheim twice should be told when they are meeting it a third time.

  Every equation is the one UNIFAC.cpp runs, cited file:line.

  THE GAP PARAGRAPH IS THE POINT OF READING THE SOURCE.  Both this model and
  NRTL fall back to ideal when a parameter is missing, and a page that
  treated those as the same failure would teach the wrong lesson: NRTL's gap
  is "nobody fitted YOUR pair", UNIFAC's is "the PUBLISHED TABLE has holes"
  -- Hansen 1991 genuinely does not report every main-group pair.  Same
  symptom, different problem, different remedy.

  ZERO PHYSICS IN TYPESCRIPT: nothing is computed here.
\*---------------------------------------------------------------------------*/

import { Alert, Box, Code, Text, Title } from "@mantine/core";
import type { QuizQuestion } from "./lessonQuiz.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";

export const UNIFAC_STEPS = [
  {
    n: 1,
    title: "The door UNIQUAC left open",
    body: "UNIQUAC's size parameters r_i and q_i belong to the molecule, "
      + "not to the pair — a fact that looks like bookkeeping until you ask "
      + "where they come from.  They come from adding up the molecule's "
      + "pieces.  Ethanol is two CH_x groups and one OH; if every group "
      + "carries a published volume R_k and area Q_k, then",
    eq: "r_i = Σ_k ν_k^(i) R_k        q_i = Σ_k ν_k^(i) Q_k",
    after: "where ν_k^(i) is simply how many groups of type k molecule i "
      + "contains.  Nothing has been predicted yet — this is still UNIQUAC, "
      + "with its r and q assembled rather than tabulated.  The step that "
      + "makes UNIFAC predictive is the next one.",
    assumes: "That a molecule's volume and surface are the sum of its "
      + "groups', independent of how they are joined.",
    cites: "UNIFAC.cpp:164-165",
  },
  {
    n: 2,
    title: "Solution of groups: forget the molecules",
    body: "Here is the whole idea, and it is audacious.  A mixture of "
      + "molecules is treated as a mixture of groups.  The liquid does not "
      + "contain ethanol and water; it contains so many CH₃, so many CH₂, "
      + "so many OH, so many H₂O, all stirred together.  Interaction "
      + "energies are then needed only between group types — of which there "
      + "are a few dozen — instead of between molecule pairs, of which "
      + "there are millions.  That is the trade, and it is why UNIFAC can "
      + "price a pair nobody has ever measured.",
    assumes: "That a group behaves the same way wherever it sits.  The OH "
      + "in ethanol and the OH in a long-chain alcohol are the same object "
      + "to this model — which is exactly where it fails when the "
      + "neighbouring group matters (proximity effects), and why UNIFAC "
      + "has main groups and subgroups at all.",
    cites: "UNIFAC.cpp:322-326 (the mixture's group census)",
  },
  {
    n: 3,
    title: "The group interaction, and the one temperature dependence",
    body: "Between two group types sits one number a_mn, published in a "
      + "table, asymmetric (a_mn ≠ a_nm), and entering exactly one place:",
    eq: "Ψ_mn = exp( −a_mn / T )      (Ψ = 1 within one main group, a = 0)",
    after: "Groups belonging to the same main group — CH₃ and CH₂ both "
      + "belong to main group CH₂ — interact with a = 0, hence Ψ = 1: "
      + "athermally.  A model that distinguished them energetically would "
      + "be claiming that a methyl feels a methylene, which the table does "
      + "not claim.  Temperature enters this model in exactly one "
      + "exponential and nowhere else — unlike NRTL, where it enters through "
      + "τ itself as well as through exp(−ατ).",
    assumes: "One number per ordered main-group pair, temperature-"
      + "independent, valid across every molecule those groups appear in.",
    cites: "UNIFAC.cpp:256-268",
  },
  {
    n: 4,
    title: "The group activity coefficient — UNIQUAC's residual, one level down",
    body: "Now the same expression you have already seen, with groups where "
      + "molecules used to be.  Area fractions first — X_m is the group mole "
      + "fraction, the number of groups m over the total number of groups "
      + "in the mixture — then the activity of each group in whatever "
      + "surroundings it finds:",
    eq: "Θ_m = Q_m X_m / Σ_n Q_n X_n\n"
      + "ln Γ_k = Q_k [ 1 − ln( Σ_m Θ_m Ψ_mk )"
      + " − Σ_m Θ_m Ψ_km / ( Σ_n Θ_n Ψ_nm ) ]",
    after: "Compare it, term for term, with UNIQUAC's residual on the "
      + "local-composition page: it is that expression, with Θ for θ, Ψ for "
      + "τ, and Q_k for q_i.  UNIFAC did not invent a new theory; it moved "
      + "an existing one down a level, from molecules to their parts.",
    assumes: "Nothing new — this inherits every assumption of UNIQUAC's "
      + "residual term, now applied to groups.",
    cites: "UNIFAC.cpp:270-297",
  },
  {
    n: 5,
    title: "The subtraction that makes it an activity coefficient",
    body: "A group activity is not yet what we want: a group in pure "
      + "ethanol is already in some environment, and γ must measure the "
      + "change on mixing, not the absolute state.  So solve step 4 twice "
      + "— once for the mixture's group census, once for the census of "
      + "pure i — and subtract:",
    eq: "ln γ_i^R = Σ_k ν_k^(i) [ ln Γ_k − ln Γ_k^(i) ]",
    after: "In pure i the two censuses are identical, every bracket is "
      + "zero, and ln γ_i^R = 0 exactly — the same structural guarantee "
      + "the COSMO-SAC residual has, for the same reason.  The "
      + "combinatorial half is unchanged Staverman-Guggenheim, now with r "
      + "and q assembled from step 1, and γ_i = exp(ln γ_i^C + ln γ_i^R).",
    assumes: "That the two contributions add — the same plus sign, still "
      + "no better justified than on the two previous pages.",
    cites: "UNIFAC.cpp:345-348 (residual), UNIFAC.cpp:334-342 "
      + "(combinatorial), UNIFAC.cpp:350",
  },
] as const;

export const UNIFAC_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-predictive", steps: [2],
    q: "Why can UNIFAC price a binary pair that nobody has ever measured?",
    options: [
      "It fits a new pair of parameters to the pure-component properties",
      "It borrows the interaction parameters of the most similar molecule pair",
      "It treats the liquid as a mixture of groups, so interactions are "
        + "needed only between a few dozen group types, not between "
        + "millions of molecule pairs",
      "It assumes the mixture is ideal whenever a pair is unmeasured",
    ],
    correct: 2,
    feedback: "Step 2: the liquid is treated as a solution of groups, and "
      + "the interaction table is indexed by group type.  Any molecule that "
      + "decomposes into groups in the table can be priced, measured pair "
      + "or not.",
  },
  {
    id: "temperature-entry", steps: [3],
    q: "Where does temperature enter the UNIFAC activity coefficient?",
    options: [
      "In the combinatorial term, through the molecular sizes",
      "Through the group volumes R_k, which are fitted at each temperature",
      "Only through the exponential of the group interaction, "
        + "Psi = exp(-a/T); the interaction numbers themselves are fixed",
      "Through tau and again through exp(-alpha tau), as in NRTL",
    ],
    correct: 2,
    feedback: "Step 3: one number a_mn per ordered main-group pair, "
      + "temperature-independent, enters in exactly one exponential.  The "
      + "NRTL-like double dependence is the wrong analogy.",
  },
  {
    id: "pure-limit", steps: [5],
    q: "Why does the residual part of ln gamma_i come out exactly zero for "
      + "the pure component i?",
    options: [
      "Because the combinatorial term cancels it",
      "Because the group activity is solved twice, for the mixture's group "
        + "census and for pure i's census, and the two are identical in "
        + "pure i so every bracket is zero",
      "Because the interaction numbers vanish at x = 1",
      "Because the residual term is only defined for mixtures",
    ],
    correct: 1,
    feedback: "Step 5: a group in pure i already sits in some environment, "
      + "so gamma must measure the change on mixing.  Subtracting the pure "
      + "census makes the pure limit exact by construction.",
  },
  {
    id: "unpublished-pair", steps: [3, 4],
    q: "A group pair is absent from the published table and the engine "
      + "takes its interaction as 0.  What does that do to the model?",
    options: [
      "The whole mixture becomes ideal",
      "That one group pair becomes athermal (Psi = 1) while the "
        + "combinatorial term and the other group pairs stay",
      "The calculation stops with an error at the first such pair",
      "The pair is replaced by the nearest published pair automatically",
    ],
    correct: 1,
    feedback: "Steps 3 and 4: a = 0 gives Psi = 1 for that pair only.  "
      + "The engine runs and lists every gap by name at construction, "
      + "so that hundreds of usable systems keep running.",
  },
];

/** Step 1's own example: the groups of ethanol, as the page states them
 *  ("two CH_x groups and one OH"). */
const ETHANOL_CENSUS = [
  { group: "CH_x", count: 2 },
  { group: "OH", count: 1 },
] as const;

const stepNode = (s: (typeof UNIFAC_STEPS)[number]): JSX.Element => (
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

export function UnifacTheoryTool(): JSX.Element {
  const census = ETHANOL_CENSUS.reduce((n, g) => n + g.count, 0);
  const lead = (
    <>
      The question: how do I price a pair nobody has ever measured? The one idea: treat the liquid
      as a mixture of groups, so interaction numbers are needed only between a few dozen group
      types, never between millions of molecule pairs. The first number: ethanol is{" "}
      {census} groups ({ETHANOL_CENSUS.map((g) => `${g.count} ${g.group}`).join(", ")}), so its
      size r and surface q are the sums of those {census} groups&apos; tabulated R_k and Q_k, and
      any other molecule built from the same groups is priced by the same table.
    </>
  );

  const alertNode = (
      <Alert variant="light" color="orange"
        title="Two models drop an unfitted interaction, and it is not the same failure">
        <Text size="sm">
          On the local-composition page you met NRTL running a pair at{" "}
          <Code>τ = 0</Code> when nobody had fitted it.  UNIFAC does the
          arithmetically identical thing — a missing <Code>a_mn</Code> is
          taken as 0, which makes <Code>Ψ = 1</Code>, an athermal group pair.
          (That pair only: the combinatorial term and every other group pair
          stay, so the mixture does not become ideal — for NRTL on a binary
          it does.)  Same symptom.  <strong>Different problem, and a student who
          conflates them will look for the wrong remedy.</strong>
        </Text>
        <Text size="sm" mt={6}>
          NRTL's gap is <em>nobody has fitted your pair</em>: it closes by
          regressing data, and the tree has a fitter for exactly that.
          UNIFAC's gap is <em>the published table has holes</em> — Hansen
          1991 genuinely does not report every main-group pair — so your
          own data closes it only by regressing that group pair yourself,
          and the result is a new, named parameterisation, not a hole filled
          in somebody else's published matrix.
        </Text>
        <Text size="sm" mt={6}>
          Which is why the engine treats them differently.  Refusing on a
          missing group pair would make hundreds of otherwise usable systems
          unusable, so it runs and <strong>lists every gap by name at
          construction</strong> — once, where the group set is built, never
          inside the flash loop that would print it thousands of times.  The
          gaps are a property of the parameter table, not of the state being
          solved.
        </Text>
        <Text size="xs" c={INK} mt={6}>
          <Code style={{ fontSize: 11 }}>UNIFAC.cpp:145-151, UNIFAC.cpp:196-208,
          UNIFAC.cpp:225-253</Code>
        </Text>
      </Alert>
  );

  const tailNode = (
      <Box>
        <Title order={5}>What it costs, and where it breaks</Title>
        <Text size="sm" mt={4}>
          Predictive here means <strong>no data on your pair was used</strong>,
          never <em>as accurate as a fit</em> — and the comparison page prices
          that difference in kelvin on a real dataset.  The characteristic
          failures follow from step 2's assumption rather than from any
          parameter: molecules whose groups sit close enough to feel each
          other (proximity effects), isomers that decompose into the same
          group list and are therefore the same molecule to this model, and
          anything whose behaviour is dominated by a structure the group
          decomposition cannot see.
        </Text>
      </Box>
  );

  const doc: LessonDoc = {
    title: "UNIFAC, derived",
    lead,
    question: "How to price a pair nobody has ever measured.  Read this after Local composition: "
      + "UNIFAC is not a new theory but UNIQUAC's residual term evaluated one level down, on "
      + "groups instead of molecules — and saying so is more useful than deriving the lattice "
      + "a third time.",
    steps: UNIFAC_STEPS, quiz: UNIFAC_QUIZ, limits: [],
    sections: {
      question: UNIFAC_STEPS.slice(0, 2).map((s) => ({ kind: "bench" as const, node: stepNode(s) })),
      try: [],
      see: UNIFAC_STEPS.slice(2).map((s) => ({ kind: "bench" as const, node: stepNode(s) })),
      why: [{ kind: "bench", node: alertNode }, { kind: "bench", node: tailNode }],
    },
  };
  return <LessonDocument tool="unifac-theory" doc={doc} />;
}
