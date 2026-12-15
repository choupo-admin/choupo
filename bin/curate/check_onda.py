#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the Onda (1968) packing mass-transfer correlation equals a second transcription of
its paper, and reproduces the paper's own Table 1 within the paper's stated scatter.

    bin/curate/check_onda.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  PackingOnda.cpp types Eqs (1) and (2) of Onda, Takeuchi
& Okumoto, J. Chem. Eng. Japan 1 (1968) 56-62, from a scan: the 1.45 and the exponents
0.75, 0.1, -0.05, 0.2 of the wetted area, the 0.0051, the 2/3, -1/2 and 0.4 of k_L.  A wrong
constant or exponent crashes nothing, trips no balance, and a golden pins whatever it
prints.  Held here, on numbers that do not come from PackingOnda.cpp:

  (1) THE LAW.  test/packing_onda.cpp (built with g++ on PackingOnda.cpp alone) and this file's
      own transcription of Eqs (1)-(2) give the same a_w and k_L (1e-9 relative) at every point
      of every row below.
  (2) TABLE 1 (p. 57): the paper fits its own k_L a data to alpha L^n.  The liquid properties
      are READ from the output of tutorials/props/transport/onda01_table1_liquids (this
      package's density, viscosity, surface tension, and the declared diffusivity of CO2), the
      correlation is evaluated over L = 2000-20000 kg/m2 hr and k_L a = k_L a_w is compared with
      alpha L^n.  The worst deviation is printed per row and must stay within 40 % (the
      paper claims +-20 % on k_L for Eq (2) against its data; the diffusivity is an ESTIMATE
      good to about 15 %, moving k_L about 7 %; the surface tension and a_t of the packings
      add to it).

THIS IS A FIT-CONSISTENCY CHECK, NOT AN INDEPENDENT ANCHOR: Table 1 is the paper's own data and
Eq (2) was fitted to those same data.  The paper prints no L range for Table 1, so the 2000-20000
range is an ASSUMPTION (Onda's Fig. 4 is at L = 7800).  Not checked: sigma_c of the packings (not
in the paper; Bravo & Fair 1982), the spheres' material (the paper does not say; ceramic 61
dyn/cm assumed), a_t of the Berl saddles (Billet & Schultes 1999 Table 2, 13 mm).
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
NAME = "check_onda"
CASE = "tutorials/props/transport/onda01_table1_liquids"
GACC = 9.80665
SIGMA_C = 0.061                 # N/m, ceramic (Bravo & Fair 1982 p. 163)
LS = [2000.0, 4000.0, 7800.0, 12000.0, 20000.0]     # kg/m2 hr
TOL = 0.40
EPS_SPHERE = 1.0 - 3.4 / 6.0    # a_t D_p = 6 (1 - eps) = 3.4 for spheres (p. 58)
# (label, liquid op, packing d_p [m], a_t [m2/m3], alpha, n)
ROWS = [
    ("Berl saddle 1/2-in, CCl4 25 C", "ccl4_298K", 0.0127, 545.0, 0.0862, 0.73),
    ("Sphere 1/2-in, CCl4 25 C", "ccl4_298K", 0.0127, 3.4 / 0.0127, 0.0227, 0.86),
    ("Sphere 1/2-in, CH3OH 20 C", "methanol_293K", 0.0127, 3.4 / 0.0127, 0.0735, 0.76),
    ("Sphere 1-in, CH3OH 20 C", "methanol_293K", 0.0254, 3.4 / 0.0254, 0.0389, 0.83),
]


def onda_ref(at, dp, sc, rho, mu, sig, D, Lhr):
    """Eqs (1) and (2) of Onda 1968, written again here (SI)."""
    L = Lhr / 3600.0
    x = 1.45 * (sc / sig) ** 0.75 * (L / (at * mu)) ** 0.1 \
        * (L * L * at / (rho * rho * GACC)) ** -0.05 * (L * L / (rho * sig * at)) ** 0.2
    aw = at * (1.0 - math.exp(-x))
    re_ = L / (aw * mu)
    kl = 0.0051 * re_ ** (2.0 / 3.0) * (mu / (rho * D)) ** -0.5 * (at * dp) ** 0.4 \
        * (mu * GACC / rho) ** (1.0 / 3.0)
    return aw, kl


def read_liquids(failures):
    with gatekit.probe_copy(CASE, strip=("expected", "converged", "iterations", "reports")) as c:
        rc, out = gatekit.run(gatekit.binary("choupoProps"), c, timeout=300)
    if rc != 0:
        failures.append("the props case exited %d: %s" % (rc, " | ".join(out.strip().splitlines()[-2:])[:300]))
        return {}
    liq = {}
    for op in ("ccl4_298K", "methanol_293K"):
        m = re.search(r'"name": "%s", "type": "propertyPoint", "diagnostics": (\{[^{}]*\})' % op, out)
        if not m:
            failures.append(f"no output block for {op}")
            continue
        import json
        d = json.loads(m.group(1))
        dkey = [k for k in d if k.startswith("D_L_inf_CO2")]
        need = ["rho_liquid_kernel", "viscosity_liquid", "surface_tension"]
        if any(k not in d for k in need) or not dkey:
            failures.append(f"{op}: missing property in {sorted(d)}")
            continue
        liq[op] = dict(rho=d["rho_liquid_kernel"], mu=d["viscosity_liquid"],
                       sig=d["surface_tension"], D=d[dkey[0]])
    return liq


def main():
    failures, lines = [], []
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        return gatekit.verdict(NAME, ["no C++ compiler"], "")
    liq = read_liquids(failures)
    if failures:
        return gatekit.verdict(NAME, failures, "")
    worst_all, worst_law = 0.0, 0.0
    with tempfile.TemporaryDirectory(prefix="packing_onda_") as td:
        exe = Path(td) / "packing_onda"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-I", str(REPO / "src"),
                            str(REPO / "test/packing_onda.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingOnda.cpp"),
                            "-o", str(exe)], capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            return gatekit.verdict(NAME, ["test/packing_onda.cpp did not compile: " + r.stderr[-400:]], "")
        for label, op, dp, at, alpha, n in ROWS:
            p = liq[op]
            r = subprocess.run([str(exe), repr(p["rho"]), repr(p["mu"]), repr(p["sig"]), repr(p["D"]),
                                repr(at), repr(dp), repr(SIGMA_C)] + [repr(x) for x in LS],
                               capture_output=True, text=True, timeout=60)
            if r.returncode != 0 or "PACKING_ONDA_OK" not in r.stdout:
                failures.append(f"{label}: packing_onda failed: {r.stdout[-300:]}{r.stderr[-200:]}")
                continue
            lines.append(f"{label}: rho {p['rho']:.1f} kg/m3, mu {p['mu']*1e3:.4f} mPa s, "
                         f"sigma {p['sig']*1e3:.2f} mN/m, D(CO2) {p['D']:.3e} m2/s (declared estimate)")
            worst = 0.0
            for ln in r.stdout.splitlines():
                t = ln.split()
                if not t or t[0] != "L":
                    continue
                Lhr, aw, kl = float(t[1]), float(t[3]), float(t[7])
                kla = float(t[9])
                raw, rkl = onda_ref(at, dp, SIGMA_C, p["rho"], p["mu"], p["sig"], p["D"], Lhr)
                for nm, e, w in (("a_w", aw, raw), ("k_L", kl, rkl)):
                    rel = abs(e - w) / w
                    worst_law = max(worst_law, rel)
                    if rel > 1e-9:
                        failures.append(f"(1) {label} L {Lhr:g} {nm}: engine {e!r} vs reference {w!r} ({rel:.1e})")
                want = alpha * Lhr ** n
                dev = kla / want - 1.0
                worst = max(worst, abs(dev))
                lines.append(f"    L {Lhr:8.0f} kg/m2 hr  Onda k_L a {kla:8.2f} 1/hr  alpha L^n {want:8.2f} 1/hr  "
                             f"deviation {100*dev:+6.1f} %")
            worst_all = max(worst_all, worst)
            lines.append(f"    worst deviation {100*worst:.1f} %")
            if worst > TOL:
                failures.append(f"(2) {label}: worst deviation {100*worst:.1f} % exceeds {100*TOL:.0f} %")
    print("\n".join(lines))
    return gatekit.verdict(
        NAME, failures,
        "Onda Eqs (1)-(2) equal a second transcription (worst %.1e) and reproduce Table 1's alpha L^n over "
        "L = 2000-20000 kg/m2 hr with a worst deviation of %.1f %% on %d rows -- a fit-consistency check of "
        "the correlation against its own source data, NOT an independent anchor; the paper prints no L range "
        "(assumed) and the CO2 diffusivity is an estimate" % (worst_law, 100 * worst_all, len(ROWS)))


if __name__ == "__main__":
    sys.exit(main())
