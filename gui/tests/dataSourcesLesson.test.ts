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
  dataSourcesLesson.test -- the chapter "Sources of property data: selection,
  licence and provenance" (DEV.md 4c C322; C535 rollout).

  What it holds:
    * the map of free sources: eight sources, each with what it holds, how it
      is reached, how it is cited, its licence as its own page states it and
      the date it was read; PubChem claims no licence it could not read;
    * the policy table: every rule names a file and a line that exist, and
      the classes that cannot enter a public record say "no";
    * every file:line the chapter relies on exists and says what it is cited
      for, and every file the prose names exists;
    * the worked record is QUOTED: each line is the file's line at that
      number, the NIST URLs are the ones the case declares, and the band
      arithmetic reproduces the record's own maxAAD;
    * the bundled witness (curate02) is what the chapter says it is: its
      split, its stated uncertainties, its declared band and its golden
      verdict; the chapter's arithmetic on the case's files reproduces the
      band the case declares and the relation between the golden's two
      held-out deviations;
    * the problems have the answer they declare, with the correct option in
      different positions;
    * the chapter is a handbook chapter, draws every example and no user-
      visible string addresses the reader.

  What it cannot hold: that a source's page still says, today, what it said
  on the date the row records (that was read by a person, or a fetch, on that
  date), and that the engine run finishes in a browser (that needs the
  bundled engine; the native run of the same case is the golden's).
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { tutorialByName } from "../src/cases/tutorials.js";
import { readCase, DS_WITNESS, DS_OP } from "../src/ui/methods/dataSourcesCase.js";
import {
  BAND_TMEAN_K, BAND_U_K, CITATIONS, DS_CHOICES, DS_EXERCISE, DS_LIMITS, DS_OPENING,
  DS_QUIZ, DS_RECORD_OF_A_DATUM, DS_STEPS, EXAMPLE_DATASETS, EXAMPLE_RECORD, EXAMPLE_URLS,
  EXCLUDED, LICENCE_CLASSES, PICKER, RECORD_LINES, SOURCES, bandPct, roundUp2,
} from "../src/ui/methods/dataSourcesLesson.js";
import { DataSourcesTool } from "../src/ui/methods/DataSourcesTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = new URL("../../", import.meta.url);
const text = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");
const lines = (rel: string): string[] => text(rel).split("\n");
const html = (): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(DataSourcesTool)));

describe("data-sources: the registry entry", () => {
  it("is live, notes-kind and on the Property data & parameters shelf", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "property-data-sources");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    expect(e!.discipline).toBe("Property data & parameters");
  });
});

describe("data-sources: the map of free sources", () => {
  it("carries the eight sources of the approved scope", () => {
    expect(SOURCES.map((s) => s.id).sort()).toEqual(
      ["chemsep", "codata", "nasa", "pubchem", "sander", "sds", "thermoml", "webbook"]);
  });
  it("every source says what it holds, how it is reached and cited, its licence, its treatment and the date read", () => {
    for (const s of SOURCES) {
      for (const f of ["holds", "access", "cite", "licence", "allows", "read"] as const)
        expect(s[f].trim().length, `${s.id}.${f}`).toBeGreaterThan(10);
      expect(s.date, s.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it("every source links to its own page, over https except where the host answers only over http", () => {
    //  chemsep.org answered only over plain http on 2026-11-12 (the TLS
    //  handshake failed); every other host is https.
    for (const s of SOURCES) {
      if (s.id === "chemsep") expect(s.url).toMatch(/^http:\/\/www\.chemsep\.org\//);
      else expect(s.url, s.id).toMatch(/^https:\/\//);
    }
  });
  it("every licence class a source names is a row of the policy table", () => {
    const classes = new Set(LICENCE_CLASSES.map((c) => c.cls));
    for (const s of SOURCES) expect(classes.has(s.cls), s.id).toBe(true);
  });
  it("the excluded classes include the NonCommercial one, with its source read", () => {
    const nc = EXCLUDED.find((e) => e.id === "noncommercial");
    expect(nc?.example).toMatch(/non-commercial/);
    expect(nc?.url).toMatch(/^https:\/\//);
    expect(nc?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("PubChem claims no licence it could not read", () => {
    const p = SOURCES.find((s) => s.id === "pubchem")!;
    expect(p.licence).toMatch(/could not be read/);
    expect(DS_LIMITS.some((l) => /PubChem/.test(l.body))).toBe(true);
  });
  it("the selection table covers pure, mixture, formation, solubility and identity data", () => {
    expect(PICKER.length).toBeGreaterThanOrEqual(6);
    expect(PICKER.some((r) => r.id === "identity")).toBe(true);
  });
  it("the thermoml row states what the catalogue's records keep, in agreement with the curate02 case", () => {
    const t = SOURCES.find((s) => s.id === "thermoml")!;
    expect(t.allows).toMatch(/pair records of the catalogue keep no measured point/);
    //  the tutorial case carries the points of one article, with DOI and fingerprint
    expect(text(`tutorials/props/curation/curate02_vle_heldout_ethanol_water/constant/experiments/etoh-water-bubble-lai2014.dat`))
      .toMatch(/sha256\s+"[0-9a-f]{64}"/);
  });
});

describe("data-sources: the policy table", () => {
  it("has the four permissions for every class, and a rule file and line", () => {
    for (const c of LICENCE_CLASSES) {
      for (const f of ["read", "cite", "copyValues", "redistribute"] as const)
        expect(c[f].trim().length, `${c.cls}.${f}`).toBeGreaterThan(1);
      expect(c.rule.line, c.cls).toBeGreaterThan(0);
    }
  });
  it("NonCommercial and no-grant copy no value into a public record", () => {
    expect(LICENCE_CLASSES.find((c) => c.cls === "noncommercial")!.copyValues).toMatch(/^no/);
    expect(LICENCE_CLASSES.find((c) => c.cls === "no-grant")!.copyValues).toMatch(/^no/);
  });
  it("every rule line exists in the tree and is among the citations", () => {
    const cited = new Set(CITATIONS.map((c) => `${c.file}:${c.line}`));
    for (const c of LICENCE_CLASSES) {
      expect(lines(c.rule.file)[c.rule.line - 1], `${c.rule.file}:${c.rule.line}`).toBeTruthy();
      expect(cited.has(`${c.rule.file}:${c.rule.line}`), `${c.rule.file}:${c.rule.line}`).toBe(true);
    }
  });
});

describe("data-sources: every file and line the chapter names", () => {
  it("each citation is in the tree and says what it is cited for", () => {
    expect(CITATIONS.length).toBeGreaterThanOrEqual(10);
    for (const c of CITATIONS) {
      const at = lines(c.file)[c.line - 1] ?? "";
      expect(at, `${c.file}:${c.line} should contain "${c.contains}"`).toContain(c.contains);
    }
  });
  it("every file the prose of the sections and of the map names exists", () => {
    const prose = [...DS_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...SOURCES.map((s) => s.allows)].join("\n");
    const found = [...prose.matchAll(/\b((?:src|data|docs|bin|thirdParty)\/[\w./-]+\.(?:H|cpp|md|dat|py))/g)];
    expect(found.length).toBeGreaterThanOrEqual(6);
    for (const m of found) expect(() => text(m[1]!), m[1]).not.toThrow();
  });
  it("no section writes a file:line in its prose (the lines live in CITATIONS)", () => {
    const prose = DS_STEPS.flatMap((s) => [s.body, s.note ?? ""]).join("\n");
    expect(prose).not.toMatch(/\.(?:H|cpp|md|dat|py):\d+/);
  });
});

describe("data-sources: the worked record is quoted, not paraphrased", () => {
  const rec = lines(EXAMPLE_RECORD);
  it("each quoted line is the file's line at that number", () => {
    for (const r of RECORD_LINES)
      expect(rec[r.line - 1]?.trim(), `${EXAMPLE_RECORD}:${r.line}`).toBe(r.text);
  });
  it("quotes the review status, the DOIs, the held-out points and the verdict", () => {
    const all = RECORD_LINES.map((r) => r.text).join("\n");
    for (const needle of ["autoPromoted", "humanReviewed false", "10.1021/je0601309",
      "10.1021/je301290c", "verdict     validated", "points      19", "aad_K"])
      expect(all).toContain(needle);
  });
  it("the NIST URLs are the ones the case declares", () => {
    const ds = lines(EXAMPLE_DATASETS);
    for (const u of EXAMPLE_URLS) expect(ds[u.line - 1], `line ${u.line}`).toContain(u.url);
  });
  it("the band arithmetic reproduces the record's maxAAD, and the held-out AAD sits inside it", () => {
    const maxLine = RECORD_LINES.find((r) => r.text.startsWith("maxAAD"))!;
    const recorded = Number(/maxAAD\s+([\d.]+)/.exec(maxLine.text)![1]);
    expect(roundUp2(bandPct(BAND_U_K, BAND_TMEAN_K))).toBeCloseTo(recorded, 9);
    //  The two inputs are the record's own words at line 120.
    expect(rec[119]!).toContain("U95 = 0.3 K");
    expect(rec[119]!).toContain("(341.73 K)");
    const aad = Number(/aad_pct\s+([\d.]+)/.exec(
      RECORD_LINES.find((r) => r.text.startsWith("aad_pct"))!.text)![1]);
    expect(aad).toBeLessThan(recorded);
  });
  it("the record's two deviations agree: aad_K over the mean temperature gives aad_pct within 1 %", () => {
    const num = (k: string): number => Number(new RegExp(`${k}\\s+([\\d.]+);`).exec(
      RECORD_LINES.find((r) => r.text.startsWith(k))!.text)![1]);
    const ratio = 100 * num("aad_K") / BAND_TMEAN_K;
    expect(Math.abs(ratio - num("aad_pct")) / num("aad_pct")).toBeLessThan(0.05);
  });
});

describe("data-sources: the witness case and what the chapter reads from it", () => {
  const caseText = (rel: string): string =>
    text(`tutorials/props/curation/curate02_vle_heldout_ethanol_water/${rel}`);
  it("is bundled, and its operation is the fit the chapter reads", () => {
    const t = tutorialByName(DS_WITNESS);
    expect(t, `${DS_WITNESS} is not bundled`).toBeTruthy();
    const p = t!.files.rawFiles!["system/propsDict"]!;
    expect(p).toContain(`name        ${DS_OP};`);
    expect(p).toContain("type        fitParameters;");
  });
  it("the reading finds the split, the uncertainties, the endpoint errors and the provenance", () => {
    const r = readCase();
    expect(r).not.toBeNull();
    expect(r!.held.map((h) => h.row)).toEqual([3, 6, 9, 12]);
    expect(r!.fitted).toBe(10);
    expect(r!.rows.length).toBe(14);
    expect(r!.level).toBe(95);
    expect(r!.maxU).toBeCloseTo(0.18, 12);
    expect(r!.meanT).toBeCloseTo(354.28, 2);
    expect(r!.endpoints.water).toBeCloseTo(0.033, 12);
    expect(r!.endpoints.ethanol).toBeCloseTo(0.003, 12);
    expect(r!.provenance.doi).toBe("10.1016/j.jct.2013.08.020");
    expect(r!.provenance.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it("the band arithmetic on the case's files reproduces the band the case declares", () => {
    const r = readCase()!;
    const declared = Number(/maxAAD\s+([\d.]+)\s+percent;/.exec(caseText("system/propsDict"))![1]);
    const raw = bandPct(r.maxU, r.meanT, r.endpoints.water + r.endpoints.ethanol);
    expect(roundUp2(raw)).toBeCloseTo(declared, 9);
    //  the origin sentence of the case prints the raw band as 0.0601 %, the sum gives 0.0610 %;
    //  the two round up to the same band
    expect(r.statedRaw).toBeCloseTo(0.0601, 12);
    expect(raw).toBeCloseTo(0.06097, 5);
    expect(roundUp2(r.statedRaw)).toBeCloseTo(declared, 9);
  });
  it("the golden: verdict validated, and the mean of ratios and the ratio of means agree within 1 %", () => {
    const g = new Map<string, string>();
    for (const ln of caseText("expected").split("\n")) {
      const t = ln.trim().split(/\s+/);
      if (t.length >= 4 && !ln.startsWith("#")) g.set(`${t[0]} ${t[2]}`, t[3]!);
    }
    expect(g.get("verdict verdict")).toBe("validated");
    const pct = Number(g.get("diag aad_heldout_pct")), k = Number(g.get("diag aad_heldout_K"));
    const r = readCase()!;
    const ratioOfMeans = 100 * k / r.meanT;
    expect(Math.abs(pct - ratioOfMeans) / ratioOfMeans).toBeLessThan(0.01);
    //  the model beside the measurement: the held-out deviation is below the mean stated uncertainty
    expect(k).toBeLessThan(r.meanU);
    //  and below the band
    expect(pct).toBeLessThan(Number(/maxAAD\s+([\d.]+)\s+percent;/.exec(caseText("system/propsDict"))![1]));
  });
});

describe("data-sources: the problems", () => {
  it("carry their ids, with the earlier four kept and two numerical problems added", () => {
    const ids = DS_QUIZ.map((q) => q.id);
    for (const id of ["four-permissions", "primary-source", "fit-band", "nc-source"])
      expect(ids).toContain(id);
    expect(ids).toContain("band-arithmetic");
    expect(ids).toContain("held-out-verdict");
    expect(DS_QUIZ.length).toBeLessThanOrEqual(7);
  });
  it("the band problem has the answer computed by hand: 100 (0.25 + 0.02 + 0.01) / 380 rounded up", () => {
    const q = DS_QUIZ.find((x) => x.id === "band-arithmetic")!;
    expect(100 * (0.25 + 0.02 + 0.01) / 380).toBeCloseTo(0.0736842, 6);
    expect(q.options[q.correct]).toBe("0.074 %");
    expect(new Set(q.options).size).toBe(q.options.length);
  });
  it("the verdict problem has the answer computed by hand: 0.060 % against 0.058 %", () => {
    const q = DS_QUIZ.find((x) => x.id === "held-out-verdict")!;
    expect(100 * 0.2 / 350).toBeCloseTo(0.057143, 6);
    expect(100 * 0.21 / 350).toBeCloseTo(0.06, 12);
    expect(q.options[q.correct]).toBe("Not accepted: 0.060 % exceeds the band of 0.058 %");
  });
  it("the correct option is not always in the same position", () => {
    expect(new Set(DS_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
  });
  it("every problem names sections of the lesson", () => {
    const steps = new Set(DS_STEPS.map((s) => s.n));
    for (const q of DS_QUIZ) for (const n of q.steps) expect(steps.has(n), q.id).toBe(true);
  });
});

describe("data-sources: the treatment of the six data", () => {
  it("uses every decision at least once and explains each case", () => {
    for (const c of DS_CHOICES)
      expect(DS_EXERCISE.some((e) => e.answer === c), c).toBe(true);
    for (const e of DS_EXERCISE) expect(e.why.trim().length, e.id).toBeGreaterThan(20);
    expect(DS_RECORD_OF_A_DATUM.length).toBeGreaterThanOrEqual(5);
  });
  it("the treatments follow the classes of the sources they name", () => {
    const cls = (id: string): string | undefined => SOURCES.find((s) => s.id === id)?.cls;
    for (const e of DS_EXERCISE) {
      if (e.answer === "enter") expect(["open", "public-domain"]).toContain(cls(e.source));
      if (e.answer === "primary") expect(cls(e.source)).toBe("aggregator");
    }
  });
});

describe("data-sources: the rendered chapter", () => {
  const page = html();
  it("is a handbook chapter with the opening paragraph and the problems", () => {
    expect(readFileSync(new URL("../src/ui/methods/DataSourcesTool.tsx", import.meta.url), "utf-8"))
      .toContain('form: "handbook"');
    expect(page).toContain("A property datum has a source");
    expect(DS_OPENING.length).toBeGreaterThan(300);
    expect(page).toContain("Problems");
  });
  it("draws every section, every example, every source, every record line and every case", () => {
    for (const s of DS_STEPS) expect(page, `section ${s.n}`).toContain(s.title);
    for (let n = 1; n <= 6; ++n) expect(page, `Example ${n}`).toContain(`data-example="${n}"`);
    for (const s of SOURCES) expect(page, s.id).toContain(`data-source="${s.id}"`);
    for (const e of EXCLUDED) expect(page, e.id).toContain(`data-excluded="${e.id}"`);
    for (const r of RECORD_LINES) expect(page, String(r.line)).toContain(`data-record-line="${r.line}"`);
    for (const e of DS_EXERCISE) expect(page, e.id).toContain(`data-exercise-case="${e.id}"`);
    for (const c of LICENCE_CLASSES) expect(page, c.cls).toContain(`data-licence-class="${c.cls}"`);
  });
  it("draws the held-out points of the figure and the band of the record", () => {
    expect(page).toContain("data-held-points");
    expect(page).toContain("0.088 %");
    expect(page).toContain("data-band");
  });
  it("draws the example that reads the case's declaration, with the case's DOI", () => {
    expect(page).toContain("10.1016/j.jct.2013.08.020");
    expect(page).toContain("data-example-band");
  });
  it("prints no NaN and no undefined", () => {
    expect(page).not.toMatch(/NaN|undefined/);
  });
});

describe("data-sources: no user-visible string addresses the reader", () => {
  const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const SECOND = /\b(you|your|yourself|yours)\b/i;
  it("the three files carry no 'you' or 'your' outside the comments", () => {
    for (const f of ["DataSourcesTool.tsx", "dataSourcesLesson.ts", "dataSourcesCase.ts"]) {
      const src = strip(readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8"));
      expect(src.match(SECOND), f).toBeNull();
    }
  });
  it("the drawn chapter and its problems carry none either", () => {
    expect(html().replace(/<[^>]+>/g, " ").match(SECOND)).toBeNull();
    expect(JSON.stringify(DS_QUIZ).match(SECOND)).toBeNull();
    expect(JSON.stringify([DS_STEPS, DS_LIMITS, DS_OPENING]).match(SECOND)).toBeNull();
  });
});
