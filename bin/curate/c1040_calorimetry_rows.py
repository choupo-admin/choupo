#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1040_calorimetry_rows -- writes gui/src/ui/methods/calorimetryTable.json from native runs.

The chapter `calorimetry` (BACKLOG C1040) reads here every number that the
engine gives it.  Two props cases are written into a scratch folder and run on
the catalogue records:

  heats     Cp_ig of six gases (propertyScan1D); the reaction enthalpies and
            entropies of the ring reactions, of two hydrogenations, of the
            combustion of cyclopropane and of hydrogen, and of the ammonia synthesis
            (reactionGibbs); the boiling point at 1 atm and the heat of
            vaporization there of ten liquids (propertyPoint, run twice)
  mixing    the activity coefficients of ethanol + water with the catalogue's
            NRTL pair (activityCoefficients) at each measured temperature and
            1 K on either side; g^E/RT = sum x ln(gamma), and h^E =
            -R T^2 d(g^E/RT)/dT, the central difference, are taken here

and steady/flowsheets/neutralisation01_hcl_naoh_heat is run as shipped, with
acetic acid in place of HCl, and with ammonia in place of NaOH.  The last one
drops the seal of the case, since ammonia is not among its own records, and
reads the catalogue, where dilute HCl keeps a trace of the molecular acid.

  python3 bin/curate/c1040_calorimetry_rows.py            write the table
  python3 bin/curate/c1040_calorimetry_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NEUTRAL = "steady/flowsheets/neutralisation01_hcl_naoh_heat"
OUT = ROOT / "gui/src/ui/methods/calorimetryTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
R = 8.314462618
ATM = 101325
GASES = ("Ar", "N2", "CO2", "water", "CH4", "ethane")
TEMPS = range(300, 1001, 50)
LIQUIDS = ("propane", "nHexane", "cyclohexane", "benzene", "toluene", "NH3", "water", "methanol", "ethanol", "aceticAcid")
#  the (temperature, mole fraction of ethanol) of the measured heats of mixing that the page quotes
MIXTURES = ((298.15, 0.5), (323.15, 0.495), (333.15, 0.4818), (363.15, 0.4817), (383.15, 0.5534))
CURVE = tuple((float(T), 0.5) for T in range(290, 391, 10))
AMMONIA_T = [298.15, 350.0, 400.0, 450.0, 500.0, 550.0] + [t + 273.15 for t in range(325, 501, 25)]

REACTIONS = {
    "ring3": "cyclopropane -1  ethane -3  propane 3", "ring4": "cyclobutane -1  ethane -4  propane 4",
    "ring5": "cyclopentane -1  ethane -5  propane 5", "ring6": "cyclohexane -1  ethane -6  propane 6",
    "ene": "cyclohexene -1  H2 -1  cyclohexane 1", "benzene": "benzene -1  H2 -3  cyclohexane 1",
    "steam": "H2 -1  O2 -0.5  water 1", "burn": "cyclopropane -1  O2 -4.5  CO2 3  water 3", "ammonia": "N2 -0.5  H2 -1.5  NH3 1",
}


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(program, case):
    p = subprocess.run([str(binary(program))], cwd=case, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("%s in %s failed (rc %d): %s" % (program, case, p.returncode, (p.stdout + p.stderr)[-600:]))
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
    return json.loads(m.group(1))


def props(tmp, name, components, liquid, ops, reactions=""):
    """One choupoProps case; gives {op: {key: value}} and the folder of its files."""
    case = tmp / name
    (case / "system").mkdir(parents=True, exist_ok=True)
    (case / "constant").mkdir(exist_ok=True)
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "%s";\nverbosity 1;\n' % name)
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    (case / "constant/reactions").write_text(reactions)
    (case / "constant/thermoPhysPropDict").write_text(
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( %s );\nequilibrium { formulation gammaPhi; "
        "liquid { activityModel %s standardState pureLiquid; } vapour { fugacityModel idealGas; } }\n" % (" ".join(components), liquid))
    return run("choupoProps", case), case


def kpis(result):
    """{op: {key: value}} of a props result."""
    return {o["name"]: o["diagnostics"] for o in result["operationResults"]}


def r6(v):
    return float("%.6g" % v)


def rows(path):
    with open(path) as f:
        return list(csv.DictReader(f))


def heats(tmp):
    terms = {k: re.findall(r"(\S+) (-?[0-9.]+)", v) for k, v in REACTIONS.items()}
    comps = sorted({c for t in terms.values() for c, _ in t} | set(GASES) | set(LIQUIDS))
    text = "\n".join("%s { stoichiometry ( %s ); }" % (k, " ".join("{ component %s; nu %s; }" % x for x in t)) for k, t in terms.items())

    def gibbs(name, which, temps, liquid=()):
        ph = " ".join("%s %s;" % (c, "pureLiquid" if c in liquid else "idealGas") for c in sorted({c for w in which for c, _ in terms[w]}))
        return "{ name %s; type reactionGibbs; reactions ( %s ); phases { %s } temperatures ( %s ); output { file %s.csv; } }" % (
            name, " ".join(which), ph, " ".join("%.2f" % t for t in temps), name)

    ops = ["{ name cp_%s; type propertyScan1D; vary { variable T; from %d; to %d; n %d; } state { P 1e5 Pa; composition { %s 1.0; } } properties ( Cp_ig ); output { file cp_%s.csv; } }"
           % (c, TEMPS[0], TEMPS[-1], len(TEMPS), c, c) for c in GASES]
    ops += [gibbs("rings", ["ring3", "ring4", "ring5", "ring6"], [298.15]), gibbs("hydrogen", ["ene", "benzene"], [298.15, 355.0]),
            gibbs("burnt", ["burn", "steam"], [298.15], ("water",)), gibbs("nh3", ["ammonia"], AMMONIA_T)]
    ops += ["{ name tb_%s; type propertyPoint; state { T 300 K; P %d Pa; composition { %s 1.0; } } properties ( T_bubble ); }" % (c, ATM, c) for c in LIQUIDS]
    res, case = props(tmp, "heats", comps, "ideal;", ops, text)
    tb = {c: kpis(res)["tb_" + c]["T_bubble"] for c in LIQUIDS}
    cp = {c: [r6(float(r["Cp_ig"])) for r in rows(case / ("cp_%s.csv" % c))] for c in GASES}

    def reaction(name):
        return [{"reaction": r["reaction"], "T": r6(float(r["T_K"])), "dH": r6(float(r["dH_kJ_mol"])), "dS": r6(float(r["dS_J_molK"])), "lnK": r6(float(r["lnK"]))}
                for r in rows(case / (name + ".csv"))]
    out = {k: reaction(k) for k in ("rings", "hydrogen", "burnt", "nh3")}
    ops = ["{ name hv_%s; type propertyPoint; state { T %.6f K; P %d Pa; composition { %s 1.0; } } properties ( Hvap_%s ); }" % (c, tb[c], ATM, c, c) for c in LIQUIDS]
    res, _ = props(tmp, "vapor", LIQUIDS, "ideal;", ops)
    boil = [{"liquid": c, "Tb": r6(tb[c]), "Hvap": r6(kpis(res)["hv_" + c]["Hvap_" + c])} for c in LIQUIDS]
    return {"T": list(TEMPS), "cp": cp, **out, "boiling": boil}


def mixing(tmp, name, states):
    ops = []
    for i, (T, x) in enumerate(states):
        for tag, dT in (("lo", -1), ("at", 0), ("hi", 1)):
            ops.append("{ name m%d%s; type activityCoefficients; temperature %.2f K; composition { ethanol %r; water %r; } }" % (i, tag, T + dT, x, round(1 - x, 6)))
    k = kpis(props(tmp, name, ("ethanol", "water"), "{ model NRTL; binaryParameters { ethanol-water { } } }", ops)[0])
    out = []
    for i, (T, x) in enumerate(states):
        g = {t: x * math.log(k["m%d%s" % (i, t)]["gamma_ethanol"]) + (1 - x) * math.log(k["m%d%s" % (i, t)]["gamma_water"]) for t in ("lo", "at", "hi")}
        out.append({"T": T, "x": x, "gE_RT": r6(g["at"]), "gE_RT_lo": float("%.9g" % g["lo"]), "gE_RT_hi": float("%.9g" % g["hi"]), "hE": r6(-R * T * T * (g["hi"] - g["lo"]) / 2)})
    return out


def neutral(tmp):
    """Heat given off per mole of water formed, kJ/mol: 1 kmol/h of each solute."""
    def one(name, acid, base, sealed=True):
        case = tmp / name
        shutil.copytree(ROOT / "tutorials" / NEUTRAL, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected"))
        if acid != "HCl":
            f = case / "0/acidFeed"
            f.write_text(re.sub(r"\bHCl 1\.0", acid + " 1.0", f.read_text()))
        if base != "NaOH":
            for f in (case / "0/base", case / "constant/thermoPhysPropDict"):
                f.write_text(f.read_text().replace("NaOH", base))
        if not sealed:
            (case / "constant/propertyManifest").unlink()
            for d in ("components", "species", "chemistry", "parameters", "utilities"):
                shutil.rmtree(case / "constant" / d, ignore_errors=True)
        res = run("choupoSolve", case)
        pH = {s: res["streams"][s].get("speciation", {}).get("pH") for s in ("acidFeed", "base", "adjusted")}
        return {"acid": acid, "base": base, "heat": r6(-res["kpis"]["mix01"]["Q_kW"] * 3.6), "pH": {s: r6(v) for s, v in pH.items()}}
    return [one("strong", "HCl", "NaOH"), one("weakAcid", "aceticAcid", "NaOH"), one("weakBase", "HCl", "NH3", False)]


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1040_"))
    try:
        return {"_comment": "RECORDED native runs by bin/curate/c1040_calorimetry_rows.py; --check re-runs. Do not edit.",
                "neutralCase": NEUTRAL, **heats(tmp), "mixing": mixing(tmp, "mixing", MIXTURES), "mixingCurve": mixing(tmp, "curve", CURVE), "neutral": neutral(tmp)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1) + "\n"
    text = re.sub(r"\[\s+([-0-9.,e\s]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1040_calorimetry_rows: %s is stale; run bin/curate/c1040_calorimetry_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
