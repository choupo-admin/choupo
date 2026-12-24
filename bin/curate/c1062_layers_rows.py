#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_layers_rows -- writes gui/src/ui/methods/layersOfProtectionTable.json from native runs.

The chapter `layers-of-protection` (BACKLOG C1062) reads here every time and every temperature
that the engine gives it.  Four shipped cases are copied into a temporary folder and changed there:

  batch26_cooling_failure   the whole charge in the vessel, the cooling lost at 0 (and at 600 s); a
                            tank of cold solvent S is added and emptied into the reactor (the quench)
  batch27_semibatch_dosing  the same charge with B in 16 equal portions, one every 900, 450, 225, 120
                            or 60 s; the cooling is lost 1 s after the third portion; the feed goes on
                            until k more portions are in, for every k from 0 to 13
  bubble01_...              the boiling point of the mass at 1.013 bar, for each composition above
  ctrl25_...                a tank whose ethanol feed steps up by ten times the shipped step at 600 s;
                            the engine refuses the overflow and the instant is read from its message

The engine has no alarm and no trip.  A trip "at 340 K" is a second run whose action stands at the
instant at which the first one crossed 340 K.  Those runs are made with the real stop time and must
repeat the run with the same number of portions.

It STOPS if a first-law hand value of a finished run differs by more than 0.01 K, if the peak
temperature does not grow with the portions, if the window does not shrink with the interval, or if
the tank does not overflow.

  python3 bin/curate/c1062_layers_rows.py            write the table (about 160 runs, one at a time, 2 min)
  python3 bin/curate/c1062_layers_rows.py --check    run all of it again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/layersOfProtectionTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BATCH = ROOT / "tutorials/batch/reactor/batch26_cooling_failure"
DOSED = ROOT / "tutorials/batch/reactor/batch27_semibatch_dosing"
BUBBLE = ROOT / "tutorials/props/thermo/bubble01_reaction_mass_boiling_point"
TANK = ROOT / "tutorials/ctrl/ctrl25_tank_imposed_outflow_step"

T0, T_COLD = 330.0, 293.15                                   # K: process temperature, cold solvent
ALARM, TRIP, OPERATOR = 335.0, 340.0, 600                    # K, K, s: declared by the chapter
INTERVALS, PORTIONS, BEFORE = (900, 450, 225, 120, 60), 16, 3
QUENCH_AT, QUENCH_MOL, QUENCH = (60, 120, 240, 300), (5, 10, 15, 20, 30), 15
BUBBLE_MOL = (5, 10, 11, 12, 13, 14, 15, 20, 30)
CP = {"reactantA": 160.0, "reactantB": 140.0, "productP": 300.0, "solventS": 170.0}   # J/(mol K), the records'
HEAT, N_A, N_B, N_S = 60000.0, 5.0, 5.0, 15.0                # J per mol of B; mol
KEYS = tuple(CP)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return str(c.resolve())
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def r(v, n=2):
    return round(v, n)


def put(pattern, new, text, what):
    out, n = re.subn(pattern, new, text, flags=re.M)
    if n != 1:
        sys.exit("%s: `%s` found %d times; the shipped case changed" % (what, pattern, n))
    return out


class Runs:
    def __init__(self):
        self.tmp, self.n = Path(tempfile.mkdtemp(prefix="c1062_")), 0

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def copy(self, case):
        d = self.tmp / "case"
        shutil.rmtree(d, ignore_errors=True)
        shutil.copytree(case, d, ignore=shutil.ignore_patterns("reports", "expected", "converged"))
        return d

    def go(self, d, name, ok=(0,)):
        self.n += 1
        p = subprocess.run([binary(name), "."], cwd=d, env=ENV, capture_output=True, text=True)
        if p.returncode not in ok:
            sys.exit("%s stopped with %d: %s" % (name, p.returncode, (p.stdout + p.stderr)[-600:]))
        return p.stdout + p.stderr

    def batch(self, case, units, recipe, end, every, extra=None):
        d = self.copy(case)
        f = d / "system/flowsheetDict"
        text = f.read_text()
        keep = text[:text.index("\nunits\n")] if units else text[:text.index("\nrecipe\n")]
        f.write_text(keep + (units or "") + "\nrecipe\n(\n" + "".join("    { %s }\n" % e for e in recipe) + ");\n")
        c = d / "system/controlDict"
        c.write_text(put(r"writeInterval\s+\d+", "writeInterval %g" % every, put(r"endTime\s+\d+", "endTime %g" % end, c.read_text(), "endTime"), "writeInterval"))
        for name, body in (extra or {}).items():
            (d / name).write_text(body)
        self.go(d, "choupoBatch")
        rows = []
        for x in csv.DictReader(open(d / "trajectory.csv")):
            rows.append(dict(t=float(x["t"]), T=float(x["reactor.T"]), n={k: 1000 * float(x["reactor.n_" + k]) for k in KEYS}))
        return rows

    def boils(self, n):
        """Bubble point of a mass of n mol at 1.013 bar, K."""
        d, total = self.copy(BUBBLE), sum(n.values())
        f = d / "system/propsDict"
        text = f.read_text()
        for k in KEYS:
            text = put(r"^(\s+%s\s+)[0-9.eE+-]+;" % k, lambda m, k=k: "%s%.9f;" % (m.group(1), n[k] / total), text, k)
        f.write_text(text)
        m = re.search(r"T_bubble[^0-9\n]*([0-9.]+)", self.go(d, "choupoProps"))
        if not m:
            sys.exit("no T_bubble in the output of choupoProps")
        return float(m.group(1))


def crossing(rows, T, after=0.0):
    """Instant of the first crossing of T, on the straight line between two rows."""
    for a, b in zip(rows, rows[1:]):
        if b["t"] > after and a["T"] < T <= b["T"]:
            return a["t"] + (T - a["T"]) / (b["T"] - a["T"]) * (b["t"] - a["t"])
    return None


def curve(rows, t0, t1, every):
    """Temperature every `every` s from t0, the time counted from t0."""
    at = {round(x["t"], 6): x["T"] for x in rows}
    t = [i * every for i in range(int((t1 - t0) / every) + 1)]
    return {"every": every, "T": [r(at[round(t0 + v, 6)], 2) for v in t]}


COOLING_LOST = "time %g; action setParameter; unit reactor; key adiabatic; value 1;"
BATCH_UNITS = """
units
(
    { name reactor; type batchReactor; operation { mode isothermal; T_setpoint 330 K; } reaction AB_to_P; }
    { name quenchTank; type batchAccumulator; }
);
"""


def batch_part(run):
    held = (DOSED / "0/internalStates/dosingTank").read_text()

    def quenched(fail, at=None, mol=QUENCH, end=3000, every=1):
        q = put(r'"dosingTank"', '"quenchTank"', held, "dosingTank")
        q = put(r"T\s+330\.0 K", "T %.2f K" % T_COLD, q, "T")
        q = put(r"totalMoles\s+[\d.]+", "totalMoles %g" % (mol / 1000), q, "totalMoles")
        q = put(r"reactantB 1\.0", "reactantB 0.0", put(r"solventS 0\.0", "solventS 1.0", q, "S"), "B")
        recipe = [COOLING_LOST % fail] + (["time %g; action transfer; from quenchTank; to reactor; fraction 1;" % at] if at is not None else [])
        return run.batch(BATCH, BATCH_UNITS, recipe, end, every, {"0/internalStates/quenchTank": q})

    free = quenched(0, end=1200)
    mass = {"reactantA": N_A, "reactantB": N_B, "productP": 0.0, "solventS": N_S}
    boil, C = run.boils(mass), sum(mass[k] * CP[k] for k in KEYS)
    hot = T0 + HEAT * N_B / C
    if abs(free[-1]["T"] - hot) > 0.01:
        sys.exit("batch: the run ends at %.3f K and the first law gives %.3f" % (free[-1]["T"], hot))
    alarm, trip, boiling = (crossing(free, T) for T in (ALARM, TRIP, boil))

    def quench_row(at, mol):
        q = quenched(0, at, mol)
        i = next(j for j, x in enumerate(q) if x["t"] == at)
        hand, last = (C * hot + CP["solventS"] * mol * T_COLD) / (C + CP["solventS"] * mol), q[-1]
        if last["n"]["reactantB"] < 1e-4 and abs(last["T"] - hand) > 0.01:
            sys.exit("quench of %g mol at %g s ends at %.3f K, by hand %.3f" % (mol, at, last["T"], hand))
        return {"at": at, "mol": mol, "before": r(q[i - 1]["T"]), "left": r(q[i - 1]["n"]["reactantB"], 3), "mixed": r(q[i]["T"]),
                "peak": r(max(x["T"] for x in q[i:])), "end": r(last["T"]), "leftAtEnd": r(last["n"]["reactantB"], 3), "hand": r(hand), "curve": curve(q, 0, 600, 5)}

    late = quenched(600)
    n600 = next(x["n"] for x in late if x["t"] == 600)
    late_boil = run.boils(n600)
    if late[-1]["T"] >= late_boil:
        sys.exit("the batch that fails at 600 s boils")
    by_mol = [quench_row(120, m) for m in QUENCH_MOL]
    for q in by_mol:
        del q["curve"]
    return {
        "alarm": r(alarm, 1), "trip": r(trip, 1), "boils": r(boiling, 1), "boilingPoint": r(boil), "end": r(free[-1]["T"]), "heatCapacity": C,
        "curve": curve(free, 0, 600, 5),
        "failsAt600": {"left": r(n600["reactantB"], 3), "alarm": r(crossing(late, ALARM, 600) - 600, 1), "end": r(late[-1]["T"]), "boilingPoint": r(late_boil)},
        "quenchByTime": [quench_row(t, QUENCH) for t in QUENCH_AT],
        "quenchOnTrip": quench_row(math.ceil(trip), QUENCH),
        "quenchByAmount": by_mol,
        "quenchedBoilingPoint": [{"mol": m, "T": r(run.boils(dict(mass, solventS=N_S + m)))} for m in BUBBLE_MOL],
    }


def dosed_part(run, dt):
    fail = (BEFORE - 1) * dt + 1
    end = PORTIONS * dt + 3600

    def dosed(k=None, stop=None, failure=True, every=1, end=end):
        """k more portions after the failure (None: all of them), or the feed stopped at `stop`."""
        if k is not None and k < PORTIONS - BEFORE:
            stop = (BEFORE + k) * dt - 1 if k else fail
        recipe = [COOLING_LOST % fail] if failure else []
        if stop is not None:
            recipe.append("time %g; action transfer; from dosingTank; to heldFeed; fraction 1;" % stop)
        recipe += ["time %d; action transfer; from dosingTank; to reactor; fraction %.13f;" % (i * dt, 1.0 / (PORTIONS - i)) for i in range(PORTIONS)]
        return run.batch(DOSED, None, recipe, end, every)

    def peak(rows):
        return max(x["T"] for x in rows)

    normal = dosed(failure=False)
    k330 = 1.0e8 * math.exp(-7.0e4 / (8.314462618 * T0))
    most = max(x["n"]["reactantB"] for x in normal)
    free = dosed()
    n = next(x["n"] for x in free if x["t"] == fail)
    boil = run.boils(n)
    alarm, trip, boiling = (crossing(free, T, fail) for T in (ALARM, TRIP, boil))
    C0, table = sum(n[q] * CP[q] for q in KEYS), []
    for k in range(PORTIONS - BEFORE + 1):
        rows = free if k == PORTIONS - BEFORE else dosed(k, every=1 if dt < 900 else 2)
        add = k * N_B / PORTIONS
        hand, last = T0 + HEAT * (n["reactantB"] + add) / (C0 + add * CP["reactantB"]), rows[-1]
        if last["n"]["reactantB"] < 1e-4 and abs(last["T"] - hand) > 0.01:
            sys.exit("%d s, %d portions: the run ends at %.3f K, by hand %.3f" % (dt, k, last["T"], hand))
        table.append(r(peak(rows)))
    if any(b <= a for a, b in zip(table, table[1:])):
        sys.exit("%d s: the peak does not grow with the portions: %s" % (dt, table))
    last_k = max(k for k, T in enumerate(table) if T < boil)
    #  the portion that must not enter: number last_k + 1 after the failure
    deadline = (BEFORE + last_k) * dt - fail

    def stopped(t):
        k = sum(1 for i in range(BEFORE, PORTIONS) if i * dt < t)
        rows = dosed(stop=math.ceil(t), every=1 if dt < 900 else 2)
        if abs(peak(rows) - table[k]) > 0.011:
            sys.exit("%d s: the feed stopped at %.0f s peaks at %.2f K and %d portions at %.2f" % (dt, t, peak(rows), k, table[k]))
        return rows, {"after": r(t - fail, 1), "portions": k, "peak": r(peak(rows))}

    span = 1.12 * (boiling - fail)
    every = max(1, round(span / 150))
    trip_rows, on_trip = stopped(trip)
    saw = max(1, dt // 25)
    keep = [x for x in normal if x["t"] <= PORTIONS * dt]
    return {
        "interval": dt, "mostB": r(most, 3), "duty": r(k330 * most * HEAT, 1), "boilingPoint": r(boil), "leftAtFailure": r(n["reactantB"], 3),
        "alarm": r(alarm - fail, 1), "trip": r(trip - fail, 1), "boils": r(boiling - fail, 1), "end": r(free[-1]["T"]),
        "peakByPortions": table, "lastUsefulPortions": last_k, "deadline": deadline, "window": r(deadline - (alarm - fail), 1),
        "stopAtAlarm": stopped(alarm)[1], "stopOnTrip": on_trip, "stopByOperator": stopped(alarm + OPERATOR)[1],
        "curve": {"free": curve(free, fail, fail + span, every), "last": curve(dosed(last_k), fail, fail + span, every), "trip": curve_any(trip_rows, fail, fail + span, every)},
        "normalB": {"every": saw, "mol": [r(x["n"]["reactantB"], 3) for x in keep if x["t"] % saw == 0]},
    }


def curve_any(rows, t0, t1, every):
    """As curve(), with a straight line between rows where the run wrote fewer."""
    out, i = [], 0
    for j in range(int((t1 - t0) / every) + 1):
        t = t0 + j * every
        while i + 1 < len(rows) and rows[i + 1]["t"] <= t:
            i += 1
        a, b = rows[i], rows[min(i + 1, len(rows) - 1)]
        out.append(r(a["T"] + ((t - a["t"]) / (b["t"] - a["t"]) if b["t"] > a["t"] else 0) * (b["T"] - a["T"])))
    return {"every": every, "T": out}


def tank_part(run):
    d = run.copy(TANK)
    f, c = d / "system/flowsheetDict", d / "system/controlDict"
    f.write_text(put(r"^(\s+step\s+)5\.5555556e-5;", r"\g<1>5.5555556e-4;", f.read_text(), "step"))
    c.write_text(put(r"writeInterval\s+\d+", "writeInterval 4", c.read_text(), "writeInterval"))
    log = run.go(d, "choupoCtrl", ok=(2,))
    m = re.search(r"OVERFLOWED at t = (\d+) s", log)
    if not m:
        sys.exit("the tank did not overflow")
    rows = [dict(t=float(x["t"]), T=float(x["tank.level"])) for x in csv.DictReader(open(d / "trajectory.csv"))]
    return {"step": 600, "height": 0.5, "start": 0.25, "alarmLevel": 0.4, "alarm": r(crossing(rows, 0.4) - 600, 1), "overflow": int(m.group(1)) - 600}


def build(run):
    batch = batch_part(run)
    dosed = [dosed_part(run, dt) for dt in INTERVALS]
    w = [d["window"] for d in dosed]
    if any(b >= a for a, b in zip(w, w[1:])):
        sys.exit("the window does not shrink with the interval: %s" % w)
    if not batch["boils"] < dosed[-1]["boils"]:
        sys.exit("the batch boils later than the fastest dosing")
    return {
        "_comment": "RECORDED native runs by bin/curate/c1062_layers_rows.py; --check runs them again. Do not edit.",
        "declared": {"T0": T0, "alarm": ALARM, "trip": TRIP, "operator": OPERATOR, "coldSolvent": T_COLD, "quench": QUENCH, "portions": PORTIONS, "before": BEFORE},
        "batch": batch, "dosed": dosed, "tank": tank_part(run),
    }


def text_of(table):
    """JSON with one line for each column of numbers."""
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", "", m.group(1)) + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def differences(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [d for k in sorted(set(a) | set(b)) for d in differences(a.get(k), b.get(k), path + "." + k)]
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return [d for i, (x, y) in enumerate(zip(a, b)) for d in differences(x, y, "%s[%d]" % (path, i))]
    return [] if a == b else ["%s: the table has %s, the run gives %s" % (path[1:], str(a)[:60], str(b)[:60])]


def main(argv):
    run = Runs()
    try:
        new = json.loads(json.dumps(build(run)))
        if "--check" in argv:
            if not OUT.exists():
                print("c1062_layers_rows: no table; run bin/curate/c1062_layers_rows.py")
                return 1
            bad = differences(json.loads(OUT.read_text()), new)
            if OUT.read_text() != text_of(json.loads(OUT.read_text())):
                bad.append("the file is not in the form this recorder writes")
            print("c1062_layers_rows --check: %d runs, %d differences" % (run.n, len(bad)))
            for b in bad[:20]:
                print("  STALE " + b)
            if bad:
                print("  run bin/curate/c1062_layers_rows.py")
            return 1 if bad else 0
        OUT.write_text(text_of(new))
        print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, run.n))
        return 0
    finally:
        run.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
