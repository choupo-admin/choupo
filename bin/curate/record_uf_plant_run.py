#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Vítor Geraldes
"""record_uf_plant_run -- writes gui/src/ui/methods/experiments/ufPlantEngineRun.json.

THE ENGINE'S (two runs of `choupoBatch`, a second each)
  the plant   batch/membrane/diafilter05_peg_nacl_one_run as shipped: one vessel concentrates
              and then washes, the recipe setting `diafiltrateRatio` to 1 at the switch.  The
              plant room of the ultrafiltration chapter opens on it.
  partial     the same case with ONE ratio from the first second to the last, chosen so that the
              vessel ends at the same volume with the same salt: the example on a partial ratio
              in the chapter `batch-membrane`.

No model is evaluated here.  Every number is a KPI of the run, a column of its trajectory, or a
unit conversion of one (volume in L, polymer in g/L, salt in ppm by mass; molar masses from the
case's own records).  The trajectory has a row each 60 s and none at the switch, so the state of
the switch comes from the `arc1_...` values.  The ratio of the partial run is arithmetic: at one
sieving the salt kept is that of the concentration alone to the power 1/(1 - ratio) (Theory
Guide, eq:diafilter-partial), and the clock is that of the concentration over (1 - ratio).

  python3 bin/curate/record_uf_plant_run.py            write the table
  python3 bin/curate/record_uf_plant_run.py --check    run again and compare; also compare the
                                                       run's KPIs with the case's golden

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAME = "diafilter05_peg_nacl_one_run"
CASE = ROOT / "tutorials/batch/membrane" / NAME
OUT = ROOT / "gui/src/ui/methods/experiments/ufPlantEngineRun.json"
SOLUTES = ("NaCl", "PEG20000")
EVERY = 4                                        # rows of 60 s kept in the file: one in four


def mw(name):
    for p in (CASE / f"constant/components/{name}.dat", ROOT / f"data/standards/components/{name}.dat"):
        if p.exists():
            m = re.search(r"^MW\s+([0-9.eE+-]+)", p.read_text(), re.M)
            if m:
                return float(m.group(1))
    sys.exit(f"no MW for {name}")


MW = {k: mw(k) for k in ("water",) + SOLUTES}


def r9(v):
    return float("%.9g" % v)


def binary():
    for c in (ROOT / "choupoBatch", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoBatch"):
        if c.exists():
            return str(c.resolve())
    sys.exit("no choupoBatch: build this tree or set CHOUPO_BIN")


def run(tmp, *changes):
    """The case with `changes` (file, pattern, new text), run: its KPIs and its trajectory's rows."""
    case = Path(tmp) / "case"
    shutil.rmtree(case, ignore_errors=True)
    shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("expected"))
    for file, pattern, new in changes:
        text, n = re.subn(pattern, new, (case / file).read_text())
        if n != 1:
            sys.exit(f"{file}: {n} matches of {pattern!r}, one expected")
        (case / file).write_text(text)
    p = subprocess.run([binary(), str(case)], env=dict(os.environ, CHOUPO_HOME=str(ROOT)),
                       capture_output=True, text=True)
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
    if p.returncode != 0 or not m:
        sys.exit(f"the run failed, rc {p.returncode}: {(p.stdout + p.stderr)[-900:]}")
    return json.loads(m.group(1))["kpis"]["retentate"], list(csv.DictReader(open(case / "trajectory.csv")))


def point(t, stage, V, n, J, D, Vperm):
    mass = sum(n[k] * MW[k] for k in MW)
    return {"t_h": r9(t / 3600.0), "V_L": r9(V * 1e3), "C_gL": r9(n["PEG20000"] * MW["PEG20000"] / V), "J_LMH": r9(J),
            "cs_ppm": r9(n["NaCl"] * MW["NaCl"] / mass * 1e6), "diavolumes": r9(D), "V_perm_L": r9(Vperm * 1e3), "stage": stage}


def of_row(r, stage):
    v = lambda k: float(r["retentate." + k])
    return point(float(r["t"]), stage, v("V_m3"), {k: v("n_" + k) for k in MW}, v("J_w_LMH"), v("diavolumes"), v("V_perm_m3"))


def plant(k, rows):
    t_sw = k["arc1_tEnd_s"]
    conc = [r for r in rows if float(r["retentate.diafiltrateRatio"]) == 0.0 and float(r["t"]) < t_sw]
    wash = [r for r in rows if float(r["retentate.diafiltrateRatio"]) > 0.0 and float(r["t"]) > t_sw]
    # the switch: amounts from the arc's own recoveries, the water from the mass that permeated; the volume then stands
    # still, so the flux is the one of the wash (a test holds it to the gel law)
    first = rows[0]
    n0 = {c: float(first["retentate.n_" + c]) for c in MW}
    n = {c: n0[c] * k["arc1_recovery_" + c] for c in SOLUTES}
    m_end = sum(n0[c] * MW[c] for c in MW) - k["arc1_m_permeated_kg"]
    n["water"] = (m_end - sum(n[c] * MW[c] for c in SOLUTES)) / MW["water"]
    at = lambda stage: point(t_sw, stage, k["arc1_V_final_m3"], n, float(wash[0]["retentate.J_w_LMH"]), k["arc1_diavolumes"], k["arc1_V_permeated_m3"])
    points = [of_row(r, "conc") for r in conc[::EVERY]] + [at("conc"), at("DF")] + [of_row(r, "DF") for r in wash[EVERY - 1::EVERY]]
    if float(wash[-1]["t"]) / 3600.0 > points[-1]["t_h"] + 1e-9:
        points.append(of_row(wash[-1], "DF"))
    op = (CASE / "system/flowsheetDict").read_text()
    return {
        "area_m2": float(re.search(r"^\s*area\s+([0-9.]+)", op, re.M).group(1)), "TMP_bar": float(first["retentate.TMP_bar"]),
        "t_conc_s": t_sw, "t_DF_s": k["arc2_tEnd_s"] - k["arc2_tStart_s"],
        "V_r_L": k["arc1_V_final_m3"] * 1e3, "VCF": k["arc1_V_initial_m3"] / k["arc1_V_final_m3"],
        "diavolumes": k["arc2_diavolumes"], "V_DF_L": k["arc2_V_permeated_m3"] * 1e3, "m_DF_kg": k["arc2_m_diafiltrate_kg"],
        "R_obs_NaCl": k["R_final_NaCl"], "recovery_PEG": k["recovery_PEG20000"], "recovery_NaCl": k["recovery_NaCl"],
        "c_gel_gL": float(re.search(r"^\s*c_gel\s+([0-9.]+)", op, re.M).group(1)), "c_gelOverE_gL": k["c_gelOverE_PEG20000"], "cJ_max_gm2h": k["cJ_max_PEG20000"],
        "washoutActual": k["arc2_recovery_NaCl"], "washoutIdeal": k["arc2_washoutIdeal_NaCl"], "points": points,
    }


def partial(tmp, k):
    ratio = round(1.0 - math.log(k["arc1_recovery_NaCl"]) / math.log(k["recovery_NaCl"]), 3)
    t_end = round(k["arc1_tEnd_s"] / (1.0 - ratio))
    p, rows = run(tmp, ("system/flowsheetDict", r"time 18487;(.*)value 1;", rf"time 0;\1value {ratio};"),
                  ("system/controlDict", r"endTime(\s+)[0-9.]+;", rf"endTime\g<1>{t_end};"))
    end = of_row(rows[-1], "DF")
    return {"ratio": ratio, "t_end_s": p["t_end"], "V_initial_L": p["V_initial_m3"] * 1e3, "V_final_L": p["V_final_m3"] * 1e3,
            "diavolumes": p["diavolumes"], "V_perm_L": p["V_permeated_m3"] * 1e3, "V_DF_L": ratio * p["V_permeated_m3"] * 1e3,
            "m_DF_kg": p["m_diafiltrate_kg"], "recovery_NaCl": p["recovery_NaCl"], "recovery_PEG": p["recovery_PEG20000"], "cs_ppm": end["cs_ppm"]}


def golden(k):
    """The run's KPIs against the case's own `expected`, at the tolerance the file states."""
    bad = 0
    for line in (CASE / "expected").read_text().splitlines():
        f = line.split()
        if len(f) < 5 or f[0] != "kpi" or f[1] != "retentate":
            continue
        want, tol = float(f[3]), f[4]
        room = float(tol[4:]) if tol.startswith("abs:") else float(tol) * max(abs(want), 1e-12)
        if abs(k[f[2]] - want) > max(room, 1e-12):
            print(f"golden: {f[2]} is {k[f[2]]:.9g}, expected {want:.9g}")
            bad += 1
    return bad


def differs(a, b, where=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [d for key in sorted(set(a) | set(b)) if key != "commit" for d in differs(a.get(key), b.get(key), f"{where}.{key}")]
    if isinstance(a, list) and isinstance(b, list):
        return [f"{where}: {len(a)} and {len(b)} entries"] if len(a) != len(b) else [d for i, (x, y) in enumerate(zip(a, b)) for d in differs(x, y, f"{where}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return [] if abs(a - b) <= 1e-6 * max(abs(a), abs(b)) + 1e-12 else [f"{where}: {a} and {b}"]
    return [] if a == b else [f"{where}: {a!r} and {b!r}"]


def main():
    with tempfile.TemporaryDirectory(prefix="ufplant_") as tmp:
        k, rows = run(tmp)
        bad = golden(k)
        body = plant(k, rows)
        part = partial(tmp, k)
    commit = subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"], text=True).strip()
    clean = lambda o: {a: clean(b) for a, b in o.items()} if isinstance(o, dict) else o if isinstance(o, list) else r9(o)
    out = {"case": NAME, "commit": commit, "MW": MW, **clean(body), "partial": clean(part)}
    if "--check" in sys.argv[1:]:
        found = differs(json.loads(OUT.read_text()), out)
        for d in found[:20]:
            print("differs", d)
        print("record_uf_plant_run: 2 runs, %d points, %d difference(s), %d from the golden" % (len(out["points"]), len(found), bad))
        sys.exit(1 if found or bad else 0)
    if bad:
        sys.exit("the run is not the one of the golden: nothing written")
    OUT.write_text(json.dumps(out, indent=1) + "\n")
    print("wrote", OUT.relative_to(ROOT), len(out["points"]), "points")


if __name__ == "__main__":
    main()
