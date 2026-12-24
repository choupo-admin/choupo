#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_instrument_rows -- writes gui/src/ui/methods/loopInstrumentsTable.json from native runs.

The chapter `loop-instruments` (BACKLOG C1062) reads here every number that the engine gives it.
The plant is the jacketed reactor of ctrl/ctrl17_step_reaction_curve; the controller holds its
TEMPERATURE by the jacket.  The runs are written by c1062_loops.py.  The engine has no model of a
sensor: a lag, a line and a filter are small stirred vessels after the reactor (`dynamicCSTR`, no
reaction), and the controller reads the last one.  "reading" is the temperature of that vessel.

  base      the settled reactor, the setpoint (the end of the +5 K test), the engine's own gain,
            time constant and IMC settings for the temperature; `tight` has four times that gain
  pockets   one vessel of 0 to 120 s, tight settings: a setpoint step at time 0, the feed 10 K
            colder at 2500 s
  line      the 30 s as five vessels of 6 s, tight and gentle
  remedies  the 30 s vessel with the gentle settings, with the gain found by hand for a phase
            margin of 45 degrees, and with derivative action
  wrong     a vessel of 5 s that loses heat to a room at 300 K, at rest
  noise     the same vessel (0.3 W/K), the room moving as 300 +- 20 K pulses (bit 2 s, 511 bits);
            standard deviations and jacket travel over ONE WHOLE PERIOD, the sixth of the run
  filter    a second vessel after the noisy one; the same statistics, and the dip after the colder
            feed read on a run with a quiet room
  sampling  the controller awake every 1 to 60 s, the reactor integrated between (adaptive); no vessel
  limits    the upper limit of the jacket lowered; no vessel

  python3 bin/curate/c1062_instrument_rows.py            write the table (52 runs, under a minute)
  python3 bin/curate/c1062_instrument_rows.py --check    run all again and compare
"""
import json
import math
import re
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c1062_loops as L                                                                    # noqa: E402

OUT = L.ROOT / "gui/src/ui/methods/loopInstrumentsTable.json"
FEED_AT, END, FEED_COLD = 2500, 4000, 310.0
ROOM, SWING, BIT, REGISTERS = 300.0, 20.0, 2, 9
PERIOD, WHICH = (2 ** REGISTERS - 1) * BIT, 5                  # s; the period that is read, counted from 0
CELL, LOSS = 5.0, 0.3                                          # s and W/K of the vessel that loses heat
LINE = [6.0] * 5
ADAPTIVE = "timeStepping adaptive;\ntimeSteppingControl { rtol 1e-8; atol 1e-12; deltaT0 0.1; deltaTmax 1.0; }\n"


def r(v, n=5):
    return None if v is None else float("%.*g" % (n, v))


def swap(path, old, new):
    text = path.read_text()
    if text.count(old) != 1:
        sys.exit("%s: %r stands %d times" % (path, old, text.count(old)))
    path.write_text(text.replace(old, new))


class Rig:
    """The settled reactor, the settings, and one function that runs a loop."""
    def __init__(self, bench):
        self.b = bench
        fits = L.fits(bench.base)
        one, rule = fits["T"][0], next(w for w in fits["tuningT"] if w["segment"] == "1" and w["form"] == "PI")
        if rule["rule"] != "imcLambda" or float(one["du"]) != 5:
            sys.exit("ctrl17: the first temperature segment or its rule changed")
        at = {round(t): i for i, t in enumerate(bench.columns["t"])}
        self.K, self.tau, self.theta = (float(one[k]) for k in ("K", "tau", "theta"))
        self.gentle, self.Ti = float(rule["Kc"]), float(rule["Ti"])
        self.tight = 4 * self.gentle
        self.T0, self.SP = bench.settled_state()[0], bench.columns["reactor.T"][at[5995]]

    def run(self, name, taus=(), Kc=None, Td=0.0, high=L.JACKET[1], feed=True, end=END, loss=0.0, noise=False, every=None):
        Kc, unit = self.tight if Kc is None else Kc, "cell%d" % len(taus) if taus else "reactor"
        control = L.pid(Kc, Kc / self.Ti, Kc * Td, setpoint=self.SP, cv="T", unit=unit, high=high)
        if feed:
            control += L.schedule("T_in", [(0, 320), (FEED_AT, FEED_COLD)], name="Feed")
        if noise:
            control += L.prbs("T_jacket", ROOM, SWING, BIT, REGISTERS, unit="cell1", name="Room")
        d = self.b.make(name, control, end, taus=taus, extra=ADAPTIVE if every else "")
        if loss:
            swap(d / "system/flowsheetDict", "outputs ( s1 ); operation { UA 0.0; T_jacket 320.0 K; }", "outputs ( s1 ); operation { UA %g; T_jacket %g K; }" % (loss, ROOM))
        if every:
            swap(d / "system/controlDict", "deltaT        1.0;", "deltaT        %g;" % every)
        c = self.b.run(d)
        if [round(t) for t in c["t"]] != list(range(end + 1)):
            sys.exit("%s: the record is not one point per second" % name)
        c["T"], c["pv"], c["u"] = c["reactor.T"], c[unit + ".T"], c["Loop.MV"]
        return c

    def leaves(self, c):
        """First second at which the reactor is outside the range of its data; None when it never is."""
        return next((round(t) for t, v in zip(c["t"], c["T"]) if not L.VALID[0] <= v <= L.VALID[1]), None)

    def stats(self, c, end=FEED_AT):
        """Setpoint step and colder feed of one run, for the reactor and for the reading."""
        q, p = (L.loop_statistics(c["t"], c[k], c["u"], self.SP, FEED_AT) for k in ("T", "pv"))
        first, late = range(end + 1), c["T"][FEED_AT:]
        out = {"overshoot": r(q["overshoot"], 4), "seen": r(p["overshoot"], 4), "settles": r(q["settles"], 4), "iae": r(q["iae"], 4),
               "peak": r(max(c["T"][i] for i in first) - self.SP, 4), "peakSeen": r(max(c["pv"][i] for i in first) - self.SP, 4),
               "low": r(min(c["u"][i] for i in first)), "high": r(max(c["u"][i] for i in first))}
        gone = self.leaves(c)
        if gone is not None and gone <= FEED_AT:
            sys.exit("a run leaves %g to %g K at %d s" % (*L.VALID, gone))
        return {**out, "dip": r(min(late) - c["T"][FEED_AT], 4) if gone is None else None}

    def one_period(self, c):
        """Mean, standard deviation and range over the period read, and the travel of the jacket in K per minute."""
        a, z = WHICH * PERIOD, (WHICH + 1) * PERIOD
        out = {}
        for k in ("T", "pv", "u"):
            v, before = c[k][a:z], c[k][a - PERIOD:z - PERIOD]
            sd = statistics.pstdev(v)
            if sd > 1e-6 and abs(statistics.pstdev(before) / sd - 1) > 0.002:
                sys.exit("%s has not forgotten its start: %g then %g" % (k, statistics.pstdev(before), sd))
            out[k] = {"mean": r(statistics.fmean(v), 6), "sd": r(sd, 4), "low": r(min(v)), "high": r(max(v))}
        out["travel"] = r(60 * sum(abs(q - p) for p, q in zip(c["u"][a:z], c["u"][a + 1:z + 1])) / PERIOD, 4)
        return out


def cut(c, keys, dt, a, z):
    return {"dt": dt, "from": a, **{k: [r(c[k][t], 6) for t in range(a, z + 1, dt)] for k in keys}}


def build(bench):
    g = Rig(bench)
    F = {"base": {"T": r(g.T0, 6), "setpoint": r(g.SP, 6), "K": r(g.K), "tau": r(g.tau), "theta": r(g.theta, 3), "Ti": r(g.Ti), "gentle": r(g.gentle), "tight": r(g.tight),
                  "feed": L.FEED, "holdup": L.HOLDUP, "feedAt": FEED_AT, "feedFrom": 320, "feedTo": FEED_COLD, "jacket": list(L.JACKET), "valid": list(L.VALID)}}

    F["pockets"] = []
    for tau in (0, 5, 15, 30, 60, 120):
        c = g.run("pocket", (tau,) if tau else ())
        i = next((k for k, v in enumerate(c["T"]) if v >= g.SP), None)
        F["pockets"].append({"tau": tau, "stats": g.stats(c), "passes": i if tau else None, "reads": r(c["pv"][i], 6) if tau else None, "curve": cut(c, ("T", "pv", "u"), 2, 0, 600)})
    if F["pockets"][0]["stats"]["overshoot"] > 0.5:
        sys.exit("the loop without a pocket overshoots")

    c = g.run("line", LINE)
    if g.leaves(c) is not None and g.leaves(c) <= FEED_AT:
        sys.exit("the line leaves the range of the data before the feed step")
    tail = c["T"][FEED_AT - 600:FEED_AT + 1]
    F["line"] = {"taus": LINE, "stats": g.stats(c), "lastSwing": r(max(tail) - min(tail), 4), "atLimit": next(round(t) for t, u in zip(c["t"], c["u"]) if u >= L.JACKET[1] or u <= L.JACKET[0]),
                 "curve": cut(c, ("T", "pv", "u"), 2, 0, 600), "gentle": g.stats(g.run("line", LINE, Kc=g.gentle))}

    #  Phase margin of 45 degrees with one vessel of 30 s and Ti = tau: the vessel turns the wave by 45
    #  degrees at 1/30 rad/s, where the loop has to have an amplitude ratio of 1.
    margin = math.sqrt(2) / 30 * g.Ti / g.K
    F["remedies"] = {"pocket": 30, "Td": 30, "marginKc": r(margin), "bare": g.stats(g.run("bare", Kc=g.gentle))}
    for k, how in (("tight", {}), ("gentle", {"Kc": g.gentle}), ("margin", {"Kc": margin}), ("derivative", {"Td": 30.0})):
        c = g.run("remedy", (30,), **how)
        F["remedies"][k] = {"stats": g.stats(c), "curve": cut(c, ("T",), 2, 0, 400), "feed": cut(c, ("T",), 2, FEED_AT - 40, FEED_AT + 360)}

    F["wrong"] = {"tau": CELL, "room": ROOM, "rows": []}
    for loss in (0.0, 0.3, 0.5, 1.0):
        c = g.run("wrong", (CELL,), loss=loss, feed=False, end=3000)
        F["wrong"]["rows"].append({"loss": loss, "reading": r(c["pv"][-1], 6), "T": r(c["T"][-1], 6), "u": r(c["u"][-1], 6)})

    noisy = dict(loss=LOSS, noise=True, feed=False, end=(WHICH + 1) * PERIOD)
    shown = (WHICH * PERIOD, WHICH * PERIOD + 240)
    F["noise"] = {"loss": LOSS, "swing": SWING, "bit": BIT, "bits": 2 ** REGISTERS - 1, "period": PERIOD, "rows": {}}
    for k, how in (("off", {"Kc": 1e-12}), ("tight", {}), ("gentle", {"Kc": g.gentle}), ("derivative", {"Td": CELL})):
        c = g.run("noise", (CELL,), **how, **noisy)
        F["noise"]["rows"][k] = {**g.one_period(c), **({} if k == "off" else {"curve": cut(c, ("pv", "u", "T"), 1, *shown)})}

    F["filter"] = []
    for tau in (0, 5, 15, 30):
        row = {"tau": tau}
        for k, Kc in (("tight", g.tight), ("gentle", g.gentle)):
            taus = (CELL, tau) if tau else (CELL,)
            c, quiet = g.run("filter", taus, Kc=Kc, **noisy), g.run("quiet", taus, Kc=Kc, loss=LOSS)
            row[k] = {**g.one_period(c), "dip": r(min(quiet["T"][FEED_AT:]) - quiet["T"][FEED_AT], 4), "curve": cut(c, ("pv", "T"), 2, *shown)}
        F["filter"].append(row)

    F["sampling"] = []
    for every in (1, 5, 10, 15, 20, 30, 60):
        c = g.run("sampling", every=every)
        gone = g.leaves(c)
        row = {"every": every, "leaves": gone if gone is not None and gone <= FEED_AT else None}
        if row["leaves"] is None:
            row["stats"] = g.stats(c)
            if every in (1, 10, 30):
                row["curve"] = cut(c, ("T", "u"), 1, 0, 180)
        F["sampling"].append(row)
    F["slowGentle"] = {"every": 30, "stats": g.stats(g.run("sampling", Kc=g.gentle, every=30))}

    F["limits"] = []
    for high in (420, 340, 330, 327, 326):
        c = g.run("limits", high=high)
        F["limits"].append({"high": high, "stats": g.stats(c), "endT": r(c["T"][-1], 6), "endU": r(c["u"][-1], 6),
                            **({"start": cut(c, ("T", "u"), 1, 0, 120), "feed": cut(c, ("T", "u"), 2, FEED_AT - 40, FEED_AT + 240)} if high in (420, 330, 326) else {})})
    return {"_comment": "RECORDED native runs by bin/curate/c1062_instrument_rows.py; --check runs them again. Do not edit.", **F}


def text_of(table):
    """JSON with one line for each column of numbers."""
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", "", m.group(1)) + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def main(argv):
    b = L.Bench()
    try:
        text = text_of(build(b))
        if "--check" not in argv:
            OUT.write_text(text)
            print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(L.ROOT), OUT.stat().st_size // 1000, b.runs))
            return 0
        have = OUT.read_text() if OUT.exists() else ""
        if have == text:
            print("c1062_instrument_rows --check: %d runs, the table is unchanged" % b.runs)
            return 0
        for i, (p, q) in enumerate(zip(have.splitlines(), text.splitlines())):
            if p != q:
                print("  STALE line %d: %s | the runs give %s" % (i + 1, p.strip()[:110], q.strip()[:110]))
                break
        print("c1062_instrument_rows: %s is stale; run bin/curate/c1062_instrument_rows.py" % OUT.relative_to(L.ROOT))
        return 1
    finally:
        b.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
