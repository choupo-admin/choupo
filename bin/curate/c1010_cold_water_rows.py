#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1010_cold_water_rows -- writes gui/src/ui/methods/coldWaterTable.json from native runs.

    bin/curate/c1010_cold_water_rows.py           run (needs built choupoSolve and choupoProps) and write the table
    bin/curate/c1010_cold_water_rows.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (C1010, the glass heat pump of the chapter `cold-from-heat`).
One vapor-compression cycle at 1 kg/s and isentropic efficiency 0.75 for each
pair of an evaporating and a condensing temperature of the two lists below, on
two fluids: water (tutorials/steady/power/heatPump02_water_vacuum_cycle) and
ammonia (heatPump01_ammonia_cycle).  The two temperatures become two pressures
in a run of a properties case, on the same surface the cycle uses: the
saturation operation of steam04_rankine_dome for water, refEoS03_ammonia_dome
for ammonia.  Then the two pressures are written into the cycle.  Runs are on
scratch copies.

A row keeps the engine's own numbers, eight significant digits: the four
streams of the loop and the KPIs the page reads, in the shape of a run result,
so the page reads them with the functions it uses on a live run.  Nothing is
computed here.

THE RECORDER REFUSES A ROW when a run does not exit 0, when the evaporator or
the condenser prints a saturation temperature more than 1e-3 K from the one
asked for, or when the first law of the loop does not close to 1e-6 of the heat
rejected.
"""
import json, sys

from c776_heatpump_fixtures import PROPS, ROOT, WATER, chained, run, tenSig

OUT = ROOT / "gui/src/ui/methods/coldWaterTable.json"
DOME = ROOT / "tutorials/props/steam/steam04_rankine_dome"
EVAPORATING = [278.15, 283.15, 288.15, 293.15]
CONDENSING = [303.15, 308.15, 313.15, 318.15]
STREAMS = ("liquidHP", "twoPhaseLP", "vapourLP", "vapourHP")
KPIS = {
    "expansionValve": ("vf", "x_mass_out", "rho_out", "rho_V_out", "rho_L_out"),
    "evaporator": ("Q_kW", "Q_latent_kW", "Q_sensible_kW", "Tsat", "vf_in", "vf_out"),
    "compressor": ("W_shaft_kW", "T_in", "T_out", "T_out_isen", "ratio", "eta_isen"),
    "condenser": ("Q_kW", "Q_latent_kW", "Q_sensible_kW", "Tsat", "T_in", "T_out"),
}


def sig8(v):
    """Eight significant digits; a round-off zero (a sensible duty of 1e-13 kW) is written as zero."""
    return 0.0 if abs(v) < 1e-9 else float(f"{v:.8g}")


def psat_water(T):
    """Saturation pressure of water, Pa: the first point of the case's `plateau` operation with its pair at T."""
    code, _, files, _ = run("choupoProps", DOME, {"system/propsDict": [
        ("from 568.159121 K;", f"from {T} K;"), ("to   568.159122 K;", f"to   {T + 1e-6:.6f} K;")]}, keep=("plateau.csv",))
    if code != 0 or "plateau.csv" not in files:
        sys.exit(f"c1010_cold_water_rows: no saturation row of water at {T} K (exit {code})")
    head, first = [ln.split(",") for ln in files["plateau.csv"].splitlines()[:2]]
    row = {k.strip(): float(v) for k, v in zip(head, first)}
    key = next(k for k in row if k.lower().startswith("psat"))
    return row[key]


def water(Te, Tc, p):
    lo, hi = tenSig(p[Te]), tenSig(p[Tc])
    s = (WATER / "system/flowsheetDict").read_text()
    head, sep, pump = s.partition("name        liquidPump;")
    if not sep:
        sys.exit("heatPump02 has no liquidPump: update this recorder")
    #  the open pump line keeps the pressures of its case: `P_out` is edited where it is the compressor's
    new = head.replace("P 872.5748611 Pa;", f"P {lo} bar;", 1)
    k = new.rindex("P_out 7384.427487 Pa;")
    new = new[:k] + f"P_out {hi} bar;" + new[k + len("P_out 7384.427487 Pa;"):]
    code, res, _, _ = run("choupoSolve", WATER, {"system/flowsheetDict": [(s, new + sep + pump)]})
    return code, res


def row(fluid, Te, Tc, code, res):
    def refuse(why):
        sys.exit(f"c1010_cold_water_rows REFUSES {fluid} {Te}/{Tc} K: {why}")
    if code != 0 or "kpis" not in res:
        refuse(f"exit {code}")
    k = res["kpis"]
    if abs(k["evaporator"]["Tsat"] - Te) > 1e-3 or abs(k["condenser"]["Tsat"] - Tc) > 1e-3:
        refuse(f"saturation temperatures {k['evaporator']['Tsat']}, {k['condenser']['Tsat']}")
    q = k["evaporator"]["Q_kW"] + k["compressor"]["W_shaft_kW"] + k["condenser"]["Q_kW"]
    if abs(q) > 1e-6 * abs(k["condenser"]["Q_kW"]):
        refuse(f"first law of the loop: {q} kW")
    by = res["streams"]
    return {"fluid": fluid, "Te": Te, "Tc": Tc, "run": {
        "streams": [{"name": n, **{f: sig8(by[n][f]) for f in ("T", "P", "vf", "H_kW", "F_mass")}} for n in STREAMS],
        "kpis": {u: {f: sig8(k[u][f]) for f in keys} for u, keys in KPIS.items()}}}


def build():
    p = {T: psat_water(T) for T in EVAPORATING + CONDENSING}
    rows = []
    for Te in EVAPORATING:
        for Tc in CONDENSING:
            rows.append(row("water", Te, Tc, *water(Te, Tc, p)))
            r = chained({"Te": Te, "Tc": Tc, "eta": 0.75, "SH": 0, "SC": 0})
            rows.append(row("ammonia", Te, Tc, r["exitProps"] or r["exitCycle"], r["result"]))
    out = {"_comment": "RECORDED native runs by bin/curate/c1010_cold_water_rows.py; --check re-runs. Do not edit.",
           "what": "one cycle at 1 kg/s and isentropic efficiency 0.75 on water and on ammonia for each pair of an evaporating and a condensing temperature (K)",
           "cases": {"water": "steady/power/heatPump02_water_vacuum_cycle", "ammonia": "steady/power/heatPump01_ammonia_cycle"},
           "evaporating": EVAPORATING, "condensing": CONDENSING}
    body = ",\n".join("  " + json.dumps(r) for r in rows)
    return json.dumps(out, indent=1)[:-2] + ',\n "rows": [\n' + body + "\n ]\n}\n"


if __name__ == "__main__":
    text = build()
    if "--check" in sys.argv:
        same = OUT.exists() and OUT.read_text() == text
        print("c1010_cold_water_rows: " + ("OK, 32 runs equal the table" if same else "coldWaterTable.json differs from a fresh run"))
        sys.exit(0 if same else 1)
    OUT.write_text(text)
    print(f"wrote {OUT.relative_to(ROOT)}")
