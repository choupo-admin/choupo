#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the freeze path withdraws ice where, and only where, ice is stable,
and the water it withdraws is accounted for.

    bin/curate/check_freeze_path.py [<freeze_nacl.csv> <run.log> <fpd_nacl.csv>]

THE DEFECT IT CATCHES.  The freeze path (src/propertyOps/FreezePath.cpp, low-T
slice L3, design D7) solves an outer loop on the liquid water W around the
speciation.  Two failures would leave every balance of the speciation itself
closed and print a plausible concentrate:
  * water withdrawn WRONGLY -- ice that is not W_feed - W - hydrate water (a
    sign, a basis, a hydrate counted twice): the concentrate is right for a
    water amount the books do not hold;
  * ice withdrawn where it is not stable, or not withdrawn where it is: the
    liquid's a_w differs from ice's on a point carrying ice, or exceeds it on
    a point carrying none.

WHAT IT READS (I4-I6 of the design): the CSV of freeze01_nacl_ice_path's
first operation and its log, and fpd01_nacl_freezing's CSV.  Without paths it
runs both cases in a scratch copy with the built choupoProps.
  I4  water balance  W + ice + hydrate water = feed water, |rel| <= 1e-10;
  I5  ice > 0  =>  |ln a_w - ln a_w,ice| <= 1e-9;  ice = 0  =>  ln a_w <= ln a_w,ice;
  I6  the ice onset printed by the path equals fpd01's freezing point at
      0.5 mol/kg to 1e-6 K (one ice, one Pitzer surface);
  plus the master balance (<= 1e-8) and, PRINTED NOT PINNED, the liquid
  molality against Hall, Sterner & Bodnar (1988) eq. (2).
SABOTAGE (synthesised every run): the same rows with 1e-3 kg more ice where
ice exists (water withdrawn wrongly), and with ice planted on an ice-free
row; each must FAIL the checks above, or this gate fails.
"""
import csv, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import case_records  # noqa: E402  (the probe copy has one home)
CASES = ROOT / "tutorials/props/electrolyte"


def run_case(name, scratch):
    dst = Path(scratch) / name
    case_records.copytree(CASES / name, dst)
    exe = ROOT / "choupoProps"
    if not exe.exists():
        exe = ROOT / "bin" / "choupoProps"
    p = subprocess.run([str(exe)], cwd=dst, capture_output=True, text=True,
                       env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
    if p.returncode != 0:
        sys.exit("check_freeze_path: FAIL -- %s did not run:\n%s" % (name, p.stderr[-2000:]))
    return dst, p.stdout + p.stderr


def read(path):
    with open(path) as f:
        return list(csv.DictReader(f))


def problems(rows):
    out = []
    for r in rows:
        W, ice, hyd, feed = (float(r[k]) for k in
                             ("W_liquid_kg", "ice_kg", "hydrateWater_kg", "feedWater_kg"))
        lnr = float(r["lnaw_minus_lnawice"])
        if abs(W + ice + hyd - feed) / feed > 1e-10:
            out.append("T=%s: water balance %.3e" % (r["T_K"], (W + ice + hyd - feed) / feed))
        if ice > 0.0 and abs(lnr) > 1e-9:
            out.append("T=%s: ice %.4g kg but ln a_w - ln a_w,ice = %.3e" % (r["T_K"], ice, lnr))
        if ice == 0.0 and lnr > 1e-12:
            out.append("T=%s: no ice but a_w above ice's (%.3e)" % (r["T_K"], lnr))
        if abs(float(r["masterBalanceMaxRel"])) > 1e-8:
            out.append("T=%s: master balance %s" % (r["T_K"], r["masterBalanceMaxRel"]))
        # ice is FROM the balance, not a copy of it: recompute it independently
        if abs(ice - (feed - W - hyd)) > 1e-12 * feed:
            out.append("T=%s: ice is not feed - W - hydrate water" % r["T_K"])
    return out


def main():
    if len(sys.argv) == 4:
        csvp, logp, fpdp = (Path(a) for a in sys.argv[1:])
        log = logp.read_text()
    else:
        scratch = tempfile.mkdtemp(prefix="freezepath.")
        d1, log = run_case("freeze01_nacl_ice_path", scratch)
        d2, _ = run_case("fpd01_nacl_freezing", scratch)
        d3, log3 = run_case("freeze02_phosphate_buffer", scratch)
        csvp, fpdp = d1 / "freeze_nacl.csv", d2 / "fpd_nacl.csv"
    if len(sys.argv) == 4:
        d3 = None
    rows = read(csvp)
    bad = problems(rows)
    if bad:
        sys.exit("check_freeze_path: FAIL -- " + "; ".join(bad[:5]))
    nIce = sum(1 for r in rows if float(r["ice_kg"]) > 0)
    if nIce == 0 or nIce == len(rows):
        sys.exit("check_freeze_path: FAIL -- the path must hold rows with AND without ice (%d of %d)" % (nIce, len(rows)))

    # I6: one ice, one surface
    m = re.search(r"\[freezePath\] ice appears at T = ([0-9.eE+-]+) K", log)
    if not m:
        sys.exit("check_freeze_path: FAIL -- the run printed no ice onset")
    Ton = float(m.group(1))
    fpd = [r for r in read(fpdp) if abs(float(r["m"]) - 0.5) < 1e-9]
    if not fpd:
        sys.exit("check_freeze_path: FAIL -- fpd01 has no 0.5 mol/kg row")
    Tf = float(fpd[0]["Tf_K"])
    if abs(Ton - Tf) > 1e-6:
        sys.exit("check_freeze_path: FAIL -- ice onset %.9f K against fpd01's %.9f K" % (Ton, Tf))

    # Sabotage: both must fail
    s1 = [dict(r) for r in rows]
    for r in s1:
        if float(r["ice_kg"]) > 0:
            r["ice_kg"] = repr(float(r["ice_kg"]) + 1e-3)
    s2 = [dict(r) for r in rows]
    for r in s2:
        if float(r["ice_kg"]) == 0:
            r["ice_kg"] = "1e-3"; r["W_liquid_kg"] = repr(float(r["W_liquid_kg"]) - 1e-3)
            break
    if not problems(s1) or not problems(s2):
        sys.exit("check_freeze_path: FAIL -- a sabotaged path (wrong water withdrawal"
                 " or planted ice) passed the checks")

    # freeze02: water balance incl. hydrate water = 12 Mw n, and the named end
    p2 = ""
    if d3 is not None:
        r2 = read(d3 / "freeze_buffer.csv")
        bad2 = problems(r2)
        MW = 0.018015   # water.dat MW 18.015
        for r in r2:
            n = float(r["n_disodiumHydrogenPhosphateDodecahydrate_mol"])
            n2 = float(r["n_sodiumDihydrogenPhosphateDihydrate_mol"])
            hw = 12.0 * MW * n + 2.0 * MW * n2
            if abs(float(r["hydrateWater_kg"]) - hw) > 1e-9 * max(1.0, hw):
                bad2.append("T=%s: hydrate water %s != 12 Mw n + 2 Mw n2" % (r["T_K"], r["hydrateWater_kg"]))
        if bad2:
            sys.exit("check_freeze_path: FAIL (freeze02) -- " + "; ".join(bad2[:5]))
        m3 = re.search(r"INVARIANT POINT at T_e = ([0-9.]+) K", log3)
        if not m3 or not 262.0 < float(m3.group(1)) < 266.5:
            sys.exit("check_freeze_path: FAIL -- freeze02 no longer ends at the ice + Na2HPO4.12H2O"
                     " + NaH2PO4.2H2O invariant point near 264.3 K (measured eutectic 263.25 K;"
                     " a kernel or parameter change: re-read the case header)")
        if not any(float(r["n_disodiumHydrogenPhosphateDodecahydrate_mol"]) > 0 for r in r2):
            sys.exit("check_freeze_path: FAIL -- freeze02 forms no Na2HPO4.12H2O")
        p2 = ("; freeze02: %d points, water balance and hydrate water hold, path ends"
              " at the invariant point T_e = %s K (last row %.2f C)" % (len(r2), m3.group(1), float(r2[-1]["T_C"])))

    # Hall 1988 eq. 2, printed not pinned
    worst = 0.0
    for r in rows:
        if float(r["ice_kg"]) <= 0:
            continue
        mNa = float(r["m_Na"])
        S = 100.0 * mNa * 58.443 / (1000.0 + mNa * 58.443)
        theta = 0.6037 * S + 5.812e-4 * S ** 3
        worst = max(worst, abs(-float(r["T_C"]) - theta))
    last = rows[-1]
    print("check_freeze_path: OK -- %d points, %d with ice; water balance <= 1e-10 and"
          " a_w = a_w,ice to 1e-9 on every ice row, no ice row above ice's a_w; the ice"
          " appears at %.7f K, fpd01's freezing point at 0.5 mol/kg is %.7f K (%.1e K apart);"
          " liquid at %.2f C: %.4f mol/kg Na, Hall 1988 eq. 2 depression differs by at most"
          " %.3f K over the ice rows (printed, not pinned); both sabotages (1e-3 kg of ice"
          " withdrawn wrongly; ice planted on an ice-free row) fail%s."
          % (len(rows), nIce, Ton, Tf, abs(Ton - Tf), float(last["T_C"]),
             float(last["m_Na"]), worst, p2))


if __name__ == "__main__":
    main()
