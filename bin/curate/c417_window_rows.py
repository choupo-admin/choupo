#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c417_window_rows -- writes gui/src/ui/methods/operatingWindowTable.json from native runs.

The chapter `operating-window` (BACKLOG C417, with C218) reads here every number that the
engine gives it.  Every run is a copy of a shipped case, written in a temporary folder:

  reactions   lnK and enthalpy of the eleven reactions of the six routes, ideal gas
              (`reactionGibbs`, from props/gibbs/reactionEnthalpy01_haber_kirchhoff)
  maps        ideal-gas equilibrium compositions (`gibbsMap`, from props/gibbs/
              landscape01_ammonia_synthesis): SO2 with two feeds
              and on the plane of the beds, NO to NO2, cumene with and
              without the second alkylation, ethylene oxide with and without combustion, air
  nh3, methanol   equilibrium with SRK and with the ideal gas (`gibbsReactor`, from
              steady/gibbs/gibbs10_ammonia_fugacity).  `LIQUID` names the methanol cells in
              which the engine refuses the run because a liquid forms; another set is an error
  beds        SO2 over adiabatic equilibrium beds, each fed by the one before; the fifth is
              the fourth with the SO3 made so far taken out of its feed
  gauze       steady/reactors/equil03_ammonia_oxidation_declared_pathways, its feed at 200 degC
              and four outlet temperatures; and the case as shipped
  pathways    steady/reactors/equil02_methanol_declared_pathways as shipped
  rate        the law of Dyson and Simon (`rateLawBench`, from props/kinetics/
              ammoniaRate01_dyson_simon): the locus of greatest rate at three pressures and
              the rate against temperature at 200 atm for two conversions
  loop        steady/reactors/ammonia03_quench_converter as shipped
  nox         batch/combustion/nox01_zeldovich_postflame at other temperatures: NO formed from
              none, NO decaying from 2 %, and the staircases of isothermal holds

THE SHARE OF NO KEPT is counted per atom of nitrogen, never by mole fraction: the radicals of
the hot gas recombine on cooling, the gas loses about 1 % of its moles, and the mole fraction
of NO rises without any NO being made.

A map cell that did not converge, a refused run outside the expected set and a refused cell
that starts to run all stop the recorder.  Until 2026-12-26 `converged 1` of
`gibbsMap` was not enough: with benzene, propylene, cumene and diisopropylbenzene at 500 K and
10 bar the operation reported it on a composition that missed equilibrium by a unit of ln K
(C1067, now a cell not converged).  So every ideal-gas cell written
here is held to the ln K of `reactionGibbs` at its temperature, within LN_TOL.

  python3 bin/curate/c417_window_rows.py            write the table
  python3 bin/curate/c417_window_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.  About 250 runs, three at a time.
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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TUT = ROOT / "tutorials"
OUT = ROOT / "gui/src/ui/methods/operatingWindowTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
K = 273.15
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

RX = TUT / "props/gibbs/reactionEnthalpy01_haber_kirchhoff"
MAP = TUT / "props/gibbs/landscape01_ammonia_synthesis"
GIBBS = TUT / "steady/gibbs/gibbs10_ammonia_fugacity"
RATE = TUT / "props/kinetics/ammoniaRate01_dyson_simon"
GAUZE = TUT / "steady/reactors/equil03_ammonia_oxidation_declared_pathways"
PATH = TUT / "steady/reactors/equil02_methanol_declared_pathways"
LOOP = TUT / "steady/reactors/ammonia03_quench_converter"
NOX = TUT / "batch/combustion/nox01_zeldovich_postflame"

# stoichiometry as the engine reads it: { component: nu }
REACTIONS = {
    "ammonia": {"N2": -1, "H2": -3, "NH3": 2},
    "so3": {"SO2": -1, "O2": -0.5, "SO3": 1},
    "ammoniaToNO": {"NH3": -4, "O2": -5, "NO": 4, "water": 6},
    "ammoniaToN2": {"NH3": -4, "O2": -3, "N2": 2, "water": 6},
    "no2": {"NO": -2, "O2": -1, "NO2": 2},
    "airNO": {"N2": -1, "O2": -1, "NO": 2},
    "methanol": {"CO": -1, "H2": -2, "methanol": 1},
    "ethyleneOxide": {"ethylene": -1, "O2": -0.5, "ethyleneOxide": 1},
    "ethyleneBurnt": {"ethylene": -1, "O2": -3, "CO2": 2, "water": 2},
    "cumene": {"benzene": -1, "propylene": -1, "cumene": 1},
    "dipropylated": {"cumene": -1, "propylene": -1, "pDiisopropylbenzene": 1},
}
T_LNK = (298.15, 400, 500, 600, 700, 800, 900, 1000, 1100)

SULFUR = ("S O N", {"SO2": "1 2 0", "O2": "0 2 0", "SO3": "1 3 0", "N2": "0 0 2"})
NOX2 = ("N O X", {"NO": "1 1 0", "O2": "0 2 0", "NO2": "1 2 0", "N2": "0 0 1"})      # N2 inert: X is its atom
AIR = ("N O", {"N2": "2 0", "O2": "0 2", "NO": "1 1"})
CUMENE = ("C H", {"benzene": "6 6", "propylene": "3 6", "cumene": "9 12"})
CUMENE2 = ("C H", dict(CUMENE[1], pDiisopropylbenzene="12 18"))
EO_ONLY = ("C O", {"ethylene": "2 0", "O2": "0 2", "ethyleneOxide": "2 1"})           # H follows C in both
EO_ALL = ("C H O", {"ethylene": "2 4 0", "O2": "0 0 2", "ethyleneOxide": "2 4 1", "CO2": "1 0 2", "water": "0 2 1"})
METHANOL = ("C H", {"CO": "1 0", "H2": "0 2", "methanol": "1 4"})                    # O follows C in all three

BED = "{ from 1.2e5; to 1.2e5; n 1; }"
ONE, TEN, TWO = "{ from 1.0e5; to 1.0e5; n 1; }", "{ from 1.0e6; to 1.0e6; n 1; }", "{ from 1.0e5; to 1.0e6; n 2; log true; }"
MAPS = {      # name: (species, feed, (from, to, n) in K, pressures)
    "so2": (SULFUR, {"SO2": 10, "O2": 11, "N2": 79}, (600, 1000, 5), TWO),
    "so2bed": (SULFUR, {"SO2": 10, "O2": 11, "N2": 79}, (640, 980, 35), BED),
    "so2source": (SULFUR, {"SO2": 9, "O2": 12, "N2": 79}, (693.15, 713.15, 3), TWO),
    "no2": (NOX2, {"NO": 10, "O2": 6, "N2": 84}, (350, 1000, 27), TWO),                     # below 325 K at 10 bar NO2 condenses out of the gas
    "cumene": (CUMENE, {"benzene": 1, "propylene": 1}, (425, 800, 16), ONE),                # below 425 K at 1 bar, and below 550 K at 10 bar,
    "cumene10": (CUMENE, {"benzene": 1, "propylene": 1}, (550, 800, 11), TEN),              # a liquid forms (C1067); the two are one table
    "eoOnly": (EO_ONLY, {"ethylene": 1, "O2": 0.5}, (400, 700, 4), TWO),
    "eoAll": (EO_ALL, {"ethylene": 1, "O2": 0.5}, (400, 700, 4), TWO),
    "air": (AIR, {"N2": 79, "O2": 21}, (1000, 3000, 21), TWO),
    "ammonia": ("N H", None, None, None),                                             # the case as shipped, its anchor at 25 degC
}
for b in (1, 2, 4, 6, 8):
    MAPS["dialkyl%d" % b] = (CUMENE2, {"benzene": b, "propylene": 1}, (500, 500, 1), ONE)

HELD = {"so2": ["so3"], "so2source": ["so3"], "so2bed": ["so3"], "so2after": ["so3"], "no2": ["no2"], "cumene": ["cumene"], "eoOnly": ["ethyleneOxide"], "eoAll": ["ethyleneBurnt"], "air": ["airNO"],
        **{"dialkyl%d" % b: ["cumene", "dipropylated"] for b in (1, 2, 4, 6, 8)}}
LN_TOL = 0.01

T_NH3, P_NH3 = [350 + 25 * i for i in range(9)], (1, 10, 100, 150, 200, 300)
T_MEOH, P_MEOH = [225 + 12.5 * i for i in range(7)], (50, 80, 100)
LIQUID = {(225.0, 80), (225.0, 100), (237.5, 100)}
BED_IN = (420, 440, 440, 420)                 # degC, chosen for the chapter
CONV = (0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40)
DWELL = (1e-4, 1e-3, 1e-2, 1e-1, 1.0)         # s per step of 100 K
STEPS = list(range(2400, 1200, -100))
HOT, NO_START = 2500, 0.02


def r6(v):
    return float("%.6g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return str(c)
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def result(text):
    return json.loads(text[text.index(BEGIN) + len(BEGIN):text.index(END)])


def swap(text, pattern, new, where, count=1, flags=0):
    """One pattern, the number of places expected, or stop: a case that moved must not be half edited."""
    out, n = re.subn(pattern, lambda _: new, text, flags=flags)
    if n != count:
        sys.exit("%s: `%s` found %d times, expected %d" % (where, pattern, n, count))
    return out


class Copy:
    """A shipped case in a temporary folder, without its recorded output."""
    def __init__(self, src):
        self.src = src

    def __enter__(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="c417_"))
        self.case = self.tmp / "case"
        old = {"reports", "converged", "expected", "expected.props", "postProcessing", "latest", "propertyManifest", "trajectory.csv", "solution.log", "map.csv"}
        shutil.copytree(self.src, self.case, ignore=lambda _, names: [n for n in names if n in old or (n != "0" and re.fullmatch(r"[\d.]+", n))])
        return self

    def __exit__(self, *_):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def text(self, name):
        return (self.case / name).read_text()

    def write(self, name, text):
        (self.case / name).write_text(text)

    def run(self, name):
        return subprocess.run([binary(name), "."], cwd=self.case, env=ENV, capture_output=True, text=True)

    def solved(self, name, what):
        p = self.run(name)
        if p.returncode != 0:
            sys.exit("%s stopped (rc %d): %s" % (what, p.returncode, (p.stdout + p.stderr)[-600:]))
        return result(p.stdout)


def components(c, names):
    c.write("constant/thermoPhysPropDict", swap(c.text("constant/thermoPhysPropDict"), r"\ncomponents\s*\(.*?\);", "\ncomponents ( %s );" % " ".join(names), str(c.src), flags=re.S))


# ---- ln K and enthalpy -------------------------------------------------------------------------------------

def ln_k(temps):
    """{ reaction: { T: (lnK, dH kJ/mol) } } from one run of reactionGibbs, ideal gas."""
    names = sorted({s for r in REACTIONS.values() for s in r})
    with Copy(RX) as c:
        components(c, names)
        c.write("constant/reactions", "\n".join("%s\n{\n    stoichiometry\n    (\n%s\n    );\n}" % (r, "\n".join("        { component %s; nu %g; }" % q for q in nu.items())) for r, nu in REACTIONS.items()))
        c.write("system/propsDict", "operations\n(\n    { name rx; type reactionGibbs; reactions ( %s ); phases { %s } temperatures ( %s ); output { file rx.csv; } }\n);\n"
                % (" ".join(REACTIONS), " ".join("%s idealGas;" % n for n in names), " ".join("%g" % t for t in temps)))
        c.solved("choupoProps", "reactionGibbs")
        with open(c.case / "rx.csv") as f:
            rows = list(csv.DictReader(f))
    out = {r: {} for r in REACTIONS}
    for q in rows:
        out[q["reaction"]][r6(float(q["T_K"]))] = (float(q["lnK"]), float(q["dH_kJ_mol"]))
    if any(len(v) != len(temps) for v in out.values()):
        sys.exit("reactionGibbs did not answer every temperature of every reaction")
    return out


def reactions(lnk):
    return {"T": list(T_LNK), "rows": [{"id": r, "nu": REACTIONS[r], "dH298": r6(lnk[r][298.15][1]), "lnK": [r6(lnk[r][t][0]) for t in T_LNK]} for r in REACTIONS]}


def hold_to_ln_k(lnk, reaction, t, bar, x, what):
    """A second route for an ideal-gas composition: ln of its mass-action quotient (reference 1 bar) against ln K."""
    nu = REACTIONS[reaction]
    q = sum(n * math.log(x[s]) for s, n in nu.items()) + sum(nu.values()) * math.log(bar)
    if abs(q - lnk[reaction][r6(t)][0]) > LN_TOL:
        sys.exit("%s at %g K, %g bar: ln of the quotient of `%s` is %.4f, ln K is %.4f" % (what, t, bar, reaction, q, lnk[reaction][r6(t)][0]))


# ---- ideal-gas maps -------------------------------------------------------------------------------------------

def gas_map(name):
    species, feed, grid, pressures = MAPS[name]
    with Copy(MAP) as c:
        if feed is not None:
            elements, atoms = species
            components(c, atoms)
            c.write("system/propsDict", "operations\n(\n    {\n        name map; type gibbsMap; elements ( %s );\n        species ( %s );\n        feed { %s }\n        Tgrid { from %g; to %g; n %d; }\n        Pgrid %s\n"
                    "        temperatureApproach 0;\n        metric { type moleFraction; species %s; }\n        output { file map.csv; }\n    }\n);\n"
                    % (elements, " ".join("{ name %s; atoms ( %s ); }" % q for q in atoms.items()), " ".join("%s %g;" % q for q in feed.items()), *grid, pressures, list(atoms)[1]))
        res = c.solved("choupoProps", "gibbsMap " + name)
        with open(c.case / "map.csv") as f:
            rows = list(csv.DictReader(f))
    bad = [q for q in rows if q["converged"] != "1"]
    if bad:
        sys.exit("gibbsMap %s: %d cells did not converge, the first at T = %s K, P = %s Pa" % (name, len(bad), bad[0]["T_K"], bad[0]["P_Pa"]))
    if res["operationResults"][0]["diagnostics"].get("n_mixed_liquid"):
        sys.exit("gibbsMap %s: a liquid forms in some cells, and the chapter calls these maps a gas; start its grid above them" % name)
    if feed is None:
        d = res["operationResults"][0]["diagnostics"]
        return name, {"anchor": d}
    return name, [dict(T=r6(float(q["T_K"])), bar=r6(float(q["P_Pa"]) / 1e5), **{k[2:]: r6(float(v)) for k, v in q.items() if k.startswith("x_")}) for q in rows]


# ---- the Gibbs reactor ------------------------------------------------------------------------------------------

def gibbs(species, feed, t, bar, model, adiabatic=False):
    """Outlet flows (kmol/h) and temperature (K) of one bed at equilibrium, or None with the engine's words when it refuses."""
    elements, atoms = species
    with Copy(GIBBS) as c:
        components(c, atoms)
        c.write("constant/thermoPhysPropDict", swap(c.text("constant/thermoPhysPropDict"), r"fugacityModel \w+;", "fugacityModel %s;" % model, "gibbs10"))
        s = swap(c.text("system/flowsheetDict"), r"T 700\.0 K; P 200\.0 bar;", "T %.6f K; P %.6f bar;%s" % (t, bar, " mode adiabatic;" if adiabatic else ""), "gibbs10")
        s = swap(s, r"elements \([^)]*\);", "elements ( %s );" % elements, "gibbs10")
        s = swap(s, r"species \(.*\);(?=\n)", "species ( %s );" % " ".join("{ name %s; atoms ( %s ); }" % q for q in atoms.items()), "gibbs10")
        c.write("system/flowsheetDict", s)
        flows = "componentMolarFlows\n{\n%s\n}" % "\n".join("    %s    %.10g kmol/h;" % (n, v) for n, v in feed.items() if v > 0)
        for name in ("0/feed", "0/products"):
            s = swap(c.text(name), r"(?<=\n)componentMolarFlows\s*\{.*?\}", flows, name, flags=re.S)
            s = swap(s, r"\nT\s+[\d.]+ K;", "\nT %.6f K;" % t, name)
            c.write(name, swap(s, r"\nP\s+[\d.e+]+ Pa;", "\nP %.9g Pa;" % (bar * 1e5), name))
        p = c.run("choupoSolve")
        if p.returncode != 0:
            return None, p.stdout + p.stderr
        res = result(p.stdout)
    if res["kpis"]["ammonia"]["converged"] != 1:
        sys.exit("gibbsReactor at %g K, %g bar (%s) reports converged %s" % (t, bar, model, res["kpis"]["ammonia"]["converged"]))
    out = res["streams"]["products"]
    flow = out["F"] * 3600
    return {n: flow * x for n, x in out["composition"].items()}, out["T"]


def nh3_cell(job):
    t, bar, model = job
    n, words = gibbs(("N H", {"N2": "2 0", "H2": "0 2", "NH3": "1 3"}), {"N2": 0.25, "H2": 0.75}, t + K, bar, model)
    if n is None:
        sys.exit("ammonia at %g degC, %g bar (%s) was refused: %s" % (t, bar, model, words[-300:]))
    return job, r6(n["NH3"] / sum(n.values()))


def methanol_cell(job):
    t, bar, model = job
    n, words = gibbs(METHANOL, {"CO": 0.25, "H2": 0.5}, t + K, bar, model)
    if n is None:
        if "LIQUID formed" not in words and "liquid" not in words.lower():
            sys.exit("methanol at %g degC, %g bar (%s) stopped for another reason: %s" % (t, bar, model, words[-300:]))
        return job, None
    return job, r6(1 - n["CO"] / 0.25)


def family(cells, temps, pressures):
    return [{"bar": p, "t": t, "real": cells[(t, p, "SRK")], "ideal": cells[(t, p, "idealGas")]} for p in pressures for t in temps]


def beds():
    feed, rows, made = {"SO2": 10.0, "O2": 11.0, "SO3": 0.0, "N2": 79.0}, [], []
    n = dict(feed)
    for i, t in enumerate(BED_IN):
        made.append(dict(n))
        n, t_out = gibbs(SULFUR, n, t + K, 1.2, "idealGas", True)
        rows.append({"bed": str(i + 1), "tIn": t, "tOut": r6(t_out - K), "X": r6(1 - n["SO2"] / feed["SO2"])})
    last = dict(made[3], SO3=0.0)
    n, t_out = gibbs(SULFUR, last, BED_IN[3] + K, 1.2, "idealGas", True)
    rows.append({"bed": "4 after absorption", "tIn": BED_IN[3], "tOut": r6(t_out - K), "X": r6(1 - n["SO2"] / feed["SO2"])})
    single = []
    for t in (400, 420, 450, 500):
        n, t_out = gibbs(SULFUR, feed, t + K, 1.2, "idealGas", True)
        single.append({"tIn": t, "tOut": r6(t_out - K), "X": r6(1 - n["SO2"] / feed["SO2"])})
    return {"bar": 1.2, "feed": feed, "series": rows, "single": single}, last


# ---- the shipped flowsheets -----------------------------------------------------------------------------------------

def gauze():
    with Copy(GAUZE) as c:
        base = c.solved("choupoSolve", "equil03")
    k, feed = base["kpis"], base["streams"]["feedDeclared"]
    nh3 = lambda name: base["streams"][name]["F"] * 3600 * base["streams"][name]["composition"]["NH3"]
    no = lambda name: base["streams"][name]["F"] * 3600 * base["streams"][name]["composition"]["NO"]
    rows = []
    for t in (1050, 1100, 1150, 1200):
        with Copy(GAUZE) as c:
            c.write("0/feed", swap(c.text("0/feed"), r"\nT\s+[\d.]+ K;", "\nT 473.15 K;", "equil03 feed"))
            s = c.text("system/flowsheetDict")
            c.write("system/flowsheetDict", swap(s, r"\bT\s+1100 K;", "T %g K;" % t, "equil03", s.count("1100 K;")))
            res = c.solved("choupoSolve", "equil03 at %g K" % t)
        rows.append({"T": t, "Q": r6(res["kpis"]["declared"]["Q_kW"])})
    return {"T": 1100, "bar": r6(feed["P"] / 1e5), "tFeed": 200, "nh3Declared": r6(nh3("feedDeclared")), "noDeclared": r6(no("outDeclared")), "nh3All": r6(nh3("feedGibbs")), "noAll": r6(no("outGibbs")),
            "yNH3": r6(feed["composition"]["NH3"]), "duty": rows, "Qshipped": r6(k["declared"]["Q_kW"])}


def pathways():
    with Copy(PATH) as c:
        res = c.solved("choupoSolve", "equil02")
    s = res["streams"]
    return {"T": r6(s["outDeclared"]["T"]), "bar": r6(s["outDeclared"]["P"] / 1e5), "declared": r6(res["kpis"]["declared"]["conversion_methanolSynthesis"]),
            "all": r6(res["kpis"]["complete"]["conversion_methanolSynthesis"])}


def loop():
    with Copy(LOOP) as c:
        s = c.solved("choupoSolve", "ammonia03")["streams"]
    F = lambda n: s[n]["F"] * 3600
    y = lambda n: s[n]["composition"].get("NH3", 0)
    beds_ = [("preheatedFeed", "bed1Out"), ("bed2Feed", "bed2Out"), ("bed3Feed", "hotEffluent")]
    return {"bar": r6(s["bed1Out"]["P"] / 1e5), "makeup": r6(F("makeup")), "recycle": r6(F("recycle")), "lastBedFeed": r6(F("bed3Feed")),
            "beds": [{"tIn": r6(s[a]["T"] - K), "tOut": r6(s[b]["T"] - K), "yIn": r6(y(a)), "yOut": r6(y(b))} for a, b in beds_]}


# ---- the rate of ammonia synthesis -------------------------------------------------------------------------------------

def rate_run(atm):
    base = {"N2": 0.21825, "H2": 0.65475, "NH3": 0.0, "inert": 0.127}            # the reference mixture of the paper's Eq 39
    points = []
    if atm == 200:
        for x in (0.15, 0.30):
            made, total = 2 * x * base["N2"], 1 - 2 * x * base["N2"]
            mix = "N2 %.8f; H2 %.8f; NH3 %.8f; inert %.8f;" % (base["N2"] * (1 - x) / total, base["H2"] * (1 - x) / total, made / total, base["inert"] / total)
            points += ["{ label X%02dT%d; T %d K; P 200 atm; composition { %s } }" % (round(100 * x), t, t, mix) for t in range(600, 910, 10)]
    else:
        points = ["{ label only; T 700 K; P %d atm; composition { N2 0.2; H2 0.6; NH3 0.07; inert 0.13; } }" % atm]
    with Copy(RATE) as c:
        s = c.text("system/propsDict")
        s = swap(s, r"pressure\s+300 atm;", "pressure %d atm;" % atm, "ammoniaRate01")
        s = swap(s, r"conversions\s+\([^)]*\);", "conversions ( %s );" % " ".join("%.2f" % x for x in CONV), "ammoniaRate01")
        s = swap(s, r"temperature\s+\{ from [^}]*\}", "temperature { from 550 K; to 950 K; n 401; }", "ammoniaRate01")
        head, tail = re.split(r"\n        points\b", s, maxsplit=1)
        tail = tail[tail.index(");\n    }\n);"):]
        c.write("system/propsDict", head + "\n        points\n        (\n" + "\n".join(points) + "\n        " + tail)
        d = c.solved("choupoProps", "rateLawBench at %d atm" % atm)["operationResults"][0]["diagnostics"]
    locus = [{"X": x, "T": d["locus%d_T_maxRate_K" % (i + 1)], "r": r6(d["locus%d_V3_max" % (i + 1)])} for i, x in enumerate(CONV)]
    if any(q["T"] in (550, 950) for q in locus):
        sys.exit("a greatest rate at %d atm lies on the edge of the temperature window" % atm)
    hill = {}
    for k, v in d.items():
        m = re.fullmatch(r"X(\d\d)T(\d+)_V3", k)
        if m:
            hill.setdefault(m.group(1), []).append({"T": int(m.group(2)), "r": r6(v)})
    return {"atm": atm, "locus": locus}, {k: sorted(v, key=lambda q: q["T"]) for k, v in hill.items()}


# ---- NO in burnt gas --------------------------------------------------------------------------------------------------------

def burnt(t, end, comp=None, no=0.0, dt=300, writes=100):
    """Trajectory of one isothermal hold at 1 atm: [(time s, mole fractions, moles)], from `comp` or from the shipped gas with `no` of it as NO."""
    with Copy(NOX) as c:
        s = c.text("0/internalStates/postflame")
        s = swap(s, r"T\s+2125\.0 K;", "T            %.10g K;" % t, "nox01")
        s = swap(s, r"totalMoles\s+[\d.e-]+;", "totalMoles   %.8e;" % (101325 * 0.001 / (8.314462 * t) / 1000), "nox01")
        if comp:
            s = swap(s, r"molarComposition\s*\{.*?\}", "molarComposition\n    {\n%s\n    }" % "\n".join("        %s  %.10e;" % q for q in comp.items()), "nox01", flags=re.S)
        elif no:
            for name, new in (("NO", no), ("O2", 0.056418 - no / 2), ("N2", 0.656101 - no / 2)):
                s = swap(s, r"(?<=\s)%s\s+[\d.]+;" % name, "%s  %.8f;" % (name, new), "nox01")
        c.write("0/internalStates/postflame", s)
        s = c.text("system/controlDict")
        for key, v in (("endTime", end), ("deltaT", end / dt), ("writeInterval", end / writes)):
            s = swap(s, r"\n%s\s+[\d.e-]+;" % key, "\n%s %.10g;" % (key, v), "nox01")
        c.write("system/controlDict", s)
        c.solved("choupoBatch", "nox01 at %g K" % t)
        with open(c.case / "trajectory.csv") as f:
            rows = list(csv.DictReader(f))
    out = []
    for q in rows:
        n = {k.split(".n_")[1]: max(float(v), 0.0) for k, v in q.items() if k.startswith("postflame.n_")}
        total = sum(n.values())
        out.append((float(q["t"]), {k: v / total for k, v in n.items()}, total))
    return out


def per_nitrogen(x):
    """Moles of NO per atom of nitrogen."""
    return x["NO"] / (2 * x["N2"] + x["NO"] + x["N"] + 2 * x["N2O"] + x["NH"])


FORM = {2500: 0.09, 2300: 1.0, 2125: 6.0, 1900: 150.0, 1700: 3600.0}
DECAY = {2500: 0.3, 2300: 3.0, 2125: 30.0, 1900: 600.0, 1700: 15000.0, 1500: 100000.0}


def formation(t):
    p = burnt(t, FORM[t])
    end = p[-1][1]["NO"]
    if end / p[len(p) * 3 // 4][1]["NO"] > 1.002:
        sys.exit("NO at %g K still rises at the end of the run" % t)
    i = next(i for i, q in enumerate(p) if q[1]["NO"] >= end / 2)
    (t0, a, _), (t1, b, _) = p[i - 1], p[i]
    return {"T": t, "end": r6(1e6 * end), "half": float("%.3g" % (t0 + (t1 - t0) * (end / 2 - a["NO"]) / (b["NO"] - a["NO"])))}


def decay(t):
    """The curve against log time, from six runs of increasing length."""
    top, pts = DECAY[t], {}
    for i in range(6):
        for q in burnt(t, top / 10 ** i, no=NO_START, dt=200, writes=10)[1:]:
            pts.setdefault(float("%.3g" % q[0]), r6(1e6 * q[1]["NO"]))
    return {"T": t, "points": [{"t": k, "ppm": pts[k]} for k in sorted(pts)]}


def staircase(job):
    dwell, hot = job
    x, moles, rows = dict(hot), 1.0, []
    for t in STEPS:
        p = burnt(t, dwell, comp=x, dt=50, writes=5)
        x = p[-1][1]
        rows.append({"T": t, "ppm": r6(1e6 * x["NO"]), "kept": r6(per_nitrogen(x) / per_nitrogen(hot))})
    # the gas's moles per atom of nitrogen, against the hot gas: what the recombination of radicals took away
    nitrogen = lambda q: q["NO"] / per_nitrogen(q)
    return {"dwell": dwell, "steps": rows, "moles": r6(nitrogen(hot) / nitrogen(x))}


# ---- the table ------------------------------------------------------------------------------------------------------------------

def build():
    so2, last = beds()
    MAPS["so2after"] = (SULFUR, {k: v for k, v in last.items() if v > 0}, (640, 980, 35), BED)         # bed 4 once its SO3 is gone
    with ThreadPoolExecutor(3) as pool:
        maps = dict(pool.map(gas_map, MAPS))
        nh3 = dict(pool.map(nh3_cell, [(t, p, m) for t in T_NH3 for p in P_NH3 for m in ("SRK", "idealGas")]))
        meoh = dict(pool.map(methanol_cell, [(t, p, m) for t in T_MEOH for p in P_MEOH for m in ("SRK", "idealGas")]))
        rates = list(pool.map(rate_run, (150, 200, 300)))
        hot = burnt(HOT, 0.5, dt=50, writes=5)[-1][1]
        form = list(pool.map(formation, FORM))
        dec = list(pool.map(decay, DECAY))
        stairs = list(pool.map(staircase, [(d, hot) for d in DWELL]))
    refused = {(t, p) for (t, p, m), v in meoh.items() if v is None and m == "SRK"}
    if refused != LIQUID or any(v is None for (_, _, m), v in meoh.items() if m == "idealGas"):
        sys.exit("the methanol cells in which a liquid forms changed: %s, expected %s; figure and text name them" % (sorted(refused), sorted(LIQUID)))
    maps["cumene"] = sorted(maps["cumene"] + maps.pop("cumene10"), key=lambda q: (q["T"], q["bar"]))
    anchor = maps.pop("ammonia")["anchor"]["metric_T25C_P1atm"]
    lnk = ln_k(sorted({*T_LNK, *(q["T"] for m in maps.values() for q in m), *(r6(t + K) for t in T_NH3)}))
    for name, cells in maps.items():
        for q in cells:
            for r in HELD[name]:
                hold_to_ln_k(lnk, r, q["T"], q["bar"], q, "gibbsMap " + name)
    for (t, bar, model), y in nh3.items():
        if model == "idealGas":
            hold_to_ln_k(lnk, "ammonia", r6(t + K), bar, {"NH3": y, "N2": (1 - y) / 4, "H2": 0.75 * (1 - y)}, "gibbsReactor")
    return {
        "_comment": "RECORDED native runs by bin/curate/c417_window_rows.py; --check re-runs. Do not edit.",
        "reactions": reactions(lnk), "ammoniaCold": r6(anchor), "maps": maps,
        "nh3": family(nh3, T_NH3, P_NH3), "methanol": family(meoh, T_MEOH, P_MEOH),
        "beds": so2, "gauze": gauze(), "pathways": pathways(), "loop": loop(),
        "rate": {"locus": [r[0] for r in rates], "hill": rates[1][1]},
        "nox": {"hotT": HOT, "hotPpm": r6(1e6 * hot["NO"]), "formation": form, "decay": dec, "stairs": stairs},
    }


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    text = re.sub(r"\[\s+([^{}\[\]]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c417_window_rows: %s is stale; run bin/curate/c417_window_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
