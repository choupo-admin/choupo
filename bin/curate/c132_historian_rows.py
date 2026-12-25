#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c132_historian_rows -- writes gui/src/ui/methods/plantHistorianTable.json from native runs.

The chapter `plant-historian` (BACKLOG C132) reads here every number that the engine gives it.
The plant is a jacketed water tank (`dynamicTank`) with two PI loops, written from
ctrl/ctrl21_tank_level_control, whose constant/ is used unchanged.

Fourteen days are 106 runs of choupoCtrl chained end to end, because the conductance of the wall
and the setpoint are constants of one run.  A restart drops the PID's integral; the next run gets
it back in its bias, MV_last - (Kp - Ki dt) e_last, and `restart` measures what the chaining costs.
A thermometer that reads d too high under a controller that holds the READING at SP is the
controller that holds the tank at SP - d: the drift is a staircase of setpoints, and the record
gets T + d.

What the engine does not make, this script adds after the runs, with a declared seed: noise on
seven tags, a steady error of three meters, and two gaps.  The controllers never saw any of it.

  tags      eight tags, means of six scans of 300 s (30 min), null where the instrument was silent
  truth     what no historian knows: the temperature of the tank and the conductance of its wall
  windows   means over windows of the runs themselves, without noise
  alarms    episodes of |TT-101 - setpoint| > 1 K on the scans
  scans     one ordinary day, scan by scan: the energy residual with its accumulation term
  rivals    the two other stories: a thermometer that drifts low (days 4.5 to 8.5) and water lost
            after the feed meter (days 9.5 to 11.5), with the same noise
  valve, agitator   two short windows, scan by scan
  manual    the hours after the valve is freed, had the controller stood on manual

  python3 bin/curate/c132_historian_rows.py            write the table (some 215 runs, 3 min)
  python3 bin/curate/c132_historian_rows.py --check    run again the first 4.5 days, the valve, and
                                                       the last half day of each rival; compare
"""
import csv
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/ctrl/ctrl21_tank_level_control"
OUT = ROOT / "gui/src/ui/methods/plantHistorianTable.json"
HEADER = (CASE / "system/controlDict").read_text().split("tier")[0]

DAY, HOUR, DT, BLOCK = 86400.0, 3600.0, 300.0, 6             # s; scans in one stored point
SP, T_FEED, SWING = 333.15, 293.15, 3.0                      # K
UA0, LEVEL, DIAMETER = 1000.0, 2.0, 2.0                      # W/K, m, m
KP, KI = 10.0, 10.0 / 10470.0                                # K/K, 1/s
LKP, LKI = -0.343, -1.7e-4                                   # kmol/s per m, per m s
JACKET = (293.15, 433.15)                                    # K, the limits of the controller's output
SEED = 132
SIGMA = {"TT": 0.05, "TI100": 0.1, "TI102": 0.3, "F100": 0.01, "F102": 0.01, "Q": 0.02, "LT": 0.002}   # K, K, K, -, -, -, m
METER = {"F100": 0.992, "F102": 1.005, "Q": 1.015}
GAPS = {"Q": (5.20, 5.25), "TI100": (6.4, 6.6)}              # days
DIGITS = {"TT": 2, "TI100": 2, "TI102": 2, "OP": 2, "F100": 3, "F102": 3, "Q": 2, "LT": 4}
EVENTS = {"feed": (2.5, 4.0), "wall": (4.5, 8.5), "thermometer": (9.5, 11.5), "valve": (12.0, 12.75), "agitator": (13.25, 13.5)}
FOULED, DRIFT, STIRLESS = 700.0, 3.0, 0.4                    # W/K at the end, K at the end, factor on UA
LATE = {"wall": 42, "thermometer": 36}                       # the stair from which the check repeats a rival: half a day before its end
LOW_DRIFT, LOST = 9.6, 0.074                                 # K at the end, part of the feed at the end


def r(v, n=5):
    return None if v is None else float("%.*g" % (n, v))


class Plant:
    """The tank on its clock: every segment is one run of choupoCtrl from the end of the last."""
    runs, wall, worst_mass, worst_energy = 0, 0.0, 0.0, 0.0

    def __init__(self, state=None):
        s = state or {"t": 0.0, "T": SP, "n": None, "tc": 393.409, "lc": 0.02}
        self.t, self.T, self.n, self.tc, self.lc = (s[k] for k in ("t", "T", "n", "tc", "lc"))
        self.rows = []

    def state(self):
        return {k: v if v is None else float("%.15g" % v) for k, v in (("t", self.t), ("T", self.T), ("n", self.n), ("tc", self.tc), ("lc", self.lc))}

    def to(self, day, **how):
        self.seg(day * DAY - self.t, **how)

    def seg(self, dur, UA=UA0, sp=SP, F=0.020, cold=0.0, stuck=None, **notes):
        """One run.  stuck: jacket frozen at this temperature; the controller then writes to a second, idle tank, so that its output goes on."""
        steps = round(dur / DT)
        if steps < 1 or abs(dur - steps * DT) > 1e-6:
            sys.exit("a segment of %g s is no whole number of scans" % dur)
        idle = stuck is not None
        jacket = stuck if idle else min(max(self.tc, JACKET[0]), JACKET[1])
        with tempfile.TemporaryDirectory(prefix="c132_") as tmp:
            d = Path(tmp) / "tank"
            (d / "system").mkdir(parents=True)
            (d / "0/internalStates").mkdir(parents=True)
            shutil.copytree(CASE / "constant", d / "constant")
            feed = HEADER + "componentMolarFlows\n{\n    water  %.10g kmol/s;\n}\nT               %.10g K;\nP               101325.0 Pa;\n"
            holdup = HEADER + 'recordType  internalState;\nunit        "%s";\nequipment   dynamicTank;\nholdup\n{\n    T %.15g K;\n    P 101325 Pa;\n    %s\n}\n'
            (d / "0/feed").write_text(feed % (F, T_FEED + cold))
            (d / "0/internalStates/tank").write_text(holdup % ("tank", self.T, "level %g;\n    molarComposition { water 1.0; }" % LEVEL if self.n is None else "holdupMolar { water %.15g kmol; }" % self.n))
            tank = "    { name %s; type dynamicTank; in %s; outputs ( %s );\n      operation { geometry { shape verticalCylinder; diameter %g m; height %g m; } outflow { mode flow; F %.10g kmol/s; } UA %.10g; T_jacket %.10g K; } }\n"
            units = tank % ("tank", "feed", "product", DIAMETER, 4, self.lc, UA, jacket)
            pid = "    { name %s; type PID; measurement { unit tank; cv %s; } actuator { unit %s; mv %s; } setpoint %.12g; gains { Kp %.10g; Ki %.10g; Kd 0; } output { min %g; max %g; bias %.12g; } }\n"
            loops = "    { name FeedT; type Signal; actuator { unit tank; mv T_in; } signal { type sine; mean %.10g; amplitude %.10g; period %g; phase %.12g; } }\n" % (T_FEED + cold, SWING, DAY, 2 * math.pi * (self.t % DAY) / DAY)
            if idle:
                units += tank % ("spare", "feed2", "product2", 0.2, 1, 1e-5, 0.0, 300.0)
                (d / "0/feed2").write_text(feed % (1e-5, 300.0))
                (d / "0/internalStates/spare").write_text(holdup % ("spare", 300.0, "level 0.5;\n    molarComposition { water 1.0; }"))
                loops += "    { name Stuck; type Schedule; actuator { unit tank; mv T_jacket; } schedule ( { time 0; value %.12g; } ); }\n" % stuck
            loops += pid % ("TC", "T", "spare" if idle else "tank", "T_jacket", sp, KP, KI, *JACKET, self.tc)
            loops += pid % ("LC", "level", "tank", "F_out", LEVEL, LKP, LKI, 0, 0.1, self.lc)
            (d / "system/flowsheetDict").write_text(HEADER + "units\n(\n" + units + ");\n\ncontrollers\n(\n" + loops + ");\n")
            (d / "system/controlDict").write_text(HEADER + 'tier tutorial;\napplication   choupoCtrl;\ndescription   "a stretch of a plant record";\nverbosity     1;\nstartTime     0;\nendTime       %g;\ndeltaT        %g;\nwriteInterval %g;\nsolutionControl { write false; }\n' % (dur, DT, DT))
            (d / "tank.cho").write_text("")
            began = time.time()
            p = subprocess.run([str(ROOT / "choupoCtrl"), "."], cwd=d, env=dict(os.environ, CHOUPO_HOME=str(ROOT)), capture_output=True, text=True)
            if p.returncode != 0 or not (d / "trajectory.csv").exists():
                sys.exit("day %.3f: rc %d: %s" % (self.t / DAY, p.returncode, (p.stdout + p.stderr)[-1500:]))
            c, b = (self.columns(d / name) for name in ("trajectory.csv", "balanceTrajectory.csv"))
        Plant.runs += 1
        Plant.wall += time.time() - began
        if len(c["t"]) != steps + 1:
            sys.exit("day %.3f: %d rows for %d scans" % (self.t / DAY, len(c["t"]), steps))
        heat, through = b["energy_heat_cum_kJ"], F * dur * 18.0
        mass, energy = max(map(abs, b["mass_residual_kg"])), max(map(abs, b["energy_residual_kJ"]))
        if mass > 1e-6 * through or energy > 1e-6 * F * dur * 285830:      # of the water through and of its enthalpy of formation
            sys.exit("day %.3f: the run does not close: %g kg, %g kJ" % (self.t / DAY, mass, energy))
        Plant.worst_mass, Plant.worst_energy = max(Plant.worst_mass, mass), max(Plant.worst_energy, energy)
        for i in range(1, steps + 1):
            self.rows.append({"t": self.t + c["t"][i], "T": c["tank.T"][i], "L": c["tank.level"][i], "n": c["tank.n_water"][i], "F": c["tank.F_in"][i], "Fout": c["tank.F_out"][i], "Tin": c["FeedT.MV"][i],
                              "OP": c["TC.MV"][i], "Tj": stuck if idle else c["TC.MV"][i], "Q": (heat[i] - heat[i - 1]) / DT, "UA": UA, "drift": 0.0, "seen": c["tank.F_in"][i], **notes})
        self.T, self.n = c["tank.T"][-1], c["tank.n_water"][-1]
        self.tc = c["TC.MV"][-1] - (KP - KI * DT) * (sp - c["TC.PV"][-1])
        self.lc = c["LC.MV"][-1] - (LKP - LKI * DT) * (LEVEL - c["LC.PV"][-1])
        self.t += dur

    @staticmethod
    def columns(path):
        rows = list(csv.reader(path.open()))
        return {h: [float(q[i]) for q in rows[1:]] for i, h in enumerate(rows[0])}


# ---- the fourteen days, and the other stories ------------------------------------------------------------------

def before_wall(p):
    p.to(1.25)
    p.to(2.5, F=0.024)
    p.to(4.0, F=0.024, cold=-6.0)
    p.to(4.5, F=0.024)


def wall_story(p, first, low, keep=None):
    """Two-hour stairs over days 4.5 to 8.5: the wall loses conductance, or (low) the thermometer drifts low."""
    for k in range(first, 48):
        if keep is not None and k == LATE["wall"]:
            keep.update(p.state())
        F, x = 0.024 if p.t < 6.0 * DAY else 0.020, (k + 1) / 48
        if low:
            p.seg(2 * HOUR, sp=SP + LOW_DRIFT * x, F=F, drift=-LOW_DRIFT * x)
        else:
            p.seg(2 * HOUR, UA=UA0 - (UA0 - FOULED) * x, F=F)


def thermometer_story(p, first, lost, keep=None):
    """One-hour stairs over days 9.5 to 11.5: the thermometer drifts high, or (lost) water leaves after the feed meter."""
    for k in range(first, 48):
        if keep is not None and k == LATE["thermometer"]:
            keep.update(p.state())
        F, x = 0.020 if p.t < 10.25 * DAY else 0.022, (k + 1) / 48
        if lost:
            p.seg(HOUR, F=F * (1 - LOST * x), seen=F)
        else:
            p.seg(HOUR, sp=SP - DRIFT * x, F=F, drift=DRIFT * x)


def stuck_valve(p, at):
    p.to(EVENTS["valve"][1], F=0.022, stuck=at)
    freed = p.state()
    p.to(EVENTS["agitator"][0], F=0.022)
    return freed


# ---- what the script adds ----------------------------------------------------------------------------------------

class Instruments:
    """Noise for every scan of the fourteen days, drawn once and in one order, so that any stretch can be made again."""
    def __init__(self):
        rng, n = random.Random(SEED), round(14 * DAY / DT)
        self.z = [{k: rng.gauss(0, s) for k, s in SIGMA.items()} for _ in range(n)]

    def read(self, row):
        i = round(row["t"] / DT) - 1
        z, day = self.z[i], row["t"] / DAY
        out = {"TT": row["T"] + row["drift"] + z["TT"], "TI100": row["Tin"] + z["TI100"], "TI102": row["Tj"] + z["TI102"], "OP": row["OP"], "LT": row["L"] + z["LT"],
               "F100": 1000 * row["seen"] * METER["F100"] * (1 + z["F100"]), "F102": 1000 * row["Fout"] * METER["F102"] * (1 + z["F102"]), "Q": row["Q"] * METER["Q"] * (1 + z["Q"])}
        for k, (a, b) in GAPS.items():
            if a + 1e-9 < day <= b + 1e-9:
                out[k] = None
        return out


def means(scans, keys, digits=DIGITS):
    """Means of six scans; None where fewer than six exist."""
    out = {k: [] for k in keys}
    for i in range(0, len(scans), BLOCK):
        for k in keys:
            v = [s[k] for s in scans[i:i + BLOCK]]
            out[k].append(None if None in v else round(sum(v) / BLOCK, digits[k]))
    return out


def window(rows, a, z, cp):
    """Means of the runs themselves over days a to z.  The two estimates use the reading and the flow that a panel would show."""
    w = [q for q in rows if a * DAY < q["t"] <= z * DAY + 1e-6]
    m = lambda f: sum(map(f, w)) / len(w)                                                                              # noqa: E731
    return {"from": a, "to": z, "F": r(1000 * m(lambda q: q["seen"])), "Fout": r(1000 * m(lambda q: q["Fout"])), "Tin": r(m(lambda q: q["Tin"])), "TT": r(m(lambda q: q["T"] + q["drift"]), 6), "T": r(m(lambda q: q["T"]), 6),
            "Tj": r(m(lambda q: q["Tj"]), 6), "OP": r(m(lambda q: q["OP"]), 6), "Q": r(m(lambda q: q["Q"])), "UA": r(m(lambda q: 1000 * q["Q"] / (q["Tj"] - q["T"] - q["drift"])), 4),
            "E": round(m(lambda q: 1000 * q["seen"] * cp / 1000 * (q["T"] + q["drift"] - q["Tin"]) - q["Q"]), 2)}


def restart():
    """A day and a half in one run and in three: the largest differences."""
    one, three = Plant(), Plant()
    one.to(1.5)
    for day in (0.5, 0.75, 1.5):
        three.to(day)
    out = {k: float("%.1g" % max(abs(p[k] - q[k]) for p, q in zip(one.rows, three.rows))) for k in ("T", "OP", "L")}
    if max(out.values()) > 1e-5:
        sys.exit("a restart shows: %s" % out)
    return out


def short(ins, rows, a, z, keys):
    w = [ins.read(q) for q in rows if a * DAY < q["t"] <= z * DAY + 1e-6]
    return {"from": a, "to": z, **{k: [None if s[k] is None else round(s[k], DIGITS[k]) for s in w] for k in keys}}


SHORT_KEYS = ("TT", "OP", "TI102", "TI100", "Q")
RIVAL_KEYS = ("TT", "TI100", "TI102", "F100", "F102", "Q")


def build():
    ins, states = Instruments(), {}
    seams = restart()
    p = Plant()
    before_wall(p)
    states["wall"] = p.state()
    wall_story(p, 0, False)
    p.to(9.5)
    states["thermometer"] = p.state()
    thermometer_story(p, 0, False)
    p.to(12.0, F=0.022)
    states["valve"], at = p.state(), p.rows[-1]["Tj"]
    states["freed"] = stuck_valve(p, at)
    p.to(13.5, F=0.022, UA=STIRLESS * UA0)
    p.to(14.0, F=0.022)
    campaign = Plant.runs
    rows = p.rows
    scans = [ins.read(q) for q in rows]
    if len(rows) != 4032:
        sys.exit("%d scans in place of 4032" % len(rows))

    #  Molar heat capacity of the water, from the settled first day of the runs.
    q0 = [q for q in rows if 0.25 * DAY < q["t"] <= 1.25 * DAY]
    cp = sum(q["Q"] for q in q0) / sum(q["F"] * (q["T"] - q["Tin"]) for q in q0)
    names = [("normal", 0.25, 1.25), ("load", 1.5, 2.5), ("feed", 3, 4), ("wallEarly", 5.5, 6), ("wallLate", 7.5, 8.5), ("clean", 8.75, 9.5), ("before", 9, 9.5), ("thermometer", 10.5, 11.5), ("valve", 12, 12.75), ("agitator", 13.25, 13.5), ("last", 13.75, 14)]
    windows = {k: window(rows, a, z, cp) for k, a, z in names}
    for k in ("normal", "load", "feed", "clean", "valve"):
        if abs(windows[k]["UA"] / UA0 - 1) > 1e-3:
            sys.exit("window %s: the conductance read back is %g" % (k, windows[k]["UA"]))
    ends = {}
    for k, a, z in (("normal", 0, 1.25), ("load", 1.25, 2.5), ("feed", 2.5, 4.5), ("wall", 4.5, 8.5), ("thermometer", 9.5, 11.5), ("stuck", 12, 12.75), ("freed", 12.75, 13.25), ("agitator", 13.25, 13.5)):
        w = [q for q in rows if a * DAY < q["t"] <= z * DAY + 1e-6]
        ends[k] = {n: [r(min(map(f, w)), 6), r(max(map(f, w)), 6)] for n, f in (("TT", lambda q: q["T"] + q["drift"]), ("T", lambda q: q["T"]), ("Tj", lambda q: q["Tj"]), ("OP", lambda q: q["OP"]))}
        ends[k]["end"] = {n: r(w[-1][n], 6) for n in ("T", "Tj", "OP", "UA")}
        ends[k]["end"]["TT"] = r(w[-1]["T"] + w[-1]["drift"], 6)
        low = min(w, key=lambda q: q["T"])
        ends[k]["lowAt"] = r(low["t"] / DAY, 5)

    alarms = []
    for q, s in zip(rows, scans):
        if abs(s["TT"] - SP) > 1.0:
            day = q["t"] / DAY
            if alarms and day - alarms[-1][1] < 0.05:
                alarms[-1][1] = day
            else:
                alarms.append([day, day])
    alarms = [[round(a, 3), round(z, 3)] for a, z in alarms]
    for a, z in (EVENTS["wall"], EVENTS["thermometer"]):
        inside = [e for e in alarms if a < e[0] < z]
        if [e for e in inside if abs(e[0] - 6.0) > 0.1]:                      # day 6.0 is the operator's own change of load
            sys.exit("the alarm rings during a slow change: %s" % inside)

    #  One ordinary day, scan by scan: what a balance over 300 s gives with noise in the temperature.
    a = round(0.25 * DAY / DT)
    n = q0[0]["n"]
    cpm = sum(s["Q"] for s in scans[a:a + 288]) / sum(s["F100"] * (s["TT"] - s["TI100"]) / 1000 for s in scans[a:a + 288])
    one = [round(scans[i]["F100"] * cpm / 1000 * (scans[i]["TT"] - scans[i]["TI100"]) + n * cpm * (scans[i]["TT"] - scans[i - 1]["TT"]) / DT - scans[i]["Q"], 1) for i in range(a, a + 288)]

    rivals = {}
    for k, story, lo, hi in (("wall", wall_story, 7.5, 8.5), ("thermometer", thermometer_story, 10.5, 11.5)):
        v, states[k + "Late"] = Plant(states[k]), {}
        story(v, 0, True, states[k + "Late"])
        read = means([ins.read(q) for q in v.rows], RIVAL_KEYS)
        read["T"] = means(v.rows, ["T"], {"T": 2})["T"]
        rivals[k] = {"from": EVENTS[k][0], "to": EVENTS[k][1], "tags": read, "window": window(v.rows, lo, hi, cp), "endT": r(v.rows[-1]["T"], 6), "endTj": r(v.rows[-1]["Tj"], 6)}

    return {"_comment": "RECORDED native runs by bin/curate/c132_historian_rows.py; --check runs a part of them again. Do not edit.",
            "seed": SEED, "sigma": SIGMA, "meters": METER, "gaps": GAPS, "scan": DT, "point": BLOCK * DT, "runs": campaign - 4,
            "plant": {"setpoint": SP, "feedT": T_FEED, "swing": SWING, "UA": UA0, "level": LEVEL, "diameter": DIAMETER, "holdup": r(n), "cp": r(cp), "jacket": list(JACKET), "Kp": KP, "Ti": KP / KI, "stirless": STIRLESS},
            "events": {k: list(v) for k, v in EVENTS.items()}, "restart": seams, "worst": {"mass": r(Plant.worst_mass, 2), "energy": r(Plant.worst_energy, 2)},
            "tags": means(scans, list(DIGITS)), "truth": means(rows, ["T", "UA"], {"T": 2, "UA": 1}),
            "windows": windows, "extremes": ends, "alarms": alarms, "scans": {"from": 0.25, "to": 1.25, "residual": one}, "rivals": rivals,
            "valve": {"at": r(at, 6), **short(ins, rows, 11.75, 13.25, SHORT_KEYS)}, "agitator": short(ins, rows, 13.0, 14.0, SHORT_KEYS),
            "manual": manual(states["freed"], at), "states": states}


def manual(freed, at):
    """The controller stood on manual at the last good output and takes over without a bump when the valve is free."""
    s = dict(freed)
    s["tc"] = at - KP * (SP - s["T"])
    out = {}
    for name, how in (("back", {}), ("stays", {"stuck": at})):
        v = Plant(s)
        v.to(EVENTS["agitator"][0], F=0.022, **how)
        T = [q["T"] for q in v.rows]
        out[name] = {"low": r(min(T), 6), "high": r(max(T), 6), "lowAt": r(v.rows[T.index(min(T))]["t"] / DAY, 5), "end": r(T[-1], 6), "T": [round(t, 2) for t in T]}
    return out


# ---- writing and checking -------------------------------------------------------------------------------------------

def text_of(table):
    """JSON with one line for each column of numbers."""
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", "", m.group(1)) + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def check(have):
    ins, faults, compared = Instruments(), [], [0]

    def same(name, old, new, digits):
        for i, (a, b) in enumerate(zip(old, new)):
            compared[0] += 1
            if (a is None) != (b is None) or (a is not None and abs(a - b) > 1.01 * 10 ** -digits):
                faults.append("%s, point %d: %s | the runs give %s" % (name, i, a, b))
                return
        if len(old) != len(new):
            faults.append("%s: %d points | the runs give %d" % (name, len(old), len(new)))

    p = Plant()
    before_wall(p)
    n = len(p.rows) // BLOCK
    for k, v in means([ins.read(q) for q in p.rows], list(DIGITS)).items():
        same("tags." + k, have["tags"][k][:n], v, DIGITS[k])
    same("truth.T", have["truth"]["T"][:n], means(p.rows, ["T"], {"T": 2})["T"], 2)
    v = Plant(have["states"]["valve"])
    stuck_valve(v, have["valve"]["at"])
    got = short(ins, v.rows, 12.0, 13.25, SHORT_KEYS)
    for k in SHORT_KEYS:
        same("valve." + k, have["valve"][k][72:], got[k], DIGITS[k])
    for k, story in (("wall", wall_story), ("thermometer", thermometer_story)):
        w = Plant(have["states"][k + "Late"])
        story(w, LATE[k], True)
        for tag, y in means([ins.read(q) for q in w.rows], RIVAL_KEYS).items():
            same("rivals.%s.%s" % (k, tag), have["rivals"][k]["tags"][tag][-len(y):], y, DIGITS[tag])
    return faults, compared[0]


def main(argv):
    began = time.time()
    if "--check" not in argv:
        OUT.write_text(text_of(build()))
        print("wrote %s (%d kB, %d runs, %.0f s)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, Plant.runs, time.time() - began))
        return 0
    if not OUT.exists():
        print("c132_historian_rows: %s does not exist" % OUT.relative_to(ROOT))
        return 1
    faults, n = check(json.loads(OUT.read_text()))
    for line in faults[:8]:
        print("  STALE " + line)
    if faults:
        print("c132_historian_rows: %s is stale; run bin/curate/c132_historian_rows.py" % OUT.relative_to(ROOT))
        return 1
    print("c132_historian_rows --check: %d runs, %d stored numbers found again, %.0f s" % (Plant.runs, n, time.time() - began))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
