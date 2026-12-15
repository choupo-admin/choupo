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
F1a, on the measurement run again after F1a-F4.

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

## Appendix A -- the measurement, reproducible## Appendix A -- the measurement, reproducible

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
