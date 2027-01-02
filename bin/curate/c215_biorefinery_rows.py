#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c215_biorefinery_rows -- writes gui/src/ui/methods/biorefineryReactionsTable.json from native runs.

The chapter `biorefinery-reactions` (BACKLOG C215) reads here every number that the
engine gives it.  All runs are copies of the shipped case
props/gibbs/landscape06_nitrogen_fixation_routes with its component list, its
constant/reactions and its system/propsDict rewritten:

  reactions   dH and dG at 298.15 K of the reactions of the chapter, one
              `reactionGibbs` operation each, every species on its declared state
  species     the heat of combustion to CO2 gas and liquid water, by the same
              operation on X + O2 -> CO2 + H2O; formula, molar mass and enthalpy of
              formation from the component record
  hand        lactic and succinic acid: their records carry a measured enthalpy of
              formation and no entropy, so `reactionGibbs` refuses them by name;
              the heat of combustion is the sum by hand from the record and from the
              engine's own CO2 and water.  `notLoaded` keeps the engine's words
  formulas    species without a formation record: the formula only
  maps        `gibbsMap` on the atoms of one glucose and W water (feed CO 6, H2 6,
              water W), 400 to 1400 K at 1 bar, with solid carbon allowed and not
              allowed, and W = 6 at 30 bar from 700 K (colder cells with solid carbon
              do not converge, and water condenses there); moles per mole of glucose
              from the mole fractions by the oxygen balance, held to the carbon and
              hydrogen balances

  python3 bin/curate/c215_biorefinery_rows.py            write the table
  python3 bin/curate/c215_biorefinery_rows.py --check    refuse a stale table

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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalogue  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/props/gibbs/landscape06_nitrogen_fixation_routes"
RECORDS = ROOT / "data/standards/components"
OUT = ROOT / "gui/src/ui/methods/biorefineryReactionsTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

# name: (C, H, O, declared state, what the heat of formation of the record is)
SPECIES = {
    "glucose": (6, 12, 6, "pureSolid", "crystal"), "sucrose": (12, 22, 11, "pureSolid", "crystal"),
    "glycerol": (3, 8, 3, "pureLiquid", "gas"), "aceticAcid": (2, 4, 2, "pureLiquid", "gas"),
    "furfural": (5, 4, 2, "pureLiquid", "gas"), "ethanol": (2, 6, 1, "pureLiquid", "gas"),
    "methanol": (1, 4, 1, "pureLiquid", "gas"), "nButanol": (4, 10, 1, "pureLiquid", "gas"),
    "methylOleate": (19, 36, 2, "pureLiquid", "estimate"), "ethylene": (2, 4, 0, "idealGas", "gas"),
    "propane": (3, 8, 0, "idealGas", "gas"), "nHexane": (6, 14, 0, "pureLiquid", "gas"),
    "nHeptadecane": (17, 36, 0, "pureLiquid", "gas"), "nOctadecane": (18, 38, 0, "pureLiquid", "gas"),
    "CH4": (1, 4, 0, "idealGas", "gas"), "graphite": (1, 0, 0, "pureSolid", "element"),
    "CO": (1, 0, 1, "idealGas", "gas"), "H2": (0, 2, 0, "idealGas", "element"),
}
BURNT = {"CO2": (1, 0, 2, "idealGas"), "water": (0, 2, 1, "pureLiquid"), "O2": (0, 0, 2, "idealGas")}
HAND = {"lacticAcid": (3, 6, 3), "succinicAcid": (4, 6, 4)}
# No measured heat of formation in data/standards/components (a record, where there is one, holds a prediction).
FORMULAS = {
    "cellulose": (6, 10, 5), "xylose": (5, 10, 5), "hydroxymethylfurfural": (6, 6, 3), "levulinicAcid": (5, 8, 3),
    "sorbitol": (6, 14, 6), "triolein": (57, 104, 6), "ligninUnit": (10, 12, 3), "formicAcid": (1, 2, 2),
}
REACTIONS = {
    "ethanolFermentation": {"glucose": -1, "ethanol": 2, "CO2": 2},
    "methaneFermentation": {"glucose": -1, "CH4": 3, "CO2": 3},
    "aceticFermentation": {"glucose": -1, "aceticAcid": 3},
    "butanolFermentation": {"glucose": -1, "nButanol": 1, "CO2": 2, "water": 1},
    "ethanolDehydration": {"ethanol": -1, "ethylene": 1, "water": 1},
    "glucoseChar": {"glucose": -1, "graphite": 6, "water": 6},
    "glucoseHexane": {"glucose": -1, "H2": -7, "nHexane": 1, "water": 6},
    "glucoseHexaneAlone": {"glucose": -19, "nHexane": 12, "CO2": 42, "water": 30},
    "glucoseReforming": {"glucose": -1, "water": -6, "CO2": 6, "H2": 12},
    "glucoseGasification": {"glucose": -1, "CO": 6, "H2": 6},
    "shift": {"CO": -1, "water": -1, "CO2": 1, "H2": 1},
    "methaneToHydrogen": {"CH4": -1, "water": -2, "CO2": 1, "H2": 4},
    "oleateOctadecane": {"methylOleate": -1, "H2": -4, "nOctadecane": 1, "methanol": 1, "water": 1},
    "oleateHeptadecane": {"methylOleate": -1, "H2": -2, "nHeptadecane": 1, "CO2": 1, "CH4": 1},
    "glycerolPropane": {"glycerol": -1, "H2": -3, "propane": 1, "water": 3},
}
HAND_REACTIONS = {
    "lacticFermentation": {"glucose": -1, "lacticAcid": 2},
    "succinicFermentation": {"glucose": -7, "CO2": -6, "succinicAcid": 12, "water": 6},
}
WATERS, PRESSED = (0, 6, 18), 6
MAP_SPECIES = {"water": (0, 2, 1), "CO2": (1, 0, 2), "CO": (1, 0, 1), "H2": (0, 2, 0), "CH4": (1, 4, 0), "graphite": (1, 0, 0)}


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def r6(v):
    return float("%.6g" % v)


def props(components, operations, reactions=None):
    """One run of choupoProps on a copy of the shipped case: (its CSV files, the text of its refusal or None)."""
    tmp = Path(tempfile.mkdtemp(prefix="c215_"))
    try:
        case = tmp / "case"
        shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "propertyManifest", "*.csv"))
        path = case / "constant/thermoPhysPropDict"
        text, n = re.subn(r"\ncomponents\s*\([^)]*\);", "\ncomponents ( %s );" % " ".join(components), path.read_text())
        if n != 1:
            sys.exit("landscape06: the component list left its thermoPhysPropDict")
        path.write_text(text)
        blocks = ["%s\n{\n    stoichiometry\n    (\n%s\n    );\n}\n" % (k, "\n".join("        { component %s; nu %.10g; }" % q for q in v.items())) for k, v in (reactions or {}).items()]
        (case / "constant/reactions").write_text("\n".join(blocks))
        (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(operations))
        p = subprocess.run([str(binary("choupoProps"))], cwd=case, env=ENV, capture_output=True, text=True)
        if p.returncode != 0:
            words = re.search(r"\*\*\* choupoProps fatal error: (.*)", p.stdout + p.stderr)
            return None, words.group(1).strip() if words else (p.stdout + p.stderr)[-400:]
        return {f.stem: list(csv.DictReader(open(f))) for f in case.glob("*.csv")}, None
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def balanced(name, terms):
    atoms = {**SPECIES, **BURNT, **HAND}
    for i in range(3):
        if abs(sum(nu * atoms[s][i] for s, nu in terms.items())) > 1e-9:
            sys.exit("%s is not balanced in %s" % (name, "CHO"[i]))


def record(name, key):
    text = re.sub(r"/\*.*?\*/|//[^\n]*", "", (RECORDS / (name + ".dat")).read_text(), flags=re.S)
    m = re.search(r"(?m)^\s*%s\s+([-\d.eE+]+);" % key, text)
    return float(m.group(1)) if m else None


# ---- heats ----------------------------------------------------------------------------------------------

def heats():
    burn = {"burn_" + n: {n: -1, "O2": -(c + h / 4 - o / 2), "CO2": c, "water": h / 2} for n, (c, h, o, _, _) in SPECIES.items()}
    every = {**REACTIONS, **burn}
    for k, v in {**every, **HAND_REACTIONS}.items():
        balanced(k, v)
    state = {k: v[3] for k, v in {**SPECIES, **BURNT}.items()}
    ops = ["{ name %s; type reactionGibbs; reactions ( %s ); phases { %s } temperatures ( 298.15 ); output { file %s.csv; } }"
           % (k, k, " ".join("%s %s;" % (s, state[s]) for s in v if abs(v[s]) > 0), k) for k, v in every.items()]
    every = {k: {s: nu for s, nu in v.items() if nu} for k, v in every.items()}
    got, words = props(list(state), ops, every)
    if got is None:
        sys.exit("reactionGibbs: " + words)
    row = {k: got[k][0] for k in every}
    dH, dG = ({k: float(row[k][c]) for k in every} for c in ("dH_kJ_mol", "dG_kJ_mol"))
    return dH, dG


def species_rows(dH):
    rows = []
    for n, (c, h, o, state, basis) in SPECIES.items():
        rows.append({"id": n, "C": c, "H": h, "O": o, "state": {"pureSolid": "s", "pureLiquid": "l", "idealGas": "g"}[state], "M": record(n, "MW"), "hhv": r6(-dH["burn_" + n]), "basis": basis, "source": "engine"})
    co2, water = record("CO2", "dHf_298") / 1000, -r6(-dH["burn_H2"])
    for n, (c, h, o) in HAND.items():
        if record(n, "s_298") is not None:
            sys.exit("%s.dat now carries s_298: make it an engine row and rewrite section 8" % n)
        formation = record(n, "dHf_298") / 1000
        rows.append({"id": n, "C": c, "H": h, "O": o, "state": "s", "M": record(n, "MW"), "hhv": r6(formation - c * co2 - h / 2 * water), "basis": "crystal", "source": "hand", "formation": formation})
    return rows, {"CO2": co2, "water": water, "glucose": record("glucose", "dHf_298") / 1000}


# ---- equilibrium -----------------------------------------------------------------------------------------

def equilibrium(job):
    water, carbon, bar = job
    allowed = [s for s in MAP_SPECIES if s != "graphite" or carbon]
    op = ("{ name map; type gibbsMap; elements ( C H O ); species ( %s ); feed { CO 6; H2 6; %s } Tgrid { from %d; to 1400; n %d; } Pgrid { from %g; to %g; n 1; } "
          "metric { type moleFraction; species H2; } anchors ( { T 900; P %g; } ); output { file map.csv; } }"
          % (" ".join("{ name %s; atoms ( %d %d %d ); }" % (s, *MAP_SPECIES[s]) for s in allowed), "water %d;" % water if water else "", 400 if bar == 1 else 700, 21 if bar == 1 else 15, bar * 1e5, bar * 1e5, bar * 1e5))
    got, words = props(allowed + ["O2"], [op])
    if got is None:
        sys.exit("gibbsMap W=%d carbon=%s %g bar: %s" % (water, carbon, bar, words))
    rows = []
    for q in got["map"]:
        x = {s: float(q["x_" + s]) for s in allowed if s != "graphite"}
        if q["converged"] != "1":
            sys.exit("gibbsMap W=%d %s K: not converged" % (water, q["T_K"]))
        total = (6 + water) / (x["water"] + 2 * x["CO2"] + x["CO"])
        n = {s: total * v for s, v in x.items()}
        solid = float(q["s_graphite"]) if carbon else 0.0
        if abs(n["CO2"] + n["CO"] + n["CH4"] + solid - 6) > 2e-3 or abs(2 * n["water"] + 2 * n["H2"] + 4 * n["CH4"] - 12 - 2 * water) > 2e-3:
            sys.exit("gibbsMap W=%d carbon=%s %g bar %s K: the carbon or hydrogen balance is open" % (water, carbon, bar, q["T_K"]))
        rows.append({"t": round(float(q["T_K"])), "H2": n["H2"], "CH4": n["CH4"], "CO": n["CO"], "CO2": n["CO2"], "water": n["water"], "C": solid})
    return {"water": water, "carbon": carbon, "bar": bar, "rows": [{k: round(v, 4) if k != "t" else v for k, v in r.items()} for r in rows]}


# ---- the table --------------------------------------------------------------------------------------------

def build():
    for n in FORMULAS:
        f = RECORDS / (n + ".dat")
        if f.exists() and not catalogue.predicted(f.read_text(encoding="utf-8")):
            sys.exit("%s has a reviewed record now: give it a heat and rewrite section 8" % n)
    dH, dG = heats()
    rows, formation = species_rows(dH)
    _, refusal = props(["lacticAcid", "CO2", "water", "O2"], ["{ name x; type reactionGibbs; reactions ( x ); phases { lacticAcid pureSolid; } temperatures ( 298.15 ); output { file x.csv; } }"], {"x": {"lacticAcid": -1}})
    if not refusal:
        sys.exit("reactionGibbs prices lacticAcid now: make it an engine row and rewrite section 8")
    jobs = [(w, c, 1) for w in WATERS for c in (True, False)] + [(PRESSED, c, 30) for c in (True, False)]
    with ThreadPoolExecutor(2) as pool:
        maps = list(pool.map(equilibrium, jobs))
    return {
        "_comment": "RECORDED native runs by bin/curate/c215_biorefinery_rows.py; --check re-runs. Do not edit.",
        "species": rows, "burnt": {"CO2": record("CO2", "MW"), "water": record("water", "MW"), "O2": record("O2", "MW")}, "formation": formation,
        "formulas": [{"id": n, "C": c, "H": h, "O": o} for n, (c, h, o) in FORMULAS.items()],
        "reactions": [{"id": k, "terms": v, "dH": r6(dH[k]), "dG": r6(dG[k])} for k, v in REACTIONS.items()],
        "handReactions": [{"id": k, "terms": v} for k, v in HAND_REACTIONS.items()],
        "notLoaded": refusal, "maps": maps,
    }


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c215_biorefinery_rows: %s is stale; run bin/curate/c215_biorefinery_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
