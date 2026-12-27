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

Per producer, all engine rows: the annual production (`annualProductMass`), the bills per kg
(`directVariableCostPerKg`, C1000 E1), the variable cost per kg with the method's factor 1.23
(`variableCostPerKg`), the cash cost of manufacture per kg (`productionCostPerKg`), the break-even price of
the product (`breakEven_price_ProductNH3`, the full cost), the fixed capital and the NPV at the case's
product price, and the engine's rows of the whole appraisal.
The FORMULA PRICE (C1000 E3): for each share s the product price is declared as `price { base ...;
coefficient s x gamma; stream H2Feed; }` (gamma the hydrogen bought per kg of product) in a case whose
hydrogen costs 1.7, and the case's own `sensitivity` on `price.H2Feed` moves the two prices together to the other
hydrogen costs: two ends per run.  The PRICE OF ELECTRICITY is moved in its own unit (EUR/GJ) by the same block.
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
KEYS = ("annualProductMass", "directVariableCostPerKg", "variableCostPerKg", "C_OL", "productionCostPerKg", "breakEven_price_ProductNH3", "breakEven_price_H2Feed", "breakEven_operating_variable",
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


def extrapolations(out):
    """The cost-correlation extrapolations the engine itself announces (its own EXTRAPOLATIONS AND VALIDITY block): one entry per
    equipment whose SIZE lies outside its cost correlation's fitted range (the pressure factor is the same at every scale and is left out)."""
    seen, res = set(), []
    for ln in out.splitlines():
        m = re.match(r"^\s+- (.+?): (.*purchased cost is EXTRAPOLATED.*|.*cost EXTRAPOLATED.*)$", ln)
        if m and "pressureDesign" not in ln:
            msg = m.group(2).split(" (the correlation")[0].rstrip(", ").strip()
            key = (m.group(1), msg)
            if key not in seen:
                seen.add(key)
                res.append({"locus": m.group(1), "message": msg})
    return res


def run(price=None, h2=None, scale=1.0, rate=None, formula=None, ends=None):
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
    if formula is not None:
        base, coefficient = formula
        p = dst / ECON
        p.write_text(sub1(p.read_text(), r"(stream[ \t]+ProductNH3;\s*\n[ \t]*price[ \t]+)[0-9.]+;",
                          r"\g<1>{ base %.12g; coefficient %.12g; stream H2Feed; }" % (base, coefficient), "price of ProductNH3"))
    for key, (lo, hi) in (ends or {}).items():
        p = dst / "system/postDict"
        p.write_text(sub1(p.read_text(), r"(^[ \t]*%s[ \t]+)\{[^}]*\}" % re.escape(key), r"\g<1>{ absolute ( %.12g %.12g ); }" % (lo, hi), key))
    if rate is not None:
        p = dst / "system/postDict"
        p.write_text(sub1(p.read_text(), r"(^[ \t]*streamFactor[ \t]+)[0-9.]+(;)", r"\g<1>%s\g<2>" % num(rate), "streamFactor"))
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
    d["_extrapolations"] = extrapolations(out)
    return d


def record(d):
    k = d["kpis"]["economics"]
    e = d["economics"]
    rec = {key: k[key] for key in KEYS}
    rec["C_WT"] = k.get("C_WT", 0.0)   # the engine costs no waste treatment (0 when the row is absent)
    rec["revenue"] = e["revenue"]
    rec["IRR"] = e.get("IRR")
    rec["operatingHours"] = e["operatingHours"]
    rec["costExtrapolations"] = d.get("_extrapolations", [])
    return rec


def sens(d, name):
    """The published row of one input of the case's sensitivity."""
    rows = [x for x in d["economics"]["sensitivity"]["inputs"] if x["input"] == name]
    if len(rows) != 1:
        raise SystemExit("sensitivity row '%s' found %d times" % (name, len(rows)))
    return rows[0]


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


SCALES = [0.25, 0.5, 1.0, 2.0, 4.0]                          # at hydrogen 2.0 (step 7)
H2_GRID = [1.5 + 0.5 * i for i in range(18)]                 # 1.5 .. 10 (the live knob of step 7)
RATES = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95]   # streamFactor at hydrogen 1.7 (step 10)
RATE_PRICES = [0.530, 0.692]
IDX_H2 = [1.7, 2.0, 2.8, 3.9, 8.0]                           # the hydrogen costs of the contract families
IDX_SHARES = [0.0, 0.25, 0.5, 0.75, 1.0, 1.23]               # share of the hydrogen cost passed to the product price
IDX_BASE_H2, IDX_BASE_PRICE = 1.7, 0.692
IDX_ENDS = [(2.0, 8.0), (2.8, 3.9)]                          # the ends of the two sensitivities of each share
POWER_MWH = [0.0, 50.0, 200.0, 400.0]                        # price of electricity, EUR/MWh: free, half, twice and four times the catalogue's round figure
TABLETS = {  # label, case path under tutorials/
    "apalutamide01_tablets": "batch/plant/apalutamide01_tablets",
    "donepezil01_tablets": "batch/plant/donepezil01_tablets",
}
ROYALTY_CASE = ROOT / "tutorials/steady/economics/economics04_building_royalty_breakeven"


def golden_of(case_dir, keys):
    rows = {}
    for ln in (case_dir / "expected").read_text().splitlines():
        w = ln.split()
        if len(w) >= 4 and w[0] == "kpi" and w[1] == "economics" and w[2] in keys:
            rows[w[2]] = float(w[3])
    missing = [k for k in keys if k not in rows]
    if missing:
        raise SystemExit("%s: golden rows %s not found" % (case_dir.name, missing))
    return rows


def royalty_block():
    t = (ROYALTY_CASE / "system/postDict").read_text()
    m = re.search(r"royalty\s*\{(.*?)\}", t, re.S)
    if not m:
        raise SystemExit("royalty block not found in economics04")
    b = m.group(1)
    g = lambda k: re.search(r"^\s*%s\s+([^;]+);" % k, b, re.M).group(1).strip().strip('"')
    return {"rate": float(g("rate")), "basis": g("basis"), "expiry": int(g("expiry")), "source": g("source")}


def rows_of(r):
    return {k: r[k] for k in ("productionCostPerKg", "breakEven_price_ProductNH3", "breakEven_operating_variable", "breakEven_operating_fixed",
                              "C_RM", "C_UT", "FCI", "NPV", "revenue", "IRR")}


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
        kg = r["annualProductMass"]
        producers.append({
            "id": pid, "hydrogen": h2, "scale": scale, "source": skey,
            "overrides": {"hydrogenPrice": h2, "scale": scale},
            "annualKg": kg, "capacity_kt": kg / 1e6,
            "variable": r["directVariableCostPerKg"],                                # the engine's bills per kg (C1000 E1; review D-1)
            "variableTurton": r["variableCostPerKg"],                                # with the method's 1.23
            "cash": r["productionCostPerKg"], "full": r["breakEven_price_ProductNH3"],
            "FCI": r["FCI"], "NPV": r["NPV"], "run": r,
        })
    base = next(p for p in producers if p["id"] == "C")
    prices = sorted({0.380, 0.692, base_price} | {round(p["cash"], 4) for p in producers})
    price_runs = []
    for pr in prices:
        r = record(run(price=pr))
        price_runs.append({"price": pr, "NPV": r["NPV"], "IRR": r["IRR"]})

    scale_runs = []
    for f in SCALES:
        r = record(run(h2=2.0, scale=f))
        scale_runs.append({"scale": f, "FCI": r["FCI"], "cash": r["productionCostPerKg"], "full": r["breakEven_price_ProductNH3"],
                           "costExtrapolations": r["costExtrapolations"], "C_OL_unused": None})
    for s in scale_runs:
        del s["C_OL_unused"]
    h2_runs = []
    for h in H2_GRID:
        r = record(run(h2=h))
        h2_runs.append({"hydrogen": h, "cash": r["productionCostPerKg"], "full": r["breakEven_price_ProductNH3"],
                        "breakEven_price_H2Feed": r["breakEven_price_H2Feed"], "C_RM": r["C_RM"], "NPV": r["NPV"]})
    kgC = base["annualKg"]
    a, b = next(x for x in h2_runs if x["hydrogen"] == 2.0), next(x for x in h2_runs if x["hydrogen"] == 3.0)
    h2_per_kg = (b["C_RM"] - a["C_RM"]) / (b["hydrogen"] - a["hydrogen"]) / kgC   # kg of hydrogen bought per kg of ammonia: the slope of the raw-material bill
    rate_runs = []
    for rate in RATES:
        for pr in RATE_PRICES:
            r = record(run(h2=IDX_BASE_H2, price=pr, rate=rate))
            rate_runs.append({"rate": rate, "price": pr, "cash": r["productionCostPerKg"], "full": r["breakEven_price_ProductNH3"], "C_RM": r["C_RM"],
                              "C_UT": r["C_UT"], "NPV": r["NPV"], "revenue": r["revenue"],
                              "breakEven_operating_variable": r["breakEven_operating_variable"], "breakEven_operating_fixed": r["breakEven_operating_fixed"]})
    idx_runs, idx_formulas = [], []
    for sh in IDX_SHARES:
        coefficient = sh * h2_per_kg
        base_of = IDX_BASE_PRICE - coefficient * IDX_BASE_H2
        idx_formulas.append({"share": sh, "base": base_of, "coefficient": coefficient})
        at = {}
        for lo, hi in IDX_ENDS:
            d = run(h2=IDX_BASE_H2, formula=(base_of, coefficient), ends={"price.H2Feed": (lo, hi)})
            s = sens(d, "price.H2Feed")
            if (s["valueLow"], s["valueHigh"]) != (lo, hi):
                raise SystemExit("the ends of price.H2Feed came back as %s, %s" % (s["valueLow"], s["valueHigh"]))
            at[IDX_BASE_H2], at[lo], at[hi] = record(d)["NPV"], s["NPV_low"], s["NPV_high"]
        for h in IDX_H2:
            idx_runs.append({"hydrogen": h, "share": sh, "price": base_of + coefficient * h, "NPV": at[h]})
    power = []
    for lo, hi in ((POWER_MWH[0], POWER_MWH[2]), (POWER_MWH[1], POWER_MWH[3])):
        d = run(ends={"utility.electricity": (lo / 3.6, hi / 3.6)})
        s = sens(d, "utility.electricity")
        power += [{"eurPerMWh": lo, "eurPerGJ": s["valueLow"], "NPV": s["NPV_low"]}, {"eurPerMWh": hi, "eurPerGJ": s["valueHigh"], "NPV": s["NPV_high"]}]
        lines = [u for u in d["utilityAllocation"] if u["utility"] == "electricity"]
        electricity = {"baseEurPerGJ": s["baseValue"], "kW": sum(u["duty_kW"] for u in lines), "eurPerHour": sum(u["eur_h"] for u in lines),
                       "operatingHours": d["economics"]["operatingHours"], "NPV": record(d)["NPV"]}
    electricity["runs"] = sorted(power, key=lambda x: x["eurPerMWh"])
    specialty = [{"case": name, "path": "tutorials/" + path,
                  "rows": golden_of(ROOT / "tutorials" / path, ("breakEven_operating_variable", "breakEven_operating_fixed", "breakEven_operating_fraction", "productionCostPerKg"))}
                 for name, path in TABLETS.items()]
    royalty = dict(royalty_block(), case="steady/economics/economics04_building_royalty_breakeven",
                   rows=golden_of(ROYALTY_CASE, ("royalty_total", "royalty_years", "COM_d", "C_RM")))
    data = {
        "_comment": "GENERATED by bin/curate/c779_cost_curve.py from native runs of tutorials/plant/ammoniaPEQ02_feasibility150bar under scalar overrides; do not edit by hand; --check fails when this file differs from a fresh run.",
        "case": "plant/ammoniaPEQ02_feasibility150bar",
        "construction": "eight producers of one product: one flowsheet under eight sets of a cited hydrogen cost and a scale",
        "market": market, "sources": sources, "producers": producers, "priceRunsC": price_runs,
        "golden": {k: v for k, v in golden().items() if k in KEYS or k.startswith("sens_price_ProductNH3")},
        "scaleRuns": scale_runs, "hydrogenRuns": h2_runs, "h2PerKgProduct": h2_per_kg, "rateRuns": rate_runs,
        "indexedRuns": idx_runs, "indexedFormulas": idx_formulas, "electricity": electricity, "indexedBase": {"hydrogen": IDX_BASE_H2, "price": IDX_BASE_PRICE},
        "specialty": specialty, "royalty": royalty,
    }
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        sys.exit(0 if OUT.exists() and OUT.read_text() == new else 1)
    OUT.write_text(new)
