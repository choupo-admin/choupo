#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the ANALYTIC d ln Psat / dT of every vapour-pressure form is right.

    bin/curate/check_psat_derivatives.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C545 step 3, 2026-11-29).  The column
MESH's chain-rule Jacobian takes d ln K_i/dT = d ln gamma_i/dT + d ln Psat_i/dT
import sys
sys.path.insert(0, __import__("os").path.dirname(__import__("os").path.abspath(__file__)))
import catalogue  # noqa: E402
from each record's own vapour-pressure correlation.  A wrong slope (the ln 10
of Antoine's base-10 logarithm dropped, a sign in the IF97 region-4 chain rule,
the continuation's -s/T^2 taken as -s/T) does not fail a run: the Newton still
converges on an easy column with a slightly wrong Jacobian, only slower, and
stalls on a hard one.  Nothing downstream says which slope is wrong; it is
visible only against a finite difference of the value the same home returns.

WHAT IS CHECKED (test/psat_derivatives_check.cpp, built against libchoupo in a
mkdtemp, run from the repository root):
  * EVERY component record of data/standards/components that declares a
    vapour-pressure law: VaporPressureModel::dlnPsat_dT against a sixth-order
    central difference of ln Psat_Pa, at 24 temperatures over the record's
    declared Trange (the correlation's own formula) and at 12 on the two
    continuations (ln P linear in 1/T below T_lo and above T_hi);
  * the IF97 region-4 saturation equation at 400 temperatures over
    273.15-647.096 K, and each Helmholtz reference equation (the Clapeyron
    slope of its Maxwell solution) at 40 temperatures up to 0.5 % below its
    critical temperature;
  * relative error < 1e-8 for the closed forms and for the Helmholtz
    Clapeyron slope (measured 8e-12);
  * COVERAGE: every `model <word>;` a text scan finds in a `vaporPressure`
    block of the catalogue is a form the driver exercised on at least one
    record -- a new correlation form with no derivative check fails here.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src/thermo/vaporPressure", "src/thermo/pureFluid", "src/thermo/iapws",
              "src/thermo/equationOfState/ReferencePureFluid.cpp",
              "data/standards/components", "data/standards/parameters/Helmholtz",
              "test/psat_derivatives_check.cpp")
LIMIT_CLOSED = 1e-8
LIMIT_HELMHOLTZ = 1e-8
NAME = "check_psat_derivatives"


def forms_in_catalogue(root):
    """Every model word inside a vaporPressure block of a component record."""
    forms = set()
    for p in catalogue.paths():
        text = p.read_text(errors="replace")
        for m in re.finditer(r"\bvaporPressure\b", text):
            depth, i, start = 0, text.find("{", m.end()), None
            if i < 0 or text[m.end():i].strip():
                continue
            start = i
            while i < len(text):
                if text[i] == "{":
                    depth += 1
                elif text[i] == "}":
                    depth -= 1
                    if depth == 0:
                        break
                i += 1
            for w in re.findall(r"^\s*model\s+(\w+)\s*;", text[start:i], re.M):
                forms.add(w)
    return forms


def main():
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    libs = sorted((root / "build").glob("*/libchoupo.so"))
    if not cxx or not libs:
        return gatekit.verdict(NAME, ["no compiler or no libchoupo.so (make all)"], "")
    lib = libs[0]
    #  only the records that declare a vapour-pressure law are loaded (a mineral
    #  or an ion record has none and is not a loadable molecular component)
    names = sorted(p.stem for p in catalogue.paths()
                   if re.search(r"^\s*vaporPressure\b", p.read_text(errors="replace"), re.M))
    helm = sorted(p.stem for p in (root / "data/standards/parameters/Helmholtz").glob("*.dat"))
    work = Path(tempfile.mkdtemp(prefix="psatderiv_"))
    failures, lines = [], []
    try:
        exe = work / "psatderiv"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", str(root / "src"), "-I", str(root),
                            str(root / "test/psat_derivatives_check.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            return gatekit.verdict(NAME, ["test/psat_derivatives_check.cpp did not compile: " + r.stderr[-800:]], "")
        args = list(names)
        for h in helm:
            args += ["--helmholtz", h]
        r = subprocess.run([str(exe), *args], capture_output=True, text=True, timeout=900, cwd=str(root))
        res = re.search(r"^RESULT worst=(\S+) noLaw=(\d+) failedLoad=(\d+)", r.stdout, re.M)
        if r.returncode != 0 or not res:
            return gatekit.verdict(NAME, ["the check did not run: " + (r.stdout + r.stderr)[-600:]], "")
        if int(res.group(3)):
            ff = re.search(r"^FIRSTFAIL (.*)$", r.stdout, re.M)
            failures.append(f"{res.group(3)} record(s) did not load (first: {ff.group(1) if ff else '?'})")
        seen = {}
        for m in re.finditer(r"^FORM (\S+) records=(\d+) points=(\d+) worst=(\S+) at=(\S+)", r.stdout, re.M):
            form, nrec, npts, worst, at = m.group(1), int(m.group(2)), int(m.group(3)), float(m.group(4)), m.group(5)
            seen[form] = npts
            limit = LIMIT_HELMHOLTZ if form == "Helmholtz" else LIMIT_CLOSED
            if npts == 0 and not form.endswith(":continued"):
                failures.append(f"{form}: no point was compared (vacuous)")
            if not worst < limit:
                failures.append(f"{form}: analytic vs finite difference {worst:.2e} >= {limit:.0e} at {at}")
            lines.append(f"{form} {nrec} records/{npts} points {worst:.1e}")
        for f in sorted(forms_in_catalogue(root)):
            if not seen.get(f):
                failures.append(f"vapour-pressure form '{f}' is declared in data/standards/components and no"
                                " record exercised its derivative (the selected law of every record is checked;"
                                " add a record that selects it, or extend the driver)")
        if not seen.get("IF97-region4"):
            failures.append("the IF97 region-4 slope was not exercised")
        if helm and not seen.get("Helmholtz"):
            failures.append("no Helmholtz reference equation was exercised")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return gatekit.verdict(NAME, failures,
                           "analytic d ln Psat/dT equals a 6th-order central difference of the value, relative < 1e-8"
                           ", every record's law over its Trange and both continuations ("
                           + "; ".join(lines) + ")")


if __name__ == "__main__":
    sys.exit(main())
