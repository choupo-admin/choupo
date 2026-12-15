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
  cosmoSacTheoryLesson -- the text of the chapter COSMO-SAC (tool
  `cosmo-sac-theory`), a handbook chapter (C535): one section per quantity,
  each relation stated as src/thermo/activityCoefficient/CosmoSac.cpp
  evaluates it.

  The numbers of the worked examples are in CosmoSacTheoryTool.tsx: gamma is
  the engine's (a scan run in the browser); the intermediates are the page's
  arithmetic on the record's own profiles and on the constants read from the
  engine source (cosmoSacHand.ts).  This file types no number of either.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const COSMO_OPENING = "COSMO-SAC estimates the activity coefficient \\(\\gamma_i\\) of each component of a "
  + "liquid mixture from the screening charge density on the surface of its molecules, a property of the "
  + "pure molecule obtained from a quantum-chemistry calculation.  The surface of molecule \\(i\\) is "
  + "described by its area \\(A_i\\), its volume \\(V_i\\) and its \\(\\sigma\\)-profile \\(p_i(\\sigma)\\), "
  + "the fraction of the surface that carries each charge density \\(\\sigma\\).  Contact between two "
  + "surface segments costs an exchange energy that depends on the two charge densities; the activity of "
  + "a segment in the liquid follows from an implicit equation over the profile of the whole mixture.  "
  + "The activity coefficient is the sum of a residual part, the free energy of moving the segments of "
  + "molecule \\(i\\) from the pure liquid into the mixture, and a combinatorial part for differences of "
  + "size and shape: \\(\\ln\\gamma_i = \\ln\\gamma_i^{C} + \\ln\\gamma_i^{R}\\).  No parameter is fitted to "
  + "the mixture; two universal constants (\\(a_{eff}\\) and \\(c_{HB}\\)) were regressed once on many "
  + "systems, and the others come from COSMO-RS or are conventions.  The figure below is computed "
  + "by the engine with its COSMO-SAC model for ethanol and water at the temperature set.";

export const COSMO_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Activity coefficient from surface contacts",
    body: "The {@activity-coefficient|activity coefficient} \\(\\gamma_i\\) of component \\(i\\) is the ratio of its activity to its "
      + "mole fraction \\(x_i\\) in the liquid (dimensionless); the pure liquid at the same temperature is "
      + "the standard state, so \\(\\gamma_i \\to 1\\) as \\(x_i \\to 1\\).  COSMO-SAC writes its logarithm as "
      + "a combinatorial part and a residual part.  The inputs are the temperature, the composition and, for "
      + "each component, the area, the volume and the \\(\\sigma\\)-profile of one parameter set; the "
      + "model uses neither a binary parameter nor a group table.  The engine class is CosmoSac "
      + "(src/thermo/activityCoefficient/CosmoSac.cpp).  Its result depends on the temperature and the "
      + "liquid composition and is independent of pressure.  The figure is one run of the engine: the "
      + "operation propertyScan1D evaluates \\(\\gamma_1\\) and \\(\\gamma_2\\) at 41 compositions from "
      + "\\(x_1 = 0\\) to 1.",
    formula: String.raw`\ln\gamma_i = \ln\gamma_i^{C} + \ln\gamma_i^{R}`,
    where: [
      { sym: "\\gamma_i", means: "activity coefficient of component i in the liquid", unit: "-" },
      { sym: "\\gamma_i^{C}", means: "combinatorial part: molecular size and shape", unit: "-" },
      { sym: "\\gamma_i^{R}", means: "residual part: contacts between surface segments", unit: "-" },
    ],
  },
  {
    n: 2,
    title: "Screening charge density and the sigma-profile",
    body: "A quantum-chemistry calculation places the molecule in a perfect conductor, which screens its "
      + "charge exactly, and gives the screening charge density \\(\\sigma\\) at each point of the cavity "
      + "surface, in \\(\\mathrm{e}/\\text{Å}^2\\).  The geometry is discarded and the statistics are kept: "
      + "the profile \\(p_i(\\sigma)\\) is the fraction of the surface of molecule \\(i\\) whose charge "
      + "density lies in the bin of \\(\\sigma\\).  The grid has 51 bins from \\(-0.025\\) to \\(+0.025\\) "
      + "\\(\\mathrm{e}/\\text{Å}^2\\) in steps of 0.001.  The component record stores the area per bin, "
      + "\\(A_i(\\sigma) = A_i\\,p_i(\\sigma)\\), with the cavity area \\(A_i\\) and volume \\(V_i\\) "
      + "(\\(\\text{Å}^2\\), \\(\\text{Å}^3\\)); the engine divides by the area to obtain the "
      + "probability.  The profile of a mixture is the area-weighted average of the pure profiles.  The "
      + "profile depends on the conformation, the quantum method and basis and the cavity construction, "
      + "so a profile belongs to a named parameter set; the engine reads it from the record and does not "
      + "recompute it.  Two molecules whose profiles coincide are the same molecule to the model.",
    formula: String.raw`p_i(\sigma) = \frac{A_i(\sigma)}{A_i} \qquad p_S(\sigma) = \frac{\sum_i x_i\,A_i\,p_i(\sigma)}{\sum_i x_i A_i}`,
    where: [
      { sym: "p_i(\\sigma)", means: "fraction of the surface of molecule i at charge density sigma (per bin)", unit: "-" },
      { sym: "A_i(\\sigma)", means: "area of molecule i in the bin of sigma, from the component record", unit: "\u00c5\u00b2" },
      { sym: "A_i", means: "cavity area of molecule i", unit: "\u00c5\u00b2" },
      { sym: "p_S(\\sigma)", means: "profile of the mixture", unit: "-" },
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
    ],
  },
  {
    n: 3,
    title: "Exchange energy of a segment pair",
    body: "Screened by the conductor, every segment was neutral.  In the liquid a segment of density "
      + "\\(\\sigma_m\\) has a neighbour of density \\(\\sigma_n\\), and unless the two cancel the contact "
      + "costs energy.  The exchange energy has two terms.  The misfit term is quadratic in the sum of the "
      + "two densities and is symmetric: two positive segments cost as much as two negative ones.  The "
      + "hydrogen-bond term is the product of the excess of the more positive segment over the cutoff "
      + "\\(\\sigma_{HB}\\) and the excess of the more negative segment beyond \\(-\\sigma_{HB}\\); it is "
      + "zero unless one segment exceeds \\(+\\sigma_{HB}\\) and the other lies below \\(-\\sigma_{HB}\\), "
      + "and then it is negative (an attraction).  The constants carry kcal in their units, so the energy "
      + "is in kcal/mol and is divided by \\(RT\\) with \\(R\\) in kcal/(mol K).  The matrix of "
      + "\\(\\Delta W\\) is independent of temperature and of composition and is built once when the "
      + "model is constructed.  The pairing is taken as independent of the rest of either molecule.",
    formula: String.raw`\Delta W(\sigma_m,\sigma_n) = \frac{\alpha'}{2}(\sigma_m+\sigma_n)^2 + c_{HB}\,\max(0,\sigma_{acc}-\sigma_{HB})\,\min(0,\sigma_{don}+\sigma_{HB})`,
    where: [
      { sym: "\\Delta W", means: "exchange energy of a segment pair", unit: "kcal/mol" },
      { sym: "\\sigma_m, \\sigma_n", means: "charge densities of the two segments", unit: "e/\u00c5\u00b2" },
      { sym: "\\alpha'", means: "misfit constant", unit: "kcal \u00c5\u2074/(mol e\u00b2)" },
      { sym: "c_{HB}", means: "hydrogen-bond constant", unit: "kcal \u00c5\u2074/(mol e\u00b2)" },
      { sym: "\\sigma_{HB}", means: "hydrogen-bond cutoff", unit: "e/\u00c5\u00b2" },
      { sym: "\\sigma_{acc}", means: "the larger of sigma_m and sigma_n", unit: "e/\u00c5\u00b2" },
      { sym: "\\sigma_{don}", means: "the smaller of sigma_m and sigma_n", unit: "e/\u00c5\u00b2" },
    ],
  },
  {
    n: 4,
    title: "Segment activity coefficient",
    body: "The activity coefficient \\(\\Gamma(\\sigma_m)\\) of a segment of density \\(\\sigma_m\\) in a "
      + "liquid of profile \\(p\\) measures how much the neighbours it meets disfavour it.  Each neighbour "
      + "is weighted by its probability \\(p(\\sigma_n)\\), by its own \\(\\Gamma(\\sigma_n)\\) and by the "
      + "Boltzmann factor of the exchange energy, so \\(\\Gamma\\) appears on both sides and the equation "
      + "is implicit.  The engine solves it as a fixed point over the 51 bins: it starts from "
      + "\\(\\Gamma \\equiv 1\\), forms a new estimate, replaces each value by the mean of the old and the "
      + "new estimate (damping), and stops when no value moves by more than \\(10^{-8}\\) or after 500 "
      + "sweeps; at the cap it returns the current values without a message.  Temperature enters the model "
      + "only through the \\(RT\\) of the exponential, since the profiles and \\(\\Delta W\\) are constants.  "
      + "The equation is solved for the profile of the mixture and for the profile of each pure component.",
    formula: String.raw`\Gamma(\sigma_m) = \frac{1}{\sum_n p(\sigma_n)\,\Gamma(\sigma_n)\,\exp\!\left(-\dfrac{\Delta W(\sigma_m,\sigma_n)}{RT}\right)}`,
    where: [
      { sym: "\\Gamma(\\sigma_m)", means: "activity coefficient of a segment of density sigma_m", unit: "-" },
      { sym: "p(\\sigma_n)", means: "profile of the liquid considered (mixture or pure component)", unit: "-" },
      { sym: "R", means: "gas constant in kcal/(mol K), the unit of the fitted constants", unit: "kcal/(mol K)" },
      { sym: "T", means: "temperature", unit: "K" },
    ],
  },
  {
    n: 5,
    title: "Residual part",
    body: "The residual part is the free energy of moving every segment of molecule \\(i\\) from the "
      + "environment of its pure liquid to the environment of the mixture, per \\(RT\\).  Molecule \\(i\\) "
      + "has \\(A_i/a_{eff}\\) segments of the effective area \\(a_{eff}\\); each bin contributes its "
      + "probability times the difference between the logarithms of the segment activity coefficient in "
      + "the mixture and in the pure liquid.  When the mixture is the pure component the two environments "
      + "coincide, every bracket is zero and \\(\\ln\\gamma_i^{R} = 0\\) exactly.",
    formula: String.raw`\ln\gamma_i^{R} = \frac{A_i}{a_{eff}}\sum_k p_i(\sigma_k)\left[\ln\Gamma_S(\sigma_k) - \ln\Gamma_i(\sigma_k)\right]`,
    where: [
      { sym: "a_{eff}", means: "effective segment area of the parameter set", unit: "\u00c5\u00b2" },
      { sym: "\\Gamma_S", means: "segment activity coefficient in the mixture", unit: "-" },
      { sym: "\\Gamma_i", means: "segment activity coefficient in pure component i", unit: "-" },
      { sym: "\\sigma_k", means: "charge density at the centre of bin k", unit: "e/\u00c5\u00b2" },
    ],
  },
  {
    n: 6,
    title: "Combinatorial part",
    body: "The combinatorial part accounts for the difference in size and shape of the molecules; it "
      + "holds the geometry alone and is independent of temperature.  It is the Staverman-Guggenheim "
      + "expression of the UNIQUAC family, with the size and area parameters taken from the cavity of the "
      + "\\(\\sigma\\)-profile instead of a separate table: \\(r_i = V_i/r_0\\) and \\(q_i = A_i/q_0\\), "
      + "with the normalisations \\(r_0\\) and \\(q_0\\) of the parameter set and a lattice coordination "
      + "number \\(z\\).  The engine forms the two ratios \\(\\phi_i/x_i = r_i/\\sum_j x_j r_j\\) and "
      + "\\(\\theta_i/\\phi_i = (q_i/\\sum_j x_j q_j)/(r_i/\\sum_j x_j r_j)\\) directly, so the expression "
      + "is finite at \\(x_i = 0\\); it sets \\(\\ln\\gamma_i^{C} = 0\\) when \\(\\phi_i/x_i\\) is zero.",
    formula: String.raw`\ln\gamma_i^{C} = \ln\frac{\phi_i}{x_i} + \frac{z}{2}\,q_i\,\ln\frac{\theta_i}{\phi_i} + l_i - \frac{\phi_i}{x_i}\sum_j x_j l_j \qquad l_i = \frac{z}{2}\,(r_i - q_i) - (r_i - 1)`,
    where: [
      { sym: "r_i", means: "volume parameter of molecule i, V_i divided by r_0", unit: "-" },
      { sym: "q_i", means: "area parameter of molecule i, A_i divided by q_0", unit: "-" },
      { sym: "V_i", means: "cavity volume of molecule i", unit: "\u00c5\u00b3" },
      { sym: "r_0", means: "volume normalisation", unit: "\u00c5\u00b3" },
      { sym: "q_0", means: "area normalisation", unit: "\u00c5\u00b2" },
      { sym: "\\phi_i", means: "volume fraction of molecule i: x_i r_i divided by the sum of x_j r_j", unit: "-" },
      { sym: "\\theta_i", means: "area fraction of molecule i: x_i q_i divided by the sum of x_j q_j", unit: "-" },
      { sym: "z", means: "lattice coordination number", unit: "-" },
      { sym: "l_i", means: "bulk factor of molecule i, from r_i and q_i", unit: "-" },
      { sym: "x_j", means: "mole fraction of component j in the liquid", unit: "mol/mol" },
      { sym: "l_j", means: "bulk factor of molecule j", unit: "-" },
    ],
  },
  {
    n: 7,
    title: "Activity coefficient at infinite dilution and in the pure liquid",
    body: "The infinite-dilution value \\(\\gamma_i^{\\infty}\\) is the model's value at \\(x_i = 0\\): the "
      + "mixture profile is then that of the solvent, the residual part is the cost of placing one molecule "
      + "of \\(i\\) in it, and the combinatorial part is finite.  It is the quantity the model is "
      + "usually judged on.  At \\(x_i = 1\\) the residual part vanishes, as step 5 states, and the "
      + "combinatorial part vanishes as well because \\(\\phi_i/x_i\\) and \\(\\theta_i/\\phi_i\\) are 1 and "
      + "\\(l_i - \\sum_j x_j l_j = 0\\).  The engine returns \\(\\gamma_i = 1\\) at \\(x_i = 1\\) to the "
      + "precision of the fixed-point solution.",
    formula: String.raw`\gamma_i^{\infty} = \lim_{x_i \to 0}\gamma_i \qquad \gamma_i\big|_{x_i=1} = 1`,
    where: [
      { sym: "\\gamma_i^{\\infty}", means: "activity coefficient of i at infinite dilution in the other component", unit: "-" },
    ],
  },
  {
    n: 8,
    title: "Constant sets",
    body: "The model is the same equations under two fitted constant sets, each fitted together with the "
      + "quantum protocol that produced its profiles.  The 2002 set (Lin and Sandler) lists the effective "
      + "area, the misfit constant, the hydrogen-bond constant and cutoff, \\(z\\), \\(r_0\\), \\(q_0\\) and "
      + "\\(R\\); two of them, \\(a_{eff}\\) and \\(c_{HB}\\), were regressed on vapour-liquid data of many "
      + "systems, \\(\\sigma_{HB}\\) and the form of \\(\\alpha'\\) come from COSMO-RS.  The set LVPP-HFTZVP-2018 "
      + "(Ferrarini et al.) refits \\(c_{HB}\\) and \\(\\sigma_{HB}\\) and forms the other two from a standard "
      + "segment radius, a polarisation factor and the vacuum permittivity.  A profile is never run with "
      + "the constants of the other set: the engine stops by name on a variant that does not match the "
      + "profile, and a mixture uses one variant throughout.  The constants are read for the tables below "
      + "from the engine source.",
    formula: String.raw`a_{eff} = \pi\,r_{eff}^2 \qquad \alpha' = \frac{0.3\,f_{pol}\,a_{eff}^{3/2}}{\varepsilon_0}`,
    where: [
      { sym: "r_{eff}", means: "standard segment radius of the LVPP-HFTZVP-2018 set", unit: "\u00c5" },
      { sym: "f_{pol}", means: "polarisation factor of the LVPP-HFTZVP-2018 set", unit: "-" },
      { sym: "\\varepsilon_0", means: "vacuum permittivity in the units of the fitted constants", unit: "e\u00b2 mol/(kcal \u00c5)" },
      { sym: "\\pi", means: "the number pi, 3.14159...", unit: "-" },
    ],
  },
];

export const COSMO_QUIZ: readonly QuizQuestion[] = [
  {
    id: "surface", steps: [2],
    q: "From what property of a pure molecule does COSMO-SAC start?",
    options: [
      "The screening charge density on its cavity surface in a perfect conductor, which involves no mixture",
      "A table of group contributions",
      "Interaction energies fitted to the pair",
      "Measured vapour-liquid equilibrium data",
    ],
    correct: 0,
    feedback: "The surface charge density is a property of the single molecule; the group tables and "
      + "fitted energies of other activity models are replaced by it (section on the sigma-profile).",
  },
  {
    id: "sigma-profile", steps: [2],
    q: "What does the sigma-profile retain, and what does it discard?",
    options: [
      "It retains how much surface carries each charge density and discards where the segments sit",
      "It retains the geometry only",
      "It retains the pair data",
      "It retains the temperature dependence",
    ],
    correct: 0,
    feedback: "With the cavity area and volume the profile is the whole input; molecules with coinciding "
      + "profiles are indistinguishable to the model.",
  },
  {
    id: "implicit", steps: [4],
    q: "Why is the equation for the segment activity coefficient implicit?",
    options: [
      "The disfavour of a segment depends on the neighbours it meets, whose own disfavour is the unknown",
      "It contains derivatives with respect to time",
      "It contains an integral over the volume",
      "It is fitted to the mixture",
    ],
    correct: 0,
    feedback: "The unknown appears on both sides, so the engine iterates from a uniform guess with "
      + "damping, for the mixture and for each pure component.",
  },
  {
    id: "residual", steps: [5],
    q: "What is the residual activity coefficient in COSMO-SAC?",
    options: [
      "The free energy per RT of moving the segments of the molecule from its pure liquid into the mixture",
      "The correction for the difference in molecular size",
      "The ratio of vapour pressures",
      "The cost of changing the temperature",
    ],
    correct: 0,
    feedback: "The segment equation is solved for the mixture and for the pure component; the "
      + "probability-weighted difference of the logarithms, times the number of segments, is the residual.",
  },
  {
    id: "combinatorial", steps: [6],
    q: "Where does the combinatorial part of COSMO-SAC take its size and area parameters?",
    options: [
      "From the cavity volume and area of the same record that holds the sigma-profile",
      "From a table fitted to each pair",
      "From the critical properties",
      "From the case dictionary",
    ],
    correct: 0,
    feedback: "The expression is that of the UNIQUAC family with r = V/r0 and q = A/q0 taken from the cavity.",
  },
  {
    id: "predictive", steps: [8],
    q: "Is COSMO-SAC free of every fitted number?",
    options: [
      "No: universal constants, among them the effective area and the hydrogen-bond constant, were fitted once to many systems; none is fitted to the mixture considered",
      "Yes, every constant is derived from first principles",
      "No: every pair needs its own fit",
      "Yes, for water only",
    ],
    correct: 0,
    feedback: "Predictive means that no datum of the mixture is used, not that the model is free of fitted "
      + "constants.",
  },
  {
    id: "temperature-entry", steps: [3, 4],
    q: "Through which quantity does temperature enter the model?",
    options: [
      "Only the RT in the exponential of the segment equation; the profiles and the exchange energies are constants",
      "Through the sigma-profile, which is recomputed at each temperature",
      "Through the combinatorial part",
      "Through the cavity volume",
    ],
    correct: 0,
    feedback: "The exchange-energy matrix is built once; each temperature changes the Boltzmann factors only.",
  },
];

export const COSMO_LIMITS: readonly LessonLimit[] = [
  {
    id: "surrogate-profiles",
    title: "Synthetic profiles of the 2002 set",
    body: "The profiles of the 2002 set cannot be redistributed in the public tree.  The case "
      + "props/molecular/cosmoSAC01_water_ethanol carries synthetic, Gaussian, class-shaped profiles in "
      + "their place, so a run under the 2002 constants shows the mechanism and its numbers carry no "
      + "validation against measurement.  A copy of the profiles installed with bin/choupo-import-cosmo "
      + "is read by the same code; a record whose profile is absent stops the run by name.",
  },
  {
    id: "lvpp-profiles",
    title: "Open LVPP profiles",
    body: "The profiles of the LVPP-HFTZVP-2018 set are the open (MIT) profiles of the LVPP database, "
      + "computed at the Hartree-Fock level with a triple-zeta basis.  The choice of the file that stands "
      + "for a molecule with several conformers is stated in the component record.  Two choices that the "
      + "source paper leaves open were fixed on measured data of the 2002 paper, which therefore cannot "
      + "serve as a test of the set.",
  },
  {
    id: "quantum-input",
    title: "Quantum-chemical input",
    body: "A profile is produced outside the simulator by a quantum-chemistry calculation, and the "
      + "simulator reads it.  A profile of a molecule whose conformation or basis differs from the one "
      + "the constants were fitted with moves the prediction by an amount the model cannot report.",
  },
  {
    id: "pairwise-contacts",
    title: "Independent pairwise contacts",
    body: "Contacts are taken as pairwise between surface segments and independent of the rest of either "
      + "molecule; the Boltzmann weighting accounts for the preference of a segment for partners it "
      + "pairs well with, and nothing beyond the pair is tracked.  Two contributions, residual and "
      + "combinatorial, are taken as separable and are added.",
  },
  {
    id: "fixed-point",
    title: "Fixed-point termination",
    body: "The segment equation is solved with a sweep cap of 500.  A profile that has not converged "
      + "by then is used as it stands, with no message from the engine.  The number of sweeps is "
      + "printed in the worked example for the profile and the temperature set.",
  },
  {
    id: "accuracy",
    title: "Accuracy relative to a fitted model",
    body: "A prediction uses no datum of the mixture.  A model fitted to measurements of the mixture "
      + "reproduces them more closely within their range; the prediction is the estimate available before "
      + "such measurements exist.  The case props/molecular/cosmoSAC03_ethanol_water_predictive scores the "
      + "LVPP-HFTZVP-2018 prediction against measured bubble temperatures of ethanol and water beside a "
      + "fitted pair.",
  },
];
