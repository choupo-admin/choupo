#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c629_titration_rows -- writes gui/src/ui/methods/titrationCurveTable.json from native runs.

The chapter `titration-curve` (BACKLOG C629, slice S5) reads here every number
that the engine gives it.  Every case is a copy in a temporary folder.

ONE HOME PER WATER.  The curves (0.10 eq/kg of acid) are runs of the BENCH,
`choupoProps` with `type speciate` on the trees of four shipped cases; the plant
waters (18 t/h) are runs of the dosing UNIT, `choupoSolve` with `reagentDoser`
or `mixer`.  No water is taken from both: the bench trees with chloride carry
an ion pair for HCl that the flowsheet package does not have.

  records    logK25 and dH of the equilibria, read from the cases' own records
  shipped    titrate01, doser01, doser02 and neutralisation01 as they ship
  sameWater  the one water run on both homes, to state their difference: the feed
             of neutralisation01 (1 kmol/h of HCl in 1000 kmol/h of water) on the
             bench tree with the ion pair and in the flowsheet package without it
  forward    pH solved against the caustic added: HCl, acetic, phosphoric and
             citric acid, each holding 0.10 eq/kg (`pH solve;`)
  inverse    the dose solved for a target pH every 0.1 unit (`titrant { Na 1; }`);
             `beta` is the centered difference of the doses of the two neighbors
             and `tenth` the dose minus that of the target 0.1 lower: both are
             differences that THIS recorder states, on twelve digits
  error      the pH solved when the dose for a target is wrong by a known part;
             the acid 1 % low or high at the right dose; three stages on HCl
  charge     net charge of the acetic water at a GIVEN pH against sodium added:
             sum of z m over the species table of the run, the charges read in
             constant/species (the run publishes no net charge without a titrant)
  reagents   sodium carbonate into dilute HCl, carbon dioxide and HCl into dilute
             caustic (closed liquid, tree of bjerrum01)
  heat       isothermal and adiabatic mixers: HCl or acetic acid with caustic
             (copies of neutralisation01), acetic acid with ammonia (doser01 with
             its unit replaced by a mixer); the reaction heats that the run lists
  unit       a `reagentDoser` written into neutralisation01 (4 wt % caustic into
             1 kmol/h of HCl, of acetic acid, of both) and into the water of
             doser01 (ammonia and caustic at 0.5 wt %, targets 4 to 11), the
             caustic strength from 0.5 to 25 wt %, and three refused runs

  python3 bin/curate/c629_titration_rows.py            write the table
  python3 bin/curate/c629_titration_rows.py --check    refuse a stale table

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
BENCH = ROOT / "tutorials/props/electrolyte"
FLOW = ROOT / "tutorials/steady/flowsheets"
OUT = ROOT / "gui/src/ui/methods/titrationCurveTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
ACETIC, LADDERS, CITRIC, CARBONATE = "titrate01_acetic_to_pH", "inorganicLadders01_goldberg", "citricAcid01_speciation", "bjerrum01_carbonate_pH"
DOSER1, DOSER2, NEUTRAL = "doser01_acetic_ammonia_pH", "doser02_acetic_koh", "neutralisation01_hcl_naoh_heat"
C = 0.10                      # equivalents of acid per kg of water in every bench water
C3 = C / 3                    # mol/kg of a three-proton acid with the same equivalents
WATER = {"hcl": (LADDERS, "Cl", C), "acetic": (ACETIC, "Acetate", C), "phosphoric": (LADDERS, "PO4", C3), "citric": (CITRIC, "H3Cit", C3)}
STOICH = "totalsBasis stoichiometric;"
ERRORS = (-0.10, -0.01, -0.001, -0.0001, 0.0, 0.0001, 0.001, 0.01, 0.10)
PARKER_J_PER_MOL = 13345 * 4.184           # Parker 1965, NSRDS-NBS 2, p. 1 (the anchor row of neutralisation01)


def r7(v):
    return float("%.7g" % v)


def r12(v):
    return float("%.12g" % v)


def r2e(v):
    return float("%.1e" % abs(v))


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def result(text):
    return json.loads(text[text.rindex(BEGIN) + len(BEGIN):text.rindex(END)])


# ---- the bench ------------------------------------------------------------------------------------------

def bench(tree, ops, tables=False):
    """ops: (name, body) pairs of one propsDict.  Returns {name: diagnostics} and, if asked, the species table of each."""
    tmp = Path(tempfile.mkdtemp(prefix="c629_"))
    try:
        case = tmp / tree
        shutil.copytree(BENCH / tree, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "*.csv"))
        body = "".join("    { name %s; type speciate; activityModel davies; %s output { file %s.csv; } }\n" % (n, b, n) for n, b in ops)
        (case / "system/propsDict").write_text("operations\n(\n%s);\n" % body)
        p = subprocess.run([str(binary("choupoProps")), str(case)], env=ENV, capture_output=True, text=True, errors="replace")
        if p.returncode != 0:
            sys.exit("speciate failed in %s (rc %d): %s" % (tree, p.returncode, (p.stdout + p.stderr)[-800:]))
        got = {o["name"]: o["diagnostics"] for o in result(p.stdout)["operationResults"]}
        if not tables:
            return got
        charge = {}
        for f in (case / "constant/species").glob("*.dat"):
            m = re.search(r"^charge\s+([+-]?\d+)\s*;", f.read_text(), flags=re.M)
            if m:
                charge[f.stem] = int(m.group(1))
        for f in (case / "constant/chemistry").glob("*.dat"):
            for m in re.finditer(r"^species\s+(\w+);.*?\bz\s+([+-]?\d+)\s*;", re.sub(r"//.*", "", f.read_text()), flags=re.M):
                charge[m.group(1)] = int(m.group(2))
        rows = {}
        for n, _ in ops:
            with open(case / ("%s.csv" % n)) as f:
                rows[n] = list(csv.DictReader(f))
        return got, rows, charge
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def totals(key, na=None, acid=None):
    tree, name, c = WATER[key]
    text = "analyticalTotals { %s %.12g mol/kg; %s} %s" % (name, c if acid is None else acid, "" if na is None else "Na %.12g mol/kg; " % na, STOICH)
    return text


def records():
    """logK25 and dH of every equilibrium a section quotes, from the cases' own records."""
    def read(path):
        t = re.sub(r"//.*", "", path.read_text())
        m = re.search(r"species\s+(\w+);.*?logK25\s+(-?[\d.]+);\s*dH\s+(-?[\d.]+);", t, flags=re.S)
        return float(m.group(2)), float(m.group(3))
    lad, cit, car = BENCH / LADDERS / "constant/chemistry", BENCH / CITRIC / "constant/chemistry", BENCH / CARBONATE / "constant/chemistry"
    hac = read(BENCH / ACETIC / "constant/chemistry/HAc-formation.dat")
    h3, h2, h1 = (read(lad / ("%s-formation.dat" % s))[0] for s in ("H3PO4aq", "H2PO4", "HPO4"))
    c1, c2, c3 = (read(cit / ("%s-formation.dat" % s))[0] for s in ("H2Cit", "HCit", "Cit"))
    nh = read(FLOW / DOSER1 / "constant/chemistry/NH3aq-formation.dat")
    co2, co3 = read(car / "CO2aq-formation.dat")[0], read(car / "CO3-formation.dat")[0]
    return {
        "pKacetic": hac[0], "dHaceticFormation": hac[1],
        "pKphosphoric": [r7(h3 - h2), r7(h2 - h1), r7(h1)],
        "pKcitric": [r7(-c1), r7(c1 - c2), r7(c2 - c3)],
        "pKammonium": -nh[0], "dHammonium": nh[1],
        "pKcarbonic": [co2, -co3],
        "pKw25": -read(lad / "water-dissociation.dat")[0],
        "logKpairHCl": read(lad / "HClaq-formation.dat")[0],
    }


XS = [0, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.095, 0.098, 0.099, 0.0995, 0.0999, 0.09999, 0.1, 0.1001, 0.1005, 0.101, 0.102, 0.105, 0.11, 0.12, 0.13, 0.15]
R_PHOS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.98, 0.99, 1.0, 1.01, 1.02, 1.05, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.95, 1.98, 1.99, 2.0, 2.01, 2.02, 2.05, 2.1, 2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.5, 4.0, 4.5]
R_CIT = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 2.75, 2.9, 2.95, 2.98, 2.99, 3.0, 3.01, 3.02, 3.05, 3.1, 3.25, 3.5, 4.0, 4.5]


def forward():
    out = {}
    got = bench(LADDERS, [("h%d" % i, totals("hcl", x) + " pH solve; diagSpecies ( HClaq );") for i, x in enumerate(XS)])
    out["hcl"] = [{"x": x, "pH": r7(got["h%d" % i]["pH"]), "I": r7(got["h%d" % i]["I"]), "pair": r7(got["h%d" % i]["m_HClaq"])} for i, x in enumerate(XS)]
    got = bench(ACETIC, [("a%d" % i, totals("acetic", x) + " pH solve; diagSpecies ( HAc Acetate );") for i, x in enumerate(XS)])
    out["acetic"] = [{"x": x, "pH": r7(got["a%d" % i]["pH"]), "I": r7(got["a%d" % i]["I"]), "acid": r7(got["a%d" % i]["m_HAc"]), "ion": r7(got["a%d" % i]["m_Acetate"])} for i, x in enumerate(XS)]
    got = bench(LADDERS, [("p%d" % i, totals("phosphoric", C3 * r) + " pH solve;") for i, r in enumerate(R_PHOS)])
    out["phosphoric"] = [{"r": r, "pH": r7(got["p%d" % i]["pH"]), "I": r7(got["p%d" % i]["I"])} for i, r in enumerate(R_PHOS)]
    got = bench(CITRIC, [("c%d" % i, totals("citric", C3 * r) + " pH solve;") for i, r in enumerate(R_CIT)])
    out["citric"] = [{"r": r, "pH": r7(got["c%d" % i]["pH"]), "I": r7(got["c%d" % i]["I"])} for i, r in enumerate(R_CIT)]
    return out


def grid(lo, hi=12.5):
    return [round(lo + 0.1 * i, 1) for i in range(int(round((hi - lo) / 0.1)) + 1)]


def inverse(key, lo):
    tg = grid(lo)
    got = bench(WATER[key][0], [("t%d" % i, totals(key) + " pH %.4g; titrant { Na 1; }" % t) for i, t in enumerate(tg)])
    d = [got["t%d" % i] for i in range(len(tg))]
    rows = []
    for i, t in enumerate(tg):
        row = {"pH": t, "dose": r12(d[i]["dose"]), "eq": r7(d[i]["eq_per_mol"]), "I": r7(d[i]["I"])}
        if i > 0:
            row["tenth"] = r7(d[i]["dose"] - d[i - 1]["dose"])
        if 0 < i < len(tg) - 1:
            row["beta"] = r7((d[i + 1]["dose"] - d[i - 1]["dose"]) / 0.2)
        rows.append(row)
    worst = max(range(len(tg)), key=lambda i: abs(d[i]["pH_residual"]))
    return {"pHBefore": r7(d[0]["pH_before"]), "chargeBefore": r7(d[0]["chargeNet_before"]), "residualMax": r2e(d[worst]["pH_residual"]), "residualAt": tg[worst], "rows": rows}


def dose_at(inv, key, t):
    return next(r["dose"] for r in inv[key]["rows"] if abs(r["pH"] - t) < 1e-9)


def errors(inv):
    out = {"errors": list(ERRORS)}
    for key, t in (("hcl", 7.0), ("acetic", 7.0), ("phosphoric", 7.0), ("acetic", 5.0)):
        x0 = dose_at(inv, key, t)
        got = bench(WATER[key][0], [("e%d" % i, totals(key, x0 * (1 + e)) + " pH solve;") for i, e in enumerate(ERRORS)])
        out["%s%d" % (key, t)] = {"target": t, "dose": x0, "pH": [r7(got["e%d" % i]["pH"]) for i in range(len(ERRORS))]}
    feed = {}
    for key in ("hcl", "acetic", "phosphoric"):
        x0, c = dose_at(inv, key, 7.0), WATER[key][2]
        got = bench(WATER[key][0], [("f%d" % i, totals(key, x0, c * (1 + e)) + " pH solve;") for i, e in enumerate((-0.01, 0.01))])
        feed[key] = {"low": r7(got["f0"]["pH"]), "high": r7(got["f1"]["pH"])}
    out["feed"] = feed
    return out


def stages(inv):
    """Three stages on the HCl water: each receives what the stage before was meant to deliver, and its own dose is wrong by 1 % or 10 %."""
    marks = [inv["hcl"]["pHBefore"], 3.0, 5.0, 7.0]
    x = [0.0] + [dose_at(inv, "hcl", t) for t in marks[1:]]
    parts = (-0.10, -0.01, 0.01, 0.10)
    ops = [("s%d_%d" % (k, j), totals("hcl", x[k] + (x[k + 1] - x[k]) * (1 + e)) + " pH solve;") for k in range(3) for j, e in enumerate(parts)]
    got = bench(LADDERS, ops)
    rows = []
    for k in range(3):
        v = [r7(got["s%d_%d" % (k, j)]["pH"]) for j in range(4)]
        rows.append({"from": marks[k], "to": marks[k + 1], "dose": r12(x[k + 1] - x[k]), "share": r7((x[k + 1] - x[k]) / x[3]), "low10": v[0], "low1": v[1], "high1": v[2], "high10": v[3]})
    return rows


def charge(doses):
    """Q(x) at three given pH: the line that the inverse law roots."""
    xs = sorted([0.0, 0.02, 0.04, 0.06, 0.08, 0.09, 0.10, 0.12] + list(doses.values()))
    out = {"x": [r12(x) for x in xs], "lines": []}
    for name, ph in (("to_half", 4.671), ("to_pH6", 6.0), ("to_pH8", 8.0)):
        ops = [("q%d" % i, "analyticalTotals { Acetate %.12g mol/kg; Na %.12g mol/kg; } %s pH %g;" % (C, max(x, 1e-12), STOICH, ph)) for i, x in enumerate(xs)]
        _, rows, z = bench(ACETIC, ops, tables=True)
        q = [sum(z[r["species"]] * float(r["molality"]) for r in rows["q%d" % i]) for i in range(len(xs))]
        out["lines"].append({"id": name, "pH": ph, "root": r12(doses[name]), "Q": [r7(v) if abs(v) > 5e-8 else 0.0 for v in q]})
    return out


def reagents():
    car = [3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.3, 8.5, 9.0, 9.5, 10.0, 10.5]
    gas = [11.5, 11.0, 10.5, 10.0, 9.5, 9.0, 8.5, 8.3, 8.0, 7.5, 7.0, 6.5, 6.0, 5.5, 5.0]
    acid = [11.0, 10.0, 9.0, 8.0, 7.0, 6.0]
    ops = [("s%d" % i, "analyticalTotals { Cl 0.01 mol/kg; } %s pH %.4g; titrant { Na 2; HCO3 1; } maximumDose 5 mol/kg;" % (STOICH, t)) for i, t in enumerate(car)]
    ops += [("g%d" % i, "analyticalTotals { Na 0.01 mol/kg; } %s pH %.4g; titrant { HCO3 1; } maximumDose 5 mol/kg;" % (STOICH, t)) for i, t in enumerate(gas)]
    ops += [("k%d" % i, "analyticalTotals { Na 0.01 mol/kg; } %s pH %.4g; titrant { Cl 1; }" % (STOICH, t)) for i, t in enumerate(acid)]
    got = bench(CARBONATE, ops)
    row = lambda d, t: {"pH": t, "perMole": r12(d["dose"] / 0.01), "eq": r7(d["eq_per_mol"])}
    return {
        "molality": 0.01, "acidBefore": r7(got["s0"]["pH_before"]), "baseBefore": r7(got["g0"]["pH_before"]),
        "carbonate": [row(got["s%d" % i], t) for i, t in enumerate(car)],
        "co2": [row(got["g%d" % i], t) for i, t in enumerate(gas)],
        "hcl": [row(got["k%d" % i], t) for i, t in enumerate(acid)],
    }


def shipped_bench():
    tmp = Path(tempfile.mkdtemp(prefix="c629_"))
    try:
        case = tmp / ACETIC
        shutil.copytree(BENCH / ACETIC, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "*.csv"))
        p = subprocess.run([str(binary("choupoProps")), str(case)], env=ENV, capture_output=True, text=True, errors="replace")
        if p.returncode != 0:
            sys.exit("titrate01 failed (rc %d): %s" % (p.returncode, (p.stdout + p.stderr)[-600:]))
        got = {o["name"]: o["diagnostics"] for o in result(p.stdout)["operationResults"]}
        return {n: {"dose": r12(d["dose"]), "eq": r7(d["eq_per_mol"]), "pHBefore": r7(d["pH_before"]), "chargeBefore": r7(d["chargeNet_before"]), "residual": r2e(d["pH_residual"]),
                    "acid": r7(d["m_HAc"]), "ion": r7(d["m_Acetate"])} for n, d in got.items()}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- the units ------------------------------------------------------------------------------------------

DOSER = """units
(
    {
        name        dose01;
        type        reagentDoser;
        in          acidFeed;
        outputs     ( adjusted  base );
        supplies    ( base );
        operation
        {
            pH            %g;
            titrant { massComposition { %s %g;  water %g; }  T 298.15 K; }
            maximumDose   %g kg/kg;
        }
    }
);
"""
MIXER = "units\n(\n    { name mix01; type mixer; inputs ( acidFeed base ); outputs ( adjusted ); operation { %s } }\n);\n"


def state(path, flows, t=298.15):
    body = "".join("    %s %.12g kmol/h;\n" % kv for kv in flows.items())
    path.write_text("componentMolarFlows\n{\n%s}\nT %.6g K;\nP 101325 Pa;\n" % (body, t))


def solve(job):
    """One flowsheet: (tag, shipped case, function that edits the copy).  Returns the result, the log and the refusal's words."""
    tag, name, edit = job
    tmp = Path(tempfile.mkdtemp(prefix="c629_"))
    try:
        case = tmp / name
        shutil.copytree(FLOW / name, case, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        if edit:
            edit(case)
        p = subprocess.run([str(binary("choupoSolve")), str(case)], env=ENV, capture_output=True, text=True, errors="replace")
        log = p.stdout + p.stderr
        if p.returncode != 0:
            m = re.search(r"RUN_REFUSED\): ([^\n]*)", log)
            return tag, None, log, re.sub(r"\s*->\s*/\S*$", "", m.group(1) if m else log[-600:])
        return tag, result(p.stdout), log, None
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def with_doser(reagent, target, w, bound, feed):
    def edit(case):
        (case / "system/flowsheetDict").write_text(DOSER % (target, reagent, w, 1 - w, bound))
        state(case / "0/acidFeed", feed)
    return edit


def ammonia_doser(target, w, bound):
    def edit(case):
        f = case / "system/flowsheetDict"
        t = f.read_text()
        for old, new in ((r"pH\s+6\.0;", "pH            %g;" % target), (r"massComposition \{ NH3 0\.005;\s+water 0\.995; \}", "massComposition { NH3 %g;  water %g; }" % (w, 1 - w)),
                         (r"maximumDose\s+0\.05 kg/kg;", "maximumDose   %g kg/kg;" % bound)):
            t, n = re.subn(old, new, t)
            if n != 1:
                sys.exit("doser01: `%s` left its flowsheetDict" % old)
        f.write_text(t)
    return edit


def with_mixer(acid, base, isothermal=True):
    def edit(case):
        if case.name == DOSER1:
            (case / "system/flowsheetDict").write_text(MIXER % ("T 298.15 K;" if isothermal else ""))
            (case / "0/ammoniaDose").unlink()
        elif not isothermal:
            f = case / "system/flowsheetDict"
            t = f.read_text()
            if t.count("operation   { T 298.15 K; }") != 1:
                sys.exit("neutralisation01: the mixer's temperature left its flowsheetDict")
            f.write_text(t.replace("operation   { T 298.15 K; }", "operation   { }"))
        state(case / "0/acidFeed", dict(acid, water=1000.0))
        state(case / "0/base", dict(base, water=1000.0))
    return edit


def mol_h(res, stream, comp):
    s = res["streams"][stream]
    return s["F"] * 3600 * s["composition"][comp]


def closure(res):
    """Percent by which the mass verdict misses 100 and the element verdict misses 0 (the run prints the second as a deviation)."""
    worst = 0.0
    for v in res["verdicts"]:
        if v["law"] in ("mass", "elements"):
            if v["verdict"] != "HOLDS":
                sys.exit("a %s balance no longer holds: %s" % (v["law"], v["value"]))
            value = float(v["value"].split()[0])
            worst = max(worst, abs(value - 100) if v["law"] == "mass" else abs(value))
    return worst


def doser_row(res, target, reagent, stream, acid_kmol_h):
    k = res["kpis"]["dose01"]
    moles = mol_h(res, stream, reagent)
    return {"pH": target, "dose": r12(k["dose_kg_h"]), "moles": r12(moles), "perMole": r7(moles / acid_kmol_h), "eq": r7(k["eq_per_mol"]), "tOut": r7(k["T_out"]), "heat": r7(k["aqueousReactions_kW"])}


def heats_of(log):
    """The reaction heats that the run lists [kJ/mol], by species."""
    return {m.group(1): float(m.group(2)) for m in re.finditer(r"^\[reaction heats\]\s+(\w+)\s+.*?\s(-?[\d.]+) kJ/mol", log, flags=re.M)}


def block_of(log):
    keep = ("target pH", "inlet '", "titrant  ", "at the target pH", "the titrant supplies", "dose  ", "= 0.", "T_out")
    lines, on = [], False
    for l in log.splitlines():
        if l.startswith("[reagentDoser"):
            on = True
        elif on and l.startswith("<<<"):
            break
        if on and any(k in l for k in keep):
            lines.append(re.sub(r"\s+$", "", l))
    return lines


HCL_T = [2.0, 3.0, 4.0, 5.0, 6.0, 6.9, 7.0, 7.1, 8.0, 9.0, 10.0]
ACID_T = [4.0, 5.0, 6.0, 7.0, 8.0, 9.0]
TRIM_T = [4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.25, 8.5, 8.75, 9.0, 9.25, 9.5, 9.75, 10.0, 10.5, 11.0]
STRENGTH = [0.005, 0.01, 0.02, 0.04, 0.10, 0.25]
TRIM_ACID = 0.09              # kmol/h of acetic acid in the water of doser01
SALT = [1.0, 5.0, 10.0]


def units():
    jobs = [(("shipped", n), n, None) for n in (DOSER1, DOSER2, NEUTRAL)]
    jobs += [(("hcl", t), NEUTRAL, with_doser("NaOH", t, 0.04, 1.0, {"HCl": 1.0, "water": 1000.0})) for t in HCL_T]
    jobs += [(("acetic", t), NEUTRAL, with_doser("NaOH", t, 0.04, 1.0, {"aceticAcid": 1.0, "water": 1000.0})) for t in ACID_T]
    jobs += [(("mixed", t), NEUTRAL, with_doser("NaOH", t, 0.04, 1.0, {"HCl": 0.5, "aceticAcid": 0.5, "water": 1000.0})) for t in ACID_T]
    jobs += [(("nh3", t), DOSER1, ammonia_doser(t, 0.005, 5.0)) for t in TRIM_T]
    jobs += [(("naoh", t), NEUTRAL, with_doser("NaOH", t, 0.005, 5.0, {"aceticAcid": TRIM_ACID, "water": 1000.0})) for t in TRIM_T]
    jobs += [(("strength", w), NEUTRAL, with_doser("NaOH", 6.0, w, 5.0, {"aceticAcid": TRIM_ACID, "water": 1000.0})) for w in STRENGTH]
    jobs += [(("refused", i), DOSER1, ammonia_doser(t, 0.005, b)) for i, (t, b) in enumerate(((3.0, 0.05), (10.0, 0.05), (6.0, 0.01)))]
    jobs += [(("heat", "strong"), NEUTRAL, with_mixer({"HCl": 1.0}, {"NaOH": 1.0})), (("heat", "weakAcid"), NEUTRAL, with_mixer({"aceticAcid": 1.0}, {"NaOH": 1.0})),
             (("heat", "weakBase"), DOSER1, with_mixer({"aceticAcid": 1.0}, {"NH3": 1.0}))]
    jobs += [(("warm", n), NEUTRAL, with_mixer({"HCl": n}, {"NaOH": n}, isothermal=False)) for n in SALT]
    jobs += [(("cooled", n), NEUTRAL, with_mixer({"HCl": n}, {"NaOH": n})) for n in SALT[1:]]
    with ThreadPoolExecutor(2) as pool:
        got = {tag: (res, log, words) for tag, res, log, words in pool.map(solve, jobs)}
    failed = sorted(str(tag) for tag, (res, _, _) in got.items() if res is None and tag[0] != "refused")
    if failed or any(got[("refused", i)][0] is not None for i in range(3)):
        sys.exit("runs that changed their verdict: %s; the text of the chapter names the three refusals" % (failed or "a refused run now passes"))
    worst = max(closure(res) for res, _, _ in got.values() if res is not None)

    def sweep(tag, targets, reagent, stream, acid):
        first = got[(tag, targets[0])][0]
        return {"pHIn": r7(first["kpis"]["dose01"]["pH_in"]), "feed": r7(first["streams"]["acidFeed"]["F_mass"] * 3600),
                "rows": [doser_row(got[(tag, t)][0], t, reagent, stream, acid) for t in targets]}

    def mixer(tag):
        res, log, _ = got[tag]
        s = res["streams"]["adjusted"]
        return {"Q": r7(res["kpis"]["mix01"].get("Q_kW", 0.0)), "pH": r7(s["speciation"]["pH"]), "T": r7(s["T"]), "mass": r7(s["F_mass"]),
                "water": r7(s["F"] * 3600 * s["composition"]["water"] * res["componentMolarMass"]["water"])}

    def free(res, t):
        """Free H+ and OH- that leave with the dosed water, mol/h."""
        flows = res["streams"]["adjusted"]["speciation"]["flows"]
        return {"pH": t, "H": r7(flows["H"] * 3.6e6), "OH": r7(flows["OH"] * 3.6e6)}

    d1, log1, _ = got[("shipped", DOSER1)]
    d2 = got[("shipped", DOSER2)][0]
    n1 = got[("shipped", NEUTRAL)][0]
    k1, k2 = d1["kpis"]["dose01"], d2["kpis"]["dose01"]
    hcl7 = got[("hcl", 7.0)][0]
    out_water = hcl7["streams"]["adjusted"]
    heats = dict(heats_of(got[("heat", "strong")][1]), **heats_of(got[("heat", "weakBase")][1]))
    return {
        "shipped": {
            "doser01": {"pHIn": r7(k1["pH_in"]), "dose": r7(k1["dose_kg_h"]), "moles": r7(mol_h(d1, "ammoniaDose", "NH3")), "eq": r7(k1["eq_per_mol"]), "eqPerHour": r7(k1["dose_eq_h"]), "tOut": r7(k1["T_out"]),
                        "heat": r7(k1["aqueousReactions_kW"]), "pHOut": r7(k1["pH_out"]), "perKg": r7(k1["dose_per_kg_inlet"]), "feed": r7(d1["streams"]["acidFeed"]["F_mass"] * 3600), "acid": TRIM_ACID, "block": block_of(log1)},
            "doser02": {"pHIn": r7(k2["pH_in"]), "dose": r7(k2["dose_kg_h"]), "tOut": r7(k2["T_out"]), "heat": r7(k2["aqueousReactions_kW"]), "feed": r7(d2["streams"]["acidFeed"]["F_mass"] * 3600), "tIn": r7(d2["streams"]["acidFeed"]["T"])},
            "neutralisation01": {"Q": r7(n1["kpis"]["mix01"]["Q_kW"]), "pH": r7(n1["streams"]["adjusted"]["speciation"]["pH"]), "pHAcid": r7(n1["streams"]["acidFeed"]["speciation"]["pH"]), "anchor": r7(PARKER_J_PER_MOL)},
        },
        "heat": {
            "listed": {"water": heats["OH"], "aceticFormation": heats["HAc"], "ammonium": heats["NH3aq"]},
            "strong": mixer(("heat", "strong")), "weakAcid": mixer(("heat", "weakAcid")), "weakBase": mixer(("heat", "weakBase")),
            "warm": [dict(salt=n, **mixer(("warm", n))) for n in SALT], "cooled": [dict(salt=n, **mixer(("cooled", n))) for n in SALT[1:]],
        },
        "unit": {
            "strength": 0.04, "closureWorstPercent": r2e(worst),
            "hcl": dict(sweep("hcl", HCL_T, "NaOH", "base", 1.0), free=[free(got[("hcl", t)][0], t) for t in (6.0, 9.0)], waterOut=r7(out_water["F"] * 3600 * out_water["composition"]["water"] * hcl7["componentMolarMass"]["water"]),
                        molarMassNaOH=hcl7["componentMolarMass"]["NaOH"]),
            "acetic": sweep("acetic", ACID_T, "NaOH", "base", 1.0), "mixed": sweep("mixed", ACID_T, "NaOH", "base", 1.0),
            "trim": {"acid": TRIM_ACID, "strength": 0.005, "nh3": sweep("nh3", TRIM_T, "NH3", "ammoniaDose", TRIM_ACID), "naoh": sweep("naoh", TRIM_T, "NaOH", "base", TRIM_ACID)},
            "strengths": [dict(w=w, **doser_row(got[("strength", w)][0], 6.0, "NaOH", "base", TRIM_ACID)) for w in STRENGTH],
            "stopped": [{"pH": t, "bound": b, "words": got[("refused", i)][2]} for i, (t, b) in enumerate(((3.0, 0.05), (10.0, 0.05), (6.0, 0.01)))],
        },
    }


# ---- the table ------------------------------------------------------------------------------------------

def build():
    ship = shipped_bench()
    inv = {"hcl": inverse("hcl", 1.2), "acetic": inverse("acetic", 3.0), "phosphoric": inverse("phosphoric", 2.0)}
    u = units()
    m = TRIM_ACID / (1000 * 0.01801528)
    still = bench(ACETIC, [("b", "analyticalTotals { Acetate %.10g mol/kg; } %s pH 6; titrant { Na 1; }" % (m, STOICH))])["b"]
    u["shipped"]["titrate01"] = ship
    feed = 1.0 / (1000 * 0.01801528)
    pair = bench(LADDERS, [("e", "analyticalTotals { Cl %.10g mol/kg; } %s pH solve; diagSpecies ( HClaq );" % (feed, STOICH))])["e"]
    u["unit"]["sameWater"] = {"molality": r7(feed), "bench": r7(pair["pH"]), "paired": r7(pair["m_HClaq"]), "unit": u["shipped"]["neutralisation01"]["pHAcid"]}
    u["unit"]["benchPerMole"] = r7(still["dose"] / m)
    return {
        "_comment": "RECORDED native runs by bin/curate/c629_titration_rows.py; --check re-runs. Do not edit.",
        "C": C, "C3": r12(C3), "T": 298.15, "records": records(), "shipped": u["shipped"],
        "forward": forward(), "inverse": inv, "error": errors(inv), "stages": stages(inv),
        "charge": charge({n: ship[n]["dose"] for n in ("to_half", "to_pH6", "to_pH8")}), "reagents": reagents(),
        "heat": u["heat"], "unit": u["unit"],
    }


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    text = re.sub(r"\[\s+([^{}\[\]]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c629_titration_rows: %s is stale; run bin/curate/c629_titration_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
