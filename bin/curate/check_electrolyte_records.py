#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""One structural guard for the six per-file electrolyte record populations.

What was wrong: seven near-identical migration-era gates each read a retired
monolith under data/standards/electrolyte/ as their first act and exited 0,
leaving every later arm unreachable (found 2026-08-22); rewritten that day as
seven clones of one 60-line shape -- ~630 lines for one job.  This file is
the seven collapsed into one, same coverage, six fewer files (Gall rule,
2026-08-23).

What it checks, per population: the retired monolith stays ABSENT (a
resurrected one is a second home that drifts), every record carries its
recordType, required fields and a source citation, and a collapsed scan
(count under the floor) refuses instead of describing nothing.  Plus the
minerals arm: the mineralSolubility KIND stays retired -- dissolution data
lives in the owning component's solidPhases{} block.
"""
import re, sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
std = repo / "data/standards"
fails = []

# label, retired monolith, dirs, select-token, required (regex, meaning), floor
POPS = [
 ("pitzer-pairs", "pairs.dat", ["parameters/Pitzer/pairs"], None,
  [("recordType electrolytePairParameters", "recordType"),
   (r"\bbeta0\b", "a beta0 value"), (r'source\s+"', "a source citation")], 40),
 ("pitzer-mixing", "mixing.dat",
  ["parameters/Pitzer/theta", "parameters/Pitzer/psi",
   "parameters/Pitzer/lambda", "parameters/Pitzer/zeta"], None,
  [("recordType electrolyteMixingParameter", "recordType"),
   (r'source\s+"', "a source citation")], 45),
 ("bromley-pairs", "none", ["parameters/Bromley/pairs"], None,
  [("recordType bromleyPairParameters", "recordType"),
   (r"\bB\s+[-+0-9.]", "a B value"), (r'source\s+"|Source:', "a source citation")], 20),
 ("meissner-pairs", "none", ["parameters/Meissner/pairs"], None,
  [("recordType meissnerPairParameters", "recordType"),
   (r"\bq25\s+[-+0-9.]", "a q25 value"), (r'source\s+"|Source:', "a source citation")], 100),
 ("bromley-ions", "none", ["parameters/Bromley/ions"], None,
  [("recordType bromleyIonParameters", "recordType"),
   (r'source\s+"|Source:', "a source citation")], 10),
 ("eNRTL", "enrtl.dat", ["parameters/eNRTL"], None,
  [("recordType electrolyteNRTLParameters", "recordType"),
   (r"\btau_m_ca\b", "tau_m_ca"), (r"\btau_ca_m\b", "tau_ca_m"),
   (r"\balpha\b", "alpha"), (r'source\s+"', "a source citation")], 2),
 ("speciation", "speciation.dat", ["chemistry"],
  "recordType aqueousSpeciation",
  [(r"\blogK25\b", "a logK25"), (r'source\s+"', "a source citation")], 45),
 ("gas-liquid", "gases.dat", ["chemistry"],
  "recordType gasLiquidEquilibrium",
  [("schemaVersion 1", "schemaVersion 1"),
   (r"\bgasSpecies\b", "a typed gasSpecies"),
   (r"\bdissolvedSpecies\b", "a typed dissolvedSpecies"),
   (r"\blogK25\b", "a logK25"), (r'source\s+"', "a source citation")], 6),
 ("ion-exchange", "exchange.dat", ["chemistry"],
  "recordType ionExchangeEquilibrium",
  [(r"\blogK25\b", "a logK25"), (r"\bmasters\b", "a masters block"),
   (r'source\s+"', "a source citation")], 4),
]

counts = {}
for label, mono, dirs, select, required, floor in POPS:
    m = std / "electrolyte" / mono
    if m.exists():
        fails.append(f"{label}: {m} EXISTS again -- the kind was consolidated"
                     " into per-file records; a monolith is a second home")
    n = 0
    for d in dirs:
        base = std / d
        if not base.is_dir():
            fails.append(f"{label}: record home data/standards/{d} is MISSING")
            continue
        for f in sorted(base.glob("*.dat")):
            txt = f.read_text(encoding="utf-8", errors="replace")
            if select and select not in txt:
                continue
            n += 1
            for pat, meaning in required:
                if not re.search(pat, txt):
                    fails.append(f"{f.relative_to(repo)}: missing {meaning}")
    if n < floor:
        fails.append(f"{label}: only {n} record(s) scanned (floor {floor})"
                     " -- collapsed scan")
    counts[label] = n

# --- extended UNIQUAC arm (X2, authorised 2026-12-23) ---------------------
# A set directory parameters/ExtendedUNIQUAC/<set>/ holds three records read
# together.  Per record: its recordType, its set's convention and a citation
# (set.dat a `source`, species/interactions a `table` with its page); species
# rows carry r and q; EVERY interaction row carries u0 and ut (the temperature
# term) and names only species the species record has.  Two in-memory
# sabotages (a row without ut, a row naming a species outside the set) must
# each be refused by name.
EUQ_KINDS = {"set.dat": "extendedUNIQUACSet", "species.dat": "extendedUNIQUACSpecies",
             "interactions.dat": "extendedUNIQUACInteractions"}
NUMRE = r"[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"


def euq_problems(texts, where):
    out = []
    for n, rt in EUQ_KINDS.items():
        t = texts.get(n)
        if t is None:
            out.append(f"{where}/{n}: MISSING")
            continue
        if not re.search(r"recordType\s+" + rt + r"\s*;", t):
            out.append(f"{where}/{n}: missing recordType {rt}")
        if not re.search(r"(?m)^\s*convention\s+\S+\s*;", t):
            out.append(f"{where}/{n}: missing convention")
        cite = (r'source\s+"' if n == "set.dat" else r'(?m)^\s*table\s+"[^"]*p\.\s*\d+')
        if not re.search(cite, t):
            out.append(f"{where}/{n}: missing a source citation")
    if "species.dat" not in texts or "interactions.dat" not in texts:
        return out
    names = set()
    for row in re.findall(r"\{([^{}]*\bname\s+[^{}]*)\}", texts["species.dat"]):
        nm = re.search(r"\bname\s+(\S+?)\s*;", row).group(1)
        names.add(nm)
        if not (re.search(r"\br\s+" + NUMRE + r"\s*;", row) and re.search(r"\bq\s+" + NUMRE + r"\s*;", row)):
            out.append(f"{where}/species.dat: {nm} missing r or q")
    for row in re.findall(r"\{([^{}]*\bi\s+[^{}]*)\}", texts["interactions.dat"]):
        i = re.search(r"\bi\s+(\S+?)\s*;", row)
        j = re.search(r"\bj\s+(\S+?)\s*;", row)
        if not i or not j:
            continue
        pr = f"{i.group(1)}-{j.group(1)}"
        if not re.search(r"\bu0\s+" + NUMRE + r"\s*;", row):
            out.append(f"{where}/interactions.dat: {pr} missing u0")
        if not re.search(r"\but\s+" + NUMRE + r"\s*;", row):
            out.append(f"{where}/interactions.dat: {pr} missing ut (the temperature term)")
        for x in (i.group(1), j.group(1)):
            if x not in names:
                out.append(f"{where}/interactions.dat: {pr} names {x}, not a species of the set")
    return out


euq_root = std / "parameters/ExtendedUNIQUAC"
euq_sets = [d for d in sorted(euq_root.iterdir()) if d.is_dir()] if euq_root.is_dir() else []
if not euq_sets:
    fails.append("extendedUNIQUAC: no set directory under data/standards/parameters/ExtendedUNIQUAC"
                 " -- collapsed scan")
for d in euq_sets:
    tx = {n: (d / n).read_text(encoding="utf-8", errors="replace")
          for n in EUQ_KINDS if (d / n).exists()}
    fails.extend(euq_problems(tx, f"parameters/ExtendedUNIQUAC/{d.name}"))
counts["extendedUNIQUAC-set"] = len(euq_sets)
if euq_sets:
    d0 = euq_sets[0]
    base = {n: (d0 / n).read_text(encoding="utf-8", errors="replace") for n in EUQ_KINDS}
    for label, old, new, want in (
            ("a row without ut", r"(\{ i Na;\s+j H2O;\s+u0\s+\S+;)\s+ut\s+\S+;", r"\1",
             "missing ut"),
            # the foreign label is one no set can carry (not a chemical name),
            # so the negative holds whichever sets exist.
            ("a row naming a species outside the set", r"pairs\s*\(", "pairs\n(\n    { i __noSuchSpecies__; j H2O; u0 100; ut 1; }",
             "not a species of the set")):
        t = dict(base)
        t["interactions.dat"] = re.sub(old, new, t["interactions.dat"], count=1)
        if t["interactions.dat"] == base["interactions.dat"] \
                or not any(want in e for e in euq_problems(t, "sabotage")):
            fails.append(f"(EUQ-self) sabotage '{label}' was not refused -- the gate cannot fail")

# minerals: the retired kind stays retired
if (std / "electrolyte/minerals.dat").exists():
    fails.append("electrolyte/minerals.dat EXISTS again -- mineral"
                 " dissolution data lives in the component's solidPhases{}")
chem = std / "chemistry"
if chem.is_dir():
    for f in sorted(chem.glob("*.dat")):
        if "recordType mineralSolubility" in f.read_text(encoding="utf-8",
                                                         errors="replace"):
            fails.append(f"{f.relative_to(repo)}: resurrects the RETIRED"
                         " mineralSolubility kind (no reader exists)")

# --- tCorrelationForm arm (EL-03, 2026-11-12 electrolyte review) -----------
# The Pitzer pair bridge (SaltFromCatalogue.H bridgePitzerPair) used to copy
# only the keys inside `parameters {}`, so the record's TOP-LEVEL
# `tCorrelationForm` never reached the resolver: every run told the curator to
# "declare it in the record" about the records that do, and the refusal of a
# declared form whose fields say otherwise could never fire on a standards
# record.  Two engine arms, both through the real binary:
#   (t1) every standards pair record that DECLARES a form is read as declared
#        -- the run prints no "tCorrelationForm not declared" for that pair;
#   (t2) a case-local copy of a record declaring a form its fields do not
#        support REFUSES, naming the form (two fixtures, two forms).
# A check that cannot run must not pass: no binary is a FAIL, not a skip.
import os, shutil, subprocess, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import case_records

TCF = re.compile(r"^tCorrelationForm\s+(\w+)\s*;", re.M)
props_bin = repo / "choupoProps"
declaring = []
for f in sorted((std / "parameters/Pitzer/pairs").glob("*.dat")):
    m = TCF.search(f.read_text(encoding="utf-8", errors="replace"))
    if m:
        declaring.append((f, m.group(1)))
t_counts = {"t1": 0, "t2": 0}


def _probe(work: Path, cation: str, anion: str, local_record: str = None):
    (work / "system").mkdir(parents=True)
    (work / "constant").mkdir(parents=True)
    (work / "system/controlDict").write_text(
        'application choupoProps;\ndescription "tCorrelationForm probe";\n'
        "verbosity 1;\n")
    (work / "system/propsDict").write_text(
        "operations\n(\n{ name k; type pitzerActivity; cation %s; anion %s;"
        " molality { from 1; to 1; n 2; } output { file k.csv; } }\n);\n"
        % (cation, anion))
    (work / "constant/thermoPhysPropDict").write_text(
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\n"
        "components ( water );\nequilibrium { formulation gammaPhi; liquid {"
        " activityModel ideal; standardState pureLiquid; } vapour {"
        " fugacityModel idealGas; } }\n")
    if local_record is not None:
        d = work / "constant/parameters/Pitzer/pairs"
        d.mkdir(parents=True)
        #  a case-local record with the catalogue's name declares what it is (undeclared: refused)
        (d / f"{cation}-{anion}.dat").write_text(
            case_records.as_variation(f"{cation}-{anion}", local_record))
    env = dict(os.environ, CHOUPO_HOME=str(repo))
    r = subprocess.run([str(props_bin), "."], cwd=work, env=env,
                       capture_output=True, text=True, timeout=120)
    return r.returncode, r.stdout + r.stderr


if not props_bin.exists():
    fails.append("tCorrelationForm arm: choupoProps is not built -- the arm"
                 " cannot run, and a check that cannot run must not pass")
elif len(declaring) < 3:
    fails.append(f"tCorrelationForm arm: only {len(declaring)} standards"
                 " record(s) declare a form (floor 3) -- collapsed scan")
else:
    tmp = Path(tempfile.mkdtemp(prefix="tcf_"))
    try:
        for f, form in declaring:
            cation, anion = f.stem.split("-", 1)
            rc, out = _probe(tmp / f"t1_{f.stem}", cation, anion)
            if rc != 0:
                fails.append(f"(t1) {f.stem}: the probe run failed (exit {rc})"
                             f" -- {out.strip().splitlines()[-1:]}")
            elif f"pitzer pair {f.stem}: tCorrelationForm not declared" in out:
                fails.append(f"(t1) {f.stem}: the record declares"
                             f" `tCorrelationForm {form};` and the engine says"
                             " it is not declared -- the bridge drops the"
                             " top-level key again")
            else:
                t_counts["t1"] += 1
        # (t2) a declared form contradicted by the record's own fields.
        by_stem = {f.stem: (f, form) for f, form in declaring}
        fixtures = [
            ("Na-Cl", "constant298",
             "tCorrelationForm constant298 declared but T-extension"),
            ("K-Cl", "silvesterPitzer1977",
             "tCorrelationForm silvesterPitzer1977 declared but the record"
             " carries no sp_q1"),
        ]
        for stem, lie, expect in fixtures:
            if stem not in by_stem:
                fails.append(f"(t2) fixture source {stem}.dat no longer"
                             " declares a form -- the fixture cannot be built")
                continue
            f, form = by_stem[stem]
            txt = TCF.sub(f"tCorrelationForm {lie};",
                          f.read_text(encoding="utf-8"), count=1)
            cation, anion = stem.split("-", 1)
            rc, out = _probe(tmp / f"t2_{stem}", cation, anion, txt)
            if rc == 0 or expect not in out:
                fails.append(f"(t2) {stem} declared `{lie}` against fields"
                             f" for `{form}`: expected a refusal naming"
                             f" '{expect}', got exit {rc}")
            else:
                t_counts["t2"] += 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

# --- temperatureSeries arm (C696 S2a-1C, design sec. 2.3 and 3.1) -----------
# A record in the `temperatureSeries` form carries the 25 C value and a list of
# (basis word, coefficient) terms:  X(T) = X(298.15) + sum c [phi(T)-phi(298.15)].
# The digits a curator types are the PAGE's: `provenance { printed { form F;
# coefficients (...); } }` holds the printed coefficients verbatim and this arm
# evaluates the printed formula (held ONCE, below) against the record:
#   (S-a) the record's 25 C value equals the printed form at 298.15 K (catches a
#         constant taken for the 25 C value when a term does not vanish at TR:
#         Holmes & Mesmer 1983 p6 ln(T-260));
#   (S-b) value + series delta equals the printed form at both span ends and at
#         three interior temperatures (a sign, a basis word, a missing scale).
# Plus the form's structural rules; the engine never reads `printed`.  The
# self-test (tag S-self) breaks fixtures in memory and demands each failure BY NAME.
import math

SERIES_TR = 298.15
_TOK = re.compile(r'"[^"]*"|[{}();]|[^\s{}();"]+')


def _parse_dict(toks, i, closer):
    out = {}
    while i < len(toks) and toks[i] != closer:
        if toks[i] == ";":
            i += 1
            continue
        key = toks[i]
        i += 1
        if i < len(toks) and toks[i] == "{":
            out[key], i = _parse_dict(toks, i + 1, "}")
            i += 1
        elif i < len(toks) and toks[i] == "(":
            out[key], i = _parse_list(toks, i + 1)
        else:
            vals = []
            while i < len(toks) and toks[i] != ";":
                vals.append(toks[i].strip('"'))
                i += 1
            out[key] = vals
    return out, i


def _parse_list(toks, i):
    out = []
    while i < len(toks) and toks[i] != ")":
        if toks[i] == "{":
            d, i = _parse_dict(toks, i + 1, "}")
            out.append(d)
            i += 1
        elif toks[i] == "(":
            d, i = _parse_list(toks, i + 1)
            out.append(d)
        else:
            out.append(toks[i].strip('"'))
            i += 1
    return out, i + 1


def parse_record(txt):
    txt = re.sub(r"/\*.*?\*/", " ", txt, flags=re.S)
    txt = re.sub(r"//[^\n]*", " ", txt)
    d, _ = _parse_dict(_TOK.findall(txt), 0, None)
    return d


def _num(v):
    try:
        return float(v[0] if isinstance(v, list) else v)
    except (TypeError, ValueError, IndexError):
        return None


# the closed basis vocabulary: word -> (phi, takes T0)
BASIS = {
    "T": (lambda T, T0: T, False),
    "T2": (lambda T, T0: T * T, False),
    "T3": (lambda T, T0: T ** 3, False),
    "invT": (lambda T, T0: 1.0 / T, False),
    "lnT": (lambda T, T0: math.log(T), False),
    "invTminusT0": (lambda T, T0: 1.0 / (T - T0), True),
    "invT0minusT": (lambda T, T0: 1.0 / (T0 - T), True),
    "lnTminusT0": (lambda T, T0: math.log(T - T0), True),
    "invT2": (lambda T, T0: 1.0 / (T * T), False),   # low-T L1a: eq-32 sixth term
}


def _sp(c, T):  # Silvester-Pitzer eqs 30-32 (and the Cheng-like shape), TR = 298.15
    c = list(c) + [0.0] * (5 - len(c))
    R = SERIES_TR
    return (c[0] + c[1] * (1 / T - 1 / R) + c[2] * math.log(T / R)
            + c[3] * (T - R) + c[4] * (T * T - R * R))


def _hm83(c, T):
    return _sp(c[:5], T) + c[5] * math.log(T - 260.0)


def _hm86(c, T):
    R = SERIES_TR
    p = c
    return (p[0] + p[1] * (R - R * R / T) + p[2] * (T * T + 2 * R ** 3 / T - 3 * R * R)
            + p[3] * (T + R * R / T - 2 * R) + p[4] * (math.log(T / R) + R / T - 1)
            + p[5] * (1 / (T - 263) + (263 * T - R * R) / (T * (R - 263) ** 2))
            + p[6] * (1 / (680 - T) + (R * R - 680 * T) / (T * (680 - R) ** 2)))


def _lassin(a, T):  # a1..a8 of eq. 7
    return (a[0] + a[1] * T + a[2] * T * T + a[3] * T ** 3 + a[4] / T
            + a[5] * math.log(T) + a[6] / (T - 263) + a[7] / (680 - T))


def _lassin_t8(c, T):  # Table 8 columns a1 a2 a3 a5 a6 a7 a8; a2 x 1e3, a3 x 1e6; a4 = 0
    return _lassin([c[0], c[1] / 1e3, c[2] / 1e6, 0.0, c[3], c[4], c[5], c[6]], T)


def _cheng(k, T):
    R = SERIES_TR
    return k[0] + k[1] * (T - R) + k[2] * (1 / T - 1 / R) + k[3] * math.log(T / R)


def _spencer1(a, T):
    return (a[0] + a[1] * T + a[2] / T + a[3] * math.log(T) + a[4] / (T - 263)
            + a[5] * T * T + a[6] / (680 - T) + a[7] / (T - 227))


def _spencer2(a, T):  # a1..a9: a1 + a2 T + a6 T^2 + a9 T^3 + a3/T + a4 ln T
    return a[0] + a[1] * T + a[5] * T * T + a[8] * T ** 3 + a[2] / T + a[3] * math.log(T)


# printed form -> (function, number of printed coefficients); the closed list
PRINTED = {
    "silvesterPitzer1977eq30": (_sp, 5), "silvesterPitzer1977eq31": (_sp, 5),
    "silvesterPitzer1977eq32": (_sp, 5), "holmesMesmer1983eq25": (_hm83, 6),
    "holmesMesmer1986eq8": (_hm86, 7), "lassin2015eq7": (_lassin, 8),
    "lassin2015table8": (_lassin_t8, 7), "cheng2013table3": (_cheng, 4),
    "spencer1990eq1": (_spencer1, 8), "spencer1990eq2": (_spencer2, 9),
}
SERIES_POLE_GUARD = 5.0  # K
SERIES_TOL = 1e-12


def _series_terms(lst, label, probs):
    """validate one term list; returns [(word, T0, c)] (invalid terms dropped)."""
    terms, seen = [], set()
    for t in lst if isinstance(lst, list) else []:
        w = (t.get("basis") or [None])[0] if isinstance(t, dict) else None
        c = _num(t.get("coefficient")) if isinstance(t, dict) else None
        T0 = _num(t.get("T0")) if isinstance(t, dict) and "T0" in t else None
        if w not in BASIS:
            probs.append(("S-basis", f"{label}: unknown basis word '{w}' (the"
                          f" vocabulary: {' '.join(BASIS)})"))
            continue
        if c is None:
            probs.append(("S-basis", f"{label}: term '{w}' has no numeric coefficient"))
            continue
        if w in seen:
            probs.append(("S-dupe", f"{label}: basis '{w}' appears twice -- sum"
                          " the terms at curation (one term per basis word)"))
            continue
        seen.add(w)
        if BASIS[w][1] and T0 is None:
            probs.append(("S-T0", f"{label}: basis '{w}' needs its pole `T0`"))
            continue
        if not BASIS[w][1] and T0 is not None:
            probs.append(("S-T0", f"{label}: basis '{w}' takes no `T0`"))
            continue
        terms.append((w, T0, c))
    return terms


def series_problems(txt):
    """[(tag, message)] for one record text; [] when it is sound or is not a series record."""
    probs = []
    try:
        rec = parse_record(txt)
    except Exception as e:  # a parser that cannot read the record must not pass it
        return [("S-parse", f"record unreadable: {e}")]
    declared = (rec.get("tCorrelationForm") or [None])[0] == "temperatureSeries"
    block = rec.get("temperatureSeries")
    if not declared and block is None:
        return []
    is_mixing = "kind" in rec and "pair" not in rec
    if not is_mixing and not declared:
        probs.append(("S-decl", "a temperatureSeries block without"
                      " `tCorrelationForm temperatureSeries;` (dead data)"))
    if not is_mixing and declared and not isinstance(block, dict):
        probs.append(("S-decl", "`tCorrelationForm temperatureSeries;` declared"
                      " without a temperatureSeries { } block"))
    if is_mixing:
        # mixing-record rules (C696 S2a-2D): the terms are a LIST under the key, and
        # the span has one home -- the top-level `validity { Tmin; Tmax; }` may not
        # contradict provenance.validity.temperature.
        if not isinstance(block, list):
            probs.append(("S-list", "a mixing record lists its terms under"
                          " `temperatureSeries ( { basis ..; coefficient ..; } ... );`"))
        _tv = rec.get("validity") if isinstance(rec.get("validity"), dict) else {}
        _pv = (rec.get("provenance") or {}).get("validity") if isinstance(
            rec.get("provenance"), dict) else None
        _pt = _pv.get("temperature") if isinstance(_pv, dict) else None
        if "Tmin" in _tv and isinstance(_pt, dict) and "min" in _pt:
            a = (_num(_tv.get("Tmin")), _num(_tv.get("Tmax")))
            b = (_num(_pt.get("min")), _num(_pt.get("max")))
            if a != b:
                probs.append(("S-span2", f"the two declared spans differ (validity"
                              f" {a[0]:g}-{a[1]:g} K, provenance.validity.temperature"
                              f" {b[0]:g}-{b[1]:g} K) -- declare it once"))
    prov = rec.get("provenance") if isinstance(rec.get("provenance"), dict) else {}
    # quantities: name -> (25 C value, term list)
    quantities = {}
    if is_mixing:
        quantities["value"] = (_num(rec.get("value")), block)
    elif isinstance(block, dict):
        par = rec.get("parameters") if isinstance(rec.get("parameters"), dict) else {}
        for q, lst in block.items():
            if q not in ("beta0", "beta1", "beta2", "Cphi"):
                probs.append(("S-basis", f"temperatureSeries quantity '{q}' is not"
                              " one of beta0 beta1 beta2 Cphi"))
                continue
            quantities[q] = (_num(par.get(q)), lst)
        for k in par:
            if re.fullmatch(r"dbeta[012]_dT|dCphi_dT", k) or k.startswith("sp_q"):
                probs.append(("S-dead", f"parameters carries `{k}` beside a"
                              " temperatureSeries (dead data under the new form)"))
    # span
    val = prov.get("validity") if isinstance(prov.get("validity"), dict) else {}
    tr = val.get("temperature") if isinstance(val.get("temperature"), dict) else {}
    lo, hi = _num(tr.get("min")), _num(tr.get("max"))
    if lo is None or hi is None or not lo < hi:
        probs.append(("S-span", "provenance.validity.temperature { min; max; } is"
                      " REQUIRED with a temperatureSeries and must have min < max"))
        lo = hi = None
    elif any(len(tr[k]) > 1 and tr[k][1] != "K" for k in ("min", "max")):
        probs.append(("S-span", "the span is in K"))
    printed = prov.get("printed") if isinstance(prov.get("printed"), dict) else None
    is_fit = (prov.get("origin") or rec.get("origin") or [""])[0] in ("fit", "fitted")
    for q, (v25, lst) in quantities.items():
        label = f"{q}"
        terms = _series_terms(lst, label, probs)
        if v25 is None:
            probs.append(("S-a", f"{label}: no 25 C value beside the series"))
        for w, T0, _ in terms:
            if T0 is not None and lo is not None and (
                    lo - SERIES_POLE_GUARD <= T0 <= hi + SERIES_POLE_GUARD):
                probs.append(("S-pole", f"{label}: pole of '{w}' at {T0:g} K is"
                              f" inside or within {SERIES_POLE_GUARD:g} K of the"
                              f" span {lo:g}-{hi:g} K"))
        # the printed form
        if is_fit:
            continue
        pq = (printed if is_mixing else (printed or {}).get(q))
        if pq is not None and is_mixing and "form" not in pq:
            pq = None
        if pq is None:
            probs.append(("S-printed", f"{label}: no provenance.printed block (the"
                          " page's coefficients are required unless `origin fitted;`)"))
            continue
        form = (pq.get("form") or [None])[0]
        if form not in PRINTED:
            probs.append(("S-form", f"{label}: printed form '{form}' is not in the"
                          f" closed list ({' '.join(PRINTED)})"))
            continue
        fn, n = PRINTED[form]
        coeffs = [_num(x) for x in pq.get("coefficients", [])]
        if len(coeffs) != n or None in coeffs:
            probs.append(("S-printed", f"{label}: form {form} takes {n} printed"
                          f" coefficients, got {len(coeffs)}"))
            continue
        if v25 is None or lo is None or len(terms) != len(
                lst if isinstance(lst, list) else []):
            continue  # already reported
        f0 = fn(coeffs, SERIES_TR)
        # `use deviation;` (hybrid record: 25 C values from one source, the
        # temperature DEVIATION from another): rule (a) is skipped, rule (b)
        # compares deviations, series(T)-series(298.15) = printed(T)-printed(298.15)
        dev = (pq.get("use") or [""])[0] == "deviation"
        off = (v25 - f0) if dev else 0.0
        if not dev and abs(v25 - f0) > SERIES_TOL * max(1.0, abs(f0)):
            probs.append(("S-a", f"{label}: the 25 C value {v25!r} is not the printed"
                          f" form at 298.15 K ({f0!r}); off by {v25 - f0:+.6g} -- the"
                          " 25 C value is f(298.15), never 'the constant term'"))
        worst = (0.0, None)
        for T in [SERIES_TR, lo, hi] + [lo + k * (hi - lo) / 4 for k in (1, 2, 3)]:
            try:
                delta = sum(c * (BASIS[w][0](T, T0) - BASIS[w][0](SERIES_TR, T0))
                            for w, T0, c in terms)
                err = (abs(v25 + delta - fn(coeffs, T) - off)
                       / max(1.0, abs(fn(coeffs, T) + off)))
            except (ValueError, ZeroDivisionError) as e:
                probs.append(("S-b", f"{label}: evaluation failed at {T:g} K ({e})"))
                break
            if err > worst[0]:
                worst = (err, T)
        if worst[0] > SERIES_TOL:
            probs.append(("S-b", f"{label}: series differs from printed form {form}"
                          f" by {worst[0]:.3g} (relative) at {worst[1]:g} K -- a sign,"
                          " a basis word, a pole or a scale factor is wrong"))
    return probs


def _series_selftest(fx):
    """Break fixtures in memory; each sabotage must fail BY NAME.  Returns problems."""
    out = []
    src = {n: (fx / n).read_text(encoding="utf-8") for n in
           ("Na-Cl.dat", "K-Cl_hm83.dat", "theta_Li-Na.dat", "Na-Cl_hybrid.dat")}
    for n, t in src.items():
        for tag, m in series_problems(t):
            out.append(f"(S-self) fixture {n} must pass: {tag} {m}")

    def sab(label, name, old, new, want, count=1):
        global series_nsab
        series_nsab += 1
        t = src[name]
        if old not in t:
            out.append(f"(S-self) sabotage '{label}': pattern absent in {name}")
            return
        got = [tag for tag, _ in series_problems(t.replace(old, new, count))]
        if want not in got:
            out.append(f"(S-self) sabotage '{label}' was not caught as {want}"
                       f" (got {got or 'PASS'}) -- the gate cannot fail")
    sab("HM83 KCl beta1 with p1 as the 25 C value", "K-Cl_hm83.dat",
        "beta1 0.2187517106133319;", "beta1 0.0476;", "S-a")
    sab("Lassin Table 8 theta(Li,Na) a2, a3 unscaled", "theta_Li-Na.dat",
        "basis T; coefficient 9.185919e-3;", "basis T; coefficient 9.185919;", "S-b")
    sab("flipped sign", "Na-Cl.dat", "coefficient -777.03;", "coefficient 777.03;", "S-b")
    sab("T2 swapped for invT", "Na-Cl.dat", "{ basis T2; coefficient 1.0715e-06; }",
        "{ basis invT; coefficient 1.0715e-06; }", "S-b")
    sab("hybrid Na-Cl without `use deviation`", "Na-Cl_hybrid.dat",
        "use deviation;", "", "S-a", count=3)
    sab("hybrid Na-Cl with a flipped deviation sign", "Na-Cl_hybrid.dat",
        "coefficient -777.03;", "coefficient 777.03;", "S-b")
    sab("mixing span declared twice and different", "theta_Li-Na.dat",
        "provenance\n{", "validity { Tmin 280 K; Tmax 400 K; }\nprovenance\n{", "S-span2")
    sab("mixing terms as a dict, not a list", "theta_Li-Na.dat",
        "temperatureSeries ( { basis T;", "temperatureSeries { { basis T;", "S-list")
    sab("pole 4 K from the span", "K-Cl_hm83.dat", "min 273.15 K;", "min 264 K;", "S-pole")
    sab("missing span", "Na-Cl.dat",
        "validity { temperature { min 273.15 K; max 573.15 K; } }", "", "S-span")
    sab("no printed block", "theta_Li-Na.dat", "printed {", "notprinted {", "S-printed")
    sab("duplicate basis", "Na-Cl.dat", "{ basis lnT; coefficient 0.09421; }",
        "{ basis lnT; coefficient 0.09421; } { basis lnT; coefficient 0.0; }", "S-dupe")
    sab("T0 missing on a pole word", "K-Cl_hm83.dat", "basis lnTminusT0; T0 260;",
        "basis lnTminusT0;", "S-T0")
    sab("dead slope beside a series", "Na-Cl.dat", "beta2 0.0;",
        "beta2 0.0; dbeta0_dT 7.58e-04;", "S-dead")
    return out


series_nsab = 0
series_fx = repo / "bin/curate/fixtures/electrolyteSeries"
series_n = 0
_dirs = [std / "parameters/Pitzer" / d for d in
         ("pairs", "theta", "psi", "lambda", "zeta")]
for f in [g for d in _dirs if d.is_dir() for g in sorted(d.glob("*.dat"))]:
    try:
        probs = series_problems(f.read_text(encoding="utf-8", errors="replace"))
    except Exception as e:
        probs = [("S-parse", str(e))]
    if probs or re.search(r"temperatureSeries", f.read_text(errors="replace")):
        series_n += 1
    for tag, m in probs:
        fails.append(f"({tag}) {f.relative_to(repo)}: {m}")
if not series_fx.is_dir():
    fails.append("(S-self) bin/curate/fixtures/electrolyteSeries is MISSING --"
                 " the series arm's self-test cannot run")
else:
    fails.extend(_series_selftest(series_fx))
print(f"series-form arm: {series_n} standards record(s) in the temperatureSeries"
      " form checked against their printed form; fixtures pass and"
      f" {series_nsab} sabotages are refused by name.")

if fails:
    print("electrolyte-records GATE FAILED:")
    for x in fails[:40]:
        print("  -", x)
    sys.exit(1)
print("electrolyte-records: OK -- monoliths absent, "
      + ", ".join(f"{v} {k}" for k, v in counts.items())
      + " record(s) structurally sound; the mineralSolubility kind stays"
      f" retired; {t_counts['t1']} declared tCorrelationForm(s) read as"
      f" declared and {t_counts['t2']} contradicted form(s) refused through"
      " choupoProps (a form's AGREEMENT with the physics is not checked).")
