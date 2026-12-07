#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""_column_invariant_i1.py -- invariant I1 of C566 (DESIGN-v2.md 4.3).

A permutation of the component list leaves every physical KPI and profile of a
column unchanged, to 1e-7 relative.  On a two-liquid column the permutation
changes which liquid is "phase I" (the one richer in component 0), so the
relabel is allowed: per stage the comparison accepts xI/xII swapped (and beta
-> 1-beta), and splitBetaMax/Min as (1-min, 1-max).

For bin/curate/check_column_invariants.py to import:
    run_i1(case_dir, solver, workdir, order="reverse") -> (ok, report_lines)
    compare(base_json, twin_json) -> list of (where, name, rel_diff, a, b) failures
    all_diffs(base_json, twin_json) -> every compared number with its diff
The twin is made by bin/curate/permute_components.py.  Compared: numeric KPIs
(except work counters), stream flows/T/H and composition BY NAME, stage
profiles BY NAME (x_<c>, y_<c>, xI_<c>, xII_<c>, T, beta, tpd).  Closure
residuals (named below) are compared on an absolute floor, not relatively.
"""
import json, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import permute_components as pc  # noqa: E402

RTOL = 1e-7
ATOL_RESIDUAL = 1e-9          # closure residuals: judged on their own scale, not relatively
COUNTERS = {"iterations", "twoLiquidIterations"}          # work counters: no uncertainty to speak of
RESIDUALS = re.compile(r"closure|Residual|IsoActivity|LeverMax|demixingHeat|^decanterLL")
BETA_PAIR = ("splitBetaMax", "splitBetaMin")


def load_result(text):
    return json.loads(text.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0])


def _rel(a, b, atol=0.0):
    d = abs(a - b)
    return 0.0 if d <= atol else d / max(abs(a), abs(b), 1e-300)


def _num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def all_diffs(base, twin):
    """list of (where, name, rel, a, b); phase relabel handled per stage."""
    out = []
    # KPIs
    for u, kb in base["kpis"].items():
        kt = twin["kpis"].get(u)
        if kt is None:
            out.append(("kpi:" + u, "<unit missing in twin>", 1.0, 0, 0)); continue
        for k, a in kb.items():
            if not _num(a) or k in COUNTERS:
                continue
            if k not in kt:
                out.append(("kpi:" + u, k + " <missing in twin>", 1.0, a, None)); continue
            b = kt[k]
            if k in BETA_PAIR:   # phase relabel: max/min of beta become 1-min / 1-max
                other = BETA_PAIR[1 - BETA_PAIR.index(k)]
                r = min(_rel(a, b), _rel(a, 1 - kt[other]))
            else:
                r = _rel(a, b, ATOL_RESIDUAL if RESIDUALS.search(k) else 0.0)
            out.append(("kpi:" + u, k, r, a, b))
    # streams
    for s, sb in base["streams"].items():
        st = twin["streams"].get(s)
        if st is None:
            out.append(("stream", s + " <missing in twin>", 1.0, 0, 0)); continue
        for k, a in sb.items():
            if k == "composition":
                for c, x in a.items():
                    out.append(("stream:" + s, "x_" + c, _rel(x, st["composition"].get(c, float("nan"))), x, st["composition"].get(c)))
            elif _num(a):
                out.append(("stream:" + s, k, _rel(a, st[k]), a, st[k]))
    # profiles
    for u, pb in base["profiles"].items():
        pt = twin["profiles"].get(u)
        if pt is None:
            out.append(("profile:" + u, "<missing in twin>", 1.0, 0, 0)); continue
        cb, ct = pb["columns"], pt["columns"]
        n = len(cb["stage"])
        comps = [k[3:] for k in cb if k.startswith("xI_")]
        for i in range(n):
            swap = False
            if comps and "beta" in cb:
                d0 = max(_rel(cb["xI_" + c][i], ct["xI_" + c][i]) for c in comps)
                d1 = max(_rel(cb["xI_" + c][i], ct["xII_" + c][i]) for c in comps)
                swap = d1 < d0 and cb["beta"][i] not in (0, 1) or (d1 < d0 and 0 < d1)
            for k, col in cb.items():
                if k == "stage":
                    continue
                kk = k
                if swap:
                    kk = k.replace("xII_", "\0").replace("xI_", "xII_").replace("\0", "xI_")
                b = ct[kk][i]
                a = col[i]
                if swap and k == "beta":
                    b = 1 - ct[k][i]
                out.append(("profile:%s stage %d%s" % (u, cb["stage"][i], " (L1/L2 relabelled)" if swap else ""), k, _rel(a, b), a, b))
    return out


def compare(base, twin, rtol=RTOL):
    return [d for d in all_diffs(base, twin) if not d[2] <= rtol]


def _run(solver, d):
    p = subprocess.run(["nice", "-n", "15", solver, d], cwd=d, capture_output=True, text=True)
    open(os.path.join(d, "log"), "w").write(p.stdout + p.stderr)
    if "<<<Choupo:result-begin>>>" not in p.stdout:
        raise RuntimeError("%s: no result block (exit %d)" % (d, p.returncode))
    return load_result(p.stdout)


def run_i1(case_dir, solver, workdir, order="reverse"):
    name = os.path.basename(os.path.normpath(case_dir))
    base_d, twin_d = os.path.join(workdir, name + "_base"), os.path.join(workdir, name + "_perm")
    for d in (base_d, twin_d):
        shutil.rmtree(d, ignore_errors=True)
    shutil.copytree(case_dir, base_d, ignore=lambda d, n: [x for x in n if x in pc.SKIP_DIRS or x in pc.SKIP_FILES])
    pc.permute(case_dir, twin_d, order)
    base, twin = _run(solver, base_d), _run(solver, twin_d)
    diffs = all_diffs(base, twin)
    worst = max(diffs, key=lambda d: d[2])
    bad = [d for d in diffs if not d[2] <= RTOL]
    lines = ["I1 %s: %d numbers compared, worst rel %.3e at %s / %s" % (name, len(diffs), worst[2], worst[0], worst[1])]
    lines += ["   FAIL %s %s rel %.3e (%r vs %r)" % d for d in bad[:20]]
    return not bad, lines


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("cases", nargs="+")
    ap.add_argument("--solver", required=True)
    ap.add_argument("--workdir", required=True)
    ap.add_argument("--order", default="reverse")
    a = ap.parse_args()
    rc = 0
    for c in a.cases:
        ok, lines = run_i1(c, a.solver, a.workdir, a.order)
        print("\n".join(lines), "PASS" if ok else "FAIL")
        rc |= (not ok)
    sys.exit(rc)
