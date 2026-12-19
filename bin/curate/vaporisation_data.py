#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""vaporisation_data -- a sourced vaporisation datum for every volatile record.

    bin/curate/vaporisation_data.py            the table and the refusals, by name
    bin/curate/vaporisation_data.py --write    write the blocks into the records
    bin/curate/vaporisation_data.py --check    fail when a written block is not
                                               what this script derives today
Options: --chemsep <chemsep1.xml>  --thermoml <dir>  (default: thirdParty/ of this
tree; both are gitignored mirrors, see the README of each).  Run with `python3 -I`.

THE NUMBER.  standardThermochemistry { vaporisation { dH_298; } } is the enthalpy
from the liquid at 1 bar to the IDEAL gas at 1 bar, 298.15 K:

    dH_298 = dHvap(298.15 K) + P0 (T dB/dT - B),    P0 = Psat(298.15 K)

  dHvap  the ChemSep pure-component databank v8.3 (Artistic-2.0), matched by CAS,
         property HeatOfVaporization, its equation 106 read at 298.15 K: the REAL
         saturated vapour less the liquid;
  B      the second virial coefficient of Tsonopoulos (Poling et al., 5th ed.,
         Eq. 4-5.4), non-polar form, on the RECORD's Tc, Pc and omega;
  P0     the record's own vapour-pressure law where 298.15 K lies in its window,
         else the databank's equation 101 (its own window).
The liquid is the one at P0, not at 1 bar: the step v (1 - a T)(P0 - 1 bar) is
below 20 J/mol at the 10 bar where this script stops.

THE WITNESSES, none of which is a value that enters a record:
  M  measured enthalpies of vaporisation of the LIQUID within 15 K of 298.15 K, in
     the NIST/TRC ThermoML archive, carried to 298.15 K on equation 106's own shape.
     Calorimetry outranks second-law values.  The tree's rule
     (thirdParty/thermoml/README.md) is that a value enters a record only from the
     ARTICLE, read: here a measurement confirms or refuses the databank's number,
     and a refusal prints the DOI to read.
  P  the slope of MEASURED vapour pressures in the same archive, per article: at least
     P_MIN points of the liquid within P_SPAN of 298.15 K and on both sides of it or
     within 5 K, ln P linear in 1/T, carried from the mean of 1/T as above;
  A  Clausius-Clapeyron on the record's own vapour-pressure law, where 298.15 K lies
     in that law's window;
  V  Clausius-Clapeyron on the databank's equation 101, a separate correlation with
     its own window, where 298.15 K lies in it.
  Watson from HvapTb is NOT a witness: HvapTb is equation 106 at Tb.
     Chromatographic and evaporation-rate methods are left out of M and P: they are
     calibrated on other compounds' values.

THE RULE.  What is measured decides: M, or P where there is no M.  Where the
databank's heat agrees with it within the band, the datum is the databank's.  Where
the databank is refuted, or has no heat to give, and the slope of the record's OWN
law (A) agrees with what is measured, the datum is A.  Where nothing is measured, A
decides (it is the law the engine ties the liquid to), and V only where 298.15 K is
outside A's window.  The band is BAND of the heat, or the measurement's own expanded
uncertainty when that is larger (never above twice BAND).  Nothing else is written:
the record keeps Watson, and is listed with its reason.

THE CHECK kept in each record (`checks { liquidHf298 }`) is the gas datum less the
heat of a SECOND route, the first of P, A, V, Watson inside the band.  P there is a
slope regressed here, not a number of the archive; a measured heat M never enters.
P and A are NOT independent where the record's law was itself fitted to measured
pressures of the archive (the record says so, and so does its block).
"""
import argparse
import glob
import json
import math
import os
import re
import statistics
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
COMP = os.path.join(ROOT, "data", "standards", "components")
T0, R = 298.15, 8.314462618
BAND = 0.03              # of the heat: the two routes agree
T_NEAR = 15.0            # K, a measurement's distance from 298.15 K
P_SPAN, P_MIN = 40.0, 5  # K and points, a measured vapour-pressure slope
T_SHORT = 10.0           # K, the furthest eq. 106 / 101 is read below its own Tmin
P0_MAX = 10.0e5          # Pa, above it the truncated virial equation is not used
CORR_MAX = 0.05          # of the heat: the largest correction trusted to it
FITTED = "FITTED by bin/choupo-curate vp to"     # how such a vapour-pressure law says so
MARK = "bin/curate/vaporisation_data.py"


# ------------------------------------------------------------------ the records
def live(t):
    t = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), t, flags=re.S)
    return re.sub(r"//[^\n]*", "", t)


def body(t, key):
    """The text inside `key { ... }` at the top level of t, or None."""
    m = re.search(r"(?m)^[ \t]*" + key + r"\s*\{", t)
    if not m:
        return None
    i, d = m.end(), 1
    while i < len(t) and d:
        d += {"{": 1, "}": -1}.get(t[i], 0)
        i += 1
    return t[m.end():i - 1]


def scalar(t, key):
    m = re.search(r"(?m)^\s*" + key + r"\s+([-+0-9.eE]+)\s*;", t)
    return float(m.group(1)) if m else None


def word(t, key):
    m = re.search(r"(?m)^\s*" + key + r"\s+([^\s;]+)\s*;", t)
    return m.group(1) if m else None


def read_record(path):
    raw = open(path, encoding="utf-8").read()
    t = live(raw)
    th = body(t, "standardThermochemistry")
    vp = body(t, "vaporPressure")
    r = {"name": os.path.basename(path)[:-4], "path": path, "raw": raw,
         "cas": word(t, "CAS"), "formula": word(t, "formula"), "th": th is not None,
         "state": word(t, "referenceState") or "idealGas", "vp": vp is not None}
    for k in ("Tc", "Pc", "omega", "Tb", "HvapTb"):
        r[k] = scalar(t, k)
    r["Hf"] = scalar(th, "dHf_298") if th else None
    vb = body(th, "vaporisation") if th else None
    r["datum"] = scalar(vb, "dH_298") if vb else None
    r["ours"] = MARK in raw and vb is not None
    r["law"] = r["window"] = None
    if vp:
        m = re.search(r"coefficients\s*\(([^)]*)\)", vp)
        w = re.search(r"Trange\s*\(([^)]*)\)", vp)
        r["window"] = tuple(map(float, w.group(1).split())) if w else None
        if word(vp, "model") == "Antoine" and m:
            r["law"] = tuple(map(float, m.group(1).split()))
    return r


def antoine(c, T):                     # Pa, dlnP/dT
    return 1e5 * 10 ** (c[0] - c[1] / (T + c[2])), math.log(10) * c[1] / (T + c[2]) ** 2


# ------------------------------------------------------------------ the databank
def read_chemsep(path):
    out = {}
    for c in ET.parse(path).getroot().iter("compound"):
        cas = c.find("CAS")
        if cas is None:
            continue
        d = {"name": c.find("CompoundID").get("value"),
             "smiles": (c.find("Smiles").get("value") if c.find("Smiles") is not None else "")}
        for tag, k in (("NormalMeltingPointTemperature", "Tm"), ("CriticalTemperature", "Tc"),
                       ("HeatOfFormation", "Hf")):
            e = c.find(tag)
            d[k] = float(e.get("value")) if e is not None else None
        for tag in ("HeatOfVaporization", "VaporPressure", "LiquidHeatCapacityCp"):
            e = c.find(tag)
            if e is None:
                continue
            q = {x.tag: float(x.get("value")) for x in e}
            d[tag] = q
        out[cas.get("value")] = d
    return out


def eq106(q, Tc, T):                   # J/mol
    x = T / Tc
    return q["A"] * 1e-3 * (1 - x) ** (q.get("B", 0) + q.get("C", 0) * x
                                       + q.get("D", 0) * x * x + q.get("E", 0) * x ** 3)


def eq101(q, T):                       # Pa, dlnP/dT
    A, B, C, D, E = (q.get(k, 0.0) for k in "ABCDE")
    return (math.exp(A + B / T + C * math.log(T) + D * T ** E),
            -B / T ** 2 + C / T + D * E * T ** (E - 1))


def tsonopoulos(T, Tc, Pc, w):         # B, T dB/dT (m3/mol); non-polar
    x = T / Tc
    f = (0.1445 - 0.330 / x - 0.1385 / x**2 - 0.0121 / x**3 - 0.000607 / x**8
         + w * (0.0637 + 0.331 / x**2 - 0.423 / x**3 - 0.008 / x**8))
    g = (0.330 / x + 2 * 0.1385 / x**2 + 3 * 0.0121 / x**3 + 8 * 0.000607 / x**8
         + w * (-2 * 0.331 / x**2 + 3 * 0.423 / x**3 + 8 * 0.008 / x**8))
    return R * Tc / Pc * f, R * Tc / Pc * g


# ------------------------------------------------------------------ the archive
def tag(e):
    return e.tag.rsplit("}", 1)[-1]


def find(e, name):
    return next((x for x in e.iter() if tag(x) == name), None)


def txt(e, name):
    x = find(e, name)
    return (x.text or "").strip() if x is not None else None


VP = "Vapor or sublimation pressure, kPa"
WANT = "Molar enthalpy of vaporization or sublimation, kJ/mol"


def read_thermoml(root, wanted):
    """{record: [(T, kJ/mol, expanded U or None, calorimetric?, method, DOI)]} and
    {record: {DOI: [(T, kPa)]}}, the liquid only."""
    idx = json.load(open(os.path.join(root, "identity.json")))["byInchiKey"]
    out, vps = {}, {}
    for p in sorted(glob.glob(os.path.join(root, "10.*", "**", "*.xml"), recursive=True)):
        s = open(p, encoding="utf-8", errors="replace").read()
        if WANT not in s and VP not in s:
            continue
        x = ET.fromstring(s.encode("utf-8"))
        doi = txt(x, "sDOI") or os.path.relpath(p, root)[:-4]
        org = {txt(c, "nOrgNum"): txt(c, "sStandardInChIKey") for c in x if tag(c) == "Compound"}
        for b in (b for b in x if tag(b) == "PureOrMixtureData"):
            cs = [c for c in b if tag(c) == "Component"]
            if len(cs) != 1:
                continue
            names = [n for n in idx.get(org.get(txt(cs[0], "nOrgNum")) or "", []) if n in wanted]
            if not names:
                continue
            pr, isvp = {}, set()
            for q in (q for q in b if tag(q) == "Property"):
                if txt(q, "ePropName") == WANT and (txt(q, "ePropPhase") or "").lower() in ("liquid", "metastable liquid"):
                    pr[txt(q, "nPropNumber")] = txt(q, "eMethodName") or txt(q, "sMethodName") or "?"
                if txt(q, "ePropName") == VP and (txt(q, "ePropPhase") or "").lower() in (
                        "liquid", "metastable liquid", "gas", "air at 1 atmosphere", ""):
                    ph = [(e.text or "").lower() for e in b.iter() if tag(e) == "ePhase"]
                    if any("liquid" in x for x in ph) and not any("cryst" in x for x in ph):
                        pr[txt(q, "nPropNumber")] = txt(q, "eMethodName") or txt(q, "sMethodName") or "?"
                        isvp.add(txt(q, "nPropNumber"))
            if not pr:
                continue
            tv = [txt(v, "nVarNumber") for v in b if tag(v) == "Variable" and find(v, "eTemperature") is not None]
            tc = [float(txt(v, "nConstraintValue")) for v in b if tag(v) == "Constraint" and find(v, "eTemperature") is not None]
            for nv in (n for n in b if tag(n) == "NumValues"):
                T = tc[0] if tc else None
                for v in (v for v in nv if tag(v) == "VariableValue"):
                    if txt(v, "nVarNumber") in tv:
                        T = float(txt(v, "nVarValue"))
                for v in (v for v in nv if tag(v) == "PropertyValue"):
                    m = pr.get(txt(v, "nPropNumber"))
                    if m is None or re.search(r"chromatogr|retention|\bGC\b|rate of evap|TGA|thermograv", m, re.I) or T is None or abs(T - T0) > P_SPAN:
                        continue
                    if txt(v, "nPropNumber") in isvp:
                        x0 = float(txt(v, "nPropValue"))
                        for n in names if x0 > 0 else ():
                            vps.setdefault(n, {}).setdefault(doi, []).append((T, x0))
                        continue
                    if abs(T - T0) > T_NEAR:
                        continue
                    u = txt(v, "nCombExpandUncertValue")
                    cal = bool(re.search(r"calor|calvet", m, re.I))
                    for n in names:
                        out.setdefault(n, []).append((T, float(txt(v, "nPropValue")),
                                                      float(u) if u else None, cal, m, doi))
    return out, vps


def measured_slopes(byDoi, shape, dZ):
    """[(dHvap(298.15 K) J/mol of the real vapour, DOI)], one per article."""
    out = []
    for doi, pts in sorted(byDoi.items()):
        Ts = sorted(t for t, _ in pts)
        if len(set(Ts)) < P_MIN or Ts[-1] - Ts[0] < 10.0 or Ts[0] > T0 + 5 or Ts[-1] < T0 - 5:
            continue
        x, y = [1 / t for t, _ in pts], [math.log(p) for _, p in pts]
        mx, my = statistics.fmean(x), statistics.fmean(y)
        b = sum((i - mx) * (j - my) for i, j in zip(x, y)) / sum((i - mx) ** 2 for i in x)
        rms = math.sqrt(statistics.fmean([(j - my - b * (i - mx)) ** 2 for i, j in zip(x, y)]))
        if rms > 0.03:           # the series does not lie on a line: no slope is read off it
            continue
        out.append((-R * b * dZ * shape(T0) / shape(1 / mx), doi))
    return out


# ------------------------------------------------------------------ the judgement
def associates(r, d):
    """Vapours that dimerise: acids by their SMILES, and the two inorganic ones."""
    if r["cas"] in ("7664-39-3", "10102-44-0", "10544-72-6"):
        return True
    if re.search(r"group COOH\b", live(r["raw"])):
        return True
    s = (d or {}).get("smiles") or ""
    return bool(re.search(r"C\(=O\)O(?![A-Za-z0-9])|C\(O\)=O|^OC\(=O\)|^O=C\(?O\)?(?![A-Za-z])|^OC=O|^O=CO$|\(O\)=O", s))


def judge(r, d, meas, vps):
    """(status, reason, row).  status: 'write', 'done', or the class of the refusal."""
    if r["datum"] is not None and not r["ours"]:
        return "done", "its own datum, sourced before this script", {}
    if r["Tc"] is not None and r["Tc"] <= T0 or d and d["Tc"] <= T0:
        return "noLiquid", f"Tc {min(r['Tc'] or 1e9, d['Tc'] if d else 1e9):g} K: no liquid at 298.15 K", {}
    if associates(r, d):
        return "associating", "its vapour associates: a real-vapour heat is not a liquid-to-monomer heat", {}
    if body(body(live(r["raw"]), "standardThermochemistry"), "pureLiquid") is not None:
        return "liquidRung", "the record stores its liquid's own formation datum", {}
    if r["Hf"] is None:
        return "noGasDatum", "no gas formation enthalpy to bridge from", {}
    if None in (r["Tc"], r["Pc"], r["omega"]):
        return "noVirial", "no Tc, Pc or omega for the second virial coefficient", {}

    #  the databank's heat, or why there is none
    q, why = (d or {}).get("HeatOfVaporization"), None
    if d is None:
        why = ("noSource", f"no row in the databank for CAS {r['cas']}")
    elif q is None:
        why = ("noSource", "the databank's row has no heat of vaporisation")
    elif q["Tmin"] - T0 > T_SHORT:
        why = (("outside", f"the databank's heat starts at {q['Tmin']:g} K") if not d["Tm"] or d["Tm"] <= T0 else
               ("solid", f"solid at 298.15 K (melts at {d['Tm']:g} K); the databank's heat starts at {q['Tmin']:g} K"))
    elif q["Tmax"] < T0:
        why = ("outside", f"the databank's heat stops at {q['Tmax']:g} K")
    if why and why[0] == "solid":
        return why + ({},)

    v = (d or {}).get("VaporPressure")
    pA = pV = None
    if r["law"] and r["window"] and r["window"][0] <= T0 <= r["window"][1]:
        pA = antoine(r["law"], T0)
    if v and v["eqno"] == 101 and v["Tmin"] - T_SHORT <= T0 <= v["Tmax"]:
        pV = eq101(v, T0)
    P = pA or pV
    if P is None:
        return (why or ("noPsat", "no vapour pressure covers 298.15 K")) + ({},)
    B, dB = tsonopoulos(T0, r["Tc"], r["Pc"] * 1e5, r["omega"])
    corr = P[0] * (dB - B)
    shape = (lambda T: eq106(q, d["Tc"], T)) if not why else (lambda T: (1 - T / r["Tc"]) ** 0.38)
    vl = 0.24 * R * r["Tc"] / (r["Pc"] * 1e5)            # a liquid volume, only for dZ
    dZ = 1 + P[0] * (B - vl) / (R * T0)
    row = {"corr": corr, "P0": P[0], "q": q, "d": d, "real": None, "ideal": None}
    if not why:
        row["real"] = shape(T0)
        row["ideal"] = row["real"] + corr
    for k, p in (("A", pA), ("V", pV)):
        if p:
            row[k] = R * T0 * T0 * p[1] * dZ + corr
    big = row["ideal"] or row.get("A") or row["V"]
    if P[0] > P0_MAX or corr > CORR_MAX * big:
        return "nearCritical", (f"Psat {P[0] / 1e5:.1f} bar at 298.15 K, correction to the ideal gas "
                                f"{100 * corr / big:.0f} % of the heat: too dense for the truncated virial equation"), {}
    ms = [(e * 1e3 * shape(T0) / shape(T) + corr, u, cal, m, doi) for T, e, u, cal, m, doi in meas]
    ps = measured_slopes(vps, shape, dZ)
    if ms:
        best = [m for m in ms if m[2]] or ms
        row["M"] = statistics.median(m[0] for m in best)
        us = [m[1] for m in best if m[1]]
        row["U"] = max(1e3 * min(us) if us else 0.0, (max(m[0] for m in best) - min(m[0] for m in best)) / 2)
        row["cal"], row["dois"] = bool(best[0][2]), sorted({m[4] for m in best})
    elif ps:
        v_ = [p[0] + corr for p in ps]
        row["Ps"] = [(v, p[1]) for v, p in zip(v_, ps)]
        row["P"], row["U"] = statistics.median(v_), (max(v_) - min(v_)) / 2
        row["dois"] = sorted({p[1] for p in ps})
    def near(a, b, u=0.0):
        return abs(a - b) <= max(BAND * b, min(u, 2 * BAND * b))

    km = next((k for k in "MP" if k in row), None)
    by = km or next((k for k in "AV" if k in row), None)
    row["by"] = by
    SAYS = {"M": "measured", "P": "measured vapour pressures give", "A": "the record's vapour pressure gives",
            "V": "the databank's vapour pressure gives"}
    if not why and near(row[by], row["ideal"], row.get("U", 0.0)):
        row["value"], row["source"] = row["ideal"], "bank"
    elif km and "A" in row and near(row["A"], row[km], row["U"]):
        row["value"], row["source"] = row["A"], "law"
    elif why:
        return why + ({},)
    else:
        return ("measuredDisagrees" if km else "slopeDisagrees"), (
            f"the databank {row['ideal'] / 1e3:.2f}, {SAYS[by]} {row[by] / 1e3:.2f} kJ/mol "
            f"({100 * (row[by] / row['ideal'] - 1):+.1f} %)" + (": read " + ", ".join(row["dois"]) if km else "")), row
    row["value"] = round(row["value"], -1)
    #  the check kept in the record: a SECOND route inside the band, never an
    #  archive number; else the databank's gas formation enthalpy (transcription only)
    cand = [("P", row.get("P"))]
    cand += [("A", row.get("A"))] if row["source"] == "bank" else [("H", row["ideal"])]
    cand += [("V", row.get("V")), ("W", watson(r))]
    k = next((c for c in cand if c[1] and near(c[1], row["value"])), None)
    if k:
        row["check"], row["checkBy"], row["tol"] = r["Hf"] - k[1], k[0], BAND * row["value"]
    elif d and d["Hf"] is not None:
        row["check"], row["checkBy"], row["tol"] = d["Hf"] * 1e-3 - row["value"], "T", 100.0
    else:
        what = (f"the record's vapour pressure gives {row['value'] / 1e3:.2f}, {SAYS[by]} {row[by] / 1e3:.2f} kJ/mol")
        if near(row[by], row["value"]):
            return "noCheck", (f"{what}: they agree, but the only check left is a number of the archive, which "
                               "enters no record before its article is read: " + ", ".join(row["dois"])), row
        return "measuredDisagrees", what + ": read " + ", ".join(row["dois"]), row
    if body(live(r["raw"]), "liquidHeatCapacity") is None:
        return "noLiquidCp", (f"{row['value'] / 1e3:.2f} kJ/mol is ready, but the record has no liquid heat "
                              "capacity and the engine derives no liquid to check it on"), row
    return "write", "", row


# ------------------------------------------------------------------ the block
def texts(r, row):
    """(the block of standardThermochemistry, its provenance entry)."""
    v, c, P0 = row["value"], row["corr"], row["P0"]
    kj = lambda x: f"{x / 1e3:.2f}"
    if row["source"] == "bank":
        q = row["q"]
        src = (f"{kj(row['real'])} to the real vapour (ChemSep v8.3,\n"
               f"    //  equation 106 at 298.15 K, {q['Tmin']:g}-{q['Tmax']:g} K)")
        meth = (f"ChemSep v8.3 heat of vaporisation, equation 106 at 298.15 K ({kj(row['real'])} kJ/mol, real "
                f"vapour), plus the second-virial correction to the ideal gas ({kj(c)} kJ/mol)")
        cite = "ChemSep pure-component databank v8.3, Artistic-2.0, by CAS"
        org = "literature"
    else:
        src = (f"{kj(v - c)} to the real vapour (Clausius-\n"
               "    //  Clapeyron on this record's vapour-pressure law, 298.15 K in its window)")
        meth = (f"Clausius-Clapeyron at 298.15 K on this record's own vapour-pressure law ({kj(v - c)} kJ/mol, real "
                f"vapour), plus the second-virial correction to the ideal gas ({kj(c)} kJ/mol)")
        cite = "this record's vaporPressure, and its provenance"
        org = "derived"
    if row["by"] in "MP":
        what = {"M": "calorimetry" if row.get("cal") else "measured heats of vaporisation",
                "P": "the slope of measured vapour pressures"}[row["by"]]
        held = [f"{what} near 298 K, located through the", "ThermoML archive, articles not opened:"]
        held += [("doi:" + x + ("," if i < len(row["dois"]) - 1 else "")) for i, x in enumerate(row["dois"])]
        if row["source"] == "law" and FITTED in r["raw"]:
            held += ["One body of evidence, not two: this record's law was itself fitted to",
                     "measured vapour pressures located there."]
    else:
        held = [{"A": f"the slope of this record's own vapour pressure, {kj(row['A'])}."if "A" in row else "",
                 "V": f"the slope of ChemSep's vapour pressure (eq. 101), {kj(row['V'])}." if "V" in row else ""}[row["by"]]]
    chk = {"P": "gas datum less the slope of the measured vapour pressures, regressed by the script",
           "A": "gas datum less the slope of this record's vapour pressure",
           "V": "gas datum less the slope of ChemSep's vapour pressure, eq. 101",
           "W": "gas datum less Watson from HvapTb (weak: one source)",
           "H": "gas datum less ChemSep's heat, eq. 106",
           "T": "ChemSep's gas datum less dH_298: a transcription check only"}[row["checkBy"]]
    b = ("\n    //  Liquid at 1 bar to the IDEAL gas at 1 bar, 298.15 K (a transition datum).\n"
         f"    //  {kj(v)} kJ/mol = {src}\n"
         f"    //  + {kj(c)} from it to the ideal gas, Psat (T dB/dT - B), Psat {P0:.4g} Pa, B from\n"
         "    //  Tsonopoulos (Poling et al., 5th ed., Eq. 4-5.4) on Tc, Pc and omega.\n"
         f"    //  Held to {100 * BAND:g} % by " + "\n    //  ".join(held) + "\n"
         f"    //  Computed by {MARK}.\n"
         "    vaporisation\n    {\n"
         f"        dH_298   {v:.0f};        // J/mol\n"
         "        checks                 // SI, absolute tolerances; read by the record gates\n        {\n"
         f"            //  {chk}\n"
         f"            liquidHf298 {{ value {row['check']:.0f}; tolerance {row['tol']:.0f}; }}       // J/mol\n"
         "        }\n    }\n")
    e = ("    vaporisation\n    {\n"
         f"        origin        {org};\n"
         f"        method        \"{meth}; {MARK}\";\n"
         f"        citation      \"{cite}\";\n"
         f"        uncertainty   \"{100 * BAND:g} % of the heat: the band within which a second route agrees\";\n"
         + ("        inputs        // J/mol to the ideal gas, the slope of each article's vapour pressures\n        (\n"
            + "".join(f'            {{ value {v:.0f}; unit J/mol; doi "{x}"; }}\n' for v, x in row["Ps"])
            + "        );\n" if row["source"] == "law" else "")
         +         "    }\n")
    return b, e


def strip(t):
    """The record without what this script wrote."""
    t = re.sub(r"\n    //  Liquid at 1 bar to the IDEAL gas at 1 bar, 298\.15 K \(a transition datum\)\.\n"
               r"(?:    //[^\n]*\n)+    vaporisation\n    \{\n.*?\n    \}\n", "", t, flags=re.S)
    t = re.sub(r"    vaporisation\n    \{\n        origin(?:(?!\n    \}).)*?" + re.escape(MARK) + r".*?\n    \}\n", "", t, flags=re.S)
    return re.sub(r"\n\nprovenance\n\{\n\}\n\Z", "\n", t)


def close_of(t, key):
    """Index of the start of the line that closes top-level `key { }`, comments and strings skipped."""
    blank = lambda m: re.sub(r"[^\n]", " ", m.group(0))
    s = re.sub(r'/\*.*?\*/|//[^\n]*|"(?:[^"\\]|\\.)*"', blank, t, flags=re.S)
    m = re.search(r"(?m)^" + key + r"\s*\{", s)
    if not m:
        return None
    i, d = m.end(), 1
    while d:
        d += {"{": 1, "}": -1}.get(s[i], 0)
        i += 1
    return t.rfind("\n", 0, i - 1) + 1


def rewritten(r, row):
    t = strip(r["raw"])
    b, e = texts(r, row)
    i = close_of(t, "standardThermochemistry")
    if t[i:].lstrip(" ")[:1] != "}":
        raise SystemExit(f"{r['name']}: standardThermochemistry does not close on its own line")
    t = t[:i] + b + t[i:]
    i = close_of(t, "provenance")
    return t[:i] + e + t[i:] if i is not None else t.rstrip("\n") + "\n\nprovenance\n{\n" + e + "}\n"


def watson(r):
    if None in (r["HvapTb"], r["Tb"], r["Tc"]) or r["Tc"] <= T0:
        return None
    return r["HvapTb"] * ((1 - T0 / r["Tc"]) / (1 - r["Tb"] / r["Tc"])) ** 0.38


def collect(a):
    recs = [read_record(p) for p in sorted(glob.glob(os.path.join(COMP, "*.dat")))]
    recs = [r for r in recs if r["vp"] and r["th"] and r["state"] == "idealGas"]
    bank = read_chemsep(a.chemsep)
    meas, vps = read_thermoml(a.thermoml, {r["name"] for r in recs})
    return [(r,) + judge(r, bank.get(r["cas"]), meas.get(r["name"], []), vps.get(r["name"], {})) for r in recs]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chemsep", default=os.path.join(ROOT, "thirdParty", "chemsep", "chemsep1.xml"))
    ap.add_argument("--thermoml", default=os.path.join(ROOT, "thirdParty", "thermoml"))
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    for p in (a.chemsep, os.path.join(a.thermoml, "identity.json")):
        if not os.path.exists(p):
            sys.exit(f"vaporisation_data: {p} is missing (a local mirror, never in git): name it with "
                     "--chemsep / --thermoml")
    res = collect(a)
    if a.write or a.check:
        off = 0
        for r, st, why, row in res:
            t = rewritten(r, row) if st == "write" else strip(r["raw"]) if r["ours"] else r["raw"]
            if t == r["raw"]:
                continue
            off += 1
            if a.write:
                open(r["path"], "w", encoding="utf-8").write(t)
            else:
                print(f"  {r['name']}: the record is not what the sources give today")
        print(f"vaporisation_data: {sum(x[1] == 'write' for x in res)} data derived, {off} record(s) "
              + ("rewritten" if a.write else "differ"))
        return 1 if a.check and off else 0
    f = lambda x: f"{x / 1e3:8.2f}" if x else "       -"
    print("record                          status       real     corr    ideal   Watson  measured    slopeP    slopeA    slopeV")
    for r, st, why, row in res:
        if row:
            print(f"{r['name']:30s} {st:12.12s}" + f(row["real"]) + f(row["corr"]) + " " + f(row["ideal"]) + " "
                  + f(watson(r)) + "  " + f(row.get("M")) + "  " + f(row.get("P")) + "  " + f(row.get("A")) + "  " + f(row.get("V"))
                  + (("  " + row["source"] + " by " + row["by"] + ", check " + row["checkBy"] if st == "write" else "") + ("  calorimetry" if row.get("cal") else "")))
    n = {}
    for r, st, why, row in res:
        n.setdefault(st, []).append((r["name"], why))
    print()
    for st, v in sorted(n.items()):
        print(f"{st}: {len(v)}")
        if st != "write":
            for name, why in v:
                print(f"    {name}: {why}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
