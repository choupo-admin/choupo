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
  The radiation of a pool fire, and the distance it sets, as the text of a
  handbook chapter (C83, 2026-10-17; handbook form C535, 2026-12-06).  The
  thirteen sections are the old steps, kept by number, so that the quiz and the
  links of other chapters keep their targets.

  WHAT WAS READ AND WHAT WAS NOT, said once here and again in the chapter, in
  POOL_SOURCES.  The public-domain sources (US Bureau of Mines, US EPA, HUD's
  regulation, NIST and NBS reports) were read in full where used.  Two
  journal papers were read for the equations they print (Shokri & Beyler;
  Crocker & Napier), and nothing beyond an equation and its constants is
  taken from them.  The primary sources of three correlations -- Thomas
  (1963), Mudan & Croce (an SFPE Handbook chapter), Burgess, Strasser &
  Grumer (1961) -- were NOT read, and each says through which read source it
  was reached.  No per-fuel table of a no-grant handbook is used: the chapter
  calibrates k-beta on a public-domain NIST measurement instead.

  NOTHING IS QUOTED.  No sentence of any source is reproduced in quotation
  marks, and the test refuses a quotation mark in the steps.

  EVERY CORRELATION carries the file and line it is COMPUTED at (poolFire.ts,
  in the limit "Where the chapter's arithmetic is computed") and every engine
  claim the file and line it was READ at; the test holds each citation to the
  line it names.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** Every source the chapter leans on, with what was taken from it, how it was
 *  reached, and its licence status.  Drawn at the foot of the chapter. */
export interface PoolFireSource { id: string; cite: string; used: string }

export const POOL_SOURCES: readonly PoolFireSource[] = [
  { id: "usbm-b680",
    cite: "J. M. Kuchta, Investigation of Fire and Explosion Accidents in the "
      + "Chemical, Mining, and Fuel-Related Industries -- A Manual, US Bureau "
      + "of Mines Bulletin 680 (1986)",
    used: "READ (US government work, public domain): Table 21, the linear "
      + "burning rate at infinite diameter and the fraction radiated, after "
      + "Burgess and Zabetakis (methanol 0.17 cm/min and 17 %); Eq. 74, the "
      + "Burgess expression for that rate; Appendix A, methanol's net heat "
      + "of combustion (159 kcal/mol); Table 45, the radiation thresholds "
      + "after Lawson and Hird (pain after a short time at 0.1 cal/(s cm2))." },
  { id: "burgess-1961",
    cite: "D. S. Burgess, A. Strasser, J. Grumer, Diffusive burning of liquid "
      + "fuels in open trays, Fire Research Abstracts and Reviews 3 (1961) "
      + "177; D. S. Burgess, M. G. Zabetakis, Fire and Explosion Hazards "
      + "Associated with Liquefied Natural Gas, US Bureau of Mines RI 6099 "
      + "(1962)",
    used: "the burning-rate correlation m''_inf = 0.001 dHc/dHg.  NOT READ: "
      + "no copy could be reached.  The correlation came through three read "
      + "sources that print it: the EPA guidance (Eq. D-23), Shokri and "
      + "Beyler (Eq. 5) and Bulletin 680 (Eq. 74)." },
  { id: "epa-rmp",
    cite: "US EPA, Risk Management Program Guidance for Offsite Consequence "
      + "Analysis, Appendix D (EPA 550-B-99-009, April 1999); and the rule it "
      + "serves, 40 CFR 68.22(a)(2)(ii)",
    used: "READ (US government work, public domain): the point-source model "
      + "(Eq. D-22), the burning-rate correlation with its constant 0.0010 "
      + "(Eq. D-23), the endpoint of 5 kW/m2 for 40 s and its reading as "
      + "second-degree burns, the thermal dose t q^(4/3) (Eq. D-33), and the "
      + "guidance's own assumptions (a radiated fraction of 0.4 and a "
      + "transmissivity of 1)." },
  { id: "hud-24cfr51",
    cite: "24 CFR 51.203, Safety standards (HUD, Siting of HUD-assisted "
      + "projects near hazardous operations)",
    used: "READ (a US regulation, public domain; through the Legal "
      + "Information Institute's copy of the eCFR text): 10,000 Btu/(h ft2) "
      + "for buildings and 450 Btu/(h ft2) for outdoor, unprotected areas of "
      + "congregation; converted to SI here." },
  { id: "nistir-6546",
    cite: "K. B. McGrattan, H. R. Baum, A. Hamins, Thermal Radiation from "
      + "Large Pool Fires, NISTIR 6546 (NIST, 2000)",
    used: "READ (US government work, public domain): the point-source and "
      + "solid-flame models and why the first is conservative near a fire, "
      + "the energy balance of the flame's side (Eq. 2: the radiated power "
      + "equals perimeter times height times emissive power), smoke "
      + "obscuration, and a transmissivity of 1 as the conservative choice." },
  { id: "nist-tn2082",
    cite: "R. Falkenstein-Smith, K. Sung, J. Chen, K. Harris, A. Hamins, The "
      + "Structure of Medium-Scale Pool Fires, NIST Technical Note 2082 "
      + "(2020), doi:10.6028/NIST.TN.2082",
    used: "READ (US government work, public domain): Table 1, the mean flame "
      + "heights of 30 cm methanol and acetone fires (36.4 and 91.5 cm), and "
      + "Table 5, the averages of the measured burning flux (13.2 and "
      + "18.3 g/(m2 s)) and radiative fraction (0.20 and 0.27) of the studies "
      + "it compiles.  Its heats of combustion were NOT used: it takes them "
      + "from a handbook, and this chapter derives its own from the catalogue." },
  { id: "nist-tn2083",
    cite: "K. Sung, J. Chen, M. Bundy, M. Fernandez, A. Hamins, The Thermal "
      + "Character of a 1 m Methanol Pool Fire, NIST Technical Note 2083 "
      + "(2020), doi:10.6028/NIST.TN.2083",
    used: "READ (US government work, public domain): a 1.00 m pan burning "
      + "12.8 g/s, a radiative fraction of 0.22 and a mean flame height of "
      + "1.10 m -- held back as the check of the curve calibrated at 30 cm." },
  { id: "nbsir-88-3755",
    cite: "D. W. Stroup, Naval Fire Fighting Trainers -- Thermal Radiation "
      + "Effects Associated with the 19F4 FFT, NBSIR 88-3755 (NBS, 1988)",
    used: "READ (US government work, public domain): the solid-flame "
      + "procedure (flux = transmissivity times view factor times emissive "
      + "power), Heskestad's flame height (Eq. 11) and the range of "
      + "Q^(2/5)/D, 7 to 700, it was tested over, and the vertical-cylinder "
      + "view factors it attributes to Raj and Kalelkar and to Sparrow.  Its "
      + "typesetting of those view factors drops two square roots, so the "
      + "chapter uses Shokri and Beyler's printing, and the test checks that "
      + "printing against a numerical integration of the definition." },
  { id: "shokri-beyler-1989",
    cite: "M. Shokri, C. L. Beyler, Radiation from large pool fires, Journal "
      + "of Fire Protection Engineering 1 (1989) 141-149",
    used: "READ (a copyrighted journal paper; equations cited, no table "
      + "reproduced): the burning flux m'' = m''_inf (1 - exp(-k beta D)) "
      + "(Eq. 4), the asymptote 0.001 dHc/dHg (Eq. 5), Heskestad's height "
      + "(Eq. 3), the view factor to a vertical target (Eq. 6b), and Mudan and "
      + "Croce's emissive power with its constants and its stated scope -- "
      + "gasoline, kerosene and JP-4 flames (Eq. 10).  Their own fit of the "
      + "emissive power (Eq. 9) is named and not used." },
  { id: "mudan-croce",
    cite: "K. S. Mudan, P. A. Croce, Fire hazard calculations for large open "
      + "hydrocarbon fires, SFPE Handbook of Fire Protection Engineering, "
      + "1st ed. (NFPA, 1988), section 2 chapter 4; K. S. Mudan, Thermal "
      + "radiation hazards from hydrocarbon pool fires, Progress in Energy "
      + "and Combustion Science 10 (1984) 59-80",
    used: "the smoke-obscured emissive power E = 140 exp(-0.12 D) + "
      + "20 (1 - exp(-0.12 D)) kW/m2.  NOT READ: the handbook grants no "
      + "redistribution and no copy of either was read; the form and the "
      + "constants came through Shokri and Beyler (Eq. 10)." },
  { id: "thomas-1963",
    cite: "P. H. Thomas, The size of flames from natural fires, Ninth "
      + "Symposium (International) on Combustion (Academic Press, 1963) "
      + "844-859",
    used: "the mean flame length L/D = 42 (m''/(rho_a sqrt(g D)))^0.61.  NOT "
      + "READ: reached through Crocker and Napier (Eq. 2), below." },
  { id: "crocker-napier-1986",
    cite: "W. P. Crocker, D. H. Napier, Thermal radiation hazards of liquid "
      + "pool fires and tank fires, IChemE Symposium Series No. 97 (1986)",
    used: "READ (a copyrighted symposium paper; one equation cited): "
      + "Thomas's flame-length correlation, its constants 42 and 0.61 and its "
      + "symbols." },
  { id: "heskestad-1983",
    cite: "G. Heskestad, Luminous heights of turbulent diffusion flames, Fire "
      + "Safety Journal 5 (1983) 103-108",
    used: "L = 0.23 Q^(2/5) - 1.02 D.  NOT READ: reached through NBSIR "
      + "88-3755 (Eq. 11) and Shokri and Beyler (Eq. 3)." },
  { id: "catalogue",
    cite: "The Choupo component catalogue, data/standards/components/"
      + "<name>.dat, and the engine's Component.cpp",
    used: "every property of a substance in this chapter: the formula, molar "
      + "mass, normal boiling point, critical temperature, latent heat at the "
      + "boiling point, liquid molar volume, liquid heat capacity and "
      + "ideal-gas formation enthalpy of the fuel, and the formation "
      + "enthalpies of O2, CO2 and H2O.  The Watson latent heat and the "
      + "gas-to-liquid crossing are the engine's own rules." },
  { id: "layout-case",
    cite: "tutorials/plant/aceticAcid02_plant/system/layoutDict",
    used: "its separation table, read from the file: the kinds, the distances, "
      + "the measure word and its own statement that the distances are "
      + "author-set assumptions taken from no published spacing table." },
];


/** The chapter's first paragraph: its summary. */
export const POOL_OPENING = "The thermal radiation a receiver takes from a pool fire falls with the distance from the "
  + "fire, and a separation distance is the distance at which it has fallen to the flux a given target can "
  + "bear.  The flux follows from the heat release \\(\\dot{Q}\\) of the pool, which is its burning flux "
  + "\\(\\dot{m}^{\\prime\\prime}\\) times its area times the heat of combustion \\(\\Delta h_\\mathrm{c}\\) "
  + "of the fuel, from the flame height \\(L\\), and from the radiative fraction \\(\\chi_\\mathrm{r}\\), "
  + "through one of two receiver models: a point source, \\(q = \\tau\\,\\chi_\\mathrm{r}\\,\\dot{Q}"
  + "/(4\\pi r^2)\\), and a solid cylinder of surface emissive power \\(E\\), \\(q = \\tau\\,F\\,E\\), with "
  + "a view factor \\(F\\).  The chapter evaluates both for methanol and acetone, every property of the "
  + "fuel read from the catalogue record the engine reads, and finds for each the distance to four published "
  + "thresholds.  The engine contains no fire-radiation model: the burning rate, the flame height, the "
  + "emissive power and the view factors are the arithmetic of this chapter, for a still atmosphere with "
  + "\\(\\tau = 1\\), and the distances are the consequence of one scenario, not a siting distance.";

export const POOL_STEPS: readonly LessonStep[] = [
  // ---- Radiant flux and distance -------------------------------------------------
  {
    n: 1,
    title: "Radiant flux and the distance to a threshold",
    body: "A burning pool releases most of its heat in the hot gases of its plume and a part, a "
      + "fifth to a third for the fuels of this chapter, as thermal radiation in every direction.  A "
      + "receiver (a person, a wall, a vessel) takes a share of that radiation which falls with "
      + "distance: from a small source, as the inverse square of the distance.  Harm starts at a level "
      + "of {@flux|flux}.  A person tolerates a low flux for minutes and is burned in seconds by a higher one; a "
      + "timber wall survives one flux and ignites at another.  A separation distance is therefore the "
      + "distance at which the flux has fallen to the level a given target bears.  The chapter builds "
      + "the flux from the fuel upward (the burning rate, the flame height, the emissive power), "
      + "applies two receiver models, and finds for each the distance to four published thresholds, "
      + "set beside the separation that a layout case declares.  The figure above draws the flux of "
      + "both models against the distance from the pool edge, with the thresholds and the layout case's "
      + "separations on it.  Every simplification of the model is listed under Limits.",
    formula: String.raw`q \propto \frac{1}{x^2}, \qquad q\left(x_\mathrm{t}\right) = q_\mathrm{t}`,
    where: [
      { sym: "q", means: "the radiant heat flux a target receives",
        unit: "W/m2" },
      { sym: "x", means: "the target's distance from the fire", unit: "m" },
      { sym: "x_\\mathrm{t}", means: "the distance at which the flux falls "
        + "to the threshold", unit: "m" },
      { sym: "q_\\mathrm{t}", means: "a threshold flux: the level a given "
        + "target can bear", unit: "W/m2" },
    ],
  },

  // ---- The pool -------------------------------------------------------------------
  {
    n: 2,
    title: "Heat of combustion from formation enthalpies",
    body: "The heat released per kilogram of fuel follows from Hess's law on the formation enthalpies "
      + "that the engine's catalogue carries for the fuel and its products.  The fuel C_aH_bO_c burns "
      + "to a CO2 and b/2 H2O and takes a + b/4 - c/2 O2.  With the water left as vapour the result is "
      + "the lower heating value, the one used in fire work, because the water leaves a flame as "
      + "steam.  The catalogue's formation enthalpies are those of the ideal gas, so the sum is the heat "
      + "of burning the fuel's vapour.  A pool burns a liquid, which must first be vaporised, so the "
      + "{@latent-heat|latent heat} at 25 °C is subtracted, by Watson's rule from the record's boiling point, "
      + "critical temperature and latent heat at the boiling point: the crossing the engine takes for a "
      + "record that carries no measured latent heat at 25 °C.  A record with one (its `vaporisation` datum: methanol's "
      + "here) the engine bridges by that datum; the chapter keeps Watson's rule for every fuel.  The textbook route reads a tabulated heat of "
      + "combustion; the chapter evaluates the engine's route and compares it, for methanol, with the "
      + "net heat of combustion that US Bureau of Mines Bulletin 680 lists (159 kcal/mol, "
      + "665 kJ/mol), two independent routes.",
    formula: String.raw`\Delta H_\mathrm{c}^\mathrm{vap} = \Delta H_\mathrm{f}^\mathrm{fuel} + \nu_{\ce{O2}}\,\Delta H_\mathrm{f}^{\ce{O2}} - a\,\Delta H_\mathrm{f}^{\ce{CO2}} - \frac{b}{2}\,\Delta H_\mathrm{f}^{\ce{H2O}}, \qquad \nu_{\ce{O2}} = a + \frac{b}{4} - \frac{c}{2}`,
    where: [
      { sym: "\\Delta H_\\mathrm{c}", means: "the lower heating value: the "
        + "heat released per mole burnt, water leaving as vapour, at "
        + "298.15 K (the superscript says whether the fuel is vapour or "
        + "liquid)", unit: "J/mol" },
      { sym: "\\Delta H_\\mathrm{f}", means: "a formation enthalpy at "
        + "298.15 K, ideal gas, of the species in the superscript, as its "
        + "catalogue record declares it (O2 is an element: zero)",
        unit: "J/mol" },
      { sym: "\\nu_{\\ce{O2}}", means: "the moles of O2 one mole of fuel "
        + "takes", unit: "-" },
      { sym: "a", means: "carbon atoms in the fuel molecule", unit: "-" },
      { sym: "b", means: "hydrogen atoms in the fuel molecule", unit: "-" },
      { sym: "c", means: "oxygen atoms in the fuel molecule", unit: "-" },
      { sym: "\\Delta H_\\mathrm{v}", means: "the latent heat of "
        + "vaporisation at the temperature in brackets", unit: "J/mol" },
      { sym: "\\Delta H_\\mathrm{v,b}", means: "the latent heat at the "
        + "normal boiling point, as the record declares it", unit: "J/mol" },
      { sym: "T", means: "a temperature", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "the critical temperature, from the "
        + "record", unit: "K" },
      { sym: "T_\\mathrm{b}", means: "the normal boiling point, from the "
        + "record", unit: "K" },
      { sym: "T_0", means: "the ambient temperature, 298.15 K in this chapter",
        unit: "K" },
      { sym: "\\Delta h_\\mathrm{c}", means: "the lower heating value of the "
        + "liquid per kilogram", unit: "J/kg" },
      { sym: "M", means: "the molar mass, from the record", unit: "kg/mol" },
    ],
    derivation: [
      { step: "The latent heat at T, from the record's value at the normal "
          + "boiling point (Watson, the engine's exponent 0.38):",
        eq: String.raw`\Delta H_\mathrm{v}(T) = \Delta H_\mathrm{v,b}\left(\frac{T_\mathrm{c} - T}{T_\mathrm{c} - T_\mathrm{b}}\right)^{0.38}` },
      { step: "The liquid gives less heat than its vapour by the latent "
          + "heat at the reference temperature:",
        eq: String.raw`\Delta H_\mathrm{c}^\mathrm{liq} = \Delta H_\mathrm{c}^\mathrm{vap} - \Delta H_\mathrm{v}\left(T_0\right)` },
      { step: "Per kilogram, by the record's molar mass:",
        eq: String.raw`\Delta h_\mathrm{c} = \frac{\Delta H_\mathrm{c}^\mathrm{liq}}{M}` },
    ],
    note: "The rules are the engine's: Watson at src/thermo/Component.cpp:1554-1560 "
      + "(Component::Hvap_latent), whose exponent 0.38 is the one home "
      + "closures::watsonLatent at src/thermo/DerivedClosures.H:85, and the "
      + "gas-to-liquid crossing at "
      + "Component.cpp:1367-1368.  The chapter's Watson reproduces the "
      + "24 076.63 J/mol the engine prints for acetone at 399.46 K in the "
      + "relief02 witness's pinned golden, to the last digit.",
  },
  {
    n: 3,
    title: "Burning rate: the Burgess correlation and one measurement",
    body: "A pool burns as fast as its flame feeds heat back to the surface to evaporate it.  Burgess, "
      + "Strasser and Grumer at the US Bureau of Mines found that the burning rate of a large pool "
      + "scales with the ratio of the heat of combustion of a kilogram to the heat needed to warm it "
      + "to the boiling point and vaporise it.  The constant is 0.001 kg/(m2 s).  This is the asymptote "
      + "of a large pool, whose flame is optically thick.  A small pool burns more slowly, because "
      + "its thin flame radiates less back to the surface, and the approach to the asymptote is "
      + "written as an exponential in the diameter with a product k beta that belongs to the fuel's "
      + "flame.  Tabulated values of k beta exist in a handbook that grants no right to copy it.  The "
      + "chapter takes instead one public-domain measurement, the 30 cm pan fires compiled by NIST, "
      + "and solves for the k beta that makes the curve pass through it; the curve is then held "
      + "against a measurement it did not use, NIST's 1 m methanol fire.  For methanol the Bureau of "
      + "Mines bulletin gives a second asymptote, from Burgess's own data, 0.17 cm/min, which is "
      + "converted to a mass flux with the catalogue's liquid density: the correlation's value is the "
      + "lower of two published estimates, and Example 2 gives both.",
    formula: String.raw`\dot{m}^{\prime\prime} = \dot{m}_\infty^{\prime\prime}\left(1 - \exp\left(-k\beta D\right)\right)`,
    where: [
      { sym: "\\dot{m}^{\\prime\\prime}", means: "the mass burning flux: "
        + "liquid burnt per unit pool area and time", unit: "kg/(m2 s)" },
      { sym: "\\dot{m}_\\infty^{\\prime\\prime}", means: "its limit for a "
        + "very large pool", unit: "kg/(m2 s)" },
      { sym: "k", means: "the extinction coefficient of the flame gases; "
        + "only the product k beta is ever fitted", unit: "1/m" },
      { sym: "\\beta", means: "a mean-beam-length factor that turns the "
        + "pool diameter into the flame's path length", unit: "-" },
      { sym: "D", means: "the pool diameter", unit: "m" },
      { sym: "C_\\mathrm{B}", means: "the Burgess constant, 0.001",
        unit: "kg/(m2 s)" },
      { sym: "\\Delta h_\\mathrm{g}", means: "the heat to warm a kilogram "
        + "of the liquid from ambient to its boiling point and vaporise it "
        + "there", unit: "J/kg" },
      { sym: "C_{p,\\mathrm{L}}", means: "the liquid's molar heat capacity, "
        + "the record's constant", unit: "J/(mol K)" },
      { sym: "D_\\mathrm{m}", means: "the diameter of the measured pool",
        unit: "m" },
      { sym: "\\dot{m}_\\mathrm{m}^{\\prime\\prime}", means: "its measured "
        + "burning flux", unit: "kg/(m2 s)" },
    ],
    derivation: [
      { step: "The asymptote, from the heat of combustion over the heat of "
          + "gasification (the Burgess correlation, as the EPA guidance and "
          + "Shokri and Beyler print it):",
        eq: String.raw`\dot{m}_\infty^{\prime\prime} = C_\mathrm{B}\,\frac{\Delta h_\mathrm{c}}{\Delta h_\mathrm{g}}` },
      { step: "The heat to gasify a kilogram from ambient, from the record's "
          + "latent heat and liquid heat capacity:",
        eq: String.raw`\Delta h_\mathrm{g} = \frac{\Delta H_\mathrm{v,b} + C_{p,\mathrm{L}}\left(T_\mathrm{b} - T_0\right)}{M}` },
      { step: "The product k beta from one measured pool, by inverting the "
          + "exponential:",
        eq: String.raw`k\beta = -\frac{1}{D_\mathrm{m}}\ln\left(1 - \frac{\dot{m}_\mathrm{m}^{\prime\prime}}{\dot{m}_\infty^{\prime\prime}}\right)` },
    ],
    note: "The liquid heat capacity is the record's own constant, and its validity window ends near "
      + "the boiling point; the record's liquid molar volume is at 25 °C, so the density is the "
      + "liquid's at 25 °C.",
  },
  {
    n: 4,
    title: "Heat release rate",
    body: "The fire releases the heat of combustion of what it burns: the burning flux times the pool "
      + "area times the heat of combustion per kilogram.  The product assumes complete combustion, "
      + "which holds for methanol and acetone in a pan (NIST found no measurable CO) and less well for "
      + "a large, sooty hydrocarbon fire.  It uses the heat of burning the liquid; the flame burns "
      + "vapour and returns part of its heat to the pool to make more, and that part circulates "
      + "inside the fire.  NIST measured 256 kW for its 1 m methanol fire by oxygen-consumption "
      + "calorimetry; Example 3 gives the heat release the chapter computes for the same pan.",
    formula: String.raw`\dot{Q} = \dot{m}^{\prime\prime}\,\frac{\pi D^2}{4}\,\Delta h_\mathrm{c}`,
    where: [
      { sym: "\\dot{Q}", means: "the heat release rate of the fire",
        unit: "W" },
      { sym: "\\pi", means: "the circle constant: the pool is round",
        unit: "-" },
    ],
  },

  // ---- The flame ------------------------------------------------------------------
  {
    n: 5,
    title: "Flame height: the Thomas and Heskestad correlations",
    body: "To radiate, the flame needs a size, and the simplest shape that works is a cylinder on the "
      + "pool, as wide as the pool and as tall as the mean visible flame.  Thomas correlated the "
      + "height of flames over burning wood cribs with the burning flux made dimensionless by the air "
      + "density and the velocity scale √(gD) of the diameter.  Heskestad correlated it "
      + "with the heat release rate alone, from pool fires and burners.  The two disagree, and "
      + "measurement decides between them: Example 4 sets both against the mean flame heights NIST "
      + "measured over 30 cm methanol and acetone pans and a 1 m methanol pan.  A methanol flame is "
      + "nearly invisible and short for its heat, and a wood-crib correlation overpredicts it.  Each "
      + "correlation has a domain.  Heskestad's was tested for the group of Q to the 2/5 power over D "
      + "between 7 and 700, with Q in kW and D in m; a wide methanol pool falls below it, and at "
      + "40 m the height computes as zero, which is the correlation leaving its domain, not the flame "
      + "vanishing.  The figure's controls take either correlation, and the chapter reports when "
      + "Heskestad's group is outside the tested range.",
    formula: String.raw`\frac{L}{D} = 42\left(\frac{\dot{m}^{\prime\prime}}{\rho_\mathrm{a}\sqrt{g D}}\right)^{0.61}`,
    where: [
      { sym: "L", means: "the mean flame height: the cylinder's height",
        unit: "m" },
      { sym: "\\rho_\\mathrm{a}", means: "the density of the ambient air",
        unit: "kg/m3" },
      { sym: "g", means: "the acceleration of gravity, 9.80665", unit: "m/s2" },
      { sym: "P_0", means: "the ambient pressure, 101 325 Pa", unit: "Pa" },
      { sym: "M_\\mathrm{a}", means: "the molar mass of air, from the air "
        + "record", unit: "kg/mol" },
      { sym: "R", means: "the molar gas constant, 8.314 J/(mol K)",
        unit: "J/(mol K)" },
    ],
    derivation: [
      { step: "Heskestad's height, with the heat release in kW:",
        eq: String.raw`L = 0.23\,\dot{Q}^{2/5} - 1.02\,D` },
      { step: "The air density, an ideal gas at the chapter's ambient state and "
          + "the air record's molar mass:",
        eq: String.raw`\rho_\mathrm{a} = \frac{P_0\,M_\mathrm{a}}{R\,T_0}` },
    ],
    note: "Thomas's constants are the ones Crocker and Napier print; the 1963 paper was not read.",
  },
  {
    n: 6,
    title: "Emissive power of the flame surface",
    body: "A solid flame needs an emissive power: the radiant flux leaving each square metre of the "
      + "cylinder's side.  Two routes give one, and they can differ by a factor of ten.  The first is "
      + "an energy balance: the side of the cylinder sends out the fraction of the heat release that "
      + "is radiated (NIST measured 0.22 for its 1 m methanol fire, and its compilation gives 0.27 for "
      + "30 cm acetone), so the emissive power is that power over the area of the side, and it "
      + "depends on the flame height chosen in the section on flame height.  The second is Mudan and "
      + "Croce's correlation for sooty hydrocarbon flames: a clear flame radiates up to 140 kW/m2, "
      + "while a large fire makes black smoke that hides most of its luminous surface, so the "
      + "emissive power falls with the diameter towards the 20 kW/m2 of the smoke.  Its scope is "
      + "gasoline, kerosene and JP-4.  Methanol burns with a nearly invisible blue flame and makes "
      + "no soot, so the correlation is outside its scope for methanol, and Example 5 gives both "
      + "routes for the declared pool.  Shokri and Beyler, fitting fluxes measured around the large "
      + "fires they reviewed, found effective emissive powers well below Mudan and Croce's.  The "
      + "choice of this one number moves a separation distance more than any other.",
    formula: String.raw`\chi_\mathrm{r}\,\dot{Q} = \pi D L E`,
    where: [
      { sym: "\\chi_\\mathrm{r}", means: "the radiative fraction: the part "
        + "of the heat release that leaves the fire as radiation",
        unit: "-" },
      { sym: "E", means: "the surface emissive power of the flame's side",
        unit: "W/m2" },
      { sym: "E_\\mathrm{max}", means: "Mudan and Croce's emissive power of "
        + "a clear luminous flame, 140", unit: "kW/m2" },
      { sym: "E_\\mathrm{s}", means: "their emissive power of the smoke, 20",
        unit: "kW/m2" },
      { sym: "s", means: "their extinction coefficient of the smoke "
        + "screen, 0.12", unit: "1/m" },
    ],
    derivation: [
      { step: "Mudan and Croce's smoke-obscured emissive power, for sooty "
          + "hydrocarbon flames:",
        eq: String.raw`E = E_\mathrm{max}\exp\left(-sD\right) + E_\mathrm{s}\left(1 - \exp\left(-sD\right)\right)` },
    ],
    note: "The energy route is NISTIR 6546's Eq. 2 for a round fire, the radiated power equal to "
      + "perimeter times height times emissive power; the model sends no radiation through the "
      + "cylinder's top or bottom.",
  },

  // ---- The receiver -----------------------------------------------------------------
  {
    n: 7,
    title: "Point-source model",
    body: "The simplest receiver model ignores the flame's shape: the radiated power leaves one point, "
      + "half way up the flame, equally in every direction, and spreads over a sphere.  It needs only "
      + "the heat release and the radiative fraction, which is why regulators use it: the EPA's "
      + "offsite consequence guidance is this equation, with a radiative fraction of 0.4 assumed for "
      + "every substance and a transmissivity of 1.  It is meant for the far field, where the flame "
      + "is small against the distance.  Near the fire its error has a sign set by the flame's shape, "
      + "derived in the comparison of the two models: it puts the whole power at one point, so beside "
      + "a tall, narrow flame it overpredicts, and beside a squat, wide one it underpredicts.",
    formula: String.raw`q = \frac{\tau\,\chi_\mathrm{r}\,\dot{Q}}{4\pi r^2}, \qquad r^2 = x^2 + \left(\frac{L}{2} - z\right)^2`,
    where: [
      { sym: "\\tau", means: "the atmospheric transmissivity: the part of "
        + "the radiation the air lets through (see the section on transmissivity)", unit: "-" },
      { sym: "r", means: "the distance from the point, half way up the "
        + "flame, to the receiver", unit: "m" },
      { sym: "z", means: "the receiver's height above the ground", unit: "m" },
    ],
    note: "The distance x is measured from the pool's axis in the equation and from its edge in "
      + "the tables and the figure.",
  },
  {
    n: 8,
    title: "Solid-flame model and the view factor",
    defines: [
      { id: "view-factor", name: "View factor",
        terms: ["view factor", "view factors"] },
    ],
    body: "The solid-flame model keeps the cylinder.  A receiver sees the flame's side under some "
      + "solid angle, and the fraction of the emitted radiation that reaches it is the view factor, a "
      + "geometric number between 0 and 1 that depends on where the receiver is and how it faces.  For "
      + "a vertical receiver (a wall, a person standing) level with the base of a vertical cylinder and "
      + "facing its axis, the view factor has the closed form below.  A receiver at a height z above "
      + "the ground divides the flame into the part above it and the part below, each a cylinder whose "
      + "base is level with the receiver, and the two view factors add.  The chapter holds the closed "
      + "form, in its test, against a numerical integration of the definition of the view factor over "
      + "the cylinder's side, two routes that share nothing.  NBSIR 88-3755 prints the view factors "
      + "with two square roots dropped; the form below is Shokri and Beyler's printing, the one the "
      + "integration confirms.",
    formula: String.raw`q = \tau\,F\,E`,
    where: [
      { sym: "F", means: "the view factor from the flame's side to the "
        + "receiver", unit: "-" },
      { sym: "F_\\mathrm{V}", means: "the view factor from a cylinder whose "
        + "base is level with a vertical receiver facing it", unit: "-" },
      { sym: "S", means: "the receiver's distance from the axis over the "
        + "pool radius", unit: "-" },
      { sym: "h", means: "the cylinder's height over the pool radius",
        unit: "-" },
      { sym: "A", means: "an auxiliary group of S and h", unit: "-" },
      { sym: "H", means: "the height of the part of the flame on one side "
        + "of the receiver's level", unit: "m" },
    ],
    derivation: [
      { step: "Shokri and Beyler's Eq. 6b, the view factor to a vertical "
          + "target:",
        eq: String.raw`F_\mathrm{V} = \frac{1}{\pi S}\tan^{-1}\frac{h}{\sqrt{S^2 - 1}} - \frac{h}{\pi S}\tan^{-1}\sqrt{\frac{S - 1}{S + 1}} + \frac{A\,h}{\pi S\sqrt{A^2 - 1}}\tan^{-1}\sqrt{\frac{(A + 1)(S - 1)}{(A - 1)(S + 1)}}` },
      { step: "with the dimensionless distance and height:",
        eq: String.raw`S = \frac{2x}{D}, \qquad h = \frac{2H}{D}, \qquad A = \frac{h^2 + S^2 + 1}{2S}` },
      { step: "and, for a receiver between the ground and the flame's top, "
          + "the part above it plus the part below:",
        eq: String.raw`F = F_\mathrm{V}\left(H = L - z\right) + F_\mathrm{V}\left(H = z\right)` },
    ],
    note: "A receiver above the flame's top is handled by the same equation with the part below "
      + "only.",
  },
  {
    n: 9,
    title: "Atmospheric transmissivity",
    body: "Water vapour and carbon dioxide in the air absorb part of a fire's infrared radiation, more "
      + "on a humid day and over a longer path, so a real receiver gets a fraction tau of what the "
      + "model sends.  Published models of tau exist; none was read for this chapter.  The EPA "
      + "guidance, NISTIR 6546 and the NBS report all take tau = 1 as the conservative choice, and so "
      + "does the chapter: every flux is an upper bound on what the air lets through.  Over the "
      + "distances that matter for a layout, tens of metres, the reduction is modest; over hundreds of "
      + "metres it is considerable.",
    formula: String.raw`\tau = 1`,
  },
  {
    n: 10,
    title: "Comparison of the two receiver models",
    body: "Near the fire the two models differ, and the sign of the difference depends on the flame's "
      + "shape.  Against the flame's side, a receiver half way up sees nearly all of the cylinder and "
      + "gets almost E; the point source gives its power spread over a sphere of the pool's radius.  "
      + "With the energy route for E, the ratio of the two at the flame's surface is the flame's "
      + "height over the pool's diameter (the derivation below): a tall flame (L > D, a small pool or "
      + "a sooty fuel) makes the point source the higher of the two, a squat one (L < D, a wide "
      + "methanol pool) the lower.  Far away both fall as one over the distance squared and the ratio "
      + "tends to a constant: four over pi times the ratio of the radiative fractions the two models "
      + "carry.  With the energy route both carry the same fraction and the solid flame ends at "
      + "4/pi = 1.27 times the point source, so the point source is not an upper bound far away at an "
      + "equal radiated fraction: a cylinder that radiates only from its side sends more sideways "
      + "than a sphere of the same power, which sends part of it up and down.  The EPA guidance "
      + "pairs the point source with a generous fraction, 0.4, for this reason.  With Mudan and "
      + "Croce's emissive power the far-field ratio also carries how much more or less power that "
      + "correlation implies than the radiative fraction does; Example 6 gives the ratio for the "
      + "declared pool.",
    formula: String.raw`\frac{q_\mathrm{solid}}{q_\mathrm{point}} \to \frac{4}{\pi}\,\frac{\chi_E}{\chi_\mathrm{r}}, \qquad \chi_E = \frac{\pi D L E}{\dot{Q}}`,
    where: [
      { sym: "q_\\mathrm{solid}", means: "the solid-flame flux", unit: "W/m2" },
      { sym: "q_\\mathrm{point}", means: "the point-source flux",
        unit: "W/m2" },
      { sym: "\\chi_E", means: "the radiative fraction the solid flame's "
        + "emissive power implies", unit: "-" },
    ],
    derivation: [
      { step: "At the flame's surface, half way up (each half of the "
          + "cylinder fills half the view, so F tends to 1; tau = 1; "
          + "emissive power by the energy route):",
        eq: String.raw`q_\mathrm{solid} \to E = \frac{\chi_\mathrm{r}\,\dot{Q}}{\pi D L}, \qquad q_\mathrm{point} \to \frac{\chi_\mathrm{r}\,\dot{Q}}{\pi D^2}, \qquad \frac{q_\mathrm{point}}{q_\mathrm{solid}} \to \frac{L}{D}` },
      { step: "Far away, the cylinder's side is a small patch of projected "
          + "area D L seen square-on, radiating E/pi per steradian:",
        eq: String.raw`F \to \frac{D L}{\pi x^2}, \qquad q_\mathrm{solid} \to \frac{\tau E D L}{\pi x^2} = \frac{\tau\,\chi_E\,\dot{Q}}{\pi^2 x^2}` },
      { step: "while the point source spreads its power over a sphere:",
        eq: String.raw`q_\mathrm{point} \to \frac{\tau\,\chi_\mathrm{r}\,\dot{Q}}{4\pi x^2}` },
    ],
    note: "The test holds this limit: at a thousand diameters the ratio of "
      + "the two functions the chapter draws equals 4/pi times the ratio of "
      + "the fractions, to 0.1 %.",
  },

  // ---- Thresholds and distances -----------------------------------------------------
  {
    n: 11,
    title: "Thresholds and the distance to each",
    body: "A threshold is as good as the statement of what it means, and the four of this chapter are "
      + "taken from public-domain sources that state it.  450 Btu/(h ft2), 1.42 kW/m2, is the US "
      + "Department of Housing and Urban Development's limit for outdoor, unprotected places where "
      + "people gather near a hazard, with no exposure time attached.  0.1 cal/(s cm2), 4.18 kW/m2, is "
      + "where, in the Bureau of Mines bulletin after Lawson and Hird, people feel pain after a short "
      + "time, read there also as about the threshold for second-degree burns over minutes.  5 kW/m2 "
      + "for 40 seconds is the EPA's endpoint for a fire in an offsite consequence analysis, the "
      + "dose its guidance associates with second-degree burns, assuming that a person escapes within "
      + "40 s.  10 000 Btu/(h ft2), 31.5 kW/m2, is HUD's limit for a building.  A flux without a time "
      + "is incomplete for a person: harm follows a dose, which the EPA guidance takes as time times "
      + "the flux to the four-thirds power, so halving the flux lengthens the time to the same dose 2.5 times, "
      + "not twice.  For each threshold the chapter finds the distance at which each model's "
      + "flux falls to it; the point source has the closed form below and the solid flame is solved "
      + "numerically by bisection.  A threshold above the flux at the flame's own surface is never "
      + "reached outside the fire.  With a dim methanol flame, or with Mudan and Croce's "
      + "smoke-averaged power for a very wide pool (towards 20 kW/m2), that happens to the "
      + "building limit, and NISTIR 6546 warns against reading it as permission to build anywhere: a "
      + "real smoky fire has luminous patches far brighter than its average, and an average over "
      + "the whole flame underpredicts the flux close to it.  A distance to a threshold is "
      + "not a line between safe and harmed.  Inside it, a person who turns away and "
      + "leaves within seconds may be unhurt; beyond it, one who cannot leave may be burned, because "
      + "the dose grows with time at any flux; clothing, shelter and the way out change both; and "
      + "the building limit concerns no person.  The tables carry, beside every distance, the "
      + "exposure its source attaches, and, beside the flux at the receiver, the time at which the "
      + "EPA's dose is reached there, both recomputed at every change of the controls.",
    formula: String.raw`x_\mathrm{t} = \sqrt{\frac{\tau\,\chi_\mathrm{r}\,\dot{Q}}{4\pi q_\mathrm{t}} - \left(\frac{L}{2} - z\right)^2}`,
    derivation: [
      { step: "The thermal dose the EPA guidance uses for a person, and the "
          + "dose of its endpoint:",
        eq: String.raw`t_\mathrm{e}\,q^{4/3} = 40 \times 5000^{4/3} \approx 3.42 \times 10^{6}` },
    ],
    where: [
      { sym: "t_\\mathrm{e}", means: "the exposure time", unit: "s" },
    ],
    note: "The exposure time beside the receiver's flux is the dose rule above solved for t.  The "
      + "distance to a threshold is a bisection on the flux, which falls with distance outside "
      + "the pool for both models.",
  },
  {
    n: 12,
    title: "Separation declared by a layout case and the flux at it",
    body: "The plant-layout chapter shows a case declaring separation distances between kinds of "
      + "equipment, with a source and a reason, and records that Choupo ships no spacing table because "
      + "the published ones grant no right to copy them.  A distance of that kind has a calculation "
      + "behind it, and this section is where it comes from.  The case read here is the acetic-acid "
      + "plant, which carries methanol; its table declares, edge to edge, 4 m between two vessels and "
      + "30 m between a building and a vessel, and states in its own file that these are author-set "
      + "assumptions taken from no published table.  Example 8 puts the declared pool at a vessel's "
      + "place and computes the flux that reaches those distances from its edge by both models.  A "
      + "prescriptive table answers once, for a class of equipment; the calculation answers for one "
      + "fire, with every assumption visible, and changes when any one of them does.  Its result is "
      + "a consequence, in still air, of one pool on burning rates calibrated on pans a metre or less "
      + "across and extrapolated beyond them: it neither confirms nor refutes the case's table, and "
      + "no distance in it is a certified siting distance.  A flux threshold means something only "
      + "with the receiver it is for, the exposure time and the standard it comes from (see the "
      + "section on thresholds); a siting decision adds the frequency of the fire (see the section on "
      + "scope).",
    formula: String.raw`s_\mathrm{e} = x - \frac{D}{2}`,
    where: [
      { sym: "s_\\mathrm{e}", means: "the distance from the pool's edge, the way the "
        + "layout case measures (edgeToEdge)", unit: "m" },
    ],
    note: "The table is read from tutorials/plant/aceticAcid02_plant/system/layoutDict; no number "
      + "of it is typed in the chapter.",
  },

  // ---- Scope ---------------------------------------------------------------------------
  {
    n: 13,
    title: "Scope of the model: wind, smoke, terrain and risk assessment",
    body: "Wind tilts the flame towards the receivers downwind and drags it along the ground beyond "
      + "the pool, which raises the view factor downwind and lowers it upwind; correlations for the "
      + "tilt and the drag exist and are outside this chapter, so every distance is a still-air "
      + "distance and a receiver downwind of a real fire gets more.  The smoke of a large sooty fire "
      + "is treated as a uniform screen in Mudan and Croce's correlation, while a real one opens and "
      + "closes and lets luminous bursts through.  Terrain, bunds, walls and neighbouring equipment "
      + "shade the receiver or reflect onto it, and a spill that is uncontained spreads to a diameter "
      + "that the chapter does not predict: the diameter is an input.  A distance from one fire is "
      + "not a layout decision by itself.  A prescriptive spacing table encodes, once and for a class "
      + "of equipment, the judgement of many such calculations and of experience; a quantitative risk "
      + "assessment (QRA) adds the frequency of each fire to its consequence and asks whether the "
      + "risk to each person is tolerable.  The chapter covers the consequence half of that, for one "
      + "scenario.",
  },
];

export const POOL_LIMITS: readonly LessonLimit[] = [
  { id: "not-a-design",
    title: "Scope of the consequence calculation",
    body: "Every pool diameter, distance and choice in the chapter is an input of the chapter's "
      + "scenario.  A consequence analysis of a real plant follows the standard its client or "
      + "regulator specifies, with that standard's models and data, and is reviewed independently." },
  { id: "fuels",
    title: "Fuels and calibration",
    body: "Methanol and acetone are offered because the corpus' plants carry them and a public-domain "
      + "NIST measurement exists for each to calibrate k beta.  A per-fuel table of k beta and of the "
      + "asymptotic burning rate exists in a handbook that grants no right to copy it, and is "
      + "unused.  Acetone's calibration rests on one 30 cm measurement and is checked against "
      + "no larger pan." },
  { id: "chi-constant",
    title: "Radiative fraction",
    body: "The radiative fraction is held constant, at the measured value of the largest pan of the "
      + "fuel unless the control changes it.  The measured fractions are for pans of 0.3 and 1 m.  For "
      + "a large sooty fire the fraction falls with the diameter as smoke hides the flame (NISTIR "
      + "6546), and for acetone it may well." },
  { id: "no-wind",
    title: "Still air, no wind tilt, no flame drag",
    body: "Every flux is for a vertical flame in still air (see the section on scope)." },
  { id: "tau",
    title: "Transmissivity 1",
    body: "Atmospheric absorption is zero: every flux is an upper bound on its value (see the section "
      + "on transmissivity)." },
  { id: "vertical-receiver",
    title: "A vertical receiver facing the fire",
    body: "The solid-flame view factor is the one to a vertical surface "
      + "facing the flame's axis.  A roof, a horizontal target or a surface "
      + "turned away receives less; the maximum over all orientations is "
      + "larger and is not computed." },
  { id: "no-engine",
    title: "The engine does not model fire radiation",
    body: "The catalogue supplies the fuel's properties and the engine's own "
      + "Watson rule is reproduced; the fire model is the chapter's "
      + "arithmetic, and no flowsheet case, layout check or report computes "
      + "a fire's radiation." },
  { id: "arithmetic-source",
    title: "Where the chapter's arithmetic is computed",
    body: "All of it is in gui/src/ui/methods/poolFire.ts: "
      + "poolFire.ts:242 (lhvVapour), poolFire.ts:250 (watsonHvap) and poolFire.ts:258 (lhvLiquid) "
      + "for the heat of combustion; poolFire.ts:269 (gasificationHeat), poolFire.ts:274 "
      + "(burgessMinf), poolFire.ts:289 (burningFlux) and poolFire.ts:295 (kBetaFromMeasurement) for "
      + "the burning rate; poolFire.ts:301 (heatRelease) for the heat release; poolFire.ts:308 "
      + "(airDensity), poolFire.ts:313 (thomasHeight), poolFire.ts:318 (heskestadHeight) and "
      + "poolFire.ts:327 (heskestadGroup) for the flame height; poolFire.ts:334 (mudanSEP) and "
      + "poolFire.ts:341 (energySEP) for the emissive power; poolFire.ts:355 (pointSourceFlux), "
      + "poolFire.ts:364 (cylinderViewFactor), poolFire.ts:379 (flameViewFactor) and poolFire.ts:391 "
      + "(solidFlameFlux) for the two receiver models; poolFire.ts:457 (epaDoseTime), "
      + "poolFire.ts:467 (distanceTo) and poolFire.ts:492 (readSeparation) for the thresholds and "
      + "the layout table." },
];

// ---- the problems (C158) -------------------------------------------------------

export const POOL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "distance-question", steps: [1, 11],
    q: "A separation distance is determined for a pool fire.  Which question does it answer?",
    options: [
      "Where does the radiant flux fall to the level a given target can bear?",
      "How far do the flames themselves reach?",
      "Where is the flux exactly zero?",
      "How long does the fire burn before the fuel is exhausted?",
    ],
    correct: 0,
    feedback: "Flux falls with distance and harm starts at a threshold, so "
      + "the answer is the distance at which the flux drops to that "
      + "threshold (section on radiant flux).  Each target has its own threshold, so each "
      + "has its own distance (section on thresholds).",
  },
  {
    id: "far-field", steps: [7, 10],
    q: "Near a pool fire the point-source and solid-flame models differ.  What is the ratio of "
      + "their fluxes far from the fire?",
    options: [
      "It stays the same factor at every distance",
      "The point source is always the higher",
      "Both fall as one over the distance squared, so they differ only by "
        + "a constant factor",
    ],
    correct: 2,
    feedback: "Near the flame its shape matters, and the sign of the "
      + "difference depends on whether the flame is taller or wider than "
      + "the pool (comparison of the two models).  Far away the flame is small against the "
      + "distance, both models follow the inverse-square law and their "
      + "ratio tends to a constant.",
  },
  {
    id: "emissive-power", steps: [6],
    q: "Methanol burns with a nearly invisible flame and makes no soot.  "
      + "Why is the sooty-hydrocarbon emissive-power correlation a poor "
      + "choice for it?",
    options: [
      "Methanol is too volatile for any correlation",
      "The correlation is used outside its scope: it was drawn for sooty "
        + "fuels and gives several times the emissive power the energy "
        + "route finds",
      "The correlation ignores the flame diameter",
      "Methanol fires radiate nothing at all",
    ],
    correct: 1,
    feedback: "Mudan and Croce's correlation covers gasoline, kerosene and "
      + "JP-4, where smoke hides the luminous surface.  For a clean "
      + "methanol flame it gives many times the energy-route value, "
      + "and every distance changes with it (section on emissive power).",
  },
  {
    id: "layout-table", steps: [12, 13],
    q: "The chapter computes the flux at the distances a layout case declares "
      + "between equipment.  What does the result mean for that case's "
      + "table?",
    options: [
      "It confirms the table as safe",
      "It refutes the table",
      "It is a consequence of one fire under stated assumptions; it neither "
        + "confirms nor refutes the table, and a real plant needs a QRA",
    ],
    correct: 2,
    feedback: "A prescriptive table answers once for a class of equipment, "
      + "the calculation answers for one fire in still air with burning "
      + "rates calibrated on small pans (layout section).  Wind, smoke and terrain "
      + "are outside the model, which is why a real plant needs a quantitative risk "
      + "assessment (scope section).",
  },
];
