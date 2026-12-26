#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the volumes a compressor publishes are those of its two streams
(BACKLOG C1011 E2).

THE DEFECT IT WOULD HAVE CAUGHT.  The compressor published no density and no
volumetric flow, so the heat pumped per cubic meter of suction was read from the
VALVE's vapor density: right only while the suction is the saturated vapor the
valve makes, and a superheated suction would have been priced with it.

WHAT IT RUNS: five shipped cases in private copies, with this tree's engine.

WHAT IT CHECKS, per compressor:
  (a) massFlow = F M, and at each end rho Q = massFlow; volumeRatio = Q_out / Q_in;
  (b) air on an ideal gas (compressor01_air): rho = P M / (R T), written here, at
      the suction and at the discharge;
  (c) on the refrigeration cycles the suction IS the saturated vapor the valve
      makes, at the same T and P: rho_in equals the valve's rho_V_out (one
      quantity, one value).

WHAT IT DOES NOT CHECK: that a density is right (the records and the equations
of state have their own gates).
"""
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

ROOT = gatekit.repo
LABEL = "check_compressor_outlet"
AIR = "tutorials/steady/rotating/compressor01_air"
AMMONIA = "tutorials/steady/power/heatPump01_ammonia_cycle"
WATER = "tutorials/steady/power/heatPump02_water_vacuum_cycle"
CUBIC = "tutorials/steady/power/refrigerant01_ammonia_cubic"
ISOBUTANE = "tutorials/steady/power/refrigerant04_isobutane"
SCAN_ROOTS = ("src", AIR, AMMONIA, WATER, CUBIC, ISOBUTANE)
R = 8.314462618
M_AIR = 0.79 * 28.0134 + 0.21 * 31.9988          # g/mol, the case's 79/21 mixture
RESULT = re.compile(r"<<<Choupo:result-begin>>>\n(.*?)<<<Choupo:result-end>>>", re.S)


def ask(rel, edit=None):
    """Run a private copy of `rel`; (exit code, output, result)."""
    with tempfile.TemporaryDirectory(prefix="compressorOutlet.") as d:
        case = Path(d) / Path(rel).name
        shutil.copytree(ROOT / rel, case)
        if edit:
            fd = case / "system" / "flowsheetDict"
            old = fd.read_text()
            new = edit(old)
            if new == old:
                raise SystemExit(f"{LABEL}: the edit of {rel} changed nothing: the arm would judge another run")
            fd.write_text(new)
        code, txt = gatekit.run(gatekit.binary("choupoSolve"), case)
    m = RESULT.findall(txt)
    return code, txt, json.loads(m[-1]) if m else {}


def close(fails, tag, what, got, want, rel):
    if got is None or not abs(got - want) <= rel * abs(want):
        fails.append(f"({tag}) {what} = {got}, want {want:.8g} within {rel:g}")


def volume_arms(fails):
    for rel, unit in ((AIR, "compressor01"), (AMMONIA, "compressor"), (WATER, "compressor"),
                      (CUBIC, "compressor"), (ISOBUTANE, "compressor")):
        name = Path(rel).name
        code, txt, res = ask(rel)
        k = (res.get("kpis") or {}).get(unit) or {}
        if code != 0 or not k:
            fails.append(f"({name}) exit {code}, no KPIs of `{unit}`: {txt[-300:]}")
            continue
        missing = [q for q in ("massFlow", "Q_in", "Q_out", "rho_in", "rho_out", "volumeRatio") if q not in k]
        if missing:
            fails.append(f"(a) {name}: the compressor publishes no {', '.join(missing)}")
            continue
        for end in ("in", "out"):
            close(fails, "a", f"{name} rho_{end} Q_{end}", k[f"rho_{end}"] * k[f"Q_{end}"], k["massFlow"], 1e-9)
        close(fails, "a", f"{name} volumeRatio", k["volumeRatio"], k["Q_out"] / k["Q_in"], 1e-9)
        if rel == AIR:
            close(fails, "a", f"{name} massFlow", k["massFlow"], k["F"] * M_AIR, 1e-5)
            for end in ("in", "out"):
                close(fails, "b", f"{name} rho_{end}", k[f"rho_{end}"],
                      k[f"P_{end}"] * M_AIR / 1000 / (R * k[f"T_{end}"]), 1e-5)
        else:
            close(fails, "c", f"{name} rho_in (the valve's rho_V_out)", k["rho_in"],
                  res["kpis"]["expansionValve"].get("rho_V_out", 0.0), 1e-7)


def main():
    fails = []
    volume_arms(fails)
    if fails:
        print(f"{LABEL}: FAILED")
        for f in fails:
            print("  - " + f)
        return 1
    print(f"{LABEL}: OK -- on five shipped cases a compressor's rho and Q make its mass flow at both ends,"
          " air's densities are P M / (R T), and a cycle's suction density is the valve's saturated vapor's")
    return 0


if __name__ == "__main__":
    sys.exit(main())
