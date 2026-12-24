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
  unifacTheoryLesson -- the text of the chapter UNIFAC (tool `unifac-theory`),
  a handbook chapter (C535): one section per quantity, each relation stated
  as src/thermo/activityCoefficient/UNIFAC.cpp evaluates it.

  The numbers of the worked examples are in UnifacTheoryTool.tsx: gamma is the
  engine's (a scan run in the browser); the intermediates are the page's
  arithmetic on the catalogue's own tables (unifacHand.ts).  This file types
  no number of either.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const UNIFAC_OPENING = "UNIFAC estimates the activity coefficient \\(\\gamma_i\\) of each component of a "
  + "liquid mixture from the structural groups of its molecules.  The liquid is treated as a solution of "
  + "groups (CH3, CH2, OH, H2O and so on); each group has a tabulated volume parameter \\(R_k\\) and area "
  + "parameter \\(Q_k\\), and each ordered pair of main groups one tabulated interaction parameter "
  + "\\(a_{mn}\\) in kelvin.  The activity coefficient is the product of a combinatorial part, which depends "
  + "on molecular size and shape alone, and a residual part, which carries the group interactions and the "
  + "temperature: \\(\\ln\\gamma_i = \\ln\\gamma_i^{C} + \\ln\\gamma_i^{R}\\).  The parameters belong to "
  + "groups, so a binary pair that was never measured is priced from the same tables as any "
  + "other, provided its groups and their pairs are in them.  The model is the residual term of "
  + "UNIQUAC written for groups in place of molecules, with the UNIQUAC combinatorial term kept.  The figure "
  + "below is computed by the engine with its UNIFAC model for the pair and the temperature set.";

export const UNIFAC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Activity coefficient by group contributions",
    defines: [
      { id: "unifac", name: "UNIFAC",
        terms: ["UNIFAC"] },
    ],
    body: "UNIFAC writes the logarithm of the {@activity-coefficient|activity coefficient} \\(\\gamma_i\\) as the sum of a combinatorial part \\(\\ln\\gamma_i^{C}\\) and a residual part "
      + "\\(\\ln\\gamma_i^{R}\\).  The inputs are the temperature, the composition, the count of each group "
      + "in each molecule, and two published tables: the group parameters and the main-group interaction "
      + "parameters.  A binary parameter fitted to the mixture is absent from the list of inputs, which is "
      + "the sense of the word predictive.  The engine's model is the original UNIFAC with the "
      + "vapor-liquid parameter table (class UNIFAC, file src/thermo/activityCoefficient/UNIFAC.cpp); its "
      + "result depends on temperature and liquid composition and is independent of pressure.  The figure "
      + "is one run of the engine: the operation propertyScan1D evaluates \\(\\gamma_1\\) and "
      + "\\(\\gamma_2\\) at 41 compositions from \\(x_1 = 0\\) to 1 at the temperature set.  The pair and "
      + "temperature controls re-run the engine; the composition control selects a row of the run in hand.",
    formula: String.raw`\ln\gamma_i = \ln\gamma_i^{C} + \ln\gamma_i^{R}`,
    where: [
      { sym: "\\gamma_i", means: "activity coefficient of component i in the liquid", unit: "-" },
      { sym: "\\gamma_i^{C}", means: "combinatorial part: molecular size and shape", unit: "-" },
      { sym: "\\gamma_i^{R}", means: "residual part: group interactions", unit: "-" },
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
    ],
  },
  {
    n: 2,
    title: "Group volume and area parameters",
    body: "A molecule is divided into subgroups, each counted: ethanol is one CH3, one CH2 and one OH.  Each "
      + "subgroup \\(k\\) has a volume parameter \\(R_k\\) and an area parameter \\(Q_k\\), both "
      + "dimensionless and published with the model.  The molecular volume parameter \\(r_i\\) and area "
      + "parameter \\(q_i\\) are the sums over the molecule's subgroups, weighted by the count "
      + "\\(\\nu_k^{(i)}\\).  The sums assume that the volume and surface of a molecule are those of its "
      + "groups, whatever their arrangement.  The engine reads \\(R_k\\), \\(Q_k\\) and the main group of "
      + "each subgroup from the record parameters/UNIFAC/groups.dat, and the counts from the component's "
      + "own record (the list unifac in its groups block); a subgroup named by a component and outside "
      + "groups.dat stops the run with a message naming it.",
    formula: String.raw`r_i = \sum_k \nu_k^{(i)} R_k \qquad q_i = \sum_k \nu_k^{(i)} Q_k`,
    where: [
      { sym: "r_i", means: "volume parameter of molecule i", unit: "-" },
      { sym: "q_i", means: "area parameter of molecule i", unit: "-" },
      { sym: "\\nu_k^{(i)}", means: "number of subgroups of type k in molecule i", unit: "-" },
      { sym: "R_k", means: "volume parameter of subgroup k", unit: "-" },
      { sym: "Q_k", means: "area parameter of subgroup k", unit: "-" },
    ],
  },
  {
    n: 3,
    title: "Combinatorial part",
    body: "The combinatorial part accounts for the difference in size and shape of the molecules; it holds "
      + "only \\(r_i\\), \\(q_i\\) and the composition, and is independent of temperature.  It is the "
      + "{@uniquac|Staverman-Guggenheim expression}, in the volume fraction \\(\\phi_i\\) and the area fraction "
      + "\\(\\theta_i\\) of each molecule, with a lattice coordination number \\(z = 10\\).  The engine "
      + "evaluates the two ratios \\(\\phi_i/x_i = r_i/\\sum_j x_j r_j\\) and "
      + "\\(\\theta_i/\\phi_i = (q_i/\\sum_j x_j q_j)\\,/\\,(r_i/\\sum_j x_j r_j)\\) directly, so the "
      + "expression is finite at \\(x_i = 0\\) and the value at infinite dilution is computed with the same "
      + "lines as any other.  For molecules of equal \\(r\\) and equal \\(q\\) every term cancels and "
      + "\\(\\ln\\gamma_i^{C} = 0\\).  The engine sets \\(\\ln\\gamma_i^{C} = 0\\) for a component whose "
      + "\\(r_i\\) or \\(q_i\\) is zero.",
    formula: String.raw`\ln\gamma_i^{C} = \ln\frac{\phi_i}{x_i} + \frac{z}{2}\,q_i\,\ln\frac{\theta_i}{\phi_i} + l_i - \frac{\phi_i}{x_i}\sum_j x_j l_j \qquad l_i = \frac{z}{2}\,(r_i - q_i) - (r_i - 1)`,
    where: [
      { sym: "\\phi_i", means: "volume fraction of molecule i: x_i r_i divided by the sum of x_j r_j", unit: "-" },
      { sym: "\\theta_i", means: "area fraction of molecule i: x_i q_i divided by the sum of x_j q_j", unit: "-" },
      { sym: "z", means: "lattice coordination number, 10", unit: "-" },
      { sym: "l_i", means: "bulk factor of molecule i, from r_i and q_i", unit: "-" },
      { sym: "x_j", means: "mole fraction of component j in the liquid", unit: "mol/mol" },
      { sym: "l_j", means: "bulk factor of molecule j", unit: "-" },
    ],
  },
  {
    n: 4,
    title: "Group interaction parameter",
    body: "Subgroups are gathered into main groups: CH3, CH2, CH and C belong to the main group CH2.  "
      + "The energy of interaction between two groups enters through one parameter per ordered pair of "
      + "main groups, \\(a_{mn}\\), in kelvin, with \\(a_{mn} \\neq a_{nm}\\) and \\(a_{mm} = 0\\).  The "
      + "model uses it only in the factor \\(\\Psi_{mn}\\), which is the single place where the "
      + "temperature enters: the parameters themselves are constants.  Two subgroups of one main group "
      + "have \\(\\Psi = 1\\), an athermal pair.  A positive \\(a_{mn}\\) gives \\(\\Psi_{mn} < 1\\), and "
      + "\\(\\Psi_{mn} \\to 1\\) as the temperature rises, so the residual part falls toward zero at high "
      + "temperature.  The engine reads the parameters from the record parameters/UNIFAC/interactions.dat "
      + "and builds the matrix of \\(\\Psi\\) once for each temperature (psiMatrix).",
    formula: String.raw`\Psi_{mn} = \exp\!\left(-\frac{a_{mn}}{T}\right)`,
    where: [
      { sym: "\\Psi_{mn}", means: "interaction factor of group m with group n", unit: "-" },
      { sym: "a_{mn}", means: "interaction parameter of the ordered main-group pair m, n", unit: "K" },
      { sym: "T", means: "absolute temperature", unit: "K" },
    ],
  },
  {
    n: 5,
    title: "Group activity coefficient",
    body: "The mixture is described by its group mole fractions \\(X_m\\): the number of groups of type "
      + "\\(m\\) divided by the number of all groups, each molecule contributing its counts in proportion "
      + "to its mole fraction.  The group area fraction \\(\\Theta_m\\) weights \\(X_m\\) by \\(Q_m\\).  "
      + "The group activity coefficient \\(\\Gamma_k\\) of group \\(k\\) in a solution of groups has the "
      + "form of the UNIQUAC residual term, with \\(\\Theta\\) for the molecular area fraction, \\(\\Psi\\) "
      + "for the molecular interaction factor and \\(Q_k\\) for \\(q_i\\).  It depends on the group "
      + "composition and the temperature, and on the molecules only through the groups they supply: the "
      + "model assigns a group the same behavior in every molecule.  The engine evaluates it in "
      + "lnGammaGroups, with the sum \\(\\sum_n \\Theta_n \\Psi_{nm}\\) formed once for each \\(m\\).",
    formula: String.raw`X_m = \frac{\sum_i \nu_m^{(i)} x_i}{\sum_i \sum_n \nu_n^{(i)} x_i} \qquad \Theta_m = \frac{Q_m X_m}{\sum_n Q_n X_n} \qquad \ln\Gamma_k = Q_k\left[\,1 - \ln\!\Big(\sum_m \Theta_m \Psi_{mk}\Big) - \sum_m \frac{\Theta_m \Psi_{km}}{\sum_n \Theta_n \Psi_{nm}}\right]`,
    where: [
      { sym: "X_m", means: "mole fraction of group m among all groups of the solution", unit: "-" },
      { sym: "\\Theta_m", means: "area fraction of group m", unit: "-" },
      { sym: "\\Gamma_k", means: "activity coefficient of group k in the solution of groups", unit: "-" },
      { sym: "\\nu_m^{(i)}", means: "number of subgroups of type m in molecule i", unit: "-" },
      { sym: "\\nu_n^{(i)}", means: "number of subgroups of type n in molecule i", unit: "-" },
      { sym: "Q_m", means: "area parameter of subgroup m", unit: "-" },
      { sym: "Q_n", means: "area parameter of subgroup n", unit: "-" },
      { sym: "X_n", means: "mole fraction of group n", unit: "-" },
      { sym: "\\Theta_n", means: "area fraction of group n", unit: "-" },
      { sym: "\\Psi_{mk}", means: "interaction factor of group m with group k", unit: "-" },
      { sym: "\\Psi_{km}", means: "interaction factor of group k with group m", unit: "-" },
      { sym: "\\Psi_{nm}", means: "interaction factor of group n with group m", unit: "-" },
    ],
  },
  {
    n: 6,
    title: "Residual part",
    body: "A group in pure liquid \\(i\\) is already in a solution of the groups of \\(i\\), with its own "
      + "group activity coefficient \\(\\Gamma_k^{(i)}\\).  The residual part of \\(\\ln\\gamma_i\\) is the "
      + "change of each of the molecule's groups from that reference to the mixture, summed over the "
      + "groups of the molecule.  The group activity coefficient is therefore evaluated once for the "
      + "group composition of the mixture and once for that of each pure component, at the same "
      + "temperature.  At \\(x_i = 1\\) the two compositions coincide, every bracket is zero and "
      + "\\(\\gamma_i^{R} = 1\\) by construction, as the standard state requires.  A molecule made of "
      + "subgroups of one main group, such as an alkane, has \\(\\ln\\Gamma_k^{(i)} = 0\\) for each of its groups.  The activity "
      + "coefficient is \\(\\gamma_i = \\exp(\\ln\\gamma_i^{C} + \\ln\\gamma_i^{R})\\).",
    formula: String.raw`\ln\gamma_i^{R} = \sum_k \nu_k^{(i)}\left[\,\ln\Gamma_k - \ln\Gamma_k^{(i)}\right]`,
    where: [
      { sym: "\\Gamma_k^{(i)}", means: "activity coefficient of group k in pure liquid i", unit: "-" },
    ],
  },
  {
    n: 7,
    title: "Activity coefficient at infinite dilution",
    defines: [
      { id: "infinite-dilution-activity-coefficient", name: "Activity coefficient at infinite dilution", terms: ["activity coefficient at infinite dilution", "activity coefficients at infinite dilution", "infinite-dilution activity coefficient", "infinite-dilution activity coefficients"] },
    ],
    body: "The activity coefficient at infinite dilution \\(\\gamma_i^{\\infty}\\) is the limit of "
      + "\\(\\gamma_i\\) as \\(x_i \\to 0\\): one molecule of \\(i\\) surrounded by the other component.  "
      + "It is the largest departure from ideality of the pair for a system with positive deviations, and "
      + "the quantity that sets the {@relative-volatility|relative volatility} at the ends of a column and the {@henry-law|Henry constant} of "
      + "a dilute solute.  The engine evaluates the model at \\(x_i = 0\\) itself; the two ends of the "
      + "scan are the two values of the pair.",
    formula: String.raw`\gamma_i^{\infty} = \lim_{x_i \to 0} \gamma_i`,
    where: [
      { sym: "\\gamma_i^{\\infty}", means: "activity coefficient of component i at infinite dilution", unit: "-" },
    ],
  },
  {
    n: 8,
    title: "Unlisted parameters",
    body: "The published table holds an interaction parameter for part of the main-group pairs.  For a "
      + "pair it lacks, the engine takes \\(a_{mn} = 0\\), hence \\(\\Psi_{mn} = 1\\): that pair of groups "
      + "is athermal, while the combinatorial part and every other group pair keep their values.  The "
      + "engine states the approximation once, when the model is built, naming the pairs and the "
      + "components that carry them, and records it as an advisory of the run.  A fitted binary model "
      + "that lacks its pair is a different case: there the remedy is a regression of data for that pair, "
      + "while an unlisted group pair is a gap of the published table, closed only by a new, named "
      + "parameter set.  A component whose record declares no groups stops the run with a message "
      + "naming it.  Where the case authorizes the approximation, such a component is given "
      + "\\(\\gamma = 1\\) and the others are evaluated at the composition restricted to the components "
      + "with groups and renormalized, which keeps the model consistent with the {@gibbs-duhem|Gibbs-Duhem} relation.",
  },
];

export const UNIFAC_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-predictive", steps: [1, 5],
    q: "Which inputs does UNIFAC need for a binary pair whose mixture was never measured?",
    options: [
      "A pair of parameters fitted to the pure-component properties",
      "The interaction parameters of the most similar molecule pair",
      "The group counts of the two molecules, and the tables of group parameters and of main-group interaction parameters",
      "None: the mixture is taken as ideal",
    ],
    correct: 2,
    feedback: "The liquid is treated as a solution of groups, and the interaction table is indexed by main "
      + "group.  Any molecule whose groups and group pairs are in the tables is priced from them.",
  },
  {
    id: "temperature-entry", steps: [4],
    q: "Where does temperature enter the UNIFAC activity coefficient?",
    options: [
      "In the combinatorial part, through the molecular sizes",
      "Through the group volumes R_k, fitted at each temperature",
      "Only through the factor Psi = exp(-a/T); the interaction parameters are constants",
      "Through tau and again through exp(-alpha tau), as in NRTL",
    ],
    correct: 2,
    feedback: "One parameter a_mn per ordered main-group pair, independent of temperature, enters in one "
      + "exponential.  The combinatorial part holds r, q and the composition only.",
  },
  {
    id: "pure-limit", steps: [6],
    q: "Why is the residual part of ln gamma_i exactly zero for pure component i?",
    options: [
      "The combinatorial part cancels it",
      "The group activity coefficient is evaluated for the mixture and for pure i, and the two group compositions coincide at x_i = 1",
      "The interaction parameters vanish at x = 1",
      "The residual part is defined for mixtures only",
    ],
    correct: 1,
    feedback: "The residual part is the change of each group from its state in pure i to its state in the "
      + "mixture.  At x_i = 1 the two states are the same and every bracket is zero.",
  },
  {
    id: "unpublished-pair", steps: [8],
    q: "A main-group pair is outside the published table and the engine takes its parameter as 0. What follows for the model?",
    options: [
      "The whole mixture becomes ideal",
      "That group pair becomes athermal (Psi = 1); the combinatorial part and the other group pairs keep their values",
      "The calculation stops with an error at the first such pair",
      "The pair is replaced by the nearest published pair",
    ],
    correct: 1,
    feedback: "a = 0 gives Psi = 1 for that pair only.  The engine runs, and states the pairs and the "
      + "components that carry them once, when the model is built.",
  },
];

export const UNIFAC_LIMITS: readonly LessonLimit[] = [
  {
    id: "group-additivity",
    title: "Group additivity",
    body: "A group is assigned the same parameters in every molecule.  Two isomers with the same list of "
      + "groups are the same molecule to the model and receive the same activity coefficients.",
  },
  {
    id: "proximity",
    title: "Proximity effects",
    body: "Groups close enough on a molecule to alter each other (two polar groups on adjacent carbons, a "
      + "group next to a ring) depart from additivity; the model then errs by an amount that its "
      + "parameters hold no information about.  Small first members of a family are often given a "
      + "subgroup of their own for this reason (water, methanol).",
  },
  {
    id: "temperature",
    title: "Temperature dependence",
    body: "The interaction parameters are constants, so the temperature dependence of the activity "
      + "coefficient is that of one exponential.  The {@excess-enthalpy|excess enthalpy}, which is the temperature "
      + "derivative, is represented poorly, and an extrapolation far from the temperatures of the data "
      + "behind the table carries that error.",
  },
  {
    id: "table",
    title: "Parameter table",
    body: "The engine's table is the original UNIFAC table for vapor-liquid equilibrium (the record's "
      + "header names its source).  Liquid-liquid equilibrium is a different use of the same equations, "
      + "for which the vapor-liquid parameters are a weak basis.",
  },
  {
    id: "accuracy",
    title: "Accuracy relative to a fitted model",
    body: "A prediction uses no data of the pair.  A model fitted to measurements of the pair reproduces "
      + "them more closely within their range; the prediction is the estimate available before such "
      + "measurements exist, and is replaced when they do.",
  },
];
