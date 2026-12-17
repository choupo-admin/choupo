#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the trayed total-reflux march on a declared pressure profile, held to
Yanagi & Sakata 1982's MEASURED temperatures.

    bin/curate/check_yanagi_pressure_profile.py

THE DEFECT IT CATCHES (C765 S2y).  Until S2y the trayed total-reflux march
priced every stage at ONE pressure ("pressure drop NOT fed back"), so its
reboiler of FRI run 625 boiled 9 K below the thermocouple.  A march that read
the declared `pressureProfile` but still took a bubble point at P (one
captured scalar) would publish the profile and the wrong temperature.

THE MEASUREMENT.  Yanagi & Sakata, Ind. Eng. Chem. Process Des. Dev. 21 (1982)
712, Table III p. 716 (read on the page), cyclohexane/n-heptane, "34 kPa":
measured tray pressure drop (625: 0.858, 628: 0.393 kPa/tray), reboiler
liquid T (64.3, 60.2 C) and composition (29.4, 28.4 mol %), tray outlet
temperatures and liquid compositions; trays numbered from the BOTTOM (tray t
is engine stage 11 - t; the reboiler is stage 11).  The top pressure is not
printed: each case derives it from Table III's tray-4 vapour density (case
header); the nominal 34 kPa as the top is the second arm.

WHAT IT CHECKS, independent of tray efficiency (the ideal march
over-separates, so its tray compositions are not the measured ones):

  (E) THE ENGINE.  Each case is run in a private /tmp copy on four arms --
      {derived top, nominal 34 kPa top} x {linear profile, one pressure} --
      and its published reboiler T (converged/internalStates, full precision)
      must equal the closed-form bubble point of the declared reboiler liquid
      at the stage's own pressure, P_top + 10 dP (profile) or P_top (one
      pressure), to 1e-6 K: Raoult with the catalogue's Antoine laws, which
      is exactly this package (ideal liquid, ideal-gas vapour).  The
      published P column must be P_top + (s - 1) dP.
  (a) THE REBOILER, profile arm, derived top: |T_bubble(x_N, P_N) - T_meas|
      <= 2.5 K, and smaller than on one pressure.
  (b) EVERY TRAY where Table III gives both x and T (625: 9, 8, 7, 6, 4, 3;
      628: 9, 8, 5, 4): the bubble T of the MEASURED x at that tray's P_j
      against the measured T.  The profile's SHAPE is judged: on the profile
      arm the misses of the trays and the reboiler span <= 1.0 K (on one
      pressure they span 6.7 K on run 625).

WHY 2.5 K AND 1.0 K.  The temperatures are printed to 0.1 K; the derived top
carries the ideal-gas reading of a density printed to 3 digits and, on run
625, an interpolated tray-5 composition (+-5 mol % is +-0.3 kPa, about
+-0.5 K).  Measured 2026-12-17, the profile arm misses by a near-CONSTANT
offset (625: -1.5 to -2.1 K; 628: -0.8 to -1.1 K) that this gate does not
attribute (the derived top's level, the Antoine fits, a small non-ideality);
2.5 K is a ceiling on that offset, not a claim of agreement to it.  The
spread is the efficiency-free test of the profile itself (R1 of the design).

NOT CHECKED: the hydraulics (rated at the top's pressure until C765 S3); the
tray compositions of the march.
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIST = os.path.join(ROOT, "tutorials", "steady", "distillation")
SOLVE = os.path.join(ROOT, "build", "linux64Gcc", "choupoSolve")
NOMINAL = 34.0                                     # kPa
TOL_E, TOL_REB, TOL_SPREAD = 1.0e-6, 2.5, 1.0

#  Table III p. 716.  trays: tray -> (x cyclohexane mol %, T outlet C)
RUNS = {
    625: dict(case="totalReflux02_c6c7_yanagiRun625", top=29.241, dP=0.858, xN=0.294, TN=64.3,
              trays={9: (85.15, 48.7), 8: (83.35, 50.1), 7: (80.7, 51.1), 6: (76.5, 52.4),
                     4: (63.55, 55.4), 3: (56.5, 57.2)}),
    628: dict(case="totalReflux01_c6c7_yanagiRun628", top=29.546, dP=0.393, xN=0.284, TN=60.2,
              trays={9: (95.7, 46.4), 8: (93.7, 47.2), 5: (81.9, 49.7), 4: (73.2, 51.2)}),
}
NTRAYS = 10


def antoine(name):
    txt = open(os.path.join(ROOT, "data", "standards", "components", name + ".dat")).read()
    blk = txt[txt.index("vaporPressure"):]
    blk = blk[:blk.index("}")]
    if not re.search(r"model\s+Antoine\s*;", blk):
        sys.exit(f"check_yanagi_pressure_profile: FAILED -- {name}'s vaporPressure is not Antoine")
    a, b, c = (float(v) for v in re.search(r"coefficients\s*\(([^)]*)\)", blk).group(1).split())
    return lambda T: 1.0e5 * 10.0 ** (a - b / (T + c))


PS_C, PS_H = antoine("cyclohexane"), antoine("nHeptane")


def bubble(x, P_kPa):
    lo, hi = 250.0, 450.0
    for _ in range(200):
        m = 0.5 * (lo + hi)
        if x * PS_C(m) + (1.0 - x) * PS_H(m) < P_kPa * 1.0e3:
            lo = m
        else:
            hi = m
    return 0.5 * (lo + hi)                         # K


def column(text, name):
    m = re.search(r"\b" + name + r"\s*\(\s*([^)]*)\)", text)
    return [float(v) for v in m.group(1).split()] if m else None


def run_arm(case_dir, top, dP, profile):
    tmp = tempfile.mkdtemp(prefix="choupo_yanagipp_")
    try:
        case = os.path.join(tmp, "case")
        # C421 exception: the copy's flowsheetDict is rewritten per arm (debt_registry.OWN_CASE_COPY)
        shutil.copytree(case_dir, case, ignore=shutil.ignore_patterns(
            "converged", "reports", "postProcessing", "expected"))
        fd = os.path.join(case, "system", "flowsheetDict")
        s = open(fd).read()
        s, n1 = re.subn(r"(\n\s*P\s+)[0-9.]+ kPa;", r"\g<1>%.6f kPa;" % top, s, count=1)
        if not profile:
            s, n2 = re.subn(r"\n\s*pressureProfile\s*\{[^}]*\}[^\n]*", "", s, count=1)
        else:
            n2 = 1
        if n1 != 1 or n2 != 1:
            return None, f"could not set the arm in {os.path.basename(case_dir)}'s flowsheetDict"
        open(fd, "w").write(s)
        p = subprocess.run([SOLVE], cwd=case, env=dict(os.environ, CHOUPO_HOME=ROOT),
                           capture_output=True, text=True, timeout=600)
        if p.returncode != 0:
            return None, f"{os.path.basename(case_dir)} exited {p.returncode}"
        st = open(os.path.join(case, "converged", "internalStates", "column")).read()
        return (column(st, "T"), column(st, "P")), None
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    fails, out = [], []
    summary = []
    for run, d in RUNS.items():
        case_dir = os.path.join(DIST, d["case"])
        out.append(f"  run {run} ({d['case']}), dP {d['dP']} kPa/tray, reboiler x {d['xN']},"
                   f" measured reboiler liquid {d['TN']} C")
        for arm, top in (("derived", d["top"]), ("nominal", NOMINAL)):
            res = {}
            for profile in (True, False):
                got, err = run_arm(case_dir, top, d["dP"], profile)
                if err:
                    fails.append(f"(E) run {run} {arm} {'profile' if profile else 'one P'}: {err}")
                    continue
                T, P = got
                PN = top + NTRAYS * d["dP"] if profile else top
                Tcf = bubble(d["xN"], PN)
                if abs(T[-1] - Tcf) > TOL_E:
                    fails.append(f"(E) run {run} {arm} {'profile' if profile else 'one P'}: the engine's"
                                 f" reboiler T {T[-1]:.6f} K, closed form at {PN:.4f} kPa {Tcf:.6f} K")
                if profile:
                    if P is None:
                        fails.append(f"(E) run {run} {arm}: no P column published on the profile")
                    else:
                        wP = max(abs(P[s] - (top + s * d["dP"])) for s in range(len(P)))
                        if wP > 1.0e-9:
                            fails.append(f"(E) run {run} {arm}: published P off the declared profile by {wP:.2e} kPa")
                res[profile] = T[-1] - 273.15
            if len(res) < 2:
                continue
            missL, missU = [], []
            rows = []
            for t, (xm, Tm) in sorted(d["trays"].items(), reverse=True):
                Pj = top + (NTRAYS - t) * d["dP"]
                tl, tu = bubble(xm / 100.0, Pj) - 273.15, bubble(xm / 100.0, top) - 273.15
                missL.append(tl - Tm); missU.append(tu - Tm)
                rows.append(f"      tray {t:2d}  x {xm:6.2f} %  P_j {Pj:7.3f} kPa  measured {Tm:5.1f} C"
                            f"  profile {tl:6.2f} ({tl - Tm:+5.2f})  one P {tu:6.2f} ({tu - Tm:+5.2f})")
            rebL, rebU = res[True] - d["TN"], res[False] - d["TN"]
            missL.append(rebL); missU.append(rebU)
            spreadL, spreadU = max(missL) - min(missL), max(missU) - min(missU)
            worstL = max(missL, key=abs)
            out.append(f"    top {arm} {top:.3f} kPa: reboiler {res[True]:.2f} C on the profile"
                       f" ({rebL:+.2f} K), {res[False]:.2f} C on one pressure ({rebU:+.2f} K);"
                       f" misses span {spreadL:.2f} K on the profile, {spreadU:.2f} K on one P;"
                       f" worst profile miss {worstL:+.2f} K")
            out.extend(rows)
            if arm == "derived":
                summary.append(f"run {run}: reboiler {res[True]:.2f} C (profile) / {res[False]:.2f} C"
                               f" (one P) vs {d['TN']} C, span {spreadL:.2f} K")
                if abs(rebL) > TOL_REB:
                    fails.append(f"(a) run {run}: the profile's reboiler misses by {rebL:+.2f} K (> {TOL_REB} K)")
                if not abs(rebL) < abs(rebU):
                    fails.append(f"(a) run {run}: the profile ({rebL:+.2f} K) is not closer than one P ({rebU:+.2f} K)")
                if spreadL > TOL_SPREAD:
                    fails.append(f"(b) run {run}: the profile's misses span {spreadL:.2f} K (> {TOL_SPREAD} K)")
    if fails:
        print("check_yanagi_pressure_profile: FAILED")
        for f in fails:
            print("  " + f)
        print("\n".join(out))
        return 1
    print("check_yanagi_pressure_profile: OK -- the trayed total-reflux march on the measured tray drops"
          " of Yanagi & Sakata 1982 Table III, derived top; engine reboiler T = closed-form bubble at"
          " P_N on 8 arms (<= 1e-6 K); " + "; ".join(summary)
          + f" (ceilings {TOL_REB} K and {TOL_SPREAD} K); NOT checked: the hydraulics, the tray compositions")
    print("\n".join(out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
