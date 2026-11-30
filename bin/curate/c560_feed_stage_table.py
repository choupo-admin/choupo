#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c560_feed_stage_table -- record the engine runs behind the EduTool
"Where to feed" (gui/src/ui/methods/FeedStageTool.tsx).

    bin/curate/c560_feed_stage_table.py              # all four sweeps, ~3 minutes
    bin/curate/c560_feed_stage_table.py --only A     # one sweep (A, B, C, D)
    CHOUPO_SOLVE=/path/to/choupoSolve bin/curate/c560_feed_stage_table.py

WHAT IT RECORDS, AND WHY IT IS A RECORD.  A column has N stages and must meet
two purities; on which stage does the feed go, and what does the wrong stage
cost in steam?  For each integer feed stage NF the engine's designSpec (two
unknowns R and D, two targets x_D and x_B, `model simultaneous`) finds the
reflux that meets the SAME specification, so every point is on specification
and only the feed stage differs.  A point is about twenty MESH solves, so the
sweeps are run here, once, and written to `gui/src/case/feedStageRecorded.json`.
Nothing in that file is computed by this script: it edits `nStages` and
`feedStage` and the two targets in COPIES of a case (the scratch copies of
`column21_design_curve_ethanol_water` of `bin/curate/c501_column_design_table.py`,
which this script imports), runs `choupoSolve` and copies the KPIs the engine
printed.

THE FOUR SWEEPS.
  A  benzene/toluene 50/50, N 20, x_D = x_B(HK) = 0.95: the headline U, and the
     liquid benzene profile of every feed stage (`reports/.../profile.csv`)
  B  benzene/toluene, N 30, 0.99/0.99: the sharper specification
  C  benzene/toluene, N 24, 0.99/0.95: unsymmetrical products
  D  ethanol/water NRTL (feed 30/70), N 30, 0.85/0.99: the non-ideal mixture

KIRKBRIDE.  For each sweep the engine's `shortcutColumn` is run on the same
feed and the same products AT THE REFLUX of the sweep's rigorous optimum (the
reflux factor is that R over the shortcut's own R_min); its published N
(Gilliland) and `feed_stage` (Kirkbride, ShortcutColumn.cpp) are recorded.
"""
import argparse
import csv
import importlib.util
import json
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "case", "feedStageRecorded.json")

_spec = importlib.util.spec_from_file_location(
    "c501", os.path.join(HERE, "c501_column_design_table.py"))
c501 = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(c501)
c501.SOLVE = os.environ.get("CHOUPO_SOLVE", c501.SOLVE)

# id -> (system, label, N, x_D(LK), x_B(HK), keep the profile of every point)
SWEEPS = {
    "A": dict(system="bt", label="benzene / toluene, N = 20, 0.95 / 0.95", N=20,
              xD=0.95, xB=0.95, profiles=True),
    "B": dict(system="bt", label="benzene / toluene, N = 30, 0.99 / 0.99", N=30,
              xD=0.99, xB=0.99, profiles=False),
    "C": dict(system="bt", label="benzene / toluene, N = 24, 0.99 / 0.95", N=24,
              xD=0.99, xB=0.95, profiles=False),
    "D": dict(system="ew", label="ethanol / water (NRTL), N = 30, 0.85 / 0.99", N=30,
              xD=0.85, xB=0.99, profiles=False),
}
LK = {"bt": "benzene", "ew": "ethanol"}
FEED = {"bt": 0.5, "ew": 0.3}


def read_profile(dst, lk):
    """The engine's liquid light-key mole fraction per stage, from the
    profile.csv the last run of the scratch case wrote."""
    for r, _d, files in os.walk(dst):
        if "profile.csv" in files:
            with open(os.path.join(r, "profile.csv")) as fh:
                rows = list(csv.DictReader(fh))
            return [float(row["x_" + lk]) for row in rows]
    raise RuntimeError("no profile.csv under " + dst)


def run_sweep(key, tmp):
    s = SWEEPS[key]
    work = os.path.join(tmp, key)
    os.makedirs(work, exist_ok=True)
    dst = c501.scratch(s["system"], work)
    rows = []
    for nf in range(2, s["N"]):
        p = c501.point(dst, s["system"], s["N"], s["xD"], s["xB"], nf / s["N"] + 1e-9, R0=3.0)
        if p.get("failed"):
            p = c501.point(dst, s["system"], s["N"], s["xD"], s["xB"], nf / s["N"] + 1e-9, R0=10.0)
        if p.get("failed"):
            rows.append({"NF": nf, "failed": True, "why": p.get("why", "")})
            print("  %s NF=%d FAILED" % (key, nf), flush=True)
            continue
        row = {"NF": int(p["feedStage"]), "R": p["R"], "D_kmolh": p["D_kmolh"],
               "xD": p["xD"], "xB": p["xB"], "Qreb_kW": p["Qreb_kW"]}
        if row["NF"] != nf:
            raise RuntimeError("asked NF %d, engine ran %d" % (nf, row["NF"]))
        if s["profiles"]:
            row["xLK_profile"] = read_profile(dst, LK[s["system"]])
        rows.append(row)
        print("  %s NF=%d R=%.4f Q=%.1f" % (key, nf, row["R"], row["Qreb_kW"]), flush=True)
    return {"system": s["system"], "label": s["label"], "N": s["N"],
            "spec": {"xD": s["xD"], "xB": s["xB"]}, "feedLK": FEED[s["system"]],
            "lightKey": LK[s["system"]], "rows": rows}


def kirkbride(entry, tmp):
    """The engine's shortcutColumn at the rigorous optimum's reflux."""
    ok = [r for r in entry["rows"] if "R" in r]
    best = min(ok, key=lambda r: r["Qreb_kW"])
    sysid, xD, xB = entry["system"], entry["spec"]["xD"], entry["spec"]["xB"]
    dst, _a, _b = c501.shortcut_case(sysid, tmp, xD, xB, 1.2)
    res, err = c501.run(dst)
    if res is None:
        raise RuntimeError("shortcut failed: " + err)
    k = next(v for v in res["kpis"].values() if "N_min" in v)
    rf = best["R"] / k["R_min"]
    dst, _a, _b = c501.shortcut_case(sysid, tmp, xD, xB, rf)
    res, err = c501.run(dst)
    if res is None:
        raise RuntimeError("shortcut failed: " + err)
    k = next(v for v in res["kpis"].values() if "N_min" in v)
    return {"atNF": best["NF"], "atR": best["R"], "refluxFactor": rf,
            "R_min": k["R_min"], "N_gilliland": k["N_theoretical"],
            "feed_stage": k.get("feed_stage"), "alpha": k["alpha_LK_HK"],
            "engine": res.get("citation", {}).get("engineVersion")}


def tree_commit():
    """The git commit of the tree this script ran in (the binary is built from the same tree;
    it prints `Choupo-dev` and records no commit of its own)."""
    try:
        return subprocess.run(["git", "-C", ROOT, "rev-parse", "--short=10", "HEAD"],
                              capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=sorted(SWEEPS))
    a = ap.parse_args()
    if not os.path.exists(c501.SOLVE):
        sys.exit("choupoSolve not found at %s: make -j1 all, or set CHOUPO_SOLVE" % c501.SOLVE)
    rec = {"about": "Recorded engine runs behind the EduTool 'feed-stage'; regenerate with "
                    "bin/curate/c560_feed_stage_table.py. Nothing here is computed by the "
                    "script: it edits nStages, feedStage and the two targets of a scratch "
                    "copy of column21_design_curve_ethanol_water, runs choupoSolve and "
                    "copies the KPIs.",
           "sweeps": {}}
    if a.only and os.path.exists(OUT):
        rec = json.load(open(OUT))
    with tempfile.TemporaryDirectory() as tmp:
        for key in ([a.only] if a.only else sorted(SWEEPS)):
            print("sweep", key, SWEEPS[key]["label"], flush=True)
            entry = run_sweep(key, tmp)
            entry["kirkbride"] = kirkbride(entry, tmp)
            rec["engine"] = {"version": entry["kirkbride"].pop("engine"), "treeCommit": tree_commit()}
            rec["sweeps"][key] = entry
    with open(OUT, "w") as fh:
        json.dump(rec, fh, indent=1)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
