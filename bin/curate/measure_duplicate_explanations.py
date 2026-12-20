#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""measure_duplicate_explanations -- C720 F0: how often the same concept is explained again.

    bin/curate/measure_duplicate_explanations.py [units.json] [--tsv out.tsv]

READ-ONLY.  It is a MEASUREMENT, never a gate: its output is a list to read.
With no units.json it asks `concept_links.mjs --units` for the sections the
application itself resolves (docs/design/c720-fold-duplicate-explanations.md,
Appendix A).  Signals per (concept, section of ANOTHER tool): T title, E
equal equation, L same left-hand side, D defining phrase, W glossed symbol,
V derivation.  The canonical form below is a COPY FOR READING ONLY: the one
authority is `canonEquation` in gui/tests/conceptLinks.test.ts (rule D2);
where the two disagree the test is right."""
import json, re, subprocess, sys, unicodedata, collections, pathlib

MARK = re.compile(r"\{@([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^{}|]*))?\}")
def strip_marks(t):
    return MARK.sub(lambda m: m.group(2) if m.group(2) is not None else m.group(1).replace("-", " "), t)
def fold(s):
    s = unicodedata.normalize("NFKD", strip_marks(s))
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r"[-\u2010-\u2015]", " ", s)
def term_rx(terms):
    alts = sorted({re.escape(fold(t)) for t in terms}, key=len, reverse=True)
    return re.compile(r"(?<![a-z0-9])(?:" + "|".join(alts) + r")(?![a-z0-9])")

# --- canonical equations --------------------------------------------------
SPACING = re.compile(r"\\(?:left|right|big|Big|bigg|Bigg|displaystyle|textstyle|,|!|;|:|quad|qquad)(?![a-zA-Z])|\\ |[\s~]")
SPLIT = re.compile(r"\\qquad|\\quad|\\\\|;\s|,\s*\;|\\text\{\s*(?:and|with|where|so|,)\s*\}")
def canon(eq):
    eq = re.sub(r"\\(?:mathrm|text|mathit|operatorname)\{([^{}]*)\}", r"\1", eq)
    eq = re.sub(r"\\[dt]frac", r"\\frac", eq)
    eq = re.sub(r"\\(?:begin|end)\{(?:aligned|alignedat|align|gathered|split)\}", "", eq)
    eq = eq.replace("&", "")
    eq = re.sub(r"([_^])\{([A-Za-z0-9])\}", r"\1\2", eq)
    eq = SPACING.sub("", eq)
    return eq.strip(".,;")
def equations(formula):
    out = []
    for part in SPLIT.split(formula or ""):
        c = canon(part)
        if "=" in c and len(c) >= 8: out.append(c)
    return out
def lhs(c):
    return c.split("=", 1)[0]

DEF = re.compile(r"\b(is defined (as|by)|defined as|is the ratio|the ratio of|is the product of|is called|compares the|measures the|is the name)\b")
def sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.;])\s+(?=[A-Z\\(])", strip_marks(text)) if s.strip()]

def main():
    arg = next((a for a in sys.argv[1:] if a.endswith(".json")), None)
    if arg:
        d = json.load(open(arg))
    else:
        root = pathlib.Path(__file__).resolve().parents[2]
        r = subprocess.run(["node", str(root / "bin" / "curate" / "concept_links.mjs"), "--units"],
                           capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit("measure_duplicate_explanations: concept_links.mjs --units failed:\n" + r.stderr)
        d = json.loads(r.stdout)
    units = d["units"]; concepts = d["concepts"]
    homes = {}
    for u in units:
        for cid in u["defines"]: homes[cid] = u
    rows = []
    for c in concepts:
        h = homes[c["id"]]; rx = term_rx(c["terms"])
        nots = [fold(n) for n in c.get("not", [])]
        h_eqs = set(equations(h["row"].get("formula")))
        for dv in h["row"].get("derivation", []) or []: h_eqs |= set(equations(dv.get("eq")))
        h_lhs = {lhs(e) for e in equations(h["row"].get("formula"))}
        # the symbols the home glosses BY the concept's name
        h_syms = {canon(g["sym"]) for g in h["row"].get("where", []) or [] if rx.search(fold(g.get("means", "")))}
        for u in units:
            if u["tool"] == h["tool"]: continue
            r = u["row"]
            title = fold(u["title"])
            for n in nots: title = title.replace(n, " ")
            ev = {}
            if rx.search(title): ev["T"] = u["title"]
            eqs = equations(r.get("formula"))
            d_eqs = [e for dv in (r.get("derivation") or []) for e in equations(dv.get("eq"))]
            same = [e for e in eqs + d_eqs if e in h_eqs]
            if same: ev["E"] = same[0]
            same_lhs = [e for e in eqs if lhs(e) in h_lhs and e not in h_eqs]
            if same_lhs: ev["L"] = same_lhs[0]
            body = " ".join([r.get("body", ""), r.get("note", "") or ""])
            ds = []
            for s in sentences(body):
                f = fold(s)
                for n in nots: f = f.replace(n, " ")
                m = rx.search(f)
                if m and DEF.search(f): ds.append(s)
            if ds: ev["D"] = ds[0]
            w = [g for g in (r.get("where") or []) if canon(g["sym"]) in h_syms]
            if w: ev["W"] = w[0]["sym"] + " = " + w[0]["means"]
            mentions = bool(rx.search(fold(body))) or "T" in ev
            if r.get("derivation") and ("T" in ev or "E" in ev or ("L" in ev and mentions)): ev["V"] = str(len(r["derivation"]))
            # a repeated EXPLANATION, not a mention
            strong = "T" in ev or "E" in ev or "V" in ev or ("L" in ev and mentions) or ("D" in ev and ("L" in ev or "W" in ev))
            if not ev: continue
            score = 4*("E" in ev) + 3*("T" in ev) + 3*("V" in ev) + 2*("L" in ev and mentions) + 2*("D" in ev) + ("W" in ev)
            marked = c["id"] in MARK.findall(json.dumps(r)) or any(m[0] == c["id"] for m in MARK.findall(json.dumps(r, ensure_ascii=False)))
            rows.append(dict(concept=c["id"], home=h["tool"], tool=u["tool"], module=u["module"], kind=u["kind"], title=u["title"],
                             n=r.get("n"), ev=ev, strong=strong, score=score, marked=marked, words=len(strip_marks(r.get("body","")).split())))
    return d, rows

if __name__ == "__main__":
    d, rows = main()
    strong = [r for r in rows if r["strong"]]
    print("concepts", len(d["concepts"]), "units", len(d["units"]), "evidence rows", len(rows), "strong", len(strong))
    cnt = collections.Counter(k for r in rows for k in r["ev"])
    print("by signal (all rows):", dict(cnt))
    print("strong by signal:", dict(collections.Counter(k for r in strong for k in r["ev"])))
    per = collections.defaultdict(list)
    for r in strong: per[r["concept"]].append(r)
    print("concepts with >=1 strong:", len(per))
    for cid, rs in sorted(per.items(), key=lambda kv: -len(kv[1])):
        print(f"{cid:38s} steps {len(rs):3d} chapters {len({r['tool'] for r in rs}):3d} T {sum('T' in r['ev'] for r in rs)} E {sum('E' in r['ev'] for r in rs)} L {sum('L' in r['ev'] for r in rs)} D {sum('D' in r['ev'] for r in rs)} V {sum('V' in r['ev'] for r in rs)}")
    if "--tsv" in sys.argv:
        with open(sys.argv[sys.argv.index("--tsv")+1], "w") as f:
            f.write("concept\thome\ttool\tmodule\tkind\tn\ttitle\tsignals\tscore\tstrong\twords\tevidence\n")
            for r in sorted(rows, key=lambda r: (-r["score"], r["concept"], r["tool"])):
                f.write("\t".join(str(x) for x in [r["concept"], r["home"], r["tool"], r["module"], r["kind"], r["n"], r["title"], "".join(sorted(r["ev"])), r["score"], int(r["strong"]), r["words"], json.dumps(r["ev"], ensure_ascii=False)]) + "\n")
