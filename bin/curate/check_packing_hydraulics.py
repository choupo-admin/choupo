#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the packed-bed HYDRAULICS of the engine held to MEASURED data (the deviation is the result).

    bin/curate/check_packing_hydraulics.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  The engine's pressure drop, liquid holdup and flooding of a
packing (Rocha-Bravo-Fair 1993, Billet-Schultes 1999) were held against nothing measured: the mass-transfer
anchor (check_packing_anchor) reads the areas and films, and the hydraulics every column sizing, every
rate-based segment and every packedAbsorber reads (the holdup inside the film model, the dP in the
pressure profile, the flood fraction in the report) had no measurement behind them.  Wang 2015 (UT
Austin PhD thesis, Appendix C Table C.1, tutorials/props/transport/packingHydraulics01_wang2015/constant/
wang2015_appendixC.dat) MEASURED P/Z and h_L point by point in air/water, 0.428 m column, for Mellapak 250Y
and Raschig Super-Ring #0.3 and #0.7; this gate evaluates the engine at each point's own L, F_G and
temperature (water and air properties from the props case, air density ideal gas) and prints the per-point
deviation, the AAD per model, packing and quantity (dry dP, irrigated dP below the thesis' flood
criterion of 1630 Pa/m, holdup) and the flood comparison, and PINS the AADs: a model change that moves one
by more than the band fails here, and so does a deviation that silently turns right without the pin
being re-read.
  - Rocha-Bravo-Fair on Mellapak 250Y (record geometry, d flood criterion 1630 Pa/m as the thesis' own).
  - Billet-Schultes on Raschig Super-Ring #0.3 (Billet 1999 Table 2a constants, d_S 0.428 m; in-sample by the
    paper's own fit).  #0.7 has no row in Table 2a and Table C.1 has no #0.5 block: nothing is borrowed.
  - The GPDC (C715 S4h, `hydraulics GPDC;`, PackingGPDC.H) on Mellapak 250Y: Wang 2015 Eq 6-22 (the
    thesis' curve fit of the GPDC chart) with F_P = 66 1/m from Perry 9th ed. Table 14-14 (p. 14-60), NOT
    Wang's back-calculated 20.1 1/ft (the same number, but in-sample); two flood rows: F_G at 1630 Pa/m (the
    thesis' criterion, comparable point for point) and F_G at the Kister-Gill flood drop 0.12 F_P^0.7 in
    H2O/ft (Perry Eq 14-142, p. 14-56: the handbook's flood, what the absorber refuses on).  The GPDC gives no
    dry drop and no holdup; its irrigated drop is compared below 1630 Pa/m.  Super-Ring #0.3 has no F_P in
    Perry Table 14-13 (blank): not evaluated, nothing back-calculated.
  - SECOND, INDEPENDENT ANCHOR (C715 S4i): the manufacturer's own measured pressure-drop charts of Super-Ring
    #0.3 and #0.5 (RASCHIG Product Bulletin 250, p. 7, 0.288 m column, 1.0 m, air/water; dP/H against F_V at
    u_L 0, 10, 20, 30, 40 m3/m2 h; digitised from the PDF's vector curves, constant/raschig_bulletin250_dp.dat in
    packingHydraulics02_raschig_superring).  The bulletin prints NO packing factor, capacity factor or flood line, so
    no GPDC row exists for Super-Ring and none is invented (a factor back-calculated from these curves would be a
    fit, not a source).  Billet-Schultes dry and irrigated dP at the sheet's points (air and water at 20 C, the
    bulletin states no temperature), the points the model floods before are counted and left out.  #0.5's
    constants are Billet 1999's too (in-sample by the paper's fit); the bulletin is not Billet's data.
  - Not comparable: Delft on Mellapak 250Y (no element height h_pe in any source of the record), Billet-
    Schultes on Mellapak 250Y (Table 2b leaves C_L, C_V blank), either model on #0.7, the loading point
    (the thesis states no loading onset; only flood), the holdup of runs where it prints 0.0x at two decimals
    is judged with that resolution said.
  - Gas and water temperature: the thesis prints T_air,in (erratic) and T_liq,in; both are taken at T_liq,in.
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
NAME = "check_packing_hydraulics"
CASE = "tutorials/props/transport/packingHydraulics01_wang2015"
CASE2 = "tutorials/props/transport/packingHydraulics02_raschig_superring"
SHEET = REPO / CASE2 / "constant/raschig_bulletin250_dp.dat"
SHEET_D = 0.288           # m, the bulletin's column (p. 7)
SHEET_T = 20.0            # C: the bulletin prints no temperature; air and water at 20 C, 1.01325 bar (assumption, said)
DAT = REPO / CASE / "constant/wang2015_appendixC.dat"
FLOOD = 1630.0            # Pa/m, the thesis' own flood criterion (p. 29)
LOW = 300.0               # Pa/m: a fixed cut for the pre-loading part of the irrigated drop (not an identified loading point)
BAND = 1.0                # percentage points
PACKS = [("MP250Y", "RBF", "MP250Y"), ("RSR#0.3", "BS", "RSR0.3"), ("MP250Y", "GPDC", "MP250Y")]
# (model, packing, quantity) -> pinned AAD, percent (C715 S4g, run 2026-12-15); band +-1 point
PIN = {
    ("RBF", "MP250Y", "dP dry"): 11.6, ("RBF", "MP250Y", "dP irrigated"): 22.9, ("RBF", "MP250Y", "holdup"): 37.0,
    ("RBF", "MP250Y", "flood F_G"): 61.0, ("RBF", "MP250Y", "dP irr. <300"): 16.6,
    ("BS", "RSR#0.3", "dP dry"): 37.3, ("BS", "RSR#0.3", "dP irrigated"): 28.6, ("BS", "RSR#0.3", "holdup"): 24.9,
    ("BS", "RSR#0.3", "flood F_G"): 41.5, ("BS", "RSR#0.3", "dP irr. <300"): 22.6,
    # C715 S4h, run 2026-12-15: the GPDC (Wang 2015 Eq 6-22) on Perry's F_P 66 1/m; the flood rows are
    # independent of Wang's data (F_P from Perry Table 14-14, the Kister-Gill drop from Perry Eq 14-142)
    ("GPDC", "MP250Y", "flood F_G"): 6.3, ("GPDC", "MP250Y", "flood KisterGill"): 5.3,
    ("GPDC", "MP250Y", "dP irrigated"): 63.6, ("GPDC", "MP250Y", "dP irr. <300"): 72.1,
    # C715 S4i, run 2026-12-15: Billet-Schultes against the manufacturer's own curves (Product Bulletin 250 p. 7,
    # 0.288 m column, air/water at an ASSUMED 20 C; digitised from the vector charts, <= 1500 Pa/m)
    ("BS", "SR#0.3 sheet", "dP dry"): 10.8, ("BS", "SR#0.3 sheet", "dP irrigated"): 10.2,
    ("BS", "SR#0.5 sheet", "dP dry"): 7.4, ("BS", "SR#0.5 sheet", "dP irrigated"): 10.0,
}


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


def props(failures, case=CASE):
    import json
    with gatekit.probe_copy(case, strip=("expected", "converged", "iterations", "reports")) as c:
        rc, out = gatekit.run(gatekit.binary("choupoProps"), c, timeout=600)
    if rc != 0:
        failures.append("the props case exited %d: %s" % (rc, " | ".join(out.strip().splitlines()[-2:])[:300]))
        return None
    ops = {}
    for m in re.finditer(r'"name": "(\w+)", "type": "propertyPoint", "diagnostics": (\{[^{}]*\})', out):
        ops[m.group(1)] = json.loads(m.group(2))
    return ops


def interp(ops, prefix, key, tc):
    t0 = max(5, min(45, int(tc)))
    a, b = ops["%s_%dC" % (prefix, t0)][key], ops["%s_%dC" % (prefix, t0 + 1)][key]
    return a + (b - a) * (tc - t0)


def air_rho(tc):
    #  air as the case's package prices it: N2 0.79, O2 0.21 (M = 28.846 g/mol), the composition the op reads
    return 101325.0 * 0.0288458 / (8.314462618 * (tc + 273.15))


def run(exe, text):
    r = subprocess.run([str(exe)], input=text, capture_output=True, text=True, timeout=600)
    return r.stdout, r.stderr


def main():
    failures, lines = [], []
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx:
        return gatekit.verdict(NAME, ["no C++ compiler"], "")
    ops = props(failures)
    if failures:
        return gatekit.verdict(NAME, failures, "")
    pts = []
    for ln in DAT.read_text().splitlines():
        f = ln.split()
        if len(f) == 12 and f[0] == "C1":
            pts.append(dict(pack=f[1], page=int(f[2]), L=float(f[4]), FG=float(f[5]), Tl=float(f[7]),
                            dp=float(f[9]), hL=float(f[10])))
    lines.append("MEASURED, Wang 2015 Table C.1 (%d points: %s); air/water, 0.428 m column; flood criterion %g Pa/m"
                 % (len(pts), ", ".join("%s %d" % (p, sum(1 for x in pts if x["pack"] == p)) for p in sorted({k[0] for k in PACKS})), FLOOD))
    with tempfile.TemporaryDirectory(prefix="packing_hyd_") as td:
        exe = Path(td) / "packing_hydraulics_anchor"
        r = subprocess.run([cxx, "-std=c++17", "-O2", "-I", str(REPO / "src"),
                            str(REPO / "test/packing_hydraulics_anchor.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingRBF.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingBS.cpp"),
                            str(REPO / "src/unitOperations/distillation/PackingGPDC.cpp"),
                            "-o", str(exe)], capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            return gatekit.verdict(NAME, ["test/packing_hydraulics_anchor.cpp did not compile: " + r.stderr[-400:]], "")
        res = {}
        for pack, model, code in PACKS:
            sel = [p for p in pts if p["pack"] == pack]
            req, meta = [], []
            for p in sel:
                tc = p["Tl"]
                rhoL = interp(ops, "water", "rho_liquid_kernel", tc)
                muL = interp(ops, "water", "viscosity_liquid", tc)
                sig = interp(ops, "water", "surface_tension", tc)
                muG = interp(ops, "gas", "viscosity_gas", tc)
                rhoG = air_rho(tc)
                uG = p["FG"] / rhoG ** 0.5
                L = p["L"] if p["L"] > 0 else 0.01          # dry: the dry drop does not read L
                req.append("H %s %s %r %r %r %r %r %r %r %r" % (model, code, L, uG, rhoL, muL, sig, rhoG, muG, FLOOD))
                meta.append((p, rhoL, muL, sig, rhoG, muG))
            out, err = run(exe, "\n".join(req) + "\n")
            if "PACKING_HYDRAULICS_OK" not in out:
                failures.append("%s %s failed: %s" % (model, pack, err[-300:]))
                continue
            rows = [ln.split() for ln in out.splitlines() if ln.startswith(("H ", "E "))]
            if len(rows) != len(sel):
                failures.append("%s %s: %d answers for %d points (%s)" % (model, pack, len(rows), len(sel),
                                " ".join(rows[0]) if rows and rows[0][0] == "E" else ""))
                continue
            lines.append("%s on %s, per point (L m3/m2 h, F_G Pa^0.5, T_liq C; dP in Pa/m; hL -):" % (model, pack))
            dd, di, dl, dh, nflood_model, nflood_meas = [], [], [], [], 0, 0
            for (p, *_), a in zip(meta, rows):
                tag = ""
                if a[0] == "E":
                    lines.append("    p.%d L %5.1f FG %4.2f  model refused: %s" % (p["page"], p["L"], p["FG"], " ".join(a[3:])[:120]))
                    nflood_model += 1
                    continue
                dpdry, dp, hl, fl = float(a[5]), float(a[6]), float(a[7]), a[8] == "1"
                if p["L"] == 0:
                    if model == "GPDC":          # the GPDC is a chart of irrigated beds: no dry drop
                        continue
                    dv = 100.0 * (dpdry - p["dp"]) / p["dp"]
                    dd.append(dv)
                    lines.append("    p.%d DRY    FG %4.2f T %4.1f  dP model %8.2f measured %8.2f dev %+7.1f %%" % (p["page"], p["FG"], p["Tl"], dpdry, p["dp"], dv))
                    continue
                if p["dp"] >= FLOOD:
                    nflood_meas += 1
                    lines.append("    p.%d L %5.1f FG %4.2f T %4.1f  measured dP %8.2f >= %g (flood): not in the AAD; model %s" % (
                        p["page"], p["L"], p["FG"], p["Tl"], p["dp"], FLOOD, "FLOODED" if fl else "dP %.2f" % dp))
                    continue
                if fl:
                    nflood_model += 1
                    lines.append("    p.%d L %5.1f FG %4.2f T %4.1f  measured dP %8.2f hL %.2f  model FLOODED before the measurement (not in the AAD)" % (
                        p["page"], p["L"], p["FG"], p["Tl"], p["dp"], p["hL"]))
                    continue
                dv = 100.0 * (dp - p["dp"]) / p["dp"]
                di.append(dv)
                if p["dp"] < LOW:
                    dl.append(dv)
                hs = ""
                if p["hL"] > 0 and model != "GPDC":     # the GPDC gives no holdup
                    dhv = 100.0 * (hl - p["hL"]) / p["hL"]
                    dh.append(dhv)
                    hs = "  hL model %.3f measured %.2f dev %+7.1f %%" % (hl, p["hL"], dhv)
                lines.append("    p.%d L %5.1f FG %4.2f T %4.1f  dP model %8.2f measured %8.2f dev %+7.1f %%%s" % (
                    p["page"], p["L"], p["FG"], p["Tl"], dp, p["dp"], dv, hs))
            for q, dv in (("dP dry", dd), ("dP irrigated", di), ("dP irr. <300", dl), ("holdup", dh)):
                if dv:
                    res[(model, pack, q)] = dv
            # flood: measured FG at FLOOD per L series (log-log interpolation) against the model's
            floods, kg = [], []
            lines.append("%s on %s, the FLOOD (F_G at P/Z = %g Pa/m), per liquid load:" % (model, pack, FLOOD))
            series = sorted({round(p["L"] / 12.22) * 12.22 for p in sel if p["L"] > 0})
            for L0 in series:
                s = sorted((p for p in sel if abs(p["L"] - L0) < 3.0), key=lambda x: x["FG"])
                meas = None
                for a, b in zip(s, s[1:]):
                    if a["dp"] < FLOOD <= b["dp"]:
                        import math
                        f = (math.log(FLOOD) - math.log(a["dp"])) / (math.log(b["dp"]) - math.log(a["dp"]))
                        meas = a["FG"] + f * (b["FG"] - a["FG"])
                tc = sum(p["Tl"] for p in s) / len(s)
                rq = "F %s %s %r %r %r %r %r %r %r\n" % (model, code, L0, interp(ops, "water", "rho_liquid_kernel", tc),
                    interp(ops, "water", "viscosity_liquid", tc), interp(ops, "water", "surface_tension", tc),
                    air_rho(tc), interp(ops, "gas", "viscosity_gas", tc), FLOOD)
                o, _ = run(exe, rq)
                m = re.search(r"^F \S+ \S+ \S+ (\S+) (\S+) (\S+)$", o, re.M)
                if meas is None or not m or float(m.group(1)) < 0:
                    lines.append("    L %5.1f: measured series does not cross %g Pa/m (or the model never reaches it)" % (L0, FLOOD))
                    continue
                fm = float(m.group(1))
                dv = 100.0 * (fm - meas) / meas
                floods.append(dv)
                extra = ("  [BS loading F_G %.2f, flooding F_G %.2f]" % (float(m.group(2)), float(m.group(3)))) if model == "BS" else ""
                if model == "GPDC" and float(m.group(3)) > 0:
                    # the handbook's flood: F_G at the Kister-Gill flood drop 0.12 F_P^0.7 in H2O/ft (Perry Eq 14-142)
                    dkg = 100.0 * (float(m.group(3)) - meas) / meas
                    kg.append(dkg)
                    extra = "  [Kister-Gill flood drop: F_G %.2f, dev %+6.1f %%]" % (float(m.group(3)), dkg)
                lines.append("    L %5.1f: measured F_G %.2f, model %.2f, dev %+6.1f %%%s" % (L0, meas, fm, dv, extra))
            if floods:
                res[(model, pack, "flood F_G")] = floods
            if kg:
                res[(model, pack, "flood KisterGill")] = kg
            lines.append("  %s %s: %d points above the flood criterion (measured), %d the model floods early or refuses" % (
                model, pack, nflood_meas, nflood_model))

    # --- the manufacturer's curves (Product Bulletin 250 p. 7): Billet-Schultes dry and irrigated dP -------------------------
    sops = props(failures, CASE2)
    if sops is None:
        return gatekit.verdict(NAME, failures, "")
    spts = []
    for ln in SHEET.read_text().splitlines():
        f = ln.split()
        if len(f) == 5 and f[0] == "R2":
            spts.append(dict(size=f[1], L=float(f[2]), FV=float(f[3]), dp=float(f[4])))
    rhoL, muL, sig = (sops["water_20C"][k] for k in ("rho_liquid_kernel", "viscosity_liquid", "surface_tension"))
    muG = sops["gas_20C"]["viscosity_gas"]
    rhoG = air_rho(SHEET_T)
    lines.append("MANUFACTURER, RASCHIG Product Bulletin 250 p. 7 (%d digitised points, 10-16 per curve, 5 curves per size); air/water at %g C "
                 "(assumed: the bulletin prints none), %g m column; rho_L %.1f mu_L %.3e sigma %.4f rho_G %.4f mu_G %.3e" % (
                 len(spts), SHEET_T, SHEET_D, rhoL, muL, sig, rhoG, muG))
    with tempfile.TemporaryDirectory(prefix="packing_hyd2_") as td2:
        exe2 = Path(td2) / "pha"
        subprocess.run([cxx, "-std=c++17", "-O2", "-I", str(REPO / "src"), str(REPO / "test/packing_hydraulics_anchor.cpp"),
                        str(REPO / "src/unitOperations/distillation/PackingRBF.cpp"), str(REPO / "src/unitOperations/distillation/PackingBS.cpp"),
                        str(REPO / "src/unitOperations/distillation/PackingGPDC.cpp"), "-o", str(exe2)], capture_output=True, text=True, timeout=600)
        for size in ("0.3", "0.5"):
            sel = [p for p in spts if p["size"] == size]
            req = ["H BS RSR%s %r %r %r %r %r %r %r %r %r" % (size, p["L"] if p["L"] > 0 else 0.01, p["FV"] / rhoG ** 0.5, rhoL, muL, sig,
                                                              rhoG, muG, FLOOD, SHEET_D) for p in sel]
            out, err = run(exe2, "\n".join(req) + "\n")
            rows = [ln.split() for ln in out.splitlines() if ln.startswith(("H ", "E "))]
            if "PACKING_HYDRAULICS_OK" not in out or len(rows) != len(sel):
                failures.append("sheet BS RSR%s: %d answers for %d points %s" % (size, len(rows), len(sel), err[-200:]))
                continue
            key = "SR#" + size + " sheet"
            lines.append("BS on Super-Ring #%s against the bulletin's curves (u_L m3/m2 h, F_V Pa^0.5, dP Pa/m):" % size)
            dd, di, nfl = [], [], 0
            for p, a in zip(sel, rows):
                if a[0] == "E":
                    nfl += 1
                    lines.append("    u_L %2d F_V %.2f  model refused: %s" % (p["L"], p["FV"], " ".join(a[3:])[:100]))
                    continue
                dpdry, dpm, fl = float(a[5]), float(a[6]), a[8] == "1"
                if p["L"] == 0:
                    dv = 100.0 * (dpdry - p["dp"]) / p["dp"]
                    dd.append(dv)
                    lines.append("    u_L  0 F_V %.2f  DRY  model %8.1f sheet %7.0f dev %+7.1f %%" % (p["FV"], dpdry, p["dp"], dv))
                elif fl:
                    nfl += 1
                    lines.append("    u_L %2d F_V %.2f  sheet %7.0f  model FLOODED (not in the AAD)" % (p["L"], p["FV"], p["dp"]))
                else:
                    dv = 100.0 * (dpm - p["dp"]) / p["dp"]
                    di.append(dv)
                    lines.append("    u_L %2d F_V %.2f  model %8.1f sheet %7.0f dev %+7.1f %%" % (p["L"], p["FV"], dpm, p["dp"], dv))
            for q, dv in (("dP dry", dd), ("dP irrigated", di)):
                if dv:
                    res[("BS", key, q)] = dv
            lines.append("  BS %s: %d irrigated points the model floods before or refuses" % (key, nfl))
    lines.append("AAD (percent) and mean signed deviation per model, packing and quantity:")
    for key in sorted(res):
        dv = res[key]
        aad = sum(abs(x) for x in dv) / len(dv)
        lines.append("    %-4s %-8s %-13s n %3d  AAD %6.1f %%  mean %+7.1f %%   pinned %s" % (
            key[0], key[1], key[2], len(dv), aad, sum(dv) / len(dv), PIN.get(key)))
        if key in PIN and abs(aad - PIN[key]) > BAND:
            failures.append("%s %s %s: AAD %.1f %%, pinned %.1f %% (+-%.1f): the model or its inputs moved; "
                            "re-read the deviation before re-pinning" % (key + (aad, PIN[key], BAND)))
    OPMAP = {"dP dry": "aad_dPdz_dry", "dP irrigated": "aad_dPdz_wet", "dP irr. <300": "aad_dPdz_low", "holdup": "aad_holdup"}
    opd, opd2 = op_diag(CASE, failures), op_diag(CASE2, failures)
    OPNAMES = {("RBF", "MP250Y"): (opd, "wang_MP250Y_RBF"), ("GPDC", "MP250Y"): (opd, "wang_MP250Y_GPDC"),
               ("BS", "RSR#0.3"): (opd, "wang_RSR03_BS"), ("BS", "SR#0.3 sheet"): (opd2, "sheet_RSR03_BS"),
               ("BS", "SR#0.5 sheet"): (opd2, "sheet_RSR05_BS")}
    for key, dv in res.items():
        if key[2] not in OPMAP or key[:2] not in OPNAMES:
            continue
        src, opn = OPNAMES[key[:2]]
        opv = src.get(opn, {}).get(OPMAP[key[2]])
        aad = sum(abs(x) for x in dv) / len(dv)
        if opv is None or abs(opv - aad) > OP_BAND:
            failures.append("%s %s %s: the case's op %s publishes AAD %s, this gate computes %.2f (band %.1f): one number, one value"
                            % (key + (opn, opv, aad, OP_BAND)))
    for key in PIN:
        if key not in res:
            failures.append("%s %s %s: no points evaluated" % key)
    print("\n".join(lines))
    return gatekit.verdict(
        NAME, failures,
        "packed-bed hydraulics against Wang 2015 Table C.1 (%d points) and the RASCHIG Product Bulletin 250 curves (128 points), AAD pinned (RBF and GPDC Mellapak 250Y / BS Super-Ring #0.3 and, on the bulletin, #0.3 and #0.5, percent): %s; Delft, Billet-Schultes on Mellapak 250Y "
        "and either model on Super-Ring #0.7 are not comparable (no h_pe, no C_L/C_V, no Table 2a row)" % (
            len(pts), "; ".join("%s %s %s %.1f" % (k + (PIN[k],)) for k in sorted(PIN))))


if __name__ == "__main__":
    sys.exit(main())
