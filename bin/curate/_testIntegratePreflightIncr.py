#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Proof of bin/integrate's incremental preflight (C770).
Defect it would catch: a text fix after a preflight red re-running the whole
preflight (20 min, lote 41) instead of the failed checks and the delta's
reach; or a delta touching src/, or no earlier verdict, ever running less than
the whole.  Run by hand from a worktree on a branch of its own: it makes two
throw-away commits on a DETACHED head (never on a branch), stubs the gate
runner, keeps git and reach real, writes its verdicts to a temporary store,
and returns to the branch.  Prints the plan and the calls of three cases."""
import importlib.machinery, importlib.util, subprocess, sys, tempfile, os
from pathlib import Path
WT = Path(subprocess.run(["git","rev-parse","--show-toplevel"],capture_output=True,text=True).stdout.strip())
os.chdir(WT)
ld = importlib.machinery.SourceFileLoader("integ", str(WT / "bin/integrate"))
m = importlib.util.module_from_spec(importlib.util.spec_from_loader("integ", ld))
ld.exec_module(m)
m.TOOL_ROOT = WT
repo = WT
def g(*a): return subprocess.run(["git","-C",str(WT),*a],capture_output=True,text=True,check=True).stdout.strip()
BR0 = g("rev-parse","--abbrev-ref","HEAD"); H0 = g("rev-parse","HEAD"); T0 = g("rev-parse","HEAD^{tree}")
g("checkout","-q","--detach")
calls = []
def fake_gates(wt, gates, logdir, results, observed, **k):
    calls.append(("run_gates", list(gates)))
    for x in gates: results.append((x, True, "stub"))
real_run = m.run
def fake_run(argv, cwd, **k):
    if argv and str(argv[0]) in ("git",) or "git" in str(argv[0]).split("/")[-1:]:
        return real_run(argv, cwd, **k)
    calls.append(("run", [str(a) for a in argv][-3:]))
    return 0, "ok"
m.run_gates = fake_gates; m.run = fake_run
m.run_preflight_whole = lambda wt, logdir, results: (calls.append(("WHOLE",)) or [])
def verdict(store, label, head, tree, failed, p=400):
    rows = "".join(f"        FAIL  {x}\n" for x in failed)
    t = (f"INTEGRATION VERDICT  {label} ({head[:10]}) onto origin/main (abcdef0123)   [x]\n"
         "checks:\n"
         f"  {'FAIL' if failed else 'PASS'}  preflight (runTests --gates-pre)       PASS {p} / FAIL {len(failed)}  (900s)\n"
         + "".join(f"    FAIL {x}\n" for x in failed) + "----\n")
    (store/f"{tree}.txt").write_text(t)
def go(title, store, label, br):
    calls.clear(); print(f"\n=== {title}")
    d = m.preflight_decide(repo, WT, label, br, store=store)
    m.print_preflight_decision(d)
    res = []; reds = m.run_preflight(WT, Path(tempfile.mkdtemp()), res, d)
    print("calls:", [(c[0], (c[1] if len(str(c[1]))<200 else str(len(c[1]))+" gates: "+", ".join(c[1][:4])+" ...")) if len(c)>1 else c for c in calls]); print("row:", res[0][2].splitlines()[0] if res else None, "reds:", reds)
store = Path(tempfile.mkdtemp())
# case 1: check_pins_fresh failed, then a propertyManifest-only commit
g("checkout","-q","--detach",H0)
verdict(store, "test/pf", H0, T0, ["check_pins_fresh"])
os.chdir(WT)
f = "tutorials/plant/aceticAcid02_plant/constant/propertyManifest"
Path(f).write_text(Path(f).read_text() + "\n")
g("add", f); subprocess.run(["git","-C",str(WT),"commit","-qm","tmp manifest"],check=True)
H1 = g("rev-parse","HEAD")
m.git = m.git
go("CASE 1: failed check_pins_fresh + propertyManifest-only commit", store, "test/pf", H1)
# case 2: src touched
g("checkout","-q","--detach",H0)
s = "src/core/Banner.H"; Path(s).write_text(Path(s).read_text() + "\n// x\n")
g("add", s); subprocess.run(["git","-C",str(WT),"commit","-qm","tmp src"],check=True)
H2 = g("rev-parse","HEAD")
go("CASE 2: delta touches src/", store, "test/pf", H2)
# case 3: no earlier verdict
go("CASE 3: no earlier verdict", Path(tempfile.mkdtemp()), "test/pf", H1)
g("checkout","-q",BR0)
