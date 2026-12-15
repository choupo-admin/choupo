# C720 -- duplicate explanations folded into one home

Design, 2026-12-15.  Item C720 (`BACKLOG.tsv:678`): the same concept is
explained from scratch in several chapters; with the concept links of C719
each concept has ONE home, and the other chapters should summarise and link.

**The principle (external opinion of 2026-12-15, adopted in the item):** the
single home owns the DEFINITION, the FOUNDATION and the DERIVATION.  The
LOCAL CONTEXT stays in the chapter that uses the concept (in pipe flow the
characteristic length is the inside diameter), so that reading does not become
a chain of jumps.  Nothing is rewritten for taste.

Every count below was measured on 2026-12-15 on this tree (merge of
`claude/choupo-simulator-new-session-s494v2`, head `623a8ceb9e`) with the
script of Appendix A, on the list the application itself resolves
(`buildConceptIndex()`, `gui/src/ui/methods/conceptIndex.ts:98`): 62
concepts (`generated/conceptLinks.json`, `conceptCount`), 2022 sections
(1169 steps, 853 limits) of 138 live tools.  The design moves no number of
the engine and writes no equation.

## 0. The bad news first

1. **The item's headline overstates the problem.**  "The operating line in 8
   chapters, the activity coefficient in 10" counted TITLES (C719 design,
   finding F1, `docs/design/c719-concept-links.md:316`).  Read one by one,
   most of those sections are not a second definition: each writes the
   balance of ITS OWN equipment (a flash, a column section, an absorber, a
   cooling tower, a stirred tank), with a different equation.  That is the
   local context the principle keeps.  Of the 106 flagged pairs, **16 (15
   sections) repeat a definition or a derivation and lose text or move a
   home; 5 restate an equation they compute with and only gain a mark and a
   reason; 5 more only carry a title equal to the concept's.**  The other 80
   stay as they are (section 1.3).
2. **No objective rule can recognise a repeated DEFINITION in prose.**  The
   phrase heuristic ("is defined as", "is the ratio of") found 30 sentences;
   read by hand, 6 are repeated definitions and 24 are local forms, one clause
   of reminder, or another quantity.  A gate on it would be a gate on English style.  It stays a
   measurement (section 4).
3. **The equation rule has low recall until C722.**  Two chapters write the
   same relation in two notations and no string comparison sees it: the home
   writes `G^{\mathrm{E}}/RT` (`mixtureEquilibriumLesson.ts:159`), its twin
   writes `g^E/RT` (`localCompositionLesson.ts:60`).  The rule of section 4
   is a tripwire against copy-and-paste, not a proof of absence.
4. **Duplicates exist outside the 62 concepts and this measurement cannot
   attribute them:** "Wilson equation" is a step title in two chapters with
   the same equation; the Staverman-Guggenheim combinatorial part is written
   twice with two identical equations (`cosmoSacTheoryLesson.ts`,
   `unifacTheoryLesson.ts`, both titled "Combinatorial part"); three rate
   equations are identical in `knowKLesson.ts` and `methaneAssemblyLesson.ts`;
   the plug-flow design equation in `levenspielLesson.ts` and
   `reactorBalancesLesson.ts`.  They need a home DECLARED first (slice F5).
5. **Three homes chosen by C719 are the weaker text of the pair** (section
   2, cases 5, 13, 18): the fold there is a move of the home, and one of them
   needs the architect's word.

## 1. The measurement

### 1.1 Signals (all objective, all read from the lesson objects)

For each concept `c` with home section `h`, and each section `u` of ANOTHER
tool:

| signal | test | what it means |
|---|---|---|
| T | the folded title of `u` matches a term of `c` (whole words, `not` contexts removed; the matcher of rule L4, `gui/tests/conceptLinks.test.ts:78`) | the section is titled after the concept |
| E | an equation of `u.formula` or of a `u.derivation[].eq` is canonically EQUAL to an equation of `h.formula` or `h.derivation[].eq` | the same equation is printed twice |
| L | an equation of `u.formula` has the same left-hand side as an equation of `h.formula` and is not E | the same symbol is defined again, perhaps differently |
| D | a sentence of `u.body` or `u.note` contains a term of `c` and one of: `is defined as/by`, `defined as`, `is the ratio`, `the ratio of`, `is the product of`, `is called`, `compares the`, `measures the` | a candidate definition in prose |
| W | a `where` row of `u` glosses a symbol that `h` glosses with the concept's name | a symbol glossed again (required by `check_lesson_symbols`, so never a defect by itself) |
| V | `u` has a `derivation` and (T, or E, or L with a mention) | the section derives |

Canonical form of an equation: `\mathrm{}`, `\text{}`, `\operatorname{}`
unwrapped; `\dfrac`, `\tfrac` to `\frac`; `\left`, `\right`, the spacing
commands and all blanks removed; a `formula` is split at `\qquad`, `\quad`,
`\\` and `;`; a piece with no `=` or shorter than 8 characters is not an
equation.

A section is **flagged** when: T, or E, or V, or (L and the section mentions
the concept), or (D with L or W).  A mention alone is never flagged.

### 1.2 Numbers

| | count |
|---|---|
| (concept, section) pairs with any signal | 560 |
| of which not flagged (W alone, or L with no mention) | 454 |
| **flagged pairs** | **106** (88 steps, 18 limits) |
| distinct sections flagged | 94, in 55 chapters |
| concepts with one flagged section or more | 40 of 62 |
| flagged pairs whose section already carries the concept's mark | 53 |
| by signal, over all pairs | T 72, E 13, L 135, D 30, V 28, W 351 |
| title EQUAL to the concept's name, a term or the home's title | 10 |
| step titles that occur in two chapters or more (any subject) | 14 |
| canonical equations of 25 characters or more printed in two chapters or more (any subject) | 19 |

Flagged pairs per concept, the first twelve: activity-coefficient 10 (6
chapters), nrtl 7 (5), operating-line 6 (6), friction-factor 6 (3),
azeotrope 5, fugacity 4, unifac 4, reynolds-number 4, equation-of-state 4,
vapour-pressure 3, raoult-law 3, k-value 3.

### 1.3 What the reading of the 106 found

Every flagged pair of score 5 or more was read in full, the others by title,
opening and formula.

| class | pairs | decision |
|---|---|---|
| A. a definition or a derivation written again | 16 (15 sections; two concepts share one) | fold (section 2) |
| B. an equation of the home restated because the section computes with it | 5 | stays, carries the mark, listed with its reason (rule D2) |
| C. only a title equal to the concept's, over local content | 5 (the title is equal in 10 pairs: 3 more are in A, 1 in B, 1 is another sense) | retitled by what is local (rule D1) |
| D. the equipment's or the chapter's own form of the concept, under a title that names it | 43 | legitimate; nothing changes |
| E. another concept or another sense under a qualified title ("Segment activity coefficient", "Group activity coefficient", "The pinch" of heat, statistical degrees of freedom, the osmotic van 't Hoff relation, "Critical Reynolds numbers") | 11 | not a duplicate |
| F. flagged by an equation only, and not the concept: a generic left-hand side (`K_i`, `\ln\gamma_i`, `\alpha`, `f`), an equation of the same form, or one clause of reminder | 26 | not a duplicate; the reason signal L is not a rule |

Classes A, B and C were assigned by reading; E by a list of eleven titles; F
is every remaining pair with neither T nor E; D is what is left.  One more
case of class A (22, below) is outside the 106: only signal D found it.

Precision of each signal on the 106, by that reading (pairs of class A or B;
with C in brackets): E 10 of 13; title equal 4 of 10 (9); T 13 of 72 (18);
V 7 of 28 (8); L 5 of 27; D 6 of 10.

## 2. The cases

"Home" is the section that declares the concept today.  Words are counted on
the body with marks stripped.  Each decision says what is deleted, what stays
as local context, and where the link goes.

### Class A -- folded

**1. NRTL, `fourWaysMixtureLesson.ts:189`, step 5 "NRTL equation" (T, E, L;
133 words, 20 glossary rows).**  Home `localCompositionLesson.ts:143`.  The
formula prints `\tau_{ij} = a_{ij} + b_{ij}/T`, `G_{ij}` and the
multicomponent `\ln\gamma_i`, the home's three equations (two canonically
equal; the third differs by one summation index, `\sum_l` for `\sum_k`).
*Deleted:* the formula and its glossary.  *Stays:* "Per pair, the
dimensionless interaction parameters ... and one non-randomness constant",
and everything about the RECORD read here (256 bubble temperatures of 16
laboratories, 83 excess enthalpies, alpha fixed at 0.30, the frame of the
regression): that is this chapter's context.  *Link:* `{@nrtl|NRTL}` in the
first sentence (today the row `four-ways-mixture nrtl debt` of
`gui/tests/conceptLinkDebt.tsv:20` says the first mention is a file path; the
mark goes on the prose mention that the fold makes first).  *Title:* "NRTL
record of the pair" (rule D1).

**2. NRTL, `databaseToParametersLesson.ts:168`, step 2 "NRTL equation" (T;
130 words).**  Repeats in prose what the home says: `\tau_{ii} = 0`,
`G_{ii} = 1`, Renon and Prausnitz's `\tau_{ij} = (g_{ij} - g_{jj})/RT`, the
meaning of `b_{ij}` and `a_{ij}`.  Its formula is the BINARY form, which the
home does not print.  *Moved to the home:* the binary form, as one
`derivation` row ("for two components the sums reduce to").  *Deleted here:*
the three repeated sentences.  *Stays:* "The regression of this chapter holds
a at 0 and alpha at 0.30 and adjusts the two b.  A catalogue record may carry
its own a and alpha", and the binary formula as a restatement (class B: the
chapter's residual is computed with it).  *Title:* "NRTL form of the
regression".

**3. NRTL, `fittedModelLimitsLesson.ts:71`, step 1 "Fitted parameters and
their data" (E, L; 197 words).**  The formula prints `\tau_{ij}`, `G_{ij}`,
`g^E/RT` and `\ln\gamma_i` again.  *Deleted:* the formula and the sentence
that describes the form ("tau is linear in 1/T, so a pair carries ...").
*Stays:* what the chapter is about, "The five numbers are regressed to
measurements: bubble temperatures, vapour compositions, excess enthalpies,
the two liquids of a split" and what follows.  The mark is already there.

**4. NRTL, `slePairLesson.ts:211`, step 6 "Two NRTL parameters from the
activity coefficients" (L, T; 124 words).**  Prints the binary form and
`G_{ij}` before its own objective.  *Deleted:* the first two rows of the
formula, once the home holds the binary form (case 2).  *Stays:* the
objective `\min \sum (\ln\gamma_1 ...)^2`, alpha held at 0.3, the grid of 49
starts, the held-out points.  The mark is already there.

**5. Activity coefficient, `localCompositionLesson.ts:60`, step 1 "Activity
coefficient and excess Gibbs energy" (D, T; 201 words).**  Home
`mixtureEquilibriumLesson.ts:159`, step 4 (154 words, 2 derivation rows).
The two sections write the same two relations (`g^E/RT = \sum x_i
\ln\gamma_i`; `\ln\gamma_i` as the mole-number derivative) in two notations.
The twin OPENS with the definition ("the ratio of its fugacity to the
fugacity of an ideal solution of the same composition"); the home never
states it.  *Decision:* the home stays (it is where the fugacity of the
liquid is built, the step before); the defining sentence MOVES to it as its
first sentence, word for word, so that the card of C719 shows a definition
(rule L8, `conceptLinkDebt.tsv:34`).  *Deleted here:* the definition, the
standard state, modified Raoult's law and the formula.  *Stays (two
sentences):* "The activity coefficients of a mixture are the partial molar
properties of one function, the molar excess Gibbs energy; a model of g^E is
a model of every gamma, consistent by construction", which is what the
chapter's models are about.  The notation (`g^E` or `G^E`) is C722's ruling;
this slice keeps the home's.

**6, 7. Activity coefficient, `unifacTheoryLesson.ts:59` step 1 and
`cosmoSacTheoryLesson.ts:62` step 1 (D, T).**  Both open with the same
sentence, word for word: "The activity coefficient \(\gamma_i\) of component
\(i\) is the ratio of its activity to its mole fraction \(x_i\) in the liquid
(dimensionless)", then the standard state.  *Deleted:* that sentence in each.
*Stays:* everything from "UNIFAC writes its logarithm ..." / "COSMO-SAC
writes its logarithm ...", which then opens the section and carries the mark
`{@activity-coefficient|...}` on "its logarithm" rewritten as "the logarithm
of the activity coefficient" (the one wording change of these two cases).
Side effect wanted: the home of `unifac` then opens by naming UNIFAC.

**8. UNIFAC, `openMolecularToolsLesson.ts:620`, step 3 "Activity
coefficients from group counts: UNIFAC" (L, T, V; 211 words, 3 derivation
rows, 20 glossary rows).**  Home `unifacTheoryLesson.ts:59` and the steps
after it.  The section re-explains the model (solution of groups, the
residual as a sum over groups, the original and the Dortmund interaction).
*Deleted:* the derivation rows and the formula with its glossary.  *Stays:*
the sentences of the body that say which open tool produces the group counts
and what the engine does with them, and the mark, which is there.  The same holds for step 2,
`openMolecularToolsLesson.ts:562` (COSMO-SAC), once `cosmo-sac` has a home
(slice F5).

**10. Friction factor, `gasLineLesson.ts:155`, step 2 "Friction factor" (E,
T; 210 words).**  Home `flowInALineLesson.ts:140`.  The formula is Churchill's
expression, canonically equal to the home's.  *Deleted:* the formula, the
glossary rows of `A` and `B`, and the sentences that describe the expression.
*Stays:* the local context, which is exactly the principle's example: "The
Reynolds number of a gas line is \(\mathrm{Re} = G D/\mu\).  G and D are
constant, and the viscosity of a gas at moderate pressure depends on
temperature only, so in isothermal flow Re is the same along the line", with
its consequence for `f`.  The Darcy against Fanning sentence MOVES to the
home if the home lacks it (the builder reads `flowInALineLesson.ts:110-160`
first).  *Link:* `{@friction-factor|...}` at the first mention.  *Title:*
"Friction factor along a gas line".

**11. Wet-bulb temperature, `merkelLesson.ts:131`, step 3 "Wet-bulb
temperature of the inlet air" (D, T; 296 words).**  Home
`psychroLesson.ts:226`.  The second sentence is the home's definition again
("the steady temperature of a small wetted surface in a large stream of the
gas, where the heat transferred to the surface equals the latent heat of the
vapour leaving it").  *Deleted:* that definition; the adiabatic-saturation
contrast MOVES to the home if the home does not hold it.  *Stays:* why the
inlet wet bulb is the floor of the cold water in THIS tower, and how the
engine obtains it.  *Link:* at the first mention.  The title is local
already.

**12. Film and overall coefficients, `transferUnitLesson.ts:129`, step 2
"Film coefficients and the overall coefficient" (T, V; 206 words, 3
derivation rows).**  Homes `oneFluxManyUnitsLesson.ts:89` (film coefficient)
and the step "Overall coefficients" of the same chapter
(`docs/design/c719-concept-links.md:287`).  The derivation adds
the two film resistances again.  *Deleted:* the derivation rows that end at
the sum of resistances.  *Stays:* the step this chapter owns, "Dividing by
the gas flux turns the sum of resistances into a sum of heights, H_OG = H_G +
lambda H_L", its formula and glossary.  The marks of `two-film-model` and
`henry-law` are there; `{@mass-transfer-coefficient|...}` is added.

**13. Log-mean difference, `heatBetweenTwoStreamsLesson.ts:224`, step 5
"Integrated forms: log-mean difference and effectiveness" (T, V, W; 204
words, 2 derivation rows).**  Home today `epsilonNtuLesson.ts:296`, step 7,
which has NO derivation row and refers to "the same integration" without
writing it.  The twin is the section that integrates the rate
equation.  *Decision: the home moves* to `heatBetweenTwoStreamsLesson.ts:224`
(one `defines` entry moves; rule L1 holds because it is deleted at the old
place in the same commit; no link changes, an address is derived from the
home's title, `conceptIndex.ts:116`).  `epsilonNtuLesson.ts:296` keeps its
two sentences of statement, loses nothing else, and gains the mark.  The
test that reads its note by title (`gui/tests/physicsEpsilonNtu.test.ts:70`)
is untouched because the title stays.

**14. Tear stream, `wegsteinLesson.ts:136`, step 1 "Fixed-point form of a
recycle" (E, V; 111 words, 3 derivation rows).**  Home `tearLesson.ts:71`
(144 words, 3 derivation rows).  Both derive `x = G(x)` and the residual
`r(x) = G(x) - x = 0`.  *Deleted:* the derivation rows.  *Stays:* the body
(five sentences, already a summary, already marked) and the formula as a
restatement (class B: every later step of the chapter is written on `G` and
`r`).

**21, 22. Lewis number, `psychroLesson.ts:226` (D, L, W) and
`dryingLesson.ts:480` (limit).**  Home `dimensionlessGroupsLesson.ts:120`.
The first prints `\mathrm{Le} = \alpha/D_{AB}` in its formula; the second
defines the number in a parenthesis.  *Deleted:* that one equation of the
formula (the glossary row of `Le` stays and names the ratio in five words);
the parenthesis, replaced by `{@lewis-number|Lewis number}`.

### Class A, with the architect's word

**18. Kirchhoff's relation.**  `standardStateLesson.ts:329` (home of
`vant-hoff-equation` and `equilibrium-constant`) prints it as the first of
three derivatives; `reactionEnthalpyLesson.ts:94`, step 2 "Kirchhoff's
relation", derives it (3 rows) and has no `defines`.  The duplicate runs
from the home outwards.  *Proposed:* `reaction-enthalpy` step 2 declares
`kirchhoff-relation`; `standardStateLesson.ts:329` keeps the equation as a
restatement (its subject is the contrast of the three derivatives) with the
mark.  A new concept is a decision of the architect, not of a builder.

**30. Newton's method.**  Home `relaxationLesson.ts:198` (the scalar loop and
the line search, 132 words); `linearAlgebraLesson.ts:119` states the method
for n equations and is the home of `jacobian`.  They are not the same text
and neither is deleted; the question is only which is the better target for
the 26 chapters that link `newton-method` (`generated/conceptLinks.json`).
*Proposed:* no change in C720; noted for the architect.

### Class B -- restated, kept, marked, listed with a reason

Five flagged pairs (9, 17, 25, 26, 24) and the two restatements that remain
after a fold of class A (14, 18).

| # | section | equation of the home it restates | why it stays |
|---|---|---|---|
| 9 | `fourWaysMixtureLesson.ts:240` "UNIFAC" | `\ln\gamma_i = \ln\gamma_i^C + \ln\gamma_i^R` | one line; the chapter compares four routes side by side; marked |
| 14 | `wegsteinLesson.ts:136` | `r(x) = G(x) - x = 0` | every later step is written on it (derivation deleted, above) |
| 17 | `methaneAssemblyLesson.ts:100` "Rate constant of an elementary reaction" | `k = A T^b \exp(-E_a/RT)` | the chapter reads the three numbers of a library record into it; marked |
| 25 | `correlationSimplicityLesson.ts:228` | `f = 64/\mathrm{Re}` | another argument (a group drops out of the dimensional analysis); needs the mark |
| 26 | `fittedModelLimitsLesson.ts:118` | the binary Gibbs-Duhem equation | the consistency test integrates it; needs the mark |
| 24 | `lubScaleupLesson.ts:73` | `c_\mathrm{out}(t)/c_\mathrm{in}` (written `f(t)`; the home writes `X(t)`, so signal E does not fire: a row for C722) | the experiment's record; marked |
| 18 | `standardStateLesson.ts:329` | Kirchhoff's relation | the contrast of three derivatives (above) |

Not a restatement although signal E fires: `cosmoSacTheoryLesson.ts:62`
(`\ln\gamma = C + R` is COSMO-SAC's own split, of the same form as UNIFAC's);
`bjerrumLesson.ts:106` (electroneutrality, a balance every electrolyte
chapter writes); `thermometerTrustLesson.ts:71` (`B = bP/RT` is an auxiliary
of the cubic, not the concept).  They are `other-equation` rows of rule D2.

### Class C -- the title claims the explanation

Ten sections have a title equal to the concept's name, one of its terms or
the home's title: `databaseToParametersLesson.ts:168` and
`fourWaysMixtureLesson.ts:189` "NRTL equation"; `fourWaysMixtureLesson.ts:240`
"UNIFAC"; `fourWaysMixtureLesson.ts:306` "Azeotrope"; `mccabeLesson.ts:391`
"Azeotropes"; `psychroLesson.ts:167` "Dew point"; `kremserLesson.ts:132`
"Operating line"; `gasLineLesson.ts:155` "Friction factor"; the limits
"Film coefficients" (`heatBetweenTwoStreamsLesson.ts:336`) and "Equation of
state" (thermo-experiments).  The Find then lists two sections under one
name and a reader cannot tell the explanation from the use.  *Decision:* the
title says what is local ("Operating line of the absorber", "Dew point of
humid air", "Azeotrope on the x-y diagram", "Azeotrope of the pair seen by
four models", ...).  "Film coefficients" of the heat chapter is another
sense of the term (heat, not mass): an `other-sense` row, no change.  A
renamed title changes the section's address (`chapters.ts:46`): each rename
adds its alias row (`chapters.ts:93`).

### Class D -- legitimate repetition, against the principle

* **The equipment's own balance.**  `flashOperatingLineLesson.ts:74`,
  `columnSystemLesson.ts:169`, `kremserLesson.ts:132`,
  `batchAdsorptionLesson.ts:70`, `adsorptionOperationLesson.ts:150`,
  `merkelLesson.ts:258`: six "operating lines", six different equations, each
  derived from the balance of its own unit.  The home
  (`phaseContactLesson.ts:98`) states the general one.  The principle keeps
  them: the derivation of the unit's balance is not the derivation of the
  concept.  They carry the mark where rule L4 asks for it.
* **The local form of a dimensionless group.**  `batchAdsorptionLesson.ts:351`
  (`\mathrm{Bi} = k_L R_p/D_e`), `breakthroughLesson.ts:448`
  (`\mathrm{Pe} = uL/D_\mathrm{ax}`), `reactorBalancesLesson.ts:156` (Da as
  `k\tau`), `flowInALineLesson.ts:110` ("the ratio of inertial to viscous
  forces", one clause).  This is the principle's own example: which length,
  which coefficient, here.
* **A specialisation with its own equation.**  `psychroLesson.ts:167` (the
  dew point of a humid gas), `rayleighLesson.ts:142` (the binary relative
  volatility and its closed integral), `kremserLesson.ts:98` (Henry's law as
  the straight equilibrium line), `sourWaterLesson.ts:127` (the K-value of a
  reactive stage), `adsorbentSelectionLesson.ts:102` (Langmuir in partial
  pressure with `b(T)`), `gasLineLesson.ts:213` (the isothermal Mach number).
* **A self-sufficient entry chapter?**  Checked against the principle and
  NOT granted as a class.  The case would be `four-ways-mixture` (the
  beginner's comparison of four models) and `wegstein`.  A reader of either
  needs the equation's NAME, what goes in and what comes out, and the link;
  the derivation is not needed to follow the chapter, and the card of C719
  shows the home's first sentence without leaving the page
  (`docs/design/c719-concept-links.md`, D3).  So an entry chapter keeps a
  restated equation when it computes with it (class B) and never a
  derivation.

## 3. Risks

| risk | measured fact | mitigation |
|---|---|---|
| a test pins a title that the fold renames | `gui/tests/fourWaysMixtureTool.test.ts:100` and `:280` ("NRTL equation", "UNIFAC"), `gasLine.test.ts:374`, `kremserLesson.test.ts:53`, `flowInALine.test.ts:97`, `localCompositionLesson.test.ts:55` and `:284`, `merkelLesson.test.ts:87` and `:552`, `wegsteinLesson.test.ts:208`, `heatBetweenTwoStreams.test.ts:110`, `epsilonNtuLesson.test.ts:49` | the slice that renames owns the test file and edits the title in the same commit; a test that reads a step's formula by title (`fourWaysMixtureTool.test.ts:280`) is read first: if it asserts the formula, the assertion moves to the home's test |
| a deep link to a renamed section dies | the address is the title's slug (`chapters.ts:46`) | one alias row per rename (`chapters.ts:93`); `chapterOrder.test.ts` holds each alias to a drawn heading |
| a quiz question tests the folded step | `LessonQuiz.steps` are step NUMBERS (`lessonQuiz.tsx:104`); `fourWaysMixtureLesson.ts:442` (`fit-scope`, steps [5]) tests case 1's step; `merkelLesson.ts:512` (`floor`, steps [3]) case 11's; `localCompositionLesson.ts:335` (`nrtl-alpha`, steps [4]) the home of `nrtl`, which gains a row | NO step is deleted or renumbered in C720: a fold shortens a section, it never removes it.  Each slice reads the questions whose `steps` name a folded step and confirms that the feedback does not quote a deleted sentence |
| prose that says "the first section", "step 5" | 2 such references in `fourWaysMixtureLesson.ts`, 2 in `wegsteinLesson.ts`, 1 in `cosmoSacTheoryLesson.ts` (grep of "the first section / previous section / preceding step / as step N") | no renumbering, so they stay true; the slice greps its own files after the edit |
| `check_lesson_prose_citations` | a per-file ratchet that fails in BOTH directions: more unmanaged citations than the pin (`bin/curate/check_lesson_prose_citations.py:75`) and fewer (`:78`) | a deleted sentence that held a file citation lowers the pin in the same commit; a sentence MOVED to a home raises that file's count, so a moved citation is written as a managed one |
| `check_lesson_typed_numbers` | per-file pins, "may only fall, a fall may be DRIFT" (`bin/curate/check_lesson_typed_numbers.py:342`) | case 1 keeps every number of the record (256, 16, 83, 0.30) in the section that reads the record; a slice reports each pin it lowered, with the sentence that held the number |
| `check_lesson_symbols` | every symbol of a `formula` must be glossed; the debt registry is empty and kept so (`bin/curate/check_lesson_symbols.py:65`) | a deleted formula takes its glossary rows with it; a formula moved to a home brings them |
| a number loses its home | rule "one quantity, one value" (`CLAUDE.md` section 2) | no number is deleted without the slice naming where it still stands; a number that existed only in the deleted text and is not local context moves to the home with its origin |
| the home's card changes | the card shows the home's first sentence (rule L8, `conceptLinkDebt.tsv:34`) | cases 5, 6, 7 improve it; each slice re-runs `conceptLinks.test.ts` |
| C722 (notation) | the symbols of two neighbours meet when one is folded into the other (case 5: `g^E`, `G^E`) | ORDER: C720 first, as `BACKLOG.tsv:680` already states (C722 depends on C720).  Reasons: after the fold there are fewer places to rename; and a fold never CHOOSES a notation, the home's stands.  After C722 the measurement is run again: equations that were twins in two notations become signal E and enter rule D2 as debt |
| recorded DOM | `gui/tests/lessonAnchors.test.ts` | re-recorded only for the chapters a slice edits, named in its report |

## 4. The rules that keep it folded

Two rules are objective and are proposed.  One was measured and dropped; one
is not objective and is refused.

**D1 -- one section named after a concept.**  Outside the home's tool, no
step or limit has a title that, folded, EQUALS the concept's `name`, one of
its `terms`, or the home section's title.  Failures today: 10 (class C).
The defect it catches: two sections that both present themselves as the
explanation.  An exception is a row of kind `other-sense` with its reason
(one today: "Film coefficients" of heat).

**D2 -- a restated equation is marked and listed.**  A step outside the
home's tool whose `formula` or `derivation[].eq` contains an equation
canonically equal (the form of section 1.1, 8 characters or more) to an
equation of the home's `formula` or derivation fails unless (a) a prose field
of the same step carries `{@id}` of that concept, and (b) it has a row in the
debt file of kind `restated` (permanent, with what the section computes with
it), `other-equation` (permanent: an equation of the same form that is not
the concept) or `debt`.  Failures today: 13 pairs, 5 of them with no mark of
the concept in the step.  After the folds: `other-equation` 3, `restated` 6
(cases 9, 14, 17, 25, 26, and case 2's binary form once the home prints it),
7 with case 18, `debt` 0.  The defect it catches: the copy-and-paste of a
home's equation into a new chapter with no way back to its derivation (case
10 was exactly that: `gasLineLesson.ts:155`, no mark of `friction-factor`).

**Considered and not proposed: "no derivation outside the home".**  A step
that prints a home's equation AND has a `derivation` (signals E and V): 5
pairs in 4 sections today.  One is a repeated derivation
(`wegsteinLesson.ts:136`), one is the derivation the home lacks
(`reactionEnthalpyLesson.ts:94`), one is another argument for the same result
(`correlationSimplicityLesson.ts:228`), one is an auxiliary equation
(`thermometerTrustLesson.ts:71`).  Right once in four: it would be a rule
with more exceptions than catches.  D2's row carries the fact instead (a
column `derives`), so a reviewer sees it.

Both rules live in `gui/tests/conceptLinks.test.ts` beside L1-L8, read the
same index, and share one file `gui/tests/conceptDuplicateDebt.tsv`
(`tool`, `section key`, `concept`, `rule`, `kind`, `derives`, `reason`),
held EQUAL to the failures in both directions, as the link debt is held
(`gui/tests/conceptLinks.test.ts:194`, rule L6).

**Refused: a rule on prose.**  "A sentence outside the home that defines the
concept" has no objective test: signal D is right 6 times in 30.  It stays in
the measurement script, which the architect runs before an EduTools batch is
called done and reads; its output is a list to read, not a verdict.

**Honest limits of D2.**  It compares strings.  A renamed index
(`\sum_l` for `\sum_k`, case 1), another notation (case 5), or an equation
written in the body between `\( \)` escapes it.  It is a tripwire for the
commonest way a duplicate is born, not a proof that none exists.

## 5. Building slices

One general each (Sonnet), its own worktree, about 60 tool calls.  Slices F1
to F4 own DISJOINT lesson modules, so they can run two at a time; F0 lands
first because the others shrink its debt file.  Validation by reach, read
from `bin/integrate --plan` before launching: `gui/` moves, so `--gui` and
the text gates (`check_lesson_symbols`, `check_lesson_typed_numbers`,
`check_lesson_prose_citations`, `check_concept_links`); no engine path, no
golden, no full sweep.

What a builder may write: deletions; a sentence MOVED word for word; a
concept mark; a title of class C; one connecting clause where a deletion
leaves a sentence without its subject.  Nothing else.  Every slice reports,
per section: words before and after, each sentence deleted, each sentence
moved and to where, each pin lowered.

**F0 -- the rules and the measurement.**  Owns
`gui/tests/conceptLinks.test.ts` (D1, D2), new
`gui/tests/conceptDuplicateDebt.tsv` (equal to today's failures),
`bin/curate/concept_links.mjs` (a `--units` output: tool, module, kind,
title, key and the row of every section, the input of the script), new
`bin/curate/measure_duplicate_explanations.py` (Appendix A, read-only),
`docs/eduToolsGuide.tex` (section "Links between chapters",
`\label{sec:edu-concept-links}`, line 3056: what belongs to the home, what
stays local, the two rules and the file), `docs/ai/edutools.md` (one
paragraph).  Acceptance: D1 and D2 green with the file equal to the failures
(10 rows of D1, 13 of D2); deleting one row makes the test fail
and name the section; the script reproduces the table of section 1.2 on the
unchanged tree; the EduTools Guide PDF rebuilt.

**F1 -- activity models** (cases 1-9, class C rows of these files).  Owns
`fourWaysMixtureLesson.ts`, `databaseToParametersLesson.ts`,
`fittedModelLimitsLesson.ts`, `slePairLesson.ts`,
`localCompositionLesson.ts`, `mixtureEquilibriumLesson.ts`,
`unifacTheoryLesson.ts`, `cosmoSacTheoryLesson.ts`,
`openMolecularToolsLesson.ts` and their tests
(`fourWaysMixtureTool.test.ts`, `localCompositionLesson.test.ts`).
Acceptance: the debt rows of these files are gone or of a permanent kind;
the home of `nrtl` holds the binary form; the home of `activity-coefficient`
opens with the definition and its L8 state is green; the quiz questions
`fit-scope` and `nrtl-alpha` read against the folded steps.

**F2 -- flow, heat and humid air** (cases 10, 11, 13, 21, 22, 25).  Owns
`gasLineLesson.ts`, `flowInALineLesson.ts`, `correlationSimplicityLesson.ts`,
`merkelLesson.ts`, `psychroLesson.ts`, `dryingLesson.ts`,
`heatBetweenTwoStreamsLesson.ts`, `epsilonNtuLesson.ts` and their tests.
Acceptance: as F1; `log-mean-difference` is declared by
`heat-between-two-streams` and by nothing else; `generated/conceptLinks.json`
and `docs/ai/edutools-concepts.md` regenerated (the home's chapter changed).

**F3 -- contact, separation and recycle** (cases 12, 14, 16, 24, the class C
titles of `mccabeLesson.ts` and `kremserLesson.ts`).  Owns
`transferUnitLesson.ts`, `oneFluxManyUnitsLesson.ts`, `kremserLesson.ts`,
`mccabeLesson.ts`, `wegsteinLesson.ts`, `tearLesson.ts`,
`lubScaleupLesson.ts` and their tests.  Acceptance: as F1.

**F4 -- reaction** (cases 17, 18 once the architect has ruled).  Owns
`reactionEnthalpyLesson.ts`, `standardStateLesson.ts`,
`methaneAssemblyLesson.ts`, `knowKLesson.ts`.  Acceptance: as F1;
`kirchhoff-relation` declared once if ruled so.

**F5 -- homes for the duplicates outside the 62** (section 0, item 4):
`wilson-equation`, `uniquac`, `cosmo-sac`, the Staverman-Guggenheim
combinatorial part, the fall-off rate constant, the plug-flow design
equation.  A DESIGN step first (which section is the home, by the criterion
of case 13: the one that derives), then a slice like F1.  After F1-F4, on
the measurement run again.

Documentation acceptance (rule 3 of `CLAUDE.md`, for a text mechanism with no
model, as C719 read it, `docs/design/c719-concept-links.md` section 8): the
EduTools Guide section with its label (F0) and its PDF; the Theory Guide
gains nothing, no equation is new; the Tutorials Guide and
`docs/tutorials-catalogue.md` are untouched because no case is added, and
each slice says so; `docs/ai/edutools-concepts.md` regenerated when a home
moves (F2, F4, F5).  BRAIN row "EduTools and GUI" gains one dated line when
F1-F4 have landed: sections folded, debt rows left, by kind.

## 6. What this design does not do

No section is deleted or renumbered; no chapter is merged; no notation is
chosen (C722); no sentence is rewritten for style; no home is written for a
concept that has none (C721, and F5 for the six named here); the sixteen
inline-TSX chapters are not read (they hold no lesson module,
`docs/design/c719-concept-links.md` section 1), so every count is a lower
bound.

## Appendix A -- the measurement, reproducible

Two files, both read-only.  The first asks the bundler for the sections (the
route of `bin/curate/concept_links.mjs:87`); in the build it becomes that
script's `--units` output.  Run: `node dump_units.mjs <repo> units.json`,
then `python3 measure.py units.json --tsv out.tsv`.

```js
import fs from "node:fs"; import path from "node:path"; import url from "node:url";
const ROOT = process.argv[2]; const GUI = path.join(ROOT,"gui");
const { createServer } = await import(url.pathToFileURL(path.join(GUI,"node_modules/vite/dist/node/index.js")).href);
const server = await createServer({ root: GUI, appType:"custom", logLevel:"silent", clearScreen:false, server:{middlewareMode:true, ws:false, hmr:false, watch:null}});
try {
  const mod = await server.ssrLoadModule("/src/ui/methods/conceptIndex.ts");
  const ix = mod.buildConceptIndex();
  const out = { concepts: ix.all.map(c=>({id:c.id,name:c.name,terms:c.terms,not:c.not,tool:c.tool,key:c.key,title:c.title,module:c.module})),
    units: ix.units.map(u=>({tool:u.tool,module:u.module,kind:u.kind,title:u.title,key:u.key,row:u.row,defines:u.defines.map(d=>d.id)})) };
  fs.writeFileSync(process.argv[3], JSON.stringify(out));
  console.log(out.concepts.length, out.units.length);
} finally { await server.close(); }
process.exit(0);
```

```python
#!/usr/bin/env python3
"""measure_duplicate_explanations (C720 draft): read-only.
usage: measure.py units.json [--tsv out.tsv] [--concept id]"""
import json, re, sys, unicodedata, collections

MARK = re.compile(r"\{@([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^{}|]*))?\}")
def strip_marks(t):
    return MARK.sub(lambda m: m.group(2) if m.group(2) is not None else m.group(1).replace("-", " "), t)
def fold(s):
    s = unicodedata.normalize("NFKD", strip_marks(s))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[-\u2010-\u2015]", " ", s)
def term_rx(terms):
    alts = sorted({re.escape(fold(t)) for t in terms}, key=len, reverse=True)
    return re.compile(r"(?<![a-z0-9])(?:" + "|".join(alts) + r")(?![a-z0-9])")

# --- canonical equations --------------------------------------------------
SPACING = re.compile(r"\\(?:left|right|big|Big|bigg|Bigg|displaystyle|textstyle|,|!|;|:|quad|qquad)(?![a-zA-Z])|\\ |[\s~]")
SPLIT = re.compile(r"\\qquad|\\quad|\\\\|;\s|,\s*\;|\\text\{\s*(?:and|with|where|so|,)\s*\}")
def canon(eq):
    eq = re.sub(r"\\(?:mathrm|text|mathit|operatorname)\{([^{}]*)\}", r"\1", eq)
    eq = re.sub(r"\\[dt]frac", r"\\frac", eq)
    eq = SPACING.sub("", eq)
    return eq.strip(".,;")
def equations(formula):
    out = []
    for part in SPLIT.split(formula or ""):
        c = canon(part)
        if "=" in c and len(c) >= 8: out.append(c)
    return out
def lhs(c):
    return c.split("=", 1)[0]

DEF = re.compile(r"\b(is defined (as|by)|defined as|is the ratio|the ratio of|is the product of|is called|compares the|measures the|is the name)\b")
def sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.;])\s+(?=[A-Z\\(])", strip_marks(text)) if s.strip()]

def main():
    d = json.load(open(sys.argv[1]))
    units = d["units"]; concepts = d["concepts"]
    homes = {}
    for u in units:
        for cid in u["defines"]: homes[cid] = u
    rows = []
    for c in concepts:
        h = homes[c["id"]]; rx = term_rx(c["terms"])
        nots = [fold(n) for n in c.get("not", [])]
        h_eqs = set(equations(h["row"].get("formula")))
        for dv in h["row"].get("derivation", []) or []: h_eqs |= set(equations(dv.get("eq")))
        h_lhs = {lhs(e) for e in equations(h["row"].get("formula"))}
        # the symbols the home glosses BY the concept's name
        h_syms = {canon(g["sym"]) for g in h["row"].get("where", []) or [] if rx.search(fold(g.get("means", "")))}
        for u in units:
            if u["tool"] == h["tool"]: continue
            r = u["row"]
            title = fold(u["title"])
            for n in nots: title = title.replace(n, " ")
            ev = {}
            if rx.search(title): ev["T"] = u["title"]
            eqs = equations(r.get("formula"))
            d_eqs = [e for dv in (r.get("derivation") or []) for e in equations(dv.get("eq"))]
            same = [e for e in eqs + d_eqs if e in h_eqs]
            if same: ev["E"] = same[0]
            same_lhs = [e for e in eqs if lhs(e) in h_lhs and e not in h_eqs]
            if same_lhs: ev["L"] = same_lhs[0]
            body = " ".join([r.get("body", ""), r.get("note", "") or ""])
            ds = []
            for s in sentences(body):
                f = fold(s)
                for n in nots: f = f.replace(n, " ")
                m = rx.search(f)
                if m and DEF.search(f): ds.append(s)
            if ds: ev["D"] = ds[0]
            w = [g for g in (r.get("where") or []) if canon(g["sym"]) in h_syms]
            if w: ev["W"] = w[0]["sym"] + " = " + w[0]["means"]
            mentions = bool(rx.search(fold(body))) or "T" in ev
            if r.get("derivation") and ("T" in ev or "E" in ev or ("L" in ev and mentions)): ev["V"] = str(len(r["derivation"]))
            # a repeated EXPLANATION, not a mention
            strong = "T" in ev or "E" in ev or "V" in ev or ("L" in ev and mentions) or ("D" in ev and ("L" in ev or "W" in ev))
            if not ev: continue
            score = 4*("E" in ev) + 3*("T" in ev) + 3*("V" in ev) + 2*("L" in ev and mentions) + 2*("D" in ev) + ("W" in ev)
            marked = c["id"] in MARK.findall(json.dumps(r)) or any(m[0] == c["id"] for m in MARK.findall(json.dumps(r, ensure_ascii=False)))
            rows.append(dict(concept=c["id"], home=h["tool"], tool=u["tool"], module=u["module"], kind=u["kind"], title=u["title"],
                             n=r.get("n"), ev=ev, strong=strong, score=score, marked=marked, words=len(strip_marks(r.get("body","")).split())))
    return d, rows

if __name__ == "__main__":
    d, rows = main()
    strong = [r for r in rows if r["strong"]]
    print("concepts", len(d["concepts"]), "units", len(d["units"]), "evidence rows", len(rows), "strong", len(strong))
    cnt = collections.Counter(k for r in rows for k in r["ev"])
    print("by signal (all rows):", dict(cnt))
    print("strong by signal:", dict(collections.Counter(k for r in strong for k in r["ev"])))
    per = collections.defaultdict(list)
    for r in strong: per[r["concept"]].append(r)
    print("concepts with >=1 strong:", len(per))
    for cid, rs in sorted(per.items(), key=lambda kv: -len(kv[1])):
        print(f"{cid:38s} steps {len(rs):3d} chapters {len({r['tool'] for r in rs}):3d} T {sum('T' in r['ev'] for r in rs)} E {sum('E' in r['ev'] for r in rs)} L {sum('L' in r['ev'] for r in rs)} D {sum('D' in r['ev'] for r in rs)} V {sum('V' in r['ev'] for r in rs)}")
    if "--tsv" in sys.argv:
        with open(sys.argv[sys.argv.index("--tsv")+1], "w") as f:
            f.write("concept\thome\ttool\tmodule\tkind\tn\ttitle\tsignals\tscore\tstrong\twords\tevidence\n")
            for r in sorted(rows, key=lambda r: (-r["score"], r["concept"], r["tool"])):
                f.write("\t".join(str(x) for x in [r["concept"], r["home"], r["tool"], r["module"], r["kind"], r["n"], r["title"], "".join(sorted(r["ev"])), r["score"], int(r["strong"]), r["words"], json.dumps(r["ev"], ensure_ascii=False)]) + "\n")
```
