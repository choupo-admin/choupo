#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1092_uf_knee_rows -- writes gui/src/ui/methods/experiments/ufKneeTable.json.

The chapter `uf-virtual-lab` (BACKLOG C1092) shows the flux of the ultrafiltration bench at seven
pressures, from below the knee to the plateau, and the polymer at the wall at three of them.

THE ENGINE'S (steady/membranes/membrane31_labstak_below_the_knee)
  flux       `J_w_avg` of the four modules at the seven pressures: sweep_TMP.csv of the case as shipped.
  wall       polymer at the membrane where the solution enters the module, c_b (1 + Gamma) of the first
             node of the published profile.  The sweep publishes the profile of one point only, so the
             case is run again at each pressure without its sweep; the fluxes must be the sweep's.

  python3 bin/curate/c1092_uf_knee_rows.py            write the table (8 runs, a few seconds)
  python3 bin/curate/c1092_uf_knee_rows.py --check    run again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REL = "steady/membranes/membrane31_labstak_below_the_knee"
CASE = ROOT / "tutorials" / REL
OUT = ROOT / "gui/src/ui/methods/experiments/ufKneeTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
LMH, BAR = 3.6e6, 1e5
SOLUTIONS = (("water", 0, "modWater"), ("PEG5", 5, "modPEG5"), ("PEG20", 20, "modPEG20"), ("PEG80", 80, "modPEG80"))


def r6(v):
    return float("%.6g" % v)


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return str(c.resolve())
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def number(file, pattern):
    m = set(re.findall(pattern, (CASE / file).read_text(), re.M))
    if len(m) != 1:
        sys.exit(f"{file}: {pattern!r} gives {sorted(m)}, one value expected")
    return float(m.pop())


def run(edit=None):
    """The case in a temporary folder: its result and its sweep table."""
    with tempfile.TemporaryDirectory(prefix="c1092_") as tmp:
        case = Path(tmp) / "case"
        shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("expected*", "postProcessing", "sweep_TMP.csv"))
        if edit:
            edit(case)
        p = subprocess.run([binary(), "."], cwd=case, env=ENV, capture_output=True, text=True)
        if p.returncode != 0 or BEGIN not in p.stdout:
            sys.exit(f"{REL}: rc {p.returncode}: {(p.stdout + p.stderr)[-900:]}")
        res = json.loads(p.stdout[p.stdout.index(BEGIN) + len(BEGIN):p.stdout.index(END)], strict=False)
        table = case / "sweep_TMP.csv"
        return res, list(csv.DictReader(table.open())) if table.exists() else None


def at(permeate_Pa):
    def edit(case):
        (case / "system/outerDict").unlink()
        fs = case / "system/flowsheetDict"
        text, n = re.subn(r"P_permeate(\s+)[0-9.]+ bar;", lambda m: f"P_permeate{m.group(1)}{permeate_Pa / BAR:.6f} bar;", fs.read_text())
        if n != len(SOLUTIONS):
            sys.exit(f"flowsheetDict: {n} permeate pressures, {len(SOLUTIONS)} expected")
        fs.write_text(text)
    return run(edit)[0]


def first(value, name):
    """The first node of the profile `name`, wherever the result publishes it for one unit."""
    if isinstance(value, dict):
        if isinstance(value.get(name), list):
            return value[name][0]
        for v in value.values():
            got = first(v, name)
            if got is not None:
                return got
    if isinstance(value, list):
        for v in value:
            got = first(v, name)
            if got is not None:
                return got
    return None


def build():
    mw = number("constant/components/PEG20000.dat", r"^MW\s+([0-9.]+)")
    feed = {float(re.search(r"^P\s+([0-9.]+)\s*Pa;", (CASE / f"0/{s}").read_text(), re.M).group(1)) for s in ("feedWater", "feedPEG5", "feedPEG20", "feedPEG80")}
    if len(feed) != 1:
        sys.exit(f"the four feeds stand at {sorted(feed)} Pa, one pressure expected")
    feed = feed.pop()
    _, rows = run()
    if any(r["status"] != "converged" for r in rows):
        sys.exit("a point of the sweep did not converge")
    permeate = [float(r["units[0].operation.P_permeate"]) for r in rows]
    singles = [at(p) for p in permeate]
    out = []
    for sid, c, unit in SOLUTIONS:
        J = [r6(float(r[f"{unit}.J_w_avg"]) * LMH) for r in rows]
        for a, s in zip(J, singles):
            if abs(a / (s["kpis"][unit]["J_w_avg"] * LMH) - 1) > 1e-5:
                sys.exit(f"{unit}: the sweep and the single run give two fluxes")
        wall = None
        if c:
            prof = [s["profiles"][unit] for s in singles]
            wall = [r6(first(p, "c_b_PEG20000") * mw * (1 + first(p, "Gamma_PEG20000"))) for p in prof]
        out.append({"id": sid, "c_PEG_gL": c, "J_LMH": J, "wall_gL": wall})
    return {
        "_comment": "RECORDED native runs by bin/curate/c1092_uf_knee_rows.py; --check re-runs. Do not edit.",
        "case": REL,
        "tmp_bar": [r6((feed - p) / BAR) for p in permeate],
        "k_film_ms": number("system/flowsheetDict", r"^\s*k_film\s+([0-9.eE+-]+);"),
        "c_gel_gL": number("system/flowsheetDict", r"^\s*c_gel\s+([0-9.]+);"),
        "A_w_ms_per_bar": number("constant/assets/UF10_labstak.dat", r"^A_w\s+([0-9.eE+-]+)"),
        "solutions": out,
    }


def differs(a, b, where=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [d for k in sorted(set(a) | set(b)) for d in differs(a.get(k), b.get(k), f"{where}.{k}")]
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{where}: {len(a)} entries against {len(b)}"]
        return [d for i, (x, y) in enumerate(zip(a, b)) for d in differs(x, y, f"{where}[{i}]")]
    if isinstance(a, float) and isinstance(b, (int, float)) or isinstance(b, float) and isinstance(a, int):
        return [] if abs(a - b) <= 1e-5 * max(abs(a), abs(b)) else [f"{where}: {a} against {b}"]
    return [] if a == b else [f"{where}: {a!r} against {b!r}"]


def main():
    new = json.loads(json.dumps(build()))
    if "--check" in sys.argv[1:]:
        bad = differs(json.loads(OUT.read_text()), new)
        print("c1092_uf_knee_rows: " + ("OK, %d fluxes re-run" % sum(len(s["J_LMH"]) for s in new["solutions"]) if not bad else "FAILED\n  " + "\n  ".join(bad)))
        return 1 if bad else 0
    text = json.dumps(new, indent=1, ensure_ascii=False)
    text = re.sub(r"\[\s+([-0-9.e+,\s]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    OUT.write_text(text + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
