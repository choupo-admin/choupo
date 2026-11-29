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
    for f in ("gate_claim.py", "gate_pool.py"):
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
finally:
    shutil.rmtree(tmp, ignore_errors=True)
