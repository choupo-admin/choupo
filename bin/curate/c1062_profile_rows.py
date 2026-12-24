#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_profile_rows -- writes gui/src/ui/methods/velocityProfileTable.json from native runs.

The chapter `velocity-profile` (BACKLOG C1062) reads here every number that the engine
gives it.  One horizontal tube (40 mm, 500 m, no fittings) carries four liquids at eight
mean velocities, each in a scratch copy of a shipped case of steady/hydraulics:

  glycol   pipe01_water_line with ethyleneGlycol (chemsepEq101 viscosity), 298.15 K
  polymer  pipe04_powerlaw_polymer_solution (Chhabra and Richardson, Example 3.1)
  clay     pipe05_herschelbulkley_clay_slurry (their Example 3.3)
  water    pipe01_water_line, 300 K

The feed is at 40 bar in every copy, so that no run ends below zero pressure (the density
of water moves by 0.07 % from its value at 5 bar; the other three do not move).  Beside them: pipe04, pipe05
and pipe06 unedited, pipe04 in 37 mm, glycol in 25 mm by 10 m, and three refusals (pipe07,
pipe08, the clay at 4 m/s) with their words.

THE ENGINE GIVES WALL QUANTITIES, NOT A PROFILE.  `profiles` is the arithmetic of this
file: the shear stress is tau_w r/R, the case's own flow curve (rows, log-log in
tau - tau_y; Newton's law for glycol) gives the shear rate there, and the velocity is the
sum of the shear rates from the wall inward, integrated in closed form on each segment of
the curve.  The recorder stops unless the area mean of every profile returns the engine's
mean velocity and the velocity of the core its plug velocity.

  python3 bin/curate/c1062_profile_rows.py            write the table (about 45 runs, 1 minute)
  python3 bin/curate/c1062_profile_rows.py --check    run everything again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "tutorials/steady/hydraulics"
OUT = ROOT / "gui/src/ui/methods/velocityProfileTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

D, L, P_IN = 0.04, 500.0, 40.0e5
SPEEDS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1.0, 2.0]
WATER_EXTRA = [0.04, 0.07]                       # water leaves the laminar line between these
POINTS = 100                                     # intervals of r/R in a stored profile
CASE = {"glycol": "pipe01_water_line", "polymer": "pipe04_powerlaw_polymer_solution", "clay": "pipe05_herschelbulkley_clay_slurry", "water": "pipe01_water_line"}
SPECIES = {"glycol": "ethyleneGlycol", "polymer": "polymerSolution", "clay": "claySlurry", "water": "water"}
TEMP = {"glycol": 298.15, "polymer": 298.15, "clay": 298.15, "water": 300.0}
CURVE_FILE = {"polymer": "constant/experiments/powerLawEx31.dat", "clay": "constant/experiments/herschelBulkleyEx33.dat"}


def r7(v):
    return float("%.7g" % v)


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c.resolve()
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def put(text, pattern, new, where):
    out, n = re.subn(pattern, new, text)
    if n != 1:
        sys.exit("%s: `%s` found %d times, not once" % (where, pattern, n))
    return out


class Bench:
    def __init__(self):
        self.exe, self.tmp, self.runs = binary(), Path(tempfile.mkdtemp(prefix="c1062_")), 0

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def copy(self, name):
        case = self.tmp / ("r%03d" % self.runs) / "case"
        shutil.copytree(CASES / name, case, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        return case

    def solve(self, case):
        """KPIs of the one unit, or the engine's words if it refused."""
        p = subprocess.run([str(self.exe), "."], cwd=case, env=ENV, capture_output=True, text=True)
        self.runs += 1
        if p.returncode != 0 or BEGIN not in p.stdout:
            return None, p.stdout + p.stderr
        k = json.loads(p.stdout[p.stdout.index(BEGIN) + len(BEGIN):p.stdout.index(END)])["kpis"]
        return next(iter(k.values())), ""

    def line(self, liquid, v, rho=None, d=D, length=L):
        """The liquid at mean velocity v in a bare horizontal tube.  Without rho the density is asked of the engine first."""
        if rho is None:
            rho = self.line(liquid, v, 1000.0, d, length)["density"]
        case = self.copy(CASE[liquid])
        f = case / "system/flowsheetDict"
        t = f.read_text()
        for key, value in (("D", d), ("L", length), ("dz", 0.0)):
            t = put(t, r"(\n\s+%s\s+)[\d.]+(\s+m;)" % key, r"\g<1>%.10g\g<2>" % value, "flowsheetDict")
        if CASE[liquid] == "pipe01_water_line":
            t = put(t, r"(?s)\n\s+fittings\s*\(.*?\n\s+\);", "", "flowsheetDict")
        f.write_text(t)
        if liquid == "glycol":
            f = case / "constant/thermoPhysPropDict"
            t = put(f.read_text(), r"components \( water \);", "components ( ethyleneGlycol );", "thermoPhysPropDict")
            f.write_text(put(t, r"viscosity \{ model Vogel; \}", "viscosity { model chemsepEq101; }", "thermoPhysPropDict"))
            (case / "constant/propertyManifest").unlink()              # it pins water's records
        flow = rho * v * math.pi * d * d / 4 / self.molar_mass(liquid) * 3600   # kmol/h
        state = "componentMolarFlows\n{\n    %s    %.12g kmol/h;\n}\nT    %.6g K;\nP    %.10g Pa;\nphase    liquid;\n" % (SPECIES[liquid], flow, TEMP[liquid], P_IN)
        for f in (case / "0").iterdir():
            f.write_text(state)
        k, words = self.solve(case)
        if k is None:
            sys.exit("%s at %g m/s did not run: %s" % (liquid, v, words[-600:]))
        return k

    def molar_mass(self, liquid):
        case = CASES / CASE[liquid] / "constant/components" / (SPECIES[liquid] + ".dat")
        f = case if case.exists() else ROOT / "data/standards/components" / (SPECIES[liquid] + ".dat")
        return float(re.search(r"^MW\s+([\d.]+)\s*;", f.read_text(), flags=re.M)[1])


def row(k):
    """What the page reads of one run, SI."""
    keep = {"v": "velocity", "Re": "reynolds", "f": "frictionFactor", "regime": "regime", "dP": "dP_friction", "tauW": "wallShearStress", "rateW": "wallShearRate",
            "yieldRatio": "yieldRatio", "plugR": "plugRadius", "plugU": "plugVelocity"}
    return {a: r7(k[b]) for a, b in keep.items() if b in k}


# ---- the profile: this file's arithmetic -------------------------------------------------------------

def curve(liquid):
    """Rows and yield stress of the case's own record."""
    t = (CASES / CASE[liquid] / CURVE_FILE[liquid]).read_text()
    rows = [[float(a), float(b)] for a, b in re.findall(r"^\s+([\d.e+-]+)\s+([\d.e+-]+)\s*$", t[t.index("\ndata"):], flags=re.M)]
    y = re.search(r"yieldStress\s*\{\s*value\s+([\d.]+)\s*Pa;", t)
    return {"rows": rows, "yield": float(y[1]) if y else 0.0}


class Law:
    """Shear rate at a shear stress, and its integral over the stress, on the segments the engine uses:
    straight in ln(rate) against ln(tau - yield), the end segments extended (FlowCurve.cpp:153-172)."""

    def __init__(self, c):
        self.y0 = c["yield"]
        s, g = [t - self.y0 for _, t in c["rows"]], [q for q, _ in c["rows"]]
        self.seg = []                                                   # from, to, rate = a s^p
        for i in range(len(s) - 1):
            p = math.log(g[i + 1] / g[i]) / math.log(s[i + 1] / s[i])
            self.seg.append((0.0 if i == 0 else s[i], math.inf if i == len(s) - 2 else s[i + 1], g[i] / s[i] ** p, p))

    def rate(self, tau):
        s = tau - self.y0
        return 0.0 if s <= 0 else next(a * s ** p for lo, hi, a, p in self.seg if s <= hi)

    def area(self, tau):
        """Integral of the rate from the yield stress to tau."""
        s = tau - self.y0
        return sum(a * (min(s, hi) ** (p + 1) - lo ** (p + 1)) / (p + 1) for lo, hi, a, p in self.seg if s > lo)


def profile(law, tau_w, radius):
    """u at x = r/R: du = rate dr and tau = tau_w x, so u = (R / tau_w) (area(tau_w) - area(tau_w x))."""
    top = law.area(tau_w)
    return lambda x: radius / tau_w * (top - law.area(tau_w * x))


def area_mean(u, n=20000):
    """2 u x dx from 0 to 1, midpoints."""
    return sum(2 * u((i + 0.5) / n) * (i + 0.5) for i in range(n)) / (n * n)


def near(what, a, b, tol):
    if abs(a / b - 1) > tol:
        sys.exit("%s: %.8g against %.8g" % (what, a, b))


def profiles(raw, curves):
    out, R = {}, D / 2
    for liquid in ("glycol", "polymer", "clay"):
        law, rows = Law(curves[liquid]), {}
        for v in SPEEDS:
            k = raw[liquid]["%g" % v]
            if k["regime"] != 0:
                continue                                                # no profile of a flow that is not laminar
            tau_w = k.get("wallShearStress", k["dP_friction"] * D / (4 * L))
            u = profile(law, tau_w, R)
            mean = area_mean(u)
            near("%s at %g m/s, mean of the profile" % (liquid, v), mean, k["velocity"], 1e-6)
            if "wallShearRate" in k:
                near("%s at %g m/s, wall shear rate" % (liquid, v), law.rate(tau_w), k["wallShearRate"], 1e-6)
            if k.get("plugVelocity"):
                near("%s at %g m/s, plug velocity" % (liquid, v), u(0.0), k["plugVelocity"], 1e-6)
            rows["%g" % v] = {"tauW": r7(tau_w), "rateW": r7(law.rate(tau_w)), "mean": r7(mean), "u": [r7(u(i / POINTS)) for i in range(POINTS + 1)]}
        out[liquid] = rows
    return out


def build(b):
    raw, lines, fluids = {}, {}, {}
    for liquid in CASE:
        first = b.line(liquid, 0.5)
        fluids[liquid] = {"rho": r7(first["density"])}
        if "wallShearRate" not in first:
            fluids[liquid]["mu"] = r7(first["viscosity"])
        raw[liquid] = {}
        for v in sorted(SPEEDS + (WATER_EXTRA if liquid == "water" else [])):
            k = b.line(liquid, v, first["density"])
            near("%s, velocity asked" % liquid, k["velocity"], v, 1e-6)
            if k["regime"] == 0:
                near("%s at %g m/s, f Re" % (liquid, v), k["frictionFactor"] * k["reynolds"], 64.0, 1e-3)      # Churchill's blend: 1e-4 off near 2000
            if "wallShearStress" in k:
                near("%s at %g m/s, wall stress from the pressure" % (liquid, v), k["dP_friction"] * D / (4 * L), k["wallShearStress"], 1e-9)
            raw[liquid]["%g" % v] = k
        lines[liquid] = {v: row(k) for v, k in raw[liquid].items()}
    mu = raw["glycol"]["0.5"]["viscosity"]
    curves = {"polymer": curve("polymer"), "clay": curve("clay"), "glycol": {"rows": [[g, r7(mu * g)] for g in (0.1, 10000.0)], "yield": 0.0}}
    exact = {**curves, "glycol": {"rows": [[g, mu * g] for g in (0.1, 10000.0)], "yield": 0.0}}

    def shipped(name):
        k, words = b.solve(b.copy(name))
        if k is None:
            sys.exit("%s did not run: %s" % (name, words[-600:]))
        return k

    def refusal(case, pattern):
        k, words = b.solve(case)
        m = re.search(pattern, words)
        if k is not None or not m:
            sys.exit("a refusal did not come, or its words changed: `%s` in %s" % (pattern, words[-600:]))
        return m
    p4, p5, p6 = shipped("pipe04_powerlaw_polymer_solution"), shipped("pipe05_herschelbulkley_clay_slurry"), shipped("pipe06_turbulent_dodge_metzner")
    near("pipe05 as shipped and the copy at 0.5 m/s", p5["dP_friction"], raw["clay"]["0.5"]["dP_friction"], 1e-6)
    wide = b.line("polymer", p4["velocity"] * (25.0 / 37.0) ** 2, p4["density"], 0.037, 10.0)
    small_v = 0.548e-3 / (math.pi * 0.025 ** 2 / 4)
    small = b.line("glycol", small_v, None, 0.025, 10.0)
    centre = profile(Law(curves["polymer"]), p4["wallShearStress"], 0.0125)(0.0)
    fast = b.copy(CASE["clay"])
    for f in (fast / "0").iterdir():
        f.write_text(put(f.read_text(), r"188\.338610", "%.9g" % (188.338610 * 8), "clay at 4 m/s"))
    re_fast = refusal(fast, r"Re_MR = ([\d.]+) >= 2100")
    re7 = refusal(b.copy("pipe07_turbulent_refused"), r"Re_MR = ([\d.]+) >= 2100[\s\S]*?up to \+-50 %")
    refusal(b.copy("pipe08_flowcurve_uncorrected_refused"), r"endEffects")
    return {
        "_comment": "RECORDED native runs by bin/curate/c1062_profile_rows.py, which also computes `profiles`; --check runs all again. Do not edit.",
        "tube": {"D": D, "L": L, "Pin": P_IN, "roughness": 4.6e-5}, "speeds": SPEEDS, "fluids": fluids, "lines": lines, "curves": curves,
        "profiles": profiles(raw, exact),
        "book": {"narrow": {**row(p4), "D": 0.025, "L": 10.0, "centre": r7(centre)}, "wide": {**row(wide), "D": 0.037, "L": 10.0}},
        "small": {**row(small), "D": 0.025, "L": 10.0, "flow": 0.548e-3},
        "dodgeMetzner": {**row(p6), "nPrime": r7(p6["nPrime"])},
        "refused": {"pipe07": {"Re": r7(float(re7[1]))}, "clay4": {"v": 4.0, "Re": r7(float(re_fast[1]))}},
    }


def text_of(table):
    """JSON with one line for each short list or record."""
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", "", m.group(1)) + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def main(argv):
    b = Bench()
    try:
        text = text_of(build(b))
        if "--check" in argv:
            same = OUT.exists() and OUT.read_text() == text
            print("c1062_profile_rows --check: %d runs, %s" % (b.runs, "the table is the one on disk" if same else "STALE: run bin/curate/c1062_profile_rows.py"))
            return 0 if same else 1
        OUT.write_text(text)
        print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, b.runs))
        return 0
    finally:
        b.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
