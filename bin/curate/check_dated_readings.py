#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_dated_readings -- a page that quotes a law quotes a DATED reading of it.

    bin/curate/check_dated_readings.py             the gate (PRE, file-only)
    bin/curate/check_dated_readings.py --selftest  the sabotage arms

WHY THIS EXISTS (BACKLOG C1011, design review S1-1/S1-3/S1-5, decision R5).  The
chapter "How a heat pump works" quotes Regulation (EU) 2024/573: dates, thresholds,
global warming potentials, quotas.  A law moves.  The design quoted Annex IV point
7(d) from the text as first published, twenty-one months after a corrigendum
(OJ L 2025/90271) had changed it, and it called "not checked" the question whether
the regulation had been corrected at all: it had, nine times.

THE REAL DEFECTS IT WOULD HAVE CAUGHT.
  1. A row quoted from the uncorrected text.  The file records the corrigenda of the
     source and, for each one read, the locators it touches; a row whose locator
     is touched and that does not say which corrigendum corrected it is refused
     (sabotage: strip `correctedBy` from point 7(d)).
  2. A row with no source, locator, quote or address, or whose source has no
     read-on date, consolidated version or corrigenda list: a legal sentence
     with nothing to check it against (sabotage: delete `readOn`).
  3. A quoted row whose source is a secondary report (a news item, a law firm's
     note): the project cites the PRIMARY (CLAUDE.md section 7) (sabotage: mark
     the regulation's source `secondary`).
  4. A second home of a legal number: a date, threshold, quota or global warming
     potential of a row typed again in a lesson module or a .tsx file, where a
     later amendment would leave it behind with no date on screen (sabotage:
     type "1 January 2027" into a step body).  The literals looked for are READ
     from the JSON, not a year pattern.
  5. A screen that does not print the date: the facts module must build the
     screen sentence from the read-on date and the version read, and every law
     card must draw it (sabotage: remove the stamp from a card).

WHAT IT DOES NOT CHECK, said plainly.  It reads files only: it cannot know whether
the law has changed since the read-on date (bin/curate/check_law_currency.py asks
the Publications Office, nightly, and only warns), nor whether a quote equals the
Official Journal (the reading was compared with the text by the builder and the
reviewer).  A number typed in words ("one hundred") is not seen.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAW = ROOT / "gui/src/case/refrigerantLaw.json"
M = ROOT / "gui/src/ui/methods"
LESSON_FILES = ["heatPumpCycleLesson.ts", "coldFromHeatLesson.ts", "HeatPumpCycleTool.tsx", "RefrigerantLawCards.tsx"]
FACTS = "refrigerantLawFacts.ts"
CARDS = "RefrigerantLawCards.tsx"
CARD_FUNCS = ["GwpCard", "QuotaCard", "MarketFinder", "SafetyCard", "MovingCard"]
KINDS = {"prohibition", "rule", "recital", "gwp", "quota", "standard"}
ISO = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def https(u):
    return isinstance(u, str) and u.startswith("https://")


def strip_comments(t):
    t = re.sub(r"/\*.*?\*/", " ", t, flags=re.S)
    return re.sub(r"(?m)^\s*//.*$", " ", t)


def literals(doc):
    """The legal numbers of the rows, as the strings a lesson file could carry them in."""
    out = {}
    for r in doc["rows"]:
        d = r.get("date")
        if d and ISO.match(d):
            y, m, dd = (int(x) for x in d.split("-"))
            out[f"{dd} {MONTHS[m - 1]} {y}"] = f"date of {r['id']}"
            out[d] = f"date of {r['id']}"
        if r["kind"] == "quota" and r.get("tonnesCO2e"):
            t = r["tonnesCO2e"]
            out[f"{t:,}".replace(",", " ")] = f"quota {r['id']}"
            out[str(t)] = f"quota {r['id']}"
        if r["kind"] == "gwp":
            for key in ("gwp100Printed", "gwp20Printed"):
                p = r.get(key)
                if p and re.match(r"^\d[\d ]*$", p) and len(p.replace(" ", "")) >= 3:
                    out[p] = f"{key} of {r['id']}"
        lim = (r.get("limit") or {}).get("gwp")
        if lim and lim >= 100:
            out[f"{lim:,}".replace(",", " ")] = f"threshold of {r['id']}"
            out[str(lim)] = f"threshold of {r['id']}"
    return out


def find_literal(text, lit):
    return re.search(r"(?<![\d.,A-Za-z])" + re.escape(lit) + r"(?![\d])", text) is not None


def check(doc, files):
    """doc: the parsed law file; files: {name: text} of the lesson files and the facts module.  Returns the list of refusals."""
    bad = []
    if not ISO.match(str(doc.get("readOn", ""))):
        bad.append("the file has no top-level readOn (ISO date)")
    srcs = {}
    for s in doc.get("sources", []):
        sid = s.get("id", "?")
        srcs[sid] = s
        for k in ("title", "citation", "readAs", "versionRead", "kind"):
            if not s.get(k):
                bad.append(f"source {sid}: no {k}")
        if not ISO.match(str(s.get("readOn", ""))):
            bad.append(f"source {sid}: no readOn (ISO date)")
        elif ISO.match(str(doc.get("readOn", ""))) and s["readOn"] > doc["readOn"]:
            bad.append(f"source {sid}: readOn {s['readOn']} is after the file's {doc['readOn']}")
        for k in ("eli", "versionUrl"):
            if not https(s.get(k)):
                bad.append(f"source {sid}: {k} is not an https address")
        if not isinstance(s.get("corrigenda"), list) or not isinstance(s.get("amendingActs"), list):
            bad.append(f"source {sid}: the corrigenda and amending acts are not listed (an empty list says none were found)")
        for c in s.get("corrigenda", []) if isinstance(s.get("corrigenda"), list) else []:
            if not c.get("celex") or not ISO.match(str(c.get("date", ""))):
                bad.append(f"source {sid}: a corrigendum without celex or date")
            elif c["date"] > str(doc.get("readOn", "9999")):
                bad.append(f"source {sid}: corrigendum {c['celex']} is dated after the reading")
            if "read" not in c:
                bad.append(f"source {sid}: corrigendum {c.get('celex')} does not say whether it was read")
            elif c["read"] and (not c.get("touches") or not https(c.get("eli")) or not c.get("ref")):
                bad.append(f"source {sid}: corrigendum {c['celex']} was read but names no touched locator, ref or https address")
    ids = set()
    touched = []
    for s in srcs.values():
        for c in s.get("corrigenda", []) if isinstance(s.get("corrigenda"), list) else []:
            for t in c.get("touches", []) or []:
                touched.append((s["id"], t, c.get("celex")))
    for r in doc.get("rows", []):
        rid = r.get("id", "?")
        if rid in ids:
            bad.append(f"row {rid}: duplicate id")
        ids.add(rid)
        if r.get("kind") not in KINDS:
            bad.append(f"row {rid}: kind {r.get('kind')!r}")
        for k in ("locator", "quote"):
            if not str(r.get(k, "")).strip():
                bad.append(f"row {rid}: no {k}")
        if r.get("source") not in srcs:
            bad.append(f"row {rid}: source {r.get('source')!r} is not a source of the file")
            continue
        if not https(r.get("url")):
            bad.append(f"row {rid}: url is not an https address")
        if srcs[r["source"]].get("kind") != "primary":
            bad.append(f"row {rid}: quoted from a source of kind {srcs[r['source']].get('kind')!r}; only a primary source is quoted")
        if r.get("kind") == "prohibition" and not ISO.match(str(r.get("date", ""))):
            bad.append(f"row {rid}: a prohibition without an ISO date")
        for sid, t, celex in touched:
            if sid == r["source"] and str(r.get("locator", "")).startswith(t) and not r.get("correctedBy"):
                bad.append(f"row {rid}: its locator is touched by corrigendum {celex} and the row does not say it is quoted as corrected (correctedBy)")
            if sid == r["source"] and str(r.get("locator", "")).startswith(t) and r.get("correctedBy") and not https(r.get("urlCorrigendum")):
                bad.append(f"row {rid}: corrected row without an https address of the corrigendum")
    # the screen: the facts module builds the sentence from the read-on date and the version; every card draws it
    facts = files.get(FACTS, "")
    m = re.search(r"export function lawScreenLine\(\)[^{]*\{(.*?)\n\}", facts, flags=re.S)
    if not m or "LAW_READ_ON" not in m.group(1) or "versionRead" not in m.group(1):
        bad.append(f"{FACTS}: lawScreenLine() does not build the screen sentence from LAW_READ_ON and versionRead")
    cards = files.get(CARDS, "")
    if "lawScreenLine" not in cards or "data-law-read-on" not in cards:
        bad.append(f"{CARDS}: the stamp does not print lawScreenLine() with the read-on attribute")
    for fn in CARD_FUNCS:
        mm = re.search(r"export function " + fn + r"\b.*?(?=\nexport function |\Z)", cards, flags=re.S)
        if not mm:
            bad.append(f"{CARDS}: card {fn} is missing")
        elif "<LawStamp" not in mm.group(0):
            bad.append(f"{CARDS}: card {fn} does not draw the stamp with the read-on date")
    # no second home of a legal number
    lits = literals(doc)
    for name in LESSON_FILES:
        text = strip_comments(files.get(name, ""))
        for lit, why in lits.items():
            if find_literal(text, lit):
                bad.append(f"{name}: types {lit!r} ({why}); read it from refrigerantLaw.json through refrigerantLawFacts.ts")
    return bad


def load():
    doc = json.loads(LAW.read_text(encoding="utf-8"))
    files = {n: (M / n).read_text(encoding="utf-8") for n in LESSON_FILES + [FACTS] if (M / n).exists()}
    return doc, files


def selftest():
    doc, files = load()
    base = check(doc, files)
    if base:
        print("selftest: the tree itself is red:\n  " + "\n  ".join(base))
        return 1
    import copy
    arms = []

    def arm(name, mutate_doc=None, mutate_files=None, expect=""):
        d = copy.deepcopy(doc)
        f = dict(files)
        if mutate_doc:
            mutate_doc(d)
        if mutate_files:
            mutate_files(f)
        got = check(d, f)
        arms.append((name, bool(got) and any(expect in g for g in got), got[:1]))

    arm("delete readOn", lambda d: d.pop("readOn"), expect="readOn")
    arm("delete a source's readOn", lambda d: d["sources"][0].pop("readOn"), expect="readOn")
    arm("mark the regulation secondary", lambda d: d["sources"][0].update(kind="secondary"), expect="only a primary source")
    arm("strip correctedBy from point 7(d)", lambda d: [r.pop("correctedBy") for r in d["rows"] if r["id"] == "iv-7d"], expect="corrigendum")
    arm("drop a row's quote", lambda d: d["rows"][3].update(quote=""), expect="no quote")
    arm("an http address", lambda d: d["rows"][3].update(url="http://data.europa.eu/eli/reg/2024/573/oj"), expect="https")
    arm("a corrigendum list removed", lambda d: d["sources"][0].pop("corrigenda"), expect="corrigenda")
    arm("type a JSON date into a step", None, lambda f: f.update({"heatPumpCycleLesson.ts": f["heatPumpCycleLesson.ts"] + '\nconst x = "placed after 1 January 2027";'}), expect="1 January 2027")
    arm("type a global warming potential into a step", None, lambda f: f.update({"RefrigerantLawCards.tsx": f["RefrigerantLawCards.tsx"] + '\nconst y = "R-134a is 1 430";'}), expect="1 430")
    arm("remove the stamp from a card", None, lambda f: f.update({CARDS: f[CARDS].replace("<LawStamp />", "", 1)}), expect="stamp")
    arm("screen sentence without the date", None, lambda f: f.update({FACTS: f[FACTS].replace("LAW_READ_ON)} from", "?)} from")}), expect="lawScreenLine")
    ok = True
    for name, fired, first in arms:
        print(f"  {'FIRES' if fired else 'SILENT'}  {name}" + (f"  -> {first[0][:100]}" if first else ""))
        ok = ok and fired
    print("check_dated_readings --selftest: " + ("OK -- every sabotage is refused" if ok else "FAILED"))
    return 0 if ok else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    doc, files = load()
    bad = check(doc, files)
    if bad:
        print("check_dated_readings: FAIL")
        for b in bad:
            print("  " + b)
        return 1
    rows = doc["rows"]
    nprim = sum(1 for r in rows if r["kind"] == "prohibition")
    ncorr = sum(len(s["corrigenda"]) for s in doc["sources"])
    print(f"check_dated_readings: OK -- {len(rows)} law row(s) of {len(doc['sources'])} source(s), read on {doc['readOn']}: every row has locator, quote, "
          f"https address and a primary source; {ncorr} corrigendum(a) listed, each row they touch says it is quoted as corrected; {nprim} Annex IV row(s) dated; "
          f"the screen sentence is built from the read-on date and the version and every law card draws it; no date, threshold, quota or potential of a row is typed "
          f"in {len(LESSON_FILES)} lesson/tool file(s).  NOT checked: that the law has not changed since the read-on date (check_law_currency, nightly), "
          f"or that a quote equals the Official Journal.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
