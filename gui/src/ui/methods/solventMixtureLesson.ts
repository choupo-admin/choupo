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
  solventMixtureLesson -- the text of the chapter "Choosing a solvent, or a
  solvent mixture" (a handbook chapter, docs/design/c535-handbook-chapter.md;
  the page of DEV.md 4c C128).

  The chapter states the Hansen method as the ENGINE's `hansenMixture`
  operation evaluates it (src/propertyOps/HansenMixture.cpp): the distance,
  the volume-fraction mixture rule, the conversion of a declared basis, the
  Teas fractions and the phase check by Michelsen's tangent-plane test.  One
  section per quantity.  Every number a section shows is read from the CSV of
  one of four bundled witnesses (tutorials/props/solvents/solvent01..03 and
  tutorials/props/molecular/solubility01_hildebrand_ladder) run in the
  browser, or is the chapter's own arithmetic on those rows and marked so.

  `ENGINE_CLAIMS` gives, for each engine file the sections name, the
  statements the sections rely on; gui/tests/solventMixtureLesson.test.ts
  reads every one back from the tree.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The engine statements the sections rely on, by file; the test finds each one. */
export const ENGINE_CLAIMS: readonly { file: string; fragment: string; says: string }[] = [
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "return std::sqrt(4.0 * a * a + b * b + c * c);",
    says: "the distance, with the factor 4 on the dispersion term" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "p.dD += phi[i] * solvents[i].dD;",
    says: "the volume-fraction average of each parameter" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "p.z[i] = phi[i] / solvents[i].Vliq;",
    says: "the mole fractions of the phase check from the volume fractions" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "const scalar V0 = n0 * solvents[0].Vliq, V1 = n1 * solvents[1].Vliq;",
    says: "the conversion of a mole or mass basis to volume fractions" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: 'p.phase = st.unstable ? "twoPhase" : "homogeneous";',
    says: "the phase word from the tangent-plane test" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: 'if (p.phase != "twoPhase")',
    says: "a two-phase point receives no distance" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: 'if (checkModel == "ideal")',
    says: "an ideal liquid cannot decide: the word is notVerified" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "the Hansen parameters are held constant at their reference",
    says: "no temperature correction of the parameters" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "if (p.hasRa && (!best || p.Ra < best->Ra)) best = &p;",
    says: "the minimum distance over the points that have one" },
  { file: "src/propertyOps/HansenMixture.cpp", fragment: "Ra IS AN AFFINITY, NOT A SOLUBILITY",
    says: "the run prints that the distance is an affinity" },
  { file: "src/thermo/Component.cpp", fragment: 'if (!h->found("Tref"))',
    says: "a hansen block requires its reference temperature" },
  { file: "src/thermo/Component.cpp", fragment: 'if (h->found("R0"))',
    says: "the radius is optional" },
  { file: "src/solver/StabilityTest.cpp", fragment: "best.unstable = (best.tmMin < tmTol);",
    says: "a minimum tangent-plane distance below the tolerance means a second liquid" },
  { file: "src/solver/StabilityTest.cpp", fragment: "tm += Yi * (std::log(Yi) + lnGamma[i] - h[i] - 1.0);",
    says: "the tangent-plane distance of a trial composition" },
  { file: "src/propertyOps/SolubilityParameter.cpp", fragment: "d.delta = std::sqrt(eCoh / d.Vm);",
    says: "the Hildebrand parameter from the cohesive energy" },
  { file: "src/propertyOps/SolubilityParameter.cpp", fragment: "const scalar eCoh = d.dHvap - constant::R * T;",
    says: "the cohesive energy as the latent heat less R T" },
];

export const SM_OPENING = "A solvent, or a blend of two solvents, is chosen for a substance by the distance between "
  + "their Hansen solubility parameters.  Each liquid is a point \\(( \\delta_d, \\delta_p, \\delta_h )\\), the "
  + "dispersion, polar and hydrogen-bonding parts of its cohesive energy density; the substance to be dissolved is a "
  + "point together with a radius, the sphere that encloses the solvents observed to dissolve it.  A solvent lies "
  + "inside the sphere when its distance \\(R_a\\) is smaller than the radius \\(R_0\\), that is when "
  + "\\(\\mathrm{RED} = R_a / R_0 < 1\\).  A blend is placed by the volume-fraction average of its parts, and "
  + "the engine admits the blend as one solvent only where the activity model of the case finds the pair to be one "
  + "liquid.  The distance is a compatibility indicator fitted to observations of dissolution; a saturation "
  + "concentration is outside what it gives.  The figure shows the engine's distance along a blend line, "
  + "and each section defines one quantity with a worked example on the engine's rows.";

export const SOLVENT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Hansen solubility parameters",
    body: "The cohesive energy density \\(c\\) of a liquid is the energy that holds it together per unit "
      + "volume, the energy of vaporization to the ideal-gas state divided by the molar volume.  Its square root "
      + "is the Hildebrand parameter \\(\\delta\\).  Hansen divides the cohesive energy into three additive "
      + "contributions, from dispersion (London) forces, permanent dipoles and hydrogen bonds, so that "
      + "\\(\\delta^2\\) is the sum of three squares.  Parameters are expressed in MPa½, equal to "
      + "(J/cm³)½; the thesis of Hansen (1967) prints them in (cal/cm³)½, and one unit of "
      + "that is 2.0455 MPa½.  The engine reads the triple from a hansen block of the component record in "
      + "Pa½ and requires the reference temperature \\(T_\\mathrm{ref}\\) of the placement beside it.  The "
      + "triple is held constant at that temperature: the engine applies no temperature correction, and the "
      + "declared temperature of an operation decides the phase check only.  The radius \\(R_0\\) belongs to "
      + "a solute, not to a solvent, and is optional on a record.",
    formula: String.raw`\delta^2 = c = \frac{E_{\mathrm{coh}}}{V} = \frac{\Delta H_{\mathrm{vap}} - R\,T}{V} = \delta_d^2 + \delta_p^2 + \delta_h^2`,
    where: [
      { sym: "E_{d}", means: "the dispersion part of the cohesive energy", unit: "J/mol" },
      { sym: "E_{p}", means: "the polar part of the cohesive energy", unit: "J/mol" },
      { sym: "E_{h}", means: "the hydrogen-bonding part of the cohesive energy", unit: "J/mol" },
      { sym: "\\delta", means: "the Hildebrand solubility parameter, the square root of the cohesive energy density", unit: "MPa½" },
      { sym: "c", means: "the cohesive energy density", unit: "MPa" },
      { sym: "E_{\\mathrm{coh}}", means: "the molar cohesive energy, the energy of vaporization to the ideal-gas state", unit: "J/mol" },
      { sym: "V", means: "the liquid molar volume", unit: "cm3/mol" },
      { sym: "\\Delta H_{\\mathrm{vap}}", means: "the molar enthalpy of vaporization at the temperature T", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "the temperature of the liquid", unit: "K" },
      { sym: "\\delta_d", means: "the dispersion (London) part of the parameter", unit: "MPa½" },
      { sym: "\\delta_p", means: "the permanent-dipole (polar) part", unit: "MPa½" },
      { sym: "\\delta_h", means: "the hydrogen-bonding part", unit: "MPa½" },
    ],
    derivation: [
      { step: "The cohesive energy density of a liquid is the molar cohesive energy over the molar volume.", eq: String.raw`c = \frac{E_{\mathrm{coh}}}{V}` },
      { step: "Vaporization to an ideal gas removes the pair interactions and performs the work R T on the surroundings, so the energy removed is the enthalpy of vaporization less R T.", eq: String.raw`E_{\mathrm{coh}} = \Delta H_{\mathrm{vap}} - R\,T` },
      { step: "Hansen divides the energy into three additive parts and each part, divided by V, is the square of one parameter.", eq: String.raw`E_{\mathrm{coh}} = E_d + E_p + E_h \;\Rightarrow\; \delta^2 = \delta_d^2 + \delta_p^2 + \delta_h^2` },
    ],
    note: "In the engine: SolubilityParameter.cpp derives the Hildebrand parameter from the {@latent-heat|latent heat} and the "
      + "molar volume (the cohesive energy as the latent heat less R T); Component.cpp reads the hansen block and "
      + "refuses a triple without its Tref; HansenMixture.cpp holds the triple constant at that temperature.",
  },
  {
    n: 2,
    title: "Hansen distance and relative energy difference",
    defines: [
      { id: "hansen-distance", name: "Hansen distance", terms: ["Hansen distance", "distance of Hansen"] },
      { id: "relative-energy-difference", name: "Relative energy difference", terms: ["relative energy difference"] },
    ],
    body: "The solvents observed to dissolve a given solute fill a closed region of the three-dimensional "
      + "parameter space.  Hansen (1967) found the region to be a sphere when the dispersion axis is drawn at "
      + "twice the scale of the other two, which puts the factor 4 on the first term of the squared distance "
      + "(Eq. 8.2 of the thesis, an empirical statement about the shape of the solubility volumes and not a "
      + "derivation).  The Hansen distance \\(R_a\\) from the center of the sphere, divided by its radius \\(R_0\\), "
      + "is the relative energy difference: below 1 the solvent lies inside the sphere, above 1 outside.  "
      + "The engine publishes RED only where the target record declares \\(R_0\\); a record without a radius "
      + "receives the distance alone, because a cut-off the record did not measure would be an invented one.",
    formula: String.raw`R_a^2 = 4\,(\delta_d - \delta_{d0})^2 + (\delta_p - \delta_{p0})^2 + (\delta_h - \delta_{h0})^2, \qquad \mathrm{RED} = \frac{R_a}{R_0}`,
    where: [
      { sym: "R_a", means: "the Hansen distance from the solvent or blend to the center of the solute's sphere", unit: "MPa½" },
      { sym: "\\delta_{d0}", means: "the dispersion parameter of the solute, the center of its sphere", unit: "MPa½" },
      { sym: "\\delta_{p0}", means: "the polar parameter of the solute", unit: "MPa½" },
      { sym: "\\delta_{h0}", means: "the hydrogen-bonding parameter of the solute", unit: "MPa½" },
      { sym: "\\mathrm{RED}", means: "the relative energy difference, below 1 inside the sphere", unit: "-" },
      { sym: "R_0", means: "the interaction radius of the solute, a fitted radius declared on its record", unit: "MPa½" },
    ],
    note: "In the engine: HansenMixture.cpp evaluates the distance in Pa½ and the report divides by 1000; "
      + "Component.cpp reads R0 as optional.",
  },
  {
    n: 3,
    title: "Mixture of solvents",
    defines: [
      { id: "hansen-blend-average", name: "Volume-fraction average of the Hansen parameters", terms: ["volume-fraction average"] },
    ],
    body: "A blend of solvents is placed by the volume-fraction average of each parameter.  As the fraction of "
      + "the second solvent of a pair runs from 0 to 1, the point of the blend runs along the straight line "
      + "between the two pure points and its distance to the solute varies along it.  The rule is exact within "
      + "regular-solution theory, which assumes that the volumes add and that the interaction between two "
      + "unlike molecules is the geometric mean of those between like molecules; the derivation shows what it "
      + "prices: the energy of dissolving the solute in the blend, relative to the blend itself, is proportional "
      + "to the squared distance of the averaged parameter from the solute.  Two non-solvents on opposite sides "
      + "of a sphere therefore give a blend inside it, an effect Hansen reports as found in nearly every case "
      + "he tested, with a very few boundary exceptions (thesis, Section 2.5).  Hansen applies the relation to "
      + "each of the three parameters, with the factor 4 of the dispersion term retained.",
    formula: String.raw`\delta_{k,\mathrm{mix}} = \sum_i \phi_i\, \delta_{k,i}, \qquad k = d,\, p,\, h`,
    where: [
      { sym: "\\delta_{k,\\mathrm{mix}}", means: "the parameter of kind k of the blend", unit: "MPa½" },
      { sym: "k", means: "the kind of parameter: dispersion, polar or hydrogen bonding", unit: "-" },
      { sym: "d", means: "the dispersion kind, as an index", unit: "-" },
      { sym: "p", means: "the polar kind, as an index", unit: "-" },
      { sym: "h", means: "the hydrogen-bonding kind, as an index", unit: "-" },
      { sym: "\\phi_i", means: "the volume fraction of solvent i in the blend", unit: "-" },
      { sym: "\\delta_{k,i}", means: "the parameter of kind k of solvent i", unit: "MPa½" },
      { sym: "i", means: "a solvent of the blend", unit: "-" },
      { sym: "U^E", means: "the energy of mixing of a regular solution, per unit volume of the solution", unit: "J/cm3" },
      { sym: "\\Phi_i", means: "the volume fraction of component i in the solution", unit: "-" },
      { sym: "\\Phi_j", means: "the volume fraction of component j in the solution", unit: "-" },
      { sym: "\\Delta U", means: "the energy of mixing of the solute into the premixed blend, per unit volume of the solution", unit: "J/cm3" },
      { sym: "\\Phi_0", means: "the volume fraction of the solute in the solution", unit: "-" },
      { sym: "\\delta_0", means: "the parameter of the solute, one kind at a time", unit: "MPa½" },
      { sym: "\\delta_i", means: "the parameter of solvent i, one kind at a time", unit: "MPa½" },
      { sym: "\\delta_j", means: "the parameter of solvent j, one kind at a time", unit: "MPa½" },
      { sym: "\\phi_j", means: "the volume fraction of solvent j in the blend", unit: "-" },
      { sym: "j", means: "a second solvent of the blend, in the pair sum", unit: "-" },
      { sym: "\\delta_{\\mathrm{mix}}", means: "the volume-fraction average of the parameter of the solvents, one kind at a time", unit: "MPa½" },
    ],
    derivation: [
      { step: "The regular solution of Hildebrand and Scott has the energy of mixing, per unit volume, in the volume fractions \u03a6 of its components, with each pair weighted by the squared difference of its parameters.",
        eq: String.raw`U^E = \sum_{i<j} \Phi_i\,\Phi_j\,(\delta_i - \delta_j)^2` },
      { step: "A solute 0 at the volume fraction \u03a60 is added to a blend premixed at the fractions \u03c6i, so that \u03a6i = (1 \u2212 \u03a60) \u03c6i.  The energy of the solution, less (1 \u2212 \u03a60) times the energy of the premixed blend, is the energy of mixing of the solute into the blend.",
        eq: String.raw`\Delta U = \Phi_0 (1-\Phi_0) \left[ \sum_i \phi_i\,(\delta_i - \delta_0)^2 - \sum_{i<j} \phi_i\,\phi_j\,(\delta_i - \delta_j)^2 \right]` },
      { step: "With the average of the parameters, the variance of the solvents about it equals the weighted sum of the squared pair differences, and the first sum splits into the variance plus the squared distance of the average from the solute.",
        eq: String.raw`\sum_i \phi_i\,(\delta_i - \delta_0)^2 = \sum_{i<j} \phi_i\,\phi_j\,(\delta_i - \delta_j)^2 + (\delta_{\mathrm{mix}} - \delta_0)^2` },
      { step: "The pair sums cancel: the solute sees the blend as one solvent at the averaged parameter.",
        eq: String.raw`\Delta U = \Phi_0 (1-\Phi_0)\,(\delta_{\mathrm{mix}} - \delta_0)^2, \qquad \delta_{\mathrm{mix}} = \sum_i \phi_i\,\delta_i` },
    ],
    note: "In the engine: HansenMixture.cpp forms the three averages and then evaluates the distance of section 2 on "
      + "the averaged triple.  The average is a statement about volume fractions; a blend declared by mole or "
      + "mass is converted first.",
  },
  {
    n: 4,
    title: "Composition basis and volume fractions",
    body: "A blend declared by mole fraction \\(x_i\\) or mass fraction \\(w_i\\) is converted to the volume "
      + "fractions of section 3 through the molar volumes \\(V_i\\) of the pure liquids, with the volumes taken "
      + "as additive.  Each solvent record supplies its liquid molar volume at 25 °C, which is therefore "
      + "part of the approximation.  A mass basis first converts to moles through the molar masses \\(M_i\\).  "
      + "The engine prints the volume fractions beside every point, so that a declared basis and the "
      + "fractions the average used are read together.",
    formula: String.raw`\phi_i = \frac{n_i\,V_i}{\sum_j n_j\,V_j}, \qquad n_i = x_i \ \text{or}\ n_i = \frac{w_i}{M_i}`,
    where: [
      { sym: "n_i", means: "the amount of solvent i in the declared composition, per unit of the declared basis", unit: "mol" },
      { sym: "V_i", means: "the liquid molar volume of solvent i at 25 °C, the record's Vliq", unit: "cm3/mol" },
      { sym: "n_j", means: "the amount of solvent j, the index of the sum", unit: "mol" },
      { sym: "V_j", means: "the liquid molar volume of solvent j", unit: "cm3/mol" },
      { sym: "x_i", means: "the mole fraction of solvent i as declared", unit: "-" },
      { sym: "w_i", means: "the mass fraction of solvent i as declared", unit: "-" },
      { sym: "M_i", means: "the molar mass of solvent i", unit: "g/mol" },
    ],
    note: "In the engine: HansenMixture.cpp forms the volumes n_i V_i for a mole or mass basis and normalizes them; "
      + "the mole fractions of the phase check of section 6 are obtained back from the volume fractions through the "
      + "same molar volumes.",
  },
  {
    n: 5,
    title: "Teas fractions",
    body: "The Teas triangle plots the three fractions of the parameters of a point.  The fractions sum to 1, "
      + "so a solvent or a blend is a point of a ternary diagram, with the dispersion, polar and hydrogen-bonding "
      + "corners.  Normalization removes the magnitude of the cohesive energy: two liquids of the same balance of "
      + "forces and very different cohesive strength plot at one point.  The triangle therefore shows the character "
      + "of the interaction and is read beside the distance, whose magnitude it omits.  A blend path is a straight line in the triangle, because the normalization is a central projection; equal steps of composition do not give equal steps along it.",
    formula: String.raw`f_d = \frac{\delta_d}{\delta_d + \delta_p + \delta_h}, \qquad f_p = \frac{\delta_p}{\delta_d + \delta_p + \delta_h}, \qquad f_h = \frac{\delta_h}{\delta_d + \delta_p + \delta_h}`,
    where: [
      { sym: "f_d", means: "the Teas dispersion fraction", unit: "-" },
      { sym: "f_p", means: "the Teas polar fraction", unit: "-" },
      { sym: "f_h", means: "the Teas hydrogen-bonding fraction; the three sum to 1", unit: "-" },
    ],
    note: "In the engine: HansenMixture.cpp writes the three fractions of every point and of the target to the CSV; "
      + "the triangle of this chapter places each point as the weighted sum of the three corners.",
  },
  {
    n: 6,
    title: "Phase check of the blend",
    body: "The mixture rule describes one liquid.  At every blend point the engine asks the activity model of the "
      + "case whether the solvent pair is stable as one liquid, through the tangent-plane test of Michelsen "
      + "(1982), the test that the flash with automatic phase set also runs.  A smallest {@tangent-plane-distance|tangent-plane distance} "
      + "below the {@convergence-criterion|tolerance} of −1e-3 means a second liquid.  The word of the point is then one of three.  "
      + "Homogeneous: one liquid, and the rule applies with its assumptions.  Two-phase: a second liquid, and the "
      + "engine declines to represent the pair as one solvent at that point; no averaged triple, distance or RED is "
      + "published for it.  A two-phase pair may serve an extraction; it is only not one solvent.  Not verified: "
      + "the case cannot decide, because an ideal liquid has no excess Gibbs energy and cannot demix, so the "
      + "test would answer homogeneous for every pair.  The word of a pure end is pure.",
    formula: String.raw`\mathrm{tm}(Y) = 1 + \sum_i Y_i \left(\ln Y_i + \ln\gamma_i(y) - h_i - 1\right), \qquad \mathrm{tm}_{\min} < 0 \;\Rightarrow\; \text{two liquids}`,
    where: [
      { sym: "\\mathrm{tm}", means: "the tangent-plane distance of a trial composition from the plane drawn at the composition of the blend", unit: "-" },
      { sym: "y", means: "a trial composition the test probes, y = Y / sum of Y", unit: "-" },
      { sym: "Y", means: "the trial as a vector of unnormalized mole numbers, the variable tm is minimized over", unit: "-" },
      { sym: "Y_i", means: "the unnormalized mole number of the trial, component i", unit: "-" },
      { sym: "\\gamma_i(y)", means: "the {@activity-coefficient|activity coefficient} of component i at the trial composition y, the term that lets a non-ideal liquid fail the test", unit: "-" },
      { sym: "h_i", means: "the logarithm of the activity of component i at the composition of the blend, the reference from which the plane is drawn", unit: "-" },
      { sym: "\\mathrm{tm}_{\\min}", means: "the smallest tangent-plane distance found over the probes", unit: "-" },
    ],
    note: "In the engine: HansenMixture.cpp calls the tangent-plane test of StabilityTest.cpp on the liquid phase of "
      + "the case, with the mole fractions obtained from the volume fractions; a point with the word two-phase "
      + "receives no distance, and the minimum of the run is taken over the points that have one.",
  },
  {
    n: 7,
    title: "Comparison with observed dissolution",
    body: "The sphere of a solute is fitted to observations of which solvents dissolve it, so the comparison of "
      + "the computed RED with the observations of the same thesis tests the transcription and the arithmetic of "
      + "the distance on the training set of the method and is not an independent prediction.  Hansen (1967, "
      + "Table 2.3) rated the action of each solvent on polystyrene from 1 (soluble) to 6 (no visible effect).  "
      + "The chapter places the boundary of the sphere between the ratings 2 and 3, so that a solvent agrees with the sphere when RED < 1 and the "
      + "rating is 1 or 2, or RED > 1 and the rating is 3 or more.  The thesis states its own residual: about "
      + "one solvent in forty outside the sphere dissolves the polymer, and about one in forty well inside it "
      + "does not.",
    formula: String.raw`\mathrm{RED} < 1 \;\Leftrightarrow\; \text{rating} \le 2`,
    where: [
      { sym: "\\mathrm{RED}", means: "the relative energy difference of the pure solvent against polystyrene", unit: "-" },
    ],
    note: "In the engine: the witness carries the ratings as a case input (constant/experimental), with the thesis "
      + "table and row on each line; the distances are those of the hansenMixture operation on the pure solvents.",
  },
  {
    n: 8,
    title: "Affinity and solubility",
    body: "The distance lies in a space fitted to observations of dissolution and non-dissolution.  A small "
      + "distance, or a RED below 1, states that the solvent lies where the substance was observed to dissolve or "
      + "swell: a compatibility indicator.  A saturation concentration in grams per liter does not follow from it, "
      + "and the engine prints that statement on every run.  The rate of dissolution, the viscosity of the "
      + "solution, the evaporation rate of the solvent and its cost lie outside the distance too, and the thesis "
      + "lists them as the reasons a formulator rejects most of the blends the geometry allows.",
    formula: String.raw`R_a \;\text{small does not imply}\; c_{\mathrm{sat}} \;\text{large}`,
    where: [
      { sym: "R_a", means: "the Hansen distance of the solvent or blend from the solute", unit: "MPa½" },
      { sym: "c_{\\mathrm{sat}}", means: "a saturation concentration, outside what the method gives", unit: "g/L" },
    ],
  },
];

export const SOLVENT_LIMITS: readonly LessonLimit[] = [
  {
    id: "rule-of-thumb",
    title: "Volume-fraction mixture rule",
    body: "The rule is exact within regular-solution theory (volumes that add, geometric-mean interaction between "
      + "unlike molecules) and carries those assumptions to a blend of polar or hydrogen-bonded liquids.  Hansen "
      + "checked it on mixtures of non-solvents and reports it as found in nearly every case, with a very few "
      + "boundary exceptions.",
  },
  {
    id: "no-temperature-correction",
    title: "Reference temperature of the parameters",
    body: "Every parameter is held at the temperature its record declares.  The declared temperature of an "
      + "operation is used for the phase check only, and a temperature away from the reference is announced in "
      + "the caveat block of the run.  The synthetic pair is declared at 298.15 K.",
  },
  {
    id: "phase-check-is-the-model",
    title: "Activity model of the phase check",
    body: "Homogeneous or two-phase is the statement of the activity model of the case about the pair, through "
      + "the tangent-plane test.  {@unifac|UNIFAC} predicts from groups and no parameter of the witnesses was fitted to "
      + "these pairs; an ideal liquid cannot decide, and the word notVerified marks the point.",
  },
  {
    id: "training-set",
    title: "Comparison on the training set",
    body: "The sphere of polystyrene was drawn through the Table 2.3 observations that the comparison uses.  "
      + "Agreement reproduces the placement of the thesis; it is not a test on a solvent that Hansen never tried.",
  },
  {
    id: "transcription",
    title: "Transcribed parameters",
    body: "The parameters of the real witnesses were read from the scanned tables of the thesis and are marked "
      + "interim in their records, with the row and page of each; the acetone triple was cross-read against the "
      + "1969 paper.  A second reading of the remaining values is pending.",
  },
  {
    id: "derivation-source",
    title: "Source of the derivation",
    body: "The derivation of section 3 follows the regular-solution theory of Hildebrand and Scott and the "
      + "variance identity; it was worked in this chapter and has not been checked against a numbered equation of "
      + "a textbook.",
  },
];

export const SOLVENT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "red", steps: [2],
    q: "A solvent has a relative energy difference (RED) of 1.4 to a solute.  What does that state?",
    options: [
      "The solvent lies outside the sphere of the solute and is not expected to dissolve it",
      "The solvent dissolves 1.4 times the saturation concentration of the ideal case",
      "The solvent lies inside the sphere, in the region where the solute dissolves",
      "The solvent evaporates 1.4 times faster than the reference",
    ],
    correct: 0,
    feedback: "RED is the distance Ra divided by the radius of the solute: below 1 is inside the sphere, above 1 "
      + "outside.  It is a compatibility indicator fitted to observations of dissolution (section on the distance).",
  },
  {
    id: "mixture-rule", steps: [3, 6],
    q: "The mixture rule places the middle of a hexane + nitromethane line inside the sphere of a polymer, yet the "
      + "engine publishes no Ra for those points.  Why?",
    options: [
      "Both pure solvents lie inside the sphere",
      "The rule describes one liquid, and the tangent-plane test finds that the pair splits into two, so the averaged solvent does not exist",
      "The engine computes no distance for a blend",
      "Nitromethane carries no Hansen parameters of its own",
    ],
    correct: 1,
    feedback: "The averaged triple describes a single homogeneous liquid; where the activity model finds a second "
      + "liquid the point is marked two-phase, with no Ra and no RED.  The averaged number would describe a solvent "
      + "that does not exist.",
  },
  {
    id: "better-blend", steps: [3],
    q: "Hexane (outside the sphere) and acetone (just inside its edge) are blended for polystyrene.  What does the "
      + "blend show?",
    options: [
      "A blend is never better than its best pure component",
      "Mixing always moves a point toward the center of the sphere",
      "Only the average of the two RED values matters",
      "A blend can lie well inside the sphere although one end lies outside, if the pair stays one liquid",
    ],
    correct: 3,
    feedback: "The averaged parameters can fall well inside the sphere near the middle of the line, and since UNIFAC "
      + "finds the pair one liquid all along, the blend is a genuine candidate.",
  },
  {
    id: "small-distance", steps: [7, 8],
    q: "A solvent has a small Hansen distance to a solute.  Which quantity does that leave undetermined?",
    options: [
      "Whether the solvent lies in the region where the solute was seen to dissolve or swell",
      "The grams per liter that dissolve, how fast, and at what viscosity and cost",
      "Whether the arithmetic of the distance reproduces the placement of the sphere",
      "Whether a pure solvent lies inside or outside the sphere",
    ],
    correct: 1,
    feedback: "Ra is a distance in a space fitted to observations of dissolution and non-dissolution, so it gives "
      + "compatibility only: no saturation concentration, rate, viscosity, evaporation or cost follows.",
  },
  {
    id: "ra-by-hand", steps: [2],
    q: "A solvent has the parameters (15, 8, 6) MPa½ and the solute the center (17, 6, 8) MPa½ with the "
      + "radius 5 MPa½.  What are Ra and the position of the solvent?",
    options: [
      "Ra = 3.46 MPa½, RED = 0.69, well inside the sphere",
      "Ra = 24 MPa½, RED = 4.8, outside the sphere",
      "Ra = 4.90 MPa½, RED = 0.98, inside the sphere and near its surface",
      "Ra = 6.00 MPa½, RED = 1.2, outside the sphere",
    ],
    correct: 2,
    feedback: "Ra² = 4 (15 − 17)² + (8 − 6)² + (6 − 8)² = 16 + 4 + 4 = 24 MPa, "
      + "so Ra = 4.90 MPa½ and RED = 4.90 / 5 = 0.98.  Omitting the factor 4 gives 3.46; leaving the square "
      + "root untaken gives 24; adding the absolute differences gives 6.",
  },
  {
    id: "blend-by-hand", steps: [3],
    q: "Solvent A is (16, 2, 4) MPa½ and solvent B (16, 10, 12) MPa½; the solute is at (17, 6, 8) "
      + "MPa½.  A blend of 25 % B by volume has what Ra?",
    options: [
      "6.00 MPa½",
      "3.46 MPa½",
      "3.00 MPa½",
      "2.00 MPa½",
    ],
    correct: 1,
    feedback: "The blend is at 0.75 (16, 2, 4) + 0.25 (16, 10, 12) = (16, 4, 6) MPa½, so "
      + "Ra² = 4 (16 − 17)² + (4 − 6)² + (6 − 8)² = 12 and Ra = 3.46 MPa½.  "
      + "The pure solvents are at 6.00 and the 50:50 blend at 2.00; 3.00 omits the factor 4.",
  },
  {
    id: "basis-by-hand", steps: [4],
    q: "A hexane (V = 131.6 cm³/mol) + nitromethane (V = 54.10 cm³/mol) blend is declared at the mole "
      + "fraction 0.5 of nitromethane.  What is the volume fraction of nitromethane used by the average?",
    options: [
      "0.500",
      "0.709",
      "0.411",
      "0.291",
    ],
    correct: 3,
    feedback: "φ = 0.5 × 54.10 / (0.5 × 131.6 + 0.5 × 54.10) = 54.10 / 185.7 = 0.291.  "
      + "The ratio of the molar volumes, 0.411, is not a fraction, and 0.709 is the fraction of hexane.",
  },
  {
    id: "variance-identity", steps: [3],
    q: "Two solvents have the parameter 10 and 20 MPa½ at the volume fractions 0.25 and 0.75; the solute has "
      + "18 MPa½.  By the identity of the derivation, what is the energy term Σ φᵢ "
      + "(δᵢ − δ₀)² less the pair term Σ φᵢ φⱼ "
      + "(δᵢ − δⱼ)²?",
    options: [
      "0.25 MPa",
      "19.0 MPa",
      "18.75 MPa",
      "0.50 MPa",
    ],
    correct: 0,
    feedback: "The average is 0.25 × 10 + 0.75 × 20 = 17.5 MPa½, and (17.5 − 18)² = 0.25 MPa.  "
      + "Directly: 0.25 × 64 + 0.75 × 4 = 19.0 and the pair term is 0.25 × 0.75 × 100 = 18.75, "
      + "and 19.0 − 18.75 = 0.25.",
  },
];
