#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a turbine fed with wet steam takes its entropy from the state its inlet
is published in (BACKLOG C1004, E1).

    bin/curate/check_turbine_wet_inlet.py            # the gate
    bin/curate/check_turbine_wet_inlet.py <case>...  # these cases only, run live

THE REAL DEFECT IT WOULD CATCH.  Leave the inlet ENTROPY of a wet stage on the
vapour root while its enthalpy is priced right (one line of Turbine.cpp).  The
first law still closes, for it closes with any entropy; the second law still
holds, for the entropy made stays positive; the run exits 0 and the 5 bar
witness gives 2.5785 kW instead of 3.9941.  Nothing else in the suite compares
the entropy the unit USED with the entropy its inlet stream HAS.  It is the
turbine's form of the compressor's wet-suction defect of 2026-10-21.

WHAT IT READS, for every `turbine` whose inlet stream carries 0 < vf < 1: the
result block (H, vf and F of the two streams, the unit's KPIs), the unit's row
of reports/balances/entropyBalance_byUnit.csv, and the unit's dictionary.
  (a) THE PLATEAU IDENTITY.  When the outlet is wet too, the isentropic and the
      real outlet sit on one saturation plateau, where dh = T ds, so
          h_out - h_s = T_out (s_out - s_in)
          eta = dH / (dH + T_out dS),   dH = H_in - H_out,   dS = S_gen / F.
      Every term is published and none is the unit's own arithmetic of eta; the
      result must be the declared `eta_isen` within ETA_BAND.
  (b) ONE ENTROPY.  The KPI `dS_gen` (the unit's own two entropies) equals the
      ledger's `S_gen_W_per_K` / F (the report's price of the two streams).
  (c) THE DECLARATION.  The unit declares `minInletQuality` and the inlet's vf
      is not below it: a wet stream that reached a turbine otherwise went round
      the acceptance clause.

THE BANDS.  ETA_BAND 1e-5 is measured on the stages this tree ships, not a
property of IF97: eta implied 0.85000065 (turbine08, 1 bar), 0.85000057 and
0.84999982 (stages04, 0.53 and 0.1 bar).  The gap is IF97's liquid and vapour
regions being two fits, h_fg and T s_fg a few 1e-6 apart.  A stage on another
fluid or a small pressure ratio must be measured before it is judged by it.  dS
is the ledger's own S_gen column, never S_out - S_in: the file prints seven
digits, and the difference of two rounded columns would eat half the band.
Arm (b) is relative 1e-6, twice that seventh digit.

WHICH RUN IT JUDGES.  Under the suite, a case is judged only when this pass's
cache holds its stdout: reports/ is ignored by git, and a file left by an older
binary looks like a fresh one.  The ledger must also be no older than the
report the same stdout says it wrote.  Under a SCOPED pass (--fast, --scope) a
wet stage that was not run is NOT JUDGED, said so, neither a pass nor a
failure.  Otherwise the two witnesses are required: one the cache does not hold
is run here in a private copy.  Lane POST SERIAL: it reads reports/ in place.

ITS OWN PROOF, on every run: the published numbers of the sabotaged witness
(the real build with the entropy on the vapour root, 2026-12-26) must fail (a)
and (b), and an undeclared or too wet inlet must fail (c).

WHAT IT DOES NOT CHECK: a wet inlet whose outlet is dry (no plateau: arms (b)
and (c) only, counted); a mixture (the engine refuses it); that the steam
properties are right (steam01_if97_verification holds them); the first law
(check_energy_closure); a sectored plant whose stream names differ from its
flowsheetDict (counted as unread).
"""
import csv
import io
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402
import suite_cache  # noqa: E402

ROOT = gatekit.repo
LABEL = "check_turbine_wet_inlet"
WITNESSES = ("tutorials/steady/rotating/turbine08_wet_inlet_stage",
             "tutorials/steady/rotating/stages04_steam_turbine_chain")
WET_STAGES = {WITNESSES[0]: 1, WITNESSES[1]: 2}
#  The walk finds every case with a turbine by its flowsheetDict; the witnesses
#  are read whole, and the live runs use this tree's engine.
SCAN_ROOTS = ("tutorials/**/system/flowsheetDict", "src") + WITNESSES
LEDGER = Path("reports") / "balances" / "entropyBalance_byUnit.csv"
ETA_BAND = 1.0e-5          # absolute, on eta: measured, see THE BANDS
DS_REL = 1.0e-6            # relative; the ledger prints seven digits
DS_ABS = 1.0e-9            # J/(mol K), for a reversible stage

RESULT = re.compile(r"<<<Choupo:result-begin>>>\n(.*?)<<<Choupo:result-end>>>", re.S)
WROTE = re.compile(r"\[report\] massBalance -> (\S+)")
TURBINE = re.compile(r"\btype\s+turbine\s*;")


def strip_comments(txt):
    txt = re.sub(r"/\*.*?\*/", "", txt, flags=re.S)
    return re.sub(r"//[^\n]*", "", txt)


def enclosing_block(txt, at):
    """The text of the innermost { } block that holds position `at`."""
    depth, a = 0, at
    while a > 0:
        a -= 1
        if txt[a] == "}":
            depth += 1
        elif txt[a] == "{":
            if depth == 0:
                break
            depth -= 1
    depth, b = 0, at
    while b < len(txt):
        if txt[b] == "{":
            depth += 1
        elif txt[b] == "}":
            if depth == 0:
                break
            depth -= 1
        b += 1
    return txt[a + 1:b]


def turbines(case):
    """[(name, inlet, outlet, minInletQuality or None)] of the case's flowsheetDict."""
    fd = case / "system" / "flowsheetDict"
    txt = strip_comments(fd.read_text(errors="ignore"))
    out = []
    for m in TURBINE.finditer(txt):
        blk = enclosing_block(txt, m.start())

        def word(pattern):
            w = re.search(pattern, blk)
            return w.group(1) if w else None
        q = word(r"\bminInletQuality\s+([-+0-9.eE]+)\s*;")
        out.append((word(r"\bname\s+(\S+?)\s*;"),
                    word(r"\b(?:in|inputs)\s+\(?\s*([\w.]+)"),
                    word(r"\boutputs\s*\(\s*([\w.]+)"),
                    None if q is None else float(q)))
    return out


def discover():
    """Every shipped steady case that holds a `turbine`, in path order."""
    return [fd.parent.parent for fd in sorted(ROOT.glob("tutorials/**/system/flowsheetDict"))
            if TURBINE.search(strip_comments(fd.read_text(errors="ignore")))
            and not gatekit.is_refusal_witness(fd.parent.parent)]


def judge(rel, units, result, ledger):
    """(wet stages, |eta implied - declared| of each, without a plateau, unread, failures) of one run.

    `units` as turbines() gives them, `result` the parsed result block, `ledger`
    {unit: S_gen in W/K} (None: the run left no ledger this pass wrote)."""
    streams, kpis = result.get("streams") or {}, result.get("kpis") or {}
    wet, misses, dry_out, unread, bad = 0, [], 0, 0, []
    for name, inlet, outlet, qmin in units:
        si, so, k = streams.get(inlet), streams.get(outlet), kpis.get(name)
        if si is None or so is None or k is None:
            unread += 1
            continue
        if not 0.0 < (si.get("vf") or 0.0) < 1.0:
            continue
        wet += 1
        who = "%s: turbine '%s'" % (rel, name)
        if qmin is None:
            bad.append("%s was fed with wet steam (vf = %.6g) and declares no `minInletQuality`: the"
                       " acceptance clause was bypassed" % (who, si["vf"]))
        elif si["vf"] < qmin:
            bad.append("%s was fed with vf = %.6g, below its `minInletQuality %g`" % (who, si["vf"], qmin))
        if ledger is None or name not in ledger:
            bad.append("%s has no row in %s written by this run: its entropy cannot be judged, and a"
                       " check that cannot run must not pass" % (who, LEDGER))
            continue
        dS = ledger[name] / (1000.0 * si["F"])                 # W/K over mol/s
        if abs(k["dS_gen"] - dS) > DS_REL * abs(dS) + DS_ABS:
            bad.append("%s: KPI dS_gen = %.7g J/(mol K), but the entropy ledger makes %.7g between the two"
                       " published streams: the unit used another inlet entropy than its stream has"
                       % (who, k["dS_gen"], dS))
        if not 0.0 < (so.get("vf") or 0.0) < 1.0:
            dry_out += 1
            continue
        dH = si["H"] - so["H"]
        eta = dH / (dH + k["T_out"] * dS)
        misses.append(abs(eta - k["eta_isen"]))
        if abs(eta - k["eta_isen"]) > ETA_BAND:
            bad.append("%s: the published streams imply eta = dH / (dH + T dS) = %.8f on the saturation"
                       " plateau, but the unit declares %.8g (band %.0e): its isentropic reference is not"
                       " the entropy of its published inlet" % (who, eta, k["eta_isen"], ETA_BAND))
    return wet, misses, dry_out, unread, bad


def read_ledger(txt):
    return {r["unit"]: float(r["S_gen_W_per_K"]) for r in csv.DictReader(io.StringIO(txt))
            if r.get("S_gen_W_per_K")}


def ledger_of(case, stdout):
    """The ledger the run of `stdout` wrote beside `case`, or None: a file older than the
    mass balance that stdout names is a leftover of another run."""
    path, m = case / LEDGER, WROTE.search(stdout)
    if m is None or not path.is_file():
        return None
    mass = Path(m.group(1))
    mass = mass if mass.is_absolute() else case / mass
    if mass.resolve() != (case / LEDGER.parent / "massBalance.csv").resolve() or not mass.is_file() \
            or path.stat().st_mtime < mass.stat().st_mtime - 1.0:
        return None
    return read_ledger(path.read_text())


def judge_run(rel, case, stdout):
    m = RESULT.search(stdout)
    if m is None:
        return 0, [], 0, 0, ["%s: the run printed no result block" % rel]
    return judge(rel, turbines(case), json.loads(m.group(1)), ledger_of(case, stdout))


def judge_live(rel):
    """Run a private copy of the case and judge that run."""
    with gatekit.probe_copy(rel) as dst:
        code, txt = gatekit.run(gatekit.binary("choupoSolve"), dst)
        if code != 0:
            return 0, [], 0, 0, ["%s: did not run (exit %d): %s" % (rel, code, txt.strip()[-300:])]
        return judge_run(rel, dst, txt)


def selftest():
    """The gate must go red on the defect it is named for (numbers of the sabotaged builds)."""
    def one(H_out, vf_out, dS_kpi, S_gen, qmin=0.90, H_in=47608.4476858):
        res = {"streams": {"wetSteam": {"F": 0.001, "H": H_in, "vf": 0.95},
                           "exhaust": {"F": 0.001, "H": H_out, "vf": vf_out}},
               "kpis": {"stage": {"T_out": 372.755918611, "eta_isen": 0.85, "dS_gen": dS_kpi}}}
        return judge("selftest", [("stage", "wetSteam", "exhaust", qmin)], res, {"stage": S_gen})[4]

    good = (43614.3719315, 0.887510520126, 1.8908709184, 1.890871)
    entropy_on_vapour = (45029.9375383, 0.922317428186, 1.22071541721, 5.688419)
    fails = []
    if one(*good):
        fails.append("selftest: the correct witness was reproved: %s" % one(*good))
    got = one(*entropy_on_vapour)
    if not (len(got) == 2 and "KPI dS_gen" in got[0] and "imply eta" in got[1]):
        fails.append("selftest: the inlet entropy on the vapour root must fail arms (b) and (a), got %s" % got)
    got = one(*good, qmin=None)
    if not (len(got) == 1 and "declares no `minInletQuality`" in got[0]):
        fails.append("selftest: an undeclared wet inlet must fail arm (c), got %s" % got)
    got = one(*good, qmin=0.97)
    if not (len(got) == 1 and "below its `minInletQuality" in got[0]):
        fails.append("selftest: an inlet below the declared quality must fail arm (c), got %s" % got)
    return fails


def main(argv):
    named = [Path(a).resolve().relative_to(ROOT).as_posix() for a in argv]
    fails = selftest()
    judged, absent, stages, misses, dry_out, unread = [], [], {}, [], 0, 0
    for case in ([ROOT / n for n in named] or discover()):
        rel = case.relative_to(ROOT).as_posix()
        txt = None if named else suite_cache.stdout_of(case)
        if txt is not None:
            got = judge_run(rel, case, txt)
        elif named or (rel in WITNESSES and not suite_cache.SCOPED):
            try:
                got = judge_live(rel)
            except gatekit.GateRefusal as e:
                fails.append(str(e))
                continue
        else:
            absent.append(rel)
            continue
        judged.append(rel)
        stages[rel] = got[0]
        misses += got[1]
        dry_out += got[2]
        unread += got[3]
        fails += got[4]

    ran = [w for w in WITNESSES if w in stages]
    if not named and not suite_cache.SCOPED:
        for w in WITNESSES:
            if w not in stages:
                fails.append("the witness %s was not found: an empty walk must not pass" % w)
    for w in ran:
        if stages[w] != WET_STAGES[w] and not any(w in f for f in fails):
            fails.append("%s has %d wet inlet(s), not the %d it ships for" % (w, stages[w], WET_STAGES[w]))

    wet = sum(stages.values())
    if (suite_cache.SCOPED or named) and wet == 0 and not fails:
        what = ("no turbine with a wet inlet was run in this pass (%d turbine case(s) ran dry, %d were not"
                " run)" % (len(judged), len(absent)))
        code = suite_cache.no_subject(LABEL, what)
        if code is None:
            print("%s: NOT JUDGED in this scope -- %s.  Neither a pass nor a failure." % (LABEL, what))
            code = suite_cache.NO_SUBJECT_EXIT
        return code
    return gatekit.verdict(LABEL, fails, (
        "%d turbine stage(s) fed with wet steam in %d of %d turbine case(s) read: the published streams imply"
        " the declared isentropic efficiency on the saturation plateau within %.0e (worst %.1e, %d stage(s)),"
        " the unit's own entropy made equals the second-law ledger's, and each inlet is at or above the"
        " `minInletQuality` its unit declares; the sabotaged witness (inlet entropy on the vapour root) is"
        " reproved.  NOT judged on the plateau: %d wet inlet(s) with a dry outlet; unread (stream names):"
        " %d; %d turbine case(s) not run here.%s"
        % (wet, sum(1 for n in stages.values() if n), len(judged), ETA_BAND,
           max(misses, default=0.0), len(misses),
           dry_out, unread, len(absent),
           suite_cache.scope_sentence(len(judged), len(absent)))))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
