#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate (C729 S4): the second reader of the H2-aniline and H2-nitrobenzene Henry records.

    bin/curate/check_henry_srebniak.py

Defect it would have caught: a sign dropped from Eq. 4/5 of Srebniak et al. (2017) (the PDF's
text layer loses every minus sign), or a bar-to-Pa / concentration-to-mole-fraction slip in the
converter.  It does NOT import the converter: the coefficients are typed here again from the page
image (p. 246), and the solvent molar volume is computed again from the catalogue record
(Vliq at 298.15 K scaled by Rackett).  It reads each record, evaluates the vantHoff law the loader
reads at five temperatures inside its Trange, and compares with Eq. 4/5 converted to
H = p/x [Pa]: the difference must stay within the record's own stated fit deviation + 0.5 %.
It also checks the sha256 of the transcribed equation line and that the header states both
volume bases.  Reads data/ only.
"""
import hashlib
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
R = 8.314462618

# typed again from the page image, p. 246 (log10, T in K, H in bar m3/mol)
EQ = {
    "nitrobenzene": ((1.2268, -0.0053, 4.06e-6), "log H_NB = 1.2268 - 0.0053 T + 4.06e-6 T^2; T in K; H in bar m3/mol"),
    "aniline": ((2.4105, -0.0108, 1.0e-5), "log H_AN = 2.4105 - 0.0108 T + 1e-5 T^2; T in K; H in bar m3/mol"),
}


def num(text, key):
    return float(re.search(rf"^{key}\s+([-+0-9.eE]+)", text, re.M).group(1))


def vm(solvent, T):
    c = (ROOT / "data/standards/components" / f"{solvent}.dat").read_text()
    Tc, Pc, om, v25 = num(c, "Tc"), num(c, "Pc") * 1e5, num(c, "omega"), num(c, "Vliq")

    def rk(t):
        return (R * Tc / Pc) * (0.29056 - 0.08775 * om) ** (1 + (1 - t / Tc) ** (2 / 7))
    return v25 * rk(T) / rk(298.15)


def main():
    bad, lines = [], []
    for solvent, (c, line) in EQ.items():
        p = ROOT / f"data/standards/parameters/Henry/H2-{solvent}.dat"
        t = p.read_text()
        Href = num(t, "H_ref"); Tref = num(t, "T_ref"); dH = num(t, "enthalpy")
        lo, hi = map(float, re.search(r"^Trange\s*\(\s*([0-9.]+)\s+([0-9.]+)", t, re.M).groups())
        dev = num(t, r"\s*fitMaxRelativeError_pct") / 100.0
        sha = re.search(r'sha256\s+"([0-9a-f]{64})"', t)
        if not sha or sha.group(1) != hashlib.sha256(line.encode()).hexdigest():
            bad.append(f"{solvent}: sha256 of the transcribed equation line missing or different")
        if "volume as charged" not in t or "AT T" not in t:
            bad.append(f"{solvent}: header does not state both molar-volume bases")
        worst = 0.0
        for k in range(5):
            T = lo + (hi - lo) * k / 4.0
            rec = Href * math.exp(dH / R * (1.0 / T - 1.0 / Tref))
            ref = 1e5 * 10.0 ** (c[0] + c[1] * T + c[2] * T * T) / vm(solvent, T)
            r = abs(rec / ref - 1.0)
            worst = max(worst, r)
            if r > dev + 0.005:
                bad.append(f"{solvent} at {T:.2f} K: record {rec:.4g} Pa vs Eq. {ref:.4g} Pa ({r*100:.2f} %)")
        lines.append(f"{solvent} {worst*100:.2f} % (record fit {dev*100:.2f} %)")
    if bad:
        print("check_henry_srebniak: FAIL")
        for b in bad:
            print("  -", b)
        return 1
    print("check_henry_srebniak: OK -- H2-aniline and H2-nitrobenzene re-evaluated from Eq. 4/5 of "
          "Srebniak et al. 2017 (typed again, own molar volume) at 5 temperatures each: " + "; ".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())
