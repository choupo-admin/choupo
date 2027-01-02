#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""pairs_heats -- a catalogue pair refitted to bubble temperatures AND heats of mixing.

    bin/choupo-curate pair A B --with-heats [--model NRTL|UNIQUAC] [--plan | --declare-only | --resume]
    bin/choupo-curate pairs --with-heats --list
    bin/choupo-curate pairs --with-heats --declare [--only A-B ...]
    bin/choupo-curate pairs --with-heats --run     [--only A-B ...] [--json FILE]
    bin/choupo-curate pairs --with-heats --promote [--only A-B ...]
    bin/choupo-curate pairs --with-heats --table CSV --json FILE [FILE ...]

WHY.  A pair fitted to bubble temperatures with a_ij = a_ji = 0 has one number
per direction for two facts: g^E at the boiling point and its slope with
temperature, which is the heat of mixing (h^E = -T^2 d(g^E/T)/dT).  The boiling
points choose the number and h^E is whatever follows: 512 J/mol off (median, 159
NRTL pairs).  With a AND b free, bubble temperatures fix tau at the boiling point
and heats fix its slope.  The engine has the residual (`kind T_bubble+HE`).

THE RULE, one for every pair (docs/design/binary-pairs-from-open-measurements.md
section 14; every number below is a constant of this file):

  1. FREE: a_ij, a_ji, b_ij, b_ji; UNIQUAC c = 0.  NRTL alpha is one of ALPHAS,
     never free: 0.30 unless the best other value cuts the lowest chi2 reached at
     0.30 by ALPHA_GAIN.  Chosen on chi2 alone, then judged as it is.
  2. BUBBLE EVIDENCE: pairs_c283.plan (every usable laboratory) and its 3 K
     outlier stage (NRTL, two parameters, bubble only), decided before this fit.
  3. HEATS: liquid-phase, directly measured excess molar enthalpy in a mole
     fraction, not printed before by another article, P <= HE_PMAX_KPA where stated, HE_TMIN <= T <= Tmax(bubble) +
     HE_DT, one uncertainty per point, MIN_INTERIOR points per article.
  4. HELD OUT: per property, the 3rd, 6th, 9th ... article by number of points.
     Never fitted, not even at the end.
  5. WEIGHTS: dT/U per point; dH/sigma, sigma = max(SIGMA_MIN, SIGMA_FRAC of the
     peak) x sqrt(N_heats/N_bubble) -- the two properties have an equal say.
  6. ACCEPTANCE against the catalogue record on the same points: see `judge`.
     The points the outlier stage set aside are never fitted and are judged.

The rule took this form on 2026-12-25 after the 12 pilot pairs had been fitted
under a first one (section 14 keeps both); SEEN names the pairs seen before.

PROMOTION (lote 56): a pair case under data/curation/heats/ carries its record
(`interim`) and its verdict.  `pairs --with-heats --promote [--only ...]` moves
each ACCEPTED record into the catalogue OVER the record it was judged against
(`autoPromoted`, review by none, `calorimetricFit true;`, `replacesRecordOf`
the case that fitted the old one) and reseals the case; a refused fit is never
promoted.  bin/curate/check_regressed_pairs.py arm (s) holds the promoted record
equal to what its case regresses.
"""
import importlib.machinery
import importlib.util
import json
import math
import re
import shutil
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
import pairs_c283 as pc  # noqa: E402
import curation_roots  # noqa: E402
cc, crp, Refused, refuse = pc.cc, pc.crp, pc.Refused, pc.refuse

MODELS = ("NRTL", "UNIQUAC")
ALPHA0, ALPHAS, ALPHA_GAIN = 0.30, (0.30, 0.20, 0.47), 0.20
HE_PMAX_KPA, HE_TMIN, HE_DT = 2000.0, 270.0, 20.0
SIGMA_MIN, SIGMA_FRAC = 20.0, 0.05
HOLD_EVERY = 3
SAME_ROWS = 0.8
D_MEAN_K, D_P95_K, MAX_K = 0.10, 0.30, pc.GRADE_K[-1]
HE_DROP, HE_DROP_MIN = 0.30, 20.0
SAME_CHI2, SAME_K, SAME_J = 0.01, 0.02, 5.0
SEEN = {s: "one of the 12 pilot pairs, fitted before the rule took this form" for s in (
    "isopropanol-water", "methylDiEthanolAmine-water", "224Trimethylpentane-nButanol", "ethanol-ethylAcetate",
    "ethylBenzene-monochlorobenzene", "1122Tetrachloroethane-dimethylSulfoxide", "dimethylCarbonate-methanol",
    "diNButylEther-nButanol", "nHeptane-nPropylAcetate", "benzene-ethanol", "2Methyl2Butanol-methanol",
    "14Dioxane-cyclohexane")}
SEEN.update({s: "the tool was tested on this pair before the rule took this form"
             for s in ("nButanol-nHeptane", "methanol-water")})
AZEO_K = 0.15
RULE = "bubble temperatures and heats of mixing in one fit (binary-pairs-from-open-measurements.md, section 14)"
MARK = "THE RULE OF PAIRS WITH HEATS"
#  key: (bounds); a and b swap meaning between the models: NRTL tau = a + b/T
#  (b in K), UNIQUAC tau = exp(-(a + b T)/T) (a in K).
BOUNDS = {"NRTL": {"a": (-30, 30), "b": (-10000, 10000)},
          "UNIQUAC": {"a": (-10000, 10000), "b": (-30, 30)}}
KEYS = ("a_ij", "a_ji", "b_ij", "b_ji")


# --------------------------------------------------------------------------
#  the heats
# --------------------------------------------------------------------------
def _thermoml():
    if not hasattr(_thermoml, "mod"):
        ld = importlib.machinery.SourceFileLoader("choupo_thermoml", str(cc.THERMOML))
        sp = importlib.util.spec_from_loader("choupo_thermoml", ld)
        _thermoml.mod = importlib.util.module_from_spec(sp)
        ld.exec_module(_thermoml.mod)
    return _thermoml.mod


def heat_blocks(key1, key2):
    """[(doi, relative file, block, authors, None | why it is set aside)] of every
    excess-enthalpy block of the pair, joined by InChIKey."""
    th, out = _thermoml(), []
    for e in cc.archive_json("index.json")["entries"]:
        if not any("xcess molar enthalpy" in p for p in e["propertiesDeclared"]) or \
                not {key1, key2} <= {c["inchikey"] for c in e["compounds"]}:
            continue
        rel = e["doi"] + ".xml"
        root = ET.parse(cc.cache_root() / rel).getroot()
        orgs = {th.find_text(c, "nOrgNum"): th.find_text(c, "sStandardInChIKey")
                for c in th.find_all(root, "Compound")}
        for i, pom in th._he_blocks(root):
            if {orgs[th.find_text(c, "nOrgNum")] for c in pom
                    if th.local(c.tag) == "Component"} != {key1, key2}:
                continue
            pres = {x.text for x in th.find_all(pom, "ePresentation")}
            phase = {x.text for x in th.find_all(pom, "ePropPhase")}
            P = [float(th.find_text(c, "nConstraintValue"))
                 for c in th.find_all(pom, "Constraint") if th.find_all(c, "ePressure")]
            why = None
            if pres != {"Direct value, X"}:
                why = f"not a directly measured value ({', '.join(sorted(pres))})"
            elif phase != {"Liquid"}:
                why = f"phase {', '.join(sorted(phase))}, not the liquid"
            elif P and max(P) > HE_PMAX_KPA:
                why = f"at {max(P):g} kPa, above {HE_PMAX_KPA:g} kPa"
            out.append((e["doi"], rel, i, e.get("authors", []), why))
    return sorted(out, key=lambda r: (r[0], r[2]))


def read_heat(path):
    t = path.read_text()
    u = re.search(r"HE\s*\{[^}]*values\s*\(([^)]*)\)", t, re.S)
    rows = [[float(v) for v in l.split()] for l in t[t.index("\ndata"):].splitlines()
            if l.strip() and l.strip()[0].isdigit()]
    return rows, ([float(v) for v in u.group(1).split()] if u else None)


def heats(c1, c2, ident, tmax, work):
    """(articles, aside): each article {doi, n, sets [...]}; one set per block."""
    arts, aside = {}, []
    for k, (doi, rel, b, authors, why) in enumerate(heat_blocks(ident[c1][2], ident[c2][2])):
        tag = f"doi {doi} block {b}"
        path = None
        if why is None:
            path, why = cc.extract_he(cc.cache_root() / rel, b, work / f"h{k}", x_of=c1,
                                      t_min=f"{HE_TMIN:g}", t_max=f"{tmax:.2f}")
        if path is None:
            aside.append((tag, why))
            continue
        rows, U = read_heat(path)
        if U is None:
            aside.append((tag, "no uncertainty for each point"))
            continue
        final = work / "extracts" / f"{c1}-{c2}-HE-{Path(rel).stem}-b{b}.dat"
        shutil.move(str(path), final)
        a = arts.setdefault(doi, {"doi": doi, "n": 0, "sets": [], "authors": authors})
        a["n"] += len(rows)
        a["sets"].append({"doi": doi, "file": rel, "xml": cc.cache_root() / rel, "block": b,
                          "path": final, "rows": rows, "U": U,
                          "tMax": f"{tmax:.2f}", "tMin": f"{HE_TMIN:g}"})
    kept = {}           # the same measurements printed again are not a second laboratory
    for doi in sorted(arts, key=lambda d: (-arts[d]["n"], d)):
        mine = []
        for h in list(arts[doi]["sets"]):
            first = republished(h["rows"], kept)
            if first:
                arts[doi]["sets"].remove(h)
                arts[doi]["n"] -= len(h["rows"])
                aside.append((f"doi {doi} block {h['block']}", f"the same values as doi {first}"))
            else:
                mine += h["rows"]
        kept[doi] = mine
        if not arts[doi]["sets"]:
            del arts[doi]
    for doi in [d for d, a in arts.items() if a["n"] < cc.MIN_INTERIOR]:
        aside.append((f"doi {doi}", f"only {arts.pop(doi)['n']} interior point(s) "
                                    f"(< {cc.MIN_INTERIOR})"))
    return sorted(arts.values(), key=lambda a: (-a["n"], a["doi"])), aside


def republished(rows, kept):
    """The DOI of the first article of `kept` ({doi: rows}) that already holds
    SAME_ROWS of these rows (the last column within 0.1 %, the others 1e-3)."""
    for doi, old in kept.items():
        hit = sum(any(abs(r[2] - o[2]) <= 1e-3 * abs(o[2]) and abs(r[0] - o[0]) <= 0.02
                      and abs(r[1] - o[1]) <= 1e-3 for o in old) for r in rows)
        if hit >= SAME_ROWS * len(rows):
            return doi
    return None


def hold(items):
    """(fitted, held out): every HOLD_EVERY-th article of the ranking."""
    return ([s for k, s in enumerate(items, 1) if k % HOLD_EVERY],
            [s for k, s in enumerate(items, 1) if not k % HOLD_EVERY])


# --------------------------------------------------------------------------
#  engine operations
# --------------------------------------------------------------------------
def _path(c1, c2, k):
    return f"equilibrium.liquid.activityModel.binaryParameters.{c1}-{c2}.{k}"


def thermo_fragment(c1, c2, model, vals):
    p = " ".join(f"{k} {vals.get(k, 0):.10g};" for k in KEYS)
    p += (f" alpha {vals.get('alpha', ALPHA0):.10g};" if model == "NRTL" else " c_ij 0; c_ji 0;")
    return f"""        thermo
        {{
            equilibrium {{ liquid {{ activityModel {{ model {model};
                binaryParameters {{ {c1}-{c2} {{ i {c1}; j {c2}; {p} }} }} }}
                standardState pureLiquid; }} }}
        }}
"""


def fit_op(name, pl, model, start, bub, held, hts, sigma, origin, band=None,
           score=False, proposal=None, parity=None):
    """One `kind T_bubble+HE` operation.  `score`: no iteration, the engine only
    computes the residuals of the parameters given."""
    c1, c2 = pl["c1"], pl["c2"]
    keys = KEYS + (("alpha",) if model == "NRTL" and score else ())
    par = ""
    for k in keys:
        lo, hi = (0.01, 1.0) if k == "alpha" else BOUNDS[model][k[0]]
        v = start.get(k, ALPHA0 if k == "alpha" else 0.0)
        par += f"            {{ path  {_path(c1, c2, k)};  initial {v:.10g};  min {lo:g};  max {hi:g}; }}\n"
    ev = ""
    for s, role in [(s, "fit") for s in bub] + [(s, "validation") for s in held]:
        d = pl["discards"].get(s["path"].name)
        ev += (f'            {{ dataset "{cc.EXTRACTS}/{s["path"].name}";  role {role};'
               + (f"  discard  ( {' '.join(map(str, d))} );" if d else "") + " }\n")
    for a in hts:
        for h in a["sets"]:
            ev += f'            {{ dataset "{cc.EXTRACTS}/{h["path"].name}";  role fit; }}\n'
    acc = (f"""        acceptance
        {{
            maxAAD  {band[0]:.4f} percent;
            origin  "{band[1]}";
        }}

""" if held else "")
    out = "".join(f"            {k:<10} {v};\n" for k, v in
                  (("parity", parity or f"parity_{name}.csv"), ("proposal", proposal)) if v)
    return f"""    {{
        name        {name};
        type        fitParameters;

        parameters
        (
{par}        );

{thermo_fragment(c1, c2, model, start)}
        evidence
        (
{ev}        );

{acc}        objective {{ method leastSquares;  scale {{ T_bubble absolute; }} }}
        residual
        {{
            kind        T_bubble+HE;
            components  ( {c1} {c2} );
            weighting   uncertainty;
            excessEnthalpy
            {{
                sigma   {sigma:.4g};   // J/mol
                origin  "{origin}";
            }}
        }}

        options {{ maxIter {0 if score else 200};  tolerance 1.0e-8;  fdStep 1.0e-4;  lambda0 1.0e-3; }}

        output
        {{
{out}        }}
    }}
"""


def scan_op(name, pl, model, P, vals=None, n=101, ideal=False, record=False):
    c1, c2 = pl["c1"], pl["c2"]
    if ideal or record:
        th = (f"        thermo {{ equilibrium {{ liquid {{ activityModel {{ model {model}; }} }} }} }}\n")
    else:
        th = thermo_fragment(c1, c2, model, vals)
    return f"""    {{
        name        {name};
        type        propertyScan1D;
        vary        {{ variable x[{c1}];  from 0.0;  to 1.0;  n {n}; }}
        state       {{ P {P:g} kPa;  composition {{ {c1} 0.5;  {c2} 0.5; }} }}
{th}        properties  ( T_bubble  y_eq_{c1} );
        output      {{ file {name}.csv; }}
    }}
"""


def run_ops(pl, ops):
    """Run operations in a scratch case beside the pair's extracts."""
    base = pl["work"] / "scratch"
    files = {f"{cc.EXTRACTS}/{p.name}": p for p in (pl["work"] / "extracts").glob("*.dat")}
    sc = cc.scratch_case(base, pl["c1"], pl["c2"], ops, files)
    rc, out, js = cc.run_props(sc)
    return sc, rc, out, js


def csv_rows(p):
    if not p.exists():
        return []
    return [[float(v) for v in l.split(",")] for l in p.read_text().splitlines()[1:] if l.strip()]


def score(pl, model, vals):
    """The engine's residuals of ONE parameter set on every kept bubble point and
    every heat, article by article.  {"T": {doi: [dT]}, "H": {doi: (n, mean, max)}}."""
    fitH, heldH = pl["heatFit"], pl["heatHeld"]
    ops = [fit_op(f"score{k}", pl, model, vals, pl["studies"], [], [a], 100.0, "score only",
                  score=True) for k, a in enumerate(fitH + heldH)]
    sc, rc, out, js = run_ops(pl, ops)
    H = {}
    for k, a in enumerate(fitH + heldH):
        d = (cc.op_result(js, f"score{k}") or {}).get("diagnostics", {})
        if "he_aad_Jmol" not in d or int(d["he_n"]) != a["n"]:
            refuse(f"the engine did not score the heats of doi {a['doi']} ({model}): {out[-500:]}")
        H[a["doi"]] = (a["n"], d["he_aad_Jmol"], d["he_max_Jmol"])
    rows = csv_rows(sc / "parity_score0.csv")
    T, k = {}, 0
    for s in pl["studies"]:
        drop = pl["discards"].get(s["path"].name, [])
        for r in range(1, s["n"] + 1):
            if r not in drop:
                T.setdefault(s["doi"], []).append(rows[k][4])
                k += 1
    if k != len(rows):
        refuse(f"the engine scored {len(rows)} bubble points and the extracts keep {k}")
    return {"T": T, "H": H}


def p95(v):
    """The 95th percentile, linear between the order statistics."""
    v = sorted(v)
    h = 0.95 * (len(v) - 1)
    k = min(int(h), len(v) - 2)
    return v[k] + (h - k) * (v[k + 1] - v[k]) if len(v) > 1 else v[0]


def tstat(sc, studies):
    """(mean, max, points, 95th percentile) of |dT|."""
    v = [abs(x) for s in studies for x in sc["T"].get(s["doi"], [])]
    if any(x != x for x in v):
        return float("inf"), float("inf"), len(v), float("inf")
    return (sum(v) / len(v), max(v), len(v), p95(v)) if v else (None, None, 0, None)


def hstat(sc, arts):
    v = [sc["H"][a["doi"]] for a in arts]
    n = sum(x[0] for x in v)
    return (sum(x[0] * x[1] for x in v) / n, max(x[2] for x in v), n) if n else (None, None, 0)


def splits(pl, model, vals):
    """The temperatures (of nine across the evidence) where the equation splits
    the liquid: check_regressed_pairs' own Gibbs convex hull."""
    lo, hi = pl["span"]
    out = []
    comps = {c: (pc.COMP / f"{c}.dat").read_text() for c in (pl["c1"], pl["c2"])}
    for k in range(9):
        T = lo + (hi - lo) * k / 8
        if model == "NRTL":
            cut = crp.nrtl_liquid_split(T, vals["a_ij"], vals["b_ij"], vals["a_ji"], vals["b_ji"],
                                        vals.get("alpha", ALPHA0))
        else:
            rf = dict(vals, i=pl["c1"], j=pl["c2"], c_ij=0.0, c_ji=0.0)
            cut = crp._hull_split(crp.model_gmix(rf, "UNIQUAC", comps, T))
        if cut:
            out.append(T)
    return out


def heat_curve(pl, model, vals, T):
    """h^E (J/mol) at x = 0.01 ... 0.99: -R T^2 d(g/RT)/dT of the equation the
    splits are judged with, by a central difference of 0.01 K."""
    def g(T):
        if model == "UNIQUAC":
            comps = {c: (pc.COMP / f"{c}.dat").read_text() for c in (pl["c1"], pl["c2"])}
            return crp.model_gmix(dict(vals, i=pl["c1"], j=pl["c2"], c_ij=0.0, c_ji=0.0), "UNIQUAC", comps, T)
        t12, t21 = vals["a_ij"] + vals["b_ij"] / T, vals["a_ji"] + vals["b_ji"] / T
        al = vals.get("alpha", ALPHA0)
        G12, G21 = math.exp(-al * t12), math.exp(-al * t21)
        return lambda x: x * (1 - x) * (t21 * G21 / (x + (1 - x) * G21) + t12 * G12 / (1 - x + x * G12))
    lo, hi = g(T - 0.01), g(T + 0.01)
    return [-crp.R_GAS * T * T * (hi(k / 100) - lo(k / 100)) / 0.02 for k in range(1, 100)]


def curve_gap(pl, model, v1, v2):
    """(K, J/mol): the largest difference between the curves of two parameter
    sets, whatever the parameters are: the bubble curve at the pressure of the
    largest series, h^E at the lowest, middle and highest heat temperature."""
    P = pc._pressure(pl["studies"][0])
    sc, rc, out, _ = run_ops(pl, [scan_op("c1", pl, model, P, v1), scan_op("c2", pl, model, P, v2)])
    A, B = csv_rows(sc / "c1.csv"), csv_rows(sc / "c2.csv")
    if rc or len(A) != 101 or len(B) != 101:
        return float("inf"), float("inf")
    T = sorted(r[0] for a in pl["heatFit"] + pl["heatHeld"] for h in a["sets"] for r in h["rows"])
    try:
        dH = max(abs(p - q) for t in {T[0], T[len(T) // 2], T[-1]}
                 for p, q in zip(heat_curve(pl, model, v1, t), heat_curve(pl, model, v2, t)))
    except (OverflowError, ValueError, ZeroDivisionError):
        dH = float("inf")
    dT = max(abs(p[1] - q[1]) for p, q in zip(A, B))
    return (dT if dT == dT else float("inf")), (dH if dH == dH else float("inf"))


# --------------------------------------------------------------------------
#  the azeotrope: the extremum of a measured isobar, and the model's
# --------------------------------------------------------------------------
def extremum(xs, Ts, T0, T1):
    """(kind, x, T) of an interior extremum beyond both pure ends by AZEO_K, with
    a measured point beyond it by AZEO_K on EACH side: without the second
    condition a laboratory reading 0.2 K low near one pure end is an azeotrope
    (methanol + water)."""
    for kind, sg, end in (("minimum", 1, min(T0, T1)), ("maximum", -1, max(T0, T1))):
        k = min(range(len(Ts)), key=lambda i: sg * Ts[i])
        if sg * (end - Ts[k]) > AZEO_K and all(
                any(sg * (T - Ts[k]) > AZEO_K for x, T in zip(xs, Ts) if s * (x - xs[k]) > 0)
                for s in (-1, 1)):
            return kind, xs[k], Ts[k]
    return None


def model_azeotrope(pl, model, vals, P):
    sc, rc, out, _ = run_ops(pl, [scan_op("az", pl, model, P, vals, n=401)])
    r = csv_rows(sc / "az.csv")
    if rc or len(r) != 401:
        refuse(f"the {model} boiling curve at {P:g} kPa could not be computed: {out[-400:]}")
    xs, Ts = [v[0] for v in r], [v[1] for v in r]
    k = min(range(401), key=Ts.__getitem__)
    if Ts[k] < min(Ts[0], Ts[-1]) - 0.005:
        return "minimum", xs[k], Ts[k], Ts[0], Ts[-1]
    k = max(range(401), key=Ts.__getitem__)
    if Ts[k] > max(Ts[0], Ts[-1]) + 0.005:
        return "maximum", xs[k], Ts[k], Ts[0], Ts[-1]
    return None, None, None, Ts[0], Ts[-1]


def measured_azeotrope(pl):
    """The extremum of the measured isobar with the most points that shows one."""
    best, ends = None, {}
    for s in pl["studies"]:
        rows = [(l[0], l[1], l[2] if len(l) > 2 else s["P_kPa"]) for r, l in
                enumerate(bubble_rows(s["path"]), 1)
                if r not in pl["discards"].get(s["path"].name, [])]
        for P in sorted({r[2] for r in rows}):
            iso = [r for r in rows if r[2] == P]
            if len(iso) < 8 or (best and len(iso) <= best["n"]):
                continue
            if P not in ends:
                ends[P] = model_azeotrope(pl, "NRTL", dict.fromkeys(KEYS, 0.0), P)[3:]
            ex = extremum([r[0] for r in iso], [r[1] for r in iso], *ends[P])
            if ex:
                best = {"n": len(iso), "P": P, "kind": ex[0], "x": ex[1], "T": ex[2], "doi": s["doi"]}
    return best


def bubble_rows(path):
    """[(x, T[, P kPa])] of an extract-vle file."""
    t = path.read_text()
    cols = re.findall(r"\{\s*name\s+(\S+?);", t[t.index("\ncolumns"):t.index("\ndata")])
    iT, iP = cols.index("T_bubble"), cols.index("Pressure") if "Pressure" in cols else None
    out = []
    for l in t[t.index("\ndata"):].splitlines():
        if l.strip() and l.strip()[0].isdigit():
            v = [float(q) for q in l.split()]
            out.append((v[0], v[iT]) + ((v[iP],) if iP is not None else ()))
    return out


# --------------------------------------------------------------------------
#  the plan: everything that is decided BEFORE the joint fit
# --------------------------------------------------------------------------
def catalogue(a, b, model):
    """(relative path, {key: value} in the direction a -> b) or None."""
    p = cc.STD_PARAMS / model / f"{curation_roots.pair_stem(a, b)}.dat"
    if not p.exists():
        return None
    t = crp.strip_comments(p.read_text())
    if re.search(r"liquidLiquid\s+true\s*;", t):
        refuse(f"{p.name} declares a liquid-liquid gap: its fit carries tie lines, out of this rule")
    par = crp.block(t, "parameters")
    v = {k: crp.num(par, k) or 0.0 for k in KEYS}
    if model == "NRTL":
        v["alpha"] = crp.num(par, "alpha") or ALPHA0
    if crp.word(par, "i") == b:
        v = {**v, "a_ij": v["a_ji"], "a_ji": v["a_ij"], "b_ij": v["b_ji"], "b_ji": v["b_ij"]}
    return p.relative_to(ROOT).as_posix(), v, "T_bubble+HE" in t


def plan(a, b, work, models=None, heats_only=False):
    pl = pc.plan(a, b, 110.0, work, present_ok=True)
    pl["work"] = work
    c1, c2 = pl["c1"], pl["c2"]
    pl["before"] = {}
    for m in models or MODELS:
        r = catalogue(c1, c2, m)
        if r and not r[2]:
            pl["before"][m] = r[:2]
    if not pl["before"]:
        refuse(f"PRESENT: no {'/'.join(models or MODELS)} record of {c1} + {c2} fitted to boiling data alone")
    kept = {}
    for s in list(pl["studies"]):
        rows = [(r[1], r[0], r[2] if len(r) > 2 else s["P_kPa"]) for r in bubble_rows(s["path"])]
        first = republished(rows, kept)
        if first:
            pl["studies"].remove(s)
            pl["aside"].append((f"doi {s['doi']} block {s['block']}", f"the same values as doi {first}"))
        else:
            kept[s["doi"]] = rows
    Tb = max(max(s["T"]) for s in pl["studies"])
    arts, pl["heatAside"] = heats(c1, c2, pl["ident"], Tb + HE_DT, work)
    if not arts:
        refuse(f"NO USABLE HEAT for {c1} + {c2}: "
               + ("; ".join(f"{t}: {w}" for t, w in pl["heatAside"]) or "none in the archive"))
    pl["heatFit"], pl["heatHeld"] = hold(arts)
    pl["bubFit"], pl["bubHeld"] = hold(pl["studies"])
    if heats_only:
        return pl
    #  the C283 outlier stage: two parameters, bubble temperatures only, every point
    sc, rc, out, _ = run_ops(pl, [pc.fit_op("fit_nrtl", c1, c2, pl["studies"], (0, 0), "leastSquares")])
    rows = csv_rows(sc / "parity.csv")
    names = [(s["path"].name, r) for s in pl["studies"] for r in range(1, s["n"] + 1)]
    if len(rows) != len(names):
        refuse(f"the outlier stage loaded {len(rows)} points of {len(names)}: {out[-400:]}")
    pl["discards"], pl["discardLines"] = {}, []
    doi = {s["path"].name: s["doi"] for s in pl["studies"]}
    for (f, r), v in zip(names, rows):
        if not abs(v[4]) <= pc.OUTLIER_K:
            pl["discards"].setdefault(f, []).append(r)
            pl["discardLines"].append(f"doi {doi[f]} row {r} (x {v[0]:.4f}, {v[1] / 1000:.2f} kPa, "
                                      f"{v[2]:.2f} K): {v[4]:+.2f} K")
    for f, d in pl["discards"].items():     # a laboratory discarded whole is no evidence
        s = next(s for s in pl["studies"] if s["path"].name == f)
        if len(d) == s["n"]:
            pl["studies"].remove(s)
            pl["aside"].append((f"doi {s['doi']} block {s['block']}",
                                f"all {s['n']} points beyond {pc.OUTLIER_K:g} K of the outlier stage"))
    if not pl["studies"]:
        refuse(f"{c1} + {c2}: no bubble point survives the outlier stage")
    pl["bubFit"], pl["bubHeld"] = hold(pl["studies"])
    nT = sum(s["n"] - len(pl["discards"].get(s["path"].name, [])) for s in pl["bubFit"])
    rowsH = [r for a_ in pl["heatFit"] for h in a_["sets"] for r in h["rows"]]
    peak = max(abs(r[2]) for r in rowsH)
    s0 = max(SIGMA_MIN, SIGMA_FRAC * peak)
    pl["heatScale"] = s0
    pl["sigma"] = s0 * math.sqrt(len(rowsH) / nT)
    pl["origin"] = (f"max({SIGMA_MIN:g} J/mol, {100 * SIGMA_FRAC:g} % of the largest fitted |H^E|, "
                    f"{peak:.0f} J/mol) = {s0:.1f} J/mol, times sqrt({len(rowsH)} heats / {nT} bubble "
                    "points): the two properties weigh the same")
    allT = [T for s in pl["studies"] for T in s["T"]] + \
           [r[0] for a_ in arts for h in a_["sets"] for r in h["rows"]]
    pl["span"] = (min(allT), max(allT))
    pl["azeo"] = measured_azeotrope(pl)
    pl["scoreBefore"] = {m: score(pl, m, v) for m, (_, v) in pl["before"].items()}
    pl["band"] = {}
    for m in pl["before"]:
        if pl["bubHeld"]:
            mean = tstat(pl["scoreBefore"][m], pl["bubHeld"])[0]
            Tm = [T for s in pl["bubHeld"] for T in s["T"]]
            Tm = sum(Tm) / len(Tm)
            pl["band"][m] = (100 * (mean + D_MEAN_K) / Tm,
                             f"the catalogue record's own mean error on the held-out articles "
                             f"({mean:.4f} K) plus {D_MEAN_K:g} K, over their mean T ({Tm:.2f} K)")
    return pl


def discarded(pl, model, vals):
    """mean and max |dT| on the points the outlier stage discarded."""
    full = score(dict(pl, discards={}), model, vals)
    v = [abs(full["T"][s["doi"]][r - 1]) for s in pl["studies"]
         for r in pl["discards"].get(s["path"].name, [])]
    return (sum(v) / len(v), max(v), len(v)) if v else (0.0, 0.0, 0)


# --------------------------------------------------------------------------
#  the acceptance
# --------------------------------------------------------------------------
def heat_better(before, after):
    return after <= (1 - HE_DROP) * before and before - after >= HE_DROP_MIN


def judge(pl, model, vals, fit):
    """(numbers, [the tests that failed]): the acceptance of the rule, item 6."""
    b, a = pl["scoreBefore"][model], score(pl, model, vals)
    st = pl["studies"]
    n = {"bubble": (tstat(b, st), tstat(a, st)),
         "bubbleHeld": (tstat(b, pl["bubHeld"]), tstat(a, pl["bubHeld"])),
         "heat": (hstat(b, pl["heatFit"] + pl["heatHeld"]), hstat(a, pl["heatFit"] + pl["heatHeld"])),
         "heatHeld": (hstat(b, pl["heatHeld"]), hstat(a, pl["heatHeld"])),
         "splits": (splits(pl, model, pl["before"][model][1]), splits(pl, model, vals)),
         "azeo": None, "discarded": None}
    if pl["discards"]:           # never fitted, judged: the fit may not be worse on them
        n["discarded"] = tuple(discarded(pl, model, v) for v in (pl["before"][model][1], vals))
    bad = []
    (bm, _, _, b95), (am, _, _, a95) = n["bubble"]
    if not am <= bm + D_MEAN_K:
        bad.append("bubbleMean")
    if not (a95 <= b95 + D_P95_K and a95 <= MAX_K):
        bad.append("bubbleP95")
    if n["discarded"] and not n["discarded"][1][0] <= n["discarded"][0][0]:
        bad.append("discardedWorse")
    if not heat_better(n["heat"][0][0], n["heat"][1][0]):
        bad.append("heats")
    if pl["bubHeld"] and not n["bubbleHeld"][1][0] <= n["bubbleHeld"][0][0] + D_MEAN_K:
        bad.append("heldOutBubble")
    if pl["heatHeld"] and not heat_better(n["heatHeld"][0][0], n["heatHeld"][1][0]):
        bad.append("heldOutHeats")
    if n["splits"][1]:
        bad.append("splitsOneLiquid")
    if not fit["same"]:
        bad.append("twoStartsDiffer")
    if pl["azeo"]:
        P = pl["azeo"]["P"]
        n["azeo"] = (model_azeotrope(pl, model, pl["before"][model][1], P)[:3],
                     model_azeotrope(pl, model, vals, P)[:3])
        if n["azeo"][1][0] != pl["azeo"]["kind"]:
            bad.append("azeotropeLost")
    return n, bad


# --------------------------------------------------------------------------
#  the case
# --------------------------------------------------------------------------
def case_dir(pl_or_stem):
    stem = pl_or_stem if isinstance(pl_or_stem, str) else \
        curation_roots.pair_stem(pl_or_stem["c1"], pl_or_stem["c2"])
    return curation_roots.HEATS / stem


def decl_text(pl, rel):
    """constant/archiveDatasets: pairs_c283's blocks, the held-out role, the heats."""
    t = pc.decl_text(pl, rel)
    for s in pl["bubHeld"]:
        i = t.index(f'/{s["path"].name}"')
        j = t.index("role          fit;   // C283: every laboratory is fitted", i)
        t = t[:j] + "role          validation;   // held out whole: every third article" + \
            t[j + len("role          fit;   // C283: every laboratory is fitted"):]
    t = t.replace("   // C283: every laboratory is fitted", "")
    t = t[:t.rindex(");")]
    for arts, role in ((pl["heatFit"], "fit"), (pl["heatHeld"], "validation")):
        for h in (h for a in arts for h in a["sets"]):
            note = "" if role == "fit" else "   // held out whole: scored by the tool, read by no operation"
            t += f"""    {{
        file          "{cc.EXTRACTS}/{h['path'].name}";
        role          {role};{note}
        extractor     excessEnthalpy;
        doi           "{h['doi']}";
        url           "{cc.NIST.format(doi=h['doi'], ext='xml')}";
        page          "{cc.NIST.format(doi=h['doi'], ext='json')}";
        articleFile   "{Path(h['file']).name}";
        articleSha256 "{cc.sha_file(h['xml'])}";
        block         {h['block']};
        xOf           {pl['c1']};
        tMin          {h['tMin']};
        tMax          {h['tMax']};
        extract       "bin/choupo-thermoml extract-he <article file> --block {h['block']} --x-of {pl['c1']} --tmin {h['tMin']} --tmax {h['tMax']} --into <dir>";
        sha256        "{cc.sha_file(h['path'])}";
        identity
        {{
""" + "".join(f'            {c:<14} {{ cas "{pl["ident"][c][1]}"; inchiKey "{pl["ident"][c][2]}"; }}\n'
              for c in (pl["c1"], pl["c2"])) + "        }\n    }\n"
    return t + ");\n"


def _list(rows, none="(none)"):
    return "\n".join(cc.wrap(r, indent="      ") for r in rows) or f"      {none}"


def declaration(pl):
    c1, c2 = pl["c1"], pl["c2"]
    held = {s["doi"] for s in pl["bubHeld"]}
    heldH = {a["doi"] for a in pl["heatHeld"]}
    bub = [f"{s['doi']}  {s['n'] - len(pl['discards'].get(s['path'].name, []))} pts, "
           f"{min(s['T']):.1f}-{max(s['T']):.1f} K{'  HELD OUT' if s['doi'] in held else ''}"
           for s in pl["studies"]]
    hts = [f"{a['doi']}  {a['n']} pts, {min(r[0] for h in a['sets'] for r in h['rows']):.2f}-"
           f"{max(r[0] for h in a['sets'] for r in h['rows']):.2f} K, "
           f"{min(r[2] for h in a['sets'] for r in h['rows']):.0f} to "
           f"{max(r[2] for h in a['sets'] for r in h['rows']):.0f} J/mol"
           f"{'  HELD OUT' if a['doi'] in heldH else ''}" for a in pl["heatFit"] + pl["heatHeld"]]
    bef = []
    for m, (rel, _) in pl["before"].items():
        s = pl["scoreBefore"][m]
        t, h = tstat(s, pl["studies"]), hstat(s, pl["heatFit"] + pl["heatHeld"])
        bef.append(f"{m} ({rel}): bubble mean {t[0]:.3f} K, 95th percentile {t[3]:.3f} K, max "
                   f"{t[1]:.3f} K; heats mean {h[0]:.0f} J/mol, max {h[1]:.0f} J/mol")
    z = pl["azeo"]
    seen = SEEN.get(curation_roots.pair_stem(c1, c2))
    return f"""  @@DECLARATION-BEGIN@@
  {MARK} (bin/curate/pairs_heats.py; docs/design/
  binary-pairs-from-open-measurements.md section 14).  Everything between these
  marks was written BEFORE the joint fit ran.
{'' if not seen else f"  SEEN BEFORE: {seen}." + chr(10)}
  IDENTITY.  {c1} (CAS {pl['ident'][c1][1]}, InChIKey {pl['ident'][c1][2]})
  + {c2} (CAS {pl['ident'][c2][1]}, InChIKey {pl['ident'][c2][2]}), joined to
  the archive by InChIKey, never by name.
  BUBBLE TEMPERATURES, every usable laboratory at or below 110 kPa; the 3rd, 6th,
  9th ... by number of points held out whole:
{_list(bub)}
  SET ASIDE:
{_list([f"- {t}: {w}" for t, w in pl["aside"]])}
  POINTS DISCARDED, beyond {pc.OUTLIER_K:g} K of the bubble-only two-parameter NRTL stage:
{_list(pl["discardLines"])}
  HEATS OF MIXING, liquid, measured directly, {HE_TMIN:g} K to the highest bubble
  temperature + {HE_DT:g} K, at most {HE_PMAX_KPA:g} kPa; held out by the same count:
{_list(hts)}
  SET ASIDE:
{_list([f"- {t}: {w}" for t, w in pl["heatAside"]])}
  AZEOTROPE IN THE BOILING DATA: {'none.' if not z else f"{z['kind']} at {z['P']:g} kPa, x_{c1} {z['x']:.3f},"}
{'' if not z else f"  {z['T']:.2f} K (the lowest or highest measured point, doi {z['doi']})." + chr(10)}
  FREE: a_ij, a_ji, b_ij, b_ji.  NRTL alpha is {ALPHA0:g}, or the better of {ALPHAS[1]:g} and
  {ALPHAS[2]:g} if that lowers chi2 by {100 * ALPHA_GAIN:g} %; chosen before the acceptance.  UNIQUAC c = 0.
  WEIGHTS.  dT/U, U each point's stated uncertainty; dH/sigma, one sigma:
{cc.wrap(f"{pl['sigma']:.4g} J/mol = " + pl['origin'] + '.')}
  THE CATALOGUE RECORD ON THESE SAME POINTS (before):
{_list(bef)}
  ACCEPTED ONLY IF, against the catalogue record: bubble mean up by no more than
  {D_MEAN_K:.2f} K and 95th percentile by no more than {D_P95_K:.2f} K (never above {MAX_K:g} K); heats
  mean down by {100 * HE_DROP:g} % and by {HE_DROP_MIN:g} J/mol; the held-out articles by the same limits on
  their means; the discarded points no worse in the mean; one liquid at nine
  temperatures from {pl['span'][0]:.1f} to {pl['span'][1]:.1f} K; both starts on one chi2 ({100 * SAME_CHI2:g} %) or on one
  curve ({SAME_K:g} K, {SAME_J:g} J/mol); a measured azeotrope still there.  Otherwise the
  catalogue record stands.
  @@DECLARATION-END@@
"""


def props_text(pl, ops, result="WHAT THE RUN FOUND: not yet run."):
    c1, c2 = pl["c1"], pl["c2"]
    s0 = pl["studies"][0]
    P = pc._pressure(s0)
    scans = scan_op("txy_ideal", pl, "ideal", P, ideal=True)
    for m in pl["before"]:
        scans += scan_op(f"txy_{m.lower()}_boilingOnly", pl, m, P, pl["before"][m][1])
        scans += scan_op(f"txy_{m.lower()}", pl, m, P, record=True)
    exp = ""
    if s0["isobars"] is None:
        mods = "txy_ideal  " + "  ".join(f"txy_{m.lower()}_boilingOnly  txy_{m.lower()}" for m in pl["before"])
        exp = f"""    {{
        name      largestStudy;
        component {c1};
        kind      txy;
        models    ( {mods} );
        dataset   "{cc.EXTRACTS}/{s0['path'].name}";
        source    "fitted: doi {s0['doi']}";
    }}
"""
    return f"""/*---------------------------------------------------------------------------*\\
  {c1} + {c2} -- boiling points AND heats of mixing in one fit.

  Written by bin/choupo-curate pair {c1} {c2} --with-heats.

  No measured series is in this tree: constant/archiveDatasets names each one
  (DOI, NIST URL, sha256) and `bin/choupo-curate fetch` writes the points into
  {cc.EXTRACTS}/, which is gitignored.  They were transcribed by the
  archive and have not been read back against the articles.

{declaration(pl)}
  @@RESULT-BEGIN@@
{cc.wrap(result)}
  @@RESULT-END@@
\\*---------------------------------------------------------------------------*/

operations
(
{ops}{scans});

experimental
(
{exp});
"""


def proposal_name(stem, m):
    return f"{stem}.proposal.dat" if m == "NRTL" else f"{stem}.{m}.proposal.dat"


def fit_names(m):
    """{operation: alpha}: two starts at every alpha the rule allows."""
    if m != "NRTL":
        return {f"fit_{m.lower()}": None, f"fit_{m.lower()}_start2": None}
    return {f"fit_nrtl{'' if al == ALPHA0 else f'_alpha{100 * al:.0f}'}{s}": al for al in ALPHAS for s in ("", "_start2")}


def model_ops(pl, m, best=None, only=None):
    """The fits of `fit_names`: from zero, and (start2) from the catalogue's
    parameters.  `best`: which one writes the proposal (the record's)."""
    stem = curation_roots.pair_stem(pl["c1"], pl["c2"])
    cat = pl["before"][m][1]
    out = ""
    for nm, al in fit_names(m).items():
        if only is None or nm in only:
            start = {k: cat[k] if nm.endswith("_start2") else 0.0 for k in KEYS}
            if al is not None:
                start["alpha"] = al
            out += fit_op(nm, pl, m, start, pl["bubFit"], pl["bubHeld"], pl["heatFit"], pl["sigma"],
                          pl["origin"], band=pl["band"].get(m),
                          proposal=proposal_name(stem, m) if nm == (best or f"fit_{m.lower()}") else None)
    return out


def declare(pl):
    case = case_dir(pl)
    if case.exists():
        refuse(f"{case.relative_to(ROOT)} exists -- never overwritten (--resume runs it)")
    rel = case.relative_to(ROOT).as_posix()
    c1, c2 = pl["c1"], pl["c2"]
    for d in ("system", "constant"):
        (case / d).mkdir(parents=True)
    (case / f"{case.name}.cho").write_text("")
    (case / "system" / "controlDict").write_text(
        f"""/*  {c1} + {c2}: {' and '.join(pl['before'])} fitted to measured boiling points and heats
    of mixing together.  The declaration and the result are in system/propsDict.  */

application   choupoProps;
description   "{' and '.join(pl['before'])} {c1}-{c2} regressed to measured bubble temperatures and heats of mixing together (ThermoML locates, the articles source)";
verbosity     2;
""")
    (case / "constant" / "thermoPhysPropDict").write_text(cc.thermo_dict(c1, c2, f"""/*---------------------------------------------------------------------------*\\
  {c1} + {c2}: gamma-phi at low pressure.  Vapour ideal gas, no Poynting term;
  vapour pressures the catalogue's own records.  The inline pair is the fit's
  starting point (each operation states its own), never a result.
\\*---------------------------------------------------------------------------*/

"""))
    (case / cc.DECL).write_text(decl_text(pl, rel))
    (case / "system" / "propsDict").write_text(
        props_text(pl, "".join(model_ops(pl, m) for m in pl["before"])))
    return case


def committed(case):
    return [p for p in sorted(case.rglob("*")) if p.is_file()
            and cc.EXTRACTS not in p.relative_to(case).as_posix()]


def equation(m, alpha):
    if m == "NRTL":
        return ("tau_ij = a_ij + b_ij / T [b in K], G_ij = exp(-alpha tau_ij), Renon & Prausnitz "
                "direction (src/thermo/activityCoefficient/NRTL.cpp); a_ij, a_ji, b_ij, b_ji"
                f" fitted, alpha {alpha:.2f} fixed (one of {', '.join(f'{x:.2f}' for x in sorted(ALPHAS))})")
    return ("tau_ij = exp(-(a_ij + b_ij T + c_ij T^2) / T) [a in K], Abrams & Prausnitz "
            "(src/thermo/activityCoefficient/UNIQUAC.cpp); r and q each component's own record; "
            "a_ij, a_ji, b_ij, b_ji fitted, c = 0")


def nums(pl, n):
    """The before -> after sentence of the header and of the record."""
    f = lambda p, u, d: (f"{p[0][0]:.{d}f} -> {p[1][0]:.{d}f} {u} ("
                         + (f"95th percentile {p[0][3]:.{d}f} -> {p[1][3]:.{d}f}, " if len(p[0]) > 3 else "")
                         + f"max {p[0][1]:.{d}f} -> {p[1][1]:.{d}f})")
    s = (f"mean |dT| {f(n['bubble'], 'K', 3)} over {n['bubble'][1][2]} bubble points of "
         f"{len(pl['studies'])} article(s); mean |dH| {f(n['heat'], 'J/mol', 0)} over "
         f"{n['heat'][1][2]} heats of {len(pl['heatFit']) + len(pl['heatHeld'])} article(s)")
    if pl["bubHeld"]:
        s += f"; held-out bubble articles ({len(pl['bubHeld'])}) {f(n['bubbleHeld'], 'K', 3)}"
    if pl["heatHeld"]:
        s += f"; held-out heat articles ({len(pl['heatHeld'])}) {f(n['heatHeld'], 'J/mol', 0)}"
    if n["discarded"]:
        s += f"; the {n['discarded'][1][2]} discarded points {f(n['discarded'], 'K', 2)}"
    s += f"; temperatures of nine that split the liquid {len(n['splits'][0])} -> {len(n['splits'][1])}"
    if pl["azeo"]:
        z = pl["azeo"]
        g = lambda q: f"x {q[1]:.3f}, {q[2]:.2f} K" if q[0] else "none"
        s += (f"; azeotrope at {z['P']:g} kPa: measured x {z['x']:.3f}, {z['T']:.2f} K, "
              f"{g(n['azeo'][0])} -> {g(n['azeo'][1])}")
    return s


def curation_block(pl, m, n, bad, alpha):
    r = lambda v, d=4: "none" if v is None else f"{v:.{d}f}"
    L = [("rule", f'"{RULE}"'), ("activityModel", m), ("residual", '"T_bubble+HE"'),
         ("objective", "leastSquares"), ("alphaFree", "false"),
         ("sigmaHE", f"{pl['sigma']:.4g} J/mol"),
         ("outliersDropped", sum(map(len, pl["discards"].values()))),
         ("bubbleArticles", len(pl["studies"])), ("bubbleArticlesHeldOut", len(pl["bubHeld"])),
         ("bubblePoints", n["bubble"][1][2]),
         ("meanAbsError", r(n["bubble"][1][0]) + " K"), ("meanAbsErrorBefore", r(n["bubble"][0][0]) + " K"),
         ("p95AbsError", r(n["bubble"][1][3]) + " K"), ("p95AbsErrorBefore", r(n["bubble"][0][3]) + " K"),
         ("maxAbsError", r(n["bubble"][1][1]) + " K"), ("maxAbsErrorBefore", r(n["bubble"][0][1]) + " K")]
    if pl["bubHeld"]:
        L += [("heldOutMeanAbsError", r(n["bubbleHeld"][1][0]) + " K"),
              ("heldOutMeanAbsErrorBefore", r(n["bubbleHeld"][0][0]) + " K")]
    L += [("heatArticles", len(pl["heatFit"]) + len(pl["heatHeld"])), ("heatArticlesHeldOut", len(pl["heatHeld"])),
          ("heatPoints", n["heat"][1][2]),
          ("heatMeanAbsError", r(n["heat"][1][0], 1) + " J/mol"),
          ("heatMeanAbsErrorBefore", r(n["heat"][0][0], 1) + " J/mol"),
          ("heatMaxAbsError", r(n["heat"][1][1], 1) + " J/mol")]
    if pl["heatHeld"]:
        L += [("heldOutHeatMeanAbsError", r(n["heatHeld"][1][0], 1) + " J/mol"),
              ("heldOutHeatMeanAbsErrorBefore", r(n["heatHeld"][0][0], 1) + " J/mol")]
    if n["discarded"]:
        L += [("discardedMeanAbsError", r(n["discarded"][1][0]) + " K"),
              ("discardedMeanAbsErrorBefore", r(n["discarded"][0][0]) + " K")]
    L += [("oneLiquid", str(not n["splits"][1]).lower()),
          ("acceptance", "againstCatalogueRecord"),
          ("failed", f"( {' '.join(bad)} )"), ("verdict", "notAccepted" if bad else "accepted")]
    return "curation\n{\n" + "".join(f"    {k:<30} {v};\n" for k, v in L) + "}\n"


def record_text(pl, m, prop, case_rel, n, bad, alpha):
    c1, c2 = pl["c1"], pl["c2"]
    stem = curation_roots.pair_stem(c1, c2)
    hdr = f"""/*---------------------------------------------------------------------------*\\
  {m} binary interaction parameters --- {c1}(i) + {c2}(j)

  FITTED BY CHOUPO (bin/choupo-curate pair {c1} {c2} --with-heats) to measured
  bubble temperatures AND heats of mixing in one least-squares problem.  The
  articles under `evidence` are the source of the measurements; the NIST/TRC
  ThermoML Archive located them.  No measured point is in this record or this tree.
  The parameters are Choupo's own work.

{cc.wrap("EQUATION: " + equation(m, alpha) + ".  FRAME: ideal-gas vapour, no Poynting term, the catalogue's own vapour-pressure records.")}

{cc.wrap("CATALOGUE RECORD -> THIS FIT, same points: " + nums(pl, n) + ".")}

{cc.wrap("NOT ACCEPTED (" + ", ".join(bad) + "): the catalogue record stands." if bad else "ACCEPTED by the rule; NOT PROMOTED: the catalogue record is unchanged until this one replaces it.")}

  REPRODUCE: `bin/choupo-curate fetch {case_rel}`, then run the case; it
  writes {proposal_name(stem, m)}.
\\*---------------------------------------------------------------------------*/

recordType binaryInteractionParameters;
schemaVersion 1;

pair {{ i {c1}; j {c2}; }}

"""
    rec = cc.record_from_proposal(prop, hdr, cc.case_record_fields(case_rel))
    return rec.rstrip("\n") + "\n\n" + curation_block(pl, m, n, bad, alpha)


def fitted(js, name, pl, alpha):
    d = (cc.op_result(js, name) or {}).get("diagnostics", {})
    vals = {k: d.get(_path(pl["c1"], pl["c2"], k)) for k in KEYS}
    known = None not in vals.values() and all(math.isfinite(v) for v in vals.values())
    ok = d.get("converged") == 1 and not d.get("params_at_bound") and known
    if alpha is not None:
        vals["alpha"] = alpha
    return {"ok": ok, "known": known, "vals": vals, "alpha": alpha, "chi2": d.get("chi2"),
            "corr": d.get("max_abs_corr"), "converged": d.get("converged")}


def choose(pl, m, fits):
    """(the operation kept or None, the sentences that say why): the lower chi2
    of the two starts at each alpha, then the alpha, on chi2 alone."""
    note, best, low = "", {}, {}
    for al in dict.fromkeys(f["alpha"] for f in fits.values()):
        two = [q for q in fits if fits[q]["alpha"] == al]
        known = [fits[q]["chi2"] for q in two if fits[q]["known"] and fits[q]["chi2"] is not None]
        low[al] = min(known) if known else None
        good = [q for q in two if fits[q]["ok"]]
        if good:
            c = min(fits[q]["chi2"] for q in good)
            best[al] = next(q for q in good if fits[q]["chi2"] <= (1 + SAME_CHI2) * c)
        note += "".join(f"{q} {'ran to a bound' if fits[q]['converged'] == 1 else 'did not converge'} "
                        "and is removed.  " for q in two if not fits[q]["ok"])
    if m != "NRTL":
        return best.get(None), note
    ref, pick = low[ALPHA0], best.get(ALPHA0)
    other = [q for al, q in best.items() if al != ALPHA0]
    for q in other:
        note += (f"alpha {fits[q]['alpha']:.2f}: chi2 {fits[q]['chi2']:.4g} against "
                 f"{'none' if ref is None else f'{ref:.4g}'} at {ALPHA0:.2f}.  ")
    if other:
        q = min(other, key=lambda o: fits[o]["chi2"])
        if ref is None or fits[q]["chi2"] <= (1 - ALPHA_GAIN) * ref:
            pick = q
    return pick, note


def starts(pl, m, fits, best):
    """(agree, K, J/mol): the two starts at the alpha kept, on one chi2 or one curve."""
    o = next(q for q in fits if q != best and fits[q]["alpha"] == fits[best]["alpha"])
    if not fits[o]["known"]:
        return False, None, None
    dT, dH = curve_gap(pl, m, fits[best]["vals"], fits[o]["vals"])
    a, b = fits[best]["chi2"], fits[o]["chi2"]
    chi = fits[o]["ok"] and max(a, b) <= (1 + SAME_CHI2) * min(a, b)
    return chi or (dT < SAME_K and dH < SAME_J), dT, dH


def run(case, pl):
    """Fit, judge, write the records, seal, run the sealed case."""
    rel = case.relative_to(ROOT).as_posix()
    stem = curation_roots.pair_stem(pl["c1"], pl["c2"])
    pd = case / "system" / "propsDict"
    on_disk = re.search(r"  @@DECLARATION-BEGIN@@.*?@@DECLARATION-END@@\n", pd.read_text(), re.S)
    if not on_disk or on_disk.group(0) != declaration(pl) or (case / cc.DECL).read_text() != decl_text(pl, rel):
        refuse(f"{rel}: the declaration on disk is not the one the rule gives now -- it is never "
               "rewritten after it was declared")
    (case / cc.EXTRACTS).mkdir(parents=True, exist_ok=True)
    keep = {Path(d["file"]).name for d in cc.parse_decl(case)}
    for p in (pl["work"] / "extracts").glob("*.dat"):
        if p.name in keep:
            shutil.copy(p, case / cc.EXTRACTS / p.name)
    res = {"pair": [pl["c1"], pl["c2"]], "case": cc.label(case), "models": {}, "heatScale": pl["heatScale"],
           "azeo": pl["azeo"], "articles": [len(pl["bubFit"]), len(pl["bubHeld"]), len(pl["heatFit"]), len(pl["heatHeld"])]}
    ops, texts = "", []
    for m in pl["before"]:
        fits = {}
        for nm, al in fit_names(m).items():      # one operation a run: one that fails cannot stop another
            _, _, _, js = run_ops(pl, [model_ops(pl, m, only=(nm,))])
            fits[nm] = fitted(js, nm, pl, al)
        best, note = choose(pl, m, fits)
        if best is None:
            res["models"][m] = {"accepted": False, "failed": ["noConvergence"],
                                "n": {k: (v, None) for k, v in (("bubble", tstat(pl["scoreBefore"][m], pl["studies"])),
                                      ("heat", hstat(pl["scoreBefore"][m], pl["heatFit"] + pl["heatHeld"])))}}
            texts.append(f"{m}: NOT ACCEPTED (noConvergence): the catalogue record stands.  " + note)
            continue
        same, gapT, gapH = starts(pl, m, fits, best)
        note += ("The other start gave no parameters.  " if gapT is None else
                 f"The two starts: curves within {gapT:.3f} K and {gapH:.1f} J/mol.  ")
        n, bad = judge(pl, m, fits[best]["vals"], {"same": same})
        f = fits[best]
        sc, rc, out, js = run_ops(pl, [model_ops(pl, m, best=best, only=(best,))])
        prop = sc / proposal_name(stem, m)
        if rc or not prop.exists():
            refuse(f"{best} of {rel} exited {rc} / wrote no proposal: {out[-600:]}")
        rp = case / "constant" / "parameters" / m / f"{stem}.dat"
        rp.parent.mkdir(parents=True, exist_ok=True)
        rp.write_text(record_text(pl, m, prop.read_text(), rel, n, bad, f["alpha"]))
        ops += model_ops(pl, m, best=best, only=[nm for nm in fits if fits[nm]["ok"]])
        v = f["vals"]
        texts.append(f"{m}: {'NOT ACCEPTED (' + ', '.join(bad) + '): the catalogue record stands' if bad else 'ACCEPTED'}.  "
                     f"{best}: a_ij {v['a_ij']:.4f}, a_ji {v['a_ji']:.4f}, b_ij {v['b_ij']:.4f}, b_ji "
                     f"{v['b_ji']:.4f}" + (f", alpha {v['alpha']:.3f}" if m == "NRTL" else "")
                     + ("; no correlation computed (ill-conditioned)" if f["corr"] is None else f"; largest correlation {f['corr']:.3f}")
                     + f".  Catalogue record -> this fit: {nums(pl, n)}.  " + note)
        res["models"][m] = {"accepted": not bad, "failed": bad, "vals": v, "corr": f["corr"], "best": best,
                            "n": n, "alpha": f["alpha"], "gapK": gapT, "gapJ": gapH,
                            "fits": {q: {k: v for k, v in g.items() if k != "vals"} for q, g in fits.items()}}
    if not ops:
        pd.write_text(props_text(pl, "".join(model_ops(pl, m) for m in pl["before"]), "  ".join(texts)))
        return res
    gone = [m for m in pl["before"] if not (case / "constant" / "parameters" / m / f"{stem}.dat").exists()]
    pl2 = dict(pl, before={m: v for m, v in pl["before"].items() if m not in gone})
    text = props_text(pl2, ops, "WHAT THE RUN FOUND.  " + "  ".join(texts))
    if gone:                 # the declaration names every model declared, fitted or not
        text = re.sub(r"  @@DECLARATION-BEGIN@@.*?@@DECLARATION-END@@\n", lambda _m: declaration(pl), text, flags=re.S)
    pd.write_text(text)
    cc.seal(case, adopt=[f"parameters/{m}/{stem}.dat" for m in pl2["before"]])
    rc, out, js = cc.run_props(case)
    if rc:
        refuse(f"the sealed case {rel} exited {rc}: {out[-600:]}")
    return res


# --------------------------------------------------------------------------
#  promotion (lote 56, 2026-12-25): an accepted fit REPLACES the catalogue record
# --------------------------------------------------------------------------
PROMOTED_BY = "bin/choupo-curate pairs --with-heats --promote"
#  Lote 56: promoted, then the cases that read the record were run.  A pair is
#  refused when a MEASURED anchor of such a case moves away by more than a small
#  stated tolerance: ANCHOR_TOL, or the series' own stated uncertainty where it
#  states one -- not by any amount (section 14.4).  A move inside it is said in
#  the record, in plain words (SLIGHTLY_WORSE).  TAKEN_BACK: refused pairs.
ANCHOR_TOL = {"temperature_K": 0.2, "moleFraction": 0.005}
TAKEN_BACK = {
    ("methanol-water", "NRTL"): (
        "tutorials/props/molecular/mhv01_methanol_water_100C, the measured bubble pressures at "
        "373.15 K (its anchors): at x_methanol 0.352 the gamma-phi model moves from 225.8 to "
        "234.8 kPa against 216.5 kPa measured, past the case's 8 % band, and at 0.522 from "
        "264.9 to 271.7 kPa against 251.0 kPa (2.6 to 4 % further, about 0.7 to 1 K in bubble "
        "temperature: beyond the 0.2 K tolerance).  The held-out vapour composition of "
        "10.1021/je200341c (+0.001) was inside it"),
}
SLIGHTLY_WORSE = {
    ("ethanol-ethylAcetate", "NRTL"): (
        "on the series tutorials/props/curation/curate07 fits to, the mean bubble-temperature "
        "error grew from 0.058 to 0.141 K (+0.083 K, inside the series' stated 0.09 K), and on "
        "its held-out series the mean error of the vapour composition from 0.0017 to 0.0028 "
        "(+0.001 in mole fraction); its held-out bubble temperatures came closer (0.111 to "
        "0.027 K) and its heats of mixing from hundreds of J/mol to tens"),
}
TABLE_CSV = curation_roots.HEATS / "heats-table.csv"


def _decl_articles(case):
    """{"bubble": [(doi, held)], "heat": [(doi, held)]} from the declaration the
    case froze before its fit (the article lists of `declaration`)."""
    t = (case / "system" / "propsDict").read_text()
    m = re.search(r"@@DECLARATION-BEGIN@@(.*?)@@DECLARATION-END@@", t, re.S)
    s = " ".join(m.group(1).split()) if m else ""
    out = {}
    for key, a, b in (("bubble", "BUBBLE TEMPERATURES", "HEATS OF MIXING"),
                      ("heat", "HEATS OF MIXING", "AZEOTROPE")):
        i = s.find(a)
        j = s.find(b, i + 1) if i >= 0 else -1
        seg = s[i:j if j > 0 else None] if i >= 0 else ""
        seg = seg.split(" SET ASIDE:")[0]
        arts = re.split(r" (?=10\.\d{4,}/)", seg)[1:]
        out[key] = [(x.split()[0], "HELD OUT" in x) for x in arts]
    return out


def run_counts():
    """(accepted fits of the full run, of those with no held-out article), read
    from the run's table -- generated, never copied."""
    import csv
    rows = [r for r in csv.DictReader(TABLE_CSV.open()) if r["verdict"] == "accepted"]
    return len(rows), sum(1 for r in rows if r["bubbleArticlesHeldOut"] == "0"
                          and r["heatArticlesHeldOut"] == "0")


def promoted_text(text, case, m, old_case, counts):
    """The catalogue form of an accepted case-local record of this rule."""
    stem = case.name
    rf = crp.strip_comments(text)
    cur = crp.block(rf, "curation") or ""
    par = crp.block(rf, "parameters") or ""
    i, j = crp.word(par, "i"), crp.word(par, "j")
    case_rel = case.relative_to(ROOT).as_posix()
    arts = _decl_articles(case)
    held = [(k, d) for k in ("bubble", "heat") for d, h in arts.get(k, []) if h]
    hdr_old = text[:text.index("\\*---")]
    keep = re.search(r"\n(  EQUATION:.*?)\n\n(  CATALOGUE RECORD -> THIS FIT.*?)\n\n", hdr_old, re.S)
    if not keep:
        refuse(f"{m} {stem}: the case-local header carries no EQUATION / CATALOGUE RECORD paragraph")
    nacc, nnone = counts
    if held:
        hs = []
        if any(k == "bubble" for k, _ in held):
            hs.append(f"bubble temperatures of {', '.join(d for k, d in held if k == 'bubble')}: "
                      f"mean |dT| {crp.word(cur, 'heldOutMeanAbsErrorBefore')} under the record it "
                      f"replaces, {crp.word(cur, 'heldOutMeanAbsError')} under this one")
        if any(k == "heat" for k, _ in held):
            hs.append(f"heats of mixing of {', '.join(d for k, d in held if k == 'heat')}: mean "
                      f"|dH| {crp.word(cur, 'heldOutHeatMeanAbsErrorBefore')} under the record it "
                      f"replaces, {crp.word(cur, 'heldOutHeatMeanAbsError')} under this one")
        ho = ("HELD OUT (whole articles, never fitted, not even at the end): " + "; ".join(hs) + ".")
    else:
        ho = ("NOTHING WAS HELD OUT: neither property had three articles.  Its acceptance is "
              f"IN-SAMPLE, as for {nnone} of the {nacc} fits the full run accepted "
              f"({TABLE_CSV.relative_to(ROOT).as_posix()}): it says how well the equation "
              "serves both properties on its own data, not how well it predicts.")
    worse = SLIGHTLY_WORSE.get((stem, m))
    if worse:
        worse = ("\n\n" + cc.wrap("WHAT GOT SLIGHTLY WORSE, inside the tolerance of the rule "
                                  "(section 14.4): " + worse + "."))
    cal = ("calorimetricFit true: the heats of mixing were fitted, so where EVERY pair of an "
           "NRTL mixture carries the mark the liquid enthalpy takes h^E from this activity "
           "model (src/thermo/ThermoPackage.cpp, H_liquid_formation)."
           if m == "NRTL" else
           "calorimetricFit true: the heats of mixing were fitted.  The engine's UNIQUAC does "
           "not read the mark yet (only NRTL turns h^E on, src/thermo/activityCoefficient/"
           "NRTL.H): the liquid enthalpy of a UNIQUAC mixture stays ideal.")
    hdr = f"""/*---------------------------------------------------------------------------*\\
  {m} binary interaction parameters --- {i}(i) + {j}(j)

  FITTED BY CHOUPO (bin/choupo-curate pair {i} {j} --with-heats) to measured
  bubble temperatures AND heats of mixing in one least-squares problem, under
  the rule of docs/design/binary-pairs-from-open-measurements.md section 14.
  The articles under `evidence` are the source of the measurements; the
  NIST/TRC ThermoML Archive located them.  No measured point is in this record
  or this tree.  The parameters are Choupo's own work.

{keep.group(1)}

{keep.group(2)}

{cc.wrap(ho)}{worse or ''}

  reviewStatus autoPromoted; review {{ by none; }}: PROMOTED AUTOMATICALLY by
  `{PROMOTED_BY}` on {date.today().isoformat()}, because the rule accepted
  it against the catalogue record on the same points (the `curation {{}}`
  block), and NO HUMAN HAS REVIEWED IT.  The engine says so on every run that
  reads it.  It REPLACES the record fitted to bubble temperatures alone in
  {old_case} (the git history keeps it; that case still regresses it).

{cc.wrap(cal)}

  REPRODUCE: `bin/choupo-curate fetch {case_rel}`, then run the case; it
  writes {proposal_name(stem, m)}, which bin/curate/check_regressed_pairs.py
  (arm s) holds equal to this record.
\\*---------------------------------------------------------------------------*/

recordType binaryInteractionParameters;
schemaVersion 1;

pair {{ i {i}; j {j}; }}

"""
    body = cc.body_of(text)
    last = "alpha" if m == "NRTL" else "c_ji"
    body, k = re.subn(r"(\nparameters\n\{\n(?:[^}]*\n)?    " + last + r"\s+[^;\n]+;\n)",
                      lambda mm: mm.group(1) + "    calorimetricFit true;   // heats of mixing fitted (section 14)\n",
                      body, count=1)
    if k != 1:
        refuse(f"{m} {stem}: no `{last}` line in its parameters block to mark")
    body, k = re.subn(r"(\n    reviewStatus\s+)interim;",
                      lambda mm: mm.group(1) + "autoPromoted;\n" + cc.REVIEW_NONE
                      + f'    promotedBy    "{PROMOTED_BY}";\n'
                      + f'    promotedDate  "{date.today().isoformat()}";', body, count=1)
    if k != 1:
        refuse(f"{m} {stem}: its record is not `reviewStatus interim`")
    body, k = re.subn(r"(\ncuration\n\{\n)", lambda mm: mm.group(1)
                      + f'    {"replacesRecordOf":<30} "{old_case}";\n', body, count=1)
    if k != 1:
        refuse(f"{m} {stem}: no curation block")
    return hdr + body


def _top_block(text, name):
    """(start, end) of a top-level `name { ... }` block (at column 0), or None."""
    mm = re.search(r"(?m)^%s\s*\n\{" % re.escape(name), text)
    if not mm:
        return None
    k, depth = text.index("{", mm.start()), 0
    for n in range(k, len(text)):
        depth += {"{": 1, "}": -1}.get(text[n], 0)
        if depth == 0:
            return mm.start(), n + 1
    return None


def into_sets(new, old):
    """A catalogue record that holds NAMED SETS (contract K3, src/thermo/PairSets.H):
    the joint fit replaces the PREFERRED set's parameters and provenance; every other
    set, and the `preferred` line, are kept as they were.  The header keeps the old
    record's NAMED SETS paragraphs, said to quote the replaced preferred set."""
    pref = re.search(r"(?m)^preferred\s+(\w+)\s*;", old).group(1)
    s = _top_block(old, "sets")
    sets = old[s[0]:s[1]]
    mm = re.search(r"(?m)^    %s\s*\n    \{" % re.escape(pref), sets)
    k, depth = sets.index("{", mm.start()), 0
    for n in range(k, len(sets)):
        depth += {"{": 1, "}": -1}.get(sets[n], 0)
        if depth == 0:
            break
    inner = ""
    for name in ("parameters", "provenance"):
        a, b = _top_block(new, name)
        inner += "\n" + "\n".join(("        " + ln) if ln.strip() else "" for ln in new[a:b].splitlines()) + "\n"
    sets = sets[:k] + "{" + inner + "    }" + sets[n + 1:]
    a1, b1 = _top_block(new, "parameters")
    a2, b2 = _top_block(new, "provenance")
    body = new[:a1].rstrip("\n") + f"\n\npreferred {pref};\n\n" + sets + new[b2:]
    hdr_end = body.index("\\*---")
    named = re.search(r"\n(  NAMED SETS.*?)\n\\\*---", old, re.S)
    if named:
        para = ("\n" + cc.wrap(f"The set `{pref}` (preferred) is this joint fit; the other sets are "
                                "unchanged, and the numbers the paragraphs below quote for the set "
                                f"`{pref}` are those of the record it replaced.") + "\n\n"
                + re.sub(r"(`%s` \(preferred\) is)\s+the record described above, unchanged\." % re.escape(pref),
                         r"\1 the joint fit\n  described above.", named.group(1)) + "\n")
        body = body[:hdr_end] + para.lstrip("\n") + body[hdr_end:]
    return body


def promote_one(case, m, counts):
    """Move the case's accepted record of model m into the catalogue, over the
    record it was judged against; reseal the case.  Returns the destination."""
    stem = case.name
    rp = case / "constant" / "parameters" / m / f"{stem}.dat"
    if not rp.exists():
        refuse(f"{m} {stem}: no case-local record (not fitted, or promoted already)")
    text = rp.read_text()
    st = crp.strip_comments(text)
    cur = crp.block(st, "curation") or ""
    if crp.word(st, "reviewStatus") != "interim":
        refuse(f"{m} {stem}: its record is not a case-local interim record")
    if crp.word(cur, "rule") != RULE:
        refuse(f"{m} {stem}: curation rule is not this tool's")
    if crp.word(cur, "verdict") != "accepted" or re.sub(r"[()\s]", "", crp.word(cur, "failed") or "x"):
        refuse(f"{m} {stem}: curation verdict `{crp.word(cur, 'verdict')}`, failed "
               f"`{crp.word(cur, 'failed')}` -- only an accepted fit is promoted")
    if crp.word(cur, "oneLiquid") != "true":
        refuse(f"{m} {stem}: curation oneLiquid `{crp.word(cur, 'oneLiquid')}`")
    if (stem, m) in TAKEN_BACK:
        refuse(f"{m} {stem}: TAKEN BACK in lote 56, a measured anchor moved away: "
               + TAKEN_BACK[(stem, m)])
    if m == "NRTL":
        split = crp.one_liquid_failures(crp.facts(text), stem)
    else:
        comps = {c: (case / "constant" / "components" / f"{c}.dat").read_text()
                 for c in (crp.word(crp.block(st, "parameters"), "i"), crp.word(crp.block(st, "parameters"), "j"))}
        split = crp.model_one_liquid_failures(crp.model_facts(text, m), m, comps, stem)
    if split:
        refuse(f"{m} {stem}: " + split[0])
    dest = cc.STD_PARAMS / m / f"{stem}.dat"
    if not dest.exists():
        refuse(f"{dest.relative_to(ROOT)} does not exist -- this rule replaces a catalogue record, it adds none")
    old = dest.read_text()
    od = crp.strip_comments(old)
    if crp.word(crp.block(od, "curation") or "", "rule") == RULE:
        refuse(f"{dest.relative_to(ROOT)} is already a record of this rule")
    old_case = crp.word(od, "fittedInCase") or "(a record that names no case)"
    new = promoted_text(text, case, m, old_case, counts)
    if re.search(r"(?m)^sets\s*$", old):
        new = into_sets(new, old)
    dest.write_text(new)
    rp.unlink()
    others = [f"parameters/{q}/{stem}.dat" for q in MODELS
              if (case / "constant" / "parameters" / q / f"{stem}.dat").exists()]
    try:
        cc.seal(case, adopt=others)
    except (SystemExit, Refused):
        dest.write_text(old)
        rp.write_text(text)
        cc.seal(case, adopt=others + [f"parameters/{m}/{stem}.dat"])
        raise
    cc.mark_result(case, f"{m}: ACCEPTED.",
                   f"{m}: ACCEPTED, PROMOTED on {date.today().isoformat()} into "
                   f"{dest.relative_to(ROOT).as_posix()} (reviewStatus autoPromoted, review by none).")
    return dest


def promote_all(only=None):
    import csv
    counts = run_counts()
    done, refused = [], []
    for r in csv.DictReader(TABLE_CSV.open()):
        if r["verdict"] != "accepted" or (only and r["pair"] not in only):
            continue
        try:
            d = promote_one(curation_roots.HEATS / r["pair"], r["model"], counts)
            done.append(d)
            cc.say(f"[{r['pair']}] {r['model']}: PROMOTED {d.relative_to(ROOT)}")
        except Refused as ex:
            refused.append((r["pair"], r["model"], str(ex)))
            cc.say(f"[{r['pair']}] {r['model']}: REFUSED {ex}")
    cc.say(f"{len(done)} promoted, {len(refused)} refused")
    return done, refused


# --------------------------------------------------------------------------
#  the commands
# --------------------------------------------------------------------------
def candidates():
    """Every catalogue pair of MODELS with an excess-enthalpy block in the
    archive: [(stem, {model: fit kind}, a, b)]."""
    ident = json.loads((cc.cache_root() / "identity.json").read_text())
    comp = {r["inchiKey"]: r["component"] for r in ident["records"] if r.get("status") == "resolved"}
    recs = {}
    for m in MODELS:
        for p in sorted((cc.STD_PARAMS / m).glob("*.dat")):
            k = re.search(r'method\s+"fitParameters\(([^)]*)\)', p.read_text())
            recs.setdefault(p.stem, {})[m] = k.group(1) if k else "other"
    seen = set()
    for e in cc.archive_json("index.json")["entries"]:
        if not any("xcess molar enthalpy" in p for p in e["propertiesDeclared"]):
            continue
        cs = sorted({comp[c["inchikey"]] for c in e["compounds"] if c["inchikey"] in comp})
        for i, a in enumerate(cs):
            for b in cs[i + 1:]:
                if curation_roots.pair_stem(a, b) in recs:
                    seen.add((a, b))
    key = {v: k for k, v in comp.items()}
    return [(curation_roots.pair_stem(a, b), recs[curation_roots.pair_stem(a, b)], a, b)
            for a, b in sorted(seen) if heat_blocks(key[a], key[b])]


def one(a, b, mode, models=None):
    work = Path(tempfile.mkdtemp(prefix="choupo-heats-"))
    try:
        pl = plan(a, b, work, models, heats_only=mode == "list")
        if mode == "list":
            return pl
        if mode == "plan":
            cc.say(declaration(pl))
            return pl
        if mode == "declare":
            case = declare(pl)
            cc.say(f"  declared {case.relative_to(ROOT)}")
            return pl
        case = case_dir(pl)
        if not case.exists():
            refuse(f"{case.relative_to(ROOT)} is not declared (--declare first)")
        return run(case, pl)
    finally:
        shutil.rmtree(work, ignore_errors=True)


TABLE = ("pair", "model", "seenBefore", "verdict", "failed", "alpha",
         "bubbleArticlesFitted", "bubbleArticlesHeldOut", "heatArticlesFitted", "heatArticlesHeldOut",
         "bubblePoints", "bubbleMeanBefore_K", "bubbleMean_K", "bubbleP95Before_K", "bubbleP95_K",
         "bubbleMaxBefore_K", "bubbleMax_K", "heatPoints", "heatMeanBefore_Jmol", "heatMean_Jmol", "heatScale_Jmol",
         "heldOutBubbleMeanBefore_K", "heldOutBubbleMean_K", "heldOutHeatMeanBefore_Jmol", "heldOutHeatMean_Jmol",
         "discardedPoints", "discardedMeanBefore_K", "discardedMean_K", "splitsBefore", "splits",
         "azeotropeMeasured", "azeotropeBefore", "azeotrope", "startsGap_K", "startsGap_Jmol", "maxCorrelation")


def table(files, dest):
    """One line a fit, from the outcomes `--run --json` wrote."""
    import csv
    rows = []
    for r in (r for f in files for r in json.loads(Path(f).read_text())):
        for m, q in r.get("models", {}).items() if isinstance(r.get("models"), dict) else ():
            n = q.get("n", {})
            two = lambda k, i, d: ["" if s is None or s[i] is None else f"{s[i]:.{d}f}" for s in n.get(k) or (None, None)]
            az = lambda z: "" if not z else "none" if not z[0] else f"{z[0]} x {z[1]:.3f} {z[2]:.2f} K"
            z, zz = r["azeo"], n.get("azeo") or (None, None)
            sp = n.get("splits") or (None, None)
            fx = lambda k, d: "" if q.get(k) is None else f"{q[k]:.{d}f}"
            stem = curation_roots.pair_stem(*r["pair"])
            rows.append(dict(zip(TABLE, [stem, m, "yes" if stem in SEEN else "no",
                "accepted" if q["accepted"] else "notAccepted", " ".join(q["failed"]), fx("alpha", 2), *r["articles"],
                n["bubble"][0][2], *two("bubble", 0, 3), *two("bubble", 3, 3), *two("bubble", 1, 3), n["heat"][0][2],
                *two("heat", 0, 1), f"{r['heatScale']:.1f}", *two("bubbleHeld", 0, 3), *two("heatHeld", 0, 1),
                (n.get("discarded") or ((0, 0, 0),))[0][2], *two("discarded", 0, 3),
                *("" if s is None else len(s) for s in sp),
                az(z and (z["kind"], z["x"], z["T"])), az(zz[0]), az(zz[1]), fx("gapK", 4), fx("gapJ", 2), fx("corr", 4)],
                strict=True)))
    rows.sort(key=lambda r: (r["pair"], r["model"]))
    with open(dest, "w", newline="") as f:
        w = csv.DictWriter(f, TABLE, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    return rows


def commit_declarations(cases):
    cc.git(["add", "--"] + [str(p) for c in cases for p in committed(c)])
    cc.git(["commit", "-q", "-m", f"Pairs with heats of mixing: {len(cases)} declaration(s), before any fit"])


def main(argv):
    import argparse
    ap = argparse.ArgumentParser(prog="choupo-curate pair|pairs --with-heats")
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("pair")
    p.add_argument("a")
    p.add_argument("b")
    p.add_argument("--model", choices=MODELS, action="append", help="default: every one the catalogue holds")
    p.add_argument("--plan", action="store_true", help="print the declaration, write nothing")
    p.add_argument("--declare-only", action="store_true")
    p.add_argument("--resume", action="store_true", help="the case is declared: fit it")
    p.add_argument("--promote", action="store_true")
    q = sp.add_parser("pairs")
    for f in ("list", "declare", "run", "promote"):
        q.add_argument("--" + f, action="store_true")
    q.add_argument("--only", nargs="*", help="record stems, e.g. isopropanol-water")
    q.add_argument("--json", nargs="+", help="write the outcome here; with --table, read these")
    q.add_argument("--table", metavar="CSV", help="write one line a fit from the --json outcomes, run nothing")
    for s in (p, q):
        s.add_argument("--no-commit", action="store_true")
    a = ap.parse_args(argv)
    if a.promote:
        if a.cmd == "pair":
            only = [curation_roots.pair_stem(cc.identity(a.a)[0], cc.identity(a.b)[0])]
        else:
            only = a.only
        _, refused = promote_all(only)
        return 1 if refused else 0
    if a.cmd == "pair":
        try:
            if a.plan or not a.resume:
                pl = one(a.a, a.b, "plan" if a.plan else "declare", a.model)
                if a.plan:
                    return 0
                if not a.no_commit:
                    commit_declarations([case_dir(pl)])
                if a.declare_only:
                    return 0
            r = one(a.a, a.b, "run", a.model)
            cc.say(json.dumps(r, indent=1))
            return 0
        except Refused as ex:
            cc.say("choupo-curate: REFUSED\n  " + str(ex))
            return 1
    if a.table:
        cc.say(f"{len(table(a.json, a.table))} fits -> {a.table}")
        return 0
    todo = [c for c in candidates() if not a.only or c[0] in a.only]
    for s in set(a.only or []) - {c[0] for c in todo}:
        cc.say(f"[{s}] no catalogue pair with an excess-enthalpy block")
    out, done = [], []
    mode = "list" if a.list else "declare" if a.declare else "run"
    for stem, recs, x, y in todo:
        t0, r = time.time(), {"pair": stem, "records": recs}
        try:
            v = one(x, y, mode)
            if mode == "run":
                r.update(v, outcome="; ".join(f"{m} {'accepted' if q['accepted'] else 'not accepted: ' + ' '.join(q['failed'])}"
                                              for m, q in v["models"].items()))
            else:
                r.update(outcome="qualifies" if a.list else "declared", models=list(v["before"]),
                         bubbleArticles=len(v["studies"]),
                         heatArticles=len(v["heatFit"]) + len(v["heatHeld"]),
                         heatPoints=sum(q["n"] for q in v["heatFit"] + v["heatHeld"]))
                if a.declare:
                    done.append(case_dir(v))
        except Refused as ex:
            r["outcome"] = "refused: " + str(ex)
        except SystemExit as ex:
            r["outcome"] = f"refused (exit {ex.code})"
        r["seconds"] = round(time.time() - t0, 1)
        cc.say(f"[{stem}] {r['outcome'][:260]}  ({r['seconds']} s)")
        out.append(r)
        if a.json:
            Path(a.json[0]).write_text(json.dumps(out, indent=1, default=str))
    if done and not a.no_commit:
        commit_declarations(done)
    cc.say(f"{len(out)} pair(s): " + ", ".join(f"{sum(1 for r in out if r['outcome'].startswith(w))} {w}" for w in
           ("qualifies", "declared", "NRTL accepted", "refused") if any(r["outcome"].startswith(w) for r in out)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
