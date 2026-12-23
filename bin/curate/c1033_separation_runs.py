#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1033_separation_runs -- writes gui/src/case/solidLiquidSeparationTable.json (BACKLOG C1033, part 4).

    bin/curate/c1033_separation_runs.py           run the cases and the scratch copies, write the file
    bin/curate/c1033_separation_runs.py --check   do it again and fail when a number on disk differs

What the chapter `solid-liquid-separation` reads, in ONE file: native runs of four solids cases as they
stand and of scratch copies (the tracked tree is not touched).  Every number is taken from the result
JSON the engine prints; nothing is computed here.

  * thickener01, centrifuge01, centrifuge02, hydrocyclone01 as shipped.  Every KPI kept is held to the
    row of the case's `expected` (1e-4, or the row's own band where the row is an anchor).
  * `underflowSweep`  thickener01 at other underflow concentrations.
  * `speedSweep`      centrifuge01 at half and at twice its speed.
  * `flowSweep`       the slurry of centrifuge02 (calcite in water) at several flows, once in its own disc
                      stack and once in the tubular bowl of centrifuge01.
  * `measured`        the partition of Wills & Napier-Munn's Table 9.1, column 8, read from the comment
                      of the case's flowsheetDict that lists it class by class.

Needs the built engine of this tree (CHOUPO_BIN=<tree> or CHOUPO_SOLVE=<path>/choupoSolve).
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c1033_milling_runs import ROOT, SOLIDS, differ, rounded, set_key, solve, sub  # noqa: E402

OUT = ROOT / "gui/src/case/solidLiquidSeparationTable.json"
THICK, BOWL = "thickener01_settlingTest_talmageFitch", "centrifuge01_tubularBowl_geankoplis"
DISC, CYCLONE = "centrifuge02_discStack_sigmaIdentity", "hydrocyclone01_quartz_willsTable91"
UNDERFLOWS = [620.0, 650.0, 700.0, 750.0, 800.0, 850.0, 900.0]   # kg/m3
SPEEDS = [11500.0, 46000.0]                                      # rpm, beside the shipped 23000
FLOWS = {DISC: [0.1, 1.0, 10.0], BOWL: [0.001, 0.01, 0.1]}   # times the flow of centrifuge02 (10 m3/h)


def kpis(j, name, unit, keys):
    """KPIs of a shipped case, each held to its golden row (an anchor row carries its own band)."""
    rows = {}
    for line in (SOLIDS / name / "expected").read_text().splitlines():
        p = line.split()
        if len(p) >= 5 and p[0] == "kpi" and p[1] == unit:
            rows[p[2]] = (float(p[3]), float(p[4].removeprefix("abs:")), p[4].startswith("abs:"))
    out = {}
    for k in keys:
        v = j["kpis"][unit][k]
        if k not in rows:
            sys.exit(f"{name}: no golden row {unit} {k}")
        g, tol, absolute = rows[k]
        if abs(v - g) > (tol if absolute else tol * max(abs(g), 1e-12)):
            sys.exit(f"{name}: {unit} {k} = {v} against its golden {g}")
        out[k] = v
    return out


def columns(j, unit, keys):
    c = j["profiles"][unit]["columns"]
    return {k: c[k] for k in keys}


def geometry(name, keys):
    """The declared numbers of the unit, as the dictionary of the case writes them."""
    t = (SOLIDS / name / "system/flowsheetDict").read_text()
    out = {}
    for k in keys:
        m = re.search(r"^\s+%s\s+([-0-9.eE+]+)\s*[a-zA-Z0-9/]*;" % k, t, re.M)
        if not m:
            sys.exit(f"{name}: `{k}` was not found in the flowsheetDict")
        out[k] = float(m.group(1))
    return out


def scale_flow(factor, tubular=False):
    """centrifuge02 with its feed multiplied by `factor`; with `tubular`, in the bowl of centrifuge01."""
    def edit(case):
        f = case / "0/feed"
        f.write_text(re.sub(r"([0-9.]+)( kmol/h;)", lambda m: repr(float(m.group(1)) * factor) + m.group(2), f.read_text()))
        if tubular:
            g = geometry(BOWL, ("bowlRadius", "liquidRadius", "bowlLength", "speed"))
            d = case / "system/flowsheetDict"
            t = sub(d.read_text(), r"(?ms)^            discSpaces.*?^            speed[^\n]*\n",
                    "            bowlRadius %r m;\n            liquidRadius %r m;\n            bowlLength %r m;\n            speed %r rpm;\n"
                    % (g["bowlRadius"], g["liquidRadius"], g["bowlLength"], g["speed"]), 1)
            d.write_text(sub(t, r"model       discStack;", "model       tubularBowl;", 1))
    return edit


def flow_row(j):
    k = j["kpis"]["stack"]
    return {q: k[q] for q in ("feed_m3_s", "cutSize_d50_um", "sigma_m2", "Re_cut", "solidsTo_sediment")}


def measured():
    """Wills's column 8, `lower-upper: % -> corrected`, from the comment of the case."""
    t = (SOLIDS / CYCLONE / "system/flowsheetDict").read_text()
    rows = re.findall(r"(?<![\d.])([-+]?\d+(?:-\d+)?):\s+([\d.]+)\s*->", t)
    got = {a: float(b) for a, b in rows}
    want = ["-74", "74-104", "104-147", "147-208", "208-295", "295-589", "+589"]
    # the last class is written `+589: 100 -> 1.` and the first `-74: 37.2 -> -0.0295`
    if [w for w in want if w not in got]:
        sys.exit(f"{CYCLONE}: the measured partition was not found in the flowsheetDict ({got})")
    return [{"sieve": w, "toUnderflow_pct": got[w]} for w in want]


def printed_split():
    m = re.search(r"^#\s+solids to underflow U/F\s+([0-9.]+)", (SOLIDS / CYCLONE / "expected").read_text(), re.M)
    if not m:
        sys.exit(f"{CYCLONE}: the printed U/F was not found in `expected`")
    return float(m.group(1))


def build():
    th, bw, dk, cy = solve(THICK), solve(BOWL), solve(DISC), solve(CYCLONE)
    tk = ("areaTalmageFitch_m2", "areaCoeClevenger_m2", "coeClevenger_C_kg_m3", "coeClevenger_v_m_s", "underflowLine_Hu_m", "tu_s", "tangentUsed")
    ck = ("cutSize_d50_um", "sigma_m2", "Re_cut", "vWall_cut_m_s", "gForce_wall", "omega_rad_s", "feed_m3_s", "mu_liquid_Pa_s", "rho_liquid",
          "rho_solid", "solidsTo_sediment", "solidsVolumeFraction_feed")
    cols = ("x_um", "feed_massFrac", "partition_actual", "partition_corrected")

    def under(cu):
        j = solve(THICK, set_key("underflowConcentration", cu, "kg/m3"))
        return {"underflowConcentration_kg_m3": cu, **{k: j["kpis"]["thickener"][k] for k in tk}}

    def speed(n):
        j = solve(BOWL, set_key("speed", n, "rpm"))
        return {"speed_rpm": n, **{k: j["kpis"]["bowl"][k] for k in ("cutSize_d50_um", "gForce_wall", "sigma_m2", "solidsTo_sediment")}}

    return rounded({
        "thickener01": {"kpis": kpis(th, THICK, "thickener", tk + (
            "compressionTime_s", "compression_C_kg_m3", "compression_H_m", "compression_v_m_s", "tangentIntercept_Hi_m", "testC0_kg_m3", "testH0_m",
            "underflowConcentration_kg_m3", "solidsMassFlow_kg_s", "liquidMassFlow_kg_s", "underflowLiquid_kg_s", "overflowLiquid_kg_s",
            "anchor_TFequalsCC_dev")),
            "columns": columns(th, "thickener", ("t_s", "H_m", "kynch_v_m_s", "kynch_Hi_m", "kynch_C_kg_m3", "coeClevengerArea_m2"))},
        "underflowSweep": [under(c) for c in UNDERFLOWS],
        "centrifuge01": {"geometry": geometry(BOWL, ("bowlRadius", "liquidRadius", "bowlLength", "speed")),
                         "kpis": kpis(bw, BOWL, "bowl", ck + ("bowlVolume_m3", "residenceTime_s", "cutSizeHalfLayer_Dpc_um", "gradeEfficiency_at_Dpc",
                                                             "sigmaHalfLayer_m2")),
                         "columns": columns(bw, "bowl", cols)},
        "speedSweep": [speed(n) for n in SPEEDS],
        "centrifuge02": {"geometry": geometry(DISC, ("discSpaces", "outerRadius", "innerRadius", "discHalfAngle", "speed")),
                         "kpis": kpis(dk, DISC, "stack", ck), "columns": columns(dk, "stack", cols)},
        "flowSweep": {"discStack": [flow_row(solve(DISC, scale_flow(x))) for x in FLOWS[DISC]],
                      "tubularBowl": [flow_row(solve(DISC, scale_flow(x, True))) for x in FLOWS[BOWL]]},
        "hydrocyclone01": {"kpis": kpis(cy, CYCLONE, "cyclone", (
            "d50_um", "d50c_um", "bypass", "solidsTo_underflow", "fluidTo_underflow", "feed_dilution", "underflow_dilution", "overflow_dilution",
            "feedSolids_vol_frac", "feedSolids_wt_pct", "solidsMassFlow_kg_s", "fluidMassFlow_kg_s", "underflow_solids_kg_s", "overflow_solids_kg_s",
            "rho_solid", "rho_liquid", "rho_pulp", "underflow_d50_um", "overflow_d50_um")),
            "columns": columns(cy, "cyclone", cols), "measured": measured(), "printedSolidsToUnderflow": printed_split()},
    })


def main():
    new = {"_comment": "Written by bin/curate/c1033_separation_runs.py (C1033): native runs of the solids cases thickener01, centrifuge01, "
                       "centrifuge02 and hydrocyclone01 and of scratch copies of the first three; --check does it again.", **build()}
    if "--check" in sys.argv:
        d = differ(json.loads(OUT.read_text()), new) if OUT.exists() else "no file"
        if d:
            print("gui/src/case/solidLiquidSeparationTable.json is stale (%s): python3 bin/curate/c1033_separation_runs.py" % d)
            return 1
        print("c1033_separation_runs: OK")
        return 0
    OUT.write_text(json.dumps(new, indent=1) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
