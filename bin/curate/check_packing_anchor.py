#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: what the packing correlations can say about MEASURED Mellapak 250Y data.

    bin/curate/check_packing_anchor.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  Valenz, Rejl, Sima & Linek, Ind. Eng. Chem. Res. 50 (2011)
12134, measured k_L a (O2 desorption from water, 20 C, B = 2.5-100 m/h) and the effective area a
(CO2/NaOH, Table 2) on Mellapak 250Y: kLa = 2.37e-3 B^0.668 s^-1 (Table 1, eq 6, a fit of their
data), a = 177..243 1/m. The engine's three correlations are held against nothing measured (BRAIN
C513). Reading the paper shows that NONE of them can be compared on this packing and liquid, and
the gate pins WHY, so that the absence is a fact and not a hope:

  - Rocha-Bravo-Fair (PackingRBF): refuses sigma >= 0.055 N/m (water at 20 C is 0.0728), PackingRBF.cpp;
    the gate runs test/packing_anchor.cpp on this package's water and requires that refusal.
  - Billet-Schultes: Table 2b of the 1999 paper leaves C_L and C_V blank for Mellapak 250Y (page
    image, read 2026-12-15): no record can carry them (data/standards/assets/Mellapak-250Y.dat).
  - Delft: no element height h_pe is printed for the packing in Tsai 2011 or Rocha 1996.
The measured numbers are printed beside the water properties so the first model that can answer
has its target: no deviation is claimed, none is computed, no AAD exists.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
NAME = "check_packing_anchor"
CASE = "tutorials/props/transport/packingAnchor01_mellapak250Y_valenz"
BS = [2.5, 5.0, 10.0, 20.0, 40.0, 60.0, 80.0, 100.0]
# Table 2 of Valenz 2011 (0.63 m sampling inside the bed): B, a at uG 0.5, a at uG 1.0 (1/m)
TABLE2 = [(5, 177, 160), (10, 177, 187), (20, 191, 209), (40, 216, 220), (60, 208, 243)]


def read_water(failures):
    import json
    with gatekit.probe_copy(CASE, strip=("expected", "converged", "iterations", "reports")) as c:
        rc, out = gatekit.run(gatekit.binary("choupoProps"), c, timeout=300)
    if rc != 0:
        failures.append("the props case exited %d: %s" % (rc, " | ".join(out.strip().splitlines()[-2:])[:300]))
        return None
    m = re.search(r'"name": "water_293K", "type": "propertyPoint", "diagnostics": (\{[^{}]*\})', out)
    if not m:
        failures.append("no output block for water_293K")
        return None
    d = json.loads(m.group(1))
    dk = [k for k in d if k.startswith("D_L_inf_O2")]
    need = ["rho_liquid_kernel", "viscosity_liquid", "surface_tension"]
    if any(k not in d for k in need) or not dk:
        failures.append("missing property in %s" % sorted(d))
        return None
    return dict(rho=d["rho_liquid_kernel"], mu=d["viscosity_liquid"], sig=d["surface_tension"], D=d[dk[0]])


def main():
    failures, lines = [], []
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        return gatekit.verdict(NAME, ["no C++ compiler"], "")
    w = read_water(failures)
    if failures:
        return gatekit.verdict(NAME, failures, "")
    lines.append("water 20 C (this package): rho %.1f kg/m3, mu %.4f mPa s, sigma %.2f mN/m, D(O2) %.3e m2/s"
                 % (w["rho"], w["mu"] * 1e3, w["sig"] * 1e3, w["D"]))
    lines.append("MEASURED, Valenz et al. 2011, Mellapak 250Y: kL a = 2.37e-3 B^0.668 1/s (Table 1, fit of the data, B 2.5-100 m/h)")
    for b in BS:
        lines.append("    B %5.1f m/h  kL a(measured fit) %.4f 1/s" % (b, 2.37e-3 * b ** 0.668))
    lines.append("MEASURED effective area a, Table 2 (0.63 m), 1/m:   B  a(uG=0.5)  a(uG=1.0)")
    for b, a1, a2 in TABLE2:
        lines.append("    %5d %6d %6d" % (b, a1, a2))
    with tempfile.TemporaryDirectory(prefix="packing_anchor_") as td:
        exe = Path(td) / "packing_anchor"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-I", str(REPO / "src"),
                            str(REPO / "test/packing_anchor.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingRBF.cpp"),
                            "-o", str(exe)], capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            return gatekit.verdict(NAME, ["test/packing_anchor.cpp did not compile: " + r.stderr[-400:]], "")
        r = subprocess.run([str(exe), repr(w["rho"]), repr(w["mu"]), repr(w["sig"]), repr(w["D"]), "0.5"]
                           + [repr(b) for b in BS], capture_output=True, text=True, timeout=60)
        if "PACKING_ANCHOR_OK" in r.stdout:
            failures.append("Rocha-Bravo-Fair now answers for water at 20 C: compute the deviation per point and "
                            "the AAD against the measurements above, publish them and replace this gate's absence")
        elif "sigma >= 0.055" not in r.stderr:
            failures.append("Rocha-Bravo-Fair failed for a reason other than its surface-tension window: "
                            + r.stderr[-300:])
        else:
            lines.append("Rocha-Bravo-Fair: refuses by name (%s)" % r.stderr.strip().splitlines()[-1][:160])
    mk = (REPO / "data/standards/assets/Mellapak-250Y.dat").read_text()
    if re.search(r"^\s*(CL|CV|elementHeight)\b", mk, re.M):
        failures.append("Mellapak-250Y.dat carries a constant its sources do not print")
    print("\n".join(lines))
    return gatekit.verdict(
        NAME, failures,
        "no engine correlation can be compared with the measured Mellapak 250Y data of Valenz et al. 2011: "
        "Rocha-Bravo-Fair refuses water (sigma >= 0.055 N/m), Billet-Schultes has no C_L, C_V for the packing, "
        "Delft no element height; the measurements and the refusals are printed, no deviation exists")


if __name__ == "__main__":
    sys.exit(main())
