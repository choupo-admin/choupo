#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c416_quality_rows -- writes gui/src/ui/methods/qualityControlTable.json from native runs.

The chapter `quality-control` (BACKLOG C416) reads here every number that the engine
gives it.  A lot is one steady run of a copy of steady/reactors/pfr02_reversible_wgs
(CO + H2O <-> CO2 + H2 in a plug-flow reactor); its quality is the CO of the dry
product gas, 100 CO / (CO + CO2 + H2), mol %.  The engine has no driver that samples
several inputs together, so each lot is one process.

Lot i takes four independent normal numbers z (temperature, steam, pressure, activity
of the catalyst: a factor on the Arrhenius A), drawn row by row by Python's
random.Random(416).gauss and ROUNDED to four decimals before use, so the table holds
exactly what the engine was given and never depends on the generator.  Every set uses
the same rows.  The scatters (6 K, 0.5 %, 1 %, 5 %) are declared by the chapter.

  z       the four columns, 4000 lots
  sets    CO of each lot.  asRun, tightT (3 K), moreSteam (+1 %), tightSteam (0.25 %):
          4000 lots; at550 (550 K) 1000; onlyT, onlySteam, onlyP, onlyActivity, onlyT550:
          one input moves, 500; wild (steam scatter 1 %) and wildTightT (the same with
          3 K) 1000: the ranking of the remedies under another declared scatter
  drift   lots 1..70 with the activity falling 1.5 % of its first value per lot after
          lot 25; without drift the same lots are the first 70 of asRun
  tamper  lots 1..400, the steam set point corrected after each lot by
          (CO - 6.0)/GAIN of its value; sequential
  curves  CO against temperature at activity 1 and 0.7 and in a reactor 100 times
          longer, against steam, against activity
  slopes  the runs at +- one declared scatter around 537 and 550 K

  python3 bin/curate/c416_quality_rows.py            write the table (about 22 000 runs, 15 to 60 min)
  python3 bin/curate/c416_quality_rows.py --check    run again a SAMPLE of the rows (the first 50 lots of
                                                     each set, the drift, the curves) and compare
Two processes at a time.  Each finished run goes to a partial file beside the temporary
folder, named by the case and the engine, and an interrupted recording resumes from it.

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/reactors/pfr02_reversible_wgs"
OUT = ROOT / "gui/src/ui/methods/qualityControlTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
WORKERS = 2

SEED, LOTS, SAMPLE = 416, 4000, 50
BASE = {"T": 537.0, "steam": 0.5, "P": 1.0e6, "activity": 1.0}
SCATTER = {"T": 6.0, "steam": 0.005, "P": 0.01, "activity": 0.05}     # K, then fractions of the value
NAMES = ("T", "steam", "P", "activity")
CO_FEED, V_R, A = 0.5, 0.01, 1.0e6
SETS = {
    "asRun": dict(n=LOTS), "tightT": dict(n=LOTS, sT=3.0), "moreSteam": dict(n=LOTS, steam=0.505), "tightSteam": dict(n=LOTS, sSteam=0.0025),
    "at550": dict(n=1000, T=550.0),
    "onlyT": dict(n=500, vary="T"), "onlySteam": dict(n=500, vary="steam"), "onlyP": dict(n=500, vary="P"), "onlyActivity": dict(n=500, vary="activity"),
    "onlyT550": dict(n=500, vary="T", T=550.0),
    "wild": dict(n=1000, sSteam=0.01), "wildTightT": dict(n=1000, sSteam=0.01, sT=3.0),
}
DRIFT = {"lots": 70, "steady": 25, "perLot": 0.015}
TAMPER = {"lots": 400, "target": 6.0, "gain": 24.6}                   # gain: % CO per unit of relative steam
CURVE_T = list(range(470, 500, 5)) + list(range(500, 580, 2)) + list(range(580, 721, 10))


def r5(v):
    return float("%.5g" % v)


def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c.resolve()
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


class Engine:
    """Runs of the copy, two at a time, each remembered by its five inputs."""

    def __init__(self, remember):
        self.exe, self.local, self.lock = binary(), threading.local(), threading.Lock()
        self.tmp = Path(tempfile.mkdtemp(prefix="c416_"))
        self.flow, self.rate = (CASE / "system/flowsheetDict").read_text(), (CASE / "constant/reactions").read_text()
        for text, pattern in ((self.flow, r"V_R\s+1\.0e-2;"), (self.rate, r"\bA\s+1\.0e6;")):
            if len(re.findall(pattern, text)) != 1:
                sys.exit("pfr02: `%s` left the case; the recorder writes there" % pattern)
        self.done, self.runs, self.partial = {}, 0, None
        if remember:
            h = hashlib.sha256(self.exe.read_bytes())
            for f in sorted(p for p in CASE.rglob("*") if p.is_file()):
                h.update(f.read_bytes())
            self.partial = Path(tempfile.gettempdir()) / ("c416_partial_%s.jsonl" % h.hexdigest()[:16])
            if self.partial.exists():
                for line in self.partial.read_text().splitlines():
                    try:
                        key, co = json.loads(line)
                        self.done[key] = co
                    except ValueError:
                        pass                                          # the line an interruption cut
                print("resuming: %d runs in %s" % (len(self.done), self.partial), flush=True)

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def co(self, T, steam, P, activity, volume=V_R):
        """CO of the dry product gas, mol %."""
        key = "%.10g %.10g %.10g %.10g %.10g" % (T, steam, P, activity, volume)
        if key in self.done:
            return self.done[key]
        if not hasattr(self.local, "case"):
            self.local.case = Path(tempfile.mkdtemp(dir=self.tmp)) / "case"
            shutil.copytree(CASE, self.local.case, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        case = self.local.case
        (case / "0/feed").write_text("componentMolarFlows\n{\n    CO    %.10g kmol/h;\n    water    %.10g kmol/h;\n}\nT    %.10g K;\nP    %.10g Pa;\nphase    gas;\n" % (CO_FEED, steam, T, P))
        (case / "system/flowsheetDict").write_text(re.sub(r"V_R\s+1\.0e-2;", "V_R %.10g;" % volume, self.flow))
        (case / "constant/reactions").write_text(re.sub(r"\bA\s+1\.0e6;", "A %.10g;" % (A * activity), self.rate))
        shutil.rmtree(case / "converged", ignore_errors=True)
        p = subprocess.run([str(self.exe), "."], cwd=case, env=ENV, capture_output=True, text=True)
        out = case / "converged/products"
        if p.returncode != 0 or not out.exists():
            sys.exit("a lot did not run (%s), rc %d: %s" % (key, p.returncode, (p.stdout + p.stderr)[-500:]))
        f = {m[0]: float(m[1]) for m in re.findall(r"^\s+(\w+)\s+([-\d.e+]+)\s+kmol/h;", out.read_text(), flags=re.M)}
        co = 100 * f["CO"] / (f["CO"] + f["CO2"] + f["H2"])
        with self.lock:
            self.done[key], self.runs = co, self.runs + 1
            if self.partial:
                with open(self.partial, "a") as g:
                    g.write(json.dumps([key, co]) + "\n")
        return co

    def many(self, jobs):
        with ThreadPoolExecutor(WORKERS) as pool:
            return [r5(v) for v in pool.map(lambda j: self.co(**j), jobs)]


def draw():
    rng = random.Random(SEED)
    return [[round(rng.gauss(0, 1), 4) for _ in NAMES] for _ in range(LOTS)]


def lot(z, vary=None, sT=SCATTER["T"], sSteam=SCATTER["steam"], n=None, **centre):
    b = dict(BASE, **centre)
    zT, zS, zP, zA = (v if vary in (None, k) else 0.0 for k, v in zip(NAMES, z))
    return dict(T=b["T"] + sT * zT, steam=b["steam"] * (1 + sSteam * zS), P=b["P"] * (1 + SCATTER["P"] * zP),
                activity=b["activity"] * (1 + SCATTER["activity"] * zA))


def drift_job(i, z):
    return lot(z, activity=1.0 - DRIFT["perLot"] * max(0, i + 1 - DRIFT["steady"]))


def tamper(engine, z, lots):
    """After each lot the operator moves the steam set point by the deviation just seen."""
    steam, co, sets = BASE["steam"], [], []
    for i in range(lots):
        y = engine.co(**lot(z[i], steam=steam))
        co.append(r5(y))
        sets.append(r5(steam))
        steam *= 1 + (y - TAMPER["target"]) / TAMPER["gain"]
    return {"co": co, "steam": sets}


def curves(engine):
    at = lambda **k: dict(BASE, **k)
    ratio = [round(0.94 + 0.01 * i, 2) for i in range(13)]
    act = [round(1.1 - 0.05 * i, 2) for i in range(13)]
    slopes = {}
    for T in (537.0, 550.0):
        rows = {"base": engine.many([at(T=T)])[0]}
        for k in NAMES:
            d = SCATTER[k] if k == "T" else BASE[k] * SCATTER[k]
            c = T if k == "T" else BASE[k]
            rows[k] = engine.many([at(**{"T": T, k: c - d}), at(**{"T": T, k: c + d})])
        slopes["%.0f" % T] = rows
    return {
        "curveT": {"T": CURVE_T, "co": engine.many([at(T=float(t)) for t in CURVE_T]), "old": engine.many([at(T=float(t), activity=0.7) for t in CURVE_T]),
                   "long": engine.many([at(T=float(t), volume=100 * V_R) for t in CURVE_T])},
        "curveSteam": {"ratio": ratio, "co": engine.many([at(steam=0.5 * r) for r in ratio])},
        "curveActivity": {"activity": act, "co": engine.many([at(activity=a) for a in act])},
        "slopes": slopes,
    }


def build(engine):
    z = draw()
    out = {
        "_comment": "RECORDED native runs by bin/curate/c416_quality_rows.py; --check runs a sample of them again. Do not edit.",
        "seed": SEED, "base": BASE, "scatter": SCATTER, "coFeed": CO_FEED, "driftSpec": DRIFT, "tamperSpec": TAMPER,
        "setSpec": SETS, "z": {k: [row[j] for row in z] for j, k in enumerate(NAMES)}, **curves(engine),
    }
    gain = (out["slopes"]["537"]["steam"][0] - out["slopes"]["537"]["steam"][1]) / (2 * SCATTER["steam"])
    if abs(gain / TAMPER["gain"] - 1) > 0.02:
        sys.exit("the steam slope is %.2f %% CO per unit and the tampering uses %.2f" % (gain, TAMPER["gain"]))
    out["drift"] = engine.many([drift_job(i, z[i]) for i in range(DRIFT["lots"])])
    out["tamper"] = tamper(engine, z, TAMPER["lots"])
    out["sets"] = {}
    for name, spec in SETS.items():
        out["sets"][name] = engine.many([lot(row, **spec) for row in z[:spec["n"]]])
        print("%s: %d lots, %d runs so far" % (name, spec["n"], engine.runs), flush=True)
    return out


def text_of(table):
    """JSON with one line for each column of numbers."""
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", "", m.group(1)) + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def check(engine):
    if not OUT.exists():
        print("c416_quality_rows: no table; run bin/curate/c416_quality_rows.py")
        return 1
    have, z, bad = json.loads(OUT.read_text()), draw(), []

    def same(what, new, old):
        if new != old:
            bad.append("%s: %s" % (what, next(("row %d is %s, the run gives %s" % (i + 1, a, b) for i, (a, b) in enumerate(zip(old, new)) if a != b), "length") if isinstance(new, list) else "changed"))

    if OUT.read_text() != text_of(have):
        bad.append("the file is not in the form this recorder writes")
    for k, v in (("seed", SEED), ("base", BASE), ("scatter", SCATTER), ("driftSpec", DRIFT), ("tamperSpec", TAMPER), ("setSpec", SETS)):
        same(k, v, have.get(k))
    for j, k in enumerate(NAMES):
        same("z." + k, [row[j] for row in z], have["z"][k])
    for k, v in curves(engine).items():
        same(k, v, have[k])
    same("drift", engine.many([drift_job(i, z[i]) for i in range(DRIFT["lots"])]), have["drift"])
    t = tamper(engine, z, SAMPLE)
    for k in t:
        same("tamper." + k, t[k], have["tamper"][k][:SAMPLE])
    for name, spec in SETS.items():
        same(name, engine.many([lot(row, **spec) for row in z[:SAMPLE]]), have["sets"][name][:SAMPLE])
        if len(have["sets"][name]) != spec["n"]:
            bad.append("%s holds %d lots, not %d" % (name, len(have["sets"][name]), spec["n"]))
    total = sum(s["n"] for s in SETS.values()) + DRIFT["lots"] + TAMPER["lots"]
    lots = SAMPLE * (len(SETS) + 1) + DRIFT["lots"]
    print("c416_quality_rows --check: a SAMPLE, not the whole table: %d of its %d lots and every point of its curves were run again (%d runs)" % (lots, total, engine.runs))
    for b in bad:
        print("  STALE " + b)
    if bad:
        print("  run bin/curate/c416_quality_rows.py")
    return 1 if bad else 0


def main(argv):
    engine = Engine(remember="--check" not in argv)
    try:
        if "--check" in argv:
            return check(engine)
        OUT.write_text(text_of(build(engine)))
        print("wrote %s (%d kB, %d new runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, engine.runs))
        return 0
    finally:
        engine.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
