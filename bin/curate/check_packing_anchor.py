#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: Rocha-Bravo-Fair held to MEASURED Mellapak 250Y data in water (the deviation is the result).

    bin/curate/check_packing_anchor.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  Valenz, Rejl, Sima & Linek, Ind. Eng. Chem. Res. 50 (2011)
12134, measured k_L a (O2 desorption from water, 20 C, B = 2.5-100 m/h, nitrogen at ~0.03 m/s) and the
effective area a (CO2/NaOH, Table 2, 0.63 m) on Mellapak 250Y: kLa = 2.37e-3 B^0.668 1/s (Table 1, eq 6,
a fit of their data), a = 160..243 1/m. The engine's correlations were held against nothing measured
(BRAIN C513), and Rocha-Bravo-Fair refused every aqueous liquid (sigma >= 0.055 N/m) so the question could
not even be asked. Since C715 S4b it answers (Rocha et al. 1996 eq 12, cos gamma = 5.211e-16.835 sigma above
0.055 N/m, p. 1665) and this gate computes the deviation per point and the AAD of a_e and of k_L a, prints them
and PINS them: a change of the model that moves the AAD by more than the band below fails here, and so does an
area or a kLa that silently turns right without the pins being re-read.
  - a_e: 10 points, Table 2 at uG 0.5 and 1.0 m/s (the model's a_e does not depend on the gas).
  - kLa: 8 points of the fit of Table 1 (the paper's data points are in its Figure, not tabulated), said as such;
    the model is evaluated at the 0.03 m/s of the measurement.
  - C715 S4c: the area of Tsai, Seibert, Eldridge & Rochelle 2011 (AIChE J. 57, 1173, Eq 21, p. 1177) with
    Rocha-Bravo-Fair's k_L (`effectiveArea Tsai;`) is held to the same points: a_e AAD 7.5 % (Tsai's own
    fit is 13 % at two sigma), but k_L a is then 125.9 % ABOVE the fit at every B (+29 % at 100 m/h, +309 %
    at 2.5): the Rocha film coefficient is 2-4 times high on this packing and its -49 % kLa was the area
    error cancelling it.  Tsai's fit includes Mellapak 250Y data from his own rig: Valenz is independent
    of the correlation's regression only in the rig, not in the packing.
  - Billet-Schultes: Table 2b of the 1999 paper leaves C_L and C_V blank for Mellapak 250Y (page image, read
    2026-12-15): no record can carry them (data/standards/assets/Mellapak-250Y.dat).
  - Delft: no element height h_pe is printed for the packing in Tsai 2011 or Rocha 1996.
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
# pinned AAD (percent) of the engine against the measurements, with its band (percentage points)
PIN_AAD_A, PIN_AAD_KLA, BAND = 74.1, 49.2, 1.0
PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI = 7.5, 125.9   # Tsai 2011 eq 21 area (C715 S4c)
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
        for tag, flag, pin_a, pin_k, title in (
                ("RBF", [], PIN_AAD_A, PIN_AAD_KLA,
                 "Rocha-Bravo-Fair (Rocha 1996 eq 10-12)"),
                ("Tsai", ["--tsai"], PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI,
                 "Tsai 2011 eq 21 area with Rocha-Bravo-Fair k_L (effectiveArea Tsai)")):
            res = {}
            for uG, bl in ((0.5, [b for b, _, _ in TABLE2]), (1.0, [b for b, _, _ in TABLE2]), (0.03, BS)):
                r = subprocess.run([str(exe)] + flag + [repr(w["rho"]), repr(w["mu"]), repr(w["sig"]), repr(w["D"]), repr(uG)]
                                   + [repr(float(b)) for b in bl], capture_output=True, text=True, timeout=60)
                if "PACKING_ANCHOR_OK" not in r.stdout:
                    failures.append("%s failed at uG %g: %s" % (tag, uG, r.stderr[-300:]))
                    continue
                res[uG] = {float(m.group(1)): (float(m.group(2)), float(m.group(3))) for m in re.finditer(
                    r"^B (\S+) ae (\S+) kL \S+ kLa (\S+) flooded 0$", r.stdout, re.M)}
            if len(res) < 3:
                continue
            lines.append("%s, deviation (model - measured)/measured, percent:" % title)
            da = []
            lines.append("  effective area a_e, Table 2 (0.63 m):   B  uG   model  measured  dev")
            for uG, col in ((0.5, 1), (1.0, 2)):
                for row in TABLE2:
                    ae = res[uG][float(row[0])][0]
                    dv = 100.0 * (ae - row[col]) / row[col]
                    da.append(dv)
                    lines.append("    %5d %4.1f %7.1f %6d %8.1f" % (row[0], uG, ae, row[col], dv))
            dk = []
            lines.append("  k_L a, fit of Table 1 (not the data points):   B   model 1/s   fit 1/s   dev")
            for b in BS:
                kla = res[0.03][b][1]
                fit = 2.37e-3 * b ** 0.668
                dv = 100.0 * (kla - fit) / fit
                dk.append(dv)
                lines.append("    %5.1f %11.5f %9.5f %8.1f" % (b, kla, fit, dv))
            aad_a = sum(abs(x) for x in da) / len(da)
            aad_k = sum(abs(x) for x in dk) / len(dk)
            lines.append("  AAD a_e %.1f %% (%d points), AAD k_L a %.1f %% (%d points)" % (aad_a, len(da), aad_k, len(dk)))
            for nm, v, pin in (("a_e", aad_a, pin_a), ("k_L a", aad_k, pin_k)):
                if abs(v - pin) > BAND:
                    failures.append("%s: AAD of %s is %.1f %%, pinned %.1f %% (+-%.1f): the model or its inputs "
                                    "moved; re-read the deviation before re-pinning" % (tag, nm, v, pin, BAND))
            if tag == "Tsai":
                # the sign is part of the finding: Tsai's area is right, RBF's k_L (film) is high at every B
                if not all(x > 0 for x in dk):
                    failures.append("Tsai: k_L a is no longer above the measured fit at every B; the film"
                                    " coefficient moved, re-read the deviation")
                # per point: Tsai's area stays inside the +-25 % of the measurement at every Table 2 point
                if max(abs(x) for x in da) > 25.0:
                    failures.append("Tsai: an a_e point is more than 25 %% from Table 2 (max %.1f %%)"
                                    % max(abs(x) for x in da))
    mk = (REPO / "data/standards/assets/Mellapak-250Y.dat").read_text()
    if re.search(r"^\s*(CL|CV|elementHeight)\b", mk, re.M):
        failures.append("Mellapak-250Y.dat carries a constant its sources do not print")
    print("\n".join(lines))
    return gatekit.verdict(
        NAME, failures,
        "Rocha-Bravo-Fair on Mellapak 250Y in water at 20 C against Valenz et al. 2011: AAD of a_e %.1f %% "
        "(10 points, Table 2), of k_L a %.1f %% (8 points of the published fit); with the Tsai 2011 area "
        "a_e %.1f %%, k_L a %.1f %%; all pinned; "
        "Billet-Schultes has no C_L, C_V for the packing, Delft no element height"
        % (PIN_AAD_A, PIN_AAD_KLA, PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI))


if __name__ == "__main__":
    sys.exit(main())
