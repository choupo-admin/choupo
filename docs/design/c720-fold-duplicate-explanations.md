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
   local context the principle keeps.  Of the 106 flagged pairs, after the
   review of 2026-12-15, **13 (12 sections) repeat a definition or a
   derivation and lose text; 8 restate an equation they compute with and
   only gain a mark and a reason; 5 more only carry a title equal to the
   concept's.**  The other 80 stay as they are (section 1.3).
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
5. **No home moves.**  The first draft moved the home of the log-mean
   difference and proposed to move a sentence into the home of the activity
   coefficient; the review refused both (section 7, B1 and C1).  Two NEW
   concepts are declared, by the architect's decision: `kirchhoff-relation`
   (case 12) and `overall-mass-transfer-coefficient` (case 10).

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
| A. a definition or a derivation written again | 13 (12 sections; two concepts share one) | fold (section 2) |
| B. an equation of the home restated because the section computes with it | 8 | stays, carries the mark, listed with its reason (rule D2) |
| C. only a title equal to the concept's, over local content | 5 (the title is equal in 10 pairs: 2 more are in A, 2 in B, 1 is another sense) | retitled by what is local (rule D1) |
| D. the equipment's or the chapter's own form of the concept, under a title that names it | 43 | legitimate; nothing changes |
| E. another concept or another sense under a qualified title ("Segment activity coefficient", "Group activity coefficient", "The pinch" of heat, statistical degrees of freedom, the osmotic van 't Hoff relation, "Critical Reynolds numbers") | 11 | not a duplicate |
| F. flagged by an equation only, and not the concept: a generic left-hand side (`K_i`, `\ln\gamma_i`, `\alpha`, `f`), an equation of the same form, or one clause of reminder | 26 | not a duplicate; the reason signal L is not a rule |

Classes A, B and C were assigned by reading; E by a list of eleven titles; F
is every remaining pair with neither T nor E; D is what is left.  The table
is the classification AFTER the review (section 7): four pairs left A (three
to B, one to D) and one pair of D entered A.  One more case of class A (13,
below) is outside the 106: only signal D found it.

Precision of each signal on the 106, by the reading (pairs of class A or B;
with C in brackets; A and B swap members in the review, their sum moves by
zero): E 10 of 13; title equal 4 of 10 (9); T 13 of 72 (18); V 7 of 28 (8);
L 5 of 27; D 6 of 10.

## 2. The cases

"Home" is the section that declares the concept today.  Words are counted on
the body with marks stripped.  Each decision says what is deleted, what stays
as local context, and where the link goes.

Cases are numbered 1 to 27 without gaps; section 7 maps the numbers of the
first draft to these.

### Class A -- folded (text is deleted)

**1. NRTL, `databaseToParametersLesson.ts:168`, step 2 "NRTL equation" (T;
130 words).**  Home `localCompositionLesson.ts:143`.  Repeats in prose what
the home says: `\tau_{ii} = 0`, `G_{ii} = 1`, Renon and Prausnitz's
`\tau_{ij} = (g_{ij} - g_{jj})/RT`, the meaning of `b_{ij}` and `a_{ij}`.
Its formula is the BINARY form, which the home does not print.  *Moved to
the home:* the binary form, as one `derivation` row ("for two components the
sums reduce to").  *Deleted here:* the three repeated sentences.  *Stays:*
"The regression of this chapter holds a at 0 and alpha at 0.30 and adjusts
the two b.  A catalogue record may carry its own a and alpha", and the binary
formula as a restatement (class B: the chapter's residual is computed with
it).  The mark is there.  *Title:* "NRTL form of the regression" (rule D1).

**2. NRTL, `fittedModelLimitsLesson.ts:71`, step 1 "Fitted parameters and
their data" (E, L; 197 words).**  The formula prints `\tau_{ij}`, `G_{ij}`,
`g^E/RT` and `\ln\gamma_i` again.  *Deleted:* the formula with its glossary.
*Stays:* the whole body, and in particular the enumeration of the five
numbers of a pair (`a_{ij}`, `a_{ji}`, `b_{ij}`, `b_{ji}` and one
`\alpha_{ij}`): it is what "the five numbers are regressed to measurements"
refers to, and the chapter is about those five.  The mark is there.

**3. Activity coefficient, `localCompositionLesson.ts:60`, step 1 "Activity
coefficient and excess Gibbs energy" (D, T; 201 words).**  Home
`mixtureEquilibriumLesson.ts:159`, step 4.  The two sections write the same
two relations (`g^E/RT = \sum x_i \ln\gamma_i`; `\ln\gamma_i` as the
mole-number derivative) in two notations.  *Deleted here, and only here:* the
definition by the ratio of fugacities with its standard state, the sentence
of modified Raoult's law, and the formula with its glossary.  *Stays:* the
sentence of `g^E` ("The activity coefficients of a mixture are the partial
molar properties of one function, the molar excess Gibbs energy ...") and
everything that describes the chapter's figure and its controls.  NOTHING
moves to `mixtureEquilibriumLesson.ts`: the home is not edited by this case.
The marks of `activity-coefficient`, `fugacity` and `raoult-law` are there;
a mark whose sentence is deleted moves to the next mention (rule L4).  The
notation (`g^E` or `G^E`) is C722's ruling.

**4, 5. Activity coefficient, `unifacTheoryLesson.ts:59` step 1 and
`cosmoSacTheoryLesson.ts:62` step 1 (D, T).**  Both open with the same
sentence, word for word: "The activity coefficient \(\gamma_i\) of component
\(i\) is the ratio of its activity to its mole fraction \(x_i\) in the liquid
(dimensionless)", then the standard state.  *Deleted:* that sentence in each.
*Stays:* everything from "UNIFAC writes its logarithm ..." / "COSMO-SAC
writes its logarithm ...", which then opens the section, with "its logarithm"
written as "the logarithm of the {@activity-coefficient|activity
coefficient}" (the one wording change of these two cases).  Side effect
wanted: the home of `unifac` then opens by naming UNIFAC.

**6. UNIFAC, `openMolecularToolsLesson.ts:620`, step 3 "Activity
coefficients from group counts: UNIFAC" (L, T, V; 211 words, 3 derivation
rows).**  Home `unifacTheoryLesson.ts:59` and the steps after it.  *Deleted,
and nothing else:* the re-explanation of the ORIGINAL model, that is the
sentence of the "solution of groups" and, if the derivation carries it, the
row that writes `\ln\Gamma_k` as the home's step 5 does
(`unifacTheoryLesson.ts:150`).  *Stays:* the combinatorial part and the
interaction `\Psi` of the Dortmund modification, with their formula and
glossary: `unifacTheoryLesson.ts` has no Dortmund form, and it is the subject
of this chapter.  The mark is there.

**7. Friction factor, `gasLineLesson.ts:155`, step 2 "Friction factor" (E,
T; 210 words).**  Home `flowInALineLesson.ts:140`.  The formula is Churchill's
expression, canonically equal to the home's.  *Deleted:* the formula, the
glossary rows of `A` and `B`, and the sentences that describe the expression.
*Stays:* the local context, which is the principle's own example: "The
Reynolds number of a gas line is \(\mathrm{Re} = G D/\mu\).  G and D are
constant, and the viscosity of a gas at moderate pressure depends on
temperature only, so in isothermal flow Re is the same along the line", with
its consequence for `f`.  The Darcy against Fanning sentence stays here
unless the home already holds it.  *Link:* `{@friction-factor|...}` at the
first mention (none today).  *Title:* "Friction factor along a gas line".

**8. Friction factor, `pumpSystemLesson.ts:134`, step 3 "Friction factor and
fittings" (T; 119 words).**  Classed D in the first draft; the review found
that it writes Churchill's expression in full (section 7, C1).  *Deleted:*
the expression and the sentences that describe it.  *Stays:* that the pipe
unit takes the factor from the correlation the case declares, which one the
case of the figure declares, and the fittings.  *Link:* the mark of
`friction-factor`.  `gui/tests/pumpSystemLesson.test.ts:407` ("Churchill's
expression and the regime limits are those of the Friction factor section")
reads this text: the builder reads the test first and moves its assertion to
the home's test if it asserts the expression.

**9. Wet-bulb temperature, `merkelLesson.ts:131`, step 3 "Wet-bulb
temperature of the inlet air" (D, T; 296 words).**  Home
`psychroLesson.ts:226`.  *Deleted:* ONE sentence, the definition ("The
wet-bulb temperature is the steady temperature of a small wetted surface in
a large stream of the gas, where the heat transferred to the surface equals
the latent heat of the vapour leaving it; ...").  *Stays:* everything else,
the contrast with the adiabatic-saturation temperature included.  *Link:* the
mark at the first mention.

**10. Overall coefficient, `transferUnitLesson.ts:129`, step 2 "Film
coefficients and the overall coefficient" (T, V; 206 words, 3 derivation
rows).**  The derivation adds the two film resistances again, which
`oneFluxManyUnitsLesson.ts:262`, step 5 "Overall coefficients", already does
(`1/K_y = 1/k_y + m/k_x`).  DECISION of the architect: that step declares a
new concept `overall-mass-transfer-coefficient` (name "Overall mass-transfer
coefficient"); its body gains or reorders ONE sentence so that the first one
names the concept (rule L8).  *Deleted in `transferUnitLesson.ts`:* the
derivation rows that end at the sum of resistances.  *Stays:* the step this
chapter owns, "Dividing by the gas flux turns the sum of resistances into a
sum of heights, H_OG = H_G + lambda H_L", its formula and glossary.  *Link:*
`{@overall-mass-transfer-coefficient|...}`; the other chapters that name the
overall mass coefficient get their mark or their debt row by rule L4.

**11. Tear stream, `wegsteinLesson.ts:136`, step 1 "Fixed-point form of a
recycle" (E, V; 111 words, 3 derivation rows).**  Home `tearLesson.ts:71`.
Both derive `x = G(x)` and the residual `r(x) = G(x) - x = 0`.  *Deleted:*
the derivation rows.  *Stays:* the body (already a summary, already marked)
and the formula as a restatement (class B: every later step is written on
`G` and `r`).

**12. Kirchhoff's relation.**  `standardStateLesson.ts:329` (home of
`vant-hoff-equation` and `equilibrium-constant`) prints it as the first of
three derivatives; `reactionEnthalpyLesson.ts:94`, step 2 "Kirchhoff's
relation", derives it (3 rows).  DECIDED (decision records): step 2 of
`reaction-enthalpy` declares `kirchhoff-relation`.  For rule L8 the slice
writes ONE sentence in that body, taken word for word from
`standardStateLesson.ts`: "Kirchhoff's relation gives the change of the
standard reaction enthalpy."  `standardStateLesson.ts:329` keeps the equation
as a restatement (its subject is the contrast of the three derivatives) and
its mention becomes `{@kirchhoff-relation|Kirchhoff's relation}`.  No text is
deleted in either.

**13. Lewis number, `dryingLesson.ts:480`, limit "Wet-bulb temperature at
Lewis factor one" (outside the 106; signal D only).**  Home
`dimensionlessGroupsLesson.ts:120`.  The limit defines the number in a
parenthesis and gives its value for air and water.  *Deleted:* the defining
clause only ("the Lewis number is the ratio of the thermal to the mass
diffusivity of the gas").  *Stays:* "for air and water it is about 0.85 to
0.9" (`dryingLesson.ts:485`): the number has no other place, and it is why
the assumption is close.  If the clause cannot be cut without breaking the
sentence, the limit stays as it is and only gains the mark.

### Class B -- restated, kept, marked, listed with a reason

| # | section | equation of the home it restates | why it stays |
|---|---|---|---|
| 14 | `fourWaysMixtureLesson.ts:189` "NRTL equation" | `\tau_{ij}`, `G_{ij}`, the multicomponent `\ln\gamma_i` | the chapter evaluates four models side by side on one record; gains the mark (the word NRTL enters the first sentence, which today has only the file path: `conceptLinkDebt.tsv:20`, a row that then goes); title by rule D1: "NRTL record of the pair" |
| 15 | `slePairLesson.ts:211` "Two NRTL parameters from the activity coefficients" | the binary form (once the home prints it, case 1) | the least-squares objective is written on it, with `\tau = b/T`; marked |
| 16 | `fourWaysMixtureLesson.ts:240` "UNIFAC" | `\ln\gamma_i = \ln\gamma_i^C + \ln\gamma_i^R` | one line; marked; title by rule D1: "UNIFAC on the pair" |
| 17 | `heatBetweenTwoStreamsLesson.ts:224` "Integrated forms: log-mean difference and effectiveness" | none (it states the log-mean relation, it does not derive it) | the home stays `epsilonNtuLesson.ts:296`, the most complete text; the section already carries the mark (`heatBetweenTwoStreamsLesson.ts:230`); nothing changes |
| 18 | `methaneAssemblyLesson.ts:100` "Rate constant of an elementary reaction" | `k = A T^b \exp(-E_a/RT)` | the chapter reads the three numbers of a library record into it; marked |
| 19 | `correlationSimplicityLesson.ts:228` | `f = 64/\mathrm{Re}` | another argument (a group drops out of the dimensional analysis); gains the mark |
| 20 | `fittedModelLimitsLesson.ts:118` | the binary Gibbs-Duhem equation | the consistency test integrates it; gains the mark |
| 21 | `lubScaleupLesson.ts:73` | `c_\mathrm{out}(t)/c_\mathrm{in}` (written `f(t)`; the home writes `X(t)`, so signal E does not fire: a row for C722) | the experiment's record; marked |

Also restated after a fold of class A: the binary form in case 1, the formula
in case 11, Kirchhoff's relation in `standardStateLesson.ts:329` (case 12).

Not a restatement although signal E fires: `cosmoSacTheoryLesson.ts:62`
(`\ln\gamma = C + R` is COSMO-SAC's own split, of the same form as UNIFAC's);
`bjerrumLesson.ts:106` (electroneutrality, a balance every electrolyte
chapter writes); `thermometerTrustLesson.ts:71` (`B = bP/RT` is an auxiliary
of the cubic, not the concept).  They are `other-equation` rows of rule D2
and need no mark.

### Class C -- the title claims the explanation

Ten sections have a title equal to the concept's name, one of its terms or
the home's title.  Four are cases above (1, 7, 14, 16).  The other six:

| # | section | decision |
|---|---|---|
| 22 | `fourWaysMixtureLesson.ts:306` "Azeotrope" | "Azeotrope of the pair seen by four models" |
| 23 | `mccabeLesson.ts:391` "Azeotropes" | "Azeotrope on the x-y diagram" (pinned by `gui/tests/mccabeLesson.test.ts:69`) |
| 24 | `psychroLesson.ts:167` "Dew point" | "Dew point of humid air" (pinned by `gui/tests/psychroLesson.test.ts:82`) |
| 25 | `kremserLesson.ts:132` "Operating line" | "Operating line of the absorber" (pinned by `gui/tests/kremserLesson.test.ts:53`) |
| 26 | `thermoExperimentsLesson.ts:174`, limit "Equation of state" | a title that says what the limit limits; the builder reads the limit and names it by its content |
| -- | `heatBetweenTwoStreamsLesson.ts:336`, limit "Film coefficients" | another sense of the term (heat, not mass): an `other-sense` row, no change |

The Find lists two sections under one name and a reader cannot tell the
explanation from the use.  A renamed title changes the section's address
(`chapters.ts:46`): each rename adds its alias row (`chapters.ts:93`).

### Noted, no change

**27. Newton's method.**  Home `relaxationLesson.ts:198` (the scalar loop and
the line search); `linearAlgebraLesson.ts:119` states the method for n
equations and is the home of `jacobian`.  They are not the same text and
neither is deleted.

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
* **A specialisation with its own equation.**  `psychroLesson.ts:226` (the
  wet-bulb step prints `\mathrm{Le} = \alpha/D_{AB}`, the quantity its
  psychrometric ratio is written on; class D by the review), `psychroLesson.ts:167` (the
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
| a test pins a title that the fold renames | `gui/tests/fourWaysMixtureTool.test.ts:100` and `:280` ("NRTL equation", "UNIFAC"), `gasLine.test.ts:374`, `kremserLesson.test.ts:53`, `flowInALine.test.ts:97`, `localCompositionLesson.test.ts:55` and `:284`, `merkelLesson.test.ts:87` and `:552`, `wegsteinLesson.test.ts:208`, `mccabeLesson.test.ts:69`, `psychroLesson.test.ts:82`, `pumpSystemLesson.test.ts:101` and `:407` (`heatBetweenTwoStreams.test.ts:110` and `epsilonNtuLesson.test.ts:49` name titles that no longer change) | the slice that renames owns the test file and edits the title in the same commit; a test that reads a step's formula by title (`fourWaysMixtureTool.test.ts:280`) is read first: if it asserts the formula, the assertion moves to the home's test |
| a deep link to a renamed section dies | the address is the title's slug (`chapters.ts:46`) | one alias row per rename (`chapters.ts:93`); `chapterOrder.test.ts` holds each alias to a drawn heading |
| a quiz question tests the folded step | `LessonQuiz.steps` are step NUMBERS (`lessonQuiz.tsx:104`); `fourWaysMixtureLesson.ts:442` (`fit-scope`, steps [5]) case 14; `merkelLesson.ts:512` (`floor`, steps [3]) case 9; `localCompositionLesson.ts:335` (`nrtl-alpha`, steps [4]) the home of `nrtl`; `slePairLesson.ts:420` (`held-out`, steps [6, 8]) case 15; `unifacTheoryLesson.ts:226` (`why-predictive`, steps [1, 5]) case 4; `psychroLesson.ts:498` (`wet-bulb`, steps [6]) the home of case 9; `reactionEnthalpyLesson.ts:323` (`kirchhoff`, steps [2]) case 12.  The review read them: none quotes a sentence that is deleted | NO step is deleted or renumbered in C720: a fold shortens a section, it never removes it.  Each slice reads the questions whose `steps` name a folded step and confirms that the feedback does not quote a deleted sentence |
| prose that says "the first section", "step 5" | 2 such references in `fourWaysMixtureLesson.ts`, 2 in `wegsteinLesson.ts`, 1 in `cosmoSacTheoryLesson.ts` (grep of "the first section / previous section / preceding step / as step N") | no renumbering, so they stay true; the slice greps its own files after the edit |
| `check_lesson_prose_citations` | a per-file ratchet that fails in BOTH directions: more unmanaged citations than the pin (`bin/curate/check_lesson_prose_citations.py:75`) and fewer (`:78`) | a deleted sentence that held a file citation lowers the pin in the same commit; a sentence MOVED to a home raises that file's count, so a moved citation is written as a managed one |
| `check_lesson_typed_numbers` | per-file pins, "may only fall, a fall may be DRIFT" (`bin/curate/check_lesson_typed_numbers.py:342`) | case 14 keeps every number of the record (256, 16, 83, 0.30) in the section that reads the record; a slice reports each pin it lowered, with the sentence that held the number |
| `check_lesson_symbols` | every symbol of a `formula` must be glossed; the debt registry is empty and kept so (`bin/curate/check_lesson_symbols.py:65`) | EVERY slice runs `check_lesson_symbols` after its edits: a glossary row deleted with a formula may also serve a LATER step of the same chapter, and the gate says so; a row moved to a home comes with its formula |
| a number loses its home | rule "one quantity, one value" (`CLAUDE.md` section 2) | no number is deleted without the slice naming where it still stands; a number that existed only in the deleted text and is not local context moves to the home with its origin |
| the home's card changes | the card shows the home's first sentence (rule L8, `conceptLinkDebt.tsv:34`) | cases 4, 5, 10, 12 change a home's opening; each slice re-runs `conceptLinks.test.ts` |
| C722 (notation) | the symbols of two neighbours meet when one is folded into the other (case 3: `g^E`, `G^E`) | ORDER: C720 first, as `BACKLOG.tsv:680` already states (C722 depends on C720).  Reasons: after the fold there are fewer places to rename; and a fold never CHOOSES a notation, the home's stands.  After C722 the measurement is run again: equations that were twins in two notations become signal E and enter rule D2 as debt |
| shared files | every slice edits `gui/tests/conceptDuplicateDebt.tsv`; most edit `gui/tests/conceptLinkDebt.tsv`, `chapters.ts` (`CHAPTER_ALIASES`), `bin/curate/debt_registry.py`, and regenerate `generated/conceptLinks.json` and `docs/ai/edutools-concepts.md` | the slices run IN SERIES (section 5) |

`gui/tests/lessonAnchors.test.ts` is not a risk (review): no step is removed
or reordered.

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
equation of the home's `formula` or derivation fails unless it has a row in
the debt file of kind `restated` (permanent, with what the section computes
with it), `other-equation` (permanent: an equation of the same form that is
not the concept) or `debt`.  A `restated` row also requires `{@id}` of that
concept in a prose field of the same step; an `other-equation` row requires
no mark (the equation is not the concept's).  A section that is ITSELF the
home of a concept owning that equation is ignored (two homes may print one
relation: `reactionEnthalpyLesson.ts:94` and `standardStateLesson.ts:329`
once case 12 lands, where each is judged only as the non-home of the other's
concept).

Failures today: 13 pairs, 5 of them with no mark of the concept in the step.
Expected after the slices:

| kind | rows | which |
|---|---|---|
| `restated` | 8 | cases 14, 16, 18, 19, 20; the formula of case 11; the binary form of case 1; Kirchhoff's relation in `standardStateLesson.ts:329` against `kirchhoff-relation` |
| `restated`, if the canonical forms meet | 1 | case 15 (it writes `\tau = b/T` inside an `aligned` block) |
| `other-equation` | 3 | `cosmoSacTheoryLesson.ts:62`, `bjerrumLesson.ts:106`, `thermometerTrustLesson.ts:71` |
| ignored (a home of its own concept) | 2 pairs | `reactionEnthalpyLesson.ts:94` against `vant-hoff-equation` and `equilibrium-constant` |
| gone with a deleted formula | 2 | cases 2 and 7 |
| `debt` | 0 | |

The defect it catches: the copy-and-paste of a home's equation into a new
chapter with no way back to its derivation (case 7 was exactly that:
`gasLineLesson.ts:155`, no mark of `friction-factor`).

The canonical form has ONE authority: the function in
`gui/tests/conceptLinks.test.ts`.  The Python script of Appendix A carries a
copy for reading only and is never a gate; where the two disagree the test
is right.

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
(`\sum_l` for `\sum_k`, case 14), another notation (case 3), or an equation
written in the body between `\( \)` escapes it.  It is a tripwire for the
commonest way a duplicate is born, not a proof that none exists.

## 5. Building slices

One general each (Sonnet), its own worktree, about 60 tool calls.  **The
slices run IN SERIES, one landed before the next starts** (review, C4): all
of them edit `gui/tests/conceptDuplicateDebt.tsv`, and most edit
`gui/tests/conceptLinkDebt.tsv`, `chapters.ts` (`CHAPTER_ALIASES`),
`bin/curate/debt_registry.py`, and regenerate `generated/conceptLinks.json`
and `docs/ai/edutools-concepts.md`.  Order: F0, F1a, F1b, F2, F3, F4, F5.
Validation by reach, read from `bin/integrate --plan` before launching:
`gui/` moves, so `--gui` and the text gates (`check_lesson_symbols`,
`check_lesson_typed_numbers`, `check_lesson_prose_citations`,
`check_concept_links`); no engine path, no golden, no full sweep.

What a builder may write: deletions; a concept mark; a title of class C with
its alias; one connecting clause where a deletion leaves a sentence without
its subject; and the two sentences this design names (cases 10 and 12).
Nothing else.  Every slice runs `check_lesson_symbols` and reports, per
section: words before and after, each sentence deleted, each pin lowered,
each quiz question whose `steps` name an edited step and that its feedback
still holds.

**F0 -- the rules and the measurement.**  Files:
`gui/tests/conceptLinks.test.ts` (D1, D2 and the one canonical form), new
`gui/tests/conceptDuplicateDebt.tsv` (equal to today's failures),
`bin/curate/concept_links.mjs` (a `--units` output), new
`bin/curate/measure_duplicate_explanations.py` (Appendix A, reading only),
`docs/eduToolsGuide.tex` (section `sec:edu-concept-links`, line 3056: what
belongs to the home, what stays local, the two rules and the file),
`docs/ai/edutools.md` (one paragraph).  Acceptance: D1 and D2 green with the
file equal to the failures (10 rows of D1, 13 of D2); deleting one row makes the test
fail and name the section; the script reproduces the table of section 1.2 on
the unchanged tree; the EduTools Guide PDF rebuilt.

**F1a -- NRTL** (cases 1, 2, 14, 15, 20, and the titles 16 and 22, which are
in the same file as 14).  Files: `databaseToParametersLesson.ts`,
`fittedModelLimitsLesson.ts`, `fourWaysMixtureLesson.ts`, `slePairLesson.ts`,
`localCompositionLesson.ts` (the home of `nrtl` only: one derivation row,
the binary form), `gui/tests/fourWaysMixtureTool.test.ts`, `chapters.ts`,
the two debt files, the generated pair.  Acceptance: the debt rows of these
files are gone or of a permanent kind; the home of `nrtl` holds the binary
form; `conceptLinkDebt.tsv:20` is deleted; the five numbers of case 2 are
still enumerated; the questions `fit-scope`, `nrtl-alpha`, `held-out` hold.

**F1b -- activity coefficient and UNIFAC** (cases 3, 4, 5, 6, 26).  Files:
`localCompositionLesson.ts` (step 1), `unifacTheoryLesson.ts`,
`cosmoSacTheoryLesson.ts`, `openMolecularToolsLesson.ts`,
`thermoExperimentsLesson.ts`, `gui/tests/localCompositionLesson.test.ts`,
`chapters.ts`, the debt files, the generated pair.
`mixtureEquilibriumLesson.ts` is NOT edited.  Acceptance: as F1a; the
Dortmund text of case 6 is intact; the question `why-predictive` holds.

**F2 -- flow, heat and humid air** (cases 7, 8, 9, 13, 19, 24).  Files:
`gasLineLesson.ts`, `pumpSystemLesson.ts`, `correlationSimplicityLesson.ts`,
`merkelLesson.ts`, `psychroLesson.ts` (the title of step 4 only),
`dryingLesson.ts`, `flowInALineLesson.ts` (only if a test assertion moves to
the home), `gui/tests/gasLine.test.ts`, `pumpSystemLesson.test.ts`,
`psychroLesson.test.ts`, `merkelLesson.test.ts`, `chapters.ts`, the debt
files, the generated pair.  `heatBetweenTwoStreamsLesson.ts` and
`epsilonNtuLesson.ts` are NOT edited (case 17).  Acceptance: as F1a; "about
0.85 to 0.9" still stands in `dryingLesson.ts`; the questions `floor` and
`wet-bulb` hold.

**F3 -- contact, separation and recycle** (cases 10, 11, 21, 23, 25).
Files: `oneFluxManyUnitsLesson.ts` (step 5 declares
`overall-mass-transfer-coefficient`; one sentence for L8),
`transferUnitLesson.ts`, `wegsteinLesson.ts`, `kremserLesson.ts`,
`mccabeLesson.ts`, `lubScaleupLesson.ts` (nothing unless L4 asks),
`gui/tests/kremserLesson.test.ts`, `mccabeLesson.test.ts`,
`wegsteinLesson.test.ts`, `chapters.ts`, the debt files (the new concept
brings L4 rows: marks or `debt`), the generated pair.  Acceptance: as F1a;
the new concept has one home, an L8-green first sentence, and every chapter
L4 names is marked or listed.

**F4 -- reaction** (cases 12, 18).  Files: `reactionEnthalpyLesson.ts`
(step 2 declares `kirchhoff-relation`; the one adopted sentence),
`standardStateLesson.ts` (the mark), `methaneAssemblyLesson.ts` and
`knowKLesson.ts` (nothing unless a rule asks), the debt files, the generated
pair.  Acceptance: as F1a; L8 green for `kirchhoff-relation` with no debt
row; the question `kirchhoff` holds.

**F5 -- duplicates outside the declared concepts** (section 0, item 4):
`wilson-equation`, `uniquac`, `cosmo-sac` (then step 2 of
`openMolecularToolsLesson.ts:562`), the Staverman-Guggenheim combinatorial
part, the fall-off rate constant, the plug-flow design equation, and the
optimal finite-difference step, derived twice with two formulas
(`stiffChemistryLesson.ts:360`, step 2, and `leastSquaresLesson.ts:231`,
step 6; also a note for C722: two notations for one step).  A DESIGN step
first (which section is the home: the one that derives), then a slice like
F1a, on the measurement run again after F1a-F4.  DESIGNED 2026-12-15 in
section 8: four slices F5a to F5d, six concepts (one of them C747 X1's).

Documentation acceptance (rule 3 of `CLAUDE.md`, for a text mechanism with no
model, as C719 read it, `docs/design/c719-concept-links.md` section 8): the
EduTools Guide section with its label (F0) and its PDF; the Theory Guide
gains nothing, no equation is new; the Tutorials Guide and
`docs/tutorials-catalogue.md` are untouched because no case is added; the
capability index does not apply (no capability of the engine or of the
application is added); each slice says these three in its report.
`docs/ai/edutools-concepts.md` is regenerated by every slice that adds a
mark or a concept.  BRAIN row "EduTools and GUI" gains one dated line when
F1a-F4 have landed: sections folded, debt rows left, by kind.

## 6. What this design does not do

No section is deleted or renumbered; no chapter is merged; no home moves; no
notation is chosen (C722); no sentence is rewritten for style; no home is written for a
concept that has none (C721; the two declared by cases 10 and 12; F5 for
those named there); the sixteen
inline-TSX chapters are not read (they hold no lesson module,
`docs/design/c719-concept-links.md` section 1), so every count is a lower
bound.

## 7. Review 2026-12-15

Independent review (Opus) of the first draft (`e989d703ce`), with the
architect's decisions.  Old numbers are those of that draft.

| # | finding | answer |
|---|---|---|
| B1 | the home of the log-mean difference must not move: `epsilonNtuLesson.ts:296` is the most complete text; `heatBetweenTwoStreamsLesson.ts:224` does not derive it and already carries the mark at `:230`, so rule L5 would break; the card would quote the sentence of the factor F | ACCEPTED.  The home stays.  Old case 13 is now case 17, class B, no edit.  The draft's claim "the twin is the section that integrates" was wrong |
| B2 | `kirchhoff-relation`: the home is step 2 of `reaction-enthalpy` (already decided); no "Proposed / if ruled so"; for L8 the slice adopts word for word "Kirchhoff's relation gives the change of the standard reaction enthalpy." from `standardStateLesson.ts` | ACCEPTED.  Case 12 and slice F4 |
| B3 | old case 8: only the re-explanation of the original UNIFAC is deleted (the "solution of groups" sentence and, if so, the `\ln\Gamma_k` row); the combinatorial part and the Dortmund `\Psi` stay | ACCEPTED.  Case 6.  The draft deleted the formula and the derivation whole |
| C1 | old case 4 (`slePair`) is B | ACCEPTED.  Case 15 |
| C1 | old case 21 (`psychro`, `Le = \alpha/D_{AB}`) is D | ACCEPTED.  Listed under class D; no edit |
| C1 | old case 22 (`drying`) must not delete "about 0.85 to 0.9", a number with no other place | ACCEPTED.  Case 13: only the defining clause goes, or nothing |
| C1 | old case 11 (`merkel`): only the defining sentence of the wet bulb | ACCEPTED.  Case 9; the adiabatic-saturation contrast stays and nothing moves to the home |
| C1 | old case 3: the enumeration of the five numbers stays | ACCEPTED.  Case 2 |
| C1 | old case 1 (`fourWays`, NRTL) is B with the mark; the word NRTL enters | ACCEPTED.  Case 14; the formula and its glossary stay |
| C1 | old case 5: delete only in `localComposition` (definition, modified Raoult, formula); the `g^E` sentence and what describes the figure and the controls stay; nothing moves to `mixtureEquilibrium` | ACCEPTED.  Case 3; F1b does not edit the home |
| C1 | `pumpSystem` step 3 writes Churchill in full: class A, in F2 like the gas line | ACCEPTED.  Case 8.  The draft read only its opening and classed it D |
| C1 | the optimal finite-difference step is derived twice (`stiffChemistry` step 2, `leastSquares` step 6, different formulas) | ACCEPTED.  F5, with a note for C722 |
| C2 | D2: a section that is itself a home of the concept owning the equation is ignored; the mark is required for `restated`, not for `other-equation`; redo the expected balance | ACCEPTED.  Section 4: 8 `restated` (9 if case 15 meets), 3 `other-equation`, 2 pairs ignored, 2 gone, 0 `debt` |
| C3 | number the cases without gaps | DONE.  1 to 27.  Old to new: 1->14, 2->1, 3->2, 4->15, 5->3, 6->4, 7->5, 8->6, 9->16, 10->7, 11->9, 12->10, 13->17, 14->11, 17->18, 18->12, 21->class D, 22->13, 24->21, 25->19, 26->20, 30->27; new: 8, 22-26 |
| C4 | slices in series, not two at a time | ACCEPTED.  Section 5, with the shared files named |
| C5 | the limit "Equation of state" of `thermoExperiments` enters a slice (F1b); "Dew point" of `psychro` in F2 | DONE.  Cases 26 and 24 |
| C5 | old case 12: declare `overall-mass-transfer-coefficient`, home `oneFluxManyUnits` > "Overall coefficients" (`:262`); say which slice and that the home needs a sentence naming it | DONE.  Case 10, slice F3 |
| minor | quiz questions missing from the list (`held-out`, `why-predictive`, `wet-bulb`, `kirchhoff`); none quotes deleted text | ADDED to section 3 |
| minor | tests that pin titles: `mccabeLesson.test.ts:69`, `psychroLesson.test.ts:82` | ADDED to section 3 and to cases 23, 24 |
| minor | `lessonAnchors` is not a risk | row removed, sentence added |
| minor | every slice runs `check_lesson_symbols` (a glossary may serve later steps) | section 3 and section 5 |
| minor | F1 split into F1a (NRTL) and F1b (activity, UNIFAC, `thermoExperiments`) | DONE |
| minor | rule 3: the capability index does not apply, say so | DONE, section 5 |
| minor | one authority for D2's canonical form (the TS test); the Python script is for reading only | DONE, section 4 and F0 |

Effect on the numbers of section 1.3: A 16 -> 13 pairs (15 -> 12 sections),
B 5 -> 8, D 43 -> 43 (one in, one out); C, E, F unchanged; the sum stays 106.

## 8. F5 design -- duplicates outside the declared concepts

Design, 2026-12-15, on the merge of
`claude/choupo-simulator-new-session-s494v2` at `c13781f2dd` (F0 to F4
landed): 64 concepts, 2022 sections, `gui/tests/conceptDuplicateDebt.tsv`
with 1 row of D1 and 12 of D2.  Measured with
`bin/curate/concept_links.mjs --units` and a throw-away script that applies
the test's own `norm`, `canonEquation` and `equationsOf`
(`gui/tests/conceptLinks.test.ts:90, :324, :333`) to the declarations
proposed below; every L4, D1 and D2 line of this section is that script's
output, not a guess.  Paths are under `gui/src/ui/methods/` unless they say
otherwise.  No number of the engine moves; two sentences and one derivation
row are written, each named word for word.

### 8.0 The bad news first

1. **The two finite-difference steps are one derivation with two different
   error bounds, and neither is wrong** (8.6).  `stiffChemistryLesson.ts:375`
   counts the round-off once, `leastSquaresLesson.ts:250` counts it twice
   (two evaluations); the optima differ by a factor of the square root of 2
   and by the MEANING of epsilon (machine epsilon times |f| in one, the
   repeatability of a solver in the other).  This is not only notation, so
   C722 cannot settle it: one bound must stand, and that is a fold (F5c).
2. **"Three rate equations identical in `knowKLesson.ts` and
   `methaneAssemblyLesson.ts`" and "the fall-off rate constant" are the same
   item.**  The three are `k = A T^b exp(-E_a/RT)` (already case 18, row
   `methane-assembly / rate-constant-of-an-elementary-reaction /
   arrhenius-law`), `k = k_inf P_r/(1+P_r) F` and `P_r = k_0[M]/k_inf`.  Only
   the last two are left.
3. **The Staverman-Guggenheim part is written FOUR times, not two**:
   `unifacTheoryLesson.ts:116`, `cosmoSacTheoryLesson.ts:176`, and as
   derivation rows `localCompositionLesson.ts:203-206` (UNIQUAC) and
   `openMolecularToolsLesson.ts:610-611` (in a third notation, with
   `\Phi_i` for the RATIO `\phi_i/x_i`).
4. **UNIQUAC is not a duplicate.**  It is explained once
   (`localCompositionLesson.ts:182`); six other chapters only name it.
   Declaring it is a home for a concept that had none (C721's kind of work),
   done here because the Staverman-Guggenheim fold needs it.
5. **The plug-flow design equation belongs to C747, slice X1.**
   `reactor-balances` is an existing entry chapter that is the home of
   nothing (`docs/design/c747-entry-chapters.md`, section 0 item 5); X1
   gives it its homes.  F5 does NOT declare it: 8.5 says what X1 should
   declare and the fold waits for X1 (slice F5d).
6. **D2 sees less than the first design said.**  `canonEquation` removes
   `\,` only when no letter follows (`(?![a-zA-Z])`,
   `gui/tests/conceptLinks.test.ts:328`), so `R\,T` and `RT`, `\,q_i` and
   ` q_i` are two strings.  The Wilson `\Lambda_{ij}` equation is identical
   in two chapters and D2 would see one of its two equations.  Not changed
   in F5: a change of the canonical form is a change of the rule, with new
   failures across the tree that nobody has counted; it is a slice of its
   own (8.9).
7. **The measurement run again finds 28 equations printed in two or more
   chapters with no home involved; F5's list covers 6 of them.**  The other
   22 were NOT read for this design (8.9).
8. `gui/node_modules` is absent in a fresh worktree, so
   `measure_duplicate_explanations.py` does not run there
   (`concept_links: CANNOT RUN`); the builder runs `npm install` in `gui/`
   first or reads the primary's modules.

### 8.1 The Wilson equation

| | |
|---|---|
| home | `localCompositionLesson.ts:102`, step 3 "Wilson equation" (`g^E`, `\Lambda_{ij}`, `\ln\gamma_i`, the 25 C volume convention, the one-liquid limit) |
| declaration | `{ id: "wilson-equation", name: "Wilson equation", terms: ["Wilson equation", "Wilson"], not: ["Wilson.cpp", "parameters/Wilson", "Wilson and Geankoplis"] }` |
| L8 | green with no edit: the first sentence is "Wilson's excess Gibbs energy is ..." |
| twin | `fourWaysMixtureLesson.ts:147`, step 4 "Wilson equation": the same two equations (`:161-163`) |

**Decision for the twin (class B with a partial fold, as case 14).**  The
formula and its glossary STAY: the chapter evaluates four models on one
record.  Deleted from the body (`:148-160`), two sentences that are the
home's foundation word for word in sense: "The engine takes the volumes from
the component records as volumes at 25 C and holds their ratio constant in
temperature, the convention under which Wilson constants are regressed; the
constants themselves are independent of temperature, so the whole
temperature dependence is the exponential." and "The equation cannot
represent two liquid phases, whatever the constants."  Kept as local
context: the first sentence (what goes in, with the file) and the last (the
case's own record and its declared provenance).  The mark goes in the first
sentence, where the word "Wilson" must enter (today it has only the path,
which `not` removes): `{@wilson-equation|Wilson's equation} takes two energy
constants per pair, ...` is the one connecting clause allowed.  Title by D1:
"Wilson record of the case", alias `wilson-equation` ->
`wilson-record-of-the-case` in `CHAPTER_ALIASES` (`chapters.ts:93`).
The limit "Source of the Wilson constants" (`:384`) and
`localCompositionLesson.ts:389` are not equal to a term: no D1.

Marks (L4, measured first mention): `database-to-parameters` (limit "Second
start, stability check ..."), `mixture-equilibrium` ("The map of the family
..."), `pcsaft-theory` ("Residual Helmholtz energy"), `mccabe` ("Azeotrope on
the x-y diagram"), `four-ways-mixture` (step 4, above).  `breakthrough`
(`breakthroughLesson.ts:433`, the Wilson and Geankoplis correlation) is
removed by `not` and needs no row.  D2: one `restated` row,
`four-ways-mixture / wilson-record-of-the-case / wilson-equation`.

### 8.2 UNIQUAC and the Staverman-Guggenheim combinatorial part: ONE concept

| | |
|---|---|
| home | `localCompositionLesson.ts:182`, step 5 "UNIQUAC equation": it holds the segment and area fractions, `l_i`, the combinatorial part, the residual part and the engine's `z = 10` (`:200-208`) |
| declaration | `{ id: "uniquac", name: "UNIQUAC equation", terms: ["UNIQUAC", "Staverman-Guggenheim"], not: ["UNIQUAC.cpp", "parameters/UNIQUAC"] }` |
| L8 | ONE adopted edit: the step's first sentence becomes "The universal quasi-chemical equation (UNIQUAC) writes \\(\\ln\\gamma_i\\) as the sum of ...".  Without it the first sentence that names a term is "The combinatorial part is the Staverman-Guggenheim expression ...", a card that defines the part and not the model |

**Why one concept and not two.**  The combinatorial part is a part of
UNIQUAC that UNIFAC and COSMO-SAC keep; its only full statement with the
definitions of `\phi_i`, `\theta_i` and `l_i` is the UNIQUAC step.  A
separate concept `staverman-guggenheim-combinatorial` with its home in
`unifacTheoryLesson.ts:105` was measured and refused: the equation
`l_i = (z/2)(r_i - q_i) - (r_i - 1)` would then belong to two homes, giving
4 D2 rows of which 2 are echoes, one D1 retitle of
`cosmoSacTheoryLesson.ts:167` with its alias, and a rewritten L8 sentence in
`unifac-theory` ("It is the Staverman-Guggenheim expression ..." has no
subject on a card).

**The three other statements, all class B (kept, marked, listed).**

* `unifacTheoryLesson.ts:105`, step 3 "Combinatorial part": the hand
  calculation of the chapter computes with the formula.  Nothing deleted;
  the second sentence carries the mark: "It is the
  `{@uniquac|Staverman-Guggenheim expression}`, in the volume fraction ...".
  The engine sentences (`:109-115`) are facts about UNIFAC.cpp and stay: a
  link must not carry an engine claim from one class to another.
* `cosmoSacTheoryLesson.ts:167`, step 6 "Combinatorial part": deleted, the
  first sentence ("The combinatorial part accounts for the difference in
  size and shape of the molecules; it holds the geometry alone and is
  independent of temperature."), which is the home's and UNIFAC's sentence
  again.  Kept: where `r_i` and `q_i` come from (the cavity, `r_0`, `q_0`),
  which is this model's local context, and the engine sentence about
  CosmoSac.cpp.  The second sentence opens the step and carries the mark:
  "The combinatorial part is the `{@uniquac|Staverman-Guggenheim
  expression}` of the UNIQUAC family, with ..." (the connecting clause
  replaces "It is").  The question `combinatorial` (`:283`, steps [6])
  quotes none of the deleted words.
* `openMolecularToolsLesson.ts:610`, the third derivation row of step 2:
  kept, because the question `l-size` (`:963`, steps [2], `hintStep: 2`)
  computes `l` from it.  The mark goes in the body ("the sum of a
  `{@uniquac|combinatorial part}`, from the sizes of the molecules").  Its
  `\Phi_i`, `\Theta_i` are ratios where the home's `\phi_i`, `\theta_i` are
  fractions: a row for C722.

Marks (L4, measured): `database-to-parameters` (the same limit as Wilson),
`mixture-equilibrium`, `pcsaft-theory`, `how-many-phases` ("Gibbs energy of
mixing"), `unifac-theory` (step 3, above; it also covers step 5, `:152`),
`cosmo-sac-theory` (step 6, above), `open-molecular-tools` (step 2),
`four-ways-mixture` (step 6 "UNIFAC on the pair", `:244`).  D2: three
`restated` rows against `uniquac` (`unifac-theory / combinatorial-part`,
`cosmo-sac-theory / combinatorial-part`, `open-molecular-tools /
activity-coefficients-from-the-sigma-profile-cosmo-sac`), each fired by
`l_i`.  D1: none.  The home's own `\ln\gamma_i = \ln\gamma_i^C +
\ln\gamma_i^R` is written without braces and meets no other chapter today;
after C722 it may meet `unifac` and `cosmo-sac` (both homes: ignored).

### 8.3 COSMO-SAC

| | |
|---|---|
| home | `cosmoSacTheoryLesson.ts:62`, step 1 "Activity coefficient from surface contacts" (the chapter then derives the profile, the exchange energy `:116`, the segment coefficient `:140`, the residual part) |
| declaration | `{ id: "cosmo-sac", name: "COSMO-SAC", terms: ["COSMO-SAC"], not: ["CosmoSac.cpp"] }` |
| L8 | green with no edit: "COSMO-SAC writes the logarithm of the activity coefficient ..." |

* `openMolecularToolsLesson.ts:562`, step 2 (class A).  Deleted: derivation
  rows 1 and 2 (`:606-609`), the self-consistent equation of `\Gamma` and
  the exchange energy `\Delta W`, both written in full in the home's
  chapter (`cosmoSacTheoryLesson.ts:140` and `:116`), with the glossary rows
  that served only them (the builder deletes a row only if
  `check_lesson_symbols` stays green: candidates `\Gamma`, `p`, `\sigma_n`,
  `\Delta W`, `R`, `T`, `\alpha'`, `c_HB`, `\sigma_HB`, `\sigma_acc`,
  `\sigma_don`).  Kept: the body (what goes in, what comes out, the 51-point
  grid, the variant rule, Example 2), the formula, row 3 (8.2), the note.
  The body's "COSMO-SAC (Lin and Sandler, 2002)" becomes the mark.
* `fourWaysMixtureLesson.ts:267`, step 7 "COSMO-SAC" (class C).  Title by
  D1: "COSMO-SAC and the profiles of the public tree", alias `cosmo-sac` ->
  the new key.  Nothing deleted: the first sentence is what an entry
  chapter keeps (section 2, class D, last bullet), and the rest is local
  (surrogate profiles, absent from the figure).  The mark goes on "the
  statistics of contacting surface segments".  PINNED:
  `gui/tests/fourWaysMixtureTool.test.ts:100` (the list of titles) and
  `:261` (`s.title === "COSMO-SAC"`); `:253` and
  `gui/tests/methodMounting.test.ts:110` are labels, not titles, and stay.
* Marks (L4, measured): `open-molecular-tools`, `mixture-equilibrium`,
  `local-composition` ("Choice of model"), `pcsaft-theory`.
* D2, two changes that follow from step 1 becoming a home: the row
  `cosmo-sac-theory / activity-coefficient-from-surface-contacts / unifac /
  other-equation` stops failing (a home of another concept is skipped,
  `conceptLinks.test.ts:374`) and is DELETED; `four-ways-mixture /
  unifac-on-the-pair` now also meets `cosmo-sac` and gains an
  `other-equation` row ("UNIFAC's split of the same form, not COSMO-SAC").

### 8.4 The fall-off rate constant

| | |
|---|---|
| home | `knowKLesson.ts:187`, step 5 "Pressure dependence: Lindemann and Troe fall-off": the only derivation (`:209-214`), the source (Gilbert, Luther and Troe 1983) and the measurement |
| declaration | `{ id: "fall-off", name: "Fall-off of a rate constant", terms: ["fall-off", "Lindemann", "Troe"] }` |
| L8 | green with no edit; the card reads "In Lindemann's picture a collision with M energises the molecule ...".  WEAK: a mechanism, not a definition; no sentence of the step defines fall-off in one line and none is written here |

`methaneAssemblyLesson.ts:201`, step 6 (class B with one clause deleted).
The formula (`:220`) STAYS: both its equations are the home's, and the
chapter reads the record of reaction A1 into them.  Deleted from the body:
the clause "with \\(F_\\mathrm{cent} = (1-\\alpha)\\exp(-T/T^{***}) +
\\alpha\\exp(-T/T^{*})\\) (a fourth number would add
\\(\\exp(-T^{**}/T)\\))" (`:208-209`), the home's sentence at
`knowKLesson.ts:198-199`.  NOT deleted, although they read like the home:
"and \\(F = 1\\) when the record gives none" and "each unlisted species
counting with the default efficiency of the record" are facts the home does
not state (it says only that a non-positive `F_cent` returns the Lindemann
blend), and "the engine reads the source's footnote ..." is about this
record's source.  The mark goes on "the blend of
`{@fall-off|Lindemann}`".  The question `ethane-route` (`:408`, steps
[6, 7]) is read by the builder.  D2: one `restated` row.  L4: only
`methane-assembly`; `stiffChemistryLesson.ts:211, :215` name Lindemann and
Troe in table fields that are not prose (`conceptIndex.ts:80`).  No test
pins either title; `chapters.ts:794` already aliases the home's key.

### 8.5 The plug-flow design equation (decided here, declared by C747 X1)

Measured: `levenspielLesson.ts:62` and `reactorBalancesLesson.ts:194` print
`V = F_{A0}\int_0^X dX/(-r_A)`, canonically equal.  The one that derives is
`reactorBalancesLesson.ts:184`, step 5 (slice balance `:197`, conversion
form `:199`, the integral, the first-order closed form, the catalyst-mass
form); `levenspielLesson.ts:48` repeats the slice balance in prose
(`:51-53`) and the definition of conversion (`:54-55`, whose home is step 2
of `reactor-balances`, `:91`).

* **Home: step 5 of `reactor-balances`.**  Recommended to X1:
  `{ id: "plug-flow-reactor", name: "Plug-flow reactor", terms: ["plug-flow
  reactor", "plug flow reactor"] }` (NOT "PFR": 8 modules, several of them
  case names).  L8 is green: "In a plug-flow reactor (PFR) the fluid moves
  ...".  X1 should declare the stirred tank on step 4 (`:156`) and
  conversion on step 2 in the same act; F5 needs only the first.
* **`levenspiel` step 1 (class B with two deletions), slice F5d.**  The
  formula stays: the chapter's area IS that integral.  Deleted: "The
  conversion is \\(X = (F_{A0} - F_A)/F_{A0}\\) and \\(F_{A0}\\) is the
  molar flow of the limiting reactant at the inlet." (the glossary below
  says both), and the slice balance inside the second sentence, which
  becomes: "For a plug-flow reactor the composition changes along the flow
  and each slice of volume converts the feed by its local rate; the
  integral of the `{@plug-flow-reactor|design equation}` from the inlet
  (\\(X = 0\\)) to the outlet is the area under \\(1/(-r_A)\\) against
  \\(X\\), multiplied by \\(F_{A0}\\)."  Everything about the engine's
  march and the trapezoid sum stays.  The title is NOT renamed: `leadsTo`
  of the home names it (`reactorBalancesLesson.ts:210`, rule L7), and
  `gui/tests/levenspielLesson.test.ts:51` pins it.
* **`levenspiel` step 2** (`:75`) writes the tank's balance in another
  notation (`V_CSTR`, `X_exit`; the home `:165` writes `V`, `(-r_A)_out`):
  D2 is silent, a row for C722.  Mark only, if X1 declares the tank.
* **`reactorLadderLesson.ts:221`, step 6 "Plug-flow reactor"** has the
  home's title: D1.  Retitle "Plug-flow reactor with a reversible rate
  law" with its alias; no test pins it (`gui/tests/reactorBalances.test.ts:151`
  pins the HOME's title).  Its equations are its own (`dF_i/dV = \nu_i r`
  with the reverse term).
* Marks (L4, measured): `levenspiel`, `reactor-ladder` ("Five models of one
  reaction"), `approach-to-equilibrium`, `fluidised-beds`.  D2: one
  `restated` row, `levenspiel / reactor-volume-as-an-area`.
* If the lane runs F5d before X1, F5d declares the one concept with the id
  above; L1 makes a second declaration impossible, so X1 then finds it.

### 8.6 The optimal finite-difference step: the derivation, checked

`stiffChemistryLesson.ts:375-376` (step 2):
`E(\delta) = (\delta/2)|f''| + \varepsilon_mach |f| / \delta`;
`dE/d\delta = |f''|/2 - \varepsilon_mach|f|/\delta^2 = 0` gives
`\delta^2 = 2\varepsilon_mach|f|/|f''|`: the printed
`\delta_opt = \sqrt{2\varepsilon_mach|f|/|f''|}` is the correct minimum of
that bound.

`leastSquaresLesson.ts:249-252` (step 6):
`E(h) = (h/2)|r''| + 2\epsilon/h`;
`dE/dh = |r''|/2 - 2\epsilon/h^2 = 0` gives `h^2 = 4\epsilon/|r''|`: the
printed `h_best = 2\sqrt{\epsilon/|r''|}` is the correct minimum of that
bound.

**Verdict: the same derivation; two differences, one of notation and one of
substance; neither formula is wrong.**

| | `stiff-chemistry` | `least-squares` |
|---|---|---|
| step, function, unknown | `\delta`, `f_i`, `y_j` | `h`, `r_i`, `p_j` (notation: C722) |
| epsilon | RELATIVE: `\varepsilon_mach`, so the error of one evaluation is `\varepsilon_mach |f|` | ABSOLUTE: the repeatability of the forward model, in the units of `r` (the bubble-point tolerance, `:262`) |
| round-off term | `\varepsilon_mach|f|/\delta`: counted once, an order estimate ("proportional to", `:375`) | `2\epsilon/h`: both evaluations, the worst case (`:250`) |
| optimum, on one footing (`\epsilon = \varepsilon_mach|f|`) | `\sqrt{2}\,\sqrt{\varepsilon_mach|f|/|f''|}` | `2\,\sqrt{\varepsilon_mach|f|/|f''|}` |

The two optima differ by `\sqrt{2}`, far inside what either estimate claims
(the bound's minimum is flat and `|f''|` is not known); by the precision
rule of `CLAUDE.md` it is not a defect.  It is still two values of one
quantity on two pages, and only a fold removes it.  Both engine
steps were read: `src/solver/ODE/Jacobian.cpp:40, :56`
(`kSqrtEps * max(scale, 1e-30)`) and
`src/propertyOps/FitParameters.cpp:674, :1014`
(`fdStep * max(|p|, 1)`, default 1e-3): each page states its own engine
step correctly.

One number to note, not to change: "a relative error of about 1.5e-8"
(`stiffChemistryLesson.ts:361`) is `\sqrt{\varepsilon_mach}` itself; the
page's own bound at its own step gives 1.5 times that (2.2e-8).  An order
of magnitude said with two digits; no slice touches it.

**The fold.**

| | |
|---|---|
| home | `leastSquaresLesson.ts:231`, step 6 "Finite-difference Jacobian": its bound is the general one (epsilon is the uncertainty of one evaluation, whatever its origin; machine round-off is the special case), it counts both evaluations, it states the cost and the central difference, and a question computes with it (`problem-fd-step`, `:698`) |
| declaration | `{ id: "finite-difference-jacobian", name: "Finite-difference Jacobian", terms: ["finite-difference Jacobian", "finite-difference step", "forward difference"] }`.  NOT "central difference": 11 modules, most of them a numerical slope of a curve |
| L8 | ONE adopted edit: the step opens "In a finite-difference Jacobian each column of \\(J\\) is built by moving one coefficient ..." (today "Each column of \\(J\\) is built by ...").  Without it the card is the sentence about the engine's relative step |
| moved into the home | ONE derivation row, the content of `stiffChemistryLesson.ts:376` in the home's notation and with the home's constant, after the row of `h_best`: step "When round-off is the only uncertainty, \\(\\epsilon = \\varepsilon_{\\mathrm{mach}}\\lvert r \\rvert\\); with \\(\\lvert r \\rvert / \\lvert r'' \\rvert\\) of the order of \\(p_j^2\\) the best step is proportional to the size of the unknown.", eq `h_{\mathrm{best}} = 2\sqrt{\frac{\varepsilon_{\mathrm{mach}}\,\lvert r \rvert}{\lvert r'' \rvert}} \sim \sqrt{\varepsilon_{\mathrm{mach}}}\,\lvert p_j \rvert`, and the glossary row of `\varepsilon_{\mathrm{mach}}` (2.2e-16) |

`stiffChemistryLesson.ts:360`, step 2 (class A).  Deleted: the two
derivation rows (`:375-376`) and the glossary rows `E` and
`\delta_{\mathrm{opt}}` (`:364-365`), which serve only them.  Kept: the
formula (the local form: the step is scaled by `|y_j|` with machine
epsilon, as Jacobian.cpp takes it), the body (one clause of reminder, the
local number, the analytic Jacobian and its audit), the note.  The mark:
"A `{@finite-difference-jacobian|finite difference}` perturbs one unknown at
a time".  The question `jacobian-wrong` (`:576`, steps [2]) quotes nothing
deleted.  D2: no row (the two formulas use `\approx` and other symbols).
D1: none.

Marks (L4, measured first mention): `stiff-chemistry` (step 2),
`claus-gibbs` ("Element potentials"), `thiele` ("Concentration profile"),
`tear-streams` ("Tear stream and the fixed-point problem"), `relaxation`
("Inexact inner solves", `relaxationLesson.ts:262`), `element-potential`
("Newton iteration and line search").  `quasiNewtonLesson.ts:95, :412` and
`optimizersLesson.ts:715, :843` name the step in fields that are not prose:
no rule asks, no mark.

**C747.**  P11 `equations-to-result` founds `residual`,
`convergence-criterion`, `fixed-point-iteration`, `initial-estimate`,
`order-of-convergence`, `measurement-uncertainty` and takes `newton-method`
(`docs/design/c747-entry-chapters.md:635-642`); `jacobian` stays in
`linear-algebra-without-pain`.  The finite-difference Jacobian is not on its
list and is not a foundation of the branch: it stays in `least-squares`.
P11's step on Newton should LINK it; nothing here collides.  None of the
four concepts of 8.1 to 8.4 is on a list of C747 either (section 4 there:
`activity-coefficient` and its family stay in `mixture-equilibrium`, the
entry of the same branch).

**For C722.**  After the fold one page keeps `\delta` and `y_j` where the
home writes `h` and `p_j`, and the home writes `\epsilon` beside
`\varepsilon_{\mathrm{mach}}`: three rows, with the two of 8.2 and 8.5.

### 8.7 Expected state of the two files

`gui/tests/conceptDuplicateDebt.tsv`, D2 (12 rows today):

| slice | + | - | rows |
|---|---|---|---|
| F5a | `restated`: `four-ways-mixture / wilson-record-of-the-case / wilson-equation`; `unifac-theory / combinatorial-part / uniquac`; `cosmo-sac-theory / combinatorial-part / uniquac`; `open-molecular-tools / activity-coefficients-from-the-sigma-profile-cosmo-sac / uniquac` | | 16 |
| F5b | `other-equation`: `four-ways-mixture / unifac-on-the-pair / cosmo-sac` | `cosmo-sac-theory / activity-coefficient-from-surface-contacts / unifac` | 16 |
| F5c | `restated`: `methane-assembly / pressure-dependent-recombination-of-methyl-radicals / fall-off` | | 17 |
| F5d | `restated`: `levenspiel / reactor-volume-as-an-area / plug-flow-reactor` | | 18 |

D1 stays at 1 row: the three titles that would fail (`four-ways-mixture`
"Wilson equation" and "COSMO-SAC", `reactor-ladder` "Plug-flow reactor")
are renamed in the slice that declares.  `derives` is `no` in every new
row.  `gui/tests/conceptLinkDebt.tsv` gains no row if every mark above
lands; a mention the builder cannot mark (a path, a table label) is a
`debt` row with its reason, as `property-data-sources / nrtl` is.
Concepts: 64 -> 66 (F5a) -> 67 (F5b) -> 69 (F5c) -> 70 (F5d, or X1).

### 8.8 Risks

| risk | measured fact | mitigation |
|---|---|---|
| a test pins a renamed title | `gui/tests/fourWaysMixtureTool.test.ts:100` ("Wilson equation", "COSMO-SAC") and `:261`; `gui/tests/localCompositionLesson.test.ts:55-56, :285, :288` pin the HOMES' titles, which do not change | the slice owns the test file and edits the title in the same commit; `:261` keeps its three assertions on the body, none of which is deleted |
| a question on a folded step | `l-size` (`openMolecularToolsLesson.ts:963`, `hintStep: 2`), `combinatorial` (`cosmoSacTheoryLesson.ts:283`), `rows-left-out` (`fourWaysMixtureLesson.ts:468`, steps [7, 8]), `wilson` and `uniquac` (`localCompositionLesson.ts:329, :355`, the homes), `ethane-route` (`methaneAssemblyLesson.ts:408`), `jacobian-wrong` (`stiffChemistryLesson.ts:576`), `problem-fd-step` (`leastSquaresLesson.ts:698`), `area-is-volume` (`levenspielLesson.ts:265`) | no step is deleted or renumbered; row 3 of `open-molecular-tools` step 2 stays FOR `l-size`; each slice reads these and reports |
| a deleted sentence held a number or a citation | the two sentences of 8.1 hold "25 C" (`check_lesson_typed_numbers`, the glossary keeps it twice); no deleted sentence of this section holds a file path (the design keeps every sentence that cites one), so `check_lesson_prose_citations` should not move | each slice runs both gates and reports every pin it lowered |
| `check_lesson_symbols` | `open-molecular-tools` step 2 has 27 glossary rows for one formula and three rows; `stiff-chemistry` step 2 has two rows that serve the deleted derivation; `least-squares` step 6 gains `\varepsilon_{\mathrm{mach}}` | a glossary row goes only if the gate stays green; the moved row comes with its glossary |
| the card of a home | `uniquac` and `finite-difference-jacobian` need the adopted opening (8.2, 8.6); `fall-off` opens on the mechanism | L8 run in each slice; the slice report PRINTS each new card |
| L4 flood | measured: 5, 8, 4, 1, 6, 4 chapters for the six concepts; "Wilson" alone also names a mass-transfer correlation | `not` as declared; terms kept narrow ("PFR" and "central difference" refused) |
| L5 | `pcsaft-theory` "Residual Helmholtz energy" and `mixture-equilibrium` "The map of the family" take three marks of three concepts in one sentence | allowed (one mark per CONCEPT per step); `mixtureEquilibriumLesson.ts` is edited for marks only |
| C747 | X1 (homes on `reactor-balances`) and M8/P11 edit `relaxationLesson.ts`, `tearLesson.ts` | F5 runs in the same serial lane; F5d after X1; F5c before or after P11, never beside it |
| the fold reads as a loss | 8.6 deletes a derivation that had its own constant | the home gains the special case in the same commit; the report shows both pages after the edit |

### 8.9 Out of F5

* **The 22 other equations with two chapters and no home** (measured,
  unread): the solute balance `V c_0 + M q_0 = V c + M q` and
  `q = q^*(c)` (three adsorption chapters); `G = \sum n_i \mu_i`
  (`claus-gibbs`, `route-screening`: P2 of C747 founds it);
  `n_i = n_{i,0} + \nu_i \xi` (`reactor-ladder`, `route-screening`: X1);
  the column's energy balance (`column-system`, `ponchon-savarit`); the
  isentropic exponent (`compression`, `compressor-choice`);
  `\gamma_i^\infty` (`cosmo-sac-theory`, `unifac-theory`,
  `fitted-model-limits`); Herington's `J` in three chapters and
  `\gamma_i = y_i P/(x_i P_i^{sat})` in two (`property-trust` is the
  likely home of both); `r_k = T_calc - T_meas`; six drying relations
  (`X`, `w`, `\Phi`, `t_res`, the falling-rate curve: X1 on
  `drying-balance`); `NTU = UA/C_min` and `\Delta T_lm`
  (`heat-between-two-streams` with `entu` and `utilities-heat-quality`:
  the second prints the log-mean relation of a concept whose home writes it
  in another spelling); the mole ratios `X`, `Y` (`kremser`,
  `phase-contact`); the rectifying line (`mccabe`, `rayleigh`);
  `q = s/(s-1)` (`relaxation`, `wegstein`).  Each needs the reading the 106
  pairs got; that is a measurement slice (F6), after C747's homes exist,
  because most of these belong to a chapter C747 founds.
* **The canonical form** (8.0 item 6): count the new D2 failures with `\,`
  `\!` `\;` `\:` removed before a letter too, then decide; its own slice,
  never inside a fold.
* `quasiNewtonLesson.ts:412` states the trade-off of the step a third time
  in a table field ("the nudge must clear the noise ... and stay small
  against the curvature"); it is that chapter's own argument and stays.

### 8.10 Building slices

One general each (Sonnet), its own worktree, about 60 tool calls, IN SERIES
after F4, in this order.  Each slice begins with `npm install` in `gui/`
and the measurement (`concept_links.mjs --units`; the test with the
`defines` added) BEFORE any deletion, and stops to report if a measured row
differs from 8.7.  What a builder may write is section 5's list plus the
sentences this section gives word for word.  Validation by reach
(`bin/integrate --plan`): `--gui` and the text gates
(`check_lesson_symbols`, `check_lesson_typed_numbers`,
`check_lesson_prose_citations`, `check_concept_links`); no engine path, no
golden.  Documentation acceptance as section 5 (the generated pair
`generated/conceptLinks.json`, `docs/ai/edutools-concepts.md`; the EduTools
Guide gains nothing, the rules are F0's).

**F5a -- Wilson and UNIQUAC** (8.1, 8.2).  Files:
`localCompositionLesson.ts` (two `defines`, the "(UNIQUAC)" insertion),
`fourWaysMixtureLesson.ts` (step 4: retitle, two sentences deleted, the
mark; step 6: the mark), `unifacTheoryLesson.ts` and
`cosmoSacTheoryLesson.ts` (the step "Combinatorial part" of each),
`openMolecularToolsLesson.ts` (one mark in step 2),
`databaseToParametersLesson.ts`, `mixtureEquilibriumLesson.ts`,
`pcSaftTheoryLesson.ts`, `mccabeLesson.ts`, `howManyPhasesLesson.ts` (marks
only), `gui/tests/fourWaysMixtureTool.test.ts`, `chapters.ts`, the two debt
files, the generated pair.  Acceptance: L1 to L8, D1, D2 green with the
files exact; the 4 rows of 8.7; the cards of `wilson-equation` and
`uniquac` printed in the report; the questions `wilson`, `uniquac`,
`combinatorial`, `l-size` hold; words before and after per section.

**F5b -- COSMO-SAC** (8.3).  Files: `cosmoSacTheoryLesson.ts` (the
`defines` on step 1), `openMolecularToolsLesson.ts` (step 2: two derivation
rows and their glossary, the mark), `fourWaysMixtureLesson.ts` (step 7:
retitle, the mark), `mixtureEquilibriumLesson.ts`,
`localCompositionLesson.ts`, `pcSaftTheoryLesson.ts` (marks only),
`gui/tests/fourWaysMixtureTool.test.ts`, `chapters.ts`, the debt files, the
generated pair.  Acceptance: as F5a; the `other-equation` row of
`cosmo-sac-theory` is gone and the one of `four-ways-mixture` is there;
`check_lesson_symbols` green; the question `rows-left-out` holds.

**F5c -- fall-off and the finite-difference Jacobian** (8.4, 8.6).  Files:
`knowKLesson.ts` (the `defines`), `methaneAssemblyLesson.ts` (step 6),
`leastSquaresLesson.ts` (step 6: the `defines`, the opening, the one row
and its glossary), `stiffChemistryLesson.ts` (step 2), `clausGibbsLesson.ts`,
`thieleLesson.ts`, `tearLesson.ts`, `relaxationLesson.ts`,
`elementPotentialLesson.ts` (marks only), the debt files, the generated
pair.  Acceptance: as F5a; the report shows step 2 of `stiff-chemistry`
and step 6 of `least-squares` after the edit, and states that ONE optimum
is now printed (the home's); the questions `ethane-route`,
`jacobian-wrong`, `problem-fd-step` hold.

**F5d -- the plug-flow reactor** (8.5), AFTER slice X1 of C747.  Files:
`reactorBalancesLesson.ts` (the `defines`, only if X1 has not written it),
`levenspielLesson.ts` (step 1; the mark in step 2 if the tank is declared),
`reactorLadderLesson.ts` (the retitle, the mark),
`approachToEquilibriumLesson.ts`, `fluidisedBedsLesson.ts` (marks only),
`chapters.ts`, the debt files, the generated pair.  Acceptance: as F5a;
`leadsTo` of `reactor-balances` step 5 still resolves (L7); the question
`area-is-volume` holds.

After F5c the BRAIN line of section 5 is written (sections folded, debt
rows left by kind), with F5d named as waiting for X1.

## 9. Status (2026-12-20)

Landed: F0 (rules D1 and D2, `gui/tests/conceptDuplicateDebt.tsv`), F1a-F4
(the sections of section 2), F5a, F5b, F5c (section 8), and now **F5d** (the
plug-flow reactor): `plug-flow-reactor` is declared in step 5 of
`reactor-balances`; `levenspiel` step 1 lost the conversion definition and
the slice balance and marks the home; `reactor-ladder` step 6 is retitled
"Plug-flow reactor with a reversible rate law" (alias in `chapters.ts`);
`reactor-ladder`, `approach-to-equilibrium` and `fluidised-beds` mark the
concept at their first mention; one D2 `restated` row
(`levenspiel / reactor-volume-as-an-area / plug-flow-reactor`).  C747 X1
(five entry chapters, 15 homes) landed the same day, so the concepts F5d and
section 8.9 waited for exist.

### F6 -- the measurement of what remains (2026-12-20)

Run: `bin/curate/measure_duplicate_explanations.py` on
`concept_links.mjs --units` of the merge of
`claude/choupo-simulator-new-session-s494v2` plus X1 and F5d.  Numbers:

| | 2026-12-15 (section 1.2) | 2026-12-20 |
|---|---|---|
| concepts | 62 | 177 |
| sections (units) | about 2020 | 2258 |
| (concept, section) pairs with any signal | 560 | 1772 |
| flagged pairs ("strong": T, E, V, L with mention, D with L or W) | 106 | 304 |
| flagged pairs of score 5 or more (the ones read in full) | not counted | 96, in 81 distinct sections |
| flagged pairs of score 8 or more | not counted | 15 |
| by signal over all pairs | T 72, E 13, L 135, D 30, V 28, W 351 | T 230, E 30, L 373, D 80, V 73, W 1201 |
| rows of `conceptDuplicateDebt.tsv` | 13 | 30 (D1: 5 debt + 2 other-sense; D2: 20 restated + 3 other-equation) |

The flagged count tripled because the concepts nearly tripled (115 homes
founded by C747, C754, C775 and X1), not because the chapters repeat more:
the three concepts with the most flagged sections are `activity-coefficient`
(11 sections, 7 chapters), `flux` (10, 6), `steady-state` (9, 6), and
`gibbs-energy`, `residual`, `moisture-content` (9 each).  Most of the new T
pairs are one word in another sense (residual, flux, steady-state, recovery
in a heat or control chapter) or the home's own family; the section 1.3
reading found 13 of 72 T pairs real.  Rules D1 and D2 are green and exact,
so every flagged pair whose TITLE equals a concept's name or whose equation
is canonically equal to a home's is already listed; what the gates cannot see
is the 96 pairs of score 5 or more minus the 30 listed rows: **78 pairs by
(chapter, concept), NOT READ**.  Their signals: TV 37, TVW 7, LV 7, DT 7,
EV 6, LVW 6, EW 4, LTVW 3; by concept: `nrtl` 5, `gibbs-energy` 5, `flux` 5,
`driving-force` 4, `operating-line` 4, `unifac` 3, `newton-method` 3,
`residual` 3.

What remains of C720: the READING of those 78 pairs (classes A to F of
section 1.3), then the folds the reading finds (F7, one slice per branch as
F1-F4), the 22 equations of section 8.9 (which has not been re-measured:
its homes `fugacity`, `gibbs-energy`, `extent-of-reaction`, `moisture-content`
now exist), the five D1 `debt` rows (retitle when each chapter is next
edited), and the canonical-form slice of section 8.9.  Nothing is built
beyond F5d; no number of the engine moves.

### F7 -- the reading of the pairs of score 5 or more (2026-12-20)

`docs/reviews/2026-12-20-c720-f7-reading.md`.  Measured again on the merge of
the same day: 215 concepts, 2353 sections, 324 flagged pairs, 103 of score 5
or more in 87 sections, 84 pairs (85 sections) outside the debt file, all
read in full.  Classes of section 1.3 by section: A 1, B 20, C 1, D 44, E 9,
F 10.  Folded: `standard-state` "Gibbs energy and equilibrium" (the
derivation of dG <= 0, class A; the home's derivation stands alone) and
`property-trust` step 5 retitled "Gibbs-Duhem constraint on measured
activity coefficients" (class C).  The reading found one pair of twins
outside the declared concepts (`relaxation` step 1 and `wegstein` step 3,
the loop gain of a recycle) and re-measured section 8.9: of its 22
equations only the two drying bases have a home that rule D2 sees; two more
(`G = \sum n_i \mu_i`, the log-mean difference) have a home that the
canonical form hides (subscript braces, an `aligned` block).  Remaining: the
homes listed in that file, the canonical-form slice, the five D1 `debt`
rows, the 221 flagged pairs under score 5.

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

## 10. The 44 `restated` rows judged one by one (2026-12-26)

Before this slice the ledger held 44 rows of kind `restated`, most with the
generic reason of the slice that listed them.  Each section was read beside its
home and given one of two ends.  FOLDED: no worked example, problem, question,
derivation or control of the section substitutes into the equation, so the
display and the glossary rows that served only it were deleted, the body names
the result in one line with the `{@concept}` mark, and the row left the ledger.
KEPT, final: the reader needs the equation under the eyes to follow a
computation of the section; the text is untouched and the reason column of the
row now names that computation.  Result: 9 folded, 35 kept.

The ledger has no kind for "judged final" and none was added: a kept row is
`restated` with a specific reason that ends in "judged final 2026-12-26", and
this table is the list of the judged rows.  A `restated` row without that
ending is a row listed after this date and not yet judged.

The glossary of a section is drawn only under a display equation
(`lessonStep.tsx`), so a fold that removes the whole display removes its
glossary too; a symbol a later section still uses is glossed there (the
standard reaction heat capacity moved to the section on the equilibrium
constant).  The fold of `four-ways-mixture / unifac-on-the-pair` also paid the
`other-equation` row of `cosmo-sac` on the same display, and the notation
allowance of the methane chapter's gas constant in cal/(mol K) went with its
glossary row.

| chapter | section | concept | end | reason |
|---|---|---|---|---|
| fitted-model-limits | thermodynamic-consistency-of-measured-data | activity-coefficient | kept | the engine's point test described in the section evaluates the left-hand side of this binary Gibbs-Duhem equation at each interior point by central differences, and the closing claim (a model curve satisfies it identically) is about it |
| four-ways-mixture | nrtl-record-of-the-pair | nrtl | folded | the body already writes tau_ij = a_ij + b_ij/T and names alpha, all the section uses; the display and its twenty glossary rows served no computation |
| four-ways-mixture | unifac-on-the-pair | unifac | folded | the display was ln gamma = combinatorial + residual, which the body says in words; no example substitutes |
| database-to-parameters | nrtl-form-of-the-regression | nrtl | kept | Example 1 of the section substitutes the regressed b into tau = b/T and G = exp(-alpha tau), the two terms of this binary form (a held at 0, alpha at 0.30) |
| methane-assembly | rate-constant-of-an-elementary-reaction | arrhenius-law | folded | the display repeated the inline k = A T^b exp(-E_a/RT) of the body, which stays as the one line with the mark; every example of the chapter is an engine run |
| correlation-simplicity | laminar-flow-a-group-drops-out-the-other-enters-as-a-power | friction-factor | kept | the section's derivation (momentum balance, parabola, mean velocity) ends at f = 64/Re, and the body reads the absent roughness and the exponent -1 off it |
| transfer-unit | film-coefficients-and-the-overall-coefficient | overall-mass-transfer-coefficient | kept | row 1 of the derivation multiplies 1/K_y = 1/k_y + m/k_x by G/a to obtain the heights H_OG = H_G + lambda H_L |
| wegstein | fixed-point-form-of-a-recycle | tear-stream | kept | x = G(x) and r(x) = G(x) - x define the G and r on which the later steps of the chapter are written (the Wegstein update on G(x_k), the Jacobian dG/dx - I, the stopping test) |
| standard-state | standard-reaction-enthalpy-at-298-15-k-and-at-the-process-temperature | kirchhoff-relation | folded | the section compares two arrangements of one balance and substitutes into neither; the relation is named in words with its mark, and the section on the equilibrium constant still prints its differential form |
| four-ways-mixture | wilson-record-of-the-case | wilson-equation | folded | no example or control of the chapter substitutes into the model; the section is about the record (two energies per pair, provenance assumed); one line names the coefficient the constants form |
| unifac-theory | combinatorial-part | uniquac | kept | Example 2 (combinatorial part at the composition set) substitutes r, q and x into this Staverman-Guggenheim formula term by term |
| cosmo-sac-theory | combinatorial-part | uniquac | kept | Example 5 (combinatorial part at the composition set) computes l, phi/x, theta/phi and ln gamma^C with this formula from the cavity's r and q |
| open-molecular-tools | activity-coefficients-from-the-sigma-profile-cosmo-sac | uniquac | kept | the question l-size substitutes r = 2.5, q = 2.0 and z = 10 into l = (z/2)(r - q) - (r - 1) of this derivation row (its hint opens this step) |
| methane-assembly | pressure-dependent-recombination-of-methyl-radicals | fall-off | folded | no example evaluates the blend; the section reads the delay with and without the route; the body names the blend between the two limits and the broadening factor |
| sour-water | k-values-of-a-reactive-stage | partial-pressure | kept | the display sets the two branches of the engine's effective K side by side, y/x in two phases and p_eq/(P x) below the bubble point, which the body says agree on the bubble line |
| economics-errors | three-rules-for-the-working-capital | working-capital | kept | Example 10 computes the three working capitals of one plant with W_F = beta F, W_S = alpha S and the itemized sum, and the derivation discounts the one adopted |
| sle-pair | two-nrtl-parameters-from-the-activity-coefficients | nrtl | kept | the least-squares objective of the display is written on ln gamma_1 of this binary form with tau = b/T, the function the section fits |
| four-ways-mixture | unifac-on-the-pair | uniquac | folded | the same display as the row above; the Staverman-Guggenheim form is named with its mark |
| claus-gibbs | gibbs-energy-minimization-with-element-balances | partial-molar-property | kept | the display is the minimization problem itself: G = sum n_i mu_i is its objective, stated with the element constraints and the mu_i the engine uses |
| route-screening | composition-at-the-minimum-of-gibbs-energy | partial-molar-property | kept | row 1 of the derivation states the constrained minimum of G = sum n_i mu_i, from which row 2 obtains the multiplier condition the engine's lambda_k satisfy |
| transfer-unit | hetp-and-its-relation-to-the-height-of-a-transfer-unit | hetp | kept | the section derives the relation (Kremser's stage count over Colburn's N_OG, three rows ending at HETP = H_OG ln lambda/(lambda - 1)), which the home quotes without a derivation |
| drying | moisture-content | moisture-content | kept | the example of the section (moisture content of the charge on both bases) substitutes the charge's X into w = X/(1 + X), the pair of this display |
| drying | moisture-content | dry-basis | kept | the same display and the same example: w_0 = X_0/(1 + X_0) is computed from the dry-basis X the engine reports |
| utilities-heat-quality | heat-recovery-before-the-cold-utility | log-mean-difference | folded | Example 9 reads the engine's rating table and forms no log mean by hand; the body's inline A = Q/(U dT_lm) is the one line, and the display keeps the section's own Q_rec |
| heat-between-two-streams | integrated-forms-log-mean-difference-and-effectiveness | log-mean-difference | kept | the rate card of section 7 and problem 4 form the log-mean of the two terminal differences and F = Q/(U A dT_lm) with this relation |
| sour-water | k-values-of-a-reactive-stage | k-value | kept | Example 3 forms K_i = y_i/x_i on each stage from the apparent mole fractions of the profile; the same display as the partial-pressure row |
| levenspiel | reactor-volume-as-an-area | plug-flow-reactor | kept | the figure's area under 1/(-r_A) and the trapezoid sum the page forms over the engine's published points are this integral, V = F_A0 integral dX/(-r_A) |
| four-ways-mixture | thermodynamic-consistency-of-the-measured-data | herington-area-test | kept | the body states the engine's three departures (interior points only, the denominator, T_max and T_min) on D and J as written here, and Example 1 reads the engine's D and J against \|D - J\| < 10 |
| sentence-to-decision | weighted-least-squares | fit-residual | kept | the display's chain chi2_engine = sum (r_k/U_k)^2 = chi2/k_c^2 can be followed only with r_k written beside chi2, which is written on T_meas - T_calc |
| cosmo-sac-theory | activity-coefficient-at-infinite-dilution-and-in-the-pure-liquid | infinite-dilution-activity-coefficient | folded | the limit definition repeated the first sentence of the body (the model's value at x_i = 0, marked); the display keeps the section's own statement gamma_i = 1 at x_i = 1 |
| thermo-experiments | a-mixture-boils-over-a-range-of-temperature | flash-line | kept | the experiment's card obtains the liquid composition x from this balance (the lever rule) at each vapor fraction |
| ponchon-savarit | difference-point-of-the-stripping-section | column-energy-balance | kept | row 1 of the derivation writes the three balances of the column, and row 2 turns this one into F h_F = D Delta_D + B Delta_B |
| heat-between-two-streams | integrated-forms-log-mean-difference-and-effectiveness | number-of-transfer-units | kept | problem 4 computes NTU = U A/C_min and checks 1 - exp(-NTU) against the effectiveness, the C_r = 0 row of this derivation |
| compressor-choice | duty-inlet-volume-flow-pressure-ratio-and-head | isentropic-temperature-exponent | kept | row 1 of the derivation forms the path exponent m = a/eta_p of the head from it, and the examples compute H and W with that m |
| equilibrium-moisture | free-moisture | characteristic-drying-curve | kept | the body integrates the tray balance m_s dX/dt = -R A with this rate law (f = Phi) to the section's own X(t), whose time constant is the tau printed here |
| dryer-diagnosis | time-limited-operation | spray-residence-time | kept | t_res = H/v_p heads the section's chain (v_p = v_g + v_t, v_t by Stokes's law); Example 3 doubles H, and the remedies (taller chamber, lower gas velocity, finer spray) are read on the three |
| adsorption-isotherms | concentration-and-loading | batch-solute-balance | kept | row 1 of the derivation is the flask balance, solved in row 2 for the loading q of each laboratory point the regression takes |
| one-flux-many-units | flux-laws-of-the-engine-s-unit-operations | linear-driving-force | kept | the fixed-bed row of the section's list of the engine's flux laws: the three-resistance sum beside it is written on k_LDF of this law |
| tank-response | the-same-experiment-in-frequency | first-order-frequency-response | kept | Example 3 sets the engine's amplitude ratio and phase at omega tau = 1 beside the continuous law, the values of \|G\| and phi of this display |
| solvent-screen | distance-and-relative-energy-difference | hansen-distance | kept | Example 1 recomputes the best solvent's distance from the engine's triple by substituting into this relation, and compares it with the engine's printed distance |
| solvent-screen | distance-and-relative-energy-difference | relative-energy-difference | kept | the same display: RED = R_a/R_0 turns the distance recomputed in Example 1 into the variable every table of the screen ranks by and the page counts below 1 |
| solvent-screen | blends-of-two-and-three-solvents | hansen-blend-average | kept | Example 3 averages the parents' triples by volume fraction with this relation and takes the distance of the average |
| kremser | operating-line-of-the-absorber | mole-ratio | kept | row 1 of the derivation is the textbook line in mole ratios, set against the engine's line in fractions and total flows (L_over_V 150/90 against 150/100); Y = y/(1 - y) and X = x/(1 - x) convert one into the other |
| isopiestic-method | from-two-molalities-to-an-osmotic-coefficient | osmotic-coefficient | kept | the body writes ln a_w = -nu m M_w phi for the two dishes and equates them: M_w cancels and the ratio formula of the display follows |

Least certain, in both directions.  Folded: the two sections of
`methane-assembly` (section 8.4 had kept the fall-off display because the
chapter reads the record of reaction A1; the page computes nothing with it, and
the units of the low-pressure limit and of the third-body concentration are
now read in the home), and the three model sections of `four-ways-mixture`,
whose Wilson row section 8.1 had listed as `restated` (section 2 keeps an
equation in an entry chapter only when the chapter computes with it; this one
orders the models by the information each needs, every example is an engine
run, and four of its nine sections already carried no display).  Kept: `sentence-to-decision`
(the residual could be one glossary line), `kremser` (the glossary already
defines the two ratios in words) and `dryer-diagnosis` (the body states the
residence time in words).

Seen in the gate while judging, not changed here.  (1) A piece that follows
`\\[4pt]` in an aligned display keeps the `[4pt]` prefix, so the equation
after it is not compared (the rate equation of the rating home is invisible to
D2) and a row label such as `n=1:` behind that prefix can match as an
"equation".  (2) Two concepts homed on one section give twin rows for one
display, which stand or fall together (distance and relative energy
difference; moisture content and dry basis; partial pressure and K-value).
(3) `osmotic-coefficient` is homed on the comparison section of
`electrolyte-models`, not on a section that defines it.  (4) D2 reads the
display and the derivation rows only: an equation restated inline in a body is
not seen.
