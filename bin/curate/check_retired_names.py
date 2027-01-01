#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Retired-name gate: no SOURCE a student reads may teach a retired
architecture spelling.  A green case with a false comment teaches the wrong
layout.  Three contextual scans -- a record's HOME decides what is retired
there, never a global grep of one word (identity{} inside an asset's
provenance{} is legitimate; the runtime class ThermoPackage is legitimate;
the refusal messages themselves must pronounce the old names):

1. COMPONENT corpus (data/standards/components, data/groupEstimative,
   tutorials .../constant/components/*.dat): the component grammar is FLAT
   -- block spellings (identity/critical/liquidPure/gasIdeal/component{}),
   the bare `nonvolatile <bool>` and any `speciesMap` are offenders, in
   keys AND in comment prose (whitespace/backtick tolerant).

2. TUTORIAL sources (dicts, README, .cho -- not generated output): retired
   case-grammar homes.  Lines explicitly marked as history ("was",
   "retired", "renamed", ...) are allowed.

3. src/: `translateV2` must not exist anywhere.

4. Aggregated-snapshot spelling: writers/migrators (bin/curate),
   teaching docs (docs/ai) and src comments speak streamFaces/faces{}
   -- never the retired aggregated `streams` name.

Exit 1 listing offenders."""
import re
import sys
from pathlib import Path
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalogue  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]

#  A SCAN OVER NOTHING IS NOT A CLEAN TREE (2026-08-15, fleet census).  This
#  gate shared the check_true_ions death shape with thirteen other scanners:
#  rename a scanned root and rglob returns nothing, zero offenders are found
#  over zero subjects, and the gate goes permanently green.  Refuse an absent
#  root BEFORE any scan -- and before the snapshot-scope self-test below,
#  which builds its own temp tree and would keep passing over an absent
#  corpus.  The collapsed-count floor lives beside the final verdict.
SCAN_ROOTS = ("data/standards/components", "data/groupEstimative",
              "tutorials", "src", "bin/curate", "docs/ai", "docs",
              "gui/schemas/operations")
for _r in SCAN_ROOTS:
    if not (ROOT / _r).is_dir():
        print("RETIRED-NAME GATE FAILED: scan root '%s' does not exist --"
              " this gate cannot see what it audits, and a green verdict"
              " over an absent tree would be the check_true_ions failure"
              " again." % _r)
        sys.exit(1)

bad = []
scanned = 0                           # files actually read, all six scans

HISTORY = ("was ", "previously", "renamed", "retired", "old ", "legacy",
           "propertyData")


def allowed_history(txt, start):
    line = txt[max(0, txt.rfind("\n", 0, start)):
               txt.find("\n", start)].lower()
    return any(h in line for h in HISTORY)


# ---- 1. component corpus ---------------------------------------------------
COMP_PATTERNS = [
    (re.compile(r"^\s*(identity|critical|liquidPure|gasIdeal|component)"
                r"\s*\n\s*\{", re.M), "block-form component layout"),
    (re.compile(r"`?nonvolatile`?\s*=?\s*`?(true|false)\b"),
     "bare nonvolatile bool (the category is `role nonvolatile;`)"),
    (re.compile(r"speciesMap"), "speciesMap (spelled dissociatesTo{})"),
]

comp_files = []
comp_files += catalogue.paths()
comp_files += (ROOT / "data" / "groupEstimative" / "salts").glob("*.dat")
for f in (ROOT / "tutorials").rglob("*.dat"):
    parts = f.parts
    if "components" in parts and "constant" in parts:
        comp_files.append(f)

for f in comp_files:
    try:
        txt = f.read_text(errors="replace")
    except OSError:
        continue
    scanned += 1
    for pat, label in COMP_PATTERNS:
        if pat.search(txt):
            bad.append(f"{f.relative_to(ROOT)}: {label}")
            break

# ---- 2. tutorial sources ---------------------------------------------------
TUT_PATTERNS = [
    (re.compile(r"electrolyte/ions\.dat"), "electrolyte/ions.dat"),
    (re.compile(r"constant/propertyDict"), "constant/propertyDict"),
    (re.compile(r"constant/thermoPackage\b"), "constant/thermoPackage"),
    (re.compile(r"`?nonvolatile`?\s*=?\s*`?true\b"),
     "nonvolatile true (the category is `role nonvolatile;`)"),
    (re.compile(r"component\.speciesMap|speciesMap\s*\{"), "speciesMap"),
    (re.compile(r"translateV2"), "translateV2"),
]

for f in (ROOT / "tutorials").rglob("*"):
    if not f.is_file() or f.suffix == ".dat":
        continue                      # .dat handled by the component scan
    n = f.name
    if n.startswith("log.choupo") or n == "expected" or f.suffix in (".csv",
                                                                     ".ods"):
        continue
    sf = str(f)
    if any(x in sf for x in ("/reports/", "/converged/", "/iterations/",
                             "/.build/", "/code/")):
        continue                      # generated output / compiled artifacts
    try:
        txt = f.read_text(errors="replace")
    except OSError:
        continue
    scanned += 1
    for pat, label in TUT_PATTERNS:
        for m in pat.finditer(txt):
            if allowed_history(txt, m.start()):
                continue
            bad.append(f"{f.relative_to(ROOT)}: {label}")
            break
        else:
            continue
        break

# ---- 3. src/: translateV2 is gone ------------------------------------------
for f in (ROOT / "src").rglob("*"):
    if f.suffix not in (".H", ".cpp"):
        continue
    try:
        if "translateV2" in f.read_text(errors="replace"):
            bad.append(f"{f.relative_to(ROOT)}: translateV2 in src/")
        scanned += 1
    except OSError:
        continue

# ---- 4. aggregated-snapshot spelling: streamFaces/faces{}, never streams ----
# The aggregated instant snapshot is the `streamFaces` file (faces{} block).
# No writer, migrator, source comment or teaching doc may spell the retired
# aggregated name.  Word-boundary regexes: `0/streamFaces` does NOT match.
AGG = re.compile(r"0/streams\b|<t>/streams\b|<n>/streams\b"
                 r"|latest/streams\b|\.\./streams\b")


def tutorial_snapshot_scan_files(tutorials_root):
    """The tutorial files the aggregated-snapshot scan covers.  The AUTHORED
    `0/` directory is IN scope (the 0/<stream> and 0/internalStates/<unit>
    headers teach students); numbered TRANSIENT instants (50/, 0.01/,
    iterations/NNNNNN) and other run outputs are not."""
    out = []
    for f in tutorials_root.rglob("*"):
        if not f.is_file():
            continue
        sf = str(f)
        if any(x in sf for x in ("/reports/", "/converged/", "/iterations/",
                                 "/postProcessing/", "/.build/", "/code/")):
            continue                  # run output may carry old artefacts
        if f.name.startswith("log.choupo") or f.suffix in (".csv", ".ods"):
            continue
        rel = f.relative_to(tutorials_root).parts[:-1]
        if any((seg.isdigit() or seg.replace(".", "", 1).isdigit())
               and seg != "0" for seg in rel):
            continue                  # non-zero numbered instant dirs only
        out.append(f)
    return out


# CAUSAL self-test of the scope: a fixture 0/internalStates/<unit> carrying the
# retired spelling MUST be selected (the authored 0/ is in scope) and a
# numbered transient instant must NOT be.  Without this the gate can claim
# coverage its own filter silently skips.
import tempfile
with tempfile.TemporaryDirectory(prefix="choupo-retgate-") as _tmp:
    _t = Path(_tmp) / "tutorials"
    (_t / "case" / "0" / "internalStates").mkdir(parents=True)
    (_t / "case" / "0" / "internalStates" / "u").write_text("// see 0/streams\n")
    (_t / "case" / "100" / "internalStates").mkdir(parents=True)
    (_t / "case" / "100" / "internalStates" / "u").write_text("// see 0/streams\n")
    _sel = {f.relative_to(_t).as_posix()
            for f in tutorial_snapshot_scan_files(_t)}
    if ("case/0/internalStates/u" not in _sel
            or "case/100/internalStates/u" in _sel):
        print("RETIRED-NAME GATE SELF-TEST FAILED: the snapshot scan scope"
              " is wrong (authored 0/ must be IN, numbered instants OUT);"
              f" selected = {sorted(_sel)}")
        sys.exit(1)

agg_files = []
for d, exts in ((ROOT / "bin" / "curate", (".py",)),
                (ROOT / "docs" / "ai", (".md",)),
                (ROOT / "docs", (".tex",)),
                (ROOT / "src", (".H", ".cpp"))):
    for f in d.rglob("*"):
        if f.suffix in exts:
            agg_files.append(f)
agg_files += tutorial_snapshot_scan_files(ROOT / "tutorials")
for f in agg_files:
    if f.name in ("check_retired_names.py", "check_stream_faces.py"):
        continue                      # the gates name the pattern they hunt
    try:
        txt = f.read_text(errors="replace")
    except OSError:
        continue
    scanned += 1
    m = AGG.search(txt)
    if m and not allowed_history(txt, m.start()):
        bad.append(f"{f.relative_to(ROOT)}: retired aggregated-snapshot"
                   f" spelling '{m.group(0)}'")

# 5. RETIRED THERMO GRAMMAR in every doc surface a user/LLM reads: the v1
#    case grammar died with the v2-native consolidation, so no guide (.tex,
#    INCLUDING the split tutorialsGuide-*.tex parts), docs/ai reference,
#    AGENTS.md, README.md or data/standards/README.md may teach it.  Lines
#    marked as history stay allowed; the runtime class names ThermoPackage /
#    ThermoPackageBuilder are legitimate (lowercase-t `thermoPackage` is the
#    retired FILE name).
V1_TOKENS = (
    re.compile(r"propertyDict"),
    re.compile(r"(?<![A-Za-z])thermoPackage"),          # not ThermoPackage
    re.compile(r"propertyMethods"),
    re.compile(r"recordType\s+propertyPackage"),
    re.compile(r"binaryPairs/"),
    re.compile(r"data/standards/methods"),
)
doc_files = []
for d, exts in ((ROOT / "docs", (".tex",)),
                (ROOT / "docs" / "ai", (".md",))):
    for f in d.rglob("*"):
        if f.suffix in exts:
            doc_files.append(f)
doc_files += [ROOT / "AGENTS.md", ROOT / "README.md",
              ROOT / "data" / "standards" / "README.md"]
#  The operation SCHEMAS are a teaching surface twice over: the GUI renders
#  their titles and descriptions in its property editors, and bin/regen-llm-docs
#  copies them verbatim into docs/ai/schemas-reference.md.  They were outside
#  this scan, so `thermoPackage` survived in three of them and only surfaced on
#  2026-08-02 when the generated doc was rebuilt after a long gap -- the gate
#  had been reading the OUTPUT while the retired token sat in the INPUT.
doc_files += sorted((ROOT / "gui" / "schemas" / "operations").glob("*.json"))
for f in doc_files:
    try:
        txt = f.read_text(errors="replace")
    except OSError:
        continue
    scanned += 1
    for pat in V1_TOKENS:
        for m in pat.finditer(txt):
            if allowed_history(txt, m.start()):
                continue
            bad.append(f"{f.relative_to(ROOT)}: retired v1 grammar"
                       f" token '{m.group(0)}'")
            break                      # one report per (file, token)

# 6. CASE WRITERS + user-facing engine surfaces must not emit or point at the
#    dead v1 constant/propertyDict.  The generators (bin/newCase, bin/estimate,
#    bin/choupo-project) that CREATE a case, and src/ error messages/comments a
#    user reads, are exactly the surfaces the doc gate (§5) does not cover -- and
#    the incident that opened this: a writer emitting a case the engine refuses.
#    A line is legitimate ONLY if it DETECTS/REFUSES/MIGRATES the old name (it
#    must pronounce it): the case-grammar refusal, the fs::exists probe, an
#    "is refused"/"migrate" note.  Anything else creating or teaching the v1
#    file is an offender.
V1_FILE = re.compile(r"constant/propertyDict|/propertyDict\b|> \"[^\"]*propertyDict\"")
V1_OK = ("the case grammar is", "is refused", "are refused", "refuses",
         "migrate", "fs::exists", "was ", "retired", "legacy", "v1 ")

def line_ok(line):
    low = line.lower()
    return any(tok.lower() in low for tok in V1_OK)

writer_src = []
for w in ("newCase", "estimate", "choupo-project", "choupo-import"):
    p = ROOT / "bin" / w
    if p.exists():
        writer_src.append(p)
for d in (ROOT / "src",):
    for f in d.rglob("*"):
        if f.suffix in (".cpp", ".H"):
            writer_src.append(f)
for f in writer_src:
    try:
        txt = f.read_text(errors="replace")
    except OSError:
        continue
    scanned += 1
    for i, line in enumerate(txt.split("\n"), 1):
        if V1_FILE.search(line) and "thermoPhysPropDict" not in line \
                and not line_ok(line):
            bad.append(f"{f.relative_to(ROOT)}:{i}: creates/teaches the retired"
                       f" constant/propertyDict")

#  Collapsed-scan floor (2026-08-15 fleet census): 45652 files observed
#  across the six scans; a count under 5000 means the scan surface has
#  collapsed, not that the corpus shrank.  See check_true_ions.
if scanned < 5000:
    print("RETIRED-NAME GATE FAILED: only %d files scanned -- the corpus"
          " holds tens of thousands, so the scan surface has collapsed and"
          " a verdict over it would describe nothing." % scanned)
    sys.exit(1)
if bad:
    print("RETIRED-NAME GATE FAILED (%d):" % len(bad))
    for b in bad[:60]:
        print("  " + b)
    sys.exit(1)
print("retired-name gate: component corpus flat, tutorial sources clean,"
      " src/ clean, aggregated snapshot speaks streamFaces, doc surfaces"
      " (guides incl. tutorialsGuide-* + docs/ai + the operation schemas"
      " the GUI and the generated reference both read) free of v1 grammar,"
      " bin/ writers + src/ messages emit v2 (only refusals name the old file)"
      " (%d files scanned; an absent or collapsed scan root REFUSES)" % scanned)
