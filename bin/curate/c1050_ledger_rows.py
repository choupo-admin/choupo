#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1050_ledger_rows -- writes gui/src/ui/methods/electrolytePropertyLedgerTable.json from native runs.

The chapter `electrolyte-property-ledger` (BACKLOG C1050, part 2) reads here
every number that the engine gives it.  The brine is NaCl in water on
extendedUNIQUAC/Thomsen1996.  Props cases, written into a scratch folder:

  state      ionActivity at 298.15 K and 1 mol/kg
  byM        the same at 298.15 K from 0.01 to 6 mol/kg; heat also at 323.15 and 373.15 K
  byT        the same at 1 mol/kg from 273.15 to 383.15 K
  blend, saturated   the same at 298.15 K and 2.55 and 6.144 mol/kg

Flowsheets on the reactive electrolyte package of the set, with the ion
components of euniquac03_nacl_kcl_heater, in rates of 1000 kg of water per hour:

  heater     1 mol/kg from 298.15 K; the duty is moved until the outlet is at
             323.15 K; and pure water through the same heater and temperatures
  boiling    bubbleT at 1 atm of the brine and of pure water
  evaporator isothermalFlash at 1 atm of 1 mol/kg fed at 298.15 K; the temperature is
             moved until the brine leaves at 3 and at 6 mol/kg.  The duty is the
             difference of the stream enthalpies of the run.  Vapor pressures of pure
             water at those temperatures and at 298.15 K (propertyPoint)
  mixer      1000 kg of water with 5 mol/kg and 1000 kg with 0.1 mol/kg, held at 298.15 K;
             Q in kJ per kg of water of one of the two feeds
  pump       the brine, and pure water, from 1 to 60 bar: the volume the pump reads
  stops      a spiral-wound module, an admitted solid (halite) and an insulated mixer:
             the sentence of the engine; the recorder stops if one of them runs

From tracked files: the golden rows of euniquac03_nacl_kcl_heater, the measured
tables of euniquac01_nacl_thomsen1996, the numbers of the set, of the ions and of the solid salt.

DECLARED ARITHMETIC ON THOSE ROWS, done here and nowhere else:
  gE      = RT nu m [ln(gamma) + 1 - phi], per kg of water, molality scale
  charges = -A sqrt(m)/(1 + b sqrt(m)), A(T) and b read from set.dat (eq. A8);
  rest    = ln(gamma) - charges
Every other value is the engine's or the record's own.

  python3 bin/curate/c1050_ledger_rows.py            write the table
  python3 bin/curate/c1050_ledger_rows.py --check    refuse a stale table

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
OUT = ROOT / "gui/src/ui/methods/electrolytePropertyLedgerTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
SET = "Thomsen1996"
SETDIR = ROOT / "data/standards/parameters/ExtendedUNIQUAC" / SET
PROPS_CASE = "props/electrolyte/euniquac01_nacl_thomsen1996"
HEATER_CASE = "steady/thermo/euniquac03_nacl_kcl_heater"
RO_CASE = "steady/membranes/membrane30_ro_ion_basis_pitzer"
T = ROOT / "tutorials"
R, NU, MW = 8.314462618, 2, 18.01528                                # MW of the water record, g/mol
T0, TW, TH, ATM = 298.15, 323.15, 373.15, 101325
KG, HOUR = 1000.0, 3600.0                                           # kg of water per hour, s
GRID = ((0.01, 0.09, 5), (0.1, 0.4, 4), (0.5, 6.0, 12))
MODEL = "activityModel { ionic extendedUNIQUAC; set %s; }" % SET
IONS = ("Na", "Cl")


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(program, case, refused=False):
    p = subprocess.run([str(binary(program))], cwd=case, env=ENV, capture_output=True, text=True)
    if refused:
        if p.returncode == 0:
            sys.exit("%s runs now: the chapter says that the engine refuses it" % case.name)
        return (p.stdout + p.stderr).split("ERROR:")[-1].strip().split("\n\n")[0]
    if p.returncode != 0:
        sys.exit("%s in %s failed (rc %d): %s" % (program, case, p.returncode, (p.stdout + p.stderr)[-600:]))
    return json.loads(re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S).group(1))


def r7(v):
    return float("%.7g" % v)


def kj(st):
    """Enthalpy of a stream, kJ per kg of the feed's water: J/mol times kmol/s is kW."""
    return float("%.9g" % (st["H"] * st["F"] * HOUR / KG))


def scalar(path, key):
    """The first number after `key` in a record, bare or as `{ value ...; }`."""
    m = re.search(r"^\s*%s\s*(?:\{\s*value\s+)?([-+0-9.e]+)" % key, path.read_text(), flags=re.M)
    if not m:
        sys.exit("%s carries no %s" % (path, key))
    return float(m.group(1))


# ---- the model alone -----------------------------------------------------------------------------------------

def activities(tmp, points):
    """ionActivity over [(T, from, to, n)]; gives the rows of each, in order."""
    case = tmp / "activities"
    (case / "system").mkdir(parents=True)
    (case / "constant").mkdir()
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "ledger";\nverbosity 1;\n')
    shutil.copy(T / PROPS_CASE / "constant/thermoPhysPropDict", case / "constant")
    ops = ["{ name p%d; type ionActivity; model extendedUNIQUAC/%s; cation Na; anion Cl; temperature %r; molality { from %r; to %r; n %d; } output { file p%d.csv; } }"
           % (i, SET, t, a, b, n, i) for i, (t, a, b, n) in enumerate(points)]
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    run("choupoProps", case)
    return [[{k: float(v) for k, v in r.items()} for r in csv.DictReader(open(next(case.rglob("p%d.csv" % i))))] for i in range(len(points))]


def debye(t):
    """A(T) of the set's record and its b."""
    text = (SETDIR / "set.dat").read_text()
    n = {k: float(re.search(r"^\s*%s\s+([-0-9.e]+);" % k, text, flags=re.M).group(1)) for k in ("a0", "a1", "a2", "T0", "b")}
    return n["a0"] + n["a1"] * (t - n["T0"]) + n["a2"] * (t - n["T0"]) ** 2, n["b"]


def row(t, r):
    m, g = r["m"], math.log(r["gamma_pm"])
    a, b = debye(t)
    far = -a * math.sqrt(m) / (1 + b * math.sqrt(m))
    return {"T": t, "m": r7(m), "gamma": r7(r["gamma_pm"]), "phi": r7(r["phi"]), "aw": r7(r["a_w"]), "Lphi": r7(r["Lphi_Jmol"]),
            "gE": r7(R * t * NU * m * (g + 1 - r["phi"])), "charges": r7(far), "rest": r7(g - far)}


def model(tmp):
    temps = [273.15, 283.15, 293.15, 298.15, 303.15, 313.15, 323.15, 333.15, 343.15, 353.15, 363.15, 373.15, 383.15]
    rows = activities(tmp, [(t, *g) for t in (T0, TW, TH) for g in GRID] + [(t, 1.0, 2.0, 2) for t in temps] + [(T0, 2.55, 6.144, 2)])
    n = len(GRID)
    at = {t: [row(t, r) for part in rows[i * n:(i + 1) * n] for r in part] for i, t in enumerate((T0, TW, TH))}
    return {"state": next(r for r in at[T0] if r["m"] == 1), "byM": at[T0],
            "heat50": [{"m": r["m"], "Lphi": r["Lphi"]} for r in at[TW]], "heat100": [{"m": r["m"], "Lphi": r["Lphi"]} for r in at[TH]],
            "byT": [row(t, part[0]) for t, part in zip(temps, rows[3 * n:-1])],
            "blend": row(T0, rows[-1][0]), "saturated": row(T0, rows[-1][1])}


# ---- the flowsheets ---------------------------------------------------------------------------------------------

def brine(m, kg=KG):
    return {"water": kg / MW, "Na": m * kg / 1000, "Cl": m * kg / 1000}


def stream(flows, t, p, more=""):
    return "componentMolarFlows\n{\n%s}\nT %r K;\nP %r Pa;\n%s" % ("".join("  %s %r kmol/h;\n" % kv for kv in flows.items()), t, float(p), more)


def flowsheet(tmp, name, unit, streams):
    case = tmp / name
    shutil.rmtree(case, ignore_errors=True)
    for d in ("0", "system", "constant/components"):
        (case / d).mkdir(parents=True)
    for i in IONS:
        shutil.copy(T / HEATER_CASE / ("constant/components/%s.dat" % i), case / "constant/components")
    (case / "system/controlDict").write_text('application choupoSolve;\ndescription "%s";\nverbosity 1;\n' % name)
    (case / "system/solverDict").write_text("\n")
    (case / "system/flowsheetDict").write_text("units\n(\n%s\n);\n" % unit)
    text = (T / HEATER_CASE / "constant/thermoPhysPropDict").read_text()
    text, n = re.subn(r"\( water  Na  K  Cl \)", "( water  Na  Cl )", text)
    if n != 1 or "set %s;" % SET not in text:
        sys.exit("%s changed its package" % HEATER_CASE)
    (case / "constant/thermoPhysPropDict").write_text(text)
    for s, body in streams.items():
        (case / "0" / s).write_text(body)
    return case


def secant(f, want, a, b, tol):
    """x with f(x)[0] = want; f gives (value, payload); returns (x, payload)."""
    fa, fb = f(a)[0], f(b)
    for _ in range(12):
        c = b + (want - fb[0]) * (b - a) / (fb[0] - fa)
        a, fa, b, fb = b, fb[0], c, f(c)
        if abs(fb[0] - want) < tol:
            return b, fb[1]
    sys.exit("no convergence to %r" % want)


def heater(tmp, m):
    feed = brine(m)

    def at(q):
        case = flowsheet(tmp, "heater", "{ name heater; type heater; in feed; outputs ( hot ); operation { Q %r kW; } }" % q,
                         {"feed": stream(feed, T0, 1e5), "hot": stream(feed, T0, 1e5)})
        res = run("choupoSolve", case)
        return res["kpis"]["heater"]["T_out"], (res, case)
    q, (res, case) = secant(at, TW, 27.0, 30.0, 1e-7)
    with open(case / "reports/balances/entropyBalance_byUnit.csv") as f:
        s = float(next(r for r in csv.DictReader(f) if r["unit"] == "heater")["S_in_W_per_K"])
    per = HOUR / KG                                                   # kW to kJ per kg of water
    return {"m": m, "T_in": T0, "T_out": TW, "duty": r7(q * per), "aqueous": r7(res["kpis"]["heater"]["aqueousReactions_kW"] * per),
            "H_in": kj(res["streams"]["feed"]), "S_in": r7(s * per)}


def boiling(tmp, m):
    res = run("choupoSolve", flowsheet(tmp, "boiling", "{ name b; type bubbleT; in feed; outputs ( ); operation { P %r Pa; } }" % float(ATM),
                                       {"feed": stream(brine(m), T0, ATM)}))
    return r7(res["kpis"]["b"]["T_bubble"])


def evaporator(tmp, m, m_out):
    """One boiling vessel at 1 atm: the flash whose liquid leaves at m_out.  The unit `evaporator` is not used: on ion
    components it raises the boiling point by K_b times the molality of one ion, not by the water activity of the set."""
    feed = brine(m)

    def at(t):
        case = flowsheet(tmp, "evaporator", "{ name vessel; type isothermalFlash; in feed; outputs ( strong vapor ); operation { T %r K; P %r Pa; } }" % (t, float(ATM)),
                         {"feed": stream(feed, T0, 1e5), "strong": stream(brine(m_out, KG * m / m_out), 374.0, ATM), "vapor": stream({"water": 30.0}, 374.0, ATM, "phase gas;\n")})
        res = run("choupoSolve", case)
        x = res["streams"]["strong"]
        return x["composition"]["Cl"] / (x["composition"]["water"] * MW / 1000), res
    guess = boiling(tmp, m_out)
    t, res = secant(at, m_out, guess, guess + 0.05, 1e-7)
    s = res["streams"]
    e = {"m_in": m, "m_out": m_out, "P": ATM, "T_boil": r7(t), "T_water": boiling(tmp, 0.0), "vapor": r7(s["vapor"]["F"] * MW * HOUR / KG),
         "H_feed": kj(s["feed"]), "H_strong": kj(s["strong"]), "H_vapor": kj(s["vapor"]), "Psat": vapor_pressure(tmp, t)}
    e["duty"] = r7(e["H_strong"] + e["H_vapor"] - e["H_feed"])
    return e


def vapor_pressure(tmp, t):
    """Vapor pressure of pure water, Pa, from its record (propertyPoint)."""
    case = tmp / "steam"
    shutil.rmtree(case, ignore_errors=True)
    for d in ("system", "constant"):
        (case / d).mkdir(parents=True)
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "steam";\nverbosity 1;\n')
    shutil.copy(T / PROPS_CASE / "constant/thermoPhysPropDict", case / "constant")
    (case / "system/propsDict").write_text("operations ( { name w; type propertyPoint; state { T %r K; P 1 bar; composition { water 1.0; } } properties ( Psat_water ); } );\n" % t)
    return r7(run("choupoProps", case)["operationResults"][0]["diagnostics"]["Psat_water"])


def volume(tmp, m):
    """Volume of the liquid a pump receives at 298.15 K, cm3 per kg of water."""
    feed = {k: v for k, v in brine(m).items() if v}
    pump = run("choupoSolve", flowsheet(tmp, "pump", "{ name pump; type pump; in feed; outputs ( high ); operation { P_out 60 bar; eta 1.0; } }",
                                        {"feed": stream(feed, T0, 1e5), "high": stream(feed, T0, 6e6)}))["kpis"]["pump"]
    return r7(pump["v_molar_liq"] * 1e6 * sum(feed.values()) / KG * 1000)


def flowsheets(tmp):
    evap = [evaporator(tmp, 1.0, m) for m in (3.0, 6.0)]
    for e, part in zip(evap, activities(tmp, [(e["T_boil"], e["m_out"], e["m_out"] - 0.1, 2) for e in evap])):
        e["aw"] = r7(part[0]["a_w"])
        e["Lphi"] = r7(part[0]["Lphi_Jmol"])
    shutil.rmtree(tmp / "activities")
    a, b = 5.0, 0.1
    mix = run("choupoSolve", flowsheet(tmp, "mixer", "{ name mix; type mixer; inputs ( a b ); outputs ( out ); operation { T %r K; } }" % T0,
                                       {"a": stream(brine(a), T0, 1e5), "b": stream(brine(b), T0, 1e5), "out": stream(brine((a + b) / 2, 2 * KG), T0, 1e5)}))
    return {"heater": heater(tmp, 1.0), "water": heater(tmp, 0.0), "boiling": {"P": ATM, "brine": boiling(tmp, 1.0), "water": boiling(tmp, 0.0)}, "evaporator": evap,
            "mixer": {"a": a, "b": b, "out": (a + b) / 2, "T": T0, "Q": r7(mix["kpis"]["mix"]["Q_kW"] * HOUR / KG)},
            "volume": {"brine": volume(tmp, 1.0), "water": volume(tmp, 0.0)}, "Psat": vapor_pressure(tmp, T0),
            "stops": {"module": module(tmp), "solid": solid(tmp), "mixer": insulated(tmp)}}


def module(tmp):
    """The seawater module of membrane30 on this brine and this set: refused today."""
    case = tmp / "module"
    shutil.copytree(T / RO_CASE, case, ignore=shutil.ignore_patterns("expected", "propertyManifest", "chemistryDict", "reports", "experiments"))
    for i in ("K", "Mg", "Ca", "SO4"):
        (case / ("constant/components/%s.dat" % i)).unlink()
    f = case / "constant/thermoPhysPropDict"
    text = f.read_text().replace("activityModel { ionic pitzerHMW; }", MODEL).replace("water  Na  K  Mg  Ca  Cl  SO4", "water Na Cl")
    f.write_text(re.sub(r"seawater35_ions_liquidViscosity \{[^}]*\}", 'brine_liquidViscosity { use method; reason "assumed"; }', text))
    (case / "constant/experiments").mkdir()
    (case / "constant/experiments/brine_liquidViscosity.dat").write_text(
        'provenance { origin assumed; kind adopted; basis "sodium chloride near 1 mol/kg at 25 C"; citation "none"; }\nproperty liquidViscosity;\nsystem ( Na Cl water );\nsolvent water;\n'
        "columns ( { name T; unit K; } { name mu; unit Pa.s; } { name w[Na]; unit -; } { name w[Cl]; unit -; } );\ndata ( 298.15 0.97e-3 0.021721 0.033496 );\n"
        "box { T ( 297.65 298.65 ); w[Na] ( 0 0.05 ); w[Cl] ( 0 0.08 ); }\n")
    f = case / "system/flowsheetDict"
    f.write_text(re.sub(r"\n\s+(K|Mg|Ca|SO4)\s+\( sameAs Cl \);", "", f.read_text()).replace("P_out 56.0 bar", "P_out 70.0 bar"))
    for s in (case / "0").iterdir():
        s.write_text(stream(brine(1.0, 18000.0), T0, 1e5 if s.name in ("seawater", "perm1") else 7e6))
    return run("choupoSolve", case, refused=True)


def insulated(tmp):
    """Two streams of the same brine in a mixer with no temperature given: refused today."""
    one = stream(brine(1.0), T0, 1e5)
    case = flowsheet(tmp, "insulated", "{ name mix; type mixer; inputs ( a b ); outputs ( out ); }", {"a": one, "b": one, "out": stream(brine(1.0, 2 * KG), T0, 1e5)})
    return run("choupoSolve", case, refused=True)


def solid(tmp):
    case = flowsheet(tmp, "solid", "{ name heater; type heater; in feed; outputs ( hot ); operation { Q 30 kW; } }",
                     {"feed": stream(brine(6.0), T0, 1e5), "hot": stream(brine(6.0), T0, 1e5)})
    (case / "constant/chemistryDict").write_text("recordType chemistrySystem;\nschemaVersion 1;\nequilibria { solidPhases ( halite ); }\n")
    return run("choupoSolve", case, refused=True)


# ---- the tracked files -------------------------------------------------------------------------------------------------

def grid(name):
    """The rows of a `data ( ... )` grid of a dataset of the witness case."""
    text = re.sub(r"//[^\n]*", "", (T / PROPS_CASE / "constant/experiments" / name).read_text())
    body = re.search(r"^data\s*\(\n(.*?)\n\);", text, flags=re.M | re.S).group(1)
    return [[float(v) for v in s.split()] for s in body.splitlines() if s.strip()]


def records():
    gold = {(k[1], k[2]): float(k[3]) for k in (s.split() for s in (T / HEATER_CASE / "expected").read_text().splitlines()) if len(k) > 4 and k[0] == "kpi"}
    feed = {k: float(v) for k, v in re.findall(r"^\s*(\w+)\s+([0-9.]+) kmol/h;", (T / HEATER_CASE / "0/feed").read_text(), flags=re.M)}
    ion = {i: {k: scalar(ROOT / ("data/standards/species/%s.dat" % i), k) for k in ("hfAq", "sAq", "cpAq", "V0")} for i in ("Na", "Cl", "K")}
    size = {n: [float(r), float(q)] for n, r, q in re.findall(r"\{ name (\w+);\s+r ([-0-9.e+]+);\s+q ([-0-9.e+]+);", (SETDIR / "species.dat").read_text())}
    pairs = [{"i": i, "j": j, "u0": float(a), "ut": float(b), "fixed": "fixed" in rest}
             for i, j, a, b, rest in re.findall(r"\{ i (\w+);\s+j (\w+);\s+u0 ([-0-9.e+]+);\s+ut ([-0-9.e+]+);([^}]*)\}", (SETDIR / "interactions.dat").read_text())]
    salt = ROOT / "data/standards/components/NaCl.dat"
    inside = ("H2O", "Na", "Cl", "K")
    return {"measured": [{"m": m, "gamma": g, "phi": p, "aw": a} for m, a, p, g in grid("thomsen2009_table5_3.dat")],
            "measuredHeat": [{"m": m, "Lphi": r7(4.184 * v)} for m, v in grid("parker1965_phiL_nacl.dat")],
            "halite": {"logK": scalar(salt, "logK25"), "solubility": scalar(salt, "value")}, "ions": ion, "size": {n: size[n] for n in inside}, "pairs": [p for p in pairs if p["i"] in inside and p["j"] in inside],
            "strong": {"case": HEATER_CASE, "duty": gold[("heater", "Q_kW")], "aqueous": gold[("heater", "aqueousReactions_kW")], "T_in": gold[("heater", "T_in")],
                       "T_out": gold[("heater", "T_out")], "flows": feed}}


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1050_"))
    try:
        got = model(tmp)
        shutil.rmtree(tmp / "activities")
        return {"_comment": "RECORDED native runs by bin/curate/c1050_ledger_rows.py; --check re-runs. Do not edit.",
                "propsCase": PROPS_CASE, "debye": dict(zip(("A", "b"), map(r7, debye(T0)))), **got, **flowsheets(tmp), **records()}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+((?:\"\w+\": (?:[-0-9.e]+|\"\w+\"|true|false),?\s*)+)\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)).strip() + " }", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1050_ledger_rows: %s is stale; run bin/curate/c1050_ledger_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
