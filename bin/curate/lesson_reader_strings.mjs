// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// lesson_reader_strings -- every piece of text in gui/src/ui/methods that can
// reach a reader, as JSON [[file, line, text], ...] on stdout: string and
// template literals and JSX text of the .ts/.tsx files (comments, import and
// export paths, test files, type literals and `fedBy` values are not text),
// and the drawn fields of lessonReferences.json (text, note, pageSources).  A template's ${...} holes read as {}.
// Used by check_lesson_internal_talk.py.
//     node bin/curate/lesson_reader_strings.mjs <root>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] ?? path.join(here, "..", ".."));
const tsPath = path.join(here, "..", "..", "gui", "node_modules", "typescript", "lib", "typescript.js");
const ts = (await import(pathToFileURL(tsPath).href)).default;

const METHODS = path.join(root, "gui", "src", "ui", "methods");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

const out = [];
for (const file of walk(METHODS).sort()) {
  const rel = path.relative(METHODS, file).split(path.sep).join("/");
  if (rel === "lessonReferences.json") {
    // Only the fields the page draws: `text`, `note`, `pageSources`
    // (lessonReferences.ts: `verified` and `about` are never drawn).
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      const m = /^\s*"(text|note|pageSources)":\s*("(?:[^"\\]|\\.)*")/.exec(line);
      if (m) out.push([rel, i + 1, JSON.parse(m[2])]);
    });
    continue;
  }
  if (!/\.tsx?$/.test(rel) || /\.(test|d)\.tsx?$/.test(rel)) continue;
  const src = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true,
    rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const push = (node, text) => {
    out.push([rel, src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1, text]);
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isTypeNode(node)) return;
    // `fedBy` names the data file behind a chapter (the developer's note).
    if (ts.isPropertyAssignment(node) && node.name.getText(src) === "fedBy") return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) push(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      push(node, node.head.text + node.templateSpans.map((s) => "{}" + s.literal.text).join(""));
      node.templateSpans.forEach((s) => visit(s.expression));
      return;
    } else if (ts.isJsxText(node)) {
      if (node.text.trim()) push(node, node.text.replace(/\s+/g, " "));
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
}
process.stdout.write(JSON.stringify(out));
