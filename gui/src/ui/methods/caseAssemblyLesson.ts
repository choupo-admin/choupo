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
  How dictionaries assemble a case -- the chapter, as DATA (DEV.md 4c C53;
  C535 handbook form, 2026-12-06).

  Vitor, 2026-10-09, after a class: the students felt the EduTools said a
  great deal about chemical engineering and nothing about how Choupo itself
  works.  This is the first page on that shelf, and its subject is the one
  every other page assumes: a case is a folder of plain-text dictionaries,
  and the engine reads them in a definite order.

  Every line of the engine this prose names is reached through
  `caseAssembly.at(...)`, never typed: tests/caseAssembly.test.ts holds each
  citation to the statement inside its symbol, and refuses a bare `file:line` in
  this file.
\*---------------------------------------------------------------------------*/

import { at } from "./caseAssembly.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's first paragraph: its summary. */
export const CASE_ASSEMBLY_OPENING = "A Choupo case is a folder of plain-text dictionaries, and the engine "
  + "is given the folder.  Three folders divide it by the question each answers: system/ states how the "
  + "case runs, constant/ states with what substances and models, and 0/ states the starting state of "
  + "every stream.  One parser reads all of them: an entry is a keyword and a value, a value is a word, a "
  + "number or a number with a unit, and a unit is converted to SI when the file is read.  The engine "
  + "reads the files in a fixed order, so that a failure stops at the first move that cannot proceed.  "
  + "The topology of the flowsheet and the state of its streams are held apart, and a stream is fixed by "
  + "N_c + 2 numbers.  A record of a component is taken from the case, then from the standards "
  + "catalogue, then from the local tier.  A converged run writes converged/, reports/ and, with a "
  + "sizing pass, design/.  The worked case is the bundled flash01, read from the files the app "
  + "ships, with the engine's own log and refusals.";

export const CASE_ASSEMBLY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Layout of a case",
    defines: [
      { id: "case-folder", name: "Case folder", terms: ["case folder", "case folders"] },
    ],
    body: "Choupo keeps no project file and no database of cases.  A case is one case folder of plain-text "
      + "files, and the engine is pointed at the folder: runCase "
      + "tutorials/steady/flash/flash01_benzene_toluene.  Inside, three folders divide the case by "
      + "the question each one answers.  system/ states how the case runs: which program, how much "
      + "is printed, which units in which order, with which numerical options.  constant/ states "
      + "with what: the substances and the thermodynamic models the run may use, data that does not "
      + "change while the case runs.  0/ states from where: the state of every stream before the "
      + "solve, one file per stream.  The layout follows OpenFOAM's, in which 0/ is the state at "
      + "time zero.",
    note: "The empty flash01_benzene_toluene.cho beside the folders is the GUI's handle on the "
      + "folder, and README.md describes the case; the engine opens neither.  Two optional "
      + "dictionaries appear only when a case uses them: system/postDict (sizing and costing after "
      + "the solve) and system/outerDict (a sweep or an optimisation wrapped around it).  flash01 "
      + "declares neither, and the run header says so.  The figure shows each file as written, the "
      + "function of the engine that reads it and the moment it is read.",
  },
  {
    n: 2,
    title: "Dictionary grammar and units",
    body: "Every file in system/, constant/ and 0/ is read by one parser, which knows four shapes.  "
      + "`keyword value;` is an entry (`application choupoSolve;`).  `keyword { ... }` is a "
      + "sub-dictionary, a group of entries under a name (`operation { T 370.0 K; P 1.0 bar; }`).  "
      + "`keyword ( ... );` is a list (`components ( benzene toluene );`, `outputs ( liquid vapor );`).  "
      + "Comments, `//` to the end of the line and `/* ... */`, are skipped (" + at("dictComment")
      + ").  A value is a word, a number, or a number followed by its unit, and the unit is "
      + "converted to SI when the file is read (" + at("unitToSI") + ").  The parser retains the kind "
      + "of quantity the unit names, so that a pressure requested by the flash (" + at("flashPressureDims")
      + ") and found written as a temperature is rejected where the kinds differ (" + at("dimsCheck") + ").",
    derivation: [
      { step: "The flash's operation pressure is written in bar; the engine's unit table gives the bar "
          + "a factor of 100 000 Pa (" + at("unitBar") + ").",
        eq: String.raw`P = 1.0\ \text{bar} = 1.0 \times 10^{5}\ \text{Pa}` },
      { step: "The feed's benzene flow is written in kmol/h; the engine carries molar flows in kmol/s ("
          + at("unitKmolH") + ").",
        eq: String.raw`F_\mathrm{benzene} = 40\ \text{kmol/h} = \frac{40}{3600}\ \text{kmol/s} = 0.0111\ \text{kmol/s}` },
      { step: "The feed file states its pressure as 100000 Pa, already SI: the unit's entry and the "
          + "stream's file spell one pressure two ways, and both arrive as the same number.",
        eq: String.raw`100000\ \text{Pa} = 1.0\ \text{bar}` },
    ],
    formula: String.raw`x_\mathrm{SI} = f_u \, x`,
    where: [
      { sym: "x", means: "the number as written in the file" },
      { sym: "f_u", means: "the factor of the unit word that follows it, from the engine's unit table" },
      { sym: "x_\\mathrm{SI}", means: "the value the engine stores and computes with" },
      { sym: "P", means: "a pressure", unit: "Pa" },
      { sym: "F_\\mathrm{benzene}", means: "the molar flow of benzene in the feed", unit: "kmol/s" },
    ],
    note: "A unit the parser does not know stops the run where it is written (" + at("unitUnknown")
      + "), and the lookup is case-sensitive: `Pa` is a pascal and `pa` is an unknown word.  The last "
      + "damaged copy of the chapter plants exactly that.  The conversion is a product with a fixed "
      + "factor; it is exact to the factor of the table, and the table is the one home of the factors.",
  },
  {
    n: 3,
    title: "Order of assembly",
    body: "Before any physics, bin/runCase reads one word, `application` in system/controlDict, to "
      + "choose which of the five programs starts.  The program registers every unit type it knows, "
      + "by name, in an explicit list (" + at("registerUnits") + "); no type registers itself.  It "
      + "parses the flowsheetDict, then the controlDict, checks the manifest's pins against the "
      + "catalogue records, finds the thermoPhysPropDict, picks up whichever optional dictionaries "
      + "exist and prints a header that names the ones found.  A pass then begins (" + at("solve")
      + "): the thermodynamic package is built from constant/, the streams are read from 0/, the "
      + "count of streams against files is checked, the order and any recycle cuts are validated, "
      + "and the units run one at a time in the order the flowsheetDict lists them.  After a "
      + "converged pass follow the post-processing chain (with a postDict), the reports and the "
      + "files written beside the case.",
    note: "The order fixes the meaning of a stop: it comes from the first move that cannot proceed, "
      + "so the place of the stop names the file concerned.  The list in the figure gives each move "
      + "with the function that performs it, beside the lines the run printed about its own assembly "
      + "in the browser.",
    leadsTo: {
      tool: "tear-streams",
      toolLabel: "Tear streams",
      stepTitle: "Sequential solution in declared order",
      body: "flash01 holds one unit, so the declared order is trivial here.  In a plant with a "
        + "recycle that order decides which stream is assumed and iterated; the {@tear-stream|tear-streams} "
        + "chapter starts from this move.",
    },
  },
  {
    n: 4,
    title: "Topology and state of a stream",
    body: "The flowsheetDict names the streams (`in feed;`, `outputs ( liquid vapor );`) and gives "
      + "none of them a value; the values live in 0/, one file per stream.  The engine holds both "
      + "halves apart: a flowsheetDict that carries a `streams {}` block of values is rejected ("
      + at("streamsBlockRefused") + "), and the streams the topology names must be exactly the "
      + "files in 0/, none missing and none extra (" + at("completeness") + ").  An outlet is "
      + "counted as well: 0/liquid and 0/vapor are starting values the flash replaces, and they "
      + "exist all the same (bin/choupo-init0 writes them).  Each file must then fix its stream, "
      + "which takes as many numbers as the stream has {@degrees-of-freedom|degrees of freedom}: one flow per component "
      + "and two intensive variables.",
    derivation: [
      { step: "By Duhem's theorem, a closed system whose masses of every component are given is "
          + "fixed by two independent variables.  For a stream, the component flows play the part "
          + "of the masses, and T and P are the two variables; the vapour fraction then follows "
          + "from them." },
      { step: "flash01's feed carries two components.",
        eq: String.raw`N_c = 2 \;\Rightarrow\; n_\mathrm{spec} = 4` },
      { step: "0/feed declares exactly four numbers: benzene 40 kmol/h, toluene 60 kmol/h, "
          + "T = 370 K and P = 100000 Pa." },
    ],
    formula: String.raw`n_\mathrm{spec} = N_c + 2`,
    where: [
      { sym: "n_\\mathrm{spec}", means: "the number of independent numbers that fix the stream" },
      { sym: "N_c", means: "the number of components the stream carries" },
    ],
    note: "A third intensive value beside T and P on a mixture is either redundant (it agrees with "
      + "the (T, P) flash) or contradictory (it differs), and the engine rejects it instead of "
      + "choosing which to believe (" + at("overSpecified") + ").  The exception is kept on purpose: "
      + "a pure component in two phases lies on its {@saturation|saturation curve}, where T and P are not "
      + "independent, so it keeps `vaporFraction q;`.",
  },
  {
    n: 5,
    title: "Precedence of records",
    defines: [
      { id: "record-precedence", name: "Precedence of records", terms: ["precedence of records", "record precedence"] },
    ],
    body: "A component's record is read from three places, and the precedence of records is fixed.  The "
      + "installation catalogue, data/standards/components/<name>.dat, is the base ("
      + at("componentStandards") + ").  A file of the case, constant/components/<name>.dat, found "
      + "by walking up from the case folder, comes before the base (" + at("componentFile") + ").  Declared "
      + "`overlayOf`, it writes only the entries specific to the case and the base supplies the "
      + "others; declared `variationOf` or `distinctFrom`, it is a full record and is read "
      + "alone.  The local tier, "
      + "data/local/components/<name>.dat, holds unverified proposals and is read only when "
      + "nothing verified exists (" + at("componentLocalTier") + ").  The precedence, highest "
      + "first, is the case, then the standards, then the local tier.  A case file whose name "
      + "is the catalogue's must declare what it is, an overlay, a variation or a held copy, before it "
      + "shadows the catalogue record (" + at("componentShadow") + ").",
    note: "A sealed case (the manifest says `sealed true;`) forbids the catalogue: its own "
      + "constant/components/ is the whole record and a missing component stops the run ("
      + at("componentSealedRefusal") + ").  An unsealed case such as flash01 holds no copy; its "
      + "constant/propertyManifest pins the catalogue records by the hash of their parsed content, "
      + "and a run reports each pin as pinned or drifted.  The standards tree is frozen, and the "
      + "engine does not write under it.",
  },
  {
    n: 6,
    title: "Files written by a run",
    body: "A converged steady run writes beside the case.  converged/ holds the solved state, one "
      + "file per stream in the grammar of 0/, with problemDivergence (where the problem solved "
      + "differs from the problem posed; empty here).  reports/ holds the stream table and the "
      + "mass, element and energy balances: the three balances run on every converged steady run, "
      + "and the other reports run when the controlDict's `reports {}` asks.  design/ holds one "
      + "specification sheet per sized piece of equipment and is written when a postDict runs a "
      + "sizing pass (" + at("designNone") + "), so flash01 writes none.  The log is saved by "
      + "runCase as log.choupoSolve (" + at("runCaseLog") + "), and the app shows it in the Log tab.",
    note: "All of it is regenerated on every run: converged/ is deleted and written whole ("
      + at("convergedWipe") + "), and a run that does not converge leaves no converged/ ("
      + at("convergedOnlyIfConverged") + ").  An edit made there is lost at the next run; a "
      + "value meant as a starting state belongs in 0/.",
    leadsTo: {
      tool: "run-log",
      toolLabel: "The run log",
      stepTitle: "Log file, streams and verbosity",
      body: "Of the files a run writes, the log reports what was assembled, how each unit "
        + "converged, whether the problem solved is the problem posed, and what qualifies the "
        + "answer.  The run-log chapter treats its reading.",
    },
  },
  {
    n: 7,
    title: "Stops on a damaged case",
    body: "A damaged copy of flash01, held in the browser's memory, is run by the same engine "
      + "compiled for the browser.  The message shown is lifted from the run's own log.  A stop "
      + "comes from the move of the assembly that could not proceed, and it names the file, the "
      + "rule and usually the remedy.  Four copies cover four moves: a stream of the topology "
      + "without its file (completeness), a word that selects a model and is unknown (dispatch "
      + "by name), a third intensive value on a mixture (degrees of freedom) and a unit word in "
      + "the wrong case (grammar).  An engine that guessed past any of them would return a "
      + "number that cannot be defended.",
  },
];

export const CASE_ASSEMBLY_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-case",
    title: "Scope of the worked case",
    body: "flash01 is a flat, single-unit steady case.  A plant and its sectors add sector folders "
      + "and a rule for the level at which a stream's file lives; the time-integrated programs "
      + "also read each vessel's interior from 0/internalStates/ and write a folder per saved "
      + "time; a property study reads system/propsDict in place of a flowsheetDict.  The chapter "
      + "covers none of these.",
  },
  {
    id: "bundle",
    title: "Files carried by the browser bundle",
    body: "On disk the folder also holds `expected`, the reference numbers bin/runTests compares the "
      + "run against.  It is not a case input, the browser bundle leaves it out ("
      + at("guiNoExpected") + ") and the tree of the figure omits it.",
  },
  {
    id: "verbatim",
    title: "Files edited by the damaged copies",
    body: "In the browser, controlDict, flowsheetDict and solverDict are re-written by the app's own "
      + "parser before the engine receives them, while 0/ files and the thermoPhysPropDict travel "
      + "as written (" + at("guiVerbatim") + ").  A typo planted in a re-written dictionary would "
      + "be caught by the app's parser first, and the message would be the app's.  Every damaged "
      + "copy therefore edits 0/ or constant/.  The same edits run with runCase on a folder give "
      + "the same messages.",
  },
  {
    id: "snapshot",
    title: "Citations by function",
    body: "Each citation of the chapter names the engine file and the function that holds the "
      + "statement (file#function), and a test holds each one to the statement it quotes.  A "
      + "renamed function or a deleted statement fails that test by name.",
  },
  {
    id: "precedence-scope",
    title: "Records read by precedence",
    body: "The precedence of step 5 is read from the component reader.  Parameter files "
      + "(activity pairs, Henry pairs) and chemistry records follow their own readers, and the "
      + "chapter does not trace them.",
  },
];

/** Problems that close the chapter (DEV.md 4c C158; optional). */
export const CASE_ASSEMBLY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "three-folders", steps: [1],
    q: "Which of a case's folders holds the substances and the thermodynamic models of the run?",
    options: [
      "system/",
      "0/",
      "converged/",
      "constant/",
    ],
    correct: 3,
    feedback: "system/ states how the case runs, constant/ states with what, and 0/ states from "
      + "where the run starts.  A case is a folder of plain-text files (step 1).",
  },
  {
    id: "topology-not-state", steps: [4],
    q: "Where do the values of a stream live, given that the flowsheetDict names it?",
    options: [
      "In a streams block of the flowsheetDict",
      "In the controlDict",
      "In the file of that stream in 0/; the flowsheetDict carries topology only",
      "In the solver, chosen at run time",
    ],
    correct: 2,
    feedback: "A flowsheetDict with a streams block of values is rejected; the streams it names "
      + "must be exactly the files in 0/, outlets included (step 4).",
  },
  {
    id: "error-location", steps: [3, 7],
    q: "A run stops with an error message.  What does the place of the stop state?",
    options: [
      "The first move of the assembly that could not proceed, which names the file to open",
      "Nothing, since it is a crash",
      "That the solver diverged",
      "That the case must be reinstalled",
    ],
    correct: 0,
    feedback: "The engine assembles a case in a fixed order, and the message names the file, the "
      + "rule and usually the remedy (steps 3 and 7).",
  },
  {
    id: "dont-edit-outputs", steps: [6],
    q: "Why is an edit of the converged/ folder without effect on the next run?",
    options: [
      "The folder is read-only",
      "The engine reads it as input",
      "It is deleted and written whole at every run, so the edit is lost",
      "Editing it changes the case's units",
    ],
    correct: 2,
    feedback: "converged/, reports/ and design/ are regenerated at every run, and a run that does "
      + "not converge leaves no converged/ (step 6).",
  },
  {
    id: "degrees-of-freedom", steps: [4],
    q: "A feed carries five components.  How many numbers fix the stream in 0/?",
    options: ["5", "6", "7", "10"],
    correct: 2,
    feedback: "n_spec = N_c + 2 = 5 + 2 = 7: five component flows, T and P (step 4).",
  },
  {
    id: "flow-units", steps: [2],
    q: "A component flow is written 250 kmol/h.  What value, in kmol/s, does the engine store?",
    options: ["0.0694", "69.44", "0.900", "250"],
    correct: 0,
    feedback: "The engine carries molar flows in kmol/s: 250/3600 = 0.0694 kmol/s (step 2).",
  },
  {
    id: "record-precedence", steps: [5],
    q: "A property is written both in the catalogue record of a component and in the case's own "
      + "constant/components file, with different values.  Which value does an unsealed run use?",
    options: [
      "The catalogue's, because the standards tree is frozen",
      "The one of the case",
      "The mean of the two",
      "The one of the local tier",
    ],
    correct: 1,
    feedback: "The case's file comes before the catalogue record, so an entry written in both takes the value of the case; the local "
      + "tier has the lowest precedence (step 5).",
  },
];
