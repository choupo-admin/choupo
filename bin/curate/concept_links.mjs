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
//                   lessons (C719 S5; docs/design/c719-concept-links.md 3).
//
//      bin/curate/concept_links.mjs           write generated/conceptLinks.json
//      bin/curate/concept_links.mjs --emit    print the derived document, no write
//      bin/curate/concept_links.mjs --units   print every concept and every section
//                                             (the raw rows) as JSON, no write: the
//                                             input of measure_duplicate_explanations.py
//
//  WHAT IT LISTS.  Every concept a lesson step or limit DECLARES (`defines`),
//  with its home (tool, chapter label, section title and the `&step=` key
//  derived from the title), and every `{@id|shown}` mark in the prose, per
//  chapter.  Nothing here counts or lists by hand: the AI page and the guide
//  print the generated numbers and a gate holds both fresh.
//
//  THE MECHANISM, AND WHY NOT method_tools.mjs'S.  That script transpiles and
//  imports a small closure (the registry).  The lessons are a closure of a
//  different size: 137 modules, some reading data files through
//  `import.meta.glob(..., { query: "?raw" })`, some importing the tutorial
//  bundle.  Re-implementing the bundler's rules here would be a second home
//  of them.  So this script asks the bundler itself: Vite's `ssrLoadModule`
//  loads `gui/src/ui/methods/conceptIndex.ts` -- the very module the
//  application builds its concept links from -- under the project's own
//  vite.config (its plugins included), and `buildConceptIndex()` is read.  The
//  list the page prints is therefore the list the application resolves.
//
//  EXIT CODES.  0 wrote/emitted; 1 the lessons could be read but say
//  something impossible; 2 CANNOT RUN (no gui/node_modules).  2 is not a pass.
//---------------------------------------------------------------------------//

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const GUI = path.join(ROOT, "gui");
const VITE = path.join(GUI, "node_modules", "vite", "dist", "node", "index.js");
const OUT = path.join(ROOT, "generated", "conceptLinks.json");

//  The same pattern as lessonTex.ts (CONCEPT_MARK): the one mark grammar.
const MARK = /\{@([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^{}|]*))?\}/g;

function cannotRun(msg)
{
    console.error(`concept_links: CANNOT RUN -- ${msg}`);
    process.exit(2);
}

//  Not process.stdout.write (process.exit cuts it at the pipe buffer, 64 KiB)
//  and not one writeSync (a non-blocking pipe takes a part): write in a loop.
function writeAll(text)
{
    const buf = Buffer.from(text);
    for (let off = 0; off < buf.length;)
    {
        try { off += fs.writeSync(1, buf, off); }
        catch (e) { if (e.code !== "EAGAIN") throw e; }
    }
}

async function loadIndex()
{
    if (!fs.existsSync(VITE)) cannotRun("gui/node_modules/vite is absent -- run `npm install` in gui/");
    const { createServer } = await import(url.pathToFileURL(VITE).href);
    const server = await createServer({
        root: GUI, appType: "custom", logLevel: "silent", clearScreen: false,
        server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    });
    try
    {
        const mod = await server.ssrLoadModule("/src/ui/methods/conceptIndex.ts");
        return mod.buildConceptIndex();
    }
    finally { await server.close(); }
}

async function main()
{
    const ix = await loadIndex();

    if (process.argv.includes("--units"))
    {
        const dump = {
            concepts: ix.all.map((c) => ({ id: c.id, name: c.name, terms: [...c.terms], not: [...c.not],
                tool: c.tool, key: c.key, title: c.title, module: c.module })),
            units: ix.units.map((u) => ({ tool: u.tool, module: u.module, kind: u.kind, title: u.title,
                key: u.key, row: u.row, defines: u.defines.map((d) => d.id) })),
        };
        writeAll(JSON.stringify(dump));
        return 0;
    }

    //  Tool order = the registry's reading order (the index lists in it).
    const order = [];
    for (const u of ix.units) if (!order.includes(u.tool)) order.push(u.tool);
    const label = new Map(ix.all.map((c) => [c.tool, c.toolLabel]));

    const concepts = ix.all.map((c) => ({
        id: c.id, name: c.name, terms: [...c.terms], not: [...c.not],
        tool: c.tool, toolLabel: c.toolLabel, key: c.key, title: c.title,
    }));
    const chapters = [];
    for (const tool of order)
    {
        const units = ix.units.filter((u) => u.tool === tool);
        const marks = [];
        for (const u of units)
            for (const p of u.prose)
                for (const m of p.matchAll(MARK)) marks.push({ concept: m[1], in: u.title });
        const homes = concepts.filter((c) => c.tool === tool).length;
        if (homes === 0 && marks.length === 0) continue;
        chapters.push({ tool, label: label.get(tool) ?? tool, homes, marks });
    }

    const known = new Set(concepts.map((c) => c.id));
    const dup = concepts.map((c) => c.id).filter((id, i, a) => a.indexOf(id) !== i);
    const dead = chapters.flatMap((c) => c.marks.filter((m) => !known.has(m.concept))
        .map((m) => `${c.tool} > ${m.in}: {@${m.concept}}`));
    if (concepts.length === 0 || dup.length || dead.length)
    {
        console.error("concept_links: FAILED -- " + (concepts.length === 0 ? "no concept declared; " : "")
            + (dup.length ? `declared twice: ${[...new Set(dup)].join(", ")}; ` : "")
            + (dead.length ? `marks of undeclared concepts: ${dead.join("; ")}` : ""));
        return 1;
    }

    //  Per concept: the chapters that link it, with the number of marks.
    for (const c of concepts)
    {
        const from = [];
        for (const ch of chapters)
        {
            const n = ch.marks.filter((m) => m.concept === c.id).length;
            if (n) from.push({ tool: ch.tool, marks: n });
        }
        c.linkedFrom = from;
    }
    const linkCount = chapters.reduce((n, c) => n + c.marks.length, 0);

    const doc = {
        note: "DERIVED by loading gui/src/ui/methods/conceptIndex.ts through the project's "
            + "own Vite config -- the list the application resolves its concept links from.  "
            + "DO NOT EDIT BY HAND: regenerate with bin/curate/concept_links.mjs.",
        generatedFrom: "gui/src/ui/methods/*Lesson.ts",
        conceptCount: concepts.length,
        linkCount,
        chapterCount: chapters.length,
        concepts,
        chapters,
    };
    const text = JSON.stringify(doc, null, 2) + "\n";

    if (process.argv.includes("--emit"))
    {
        writeAll(text);
        return 0;
    }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, text);
    console.log(`concept_links: wrote ${path.relative(ROOT, OUT)} -- ${concepts.length} concept(s), ${linkCount} link(s)`);
    return 0;
}

main().then((c) => process.exit(c), (e) =>
{
    console.error("concept_links: FAILED -- could not evaluate the lessons:");
    console.error(e && e.stack ? e.stack : String(e));
    process.exit(1);
});
