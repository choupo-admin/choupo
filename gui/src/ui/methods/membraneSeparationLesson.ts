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
  The membrane as a separator, the chapter, as DATA (tool id
  `membrane-separation`, the FIRST chapter of the Membranes family; BACKLOG
  C674, step-0 verdict S1 of 2026-12-12).

  THE TASK, in one sentence: given a feed and a selective barrier, write the
  balances that hold for every membrane process (overall, component, recovery,
  stage cut, rejection), name the driving force and the flux law of each
  variant, and see where the concentration at the wall differs from the bulk.

  WHY THIS IS THE DOOR.  The family held one chapter, the batch filtration of
  a UF or NF solution, which opens on a closed-form calculation; electrodialysis,
  gas separation and pervaporation were not named.  This chapter starts at the
  system: a feed, a barrier, a permeate and a retentate.  Its first figure and
  first equation hold for reverse osmosis, nanofiltration, ultrafiltration,
  microfiltration, gas separation, pervaporation and electrodialysis alike.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`):
  each step is one section, titled by its quantity.  The problems are open
  problems on new states with the worked solution apart from the statement
  (the owner's criterion); the chapter carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked example is a live
  run of steady/membranes/membrane01_RO_NaCl_seawater, read by
  membraneSeparationFacts.ts; the problems are balances of the page on the
  numbers of each statement.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const SEPARATION_OPENING = "A membrane separates a feed into two streams by a barrier that lets some "
  + "species through faster than others.  The stream that has crossed the barrier is the permeate and the "
  + "stream that has not is the retentate.  Whatever the variant, whether reverse osmosis, nanofiltration, "
  + "ultrafiltration, microfiltration, gas separation, pervaporation or electrodialysis, the balances are the "
  + "same: the mass of each component entering equals the mass leaving in the two outlets.  Two numbers "
  + "describe the split, the recovery and the rejection.  What differs between variants is the driving force "
  + "that pushes the permeate across and the law that relates the flux to it: a pressure in excess of the "
  + "osmotic pressure, a partial pressure, an activity or an electric potential.  Every variant shares one "
  + "complication at the barrier: the retained species accumulate in a layer next to it, so that the "
  + "concentration at the wall exceeds the concentration in the bulk.";

export const SEPARATION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The system: one feed, two products",
    body: "The system is the membrane module with its feed channel and its permeate channel.  One stream "
      + "enters, the feed, and two leave, the retentate along the feed channel and the permeate through the "
      + "barrier.  At {@steady-state|steady state} nothing accumulates, so the mass flow of the feed equals the sum of the "
      + "mass flows of the two outlets, and so does the mass flow of every component that is neither "
      + "created nor consumed, which includes every component of a physical separation.  These balances "
      + "hold without any model of the barrier: they are the check that a measured or a computed split "
      + "must pass before anything else is read from it.  The barrier does not make the split; it only "
      + "fixes how large the permeate flow is and how its composition differs from that of the feed.  "
      + "A membrane never separates completely, so the permeate also carries some of the retained component, "
      + "and the retentate also keeps some of the permeating one.",
    formula: String.raw`m_F = m_P + m_R, \qquad m_F\,w_{F,i} = m_P\,w_{P,i} + m_R\,w_{R,i}`,
    where: [
      { sym: "m_F", means: "Mass flow of the feed.", unit: "kg/s" },
      { sym: "m_P", means: "Mass flow of the permeate.", unit: "kg/s" },
      { sym: "m_R", means: "Mass flow of the retentate.", unit: "kg/s" },
      { sym: "w_{F,i}", means: "Mass fraction of component \\(i\\) in the feed.", unit: "kg/kg" },
      { sym: "w_{P,i}", means: "Mass fraction of component \\(i\\) in the permeate.", unit: "kg/kg" },
      { sym: "w_{R,i}", means: "Mass fraction of component \\(i\\) in the retentate.", unit: "kg/kg" },
    ],
    note: "On a molar basis the same balances hold for a process without reaction; a gas-separation module "
      + "is written on moles because its permeate and retentate pressures differ.  Electrodialysis adds "
      + "a second pair of outlets, the diluate and the concentrate, and a balance for the ions on the "
      + "electric current; the two product streams are still the feed split in two.",
  },
  {
    n: 2,
    title: "Recovery, stage cut and rejection",
    defines: [
      { id: "stage-cut", name: "Stage cut", terms: ["stage cut"] },
      { id: "rejection", name: "Rejection", terms: ["observed rejection", "intrinsic rejection", "salt rejection"] },
    ],
    body: "Two numbers describe the split.  The {@recovery|recovery} \\(Y\\) is the fraction of the feed that becomes "
      + "permeate, on a volume basis for liquids.  For a gas module the same fraction on a molar basis is "
      + "the stage cut \\(\\theta\\).  The rejection \\(R\\) measures how much of a retained component stays "
      + "behind.  The observed rejection \\(R_\\mathrm{obs}\\) compares the permeate with the bulk feed and "
      + "is the quantity measured at the module; the intrinsic rejection \\(R_\\mathrm{int}\\) compares the "
      + "permeate with the concentration at the membrane wall \\(c_m\\), ; it removes the effect of "
      + "polarisation but not of the flux: in the solution-diffusion model \\(R_\\mathrm{int} = J_v/(J_v + B)\\), so it falls "
      + "along the channel as the net pressure, and with it the water {@flux|flux}, falls.  The two differ "
      + "whenever the wall is more concentrated than the bulk, so a rejection quoted without its basis "
      + "is not a number that can be used.  Recovery and rejection are not independent of the retentate: "
      + "with a given rejection, a higher recovery leaves the retained component in less retentate, and "
      + "the retentate concentration rises with it.  The concentration of the retentate follows from the "
      + "{@component-balance|component balance}, for outlets of equal density.",
    formula: String.raw`R_\mathrm{obs} = 1 - \frac{c_P}{c_F}`,
    derivation: [
      { step: "Recovery and stage cut are the permeate fraction of the feed, by volume or by moles.",
        eq: String.raw`Y = \frac{Q_P}{Q_F}, \qquad \theta = \frac{n_P}{n_F}` },
      { step: "The component balance on the retained species, with the volumes of the two outlets adding "
        + "to the volume of the feed, gives the retentate concentration.",
        eq: String.raw`c_R = \frac{c_F - Y\,c_P}{1 - Y}` },
      { step: "The intrinsic rejection takes the concentration at the wall in place of the bulk feed.",
        eq: String.raw`R_\mathrm{int} = 1 - \frac{c_P}{c_m}` },
    ],
    where: [
      { sym: "R_\\mathrm{obs}", means: "Observed rejection of the retained component.", unit: "dimensionless" },
      { sym: "R_\\mathrm{int}", means: "Intrinsic rejection.", unit: "dimensionless" },
      { sym: "R", means: "Rejection, either basis.", unit: "dimensionless" },
      { sym: "c_F", means: "Mass concentration of the retained component in the feed.", unit: "kg/m³" },
      { sym: "c_P", means: "Mass concentration of the retained component in the permeate.", unit: "kg/m³" },
      { sym: "c_R", means: "Mass concentration of the retained component in the retentate.", unit: "kg/m³" },
      { sym: "c_m", means: "Mass concentration of the retained component at the membrane wall.", unit: "kg/m³" },
      { sym: "Y", means: "Recovery: permeate flow over feed flow, by volume.", unit: "dimensionless" },
      { sym: "\\theta", means: "Stage cut: permeate flow over feed flow, in moles.", unit: "dimensionless" },
      { sym: "Q_F", means: "Volume flow of the feed.", unit: "m³/s" },
      { sym: "Q_P", means: "Volume flow of the permeate.", unit: "m³/s" },
      { sym: "n_F", means: "Molar flow of the feed.", unit: "mol/s" },
      { sym: "n_P", means: "Molar flow of the permeate.", unit: "mol/s" },
    ],
    note: "For a retained component at complete rejection, \\(c_P = 0\\) and \\(c_R = c_F/(1 - Y)\\): the "
      + "retentate is more concentrated than the feed by the reciprocal of the fraction left.  For the "
      + "permeating component of a gas mixture the balance runs the other way, and \\(\\theta\\) with the "
      + "permeate composition fixes the composition of the retentate by the component balance of the "
      + "previous section.",
  },
  {
    n: 3,
    title: "Flux, permeance and driving force",
    defines: [
      { id: "permeance", name: "Permeance", terms: ["permeance", "permeances"] },
    ],
    body: "The {@flux|flux} of a species through the barrier, in moles or in volume per unit area and time, is "
      + "proportional to the {@driving-force|driving force} acting on it, with a coefficient that belongs to the membrane "
      + "and the species, the permeance.  This is the one law common to all variants.  In the solution-diffusion model "
      + "(Wijmans and Baker, 1995) the species dissolves in the barrier, diffuses across it under a "
      + "gradient of {@chemical-potential|chemical potential}, and leaves on the other side; each variant is that gradient "
      + "written in its own measurable form.  In reverse osmosis and nanofiltration the driving force "
      + "for water is the pressure difference across the membrane less the difference of osmotic pressure "
      + "between the wall and the permeate; the solute crosses by its own concentration difference and the "
      + "pressure does not push it.  In ultrafiltration and microfiltration the retained solute has a "
      + "small osmotic pressure, and the flux is the pressure difference over the sum of the resistances "
      + "of the membrane and of the layer deposited on it.  In gas separation the driving force of each "
      + "species is its partial-pressure difference.  In pervaporation the feed is liquid and the "
      + "permeate leaves as vapour under vacuum, so the driving force is the difference of the activity "
      + "of the species, expressed as a {@vapour-pressure|vapour pressure}.  In electrodialysis the membrane is charged and "
      + "the driving force is an electric potential: the current carries the ions, and Faraday's law, "
      + "with a current efficiency below one, gives the moles of salt moved.",
    formula: String.raw`J_i = L_i\,\Delta\phi_i`,
    derivation: [
      { step: "Reverse osmosis and nanofiltration: water flux by the net pressure; solute flux by the "
        + "concentration difference between the wall and the permeate.",
        eq: String.raw`J_w = A\,(\Delta p - \Delta\pi), \qquad J_s = B\,(c_m - c_P)` },
      { step: "Ultrafiltration and microfiltration: Darcy's law with the resistance of the membrane and "
        + "of the deposit in series.",
        eq: String.raw`J_v = \frac{\Delta p}{\mu\,(R_m + R_f)}` },
      { step: "Gas separation: permeability over thickness, times the difference of {@partial-pressure|partial pressure}, "
        + "feed side against permeate side.",
        eq: String.raw`J_i = \frac{\Pi_i}{\ell}\,(p_F\,x_i - p_P\,y_i)` },
      { step: "Pervaporation: the same form with the feed-side activity, written through the saturation "
        + "pressure, and the permeate-side partial pressure.",
        eq: String.raw`J_i = \frac{\Pi_i}{\ell}\,(\gamma_i\,x_i\,p_i^{\mathrm{sat}} - y_i\,p_P)` },
      { step: "Electrodialysis: Faraday's law for a stack of \\(N\\) cell pairs at current \\(I\\); the "
        + "ions removed from the diluate.",
        eq: String.raw`n_\mathrm{ion} = \frac{\xi\,N\,I}{z\,F_\mathrm{a}}` },
    ],
    where: [
      { sym: "J_i", means: "Flux of species \\(i\\) through the barrier.", unit: "mol/(m² s) or m/s" },
      { sym: "L_i", means: "Permeance of the membrane to species \\(i\\): the coefficient of the driving force.",
        unit: "flux per unit of driving force" },
      { sym: "\\Delta\\phi_i", means: "Driving force on species \\(i\\) in the form of the variant: a pressure "
        + "less an osmotic pressure, a partial-pressure difference, an activity difference, or an electric potential.",
        unit: "Pa or V" },
      { sym: "J_w", means: "Volume flux of water, the permeate volume flow per unit membrane area.", unit: "m/s" },
      { sym: "J_s", means: "Flux of the solute.", unit: "kmol/(m² s)" },
      { sym: "J_v", means: "Volume flux of the permeate in filtration.", unit: "m/s" },
      { sym: "A", means: "Water permeability of the membrane.", unit: "m/(s Pa)" },
      { sym: "B", means: "Solute permeability of the membrane.", unit: "m/s" },
      { sym: "\\Delta p", means: "Pressure difference across the membrane, feed side less permeate side.", unit: "Pa" },
      { sym: "\\Delta\\pi", means: "Osmotic-pressure difference between the wall and the permeate.", unit: "Pa" },
      { sym: "\\mu", means: "Viscosity of the permeate.", unit: "Pa s" },
      { sym: "R_m", means: "Hydraulic resistance of the clean membrane.", unit: "1/m" },
      { sym: "R_f", means: "Hydraulic resistance of the deposited layer.", unit: "1/m" },
      { sym: "\\Pi_i", means: "Permeability of the membrane to species \\(i\\).", unit: "mol m/(m² s Pa)" },
      { sym: "\\ell", means: "Thickness of the selective layer.", unit: "m" },
      { sym: "p_F", means: "Total pressure on the feed side.", unit: "Pa" },
      { sym: "p_P", means: "Total pressure on the permeate side.", unit: "Pa" },
      { sym: "x_i", means: "Mole fraction of \\(i\\) in the feed liquid or gas.", unit: "mol/mol" },
      { sym: "y_i", means: "Mole fraction of \\(i\\) in the permeate.", unit: "mol/mol" },
      { sym: "\\gamma_i", means: "{@activity-coefficient|Activity coefficient} of \\(i\\) in the feed liquid.", unit: "dimensionless" },
      { sym: "p_i^{\\mathrm{sat}}", means: "{@saturation|Saturation pressure} of pure \\(i\\) at the feed temperature.", unit: "Pa" },
      { sym: "n_\\mathrm{ion}", means: "Molar flow of ion pairs moved from diluate to concentrate.", unit: "mol/s" },
      { sym: "\\xi", means: "Current efficiency: the fraction of the current carried by the ion considered.",
        unit: "dimensionless" },
      { sym: "N", means: "Number of cell pairs in the stack.", unit: "dimensionless" },
      { sym: "I", means: "Electric current.", unit: "A" },
      { sym: "z", means: "Charge number of the ion.", unit: "dimensionless" },
      { sym: "F_\\mathrm{a}", means: "Faraday constant, 96 485 C/mol.", unit: "C/mol" },
    ],
    note: "The osmotic pressure of a dilute solution is \\(\\pi = \\nu\\,c\\,R\\,T\\), with \\(\\nu\\) the "
      + "number of ions per formula unit, \\(c\\) the molar concentration, \\(R\\) the gas constant and "
      + "\\(T\\) the temperature.  It is the van 't Hoff relation and is exact only as the concentration "
      + "tends to zero; a concentrated brine is priced from its activity of water.",
  },
  {
    n: 4,
    title: "Concentration polarisation: the wall is not the bulk",
    defines: [
      { id: "concentration-polarisation", name: "Concentration polarisation", terms: ["concentration polarisation", "concentration polarization"] },
    ],
    body: "The permeate carries water through the barrier and leaves the retained species behind.  They "
      + "accumulate in a thin layer next to the wall, until the diffusion back into the bulk balances the "
      + "convection toward the wall.  This build-up is concentration polarisation: at steady state the concentration at the wall \\(c_m\\) exceeds the "
      + "concentration in the bulk \\(c_b\\), and the film model of mass transfer gives the ratio from "
      + "the flux and the {@mass-transfer-coefficient|mass-transfer coefficient} \\(k\\) of the channel.  The consequences are the same "
      + "in every variant that retains a solute: the osmotic pressure is that of the wall, so the net "
      + "driving force of reverse osmosis is smaller than the bulk value predicts; the solute flux "
      + "through the barrier, driven by \\(c_m\\), is larger, so the observed rejection is below the "
      + "intrinsic one; and, if the wall concentration reaches the solubility of a salt or the gel "
      + "concentration of a macromolecule, a deposit forms.  The polarisation index "
      + "\\(\\Gamma\\) measures the excess.  A flux calculated on the bulk concentration is therefore "
      + "too high, and by an amount that grows with the flux itself.",
    formula: String.raw`\frac{c_m - c_P}{c_b - c_P} = \exp\!\left(\frac{J_v}{k}\right), \qquad \Gamma = \frac{c_m - c_b}{c_b}`,
    where: [
      { sym: "c_b", means: "Concentration of the retained component in the bulk of the feed channel, in kmol/m³ as the engine prints it.", unit: "kmol/m³" },
      { sym: "k", means: "Mass-transfer coefficient of the feed channel.", unit: "m/s" },
      { sym: "\\Gamma", means: "Polarisation index: the relative excess of the wall concentration.", unit: "dimensionless" },
      { sym: "\\pi", means: "Osmotic pressure of the solution.", unit: "Pa" },
      { sym: "\\nu", means: "Number of ions per formula unit; 2 for NaCl.", unit: "dimensionless" },
      { sym: "c", means: "Molar concentration of the solute, in kmol/m³ as the engine prints it.", unit: "kmol/m³" },
      { sym: "R_\\mathrm{g}", means: "Universal gas constant, 8.314 J/(mol K).", unit: "J/(mol K)" },
      { sym: "T", means: "Absolute temperature.", unit: "K" },
    ],
    note: "The film model with the suction correction the engine adds for a flux through the wall "
      + "differs from the form above by terms of the order of the ratio of the flux to the "
      + "mass-transfer coefficient.  The flux enters on both sides of the relation: the flux sets the "
      + "wall concentration, and the wall concentration, through \\(\\Delta\\pi\\), sets the flux.  The "
      + "pair is solved together.",
  },
  {
    n: 5,
    title: "Variants and the chapters that follow",
    body: "The figure sets the seven variants against what each sends through the barrier, its driving "
      + "force and its flux law, with the cases of the engine that treat it.  The balances of the first "
      + "two sections apply to every row.  Reverse osmosis and nanofiltration run on one law, with the "
      + "solute permeability and the polarisation of the previous section; the engine solves their "
      + "spiral-wound module along the channel and treats the first example of this chapter.  "
      + "Ultrafiltration and microfiltration differ by the resistance of the deposit; the engine's gel "
      + "law covers the limit of a polarised macromolecule, and the next chapter, Batch filtration, "
      + "follows a batch of UF or NF feed through concentration and diafiltration.  Electrodialysis "
      + "has a stack unit and a batch form in the engine.  Gas separation and pervaporation have no "
      + "unit in the engine; their balances are those of the first sections and their fluxes are "
      + "written here only.",
  },
  {
    n: 6,
    title: "Example: seawater reverse osmosis through one element",
    body: "The balances and the polarisation of the previous sections are read from a run of the engine: "
      + "one spiral-wound reverse-osmosis element receives a sodium chloride solution of seawater "
      + "strength at 55 bar and splits it into permeate and retentate.  The first table closes the "
      + "balances of Section 1 on water and on salt.  The second gives the recovery and the rejection "
      + "of Section 2.  The third takes three points along the channel, from the feed end to the "
      + "retentate end, and tests the flux law of Section 3 with the wall concentration of Section 4 "
      + "and, beside it, with the bulk concentration.",
  },
];

export const SEPARATION_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "balances-model-free",
    title: "What holds for every variant, and what does not",
    body: "The balances of the first two sections need no model of the barrier and hold for every variant.  "
      + "The flux laws of the third section are the simplest form of each variant: the solution-diffusion "
      + "form for water in reverse osmosis, Darcy's law for filtration, a constant permeability for a gas "
      + "or a vapour.  Real membranes depart from them: plasticisation and swelling in gas separation "
      + "and pervaporation, coupling of the fluxes in nanofiltration, and the dependence of the current "
      + "efficiency on concentration and current density in electrodialysis.",
  },
  {
    id: "engine-units",
    title: "Engine units",
    body: "The engine has the spiral-wound module with its transport laws (solution-diffusion, constant "
      + "rejection, gel polarisation, SDEM, DSPM-DE), the electrodialysis stack and its batch form, and a "
      + "batch diafilter.  It has no gas-separation or pervaporation unit.  The rows of the figure for "
      + "those two variants, and Problem 3, are balances of the page.",
  },
  {
    id: "osmotic-model",
    title: "Osmotic pressure by the van 't Hoff relation",
    body: "The page computes the osmotic pressure as \\(\\nu c R T\\), which is the engine's default model and "
      + "sets the osmotic coefficient to one.  Concentrated brines depart from it; the engine offers a "
      + "{@pitzer-equations|Pitzer} model for them, declared by the case.  The flux of the example reproduces the "
      + "membrane record's permeability within one per cent on the van 't Hoff pressure, a "
      + "check of the model on this one case and not a proof of it at other concentrations.",
  },
  {
    id: "recovery-basis",
    title: "Recovery on a volume basis",
    body: "The engine's recovery is the permeate volume over the feed volume, and it converts the permeate "
      + "volume to mass at the density of the feed.  The page's water recovery, on the mass of water, is a "
      + "different number with its own name; the table gives both and the reason they differ.",
  },
  {
    id: "rejection-basis",
    title: "The basis of the observed rejection",
    body: "The engine's observed rejection agrees with one minus the ratio of the mass fractions of the "
      + "solute in the permeate and in the feed.  A ratio of mass concentrations differs from it by the "
      + "ratio of the two densities; a ratio of mole fractions differs by the ratio of the mean molar masses.  "
      + "Both differences are small for dilute solutions and not zero.",
  },
  {
    id: "intrinsic-rejection-average",
    title: "Intrinsic rejection from an average modulus",
    body: "The page takes the intrinsic rejection of the example from the observed rejection and the "
      + "polarisation index averaged along the channel.  That is an estimate: the engine's local intrinsic "
      + "rejection varies along the channel with the local flux and concentration.",
  },
  {
    id: "variant-table",
    title: "The cells of the variants table",
    body: "The classification of the variants by what permeates and by the driving force follows the "
      + "membrane-technology textbooks in the list below; the content of each cell, and the assignment of "
      + "engine cases to rows, are the page's, with no page of those books verified for it.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The data of the four problems.  Each solution is computed from these
 *  numbers by membraneSeparationFacts.ts. */
export const SEPARATION_PROBLEM = {
  /** Problem 1: brackish-water RO, volume basis, equal densities */
  feedFlow: 100, cF: 2000, recovery: 0.75, rejection: 0.98,
  /** Problem 2: polarised RO of NaCl at 25 degrees C; bar, kmol/m3, m/s, m/(s bar) */
  cBulk: 0.50, dp: 50, A: 1.0e-6, k: 5.0e-5, T: 298.15, nu: 2,
  /** Problem 3: gas separation, kmol/h, mole fractions, bar */
  gasFeed: 100, xF: 0.20, yP: 0.55, xR: 0.05, pF: 2, pP: 1, yP2: 0.35,
  /** Problem 4: electrodialysis; m3/h, g/L, g/mol, cell pairs, current efficiency, A/m2 */
  edFlow: 2.0, edIn: 2.0, edOut: 0.5, MNaCl: 58.44, pairs: 50, xi: 0.85, iLim: 250,
} as const;

export interface SeparationProblem { n: number; title: string; statement: string }

const B = SEPARATION_PROBLEM;
/** A fraction as a percentage without binary-fraction noise. */
const pc = (x: number): string => String(Math.round(x * 1000) / 10);
export const SEPARATION_PROBLEMS: readonly SeparationProblem[] = [
  {
    n: 1, title: "Balances of a brackish-water module",
    statement: `A reverse-osmosis module receives ${B.feedFlow} m³/h of brackish water with ${B.cF} mg/L of salt.  `
      + `The recovery is ${pc(B.recovery)} % and the observed rejection of salt is ${pc(B.rejection)} %.  `
      + "Take all streams as having the density of water.  Calculate the flows of permeate and retentate, "
      + "the salt concentration of the permeate and of the retentate, and the salt flow in each of the three streams, "
      + "and confirm that the salt balance closes.",
  },
  {
    n: 2, title: "Flux with a polarised wall",
    statement: `A sodium chloride solution of ${B.cBulk} kmol/m³ at ${Math.round(B.T - 273.15)} °C is fed at a pressure `
      + `${B.dp} bar above the permeate pressure.  The membrane has a water permeability of ${Math.round(B.A * 1e6)} × 10⁻⁶ `
      + `m/(s bar), rejects the salt completely, and the channel has a mass-transfer coefficient of `
      + `${Math.round(B.k * 1e5)} × 10⁻⁵ m/s.  Take the osmotic pressure as ν c R T with ν = 2 and the film relation `
      + "of the chapter.  Calculate the water flux and the wall concentration, and the flux that "
      + "results when the bulk concentration is used in place of the wall concentration.",
  },
  {
    n: 3, title: "Stage cut of a gas-separation module",
    statement: `A membrane module receives ${B.gasFeed} kmol/h of a gas mixture with ${pc(B.xF)} mol % of the `
      + `faster species at ${B.pF} bar.  The permeate, at ${B.pP} bar, is specified to hold ${pc(B.yP)} mol % of it `
      + `and the retentate ${pc(B.xR)} mol %.  (a) Calculate the stage cut, the permeate and retentate flows, and the `
      + "fraction of the faster species that reaches the permeate.  (b) Decide whether this permeate "
      + "composition can be attained at these pressures, taking the highest value the pressures permit at "
      + `the feed end of the module.  (c) Repeat (a) for a permeate of ${pc(B.yP2)} mol %.`,
  },
  {
    n: 4, title: "Current of an electrodialysis stack",
    statement: `A stack of ${B.pairs} cell pairs desalts ${B.edFlow} m³/h of sodium chloride solution `
      + `from ${B.edIn} g/L to ${B.edOut} g/L.  The current efficiency is ${B.xi}.  Take the molar mass `
      + `as ${B.MNaCl} g/mol and the density of the diluate as that of water.  Calculate the molar flow of `
      + "salt removed and the current that removes it, and the least membrane area per cell pair if the "
      + `limiting current density at the diluate outlet is ${B.iLim} A/m².`,
  },
];
