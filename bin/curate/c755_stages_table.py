#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c755_stages_table -- the numbers and case text behind the EduTool chapter
"From ideal stages to hardware" (gui/src/ui/methods/StagesToHardwareTool.tsx).

    bin/curate/c755_stages_table.py            write gui/src/case/stagesToHardwareTable.json
    bin/curate/c755_stages_table.py --check    exit 1 when the file differs from a fresh run

WHAT IT DOES.  Reads the `expected` golden of five shipped cases and copies
the KPI rows named in KEYS, and copies a few blocks of case text (the stage
model's `operation` lines, the packing blocks, the design specification) as
text.  It computes NOTHING: a number in the output is a number a golden holds.
The page reads this file through stagesToHardwareFacts.ts, so one quantity
(x_D_LK of column37, say) has one value wherever the chapter shows it.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
STEADY = os.path.join(ROOT, "tutorials", "steady")
OUT = os.path.join(ROOT, "gui", "src", "case", "stagesToHardwareTable.json")

# case folder (under tutorials/steady) -> { unit name in the golden -> keys copied }
KEYS = {
    "distillation/column37_yanagi_efficiency_fullMESH": {"column37": [
        "nStages", "nTrays", "feedStage", "E_MV_mean", "E_MV_min", "E_MV_max", "efficiencyPasses",
        "x_D_LK", "floodApproach_max", "dP_column_kPa", "diameter", "diameterDesigned",
        "diameter_rectifying", "diameter_stripping", "Q_reboiler_kW"]},
    "distillation/shortcut03_c6c7_34kPa": {"column": [
        "N_min", "R_min", "N_theoretical", "feed_stage", "R", "x_D_LK", "Q_reboiler_kW"]},
    "distillation/column21_design_curve_ethanol_water": {"column": [
        "R", "D", "x_D_LK", "x_B_HK", "nStages", "feedStage", "diameter", "diameterDesigned",
        "floodApproach_max", "Q_reboiler_kW"]},
    "distillation/ratebased05_billetSchultes_pall25_c6c7": {"column": [
        "HETP", "theoreticalStages_bed", "uV_over_uVFl_max", "dP_bed_mbar_per_m", "segments", "holdup_mean", "uL_mean_m3_m2h"]},
    "absorption/packedAbsorber03_CO2_water_mellapak250Y": {"scrubber": [
        "height_m", "diameter_m", "segments", "recovery_CO2", "H_OG_CO2_m", "N_OG_CO2",
        "floodFraction_max", "dP_bed_Pa", "L_over_V", "P_gasIn_Pa"]},
    # A2a (steps 8-10): the device witnesses at total reflux, the fast reaction, the absorbers
    "distillation/trayEfficiency01_yanagi14": {"column": [
        "dP_column_kPa", "theoreticalStages_trays", "floodApproach_max"]},
    "distillation/packing01_schulz_0p10bar": {"column": [
        "HETP", "theoreticalStages_bed", "dP_bed_mbar_per_m", "dP_over_dPflood_max", "holdup_mean", "uL_mean_m3_m2h"]},
    "absorption/packedAbsorber05_CO2_NaOH_reactive": {"scrubber": [
        "height_m", "diameter_m", "recovery_CO2", "dP_bed_Pa", "Ha_min", "Ha_max", "E_min", "E_max"]},
    "absorption/absorber01_NH3_water": {"scrubber": ["recovery_NH3"]},
    # A2b (steps 11-12): the same packing at two liquid loads, carbon dioxide in water and ammonia in water
    "absorption/packedAbsorber01_CO2_N2_water_isothermal": {"scrubber": [
        "height_m", "H_OG_CO2_m", "N_OG_CO2", "L_over_V", "recovery_CO2",
        "absorptionFactor_CO2", "HETP_equivalent_CO2_m", "liquidResistanceShare_CO2"]},
    "absorption/packedAbsorber02_NH3_air_water_adiabatic": {"scrubber": [
        "height_m", "H_OG_NH3_m", "N_OG_NH3", "L_over_V", "recovery_NH3",
        "absorptionFactor_NH3", "HETP_equivalent_NH3_m", "liquidResistanceShare_NH3"]},
}


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def goldens(case, units):
    out = {u: {} for u in units}
    for line in read(os.path.join(STEADY, case, "expected")).splitlines():
        p = line.split()
        if len(p) >= 4 and p[0] == "kpi" and p[1] in units and p[2] in units[p[1]]:
            out[p[1]][p[2]] = float(p[3])
    for u, keys in units.items():
        miss = [k for k in keys if k not in out[u]]
        if miss:
            sys.exit("c755_stages_table: %s %s has no golden row %s" % (case, u, miss))
    return out


def block(text, key, start=0):
    """The text of `key { ... }` (braces included) by brace matching, from `start`."""
    m = re.compile(r"^[ \t]*%s\s*\n?\s*\{" % re.escape(key), re.M).search(text, start)
    if not m:
        sys.exit("c755_stages_table: no block %r" % key)
    i = text.index("{", m.start())
    depth = 0
    for j in range(i, len(text)):
        depth += (text[j] == "{") - (text[j] == "}")
        if depth == 0:
            return text[m.start():j + 1]
    sys.exit("c755_stages_table: unbalanced block %r" % key)


def dedent(t):
    lines = t.splitlines()
    n = min((len(l) - len(l.lstrip()) for l in lines if l.strip()), default=0)
    return "\n".join(l[n:].rstrip() for l in lines)


def build():
    rec = {"source": "tutorials/steady/*/expected (golden KPI rows) and the case text; nothing computed",
           "cases": {}}
    for case, units in KEYS.items():
        name = os.path.basename(case)
        rec["cases"][name] = {"kpis": goldens(case, units)}
    c37 = read(os.path.join(STEADY, "distillation/column37_yanagi_efficiency_fullMESH/system/flowsheetDict"))
    op = block(c37, "operation")
    stage_lines = [l for l in dedent(op).splitlines()]
    cut = next(i for i, l in enumerate(stage_lines) if l.strip().startswith("efficiency"))
    slow = read(os.path.join(STEADY, "absorption/packedAbsorber95_refusal_reactive_film_slow_regime",
                             "packedAbsorber95_refusal_reactive_film_slow_regime.cho"))
    d = re.search(r'^description\s+"([^"]+)"', slow, re.M)
    if not d:
        sys.exit("c755_stages_table: no description in packedAbsorber95")
    rec["cases"]["packedAbsorber95_refusal_reactive_film_slow_regime"] = {"description": d.group(1)}
    rec["cases"]["column37_yanagi_efficiency_fullMESH"]["stageModelText"] = "\n".join(stage_lines[:cut]).rstrip() + "\n}"
    rec["cases"]["column37_yanagi_efficiency_fullMESH"]["efficiencyText"] = dedent(block(op, "efficiency"))
    rb = read(os.path.join(STEADY, "distillation/ratebased05_billetSchultes_pall25_c6c7/system/flowsheetDict"))
    rec["cases"]["ratebased05_billetSchultes_pall25_c6c7"]["packingText"] = dedent(block(rb, "packing"))
    pa = read(os.path.join(STEADY, "absorption/packedAbsorber03_CO2_water_mellapak250Y/system/flowsheetDict"))
    rec["cases"]["packedAbsorber03_CO2_water_mellapak250Y"]["packingText"] = dedent(block(pa, "packing"))
    od = read(os.path.join(STEADY, "distillation/column21_design_curve_ethanol_water/system/outerDict"))
    i, j = od.index("manipulate"), od.index("options")
    rec["cases"]["column21_design_curve_ethanol_water"]["specText"] = od[i:j].rstrip() + "\n"
    return json.dumps(rec, indent=2, sort_keys=True) + "\n"


def main(argv):
    text = build()
    if "--check" in argv:
        have = read(OUT) if os.path.exists(OUT) else ""
        if have != text:
            print("c755_stages_table: %s is stale; run bin/curate/c755_stages_table.py" % os.path.relpath(OUT, ROOT))
            return 1
        return 0
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    print("wrote", os.path.relpath(OUT, ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
