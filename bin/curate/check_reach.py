#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_reach -- the reach of bin/integrate, held on synthetic diffs of today's tree.

    bin/curate/check_reach.py

WHY (C607 design, C609).  bin/integrate decides which cases and gates an
integration runs from `reach()` (bin/curate/reach.py).  A reach that is too
small ships an unchecked change; the review of 2026-12-04 measured several
under-reaches (a unit type written after other text on its line is invisible
to the case index; a nested sector case is not read).  This gate runs the
SAME function on synthetic diffs -- it is pure once it takes a file list --
and holds (1) PINS: named diffs and what they must reach, each naming the real
defect it would have caught; (2) INVARIANTS, recounted every run, never a stored
number.

Invariants (recounted each run)
  I1  every unit type or op a case declares (`type X;` in the comment-stripped
      flowsheetDict / propsDict, X a registered factory key) is in the case
      manifest's index for that case.  Defect: the same line-anchored regex,
      268 cases invisible.

Reads only (git, the generated maps, case dictionaries); writes nothing.

Pins
  P1  a diff of GibbsReactor.cpp reaches the cases that write `type gibbsReactor;`
      at the start of a line.  Defect: a refactor of reach() that dropped the
      index and left every registered-type diff with no case.
  P3  a diff of GibbsReactor.cpp reaches ammonia02_full_plant.  Defect (C609
      slice 2): the case writes its units one per line (`{ name converter;
      type gibbsReactor; ...`), the index regex wanted `type` at the start of
      the line, the case had no `unitTypes`, and a change to the Gibbs reactor
      did not run the plant.
  P2  a diff of one case's controlDict reaches exactly that case and no gate-free
      FULL.  Defect: case_of() losing the tutorials/ branch.
  P4  bin/runTests' block that runs check_cooling_tower is a per-gate block
      naming that gate alone, and the paragraph that opens `within_tol()` is
      SHARED.  Defect (2026-12-09): a hunk in the comparator read as one
      gate's block would reach that gate instead of every runTests reader.
  P5  path_literals keeps `ROOT / "DEV.md"` and `f"{r}/DEV.md"` and drops
      "see DEV.md 4c".  Defect: a gate that OPENS a text file losing its reach
      with the messages that only cite it.
  P6  an EDIT of flash01's thermoPhysPropDict does not reach check_empty_dirs
      (it declares tutorials/**/* in SCAN_LISTS) and an ADDED file there
      does.  Defect (C660): a gate that lists a tree by name ran on every
      case edit; the opposite defect, a new or deleted file not reaching it,
      is what the second half holds.
  P7  that edit does not reach check_thermo_tables (it imports two names of
      nasa_tp2002_to_choupo.py, whose uncalled cmd_verify walks tutorials/),
      and a diff of data/standards/components/benzene.dat does (it reads
      components/*.dat itself).  Defect (C660): every helper walk counted,
      called or not; the opposite, pruning a walk the gate does run.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
import reach as reach_mod                                  # noqa: E402


def plan(files, existence=None):
    """The reach of a synthetic diff of today's tree (base HEAD)."""
    return reach_mod.reach(ROOT, "HEAD", list(files), existence=existence)


FAILS = []


def expect(ok, msg):
    if not ok:
        FAILS.append(msg)


def pins():
    r = plan(["src/unitOperations/reactor/GibbsReactor.cpp"])
    expect("tutorials/props/gibbs/landscape01_ammonia_synthesis" in r["cases"],
           "P1: GibbsReactor.cpp must reach landscape01_ammonia_synthesis "
           f"(reached {len(r['cases'])} case(s))")
    c = "tutorials/steady/flash/flash01_benzene_toluene"
    r = plan([c + "/system/controlDict"])
    expect(r["cases"] == [c] and not r["full"],
           f"P2: {c}/system/controlDict must reach exactly that case "
           f"(got {r['cases']}, full {r['full']})")


    blocks = reach_mod.runtests_blocks(
        (ROOT / "bin" / "runTests").read_text(errors="ignore"))
    own = [b for b in blocks if b[2] and "check_cooling_tower" in b[2]]
    expect(len(own) == 1 and own[0][2] == {"check_cooling_tower"},
           f"P4: check_cooling_tower's runTests block must be its own (got {own})")
    cmp_ = [b for b in blocks if any(
        ln.startswith("within_tol()") for ln in
        (ROOT / "bin" / "runTests").read_text(errors="ignore")
        .split("\n")[b[0] - 1:b[1]])]
    expect(cmp_ and all(b[2] is None for b in cmp_),
           f"P4: the paragraph opening within_tol() must be SHARED (got {cmp_})")
    lits = reach_mod.path_literals(
        'a = ROOT / "DEV.md"\nb = f"{r}/DEV.md"\nprint("see DEV.md 4c")\n')
    expect(lits.split("\n") == ["DEV.md", "/DEV.md"] or
           sorted(lits.split("\n")) == ["/DEV.md", "DEV.md"],
           f"P5: path_literals must keep the two paths only (got {lits!r})")

    f = c + "/constant/thermoPhysPropDict"
    r = plan([f], existence=set())
    expect("check_empty_dirs" not in r["gates"],
           "P6: an edited case file must not reach check_empty_dirs "
           "(SCAN_LISTS)")
    expect("check_thermo_tables" not in r["gates"],
           "P7: an edited case file must not reach check_thermo_tables "
           "(an uncalled helper walk)")
    r = plan([f], existence={f})
    expect("check_empty_dirs" in r["gates"],
           "P6: an ADDED case file must reach check_empty_dirs")
    r = plan(["data/standards/components/benzene.dat"], existence=set())
    expect("check_thermo_tables" in r["gates"],
           "P7: a components record must reach check_thermo_tables")

    r = plan(["src/unitOperations/reactor/GibbsReactor.cpp"])
    expect("tutorials/plant/ammonia02_full_plant" in r["cases"],
           "P3: GibbsReactor.cpp must reach ammonia02_full_plant "
           "(its units are written one per line)")


def invariants():
    cm = json.loads((ROOT / "generated" / "codeMap.json").read_text())
    man = json.loads((ROOT / "generated" / "caseManifest.json").read_text())
    keys = {e["key"] for es in cm["factories"].values() for e in es}
    norm = reach_mod._curate_module(ROOT, "suite_reuse").normalise_dictionary
    indexed = {}
    for idx in man["indices"].values():
        for k, cs in idx.items():
            for c in cs:
                indexed.setdefault(c, set()).add(k)
    tok = re.compile(r"(?<![\w])type\s+(\w+)\s*;")
    missing = []
    for c in man["cases"]:
        got = set()
        for n in ("flowsheetDict", "propsDict"):
            f = ROOT / c / "system" / n
            if f.is_file():
                got |= set(tok.findall(norm(f.read_text(errors="ignore"))))
        for k in sorted((got & keys) - indexed.get(c, set())):
            missing.append((c, k))
    expect(not missing,
           f"I1: {len(missing)} (case, type) pair(s) a case declares are not "
           f"in the case index, e.g. {missing[:3]} -- regenerate "
           "generated/caseManifest.json (bin/curate/case_manifest.py)")
    return len(man["cases"])


def main():
    pins()
    n = invariants()
    if FAILS:
        print("check_reach: FAIL")
        for f in FAILS:
            print("  " + f)
        return 1
    print(f"check_reach: OK -- 7 pin(s) held on synthetic diffs; I1 held over {n} case(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
