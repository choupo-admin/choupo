#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Proof of the DELTA SCOPE (bin/curate/delta_scope.py): `bin/integrate --amend`
makes a corpus-walking gate judge only the cases the delta named.

Defect it would catch (2026-12-19): a one-line change of one case's `expected`
validated with `--amend` took 67 min because five gates walked the whole
corpus again.  The opposite defect is the dangerous one, and this is what it
proves, per adopted gate: scoped to case A, a sabotage INSIDE A is caught; the
same sabotage in an unnamed case B is NOT claimed as checked (the gate passes,
its claim names A alone and says the rest is carried) -- and, where the whole
run is cheap, the whole run does catch B's sabotage, so the sabotage is real.
Also: the decision rule (decide()) refuses to scope a gate that failed in the
base, does not declare support, or is reached from outside a case; and on a
whole run each adopted gate prints byte for byte what the tree's main prints.

Real gates, the real engine, on a scratch tree of a few small cases (binaries
of the worktree linked in; nothing of the worktree is written).  Needs the
built engine; says so and exits 2 when it is absent (a check that cannot run
must not pass).  Run by hand: python3 bin/curate/_testDeltaScope.py
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
import delta_scope as ds  # noqa: E402

ENGINE = ("choupoSolve", "choupoBatch", "choupoCtrl", "choupoProps",
          "choupoSemiContinuous")
HELPERS = ("delta_scope", "suite_cache", "gate_prereq", "case_records",
           "utility_rows", "golden_bands", "gate_claim")
FAILS = []


def check(cond, msg):
    print(("  ok    " if cond else "  FAIL  ") + msg)
    if not cond:
        FAILS.append(msg)


# --------------------------------------------------------------------------
#  A. the rule: decide()
# --------------------------------------------------------------------------

def part_decide(tmp):
    t = tmp / "rule"
    for d in ("tutorials/x/caseA/system", "tutorials/x/caseB/system",
              "data/standards/components", "bin/curate"):
        (t / d).mkdir(parents=True)
    for c in ("caseA", "caseB"):
        (t / "tutorials/x" / c / "system/controlDict").write_text("")
    for g, decl in (("check_yes", True), ("check_no", False)):
        (t / "bin/curate" / f"{g}.py").write_text(
            ('DELTA_SCOPE = "cases"\n' if decl else "") + "pass\n")
    passed = {"check_yes", "check_no"}
    inc = ["tutorials/x/caseA/expected", "tutorials/x/caseB/constant/propertyManifest"]

    def d(g="check_yes", hits=inc, passed=passed, whole=()):
        return ds.decide(t, g, hits, passed, set(whole))[0]
    print("A. decide(): who may be scoped")
    check(d() == ["tutorials/x/caseA", "tutorials/x/caseB"],
          "every hit inside a case: scoped to exactly those case directories")
    check(d(hits=inc + ["tutorials/x/caseA/expected (under tutorials)"]) ==
          ["tutorials/x/caseA", "tutorials/x/caseB"],
          "a `(under root)` hit is read by its path")
    check(d(whole=["check_yes"]) is None, "a gate that FAILED in the base runs whole")
    check(d(passed=set()) is None, "a gate with no PASS row in the base runs whole")
    check(d("check_no") is None, "a gate that does not declare support runs whole")
    check(d(hits=inc + ["bin/curate/check_yes.py"]) is None,
          "a delta touching the gate itself runs whole")
    check(d(hits=inc + ["bin/curate/golden_bands.py"]) is None,
          "a delta touching an imported helper runs whole")
    check(d(hits=inc + ["data/standards/components/x.dat"]) is None,
          "a delta touching data/standards runs whole")
    check(d(hits=inc + ["bin/runTests (its own block)"]) is None,
          "a hit in bin/runTests runs whole")
    check(d(hits=inc + ["tutorials/x/caseGone/expected"]) is None,
          "a file of a case directory that no longer exists runs whole")
    check(d(hits=[]) is None, "no hit named: whole")


# --------------------------------------------------------------------------
#  B. the real gates, sabotaged inside and outside the named case
# --------------------------------------------------------------------------

def find_case(rel_tail):
    hits = list((ROOT / "tutorials").glob(f"*/*/{rel_tail}"))
    assert len(hits) == 1, rel_tail
    return hits[0].relative_to(ROOT).as_posix()


def scratch_tree(tmp, name, cases, gate, extra_cases=(), data=True, fastset=()):
    t = tmp / name
    (t / "bin" / "curate").mkdir(parents=True)
    for h in HELPERS:
        shutil.copy(ROOT / "bin/curate" / f"{h}.py", t / "bin/curate")
    for f in ("golden_bands.tsv", "recording_platform.txt"):
        if (ROOT / "bin/curate" / f).is_file():
            shutil.copy(ROOT / "bin/curate" / f, t / "bin/curate")
    shutil.copy(ROOT / "bin/curate" / f"{gate}.py", t / "bin/curate")
    for e in ENGINE:
        os.symlink(ROOT / "build/linux64Gcc" / e, t / e)
    if data:
        os.symlink(ROOT / "data", t / "data")
    rels = []
    for rel in list(cases) + list(extra_cases):
        dst = t / rel
        shutil.copytree(ROOT / rel, dst, ignore=shutil.ignore_patterns(
            "reports", "converged", "iterations", "postProcessing"))
        rels.append(rel)
    if fastset:
        (t / "tutorials/FASTSET").write_text("".join(f"{c}\n" for c in fastset))
    return t


def run_gate(t, gate, scope=None, script=None):
    env = {k: v for k, v in os.environ.items()
           if not k.startswith("CHOUPO_")}
    env["CHOUPO_HOME"] = str(t)
    if scope:
        env["CHOUPO_DELTA_CASES"] = ":".join(scope)
    p = subprocess.run([sys.executable, str(script or t / "bin/curate" / f"{gate}.py")],
                       cwd=t, env=env, capture_output=True, text=True, timeout=900)
    return p.returncode, p.stdout + p.stderr


def edit(path, fn):
    old = path.read_text()
    new = fn(old)
    assert new != old, f"the sabotage changed nothing in {path}"
    path.write_text(new)
    return old


def drop_row(prefix):
    return lambda s: re.sub(r"(?m)^" + re.escape(prefix) + r".*\n", "", s, count=1)


def exercise(tmp, gate, a, b, sabotage, whole_control=True, **kw):
    """Scoped to `a`: a sabotage in `a` is caught; the same in `b` is not
    claimed; clean passes and claims only `a`."""
    print(f"B. {gate}")
    t = scratch_tree(tmp, gate, [a, b], gate, **kw)
    if whole_control:     # golden_bands whole needs bin/runTests and ~25 runs: not here
        rc, out = run_gate(t, gate)
        check(rc == 0, f"{gate} whole, clean scratch tree: passes (exit {rc})"
              + ("" if rc == 0 else "\n" + out[-600:]))
        if rc != 0:
            return
    rc, out = run_gate(t, gate, [a])
    n = ds.scoped_in(out)
    check(rc == 0 and n == 1 and a in out and b not in out
          and "carried from the base verdict" in out,
          f"scoped to A, clean: passes, claims 'judged 1 named case(s)' naming A "
          f"and not B, says the rest is carried (exit {rc})"
          + ("" if rc == 0 and n == 1 else "\n" + out[-500:]))
    # sabotage inside the named case
    old = sabotage(t / a)
    rc, out = run_gate(t, gate, [a])
    check(rc != 0 and a in out and ds.scoped_in(out) is None,
          f"scoped to A, sabotage INSIDE A: CAUGHT (exit {rc}), no scoped claim printed")
    restore(old)
    # the same sabotage in the unnamed case
    old = sabotage(t / b)
    rc, out = run_gate(t, gate, [a])
    check(rc == 0 and ds.scoped_in(out) == 1 and b not in out,
          f"scoped to A, the SAME sabotage in unnamed B: NOT claimed -- passes with "
          f"a claim that names A only, B appears nowhere in it (exit {rc})")
    if whole_control:
        rc, out = run_gate(t, gate)
        check(rc != 0 and b in out,
              f"control: the WHOLE run does catch B's sabotage (exit {rc}), so it "
              "is a real one")
    else:
        rc, out = run_gate(t, gate, [b])
        check(rc != 0 and b in out,
              f"control: scoped to B, B's sabotage is caught (exit {rc}), so it is a real one")
    restore(old)
    # a whole run prints what the tree's main prints
    ref = subprocess.run(["git", "-C", str(ROOT), "show",
                          f"origin/main:bin/curate/{gate}.py"],
                         capture_output=True, text=True)
    if whole_control and ref.returncode == 0:
        old_script = t / "bin/curate" / f"{gate}_main.py"
        old_script.write_text(ref.stdout)
        rc0, out0 = run_gate(t, gate, script=old_script)
        rc1, out1 = run_gate(t, gate)
        norm = lambda s: re.sub(r"\[[\d.]+s\]", "", s)  # noqa: E731
        check(rc0 == rc1 and norm(out0) == norm(out1),
              "whole run, unscoped: output byte for byte the one origin/main's gate prints")
        old_script.unlink()


def restore(old):
    """A sabotage returns (file, its ORIGINAL text)."""
    path, text = old
    path.write_text(text)


def sab_expected(fn):
    def go(case):
        p = case / "expected"
        return (p, edit(p, fn))
    return go


def sab_flowsheet(case):
    p = case / "system" / "flowsheetDict"
    # a key no unit reads, in the first unit's operation block
    return (p, edit(p, lambda s: re.sub(r"(operation\s*\{)", r"\1\n        bogusKeyNobodyReads 1;", s, count=1)))


def main():
    for e in ENGINE[:2]:
        if not (ROOT / "build/linux64Gcc" / e).is_file():
            print(f"CANNOT RUN: {e} is not built in this worktree")
            return 2
    tmp = Path(tempfile.mkdtemp(prefix="deltascope-"))
    try:
        part_decide(tmp)
        ed1 = find_case("ed01_nacl_desalination")
        ed2 = find_case("ed02_over_limiting_current")
        still = find_case("still01_benzene_toluene")
        cons = find_case("batch03_consecutive")
        flash = find_case("flash01_benzene_toluene")
        hx = find_case("hx01_heater")
        wit = [find_case("column11_murphree"), find_case("pneumaticConveyor01_sand"),
               find_case("trayEfficiency05_chanFair_yanagi14")]

        exercise(tmp, "check_utility_allocation_pinned", ed1, ed2,
                 sab_expected(drop_row("utility ")))
        exercise(tmp, "check_campaign_ledger_pinned", still, cons,
                 sab_expected(drop_row("ledger ")))
        exercise(tmp, "check_property_sources_pinned", ed1, ed2,
                 sab_expected(lambda s: re.sub(r"(?m)^(source\s+\S+\s+\S+\s+)(\S+)", r"\1notTheSource", s, count=1)),
                 fastset=[ed1, ed2])
        exercise(tmp, "check_golden_bands", ed1, ed2,
                 sab_expected(lambda s: s.rstrip("\n") + "\nboundary global residual_kW 0.5 1e-4\n"),
                 whole_control=False, data=False)
        exercise(tmp, "check_unread_keys", flash, hx, sab_flowsheet,
                 extra_cases=wit)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print()
    if FAILS:
        print(f"FAIL  delta scope: {len(FAILS)} check(s) failed")
        return 1
    print("PASS  delta scope: five adopted gates catch a sabotage inside the named case "
          "and do not claim the same one in an unnamed case; the rule refuses "
          "base-failed, undeclared and outside-case gates")
    return 0


if __name__ == "__main__":
    sys.exit(main())
