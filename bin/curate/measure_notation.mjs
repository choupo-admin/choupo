#!/usr/bin/env node
// =============================================================================
//        \|/       C hemicals     | Open-source, glass-box chemical process simulator
//       \\|//      H eat-transfer | https://choupo.org
//      \\\|///     O perations    |
//       \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
//        \|/       P roperties    | Licence: GPL-3.0-or-later
//         |        O ptimization  |
//        /|\                      |
// -------------------------------------------------------------------------------
// License
//     This file is part of Choupo.
//
//     Choupo is free software: you can redistribute it and/or modify it
//     under the terms of the GNU General Public License as published
//     by the Free Software Foundation, either version 3 of the License, or
//     (at your option) any later version.
//
//     Choupo is distributed in the hope that it will be useful, but WITHOUT
//     ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
//     FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
//     License for more details (https://www.gnu.org/licenses/gpl-3.0.html).
//
//     SPDX-License-Identifier: GPL-3.0-or-later
//
//     Credit and attribution: see AUTHORS
//     Required legal notices:  see NOTICE
// =============================================================================

//---------------------------------------------------------------------------//
//  concept_links -- DERIVE `generated/conceptLinks.json` from the EduTools

//---------------------------------------------------------------------------//
//  measure_notation -- READ-ONLY measurement of the notation of the EduTools
//                      glossaries, branch by branch (C722, first slice).
//
//      bin/curate/measure_notation.mjs          write the dated report
//
//  Loads the lessons as concept_links.mjs does (Vite's ssrLoadModule of
//  conceptIndex.ts), joins every `where: [{ sym, means, unit }]` of the
//  chapters of each branch of CURRICULUM_TREE and lists, per branch:
//    (a) the same symbol (TeX without spaces) with different meanings;
//    (b) the same quantity (similar meaning) under different symbols;
//    (c) the same quantity under different units.
//  Nothing is changed; the output is deterministic (sorted, no clock).
//  EXIT CODES.  0 wrote; 1 could not evaluate; 2 CANNOT RUN (no node_modules).
//---------------------------------------------------------------------------//

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const GUI = path.join(ROOT, "gui");
const VITE = path.join(GUI, "node_modules", "vite", "dist", "node", "index.js");
const OUT = path.join(ROOT, "docs", "reviews", "2026-12-15-c722-notation-measurement.md");

const STOP = new Set(("the of a an and or in on at to for by with from as is are be its it this that per "
    + "into than then which where when each any all one two not no at of via over under between "
    + "value values used use using given case").split(" "));

const normSym = (s) => String(s ?? "").replace(/\s+/g, "");
const normUnit = (u) => String(u ?? "").replace(/\\(mathrm|text|rm)\s*\{([^}]*)\}/g, "$2")
    .replace(/\\(cdot|,|;|!|\s)/g, "").replace(/[\s{}$·*]/g, "").replace(/\^-1/g, "^(-1)")
    .replace(/^1$|^-$|^—$/, "");

function stem(w)
{
    return w.replace(/(ing|ed|es|s)$/, (m) => (w.length - m.length >= 4 ? "" : m));
}
function keywords(means)
{
    const t = String(means ?? "").toLowerCase()
        .replace(/\$[^$]*\$/g, " ").replace(/\\[a-z]+/g, " ").replace(/\{@[^}]*\}/g, " ")
        .replace(/[^a-z0-9 ]+/g, " ");
    const out = new Set();
    for (const w of t.split(/\s+/)) if (w.length > 1 && !STOP.has(w)) out.add(stem(w));
    return out;
}
function sim(a, b)
{
    if (a.size === 0 || b.size === 0) return 0;
    let n = 0;
    for (const w of a) if (b.has(w)) n++;
    return Math.max(n / (a.size + b.size - n), n / Math.min(a.size, b.size) >= 0.99 && Math.min(a.size, b.size) >= 2 ? 0.8 : 0);
}

//  Leader clustering (no chaining): an item joins the first cluster whose FIRST
//  member it matches `same`, else opens a cluster.  Input order is sorted, so
//  the result is deterministic.
function cluster(items, same)
{
    const cl = [];
    for (const it of items)
    {
        const c = cl.find((k) => same(k[0], it));
        if (c) c.push(it); else cl.push([it]);
    }
    return cl;
}

async function load()
{
    if (!fs.existsSync(VITE)) { console.error("measure_notation: CANNOT RUN -- no gui/node_modules"); process.exit(2); }
    const { createServer } = await import(url.pathToFileURL(VITE).href);
    const server = await createServer({
        root: GUI, appType: "custom", logLevel: "silent", clearScreen: false,
        server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    });
    try
    {
        const ix = (await server.ssrLoadModule("/src/ui/methods/conceptIndex.ts")).buildConceptIndex();
        const tree = (await server.ssrLoadModule("/src/ui/methods/curriculumTree.ts")).CURRICULUM_TREE;
        return { units: ix.units, tree };
    }
    finally { await server.close(); }
}

const chaptersOf = (node, out = []) =>
{
    for (const c of node.children ?? [])
    {
        if (c.children) chaptersOf(c, out);
        else if (c.tool) out.push(c.tool);
    }
    return out;
};

//  A chapter's entries, one per distinct (sym, means, unit), first place kept.
function entriesOf(units, tools)
{
    const set = new Set(tools);
    const seen = new Map();
    for (const u of units)
    {
        if (!set.has(u.tool) || !Array.isArray(u.row.where)) continue;
        for (const g of u.row.where)
        {
            if (!g || typeof g !== "object" || typeof g.sym !== "string" || typeof g.means !== "string") continue;
            const e = { sym: normSym(g.sym), raw: g.sym, means: g.means, unit: normUnit(g.unit), rawUnit: String(g.unit ?? ""),
                tool: u.tool, step: u.title, kind: u.kind };
            e.kw = keywords(g.means);
            const k = `${e.sym}\u0000${e.means}\u0000${e.unit}\u0000${e.tool}`;
            if (!seen.has(k)) seen.set(k, e);
        }
    }
    return [...seen.values()].sort((a, b) =>
        (a.tool + a.step + a.sym + a.means).localeCompare(b.tool + b.step + b.sym + b.means));
}

const place = (e) => `${e.tool} > ${e.step}`;
const show = (e) => `\`${e.raw}\` = ${e.means}${e.rawUnit ? ` [${e.rawUnit}]` : ""} (${place(e)})`;
const esc = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

function measure(entries)
{
    //  (a) same symbol, meanings in different clusters.
    const bySym = new Map();
    for (const e of entries) { if (!bySym.has(e.sym)) bySym.set(e.sym, []); bySym.get(e.sym).push(e); }
    const A = [];
    for (const [sym, list] of [...bySym].sort((x, y) => x[0].localeCompare(y[0])))
    {
        const cl = cluster(list, (x, y) => sim(x.kw, y.kw) >= 0.4 || (x.unit && x.unit === y.unit && sim(x.kw, y.kw) >= 0.2));
        if (cl.length < 2) continue;
        cl.sort((x, y) => y.length - x.length || place(x[0]).localeCompare(place(y[0])));
        const chapters = new Set(list.map((e) => e.tool)).size;
        A.push({ kind: "a", name: sym, score: cl.length * chapters, sides: cl.map((c) => c[0]), n: cl.length, chapters });
    }
    //  (b) and (c): clusters of meanings across symbols.
    const withKw = entries.filter((e) => e.kw.size >= 2);
    const cl = cluster(withKw, (x, y) => sim(x.kw, y.kw) >= 0.67);
    const B = [], C = [];
    for (const c of cl)
    {
        const syms = [...new Set(c.map((e) => e.sym))].sort();
        const units = [...new Set(c.map((e) => e.unit).filter(Boolean))].sort();
        const chapters = new Set(c.map((e) => e.tool)).size;
        const label = [...c[0].kw].sort().join(" ");
        if (syms.length > 1 && chapters > 1)
        {
            const first = syms.map((s) => c.find((e) => e.sym === s));
            B.push({ kind: "b", name: label, score: syms.length * chapters, sides: first, n: syms.length, chapters });
        }
        if (units.length > 1 && chapters > 1)
        {
            const first = units.map((u) => c.find((e) => e.unit === u));
            C.push({ kind: "c", name: label, score: units.length * chapters, sides: first, n: units.length, chapters });
        }
    }
    const ord = (x, y) => y.score - x.score || x.name.localeCompare(y.name);
    return { A: A.sort(ord), B: B.sort(ord), C: C.sort(ord) };
}

async function main()
{
    const { units, tree } = await load();
    const branches = [];
    const walk = (node, depth, parent) =>
    {
        const tools = [...new Set(chaptersOf(node))];
        if (tools.length) branches.push({ id: node.id, title: node.title, depth, parent, tools });
        for (const c of node.children ?? []) if (c.children) walk(c, depth + 1, node.id);
    };
    for (const top of tree.children) if (top.children) walk(top, 1, "");
    //  Sub-branches: one level below the top (deeper levels are folded into it).
    const rows = branches.filter((b) => b.depth <= 2);

    const out = [];
    const all = [];
    const result = new Map();
    for (const b of rows)
    {
        const entries = entriesOf(units, b.tools);
        const m = measure(entries);
        result.set(b.id, { b, entries, m });
        if (b.depth === 1) for (const k of ["A", "B", "C"]) for (const x of m[k]) all.push({ ...x, branch: b.title });
    }
    const top = rows.filter((b) => b.depth === 1);

    out.push("# C722, first slice: the notation of the glossaries, measured", "",
        "Generated by `bin/curate/measure_notation.mjs` (read-only; two runs give the same file). Nothing in any chapter was changed.", "",
        "## How it was measured, and what it does not catch", "",
        "* The lessons are loaded as `bin/curate/concept_links.mjs` loads them (Vite's `ssrLoadModule`); every `where: [{ sym, means, unit }]` of every step and limit of the chapters under a branch of `CURRICULUM_TREE` is joined. A branch is a node of the tree; the table lists the top branches and, below each, their sub-branches (deeper levels folded in). A chapter counts once, under the node that holds it.",
        "* Symbol: the TeX with whitespace removed. Unit: TeX text with `\\mathrm`, `\\cdot`, spaces and braces removed.",
        "* Meaning: lower-cased, math and concept marks removed, stop words dropped, plural endings cut; a meaning is a set of keywords.",
        "* (a) Same symbol, different meanings: the meanings of one symbol are clustered (keyword Jaccard >= 0.4, or >= 0.2 with the same unit); more than one cluster is a conflict. (b) and (c): meanings of ALL symbols are clustered (Jaccard >= 0.67, two keywords at least); a cluster with more than one symbol (b), or more than one unit (c), in more than one chapter, is a conflict.",
        "* Score of a conflict = number of sides x number of chapters involved. The two sides shown are the first entry of each cluster.",
        "* NOT caught: a quantity described in different words (synonyms, other languages of the same idea, `heat-transfer coefficient` against `film coefficient`); a unit written in two equivalent forms that the normaliser does not unify (`kg/s` against `kg s^-1` is unified, `kW` against `1000 W` is not); sub- and superscript conventions that change meaning (`c_i` against `c_A`, `x_{i}` against `x_i` are different symbols here, so (b) is inflated by index letters and by gas against liquid phase labels); reference states and signs (a heat positive into the system against out of it) that live in prose, not in the glossary; a `where` that is absent. The clustering is by words, so two meanings that differ by one word that matters (`inlet` against `outlet`, `liquid` against `vapour`) can be merged, and the opposite. The counts are an order of magnitude to read, not a verdict: a conflict across two branches (a symbol changing sense between domains) is legitimate and is NOT listed; only conflicts inside one branch are.", "",
        "## Counts per branch", "",
        "| branch | chapters | entries | (a) same symbol, other meaning | (b) same quantity, other symbol | (c) same quantity, other unit |",
        "|---|---:|---:|---:|---:|---:|");
    for (const b of top)
    {
        const r = result.get(b.id);
        out.push(`| **${esc(b.title)}** | ${b.tools.length} | ${r.entries.length} | ${r.m.A.length} | ${r.m.B.length} | ${r.m.C.length} |`);
        for (const s of rows.filter((x) => x.parent === b.id))
        {
            const q = result.get(s.id);
            out.push(`| ${"&nbsp;&nbsp;"}${esc(s.title)} | ${s.tools.length} | ${q.entries.length} | ${q.m.A.length} | ${q.m.B.length} | ${q.m.C.length} |`);
        }
    }
    const tot = (k) => top.reduce((n, b) => n + result.get(b.id).m[k].length, 0);
    out.push(`| **total (top branches)** | ${new Set(top.flatMap((b) => b.tools)).size} | ${top.reduce((n, b) => n + result.get(b.id).entries.length, 0)} | ${tot("A")} | ${tot("B")} | ${tot("C")} |`, "");

    const KIND = { a: "(a) symbol", b: "(b) quantity", c: "(c) quantity" };
    out.push("## The 30 worst conflicts (top branches, by score)", "",
        "| # | branch | kind | what | score | side 1 | side 2 |", "|---:|---|---|---|---:|---|---|");
    all.sort((x, y) => y.score - x.score || (x.branch + x.name).localeCompare(y.branch + y.name));
    all.slice(0, 30).forEach((x, i) =>
        out.push(`| ${i + 1} | ${esc(x.branch)} | ${KIND[x.kind]} | \`${esc(x.name)}\` | ${x.score} | ${esc(show(x.sides[0]))} | ${esc(show(x.sides[1]))} |`));
    out.push("");

    out.push("## Per branch: the conflicts (first 12 of each kind)", "");
    for (const b of rows)
    {
        const r = result.get(b.id);
        out.push(`### ${b.depth === 2 ? "- " : ""}${b.title} (${b.tools.length} chapters, ${r.entries.length} glossary entries)`, "");
        for (const k of ["A", "B", "C"])
        {
            const list = r.m[k];
            out.push(`**${KIND[k.toLowerCase()]}: ${list.length}**`, "");
            if (!list.length) { out.push("none", ""); continue; }
            out.push("| what | sides | chapters | entries |", "|---|---:|---:|---|");
            for (const x of list.slice(0, 12))
                out.push(`| \`${esc(x.name)}\` | ${x.n} | ${x.chapters} | ${esc(x.sides.slice(0, 3).map(show).join("  //  "))} |`);
            out.push("");
        }
    }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, out.join("\n") + "\n");
    console.log(`measure_notation: wrote ${path.relative(ROOT, OUT)}`);
    return 0;
}

main().then((c) => process.exit(c), (e) =>
{
    console.error("measure_notation: FAILED"); console.error(e && e.stack ? e.stack : String(e)); process.exit(1);
});
