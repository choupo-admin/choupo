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
  adsorbentSelectionLesson -- the text of the chapter "Selection of an
  adsorbent" (tool `adsorbent-selection`; DEV.md 4c C459, and C535: the page
  is a handbook chapter, docs/design/c535-handbook-chapter.md).

  The chapter treats eight industrial adsorbents and five separations.  Every
  value and every sentence of guidance comes from a page of a book in the
  project's literature folder (adsorbentSelectionData.ts carries the page of
  each) or from a catalogue record read as text.  The arithmetic is the page's:
  the Langmuir relations on the pair records, written as the engine evaluates
  them, Eq. (17-25) of Wankat for the temperature rise of a bed, a kcal-to-kJ
  conversion and a count of matrix cells.  No engine run takes part.

  THE ENGINE RELATIONS of this chapter are read in three places, named in the
  prose by file and held by gui/tests/adsorbentSelection.test.ts to the words
  of the source:

    the identity of the material   src/thermo/adsorbent/Adsorbent.cpp
                                   (Adsorbent::readIdentity)
    the affinity and the loading   src/thermo/adsorbent/IsothermModel.cpp
                                   (LangmuirIsotherm::affinity, ::q)
    the mixture                    src/thermo/adsorbent/Adsorbent.cpp
                                   (Adsorbent::loading)
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const ADS_SEL_OPENING: string =
  "An adsorbent is a porous solid that holds molecules on its inner surface. Its selection "
  + "for a separation rests on three things: the basis of the selectivity (equilibrium, rate "
  + "of diffusion into the pores, or exclusion by the pore opening), the {@working-capacity|working capacity} "
  + "(the loading it gives back between the adsorption and the regeneration condition), and "
  + "the regeneration itself, by raising the temperature (temperature swing adsorption, TSA) "
  + "or lowering the pressure (pressure swing adsorption, PSA). The chapter covers eight "
  + "industrial adsorbents, each value beside the page it was read at, and evaluates "
  + "equilibrium on the catalogue's pair records with the Langmuir relation "
  + "\\(q = q_{\\max} b p/(1 + b p)\\) as the engine evaluates it.";

export const ADS_SEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Classes of adsorbent",
    body: "Table 16-3 of Perry (2019) sorts the common adsorbents on two axes: amorphous or "
      + "structured, and hydrophobic or hydrophilic. Activated carbon is amorphous and "
      + "hydrophobic. Silica gel and activated alumina are amorphous and hydrophilic. The "
      + "zeolites 3A, 4A, 5A and 13X (molecular sieves) are structured and hydrophilic: "
      + "crystalline aluminosilicates with identical cages and windows, which differ chiefly "
      + "in the cation and so in the window. The carbon molecular sieve is structured and "
      + "hydrophobic. Polymeric resins are a further class, named by the handbook for the "
      + "removal of organic vapours from air; they are outside the eight adsorbents tabulated "
      + "here. The table gives, for each of the eight, the pore size, the polarity, the heats "
      + "of adsorption the cited pages print and the temperature at which a TSA reactivates it.",
    note: "Each value carries its page; the tooltip says what the page holds.",
  },
  {
    n: 2,
    title: "Pore size and surface polarity",
    body: "A molecule enters a pore or is excluded by its opening. Pores below 2 nm are "
      + "micropores, from 2 to 50 nm mesopores and above 50 nm macropores (Ruthven 1984, "
      + "Table 1.2). The nominal sizes of the zeolites, 0.3, 0.4, 0.5 and 1.0 nm, are labels "
      + "and differ from the apertures: the window of 4A is about 0.38 nm and that of 13X "
      + "about 0.75 nm. For a molecule that enters, polarity decides: a hydrophilic surface "
      + "holds water, a hydrophobic one organics. The specific area is printed below where a cited page gives it "
      + "(activated carbon 200 to 2000 m2/g, activated alumina 320 m2/g). The packed bulk "
      + "density is the mass of solid per volume of bed; it converts a loading per kilogram "
      + "into a capacity per cubic metre of vessel.",
    note: "Where two books print different figures both are shown and neither is preferred: "
      + "the pore size of alumina, the bulk densities, silica gel in PSA.",
  },
  {
    n: 3,
    title: "Adsorption equilibrium",
    body: "The loading \\(q\\) is the amount adsorbed per mass of adsorbent; at equilibrium it is a "
      + "function of temperature and {@partial-pressure|partial pressure}, the isotherm. The engine holds the "
      + "isotherm in one pair record per adsorbent and gas. Every pair record of the three "
      + "catalogue adsorbents is a single-site {@langmuir-isotherm|Langmuir} isotherm, evaluated in "
      + "IsothermModel.cpp as written below: the saturation loading \\(q_{\\max}\\) is a constant "
      + "of the record, independent of temperature, and the affinity \\(b\\) follows a {@vant-hoff-equation|van't "
      + "Hoff} relation anchored at the reference temperature of the record. With "
      + "\\(\\Delta H_{\\mathrm{ads}} < 0\\) the affinity falls as the temperature rises. The "
      + "pressure enters in the basis the record declares (bar in these records). The form "
      + "more often printed, \\(b = b_0 \\exp(-\\Delta H_{\\mathrm{ads}}/RT)\\), is the same "
      + "relation with \\(b_0 = b_{298}\\exp(\\Delta H_{\\mathrm{ads}}/(R\\,T_{\\mathrm{ref}}))\\).",
    derivation: [
      { step: "For a mixture the engine (Adsorbent.cpp) keeps each species' own saturation "
          + "loading and divides by one denominator shared by every species that has a pair "
          + "record on the adsorbent, the extended Langmuir form:",
        eq: String.raw`q_i = \frac{q_{\max,i}\,b_i(T)\,p_i}{1 + \sum_j b_j(T)\,p_j}` },
      { step: "A species without a pair record on the adsorbent is given zero loading and "
          + "leaves with the gas. A record of the linear model (henry) loads as "
          + "q = H(T) p, free of competition, and adds nothing to the denominator." },
    ],
    formula: String.raw`q = \frac{q_{\max}\,b(T)\,p}{1 + b(T)\,p}, \qquad b(T) = b_{298}\,\exp\!\left[-\frac{\Delta H_{\mathrm{ads}}}{R}\left(\frac{1}{T} - \frac{1}{T_{\mathrm{ref}}}\right)\right]`,
    where: [
      { sym: "q", means: "loading: amount adsorbed per mass of adsorbent", unit: "mol/kg" },
      { sym: "q_{\\max}", means: "saturation loading of the pair record", unit: "mol/kg" },
      { sym: "b", means: "Langmuir affinity at temperature T", unit: "1/bar" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "p", means: "partial pressure of the gas", unit: "bar" },
      { sym: "b_{298}", means: "affinity at the reference temperature of the record", unit: "1/bar" },
      { sym: "\\Delta H_{\\mathrm{ads}}", means: "heat of adsorption of the pair record, negative",
        unit: "J/mol" },
      { sym: "R", means: "gas constant, 8.314462618", unit: "J/(mol K)" },
      { sym: "T_{\\mathrm{ref}}", means: "reference temperature of the record", unit: "K" },
      { sym: "q_i", means: "loading of species i from the mixture", unit: "mol/kg" },
      { sym: "q_{\\max,i}", means: "saturation loading of species i", unit: "mol/kg" },
      { sym: "b_i", means: "affinity of species i", unit: "1/bar" },
      { sym: "p_i", means: "partial pressure of species i", unit: "bar" },
      { sym: "b_j", means: "affinity of species j, the index of the sum", unit: "1/bar" },
      { sym: "p_j", means: "partial pressure of species j", unit: "bar" },
      { sym: "b_0", means: "pre-exponential factor of the affinity", unit: "1/bar" },
    ],
    note: "The pair records are marked teachingOnly: {@order-of-magnitude|order-of-magnitude} fits at 298 K, to be "
      + "fitted again from their primary sources before any design use.",
  },
  {
    n: 4,
    title: "Selectivity",
    body: "Table 16-1 of Perry (2019) names three bases of an adsorptive separation. In an "
      + "equilibrium separation the species differ in the amount held at equilibrium. In a "
      + "rate separation they differ in the rate of diffusion into the pores, and the cycle "
      + "ends before the slow species has loaded. In molecular sieving the pore opening "
      + "admits one species and excludes the other. The equilibrium selectivity of species i "
      + "over species j is the ratio of their loadings per unit partial pressure. In the "
      + "engine's mixture form the shared denominator cancels, so the selectivity is the ratio "
      + "of the products \\(q_{\\max} b\\) and depends on temperature only, at every pressure "
      + "and composition.",
    formula: String.raw`\alpha_{ij} = \frac{q_i/p_i}{q_j/p_j} = \frac{q_{\max,i}\,b_i(T)}{q_{\max,j}\,b_j(T)}`,
    where: [
      { sym: "\\alpha_{ij}", means: "equilibrium selectivity of species i over species j", unit: "-" },
      { sym: "q_j", means: "loading of species j from the mixture", unit: "mol/kg" },
      { sym: "q_{\\max,j}", means: "saturation loading of species j", unit: "mol/kg" },
    ],
    note: "The pair records read here hold equilibrium parameters. The rate and sieving "
      + "cases under the example are statements of the cited pages.",
  },
  {
    n: 5,
    title: "Working capacity and regeneration",
    body: "Regeneration removes the adsorbate so that the bed can be used again. A temperature "
      + "swing heats the bed to a temperature at which the affinity is small; a pressure swing "
      + "lowers the partial pressure of the adsorbate. The "
      + "{@working-capacity|working capacity} is defined here as the difference between the equilibrium loadings "
      + "at the two ends of the cycle. It is an upper bound: a real cycle stops short of "
      + "equilibrium at both ends, and a pressure swing is not isothermal. Multiplied by the "
      + "packed bulk density it is the amount cycled per volume of bed. A strongly held "
      + "species, with a large \\(b\\), is close to saturation over most of a pressure swing "
      + "and gives back a smaller fraction of its loading; Examples 4 and 5 set the two swings side by side for each gas "
      + "of the selected adsorbent.",
    formula: String.raw`\Delta q_{\mathrm{TSA}} = q(T_{\mathrm{ads}}, p_{\mathrm{H}}) - q(T_{\mathrm{reg}}, p_{\mathrm{H}}), \qquad \Delta q_{\mathrm{PSA}} = q(T_{\mathrm{ads}}, p_{\mathrm{H}}) - q(T_{\mathrm{ads}}, p_{\mathrm{L}})`,
    derivation: [
      { step: "Per volume of bed, with the packed bulk density of the adsorbent record:",
        eq: String.raw`n_{\mathrm{bed}} = \rho_b\,\Delta q` },
    ],
    where: [
      { sym: "\\Delta q_{\\mathrm{TSA}}", means: "working capacity of a temperature swing at constant partial pressure", unit: "mol/kg" },
      { sym: "\\Delta q_{\\mathrm{PSA}}", means: "working capacity of an isothermal pressure swing", unit: "mol/kg" },
      { sym: "T_{\\mathrm{ads}}", means: "adsorption temperature", unit: "K" },
      { sym: "T_{\\mathrm{reg}}", means: "regeneration temperature", unit: "K" },
      { sym: "p_{\\mathrm{H}}", means: "partial pressure during adsorption", unit: "bar" },
      { sym: "p_{\\mathrm{L}}", means: "partial pressure at the end of regeneration", unit: "bar" },
      { sym: "n_{\\mathrm{bed}}", means: "amount cycled per volume of bed", unit: "mol/m3" },
      { sym: "\\rho_b", means: "packed bulk density of the adsorbent", unit: "kg/m3" },
      { sym: "\\Delta q", means: "either working capacity", unit: "mol/kg" },
    ],
    note: "Reactivation temperatures of a TSA are in the table of the eight adsorbents "
      + "(Wankat 2007, Table 17-1); the regeneration each cited page names is under each "
      + "adsorbent in the section on pore size.",
  },
  {
    n: 6,
    title: "Heat of adsorption and temperature rise",
    body: "Adsorption releases heat and regeneration must supply it. A pair record holds the "
      + "heat of adsorption per mole, negative; the books print magnitudes, in kcal/mol or "
      + "per kilogram of adsorbate. For a dilute adsorbate whose heat goes only into the "
      + "carrier gas, the bed warms by at most the heat released per kilogram of gas divided "
      + "by the heat capacity of the gas. It is an upper bound: the solid and the wall also "
      + "take heat. Wankat (2007) gives 1000 to 4000 kJ/kg for common adsorbents, about 2500 "
      + "on average, and treats a bed that warms by less than 1 to 2 K as isothermal.",
    derivation: [
      { step: "Per kilogram of gas, a mass fraction y of adsorbate is taken up and "
          + "releases y times the heat of adsorption per kilogram of adsorbate:",
        eq: String.raw`q_\mathrm{heat} = y\,\lvert\Delta H_{\mathrm{ads}}\rvert` },
      { step: "That heat warms the gas, whose heat capacity per kilogram is C_{p,f}, "
          + "so the largest rise, with nothing lost to the wall or the solid, is:",
        eq: String.raw`q_\mathrm{heat} = C_{p,f}\,\Delta T_{\max}` },
    ],
    formula: String.raw`\Delta T_{\max} = \frac{y\,\lvert\Delta H_{\mathrm{ads}}\rvert}{C_{p,f}}`,
    where: [
      { sym: "\\Delta T_{\\max}", means: "largest temperature rise of the bed, no heat lost",
        unit: "K" },
      { sym: "y", means: "mass fraction of adsorbate in the feed gas", unit: "kg/kg" },
      { sym: "\\lvert\\Delta H_{\\mathrm{ads}}\\rvert",
        means: "heat of adsorption, as a magnitude, per kg of adsorbate", unit: "kJ/kg" },
      { sym: "C_{p,f}", means: "heat capacity of the feed gas, per kg of gas", unit: "kJ/(kg K)" },
      { sym: "q_\\mathrm{heat}", means: "heat released per kg of gas passing (a heat per amount; the subscript keeps it apart from the capacity q_max)", unit: "kJ/kg" },
    ],
    note: "Wankat (2007), Eq. (17-25), p. 640. The relation is the source's; the engine's "
      + "adsorbent files hold the heat per pair and take no part in this sum.",
  },
  {
    n: 7,
    title: "Selection by separation",
    body: "The matrix sets the eight adsorbents against five separations. Each filled cell is "
      + "a sentence of a cited page. Dominant: the page names the adsorbent of the duty. "
      + "Layer: one of several adsorbents in the same bed. Named: for a particular duty "
      + "inside the separation. A blank cell means that the cited pages do not name the "
      + "adsorbent, not that it is never used. A Pareto of industrial use would need tonnes "
      + "or sales by adsorbent. None of the four books gives them, so the bars under the "
      + "matrix are a count of the separations for which a cited page names each adsorbent: "
      + "breadth in these readings, not volume of use.",
    note: "A row of the matrix opens the sentences of its cells and the page of each.",
  },
  {
    n: 8,
    title: "Catalogue records and cases",
    body: "Three of the eight adsorbents are catalogue records. The adsorbent record keeps the "
      + "identity of the material: a name, a class and the packed bulk density, read in "
      + "Adsorbent.cpp. The isotherm and the heat of adsorption belong to the pair of "
      + "adsorbent and gas, one record per pair, read in IsothermModel.cpp. Each record is "
      + "shown as it is on disk, with the cases that use it. Where a book prints a bulk "
      + "density or a heat for the same adsorbent or pair, the two are set side by side.",
    note: "Activated carbon is in the catalogue with five pair records; no tutorial case "
      + "uses it today.",
  },
];

export const ADS_SEL_LIMITS: readonly LessonLimit[] = [
  {
    id: "reading-not-ranking",
    title: "Scope of the readings",
    body: "Each cell is what a cited page says, in the book's year (1984 to 2019). "
      + "Nothing here is a market share, a tonnage or a ranking. A cell that is "
      + "blank is a page that did not name the adsorbent.",
  },
  {
    id: "outside-the-eight",
    title: "Adsorbents outside the eight",
    body: "LiX and LiLSX zeolites (oxygen from air), mordenite, clinoptilolite, the "
      + "titanosilicate ETS-4, polymeric resins for VOCs and MOFs are named in the "
      + "handbook and are left out of the tables; the eight are those of an "
      + "introductory course on adsorption.",
  },
  {
    id: "langmuir-records",
    title: "Langmuir pair records",
    body: "The pair records of the three catalogue adsorbents are single-site Langmuir fits, "
      + "each anchored at its reference temperature and marked teachingOnly. The saturation loading "
      + "is constant with temperature and the affinity is extrapolated by the van't Hoff "
      + "relation; at a regeneration temperature far from the anchor the loading is an "
      + "extrapolation of the record, not a measurement. The mixture form keeps a different "
      + "saturation loading for each species.",
  },
  {
    id: "equilibrium-working-capacity",
    title: "Equilibrium working capacity",
    body: "The working capacities of the examples are differences of pure-gas equilibrium "
      + "loadings at constant temperature or constant partial pressure. The mass-transfer "
      + "zone, the purge, the temperature change of a pressure swing, the heat capacity of "
      + "the bed and co-adsorbed species such as water are outside them. They rank "
      + "adsorbents; they do not size a bed.",
  },
  {
    id: "where-read",
    title: "Pages of each statement",
    body: "Perry (2019, section 16): equilibrium, rate and sieving separations, Table 16-1, "
      + "p. 16-5; hydrophobic and hydrophilic, amorphous and structured adsorbents, Table 16-3, "
      + "p. 16-7; pore sizes and bulk densities, Table 16-5, p. 16-9; drying of cracked gas by "
      + "3A and pore-closed 4A, p. 16-40; the layers of a hydrogen PSA bed, p. 16-42; air "
      + "separation and the separation of n-paraffins on 5A, p. 16-43; steam regeneration of "
      + "carbon and polymeric resins, p. 16-49. Wankat (2007): the adsorbent properties, "
      + "Table 17-1, p. 614; silica gel and alumina, p. 615; the temperature rise, Eq. (17-25), "
      + "p. 640. Ruthven (1984): pore sizes in activated carbons, Table 1.2, p. 8; the window "
      + "of zeolite A, p. 13. Ruthven, Farooq and Knaebel (1994): specific areas, Table 2.3, "
      + "p. 20; nitrogen from air on a carbon molecular sieve, p. 85; the heats of O2, N2 and "
      + "Ar, Table 2.4, p. 32; silica gel in PSA, p. 21. Where Perry (instrument-air dryers "
      + "use alumina or silica gel) and the 1994 book (silica gel is not commonly used in "
      + "PSA) differ, both are shown and neither is preferred: they speak of a dryer duty "
      + "and of mechanical strength.",
  },
  {
    id: "heat-gaps",
    title: "Heats of adsorption without a printed value",
    body: "The cited books print heats for 4A, 5A, 13X and the carbon molecular sieve, for "
      + "named gases. For activated carbon, silica gel, alumina and 3A they print none "
      + "per adsorbent; the one range they give for all common adsorbents is 1000 to "
      + "4000 kJ/kg. The table states the gap in the cell.",
  },
  {
    id: "engine-holds-identity",
    title: "Content of a catalogue record",
    body: "An adsorbent record keeps the identity of the material and its packed bulk "
      + "density (Adsorbent.cpp); the isotherm and the heat of adsorption belong to "
      + "the pair of adsorbent and gas (IsothermModel.cpp). The pair records are "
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
    hint: "The basis of this separation is one of the three of Table 16-1.",
    hintStep: 4,
    steps: [2, 4],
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
    hint: "The equilibrium capacities of the two gases on this adsorbent differ little.",
    hintStep: 4,
    steps: [4, 7],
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
    hint: "The mass fraction is 0.010, not 1.0.",
    hintStep: 6,
    steps: [6],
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
      + "finding about the adsorbent. A source that names it would fill the cell, with "
      + "its page.",
    steps: [7],
  },
  {
    id: "no-pareto",
    q: "Why are the bars under the matrix a count of separations and not a Pareto of tonnes of adsorbent sold?",
    options: [
      "None of the four cited books gives tonnage or sales by adsorbent",
      "Zeolites are too numerous to count",
      "Tonnage is the same for every adsorbent",
      "The chart would not fit on the page",
    ],
    correct: 0,
    feedback: "A bar of an invented share would be falsely sourced. The count is of the "
      + "separations a cited page names each adsorbent for; a market chart needs a source "
      + "that provides one.",
    steps: [7],
  },
  {
    id: "silica-gel-psa",
    q: "Perry says instrument-air dryers use pressure-swing cycles with alumina or silica gel; the 1994 PSA book says silica gel is not commonly used in PSA. How does the chapter treat the two statements?",
    options: [
      "Shows both statements with their pages and prefers neither",
      "Keeps the more recent source and drops the other",
      "Averages the two",
      "Shows neither, because they disagree",
    ],
    correct: 0,
    feedback: "The two books speak about different things: one names a dryer duty, the "
      + "other a general reason (mechanical strength). Both sentences and their pages "
      + "are given; the sources give no verdict.",
    steps: [2, 7],
    origins: ["reference"],
  },
  {
    id: "strongly-held-psa",
    q: "On a given adsorbent one gas has a Langmuir affinity a hundred times that of another. "
      + "Between the same two partial pressures of an isothermal pressure swing, which statement holds for the strongly held gas?",
    options: [
      "It is nearer saturation at both pressures, so a smaller fraction of its loading is given back",
      "Its working capacity is a hundred times larger",
      "Its loading is the same at both pressures only if the bed is heated",
      "Its selectivity falls to one at the high pressure",
    ],
    correct: 0,
    feedback: "With b p much greater than 1 the loading stays close to the saturation "
      + "loading at both ends, and the difference is small. The selectivity in the engine's "
      + "mixture form is independent of pressure. Examples 4 and 5 give the two working "
      + "capacities of each gas.",
    hint: "Evaluate b p/(1 + b p) at the two pressures for a large b.",
    hintStep: 5,
    steps: [3, 5],
    origins: ["page"],
  },
];
