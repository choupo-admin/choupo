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
  The text of the chapter "Gibbs reactor and approach to equilibrium" (tool
  approach-to-equilibrium; C535, docs/design/c535-handbook-chapter.md): the
  opening paragraph, one step per quantity or method, the problems and the
  limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/GibbsReactor.cpp (solve, approachDirection),
  TemperatureApproach.H (the sign rule), gibbsMethod/ElementPotential.cpp and
  gibbsMethod/GibbsMethod.cpp (the element-potential solve).  Where the
  textbook definition differs, both are given and named.  The figure and the
  worked examples are in ApproachToEquilibriumTool.tsx; their numbers are the
  engine's, from two runs of one bundled case.

  Citations name the file and the function, never a line: a line moves with
  every edit of the engine and the citation then points elsewhere.
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const APPROACH_OPENING = "A Gibbs reactor returns the composition that minimises the Gibbs energy of its "
  + "outlet mixture at the temperature T and pressure P of the unit, subject to conservation of every element of "
  + "the feed.  No reaction is declared: the candidate species of the unit's list are all the chemistry it is "
  + "given.  A converter in service leaves its catalyst short of that composition.  The temperature approach "
  + "ΔT is the one calibrated number with which the engine places the outlet short of equilibrium: the "
  + "standard Gibbs energies of the species are evaluated at T + ΔT or T − ΔT, while the enthalpy, the saturation "
  + "pressure and the energy balance stay at the physical T.  A case declares ΔT as a magnitude; the engine "
  + "assigns the sign from the thermicity of the transformation from the feed to its equilibrium, plus for an "
  + "exothermic transformation and minus for an endothermic one.  The figure is the engine's evaluation of the "
  + "water-gas shift and of methane steam reforming at a temperature T and at the temperature the approach "
  + "gives.";

export const APPROACH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Equilibrium by Gibbs-energy minimisation",
    body: "A Gibbs reactor is specified by its elements, a list of candidate species with their atom counts, a "
      + "temperature T and a pressure P.  Its outlet is the vector of molar flows n that minimises the {@gibbs-energy|Gibbs "
      + "energy} G of the mixture with every element conserved: A n = b, with A the atom matrix and b the atom "
      + "inventory of the feed.  Choupo builds b from the feed itself, as A n_feed (GibbsReactor.cpp, solve), "
      + "and stops the run with the element named when the feed contains an element that the unit does not "
      + "list.  The reactions implied by the species list are never written down.  The engine solves the "
      + "condition of the minimum, in which each species satisfies one equation with an element potential "
      + "π_j per element (gibbsMethod/ElementPotential.cpp, with the nonlinear solve in GibbsMethod.cpp): the "
      + "unknowns are the M element potentials and the total flow, not the N species flows.  For an ideal-gas "
      + "outlet the equation of species i is ln(y_i P/P0) = Σ_j a_ji π_j − g°_i/RT, with P0 = 1 bar in the "
      + "engine.  With a real-gas package the same equation holds with g°_i/RT replaced by "
      + "g°_i/RT + ln φ_i, the {@fugacity|fugacity} coefficients being evaluated at the outlet composition and iterated; "
      + "for an ideal-gas package φ_i = 1 and one pass suffices.  The species list is the only kinetic "
      + "statement the model admits: a species that is listed is available to the minimisation, and one that "
      + "is not listed cannot form, however favourable its formation.  The element-potential construction is "
      + "developed in the chapter on the Claus furnace; this chapter takes it as given.",
    formula: String.raw`\min_{n \ge 0}\; \dot G(T,P,n) = \sum_i n_i\,\mu_i(T,P,n)
\qquad \text{subject to} \qquad A\,n = b`,
    where: [
      { sym: "\\dot G", means: "total Gibbs energy flow of the outlet mixture, the quantity minimised", unit: "J/s" },
      { sym: "n", means: "vector of outlet molar flows, one entry per candidate species: the unknown", unit: "mol/s" },
      { sym: "n_i", means: "outlet molar flow of species i, one component of n", unit: "mol/s" },
      { sym: "\\mu_i", means: "{@chemical-potential|chemical potential} of species i in the outlet mixture; for an ideal gas the "
        + "standard Gibbs energy of the pure species plus RT ln(y_i P/P0), and for a real gas a fugacity "
        + "coefficient is added", unit: "J/mol" },
      { sym: "T", means: "temperature of the reactor and of the stream that leaves it", unit: "K" },
      { sym: "R", means: "molar gas constant, 8.314462618", unit: "J/(mol K)" },
      { sym: "P", means: "reactor pressure", unit: "Pa" },
      { sym: "A", means: "atom matrix: one row per element, one column per species, each entry the number of "
        + "atoms of that element in a molecule of that species (the atoms list of the case)", unit: "atoms per molecule" },
      { sym: "b", means: "atom inventory of the feed, element by element, equal to A n_feed", unit: "mol/s of atoms" },
      { sym: "a_{ji}", means: "number of atoms of element j in a molecule of species i", unit: "atoms per molecule" },
      { sym: "\\pi_j", means: "element potential of element j ({@lagrange-multiplier|Lagrange multiplier} of its balance), in units of RT" },
      { sym: "y_i", means: "mole fraction of species i in the outlet gas", unit: "mol/mol" },
      { sym: "P_0", means: "reference pressure of the standard state, 1 bar", unit: "Pa" },
      { sym: "g^\\circ_i", means: "molar standard Gibbs energy of pure species i as an ideal gas", unit: "J/mol" },
      { sym: "g^{\\mathrm{eff}}_i", means: "effective standard Gibbs energy of species i in units of RT" },
      { sym: "\\varphi_i", means: "fugacity coefficient of species i in the outlet gas; 1 for an ideal-gas package" },
    ],
    derivation: [
      { step: "Stationarity of the Lagrangian of the minimisation, with one multiplier π_j (the element "
          + "potential, dimensionless, in units of RT) per {@element-balance|element balance}.",
        eq: String.raw`\frac{\mu_i}{RT} = \sum_j a_{ji}\,\pi_j` },
      { step: "Ideal-gas outlet: the chemical potential of species i inserted.",
        eq: String.raw`\ln\frac{y_i P}{P_0} = \sum_j a_{ji}\,\pi_j - \frac{g^\circ_i}{RT}` },
      { step: "Real-gas package: the standard Gibbs energy corrected by the fugacity coefficient of species i "
          + "at the outlet composition.",
        eq: String.raw`g^{\mathrm{eff}}_i = \frac{g^\circ_i}{RT} + \ln\varphi_i` },
    ],
  },
  {
    n: 2,
    title: "Place among reactor models",
    body: "A reactor model in a flowsheet is chosen by the data that exist.  A yield reactor needs a declared "
      + "conversion, a kinetic reactor needs a rate law and its parameters, and a Gibbs reactor needs the "
      + "species list and thermodynamic data only.  It is used in the first screening of a design because the "
      + "kinetics belong to a licensor or have not been measured; an organisation that owns the kinetics of "
      + "its own process may use the kinetic model from the first flowsheet.  The data available, not the date "
      + "of the project, place the model.  A process-design reference states the use in the same terms: the "
      + "Gibbs reactor is the model of choice when no data on the reaction are at hand (Northwestern University "
      + "process-design wiki).  Between true equilibrium and a kinetic bed practice inserts an equilibrium "
      + "reactor corrected by one calibrated number, the temperature approach of the next section.  True "
      + "equilibrium states a conversion that no converter reaches, and every unit downstream of it, the "
      + "separation train, the recycle compressor and the refrigeration, is then sized for a stream that the "
      + "plant does not produce (docs/design/how-a-process-design-is-staged.md, sections 6 and 9).",
  },
  {
    n: 3,
    title: "Temperature approach",
    body: "The approach acts on the temperature at which the chemistry is read, never on the reactor.  The "
      + "equilibrium composition is computed at T + ΔT and attributed to a stream that remains at T.  For an "
      + "exothermic reaction the equilibrium conversion falls with temperature, so an outlet short of "
      + "equilibrium at T has the conversion that equilibrium gives at a higher temperature; ΔT is that "
      + "temperature difference.  In the engine ΔT is added to the argument of the standard Gibbs energy of "
      + "each species alone, g°_i(T + ΔT)/R(T + ΔT) in gibbsMethod/ElementPotential.cpp, and the {@saturation|saturation "
      + "pressure} that decides condensation is still evaluated at T in the same function.  The run states the "
      + "separation in its output: \"REACTION equilibrium evaluated at T + ΔT; enthalpy, Psat and the energy "
      + "balance stay at the physical T\" (GibbsReactor.cpp, solve).  The outlet is a non-equilibrium state: "
      + "its composition belongs to one temperature and its enthalpy to another, and its nonzero affinity at "
      + "T is the distance from equilibrium.  The textbook definition of the approach, used in plant practice, "
      + "runs the other way: from the measured outlet composition the temperature T_eq is found at which that "
      + "composition would be the equilibrium composition, and the approach is the difference between T_eq "
      + "and the outlet temperature.  Johnson Matthey's worked example of steam reforming has a tube outlet at "
      + "808 °C with 4.60 mol % methane slip, which is the equilibrium slip at 796 °C, an approach of 12 °C "
      + "(Johnson Matthey, Guide to Approach-to-Equilibrium, flyer, c. 2020).  The plant reading is "
      + "composition to temperature and the engine's is temperature to composition; both name the same "
      + "horizontal distance on a plot of conversion against temperature.",
    formula: String.raw`\begin{aligned}
n &= n_\mathrm{eq}(T + \Delta T,\; P) && \text{the chemistry is read here}\\
\dot H &= \sum_i n_i\, h_i(T,\, P) && \text{the state is priced here}
\end{aligned}`,
    where: [
      { sym: "\\Delta T", means: "temperature approach to equilibrium, declared as temperatureApproach in the "
        + "operation block of the reactor; zero, the default, is true equilibrium", unit: "K" },
      { sym: "n_\\mathrm{eq}", means: "equilibrium composition function: the minimiser of step 1 at the "
        + "temperature and pressure it is given", unit: "mol/s" },
      { sym: "\\dot H", means: "enthalpy flow carried by the outlet stream, on the elements and formation datum of "
        + "the engine; the quantity the energy balance and the downstream exchangers use", unit: "J/s" },
      { sym: "h_i", means: "{@partial-molar-property|partial molar enthalpy} of species i, at the physical temperature and pressure and "
        + "not at the shifted one", unit: "J/mol" },
    ],
  },
  {
    n: 4,
    title: "Direction of the approach",
    body: "A case declares temperatureApproach as a magnitude; a negative value stops the run with the key "
      + "named (GibbsReactor.cpp, solve), and the engine assigns the direction.  The isothermal reactor solves "
      + "the true equilibrium from the feed at the physical T once more (GibbsReactor::approachDirection), "
      + "reads the isothermal enthalpy change between the feed and that equilibrium on the package's own "
      + "enthalpy surface, per mole of feed, (H_eq − H_in)/N_in, and evaluates the reaction at T + ΔT when the "
      + "change is negative (exothermic) and at T − ΔT when it is positive (endothermic).  The rule has one "
      + "home, TemperatureApproach.H, shared with the equilibrium reactor of declared reactions, which reads "
      + "each reaction in the direction it runs.  An adiabatic bed has no physical T before it is solved: the "
      + "engine solves it once with no approach and reads the thermicity at that outlet, never at the seed "
      + "temperature, which can lie on the wrong side of the equilibrium of a feed that carries product (the "
      + "case gibbs13_adiabatic_approach_direction).  The run prints the direction it took and the enthalpy "
      + "change it read, and writes the same sentence to the advisory log, so that a copied dictionary does "
      + "not carry a direction that nobody was told.  The direction follows from the thermicity through the "
      + "{@vant-hoff-equation|van 't Hoff} equation: an exothermic equilibrium loses conversion on heating, so a higher evaluation "
      + "temperature places the outlet short of it (ammonia and methanol synthesis, the water-gas shift), and "
      + "an endothermic equilibrium gains conversion on heating, so a lower evaluation temperature does "
      + "(steam reforming).  A plus sign is conservative for an exothermic reaction only; applied to a "
      + "reformer it reports a conversion above the equilibrium that the same model computes at the physical "
      + "temperature.  That is the reason the sign is not an input.  The published duty Q_kW is H_out − H_in "
      + "with the feed at its own temperature, so with a feed at another temperature its sign carries sensible "
      + "heat and is not the thermicity (the shift reactor at 1200 K with a feed at 800 K reports +2.04 kW "
      + "and is exothermic); the engine therefore reads the enthalpy change of the transformation itself, "
      + "and the reading from Q_kW is valid when the feed and the reactor share a temperature.  The statement "
      + "that an outlet above equilibrium is impossible holds for a feed on the reactant side of equilibrium "
      + "at the physical T, the ordinary case and the case of both witnesses of the figure.  A feed already "
      + "equilibrated at a lower temperature arrives past the equilibrium of an exothermic bed; the "
      + "transformation then runs backward, the engine reads the enthalpy of that transformation, and the "
      + "approach lands on the feed's side of equilibrium.",
    formula: String.raw`\begin{aligned}
\Delta H_\mathrm{rxn} < 0 \;&\implies\; \frac{\partial X_\mathrm{eq}}{\partial T} < 0
  \;&&\implies\; \Delta T > 0 \quad \text{(exothermic)}\\
\Delta H_\mathrm{rxn} > 0 \;&\implies\; \frac{\partial X_\mathrm{eq}}{\partial T} > 0
  \;&&\implies\; \Delta T < 0 \quad \text{(endothermic)}
\end{aligned}`,
    where: [
      { sym: "\\Delta H_\\mathrm{rxn}", means: "enthalpy change of the overall transformation from the feed to its "
        + "equilibrium at the physical T, per mole of feed, (H_eq − H_in)/N_in; negative when heat is released", unit: "J/mol" },
      { sym: "X_\\mathrm{eq}", means: "equilibrium conversion, or a monotone measure of it such as the "
        + "equilibrium mole fraction of the product", unit: "mol/mol" },
      { sym: "K", means: "{@equilibrium-constant|equilibrium constant} of the reaction whose thermicity is in question; a Gibbs reactor "
        + "forms none, and the van 't Hoff equation serves for the sign alone", unit: "activity based, dimensionless" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
    ],
    derivation: [
      { step: "van 't Hoff: the temperature dependence of the equilibrium constant carries the sign of the "
          + "reaction enthalpy.",
        eq: String.raw`\frac{\mathrm{d}\ln K}{\mathrm{d}T}
          = \frac{\Delta H_\mathrm{rxn}}{R\,T^{2}}` },
      { step: "An exothermic K falls with temperature and an endothermic K rises; the equilibrium conversion "
          + "follows K." },
      { step: "An outlet short of equilibrium needs the evaluation temperature to move in the direction that "
          + "worsens the equilibrium: up for an exothermic reaction, down for an endothermic one.  The engine "
          + "takes that direction from the thermicity it reads; the case supplies the size." },
    ],
  },
  {
    n: 5,
    title: "Restrictions of a single approach parameter",
    body: "A run that declares an approach prints three restrictions every time (GibbsReactor.cpp, solve).  The "
      + "approach is empirical: it is calibrated against a plant measurement and never predicted, and it "
      + "lumps catalyst activity, bed geometry, transport and age into one number for one catalyst charge at "
      + "one point of its life.  Johnson Matthey report the approach small at the start of a run and growing as "
      + "the catalyst deactivates, so a value declared in a design case is normally an end-of-run claim.  The "
      + "approach is global: one number serves the whole reactor and cannot express different approaches for "
      + "different reactions.  A reformer runs methane reforming (endothermic) and the water-gas shift "
      + "(exothermic) on one catalyst, the wanted signs are opposite, and any single ΔT moves one of the two "
      + "in the wrong direction.  At high pressure the approach absorbs missing fugacity corrections.  A ΔT "
      + "calibrated against plant data closes whatever gap remains between model and measurement and cannot "
      + "identify what the gap is made of.  In a 200 bar ammonia converter the non-ideality is large: the "
      + "case gibbs10_ammonia_fugacity reports an ammonia mole fraction of 32.4 % with the package's SRK "
      + "fugacity coefficients and 30.0 % with an ideal-gas package, from the same minimisation.  A ΔT "
      + "fitted with the ideal-gas package then represents the {@equation-of-state|equation of state} as well as the catalyst, and "
      + "it carries that error to another pressure.  (The 32.4 % is the recorded golden of the case; the "
      + "30.0 % was obtained by setting the case's fugacityModel to idealGas and running it.)",
  },
  {
    n: 6,
    title: "Fractional approach and effectiveness factor",
    body: "Two quantities carry the name approach to equilibrium, and the engine implements one of them.  The "
      + "temperature approach of step 3 is a horizontal distance on a plot of conversion against temperature.  "
      + "The fractional approach, the achieved conversion divided by the equilibrium conversion at the same "
      + "temperature and pressure, is a vertical distance and is also called an efficiency (S. Nadiri et al., "
      + "ChemCatChem 2024, e202400890, doi:10.1002/cctc.202400890).  The two are not interchangeable: "
      + "converting between them takes the local slope of the equilibrium curve, which depends on the reaction "
      + "enthalpy, the pressure and the composition, through |δX| ≈ |dX_eq/dT| ΔT.  For a steep equilibrium "
      + "a 10 K approach is a large shortfall in conversion, and for a flat one a small shortfall.  Choupo "
      + "implements the temperature form only, in three places: the gibbsReactor unit, the gibbsMap property "
      + "operation and, since 2026-09-27, the equilibriumReactor, which takes a declared reaction list and "
      + "reads the approach per reaction on the same sign rule (EquilibriumReactor.cpp; the chapter on "
      + "declared pathways treats it).  A case that declares an approach can mean only this definition.  The "
      + "pellet effectiveness factor η is a separate quantity: the kinetic reactors take η = 1, evaluating "
      + "the rate at bulk conditions, and say so without judging it (CatalystPellet.cpp), and the engine "
      + "computes η for a pellet in the thielePellet operation (chapter on the {@thiele-modulus|Thiele modulus}).  It "
      + "is the next step beyond the equilibrium reactor, the one that turns an assumed approach into a "
      + "predicted one.",
    formula: String.raw`\eta_\mathrm{eq} = \frac{X}{X_\mathrm{eq}(T,\,P)}
\qquad \text{the fractional approach, not implemented in Choupo}`,
    where: [
      { sym: "\\eta_\\mathrm{eq}", means: "fractional approach, or efficiency: the fraction of the way to "
        + "equilibrium that the real reactor reaches; 1 is equilibrium" },
      { sym: "X", means: "achieved conversion, or product mole fraction, at the real outlet", unit: "mol/mol" },
      { sym: "X_\\mathrm{eq}", means: "equilibrium value of the same quantity at the outlet temperature and "
        + "pressure", unit: "mol/mol" },
    ],
    note: "The symbol η denotes the fractional approach in this section and the pellet effectiveness factor "
      + "in the sentence about the kinetic reactors; they are different quantities of different models.",
  },
  {
    n: 7,
    title: "Gibbs beds in series",
    body: "A converter with three catalyst beds and coolers between them is often modelled as three Gibbs "
      + "reactors in series.  A Gibbs reactor has no volume and no path: it returns the equilibrium of the "
      + "atoms that enter, at the temperature and pressure it is given.  A cooler changes the temperature and "
      + "moves no atom, so every bed sees the same atom inventory b, and the last bed returns the equilibrium "
      + "of b at its temperature, which is what one Gibbs reactor at that temperature returns.  On the green "
      + "ammonia case of the project (150 bar, SRK, 5 K approach), three adiabatic beds with two waste-heat "
      + "boilers leave at 736.48 K with an ammonia mole fraction of 0.191745443741; one isothermal Gibbs "
      + "reactor at 736.48 K, fed the same gas, gives 0.191745443739.  Its duty, −30 058 kW, equals the two "
      + "boilers' −30 062 kW to 0.01 %, because enthalpy is a {@exact-differential|state function} and the beds were adiabatic.  "
      + "The intermediate temperatures of the three-bed model are artefacts of the assumption that each bed "
      + "reaches equilibrium: bed 1 left at 532 °C, above the catalyst's 520 °C limit, a result of the model "
      + "and not of the plant.  A first-pass model of a converter is therefore one Gibbs reactor at the outlet "
      + "temperature with an approach, and its duty is the heat the intercoolers remove.  The number of beds, "
      + "their inlet temperatures against the catalyst limit and their catalyst volumes are questions of "
      + "rate, which a kinetic {@plug-flow-reactor|plug-flow reactor} answers: in Choupo, plant/ammoniaReactor04_kineticSizing.",
    formula: String.raw`\begin{aligned}
A\,n_k &= A\,n_\mathrm{feed} = b, \qquad k = 1,\dots,N\\
n_N &= n_\mathrm{eq}\big(T_N + \Delta T,\; P;\; b\big)
\end{aligned}`,
    where: [
      { sym: "A", means: "atom matrix of step 1", unit: "atoms per molecule" },
      { sym: "n_k", means: "molar flows leaving bed k", unit: "mol/s" },
      { sym: "n_\\mathrm{feed}", means: "molar flows entering the first bed", unit: "mol/s" },
      { sym: "b", means: "atom inventory, element by element; neither a bed nor a cooler changes it", unit: "mol/s of atoms" },
      { sym: "k", means: "bed index" },
      { sym: "N", means: "number of beds" },
      { sym: "n_N", means: "molar flows leaving the last bed, the converter outlet", unit: "mol/s" },
      { sym: "n_\\mathrm{eq}", means: "equilibrium composition function of step 3, written with the atom "
        + "inventory it conserves", unit: "mol/s" },
      { sym: "T_N", means: "outlet temperature of the last bed, the only temperature on which the converter "
        + "outlet depends", unit: "K" },
      { sym: "\\Delta T", means: "temperature approach of step 3", unit: "K" },
      { sym: "P", means: "converter pressure", unit: "Pa" },
    ],
  },
  {
    n: 8,
    title: "Published approach values",
    body: "No universal value exists; published design statements give a range process by process, each a "
      + "preference of its author.  Ammonia synthesis: \"The approach to equilibrium in any catalyst bed is "
      + "0 C. to 30 C. and preferably 1 C. to 10 C.\", with 5 °C called \"typical and optimum in many "
      + "commercial process designs\" (US 5,352,428, M. L. Bhakta and B. J. Grotz, C F Braun & Co, 1994).  "
      + "Steam methane reforming: \"between 1 and 60° C., more preferably between 5 and 30° C., most "
      + "preferably between 5 and 20° C.\" (US 11,591,215 B2, Topsoe A/S, 2023); the Johnson Matthey example "
      + "of step 3 is 12 °C.  Water-gas shift: \"a 50 F. approach to the apparent equilibrium temperature is "
      + "a reasonable design value\" (US 3,666,682, J. R. Muenger, Texaco Inc., 1972), about 28 K.  Methanol "
      + "synthesis: no value is given, because no source that could be read back to its words was found.  "
      + "The sources were read on 2026-10-02.  The low end of a range applies to fresh catalyst and the high "
      + "end to the end of a run (step 5), and a design case states which.  The ammonia figure is quoted per "
      + "bed; in the single-reactor model of step 7 it applies at the converter outlet, which is where "
      + "Choupo's green ammonia case declares its 5 K.  A value from the list remains uncalibrated for any "
      + "particular catalyst.",
    formula: String.raw`\Delta T = \bigl|\, T_\mathrm{eq}(y_\mathrm{out}) - T \,\bigr|`,
    where: [
      { sym: "\\Delta T", means: "temperature approach, as a magnitude; Choupo assigns its direction from "
        + "the thermicity (step 4)", unit: "K" },
      { sym: "T_\\mathrm{eq}", means: "temperature at which the measured outlet composition would be the "
        + "equilibrium composition: the plant reading of the approach (step 3)", unit: "K" },
      { sym: "y_\\mathrm{out}", means: "outlet mole fractions", unit: "mol/mol" },
      { sym: "T", means: "real outlet temperature", unit: "K" },
    ],
  },
];

export const APPROACH_LIMITS: readonly LessonLimit[] = [
  {
    id: "two-runs-not-one",
    title: "Two runs in place of a declared approach",
    body: "The figure does not write temperatureApproach into a dictionary.  Its two runs are the same case at T "
      + "and at T + ΔT, and the composition of the second is what a declared approach reports.  Its "
      + "temperature, enthalpy and duty are not.  A declared approach solves the equilibrium on the shifted "
      + "standard Gibbs energies and prices the outlet at the physical temperature with that composition: "
      + "Q = H_out(T, shifted composition) − H_in (`EquilibriumReactor::solve`; for the isothermal "
      + "gibbsReactor, `GibbsReactor::solve`).  The composition, and whatever depends on composition alone "
      + "(conversion, selectivity), is taken from the shifted run; the temperature, pressure and feed are "
      + "those of the unshifted run; the enthalpy and the duty are recomputed, because neither run reports "
      + "them for a declared approach.  The duty of the unshifted run belongs to the unshifted composition "
      + "and is read in the figure for its sign only; the duty of the shifted run belongs to the composition "
      + "at T + ΔT.  A declared temperatureApproach reports the correct duty directly.",
  },
  {
    id: "exact-only-for-an-ideal-gas",
    title: "Equivalence of the two constructions",
    body: "The outlet composition depends on the evaluation temperature only through the standard Gibbs "
      + "energies and, in a real-gas package, through the fugacity coefficients (gibbsGasSolve in "
      + "GibbsMethod.cpp builds the {@residual|residual} from g_eff, ln(P/P0) and the atom matrix alone, and g_eff equals "
      + "g°/RT when the package is ideal).  Both witnesses of the figure run at 1 bar with fugacityModel "
      + "idealGas, so the coefficients are 1 and a shifted run and a declared approach agree to every digit "
      + "the engine prints.  Under a real equation of state they differ: a declared approach evaluates the "
      + "coefficients at the physical temperature and a shifted run at the shifted one.  The ammonia case at "
      + "200 bar, gibbs10_ammonia_fugacity, gives 0.280059 for the shifted run against 0.281596 for the "
      + "declared approach.  The temperature controls are bounded so that both runs remain single-phase gas, "
      + "since condensation is also decided at the physical temperature.",
  },
  {
    id: "global-only",
    title: "One approach for the whole reactor",
    body: "The reforming witness carries methane reforming and the water-gas shift together, with opposite "
      + "thermicity.  The single ΔT of the figure applies to both.  A value that moves one of them toward "
      + "the plant moves the other away from it, and the figure cannot separate the two.",
  },
  {
    id: "no-number-here-is-calibrated",
    title: "Values of the approach in the figure",
    body: "The values of ΔT in the figure illustrate the mechanism and are fitted to no measurement.  A real "
      + "approach comes from a plant measurement on a particular catalyst at a particular point in its life.  "
      + "The corpus cases that declare an approach declare an uncalibrated one: "
      + "ammoniaReactor03_equilibriumApproach carries a magnitude chosen for the reactor-model comparison, "
      + "ammoniaPEQ_baseCase takes the 5 K of the patent of step 8 at the outlet of its second and third "
      + "beds, and the five gibbsMap witnesses declare the key at zero so that a control can move it.",
  },
  {
    id: "equilibrium-is-not-the-only-shortfall",
    title: "Shortfalls that a temperature cannot express",
    body: "Bypassing, maldistribution, a poisoned inlet layer, a pressure drop that moves the equilibrium and a "
      + "selectivity loss to a species outside the list each make a real outlet differ from equilibrium, and "
      + "none of them is a horizontal shift along the equilibrium curve.  Fitting them into a ΔT lumps them "
      + "as the first restriction of step 5 states.",
  },
  {
    id: "readout-verdict",
    title: "Verdict of the readout",
    body: "The readout compares two published mole fractions, one at T and one at the shifted temperature, "
      + "under a declared sense of the metric: more of the product is more conversion for the water-gas "
      + "shift, and less methane is more conversion for the reformer.  The thermicity is read from the sign "
      + "of the published duty of the unshifted run, with the feed temperature moved together with the "
      + "reactor temperature, so that the duty is the isothermal duty of the transformation.  The "
      + "functions of ApproachToEquilibriumTool.tsx (verdictOf, thermicityOf, engineSignOf) perform "
      + "the comparison and nothing else; every other number of the figure is an engine value.",
  },
];

/** The problems at the foot of the chapter (DEV.md 4c C158): each tests a step and names it. */
export const APPROACH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "species-list", steps: [1],
    q: "A Gibbs reactor is given no reactions.  Where does the only kinetic statement of the model reside?",
    options: [
      "In a rate law declared on the unit",
      "In the species list: a species that is not listed cannot form, however favourable",
      "In the order in which the elements are declared",
      "Nowhere: a Gibbs reactor makes no statement about kinetics at all",
    ],
    correct: 1,
    feedback: "A listed species is available to the minimisation and an unlisted one cannot form.  The species "
      + "list is a modelling decision that takes the form of an inventory (Equilibrium by Gibbs-energy "
      + "minimisation).",
  },
  {
    id: "why-early", steps: [2],
    q: "What places a design on a Gibbs reactor rather than on a kinetic reactor?",
    options: [
      "The calendar date of the project",
      "The availability of data, mainly kinetics",
      "The number of components in the flowsheet",
      "The size of the plant",
    ],
    correct: 1,
    feedback: "A Gibbs reactor is used early because the kinetics are not yet available; an organisation that "
      + "owns its kinetics may use the kinetic model in the first flowsheet (Place among reactor models).",
  },
  {
    id: "where-dt", steps: [3],
    q: "How does the temperature approach produce an outlet short of equilibrium?",
    options: [
      "It changes the reactor's volume",
      "It evaluates the reaction equilibrium at T + ΔT while the stream stays at T",
      "It lowers the pressure of the outlet",
      "It removes one reaction from the list",
    ],
    correct: 1,
    feedback: "ΔT is added to the argument of the standard Gibbs energy alone; the enthalpy, the saturation "
      + "pressure and the energy balance stay at the physical T, and the nonzero affinity of the outlet is "
      + "the distance from equilibrium (Temperature approach).",
  },
  {
    id: "three-beds", steps: [7],
    q: "A converter has three catalyst beds with coolers between them.  Why are three Gibbs reactors in series equivalent to one?",
    options: [
      "A cooler changes the temperature but moves no atom, so the last bed returns the equilibrium of the same atom inventory as one reactor at that temperature",
      "Gibbs reactors cannot be put in series",
      "Each bed adds its own approach and the errors cancel",
      "The coolers add atoms to the inventory",
    ],
    correct: 0,
    feedback: "A Gibbs reactor has no volume and no path: it returns the equilibrium of the atoms that "
      + "enter.  Bed count and catalyst volume are questions of rate and need a kinetic reactor (Gibbs beds "
      + "in series).",
  },
  {
    id: "calibrated-eos", steps: [5],
    q: "A ΔT is calibrated against plant data with an ideal-gas package at high pressure.  What does it represent?",
    options: [
      "Only the performance of the catalyst",
      "The error of the equation of state as well, together with the performance of the catalyst",
      "The heat of reaction",
      "Nothing: the calibration removes all non-ideality",
    ],
    correct: 1,
    feedback: "The parameter closes whatever gap remains between model and measurement without identifying "
      + "its origin, and it is wrong at another pressure (Restrictions of a single approach parameter).",
  },
];
