#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1049_ruler_rows -- writes gui/src/ui/methods/twoElectrolyteRulersTable.json.

The chapter `two-electrolyte-rulers` (BACKLOG C1049) reads here every number and
every line of the engine that it shows.

READ FROM THE RECORDS (data/standards/parameters/ExtendedUNIQUAC/<set>):
  sets      the ions of each set and the number of pairs it prints
  matrix    the pairs of Thomsen1996 by kind: fixed by the authors, ion with
            water, cation with anion, two ions of one sign
  shared    how many pairs two sets share, and how many of those carry other numbers

NATIVE RUNS of choupoProps, one props case written into a scratch folder:
  at25      NaCl and KCl with pitzerHMW and with extendedUNIQUAC/Thomsen1996 at the
            molalities of the evaluated tables shipped with
            euniquac04_nacl_kcl_* (its measured rows); NaCl also on the other two sets
  hot       NaCl against the tables of Archer (euniquac01_nacl_thomsen1996 and, for
            0 C, archer01_nacl_cold_to_hot) and KCl against those of Snipes et al.
            (pitzer_kcl_temperature_anchor), both models, one run per temperature
  beyond    NaCl and KCl at 120 C, outside the window of the set, both models: the
            numbers and the line of the run about the temperature
  naoh      heat of dilution of NaOH on Thomsen1996 (the run of
            euniquac02_naoh_ions_thomsen1996), row by row and as a curve
  nacl      the same for NaCl against the 29 rows shipped with euniquac01
  caustic   NaOH at 10 mol/kg on the set, above the 6 mol/kg of its authors for OH-
  lithium   LiCl at 60 C on the Pitzer pair: the number and the line of the run

SHIPPED CASES run as they stand:
  olsson01_naoh_high_concentration, enrtl_mixed_nacl_ethanol_esteso,
  libr01_patek_absorption, euniquac03_nacl_kcl_heater,
  crystalliser06_nacl_antisolvent and crystalliser12_nacl_pitzer_antisolvent

RUNS THAT MUST STOP: five cases that ask a model for what it does not hold; the line
with which the engine stops is stored as printed.

ARITHMETIC DONE HERE: the unit cal/mol of the measured heats to J/mol (4.184), the
largest difference of two curves on one grid.  Deviations from the tables are the
page's arithmetic; the mean deviations are the engine's own diagnostics.

  python3 bin/curate/c1049_ruler_rows.py            write the table
  python3 bin/curate/c1049_ruler_rows.py --check    refuse a stale table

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
TUT = ROOT / "tutorials"
ELEC = TUT / "props/electrolyte"
SETS = ROOT / "data/standards/parameters/ExtendedUNIQUAC"
OUT = ROOT / "gui/src/ui/methods/twoElectrolyteRulersTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
CAL = 4.184
E96 = "extendedUNIQUAC/Thomsen1996"
MODELS = {"pitzer": "pitzerHMW", "set": E96}
CASE1, CASE2 = "euniquac01_nacl_thomsen1996", "euniquac02_naoh_ions_thomsen1996"
#  found by its number: the end of its name lists the sets it compares, and that list may change
CASE4 = next(p.name for p in sorted((ROOT / "tutorials").glob("**/euniquac04_nacl_kcl_*")) if p.is_dir())
#  the temperatures at which each measured table is compared: K, dataset, molalities of its rows
HOT = {
    "NaCl": ((273.15, "archer273"), (298.15, "archer298"), (323.15, "archer323"), (373.15, "archer373")),
    "KCl": ((313.15, "snipes313"), (333.15, "snipes333"), (353.15, "snipes353")),
}
BEYOND = 393.15


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def launch(program, case):
    p = subprocess.run([str(binary(program))], cwd=case, env=ENV, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def run(program, case):
    rc, log = launch(program, case)
    if rc != 0:
        sys.exit("%s in %s failed (rc %d): %s" % (program, case, rc, log[-600:]))
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", log, flags=re.S)
    return json.loads(m.group(1)), log


def r6(v):
    return float("%.6g" % float(v))


def bare(text):
    return re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", text, flags=re.S))


# ---- the records ------------------------------------------------------------------------------------

def read_set(name):
    folder = SETS / name
    head, inter = bare((folder / "set.dat").read_text()), bare((folder / "interactions.dat").read_text())
    ions = re.search(r"\bions\s*\(([^)]*)\)", head).group(1).split()
    lo, hi = re.search(r"windows\s*\{\s*Trange\s*\(\s*([\d.]+)\s+([\d.]+)", head).groups()
    pairs = {}
    for m in re.finditer(r"\{\s*i\s+(\S+);\s*j\s+(\S+);\s*u0\s+(\S+);\s*ut\s+(\S+);([^}]*)\}", inter):
        pairs[frozenset(m.group(1, 2))] = (float(m.group(3)), float(m.group(4)), "fixed true" in m.group(5), m.group(1), m.group(2))
    if len(pairs) != (len(ions) + 1) * (len(ions) + 2) // 2:
        sys.exit("%s: %d pairs do not close a set of %d species" % (name, len(pairs), len(ions) + 1))
    return {"ions": ions, "window": [float(lo), float(hi)], "pairs": pairs}


CATIONS = ("H", "Na", "K")


def unfitted(pair):
    """A number set by convention and not by data: the round 2500, or one so large that the pair is switched off."""
    return pair[0] >= 1e4 or (pair[0], pair[1]) == (2500.0, 0.0)


def moved(p, q):
    """Two values of one pair that differ by more than the rounding of a print."""
    return any(abs(x - y) > 1e-3 * max(1.0, abs(x)) for x, y in zip(p[:2], q[:2]))


def records():
    sets = {n: read_set(n) for n in ("Thomsen1996", "Thomsen1999", "Leal2025")}
    cells = []
    for u0, ut, fixed, i, j in sets["Thomsen1996"]["pairs"].values():
        kind = "fixed" if fixed else "water" if "H2O" in (i, j) else "opposite" if (i in CATIONS) != (j in CATIONS) else "same"
        cells.append({"i": i, "j": j, "kind": kind, "u0": u0, "ut": ut})

    def shared(a, b):
        pa, pb = sets[a]["pairs"], sets[b]["pairs"]
        both = [k for k in pa if k in pb]
        fitted = [k for k in both if not (unfitted(pa[k]) or unfitted(pb[k]))]
        return {"a": a, "b": b, "shared": len(both), "fitted": len(fitted), "moved": sum(moved(pa[k], pb[k]) for k in fitted)}

    def refitted(a, b, species):
        """The fitted pairs of one species in two sets, with u0 and ut of each."""
        pa, pb = sets[a]["pairs"], sets[b]["pairs"]
        partner = lambda k: next(iter(k - {species}), species)
        return [{"with": partner(k), "a": list(pa[k][:2]), "b": list(pb[k][:2])} for k in pa
                if species in k and k in pb and not (unfitted(pa[k]) or unfitted(pb[k])) and moved(pa[k], pb[k])]
    return {
        "sets": [{"name": n, "ions": s["ions"], "pairs": len(s["pairs"]), "window": s["window"]} for n, s in sets.items()],
        "matrix": {"order": ["H2O"] + sets["Thomsen1996"]["ions"], "cells": cells},
        "shared": [shared("Thomsen1996", "Thomsen1999"), shared("Thomsen1999", "Leal2025")],
        "refitted": {"species": "CO2aq", "a": "Thomsen1999", "b": "Leal2025", "rows": refitted("Thomsen1999", "Leal2025", "CO2aq")},
    }


# ---- the measured tables -------------------------------------------------------------------------------

DATA = {
    "NaCl": ELEC / CASE4 / "constant/experiments/Na-Cl.dat",
    "KCl": ELEC / CASE4 / "constant/experiments/K-Cl.dat",
    "archer298": ELEC / CASE1 / "constant/experiments/archer92_tables9_10_298K.dat",
    "archer323": ELEC / CASE1 / "constant/experiments/archer92_tables9_10_323K.dat",
    "archer373": ELEC / CASE1 / "constant/experiments/archer92_tables9_10_373K.dat",
    "snipes313": ELEC / "pitzer_kcl_temperature_anchor/constant/experiments/snipes1975_kcl_313K.dat",
    "snipes333": ELEC / "pitzer_kcl_temperature_anchor/constant/experiments/snipes1975_kcl_333K.dat",
    "snipes353": ELEC / "pitzer_kcl_temperature_anchor/constant/experiments/snipes1975_kcl_353K.dat",
    "parkerNaCl": ELEC / CASE1 / "constant/experiments/parker1965_phiL_nacl.dat",
    "parkerNaOH": ELEC / CASE2 / "constant/experiments/phiL_25C_parker1965_naoh.dat",
    "archer01": ELEC / "archer01_nacl_cold_to_hot/constant/experiments/archer92_tables9_10.dat",
}


def table(key):
    """Rows of a measured file: columns + data, or the 0 C series of the older Archer file."""
    if key == "archer273":
        block = re.search(r"\bnacl273\s*\((.*?)\)\s*;", bare(DATA["archer01"].read_text()), flags=re.S).group(1)
        return [{k: float(v) for k, v in re.findall(r"(\w+)\s+([-\d.]+);", row)} for row in re.findall(r"\{([^}]*)\}", block)]
    text = bare(DATA[key].read_text())
    cols = re.findall(r"\{\s*name\s+(\w+)", re.search(r"\bcolumns\s*\((.*?)\)\s*;", text, flags=re.S).group(1))
    flat = [float(v) for v in re.search(r"\bdata\s*\((.*?)\)\s*;", text, flags=re.S).group(1).split()]
    return [dict(zip(cols, flat[i:i + len(cols)])) for i in range(0, len(flat), len(cols))]


# ---- the props case ----------------------------------------------------------------------------------------

def props_case(tmp, name, ops, thermo=None, data=()):
    case = tmp / name
    (case / "system").mkdir(parents=True)
    (case / "constant").mkdir()
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "%s";\nverbosity 1;\n' % name)
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    (case / "constant/thermoPhysPropDict").write_text(thermo or (
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( water );\nequilibrium { formulation gammaPhi; "
        "liquid { activityModel ideal; standardState pureLiquid; } vapour { fugacityModel idealGas; } }\n"))
    for key in data:
        shutil.copy(DATA[key], case / "constant" / (key + ".dat"))
    return case


def op(name, model, cation, anion, T, lo, hi, n, check=""):
    return "{ name %s; type ionActivity; model %s; cation %s; anion %s; temperature %.2f; molality { from %.10g; to %.10g; n %d; } %s output { file %s.csv; } }" % (
        name, model, cation, anion, T, lo, hi, n, check, name)


def against(key, bands=""):
    if key == "archer273":
        return 'validation { dataset "constant/archer01.dat"; series nacl273; }'
    return 'validation { dataset "constant/%s.dat"; %s}' % (key, "bands ( %s ); " % bands if bands else "")


def curve(case, name):
    with open(case / (name + ".csv")) as f:
        return [{k: float(v) for k, v in r.items()} for r in csv.DictReader(f)]


def at(points, m):
    p = min(points, key=lambda q: abs(q["m"] - m))
    if abs(p["m"] - m) > 1e-6:
        sys.exit("no point of the grid at %g mol/kg" % m)
    return p


def line_of(log, pattern):
    """The first line of the log that holds `pattern`, as printed."""
    for s in log.splitlines():
        if re.search(pattern, s):
            return s.strip()
    sys.exit("the run no longer prints a line with: %s" % pattern)


def one_salt(tmp):
    T0, ops = 298.15, []
    ions = {"NaCl": ("Na", "Cl"), "KCl": ("K", "Cl")}
    for salt, top in (("NaCl", 6.0), ("KCl", 4.5)):
        for tag, model in MODELS.items():
            ops.append(op("t25_%s_%s" % (salt, tag), model, *ions[salt], T0, 0.05, top, round(top / 0.05), against(salt)))
    for s in ("Thomsen1999", "Leal2025"):
        ops.append(op("t25_NaCl_%s" % s, "extendedUNIQUAC/" + s, "Na", "Cl", T0, 0.05, 6.0, 120, against("NaCl")))
    for salt, temps in HOT.items():
        for T, key in temps:
            lo, hi, n = (0.1, 6.0, 60) if salt == "NaCl" else (1.0, 4.0, 4)
            for tag, model in MODELS.items():
                ops.append(op("hot_%s_%d_%s" % (salt, round(T), tag), model, *ions[salt], T, lo, hi, n, against(key)))
    ops.append(op("naoh", E96, "Na", "OH", T0, 0.0001, 22.3, 224, against("parkerNaOH", "1 6")))
    ops.append(op("nacl", E96, "Na", "Cl", T0, 0.1, 6.0, 60, against("parkerNaCl", "6")))
    case = props_case(tmp, "oneSalt", ops, data=[k for k in DATA])
    res, log = run("choupoProps", case)
    diag = {o["name"]: o["diagnostics"] for o in res["operationResults"]}
    C = lambda name: curve(case, name)

    def compare(name, key):
        """The rows of a measured table with both models on them, and the engine's mean deviations."""
        pts = {t: C("%s_%s" % (name, t)) for t in MODELS}
        rows = []
        for r in table(key):
            row = {"m": r["m"], "gamma": r["gamma"]}
            if "phi" in r:
                row["phi"] = r["phi"]
            for t in MODELS:
                p = at(pts[t], r["m"])
                row[t] = [r6(p["gamma_pm"]), r6(p["phi"])]
            rows.append(row)
        aad = {t: {w: r6(diag["%s_%s" % (name, t)][w + "_AAD_pct"]) for w in ("gamma", "phi") if w + "_AAD_pct" in diag["%s_%s" % (name, t)]} for t in MODELS}
        return {"rows": rows, "aad": aad}

    def spread(a, b):
        return r6(max(abs(100 * (p["gamma_pm"] / q["gamma_pm"] - 1)) for p, q in zip(C(a), C(b))))
    sets25 = [{"set": s, **{k: r6(diag[n][k]) for k in ("gamma_pm_1m", "gamma_pm_3m", "Lphi_1m_Jmol", "gamma_AAD_pct", "phi_AAD_pct")}}
              for s, n in (("Thomsen1996", "t25_NaCl_set"), ("Thomsen1999", "t25_NaCl_Thomsen1999"), ("Leal2025", "t25_NaCl_Leal2025"))]

    def heats(name, key, lo, hi):
        """Measured and model heats of dilution, J/mol, of the rows that the run prints: those between the ends of its grid."""
        section = log.split("L_phi row")[1:]
        rows = [tuple(float(v) for v in re.match(r"\s*m\s+(\S+)\s+measured\s+(\S+)\s+model\s+(\S+)", s).groups()) for s in section]
        want = [r for r in table(key) if lo <= r["m"] <= hi]
        first = 0 if name == "naoh" else len(rows) - len(want)
        mine = rows[first:first + len(want)]
        for (m, meas, _), w in zip(mine, want):
            if abs(m - w["m"]) > 1e-4 * m or abs(meas - CAL * w["phiL"]) > 0.06:
                sys.exit("%s: a row of the log (%g mol/kg, %g J/mol) is not the row of the table" % (name, m, meas))
        return [[w["m"], r6(CAL * w["phiL"]), mod] for (_, _, mod), w in zip(mine, want)]
    bands = [{"aad": r6(diag["naoh"]["Lphi_AAD_band%d_Jmol" % k]), "n": int(diag["naoh"]["Lphi_nMeas_band%d" % k])} for k in range(3)]
    return {
        "at25": {s: compare("t25_" + s, s) for s in ("NaCl", "KCl")},
        "water1m": {t: r6(diag["t25_NaCl_" + t]["aw_1m"]) for t in MODELS},
        "threeSets": {"rows": sets25, "spread1999": spread("t25_NaCl_set", "t25_NaCl_Thomsen1999"), "spread2025": spread("t25_NaCl_set", "t25_NaCl_Leal2025")},
        "hot": {s: [{"T": T, **compare("hot_%s_%d" % (s, round(T)), key)} for T, key in temps] for s, temps in HOT.items()},
        "naoh": {"rows": heats("naoh", "parkerNaOH", 0.0001, 22.3), "bands": bands, "curve": [[float("%.3g" % p["m"]), float("%.4g" % p["Lphi_Jmol"])] for i, p in enumerate(C("naoh")) if i < 12 or i % 4 == 0 or i == 223]},
        "nacl": {"rows": heats("nacl", "parkerNaCl", 0.1, 6.0), "aad": r6(diag["nacl"]["Lphi_AAD_abs_Jmol"]), "at1": r6(diag["nacl"]["Lphi_1m_Jmol"]),
                 "curve": [[float("%.3g" % p["m"]), float("%.4g" % p["Lphi_Jmol"])] for p in C("nacl")]},
    }


def announcements(tmp):
    """One run per state, so that each line of a run belongs to it."""
    def one(name, model, cation, anion, T, m):
        case = props_case(tmp, name, [op("a", model, cation, anion, T, m, m, 2)])
        _, log = run("choupoProps", case)
        said = [s.strip() for s in re.sub(r"<<<Choupo:result-begin>>>.*<<<Choupo:result-end>>>", "", log, flags=re.S).splitlines()
                if re.match(r"\s*\[(?!advisory)[\w-]+\]", s) and re.search(r"outside the set|ABOVE its|BELOW its|above the|no pair", s)]
        p = curve(case, "a")[0]
        return {"T": T, "m": m, "gamma": r6(p["gamma_pm"]), "aw": r6(p["a_w"]), "said": said[0] if said else ""}
    return {
        "beyond": {s: {t: one("b_%s_%s" % (s, t), mod, c, "Cl", BEYOND, 3.0) for t, mod in MODELS.items()} for s, c in (("NaCl", "Na"), ("KCl", "K"))},
        "caustic": one("caustic", E96, "Na", "OH", 298.15, 10.0),
        "lithium": one("lithium", "pitzerHMW", "Li", "Cl", 333.15, 5.0),
    }


# ---- the shipped cases -----------------------------------------------------------------------------------------

def shipped(tmp, case, program):
    to = tmp / Path(case).name
    shutil.copytree(TUT / case, to, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected"))
    res, log = run(program, to)
    return res, log


def cases(tmp):
    P, S = "props/electrolyte/", "steady/"
    d = lambda res: {o["name"]: o["diagnostics"] for o in res["operationResults"]}
    k = lambda res, unit: res["kpis"][unit]
    ols = d(shipped(tmp, P + "olsson01_naoh_high_concentration", "choupoProps")[0])
    flat = {key: v for o in ols.values() for key, v in o.items()}
    est = d(shipped(tmp, P + "enrtl_mixed_nacl_ethanol_esteso", "choupoProps")[0])["esteso"]
    libr, _ = shipped(tmp, P + "libr01_patek_absorption", "choupoProps")
    heater, hlog = shipped(tmp, S + "thermo/euniquac03_nacl_kcl_heater", "choupoSolve")
    h = k(heater, "heater")
    out = {
        "olsson": [[m, r6(flat["Lphi_m%d_T025" % m])] for m in (6, 10, 15, 20)],
        "esteso": {"byWeight": [[w, r6(est["AAD_wt%d_pct" % w])] for w in (0, 20, 40, 60, 70, 80, 90)], "total": r6(est["AAD_total_pct"]), "n": int(est["n_points"])},
        "libr": {"answered": int(d(libr)["isosteres"]["n_points"]), "stopped": int(d(libr)["isosteres"]["n_refused"])},
        "heater": {"case": "euniquac03_nacl_kcl_heater", "Q": r6(h["Q_kW"]), "mixing": r6(h["aqueousReactions_kW"]), "Tin": r6(h["T_in"]), "Tout": r6(h["T_out"]), "line": line_of(hlog, "enthalpy IS included")},
    }
    for name, case in (("eNRTL", "crystalliser06_nacl_antisolvent"), ("Pitzer", "crystalliser12_nacl_pitzer_antisolvent")):
        res, _ = shipped(tmp, S + "crystallisation/" + case, "choupoSolve")
        c = k(res, "cryst")
        out.setdefault("ethanol", {})[name] = {"case": case, "x": r6(c["antisolvent_xfrac"]), "mSat": r6(c["m_sat"]), "gamma": r6(c["gamma_pm_sat"])}
    return out


# ---- the runs that must stop --------------------------------------------------------------------------------------

def stops(tmp):
    heater = TUT / "steady/thermo/euniquac03_nacl_kcl_heater"

    def fatal(name, program, case):
        rc, log = launch(program, case)
        if rc == 0:
            sys.exit("the case `%s` was meant to stop and it ran" % name)
        return re.sub(r"^.*?(?:fatal error|ERROR):\s*", "", line_of(log, r"fatal error:|^ERROR:"))

    def props(name, ops, thermo=None):
        return fatal(name, "choupoProps", props_case(tmp, "stop_" + name, ops, thermo))

    def edited(name, old="", new="", chemistry=""):
        case = tmp / ("stop_" + name)
        shutil.copytree(heater, case)
        path = case / "constant/thermoPhysPropDict"
        text = path.read_text()
        if old not in text:
            sys.exit("euniquac03_nacl_kcl_heater no longer reads `%s`" % old)
        path.write_text(text.replace(old, new))
        if chemistry:
            (case / "constant/chemistryDict").write_text(chemistry)
        return fatal(name, "choupoSolve", case)
    pitzer = "{ name a; type pitzerActivity; cation Al; anion SO4; temperature 298.15; molality { from 1; to 1; n 2; } output { file a.csv; } }"
    package = "{ name a; type electrolyteActivity; temperature 298.15; molality { from 1; to 1; n 2; } output { file a.csv; } }"
    enrtl = ("recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( water MgSO4 );\nequilibrium { formulation electrolyteGammaPhi; "
             "aqueous { activityModel { model eNRTL; } compositionBasis molality; } vapour { fugacityModel idealGas; } }\n")
    return {
        "ionOutside": props("ionOutside", [op("a", E96, "Li", "Cl", 298.15, 1.0, 1.0, 2)]),
        "solid": edited("solid", chemistry="recordType chemistrySystem;\nschemaVersion 1;\nequilibria { solidPhases ( halite ); }\n"),
        "solvent": edited("solvent", "set Thomsen1996; }", "set Thomsen1996; molecular NRTL; }"),
        "pitzerPair": props("pitzerPair", [pitzer]),
        "multiIonPair": props("multiIonPair", [op("a", "pitzerHMW", "Al", "SO4", 298.15, 1.0, 1.0, 2)]),
        "enrtlPair": props("enrtlPair", [package], enrtl),
    }


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1049_"))
    try:
        return {"_comment": "RECORDED native runs and records by bin/curate/c1049_ruler_rows.py; --check re-runs. Do not edit.",
                **records(), **one_salt(tmp), **announcements(tmp), **cases(tmp), "stops": stops(tmp)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def pack(value, depth=0):
    """JSON with every innermost list or object on one line."""
    flat = json.dumps(value, ensure_ascii=False)
    if not isinstance(value, (dict, list)) or len(flat) < 150:
        return flat
    pad = " " * (depth + 1)
    items = ([json.dumps(k) + ": " + pack(v, depth + 1) for k, v in value.items()] if isinstance(value, dict) else [pack(v, depth + 1) for v in value])
    a, b = "{}" if isinstance(value, dict) else "[]"
    return a + "\n" + ",\n".join(pad + s for s in items) + "\n" + " " * depth + b


def main(argv):
    text = pack(build()) + "\n"
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1049_ruler_rows: %s is stale; run bin/curate/c1049_ruler_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
