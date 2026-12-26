#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1009_synthetic_bench -- writes the NAMED SYNTHETIC bench datasets of membrane30_uf_bench_fit.

    bin/curate/c1009_synthetic_bench.py           run the reference rig and write the datasets
    bin/curate/c1009_synthetic_bench.py --check   re-run and fail when a dataset on disk differs

WHAT IT MAKES.  Virtual bench readings of the declared reference rig of the
ultrafiltration laboratory: the case `steady/membranes/membrane29_labstak_m20_peg_nacl`
(its A_w, k_film, gel concentration and sieving are the DECLARED model, read by the
engine from that case's own files).  For every (concentration, pressure) point of a
declared experimental design the generator runs the ENGINE on a scratch copy of that
case, reads the permeate flux it printed, and
multiplies the flux by a seeded Gaussian of declared relative sigma.  No physics is
evaluated here: the model is the engine's, this file draws the noise.

THE DESIGNS (review of C1009, R3):
  water   pure water, TMP 1 to 6 bar: the readings that fix A_w, exact and noisy;
  designA the course's own range: PEG 5, 20 and 40 g/L at TMP 2, 4 and 6 bar;
  designB points that bracket c_gel/e: PEG 20, 60, 100, 130 and 150 g/L at the same
          three pressures (c_gel/e of the reference is 110 g/L);
  designA, exact: the first without noise, on a membrane a million times smaller
          (3.6e-8 m2), so that the channel does not concentrate its own feed (on the
          rig's 0.036 m2 the bulk rises by up to 0.6 % from inlet to outlet, and the
          mean flux is 1e-3 below the flux at the inlet).  The witness of the gel fit.
The PEG designs carry the flux only: the gel fit frees the film coefficient and c_gel,
and the salt's sieving is declared (R2).

THE NOISE, declared (and written in each dataset's header, with its reason):
  seed 1009; flux: relative sigma 0.03 (the timed measuring cylinder: a sample of about
  10 mL read to a fraction of a mL over 15 to 70 s).  The draws come from random.Random(seed), in the order the files are
  written, so the output is reproducible byte for byte.

THE PURE-WATER PROBLEM.  The fit grammar's feed must hold a SOLUTE (a feed of water
alone leaves the law no solute and the flux is 0; chi2 equals the number of points and
the normal matrix is singular).  A row of the water set therefore declares NaCl at
0.001 mol/m3: its osmotic pressure (about 5 Pa) is 5e-5 of the smallest pressure
of the set.

The binary: ./choupoSolve of this tree when built, else $CHOUPO_BIN/choupoSolve (the
primary checkout).  The catalogue is this tree's (CHOUPO_HOME).
"""
import hashlib, json, os, random, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl"
OUT = ROOT / "tutorials/steady/membranes/membrane30_uf_bench_fit/constant/experimental"
BATCH = ROOT / "tutorials/batch/membrane/diafilter07_peg_nacl_fitted_bench/constant/experimental"
BATCH_FILES = ("synthetic_designA_upTo40gL.dat", "synthetic_designB_bracket150gL.dat")
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
B, E = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

SEED = 1009
SIG_J = 0.03           # relative, flux
C_TRACE = 0.001        # mol/m3 NaCl in a pure-water row
BAR = 1.0e5
FEED_PA = 701325.0     # the reference rig's feed pressure; TMP = feed - permeate
MW_PEG, MW_NACL, MW_WATER = 20000.0, 58.44, 18.015
Q_LH = 300.0           # recirculation, L/h, as the stream files of the case

WATER_TMP = [1, 2, 3, 4, 5, 6]
DESIGN_A = ([5, 20, 40], [2, 4, 6])
DESIGN_B = ([20, 60, 100, 130, 150], [2, 4, 6])


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def fingerprint():
    """What the generating case declares: a hash of its module block and its membrane record."""
    h = hashlib.sha256()
    for f in ("system/flowsheetDict", "constant/assets/UF10_labstak.dat", "constant/components/PEG20000.dat"):
        h.update((REF / f).read_bytes())
    return h.hexdigest()[:12]


def run_point(tmp, module, c_peg, tmp_bar):
    """One engine run of the scratch copy: returns (c_PEG, c_NaCl in mol/m3, J_w in m/s)."""
    m_peg = c_peg * Q_LH / 1000.0                       # kg/h
    m_nacl = 0.0 if module == "modWater" else 1.0 * Q_LH / 1000.0
    water = (Q_LH - m_peg - m_nacl) / MW_WATER          # kmol/h, a rho of 1000 kg/m3 (the unit prints the true feed)
    stream = tmp / "0" / ("feedWater" if module == "modWater" else "feedPEG20")
    txt = stream.read_text()
    txt = re.sub(r"(water\s+)[0-9.eE+-]+(\s+kmol/h)", lambda m: f"{m.group(1)}{water:.8f}{m.group(2)}", txt)
    txt = re.sub(r"(NaCl\s+)[0-9.eE+-]+(\s+kmol/h)", lambda m: f"{m.group(1)}{m_nacl / MW_NACL:.8e}{m.group(2)}", txt)
    txt = re.sub(r"(PEG20000\s+)[0-9.eE+-]+(\s+kmol/h)", lambda m: f"{m.group(1)}{m_peg / MW_PEG:.8e}{m.group(2)}", txt)
    stream.write_text(txt)
    fs = tmp / "system/flowsheetDict"
    s = fs.read_text()
    s = re.sub(r"P_permeate(\s+)[0-9.eE+-]+ bar;", lambda m: f"P_permeate{m.group(1)}{(FEED_PA - tmp_bar * BAR) / BAR:.8f} bar;", s)
    fs.write_text(s)
    p = subprocess.run([str(binary())], cwd=tmp, env=ENV, capture_output=True, text=True)
    o = p.stdout
    if p.returncode != 0 or B not in o:
        sys.exit(f"run of the reference rig failed (rc {p.returncode}): {(o + p.stderr)[-300:]}")
    res = json.loads(o[o.index(B) + len(B):o.index(E)], strict=False)
    k = res["kpis"][module]
    col = res["profiles"][module]["columns"]
    return (col["c_b_PEG20000"][0] * 1000.0, col["c_b_NaCl"][0] * 1000.0, k["J_w_avg"])


def sixsig(x):
    return f"{x:.6g}"


def header(title, lines, fingerprint_):
    return (
        "/*--------------------------------------------------------------------------*\\\n"
        f"  {title}\n\n"
        "  SYNTHETIC, GENERATED by bin/curate/c1009_synthetic_bench.py: virtual bench\n"
        "  readings of the DECLARED reference rig, never measurements.  Generating\n"
        "  case steady/membranes/membrane29_labstak_m20_peg_nacl (its declared model\n"
        f"  fingerprint {fingerprint_}); the engine computed every noise-free\n"
        "  flux and rejection, this file's noise is the generator's:\n"
        f"    seed {SEED}; flux relative sigma {SIG_J} (timed measuring cylinder).\n"
        + "".join(f"  {ln}\n" for ln in lines) +
        "  The role this dataset plays -- fit or held out -- is declared by the\n"
        "  operation that reads it, never here.  Do not edit: --check re-runs it.\n"
        "\\*--------------------------------------------------------------------------*/\n\n")


def prov(identity):
    return ("provenance\n{\n    source       synthetic;\n    reviewStatus generated;\n"
            '    citation     "generated by bin/curate/c1009_synthetic_bench.py from the declared reference rig of membrane29_labstak_m20_peg_nacl (seed %d)";\n'
            '    identity     "%s";\n    licence      GPL-3.0-or-later;\n}\n\n' % (SEED, identity))


def build():
    rng = random.Random(SEED)
    fp = fingerprint()
    tmp = Path(tempfile.mkdtemp(prefix="c1009_"))
    shutil.copytree(REF, tmp, dirs_exist_ok=True, ignore=shutil.ignore_patterns("postProcessing", "*.csv", "outerDict"))
    (tmp / "system/outerDict").unlink(missing_ok=True)
    files = {}

    # ---- pure water: the engine's exact flux, then the noisy draw ------------------------------
    exact = {t: run_point(tmp, "modWater", 0.0, t) for t in WATER_TMP}
    rows_exact = [f"  {sixsig(t * BAR)}  {sixsig(exact[t][2])}" for t in WATER_TMP]
    files["synthetic_water_exact.dat"] = (
        header("PURE WATER, NOISE-FREE: TMP 1 to 6 bar on the reference rig (the witness of the A_w fit).",
               ["  Columns: dP in Pa (feed minus permeate, no pressure drop along the channel),",
                "  Jv_measured the engine's permeate flux in m/s.  The feed is NaCl at a trace",
                f"  ({C_TRACE} mol/m3) because the fit grammar needs a solute: its osmotic",
                "  pressure is about 5 Pa against 1e5 Pa at the lowest TMP."], fp)
        + "property     membrane.rejection;\nmembrane     UF10_labstak;\n\n"
        + prov("the exact output of the declared reference rig, no noise")
        + f"T            298.15 K;\nfeed         {{ NaCl {C_TRACE} mol/m3; }}\n\n"
        "columns\n(\n    { name dP;           unit Pa; }\n    { name Jv_measured; unit m/s; }\n);\n\n"
        "data\n(\n" + "\n".join(rows_exact) + "\n);\n")

    def noisy_j(j):
        return j * (1.0 + rng.gauss(0.0, SIG_J))

    # fit set: TMP 1, 2, 3 bar, two replicate draws each; held-out set: TMP 4, 5, 6 bar
    fit_rows = [(t, noisy_j(exact[t][2])) for t in (1, 2, 3) for _ in (0, 1)]
    held_rows = [(t, noisy_j(exact[t][2])) for t in (4, 5, 6)]
    for name, rows, what in (("synthetic_water_fit.dat", fit_rows, "TMP 1, 2, 3 bar, two replicate draws each"),
                             ("synthetic_water_heldout.dat", held_rows, "TMP 4, 5, 6 bar, one draw each")):
        files[name] = (
            header(f"PURE WATER, NOISY: {what}.",
                   ["  Columns as synthetic_water_exact.dat; each flux is the engine's exact flux",
                    "  times (1 + a Gaussian draw of the declared relative sigma)."], fp)
            + "property     membrane.rejection;\nmembrane     UF10_labstak;\n\n"
            + prov("noisy draws of the declared reference rig")
            + f"T            298.15 K;\nfeed         {{ NaCl {C_TRACE} mol/m3; }}\n\n"
            "columns\n(\n    { name dP;           unit Pa; }\n    { name Jv_measured; unit m/s; }\n);\n\n"
            "data\n(\n" + "\n".join(f"  {sixsig(t * BAR)}  {sixsig(j)}" for t, j in rows) + "\n);\n")

    # ---- the two PEG designs, and the first without noise ----------------------------------------
    def design(name, title, lines, identity, rows, digits):
        files[name] = (
            header(title,
                   ["  Columns: dP in Pa; c_PEG20000 and c_NaCl the feed concentrations the engine",
                    "  printed at the module inlet (mol/m3; 1 mol/m3 of PEG 20 000 is 20 g/L);",
                    "  Jv_measured in m/s."] + lines, fp)
            + "property     membrane.rejection;\nmembrane     UF10_labstak;\n\n"
            + prov(identity)
            + "T            298.15 K;\n\n"
            "columns\n(\n    { name dP;          unit Pa; }\n    { name c_PEG20000;  unit mol/m3; }\n"
            "    { name c_NaCl;      unit mol/m3; }\n    { name Jv_measured; unit m/s; }\n);\n\n"
            "data\n(\n" + "\n".join("  " + "  ".join(f"{v:.{digits}g}" for v in r) for r in rows) + "\n);\n")

    for tag, (concs, tmps), what in (
            ("designA_upTo40gL", DESIGN_A, "PEG 5, 20 and 40 g/L at TMP 2, 4, 6 bar (the range the groups measured)"),
            ("designB_bracket150gL", DESIGN_B, "PEG 20, 60, 100, 130 and 150 g/L at TMP 2, 4, 6 bar (brackets c_gel/e)")):
        rows = []
        for c in concs:
            for t in tmps:
                cp, cn, j = run_point(tmp, "modPEG20", float(c), t)
                rows.append((t * BAR, cp, cn, noisy_j(j)))
        design(f"synthetic_{tag}.dat", f"PEG 20 000 + NaCl, NOISY: {what}.", [],
               "noisy draws of the declared reference rig", rows, 6)

    fs = tmp / "system/flowsheetDict"
    small, n = re.subn(r"area(\s+)0\.036;", r"area\g<1>3.6e-8;", fs.read_text())
    if not n:
        sys.exit("the reference rig no longer declares `area 0.036;`")
    fs.write_text(small)
    design("synthetic_designA_exact.dat",
           "PEG 20 000 + NaCl, NOISE-FREE: PEG 5, 20 and 40 g/L at TMP 2, 4, 6 bar (the witness of the gel fit).",
           ["  A membrane of 3.6e-8 m2, a millionth of the rig's: the feed leaves as it came",
            "  and the flux is the law's at the concentration of its row."],
           "the exact output of the declared reference rig, no noise",
           [(t * BAR,) + run_point(tmp, "modPEG20", float(c), t) for c in DESIGN_A[0] for t in DESIGN_A[1]], 10)
    shutil.rmtree(tmp, ignore_errors=True)
    return files


if __name__ == "__main__":
    files = build()
    #  the campaign that carries its own fit (two designs) reads copies, held equal here
    want = {OUT / n: t for n, t in files.items()}
    want.update({BATCH / n: files[n] for n in BATCH_FILES})
    if "--check" in sys.argv:
        bad = [str(p.relative_to(ROOT)) for p, t in want.items() if not p.exists() or p.read_text() != t]
        for n in bad:
            print("STALE:", n)
        sys.exit(1 if bad else 0)
    for p in want:
        p.parent.mkdir(parents=True, exist_ok=True)
    for p, t in want.items():
        p.write_text(t)
    print("wrote", len(want), "dataset files under tutorials/")
