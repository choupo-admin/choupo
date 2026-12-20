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
  The text of the chapter "Local-composition models" (tool local-composition;
  C535, docs/design/c535-handbook-chapter.md): the opening paragraph, one step
  per quantity or model, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/thermo/activityCoefficient/{Wilson,NRTL,UNIQUAC}.cpp (function gamma)
  and src/thermo/ApproximationAuthorisation.H; where the textbook form
  differs, both are given and named.  The worked examples and the figure are
  in LocalCompositionTool.tsx; their arithmetic in localCompositionBench.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const LC_OPENING = "A local-composition model gives the activity coefficients \\(\\gamma_i\\) of a liquid "
  + "mixture from an expression for the molar excess Gibbs energy \\(g^E\\) in which the composition around a "
  + "molecule differs from the bulk composition by a Boltzmann factor of an interaction energy.  The Wilson "
  + "equation (1964), NRTL (Renon and Prausnitz, 1968) and UNIQUAC (Abrams and Prausnitz, 1975) are three such "
  + "expressions.  Each takes two energy parameters per binary pair, fitted to phase-equilibrium measurements of "
  + "that pair; NRTL adds a non-randomness parameter \\(\\alpha\\) per pair, and UNIQUAC a volume parameter "
  + "\\(r\\) and an area parameter \\(q\\) per pure component.  A multicomponent mixture is computed from its "
  + "binary pairs.  The Wilson equation gives a Gibbs energy of mixing that is convex at every composition and "
  + "therefore describes one liquid phase only; NRTL and UNIQUAC also describe two.  The figure is the engine's "
  + "evaluation of the three models for acetone (1) + methanol (2) with the catalogue's parameters, which were "
  + "regressed to the same bubble-temperature measurements.";

export const LC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Activity coefficient and excess Gibbs energy",
    body: "The {@activity-coefficient|activity coefficients} of a mixture are the {@partial-molar-property|partial molar properties} of one function, the "
      + "molar excess Gibbs energy \\(g^E\\) (J/mol): a model of the liquid is an expression for "
      + "\\(g^E(T, x)\\), and its \\(\\gamma_i\\) follow by differentiation, which makes them satisfy the "
      + "{@gibbs-duhem|Gibbs-Duhem} equation \\(\\sum_i x_i\\,d\\ln\\gamma_i = 0\\) at constant temperature and pressure.  In "
      + "the three models of this chapter \\(g^E\\) depends on temperature and composition only; the pressure "
      + "of the state is declared and leaves \\(\\gamma_i\\) unchanged.  The engine publishes \\(\\gamma_i\\) as "
      + "the property gamma_<component> of its property operations; each curve of the figure is one "
      + "propertyScan1D operation over 21 liquid compositions at the temperature set.  The temperature control "
      + "re-runs the engine; the composition control selects a row of the run in hand.",
  },
  {
    n: 2,
    title: "Local composition",
    body: "In an ideal solution the neighbours of a molecule are a random sample of the mixture and a contact "
      + "between unlike molecules has the energy of a contact between like ones.  A regular solution keeps the "
      + "random sample and gives unlike contacts their own energy.  A local-composition model lets the energy "
      + "bias the sample: around a central molecule \\(i\\) the local mole fraction \\(x_{ji}\\) of species "
      + "\\(j\\) differs from the bulk \\(x_j\\), and the ratio of the two species in that neighbourhood is the "
      + "bulk ratio multiplied by a Boltzmann factor of the difference between the energy \\(g_{ji}\\) of a "
      + "\\(j\\)-\\(i\\) contact and the energy \\(g_{ii}\\) of an \\(i\\)-\\(i\\) contact.  Only differences of "
      + "energy enter; an absolute contact energy is never needed.  The three models differ in the quantity "
      + "that is weighted and in the excess function built on it.  Wilson weights volume fractions and inserts "
      + "them in the Flory-Huggins {@entropy|entropy} of mixing.  NRTL weights mole fractions, multiplies the energy "
      + "difference by a non-randomness parameter \\(\\alpha\\), and sums the energies of two kinds of cell.  "
      + "UNIQUAC weights area fractions and adds the result to a combinatorial term for molecular size and "
      + "shape.  The relation assumes that one average neighbourhood represents each species and that the "
      + "energy of a neighbourhood is a sum of pair contributions.",
    formula: String.raw`\frac{x_{ji}}{x_{ii}} = \frac{x_j}{x_i}\,\exp\!\left(-\frac{g_{ji}-g_{ii}}{RT}\right)`,
    where: [
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
      { sym: "R", means: "gas constant, 8.314462618 in the engine", unit: "J/(mol K)" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "x_{ji}", means: "local mole fraction of j around a central molecule i", unit: "mol/mol" },
      { sym: "x_{ii}", means: "local mole fraction of i around a central molecule i", unit: "mol/mol" },
      { sym: "x_j", means: "bulk mole fraction of j", unit: "mol/mol" },
      { sym: "g_{ji}", means: "molar energy of a j-i contact", unit: "J/mol" },
      { sym: "g_{ii}", means: "molar energy of an i-i contact", unit: "J/mol" },
    ],
  },
  {
    n: 3,
    title: "Wilson equation",
    defines: [
      { id: "wilson-equation", name: "Wilson equation",
        terms: ["Wilson equation", "Wilson"],
        not: ["Wilson.cpp", "parameters/Wilson", "Wilson and Geankoplis"] },
    ],
    body: "Wilson's excess Gibbs energy is \\(g^E/RT = -\\sum_i x_i \\ln \\sum_j x_j \\Lambda_{ij}\\).  Each "
      + "ordered pair has one coefficient \\(\\Lambda_{ij}\\), the product of a ratio of liquid molar volumes "
      + "and a Boltzmann factor of the energy \\(A_{ij}\\) (\\(\\lambda_{ij} - \\lambda_{ii}\\) in Wilson's "
      + "notation); \\(\\Lambda_{ii} = 1\\) and in general \\(A_{ij} \\neq A_{ji}\\).  A binary pair has two "
      + "adjustable parameters, \\(A_{12}\\) and \\(A_{21}\\); the volumes are pure-component data.  The "
      + "textbook form takes \\(V_i\\) at the temperature of the mixture.  The engine (Wilson.cpp) reads "
      + "\\(V_i\\) from the component record's Vliq, the molar volume of the pure liquid at 25 °C, and holds it "
      + "at that value at every temperature, the convention under which the catalogue's pairs were regressed; "
      + "\\(A_{ij}\\) is a constant, so the temperature dependence of \\(\\gamma_i\\) is that of "
      + "\\(\\exp(-A_{ij}/RT)\\) alone.  A component that states its volume at another temperature (VliqT "
      + "other than 298.15 K), or a Vliq that is zero or negative, stops the run with the component named.  "
      + "The equation is valid for one liquid phase at low to moderate pressure, within the temperature span "
      + "of the pair's data; outside the span a record declares, the engine announces the pair and changes "
      + "nothing in the number.",
    formula: String.raw`\Lambda_{ij} = \frac{V_j}{V_i}\,\exp\!\left(-\frac{A_{ij}}{RT}\right) \qquad \ln\gamma_i = 1 - \ln\sum_j x_j\Lambda_{ij} - \sum_k \frac{x_k\Lambda_{ki}}{\sum_j x_j\Lambda_{kj}}`,
    where: [
      { sym: "R", means: "gas constant, 8.314462618 in the engine", unit: "J/(mol K)" },
      { sym: "\\gamma_i", means: "activity coefficient of component i, pure-liquid standard state" },
      { sym: "\\Lambda_{ij}", means: "Wilson coefficient of the ordered pair i, j; 1 for i = j" },
      { sym: "V_i", means: "molar volume of pure liquid i at 25 °C (the record's Vliq)", unit: "m3/mol" },
      { sym: "V_j", means: "molar volume of pure liquid j at 25 °C", unit: "m3/mol" },
      { sym: "A_{ij}", means: "energy parameter of the ordered pair, constant in temperature", unit: "J/mol" },
      { sym: "x_k", means: "mole fraction of component k in the liquid", unit: "mol/mol" },
      { sym: "\\Lambda_{ki}", means: "Wilson coefficient of the ordered pair k, i" },
      { sym: "\\Lambda_{kj}", means: "Wilson coefficient of the ordered pair k, j" },
    ],
  },
  {
    n: 4,
    title: "NRTL equation",
    defines: [
      { id: "nrtl", name: "NRTL equation",
        terms: ["NRTL"] },
    ],
    body: "The non-random two-liquid equation has \\(g^E/RT = \\sum_i x_i\\,(\\sum_j \\tau_{ji} G_{ji} x_j) / "
      + "(\\sum_k G_{ki} x_k)\\).  Each ordered pair has a dimensionless energy \\(\\tau_{ij}\\) and a weight "
      + "\\(G_{ij} = \\exp(-\\alpha_{ij}\\tau_{ij})\\); \\(\\tau_{ii} = 0\\) and \\(G_{ii} = 1\\).  The textbook "
      + "form is \\(\\tau_{ij} = (g_{ij} - g_{jj})/RT\\).  The engine (NRTL.cpp) evaluates "
      + "\\(\\tau_{ij} = a_{ij} + b_{ij}/T\\): \\(b_{ij}\\) (K) is the textbook energy difference divided by "
      + "\\(R\\), and \\(a_{ij}\\) is a temperature-independent term a regression may add; with "
      + "\\(a_{ij} = 0\\) the two forms are the same.  The non-randomness parameter \\(\\alpha\\) is one number "
      + "per pair, \\(\\alpha_{ij} = \\alpha_{ji}\\); Renon and Prausnitz recommend values between 0.20 and "
      + "0.47 by class of mixture, and it is often fixed (0.3 in the catalogue's record of the example pair) while "
      + "the two energies are fitted.  At \\(\\alpha = 0\\) the weights are 1, the neighbourhood is random, and a "
      + "binary reduces to \\(\\ln\\gamma_1 = x_2^2\\,(\\tau_{12} + \\tau_{21})\\), the two-suffix Margules "
      + "equation.  With \\(\\alpha > 0\\) and large positive \\(\\tau\\) the Gibbs energy of mixing acquires "
      + "a concave region, so the equation represents partial miscibility.  Validity is that of the pair's "
      + "data: the temperature dependence is the form \\(a + b/T\\) and nothing else.",
    formula: String.raw`\tau_{ij} = a_{ij} + \frac{b_{ij}}{T} \qquad G_{ij} = \exp(-\alpha_{ij}\,\tau_{ij}) \qquad \ln\gamma_i = \frac{\sum_j \tau_{ji}G_{ji}x_j}{\sum_k G_{ki}x_k} + \sum_j \frac{x_j G_{ij}}{\sum_k G_{kj}x_k}\left(\tau_{ij} - \frac{\sum_k \tau_{kj}G_{kj}x_k}{\sum_k G_{kj}x_k}\right)`,
    derivation: [
      { step: "For two components the sums reduce to the binary form.",
        eq: String.raw`\ln\gamma_1 = x_2^{2}\left[\tau_{21}\left(\frac{G_{21}}{x_1 + x_2 G_{21}}\right)^{2} + \frac{\tau_{12}\,G_{12}}{(x_2 + x_1 G_{12})^{2}}\right]` },
    ],
    where: [
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "\\gamma_i", means: "activity coefficient of component i, pure-liquid standard state" },
      { sym: "\\tau_{ij}", means: "dimensionless interaction energy of the ordered pair i, j; 0 for i = j" },
      { sym: "a_{ij}", means: "temperature-independent part of the interaction energy" },
      { sym: "b_{ij}", means: "energy difference of the pair divided by R", unit: "K" },
      { sym: "G_{ij}", means: "weight of the ordered pair i, j; 1 for i = j" },
      { sym: "\\alpha_{ij}", means: "non-randomness parameter of the pair, the same in both orders" },
      { sym: "\\tau_{ji}", means: "dimensionless interaction energy of the ordered pair j, i" },
      { sym: "G_{ji}", means: "weight of the ordered pair j, i" },
      { sym: "G_{ki}", means: "weight of the ordered pair k, i" },
      { sym: "\\gamma_1", means: "activity coefficient of component 1 of the binary; that of component 2 follows by exchanging the indices" },
      { sym: "x_1", means: "liquid mole fraction of component 1", unit: "mol/mol" },
      { sym: "x_2", means: "liquid mole fraction of component 2", unit: "mol/mol" },
      { sym: "\\tau_{12}", means: "dimensionless interaction energy of 1 with 2" },
      { sym: "\\tau_{21}", means: "dimensionless interaction energy of 2 with 1" },
      { sym: "G_{12}", means: "weight of 1 with 2" },
      { sym: "G_{21}", means: "weight of 2 with 1" },
      { sym: "\\tau_{kj}", means: "dimensionless interaction energy of the ordered pair k, j" },
      { sym: "G_{kj}", means: "weight of the ordered pair k, j" },
    ],
    note: "A mixture that declares ternary terms is evaluated by an extended form (NRTL.cpp, gammaTernary); "
      + "the binary of this chapter declares none.",
  },
  {
    n: 5,
    title: "UNIQUAC equation",
    defines: [
      { id: "uniquac", name: "UNIQUAC equation",
        terms: ["UNIQUAC", "Staverman-Guggenheim"],
        not: ["UNIQUAC.cpp", "parameters/UNIQUAC"] },
    ],
    body: "The universal quasi-chemical equation (UNIQUAC) writes \\(\\ln\\gamma_i\\) as the sum of a combinatorial "
      + "part, which depends on the sizes and shapes of the molecules alone, and a residual part, which "
      + "carries the energies.  Each pure component has a volume parameter \\(r_i\\) and an area parameter "
      + "\\(q_i\\) (van der Waals volume and surface area relative to a reference segment), from which the "
      + "segment fraction \\(\\phi_i\\) and the area fraction \\(\\theta_i\\) follow.  The combinatorial part "
      + "is the Staverman-Guggenheim expression with lattice coordination number \\(z\\); the engine "
      + "(UNIQUAC.cpp) fixes \\(z = 10\\) and evaluates the part through the ratios "
      + "\\(\\phi_i/x_i = r_i/\\sum_j r_j x_j\\) and \\(\\theta_i/\\phi_i\\), which stay finite at "
      + "\\(x_i = 0\\) and give the infinite-dilution value there.  The residual part weights area fractions "
      + "with \\(\\tau_{ij}\\); \\(\\tau_{ii} = 1\\).  The textbook form is "
      + "\\(\\tau_{ij} = \\exp[-(u_{ij} - u_{jj})/RT]\\).  The engine evaluates "
      + "\\(\\tau_{ij} = \\exp[-(a_{ij} + b_{ij}T + c_{ij}T^2)/T]\\): \\(a_{ij}\\) (K) is the textbook energy "
      + "difference divided by \\(R\\); \\(b_{ij}\\) and \\(c_{ij}\\) are optional terms of a regression, and "
      + "with both zero the two forms are the same.  The engine reads \\(r_i\\) and \\(q_i\\) from the "
      + "uniquac block of the component record.  A binary pair has two adjustable parameters; because "
      + "\\(r\\) and \\(q\\) belong to the molecule and the energies to pairs of surfaces, the same "
      + "expression written for functional groups is {@unifac|UNIFAC}.  UNIQUAC represents one or two liquid phases.",
    derivation: [
      { step: "Segment and area fractions of component i.",
        eq: String.raw`\phi_i = \frac{r_i x_i}{\sum_j r_j x_j} \qquad \theta_i = \frac{q_i x_i}{\sum_j q_j x_j}` },
      { step: "Bulk factor of component i.",
        eq: String.raw`l_i = \frac{z}{2}\,(r_i - q_i) - (r_i - 1)` },
      { step: "Combinatorial part (Staverman-Guggenheim).",
        eq: String.raw`\ln\gamma_i^C = \ln\frac{\phi_i}{x_i} + \frac{z}{2}\,q_i \ln\frac{\theta_i}{\phi_i} + l_i - \frac{\phi_i}{x_i}\sum_j x_j l_j` },
      { step: "Residual part.",
        eq: String.raw`\ln\gamma_i^R = q_i\left[1 - \ln\sum_j \theta_j\tau_{ji} - \sum_j \frac{\theta_j\tau_{ij}}{\sum_k \theta_k\tau_{kj}}\right]` },
    ],
    formula: String.raw`\ln\gamma_i = \ln\gamma_i^C + \ln\gamma_i^R \qquad \tau_{ij} = \exp\!\left(-\frac{a_{ij} + b_{ij}T + c_{ij}T^2}{T}\right)`,
    where: [
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "\\gamma_i", means: "activity coefficient of component i, pure-liquid standard state" },
      { sym: "\\phi_i", means: "segment (volume) fraction of component i" },
      { sym: "r_i", means: "volume parameter of molecule i" },
      { sym: "r_j", means: "volume parameter of molecule j" },
      { sym: "\\theta_i", means: "area fraction of component i" },
      { sym: "q_i", means: "area parameter of molecule i" },
      { sym: "q_j", means: "area parameter of molecule j" },
      { sym: "l_i", means: "bulk factor of component i" },
      { sym: "l_j", means: "bulk factor of component j" },
      { sym: "z", means: "lattice coordination number, 10 in the engine" },
      { sym: "\\gamma_i^C", means: "combinatorial part of the activity coefficient" },
      { sym: "\\gamma_i^R", means: "residual part of the activity coefficient" },
      { sym: "\\theta_j", means: "area fraction of component j" },
      { sym: "\\theta_k", means: "area fraction of component k" },
      { sym: "c_{ij}", means: "quadratic temperature term of the pair's energy", unit: "1/K" },
    ],
    note: "In UNIQUAC a_ij is in kelvin and b_ij is dimensionless; in NRTL a_ij is dimensionless and b_ij is "
      + "in kelvin.  The two records share the key names and differ in their meaning.",
  },
  {
    n: 6,
    title: "Liquid-liquid separation",
    body: "At constant temperature and pressure a binary liquid of composition \\(x_1\\) is stable as one "
      + "phase where the molar Gibbs energy of mixing \\(g^M\\) is convex in \\(x_1\\); where the second "
      + "derivative is negative the liquid separates into two phases whose compositions lie on a common "
      + "tangent.  With \\(g^M/RT = \\sum_i x_i \\ln(x_i\\gamma_i)\\), the criterion is a property of the "
      + "activity model.  For the Wilson equation the second derivative is a sum of two squares divided by "
      + "the mole fractions, positive for every positive \\(\\Lambda_{12}\\) and \\(\\Lambda_{21}\\): the "
      + "equation gives one liquid phase at every composition and for every pair of parameters, and a "
      + "regression of Wilson parameters to a partially miscible pair returns a miscible liquid.  NRTL (with "
      + "\\(\\alpha > 0\\)) and UNIQUAC admit a negative second derivative and are the models to fit where "
      + "two liquids occur.  The catalogue's Wilson record of the example pair states the property.",
    derivation: [
      { step: "Gibbs energy of mixing of a Wilson binary.",
        eq: String.raw`\frac{g^M}{RT} = x_1\ln x_1 + x_2\ln x_2 - x_1\ln(x_1 + \Lambda_{12}x_2) - x_2\ln(x_2 + \Lambda_{21}x_1)` },
      { step: "Its second derivative, with x_2 = 1 − x_1.",
        eq: String.raw`\frac{\partial^2 (g^M/RT)}{\partial x_1^2} = \frac{1}{x_1}\left(\frac{\Lambda_{12}}{x_1 + \Lambda_{12}x_2}\right)^2 + \frac{1}{x_2}\left(\frac{\Lambda_{21}}{x_2 + \Lambda_{21}x_1}\right)^2` },
    ],
    formula: String.raw`\frac{\partial^2 (g^M/RT)}{\partial x_1^2} > 0 \quad \text{one liquid phase is stable at } x_1`,
    where: [
      { sym: "R", means: "gas constant, 8.314462618 in the engine", unit: "J/(mol K)" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "g^M", means: "molar Gibbs energy of mixing of the liquid", unit: "J/mol" },
      { sym: "x_1", means: "mole fraction of component 1 in the liquid", unit: "mol/mol" },
      { sym: "x_2", means: "mole fraction of component 2 in the liquid", unit: "mol/mol" },
      { sym: "\\Lambda_{12}", means: "Wilson coefficient of the ordered pair 1, 2" },
      { sym: "\\Lambda_{21}", means: "Wilson coefficient of the ordered pair 2, 1" },
    ],
  },
  {
    n: 7,
    title: "Pair without parameters",
    body: "A model evaluated for a mixture needs the parameters of every binary pair in it.  The engine looks "
      + "for a pair in the case, then in the curated catalogue, then in the user's local data.  For a pair "
      + "found in none of them it substitutes a neutral value, by the same route in the three models: in "
      + "Wilson \\(\\Lambda_{ij} = \\Lambda_{ji} = 1\\), assigned directly; in NRTL "
      + "\\(\\tau_{ij} = \\tau_{ji} = 0\\) with \\(\\alpha = 0.3\\), so that \\(G = 1\\); in UNIQUAC "
      + "\\(a = b = c = 0\\), so that \\(\\tau = 1\\).  As a binary on its own the substituted pair is an "
      + "ideal solution in Wilson and in NRTL, \\(\\gamma_i = 1\\).  In UNIQUAC the residual part vanishes "
      + "and the combinatorial part remains: the pair is athermal, with \\(\\gamma_i = \\gamma_i^C\\).  In "
      + "a multicomponent mixture the substituted pair contributes its neutral value while the pairs its two "
      + "components form with the others keep their parameters, so their activity coefficients differ from 1.  "
      + "The Wilson substitution is \\(\\Lambda = 1\\) and is distinct from \\(A_{ij} = 0\\), which leaves "
      + "the volume ratio in \\(\\Lambda_{ij}\\) (Example 6).  The substitution is a statement about the case "
      + "and is authorised there: it proceeds for the pairs the case lists in the approximations block of "
      + "its thermoPhysPropDict, each one announced in the log and recorded in the result; for a case that "
      + "was read and authorises none, the engine stops with the pair named "
      + "(thermo/ApproximationAuthorisation.H).",
  },
  {
    n: 8,
    title: "Choice of model",
    body: "For a pair with phase-equilibrium data and one liquid phase, the three equations represent the "
      + "data to a similar accuracy, each with two fitted energies; the Wilson equation needs only the "
      + "liquid molar volumes besides.  For a pair with two liquid phases the choice is NRTL or UNIQUAC.  "
      + "For a mixture of molecules of very different size UNIQUAC carries the size effect in its "
      + "combinatorial part, where Wilson carries it in the volume ratio and NRTL in the fitted energies.  Models fitted to the "
      + "same measurements agree where the measurements constrain them and separate where they extrapolate: "
      + "in composition towards infinite dilution, in temperature outside the fitted span, and in any "
      + "property other than the one fitted (a heat of mixing computed from parameters fitted to bubble "
      + "temperatures is an extrapolation).  For a pair with parameters in none of the three, the fitted "
      + "models give the neutral value of the preceding section; a group-contribution model (UNIFAC), a "
      + "surface-charge model ({@cosmo-sac|COSMO-SAC}) or an {@equation-of-state|equation of state} with a predictive mixing rule then "
      + "supplies an estimate, at an accuracy below that of a fitted pair.",
  },
];

export const LC_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-assumptions", steps: [2],
    q: "Which two assumptions about the neighbours of a molecule define an ideal solution?",
    options: [
      "Neighbours drawn at random from the bulk composition, and a like contact costing the same energy as an unlike one",
      "A fixed temperature and pressure",
      "Molecules of zero size and zero volume",
      "A single phase and a single component",
    ],
    correct: 0,
    feedback: "A regular solution keeps the random neighbours and gives unlike contacts their own energy; a "
      + "local-composition model lets the energy bias the neighbourhood as well (Local composition).",
  },
  {
    id: "boltzmann", steps: [2],
    q: "What weights the neighbourhood of a molecule in a local-composition model?",
    options: [
      "A Boltzmann factor of the difference between the energy of a j-i contact and that of an i-i contact",
      "The molar mass",
      "The critical temperature",
      "The vapour pressure",
    ],
    correct: 0,
    feedback: "The ratio of the two species around a central molecule is the bulk ratio multiplied by the "
      + "exponential of minus the energy difference over RT (Local composition).",
  },
  {
    id: "wilson", steps: [3],
    q: "Which two factors make up the Wilson coefficient Λ of an ordered pair?",
    options: [
      "The ratio of the liquid molar volumes and a Boltzmann factor of the pair's energy parameter",
      "The enthalpy and the entropy of mixing",
      "The pressure and the temperature",
      "The activity and the fugacity",
    ],
    correct: 0,
    feedback: "Λ_ij = (V_j/V_i) exp(−A_ij/RT): two fitted energies per binary pair and the molar volumes of "
      + "the pure liquids, which the engine reads at 25 °C (Wilson equation).",
  },
  {
    id: "nrtl-alpha", steps: [4],
    q: "What is the role of the non-randomness parameter α in NRTL?",
    options: [
      "It multiplies the dimensionless energy in the weight G = exp(−ατ); at α = 0 the neighbourhood is random",
      "It is the ratio of the two vapour pressures",
      "It counts the molecules in a cell",
      "It is the coordination number of the lattice",
    ],
    correct: 0,
    feedback: "At α = 0 every weight is 1 and a binary reduces to the two-suffix Margules equation; "
      + "recommended values lie between 0.20 and 0.47 (NRTL equation).",
  },
  {
    id: "uniquac", steps: [5],
    q: "Into which two parts does UNIQUAC divide the logarithm of an activity coefficient?",
    options: [
      "A combinatorial part for molecular size and shape, and a residual part for the interaction energies",
      "A liquid part and a vapour part",
      "A part per component and a part per phase",
      "A temperature part and a pressure part",
    ],
    correct: 0,
    feedback: "The combinatorial part uses the pure-component parameters r and q alone; the residual part "
      + "carries the two fitted energies of each pair (UNIQUAC equation).",
  },
];

export const LC_LIMITS: readonly LessonLimit[] = [
  {
    id: "binary-parameters",
    title: "Binary parameters and their temperature span",
    body: "The parameters of a pair are a fit to measurements of that pair over a range of temperature and "
      + "composition.  Inside the range the models interpolate; outside it they extrapolate by their own "
      + "temperature form.  A catalogue record declares its span, and the engine announces a pair used "
      + "outside it.",
  },
  {
    id: "example-records",
    title: "Records of the example pair",
    body: "The three acetone + methanol records are regressions made by the engine's curation pipeline to "
      + "bubble temperatures from the open literature, promoted automatically and graded on the points they "
      + "were fitted to; each record states that a human review is pending, and the engine repeats it in "
      + "every run that reads the record.  Agreement between the three curves is agreement between three "
      + "fits to the same points.",
  },
  {
    id: "wilson-volumes",
    title: "Molar volumes at 25 °C in the Wilson equation",
    body: "The engine holds the liquid molar volumes at their 25 °C values.  Parameters regressed with "
      + "temperature-dependent volumes are a different pair and reproduce their source only under the "
      + "convention they were fitted with.",
  },
  {
    id: "vapour-phase",
    title: "Vapour phase and pressure",
    body: "An activity-coefficient model describes the liquid.  A phase-equilibrium calculation adds the "
      + "vapour pressures of the pure components and a model of the vapour; the chapter's run declares an "
      + "ideal-gas vapour, which its three scans leave unused.  At high pressure, or near the {@critical-point|critical "
      + "point} of a component, an equation of state for both phases is the appropriate formulation.",
  },
  {
    id: "other-mixtures",
    title: "Electrolytes, associating vapours and polymers",
    body: "The three equations are written for molecular species.  Dissolved salts need a long-range "
      + "electrostatic term ({@pitzer-equations|Pitzer}, electrolyte NRTL); a carboxylic acid dimerises in the vapour, which is "
      + "a correction to the vapour model; a polymer solution needs a free-volume term beyond the "
      + "combinatorial part given here.",
  },
];
