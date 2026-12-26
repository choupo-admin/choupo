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
  condensingThroughAirLesson -- the text of the chapter `condensing-through-air`
  (BACKLOG C1062; design docs/design/c1062-heat-and-mass.md).  Heat and mass
  through one film: why a little air spoils a condenser, when it does not, how
  thick the film is by a measurement, and why the wet bulb is the same balance.
  The numbers of the cards come from condensingThroughAirTable.json;
  tests/condensingThroughAir.test.ts holds the words of the sections (how much
  is lost, where it is lost, what cancels) to the recorded rows.
\*---------------------------------------------------------------------------*/

import {
  FILM_2, FILM_4, PURE, WET, airLeft, cell, condensedAt, cooled, f, mm, pct, tC, vent,
} from "./condensingThroughAirFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const CONDENSING_TITLE = "Condensing through air";

export const CONDENSING_OPENING = "On Monday the condenser of a steam turbine holds 0.1 bar.  On Friday the cooling water is the same and the tubes are clean, yet the pressure is higher and the turbine gives less power.  A flange has begun to leak a little air.  "
  + "How can a gas that is one part in a hundred of the steam do that, and why does it hurt one condenser badly and another one hardly at all?";

export const CONDENSING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Pure steam has nothing to cross",
    body: "Think of a hall with one door, and everybody in it wants to leave.  Nobody stands in the way, so the crowd moves to the door as a whole.  Pure steam does the same at a cold tube.  Where steam turns into water the space is empty at once, and more steam flows in.\n\n"
      + "The surface of the condensate therefore stays at the {@saturation|saturation temperature} of the steam.  All the difference of temperature is left for the solid and liquid layers between the steam and the cooling water: the {@film-condensation|condensate film}, the tube wall and the film of the cooling water.  They are three resistances in series, as in any {@overall-heat-transfer-coefficient|overall coefficient}.\n\n"
      + "The figure draws the temperature from the cooling water to the steam.  The horizontal axis is not a distance.  It is the resistance passed so far, so the profile is one straight line, and its slope is the {@flux|heat flux}.  On the steam side the line is flat.  That flat part is the subject of this chapter, because air will bend it.",
    formula: String.raw`\begin{gathered}q = U\,(T_\mathrm{sat} - T_\mathrm{c}) \\[4pt] \frac{1}{U} = R_\mathrm{c} + R_\mathrm{w} + R_\mathrm{f}\end{gathered}`,
    where: [
      { sym: "q", means: "Heat flux through the tube.", unit: "W/m2" },
      { sym: "U", means: "Coefficient from the surface of the condensate to the cooling water.", unit: "W/(m2 K)" },
      { sym: "T_\\mathrm{sat}", means: "Saturation temperature of the steam at the pressure of the condenser.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Temperature of the cooling water.", unit: "K" },
      { sym: "R_\\mathrm{c}", means: "Resistance of the film of cooling water.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{w}", means: "Resistance of the tube wall.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{f}", means: "Resistance of the condensate film.", unit: "m2 K/W" },
    ],
    note: "In the engine: the condenser with model geometry, which solves the temperature of the wall; case tutorials/steady/heat/condenser02_surface_vacuum.",
    leadsTo: { tool: "steam-cycle-equipment", toolLabel: "Steam cycle equipment", stepTitle: "The surface condenser and its three resistances",
      body: "That section builds the three resistances and shows what warmer cooling water costs." },
  },
  {
    n: 2,
    title: "The steam leaves, the air stays",
    defines: [{ id: "condensation-curve", name: "Condensation curve", terms: ["condensation curve", "condensation curves"] }, { id: "non-condensable-gas", name: "Non-condensable gas", terms: ["non-condensable gas", "non-condensable gases"] }],
    body: "Now let one molecule in a hundred be air.  Steam becomes water and runs off.  Air cannot leave through the tube, so every mole that came in is still there when most of the steam has gone.  A gas that stays a gas at the temperature of the tube is a non-condensable gas.\n\n"
      + "A small count shows it.  Take 100 moles, 99 of steam and 1 of air.  When 90 moles of steam have condensed, 9 are left beside the same mole of air: the vapor is now 10 % air.  When 98 have condensed, one mole of steam stands beside one mole of air.\n\n"
      + "Less steam in the vapor means a lower {@partial-pressure|partial pressure} of steam, and so a lower temperature at which it condenses, its {@dew-point|dew point}.  The curve of the share condensed against the temperature is the condensation curve.  For pure steam it is a vertical step: everything condenses at one temperature.\n\n"
      + "Read the figure at the right edge first.  With 1 % of air the first drop comes only 0.2 K below the pure steam, and on that reading the air looks harmless.  Now follow the curve to the left.  The bend comes near the end, and the last hundredth of the steam lies more than ten kelvin lower.  The curves say how far condensation can go at each temperature.  They say nothing about how fast it goes or how many tubes it takes.",
    formula: String.raw`\begin{gathered}y_\mathrm{a} = \frac{y_0}{1 - (1 - y_0)\,s} \\[4pt] p_\mathrm{sat}(T) = (1 - y_\mathrm{a})\,P\end{gathered}`,
    where: [
      { sym: "y_\\mathrm{a}", means: "Mole fraction of air in the vapor that is left." },
      { sym: "y_0", means: "Mole fraction of air in the feed." },
      { sym: "s", means: "Share of the steam that has condensed." },
      { sym: "p_\\mathrm{sat}(T)", means: "{@vapour-pressure|Vapor pressure} of water at the temperature T.", unit: "Pa" },
      { sym: "T", means: "Temperature of the vapor and of the drops in equilibrium with it.", unit: "K" },
      { sym: "P", means: "Total pressure.", unit: "Pa" },
    ],
    note: "In the engine: a condenser with a declared outlet temperature and an isothermal flash, on copies of tutorials/steady/heat/condenser03_air_in_steam with other temperatures, pressures and air fractions.",
  },
  {
    n: 3,
    title: "At the tube the air is richer still",
    body: "Waves carry driftwood to a beach.  The water sinks into the sand and the wood stays, so it piles up at the line where the water disappears.  Air does the same at a tube.  The steam that flows to the surface sweeps air along with it, and there the steam vanishes.\n\n"
      + "The air can go back only by diffusion, against the flow.  A {@steady-state|steady state} is reached when both are equal at every point.  Then the fraction of air grows from the bulk to the surface, by the same factor for each equal step.  This is an exponential, the one that also stands {@concentration-polarisation|in front of a membrane}.\n\n"
      + "The steam has to diffuse through this layer.  The more air at the surface compared with the bulk, the more steam gets through, and the relation is a logarithm.  The layer is written as a still film of thickness \\(\\delta\\), the {@film-thickness|film thickness} that gives the same flux.\n\n"
      + "The figure shows a film of 1 mm.  Above, the fraction of air grows six times from the bulk to the surface.  Below stands the dew point that belongs to each fraction.  It falls by a little more than 1 K, so the surface of the condensate is colder than the steam that feeds it.  The scale of the second panel is stretched; what counts is the direction.",
    derivation: [
      { step: "Air does not cross the surface.  What the flow \\(N\\) of steam carries toward the tube, diffusion carries back, at every distance \\(z\\) from the edge of the film:", eq: String.raw`y_\mathrm{a}\,N = c\,D\,\frac{\mathrm{d}y_\mathrm{a}}{\mathrm{d}z}` },
      { step: "Separate the two variables and integrate from the bulk, \\(z = 0\\), to the surface, \\(z = \\delta\\):", eq: String.raw`N\,\delta = c\,D\,\ln\frac{y_\mathrm{i}}{y_\mathrm{b}}` },
    ],
    formula: String.raw`N = \frac{c\,D}{\delta}\,\ln\frac{y_\mathrm{i}}{y_\mathrm{b}}`,
    where: [
      { sym: "N", means: "Molar flux of steam to the tube.", unit: "mol/(m2 s)" },
      { sym: "c", means: "Moles of gas in a cubic meter.", unit: "mol/m3" },
      { sym: "D", means: "Diffusivity of water vapor in air.", unit: "m2/s" },
      { sym: "z", means: "Distance from the edge of the film toward the tube.", unit: "m" },
      { sym: "\\delta", means: "Thickness of the gas film.", unit: "m" },
      { sym: "y_\\mathrm{i}", means: "Mole fraction of air at the surface of the condensate." },
      { sym: "y_\\mathrm{b}", means: "Mole fraction of air in the bulk of the vapor." },
    ],
    leadsTo: { tool: "diffusion-and-films", toolLabel: "Diffusion and films", stepTitle: "Pressure changes D and not the flux",
      body: "A vacuum makes D larger and c smaller by the same factor.  That section shows why the product does not move." },
  },
  {
    n: 4,
    title: "Two fluxes that must agree",
    defines: [{ id: "interface-temperature", name: "Interface temperature", terms: ["interface temperature", "interface temperatures"] }],
    body: "How cold does the surface get?  Two people share a job: one hands bricks over, the other one lays them.  In the long run they work at the same speed, whichever of them is the slower.\n\n"
      + "Here diffusion hands over the steam, and with it the {@latent-heat|latent heat}.  The tube takes the heat away.  A colder surface helps diffusion, because less steam stays at the surface and more air is found there.  The same colder surface hinders the tube, because less difference of temperature is left for it.  Only one temperature makes the two fluxes equal.  It is the interface temperature.\n\n"
      + "In the figure the straight line is what the tube takes, and the falling curve is what diffusion brings.  They cross at the answer.  Change the thickness of the film and the straight line stays where it is.  The crossing slides down along it, to a colder surface and a smaller flux.  A thin film lets the crossing sit close to the pure steam.\n\n"
      + "The balance goes back to Colburn and Hougen, who used it in 1934 for the design of condensers.  No unit of the engine solves it.  The numbers of sections 4 to 7 come from this one equation, worked with the properties and the tube of the engine.",
    formula: String.raw`\begin{gathered}U\,(T_\mathrm{i} - T_\mathrm{c}) = \lambda\,\frac{c\,D}{\delta}\,\ln\frac{y_\mathrm{i}}{y_\mathrm{b}} \\[4pt] y_\mathrm{i} = 1 - \frac{p_\mathrm{sat}(T_\mathrm{i})}{P}\end{gathered}`,
    where: [
      { sym: "U", means: "Coefficient from the surface of the condensate to the cooling water, as in section 1.", unit: "W/(m2 K)" },
      { sym: "T_\\mathrm{i}", means: "Interface temperature: the surface of the condensate.", unit: "K" },
      { sym: "T_\\mathrm{c}", means: "Temperature of the cooling water.", unit: "K" },
      { sym: "\\lambda", means: "Latent heat of a mole of steam.", unit: "J/mol" },
      { sym: "c\\,D", means: "Moles in a cubic meter times the diffusivity.", unit: "mol/(m s)" },
      { sym: "\\delta", means: "Thickness of the gas film.", unit: "m" },
      { sym: "y_\\mathrm{i}, y_\\mathrm{b}", means: "Mole fraction of air at the surface and in the bulk." },
      { sym: "p_\\mathrm{sat}", means: "Vapor pressure of water.", unit: "Pa" },
      { sym: "P", means: "Total pressure.", unit: "Pa" },
    ],
  },
  {
    n: 5,
    title: "What one per cent of air costs",
    body: "So what does one per cent of air cost?  That depends.  At 0.1 bar it is 1.4 % of the flux behind a gas film of 0.3 mm, 5 % behind 1 mm, 37 % behind 3 mm and 78 % behind 10 mm.  A sentence such as “one per cent of air halves a condenser” is true for one film and false for the next.\n\n"
      + "The two panels show the flux as a share of the flux with pure steam, against the air in the bulk.  The horizontal axis is logarithmic, from one part in a thousand to one half.  Go up along the line at 1 %: the four curves are far apart.  Now compare the panels.  At 1 bar the same films cost much more, 23 % instead of 5 % behind 1 mm.\n\n"
      + "The reason is not the diffusion, because \\(c\\,D\\) is almost the same.  At 1 bar the steam is hotter and the tube asks for nearly three times the heat, so it asks for three times the steam through the same film.  In relative terms the vapor pressure also changes more slowly with the temperature at 1 bar.  The surface has to cool further before it holds the same fraction of air.\n\n"
      + "How sure are these numbers?  The film and the diffusivity enter only as \\(D/\\delta\\).  An error of 10 % in \\(D\\) does what 10 % more or less film does, and Example 5 gives its size.",
  },
  {
    n: 6,
    title: "How thick is a real film?",
    body: "The four films so far were chosen by hand.  A measurement can say which of them are real.  Turn the balance round: put in a measured flux and ask for the thickness.\n\n"
      + "Hwang, Bang and Jerng put a cold tube, 75 cm high, into a closed vessel with steam and air.  No fan stirred it.  Fresh steam came in at the bottom, and the mixture that cooled at the tube sank by its own weight.  They report six heat-transfer coefficients, at 2 and at 4 bar, with 17 to 65 % of the moles air.\n\n"
      + "Look at the left panel.  The coefficient falls by a factor of four with the air, and one film of 2.5 mm gives all three points at 2 bar.  At 4 bar one film of 1.7 mm gives the other three.  None of the six is off by more than 7.3 %.  So the air fraction does its work through the logarithm, as the balance says, and the film belongs to the motion of the gas.  Where the gas moves by its own weight, a denser gas moves faster and the film gets thinner.\n\n"
      + "The right panel sets these films beside two more, from a plate two meters high along which steam and air were blown at 1 bar.  At 1 m/s the film is 6 mm, at 3 m/s it is 3 mm.  Wind makes the film thin.  Films of millimeters are therefore real where the vapor is slow or the wall is long.  "
      + "The measurement does not reach the vacuum of a turbine condenser, its low air fraction or the short way around a thin tube.",
    note: "Measured values: Table 1, Table 2, Fig. 4 and Fig. 5 of Hwang, Bang and Jerng (2023); the coefficients and fluxes are read from the figures.  The surface is taken at the temperature of the wall, because the condensate is thin there.",
  },
  {
    n: 7,
    title: "Down the bundle it gets worse twice",
    body: "Put sections 2 and 5 together and walk through a condenser with the steam.  At the first tubes the vapor holds 1 % of air.  Row after row steam condenses, and the fraction of air climbs.\n\n"
      + "The figure shows the local flux against the share of the steam that has already condensed.  Behind a film of 1 mm the flux is still 86 % of the pure value when seven tenths of the steam have gone.  At nine tenths it is 69 %, and at 99 % it is 17 %.  The loss sits at the end of the way.\n\n"
      + "In a real bundle the end is worse than any one curve.  The vapor that is left is only a small part of what came in, so it moves slowly, and slow gas has a thick film.  The condenser slides from the upper curves to the lower ones.\n\n"
      + "This is why most tubes hardly notice the air and a few almost stop.  It is also why designers give the last steam a corner of its own, with the coldest water and with baffles that keep the gas moving.  The usual name for a bundle whose tubes are covered by air is {@air-blanketing|air blanketing}.",
    leadsTo: { tool: "steam-cycle-equipment", toolLabel: "Steam cycle equipment", stepTitle: "Air in the steam and the air-cooling zone",
      body: "That section runs the cold corner as a second condenser and counts the steam it saves." },
  },
  {
    n: 8,
    title: "The wet bulb is the same film read backward",
    body: "A thermometer in a wet sock, held in a breeze, reads less than the air.  Water leaves the sock, diffuses out through the air, and takes its latent heat along.  The sock cools until the heat that comes from the air pays for the vapor that goes.  This is the {@wet-bulb-temperature|wet-bulb temperature}.\n\n"
      + "Set it beside the condenser.  The laws are the same: a logarithm for the steam, a latent heat, and one surface temperature at which two fluxes agree.  Only the direction is turned.  The figure draws the two films with their arrows.\n\n"
      + "One difference matters more than the direction.  In the condenser the steam crosses the gas film and the heat leaves through the tube.  A thicker film hinders only one of the two, so the result depends on \\(\\delta\\).  At the wet bulb both cross the same gas film, the vapor outward and the heat inward.  A thicker film slows both alike, and \\(\\delta\\) cancels.  That is why a thermometer in a wet sock gives nearly the same reading in a breeze and in a strong wind.  A condenser is less lucky, and no single number says what 1 % of air costs it.\n\n"
      + "The two films are not exactly equally thick, because heat and vapor do not diffuse equally fast.  Their ratio is a power of the {@lewis-number|Lewis number}.  For water in air it is close to 1, which is the good luck behind the psychrometric chart.",
    formula: String.raw`\begin{gathered}\frac{k}{\delta_T}\,(T_\mathrm{g} - T_\mathrm{i}) = \lambda\,\frac{c\,D}{\delta}\,\ln\frac{1 - y_\mathrm{w,b}}{1 - y_\mathrm{w,i}} \\[4pt] \frac{\delta_T}{\delta} = \mathrm{Le}^{1/3}\end{gathered}`,
    where: [
      { sym: "k", means: "Thermal conductivity of the air.", unit: "W/(m K)" },
      { sym: "\\delta_T", means: "Thickness of the film for heat.", unit: "m" },
      { sym: "T_\\mathrm{g}", means: "Temperature of the air.", unit: "K" },
      { sym: "T_\\mathrm{i}", means: "Temperature of the wet surface, here the wet bulb.", unit: "K" },
      { sym: "\\lambda", means: "Latent heat of a mole of water.", unit: "J/mol" },
      { sym: "c\\,D", means: "Moles in a cubic meter times the diffusivity.", unit: "mol/(m s)" },
      { sym: "\\delta", means: "Thickness of the film for the vapor.", unit: "m" },
      { sym: "y_\\mathrm{w,b}", means: "Mole fraction of water vapor in the air." },
      { sym: "y_\\mathrm{w,i}", means: "Mole fraction of water vapor at the wet surface." },
      { sym: "\\mathrm{Le}", means: "Lewis number: diffusivity of heat over that of the vapor." },
    ],
    leadsTo: { tool: "psychro", toolLabel: "Psychrometric chart", stepTitle: "Wet-bulb temperature",
      body: "That section reads the wet bulb on the chart and sets it beside the adiabatic saturation temperature." },
  },
  {
    n: 9,
    title: "The vent, the cold corner and the ejector",
    body: "The air that leaks in must be pumped out, and it takes steam along.  How much depends on the temperature at which it leaves.\n\n"
      + "Every mole of air at 0.1 bar carries a number of moles of steam that only the temperature decides.  Near the temperature of the steam it is twenty moles, and 18 K colder it is half a mole.  The figure shows what that does to the vent.  The upper panel is the volume that a pump would have to move, the lower one the steam that is lost with the air.  Cooling the vent by 18 K cuts the volume fourteen times.  A gas that only shrinks with the temperature would lose 6 %.  Everything else is steam that has turned into water.\n\n"
      + "Now the question of the opening can be answered.  When the leak is larger than the pump can take, air collects.  Its partial pressure is added to that of the steam, and the pressure rises.  At the same time the tubes are covered.  To condense the same steam through a richer gas the steam must be hotter, and hotter steam means a higher pressure as well.  The two effects add, and the turbine expands to a worse vacuum.\n\n"
      + "The machine on the vent has to lift the gas from a tenth of an atmosphere to a whole one.  Steam ejectors and vacuum pumps do that, and both are paid for by the volume they take in.  The cold corner stands before them, because steam that condenses there never reaches the pump.",
    formula: String.raw`\begin{gathered}P = p_\mathrm{sat}(T) + p_\mathrm{a} \\[4pt] \frac{n_\mathrm{w}}{n_\mathrm{a}} = \frac{p_\mathrm{sat}(T)}{P - p_\mathrm{sat}(T)}\end{gathered}`,
    where: [
      { sym: "P", means: "Total pressure.", unit: "Pa" },
      { sym: "p_\\mathrm{sat}(T)", means: "Vapor pressure of water at the temperature T of the vent.", unit: "Pa" },
      { sym: "p_\\mathrm{a}", means: "Partial pressure of the air.", unit: "Pa" },
      { sym: "n_\\mathrm{w}, n_\\mathrm{a}", means: "Moles of steam and of air that leave through the vent.", unit: "mol/s" },
    ],
    leadsTo: { tool: "vacuum-system", toolLabel: "The vacuum system of a column", stepTitle: "What is left to pump",
      body: "That chapter follows such a vent to the atmosphere: the leak, the ejectors with their condensers, and the pump that can take their place." },
  },
];

export const CONDENSING_LIMITS: readonly LessonLimit[] = [
  { id: "page-balance", title: "The balance is the page's",
    body: "Sections 4 to 7 solve one equation by hand with properties of the engine.  The engine has no unit for steam with air on a tube: its film condenser stops when the feed holds air.  The curves of sections 2 and 9 are equilibrium runs of the engine." },
  { id: "left-out", title: "Three things left out",
    body: "The balance leaves out the heat of the cooling gas, the change of the latent heat with temperature and the thinner condensate film of a smaller flux.  Example 5 gives their size.  It also leaves out fog, drops blown off the tubes and the condensate that falls from one tube to the next." },
  { id: "declared-film", title: "The film is declared",
    body: "No velocity is turned into a film thickness.  A design needs a correlation for the bundle, and one that was held to measurements with a flow toward the wall." },
  { id: "one-measurement", title: "One set of measurements",
    body: "The measured films come from one paper, at 1 to 4 bar and with 17 to 68 % of air by moles.  Its coefficients are read from printed figures, and it states no uncertainty for them.  Nothing here is held to a condenser under vacuum." },
  { id: "pressure-given", title: "The pressure is given",
    body: "In every run the pressure is an input.  The rise of the pressure with a leak is explained in section 9 and not computed." },
  { id: "much-air", title: "Far more air than a tight condenser has",
    body: "One per cent of air is an exaggeration for teaching.  The volumes of section 9 belong to it.  The ratio between two vent temperatures does not depend on it." },
];

export function condensingQuiz(): QuizQuestion[] {
  const one = (k: "0.3" | "10"): string => pct(1 - cell("vacuum", k, 0.01).ratio, k === "0.3" ? 1 : 0), hot = vent(318), cold = vent(300);
  return [
    { id: "condensing-dew", steps: [2], origins: ["engine", "page"],
      q: "Steam at 0.1 bar takes up 1 % of air. How far does its dew point fall?",
      options: ["by about 0.2 K", "by about 1 K, one kelvin for each per cent", "by several kelvin", "not at all, because air does not condense"], correct: 0,
      feedback: `The steam still has 99 % of the pressure.  The dew point goes from ${tC(PURE.vacuum.Tsat, 2)} to ${tC(cell("vacuum", "1", 0.01).Tdew, 2)} °C.  The harm comes later, when the air has collected.`,
      hint: "Look at the right edge of the condensation curves.", hintStep: 2 },
    { id: "condensing-count", steps: [2], origins: ["page"],
      q: "Steam enters with 1 % of air by moles. What is the fraction of air in the vapor when 98 % of the steam has condensed?",
      options: ["2 %", "still 1 %", `about ${pct(airLeft(0.01, 0.98))} %`, "98 %"], correct: 2,
      feedback: "Of 99 moles of steam about two are left, beside the one mole of air that came with them.",
      hint: "Count the moles that are left out of 100.", hintStep: 2 },
    { id: "condensing-surface", steps: [3], origins: ["page"],
      q: "Steam with a little air condenses on a tube. Where is the fraction of air highest?",
      options: ["in the bulk of the vapor", "the same everywhere, because gases mix", "in the condensate", "at the surface of the condensate"], correct: 3,
      feedback: "The steam carries air to the surface and disappears there.  The air can go back only by diffusion, and diffusion needs a gradient.",
      hint: "Where does the driftwood pile up?", hintStep: 3 },
    { id: "condensing-cost", steps: [5, 6], origins: ["page"],
      q: "What does 1 % of air cost a condenser tube at 0.1 bar?",
      options: ["1 % of the heat flux", "half of the heat flux", `between ${one("0.3")} and ${one("10")} % of the flux, depending on the gas film`, "nothing, as long as it is below the dew point"], correct: 2,
      feedback: "The air fraction alone does not decide.  A thin film behind a fast vapor hides the air, a thick film of slow vapor shows it.",
      hint: "Go up along the line at 1 % in the figure.", hintStep: 5 },
    { id: "condensing-pressure", steps: [3, 5], origins: ["engine", "page"],
      q: "Behind the same gas film, 1 % of air costs more at 1 bar than at 0.1 bar. Why?",
      options: ["the diffusivity is ten times smaller, so ten times less steam gets through", "the tube asks for much more steam through the film", "air is heavier at 1 bar", "the latent heat is larger at 1 bar"], correct: 1,
      feedback: `The flux with pure steam is ${f(PURE.bar.q / 1000, 0)} kW/m² at 1 bar and ${f(PURE.vacuum.q / 1000, 0)} at 0.1 bar.  D is ten times smaller, but there are ten times more moles in a cubic meter.  The latent heat is a little smaller at 1 bar.`,
      hint: "Compare the heat flux of pure steam at the two pressures.", hintStep: 5 },
    { id: "condensing-wet-bulb", steps: [8], origins: ["engine", "page"],
      q: "A stronger wind makes the gas film on a wet thermometer thinner. What does the thermometer read?",
      options: ["a lower temperature, because more water evaporates", "nearly the same temperature, because the heat crosses the same film", "a higher temperature, because more heat arrives", "the dew point of the air"], correct: 1,
      feedback: "More vapor leaves and more heat arrives, both by the same factor.  In a condenser the heat does not cross the gas film, and there the film matters.",
      hint: "Which of the two fluxes crosses the gas film?", hintStep: 8 },
    { id: "condensing-vent", steps: [9], origins: ["engine", "page"],
      q: "The vent of a condenser at 0.1 bar is cooled from 318 to 300 K. What happens to the volume that the pump must move?",
      options: ["it falls by 6 %, as the gas law says", "it stays the same, because the air is the same", "it falls about three times", `it falls about ${f(hot.volume / cold.volume, 0)} times`], correct: 3,
      feedback: `At 318 K each mole of air carries ${f(hot.r, 0)} moles of steam, at 300 K about half a mole.  Most of the volume was steam.`,
      hint: "How many moles of steam go with a mole of air?", hintStep: 9 },
  ];
}
export const CONDENSING_QUIZ: readonly QuizQuestion[] = condensingQuiz();
/** The numbers that the sections quote in words, for the test. */
export const QUOTED = { film2: mm(FILM_2), film4: mm(FILM_4), wet: WET.wetBulb, last: cooled("vacuum", "0.01", 306).condensed, half: condensedAt(0.01, 1) } as const;
