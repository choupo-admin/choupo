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
  The run log, as DATA (C535, handbook form; first version DEV.md 4c C54).

  THE CHAPTER.  Seven sections, each titled by its subject: the log file and
  its verbosity, the header, a unit's Newton trace, the convergence verdict,
  the recycle loop, the balances and the two end blocks, and the three kinds
  of message with the exit codes.  The worked examples are READ LIVE from
  runs of bundled cases made by the engine in the browser (RunLogTool.tsx);
  no engine number is typed in this file.  The problems carry their own
  arithmetic.

  Every line of the engine this prose names is reached through `at(...)`,
  never typed: tests/runLog.test.ts holds each citation to the statement
  inside its symbol and rejects a bare `file:line` here.
\*---------------------------------------------------------------------------*/

import { at } from "./runLog.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const RUN_LOG_OPENING = "The log of a run is the engine's account of what it did, in the order "
  + "it did it: what the case and its property package assembled to, each unit's iterations and "
  + "verdict, the balances written at the end, and two closing blocks that qualify the answer.  Every "
  + "line belongs to one kind, which the engine's own markers decide: header, stream tables, unit "
  + "trace, convergence verdict, balances and files, divergence, caveat block, advisory or refusal.  "
  + "Three messages differ in what they say of the answer: an advisory qualifies it, a divergence "
  + "states that it answers another question than the one posed, and the third states that none exists.  "
  + "The exit code summarises them: 0 an answer, 1 a run that finished without converging, 2 no "
  + "answer.  The viewer below runs bundled cases in the browser and classifies every line of their "
  + "logs; the worked examples read their numbers from such runs.";

export const RUN_LOG_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Log file, streams and verbosity",
    body: "A run prints what it did while it did it: what it found, how each unit converged, what it "
      + "wrote and what qualifies the answer.  From a terminal, runCase sends the standard output and "
      + "the standard error into one file beside the case, log.choupoSolve, and prints a summary: the "
      + "last 14 lines on success, or FAILED with the exit code and the last 20 lines when the run "
      + "stops.  In this application the same text is the Log tab.  The log ends with a block of JSON "
      + "between two marker lines, which is meant for programs; the Log tab and the viewer leave it "
      + "out.  The amount printed is the integer verbosity in system/controlDict, from 0 to 4, taken "
      + "as 3 when absent.  The table under the viewer lists what each level adds, measured on "
      + "flash01; level 0 still prints the header, the stream tables and each unit's banner.",
    note: "In the engine: runCase redirect (" + at("runCaseRedirect") + ", " + at("runCaseLog") + "), "
      + "summary (" + at("runCaseSummary") + "), failure report (" + at("runCaseFailed") + "), JSON "
      + "block (" + at("resultJson") + "), its removal for display (" + at("displayLogCut") + "), "
      + "verbosity (" + at("verbosityRead") + ").",
  },
  {
    n: 2,
    title: "Header and assembled property package",
    body: "The top of the log fixes what was run.  The banner's first line carries the version, and on "
      + "a development build the exact commit.  The {@case-folder|case folder} follows, then one line for each "
      + "question the case's system/ answers: the binary, the description, the verbosity, and whether "
      + "an outerDict, a postDict and a solverDict were found; an absent file is reported as \"not "
      + "present\".  The property package follows as assembled, for flash01 "
      + "`[v2 native] equilibrium gammaPhi: liquid activity.ideal; vapour idealGas`, and the line "
      + "`[state] seeded 3 stream(s) from 0/`.  A flowsheet with a recycle adds a `[plan]` line naming "
      + "the loop and the tear that cuts it.  Each unit opens with a banner: its index in the "
      + "declared order, its name and type, the streams it reads and writes, and the property package "
      + "it computes with, either `thermo: inherited (global package)` or `LOCAL override` when the "
      + "unit selects its own named variant.  The inheritance is printed for every unit, so an "
      + "override appears in the log wherever it applies.",
    note: "In the engine: banner (" + at("banner") + "), outerDict and solverDict lines ("
      + at("outerDictLine") + ", " + at("solverDictLine") + "), package line (" + at("v2GammaPhi")
      + "), state seeding (" + at("stateSeeded") + "), plan (" + at("plan") + "), unit package ("
      + at("unitThermo") + ", " + at("unitThermoLocal") + ").",
  },
  {
    n: 3,
    title: "Newton trace of a unit",
    body: "Inside a unit's block the unit reports its own solve.  The isothermal flash prints its feed, "
      + "its {@k-value|K-values} from the vapour pressures, a phase test, and then the {@rachford-rice-equation|Rachford-Rice} {@newton-method|Newton "
      + "iteration}: on each row the vapour fraction V, the {@residual|residual} g(V), its slope g'(V) and the "
      + "step.  The equation is derived from the {@component-balance|component balances} with \\(K_i = y_i / x_i\\) (Rachford "
      + "and Rice 1952; Seader, Henley and Roper, Separation Process Principles, isothermal flash "
      + "chapter).  Between the poles of g the residual is strictly decreasing in V, so it has "
      + "at most one root there; that root lies between 0 and 1 when \\(g(0) = \\sum z_i K_i - 1 > 0\\) and "
      + "\\(g(1) = 1 - \\sum z_i/K_i < 0\\), that is when the feed lies between its bubble and dew points, which "
      + "the phase test checks first.  The Newton step uses the two printed numbers.  Near the root "
      + "the error obeys \\(e_{k+1} \\approx (g''/2g')\\,e_k^2\\), the {@order-of-convergence|quadratic convergence} of Newton's method "
      + "(Burden and Faires, Numerical Analysis, section on Newton's method): the residual column "
      + "falls by about the square at each row.  A residual that stalls, oscillates or grows marks "
      + "a solve in difficulty.  The unit ends with its result block, for the flash \"Flash Result\" "
      + "with \"Converged: yes\", the iteration count and the final |g(V)|; that block is the "
      + "unit's verdict.",
    derivation: [
      { step: "The balance of component i on a feed fraction V leaving as vapour, with y_i = K_i x_i.",
        eq: String.raw`z_i = V\,y_i + (1-V)\,x_i = x_i\,\bigl[1 + V\,(K_i - 1)\bigr]` },
      { step: "The liquid and vapour mole fractions must each sum to one, so their difference vanishes.",
        eq: String.raw`g(V) = \sum_i (y_i - x_i) = \sum_i \frac{z_i\,(K_i - 1)}{1 + V\,(K_i - 1)} = 0` },
      { step: "Differentiation gives a slope of one sign for every V, hence one root in the interval.",
        eq: String.raw`g'(V) = -\sum_i \frac{z_i\,(K_i - 1)^2}{\bigl[1 + V\,(K_i - 1)\bigr]^2} < 0` },
      { step: "Newton's step from the iterate V_k.",
        eq: String.raw`V_{k+1} = V_k - \frac{g(V_k)}{g'(V_k)}` },
    ],
    formula: String.raw`V_{k+1} = V_k - \frac{g(V_k)}{g'(V_k)}`,
    where: [
      { sym: "z_i", means: "the feed mole fraction of component i" },
      { sym: "x_i", means: "the liquid mole fraction of component i" },
      { sym: "y_i", means: "the vapour mole fraction of component i" },
      { sym: "K_i", means: "the K-value y_i / x_i, printed above the table" },
      { sym: "V", means: "the vapour fraction of the feed, the unknown", unit: "-" },
      { sym: "V_k", means: "the iterate on row k" },
      { sym: "V_{k+1}", means: "the next iterate" },
      { sym: "g(V)", means: "the Rachford-Rice residual, printed as g(V)" },
      { sym: "g'(V)", means: "the slope dg/dV, printed on the same row" },
      { sym: "g'(V_k)", means: "the slope at the iterate V_k" },
      { sym: "g(V_k)", means: "the residual at the iterate V_k" },
    ],
    note: "In the engine: the table is printed for the first composition pass at verbosity 3 and for "
      + "every pass at 4 (" + at("rrNewton") + "); the solver is called with the bounds 0 and 1 on V.  "
      + "The unit's verdict is printed at " + at("flashResult") + ".",
  },
  {
    n: 4,
    title: "Convergence verdict",
    body: "A residual quoted alone is a magnitude compared with nothing: 1e-9 kmol/s is small for a "
      + "plant and large for a trace species.  The convergence home of the engine divides the summed "
      + "absolute residual by the spread of the terms that the equations balance, plus a floor of "
      + "1e-20, and takes the verdict on the quotient.  The textbook test compares one norm of the "
      + "residual with one {@convergence-criterion|tolerance}; the engine's test compares the normalised residual with the "
      + "tolerance (the absolute test) or its reduction since the start with relTol (the relative "
      + "test), whichever holds first.  When the terms carry no spread beyond the residual itself, as "
      + "in a one-equation balance, the normalisation is declared degenerate in the source and the "
      + "factor reduces to the residual.  The reactive flash prints five numbers and the criterion "
      + "that decided: the raw residual at the start and at the end, the normalised residual at the "
      + "start and at the end, and their reduction.  Other units print the verdict in their own "
      + "terms, the plain flash its final |g(V)| and the recycle its relative residual.",
    derivation: [
      { step: "Raw residual: the sum of the absolute equation residuals, in each equation's own units.",
        eq: String.raw`R = \sum_k |r_k|` },
      { step: "Normalised residual: R divided by the spread of the balanced terms about their mean, "
          + "plus a floor.",
        eq: String.raw`\tilde r = \frac{\sum_k |r_k|}{\sum_j |t_j - \bar t| + \epsilon}` },
      { step: "Absolute test on the normalised residual.",
        eq: String.raw`\tilde r_\mathrm{final} \le \tau` },
      { step: "Relative test on the reduction since the starting guess.",
        eq: String.raw`\frac{\tilde r_\mathrm{final}}{\tilde r_\mathrm{initial}} \le \varepsilon_\mathrm{rel}` },
    ],
    formula: String.raw`\tilde r = \frac{\sum_k |r_k|}{\sum_j |t_j - \bar t| + \epsilon}`,
    where: [
      { sym: "R", means: "the raw residual, a sum in mixed units" },
      { sym: "\\tilde r", means: "the normalised residual, on which the verdict is taken", unit: "-" },
      { sym: "r_k", means: "the residual of equation k, in that equation's own units" },
      { sym: "t_j", means: "the terms that the equations balance; their difference within an equation is its residual" },
      { sym: "\\bar t", means: "the mean of the terms" },
      { sym: "\\epsilon", means: "a floor of 1e-20 that keeps the quotient finite; not a physical scale" },
      { sym: "\\tilde r_\\mathrm{initial}", means: "the normalised residual at the starting guess" },
      { sym: "\\tilde r_\\mathrm{final}", means: "the normalised residual at the accepted state" },
      { sym: "\\tau", means: "the tolerance, from system/solverDict or the documented default" },
      { sym: "\\varepsilon_\\mathrm{rel}", means: "the relative tolerance relTol of the same dictionary; 0 leaves the absolute test alone" },
    ],
    note: "In the engine: " + at("rawL1") + "; " + at("normFactor") + "; " + at("normalized") + "; "
      + "absolute test " + at("absoluteTest") + "; relative test " + at("relativeTest") + "; the five "
      + "numbers are printed at " + at("fiveNumbers") + ".  The [convergence] line printed when the "
      + "solve starts reports the controls in force and whether the case or the defaults declared "
      + "them (" + at("convergenceControls") + ").",
  },
  {
    n: 5,
    title: "Recycle loop",
    body: "A flowsheet with a recycle has a log of another shape.  The `[plan]` line names the loop and "
      + "the tear, the topology table shows the tear's starting guess read from 0/, and the recycle "
      + "loop follows with one row per Newton iteration on the tear, each with its relative residual, "
      + "closed by a verdict of the form \"Recycle converged in N Newton iteration(s)\".  The units "
      + "run quietly during those iterations.  Once the loop has converged the engine runs them once "
      + "more, with their full trace, under \"Final pass with full unit logging\".  The unit blocks "
      + "of the log are therefore the last pass, the pass at the answer; the history of the "
      + "iteration is the recycle table.  A loop that exhausts its iterations ends with a warning "
      + "instead of the verdict: the stream table is then the last iterate, the exit code is 1 and no "
      + "converged/ directory is written.",
    note: "In the engine: plan (" + at("plan") + "), tear guesses (" + at("tearGuesses") + "), loop ("
      + at("recycleLoop") + "), verdict (" + at("recycleConverged") + "), quiet sweeps ("
      + at("quietSweep") + ", " + at("quietVerbosity") + "), final pass (" + at("finalPass") + ").",
    leadsTo: {
      tool: "wegstein",
      toolLabel: "Wegstein acceleration",
      stepTitle: "Fixed-point form of a recycle",
      body: "The recycle table is the outer loop of a fixed-point problem.  The way Newton and "
        + "Wegstein close it, and what its residual measures, are the subject of the recycle "
        + "chapter, which runs this same case.",
    },
  },
  {
    n: 6,
    title: "Balances and the two end blocks",
    body: "After a converged solve the reports run, each printing one line with the file it wrote and "
      + "its headline number: the mass balance with its global closure in percent, the {@element-balance|element "
      + "balance} with its worst element, and the first law at the plant boundary as a residual in kW.  "
      + "The solved state is then written to converged/.  Two blocks close the log, in a fixed "
      + "order: first whether the problem solved is the problem posed, then every caveat about the "
      + "answer.  The order reflects the dependence: the quality of an answer is stated only after "
      + "its identity.  Both blocks are printed when they have nothing to report, as \"PROBLEM SOLVED "
      + "== PROBLEM POSED\" and \"ASSUMPTIONS AND CAVEATS: none raised.\", so that an absent block "
      + "is never mistaken for a clean one.  \"None raised\" states one fact: nothing was put on the "
      + "advisory log.  A record announced as [unmarked] is announced at its site and stays off that "
      + "log, and the block says so in its own words; bubbleT01 in the viewer shows both on one run.",
    note: "In the engine: mass, element and energy lines (" + at("reportMass") + ", "
      + at("reportElement") + ", " + at("reportEnergyBoundary") + "); converged/ written ("
      + at("convergedWritten") + "); block order (" + at("divergenceFirst") + ", " + at("caveatsAfter")
      + "); empty blocks (" + at("divergenceNone") + ", " + at("caveatsNone") + "); the [unmarked] "
      + "statement (" + at("caveatsNotUnmarked") + ").",
  },
  {
    n: 7,
    title: "Advisory, divergence and refusal",
    body: "An advisory qualifies an answer that exists.  The run went on, and the number is the "
      + "model's value at conditions where the model is extrapolated: a {@vapour-pressure|vapour pressure} evaluated "
      + "outside the range its fit declares, an enthalpy integrated beyond its data, a model beyond "
      + "its trust range.  The advisory is printed where it happens and put on the advisory log, "
      + "which is how it reaches the caveat block.  A divergence states that the answer belongs to a "
      + "different question: shortcut01 asks for a distillation and receives the "
      + "{@fenske-equation|Fenske}-Underwood-Gilliland shortcut, and the block names what was requested, what was "
      + "solved and why.  A refusal states that no answer exists: the engine prints ERROR: with what "
      + "is wrong, and usually the remedy, and exits with code 2.  The exit code summarises the run "
      + "and the browser prints it as the worker's \"run_case returned rc=\" line.  Code 0 is an "
      + "answer; code 1 is a run that finished without converging, with no converged/ written (the "
      + "recount of 0/ after the run also returns 1 when it fails); code 2 marks the third kind.  An advisory "
      + "is weighed against the question posed, a number below a divergence answers the solved "
      + "question only, a case that exits 2 is corrected, and the numbers of a run that exited 1 "
      + "are not used.",
    note: "In the engine: [psat] (" + at("psat") + "), [cp] (" + at("cp") + "), advisory log ("
      + at("psatLogged") + "), divergence (" + at("divergenceBlock") + "), refusal (" + at("error")
      + ", " + at("exit2") + "), exit 1 (" + at("exit1") + ", " + at("convergedOnlyIfConverged") + ", "
      + at("exit1Recount") + ").",
  },
];

export const RUN_LOG_LIMITS: readonly LessonLimit[] = [
  {
    id: "steady-only",
    title: "Steady runs",
    body: "Every run here is choupoSolve.  The time-integrated programs (choupoBatch, "
      + "choupoSemiContinuous, choupoCtrl) and choupoProps share the header and the two end blocks, "
      + "but their trace is a time integration, a different structure from a sequence of units, and "
      + "the viewer classifies none of it.",
  },
  {
    id: "markers",
    title: "Classification by marker",
    body: "A line receives a kind only from words the engine prints at a known place, from the block "
      + "such a line opens, or from the standard-error line it continues, and the card says which.  "
      + "The table of markers covers what the eight witness runs print; another case prints lines "
      + "outside it, and they are shown as unclassified.",
  },
  {
    id: "browser",
    title: "Browser log and terminal log",
    body: "In the browser the engine's standard error arrives marked [stderr], and the application "
      + "adds its own lines ([adapter], [worker]); the file runCase writes carries neither.  The "
      + "case folder reads /case, and the CSV and spreadsheet paths refer to the browser's memory.",
  },
  {
    id: "snapshot",
    title: "Citations by function",
    body: "Each engine citation names the file and the function that holds the quoted statement "
      + "(file#function), and a test holds every one to that statement.  A renamed function or a "
      + "removed statement fails the test by name.",
  },
  {
    id: "verbosity-table",
    title: "Verbosity table",
    body: "The line counts and the levels at which each marker first appears were measured on flash01.  "
      + "Another case adds other lines at the same levels; the allocation of the levels is the "
      + "engine's, the counts are the case's.",
  },
];

export const RUN_LOG_QUIZ: readonly QuizQuestion[] = [
  {
    id: "residual-column", steps: [3],
    q: "On three consecutive rows of a unit's Newton trace the residual reads 3.8e-2, 7.8e-4 and "
      + "5.7e-7.  Assuming e_{k+1} = C e_k^p with C of order 1, the exponent p follows from "
      + "p = ln(e_{k+2}) / ln(e_{k+1}) on the last two values.  Which exponent results?",
    options: ["p = 1, linear convergence", "p = 2, quadratic convergence",
      "p = 3, cubic convergence", "p = 4, quartic convergence"],
    correct: 1,
    feedback: "ln(5.7e-7) / ln(7.8e-4) = -14.38 / -7.16 = 2.01.  The error is squared at each row, "
      + "the signature of Newton's method near the root.",
  },
  {
    id: "newton-step", steps: [3],
    q: "A Rachford-Rice iterate has V = 0.30, g(V) = 2.0e-3 and g'(V) = -0.20.  What is the next "
      + "iterate?",
    options: ["0.29", "0.30", "0.32", "0.31"],
    correct: 3,
    feedback: "V = 0.30 - (2.0e-3) / (-0.20) = 0.30 + 0.010 = 0.31.  The slope is negative, so a "
      + "positive residual moves V upward.",
  },
  {
    id: "converged-verdict", steps: [4],
    q: "A verdict block prints a normalised residual of 3.0e-2 at the start and 6.0e-14 at the end, "
      + "with a tolerance of 1e-12 and relTol = 0.  What are the reduction and the verdict?",
    options: [
      "Reduction 2.0e-12; not converged, since the reduction exceeds the tolerance",
      "Reduction 2.0e-12; converged by the absolute test, the only test that relTol = 0 leaves",
      "Reduction 5.0e11; converged by the relative test",
      "Reduction 2.0e-12; converged by the relative test",
    ],
    correct: 1,
    feedback: "6.0e-14 / 3.0e-2 = 2.0e-12.  The final normalised residual, 6.0e-14, is below "
      + "1e-12, so the absolute test holds; with relTol = 0 the relative test cannot decide.",
  },
  {
    id: "recycle-units", steps: [5],
    q: "A recycle loop of three units converges in 5 Newton iterations, at verbosity 3.  How many "
      + "times does the trace of one of the units appear in the log?",
    options: ["15", "5", "1", "6"],
    correct: 2,
    feedback: "The units run quietly while the tear converges and once more, with full logging, after "
      + "the loop has converged.  The history of the iteration is the recycle table.",
  },
  {
    id: "message-kinds", steps: [6, 7],
    q: "Four runs end as follows: (i) exit 0 with a [psat] advisory repeated in the caveat block; "
      + "(ii) exit 0 with a divergence block (requested: distillation, solved: shortcut); "
      + "(iii) exit 1 with a stream table; (iv) exit 2 after ERROR:.  How many of them give numbers "
      + "that answer the question posed, qualified or not?",
    options: ["3", "2", "1", "0"],
    correct: 2,
    feedback: "Only (i): its answer exists and is qualified by the advisory.  (ii) answers the solved "
      + "question, (iii) is the last iterate of a loop that did not converge, (iv) stands without an answer.",
  },
];
