#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""fit_pair_series_solubility -- regress beta1 (298.15 K) and its slope in T
of ONE Pitzer pair record on the solubility of ONE salt in water, with the
solid's K(T) held (DEV.md 4c C696, slice S2b-1R).

    bin/curate/fit_pair_series_solubility.py <case> [--check]

<case> is a curation case (data/curation/electrolytes/<c>-<a>) whose
`speciate` operations, one per row of constant/experiments/<c>-<a>.dat and in
the same order, bring an excess of the salt to equilibrium with its solid.
The model's solubility is what the ENGINE leaves dissolved (the cation's
molality in each operation's CSV, over its count in the formula); the residual is ln(m_model/m_measured);
the search is Gauss-Newton with a forward-difference Jacobian, every
evaluation one run of choupoProps on a scratch copy of the case holding the
trial record at constant/parameters/Pitzer/pairs/ (the nearest record wins).
Nothing under data/standards is written.

It starts from the catalogue record's own two numbers.  Without --check it
prints the fitted values, their standard errors and correlation and the table
model against measured.  With --check it exits 1 when the converged values
differ from the record's by more than the record's printed digits: a record
or an evidence row edited after the fit.

WHY A DRIVER.  electrolyteFit takes gamma_pm and phi of one salt at one
temperature; electrolyteMixingFit takes theta and psi.  Neither regresses a
pair's temperature series on solubilities.  This is that fit with the engine
as the only evaluator; a property operation is its own slice.
"""
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
STD = ROOT / "data/standards/parameters/Pitzer/pairs"


def rows(case):
    t = (case / "constant/experiments" / f"{case.name}.dat").read_text()
    blk = re.search(r"\ndata\s*\((.*?)\);", t, re.S).group(1)
    return [tuple(map(float, ln.split()[:2])) for ln in blk.strip().splitlines()
            if ln.strip() and not ln.strip().startswith("//")]


def trial(text, b1, slope, pair):
    text, n1 = re.subn(r"(\n\s*beta1\s+)[-+0-9.eE]+(\s*;)",
                       lambda m: f"{m.group(1)}{float(b1)!r}{m.group(2)}", text)
    text, n2 = re.subn(r"(basis\s+T\s*;\s*coefficient\s+)[-+0-9.eE]+(\s*;)",
                       lambda m: f"{m.group(1)}{float(slope)!r}{m.group(2)}", text)
    if (n1, n2) != (1, 1):
        sys.exit("fit: the record must hold one `beta1 <v>;` and one"
                 " `{ basis T; coefficient <v>; }` (on beta1)")
    #  a case-local record of a catalogued name declares what it is
    return (text + '\nvariationOf ' + pair + ';\nvariationReason "trial values'
            ' of the fit driver, never kept";\n')


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    check = "--check" in sys.argv
    if len(args) != 1:
        sys.exit(__doc__)
    case = Path(args[0]).resolve()
    data = rows(case)
    record = (STD / f"{case.name}.dat").read_text()
    p0 = np.array([float(re.search(r"\n\s*beta1\s+([-+0-9.eE]+)\s*;", record).group(1)),
                   float(re.search(r"basis\s+T\s*;\s*coefficient\s+([-+0-9.eE]+)",
                                   record).group(1))])
    props = (case / "system/propsDict").read_text()
    files = re.findall(r"output\s*\{\s*file\s+([\w.]+)\s*;", props)
    cation = case.name.split("-")[0]
    #  cations per formula unit of the solid, from its excess as declared
    nu_cation = round(float(re.search(rf"\b{cation}\s+([0-9.eE+-]+)\s+mol/kg", props).group(1))
                      / float(re.search(r"HCO3\s+([0-9.eE+-]+)\s+mol/kg", props).group(1)))
    with tempfile.TemporaryDirectory(prefix="fitpair-") as tmp:
        work = Path(tmp) / case.name
        shutil.copytree(case, work)
        local = work / "constant/parameters/Pitzer/pairs"
        local.mkdir(parents=True)

        def model(p):
            (local / f"{case.name}.dat").write_text(trial(record, p[0], p[1], case.name))
            run = subprocess.run([str(ROOT / "choupoProps")], cwd=work,
                                 capture_output=True, text=True,
                                 env={"CHOUPO_HOME": str(ROOT), "PATH": "/usr/bin:/bin"})
            if run.returncode != 0:
                sys.exit("fit: the case failed:\n" + run.stderr[-1500:])
            #  the dissolved cation, to the nine digits of each operation's
            #  CSV (the log's ledger prints five)
            m = []
            for f in files:
                row = re.search(rf"^{cation},([0-9.eE+-]+),",
                                (work / f).read_text(), re.M)
                m.append(float(row.group(1)) / nu_cation)
            if len(m) != len(data):
                sys.exit(f"fit: {len(m)} saturations for {len(data)} rows")
            return np.array(m)

        meas = np.array([m for _, m in data])
        res = lambda p: np.log(model(p) / meas)
        p = p0.copy()
        #  steps well above the saturation solve's own tolerance (the residual
        #  is nearly linear in both numbers, so a wide step costs nothing)
        steps = np.array([2e-2, 5e-4])
        for _ in range(12):
            r = res(p)
            J = np.column_stack([(res(p + np.eye(2)[k] * steps[k]) - r) / steps[k]
                                 for k in range(2)])
            dp = np.linalg.lstsq(J, -r, rcond=None)[0]
            p += dp
            print(f"    step: beta1 {p[0]:.7f}  slope {p[1]:.8f}")
            if abs(dp[0]) < 2e-6 and abs(dp[1]) < 2e-8:
                break
        m = model(p)
    r = np.log(m / meas)
    cov = np.linalg.inv(J.T @ J) * (r @ r) / (len(r) - 2)
    se = np.sqrt(np.diag(cov))
    err = 100.0 * (m / meas - 1.0)
    print(f"pair {case.name}: beta1(298.15 K) = {p[0]:.6f} +- {se[0]:.3f};"
          f"  slope = {p[1]:.7f} +- {se[1]:.5f} /K;"
          f"  correlation {cov[0, 1] / (se[0] * se[1]):+.2f}")
    print("    T/K      measured   model     error")
    for (T, me), mo, e in zip(data, m, err):
        print(f"    {T:7.2f}  {me:.5f}   {mo:.5f}  {e:+6.2f} %")
    print(f"    AAD {np.mean(np.abs(err)):.2f} %   max {np.max(np.abs(err)):.2f} %"
          f"   ({len(data)} rows, 2 parameters, all in-sample)")
    if check:
        moved = (abs(p[0] - p0[0]) > 5e-6, abs(p[1] - p0[1]) > 5e-7)
        if any(moved):
            print(f"fit-pair-series: FAIL -- the record holds {float(p0[0])!r},"
                  f" {float(p0[1])!r}; the fit gives {p[0]:.6f}, {p[1]:.7f}")
            return 1
        print("fit-pair-series: OK -- the record's two numbers are the fit's")
    return 0


if __name__ == "__main__":
    sys.exit(main())
