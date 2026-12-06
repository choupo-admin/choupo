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
  compressorChoiceChapter -- the worked examples of the chapter "Compressor
  selection" drawn ON A SHEET, without the engine.

  WHY THIS FILE.  tests/compressorChoice.test.ts renders the page with no run
  (every example shows its dash) and reads the engine's own sheets only where a
  native build exists.  The examples' arithmetic paths (impellers per section,
  specific speed, sections against the temperature limit, the driver limit, the
  datasheet) would then be drawn for the first time in a browser.  Here the
  run hook is replaced by one that answers with the sheet TRANSCRIBED in
  tests/compressorDatasheet.test.ts (compressor1 of the staged-design witness,
  whose stage 1 the case's README works by hand), so every example draws.

  The transcription predates the chart export (C510), so the three keys it
  lacks are ADDED here in the writer's own syntax (src/io/DesignSheetWriter.cpp),
  none typed: `inletFlow_cfm` is the sheet's own Q_inlet times the engine's
  conversion, `overallRatio` the sheet's own rOverall, and `chart ( ... )` the
  `regions` table read from src/postProcessing/sizing/CompressorDesign.cpp.

  WHAT THIS CANNOT PROVE: that the sheet is what this tree's engine writes today
  (compressorDatasheet.test.ts and the witness tests hold that), nor anything
  about the make-up compressor or the two re-runs of Example 8, which get no
  run here.
\*---------------------------------------------------------------------------*/
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

//  The literal ends at a backtick alone on its line; inside it a backtick is escaped.
const TRANSCRIBED = /const SHEET = `([\s\S]*?)\n`;/.exec(readFileSync("tests/compressorDatasheet.test.ts", "utf-8"))![1]!
  .replace(/\\`/g, "`");
const num = (key: string): number => Number(new RegExp(`\\b${key}\\s+(?:\\[[^\\]]*\\]\\s+)?([0-9.e+-]+)`).exec(TRANSCRIBED)![1]);
const CPP = readFileSync("../src/postProcessing/sizing/CompressorDesign.cpp", "utf-8");
const REGIONS = [...CPP.matchAll(/^\s*\{ "(\w+)",\s+([0-9.e]+), ([0-9.e]+), ([0-9.]+), ([0-9.]+), ([0-9.]+), "([^"]+)" \},$/gm)];
const CFM_PER_M3S = Number(/cfm_per_m3s = ([0-9.]+);/.exec(CPP)![1]);
const CHART_KEYS = `    inletFlow_cfm   ${num("Q_inlet") / 3600 * CFM_PER_M3S};
    overallRatio    ${num("rOverall")};
    chart
    (
${REGIONS.map((r) => `        {
            machine     ${r[1]};
            cell        "${r[7]}";
            Qmin_cfm    ${Number(r[2])};
            Qmax_cfm    ${Number(r[3])};
            rMin        ${r[4]};
            rMaxAtQmin  ${r[5]};
            rMaxAtQmax  ${r[6]};
        }`).join("\n")}
    );
`;
const SHEET = TRANSCRIBED.replace(/(\n\s+machineBy\s+selected;\n)/, `$1${CHART_KEYS}`);

vi.mock("../src/case/methodRun.js", async (orig) => {
  const real = await orig<typeof import("../src/case/methodRun.js")>();
  return {
    ...real,
    useMethodRun: (witness: string | null) => (witness && witness.includes("compressor03")
      ? { result: { designFiles: { "design/compressor1/compressor": SHEET },
          kpis: { compressor1: { W_shaft_kW: 1500, T_in: 298.15, T_out: 694.78 } }, log: "" },
        err: null, busy: false, log: null }
      : { result: null, err: null, busy: false, log: null }),
  };
});

describe("compressor-choice: the examples drawn on the transcribed sheet", async () => {
  const { CompressorChoiceTool } = await import("../src/ui/methods/CompressorChoiceTool.js");
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(CompressorChoiceTool)));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

  it("the fixture gained its three keys, and the page draws with no NaN and no undefined", () => {
    expect(REGIONS.map((r) => r[1])).toEqual(["centrifugal", "axial", "screw", "reciprocating"]);
    expect(SHEET).not.toBe(TRANSCRIBED);
    expect(html).not.toMatch(/NaN|undefined/);
    expect(html).not.toContain("data-cc-nochart");
  });
  it("the chart is drawn on the first screen's card, and the page's rule gives the type the sheet names", () => {
    const card = html.slice(html.indexOf('data-cc-card="chart"'), html.indexOf("The chart has the actual inlet flow on the abscissa"));
    expect(card).toContain("<svg");
    expect(card).toMatch(/Selection by the engine's rule: <b>centrifugal<\/b>|Selection by the engine&#x27;s rule: <b>centrifugal<\/b>/);
    expect(text).toContain("For the air machine's own duty the engine's sheet says: “inlet 6639 cfm");
    //  Example 1: the engine's type and the page's copy of the rule agree
    const duty = html.slice(html.indexOf('data-example="1"'), html.indexOf('data-example="2"')).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(duty).toMatch(/type the engine selected centrifugal — type by the page(&#x27;|')s copy of the rule centrifugal —/);
  });
  it("the opening number is the sheet's selection", () => {
    expect(text).toMatch(/the engine selected: centrifugal, in 3 sections/);
  });
  it("Example 4: impellers per section are the sheet's, beside head over head per impeller", () => {
    expect(html).toContain('data-cc-impellers="air machine"');
    const Hi = num("headPerImpeller"), h1 = num("stage1_head");
    expect(text).toContain(`head per impeller ${(Hi / 1000).toFixed(2)} kJ/kg`);
    expect(text).toContain(`section 1: H = ${(h1 / 1000).toFixed(2)} kJ/kg; H/H_i = ${(h1 / Hi).toFixed(2)}; engine: ${num("stage1_elements")} impellers`);
  });
  it("Example 5: the specific speed at 3000 rev/min is omega sqrt(Q) / H_i^0.75 of the sheet's numbers", () => {
    const Q = num("Q_inlet") / 3600, Hi = num("headPerImpeller");
    const Ns = (2 * Math.PI * 3000 / 60) * Math.sqrt(Q) / Math.pow(Hi, 0.75);
    expect(html).toContain('data-cc-ns="1"');
    expect(text).toContain(Ns.toFixed(3));
    expect(text).toContain((8 * Ns).toFixed(3));           // proportional to the speed
  });
  it("Example 6: the engine's number of sections is the fewest the page's staging finds within the limit", () => {
    const rows = [...html.matchAll(/data-cc-sections="(\d)"[\s\S]*?<\/tr>/g)].map((m) => m[0].replace(/<[^>]+>/g, " "));
    expect(rows).toHaveLength(4);
    const within = rows.map((r) => / yes /.test(r));
    expect(within.indexOf(true) + 1).toBe(num("nStages"));
    expect(rows[num("nStages") - 1]!.replace(/&#x27;/g, "'")).toContain("(the engine's)");
  });
  it("Example 7 and Example 9: the driver rating is the sheet's, and its ratio to the shaft power is printed", () => {
    expect(html).toContain("data-cc-ceiling");
    expect(html).toContain("data-cc-datasheet");
    expect(text).toContain(`Driver rating over staged shaft power: ${(num("driverRating") / num("powerShaft")).toFixed(2)}`);
    expect([...html.matchAll(/data-cc-stage="(\d)"/g)]).toHaveLength(num("nStages"));
    expect(text).toContain("Inputs the case did not declare, with the source the engine gives for each");
  });
});
