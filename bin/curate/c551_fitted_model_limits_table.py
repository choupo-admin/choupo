#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c551_fitted_model_limits_table -- record the engine runs behind the EduTool
"What a fitted model knows, and where it stops"
(gui/src/ui/methods/FittedModelLimitsTool.tsx).

    bin/curate/c551_fitted_model_limits_table.py
    CHOUPO_PROPS=/path/to/choupoProps bin/curate/c551_fitted_model_limits_table.py

WHAT IT RECORDS.  Only the `engine` block of
gui/src/case/fittedModelLimitsRecorded.json.  The `measurement` block of that
file is NOT made here and is never touched: it is a ternary fit made outside
the engine by the architect (2026-11-30) and transcribed by hand, with its
sources, and the page says so.

Four engine runs, each in a scratch COPY of a shipped case (no tutorial and no
standard record is edited):

  gd       tutorials/props/compare/compare_vle_etoh_water, unchanged: the
           `vleConsistency` operation on the measured ethanol/water set the
           case ships (its diagnostics).
  binEB    tutorials/props/scan/binary04_tangent_plane_water_nbutanol with the
  binEW    components and the pair replaced (ethanol + benzene, ethanol +
           water; NRTL, the catalogue pair), grid 1000: the activity of
           ethanol at x = 0.001, so gamma = a / x.
  ternary  tutorials/props/scan/ternary03_lle_water_ethanol_benzene with UNIFAC
           replaced by NRTL on the three catalogue pairs, grid 60, every tie
           line: the tie lines are sorted into families by the kind of the two
           liquids (aqueous: x_water > 0.8; organic: x_benzene > 0.8; middle:
           neither), and the partition of ethanol D = x_organic / x_aqueous is
           read on the aqueous-organic family.

The fit windows of the three pairs are read from the `validity` block of each
record under data/standards/parameters/NRTL/.
"""
import bisect
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "case", "fittedModelLimitsRecorded.json")
PROPS = os.environ.get("CHOUPO_PROPS", os.path.join(ROOT, "build", "linux64Gcc", "choupoProps"))
T_K = 298.15


def run(case):
    env = dict(os.environ, CHOUPO_ROOT=ROOT)
    r = subprocess.run([PROPS, "."], cwd=case, env=env, capture_output=True, text=True)
    with open(os.path.join(case, "log.txt"), "w") as f:
        f.write(r.stdout + r.stderr)
    if r.returncode != 0:
        sys.exit("engine run failed in %s (see log.txt)" % case)
    return r.stdout


def copy(tmp, rel, name):
    dst = os.path.join(tmp, name)
    shutil.copytree(os.path.join(ROOT, rel), dst)
    p = os.path.join(dst, "expected")
    if os.path.exists(p):
        os.remove(p)
    return dst


def edit(path, pairs):
    with open(path) as f:
        s = f.read()
    for a, b in pairs:
        if a not in s:
            sys.exit("edit: '%s' not found in %s" % (a, path))
        s = s.replace(a, b)
    with open(path, "w") as f:
        f.write(s)


def gd(tmp):
    out = run(copy(tmp, "tutorials/props/compare/compare_vle_etoh_water", "gd"))
    m = re.search(r'"name": "consistency_etoh_water".*?"diagnostics": (\{.*?\})', out)
    d = json.loads(m.group(1))
    return {"case": "tutorials/props/compare/compare_vle_etoh_water",
            "operation": "consistency_etoh_water",
            "dataset": "constant/experiments/etoh_water_vle_1atm.dat",
            "datasetSource": "Carey & Lewis, Ind. Eng. Chem. 24 (1932) 882 (the case's own provenance line)",
            "nPoints": int(d["n_points"]), "heringtonD": d["herington_D"],
            "heringtonJ": d["herington_J"], "heringtonPass": bool(d["herington_pass"]),
            "gdMaxResid": d["gd_max_resid"], "gdMeanResid": d["gd_mean_resid"],
            "gammaInfEthanol": d["gamma1_inf"], "gammaInfWater": d["gamma2_inf"]}


def gamma_trace(tmp, other, pair):
    c = copy(tmp, "tutorials/props/scan/binary04_tangent_plane_water_nbutanol", "bin_" + other)
    shutil.rmtree(os.path.join(c, "constant", "parameters"))
    os.remove(os.path.join(c, "constant", "propertyManifest"))
    edit(os.path.join(c, "constant", "thermoPhysPropDict"),
         [("components ( water nButanol )", "components ( ethanol %s )" % other),
          ("model UNIQUAC", "model NRTL"), ("nButanol-water { }", pair + " { }")])
    p = os.path.join(c, "system", "propsDict")
    with open(p) as f:
        s = f.read()
    s = s[:s.index("\nviews")] + "\n"          # the views ask for a binodal a miscible pair has not
    with open(p, "w") as f:
        f.write(s.replace("water 0.80", "ethanol 0.50").replace("n 100;", "n 1000;"))
    run(c)
    with open(os.path.join(c, "postProcessing", "lle", "activity.csv")) as f:
        for r in csv.DictReader(f):
            if r["series"] == "a1" and abs(float(r["x"]) - 0.001) < 1e-9:
                return float(r["y"]) / 0.001
    sys.exit("no a1 row at x = 0.001")


def kind(p):
    return "aqueous" if p[0] > 0.8 else "organic" if p[2] > 0.8 else "middle"


def ternary(tmp, at):
    c = copy(tmp, "tutorials/props/scan/ternary03_lle_water_ethanol_benzene", "tern")
    edit(os.path.join(c, "constant", "thermoPhysPropDict"),
         [("model UNIFAC;", "model NRTL;\n                binaryParameters "
           "{ ethanol-water { } benzene-ethanol { } benzene-water { } }")])
    edit(os.path.join(c, "system", "propsDict"), [("n 16;", "n 60;"), ("tieStride 4;", "tieStride 1;")])
    run(c)
    ties = defaultdict(list)
    with open(os.path.join(c, "ternary.csv")) as f:
        for r in csv.DictReader(f):
            if r["kind"] == "tie":
                ties[r["tieline_id"]].append((float(r["x1"]), float(r["x2"]), float(r["x3"])))
    fam = defaultdict(list)
    for v in ties.values():
        if len(v) == 2:
            a, b = sorted(v, key=lambda p: -p[0])        # a: the liquid richer in water
            fam[kind(a) + "-" + kind(b)].append((a, b))
    dil = sorted((a[1], b[1] / a[1]) for a, b in fam["aqueous-organic"] if a[1] > 0)
    xs = [x for x, _ in dil]

    def d_at(x):
        i = bisect.bisect(xs, x)
        if i == 0 or i == len(xs):
            return None                                   # outside the family: not extrapolated
        (x0, d0), (x1, d1) = dil[i - 1], dil[i]
        return d0 + (d1 - d0) * (x - x0) / (x1 - x0)

    return {"scan": "propertyScanTernary mode lle, grid n 60, tieStride 1",
            "families": {k: len(v) for k, v in sorted(fam.items())},
            "diluteFamily": {"xAqMin": xs[0], "xAqMax": xs[-1], "DAtMin": dil[0][1], "DAtMax": dil[-1][1]},
            "DAt": [{"xAq": x, "D": d_at(x)} for x in at]}


def window(name):
    with open(os.path.join(ROOT, "data", "standards", "parameters", "NRTL", name + ".dat")) as f:
        s = f.read()
    v = s[s.index("validity", s.index("\nprovenance")):]
    m = re.search(r"temperature\s*\{\s*min\s+([\d.]+)\s*K;\s*max\s+([\d.]+)\s*K;", v)
    a = re.search(r"\n\s*alpha\s+([\d.]+);", s)
    return {"record": "data/standards/parameters/NRTL/%s.dat" % name,
            "Tmin_K": float(m.group(1)), "Tmax_K": float(m.group(2)), "alpha": float(a.group(1))}


def main():
    with open(OUT) as f:
        rec = json.load(f)
    at = [p["xAq"] for p in rec["measurement"]["diluteEnd"]]
    with tempfile.TemporaryDirectory() as tmp:
        g_eb = gamma_trace(tmp, "benzene", "benzene-ethanol")
        g_ew = gamma_trace(tmp, "water", "ethanol-water")
        rec["engine"] = {
            "about": "Engine runs (choupoProps) in scratch copies of shipped cases; regenerate with "
                     "bin/curate/c551_fitted_model_limits_table.py.  Never edit by hand.",
            "T_K": T_K,
            "consistency": gd(tmp),
            "traceGamma": {"x": 0.001, "ethanolInBenzene": g_eb, "ethanolInWater": g_ew},
            "ternaryPairsOnly": ternary(tmp, at),
            "windows": {"ethanol-benzene": window("benzene-ethanol"),
                        "ethanol-water": window("ethanol-water"),
                        "benzene-water": window("benzene-water")},
        }
    with open(OUT, "w") as f:
        json.dump(rec, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
