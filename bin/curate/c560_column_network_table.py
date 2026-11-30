#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c560_column_network_table -- record the engine runs behind the EduTool
"A network of columns" (gui/src/ui/methods/ColumnNetworkTool.tsx).

    CHOUPO_SOLVE=/path/to/choupoSolve bin/curate/c560_column_network_table.py
    bin/curate/c560_column_network_table.py --only column24

WHAT IT RECORDS.  Two shipped cases, run as scratch COPIES (the case folders
under tutorials/ are never edited), one dict scalar moved at a time, the KPIs
the engine printed copied into `gui/src/case/columnNetworkRecorded.json`.
NOTHING in that file is computed by this script except two pieces of
bookkeeping it says so about: the next recycle rate of the column24 balance
rows (the lever rule below, which is also the page's arithmetic) and the
`failed` text (the engine's own last lines) of a point that did not converge.
A failed point is recorded as `failed`, never dropped.

  column23_extractive_ethanol_water_glycol (extractive column + recovery
  column + solvent recycle)
    base        the shipped run: Wegstein iterations, the tear's history
    solvent     S1: the circulating solvent (the TEAR SEED, section below)
    reflux      S2: the extractive column's reflux ratio
    feedStage   S3: the mixture's feed stage; solventStage: the solvent's
    shortcut    the engine's `shortcutColumn` on the converged recovery-column
                feed (keys water / ethylene glycol), at several R/R_min
    recovery    S4: the recovery column re-run at the reflux and feed stage
                the shortcut suggests, the WHOLE plant re-solved

  column24_pressure_swing_acetone_methanol (two columns, one recycle)
    base        the shipped run (Luyben's design scaled to 100 kmol/h)
    pressure    P2: for each high-pressure column pressure, (A) the shipped
                recycle rate D2 kept, and (B) D2 re-set from the network
                balance by the lever rule, two substitutions

WHY THE SOLVENT RATE IS A SEED.  With both distillate rates declared and
D1 + D2 = feed + make-up, the total-flow map of column23's tear is the
identity: ANY solvent inventory is a steady state, and the iteration leaves the
tear's flow where the seed put it.  The record keeps the seed AND the converged
rate of each run, so the page can show that they are equal.

THE LEVER RULE (column24).  Balance on the high-pressure column, acetone:
D1 x1 = D2 x2 + B2 xB2 with D1 = D2 + B2, so
    D2 = B2 (xB2 - x1) / (x1 - x2)
x2 the acetone fraction of the high-pressure distillate as the PREVIOUS run
printed it; B2, xB2 and x1 the flow and acetone fraction of the high-pressure
bottoms and the acetone fraction of the low-pressure distillate of the SHIPPED
run, held as the specification the recycle must keep.

Wall time: about 3 minutes (column23 1 s per run, column24 6 s per run).
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DIST = os.path.join(ROOT, "tutorials", "steady", "distillation")
C23 = os.path.join(DIST, "column23_extractive_ethanol_water_glycol")
C24 = os.path.join(DIST, "column24_pressure_swing_acetone_methanol")
SHORT = os.path.join(DIST, "shortcut01_benzene_toluene")
OUT = os.path.join(ROOT, "gui", "src", "case", "columnNetworkRecorded.json")

IGNORE = shutil.ignore_patterns("converged", "reports", "postProcessing", "expected")
B, E = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"


def solve_binary():
    for c in (os.environ.get("CHOUPO_SOLVE"), os.path.join(ROOT, "choupoSolve"),
              os.path.join(ROOT, "build", "linux64Gcc", "choupoSolve"), shutil.which("choupoSolve")):
        if c and os.path.exists(c):
            return c
    sys.exit("no choupoSolve: set CHOUPO_SOLVE or build (make -j1)")


SOLVE = None


def run_dir(d):
    """Run choupoSolve on a scratch case; (result dict or None, text, failure message)."""
    q = subprocess.run([SOLVE, d], capture_output=True, text=True)
    o = q.stdout + q.stderr
    if B not in o:
        return None, o, o.strip()[-300:]
    r = json.loads(o[o.index(B) + len(B):o.index(E)], strict=False)
    return r, o, None


def tear_history(o):
    """[(iteration, |dtear|2, tear flow kmol/h)] as the run printed them."""
    return [{"it": int(m.group(1)), "dTear": float(m.group(2)), "F_kmolh": float(m.group(3))}
            for m in re.finditer(r"^\s+(\d+)\s+([\d.e+-]+)\s+([\d.]+)\s+kmol/h", o, re.M)]


def wegstein(o):
    m = re.search(r"Recycle converged in (\d+) Wegstein", o)
    return int(m.group(1)) if m else None


def engine_commit(r):
    """The commit the engine stamped, else the tree's HEAD (a build with no stamp)."""
    c = r["citation"].get("commit")
    if c:
        return c
    q = subprocess.run(["git", "rev-parse", "--short=10", "HEAD"], capture_output=True, text=True, cwd=ROOT)
    return q.stdout.strip() or "unrecorded"


def frac(r, s, c):
    return r["streams"][s]["composition"].get(c, 0.0)


def flow(r, s):
    return r["streams"][s]["F"] * 3600.0


def edit(path, pairs):
    t = open(path).read()
    for a, b in pairs:
        if a not in t:
            raise SystemExit("recorder: %r not found in %s (the case changed: update the recorder)" % (a, path))
        t = t.replace(a, b)
    open(path, "w").write(t)


# ---- column23 -----------------------------------------------------------------------

def c23_row(tmp, tag, S=119.5, R=1.5, NF=28, NS=3, R2=None, N2=None, NF2=None):
    d = os.path.join(tmp, tag)
    shutil.copytree(C23, d, ignore=IGNORE)
    p = d + "/0/solventRecycle"
    t = open(p).read()
    t2 = re.sub(r"ethyleneGlycol\s+[\d.]+\s+kmol/h", "ethyleneGlycol %g kmol/h" % S, t)
    if t2 == t and S != 119.5:
        raise SystemExit("recorder: solventRecycle has no ethyleneGlycol flow line")
    open(p, "w").write(t2)
    pairs = [("refluxRatio 1.5;", "refluxRatio %g;" % R),
             ("{ stream feed;    stage 28; }", "{ stream feed;    stage %d; }" % NF),
             ("{ stream solvent; stage 3;  }", "{ stream solvent; stage %d;  }" % NS)]
    edit(d + "/system/flowsheetDict", pairs)
    if R2 is not None:
        edit(d + "/system/flowsheetDict",
             [("            nStages 20;\n            feedStage 10;\n            refluxRatio 2.0;",
               "            nStages %d;\n            feedStage %d;\n            refluxRatio %g;" % (N2, NF2, R2))])
    r, o, bad = run_dir(d)
    row = {"tag": tag, "solventSeed_kmolh": S, "R1": R, "feedStage": NF, "solventStage": NS}
    if R2 is not None:
        row.update(R2=R2, N2=N2, feedStage2=NF2)
    if r is None:
        row["failed"] = bad
        return row, None, o
    k, s = r["kpis"], r["streams"]
    row.update(
        converged=r["converged"], wegstein=wegstein(o),
        solvent_kmolh=flow(r, "solvent"),
        xD_ethanol=frac(r, "ethanolProduct", "ethanol"),
        xD_glycol=frac(r, "ethanolProduct", "ethyleneGlycol"),
        water_in_recycle=frac(r, "glycolBottoms", "water"),
        glycol_in_waterProduct=frac(r, "waterProduct", "ethyleneGlycol"),
        Qreb_extractive_kW=k["extractiveColumn"]["Q_reboiler_kW"],
        Qreb_extractive_envelope_kW=k["extractiveColumn"]["Q_reboiler_ownEnvelope_kW"],
        Qreb_recovery_kW=k["recoveryColumn"]["Q_reboiler_kW"],
        Qcool_solvent_kW=k["solventCooler"]["Q_kW"],
        T_bottom_extractive_K=k["extractiveColumn"]["T_bottom"])
    return row, r, o


def column23(tmp):
    base, r, o = c23_row(tmp, "base")
    if r is None:
        sys.exit("column23 base did not run: " + base.get("failed", ""))
    f = lambda s: {c: flow(r, s) * x for c, x in r["streams"][s]["composition"].items()}
    base.update(
        tearHistory=tear_history(o),
        streams={s: {"F_kmolh": flow(r, s), "T_K": r["streams"][s]["T"],
                     "composition": r["streams"][s]["composition"]} for s in
                 ("feed", "makeup", "solvent", "solventRecycle", "bottoms1", "ethanolProduct",
                  "waterProduct", "glycolBottoms")},
        commit=engine_commit(r))
    rec = {"base": base, "solvent": [], "reflux": [], "feedStage": [], "solventStage": []}
    for S in (1, 20, 40, 60, 90, 119.5, 150, 200, 300):
        print("column23 solvent", S, flush=True)
        rec["solvent"].append(c23_row(tmp, "S%g" % S, S=S)[0])
    for R in (0.5, 1.0, 1.5, 2.5, 4.0, 8.0):
        print("column23 reflux", R, flush=True)
        rec["reflux"].append(c23_row(tmp, "R%g" % R, R=R)[0])
    for NF in (10, 16, 22, 28, 34, 38):
        print("column23 feed stage", NF, flush=True)
        rec["feedStage"].append(c23_row(tmp, "NF%d" % NF, NF=NF)[0])
    for NS in (1, 2, 3, 6, 10):
        print("column23 solvent stage", NS, flush=True)
        rec["solventStage"].append(c23_row(tmp, "NS%d" % NS, NS=NS)[0])
    # the recovery column: shortcut on its converged feed, then the plant re-run
    fl = f("bottoms1")
    dl = f("waterProduct")
    rec_lk = dl["water"] / fl["water"]
    rec_hk = dl["ethyleneGlycol"] / fl["ethyleneGlycol"]
    T = r["streams"]["bottoms1"]["T"]
    short = []
    for rf in (1.05, 1.2, 1.5, 2.0, 3.0, 5.0, 10.0):
        d = os.path.join(tmp, "shortcut_recovery")
        if os.path.exists(d):
            shutil.rmtree(d)
        shutil.copytree(SHORT, d, ignore=IGNORE)
        for x in ("constant/thermoPhysPropDict", "constant/propertyManifest"):
            if os.path.exists(os.path.join(C23, x)):
                shutil.copy(os.path.join(C23, x), os.path.join(d, x))
        body = ("componentMolarFlows\n{\n" + "".join("    %s %.8g kmol/h;\n" % kv for kv in fl.items())
                + "}\nT %.4f K;\nP 101325 Pa;\n" % T)
        for s in ("feed", "distillate", "bottoms"):
            open(d + "/0/" + s, "w").write(body)
        p = d + "/system/flowsheetDict"
        t = open(p).read()
        t = re.sub(r"lightKey\s+benzene;", "lightKey water;", t)
        t = re.sub(r"heavyKey\s+toluene;", "heavyKey ethyleneGlycol;", t)
        t = re.sub(r"recoveryLK\s+0.99;", "recoveryLK %.8f;" % min(rec_lk, 0.99995), t)
        t = re.sub(r"recoveryHK\s+0.01;", "recoveryHK %.8f;" % rec_hk, t)
        t = re.sub(r"refluxFactor\s+1.3;", "refluxFactor %g;" % rf, t)
        open(p, "w").write(t)
        print("column23 shortcut", rf, flush=True)
        rr, _, bad = run_dir(d)
        if rr is None:
            short.append({"refluxFactor": rf, "failed": bad})
            continue
        k = rr["kpis"]["column"]
        short.append({"refluxFactor": rf, **{a: k[a] for a in
                      ("N_min", "R_min", "R", "N_theoretical", "feed_stage", "alpha_LK_HK") if a in k}})
    rec["shortcut"] = {"lightKey": "water", "heavyKey": "ethyleneGlycol", "recoveryLK": rec_lk,
                       "recoveryHK": rec_hk, "feed_kmolh": fl, "feed_T_K": T, "rows": short}
    rec["recovery"] = []
    for R2, N2, NF2 in ((2.0, 20, 10), (1.0, 20, 10), (0.5, 20, 10), (0.5, 20, 5), (0.5, 20, 3),
                        (0.5, 20, 15), (0.5, 12, 4), (0.45, 20, 5)):
        print("column23 recovery", R2, N2, NF2, flush=True)
        rec["recovery"].append(c23_row(tmp, "rec_R%g_N%d_NF%d" % (R2, N2, NF2), R2=R2, N2=N2, NF2=NF2)[0])
    return rec


# ---- column24 -----------------------------------------------------------------------

def c24_row(tmp, tag, P=10.1325, D1=84.94, D2=34.89, mode="shipped"):
    d = os.path.join(tmp, tag)
    shutil.copytree(C24, d, ignore=IGNORE)
    edit(d + "/system/flowsheetDict",
         [("distillateRate 84.94 kmol/h;", "distillateRate %.4f kmol/h;" % D1),
          ("distillateRate 34.89 kmol/h;", "distillateRate %.4f kmol/h;" % D2),
          ("P              10.1325 bar;", "P              %g bar;" % P),
          ("dP 9.12 bar;", "dP %g bar;" % (P - 1.01325)),
          ("outletT 320 K;  P 10.1325 bar;", "outletT 320 K;  P %g bar;" % P)])
    r, o, bad = run_dir(d)
    row = {"tag": tag, "P_bar": P, "D1_kmolh": D1, "D2_kmolh": D2, "mode": mode}
    if r is None:
        row["failed"] = bad
        return row, None, o
    k = r["kpis"]
    row.update(
        converged=r["converged"], wegstein=wegstein(o),
        x1=frac(r, "d1", "acetone"), x2=frac(r, "d2", "acetone"),
        xB2=frac(r, "acetoneProduct", "acetone"), B2_kmolh=flow(r, "acetoneProduct"),
        x_methanol_product=frac(r, "methanolProduct", "methanol"),
        x_acetone_product=frac(r, "acetoneProduct", "acetone"),
        Qreb_lp_kW=k["lpColumn"]["Q_reboiler_kW"], Qreb_hp_kW=k["hpColumn"]["Q_reboiler_kW"],
        T_bottom_hp_K=k["hpColumn"]["T_bottom"], T_top_hp_K=k["hpColumn"]["T_top"])
    return row, r, o


def lever(b2, xb2, x1, x2):
    return b2 * (xb2 - x1) / (x1 - x2)


def column24(tmp):
    base, r, o = c24_row(tmp, "base")
    if r is None:
        sys.exit("column24 base did not run: " + base.get("failed", ""))
    base.update(
        tearHistory=tear_history(o),
        streams={s: {"F_kmolh": flow(r, s), "T_K": r["streams"][s]["T"],
                     "composition": r["streams"][s]["composition"]} for s in
                 ("feed", "d1", "d2", "recycle", "methanolProduct", "acetoneProduct")},
        commit=engine_commit(r))
    # The balance holds the SHIPPED run's choices: the acetone bottoms (flow and purity)
    # and the low-pressure distillate's composition x1 (each distillate is chosen just
    # short of its pressure's azeotrope).  The lever rule then returns the recycle those
    # choices need at the high-pressure distillate x2 the previous run printed.  (Applied
    # to a run's own printed x1 the rule only returns that run's declared D2, and the
    # fixed point is not unique, because x1 itself answers to D1 = D2 + B2.)
    b2_spec = flow(r, "acetoneProduct")
    xb2_spec = frac(r, "acetoneProduct", "acetone")
    x1_spec = frac(r, "d1", "acetone")
    rows = []
    for P in (3.0, 5.0, 7.5, 10.1325, 15.0):
        print("column24 pressure", P, flush=True)
        a, _, _ = c24_row(tmp, "P%g_A" % P, P=P)
        rows.append(a)
        prev = a
        for it in (1, 2):
            if prev.get("failed") or prev["x1"] - prev["x2"] < 0.02:
                break
            d2 = lever(b2_spec, xb2_spec, x1_spec, prev["x2"])
            b, _, _ = c24_row(tmp, "P%g_B%d" % (P, it), P=P, D1=d2 + b2_spec, D2=d2, mode="balance")
            b["balancePass"] = it
            rows.append(b)
            prev = b
    print("column24 recycle below the balance", flush=True)
    c, _, _ = c24_row(tmp, "P10_below", P=10.1325, D1=32.0 + 50.05, D2=32.0, mode="below the balance")
    rows.append(c)
    return {"base": base, "pressure": rows, "specification": {"B2_kmolh": b2_spec, "xB2": xb2_spec, "x1": x1_spec}}


def main():
    global SOLVE
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=("column23", "column24"))
    a = ap.parse_args()
    SOLVE = solve_binary()
    rec = json.load(open(OUT)) if (a.only and os.path.exists(OUT)) else {
        "about": "Recorded engine runs behind the EduTool 'column-network'; regenerate with "
                 "bin/curate/c560_column_network_table.py. Nothing here is computed by the script "
                 "except the column24 balance rows' next recycle rate (the lever rule) and the "
                 "`failed` text of a point that did not converge: it edits dict scalars of scratch "
                 "copies of two shipped cases, runs choupoSolve and copies the KPIs."}
    with tempfile.TemporaryDirectory(prefix="c560_") as tmp:
        if a.only in (None, "column23"):
            os.makedirs(tmp + "/c23")
            rec["column23"] = column23(tmp + "/c23")
        if a.only in (None, "column24"):
            os.makedirs(tmp + "/c24")
            rec["column24"] = column24(tmp + "/c24")
    with open(OUT, "w") as fh:
        json.dump(rec, fh, indent=1)
        fh.write("\n")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
