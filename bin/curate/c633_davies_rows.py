#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c633_davies_rows -- writes gui/src/ui/methods/bjerrumDaviesRecorded.json from ONE native run.

    bin/curate/c633_davies_rows.py           run (needs a built choupoProps) and write the table
    bin/curate/c633_davies_rows.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED.  The engine's activity coefficients of a univalent and a
divalent ion (bicarbonate and carbonate) at four ionic strengths, for
Example 7 of the chapter `bjerrum`.  One run of a scratch COPY of
`tutorials/props/electrolyte/bjerrum01_carbonate_pH` in which the chloride
total of four of its acid beakers is changed (one scalar per beaker) to
0.001, 0.01, 0.1 and 0.5 mol/kg, so the strong acid sets the ionic strength;
the tracked case is not touched.  Each row is what the engine printed for
that beaker: `I`, `gamma_HCO3`, `gamma_CO3`, `pH`, and the temperature the
case declares.  Nothing is computed here.

The defect it removes (C633 criterion 6, items A7 and D3): the page typed
Davies' law with the constant A = 0.51 at 298.15 K, while the engine's
A is a function of temperature (SpeciationSolver::daviesA).

The binary: ./choupoProps of this tree when built, else $CHOUPO_BIN/choupoProps
(the primary checkout).  The catalogue is this tree's (CHOUPO_HOME).
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/props/electrolyte/bjerrum01_carbonate_pH"
OUT = ROOT / "gui/src/ui/methods/bjerrumDaviesRecorded.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
B, E = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

# beaker of the case -> (its chloride line as shipped, the chloride total set here, mol/kg)
BEAKERS = [("acid_1p5", "Cl 0.001500 mol/kg;", "0.001"), ("acid_2p0", "Cl 0.002000 mol/kg;", "0.01"),
           ("acid_3p0", "Cl 0.003000 mol/kg;", "0.1"), ("acid_5p0", "Cl 0.005000 mol/kg;", "0.5")]


def binary():
    for c in (ROOT / "choupoProps", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoProps"):
        if c.exists():
            return c
    sys.exit("no choupoProps: build this tree or set CHOUPO_BIN")


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c633_"))
    dst = tmp / CASE.name
    shutil.copytree(CASE, dst, ignore=shutil.ignore_patterns("postProcessing", "*.csv"))
    f = dst / "system/propsDict"
    s = f.read_text()
    for _, old, new in BEAKERS:
        if s.count(old) != 1:
            sys.exit(f"the beaker line {old!r} of {CASE.name} changed: update this recorder")
        s = s.replace(old, f"Cl {new} mol/kg;")
    m = re.search(r"^\s*T\s+([\d.]+)\s+K;", s, re.M)
    if not m:
        sys.exit("the case declares no temperature T")
    f.write_text(s)
    p = subprocess.run([str(binary())], cwd=dst, env=ENV, capture_output=True, text=True)
    o = p.stdout
    if p.returncode != 0 or B not in o:
        sys.exit(f"run of {CASE.name} failed (rc {p.returncode}): {(o + p.stderr)[-300:]}")
    res = json.loads(o[o.index(B) + len(B):o.index(E)], strict=False)
    ops = {x.get("name"): x.get("diagnostics", {}) for x in res.get("operationResults", [])}
    shutil.rmtree(tmp, ignore_errors=True)
    rows = []
    for name, _, cl in BEAKERS:
        d = ops.get(name)
        if not d or any(k not in d for k in ("I", "gamma_HCO3", "gamma_CO3", "pH")):
            sys.exit(f"beaker {name}: the run printed no I, gamma_HCO3, gamma_CO3 or pH")
        rows.append({"beaker": name, "Cl_molkg": float(cl), "I": d["I"], "gamma_z1": d["gamma_HCO3"],
                     "gamma_z2": d["gamma_CO3"], "pH": d["pH"]})
    data = {"_comment": "RECORDED native run by bin/curate/c633_davies_rows.py; --check re-runs. Do not edit.",
            "case": "props/electrolyte/bjerrum01_carbonate_pH",
            "what": "the chloride total of four acid beakers set to the ionic strengths of Example 7 on a scratch copy; "
                    "gamma_z1 is the engine's gamma_HCO3, gamma_z2 its gamma_CO3",
            "T_K": float(m.group(1)), "rows": rows}
    return json.dumps(data, indent=1) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        print("c633_davies_rows: " + ("OK" if ok else f"{OUT.relative_to(ROOT)} differs from a fresh run"))
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print(f"wrote {OUT.relative_to(ROOT)}")
