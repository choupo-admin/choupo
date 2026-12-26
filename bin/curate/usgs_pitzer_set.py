#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""usgs_pitzer_set.py -- the Pitzer set UsgsPitzer2025 from the USGS's own file.

WHAT.  The PITZER and PHASES blocks of pitzer.dat, the Pitzer database the
U.S. Geological Survey distributes with PHREEQC 3.8.6 (release of 2025-01-07,
tarball phreeqc-3.8.6-17100.tar.gz from water.usgs.gov), restricted to the ions
H Li Na K Mg Ca Sr Ba / Cl Br SO4 OH HSO4, written as ONE closed Pitzer set:

    data/standards/parameters/Pitzer/UsgsPitzer2025/
        set.dat                      A_phi(T), the network, the window, the notice
        pairs/<cation>-<anion>.dat   beta0 beta1 beta2 Cphi alpha1 alpha2 + T series
        theta/<i>-<j>.dat            theta and its T series
        psi/<i>-<j>-<k>.dat          psi and its T series
        solids.dat                   the solids of that system, log10 K(T) as printed

THE MAPPING (proved by bin/curate/check_usgs_pitzer_set.py).  The file's
parameter function (src/pitzer.cpp, calc_pitz_param) is
    P(T) = A0 + A1 (1/T - 1/Tr) + A2 ln(T/Tr) + A3 (T - Tr) + A4 (T^2 - Tr^2)
           + A5 (1/T^2 - 1/Tr^2),  Tr = 298.15 K,
the engine's deviation series term by term (value A0; invT A1, lnT A2, T A3,
T2 A4, invT2 A5): the numbers are copied as their text, no arithmetic.  -C0 is
C^phi.  alpha1 = 1.4 for a 2-2 pair and 2 otherwise, alpha2 = 12 (the
program's rule, pitzer.cpp lines 223-268; the file has no -ALPHAS block).
A solid's -analytical_expression is log10 K = A1 + A2 T + A3/T + A4 log10 T
+ A5/T^2 + A6 T^2, the engine's analytic form exactly; a solid with only
log_k and delta_h is the van't Hoff line the program uses (A1 = log_k +
dH/(R ln10 Tr), A3 = -dH/(R ln10)); a solid with log_k alone is constant.  A
solid written on OH- is moved to the engine's master H with the file's own
water constant (H2O = OH- + H+, -analytic of SOLUTION_SPECIES): exact,
because both are the same six-term form.

A_phi.  The program does not tabulate A_phi: it computes it from the
dielectric constant of Bradley & Pitzer (1979) and its own water density
(utilities.cpp, calc_dielectrics and calc_rho_0) at the solution's pressure,
1 atm up to 100 C and the vapour pressure above.  That function is evaluated
here, exactly as the C++ writes it, and FITTED on the engine's deviation
series over 273.15-473.15 K; the largest residual is printed in set.dat.

The source's card (licence, hashes, what is redistributed):
thirdParty/usgs-phreeqc/README.md; its User Rights Notice: thirdParty/usgs-phreeqc/NOTICE.

Usage:
    bin/curate/usgs_pitzer_set.py --fetch DIR    download + verify the tarball into DIR
    bin/curate/usgs_pitzer_set.py --pitzer FILE --write   write the set
    bin/curate/usgs_pitzer_set.py --pitzer FILE --check   compare with the committed set
"""
import argparse, hashlib, io, math, os, pathlib, re, sys, tarfile, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
SET_NAME = "UsgsPitzer2025"
CONV = "usgsPitzer2025"
OUT = ROOT / "data/standards/parameters/Pitzer" / SET_NAME
URL = "https://water.usgs.gov/water-resources/software/PHREEQC/phreeqc-3.8.6-17100.tar.gz"
TAR_SHA = "b5c4a6dfea1a6bb6a3436857a50346bb943904a49582714494b4f1b1e54e64e1"
DAT_SHA = "06ab2debc0cdb333598118df953165499c2f762a79de5f2df55dec6b78b02589"
MEMBER = "phreeqc-3.8.6-17100/database/pitzer.dat"
FILE_ID = "pitzer.dat of PHREEQC 3.8.6 (USGS, 2025-01-07; sha256 " + DAT_SHA[:16] + "...)"
TR = 298.15
LN10 = math.log(10.0)
R = 8.31470               # J/(mol K): the program's R_KJ_DEG_MOL (global_structures.h)
WINDOW = (273.15, 473.15)  # the file's T window: ref. 3 title, "0 to 200 C"

ION = {"H+": ("H", 1), "Li+": ("Li", 1), "Na+": ("Na", 1), "K+": ("K", 1),
       "Mg+2": ("Mg", 2), "Ca+2": ("Ca", 2), "Sr+2": ("Sr", 2), "Ba+2": ("Ba", 2),
       "Cl-": ("Cl", -1), "Br-": ("Br", -1), "OH-": ("OH", -1), "HSO4-": ("HSO4", -1),
       "SO4-2": ("SO4", -2)}
WORDS = ["invT", "lnT", "T", "T2", "invT2"]       # A1..A5

REF3 = ("Appelo, C.A.J. (2015). Principles, caveats and improvements in databases for"
        " calculating hydrogeochemical reactions in saline waters from 0 to 200 C and"
        " 1 to 1000 atm. Appl. Geochem. 55, 62-71, doi:10.1016/j.apgeochem.2014.11.007")

# The solids of the member system: file name -> catalogue phase.  Every phase of
# PHASES whose reaction holds only member ions and water is listed, served or
# withheld by name (the gate check_usgs_pitzer_set holds the list complete).
SOLIDS = {
    "Anhydrite": "anhydrite", "Arcanite": "arcanite", "Barite": "barite",
    "Bischofite": "bischofite", "Bloedite": "bloedite", "Brucite": "brucite",
    "Carnallite": "carnallite", "Celestite": "celestite", "Epsomite": "epsomite",
    "Glaserite": "glaserite", "Glauberite": "glauberite", "Goergeyite": "goergeyite",
    "Gypsum": "gypsum", "Halite": "halite", "Hexahydrite": "hexahydrite",
    "Kainite": "kainite", "Kieserite": "kieserite", "Labile_S": "labile_S",
    "Leonhardite": "leonhardite", "Leonite": "leonite", "Mirabilite": "mirabilite",
    "Misenite": "misenite", "Pentahydrite": "pentahydrite", "Polyhalite": "polyhalite",
    "Portlandite": "portlandite", "Schoenite": "schoenite", "Sylvite": "sylvite",
    "Syngenite": "syngenite", "Thenardite": "thenardite",
}
NO_PHASE = {"MgCl2_2H2O": "MgCl2.2H2O", "MgCl2_4H2O": "MgCl2.4H2O"}


# ---- reading the file ---------------------------------------------------------
def fetch(dest):
    dest = pathlib.Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    tgz = dest / URL.rsplit("/", 1)[1]
    if not tgz.exists():
        with urllib.request.urlopen(URL) as r:
            tgz.write_bytes(r.read())
    if hashlib.sha256(tgz.read_bytes()).hexdigest() != TAR_SHA:
        sys.exit(f"usgs_pitzer_set: {tgz} is not the release this set was read from")
    with tarfile.open(tgz) as t:
        for m in (MEMBER, "phreeqc-3.8.6-17100/doc/NOTICE"):
            data = t.extractfile(m).read()
            (dest / pathlib.Path(m).name).write_bytes(data)
    print(f"usgs_pitzer_set: {dest}/pitzer.dat and {dest}/NOTICE extracted")


def read_file(path):
    raw = pathlib.Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != DAT_SHA:
        sys.exit(f"usgs_pitzer_set: {path} is not pitzer.dat of 3.8.6 (sha256 differs)")
    return raw.decode("latin-1").splitlines()


def blocks(lines):
    """Keyword blocks: name -> list of lines."""
    out, cur = {}, None
    for ln in lines:
        if re.match(r"^[A-Z_]+\s*$", ln):
            cur = ln.strip()
            out[cur] = []
        elif cur:
            out[cur].append(ln)
    return out


def pitzer_rows(lines):
    """(type, species tuple, [text coefficients], ref3?) of the PITZER block."""
    rows, typ = [], None
    for ln in lines:
        s = ln.split("#")[0].strip()
        if not s:
            continue
        if s.startswith("-"):
            typ = s.split()[0][1:].upper()
            continue
        tok = s.split()
        nsp = 3 if typ in ("PSI", "ZETA") else 2
        sp, co = tuple(tok[:nsp]), tok[nsp:]
        rows.append((typ, sp, co, "ref. 3" in ln))
    return rows


def coeffs(text):
    """Six coefficients A0..A5 as (text, float), zero-filled."""
    t = list(text) + ["0"] * (6 - len(text))
    if len(text) > 6:
        sys.exit(f"usgs_pitzer_set: more than six coefficients: {text}")
    return [(x, float(x)) for x in t]


# ---- A_phi of the program (utilities.cpp), exactly ------------------------------
AVOGADRO = 6.02252e23
PI = 3.14159265358979


def rho0(tc, pa):
    T = tc + 273.15
    Tc, th = 647.096, 1 - (tc + 273.15) / 647.096
    b = [1.99274064, 1.09965342, -0.510839303, -1.75493479, -45.5170352, -6.7469445e5]
    rs = 322.0 * (1.0 + b[0] * th ** (1 / 3) + b[1] * th ** (2 / 3) + b[2] * th ** (5 / 3)
                  + b[3] * th ** (16 / 3) + b[4] * th ** (43 / 3) + b[5] * th ** (110 / 3))
    p0 = 5.1880000E-02 + tc * (-4.1885519E-04 + tc * (6.6780748E-06 + tc * (-3.6648699E-08 + tc * 8.3501912E-11)))
    p1 = -6.0251348E-06 + tc * (3.6696407E-07 + tc * (-9.2056269E-09 + tc * (6.7024182E-11 + tc * -1.5947241E-13)))
    p2 = -2.2983596E-09 + tc * (-4.0133819E-10 + tc * (1.2619821E-11 + tc * (-9.8952363E-14 + tc * 2.3363281E-16)))
    p3 = 7.0517647E-11 + tc * (6.8566831E-12 + tc * (-2.2829750E-13 + tc * (1.8113313E-15 + tc * -4.2475324E-18)))
    psat = math.exp(11.6702 - 3816.44 / (T - 46.13))      # atm, a_w = 1
    pa = max(pa, psat)
    pa -= psat - 1e-6
    return (rs + pa * (p0 + pa * (p1 + pa * (p2 + math.sqrt(pa) * p3)))) / 1e3


def aphi_program(T, patm=1.0):
    tc = T - 273.15
    u = [3.4279e2, -5.0866e-3, 9.469e-7, -2.0525, 3.1159e3, -1.8289e2, -8.0325e3, 4.2142e6, 2.1417]
    d1000 = u[0] * math.exp(T * (u[1] + T * u[2]))
    c = u[3] + u[4] / (u[5] + T)
    b = u[6] + u[7] / T + u[8] * T
    psat = math.exp(11.6702 - 3816.44 / (T - 46.13))
    pb = max(patm, psat) * 1.01325
    eps = d1000 + c * math.log((b + pb) / (b + 1e3))
    e2 = 1.671008e-3 / (eps * T)
    dhb = math.sqrt(8 * PI * AVOGADRO * e2 * rho0(tc, patm) / 1e3)
    return dhb * e2 / 6.0


def phi(word, T):
    return {"invT": 1 / T, "lnT": math.log(T), "T": T, "T2": T * T, "invT2": 1 / (T * T),
            "T3": T ** 3}[word]


def fit_aphi():
    import numpy as np
    words = ["invT", "lnT", "T", "T2", "invT2", "T3"]
    Ts = np.linspace(WINDOW[0], WINDOW[1], 401)
    a25 = aphi_program(TR)
    y = np.array([aphi_program(t) - a25 for t in Ts])
    X = np.array([[phi(w, t) - phi(w, TR) for w in words] for t in Ts])
    # columns scaled for conditioning, coefficients unscaled after
    s = np.abs(X).max(axis=0)
    c, *_ = np.linalg.lstsq(X / s, y, rcond=None)
    c = c / s
    c = [float(f"{v:.10e}") for v in c]          # the printed coefficients ARE the model
    def r(t):
        return abs(a25 + sum(ci * (phi(w, t) - phi(w, TR)) for ci, w in zip(c, words))
                   - aphi_program(t))
    res = (max(r(t) for t in Ts if t <= 373.15), max(r(t) for t in Ts if t > 373.15))
    return float(f"{a25:.10e}"), list(zip(words, c)), res


# ---- writing ------------------------------------------------------------------
HEAD = "/*--------------------------------*- Choupo -*--------------------------------*\\\n"
FOOT = "\\*-----------------------------------------------------------------------------*/\n"
NOTICE_LINE = ("  MODIFIED from the USGS original (its User Rights Notice, thirdParty/\n"
               "  usgs-phreeqc/NOTICE, travels with it): the rows were cut from the file\n"
               "  and rewritten in Choupo's record grammar by Vitor Geraldes on\n"
               "  2026-12-26; the numbers are the file's own text, unchanged.  The\n"
               "  original: " + URL + "\n")


REF3_SHORT = "Appelo 2015, Appl. Geochem. 55, 62-71, doi:10.1016/j.apgeochem.2014.11.007"


def src_of(ref3):
    if ref3:
        return "marked '# ref. 3' in the file, whose header names " + REF3_SHORT
    return "the file names no source for this row"


def series_block(name, co, indent):
    terms = [(w, t) for w, (t, v) in zip(WORDS, co[1:]) if v != 0.0]
    if not terms:
        return ""
    pad = " " * indent
    s = f"{pad}{name}\n{pad}(\n" if name else f"{pad}(\n"
    for w, t in terms:
        s += f"{pad}    {{ basis {w}; coefficient {t}; }}\n"
    return s + f"{pad});\n"


def printed(co):
    return "( " + " ".join(t for t, _ in co) + " )"


def pair_record(cat, an, q, alpha1, alpha2):
    """q: {'B0': (coeffs, ref3, line)...}"""
    hasT = any(any(v != 0.0 for _, v in q[k][0][1:]) for k in q)
    keys = {"B0": "beta0", "B1": "beta1", "B2": "beta2", "C0": "Cphi"}
    refs = sorted({("ref. 3" if q[k][1] else "none") for k in q})
    s = HEAD
    s += f"  Pitzer set {SET_NAME} -- binary {cat}-{an}: beta0, beta1, beta2, Cphi"
    s += " and their temperature functions.\n" if hasT else " (25 C values; the file prints\n  no temperature function for them, and its program holds them constant).\n"
    s += f"  Origin: {FILE_ID},\n  block PITZER, rows " + ", ".join(
        f"-{k} {q[k][2]}" for k in ("B0", "B1", "B2", "C0") if k in q) + ".\n"
    s += ("  Form (src/pitzer.cpp, calc_pitz_param): P(T) = A0 + A1 (1/T - 1/Tr)\n"
          "  + A2 ln(T/Tr) + A3 (T - Tr) + A4 (T^2 - Tr^2) + A5 (1/T^2 - 1/Tr^2),\n"
          "  Tr = 298.15 K: value A0; invT A1, lnT A2, T A3, T2 A4, invT2 A5, the\n"
          "  numbers copied as the file's text.  -C0 is Cphi.  alpha1 and alpha2 are\n"
          "  the program's rule (pitzer.cpp: 1.4 for a 2-2 pair, else 2; 12).\n")
    s += NOTICE_LINE + FOOT
    s += "recordType electrolytePairParameters;\nschemaVersion 1;\n\nmodel pitzer;\n"
    s += f"convention {CONV};\n"
    s += f"tCorrelationForm {'temperatureSeries' if hasT else 'constant298'};\n\n"
    s += f"pair {{ cation {cat}; anion {an}; }}\n\nparameters\n{{\n"
    for k in ("B0", "B1", "B2", "C0"):
        v = q[k][0][0][0] if k in q else "0"
        s += f"    {keys[k]:<6} {v};\n"
    s += f"    alpha1 {alpha1};\n    alpha2 {alpha2};\n}}\n\n"
    if hasT:
        s += "temperatureSeries\n{\n"
        for k in ("B0", "B1", "B2", "C0"):
            if k in q:
                s += series_block(keys[k], q[k][0], 4)
        s += "}\n\n"
    present = [k for k in ("B0", "B1", "B2", "C0") if k in q]
    groups = {}
    for k in present:
        groups.setdefault(src_of(q[k][1]), []).append("-" + k)
    srcs = "; ".join(" ".join(v) + ": " + g for g, v in groups.items())
    s += f'source "{FILE_ID}, block PITZER, pair {cat}-{an}; {srcs}";\n\n'
    s += "provenance\n{\n    origin        fitted;\n"
    s += f'    source        "{FILE_ID}, block PITZER; {srcs}";\n'
    s += '    method        "A0..A5 copied as the file prints them; value A0 and the deviation series invT A1, lnT A2, T A3, T2 A4, invT2 A5, no arithmetic";\n'
    s += '    licence       "USGS User Rights Notice (thirdParty/usgs-phreeqc/NOTICE): use, copy, modify, distribute, with this notice and a statement of the modification; not public domain";\n'
    s += "    printed\n    {\n"
    for k in ("B0", "B1", "B2", "C0"):
        if k in q:
            s += f"        {keys[k]} {{ form phreeqcPitzer; coefficients {printed(q[k][0])}; }}\n"
    s += "    }\n    validity\n    {\n"
    if hasT:
        s += f"        temperature {{ min {WINDOW[0]} K; max {WINDOW[1]} K; }}\n"
        s += '        note        "the window the file is distributed for (ref. 3: 0 to 200 C); the file states none per row";\n'
    else:
        s += "        temperature { min 298.15 K; max 298.15 K; }\n"
        s += '        note        "no temperature function printed: away from 25 C the value is held, as the program holds it";\n'
    s += "    }\n}\n"
    return s


def mix_record(kind, stem, parts, co, ref3, line):
    hasT = any(v != 0.0 for _, v in co[1:])
    s = HEAD
    s += f"  Pitzer set {SET_NAME} -- {kind}({','.join(parts)})"
    s += " and its temperature function.\n" if hasT else " (25 C value; no temperature function\n  printed, held constant as the program holds it).\n"
    s += f"  Origin: {FILE_ID},\n  block PITZER, -{kind.upper()} row '{line}'.\n"
    s += f"  {src_of(ref3)}.\n" if ref3 else "  The file names no source for this row.\n"
    s += NOTICE_LINE + FOOT
    s += f"recordType electrolyteMixingParameter;\nschemaVersion 1;\nkind {kind};\nconvention {CONV};\n"
    for k, p in zip("abc", parts):
        s += f"{k} {p};\n"
    s += f"value {co[0][0]};\n"
    s += series_block("temperatureSeries", co, 0)
    s += f'source "{FILE_ID}, block PITZER, -{kind.upper()}; {src_of(ref3)}";\n\n'
    s += "provenance\n{\n    origin        fitted;\n"
    s += f'    source        "{FILE_ID}, block PITZER, -{kind.upper()}; {src_of(ref3)}";\n'
    s += '    method        "A0..A5 copied as printed; value A0, series invT A1, lnT A2, T A3, T2 A4, invT2 A5, no arithmetic";\n'
    s += '    licence       "USGS User Rights Notice (thirdParty/usgs-phreeqc/NOTICE); not public domain";\n'
    s += f"    printed       {{ form phreeqcPitzer; coefficients {printed(co)}; }}\n"
    s += "    validity\n    {\n"
    if hasT:
        s += f"        temperature {{ min {WINDOW[0]} K; max {WINDOW[1]} K; }}\n"
    else:
        s += "        temperature { min 298.15 K; max 298.15 K; }\n"
    s += "    }\n}\n"
    return s


def build(lines):
    bl = blocks(lines)
    rows = pitzer_rows(bl["PITZER"])
    pairs, mix, left = {}, {}, []
    for typ, sp, co, ref3 in rows:
        if any(x not in ION for x in sp):
            left.append((typ, " ".join(sp)))
            continue
        line = " ".join(sp) + " " + " ".join(co)
        names = [ION[x] for x in sp]
        if typ in ("B0", "B1", "B2", "C0"):
            cat = [n for n, z in names if z > 0]
            an = [n for n, z in names if z < 0]
            if len(cat) != 1 or len(an) != 1:
                sys.exit(f"usgs_pitzer_set: {typ} row {sp} is not a cation-anion pair")
            zc = [z for n, z in names if z > 0][0]
            za = [z for n, z in names if z < 0][0]
            key = (cat[0], an[0], zc, za)
            q = pairs.setdefault(key, {})
            if typ in q:
                sys.exit(f"usgs_pitzer_set: {typ} {sp} twice")
            q[typ] = (coeffs(co), ref3, line)
        elif typ == "THETA":
            (a, za), (b, zb) = names
            if (za > 0) != (zb > 0):
                sys.exit(f"usgs_pitzer_set: THETA {sp} of opposite signs")
            parts = sorted([a, b])
            stem = "-".join(parts)
            if ("theta", stem) in mix:
                sys.exit(f"usgs_pitzer_set: THETA {stem} twice")
            mix[("theta", stem)] = (parts, coeffs(co), ref3, line)
        elif typ == "PSI":
            pos = [n for n, z in names if z > 0]
            neg = [n for n, z in names if z < 0]
            like, opp = (pos, neg) if len(pos) == 2 else (neg, pos)
            if len(like) != 2 or len(opp) != 1:
                sys.exit(f"usgs_pitzer_set: PSI {sp} is not two like ions and one opposite")
            parts = sorted(like) + opp
            stem = "-".join(parts)
            if ("psi", stem) in mix:
                sys.exit(f"usgs_pitzer_set: PSI {stem} twice")
            mix[("psi", stem)] = (parts, coeffs(co), ref3, line)
        else:
            left.append((typ, " ".join(sp)))
    files = {}
    for (cat, an, zc, za), q in sorted(pairs.items()):
        a1 = "1.4" if (abs(zc) == 2 and abs(za) == 2) else "2"
        files[f"pairs/{cat}-{an}.dat"] = pair_record(cat, an, q, a1, "12")
    for (kind, stem), (parts, co, ref3, line) in sorted(mix.items()):
        files[f"{kind}/{stem}.dat"] = mix_record(kind, stem, parts, co, ref3, line)
    a25, aser, ares = fit_aphi()
    files["set.dat"] = set_record(a25, aser, ares, left, sorted(pairs), mix)
    files["solids.dat"] = solids_record(bl)
    return files


def set_record(a25, aser, ares, left, pairs, mix):
    ions = sorted({k[0] for k in pairs} | {k[1] for k in pairs})
    s = HEAD
    s += f"""  Pitzer set {SET_NAME} -- the Pitzer database the U.S. Geological Survey
  distributes with PHREEQC, as ONE closed set with temperature.
  ORIGIN: {FILE_ID},
  inside {URL}
  (sha256 of the tarball {TAR_SHA}).
  Fetch and verify: bin/curate/usgs_pitzer_set.py --fetch DIR; this directory is
  written by --write from that file and held to it by --check.
  LICENCE: the USGS User Rights Notice (thirdParty/usgs-phreeqc/NOTICE, quoted
  whole in NOTICE): use, copy, modify and distribute, with the notice, a way to
  the original, and a statement of the modification.  NOT public domain.
{NOTICE_LINE}
  PRIMARY ARTICLES the file's header names: ref. 3, {REF3},
  for every row marked '# ref. 3' (the temperature functions of the major
  pairs, theta, psi and the solids); ref. 1, Appelo, Parkhurst & Post (2014),
  Geochim. Cosmochim. Acta 125, 49-67, for the molar volumes (not used here: the
  engine has no pressure).  The other rows carry no source in the file, and
  their records say so.
  WHAT IT HOLDS: the rows of the PITZER block among {' '.join(ions)}
  ({len(pairs)} pairs, {sum(1 for k in mix if k[0]=='theta')} theta,
  {sum(1 for k in mix if k[0]=='psi')} psi), and the solids of that system (solids.dat).
  WHAT IT LEAVES OUT, and why: every row naming a species of the carbonate,
  borate, silica, iron, manganese, MgOH+ or dissolved-gas chemistry ({len(left)} rows).
  A Pitzer set cannot yet own its network, so those species would be formed with the
  tree's constants, which are not the file's: log K of CO3-2 + H+ = HCO3- is 10.3393
  in the file and 10.329 in the tree; Mg+2 + H2O = MgOH+ + H+ is -11.809 against
  -11.44.  The network kept (HSO4-, OH-) has the file's own constants in the tree,
  term for term (HSO4-formation.dat, water-dissociation.dat).
  A_phi: the program computes it from the dielectric constant of Bradley & Pitzer
  (1979) and its water density at 1 atm (the vapour pressure above 100 C)
  (utilities.cpp, calc_dielectrics, calc_rho_0).  That function is fitted here on
  the deviation series (six bases, T3 the sixth) over {WINDOW[0]}-{WINDOW[1]} K:
  the largest residual is {ares[0]:.1e} up to 100 C and {ares[1]:.1e} above, where
  the program's pressure steps from 1 atm onto the vapour pressure.
  SINGLE-ION SCALE: the program scales single-ion activities by MacInnes
  (gamma_K = gamma_Cl); the engine does not.  Every neutral combination (a salt's
  mean activity, a solubility product, a_w) is the same on both; a single-ion
  gamma and the pH are not.
\\*-----------------------------------------------------------------------------*/
recordType pitzerSet;
name {SET_NAME};
model pitzerHMW;
convention {CONV};
closed yes;
admits ( );          // every ion it prices is a member: no trace ion
complexes ( HSO4 OH );

aPhi
{{
    value {a25:.10e};
    temperatureSeries
    (
"""
    for w, c in aser:
        s += f"        {{ basis {w}; coefficient {c:.10e}; }}\n"
    s += f"""    );
}}

source "{FILE_ID}, PITZER and PHASES blocks; header ref. 3: {REF3}";

provenance
{{
    origin        fitted;
    source        "{FILE_ID}; A_phi of the program's utilities.cpp (calc_dielectrics, calc_rho_0): Bradley & Pitzer, J. Phys. Chem. 83 (1979) 1599, and Wagner & Pruss, J. Phys. Chem. Ref. Data 31 (2002) 387, eq 2.6";
    method        "A_phi(T) of the program at 1 atm (vapour pressure above 100 C), 401 points over {WINDOW[0]}-{WINDOW[1]} K, least squares on the deviation series (invT lnT T T2 invT2 T3); largest residual {ares[0]:.1e} to 373.15 K, {ares[1]:.1e} above";
    from          ( dielectricConstant waterDensity );
    licence       "USGS User Rights Notice (thirdParty/usgs-phreeqc/NOTICE); not public domain";
    validity
    {{
        temperature {{ min {WINDOW[0]} K; max {WINDOW[1]} K; }}
        note        "ref. 3's title: 0 to 200 C (and 1 to 1000 atm; the engine prices 1 atm only).  Measured ionic strength and the ions it lacks: README of the tutorials halite01 and gypsum01 (usgsPitzer)";
    }}
}}
"""
    return s


def solid_analytic(entry, water):
    """(A1..A6 as floats, how) for a PHASES entry."""
    ana = entry.get("analytic")
    if ana:
        a = [float(x) for x in ana] + [0.0] * (6 - len(ana))
        how = "analytic"
        if not entry["nOH"]:
            return list(ana) + ["0"] * (6 - len(ana)), how
    elif "log_k" in entry:
        lk = float(entry["log_k"])
        dh = entry.get("delta_h")
        if dh:
            val, unit = dh
            j = val * (4184.0 if unit.startswith("kcal") else 1000.0)
            a = [lk + j / (R * LN10 * TR), 0.0, -j / (R * LN10), 0.0, 0.0, 0.0]
            how = "vantHoff"
        else:
            a = [lk, 0.0, 0.0, 0.0, 0.0, 0.0]
            how = "constant"
    else:
        sys.exit(f"usgs_pitzer_set: solid {entry['name']} has no constant")
    n_oh = entry["nOH"]
    if n_oh:
        # X(OH)n = M + n OH-  ;  n (OH- + H+ = H2O) : log K -= n log Kw
        a = [ai - n_oh * wi for ai, wi in zip(a, water)]
        how += "+water"
    return a, how


def parse_phases(lines):
    out, cur = [], None
    for ln in lines:
        s = ln.split("#")[0].rstrip()
        if not s.strip():
            continue
        if not ln[0].isspace():
            cur = {"name": s.strip(), "lines": []}
            out.append(cur)
            continue
        cur["lines"].append(ln.rstrip())
        t = s.strip()
        for part in [p.strip() for p in t.split(";")]:
            if "=" in part and not part.startswith("-"):
                cur["reaction"] = part
            m = re.match(r"^-?log_k\s+([-+.\deE]+)", part, re.I)
            if m:
                cur["log_k"] = m.group(1)
            m = re.match(r"^-?delta_h\s+([-+.\deE]+)\s*(\S*)", part, re.I)
            if m:
                cur["delta_h"] = (float(m.group(1)), m.group(2).lower() or "kj")
            m = re.match(r"^-analytic(?:al_expression)?\s+(.*)$", part, re.I)
            if m:
                cur["analytic"] = m.group(1).split()
    return out


def solids_record(bl):
    water = None
    for ln in bl["SOLUTION_SPECIES"]:
        pass
    sp = bl["SOLUTION_SPECIES"]
    for i, ln in enumerate(sp):
        if ln.strip().startswith("H2O = OH- + H+"):
            water = [float(x) for x in sp[i + 1].split()[1:]]
    if not water or len(water) != 6:
        sys.exit("usgs_pitzer_set: the water constant (H2O = OH- + H+) was not found")
    phases = parse_phases(bl["PHASES"])
    s = HEAD
    s += f"""  Pitzer set {SET_NAME} -- its solids: the solubility constants the file
  prints with these Pitzer coefficients.  A constant is valid only with the
  activity coefficients it was fitted with (Theory Guide, sec:set-solids), so a
  closed set prices only these; the stoichiometry is the catalogue component's.
  Origin: {FILE_ID}, block PHASES.
  The file's -analytical_expression is log10 K = A1 + A2 T + A3/T + A4 log10 T
  + A5/T^2 + A6 T^2 (T in K), the engine's analytic form: `form phreeqcAnalytic`
  carries A1..A6.  Copied as printed where the file prints them ('analytic');
  a solid with log_k and delta_h only is the program's van't Hoff line
  ('vantHoff': A1 = log_k + dH/(R ln10 Tr), A3 = -dH/(R ln10), delta_h in kJ
  unless the file writes kcal); with log_k alone it is constant ('constant':
  the file prints no temperature dependence, so away from 25 C the constant is
  the program's assumption, not a measurement).  Brucite and portlandite are
  written in the file on OH-; the engine's master is H+, so the file's own
  water constant (H2O = OH- + H+, its -analytic) is subtracted twice, exactly.
  log10 K at 298.15 K is the analytic curve's own value (the file's log_k
  where an analytic exists is not what its program uses, and is not used).
  '# ref. 3' rows: {REF3}.
{NOTICE_LINE}\\*-----------------------------------------------------------------------------*/
recordType   pitzerSetSolids;
schemaVersion 1;
set          {SET_NAME};
convention   {CONV};

solids
{{
"""
    served, seen = [], set()
    for p in phases:
        name = p["name"]
        if name in NO_PHASE or name not in SOLIDS:
            continue
        seen.add(name)
        rx = p["reaction"]
        p["nOH"] = 0
        m = re.search(r"(\d*)\s*OH-", rx.split("=")[1])
        if m:
            p["nOH"] = int(m.group(1) or 1)
        a, how = solid_analytic(p, water)
        ref3 = any("ref. 3" in ln for ln in p["lines"])
        txt = " ".join(v if isinstance(v, str) else f"{v + 0.0:.15g}" for v in a)
        s += f"    {SOLIDS[name]}\n    {{\n"
        s += f"        log10K {{ form phreeqcAnalytic; coefficients ( {txt} ); }}\n"
        s += f"        how    {how};\n"
        s += f'        source "{FILE_ID}, PHASES {name}: {rx}'
        lines = [ln.split("#")[0].strip() for ln in p["lines"][1:]]
        lines = [x for x in lines if re.match(r"^-?(log_k|delta_h|-analytic|analytic)", x, re.I)]
        if lines:
            s += "; " + "; ".join(lines)
        s += ("; " + src_of(ref3)) + '";\n    }\n'
    s += "}\n\nwithheld\n(\n"
    s += '    {\n        reason "the file prints it, and the catalogue has no component phase for it";\n'
    s += "        solids ( " + " ".join(f'"{v}"' for v in NO_PHASE.values()) + " );\n    }\n"
    s += ");\n"
    missing = set(SOLIDS) - seen
    if missing:
        sys.exit(f"usgs_pitzer_set: solids not found in PHASES: {sorted(missing)}")
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch")
    ap.add_argument("--pitzer")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    if a.fetch:
        fetch(a.fetch)
        return 0
    if not a.pitzer:
        ap.error("--pitzer FILE (from --fetch) is required")
    files = build(read_file(a.pitzer))
    if a.write:
        for rel, txt in files.items():
            p = OUT / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(txt, encoding="utf-8")
        print(f"usgs_pitzer_set: {len(files)} files written under {OUT}")
    if a.check:
        bad = [rel for rel, txt in files.items()
               if not (OUT / rel).exists() or (OUT / rel).read_text(encoding="utf-8") != txt]
        extra = [str(p.relative_to(OUT)) for p in OUT.rglob("*.dat")
                 if str(p.relative_to(OUT)) not in files]
        for r_ in bad + extra:
            print(f"DIFF {r_}")
        print("USGS_PITZER_SET_OK" if not bad and not extra else "USGS_PITZER_SET_DIFFERS")
        return 1 if bad or extra else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
