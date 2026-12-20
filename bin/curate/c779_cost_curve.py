#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c779_cost_curve -- writes gui/src/ui/methods/chemicalCompetitionTable.json from NATIVE runs.

    bin/curate/c779_cost_curve.py             run the cases (needs the built choupoSolve) and write the table
    bin/curate/c779_cost_curve.py --check     re-run and fail when the table on disk differs

In a worktree without a build:  CHOUPO_SOLVE=/home/user/choupo/choupoSolve bin/curate/c779_cost_curve.py

WHAT IS RECORDED (chapter `chemical-competition`, design docs/design/c779-how-chemical-companies-compete.md
sections 2.1 and 11): ONE shipped flowsheet, tutorials/plant/ammoniaPEQ02_feasibility150bar, run eight
times as eight producers of one product (a declared teaching construction: no real company stands
behind any of them).  A producer differs from the shipped case by two scalars only:

  * the price of the hydrogen bought at the fence (the SECOND `price` of constant/economics), each
    one a figure of the case's own provenance block; the sentence that carries it is matched in that
    block and copied VERBATIM (a phrase that is not found stops the writer);
  * the scale f of the plant: the hydrogen and nitrogen feeds, the four compressor shaft powers and
    the tear seed (the five composition flows of 0/Recycle) are multiplied together.

Per producer: the engine's annual production (revenue / product price), cash cost of manufacture per kg
(`productionCostPerKg`), the break-even price of the product (`breakEven_price_ProductNH3`, the full
cost), the direct variable cost ((C_RM + C_UT + C_WT) over the annual production, a page ratio on engine rows; Turton's group 1.23 (C_RM + C_UT + C_WT), `breakEven_operating_variable`, is recorded beside it), the
fixed capital and the NPV at the case's product price, and the engine's rows of the whole appraisal.
Also recorded: producer C (the case as shipped) at the three prices of the case's sensitivity and at the
cash cost of every producer rounded to four decimals (the prices a live run of the page can be asked at),
and the golden `kpi economics` rows of the case, read from its `expected` file, which the test holds
equal to producer C.  A run that does not converge, or a pattern that matches other than once, stops
the writer: the file is never written from a surprise.  Each case is copied to a scratch directory
and run there; the tracked tree is not touched.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/chemicalCompetitionTable.json"
CASE = ROOT / "tutorials/plant/ammoniaPEQ02_feasibility150bar"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (ROOT / "choupoSolve"))   # a worktree without a build: CHOUPO_SOLVE=<primary>/choupoSolve

ECON = "constant/economics"
KEYS = ("productionCostPerKg", "breakEven_price_ProductNH3", "breakEven_price_H2Feed", "breakEven_operating_variable",
        "breakEven_operating_fixed", "C_RM", "C_UT", "FCI", "NPV")
FEEDS = {"0/H2Feed": [("H2", 4410.0)], "0/N2Feed": [("N2", 1469.853), ("Ar", 0.147)],
         "0/Recycle": [("N2", 6524.0), ("H2", 19572.0), ("NH3", 650.0), ("Ar", 325.0)]}
SHAFTS = {"RecycleComp/system/flowsheetDict": 850.0, "MakeupComp1/system/flowsheetDict": 5200.0,
          "MakeupComp2/system/flowsheetDict": 5510.0, "N2Boost/system/flowsheetDict": 2110.0}

# id, hydrogen EUR/kg, scale, the phrase of the case's hydrogen provenance that carries the figure, the page it is read at
H2_SOURCES = {
    "A": (r"p\. 50 \(para 99\), '(IEA's hydrogen tracker estimates the full LCOH of methane-based hydrogen at 1\.7-3\.9 EUR/kg without CCS)'", "p. 50", "low end of the range"),
    "B": (r"'(in 2025 \(January to October\), the average cost of conventional hydrogen produced via SMR was a bit higher than 2 EUR/kg, following the price trend of natural gas)'", "p. 40", "read as 2.0"),
    "E": (r"(2\.8 EUR/kg, SMR with carbon capture, excluding CO2 transport and storage \(p\. 40\))", "p. 40", "carbon capture"),
    "F": (r"p\. 50 \(para 99\), '(IEA's hydrogen tracker estimates the full LCOH of methane-based hydrogen at 1\.7-3\.9 EUR/kg without CCS)'", "p. 50", "high end of the range"),
    "G": (r"(4\.95 EUR/kg, the average offtake price the report calculated for ammonia producers from the bids of a subsidised auction \(p\. 26\))", "p. 26", "auction offtake"),
    "H": (r"(renewable \(RFNBO\) hydrogen 'around 8 EUR/kg, ranging between 7-10 EUR/kg \(purple area in the graph\), depending on the country of origin')", "p. 40", "renewable"),
}
PRODUCERS = [  # id, hydrogen, scale, source key
    ("A", 1.7, 1.0, "A"), ("B", 2.0, 4.0, "B"), ("C", 2.0, 1.0, "B"), ("D", 2.0, 0.25, "B"),
    ("E", 2.8, 1.0, "E"), ("F", 3.9, 1.0, "F"), ("G", 4.95, 1.0, "G"), ("H", 8.0, 1.0, "H"),
]


def num(x):
    return repr(float(x)) if float(x) != int(float(x)) else str(int(float(x)))


def sub1(text, pattern, repl, what):
    new, n = re.subn(pattern, repl, text, flags=re.M)
    if n != 1:
        raise SystemExit("edit '%s' matched %d times (expected 1)" % (what, n))
    return new


def price_edit(text, occurrence, value):
    """The page's own rule (methodRun.applyScalarOverride): the nth `price <number>;` at the start of a line."""
    pat = re.compile(r"(^[ \t]*price[ \t]+)([-+0-9.eE]+)([ \t]*)([A-Za-z/%0-9.^-]*)([ \t]*;)", re.M)
    ms = list(pat.finditer(text))
    if len(ms) < occurrence:
        raise SystemExit("price occurrence %d not found (%d present)" % (occurrence, len(ms)))
    m = ms[occurrence - 1]
    return text[:m.start()] + m.group(1) + num(value) + m.group(3) + m.group(4) + m.group(5) + text[m.end():]


def run(price=None, h2=None, scale=1.0):
    """Copy the case, apply the overrides, run, return the parsed result."""
    tmp = Path(tempfile.mkdtemp(prefix="c779_"))
    dst = tmp / CASE.name
    shutil.copytree(CASE, dst)
    if price is not None or h2 is not None:
        p = dst / ECON
        t = p.read_text()
        if price is not None:
            t = price_edit(t, 1, price)
        if h2 is not None:
            t = price_edit(t, 2, h2)
        p.write_text(t)
    if scale != 1.0:
        for f, comps in FEEDS.items():
            p = dst / f
            t = p.read_text()
            for c, v in comps:
                t = sub1(t, r"(^[ \t]+%s[ \t]+)[0-9.]+( kmol/h;)" % c, r"\g<1>%s\g<2>" % num(round(v * scale, 9)), "%s of %s" % (c, f))
            p.write_text(t)
        for f, w in SHAFTS.items():
            p = dst / f
            p.write_text(sub1(p.read_text(), r"(W_shaft[ \t]+)[0-9.]+( kW;)", r"\g<1>%s\g<2>" % num(round(w * scale, 6)), "W_shaft of " + f))
    pr = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    shutil.rmtree(tmp, ignore_errors=True)
    if pr.returncode != 0:
        raise SystemExit("run (price=%s h2=%s scale=%s) exited %d: %s" % (price, h2, scale, pr.returncode, pr.stderr[-300:]))
    out = pr.stdout
    a = out.index("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
    d = json.loads(out[a:out.index("<<<Choupo:result-end>>>")], strict=False)
    if not d.get("converged"):
        raise SystemExit("run (price=%s h2=%s scale=%s) did not converge -- not writing" % (price, h2, scale))
    return d


def record(d):
    k = d["kpis"]["economics"]
    e = d["economics"]
    rec = {key: k[key] for key in KEYS}
    rec["C_WT"] = k.get("C_WT", 0.0)   # the engine costs no waste treatment (0 when the row is absent)
    rec["revenue"] = e["revenue"]
    rec["IRR"] = e.get("IRR")
    rec["operatingHours"] = e["operatingHours"]
    return rec


def golden():
    rows = {}
    for ln in (CASE / "expected").read_text().splitlines():
        w = ln.split()
        if len(w) >= 4 and w[0] == "kpi" and w[1] == "economics":
            rows[w[2]] = float(w[3])
    return rows


def h2_block():
    t = (CASE / ECON).read_text()
    m = re.search(r"stream[ \t]+H2Feed;.*?\n    \}", t, re.S)
    if not m:
        raise SystemExit("hydrogen block not found in the case's economics dictionary")
    return m.group(0)


def product_block():
    t = (CASE / ECON).read_text()
    m = re.search(r"stream[ \t]+ProductNH3;.*?\n    \}", t, re.S)
    if not m:
        raise SystemExit("product block not found in the case's economics dictionary")
    return m.group(0)


def find(block, pattern, what):
    ms = re.findall(pattern, block)
    if not ms:
        raise SystemExit("the case's provenance has no phrase for %s -- not writing" % what)
    return ms[0]


def build():
    hb, pb = h2_block(), product_block()
    sources = {}
    for k, (pat, page, role) in H2_SOURCES.items():
        sources[k] = {"phrase": find(hb, pat, "hydrogen source " + k), "page": page, "role": role}
    base_price = float(re.search(r"price[ \t]+([0-9.]+);", pb).group(1))
    market = {
        "price": base_price,
        "unitValue": find(pb, r"(unit value = value / quantity = [^,]*= 0\.52985 EUR/kg, rounded to 0\.530)", "the unit value"),
        "low": find(pb, r"(low 0\.380 EUR/kg = June 2025)", "the low end"),
        "high": find(pb, r"(high 0\.692 EUR/kg = November 2025)", "the high end"),
        "origin": "Eurostat, Comext, DS-045409, CN 28141000, EU27 import unit value, 2025",
    }
    producers = []
    for pid, h2, scale, skey in PRODUCERS:
        d = run(h2=h2, scale=scale)
        r = record(d)
        kg = r["revenue"] / base_price
        producers.append({
            "id": pid, "hydrogen": h2, "scale": scale, "source": skey,
            "overrides": {"hydrogenPrice": h2, "scale": scale},
            "annualKg": kg, "capacity_kt": kg / 1e6,
            "variable": (r["C_RM"] + r["C_UT"] + r["C_WT"]) / kg,                    # DIRECT variable cost, page arithmetic on engine rows (review D-1)
            "variableTurton": r["breakEven_operating_variable"] / kg,                # Turton's 1.23 (C_RM + C_UT + C_WT) over the production
            "cash": r["productionCostPerKg"], "full": r["breakEven_price_ProductNH3"],
            "FCI": r["FCI"], "NPV": r["NPV"], "run": r,
        })
    base = next(p for p in producers if p["id"] == "C")
    prices = sorted({0.380, 0.692, base_price} | {round(p["cash"], 4) for p in producers})
    price_runs = []
    for pr in prices:
        r = record(run(price=pr))
        price_runs.append({"price": pr, "NPV": r["NPV"], "IRR": r["IRR"]})
    data = {
        "_comment": "GENERATED by bin/curate/c779_cost_curve.py from native runs of tutorials/plant/ammoniaPEQ02_feasibility150bar under scalar overrides; do not edit by hand; --check fails when this file differs from a fresh run.",
        "case": "plant/ammoniaPEQ02_feasibility150bar",
        "construction": "eight producers of one product: one flowsheet under eight sets of a cited hydrogen cost and a scale",
        "market": market, "sources": sources, "producers": producers, "priceRunsC": price_runs,
        "golden": {k: v for k, v in golden().items() if k in KEYS or k.startswith("sens_price_ProductNH3")},
    }
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        sys.exit(0 if OUT.exists() and OUT.read_text() == new else 1)
    OUT.write_text(new)
