#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_regeneration_runs -- writes gui/src/case/waterRegeneration.json (BACKLOG C1012, request E10).

    bin/curate/c1012_regeneration_runs.py           run the copies, write the file
    bin/curate/c1012_regeneration_runs.py --check   do it again and fail when the file on disk differs

What the regeneration section of the chapter `water-network` reads: SQP runs of scratch copies of
`optim21_water_network_regeneration` (the tracked tree is not touched), each parsed from what the
engine prints.  Per run: the status line, the bill, the flows of the replay at the answer (kmol/h),
the phenol of the streams that carry a limit (parts per million of the stream) and the constraints
that the engine marks active.

  * `starts`    the shipped problem from five starting points.  The fourth ends where the whole outlet of
                B feeds C: the engine's conditions hold there and the bill is higher; the fifth starts
                beside that point, with a tenth of the outlet of B already discharged;
  * `costs`     the cost of treating one kmol, in kmol of fresh water, from the shipped start;
  * `removals`  the declared removal fraction, from the shipped start, 0 being reuse alone;
  * `hand`      the arithmetic the page shows beside them, from the numbers the case declares:
                each kmol treated at the outlet limit of A spares  r x CA / CB  of fresh water.

A run that does not converge is recorded by its status alone, with no bill and no flows.
Needs the built engine of this tree.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/optimisation/optim21_water_network_regeneration"
OUT = ROOT / "gui/src/case/waterRegeneration.json"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (Path(os.environ.get("CHOUPO_BIN") or ROOT) / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
VARS = ("WA", "WB", "WC", "sAB", "sXC", "sBC")
STARTS = [(25, 20, 5, 0.5, 0.5, 0.5), (25, 20, 5, 1.0, 0.5, 0.0), (40, 5, 0, 0.0, 0.3, 0.3), (30, 30, 10, 0.2, 1.0, 1.0), (20, 11, 1, 0.0, 0.0, 0.9)]
COSTS = [0.2, 0.4, 0.55, 0.65, 0.8]
REMOVALS = [0.0, 0.25, 0.5, 0.75, 0.9, 0.99]
FLOWS = ("WA", "WB", "WC", "aB", "aC", "aR", "tR", "removed", "bC", "dB", "oA", "iB", "oB", "iC", "oC")


def sub1(path, pat, new):
    t, n = re.subn(pat, new, path.read_text(), count=1, flags=re.S)
    if n != 1:
        sys.exit(f"c1012_regeneration_runs: {pat!r} not found in {path}")
    path.write_text(t)


def rows(out):
    a = out.rindex("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
    return json.loads(out[a:out.index("<<<Choupo:result-end>>>", a)], strict=False)["streams"]


def go(tmp, start=None, cost=None, removal=None):
    d = Path(tempfile.mkdtemp(dir=tmp)) / CASE.name
    shutil.copytree(CASE, d, ignore=shutil.ignore_patterns("converged", "reports", "*.csv"))
    outer = d / "system/outerDict"
    for name, v in zip(VARS, start or ()):
        path = ("streams.%s.F" if name[0] == "W" else "variables.%s") % name
        sub1(outer, r"(path %s;[^}]*?initial )[\d.]+" % re.escape(path), r"\g<1>%s" % v)
    if cost is not None:
        sub1(outer, r"(kpi aR\.F; weight )[\d.]+", r"\g<1>%s" % cost)
    if removal is not None:
        sub1(d / "system/flowsheetDict", r"(removal \{ phenol )[\d.]+", r"\g<1>%s" % removal)
    p = subprocess.run([str(BIN), str(d)], env=ENV, capture_output=True, text=True, timeout=300)
    out = p.stdout + p.stderr
    if "Optimum (SQP)" not in out:
        sys.exit("c1012_regeneration_runs: no optimum block: " + out[-600:])
    block = out[out.index("Optimum (SQP)"):]
    run = {"status": re.search(r"status:\s+(CONVERGED|STATIONARY, NOT CERTIFIED|stopped)", block).group(1)}
    if run["status"] != "CONVERGED":
        return run
    run["bill"] = float(re.search(r"best objective:\s+(\S+)", block).group(1))
    run["runs"] = int(re.search(r"simulator runs:\s+(\d+)", block).group(1))
    run["active"] = re.findall(r"weightedSum: 3600\*(\w+)\.m_phenol[^\n]*<- ACTIVE", block)
    s = rows(out)
    run["flows"] = {k: round(s[k]["F"] * 3600.0, 6) + 0.0 for k in FLOWS}
    run["ppm"] = {k: round(s[k]["composition"].get("phenol", 0.0) * 1e6, 4) for k in ("oA", "tR", "iB", "oB", "iC", "oC")
                  if s[k]["F"] * 3600.0 > 1e-6}
    run["fresh"] = round(sum(s[k]["F"] for k in ("WA", "WB", "WC")) * 3600.0, 6)
    return run


def hand():
    """The hand route of the case's README, on the declared loads and limits (kmol/h, mole fractions)."""
    load = {k: float(re.search(r"phenol\s+([\d.]+)", (CASE / "0" / ("L" + k)).read_text()).group(1)) for k in "ABC"}
    lim = {m.group(1): float(m.group(2)) * 1e-6 for m in
           re.finditer(r"kpi (\w+)\.m_phenol[^\n]*?,\s*([\d.]+) ppm", (CASE / "system/outerDict").read_text())}
    r = float(re.search(r"removal \{ phenol ([\d.]+)", (CASE / "system/flowsheetDict").read_text()).group(1))
    wa = load["A"] / lim["oA"]
    wb = (load["A"] * (1 - r) + load["B"]) / lim["oB"] - wa
    ic = load["C"] / (lim["oC"] - lim["iC"])
    wc = ic * (1 - lim["iC"] / lim["oB"])
    return {"removal": r, "WA": wa, "WB": wb, "WC": wc, "fresh": wa + wb + wc, "removedLoad": load["A"] * r,
            "spared": r * lim["oA"] / lim["oB"], "limitPpm": {k: v * 1e6 for k, v in lim.items()}, "load": load}


def build():
    with tempfile.TemporaryDirectory(prefix="c1012g_") as tmp:
        data = {
            "_comment": "Written by bin/curate/c1012_regeneration_runs.py: SQP runs of scratch copies of "
                        "optim21_water_network_regeneration, parsed from what the engine prints; `hand` is arithmetic on the "
                        "numbers the case declares.  Flows in kmol/h, contents in mole parts per million; --check does it again.",
            "case": CASE.name,
            "hand": hand(),
            "starts": [dict(go(tmp, start=s), start=dict(zip(VARS, s))) for s in STARTS],
            "costs": [dict(go(tmp, cost=c), cost=c) for c in COSTS],
            "removals": [dict(go(tmp, removal=r), removal=r) for r in REMOVALS],
        }
    return json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        print("c1012_regeneration_runs: OK" if ok else
              "gui/src/case/waterRegeneration.json is stale: bin/curate/c1012_regeneration_runs.py")
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print("wrote", OUT.relative_to(ROOT))
