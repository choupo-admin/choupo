#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Fill and gate the landing's outside-reference and Teach figures (C567).

    bin/curate/site_numbers.py fill  <page.html>     # bin/buildSite step
    bin/curate/site_numbers.py check [site/index.html]   # the gate

DEFECT THIS CATCHES.  The "outside reference" cards and the Teach cards of
the landing carried hand-typed numbers.  Three were already wrong when this
was written: the column14 card said the two minor keys miss "44 % low and
54 % high" while the case's own pinned rows give 96 % low and 38 % high; the
Teach card said the ideal solution misses the ethanol/water bubble curve by
5.35 K while the golden of compare_vle_etoh_water says 5.50 K.  A copy of a
golden that nobody recomputes drifts silently; the comment above those
cards said "each is a row of `expected`" and nothing checked it.

THE RULE.  Every figure in those cards is an element `data-ref="<key>"`
whose value `fill` computes from the named case's `expected` file (or, for
Lang's factors, from gui/src/ui/methods/plantCostMath.ts).  A row that is
missing, or a hook without a value, or a value without a hook, STOPS the
build.  `check` refuses, in those cards' source, a bare figure (a decimal,
a percentage, `NeX`, "N of N") outside a hook.

BLIND SPOT, stated.  A bare INTEGER (a count of minutes, "12 measured
points", "from 340 K") is not refused: integers also appear in citations
(volume, page, year).
"""
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
T = ROOT / "tutorials"
KLE = T / "steady/distillation/column14_klemola_c4_splitter/expected"
PIT = T / "props/electrolyte/pitzer_gamma_hamer_wu/expected"
NAN = T / "props/membrane/nanofiltran_geraldesAlves2008/expected"
CMP = T / "props/compare/compare_vle_etoh_water/expected"
FIT = T / "steady/optimisation/fitNRTL02_thermoml_isobars/expected"
THI = T / "props/reactor/thiele01_sphere_first_order/expected"
CST = T / "steady/reactors/cstr08_furusawa_bistable/expected"
LANG = ROOT / "gui/src/ui/methods/plantCostMath.ts"

PIT_SALTS = ["nacl", "kcl", "kbr", "hcl", "naoh"]          # LiCl is the fit-consistency row
NAN_OPS = ["example_ideal", "example_noBorn", "example_davies", "NaCl_ideal",
           "Na2SO4_ideal", "mixed_polarised"]              # part A of the case


def rows(path):
    out = []
    for line in open(path, encoding="utf-8"):
        f = line.split()
        if line.startswith("#") or len(f) < 4:
            continue
        out.append(f)
    return out


def table(path):
    return {(f[0], f[1], f[2]): f for f in rows(path)}


def num(tab, *key):
    return float(tab[key][3])


def fmt_e(x):
    m, e = ("%.0e" % x).split("e")
    return "%se-%d" % (m, abs(int(e)))


def values():
    v = {}
    k = {("stream",) + (f[1], f[2]): f for f in rows(KLE) if f[0] == "stream" and f[-1] == "anchor"}
    if len(k) != 2:
        raise KeyError("column14: expected exactly two stream anchor rows")
    tol = {float(f[4]) for f in k.values()}
    if len(tol) != 1:
        raise KeyError("column14: the two anchors carry different tolerances")
    v["kleTol"] = "%g" % (100 * tol.pop())
    # The model's own pinned rows are the unflagged ones of the same name.
    pin = {}
    for f in rows(KLE):
        if f[0] == "stream" and f[-1] != "anchor":
            pin[(f[1], f[2])] = float(f[3])
    for tag, key in (("kleIso", ("distillate", "isoButane")), ("kleN", ("bottoms", "nButane"))):
        meas = num(k, "stream", *key)
        dev = 100 * (pin[key] - meas) / meas
        v[tag] = "%+.2f %%" % dev
    # Measured minor keys: the printed table in the file's own comment.
    meas = {}
    for line in open(KLE, encoding="utf-8"):
        m = re.match(r"#\s+(distillate|bottoms)\s+(?:n|i)-butane\s+([0-9.]+)\s+\(", line)
        if m:
            meas[m.group(1)] = float(m.group(2))
    if set(meas) != {"distillate", "bottoms"}:
        raise KeyError("column14 `expected` lost its measured-minors table")
    for tag, key in (("kleMinD", ("distillate", "nButane")), ("kleMinB", ("bottoms", "isoButane"))):
        d = 100 * (pin[key] - meas[key[0]]) / meas[key[0]]
        v[tag] = "%.0f %% %s" % (abs(d), "low" if d < 0 else "high")
    p = table(PIT)
    aad = [num(p, "diag", "gamma_" + s, "gamma_AAD_pct") for s in PIT_SALTS]
    v["pitLo"], v["pitHi"] = "%.2f" % min(aad), "%.2f" % max(aad)
    v["pitLiCl"] = "%.2f" % num(p, "diag", "gamma_licl_consistency", "gamma_AAD_pct")
    sel = [f for f in rows(NAN) if f[0] == "diag" and f[1] in NAN_OPS
           and f[-1] == "anchor"]
    if not sel:
        raise KeyError("nanofiltran: no anchor rows")
    tols = [float(f[4]) for f in sel]
    v["nanN"], v["nanLo"], v["nanHi"] = str(len(sel)), fmt_e(min(tols)), fmt_e(max(tols))
    c = table(CMP)
    v["teachIdeal"] = "%.2f" % num(c, "aad", "etoh_water_1atm", "txy_ideal.T_bubble.aadAbs")
    f = table(FIT)
    v["teachNrtl"] = "%.4f" % num(f, "diag", "score_catalogue_pair_at_101kPa", "aad")
    v["teachNrtlVac"] = "%.4f" % num(f, "diag", "fit_NRTL_across_isobars", "aad_heldout_K")
    th = table(THI)
    v["teachPhi"] = "%.3f" % num(th, "diag", "thiele_CO_alumina", "phi")
    v["teachCentre"] = "%.3f" % num(th, "diag", "thiele_CO_alumina", "c_centre")
    v["teachEta"] = "%.3f" % num(th, "diag", "thiele_CO_alumina", "eta")
    cs = table(CST)
    v["teachTfeed"] = "%.1f" % num(cs, "stream", "feed", "T")
    v["teachTout"] = "%.1f" % num(cs, "stream", "reactorOut", "T")
    lang = dict(re.findall(r"^\s+(solids|solidsFluids|fluids):\s*([0-9.]+),",
                           LANG.read_text(encoding="utf-8"), re.M))
    for key, tag in (("solids", "langSolids"), ("solidsFluids", "langMixed"), ("fluids", "langFluids")):
        v[tag] = "%.2f" % float(lang[key])
    return v


HOOK = re.compile(r'(<(\w+) data-ref="(\w+)">)…(</\2>)')


def fill(src, v):
    used = set()

    def sub(m):
        if m.group(3) not in v:
            raise KeyError('the landing has data-ref="%s" with no value' % m.group(3))
        used.add(m.group(3))
        return m.group(1) + v[m.group(3)] + m.group(4)
    out = HOOK.sub(sub, src)
    if re.search(r'data-ref="\w+">…<', out):
        raise KeyError("a data-ref hook was left unfilled")
    unused = sorted(set(v) - used)
    if unused:
        raise KeyError("values with no hook on the landing: %s" % unused)
    return out


CARD = re.compile(r'<div class="included ref">.*?</div>|<article class="workflow">.*?</article>', re.S)
BARE = re.compile(r"\d+\.\d+|\d+(?:\.\d+)? ?%|\d+e-\d+|\d+ of \d+")


def check(src):
    bad = []
    for card in CARD.findall(src):
        s = HOOK.sub("", card)
        s = re.sub(r'<(\w+) data-ref="\w+">.*?</\1>', "", s)
        s = re.sub(r"<[^>]*>", " ", s)
        # citations such as "J. Phys. Chem. Ref. Data 1 (1972) 1047" carry no decimals
        for m in BARE.finditer(s):
            bad.append(m.group(0))
    return bad


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "check"
    if mode == "fill":
        page = Path(sys.argv[2])
        try:
            v = values()
            page.write_text(fill(page.read_text(encoding="utf-8"), v), encoding="utf-8")
        except Exception as ex:
            print("site_numbers: FAIL -- %r" % ex, file=sys.stderr)
            return 1
        print("site numbers: " + ", ".join("%s %s" % kv for kv in v.items()))
        return 0
    page = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "site/index.html"
    src = page.read_text(encoding="utf-8")
    bad = check(src)
    hooks = set(re.findall(r'data-ref="(\w+)"', src))
    try:
        missing = sorted(set(values()) - hooks)
    except Exception as ex:
        print("FAIL: cannot compute the sources: %r" % ex)
        return 1
    if bad or missing:
        print("FAIL check_site_numbers: bare figures in cards %s; values with no hook %s" % (bad, missing))
        return 1
    print("PASS check_site_numbers: %d hooks, no bare figure in the reference and Teach cards" % len(hooks))
    return 0


if __name__ == "__main__":
    sys.exit(main())
