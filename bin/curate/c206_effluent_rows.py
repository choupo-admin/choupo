#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c206_effluent_rows -- writes gui/src/ui/methods/effluentTreatmentTable.json from native runs.

The chapter `effluent-treatment` (BACKLOG C206) reads here every number that the
engine gives it.  Every case is a copy in a temporary folder.

  streams    what leaves nine plant cases (tutorials/plant) and feeds no unit:
             kg/h of the whole stream and of what makes it an effluent
  neutral    pH and duty of the mixer of neutralisation01 against the caustic
             dose, for hydrochloric acid and for a half-acetic acid water
  stripper   ammonia left by stripper01 against gas flow and number of stages
  still      K of aniline in the plant's own waste water, at 40 degC and at its
             boiling point, on the plant's UNIQUAC pair; and K of water at the
             temperature of the gas that leaves stripper01, for the evaporation
             that the unit leaves out
  calcite    flash16: calcium that arrives, calcium dissolved, calcium in the solid
  thickener  thickener01: solids, clear water and area for a settling test
  basin      an aerated basin of constant volume WITHOUT a settler: Monod growth
             and decay as two `expression` laws over mass-unit pseudo-components
             (the pattern of ctrl23), 100 m3/h with 500 mg/L of COD, run to its
             steady state for nine residence times, and four feed strengths at 5 d

The kinetic values are those of one training deck of the Oak Ridge National
Laboratory (Moore 2020, slides 12 and 18): 5.0 1/d, 60 mg/L of BOD5, 0.08 1/d,
0.6 g VSS per g BOD5, with BOD5 = 0.67 of the ultimate demand and 1.42 g of
oxygen per g VSS.  `KIN` below turns them into oxygen units.

  python3 bin/curate/c206_effluent_rows.py            write the table
  python3 bin/curate/c206_effluent_rows.py --keep-plants   the same without the plants (the aniline plant alone takes over ten minutes)
  python3 bin/curate/c206_effluent_rows.py --check    refuse a stale table

--check runs again everything that is quick (about 40 runs) and, of the plants,
the ones that take a few seconds; for the slow plants it holds the recorded
stream flow to the case's own golden (`expected`).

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

ROOT = Path(__file__).resolve().parents[2]
TUT = ROOT / "tutorials"
OUT = ROOT / "gui/src/ui/methods/effluentTreatmentTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
ATM = 101325.0


def r5(v):
    return float("%.5g" % v)


def quiet(v):
    """Five digits, and zero for what is only the round-off or the tolerance of a solver."""
    return 0.0 if abs(v) < 1e-3 else r5(v)


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(case, name="choupoSolve"):
    p = subprocess.run([str(binary(name)), str(case)], env=ENV, capture_output=True, text=True, errors="replace")
    if p.returncode != 0:
        sys.exit("%s failed on %s (rc %d): %s" % (name, case, p.returncode, (p.stdout + p.stderr)[-600:]))
    return json.loads(p.stdout[p.stdout.rindex(BEGIN) + len(BEGIN):p.stdout.rindex(END)])


class Copy:
    """A copy of a shipped case in a temporary folder."""

    def __init__(self, rel):
        self.rel = rel

    def __enter__(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="c206_"))
        self.case = self.tmp / Path(self.rel).name
        shutil.copytree(TUT / self.rel, self.case, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        return self.case

    def __exit__(self, *_):
        shutil.rmtree(self.tmp, ignore_errors=True)


def state(path, flows, t):
    body = "".join("    %s %.12g kmol/h;\n" % kv for kv in flows.items())
    path.write_text("componentMolarFlows\n{\n%s}\nT %.6g K;\nP %.6g Pa;\n" % (body, t, ATM))


# ---- what leaves the plants -----------------------------------------------------------------------------

#  case, stream, family, the species that make it an effluent, quick
PLANTS = [
    ("aniline01_gas_phase", "wasteWater", "water", ("aniline",), False),
    ("ChemicalPlantTutorial", "Purge", "water", ("ethanol", "sucrose"), True),
    ("acetonePlant", "waterProduct", "water", ("isopropanol", "acetone"), True),
    ("swro01_campoDalias", "spentBrine", "brine", (), False),
    ("lithiumBrinePlant", "raffinate", "brine", ("NaCl", "LiCl"), False),
    ("ammonia02_full_plant", "purge", "gas", ("NH3",), False),
    ("ammoniaPEQ_baseCase", "FlashGas", "gas", ("NH3",), False),
    ("hda", "Purge", "gas", ("benzene", "toluene"), True),
    ("acetonePlant", "offgas", "gas", ("acetone", "isopropanol"), True),
    ("aceticAcid02_plant", "purge", "gas", ("CO", "aceticAcid"), False),
    ("aceticAcid02_plant", "offgas", "gas", ("CO", "aceticAcid"), False),
]


def plant(name):
    with Copy("plant/" + name) as case:
        res = run(case)
        feeds = set()
        for d in case.rglob("flowsheetDict"):
            text = re.sub(r"//.*", "", d.read_text())
            feeds |= {w.split(".")[-1] for g in re.findall(r"\b(?:in|inputs)\s*\(?\s*([\w.\s]+?)\s*\)?;", text) for w in g.split()}
        return name, res, feeds


def golden_flow(case, stream):
    for line in (TUT / "plant" / case / "expected").read_text().splitlines():
        w = line.split()
        if w[:3] == ["stream", stream, "F"]:
            return float(w[3])
    return None


def plants(names):
    rows, product = [], {}
    with ThreadPoolExecutor(2) as pool:
        got = {n: (res, feeds) for n, res, feeds in pool.map(plant, names)}
    for case, stream, family, species, _ in PLANTS:
        if case not in got:
            continue
        res, feeds = got[case]
        if stream in feeds:
            sys.exit("%s: `%s` now feeds a unit, so it leaves the plant no more" % (case, stream))
        s, mw = res["streams"][stream], res["componentMolarMass"]
        kg = {c: 3600 * s["F"] * x * mw[c] for c, x in s["composition"].items()}
        bad = {c: v for c, v in kg.items() if c in species} if species else {c: v for c, v in kg.items() if c != "water"}
        rows.append({"case": case, "stream": stream, "family": family, "t": r5(s["T"]), "vf": r5(s["vf"]), "kmol": r7(3600 * s["F"]), "kg": r5(3600 * s["F_mass"]),
                     "water": r5(kg.get("water", 0)), "species": {c: r5(v) for c, v in sorted(bad.items(), key=lambda q: -q[1])[:6]}, "unwanted": r5(sum(bad.values()))})
        if case.startswith("aniline01"):
            a = res["streams"]["anilineProduct"]
            product = {"kg": r5(3600 * a["F"] * a["composition"]["aniline"] * mw["aniline"]), "mwAniline": mw["aniline"], "mwWater": mw["water"],
                       "waste": {c: r7(3600 * s["F"] * x) for c, x in s["composition"].items() if x > 1e-6}, "wasteT": r5(s["T"])}
    return rows, product


# ---- neutralization ---------------------------------------------------------------------------------------

DOSES = {"strong": (1.0, 0.0, (0, 0.25, 0.5, 0.75, 0.9, 0.99, 0.999, 1, 1.001, 1.01, 1.1)),
         "mixed": (0.5, 0.5, (0, 0.25, 0.5, 0.6, 0.75, 0.9, 0.99, 1, 1.01, 1.1))}


def neutral(job):
    kind, hcl, acetic, dose = job
    with Copy("steady/flowsheets/neutralisation01_hcl_naoh_heat") as case:
        acid = {"HCl": hcl, "water": 1000}
        if acetic:
            acid = {"HCl": hcl, "aceticAcid": acetic, "water": 1000}
        state(case / "0/acidFeed", acid, 298.15)
        state(case / "0/base", {"NaOH": dose, "water": 1000} if dose else {"water": 1000}, 298.15)
        res = run(case)
        with open(case / "reports/streams/streamTable.csv") as f:
            row = next(r for r in csv.DictReader(f) if r["stream"] == "adjusted")
        return kind, {"dose": dose, "pH": r5(float(row["pH"])), "kW": quiet(res["kpis"]["mix01"]["Q_kW"])}, float(row["F_mass_kg_per_h"])


# ---- stripping ---------------------------------------------------------------------------------------------

STRIP = [(10, 6), (20, 2), (20, 6), (20, 20), (30, 6), (30, 20), (50, 6), (100, 6), (200, 6)]


def strip(job):
    gas, stages = job
    with Copy("steady/absorption/stripper01_NH3_water") as case:
        state(case / "0/strippingGas", {"N2": gas}, 330)
        path = case / "system/flowsheetDict"
        text = path.read_text()
        if text.count("stages 6;") != 1:
            sys.exit("stripper01: `stages 6;` left its flowsheetDict")
        path.write_text(text.replace("stages 6;", "stages %d;" % stages))
        res = run(case)
        k, s, mw = res["kpis"]["stripper"], res["streams"], res["componentMolarMass"]
        out, gasOut = s["strippedLiquid"], s["richGas"]
        return {"gas": gas, "stages": stages, "K": r7(k["K_NH3"]), "left": r5(3600 * out["F"] * out["composition"]["NH3"]), "tOut": r5(k["T_bottom"]), "tGas": r5(k["T_top"]),
                "yOut": r5(gasOut["composition"]["NH3"]), "gasKg": r5(gas * mw["N2"]), "mwNH3": mw["NH3"]}


# ---- the aniline water at its boiling point -------------------------------------------------------------------

STILL_PACKAGE = """recordType    thermophysicalPropertySystem;
schemaVersion 1;
components    ( aniline  water );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel { model UNIQUAC; binaryParameters { aniline-water { } } } standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
"""


def still(waste, t_gas):
    """K of aniline and of water in the waste water at 40 degC and at the bubble point, 1 atm; K of nearly pure water at `t_gas`."""
    tmp = Path(tempfile.mkdtemp(prefix="c206_"))
    try:
        case = tmp / "still"
        for d in ("0", "system", "constant"):
            (case / d).mkdir(parents=True)
        shutil.copytree(TUT / "plant/aniline01_gas_phase/constant/parameters", case / "constant/parameters")
        (case / "constant/thermoPhysPropDict").write_text(STILL_PACKAGE)
        (case / "still.cho").write_text("")
        (case / "system/controlDict").write_text('application choupoSolve;\ndescription "K of aniline in the waste water of the aniline plant";\nverbosity 2;\n')
        flows = {c: waste[c] for c in ("aniline", "water")}

        def flash(t, p, flows=flows):
            for s in ("feed", "liquid", "vapor"):
                state(case / "0" / s, flows, t)
            (case / "system/flowsheetDict").write_text("units\n(\n    { name still; type isothermalFlash; in feed; outputs ( liquid vapor ); operation { T %.8g K; P %.8g Pa; } }\n);\n" % (t, p))
            return run(case)["kpis"]["still"]

        #  The flash prints K where two phases exist, so each value is taken just inside the two-phase region: at the bubble point.
        def bubble(at, dry, wet):
            """Bisects between a state without vapor and one with vapor; the flash of the last state with vapor."""
            for _ in range(18):
                mid = (dry + wet) / 2
                dry, wet = (dry, mid) if at(mid)["V_over_F"] > 1e-9 else (mid, wet)
            return wet, at(wet)

        def at_pressure(t, name, flows):
            """K at 1 atm from the bubble pressure at `t`: with an ideal vapor K times P depends on the temperature alone."""
            p, k = bubble(lambda q: flash(t, q, flows), ATM, 1000.0)
            return r5(k["K_" + name] * p / ATM)

        t, hot = bubble(lambda q: flash(q, ATM), 365.0, 375.0)
        x = flows["aniline"] / sum(flows.values())
        return {"x": r7(x), "kCold": at_pressure(313.15, "aniline", flows), "tBoil": r5(t), "kBoil": r5(hot["K_aniline"]), "kWaterBoil": r5(hot["K_water"]),
                "tGas": t_gas, "kWaterGas": at_pressure(t_gas, "water", {"aniline": 0.1, "water": 100})}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- a solid, and its settling ------------------------------------------------------------------------------------

def calcite():
    with Copy("steady/flash/flash16_calcite_precipitation") as case:
        res = run(case)
        with open(case / "reports/streams/phases.csv") as f:
            n = {(r["phase"], r["component"]): float(r["n_kmol_per_h"]) for r in csv.DictReader(f) if r["stream"] == "liquid"}
        with open(case / "reports/balances/elementBalance.csv") as f:
            ca = next(r for r in csv.DictReader(f) if r["element"] == "Ca")
        mw = res["componentMolarMass"]
        return {"in": float(ca["in_kmol_atom_h"]), "dissolved": r7(n["aqueous", "CaCO3"]), "solid": r7(n["solid", "CaCO3"]), "waterKg": r7(n["aqueous", "water"] * mw["water"]),
                "mw": mw["CaCO3"], "mwCa": 40.078, "pH": r5(res["kpis"]["flash01"]["pH"]), "t": 313.15}


def thickener():
    with Copy("steady/solids/thickener01_settlingTest_talmageFitch") as case:
        k = run(case)["kpis"]["thickener"]
        return {a: r5(k[b]) for a, b in (("feed", "feedConcentration_kg_m3"), ("under", "underflowConcentration_kg_m3"), ("solids", "solidsMassFlow_kg_s"), ("liquid", "liquidMassFlow_kg_s"),
                                         ("overflow", "overflowLiquid_kg_s"), ("underLiquid", "underflowLiquid_kg_s"), ("area", "area_m2"), ("rhoL", "rho_liquid"), ("rhoS", "rho_solid"))}


# ---- the aerated basin -----------------------------------------------------------------------------------------------

DECK = {"muMax": 5.0, "KsBod5": 60.0, "decay": 0.08, "yieldVss": 0.6, "bod5PerUltimate": 0.67, "oxygenPerVss": 1.42, "t": 293.15}
KIN = {"muMax": DECK["muMax"], "Ks": DECK["KsBod5"] / DECK["bod5PerUltimate"], "decay": DECK["decay"],
       "Y": DECK["yieldVss"] * DECK["oxygenPerVss"] * DECK["bod5PerUltimate"]}      # g of oxygen demand per g of oxygen demand
FLOW, FEED = 100.0, 500.0                    # m3/h, mg COD/L
WATER = 998.2 / 18.015                       # kmol/m3 of water at 20 degC: turns the volume into moles, nothing else reads it
AGES = (0.2, 0.3, 0.4, 0.5, 1, 2, 5, 10, 20)
STRENGTHS = (250, 1000, 2000)
POOLS = ("substrateCOD", "biomassCOD", "oxygenUsed")


def basin(job):
    age, feed = job
    tmp = Path(tempfile.mkdtemp(prefix="c206_"))
    try:
        case, src = tmp / "basin", TUT / "ctrl/ctrl23_fedbatch_yeast_mazzoleni2015"
        for d in ("0/internalStates", "system", "constant/components"):
            (case / d).mkdir(parents=True)
        (case / "basin.cho").write_text("")
        record = (src / "constant/components/glucoseMass.dat").read_text()
        for c in POOLS:
            (case / ("constant/components/%s.dat" % c)).write_text(record.replace("glucoseMass", c))
        text = (src / "constant/thermoPhysPropDict").read_text()
        (case / "constant/thermoPhysPropDict").write_text(re.sub(r"(components\s+\( water ).*?\)", r"\1 %s )" % " ".join(POOLS), text))
        law = """%s
{
    stoichiometry ( %s );
    kinetics { type expression; source "C206"; basis reactorVolume; rateOf extent; parameters { %s } rate "%s"; }
}
"""
        nu = lambda q: " ".join("{ component %s; nu %.12g; }" % kv for kv in q.items())
        y = KIN["Y"]
        (case / "constant/reactions").write_text(
            law % ("growth", nu({"substrateCOD": -1, "biomassCOD": y, "oxygenUsed": 1 - y}), "q %.12g 1/h; Ks %.12g kmol/m3;" % (KIN["muMax"] / y / 24, KIN["Ks"] / 1000),
                   "q * c[substrateCOD] / (Ks + c[substrateCOD]) * c[biomassCOD]")
            + law % ("decay", nu({"biomassCOD": -1, "oxygenUsed": 1}), "kd %.12g 1/h;" % (KIN["decay"] / 24), "kd * c[biomassCOD]"))
        #  The constant-volume vessel keeps its LIQUID VOLUME and the pools carry none, so the feed brings the water of FLOW and the
        #  charge the water of `volume`: then volume over flow is `age`, and the concentration n/V of the feed is `feed`, both exactly.
        volume, solute = FLOW * 24 * age, FLOW * feed / 1000
        state(case / "0/feed", {"water": FLOW * WATER, "substrateCOD": solute}, DECK["t"])
        seed = volume * 0.02                        # the seed: 20 mg/L of organisms
        moles = volume * WATER + seed
        (case / "0/internalStates/basin").write_text(
            'recordType internalState;\nunit "basin";\nequipment dynamicCSTR;\nholdup\n{\n T %.6g;\n P %g;\n V %.12g;\n totalMoles %.12g;\n molarComposition { water %.15g; substrateCOD 0; biomassCOD %.15g; oxygenUsed 0; }\n}\n'
            % (DECK["t"], ATM, volume, moles, 1 - seed / moles, seed / moles))
        (case / "system/flowsheetDict").write_text(
            "units\n(\n    { name basin; type dynamicCSTR; in feed; outputs ( out ); operation { volumeMode constant; } reactions ( growth decay ); }\n);\n")
        end = max(60, 12 * age) * 86400
        (case / "system/controlDict").write_text('application choupoCtrl;\ndescription "an aerated basin without a settler";\nverbosity 2;\nstartTime 0;\nendTime %d;\ndeltaT 120;\nwriteInterval 86400;\n' % end)
        k = run(case, "choupoCtrl")["kpis"]["basin"]
        with open(case / "trajectory.csv") as f:
            last = list(csv.DictReader(f))[-2:]
        key = next(c for c in last[0] if c.endswith("n_biomassCOD"))
        s, x, o = (1000 * k["n_%s_final" % c] / volume for c in POOLS)       # mg/L
        settled = abs(float(last[1][key]) - float(last[0][key])) <= 1e-6 * volume * feed / 1000
        return {"age": age, "feed": feed, "volume": r7(volume), "S": r7(s), "X": r7(x) if x > 1e-6 else 0, "oxygen": quiet(o * FLOW / 1000), "sludge": r5(x * FLOW / 1000) if x > 1e-6 else 0,
                "days": end / 86400, "settled": settled}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- the table ------------------------------------------------------------------------------------------------------------

def build(names):
    rows, product = plants(names)
    if "aniline01_gas_phase" not in names:
        product = json.loads(OUT.read_text())["aniline"]
    with ThreadPoolExecutor(2) as pool:
        got = list(pool.map(neutral, [(k, h, a, d) for k, (h, a, doses) in DOSES.items() for d in doses]))
        strips = list(pool.map(strip, STRIP))
        basins = list(pool.map(basin, [(a, FEED) for a in AGES] + [(5, f) for f in STRENGTHS]))
    unsettled = [(b["age"], b["feed"]) for b in basins if not b["settled"]]
    if unsettled:
        sys.exit("basins still moving at the end of the run: %s" % unsettled)
    for b in basins:
        del b["settled"]
    return {
        "_comment": "RECORDED native runs by bin/curate/c206_effluent_rows.py; --check re-runs. Do not edit.",
        "streams": rows, "aniline": product,
        "neutral": {k: [r for kind, r, _ in got if kind == k] for k in DOSES}, "neutralKg": r5(next(m for kind, r, m in got if kind == "strong" and r["dose"] == 1)),
        "strip": strips, "still": still(product["waste"], next(r["tGas"] for r in strips if (r["gas"], r["stages"]) == (100, 6))), "calcite": calcite(), "thickener": thickener(),
        "deck": DECK, "kinetics": {k: r7(v) for k, v in KIN.items()}, "flow": FLOW, "basin": basins[:len(AGES)], "strength": basins[len(AGES):],
    }


def text_of(table):
    text = json.dumps(table, indent=1, ensure_ascii=False) + "\n"
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)


def main(argv):
    every = list(dict.fromkeys(p[0] for p in PLANTS))
    if "--keep-plants" in argv:
        have = json.loads(OUT.read_text())
        new = build([p for p in every if p == "hda"])
        OUT.write_text(text_of({**new, "streams": have["streams"], "aniline": have["aniline"]}))
        return 0
    if "--check" not in argv:
        OUT.write_text(text_of(build(every)))
        print("wrote", OUT.relative_to(ROOT))
        return 0
    have = json.loads(OUT.read_text()) if OUT.exists() else {"streams": []}
    if len(have["streams"]) != len(PLANTS):
        print("c206_effluent_rows: %s holds %d plant streams of %d" % (OUT.relative_to(ROOT), len(have["streams"]), len(PLANTS)))
        return 1
    new = build([p for p in every if all(q[4] for q in PLANTS if q[0] == p)])
    fresh = {(r["case"], r["stream"]): r for r in new["streams"]}
    bad = []
    for r in have["streams"]:
        if (r["case"], r["stream"]) not in fresh:
            pin = golden_flow(r["case"], r["stream"])
            if pin is None or abs(r["kmol"] / 3600 / pin - 1) > 1e-4:
                bad.append("%s/%s: %s kmol/h here, golden %s kmol/s" % (r["case"], r["stream"], r["kmol"], pin))
    new["streams"] = [fresh.get((r["case"], r["stream"]), r) for r in have["streams"]]
    if text_of(new) != OUT.read_text():
        bad.append("%s is stale; run bin/curate/c206_effluent_rows.py" % OUT.relative_to(ROOT))
    for b in bad:
        print("c206_effluent_rows:", b)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
