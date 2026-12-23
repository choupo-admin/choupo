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
  treeOfChemistry -- the EduTool page (DEV.md 4c C191 A), held to what it says.

  The reader and the arithmetic are in tests/chemistryGraph.test.ts.  Here:

    (a) the registry entry: the shelf, the kind, the origins;
    (b) the HONESTY RULES, on the rendered page: the first screen says every
        band is the curator's estimate, with the census read from the records;
        an assumed band is drawn as one, with its reason; a route with no
        Choupo case says "none" and links nothing; a route with one
        links to a case directory that exists;
    (c) the three views for the worked products, read off the rendered tables;
    (d) the lesson's claims against the records they describe;
    (e) the depth layout.

  WHAT THIS CANNOT PROVE: that the React Flow picture draws what the table
  says (React Flow draws nothing without a measured container, so the
  picture is held by the table beside it), or that a band is true.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { tutorialByName } from "../src/cases/tutorials.js";
import { CHEMISTRY_GRAPH as G } from "../src/case/chemistryGraph.js";
import {
  census, depthTree, downstream, h2PerCarbon, replacement, rootRoutes, routesTo,
} from "../src/case/chemistryGraphMath.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  TREE_LIMITS, TREE_OPENING, TREE_QUIZ, TREE_STEPS,
} from "../src/ui/methods/treeOfChemistryLesson.js";
import {
  ConvergencePanel, DepthPanel, ForcedPanel, TreeOf2050Panel, TreeOfChemistryTool,
  caseNameOf, floorOf, layoutDepth,
} from "../src/ui/methods/TreeOfChemistryTool.js";

const render = (el: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, el));
const textOf = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("tree-of-chemistry: the registry entry", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "tree-of-chemistry");
  it("is live on the design & economics shelf, as notes, with its three origins", () => {
    expect(t).toBeTruthy();
    expect(t!.status).toBe("live");
    expect(t!.kind).toBe("notes");
    expect(t!.discipline).toBe("Process design & economics");
    for (const o of ["page", "reference", "assumption"]) expect(t!.origins).toContain(o);
    expect(t!.theory).toBe("ch:balances");
  });
  it("says in its teaching line that the transition replaces the roots, not the leaves", () => {
    expect(t!.teaches).toMatch(/replaces the roots, not the leaves/);
    expect(t!.teaches).toMatch(/curator's estimate/);
  });
});

describe("tree-of-chemistry: the guide names the tool", () => {
  it("the EduTools guide has the section, with the tool id and the anchor it declares", () => {
    const tex = readFileSync(new URL("../../docs/eduToolsGuide.tex", import.meta.url), "utf-8");
    expect(tex).toContain("\\label{sec:edu-tree-of-chemistry}");
    expect(tex).toContain("\\code{tool=tree-of-chemistry}");
    const at = tex.indexOf("\\label{sec:edu-tree-of-chemistry}");
    expect(tex.slice(at, at + 200)).toContain("\\declaredanchor{ch:balances}");
    const t = METHOD_TOOLS.find((m) => m.id === "tree-of-chemistry")!;
    const th = readFileSync(new URL("../../docs/theoryGuide.tex", import.meta.url), "utf-8");
    expect(th).toContain(`\\label{${t.theory}}`);
  });
});

describe("tree-of-chemistry: the honesty rules on the rendered page", () => {
  const html = render(createElement(TreeOfChemistryTool));
  const text = textOf(html);
  const c = census(G);

  it("states, right after the figure and before the first section's text, that every band is an estimate", () => {
    const alertAt = text.indexOf("Status of the numbers");
    expect(alertAt).toBeGreaterThan(-1);
    expect(alertAt).toBeGreaterThan(text.indexOf("Depth: from a product back to its roots"));
    expect(alertAt).toBeLessThan(text.indexOf(TREE_STEPS[0]!.body.slice(0, 40)));
    expect(c.bands.yieldSlateAssumed).toBe(189);          // the gate's "189 of 189"
    expect(text).toContain(`All ${c.bands.yieldSlateAssumed} yield and slate bands`);
    expect(text).toContain("origin assumed");
    expect(text).toContain(`${c.routesWithoutCase} of the ${c.routes} routes link no Choupo case and are labelled so`);
    expect(text).toContain("are labelled so");
    expect(c.bands.literature).toBe(4);
    expect(G.volumes.length).toBe(5);
  });

  it("draws every assumed band as the curator's estimate, never as a bare number", () => {
    expect(html).toContain('data-band-kind="assumed"');
    expect(html).not.toContain('data-band-kind="literature"'.replace("literature", "measured"));
    // every band cell on the default (PVC) view carries the estimate mark
    expect(html.match(/data-band-kind="assumed"/g)!.length).toBeGreaterThan(8);
    expect(html).toContain("est.");
    // and the selected node's detail row writes the reason out in plain text
    const plain = text.replace(/&#x27;/g, "'");
    expect(plain).toContain("the curator's estimate:");
    expect(plain).toContain(G.routeByName.get("vinylChloridePolymerisation")!.yield!.reason);
  });

  it("refuses nothing and prints no NaN or undefined", () => {
    expect(G.refusals).toEqual([]);
    expect(html).not.toContain("data-refusals");
    expect(text).not.toMatch(/\bNaN\b|\bundefined\b|Infinity/);
  });

  it("draws the lesson, the sources with their licences, the quiz and the limits", () => {
    for (const s of TREE_STEPS) expect(text, s.title).toContain(s.title);
    expect(text).toContain("Sources, with their licence and how well each is known");
    for (const s of G.sources) expect(html).toContain(`data-source="${s.id}"`);
    expect(text).toContain("citedWork");
    expect(text).toContain("ccBy4");
    expect(text).toContain("bibliographicRecord");
    for (const q of TREE_QUIZ) expect(html).toContain(`data-quiz-question="${q.id}"`);
    expect(TREE_QUIZ.length).toBeLessThanOrEqual(7);
    for (const l of TREE_LIMITS) expect(text).toContain(l.title);
    for (const r of G.roots) expect(html).toContain(`data-root-row="${r.name}"`);
  });
});

describe("tree-of-chemistry: cases are linked when they exist and never invented", () => {
  it("every case a route names is a tutorial the app resolves", () => {
    const missing = G.routes.flatMap((r) => r.cases)
      .filter((c) => tutorialByName(caseNameOf(c)) === undefined);
    expect(missing).toEqual([]);
  });

  it("a route with no case says 'none' and links nothing (phenol: the three cumene routes)", () => {
    const html = render(createElement(DepthPanel, { initialProduct: "phenol" }));
    expect(html).toContain("data-no-case");
    expect(textOf(html)).toContain("Choupo case: none");
    // select the cumene node's route through the page's own detail: hockCleavage has none
    expect(html).not.toContain("data-case-link");
    for (const n of ["benzenePropylation", "cumeneAutoxidation", "hockCleavage"])
      expect(G.routeByName.get(n)!.cases).toEqual([]);
  });

  it("a route with a case links to it as the app's ?case= address", () => {
    const html = render(createElement(DepthPanel, { initialProduct: "methanol" }));
    expect(html).toContain('data-case-link="tutorials/');
    expect(html).toContain("?case=");
    expect(html).toContain("steady%2Freactors%2F");    // the encoded tutorial name
  });
});

describe("view 1, depth: the three worked products on the page", () => {
  it("PVC: ethylene and chlorine per kg, as bands, from the rendered totals", () => {
    const html = render(createElement(DepthPanel, { initialProduct: "PVC" }));
    const t = textOf(html);
    expect(t).toContain("Raw materials per kg of poly(vinyl chloride)");
    //  hand arithmetic (chemistryGraph.test.ts): 0.4821 to 0.5731 and 1.2185 to 1.4484
    expect(t).toMatch(/ethylene root 0\.482 to 0\.573/);
    expect(t).toMatch(/chlorine root 1\.22 to 1\.45/);
    for (const r of ["vinylChloridePolymerisation", "EDCcracking", "ethyleneDirectChlorination"])
      expect(t).toContain(r);
  });

  it("phenol: benzene and propylene through cumene, with the forced acetone listed on the edge", () => {
    const html = render(createElement(DepthPanel, { initialProduct: "phenol" }));
    const t = textOf(html);
    expect(t).toMatch(/benzene root 0\.882 to 0\.969/);
    expect(t).toContain("acetone 0.617");
  });

  it("methanol by CO2 + H2, hydrogen from water", () => {
    const html = render(createElement(DepthPanel, {
      initialProduct: "methanol",
      initialChoices: { methanol: "CO2toMethanol", H2: "waterElectrolysis" } }));
    const t = textOf(html);
    expect(t).toContain("CO2toMethanol");
    expect(t).toContain("waterElectrolysis");
    // 44.01/32.042/y with y in 0.90-0.97: 1.416 to 1.526
    expect(t).toMatch(/carbon dioxide feedstock 1\.42 to 1\.53/);
    // every alternative route to methanol is a button
    for (const r of routesTo(G, "methanol")) expect(html).toContain(`data-alt="${r.name}"`);
  });
});

describe("view 2, convergence and forced co-production", () => {
  it("the cracker's slate: every co-product forced, the target marked, the shares bands", () => {
    const html = render(createElement(ForcedPanel, { initialRoute: "naphthaSteamCracking" }));
    expect(html).toContain('data-output="ethylene"');
    expect(html.match(/data-forced="yes"/g)!.length).toBe(5);
    expect(html.match(/data-forced="no"/g)!.length).toBe(1);
    expect(textOf(html)).toContain("target");
    expect(html).toContain('data-band-kind="assumed"');
  });

  it("the Hock cleavage: the acetone is a point, not a band, and not an estimate", () => {
    const html = render(createElement(ForcedPanel, { initialRoute: "hockCleavage" }));
    expect(html).toContain('data-output="acetone"');
    expect(html).toContain('data-band-kind="stoichiometry"');
    expect(textOf(html)).toContain("0.617");
  });

  it("a root's dependants are counted from the records", () => {
    const html = render(createElement(ConvergencePanel, { initialSubstance: "ethylene" }));
    const d = downstream(G, "ethylene");
    expect(textOf(html)).toContain(`${d.reached.length} substances are reachable from ethylene`);
    // the IEA volume is shown with its source and licence
    const nh3 = render(createElement(ConvergencePanel, { initialSubstance: "NH3" }));
    expect(textOf(nh3)).toMatch(/185 Mt\/yr/);
    expect(textOf(nh3)).toContain("ccBy4");
  });
});

describe("view 3, the tree of 2050", () => {
  it("the overview names, for every root, how it is replaced -- and sulfuric acid is not", () => {
    const html = render(createElement(TreeOf2050Panel));
    for (const r of G.roots) expect(html).toContain(`data-root-replacement="${r.name}"`);
    const how = (name: string): string =>
      replacement(rootRoutes(G, G.roots.find((r) => r.name === name)!));
    expect(how("syngas")).toBe("root");
    expect(how("ethylene")).toBe("root");
    expect(how("ammonia")).toBe("feeder");
    expect(how("sulfuricAcid")).toBe("none");
    expect(html).toContain('data-replacement="none"');
    // benzene is only yielded by the lignin route, which is built for phenol
    expect(how("benzene")).toBe("yield");
  });

  it("the ammonia root shows the unchanged edge and the replaced feeder", () => {
    const html = render(createElement(TreeOf2050Panel, { initialRoot: "ammonia" }));
    expect(html).toContain('data-route-card="ammoniaSynthesis"');
    expect(html).toContain("data-no-transition");
    expect(html).toContain("data-feeders");
    expect(textOf(html)).toContain("waterElectrolysis");
  });

  it("shows hydrogen per carbon from the stoichiometry and the origin of every energy figure", () => {
    const html = render(createElement(TreeOf2050Panel, { initialRoot: "syngas" }));
    expect(html).toContain('data-route-card="CO2toMethanol"');
    expect(html).toContain('data-h2-per-carbon="3"');
    expect(textOf(html)).toContain("H2 per carbon: 3.00 (consumed)");
    // the electrolyser's kWh/kg is the curator's estimate, drawn as one
    expect(html).toMatch(/data-energy-origin="assumed"/);
    const nh3 = render(createElement(TreeOf2050Panel, { initialRoot: "ammonia" }));
    expect(nh3).toMatch(/data-energy-origin="literature"/);
    expect(textOf(nh3)).toContain("read from");
  });
});

describe("the lesson says what the records say", () => {
  const stepText = (n: number): string => TREE_STEPS.find((s) => s.n === n)!.body;

  it("the opening paragraph: seven organic roots and four inorganic ones, eleven in all", () => {
    expect(G.roots.filter((r) => r.group === "organic").length).toBe(7);
    expect(G.roots.filter((r) => r.group === "inorganic").length).toBe(4);
    expect(TREE_OPENING).toContain("eleven roots");
    expect(TREE_OPENING).toContain("seven organic");
    expect(TREE_OPENING).toContain("four inorganic");
  });

  it("step 4: the balanced VCM plant is a declared cycle", () => {
    expect(G.routeByName.get("ethyleneOxychlorination")!.cycle).not.toBeNull();
    expect(stepText(4)).toContain("declared cycle");
  });

  it("step 5: the cleavage forms phenol and acetone one to one, and nothing else", () => {
    const hock = G.routeByName.get("hockCleavage")!;
    expect(hock.stoichiometry.map((t) => [t.component, t.nu]))
      .toEqual([["cumeneHydroperoxide", -1], ["phenol", 1], ["acetone", 1]]);
    expect(stepText(5)).toContain("one mole of phenol and one mole of acetone");
    // the problem quotes 0.617 kg acetone per kg phenol and 123 kt/yr for 200 kt/yr
    expect(58.08 / 94.11124).toBeCloseTo(0.617, 3);
    expect(200 * 58.08 / 94.11124).toBeCloseTo(123, 0);
    expect(TREE_QUIZ.find((q) => q.id === "forced-acetone")!.feedback).toContain("0.617");
  });

  it("step 6: ethylene's dependants include what the step names", () => {
    const names = downstream(G, "ethylene").reached.map((x) => x.substance);
    for (const s of ["polyethylene", "PVC", "polystyrene", "PET", "vinylAcetate"])
      expect(names, s).toContain(s);
  });

  it("step 7: CO2 to methanol 3, CO2 to methane 4, the reverse shift 1; toluene releases H2", () => {
    const h = (n: string): number | null => h2PerCarbon(G, G.routeByName.get(n)!);
    expect([h("CO2toMethanol"), h("CO2methanation"), h("reverseWaterGasShift")]).toEqual([3, 4, 1]);
    expect(h("MTAtoluene")!).toBeLessThan(0);
    expect(stepText(7)).toMatch(/three, CO\\\(_2\\\) to methane four, the reverse\s+water-gas shift one/);
    // 2 CO2 + 6 H2 -> C2H5OH + 3 H2O: balanced, and 6 / (1 x 2) = 3
    const q = TREE_QUIZ.find((x) => x.id === "h2-per-carbon")!;
    expect(q.options[q.correct]).toBe("3");
    expect(6 / (1 * 2)).toBe(3);
    // C: 2 = 2; H: 12 = 6 + 6; O: 4 = 1 + 3
    expect([2 * 1, 6 * 2, 2 * 2]).toEqual([2, 12, 4]);
  });

  it("step 8: the ammonia edge is written once", () => {
    expect(routesTo(G, "NH3").map((r) => r.name)).toEqual(["ammoniaSynthesis"]);
    expect(routesTo(G, "H2").some((r) => r.era === "transition")).toBe(true);
  });

  it("step 9: every yield band is assumed; only the IEA's figures are literature", () => {
    const c = census(G);
    expect(c.bands.yieldSlateAssumed).toBe(c.bands.yields + c.bands.slates);
    expect(c.bands.energyAssumed + c.bands.literature).toBe(c.bands.energies);
    for (const r of G.routes) if (r.yield) expect(r.yield.origin).toBe("assumed");
    expect(c.bands.literature).toBe(4);
    expect(stepText(9)).toContain("IEA");
  });
});

describe("the depth layout", () => {
  it("puts the product on the right and its raw materials to the left, every box once", () => {
    const d = depthTree(G, "PVC", {});
    const pos = layoutDepth(d.top);
    expect(Object.keys(pos).length).toBe(d.nodes.length);
    const xTop = pos[d.top.key]!.x;
    for (const n of d.nodes) expect(pos[n.key]!.x).toBeLessThanOrEqual(xTop);
    for (const n of d.nodes)
      for (const ch of n.children) expect(pos[ch.key]!.x).toBeLessThan(pos[n.key]!.x);
    const leaves = d.nodes.filter((n) => n.children.length === 0).map((n) => pos[n.key]!.y);
    expect(new Set(leaves).size).toBe(leaves.length);
  });
});


describe("the problems: each answer is recomputed from the records or from hand arithmetic", () => {
  const q = (id: string) => TREE_QUIZ.find((x) => x.id === id)!;
  it("every correct option is a different position across the set (no pattern to guess)", () => {
    const pos = TREE_QUIZ.map((x) => x.correct);
    expect(new Set(pos).size).toBeGreaterThanOrEqual(3);
  });
  it("bands-multiply: 0.60 x 0.50 over 0.95 x 0.90 and 0.90 x 0.80", () => {
    const b = 0.6 * 0.5;
    expect(b / (0.95 * 0.9)).toBeCloseTo(0.351, 3);
    expect(b / (0.9 * 0.8)).toBeCloseTo(0.4167, 3);
    expect(q("bands-multiply").options[q("bands-multiply").correct]).toBe("0.351 to 0.417 kg/kg");
  });
  it("co2-per-methanol: the floor from the records over 0.95 is 1.45", () => {
    const co2 = G.routeByName.get("CO2toMethanol")!;
    expect(floorOf(co2, "CO2")).toBeCloseTo(44.01 / 32.042, 4);
    expect(floorOf(co2, "CO2") / 0.95).toBeCloseTo(1.4457, 3);
    expect(q("co2-per-methanol").options[q("co2-per-methanol").correct]).toBe("1.45 t");
    expect(floorOf(co2, "CO2") * 0.95).toBeCloseTo(1.30, 2);
    expect(32.042 / 44.01).toBeCloseTo(0.728, 3);
  });
  it("ammonia-hydrogen: 3 x 2.016 / (2 x 17.03) x 185 Mt/yr is 32.9 Mt/yr", () => {
    const nh3 = G.routeByName.get("ammoniaSynthesis")!;
    expect(floorOf(nh3, "H2")).toBeCloseTo(0.1776, 4);
    expect(floorOf(nh3, "H2") * 185).toBeCloseTo(32.85, 1);
    expect(q("ammonia-hydrogen").options[q("ammonia-hydrogen").correct]).toBe("32.9 Mt/yr");
  });
});

describe("the worked examples", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TreeOfChemistryTool)));
  const text = textOf(html);
  it("are headed 'Example n.' in order", () => {
    for (let n = 1; n <= 8; n++) expect(html).toContain(`data-example="${n}"`);
    const at = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => text.indexOf(`Example ${n}.`));
    for (const a of at) expect(a).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it("Example 1: each element of both routes sums to zero over the species", () => {
    for (const name of ["CO2toMethanol", "hockCleavage"]) {
      const rt = G.routeByName.get(name)!;
      for (const el of ["C", "H", "O"]) {
        const sum = rt.stoichiometry.reduce((a, s) => a + s.nu * (parseFormulaOf(s.component)[el] ?? 0), 0);
        expect(sum, `${name} ${el}`).toBe(0);
      }
    }
    expect(html).toContain('data-balance="CO2toMethanol"');
  });
  it("Example 2: floors of CO2 and H2 per kg of methanol, band from the record", () => {
    const co2 = G.routeByName.get("CO2toMethanol")!;
    expect(floorOf(co2, "H2")).toBeCloseTo(3 * 2.016 / 32.042, 4);
    expect(html).toContain('data-floor="CO2"');
    expect(text).toMatch(/1\.42 to 1\.53 kg\/kg/);
  });
  it("Example 3: waits for the engine, with the rows of the four species and the records' side filled", () => {
    for (const c of ["CO2", "H2", "methanol", "water"]) expect(html).toContain(`data-engine-species="${c}"`);
    expect(html).toContain('data-engine-eta=""');
    expect(html).toContain('data-engine-closure=""');
    expect(text).toContain("conversion reactor on carbon dioxide and hydrogen");
    // the record's side of the comparison is the page's own arithmetic
    expect(text).toContain(floorOf(G.routeByName.get("CO2toMethanol")!, "CO2").toFixed(4));
  });
  it("Example 4: the product of the edges of the PVC chain equals the depth total", () => {
    const d = depthTree(G, "PVC", {});
    const eth = d.totals.find((t) => t.substance === "ethylene")!;
    const chainEdges = d.nodes.filter((n) => n.edge !== null && ["vinylChloride", "Dichloroethane", "ethylene"].includes(n.substance));
    const lo = chainEdges.reduce((a, n) => a * n.edge!.kgPerKgTarget.lo, 1);
    const hi = chainEdges.reduce((a, n) => a * n.edge!.kgPerKgTarget.hi, 1);
    expect(lo).toBeCloseTo(eth.need.lo, 6);
    expect(hi).toBeCloseTo(eth.need.hi, 6);
    expect(html).toContain("data-chain-product");
  });
  it("Example 5: 0.617 kg of acetone per kg of phenol", () => {
    expect(text).toMatch(/= 0\.617 kg of acetone per kilogram of phenol/);
  });
  it("Example 7: the four hydrogen-per-carbon values", () => {
    const h = (n: string): number | null => h2PerCarbon(G, G.routeByName.get(n)!);
    expect([h("CO2toMethanol"), h("CO2methanation"), h("reverseWaterGasShift")]).toEqual([3, 4, 1]);
    for (const n of ["CO2toMethanol", "CO2methanation", "reverseWaterGasShift", "MTAtoluene"])
      expect(html).toContain(`data-h2-route="${n}"`);
  });
  it("Example 8: the floor of hydrogen for the IEA's ammonia volume, as an order of magnitude", () => {
    expect(text).toMatch(/at least 32\.9 Mt\/yr of hydrogen/);
    expect(text).toMatch(/is 47 % of that figure/);
    expect(G.volumes.find((v) => v.substances.includes("NH3"))!.value).toBe(185);
    expect(G.volumes.find((v) => v.substances.includes("H2"))!.value).toBe(70);
  });
});

describe("the tone: no user-visible string addresses the reader", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(TreeOfChemistryTool)));
  const strings = [
    TREE_OPENING,
    ...TREE_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.derivation ?? []).map((d) => d.step)]),
    ...TREE_LIMITS.flatMap((l) => [l.title, l.body]),
    ...TREE_QUIZ.flatMap((x) => [x.q, ...x.options, x.feedback]),
    //  React Flow's default a11y descriptions are drawn by a server render before the
    //  store receives `ariaLabelConfig` (DEPTH_ARIA restates them in the browser).
    textOf(html).replace(/Press enter or space to select.*?cancel\./g, ""),
  ];
  it("has no 'you' or 'your' in the lesson strings or the rendered text", () => {
    for (const s of strings) expect(s).not.toMatch(/\byou(r|rs|rself)?\b/i);
  });
  it("opens no sentence with a coaching imperative", () => {
    for (const s of strings) expect(s).not.toMatch(/(^|\. )(Pick|Click|Try|Notice|Watch|Imagine|Raise|Choose|Read the)\b/);
  });
  it("section titles name a quantity or a method, not a slogan", () => {
    for (const s of TREE_STEPS) expect(s.title).not.toMatch(/[?!]/);
    expect(TREE_STEPS.map((s) => s.title)).not.toContain("The transition replaces the roots, not the leaves");
  });
});

function parseFormulaOf(name: string): { [el: string]: number } {
  const f = G.byName.get(name)?.formula ?? "";
  const out: { [el: string]: number } = {};
  for (const m of f.split(/\s/)[0]!.matchAll(/([A-Z][a-z]?)(\d*)/g))
    out[m[1]!] = (out[m[1]!] ?? 0) + (m[2] ? Number(m[2]) : 1);
  return out;
}
