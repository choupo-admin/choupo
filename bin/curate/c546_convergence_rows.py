#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c546_convergence_rows -- writes gui/src/ui/methods/columnConvergenceTable.json from native runs.

The chapter `column-convergence` (BACKLOG C546) reads here every number that the
engine gives it.  Each run is a copy of a shipped column in
tutorials/steady/distillation with the model word, the stages, the distillate
rate, one solver word or a declared starting profile changed:

  models    column02 (benzene / toluene, 15 stages) under its three models
  small     the same column cut to 3 stages: every iterate, every residual row
  sweep     column22 (toluene / n-hexadecane, 20 stages) for twelve distillate
            rates: the attempts, their iterations, the final temperatures
  stall     column22 as shipped: the 81 iterates of the first attempt and the
            iterates of the retry that converges
  starts    the first solve of column22 from a start that already has a front: the
            thermodynamic profile (the word `seed thermodynamic;`, or the retry of
            the sweep) or the converged profile of another distillate rate;
            `front0` and `front1` are the places of the front at the start and in
            the answer, in stages; `total` counts the whole run
  other     column22 with the march on request and without the line search, and
            sweepFloor, the same column by the bubble-point method
  shorter   column25 (12 stages) for five distillate rates; its four attempts
  full      column30's column under fullMESH at three distillate rates
  liquids   column29 (refused) and column29b (two liquids declared)
  jacobian  column03 with the analytic and with the numerical Jacobian

THE ITERATES COME FROM A DEBUGGING HOOK.  With CHOUPO_COLUMN_FREEZE=<dir> the
engine writes one file per Newton solve, <dir>/<unit>/solveNNNNN_<rung>.txt, with
the unknowns and the residual rows of every iteration as hexadecimal floats
(src/unitOperations/distillation/ColumnWork.H).  Nobody promises that file: if it
is missing or its layout changed, this script stops and says so.  Layout read
here, stage by stage: x of all components but the last and T; rows, the component
balances over the feed and Sum(y) - 1.  Under fullMESH, two more: V and L.

  python3 bin/curate/c546_convergence_rows.py            write the table
  python3 bin/curate/c546_convergence_rows.py --check    refuse a stale table

WHAT --check COMPARES.  Iteration counts depend on the last bits of the
arithmetic, so they may differ by 2 from the stored ones, and the march's steps
by 5 %.  Two histories are compared over their common length, a norm within 5 %
while it is above 1e-6 and within a factor 3 below (a floor is made of rounding).
Everything else agrees to 1e-4.  Which attempt answers and which run fails must be the
same: the text of the chapter names them.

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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASES = ROOT / "tutorials/steady/distillation"
PSAT = ROOT / "tutorials/props/compare/compare_psat_ambrose_walton"
OUT = ROOT / "gui/src/ui/methods/columnConvergenceTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
C02, C03, C22, C25 = "column02_simultaneous", "column03_azeotrope_mesh", "column22_wide_boiling_retry", "column25_near_singular_spec_refusal"
C29, C29B, C30 = "column29_refused_two_liquids", "column29b_two_liquid_stages", "column30_fullmesh_seed_ladder"
HOOK = "the iterates come from the debugging hook CHOUPO_COLUMN_FREEZE (src/unitOperations/distillation/ColumnWork.H)"


def sig(v, n=5):
    return float("%.*g" % (n, v))


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


# ---- one run ------------------------------------------------------------------------------------------

def read_freeze(path):
    """One Newton solve: the iterates x, the rows F, the norm of each, and whether it converged."""
    x, rows, meta = {}, {}, {}
    try:
        for line in path.read_text().splitlines():
            key, *rest = line.split(" ")
            if key in ("x", "F"):
                (x if key == "x" else rows)[int(rest[0])] = [float.fromhex(v) for v in rest[1:]]
            elif key == "xfinal":
                meta["x"] = [float.fromhex(v) for v in rest[1:]]
            else:
                meta[key] = rest
        out = {"rung": path.stem.split("_", 1)[1], "x": [x[k] for k in sorted(x)], "F": [rows[k] for k in sorted(rows)],
               "final": meta["x"], "iterations": int(meta["iterations"][0]), "converged": meta["converged"][0] == "1",
               "residual": float.fromhex(meta["residual"][0])}
        if len(out["x"]) != len(out["F"]) or sorted(x) != list(range(len(x))) or not x:
            raise ValueError("iterates and residual rows do not pair up")
    except (ValueError, KeyError, IndexError) as e:
        sys.exit("c546: the layout of the freeze file %s changed (%s); %s: read its writer again and repair read_freeze" % (path.name, e, HOOK))
    out["norms"] = [math.sqrt(sum(v * v for v in f)) for f in out["F"]]
    return out


def edit(case, edits, solver):
    path = case / "system/flowsheetDict"
    head, units = path.read_text().split("units\n(", 1)
    for old, new in edits:
        units, n = re.subn(old, new, units)
        if n != 1:
            sys.exit("c546: `%s` occurs %d times in %s; the shipped case changed" % (old, n, path))
    path.write_text(head + "units\n(" + units)
    if solver:
        (case / "system/solverDict").write_text("distillationColumn\n{\n    %s\n}\n" % solver)


def run(source, edits=(), solver="", profile=None, newton=True):
    tmp = Path(tempfile.mkdtemp(prefix="c546_"))
    try:
        case = tmp / "case"
        shutil.copytree(CASES / source, case, ignore=shutil.ignore_patterns("reports", "converged", "expected", "expected.props"))
        edit(case, edits, solver)
        if profile is not None:
            (case / "0/internalStates").mkdir(exist_ok=True)
            for name, text in profile.items():
                (case / "0/internalStates" / name).write_text(text)
        p = subprocess.run([str(binary("choupoSolve")), str(case)], capture_output=True, text=True, cwd=tmp,
                           env=dict(ENV, CHOUPO_COLUMN_FREEZE=str(tmp / "freeze")))
        log = p.stdout + p.stderr
        solves = [read_freeze(f) for f in sorted((tmp / "freeze").glob("*/solve*.txt"))]
        if newton and not solves:
            sys.exit("c546: %s wrote no freeze file; %s, and without it the chapter has no iterates" % (source, HOOK))
        res = json.loads(log[log.index(BEGIN) + len(BEGIN):log.index(END)]) if BEGIN in log else None
        kept = {f.name: f.read_text() for f in (case / "converged/internalStates").glob("*")} if (case / "converged/internalStates").is_dir() else {}
        marches = [{"steps": int(a), "from": float(b), "to": float(c)} for a, b, c in
                   re.findall(r"^ +\[solver\] column .*?pseudo-transient continuation, (\d+) step\(s\).*?\|F\| (\S+) -> (\S+) \(hand-off", log, flags=re.M)]
        return {"rc": p.returncode, "log": log, "solves": solves, "res": res, "kpis": next(iter(res["kpis"].values())) if res else None, "profile": kept, "marches": marches}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def at(d):
    return (r"distillateRate 50\.0 kmol/h;", "distillateRate %g kmol/h;" % d)


def seeded(d):
    return (r"distillateRate 50\.0 kmol/h;", "distillateRate %g kmol/h; seed thermodynamic;" % d)


THREE = ((r"nStages +15;", "nStages 3;"), (r"feedStage +8;", "feedStage 2;"))
MODEL = lambda word: (r"model +simultaneous;", "model %s;" % word)


# ---- pieces of the table ---------------------------------------------------------------------------------

def norms(s, extra=True):
    """The norms of one solve, the last one included when it converged."""
    v = s["norms"] + ([s["residual"]] if extra and len(s["norms"]) == s["iterations"] else [])
    return [sig(q, 4) for q in v]


def temps(x, width=2):
    return [sig(v) for v in x[width - 1::width]]


FRONT = 470.0          # K, about halfway between the boiling points of toluene (384 K) and n-hexadecane (560 K)


def front(t):
    """The place of the front, in stages: where the profile, joined by straight lines, passes 470 K; None when it does so on no stage."""
    for j, (a, b) in enumerate(zip(t, t[1:])):
        if a <= FRONT <= b:
            return sig(j + 1 + (FRONT - a) / (b - a), 4)
    return None


def attempts(r, names):
    """The Newton solves of a run, each with the start it had; a march is counted from its line in the log."""
    marches, out = list(r["marches"]), []
    if "the march takes no step" in r["log"]:              # a seed already under the hand-off: that rung runs no Newton (C1068)
        names = [q for q in names if q != "march"]
    if len(r["solves"]) > len(names):
        sys.exit("c546: %d Newton solves where at most %d are expected; the ladder changed" % (len(r["solves"]), len(names)))
    for s, name in zip(r["solves"], names):
        row = {"start": name, "iterations": s["iterations"], "first": sig(s["norms"][0], 4), "last": sig(s["residual"], 4), "converged": s["converged"]}
        if name.startswith("march"):
            m = marches.pop(0)
            row["steps"], row["from"] = m["steps"], sig(m["from"], 4)
        out.append(row)
    return out


LADDER = ("default", "thermodynamic", "march", "march-tight")
AFTER_SEED = ("thermodynamic", "march", "march-tight")
AFTER_PROFILE = ("neighbor", "march", "march-tight")


def outcome(r, names):
    a = attempts(r, names)
    return {"attempts": a, "iterations": sum(q["iterations"] for q in a), "converged": r["rc"] == 0, "answer": a[-1]["start"] if r["rc"] == 0 else None}


def cut(f, g):
    """The part of the residual taken away by one step: 1 - median of new/old over the rows that carry the norm."""
    big = 0.01 * math.sqrt(sum(v * v for v in f))
    q = sorted(b / a for a, b in zip(f, g) if abs(a) > big)
    return sig(1 - q[len(q) // 2], 3)


def worst(f):
    k = max(range(len(f)), key=lambda i: abs(f[i]))
    return {"stage": k // 2 + 1, "row": "balance" if k % 2 == 0 else "sum"}


def stall(r):
    first, cure = r["solves"]
    t = [temps(x) for x in first["x"]] + ([temps(first["final"])] if len(first["x"]) == first["iterations"] else [])
    return {"T": t, "front": [front(q) for q in t], "norm": norms(first), "worst": [worst(f) for f in first["F"]], "cut": [cut(a, b) for a, b in zip(first["F"], first["F"][1:])],
            "cure": {"T": [temps(x) for x in cure["x"]], "norm": norms(cure)}}


def start(d, source, r, names, k=0):
    """One solve that begins with a front: solve number k of run r."""
    s = r["solves"][k]
    whole = {} if k else {"total": sum(q["iterations"] for q in attempts(r, names)), "solved": r["rc"] == 0}
    return {"D": d, "start": source, "front0": front(temps(s["x"][0])), "first": sig(s["norms"][0], 4), "last": sig(s["residual"], 4), "iterations": s["iterations"],
            "converged": s["converged"], **whole}


def small(newton, sweeps, full):
    s, k = newton["solves"][0], sweeps["kpis"]
    seed, last = full["solves"]
    if len(s["final"]) != 6 or len(last["final"]) != 12:
        sys.exit("c546: the unknowns of the 3-stage column are no longer (x, T) and (x, T, V, L) per stage; %s" % HOOK)
    psat = vapor_pressure()
    return {"iterates": [{"x": [sig(v, 6) for v in x[0::2]], "T": [sig(v, 6) for v in x[1::2]], "rows": [sig(v, 4) for v in f], "norm": sig(n, 5)}
                         for x, f, n in zip(s["x"] + [s["final"]], s["F"] + [[0.0] * 6] * (len(s["x"]) == s["iterations"]), s["norms"] + [s["residual"]])],
            "newton": norms(s), "sweeps": [sig(v, 4) for v in sweeps["res"]["convergence"]["column01"]], "fullSeed": norms(seed), "fullLast": norms(last),
            "flows": {n: sig(k[m] * 3600, 6) for n, m in (("Lbelow", "L_strip"), ("Vbelow", "V_strip"), ("B", "B"), ("D", "D"), ("V2", "V_rect"))},
            "fullV2": sig(last["final"][6] * 3600, 6), "xD": sig(newton["kpis"]["x_D_LK"], 6), "xDfull": sig(full["kpis"]["x_D_LK"], 6), "kBenzene": psat}


def vapor_pressure():
    """Vapor pressure of benzene at 380 K over the pressure of the column, by a scan: the second route to one residual row."""
    tmp = Path(tempfile.mkdtemp(prefix="c546_"))
    try:
        case = tmp / "case"
        shutil.copytree(PSAT, case, ignore=shutil.ignore_patterns("expected", "reports", "*.csv"))
        (case / "system/propsDict").write_text(
            "operations\n(\n{ name p; type propertyScan1D; vary { variable T; from 380.0 K; to 381.0 K; n 2; }\n"
            "  state { composition { benzene 0.25; benzeneAW 0.25; ethanol 0.25; ethanolAW 0.25; } }\n"
            "  properties ( Psat_benzene ); output { file p.csv; } }\n);\n")
        p = subprocess.run([str(binary("choupoProps"))], cwd=case, env=ENV, capture_output=True, text=True)
        if p.returncode != 0:
            sys.exit("c546: propertyScan1D failed: %s" % (p.stdout + p.stderr)[-400:])
        row = next(csv.DictReader(open(next(case.rglob("p.csv")))))
        return sig(float(next(v for k, v in row.items() if k.startswith("Psat"))) / 101325, 4)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def passes(log):
    """The table of the bubble-point method: pass, balance over the feed."""
    return [{"pass": int(a), "balance": sig(float(b), 4)} for a, b in re.findall(r"^ +(\d+) +[\d.]+e[+-]\d+ +([\d.]+e[+-]\d+) +[\d.]+ +[\d.]+ *$", log, flags=re.M)]


def liquids(refused, two):
    m = re.search(r"stage (\d+) liquid \(T = ([\d.]+) K.*?x = water ([\d.]+).*?water ([\d.]+), nButanol.*?tm = (-[\d.]+).*?on the (\d+) affected", refused["log"], flags=re.S)
    entered = re.search(r"CMO seed phase\): Newton at the split set.*?\((stage 1 tm .*?), tm when", two["log"], flags=re.S)
    split = re.findall(r"^ +stage (\d+): T = ([\d.]+) K, beta \(liquid II\) = ([\d.]+), liquid I \(water ([\d.]+).*?liquid II \(water ([\d.]+)", two["log"], flags=re.M)
    if not (m and entered and split):
        sys.exit("c546: the words of column29 or column29b changed; the parser of `liquids` reads them")
    if norms(refused["solves"][0]) != norms(two["solves"][0]):
        sys.exit("c546: the first solve of column29b is no longer the solve that column29 refuses")
    n = len(split) // 2
    return {"norm": norms(refused["solves"][0]), "stage": int(m[1]), "T": float(m[2]), "x": float(m[3]), "second": float(m[4]), "tm": float(m[5]), "affected": int(m[6]),
            "tms": [float(v) for v in re.findall(r"tm (-[\d.]+)", entered[1])],
            "two": {"norms": [norms(s) for s in two["solves"]], "converged": two["rc"] == 0,
                    "stages": [{"stage": int(a), "T": float(t), "share": sig(float(b), 4), "x1": sig(float(p), 5), "x2": sig(float(q), 5)} for a, t, b, p, q in split[n:]]}}


def jacobian(r):
    words = re.search(r"\[work\] column solve: (\d+) residual evaluations; Jacobian evaluations by kind \{([^}]*)\}", r["log"])
    return {"iterations": r["solves"][0]["iterations"], "last": sig(r["solves"][0]["residual"], 3), "residuals": int(words[1]), "kind": words[2]}


RATES = (40, 45, 48, 49, 49.5, 49.9, 50, 50.1, 50.5, 51, 52, 55)
SEEDED = (45, 48, 49, 49.5, 49.9, 51)
#  (wanted distillate rate, rate whose converged profile starts it)
NEIGHBORS = ((45, 49), (48, 45), (48, 49), (49, 48), (49, 49.5), (49, 49.9), (49.5, 49), (49.5, 49.9), (49.9, 49.5), (49.9, 49), (49, 50), (50, 49), (50, 50.1), (50, 51),
             (50.1, 50.5), (50.1, 51), (50.1, 50), (50.5, 50.1), (50.5, 51), (51, 50.5), (51, 50.1), (51, 52), (51, 55), (51, 50), (52, 51), (55, 52))


def build():
    pool = ThreadPoolExecutor(2)
    sweep = dict(zip(RATES, pool.map(lambda d: run(C22, [at(d)]), RATES)))
    near = lambda d: sweep[d]["profile"]
    jobs = {
        "wh": (C02, [MODEL("WangHenke")], "", None, False), "cmo": (C02,), "full": (C02, [MODEL("fullMESH")]),
        "wh3": (C02, [MODEL("WangHenke"), *THREE], "", None, False), "cmo3": (C02, THREE), "full3": (C02, [MODEL("fullMESH"), *THREE]),
        **{"seed%g" % d: (C22, [seeded(d)]) for d in SEEDED},
        **{"%gfrom%g" % (d, n): (C22, [at(d)], "", near(n)) for d, n in NEIGHBORS},
        "march50": (C22, (), "pseudoTransient { }"), "march51": (C22, [at(51)], "pseudoTransient { }"), "nosearch": (C22, (), "lineSearch none;"),
        "wh50": (C22, [MODEL("WangHenke")], "", None, False),
        **{"r%g" % d: (C25, [at(d)]) for d in (45, 49, 50, 51, 55)},
        **{"f%g" % d: (C30, [(r"distillateRate 51\.0 kmol/h;", "distillateRate %g kmol/h;" % d)]) for d in (49, 50, 51)},
        "one": (C29,), "two": (C29B,), "analytic": (C03, (), "jacobian analytic;"), "fd": (C03, (), "jacobian fd;"),
    }
    got = dict(zip(jobs, pool.map(lambda j: run(*j), jobs.values())))
    pool.shutdown()
    where = {d: front(temps(r["solves"][-1]["final"])) for d, r in sweep.items()}
    starts = [start(d, "thermodynamic", got["seed%g" % d], AFTER_SEED) for d in SEEDED if d < 50] \
        + [start(d, "thermodynamic", sweep[d], LADDER, 1) for d in RATES if d >= 50] \
        + [start(d, n, got["%gfrom%g" % (d, n)], AFTER_PROFILE) for d, n in NEIGHBORS]
    starts = [dict(q, front1=where[q["D"]]) for q in starts]
    other = [(50, "march", "march50", ("march", "default", "thermodynamic")), (51, "march", "march51", ("march", "default", "thermodynamic")), (50, "no line search", "nosearch", LADDER)]
    full = {d: got["f%g" % d] for d in (49, 50, 51)}
    table = {
        "_comment": "RECORDED native runs by bin/curate/c546_convergence_rows.py; --check re-runs. Do not edit.",
        "models": {"xD": {"sweeps": sig(got["wh"]["kpis"]["x_D_LK"], 6), "newton": sig(got["cmo"]["kpis"]["x_D_LK"], 6), "full": sig(got["full"]["kpis"]["x_D_LK"], 6)},
                   "sweeps": [sig(v, 4) for v in got["wh"]["res"]["convergence"]["column01"]], "newton": norms(got["cmo"]["solves"][0]),
                   "fullSeed": norms(got["full"]["solves"][0]), "fullLast": norms(got["full"]["solves"][1])},
        "small": small(got["cmo3"], got["wh3"], got["full3"]),
        "sweep": [dict(D=d, **outcome(r, LADDER), T=temps(r["solves"][-1]["final"]), front=where[d], xD=sig(r["kpis"]["x_D_LK"], 6), xB=sig(1 - r["kpis"]["x_B_HK"], 4)) for d, r in sweep.items()],
        "stall": stall(sweep[50]),
        "duty": {"reboiler": sig(sweep[50]["kpis"]["Q_reboiler_kW"], 6), "envelope": sig(sweep[50]["kpis"]["Q_reboiler_ownEnvelope_kW"], 6)},
        "starts": starts,
        "seeded51": outcome(got["seed51"], AFTER_SEED),
        "other": [dict(D=d, what=w, **outcome(got[k], names)) for d, w, k, names in other],
        "sweepFloor": passes(got["wh50"]["log"]),
        "shorter": [dict(D=d, **outcome(got["r%g" % d], LADDER)) for d in (45, 49, 50, 51, 55)],
        "attempts25": [norms(s) for s in got["r50"]["solves"]],
        "condition25": float(re.search(r"equilibrated condition number ([\d.e+]+)", got["r50"]["log"])[1]),
        "full": [{"D": d, "converged": r["rc"] == 0, "iterations": [s["iterations"] for s in r["solves"]], "last": sig(r["solves"][-1]["residual"], 4)} for d, r in full.items()],
        "liquids": liquids(got["one"], got["two"]),
        "jacobian": {"analytic": jacobian(got["analytic"]), "numerical": jacobian(got["fd"])},
    }
    table["full"][2].update(reboiler=sig(full[51]["kpis"]["Q_reboiler_kW"], 6), envelope=sig(full[51]["kpis"]["Q_reboiler_ownEnvelope_kW"], 6))
    expect(table, got)
    return table


def expect(t, got):
    """What the text of the chapter says in words; a run that contradicts it stops the recorder."""
    how = {r["D"]: r["answer"] for r in t["sweep"]}
    said = {d: "default" if d < 50 else "thermodynamic" if d == 50 else "march-tight" for d in RATES}
    fails = []
    if how != said:
        fails.append("the attempt that answers column22 changed: %s, the text says %s" % (how, said))
    for r in t["other"]:
        if r["converged"] != (r["what"] == "march" and r["D"] == 50):
            fails.append("column22 at D = %g with `%s`: converged is now %s" % (r["D"], r["what"], r["converged"]))
    for r in t["starts"]:
        moves = None if None in (r["front0"], r["front1"]) else abs(r["front0"] - r["front1"])
        if moves is not None and ((moves < 0.15 and not (r["converged"] and r["iterations"] <= 26)) or (moves > 0.5 and r["converged"])):
            fails.append("column22 at D = %g from %s: the front moves %.2f stages, converged %s in %d; the text says that under 0.15 stages every start finishes in some 24 iterations and over half a stage none does"
                         % (r["D"], r["start"], moves, r["converged"], r["iterations"]))
    if [r["D"] for r in t["shorter"] if not r["converged"]] != [50]:
        fails.append("column25 no longer fails at D = 50 alone")
    if [r["D"] for r in t["full"] if not r["converged"]] != [50] or got["wh50"]["rc"] == 0 or got["one"]["rc"] == 0 or got["two"]["rc"] != 0:
        fails.append("a run of `full`, `sweepFloor` or `liquids` changed its verdict")
    if "NEAR-SINGULAR" not in got["r50"]["log"] or "the failure is not a singularity" not in got["r50"]["log"]:
        fails.append("the diagnosis of column25 changed its words")
    if fails:
        sys.exit("c546: " + "; ".join(fails))


# ---- the comparison of --check ------------------------------------------------------------------------------

COUNTS, STEPS = {"iterations", "total", "residuals"}, {"steps"}
NORMS = {"norm", "norms", "newton", "sweeps", "fullSeed", "fullLast", "attempts25", "first", "last", "from", "balance", "rows"}


def differs(a, b, key="", path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            return "%s: other keys" % path
        return next((d for k in a for d in [differs(a[k], b[k], k, "%s/%s" % (path, k))] if d), None)
    if isinstance(a, list) and isinstance(b, list):
        if abs(len(a) - len(b)) > 2:
            return "%s: %d entries against %d" % (path, len(b), len(a))
        return next((d for i, (p, q) in enumerate(zip(a, b)) for d in [differs(p, q, key, "%s/%d" % (path, i))] if d), None)
    if isinstance(a, bool) or isinstance(b, bool) or not (isinstance(a, (int, float)) and isinstance(b, (int, float))):
        return None if a == b or key == "kind" or key == "row" else "%s: %r against %r" % (path, b, a)
    p, q = abs(a), abs(b)
    if key in COUNTS:
        ok = abs(a - b) <= (2 if key == "iterations" else 6 if key == "total" else 0.05 * p)
    elif key in STEPS:
        ok = abs(a - b) <= max(2, 0.05 * p)
    elif key in NORMS:
        ok = max(p, q) < 1e-8 or (abs(a - b) <= 0.05 * p if max(p, q) > 1e-6 else max(p, q) <= 3 * min(p, q))
    elif key in ("cut", "stage"):
        ok = abs(a - b) <= 1
    elif key.startswith("front"):
        ok = abs(a - b) <= 0.02
    else:
        ok = abs(a - b) <= 1e-4 * max(p, q)
    return None if ok else "%s: %g against %g" % (path, b, a)


def dump(o, depth=0):
    """Short lists on one line, one record per line."""
    flat = json.dumps(o, ensure_ascii=False)
    if len(flat) < 220 or not isinstance(o, (dict, list)):
        return flat
    pad = " " * (depth + 1)
    if isinstance(o, dict):
        return "{\n" + ",\n".join(pad + json.dumps(k) + ": " + dump(v, depth + 1) for k, v in o.items()) + "\n" + " " * depth + "}"
    if not any(isinstance(v, (dict, list)) for v in o):
        return flat
    return "[\n" + ",\n".join(pad + dump(v, depth + 1) for v in o) + "\n" + " " * depth + "]"


def main(argv):
    table = build()
    if "--check" in argv:
        have = json.loads(OUT.read_text()) if OUT.exists() else {}
        why = differs(json.loads(json.dumps(table)), have)
        if why:
            print("c546_convergence_rows: %s is stale (%s); run bin/curate/c546_convergence_rows.py" % (OUT.relative_to(ROOT), why))
            return 1
        return 0
    OUT.write_text(dump(table) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
