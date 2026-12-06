#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c535_pcsaft_record -- record the engine runs behind the EduTool chapter
"PC-SAFT" (gui/src/ui/methods/PcSaftTheoryTool.tsx).

    bin/curate/c535_pcsaft_record.py
    CHOUPO_PROPS=/path/to/choupoProps bin/curate/c535_pcsaft_record.py

WHAT IT RECORDS, all copied from the engine's own output and never computed here:

  points   one `propertyPoint` per fluid (n-hexane, water, ethanol) at 298.15 K
           and 1 bar on PC-SAFT: Z and v_molar (the vapour label), Z_liquid and
           v_molar_liq (the liquid root);
  assoc    the engine's construction-time verification lines for each associating
           pure fluid: the liquid number density, X^A and a_assoc;
  scans    one `propertyScan1D` in pressure per fluid and isotherm (400, 450,
           500 K; 0.1 to 2 bar): Z under the vapour label, the fallback of the
           live figure when the engine is not loaded;
  flash20  the recorded K-values and V/F of the case flash20_ethanol_water_pcsaft,
           read from its `expected` file (the golden), not re-run;
  engineCommit  the commit the engine's banner prints; `case`, the scratch case name.

Output: gui/src/case/pcSaftRecorded.json (held by gui/tests/pcSaftTheoryTool.test.ts).
"""
import csv
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "case", "pcSaftRecorded.json")
PROPS = os.environ.get("CHOUPO_PROPS", os.path.join(ROOT, "build", "linux64Gcc", "choupoProps"))
FLUIDS = ["nHexane", "water", "ethanol"]
TEMPS = [400, 450, 500]
P_FROM_BAR, P_TO_BAR, N = 0.1, 2.0, 20
CASE = "scratch propertyPoint and propertyScan1D, pure nHexane, water and ethanol, formulation phiPhi, model PCSAFT (bin/curate/c535_pcsaft_record.py)"
FLASH20 = os.path.join(ROOT, "tutorials", "steady", "flash", "flash20_ethanol_water_pcsaft", "expected")

CONTROL = 'application   choupoProps;\ndescription   "C535 scratch";\nverbosity     3;\n'
THERMO = ("recordType    thermophysicalPropertySystem;\nschemaVersion 1;\n\ncomponents    ( %s );\n\n"
          "equilibrium\n{\n    formulation phiPhi;\n    equationOfState { model PCSAFT; }\n}\n" % " ".join(FLUIDS))


def run(case, props):
    for sub in ("system", "constant"):
        os.makedirs(os.path.join(case, sub), exist_ok=True)
    open(os.path.join(case, "system", "controlDict"), "w").write(CONTROL)
    open(os.path.join(case, "constant", "thermoPhysPropDict"), "w").write(THERMO)
    open(os.path.join(case, "system", "propsDict"), "w").write(props)
    r = subprocess.run([PROPS, "."], cwd=case, capture_output=True, text=True)
    return r.stdout


def main():
    rec = {"_comment": "RECORDED engine run: written by bin/curate/c535_pcsaft_record.py (choupoProps). Do not edit by hand.",
           "case": CASE, "fluids": FLUIDS, "temperatures_K": TEMPS,
           "scanBar": [P_FROM_BAR, P_TO_BAR, N], "points": {}, "assoc": {}, "scans": {}}
    with tempfile.TemporaryDirectory() as tmp:
        ops = "".join(
            "    {\n        name p_%s;\n        type propertyPoint;\n"
            "        state { T 298.15 K; P 1 bar; composition { %s 1.0; } }\n"
            "        properties ( Z Z_liquid v_molar v_molar_liq );\n    }\n" % (f, f) for f in FLUIDS)
        out = run(os.path.join(tmp, "pt"), "operations\n(\n" + ops + ");\n")
        stamp = re.search(r"\(commit ([0-9a-f]+)\)", out)
        rec["engineCommit"] = stamp.group(1)
        body = out[out.index('{\n  "binary"'):out.index("<<<Choupo:result-end>>>")]
        res = json.loads(body)
        for o in res["operationResults"]:
            d = o["diagnostics"]
            rec["points"][o["name"][2:]] = {k: d[k] for k in ("Z", "Z_liquid", "v_molar", "v_molar_liq")}
        for m in re.finditer(r"assoc pure component (\d+) \((\w+)\): rho_liq (\S+) /m3, X\^D (\S+), X\^A (\S+), a_assoc (\S+),", out):
            name = FLUIDS[int(m.group(1))]
            rec["assoc"][name] = {"scheme": m.group(2), "rho_liq_m3": float(m.group(3)),
                                  "X_A": float(m.group(5)), "a_assoc": float(m.group(6))}
            rec["assoc"][name]["XD"] = float(m.group(4))
        for f in FLUIDS:
            rec["scans"][f] = {}
            for T in TEMPS:
                sc = ("operations\n(\n    {\n        name scan;\n        type propertyScan1D;\n"
                      "        vary { variable P; from %s bar; to %s bar; n %d; }\n"
                      "        state { T %d K; composition { %s 1.0; } }\n"
                      "        properties ( Z );\n        output { file scan.csv; }\n    }\n);\n"
                      % (P_FROM_BAR, P_TO_BAR, N, T, f))
                case = os.path.join(tmp, "%s_%d" % (f, T))
                run(case, sc)
                with open(os.path.join(case, "scan.csv")) as fh:
                    rows = list(csv.DictReader(fh))
                if len(rows) != N:
                    sys.exit("%d rows at %s %d K" % (len(rows), f, T))
                rec["scans"][f][str(T)] = [float(r["Z"]) for r in rows]
                rec["P_bar"] = [float(r["P"]) / 1e5 for r in rows]
    kp = {}
    for line in open(FLASH20):
        w = line.split()
        if len(w) >= 4 and w[0] == "kpi" and w[1] in ("flashPCSAFT", "flashNRTL"):
            kp.setdefault(w[1], {})[w[2]] = float(w[3])
    rec["flash20"] = {"case": "steady/flash/flash20_ethanol_water_pcsaft", "T_K": 358.15, "P_Pa": 101325,
                      "PCSAFT": {k: kp["flashPCSAFT"][k] for k in ("V_over_F", "K_ethanol", "K_water")},
                      "NRTL": {k: kp["flashNRTL"][k] for k in ("V_over_F", "K_ethanol", "K_water")}}
    with open(OUT, "w") as fh:
        json.dump(rec, fh, indent=1)
        fh.write("\n")
    print("wrote", OUT, "commit", rec["engineCommit"])


main()
