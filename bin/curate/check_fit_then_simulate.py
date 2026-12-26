#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: ONE CASE, TWO MODES -- a membrane fitted in Properties mode, the
record it writes, and the Process mode that refuses a stale one.
    bin/curate/check_fit_then_simulate.py

WHY THIS EXISTS (DEV.md 4c C149, C152).  `fitParameters` gained a residual of
kind `membrane`: a membrane record's transport parameters (the DSPM-DE pore,
an SDEM or solution-diffusion permeance, ...) estimated from measured
rejections and fluxes, one operating point per dataset row, on the evidence
partition / band / identifiability / verdict discipline.  Its `output {
record ...; }` writes a `kind` membrane record into the case's constant/assets/
with a `fit {}` block of FINGERPRINTS, and a Process-mode run of the SAME case
(system/flowsheetDict beside system/propsDict) reads that record and REFUSES
it when its inputs have moved.  Four claims are pinned here, each by RUNNING
the engine (nothing is read from a stale run output):

  (a) IDENTIFIABILITY, ON DATA THE ENGINE GENERATED ITSELF.  A synthetic NF270
      (r_p 0.62 nm, X_d -25 mol/m3, everything else the witness's) is solved by
      the props BENCH (`poreTransport`, an independent caller of the same
      DSPM-DE law at the witness's own J_v points); its intrinsic rejections
      become four zero-noise datasets (`source synthetic`), and the witness's
      own fit, started at (0.50 nm, -5), must recover both parameters to 1e-5
      relative, converge, call itself identifiable, reach chi2 < 1e-12 and a
      held-out AAD < 1e-4 points, and say `validated`.
  (b) THE WITNESS (membrane24_fit_then_simulate, real data: Fernandez de
      Labastida & Yaroshchuk 2021, CC BY 4.0) in Properties mode: exit 0, the
      verdict word reaches the result JSON's `curation`, and the record it
      writes is BYTE-IDENTICAL to the committed one (a re-run of an unchanged
      case must not dirty the tree), its FITTED values are the published
      fit.<i>.value, which is ITSELF a 6-figure number (the verdict is taken at
      the rounded values the record carries), and no fitted value carries more
      than 6.
  (c) THE ROUND TRIP: Process mode runs to exit 0, prints the `[fitted]` line
      naming the operation that wrote the record and its verdict, and the
      stage's DSPM-DE banner shows the RECORD's pore radius and charge.
  (d) THE FINGERPRINTS, on copies of the witness: a moved dataset NUMBER, a
      changed fit block (the band), a hand-edited fitted value and a changed
      base record each REFUSE Process mode by name with the remedy (`runCase
      ... props`); a COMMENT added to a dataset does not (the fingerprint is
      the canonical parse); a case whose propsDict is gone refuses; and the
      remedy works -- Properties mode re-fits the moved dataset and Process
      mode then runs.
  (e) THE TWO MODES THROUGH runCase: `runCase <copy> props` and `runCase
      <copy> process` both exit 0 and run the binary the mode names; `runCase
      <single-dict case> props` refuses by name; an unknown mode word refuses.
  (f) THE GRAMMAR'S REFUSALS, each fired through the real reader: a record
      path under data/standards/, a record path outside constant/assets/, a
      unit on `initial`, a dataset column the residual does not read, a `Jv`
      column under a law that cannot take an imposed flux, and no `rejection`
      declaration.
  (g) THE GEL LAW'S FIT (C1009 E4; membrane30_uf_bench_fit and
      diafilter07_peg_nacl_fitted_bench, whose points are all GENERATED).  The
      noise-free design returns the k_film and c_gel that
      membrane29_labstak_m20_peg_nacl declares, to 1e-6; the values and the
      95 % half-widths of the noisy bracketing design are those of a
      least-squares fit written here (Gauss-Newton, Student t), both generating
      numbers lie inside the half-widths of both designs, and the design up to
      40 g/L gives the wider ones; both cases rewrite their record
      byte-identically and the two records carry the same numbers.  The steady
      stage and the campaign run on that record: the flux at the inlet is
      k ln(c_gel/c), the instant of the switch is the integral of dV/(A J), and
      the campaign prints the transfer from the bench to its area.  Refused by
      name: another area without `filmTransfer`, a film or a gel in two homes, a
      record with no film, a moved dataset, a free sieving coefficient, a free
      number typed as well, a fitted film with no bench, and a free film under
      another law.

WHAT THIS GATE DOES NOT COVER, said so its green line cannot imply it.  It
does not say NF270 IS this pore: the held-out set is two salts of the SAME
study, chosen for identifiability (the witness's propsDict says which other
partitions were measured and what they gave).  It does not exercise the SDEM,
solutionDiffusion and constantRejection residuals on real data (their paths
share the evaluation loop; arm (f) fires the solutionDiffusion refusal only).
The thermophysical package -- the ion radii and diffusivities -- is NOT
fingerprinted, so a changed species record is NOT caught.

SABOTAGE-VERIFIED (engine edits BY HAND, rebuilt, run, restored -- the gate
never patches a source): see the record docs/design/one-case-two-modes.md
section 8 for the list and what each one did.  Arm (g), 2026-12-26:
  * the film cached with the rows and not rebuilt when it is free: "singular normal
    matrix --- the residuals do not depend on parameter 1";
  * the record given the start of c_gel and not the fitted one: "rewrote its record
    with different bytes (restored)", in both cases;
  * the transfer accepted without its assumption: "area: not refused by name (exit 0)";
  * the unit reading the film 1 % high: "the steady stage: J 4.4602e-06 at the inlet,
    by hand 4.41601e-06" and "switches at 18867.1622514 s, by hand 19055.8366";
  * the range of the evidence taken over the held-out rows too: "spans 4.9958 to
    40.2046 kg/m3 and the fit publishes 4.9958 to 153.6436";
  * a free sieving coefficient let through: "sieving: not refused by name".
"""
import json
import math
import os
import re
import shutil
import case_records   # noqa: E402  (C413: a probe copy of a pinned case is materialised)
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/membranes/membrane24_fit_then_simulate"
REC = "constant/assets/NF270_FdL2021.dat"
PROPS = ROOT / "choupoProps"
SOLVE = ROOT / "choupoSolve"
BATCH = ROOT / "choupoBatch"
BENCH = ROOT / "tutorials/steady/membranes/membrane30_uf_bench_fit"
RIG = ROOT / "tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl"
CAMPAIGN = ROOT / "tutorials/batch/membrane/diafilter07_peg_nacl_fitted_bench"
GEL_REC = "constant/assets/UF10_labstak_fitted.dat"
fails = []


def run(binary, case, timeout=900):
    env = dict(os.environ, CHOUPO_HOME=str(ROOT))
    r = subprocess.run([str(binary), str(case)], capture_output=True, text=True,
                       env=env, timeout=timeout)
    return r.returncode, r.stdout + r.stderr


def result(text):
    m = re.search(r"<<<Choupo:result-begin>>>\n(.*?)\n<<<Choupo:result-end>>>", text, re.S)
    return json.loads(m.group(1)) if m else None


def op(res, name):
    for o in (res or {}).get("operationResults", []):
        if o.get("name") == name:
            return o
    return None


def fail(arm, msg):
    fails.append(f"({arm}) {msg}")


def copy_case(tmp, name, plain=False, source=CASE):
    """`plain`: the copy keeps referencing the catalogue exactly as the shipped case does (nothing
    materialised).  A materialised base record carries a probe's `variationOf` declaration, which is
    part of its canonical hash, so a fit recorded against the catalogue's record reads it as changed:
    an arm that tests something OTHER than the base record's change must not make one."""
    d = Path(tmp) / name
    (shutil.copytree if plain else case_records.copytree)(source, d, ignore=shutil.ignore_patterns("converged", "postProcessing",
                                                           "reports", "log.*", "*.csv"))
    return d


def sig_digits(s):
    s = s.strip().lower().lstrip("-")
    mant = s.split("e")[0].replace(".", "").lstrip("0")
    return len(mant)


# ---------------------------------------------------------------------------
def arm_a(tmp):
    d = copy_case(tmp, "synthetic")
    #  the TRUTH: a base record with the synthetic pore
    base = (d / "constant/assets/NF270_dspmde.dat").read_text()
    truth = re.sub(r"^name\s+NF270_dspmde;", "name           NF270_truth;", base, flags=re.M)
    truth = re.sub(r"poreRadius\s+6\.0e-10;", "poreRadius             6.2e-10;", truth)
    truth = re.sub(r"chargeDensity\s+-5;", "chargeDensity          -25;", truth)
    if truth == base or "NF270_truth" not in truth or "6.2e-10" not in truth or "-25;" not in truth:
        fail("a", "could not build the synthetic truth record from NF270_dspmde.dat")
        return
    (d / "constant/assets/NF270_truth.dat").write_text(truth)
    salts = {"NaCl": "Na", "MgCl2": "Mg", "Na2SO4": "Na", "MgSO4": "Mg"}
    jv = {}
    for s in salts:
        txt = (d / f"constant/experimental/fdl2021_{s}.dat").read_text()
        blk = txt.split("\ndata\n", 1)[1]
        jv[s] = [float(l.split()[0]) for l in blk.splitlines() if re.match(r"\s+[0-9]", l)]
    ops = []
    for s in salts:
        ops.append(f"""    {{ name gen_{s}; type poreTransport; T 293.15 K; membrane NF270_truth;
      transport DSPM-DE;
      transportParameters {{ poreSolver {{ method finiteDifference; nodes 101; wallClosure porePermeate; }}
                            hindrance DechadilokDeen2006; activity ideal; }}
      feedMolPerM3 {{ {s} 10; }} J_v ( {' '.join('%.6e' % v for v in jv[s])} ); k_film 10;
      polarisation {{ suctionCorrection GeraldesAfonso2006; ionCoupling electroneutral; }} }}""")
    gen = Path(tmp) / "synthetic_gen"
    case_records.copytree(d, gen)
    (gen / REC).unlink()
    (gen / "system/propsDict").write_text("operations\n(\n" + "\n".join(ops) + "\n);\n")
    rc, out = run(PROPS, gen)
    res = result(out)
    if rc != 0 or not res:
        fail("a", f"the bench that generates the synthetic data did not run (exit {rc})")
        return
    for s, cat in salts.items():
        o = op(res, f"gen_{s}")
        r = [o["diagnostics"][f"Rreal_{cat}_p{k + 1}"] for k in range(len(jv[s]))]
        lines = "\n".join(f"    {a:.10e}  {b:.12f}" for a, b in zip(jv[s], r))
        (d / f"constant/experimental/fdl2021_{s}.dat").write_text(f"""// SYNTHETIC: the props bench at r_p 6.2e-10 m, X_d -25 mol/m3 (check_fit_then_simulate)
provenance {{ source synthetic; reviewStatus generatedByEngine; }}
T 293.15 K;
feed {{ {s} 10 mol/m3; }}
columns ( {{ name Jv; unit m/s; }} {{ name R_{s}; unit -; }} );
data
(
{lines}
);
""")
    pd = (d / "system/propsDict").read_text()
    pd = pd.replace("initial 6.0e-10;", "initial 5.0e-10;").replace("initial -20;", "initial -5; ")
    pd = pd.replace('record   "constant/assets/NF270_FdL2021.dat";', 'record   "constant/assets/NF270_synthetic.dat";')
    (d / "system/propsDict").write_text(pd)
    rc, out = run(PROPS, d)
    res = result(out)
    o = op(res, "fit_NF270_FdL2021")
    if rc != 0 or not o:
        fail("a", f"the synthetic fit did not run (exit {rc}): {out[-600:]}")
        return
    dg = o["diagnostics"]
    for i, want in ((0, 6.2e-10), (1, -25.0)):
        got = dg.get(f"fit.{i}.value")
        if got is None or abs(got - want) > 1e-5 * abs(want):
            fail("a", f"fit.{i}.value recovered {got} against the truth {want} (1e-5 relative)")
    if dg.get("converged") != 1 or dg.get("identifiable") != 1:
        fail("a", f"converged {dg.get('converged')} identifiable {dg.get('identifiable')} on zero-noise data")
    if not (dg.get("chi2", 1.0) < 1e-12):
        fail("a", f"chi2 {dg.get('chi2')} on zero-noise data the engine generated itself (want < 1e-12)")
    if not (dg.get("heldOut_AAD_pct", 1.0) < 1e-4):
        fail("a", f"held-out AAD {dg.get('heldOut_AAD_pct')} points (want < 1e-4)")
    if o.get("curation", {}).get("verdict") != "validated":
        fail("a", f"verdict {o.get('curation', {}).get('verdict')} on zero-noise data (want validated)")
    if not (d / "constant/assets/NF270_synthetic.dat").exists():
        fail("a", "the synthetic fit wrote no record")
    return dg


def arm_b():
    committed = (CASE / REC).read_bytes()
    rc, out = run(PROPS, CASE)
    res = result(out)
    o = op(res, "fit_NF270_FdL2021")
    if rc != 0 or not o:
        fail("b", f"Properties mode of the witness exited {rc}")
        return None
    v = o.get("curation", {}).get("verdict")
    if v not in ("validated", "notValidated", "heldOutPerformed", "validationRefused", "notClaimed"):
        fail("b", f"no verdict word in the result JSON's curation (got {v!r})")
    now = (CASE / REC).read_bytes()
    if now != committed:
        (CASE / REC).write_bytes(committed)
        fail("b", "re-running Properties mode on the unchanged witness rewrote the record with "
                  "DIFFERENT bytes -- an unchanged case must not dirty the tree (restored)")
    text = now.decode()
    for i, key in ((0, "poreRadius"), (1, "chargeDensity")):
        m = re.search(rf"^\s+{key}\s+(\S+);\s*//.*FITTED", text, re.M)
        if not m:
            fail("b", f"the record marks no FITTED `{key}`")
            continue
        if sig_digits(m.group(1)) > 6:
            fail("b", f"`{key} {m.group(1)}` carries more than 6 significant figures")
        pub = o["diagnostics"].get(f"fit.{i}.value")
        if pub is None or float(m.group(1)) != float(f"{pub:.6g}"):
            fail("b", f"`{key} {m.group(1)}` is not the published fit.{i}.value {pub} at 6 figures")
        #  THE VERDICT IS TAKEN AT THE ROUNDED VALUES: what the fit publishes
        #  (and scored) must itself be the 6-figure number, or the record a
        #  Process run reads is not the fit that was judged
        elif float(f"{pub:.6g}") != pub:
            fail("b", f"the published fit.{i}.value {pub!r} is not rounded to 6 figures -- the"
                      " verdict was taken at a value the record does not carry")
    return o


def arm_c(o):
    rc, out = run(SOLVE, CASE)
    if rc != 0:
        fail("c", f"Process mode of the witness exited {rc}: {out[-500:]}")
        return
    m = re.search(r"\[fitted\] membrane 'NF270_FdL2021' is a FITTED record: operation "
                  r"'fit_NF270_FdL2021' .*held-out verdict (\w+)", out)
    if not m:
        fail("c", "no `[fitted]` line naming the operation that wrote the record")
    elif o and m.group(1) != o.get("curation", {}).get("verdict"):
        fail("c", f"the [fitted] line says verdict {m.group(1)}, the fit published "
                  f"{o.get('curation', {}).get('verdict')}")
    rec = (CASE / REC).read_text()
    rp = float(re.search(r"^\s+poreRadius\s+(\S+);", rec, re.M).group(1))
    xd = float(re.search(r"^\s+chargeDensity\s+(\S+);", rec, re.M).group(1))
    b = re.search(r"\[DSPM-DE\] charged-pore .*r_p = (\S+) nm,\s+X_d = (\S+) mol/m3", out)
    #  the banner prints 4 decimals
    if not b or abs(float(b.group(1)) - rp * 1e9) > 5e-5 or abs(float(b.group(2)) - xd) > 5e-5:
        fail("c", f"the stage's DSPM-DE banner is not the record's pore "
                  f"(record r_p {rp*1e9} nm X_d {xd}; banner {b.groups() if b else None})")


def arm_d(tmp):
    cases = {
        "dataset":  ("constant/experimental/fdl2021_NaCl.dat", r"(\n    1\.234400e-05  )0\.533778", r"\g<1>0.543778",
                     r"STALE FIT.*fit dataset 'constant/experimental/fdl2021_NaCl\.dat' has changed"),
        "fitblock": ("system/propsDict", r"maxAAD  10 points;", "maxAAD  12 points;",
                     r"STALE FIT.*the fit block of operation 'fit_NF270_FdL2021'"),
        "record":   (REC, r"(chargeDensity\s+)-10\.\d+;", r"\g<1>-12;", r"NOT THE FIT ITS fit \{\} BLOCK DESCRIBES"),
        "base":     ("constant/assets/NF270_dspmde.dat", r"(chargeDensity\s+)-5;", r"\g<1>-6;",
                     r"STALE FIT.*its base record NF270_dspmde"),
    }
    for label, (rel, pat, rep, want) in cases.items():
        d = copy_case(tmp, "d_" + label, plain=(label != "base"))
        p = d / rel
        t = p.read_text()
        t2, n = re.subn(pat, rep, t, count=1)
        if n != 1:
            fail("d", f"{label}: the probe edit did not apply to {rel}")
            continue
        p.write_text(t2)
        rc, out = run(SOLVE, d)
        if rc == 0 or not re.search(want, out, re.S):
            fail("d", f"{label}: Process mode did not refuse the stale record (exit {rc}; wanted /{want}/)")
        elif "runCase " not in out or " props" not in out:
            fail("d", f"{label}: the refusal does not name the remedy (`runCase <case> props`)")
        if label == "dataset":
            rc2, out2 = run(PROPS, d)
            rc3, out3 = run(SOLVE, d)
            if rc2 != 0 or rc3 != 0 or "[fitted]" not in out3:
                fail("d", f"the remedy did not work: Properties mode exit {rc2}, Process mode exit {rc3}")
    d = copy_case(tmp, "d_comment", plain=True)
    p = d / "constant/experimental/fdl2021_NaCl.dat"
    p.write_text("// a comment: canonically the same dataset\n" + p.read_text())
    rc, out = run(SOLVE, d)
    if rc != 0 or "[fitted]" not in out:
        fail("d", f"a COMMENT in a dataset made the fit stale (exit {rc}) -- the fingerprint must be the canonical parse")
    d = copy_case(tmp, "d_noprops", plain=True)
    (d / "system/propsDict").unlink()
    rc, out = run(SOLVE, d)
    if rc == 0 or "carries no system/propsDict" not in out:
        fail("d", f"a fitted record in a case with no propsDict was not refused (exit {rc})")


def arm_e(tmp):
    d = copy_case(tmp, "e_modes")
    env = dict(os.environ, CHOUPO_HOME=str(ROOT), CHOUPO_NO_RESIDUAL_PLOT="1")
    for mode, binary in (("props", "choupoProps"), ("process", "choupoSolve")):
        r = subprocess.run([str(ROOT / "bin/runCase"), "-f", str(d), mode], capture_output=True,
                           text=True, env=env, timeout=900)
        if r.returncode != 0 or not (d / f"log.{binary}").exists():
            fail("e", f"runCase <case> {mode} exited {r.returncode} or wrote no log.{binary}")
    single = Path(tmp) / "e_single"
    case_records.copytree(ROOT / "tutorials/steady/membranes/membrane10_dspmde_divalent", single,
                    ignore=shutil.ignore_patterns("converged", "postProcessing", "reports", "log.*"))
    r = subprocess.run([str(ROOT / "bin/runCase"), str(single), "props"], capture_output=True,
                       text=True, env=env, timeout=300)
    if r.returncode == 0 or "mode 'props' runs system/propsDict" not in r.stderr:
        fail("e", "runCase <single-dict case> props did not refuse by name")
    r = subprocess.run([str(ROOT / "bin/runCase"), str(d), "simulate"], capture_output=True,
                       text=True, env=env, timeout=300)
    if r.returncode == 0 or "unknown mode 'simulate'" not in r.stderr:
        fail("e", "an unknown mode word was not refused")


def arm_f(tmp):
    base = (CASE / "system/propsDict").read_text()
    probes = {
        "standards": (lambda t: t.replace('record   "constant/assets/NF270_FdL2021.dat";',
                                          'record   "data/standards/assets/X.dat";'),
                      r"refusing to write `record data/standards/assets/X\.dat`"),
        "outside":   (lambda t: t.replace('record   "constant/assets/NF270_FdL2021.dat";',
                                          'record   "constant/NF270_x.dat";'),
                      r"constant/assets/<name>\.dat, the one home the membrane registry reads"),
        "unit":      (lambda t: t.replace("initial 6.0e-10;", "initial 6.0e-10 m;"),
                      r"declares a unit on `initial`"),
        "noRejection": (lambda t: t.replace("rejection   intrinsic;", ""),
                        r"declare `rejection intrinsic;`"),
        "law":       (lambda t: t.replace("model       DSPM-DE;", "model       solutionDiffusion;")
                                 .replace("path poreModel.poreRadius;     initial 6.0e-10;  min 3.0e-10;  max 3.0e-9;",
                                          "path permeabilities.NaCl;  initial 5e-6;")
                                 .replace("path poreModel.chargeDensity;  initial -20;      min -3000;    max 3000;",
                                          "path permeabilities.MgSO4;  initial 5e-8;"),
                      r"only DSPM-DE honours an imposed J_v"),
    }
    for label, (edit, want) in probes.items():
        d = copy_case(tmp, "f_" + label)
        t = edit(base)
        if t == base:
            fail("f", f"{label}: the probe edit did not apply")
            continue
        (d / "system/propsDict").write_text(t)
        rc, out = run(PROPS, d, timeout=300)
        if rc == 0 or not re.search(want, out):
            fail("f", f"{label}: not refused by name (exit {rc}; wanted /{want}/)")
    d = copy_case(tmp, "f_column")
    p = d / "constant/experimental/fdl2021_NaCl.dat"
    t = p.read_text().replace("{ name R_NaCl;  unit -; }", "{ name R_NaCl;  unit -; }\n    { name pH;  unit -; }")
    head, blk = t.split("\ndata\n", 1)
    blk = re.sub(r"^(\s+[0-9][0-9.e+-]*\s+[0-9.e+-]+)\s*$", r"\1  7.0", blk, flags=re.M)
    p.write_text(head + "\ndata\n" + blk)
    rc, out = run(PROPS, d, timeout=300)
    if rc == 0 or "column 'pH' is not one this residual reads" not in out:
        fail("f", f"an unread dataset column was not refused by name (exit {rc})")


def num(text, key):
    return float(re.search(rf"^\s*{key}\s+([-+0-9.e]+)", text, re.M).group(1))


def gel_rows(name):
    """(dP, c_PEG in kg/m3, measured J) of one generated design."""
    blk = (BENCH / "constant/experimental" / name).read_text().split("\ndata\n", 1)[1]
    rows = [[float(v) for v in l.split()] for l in blk.splitlines() if re.match(r"\s+[0-9]", l)]
    return [(r[0], r[1] * 20.0, r[3]) for r in rows]


def hand_fit(rows, a_w, t95):
    """k, c_gel and their 95 % half-widths: least squares on (J - Jm)/Jm of min(A_w dP, k ln(c_gel/c))."""
    lk, lc = math.log(3.0e-6), math.log(280.0)
    for _ in range(60):
        a11 = a12 = a22 = b1 = b2 = chi = 0.0
        for dp, c, jm in rows:
            k = math.exp(lk)
            gel = k * (lc - math.log(c))
            on = gel < a_w * dp
            f = min(gel, a_w * dp) / jm - 1.0
            d1, d2 = (gel / jm, k / jm) if on else (0.0, 0.0)
            a11 += d1 * d1; a12 += d1 * d2; a22 += d2 * d2
            b1 -= d1 * f; b2 -= d2 * f; chi += f * f
        det = a11 * a22 - a12 * a12
        s1, s2 = (a22 * b1 - a12 * b2) / det, (a11 * b2 - a12 * b1) / det
        lk, lc = lk + s1, lc + s2
        if abs(s1) + abs(s2) < 1e-13:
            break
    var = chi / (len(rows) - 2)
    k, c = math.exp(lk), math.exp(lc)
    return k, c, t95 * math.sqrt(var * a22 / det) * k, t95 * math.sqrt(var * a11 / det) * c


def arm_g(tmp):
    rig = (RIG / "system/flowsheetDict").read_text()
    k0, c0 = num(rig, "k_film"), num(rig, "c_gel")
    a_w = num((BENCH / "constant/assets/UF10_labstak.dat").read_text(), "A_w")

    # ---- the fits, and the record each case writes
    fits = {}
    for case in (BENCH, CAMPAIGN):
        kept = (case / GEL_REC).read_bytes()
        rc, out = run(PROPS, case)
        now = (case / GEL_REC).read_bytes()
        if now != kept:
            (case / GEL_REC).write_bytes(kept)
            fail("g", f"Properties mode of {case.name} rewrote its record with different bytes (restored)")
        res = result(out)
        if rc != 0 or not res:
            fail("g", f"Properties mode of {case.name} exited {rc}: {out[-400:]}")
            return None
        fits[case] = res
    d = {n: op(fits[BENCH], n)["diagnostics"] for n in ("fit_gel_exact", "fit_gel_upTo40", "fit_gel_bracket")}
    ex = d["fit_gel_exact"]
    for i, want in ((0, k0), (1, c0)):
        if abs(ex[f"fit.{i}.value"] / want - 1) > 1e-6:
            fail("g", f"noise-free data: fit.{i} is {ex[f'fit.{i}.value']} and {RIG.name} declares {want}")
    if not (ex["identifiable"] == 1 and ex["chi2"] < 1e-12):
        fail("g", f"noise-free data: identifiable {ex['identifiable']}, chi2 {ex['chi2']}")
    for name, file, t95 in (("fit_gel_upTo40", "synthetic_designA_upTo40gL.dat", 2.364624),
                            ("fit_gel_bracket", "synthetic_designB_bracket150gL.dat", 2.160369)):
        g = d[name]
        for i, want in ((0, k0), (1, c0)):
            if abs(g[f"fit.{i}.value"] - want) > g[f"fit.{i}.ci95"]:
                fail("g", f"{name}: the generating {want} is outside {g[f'fit.{i}.value']} +/- {g[f'fit.{i}.ci95']}")
        rows = gel_rows(file)
        lo, hi = min(r[1] for r in rows), max(r[1] for r in rows)
        if abs(g["evidence_cMin_PEG20000"] / lo - 1) > 1e-5 or abs(g["evidence_cMax_PEG20000"] / hi - 1) > 1e-5:
            fail("g", f"{name}: the evidence spans {lo} to {hi} kg/m3 and the fit publishes "
                      f"{g['evidence_cMin_PEG20000']} to {g['evidence_cMax_PEG20000']}")
        if name == "fit_gel_upTo40":      # one of its points sits on the kink of min(): judged by its interval only
            continue
        hand = hand_fit(rows, a_w, t95)
        got = (g["fit.0.value"], g["fit.1.value"], g["fit.0.ci95"], g["fit.1.ci95"])
        for what, a, b, tol in zip(("k_film", "c_gel", "k_film's half-width", "c_gel's half-width"),
                                   got, hand, (1e-5, 1e-5, 1e-3, 1e-3)):
            if abs(a / b - 1) > tol:
                fail("g", f"{name}: {what} is {a}, by hand {b}")
    for i in (0, 1):
        if not d["fit_gel_upTo40"][f"fit.{i}.ci95"] > d["fit_gel_bracket"][f"fit.{i}.ci95"]:
            fail("g", f"the design up to 40 g/L does not give the wider interval on fit.{i}")

    # ---- one record, read by both units
    recs = [(c / GEL_REC).read_text() for c in (BENCH, CAMPAIGN)]
    k, cg = num(recs[0], "k_film"), num(recs[0], "c_gel")
    if (k, cg) != (num(recs[1], "k_film"), num(recs[1], "c_gel")):
        fail("g", "the two cases carry the same fit and their records differ")
    if (k, cg) != (d["fit_gel_bracket"]["fit.0.value"], d["fit_gel_bracket"]["fit.1.value"]):
        fail("g", "the record does not carry the fitted values")
    rc, out = run(SOLVE, BENCH)
    m = re.search(r"^\s+0\s+0\.000\s+(\S+)\s+\S+\s+\S+\s+\S+\s+(\S+)\s*$", out, re.M)
    if rc != 0 or not m or "[fitted] membrane 'UF10_labstak_fitted'" not in out:
        fail("g", f"the steady stage did not run on the fitted record (exit {rc})")
    else:
        want = k * math.log(cg / (float(m.group(2)) * 20000.0))
        if abs(float(m.group(1)) / want - 1) > 1e-4:
            fail("g", f"the steady stage: J {m.group(1)} at the inlet, by hand {want:.5e}")
    rc, out = run(BATCH, CAMPAIGN)
    res = result(out)
    if rc != 0 or not res:
        fail("g", f"the campaign did not run on the fitted record (exit {rc})")
        return d
    kpi = res["kpis"]["retentate"]
    flow = (CAMPAIGN / "system/flowsheetDict").read_text()
    area, tmp_pa = num(flow, "area"), (num(flow, "P_feed") - num(flow, "P_permeate")) * 1e5
    if "TRANSFERRED to 5.072 m2" not in out or f"{area / 0.036:.3f} times the area" not in out:
        fail("g", "the campaign does not print the transfer of the film from the bench to its area")
    sw = float(re.search(r"c_b_PEG20000; op ge; value (\S+);", flow).group(1)) * 20000.0
    if abs(sw / (cg / math.e) - 1) > 1e-6:
        fail("g", f"the recipe switches at {sw} kg/m3 and the fitted record's c_gel/e is {cg / math.e}")
    v0 = kpi["V_initial_m3"]
    mass = kpi["c_bInitial_PEG20000"] * 20000.0 * v0
    v1, n = mass / sw, 20000                       # Simpson, in ln V
    h = math.log(v0 / v1) / n
    f = lambda i: (lambda v: v / (area * min(a_w * tmp_pa, k * math.log(cg * v / mass))))(v1 * math.exp(i * h))
    want = h / 3 * sum(f(i) * (1 if i in (0, n) else 4 if i % 2 else 2) for i in range(n + 1))
    if abs(kpi["arc1_tEnd_s"] - want) > 0.05:
        fail("g", f"the campaign switches at {kpi['arc1_tEnd_s']} s, by hand {want:.4f}")

    # ---- the refusals
    gel = "transportParameters { gel { solute PEG20000; c_gel 300; sieving { PEG20000 0; NaCl 0.99; } source \"x\"; } }"
    transfer = re.search(r'filmTransfer "[^"]*";', flow).group(0)
    def edit(rel, a, b):
        return lambda c: (c / rel).write_text((c / rel).read_text().replace(a, b, 1))
    fs, pd = "system/flowsheetDict", "system/propsDict"
    probes = (
        ("area", BATCH, CAMPAIGN, edit(fs, transfer, ""), r"This unit has 5\.072 m2 .*filmTransfer"),
        ("two films", BATCH, CAMPAIGN, edit(fs, transfer, transfer + " k_film 3e-6 m/s;"), r"types its own `k_film`: nothing is transferred"),
        ("film and correlation", SOLVE, BENCH, edit(fs, "nNodes           50;",
            'nNodes 50; filmTransfer "x"; massTransfer { model constant; }'), r"one film, two homes"),
        ("two gels", BATCH, CAMPAIGN, edit(fs, transfer, transfer + " " + gel), r"one gel concentration, two homes"),
        ("no film", BATCH, CAMPAIGN, edit(fs, "UF10_labstak_fitted;", "UF10_labstak;"), r"carries no `film \{\}`: there is nothing to transfer"),
        ("stale", BATCH, CAMPAIGN, edit("constant/experimental/synthetic_designB_bracket150gL.dat", "200000  1.0017", "200000  1.0018"),
         r"STALE FIT.*synthetic_designB_bracket150gL"),
        ("sieving", PROPS, CAMPAIGN, edit(pd, "path transportParameters.gel.c_gel;  initial 150;    min 10;     max 5000;",
                                          "path transportParameters.gel.sieving.NaCl; initial 0.9;"), r"A sieving coefficient is DECLARED"),
        ("typed c_gel", PROPS, CAMPAIGN, edit(pd, "solute    PEG20000;", "solute PEG20000; c_gel 300;"), r"`gel \{ c_gel \}` is typed in the residual"),
        ("typed film", PROPS, CAMPAIGN, edit(pd, "weighting   absolute;", "weighting absolute; k_film 3e-6 m/s;"), r"the film is a free parameter"),
        ("no bench", PROPS, CAMPAIGN, edit(pd, "area        0.036 m2;", ""), r"`film \{\}` declares no `area`"),
        ("other law", PROPS, CAMPAIGN, edit(pd, "model       gelPolarisation;", "model solutionDiffusion; rejection observed;"), r"`k_film` is a free parameter of `model gelPolarisation;` only"),
    )
    for label, binary, case, change, want in probes:
        c = copy_case(tmp, "g_" + label.replace(" ", "_"), plain=True, source=case)
        before = {p: (c / p).read_text() for p in (fs, pd, "constant/experimental/synthetic_designB_bracket150gL.dat")}
        change(c)
        if all((c / p).read_text() == t for p, t in before.items()):
            fail("g", f"{label}: the probe edit did not apply")
            continue
        rc, out = run(binary, c, timeout=300)
        if rc == 0 or not re.search(want, out, re.S):
            fail("g", f"{label}: not refused by name (exit {rc}; wanted /{want}/)")
    return d


def main():
    for b in (PROPS, SOLVE, BATCH):
        if not b.exists():
            print(f"check_fit_then_simulate: CANNOT RUN -- {b} is not built (make all)")
            return 1
    with tempfile.TemporaryDirectory(prefix="fitsim-") as tmp:
        dg = arm_a(tmp)
        o = arm_b()
        arm_c(o)
        arm_d(tmp)
        arm_e(tmp)
        arm_f(tmp)
        g = arm_g(tmp)
    if fails:
        print("check_fit_then_simulate: FAIL")
        for f in fails:
            print("  " + f)
        return 1
    rp = o["diagnostics"]["fit.0.value"] if o else float("nan")
    xd = o["diagnostics"]["fit.1.value"] if o else float("nan")
    print("check_fit_then_simulate: OK -- (a) zero-noise data the props bench generated at r_p 0.62 nm, "
          "X_d -25 are fitted back to 1e-5 (identifiable, chi2 < 1e-12, validated); (b) the witness "
          f"membrane24 fits r_p {rp*1e9:.4f} nm, X_d {xd:.3f} mol/m3 to Fernandez de Labastida & "
          f"Yaroshchuk 2021 (verdict {o.get('curation', {}).get('verdict') if o else '?'}) and rewrites "
          "its record byte-identically at 6 figures; (c) Process mode reads it and names the fit; "
          "(d) a moved dataset, fit block, base record or hand-edited value refuses Process mode with "
          "the remedy, a comment does not, and the remedy works; (e) runCase runs both modes and "
          "refuses a missing one; (f) six grammar refusals fire; (g) the gel law's fit returns the declared "
          "k_film and c_gel from noise-free fluxes, on noisy ones agrees with a least-squares fit written here "
          f"(c_gel {g['fit_gel_bracket']['fit.1.value']:.1f} +/- {g['fit_gel_bracket']['fit.1.ci95']:.1f} from 20 to 150 g/L, "
          f"{g['fit_gel_upTo40']['fit.1.value']:.1f} +/- {g['fit_gel_upTo40']['fit.1.ci95']:.1f} up to 40 g/L), its record "
          "runs the steady stage and the campaign, and eleven refusals fire.  NOT CHECKED: that NF270 is this pore "
          "(the held-out salts are of the same study), the other three laws on real data, and the "
          "thermophysical package, which is not fingerprinted")
    return 0


if __name__ == "__main__":
    sys.exit(main())
