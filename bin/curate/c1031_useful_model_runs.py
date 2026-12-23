#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1031_useful_model_runs -- writes gui/src/case/usefulModelTable.json (BACKLOG C1031).

    bin/curate/c1031_useful_model_runs.py           run the cases and the scratch copies, write the file
    bin/curate/c1031_useful_model_runs.py --check   do it again and fail when a number on disk differs

What the chapter `useful-model` reads, in ONE file: native runs, on scratch copies, of two cases of the
corpus (the tracked tree is not touched).  Every number is taken from the result JSON the engine prints.

  * `points`   pipe01_water_line at each flow of FLOWS with its three friction correlations (Churchill,
               Colebrook, Haaland), then the pump of pump03_generic_selection moved to that duty: the
               same flow and temperature, a discharge pressure above the suction by the pressure
               difference the pipe run printed, and a four-pole speed.  At 2000 kmol/h the pipe is the
               case as shipped and each KPI is held to its golden row (1e-4).
  * `outOfWindow`  the same pump at the two-pole speed the case ships: the engine's own sentence when the
               specific speed leaves the window of the efficiency correlation.
  * `curve`    the friction bench of moody02_correlation_sweeps at the relative roughness of the pipe.

Needs the built engine of this tree (CHOUPO_BIN=<tree> or CHOUPO_SOLVE=<path>/choupoSolve).
"""
import csv, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/case/usefulModelTable.json"
SOLVE = Path(os.environ.get("CHOUPO_SOLVE") or (Path(os.environ.get("CHOUPO_BIN") or ROOT) / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
PIPE = "steady/hydraulics/pipe01_water_line"
PUMP = "steady/rotating/pump03_generic_selection"
BENCH = "props/hydraulics/moody02_correlation_sweeps"
FLOWS = [1500, 2000, 2150, 2500]              # kmol/h
SHIPPED = 2000
CORRELATIONS = ("Churchill", "Colebrook", "Haaland")
T_K, SUCTION_PA, SPEED, SPEED_SHIPPED = 300, 120000, 1450, 2900
TOL_CHECK = 1e-6


def run(name, edits, binary, collect):
    tmp = Path(tempfile.mkdtemp(prefix="c1031_"))
    try:
        case = tmp / "case"
        shutil.copytree(ROOT / "tutorials" / name, case)
        for f, pattern, value in edits:
            text, n = re.subn(pattern, lambda m: m.group(1) + value + m.group(2), (case / f).read_text(), flags=re.M)
            if n != 1:
                sys.exit(f"{name}/{f}: {pattern} found {n} times, expected 1")
            (case / f).write_text(text)
        p = subprocess.run([str(binary)], cwd=case, env=ENV, capture_output=True, text=True)
        return collect(p.returncode, p.stdout + p.stderr, case)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def kpis_of(unit):
    def collect(code, out, _case):
        if code or "<<<Choupo:result-begin>>>" not in out:
            sys.exit(f"{unit}: the engine did not finish\n{out[-1500:]}")
        j = json.loads(out.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end")[0])
        if not j["converged"]:
            sys.exit(f"{unit}: not converged")
        return j["kpis"][unit]
    return collect


def pipe(flow, model):
    return run(PIPE, [("0/feed", r"(^\s*water\s+)[0-9.]+( kmol/h;)", str(flow)),
                      ("system/flowsheetDict", r"(^\s*model\s+)\w+(;)", model)], SOLVE, kpis_of("P1"))


def pump_edits(flow, dp, speed):
    return [("0/feed", r"(^\s*water\s+)[0-9.]+( kmol/h;)", str(flow)),
            ("0/feed", r"(^T\s+)[0-9.]+( K;)", str(T_K)),
            ("system/flowsheetDict", r"(^\s*P_out\s+)[0-9.]+( bar;)", repr((SUCTION_PA + dp) / 1e5)),
            ("system/flowsheetDict", r"(^\s*speed\s+)[0-9.]+( rpm;)", str(speed))]


def refusal(code, out, _case):
    line = next((l.strip() for l in out.splitlines() if "nq" in l and ("outside" in l or "window" in l)), None)
    if not code or not line:
        sys.exit("the pump at the two-pole speed did not refuse\n" + out[-1500:])
    m = re.search(r"the specific speed nq = ([0-9.]+) lies outside [^;]*", line)
    if not m:
        sys.exit("no specific speed in the refusal: " + line)
    return {"speed_rpm": SPEED_SHIPPED, "nq": float(m.group(1)), "line": m.group(0)}


def sweep(rough):
    def collect(code, out, case):
        if code or not (case / "moodySweep.csv").exists():
            sys.exit("the friction bench did not finish\n" + out[-1500:])
        rows = [r for r in csv.DictReader((case / "moodySweep.csv").open())]
        keep = [r for r in rows if 1e2 <= float(r["Re"]) <= 1.001e8]
        return {"relRough": rough, "Re": [float(r["Re"]) for r in keep], "f": [float(r["f_Churchill"]) for r in keep],
                "fLaminar": [float(r["fL_Churchill"]) for r in keep]}
    return run(BENCH, [("system/propsDict", r"(^\s*relRough\s+\()[^)]*(\);)", f" {rough!r} "),
                       ("system/propsDict", r"(^\s*ReMin\s+)1e2(;)", "1e2")], SOLVE.with_name("choupoProps"), collect)


def hold_to_golden(k):
    rows = {p[2]: float(p[3]) for p in (l.split() for l in (ROOT / "tutorials" / PIPE / "expected").read_text().splitlines())
            if len(p) >= 4 and p[0] == "kpi"}
    for key, g in rows.items():
        if abs(k[key] - g) > 1e-4 * max(abs(g), 1e-12):
            sys.exit(f"pipe01: {key} = {k[key]} against its golden {g}")


def build():
    text = (ROOT / "tutorials" / PIPE / "system/flowsheetDict").read_text()
    decl = {k: float(re.search(r"^\s*%s\s+([-0-9.e]+)\s+m;" % k, text, re.M).group(1)) for k in ("D", "L", "roughness", "dz")}
    points = []
    for flow in FLOWS:
        by = {m: pipe(flow, m) for m in CORRELATIONS}
        base = by["Churchill"]
        if flow == SHIPPED:
            hold_to_golden(base)
        pm = run(PUMP, pump_edits(flow, base["deltaP"], SPEED), SOLVE, kpis_of("pump03"))
        points.append({
            "flow_kmol_h": flow,
            "pipe": {k: base[k] for k in ("dP_elevation", "dP_friction", "dP_fittings", "deltaP", "velocity", "reynolds", "frictionFactor", "density")},
            "friction": {m: by[m]["dP_friction"] for m in CORRELATIONS},
            "pump": {k: pm[k] for k in ("W_shaft", "W_hydraulic", "dP", "eta", "eta_uncertainty", "nq", "v_molar_liq")},
        })
    at = next(p for p in points if p["flow_kmol_h"] == SHIPPED)
    return {"declared": decl, "points": points,
            "outOfWindow": run(PUMP, pump_edits(SHIPPED, at["pipe"]["deltaP"], SPEED_SHIPPED), SOLVE, refusal),
            "curve": sweep(decl["roughness"] / decl["D"])}


def rounded(x):
    if isinstance(x, dict):
        return {k: rounded(v) for k, v in x.items()}
    if isinstance(x, list):
        return [rounded(v) for v in x]
    return float("%.8g" % x) if isinstance(x, float) else x


def differ(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict) and a.keys() == b.keys():
        return next((d for k in a if (d := differ(a[k], b[k], f"{path}/{k}"))), None)
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return next((d for i, (u, v) in enumerate(zip(a, b)) if (d := differ(u, v, f"{path}/{i}"))), None)
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return None if math.isclose(a, b, rel_tol=TOL_CHECK, abs_tol=1e-9) else f"{path}: {a} against {b}"
    return None if a == b else path or "/"


def main():
    new = {"_comment": "Written by bin/curate/c1031_useful_model_runs.py (C1031): native runs of scratch copies of pipe01_water_line, "
                       "pump03_generic_selection and moody02_correlation_sweeps; --check does it again.", **rounded(build())}
    if "--check" in sys.argv:
        d = differ(json.loads(OUT.read_text()), new) if OUT.exists() else "no file"
        if d:
            print("gui/src/case/usefulModelTable.json is stale (%s): python3 bin/curate/c1031_useful_model_runs.py" % d)
            return 1
        print("c1031_useful_model_runs: OK")
        return 0
    OUT.write_text(json.dumps(new, indent=1) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
