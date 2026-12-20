# EduTools builder brief -- the common part of every slice

Read by every general (subagent) of the EduTools session before its own task.
The task brief names the item, the design and the files; this file is what is
the same for all.  Written 2026-12-19 after a day in which each omission
below cost one validation round.

## 0. Setup, in your own worktree only

    git fetch origin claude/choupo-simulator-new-session-s494v2 && git merge --no-edit FETCH_HEAD
    [ -e gui/node_modules ] || ln -s /home/user/choupo/gui/node_modules gui/node_modules   # never commit it
    source /home/user/choupo/etc/bashrc        # the PRIMARY checkout is built; runCase/runTests use its binaries

Never write under `/home/user/choupo` itself; never use the git stash; never
push; never run `bin/integrate`, a sweep, or the whole vitest suite (the
architect does).  Do not run `make all` unless your task says so.  Budget:
about 60 tool calls; if the slice is larger, deliver a coherent part and say
what is left.

## 1. Rules (CLAUDE.md is the authority)

* Stage per file (never the stage-everything forms of git add).  Commit with
  `git -c user.name="Vítor Geraldes" -c user.email="talentgroundlda@gmail.com" commit --author="Vítor Geraldes <talentgroundlda@gmail.com>"`;
  no `Co-Authored-By`, no session trailer.
* Repository text is English (US).  Never name competitor products.
* ZERO physics in TypeScript: every number shown comes from an engine run or
  a golden `expected` row, read by a facts module or a generated table;
  ratios, sums and roundings are page arithmetic, in ONE function, marked
  `page`.  No engine number typed in lesson prose.
* One quantity, one value: a number the reader sees twice is read from one
  place, and a test holds the two equal.
* User-visible text never says "you/your".  Avoid sentences of absence
  ("the engine has no X", "there is no Y", "does not", "missing") in lesson
  and tool files: write what IS; the gate `check_lesson_absence_claims`
  reads code and prose alike.
* Goldens only through `bin/runTests --record <case dir>`; use the
  `choupo-record` skill before writing any dictionary; a dictionary HEADER
  carries no result number (results go in the README, marked to golden rows).
* Dates come from `date`.

## 2. A new file needs

* `.ts/.tsx/.py` : the licence banner of a sibling file (holder line and
  SPDX line inside the FIRST comment block).
* generated `.json` : a generator under `bin/curate/` with `--check`, an
  `_e(...)` row in `bin/curate/generated_artefacts.py`, a row in `REUSE.toml`
  (the block listing `gui/src/ui/methods/*.json`), exec bit on the script
  (`git update-index --chmod=+x`).
* a text fixture : under `gui/tests/fixtures/` as `.json`, `.csv` or `.log.txt`.
* a design under `docs/design/` : a row in `docs/architecture/decision-records.md`
  (`python3 bin/curate/check_decision_index.py`; it has a `--write` for the counts).

## 3. A chapter (handbook form)

Template: a recent one, e.g. `ordersOfMagnitude{Lesson,Facts}.ts` +
`OrdersOfMagnitudeTool.tsx` + `gui/tests/ordersOfMagnitude.test.ts`, or
`ionicSolutions*`.  It touches: `registry.ts` (the id in the `MethodToolId`
union AND the entry; blurb at most twelve words; `origins` exactly the marks
the page draws; `theory:` an existing `\label`), `MethodsWorkspace.tsx` (lazy
import and the `tool === "<id>"` arm), `curriculumTree.ts`,
`gui/tests/lessonQuiz.test.ts` and `lessonDocument.test.ts` lists,
`gui/tests/curriculumTree.test.ts` live count, `lessonReferences.json`.
A chapter that is NOT complete stays `status: "planned"` with `fedBy`, is
listed in `UNDER_CONSTRUCTION` of `gui/tests/methodMounting.test.ts` and is
kept out of the tree.  Concept homes by `defines`, marks `{@id|text}`; rules
L1-L8, D1/D2 in `gui/tests/conceptLinks.test.ts`; debt rows only with a
written reason.  Every equation's symbols glossed (`where`).  Knobs declared
in `DOMAINS` of `bin/curate/check_lesson_knob_domains.py`.
Documentation in the same slice: Theory Guide `\subsection` with `\label`
and `\cite` of existing keys, EduTools Guide section, `docs/tutorials-catalogue.md`
"read by", BRAIN "WHAT CHANGED LAST" (newest first, keep ten, oldest to
`docs/architecture/brain-changed-archive.md`) with a WEAK line; BACKLOG row
progress (never DONE with a rank).  Do not rebuild PDFs.

## 4. Regenerate, then check, before the commit

    for i in 1 2 3; do CHOKIDAR_USEPOLLING=1 node bin/curate/concept_links.mjs && break; done
    python3 bin/curate/gen_ai_concepts.py; node bin/curate/method_tools.mjs; python3 bin/curate/gen_ai_edutools.py
    # if cases or READMEs moved:
    python3 bin/curate/case_manifest.py; python3 bin/curate/release_inventory.py; python3 bin/curate/gen_tutorials_guide.py
    python3 bin/curate/gen_brain_facts.py
    # if \cite keys moved: python3 bin/curate/gen_theory_bibliography.py

Gates (each seconds; ALL must be OK):

    for g in check_lesson_typed_numbers check_lesson_references check_lesson_prose_citations \
             check_lesson_symbols check_lesson_absence_claims check_lesson_knob_domains \
             check_source_headers check_header_numbers check_theory_citations \
             check_origin_vocabulary check_decision_index check_readme_numbers \
             check_pins_fresh check_brain_fresh check_ai_manual_sizes; do
      python3 bin/curate/$g.py > /tmp/g.$$ 2>&1 || { echo "RED $g"; tail -5 /tmp/g.$$; }; done
    python3 bin/curate/generated_artefacts.py --check; python3 bin/curate/case_manifest.py --check
    python3 bin/curate/repoint_lesson_citations.py --check

(`check_backlog` lists commits absent from a cloud clone: ignore only those
lines.)

Tests (cd gui): `npx tsc --noEmit -p .` clean, your own test files, and

    npx vitest run tests/conceptLinks.test.ts tests/conceptCard.test.ts tests/curriculumTree.test.ts \
      tests/methodFamilies.test.ts tests/lessonQuiz.test.ts tests/lessonDocument.test.ts \
      tests/methodMounting.test.ts tests/methodOrigins.test.ts tests/methodPaths.test.ts \
      tests/methodTheoryAnchors.test.ts tests/guideAnchorsExist.test.ts tests/noReaderAddress.test.ts \
      tests/eduToolsFind.test.ts tests/chapterOrder.test.ts

A test that reads a witness output refuses in a worktree ("WITNESS OUTPUT
REFUSED"): name it in the report, do not build.

## 5. Report

Bad news first.  Commit sha; what the reader sees and the run or golden row
behind each number; what the reader sees twice; homes with their card text;
which gates and tests ran; what is not done and why.
