#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_law_currency -- NIGHTLY, network, a WARNING and never a red.

    bin/curate/check_law_currency.py             ask the Publications Office
    bin/curate/check_law_currency.py --selftest  the sabotage (a corrigendum dropped from the record)

WHY THIS EXISTS (BACKLOG C1011, design review S1-1, decision R5).  The dated reading
of Regulation (EU) 2024/573 (gui/src/case/refrigerantLaw.json) is a photograph.
The design that preceded it quoted Annex IV point 7(d) from the text as first
published, 21 months after a corrigendum had changed it; one SPARQL query to the
Publications Office finds that corrigendum.  This gate runs that query and
compares what it lists (the corrigenda and the consolidated versions of the
CELEX number) with what the file recorded on its read-on date: an act listed
that the file does not record, a consolidated version other than the one read, or
a corrigendum dated after the read-on date is a WARNING with the address to
read.  It never fails the suite: the network can be down, and a newer
corrigendum is not a defect of the tree but the reason to read again.

WHAT IT DOES NOT CHECK.  Amending acts are looked for by the same listing (the
works whose CELEX begins with the base number); an act that amends the
regulation without carrying that number is not found.  It does not read the new
text.  The check_dated_readings gate (PRE) is the file-only half.
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAW = ROOT / "gui/src/case/refrigerantLaw.json"
ENDPOINT = "https://publications.europa.eu/webapi/rdf/sparql"
BASE = "32024R0573"
CONS = "02024R0573"
QUERY = f"""PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
SELECT ?celex ?date WHERE {{
 ?w cdm:resource_legal_id_celex ?celex .
 FILTER(STRSTARTS(STR(?celex),"{BASE}R") || STRSTARTS(STR(?celex),"{CONS}"))
 OPTIONAL {{ ?w cdm:work_date_document ?date }}
}} ORDER BY ?celex"""


def listing():
    url = ENDPOINT + "?" + urllib.parse.urlencode({"query": QUERY})
    req = urllib.request.Request(url, headers={"Accept": "text/csv", "User-Agent": "choupo-law-currency/1"})
    with urllib.request.urlopen(req, timeout=90) as r:
        text = r.read().decode("utf-8")
    rows = [ln.replace('"', "").split(",") for ln in text.strip().splitlines()[1:]]
    return {c: d for c, d in (row[:2] for row in rows if len(row) >= 2)}


def compare(found, doc):
    src = next(s for s in doc["sources"] if s["id"] == "reg-2024-573")
    recorded = {c["celex"] for c in src["corrigenda"]}
    read_cons = src["versionRead"].split()[0]
    warn = []
    for celex, date in found.items():
        if celex.startswith(CONS):
            if celex != read_cons:
                warn.append(f"a consolidated version other than the one read: {celex} ({date}), read {read_cons}; https://publications.europa.eu/resource/celex/{celex}")
        elif celex not in recorded:
            warn.append(f"corrigendum {celex} ({date}) is not in the record of the reading ({doc['readOn']}); read it and update refrigerantLaw.json")
    return warn


def main():
    doc = json.loads(LAW.read_text(encoding="utf-8"))
    if "--selftest" in sys.argv:
        found = {c["celex"]: c["date"] for c in next(s for s in doc["sources"] if s["id"] == "reg-2024-573")["corrigenda"]}
        found[doc["sources"][0]["versionRead"].split()[0]] = doc["readOn"]
        if compare(found, doc):
            print("selftest: the record itself differs from itself")
            return 1
        doc2 = json.loads(json.dumps(doc))
        doc2["sources"][0]["corrigenda"] = [c for c in doc2["sources"][0]["corrigenda"] if c["celex"] != "32024R0573R(05)"]
        w = compare(found, doc2)
        ok = len(w) == 1 and "R(05)" in w[0]
        print("check_law_currency --selftest: " + ("OK -- dropping corrigendum R(05) from the record is warned" if ok else "FAILED"))
        return 0 if ok else 1
    try:
        found = listing()
    except Exception as e:  # the network is not a defect of the tree
        print(f"check_law_currency: WARNING -- the Publications Office could not be asked ({type(e).__name__}); nothing compared")
        return 0
    warn = compare(found, doc)
    if warn:
        print(f"check_law_currency: WARNING -- {len(warn)} change(s) after the reading of {doc['readOn']}:")
        for w in warn:
            print("  " + w)
    else:
        print(f"check_law_currency: OK -- the Publications Office lists {len(found)} act(s) of {BASE}/{CONS}; all are in the record of the reading of {doc['readOn']}.  "
              "NOT checked: amending acts that do not carry the CELEX base; the text of any new act.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
