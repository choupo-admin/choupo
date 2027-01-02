#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_usgs_pitzer_set -- the proof that the Pitzer set UsgsPitzer2025 is the
USGS file, read three ways.

WHY.  The set is a TRANSLATION: the file's six-coefficient temperature function,
its alpha rule, its -C0, its A_phi (computed by its program, not printed), its
solids' -analytical_expression, van't Hoff lines and OH- reactions, each mapped
onto what the engine evaluates.  A wrong basis word, an alpha1 of 2 on a 2-2
pair, a kcal read as kJ, a solid moved to H+ with the wrong sign: none of these
moves a closure and each moves a solubility.  So the engine's numbers are held to
numbers this script computes ITSELF from the file's text, never from the records.

WHAT IT CHECKS (exit 0 only if every leg holds):
  (0) the records ARE the file: usgs_pitzer_set.py regenerates them from it and
      finds no difference (the file's sha256 is checked first);
  (1) every one of the set's pairs, priced alone by PitzerHMW(set) (the probe
      test/usgs_pitzer_set_probe.cpp), against the Pitzer single-salt equations
      written here (Pitzer 1991 forms, the file's rows parsed here, the program's
      alpha rule), with the ENGINE's A_phi(T): ln gamma+- and phi to 1e-10 at
      0, 25, 50, 75, 100, 150, 200 C and 0.1, 1, 3 mol/kg -- the parameters and
      their temperature functions, exactly;
  (2) the same with the PROGRAM's A_phi (Bradley-Pitzer dielectric and its water
      density, re-implemented here from utilities.cpp): the cost of the A_phi fit.
      Its residual is at most 1.2e-5 in A; ln gamma+- moves by |z+z-| dA (sqrt I/
      (1 + b sqrt I) + (2/b) ln(1 + b sqrt I)), at most 4 x 1.2e-5 x 4.1 = 2e-4 for a
      2-2 salt at 3 mol/kg (I = 12), and phi by less: limits 2e-4 and 5e-5, 0-100 C;
  (3) every solid's log10 K(T) through the engine's conversion against the file's
      own expression (analytic, or the program's van't Hoff with its R and 4.184
      J/cal, OH- moved to H+ with the file's water constant) to 1e-9, 0-200 C;
  (4) and (5) if PHREEQC is on the PATH (a third reader, the program itself, run on the
      USGS file unchanged): ln gamma+- and phi of seven salts and log K of five
      solids, 25-100 C, to the tolerance printed.  Absent, the leg is SKIPPED
      and said so; legs 0-3 still decide.
Usage: bin/curate/check_usgs_pitzer_set.py [--pitzer FILE] [--phreeqc EXE]
FILE defaults to the USGS file installed with PHREEQC 3.8.6
(/usr/local/share/doc/phreeqc/database/pitzer.dat) or the fetch cache
(~/.cache/choupo/usgs-phreeqc/pitzer.dat); with neither it exits 2 and judges
nothing (bin/curate/usgs_pitzer_set.py --fetch DIR provides it).
"""
import argparse, math, os, pathlib, re, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin/curate"))
import usgs_pitzer_set as gen          # noqa: E402  (leg 0 and the program's A_phi)

LIB = ROOT / "build/linux64Gcc"
SET = ROOT / "data/standards/parameters/Pitzer/UsgsPitzer2025"
DEFAULTS = [pathlib.Path("/usr/local/share/doc/phreeqc/database/pitzer.dat"),
            pathlib.Path.home() / ".cache/choupo/usgs-phreeqc/pitzer.dat"]
TS = [273.15, 298.15, 323.15, 348.15, 373.15, 423.15, 473.15]
MS = [0.1, 1.0, 3.0]
TR = 298.15

CHG = {"H+": 1, "Li+": 1, "Na+": 1, "K+": 1, "Mg+2": 2, "Ca+2": 2, "Sr+2": 2, "Ba+2": 2,
       "Cl-": -1, "Br-": -1, "OH-": -1, "HSO4-": -1, "SO4-2": -2}


# ---- the file, read here ----------------------------------------------------------
def rows_of(path):
    txt = pathlib.Path(path).read_bytes().decode("latin-1").splitlines()
    i = txt.index("PITZER")
    pz = {}
    typ = None
    for ln in txt[i + 1:]:
        if re.match(r"^[A-Z_]+\s*$", ln):
            break
        s = ln.split("#")[0].split()
        if not s:
            continue
        if s[0].startswith("-"):
            typ = s[0][1:].upper()
            continue
        if typ in ("B0", "B1", "B2", "C0"):
            a, b = s[0], s[1]
            if a in CHG and b in CHG:
                c = [float(x) for x in s[2:]] + [0.0] * (8 - len(s))
                key = (a, b) if CHG[a] > 0 else (b, a)
                pz[(typ,) + key] = c[:6]
    return txt, pz


def P(c, T):
    """pitzer.cpp calc_pitz_param."""
    return (c[0] + c[1] * (1 / T - 1 / TR) + c[2] * math.log(T / TR) + c[3] * (T - TR)
            + c[4] * (T * T - TR * TR) + c[5] * (1 / (T * T) - 1 / (TR * TR)))


def single_salt(pz, cat, an, T, m_c, A):
    """ln gamma+- and phi of the salt (Pitzer 1991, ch. 3), the program's alphas."""
    zc, za = CHG[cat], -CHG[an]
    nu_c, nu_a = za, zc                         # per formula unit (charges reduced below)
    g = math.gcd(nu_c, nu_a)
    nu_c, nu_a = nu_c // g, nu_a // g
    nu = nu_c + nu_a
    m = m_c / nu_c                              # salt molality
    I = 0.5 * (nu_c * m * zc * zc + nu_a * m * za * za)
    sq = math.sqrt(I)
    b0, b1, b2, cp = (P(pz.get((q, cat, an), [0.0] * 6), T) for q in ("B0", "B1", "B2", "C0"))
    a1 = 1.4 if (zc == 2 and za == 2) else 2.0
    a2 = 12.0
    bb = 1.2
    fphi = -A * sq / (1 + bb * sq)
    fg = -A * (sq / (1 + bb * sq) + 2 / bb * math.log(1 + bb * sq))

    def gfun(x):
        return 2 * (1 - (1 + x) * math.exp(-x)) / (x * x)
    Bphi = b0 + b1 * math.exp(-a1 * sq) + b2 * math.exp(-a2 * sq)
    Bg = 2 * b0 + b1 * (gfun(a1 * sq) + math.exp(-a1 * sq)) + b2 * (gfun(a2 * sq) + math.exp(-a2 * sq))
    zz = zc * za
    k = 2 * nu_c * nu_a / nu
    kc = 2 * (nu_c * nu_a) ** 1.5 / nu
    phi = 1 + zz * fphi + m * k * Bphi + m * m * kc * cp
    lng = zz * fg + m * k * Bg + m * m * 1.5 * kc * cp
    return lng, phi


# ---- the engine, through the probe --------------------------------------------------
def probe(requests):
    cxx = shutil.which("g++") or shutil.which("clang++")
    if not cxx or not (LIB / "libchoupo.so").exists():
        sys.exit("check_usgs_pitzer_set: no compiler or no libchoupo -- build first")
    with tempfile.TemporaryDirectory(prefix="upz_") as td:
        exe = pathlib.Path(td) / "probe"
        r = subprocess.run([cxx, "-std=c++17", "-O1", "-pthread", "-I", "src", "-I", ".",
                            "test/usgs_pitzer_set_probe.cpp", "-L", str(LIB), "-lchoupo",
                            f"-Wl,-rpath,{LIB}", "-o", str(exe)],
                           cwd=ROOT, capture_output=True, text=True, timeout=900)
        if r.returncode:
            sys.exit("check_usgs_pitzer_set: the probe did not compile\n" + r.stderr[-1500:])
        env = dict(os.environ, CHOUPO_HOME=str(ROOT))
        p = subprocess.run([str(exe)], cwd=ROOT, env=env, input="\n".join(requests) + "\n",
                           capture_output=True, text=True, timeout=600)
        if p.returncode:
            sys.exit("check_usgs_pitzer_set: the probe failed\n" + p.stderr[-1500:])
    return p.stdout.splitlines()


def set_pairs():
    out = []
    for f in sorted((SET / "pairs").glob("*.dat")):
        c, a = f.stem.split("-")
        out.append((c, a))
    return out


PHQ = {"H": "H+", "Li": "Li+", "Na": "Na+", "K": "K+", "Mg": "Mg+2", "Ca": "Ca+2",
       "Sr": "Sr+2", "Ba": "Ba+2", "Cl": "Cl-", "Br": "Br-", "OH": "OH-", "HSO4": "HSO4-",
       "SO4": "SO4-2"}


def solid_logk(txt, name, T, water):
    i = txt.index("PHASES")
    j = next(k for k in range(i + 1, len(txt)) if txt[k].strip() == name and not txt[k][0].isspace())
    body = []
    for ln in txt[j + 1:]:
        if ln.strip() and not ln[0].isspace():
            break
        body.append(ln.split("#")[0])
    flat = " ; ".join(body)
    rx = body[0].strip()
    ana = re.search(r"-analytic\w*\s+([^;\n]+)", flat, re.I)
    lk = re.search(r"-?log_k\s+([-+.\deE]+)", flat, re.I)
    dh = re.search(r"-?delta_h\s+([-+.\deE]+)\s*([A-Za-z/]*)", flat, re.I)
    if ana:
        a = [float(x) for x in ana.group(1).split()] + [0.0] * 6
        v = a[0] + a[1] * T + a[2] / T + a[3] * math.log10(T) + a[4] / T ** 2 + a[5] * T ** 2
    else:
        v = float(lk.group(1))
        if dh:
            h = float(dh.group(1)) * (4.184 if dh.group(2).lower().startswith("kcal") else 1.0)
            v -= h / (0.00831470 * math.log(10)) * (1 / T - 1 / TR)
    m = re.search(r"(\d*)\s*OH-", rx.split("=")[1])
    if m:
        n = int(m.group(1) or 1)
        w = water + [0.0] * 6
        v -= n * (w[0] + w[1] * T + w[2] / T + w[3] * math.log10(T) + w[4] / T ** 2 + w[5] * T ** 2)
    return v


def phreeqc_leg(exe, dat):
    salts = [("Na", "Cl", 1.0), ("Na", "Cl", 5.0), ("K", "Cl", 3.0), ("Ca", "Cl", 3.0),
             ("Mg", "Cl", 3.0), ("Na", "SO4", 1.0), ("K", "SO4", 0.5), ("Mg", "SO4", 1.0)]
    temps = [25.0, 50.0, 100.0]
    solids = ["Halite", "Gypsum", "Anhydrite", "Sylvite", "Glauberite"]
    inp = []
    n = 0
    for tc in temps:
        for c, a, mc in salts:
            n += 1
            zc, za = CHG[PHQ[c]], -CHG[PHQ[a]]
            g = math.gcd(zc, za)
            ma = mc * zc / za
            inp.append(f"SOLUTION {n}\n -temp {tc}\n -units mol/kgw\n pH 7 charge\n {c} {mc}\n "
                       f"{'S(6)' if a == 'SO4' else a} {ma}\nEND")
    punch = ["SELECTED_OUTPUT\n -file " + "{OUT}" + "\n -reset false\n -high_precision true\nUSER_PUNCH\n -headings x"]
    body = ["10 PUNCH TC, OSMOTIC"]
    for k, sp in enumerate(PHQ.values()):
        body.append(f"{20 + k} PUNCH LG(\"{sp}\")")
    for k, s in enumerate(solids):
        body.append(f"{100 + k} PUNCH LK_PHASE(\"{s}\")")
    with tempfile.TemporaryDirectory(prefix="upzq_") as td:
        out = pathlib.Path(td) / "sel.txt"
        text = punch[0].replace("{OUT}", str(out)) + "\n" + "\n".join(body) + "\nEND\n"
        # the solutions after the output definition
        text += "\n".join(f"USE solution {i}\nEND" if False else "" for i in [])
        text += "\n".join(inp) + "\n"
        f = pathlib.Path(td) / "in.phr"
        f.write_text(text)
        r = subprocess.run([exe, str(f), str(pathlib.Path(td) / "o.out"), str(dat)],
                           capture_output=True, text=True, timeout=300)
        if r.returncode or not out.exists():
            return None, "phreeqc failed: " + (r.stderr or r.stdout)[-400:]
        lines = out.read_text().split("\n")[1:]
    res = []
    k = 0
    for tc in temps:
        for c, a, mc in salts:
            v = [float(x) for x in lines[k].split()]
            k += 1
            lg = dict(zip(PHQ.keys(), v[2:2 + len(PHQ)]))
            zc, za = CHG[PHQ[c]], -CHG[PHQ[a]]
            g = math.gcd(zc, za)
            nc, na = za // g, zc // g
            lng = (nc * lg[c] + na * lg[a]) / (nc + na) * math.log(10)
            res.append((tc + 273.15, c, a, mc, lng, v[1],
                        dict(zip(solids, v[2 + len(PHQ):]))))
    return res, ""


BRINES = [
    {"Na": 1.22, "K": 0.96, "Mg": 1.50, "Ca": 1.29, "Cl": 7.76},           # NBT-6 (approx.)
    {"Na": 1.86, "K": 0.82, "Mg": 1.54, "Ca": 0.016, "SO4": 0.04, "Cl": 6.43},  # WIPP-A (approx.)
    {"Na": 3.0, "Ca": 0.3, "Cl": 3.5, "SO4": 0.05},
    {"Na": 2.0, "K": 0.5, "Mg": 0.6, "Cl": 3.2, "SO4": 0.4, "Br": 0.1},
]


def mixed_leg(exe, dat):
    temps = [25.0, 60.0, 100.0]
    combos = [("Na", "Cl"), ("Ca", "SO4"), ("K", "Cl"), ("Mg", "Cl", "Cl")]
    inp, n = [], 0
    for tc in temps:
        for b in BRINES:
            n += 1
            # charge-balanced on Cl in the definition, so both readers see the same solution
            body = "".join(f" {'S(6)' if k == 'SO4' else k} {v}\n" for k, v in b.items())
            inp.append(f"SOLUTION {n}\n -temp {tc}\n -units mol/kgw\n pH 7 charge\n{body}END")
    with tempfile.TemporaryDirectory(prefix="upzm_") as td:
        out = pathlib.Path(td) / "sel.txt"
        body = ["10 PUNCH TC, OSMOTIC"] + [f"{20 + k} PUNCH LG(\"{sp}\"), MOL(\"{sp}\")"
                                          for k, sp in enumerate(PHQ.values())]
        text = (f"SELECTED_OUTPUT\n -file {out}\n -reset false\n -high_precision true\n"
                "USER_PUNCH\n" + "\n".join(body) + "\nEND\n" + "\n".join(inp) + "\n")
        f = pathlib.Path(td) / "in.phr"
        f.write_text(text)
        r = subprocess.run([exe, str(f), str(pathlib.Path(td) / "o.out"), str(dat)],
                           capture_output=True, text=True, timeout=300)
        if r.returncode or not out.exists():
            sys.exit("check_usgs_pitzer_set: phreeqc failed on the brines")
        rows = [[float(x) for x in l.split()] for l in out.read_text().split("\n")[1:] if l.strip()]
    reqs, ref = [], []
    for row in rows:
        tc, ph = row[0], row[1]
        lg, mol = {}, {}
        for k, name in enumerate(PHQ):
            lg[name], mol[name] = row[2 + 2 * k] * math.log(10), row[3 + 2 * k]
        ions = [i for i in PHQ if mol[i] > 1e-12]
        # the engine sees PHREEQC's own speciated molalities (H, OH, HSO4 included)
        reqs.append(f"MIX {tc + 273.15} {len(ions)} "
                    + " ".join(f"{i} {CHG[PHQ[i]]} {mol[i]!r}" for i in ions))
        ref.append((ph, lg, ions))
    out = [l.split() for l in probe(reqs) if l.startswith("MIX")]
    worst = {True: 0.0, False: 0.0}          # at 25 C (A_phi exact there) / above
    for (ph, lg, ions), o in zip(ref, out):
        eng = {o[i]: float(o[i + 1]) for i in range(4, len(o), 2)}
        at25 = abs(float(o[1]) - 298.15) < 0.01
        worst[at25] = max(worst[at25], abs(float(o[3]) - ph))
        for c in combos:
            if all(x in ions for x in c):
                worst[at25] = max(worst[at25],
                                  abs(sum(eng[x] for x in c) - sum(lg[x] for x in c)))
    return worst[True], worst[False]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pitzer")
    ap.add_argument("--phreeqc", default=shutil.which("phreeqc") or "")
    a = ap.parse_args()
    path = pathlib.Path(a.pitzer) if a.pitzer else next((p for p in DEFAULTS if p.exists()), None)
    if not path or not path.exists():
        print("check_usgs_pitzer_set: CANNOT JUDGE -- the USGS file is not here; "
              "bin/curate/usgs_pitzer_set.py --fetch ~/.cache/choupo/usgs-phreeqc provides it")
        return 2
    fails = []
    # (0) the records are the file
    files = gen.build(gen.read_file(path))
    diff = [r for r, t in files.items()
            if not (SET / r).exists() or (SET / r).read_text(encoding="utf-8") != t]
    diff += [str(p.relative_to(SET)) for p in SET.rglob("*.dat") if str(p.relative_to(SET)) not in files]
    print(f"(0) records regenerated from {path}: {len(files)} files, {len(diff)} differ")
    if diff:
        fails.append("(0) " + ", ".join(diff[:5]))
    txt, pz = rows_of(path)
    pairs = set_pairs()
    # the engine
    req = [f"APHI {T}" for T in TS]
    states = []
    for c, an in pairs:
        zc, za = CHG[PHQ[c]], -CHG[PHQ[an]]
        g = math.gcd(zc, za)
        nc, na = za // g, zc // g
        for T in TS:
            for m in MS:
                mc = m * nc
                ma = m * na
                states.append((c, an, T, mc))
                req.append(f"STATE {T} {c} {zc} {mc} {an} {-za} {ma}")
    solids = [(name, cat) for name, cat in gen.SOLIDS.items()]
    for _, cat in solids:
        for T in TS:
            req.append(f"LOGK {T} {cat}")
    out = probe(req)
    aphi = {float(l.split()[1]): float(l.split()[2]) for l in out if l.startswith("APHI")}
    eng = {}
    for l in out:
        if l.startswith("STATE"):
            s = l.split()
            eng[(s[2], s[3], round(float(s[1]), 2), float(s[4]))] = (float(s[6]), float(s[8]))
    w1g = w1p = w2g = w2p = 0.0
    for c, an, T, mc in states:
        e = eng[(c, an, round(T, 2), float(f"{mc:.6g}"))]
        h1 = single_salt(pz, PHQ[c], PHQ[an], T, mc, aphi[T])
        w1g, w1p = max(w1g, abs(e[0] - h1[0])), max(w1p, abs(e[1] - h1[1]))
        if T <= 373.15:
            h2 = single_salt(pz, PHQ[c], PHQ[an], T, mc, gen.aphi_program(T))
            w2g, w2p = max(w2g, abs(e[0] - h2[0])), max(w2p, abs(e[1] - h2[1]))
    print(f"(1) {len(pairs)} pairs x {len(TS)} T x {len(MS)} m, engine A_phi: worst |d ln gamma+-| "
          f"{w1g:.1e}, |d phi| {w1p:.1e} (limit 1e-10)")
    if w1g > 1e-10 or w1p > 1e-10:
        fails.append("(1) a pair's parameters or T functions are not the file's")
    print(f"(2) the same with the program's A_phi, 0-100 C: worst |d ln gamma+-| {w2g:.1e}, "
          f"|d phi| {w2p:.1e} (limits 2e-4, 5e-5: the A_phi fit's residual, 1.2e-5)")
    if w2g > 2e-4 or w2p > 5e-5:
        fails.append("(2) the A_phi fit costs more than its residual allows")
    sp = txt[txt.index("SOLUTION_SPECIES"):]
    k = next(i for i, l in enumerate(sp) if l.strip().startswith("H2O = OH- + H+"))
    water = [float(x) for x in sp[k + 1].split()[1:]]
    w3 = 0.0
    lk = {}
    for l in out:
        if l.startswith("LOGK"):
            s = l.split()
            lk[(s[2], round(float(s[1]), 2))] = float(s[3])
    for name, cat in solids:
        for T in TS:
            w3 = max(w3, abs(lk[(cat, round(T, 2))] - solid_logk(txt, name, T, water)))
    print(f"(3) {len(solids)} solids x {len(TS)} T: worst |d log10 K| {w3:.1e} (limit 1e-9)")
    if w3 > 1e-9:
        fails.append("(3) a solid's constant is not the file's")
    # (4) the program itself
    if a.phreeqc and shutil.which(a.phreeqc):
        res, why = phreeqc_leg(a.phreeqc, path)
        if res is None:
            fails.append("(4) " + why)
        else:
            w4g = w4p = w4k = 0.0
            reqs = []
            for T, c, an, mc, lng, ph, ks in res:
                zc, za = CHG[PHQ[c]], -CHG[PHQ[an]]
                g = math.gcd(zc, za)
                reqs.append(f"STATE {T} {c} {zc} {mc} {an} {-za} {mc * zc / za}")
                for s_, v in ks.items():
                    reqs.append(f"LOGK {T} {gen.SOLIDS[s_]}")
            o4 = probe(reqs)
            st = [l.split() for l in o4 if l.startswith("STATE")]
            kk = [l.split() for l in o4 if l.startswith("LOGK")]
            ki = 0
            for (T, c, an, mc, lng, ph, ks), s in zip(res, st):
                w4g = max(w4g, abs(float(s[6]) - lng))
                w4p = max(w4p, abs(float(s[8]) - ph))
                for s_, v in ks.items():
                    w4k = max(w4k, abs(float(kk[ki][3]) - v))
                    ki += 1
            print(f"(4) PHREEQC on the file, {len(res)} solutions 25-100 C: worst |d ln gamma+-| "
                  f"{w4g:.1e}, |d phi| {w4p:.1e} (limit 1e-4: the A_phi fit, its trace HSO4-, OH-, "
                  f"MgOH+ and water 18.0153 vs 18.015); log K of 5 solids {w4k:.1e} (limit 1e-9)")
            if w4g > 1e-4 or w4p > 1e-4 or w4k > 1e-9:
                fails.append("(4) the program disagrees beyond its tolerance")
        w5, w5T = mixed_leg(a.phreeqc, path)
        print(f"(5) PHREEQC on the file, 4 mixed brines: worst |d| over phi and the neutral "
              f"ln-gamma combinations {w5:.1e} at 25 C, where A_phi is exact (limit 1e-5: "
              f"theta, psi, E-theta), {w5T:.1e} at 60 and 100 C (limit 2e-4, the A_phi fit)")
        if w5 > 1e-5 or w5T > 2e-4:
            fails.append("(5) a mixing term (theta, psi) is not the file's")
    else:
        print("(4) SKIPPED: no phreeqc on the PATH (legs 0-3 decide)")
    if fails:
        print("check_usgs_pitzer_set: FAIL")
        for f in fails:
            print("  -", f)
        return 1
    print("check_usgs_pitzer_set: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
