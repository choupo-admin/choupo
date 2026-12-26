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
  treeFamilies -- the families of the routes (C1075) held to the records:
    (a) the repair: every record word has a home, no family has one member,
        every member does what its family says, each change is a real change;
    (b) the heats: the borrowed records are the same substance, and the sums
        equal the engine's recorded values in the operating-window table;
    (c) the words of the section, the example and the two problems;
    (d) the page: the filter, the faded rest, the list, the picked route.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { CHEMISTRY_GRAPH as G, componentFacts, parseFormula } from "../src/case/chemistryGraph.js";
import WINDOW from "../src/ui/methods/operatingWindowTable.json";
import { ChangesTable, FamilyPanel, HEATS_ON_RECORD, OXIDATION, OxidationExample } from "../src/ui/methods/TreeFamiliesPanel.js";
import {
  FAMILIES, FAMILY_CHANGES, FAMILY_COUNTS, MERGED, MOVED, RECORD_OF, TREE_MAP, WATER_CONDENSES, atomLedger, burn, familyOfRoute,
  heatIsEstimate, heatOf, heatOfFormation, membersOf, per, sharedBy,
} from "../src/ui/methods/treeFamilies.js";
import { TREE_QUIZ, TREE_STEPS } from "../src/ui/methods/treeOfChemistryLesson.js";

const render = (el: JSX.Element): string => renderToStaticMarkup(createElement(MantineProvider, null, el));
const textOf = (html: string): string => html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const route = (n: string) => G.routeByName.get(n)!;

describe("the repair of the family field", () => {
  const words = new Map<string, number>();
  for (const r of G.routes) words.set(r.family, (words.get(r.family) ?? 0) + 1);

  it("measures the records: every route has a declared word, and seven words have one member", () => {
    const declared = new Set(G.families.map((f) => f.name));
    for (const r of G.routes) expect(declared.has(r.family), r.name).toBe(true);
    expect([...words].filter(([, n]) => n === 1).map(([w]) => w).sort()).toEqual([
      "catalyticCracking", "catalyticReforming", "disproportionation", "etherification", "hydroformylation", "hydrodealkylation", "methanation"].sort());
    expect(Object.keys(MOVED).length).toBe(7);
  });
  it("gives every route one family, none with fewer than two members, and loses none", () => {
    const ids = new Set(FAMILIES.map((f) => f.id));
    for (const r of G.routes) expect(ids.has(familyOfRoute(r).id), r.name).toBe(true);
    for (const c of FAMILY_COUNTS) expect(c.n, c.family.id).toBeGreaterThanOrEqual(2);
    expect(FAMILY_COUNTS.reduce((a, c) => a + c.n, 0)).toBe(G.routes.length);
  });
  it("every member with an equation does what its family says", () => {
    for (const f of FAMILIES) for (const r of membersOf(f.id))
      if (r.kind === "reaction") expect(f.holds(r), `${r.name} in ${f.id}`).toBe(true);
  });
  it("each moved route broke the word of the records", () => {
    const of = (id: string) => FAMILIES.find((f) => f.id === id)!;
    expect(of("dehydrogenation").holds(route("EDCcracking"))).toBe(false);
    for (const n of ["ethyleneOxideAmmonia", "acetoneCyanohydrinFormation", "butadieneHydrocyanation"]) expect(of("condensation").holds(route(n)), n).toBe(false);
    expect(route("methaneToAcetylene").family).toBe("pyrolysis");
    expect(per(route("methaneToAcetylene"), "H2")).toBe(3);
    for (const n of Object.keys(MOVED)) expect(route(n), n).toBeTruthy();
    for (const w of Object.keys(MERGED)) expect(words.has(w), w).toBe(true);
    expect(FAMILY_CHANGES.length).toBe(17);
    for (const c of FAMILY_CHANGES) expect(c.to, c.route.name).toBeTruthy();
  });
});

describe("the heats", () => {
  it("a record borrowed under another name is the same substance: same CAS, same atoms", () => {
    for (const [name, record] of Object.entries(RECORD_OF)) {
      const s = G.byName.get(name)!, c = componentFacts(record)!;
      expect(s.component, name).toBeNull();
      expect(c.cas, name).toBe(s.cas);
      expect(parseFormula(c.formula), name).toEqual(parseFormula(s.formula!));
    }
  });
  it("equal the engine's recorded values where the operating-window table has the same reaction", () => {
    const rows: [string, string, number][] = [["ammonia", "ammoniaSynthesis", 2], ["so3", "SO2ContactOxidation", 1], ["ammoniaToNO", "ammoniaToNO", 4],
      ["methanol", "methanolSynthesis", 1], ["ethyleneOxide", "ethyleneOxidation", 1]];
    for (const [id, name, nu] of rows)
      expect(heatOf(route(name))! * nu, name).toBeCloseTo(WINDOW.reactions.rows.find((r) => r.id === id)!.dH298, 1);
  });
  it("the limit of a small heat is the heat of condensation of water in its record", () => {
    expect(WATER_CONDENSES).toBeCloseTo(44.0, 1);
  });
  it("forward and reverse shift are opposite, and the ledger of an oxidation follows its equation", () => {
    expect(heatOf(route("waterGasShift"))! + heatOf(route("reverseWaterGasShift"))!).toBeCloseTo(0, 9);
    expect(atomLedger(route("pXyleneOxidation"))).toEqual({ H: -4, O: 4 });
    expect(atomLedger(route("methanolCarbonylation"))).toEqual({ C: 1, O: 1 });
  });
  it("marks the heats that use an estimated heat of formation", () => {
    expect(heatIsEstimate(route("mXyleneIsomerisation"))).toBe(true);
    expect(heatOf(route("mXyleneIsomerisation"))).toBe(0);
    expect(heatIsEstimate(route("butaneOxidationMaleic"))).toBe(false);
  });
});

describe("the words", () => {
  const step = TREE_STEPS.find((s) => s.title === "Families of routes")!;
  it("the counts of the section", () => {
    expect(step.body).toContain(`The ${G.routes.length} routes of the tree fall into ${FAMILIES.length} families`);
    expect(step.body).toContain(`for ${HEATS_ON_RECORD} of the ${G.routes.filter((r) => r.kind === "reaction").length} routes`);
  });
  it("the two dehydrations have opposite signs", () => {
    expect(heatOf(route("methanolDehydrationDME"))!).toBeLessThan(-WATER_CONDENSES);
    expect(heatOf(route("ethanolDehydration"))!).toBeGreaterThan(WATER_CONDENSES);
  });
  it("the example: 19 oxidations, all giving off heat; the butane sum by hand; burning gives twice as much", () => {
    expect(OXIDATION.s.heats.length).toBe(19);
    expect(OXIDATION.s.members.length - OXIDATION.s.heats.length).toBe(3);
    expect(OXIDATION.s.heatCount).toEqual({ releases: 19, small: 0, absorbs: 0 });
    expect(OXIDATION.heat).toBeCloseTo(-416.7 + 4 * -241.826 + 125.79, 1);
    const f = burn("nButane");
    expect([f.o2, f.co2, f.water]).toEqual([6.5, 4, 5]);
    expect(f.heat).toBeCloseTo(4 * -393.52 + 5 * -241.826 + 125.79, 1);
    expect(OXIDATION.rise).toBeGreaterThan(400); expect(OXIDATION.rise).toBeLessThan(420);
    expect(OXIDATION.airNO).toBeGreaterThan(0);
    expect(G.routes.some((r) => r.target === "NO" && per(r, "N2") < 0)).toBe(false);
    const text = textOf(render(createElement(OxidationExample)));
    expect(text).toContain("19 of the 22 routes have a heat, and all 19 give it off");
    expect(text).not.toMatch(/NaN|undefined/);
  });
  it("the problems: acetone by dehydrogenation takes in 55.6 kJ, methyl acetate gives off 17.4 kJ", () => {
    const d = sharedBy("dehydrogenation");
    expect(d.members.length).toBe(7);
    expect(d.heats.length).toBe(7);
    for (const h of d.heats) expect(h.heat, h.route.name).toBeGreaterThan(0);
    const acetone = heatOf(route("isopropanolDehydrogenation"))!;
    expect(acetone).toBeCloseTo(55.6, 1);
    expect(acetone + heatOfFormation("water")! / 1000).toBeLessThan(0);
    expect(heatOf(route("acetateEsterification"))!).toBeCloseTo(-17.4, 1);
    expect(sharedBy("esterification").heatCount).toEqual({ releases: 0, small: 4, absorbs: 0 });
    expect(TREE_QUIZ.find((q) => q.id === "ester-heat")!.options[2]).toContain("17.4");
  });
});

describe("the page", () => {
  it("draws every substance once, the chosen family in color and the other routes faded", () => {
    expect(TREE_MAP.nodes.size).toBe(G.substances.length);
    const html = render(createElement(FamilyPanel, { initial: "esterification", initialRoute: "acetateEsterification" }));
    expect((html.match(/data-family-route=/g) ?? []).length).toBe(8);
    expect((html.match(/data-end=/g) ?? []).length).toBe(new Set(membersOf("esterification").map((r) => r.target)).size);
    const faded = html.slice(html.indexOf('data-faded=""'));
    expect((faded.slice(0, faded.indexOf("</g>")).match(/<path/g) ?? []).length).toBeGreaterThan(200);
    for (const s of ["aceticAcid", "methanol", "methylAcetate", "water"]) expect(html).toContain(`data-named="${s}"`);
    expect(html).toContain('aria-pressed="true"');
    expect((html.match(/type="radio"/g) ?? []).length).toBe(FAMILIES.length);
  });
  it("draws every family without a hole", () => {
    for (const f of FAMILIES) expect(textOf(render(createElement(FamilyPanel, { initial: f.id }))), f.id).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("lists the changes with their reasons", () => {
    const html = render(createElement(ChangesTable));
    expect((html.match(/data-change=/g) ?? []).length).toBe(FAMILY_CHANGES.length);
    expect(textOf(html)).toContain("Seven of those words had one member, and seven routes did not do what their word says");
  });
  it("addresses no reader", () => {
    const step = TREE_STEPS.find((s) => s.title === "Families of routes")!;
    for (const t of [step.body, ...FAMILIES.map((f) => f.plain), textOf(render(createElement(OxidationExample)))]) expect(t).not.toMatch(/\b(you|your|we|our)\b/i);
  });
});
