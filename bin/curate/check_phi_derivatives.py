#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the cubic EoS's ANALYTIC d ln phi / dn, dT, dP are right (C545, the phi side).

    bin/curate/check_phi_derivatives.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT (C545, 2026-11-29).  The column MESH
assembles its Jacobian from d ln phi / dx, dT, dP.  A WRONG analytic derivative
(a dropped term of the implicit root step dZ, a missing d beta/dT in the
temperature direction) does not fail a run: Newton with an inexact Jacobian
still converges on an easy column, only slower, or stalls on a hard one.  And
the cheap checks are BLIND to the likeliest error: sum_i x_i ln phi_i = G^R/RT
is stationary in Z at a root, so the sum identities (sum x dlnphi/dT = -H^R/RT^2,
sum x dlnphi/dP = (Z-1)/P) cannot see a wrong dZ/dT -- the design's measured
sabotage `cubicBetaT` passes both and fails only the per-component finite
difference.  This gate therefore holds BOTH arms: the identities (round-off
cheap) and the per-component finite difference of the engine's own ln phi
(the arm that cannot be dropped).

WHAT IS CHECKED (bin/curate/_phiDerivativeProbe.cpp, built against libchoupo in a
mkdtemp, run from the repository root so the catalogue records resolve):
  models: SRK and PR (propane, n-butane, n-hexane, benzene, with kij) and PR +
  Mathias-Copeman alpha + Jhaveri-Youngren volume translation (methanol +
  water; the shifts and kij are ILLUSTRATIVE, they exercise the code path), and
  (C545 S2) SRK on the zero-pressure excess-Gibbs rules MHV1 and MHV2 with the
  catalogue's NRTL pair (methanol-water), a UNIQUAC pair (benzene-ethanol) and a
  Wilson pair (benzene-ethanol), the second partials fed by the activity model's
  analytic lnGammaDerivatives; the T identity there is held to 2e-6 against the
  engine's H^R because the engine's H^E is a 0.05 K finite difference
  (ActivityModel::excessEnthalpy) while the analytic derivative is not; 200
  seeded random (T, P, x) per model and per root, T 250-620 K, P 0.5-80 bar
  log-uniform, so liquid-like, vapour-like, supercritical and pseudo-root
  states all occur.
  (a) the analytic M_ik = N d ln phi_i / d n_k, T dlnphi_i/dT and P dlnphi_i/dP
      against a 4th-order central difference of the ENGINE's ln phi (mole
      numbers perturbed, composition renormalised), error / max(1, max|FD|)
      < 1e-5 (a state whose stencil straddles a root switch is skipped and
      counted);
  (b) Gibbs-Duhem sum_i x_i M_ik = 0, Euler and the symmetry M_ik = M_ki, 1e-10;
  (c) sum x dlnphi/dP = (Z-1)/P at 1e-10 and sum x dlnphi/dT = -H^R/(R T^2)
      against the engine's own Z and H^R at the root asked, 1e-8
      (pseudo-root states carry no identity and only (a) judges them);
  (d) n = 1 (M = 0), x_i = 0 and x_i = 1e-10 (one-sided stencils);
  (e) the base-class DEFAULT (finite differences inside the model, what every
      model without an override gets) agrees with the analytic derivatives
      below 1e-4.
The self-test (bin/curate/check_gate_selftest.py, nightly tier) re-builds the
engine with the design's sabotages `cubicIB` (the d I/dB term dropped) and
`cubicBetaT` (d beta/dT dropped in the temperature direction) and `mhvQ2` (the q2
term of the MHV composition derivative (C8) dropped) and demands this gate FAIL
on each.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src/thermo/equationOfState", "bin/curate/_phiDerivativeProbe.cpp")
LIMITS = {"dx": 1e-5, "dT": 1e-5, "dP": 1e-5, "gibbsDuhem": 1e-10, "symmetry": 1e-10,
          "euler": 1e-10, "pIdentity": 1e-10, "tIdentity": 1e-8, "defaultVsAnalytic": 1e-4,
          "lnphiVsEngine": 1e-5}
# PC-SAFT: the T identity is held against the engine's NUMERIC H^R (a finite
# difference of a_res: 2e-6); the P identity against the engine's own density, a
# root of a numerically differentiated pressure that is chaotic at its 1e-9 noise
# floor (a perturbation of 1e-16 in x moves it), so 1e-8; and the base-class default,
# which differences the engine's NUMERIC ln phi, is compared on gas-like states only
# (Z >= 0.7: in a liquid its noise over a 1e-6 step is order one, measured 0.9, the
# reason the override exists).
LIMITS_PCSAFT = dict(LIMITS, tIdentity=2e-6, pIdentity=1e-8, defaultVsAnalytic=5e-2)
# MHV (C545 S2): the engine's H^R carries H^E from ActivityModel::excessEnthalpy, a
# 0.05 K central difference, while the analytic d ln phi/dT carries the analytic
# d ln gamma/dT: the T identity closes to that difference's truncation (2e-6), not to
# round-off.  Every other limit is the cubic's.
LIMITS_MHV = dict(LIMITS, tIdentity=2e-6, defaultVsAnalytic=5e-4)
MHV_MODELS = ("SRK-MHV1-NRTL", "SRK-MHV2-NRTL", "SRK-MHV1-UNIQUAC", "SRK-MHV2-Wilson")
N_STATES = 200
SEED = 545


def main():
    root = gatekit.repo
    cxx = shutil.which("g++") or shutil.which("clang++")
    libs = sorted((root / "build").glob("*/libchoupo.so"))
    if not cxx or not libs:
        return gatekit.verdict("check_phi_derivatives", ["no compiler or no libchoupo.so (make all)"], "")
    lib = libs[0]
    work = Path(tempfile.mkdtemp(prefix="phideriv_"))
    failures, rows, info = [], {}, []
    try:
        exe = work / "phiderivprobe"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", str(root / "src"), "-I", str(root),
                            str(root / "bin/curate/_phiDerivativeProbe.cpp"), "-L", str(lib.parent), "-lchoupo",
                            "-Wl,-rpath," + str(lib.parent), "-o", str(exe)],
                           capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            return gatekit.verdict("check_phi_derivatives",
                                   ["bin/curate/_phiDerivativeProbe.cpp did not compile: " + r.stderr[-800:]], "")
        env = dict(__import__("os").environ, CHOUPO_HOME=str(root))
        r = subprocess.run([str(exe), str(N_STATES), str(SEED)], capture_output=True, text=True,
                           timeout=1500, cwd=str(root), env=env)
        if r.returncode != 0:
            return gatekit.verdict("check_phi_derivatives",
                                   ["the probe died: " + (r.stdout + r.stderr)[-500:]], "")
        for ln in r.stdout.splitlines():
            if ln.startswith("INFO heFdVsAnalytic"):
                info.append(ln[len("INFO heFdVsAnalytic "):])
                continue
            if not ln.startswith("RESULT "):
                continue
            m = re.match(r"RESULT (.*?) states=", ln)
            vals = {k: float(v) for k, v in re.findall(r"(\w+)=([0-9.eE+-]+)", ln)}
            rows[m.group(1)] = vals
    finally:
        shutil.rmtree(work, ignore_errors=True)

    models = ("SRK", "PR", "PR+MathiasCopeman+translation", "PC-SAFT", "PC-SAFT+association") + MHV_MODELS
    wanted = [f"{m} {root_} random" for m in models for root_ in ("vapour", "liquid")]
    wanted += [f"{m} {e}" for m in models for e in ("x_i=0", "x_i=1e-10", "n=1")]
    for key in wanted:
        if key not in rows:
            failures.append(f"{key}: the probe printed no row (vacuous)")
    summary, liquidDefault = {}, {}
    for key, v in rows.items():
        tag = key.split()[0]
        pc = tag.startswith("PC-SAFT")
        limits = LIMITS_PCSAFT if pc else LIMITS_MHV if tag in MHV_MODELS else LIMITS
        if key.endswith("random"):
            if v["states"] < 0.85 * N_STATES:
                failures.append(f"{key}: only {v['states']:.0f} of {N_STATES} states compared "
                                f"({v['skipped']:.0f} skipped at a root switch): the arm is thin")
            if (v["pseudo"] < 5 and not pc) or v["identityStates"] < 50:
                failures.append(f"{key}: {v['pseudo']:.0f} pseudo-root and {v['identityStates']:.0f} identity "
                                "states: the sample does not exercise both paths")
        elif v["states"] < 20:
            failures.append(f"{key}: only {v['states']:.0f} states compared")
        bad = [f"{k} {v[k]:.2e} >= {limits[k]:.0e}" for k in limits if not v[k] < limits[k]]
        if bad:
            failures.append(f"{key}: " + "; ".join(bad))
        if pc:
            liquidDefault[tag] = max(liquidDefault.get(tag, 0.0), v.get("defaultVsAnalyticLiquid", 0.0))
        w = summary.setdefault(tag, dict.fromkeys(LIMITS, 0.0))
        for k in LIMITS:
            w[k] = max(w[k], v[k])
    lines = [f"{t}: dx {w['dx']:.1e}, dT {w['dT']:.1e}, dP {w['dP']:.1e}, Gibbs-Duhem {w['gibbsDuhem']:.1e}, "
             f"symmetry {w['symmetry']:.1e}, P identity {w['pIdentity']:.1e}, T identity {w['tIdentity']:.1e}, "
             f"default-vs-analytic {w['defaultVsAnalytic']:.1e}"
             + (f" (liquid states, reported: {liquidDefault[t]:.1e})" if t in liquidDefault else "")
             for t, w in summary.items()]
    return gatekit.verdict("check_phi_derivatives", failures,
                           "cubic analytic d ln phi/dn, dT, dP (SRK, PR, PR+Mathias-Copeman+translation, both roots, "
                           f"{N_STATES} seeded states per model and root) equal 4th-order central FD of the engine's ln phi, "
                           "Gibbs-Duhem + symmetry + Euler to 1e-10, P identity 1e-10, T identity 1e-8, edge arms n=1 / x_i=0 / x_i=1e-10 ("
                           + "; ".join(lines) + ")"
                           + (" [MHV standing inconsistency, H^E FD vs analytic: " + "; ".join(info) + "]" if info else ""))


if __name__ == "__main__":
    sys.exit(main())
