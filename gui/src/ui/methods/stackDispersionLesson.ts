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
  stackDispersionLesson -- the text of the `stack-dispersion` chapter, in the
  handbook form (C535): the Gaussian plume and its image source, Pasquill's
  stability classes from Turner's key, Briggs' spread curves, Briggs' plume
  rise, the ground maximum and the least stack height for a declared limit
  (DEV.md 4c C247; Vitor, 2026-11-08: the design of chimneys, Gaussian
  equations with dispersion coefficients and the tables as a function of the
  weather, day or night).

  The dispersion, the classes, the rise and the search are the chapter's own
  arithmetic (stackDispersionMath.ts); the engine has no dispersion model.
  Its one run is the flue gas of a Gibbs reactor, read for an emission rate.

  WHAT WAS READ AND WHAT WAS NOT is said in STACK_SOURCES and in the limit
  "Coefficient sources", source by source (commit 076efe8, 2026-11-09, turned
  the flags from unread to read): both sigma sets, Turner's class table,
  Briggs' plume-rise constants and the good-engineering-practice formula were
  read in printed US government documents, with the table and page given in
  STACK_SOURCES; the originals of Briggs (1969, 1973, 1975) and Pasquill (1961)
  were not seen.  The page numbers are that commit's and were not re-read in
  C259.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export interface StackSource {
  id: string; cite: string; used: string; read: "read" | "partly" | "not read";
}

export const STACK_SOURCES: readonly StackSource[] = [
  { id: "turner-1970", read: "read",
    cite: "D. B. Turner, Workbook of Atmospheric Dispersion Estimates, US EPA "
      + "Office of Air Programs Publication AP-26 (1970); the PHS 999-AP-26 "
      + "edition of 1967 is its predecessor",
    used: "The key to the stability categories (wind speed, insolation, "
      + "night cloud), Table 3-1, p. 6, in the archive.org scan of the 1967 "
      + "PHS 999-AP-26 edition, whose table is the one drawn in this chapter; the same "
      + "key is Table 4.1, p. 28, of Hanna, Briggs & Hosker (1982).  Its "
      + "footnotes: D for overcast day or night; strong sun is a solar "
      + "altitude above 60 degrees with clear sky, slight 15 to 35 degrees; "
      + "night is from 1 h before sunset to 1 h after sunrise.  The 1970 "
      + "edition itself was not seen.  US government work, public domain." },
  { id: "pasquill-1961", read: "not read",
    cite: "F. Pasquill, The estimation of the dispersion of windborne material, "
      + "Meteorological Magazine 90 (1961) 33-49",
    used: "The origin of the six classes A to F; reached through Turner." },
  { id: "briggs-1973", read: "read",
    cite: "G. A. Briggs, Diffusion Estimation for Small Emissions, ATDL "
      + "Contribution File 79 (1973); tabulated in S. R. Hanna, G. A. Briggs, "
      + "R. P. Hosker, Handbook on Atmospheric Diffusion, DOE/TIC-11223 (1982)",
    used: "The sigma-y and sigma-z fits, both the open-country and the "
      + "urban set, in Table 4.5, p. 30, of the handbook (a printed copy of "
      + "Briggs' table; the 1973 report itself was not seen), and the urban "
      + "set again in US EPA, ISC3 User's Guide Vol. II (EPA-454/B-95-003b), "
      + "Tables 1-3 and 1-4, p. 1-19.  The two printings of the urban "
      + "E-F sigma-z differ: the handbook prints 0.00015, ISC3 prints 0.0015; "
      + "the chapter uses 0.0015 (0.00015 would give 506 m at 10 km, more than twelve times "
      + "the open-country class F, so the handbook figure is probably a "
      + "misprint, which is a judgement, not a reading)." },
  { id: "briggs-rise", read: "read",
    cite: "G. A. Briggs, Plume Rise, USAEC Critical Review Series TID-25075 "
      + "(1969); Plume rise predictions, in Lectures on Air Pollution and "
      + "Environmental Impact Analyses, AMS (1975)",
    used: "Read in their ISC3 form (US EPA, ISC3 User's Guide Vol. II, "
      + "EPA-454/B-95-003b): the buoyancy flux, Eq. 1-8, p. 1-6; the two "
      + "final-rise laws, 21.425 and 38.71 with the split at 55 m4/s3, Eqs. "
      + "1-14 and 1-15, p. 1-8; the stable-air law with the constant 2.6, "
      + "Eq. 1-20, p. 1-9, with the default gradients 0.020 K/m (E) and "
      + "0.035 K/m (F), p. 1-9; the stable law also in Hanna et al. Eq. 2.19, "
      + "p. 14.  The originals of 1969 and 1975 were not seen.  ISC3 also "
      + "tests momentum against buoyancy and uses the momentum rise when it "
      + "is the larger; this chapter evaluates the buoyancy rise only." },
  { id: "cfr-51-100", read: "read",
    cite: "40 CFR 51.100(ii), good engineering practice stack height (US EPA; "
      + "eCFR text)",
    used: "GEP is the greater of 65 m above the base of the stack and, "
      + "for other stacks, Hg = H + 1.5 L, H the height of the nearby "
      + "structure and L its lesser dimension, height or projected width.  "
      + "The chapter evaluates the second clause and names the first." },
];

/** The chapter's first paragraph: its summary. */
export const STACK_OPENING = "A stack removes no pollutant: the mass per second \\(Q\\) that leaves "
  + "it passes, further downwind, through every plane across the wind.  What the stack sets is the "
  + "volume of air through which that mass is spread when the plume reaches the ground.  For a "
  + "continuous source in a steady wind the Gaussian plume gives the concentration "
  + "\\(C(x,y,z)\\) from the wind speed \\(u\\), the effective height \\(H\\) of the plume "
  + "centre line and the spreads \\(\\sigma_y\\), \\(\\sigma_z\\) at distance \\(x\\).  The spreads "
  + "follow from Pasquill's stability class, taken from Turner's key to the weather; \\(H\\) is "
  + "the stack height plus Briggs' plume rise.  The ground-level concentration on the centre "
  + "line has a maximum at a distance fixed by the class and \\(H\\), and the least stack height "
  + "for a limit value is the height at which the worst such maximum over the admitted classes "
  + "equals the limit.  The dispersion, the classes, the rise and the search are this chapter's "
  + "arithmetic: the engine has no dispersion model and no stack as a sized item, and its one run "
  + "here is the flue gas of a Gibbs reactor, read for an emission rate.";

export const STACK_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Gaussian plume and the image source",
    body: "For a continuous source in a steady wind, the concentration across "
      + "the plume is a bell curve in the crosswind and the vertical "
      + "directions, with widths that grow downwind.  The height of the bell is "
      + "fixed by one requirement: all the mass per second \\(Q\\) passes "
      + "through every plane across the wind.  The ground absorbs "
      + "none of the gas in this model.  A source at height \\(H\\) "
      + "alone would let gas leak through the ground, so an image "
      + "source of the same strength at depth \\(H\\) below the ground is added.  The pair is "
      + "symmetric about the ground, so no gas crosses it, and above the "
      + "ground the pair obeys the same equation as the real plume.  The wind "
      + "speed is the 10 m surface wind, taken at every height.",
    derivation: [
      { step: "The mass per second that the wind carries through a plane "
          + "across the wind is Q.  With a bell curve in y and in z about the "
          + "centre line, that fixes the factor in front.",
        eq: String.raw`\iint u\,C\,\mathrm{d}y\,\mathrm{d}z=Q\;\Rightarrow\;C=\frac{Q}{2\pi\,u\,\sigma_y\,\sigma_z}\,e^{-y^{2}/2\sigma_y^{2}}\,e^{-(z-H)^{2}/2\sigma_z^{2}}` },
      { step: "At the ground there is no flow of gas: the slope of C in "
          + "z is zero at z = 0.  The single bell has slope C H over the "
          + "square of the width there, not zero.",
        eq: String.raw`\left.\frac{\partial C}{\partial z}\right|_{z=0}=0` },
      { step: "An image source of equal strength at height minus H gives a sum that is even "
          + "in z, because swapping z for minus z swaps the two terms; its slope at the ground "
          + "is zero.",
        eq: String.raw`C=\frac{Q}{2\pi\,u\,\sigma_y\,\sigma_z}\,e^{-y^{2}/2\sigma_y^{2}}\left[e^{-(z-H)^{2}/2\sigma_z^{2}}+e^{-(z+H)^{2}/2\sigma_z^{2}}\right]` },
      { step: "At z = 0 the two exponentials are equal, so the ground "
          + "concentration on the centre line is twice the free-air value at "
          + "that height.",
        eq: String.raw`C(x,0,0)=\frac{Q}{\pi\,u\,\sigma_y\,\sigma_z}\,e^{-H^{2}/2\sigma_z^{2}}` },
    ],
    formula: String.raw`C(x,y,z)=\frac{Q}{2\pi\,u\,\sigma_y\,\sigma_z}\,e^{-y^{2}/2\sigma_y^{2}}\left[e^{-(z-H)^{2}/2\sigma_z^{2}}+e^{-(z+H)^{2}/2\sigma_z^{2}}\right]`,
    where: [
      { sym: "C", means: "concentration of the emitted species in the air", unit: "g/m3" },
      { sym: "x", means: "distance downwind of the stack", unit: "m" },
      { sym: "y", means: "distance across the wind from the plume centre line", unit: "m" },
      { sym: "z", means: "height above the ground", unit: "m" },
      { sym: "Q", means: "emission rate of the species, mass per second", unit: "g/s" },
      { sym: "u", means: "wind speed, taken as the 10 m surface wind at every height", unit: "m/s" },
      { sym: "\\sigma_y", means: "crosswind spread of the plume at distance x, the standard deviation of the bell", unit: "m" },
      { sym: "\\sigma_z", means: "vertical spread of the plume at distance x", unit: "m" },
      { sym: "H", means: "effective height of the plume centre line above the ground: the stack height plus the plume rise", unit: "m" },
      { sym: "\\pi", means: "the ratio of a circle's circumference to its diameter, 3.14159" },
      { sym: "e", means: "the base of natural logarithms, 2.71828" },
    ],
  },
  {
    n: 2,
    title: "Stability classes and Turner's key",
    body: "The rate at which a plume spreads depends on the turbulence of the "
      + "air, which is fixed by two quantities available to a designer: the "
      + "heating of the ground by the sun by day or the cloud cover at night, and "
      + "the wind speed.  Pasquill grouped the combinations into six "
      + "classes: A (very unstable: strong sun, light wind, strong vertical mixing) "
      + "to F (moderately stable: clear night, light wind, little vertical "
      + "mixing), with D neutral (overcast or windy).  Turner's key assigns the "
      + "class from the wind speed at 10 m and the insolation (day) or the cloud "
      + "cover (night).  A cell with two letters, A-B, lies between the two "
      + "classes, and every calculation of the chapter then admits both.  The "
      + "cell is empty at night with the wind below 2 m/s, because the key gives "
      + "no class there; the chapter then admits all six, or a class set by "
      + "hand.  The table drawn here was checked against Turner's Table 3-1 "
      + "(see the sources).",
  },
  {
    n: 3,
    title: "Dispersion coefficients: Briggs' fits",
    body: "Pasquill and Gifford measured the growth of the widths with distance "
      + "for each class and drew it as curves.  Briggs fitted one expression to "
      + "them, with three constants per class and per direction, for open "
      + "country and for towns (the roughness of a town mixes the air more, so "
      + "its curves spread faster, most of all in stable air).  The fits hold for "
      + "distances of about 100 m to 10 km, and the chapter evaluates nothing "
      + "outside that window.  A stable class has a small vertical spread, so "
      + "its plume stays narrow and its footprint lies far from the stack; an "
      + "unstable class has a large one and reaches the ground near the stack.  "
      + "The constants are listed in the table of this section, as the chapter "
      + "evaluates them.",
    formula: String.raw`\sigma=i\,x\,(1+a\,x)^{b}`,
    where: [
      { sym: "\\sigma", means: "either spread, sigma-y or sigma-z, at distance x", unit: "m" },
      { sym: "i", means: "initial slope of the curve, set by class and direction", unit: "m/m" },
      { sym: "a", means: "distance scale of the bend of the curve, set by class and direction", unit: "1/m" },
      { sym: "b", means: "exponent of the bend, 1/2, -1/2 or 0, set by class and direction" },
      { sym: "x", means: "distance downwind of the stack", unit: "m" },
    ],
  },
  {
    n: 4,
    title: "Plume rise: Briggs' buoyancy flux",
    body: "Hot gas leaves the stack lighter than the surrounding air and keeps "
      + "rising after it leaves.  The strength of the push is the buoyancy "
      + "flux, built from the exit velocity, the diameter and the temperature "
      + "excess of the gas.  Briggs gave the final rise in neutral and "
      + "unstable air in two regimes, split at a buoyancy flux of 55 m4/s3, and in "
      + "stable air a third law, because the stratification of stable air resists "
      + "the rise.  The effective height is the stack height plus the "
      + "rise, and it is the effective height that enters the plume "
      + "equation.  A stack without buoyancy, a cold jet, gets no rise from "
      + "these laws.  The chapter places the whole rise at the stack, which "
      + "overstates the concentration reduction in the near field; see the limits.  "
      + "The constants of the three laws were read in the EPA's ISC3 user's "
      + "guide (see the sources).",
    formula: String.raw`F=\frac{g\,v_s\,d^{2}\,(T_s-T_a)}{4\,T_s}`,
    derivation: [
      { step: "Neutral and unstable air, A to D, buoyancy flux below 55 m4/s3:",
        eq: String.raw`\Delta h=\frac{21.425\,F^{3/4}}{u}` },
      { step: "Neutral and unstable air, buoyancy flux of 55 m4/s3 or more:",
        eq: String.raw`\Delta h=\frac{38.71\,F^{3/5}}{u}` },
      { step: "Stable air, E and F, with the stability parameter s made of "
          + "the potential-temperature gradient:",
        eq: String.raw`\Delta h=2.6\left(\frac{F}{u\,s}\right)^{1/3},\qquad s=\frac{g\,\Gamma}{T_a}` },
      { step: "The effective height that enters the plume equation:",
        eq: String.raw`H=h_s+\Delta h` },
    ],
    where: [
      { sym: "F", means: "buoyancy flux of the stack gas", unit: "m4/s3" },
      { sym: "g", means: "gravitational acceleration, 9.80665", unit: "m/s2" },
      { sym: "v_s", means: "exit velocity of the gas at the top of the stack", unit: "m/s" },
      { sym: "d", means: "inside diameter of the stack top", unit: "m" },
      { sym: "T_s", means: "temperature of the gas at the stack exit", unit: "K" },
      { sym: "T_a", means: "ambient air temperature", unit: "K" },
      { sym: "u", means: "wind speed at 10 m", unit: "m/s" },
      { sym: "\\Delta h", means: "final plume rise above the stack top", unit: "m" },
      { sym: "s", means: "stability parameter of the air", unit: "1/s2" },
      { sym: "\\Gamma", means: "potential-temperature gradient assumed for the class, 0.02 K/m for E and 0.035 K/m for F", unit: "K/m" },
      { sym: "h_s", means: "physical height of the stack", unit: "m" },
      { sym: "H", means: "effective height of the plume centre line", unit: "m" },
    ],
  },
  {
    n: 5,
    title: "Ground-level concentration and its maximum",
    body: "Close to the stack the plume is still aloft and the ground sees "
      + "no gas; far away the plume is spread so thin that the ground sees little; "
      + "between the two the ground-level concentration has a maximum.  When the width ratio of the plume "
      + "is constant, the maximum lies where the "
      + "vertical spread equals the effective height over the root of two, and its "
      + "value falls as the inverse square of the effective height: doubling "
      + "the height divides the peak by four, before the extra rise is counted.  "
      + "The chapter finds the maximum for the real fits by a search over "
      + "distance (a logarithmic grid of 241 points, refined by golden-section "
      + "search about the best grid point) and marks it; the formula below is the hand "
      + "check.  The stability class moves the peak: in unstable air the spread is large "
      + "and the peak is high and close to the stack; in stable air it is lower and far, "
      + "often beyond 10 km, where the chapter flags it as lying outside the "
      + "window of the fits.  Close to the stack the worst case is therefore "
      + "the sunny afternoon, and far from an elevated stack it is the clear night, whose "
      + "narrow plume stays aloft near the stack and arrives little diluted "
      + "at a distance.  The curves of the six classes cross.",
    derivation: [
      { step: "With a constant width ratio, sigma-y equal to kappa times "
          + "sigma-z, the ground concentration on the centre line is "
          + "a function of the vertical spread alone.",
        eq: String.raw`C(x,0,0)=\frac{Q}{\pi\,u\,\kappa}\,\frac{1}{\sigma_z^{2}}\,e^{-H^{2}/2\sigma_z^{2}}` },
      { step: "With w the square of sigma-z, the derivative of "
          + "w to the minus one times the exponential of minus "
          + "H squared over 2 w with respect to w is that product times the bracket of minus "
          + "one plus H squared over 2 w, over w.  It vanishes when:",
        eq: String.raw`\sigma_z=\frac{H}{\sqrt{2}}` },
      { step: "At that spread the factor one over sigma-z squared is "
          + "two over H squared and the exponential is one over e.",
        eq: String.raw`C_{\max}=\frac{2\,Q}{\pi\,e\,u\,H^{2}}\,\frac{\sigma_z}{\sigma_y}` },
    ],
    formula: String.raw`C_{\max}=\frac{2\,Q}{\pi\,e\,u\,H^{2}}\,\frac{\sigma_z}{\sigma_y}`,
    where: [
      { sym: "C_{\\max}", means: "largest ground-level concentration on the centre line", unit: "g/m3" },
      { sym: "\\kappa", means: "ratio of sigma-y to sigma-z, taken as constant for the hand check" },
      { sym: "w", means: "the square of sigma-z, the variable of the derivative", unit: "m2" },
    ],
  },
  {
    n: 6,
    title: "Least stack height for a limit value",
    body: "Given a limit value for the ground concentration, the least stack "
      + "height is the shortest at which the maximum stays at or under it.  "
      + "The maximum falls as the stack height grows, at every distance, so "
      + "the search is a bisection: a height is tried, the worst maximum is "
      + "found, and the height is moved up or down.  The weather is not one "
      + "condition but whatever the key admits, so the search covers every "
      + "admitted class and keeps the worst.  The limit value is a declared "
      + "input, with its source and date; the chapter compiles in no limit value and "
      + "no regulation, because limits change and differ by place, by "
      + "species and by averaging time.  A second constraint is regulatory: a stack "
      + "lower than the good-engineering-practice height may be drawn down "
      + "into the wake of a nearby building, where the plume is mixed to "
      + "the ground at once.  The chapter evaluates the formula clause of that rule, the "
      + "height of the building plus one and a half times the lesser of its height and "
      + "width, and recommends the larger of the two heights.  The 65 m clause of "
      + "the rule is named and not evaluated.",
    formula: String.raw`C_{\max}\!\left(h_s+\Delta h\right)=C_{\mathrm{lim}},\qquad h_{\mathrm{GEP}}=H_b+1.5\,L,\quad L=\min\left(H_b,\,W_b\right)`,
    where: [
      { sym: "C_{\\mathrm{lim}}", means: "limit value declared for the ground concentration, with its source and date", unit: "g/m3" },
      { sym: "h_{\\mathrm{GEP}}", means: "good-engineering-practice stack height, from the formula clause", unit: "m" },
      { sym: "H_b", means: "height of the nearby building", unit: "m" },
      { sym: "W_b", means: "projected width of the nearby building", unit: "m" },
      { sym: "L", means: "the lesser dimension of the building, its height or its width", unit: "m" },
      { sym: "C_{\\max}", means: "largest ground-level concentration of the worst admitted class", unit: "g/m3" },
      { sym: "h_s", means: "physical height of the stack", unit: "m" },
      { sym: "\\Delta h", means: "final plume rise above the stack top", unit: "m" },
    ],
  },
  {
    n: 7,
    title: "Emission rate and exit velocity from an engine run",
    body: "The engine's combustors are Gibbs reactors, and a stack with its "
      + "diameter and height is not an item of the plant.  The chapter therefore "
      + "runs the methane burner at 1800 K (gibbs06_thermal_nox), reads the outlet "
      + "stream flueGas, and takes its molar flow, temperature, pressure and the mole "
      + "fraction of NO from the result.  The chapter only converts units: the emission "
      + "rate of NO and, for a declared stack diameter and a declared temperature "
      + "to which the gas cools, the exit velocity and with it the buoyancy flux.  The "
      + "burner is a laboratory-scale case (about 10 kmol/h of flue "
      + "gas), so a declared number of identical trains on one stack scales it; that "
      + "number belongs to the chapter, not to the engine.  The temperature of the "
      + "stream is the burner outlet; the temperature the gas reaches before the "
      + "stack is not in the plant, so the stack-gas temperature is also declared.  "
      + "The volume flow is that of an ideal gas at the stack temperature and the "
      + "stream pressure.  The dispersion that follows is the chapter's arithmetic, "
      + "the same as in the sections above.",
    formula: String.raw`Q=n_t\,\Phi\,x_{\mathrm{NO}}\,M_{\mathrm{NO}},\qquad V_g=\frac{n_t\,\Phi\,R\,T_s}{P},\qquad v_s=\frac{4\,V_g}{\pi\,d^{2}}`,
    where: [
      { sym: "n_t", means: "number of identical burner trains sharing the stack, the declared scale-up" },
      { sym: "\\Phi", means: "molar flow of the engine's flueGas stream, as the engine reports it", unit: "mol/s" },
      { sym: "x_{\\mathrm{NO}}", means: "mole fraction of NO in that stream, read from the result" },
      { sym: "M_{\\mathrm{NO}}", means: "molar mass of NO, read from the catalogue record", unit: "g/mol" },
      { sym: "V_g", means: "volume flow of the flue gas at the stack temperature, as an ideal gas", unit: "m3/s" },
      { sym: "R", means: "gas constant, 8.314 J/(mol K)" },
      { sym: "P", means: "pressure of the stream, read from the result", unit: "Pa" },
      { sym: "T_s", means: "temperature of the gas at the stack exit, declared", unit: "K" },
      { sym: "v_s", means: "exit velocity of the gas at the top of the stack", unit: "m/s" },
      { sym: "d", means: "inside diameter of the stack top, declared", unit: "m" },
      { sym: "Q", means: "emission rate of NO", unit: "g/s" },
    ],
  },
];

export const STACK_QUIZ: readonly QuizQuestion[] = [
  {
    id: "taller",
    q: "Why does a taller stack lower the ground concentration?",
    options: [
      "The gas is cleaner when it leaves a taller stack",
      "The plume centre is farther above the ground, so the ground is farther out in the bell curve and the plume has more distance to spread before it comes down",
      "The wind is stronger higher up and carries the gas away",
      "The ground absorbs more gas from a taller stack",
    ],
    correct: 1,
    feedback: "The gas is unchanged.  The exponent H squared over twice "
      + "sigma-z squared grows with the height, and the peak falls roughly as "
      + "one over H squared.",
    steps: [1, 5],
  },
  {
    id: "double",
    q: "With a constant width ratio and no change in the rise, the effective height doubles.  What is the change in the largest ground concentration?",
    options: ["It halves", "It falls to a quarter", "It falls to an eighth", "It does not change"],
    correct: 1,
    feedback: "C max is proportional to one over H squared, so doubling H "
      + "divides it by four.",
    steps: [5],
  },
  {
    id: "image",
    q: "What is the function of the image source?",
    options: [
      "It adds a second chimney",
      "It makes the ground reflect the plume, so the ground centre-line value is twice the free-air value at that height",
      "It removes the gas that touches the ground",
      "It doubles the emission rate",
    ],
    correct: 1,
    feedback: "The image makes the net flow of gas across the ground zero.  At the "
      + "ground the two terms are equal, so the ground value is twice the "
      + "single one.  The emission rate is unchanged.",
    steps: [1],
  },
  {
    id: "night",
    q: "Why can a calm clear night be the worst case far from an elevated stack, while a sunny afternoon is the worst case close to it?",
    options: [
      "The night wind is stronger",
      "Stable air spreads the plume slowly, so it stays aloft close in and arrives little diluted far away; unstable air mixes it down near the stack",
      "The sun makes the gas hotter",
      "Because the stack is shorter at night",
    ],
    correct: 1,
    feedback: "Stable classes have small vertical spread, so their ground "
      + "footprint is far and, far away, their curve is above the unstable "
      + "ones.  Unstable classes mix the plume down near the stack, and "
      + "their maximum is high and close.  The six curves of the "
      + "ground-concentration figure cross.",
    steps: [2, 3, 5],
  },
  {
    id: "classes",
    q: "Why does the design search every class the key admits rather than the class of the moment?",
    options: [
      "To make the stack taller for no reason",
      "Because the weather changes through the day and the year, and the stack must meet the limit in the worst condition the table admits",
      "Because the table is wrong",
      "Because the classes are averaged",
    ],
    correct: 1,
    feedback: "A stack is built once and the weather varies.  The worst "
      + "of the admitted classes sets the height; the class table marks "
      + "which one that is.",
    steps: [2, 6],
  },
  {
    id: "gep",
    q: "A stack meets the limit but is lower than the good-engineering-practice height next to a tall building.  What is the concern?",
    options: [
      "None: the limit is met",
      "The plume may be drawn into the building's wake and brought to the ground close by, which the plume equation does not model",
      "The stack will fall over",
      "The limit is too low",
    ],
    correct: 1,
    feedback: "The Gaussian plume contains no building wake.  The rule keeps the "
      + "stack above the wake as a stated, separate requirement, and the "
      + "recommended height is the larger of the two.",
    steps: [6],
  },
];

export const STACK_LIMITS: readonly LessonLimit[] = [
  {
    id: "two-halves",
    title: "Scope of the engine",
    body: "The emission rate is a declared input, or the NO flow of the flue gas stream of "
      + "a Gibbs reactor converted in its units.  In both cases the dispersion, the classes, the "
      + "rise and the search are this chapter's own arithmetic: the engine "
      + "carries no dispersion model, and a stack as a sized item of the plant is not "
      + "yet a unit.",
  },
  {
    id: "unread",
    title: "Coefficient sources",
    body: "Every coefficient was checked against a printed US government "
      + "document: both sigma sets in the Handbook on Atmospheric Diffusion "
      + "(Table 4.5), the urban set and the plume-rise constants and "
      + "stable-air gradients in the EPA's ISC3 user's guide, Turner's table "
      + "of classes in his workbook (Table 3-1) and the good-engineering-"
      + "practice formula in the regulation.  The originals of Briggs (1969, "
      + "1973, 1975) and Pasquill (1961) were not seen.  The two printings of the "
      + "urban E-F sigma-z, 0.00015 in the handbook and 0.0015 in ISC3, differ; the chapter "
      + "uses 0.0015.  The sources list gives the page of each.",
  },
  {
    id: "window",
    title: "Range of the fits",
    body: "The fits hold for about 100 m to 10 km.  The chapter evaluates the maximum "
      + "inside that window only.  A maximum at the edge of the window is flagged: "
      + "the true maximum lies outside, as it usually does for stable air and a tall stack.",
  },
  {
    id: "flat",
    title: "Terrain, wake and chemistry",
    body: "The model assumes flat, open ground.  It contains no hill the plume can meet, no shore, no building wake "
      + "except the good-engineering-practice height as a separate "
      + "constraint, no deposition, no washout and no chemistry in the "
      + "plume (the NO of a flue gas turns into NO2 in the air, which the "
      + "chapter does not follow).  No mixing height bounds the plume from above.",
  },
  {
    id: "wind",
    title: "Wind profile and placement of the rise",
    body: "The wind at the plume height exceeds the wind at 10 m, which "
      + "would dilute more and lower the rise; the chapter applies no "
      + "wind profile.  The final rise is placed at the stack, whereas "
      + "the plume climbs over a few hundred metres, so the very near "
      + "field is understated in concentration.",
  },
  {
    id: "cold-jet",
    title: "Momentum rise",
    body: "A cold jet's momentum rise is not built: with no temperature excess "
      + "the buoyancy flux is zero and the chapter gives no rise.  A real jet "
      + "rises by its momentum; the source of that law was not read, so it is not evaluated.",
  },
  {
    id: "averaging",
    title: "Averaging time",
    body: "The fits describe a plume averaged over about ten minutes to an "
      + "hour.  A limit stated over a different averaging time, a few minutes, a day or "
      + "a year, can be compared with the chapter's number only after a "
      + "correction that the chapter does not carry.",
  },
  {
    id: "limit",
    title: "Limit value",
    body: "The chapter compiles in no limit and no regulation.  The limit "
      + "is typed with its source and its date, and both are repeated beside "
      + "the result.  A good-engineering-practice height is a regulatory "
      + "definition of a stack height credit, not a guarantee that a plume "
      + "clears a building.",
  },
  {
    id: "not-a-permit",
    title: "Scope of use",
    body: "An air-quality assessment follows the model its regulator names, "
      + "with its meteorology, terrain and background, and is reviewed.  "
      + "This chapter states the relations and the shape of the answer; it is not a permit calculation.",
  },
];
