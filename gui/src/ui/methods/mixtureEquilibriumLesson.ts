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
  A liquid mixture and its vapour, the chapter, as DATA (tool id
  `mixture-equilibrium`, the FIRST chapter of the Liquid-mixture models
  family; BACKLOG C674, review finding S2 of 2026-12-12).

  THE FINDING.  The family opened on `four-ways-mixture`, whose first
  paragraph promised mixtures but whose pages treat the activity models of
  non-electrolyte liquids and start from modified Raoult's law, not from the
  equality of fugacities.  This chapter starts at the SYSTEM: a liquid
  mixture in contact with its vapour at fixed T and P; the criterion
  f_i^L = f_i^V; the two ways to write the liquid fugacity (gamma-phi and
  phi-phi); modified Raoult as the low-pressure case and Raoult as gamma = 1;
  then what gamma is (the excess Gibbs energy, Gibbs-Duhem as a check),
  deviations, the azeotrope, the split into two liquids, and the MAP of the
  family: which model asks for which information, and what lies outside it.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`).
  The problems are open problems on new states with the worked solution
  apart; the chapter carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked example is a
  live run of two composition scans on the pair of the shipped case
  props/compare/compare_vle_etoh_water, read by mixtureEquilibriumFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const MIXTURE_OPENING = "A liquid mixture in contact with its vapour, at a given temperature and pressure, "
  + "is in equilibrium when each component has the same fugacity in the two phases.  Everything in this "
  + "family follows from that one equality.  The vapour side is written with the fugacity coefficient of the "
  + "mixture; the liquid side is written either with an activity coefficient referred to the pure liquid "
  + "(gamma-phi) or with the same equation of state as the vapour (phi-phi).  At low pressure the first route "
  + "reduces to modified Raoult's law, and to Raoult's law when the activity coefficients are one.  The "
  + "activity coefficient is the derivative of the excess Gibbs energy, which makes the coefficients of the "
  + "components dependent on each other through the Gibbs-Duhem equation.  Positive deviations from Raoult's "
  + "law can raise the pressure past that of either pure liquid and give an azeotrope, and a large enough one "
  + "splits the liquid in two.  The models of the family differ only in what they ask to give that one "
  + "function: data of the pair, the groups of the molecules, their charge surface, or an equation of state.";

export const MIXTURE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The system and the criterion of equilibrium",
    body: "The system is a liquid mixture of \\(N\\) components in contact with its vapour, at a temperature "
      + "\\(T\\) and a pressure \\(P\\) held fixed.  Matter passes between the phases until the {@gibbs-energy|Gibbs energy} "
      + "of the whole is at its lowest, and there the {@chemical-potential|chemical potential} of every component is the same in "
      + "both phases.  The chemical potential is awkward to use, because it tends to minus infinity as a "
      + "component vanishes; Lewis (1901) replaced it by the fugacity, a pressure that carries the same "
      + "information and has the ideal-gas value \\(y_i P\\) in the limit of low pressure.  The condition is "
      + "then written as the equality of fugacities, one equation for each component, and it is the one "
      + "starting point of every model of the family.  The unknowns are the composition of the vapour for "
      + "a given liquid and temperature (a bubble pressure), or the temperature for a given liquid and "
      + "pressure (a {@bubble-point|bubble temperature}); the rest of the chapter is the work of writing the two fugacities.",
    formula: String.raw`\mu_i^{\mathrm{L}} = \mu_i^{\mathrm{V}}, \qquad f_i^{\mathrm{L}}(T,P,x_1,\dots,x_N) = f_i^{\mathrm{V}}(T,P,y_1,\dots,y_N), \qquad i = 1,\dots,N`,
    where: [
      { sym: "\\mu_i^{\\mathrm{L}}", means: "Chemical potential of component i in the liquid.", unit: "J/mol" },
      { sym: "\\mu_i^{\\mathrm{V}}", means: "Chemical potential of component i in the vapour.", unit: "J/mol" },
      { sym: "f_i^{\\mathrm{L}}", means: "Fugacity of component i in the liquid mixture.", unit: "Pa" },
      { sym: "f_i^{\\mathrm{V}}", means: "Fugacity of component i in the vapour mixture.", unit: "Pa" },
      { sym: "T", means: "Temperature of the two phases.", unit: "K" },
      { sym: "P", means: "Pressure of the two phases.", unit: "Pa" },
      { sym: "x_i", means: "Mole fraction of component i in the liquid.", unit: "-" },
      { sym: "y_i", means: "Mole fraction of component i in the vapour.", unit: "-" },
      { sym: "x_{1}", means: "Mole fraction of the first component in the liquid.", unit: "-" },
      { sym: "x_{N}", means: "Mole fraction of the last component in the liquid.", unit: "-" },
      { sym: "y_{1}", means: "Mole fraction of the first component in the vapour.", unit: "-" },
      { sym: "y_{N}", means: "Mole fraction of the last component in the vapour.", unit: "-" },
      { sym: "i", means: "Index of a component.", unit: "-" },
      { sym: "N", means: "Number of components.", unit: "-" },
    ],
    note: "Both phases are at the same \\(T\\) and \\(P\\); the two compositions are the unknowns.  For "
      + "\\(N\\) components there are \\(N\\) equations, and with the two sums of mole fractions the "
      + "phase rule leaves \\(N\\) {@phase-rule|degrees of freedom}: for a binary, fixing \\(T\\) and \\(x_1\\) fixes \\(P\\) and \\(y_1\\).",
  },
  {
    n: 2,
    title: "Two ways to write the fugacity of the liquid",
    defines: [
      { id: "fugacity", name: "Fugacity",
        terms: ["fugacity", "fugacities"] },
      { id: "poynting-factor", name: "Poynting factor",
        terms: ["Poynting factor", "Poynting correction", "Poynting"] },
    ],
    body: "In the vapour the fugacity is \\(y_i\\,\\varphi_i^{\\mathrm{V}}\\,P\\), with \\(\\varphi_i^{\\mathrm{V}}\\) "
      + "the fugacity coefficient of the component in the vapour mixture, from an {@equation-of-state|equation of state}.  The liquid "
      + "admits two writings.  In the gamma-phi route the fugacity is referred to the pure liquid at the same "
      + "temperature: \\(f_i^{\\mathrm{L}} = x_i\\,\\gamma_i\\,f_i^{0}\\), where \\(\\gamma_i\\) is the activity "
      + "coefficient, a function of \\(T\\) and \\(\\mathbf{x}\\) that measures the departure from the ideal "
      + "solution, and \\(f_i^{0}\\) is the fugacity of the pure liquid.  That reference is the {@saturation|saturated "
      + "liquid}, whose fugacity equals that of its saturated vapour, \\(P_i^{\\mathrm{sat}}\\varphi_i^{\\mathrm{sat}}\\), "
      + "taken from the saturation pressure to the pressure of the system by the Poynting factor.  In the "
      + "phi-phi route the liquid is described by the same equation of state as the vapour, "
      + "\\(f_i^{\\mathrm{L}} = x_i\\,\\varphi_i^{\\mathrm{L}}\\,P\\), with the liquid root of the equation, and "
      + "no activity coefficient is introduced.  The engine writes both: gamma-phi is its default for "
      + "activity models, with the saturated-vapour coefficient and the Poynting factor in the reference "
      + "whenever the vapour is not an ideal gas, and phi-phi is the choice for a mixture that an equation of "
      + "state describes in both phases, such as a hydrocarbon mixture near its {@critical-point|critical point}, or PC-SAFT.  "
      + "The equilibrium ratio \\(K_i = y_i/x_i\\) of each route follows by equating the two fugacities.",
    formula: String.raw`\text{gamma-phi:}\;\; K_i = \frac{\gamma_i\,P_i^{\mathrm{sat}}\,\varphi_i^{\mathrm{sat}}\,\exp\!\left[\dfrac{v_i^{\mathrm{L}}(P-P_i^{\mathrm{sat}})}{RT}\right]}{\varphi_i^{\mathrm{V}}\,P}, \qquad \text{phi-phi:}\;\; K_i = \frac{\varphi_i^{\mathrm{L}}}{\varphi_i^{\mathrm{V}}}`,
    where: [
      { sym: "\\gamma_i", means: "Activity coefficient of component i in the liquid, referred to the pure liquid.", unit: "-" },
      { sym: "P_i^{\\mathrm{sat}}", means: "Saturation (vapour) pressure of pure component i at T.", unit: "Pa" },
      { sym: "\\varphi_i^{\\mathrm{sat}}", means: "Fugacity coefficient of pure component i, saturated vapour at T.", unit: "-" },
      { sym: "\\varphi_i^{\\mathrm{V}}", means: "Fugacity coefficient of component i in the vapour mixture.", unit: "-" },
      { sym: "\\varphi_i^{\\mathrm{L}}", means: "Fugacity coefficient of component i in the liquid mixture, liquid root of the equation of state.", unit: "-" },
      { sym: "v_i^{\\mathrm{L}}", means: "Molar volume of pure liquid i, taken constant between Psat and P.", unit: "m^3/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "K_i", means: "Equilibrium ratio of component i, y_i / x_i.", unit: "-" },
    ],
    note: "The exponential is the Poynting factor.  Its exponent is \\(v^{\\mathrm{L}}(P - P^{\\mathrm{sat}})/RT\\), "
      + "of the order of 0.001 at one atmosphere for a liquid of 50 cm^3/mol, and it matters only at pressures of "
      + "several bar.  The product \\(\\varphi_i^{\\mathrm{sat}}\\) times the Poynting factor is the "
      + "'reference factor' of the engine.",
  },
  {
    n: 3,
    title: "Low pressure: modified Raoult's law and Raoult's law",
    defines: [
      { id: "raoult-law", name: "Raoult's law",
        terms: ["Raoult's law", "Raoult law"] },
    ],
    body: "At a pressure near atmospheric the vapour is close to an ideal gas, so \\(\\varphi_i^{\\mathrm{V}}\\) "
      + "and \\(\\varphi_i^{\\mathrm{sat}}\\) are one, and the liquid is nearly incompressible, so the Poynting "
      + "factor is one.  The gamma-phi equation then reduces to modified Raoult's law: the {@partial-pressure|partial pressure} of "
      + "a component is its mole fraction in the liquid times its activity coefficient times its vapour "
      + "pressure.  The bubble pressure of a liquid is the sum of the partial pressures, and the vapour "
      + "composition is each term over that sum.  If in addition the activity coefficients are one, the "
      + "solution is ideal and the law is Raoult's: the partial pressure is \\(x_i P_i^{\\mathrm{sat}}\\), the "
      + "bubble pressure of a binary is a straight line in \\(x_1\\) between the {@vapour-pressure|two vapour pressures}, and "
      + "no azeotrope is possible.  Raoult's law is the reference against which the deviation of a real "
      + "mixture is measured; modified Raoult's law is what the first activity-coefficient models were "
      + "written to serve.  Neither describes a mixture at several bar, near the critical point of a component, "
      + "or with an associating vapour such as acetic acid.",
    formula: String.raw`y_i\,P = x_i\,\gamma_i\,P_i^{\mathrm{sat}}, \qquad P = \sum_i x_i\,\gamma_i\,P_i^{\mathrm{sat}}, \qquad \gamma_i = 1: \;\; y_i\,P = x_i\,P_i^{\mathrm{sat}}`,
    note: "The two conditions of the reduction are separate: \\(\\varphi = 1\\) and Poynting \\(= 1\\) turn "
      + "gamma-phi into modified Raoult's law; \\(\\gamma = 1\\) alone, with the real vapour, gives the "
      + "ideal solution in a real gas.  In the example of this chapter the engine's vapour is declared an "
      + "ideal gas, so the first reduction holds by declaration and only the second is in question.",
  },
  {
    n: 4,
    title: "The activity coefficient and the excess Gibbs energy",
    defines: [
      { id: "activity-coefficient", name: "Activity coefficient",
        terms: ["activity coefficient"] },
    ],
    body: "The excess Gibbs energy is the Gibbs energy of the mixture less that of the ideal solution at the "
      + "same \\(T\\), \\(P\\) and composition.  The activity coefficients are its partial molar form: "
      + "\\(\\ln\\gamma_i\\) is the derivative of \\(nG^{\\mathrm{E}}/RT\\) with respect to the moles of "
      + "\\(i\\) at constant \\(T\\), \\(P\\) and the other moles.  Summed with the mole fractions, the "
      + "coefficients return the whole.  Because \\(G^{\\mathrm{E}}\\) is one function of composition, the "
      + "coefficients of a mixture are not independent: at constant \\(T\\) and \\(P\\) they obey the "
      + "{@gibbs-duhem|Gibbs-Duhem} equation, which for a binary ties the slopes of \\(\\ln\\gamma_1\\) and "
      + "\\(\\ln\\gamma_2\\) against \\(x_1\\).  A model is one expression for \\(G^{\\mathrm{E}}\\); its "
      + "coefficients follow by differentiation and satisfy the equation by construction.  Measured "
      + "coefficients do so only within their uncertainty, and the equation is the standard test of "
      + "the consistency of vapour-liquid data.  The engine's scan is checked below by evaluating the "
      + "left-hand side with finite differences.",
    formula: String.raw`\frac{G^{\mathrm{E}}}{RT} = \sum_i x_i \ln\gamma_i, \qquad \sum_i x_i\, \mathrm{d}\ln\gamma_i = 0, \qquad \text{binary:}\;\; x_1 \frac{\mathrm{d}\ln\gamma_1}{\mathrm{d}x_1} + x_2 \frac{\mathrm{d}\ln\gamma_2}{\mathrm{d}x_1} = 0`,
    derivation: [
      { step: "The excess Gibbs energy of the mixture of \\(n\\) moles, in units of \\(RT\\), has the "
          + "activity coefficients as its partial molar derivatives at constant \\(T\\) and \\(P\\).",
        eq: String.raw`\ln\gamma_i = \left[\frac{\partial\,(nG^{\mathrm{E}}/RT)}{\partial n_i}\right]_{T,P,n_{j\ne i}}` },
      { step: "\\(G^{\\mathrm{E}}/RT\\) is homogeneous of degree one in the moles, so Euler's theorem "
          + "returns the sum of the {@partial-molar-property|partial molar quantities}; differentiating that sum and subtracting the "
          + "derivative of the function gives the Gibbs-Duhem equation.",
        eq: String.raw`\sum_i x_i\,\mathrm{d}\ln\gamma_i = 0 \quad (T, P \text{ constant})` },
    ],
    where: [
      { sym: "G^{\\mathrm{E}}", means: "Excess Gibbs energy of the mixture, per mole of mixture.", unit: "J/mol" },
      { sym: "n_i", means: "Moles of component i.", unit: "mol" },
      { sym: "n", means: "Total moles of the mixture.", unit: "mol" },
      { sym: "x_1", means: "Mole fraction of component 1 in the liquid.", unit: "-" },
      { sym: "x_2", means: "Mole fraction of component 2 in the liquid.", unit: "-" },
      { sym: "\\gamma_1", means: "Activity coefficient of component 1.", unit: "-" },
      { sym: "\\gamma_2", means: "Activity coefficient of component 2.", unit: "-" },
    ],
    note: "The Gibbs-Duhem equation holds at constant \\(T\\) and \\(P\\).  In the isothermal scan of this "
      + "chapter \\(T\\) is constant and \\(P\\) is the bubble pressure, which changes along it; the "
      + "pressure dependence of \\(\\gamma\\) is of the order of \\(v^{\\mathrm{E}}\\Delta P/RT\\), "
      + "negligible for a liquid at these pressures.",
  },
  {
    n: 5,
    title: "Deviations, azeotropes and two liquids",
    defines: [
      { id: "azeotrope", name: "Azeotrope",
        terms: ["azeotrope", "azeotropes", "azeotropic"] },
    ],
    body: "A mixture whose components attract each other less than they attract their own kind has "
      + "\\(\\gamma_i > 1\\) and \\(G^{\\mathrm{E}} > 0\\): a positive deviation from Raoult's law.  Its "
      + "bubble pressure lies above the straight line, and its boiling temperature below that of the ideal "
      + "solution.  The opposite, \\(\\gamma_i < 1\\) with unlike molecules attracting more, is a negative "
      + "deviation.  When a positive deviation is large against the difference between the two vapour "
      + "pressures, the bubble pressure passes through a maximum and the vapour has the composition of the "
      + "liquid there: an azeotrope.  At it \\(y_i = x_i\\), and modified Raoult's law gives \\(\\gamma_i P_i^{\\mathrm{sat}} = P\\) "
      + "for every component, so the ratio of the activity coefficients equals the inverse ratio of the "
      + "vapour pressures.  The distillation of that mixture cannot pass the azeotrope.  A positive "
      + "deviation larger still makes the liquid unstable.  The Gibbs energy of mixing of the ideal part is "
      + "always convex; \\(G^{\\mathrm{E}}\\) can bend it into a shape with two minima, and a liquid of a "
      + "composition between them lowers its Gibbs energy by separating into two liquids.  The condition "
      + "for a single stable liquid is that the second derivative of the Gibbs energy of mixing against "
      + "\\(x_1\\) is positive at every composition, which in terms of the coefficients is the inequality "
      + "below.  The chapter How many phases takes the construction of the two-liquid equilibrium.",
    formula: String.raw`\text{azeotrope:}\;\; \gamma_1 P_1^{\mathrm{sat}} = \gamma_2 P_2^{\mathrm{sat}} = P, \qquad \text{one liquid:}\;\; \frac{\mathrm{d}^2 (\Delta G^{\mathrm{mix}}/RT)}{\mathrm{d}x_1^2} = \frac{1}{x_1 x_2} + \frac{\mathrm{d}}{\mathrm{d}x_1}\ln\frac{\gamma_1}{\gamma_2} > 0`,
    where: [
      { sym: "\\Delta G^{\\mathrm{mix}}", means: "Gibbs energy of mixing, per mole of mixture.", unit: "J/mol" },
    ],
    leadsTo: {
      tool: "how-many-phases",
      toolLabel: "How many phases",
      stepTitle: "Tangent-plane distance",
      body: "The chapter How many phases takes the convexity condition of this section to the tangent-plane test "
        + "and the construction of the two liquids.",
    },
    note: "For the symmetric form \\(G^{\\mathrm{E}}/RT = A\\,x_1 x_2\\) the condition fails at \\(x_1 = 1/2\\) "
      + "when \\(A > 2\\); Problem 4 works that case.  An azeotrope also needs only a deviation of "
      + "either sign large against the vapour-pressure ratio: positive deviations give a maximum pressure "
      + "(minimum boiling temperature), negative ones a minimum pressure.",
  },
  {
    n: 6,
    title: "The map of the family and what lies outside it",
    body: "Every model of the family is an expression for \\(\\gamma_i\\), or an equation of state, and "
      + "they differ in the information they take.  Where measured data of the pair are at hand, the "
      + "local-composition equations of {@wilson-equation|Wilson}, {@nrtl|NRTL} and {@uniquac|UNIQUAC} are regressed on them and are the most "
      + "accurate for that pair.  Where there are no data of the pair but the molecules are made of known "
      + "groups, {@unifac|UNIFAC} predicts the coefficients from group interactions.  Where only the molecule is "
      + "known, {@cosmo-sac|COSMO-SAC} predicts them from its screening-charge surface.  And where an equation of "
      + "state should describe both phases, as at high pressure or for a polymer or an associating "
      + "fluid, PC-SAFT replaces the gamma-phi route by phi-phi.  The figure sets each against the "
      + "information it needs and the chapter of the family that treats it.  Two matters lie outside the "
      + "family: electrolytes, in which the ions are charged and the activity coefficient has long-range "
      + "terms, have a family of their own; and a gas dissolved in a liquid far above its critical "
      + "temperature cannot be referred to its own pure liquid, so its fugacity is referred to {@henry-law|Henry's law}, not to Raoult's.",
    note: "The order of the family is that of the information required: more data of the pair first, "
      + "none last.  A model that predicts from less information is not more general, only less "
      + "dependent on measurement, and it is judged by the same comparison with measured data.",
    leadsTo: {
      tool: "four-ways-mixture",
      toolLabel: "Models",
      stepTitle: "Ideal solution",
      body: "The chapter Models orders the six models by the information each requires and grades four of them "
        + "on measured data.",
    },
  },
  {
    n: 7,
    title: "Example: ethanol and water at 343.15 K",
    body: "The example is the pair ethanol and water at 343.15 K, a mixture with a positive deviation "
      + "strong enough for an azeotrope, run by the engine twice with the same two vapour-pressure records: "
      + "once as an ideal solution and once with NRTL.  The first table gives the engine's activity "
      + "coefficients along the composition, its bubble pressure with the ideal solution beside it, and the "
      + "excess Gibbs energy computed from the coefficients.  The second checks the two equations of this "
      + "chapter on the engine's numbers: modified Raoult's law reproduces the engine's bubble pressure and "
      + "vapour composition, and the Gibbs-Duhem equation holds in the engine's coefficients.  The third "
      + "locates the azeotrope on the engine's rows and applies the condition of stability to them.",
  },
];

/** The map of the family: the information each model asks, in the order of the family. */
export const MIXTURE_MAP = [
  { id: "wilson-nrtl-uniquac", model: "Wilson, NRTL, UNIQUAC", asks: "binary data of the pair: energy parameters regressed on measured equilibrium",
    gives: "\\(\\gamma_i\\) of that pair, accurate where the data lie", frame: "gamma-phi", chapter: "Local composition, Regression, Validity" },
  { id: "unifac", model: "UNIFAC", asks: "the functional groups of each molecule and the group interaction tables; no data of the pair",
    gives: "\\(\\gamma_i\\) predicted from groups", frame: "gamma-phi", chapter: "UNIFAC" },
  { id: "cosmo-sac", model: "COSMO-SAC", asks: "the screening-charge profile of each molecule; no pair data and no groups",
    gives: "\\(\\gamma_i\\) predicted from the molecule", frame: "gamma-phi", chapter: "COSMO-SAC" },
  { id: "pc-saft", model: "PC-SAFT", asks: "molecular constants of each component (segments, diameter, energy, association) and optionally one binary parameter",
    gives: "\\(\\varphi_i^{\\mathrm{L}}\\) and \\(\\varphi_i^{\\mathrm{V}}\\) from one equation of state", frame: "phi-phi", chapter: "Models; PC-SAFT in the Equations of state family" },
] as const;

/** What is outside the family, and where it is treated. */
export const MIXTURE_OUTSIDE = [
  { id: "electrolytes", what: "Electrolyte solutions: ions, long-range terms, speciation", where: "the Electrolytes family" },
  { id: "dissolved-gases", what: "Gases dissolved above their critical temperature: Henry's law, referred to the solute at infinite dilution", where: "Henry's constants, in the Absorption and extraction family" },
] as const;

export const MIXTURE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "ideal-gas-vapour",
    title: "The example is run with the vapour declared an ideal gas",
    body: "The example's modified Raoult check holds to the rounding of the engine's output because the "
      + "vapour of the run is declared an ideal gas, so \\(\\varphi\\) and Poynting are one by declaration.  The page "
      + "does not claim that a real ethanol and water vapour at 343.15 K is ideal; the claim is that, "
      + "with that declaration, the engine's bubble pressure is modified Raoult's.",
  },
  {
    id: "one-temperature",
    title: "One temperature, one pair",
    body: "The coefficients, the azeotrope and the stability are those of ethanol and water at 343.15 K.  "
      + "The azeotropic composition and the shape of \\(G^{\\mathrm{E}}\\) change with temperature, and a "
      + "pair with the same deviation at another temperature, or a different pair, can split into two liquids "
      + "where this one does not.",
  },
  {
    id: "finite-differences",
    title: "Gibbs-Duhem by finite differences",
    body: "The check differentiates the engine's rows at a step of the scan.  Its residual is a "
      + "truncation error of the step, not an error of the engine: it falls with the square of the step "
      + "and is not zero.  A test of experimental data uses the integrated form over the whole composition "
      + "range, not this local one.",
  },
  {
    id: "interpolated-azeotrope",
    title: "The azeotrope is read between two rows",
    body: "The azeotropic composition of the example is interpolated linearly between the two rows of "
      + "the scan that bracket the crossing of the vapour and liquid compositions; it is a reading to the "
      + "step of the scan, not a solution of the azeotrope condition.",
  },
  {
    id: "variant-table",
    title: "The map of the family",
    body: "The placing of each model against its information follows the division of the texts in the list "
      + "below, which were verified as editions and sections only; the choice of which chapter of the family "
      + "treats each is the page's.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The data of the four problems.  Each solution is computed from these
 *  numbers by mixtureEquilibriumFacts.ts. */
export const MIXTURE_PROBLEM = {
  /** problem 1: one-parameter Margules binary at constant T; kPa; mole fraction */
  A: 0.8, P1: 60, P2: 40, x1: 0.4,
  /** problem 2: ln gamma from G^E/RT = B x1 x2 at x1 = 0.3 and at infinite dilution */
  B: 1.2, x1b: 0.3,
  /** problem 3: reference factor and K of one component at higher pressure */
  T: 400, Psat: 10, P: 20, phiSat: 0.93, vL: 100, phiV: 0.90, gamma: 1.4,
  /** problem 4: symmetric G^E/RT = A x1 x2, two values of A */
  A4a: 2.5, A4b: 1.8,
} as const;

export interface MixtureProblem { n: number; title: string; statement: string }

const B = MIXTURE_PROBLEM;
export const MIXTURE_PROBLEMS: readonly MixtureProblem[] = [
  {
    n: 1, title: "Bubble pressure and azeotrope of a Margules mixture",
    statement: `A binary has \\(\\ln\\gamma_1 = A\\,x_2^2\\) and \\(\\ln\\gamma_2 = A\\,x_1^2\\) with A = ${B.A} `
      + `at the temperature of interest, where the pure vapour pressures are ${B.P1} kPa (component 1) and `
      + `${B.P2} kPa (component 2).  The vapour is an ideal gas.  Calculate the bubble pressure and the vapour `
      + `composition of a liquid with x1 = ${B.x1}; decide whether the mixture has an azeotrope, and if it does `
      + "give its composition and pressure.",
  },
  {
    n: 2, title: "Activity coefficients from the excess Gibbs energy",
    statement: `A binary has \\(G^{\\mathrm{E}}/RT = ${B.B}\\,x_1 x_2\\).  Derive \\(\\ln\\gamma_1\\) and `
      + `\\(\\ln\\gamma_2\\) from the derivative of \\(nG^{\\mathrm{E}}/RT\\), evaluate both at x1 = ${B.x1b} and at `
      + "infinite dilution of each component, and check the Gibbs-Duhem equation at that composition from the "
      + "analytic derivatives.",
  },
  {
    n: 3, title: "When the corrections of gamma-phi matter",
    statement: `A component of a liquid mixture at ${B.T} K has a vapour pressure of ${B.Psat} bar and a saturated-vapour `
      + `fugacity coefficient of ${B.phiSat}; its pure liquid has a molar volume of ${B.vL} cm^3/mol.  The system `
      + `is at ${B.P} bar; the fugacity coefficient of the component in the vapour mixture is ${B.phiV} and its `
      + `activity coefficient in the liquid is ${B.gamma}.  Calculate the Poynting factor, the equilibrium ratio of the `
      + "gamma-phi route, and the equilibrium ratio that modified Raoult's law would give; say which correction moves "
      + "the result most.",
  },
  {
    n: 4, title: "Two liquids from a symmetric excess Gibbs energy",
    statement: `A binary has \\(G^{\\mathrm{E}}/RT = A\\,x_1 x_2\\).  For A = ${B.A4a} find whether the liquid of `
      + "x1 = 0.5 is stable and, if it is not, the two compositions at which the second derivative of the "
      + `Gibbs energy of mixing vanishes.  Repeat the test for A = ${B.A4b}.`,
  },
];
