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
  filmCoefficientLesson -- the text of the chapter `film-coefficient` (BACKLOG
  C1062): what a film coefficient is, why a gas has a poor one, what raising it
  costs, which film to work on, films made by a change of phase, how sure a
  coefficient is, and a pipe in a room.  The numbers of the cards come from
  filmCoefficientFacts.ts; the words that depend on a run (which film controls,
  which way a coefficient moves) are held by tests/filmCoefficient.test.ts.
\*---------------------------------------------------------------------------*/

import {
  BOILING, BUNDLE, CEILING, CONDENSING, FIRST, LAST, LAWS, NITROGEN, ROOM, WATERS, big, cooler, f, layerIn, power, shares, sig, withFilm,
} from "./filmCoefficientFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const FILM_TITLE = "Film coefficients";

const twice = cooler("200"), flooded = cooler("100", "6000");

export const FILM_OPENING = `Two heat exchangers are built from the same steel tubes.  In the first, water in the tubes takes heat from water around them.  Each square meter of tube passes ${big(WATERS.U, 2)} W for every kelvin between the two.  In the second, water around the tubes cools nitrogen inside them, and the same square meter passes only ${f(NITROGEN.U, 0)} W.  `
  + `Four times the water flow lifts the ${f(NITROGEN.U, 0)} to ${f(flooded.U, 0)}.  Twice the gas flow lifts it to ${f(twice.U, 0)}, but the power to push the gas grows ${f(power(twice) / power(NITROGEN), 1)} times.  Where does the heat get stuck?  Why there?  And when is it worth paying to free it?`;

export const FILM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two exchangers, one kind of tube",
    defines: [{ id: "film-coefficient", name: "Film coefficient (heat)", terms: ["film coefficient of heat transfer", "heat-transfer film coefficient"] }],
    body: "Heat that goes from one fluid to the other crosses three things in a row: the fluid next to one side of the tube wall, the wall itself, and the fluid next to the other side.\n\n"
      + "The film coefficient of heat transfer says how well a fluid passes heat to a wall: the {@flux|heat flux}, in watts through one square meter, for each kelvin between the wall and the bulk of the fluid.  A film with a surface \\(A\\) passes \\(h A\\) watts for each kelvin.  Turned over, \\(1/(h A)\\) is a resistance: the kelvins needed to drive one watt.\n\n"
      + "May the three resistances be added, although the inner surface of the tube is smaller than the outer one?  Yes, as long as each has its own surface in it.  The same heat crosses all three, one after the other, so the falls of temperature add up, and the resistances with them.\n\n"
      + "A coefficient for one square meter is another matter.  It needs one surface to which everything is referred.  Here, as in the simulator, that is the outer surface.  The sum times this surface is the reciprocal of the {@overall-heat-transfer-coefficient|overall heat-transfer coefficient}, and the inside film gets the factor \\(D_o/D_i\\).\n\n"
      + "The first figure shows the tube of the gas cooler and where the temperature falls.  Each fall is the heat times a resistance.  So the line is straight, and its slope is the heat.  Almost the whole fall is in the gas.  With more water the small last step shrinks, and little else happens.  With more gas the long step gets shorter in resistance and the line steeper: more heat crosses.\n\n"
      + "The second figure puts both exchangers on one scale.  The sum of the gas cooler is many times that of the water exchanger.  Enlarged, the short bar shows that water with water spreads the resistance: both films count, and even the wall takes its part.",
    derivation: [
      { step: "The same heat crosses the inside film, the wall and the outside film:", eq: String.raw`\dot{Q} = h_i A_i\,(T_i - T_{w,i}) = \frac{2\pi k_w L}{\ln(r_o/r_i)}\,(T_{w,i} - T_{w,o}) = h_o A_o\,(T_{w,o} - T_o)` },
      { step: "Solve each part for its fall of temperature.  In the sum the two wall temperatures cancel:", eq: String.raw`T_i - T_o = \dot{Q}\,(R_i + R_w + R_o)` },
      { step: "Compare with \\(\\dot{Q} = U A_o\\,(T_i - T_o)\\), and put in \\(A_i = 2\\pi r_i L\\) and \\(A_o = 2\\pi r_o L\\).  The length goes:", eq: String.raw`\frac{1}{U} = A_o\,(R_i + R_w + R_o) = \frac{D_o}{D_i\,h_i} + \frac{D_o \ln(D_o/D_i)}{2\,k_w} + \frac{1}{h_o}` },
    ],
    formula: String.raw`\begin{gathered}R_i = \frac{1}{h_i A_i} \qquad R_w = \frac{\ln(r_o/r_i)}{2\pi k_w L} \qquad R_o = \frac{1}{h_o A_o} \\[4pt] \frac{1}{U A_o} = R_i + R_w + R_o\end{gathered}`,
    where: [
      { sym: "R_i, R_w, R_o", means: "Resistance of the inside film, of the wall and of the outside film.", unit: "K/W" },
      { sym: "h_i, h_o", means: "Film coefficient inside the tube, and outside it.", unit: "W/(m2 K)" },
      { sym: "A_i, A_o", means: "Inner and outer surface of the tubes.", unit: "m2" },
      { sym: "r_i, r_o", means: "Inner and outer radius of the tube.", unit: "m" },
      { sym: "D_i, D_o", means: "Inner and outer diameter of the tube.", unit: "m" },
      { sym: "k_w", means: "Conductivity of the wall.", unit: "W/(m K)" },
      { sym: "L", means: "Length of all the tubes together.", unit: "m" },
      { sym: "\\pi", means: "Circumference of a circle over its diameter, 3.1416." },
      { sym: "U", means: "Overall coefficient, for one square meter of the outer surface.", unit: "W/(m2 K)" },
      { sym: "\\dot{Q}", means: "Heat that crosses the tubes.", unit: "W" },
      { sym: "T_i, T_o", means: "Temperature of the bulk of the fluid inside, and of the one outside.", unit: "K" },
      { sym: "T_{w,i}, T_{w,o}", means: "Temperature of the wall on its inner and on its outer side.", unit: "K" },
    ],
    note: "In the engine: the exchanger unit with its geometry declared computes each film coefficient from the flow, the diameter and the properties of the fluid, publishes the three resistances for one square meter of the outer surface, and names the largest one as controlling.",
  },
  {
    n: 2,
    title: "A film coefficient is a conductivity over a thickness",
    body: "Snow is no heater, and yet it keeps the plants under it from freezing.  It holds air still.  Heat can cross a layer that does not move only by conduction, and the thicker the layer, the slower the heat.\n\n"
      + "Next to a wall every fluid holds something like such a layer.  The fluid at the wall itself stands still.  Close to it the eddies of the flow are weak.  Farther out they mix the fluid so well that almost no temperature difference is left.  So nearly the whole difference falls close to the wall.\n\n"
      + "Replace the true, blurred picture by a simple one: a layer at rest with a sharp edge, just thick enough to let the same heat through.  This is the equivalent still layer.  Its thickness is the {@film-thickness|film thickness} for heat.  {@fouriers-law|Fourier's law} then gives the coefficient at once: conductivity over thickness.  The {@nusselt-number|Nusselt number} gets a plain meaning too.  It counts how many of these layers fit across the tube.\n\n"
      + "The figure draws both exchangers to scale, near one tube wall.  Follow the line of temperature.  It drops steeply where a layer resists and runs almost flat where the heat passes easily.  In the gas cooler nearly all of the drop is inside the gas layer.  The figure is not a photograph.  Nobody finds a sharp edge in the fluid.",
    derivation: [
      { step: "Conduction through a still layer of thickness \\(\\delta_T\\), from the bulk to the wall:", eq: String.raw`q = k\,\frac{T_\mathrm{bulk} - T_w}{\delta_T}` },
      { step: "The same flux written with a film coefficient.  Compare the two.", eq: String.raw`q = h\,(T_\mathrm{bulk} - T_w) \quad\Rightarrow\quad h = \frac{k}{\delta_T}` },
      { step: "Put it into the Nusselt number of a tube.", eq: String.raw`\mathrm{Nu} = \frac{h D_i}{k} = \frac{D_i}{\delta_T}` },
    ],
    formula: String.raw`h = \frac{k}{\delta_T} \qquad \mathrm{Nu} = \frac{D_i}{\delta_T}`,
    where: [
      { sym: "h", means: "Film coefficient.", unit: "W/(m2 K)" },
      { sym: "k", means: "Thermal conductivity of the fluid.", unit: "W/(m K)" },
      { sym: "\\delta_T", means: "Thickness of the equivalent still layer.", unit: "m" },
      { sym: "\\mathrm{Nu}", means: "Nusselt number." },
      { sym: "D_i", means: "Inner diameter of the tube.", unit: "m" },
      { sym: "q", means: "Heat flux.", unit: "W/m2" },
      { sym: "T_\\mathrm{bulk}, T_w", means: "Temperature of the bulk and of the wall.", unit: "K" },
    ],
    leadsTo: { tool: "diffusion-and-films", toolLabel: "Diffusion and films", stepTitle: "How thin is the layer a flow leaves?",
      body: "That section makes the same layer for a dissolved substance, and shows that each substance has its own." },
  },
  {
    n: 3,
    title: "Why gas films are poor",
    body: "In a sauna the air may be at 90 °C, and people sit in it.  Water at 90 °C scalds at once.  Two things protect the skin in air.  Air conducts heat badly.  And the layer of air that clings to the skin is thick.\n\n"
      + "The two exchangers show the same two causes.  The nitrogen conducts far worse than the water, and its equivalent still layer is a few times thicker.  The coefficient is the ratio of the two, so the two factors multiply.\n\n"
      + "The conductivity is given by nature.  In a gas the molecules are far apart and only their flight carries heat.  In a liquid they touch.  Why is the layer thicker as well?  A part comes from the flow.  The rest comes from the {@prandtl-number|Prandtl number}, which compares how fast momentum and heat spread.  In water heat spreads slowly, so even weak eddies near the wall outrun it, and the layer left to conduction is thin.  In a gas heat spreads faster than momentum, and conduction reaches far out into the flow.\n\n"
      + "The figure puts the films of this chapter side by side in three columns.  All columns use the same logarithmic step, one factor of ten to one distance.  Look at the first column: gases on the left, everything else on the right.  The second column is mixed.  Gas in a fast flow has a thinner layer than water in a slow one.  In the third column the gases are alone again on the left.  A fast flow can thin a gas film, but it cannot make the gas a better conductor.",
    formula: String.raw`\frac{h_\mathrm{water}}{h_\mathrm{gas}} = \frac{k_\mathrm{water}}{k_\mathrm{gas}} \times \frac{\delta_{T,\mathrm{gas}}}{\delta_{T,\mathrm{water}}}`,
    where: [
      { sym: "h_\\mathrm{water}, h_\\mathrm{gas}", means: "Film coefficients.", unit: "W/(m2 K)" },
      { sym: "k_\\mathrm{water}, k_\\mathrm{gas}", means: "Thermal conductivities.", unit: "W/(m K)" },
      { sym: "\\delta_{T,\\mathrm{gas}}, \\delta_{T,\\mathrm{water}}", means: "Thicknesses of the equivalent still layers.", unit: "m" },
    ],
    note: "The simulator publishes the coefficient and the Nusselt number.  Conductivity and thickness are worked back from the two on this page.",
    leadsTo: { tool: "orders-of-magnitude", toolLabel: "Orders of magnitude", stepTitle: "Film coefficients and the resistance that governs",
      body: "That section gives the sizes to remember." },
  },
  {
    n: 4,
    title: "Thinning the film costs pressure",
    body: "Faster flow brings stronger eddies closer to the surface, and the still layer gets thinner.  Where the flow is turbulent this is the main way to raise a film coefficient.\n\n"
      + "It needs the eddies.  In a long tube with laminar flow nothing stirs the fluid across, and the still layer is the tube itself.  With a wall at one temperature the Nusselt number settles at 3.66, whatever the speed.  Faster flow then leaves the coefficient where it was and only costs pressure.\n\n"
      + "It is not free.  The eddies that carry heat to the wall also carry fast fluid to the wall, and the wall slows it down.  That is friction, and a pump or a fan has to pay for it.  The two effects are one mechanism seen twice.\n\n"
      + "They do not grow alike.  The figure follows both exchangers as the flow in the tubes changes, each quantity divided by its value in the original case.  The scales are logarithmic, so a steeper line is a higher power.  The film coefficient has a slope a little below 1.  The pressure drop has a slope near 2.  The power is pressure drop times flow, and its slope is close to 3.  Twice the flow buys less than twice the coefficient and costs about seven times the power.\n\n"
      + "A part of the pressure is not even spent on the wall.  At the end of each pass the flow turns around, and the turn costs pressure without helping the heat much.  In the short gas cooler this is the larger part.",
    formula: String.raw`P_f = \Delta P\; Q_v \qquad \frac{\mathrm{Nu}}{\mathrm{Re}\,\mathrm{Pr}^{1/3}} \approx \frac{f}{8}`,
    where: [
      { sym: "P_f", means: "Power spent against friction, before the losses of pump or fan.", unit: "W" },
      { sym: "\\Delta P", means: "Pressure drop on the tube side.", unit: "Pa" },
      { sym: "Q_v", means: "Volume flow in the tubes.", unit: "m3/s" },
      { sym: "\\mathrm{Nu}", means: "Nusselt number." },
      { sym: "\\mathrm{Re}", means: "{@reynolds-number|Reynolds number}." },
      { sym: "\\mathrm{Pr}", means: "Prandtl number." },
      { sym: "f", means: "{@friction-factor|Friction factor} of Darcy." },
    ],
    note: "In the engine: the coefficient in the tubes comes from the law of Gnielinski, which contains a friction factor.  The pressure drop is computed with one constant density and is not taken off the outlet stream.",
    leadsTo: { tool: "velocity-profile", toolLabel: "Velocity profiles", stepTitle: "When the flow turns turbulent",
      body: "That section estimates the thickness of the layer where viscosity rules, from the same wall stress." },
  },
  {
    n: 5,
    title: "Work on the film that controls",
    body: "To make an exchanger pass more, work on the largest resistance.  Work on the others brings almost nothing.\n\n"
      + "The figure shows what each of four changes does to the overall coefficient.  In each curve only one flow changes.  Two curves belong to the water exchanger, and both climb: its two films share the resistance, so each of them helps a little.  The other two belong to the gas cooler.  One climbs almost as steeply as the gas film itself.  The other is flat.  Four times the water flow lifts it by the width of a line.\n\n"
      + "The wall follows the same rule.  Stainless steel conducts about three times worse than carbon steel.  Between two good films this is felt.  Next to a gas film nobody notices.  So the material of the tubes of a gas cooler can be chosen for corrosion and price alone.\n\n"
      + "There is another way to help a poor film: give it more area.  Fins on the gas side do that.  A car radiator has its fins on the air side for this reason, and none in the water.",
    formula: String.raw`\frac{\Delta U}{U} \approx \frac{R_j}{R_i + R_w + R_o}\,\frac{\Delta h_j}{h_j}`,
    where: [
      { sym: "\\Delta U / U", means: "Small relative change of the overall coefficient." },
      { sym: "R_j", means: "Resistance of the film that is changed.", unit: "K/W" },
      { sym: "R_i, R_w, R_o", means: "The three resistances of section 1.", unit: "K/W" },
      { sym: "\\Delta h_j / h_j", means: "Small relative change of its film coefficient." },
    ],
    note: "The rule holds for small changes: a film with 5 % of the resistance passes on 5 % of its own improvement.",
    leadsTo: { tool: "heat-between-two-streams", toolLabel: "Heat transfer between two streams", stepTitle: "Overall coefficient: resistances in series",
      body: "That section adds a further resistance to the sum: the deposit that grows on a wall in service." },
  },
  {
    n: 6,
    title: "Films made by a phase change",
    body: "In a condenser the vapor turns to liquid on every tube and covers it with a film.  The heat of condensation is set free at the surface of the film and has to cross the liquid to reach the wall.  Here the still layer is almost real: a skin of water, no thicker than a hair, that runs down slowly.\n\n"
      + "No pump makes this film.  The heat makes it.  A colder wall condenses more steam, more liquid has to run off, and the film gets thicker.  So the film coefficient falls when the temperature difference grows.  The heat still grows, only less than in proportion.\n\n"
      + "In boiling it goes the other way.  Bubbles form at the hot wall, grow, and tear off.  Each one stirs the liquid.  The extra temperature of the wall above the boiling point is called the wall {@superheat|superheat}.  More of it wakes up more places where bubbles start, and the coefficient rises steeply.\n\n"
      + "The figure shows both, on logarithmic scales.  The line of the condensing steam falls gently.  The line of the boiling water climbs.  It cannot climb forever.  At the {@critical-heat-flux|critical heat flux} there is so much vapor that it covers the wall, and a gas film takes the place of the stirred liquid.  Section 3 has shown what that means.  The dashed part leads to this point.",
    derivation: [
      { step: "Condensing.  The liquid that has to run off is proportional to the heat, \\(h\\,\\Delta T\\) with \\(h = k/\\delta_T\\).  A thin film of thickness \\(\\delta_T\\) drains under its own weight at a rate proportional to \\(\\delta_T^3\\).", eq: String.raw`\delta_T^{\,3} \propto \frac{\Delta T}{\delta_T} \quad\Rightarrow\quad \delta_T \propto \Delta T^{1/4}` },
      { step: "The coefficient is the conductivity over this thickness.", eq: String.raw`h = \frac{k}{\delta_T} \propto \Delta T^{-1/4}` },
      { step: "Boiling.  Measured fluxes grow roughly with the cube of the wall superheat.  Divide by it.", eq: String.raw`q \propto \Delta T_e^{\,3} \quad\Rightarrow\quad h = \frac{q}{\Delta T_e} \propto \Delta T_e^{\,2}` },
    ],
    formula: String.raw`h_\mathrm{cond} \propto \Delta T^{-1/4} \qquad h_\mathrm{boil} \propto \Delta T_e^{\,2}`,
    where: [
      { sym: "h_\\mathrm{cond}", means: "Film coefficient of a condensing vapor.", unit: "W/(m2 K)" },
      { sym: "h_\\mathrm{boil}", means: "Heat flux over the wall superheat in boiling.", unit: "W/(m2 K)" },
      { sym: "\\Delta T", means: "Temperature of the steam minus that of the wall.", unit: "K" },
      { sym: "\\Delta T_e", means: "Wall superheat: temperature of the wall minus the boiling point.", unit: "K" },
      { sym: "\\delta_T", means: "Thickness of the liquid film.", unit: "m" },
      { sym: "k", means: "Conductivity of the liquid.", unit: "W/(m K)" },
      { sym: "q", means: "Heat flux.", unit: "W/m2" },
    ],
    note: "In the engine: Nusselt's laminar film for the condensing steam, the law of Rohsenow for the boiling and that of Zuber for the critical heat flux.  The temperature of the wall is found by iteration, because the film depends on it.",
    leadsTo: { tool: "reboiler-condenser-choice", toolLabel: "Reboiler and condenser", stepTitle: "The kettle: a pool around a bundle",
      body: "That section keeps a real boiler away from the critical heat flux." },
  },
  {
    n: 7,
    title: "How sure is a coefficient?",
    body: "Nobody computes a turbulent film from first principles in daily work.  A formula fitted to many measurements stands in for it, and there is more than one.  Two careful people can take two accepted formulas and get two coefficients for the same tube.\n\n"
      + "How bad is that?  It depends on where the doubt sits.  The figure compares the two answers for one exchanger, step by step.  The film coefficients differ clearly.  In the overall coefficient the gap is much smaller, because this film holds only a part of the resistance.  In the heat it is smaller again.  Where an exchanger already takes most of the heat that the streams can give, a better coefficient cannot add much.\n\n"
      + "The last bar is a warning.  In the gas cooler the gas film is almost the whole resistance.  The same doubt in that film passes nearly undiminished into the overall coefficient.  The film that controls is also the one whose formula deserves the most care.",
    formula: String.raw`\mathrm{Nu} = \frac{(f/8)\,(\mathrm{Re} - 1000)\,\mathrm{Pr}}{1 + 12.7\sqrt{f/8}\,(\mathrm{Pr}^{2/3} - 1)} \ \text{(Gnielinski)} \qquad \mathrm{Nu} = 0.023\,\mathrm{Re}^{0.8}\,\mathrm{Pr}^{n} \ \text{(Dittus and Boelter)}`,
    where: [
      { sym: "\\mathrm{Nu}", means: "Nusselt number of the flow in the tube." },
      { sym: "f", means: "Friction factor of a smooth tube (Darcy)." },
      { sym: "\\mathrm{Re}", means: "Reynolds number." },
      { sym: "\\mathrm{Pr}", means: "Prandtl number." },
      { sym: "n", means: "0.4 for a fluid that is heated, 0.3 for one that is cooled." },
    ],
    note: "Gnielinski compared his law with a large collection of measurements.  More than nine in ten of those with liquids lie within 20 % of it, and gases lie closer.  For boiling the state of the surface matters so much that the flux of Rohsenow's law is typically off by a factor of two.",
    leadsTo: { tool: "calculated-to-bought", toolLabel: "From the calculated to the bought", stepTitle: "Margin against a named uncertainty, and its cost",
      body: "That section turns such a doubt into extra area and a price." },
  },
  {
    n: 8,
    title: "A pipe in a room: still air and radiation",
    defines: [
      { id: "free-convection", name: "Free convection", terms: ["free convection", "natural convection"] },
      { id: "emissivity", name: "Emissivity", terms: ["emissivity", "emissivities"] },
      { id: "critical-insulation-radius", name: "Critical radius of insulation", terms: ["critical radius of insulation", "critical radius"] },
    ],
    body: "A steam pipe runs through a workshop.  No fan blows on it.  How does it lose heat?  The air next to it gets warm, becomes lighter and rises, and cold air takes its place.  This is free convection: the heat makes its own flow, and a weak one.  The equivalent still layer is millimeters thick, and the coefficient is the lowest of this chapter.\n\n"
      + "Next to a film so poor, a second path counts as well.  Every warm surface sends out thermal radiation, and the cooler walls of the room send back less.  Even a surface too cool to glow does so.  The emissivity says how well it radiates, from 0 to 1.  Paint, rust and skin are near 0.9, whatever their color, and polished metal is near 0.1.  Around a dark pipe the two paths carry about the same.\n\n"
      + "Both are outside the pipe, and there lies nearly the whole resistance.  So it does not matter how well the steam condenses.  Insulation adds a new resistance in the right place.  The first plot shows the loss against its thickness.  The first centimeters do most of the work.\n\n"
      + "Now the surprise in the second plot.  A thin wire with a rubber coat loses more heat than a bare one.  The coat resists, but it also gives the wire a larger surface, and for a thin wire the surface wins.  This helps to cool electric wires.  With a constant film coefficient the loss is largest at the critical radius of insulation, \\(k/h\\).  A pipe is already far beyond that radius, so every millimeter of insulation saves heat.",
    derivation: [
      { step: "Radiation between a small gray surface and a large room, written like a film.  It uses \\(a^4 - b^4 = (a^2 + b^2)(a + b)(a - b)\\).", eq: String.raw`q_r = \varepsilon\sigma\,(T_s^4 - T_a^4) = \underbrace{\varepsilon\sigma\,(T_s^2 + T_a^2)(T_s + T_a)}_{h_r}\,(T_s - T_a)` },
      { step: "Loss of one meter of a coated cylinder: the coat and the outside in series.", eq: String.raw`Q' = \frac{T_1 - T_a}{\dfrac{\ln(r_s/r_1)}{2\pi k} + \dfrac{1}{2\pi r_s h}}` },
      { step: "Make the denominator smallest in \\(r_s\\), with \\(h\\) constant.", eq: String.raw`\frac{1}{k\,r_s} - \frac{1}{h\,r_s^2} = 0 \quad\Rightarrow\quad r_s = \frac{k}{h}` },
    ],
    formula: String.raw`\mathrm{Nu} = \left(0.60 + \frac{0.387\,\mathrm{Ra}^{1/6}}{\left[1 + (0.559/\mathrm{Pr})^{9/16}\right]^{8/27}}\right)^{2} \qquad \mathrm{Ra} = \frac{g\,(T_s - T_a)\,D^3}{T_m\,\nu\,\alpha} \qquad h = h_c + h_r`,
    where: [
      { sym: "\\mathrm{Nu}", means: "Nusselt number of free convection: coefficient times diameter over the conductivity of the air." },
      { sym: "\\mathrm{Ra}", means: "Rayleigh number: buoyancy against viscosity and conduction." },
      { sym: "\\mathrm{Pr}", means: "Prandtl number of the air." },
      { sym: "g", means: "Gravity, 9.81.", unit: "m/s2" },
      { sym: "T_s, T_a", means: "Temperature of the surface, and of the air and the walls of the room.", unit: "K" },
      { sym: "T_m", means: "Mean of the two; the air properties are taken there.", unit: "K" },
      { sym: "T_1", means: "Temperature under the coat.", unit: "K" },
      { sym: "D", means: "Outer diameter.", unit: "m" },
      { sym: "\\nu, \\alpha", means: "{@kinematic-viscosity|Kinematic viscosity} and {@thermal-diffusivity|thermal diffusivity} of the air.", unit: "m2/s" },
      { sym: "h, h_c, h_r", means: "Coefficient outside: the sum, free convection, and radiation.", unit: "W/(m2 K)" },
      { sym: "q_r", means: "Heat flux by radiation.", unit: "W/m2" },
      { sym: "\\varepsilon", means: "Emissivity of the surface." },
      { sym: "\\sigma", means: "Constant of Stefan and Boltzmann, 5.670e-8.", unit: "W/(m2 K4)" },
      { sym: "Q'", means: "Heat lost by one meter of pipe or wire.", unit: "W/m" },
      { sym: "r_1, r_s", means: "Radius of the pipe or wire, and of the outer surface of its coat.", unit: "m" },
      { sym: "k", means: "Conductivity of the coat.", unit: "W/(m K)" },
      { sym: "\\pi", means: "Circumference of a circle over its diameter, 3.1416." },
    ],
    note: "This section is a hand calculation.  Only the properties of the gas are the simulator's, nitrogen standing for air.  The exchangers and vessels of the simulator lose no heat to a room.",
    leadsTo: { tool: "pool-fire", toolLabel: "Pool-fire radiation and the distance it sets", stepTitle: "Solid-flame model and the view factor",
      body: "That section follows radiation from a flame, where it carries far more." },
  },
  {
    n: 9,
    title: "What to carry away",
    body: "The heat of the gas cooler gets stuck in the gas next to the tube wall.  It gets stuck there because a gas conducts poorly and because its equivalent still layer is thick.  Faster gas makes that layer thinner, and the fan pays with nearly the third power of the flow.  Whether this is worth it depends on the price of area against the price of power.\n\n"
      + "Before any calculation, ask which film is the poor one.  The table gives the size of each film and the handle that moves it.  After that comes the exchanger as a whole: how the temperatures run along it, and how much of the heat it can take at all.",
    leadsTo: { tool: "heat-between-two-streams", toolLabel: "Heat transfer between two streams", stepTitle: "Temperature profiles along the exchanger",
      body: "That section carries the coefficient of one place along the whole exchanger." },
  },
];

export const FILM_LIMITS: readonly LessonLimit[] = [
  { id: "correlations", title: "The coefficients come from correlations",
    body: "The simulator uses Gnielinski's law in the tubes and Kern's method around them, for long tubes with a developed flow.  No exchanger of this chapter is held to a measurement." },
  { id: "inlet-properties", title: "Properties at the inlet",
    body: "Each film coefficient is computed once, with the properties of the fluid at its inlet temperature.  The nitrogen cools by about a hundred kelvin on its way, and its properties change with it." },
  { id: "gas-pressure", title: "The pressure drop of the gas",
    body: `The pressure drop uses the density at the inlet along the whole tube.  At twice the gas flow of the original case it reaches ${f(twice.dP, 0)} kPa of the 101 kPa that the gas has at the inlet.  There the density would change along the tube, and the number shows a tendency and is not a design value.` },
  { id: "phase-change", title: "Condensing and boiling in their simplest form",
    body: "The condensing steam is pure, at rest, on single horizontal tubes, and its film is laminar.  Air in the steam would lower the coefficient strongly.  The boiling law needs a constant for the pair of liquid and surface, here water on polished copper, and is good to a factor and not to a percent." },
  { id: "clean", title: "Clean surfaces", body: "Every run has clean tubes.  Deposits add a resistance of their own, and next to two good films it can be the largest." },
  { id: "room", title: "The room is an estimate",
    body: "The pipe and the wire are long, horizontal and alone in a large room without drafts.  Their surfaces are gray.  A second formula of the same authors gives a coefficient about a tenth lower.  Conductivities and emissivities are declared round values.  The conductor under the coat is kept at one temperature, so the plots compare losses and not currents." },
];

export function filmQuiz(): QuizQuestion[] {
  const w = WATERS, n = NITROGEN, micro = (v: number): string => f(1e6 * v, 0), more = cooler("100", "3000"), hot = FIRST(CONDENSING), small = LAST(CONDENSING), bare = ROOM.bare, rad = (100 * bare.hr) / (bare.h + bare.hr);
  return [
    { id: "film-nusselt", steps: [2], origins: ["engine", "page"],
      q: `Water flows in a tube of ${f(1000 * BUNDLE.Di, 0)} mm with a Nusselt number of ${f(w.Nu, 0)}. How thick is the equivalent still layer?`,
      options: [`${f(w.Nu, 0)} micrometers`, `${micro(layerIn(w))} micrometers`, `${f(500 * BUNDLE.Di, 0)} mm, the radius`, "that depends on the conductivity of the water"], correct: 1,
      feedback: `The Nusselt number counts the layers across the tube: ${f(1000 * BUNDLE.Di, 0)} mm/${f(w.Nu, 0)} = ${micro(layerIn(w))} micrometers.  The conductivity is already inside the Nusselt number.  It is needed again only to turn the thickness into a coefficient.`,
      hint: "Divide the diameter by the number of layers.", hintStep: 2 },
    { id: "film-water", steps: [1, 5], origins: ["engine"],
      q: `Gas inside the tubes, water outside, and an overall coefficient of ${f(n.U, 0)} W/(m² K). The water flow is doubled. What is the new overall coefficient?`,
      options: [`about ${f(2 * n.U, 0)}`, `about ${f(n.U * 1.41, 0)}`, `about ${f(more.U, 0)}`, `lower than ${f(n.U, 0)}`], correct: 2,
      feedback: `The water film holds ${f(100 * shares(n)[2], 0)} % of the resistance.  Even a perfect water film could not gain more than about that.`,
      hint: "Look for the water in the bar of the gas cooler.", hintStep: 1 },
    { id: "film-gas", steps: [4], origins: ["engine"],
      q: "Now the gas flow is doubled. By what factor does the gas film coefficient grow?",
      options: [`about ${f(twice.hi / n.hi, 1)}`, "2", "1.4", "4"], correct: 0,
      feedback: `From ${f(n.hi, 0)} to ${f(twice.hi, 0)} W/(m² K).  The slope in the figure is a little below 1, so twice the flow gives a little less than twice the coefficient.`,
      hint: "Read the slope of the lowest line.", hintStep: 4 },
    { id: "film-fan", steps: [4], origins: ["engine", "page"],
      q: "And by what factor does the power against friction grow?",
      options: ["2", `about ${f(twice.dP / n.dP, 1)}`, `about ${f(twice.hi / n.hi, 1)}`, `about ${f(power(twice) / power(n), 1)}`], correct: 3,
      feedback: `The pressure drop grows ${f(twice.dP / n.dP, 1)} times.  Power is pressure drop times volume flow, and the flow has doubled too.`,
      hint: "The pressure drop is only one of the two factors.", hintStep: 4 },
    { id: "film-condensing", steps: [6], origins: ["engine"],
      q: "Steam condenses on a tube. The tube is made colder. What happens to the film coefficient of the steam?",
      options: ["it rises, because the driving force is larger", "it falls", "it stays, because the steam is the same", "it falls to zero"], correct: 1,
      feedback: `More steam condenses and the liquid film gets thicker.  In the runs the coefficient is ${big(small.h, 3)} W/(m² K) at ${sig(small.dT, 2)} K and ${big(hot.h, 3)} at ${f(hot.dT, 0)} K.  The heat rises all the same, from ${f(small.Q, 0)} to ${f(hot.Q, 0)} kW.`,
      hint: "Ask what a thicker skin of water does.", hintStep: 6 },
    { id: "film-boiling", steps: [6], origins: ["engine", "page"],
      q: "Water boils on a tube. The wall superheat goes from 5 to 10 K. How does the heat flux change?",
      options: ["it doubles", "it grows about four times", "it grows about eight times", "it stays, water boils at one temperature"], correct: 2,
      feedback: `The flux grows with the cube of the superheat: 2³ = 8.  Four is the growth of the coefficient.  The runs give ${sig(FIRST(BOILING).q / 1000, 3)} kW/m² at ${sig(FIRST(BOILING).dT, 2)} K and ${sig(BOILING[3]!.q / 1000, 3)} at ${sig(BOILING[3]!.dT, 2)} K.  It ends at the critical heat flux, near ${f(CEILING.dT, 0)} K.`,
      hint: "The coefficient has slope 2, and the flux is the coefficient times the superheat.", hintStep: 6 },
    { id: "film-room", steps: [8], origins: ["page"],
      q: "A bare painted pipe at 120 °C crosses a room at 20 °C. How does it lose most of its heat?",
      options: ["to the air; only red-hot things radiate", "by conduction through the steel", "by radiation; still air takes nothing", "to the air and by radiation, in nearly equal parts"], correct: 3,
      feedback: `By the hand calculation radiation takes ${f(rad, 0)} % and the air ${f(100 - rad, 0)} %.  The steel lets the heat pass easily.  It is in series with the outside and is no third path.`,
      hint: "Compare the two coefficients in the table of the section.", hintStep: 8 },
  ];
}
export const FILM_QUIZ: readonly QuizQuestion[] = filmQuiz();
/** What the card of section 7 needs of the gas cooler: its overall coefficient with the film of the second law. */
export const DOUBT = LAWS.DittusBoelter.hi / LAWS.Gnielinski.hi, GAS_DOUBT = withFilm(NITROGEN, DOUBT);
