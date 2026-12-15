#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_concept_links -- the published list of EduTool concepts describes the lessons as they are.

    bin/curate/check_concept_links.py

THE DEFECT IT NAMES.  `generated/conceptLinks.json` and the page
`docs/ai/edutools-concepts.md` print how many concepts the EduTools explain,
where each one is explained and how many chapters link to it.  A lesson edit
(a `defines` added, a section retitled, a `{@id|text}` mark inserted) that does
not regenerate them leaves an assistant sending a student to a section that no
longer exists, and the guide quoting a count that no longer holds.  Every
number there is derived; this gate is the "says so" when a derived file has
fallen behind (C719 S5, docs/design/c719-concept-links.md sections 3 and 4).

WHAT IS CHECKED
  1.  The lessons are re-derived HERE (`concept_links.mjs --emit`: the
      project's own Vite loads the concept index the application builds) and
      compared with `generated/conceptLinks.json`, byte for byte.
  2.  `docs/ai/edutools-concepts.md` equals a fresh render of that JSON
      (`gen_ai_concepts.py --check`).
  3.  `docs/ai/edutools.md` points at the concepts page (a reader of the
      catalogue is told where the sections that explain a concept are listed).

NOT CHECKED, stated: whether a concept is well explained, or every mention is
linked (the vitest `gui/tests/conceptLinks.test.ts`, rules L1-L8, does the
second; the first is a reader's).

EXIT 0 pass, 1 fail, 2 CANNOT RUN (no gui/node_modules).  2 is not a pass;
bin/runTests reports it as SKIPPED."""
import pathlib
import os
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
GENERATOR = ROOT / "bin" / "curate" / "concept_links.mjs"
ARTEFACT = ROOT / "generated" / "conceptLinks.json"
PAGE = ROOT / "docs" / "ai" / "edutools-concepts.md"
CATALOGUE = ROOT / "docs" / "ai" / "edutools.md"
REMEDY = ("REMEDY: run `node bin/curate/concept_links.mjs` then "
          "`python3 bin/curate/gen_ai_concepts.py`; both files are derived from the "
          "lessons and never edited by hand.")


def main():
    if not (ROOT / "gui" / "node_modules").is_dir():
        print("check_concept_links: CANNOT RUN -- gui/node_modules is absent, so the "
              "lessons cannot be evaluated")
        return 2
    try:
        r = subprocess.run(["node", str(GENERATOR), "--emit"], cwd=str(ROOT),
                           env={**os.environ, "CHOKIDAR_USEPOLLING": "1"},  # vite in middleware mode still watches its config deps; on a laptop with many worktrees inotify runs out (EMFILE) -- polling needs none
                           capture_output=True, text=True, timeout=300)
    except (OSError, subprocess.TimeoutExpired) as e:
        print(f"check_concept_links: CANNOT RUN -- node on the generator: {e}")
        return 2
    if r.returncode == 2:
        print("check_concept_links: CANNOT RUN -- " + (r.stderr.strip() or "the generator cannot run"))
        return 2
    problems = []
    if r.returncode != 0:
        problems.append("the lessons could not be evaluated: "
                        + " | ".join((r.stderr or r.stdout).strip().splitlines()[:4]))
    elif not ARTEFACT.is_file() or ARTEFACT.read_text(encoding="utf-8") != r.stdout:
        problems.append("generated/conceptLinks.json is STALE against the lessons -- the "
                        "AI page and the guide would describe concepts that have moved")
    if not PAGE.is_file():
        problems.append("docs/ai/edutools-concepts.md is missing")
    elif not problems:
        c = subprocess.run([sys.executable, str(ROOT / "bin/curate/gen_ai_concepts.py"), "--check"],
                           cwd=str(ROOT), capture_output=True, text=True)
        if c.returncode != 0:
            problems.append("docs/ai/edutools-concepts.md is STALE against generated/conceptLinks.json")
    if not CATALOGUE.is_file() or "edutools-concepts.md" not in CATALOGUE.read_text(encoding="utf-8"):
        problems.append("docs/ai/edutools.md does not point at edutools-concepts.md "
                        "(change bin/curate/gen_ai_edutools.py)")
    if problems:
        print("check_concept_links: FAIL")
        for p in problems:
            print("  - " + p)
        print("  " + REMEDY)
        return 1
    print("check_concept_links: OK -- generated/conceptLinks.json equals a fresh derivation "
          "of the lessons, docs/ai/edutools-concepts.md equals its render, docs/ai/edutools.md points at it "
          "(NOT checked: that a mention is linked, which gui/tests/conceptLinks.test.ts holds)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
