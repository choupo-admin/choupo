#!/usr/bin/env python3
# =============================================================================
#        \|/       C hemicals     | Open-source, glass-box chemical process simulator
#       \\|//      H eat-transfer | https://choupo.org
#      \\\|///     O perations    |
#       \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
#        \|/       P roperties    | Licence: GPL-3.0-or-later
#         |        O ptimization  |
#        /|\                      |
# -----------------------------------------------------------------------------
#     SPDX-License-Identifier: GPL-3.0-or-later
#     Credit and attribution: see AUTHORS
#     Required legal notices:  see NOTICE
# =============================================================================
"""nasa_tp2002_to_choupo -- read NASA/TP-2002-211556 and print Choupo blocks.

    bin/curate/nasa_tp2002_to_choupo.py --fetch            # the report -> thirdParty/nasa-tp2002/
    bin/curate/nasa_tp2002_to_choupo.py block CH HCO ...   # print the blocks for these entries
    bin/curate/nasa_tp2002_to_choupo.py verify             # hold every record citing it to the report

THE SOURCE.  McBride, B. J., Zehe, M. J. and Gordon, S. (2002).  NASA Glenn
Coefficients for Calculating Thermodynamic Properties of Individual Species.
NASA/TP-2002-211556.  A work of the United States Government, in the public
domain (17 U.S.C. 105) -- the clean route for ideal-gas formation data and
heat capacities that CLAUDE.md 7 names, and the one DEV.md 4c C164 took when
GRI-Mech 3.0's thermo file was ruled out (it grants no redistribution).

WHAT IS READ, AND WHERE.  The report is born-digital, so `pdftotext -layout`
reproduces its pages exactly (the TM-4513 scan does not: its OCR turns digits
into letters, which is why this tool reads the 2002 report and not the 1993
one).  From it:

  * appendix D (the thermo.inp listing): per entry, the record line's
    H(298.15) [J/mol] -- the report's elements reference makes it the enthalpy
    of formation -- and, per temperature interval, the seven Cp coefficients
    a1..a7 of eq. (1), printed in FORTRAN D-notation, plus the integration
    constants b1, b2 (read, used only to CHECK, never written);
  * Table B1: the printed S(298.15) [J/(mol K)] and dfH(298.15) [kJ/mol].

Every block it prints is CHECKED before it is printed, against the report
itself: H(298.15) recomputed from the interval's a1..a7 and b1 must equal the
record line, and S(298.15) recomputed from a1..a7 and b2 must equal Table B1
to its printed precision.  An entry that fails REFUSES, naming both numbers --
the report disagreeing with itself (it does, for CH2CO,ketene: Table B1 prints
S = 251.442 while appendix D's own coefficients integrate to 241.889) is a
fact for a curator, never a number for this tool to choose.

Only the first two intervals (to 6000 K) are printed; the 6000-20000 K
interval some entries carry is beyond any process or flame temperature in the
corpus, and leaving it out is said in every block.

WHAT IT DOES NOT DO.  It writes no file under data/standards/ or tutorials/:
it PRINTS, and a curator places the blocks (CLAUDE.md 7: new data is a
curation act).  It reads no other database.  `verify` is a TOOL and
deliberately not a gate -- it needs the report on disk, and a check that
cannot run must not pass (the verify_against_poling precedent).
"""
import argparse
import math
import os
import re
import subprocess
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalogue  # noqa: E402
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOME = os.path.join(ROOT, "thirdParty", "nasa-tp2002")
PDF = os.path.join(HOME, "NASA-TP-2002-211556.pdf")
URL = "https://ntrs.nasa.gov/api/citations/20020085330/downloads/20020085330.pdf"

SOURCE_CLASS = "publicDomain"      # the licence word every printed block declares
LICENCE_WORD = SOURCE_CLASS        # check_source_licence cross-checks this constant
REPORT = ("McBride, Zehe & Gordon, NASA Glenn Coefficients for Calculating "
          "Thermodynamic Properties of Individual Species, NASA/TP-2002-211556 (2002)")
R = 8.314510                        # J/(mol K), the report's own constant (Cohen 1987)
T0 = 298.15

_REC2 = re.compile(r'^\s*(\d+)\s+(\S+(?:\s\S+)?)\s+(.*?)\s+(\d)\s+(\d+\.\d+)\s+(-?\d+\.\d+)\s*$')
_TRNG = re.compile(r'^\s*(\d+\.\d{3})\s+(\d+\.\d{3})\s*7 -2\.0 -1\.0 0\.0 1\.0 2\.0 3\.0 '
                   r'4\.0 0\.0\s+(-?\d+\.\d+)\s*$')
_NUM = re.compile(r'-?\d\.\d{9}D[+-]\d\d')
_B1 = re.compile(r'^\s+(\S+)\s+(\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)'
                 r'\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s*$')
_FOOT = (re.compile(r'^\s*NASA/TP.{1,3}2002-211556\s+(\d+)\s*$'),
         re.compile(r'^\s*(\d+)\s+NASA/TP.{1,3}2002-211556\s*$'))


def refuse(msg):
    sys.exit("nasa_tp2002_to_choupo: REFUSED -- " + msg)


def report_lines():
    if not os.path.isfile(PDF):
        refuse(f"{os.path.relpath(PDF, ROOT)} is absent.  It is a public-domain "
               "US government report; fetch it with --fetch (or place your own copy).")
    try:
        txt = subprocess.run(["pdftotext", "-layout", PDF, "-"], check=True,
                             capture_output=True, text=True).stdout
    except (OSError, subprocess.CalledProcessError) as e:
        refuse(f"pdftotext could not read the report ({e}); there is no fallback.")
    #  split on newline ONLY: str.splitlines() also splits on the form feed
    #  pdftotext puts between pages, and every line number then drifts.
    return txt.split("\n")


def page_of(lines):
    feet = []
    for i, l in enumerate(lines):
        for rx in _FOOT:
            m = rx.match(l)
            if m:
                feet.append((i, int(m.group(1))))
                break

    def f(i):
        for li, n in feet:
            if li >= i:
                return n
        return None
    return f


def _nums(l):
    return [float(x.replace("D", "E")) for x in _NUM.findall(l)], _NUM.findall(l)


def parse(lines):
    start = next(i for i, l in enumerate(lines) if l.strip() == "Appendix D")
    ad, i = {}, start
    while i < len(lines) - 1:
        m = _REC2.match(lines[i + 1])
        if m and lines[i].strip() and not _TRNG.match(lines[i]):
            name = lines[i].split()[0]
            nt, j, ivs = int(m.group(1)), i + 2, []
            while len(ivs) < nt and j < len(lines):
                t = _TRNG.match(lines[j])
                if not t:
                    j += 1
                    continue
                rows, k = [], j + 1
                while len(rows) < 2 and k < len(lines):
                    v, s = _nums(lines[k])
                    if v:
                        rows.append((v, s, k))
                    k += 1
                (v1, s1, k1), (v2, s2, k2) = rows
                if len(v1) != 5 or len(v2) not in (4, 5):
                    refuse(f"appendix D entry {name}: an interval line does not "
                           "carry the 9 numbers the FORTRAN format prints")
                ivs.append(dict(Tlo=float(t.group(1)), Thi=float(t.group(2)),
                                a=v1 + v2[:2], a_text=s1 + s2[:2], b=v2[-2:], line=j))
                j = k
            ad.setdefault(name, dict(refs=" ".join(lines[i].split()[1:]),
                                     Hf=float(m.group(6)), Hf_text=m.group(6),
                                     MW=float(m.group(5)), ivs=ivs, line=i))
            i = j
        else:
            i += 1
    b1 = {}
    for i, l in enumerate(lines[:start]):
        m = _B1.match(l)
        if m and m.group(1) not in b1:
            b1[m.group(1)] = dict(dfH=float(m.group(5)), S=float(m.group(8)),
                                  S_text=m.group(8), line=i)
    return ad, b1


def checked(name, ad, b1, page):
    """The entry, with H and S at 298.15 K recomputed from its own printed
    coefficients and held to the printed values -- or a refusal."""
    if name not in ad:
        refuse(f"'{name}' is not an entry of appendix D")
    if name not in b1:
        refuse(f"'{name}' has no Table B1 row")
    e, row = ad[name], b1[name]
    ivs = [v for v in e["ivs"] if v["Thi"] <= 6000.0]
    if len(ivs) != 2 or ivs[0]["Thi"] != ivs[1]["Tlo"]:
        refuse(f"'{name}': expected two intervals meeting below 6000 K, found "
               f"{[(v['Tlo'], v['Thi']) for v in e['ivs']]}")
    v = next(x for x in ivs if x["Tlo"] <= T0 <= x["Thi"])
    a, b = v["a"], v["b"]
    T = T0
    H = R * T * (-a[0] / T**2 + a[1] * math.log(T) / T + a[2] + a[3] * T / 2
                 + a[4] * T**2 / 3 + a[5] * T**3 / 4 + a[6] * T**4 / 5 + b[0] / T)
    S = R * (-a[0] / (2 * T**2) - a[1] / T + a[2] * math.log(T) + a[3] * T
             + a[4] * T**2 / 2 + a[5] * T**3 / 3 + a[6] * T**4 / 4 + b[1])
    if abs(H - e["Hf"]) > 1.0:
        refuse(f"'{name}': H(298.15) from appendix D's own coefficients is "
               f"{H:.3f} J/mol against its record line {e['Hf']:.3f}")
    if abs(S - row["S"]) > 0.0015:
        refuse(f"'{name}': S(298.15) from appendix D's own coefficients is "
               f"{S:.3f} J/(mol K) against Table B1's printed {row['S']:.3f} -- "
               "the report disagrees with itself; a curator decides, not this tool")
    if abs(row["dfH"] * 1000.0 - e["Hf"]) > 1.0:
        refuse(f"'{name}': Table B1 dfH {row['dfH']} kJ/mol against appendix D "
               f"{e['Hf']} J/mol")
    pages = sorted({page(v["line"]) for v in ivs} | {page(e["line"])})
    return dict(e=e, row=row, ivs=ivs, adpages=pages, b1page=page(row["line"]),
                H=H, S=S)


def fmt(x):
    m, ex = x.split("D")
    return f"{m}e{ex}"


def pagestr(p):
    return f"p. {p[0]}" if len(p) == 1 else f"pp. {p[0]}-{p[-1]}"


def block(name, c):
    e, row, lo, hi = c["e"], c["row"], c["ivs"][0], c["ivs"][1]
    ad, b1 = pagestr(c["adpages"]), f"p. {c['b1page']}"
    L = []
    L.append("standardThermochemistry")
    L.append("{")
    L.append(f"    dHf_298    {float(e['Hf_text']):.3f};   // J/mol  -- ideal gas; NASA/TP-2002-211556 appendix D, {ad}, entry {name}")
    L.append(f"    s_298      {row['S_text']};     // J/(mol·K) -- third-law absolute; Table B1, {b1}")
    L.append("}")
    L.append("")
    L.append("idealGasHeatCapacity")
    L.append("{")
    L.append("    //  NASA/TP-2002-211556 eq. (1), Cp/R = a1/T^2 + a2/T + a3 + a4 T + a5 T^2")
    L.append(f"    //  + a6 T^3 + a7 T^4; appendix D, {ad}, entry {name}, a1..a7 as printed.")
    if len(e["ivs"]) > 2:
        L.append("    //  The report's 6000-20000 K interval is not transcribed.")
    L.append("    model    NASA9;")
    L.append(f"    Tlow     {lo['Tlo']:g};")
    L.append(f"    Tcommon  {lo['Thi']:g};")
    L.append(f"    Thigh    {hi['Thi']:g};")
    L.append("    low      ( " + " ".join(fmt(s) for s in lo["a_text"]) + " );")
    L.append("    high     ( " + " ".join(fmt(s) for s in hi["a_text"]) + " );")
    L.append("}")
    prov = []
    prov.append(("dHf_298", f"NASA/TP-2002-211556 appendix D, {ad}, entry {name}, record-line H(298.15) (elements reference, so = dHf)",
                 f"Table B1 {b1} prints {row['dfH']} kJ/mol; the report's own sources: {e['refs']}"))
    prov.append(("s_298", f"NASA/TP-2002-211556 Table B1, {b1}, entry {name}",
                 f"appendix D's coefficients with b2 integrate to {c['S']:.3f}"))
    prov.append(("idealGasHeatCapacity", f"NASA/TP-2002-211556 appendix D, {ad}, entry {name}, "
                 f"a1..a7 of the {lo['Tlo']:g}-{lo['Thi']:g} K and {hi['Tlo']:g}-{hi['Thi']:g} K intervals, as printed",
                 "read by bin/curate/nasa_tp2002_to_choupo.py, which holds H and S at 298.15 K to the printed values"))
    return L, prov


def provenance_block(prov):
    L = ["provenance", "{"]
    for key, method, notes in prov:
        L += [f"    {key}", "    {", "        origin        literature;",
              f"        method        \"{method}\";",
              "        methodVersion \"NASA/TP-2002-211556\";",
              "        uncertainty   \"not quantified by source\";",
              f"        notes         \"{notes}\";", "    }"]
    L += [f"    source   \"{REPORT}\";",
          f"    licence  {LICENCE_WORD};    // US government work (NASA), 17 U.S.C. 105",
          "}"]
    return L


def cmd_block(names):
    lines = report_lines()
    ad, b1 = parse(lines)
    page = page_of(lines)
    for n in names:
        L, prov = block(n, checked(n, ad, b1, page))
        print(f"// ---- {n} ----")
        print("\n".join(L))
        print()
        print("\n".join(provenance_block(prov)))
        print()


#  An entry name may itself carry a comma ("C2H3,vinyl"), so it ends at a
#  comma FOLLOWED BY A SPACE, a space, or a semicolon -- never at the bare comma.
_ENTRY = re.compile(r'appendix D, pp?\. [\d-]+, entry (\S+?)(?:,\s|\s|;)')


def cmd_verify():
    """Every record naming this report: its NASA9 coefficients, dHf_298 and
    s_298 must be the printed ones."""
    lines = report_lines()
    ad, b1 = parse(lines)
    page = page_of(lines)
    bad, seen, form_only = [], 0, []
    for base in ("data/standards/components", "tutorials"):
        for dp, _, fs in os.walk(os.path.join(ROOT, base)):
            for f in fs:
                if not f.endswith(".dat"):
                    continue
                p = os.path.join(dp, f)
                t = open(p, errors="ignore").read()
                if "TP-2002-211556" not in t or "model    NASA9" not in t:
                    continue
                #  A record that only cites the report as the FORM it follows
                #  transcribes no appendix-D entry: it is recognised by its OWN
                #  declared method (an RRHO fit, e.g. C4H4) and COUNTED aloud,
                #  never skipped in silence.
                if not _ENTRY.search(t) and "RRHO" in t and "least-squares fit" in t:
                    form_only.append(os.path.relpath(p, ROOT))
                    continue
                m = _ENTRY.search(t)
                if not m:
                    bad.append(f"{p}: names the report but no 'entry <name>'")
                    continue
                seen += 1
                c = checked(m.group(1), ad, b1, page)
                L, _ = block(m.group(1), c)
                #  The Cp coefficients always; the formation pair only where the
                #  record says it took them from the report (a case-local
                #  override replaced the heat capacity alone).
                wants = [L[-3].strip(), L[-2].strip()]
                if "Table B1" in t:
                    wants += [L[2].split("//")[0].strip(), L[3].split("//")[0].strip()]
                for want in wants:
                    if " ".join(want.split()) not in " ".join(t.split()):
                        bad.append(f"{os.path.relpath(p, ROOT)}: does not carry `{want[:70]}...`")
    for b in bad:
        print("  MISMATCH " + b)
    print(f"nasa_tp2002_to_choupo verify: {seen} record(s) held to the report, "
          f"{len(bad)} mismatch(es); {len(form_only)} cite it as the NASA9 FORM only "
          f"(an RRHO least-squares fit, no entry to hold): {', '.join(form_only) or 'none'}")
    return 1 if bad else 0


#  THE WHOLE TABLE INTO ITS OWN HOME (Vitor's architecture decision,
#  2026-11-19: "Convinha era entrarem numa pasta a parte!").  Every
#  appendix-D entry that passes checked() and is a NEUTRAL GAS is written to
#  data/standards/thermoTables/NASA-TP-2002-211556/<name>.dat, one species per
#  file.  Left out, each LISTED in the home's INDEX with its reason, never
#  dropped in silence:
#    * a species components/ already holds (one home per species: the
#      curated record wins; moving it is a separate decision -- taken for the
#      34 radicals on 2026-11-21, DEV.md 4c C458: a radical is NOT a
#      component, so they left components/ and are written here);
#  THE ROLE IS DECIDED FROM THE FORMULA (C458 slice 2, `role_of` below):
#  `gasOnly` for a free radical (odd total electron count), a free atom and a
#  short listed set of biradicals; `gasData` for every closed-shell molecule
#  (ideal-gas data, NO liquid model).  The engine keeps a gasOnly species in
#  the vapour in any phase split and refuses a state with no vapour to hold it
#  (ThermoPackage::refuseGasOnlyWithoutVapour); it refuses a gasData species
#  by name wherever a liquid property is asked (Component::refuseNoLiquidModel).
#  `retag` re-applies the decision to the records on disk, `retag --check`
#  (run by bin/curate/check_gas_only.py) fails on any record that disagrees.
#    * an entry whose own sources name Burcat (the NonCommercial compilation
#      CLAUDE.md 7 rules out as a value's origin; whether a NASA reprint frees
#      it is RESERVED for Vitor);
#    * condensed phases and ions (slice 1 is the gas-phase radical/molecule
#      set a mechanism needs; ions need the charge grammar);
#    * a name the case grammar cannot carry (characters other than letters,
#      digits, the comma NASA writes before an isomer label and a hyphen inside
#      that label);
#    * an entry checked() refuses (the report disagreeing with itself).
TABLE_HOME = os.path.join(ROOT, "data", "standards", "thermoTables", "NASA-TP-2002-211556")
_ELEM = re.compile(r'([A-Z][A-Za-z]?)\s*(-?\d+\.\d\d)')

#  Atomic numbers of every element the table holds (D = deuterium, Z = 1).
_Z = {"Xe": 54, "H": 1, "D": 1, "He": 2, "Li": 3, "Be": 4, "B": 5, "C": 6, "N": 7, "O": 8,
      "F": 9, "Ne": 10, "Na": 11, "Mg": 12, "Al": 13, "Si": 14, "P": 15, "S": 16,
      "Cl": 17, "Ar": 18, "K": 19, "Ca": 20, "Sc": 21, "Ti": 22, "V": 23,
      "Cr": 24, "Mn": 25, "Fe": 26, "Co": 27, "Ni": 28, "Cu": 29, "Zn": 30,
      "Ga": 31, "Ge": 32, "Br": 35, "Kr": 36, "Rb": 37, "Sr": 38, "Zr": 40,
      "Nb": 41, "Mo": 42, "Ag": 47, "Cd": 48, "In": 49, "Sn": 50, "I": 53,
      "Cs": 55, "Ba": 56, "Ta": 73, "W": 74, "Hg": 80, "Pb": 82, "Rn": 86,
      "U": 92}
_NOBLE = {"He", "Ne", "Ar", "Kr", "Xe", "Rn"}
#  EVEN-ELECTRON BIRADICALS (and one transient, SO) held gas-only, each with its reason.  The
#  electron count alone calls them closed-shell; their ground state is a
#  triplet, so they are as reactive as a radical and no liquid exists for
#  them at a process unit.  S2 and O2 are also triplets but are STABLE
#  molecules (S2 condenses to S8; O2 is a catalogue component), so they are
#  not listed.  Keyed by the table's formula.
BIRADICALS = {
    "CH2": "methylene, triplet ground state",
    "NH":  "imidogen, triplet ground state",
    "ND":  "deuterated imidogen, triplet ground state",
    "NF":  "fluoronitrene, triplet ground state",
    "PH":  "phosphinidene, triplet ground state",
    #  not a biradical by the book but the same case: an even-electron TRANSIENT
    #  with no condensed phase -- sulfur monoxide (triplet ground state)
    #  disproportionates to S and SO2 when it is condensed, so a liquid of it
    #  does not exist for a process unit to hold (S2 and O2 are stable, SO is not)
    "SO":  "sulfur monoxide, triplet ground state, a transient that disproportionates when condensed",
}


#  ODD-ELECTRON MOLECULES THAT ARE STABLE AND HAVE A LIQUID at a process
#  unit: the parity rule would call them radicals, and a flash would then
#  refuse them wrongly.  Each with its reason; keyed by formula.
STABLE_ODD = {
    "ClO2": "chlorine dioxide, a liquid below 284 K",
}
#  Metals: a free metal ATOM is not "gas-only" (liquid and solid metals exist:
#  Hg, Na, K, Zn, Cd, Cs, Pb, ...), and a compound of a d-block or actinide metal
#  with an odd electron count (FeCl3, TiCl3, CuF2, VO2, NbO2, UF3, UF5, VCl4) is a
#  stable paramagnetic halide or oxide with condensed phases, not a radical.  Both
#  go `gasData`: no liquid model, refused by name where a liquid is asked.
_NONMETAL = {"H", "D", "B", "C", "N", "O", "F", "Si", "P", "S", "Cl", "Ge", "Br", "I",
             "He", "Ne", "Ar", "Kr", "Xe", "Rn"}
_TRANSITION = {"Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn", "Zr", "Nb", "Mo",
               "Ag", "Cd", "Ta", "W", "Hg", "U"}


def role_of(formula):
    """`gasOnly` or `gasData`, decided from the formula alone (and why)."""
    parts = re.findall(r"([A-Z][a-z]?)(\d*)", formula)
    if "".join(a + b for a, b in parts) != formula:
        raise SystemExit("role_of: cannot parse formula " + formula)
    count = {}
    for el, k in parts:
        if el not in _Z:
            raise SystemExit("role_of: no atomic number for " + el + " in " + formula)
        count[el] = count.get(el, 0) + (int(k) if k else 1)
    electrons = sum(_Z[el] * k for el, k in count.items())
    if formula in STABLE_ODD:
        return "gasData", "stable odd-electron molecule: " + STABLE_ODD[formula]
    if len(count) == 1 and sum(count.values()) == 1 and next(iter(count)) not in _NOBLE:
        if next(iter(count)) not in _NONMETAL:
            return "gasData", "free metal atom: a liquid or solid metal exists, no liquid model here"
        return "gasOnly", "free atom"
    if electrons % 2 == 1 and set(count) & _TRANSITION:
        return "gasData", "odd-electron d-block/actinide compound: stable, has condensed phases (not a radical)"
    if electrons % 2 == 1:
        return "gasOnly", "free radical (odd electron count %d)" % electrons
    if formula in BIRADICALS:
        return "gasOnly", "listed (biradical or transient): " + BIRADICALS[formula]
    return "gasData", "closed-shell molecule (or noble gas): ideal-gas data only, no liquid model"


def role_line(formula):
    role, why = role_of(formula)
    return "role           %s;%s// %s" % (role, " " * max(1, 14 - len(role)), why)


def cmd_retag(check):
    """Apply role_of to every record of the home (or, with --check, only
    report the records that disagree)."""
    changed, seen, gas = [], 0, 0
    for fn in sorted(os.listdir(TABLE_HOME)):
        if not fn.endswith(".dat"):
            continue
        p = os.path.join(TABLE_HOME, fn)
        t = open(p).read()
        m = re.search(r"(?m)^formula\s+(\S+);", t)
        if not m:
            raise SystemExit(fn + ": no formula line")
        seen += 1
        gas += role_of(m.group(1))[0] == "gasOnly"
        want = role_line(m.group(1))
        have = re.search(r"(?m)^role\s.*$", t)
        if have and have.group(0).strip() == want.strip():
            continue
        changed.append(fn)
        if not check:
            t = (t.replace(have.group(0), want) if have
                 else re.sub(r"(?m)^(MW\s.*\n)", lambda mm: mm.group(1) + want + "\n", t, 1))
            open(p, "w").write(t)
    print("nasa_tp2002_to_choupo retag: %d record(s), %d gasOnly, %d gasData, %d %s"
          % (seen, gas, seen - gas, len(changed), "disagree" if check else "rewritten"))
    for fn in changed[:10]:
        print("  " + fn)
    return 1 if (check and changed) else 0


def _composition(rec2):
    """Element counts from the record line (NASA writes AL, CL, BR...)."""
    body = rec2[:rec2.rfind(" 0 ")] if " 0 " in rec2 else rec2
    out = []
    for el, n in _ELEM.findall(body.split(None, 2)[2] if len(body.split(None, 2)) > 2 else body):
        v = float(n)
        if v == 0.0:
            continue
        sym = el[0] + el[1:].lower()
        out.append((sym, v))
    return out


def _formula(comp):
    f = ""
    for sym, v in comp:
        if abs(v - round(v)) > 1e-9:
            return None
        k = int(round(v))
        f += sym + ("" if k == 1 else str(k))
    return f


def _safe(name):
    """The component word: NASA's isomer label after a comma becomes a suffix
    (`C3H7,i-propyl` -> `C3H7_ipropyl`); the NASA name itself is kept in
    `nasaEntry`."""
    return name.replace(",", "_").replace("-", "")


_CONDENSED_OR_SYNTHETIC = re.compile(r"(?m)^\s*referenceState\s+pure(?:Solid|Liquid)\s*;|^CAS\s+00-00-0\s*;")


def not_a_gas_home(text):
    """A components/ record of the same formula is NOT a second home for a
    gas species when it is a condensed phase (`referenceState pureSolid` or
    `pureLiquid`: graphite for C, silica for SiO2) or a synthetic stand-in
    (CAS 00-00-0: compB, compC).  C(g) and C(gr) are two species, which the
    report itself lists apart; found when the C458 move of atomic carbon
    out of components/ was refused by graphite's formula (2026-11-21).
    check_thermo_tables arm (c) imports this function: one rule, two readers."""
    return bool(_CONDENSED_OR_SYNTHETIC.search(text))


def cmd_table():
    lines = report_lines()
    ad, b1 = parse(lines)
    page = page_of(lines)
    comp_dir = os.path.join(ROOT, "data", "standards", "components")
    have = {f[:-4] for f in [p.name for p in catalogue.paths()] if f.endswith(".dat")}
    #  a curated record already transcribed from this report names its entry
    have_entries = set()
    for f in [p.name for p in catalogue.paths()]:
        if f.endswith(".dat"):
            t = open(os.path.join(comp_dir, f), errors="ignore").read()
            m = _ENTRY.search(t)
            if m and "TP-2002-211556" in t:
                have_entries.add(m.group(1))
    #  ...and by FORMULA: ethylene.dat is C2H4 under its common name, so a
    #  table record C2H4 would be a second home for one molecule.  Any
    #  formula components/ already carries is left out and named (isomers
    #  included -- telling cyclopropane from propylene is a curator's call).
    by_formula = {}
    for f in [p.name for p in catalogue.paths()]:
        if f.endswith(".dat"):
            m = re.search(r"(?m)^formula\s+([A-Za-z0-9]+)\s*;", open(os.path.join(comp_dir, f), errors="ignore").read())
            if m:
                t = open(os.path.join(comp_dir, f), errors="ignore").read()
                if not_a_gas_home(t):
                    continue
                me = _ENTRY.search(t) if "TP-2002-211556" in t else None
                by_formula.setdefault(m.group(1), []).append((f[:-4], me.group(1) if me else None))
    os.makedirs(TABLE_HOME, exist_ok=True)
    written, left = [], []
    for name, e in ad.items():
        rec2 = lines[e["line"] + 1]
        phase = _REC2.match(rec2).group(4)
        comp = _composition(rec2)
        why = None
        if phase != "0":
            why = "condensed phase (slice 1 is the gas set)"
        elif any(sym == "E" for sym, _ in comp) or name.endswith(("+", "-")):
            why = "ion (needs the charge grammar)"
        elif not re.fullmatch(r"[A-Za-z0-9]+(,[A-Za-z0-9-]+)?", name):
            why = "name not expressible as a component word"
        elif name in have_entries or _safe(name) in have:
            why = "components/ already holds it (one home per species)"
        elif "burcat" in e["refs"].lower():
            why = "its sources name Burcat (RESERVED for Vitor: NonCommercial compilation)"
        if why is None:
            formula = _formula(comp)
            if not formula:
                why = "non-integer element count (a lumped or averaged entry)"
            elif formula in by_formula:
                #  An isomer NASA labels (`C3H7,i-propyl`) is a different species
                #  from a NASA-sourced record of another label (components/C3H7
                #  is `C3H7,n-propyl`); against a common-name record (propylene)
                #  the identity is a curator's call.
                others = by_formula[formula]
                distinct = "," in name and all(ent and ent != name for _, ent in others)
                if not distinct:
                    why = ("components/ holds the formula %s as %s (one home per species; "
                           "an isomer is a curator's call)"
                           % (formula, ", ".join(sorted(n for n, _ in others))))
        if why is None:
            try:
                c = checked(name, ad, b1, page)
            except SystemExit as ex:
                why = "refused by the report's own check: " + str(ex).split("REFUSED -- ")[-1][:120]
        if why:
            left.append((name, why))
            continue
        L, prov = block(name, c)
        safe = _safe(name)
        head = [
            "/*--------------------------------*- Choupo -*-----------------------*\\",
            f"  Species {safe} (NASA/TP-2002-211556 appendix D entry \"{name}\"):",
            "  ideal-gas formation data and heat capacity transcribed by machine with",
            "  bin/curate/nasa_tp2002_to_choupo.py table, which holds H and S at",
            "  298.15 K recomputed from the printed coefficients to the printed",
            "  values.  Not read back against the page by a curator.",
            f"  The report's own description and sources: {e['refs']}",
            "\\*---------------------------------------------------------------------------*/",
            f"name           {safe};",
            f"formula        {formula};",
            "CAS            n/a;",
            f"MW             {e['MW']:.7g};       // kg/kmol, appendix D record line",
            role_line(formula),
            "tags           ( gasPhase thermoTable );",
            f"nasaEntry      \"{name}\";",
            "reviewStatus   interim;",
            "reviewReason   \"transcribed by machine from NASA/TP-2002-211556 into the thermoTables home and checked against the report itself; not yet read back against the page by a curator\";",
        ]
        text = "\n".join(head + L + [""] + provenance_block(prov)) + "\n"
        with open(os.path.join(TABLE_HOME, safe + ".dat"), "w") as fh:
            fh.write(text)
        written.append(safe)
    idx = ["# NASA/TP-2002-211556 in Choupo's thermoTables home -- generated by",
           "# bin/curate/nasa_tp2002_to_choupo.py table; do not edit by hand.",
           f"# {len(written)} species written; {len(left)} entries left out, each with its reason.",
           "", "## written", ""] + [f"- {w}" for w in sorted(written)] + \
          ["", "## left out", ""] + [f"- `{n}`: {w}" for n, w in sorted(left)]
    with open(os.path.join(TABLE_HOME, "INDEX.md"), "w") as fh:
        fh.write("\n".join(idx) + "\n")
    print(f"nasa_tp2002_to_choupo table: {len(written)} species written to "
          f"{os.path.relpath(TABLE_HOME, ROOT)}/, {len(left)} left out (INDEX.md names each with its reason)")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--fetch", action="store_true", help="download the report into thirdParty/nasa-tp2002/")
    ap.add_argument("cmd", nargs="?", choices=["block", "verify", "table", "retag"])
    ap.add_argument("--check", action="store_true", help="retag: report disagreements, write nothing")
    ap.add_argument("names", nargs="*")
    a = ap.parse_args()
    if a.fetch:
        os.makedirs(HOME, exist_ok=True)
        urllib.request.urlretrieve(URL, PDF)
        print(f"fetched {URL} -> {os.path.relpath(PDF, ROOT)}")
    if a.cmd == "block":
        cmd_block(a.names)
    elif a.cmd == "verify":
        return cmd_verify()
    elif a.cmd == "table":
        return cmd_table()
    elif a.cmd == "retag":
        return cmd_retag(a.check)
    return 0


if __name__ == "__main__":
    sys.exit(main())
