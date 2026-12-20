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
  The fixed-bed adsorber chapter (tool `breakthrough`), as DATA: a handbook
  chapter with a live engine (docs/design/c535-handbook-chapter.md).  One
  section per quantity; each relation is stated as the engine's
  fixedBedAdsorber evaluates it, and where the usual textbook form differs
  both are given and named.

  Read before it was written, never recalled:

    the bed balance, the boundary
      conditions, the LDF source,
      the pre-run R_f / u_sh / t_st,
      the crossings and the integral  src/unitOperations/batch/FixedBedAdsorber.{H,cpp}
    the isotherm models registered    src/thermo/adsorbent/IsothermModel.cpp
    the chapter case and its record   tutorials/batch/adsorber/
                                        batch13_breakthrough_co2/{system,constant,expected}

  The worked examples are drawn by BreakthroughTool.tsx from the page's own
  engine run, so this file types no result of the chapter case except in the
  Limits entries and in one problem, which tests/breakthroughLesson.test.ts
  recomputes from the case's dictionaries and golden.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary (handbook form). */
export const BREAKTHROUGH_OPENING = "A fixed-bed adsorber is a column packed with adsorbent "
  + "through which a fluid flows.  The solute is taken up in a zone that travels from the inlet "
  + "to the outlet, so the unit has no steady state and the quantity it is designed on is a "
  + "time.  The breakthrough curve is the solute concentration at the outlet as a fraction of "
  + "that of the feed, \\(c_\\mathrm{out}/c_\\mathrm{in}\\), against time.  A solute balance over "
  + "the bed gives the {@stoichiometric-time|stoichiometric time} \\(t_\\mathrm{st} = (L/u)(\\varepsilon + \\rho_b "
  + "q^*/c_\\mathrm{in})\\), at which a front of zero width would leave a bed of length \\(L\\) "
  + "fed at the superficial velocity \\(u\\).  The finite rate of uptake and axial dispersion "
  + "spread the front into a mass-transfer zone, so the outlet reaches its permitted limit "
  + "earlier, at the breakthrough time \\(t_b\\); the fraction of the capacity in use at that "
  + "time is close to \\(t_b/t_\\mathrm{st}\\), and the remainder, as a length, is the length of "
  + "unused bed \\(\\mathrm{LUB} = L(1 - t_b/t_\\mathrm{st})\\).  The figure is the engine's "
  + "integration of the bed set in the controls, carbon dioxide at a mole fraction of 0.15 in "
  + "helium on zeolite 13X: the bed balance with axial dispersion, a linear driving force for "
  + "the uptake and a Langmuir isotherm, at constant superficial velocity, pressure and "
  + "temperature.";

const SRC_FILE = "src/unitOperations/batch/FixedBedAdsorber.cpp";

export const BREAKTHROUGH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Breakthrough curve",
    defines: [
      { id: "breakthrough-curve", name: "Breakthrough curve",
        terms: ["breakthrough curve", "breakthrough curves"] },
    ],
    body: "The breakthrough curve of a solute is its concentration in the fluid leaving the "
      + "bed, divided by its concentration in the feed, as a function of the time since the "
      + "feed was admitted.  For a bed initially free of solute the ratio stays near zero "
      + "while clean adsorbent remains downstream of the zone in which uptake takes place, "
      + "rises while that zone passes the outlet, and tends to 1 when the whole bed is in "
      + "equilibrium with the feed.  Three times are read from the curve.  The breakthrough "
      + "time \\(t_b\\) is the time at which the ratio first reaches the limit the downstream "
      + "process tolerates; the limit is a specification of the process and not a property of "
      + "the bed.  The exhaustion time \\(t_e\\) is the time at which the bed is taken as "
      + "spent.  The time \\(t_{50}\\) at which the ratio is one half locates the middle of "
      + "the front.  The engine's fixedBedAdsorber (" + SRC_FILE + ") reads the outlet "
      + "concentration in the last cell of its mesh and publishes the crossings of three "
      + "fixed levels, 0.05, 0.50 and 0.95, as the KPIs t_breakthrough_5pct, t_50 and "
      + "t_breakthrough_95pct of each adsorbing component; each crossing is interpolated "
      + "linearly between two consecutive internal samples.  The levels are fixed in the "
      + "source and are not inputs of a case.  This chapter takes \\(t_b\\) at 0.05 and "
      + "\\(t_e\\) at 0.95.",
    formula: String.raw`X(t) = \frac{c_\mathrm{out}(t)}{c_\mathrm{in}}, \qquad X(t_b) = 0.05, \quad X(t_{50}) = 0.50, \quad X(t_e) = 0.95`,
    where: [
      { sym: "X", means: "the outlet concentration of the solute as a fraction of its feed "
        + "concentration; the ordinate of the breakthrough curve" },
      { sym: "t", means: "time since the feed was admitted to the bed", unit: "s" },
      { sym: "c_\\mathrm{out}", means: "concentration of the solute in the gas leaving the "
        + "bed", unit: "mol/m3" },
      { sym: "c_\\mathrm{in}", means: "concentration of the solute in the feed",
        unit: "mol/m3" },
      { sym: "t_b", means: "the breakthrough time, here at the 0.05 level", unit: "s" },
      { sym: "t_{50}", means: "the time at which the outlet reaches half the feed "
        + "concentration", unit: "s" },
      { sym: "t_e", means: "the exhaustion time, here at the 0.95 level", unit: "s" },
    ],
  },
  {
    n: 2,
    title: "Bed balance and linear driving force",
    body: "For each adsorbing component the engine integrates a solute balance on the gas "
      + "and a rate equation for the solid, both written per unit volume of bed and on the "
      + "superficial velocity (volumetric flow over the empty cross-section).  The "
      + "accumulation on the solid carries the bulk density \\(\\rho_b\\), kilograms of "
      + "adsorbent per cubic metre of bed; the particle density \\(\\rho_p = "
      + "\\rho_b/(1-\\varepsilon)\\) is derived and printed, and is not an input.  The uptake "
      + "follows a linear {@driving-force|driving force} (LDF) in the loading of the solid: one declared "
      + "coefficient \\(k_{\\mathrm{LDF},i}\\) stands for the film, macropore and micropore resistances "
      + "together, and the driving force is the difference between the loading \\(q^*_i\\) in "
      + "equilibrium with the gas at that position and the loading \\(q_i\\) there.  At the "
      + "inlet the total {@flux|flux} of each component is imposed as \\(u\\,c_{\\mathrm{in},i}\\) "
      + "(the Danckwerts condition); at the outlet the concentration gradient is zero.  The "
      + "equations are discretised by conservative finite volumes on a uniform mesh whose "
      + "number of cells the case declares, with a second-order van Leer-limited convection "
      + "scheme by default, and integrated in time by a stiff Rosenbrock method when the case "
      + "declares adaptive stepping.  The {@peclet-number|Péclet number} of the bed, \\(\\mathrm{Pe}\\), is "
      + "published as a KPI.",
    formula: String.raw`\begin{aligned}
\varepsilon \frac{\partial c_i}{\partial t} + \rho_b \frac{\partial q_i}{\partial t}
 &= -\frac{\partial (u\, c_i)}{\partial z} + D_\mathrm{ax} \frac{\partial^2 c_i}{\partial z^2}\\[4pt]
\frac{\partial q_i}{\partial t} &= k_{\mathrm{LDF},i} \left( q^*_i - q_i \right)\\[4pt]
\mathrm{Pe} &= \frac{u L}{D_\mathrm{ax}}
\end{aligned}`,
    where: [
      { sym: "c_i", means: "concentration of component i in the gas", unit: "mol/m3" },
      { sym: "q_i", means: "loading of component i on the solid, per mass of adsorbent",
        unit: "mol/kg" },
      { sym: "q^*_i", means: "loading in equilibrium with the gas at the same position, "
        + "from the isotherm", unit: "mol/kg" },
      { sym: "\\varepsilon", means: "void fraction of the bed: the fraction of its volume "
        + "between the particles" },
      { sym: "\\rho_b", means: "bulk density of the packing: mass of adsorbent per volume "
        + "of bed, voids included", unit: "kg/m3" },
      { sym: "u", means: "superficial velocity: volumetric flow divided by the empty "
        + "cross-section", unit: "m/s" },
      { sym: "z", means: "distance along the bed from the inlet", unit: "m" },
      { sym: "D_\\mathrm{ax}", means: "axial dispersion coefficient on the bed basis "
        + "(per unit of total cross-section)", unit: "m2/s" },
      { sym: "k_{\\mathrm{LDF},i}", means: "{@linear-driving-force|linear-driving-force} coefficient of component i, on the solid "
        + "loading", unit: "1/s" },
      { sym: "\\mathrm{Pe}", means: "Péclet number of the bed: convection over axial "
        + "dispersion" },
      { sym: "L", means: "length of the bed", unit: "m" },
      { sym: "v", means: "interstitial velocity, the superficial velocity over the void "
        + "fraction", unit: "m/s" },
      { sym: "\\rho_p", means: "particle density, the bulk density over one minus the "
        + "void fraction", unit: "kg/m3" },
      { sym: "D_L", means: "axial dispersion coefficient on the interstitial basis, the "
        + "bed-basis coefficient over the void fraction", unit: "m2/s" },
    ],
    derivation: [
      { step: "Form of most adsorption texts, on the interstitial velocity.  Divide the "
          + "balance by the void fraction at constant velocity, with \\(v = u/\\varepsilon\\), "
          + "\\(D_L = D_\\mathrm{ax}/\\varepsilon\\) and \\(\\rho_p = \\rho_b/(1-\\varepsilon)\\).  "
          + "It is the same equation; the engine prints \\(D_L\\) beside the declared "
          + "\\(D_\\mathrm{ax}\\) (KPI D_axial_interstitial).",
        eq: String.raw`\frac{\partial c_i}{\partial t} + v \frac{\partial c_i}{\partial z} + \frac{1-\varepsilon}{\varepsilon}\, \rho_p \frac{\partial q_i}{\partial t} = D_L \frac{\partial^2 c_i}{\partial z^2}` },
      { step: "The Péclet number has the same value in both forms.",
        eq: String.raw`\mathrm{Pe} = \frac{u L}{D_\mathrm{ax}} = \frac{v L}{D_L}` },
    ],
    note: "Texts that write the solid term with the particle density and a factor "
      + "\\(1-\\varepsilon\\) state the same balance.  The engine's term is "
      + "\\(\\rho_b\\,\\partial q/\\partial t\\) with the catalogued bulk density and no such "
      + "factor; applying the factor to a bulk density counts the voids twice.",
  },
  {
    n: 3,
    title: "Adsorption isotherm",
    body: "The equilibrium loading comes from the isotherm record of each pair of adsorbate "
      + "and adsorbent.  The chapter case uses the {@langmuir-isotherm|Langmuir} model.  For several adsorbing "
      + "species the engine evaluates the extended (competitive) Langmuir form, in which all "
      + "species share one denominator.  The affinity \\(b\\) follows the {@vant-hoff-equation|van't Hoff} relation "
      + "from its value at the reference temperature of the record, with the heat of "
      + "adsorption \\(\\Delta H_\\mathrm{ads}\\), which is negative, so the loading falls as "
      + "the temperature rises.  The gas enters the isotherm as a {@partial-pressure|partial pressure} computed "
      + "from the concentration by the ideal-gas law, in the pressure unit the record "
      + "declares.  The record of carbon dioxide on zeolite 13X in the chapter case declares "
      + "a saturation loading of 5 mol/kg, an affinity of 9 per bar at 298 K and a heat of "
      + "adsorption of −45 kJ/mol.  The {@separation-factor|separation factor} \\(r\\) measures the curvature of "
      + "the isotherm between zero and the feed: 1 for a linear isotherm, below 1 for a "
      + "favourable one, tending to 0 for an irreversible one.  It is not an engine output; "
      + "in this chapter it is the page's arithmetic on the engine's loading.  The isotherm "
      + "models registered in the engine (src/thermo/adsorbent/IsothermModel.cpp) are henry, "
      + "which is linear, and langmuir.",
    formula: String.raw`\begin{aligned}
q^*_i &= \frac{q_{\mathrm{max},i}\, b_i(T)\, p_i}{1 + \sum_j b_j(T)\, p_j}, \qquad p_i = c_i R T\\[4pt]
b(T) &= b(T_\mathrm{ref}) \exp\!\left[ -\frac{\Delta H_\mathrm{ads}}{R} \left( \frac{1}{T} - \frac{1}{T_\mathrm{ref}} \right) \right]\\[4pt]
r &= \frac{1}{1 + b\, p_\mathrm{in}} = 1 - \frac{q^*(c_\mathrm{in})}{q_\mathrm{max}}
\end{aligned}`,
    where: [
      { sym: "q_{\\mathrm{max},i}", means: "saturation loading of component i (q_max in the "
        + "record)", unit: "mol/kg" },
      { sym: "q_\\mathrm{max}", means: "the same saturation loading, written without the "
        + "component index for a single adsorbate", unit: "mol/kg" },
      { sym: "b_i", means: "Langmuir affinity of component i, on the pressure basis the "
        + "record declares (`pressureBasis`; per bar for CO2 on 13X)",
        unit: "1/bar (declared)" },
      { sym: "b", means: "the same affinity, written without the component index",
        unit: "1/bar (declared)" },
      { sym: "p_i", means: "partial pressure of component i in the gas, in the unit the "
        + "record declares", unit: "bar (declared)" },
      { sym: "b_j,\\ p_j", means: "the same two quantities for each adsorbing species" },
      { sym: "\\sum_j", means: "sum over every adsorbing species, component i included" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "temperature of the bed", unit: "K" },
      { sym: "T_\\mathrm{ref}", means: "reference temperature of the record (tRef)",
        unit: "K" },
      { sym: "\\Delta H_\\mathrm{ads}", means: "heat of adsorption, negative for an "
        + "exothermic adsorption (dH_ads in the record)", unit: "J/mol" },
      { sym: "q^*", means: "equilibrium loading of the solute, written without the "
        + "component index", unit: "mol/kg" },
      { sym: "r", means: "separation factor of the Langmuir isotherm at the feed" },
      { sym: "p_\\mathrm{in}", means: "partial pressure of the solute in the feed",
        unit: "bar (declared)" },
    ],
    note: "For a single adsorbate the extended form reduces to "
      + "\\(q^* = q_\\mathrm{max}\\, b\\, p/(1 + b\\, p)\\).  Texts often write the Langmuir "
      + "isotherm in concentration, with \\(b\\,R\\,T\\) as the constant; the engine keeps the "
      + "partial pressure and the unit of the record.",
  },
  {
    n: 4,
    title: "Stoichiometric front",
    body: "A solute balance over the whole bed, between the clean state and equilibrium "
      + "with the feed, gives the amount held per unit volume of bed at saturation: "
      + "\\(\\varepsilon\\,c_\\mathrm{in}\\) in the gas and \\(\\rho_b\\,q^*(c_\\mathrm{in})\\) "
      + "on the solid.  Divided by the feed concentration this is the retention factor "
      + "\\(R_f\\) (the engine's name, and its KPI retention_factor): the number of empty-bed "
      + "volumes of feed that saturate the bed.  A front of zero width therefore travels at "
      + "\\(u_\\mathrm{sh} = u/R_f\\) and leaves the bed at the {@stoichiometric-time|stoichiometric time} "
      + "\\(t_\\mathrm{st}\\).  The engine computes the three from the declared feed before "
      + "it integrates, prints them in the run header and publishes \\(t_\\mathrm{st}\\) as "
      + "the KPI t_stoichiometric.  The same balance applies to the real curve: the area "
      + "above it equals \\(t_\\mathrm{st}\\), whatever the rates and whatever the isotherm.  "
      + "The engine accumulates that integral by the trapezoidal rule over its internal "
      + "samples, up to the end time of the run, and publishes it as integral_anchor; the "
      + "two agree when the run ends after exhaustion.  When the front arrives the run log "
      + "also gives the deviation of \\(t_{50}\\) from \\(t_\\mathrm{st}\\); the two coincide "
      + "only for a curve symmetric about its middle.",
    formula: String.raw`\begin{aligned}
R_f &= \varepsilon + \rho_b \frac{q^*(c_\mathrm{in})}{c_\mathrm{in}}\\[4pt]
u_\mathrm{sh} &= \frac{u}{R_f}\\[4pt]
t_\mathrm{st} &= \frac{L}{u}\, R_f\\[4pt]
\int_0^\infty \left( 1 - \frac{c_\mathrm{out}}{c_\mathrm{in}} \right) \mathrm{d}t &= t_\mathrm{st}
\end{aligned}`,
    where: [
      { sym: "R_f", means: "the retention factor: the ratio of the superficial velocity to "
        + "the velocity of the front (KPI `retention_factor_<i>`)" },
      { sym: "u_\\mathrm{sh}", means: "velocity of the stoichiometric front (the shock "
        + "velocity of the run header)", unit: "m/s" },
      { sym: "t_\\mathrm{st}", means: "the stoichiometric time: the time at which a front "
        + "of zero width leaves the bed", unit: "s" },
    ],
    note: "Many texts neglect the gas held in the voids and write "
      + "\\(t_\\mathrm{st} \\approx \\rho_b\\,q^*\\,L/(u\\,c_\\mathrm{in})\\).  The engine keeps "
      + "the term \\(\\varepsilon\\); for a strongly adsorbed gas it is a small part of "
      + "\\(R_f\\).  \\(R_f\\) is referred to the superficial velocity; referred to the "
      + "interstitial velocity \\(u/\\varepsilon\\) the ratio is \\(R_f/\\varepsilon\\).",
  },
  {
    n: 5,
    title: "Favourable and unfavourable isotherms",
    body: "Without dispersion and without mass-transfer resistance (local equilibrium) each "
      + "concentration travels at its own velocity \\(u_c\\), set by the local slope of the "
      + "isotherm.  On a favourable isotherm, concave towards the concentration axis as the "
      + "Langmuir isotherm is, the slope falls as the concentration rises, so high "
      + "concentrations travel faster than low ones: an adsorption front steepens into a "
      + "shock that moves at the chord velocity \\(u_\\mathrm{sh} = u/R_f\\), and with finite "
      + "rates it tends to a constant pattern, a profile of fixed shape in which the "
      + "self-sharpening balances the spreading by dispersion and resistance.  On a linear "
      + "isotherm all concentrations travel at one velocity and the width of the front grows "
      + "with the square root of the distance travelled.  On an unfavourable isotherm, convex "
      + "towards the concentration axis, low concentrations travel faster and the front "
      + "spreads in proportion to the distance travelled (a proportionate pattern), so a "
      + "longer bed is used no better.  Desorption exchanges the two cases: an isotherm "
      + "favourable for adsorption is unfavourable for desorption, and regeneration fronts "
      + "are long.  The engine uses none of these wave relations in its integration; it "
      + "solves the bed balance, and the sharpening or spreading appears in the solution.  "
      + "Its stoichiometric time is the chord relation, which by the balance of the "
      + "preceding section stays the area above the curve for any isotherm.",
    formula: String.raw`u_c(c) = \frac{u}{\varepsilon + \rho_b\, \dfrac{\mathrm{d}q^*}{\mathrm{d}c}}`,
    where: [
      { sym: "u_c", means: "velocity at which a given concentration travels through the bed "
        + "under local equilibrium", unit: "m/s" },
      { sym: "c", means: "concentration of the solute in the gas", unit: "mol/m3" },
    ],
  },
  {
    n: 6,
    title: "Mass-transfer zone",
    body: "The mass-transfer zone (MTZ) is the part of the bed in which the loading changes "
      + "from that in equilibrium with the feed to the initial one.  At the outlet it is "
      + "observed in time, as the interval between breakthrough and exhaustion, here "
      + "between the 0.05 and 0.95 levels.  Multiplied by the velocity of the front the "
      + "interval is a length, which has a meaning when the zone travels without change of "
      + "shape.  Three things set the width: the uptake rate (the coefficient \\(k_\\mathrm{LDF}\\)), "
      + "axial dispersion (the Péclet number) and the isotherm (the separation factor).  "
      + "For a constant pattern with a linear driving force on the solid loading, a Langmuir "
      + "isotherm and no dispersion, the rate equation integrates in closed form and gives "
      + "the time between two levels \\(X_1\\) and \\(X_2\\) at a fixed position.  That "
      + "width is inversely proportional to \\(k_\\mathrm{LDF}\\), does not depend on the bed length, and "
      + "grows without bound as \\(r\\) tends to 1, where a constant pattern is not reached.  "
      + "The engine evaluates no closed form of the zone: its width is that of the "
      + "integrated solution, which includes axial dispersion and, on a coarse mesh, a "
      + "contribution of the convection scheme (Limits).",
    formula: String.raw`\begin{aligned}
\Delta t_\mathrm{MTZ} &= t_e - t_b, \qquad L_\mathrm{MTZ} = u_\mathrm{sh}\, \Delta t_\mathrm{MTZ}\\[4pt]
k_\mathrm{LDF}\,(1-r)\,(t_2 - t_1) &= r \ln\frac{X_2}{X_1} + \ln\frac{1-X_1}{1-X_2}
\end{aligned}`,
    where: [
      { sym: "\\Delta t_\\mathrm{MTZ}", means: "width of the mass-transfer zone in time at "
        + "the outlet, between the 0.05 and 0.95 levels", unit: "s" },
      { sym: "L_\\mathrm{MTZ}", means: "length of the mass-transfer zone", unit: "m" },
      { sym: "k_\\mathrm{LDF}", means: "linear-driving-force coefficient of the solute", unit: "1/s" },
      { sym: "q", means: "loading of the solute on the solid at the position considered",
        unit: "mol/kg" },
      { sym: "X_1,\\ X_2", means: "two levels of the breakthrough curve" },
      { sym: "t_1,\\ t_2", means: "the times at which the outlet reaches them", unit: "s" },
    ],
    derivation: [
      { step: "Constant pattern: in a frame moving with the front the profile is steady, "
          + "and the solute balance without dispersion makes the reduced loading equal to "
          + "the reduced concentration.",
        eq: String.raw`\frac{q}{q^*(c_\mathrm{in})} = \frac{c}{c_\mathrm{in}} = X` },
      { step: "Langmuir isotherm in reduced form, with the separation factor.",
        eq: String.raw`\frac{q^*(c)}{q^*(c_\mathrm{in})} = \frac{X}{r + (1-r)\,X}` },
      { step: "Linear driving force at a fixed position, with the two relations above.",
        eq: String.raw`\frac{\mathrm{d}X}{\mathrm{d}t} = k_\mathrm{LDF}\, \frac{(1-r)\, X\, (1-X)}{r + (1-r)\,X}` },
      { step: "Separate the variables and integrate between the two levels; for the 0.05 "
          + "and 0.95 levels the result is \\((1+r)\\ln 19 / [k_\\mathrm{LDF}\\,(1-r)]\\)." },
    ],
  },
  {
    n: 7,
    title: "Breakthrough time and bed utilisation",
    body: "The bed is taken off line at \\(t_b\\), when the zone is still inside it: the "
      + "adsorbent upstream of the zone is in equilibrium with the feed and that inside the "
      + "zone is partly loaded.  The solute held by the bed at any time is the feed rate of "
      + "solute multiplied by the area above the curve up to that time, and its capacity is "
      + "the feed rate multiplied by \\(t_\\mathrm{st}\\); the fraction of the capacity in "
      + "use at breakthrough is therefore \\(t_u/t_\\mathrm{st}\\), with \\(t_u\\) the area "
      + "above the curve up to \\(t_b\\).  Because the outlet stays below the breakthrough "
      + "level until \\(t_b\\), \\(t_u\\) is smaller than \\(t_b\\) by less than that level "
      + "times \\(t_b\\), and the utilisation \\(\\eta\\) is taken as \\(t_b/t_\\mathrm{st}\\).  "
      + "The capacity not in use, expressed as a length of bed, is the length of unused bed "
      + "(LUB).  For a constant pattern the zone, and with it the LUB, does not depend on "
      + "the bed length: a longer bed at the same velocity adds saturated length only, and "
      + "the utilisation rises towards 1.  This is the basis of the scale-up of a laboratory "
      + "curve to a plant bed, the stoichiometric length plus the LUB, treated in the chapter "
      + "on sizing a bed from a breakthrough curve.  The engine publishes \\(t_b\\) and "
      + "\\(t_\\mathrm{st}\\); LUB and \\(\\eta\\) are this page's arithmetic on them.",
    formula: String.raw`\begin{aligned}
t_u &= \int_0^{t_b} \left( 1 - X \right) \mathrm{d}t \approx t_b\\[4pt]
\eta &= \frac{t_u}{t_\mathrm{st}} \approx \frac{t_b}{t_\mathrm{st}}\\[4pt]
\mathrm{LUB} &= L \left( 1 - \frac{t_b}{t_\mathrm{st}} \right)
\end{aligned}`,
    where: [
      { sym: "t_u", means: "the time equivalent to the capacity in use at breakthrough",
        unit: "s" },
      { sym: "\\eta", means: "bed utilisation: the fraction of the capacity of the bed in "
        + "use at breakthrough" },
      { sym: "\\mathrm{LUB}", means: "length of unused bed: the capacity not in use at "
        + "breakthrough as an equivalent length; it lies mostly inside the partly loaded "
        + "zone and is not a clean slice at the outlet", unit: "m" },
    ],
  },
  {
    n: 8,
    title: "Temperature and pressure",
    body: "At a fixed feed composition the pressure and the temperature of the bed act "
      + "through the feed concentration and through the isotherm.  A higher temperature "
      + "lowers the affinity by the van't Hoff relation, so the equilibrium loading and the "
      + "retention factor fall and the front arrives sooner; the separation factor rises "
      + "towards 1 and the zone widens.  Thermal-swing regeneration uses this effect.  A "
      + "higher pressure raises the feed concentration and the partial pressure in "
      + "proportion, but the Langmuir loading saturates: the bed holds more solute, yet the "
      + "ratio of loading to concentration falls, and the retention factor and the "
      + "stoichiometric time fall with it; the separation factor falls and the front "
      + "sharpens.  In cyclic operation two or more beds alternate between loading and "
      + "regeneration; the loading step ends at \\(t_b\\) at the latest, and the regeneration "
      + "of the other bed has to fit into that interval.  The chapter case is one loading "
      + "step of a clean bed at a declared constant temperature; the controls T and P of the "
      + "figure show both effects in the table of retention factors and in the examples.",
    formula: String.raw`c_\mathrm{in} = \frac{y_\mathrm{in}\, P}{R\, T}, \qquad p_\mathrm{in} = y_\mathrm{in}\, P`,
    where: [
      { sym: "y_\\mathrm{in}", means: "mole fraction of the solute in the feed" },
      { sym: "P", means: "pressure of the bed", unit: "Pa" },
    ],
  },
  {
    n: 9,
    title: "Constant-velocity closure",
    body: "The chapter case runs the engine's constantVelocity flow model: the superficial "
      + "velocity, the pressure and the temperature are declared constants, the total gas "
      + "concentration is the same in every cell, and the carrier gas is obtained by "
      + "difference.  Helium carries no isotherm record on zeolite 13X, so it is transported "
      + "and not adsorbed.  This is the trace-system assumption of the textbook derivations, "
      + "exact in the limit of a dilute solute.  At a feed mole fraction of 0.15 it is an "
      + "approximation: gas that loses solute to the solid slows down, and holding the "
      + "velocity constant creates carrier at the rate of the net uptake.  The engine states "
      + "the amount.  It publishes the carrier created as the KPI carrier_fabricated_mol "
      + "and, relative to the total gas fed, as carrier_makeup_rel, and the campaign books "
      + "it as a named inlet stream, carrierMakeUp, so that the mass and {@element-balance|element balances} of "
      + "the run close.  The balance of the solute itself closes to round-off "
      + "(mass_closure).  The flow model ergun integrates every gas species, with the "
      + "pressure from the ideal-gas law on their sum and face velocities from the {@ergun-equation|Ergun} "
      + "equation, and books no such stream.",
    formula: String.raw`c_\mathrm{tot} = \frac{P}{R\, T}, \qquad n_\mathrm{fab}(t) = \rho_b\, A\, L \left[ q_\mathrm{av}(t) - q_\mathrm{av}(0) \right]`,
    where: [
      { sym: "c_\\mathrm{tot}", means: "total concentration of the gas, constant in this "
        + "flow model", unit: "mol/m3" },
      { sym: "n_\\mathrm{fab}", means: "carrier created by the closure up to time t, equal "
        + "to the net uptake of the solid (KPI carrier_fabricated_mol)", unit: "mol" },
      { sym: "A", means: "cross-section of the bed", unit: "m2" },
      { sym: "q_\\mathrm{av}", means: "loading averaged over the bed (the trajectory column "
        + "qbar, and the KPI qbar_final at the end time)", unit: "mol/kg" },
    ],
  },
  {
    n: 10,
    title: "Transport coefficients",
    body: "The axial dispersion coefficient and the linear-driving-force coefficient are "
      + "inputs of a case.  The chapter case declares both, the second with the remark that "
      + "Glueckauf's relation, 15 times the effective diffusivity over the square of the "
      + "particle radius, gives its {@order-of-magnitude|order of magnitude}.  When a case declares the block "
      + "transportCorrelations the engine evaluates, at the feed state, literature "
      + "correlations for the axial dispersion coefficient (Wakao and Funazkri, Edwards and "
      + "Richardson, Chung and Wen, Gunn), for the external {@mass-transfer-coefficient|film coefficient} (Wakao and "
      + "Funazkri, Wilson and Geankoplis) and for the linear-driving-force coefficient from "
      + "the film, macropore and micropore resistances in series, each with its window of "
      + "validity.  A declared value takes precedence; a correlation supplies a value the "
      + "case leaves out only when the case selects that correlation, and the run announces "
      + "it as an estimate.  Every estimate is published beside the declared value (KPIs "
      + "corr_*), with the share of each resistance in the reciprocal of the coefficient.  "
      + "The case batch/adsorber/batch30_bed_correlations declares the block; when the "
      + "app's current run carries those KPIs, the table of this section lists them.",
  },
];

export const BREAKTHROUGH_LIMITS:
  readonly { id: string; title: string; body: string }[] = [
  {
    id: "numerics",
    title: "Numerical scheme, integral check and Péclet number",
    body: "Advection runs on the second-order van Leer scheme, a limited "
      + "scheme that adds almost no numerical smearing and is the default; a "
      + "case may declare first-order upwind, which smears more (see the "
      + "mesh entry below). The identity of the section Stoichiometric front, the integral of "
      + "1 - c_out/c_in equal to t_st, is exact for the conservative scheme, "
      + "and the engine publishes both sides, integral_anchor beside "
      + "t_stoichiometric; they agree here to a relative gap of 2.5e-8, the "
      + "trapezoid being truncated at the end time. The engine prints R_f, "
      + "u_zone and t_st before it integrates and publishes R_f and t_st as "
      + "KPIs (retention_factor_<i>). R_f is measured against the "
      + "superficial velocity: L/u = 10 s of empty-tube transit. The gas "
      + "actually moving between the particles is faster, u/ε = 0.125 m/s, "
      + "4 s across the bed, so against the real gas the lag is R_f/ε; that "
      + "is why R_f carries the + ε term. Under local equilibrium a concentration c "
      + "travels at u/(ε + ρ_b dq*/dc), and on a favourable isotherm dq*/dc "
      + "falls with c, so the concentrated part outruns the dilute part. The "
      + "Péclet number Pe = uL/D_ax (advection over dispersion, 250 on the "
      + "chapter case) measures the smearing: a low Pe widens the zone.",
  },
  {
    id: "isothermal-witness",
    title: "Isothermal bed",
    body: "The chapter case holds T at 298 K by declaration, so no temperature "
      + "field is computed and none is drawn. A real bed heats where it "
      + "loads: this pair releases 45 kJ per mole adsorbed, the affinity b "
      + "falls with the local temperature, the solid holds less there, and "
      + "the front both broadens and arrives earlier than an isothermal model "
      + "says. The engine does carry adiabatic and wall-cooled beds — the "
      + "thermal overlay draws T_out/T_max when a run has them — but they "
      + "require the Ergun flow model, which this case does not declare "
      + "and no knob here reaches.",
  },
  {
    id: "constant-velocity",
    title: "Constant velocity, pressure and temperature",
    body: "The chapter case runs the constant-velocity closure: superficial "
      + "velocity, pressure and temperature are declared constants of the "
      + "run. The case states what that costs: the real gas slows by "
      + "roughly 15 % across the uptake zone, and pinning u while the bed "
      + "removes adsorbate fabricates carrier moles at exactly the net uptake "
      + "rate (9.19 mol here, published as carrier_fabricated_mol, a fraction "
      + "carrier_makeup_rel ≈ 0.108 of the matter fed). The campaign books that "
      + "carrier as a named inlet stream, carrierMakeUp, so the balances close "
      + "and the stream is the explanation; the plotted CO2 "
      + "balance itself closes at machine level. What the assumption distorts "
      + "is the speed at which the front is carried. `flowModel ergun` needs "
      + "no such stream, and other cases in the corpus run it.",
  },
  {
    id: "single-adsorbate",
    title: "Single adsorbate",
    body: "The chapter case feeds 15 % CO2 in helium; helium carries no isotherm "
      + "record on 13X, so it is transported and never adsorbs. The engine's "
      + "mixture loading IS the competitive extended Langmuir — a strong "
      + "adsorbate suppresses a weak one through the shared site denominator "
      + "— but no fixed-bed case in the corpus runs two adsorbing species, so "
      + "nothing on this plot exercises it. The roll-up and displacement a "
      + "real multi-component front shows, where a weakly held species is "
      + "pushed out ahead of a strongly held one and briefly leaves at more "
      + "than its feed concentration, is not here.",
  },
  {
    id: "one-dimension",
    title: "One-dimensional model",
    body: "The model is axial only. A real packed bed is looser at the wall "
      + "than in the core, carries radial velocity and temperature profiles, "
      + "and — badly packed, or at low flow — channels gas past whole regions "
      + "of solid, which broadens or wrecks a breakthrough curve outright. "
      + "None of that can appear in a 1-D model: the plot shows the "
      + "spreading that dispersion and finite uptake produce in a perfectly "
      + "uniform bed.",
  },
  {
    id: "mesh",
    title: "Mesh and numerical dispersion",
    body: "First-order upwind advection on a declared mesh adds numerical "
      + "dispersion of order u·Δz/2. With the chapter case's own numbers — u = "
      + "0.05 m/s, L = 0.5 m, 100 cells — that is 1.25e-4 m²/s against the "
      + "declared physical D_ax = 1e-4 m²/s, at least as much spreading as the "
      + "physics. The chapter case therefore runs the engine's default second-order "
      + "van Leer scheme, which has no such term: its 5–95 % front is 231.5 s "
      + "wide against a mesh-converged 219.6 s, so the mesh's share of the "
      + "width is about 5 %, and t_b(5 %) = 2934 s sits 0.18 % below the "
      + "converged 2939 s. With `convectionScheme upwind;` declared in the case "
      + "the same 100 cells give a front 313.5 s wide and t_b(5 %) = 2891 s: "
      + "the first-order grid leaves the front about 43 % wider than the "
      + "converged one, and the unused "
      + "length grows from 1.75 to 2.5 cm. The Pe = 250 in the caption is the "
      + "declared physical one. The cell count is not a knob on this page, and "
      + "the bed-length knob changes Δz without refining it; the upwind mesh "
      + "study is batch15_mesh_study.",
  },
  {
    id: "one-loading-step",
    title: "Single loading step from a clean bed",
    body: "The bed starts empty and is never regenerated here. A working bed "
      + "starts each cycle with whatever the last regeneration failed to "
      + "strip, so its usable swing is smaller than q* and its service "
      + "breakthrough time is shorter than the one drawn from a clean bed. "
      + "The corpus carries the regeneration steps — a concentration-swing "
      + "purge, a hot purge, cycling to a cyclic steady state — as separate "
      + "cases; none of them is this plot.",
  },
];

/** The problems at the end of the chapter (optional; ids kept). */
export const BREAKTHROUGH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "history", steps: [1],
    q: "Why is a fixed adsorption bed described by a curve in time and not by an operating point?",
    options: [
      "The solid loads progressively, so the composition at the outlet changes with time",
      "The feed concentration fluctuates",
      "The solver is not converged",
      "A bed has several steady states",
    ],
    correct: 0,
    feedback: "The feed enters clean adsorbent, the adsorbent loads and the outlet "
      + "composition changes with time, so the bed is designed on a time.",
  },
  {
    id: "zone-speed", steps: [4],
    q: "The mass-transfer zone travels much more slowly than the gas.  Why?",
    options: [
      "The packing holds the gas back",
      "Nearly all the solute fed is held by the solid, so the front advances at the superficial velocity divided by the retention factor",
      "Diffusion in the solid is slow",
      "The zone is stationary by definition",
    ],
    correct: 1,
    feedback: "The ratio of the two velocities is the retention factor, set by the feed "
      + "concentration and the isotherm.",
  },
  {
    id: "s-curve", steps: [6],
    q: "What does the steepness of the breakthrough curve measure?",
    options: [
      "The width of the mass-transfer zone, observed in time at the outlet",
      "The pressure drop of the bed",
      "The temperature of the feed only",
      "The total capacity of the solid",
    ],
    correct: 0,
    feedback: "The outlet stays clean until the leading edge of the zone arrives and "
      + "reaches the feed value when its trailing edge has left: the curve is the zone "
      + "passing the outlet.",
  },
  {
    id: "partly-used", steps: [7],
    q: "Why is the capacity of a bed only partly in use when the bed is switched at breakthrough?",
    options: [
      "The bed leaks",
      "At the breakthrough time the adsorbent upstream of the zone is saturated but that inside the zone is partly loaded, so the unused capacity is set by the width of the zone",
      "The feed is too dilute",
      "The switch is always made too late",
    ],
    correct: 1,
    feedback: "The outlet leaves its limit when the leading edge of the zone arrives, so "
      + "the bed is switched then, and the capacity not in use is that of the zone.",
  },
  {
    id: "unused-length", steps: [7],
    q: "For the chapter case as filed (L = 0.5 m) the engine gives t_st = 3041 s and t_b = 2934 s at the 0.05 level.  What is the length of unused bed?",
    options: [
      "About 1.75 cm, 3.5 % of the bed",
      "About 17.5 cm, 35 % of the bed",
      "About 0.5 m, the whole bed",
      "Zero, because the bed saturates at t_st",
    ],
    correct: 0,
    feedback: "LUB = L (1 − t_b/t_st) = 0.5 × (1 − 2934/3041) = 0.0175 m.",
  },
  {
    id: "sharpening", steps: [5],
    q: "On which isotherm does an adsorption front sharpen as it travels?",
    options: [
      "A favourable (concave) isotherm, on which high concentrations travel faster",
      "An unfavourable isotherm",
      "Any isotherm",
      "Only a linear isotherm",
    ],
    correct: 0,
    feedback: "On a favourable isotherm the high concentrations of the wave overtake the "
      + "low ones, so the front sharpens until dispersion and resistance balance it; on an "
      + "unfavourable one it spreads in proportion to the distance travelled.",
  },
];
