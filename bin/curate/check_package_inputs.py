#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_package_inputs -- a missing datum, a repeated pair or a pair named by
name does not change an answer in silence, and the shortcut column prices a
two-phase feed at its own phases.

    bin/curate/check_package_inputs.py

An external review of the thermodynamic kernel (2026-12-19) reproduced each.
The probe `_packageInputProbe.cpp` (linked to the built library) asks:

  (a) shortcutColumn, propane/n-butane at 5 bar, six feed temperatures: the
      duties close on the products and on the feed at its equilibrium (x, y),
      summed here phase by phase, to 1e-3 kW (was 357.776 kW short at 300 K);
      at least three of the feeds are two-phase;
  (b) Chung viscosity and Eucken conductivity of N2 with a twin X of N2: equal
      to pure N2 at every fraction; with Pc or Tc missing from X, refused by
      name at any y_X > 0 (was 0 for both properties at y_X = 1e-12) and
      untouched at y_X = 0;
  (c) a kij pair declared twice (a-b and b-a) or of a component with itself:
      refused under PengRobinson, SRK and PCSAFT (the last declaration won; a
      k_ii changed PC-SAFT's pure fluid); one activity pair twice: refused;
  (d) a pair found automatically and the same pair declared by name: same
      gamma, origin and temperature span, and the extrapolation is said on both
      ways, in NRTL, Wilson and UNIQUAC (by name lost the three).
NOT CHECKED: the shortcut method's accuracy, whether a pair's data are right,
other transport models.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "build" / "linux64Gcc"
SRC = ROOT / "bin" / "curate" / "_packageInputProbe.cpp"
NAME = "check_package_inputs"


def main():
    lib = BUILD / "libchoupo.so"
    if not lib.exists():
        print(f"{NAME}: FAILED -- no build of libchoupo.so; a check that cannot run must not pass")
        return 1
    fails = []
    with tempfile.TemporaryDirectory(prefix="choupo_pkgin_") as td:
        td = Path(td)
        exe = td / "probe"
        c = subprocess.run(
            ["g++", "-std=c++17", "-O1", "-I" + str(ROOT / "src"), "-I" + str(ROOT), str(SRC),
             str(lib), "-Wl,-rpath," + str(BUILD), "-pthread", "-o", str(exe)],
            capture_output=True, text=True)
        if c.returncode:
            print(f"{NAME}: FAILED -- the probe did not compile:\n" + c.stderr[-1500:])
            return 1

        def ask(data, *args):
            p = subprocess.run([str(exe), str(data), *map(str, args)], cwd=td, capture_output=True,
                               text=True, env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
            a = {"died": p.returncode, "all": p.stdout + p.stderr}
            for line in p.stderr.splitlines():
                k, _, v = line.partition(" ")
                a.setdefault(k, []).append(v)
            return a

        # (a)
        a = ask(ROOT / "data", "shortcut")
        rows = [[float(v) for v in r.split()] for r in a.get("column", [])]
        if len(rows) != 6:
            fails.append("(a) the column did not answer: " + str(a.get("refused", a["died"]))[:300])
        elif sum(0.0 < r[1] < 1.0 for r in rows) < 3:
            fails.append("(a) fewer than three two-phase feeds: the arm tests nothing")
        for T, b, q, err in rows:
            if abs(err) > 1e-3:
                fails.append("(a) feed at %g K (vapour fraction %.4f): the duties miss the first law"
                             " by %.4f kW of %.1f" % (T, b, err, q))

        # (b) a data root whose X is N2 under another name, whole or less one datum
        text = (ROOT / "data" / "standards" / "components" / "N2.dat").read_text()
        gas = ("components ( N2 X ); equilibrium { formulation gammaPhi; liquid { activityModel"
               " { model ideal; } } vapour { fugacityModel idealGas; } } transport { vapour {"
               " viscosity { model Chung; } thermalConductivity { model Eucken; } } }")
        for drop in ("", "Pc", "Tc"):
            data = td / ("data" + drop)
            # C421 exception: the data/standards tree, not a case; one renamed N2 record is added.
            shutil.copytree(ROOT / "data" / "standards", data / "standards", symlinks=True)
            x = re.sub(r"(?m)^(\s*name\s+)N2\s*;", r"\1X;", text)
            if drop:
                x, n = re.subn(r"(?m)^\s*%s\s+[^;\n]*;" % drop, "", x, count=1)
                if n != 1:
                    fails.append("(b) %s: %d lines removed from the N2 record, not 1" % (drop, n))
            (data / "standards" / "components" / "X.dat").write_text(x)
            pure = ask(data, "transport", gas, 1, 0)
            if "mu" not in pure or "lambda" not in pure:
                fails.append("(b) drop '%s': pure N2 refused: %s" % (drop, pure.get("refused")))
                continue
            for yx in (1e-12, 0.5, 1.0):
                a = ask(data, "transport", gas, 1 - yx, yx)
                if drop:
                    if not any("'X'" in r and drop in r for r in a.get("refused", [])):
                        fails.append("(b) X without %s at y = %g: not refused: %s %s"
                                     % (drop, yx, a.get("mu"), a.get("lambda")))
                else:
                    for k in ("mu", "lambda"):
                        if k not in a or abs(float(a[k][0]) / float(pure[k][0]) - 1) > 1e-9:
                            fails.append("(b) %s of N2 and its twin at y = %g: %s against %s"
                                         % (k, yx, a.get(k, a.get("refused")), pure[k]))

        # (c)
        def eos(model, pairs):
            return ("components ( propane nButane ); equilibrium { formulation phiPhi;"
                    " equationOfState { model %s; binaryInteractions { %s } } }" % (model, pairs))
        ab = "a { i propane; j nButane; kij 0.01; variedBy fit; }"
        ba = "b { i nButane; j propane; kij 0.15; variedBy fit; }"
        ii = "c { i propane; j propane; kij 0.30; variedBy fit; }"
        for m in ("PengRobinson", "SRK", "PCSAFT"):
            if "built" not in ask(ROOT / "data", "build", eos(m, ab)):
                fails.append("(c) %s refuses ONE declared pair" % m)
            for what, pairs, word in (("twice", ab + " " + ba, "declared twice"),
                                      ("with itself", ii, "twice in one pair")):
                a = ask(ROOT / "data", "build", eos(m, pairs))
                if not any(word in r for r in a.get("refused", [])):
                    fails.append("(c) %s: a pair declared %s was accepted" % (m, what))

        # (d)
        def act(model, i, j, body):
            return ("components ( %s %s ); equilibrium { formulation gammaPhi; liquid { activityModel"
                    " { model %s; %s } } vapour { fugacityModel idealGas; } }" % (i, j, model, body))
        for m, i, j in (("NRTL", "ethanol", "water"), ("Wilson", "acetone", "methanol"),
                        ("UNIQUAC", "benzene", "ethanol")):
            auto = ask(ROOT / "data", "pairs", act(m, i, j, ""), 400)
            name = ask(ROOT / "data", "pairs",
                       act(m, i, j, "binaryParameters { %s-%s { } }" % (i, j)), 400)
            for k in ("gamma", "pair"):
                if k not in auto or auto.get(k) != name.get(k):
                    fails.append("(d) %s %s-%s: %s automatic %s, by name %s" % (
                        m, i, j, k, auto.get(k, auto.get("refused")), name.get(k, name.get("refused"))))
            said = ["outside" in a["all"].lower() or "extrapol" in a["all"].lower()
                    for a in (auto, name)]
            if said != [True, True]:
                fails.append("(d) %s %s-%s at 400 K: extrapolation said (automatic, by name) = %s"
                             % (m, i, j, said))
        twice = ask(ROOT / "data", "build", act("NRTL", "ethanol", "water",
                    "binaryParameters { ethanol-water { i ethanol; j water; a_ij 0.1; a_ji 0.2;"
                    " alpha 0.3; } water-ethanol { i water; j ethanol; a_ij 0.3; a_ji 0.4; alpha 0.3; } }"))
        if not any("declared twice" in r for r in twice.get("refused", [])):
            fails.append("(c) NRTL: one pair declared twice was accepted: %s" % twice.get("refused"))

    if fails:
        print(f"{NAME}: FAILED ({len(fails)} finding(s))")
        for f in fails:
            print("  " + f[:420])
        return 1
    print(f"{NAME}: OK -- shortcutColumn closes the first law on a feed at its own equilibrium (6 feeds),"
          " a component without Tc or Pc is refused by Chung and Eucken at any fraction, a pair declared"
          " twice or of one component is refused (3 equations of state, NRTL), and a pair by name keeps"
          " the origin, span and warning of its record (NRTL, Wilson, UNIQUAC).  NOT CHECKED: whether"
          " the data are right, other transport models.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
