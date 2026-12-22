#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c776_heatpump_fixtures -- writes the four recorded-run fixtures of the heat-pump chapters.

    bin/curate/c776_heatpump_fixtures.py           run (needs built choupoSolve and choupoProps) and write
    bin/curate/c776_heatpump_fixtures.py --check   re-run and fail when a fixture on disk differs

WHAT IS RECORDED (gui/tests/fixtures/):
  c776_heatpump_base.json         heatPump01_ammonia_cycle, no override
  c776_heatpump_runs.json         the eight named knob sets of the chapter `heat-pump-cycle`
  c776_heatpump_corners.json      the 32 corners of the knob domain
  c776_coldfromheat_water.json    heatPump02_water_vacuum_cycle, no override
Each is the engine's own output, native, on a scratch COPY of the case (the
tracked cases are not touched): the result block of the log (keys converged,
streams, kpis, globalEnergyBoundary, componentMolarMass) and the report files
the page reads.  The cycle runs carry the overrides of
gui/src/ui/methods/heatPumpCycleFacts.ts, written here as the same text edits:
the props case gets the two saturation temperatures in its `evap` and `cond`
T lines, the cycle gets the two saturation pressures (bar, ten significant
digits, from the props rows), the efficiency, and `superheat`/`subcool` in
place of the outletState words.  Nothing is computed here, and no fixture is
derived from an older one: the cases circulate 1 kg/s (C1010 S1a-1).

The binaries: ./choupoSolve and ./choupoProps of this tree when built, else
$CHOUPO_BIN (the primary checkout).  The catalogue is this tree's (CHOUPO_HOME).
"""
import itertools, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FX = ROOT / "gui/tests/fixtures"
CYCLE = ROOT / "tutorials/steady/power/heatPump01_ammonia_cycle"
WATER = ROOT / "tutorials/steady/power/heatPump02_water_vacuum_cycle"
PROPS = ROOT / "tutorials/props/thermo/refEoS03_ammonia_dome"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
B, E = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
KEYS = ("converged", "streams", "kpis", "globalEnergyBoundary", "componentMolarMass")
REPORTS = ["reports/balances/entropyBalance_byUnit.csv", "reports/balances/exergyBalance_byUnit.csv",
           "reports/balances/globalEnergyBoundary.csv", "reports/streams/streamTable.csv"]
DECLARED = {"Te": 263.15, "Tc": 308.15, "eta": 0.75, "SH": 0, "SC": 0}
NAMED = {  # the table NAMED of heatPumpCycleFacts.ts, in the corner key names
    "base": {}, "perfect": {"eta": 1.0}, "hotter": {"Tc": 333.15}, "utility": {"Te": 240.0},
    "domestic": {"Te": 278.15, "Tc": 333.15}, "freezer": {"Te": 243.15, "Tc": 313.15, "eta": 0.6},
    "subcooled": {"SC": 5}, "superheated": {"SH": 5},
}


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit(f"no {name}: build this tree or set CHOUPO_BIN")


def run(exe, case, edits=None, keep=()):
    """Run `exe` on a scratch copy of `case` after the text edits {file: [(old, new)]}; returns
    (exit, result block, {kept file: text}, EXTRAPOLATED lines of the log)."""
    tmp = Path(tempfile.mkdtemp(prefix="c776_"))
    dst = tmp / case.name
    shutil.copytree(case, dst, ignore=shutil.ignore_patterns("reports", "postProcessing", "converged", "*.csv", "[0-9]*.[0-9]*"),
                    dirs_exist_ok=True)
    for rel, subs in (edits or {}).items():
        f = dst / rel
        s = f.read_text()
        for old, new in subs:
            if s.count(old) != 1:
                sys.exit(f"{case.name}/{rel}: {old!r} occurs {s.count(old)} times, not once: update this recorder")
            s = s.replace(old, new)
        f.write_text(s)
    p = subprocess.run([str(binary(exe))], cwd=dst, env=ENV, capture_output=True, text=True)
    o = p.stdout
    res = json.loads(o[o.index(B) + len(B):o.index(E)], strict=False) if B in o else {}
    files = {k: (dst / k).read_text() for k in keep if (dst / k).exists()}
    n = (o + p.stderr).count("EXTRAPOLATED")
    shutil.rmtree(tmp, ignore_errors=True)
    return p.returncode, {k: res[k] for k in KEYS if k in res}, files, n


def tenSig(Pa):
    return f"{Pa / 1e5:.10g}"


def cycle_edits(plow, phigh, eta, sh, sc):
    s = [("P 2.906396 bar;", f"P {plow} bar;"), ("P_out 13.499922 bar;", f"P_out {phigh} bar;"), ("eta   0.75;", f"eta   {eta};")]
    if sc:  # the condenser's word is the second outletState
        s.append(("outletState saturatedLiquid;", f"subcool {sc} K;"))
    if sh:
        s.append(("outletState saturatedVapour;", f"superheat {sh} K;"))
    return {"system/flowsheetDict": s}


def chained(k):
    """The props run then the cycle run of one knob set; (record, compact helpers)."""
    pe, pr, pf, pn = run("choupoProps", PROPS, {"system/propsDict": [
        ("T 263.15 K;", f"T {k['Te']} K;"), ("T 308.15 K;", f"T {k['Tc']} K;")]}, keep=("Gao2023_evap.csv", "Gao2023_cond.csv"))
    psat = lambda f: float(pf[f].splitlines()[1].split(",")[1])
    bars = [tenSig(psat("Gao2023_evap.csv")), tenSig(psat("Gao2023_cond.csv"))]
    ce, cr, cf, cn = run("choupoSolve", CYCLE, cycle_edits(bars[0], bars[1], k["eta"], k["SH"], k["SC"]), keep=REPORTS)
    return {"knobs": dict(k), "exitProps": pe, "exitCycle": ce, "extrapolatedLines": pn + cn, "pressuresBar": bars,
            "result": cr, "files": {**pf, **cf}}


def compact(r):
    kp, g = r["result"]["kpis"], r["result"]["globalEnergyBoundary"]
    return {"W": kp["compressor"]["W_shaft_kW"], "Qe": kp["evaporator"]["Q_kW"], "Qc": kp["condenser"]["Q_kW"],
            "TsatE": kp["evaporator"]["Tsat"], "TsatC": kp["condenser"]["Tsat"], "Tout": kp["compressor"]["T_out"],
            "residual_kW": g["residual_kW"], "converged": r["result"]["converged"]}


def build():
    out = {}
    e, r, f, _ = run("choupoSolve", CYCLE, keep=REPORTS)
    out["c776_heatpump_base.json"] = {
        "_comment": "REAL ENGINE OUTPUT of tutorials/steady/power/heatPump01_ammonia_cycle (1 kg/s) run natively by "
                    "bin/curate/c776_heatpump_fixtures.py with no override; the result keys and report files the page reads, "
                    "unedited.  Do not edit; --check re-runs.", "exit": e, "result": r, "files": f}
    runs = {}
    for name, ov in NAMED.items():
        rec = chained({**DECLARED, **ov})
        rec.pop("knobs"), rec.pop("exitProps"), rec.pop("exitCycle")
        runs[name] = {"knobs": {**DECLARED, **ov}, "exitProps": 0, "exitCycle": 0, **{k: rec[k] for k in ("extrapolatedLines", "pressuresBar", "result", "files")}}
    out["c776_heatpump_runs.json"] = {
        "_comment": "REAL ENGINE OUTPUT (native choupoProps then choupoSolve, 1 kg/s) written by bin/curate/c776_heatpump_fixtures.py: "
                    "each named run is the props case tutorials/props/thermo/refEoS03_ammonia_dome with the two saturation "
                    "temperatures written into its `evap` and `cond` T lines, then tutorials/steady/power/heatPump01_ammonia_cycle "
                    "with the two saturation pressures (bar, 10 significant digits) written into the valve P and the compressor "
                    "P_out, the efficiency, and `superheat <dT> K` / `subcool <dT> K` in place of the outletState words; exactly "
                    "the overrides of heatPumpCycleFacts.ts.  Files kept: the two saturation rows and the stream and ledger "
                    "reports the page reads.  Do not edit; --check re-runs.", "runs": runs}
    corners = []
    for Te, Tc, eta, SH, SC in itertools.product((240.0, 283.15), (298.15, 343.15), (0.6, 1.0), (0, 10), (0, 10)):
        rec = chained({"Te": Te, "Tc": Tc, "eta": eta, "SH": SH, "SC": SC})
        corners.append({"knobs": rec["knobs"], "exitProps": rec["exitProps"], "exitCycle": rec["exitCycle"],
                        "extrapolatedLines": rec["extrapolatedLines"], "pressuresBar": rec["pressuresBar"], "compact": compact(rec)})
    out["c776_heatpump_corners.json"] = {
        "_comment": "REAL ENGINE OUTPUT (native, 1 kg/s) written by bin/curate/c776_heatpump_fixtures.py: the 32 corners of the "
                    "knob domain of the chapter (evaporating 240 / 283.15 K, condensing 298.15 / 343.15 K, eta 0.60 / 1.00, "
                    "superheat 0 / 10 K, subcooling 0 / 10 K), each a props run then a cycle run through the overrides of "
                    "heatPumpCycleFacts.ts.  `extrapolatedLines` counts the engine's EXTRAPOLATED lines of both logs.  "
                    "The README table of heatPump01_ammonia_cycle is rendered from it by this script's --readme.", "corners": corners}
    e, r, f, _ = run("choupoSolve", WATER, keep=("reports/balances/globalEnergyBoundary.csv", "reports/streams/streamTable.csv"))
    out["c776_coldfromheat_water.json"] = {
        "_comment": "Recorded native run of steady/power/heatPump02_water_vacuum_cycle (1 kg/s, choupoSolve) written by "
                    "bin/curate/c776_heatpump_fixtures.py: the result block of the log and two report files, read by "
                    "gui/tests/coldFromHeat.test.ts.  Real engine output.  Do not edit; --check re-runs.", "exit": e, "result": r, "files": f}
    return {k: json.dumps(v, indent=1) + "\n" for k, v in out.items()}


def readme_table(corners):
    rows = []
    for c in corners:
        k, m = c["knobs"], c["compact"]
        eta = f"{k['eta']:.2f}"
        rows.append(f"| {k['Te']:g} | {k['Tc']:g} | {eta} | {k['SH']} | {k['SC']} | {m['Tout']:.1f} | {m['W']:.1f} | {m['Qe']:.1f} | "
                    f"{m['Qe'] / m['W']:.3f} | {m['TsatE'] / (m['TsatC'] - m['TsatE']):.3f} |")
    return rows


def sync_readme(corners, write):
    p = CYCLE / "README.md"
    lines = p.read_text().split("\n")
    idx = [i for i, ln in enumerate(lines) if re.match(r"\| (240|283\.15) \| (298\.15|343\.15) \| (0\.60|1\.00) \| \d+ \| \d+ \|", ln)]
    if len(idx) != 32:
        sys.exit(f"the README of {CYCLE.name} holds {len(idx)} corner rows, not 32")
    new = readme_table(corners)
    ok = all(lines[i] == new[j] for j, i in enumerate(idx))
    if write:
        for j, i in enumerate(idx):
            lines[i] = new[j]
        p.write_text("\n".join(lines))
    return ok


if __name__ == "__main__":
    new = build()
    corners = json.loads(new["c776_heatpump_corners.json"])["corners"]
    if "--check" in sys.argv:
        bad = [n for n, t in new.items() if not (FX / n).exists() or (FX / n).read_text() != t]
        if not sync_readme(corners, False):
            bad.append("heatPump01 README corner table")
        print("c776_heatpump_fixtures: " + ("OK" if not bad else "differs from a fresh run: " + ", ".join(bad)))
        sys.exit(1 if bad else 0)
    for n, t in new.items():
        (FX / n).write_text(t)
    sync_readme(corners, True)
    print("wrote " + ", ".join(new) + " and the corner table of the heatPump01 README")
