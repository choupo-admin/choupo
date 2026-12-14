#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Vítor Geraldes
"""Record the engine's two-stage run for the plant room of the ultrafiltration chapter (C702 S4).

Reads the trajectories that `choupoBatch` wrote for diafilter04 (concentration) and
diafilter04b (constant-volume wash) and the KPIs of their goldens, converts amounts to
the numbers a reader sees (volume in L, polymer in g/L, salt in ppm by mass; molar masses
from the case's own records) and writes gui/src/ui/methods/experiments/ufPlantEngineRun.json.
No model is evaluated here: every column is an engine column or a unit conversion of one.

Usage: run both cases first (`runCase <case>`), then this script from the repository root.
"""
import csv, json, re, subprocess, sys
ROOT = "tutorials/batch/membrane"
A, B = "diafilter04_peg_nacl_concentrate_wash", "diafilter04b_peg_nacl_wash"

def mw(name):
    for p in (f"{ROOT}/{A}/constant/components/{name}.dat", f"data/standards/components/{name}.dat"):
        try:
            return float(re.search(r"^MW\s+([0-9.eE+-]+)", open(p).read(), re.M).group(1))
        except (OSError, AttributeError):
            continue
    raise SystemExit(f"no MW for {name}")

MW = {k: mw(k) for k in ("water", "NaCl", "PEG20000")}

def rows(case, stage, t0):
    out = []
    for r in csv.DictReader(open(f"{ROOT}/{case}/trajectory.csv")):
        n = {k: float(r[f"retentate.n_{k}"]) for k in MW}
        mass = sum(n[k] * MW[k] for k in MW)
        V = float(r["retentate.V_m3"])
        out.append({"t_h": (t0 + float(r["t"])) / 3600.0, "V_L": V * 1e3,
                    "C_gL": n["PEG20000"] * MW["PEG20000"] / V,
                    "J_LMH": float(r["retentate.J_w_LMH"]),
                    "cs_ppm": n["NaCl"] * MW["NaCl"] / mass * 1e6,
                    "diavolumes": float(r["retentate.diavolumes"]), "stage": stage})
    return out

def kpi(case, key):
    for l in open(f"{ROOT}/{case}/expected"):
        f = l.split()
        if len(f) >= 4 and f[0] == "kpi" and f[2] == key and f[1] == "retentate":
            return float(f[3])
    raise SystemExit(f"{case}: no kpi {key}")

s1 = rows(A, "conc", 0.0)
t1 = kpi(A, "t_end")
s2 = rows(B, "DF", t1)
commit = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
out = {
    "cases": [A, B], "commit": commit, "MW": MW,
    "area_m2": 5.072, "TMP_bar": 5.0,
    "t_conc_s": t1, "t_DF_s": kpi(B, "t_end"),
    "V_r_L": kpi(A, "V_final_m3") * 1e3, "VCF": kpi(A, "concentrationFactor"),
    "diavolumes": kpi(B, "diavolumes"), "V_DF_L": kpi(B, "V_permeated_m3") * 1e3,
    "R_obs_NaCl": kpi(B, "R_final_NaCl"), "recovery_PEG": kpi(B, "recovery_PEG20000"),
    "washoutActual": kpi(B, "washoutActual_NaCl"), "washoutIdeal": kpi(B, "washoutIdeal_NaCl"),
    "points": s1[::4] + [s1[-1]] + s2[::4] + [s2[-1]],
}
path = "gui/src/ui/methods/experiments/ufPlantEngineRun.json"
json.dump(out, open(path, "w"), indent=1)
print("wrote", path, len(out["points"]), "points")
