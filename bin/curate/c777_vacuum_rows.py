#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c777_vacuum_rows -- writes gui/src/ui/methods/vacuumSystemTable.json from native runs.

The chapter `vacuum-system` (BACKLOG C777) reads here every number that the engine
gives it.  Every run is a temporary case on the property package of
vacuum01_column_head_two_stage; no shipped case changes.  ONE LOAD everywhere: what the
vent condenser of that case sends to the ejectors, taken from a run of it.

  case       vacuum01 as shipped: streams, duties, stages, the run's own utility table
  shipped    ejector02, ejector03 and vacuum02 as shipped: motive steam and load
  vent       vacuum01 with six outlet temperatures of the vent condenser
  trains     the load to 1 atm by five arrangements of stages and condensers, each with an
             aftercondenser
  split      two stages at ten pressures between them, with and without a condenser, and
             one row with the condenser at 318 K
  deep       dry air from 20 mbar, two stages and seven splits of three stages
  offDesign  the two motive flows of the case FROZEN, another leak or a warmer vent
             condenser: the column pressure at which the last stage still gives 1 atm, by
             bisection on the logarithm of the pressure (an engine run each), and the
             temperature at which water boils there
  steam      the train of the case, and one stage, with steam at three pressures
  oneStage   the steam of one stage against its discharge pressure
  pump       `compressor` runs on the load: reversible, 0.70 in one section and in two
  props      vapor pressure of water at four temperatures on the package of the case,
             density of liquid water (IAPWS-95), vapor pressure of p-xylene
  hand       page arithmetic from named constants: the choked hole, the pressure-rise
             test, the reversible isothermal work, the liquid ring pump
  cost       energy cost of each machine, from the prices READ in
             data/standards/utilities, at 8000 h/year; the ejector sets with their inter-
             and aftercondensers, none with the vent condenser that stands before them all

DECLARED, never results: the air (that of vacuum01), 0.95 / 0.85 / 0.75 in every ejector
stage, 0.70 for the dry pump, 0.40 (isothermal) for the liquid ring pump, 30 m3 for the
column of the pressure-rise test, 8000 h/year.  No ejector or pump was measured, and no
capital cost is included anywhere.  A designSpec that does not converge ends the recorder.

  python3 bin/curate/c777_vacuum_rows.py            write the table (about five minutes)
  python3 bin/curate/c777_vacuum_rows.py --check    run one row of each family again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.  At most three runs at a time.
"""
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c206_effluent_rows import BEGIN, END, ENV, ROOT, TUT, binary, r7  # noqa: E402

OUT = ROOT / "gui/src/ui/methods/vacuumSystemTable.json"
HYD = TUT / "steady/hydraulics"
CASE = HYD / "vacuum01_column_head_two_stage"
DEEP = HYD / "vacuum02_deep_vacuum_three_stage"
R, ATM = 8.314462618, 101325.0
AIR = {"N2": 0.275, "O2": 0.073}               # kmol/h, DECLARED: the leak
P_COL, T_VENT, T_COND, P_MID = 1e4, 303, 313, 37000
MOTIVE = (453.15, 8e5)
ETA_DRY, ETA_RING, VOLUME, HOURS = 0.70, 0.40, 30.0, 8000
BAND = 2e-5                                    # relative; the designSpec stops within 5 Pa of its target
EFFICIENCIES = "eta_nozzle 0.95; eta_mixing 0.85; eta_diffuser 0.75;"


# ---- one run ----------------------------------------------------------------------------------------

def solve(case, program="choupoSolve", label=""):
    p = subprocess.run([str(binary(program)), str(case)], env=ENV, capture_output=True, text=True, errors="replace")
    if p.returncode != 0 or BEGIN not in p.stdout:
        raise SystemExit("c777_vacuum_rows: %s failed (exit %d) on %s\n%s" % (program, p.returncode, label or case, (p.stdout + p.stderr)[-900:]))
    res = json.loads(p.stdout[p.stdout.rindex(BEGIN) + len(BEGIN):p.stdout.rindex(END)], strict=False)
    if program == "choupoSolve" and not res["converged"]:
        raise SystemExit("c777_vacuum_rows: %s did not converge" % (label or case))
    return res


def shipped(case):
    with tempfile.TemporaryDirectory(prefix="c777v-") as tmp:
        d = Path(tmp) / case.name
        shutil.copytree(case, d, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        return solve(d)


def stream(flows=None, t=350.0, p=P_COL):
    body = "".join("    %s %.12g kmol/h;\n" % (c, (flows or {}).get(c, 0)) for c in ("O2", "N2", "CO2", "water"))
    return "componentMolarFlows\n{\n%s}\nT %.12g K;\nP %.12g Pa;\n" % (body, t, p)


def ejector(name, motive, suction, out):
    return "    { name %s; type ejector; inputs ( %s %s ); outputs ( %s ); operation { %s } }\n" % (name, motive, suction, out, EFFICIENCIES)


def condenser(name, i, o, t):
    return "    { name %s; type condenser; in %s; outputs ( %s ); operation { outletT %.8g K; } }\n" % (name, i, o, t)


def drum(name, i, liquid, vapor):
    return "    { name %s; type isothermalFlash; in %s; outputs ( %s %s ); operation { } }\n" % (name, i, liquid, vapor)


def compressor(name, i, o, eta, p):
    return "    { name %s; type compressor; in %s; outputs ( %s ); operation { eta %g; P_out %.12g Pa; } }\n" % (name, i, o, eta, p)


def flowsheet(units, streams, spec=(), label=""):
    """A temporary case on the package of vacuum01.  `spec`: (motive stream, start in kmol/h, stage, target Pa)."""
    with tempfile.TemporaryDirectory(prefix="c777v-") as tmp:
        d = Path(tmp) / "run"
        for sub in ("0", "system", "constant"):
            (d / sub).mkdir(parents=True)
        (d / "run.cho").write_text("")
        shutil.copy(CASE / "constant/thermoPhysPropDict", d / "constant")
        (d / "system/controlDict").write_text(re.sub(r"verbosity\s+3;", "verbosity 1;", (CASE / "system/controlDict").read_text()))
        (d / "system/flowsheetDict").write_text("units\n(\n%s);\n" % units)
        for name, text in streams.items():
            (d / "0" / name).write_text(text)
        if spec:
            (d / "system/outerDict").write_text(
                "type designSpec;\nmanipulate\n(\n"
                + "".join("    { variable streams.%s.F; initial %.8g kmol/h; min 0.02 kmol/h; max 400 kmol/h; }\n" % (m, s) for m, s, _, _ in spec)
                + ");\ntargets\n(\n" + "".join("    { path %s.P_out; value %.10g Pa; tol 0.5 Pa; }\n" % (u, p) for _, _, u, p in spec)
                + ");\noptions { maxIter 60; tolF 1.0; fdStep 1.0e-4; }\n")
        return solve(d, label=label)


# ---- what is read out of a run --------------------------------------------------------------------------

def kg(s):
    return 3600 * s["F_mass"]


def m3h(s):
    """m3/h of an ideal gas (page arithmetic on the run's flow, temperature and pressure)."""
    return 3600 * s["F"] * 1000 * R * s["T"] / s["P"]


def utilities(res):
    return {u["unit"]: {"utility": u["utility"], "kgs": r7(u["kg_s"]), "eurh": r7(u["eur_h"])} for u in res["utilityAllocation"] if u["allocated"]}


def stage(res, name):
    k = res["kpis"][name]
    return {"steam": r7(3600 * k["m_motive"]), "load": r7(3600 * k["m_suction"]), "omega": r7(k["omega"]), "ratio": r7(k["compressionRatio"]), "pOut": r7(k["P_out"]),
            "pZero": r7(k["P_out_zeroLoad"]), "share": r7(k["P_out_over_zeroLoad"]), "tOut": r7(k["T_out"])}


# ---- the case and its vent condenser ---------------------------------------------------------------------

def the_case(res):
    s = {n: {"kmol": r7(3600 * v["F"]), "kg": r7(kg(v)), "t": r7(v["T"]), "p": r7(v["P"]), "water": r7(v["composition"]["water"])} for n, v in res["streams"].items()}
    steam = 3600 * sum(res["kpis"][u]["m_motive"] for u in ("stage1", "stage2"))
    return {"streams": s, "duty": {u: r7(-k["Q_kW"]) for u, k in res["kpis"].items() if u.endswith("Condenser")}, "stage1": stage(res, "stage1"), "stage2": stage(res, "stage2"),
            "utilities": utilities(res), "steam": r7(steam), "perLoad": r7(steam / kg(res["streams"]["load"])), "headVolume": r7(m3h(res["streams"]["overhead"])), "loadVolume": r7(m3h(res["streams"]["load"]))}


VENTS = {293: (1.0, 1.42), 298: (1.2, 1.42), 303: (1.6, 1.42), 308: (2.1, 1.42), 313: (3.3, 1.42), 316: (6.0, 1.42)}


def vent(t):
    """vacuum01 with the vent condenser at t."""
    with tempfile.TemporaryDirectory(prefix="c777v-") as tmp:
        d = Path(tmp) / CASE.name
        shutil.copytree(CASE, d, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        f = d / "system/flowsheetDict"
        text, n = re.subn(r"(name\s+ventCondenser;.*?outletT\s+)303 K;", r"\g<1>%d K;" % t, f.read_text(), count=1, flags=re.S)
        if n != 1:
            raise SystemExit("c777_vacuum_rows: the vent condenser of %s was not found at 303 K" % CASE.name)
        f.write_text(text)
        o = d / "system/outerDict"
        text = o.read_text().replace("initial 1.5 kmol/h", "initial %g kmol/h" % VENTS[t][0]).replace("initial 1.3 kmol/h", "initial %g kmol/h" % VENTS[t][1])
        o.write_text(text)
        res = solve(d, label="vent %d K" % t)
    load, u = res["streams"]["load"], utilities(res)
    row = {"t": t, "water": r7(load["composition"]["water"]), "load": r7(kg(load)), "m3h": r7(m3h(load)), "steam1": r7(3600 * res["kpis"]["stage1"]["m_motive"]),
           "steam2": r7(3600 * res["kpis"]["stage2"]["m_motive"]), "ventKW": r7(abs(res["kpis"]["ventCondenser"]["Q_kW"])), "interKW": r7(-res["kpis"]["interCondenser"]["Q_kW"]),
           "afterKW": r7(-res["kpis"]["afterCondenser"]["Q_kW"]), "ventUtility": u["ventCondenser"]["utility"] if "ventCondenser" in u else None}
    if row["ventKW"] < 1e-3:
        row.update(ventKW=0.0, ventUtility=None)
    row["coolEurh"] = r7(sum(v["eurh"] for n, v in u.items() if n in ("ventCondenser", "interCondenser", "afterCondenser")))
    return row


# ---- trains of stages ----------------------------------------------------------------------------------------

def train(load, pressures, condensers, start, t_cond=T_COND, motive=MOTIVE, label="", after=False):
    """Ejector stages in series.  condensers[i]: is there a condenser after stage i+1; `after`: one after the last stage."""
    units, streams, spec, suction = "", {"load": load}, [], "load"
    for i, p in enumerate(pressures, 1):
        units += ejector("stage%d" % i, "motive%d" % i, suction, "d%d" % i)
        streams["motive%d" % i], streams["d%d" % i] = stream({"water": start[i - 1]}, *motive), stream(None, 400.0, p)
        spec.append(("motive%d" % i, start[i - 1], "stage%d" % i, p))
        suction = "d%d" % i
        if condensers[i - 1] if i < len(pressures) else after:
            units += condenser("inter%d" % i, suction, "cold%d" % i, t_cond) + drum("drum%d" % i, "cold%d" % i, "water%d" % i, "vent%d" % i)
            streams.update({"%s%d" % (n, i): stream(None, 320.0, p) for n in ("cold", "water", "vent")})
            suction = "vent%d" % i
    res = flowsheet(units, streams, spec, label)
    n = len(pressures)
    steam = [r7(3600 * res["kpis"]["stage%d" % i]["m_motive"]) for i in range(1, n + 1)]
    return {"pressures": list(pressures[:-1]), "steam": steam, "total": r7(sum(steam)), "share": [r7(res["kpis"]["stage%d" % i]["P_out_over_zeroLoad"]) for i in range(1, n + 1)],
            "pZero": [r7(res["kpis"]["stage%d" % i]["P_out_zeroLoad"]) for i in range(1, n + 1)],
            "duty": [r7(-res["kpis"]["inter%d" % i]["Q_kW"]) if condensers[i - 1] else None for i in range(1, n)],
            "condensed": [r7(kg(res["streams"]["water%d" % i])) if condensers[i - 1] else None for i in range(1, n)],
            **({"after": r7(-res["kpis"]["inter%d" % n]["Q_kW"])} if after else {})}


THREE = (21640, 46830)                         # equal ratios from 0.10 bar to 1 atm
TRAINS = [("one", [ATM], [], [7.8]), ("twoBare", [P_MID, ATM], [False], [1.6, 5.5]), ("two", [P_MID, ATM], [True], [1.6, 1.4]),
          ("threeBare", [*THREE, ATM], [False, False], [1, 2, 4]), ("three", [*THREE, ATM], [True, True], [1, 1, 1])]

#   pressure between the stages: start of the two motive flows with a condenser, without one
SPLITS = {12000: ((0.25, 8.6), (0.25, 8.0)), 15000: ((0.45, 5.6), (0.45, 7.7)), 20000: ((0.73, 3.4), (0.73, 7.3)), 25000: ((1.0, 2.5), (1.0, 7.1)), 30000: ((1.2, 1.9), (1.2, 7.0)),
          35000: ((1.5, 1.5), (1.5, 6.9)), 37000: ((1.6, 1.4), (1.6, 6.9)), 40000: ((1.75, 1.3), (1.75, 6.9)), 50000: ((2.3, 0.9), (2.3, 6.9)), 60000: ((3.0, 0.65), (3.0, 7.0))}


def split(load, p, cooled, t_cond=T_COND, start=None):
    row = train(load, [p, ATM], [cooled], start or SPLITS[p][0 if cooled else 1], t_cond, label="split %d Pa, condenser %s" % (p, cooled and t_cond))
    return {"p": p, "steam1": row["steam"][0], "steam2": row["steam"][1], "total": row["total"], "kW": row["duty"][0], "condensed": row["condensed"][0]}


#   20 mbar, dry air at 313 K: the first pressure, the second, starts
P_DEEP = 2000.0
DEEPS = [([20000], [1.7, 3.4]), ([10000, 32000], [0.9, 2.6, 1.75]), ([12000, 37000], [1.05, 1.93, 1.42]), ([15000, 40000], [1.28, 1.35, 1.27]), ([20000, 45000], [1.66, 0.97, 1.07]),
         ([25000, 50000], [2.1, 0.75, 0.9]), ([30000, 55000], [2.6, 0.6, 0.77]), ([35000, 60000], [3.2, 0.5, 0.65])]


def deep(job):
    ps, start = job
    return train(stream(AIR, 313.0, P_DEEP), [*ps, ATM], [True] * len(ps), start, label="deep %s" % ps)


STEAMS = ((425.0, 4e5, (2.1, 3.0), None), (453.15, 8e5, (1.6, 1.4), 7.8), (463.15, 11e5, (1.45, 1.2), 5.5))


def steam_row(load, job):
    t, p, start, single = job
    two = train(load, [P_MID, ATM], [True], start, motive=(t, p), label="steam %g Pa" % p)
    one = train(load, [ATM], [], [single], motive=(t, p), label="one stage, steam %g Pa" % p) if single else None
    return {"p": p, "t": t, "two": two["total"], "steam1": two["steam"][0], "steam2": two["steam"][1], "one": one and one["total"]}


ONES = {12000: 0.25, 16000: 0.5, 20000: 0.73, 30000: 1.2, 40000: 1.75, 50000: 2.3, 60000: 3.0, 70000: 3.8, 80000: 4.8, 90000: 6.0, ATM: 7.8, 115000: 11.0, 125000: 16.0, 135000: 25.0, 145000: 50.0}


def one_stage(load, p):
    row = train(load, [p], [], [ONES[p]], label="one stage to %g Pa" % p)
    return {"p": p, "steam": row["total"]}


# ---- frozen steam ------------------------------------------------------------------------------------------------

def off_design(motive, air, t_vent, lo, hi):
    """Column pressure at which the train with these motive flows (kmol/h) still delivers at 1 atm."""
    water = {"water": 20.0}

    def run(p):
        units = (condenser("ventCondenser", "wet", "wetCold", t_vent) + drum("ventDrum", "wetCold", "ventLiquid", "load") + ejector("stage1", "motive1", "load", "d1")
                 + condenser("interCondenser", "d1", "d1cold", T_COND) + drum("knockOut", "d1cold", "condensate1", "vent") + ejector("stage2", "motive2", "vent", "d2"))
        streams = {"wet": stream({**{c: v * air for c, v in AIR.items()}, **water}, 360.0, p), "motive1": stream({"water": motive[0]}, *MOTIVE), "motive2": stream({"water": motive[1]}, *MOTIVE)}
        streams.update({n: stream(None, 350.0, p) for n in ("wetCold", "ventLiquid", "load", "d1", "d1cold", "condensate1", "vent", "d2")})
        res = flowsheet(units, streams, label="frozen steam, air x%g, %g Pa" % (air, p))
        return res["kpis"]["stage2"]["P_out"] - ATM, res

    a, b = math.log(lo), math.log(hi)
    fa, fb = run(lo)[0], run(hi)[0]
    if fa * fb > 0:
        raise SystemExit("c777_vacuum_rows: air x%g is not bracketed by %g and %g Pa" % (air, lo, hi))
    while b - a > 2e-6:                        # false position with the halving of the kept end (Illinois), then bisection guards it
        x = b - fb * (b - a) / (fb - fa)
        x = min(max(x, a + 1e-3 * (b - a)), b - 1e-3 * (b - a))
        fx, res = run(math.exp(x))
        if abs(fx) < 0.2:
            break
        if fx * fb < 0:
            a, fa = b, fb
        else:
            fa *= 0.5
        b, fb = x, fx
        if a > b:
            a, fa, b, fb = b, fb, a, fa
    p = math.exp(x)
    return {"air": air, "tVent": t_vent, "p": r7(p), "mid": r7(res["kpis"]["stage1"]["P_out"]), "load": r7(kg(res["streams"]["load"])), "vent": r7(kg(res["streams"]["vent"]))}


OFFS = [(0.5, 303, 5000, 8000), (1.0, 303, 9500, 10500), (1.5, 303, 14000, 20000), (2.0, 303, 21000, 30000), (3.0, 303, 35000, 48000), (1.0, 308, 10500, 13000)]


# ---- properties ------------------------------------------------------------------------------------------------------

def properties(boil, psats):
    """Vapor pressure and boiling point of water on the package of the case, liquid density, p-xylene."""
    with tempfile.TemporaryDirectory(prefix="c777v-") as tmp:
        d = Path(tmp) / "props"
        (d / "system").mkdir(parents=True)
        (d / "constant").mkdir()
        (d / "props.cho").write_text("")
        shutil.copy(CASE / "constant/thermoPhysPropDict", d / "constant")
        (d / "system/controlDict").write_text("application choupoProps;\nverbosity 1;\n")
        ops = ["{ name psat%d; type flashSpec; composition { water 1; } spec { pair TVF; T %g K; vaporFraction 0.5; } }" % (i, t) for i, t in enumerate(psats)]
        ops += ["{ name boil%d; type flashSpec; composition { water 1; } spec { pair PVF; P %.10g Pa; vaporFraction 0.5; } }" % (i, p) for i, p in enumerate(boil)]
        ops += ["{ name liquid; type referenceEoS; equation IAPWS95; state { T %g K; p %g Pa; branch liquid; } output { file liquid.csv; } }" % (T_COND, ATM)]
        (d / "system/propsDict").write_text("operations\n(\n    %s\n);\n" % "\n    ".join(ops))
        got = {o["name"]: o["diagnostics"] for o in solve(d, "choupoProps", "properties of water")["operationResults"]}
        water = ([r7(got["psat%d" % i]["P"]) for i in range(len(psats))], [r7(got["boil%d" % i]["T"]) for i in range(len(boil))], r7(got["liquid"]["rho"]))
        d2 = Path(tmp) / "xylene"
        shutil.copytree(TUT / "props/thermo/headNumbers03_boiling_and_vapour_pressure", d2, ignore=shutil.ignore_patterns("reports", "expected", "propertyManifest"))
        f = d2 / "constant/thermoPhysPropDict"
        f.write_text(f.read_text().replace("components ( water ethanol toluene );", "components ( pXylene water );"))
        (d2 / "system/propsDict").write_text("operations\n(\n    { name x; type propertyPoint; state { T %d K; P %g Pa; composition { pXylene 1.0; } } properties ( Psat_pXylene ); }\n);\n" % (T_VENT, P_COL))
        res = solve(d2, "choupoProps", "p-xylene")
        return water, r7(res["operationResults"][0]["diagnostics"]["Psat_pXylene"])


# ---- pumps, hand rows, costs ---------------------------------------------------------------------------------------------

def pump(load, eta):
    res = flowsheet(compressor("pump", "load", "out", eta, ATM), {"load": load, "out": stream(None, 400.0, ATM)}, label="compressor %g" % eta)
    return {"eta": eta, "kW": r7(res["kpis"]["pump"]["W_shaft"] / 1000), "tOut": r7(res["kpis"]["pump"]["T_out"])}


def pump_two(load, eta):
    p = math.sqrt(P_COL * ATM)
    units = compressor("first", "load", "hot", eta, p) + condenser("cooler", "hot", "cool", T_COND) + drum("drum", "cool", "liquid", "gas") + compressor("second", "gas", "out", eta, ATM)
    res = flowsheet(units, {"load": load, **{n: stream(None, 350.0, p) for n in ("hot", "cool", "liquid", "gas", "out")}}, label="two sections")
    k = res["kpis"]
    return {"eta": eta, "p": r7(p), "kW": [r7(k[u]["W_shaft"] / 1000) for u in ("first", "second")], "tOut": [r7(k[u]["T_out"]) for u in ("first", "second")],
            "coolerKW": r7(-k["cooler"]["Q_kW"]), "liquid": r7(kg(res["streams"]["liquid"]))}


def hand(load, leak_kg):
    """Page arithmetic.  Air at 293.15 K, k = 1.4, as a perfect gas."""
    k, t0 = 1.4, 293.15
    mair = leak_kg / sum(AIR.values()) / 1000                                 # kg/mol of the declared air
    flux = ATM * math.sqrt(k * mair / (R * t0)) * (2 / (k + 1)) ** ((k + 1) / (2 * (k - 1)))
    mol = sum(AIR.values()) * 1000 / 3600
    return {"k": k, "t0": t0, "airMolarMass": r7(mair), "criticalPa": r7(ATM * (2 / (k + 1)) ** (k / (k - 1))), "kghPerMm2": r7(flux * 3600e-6), "holeMm2": r7(leak_kg / (flux * 3600e-6)),
            "volume": VOLUME, "risePaPerS": r7(mol * R * t0 / VOLUME), "isothermalKW": r7(load["F"] * 1000 * R * load["T"] * math.log(ATM / load["P"]) / 1000), "etaRing": ETA_RING}


def molar_mass(name):
    return float(re.search(r"^MW\s+([\d.]+)", (ROOT / ("data/standards/components/%s.dat" % name)).read_text(), re.M).group(1))


def utility(name):
    t = re.sub(r"//.*", "", (ROOT / ("data/standards/utilities/%s.dat" % name)).read_text())
    get = lambda key: re.search(r"^%s\s+([\d.]+)" % key, t, re.M)
    return {k: float(m.group(1)) for k, m in ((k, get(k)) for k in ("cost", "dutyPerKg", "driveEfficiency", "P", "T_in")) if m}


def costs(case, trains, pumps, hands):
    steam, power, cooling, chilled = (utility(n) for n in ("steamMP", "electricity", "coolingWater", "chilledWater"))
    per_kg = steam["cost"] * steam["dutyPerKg"] * 1e-9
    per_kwh = power["cost"] * 3.6e-3
    ring = hands["isothermalKW"] / ETA_RING
    u = case["utilities"]
    rows = []

    def add(key, energy, cool, **more):
        rows.append({"key": key, "energyEurh": r7(energy), "coolEurh": r7(cool), "eurh": r7(energy + cool), "eury": r7((energy + cool) * HOURS), **more})

    water = lambda kw: kw * 3.6e-3 * cooling["cost"]
    add("one", trains["one"]["total"] * per_kg, water(trains["one"]["after"]), steam=trains["one"]["total"])
    add("two", case["steam"] * per_kg, u["interCondenser"]["eurh"] + u["afterCondenser"]["eurh"], steam=case["steam"])
    add("three", trains["three"]["total"] * per_kg, water(sum(trains["three"]["duty"]) + trains["three"]["after"]), steam=trains["three"]["total"])
    add("ring", ring / power["driveEfficiency"] * per_kwh, 0.0, shaftKW=r7(ring), drawnKW=r7(ring / power["driveEfficiency"]))
    add("dry", pumps["one"]["kW"] / power["driveEfficiency"] * per_kwh, 0.0, shaftKW=pumps["one"]["kW"], drawnKW=r7(pumps["one"]["kW"] / power["driveEfficiency"]))
    return {"eurPerKgSteam": r7(per_kg), "eurPerKWh": r7(per_kwh), "hours": HOURS, "steamHeatKJkg": steam["dutyPerKg"] / 1000, "steamHeaderBar": steam["P"], "steamPrice": steam["cost"],
            "coolingPrice": cooling["cost"], "chilledPrice": chilled["cost"], "coolingInK": cooling["T_in"], "driveEfficiency": power["driveEfficiency"], "rows": rows}


# ---- all of it ----------------------------------------------------------------------------------------------------------------

def load_of(res):
    s = res["streams"]["load"]
    return stream({c: 3600 * s["F"] * x for c, x in s["composition"].items() if x > 0}, s["T"], s["P"]), s


def few(res):
    s = 3600 * sum(k["m_motive"] for k in res["kpis"].values() if "m_motive" in k)
    return {"steam": r7(s), "load": r7(3600 * res["kpis"]["stage1"]["m_suction"])}


def build():
    res = shipped(CASE)
    case = the_case(res)
    load, ls = load_of(res)
    frozen = tuple(3600 * res["streams"][m]["F"] for m in ("motive1", "motive2"))
    with ThreadPoolExecutor(3) as pool:
        jobs = {
            "shipped": [pool.submit(lambda c=c: few(shipped(c))) for c in (HYD / "ejector02_two_stage_intercondenser", HYD / "ejector03_single_stage_to_atmosphere", DEEP)],
            "vent": [pool.submit(vent, t) for t in VENTS],
            "trains": [pool.submit(train, load, ps, cs, st, label=n, after=True) for n, ps, cs, st in TRAINS],
            "splitCooled": [pool.submit(split, load, p, True) for p in SPLITS],
            "splitBare": [pool.submit(split, load, p, False) for p in SPLITS],
            "warm": [pool.submit(split, load, 12000, True, 318, (0.25, 8.0))],
            "deep": [pool.submit(deep, j) for j in DEEPS],
            "off": [pool.submit(off_design, frozen, *j) for j in OFFS],
            "steam": [pool.submit(steam_row, load, j) for j in STEAMS],
            "oneStage": [pool.submit(one_stage, load, p) for p in ONES],
            "pump": [pool.submit(pump, load, 1.0), pool.submit(pump, load, ETA_DRY), pool.submit(pump_two, load, ETA_DRY)],
        }
        got = {k: [j.result() for j in v] for k, v in jobs.items()}
    temperatures = [T_VENT, 308, T_COND, 318]
    (psat, boils, rho), xylene = properties([r["p"] for r in got["off"]], temperatures)
    for row, t in zip(got["off"], boils):
        row["boils"] = t
    trains = {n: row for (n, *_), row in zip(TRAINS, got["trains"])}
    pumps = {"reversible": got["pump"][0], "one": got["pump"][1], "two": got["pump"][2]}
    leak = sum(v * res["componentMolarMass"][c] for c, v in AIR.items())
    hands = hand(ls, leak)
    return {
        "_comment": "RECORDED native runs by bin/curate/c777_vacuum_rows.py; --check re-runs. Do not edit. `hand` and `cost` are arithmetic of that script.",
        "air": {"kmol": r7(sum(AIR.values())), "kg": r7(leak), "waterMolarMass": res["componentMolarMass"]["water"]},
        "case": case,
        "shipped": dict(zip(("ejector02", "ejector03", "vacuum02"), got["shipped"])),
        "vent": got["vent"], "trains": trains,
        "split": {"cooled": got["splitCooled"], "bare": got["splitBare"], "warm": {"t": 318, **got["warm"][0]}},
        "deep": got["deep"], "offDesign": got["off"], "steam": got["steam"], "oneStage": got["oneStage"], "pump": pumps,
        "props": {"psat": dict(zip(map(str, temperatures), psat)), "rhoWater313": rho, "psatXylene303": xylene, "xyleneMolarMass": molar_mass("pXylene")},
        "hand": hands, "cost": costs(case, trains, pumps, hands),
    }


def close(a, b, band=BAND):
    if isinstance(a, dict):
        return isinstance(b, dict) and a.keys() == b.keys() and all(close(a[k], b[k], band) for k in a)
    if isinstance(a, (list, tuple)):
        return isinstance(b, (list, tuple)) and len(a) == len(b) and all(close(x, y, band) for x, y in zip(a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return abs(a - b) <= band * max(abs(a), abs(b), 1e-3)
    return a == b


def check():
    """One row of each family again: the case, a warm and a cold split, one stage, a doubled leak, a pump."""
    if not OUT.exists():
        print("c777_vacuum_rows: no %s; run bin/curate/c777_vacuum_rows.py" % OUT.relative_to(ROOT))
        return 1
    old = json.loads(OUT.read_text())
    res = shipped(CASE)
    load, ls = load_of(res)
    frozen = tuple(3600 * res["streams"][m]["F"] for m in ("motive1", "motive2"))
    pick = lambda rows, key, v: next(r for r in rows if r[key] == v)
    doubled = dict(pick(old["offDesign"], "air", 2.0))
    doubled.pop("boils")
    with ThreadPoolExecutor(3) as pool:
        jobs = [
            ("vacuum02", old["shipped"]["vacuum02"], pool.submit(lambda: few(shipped(DEEP)))),
            ("vent condenser at 308 K", pick(old["vent"], "t", 308), pool.submit(vent, 308)),
            ("two stages at 0.12 bar", pick(old["split"]["cooled"], "p", 12000), pool.submit(split, load, 12000, True)),
            ("two stages at 0.30 bar", pick(old["split"]["cooled"], "p", 30000), pool.submit(split, load, 30000, True)),
            ("one stage", old["trains"]["one"], pool.submit(train, load, *TRAINS[0][1:], after=True)),
            ("twice the leak", doubled, pool.submit(off_design, frozen, *OFFS[3])),
            ("dry pump", old["pump"]["one"], pool.submit(pump, load, ETA_DRY)),
        ]
        rows = [("vacuum01", old["case"], the_case(res))] + [(n, o, j.result()) for n, o, j in jobs]
    hands = hand(ls, old["air"]["kg"])
    rows += [("the hand rows", old["hand"], hands), ("the costs", old["cost"], costs(rows[0][2], {**old["trains"], "one": rows[5][2]}, old["pump"], hands))]
    bad = [n for n, o, w in rows if not close(json.loads(json.dumps(w)), o)]
    if bad:
        print("c777_vacuum_rows: %s is stale (%s); run bin/curate/c777_vacuum_rows.py" % (OUT.relative_to(ROOT), "; ".join(bad)))
        return 1
    print("c777_vacuum_rows: OK -- %d families repeated and equal to %s within %g" % (len(rows), OUT.relative_to(ROOT), BAND))
    return 0


def main(argv):
    if "--check" in argv:
        return check()
    OUT.write_text(json.dumps(build(), indent=1, ensure_ascii=False) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
