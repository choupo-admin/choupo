#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""compare_coldchem.py -- second and third readers of the Pitzer set Toner2017
(low-T design, slice L2a; review S2-2, S2-3).

  Reader 2: the set's records against ColdChem.dat (Toner & Catling's own PHREEQC
            database) term by term: every Pitzer number of the set is compared
            with ColdChem rounded to the 7 printed digits; each difference is
            printed (an exact rounding tie of ColdChem's 9 digits is named TIE).
  Reader 3 (F1, Table 1): a PHREEQC database is WRITTEN FROM THE RECORDS (the
            fields the engine reads: `parameters`/`value` and the deviation
            series), PHREEQC is run on Toner 2017b Table 1's solution (Na, K, Ca,
            Mg 1 mol/kg; Cl, SO4 2 mol/kg) at 298.15, 273.15, 248.15, 223.15 K and
            a_w and the six gamma are compared with the page at S2-2's tolerance:
            every printed digit at 298.15 K (F1 a); below it the page is a named
            comparison, not a gate (F1 c: Toner's Tables 1-2 come from another
            iteration of the fit than Tables 8-11).  ColdChem itself is run beside it for reference.
PHREEQC is a CHECK here, never an origin.  Usage:
    bin/curate/compare_coldchem.py [--coldchem PATH] [--phreeqc EXE]
Exit 0 when reader 2 finds no difference other than ties, the records-database
agrees with ColdChem.dat to TIGHT, and F1 holds; 1 on a transcription defect;
2 when F1 (a), the page at 298.15 K, fails (the run says whether ColdChem fails too).
"""
import argparse, math, os, pathlib, re, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
SET = ROOT / "data/standards/parameters/Pitzer/Toner2017"
TIGHT = 2e-5
WORDS = ["invT", "lnT", "T", "T2", "invT2"]          # eq 32 order a1..a5
PHQ_ION = {"Na": "Na+", "K": "K+", "Ca": "Ca+2", "Mg": "Mg+2", "Cl": "Cl-", "SO4": "SO4-2"}

# Toner & Catling 2017b, Table 1 (p. C): a_w and gamma of an arbitrary solution
TABLE1_T = [298.15, 273.15, 248.15, 223.15]
TABLE1 = {
    "H2O":  ["0.8695", "0.8682", "0.8786", "0.8960"],
    "Na+":  ["0.5495", "0.4665", "0.3225", "0.1811"],
    "K+":   ["0.2767", "0.2359", "0.1694", "0.1126"],
    "Ca+2": ["0.0530", "0.0579", "0.0479", "0.0365"],
    "Mg+2": ["0.2170", "0.2531", "0.2491", "0.2109"],
    "Cl-":  ["1.5406", "1.6035", "1.5577", "1.3459"],
    "SO4-2": ["0.0198", "0.0197", "0.0151", "0.0108"],
}


def strip_comments(t):
    t = re.sub(r"/\*.*?\*/", "", t, flags=re.S)
    return re.sub(r"//[^\n]*", "", t)


def series(block):
    """[a1..a5] from a list of { basis w; coefficient c; } (missing word -> 0)."""
    got = dict(re.findall(r"basis\s+(\w+)\s*;\s*coefficient\s+([-+0-9.eE]+)\s*;", block))
    for w in got:
        if w not in WORDS:
            sys.exit(f"compare_coldchem: basis '{w}' is not an eq-32 word")
    return [float(got.get(w, 0.0)) for w in WORDS]


def scalar(t, key):
    m = re.search(rf"\b{key}\s+([-+0-9.eE]+)\s*;", t)
    return float(m.group(1)) if m else None


def read_set():
    rows = {}   # (kind, ions tuple) -> [a0..a5]; pairs keyed by quantity
    alphas = {}
    for f in sorted((SET / "pairs").glob("*.dat")):
        t = strip_comments(f.read_text(encoding="utf-8"))
        c, a = re.search(r"pair\s*\{\s*cation\s+(\w+);\s*anion\s+(\w+);", t).groups()
        par = re.search(r"\nparameters\s*\{(.*?)\}", t, re.S).group(1)
        ts = re.search(r"\ntemperatureSeries\s*\{(.*)\}\s*\nsource", t, re.S).group(1)
        for q in ("beta0", "beta1", "beta2", "Cphi"):
            m = re.search(rf"\b{q}\s*\((.*?)\);", ts, re.S)
            rows[(q, (c, a))] = [scalar(par, q)] + (series(m.group(1)) if m else [0.0] * 5)
        alphas[(c, a)] = (scalar(par, "alpha1"), scalar(par, "alpha2"))
    for kind in ("theta", "psi"):
        for f in sorted((SET / kind).glob("*.dat")):
            t = strip_comments(f.read_text(encoding="utf-8"))
            ions = tuple(re.search(rf"\n{l}\s+(\w+);", t).group(1) for l in "abc"[:2 if kind == "theta" else 3])
            ts = re.search(r"\ntemperatureSeries\s*\((.*?)\n\);", t, re.S).group(1)
            rows[(kind, ions)] = [scalar(t, "value")] + series(ts)
    t = strip_comments((SET / "set.dat").read_text(encoding="utf-8"))
    ap = re.search(r"aPhi\s*\{(.*?)\n\}", t, re.S).group(1)
    aphi = [scalar(ap, "value")] + series(ap)
    return rows, alphas, aphi


def ion_of(s):
    return re.sub(r"[+-]\d*$", "", s)


def read_coldchem(path):
    cc, blk = {}, None
    qmap = {"-B0": "beta0", "-B1": "beta1", "-B2": "beta2", "-C0": "Cphi"}
    for line in open(path, encoding="latin-1"):
        tok = line.split()
        if not tok or tok[0].startswith("#"):
            continue
        if tok[0].startswith("-") and not re.match(r"-?\d", tok[0]):
            blk = tok[0]
            continue
        if re.match(r"^[A-Z_]+$", tok[0]) and blk is not None and not tok[0].endswith(("+", "-")):
            blk = None
        if blk in qmap:
            cc[(qmap[blk], (ion_of(tok[0]), ion_of(tok[1])))] = [float(x) for x in tok[2:8]]
        elif blk == "-THETA":
            cc[("theta", tuple(sorted((ion_of(tok[0]), ion_of(tok[1])))))] = [float(x) for x in tok[2:8]]
        elif blk == "-PSI":
            cc[("psi", (ion_of(tok[0]), ion_of(tok[1]), ion_of(tok[2])))] = [float(x) for x in tok[3:9]]
        elif blk == "-APHI":
            cc["aphi"] = [float(x) for x in tok[:6]]
    return cc


def cc_key(k):
    kind, ions = k
    if kind == "theta":
        return ("theta", tuple(sorted(ions)))
    if kind == "psi":   # Choupo: like, like, opposite; ColdChem: same, or (anion, anion, cation)
        return ("psi", ions)
    return k


def reader2(rows, aphi, cc):
    n, diffs, ties = 0, [], 0
    items = list(rows.items()) + [("aphi", aphi)]
    for k, v in items:
        c = cc.get(k if k == "aphi" else cc_key(k))
        if c is None:
            diffs.append(f"  {k}: not in ColdChem")
            continue
        for i, (p, q) in enumerate(zip(v, c)):
            n += 1
            if f"{p:.6e}" == f"{q:.6e}":
                continue
            # ColdChem's 9 digits on an exact half of the 7th: the page rounds away from zero
            m = abs(q) / 10 ** math.floor(math.log10(abs(q)))
            if abs(round(m * 1e6) - m * 1e6) == 0.5 or abs(abs(m * 1e6 - math.floor(m * 1e6)) - 0.5) < 1e-6:
                if abs(p - q) <= 0.51e-6 * 10 ** math.floor(math.log10(abs(q))):
                    ties += 1
                    print(f"  TIE {k} a{i}: record {p:.6e}  ColdChem {q:.8e} (rounding tie)")
                    continue
            diffs.append(f"  {k} a{i}: record {p:.6e}  ColdChem {q:.8e}")
    print(f"reader 2: {n} numbers compared with ColdChem; {len(diffs)} difference(s) beyond"
          f" the 7th digit, {ties} rounding tie(s)")
    for d in diffs:
        print(d)
    return len(diffs)


def fmt_row(v):
    return "\t".join(f"{x:.6e}" for x in v)


def database_from_records(cc_path, rows, alphas, aphi):
    """ColdChem.dat with its PITZER block replaced by the records' values."""
    text = open(cc_path, encoding="latin-1").read()
    lines = ["PITZER", "-MacInnes   false", "-use_etheta true", "-redox      false"]
    for q, kw in (("beta0", "-B0"), ("beta1", "-B1"), ("beta2", "-B2"), ("Cphi", "-C0")):
        lines.append(kw)
        for (qq, ions), v in rows.items():
            if qq == q:
                lines.append(f"{PHQ_ION[ions[0]]}\t{PHQ_ION[ions[1]]}\t{fmt_row(v)}")
    lines.append("-ALPHAS")
    for (c, a), (a1, a2) in alphas.items():
        lines.append(f"{PHQ_ION[c]}\t{PHQ_ION[a]}\t{a1}\t{a2}")
    lines.append("-THETA")
    for (k, ions), v in rows.items():
        if k == "theta":
            lines.append(f"{PHQ_ION[ions[0]]}\t{PHQ_ION[ions[1]]}\t{fmt_row(v)}")
    lines.append("-PSI")
    for (k, ions), v in rows.items():
        if k == "psi":
            lines.append("\t".join(PHQ_ION[i] for i in ions) + "\t" + fmt_row(v))
    lines.append("-APHI")
    lines.append(fmt_row(aphi))
    blk = "\n".join(lines) + "\n"
    i = text.index("PITZER")
    j = text.index("-APHI", i)
    j = text.find("\n", text.index("\n", j) + 1)     # the -APHI line and its values
    return text[:i] + blk + ("" if j < 0 else text[j + 1:])


def run_phreeqc(exe, db, tmp):
    inp = ["SELECTED_OUTPUT", " -file " + str(tmp / "sel.txt"), " -reset false", " -high_precision true",
           "USER_PUNCH", " -headings T aw gNa gK gCa gMg gCl gSO4",
           " 10 PUNCH TC+273.15, ACT(\"H2O\"), GAMMA(\"Na+\"), GAMMA(\"K+\"),"
           " GAMMA(\"Ca+2\"), GAMMA(\"Mg+2\"), GAMMA(\"Cl-\"), GAMMA(\"SO4-2\")"]
    for n, T in enumerate(TABLE1_T, 1):
        inp += [f"SOLUTION {n}", f" temp {T - 273.15:.2f}", " units mol/kgw",
                " Na 1", " K 1", " Ca 1", " Mg 1", " Cl 2", " S(6) 2", "END"]
    (tmp / "in.phr").write_text("\n".join(inp) + "\n")
    r = subprocess.run([exe, str(tmp / "in.phr"), str(tmp / "out.phr"), str(db)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("compare_coldchem: phreeqc failed:\n" + r.stdout[-2000:] + r.stderr[-2000:])
    out = []
    for line in (tmp / "sel.txt").read_text().splitlines()[1:]:
        out.append([float(x) for x in line.split()])
    return out


def reader3(res, label):
    names = ["H2O", "Na+", "K+", "Ca+2", "Mg+2", "Cl-", "SO4-2"]
    worst, fails, below = 0.0, [], []
    print(f"reader 3 ({label}): Table 1 against PHREEQC, in units of the last printed digit")
    print("  species   " + "".join(f"{T:>10.2f}" for T in TABLE1_T))
    for j, s in enumerate(names):
        cells = []
        for i, T in enumerate(TABLE1_T):
            page = TABLE1[s][i]
            ulp = 10.0 ** -len(page.split(".")[1])
            d = (res[i][1 + j] - float(page)) / ulp
            cells.append(f"{d:+10.2f}")
            if abs(d) > 0.5:
                (fails if i == 0 else below).append(
                    f"{s} at {T} K: page {page}, PHREEQC {res[i][1 + j]:.6g} ({d:+.2f} digit)")
        print(f"  {s:<8}" + "".join(cells))
    print("  F1 (a) at 298.15 K, every printed digit: "
          + ("PASS" if not fails else "FAIL: " + "; ".join(fails)))
    print(f"  F1 (c) below 298.15 K, NAMED COMPARISON, not a gate ({len(below)} cell(s) beyond half a digit): "
          + "; ".join(below))
    return len(fails)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--coldchem", default="/usr/local/share/doc/phreeqc/database/ColdChem.dat")
    ap.add_argument("--phreeqc", default="phreeqc")
    ap.add_argument("--engine", help="run directory of lowT01_toner_check: its four"
                    " toner_table1_<T>K.csv are compared with the records-database PHREEQC run")
    a = ap.parse_args()
    rows, alphas, aphi = read_set()
    print(f"Toner2017 set: {len(rows)} rows x 6 = {6 * len(rows)} numbers, {2 * len(alphas)} alphas, A_phi 6")
    cc = read_coldchem(a.coldchem)
    bad = reader2(rows, aphi, cc)
    with tempfile.TemporaryDirectory() as td:
        tmp = pathlib.Path(td)
        db = tmp / "toner_records.dat"
        db.write_text(database_from_records(a.coldchem, rows, alphas, aphi), encoding="latin-1")
        mine = run_phreeqc(a.phreeqc, db, tmp)
        ref = run_phreeqc(a.phreeqc, pathlib.Path(a.coldchem), tmp)
    f1 = reader3(mine, "database written from the records")
    f1ref = reader3(ref, "ColdChem.dat, for reference")
    worst = max(abs(m - r) for rm, rr in zip(mine, ref) for m, r in zip(rm[1:], rr[1:]))
    # the records carry 7 digits, ColdChem 9: S2-2 measured ~1e-5 from that rounding alone
    tight = worst <= TIGHT
    print(f"records-database vs ColdChem.dat: max |difference| in a_w and gamma {worst:.2e}"
          f" ({'PASS' if tight else 'FAIL'} at {TIGHT:.0e}: transcription"
          f" {'does not move' if tight else 'MOVES'} the PHREEQC answer)")
    if a.engine:
        cols = ["Na", "K", "Ca", "Mg", "Cl", "SO4"]
        ew = 0.0
        for i, T in enumerate(TABLE1_T):
            f = pathlib.Path(a.engine) / f"toner_table1_{int(T)}K.csv"
            g = {r.split(",")[0]: float(r.split(",")[3]) for r in f.read_text().splitlines()[1:]}
            dev = [g[c] / mine[i][2 + j] - 1.0 for j, c in enumerate(cols)]
            ew = max(ew, max(abs(x) for x in dev))
            exp = pathlib.Path(a.engine) / "expected"
            if exp.exists():
                aw = [float(l.split()[3]) for l in exp.read_text().splitlines()
                      if l.startswith("diag") and l.split()[1] == f"toner_table1_{int(T)}K"
                      and l.split()[2] == "aw"]
                if aw:
                    daw = aw[0] / mine[i][1] - 1.0
                    ew = max(ew, abs(daw))
                    print(f"  engine/PHREEQC(records) - 1 at {T} K: a_w {daw:+.1e}")
            print(f"  engine/PHREEQC(records) - 1 at {T} K: "
                  + " ".join(f"{c} {x:+.1e}" for c, x in zip(cols, dev)))
        print(f"engine vs PHREEQC on the records: max relative difference {ew:.1e} (gamma <= 5e-8; a_w ~2.3e-6 is"
              " the water record's MW 18.015 against PHREEQC's 18.0153: 1.7e-5 x |ln a_w| = 2.3e-6)")
    if bad or not tight:
        return 1
    if f1:
        print(f"F1 (a) against the PAGE at 298.15 K: {f1} cell(s) outside half a digit"
              + (f"; ColdChem.dat itself misses {f1ref} -- not a transcription defect"
                 if f1ref else ""))
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
