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
  equilibriumOrRateBasedLesson -- the lesson text of the EduTool
  `equilibrium-or-rate-based`, "Equilibrium stages or a rate-based model?".

  THE SOURCE RULE (the commission, 2026-11-13).  Every recommendation on this
  page is one of: (E) something the engine demonstrates on the page; (R) a
  statement read in a source that could be opened, listed in
  lessonReferences.json; (A) an assumption of the page, used only for the
  page's own arithmetic choices.  A recommendation with neither an (E) nor an
  (R) is not written; the ones dropped for that reason are listed in
  docs/design/equilibrium-or-rate-based.md.

  Every `file:line` below is held to its text by
  gui/tests/equilibriumOrRateBased.test.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The student's task, the page's first line. */
export const EQ_RB_TASK = "I have to design or rate a column: is an equilibrium-stage "
  + "model with one efficiency enough, or do I need a rate-based model, and how wrong "
  + "can the simple one be?";

/** The ten-minute lead: the question, the one idea, one worked number.  The
 *  number is the page's own demonstration 1 (column11_murphree, native runs
 *  recorded in docs/design/equilibrium-or-rate-based.md section 3). */
export const EQ_RB_LEAD: { question: string; idea: string; number: string } = {
  question: "A column designed with equilibrium stages says it will meet the "
    + "specification.  Why can that answer be wrong, and how wrong?",
  idea: "A real tray does not quite bring its vapour to equilibrium with its liquid.  "
    + "The usual repair is one number per tray, the Murphree efficiency E (the "
    + "fraction of the way from the entering vapour to equilibrium that the vapour "
    + "travels on the tray; E = 1 is a perfect stage).  The answer is then only as good "
    + "as that number, and it fails in two ways: when E is uncertain and the "
    + "specification is a trace, because the shortfall compounds over every tray; and "
    + "when the components of a mixture need different values of E, which no single "
    + "number can hold.  The other repair is a rate-based model, which computes the "
    + "rate at which each component crosses the interface instead of declaring E.",
  number: "One benzene and toluene column, designed with E = 0.7 while the real trays "
    + "give 0.6.  On the column as the tutorial ships it the toluene in the "
    + "distillate goes from 8.2 % to 9.9 %, a factor of 1.20.  On the same column made "
    + "taller, with more reflux, so that it makes a trace specification, it goes from "
    + "163 ppm (parts per million) to 687 ppm, a factor of 4.21: the same 0.1 of efficiency, four times the "
    + "impurity.",
};

/** The opening: the situation, what being wrong costs each way, the
 *  expectation that breaks; the task follows as the question. */
export const EQ_RB_OPENING = "A distillation column is designed on paper with equilibrium "
  + "stages, and a real tray never quite reaches equilibrium.  The usual repair is to "
  + "multiply the stages by an efficiency; the other is a rate-based, or nonequilibrium, "
  + "model, which computes the rate at which each component crosses the interface "
  + "and so declares no efficiency.  A design that is too "
  + "optimistic leaves the product off specification, and one that is too cautious pays "
  + "for trays that buy nothing.  You would expect a small error in the efficiency to "
  + "give a small error in the product, and for some columns it does not.  This page "
  + "shows on the engine how wrong the equilibrium-stage answer can be, and says where "
  + "the published comparisons found that it was.";

/** What the engine has and has not, stated before anything is run.  The
 *  methods and lines behind it are the Limits entries `engine-scope` and
 *  `engine-lines`. */
export const EQ_RB_ENGINE_SCOPE = "Choupo has the first way and not the second: it "
  + "reads a declared Murphree efficiency (defined in step 1), and its one rate-based "
  + "column is a binary packed bed (two components) at total reflux (all the overhead "
  + "vapour condensed and returned, nothing withdrawn): no trays, no feed, no third "
  + "component.  So everything this page says about rate-based "
  + "models of tray columns, of columns with a feed and of mixtures of three or more "
  + "components comes from the papers it cites.  Which engine methods read the "
  + "efficiency, and at which lines, is under Limits and sources.";

export const EQ_RB_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One number per tray: the Murphree efficiency",
    body: "Both ways start from the equilibrium stage: the vapour and liquid leaving it "
      + "are in equilibrium.  A real tray falls short, and Murphree's vapour efficiency "
      + "E says by how much: how far the vapour travels, on its way up through one tray, "
      + "from what entered the tray towards the vapour that would be in equilibrium with "
      + "the liquid leaving it.  With E = 1 the tray is an equilibrium stage.  The "
      + "definition holds for each component, and nothing in it says that every "
      + "component of a mixture has the same efficiency; the engine applies one number "
      + "to every component and every tray.\n\n"
      + "A rate-based model writes, instead, the rate at which each component crosses "
      + "the interface, from mass-transfer coefficients and an interfacial area, and "
      + "the efficiency becomes something it computes rather than something you "
      + "declare.  Before comparing the two, we need to see how much the declared "
      + "number matters.",
    formula: String.raw`\begin{aligned} y_{i,j} &= E_{\mathrm{MV}}\,y^{*}_{i,j} + \left(1 - E_{\mathrm{MV}}\right) y_{i,j+1} \\ y^{*}_{i,j} &= K_{i,j}\,x_{i,j} \end{aligned}`,
    where: [
      { sym: "y_{i,j}", means: "mole fraction of component i in the vapour leaving tray j" },
      { sym: "E_{\\mathrm{MV}}", means: "the Murphree vapour efficiency, one number per tray in the engine" },
      { sym: "y^{*}_{i,j}", means: "the vapour that would be in equilibrium with the liquid leaving tray j" },
      { sym: "y_{i,j+1}", means: "mole fraction of i in the vapour entering tray j from the tray below" },
      { sym: "K_{i,j}", means: "the equilibrium ratio y/x of component i at tray j" },
      { sym: "x_{i,j}", means: "mole fraction of i in the liquid leaving tray j" },
    ],
    note: "The reboiler and a partial condenser are the exceptions: the relation is "
      + "not applied to them.",
  },
  {
    n: 2,
    title: "Demonstration 1: the efficiency you assume decides a trace specification",
    body: "Take one benzene and toluene column and run it at seven efficiencies, twice: "
      + "once as the tutorial ships it, which leaves 5 to 15 % of toluene in the "
      + "distillate (the overhead product), and once taller and at higher reflux (more "
      + "of the condensed overhead returned to the column), which leaves parts per "
      + "million (ppm, a mole fraction of 10^-6): a trace specification, an impurity "
      + "limit that small.  The equations are the same in both.  What changes is how many trays "
      + "the efficiency acts on: each tray removes a fraction of what is left, so a "
      + "small loss of efficiency per tray compounds over the whole column, and on a "
      + "trace specification it is the exponent that moves.\n\n"
      + "The overall efficiency relates the equilibrium stages a separation needs to the "
      + "real trays that deliver it.  The engine's tray sweep shows that, for this column, "
      + "the trays a 10 ppm specification needs rise roughly in proportion to one over "
      + "the efficiency, while the impurity at a fixed number of trays moves by decades.  "
      + "So the efficiency decides a trace specification, and it is the uncertain input.",
    formula: String.raw`E_{\mathrm{O}} = \frac{N_{\mathrm{eq}}}{N_{\mathrm{real}}}`,
    where: [
      { sym: "E_{\\mathrm{O}}", means: "the overall column efficiency" },
      { sym: "N_{\\mathrm{eq}}", means: "the equilibrium stages the separation needs" },
      { sym: "N_{\\mathrm{real}}", means: "the real trays that deliver it" },
    ],
    note: "The column is benzene and toluene on the Wang-Henke method, near-ideal and "
      + "binary: the easy case.  The point is not that it fails; it is how fast the "
      + "answer moves with the one number you declared.",
  },
  {
    n: 3,
    title: "Demonstration 2: one tray, three correlations and a measurement",
    body: "If the efficiency matters that much, where does it come from?  The engine "
      + "can compute it for one binary tray at total reflux from the tray's geometry "
      + "and the two phases' properties, by three published correlations of the tray's "
      + "mass-transfer coefficients: AIChE, Chan and Fair, and Syeda and Chuang.  The "
      + "tray is a sieve tray (a plate with holes, the vapour bubbling through the "
      + "liquid on it) with 14 % hole area, in a 1.2 m test column, cyclohexane and "
      + "n-heptane at 34 kPa, whose overall efficiency was measured over its load range.  "
      + "The load is the F-factor F_s, the vapour velocity times the square root of "
      + "its density (the formula below).\n\n"
      + "Two things show at once.  The "
      + "measured efficiency stays between 63 and 74 % from an F-factor of 1 to 2, "
      + "and falls only as the tray approaches flood (the load at which the liquid can "
      + "no longer flow down): for one binary tray, in "
      + "its normal range, one number is a fair summary.  And the three correlations, "
      + "on the same tray, disagree with each other by more than the measurement "
      + "varies.  The "
      + "efficiency of a binary tray is a fair single number, but its value is "
      + "uncertain; mixtures of three or more components are taken up in step 4.",
    formula: String.raw`F_s = u_V\,\sqrt{\rho_V}`,
    where: [
      { sym: "F_s", means: "the F-factor, the load of the tray", unit: "(m/s)(kg/m³)^0.5" },
      { sym: "u_V", means: "vapour velocity on the tower's cross-sectional area", unit: "m/s" },
      { sym: "\\rho_V", means: "vapour density", unit: "kg/m³" },
    ],
    note: "For a binary the Murphree efficiencies of the two components are the same "
      + "number, because both the vapour and its equilibrium value sum to one; the "
      + "engine computes the efficiency for a binary only and refuses a third component.",
  },
  {
    n: 4,
    title: "What the engine cannot show, and what a rate-based model found on real columns",
    body: "The engine cannot give two components of one mixture different efficiencies, "
      + "and its one rate-based column is a binary packed bed at total reflux, so the "
      + "cases where one efficiency is not "
      + "enough are taken from published work.  Each card below says what was "
      + "compared, what the equilibrium-stage model got wrong, and the source; which "
      + "papers were opened for this page is stated under Limits and sources.",
  },
  {
    n: 5,
    title: "The decision",
    body: "The demonstrations and the cards answer the opening question, and the table "
      + "puts what survived in one place.  Every row names where it comes "
      + "from: a demonstration on this page, or a paper you can open.  An azeotrope, "
      + "used in some rows, is a mixture that boils without changing composition.  "
      + "Rows that could not be traced to either were left out, and the design note "
      + "lists them.  The last step goes beyond the question, from trays to packed "
      + "beds.",
  },
  {
    n: 6,
    title: "Where HETP fails: it is not a property of the packing alone",
    body: "A packed bed is not divided into trays, so it is often sized with one number, the height "
      + "equivalent to a theoretical plate (HETP), and a catalogue lists it as if it "
      + "belonged to the packing.  It does not.  For a binary with a straight equilibrium "
      + "line and a straight operating line the relation below holds (Seader, Henley and "
      + "Roper 2016): the HETP is the height of an overall gas-phase transfer unit, "
      + "H_OG, which the packing and the flows set, multiplied by a factor that depends "
      + "only on lambda, the slope of the equilibrium line times the vapour flow over "
      + "the liquid flow.  The factor is 1 at lambda = 1 and moves away from it on "
      + "either side, so the same packing at the same H_OG has a different HETP in a "
      + "section where the flows differ, or for a mixture whose equilibrium line is "
      + "steeper.\n\n"
      + "Lambda is also not constant along a bed: the slope m of the equilibrium line "
      + "changes with composition and temperature, so one HETP for the whole bed is an "
      + "average that hides where the bed works.  The engine's rate-based bed shows it "
      + "below, segment by segment; the local "
      + "HETP of the second panel is the page's construction, not a number the engine "
      + "prints.\n\n"
      + "In a mixture of more than two components each component has its own slope and "
      + "its own H_OG, so the relation read one component at a time gives each its own "
      + "HETP: HETP_i = H_OG,i ln(lambda_i)/(lambda_i-1) with lambda_i = m_i V / L.  "
      + "The page assumes this and does not run it, since the engine's rate-based "
      + "column is binary.  The efficiencies that Taylor, Wilkinson and Kooijman "
      + "computed for the stripper's components, above, differ in the same way.",
    formula: String.raw`\begin{aligned} \mathrm{HETP} &= H_{OG}\,\frac{\ln\lambda}{\lambda - 1}, \qquad \lambda = \frac{m\,V}{L} \\ H_{OG} &= H_G + \lambda\,H_L \end{aligned}`,
    where: [
      { sym: "\\mathrm{HETP}", means: "height equivalent to a theoretical plate (the engine's relation is listed under Limits and sources)", unit: "m" },
      { sym: "H_{OG}", means: "height of an overall gas-phase transfer unit; the rate-based bed publishes it per segment", unit: "m" },
      { sym: "H_G, H_L", means: "heights of a gas-film and of a liquid-film transfer unit", unit: "m" },
      { sym: "\\lambda", means: "m V / L, the slope of the equilibrium line times the vapour flow over the liquid flow" },
      { sym: "m", means: "local slope dy/dx of the equilibrium curve, per segment" },
      { sym: "V, L", means: "vapour and liquid molar flows in a segment", unit: "kmol/s" },
    ],
    note: "The relation needs straight lines.  The engine's own HETP is the bed "
      + "height over the Fenske stages.",
  },
];

/** A finding from a paper, drawn in a block marked as taken from a reference. */
export interface ReferenceFinding {
  /** Which entry of lessonReferences.json it rests on (its first author). */
  source: string;
  setting: string;
  found: string;
  /** At most one sentence quoted; null when the card paraphrases only. */
  quote: string | null;
}
export const REFERENCE_FINDINGS: readonly ReferenceFinding[] = [
  {
    source: "Taylor, Wilkinson and Kooijman (2010)",
    setting: "Two commercial H2S stripping columns with 20 real trays, 60 or more "
      + "components, modelled before with 10 equilibrium stages and one stage "
      + "efficiency of 50 % for every component.",
    found: "With equal efficiencies the equilibrium-stage model put 0.08 ppm of H2S in "
      + "the bottoms of one column where the plant measured 15 ppm; the rate-based "
      + "model gave 5 ppm with the trays modelled as valve trays and the AIChE "
      + "coefficients, and 12 ppm with sieve trays and the Chan and Fair coefficients.  The "
      + "component efficiencies it computed differed widely between components and "
      + "along the column: water's went from about 12 % near the top of the first "
      + "stripper to nearly 60 % near the bottom, while H2S's stayed just under 20 %; "
      + "in the second column some Murphree efficiencies lay outside zero to one.  "
      + "Changing only the thermodynamic model moved the predicted H2S by several "
      + "orders of magnitude.",
    quote: "for columns such as the two H2S stripping columns described in this "
      + "exercise the proper course of action is to use a rate-based model.",
  },
  {
    source: "Springer, van der Molen and Krishna (2002)",
    setting: "Water, ethanol, methanol and acetone at total reflux in a laboratory "
      + "bubble-cap column, started near the surface (the distillation boundary) that "
      + "divides the composition space into two regions that ordinary distillation "
      + "cannot cross between.",
    found: "The measured composition trajectories crossed the distillation boundary.  "
      + "A nonequilibrium model with Maxwell-Stefan diffusion (each component's "
      + "diffusion driven by the gradients of all the others) followed the experiments; "
      + "the equilibrium-stage model failed even qualitatively, because the components' "
      + "Murphree efficiencies differ.",
    quote: null,
  },
  {
    source: "Pelkonen, Górak, Ohligschläger and Kaesemann (2001)",
    setting: "Acetone, methanol, 2-propanol and water at total reflux and atmospheric "
      + "pressure on 3 m of structured packing in a 100 mm column, with the composition "
      + "at the distributor 2 m up held fixed.  Read by the project's coordinating "
      + "session, not opened for this page.",
    found: "The models led to different reboiler products: the nonequilibrium-stage "
      + "model agreed with the experiment, in which the reboiler filled with water, "
      + "while the equilibrium-stage model and a model with equal diffusivities "
      + "predicted that it filled with 2-propanol.  The paper attributes the difference "
      + "to diffusional interactions near a distillation boundary, the one set by the "
      + "2-propanol and water azeotrope.",
    quote: null,
  },
  {
    source: "Thiele, Faber, Repke, Thielert and Wozny (2006)",
    setting: "Reactive absorption of H2S, CO2 and NH3 into a dilute potash solution in "
      + "a packed pilot column, sour gas treatment.",
    found: "The equilibrium model failed to predict the selective removal of H2S and "
      + "over-predicted the absorption of CO2, against both the pilot measurements and "
      + "a rate-based model with the reactions in the liquid film.  The paper adds "
      + "that models without the reactions, equilibrium or nonequilibrium, fail to "
      + "predict the concentrations: the reactions' own rate in the liquid film matters as "
      + "much as the mass transfer.",
    quote: null,
  },
  {
    source: "Jakobsson, Aittamaa, Keskinen and Ilme (2002)",
    setting: "An industrial dehexaniser of 3.7 m diameter with 40 valve trays, its "
      + "measurements reconciled and compared with an efficiency model.",
    found: "In multicomponent mixtures efficiencies have been measured to vary from "
      + "plate to plate and from component to component on the same plate.  Both an "
      + "efficiency-based and a rate-based model are only as good as their mass-transfer "
      + "correlations, which have often been developed from binary data on small "
      + "columns.",
    quote: null,
  },
];

/** One row of the decision aid.  `origin` names the demonstration or the paper. */
export interface DecisionRow {
  situation: string;
  use: string;
  why: string;
  origin: string;
}
export const DECISION_ROWS: readonly DecisionRow[] = [
  {
    situation: "A binary or near-ideal mixture, a per-cent specification, the trays "
      + "between weeping and flood.",
    use: "Equilibrium stages with one efficiency.",
    why: "A binary has one Murphree efficiency.  The measured efficiency of one tray "
      + "stayed between 63 and 74 % over its normal load range, and a 0.1 error in the "
      + "efficiency moved a per-cent impurity by about a fifth.",
    origin: "Demonstrations 1 (bulk) and 2 on this page",
  },
  {
    situation: "A trace specification, in ppm, reached over many trays.",
    use: "Equilibrium stages only if the efficiency is known to a few points; "
      + "otherwise carry a margin in trays and check how the impurity moves with it.",
    why: "At a fixed number of trays the impurity moved by about a factor of four for "
      + "0.1 of efficiency, and the real trays a 10 ppm specification needs went from 27 to "
      + "63 between efficiencies of 1.0 and 0.4.  On a real stripper, one assumed "
      + "efficiency for all components put the bottoms impurity two orders of "
      + "magnitude below the plant.",
    origin: "Demonstration 1 (trace) on this page; Taylor, Wilkinson and Kooijman (2010)",
  },
  {
    situation: "A multicomponent mixture whose components transfer at very different "
      + "rates: light gases with heavy hydrocarbons, a solute stripped with steam.",
    use: "A rate-based model, or at least efficiencies that differ by component and "
      + "along the column.",
    why: "With three or more components the component efficiencies are almost always "
      + "unequal, and can exceed one or fall below zero: species transfer at different "
      + "rates, and the efficiencies are set equal only for lack of anything better.  "
      + "Computed component efficiencies differed widely: on one stripper, water's "
      + "went from about 12 % to nearly 60 % along the column while H2S's stayed near "
      + "20 %; one number cannot hold that.",
    origin: "Taylor, Wilkinson and Kooijman (2010); Jakobsson et al. (2002); "
      + "Krishnamurthy and Taylor (1985), read by the project's coordinating session; Taylor and Krishna (2000), read by the project's coordinating session",
  },
  {
    situation: "Azeotropic distillation of three or more components near a distillation "
      + "boundary.",
    use: "A rate-based model with multicomponent diffusion.",
    why: "There the equilibrium-stage model predicted the wrong product, not a wrong "
      + "percentage: on a packed column it filled the reboiler with 2-propanol where "
      + "the experiment filled it with water, and in a tray column the measured "
      + "trajectories crossed a boundary an equilibrium-stage model cannot cross.  The "
      + "nonequilibrium model followed the experiments in both.",
    origin: "Springer, van der Molen and Krishna (2002); Pelkonen et al. (2001)",
  },
  {
    situation: "Reactive absorption or desorption, such as sour gas treatment.",
    use: "A rate-based model with the reactions in it.",
    why: "The equilibrium model got the selectivity of H2S over CO2 wrong against pilot "
      + "measurements; a nonequilibrium model without the reactions failed too.",
    origin: "Thiele et al. (2006)",
  },
  {
    situation: "A reactive column: reaction and separation in the same column.",
    use: "Equilibrium stages for preliminary design; a rate-based model for final design "
      + "and control, and for the column's dynamics.",
    why: "A review of reactive distillation reports that nonequilibrium studies have shown "
      + "where equilibrium models fall short for final design and control, and its "
      + "authors hold the nonequilibrium model essential for describing the dynamics.",
    origin: "Taylor and Krishna (2000), read by the project's coordinating session",
  },
  {
    situation: "Any column, before the choice between the two.",
    use: "Check the vapour-liquid equilibrium model first.",
    why: "A rate-based model inherits it: on the H2S stripper, changing the "
      + "thermodynamic model alone moved the prediction by orders of magnitude.",
    origin: "Taylor, Wilkinson and Kooijman (2010)",
  },
];

/** What each choice costs, each sentence with its origin. */
export const EQ_RB_COSTS: readonly { text: string; origin: string }[] = [
  {
    text: "An equilibrium-stage model needs one efficiency, and that number is the "
      + "uncertain part: three correlations disagree on one tray by more than the "
      + "measurement varies.",
    origin: "Demonstration 2 on this page",
  },
  {
    text: "A rate-based model needs mass-transfer coefficients and an interfacial area "
      + "for the trays or packing, from correlations often developed on binary data in "
      + "small columns; on one column the rate-based model gave 5 ppm with valve trays "
      + "and the AIChE coefficients and 12 ppm with sieve trays and the Chan and Fair "
      + "coefficients.",
    origin: "Jakobsson et al. (2002); Taylor, Wilkinson and Kooijman (2010)",
  },
  {
    text: "What a rate-based model needs is the scarce part: design data for the trays or "
      + "packing, from which the transfer coefficients, areas and hold-ups come; "
      + "hydrodynamic and mass-transfer parameters; and physical properties such as "
      + "diffusion coefficients, viscosity and surface tension.  For reactive columns the "
      + "authors report the hydrodynamic and mass-transfer parameters to be badly lacking.",
    origin: "Taylor and Krishna (2000), read by the project's coordinating session",
  },
  {
    text: "On a tray, the flow pattern assumed for the liquid alone raises the overall "
      + "transfer rate by up to about 20 %, plug flow against fully mixed.",
    origin: "Taylor and Kooijman (2014), read by the project's coordinating session",
  },
  {
    text: "In one study of a reactive tray column, as a review reports it, an "
      + "equilibrium model with an efficiency agreed closely with the rate-based model "
      + "only when the tray efficiency could be predicted correctly.",
    origin: "Taylor and Krishna (2000), read by the project's coordinating session",
  },
  {
    text: "The size of the problem, as one paper counts it for its own formulation: a "
      + "ten-stage column with three components is 70 equations on equilibrium stages "
      + "against 160 on nonequilibrium stages, and fifty stages with five components "
      + "are 550 against no fewer than 1 300; per stage, 2c + 1 variables against "
      + "5c + 1, for c components.  The authors call the difference considerable, but "
      + "a minor drawback once the sparse equations are solved as such.",
    origin: "Krishnamurthy and Taylor (1985), read by the project's coordinating session",
  },
  {
    text: "On the two strippers, with 60 or more components, the authors found no "
      + "significant penalty in calculation speed, convergence or the availability of "
      + "properties, though a plug-flow tray model took three to five times longer "
      + "than a mixed one (about 50 s a run for the mixed one, on a 2010 laptop).",
    origin: "Taylor, Wilkinson and Kooijman (2010)",
  },
];

export const EQ_RB_LIMITS: readonly LessonLimit[] = [
  {
    id: "engine-scope",
    title: "How the engine's two column methods treat the efficiency.",
    body: "Its Wang-Henke column method (stage by stage, with constant molar overflow: "
      + "the molar flows do not change from tray to tray) reads a declared Murphree "
      + "efficiency and folds it into an effective K-value (K = y/x at equilibrium).  "
      + "Its simultaneous MESH method (the material, equilibrium, summation and heat "
      + "equations of every stage solved together) refuses an efficiency rather than "
      + "solve ideal stages in its place.  A binary column at total reflux can compute "
      + "its tray efficiency from the tray's geometry; a third component stops the run "
      + "with an error.",
  },
  {
    id: "engine-lines",
    title: "Where the engine is read, line by line.",
    body: "The Wang-Henke column reads the declared Murphree efficiency at "
      + "DistillationColumn.cpp:1827 and folds it into an effective K-value at "
      + "DistillationColumn.cpp:1959; the simultaneous MESH method stops with an error on one at "
      + "DistillationColumn.cpp:2670; the tray efficiency from geometry is "
      + "implemented for a binary only, at DistillationColumn.cpp:5679.  The "
      + "engine's HETP relation is at PackingDelft.cpp:131.  The rate-based bed "
      + "publishes the molar flows V and L at RateBasedSegment.cpp:955 and "
      + "RateBasedSegment.cpp:956, H_OG at RateBasedSegment.cpp:957, H_G and H_L at "
      + "RateBasedSegment.cpp:958 and RateBasedSegment.cpp:959, and the slope m at "
      + "RateBasedSegment.cpp:960.",
  },
  {
    id: "papers-opened",
    title: "Which papers were opened for this page.",
    body: "Four were opened and read for this page: Taylor, Wilkinson and Kooijman "
      + "(2010), Springer, van der Molen and Krishna (2002), Thiele and co-workers "
      + "(2006), and Jakobsson and co-workers (2002).  Four were read by the project's "
      + "coordinating session and not opened for this page: Pelkonen and co-workers "
      + "(2001), Krishnamurthy and Taylor (1985), Taylor and Krishna (2000), and "
      + "Taylor and Kooijman (2014); every place the page uses one of them marks it.  "
      + "The efficiency figures taken from Taylor, Wilkinson and Kooijman were "
      + "re-read in the paper's text for this pass; its abstract quotes other ranges "
      + "(heavy components 40 to 60 %, light 20 to 60 %) than its discussion of the predicted profiles does, so "
      + "the page quotes the discussion.",
  },
  {
    id: "hetp-source",
    title: "Where the HETP relation is read.",
    body: "Seader, Henley and Roper (2016), section 7.6: lambda = mV/L (Eq. 7-80), "
      + "H_OG = H_G + lambda H_L (Eq. 7-86) and HETP = H_OG ln(lambda)/(lambda-1) "
      + "(Eq. 7-87), with Example 7.7 (lambda = 0.76, H_OG = 1.52 ft, HETP = 1.74 ft).",
  },
  {
    id: "no-rate-based",
    title: "One narrow rate-based model in the engine.",
    body: "The engine's rate-based column is a binary packed bed at total reflux.  "
      + "Everything this page says a rate-based model does on trays, with a feed or with "
      + "three or more components is taken from the papers it cites.  The engine cannot "
      + "show two components of one mixture with different efficiencies, nor a reaction "
      + "in the liquid film.",
  },
  {
    id: "easy-column",
    title: "Demonstration 1 is the easy case.",
    body: "Benzene and toluene are near-ideal and binary, and the Wang-Henke column "
      + "assumes constant molar overflow.  The trace column's four numbers (30 stages, "
      + "feed on stage 20, reflux 3, distillate 45 kmol/h) and the 10 ppm target are "
      + "the page's own choices, picked so the effect is plain; no plant is described.  "
      + "The bottom of that column sits slightly above the declared range of toluene's "
      + "vapour-pressure fit, which the engine announces in the run log.",
  },
  {
    id: "measured",
    title: "The measured points were not re-read for this page.",
    body: "Two of the three correlations of demonstration 2 were fitted on data that "
      + "include these very trays.  The seven measured efficiencies are the tree's "
      + "transcription of Yanagi and Sakata (1982): two runs tabulated in the paper "
      + "and five read off one of its figures, by the author of the efficiency models' "
      + "design record.",
  },
  {
    id: "incomplete",
    title: "The list of situations is incomplete.",
    body: "It holds only what could be traced to a source opened for this page.  A "
      + "review often cited for these recommendations, Taylor, Krishna and Kooijman, "
      + "Real-world modeling of distillation (Chem. Eng. Prog., July 2003), could not be "
      + "opened and is not used; reading it is the next step that could add rows.",
  },
  {
    id: "hetp-local",
    title: "The local HETP and the per-component HETP are the page's construction.",
    body: "The relation HETP = H_OG ln(lambda)/(lambda-1) is exact for straight lines; "
      + "the page applies it to each of the bed's 100 segments, where the lines are "
      + "locally straight, and the engine prints no local HETP of its own.  The bed is "
      + "one binary, p-xylene and o-xylene at total reflux, 0.10 bar, whose lambda stays "
      + "within about 0.85 to 1.11, so how far lambda moves in a bed of another "
      + "system is not shown.  The relation for the components of a mixture is the "
      + "binary relation read one component at a time, and no engine run on this page "
      + "checks it.",
  },
  {
    id: "browser",
    title: "Runs in your browser.",
    body: "Every number is the engine compiled to run in the browser, on five tutorial "
      + "cases, with declared numbers changed only where the page says so.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const EQ_RB_QUIZ: readonly QuizQuestion[] = [
  {
    id: "murphree", steps: [1],
    q: "What does Murphree's vapour efficiency measure?",
    options: [
      "The fraction of the feed that is vaporised",
      "How far the vapour travels, through one tray, from its entering composition towards equilibrium with the liquid leaving it",
      "The reflux ratio",
      "The tray spacing",
    ],
    correct: 1,
    feedback: "With E = 1 the tray is an equilibrium stage; a smaller value "
      + "describes how far a real tray falls short of it (step 1).",
  },
  {
    id: "trace-spec", steps: [2],
    q: "Why does a small loss of efficiency per tray matter so much on a trace specification?",
    options: [
      "Each tray removes only a fraction of what is left, so the loss compounds over the whole column and moves the exponent",
      "The efficiency changes the feed",
      "Trace components do not obey equilibrium",
      "Efficiency acts only on the top tray",
    ],
    correct: 0,
    feedback: "The same equations at seven efficiencies move parts per million "
      + "to per cent, because the efficiency acts on every tray (step 2).",
  },
  {
    id: "where-from", steps: [3],
    q: "Where can the efficiency come from, if the answer depends so strongly on it?",
    options: [
      "It must always be guessed",
      "It can be computed from the tray geometry and phase properties by published correlations, which can be compared with a measured overall efficiency",
      "It is always 0.7",
      "It is a property of the solvent only",
    ],
    correct: 1,
    feedback: "For one binary tray at total reflux the engine can compute it "
      + "by three published correlations; the page sets them beside a "
      + "measurement over a load range (step 3).",
  },
  {
    id: "limits-of-one-number", steps: [4],
    q: "What cannot a single-efficiency equilibrium-stage model do?",
    options: [
      "Give a number of trays",
      "Give two components of the same mixture different efficiencies",
      "Use a reflux ratio",
      "Model a binary mixture",
    ],
    correct: 1,
    feedback: "The engine applies one efficiency to every component; cases "
      + "where one number is not enough are taken from published rate-based "
      + "work on real columns (step 4).",
  },
  {
    id: "hetp", steps: [6],
    q: "Is the HETP a property of the packing alone?",
    options: [
      "Yes, catalogues list it for that reason",
      "No: it is the height of a transfer unit, set by the packing and the flows, times a factor that depends on lambda, the slope of the equilibrium line times the vapour over the liquid flow",
      "Yes, for binary systems only",
      "No, it depends only on the reflux",
    ],
    correct: 1,
    feedback: "For straight equilibrium and operating lines the HETP is the "
      + "HTU times a function of lambda alone, so the same packing gives "
      + "different HETP in different services (step 6).",
  },
];
