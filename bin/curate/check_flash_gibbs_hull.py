#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the flash publishes the state of lowest Gibbs energy (C1002).

    bin/curate/check_flash_gibbs_hull.py [--all]

WHY.  Until 2026-12-20 the flash published one vapour of the feed's composition
0.4 K above the three-phase temperature of water + benzene, under `phaseSet VL`
and `VLLE`, with no warning.  Its tests read what the iteration itself reports
(fugacities equal, balances closed): a single phase passes both.  Over the 1958
catalogued binaries at 1 atm (12 temperatures, 7 feeds) that engine gave 241
wrong states in 328 859 flashes.  Found by the EduTools session on one case.

THE TEST shares the models with the flash and nothing else.
  BINARY   G/RT of one liquid and of one vapour is written on a fixed composition
           grid (3200 points, dense at the two dilute ends); the lower convex hull
           of the points is the least energy any split can have, with no iteration.
           The published state, priced phase by phase, may not lie above the hull
           (1e-5) nor below it (1e-3), and must close the balance.
  TERNARY  no composition of a triangular grid may lie below the tangent plane of
           the published state (2e-3), on the liquid's or the vapour's surface,
           and its phases must share one set of chemical potentials.
A flash that refuses (not converged) is a failure too.

SCOPE.  Every NRTL, UNIQUAC and Wilson binary of data/standards at 101 325 Pa, 5
temperatures; the pairs of HARD at 60 temperatures and four pressures; one ternary
in 60 of those whose three pairs are catalogued.  `--all`: 17 temperatures, three
pressures, every ternary (about 25 minutes of processor).
NOT CHECKED: a vapour that is not an ideal gas or that associates (a pair whose
vapour does is listed), phi-phi packages, Henry solutes, electrolytes, `phaseSet
LL`, more than three components; whether a model is right about the real mixture.  A
`phaseSet VL` answer is not asked where the answer is two liquids: the engine warns.
"""
import itertools
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "build" / "linux64Gcc"
SRC = ROOT / "bin" / "curate" / "_flashGibbsProbe.cpp"
DATA = ROOT / "data"
PARAMS = DATA / "standards" / "parameters"
NAME = "check_flash_gibbs_hull"
SCAN_ROOTS = ("src", "data/standards/parameters", "data/standards/components")
MODELS = ("NRTL", "UNIQUAC", "Wilson")
HARD = ("NRTL benzene water", "NRTL nButanol water", "UNIQUAC methylAcetate water",
        "NRTL methanol oCresol", "Wilson methanol pCresol", "NRTL nButanol mCresol",
        "NRTL 2Ethoxyethanol dimethylSulfoxide", "Wilson benzene nButanol")
WORKERS = 4


def binaries():
    out = []
    for m in MODELS:
        for f in sorted((PARAMS / m).glob("*.dat")):
            t = f.read_text()
            g = (re.search(r"^\s*components\s*\(\s*(\S+)\s+(\S+)\s*\)", t, re.M)
                 or re.search(r"^\s*pair\s*\{\s*i\s+(\S+);\s*j\s+(\S+);", t, re.M))
            if g:
                out.append((m, g[1], g[2]))
    return out


def ternaries(pairs):
    out = []
    for m in MODELS:
        have = {frozenset(p[1:]) for p in pairs if p[0] == m}
        comps = sorted({c for p in have for c in p})
        near = {c: {d for d in comps if frozenset((c, d)) in have and d != c} for c in comps}
        for a, b in itertools.combinations(comps, 2):
            if b in near[a]:
                out += [(m, a, b, c) for c in sorted(near[a] & near[b]) if c > b]
    return out


def main():
    everything = "--all" in sys.argv[1:]
    lib = BUILD / "libchoupo.so"
    if not lib.exists():
        print(f"{NAME}: FAILED -- no build of libchoupo.so; a check that cannot run must not pass")
        return 1
    pairs = binaries()
    tern = ternaries(pairs)
    if len(pairs) < 1500 or len(tern) < 1000:
        print(f"{NAME}: FAILED -- {len(pairs)} binaries and {len(tern)} ternaries read: the scan collapsed")
        return 1
    known = {" ".join(p) for p in pairs}
    fails = [f"HARD names '{h}', which is in no record" for h in HARD if h not in known]
    three = ["5000", "20000", "101325", "1000000"]
    jobs = [([" ".join(p) for p in pairs], ["17" if everything else "5"]
             + (["20000", "101325", "1000000"] if everything else ["101325"])),
            (list(HARD), ["60"] + three),
            ([" ".join(t) for t in (tern if everything else tern[::60])], ["6", "101325"])]
    asked = {2: 0, 3: 0}
    rows = split = skipped = phases3 = 0
    with tempfile.TemporaryDirectory(prefix="choupo_hull_") as td:
        exe = Path(td) / "probe"
        c = subprocess.run(
            ["g++", "-std=c++17", "-O1", "-I" + str(ROOT / "src"), "-I" + str(ROOT), str(SRC),
             str(lib), "-Wl,-rpath," + str(BUILD), "-pthread", "-o", str(exe)],
            capture_output=True, text=True)
        if c.returncode:
            print(f"{NAME}: FAILED -- the probe did not compile:\n" + c.stderr[-1500:])
            return 1
        for lines, args in jobs:
            running = []
            for k in range(WORKERS):
                part = lines[k::WORKERS]
                if not part:
                    continue
                inp = Path(td) / f"in{k}"
                inp.write_text("\n".join(part) + "\n")
                out = open(Path(td) / f"out{k}", "w+")
                running.append((part, out, subprocess.Popen(
                    [str(exe), str(DATA), *args], stdin=open(inp), stdout=out,
                    stderr=subprocess.DEVNULL, cwd=td, env=dict(os.environ, CHOUPO_HOME=str(ROOT)))))
            for part, out, p in running:
                p.wait()
                out.seek(0)
                text = out.read()
                done = re.findall(r"^pair \S+ \S+ (\S+) (\d+) (\d+) (\d+)$", text, re.M)
                if p.returncode or len(done) != len(part):
                    fails.append(f"the probe answered {len(done)} of {len(part)} mixtures (exit {p.returncode})")
                for last, a, s, t in done:
                    rows += 1
                    asked[3 if "+" in last else 2] += int(a)
                    split += int(s)
                    phases3 += int(t)
                for ln in text.splitlines():
                    if ln.startswith("bad "):
                        fails.append(ln[4:])
                    elif ln.startswith("skip "):
                        if "the vapour associates" in ln:
                            skipped += 1
                        else:
                            fails.append("not asked: " + ln[5:])
    if not fails and (asked[2] < 100000 or asked[3] < 2000 or split < 10000):
        fails.append(f"only {asked} flashes asked, {split} in a two-phase region: the gate tests nothing")
    if fails:
        print(f"{NAME}: FAILED ({len(fails)})")
        for f in fails[:30]:
            print("  " + f[:400])
        return 1
    print(f"{NAME}: OK -- {asked[2]} binary flashes ({len(pairs)} catalogued pairs) lie on the convex hull"
          f" of the Gibbs energy and {asked[3]} ternary ones have no composition below their tangent"
          f" plane; none refused; {skipped} mixture(s) with an associating vapour not asked.  NOT checked:"
          " non-ideal vapours, phi-phi, Henry, electrolytes, phaseSet LL, more than three components.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
