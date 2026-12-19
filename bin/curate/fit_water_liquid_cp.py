#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""fit_water_liquid_cp.py -- the `liquidHeatCapacity` block of
data/standards/components/water.dat, DERIVED from the tree's own IAPWS-95
kernel; nobody types a coefficient.

WHAT IS FITTED.  The isobaric molar heat capacity of liquid water on the ISOBAR
THE ENGINE'S LIQUID SURFACE LIVES ON: the base liquid enthalpy is a
fixed-pressure function at P_ref = psat(298.15 K) (the record's own Wagner law,
about 3.17 kPa; src/thermo/ThermoPackage.cpp liquidPressureLegAt), and
`liquidPressureEnthalpy` adds the v(1 - alpha T) dP term from there.  Above
298 K that pressure lies below psat(T), so the liquid is IAPWS-95's metastable
root, which the kernel follows (h_molarLiquid / s_molarLiquid).  The
SATURATED-liquid cp, the design's first target, differs from this by 0.004 %
at 373 K and 1.2 % at 523 K (w1-review.md section 3, point 3).  The probe is
bin/curate/_waterCpProbe.cpp; cp is T ds/dT by a central difference, checked
against dh/dT.

THE DEGREE is the smallest whose largest relative cp residual over the window
is at most HALF the formulation's own published uncertainty (the row of
`formulations()` in src/applications/choupoProps/RecordLawChecks.cpp, read from
there: one home), so the fit adds at most 12 % to the formulation's tolerance in
quadrature.  The residual of the ROUNDED coefficients, evaluated the way the
engine evaluates them, is the one judged.  It prints the residual in cp and in
the integrated H (from 298.15 K, the Kirchhoff datum), and the extrapolation
down to 233 K and up to 623 K, where nothing is claimed: the bare polynomial and
the tangent at the window's edge, which is what the engine evaluates there
(`extrapolation linear;`, written by this script).

    fit_water_liquid_cp.py            print the table only
    fit_water_liquid_cp.py --write    rewrite the block (and its provenance entry) in water.dat
"""
import argparse, re, subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "bin" / "curate" / "_waterCpProbe.cpp"
RECORD = ROOT / "data" / "standards" / "components" / "water.dat"
CHECKS = ROOT / "src" / "applications" / "choupoProps" / "RecordLawChecks.cpp"
LO, HI = 273.16, 523.15          # the window: triple point to the top of the engine's polynomial leg
T_REF = 298.15                   # the Kirchhoff datum of the liquid
MAX_DEGREE = 9
FRACTION = 0.5                   # largest residual / formulation uncertainty


def formulation_uncertainty():
    txt = CHECKS.read_text()
    m = re.search(r'\{\s*"IAPWS-95",\s*"liquidHeatCapacity",\s*([0-9.eE+-]+)\s*,', txt)
    if not m:
        sys.exit("the IAPWS-95 row of formulations() (liquidHeatCapacity) is missing in " + str(CHECKS))
    return float(m.group(1))


def run_probe(scratch, lo, hi, step):
    exe = scratch / "waterCpProbe"
    cmd = ["g++", "-std=c++17", "-O2", f"-I{ROOT / 'src'}", f"-I{ROOT}", str(SRC),
           str(ROOT / "build" / "linux64Gcc" / "libchoupo.so"),
           "-Wl,-rpath," + str(ROOT / "build" / "linux64Gcc"), "-o", str(exe)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit("probe did not build:\n" + r.stderr[-1500:])
    env = {"CHOUPO_HOME": str(ROOT), "PATH": "/usr/bin:/bin"}
    r = subprocess.run([str(exe), str(lo), str(hi), str(step)], capture_output=True, text=True, env=env)
    if r.returncode:
        sys.exit("probe failed:\n" + r.stderr[-1500:])
    Pref, rows, refused = None, [], []
    for ln in r.stdout.splitlines():
        f = ln.split()
        if f[0] == "P": Pref = float(f[1])
        elif f[0] == "R": rows.append([float(x) for x in f[1:]])
        elif f[0] == "X": refused.append(ln)
    return Pref, np.array(rows), refused


def horner_engine(c, T):
    """Cp(T) = sum a_k T^k, summed ascending exactly as PolynomialCp::Cp."""
    out = np.zeros_like(T); pw = np.ones_like(T)
    for a in c:
        out = out + a * pw; pw = pw * T
    return out


def tangent_engine(c, t):
    """Cp(T) outside the window as PolynomialCp evaluates `extrapolation linear;`."""
    E = min(max(t, LO), HI)
    cp = horner_engine(c, np.array([E]))[0]
    slope = sum(k * a * E ** (k - 1) for k, a in enumerate(c) if k)
    return cp + slope * (t - E)


def hint_engine(c, T):
    out = np.zeros_like(T); pw = T.copy()
    for k, a in enumerate(c):
        out = out + a * pw / (k + 1); pw = pw * T
    return out


def fit(T, cp, deg):
    x = (T - 0.5 * (LO + HI)) / (0.5 * (HI - LO))
    V = np.polynomial.chebyshev.chebvander(x, deg)
    # relative-error weights (the residual is judged in %)
    cc = np.linalg.lstsq(V / cp[:, None], np.ones_like(cp), rcond=None)[0]
    pc = np.polynomial.chebyshev.cheb2poly(cc)             # in x
    # x = (T - m)/s  ->  powers of T
    m, s = 0.5 * (LO + HI), 0.5 * (HI - LO)
    P = np.polynomial.Polynomial(pc)(np.polynomial.Polynomial([-m / s, 1 / s]))
    c = np.zeros(deg + 1); c[:len(P.coef)] = P.coef
    return np.array([float(f"{v:.15g}") for v in c])        # the text written is the text judged


def render(c):
    return "(" + "  ".join(f"{v:.15g}" for v in c) + ")"


def block(c, deg, res_max, h_max):
    return (
"liquidHeatCapacity\n{\n"
"    //  DERIVED, not transcribed: bin/curate/fit_water_liquid_cp.py fits the isobaric\n"
"    //  cp of liquid water from the tree's IAPWS-95 kernel on the isobar the liquid\n"
f"    //  surface lives on (P_ref = psat(298.15 K), about 3.17 kPa), degree {deg}, over\n"
"    //  the window below; the script prints the residual and rewrites this block.\n"
"    //  It replaces the constant 75.5 J/(mol K) (Trange 273 373).\n"
f"    //  Largest cp residual {res_max:.3f} %, integrated H from 298.15 K within {h_max:.1f} J/mol.\n"
"    model         polynomial;\n"
f"    coefficients  {render(c)};\n"
f"    Trange        ({LO:g}  {HI:g});\n"
"    extrapolation linear;   // outside Trange: the tangent at the edge, announced (degree 7 diverges there)\n"
"    check { formulation IAPWS-95; }   // evaluated over Trange within R6-95's own cp uncertainty\n"
"}\n")


def provenance(deg, n, res_max, rms, h_max):
    return (
"    liquidHeatCapacity\n    {\n"
"        origin        regressed;\n"
f"        method        \"weighted least squares (relative error in cp) of a degree-{deg} polynomial in T to the isobaric cp of liquid water from the tree's IAPWS-95 kernel on the isobar P_ref = psat(298.15 K) of the engine's liquid surface, {n} points {LO:g}-{HI:g} K\";\n"
"        fittedBy      \"bin/curate/fit_water_liquid_cp.py\";\n"
f"        validity      ({LO:g} {HI:g});\n"
f"        uncertainty   \"fit residual vs IAPWS-95: RMS {rms:.3f} %, max {res_max:.3f} % in cp; integrated H from 298.15 K within {h_max:.1f} J/mol; R6-95 states 0.1 % for liquid cp at these states (Fig. 3)\";\n"
"        notes         \"IAPWS R6-95(2018) Sec. 6, Fig. 3: attribution to IAPWS; nothing is claimed outside Trange, where cp continues along the tangent at the edge (extrapolation linear; the script prints it against the kernel)\";\n"
"    }\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--scratch", default="/tmp/claude-1000/s/118094048286/scratchpad/w1b")
    a = ap.parse_args()
    scratch = Path(a.scratch); scratch.mkdir(parents=True, exist_ok=True)
    U = formulation_uncertainty()
    Pref, rows, refused = run_probe(scratch, 233.15, 623.15, 0.5)
    T, cps, cph, h = rows.T
    print(f"P_ref = psat(298.15 K) = {Pref:.3f} Pa (the record's own law); kernel IAPWS-95; {len(T)} points, "
          f"{len(refused)} refused" + (" (no liquid root on the isobar at T = " + ", ".join(f"{float(r.split()[1]):g}" for r in refused[:3])
          + (" ... " + f"{float(refused[-1].split()[1]):g}" if len(refused) > 3 else "") + " K)" if refused else ""))
    print(f"cp = T ds/dT versus dh/dT: worst difference {np.max(np.abs(cps / cph - 1)) * 100:.2e} %")
    win = (T >= LO - 1e-9) & (T <= HI + 1e-9)
    Tw, cw, hw = T[win], cps[win], h[win]
    h_ref = np.interp(T_REF, T, h)
    print(f"formulation uncertainty (R6-95, liquid cp at these states, RecordLawChecks.cpp): {U * 100:.2f} %; "
          f"accepted fit residual <= {FRACTION * U * 100:.3f} %\n")
    print(" deg   max|cp res| %   rms %   max|dH| J/mol (from 298.15 K)")
    chosen = None
    for deg in range(2, MAX_DEGREE + 1):
        c = fit(Tw, cw, deg)
        r = horner_engine(c, Tw) / cw - 1
        dh = (hint_engine(c, Tw) - hint_engine(c, np.array([T_REF]))) - (hw - h_ref)
        print(f" {deg:3d}   {np.abs(r).max() * 100:10.4f}   {np.sqrt((r ** 2).mean()) * 100:7.4f}   {np.abs(dh).max():8.2f}")
        if chosen is None and np.abs(r).max() <= FRACTION * U:
            chosen = (deg, c, r, dh)
    if chosen is None:
        sys.exit(f"no degree up to {MAX_DEGREE} reaches {FRACTION * U * 100:.3f} %")
    deg, c, r, dh = chosen
    res_max, rms, h_max = np.abs(r).max() * 100, np.sqrt((r ** 2).mean()) * 100, np.abs(dh).max()
    print(f"\nCHOSEN degree {deg}: {render(c)}")
    print(f"  cp: max {res_max:.4f} % (at {Tw[np.argmax(np.abs(r))]:.2f} K), rms {rms:.4f} %; "
          f"integrated H from 298.15 K: max {h_max:.2f} J/mol (at {Tw[np.argmax(np.abs(dh))]:.2f} K); "
          f"H(523.15)-H(298.15) = {hw[-1] - h_ref:.1f} J/mol")
    print("  residual by temperature (cp %, H J/mol):")
    for t in (273.16, 298.15, 323.15, 373.15, 423.15, 473.15, 523.15):
        i = np.argmin(np.abs(Tw - t)); print(f"    {Tw[i]:7.2f} K  cp {cw[i]:8.4f}  {r[i] * 100:+8.4f} %   dH {dh[i]:+7.2f}")
    print("  extrapolation (nothing is claimed outside the window; the engine evaluates the tangent):")
    print("      T/K   cp kernel   cp polynomial   diff %   cp tangent   diff %")
    for t in (233.15, 243.15, 253.15, 263.15, 270.15, 530.15, 548.15, 573.15, 598.15, 623.15):
        i = np.argmin(np.abs(T - t))
        p = horner_engine(c, np.array([t]))[0]; q = tangent_engine(c, t)
        if abs(T[i] - t) > 0.3:
            print(f"    {t:7.2f}   (kernel: no liquid root on the isobar)   {p:8.4f}              {q:8.4f}")
            continue
        print(f"    {T[i]:7.2f}   {cps[i]:8.4f}   {p:8.4f}     {(p / cps[i] - 1) * 100:+7.3f}    {q:8.4f}   {(q / cps[i] - 1) * 100:+7.3f}")
    Te = np.arange(233.15, 623.151, 1.0)
    pe = horner_engine(c, Te)
    print(f"  polynomial cp over 233.15-623.15 K: min {pe.min():.3f} at {Te[np.argmin(pe)]:.2f} K, "
          f"max {pe.max():.3f}; positive everywhere: {bool((pe > 0).all())}")
    if a.write:
        txt = RECORD.read_text()
        pat = re.compile(r"^liquidHeatCapacity\n\{.*?^\}\n", re.S | re.M)
        if len(pat.findall(txt)) != 1: sys.exit("expected exactly one top-level liquidHeatCapacity block")
        txt = pat.sub(lambda m: block(c, deg, res_max, h_max), txt)
        pv = re.compile(r"^    liquidHeatCapacity\n    \{.*?^    \}\n", re.S | re.M)
        new = provenance(deg, int(win.sum()), res_max, rms, h_max)
        if pv.search(txt): txt = pv.sub(lambda m: new, txt)
        else:
            k = txt.index("    liquidThermalConductivity\n    {\n        origin")
            txt = txt[:k] + new + txt[k:]
        RECORD.write_text(txt)
        print("written:", RECORD)


if __name__ == "__main__":
    main()
