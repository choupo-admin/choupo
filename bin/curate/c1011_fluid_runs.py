#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1011_fluid_runs -- writes gui/src/ui/methods/refrigerantCyclesTable.json from native runs.

    bin/curate/c1011_fluid_runs.py           run (needs a built choupoSolve) and write the table
    bin/curate/c1011_fluid_runs.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (C1011 slices L2/L3).  One run of each working-fluid case
tutorials/steady/power/refrigerantNN_* (the four-unit cycle of heatPump01 with
another fluid) and of heatPump01 itself, on scratch copies.  Every number of a
row is a KPI, a stream or a ledger row of THAT run; the one quotient formed
here is the volumetric heating capacity (heat delivered per cubic metre of
suction vapour), formed once and marked `page` on screen (design R9).

THE RECORDER REFUSES A ROW (design R8) when: the run does not exit 0; a
pure-fluid saturation temperature of the valve's outlet, of the evaporator and
of the declared temperature differ by more than 1e-3 K; a ledger row is
negative; an advisory says a stream is priced on the wrong side of its
saturation line; the loop's first law or the element or energy law does not
hold.

It also records the engine's answer when the gas cooler of the 80 bar
carbon dioxide case is asked to condense (a scratch edit, the tracked case is
not touched).

The binary: ./choupoSolve of this tree when built, else $CHOUPO_BIN/choupoSolve.
"""
import csv, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
POWER = ROOT / "tutorials/steady/power"
OUT = ROOT / "gui/src/ui/methods/refrigerantCyclesTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

# id, case, component record, designation (ISO 817 number), chemical name, declared cold and hot temperatures (K), kind
ROWS = [
    ("ammonia-reference", "heatPump01_ammonia_cycle", "NH3", "R-717", "ammonia", 263.15, 308.15, "condensing"),
    ("ammonia", "refrigerant01_ammonia_cubic", "NH3", "R-717", "ammonia", 263.15, 308.15, "condensing"),
    ("propane", "refrigerant02_propane", "propane", "R-290", "propane", 263.15, 308.15, "condensing"),
    ("propene", "refrigerant03_propene", "propylene", "R-1270", "propene", 263.15, 308.15, "condensing"),
    ("isobutane", "refrigerant04_isobutane", "isoButane", "R-600a", "isobutane", 263.15, 308.15, "condensing"),
    ("butane", "refrigerant05_butane", "nButane", "R-600", "butane", 263.15, 308.15, "condensing"),
    ("dimethyl-ether", "refrigerant06_dimethylEther", "dimethylEther", "RE170", "dimethyl ether", 263.15, 308.15, "condensing"),
    ("r134a", "refrigerant07_R134a", "R134a", "R-134a", "1,1,1,2-tetrafluoroethane", 263.15, 308.15, "condensing"),
    ("r32", "refrigerant08_R32", "R32", "R-32", "difluoromethane", 263.15, 308.15, "condensing"),
    ("r1234yf", "refrigerant09_R1234yf", "R1234yf", "R-1234yf", "2,3,3,3-tetrafluoropropene", 263.15, 308.15, "condensing"),
    ("r1234ze", "refrigerant10_R1234zeE", "R1234zeE", "R-1234ze(E)", "trans-1,3,3,3-tetrafluoropropene", 263.15, 308.15, "condensing"),
    ("co2-subcritical", "refrigerant11_co2_subcritical", "CO2", "R-744", "carbon dioxide", 263.15, 298.15, "condensing"),
    ("co2-80", "refrigerant12_co2_transcritical_80bar", "CO2", "R-744", "carbon dioxide", 263.15, 308.15, "transcritical"),
    ("co2-90", "refrigerant13_co2_transcritical_90bar", "CO2", "R-744", "carbon dioxide", 263.15, 308.15, "transcritical"),
    ("co2-100", "refrigerant14_co2_transcritical_100bar", "CO2", "R-744", "carbon dioxide", 263.15, 308.15, "transcritical"),
]
SKIP = shutil.ignore_patterns("converged", "reports", "postProcessing", "expected", "README.md")
SATURATION_SIDE = re.compile(r"(BELOW|ABOVE) its (dew|bubble) point")


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def block(log, unit):
    m = re.search(r'"%s": (\{ "F"[^{}]*\})' % unit, log)
    if not m:
        sys.exit("no kpi block of unit %s in the run output" % unit)
    return json.loads(m.group(1))


def record_of(comp):
    s = (ROOT / "data/standards/components" / (comp + ".dat")).read_text()
    mw = re.search(r"^MW\s+([0-9.]+)\s*;", s, re.M)
    tc = re.search(r"^Tc\s+([0-9.]+)\s*;", s, re.M)
    st = re.search(r"^reviewStatus\s+(\w+)\s*;", s, re.M)
    if not mw or not tc:
        sys.exit("no MW or Tc line in the record of " + comp)
    return float(mw.group(1)), float(tc.group(1)), (st.group(1) if st else "not declared")


def run_in(case, edit=None):
    tmp = Path(tempfile.mkdtemp(prefix="c1011_"))
    dst = tmp / case
    shutil.copytree(POWER / case, dst, ignore=SKIP)
    if edit:
        edit(dst)
    p = subprocess.run([str(binary())], cwd=dst, env=ENV, capture_output=True, text=True)
    return tmp, dst, p


def row(rid, case, comp, designation, name, Te, Tc, kind):
    tmp, dst, p = run_in(case)
    log = p.stdout + p.stderr

    def refuse(why):
        sys.exit("c1011_fluid_runs REFUSES %s (%s): %s" % (rid, case, why))

    if p.returncode != 0:
        refuse("exit %d: %s" % (p.returncode, log[-300:]))
    if SATURATION_SIDE.search(log):
        refuse("an advisory names the saturation branch")
    hot = "gasCooler" if kind == "transcritical" else "condenser"
    valve, evap, comp_, cond = block(log, "expansionValve"), block(log, "evaporator"), block(log, "compressor"), block(log, hot)
    if abs(evap["Tsat"] - Te) > 1e-3 or abs(valve["T_out"] - evap["Tsat"]) > 1e-3:
        refuse("valve %r, evaporator Tsat %r, declared %r" % (valve["T_out"], evap["Tsat"], Te))
    if kind == "condensing" and abs(cond["Tsat"] - Tc) > 1e-3:
        refuse("condenser Tsat %r, declared %r" % (cond["Tsat"], Tc))
    if kind == "transcritical" and abs(cond["T_out"] - Tc) > 1e-6:
        refuse("cooler outlet %r, declared %r" % (cond["T_out"], Tc))
    W, Qe, Qc = comp_["W_shaft_kW"], evap["Q_kW"], cond["Q_kW"]
    if abs(W + Qe + Qc) > 1e-4 * abs(Qc):
        refuse("first law of the loop: W+Qe+Qc = %r" % (W + Qe + Qc))
    with open(dst / "reports/balances/exergyBalance_byUnit.csv") as f:
        ledger = {r["unit"]: float(r["Ex_destroyed_kW"]) for r in csv.DictReader(f) if r["unit"] != "PLANT"}
    if min(ledger.values()) < -1e-9 * W:
        refuse("a negative ledger row: %r" % ledger)
    with open(dst / "reports/laws/summary.csv") as f:
        laws = {r["law"]: r["verdict"] for r in csv.DictReader(f)}
    if laws.get("elements") != "HOLDS" or laws.get("energy") != "HOLDS":
        refuse("laws: %r" % laws)
    mw, tc_crit, status = record_of(comp)
    rho = valve["rho_V_out"]                     # saturated suction: the evaporator leaves saturated vapour at this pressure
    Qh = -Qc
    thermo = (dst / "constant/thermoPhysPropDict").read_text()
    surface = "Span-Wagner reference equation" if "SpanWagner1996" in thermo else (
        "Gao reference equation" if "Gao2023" in thermo else "Peng-Robinson")
    out = {
        "id": rid, "case": "steady/power/" + case, "kind": kind, "designation": designation, "name": name,
        "surface": surface, "reviewStatus": status, "molarMass": mw, "criticalT": tc_crit,
        "T_cold": Te, "T_hot": Tc,
        "P_low_Pa": comp_["P_in"], "P_high_Pa": comp_["P_out"], "pressureRatio": comp_["ratio"],
        "T_discharge": comp_["T_out"], "T_isentropic": comp_["T_out_isen"],
        "vf_isentropic": comp_["vf_out_isen"],
        "isentropeInDome": bool(comp_["vf_out_isen"] < 1.0),
        "massFlow_kgs": valve["massFlow"], "firstLaw_kW": W + Qe + Qc, "W_kW": W, "Q_evap_kW": Qe, "Q_hot_kW": Qh,
        "Q_sensible_hot_kW": -cond["Q_sensible_kW"], "vf_valve": valve["vf"], "rho_suction": rho,
        "vhc_kJ_m3": Qh * rho / valve["massFlow"],
        "destroyed_kW": {k: ledger[k] for k in ("expansionValve", "evaporator", "compressor", hot)},
    }
    shutil.rmtree(tmp, ignore_errors=True)
    return out


def condense_answer():
    case = "refrigerant12_co2_transcritical_80bar"

    def edit(dst):
        f = dst / "system/flowsheetDict"
        s = f.read_text()
        new, n = re.subn(r"outletT 308\.15 K;", "outletState saturatedLiquid;", s)
        if n != 1:
            sys.exit("the gas cooler line of %s changed" % case)
        f.write_text(new)

    tmp, _dst, p = run_in(case, edit)
    shutil.rmtree(tmp, ignore_errors=True)
    m = re.search(r"the dominant component CO2 has no saturation dome at 80 bar \([^)]*?(?:\([^)]*\))?[^)]*\)", p.stdout + p.stderr)
    if p.returncode == 0 or not m:
        sys.exit("c1011_fluid_runs: the condensing request at 80 bar did not stop with the engine sentence")
    err = next(l for l in (p.stdout + p.stderr).splitlines() if "ERROR" in l or "no saturation dome" in l)
    return {"case": "steady/power/" + case, "asked": "outletState saturatedLiquid", "exit": p.returncode,
            "sentence": m.group(0)}


def build():
    data = {"_comment": "RECORDED native runs by bin/curate/c1011_fluid_runs.py; --check re-runs. Do not edit.",
            "what": "one cycle of each working fluid at evaporation 263.15 K and heat rejection 308.15 K (carbon dioxide "
                    "also below its critical temperature at 298.15 K), 1 kg/s, compressor isentropic efficiency 0.75",
            "rows": [row(*r) for r in ROWS], "condenseAnswer": condense_answer()}
    return json.dumps(data, indent=1) + "\n"


def main(argv):
    text = build()
    if "--check" in argv:
        if (OUT.read_text() if OUT.exists() else "") != text:
            print("c1011_fluid_runs: %s is stale; run bin/curate/c1011_fluid_runs.py" % OUT.relative_to(ROOT))
            return 1
        print("c1011_fluid_runs: OK")
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
