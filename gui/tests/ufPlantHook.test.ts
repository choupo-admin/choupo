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
  What the plant room shows for each answer of the browser's engine (C709).

  The run mechanics are replaced by one answer at a time: the native recordings of
  tests/fixtures/ufPlant/, a failure, a run still going, a result that belongs to
  other inputs.  The defect this guards: a page that goes on showing the recorded
  run as if it followed the controls, or the numbers of the inputs before.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const answer = vi.hoisted(() => ({ now: { result: null, err: null, busy: false, log: null } as Record<string, unknown>, asked: 0 }));
vi.mock("../src/case/methodRun.js", async (load) => ({
  ...(await load<Record<string, unknown>>()),
  useCaseFilesRun: (build: unknown) => { if (build) answer.asked++; return answer.now; },
}));

import { ENGINE_PLANT } from "../src/ui/methods/experiments/ufPlantEngine.js";
import { RECORDED_INPUTS, declaredArea, useUfPlantEngine, type LiveInputs, type UfPlantEngine } from "../src/ui/methods/experiments/ufPlantLive.js";

const result = (n: string): unknown => {
  const L = readFileSync(join(__dirname, "fixtures/ufPlant", `${n}.csv`), "utf8").trim().split("\n").map((l) => l.split(","));
  const t = L.slice(1).map((c) => Number(c[0]));
  const vars = Object.fromEntries(L[0]!.slice(1).map((k, j) => [k, L.slice(1).map((c) => Number(c[j + 1]))]));
  return { status: "done", trajectory: { t, vars }, kpis: { retentate: JSON.parse(readFileSync(join(__dirname, "fixtures/ufPlant", `${n}.kpis.json`), "utf8")) as unknown } };
};
const ask = (i: LiveInputs | null): UfPlantEngine => {
  let out: UfPlantEngine | null = null;
  renderToStaticMarkup(createElement(() => { out = useUfPlantEngine(i); return null; }));
  return out!;
};
const at60: LiveInputs = { ...RECORDED_INPUTS, CD_gL: 60, area_m2: declaredArea(60, 20, 8) };
const idle = { result: null, err: null, busy: false, log: null };

describe("the plant room's answer", () => {
  beforeEach(() => { answer.now = idle; answer.asked = 0; });

  it("before any answer: the recorded run at the shipped inputs, nothing at others", () => {
    expect(ask(RECORDED_INPUTS)).toMatchObject({ state: "recorded", run: ENGINE_PLANT, err: null });
    expect(ask(at60)).toMatchObject({ state: "running", run: null });
  });
  it("an answer to these inputs is shown live, with their C_D", () => {
    answer.now = { ...idle, result: result("cd60") };
    const e = ask(at60);
    expect(e.state).toBe("live");
    expect(e.inputs).toBe(at60);
    expect(e.run!.V_r_L).toBeCloseTo(83.343, 2);
    answer.now = { ...idle, result: result("shipped") };
    expect(ask(RECORDED_INPUTS).state).toBe("live");
  });
  it("an answer to other inputs is not shown", () => {
    answer.now = { ...idle, result: result("shipped") };
    expect(ask(at60)).toMatchObject({ state: "running", run: null });
  });
  it("an engine that does not know the recipe key: the recorded run, its own inputs, one sentence", () => {
    answer.now = { ...idle, err: "choupoBatch did not finish: ERROR: BatchUnitOperation 'retentate' (type batchDiafilter): does not accept runtime parameter 'diafiltrateRatio'" };
    const e = ask(at60);
    expect(e).toMatchObject({ state: "recordedOnly", run: ENGINE_PLANT, inputs: RECORDED_INPUTS });
    expect(e.origin.mode).toBe("recorded");
    expect(e.err).toContain("does not follow the controls");
  });
  it("inputs that cannot concentrate are refused before any run", () => {
    const e = ask({ ...at60, sievePEG: 0.05 });
    expect(e).toMatchObject({ state: "error", run: null });
    expect(e.err).toContain("the gel law gives zero flux there");
    expect(answer.asked).toBe(0);
    expect(ask(null)).toMatchObject({ state: "error", run: null, inputs: null });
  });
});
