#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c677_feed_column_rows -- writes gui/src/ui/methods/feedColumnTable.json from native runs.

The section "A packed column with a feed and two products" of the chapter
`equilibrium-or-rate-based` (BACKLOG C677) reads here every number that the
engine gives it.  One separation, ratebased07_feed_products_benzene_toluene
(20 kmol/h of benzene and toluene, 5 m of 25 mm Pall rings, half the feed taken
overhead), at several reflux ratios, each one solved twice:

  packed   the shipped case with another refluxRatio (`model rateBased;`): the
           height is given and the purity, the transfer units, the ideal stages
           and the HETP of each section are the answer
  stages   the same feed, pressure and reflux on equilibrium stages (`model
           fullMESH;`), with the whole number of stages nearest to the count that
           the packed run published for each section, and the reboiler
  onda     the shipped case with the packing law of Onda in place of that of Billet and
           Schultes
  quadrature  seven rows across the rectifying section of the shipped case, equal
           steps in the vapor: y and x of the bed, the relative volatility of the
           run's own interface (y_I against x_I), y* from it, and 1/(y* - y)

  python3 bin/curate/c677_feed_column_rows.py            write the table
  python3 bin/curate/c677_feed_column_rows.py --check    re-run everything (about a minute) and
                                                         hold the table to it (1e-4 relative)

At most two engine processes run at a time.  Binaries: this tree's if built, else
those of CHOUPO_BIN (default: the primary checkout).  CHOUPO_HOME is this tree.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/distillation/ratebased07_feed_products_benzene_toluene"
OUT = ROOT / "gui/src/ui/methods/feedColumnTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
SKIP = shutil.ignore_patterns("reports", "converged", "expected", "log.txt")
REFLUX = [1.2, 1.5, 2, 3, 4]
SECTIONS = ("rectifying", "stripping")
CHECK_TOL = 1e-4
STAGES = """units
(
    {
        name        column;
        type        distillationColumn;
        model       fullMESH;
        in          feed;
        outputs     ( distillate  bottoms );
        operation
        {
            nStages        %d;
            feedStage      %d;
            refluxRatio    %g;
            distillateRate 10.0 kmol/h;
            P              1.01325 bar;
            condenser      { type total; }
        }
    }
);
"""


def r5(v):
    return float("%.5g" % v)


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(name, edit):
    tmp = Path(tempfile.mkdtemp(prefix="c677_"))
    try:
        d = tmp / "case"
        shutil.copytree(CASE, d, ignore=SKIP)
        p = d / "system/flowsheetDict"
        p.write_text(edit(p.read_text()))
        q = subprocess.run([str(binary("choupoSolve")), str(d)], env=ENV, capture_output=True, text=True)
        log = q.stdout + q.stderr
        print("  %s: exit %d" % (name, q.returncode), file=sys.stderr, flush=True)
        if q.returncode != 0:
            sys.exit("c677: %s stopped: %s" % (name, log[log.rfind("ERROR"):][:400]))
        out = json.loads(log[log.index(BEGIN) + len(BEGIN):log.index(END)])
        return out["kpis"]["column"], out["profiles"]["column"]["columns"]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def with_reflux(R):
    def edit(text):
        out, n = re.subn(r"refluxRatio    2\.0;", "refluxRatio    %g;" % R, text)
        if n != 1:
            sys.exit("c677: refluxRatio found %d times in the case" % n)
        return out
    return edit


def ends(c, k, xD):
    """The two sections with the values at their ends: a segment prints its middle, so the faces are half a segment away."""
    y, x = c["y_benzene"], c["x_benzene"]
    n = k["segments_rectifying"]

    def face(v, i, j):
        return 1.5 * v[i] - 0.5 * v[j]
    yf = face(y, n - 1, n - 2)
    top = [(0.0, xD, xD)] + list(zip(c["z"][:n], y[:n], x[:n])) + [(k["height_rectifying"], yf, face(x, n - 1, n - 2))]
    low = [(k["height_rectifying"], yf, face(x, n, n + 1))] + list(zip(c["z"][n:], y[n:], x[n:])) + [(k["height_rectifying"] + k["height_stripping"], face(y, -1, -2), face(x, -1, -2))]
    return top, low


def line(points, v):
    for (a, b), (c, d) in zip(points, points[1:]):
        if a <= v <= c:
            return b + (d - b) * (v - a) / (c - a)
    return points[0][1] if v < points[0][0] else points[-1][1]


def quadrature(c, section, steps=6):
    alpha = sorted((xi, yi / (1 - yi) * (1 - xi) / xi) for xi, yi in zip(c["xI_benzene"], c["yI_benzene"]))
    yx = sorted((y, x) for _, y, x in section)
    lo, hi = yx[0][0], yx[-1][0]
    rows = []
    for i in range(steps + 1):
        y = lo + (hi - lo) * i / steps
        x = line(yx, y)
        a = line(alpha, x)
        star = a * x / (1 + (a - 1) * x)
        rows.append({"y": r5(y), "x": r5(x), "alpha": r5(a), "yStar": r5(star), "inverse": r5(1 / (star - y))})
    return rows


def pair(R):
    k, c = run("packed %g" % R, with_reflux(R))
    counts = [round(k["theoreticalStages_" + s]) for s in SECTIONS]
    sk, sc = run("stages %g" % R, lambda _: STAGES % (sum(counts) + 1, counts[0] + 1, R))
    lam = [m * v / l for m, v, l in zip(c["m"], c["V"], c["L"])]
    top, low = ends(c, k, k["x_D_LK"])
    keep = lambda p: [[r5(q) for q in p[i]] for i in [0, *range(1, len(p) - 1, 4), len(p) - 1]]
    out = {"R": R,
           "packed": {"xD": r7(k["x_D_LK"]), "xB": r7(1 - k["x_B_HK"]), "reboiler": r5(k["Q_reboiler_kW"]), "flood": r5(k["uV_over_uVFl_max"]), "error": r5(k["discretisationError_est"]),
                      **{s: {"N": r5(k["N_OG_" + s]), "H": r5(k["H_OG_" + s]), "lambda": r5(k["lambda_" + s]), "stages": r5(k["theoreticalStages_" + s]), "HETP": r5(k["HETP_" + s]), "height": k["height_" + s]} for s in SECTIONS},
                      "bed": {"rectifying": keep(top), "stripping": keep(low)},
                      "lambdaEnds": [r5(lam[0]), r5(lam[k["segments_rectifying"] - 1]), r5(lam[k["segments_rectifying"]]), r5(lam[-1])]},
           "stages": {"above": counts[0], "below": counts[1], "xD": r7(sk["x_D_LK"]), "xB": r7(1 - sk["x_B_HK"]), "reboiler": r5(sk["Q_reboiler_kW"]),
                      "y": [r5(v) for v in sc["y_benzene"]], "x": [r5(v) for v in sc["x_benzene"]]}}
    if R == 2:
        n = k["segments_rectifying"]
        HG, HL = ([sum(c[q][i:j]) / (j - i) for i, j in ((0, n), (n, len(lam)))] for q in ("HG", "HL"))
        VL = [sum(v / l for v, l in zip(c["V"][i:j], c["L"][i:j])) / (j - i) for i, j in ((0, n), (n, len(lam)))]
        out["quadrature"] = quadrature(c, top)
        out["films"] = [{"HG": r5(HG[i]), "HL": r5(HL[i]), "VL": r5(VL[i])} for i in (0, 1)]
    return "%g" % R, out


def onda():
    """The shipped case with the other published law for the same rings: the size of what is not known."""
    def edit(text):
        out, n = re.subn(r"model      BilletSchultes;", "model      Onda;", text)
        if n != 1:
            sys.exit("c677: the packing model found %d times in the case" % n)
        return out
    k, _ = run("Onda 2", edit)
    return {"xD": r7(k["x_D_LK"]), **{s: {"N": r5(k["N_OG_" + s]), "HETP": r5(k["HETP_" + s])} for s in SECTIONS}}


def build():
    with ThreadPoolExecutor(2) as pool:
        other = pool.submit(onda)
        return {"reflux": dict(pool.map(pair, REFLUX)), "onda": other.result()}


def close(a, b, where, bad):
    if isinstance(a, dict) and isinstance(b, dict) and a.keys() == b.keys():
        for k in a:
            close(a[k], b[k], "%s.%s" % (where, k), bad)
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (p, q) in enumerate(zip(a, b)):
            close(p, q, "%s[%d]" % (where, i), bad)
    elif isinstance(a, float) or isinstance(b, float):
        if not (isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) <= CHECK_TOL * max(abs(a), abs(b))):
            bad.append("%s: table %s, run %s" % (where, a, b))
    elif a != b:
        bad.append("%s: table %s, run %s" % (where, str(a)[:80], str(b)[:80]))


def main(argv):
    if "--check" in argv:
        if not OUT.exists():
            print("c677_feed_column_rows: no table; run bin/curate/c677_feed_column_rows.py")
            return 1
        bad = []
        have = json.loads(OUT.read_text())
        for k, v in build().items():
            close(have.get(k), v, k, bad)
        for b in bad[:20]:
            print("c677_feed_column_rows:", b)
        if bad:
            print("c677_feed_column_rows: %s is stale; run bin/curate/c677_feed_column_rows.py" % OUT.relative_to(ROOT))
        return 1 if bad else 0
    table = {"_comment": "RECORDED native runs by bin/curate/c677_feed_column_rows.py; --check re-runs them. Do not edit.", **build()}
    text = json.dumps(table, indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    text = re.sub(r"\[\s+([^{}\[\]]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
