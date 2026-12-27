#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c288_reaction_heat_rows -- writes gui/src/ui/methods/heatOfReactionTable.json from native runs.

The chapter `heat-of-reaction` (BACKLOG C288) reads here every number that the
engine gives it.

  heats     choupoProps, reactionGibbs on the catalogue records: three liquid
            reactions priced with every species a gas and with every species a
            liquid, at eight temperatures; the formation reaction of each
            species from graphite, H2 and O2, as a gas and as a liquid
  shifted   the same esterification with the formation enthalpy of methyl
            acetate moved by -5 .. +5 kJ/mol in a copy of its record, and the
            stirred tank cstr07 on that record
  tank      steady/reactors/cstr07_lhhw_methylAcetate as shipped, and with a
            `heatOfReaction {}` block at five values, at the value of column05
            and at that value placed at 318 K; one adiabatic copy, which refuses
  batch     batch/reactor/batch07_lhhw_methylAcetate as shipped (heat removed
            against moles reacted) and with the same block; batch02_adiabatic
  missing   the hydration of propylene oxide in an adiabatic batch, refused
            because the liquid of 1,2-propanediol has no enthalpy in its record
  oxide     steady/reactors/cstr08_furusawa_bistable as shipped: the temperature its
            feed would reach at complete conversion with no heat lost
  failure   batch/reactor/batch26_cooling_failure with its heat of reaction
            multiplied by 0.80 .. 1.20, and the boiling point of its liquid at the
            instant of the failure (props/thermo/bubble01)

The records of the property runs and the case folders are copies in a scratch
folder: nothing of the tree is touched.

  python3 bin/curate/c288_reaction_heat_rows.py            write the table
  python3 bin/curate/c288_reaction_heat_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/heatOfReactionTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
TANK = "steady/reactors/cstr07_lhhw_methylAcetate"
BATCH = "batch/reactor/batch07_lhhw_methylAcetate"
ADIABATIC = "batch/reactor/batch02_adiabatic"
GLYCOL = "steady/reactors/cstr08_furusawa_bistable"
FAILURE = "batch/reactor/batch26_cooling_failure"
COLD = ("ethanol", "aceticAcid", "ethylAcetate", "water")     # the charge of batch02_adiabatic
BOILING = "props/thermo/bubble01_reaction_mass_boiling_point"     # that reaction mass at the instant its cooling fails
T_COLD = 320.0                      # K, its starting temperature
TEMPS = (298.15, 303.15, 313.15, 320.0, 323.15, 333.15, 343.15, 353.15)
#  species: atoms of C, H, O -> the formation reaction from graphite, H2 and O2
SPECIES = {"methanol": (1, 4, 1), "aceticAcid": (2, 4, 2), "methylAcetate": (3, 6, 2), "water": (0, 2, 1),
           "ethanol": (2, 6, 1), "ethylAcetate": (4, 8, 2), "ethyleneOxide": (2, 4, 1), "ethyleneGlycol": (2, 6, 2)}
REACTIONS = {
    "methylAcetate": "methanol -1  aceticAcid -1  methylAcetate 1  water 1",
    "ethylAcetate": "ethanol -1  aceticAcid -1  ethylAcetate 1  water 1",
    "glycol": "ethyleneOxide -1  water -1  ethyleneGlycol 1",
}
SHIFTS = range(-5, 6)               # kJ/mol on the formation enthalpy of methyl acetate
DECLARED = (-4.0, -5.0, -6.0, -7.0, -8.0)   # kJ/mol, at 298.15 K
STATED = -5.67                      # kJ/mol, steady/distillation/column05_reactive_methylacetate, README
FACTORS = (0.80, 0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15, 1.20)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def execute(program, case):
    p = subprocess.run([str(binary(program))], cwd=case, env=ENV, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def run(program, case):
    rc, text = execute(program, case)
    if rc != 0:
        sys.exit("%s in %s failed (rc %d): %s" % (program, case, rc, text[-600:]))
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", text, flags=re.S)
    return json.loads(m.group(1))


def r6(v):
    return float("%.6g" % v)


def rows(path):
    with open(path) as f:
        return list(csv.DictReader(f))


def terms(name):
    """{species: nu}; `f:<species>` is the formation reaction from the elements."""
    if name.startswith("f:"):
        c, h, o = SPECIES[name[2:]]
        t = {"graphite": -c, "H2": -h / 2, "O2": -o / 2, name[2:]: 1}
        return {k: v for k, v in t.items() if v}
    return {k: float(v) for k, v in re.findall(r"(\S+) (-?[0-9.]+)", REACTIONS[name])}


def props(tmp, folder, wanted, local=None, cp=()):
    """wanted: {op: (reactions, phase, temperatures)}; gives {op: {reaction: [dH, ...]}} in kJ/mol.
    `cp`: species whose liquid heat capacity at the start of batch02_adiabatic is asked too, J/(mol K)."""
    case = tmp / folder
    (case / "system").mkdir(parents=True)
    (case / "constant/components").mkdir(parents=True)
    if local:
        name, text = local
        (case / "constant/components" / (name + ".dat")).write_text(text)
    names = sorted({r for w in wanted.values() for r in w[0]})
    word = lambda n: n.replace(":", "_")
    comps = sorted({c for n in names for c in terms(n)})
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "%s";\nverbosity 1;\n' % folder)
    (case / "constant/reactions").write_text("\n".join(
        "%s { stoichiometry ( %s ); }" % (word(n), " ".join("{ component %s; nu %g; }" % x for x in terms(n).items())) for n in names))
    (case / "constant/thermoPhysPropDict").write_text(
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( %s );\nequilibrium { formulation gammaPhi; "
        "liquid { activityModel ideal; standardState pureLiquid; } vapour { fugacityModel idealGas; } }\n" % " ".join(comps))
    ops = []
    for op, (reactions, phase, temps) in wanted.items():
        used = sorted({c for n in reactions for c in terms(n)})
        ph = " ".join("%s %s;" % (c, {"graphite": "pureSolid", "H2": "idealGas", "O2": "idealGas"}.get(c, phase)) for c in used)
        ops.append("{ name %s; type reactionGibbs; reactions ( %s ); phases { %s } temperatures ( %s ); output { file %s.csv; } }"
                   % (op, " ".join(word(n) for n in reactions), ph, " ".join("%.2f" % t for t in temps), op))
    ops += ["{ name cp_%s; type propertyPoint; state { T %g K; P 101325 Pa; composition { %s 1.0; } } properties ( Cp_liquid_%s ); }" % (c, T_COLD, c, c) for c in cp]
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    res = {o["name"]: o["diagnostics"] for o in run("choupoProps", case)["operationResults"]}
    out = {"cp": {c: r6(res["cp_" + c]["Cp_liquid_" + c]) for c in cp}} if cp else {}
    for op, (reactions, _, _) in wanted.items():
        table = rows(case / (op + ".csv"))
        out[op] = {n: [r6(float(r["dH_kJ_mol"])) for r in table if r["reaction"] == word(n)] for n in reactions}
    return out


def heats(tmp):
    form = ["f:" + s for s in SPECIES]
    got = props(tmp, "heats", {
        "gas": (list(REACTIONS), "idealGas", TEMPS), "liquid": (list(REACTIONS), "pureLiquid", TEMPS),
        "formGas": (form, "idealGas", (298.15,)), "formLiquid": (form, "pureLiquid", (298.15,))}, cp=COLD)
    return {"T": list(TEMPS), "cp": got["cp"], "gas": got["gas"], "liquid": got["liquid"],
            "formation": [{"species": s, "gas": got["formGas"]["f:" + s][0], "liquid": got["formLiquid"]["f:" + s][0], **check(s)} for s in SPECIES]}


def check(species):
    """The measured liquid formation enthalpy that the record carries as a check, kJ/mol, and its tolerance."""
    text = (ROOT / "data/standards/components" / (species + ".dat")).read_text()
    m = re.search(r"liquidHf298\s*\{\s*value\s+(\S+);\s*tolerance\s+(\S+);", text)
    return {"check": r6(float(m.group(1)) / 1000), "tolerance": r6(float(m.group(2)) / 1000)} if m else {"check": None, "tolerance": None}


def copy_case(tmp, folder, case, unseal=False):
    out = tmp / folder
    shutil.copytree(ROOT / "tutorials" / case, out, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "latest"))
    if unseal:
        (out / "constant/propertyManifest").unlink()
    return out


def edit(path, old, new):
    text = path.read_text()
    if text.count(old) != 1:
        sys.exit("%s: %r is there %d times, not once" % (path, old, text.count(old)))
    path.write_text(text.replace(old, new))


def shifted_record(kj):
    text = (ROOT / "data/standards/components/methylAcetate.dat").read_text()
    m = re.search(r"\n    dHf_298   (-[0-9.]+);", text)
    return text.replace(m.group(0), "\n    dHf_298   %.1f;" % (float(m.group(1)) + 1000 * kj)) + \
        '\nvariationOf methylAcetate;\nvariationReason "formation enthalpy moved by %g kJ/mol to show what an error of that size does";\n' % kj


def tank_row(result):
    k = result["kpis"]["reactor"]
    row = {"extent": r6(k["xi_esterification_meoac_mol_per_s"]), "Q": r6(k["Q_kW"])}
    if "dHrxnDeclared_esterification_meoac_kJ_per_mol" in k:
        row.update({n: r6(k["dHrxn%s_esterification_meoac_kJ_per_mol" % w]) for n, w in
                    (("declared", "Declared"), ("formation", "Formation"), ("difference", "Difference"))},
                   T=r6(k["T_dHrxnDeclared_esterification_meoac_K"]),
                   divergences=len(result["problemDivergence"]))
    return row


def shifted(tmp):
    out = []
    for i, kj in enumerate(SHIFTS):
        record = shifted_record(kj)
        heat = props(tmp, "shift%d" % i, {"heat": (["methylAcetate"], "pureLiquid", (298.15,))}, ("methylAcetate", record))
        case = copy_case(tmp, "tankShift%d" % i, TANK, unseal=True)
        (case / "constant/components").mkdir(exist_ok=True)
        (case / "constant/components/methylAcetate.dat").write_text(record)
        out.append({"shift": kj, "dH": heat["heat"]["methylAcetate"][0], **tank_row(run("choupoSolve", case))})
    return out


def declare(case, value, T):
    """Writes the block into the case's one reaction."""
    edit(case / "constant/reactions", "    limitingReactant   methanol;\n",
         "    limitingReactant   methanol;\n\n    heatOfReaction\n    {\n        value    %g kJ/mol;\n        T        %g K;\n        phase    liquid;\n"
         "        method   vantHoff;\n        source   \"column05_reactive_methylacetate\";\n        reason   \"comparison with the formation route\";\n    }\n" % (value, T))


def tank(tmp):
    def one(name, value=None, T=298.15):
        case = copy_case(tmp, name, TANK)
        if value is not None:
            declare(case, value, T)
        return tank_row(run("choupoSolve", case))
    case = copy_case(tmp, "tankAdiabatic", TANK)
    declare(case, STATED, 298.15)
    f = case / "system/flowsheetDict"
    f.write_text(re.sub(r"(\n\s*)operation(\s*)\{", r"\1operation\2{ thermalMode adiabatic;", f.read_text(), count=1))
    rc, text = execute("choupoSolve", case)
    return {"case": TANK, "shipped": one("tank"), "grid": [one("grid%d" % i, v) for i, v in enumerate(DECLARED)],
            "stated": one("stated", STATED), "stated318": one("stated318", STATED, 318.0),
            "adiabatic": {"exit": rc, "says": sentence(text)}}


def sentence(text):
    m = re.search(r"^ERROR: (.*)$", text, flags=re.M) or re.search(r"ERROR[^\n]*?: (.*)", text)
    return re.sub(r"\s+", " ", m.group(1)).strip()


def batch(tmp):
    case = copy_case(tmp, "batch", BATCH)
    res = run("choupoBatch", case)
    demand = rows(case / "reports/utilities/utilityDemand.csv")
    moles = {float(r["t"]): 1000 * float(r["reactor.n_methylAcetate"]) for r in rows(case / "trajectory.csv")}
    curve, heat = [{"t": 0, "heat": 0.0, "moles": 0.0}], 0.0
    for r in demand:
        heat -= float(r["deltaEnergy_kJ"])
        t = float(r["tEnd_s"])
        if t in moles:
            curve.append({"t": r6(t), "heat": r6(heat), "moles": r6(moles[t])})
    case = copy_case(tmp, "batchDeclared", BATCH)
    declare(case, STATED, 298.15)
    dec = run("choupoBatch", case)
    cold = run("choupoBatch", copy_case(tmp, "cold", ADIABATIC))
    k, d = cold["kpis"]["reactor"], dec["kpis"]["reactor"]
    start = (ROOT / "tutorials" / ADIABATIC / "0/internalStates/reactor").read_text()
    return {"case": BATCH, "heat": r6(res["kpis"]["campaign"]["energy_Q_ledger_kJ"]),
            "moles": r6(1000 * res["kpis"]["reactor"]["n_methylAcetate_final"]), "curve": curve,
            "declared": {"heat": r6(dec["kpis"]["campaign"]["energy_Q_ledger_kJ"]),
                         "difference": r6(d["dHrxnDifference_esterification_meoac_kJ_per_mol"]), "divergences": len(dec["problemDivergence"])},
            "adiabatic": {"case": ADIABATIC, "T0": float(re.search(r"\n\s*T\s+([0-9.]+) K;", start).group(1)), "T": r6(k["T_final"]),
                          "moles": r6(1000 * k["n_ethylAcetate_final"]), "total": r6(1000 * k["totalMoles_final"]), "t": r6(k["t_end"])}}


def missing(tmp):
    """batch02_adiabatic with propylene oxide + water -> 1,2-propanediol on the catalogue records."""
    case = copy_case(tmp, "missing", ADIABATIC, unseal=True)
    name = re.search(r"\n\s*reaction\s+(\w+);", (case / "system/flowsheetDict").read_text()).group(1)
    (case / "constant/reactions").write_text(
        name + " { limitingReactant 12PropyleneOxide; stoichiometry ( { component 12PropyleneOxide; nu -1; order 1; } "
        "{ component water; nu -1; order 0; } { component 12Propanediol; nu 1; order 0; } ); kinetics { type Arrhenius; A 1e3; Ea 7e4; } }\n")
    f = case / "constant/thermoPhysPropDict"
    f.write_text(re.sub(r"components\s*\([^)]*\);", "components ( 12PropyleneOxide water 12Propanediol );", f.read_text()))
    f = case / "0/internalStates/reactor"
    f.write_text(re.sub(r"molarComposition\s*\{[^}]*\}", "molarComposition { 12PropyleneOxide 0.1; water 0.9; 12Propanediol 0.0; }", f.read_text()))
    rc, text = execute("choupoBatch", case)
    return {"exit": rc, "says": sentence(text)}


def oxide(tmp):
    rc, text = execute("choupoSolve", copy_case(tmp, "oxide", GLYCOL))
    m = re.search(r"ceiling = complete conversion at ([0-9.]+) K", text)
    if rc != 0 or not m:
        sys.exit("%s: rc %d, or no ceiling printed" % (GLYCOL, rc))
    feed = next((ROOT / "tutorials" / GLYCOL / "0").rglob("feed*")).read_text()
    return {"case": GLYCOL, "feed": float(re.search(r"\n\s*T\s+([0-9.]+) K;", feed).group(1)), "ceiling": r6(float(m.group(1)))}


def failure(tmp):
    out = []
    for i, x in enumerate(FACTORS):
        case = copy_case(tmp, "failure%d" % i, FAILURE, unseal=True)
        f = case / "constant/components/productP.dat"
        m = re.search(r"\n(\s*)dHf_298(\s+)(-?[0-9.]+);", f.read_text())
        base = -60000.0                                # J/mol of B, the case's own heat (constant/reactions, header)
        edit(f, m.group(0), "\n%sdHf_298%s%.1f;" % (m.group(1), m.group(2), float(m.group(3)) + base * (x - 1)))
        k = run("choupoBatch", case)["kpis"]["reactor"]
        out.append({"factor": x, "heat": r6(base * x / 1000), "removed": r6(-k["E_reaction_total_kJ"]), "T": r6(k["T_final"])})
    ops = {o["name"]: o["diagnostics"] for o in run("choupoProps", copy_case(tmp, "boiling", BOILING))["operationResults"]}
    start = (ROOT / "tutorials" / FAILURE / "0/internalStates/reactor").read_text()
    total = 1000 * float(re.search(r"\n\s*totalMoles\s+([0-9.]+);", start).group(1))
    charge = []
    for name, x in re.findall(r"(\w+) ([0-9.]+);", re.search(r"molarComposition\s*\{([^}]*)\}", start).group(1)):
        if float(x):
            record = (ROOT / "tutorials" / FAILURE / "constant/components" / (name + ".dat")).read_text()
            charge.append({"moles": r6(total * float(x)), "cp": float(re.search(r"\nliquidHeatCapacity\s*\{[^}]*?coefficients\s*\(([0-9.]+)\)", record).group(1))})
    return {"case": FAILURE, "rows": out, "charge": charge, "boiling": r6(ops["reactionMassBubblePoint"]["T_bubble"])}


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c288_"))
    try:
        return {"_comment": "RECORDED native runs by bin/curate/c288_reaction_heat_rows.py; --check re-runs. Do not edit.",
                "heats": heats(tmp), "shifted": shifted(tmp), "tank": tank(tmp), "batch": batch(tmp),
                "missing": missing(tmp), "oxide": oxide(tmp), "failure": failure(tmp)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\[\s+([-0-9.,e\s]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    if "--check" in argv:
        if (OUT.read_text() if OUT.exists() else "") != text:
            print("c288_reaction_heat_rows: %s is stale; run bin/curate/c288_reaction_heat_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
