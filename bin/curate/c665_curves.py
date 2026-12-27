#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c665_curves -- writes gui/src/case/ordersOfMagnitudeCurves.json from NATIVE runs.

    bin/curate/c665_curves.py           run the sweeps (needs the built choupoSolve) and write the module
    bin/curate/c665_curves.py --check   re-run and fail when the module on disk differs

WHAT IS RECORDED (what no golden row carries: a curve, not a point).  Every point is one run of a shipped case, copied
to a scratch directory with one input changed; the tracked tree is not touched; a failed run writes nothing.
  * the FRICTION FACTOR against the REYNOLDS NUMBER from the pipe unit itself: `pipe01_water_line` (commercial steel,
    eps/D = 4.6e-4) and `pipe09_isothermal_gas_line` (eps/D = 9.2e-4), the feed flow multiplied; the multiplier 1 is the
    case's own golden point (the generator refuses to write when it differs from the `expected` row by more than 1e-4).
  * the PURCHASED COST of a stirred tank against its VOLUME from the costing pass of `process02_with_design`:
    `V_R` of the reactor (flowsheetDict `operation`) with the feed multiplied by the same ratio (the conversion stays the case's) over the correlation's window [0.3, 520] m3; each point is the
    design sheet's `cost` block (purchased cost, K1-K3, the cost index and the year as the engine prints them).
Needs ./choupoSolve of the primary checkout (CHOUPO_BIN) and the catalogue of this tree (CHOUPO_HOME).
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
T = ROOT / "tutorials"
OUT = ROOT / "gui/src/case/ordersOfMagnitudeCurves.json"
def _binary():
    """The engine of THIS tree first; CHOUPO_BIN only for a worktree without a build."""
    cands = [ROOT / "choupoSolve", ROOT / "build" / "linux64Gcc" / "choupoSolve"]
    if os.environ.get("CHOUPO_BIN"):
        cands.append(Path(os.environ["CHOUPO_BIN"]) / "choupoSolve")
    for c in cands:
        if c.exists():
            return c
    sys.exit("c665_curves: no choupoSolve in this tree (build it, or set CHOUPO_BIN)")


BIN = _binary()
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

PIPES = {
    "water": ("steady/hydraulics/pipe01_water_line", [0.01, 0.02, 0.05, 0.1, 0.2, 0.4, 0.7, 1, 1.5, 2.5, 3.5]),
    "gas": ("steady/hydraulics/pipe09_isothermal_gas_line", [0.02, 0.05, 0.1, 0.2, 0.4, 0.7, 1, 1.1]),
}
COST_CASE = "steady/flowsheets/process02_with_design"
BASE_V_R = 0.005   # m3, the case's own reactor volume (flowsheetDict operation)
VOLUMES_M3 = [0.3, 0.5, 1, 2, 5, 10, 20, 50, 100]


def run(case, edit):
    tmp = Path(tempfile.mkdtemp(prefix="c665_"))
    dst = tmp / case.name
    shutil.copytree(case, dst)
    edit(dst)
    p = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit(f"run of {case.name} failed (rc {p.returncode}): {p.stdout[-300:]}")
    return p.stdout, dst


def scale_feed(mult):
    def edit(dst):
        f = dst / "0/feed"
        s = re.sub(r"(\s)([0-9.eE+-]+)( kmol/h)", lambda m: f"{m.group(1)}{float(m.group(2)) * mult!r}{m.group(3)}", f.read_text())
        f.write_text(s)
    return edit


def golden(case, key):
    for ln in (case / "expected").read_text().splitlines():
        p = ln.split()
        if len(p) >= 4 and p[0] == "kpi" and p[1] == "P1" and p[2] == key:
            return float(p[3])
    sys.exit("no golden row " + key)


def pipe_curve(case_rel, mults):
    case = T / case_rel
    pts = []
    for m in mults:
        out, _ = run(case, scale_feed(m))
        row = re.search(r'"P1": \{[^}]*"frictionFactorDarcy": ([0-9.eE+-]+)[^}]*"reynolds": ([0-9.eE+-]+)', out)
        if not row:
            sys.exit(f"{case.name}: no P1 row at multiplier {m}")
        pts.append({"multiplier": m, "Re": float(row.group(2)), "f": float(row.group(1))})
    base = [p for p in pts if p["multiplier"] == 1][0]
    for key, val in (("frictionFactorDarcy", base["f"]), ("reynolds", base["Re"])):
        g = golden(case, key)
        if abs(val - g) > 1e-4 * abs(g):
            sys.exit(f"{case.name}: the multiplier-1 run ({key} {val}) differs from the golden row ({g})")
    rough = re.search(r"roughness\s+([0-9.eE+-]+)\s*m", (case / "system/flowsheetDict").read_text())
    diam = re.search(r"\bD\s+([0-9.eE+-]+)\s*m", (case / "system/flowsheetDict").read_text())
    return {"case": case.name, "relativeRoughness": round(float(rough.group(1)) / float(diam.group(1)), 12), "points": pts}


def cost_curve():
    case = T / COST_CASE
    pts, meta = [], {}
    for v in VOLUMES_M3:
        def edit(dst, v=v):
            f = dst / "system/flowsheetDict"
            s, n = re.subn(r"V_R [0-9.eE+-]+;", f"V_R {v!r};", f.read_text())
            if n != 1:
                sys.exit("V_R not found once")
            f.write_text(s)
            scale_feed(v / BASE_V_R)(dst)   # the feed grows with the volume: the conversion stays that of the case
        out, dst = run(case, edit)
        sheet = (dst / "design/reactor/stirredTank").read_text()
        cost = sheet[sheet.index("\ncost"):]
        g = lambda k: float(re.search(r"\b" + k + r"\s+([0-9.eE+-]+);", cost).group(1))
        pts.append({"S": g("S"), "purchased": g("purchased"), "bareModule": g("bareModule")})
        meta = {"K1": g("K1"), "K2": g("K2"), "K3": g("K3"), "cepci": g("cepci"), "cepci2001": g("cepci2001"),
                "usdToEur": g("usdToEur"), "year": int(g("year")),
                "correlation": re.search(r"correlation\s+(\S+);", cost).group(1), "sizeKey": re.search(r"sizeKey\s+(\S+);", cost).group(1),
                "currency": re.search(r"currency\s+(\S+);", cost).group(1)}
    return {"case": case.name, "unit": "reactor", "equipment": "stirredTank", "sizeUnit": "m3", **meta, "points": pts}


def build():
    data = {"_comment": "RECORDED native runs by bin/curate/c665_curves.py (the curves no golden row carries); --check re-runs.",
            "moody": {k: pipe_curve(*v) for k, v in PIPES.items()}, "cost": cost_curve()}
    return json.dumps(data, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        sys.exit(0 if OUT.exists() and OUT.read_text() == new else 1)
    OUT.write_text(new)
