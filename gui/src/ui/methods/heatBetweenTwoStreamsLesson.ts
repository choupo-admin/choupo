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
  Heat transfer between two streams, the chapter, as DATA (tool id
  `heat-between-two-streams`, the FIRST chapter of the Heat family; BACKLOG
  C674, the entry chapters).

  THE TASK, in one sentence: two fluids separated by a wall -- state the
  energy balance of each stream, the local rate equation, and the overall
  coefficient as film, fouling and wall resistances in series, before any
  integrated method or chart.

  WHY THIS IS THE DOOR.  The family opened on the effectiveness-NTU method:
  a calculation tool for one integrated case, with the overall coefficient
  "a single declared number".  This chapter starts at the wall.  Its first
  figure and its first equation hold for every exchanger, condenser,
  reboiler, jacket and furnace tube; the log-mean difference and the
  effectiveness are then named as the two integrated forms of the same
  three equations, and the next chapter (`entu`) teaches them.

  THE FORM IS A HANDBOOK CHAPTER (lessonDocument.tsx, `form: "handbook"`).
  The problems are open problems on new states with the worked solution
  apart from the statement; the chapter carries no multiple-choice quiz.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The worked example is a live
  run of steady/heat/heatExchanger02_geometry_U, read by
  heatBetweenTwoStreamsFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const TWO_STREAMS_OPENING = "Heat passes from a hot fluid to a cold fluid through a wall that keeps "
  + "them apart.  Three relations describe the transfer in any equipment.  The energy balance of each "
  + "stream gives the duty: with no loss to the surroundings, the enthalpy the hot stream gives up is the "
  + "enthalpy the cold stream takes.  The rate equation gives the heat that crosses an element of wall: "
  + "it is proportional to the local temperature difference between the two fluids and to the area of the "
  + "element.  The factor of proportionality is the overall coefficient \\(U\\), built from the "
  + "resistances the heat meets in series: the film of the hot fluid, the deposit on each face of the "
  + "wall, the wall, and the film of the cold fluid.  The balances fix how the two temperatures change "
  + "along the wall, and the integral of the rate equation over the area gives the size of the "
  + "exchanger.  The log-mean temperature difference and the effectiveness are two forms of that "
  + "integral; they are named here and treated in the next chapter.";

export const TWO_STREAMS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Energy balance of each stream",
    body: "Each stream is a system with one inlet and one outlet.  At {@steady-state|steady state}, with no shaft work and "
      + "negligible changes of kinetic and potential energy, the heat a stream exchanges is the change of "
      + "its enthalpy flow.  With no loss to the surroundings the heat that leaves the hot stream is the "
      + "heat that enters the cold stream: one duty \\(Q\\), written twice.  The balance holds whatever "
      + "happens inside the stream.  A stream that only changes temperature has an enthalpy change "
      + "proportional to its temperature change, the factor being its heat capacity rate \\(C\\).  A pure "
      + "fluid that condenses or boils at constant pressure exchanges its {@latent-heat|latent heat} at one temperature: "
      + "its temperature does not change, and its heat capacity rate is infinite.  A stream that is "
      + "desuperheated, condensed and {@subcooling|subcooled} is the sum of three such terms.  The balance of each "
      + "stream gives its outlet state from the duty, or the duty from its two states; it does not give "
      + "the size of the equipment.",
    formula: String.raw`Q = H_{h,\mathrm{in}} - H_{h,\mathrm{out}} = H_{c,\mathrm{out}} - H_{c,\mathrm{in}}`,
    derivation: [
      { step: "A stream that only changes temperature, with a constant specific heat capacity.",
        eq: String.raw`Q = C_h\,(T_{h,\mathrm{in}} - T_{h,\mathrm{out}}) = C_c\,(T_{c,\mathrm{out}} - T_{c,\mathrm{in}}), \qquad C = m\,c_p` },
      { step: "A saturated pure vapor condensed to {@saturation|saturated liquid}, or a saturated liquid boiled, at "
        + "constant pressure: the temperature is the saturation temperature throughout.",
        eq: String.raw`Q = m\,\lambda` },
    ],
    where: [
      { sym: "Q", means: "Duty: heat transferred from the hot stream to the cold stream; positive: heat added to the cold stream, removed from the hot one.", unit: "kW" },
      { sym: "H_{h,\\mathrm{in}}", means: "Enthalpy flow of the hot stream at its inlet.", unit: "kW" },
      { sym: "H_{h,\\mathrm{out}}", means: "Enthalpy flow of the hot stream at its outlet.", unit: "kW" },
      { sym: "H_{c,\\mathrm{in}}", means: "Enthalpy flow of the cold stream at its inlet.", unit: "kW" },
      { sym: "H_{c,\\mathrm{out}}", means: "Enthalpy flow of the cold stream at its outlet.", unit: "kW" },
      { sym: "C_h", means: "Heat capacity rate of the hot stream.", unit: "kW/K" },
      { sym: "C_c", means: "Heat capacity rate of the cold stream.", unit: "kW/K" },
      { sym: "C", means: "Heat capacity rate of a stream: mass flow times specific heat capacity.", unit: "kW/K" },
      { sym: "T_{h,\\mathrm{in}}", means: "Inlet temperature of the hot stream.", unit: "K" },
      { sym: "T_{h,\\mathrm{out}}", means: "Outlet temperature of the hot stream.", unit: "K" },
      { sym: "T_{c,\\mathrm{in}}", means: "Inlet temperature of the cold stream.", unit: "K" },
      { sym: "T_{c,\\mathrm{out}}", means: "Outlet temperature of the cold stream.", unit: "K" },
      { sym: "m", means: "Mass flow of a stream.", unit: "kg/s" },
      { sym: "c_p", means: "Specific heat capacity of a stream at constant pressure.", unit: "kJ/(kg K)" },
      { sym: "\\lambda", means: "Latent heat of vaporization at the pressure of the stream.", unit: "kJ/kg" },
    ],
    note: "The second law adds one condition: at every point of the wall the hot fluid is hotter than the "
      + "cold fluid.  The balances alone admit outlet temperatures that violate it; the rate equation "
      + "does not.",
  },
  {
    n: 2,
    title: "Local rate equation",
    body: "Consider an element of wall of area \\(dA\\), with the hot fluid at the bulk temperature "
      + "\\(T_h\\) on one face and the cold fluid at \\(T_c\\) on the other.  The heat that crosses the "
      + "element per unit time is proportional to the area and to the temperature difference between the "
      + "two fluids there.  The relation defines the overall heat-transfer coefficient \\(U\\).  It is "
      + "local: \\(T_h\\), \\(T_c\\) and, in general, \\(U\\) change from one element to the next.  The "
      + "{@driving-force|driving force} is the difference between the bulk temperatures of the two fluids at the same "
      + "element of wall, not between an inlet and an outlet of one stream.  The figure shows the "
      + "element and the temperature across it: the temperature falls through the film of the hot fluid, "
      + "through the deposits and the wall, and through the film of the cold fluid.",
    formula: String.raw`dQ = U\,(T_h - T_c)\,dA`,
    where: [
      { sym: "dQ", means: "Heat crossing the element of wall per unit time.", unit: "W" },
      { sym: "U", means: "Overall heat-transfer coefficient, referred to the area dA.", unit: "W/(m2 K)" },
      { sym: "T_h", means: "Bulk temperature of the hot fluid at the element.", unit: "K" },
      { sym: "T_c", means: "Bulk temperature of the cold fluid at the element.", unit: "K" },
      { sym: "dA", means: "Area of the element of wall.", unit: "m2" },
    ],
    note: "The area of a plane wall is the same on both faces.  A tube has a larger outer than inner "
      + "surface, and \\(U\\) is quoted with the surface it refers to; the product of \\(U\\) and that "
      + "area is the same for either choice.",
  },
  {
    n: 3,
    title: "Overall coefficient: resistances in series",
    defines: [
      { id: "overall-heat-transfer-coefficient", name: "Overall heat-transfer coefficient",
        terms: ["overall heat-transfer coefficient", "overall heat-transfer coefficients"] },
    ],
    body: "The same heat {@flux|flux} crosses each layer between the two fluids, and each layer takes a share of "
      + "the temperature difference in proportion to its resistance.  A fluid film transfers heat by "
      + "convection with a {@film-coefficient|film coefficient} \\(h\\); its resistance is \\(1/h\\).  A plane wall of "
      + "thickness \\(\\delta\\) and thermal conductivity \\(k\\) has the conduction resistance "
      + "\\(\\delta/k\\).  A deposit that builds up in service on a face of the wall adds a fouling "
      + "resistance \\(R_f\\), a design allowance taken from experience with the service.  The "
      + "resistances add, and the overall heat-transfer coefficient \\(U\\) is the reciprocal of the sum of the resistances.  It follows that, for a plane wall or with every resistance referred to one surface, \\(U\\) is lower "
      + "than the lowest film coefficient, and that the largest resistance controls: raising the film "
      + "coefficient of the other side changes \\(U\\) little.  The film coefficients of gases are one to "
      + "two {@order-of-magnitude|orders of magnitude} below those of liquids in turbulent flow, and those of condensing steam "
      + "and of boiling water are the highest; a gas film therefore controls wherever one is present, and "
      + "extended surface (fins) is placed on that side.  For a tube the heat crosses a surface that "
      + "grows from the inner radius \\(r_i\\) to the outer radius \\(r_o\\); with \\(U\\) referred to "
      + "the outer surface, the inner-side terms are multiplied by \\(r_o/r_i\\) and the wall term takes "
      + "its logarithmic form.  A film coefficient comes from a correlation of the flow on that side of "
      + "the wall, with the geometry and the properties of the fluid.",
    formula: String.raw`\frac{1}{U} = \frac{1}{h_h} + R_{f,h} + \frac{\delta}{k} + R_{f,c} + \frac{1}{h_c}`,
    derivation: [
      { step: "Tube wall, coefficient referred to the outer surface; subscripts i and o are the fluids "
        + "inside and outside the tube.",
        eq: String.raw`\frac{1}{U_o} = \frac{1}{h_o} + R_{f,o} + \frac{r_o \ln(r_o/r_i)}{k} + \frac{r_o}{r_i}\left(R_{f,i} + \frac{1}{h_i}\right)` },
      { step: "Either surface may be the reference; the conductance of a length of tube is the same.",
        eq: String.raw`U_o\,A_o = U_i\,A_i, \qquad \frac{A_o}{A_i} = \frac{r_o}{r_i}` },
      { step: "The flux through the film of the hot fluid gives the temperature of the wall on that "
        + "face; each layer takes the fraction of the temperature difference that its resistance is "
        + "of the sum.",
        eq: String.raw`q = U\,(T_h - T_c) = h_h\,(T_h - T_{w,h}), \qquad \frac{T_h - T_{w,h}}{T_h - T_c} = \frac{U}{h_h}` },
    ],
    where: [
      { sym: "h_h", means: "Film coefficient of the hot fluid.", unit: "W/(m2 K)" },
      { sym: "h_c", means: "Film coefficient of the cold fluid.", unit: "W/(m2 K)" },
      { sym: "R_{f,h}", means: "Fouling resistance on the hot face of the wall.", unit: "m2 K/W" },
      { sym: "R_{f,c}", means: "Fouling resistance on the cold face of the wall.", unit: "m2 K/W" },
      { sym: "\\delta", means: "Thickness of a plane wall.", unit: "m" },
      { sym: "k", means: "Thermal conductivity of the wall.", unit: "W/(m K)" },
      { sym: "U_o", means: "Overall coefficient referred to the outer surface of the tube.", unit: "W/(m2 K)" },
      { sym: "U_i", means: "Overall coefficient referred to the inner surface of the tube.", unit: "W/(m2 K)" },
      { sym: "h_o", means: "Film coefficient of the fluid outside the tube.", unit: "W/(m2 K)" },
      { sym: "h_i", means: "Film coefficient of the fluid inside the tube.", unit: "W/(m2 K)" },
      { sym: "R_{f,o}", means: "Fouling resistance on the outer surface of the tube.", unit: "m2 K/W" },
      { sym: "R_{f,i}", means: "Fouling resistance on the inner surface of the tube.", unit: "m2 K/W" },
      { sym: "r_o", means: "Outer radius of the tube.", unit: "m" },
      { sym: "r_i", means: "Inner radius of the tube.", unit: "m" },
      { sym: "A_o", means: "Outer surface of the tubes.", unit: "m2" },
      { sym: "A_i", means: "Inner surface of the tubes.", unit: "m2" },
      { sym: "q", means: "Heat flux at the element of wall.", unit: "W/m2" },
      { sym: "T_{w,h}", means: "Temperature of the hot face of the wall (or of the deposit on it).", unit: "K" },
    ],
    note: "A clean exchanger transfers more than its design duty; the fouling allowance is the margin "
      + "that lets it meet the duty at the end of a run between cleanings.  The wall temperature matters "
      + "in its own right: it sets the viscosity of the fluid at the wall, and whether a product "
      + "degrades, freezes or deposits there.",
  },
  {
    n: 4,
    title: "Temperature profiles along the exchanger",
    body: "The heat that crosses an element lowers the temperature of the hot stream and raises that of "
      + "the cold stream, each in inverse proportion to its heat capacity rate.  Combining the two "
      + "balances on the element with the rate equation gives the change of the local temperature "
      + "difference \\(\\Delta T\\) with the area \\(A\\) measured from the hot inlet.  In co-current "
      + "flow both streams enter at the same end, the two temperatures approach one another, and "
      + "\\(\\Delta T\\) falls along the exchanger; the cold outlet cannot exceed the hot outlet.  In "
      + "counter-current flow the streams enter at opposite ends, and \\(\\Delta T\\) falls, stays "
      + "constant or rises along the exchanger according to which stream has the larger heat capacity "
      + "rate; the cold outlet may exceed the hot outlet, and for the same duty and coefficient the "
      + "area is the smallest of any arrangement.  With constant \\(U\\) and constant heat capacity "
      + "rates \\(\\Delta T\\) is an exponential function of the area.  A stream that condenses or "
      + "boils as a pure fluid stays at its saturation temperature, its term \\(1/C\\) vanishes, and "
      + "the direction of flow is immaterial.  The smaller of the two terminal differences is the "
      + "approach; the area grows without limit as the approach tends to zero.",
    formula: String.raw`\frac{d\,\Delta T}{dA} = -U\,\Delta T\left(\frac{1}{C_h} \pm \frac{1}{C_c}\right), \qquad \Delta T = T_h - T_c`,
    derivation: [
      { step: "Balance of the hot stream on the element.",
        eq: String.raw`C_h\,dT_h = -dQ` },
      { step: "Balance of the cold stream on the element: the upper sign for co-current flow, the "
        + "lower for counter-current flow, in which the cold stream moves toward smaller A.",
        eq: String.raw`C_c\,dT_c = \pm\,dQ` },
      { step: "With constant U and heat capacity rates, from the hot inlet, where the difference is "
        + "\\(\\Delta T_1\\).",
        eq: String.raw`\Delta T(A) = \Delta T_1 \exp\!\left[-U A\left(\frac{1}{C_h} \pm \frac{1}{C_c}\right)\right]` },
    ],
    where: [
      { sym: "\\Delta T", means: "Local temperature difference between the hot and the cold fluid.", unit: "K" },
      { sym: "A", means: "Heat-transfer area, measured from the end at which the hot stream enters.", unit: "m2" },
      { sym: "dT_h", means: "Change of the hot-stream temperature across the element.", unit: "K" },
      { sym: "dT_c", means: "Change of the cold-stream temperature across the element.", unit: "K" },
      { sym: "\\Delta T_1", means: "Temperature difference at the end at which the hot stream enters.", unit: "K" },
    ],
  },
  {
    n: 5,
    title: "Integrated forms: log-mean difference and effectiveness",
    body: "Integrating the rate equation over the whole area, with constant \\(U\\) and constant heat "
      + "capacity rates, gives the duty as the product of \\(U\\), the area and a mean temperature "
      + "difference.  For co-current and for counter-current flow that mean is the logarithmic mean of "
      + "the two terminal differences.  The relation serves design: both outlet temperatures are known "
      + "from the balances, and the area follows.  For an arrangement that is neither co-current nor "
      + "counter-current, such as a shell with two tube passes, the {@log-mean-difference|log-mean difference} of "
      + "counter-current flow is multiplied by a correction factor \\(F\\) below one.  When the area "
      + "is given and the outlets are unknown (rating), the same integral is written without the "
      + "outlet temperatures: the effectiveness, the duty as a fraction of the duty of an exchanger of "
      + "infinite area, is a function of the {@number-of-transfer-units|number of transfer units} and of the ratio of the heat "
      + "capacity rates.  The two forms contain the same three relations and give the same answer.  "
      + "Where \\(U\\) or a heat capacity varies strongly along the exchanger, as when a stream "
      + "changes phase over part of the area, neither form applies to the whole: the exchanger is "
      + "divided into zones, or the rate equation is integrated numerically.",
    formula: String.raw`Q = U\,A\,F\,\Delta T_\mathrm{lm}, \qquad \Delta T_\mathrm{lm} = \frac{\Delta T_1 - \Delta T_2}{\ln(\Delta T_1/\Delta T_2)}`,
    derivation: [
      { step: "The effectiveness and its two groups; the smaller heat capacity rate is that of the "
        + "stream whose temperature changes more.",
        eq: String.raw`\varepsilon = \frac{Q}{C_\mathrm{min}\,(T_{h,\mathrm{in}} - T_{c,\mathrm{in}})}, \qquad \mathrm{NTU} = \frac{U A}{C_\mathrm{min}}, \qquad C_r = \frac{C_\mathrm{min}}{C_\mathrm{max}}` },
      { step: "One stream condensing or boiling as a pure fluid: its heat capacity rate is infinite, "
        + "the ratio is zero, and every flow arrangement gives the same effectiveness.",
        eq: String.raw`C_r = 0: \qquad \varepsilon = 1 - \exp(-\mathrm{NTU})` },
    ],
    where: [
      { sym: "F", means: "Correction factor of the flow arrangement; 1 for counter-current and co-current flow and whenever one stream is at constant temperature.", unit: "-" },
      { sym: "\\Delta T_\\mathrm{lm}", means: "Logarithmic mean of the two terminal temperature differences.", unit: "K" },
      { sym: "\\Delta T_2", means: "Temperature difference at the end at which the hot stream leaves.", unit: "K" },
      { sym: "\\varepsilon", means: "Effectiveness: duty over the duty of an exchanger of infinite area in counter-current flow.", unit: "-" },
      { sym: "C_\\mathrm{min}", means: "The smaller of the two heat capacity rates.", unit: "kW/K" },
      { sym: "C_\\mathrm{max}", means: "The larger of the two heat capacity rates.", unit: "kW/K" },
      { sym: "\\mathrm{NTU}", means: "Number of transfer units.", unit: "-" },
      { sym: "C_r", means: "Ratio of the heat capacity rates.", unit: "-" },
    ],
    leadsTo: {
      tool: "entu",
      toolLabel: "Heat exchanger rating (ε-NTU)",
      stepTitle: "Heat capacity rates",
      body: "The chapter Rating derives the effectiveness relations of co-current flow, counter-current "
        + "flow and one shell pass with an even number of tube passes, obtains the outlet temperatures "
        + "from them, and shows the log-mean difference and its correction factor on the same run.",
    },
  },
  {
    n: 6,
    title: "Industrial variants and the ones this family treats",
    body: "The balance of each stream and the local rate equation hold for all heat-transfer equipment "
      + "in which two fluids are separated by a wall; the variants differ in what happens to each "
      + "stream, in the form of the wall, and in the terms that dominate \\(U\\).  The table lists "
      + "them.  In a condenser or a reboiler one stream is at or near constant temperature and its "
      + "film coefficient depends on the temperature difference itself, so \\(U\\) is not known before "
      + "the wall temperature is.  In a plate exchanger the wall is plane and thin and the flow is "
      + "close to counter-current.  In an air-cooled exchanger the air film controls and the tubes "
      + "carry fins.  In a jacketed or coiled vessel the contents are mixed and at one temperature in "
      + "space; in a batch that temperature changes with time, and the balance of the contents is "
      + "unsteady.  In a fired heater the heat reaches the tubes of the radiant section by radiation "
      + "from the flame and the hot gas: the balance of the process stream is unchanged, and the rate "
      + "is proportional to the difference of the fourth powers of the absolute temperatures, not to "
      + "\\(U\\) times a temperature difference.  The last column of the table says where the "
      + "engine and the chapters of this family treat each variant.",
  },
  {
    n: 7,
    title: "Example: a shell-and-tube exchanger",
    body: "Hot water on the shell side of a shell-and-tube exchanger is cooled by cold water in the "
      + "tubes, in one shell pass and two tube passes.  The engine case declares the two inlet streams "
      + "and the geometry of the bundle, and no coefficient: the engine evaluates the film coefficient "
      + "of each side from a correlation, adds the three resistances of a clean tube wall, and rates "
      + "the exchanger.  The first table closes the energy balance of each stream on the enthalpy "
      + "flows of the four streams of the run.  The second builds \\(U\\) from the resistances the "
      + "engine reports and shows the share of each.  The third compares the duty with the product of "
      + "\\(U\\), the area and the log-mean difference of counter-current flow; their ratio is the "
      + "correction factor of the two tube passes.",
  },
];

export const TWO_STREAMS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "constant-u-and-c",
    title: "Constant coefficient and heat capacity rates",
    body: "The exponential profile, the log-mean difference and the effectiveness relations take U and "
      + "both heat capacity rates as constant over the area.  The balance of each stream on its "
      + "enthalpy flows carries no such condition, which is why the example closes it on the enthalpy "
      + "flows of the run and shows the product of a heat capacity rate and a temperature change "
      + "beside it.",
  },
  {
    id: "no-loss",
    title: "No loss to the surroundings",
    body: "The duty is written once for both streams.  An exchanger that loses heat through its "
      + "shell, or a vessel with an uninsulated jacket, has a third term in the balance of the outer "
      + "stream.",
  },
  {
    id: "engine-units",
    title: "Engine units",
    body: "The engine's two-stream exchanger prices each stream by a heat capacity rate and rates a "
      + "shell-and-tube bundle from its geometry; its condenser and boiler solve a condensing or "
      + "boiling film with the wall temperature; its heater takes a duty.  Choupo has no plate "
      + "exchanger, no air-cooled exchanger and no fired heater among its units, and it takes the "
      + "jacket of a stirred vessel in the balance of the contents, as a declared duty or as a declared "
      + "product \\(UA\\) with the temperature of the coolant, and computes no film coefficient for it.",
  },
  {
    id: "variants-table",
    title: "The table of variants",
    body: "The division of the equipment into the rows of the table, and the remark on each row, are "
      + "the page's.  No handbook page was read for it, and the list below records for each source "
      + "what was verified.",
  },
  {
    id: "film-coefficients",
    title: "Film coefficients",
    body: "The chapter takes each film coefficient as given.  The correlations that give it from the "
      + "flow, the geometry and the properties are those the engine names in its run: Gnielinski for "
      + "the tube side and the Kern method for the shell side in the example.  The ranking of gases, "
      + "liquids and phase change by film coefficient is stated without numbers; the chapter Film "
      + "coefficients gives them.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

/** The data of the four problems; each solution is computed from these numbers
 *  by heatBetweenTwoStreamsFacts.ts. */
export const TWO_STREAMS_PROBLEM = {
  /** problem 1: plane wall of a plate exchanger.  Film coefficients, W/(m2 K); plate thickness, m;
   *  conductivity, W/(m K); fouling on each face, m2 K/W; local bulk temperatures, degC */
  p1: { hHot: 4000, hCold: 800, delta: 0.0006, k: 16, Rf: 0.0001, Th: 80, Tc: 30 },
  /** problem 2: tube wall.  Outer and inner diameters, m; conductivity, W/(m K); film coefficients, W/(m2 K) */
  p2: { dO: 0.0254, dI: 0.0212, k: 45, hI: 60, hO: 6000 },
  /** problem 3: oil cooled by water.  Flows, kg/s; heat capacities, kJ/(kg K); temperatures, degC; U, W/(m2 K) */
  p3: { mOil: 2.0, cpOil: 2.1, ThIn: 150, ThOut: 70, mWater: 3.0, cpWater: 4.18, TcIn: 25, U: 350 },
  /** problem 4: steam condensing against water.  Saturation temperature, degC; latent heat, kJ/kg;
   *  water flow, kg/s; heat capacity, kJ/(kg K); water temperatures, degC; U, W/(m2 K) */
  p4: { Tsat: 120, lambda: 2202, mWater: 5.0, cpWater: 4.18, TcIn: 20, TcOut: 80, U: 2000 },
} as const;

export interface TwoStreamsProblem { n: number; title: string; statement: string }

const P = TWO_STREAMS_PROBLEM;
export const TWO_STREAMS_PROBLEMS: readonly TwoStreamsProblem[] = [
  {
    n: 1, title: "Plane wall with fouling",
    statement: `In a plate exchanger hot water with a film coefficient of ${P.p1.hHot} W/(m² K) heats a `
      + `viscous organic liquid with a film coefficient of ${P.p1.hCold} W/(m² K).  The plates are of `
      + `stainless steel, ${P.p1.delta * 1000} mm thick, with a thermal conductivity of ${P.p1.k} W/(m K).  `
      + `A fouling resistance of ${P.p1.Rf} m² K/W is allowed on each face.  Calculate the overall `
      + "coefficient clean and fouled, the share of each resistance in the fouled sum, and, at a point "
      + `where the water is at ${P.p1.Th} °C and the organic liquid at ${P.p1.Tc} °C, the heat flux and `
      + "the temperature of the deposit surface on the hot side.",
  },
  {
    n: 2, title: "Tube wall: which film controls",
    statement: `Air flows inside steel tubes of ${P.p2.dO * 1000} mm outer and ${P.p2.dI * 1000} mm inner `
      + `diameter (thermal conductivity ${P.p2.k} W/(m K)) with a film coefficient of ${P.p2.hI} W/(m² K).  `
      + `Steam condenses on the outside with a film coefficient of ${P.p2.hO} W/(m² K).  The surfaces are `
      + "clean.  Calculate the overall coefficient referred to the outer surface and that referred to the "
      + "inner surface.  Calculate the outer-surface coefficient again with the steam-side coefficient "
      + "doubled, and with the air-side coefficient doubled.",
  },
  {
    n: 3, title: "Balances and area of an oil cooler",
    statement: `${P.p3.mOil} kg/s of oil with a specific heat capacity of ${P.p3.cpOil} kJ/(kg K) is cooled `
      + `from ${P.p3.ThIn} °C to ${P.p3.ThOut} °C by ${P.p3.mWater} kg/s of water (${P.p3.cpWater} kJ/(kg K)) `
      + `that enters at ${P.p3.TcIn} °C.  The overall coefficient is ${P.p3.U} W/(m² K).  Calculate the `
      + "duty, the outlet temperature of the water, and the area in counter-current flow and in "
      + "co-current flow.",
  },
  {
    n: 4, title: "Condensing steam",
    statement: `Saturated steam at ${P.p4.Tsat} °C (latent heat ${P.p4.lambda} kJ/kg) condenses in the shell `
      + `of an exchanger and leaves as saturated liquid.  It heats ${P.p4.mWater} kg/s of water `
      + `(${P.p4.cpWater} kJ/(kg K)) from ${P.p4.TcIn} °C to ${P.p4.TcOut} °C.  The overall coefficient is `
      + `${P.p4.U} W/(m² K).  Calculate the duty, the steam condensed, the area, the ratio of the heat `
      + "capacity rates, the number of transfer units and the effectiveness, and verify the relation "
      + "between the last two.",
  },
];
