#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the packed-section kernel (C715 S2a) reproduces the external note's test A, its order,
its limits and the textbook example it is held to.

    bin/curate/check_packed_section.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  A box scheme that weights the cell's inlet and outlet
mole fractions wrongly (an upwind value instead of the half-and-half average, or the gas average
taken on the wrong face) is first order, still converges to the right answer, still closes every
balance, and passes any gate that only checks "close to the analytic value".  A sign slip in the
transfer (W positive gas -> liquid in one row and the opposite in another) absorbs where it should
strip, or loses solute from both phases, and a golden would pin it.  Held here, on the OUTPUT of
test/packed_section.cpp (built with g++ on PackedSection.cpp alone, no engine, no thermo):

  (1) TEST A.  Z 1 m, g 20, l 60, ky 2, kx 3, m 1.5, a_e 40, yZ 0.003, x0 0.0002: the discrete y0 at
      M = 10, 20, 40, 80 equals the external note's table to 1e-15 ABSOLUTE; the error to the
      analytic limit falls at order 2.00 +- 0.01; Richardson of M = 40, 80 equals the limit to 1e-12.
      Arm (1b) solves the same box equations again here in Python (Gaussian elimination on the
      assembled system, other code) and agrees to 1e-14.
  (2) LIMITS.  l = m g (the profile is linear: exact at every M, 1e-15); zero flux (yZ = m x0)
      transfers exactly nothing; stripping (yZ < m x0) is the same code with the sign reversed:
      W > 0 in every cell, y0 and xZ equal the analytic stripping values, second order.
  (3) KREMSER.  The continuous dilute isothermal section IS Kremser's cascade of N stages when
      Z = N HETP, HETP = H_OG ln(1/alpha)/(1 - alpha), alpha = m g/l (Geankoplis 5th ed Eq 22.5-52,
      p. 1001); the harness's reference and the continuous solution agree to 1e-14, the discrete
      section approaches it at order 2.
  (4) GEANKOPLIS Example 22.5-3 (pp. 999-1001), design by bisection on Z with the averaged flows
      of the book: z within 1e-3 relative of the book's 1.939 m, and A = 2.758, N_OG = 2.043,
      H_OG = 0.949 m.
  (5) FULL AGAINST DILUTE.  With the running totals instead of the frozen inlet totals the answer
      moves by O(y): the relative defect falls by a factor 10 +- 0.2 per decade of concentration.

NOT CHECKED: the kernel's use inside a unit (S2b), the film coefficients, any measurement.

SABOTAGES (run by hand 2026-12-15 on PackedSection.cpp, restored after): the gas box average taken on
the lower face only: arm (1) fails at all four M, y0 off by 7e-5 .. 9e-6, order 0.97-0.99; the sign
of W in the liquid row flipped: the kernel reports "Newton did not converge" and the gate fails on it.
"""
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
NAME = "check_packed_section"

# The external note's marching table (test A, section 8), 15 digits.
TABLE = {10: 0.000907957100821, 20: 0.000908423718684, 40: 0.000908540275155,
         80: 0.000908569408157}
LIMIT_Y0, LIMIT_XZ = 0.000908579118614, 0.000897140293795
STRIP_Y0, STRIP_XZ = 0.000254920065287887, 0.000148359978237371   # analytic, scratch (design 4.1)


def build_and_run(failures):
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        failures.append("no C++ compiler to build test/packed_section.cpp")
        return None
    with tempfile.TemporaryDirectory(prefix="packed_section_") as td:
        exe = Path(td) / "packed_section"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-Wall", "-Wextra", "-Wpedantic",
                            "-I", str(REPO / "src"), str(REPO / "test/packed_section.cpp"),
                            str(REPO / "src/unitOperations/separation/packed/PackedSection.cpp"),
                            "-o", str(exe)], capture_output=True, text=True, timeout=600)
        if r.returncode != 0 or r.stderr.strip():
            failures.append("build failed or warned: " + r.stderr[-500:])
            return None
        r = subprocess.run([str(exe)], capture_output=True, text=True, timeout=120)
    if r.returncode != 0 or "PACKED_SECTION_OK" not in r.stdout or "NOT_CONVERGED" in r.stdout:
        failures.append("packed_section failed: " + r.stdout[-400:] + r.stderr[-200:])
        return None
    return r.stdout


def parse(out):
    rows = {}
    for ln in out.splitlines():
        parts = ln.split()
        if len(parts) < 2 or parts[0] == "PACKED_SECTION_OK":
            continue
        kv = dict(p.split("=", 1) for p in parts[1:] if "=" in p)
        rows.setdefault(parts[0], []).append({k: float(v) for k, v in kv.items()})
    return rows


def box_python(M, l, g, ky, kx, m, ae, Z, yZ, x0):
    """Test A's box scheme assembled as one linear system in y, x (frozen totals g, l); a second
    writing of the same equations, unknowns y_k (gas leaving cell k upward), x_k (liquid leaving
    downward), cells numbered from the top."""
    Ky = 1.0 / (1.0 / ky + m / kx)
    c = Ky * ae * (Z / M)                     # A_k Ky, area 1
    n = 2 * M
    A = [[0.0] * n for _ in range(n)]
    b = [0.0] * n
    for k in range(M):
        iy, ix = k, M + k
        yu = (k + 1 < M)                      # gas inlet above this cell: y_{k+1} or yZ
        xl = (k > 0)
        # gas: g (y_k - y_up) = c (m xbar - ybar)   [W > 0 liquid -> gas]
        # liquid: l (x_k - x_low) = -c (m xbar - ybar)
        A[iy][iy] += g - 0.0
        A[iy][iy] += 0.5 * c
        if yu:
            A[iy][k + 1] += -g + 0.5 * c
        else:
            b[iy] += g * yZ - 0.5 * c * yZ
        A[iy][ix] += -0.5 * c * m
        if xl:
            A[iy][M + k - 1] += -0.5 * c * m
        else:
            b[iy] += 0.5 * c * m * x0
        A[ix][ix] += l + 0.5 * c * m
        if xl:
            A[ix][M + k - 1] += -l + 0.5 * c * m
        else:
            b[ix] += l * x0 - 0.5 * c * m * x0
        A[ix][iy] += -0.5 * c
        if yu:
            A[ix][k + 1] += -0.5 * c
        else:
            b[ix] += 0.5 * c * yZ
    for i in range(n):                        # Gaussian elimination, partial pivoting
        p = max(range(i, n), key=lambda r: abs(A[r][i]))
        A[i], A[p], b[i], b[p] = A[p], A[i], b[p], b[i]
        for r in range(i + 1, n):
            f = A[r][i] / A[i][i]
            for j in range(i, n):
                A[r][j] -= f * A[i][j]
            b[r] -= f * b[i]
    x = [0.0] * n
    for i in range(n - 1, -1, -1):
        x[i] = (b[i] - sum(A[i][j] * x[j] for j in range(i + 1, n))) / A[i][i]
    return x[0], x[2 * M - 1]


def main():
    failures, notes = [], []
    try:
        out = build_and_run(failures)
    except gatekit.GateRefusal as ex:
        failures.append(str(ex))
        out = None
    if out is None:
        return gatekit.verdict(NAME, failures, "")
    R = parse(out)
    # (1) test A
    box = {int(r["M"]): r for r in R["A_box"]}
    for M, want in TABLE.items():
        d = abs(box[M]["y0"] - want)
        if d > 1e-15:
            failures.append(f"(1) M={M}: y0 {box[M]['y0']!r} differs from the note's table {want!r} by "
                            f"{d:.2e} > 1e-15 (a box scheme that mis-weights the half cells or flips a "
                            f"sign lands here)")
    orders = [box[M]["order"] for M in (20, 40, 80)]
    if any(abs(o - 2.0) > 0.01 for o in orders):
        failures.append(f"(1) observed order {orders}, expected 2.00 +- 0.01")
    ana = R["A_analytic"][0]
    if abs(ana["y0"] - LIMIT_Y0) > 1e-15 or abs(ana["xZ"] - LIMIT_XZ) > 1e-15:
        failures.append("(1) the harness's analytic limit differs from the note's")
    if abs(R["A_richardson"][0]["diff"]) > 1e-12:
        failures.append(f"(1) Richardson M=40/80 off the limit by {R['A_richardson'][0]['diff']:.2e}")
    for M in (10, 20):
        y0, xZ = box_python(M, 60.0, 20.0, 2.0, 3.0, 1.5, 40.0, 1.0, 0.003, 0.0002)
        if abs(y0 - box[M]["y0"]) > 1e-14 or abs(xZ - box[M]["xZ"]) > 1e-14:
            failures.append(f"(1b) M={M}: the Python box solve gives y0 {y0!r}, xZ {xZ!r}; "
                            f"the kernel {box[M]['y0']!r}, {box[M]['xZ']!r}")
    notes.append("test A M=10..80 = the note's table to 1e-15, order "
                 + "/".join(f"{o:.3f}" for o in orders))
    # (2) limits
    for r in R["alpha1"]:
        if abs(r["diff"]) > 1e-15:
            failures.append(f"(2) l = m g, M={int(r['M'])}: y0 off the linear profile by {r['diff']:.2e}")
    for r in R["zeroflux"]:
        if r["Wmax"] > 1e-18 or r["ydev"] > 1e-18:
            failures.append(f"(2) zero flux transferred: Wmax {r['Wmax']:.2e}, y deviation {r['ydev']:.2e}")
    st = {int(r["M"]): r for r in R["strip"]}
    if any(r["Wmin"] <= 0.0 for r in st.values()):
        failures.append("(2) stripping has a cell with W <= 0 (liquid -> gas must be positive)")
    sa = R["strip_analytic"][0]
    if abs(sa["y0"] - STRIP_Y0) > 1e-15 or abs(sa["xZ"] - STRIP_XZ) > 1e-15:
        failures.append("(2) the stripping analytic values differ from the design's")
    if abs(st[80]["xZ"] - STRIP_XZ) > 1e-8 or abs(st[80]["y0"] - STRIP_Y0) > 1e-8 or \
            any(abs(st[M]["order"] - 2.0) > 0.01 for M in (20, 40, 80)):
        failures.append("(2) stripping is not second order toward the analytic values")
    notes.append("alpha = 1 exact, zero flux exactly zero, stripping W > 0 at order 2")
    # (3) Kremser
    kr = R["kremser_ref"][0]
    if abs(kr["y0_kremser"] - kr["y0_continuous"]) > 1e-14:
        failures.append(f"(3) Kremser {kr['y0_kremser']!r} vs continuous {kr['y0_continuous']!r}")
    kb = R["kremser_box"]
    for a, b in zip(kb, kb[1:]):
        o = math.log2(abs(a["diff"]) / abs(b["diff"]))
        if abs(o - 2.0) > 0.02:
            failures.append(f"(3) the discrete section approaches Kremser at order {o:.3f}, not 2")
    notes.append(f"Kremser N=3 equals the continuous section to 1e-14")
    # (4) Geankoplis
    g = R["geankoplis"][0]
    if abs(g["z"] - 1.939) / 1.939 > 1e-3 or abs(g["A"] - 2.758) > 5e-4 or abs(g["Nog"] - 2.043) > 5e-4 \
            or abs(g["Hog"] - 0.949) > 5e-4:
        failures.append(f"(4) Geankoplis 22.5-3: z {g['z']:.5f} (book 1.939), A {g['A']:.4f}, "
                        f"N_OG {g['Nog']:.4f}, H_OG {g['Hog']:.4f}")
    notes.append(f"Geankoplis 22.5-3 z = {g['z']:.4f} m against 1.939")
    # (5) full against dilute
    d = R["defect"]
    ratios = [d[i]["defect"] / d[i + 1]["defect"] for i in range(3)]
    if any(abs(r - 10.0) > 0.2 for r in ratios) or d[0]["defect"] <= 0.0:
        failures.append(f"(5) dilution defect ratios per decade {ratios}, expected 10 +- 0.2")
    notes.append(f"dilution defect {d[0]['defect']:.2e} at y 0.003, O(y)")
    return gatekit.verdict(
        NAME, failures,
        "the packed-section kernel equals the note's test A table (" + "; ".join(notes)
        + "); it does NOT check the kernel inside a unit, the film coefficients, or any measurement")


if __name__ == "__main__":
    sys.exit(main())
