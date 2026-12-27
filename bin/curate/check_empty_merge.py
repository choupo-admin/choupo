#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a mixer whose inlets are ALL at zero flow leaves an EMPTY stream, and a
composition asked of an empty stream is refused by name.

    bin/curate/check_empty_merge.py

WHY THIS EXISTS (C1012 E7).  `Mixer: total inlet flow is zero` was thrown for a
state that is a legal answer: the product a plant does not make.  On the pooling
flowsheet of optim18 the optimum that sends nothing to one product could not be
evaluated (exit 2), so the shipped case carries a small stream on each blender.

WHAT THIS GATE CHECKS, on copies of tutorials/steady/optimisation/optim18_pooling_two_optima
with those carrier streams removed:
  (a) nothing sent to Y: exit 0, Y published with F = 0, X with the whole feed, the
      merge announced as empty, the mass balance HOLDS;
  (b) no feed to the pool: the empty stream crosses the splitter and two more
      mixers, and X is the bypass alone;
  (c) the driver asked for `Y.x_toluene` at (a): the refusal names Y, says EMPTY and
      gives the row without its division; that row (`terms`) is evaluated: exit 0;
  (d) THE NEGATIVE: the shipped split (both products made) announces no empty merge.
NOT CHECKED: every unit downstream of an empty stream (one that needs a composition
refuses in its own words), a recycle seeded at zero flow.
"""
import os, re, shutil, subprocess, sys, tempfile

import case_records   # noqa: E402 -- the script's own folder is on the path

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NAME = "check_empty_merge"
CASE = "tutorials/steady/optimisation/optim18_pooling_two_optima"
OUTER = """type optimization;
method mads;
variables ( { path streams.C.F; min 10 kmol/h; max 20 kmol/h; initial 15 kmol/h; } );
objective { kind kpi; path X.F; sense maximise; }
constraints ( { %s atMost %s; } );
options { maxEvaluations 6; seed 1; }
"""


def sub1(path, pairs):
    s = open(path, encoding="utf-8").read()
    for pat, new in pairs:
        s, n = re.subn(pat, new, s, count=1)
        if n != 1:
            sys.exit(f"{NAME}: FAILED -- the fixture case changed: /{pat}/ not found in {path}")
    open(path, "w", encoding="utf-8").write(s)


def run(tmp, name, split, feeds=(), outer=None):
    """The case at one split (sPX sPY sCX sCY), without the carrier streams."""
    d = os.path.join(tmp, name)
    shutil.copytree(os.path.join(ROOT, CASE), d,
                    ignore=shutil.ignore_patterns("converged", "reports", "expected", "*.csv", "KX", "KY", "outerDict"))
    case_records.unpin(d)
    sub1(d + "/system/flowsheetDict",
         [(r" KX \)", " )"), (r" KY \)", " )")]
         + [(r"(?m)^(\s+%s\s+)[\d.]+;" % k, r"\g<1>%g;" % v)
            for k, v in zip(("sPX", "sPY", "sCX", "sCY"), split)])
    for s in feeds:                                    # emptied feeds
        sub1(d + "/0/" + s, [(r"benzene\s+[\d.]+", "benzene 0"), (r"toluene\s+[\d.]+", "toluene 0")])
    if outer:
        open(d + "/system/outerDict", "w").write(outer)
    p = subprocess.run([os.path.join(ROOT, "choupoSolve"), d], capture_output=True, text=True,
                       timeout=100, env=dict(os.environ, CHOUPO_HOME=ROOT))
    out = p.stdout + p.stderr
    flows = dict(re.findall(r"(?m)^    (\w+) +F = +(-?[\d.]+) +kmol/h", out))
    return p.returncode, out, {k: float(v) for k, v in flows.items()}


def main():
    bad = []

    def need(ok, what, out):
        if not ok:
            hit = [ln for ln in out.splitlines() if "ERROR" in ln or "FAILED --" in ln][:1]
            bad.append(what + (": " + hit[0].strip()[:300] if hit else ""))

    with tempfile.TemporaryDirectory(prefix="choupo_empty_") as tmp:
        rc, out, f = run(tmp, "a", (1, 0, 1, 0))
        need(rc == 0 and f.get("Y") == 0.0 and abs(f.get("X", 0) - 150.0) < 1e-3, "(a) nothing sent to Y: exit %d, flows %s" % (rc, f), out)
        need(out.count("[mixer] every inlet is at zero flow") == 1, "(a) the empty merge is announced once", out)
        need('"law":"mass","verdict":"HOLDS"' in out, "(a) the mass balance holds", out)
        rc, out, f = run(tmp, "b", (0.5, 0.5, 1, 0), ("A", "B"))
        need(rc == 0 and f.get("P") == 0.0 and f.get("Y") == 0.0 and abs(f.get("X", 0) - 50.0) < 1e-3,
             "(b) an empty pool: exit %d, flows %s" % (rc, f), out)
        rc, out, _ = run(tmp, "c1", (1, 0, 1, 0), (), OUTER % ("kpi Y.x_toluene;", "0.015"))
        need(rc != 0 and "stream 'Y' is EMPTY" in out and "terms (" in out, "(c) Y.x_toluene of an empty Y: exit %d" % rc, out)
        rc, out, _ = run(tmp, "c2", (1, 0, 1, 0), (),
                         OUTER % ("terms ( { kpi Y.m_toluene; weight 1 h/kg; } { kpi Y.F; weight -1.382115 h/kmol; } );", "0"))
        need("is EMPTY" not in out and "Optimum (MADS)" in out and "FAILED --" not in out,
             "(c) the same limit without its division: exit %d" % rc, out)
        rc, out, f = run(tmp, "d", (0.5, 0.5, 0.5, 0.5))
        need(rc == 0 and "every inlet is at zero flow" not in out and abs(f.get("Y", 0) - 75.0) < 1e-3,
             "(d) both products made: exit %d, flows %s" % (rc, f), out)
    if bad:
        print(f"{NAME}: FAILED ({len(bad)} finding(s))")
        for b in bad:
            print("  " + b)
        return 1
    print(f"{NAME}: OK -- a merge of zero flows leaves an empty stream (through a splitter and two mixers too, mass"
          " balance held), a composition asked of it is refused by name and the row without a division is evaluated."
          "  NOT CHECKED: every unit downstream of an empty stream, a recycle seeded at zero flow.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
