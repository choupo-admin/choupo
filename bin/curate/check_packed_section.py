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

  (10) THE BED'S STAGES (C755 R9).  On test A the count of TransferUnits.H BedStages, fed with the
      kernel's own state, is A 2, N_th 2 x 0.5/ln 2, HETP ln 2 m, liquid share 0.5, and Kremser's
      cascade of that many stages leaves the solute the bed leaves (1e-5: the box scheme at M 80).
      On packedAbsorber01 and 02 the published HETP_equivalent times the number of stages RECOUNTED
      HERE from the case's own profile.csv and inlets is the bed's height (1e-5), the profile's
      lambda, the absorption factor and the liquid film's share are the recomputed ones, and a
      second count that uses none of that arithmetic -- equilibrium stages stepped off between the
      profile's operating line and its equilibrium line, the way of a McCabe-Thiele drawing --
      agrees within 5 % (it read 2.1 and 2.6 % more: lambda varies along both beds).  The published
      N_OG and H_OG are the sum of dy/(y - m x) over the same profile (1e-5), on case 07 too.  On
      packedAbsorber05 the absorption factor and the HETP are ABSENT (its lambda is 1e-9) and the
      share is the one of the film as it acted, enhancement included.  THE DEFECT IT NAMES: an
      equivalent HETP that does not give the bed's height back from its stage count (the height of a
      transfer unit published under the stage's name: 8.48 units for 7.88 stages on case 01), an N_OG
      whose dy leaves the solvent evaporated in the bed out of the gas total while its driving force keeps
      it (what the engine did until 2026-12-26: +0.39 % for NH3 on case 02, -15.6 % for methyl acetate on
      case 07, whose gas takes up and gives back water), and a liquid share computed with the physical k_L where the bed used the enhanced one.

  (11) THE FILM'S OWN PROFILE (C677 S0b).  filmProfile.csv of packedAbsorber05, read as a student reads
      it, for the cells at the top, the middle and the bottom of the bed: its first row is the interface
      (p*_CO2 = yI_CO2 P of that cell in profile.csv, 1e-6) and its last the bulk (p*_CO2, pH, I of the
      same row, 1e-6); -D dc/ds of CO2aq over the first interval, plus what the rate column consumes in
      the node's half slab, is the J0 of that row (1e-5); and the TOTAL CARBON flux of every interval, by
      the plain Nernst-Planck difference on the published c and potential with the D the run prints, is
      that same J0 (1e-3: the solver's own face flux is exponential, this one is linear).  Carbon does not
      accumulate in a steady film, so the flux in at the interface is the flux at every depth.  THE DEFECT
      IT NAMES: a profile printed from another film solve than the one whose flux the bed used (the cell
      above, the half-mesh bed, the pass before), which looks right in a plot.

  (12) A REACTION IN THE LIQUID, FILM AND BULK (C677 S1), on the harness
      test/c715_packed_reaction_source_check.cpp (g++ on PackedSection.cpp and LinearReactiveFilm.cpp):
      test A's bed with a first-order reaction at Ha 0.3, 2 and 10, in the film, in the bulk or in both,
      on four meshes.  The recovery and the two consumptions converge at order 2.00 +- 0.02 and Richardson
      of the two finest is the closed solution of the bed's two linear equations (EXACT_S1, 1e-7); the two
      face fluxes of every cell are those of the film solved on its own; a = b = 1 is the inert film bit
      for bit; the row that would lose its liquid inlet 24 times over in one cell gives no answer.
  (13) THE SAME ON A CASE, packedAbsorber08, from its profile.csv: what the gas gives up plus what enters
      with the liquid less what leaves is film + bulk (1e-7: the profile's digits), and each is recomputed
      cell by cell from the case's own constant: the bulk as k x times the cell's bulk volume, the film as
      N_0 - N_delta = A k_x (a - b)(x_I + x) with a and b of the Ha column.  Edited copies must refuse with the reason: a second-order law, a reverse leg, a second
      dissolved reactant, a liquid inlet lost within one cell.  THE DEFECTS IT NAMES: the film's
      consumption added to the bulk source as well (counted twice), the enhancement put on y - m x with
      the bulk's source alone (the film's own consumption missing), and a law per volume read in mol where
      the bed counts kmol (what `locus bulk;` did until 2026-12-26: 1000 times too fast).
  (14) THE BULK REACTION ALONE (C1086), packedAbsorber08 with `locus bulk;` at k = 40, 60, 200 and 300: every
      run ends, each cell's extent is k x times its bulk volume (1e-5), absorbed - out is what reacts (1e-6),
      and the recovery rises with k.  THE DEFECT IT NAMES: from about 60 to 200 the run stopped with "Newton
      did not converge" while 40 and 300 gave an answer: methanol and acetic acid start from nothing, the
      flow nearest zero cut every step, and the way in by steps was kept for a reacting film.

NOT CHECKED: the film coefficients, any measurement.

SABOTAGE (arm 14, 2026-12-26, PackedSection.cpp, restored after): the way in by steps given back to a reacting
film alone (`reacts`): FAILS at k = 60 and 200, "Newton did not converge (thermal)", exit 2; 40 and 300 stay green.
SABOTAGES (arms 12 and 13, 2026-12-26, each restored after): the film's consumption entered twice in the
liquid row (PackedSection.cpp): S1-a converges to 0.80333 against 0.79992, four rows do not converge, and the
case stops on its own closure (0.36); the enhanced coefficient put on y - m x and the film's consumption left
out of the liquid row: S1-a converges to 0.79313, S1-c to 0.76589 against 0.91963; the volume law answered in
mol (ColumnReactionRate.cpp, the engine before): packedAbsorber08 does not run at its 40 cells.
SABOTAGES (arm 11, 2026-12-26, PackedAbsorber.cpp, restored after): the table filled with the film of the
neighboring cell: FAILS three times, the ends 9.5e-2 off profile.csv, -D dc/ds at the interface and the
carbon flux 1.4e-2 off J0.
SABOTAGE (arm 10, N_OG, 2026-12-26: the engine before the correction): FAILS on packedAbsorber02
(10.6397 against 10.5982) and on the three solutes of packedAbsorber07 (methyl acetate 1.63696 against 1.94069).
SABOTAGES (arm 10, 2026-12-26, PackedAbsorber.cpp, each restored after): the bed height over the number of
transfer units published as the HETP: FAILS on both beds, 0.943 m x 7.878 stages = 7.43 m of an 8 m bed and
0.377 m x 5.871 = 2.22 m of 4 m; the liquid film's height built with the physical k_x (the enhancement
left out): FAILS on packedAbsorber05, share 0.9958 against 0.9525.
SABOTAGES (arm 8, 2026-12-15, InterfaceModel.cpp: the 1e-3 removed, restored): N_OG 12.925 vs 10.746, 20.3 % apart, FAILS.
SABOTAGES (run by hand 2026-12-15 on PackedSection.cpp, restored after): the gas box average taken on
the lower face only: arm (1) fails at all four M, y0 off by 7e-5 .. 9e-6, order 0.97-0.99; the sign
of W in the liquid row flipped: the kernel reports "Newton did not converge" and the gate fails on it.
Thermal block (2026-12-15, C715 S3a): the released heat added once more as a source in the liquid
bulk row (the double count of design 2.4): arm (6) fails, energy out - in 9.8e-5 relative and the
sensible books off; Hbar^L priced as Hbar^V (the heat of absorption lost): arm (6) fails, the
sensible books 6e-11 kW against 14.08 kW released.
"""
import csv
import json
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


def _case_output(name, unit="scrubber"):
    """(KPIs of the bed, its profile rows, inlet states, stdout, film profile rows) of one shipped absorber
    case, run in a private copy.  Raises gatekit.GateRefusal when the case does not run."""
    with gatekit.probe_copy(ABS / name) as case:
        rc, out = gatekit.run(gatekit.binary("choupoSolve"), case, inside=True)
        prof = case / f"reports/unitOperations/{unit}/profile.csv"
        if rc != 0 or not prof.exists():
            raise gatekit.GateRefusal(f"{name} did not run (exit {rc}): {out[-300:]}")
        def table(path):
            with open(path) as fh:
                return [{k: float(v) for k, v in r.items()} for r in csv.DictReader(fh)]
        rows = table(prof)
        film = table(prof.parent / "filmProfile.csv") if (prof.parent / "filmProfile.csv").exists() else []
    line = next(ln for ln in out.splitlines() if ln.lstrip().startswith(f'"{unit}": {{') and '"height_m"' in ln)
    kpis = json.loads("{" + line.strip().rstrip(",") + "}")[unit]
    feeds = {}
    for s in ("gasIn", "liquidIn"):
        line = next(ln for ln in out.splitlines() if ln.lstrip().startswith(f'"{s}": {{') and '"composition"' in ln)
        feeds[s] = json.loads("{" + line.strip().rstrip(",") + "}")[s]
    return kpis, rows, feeds, out, film


def _transfer_units(rows, feeds, sol):
    """Sum of (y below - y above)/(ybar - m xbar) over the cells, on the mole fractions of the profile."""
    y = [r["y_" + sol] for r in rows] + [feeds["gasIn"]["composition"].get(sol, 0.0)]
    x = [feeds["liquidIn"]["composition"].get(sol, 0.0)] + [r["x_" + sol] for r in rows]
    return sum((y[k + 1] - y[k]) / (0.5 * (y[k] + y[k + 1]) - r["m_" + sol] * 0.5 * (x[k] + x[k + 1]))
               for k, r in enumerate(rows))


def _nog_failures(case, kpis, rows, feeds, sols):
    """N_OG and H_OG of the bed against the count made here from its own profile (1e-5 relative)."""
    bad = []
    for sol in sols:
        n, nog, hog = _transfer_units(rows, feeds, sol), kpis[f"N_OG_{sol}"], kpis[f"H_OG_{sol}_m"]
        if abs(nog / n - 1.0) > 1e-5 or abs(nog * hog / kpis["height_m"] - 1.0) > 1e-9:
            bad.append(f"(10) {case}: N_OG_{sol} {nog:.6g} x H_OG {hog:.6g} m, the profile counts {n:.6g} transfer "
                       f"units ({100 * (nog / n - 1):+.2f} %) in {kpis['height_m']:g} m (a gas total that leaves out "
                       "the solvent evaporated in the bed lands here)")
    return bad


def _bed_books(kpis, rows, feeds, sol):
    """The bed's transfer units, stages, lambda and liquid share from the published profile alone."""
    M, Z = len(rows), kpis["height_m"]
    dz, AT = Z / M, math.pi * kpis["diameter_m"] ** 2 / 4.0
    G = [r["gasFlow_kmol_s"] for r in rows] + [feeds["gasIn"]["F"]]
    L = [feeds["liquidIn"]["F"]] + [r["liquidFlow_kmol_s"] for r in rows]
    y = [r["y_" + sol] for r in rows] + [feeds["gasIn"]["composition"].get(sol, 0.0)]
    x = [feeds["liquidIn"]["composition"].get(sol, 0.0)] + [r["x_" + sol] for r in rows]
    b = {"N": 0.0, "Nth": 0.0, "lam": 0.0, "share": 0.0, "lamOff": 0.0, "Z": Z}
    for k, r in enumerate(rows):
        m, Gk, Lk = r["m_" + sol], 0.5 * (G[k] + G[k + 1]), 0.5 * (L[k] + L[k + 1])
        ybar, xbar = 0.5 * (y[k] + y[k + 1]), 0.5 * (x[k] + x[k + 1])
        lam = m * Gk / Lk
        dN = (y[k + 1] - y[k]) / (ybar - m * xbar)
        gas = Gk * (r["yI_" + sol] - ybar) / r[f"W_{sol}_kmol_s"] * dz
        liq = lam * Lk / (r["ae_" + sol] * AT * r["kx_" + sol])
        b["N"] += dN
        b["Nth"] += dN * (lam - 1.0) / math.log(lam)
        b["lam"] += dN * lam
        b["share"] += dN * liq / (gas + liq)
        b["lamOff"] = max(b["lamOff"], abs(r["lambda_" + sol] / lam - 1.0))
    b["lam"] /= b["N"]
    b["share"] /= b["N"]
    # stages stepped off from the bottom: the gas leaving a stage is in equilibrium with the liquid
    # leaving it, and the next stage starts where the operating line carries that gas
    zf, zc = [k * dz for k in range(M + 1)], [(k + 0.5) * dz for k in range(M)]
    mm, ln_y = [r["m_" + sol] for r in rows], [math.log(v) for v in y]

    def at(xs, ys, v):
        i = min(max(sum(1 for t in xs if t <= v) - 1, 0), len(xs) - 2)
        return ys[i] + (ys[i + 1] - ys[i]) * (v - xs[i]) / (xs[i + 1] - xs[i])
    z, steps = Z, 0.0
    while steps < 200:
        y_leaving = at(zc, mm, z) * at(zf, x, z)
        if y_leaving <= y[0]:
            y_here = math.exp(at(zf, ln_y, z))
            steps += math.log(y_here / y[0]) / math.log(y_here / y_leaving)
            break
        z = at(ln_y, zf, math.log(y_leaving))
        steps += 1.0
    b["stepped"] = steps
    return b


def stages_arm(R, failures, notes):
    """Arm (10): the absorption factor, the equivalent HETP and the liquid film's share."""
    a = R["A_stages"][0]
    for key, want in (("A", 2.0), ("Nth", 1.0 / math.log(2.0)), ("HETP", math.log(2.0)), ("share", 0.5), ("N", 2.0)):
        if abs(a[key] - want) > 1e-12:
            failures.append(f"(10) test A: {key} {a[key]!r}, expected {want!r}")
    if a["counts"] != 1 or abs(a["bed_left"] - a["kremser_left"]) > 1e-5:
        failures.append(f"(10) test A: the bed leaves {a['bed_left']:.8f} of the solute, Kremser's cascade of "
                        f"its {a['Nth']:.6f} stages {a['kremser_left']:.8f}")
    said = []
    for case, sol in (("packedAbsorber01_CO2_N2_water_isothermal", "CO2"),
                      ("packedAbsorber02_NH3_air_water_adiabatic", "NH3")):
        kpis, rows, feeds, _, _ = _case_output(case)
        b = _bed_books(kpis, rows, feeds, sol)
        failures.extend(_nog_failures(case, kpis, rows, feeds, [sol]))
        hetp, A, share = (kpis.get(k) for k in (f"HETP_equivalent_{sol}_m", "absorptionFactor_" + sol,
                                                "liquidResistanceShare_" + sol))
        if None in (hetp, A, share):
            failures.append(f"(10) {case}: A {A}, HETP {hetp}, liquid share {share}: one is not published")
            continue
        if abs(hetp * b["Nth"] / b["Z"] - 1.0) > 1e-5:
            failures.append(f"(10) {case}: HETP_equivalent {hetp:.6f} m x {b['Nth']:.5f} stages recounted from the "
                            f"profile = {hetp * b['Nth']:.5f} m, the bed is {b['Z']:g} m")
        if b["lamOff"] > 1e-6 or abs(A * b["lam"] - 1.0) > 1e-6 or abs(share / b["share"] - 1.0) > 1e-5:
            failures.append(f"(10) {case}: profile lambda off by {b['lamOff']:.1e}; A {A:.7g} against "
                            f"{1.0 / b['lam']:.7g}; liquid share {share:.7g} against {b['share']:.7g}")
        off = b["stepped"] / (b["Z"] / hetp) - 1.0
        if abs(off) > 0.05:
            failures.append(f"(10) {case}: {b['Z'] / hetp:.3f} stages by HETP_equivalent, {b['stepped']:.3f} stepped "
                            f"off between the operating and equilibrium lines ({100 * off:+.1f} %, tol 5 %)")
        said.append(f"{sol} {b['Z'] / hetp:.3f} (stepped {b['stepped']:.3f})")
    kpis, rows, feeds, _, _ = _case_output("packedAbsorber07_catalytic", "hydrolyser")
    failures.extend(_nog_failures("packedAbsorber07_catalytic", kpis, rows, feeds,
                                  ("methylAcetate", "methanol", "aceticAcid")))
    kpis, rows, feeds, out, film = _case_output("packedAbsorber05_CO2_NaOH_reactive")
    b = _bed_books(kpis, rows, feeds, "CO2")
    given = [k for k in kpis if k.startswith(("absorptionFactor_", "HETP_equivalent_"))]
    share = kpis.get("liquidResistanceShare_CO2", 0.0)
    if given or "no absorption factor and no HETP equivalent: lambda" not in out:
        failures.append(f"(10) packedAbsorber05 publishes {given} at lambda {b['lam']:.1e}, or does not say why it "
                        "gives none: m is the secant of a reacting liquid, not the slope of an equilibrium line")
    if abs(share / b["share"] - 1.0) > 1e-5:
        failures.append(f"(10) packedAbsorber05: liquid share {share:.7g}, recomputed with the k_x the bed used "
                        f"{b['share']:.7g} (the physical k_L in its place lands here)")
    notes.append("bed heights = HETP x stages recounted from the profile, " + ", ".join(said)
                 + f"; reactive bed gives its liquid share {share:.4f} and no HETP")
    film_profile_arm(kpis, rows, out, film, failures, notes)


def film_profile_arm(kpis, rows, out, film, failures, notes):
    """Arm (11): the published concentration profile of the electrolyte film."""
    cells = sorted({r["z_m"] for r in film})
    if len(cells) != 3:
        failures.append(f"(11) packedAbsorber05: filmProfile.csv carries {len(cells)} bed heights, expected 3")
        return
    m = re.search(r"D \[m2/s\]:((?: \S+ \S+)+?)\.\n", out)
    D = dict(zip(m.group(1).split()[::2], map(float, m.group(1).split()[1::2]))) if m else {}
    names = [k[2:-7] for k in film[0] if k.startswith("c_") and k.endswith("_mol_m3")]
    carbon = {n: CHARGE[n] for n in names if "CO" in n}
    if "CO2aq" not in D or not set(carbon) <= set(D):
        failures.append(f"(11) the run prints D for {sorted(D)}; the carbon species are {sorted(carbon)}")
        return
    worst_end = worst_face = worst_carbon = 0.0
    for z in cells:
        row = min(rows, key=lambda r: abs(r["z_m"] - z))
        f = [r for r in film if r["z_m"] == z]
        ends = [(f[0]["pStar_CO2_Pa"], row["yI_CO2"] * row["P_Pa"]), (f[-1]["pStar_CO2_Pa"], row["pStar_CO2_Pa"]),
                (f[-1]["pH"], row["pH_bulk"]), (f[-1]["I_mol_kg"], row["I_bulk_mol_kg"]),
                (f[0]["s_over_delta"] + 1.0, 1.0), (f[-1]["s_over_delta"], 1.0)]
        worst_end = max([worst_end] + [abs(a / b - 1.0) for a, b in ends])
        J0 = row["J0_CO2_mol_m2_s"]
        fick = D["CO2aq"] * (f[0]["c_CO2aq_mol_m3"] - f[1]["c_CO2aq_mol_m3"]) / (f[1]["s_m"] - f[0]["s_m"])
        half = 0.5 * (f[1]["s_m"] - f[0]["s_m"]) * f[0]["rate_CO2aq_mol_m3_s"]
        worst_face = max(worst_face, abs((fick + half) / J0 - 1.0))
        for a, b in zip(f, f[1:]):
            h, dphi = b["s_m"] - a["s_m"], b["potential_F_RT"] - a["potential_F_RT"]
            J = 0.0
            for n, zi in carbon.items():
                ca, cb = a[f"c_{n}_mol_m3"], b[f"c_{n}_mol_m3"]
                J -= D[n] * ((cb - ca) + zi * 0.5 * (ca + cb) * dphi) / h
            worst_carbon = max(worst_carbon, abs(J / J0 - 1.0))
    if worst_end > 1e-6:
        failures.append(f"(11) packedAbsorber05: an end of the film profile is not the interface or bulk value of "
                        f"profile.csv, worst {worst_end:.2e} (tol 1e-6)")
    if worst_face > 1e-5:
        failures.append(f"(11) packedAbsorber05: -D dc/ds of CO2aq at the interface misses the printed J0 by "
                        f"{worst_face:.2e} (tol 1e-5)")
    if worst_carbon > 1e-3:
        failures.append(f"(11) packedAbsorber05: the carbon flux of the published profile misses J0 by "
                        f"{worst_carbon:.2e} at some depth (tol 1e-3)")
    notes.append(f"film profile of 3 cells: ends = profile.csv to {worst_end:.0e}, -D dc/ds at the interface = J0 to "
                 f"{worst_face:.0e}, carbon flux at every depth = J0 to {worst_carbon:.0e}")


CHARGE = {"CO2aq": 0, "HCO3": -1, "CO3": -2, "NaHCO3": 0, "NaCO3": -1}     # carbon species of packedAbsorber05


#  Test A's bed with r = k' c_A in the liquid, film share of the liquid 0.05: recovery, and what the film
#  and the bulk consume over what is absorbed (the bed's 2 x 2 linear system, by its eigenvalues).
EXACT_S1 = {
    "A": (0.69714029, 0.0, 0.0), "S1-a": (0.79991611, 0.08304285, 0.77622228),
    "S1-a0": (0.78943408, 0.0, 0.83468739), "S1-b": (0.93216857, 0.74596246, 0.46373997),
    "S1-b0": (0.86162798, 0.0, 1.21714209), "S1-c": (0.91963476, 1.09532940, 0.0),
    "S1-d'": (0.97365202, 0.99990968, 0.00009024), "S1-e": (0.97365062, 1.20539814, 0.0)}


def liquid_reaction_rows(failures, notes):
    """Arm (12): the bed with a reaction in film and bulk against its closed solution."""
    pk = REPO / "src/unitOperations/separation/packed"
    with tempfile.TemporaryDirectory(prefix="pk_s1_") as td:
        exe = Path(td) / "s1"
        r = subprocess.run(["g++", "-std=c++17", "-O1", "-Wall", "-Wextra", "-Wpedantic", "-I", str(REPO / "src"),
                            str(REPO / "test/c715_packed_reaction_source_check.cpp"), str(pk / "PackedSection.cpp"),
                            str(pk / "LinearReactiveFilm.cpp"), "-o", str(exe)], capture_output=True, text=True)
        if r.returncode != 0 or r.stderr.strip():
            failures.append("(12) the reaction harness did not build clean: " + r.stderr[-400:])
            return
        r = subprocess.run([str(exe)], capture_output=True, text=True, timeout=600)
    if r.returncode != 0:
        failures.append("(12) the reaction harness fails: " + "; ".join(
            ln for ln in r.stdout.splitlines() if ln.startswith("FAIL"))[:600])
    rows = {ln.split()[0]: [] for ln in r.stdout.splitlines() if ln.startswith("S1:")}
    for ln in r.stdout.splitlines():
        if ln.startswith("S1:"):
            rows[ln.split()[0]].append({k: float(v) for k, v in (p.split("=") for p in ln.split()[1:])})
    worst = 0.0
    for name, exact in EXACT_S1.items():
        run = rows.get("S1:" + name, [])
        if len(run) != 4 or not all(q["converged"] for q in run):
            failures.append(f"(12) row {name}: {len(run)} meshes, not four converged ones")
            continue
        for key, want in zip(("recovery", "filmShare", "bulkShare"), exact):
            v = [q[key] for q in run]
            if want == 0.0:
                if any(v):
                    failures.append(f"(12) row {name}: {key} {v[-1]:.3e}, expected exactly 0")
                continue
            rich = v[3] + (v[3] - v[2]) / 3.0
            worst = max(worst, abs(rich - want))
            if abs(rich - want) > 1e-7:
                failures.append(f"(12) row {name}: {key} converges to {rich:.8f}, the closed solution is {want:.8f}")
            elif name != "S1-d'" or key == "recovery":      # its two shares are converged from M 20: no order to read
                o = [math.log2(abs(a - want_) / abs(b - want_)) for a, b, want_ in ((v[0], v[1], rich), (v[1], v[2], rich))]
                if any(abs(p - 2.0) > 0.02 for p in o):
                    failures.append(f"(12) row {name}: {key} converges at order {o[0]:.3f}, {o[1]:.3f}, not 2")
        if max(abs(q["closure"]) for q in run) > 1e-12:
            failures.append(f"(12) row {name}: absorbed + in - out is not film + bulk")
    notes.append(f"first-order reaction in film and bulk at Ha 0.3, 2, 10: eight beds = their closed solution to "
                 f"{worst:.0e}, order 2")


def liquid_reaction_case(failures, notes):
    """Arm (13): packedAbsorber08's film and bulk, recomputed from its profile and its own constant."""
    name, A = "packedAbsorber08_liquid_reaction", "methylAcetate"
    kpis, rows, feeds, _, _ = _case_output(name, "absorber")
    text = (ABS / name / "system/flowsheetDict").read_text()
    k = float(re.search(r"^\s*kx\s+([0-9.eE+-]+)\s+kmol/m3/s;", text, re.M).group(1))
    L0 = kpis["L_in"] * feeds["liquidIn"]["composition"].get(A, 0.0)
    dz = kpis["height_m"] / len(rows)
    AT = math.pi * kpis["diameter_m"] ** 2 / 4
    xUp, film, bulk, off = feeds["liquidIn"]["composition"].get(A, 0.0), 0.0, 0.0, {"film": 0.0, "bulk": 0.0, "Ndelta": 0.0}
    for r in rows:
        xb = 0.5 * (xUp + r["x_" + A])
        xUp = r["x_" + A]
        Ha, area = r["Ha"], r["ae_" + A] * AT * dz
        a, b = Ha / math.tanh(Ha), Ha / math.sinh(Ha)
        want = {"bulk": k * xb * r["holdup"] * (1.0 - r["filmShare"]) * AT * dz,
                "film": area * r["kx_" + A] * (a - b) * (r["xI_" + A] + xb),
                "Ndelta": area * r["kx_" + A] * (b * r["xI_" + A] - a * xb)}
        got = {"bulk": r[f"bulkConsumed_{A}_kmol_s"], "film": r[f"filmConsumed_{A}_kmol_s"],
               "Ndelta": area * r[f"Ndelta_{A}_kmol_m2_s"]}
        for key in off:
            off[key] = max(off[key], abs(got[key] / want[key] - 1.0))
        film += got["film"]
        bulk += got["bulk"]
    for key, d in off.items():
        if d > 1e-5:
            failures.append(f"(13) {name}: {key} of a cell is {d:.2e} off its value recomputed from the profile and k = {k:g}")
    absorbed = -sum(r[f"W_{A}_kmol_s"] for r in rows)
    gap = abs(absorbed + L0 - kpis[f"x_out_{A}"] * kpis["F_liquidOut"] - film - bulk) / absorbed
    if gap > 1e-7:
        failures.append(f"(13) {name}: absorbed + in - out misses film + bulk by {gap:.2e}: {absorbed:.6e} absorbed, "
                        f"{film:.6e} in the film, {bulk:.6e} in the bulk")
    for what, edit, words in (
            ("a second-order law", [("system/flowsheetDict", "kx * x[methylAcetate]", "kx * x[methylAcetate]^2")], "it has order 2 in"),
            ("a reverse leg", [("system/flowsheetDict", "kx * x[methylAcetate]",
                                "kx * (x[methylAcetate] - x[methanol]*x[aceticAcid])")], "with the products together"),
            ("a second dissolved reactant", [("system/flowsheetDict", "component methanol;      nu  1;",
                                              "component methanol;      nu -1;")], "carries ONE dissolved reactant"),
            ("a rich liquid inlet", [("0/liquidIn", "water    120 kmol/h;", "water 119.4 kmol/h; methylAcetate 0.6 kmol/h;")],
             "times over in the first cell")):
        with gatekit.probe_copy(ABS / name) as case:
            for rel, old, new in edit:
                t = (case / rel).read_text()
                if old not in t:
                    raise gatekit.GateRefusal(f"{name}/{rel} no longer carries `{old}`")
                (case / rel).write_text(t.replace(old, new))
            rc, out = gatekit.run(gatekit.binary("choupoSolve"), case, inside=True)
        if rc == 0 or words not in out:
            failures.append(f"(13) {what} under `locus liquid;`: exit {rc}, and the reason (\"{words}\") is "
                            f"{'printed' if words in out else 'missing'}")
    notes.append(f"packedAbsorber08 at Ha {kpis['Ha_max']:.2f}: film {film:.3e} + bulk {bulk:.3e} kmol/s = absorbed + in - out "
                 f"to {gap:.0e}, each cell recomputed from k; four misuses refused")


def bulk_reaction_case(failures, notes):
    """Arm (14): packedAbsorber08 with the film inert, at constants the direct solve stands still on."""
    name, A, got = "packedAbsorber08_liquid_reaction", "methylAcetate", {}
    for k in (40, 60, 200, 300):
        with gatekit.probe_copy(ABS / name) as case:
            gatekit.edit(case / "system/flowsheetDict", r"^\s*locus\s+liquid;", "        locus bulk;", regex=True)
            gatekit.edit(case / "system/flowsheetDict", r"^\s*kx\s+[0-9.eE+-]+\s+kmol/m3/s;", f"        kx {k} kmol/m3/s;", regex=True)
            rc, out = gatekit.run(gatekit.binary("choupoSolve"), case, inside=True)
            prof = case / "reports/unitOperations/absorber/profile.csv"
            if rc != 0 or not prof.exists():
                why = next((ln.strip() for ln in out.splitlines() if "ERROR" in ln or "did not converge" in ln), out[-200:])
                failures.append(f"(14) {name}, locus bulk, k = {k}: exit {rc}, {why[:200]}")
                continue
            with open(prof) as fh:
                rows = [{q: float(v) for q, v in r.items()} for r in csv.DictReader(fh)]
        line = next(ln for ln in out.splitlines() if ln.lstrip().startswith('"absorber": {') and '"height_m"' in ln)
        kpis = json.loads("{" + line.strip().rstrip(",") + "}")["absorber"]
        AT, dz, xUp, eaten, off = math.pi * kpis["diameter_m"] ** 2 / 4, kpis["height_m"] / len(rows), 0.0, 0.0, 0.0
        for r in rows:
            want = k * 0.5 * (xUp + r["x_" + A]) * r["holdup"] * (1.0 - r["filmShare"]) * AT * dz
            xUp = r["x_" + A]
            off, eaten = max(off, abs(r["reactionExtent_kmol_s"] / want - 1.0)), eaten + want
        absorbed = -sum(r[f"W_{A}_kmol_s"] for r in rows)
        gap = abs(absorbed - kpis[f"x_out_{A}"] * kpis["F_liquidOut"] - eaten) / absorbed
        if off > 1e-5 or gap > 1e-6:
            failures.append(f"(14) {name}, locus bulk, k = {k}: a cell's extent is {off:.1e} off k x times its bulk volume, "
                            f"and absorbed - out misses the reaction by {gap:.1e}")
        got[k] = kpis[f"recovery_{A}"]
    if list(got.values()) != sorted(got.values()):
        failures.append(f"(14) {name}, locus bulk: a faster reaction recovers less: {got}")
    notes.append("the same bed with the film inert at k " + ", ".join(f"{k}: {v:.4f}" for k, v in got.items()))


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
    try:
        stages_arm(R, failures, notes)
    except gatekit.GateRefusal as ex:
        failures.append(f"(10), (11) {ex}")
    try:
        liquid_reaction_rows(failures, notes)
        liquid_reaction_case(failures, notes)
        bulk_reaction_case(failures, notes)
    except gatekit.GateRefusal as ex:
        failures.append(f"(12), (13) {ex}")
    return gatekit.verdict(
        NAME, failures,
        "the packed-section kernel equals the note's test A table (" + "; ".join(notes)
        + "); it does NOT check the film coefficients or any measurement")


if __name__ == "__main__":
    sys.exit(main())
