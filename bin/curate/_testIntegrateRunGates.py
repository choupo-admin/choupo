#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Self-test of bin/integrate's run_gates: pooled == serial, in the same order.

Defect it would catch: run_gates back to a plain serial loop (8731 s of gates
in the cloud integration of 2026-11-28), or a pool that reorders or changes a
verdict, or loses a failure.  Builds a scratch tree of 8 sleeping gates (5 PAR,
1 ISO, 1 SERIAL, 1 unlisted; one of them FAILS), runs run_gates with jobs=1 and
jobs=4, compares verdicts (gate, status, text without the timing) and prints
both wall times.
"""
import importlib.machinery
import importlib.util
import os
import re
import shutil
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
loader = importlib.machinery.SourceFileLoader("integrate_mod", str(ROOT / "bin" / "integrate"))
spec = importlib.util.spec_from_loader("integrate_mod", loader)
integ = importlib.util.module_from_spec(spec)
loader.exec_module(integ)
integ.say = lambda *a, **k: None

SLEEP = float(os.environ.get("GATE_SLEEP", "2"))
names = ["g_par1", "g_par2", "g_par3", "g_par4", "g_par5", "g_iso", "g_serial", "g_unlisted"]
lanes = {"g_par1": "PAR", "g_par2": "PAR", "g_par3": "PAR", "g_par4": "PAR",
         "g_par5": "PAR", "g_iso": "ISO", "g_serial": "SERIAL"}

tmp = Path(tempfile.mkdtemp(prefix="intgate-"))
try:
    wt = tmp / "wt"
    (wt / "bin" / "curate").mkdir(parents=True)
    (wt / "build").mkdir()
    for f in ("gate_claim.py", "gate_pool.py", "delta_scope.py"):
        shutil.copy(ROOT / "bin" / "curate" / f, wt / "bin" / "curate" / f)
    for n in names:
        body = (f"import time, sys\ntime.sleep({SLEEP})\n"
                f"print('{n} ok: 1 case held')\n"
                + ("sys.exit(3)\n" if n == "g_par3" else ""))
        (wt / "bin" / "curate" / f"{n}.py").write_text(body)
    (wt / "bin" / "curate" / "suite_lanes.txt").write_text("".join(
        f"PRE | {l} | bin/curate/{n}.py | test\n" for n, l in lanes.items())
        + "PRE | PAR | bin/curate/g_other.py --x | has args: not the bare argv\n")
    assert integ.gate_lanes(wt) == {n: (l, 1) for n, l in lanes.items() if l != "SERIAL"}

    def go(jobs):
        res, obs = [], {}
        logdir = tmp / f"log{jobs}"
        logdir.mkdir()
        t = time.monotonic()
        integ.run_gates(wt, names, logdir, res, obs, jobs=jobs)
        return time.monotonic() - t, [(g, ok, re.sub(r"\s*\[[\d.]+s\]", "", txt)) for g, ok, txt in res]

    ts, rs = go(1)
    tp, rp = go(4)
    print(f"serial {ts:.1f}s   pooled(4) {tp:.1f}s")
    assert [r[0] for r in rs] == names, rs
    assert rs == rp, f"verdicts differ:\n{rs}\n{rp}"
    assert [r[1] for r in rp] == [True, True, False, True, True, True, True, True], rp
    assert tp < ts * 0.7, "pool did not run side by side"
    print("PASS  run_gates pooled == serial (8 gates, 1 failing), same order")

    # ---- the delta scope: handed to the named gates only, never recorded ----
    for n in ("g_sc1", "g_sc2", "g_plain1", "g_plain2"):
        scoped_gate = n.startswith("g_sc")
        body = ("import os, sys\nsys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))\n"
                "import delta_scope\n"
                + (f"print('{n}: OK -- ' + delta_scope.claim(sorted(delta_scope.named() or []), 5))\n"
                   if scoped_gate else
                   f"print('{n}: OK -- whole'); assert not delta_scope.active(), os.environ\n"))
        (wt / "bin" / "curate" / f"{n}.py").write_text(body)
    sg = ["g_sc1", "g_sc2", "g_plain1", "g_plain2"]
    (wt / "bin" / "curate" / "suite_lanes.txt").write_text("".join(
        f"PRE | PAR | bin/curate/{n}.py | test\n" for n in sg))
    for jobs in (1, 4):
        res, obs = [], {}
        logdir = tmp / f"logsc{jobs}"
        logdir.mkdir()
        os.environ["CHOUPO_DELTA_CASES"] = "stale/leaked"     # tree_env must drop it
        integ.run_gates(wt, sg, logdir, res, obs, jobs=jobs,
                        scoped={"g_sc1": ["tutorials/x/a", "tutorials/x/b"],
                                "g_sc2": ["tutorials/x/a"]})
        del os.environ["CHOUPO_DELTA_CASES"]
        rows = {g: (ok, txt) for g, ok, txt in res}
        assert all(ok for ok, _ in rows.values()), rows
        assert "judged 2 named case(s) (tutorials/x/a, tutorials/x/b)" in rows["g_sc1"][1], rows
        assert "judged 1 named case(s) (tutorials/x/a)" in rows["g_sc2"][1], rows
        assert rows["g_sc1"][1].startswith("SCOPED to 2 named case(s)"), rows
        assert "SCOPED" not in rows["g_plain1"][1], rows
        assert set(obs) == {"g_plain1", "g_plain2"}, f"a scoped claim reached the manifest: {obs}"
    print("PASS  run_gates scope: named gates judge the named cases (pooled and serial), "
          "the others run whole, no scoped claim is recorded for the manifest")
finally:
    shutil.rmtree(tmp, ignore_errors=True)
