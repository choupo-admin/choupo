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
  syngasLesson -- the text of the chapter "Synthesis gas: one gas, many
  products" (tool syngas; C109, rewritten as a handbook chapter, C535): the
  opening paragraph, one step per quantity or method, the problems and the
  limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/GibbsReactor.cpp, reactor/gibbsMethod/
  GibbsSolidPhase.cpp, reactor/EquilibriumReactor.cpp and separation/PSA.cpp.
  Citations name the file, never a line: a line moves with every edit of the
  engine.  tests/syngasLesson.test.ts holds each citation to a statement of
  the source it names.  The figure and the worked examples are in
  SyngasTool.tsx; their numbers are the engine's, from runs of in-browser
  copies of bundled tutorials (syngasExercise.ts).

  Every number in the chapter is a run of the engine (held by the test to a
  native run of the files the browser sends), a value a corpus case declares
  (named with its case), or exact stoichiometry.  Industrial practice and
  history are stated without figures and no external source is cited, because
  none was needed for a claim made here.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const SYNGAS_OPENING = "Synthesis gas is a mixture of carbon monoxide and hydrogen, usually with carbon dioxide, "
  + "steam and unconverted methane, from which methanol, Fischer-Tropsch hydrocarbons, aldehydes and ammonia are "
  + "made.  What a given gas is suited to is fixed by two numbers, the hydrogen-to-carbon-monoxide ratio r and the "
  + "stoichiometric module M, both computed from the molar flows of the gas.  The gas is made by steam reforming, "
  + "partial oxidation, autothermal reforming or the reforming of methane with carbon dioxide, and the engine "
  + "evaluates each as an equilibrium of the species allowed at the reactor's temperature and pressure.  Reforming "
  + "is favoured by high temperature and low pressure; carbon deposits when the steam-to-carbon ratio is low; the "
  + "water-gas shift sets r but leaves M unchanged; the atoms of the feed fix M.  The figure is the engine's "
  + "equilibrium steam reformer at a temperature, a pressure and a steam-to-carbon ratio, with the flows, r, M and "
  + "the duty it publishes.";

export const SYNGAS_STEPS: readonly LessonStep[] = [
  // ---- composition ----------------------------------------------------------------
  {
    n: 1,
    title: "Composition of a synthesis gas: ratio and module",
    body: "Synthesis gas is the form in which carbon, hydrogen and oxygen are delivered to a catalyst that "
      + "reassembles them: methanol, the hydrocarbon chains of Fischer-Tropsch fuels and waxes, aldehydes by "
      + "hydroformylation (the oxo process) and, once the carbon monoxide has been converted and removed, the "
      + "hydrogen of ammonia and of refinery hydrotreating.  Two numbers carry most of the gas's suitability for "
      + "these uses: the molar ratio r of hydrogen to carbon monoxide, and the stoichiometric module M, which "
      + "counts the carbon dioxide as well because a methanol synthesis consumes it.  Both are evaluated from the "
      + "outlet flows the engine publishes, as the overall molar flow times the mole fractions.  In the tables "
      + "of this chapter r is the column H₂/CO and M the column module.",
    formula: String.raw`r = \frac{n_{\ce{H2}}}{n_{\ce{CO}}}, \qquad M = \frac{n_{\ce{H2}} - n_{\ce{CO2}}}{n_{\ce{CO}} + n_{\ce{CO2}}}`,
    where: [
      { sym: "r", means: "the H2/CO ratio of the gas", unit: "mol/mol" },
      { sym: "n_{\\ce{H2}}", means: "the molar flow of hydrogen in the gas",
        unit: "kmol/h" },
      { sym: "n_{\\ce{CO}}", means: "the molar flow of carbon monoxide",
        unit: "kmol/h" },
      { sym: "M", means: "the stoichiometric module (also written SN): the "
        + "hydrogen left after CO2 has taken its share, per carbon oxide",
        unit: "mol/mol" },
      { sym: "n_{\\ce{CO2}}", means: "the molar flow of carbon dioxide",
        unit: "kmol/h" },
    ],
    note: "Both numbers are arithmetic on the outlet stream the engine publishes (its overall molar flow and "
      + "mole fractions); neither is a quantity of the engine itself.",
  },
  {
    n: 2,
    title: "Routes to synthesis gas",
    body: "Syngas is made by taking a carbon source apart with steam, oxygen or CO2.  Steam reforming passes "
      + "methane and steam over a nickel catalyst in tubes heated by a furnace; it is strongly endothermic, and "
      + "the heat is supplied through the tube walls.  Partial oxidation burns methane with too little oxygen "
      + "for CO2 and water, so the reaction stops at CO and hydrogen and supplies its own heat.  Autothermal "
      + "reforming combines both in one vessel: part of the methane burns and the heat released drives the "
      + "reforming of the rest with the steam added beside the oxygen, so no heat crosses a wall.  Gasification "
      + "applies the same chemistry to a solid, coal, petroleum coke or biomass, with steam and oxygen at high "
      + "temperature.  Methane can also be reformed with CO2 in place of steam, which uses a waste gas as a "
      + "reactant.  Each equation is balanced in C, H and O.",
    formula: String.raw`\begin{aligned}
&\ce{CH4 + H2O <=> CO + 3 H2} &&\text{steam reforming}\\
&\ce{CH4 + 1/2 O2 -> CO + 2 H2} &&\text{partial oxidation}\\
&\ce{CH4 + 2 O2 -> CO2 + 2 H2O} &&\text{the combustion inside an autothermal reformer}\\
&\ce{CH4 + CO2 <=> 2 CO + 2 H2} &&\text{CO2 (dry) reforming}\\
&\ce{C + H2O -> CO + H2},\quad \ce{C + 1/2 O2 -> CO} &&\text{gasification of a solid carbon}
\end{aligned}`,
    note: "The engine runs the first four and does not run the fifth: a coal or biomass feed is a solid, and "
      + "the equilibrium reactor stops the run by name when a pure solid is in its feed "
      + "(EquilibriumReactor.cpp, solve).  Gasification is described here and not run.",
  },
  {
    n: 3,
    title: "Equilibrium reformer and its duty",
    body: "The Gibbs reactor is given a temperature, a pressure, the elements and the list of species allowed "
      + "to exist, and returns the composition of lowest {@gibbs-energy|Gibbs energy} that conserves the atoms of the feed; "
      + "no reaction list and no rate enter.  This is the model of a reformer whose catalyst brings the gas "
      + "close to equilibrium at the tube exit; the departure of a real outlet from equilibrium is the temperature "
      + "approach of the chapter on the Gibbs reactor, and the minimisation itself is the subject of the "
      + "chapter on element potentials.  The duty \\(\\dot Q\\) the reactor publishes is the enthalpy flow of the outlet "
      + "minus that of the feed, both on the elements datum, so a positive \\(\\dot Q\\) is heat supplied to the gas.  The "
      + "steam-to-carbon ratio S/C of the feed is the molar flow of steam per mole of methane.",
    formula: String.raw`\dot Q = \dot H_\mathrm{out}(T) - \dot H_\mathrm{in}(T_\mathrm{feed}), \qquad \mathrm{S/C} = \frac{n_{\ce{H2O}}}{n_{\ce{CH4}}}`,
    where: [
      { sym: "\\dot Q", means: "the reactor duty: positive is heat supplied to the "
        + "gas, negative is heat removed", unit: "kW" },
      { sym: "\\dot H_\\mathrm{out}", means: "the enthalpy flow of the outlet at the "
        + "reactor temperature, elements datum", unit: "kW" },
      { sym: "T", means: "the reactor temperature", unit: "K" },
      { sym: "\\dot H_\\mathrm{in}", means: "the enthalpy flow of the feed at its own "
        + "temperature, the same datum", unit: "kW" },
      { sym: "T_\\mathrm{feed}", means: "the feed temperature", unit: "K" },
      { sym: "\\mathrm{S/C}", means: "the steam-to-carbon ratio: moles of steam "
        + "fed per mole of methane carbon", unit: "mol/mol" },
      { sym: "n_{\\ce{H2O}}", means: "the molar flow of steam in the feed",
        unit: "kmol/h" },
      { sym: "n_{\\ce{CH4}}", means: "the molar flow of methane in the feed",
        unit: "kmol/h" },
    ],
    note: "The elements and the allowed species are read from the unit's operation block, the pressure from the "
      + "same block, and the duty is the enthalpy of the outlet less that of the feed (GibbsReactor.cpp, solve).",
    leadsTo: {
      tool: "approach-to-equilibrium",
      toolLabel: "Gibbs reactor and approach to equilibrium",
      stepTitle: "Direction of the approach",
      body: "A real reformer outlet stops short of the equilibrium computed here; the approach temperature, "
        + "its sign for an endothermic reaction, and the reason the engine assigns it are treated in that chapter.",
    },
  },
  {
    n: 4,
    title: "Adiabatic routes: partial oxidation and autothermal reforming",
    body: "Partial oxidation and autothermal reforming are run adiabatic: no heat crosses the wall, so the "
      + "engine is given no temperature and finds it, as the outlet temperature at which the enthalpy of the "
      + "equilibrium gas equals the enthalpy of the feed.  That temperature governs these routes.  With too "
      + "little oxygen the gas cools before the methane is converted; added steam cools it further while "
      + "raising the hydrogen; added oxygen heats it and burns some product.  The ratio each route gives "
      + "follows its stoichiometry only approximately: steam reforming makes three hydrogen per CO, partial "
      + "oxidation two and CO2 reforming one, and the equilibrium gas departs from those values because the "
      + "water-gas shift runs inside the reformer as well, so that the steam reformer at S/C 3 reads 5.74.  "
      + "Example 1 runs the three routes on the same methane.",
    formula: String.raw`\dot H_\mathrm{out}(T_\mathrm{ad}) = \dot H_\mathrm{in}(T_\mathrm{feed})`,
    where: [
      { sym: "T_\\mathrm{ad}", means: "the adiabatic outlet temperature, which "
        + "the engine solves for", unit: "K" },
    ],
    note: "The adiabatic mode word and its {@residual|residual}, the enthalpy out less the enthalpy in, driven to zero by a "
      + "{@newton-method|Newton iteration} on T, are in GibbsReactor.cpp (solve).  An adiabatic reactor publishes no duty, so "
      + "the Q column is blank for it.",
  },

  // ---- hot and low pressure ----------------------------------------------------------
  {
    n: 5,
    title: "Equilibrium of steam reforming: effect of temperature and pressure",
    body: "Two signs read from the reforming reaction fix its conditions.  The reaction absorbs heat, so by "
      + "{@vant-hoff-equation|van 't Hoff} its {@equilibrium-constant|equilibrium constant} grows with temperature and a hotter reactor converts more "
      + "methane.  It turns two moles of gas into four, so pressure works against it: at a fixed constant, "
      + "raising the pressure P multiplies the pressure factor by P squared, and the mole fractions of the "
      + "products must fall to keep the equality.  Both statements read from the equilibrium condition in mole "
      + "fractions, derived below.  The Gibbs reactor does not write this equation: it minimises the Gibbs "
      + "energy, and at the minimum every reaction among the declared species satisfies it.  Example 2 gives "
      + "the methane conversion at 5 and 25 bar and at 25 bar and 1200 K.",
    derivation: [
      { step: "Equilibrium of an ideal-gas reaction: the product of the "
        + "{@partial-pressure|partial pressures}, each over the standard pressure and raised to "
        + "its {@stoichiometric-coefficient|stoichiometric coefficient}, equals the equilibrium constant.",
        eq: String.raw`K(T) = \prod_i \left(\frac{y_i P}{P^\circ}\right)^{\nu_i}` },
      { step: "For steam reforming the coefficients are -1, -1, +1, +3, so the "
        + "pressure appears to the power of the mole change, 1 + 3 - 1 - 1 = 2.",
        eq: String.raw`K(T) = \frac{y_{\ce{CO}}\, y_{\ce{H2}}^{3}}{y_{\ce{CH4}}\, y_{\ce{H2O}}}\left(\frac{P}{P^\circ}\right)^{2}` },
      { step: "Van 't Hoff: the constant moves with temperature as the "
        + "reaction enthalpy over RT squared.  Reforming absorbs heat, so the "
        + "slope is positive.",
        eq: String.raw`\frac{\mathrm{d}\ln K}{\mathrm{d}T} = \frac{\Delta_r H^\circ}{R\,T^2} > 0` },
    ],
    where: [
      { sym: "K", means: "the equilibrium constant of the reaction, a function "
        + "of temperature only" },
      { sym: "y_i", means: "the mole fraction of species i in the gas" },
      { sym: "P", means: "the total pressure", unit: "bar" },
      { sym: "P^\\circ", means: "the standard pressure", unit: "1 bar" },
      { sym: "\\nu_i", means: "the stoichiometric coefficient of species i, "
        + "negative for a reactant" },
      { sym: "y_{\\ce{CO}}", means: "the mole fraction of CO (and likewise for "
        + "the other species named in the subscripts)" },
      { sym: "y_{\\ce{H2}}", means: "the mole fraction of hydrogen" },
      { sym: "y_{\\ce{CH4}}", means: "the mole fraction of methane" },
      { sym: "y_{\\ce{H2O}}", means: "the mole fraction of steam" },
      { sym: "\\Delta_r H^\\circ", means: "the standard enthalpy of "
        + "reaction", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
    ],
    note: "The equilibrium reactor writes this condition literally, in logarithms, with the pressure term "
      + "ln P/P0 (EquilibriumReactor.cpp, the residual of each reaction); the Gibbs reactor reaches the same "
      + "composition by minimisation, as the chapter on element potentials shows.",
  },
  {
    n: 6,
    title: "Reformer pressure in practice",
    body: "If equilibrium were the only consideration a reformer would run at atmospheric pressure.  Industrial "
      + "steam reformers run well above it, for a reason downstream.  Every user of syngas wants it under "
      + "pressure (in this corpus the methanol route screen feeds its synthesis gas at 50 bar and the ammonia "
      + "route screen feeds its synthesis at 150 bar), and the reforming reaction doubles the number of moles.  "
      + "Compression work grows with the moles compressed, so compressing the methane before the reformer is "
      + "cheaper than compressing four moles of syngas after it, the steam being raised from water already "
      + "pumped as a liquid.  The cost is the methane slip of Example 2, recovered by a higher temperature, more "
      + "steam and, in ammonia plants, a secondary reformer that burns part of the gas with air.  The choice "
      + "is an engineering trade-off, not an equilibrium result; the engine computes no compression work in "
      + "this chapter.",
    formula: String.raw`W_\mathrm{isothermal} = n\,R\,T \ln\frac{P_2}{P_1}`,
    where: [
      { sym: "W_\\mathrm{isothermal}", means: "the least work to compress an "
        + "ideal gas from P1 to P2 at constant temperature", unit: "J" },
      { sym: "n", means: "the moles compressed", unit: "mol" },
      { sym: "P_2", means: "the delivery pressure", unit: "bar" },
      { sym: "P_1", means: "the suction pressure", unit: "bar" },
    ],
    note: "The two declared pressures: screen01_methanol_routes, 0/feedSyngas (P 50 bar), and "
      + "ammoniaRoutes01_screening, 0/feedSynthesis150 (P 150 bar).  The isothermal-work formula is the "
      + "ideal-gas lower bound, stated for its proportionality to n; a real compressor requires more.",
  },

  // ---- carbon ------------------------------------------------------------------------
  {
    n: 7,
    title: "Carbon activity and the limit of deposition",
    body: "Steam keeps carbon off the catalyst.  Three reactions can lay down solid carbon, methane cracking, "
      + "the Boudouard reaction and the reduction of CO by hydrogen, and a reformer short of steam is exposed "
      + "to all of them.  Carbon blocks the catalyst, can break the pellets and can block the tubes.  The "
      + "engine decides by one test.  It solves the gas without carbon and evaluates the carbon activity of "
      + "that gas, the ratio of what carbon would cost in the gas to what it costs as graphite.  Above one, "
      + "depositing carbon lowers the Gibbs energy: the solid appears and the gas is equilibrated again with "
      + "it; at or below one no solid forms.  In Example 3 the steam-lean reformer (S/C 0.8) deposits carbon "
      + "and the activity falls below one as the steam ratio rises.  Dry reforming gives the low ratio an "
      + "oxo plant requires and deposits more carbon.",
    formula: String.raw`\begin{aligned}
&\ce{CH4 <=> C + 2 H2},\qquad \ce{2 CO <=> C + CO2},\qquad \ce{CO + H2 <=> C + H2O}\\[4pt]
&\ln a_{\ce{C}} = \sum_k \pi_k A_{k,\ce{C}} - \frac{g_{\ce{C}}(T)}{R\,T}, \qquad a_{\ce{C}} = K_\mathrm{crack}\,\frac{p_{\ce{CH4}}}{p_{\ce{H2}}^{2}}
\end{aligned}`,
    where: [
      { sym: "a_{\\ce{C}}", means: "the activity of carbon in the gas: one at "
        + "equilibrium with graphite, above one when graphite would form" },
      { sym: "\\pi_k", means: "the element potential of element k at the "
        + "carbon-free equilibrium, per RT" },
      { sym: "A_{k,\\ce{C}}", means: "the number of atoms of element k in one "
        + "carbon atom (one for C, zero for H and O)" },
      { sym: "g_{\\ce{C}}", means: "the molar Gibbs energy of pure graphite on "
        + "the elements datum", unit: "J/mol" },
      { sym: "K_\\mathrm{crack}", means: "the equilibrium constant of methane "
        + "cracking at the reactor temperature" },
      { sym: "p_{\\ce{CH4}}", means: "the partial pressure of methane",
        unit: "bar" },
      { sym: "p_{\\ce{H2}}", means: "the partial pressure of hydrogen",
        unit: "bar" },
    ],
    note: "The engine evaluates the first form, from the element potentials of the solid-free answer "
      + "(GibbsSolidPhase.cpp, lnActivity), and the solid appears when its logarithm is positive "
      + "(GibbsSolidPhase.cpp, the appearance test).  The partial-pressure form is the textbook test written "
      + "for the cracking reaction alone, as the case gibbs11_carbon_deposition states in its header; at "
      + "equilibrium the two coincide.  Equilibrium carbon is graphite; the filamentary carbon that grows on a "
      + "nickel catalyst is outside the model.",
  },

  // ---- shift -------------------------------------------------------------------------
  {
    n: 8,
    title: "Water-gas shift equilibrium",
    body: "A syngas with an unsuitable ratio is adjusted, and the shift is the means.  Carbon monoxide and "
      + "steam become CO2 and hydrogen, one more mole of hydrogen for each mole of CO converted.  The shift "
      + "releases heat, so by van 't Hoff its constant falls with temperature and the reaction goes further in "
      + "a colder reactor; the number of moles is unchanged, so pressure drops out of the equilibrium.  In "
      + "Example 4 the gas of the equilibrium reformer is shifted in two stages, a high-temperature one and a "
      + "low-temperature one, and the CO left after each is tabulated.",
    formula: String.raw`\ce{CO + H2O <=> CO2 + H2}, \qquad K_\mathrm{shift}(T) = \frac{y_{\ce{CO2}}\, y_{\ce{H2}}}{y_{\ce{CO}}\, y_{\ce{H2O}}}\left(\frac{P}{P^\circ}\right)^{0}`,
    where: [
      { sym: "K_\\mathrm{shift}", means: "the equilibrium constant of the shift "
        + "at the reactor temperature, published by the engine as Kp_wgs" },
      { sym: "y_{\\ce{CO2}}", means: "the mole fraction of CO2" },
    ],
    note: "The shift reactors are equilibrium reactors given one reaction, reactions ( wgs ), so they cannot "
      + "make methane: the pathways a catalyst allows are the subject of the chapter on declared reactions.  "
      + "The constant is computed from the standard {@reaction-gibbs-energy|Gibbs energy of reaction} at the reactor temperature "
      + "(EquilibriumReactor.cpp, the reaction constant) and the pressure is read from the feed.",
    leadsTo: {
      tool: "declared-pathways",
      toolLabel: "Equilibrium over declared reactions",
      stepTitle: "A declared list as a constrained minimum",
      body: "Given every species, a Gibbs reactor at the low-temperature-shift temperature would turn this "
        + "gas into methane; the shift is the equilibrium over the one reaction its catalyst allows, and that "
        + "distinction is treated in that chapter.",
    },
  },
  {
    n: 9,
    title: "Staging of the shift",
    body: "In Example 4 a single stage at 480 K gives exactly the outlet of the two stages, to the last "
      + "digit.  Equilibrium depends on the final temperature and not on the path, so the two stages serve "
      + "rate and heat, which this model does not compute.  The shift is slow at low temperature, where it "
      + "would go furthest, and fast at high temperature, where it stops early; a robust catalyst does most "
      + "of the work hot and fast and a more active one finishes cold.  The shift also releases heat, so in "
      + "a real adiabatic bed the gas warms as it reacts and the equilibrium retreats, and the gas is cooled "
      + "between the stages.  In the model each stage is held at its temperature, and the heat that holding "
      + "requires is the negative duty it publishes.",
    note: "The equilibrium reactor is isothermal: its temperature defaults to the feed's and is otherwise the "
      + "declared one; its duty is published when the feed enthalpy is known (EquilibriumReactor.cpp, solve).",
  },

  // ---- destinations ---------------------------------------------------------------------
  {
    n: 10,
    title: "Ratio required by each product",
    body: "A synthesis consumes CO, CO2 and hydrogen in fixed proportions, and the gas fed to it should "
      + "match them, because the excess of either accumulates in the recycle loop and is purged.  Methanol is "
      + "made from CO and from CO2, which the module counts, and requires a module of about two.  "
      + "Fischer-Tropsch synthesis grows hydrocarbon chains from CO and requires H2/CO of about two.  "
      + "Hydroformylation adds one CO and one H2 across a double bond and requires a ratio of about one.  "
      + "Ammonia requires no carbon: the CO is shifted to CO2 and hydrogen, the CO2 is removed, the last "
      + "traces of carbon oxides are turned into methane, an inert, and nitrogen is added, from air in a "
      + "secondary reformer or from an air separation unit, to three hydrogen per nitrogen.  Example 5 "
      + "places the gas of each route on a map of the module against the ratio.",
    formula: String.raw`\begin{aligned}
&\ce{CO + 2 H2 -> CH3OH},\quad \ce{CO2 + 3 H2 -> CH3OH + H2O} &&M \approx 2\\
&\ce{$n$ CO + 2$n$ H2 -> (CH2)_{$n$} + $n$ H2O} &&r \approx 2\\
&\ce{C3H6 + CO + H2 -> C3H7CHO} &&r \approx 1\\
&\ce{CO + 3 H2 -> CH4 + H2O},\quad \ce{N2 + 3 H2 -> 2 NH3} &&\text{no carbon; } \ce{N2}:\ce{H2} = 1:3
\end{aligned}`,
    note: "Each equation is balanced in every element.  The targets are stoichiometric, read from the "
      + "equations; a plant runs near them, and the departure is a design choice outside this chapter.",
  },
  {
    n: 11,
    title: "Module and the atoms of the feed",
    body: "The {@element-balance|element balances} of a reformer fed methane, CO2, oxygen, steam and hydrogen give the module "
      + "directly, and the steam cancels.  The shift moves H2/CO and cannot move the module: it adds one "
      + "hydrogen and one CO2 to the numerator and exchanges one CO for one CO2 in the denominator.  Once the "
      + "methane is converted, the module of any of these gases is fixed by what was fed and not by the "
      + "temperature, the pressure or the shift: three for steam reforming whatever its conditions, two for "
      + "partial oxidation at half a mole of oxygen per carbon, less than two for autothermal reforming at the usual oxygen-to-methane ratio above one half.  "
      + "Natural gas, with four hydrogen per carbon, gives a hydrogen-rich gas; coal, with far less hydrogen "
      + "than carbon, gives a gas poor in hydrogen.  A module too high for methanol is corrected by adding "
      + "CO2, and one too low by shifting and removing CO2; removal is the one operation here that moves the "
      + "module.  The module of the steam reformer is 3.000 in every case of the temperature, pressure, "
      + "steam and shift examples.",
    derivation: [
      { step: "Element balances over the reactor, all methane converted, no "
        + "carbon deposited (C, then O, then H):",
        eq: String.raw`\begin{aligned}
a + c &= n_{\ce{CO}} + n_{\ce{CO2}}\\
2c + 2o + w &= n_{\ce{CO}} + 2\,n_{\ce{CO2}} + n_{\ce{H2O}}\\
4a + 2w + 2h &= 2\,n_{\ce{H2O}} + 2\,n_{\ce{H2}}
\end{aligned}` },
      { step: "Elimination of the water between the O and H balances, then the C "
        + "balance:",
        eq: String.raw`n_{\ce{H2}} - n_{\ce{CO2}} = 3a + h - c - 2o` },
      { step: "Division by the carbon oxides: the steam w is absent.",
        eq: String.raw`M = \frac{3a + h - c - 2o}{a + c}` },
    ],
    where: [
      { sym: "a", means: "methane fed", unit: "kmol/h" },
      { sym: "c", means: "CO2 fed", unit: "kmol/h" },
      { sym: "o", means: "oxygen (O2) fed", unit: "kmol/h" },
      { sym: "w", means: "steam fed", unit: "kmol/h" },
      { sym: "h", means: "hydrogen fed", unit: "kmol/h" },
    ],
    note: "This is algebra on the atoms and not a model.  With methane left unconverted the numerator loses "
      + "three times the slip and the denominator once; with carbon deposited the numerator and the denominator "
      + "each lose the carbon once, and \\((3a - s)/(a - s)\\) exceeds three, which is why the coking reformer of Example 3 reads a module above three.",
  },

  // ---- cleaning -----------------------------------------------------------------------------
  {
    n: 12,
    title: "Gas cleaning: sulfur, CO2 and the last impurities",
    body: "Raw syngas is not fed to a synthesis catalyst as it leaves the reformer.  Sulfur is removed from "
      + "the natural gas before the reformer, because it poisons the nickel.  CO2 is removed after the shift by "
      + "absorption, in a solvent that reacts with it (an amine) or one that dissolves more of it under "
      + "pressure (a {@physical-and-chemical-absorption|physical solvent}), regenerated by heating or by letting the pressure down.  Where pure "
      + "hydrogen is required, as in a refinery or a fuel cell, the shifted gas goes to a pressure-swing "
      + "adsorber: beds of adsorbent take up CO2, methane, CO and nitrogen at high pressure and pass hydrogen, "
      + "which hardly adsorbs, as product; each bed is then blown down to a low pressure and releases what it "
      + "held as the tail gas.  At the bed's 313 K the Henry slopes of the host case's zeolite 5A records are "
      + "about 16.2 for CO2, 1.54 for CO, 0.87 for CH4, 0.55 for N2 and 0.045 for H2, in mol/(kg bar), so "
      + "CO2 > CO > CH4 > N2 > H2 in the strength with which they are held, and the adsorber removes CO2 "
      + "first and nitrogen last.  Methane, held more weakly than CO, reaches the product before it, and its larger "
      + "share of the feed (5 % against 4 %) adds to that.  Molar mass does not order the species: methane is lighter "
      + "than nitrogen and is held more strongly.",
    formula: String.raw`\Delta q_i = \eta\,\bigl(q_i(P_\mathrm{high}) - q_i(P_\mathrm{low})\bigr), \qquad S_i = \min(\Delta q_i\, w\, F,\; z_i F)`,
    where: [
      { sym: "\\Delta q_i", means: "the {@working-capacity|working capacity} of the adsorbent for "
        + "species i: what a bed holds at the high pressure and gives up at "
        + "the low", unit: "mol/kg" },
      { sym: "\\eta", means: "the utilisation of the equilibrium capacity (the "
        + "case declares 0.80)" },
      { sym: "q_i", means: "the competitive {@langmuir-isotherm|Langmuir} loading of species i at "
        + "the feed composition", unit: "mol/kg" },
      { sym: "P_\\mathrm{high}", means: "the adsorption pressure", unit: "bar" },
      { sym: "P_\\mathrm{low}", means: "the regeneration (blowdown) pressure",
        unit: "bar" },
      { sym: "S_i", means: "the flow of species i captured to the tail gas",
        unit: "kmol/s" },
      { sym: "w", means: "the declared bed capacity: kilograms of adsorbent "
        + "per mole of feed throughput", unit: "kg/mol" },
      { sym: "F", means: "the feed flow", unit: "kmol/s" },
      { sym: "z_i", means: "the feed mole fraction of species i" },
    ],
    note: "The working capacity and the capture, limited by what the feed brings, are evaluated in PSA.cpp "
      + "(solve).  CO2 removal by a solvent and sulfur removal are described and not run: no case in the "
      + "corpus carries either.",
  },
  {
    n: 13,
    title: "Hydrogen purity, recovery and purge",
    body: "In Example 6 a higher regeneration pressure lowers the {@purity|purity}: a bed blown down to a higher "
      + "pressure gives up less, holds less on the next cycle, and methane and CO enter the product.  The "
      + "purge is a stream drawn from the product, sized as a fraction of the feed, and sent back through the "
      + "bed to sweep it; in this model the {@recovery|recovery} changes with it and the purity does not.  In this "
      + "equilibrium shortcut the purge leaves at the product's own composition, so it can only cost "
      + "hydrogen.  What a purge supplies in a real cycle, a cleaner bed end and therefore a purer product, "
      + "is outside the model.  Purity is the hydrogen share of the product and recovery the fraction of the "
      + "feed hydrogen that leaves in it.",
    formula: String.raw`G = \gamma F, \qquad \text{purity} = \frac{n_{\ce{H2},\mathrm{R}}}{\sum_i n_{i,\mathrm{R}}}, \qquad \text{recovery} = \frac{n_{\ce{H2},\mathrm{R}}}{z_{\ce{H2}} F}`,
    where: [
      { sym: "G", means: "the purge flow", unit: "kmol/s" },
      { sym: "\\gamma", means: "the declared purge ratio" },
      { sym: "n_{\\ce{H2},\\mathrm{R}}", means: "hydrogen in the product "
        + "(raffinate)", unit: "kmol/s" },
      { sym: "n_{i,\\mathrm{R}}", means: "species i in the product", unit: "kmol/s" },
      { sym: "z_{\\ce{H2}}", means: "the hydrogen mole fraction of the feed" },
    ],
    note: "The purge is the declared ratio times the feed flow, it leaves at the product composition, and "
      + "purity and recovery are published as KPIs (PSA.cpp, solve).",
  },

  // ---- the family ------------------------------------------------------------------------------
  {
    n: 14,
    title: "Water gas, producer gas and town gas",
    body: "Syngas is older than the word.  Water gas was made by blowing steam through a bed of white-hot "
      + "coke: carbon and steam give CO and hydrogen, and because the reaction absorbs heat the bed cooled and "
      + "was reheated by blowing air through it, in alternating blows.  Producer gas was made by blowing air "
      + "through coke continuously: CO diluted by the nitrogen of the air, a weak fuel gas for furnaces and "
      + "engines.  Town gas, piped to cities for lighting and cooking before natural gas replaced it, was "
      + "mostly the gas driven out of coal by heating it without air, rich in hydrogen and methane, often "
      + "blended with water gas; its carbon monoxide made it poisonous.  The same chemistry later became the "
      + "feedstock of synthetic fuels made from coal by Fischer-Tropsch synthesis.",
    formula: String.raw`\ce{C + H2O -> CO + H2}\ \text{(water gas)}, \qquad \ce{2 C + O2 + $x$ N2 -> 2 CO + $x$ N2}\ \text{(producer gas)}`,
    where: [
      { sym: "x", means: "the moles of nitrogen that come into the bed with "
        + "each mole of oxygen of the air blown through it" },
    ],
    note: "Historical description; nothing in this section is run.",
  },
  {
    n: 15,
    title: "Reverse water-gas shift: carbon dioxide and electrolytic hydrogen",
    body: "A syngas without fossil carbon is made from hydrogen produced by electrolysis of water with "
      + "renewable electricity and from CO2 captured from a process or the air.  For methanol nothing more is "
      + "needed: one CO2 and three hydrogen have a module of exactly two, and CO2 hydrogenation gives "
      + "methanol directly.  For Fischer-Tropsch fuels the CO2 must first become CO, which is the shift run "
      + "backwards: the reverse water-gas shift absorbs heat and is run hot.  In Example 7 CO2 and hydrogen "
      + "are fed to the equilibrium reactor of the shift section, allowed the shift alone, at 1100 K: the "
      + "module reads 2.000, as the module identity requires, and H2/CO is 2.98.  Less hydrogen per CO2 "
      + "brings H2/CO toward two and, by the same identity, the module below it; a cooler reactor makes less "
      + "CO.  Green ammonia is the simplest case: electrolytic hydrogen and nitrogen from air, with no carbon "
      + "to remove.",
    formula: String.raw`\ce{2 H2O -> 2 H2 + O2}, \qquad \ce{CO2 + H2 <=> CO + H2O}`,
    note: "The same reactor and the same reaction (wgs) as the shift; at 1100 K its constant is near one and "
      + "the extent comes out negative: the equilibrium reactor solves for extents of either sign "
      + "(EquilibriumReactor.cpp, the residual of each reaction).",
    leadsTo: {
      tool: "route-screening",
      toolLabel: "Screening routes to a product",
      stepTitle: "Order of the filters",
      body: "CO2 hydrogenation against syngas against direct oxidation, on the same host case this chapter "
        + "borrows its partial-oxidation feed from, with the heat, equilibrium and {@atom-economy|atom-economy} filters.",
    },
  },
  {
    n: 16,
    title: "Synthesis gas inside a recycle loop",
    body: "Each reactor of this chapter stands alone.  The corpus also carries the step in which syngas "
      + "becomes a product inside a loop: the chapter on the {@limiting-reactant|limiting reactant} follows hydrogen and nitrogen "
      + "around an ammonia synthesis loop with its purge, where the ratio requirements of the section on "
      + "products are paid for when they are not met.  The four host cases of the examples are bundled "
      + "tutorials and can be opened in their own tabs from the list of benches.",
    leadsTo: {
      tool: "limiting-reactant",
      toolLabel: "Limiting reactant and feed ratio in a recycle loop",
      stepTitle: "Fresh-feed ratio and reactor-inlet ratio",
      body: "Why the reactor-inlet ratio of a recycle loop differs from the fresh-feed ratio, and how a "
        + "small error in the syngas fed is amplified by the purge.",
    },
  },
];

/** The assumptions and boundaries of the model, each titled by the quantity it concerns. */
export const SYNGAS_LIMITS: readonly LessonLimit[] = [
  { id: "kinetics", title: "Equilibrium in place of rates",
    body: "Every reactor here reaches equilibrium.  How fast a reforming or shift catalyst gets there, how "
      + "close a real outlet comes, and why two shift stages serve better than one are rate questions "
      + "answered in words; the engine computes no rate in these benches." },
  { id: "deactivation", title: "Catalyst activity and carbon form",
    body: "Sulfur poisoning, sintering and the slow loss of activity of a real catalyst are outside the "
      + "model.  Carbon is predicted as equilibrium graphite, which states whether the gas favours deposition; "
      + "the filamentary carbon that grows on nickel, and its rate of growth, are not modelled." },
  { id: "tubes", title: "Reformer tubes and furnace",
    body: "The duty \\(\\dot Q\\) is a number at the reactor boundary.  Heat transfer through the tube wall, the tube-wall "
      + "temperature that limits a real reformer, the furnace firing and the pressure drop are not computed." },
  { id: "gasifier", title: "Solid feeds",
    body: "A coal or biomass feed is a solid, and no reactor in Choupo carries a solid feed into its "
      + "equilibrium.  Char, tar, ash and slag, the devolatilisation of the fuel and the behaviour of a real "
      + "gasifier are outside the model." },
  { id: "ideal", title: "Ideal-gas thermodynamics",
    body: "The benches use ideal-gas thermodynamics at every pressure, and no {@fugacity|fugacity} correction is applied.  "
      + "The size of that correction at tens of bar depends on the composition and the temperature: modest "
      + "for hot hydrogen and carbon monoxide, larger for a cooler gas rich in steam, carbon dioxide or "
      + "methane.  It has been evaluated against no {@equation-of-state|equation of state} on these benches." },
  { id: "cleaning", title: "Gas cleaning and the adsorber model",
    body: "CO2 removal by a solvent and sulfur removal are described and not run.  The PSA is an equilibrium "
      + "shortcut: it carries no breakthrough, cycle schedule or thermal swing, and its purge can only cost "
      + "product." },
  { id: "loop", title: "Synthesis loops",
    body: "The product ratios of the section on products are stoichiometry.  No methanol, Fischer-Tropsch "
      + "or oxo reactor is run in this chapter, and the departure of a plant from the stoichiometric ratio is "
      + "a design choice outside it." },
];

export const SYNGAS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "hot-low-pressure", steps: [5, 6],
    q: "Steam reforming turns two moles of gas into four and absorbs heat, so equilibrium alone favours a "
      + "high temperature and a low pressure.  What is the reason that industrial reformers nevertheless "
      + "run well above atmospheric pressure?",
    options: [
      "The equilibrium constant grows with pressure",
      "High pressure suppresses carbon deposition on its own",
      "Every syngas user needs gas under pressure, and compressing the methane before the reformer is far "
        + "cheaper than compressing four moles of syngas after it",
      "The water-gas shift needs pressure to proceed",
    ],
    correct: 2,
    feedback: "Reformer pressure in practice, and the equilibrium section: pressure works against the "
      + "equilibrium, so the choice of high pressure is an engineering trade-off and not an equilibrium result.  "
      + "The methane slip it costs is recovered by a higher temperature and more steam.",
  },
  {
    id: "coking", steps: [7],
    q: "A reformer is run at a steam-to-carbon ratio of 0.8 and the engine reports solid carbon.  What is "
      + "the engine's test for it?",
    options: [
      "Carbon appears when the methane conversion falls below half",
      "Carbon appears whenever CO2 is present in the feed",
      "The carbon activity of the solid-free gas exceeds one, so depositing carbon would lower the Gibbs energy",
      "Carbon appears above a fixed temperature set in the case",
    ],
    correct: 2,
    feedback: "Carbon activity: the engine solves the gas without carbon and evaluates the carbon activity; "
      + "above one the solid appears and the gas is equilibrated again with it.  A higher steam ratio lowers "
      + "the activity, which is why steam keeps the catalyst clean.",
  },
  {
    id: "two-stage-shift", steps: [8, 9],
    q: "A single shift stage at 480 K gives exactly the outlet of a high-temperature stage followed by a "
      + "low-temperature stage in this model.  Why do real plants use two stages?",
    options: [
      "Equilibrium requires two stages to be reached",
      "For rate and heat: the shift is slow cold and stops early hot, and the heat released must be removed "
        + "between beds",
      "Pressure drops out only when two stages are used",
      "The second stage makes methane that the first cannot",
    ],
    correct: 1,
    feedback: "Staging of the shift: equilibrium depends on the final temperature and not on the path.  The "
      + "two stages exist for kinetics and heat removal, which this equilibrium model does not compute.",
  },
  {
    id: "module-fixed", steps: [11],
    q: "A steam reformer's gas is passed through a water-gas shift reactor.  What happens to its module "
      + "(H2 - CO2)/(CO + CO2)?",
    options: [
      "It rises, because the shift makes more hydrogen",
      "It falls, because the shift makes CO2",
      "It follows the shift temperature",
      "It is unchanged: the shift adds one H2 and one CO2 to the numerator and exchanges a CO for a CO2 in "
        + "the denominator",
    ],
    correct: 3,
    feedback: "Module and the atoms of the feed: the shift moves H2/CO and cannot move the module, which "
      + "is fixed by the atoms fed once the methane is converted.  CO2 removal is the one operation here "
      + "that does move it.",
  },
];
