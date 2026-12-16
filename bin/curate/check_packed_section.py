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

  (6) THERMAL BLOCK, ANALYTIC SURFACE (C715 S3a, design 2.4).  Hbar^L as the derivative of the
      liquid surface equals the exact partial molar enthalpy: 1e-9 relative on a linear surface
      at x_s = 0, 1e-6, 0.05, and on a surface with an excess enthalpy A x_s x_w (Hbar = h_i +
      A x_j^2) to 1e-5 at x_s 1e-6 (the difference is centred at x_s = step there) and 1e-9 at
      0.05; Euler's sum x.Hbar = h to 1e-9.  An adiabatic dilute probe (2 % solute, gas saturated
      with the solvent, 20 cells): Newton converged in <= 8 steps with a step from above 1e-9
      that at least squares the residual (quadratic), energy out = in to 1e-12 relative, and the
      heat released, sum W (Hbar^L - Hbar^V), equals -(W_s dHs + W_w lam) of the surface's own
      constants to 1e-8 and the sensible heat the four end streams carry away to 1e-8.  A heat
      of absorption added as a source on top of the surface would double the released heat
      against the sensible books.
  (7) THERMAL BLOCK ON A REAL PACKAGE: test/packed_section_thermal_check.cpp, built against
      build/ libchoupo (skipped with a FAIL when the library is absent): the Henry solute's Hbar
      read off H_stream_formation equals henryLegEnthalpy + the pressure leg to 1e-6 (CO2 and NH3,
      three temperatures, x = 0 and 1e-6), the solvent's its pure liquid and Euler's sum to 1e-9;
      the NH3-N2-water adiabatic probe converges quadratically and closes to 1e-9.

  (8) UNITS IDENTITY (C715 E1b): `interface speciatedBulk` against `molecularHenry` on one duty at a
      free fraction >= 0.98: N_OG within 3 %.  Names the mol/kmol slip in the speciated liquid film.

  (9) THE HIGH-FLUX FILM (C715 E4b): test/high_flux_film.cpp on HighFluxFilm.H alone: Xi's
      low-flux series to round-off, the stagnant-carrier bootstrap (Taylor & Kooijman eq 3.82) at
      Phi 2.64 to 1e-15, the frozen factor = 1/(1-y)_logmean and = the linearised drift at dy 1e-8,
      Ackermann's q_s against Treybal's Illustration 3.7 (875 W/m2, 3 printed digits).  Names a
      Xi with the sign of Phi flipped (Treybal's toward-the-interface convention): arm D fails.

NOT CHECKED: the kernel's use inside a unit (S2b, S3b), the film coefficients, any measurement.

SABOTAGES (arm 8, 2026-12-15, InterfaceModel.cpp: the 1e-3 removed, restored): N_OG 12.925 vs 10.746, 20.3 % apart, FAILS.
SABOTAGES (run by hand 2026-12-15 on PackedSection.cpp, restored after): the gas box average taken on
the lower face only: arm (1) fails at all four M, y0 off by 7e-5 .. 9e-6, order 0.97-0.99; the sign
of W in the liquid row flipped: the kernel reports "Newton did not converge" and the gate fails on it.
Thermal block (2026-12-15, C715 S3a): the released heat added once more as a source in the liquid
bulk row (the double count of design 2.4): arm (6) fails, energy out - in 9.8e-5 relative and the
sensible books off; Hbar^L priced as Hbar^V (the heat of absorption lost): arm (6) fails, the
sensible books 6e-11 kW against 14.08 kW released.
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


LIB = REPO / "build" / "linux64Gcc"


def thermal_package_check(failures, notes):
    """Arm (7): the thermal block on a real package (needs build/ libchoupo)."""
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        failures.append("(7) no compiler or no build/linux64Gcc/libchoupo.so -- build first")
        return
    with tempfile.TemporaryDirectory(prefix="pst_") as td:
        exe = Path(td) / "pst"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-Wall", "-Wextra", "-Wpedantic",
                            "-I", "src", "-I", ".", "test/packed_section_thermal_check.cpp",
                            "-L", str(LIB), "-lchoupo", f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=REPO, capture_output=True, text=True, timeout=900)
        if r.returncode != 0 or r.stderr.strip():
            failures.append("(7) the package check did not build cleanly: " + r.stderr[-600:])
            return
        p = subprocess.run([str(exe)], cwd=REPO, capture_output=True, text=True, timeout=600)
    rows = [ln for ln in p.stdout.splitlines() if re.match(r"(PASS|FAIL) ", ln)]
    bad = [ln for ln in rows if ln.startswith("FAIL")]
    if p.returncode != 0 or bad or len(rows) < 13 or "NOT_CONVERGED" in p.stdout:
        failures.append("(7) package check: " + "; ".join(bad or [p.stdout[-400:] + p.stderr[-300:]]))
        return
    worst = max(float(re.search(r" rel=(\S+)", ln).group(1)) for ln in rows if ln[5:].startswith("hbar_"))
    clo = next(re.search(r"closure_rel=(\S+)", ln).group(1) for ln in rows if "probe_NH3" in ln)
    notes.append(f"Henry Hbar by the surface derivative = the C707 rung to {worst:.1e} (CO2, NH3), "
                 f"NH3 adiabatic probe closes to {clo}")


def thermal_arm(R, failures, notes):
    """Arm (6): the thermal block on the analytic surface of test/packed_section.cpp."""
    for r in R.get("hbar_linear", []):
        if max(r["rel_s"], r["rel_w"], r["euler_rel"]) > 1e-9:
            failures.append(f"(6) linear surface, x_s {r['xs']:.0e}: Hbar off the exact by "
                            f"{max(r['rel_s'], r['rel_w']):.2e} or Euler {r['euler_rel']:.2e} > 1e-9")
    for r in R.get("hbar_excess", []):
        tol = 1e-5 if r["xs"] < 1e-3 else 1e-9
        if r["rel_s"] > tol or r["rel_w"] > 1e-9 or r["euler_rel"] > 1e-9:
            failures.append(f"(6) excess surface, x_s {r['xs']:.0e}: Hbar_s off by {r['rel_s']:.2e} "
                            f"(tol {tol:.0e}), Hbar_w {r['rel_w']:.2e}, Euler {r['euler_rel']:.2e}")
    if len(R.get("hbar_linear", [])) != 3 or len(R.get("hbar_excess", [])) != 2:
        failures.append("(6) the Hbar rows are missing")
        return
    h = [r["residual"] for r in R.get("adiabatic_newton", [])]
    quad = any(1e-9 < a < 1e-2 and math.log(b) / math.log(a) > 1.8 for a, b in zip(h, h[1:]))
    if not h or h[-1] > 1e-12 or len(h) > 9 or not quad:
        failures.append(f"(6) adiabatic probe Newton history {h}: not converged in 8 steps or not "
                        f"quadratic")
    e = R["adiabatic_energy"][0]
    if e["rel"] > 1e-12:
        failures.append(f"(6) adiabatic probe energy out - in = {e['rel']:.2e} relative > 1e-12")
    q = R["adiabatic_heat"][0]
    b = R["adiabatic_books"][0]
    if q["rel"] > 1e-8 or b["rel"] > 1e-8 or not q["qAbs"] > 0.0:
        failures.append(f"(6) heat released {q['qAbs']!r} vs the surface's -(W_s dHs + W_w lam) "
                        f"{q['q_hand']!r} ({q['rel']:.2e}) and vs the sensible books "
                        f"{b['sensible_out']!r} ({b['rel']:.2e}); a source added on top of the "
                        f"surface doubles one of them")
    if R["adiabatic_euler"][0]["max_rel"] > 1e-9:
        failures.append("(6) Euler's sum on the converged interface states off by "
                        f"{R['adiabatic_euler'][0]['max_rel']:.2e}")
    notes.append(f"thermal block: Hbar = surface derivative, adiabatic probe in {len(h) - 1} Newton "
                 f"steps (last {h[-2]:.1e} -> {h[-1]:.1e}), energy closes to {e['rel']:.1e}, "
                 f"heat released {q['qAbs']:.4g} kW = W (Hbar^L - Hbar^V)")


ABS = REPO / "tutorials/steady/absorption"


def _run_case(case_dir):
    p = subprocess.run([str(REPO / "choupoSolve")], cwd=case_dir, capture_output=True, text=True,
                       timeout=600)
    m = re.search(r"NH3\s*: y_in \S+ -> y_out (\S+), x_out (\S+), absorbing, recovery (\S+) %, "
                  r"N_OG (\S+), H_OG", p.stdout)
    f = re.search(r"Free fraction of NH3 per cell: (\S+) \(min\)", p.stdout)
    if p.returncode != 0 or not m:
        return None
    return {"y_out": float(m.group(1)), "rec": float(m.group(3)), "nog": float(m.group(4)),
            "free": float(f.group(1)) if f else 1.0}


def interface_identity_arm(failures, notes):
    """Arm (8): the units identity.  `interface speciatedBulk` and `interface molecularHenry` are the
    SAME physical duty when the dissolved ammonia is >= 99 % free (a loaded liquid, 0.6 kmol/h of NH3
    already in the water), so N_OG must agree to 3 % (the free-species activity and the apparent mole
    fraction differ by the ionised <= 1 %, which moves N_OG by 1.5 %).  THE DEFECT IT NAMES: the
    liquid-film coefficient handed to the kernel in mol/(m2 s) where the kernel reads kmol/(m2 s)
    (InterfaceModel.cpp, SpeciatedBulkInterface::effective) made the liquid film 1000x too weak a
    resistance: N_OG drifted 19 % from the molecular run."""
    exe = REPO / "choupoSolve"
    if not exe.exists():
        failures.append("(8) no choupoSolve in the repository root -- build first")
        return
    with tempfile.TemporaryDirectory(prefix="pk_id_") as td:
        td = Path(td)
        spec, mol = td / "spec", td / "mol"
        shutil.copytree(ABS / "packedAbsorber04_NH3_water_speciated", spec,
                        ignore=shutil.ignore_patterns("converged", "reports", "expected", "0.*"))
        shutil.copytree(ABS / "packedAbsorber02_NH3_air_water_adiabatic", mol,
                        ignore=shutil.ignore_patterns("converged", "reports", "expected", "0"))
        # the loaded liquid and the leaner gas, on both
        li = (spec / "0/liquidIn").read_text().replace("water    120 kmol/h;",
                                                       "NH3      0.6 kmol/h;\n    water    120 kmol/h;")
        gi = (spec / "0/gasIn").read_text().replace("NH3      2.0 kmol/h;", "NH3      1.0 kmol/h;") \
                                             .replace("N2      37.1 kmol/h;", "N2      38.1 kmol/h;")
        (spec / "0/liquidIn").write_text(li)
        (spec / "0/gasIn").write_text(gi)
        shutil.copytree(spec / "0", mol / "0")
        fs = (spec / "system/flowsheetDict").read_text()
        (mol / "system").mkdir(exist_ok=True)
        (mol / "system/flowsheetDict").write_text(fs.replace("speciatedBulk;", "molecularHenry;"))
        a, b = _run_case(spec), _run_case(mol)
    if a is None or b is None:
        failures.append("(8) the speciated or the molecular twin did not run")
        return
    d = abs(a["nog"] - b["nog"]) / b["nog"]
    if a["free"] < 0.98 or d > 0.03:
        failures.append(f"(8) speciatedBulk N_OG {a['nog']:.4f} vs molecularHenry {b['nog']:.4f} "
                        f"({100 * d:.2f} % apart, tol 3 %) with the free fraction {a['free']:.4f} "
                        f"(>= 0.98 required): a unit slip in the speciated film coefficient")
    notes.append(f"speciatedBulk = molecularHenry at free fraction {a['free']:.3f}: N_OG "
                 f"{a['nog']:.3f} vs {b['nog']:.3f} ({100 * d:.2f} %)")


def high_flux_arm(failures, notes):
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        failures.append("(9) no C++ compiler to build test/high_flux_film.cpp")
        return
    with tempfile.TemporaryDirectory(prefix="high_flux_") as td:
        exe = Path(td) / "high_flux_film"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-Wall", "-Wextra", "-Wpedantic",
                            "-I", str(REPO / "src"), str(REPO / "test/high_flux_film.cpp"),
                            "-o", str(exe)], capture_output=True, text=True, timeout=300)
        if r.returncode != 0 or r.stderr.strip():
            failures.append("(9) high_flux_film build failed or warned: " + r.stderr[-400:])
            return
        r = subprocess.run([str(exe)], capture_output=True, text=True, timeout=60)
    if r.returncode != 0 or "HIGH_FLUX_FILM_OK" not in r.stdout:
        bad = [l for l in r.stdout.splitlines() if l.startswith("FAIL")]
        failures.append("(9) high-flux film: " + "; ".join(bad)[-500:])
        return
    notes.append("high-flux film: Xi limits, bootstrap, log-mean factor and Treybal 3.7 held")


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
    # (6), (7) the thermal block
    thermal_arm(R, failures, notes)
    thermal_package_check(failures, notes)
    interface_identity_arm(failures, notes)
    high_flux_arm(failures, notes)
    return gatekit.verdict(
        NAME, failures,
        "the packed-section kernel equals the note's test A table (" + "; ".join(notes)
        + "); it does NOT check the kernel inside a unit, the film coefficients, or any measurement")


if __name__ == "__main__":
    sys.exit(main())
