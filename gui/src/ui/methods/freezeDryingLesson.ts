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
  freezeDryingLesson -- the text of the chapter `freeze-drying` (BACKLOG
  C1034).  It exists because of one wrong idea, common among students: that the
  vacuum pump keeps the vacuum by removing the water.  The condenser removes the
  water as ice; the pump removes the gas that stays a gas.  The text quotes no
  number of a run: the examples take theirs from freezeDryingFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const FD_TITLE = "Freeze drying: where the vapor goes";

export const FD_OPENING = "Freeze drying removes the water of a frozen product as vapor, at a pressure so low that the ice "
  + "passes to vapor without melting.  A vacuum pump is part of the machine, and it is natural to think that it takes the "
  + "vapor away.  The vapor goes elsewhere: it turns back into ice on the cold coils of a condenser, and the pump removes only the gas "
  + "that the coils cannot freeze, air and nitrogen.  Three quantities show why: the vapor pressures of ice at two temperatures, "
  + "the volume of a kilogram of vapor at the pressure of the chamber, and the largest flow that the duct to the "
  + "condenser can pass, set by the speed of sound.";

export const FD_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Pressures from the product to the pump",
    body: "The passage of a solid directly to vapor is called sublimation.  The product, often a solution in small glass "
      + "bottles called vials, is frozen and stands on the shelves of a closed chamber.  The shelves are heated from inside and "
      + "supply the heat of sublimation.  A short, wide duct with a valve joins the chamber to the condenser, a vessel with coils colder than the "
      + "product, on which the vapor turns back into ice.  The vacuum pump draws from the far end of the condenser.  At the start the vessels are "
      + "full of air, and the pump brings them down to the working pressure.  While the product dries, the pump removes the "
      + "{@non-condensable-gas|non-condensable gas}, the gas that stays a gas at the coils: air that leaks in and nitrogen "
      + "that is let in on purpose.  The water stops at the coils.  It leaves the machine later, when "
      + "the coils are warmed and their ice melts.  Along the way the pressure falls step by step, from the ice in the product to the "
      + "ice on the coils.",
    formula: String.raw`p_\mathrm{ice}(T_\mathrm{f}) \;>\; P_\mathrm{ch} \;>\; P_\mathrm{c} \;>\; p_\mathrm{ice}(T_\mathrm{c})`,
    where: [
      { sym: "p_\\mathrm{ice}", means: "Pressure of the vapor in equilibrium with ice, fixed by the temperature of the ice.", unit: "Pa" },
      { sym: "T_\\mathrm{f}", means: "Temperature of the ice in the product.", unit: "K" },
      { sym: "P_\\mathrm{ch}", means: "Pressure of the chamber.", unit: "Pa" },
      { sym: "P_\\mathrm{c}", means: "Pressure of the condenser.", unit: "Pa" },
      { sym: "T_\\mathrm{c}", means: "Temperature of the ice on the coils.", unit: "K" },
    ],
  },
  {
    n: 2,
    title: "Vapor pressure of ice at two temperatures",
    defines: [{ id: "sublimation-front-pressure", name: "Pressure at the sublimation front", terms: ["sublimation front"] }],
    body: "The {@vapour-pressure|vapor pressure} of ice is the pressure of water vapor at which ice neither grows nor shrinks.  It depends on the "
      + "temperature of the ice alone, and it falls steeply as the ice gets colder.  Below the {@triple-point|triple point} "
      + "liquid water is unstable, so ice and vapor are the two phases to consider.  The sublimation front is the surface inside the product where "
      + "ice is turning into vapor; the pressure of the vapor there is the vapor pressure of ice at the temperature of the front.  "
      + "Ice sublimes when the vapor around it is below its vapor pressure, and it grows when the vapor is above.  The vapor of the chamber lies between "
      + "the two values: below that of the warm ice in the product, which shrinks, and above that of the cold ice "
      + "on the coils, which grows.  The {@driving-force|driving force} of the drying is therefore the difference between two "
      + "ices at two temperatures.  The shelves keep one warm, the refrigeration keeps the other cold, and the "
      + "pump enters neither.",
    formula: String.raw`p_\mathrm{ice}(T) = P_\mathrm{t}\,\exp\!\left[-\frac{\Delta H_\mathrm{sub}}{R}\left(\frac{1}{T} - \frac{1}{T_\mathrm{t}}\right)\right]`,
    where: [
      { sym: "p_\\mathrm{ice}", means: "Vapor pressure of ice.", unit: "Pa" },
      { sym: "T", means: "Temperature of the ice.", unit: "K" },
      { sym: "P_\\mathrm{t}", means: "Pressure of the triple point of water.", unit: "Pa" },
      { sym: "T_\\mathrm{t}", means: "Temperature of the triple point of water.", unit: "K" },
      { sym: "\\Delta H_\\mathrm{sub}", means: "Molar heat of sublimation.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
    ],
  },
  {
    n: 3,
    title: "Volume of a kilogram of vapor",
    body: "At the pressure of the chamber vapor is so thin that one kilogram fills a building; as ice it "
      + "fills little more than a liter.  A pump moves volume.  Each turn takes in the same number of liters whatever their "
      + "pressure, so at low pressure it takes very little mass.  A pump that carried the water away would have to "
      + "swallow the whole volume of the vapor.  The coils remove the same kilogram by making it a solid.  What is left "
      + "for the pump is the non-condensable gas, together with the little vapor that the ice on the coils still gives off.  The pump therefore makes the "
      + "vacuum at the start and keeps the air out of it; from then on the coils hold the pressure of the water "
      + "down.  If the coils warmed up, the pressure would rise at once, with the pump running.",
    formula: String.raw`v = \frac{R\,T}{M\,P} \qquad V_\mathrm{pump} = \frac{w_\mathrm{g}\,R\,T_\mathrm{c}}{M_\mathrm{g}\,\left[P_\mathrm{c} - p_\mathrm{ice}(T_\mathrm{c})\right]}`,
    where: [
      { sym: "v", means: "Volume of one kilogram of vapor, as a perfect gas.", unit: "m3/kg" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the vapor.", unit: "K" },
      { sym: "M", means: "Molar mass of water.", unit: "kg/mol" },
      { sym: "P", means: "Pressure of the vapor.", unit: "Pa" },
      { sym: "V_\\mathrm{pump}", means: "Volume the pump takes in per kilogram of water dried.", unit: "m3/kg" },
      { sym: "w_\\mathrm{g}", means: "Non-condensable gas per kilogram of water dried.", unit: "kg/kg" },
      { sym: "T_\\mathrm{c}", means: "Temperature of the ice on the coils, taken as that of the gas that leaves them.", unit: "K" },
      { sym: "M_\\mathrm{g}", means: "Molar mass of the gas.", unit: "kg/mol" },
      { sym: "P_\\mathrm{c}", means: "Pressure of the condenser.", unit: "Pa" },
      { sym: "p_\\mathrm{ice}", means: "Vapor pressure of ice.", unit: "Pa" },
    ],
    note: "The gas warms on its way to the pump, which raises both volumes in the same proportion.",
  },
  {
    n: 4,
    title: "Largest flow through the duct",
    body: "The vapor crosses the duct because the pressure falls from the chamber to the condenser.  With the pressure of the chamber held, a "
      + "lower pressure in the condenser gives a faster flow, until the vapor reaches the speed of sound at the narrowest "
      + "section.  A change of pressure travels at the speed of sound, so from then on a lower pressure downstream is no longer "
      + "felt upstream: the flow is choked.  The largest flow is proportional to the pressure of the "
      + "chamber and to the open section of the duct, and the condenser has left the equation.  Colder coils "
      + "then lower the pressure of the condenser and leave the drying rate where it was.  What helps is a larger duct or a "
      + "higher chamber pressure.  When the product gives off more vapor than the duct passes, the pressure of the "
      + "chamber rises until the two are equal, and its control is lost.",
    formula: String.raw`\dot m_\mathrm{max} = C(k)\,A\,P_\mathrm{ch}\sqrt{\frac{M}{R\,T}} \qquad \text{when}\quad \frac{P_\mathrm{c}}{P_\mathrm{ch}} \le r^{*}(k)`,
    where: [
      { sym: "\\dot m_\\mathrm{max}", means: "Largest mass flow of vapor.", unit: "kg/s" },
      { sym: "C", means: "Number that depends on k alone, given in the chapter on the Laval nozzle.", unit: "-" },
      { sym: "k", means: "Ratio of the heat capacities of the vapor at constant pressure and at constant volume.", unit: "-" },
      { sym: "A", means: "Open section of the duct.", unit: "m2" },
      { sym: "P_\\mathrm{ch}", means: "Pressure of the chamber.", unit: "Pa" },
      { sym: "M", means: "Molar mass of water.", unit: "kg/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the vapor in the chamber.", unit: "K" },
      { sym: "P_\\mathrm{c}", means: "Pressure of the condenser.", unit: "Pa" },
      { sym: "r^{*}", means: "Critical pressure ratio, a function of k; about one half.", unit: "-" },
    ],
    leadsTo: {
      tool: "laval-nozzle",
      toolLabel: "Laval nozzle and steam ejector",
      stepTitle: "Isentropic flow and the choked throat",
      body: "The number \\(C(k)\\) and the critical pressure ratio are derived there from the balances of mass and energy.",
    },
  },
  {
    n: 5,
    title: "Drying area served by a duct",
    body: "The drying area is the area of the shelves covered with product.  Multiplied by the sublimation rate, the water "
      + "that sublimes per unit area and time, it gives the flow that the duct has to pass.  The duct therefore sets "
      + "the largest area that can dry at a given chamber pressure.  The diameter enters squared and the pressure "
      + "to the first power: half the chamber pressure asks for a duct with twice the section.  The most demanding moment is the beginning of the "
      + "drying, when the ice is close to the surface and sublimes fastest.",
    formula: String.raw`A_\mathrm{dry} = \frac{\dot m_\mathrm{max}}{j} \;\propto\; \frac{D^{2}\,P_\mathrm{ch}}{j}`,
    where: [
      { sym: "A_\\mathrm{dry}", means: "Largest drying area served by the duct.", unit: "m2" },
      { sym: "\\dot m_\\mathrm{max}", means: "Largest mass flow of vapor through the duct.", unit: "kg/s" },
      { sym: "j", means: "Sublimation rate per unit of drying area.", unit: "kg/(m2 s)" },
      { sym: "D", means: "Diameter of the duct.", unit: "m" },
      { sym: "P_\\mathrm{ch}", means: "Pressure of the chamber.", unit: "Pa" },
    ],
  },
  {
    n: 6,
    title: "Partial pressure of air at the ice and in the duct",
    body: "Air and nitrogen travel to the coils with the vapor.  There the vapor becomes ice and the gas stays, gathers against "
      + "the ice and can leave only toward the pump.  The total pressure is nearly the same everywhere in the condenser, so "
      + "where the {@partial-pressure|partial pressure} of the gas rises, that of the vapor falls.  The vapor has to diffuse through a layer of gas "
      + "that stands still before it reaches the ice.  It is the {@air-blanketing|air blanketing} of the condenser of a steam power plant, at a "
      + "far lower pressure.  With pure vapor this layer vanishes, which is why the first traces of gas "
      + "cost the most.  In the duct the gas acts differently.  It takes a share of a flow that the speed of sound already limits: the "
      + "total mass flow rises slightly, because the mixture is heavier, and the flow of water falls.",
    formula: String.raw`N_\mathrm{w} = \frac{D_\mathrm{w}\,P_\mathrm{c}}{R\,T\,\delta}\,\ln\frac{p_\mathrm{g,i}}{p_\mathrm{g,b}} \qquad p_\mathrm{g,i} = P_\mathrm{c} - p_\mathrm{ice}(T_\mathrm{c})`,
    where: [
      { sym: "N_\\mathrm{w}", means: "Moles of vapor that reach the ice per unit area and time.", unit: "mol/(m2 s)" },
      { sym: "D_\\mathrm{w}", means: "Diffusivity of water vapor in the gas.", unit: "m2/s" },
      { sym: "P_\\mathrm{c}", means: "Pressure of the condenser, the same across the layer.", unit: "Pa" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the layer.", unit: "K" },
      { sym: "\\delta", means: "Thickness of the layer.", unit: "m" },
      { sym: "p_\\mathrm{g,i}", means: "Partial pressure of the gas at the ice.", unit: "Pa" },
      { sym: "p_\\mathrm{g,b}", means: "Partial pressure of the gas outside the layer.", unit: "Pa" },
      { sym: "p_\\mathrm{ice}", means: "Vapor pressure of ice.", unit: "Pa" },
      { sym: "T_\\mathrm{c}", means: "Temperature of the ice on the coils.", unit: "K" },
      { sym: "p_\\mathrm{g}", means: "Partial pressure of the gas at a point of the layer.", unit: "Pa" },
      { sym: "x", means: "Distance from the ice.", unit: "m" },
    ],
    derivation: [
      { step: "The gas stands still: its diffusion away from the ice balances the gas carried toward it by the vapor.",
        eq: String.raw`\frac{D_\mathrm{w}}{R\,T}\,\frac{\mathrm{d}p_\mathrm{g}}{\mathrm{d}x} = -\,N_\mathrm{w}\,\frac{p_\mathrm{g}}{P_\mathrm{c}}` },
      { step: "Separate the variables and integrate over the layer, from the ice (\\(x = 0\\)) to its outer edge (\\(x = \\delta\\)).",
        eq: String.raw`\ln\frac{p_\mathrm{g,i}}{p_\mathrm{g,b}} = \frac{N_\mathrm{w}\,R\,T\,\delta}{D_\mathrm{w}\,P_\mathrm{c}}` },
    ],
    leadsTo: {
      tool: "one-flux-many-units",
      toolLabel: "One flux, many units",
      stepTitle: "Diffusion through a stagnant component",
      body: "The same logarithm for the absorption of a gas, written with mole fractions and a transfer coefficient.",
    },
  },
  {
    n: 7,
    title: "Rate of pressure rise with the valve shut",
    defines: [
      { id: "isolation-valve", name: "Isolation valve", terms: ["isolation valve"] },
      { id: "pressure-rise-test", name: "Pressure rise test", terms: ["pressure rise test"] },
    ],
    body: "The isolation valve stands in the duct between the chamber and the condenser and is open while the product dries.  Shut, it "
      + "separates the two vessels: the dry product is unloaded while the coils are still cold, and the ice on the coils is melted and drained "
      + "without moisture reaching the chamber.  The pressure rise test uses the same valve during the drying.  It is shut for a few seconds "
      + "and the pressure of the chamber is recorded.  While ice is left in the product, vapor keeps coming "
      + "and has nowhere to go: the pressure rises fast, then levels off as it approaches the vapor pressure of the ice at the {@sublimation-front-pressure|front}, "
      + "from which the temperature of that ice is found.  When the ice is gone only a leak feeds the chamber, and the pressure rises "
      + "slowly along a straight line.  One recording tells whether the drying has ended and whether the chamber is tight.",
    formula: String.raw`\frac{\mathrm{d}P_\mathrm{ch}}{\mathrm{d}t} = \frac{R\,T}{V}\,\left(\dot n_\mathrm{sub} + \dot n_\mathrm{leak}\right)`,
    where: [
      { sym: "P_\\mathrm{ch}", means: "Pressure of the chamber.", unit: "Pa" },
      { sym: "t", means: "Time since the valve was shut.", unit: "s" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the gas in the chamber.", unit: "K" },
      { sym: "V", means: "Volume of gas in the chamber.", unit: "m3" },
      { sym: "\\dot n_\\mathrm{sub}", means: "Vapor from the ice of the product; it falls to zero as the pressure reaches the vapor pressure of the ice.", unit: "mol/s" },
      { sym: "\\dot n_\\mathrm{leak}", means: "Air that leaks in; constant, since the atmosphere outside is constant.", unit: "mol/s" },
    ],
    leadsTo: { tool: "vacuum-system", toolLabel: "The vacuum system of a column", stepTitle: "How much air gets in",
      body: "The same test on a distillation column, with the size of the hole that a leak stands for." },
    note: "Moisture held by the dried solid also comes off slowly after the last ice; its flow falls with time, that of a leak stays.",
  },
  {
    n: 8,
    title: "Chamber pressure set by a nitrogen bleed",
    defines: [{ id: "inert-gas-bleed", name: "Nitrogen bleed", terms: ["nitrogen bleed", "inert gas bleed"] }],
    body: "The nitrogen bleed is a small controlled flow of nitrogen let into the chamber to hold its pressure at the set point.  "
      + "The controller opens the bleed when the pressure falls below the set point and closes it when the pressure is above.  It is a fast and simple "
      + "control: the coils and the pump run at full capacity and one small valve makes the correction.  It works in one direction.  A "
      + "chamber above its set point because the duct is choked has the bleed already closed, and the remedy is to slow the "
      + "sublimation with cooler shelves.  The bleed has its price.  Nitrogen conducts heat less well than water "
      + "vapor, so the product receives less heat from the shelf and dries more slowly, and all the nitrogen has to cross the duct, "
      + "pass the coils and be pumped.  Its share is small at the start and grows as the sublimation slows.",
    formula: String.raw`P_\mathrm{ch} = p_\mathrm{w} + p_\mathrm{g} \qquad \frac{p_\mathrm{g}}{P_\mathrm{ch}} = \frac{\dot n_\mathrm{g}}{\dot n_\mathrm{g} + \dot n_\mathrm{w}}`,
    where: [
      { sym: "P_\\mathrm{ch}", means: "Pressure of the chamber.", unit: "Pa" },
      { sym: "p_\\mathrm{w}", means: "Partial pressure of water vapor in the gas that enters the duct.", unit: "Pa" },
      { sym: "p_\\mathrm{g}", means: "Partial pressure of nitrogen and air in the gas that enters the duct.", unit: "Pa" },
      { sym: "\\dot n_\\mathrm{g}", means: "Flow of nitrogen and air.", unit: "mol/s" },
      { sym: "\\dot n_\\mathrm{w}", means: "Flow of water vapor.", unit: "mol/s" },
    ],
  },
];

export const FD_LIMITS: readonly LessonLimit[] = [
  { id: "ideal-nozzle", title: "An ideal nozzle in place of the duct",
    body: "The largest flow is that of a frictionless nozzle fed by vapor at rest.  In a long duct friction lowers it: for a duct "
      + "ten diameters long the published flow simulations give clearly less than this formula.  In a very short duct the vapor already "
      + "enters with speed, and the formula used with the pressure measured at the inlet gives too little.  The authors advise the formula as a quick upper "
      + "value for short ducts (Marchisio, Galan and Barresi 2018, introduction; Barresi and Marchisio 2018, sections 2.2.2 and 3.6)." },
  { id: "valve", title: "Resistance of the valve",
    body: "The open duct of this chapter is free of a valve disk.  A butterfly valve, a disk that turns inside the duct, stays in the stream when "
      + "open.  In a 0.7 m duct between 6 and 40 Pa it was found to pass the same choked flow as a straight duct 4 to 12 diameters long with a flat disk, "
      + "and about 6 to 40 diameters with a profiled one (Marchisio et al. 2018, section 4.2.2).  Common dryers have ducts of 1.2 to 2 diameters, so there the valve "
      + "decides the flow and the drying areas of this page are upper values." },
  { id: "ice-line", title: "Vapor pressure of ice",
    body: "The sublimation line takes one heat of sublimation at every temperature.  Example 1 sets it beside the ice law of the record of water, "
      + "that of Murphy and Koop (2005), and states the difference." },
  { id: "thin-gas", title: "Very thin gas",
    body: "At these pressures the molecules travel far between collisions.  In a wide duct the gas still flows as a "
      + "continuous fluid (Marchisio et al. 2018, introduction); around thin coils the diffusion law of the gas layer is an approximation, and serves here to show the direction and "
      + "the size of the effect." },
  { id: "pilot-gas", title: "Gas flow of a pilot dryer",
    body: "The nitrogen per kilogram of water comes from one pilot dryer (Barresi, Rasetto and Marchisio 2018, section 4.1.3 and Figure 7).  A leaking or "
      + "large dryer has another value, and the volume at the pump changes in proportion." },
  { id: "schematic", title: "Two schematic figures",
    body: "The figure of the layer of gas and that of the pressure rise show shapes.  Their pressures are those of the chapter; the thickness and the time are left without a scale." },
];
