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
  adsorbentSelectionLesson -- the lesson text of the `adsorbent-selection`
  EduTool (DEV.md 4c C459, Vitor 2026-11-19: "nas minhas aulas de adsorcao
  eu falo dos adsorventes mais comuns na industria e a sua utilizacao").

  The page maps eight industrial adsorbents to five separations.  Every value
  and every sentence of guidance comes from a page of a book in the project's
  literature folder (adsorbentSelectionData.ts carries the page of each); the
  only arithmetic is Eq. (17-25) of Wankat for the temperature rise of a bed,
  a kcal-to-kJ conversion and a count of matrix cells.

  THE ENGINE CITATIONS of this page are the two lines where Choupo reads what
  the catalogue holds for an adsorbent:

    the identity of the material  (a name, a class, a packed bulk density)
                                  src/thermo/adsorbent/Adsorbent.cpp:42
    the heat of adsorption of one gas on it
                                  src/thermo/adsorbent/IsothermModel.cpp:140

  each held to the line by gui/tests/adsorbentSelection.test.ts, whose CLAIMS
  table bin/curate/repoint_lesson_citations.py keeps current.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The ten-minute lead: the question, the one idea, one worked number (the
 *  number is the page's own sum of step 3, 1.0 wt% x 2500 kJ/kg / 1.0). */
export const ADS_SEL_LEAD: string =
  "In ten minutes.  The question: which common adsorbent (a porous solid that holds "
  + "molecules on its inner surface) does the literature name for my separation, and why?  "
  + "The one idea: three properties decide most choices, the size of the pore, whether the "
  + "surface likes water or oil (polarity), and how strongly it holds the molecule (the heat "
  + "of adsorption).  One number: a gas carrying 1.0 wt% of an adsorbate with a heat of "
  + "adsorption of 2500 kJ/kg and a heat capacity of 1.0 kJ/(kg K) can warm a bed by at most "
  + "0.010 x 2500 / 1.0 = 25 K, so the same bed at 0.05 wt% warms by 1.25 K and may be "
  + "treated as isothermal.  This page is a reading of four books, not a ranking; their pages "
  + "are in Limits and sources and beside every value in the tables.  It follows the "
  + "Isotherm (how much a solid holds), Batch, Bed and Chromatography pages, and each term "
  + "from them is defined again here in a line where it is first used.";

export const ADS_SEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Three properties decide most choices: size, polarity, strength",
    body: "An adsorbent is a porous solid that holds molecules on its inner surface; "
      + "regeneration drives them off by heating (TSA) or by lowering the pressure (PSA). "
      + "A molecule fits the pore or is excluded; if it fits, polarity decides: a "
      + "hydrophilic (water-loving) surface holds water, a hydrophobic one organics. "
      + "Strength, the heat released per kilogram, sets how hard regeneration is.",
    note: "A third way to separate is by rate: one species diffuses in faster. A bed is "
      + "the packed column; its capacity per concentration is the isotherm. Perry (2019).",
  },
  {
    n: 2,
    title: "The eight adsorbents side by side",
    body: "A zeolite is a crystalline aluminosilicate with identical cages and windows. "
      + "3A, 4A, 5A and 13X differ chiefly in it; the nominal sizes 0.3, 0.4, 0.5 and 1.0 nm "
      + "are labels, not apertures (4A is about 0.38 nm, 13X about 0.75 nm; see Details). "
      + "Silica gel and alumina are hydrophilic, carbon hydrophobic. Bulk density is "
      + "solid mass per bed volume.",
    note: "Where two books print different figures, both are shown and not "
      + "reconciled: alumina pore size, bulk densities, silica gel in PSA.",
  },
  {
    n: 3,
    title: "Heat of adsorption: how hot the bed gets",
    body: "Adsorption releases heat, and regeneration must put it back. For a dilute "
      + "adsorbate whose heat goes only into the carrier gas, the bed warms by at most the heat "
      + "released divided by what the gas absorbs per kelvin. It is an upper bound: the solid "
      + "and the wall also take heat.",
    derivation: [
      { step: "Per kilogram of gas, a mass fraction y of adsorbate is taken up and "
          + "releases y times the heat of adsorption per kilogram of adsorbate:",
        eq: String.raw`Q = y\,\lvert\Delta H_{\mathrm{ads}}\rvert` },
      { step: "That heat warms the gas, whose heat capacity per kilogram is C_{p,f}, "
          + "so the largest rise, with nothing lost to the wall or the solid, is:",
        eq: String.raw`Q = C_{p,f}\,\Delta T_{\max}` },
    ],
    formula: String.raw`\Delta T_{\max} = \frac{y\,\lvert\Delta H_{\mathrm{ads}}\rvert}{C_{p,f}}`,
    where: [
      { sym: "\\Delta T_{\\max}", means: "largest temperature rise of the bed, no heat lost",
        unit: "K" },
      { sym: "y", means: "mass fraction of adsorbate in the feed gas", unit: "kg/kg" },
      { sym: "\\lvert\\Delta H_{\\mathrm{ads}}\\rvert",
        means: "heat of adsorption, as a magnitude, per kg of adsorbate", unit: "kJ/kg" },
      { sym: "C_{p,f}", means: "heat capacity of the feed gas, per kg of gas", unit: "kJ/(kg K)" },
      { sym: "Q", means: "heat released per kg of gas passing", unit: "kJ/kg" },
    ],
    note: "Wankat (2007), Eq. (17-25): 1000-4000 kJ/kg, about 2500 on average, "
      + "gives 25 deg C at 1.0 wt% adsorbate, 1.25 deg C at 0.05 wt%; under 1 to 2 deg C "
      + "a bed is isothermal. The page redoes the sum.",
  },
  {
    n: 4,
    title: "Which adsorbent for which separation",
    body: "Read each cell as a question a cited page answers. Dominant: the page names "
      + "the adsorbent of the duty. Layer: one of several in a bed. Named: for a "
      + "particular duty inside the separation. A blank cell means the cited pages do "
      + "not name it, not that it is never used.",
    note: "Open a cell to read its sentence and the page it was read at.",
  },
  {
    n: 5,
    title: "What a Pareto would need, and what the folder has",
    body: "A Pareto of industrial use needs tonnes or sales by adsorbent. None of the "
      + "four books gives them, so the page draws none. It counts how many of the five "
      + "separations a cited page names each adsorbent for: breadth in these readings, "
      + "not volume of use.",
    note: "If you file a market review, the bar chart can become a real Pareto; the "
      + "count then stays as the cross-check.",
  },
  {
    n: 6,
    title: "From the record to the case",
    body: "Three of the eight are catalogue records, each with the isotherm (the capacity of "
      + "the solid for a gas at a given pressure) and heat of adsorption of its gas pairs. Open the record, then the case that uses it. Where "
      + "the book prints a heat for the same pair, the two are set side by side.",
    note: "Activated carbon has a record and five pair records, and no tutorial case "
      + "uses it today.",
  },
];

export const ADS_SEL_LIMITS: readonly LessonLimit[] = [
  {
    id: "reading-not-ranking",
    title: "A reading of four books, not a ranking",
    body: "Each cell is what a cited page says, in the book's year (1984 to 2019). "
      + "Nothing here is a market share, a tonnage or a selectivity. A cell that is "
      + "blank is a page that did not name the adsorbent.",
  },
  {
    id: "outside-the-eight",
    title: "Adsorbents the sources name that are not among the eight",
    body: "LiX and LiLSX zeolites (oxygen from air), mordenite, clinoptilolite, the "
      + "titanosilicate ETS-4, polymeric resins for VOCs and MOFs are named in the "
      + "handbook and are left out: the scope is the eight the lecture course meets.",
  },
  {
    id: "where-read",
    title: "Where each statement of the steps was read",
    body: "Perry (2019, section 16): equilibrium, rate and sieving separations, Table 16-1, "
      + "p. 16-5; hydrophobic and hydrophilic, amorphous and structured adsorbents, Table 16-3, "
      + "p. 16-7; pore sizes and bulk densities, Table 16-5, p. 16-9; drying of cracked gas by "
      + "3A and pore-closed 4A, p. 16-40; the layers of a hydrogen PSA bed, p. 16-42; air "
      + "separation, p. 16-43. Wankat (2007): the adsorbent properties, Table 17-1, p. 614; "
      + "silica gel and alumina, p. 615; the temperature rise, Eq. (17-25), p. 640. Ruthven, "
      + "Farooq and Knaebel (1994): nitrogen from air on a carbon molecular sieve, p. 85; "
      + "the heats of O2, N2 and Ar, Table 2.4, p. 32; silica gel in PSA, p. 21. Where Perry "
      + "(instrument-air dryers use alumina or silica gel) and the 1994 book (silica gel is "
      + "not commonly used in PSA) differ, both are shown and not reconciled: they speak "
      + "of a dryer duty and of mechanical strength.",
  },
  {
    id: "heat-gaps",
    title: "Heats of adsorption the folder does not print",
    body: "The folder prints heats for 4A, 5A, 13X and the carbon molecular sieve, for "
      + "named gases. For activated carbon, silica gel, alumina and 3A it prints none "
      + "per adsorbent; the one range it gives for all common adsorbents is 1000 to "
      + "4000 kJ/kg. The page says so instead of filling the cell.",
  },
  {
    id: "engine-holds-identity",
    title: "What Choupo holds for an adsorbent",
    body: "A catalogue record keeps the identity of the material and its packed bulk "
      + "density (Adsorbent.cpp:42); the isotherm and the heat of adsorption belong to "
      + "the pair of adsorbent and gas (IsothermModel.cpp:140). The pair records are "
      + "marked teachingOnly: they are not design data.",
  },
];

export const ADS_SEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "dry-cracked-gas",
    q: "Why are 3A and pore-closed 4A zeolites used to dry cracked gas?",
    options: [
      "Their window admits water and excludes hydrocarbons, so none is lost to co-adsorption",
      "Their heat of adsorption for water is the lowest of any adsorbent",
      "They are hydrophobic and so reject the water",
      "They are the cheapest adsorbents for any drying duty",
    ],
    correct: 0,
    feedback: "Size, not strength or price: the window passes the small water molecule "
      + "and keeps the hydrocarbons out, which raises their recovery (Perry 2019). "
      + "All the zeolites in the table are hydrophilic.",
    steps: [1, 2],
    origins: ["reference"],
  },
  {
    id: "nitrogen-from-air",
    q: "A carbon molecular sieve makes nitrogen from air at pressure. Why is nitrogen the product?",
    options: [
      "Oxygen diffuses into the pores far faster, though the equilibrium capacities differ little",
      "Nitrogen is held much more strongly at equilibrium",
      "Oxygen is excluded by the window",
      "The carbon is hydrophilic and rejects oxygen",
    ],
    correct: 0,
    feedback: "It is a rate-selective separation (Ruthven, Farooq and Knaebel 1994; Perry "
      + "2019): the cycle must stop before the slow nitrogen has time to "
      + "load, so the contact time is the design variable.",
    steps: [1, 4],
    origins: ["reference"],
  },
  {
    id: "temperature-rise",
    q: "A gas carries 1.0 wt% of an adsorbate whose heat of adsorption is 2500 kJ/kg; "
      + "the gas has a heat capacity of 1.0 kJ/(kg K). What is the largest temperature rise?",
    options: ["25 K", "2.5 K", "250 K", "0.25 K"],
    correct: 0,
    feedback: "0.01 x 2500 / 1.0 = 25 K, the worked figure of Wankat (2007). "
      + "At 0.05 wt% it falls to 1.25 K, which is why dilute beds are treated as "
      + "isothermal and concentrated ones are not.",
    steps: [3],
    origins: ["page"],
  },
  {
    id: "blank-cell",
    q: "In the matrix the cell of activated alumina against solvent recovery is blank. What does that say?",
    options: [
      "The cited pages do not name alumina for that duty",
      "Alumina cannot be used for solvent recovery",
      "Alumina is dominant there, and the cell is hidden",
      "Alumina was tested for it and failed",
    ],
    correct: 0,
    feedback: "Absence of a cell is absence of a sentence in the cited pages, not a "
      + "finding about the adsorbent. A reader who knows a source that names it can add "
      + "the cell with its page.",
    steps: [4],
  },
  {
    id: "no-pareto",
    q: "Why does the page not draw a Pareto of tonnes of adsorbent sold?",
    options: [
      "None of the four cited books gives tonnage or sales by adsorbent",
      "Zeolites are too numerous to count",
      "Tonnage is the same for every adsorbent",
      "The chart would not fit on the page",
    ],
    correct: 0,
    feedback: "A bar of an invented share would be falsely sourced. The page counts the "
      + "separations a cited page names each adsorbent for, says so, and leaves the "
      + "market chart to a source that provides one.",
    steps: [5],
  },
  {
    id: "silica-gel-psa",
    q: "Perry says instrument-air dryers use pressure-swing cycles with alumina or silica gel; the 1994 PSA book says silica gel is not commonly used in PSA. What does the page do?",
    options: [
      "Shows both statements with their pages and reconciles neither",
      "Keeps the more recent source and drops the other",
      "Averages the two",
      "Shows neither, because they disagree",
    ],
    correct: 0,
    feedback: "The two books speak about different things: one names a dryer duty, the "
      + "other a general reason (mechanical strength). A reader is better served by "
      + "both sentences and their pages than by a verdict the sources do not give.",
    steps: [2, 4],
    origins: ["reference"],
  },
];
