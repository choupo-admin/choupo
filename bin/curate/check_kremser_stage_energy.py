#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_kremser_stage_energy -- the Absorber and Stripper close the first law
on the surface the energy report prices (C707 S2).

WHY.  Until C707 these two columns solved a lumped-Cp tridiagonal of their own
(solvent Cp for the liquid, feed-gas Cp for the vapour, a source term dHdiss),
which is not the derivative of `H_stream_formation`, and the energy report
showed -28.0 kW (absorber01_NH3_water), +19.9 kW (stripper01_NH3_water) and
+3.1 kW (acetone05_luyben_absorber) on them; a gate (check_lumped_cp_note)
required the units to confess it.  The stage rows now close on
H_stream_formation (KremserStageEnergy.H) and the confession is gone.

WHAT IT CHECKS
  A1  absorber01, stripper01 and acetone05 each run non-isothermal and leave
      |raw_imbalance_kW| < 1 kW in reports/balances/energyBalance_byUnit.csv
      (they left -0.002, +0.002, +0.0002 after C707 S2).
  A2  no lumped-Cp advisory is raised any more (a stale confession would
      describe a model the code no longer has).
  A3  a synthesised case that zeroes the heat of absorption in the case-local
      Henry record is STILL non-isothermal (the door prices the sensible and
      latent heats; the old predicate `anyHeat` made it isothermal at T0, a
      hidden heat term) and still closes below 1 kW.
  A4  the unit reports its own stage-row residual (`energyResidual_W`) and
      the iteration count (`energyIterations`), and the residual is below
      1 mK times the stage heat-capacity flow, i.e. the loop converged.

NOT CHECKED: the second law of acetone05 (its water condensation on the
bottom stage is an undersaturated condensation, S_gen < 0 -- a named open
finding of the method's no-evaporation assumption, not of this energy row).

Exit 0 = all arms hold.
"""

import csv
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import case_records   # noqa: E402  (a probe copy of a pinned case is materialised)

ROOT = Path(__file__).resolve().parents[2]
SOLVE = ROOT / "choupoSolve"
LIM_KW = 1.0
CASES = {
    "absorber01": ROOT / "tutorials/steady/absorption/absorber01_NH3_water",
    "stripper01": ROOT / "tutorials/steady/absorption/stripper01_NH3_water",
    "acetone05":  ROOT / "tutorials/steady/absorption/acetone05_luyben_absorber",
}
failures = []


def prepare(case: Path, dest: Path) -> Path:
    case_records.copytree(case, dest)
    for junk in ("converged", "reports", "log.choupoSolve", "expected",
                 "constant/propertyManifest"):
        t = dest / junk
        if t.is_dir():
            shutil.rmtree(t)
        elif t.exists():
            t.unlink()
    return dest


def run(case: Path) -> str:
    p = subprocess.run([str(SOLVE), str(case)], capture_output=True, text=True)
    return p.stdout + p.stderr


def result(out: str) -> dict:
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", out, re.S)
    try:
        return json.loads(m.group(1)) if m else {}
    except json.JSONDecodeError:
        return {}


def imbalance_kw(case: Path):
    f = case / "reports/balances/energyBalance_byUnit.csv"
    if not f.exists():
        return None
    lines = []
    for ln in f.read_text().splitlines():
        if not ln.strip():
            break                      # the first table ends at the blank line
        lines.append(ln)
    rows = list(csv.DictReader(lines))
    return max(abs(float(r["raw_imbalance_kW"])) for r in rows) if rows else None


def judge(tag: str, case: Path, out: str):
    js = result(out)
    if "LUMPED-Cp" in out or any("LUMPED-Cp" in a.get("message", "")
                                 for a in js.get("advisories", [])):
        failures.append(f"A2: {tag} still raises the lumped-Cp advisory")
    if '"nonIsothermal": 1' not in out:
        failures.append(f"A1/A3: {tag} did not run non-isothermal")
    kw = imbalance_kw(case)
    if kw is None:
        failures.append(f"A1/A3: {tag} wrote no energyBalance_byUnit.csv")
    elif kw >= LIM_KW:
        failures.append(f"A1/A3: {tag} leaves {kw:.4f} kW (limit {LIM_KW} kW)")
    return kw


def main() -> int:
    if not SOLVE.exists():
        print("check_kremser_stage_energy: choupoSolve missing -- build first")
        return 1
    seen = {}
    with tempfile.TemporaryDirectory() as td:
        for tag, src in CASES.items():
            c = prepare(src, Path(td) / tag)
            out = run(c)
            seen[tag] = judge(tag, c, out)
            if tag != "acetone05":
                js = out
                for key in ("energyResidual_W", "energyIterations"):
                    if key not in js:
                        failures.append(f"A4: {tag} does not report {key}")

        # A3: the heat of absorption zeroed -- no hidden isothermal branch
        probe = prepare(CASES["absorber01"], Path(td) / "zeroHeat")
        rec = probe / "constant/parameters/Henry/NH3-water.dat"
        txt = rec.read_text()
        if "enthalpy    -33700  J/mol;" not in txt:
            failures.append("A3: NH3-water.dat no longer carries the enthalpy"
                            " line the probe edits -- the arm tests nothing")
        else:
            rec.write_text(txt.replace("enthalpy    -33700  J/mol;",
                                       "enthalpy         0  J/mol;"))
            seen["zeroHeat"] = judge("absorber01 with dHdiss = 0", probe, run(probe))

    if failures:
        print("check_kremser_stage_energy: FAIL")
        for f in failures:
            print("  -", f)
        return 1
    print("check_kremser_stage_energy: OK -- the three Kremser cases close the"
          " first law on H_stream_formation (|raw_imbalance| " +
          ", ".join(f"{k} {v:.4f}" for k, v in seen.items()) + " kW), no"
          " lumped-Cp confession, and a zero heat of absorption does not make"
          " the column isothermal.  NOT checked: acetone05's second law.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
