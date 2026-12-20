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
  entryCaveatSentence.test.ts -- the sentence on the caveat line of the entry
  pages of Drying, Thermodynamics and Reactors (C674).

  The frame draws "The engine flagged N caveats" above every EduTool
  (EngineCaveats.tsx).  On the three entry pages the opening says what the
  line holds and which of the page's numbers it can touch.  That sentence is
  held to the engine's own list: tests/fixtures/entryPageCaveats.json is the
  end-of-run caveat block of one native run of each witness case the page
  runs.  The defect caught: a witness changed so that the engine flags a law
  the sentence never names, or a law the sentence names that no run flags.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { BALANCE_OPENING } from "../src/ui/methods/dryingBalanceLesson.js";
import { SYSTEM_OPENING } from "../src/ui/methods/thermodynamicSystemLesson.js";
import { REACTOR_OPENING } from "../src/ui/methods/reactorBalancesLesson.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REC = JSON.parse(readFileSync(join(HERE, "fixtures", "entryPageCaveats.json"), "utf-8")) as {
  pages: Record<string, Record<string, { group: string; line: string }[]>>;
};

/** The kinds of flagged law, by the words of the engine's own line. */
const KINDS: readonly { id: string; test: RegExp }[] = [
  { id: "vapour-pressure-above-Tc", test: /vapour pressure requested at T = [\d.]+ K, ABOVE/ },
  { id: "saturation-window", test: /defines the saturation curve of '\w+' on [\d.]+ \.\. [\d.]+ K only|above the IF97 saturation window/ },
  { id: "heat-capacity-range", test: /integrated from [\d.]+ K to [\d.]+ K, a path that LEAVES its declared Trange/ },
  { id: "synthetic-substance", test: /provenance source synthetic/ },
];
const validityLines = (page: string): { w: string; line: string }[] =>
  Object.entries(REC.pages[page]!).flatMap(([w, rows]) =>
    rows.filter((r) => r.group === "EXTRAPOLATIONS AND VALIDITY" || r.group === "UNVERIFIED DATA").map((r) => ({ w, line: r.line })));
const kindsOf = (page: string): Set<string> => {
  const out = new Set<string>();
  for (const { w, line } of validityLines(page)) {
    const k = KINDS.find((x) => x.test.test(line));
    expect(k, `${page}/${w}: a flagged line of no kind the sentence names: ${line.slice(0, 120)}`).toBeDefined();
    out.add(k!.id);
  }
  return out;
};
const componentsOf = (page: string, kind: string): Set<string> => {
  const out = new Set<string>();
  const k = KINDS.find((x) => x.id === kind)!;
  for (const { line } of validityLines(page)) if (k.test.test(line)) { const m = /component '(\w+)'/.exec(line); if (m) out.add(m[1]!); }
  return out;
};

describe("the caveat line and its sentence on the three entry pages", () => {
  it("the frame's line is the one the sentences speak of", () => {
    const src = readFileSync(join(HERE, "..", "src", "ui", "methods", "EngineCaveats.tsx"), "utf-8");
    expect(src).toContain("The engine flagged");
    expect(src).toContain("about a model used outside its validity");
  });
  it("every recorded caveat of a witness is a kind the page's sentence names", () => {
    for (const p of Object.keys(REC.pages)) expect(kindsOf(p).size, p).toBeGreaterThan(0);
  });
  it("drying: the permanent gases above Tc and the Cp ranges of water and sucrose", () => {
    expect(kindsOf("drying-balance")).toEqual(new Set(["vapour-pressure-above-Tc", "heat-capacity-range"]));
    expect([...componentsOf("drying-balance", "vapour-pressure-above-Tc")].sort()).toEqual(["Ar", "N2", "O2"]);
    expect([...componentsOf("drying-balance", "heat-capacity-range")].sort()).toEqual(["sucrose", "water"]);
    for (const w of ["nitrogen", "oxygen", "argon", "water", "sucrose", "numerical surface", "closure"])
      expect(BALANCE_OPENING, w).toContain(w);
  });
  it("thermodynamics: the saturation law of water above its critical point and the gases of air", () => {
    expect(kindsOf("thermodynamic-system")).toEqual(new Set(["vapour-pressure-above-Tc", "saturation-window"]));
    expect([...componentsOf("thermodynamic-system", "vapour-pressure-above-Tc")].sort()).toEqual(["Ar", "N2", "O2", "water"]);
    for (const w of ["saturation law of water", "critical point", "nitrogen, oxygen and argon", "superheated steam"])
      expect(SYSTEM_OPENING, w).toContain(w);
  });
  it("reactors: heat-capacity ranges, the vapour pressures of the hydrodealkylation case, the synthetic stand-ins", () => {
    expect(kindsOf("reactor-balances")).toEqual(new Set(["vapour-pressure-above-Tc", "heat-capacity-range", "synthetic-substance"]));
    expect([...componentsOf("reactor-balances", "heat-capacity-range")].sort()).toEqual(["aceticAcid", "ethanol", "ethylAcetate"]);
    expect([...componentsOf("reactor-balances", "vapour-pressure-above-Tc")].sort()).toEqual(["CH4", "H2", "benzene", "toluene"]);
    for (const w of ["acetic acid", "ethanol", "ethyl acetate", "toluene", "benzene", "hydrogen", "methane", "synthetic stand-in", "adiabatic"])
      expect(REACTOR_OPENING, w).toContain(w);
  });
  it("the superheated inlet of the turbine witness is a single-phase feed in the recorded run", () => {
    const rec = readFileSync(join(HERE, "..", "..", "tutorials/steady/power/rankine03_wet_exhaust/expected"), "utf-8");
    expect(rec).toMatch(/^stream\s+superheatedSteam\s+T\s+773\.15\b/m);
  });
});
