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
  operatingWindowCards -- the six cards of section 8 of `operating-window`
  (BACKLOG C417), as data: the route by its name in data/standards/routes (its
  equation and its family are read there, never typed), four answers from the
  recorded rows, the published window from `PUBLISHED`, and what stays open.
  A new route is a new entry here and new rows in the recorder.
\*---------------------------------------------------------------------------*/

import { CHEMISTRY_GRAPH, type Route } from "../../case/chemistryGraph.js";
import { familyOfRoute } from "./treeFamilies.js";
import {
  BEDS, DIALKYL, EO, GAUZE, GAUZE_ZERO, HEAT_RATIO, KELVIN, LOOP, PATHWAYS, PUBLISHED, RECYCLE_PER_MAKEUP, RISE_PER_POINT, RISE_PER_X, c, cumeneAt, dialkyl, f, g, heatOf, locus, methanol, nh3, no2At, pct, so2At,
} from "./operatingWindowFacts.js";

export interface RouteCard {
  id: string; title: string; route: string;
  far: string; fast: string; rival: string; heat: string;
  /** What a document prints; null where the document names no temperature and no pressure. */
  published: string; source: string;
  open: string;
}

const P = PUBLISHED, NO_LAW = "No rate law here.  The cold side of the window belongs to the catalyst.";
const last = LOOP.beds[LOOP.beds.length - 1]!, up = (id: Parameters<typeof heatOf>[0], per = 1, d = 0): string => f(heatOf(id) / per, d);

export const CARDS: readonly RouteCard[] = [
  {
    id: "ammonia", title: "Ammonia", route: "ammoniaSynthesis",
    far: `The limit.  At 450 °C the equilibrium gas holds ${pct(nh3(450, 10).real)} of ammonia at 10 bar, ${pct(nh3(450, 200).real)} at 200 bar and ${pct(nh3(450, 300).real)} at 300 bar.`,
    fast: `At 200 atm the greatest rate lies at ${f(c(locus(200, 0.15).T), 0)} °C for a conversion of 0.15 and at ${f(c(locus(200, 0.3).T), 0)} °C for 0.30.`,
    rival: "None.  Nitrogen and hydrogen make nothing else here.",
    heat: `${up("ammonia", 2)} kJ per mole of ammonia.  A bed warms by ${g(RISE_PER_POINT)} K for each per cent of ammonia made, so the gas is cooled between beds.`,
    published: `${P.ammonia.bar[0]} to ${P.ammonia.bar[1]} bar on an iron oxide catalyst, with the gas recycled (AP-42).  One measured plant: ${P.ammoniaPlant.atm} atm, beds from ${P.ammoniaPlant.tIn[0]} to ${P.ammoniaPlant.tOut[1]} °C, ${pct(P.ammoniaPlant.yOut)} of ammonia at the exit.`,
    source: "AP-42, section 8.1; Shamiri and Aliabadi (2021)",
    open: `The simulated loop at ${f(LOOP.bar, 0)} bar leaves its last bed with ${pct(last.yOut)} of ammonia and sends back ${g(RECYCLE_PER_MAKEUP, 2)} mol for each mole of fresh gas.  Its beds reach equilibrium, which real beds do not.  How much catalyst brings a bed close enough?`,
  },
  {
    id: "nitric", title: "Nitric acid", route: "ammoniaOxidationNitricAcid",
    far: `Complete for the first step, ammonia to NO.  The second, NO to NO₂, wants cold: at 1 bar ${pct(no2At(500, 1))} of the NO can become NO₂ at 500 K and only ${pct(no2At(800, 1))} at 800 K.  Pressure helps: ${pct(no2At(800, 10))} at 800 K and 10 bar.`,
    fast: `${NO_LAW}  NO burns on to NO₂ without a catalyst, slowly, and faster in the cold.`,
    rival: `Nitrogen.  With every reaction open, only ${pct(GAUZE.noAll / GAUZE.nh3All, 2)} of the ammonia would end as NO at ${f(c(GAUZE.T), 0)} °C.`,
    heat: `${up("ammoniaToNO", 4)} kJ per mole of ammonia burned to NO.  A gas with ${pct(GAUZE.yNH3)} of ammonia fed at ${GAUZE.tFeed} °C holds the gauze at ${f(GAUZE_ZERO - KELVIN, 0)} °C without any heating.`,
    published: `One volume of ammonia in nine of air on a platinum gauze with ${P.nitric.rh} % of rhodium, ${P.nitric.t[0]} to ${P.nitric.t[1]} °C and up to ${P.nitric.tMax} °C, yield ${P.nitric.yield[0]} to ${P.nitric.yield[1]} %.  Then ${P.nitric.coolTo} °C or less.  With two pressures: up to ${P.nitric.oxidizeBar} bar on the gauze, ${P.nitric.absorbBar[0]} to ${P.nitric.absorbBar[1]} bar in the absorber.`,
    source: "AP-42, section 8.8",
    open: "The equation above is the whole route.  How large must the empty volume be in which NO slowly burns to NO₂?",
  },
  {
    id: "sulfuric", title: "Sulfur trioxide for sulfuric acid", route: "SO2ContactOxidation",
    far: `The limit, but a mild one.  At 1 bar the conversion can reach ${pct(so2At(700, 1), 1)} at 700 K and ${pct(so2At(900, 1))} at 900 K.  Ten bar would add little at 700 K: ${pct(so2At(700, 10), 1)}.`,
    fast: NO_LAW,
    rival: "None.  The product can only fall apart again.",
    heat: `${up("so3")} kJ per mole.  A gas with ${f(BEDS.feed.SO2, 0)} % of SO₂ warms by ${f(RISE_PER_X, 0)} K for full conversion, so one bed stops at ${pct(BEDS.series[0]!.X)} and several are needed.`,
    published: `Vanadium pentoxide.  With ${P.sulfuric.so2} % of SO₂ at ${P.sulfuric.t} °C the conversion is ${P.sulfuric.X} %.  One absorption: ${P.sulfuric.single[0]} to ${P.sulfuric.single[1]} %.  Two absorptions: ${P.sulfuric.dual} % and more.`,
    source: "AP-42, section 8.10",
    open: "At which temperature does the catalyst start to work?  That fixes the inlet of every bed.",
  },
  {
    id: "methanol", title: "Methanol", route: "methanolSynthesis",
    far: `The limit.  At 250 °C equilibrium converts ${pct(methanol(250, 50).real!)} of the CO at 50 bar and ${pct(methanol(250, 80).real!)} at 80 bar.  At 300 °C and 50 bar it is ${pct(methanol(300, 50).real!)}.`,
    fast: NO_LAW,
    rival: `Methane.  At ${f(c(PATHWAYS.T), 0)} °C and ${f(PATHWAYS.bar, 0)} bar, ${pct(PATHWAYS.declared)} of the CO becomes methanol if methane is shut out, and practically nothing if it is not.`,
    heat: `${up("methanol")} kJ per mole of methanol.  Heat that stays in the bed pushes the equilibrium back.`,
    published: `${P.methanol.t[0]} to ${P.methanol.t[1]} °C and ${P.methanol.bar[0]} to ${P.methanol.bar[1]} bar on copper, zinc oxide and alumina.  The first process: ${P.methanol.firstT[0]} to ${P.methanol.firstT[1]} °C and ${P.methanol.firstBar} bar.  Less than ${P.methanol.perPass} % of the CO reacts per pass.`,
    source: "Liu, Hagelin-Weaver and Welt (2023)",
    open: "Equilibrium would allow far more than the quoted conversion per pass.  How much of the gap is rate, and how much is heat that must be taken out?",
  },
  {
    id: "ethyleneOxide", title: "Ethylene oxide", route: "ethyleneOxidation",
    far: `No limit.  Alone, the reaction would reach ${pct(EO(600).alone, 1)} even at 600 K.`,
    fast: NO_LAW,
    rival: "Combustion to CO₂ and water.  With it allowed, no ethylene oxide is left at equilibrium.",
    heat: `${up("ethyleneOxide")} kJ per mole of ethylene oxide, and ${up("ethyleneBurnt")} kJ per mole of ethylene burned, ${f(HEAT_RATIO)} times as much.  Hence tubes in a coolant.`,
    published: `Silver in tubes with a heat-transfer fluid around them, ${P.ethyleneOxide.t[0]} to ${P.ethyleneOxide.t[1]} °C, ${P.ethyleneOxide.bar[0]} to ${P.ethyleneOxide.bar[1]} bar.  The gas leaves with ${P.ethyleneOxide.y[0]} to ${P.ethyleneOxide.y[1]} % of ethylene oxide.  ${P.ethyleneOxide.lost[0]} to ${P.ethyleneOxide.lost[1]} % of the ethylene is lost by burning.`,
    source: "EPA-450/4-84-007L",
    open: "How does the share that burns grow with temperature on silver?  That needs two measured rates.",
  },
  {
    id: "cumene", title: "Cumene", route: "benzenePropylation",
    far: `Mild.  With equal moles fed, the conversion can reach ${pct(cumeneAt(500, 1))} at 500 K and 1 bar, and ${pct(cumeneAt(600, 1))} at 600 K.  Ten bar brings the second to ${pct(cumeneAt(600, 10))}.`,
    fast: NO_LAW,
    rival: `Diisopropylbenzene, from cumene and a second propylene.  At 500 K the share of the propylene that ends in cumene is ${DIALKYL.filter((d) => d.b < 6).map((d) => `${pct(d.cumene)} with ${d.b}`).join(", ").replace(/, ([^,]*)$/, " and $1")} moles of benzene per mole of propylene.`,
    heat: `${up("cumene")} kJ per mole of cumene.`,
    published: `Gas over solid phosphoric acid, with at least ${P.cumene.ratio} moles of benzene per mole of propylene.  All the propylene reacts.  The document prints no temperature and no pressure.`,
    source: "EPA-454/R-98-011, section 5.3",
    open: `With ${P.cumene.ratio} moles of benzene, ${f(dialkyl(4).benzeneLeft)} moles return for each mole of propylene.  What does the column that returns them cost?`,
  },
];

const SUB = "₀₁₂₃₄₅₆₇₈₉", pretty = (formula: string): string => formula.replace(/([A-Za-z])1(?!\d)/g, "$1").replace(/\d/g, (d) => SUB[Number(d)]!);
export const routeOf = (card: RouteCard): Route => CHEMISTRY_GRAPH.routeByName.get(card.route)!;
/** The equation of the route, from its record: "N₂ + 3 H₂ → 2 NH₃". */
export function equationOf(card: RouteCard): string {
  const side = (sign: number): string => routeOf(card).stoichiometry.filter((t) => t.nu * sign > 0).map((t) => {
    const n = Math.abs(t.nu), s = CHEMISTRY_GRAPH.byName.get(t.component);
    return `${n === 1 ? "" : n === 0.5 ? "½ " : `${n} `}${s?.formula ? pretty(s.formula) : t.component}`;
  }).join(" + ");
  return `${side(-1)} → ${side(1)}`;
}
/** The family of the route, as the tree of chemistry names it. */
export const familyOf = (card: RouteCard): string => familyOfRoute(routeOf(card)).label;
