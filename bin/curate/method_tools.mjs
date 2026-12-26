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
//  method_tools -- DERIVE `generated/methodTools.json` from the EduTools
//                  registry, so the landing page can advertise the tools
//                  without a second hand-written list of them.
//
//      bin/curate/method_tools.mjs           write generated/methodTools.json
//      bin/curate/method_tools.mjs --emit    print the derived document, no write
//
//  WHY IT EXISTS.  `METHOD_TOOLS` in gui/src/ui/methods/registry.ts is the ONE
//  home of which classical-method tools exist, what they are called, what each
//  teaches and whether it is live.  The landing page (site/index.html) now
//  offers them as a front door -- decided in
//  docs/design/modes-and-views-in-the-top-row.md 4a, whose first condition is
//  "generated from METHOD_TOOLS, never a hand-written list", with the failure
//  mode named: the day a thirteenth tool is added it appears in the app and not
//  on the landing, or the reverse, and nothing says so.
//
//  THE MECHANISM, AND WHY THIS ONE.  Two routes were possible and both were
//  MEASURED before choosing:
//
//    1. PARSE the array literal with the TypeScript compiler's AST.  Cheap and
//       dependency-light, but it can only read LITERALS: the day an entry is
//       built by a helper, a spread or a conditional, a parser either misses it
//       silently or has to refuse.  Its blind spot would have to be written
//       down and believed.
//
//    2. TRANSPILE the module and IMPORT it, so what this script sees is the
//       exact array the application sees -- computed entries included.  The
//       risk was that registry.ts drags React and lazy Plotly imports into a
//       plain node process.  MEASURED 2026-08-17: it does not.  The registry
//       lives in its own module precisely so the menu bar can read it without
//       the plotting bundle (its own header says so), it imports only
//       `useSyncExternalStore` from react and `guideUrl` from help/guideLinks,
//       and neither is touched at module scope.  The probe imported it in
//       node v22 and reported 12 tools, 12 live.
//
//  Route 2 is therefore taken: no parser, no blind spot to declare, and if the
//  registry ever does grow an import that cannot run outside a browser the
//  failure is a thrown module error at generation time -- loud, not a short
//  list.
//
//  THE DEPENDENCY WALK is the one regex here, and it is not a data parse: it
//  finds relative import specifiers so their sources get transpiled too.  If it
//  ever misses one, the subsequent `import()` throws ERR_MODULE_NOT_FOUND.  A
//  miss cannot become a quiet under-report.
//
//  EXIT CODES.  0 wrote/emitted; 1 the registry could be read but says
//  something impossible (no live tools); 2 CANNOT RUN (no node_modules, no
//  TypeScript).  2 is not a pass: the caller must treat it as "unchecked".
//---------------------------------------------------------------------------//

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const GUI = path.join(ROOT, "gui");
const REGISTRY = path.join(GUI, "src", "ui", "methods", "registry.ts");
const TSLIB = path.join(GUI, "node_modules", "typescript", "lib", "typescript.js");
const OUT = path.join(ROOT, "generated", "methodTools.json");
const OUT_TREE = path.join(ROOT, "generated", "eduToolsTree.json");
const ACCENTS = path.join(GUI, "src", "ui", "methods", "sectionAccents.ts");
//  The families' card figures (C535 D3): the recording and the one home of
//  its closed grammar, which is transpiled beside the registry and applied here.
const FIGURES = path.join(GUI, "src", "ui", "methods", "familyFiguresRecorded.json");
const GRAMMAR = path.join(GUI, "src", "ui", "methods", "familyFigureGrammar.ts");

/** The discipline colours, READ from their one home (sectionAccents.ts) by
 *  parsing its table -- never retyped here.  Returned in the order of
 *  `disciplines`; a discipline the table lacks is a refusal, not a guess. */
function readSections(disciplines)
{
    const src = fs.readFileSync(ACCENTS, "utf8");
    const table = new Map();
    const re = /^\s*"([^"]+)":\s*\{\s*light:\s*"([^"]+)",\s*dark:\s*"([^"]+)"\s*\}/gm;
    for (const m of src.matchAll(re)) table.set(m[1], { light: m[2], dark: m[3] });
    return disciplines.map((name) =>
    {
        const a = table.get(name);
        if (!a) cannotRun(`sectionAccents.ts has no accent for the discipline "${name}"`);
        return { name, light: a.light, dark: a.dark };
    });
}

//  The transpiled copies live INSIDE gui/node_modules so that bare specifiers
//  ("react") still resolve by the ordinary upward walk, and so that nothing
//  this script writes can ever land in a commit -- node_modules is gitignored.
const WORK = path.join(GUI, "node_modules", ".cache", "choupo-methodTools");

/** The deep link is the app's existing contract (registry.ts: `?workspace=
 *  methods&tool=<id>`), and the landing must not build a second one.  It is
 *  spelled HERE, once, and travels to the page inside the artefact. */
const hrefFor = (id) => `/app/?workspace=methods&tool=${id}`;

/** The groups of a branch (C774): a node with chapters of its own is ONE group
 *  (its entry first, then every chapter below it in teaching order); a node
 *  with only nodes below it is opened and each of those is a group; a chapter
 *  of the branch itself is a group of one. */
function groupsOf(node, tix)
{
    const out = [];
    for (const c of node.children)
    {
        if (Array.isArray(c.children))
        {
            const ch = tix.chaptersUnder(c).map((x) => x.tool);
            if (!ch.length) continue;
            const direct = c.children.some((x) => typeof x.tool === "string");
            if (!direct && c.children.some((x) => Array.isArray(x.children)))
            {
                out.push(...groupsOf(c, tix));
                continue;
            }
            const e = tix.entryTool(c.id);
            out.push({ id: c.id, title: c.title, entry: e, tools: [e, ...ch.filter((t) => t !== e)] });
        }
        else if (typeof c.tool === "string" && tix.homeOf.get(c.tool) === node
            && tix.chaptersUnder(node).some((x) => x.tool === c.tool))
            out.push({ id: c.tool, title: c.label, entry: c.tool, tools: [c.tool] });
    }
    return out;
}

function cannotRun(msg)
{
    console.error(`method_tools: CANNOT RUN -- ${msg}`);
    process.exit(2);
}

function transpileClosure(ts)
{
    fs.rmSync(WORK, { recursive: true, force: true });

    const queue = [REGISTRY, GRAMMAR];
    const seen = new Set();
    while (queue.length)
    {
        const file = queue.pop();
        if (seen.has(file)) continue;
        seen.add(file);
        if (seen.size === 1)
        {
            //  The transpiled tree sits under node_modules/, where Node 18 stops
            //  looking for gui/package.json's "type": "module" and reads every
            //  .js as CommonJS (newer Node detects ES syntax, so it ran there).
            //  The cache states its own module type.
            fs.mkdirSync(WORK, { recursive: true });
            fs.writeFileSync(path.join(WORK, "package.json"), '{ "type": "module" }\n');
        }

        const src = fs.readFileSync(file, "utf8");
        const js = ts.transpileModule(src, {
            compilerOptions: {
                module: ts.ModuleKind.ESNext,
                target: ts.ScriptTarget.ES2022,
            },
        }).outputText;

        const rel = path.relative(GUI, file).replace(/\.tsx?$/, ".js");
        const dest = path.join(WORK, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, js);

        for (const m of src.matchAll(/from\s+["'](\.[^"']+)["']/g))
        {
            const bare = m[1].replace(/\.jsx?$/, "");
            for (const ext of [".ts", ".tsx"])
            {
                const cand = path.resolve(path.dirname(file), bare + ext);
                if (fs.existsSync(cand)) { queue.push(cand); break; }
            }
        }
    }

    return path.join(WORK, "src", "ui", "methods", "registry.js");
}

async function main()
{
    if (!fs.existsSync(REGISTRY))
        cannotRun(`${path.relative(ROOT, REGISTRY)} is not in this tree`);
    if (!fs.existsSync(TSLIB))
        cannotRun("gui/node_modules/typescript is absent -- run `npm install` in gui/");

    const ts = (await import(url.pathToFileURL(TSLIB).href)).default;
    const entry = transpileClosure(ts);
    const mod = await import(url.pathToFileURL(entry).href);
    const grammar = await import(url.pathToFileURL(
        path.join(path.dirname(entry), "familyFigureGrammar.js")).href);
    fs.rmSync(WORK, { recursive: true, force: true });

    const all = mod.METHOD_TOOLS;
    if (!Array.isArray(all) || all.length === 0)
    {
        console.error("method_tools: FAILED -- METHOD_TOOLS is empty or not an "
            + "array; the registry was read but says nothing.");
        return 1;
    }

    //  ONLY `live`.  A planned tool is VISIBLE in the app's own menu, where it
    //  renders disabled and states that it is a roadmap entry; a landing page
    //  has no such frame, and a link a visitor cannot use is an advertisement.
    const core = await import(url.pathToFileURL(path.join(GUI, "src", "search", "eduSearchCore.js")).href);
    const tools = all
        .filter((t) => t.status === "live")
        .map((t) => ({
            id: t.id,
            label: t.label,
            blurb: t.blurb,
            //  What the tool assumes of its reader (C548): the catalogue
            //  labels, filters and orders its cards by it.
            level: t.level,
            discipline: t.discipline,
            teaches: t.teaches,
            //  WHERE THE PAGE'S NUMBERS COME FROM (DEV.md 4c C112): the
            //  registry's own declaration, which a vitest holds equal to the
            //  origin marks the page draws.  The landing prints it on the
            //  card, so its claim about what a tool computes is per tool.
            origins: Array.isArray(t.origins) ? [...t.origins] : null,
            //  The other names a reader calls the subject (C774): from the
            //  search core's own table, the one the app's Find ranks by.
            alt: [...(core.TOOL_ALTERNATIVES[t.id] ?? [])],
            href: hrefFor(t.id),
        }));

    if (tools.length === 0)
    {
        console.error(`method_tools: FAILED -- ${all.length} tool(s) in the `
            + "registry and NONE with status 'live'.  Refusing to publish an "
            + "empty EduTools section: an empty list and a broken read look "
            + "identical on the page.");
        return 1;
    }

    //  THE PATHS (DEV.md 4c C221): METHOD_PATHS carried with each step's label
    //  and deep link resolved, so the landing draws them from the artefact and
    //  keeps no list of its own.  The link is the app's `tool=` contract plus
    //  `&path=`, so a click arrives inside the path.
    const labelOf = new Map(all.map((t) => [t.id, t.label]));
    const paths = (mod.METHOD_PATHS ?? []).map((p) => ({
        id: p.id,
        title: p.title,
        intro: p.intro,
        steps: p.steps.map((s) => ({
            tool: s.tool,
            label: labelOf.get(s.tool) ?? null,
            why: s.why,
            href: `${hrefFor(s.tool)}&path=${p.id}`,
        })),
    }));

    //  THE FAMILIES (DEV.md 4c C535, C537): METHOD_FAMILIES carried with each
    //  chapter's label and deep link, so the landing features the families
    //  from the artefact and keeps no list of its own.  A family's own link is
    //  the app's `&family=<id>` contract (registry.ts bootTool), which opens
    //  its first chapter.
    //  The `intro` of each family is the intro of the tree node that holds it
    //  (curriculumTree.ts, the one home; C674): a family with none is a refusal,
    //  because the landing and docs/ai/edutools.md print it.
    for (const f of mod.METHOD_FAMILIES ?? [])
        if (typeof f.intro !== "string" || f.intro.trim() === "")
        {
            console.error(`method_tools: FAILED -- the family node "${f.id}" has no intro `
                + "in curriculumTree.ts (a node shown as a family needs one).");
            return 1;
        }
    //  THE FIGURE OF A FAMILY'S CARD (C535 D3): a recorded engine run of one of
    //  the family's chapters, drawn once by bin/curate/c535_family_figures.py
    //  as inline SVG text.  The artefact carries the text so that every page
    //  that shows a family prints the SAME drawing.  REFUSED here: a figure of
    //  a family the registry does not have, a figure whose chapter is not a
    //  chapter of that family, and a drawing outside the closed grammar
    //  (familyFigureGrammar.ts) -- that text is printed as markup.
    const recorded = fs.existsSync(FIGURES)
        ? JSON.parse(fs.readFileSync(FIGURES, "utf8")) : { figures: {} };
    const familyIds = new Map((mod.METHOD_FAMILIES ?? []).map((f) => [f.id, f]));
    for (const [fid, fig] of Object.entries(recorded.figures ?? {}))
    {
        const fam = familyIds.get(fid);
        const fault = !fam ? "the registry has no family of that id"
            : (fig.chapters ?? []).length === 0 ? "it names no chapter"
            : (fig.chapters ?? []).find((c) => !fam.steps.some((s) => s.tool === c))
                ? `its chapter "${fig.chapters.find((c) => !fam.steps.some((s) => s.tool === c))}" is not a chapter of the family`
            : grammar.familyFigureFault(fig.svg);
        if (fault)
        {
            console.error(`method_tools: FAILED -- the figure of the family "${fid}" in `
                + `${path.relative(ROOT, FIGURES)} is refused: ${fault}.`);
            return 1;
        }
    }
    const figureOf = (fid) =>
    {
        const fig = (recorded.figures ?? {})[fid];
        return fig ? { figure: {
            caption: fig.caption, x: fig.x, y: fig.y, case: fig.case, binary: fig.binary,
            engineCommit: recorded.engineCommit, svg: fig.svg } } : {};
    };
    const families = (mod.METHOD_FAMILIES ?? []).map((f) => ({
        id: f.id,
        title: f.title,
        intro: f.intro,
        href: `/app/?workspace=methods&family=${f.id}`,
        //  Present only on a family that has a figure (C535 D3).
        ...figureOf(f.id),
        steps: f.steps.map((s) => ({
            tool: s.tool,
            label: s.label,
            why: s.why,
            href: hrefFor(s.tool),
        })),
    }));

    //  THE SHELVES (C674 S3): the catalogue's arrangement is the curricular tree
    //  (curriculumTree.ts, the one home), not the discipline.  One shelf per
    //  published child of the root, in the synthesis's order ("How Choupo
    //  works" first as written, the reference shelf last); its tools are the
    //  chapters under it in TEACHING order, never re-sorted.  The colour pair is
    //  the branch's accent, read from sectionAccents.ts through readSections.
    const sectionsByName = new Map(readSections(mod.METHOD_DISCIPLINES).map((a) => [a.name, a]));
    const tix = mod.treeIndex();
    const shelves = tix.nodes[0].node.children
        .filter((n) => n && Array.isArray(n.children) && tix.published(n))
        .map((n) =>
        {
            const a = n.accent ? sectionsByName.get(n.accent) : null;
            return {
                id: n.id, title: n.title, line: n.line ?? null,
                light: a ? a.light : null, dark: a ? a.dark : null,
                tools: tix.chaptersUnder(n).map((c) => c.tool),
                //  THE FAMILIES OF THE BRANCH (C774, review 4.1): each child of the
                //  branch is a group -- a node (a family: its entry chapter, then
                //  the rest in teaching order) or a chapter of the branch itself
                //  (a group of one).  The catalogue shows the entry and folds the rest.
                groups: groupsOf(n, tix),
            };
        });

    const doc = {
        note: "DERIVED by transpiling and importing gui/src/ui/methods/"
            + "registry.ts -- the array this file lists is the array the "
            + "application itself renders.  DO NOT EDIT BY HAND: regenerate "
            + "with bin/curate/method_tools.mjs.  Only `live` tools appear.",
        generatedFrom: "gui/src/ui/methods/registry.ts",
        label: mod.EDUTOOLS_LABEL,
        blurb: mod.EDUTOOLS_BLURB,
        //  Shelf order is the registry's, carried verbatim -- the landing
        //  groups by it and must not invent its own (owner, 2026-08-30).
        disciplines: mod.METHOD_DISCIPLINES,
        //  Each discipline's colour pair, from sectionAccents.ts (the one home);
        //  the site's catalogue sets them on each shelf (C535 slice C).
        sections: readSections(mod.METHOD_DISCIPLINES),
        //  The levels in reading order, each with the word a card prints --
        //  the registry's own, so no page spells "Introductory" itself.
        levels: (mod.METHOD_LEVELS ?? []).map((k) => ({
            id: k, label: mod.METHOD_LEVEL_LABEL?.[k] ?? k })),
        //  The four origin words, in order, with what each means -- the same
        //  home (originKinds.ts) the app's legend reads.
        origins: (mod.ORIGIN_KINDS ?? []).map((k) => ({
            word: k, meaning: mod.ORIGIN_MEANING?.[k] ?? null })),
        paths,
        shelves,
        families,
        liveTools: tools.length,
        registryTools: all.length,
        tools,
    };

    const text = JSON.stringify(doc, null, 2) + "\n";

    //  THE TREE (C674 S1): every node with its path, its published flag, its
    //  chapter count and its resolved chapters; every tool with its home node
    //  and the nodes that refer to it.  Derived from the one tree, any depth.
    const idx = mod.treeIndex();
    const isLiveTool = (t) => tools.some((x) => x.id === t);
    const nodesOut = idx.nodes.map(({ node, path: p }) => ({
        id: node.id,
        title: node.title,
        path: p.map((n) => n.id),
        line: node.line ?? null,
        intro: node.intro ?? null,
        entry: node.entry ?? null,
        sequence: node.sequence === true,
        lookup: node.lookup === true,
        published: idx.published(node),
        chapterCount: idx.chaptersUnder(node).length,
        chapters: idx.chaptersUnder(node).map((c) => ({
            tool: c.tool, label: c.label, why: c.why, href: hrefFor(c.tool) })),
        toWrite: node.children.filter((c) => "toWrite" in c)
            .map((c) => ({ id: c.toWrite, title: c.title, backlog: c.backlog ?? null })),
        seeAlso: (node.seeAlso ?? []).filter((s) => isLiveTool(s.tool))
            .map((s) => ({ tool: s.tool, why: s.why })),
    }));
    const treeDoc = {
        note: "DERIVED from gui/src/ui/methods/curriculumTree.ts and the registry by "
            + "bin/curate/method_tools.mjs.  DO NOT EDIT BY HAND.  A node is published "
            + "when a live tool is a chapter below it; to-write entries are listed per "
            + "node and drawn nowhere.",
        generatedFrom: "gui/src/ui/methods/curriculumTree.ts",
        nodes: nodesOut,
        tools: tools.map((t) => ({
            id: t.id,
            home: idx.homeOf.get(t.id)?.id ?? null,
            family: mod.familyOf(t.id)?.id ?? null,
            referencedFrom: idx.nodes.filter(({ node }) =>
                (node.seeAlso ?? []).some((s) => s.tool === t.id)).map(({ node }) => node.id),
        })),
    };
    const treeText = JSON.stringify(treeDoc, null, 2) + "\n";

    if (process.argv.includes("--emit"))
    {
        //  writeSync, not process.stdout.write: on a PIPE the latter is
        //  asynchronous, and the process.exit() below cuts it at the pipe
        //  buffer (64 KiB).  The document passed that size on 2026-11-03
        //  (C212's two pages) and check_method_tools read a truncated JSON.
        fs.writeSync(1, text);
        return 0;
    }

    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, text);
    fs.writeFileSync(OUT_TREE, treeText);
    console.log(`method_tools: wrote ${path.relative(ROOT, OUT)} -- `
        + `${tools.length} live tool(s) of ${all.length} in the registry`);
    return 0;
}

main().then((c) => process.exit(c), (e) => {
    console.error("method_tools: FAILED -- could not evaluate the registry:");
    console.error(e && e.stack ? e.stack : String(e));
    process.exit(1);
});
