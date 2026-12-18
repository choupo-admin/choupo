#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: Rocha-Bravo-Fair held to MEASURED Mellapak 250Y data in water (the deviation is the result).

    bin/curate/check_packing_anchor.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  Valenz, Rejl, Sima & Linek, Ind. Eng. Chem. Res. 50 (2011)
12134, measured k_L a (O2 desorption from water, 20 C, B = 2.5-100 m/h, nitrogen at ~0.03 m/s) and the
effective area a (CO2/NaOH, Table 2, 0.63 m) on Mellapak 250Y: kLa = 2.37e-3 B^0.668 1/s (Table 1, eq 6,
a fit of their data), a = 160..243 1/m. The engine's correlations were held against nothing measured
(BRAIN C513), and Rocha-Bravo-Fair refused every aqueous liquid (sigma >= 0.055 N/m) so the question could
not even be asked. Since C715 S4b it answers (Rocha et al. 1996 eq 12, cos gamma = 5.211e-16.835 sigma above
0.055 N/m, p. 1665) and this gate computes the deviation per point and the AAD of a_e and of k_L a, prints them
and PINS them: a change of the model that moves the AAD by more than the band below fails here, and so does an
area or a kLa that silently turns right without the pins being re-read.
  - a_e: 10 points, Table 2 at uG 0.5 and 1.0 m/s (the model's a_e does not depend on the gas).
  - kLa: 8 points of the fit of Table 1 (the paper's data points are in its Figure, not tabulated), said as such;
    the model is evaluated at the 0.03 m/s of the measurement.
  - C715 S4c: the area of Tsai, Seibert, Eldridge & Rochelle 2011 (AIChE J. 57, 1173, Eq 21, p. 1177) with
    Rocha-Bravo-Fair's k_L (`effectiveArea Tsai;`) is held to the same points: a_e AAD 7.5 % (Tsai's own
    fit is 13 % at two sigma), but k_L a is then 125.9 % ABOVE the fit at every B (+29 % at 100 m/h, +309 %
    at 2.5): the Rocha film coefficient is 2-4 times high on this packing and its -49 % kLa was the area
    error cancelling it.  Tsai's fit includes Mellapak 250Y data from his own rig: Valenz is independent
    of the correlation's regression only in the rig, not in the packing.
  - C715 S4d: Wang 2015 (UT Austin PhD thesis, Appendix D, Tables D.1-D.3) MEASURED a_e, k_L and k_G point
    by point, Mellapak 250Y and Raschig Super-Ring #0.3/#0.5/#0.7, in tutorials/props/transport/
    packingAnchor02_wang2015/constant/wang2015_appendixD.dat; the engine is evaluated at each point's own
    L, u_G, T with water (and toluene in water, air) properties of the two props cases packingAnchor02/03;
    the per-point deviation and the AAD per model, quantity and packing are printed and PINNED below.
    Tsai's area fit and Wang's area data share the UT Austin rig: Valenz stays the independent set for the
    area; for k_L and k_G Wang is a measured set none of the engine's models was fitted on (Billet-Schultes
    constants for the two Super-Ring sizes are in-sample by their own fit: Billet's 1999 database).
  - Billet-Schultes: Table 2b of the 1999 paper leaves C_L and C_V blank for Mellapak 250Y (page image, read
    2026-12-15): no record can carry them (data/standards/assets/Mellapak-250Y.dat).
  - Delft: no element height h_pe is printed for the packing in Tsai 2011 or Rocha 1996.
"""
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
NAME = "check_packing_anchor"
CASE = "tutorials/props/transport/packingAnchor01_mellapak250Y_valenz"
BS = [2.5, 5.0, 10.0, 20.0, 40.0, 60.0, 80.0, 100.0]
# Table 2 of Valenz 2011 (0.63 m sampling inside the bed): B, a at uG 0.5, a at uG 1.0 (1/m)
# pinned AAD (percent) of the engine against the measurements, with its band (percentage points)
PIN_AAD_A, PIN_AAD_KLA, BAND = 74.1, 49.2, 1.0
PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI = 7.5, 125.9   # Tsai 2011 eq 21 area (C715 S4c)
PIN_AAD_KLA_TSAI_WANG = 25.0                     # Tsai area x Wang k_L against Valenz's fit (C715 S4e; set below)
WANG_DIR = "tutorials/props/transport/packingAnchor02_wang2015"
PROPS_LIQ = "tutorials/props/transport/packingAnchor02_wang2015"
PROPS_GAS = "tutorials/props/transport/packingAnchor03_wang2015_gas"
AP = {"MP250Y": 250.0, "RSR#0.3": 315.0, "RSR#0.5": 250.0, "RSR#0.7": 180.0}
PACKS = {"MP250Y": ("MP250Y", ["RBF", "TSAI", "TSAIW", "WANG"]), "RSR#0.3": ("RSR0.3", ["BS", "WANG"]),
         "RSR#0.5": ("RSR0.5", ["BS", "WANG"]), "RSR#0.7": ("RSR0.7", ["WANG"])}
# (model, packing, quantity) -> pinned AAD in percent (C715 S4d, run 2026-12-15); band +-1 point
PIN_WANG = {
    ("BS", "RSR#0.3", "a_e"): 63.0, ("BS", "RSR#0.3", "k_G"): 27.3, ("BS", "RSR#0.3", "k_L"): 215.8,
    ("BS", "RSR#0.5", "a_e"): 57.9,
    ("RBF", "MP250Y", "a_e"): 75.1, ("RBF", "MP250Y", "k_G"): 27.2, ("RBF", "MP250Y", "k_L"): 157.9,
    ("TSAI", "MP250Y", "a_e"): 7.3, ("TSAI", "MP250Y", "k_G"): 27.2, ("TSAI", "MP250Y", "k_L"): 157.9,
    # Wang 2015 Eqs 5-16, 5-17 on Wang's OWN points: a fit-consistency check, not validation (C715 S4e)
    ("WANG", "MP250Y", "k_G"): 2.5, ("WANG", "MP250Y", "k_L"): 16.5,
    ("WANG", "RSR#0.3", "k_G"): 7.3, ("WANG", "RSR#0.3", "k_L"): 7.9,
    ("WANG", "RSR#0.7", "k_G"): 11.2, ("WANG", "RSR#0.7", "k_L"): 18.7,
    ("TSAIW", "MP250Y", "a_e"): 6.4, ("TSAIW", "MP250Y", "k_G"): 27.2, ("TSAIW", "MP250Y", "k_L"): 157.9,
}
OPS01, OPS02, OPS03 = {}, {}, {}
# (model, packing) -> the op of packingAnchor02 / 03 that evaluates it (RSR#0.7 has no packing record: gate only)
OPNAME = {("RBF", "MP250Y"): "wang_MP250Y_RBF", ("TSAI", "MP250Y"): "wang_MP250Y_Tsai", ("TSAIW", "MP250Y"): "wang_MP250Y_TsaiWangGeometry",
          ("WANG", "MP250Y"): "wang_MP250Y_WangFilms", ("BS", "RSR#0.3"): "wang_RSR03_BS", ("WANG", "RSR#0.3"): "wang_RSR03_WangFilms",
          ("BS", "RSR#0.5"): "wang_RSR05_BS"}
TABLE2 = [(5, 177, 160), (10, 177, 187), (20, 191, 209), (40, 216, 220), (60, 208, 243)]


def op_diag(case, failures):
    """The packingCorrelation ops of a props case: {op name: published diagnostics}.  ONE value: the AAD the
    case PUBLISHES (the op, pinned in the case's golden) is what this gate cross-checks its own computation to."""
    import json
    with gatekit.probe_copy(case, strip=("expected", "converged", "iterations", "reports")) as c:
        rc, out = gatekit.run(gatekit.binary("choupoProps"), c, timeout=600)
    if rc != 0:
        failures.append("%s exited %d: %s" % (case, rc, " | ".join(out.strip().splitlines()[-2:])[:300]))
        return {}
    return {m.group(1): json.loads(m.group(2)) for m in re.finditer(
        r'"name": "(\w+)", "type": "packingCorrelation", "diagnostics": (\{[^{}]*\})', out)}


OP_BAND = 0.3     # percentage points: this gate's own harness against the op's published AAD (inputs identical but for the table interpolation of T)


def read_water(failures):
    import json
    with gatekit.probe_copy(CASE, strip=("expected", "converged", "iterations", "reports")) as c:
        rc, out = gatekit.run(gatekit.binary("choupoProps"), c, timeout=300)
    if rc != 0:
        failures.append("the props case exited %d: %s" % (rc, " | ".join(out.strip().splitlines()[-2:])[:300]))
        return None
    m = re.search(r'"name": "water_293K", "type": "propertyPoint", "diagnostics": (\{[^{}]*\})', out)
    if not m:
        failures.append("no output block for water_293K")
        return None
    d = json.loads(m.group(1))
    dk = [k for k in d if k.startswith("D_L_inf_O2")]
    need = ["rho_liquid_kernel", "viscosity_liquid", "surface_tension"]
    if any(k not in d for k in need) or not dk:
        failures.append("missing property in %s" % sorted(d))
        return None
    return dict(rho=d["rho_liquid_kernel"], mu=d["viscosity_liquid"], sig=d["surface_tension"], D=d[dk[0]])


def _read_ops(case, failures):
    import json
    with gatekit.probe_copy(case, strip=("expected", "converged", "iterations", "reports")) as c:
        rc, out = gatekit.run(gatekit.binary("choupoProps"), c, timeout=600)
    if rc != 0:
        failures.append("%s exited %d: %s" % (case, rc, " | ".join(out.strip().splitlines()[-2:])[:300]))
        return None
    ops = {}
    for m in re.finditer(r'"name": "(\w+)", "type": "propertyPoint", "diagnostics": (\{[^{}]*\})', out):
        ops[m.group(1)] = json.loads(m.group(2))
    return ops


def _interp(ops, prefix, key, tc):
    t0 = int(tc)
    t0 = max(10, min(45, t0))
    a, b = ops["%s_%dC" % (prefix, t0)][key], ops["%s_%dC" % (prefix, t0 + 1)][key]
    f = tc - t0
    return a + (b - a) * f


def _fuller_so2_air(tc, pa=101325.0):
    """Fuller, Schettler & Giddings 1966 (as in Geankoplis 5ed Table 18.2-2: SO2 41.1, air 20.1), m2/s."""
    T = tc + 273.15
    ma, mb = 64.066, 28.887
    d = 1.0e-3 * T ** 1.75 * ((1 / ma + 1 / mb) ** 0.5) / ((pa / 101325.0) * (41.1 ** (1 / 3) + 20.1 ** (1 / 3)) ** 2)
    return d * 1e-4


def wang_section(exe, failures, lines):
    liq = _read_ops(PROPS_LIQ, failures)
    gas = _read_ops(PROPS_GAS, failures)
    if liq is None or gas is None:
        return {}
    rows = []
    for ln in (REPO / WANG_DIR / "constant/wang2015_appendixD.dat").read_text().splitlines():
        f = ln.split()
        if len(f) > 5 and f[0] in ("D1", "D2", "D3"):
            rows.append((f[0], f[1], int(f[2]), [float(x) for x in f[4:]]))
    res = {}
    lines.append("MEASURED, Wang 2015 Appendix D (liquid water properties for the dilute NaOH of D.1/D.3: not corrected)")
    for tab, pack, page, v in rows:
        if pack not in PACKS:
            continue
        code, models = PACKS[pack]
        L, uG = v[0], v[1]
        tc = v[2]
        rhoL = _interp(liq, "water", "rho_liquid_kernel", tc)
        muL = _interp(liq, "water", "viscosity_liquid", tc)
        sig = _interp(liq, "water", "surface_tension", tc)
        DL = _interp(liq, "water", "D_L_inf_toluene_in_water", tc) if tab == "D2" else v[4] * 1e-9
        muG = _interp(gas, "gas", "viscosity_gas", tc)
        rhoG = 101325.0 * 0.028887 / (8.314462618 * (tc + 273.15))
        DG = _fuller_so2_air(tc) if tab == "D3" else 1.6e-5
        for model in models:
            r = subprocess.run([str(exe), "--wang"], input="%s %s %r %r %r %r %r %r %r %r %r\n" % (
                model, code, L, uG, rhoL, muL, sig, DL, rhoG, muG, DG), capture_output=True, text=True, timeout=60)
            m = re.search(r"^W \S+ \S+ \S+ \S+ ae (\S+) kL (\S+) kG (\S+) flooded (\d)$", r.stdout, re.M)
            if not m:
                failures.append("%s %s: no result (%s)" % (model, pack, r.stderr[-200:]))
                continue
            ae, kL, kG, fl = float(m.group(1)), float(m.group(2)), float(m.group(3)), m.group(4)
            if tab == "D1" and model == "WANG":
                continue                     # Wang's films come with no area of their own
            if tab == "D1":
                q, meas, mod = "a_e", v[-1] * AP[pack], ae
            elif tab == "D2":
                q, meas, mod = "k_L", v[-1] * 1e-5, kL
            else:
                q, meas, mod = "k_G", v[-1] * 1e-2, kG
            dv = 100.0 * (mod - meas) / meas
            res.setdefault((model, pack, q), []).append(dv)
            lines.append("    %s %-8s p.%d %-5s L %5.1f uG %4.2f T %4.1f  model %.5g  measured %.5g  dev %+7.1f %%%s" % (
                tab, pack, page, model, L, uG, tc, mod, meas, dv, "  FLOODED" if fl == "1" else ""))
    return res


def main():
    failures, lines = [], []
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        return gatekit.verdict(NAME, ["no C++ compiler"], "")
    OPS01.update(op_diag(CASE, failures))
    OPS02.update(op_diag(PROPS_LIQ, failures))
    OPS03.update(op_diag(PROPS_GAS, failures))
    w = read_water(failures)
    if failures:
        return gatekit.verdict(NAME, failures, "")
    lines.append("water 20 C (this package): rho %.1f kg/m3, mu %.4f mPa s, sigma %.2f mN/m, D(O2) %.3e m2/s"
                 % (w["rho"], w["mu"] * 1e3, w["sig"] * 1e3, w["D"]))
    lines.append("MEASURED, Valenz et al. 2011, Mellapak 250Y: kL a = 2.37e-3 B^0.668 1/s (Table 1, fit of the data, B 2.5-100 m/h)")
    for b in BS:
        lines.append("    B %5.1f m/h  kL a(measured fit) %.4f 1/s" % (b, 2.37e-3 * b ** 0.668))
    lines.append("MEASURED effective area a, Table 2 (0.63 m), 1/m:   B  a(uG=0.5)  a(uG=1.0)")
    for b, a1, a2 in TABLE2:
        lines.append("    %5d %6d %6d" % (b, a1, a2))
    with tempfile.TemporaryDirectory(prefix="packing_anchor_") as td:
        exe = Path(td) / "packing_anchor"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-I", str(REPO / "src"),
                            str(REPO / "test/packing_anchor.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingRBF.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingBS.cpp"),
                            "-o", str(exe)], capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            return gatekit.verdict(NAME, ["test/packing_anchor.cpp did not compile: " + r.stderr[-400:]], "")
        for tag, flag, pin_a, pin_k, title in (
                ("RBF", [], PIN_AAD_A, PIN_AAD_KLA,
                 "Rocha-Bravo-Fair (Rocha 1996 eq 10-12)"),
                ("Tsai", ["--tsai"], PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI,
                 "Tsai 2011 eq 21 area with Rocha-Bravo-Fair k_L (effectiveArea Tsai)"),
                ("TsaiWang", ["--tsai-wang"], PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI_WANG,
                 "Tsai 2011 eq 21 area with Wang 2015 k_L (effectiveArea Tsai; filmCoefficients Wang) -- INDEPENDENT of Wang's data")):
            res = {}
            for uG, bl in ((0.5, [b for b, _, _ in TABLE2]), (1.0, [b for b, _, _ in TABLE2]), (0.03, BS)):
                r = subprocess.run([str(exe)] + flag + [repr(w["rho"]), repr(w["mu"]), repr(w["sig"]), repr(w["D"]), repr(uG)]
                                   + [repr(float(b)) for b in bl], capture_output=True, text=True, timeout=60)
                if "PACKING_ANCHOR_OK" not in r.stdout:
                    failures.append("%s failed at uG %g: %s" % (tag, uG, r.stderr[-300:]))
                    continue
                res[uG] = {float(m.group(1)): (float(m.group(2)), float(m.group(3))) for m in re.finditer(
                    r"^B (\S+) ae (\S+) kL \S+ kLa (\S+) flooded 0$", r.stdout, re.M)}
            if len(res) < 3:
                continue
            lines.append("%s, deviation (model - measured)/measured, percent:" % title)
            da = []
            lines.append("  effective area a_e, Table 2 (0.63 m):   B  uG   model  measured  dev")
            for uG, col in ((0.5, 1), (1.0, 2)):
                for row in TABLE2:
                    ae = res[uG][float(row[0])][0]
                    dv = 100.0 * (ae - row[col]) / row[col]
                    da.append(dv)
                    lines.append("    %5d %4.1f %7.1f %6d %8.1f" % (row[0], uG, ae, row[col], dv))
            dk = []
            lines.append("  k_L a, fit of Table 1 (not the data points):   B   model 1/s   fit 1/s   dev")
            for b in BS:
                kla = res[0.03][b][1]
                fit = 2.37e-3 * b ** 0.668
                dv = 100.0 * (kla - fit) / fit
                dk.append(dv)
                lines.append("    %5.1f %11.5f %9.5f %8.1f" % (b, kla, fit, dv))
            aad_a = sum(abs(x) for x in da) / len(da)
            aad_k = sum(abs(x) for x in dk) / len(dk)
            lines.append("  AAD a_e %.1f %% (%d points), AAD k_L a %.1f %% (%d points)" % (aad_a, len(da), aad_k, len(dk)))
            for nm, v, pin in (("a_e", aad_a, pin_a), ("k_L a", aad_k, pin_k)):
                if abs(v - pin) > BAND:
                    failures.append("%s: AAD of %s is %.1f %%, pinned %.1f %% (+-%.1f): the model or its inputs "
                                    "moved; re-read the deviation before re-pinning" % (tag, nm, v, pin, BAND))
            for q, v in (("ae", aad_a), ("kLa", aad_k)):
                opv = OPS01.get({"RBF": "valenz_RBF", "Tsai": "valenz_Tsai", "TsaiWang": "valenz_TsaiWang"}[tag], {}).get("aad_" + q)
                if opv is None or abs(opv - v) > OP_BAND:
                    failures.append("%s: the case's packingCorrelation op publishes AAD(%s) %s, this gate computes %.2f (band %.1f): one number, one value"
                                    % (tag, q, opv, v, OP_BAND))
            if tag == "TsaiWang":
                # the sign pattern is part of the finding: low at small B, crossing zero near B 80-100
                if not (dk[0] < -40.0 and dk[-1] > -10.0):
                    failures.append("TsaiWang: the signed k_L a deviation moved (B 2.5: %+.1f %%, B 100: %+.1f %%);"
                                    " re-read it before re-pinning" % (dk[0], dk[-1]))
            if tag == "Tsai":
                # the sign is part of the finding: Tsai's area is right, RBF's k_L (film) is high at every B
                if not all(x > 0 for x in dk):
                    failures.append("Tsai: k_L a is no longer above the measured fit at every B; the film"
                                    " coefficient moved, re-read the deviation")
                # per point: Tsai's area stays inside the +-25 % of the measurement at every Table 2 point
                if max(abs(x) for x in da) > 25.0:
                    failures.append("Tsai: an a_e point is more than 25 %% from Table 2 (max %.1f %%)"
                                    % max(abs(x) for x in da))
        wang = wang_section(exe, failures, lines)
        lines.append("Wang 2015: AAD (percent) and mean signed deviation per model, packing and quantity:")
        for key in sorted(wang):
            dv = wang[key]
            aad = sum(abs(x) for x in dv) / len(dv)
            lines.append("    %-6s %-8s %-4s  n %2d  AAD %6.1f %%  mean %+7.1f %%   pinned %s" % (
                key[0], key[1], key[2], len(dv), aad, sum(dv) / len(dv), PIN_WANG.get(key)))
            opn = OPNAME.get(key[:2])
            if opn is not None:
                src = OPS03 if key[2] == "k_G" else OPS02
                opv = src.get(opn, {}).get({"a_e": "aad_ae", "k_L": "aad_kL", "k_G": "aad_kG"}[key[2]])
                if opv is None or abs(opv - aad) > OP_BAND:
                    failures.append("Wang %s %s %s: the case's op %s publishes AAD %s, this gate computes %.2f (band %.1f): one number, one value"
                                    % (key + (opn, opv, aad, OP_BAND)))
            if key in PIN_WANG and abs(aad - PIN_WANG[key]) > BAND:
                failures.append("Wang %s %s %s: AAD %.1f %%, pinned %.1f %% (+-%.1f)" % (key + (aad, PIN_WANG[key], BAND)))
        for key in PIN_WANG:
            if key not in wang:
                failures.append("Wang %s %s %s: no points evaluated" % key)
    mk = (REPO / "data/standards/assets/Mellapak-250Y.dat").read_text()
    if re.search(r"^\s*(CL|CV|elementHeight)\b", mk, re.M):
        failures.append("Mellapak-250Y.dat carries a constant its sources do not print")
    print("\n".join(lines))
    return gatekit.verdict(
        NAME, failures,
        "Rocha-Bravo-Fair on Mellapak 250Y in water at 20 C against Valenz et al. 2011: AAD of a_e %.1f %% "
        "(10 points, Table 2), of k_L a %.1f %% (8 points of the published fit); with the Tsai 2011 area "
        "a_e %.1f %%, k_L a %.1f %%; all pinned; "
        "Billet-Schultes has no C_L, C_V for the packing, Delft no element height; Wang 2015 Appendix D "
        "(%d model/packing/quantity AADs pinned: Mellapak 250Y a_e %.1f %% RBF, %.1f %% Tsai; k_L %.1f %%, k_G %.1f %% RBF; "
        "Super-Ring #0.3 Billet-Schultes a_e %.1f %%, k_L %.1f %%, k_G %.1f %%; #0.7 has no constants in Billet 1999 Table 2a)"
        % (PIN_AAD_A, PIN_AAD_KLA, PIN_AAD_A_TSAI, PIN_AAD_KLA_TSAI, len(PIN_WANG),
           PIN_WANG[("RBF", "MP250Y", "a_e")], PIN_WANG[("TSAI", "MP250Y", "a_e")], PIN_WANG[("RBF", "MP250Y", "k_L")],
           PIN_WANG[("RBF", "MP250Y", "k_G")], PIN_WANG[("BS", "RSR#0.3", "a_e")], PIN_WANG[("BS", "RSR#0.3", "k_L")],
           PIN_WANG[("BS", "RSR#0.3", "k_G")]))


if __name__ == "__main__":
    sys.exit(main())
