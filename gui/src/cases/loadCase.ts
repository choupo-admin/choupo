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
  loadCase -- load the user's OWN case INTO the GUI from explicit input, with
  NO bridge and NO disk snooping.  Two paths, both fully client-side (so they
  work on the hosted site):

    * openCaseZip()    -- pick a .zip (the one "Download case (.zip)" produced,
                          a collaborator's, or one a student made with the
                          OS's own "Compress"); unzip in memory and locate the
                          ONE case in it (caseArchive.ts holds that rule).
                          EVERY browser.
    * openCaseFolder() -- pick a real folder via the File System Access API
                          (Chromium) or `<input webkitdirectory>` (Firefox,
                          Safari) and read it (one-shot).

  Both locate the case through the SAME rule (`caseFromEntries` in
  caseArchive.ts: the case root is the outermost folder holding
  `system/controlDict`; OS junk dropped; a non-text file or a file outside
  the case folder left out and NAMED), and build the in-memory CaseFiles
  through the SAME `filesToCaseFiles` contract the bundled tutorials use, then
  the caller hands it to `loadExternalCase`.  The folder route used to keep
  its own reader: no root rule (a parent folder opened as a broken case) and
  every file decoded as text (a PDF beside the dicts became a mangled copy
  under its own name) -- DEV.md 4c C110 G6.
  The browser never reaches the disk on its own -- the user explicitly hands
  over the .zip or grants the folder.
\*---------------------------------------------------------------------------*/

import { caseFromEntries, caseFromZipBytes, isGeneratedOutput, CaseArchiveRefusal } from "./caseArchive.js";
import { parseAiAnswer, answerHasControlDict, answerCaseName } from "../agent/clipboardContext.js";
import { filesToCaseFiles } from "./tutorials.js";
import type { CaseFiles } from "../case/types.js";

/** True on Chromium (Chrome/Edge/Brave); false on Firefox/Safari. */
export const SUPPORTS_DIR_PICKER =
  typeof window !== "undefined" &&
  typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";

/** Run outputs and tool trees are not read (one home: caseArchive.ts). */
const SKIP = isGeneratedOutput;

/** A file larger than this is not read from a picked folder: no dict comes
 *  near it, and a video kept in the folder would otherwise be loaded whole
 *  into the page.  It is left out and NAMED, never silently. */
export const FOLDER_FILE_LIMIT_BYTES = 4 * 1024 * 1024;

/** What an open picker yields: the display name, the parsed in-memory CaseFiles,
 *  AND the pre-parse raw {relPath: rawText} source map.  The raw map is the exact
 *  source bytes the workspace importer must write to disk ("Open materialises"),
 *  so the on-disk case is byte-identical to what the student handed over. */
export interface OpenedCase {
  name: string; files: CaseFiles; raw: { [rel: string]: string };
  /** Files left out that the student should be told about (a .zip's
   *  non-text files, files outside its case folder).  Absent = none. */
  notices?: string[];
}

/** The picker's filter: .zip by extension and by the two MIME types browsers
 *  report for it (Windows says application/x-zip-compressed).  Other archive
 *  formats are refused by caseFromZipBytes, naming what they are. */
export const ZIP_ACCEPT = ".zip,application/zip,application/x-zip-compressed";

/** Open a hidden file picker for a single .zip and return its parsed case.
 *  Throws a CaseArchiveRefusal (message for the student) when the file is not
 *  a .zip or holds no case / several cases. */
export async function openCaseZip(): Promise<OpenedCase | null> {
  const file = await pickFile(ZIP_ACCEPT);
  if (!file) return null;
  return openedCaseFromZip(new Uint8Array(await file.arrayBuffer()), file.name);
}

/** A .zip's bytes -> the OpenedCase every open route feeds the same funnel.
 *  Exported for the round-trip test. */
export function openedCaseFromZip(bytes: Uint8Array, fileName: string): OpenedCase {
  const c = caseFromZipBytes(bytes, fileName);
  return { name: c.name, files: filesToCaseFiles(c.name, c.files), raw: c.files,
    notices: c.notices.length > 0 ? c.notices : undefined };
}

/** An assistant's pasted answer (brief.md section 2) -> the OpenedCase every
 *  open route feeds the same funnel.  Pure.  Throws a CaseArchiveRefusal, the
 *  message addressed to the student (and pastable to the assistant), when the
 *  answer is not a complete case: the parser's refusals, or "changes only".
 *  `name` overrides the name proposed from the answer's DESIGN.md title. */
export function openedCaseFromAnswer(text: string, name?: string): OpenedCase {
  const a = parseAiAnswer(text);
  if (a.refusal) throw new CaseArchiveRefusal(a.refusal);
  if (!answerHasControlDict(a))
    throw new CaseArchiveRefusal(
      "These are changes to a case (no `system/controlDict`), and no case is open.  "
      + "Open the case first (its .zip, or the assistant's first full answer), then paste this.");
  const entries: { [path: string]: Uint8Array } = {};
  const enc = new TextEncoder();
  for (const f of a.files) entries[f.path] = enc.encode(f.content);
  const typed = (name ?? "").trim();
  const c = caseFromEntries(entries, typed || answerCaseName(a), "answer");
  const display = typed || c.name;
  const notices = [...c.notices];
  if (a.fenceFiles > 0)
    notices.push(`Removed code-fence lines from ${a.fenceFiles} file(s).`);
  if (a.normalisedChars > 0)
    notices.push(`Turned ${a.normalisedChars} invisible or curly character(s) the chat window added (no-break spaces, zero-width characters, curly quotes) into plain ones.`);
  let files: CaseFiles;
  try { files = filesToCaseFiles(display, c.files); }
  catch (e) {
    // filesToCaseFiles words its refusals for a bundled tutorial; say them for the answer.
    const msg = (e as Error).message;
    const missing = /missing required file '([^']+)'/.exec(msg);
    throw new CaseArchiveRefusal(missing
      ? `The answer has no \`${missing[1]}\`.  Ask the assistant to send \`${missing[1]}\`, `
        + `ending with \`=== END FILE ===\`.`
      : /neither system\/flowsheetDict nor system\/propsDict/.test(msg)
        ? "The answer has neither `system/flowsheetDict` nor `system/propsDict`.  Ask the assistant to send one."
        : msg);
  }
  return { name: display, files, raw: c.files, notices: notices.length > 0 ? notices : undefined };
}

/**
 * Open a real folder and read it one-shot into a case.  Uses the File System
 * Access API `showDirectoryPicker` on Chromium; falls back to an
 * `<input webkitdirectory>` element on Firefox / Safari (which lack the picker
 * but DO support the directory input).  Works in every modern browser now.
 */
export async function openCaseFolder(): Promise<OpenedCase | null> {
  const picker = (window as unknown as {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandleLike>;
  }).showDirectoryPicker;
  if (typeof picker !== "function") return openCaseFolderInput();  // Firefox / Safari
  let dir: FileSystemDirectoryHandleLike;
  try {
    dir = await picker();
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;  // user cancelled
    throw e;
  }
  return readFolderHandle(dir);
}

/** Read a picked folder handle into a case, through the one rule.  Exported
 *  so a test can hand it a folder made of plain objects. */
export async function readFolderHandle(dir: FileSystemDirectoryHandleLike): Promise<OpenedCase> {
  const entries: { [rel: string]: Uint8Array } = {};
  const tooLarge: string[] = [];
  await readDir(dir, "", entries, tooLarge);
  return openedCaseFromFolder(entries, dir.name || "opened-folder", tooLarge);
}

/** A picked folder's files (paths relative to that folder, as bytes) -> the
 *  OpenedCase every open route feeds the same funnel.  Pure; throws a
 *  CaseArchiveRefusal naming the folder when it holds no case or several. */
export function openedCaseFromFolder(
  entries: { [rel: string]: Uint8Array }, folderName: string, tooLarge: readonly string[] = [],
): OpenedCase {
  const c = caseFromEntries(entries, folderName, "folder");
  const notices = [...c.notices];
  if (tooLarge.length > 0)
    notices.push(`Left out ${tooLarge.length} file(s) larger than `
      + `${FOLDER_FILE_LIMIT_BYTES / (1024 * 1024)} MB: ${[...tooLarge].sort().join(", ")}.`);
  return { name: c.name, files: filesToCaseFiles(c.name, c.files), raw: c.files,
    notices: notices.length > 0 ? notices : undefined };
}

/**
 * Firefox / Safari fallback: pick a folder via `<input type="file" webkitdirectory>`
 * and read every file (one-shot, no live handle to write back).  `webkitRelativePath`
 * carries the in-folder path ("caseName/system/controlDict"); we strip the top
 * segment so the case root matches the showDirectoryPicker path.
 */
async function openCaseFolderInput(): Promise<OpenedCase | null> {
  const list = await pickFolder();
  if (!list || list.length === 0) return null;
  return readFolderFileList(Array.from(list));
}

/** The `<input webkitdirectory>` file list -> a case, through the one rule.
 *  Each file's `webkitRelativePath` starts with the picked folder's own name,
 *  which is stripped so the paths match the directory-picker route.
 *  Exported for the test. */
export async function readFolderFileList(list: readonly File[]): Promise<OpenedCase> {
  const entries: { [rel: string]: Uint8Array } = {};
  const tooLarge: string[] = [];
  let root = "";
  for (const f of list) {
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const slash = rel.indexOf("/");
    if (!root && slash > 0) root = rel.slice(0, slash);
    const sub = slash >= 0 ? rel.slice(slash + 1) : rel;
    if (SKIP(sub)) continue;
    if (f.size > FOLDER_FILE_LIMIT_BYTES) { tooLarge.push(sub); continue; }
    entries[sub] = new Uint8Array(await f.arrayBuffer());
  }
  return openedCaseFromFolder(entries, root || "opened-folder", tooLarge);
}

// --- helpers ----------------------------------------------------------------

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    input.addEventListener("change", () => {
      const f = input.files && input.files[0] ? input.files[0] : null;
      document.body.removeChild(input);
      resolve(f);
    }, { once: true });
    // If the dialog is dismissed with no file, there is no reliable event; the
    // input is simply left detached on next pick. Good enough for a picker.
    document.body.appendChild(input);
    input.click();
  });
}

/** Firefox / Safari folder picker via `<input webkitdirectory>` (one-shot read). */
function pickFolder(): Promise<FileList | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    (input as unknown as { webkitdirectory: boolean }).webkitdirectory = true;
    input.multiple = true;
    input.style.display = "none";
    input.addEventListener("change", () => {
      const fl = input.files;
      document.body.removeChild(input);
      resolve(fl && fl.length ? fl : null);
    }, { once: true });
    document.body.appendChild(input);
    input.click();
  });
}

/** Minimal structural type for the FS Access API (TS lib may lack it). */
export interface FileSystemDirectoryHandleLike {
  name: string;
  values(): AsyncIterable<FileSystemHandleLike>;
}
export interface FileSystemHandleLike {
  kind: "file" | "directory";
  name: string;
  getFile?: () => Promise<File>;
  values?: () => AsyncIterable<FileSystemHandleLike>;
}

/** Read a folder's files as BYTES: whether a file is text is decided by
 *  the bytes, in caseFromEntries, never here. */
async function readDir(dir: FileSystemDirectoryHandleLike, prefix: string,
  out: { [rel: string]: Uint8Array }, tooLarge: string[]): Promise<void> {
  for await (const entry of dir.values()) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (SKIP(rel)) continue;
    if (entry.kind === "directory" && entry.values) {
      await readDir(entry as unknown as FileSystemDirectoryHandleLike, rel, out, tooLarge);
    } else if (entry.kind === "file" && entry.getFile) {
      const f = await entry.getFile();
      if (f.size > FOLDER_FILE_LIMIT_BYTES) { tooLarge.push(rel); continue; }
      out[rel] = new Uint8Array(await f.arrayBuffer());
    }
  }
}
