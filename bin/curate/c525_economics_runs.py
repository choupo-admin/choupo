#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c525_economics_runs -- the recorded runs under the chapter "The books of a plant, from zero".

    bin/curate/c525_economics_runs.py            run the cases natively and write the fixture
    bin/curate/c525_economics_runs.py --list     print the runs and their one-line overrides

Three shipped cases are the three rungs of the chapter's ladder (economics04, 05 and 05b of
tutorials/steady/economics).  Each run is a COPY of a rung in a scratch directory with ONE scalar
(or one word) rewritten exactly as the page's override does it (gui/src/case/methodRun.ts: the key
at the start of a line, the number replaced, the unit kept); the tracked tree is not touched.
What is kept of a run: the result's `economics` object (the appraisal, the three statements with
the engine's labels and help sentences, the checks), `kpis.economics`, the sentences of the log
the chapter quotes, and the lines the run wrote on stderr.  The two refusals keep the engine's
sentence.  The page reads the same fields from the WASM engine; the tests read this file.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/tests/fixtures/c525_economics_from_zero.json"
ECO = ROOT / "tutorials/steady/economics"
R0, R1, R2 = ("economics04_building_royalty_breakeven", "economics05_books_working_capital", "economics05b_books_with_loan")
ENV = dict(os.environ)  # CHOUPO_HOME as etc/bashrc sets it
BIN = os.environ.get("CHOUPO_SOLVE", str(ROOT / "choupoSolve") if (ROOT / "choupoSolve").exists() else "/home/user/choupo/choupoSolve")
POST, CONST = "system/postDict", "constant/economics"


def scalar(file, key, value, occ=1):
    return ("scalar", file, key, value, occ)


def word(file, key, w, occ=1):
    return ("word", file, key, w, occ)


def apply(text, o):
    kind, _f, key, val, occ = o
    k = re.escape(key)
    if kind == "scalar":
        rx = re.compile(r"(^[ \t]*" + k + r"[ \t]+)([-+0-9.eE]+)([ \t]*)([A-Za-z/%0-9.^-]*)([ \t]*;)", re.M)
    else:
        rx = re.compile(r"(^[ \t]*" + k + r"[ \t]+)([A-Za-z][A-Za-z0-9_.-]*)([ \t]*;)", re.M)
    ms = list(rx.finditer(text))
    if not ms:
        raise SystemExit("override: key %s not found in %s" % (key, o[1]))
    if len(ms) > 1 and occ is None:
        raise SystemExit("override: key %s twice" % key)
    m = ms[occ - 1]
    if kind == "scalar":
        new = m.group(1) + repr(val) + m.group(3) + m.group(4) + m.group(5)
    else:
        new = m.group(1) + val + m.group(3)
    return text[:m.start()] + new + text[m.end():]


def run(case, overrides):
    tmp = Path(tempfile.mkdtemp(prefix="c525_"))
    dst = tmp / case
    shutil.copytree(ECO / case, dst)
    for o in overrides:
        p = dst / o[1]
        p.write_text(apply(p.read_text(), o))
    p = subprocess.run([BIN], cwd=dst, env=ENV, capture_output=True, text=True)
    shutil.rmtree(tmp, ignore_errors=True)
    return p


def parse(p):
    t = p.stdout
    i = t.find('\n{ "version"')
    if p.returncode != 0 or i < 0:
        return None
    d, _ = json.JSONDecoder().raw_decode(t[i + 1:])
    e = dict(d["economics"])
    for k in ("sensitivity", "priceOrigins") if False else ():
        e.pop(k, None)
    quoted = [ln.strip() for ln in t.splitlines() if re.match(r"\s*(IRR\s+=|discounted payback|simple payback|Total capital|Working capital|WORKING CAPITAL)", ln)]
    return {"economics": e, "kpis": d["kpis"].get("economics", {}), "kpisBooks": d["kpis"].get("books", {}), "logLines": quoted,
            "stderr": [ln for ln in p.stderr.splitlines() if ln.startswith("EconomicsPass")]}


def refusal(p):
    msg = [ln.strip() for ln in (p.stdout + "\n" + p.stderr).splitlines() if "ERROR" in ln or "EconomicsPass:" in ln]
    return {"exit": p.returncode, "message": msg[0] if msg else ""}


def plan(base):
    irr = base["economics"]["IRR"]
    pstar = [b for b in base["economics"]["breakEvenPrices"] if b["stream"] == "powder"][0]["breakEven"]
    return [
        ("r0_depreciation5", R0, [scalar(POST, "depreciableLife", 5)]),
        ("r0_tax30", R0, [scalar(POST, "taxRate", 0.30)]),
        ("r0_discount15", R0, [scalar(POST, "discountRate", 0.15)]),
        ("r0_discountIrr", R0, [scalar(POST, "discountRate", irr)]),
        ("r0_priceBreakEven", R0, [scalar(CONST, "price", pstar)]),
        ("r0_depreciationWord", R0, [word(POST, "depreciation", "reducingBalance")]),
        ("r1_receivables60", R1, [scalar(POST, "receivables", 60)]),
        ("r2_rate9", R2, [scalar(POST, "rate", 0.09, 2)]),
        ("r2_debt70", R2, [scalar(POST, "debtFraction", 0.7)]),
    ]


def main():
    out = {"_comment": "REAL ENGINE OUTPUT of the three rungs of tutorials/steady/economics (economics04, 05, 05b) run natively with choupoSolve, "
           "each run one scalar or one word changed on a scratch copy (bin/curate/c525_economics_runs.py, C525); the economics object with the "
           "books, kpis.economics, the quoted log lines and the EconomicsPass lines of stderr, unedited.", "runs": {}, "refusals": {}}
    for name, case in (("r0", R0), ("r1", R1), ("r2", R2)):
        out["runs"][name] = parse(run(case, []))
        if out["runs"][name] is None:
            raise SystemExit(name + " failed")
    if "--list" in sys.argv:
        for n, c, o in plan(out["runs"]["r0"]):
            print(n, c, o)
        return
    for name, case, ov in plan(out["runs"]["r0"]):
        out["runs"][name] = parse(run(case, ov))
        if out["runs"][name] is None:
            raise SystemExit(name + " failed")
    out["refusals"]["debtFractionZero"] = refusal(run(R2, [scalar(POST, "debtFraction", 0)]))
    out["refusals"]["constructionPeriodTwo"] = refusal(run(R0, [scalar(POST, "constructionPeriod", 2)]))
    OUT.write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


main()
