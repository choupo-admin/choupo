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
  howManyPhasesCertificate -- the section "One feed judged three ways" and the
  part "Why this route and not the minimisation" of the chapter how-many-phases
  (C550 S4).  Held here:
    * the toy's floors lie under the true least values, and the three boxes of
      the worked example decide as the text says;
    * every number the page shows from the engine is READ from a log of the
      shipped case's own run (this tree's native binary), by the parsers;
    * the stored numbers of the two routes equal this tree's run of the default
      route;
    * every source line the tricks table cites holds the text it is cited for;
    * the section is a handbook: no second person, the questions stand before the
      engine's run, the part on the tricks ends the section.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { REPO } from "./witnessOutputs.js";
import { witnessOutput } from "./witnessRead.js";
import { HowManyPhasesView } from "../src/ui/methods/HowManyPhasesTool.js";
import {
  BOX_THREE_WAYS, FLASH_ROUTES, TOY_EPS, TRICKS_THREE_WAYS, parseCertificates, parseFlashProof, parseMarginal, parseSecondOrder,
  parseStabilityRoute, parseTmMin, toyBisect, toyBoxBound, toyThreshold, toyTm, toyTrueMin,
} from "../src/ui/methods/HowManyPhasesCertificateFigures.js";
import { PHASES_LIMITS, PHASES_QUIZ, PHASES_STEPS } from "../src/ui/methods/howManyPhasesLesson.js";

const BIN = "tutorials/props/thermo/stability01_ethanol_water";
const TER = "tutorials/props/thermo/stability02_water_ethanol_benzene";
const DEC = "tutorials/steady/flash/vlle08_ll_local_minimum_witness";
const RTE = "tutorials/steady/flash/vlle01_waterButanol";

describe("the toy's arithmetic by hand", () => {
  it("every floor lies under the true least value of tm on its box", () => {
    for (const [a, b] of [[0.4, 0.6], [0.7, 0.9], [0.7, 0.8], [0.8, 0.9], [0, 0.25], [0.25, 0.5], [0.95, 1]] as const)
      expect(toyBoxBound(a, b).bound, `${a}-${b}`).toBeLessThanOrEqual(toyTrueMin(a, b) + 1e-12);
  });
  it("the box with the feed is not cleared, [0.7, 0.9] is cut, [0.8, 0.9] is cleared (the text of the example)", () => {
    const thr = toyThreshold();
    expect(toyBoxBound(0.4, 0.6).bound).toBeLessThan(thr);
    expect(toyBoxBound(0.7, 0.9).bound).toBeLessThan(thr);
    expect(toyBoxBound(0.7, 0.8).bound).toBeLessThan(thr);
    expect(toyBoxBound(0.8, 0.9).bound).toBeGreaterThanOrEqual(thr);
  });
  it("the quiz question's floor of -0.098 is the floor of [0.7, 0.9]", () => {
    expect(toyBoxBound(0.7, 0.9).bound).toBeCloseTo(-0.098, 3);
    expect(PHASES_QUIZ.find((q) => q.id === "box-split")!.q).toContain("-0.098");
  });
  it("tm of the toy is zero at the feed and positive elsewhere; the bisection ends with every box cleared", () => {
    expect(Math.abs(toyTm(0.5))).toBeLessThan(1e-15);
    expect(toyTm(0.3)).toBeGreaterThan(0);
    const r = toyBisect();
    expect(r.cleared + r.cut).toBe(r.boxes.length);
    expect(r.boxes.length).toBe(2 * r.cleared - 1);   // a binary tree: leaves = cut + 1
    expect(TOY_EPS).toBe(1e-4);
  });
});

describe("the engine's certificates, read from the logs of this tree's run", () => {
  const bin = parseCertificates(witnessOutput(BIN, "log.choupoProps"));
  const ter = parseCertificates(witnessOutput(TER, "log.choupoProps"));
  it("the binary is proven stable with its boxes and budget read", () => {
    expect(bin).toHaveLength(1);
    expect(bin[0]!.verdict).toBe("PROVEN STABLE");
    expect(bin[0]!.boxes).toBeGreaterThan(0);
    expect(bin[0]!.budget).toBe(200000);
    expect(bin[0]!.feed).toMatch(/ethanol 0\.5\s+water 0\.5/);
  });
  it("the ternary pair: one feed proven stable, the decanter feed unstable with its point", () => {
    expect(ter.map((c) => c.verdict)).toEqual(["PROVEN STABLE", "UNSTABLE"]);
    expect(ter[0]!.boxes).toBeGreaterThan(bin[0]!.boxes);
    expect(ter[1]!.point!.split(",")).toHaveLength(3);
    expect(Number(ter[1]!.tmUpper)).toBeLessThan(-Number(ter[1]!.eps));
    expect(ter[1]!.feed).toMatch(/water 0\.55\s+ethanol 0\.05\s+benzene 0\.4/);
  });
  it("the unstable feed is the decanter's feed, on the same three NRTL pairs", () => {
    const flow = readFileSync(join(REPO, DEC, "0/feed"), "utf8");
    expect(flow).toMatch(/water\s+55\s+kmol\/h/);
    for (const p of ["ethanol-water", "benzene-ethanol", "benzene-water"]) {
      const num = (f: string): string[] => readFileSync(f, "utf8").split("\n")
        .filter((l) => /^\s*[a-zA-Z]+\s+[-0-9.e]+\s*;?\s*(\/\/.*)?$/.test(l)).map((l) => l.trim());
      //  The pair the certificate case READS: its own record where it carries one
      //  (benzene-ethanol, the pair fitted to boiling data alone, declared
      //  variationOf since lote 56), else the catalogue's.
      const own = join(REPO, TER, "constant/parameters/NRTL", `${p}.dat`);
      expect(num(join(REPO, DEC, "constant/parameters/NRTL", `${p}.dat`)), p)
        .toEqual(num(existsSync(own) ? own : join(REPO, "data/standards/parameters/NRTL", `${p}.dat`)));
    }
  });
});

describe("the decanter feed judged by starts and by second order", () => {
  const log = witnessOutput(DEC, "log.choupoSolve");
  const so = parseSecondOrder(log)!;
  it("the second-order line is read whole", () => {
    expect(so).not.toBeNull();
    expect(so.probes).toBe(4);
    expect(so.minima.length).toBeGreaterThanOrEqual(1);
    expect(Number(so.tmAfterFinish)).toBeLessThanOrEqual(Number(so.tmBySubstitution) + 1e-12);
    expect(parseTmMin(log)!.verdict).toBe("YES");
  });
  it("the lowest tm of the converged search is lower than the certificate's exhibited bound", () => {
    const cert = parseCertificates(witnessOutput(TER, "log.choupoProps"))[1]!;
    expect(Number(so.tmAfterFinish)).toBeLessThan(Number(cert.tmUpper));
  });
  it("the published liquids are marginal, and the flash proves them by default on its own threshold (C655)", () => {
    const m = parseMarginal(log)!;
    expect(m).not.toBeNull();
    expect(Number(m.tm)).toBeLessThan(-1e-8);
    expect(Number(m.tm)).toBeGreaterThan(-1e-3);
    expect(readFileSync(join(REPO, DEC, "system/flowsheetDict"), "utf8")).not.toMatch(/certifyLiquids/);
    const p = parseFlashProof(log);
    if (p) { expect(p.verdict).toBe("PROVEN STABLE"); expect(Number(p.eps)).toBeCloseTo(-1e-3, 12); }
  });
});

describe("the two routes of the flash", () => {
  it("the stored numbers of the default route equal this tree's run", () => {
    const r = parseStabilityRoute(witnessOutput(RTE, "log.choupoSolve"))!;
    const a = FLASH_ROUTES.stability;
    expect(r.probes).toBe(a.probes);
    expect(r.substitutionSteps).toBe(a.substitutionSteps);
    expect(r.testNewton).toBe(a.testNewton);
    expect(r.splitNewton).toBe(a.splitNewton);
    expect(r.gSplit).toBe(a.gSplit);
    expect(Number(r.residualAtVerification)).toBeLessThan(1e-12);
  });
  it("the case is the one the table names, and shipped without the minimization word", () => {
    expect(FLASH_ROUTES.case).toBe("steady/flash/vlle01_waterButanol");
    expect(readFileSync(join(REPO, RTE, "system/flowsheetDict"), "utf8")).not.toMatch(/gibbsMinimisation/);
    expect(FLASH_ROUTES.minimisation.gSplit).toBe(FLASH_ROUTES.stability.gSplit);
  });
});

describe("every file:line the section cites lands on what it claims", () => {
  const CLAIMS: Record<string, [string, number, number | undefined, string | RegExp]> = {
    "IsothermalFlash.cpp:1146-1149": ["src/unitOperations/flash/IsothermalFlash.cpp", 1146, 1149, /falling back to the Gibbs/],
    "StabilityTest.cpp:809-811": ["src/solver/StabilityTest.cpp", 809, 811, /second-order tm/],
    "IsothermalFlash.cpp:1138": ["src/unitOperations/flash/IsothermalFlash.cpp", 1138, undefined, "secondOrderWorkLine"],
    "StabilityTest.cpp:531-549": ["src/solver/StabilityTest.cpp", 531, 549, /bias = 0\.99[\s\S]*0\.05/],
    "StabilityTest.cpp:156-161": ["src/solver/StabilityTest.cpp", 156, 161, /lowest tm visited/],
    "IsothermalFlash.cpp:826-833": ["src/unitOperations/flash/IsothermalFlash.cpp", 826, 833, /tm_min[\s\S]*unstable = [\s\S]*MARGINAL/],
    "IsothermalFlash.cpp:832-833": ["src/unitOperations/flash/IsothermalFlash.cpp", 832, 833, /stab\.marginal[\s\S]*MARGINAL/],
    "IsothermalFlash.cpp:519-526": ["src/unitOperations/flash/IsothermalFlash.cpp", 519, 526, /published liquid is marginal/],
    "StabilityTest.H:264-275": ["src/solver/StabilityTest.H", 264, 275, /tmMarginalFloor[\s\S]*tmMarginalDistinct/],
    "StabilityTest.cpp:585-590": ["src/solver/StabilityTest.cpp", 585, 590, /tmMarginalDistinct/],
    "IsothermalFlash.cpp:821-822": ["src/unitOperations/flash/IsothermalFlash.cpp", 821, 822, /michelsenTPD[\s\S]*100, 1\.0e-6/],
    "StabilityTest.cpp:235-243": ["src/solver/StabilityTest.cpp", 235, 243, /ssTol/],
    "StabilityTest.cpp:809-827": ["src/solver/StabilityTest.cpp", 809, 827, /Newton iterations[\s\S]*saddles/],
    "StabilityTest.cpp:382-416": ["src/solver/StabilityTest.cpp", 382, 416, /The restricted step[\s\S]*lambda = /],
    "StabilityTest.cpp:374": ["src/solver/StabilityTest.cpp", 374, undefined, "gTol"],
    "StabilityTest.cpp:373-379": ["src/solver/StabilityTest.cpp", 373, 379, /positiveDefinite = choleskySolve/],
    "StabilityTest.H:92-96": ["src/solver/StabilityTest.H", 92, 96, /TRAJECTORY MINIMUM/],
    "StabilityTest.cpp:826-827": ["src/solver/StabilityTest.cpp", 826, 827, /by substitution, %\.6e after the finish/],
    "StabilityTest.H:97-99": ["src/solver/StabilityTest.H", 97, 99, /REFUSED as a result/],
    "StabilityTest.cpp:493-494": ["src/solver/StabilityTest.cpp", 493, 494, /refusedTrivial[\s\S]*saddles/],
    "StabilityCertificateOp.cpp:97-98": ["src/propertyOps/StabilityCertificateOp.cpp", 97, 98, /declared: eps/],
    "StabilityCertificate.cpp:326-357": ["src/solver/StabilityCertificate.cpp", 326, 357, /boxes of [\s\S]*proven for/],
    "StabilityCertificate.cpp:393-397": ["src/solver/StabilityCertificate.cpp", 393, 397, /thr is -ln\(1 \+ eps\) rounded UP[\s\S]*log1p/],
    "StabilityCertificate.H:114": ["src/solver/StabilityCertificate.H", 114, undefined, "scalar eps = 1.0e-4"],
    "StabilityCertificate.H:42-52": ["src/solver/StabilityCertificate.H", 42, 52, /1 - exp\(-D\(y\)\)/],
    "StabilityCertificate.cpp:360-366": ["src/solver/StabilityCertificate.cpp", 360, 366, /assumptions of the proof[\s\S]*ASSUMED/],
    "StabilityCertificateOp.cpp:100": ["src/propertyOps/StabilityCertificateOp.cpp", 100, undefined, "assumptions()"],
    "core/Interval.H:40-45": ["src/core/Interval.H", 40, 45, /ASSUMED/],
    "StabilityCertificate.cpp:170-183": ["src/solver/StabilityCertificate.cpp", 170, 183, /Natural extension of D[\s\S]*term\(y\[i\]/],
    "StabilityCertificate.cpp:111-123": ["src/solver/StabilityCertificate.cpp", 111, 123, /if \(face\) return partialCentred[\s\S]*Mean-value form on the simplex/],
    "StabilityCertificate.cpp:264-273": ["src/solver/StabilityCertificate.cpp", 264, 273, /0\.5 \* z\[dep\]/],
    "StabilityCertificate.cpp:140-168": ["src/solver/StabilityCertificate.cpp", 140, 168, /bool partialCentred[\s\S]*!\(y\[n - 1\]\.lo > 0\.0\)/],
    "StabilityCertificate.cpp:185-200": ["src/solver/StabilityCertificate.cpp", 185, 200, /static Interval term[\s\S]*iexp\(Interval\(-1\.0\)/],
    "StabilityCertificate.cpp:407-408": ["src/solver/StabilityCertificate.cpp", 407, 408, /breadthFirst[\s\S]*pop_back/],
    "StabilityCertificate.cpp:433": ["src/solver/StabilityCertificate.cpp", 433, undefined, "opt.minWidth"],
    "StabilityCertificate.H:114-124": ["src/solver/StabilityCertificate.H", 114, 124, /maxBoxes[\s\S]*minWidth[\s\S]*breadthFirst/],
    "StabilityCertificateOp.cpp:103-106": ["src/propertyOps/StabilityCertificateOp.cpp", 103, 106, /exhibited composition/],
    "StabilityCertificate.cpp:413-422": ["src/solver/StabilityCertificate.cpp", 413, 422, /Dc\.hi < thrDn[\s\S]*StabilityVerdict::Unstable/],
    "StabilityCertificateOp.cpp:88-90": ["src/propertyOps/StabilityCertificateOp.cpp", 88, 90, /NotCertifiable/],
    "StabilityCertificate.cpp:282-300": ["src/solver/StabilityCertificate.cpp", 282, 300, /std::string feedRefusal[\s\S]*z <= 0/],
    "NRTL.cpp:650-655": ["src/thermo/activityCoefficient/NRTL.cpp", 650, 655, /no interval/],
  };
  const tsx = readFileSync(join(REPO, "gui/src/ui/methods/HowManyPhasesCertificateFigures.tsx"), "utf8");
  const cited = new Set([...tsx.matchAll(/\b((?:core\/)?(?:IsothermalFlash|StabilityTest|StabilityCertificate|StabilityCertificateOp|NRTL)\.(?:cpp|H)|core\/Interval\.H):(\d+)(?:-(\d+))?/g)]
    .map((m) => `${m[1]}:${m[2]}${m[3] ? `-${m[3]}` : ""}`));
  it("no citation is left without a claim, and no claim is left without a citation", () => {
    for (const c of cited) expect(CLAIMS[c], `uncovered citation ${c}`).toBeDefined();
    for (const c of Object.keys(CLAIMS)) expect(cited.has(c), `claim ${c} is no longer cited`).toBe(true);
  });
  it.each(Object.entries(CLAIMS))("%s", (_c, [rel, a, b, want]) => {
    const text = readFileSync(join(REPO, rel), "utf8").split("\n").slice(a - 1, b ?? a).join("\n");
    if (typeof want === "string") expect(text).toContain(want);
    else expect(text).toMatch(want);
  });
  it("every row of the table names a log line or says that none announces it", () => {
    for (const t of TRICKS_THREE_WAYS) expect(t.log, t.name).toMatch(/\.(cpp|H):\d+|no log line/);
  });
});

describe("the section as drawn", () => {
  const logs = {
    binary: witnessOutput(BIN, "log.choupoProps"), ternary: witnessOutput(TER, "log.choupoProps"),
    decanter: witnessOutput(DEC, "log.choupoSolve"),
  };
  const routeLog = witnessOutput(RTE, "log.choupoSolve");
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(HowManyPhasesView, { d: null, log: null, busy: false, err: null, ran: true, certRuns: logs, routeLog })));
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  it("shows the verdicts, the three judgments and the marginal liquid from the logs", () => {
    expect(html).toContain("data-cert-table");
    expect(html).toContain("data-three-ways");
    expect(html).toContain("data-marginal");
    for (const w of ["PROVEN STABLE", "UNSTABLE"]) expect(text).toContain(w);
    expect(html).toContain('data-example="7"');
    expect(html).toContain('data-example="by-hand"');
    expect(html).toContain("data-flash-routes");
    expect(html).toContain("data-flash-live");
  });
  it("the plain words come first and the questions stand before the engine's run; the tricks end the section", () => {
    const i = (s: string): number => text.indexOf(s);
    expect(i("In plain words: a field with a hole")).toBeGreaterThan(-1);
    expect(i("In plain words: a field with a hole")).toBeLessThan(i("Worked by hand"));
    expect(i("Worked by hand")).toBeLessThan(i(PHASES_QUIZ.find((q) => q.id === "search-vs-proof")!.q));
    expect(i(PHASES_QUIZ.find((q) => q.id === "exhibit-not-lowest")!.q)).toBeLessThan(i("Example 7."));
    expect(i("Example 7.")).toBeLessThan(i("The tricks nobody mentions"));
    expect(i("The tricks nobody mentions")).toBeLessThan(i("Liquid-liquid flash from the stability test"));
    expect(i("Why this route and not the minimization")).toBeGreaterThan(i("Example 8."));
    expect(text).not.toContain("nobody tells");
    expect(html.split("data-four-sentences=").length - 1).toBe(2 + 0);
  });
  it("the section's strings address no reader and open no limit with an absence", () => {
    const prose = [text, ...BOX_THREE_WAYS, ...TRICKS_THREE_WAYS.flatMap((t) => [t.what, t.why, t.hides, t.log]),
      ...PHASES_STEPS.flatMap((s) => [s.body]), ...PHASES_LIMITS.flatMap((l) => [l.title, l.body])].join("\n");
    expect(prose).not.toMatch(/\b(you|your|yours)\b/i);
    expect(PHASES_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
