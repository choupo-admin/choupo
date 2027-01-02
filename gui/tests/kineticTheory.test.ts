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
  kineticTheory -- the chapter `kinetic-theory` (BACKLOG C1088).  Defects it
  would have caught: a moving drawing whose discs overlap or leave the box
  because the replay reads a flight wrongly; a hand example that disagrees with
  the engine beside it; a second mean speed in the neighbor chapter; a check
  line printed for a simulation that left its band; a drawing that starts by
  itself.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ComponentType } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import * as D from "../src/ui/methods/diffusionFilmsFacts.js";
import * as F from "../src/ui/methods/kineticTheoryFacts.js";
import { KINETIC_ENGINE_SOURCES, KINETIC_LIMITS, KINETIC_OPENING, KINETIC_STEPS } from "../src/ui/methods/kineticTheoryLesson.js";
import { KINETIC_QUIZ } from "../src/ui/methods/kineticTheoryQuiz.js";
import { KineticTheoryTool } from "../src/ui/methods/KineticTheoryTool.js";
import { LOADERS, crossings, decode, flights, layers, loadCollision, replay, wallHits, type LoopName } from "../src/ui/methods/kineticTheoryReplay.js";
import { ORIGIN_KINDS, ORIGIN_MEANING, ORIGIN_WORDS } from "../src/ui/methods/originKinds.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = join(import.meta.dirname, "..", ".."), read = (p: string): string => readFileSync(join(REPO, p), "utf8");
const page = renderToStaticMarkup(createElement(MantineProvider, null, createElement(KineticTheoryTool as ComponentType)));
const NAMES = Object.keys(LOADERS) as LoopName[];
/** A fixed sequence of numbers between 0 and 1, so that a failure can be repeated. */
function* sequence(): Generator<number> { let s = 20261227; for (;;) { s = (s * 1103515245 + 12345) % 2147483648; yield s / 2147483648; } }

describe("the replay of the recordings", () => {
  for (const name of NAMES) {
    it(`${name}: at 50 instants no two discs overlap and none leaves the box`, async () => {
      const L = decode(await LOADERS[name]()), at = replay(L), p = new Float64Array(4 * L.N), r = sequence();
      for (let k = 0; k < 50; k++) {
        at(r.next().value * L.end, p); let nearest = Infinity;
        for (let i = 0; i < L.N; i++) {
          const x = p[4 * i]!, y = p[4 * i + 1]!;
          expect(y).toBeGreaterThan(0.45); expect(y).toBeLessThan(L.Ly - 0.45);
          if (!L.periodic) { expect(x).toBeGreaterThan(0.45); expect(x).toBeLessThan(L.Lx - 0.45); } else { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(L.Lx); }
          for (let j = i + 1; j < L.N; j++) { let dx = Math.abs(x - p[4 * j]!); if (L.periodic) dx = Math.min(dx, L.Lx - dx); nearest = Math.min(nearest, Math.hypot(dx, y - p[4 * j + 1]!)); }
        }
        expect(nearest).toBeGreaterThan(0.95);
      }
    });
  }
  it("a jump back gives the same picture as a run forward", async () => {
    const L = decode(await LOADERS.pathMid()), a = new Float64Array(4 * L.N), b = new Float64Array(4 * L.N), f = replay(L), g = replay(L);
    for (let t = 0; t < 60; t += 0.7) f(t, a); f(100, a); f(31.7, a); g(31.7, b); expect([...a]).toEqual([...b]);
  });
  it("the flights counted on the page are those of the recorder", async () => {
    for (const n of ["pathLow", "pathMid", "pathHigh"] as const) {
      const raw = await LOADERS[n]() as unknown as { meanFlightThisLoop: number } & Awaited<ReturnType<(typeof LOADERS)[LoopName]>>, all = flights(decode(raw));
      expect(all.reduce((s, q) => s + q.s, 0) / all.length / raw.meanFlightThisLoop).toBeCloseTo(1, 1);
    }
  });
  it("the impacts of a loop give its force, and more molecules give more of it", async () => {
    const force = async (n: LoopName): Promise<number> => { const L = decode(await LOADERS[n]()); return wallHits(L).reduce((s, h) => s + h.J, 0) / L.end; };
    const [a, b] = [await force("impactsN50"), await force("impactsN100")], raw = await LOADERS.impactsN100() as unknown as { wallForce: { thisLoop: number } };
    expect(b).toBeCloseTo(raw.wallForce.thisLoop, 2); expect(b / a).toBeGreaterThan(1.6); expect(b / a).toBeLessThan(2.5);
  });
  it("each crossing happens at mid height, and those from the fast or hot side bring more", async () => {
    for (const n of ["slabIdentity", "slabMomentum", "slabHeat"] as const) {
      const L = decode(await LOADERS[n]()), at = replay(L), p = new Float64Array(4 * L.N), list = crossings(L), mean = (up: number): number => { const q = list.filter((c) => c.up === up); return q.reduce((s, c) => s + c.c, 0) / q.length; };
      for (const c of list) { at(c.t, p); expect(Math.abs(p[4 * c.i + 1]! - L.Ly / 2)).toBeLessThan(0.05); }
      expect(mean(-1), n).toBeGreaterThan(mean(1));
    }
  });
  it("the two halves start apart and mix", async () => {
    const L = decode(await LOADERS.slabIdentity()), at = replay(L), p = new Float64Array(4 * L.N);
    const top = (t: number): number => { const [a, b] = layers(L, at(t, p), 2); expect(a!.all + b!.all).toBe(L.N); return b!.one / b!.all; };
    expect(top(0)).toBe(1); expect(top(L.end)).toBeLessThan(0.75);
  });
  it("a cold pair turns more than a hot one on every path that is not head-on", async () => {
    const c = await loadCollision();
    for (let i = 1; i < 5; i++) { const a = c.sets.map((s) => Math.abs(s.tracks[i]!.deflectionDegrees)); expect(a[0]).toBeGreaterThan(a[1]!); expect(a[1]).toBeGreaterThan(a[2]!); }
    expect(c.sets[0]!.tracks[0]!.deflectionDegrees).toBeCloseTo(180, 6);
  });
});

describe("the checks of the simulations", () => {
  it("every one is inside its band", () => {
    for (const [id, c] of Object.entries(F.CHECKS)) { const [lo, hi] = c.band as [number | null, number | null]; if (lo !== null) expect(c.inBand, id).toBeGreaterThanOrEqual(lo); if (hi !== null) expect(c.inBand, id).toBeLessThanOrEqual(hi); }
  });
  it("half the molecules have the same viscosity within its uncertainty, and twice the diffusivity", () => {
    const a = F.check("viscosity"), b = F.check("viscosityHalf");
    expect(Math.abs(a.value - b.value)).toBeLessThan(2 * Math.hypot(a.se!, b.se!));
    expect(F.check("diffusivityTwoDensities").value).toBeGreaterThan(1.9);
  });
});

describe("the hand examples and the engine", () => {
  const near = (a: number, b: number, rel: number): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel); };
  it("Chapman and Enskog by hand for all six gases", () => {
    for (const id of F.GASES) { const q = F.COLL.gases[id]; near(F.omega(q.Tstar), q.Omega, 1e-3); near(F.chapmanEnskog(F.REC[id].M, 300, F.REC[id].sigma_A, F.omega(300 / F.REC[id].epsOverK)), F.mu(id), 1e-3); }
  });
  it("both conductivities by hand", () => {
    for (const id of F.GASES) { near(F.euckenK(F.mu(id), F.REC[id].M, F.cpR(id)), F.kEucken(id), 1e-3); near(F.modifiedK(F.mu(id), F.REC[id].M, F.cpR(id)), F.kModified(id), 1e-3); }
    near(F.monatomicK(F.mu("He"), F.REC.He.M), F.kEucken("He"), 1e-3);
  });
  it("the elementary picture of nitrogen", () => {
    expect(F.N2.lambda * 1e9).toBeCloseTo(64.6, 1); expect(F.N2.v).toBeCloseTo(476.2, 1); expect(F.N2.mu / F.mu("N2")).toBeCloseTo(0.651, 3);
    near(F.N2.n * F.N2.m * F.N2.rms ** 2 / 3, 1e5, 1e-9); expect(F.FRONT.mu).toBeCloseTo(1.473, 3);
  });
  it("the deviations printed are those of the two numbers beside them", () => {
    for (const q of Object.values(F.AT25.gases)) expect(100 * (q.ChapmanEnskog / q.reference - 1)).toBeCloseTo(q.deviation_ChapmanEnskog, 1);
    for (const q of [...F.NOBLE.He, ...F.NOBLE.Ar, ...F.NOBLE.mixture]) expect(100 * (q.mu.engine / q.mu.reference - 1)).toBeCloseTo(q.mu.deviation, 1);
  });
  it("one mean speed and one gas constant for two chapters", () => { expect(D.meanSpeed).toBe(F.meanSpeed); expect(D.R).toBe(F.R); });
  it("the engine lines it cites say what it says", () => {
    for (const s of KINETIC_ENGINE_SOURCES) expect(read(s.file).split("\n")[s.line - 1], `${s.file}:${s.line}`).toContain(s.contains);
  });
});

describe("the page", () => {
  const text = page.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<annotation[\s\S]*?<\/annotation>/g, " ").replace(/<[^>]+>/g, " ");
  it("has ten sections, five moving drawings, four problems and seven questions", () => {
    expect(KINETIC_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect(page.match(/data-scheme="/g)).toHaveLength(5);
    expect(page.match(/data-problem="/g)).toHaveLength(4); expect(KINETIC_QUIZ).toHaveLength(7); expect(KINETIC_LIMITS.length).toBeGreaterThan(2);
  });
  it("nothing plays before the reader asks: every drawing opens on its Play button", () => { expect(text.match(/▶ Play/g)).toHaveLength(5); expect(text).not.toContain("Pause"); });
  it("every drawing says that it is not the engine, and carries its check", () => {
    expect(text.match(/not a result of the engine/g)).toHaveLength(5); expect(text.match(/Check of the simulation:/g)).toHaveLength(5); expect(page.match(/data-origin="simulation"/g)!.length).toBeGreaterThanOrEqual(5);
  });
  it("prints no broken number", () => { expect(text).not.toMatch(/NaN|undefined|Infinity/); });
  it("addresses nobody", () => { expect([KINETIC_OPENING, text].join(" ")).not.toMatch(/\b(you|your|yours)\b/i); });
  it("is registered with the fifth origin, which has its words", () => {
    const t = METHOD_TOOLS.find((q) => q.id === "kinetic-theory")!; expect(t.status).toBe("live"); expect(t.origins).toEqual([...ORIGIN_KINDS]);
    expect(ORIGIN_WORDS.simulation).toBe("recorded simulation"); expect(ORIGIN_MEANING.simulation).toContain("not the engine");
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${t.theory}}`); expect(read("docs/eduToolsGuide.tex")).toContain("\\label{sec:edu-kinetic-theory}");
  });
});
