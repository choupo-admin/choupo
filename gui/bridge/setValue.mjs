// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// setValue -- the bridge's "Save to case" (C590): ONE value into a case folder,
// written by the ENGINE (bin/choupo-set), never by the GUI.  The endpoint takes
// a file:path and a value, never content, so the GUI cannot send its own
// serialization of a dictionary.  After the write the engine's lint runs; a
// case that no longer lints is put back byte for byte.
//
// Refuses a bundled tutorial (inside the repository's tutorials/): saving there
// would dirty a tracked tree.  Duplicate the case first.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";

export function isBundledTutorial(dir, projectRoot) {
  let d;
  try { d = realpathSync(resolve(dir)); } catch { d = resolve(dir); }
  let t;
  try { t = realpathSync(join(projectRoot, "tutorials")); } catch { t = join(projectRoot, "tutorials"); }
  return d === t || d.startsWith(t + sep);
}

// "0/feed:T" or "system/flowsheetDict:units[0].operation.x" -> the file inside
// the case (so it can be restored); a bare units[...] path means flowsheetDict.
export function targetFile(target) {
  const i = String(target).indexOf(":");
  return i < 0 ? "system/flowsheetDict" : String(target).slice(0, i);
}

function engine(projectRoot, args) {
  try {
    const out = execFileSync(join(projectRoot, "bin", "choupo-set"), args,
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30000 });
    return { ok: true, out };
  } catch (e) {
    return { ok: false, out: String(e.stderr || e.message).trim() };
  }
}

// -> { status, body }.  `dryRun` returns the diff only (the GUI shows it and
// asks); the real call writes, lints, and restores on a failed lint.
export function saveValue({ dir, target, value, dryRun }, projectRoot) {
  if (!dir || !target || value === undefined || value === "")
    return { status: 400, body: { error: "dir, target and value are required" } };
  if (!existsSync(dir)) return { status: 404, body: { error: `no case at ${dir}` } };
  if (isBundledTutorial(dir, projectRoot))
    return { status: 403, body: { error: "a bundled tutorial is read-only here: duplicate the case, then save into the copy" } };
  const args = ["--json", ...(dryRun ? ["--dry-run"] : []), dir, String(target), String(value)];
  if (dryRun) {
    const r = engine(projectRoot, args);
    if (!r.ok) return { status: 422, body: { error: r.out } };
    return { status: 200, body: { ...JSON.parse(r.out), written: false } };
  }
  const file = join(dir, targetFile(target));
  const original = existsSync(file) ? readFileSync(file) : null;
  const r = engine(projectRoot, args);
  if (!r.ok) return { status: 422, body: { error: r.out } };
  const diff = JSON.parse(r.out);
  let lint = { ok: true, out: "" };
  try {
    lint.out = execFileSync(join(projectRoot, "bin", "choupo-lint"), [dir],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
  } catch (e) {
    lint = { ok: false, out: String(e.stdout || "") + String(e.stderr || e.message) };
  }
  if (!lint.ok) {
    if (original) writeFileSync(file, original);
    return { status: 422, body: { error: "the engine's lint refused the new value; the file was put back", lint: lint.out.slice(-1500) } };
  }
  return { status: 200, body: { ...diff, lint: "ok" } };
}
