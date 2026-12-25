#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c139_network_rows -- writes gui/src/ui/methods/chemicalNetworkTable.json.

The chapter `chemical-network` (BACKLOG C139) reads here every number that the
engine, a record of the catalogue or a public source gives it.

  aniline    the recipe of plant/aniline01_gas_phase, READ from its shipped
             `expected` file (streams, compositions of the product, duties) and
             the molar masses of the records.  The plant takes nine minutes and
             its shipped output carries every number used here, so no run is made
  hda        plant/hda, a run: toluene, hydrogen and methane per tonne of the
             benzene in the product stream
  acetone    plant/acetonePlant, a run: isopropanol per tonne of the acetone
             sold, the gas that carries the hydrogen, the low-pressure steam
  cell       a balance written from steady/reactors/conversion01_hda with
             2 NaCl + 2 H2O -> Cl2 + H2 + 2 NaOH at conversion 1.  There is no
             electrolysis unit: the electricity of the page comes from the EU
             reference document
  cracking   steady/reactors/cracking01_ethane_sundaram_froment, a run
  records    molar mass, normal boiling point and ideal-gas formation enthalpy
             of the catalogue; the naphtha slate of the routes record; the
             boiling temperature of the 11 bar steam header
  ammonia    hydrogen per kilogram of ammonia and the cited cost of hydrogen,
             from chemicalCompetitionTable.json (their home)
  public     Eurostat rows: value, quantity, flag and rounding base of sold
             production, total production, trade, and two energy prices

  python3 bin/curate/c139_network_rows.py                   write the table
  python3 bin/curate/c139_network_rows.py --check           refuse a stale table
  python3 bin/curate/c139_network_rows.py --refresh-public  fetch the public rows again, then write

Only --refresh-public uses the network.  The other two read the public block of
the table and refuse it when its sha256 no longer matches its content.
"""
import csv
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/chemicalNetworkTable.json"
COMPETITION = ROOT / "gui/src/ui/methods/chemicalCompetitionTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
SKIP = shutil.ignore_patterns("reports", "converged", "expected", "expected.props")
YEARS = list(range(2019, 2025))

PRODUCTS = {
    "chlorine": "20132111", "caustic": "20132527", "dichloroethane": "20141353", "vinylChloride": "20141371", "pvc": "20163010",
    "ethylene": "20141130", "propylene": "20141140", "benzene": "20141223", "toluene": "20141225", "aniline": "20144151",
    "acetone": "20146211", "methanol": "20142210", "ammonia": "20151075", "urea": "20153130", "sulfuricAcid": "20132434", "hydrogen": "20111150",
}
CUSTOMS = {"ammonia": "28141000", "sulfuricAcid": "28070000"}      # trade that the production dataset leaves empty
COMPONENTS = {
    "chlorine": "Cl2", "hydrogen": "H2", "caustic": "NaOH", "salt": "NaCl", "water": "water", "methane": "CH4", "carbonDioxide": "CO2",
    "ethylene": "ethylene", "propylene": "propylene", "vinylChloride": "vinylChloride", "dichloroethane": "Dichloroethane", "methanol": "methanol",
    "ammonia": "NH3", "benzene": "benzene", "toluene": "toluene", "aniline": "aniline", "acetone": "acetone", "nitrobenzene": "nitrobenzene",
    "isopropanol": "isopropanol", "sulfuricAcid": "H2SO4",
}


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


# ---- the runs -----------------------------------------------------------------------------------------

def solve(case):
    p = subprocess.run([str(binary("choupoSolve")), str(case)], env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("%s failed (rc %d): %s" % (case.name, p.returncode, (p.stdout + p.stderr)[-600:]))
    text = p.stdout
    res = json.loads(text[text.index("<<<Choupo:result-begin>>>") + 25:text.index("<<<Choupo:result-end>>>")])
    with open(case / "reports/balances/massBalance.csv") as f:
        balance = {r["component"]: {"in": float(r["in_kg_per_h"] or 0), "out": float(r["out_kg_per_h"] or 0), "net": float(r["net_kg_per_h"] or 0)}
                   for r in csv.DictReader(f)}
    return res, balance


def shipped(rel):
    tmp = Path(tempfile.mkdtemp(prefix="c139_"))
    try:
        case = tmp / Path(rel).name
        shutil.copytree(ROOT / "tutorials" / rel, case, ignore=SKIP)
        return solve(case)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def cell_case():
    """The balance of a chlor-alkali cell on the shipped conversion reactor: other components, one other reaction."""
    tmp = Path(tempfile.mkdtemp(prefix="c139_"))
    try:
        case = tmp / "cell"
        shutil.copytree(ROOT / "tutorials/steady/reactors/conversion01_hda", case, ignore=SKIP)
        (case / "constant/reactions").write_text(
            "cell\n{\n    limitingReactant  NaCl;\n    stoichiometry\n    (\n"
            + "".join("        { component %s; nu %d; }\n" % s for s in (("NaCl", -2), ("water", -2), ("Cl2", 1), ("H2", 1), ("NaOH", 2)))
            + "    );\n}\n")
        thermo = case / "constant/thermoPhysPropDict"
        text, n = re.subn(r"components\s*\([^)]*\);", "components ( NaCl water Cl2 H2 NaOH );", thermo.read_text())
        flow = case / "system/flowsheetDict"
        topo, m = re.subn(r"reaction\s+\w+;", "reaction cell;", flow.read_text())
        topo, k = re.subn(r"conversion\s+[\d.]+;", "conversion 1.0;", topo)
        if (n, m, k) != (1, 1, 1):
            sys.exit("conversion01_hda left the form this recorder edits: %s" % ((n, m, k),))
        thermo.write_text(text)
        flow.write_text(topo)
        for name in ("feed", "product"):
            f = case / "0" / name
            t, n = re.subn(r"componentMolarFlows\s*\{[^}]*\}", "componentMolarFlows\n{\n    NaCl 2 kmol/h;\n    water 20 kmol/h;\n}", f.read_text())
            if n != 1:
                sys.exit("0/%s of conversion01_hda has no componentMolarFlows block" % name)
            f.write_text(re.sub(r"\bT\s+[\d.]+ K;", "T 363.15 K;", t))
        return solve(case)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- the records --------------------------------------------------------------------------------------------

def scalar(text, key):
    m = re.search(r"^\s*%s\s+(-?[\d.eE+-]+)\s*;" % key, text, flags=re.M)
    return float(m.group(1)) if m else None


def records():
    out = {}
    for name, rec in COMPONENTS.items():
        t = (ROOT / "data/standards/components" / (rec + ".dat")).read_text()
        out[name] = {"record": rec, "M": scalar(t, "MW"), "Tb": scalar(t, "Tb"), "Hf": scalar(t, "dHf_298")}
    water = (ROOT / "data/standards/components/water.dat").read_text()
    out["water"]["HvapStandard"] = scalar(water, "dH_298")
    return out


def naphtha():
    t = (ROOT / "data/standards/routes/feedstocks.dat").read_text()
    t = t[t.index("naphthaSteamCracking;"):]
    band = lambda c: [float(v) for v in re.search(r"component %s;\s+massPerKgFeed \( ([\d.]+) ([\d.]+) \)" % c, t).groups()]
    return {"ethylene": band("ethylene"), "propylene": band("propylene")}


# ---- the aniline plant, from its shipped output ----------------------------------------------------------------

def aniline(rec):
    rows = {}
    for line in (ROOT / "tutorials/plant/aniline01_gas_phase/expected").read_text().splitlines():
        w = line.split()
        if len(w) >= 4 and w[0] in ("stream", "kpi", "utility"):
            rows[tuple(w[:3])] = float(w[3])
    for feed, comp in (("nbFeed", "nitrobenzene"), ("h2Makeup", "H2"), ("bfw", "water")):      # each feed is one pure component
        flows = re.search(r"componentMolarFlows\s*\{([^}]*)\}", (ROOT / "tutorials/plant/aniline01_gas_phase/0" / feed).read_text()).group(1)
        names = [l.split()[0] for l in flows.strip().splitlines() if l.strip() and float(l.split()[1]) > 0]
        if names != [comp]:
            sys.exit("aniline01_gas_phase: feed %s is no longer pure %s" % (feed, comp))
    F = lambda s: 3600 * rows[("stream", s, "F")]
    T = lambda s: rows[("stream", s, "T")]
    Q = lambda u, k="Q_kW": rows[("kpi", u, k)]
    kg = F("anilineProduct") * rows[("kpi", "rectify", "x_D_aniline")] * rec["aniline"]["M"]
    nb = F("nbFeed") * rec["nitrobenzene"]["M"]
    return {
        "product_kg_h": r7(kg), "nitrobenzene_kg_h": r7(nb), "hydrogen_kg_h": r7(F("h2Makeup") * rec["hydrogen"]["M"]), "steam_kg_h": r7(F("steam") * rec["water"]["M"]),
        "converted": rows[("kpi", "reactor", "X_nitrobenzene")],
        "effluent_kW": -Q("steamGen"), "effluent_T": [T("effluent"), T("effluent160")], "effluent_latent_kW": Q("steamGen", "Q_latent_kW"),
        "feed_kW": Q("preheat"), "feed_sensible_kW": Q("preheat", "Q_sensible_kW"), "feed_T": [T("mixed"), T("reactorIn")],
        "cooler_kW": -Q("cooler"), "compressor_kW": Q("recycleComp", "W_shaft_kW"),
        "columns_kW": r7(Q("rectify", "Q_reboiler_kW") + Q("dewater", "Q_reboiler_kW") + Q("dewater", "Q_refluxHeater_kW") + Q("preheatOrg")),
        "columns_T": [T("organicHot"), rows[("kpi", "dewater", "T_bottom")]],
    }


# ---- the public rows ------------------------------------------------------------------------------------------------

def fetch():
    import urllib.request

    def get(url):
        return json.load(urllib.request.urlopen(url, timeout=90))
    comext = "https://ec.europa.eu/eurostat/api/comext/dissemination/statistics/1.0/data/"
    prices = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
    updated, products, customs, energy = {}, {}, {}, {}
    for name, code in PRODUCTS.items():
        products[name] = {"code": code, "years": {}}
        for y in YEARS:
            r = {}
            for ds in ("DS-059358", "DS-059359"):
                d = get("%s%s?format=JSON&reporter=EU27_2020&product=%s&time=%d" % (comext, ds, code, y))
                updated[ds] = d["updated"]
                r.update({k: d["value"].get(str(i)) for k, i in d["dimension"]["indicators"]["category"]["index"].items()})
            products[name]["quantityUnit"] = r["QNTUNIT"]
            flag = lambda k: (r.get(k) or "").strip(":") or None
            products[name]["years"][str(y)] = {
                "value": r["PRODVAL"], "valueFlag": flag("PVALFLAG"), "valueBase": r["PVALBASE"],
                "sold": r["PRODQNT"], "soldFlag": flag("PQNTFLAG"), "soldBase": r["PQNTBASE"],
                "made": r["APRODQNT"], "madeFlag": flag("APQNTFLAG"), "madeBase": r["APQNTBASE"],
                "exports": r["EXPQNT"], "imports": r["IMPQNT"],
            }
    for name, code in CUSTOMS.items():
        d = get(comext + "DS-045409?format=JSON&freq=A&reporter=EU27_2020&partner=EXT_EU27_2020&product=%s&flow=1&flow=2"
                "&indicators=VALUE_IN_EUROS&indicators=QUANTITY_IN_100KG&%s" % (code, "&".join("time=%d" % y for y in YEARS + [2025])))
        updated["DS-045409"] = d["updated"]
        ix = {k: d["dimension"][k]["category"]["index"] for k in ("flow", "indicators", "time")}
        ni, nt = len(ix["indicators"]), len(ix["time"])
        at = lambda fl, ind, y: d["value"][str((ix["flow"][fl] * ni + ix["indicators"][ind]) * nt + ix["time"][y])]
        customs[name] = {"code": code, "years": {y: {
            "importValue": at("1", "VALUE_IN_EUROS", y), "imports": r7(100 * at("1", "QUANTITY_IN_100KG", y)),
            "exportValue": at("2", "VALUE_IN_EUROS", y), "exports": r7(100 * at("2", "QUANTITY_IN_100KG", y))} for y in ix["time"]}}
    for name, ds, siec, band in (("electricity", "nrg_pc_205", "E7000", "MWH_GE150000"), ("gas", "nrg_pc_203", "G3000", "GJ_GE4000000")):
        d = get("%s%s?format=JSON&geo=EU27_2020&currency=EUR&tax=X_TAX&unit=KWH&siec=%s&nrg_cons=%s&sinceTimePeriod=2019-S1" % (prices, ds, siec, band))
        updated[ds] = d["updated"]
        half = {t: d["value"].get(str(i)) for t, i in d["dimension"]["time"]["category"]["index"].items()}
        energy[name] = {"dataset": ds, "band": band, "halves": half}
    return {"fetched": date.today().isoformat(), "updated": updated, "products": products, "customs": customs, "energy": energy}


def digest(block):
    return hashlib.sha256(json.dumps(block, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def public(refresh):
    if refresh:
        return fetch()
    if not OUT.exists():
        sys.exit("c139_network_rows: no table yet; run with --refresh-public once")
    have = json.loads(OUT.read_text())
    if digest(have["public"]) != have["publicSha256"]:
        sys.exit("c139_network_rows: the public rows of %s were edited by hand; run with --refresh-public" % OUT.relative_to(ROOT))
    return have["public"]


# ---- the table ---------------------------------------------------------------------------------------------------------

def build(refresh):
    rec = records()
    rows = public(refresh)
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(shipped, c) for c in ("plant/hda", "plant/acetonePlant", "steady/reactors/cracking01_ethane_sundaram_froment")] + [pool.submit(cell_case)]
        (hda, hb), (ace, ab), (_, cb), (_, eb) = [j.result() for j in jobs]
    part = lambda res, s, c: r7(res["streams"][s]["F"] * 3600 * res["streams"][s]["composition"][c] * res["componentMolarMass"][c])
    comp = json.loads(COMPETITION.read_text())
    duties = expected_duties("acetonePlant")
    lp = sum(v for k, v in duties.items() if k[1] == "heating.steamLP.duty_kW")
    out = {
        "_comment": "WRITTEN by bin/curate/c139_network_rows.py from native runs, records and Eurostat; --check re-runs the four fast ones. Do not edit.",
        "records": rec, "naphtha": naphtha(), "steamBoils": scalar((ROOT / "data/standards/utilities/steamMP.dat").read_text().replace(" K;", ";"), "T_in"),
        "aniline": aniline(rec),
        "hda": {"benzene_kg_h": part(hda, "Benzene", "benzene"), "toluene_kg_h": r7(hb["toluene"]["in"]), "hydrogen_kg_h": r7(hb["H2"]["in"]),
                "methane_net_kg_h": r7(hb["CH4"]["net"]), "reactor_kW": r7(hda["kpis"]["Reactor"]["Q_kW"]), "flash_kW": r7(-hda["kpis"]["HPFlash"]["Q_kW"]),
                "closure": r7(100 * hb["TOTAL"]["out"] / hb["TOTAL"]["in"])},
        "acetone": {"acetone_kg_h": part(ace, "acetoneProduct", "acetone"), "made_kg_h": r7(ab["acetone"]["net"]), "isopropanol_kg_h": r7(ab["isopropanol"]["in"]),
                    "gas_hydrogen_kg_h": part(ace, "offgas", "H2"), "gas_acetone_kg_h": part(ace, "offgas", "acetone"), "gas_kg_h": r7(ace["streams"]["offgas"]["F_mass"] * 3600),
                    "steam_kW": r7(lp), "steam_T": max(v for k, v in duties.items() if k[1] == "heating.steamLP.T"), "reactor_kW": r7(ace["kpis"]["reactor"]["Q_kW"]), "closure": r7(100 * ab["TOTAL"]["out"] / ab["TOTAL"]["in"])},
        "cell": {"chlorine": r7(eb["Cl2"]["out"]), "caustic": r7(eb["NaOH"]["out"]), "hydrogen": r7(eb["H2"]["out"]), "salt": r7(eb["NaCl"]["in"]),
                 "water": r7(-eb["water"]["net"]), "closure": r7(100 * eb["TOTAL"]["out"] / eb["TOTAL"]["in"])},
        "cracking": {"ethane_in": r7(cb["ethane"]["in"]), "ethane_out": r7(cb["ethane"]["out"]), "ethylene": r7(cb["ethylene"]["out"]), "propylene": r7(cb["propylene"]["out"])},
        "ammonia": {"hydrogenPerKg": comp["h2PerKgProduct"], "hydrogenCost": next(p["hydrogen"] for p in comp["producers"] if p["source"] == "B"), "hydrogenSays": comp["sources"]["B"]["phrase"]},
        "publicSha256": digest(rows), "public": rows,
    }
    return out


def expected_duties(case):
    out = {}
    for line in (ROOT / "tutorials/plant" / case / "expected").read_text().splitlines():
        w = line.split()
        if len(w) >= 4 and w[0] == "utility":
            out[(w[1], w[2])] = float(w[3])
    return out


def main(argv):
    text = json.dumps(build("--refresh-public" in argv), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"([\[{])\s+([^{}\[\]]+?)\s+([\]}])", lambda m: m.group(1) + " " + re.sub(r"\s+", " ", m.group(2)) + " " + m.group(3), text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c139_network_rows: %s is stale; run bin/curate/c139_network_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
