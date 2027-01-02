#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_identification_rows -- writes gui/src/ui/methods/plantTestTable.json from native runs.

The chapter `plant-test` (BACKLOG C1062) reads here every number that the engine gives it.
The plant is the jacketed reactor of ctrl/ctrl17_step_reaction_curve; the runs are written by
c1062_loops.py.  Compositions are stored in mol % of B: the record of the engine holds kmol of
B in the reactor and the reactor holds 0.012 kmol at every instant (checked below).

  base      the settled reactor
  shipped   the shipped test, four steps of the jacket, one sample a minute
  curve     the +5 K step alone, 5 s record: composition and temperature
  steps     the engine's `reactionCurve` for the four steps, both responses
  fine      the +5 K step on a 1 s record
  settings  the engine's settings from the +5 K step, in the units of the controller
  loops     the loop closed with each: a setpoint step to the +5 K composition at time 0,
            the feed 5 K colder at 1500 s; statistics on the 1 s record (c1062_loops)
  ruler     Ziegler and Nichols from the two crossings of the +5 K step, by the exact logarithms
  analyzer  the same through a sample line of five vessels of 12 s: the test repeated
            through the line, the loops, and the old settings after a very small setpoint
            step, kept only while the reactor stays between 300 and 400 K
  pulses    a pseudorandom sequence of +-2.5 K on the jacket, bits of 30 s, 127 bits, three
            periods; STATISTICS OF THIS RECORDER on the second one:
              c_k = mean over the period of sign(pulse i) x output at the end of bit i + k
              h_k = N/(N + 1) (c_k - c_tail)/a,  c_tail the mean of the second half of c
            h_k is the rise of the output k bits after a pulse of 1 K lasting one bit
  spoiled   the +5 K test while the feed temperature moves as +-1, 3, 10 K pulses (bit 60 s,
            31 bits), at the engine's tolerance and at 0.5; `days` repeats the test with the
            sequence started at each of its 31 bits (`refused`: at the engine's tolerance)
  short     the +5 K test stopped 600 and 1000 s after the step
  sizes     steps of 1, 2, 5, 10 and 20 K with the composition they end at, and 1 K at the
            hotter state
  hot       the settings of the +5 K step and a setpoint step of 0.2 mol %, at the base
            state and at the state of the +20 K hold

  python3 bin/curate/c1062_identification_rows.py            write the table (some 430 runs, about a minute)
  python3 bin/curate/c1062_identification_rows.py --check    run all again and compare
"""
import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import c1062_loops as L                                                                    # noqa: E402

OUT = L.ROOT / "gui/src/ui/methods/plantTestTable.json"
RULE = {"zieglerNichols": "zn", "cohenCoon": "cc", "imcLambda": "imc"}
FEED_STEP, FEED_AT, LOOP_END = 315.0, 1500, 3000
LINE = [12.0] * 5
PULSES = dict(amplitude=2.5, bit=30, registers=7)
TINY, HOT_STEP = 0.01, 0.2                # mol %, setpoint steps
LEVELS = (0.353, 0.853)                   # parts of the climb at which the hand construction reads the time


def r(v, n=5):
    return None if v is None else float("%.*g" % (n, v))


def rr(vs, n=5):
    return [r(v, n) for v in vs]


def every(col, name, dt, t0=0, t1=None):
    """A column sampled every dt seconds from t0 to t1."""
    at = {round(t): i for i, t in enumerate(col["t"])}
    t1 = round(col["t"][-1]) if t1 is None else t1
    return [col[name][at[t]] for t in range(t0, t1 + 1, dt)]


def crossed(y, dt, level, end):
    """Time at which a column that rises to `end` has done `level` of its change, on the straight line between two samples."""
    v = [(q - y[0]) / (end - y[0]) for q in y]
    i = next(j for j, q in enumerate(v) if q >= level)
    return dt * (i - 1 + (level - v[i - 1]) / (v[i] - v[i - 1]))


def fit(row, vessel=None):
    """One segment of `reactionCurve`.  `vessel`: kmol held, to turn kmol of B into mol %."""
    k = 1.0 if vessel is None else 100.0 / vessel
    return {"du": r(float(row["du"])), "K": r(float(row["K"]) * k), "tau": r(float(row["tau"])), "theta": r(float(row["theta"])),
            "tau2": r(float(row["tau_twoPoint"])), "theta2": r(float(row["theta_twoPoint"])), "misfit": r(float(row["rmse_relative"]), 3), "R2": r(float(row["R2"]), 4),
            "atZero": row["thetaAtLowerBound"] == "1"}


def settings(rows, vessel, segment="1"):
    """Kc [K per mol % B], Ti [s], Td [s] of every rule and form the engine gave for one segment."""
    out = {}
    for w in rows:
        if w["segment"] == segment:
            out[RULE[w["rule"]] + ("d" if w["form"] == "PID" else "")] = {
                "Kc": r(float(w["Kc"]) * vessel / 100, 6), "Ti": r(float(w["Ti"]), 6), "Td": r(float(w["Td"]), 6) if w["Td"] else 0, "KcK": r(float(w["KcK"])), "KcRaw": r(float(w["Kc"]), 6)}
    return out


def gains(s):
    """The controller's parallel gains; its measurement is a mole fraction, so 100 mol % to 1."""
    Kp = 100 * s["Kc"]
    return Kp, Kp / s["Ti"], Kp * s.get("Td", 0)


def loop(bench, name, s, setpoint, unit="reactor", taus=(), bias=320.0, feed=True, start=L.SETTLED, dt=5, end=LOOP_END):
    """One closed loop.  Returns its statistics and its curves."""
    control = L.pid(*gains(s), setpoint=setpoint / 100, unit=unit, bias=bias)
    if feed:
        control += L.schedule("T_in", [(0, 320), (FEED_AT, FEED_STEP)], name="Feed")
    c = bench.loop(name, control, end, taus=taus, start=start)
    x = [100 * v for v in L.fraction(c)]
    q = L.loop_statistics(c["t"], x, c["Loop.MV"], setpoint, FEED_AT if feed else None)
    T = c["reactor.T"]
    if min(T) < L.VALID[0] or max(T) > L.VALID[1]:
        sys.exit("%s: the reactor leaves %g to %g K (%.1f to %.1f)" % (name, *L.VALID, min(T), max(T)))
    c["x"] = x
    return {"stats": {**{k: r(v, 4) for k, v in q.items()}, "low": r(q["low"]), "high": r(q["high"]), "Tmax": r(max(T))},
            "x": rr(every(c, "x", dt)), "u": rr(every(c, "Loop.MV", dt))}


def steady(bench, col):
    """The holdup never changes, so kmol of B and mol % of B differ by one factor."""
    total = [a + b for a, b in zip(col["reactor.n_compA"], col["reactor.n_compB"])]
    if max(abs(v / L.HOLDUP - 1) for v in total) > 1e-7:            # the record prints nine digits
        sys.exit("ctrl17: the holdup of the reactor moved; mol % and kmol no longer differ by a constant")


def refusal(text):
    """What the engine measured when it refused a record."""
    m = re.search(r"still varied by ([\d.e+-]+)", text)
    if m:
        return {"why": "moving", "metric": r(float(m.group(1)), 3)}
    m = re.search(r"NEVER SETTLED.*?still moving by ([\d.e+-]+)", text, re.S)
    return {"why": "unfinished", "metric": r(float(m.group(1)), 3)} if m else sys.exit("an unknown refusal: " + text[-500:])


def pulses(bench):
    a, bit, n = PULSES["amplitude"], PULSES["bit"], PULSES["registers"]
    N = 2 ** n - 1
    c = bench.loop("pulses", L.prbs("T_jacket", 320, a, bit, n), 3 * N * bit, write=5)
    c["x"], step = [100 * v for v in L.fraction(c)], bit // 5
    sign = [1 if c["Pulses.MV"][(N + k) * step + 1] > 320 else -1 for k in range(N)]
    out = {}
    for name in ("x", "reactor.T"):
        y = [c[name][(N + k) * step + step] for k in range(N)]
        corr = [sum(sign[i] * y[(i + k) % N] for i in range(N)) / N for k in range(N)]
        tail = sum(corr[N // 2:]) / len(corr[N // 2:])
        h = [N / (N + 1) * (v - tail) / a for v in corr]
        out[name] = (h, sum(h[:N // 2]), y)
    x, h = c["x"], out["x"][0]
    peak = max(range(len(x)), key=lambda i: abs(x[i] - x[0]))
    return {**PULSES, "bits": N, "up": sign.count(1), "sign": sign, "h": rr(h[:N // 2], 4), "K": r(out["x"][1]), "KT": r(out["reactor.T"][1]), "firstT": r(out["reactor.T"][0][0] / out["reactor.T"][1], 4),
            "mean": r(sum(out["x"][2]) / N), "largest": r(x[peak] - x[0], 4), "largestT": r(max(abs(v - c["reactor.T"][0]) for v in c["reactor.T"]), 4),
            "u": rr(every(c, "Pulses.MV", bit, 5, 2 * N * bit)), "x": rr(every(c, "x", bit, 0, 2 * N * bit))}


def days(bench, amp):
    """The same test with the feed sequence started at each of its 31 bits: K, tau, theta and the
    Ziegler-Nichols gain (None where the engine finds no usable dead time), one column each."""
    out, refused = {"K": [], "tau": [], "theta": [], "zn": []}, 0
    for seed in range(1, 32):
        feed = L.prbs("T_in", 320, amp, 60, 5, name="FeedPulses", seed=seed)
        refused += bench.identify("day", [(0, 320), (500, 325)], 3500, extra=feed)["refused"] is not None
        q = bench.identify("day", [(0, 320), (500, 325)], 3500, extra=feed, tolerance=2)
        f, w = fit(q["n"][0], L.HOLDUP), settings(q["tuning"], L.HOLDUP)
        for k in ("K", "tau", "theta"):
            out[k].append(r(f[k], 4))
        out["zn"].append(r(w["zn"]["Kc"], 4) if "zn" in w else None)
    return {**out, "refused": refused}


def build(b):
    base = b.columns
    steady(b, base)
    base["x"] = [100 * v for v in L.fraction(base)]
    at = {round(t): i for i, t in enumerate(base["t"])}
    x0, x5 = base["x"][at[2995]], base["x"][at[5995]]
    T0, nA, nB = b.settled_state()
    shipped = L.fits(b.base)
    first = settings(shipped["tuning"], L.HOLDUP)
    #  What the hand balances of section 3 need, read from the case.
    find = lambda f, p: float(re.search(p, (L.CASE / f).read_text()).group(1))
    hand = {"UA": find("system/flowsheetDict", r"\bUA\s+([\d.]+)"), "cp": find("constant/components/compB.dat", r"liquidHeatCapacity\s*\{[^}]*?\(\s*([\d.]+)"),
            "Ea": find("constant/reactions", r"\bEa\s+([\d.e+]+)"), "dH": find("constant/reactions", r"\bdH_rxn\s+(-[\d.e+]+)")}
    out = {
        "_comment": "RECORDED native runs by bin/curate/c1062_identification_rows.py; --check runs them again. Do not edit.",
        "base": {"T": r(T0, 6), "x": r(x0, 6), "kmolB": r(nB, 6), "holdup": L.HOLDUP, "feed": L.FEED, "x5": r(x5, 6), "kmolB5": r(base["reactor.n_compB"][at[5995]], 6), "T5": r(base["reactor.T"][at[5995]], 6)},
        "hand": hand,
        "shipped": {"dt": 60, "from": 2400, "u": rr(every(base, "JacketStep.MV", 60, 2400)), "x": rr(every(base, "x", 60, 2400)), "T": rr(every(base, "reactor.T", 60, 2400), 6)},
        "curve": {"dt": 5, "x": rr(every(base, "x", 5, 3000, 4800), 6), "T": rr(every(base, "reactor.T", 5, 3000, 4800), 6)},
        "steps": {"x": [fit(w, L.HOLDUP) for w in shipped["n"]], "T": [fit(w) for w in shipped["T"]],
                  "rulesT": sorted({RULE[w["rule"]] for w in shipped["tuningT"] if w["segment"] == "1"})},
        "settings": first,
    }
    fine = b.identify("fine", [(0, 320), (500, 325)], 3500, write=1)
    out["fine"] = {**fit(fine["n"][0], L.HOLDUP), "zn": settings(fine["tuning"], L.HOLDUP)["zn"]["Kc"]}

    # ---- the loops without an analyzer
    zn, two, K = first["zn"], shipped["n"][0], float(shipped["n"][0]["K_steadyState"]) * 100 / L.HOLDUP
    #  The two crossings read as the chapter reads them, on the 5 s record and with the logarithms of the
    #  two levels; the engine's tau2 and theta2 use the published coefficients, which are rounded.
    t35, t85 = (crossed(out["curve"]["x"], 5, v, out["base"]["x5"]) for v in LEVELS)
    a, b_ = (-math.log(1 - v) for v in LEVELS)
    tau2 = (t85 - t35) / (b_ - a)
    theta2 = t35 - a * tau2
    ruler = {"Kc": r(0.9 * tau2 / (K * theta2), 6), "Ti": r(3.33 * theta2, 6), "Td": 0}
    scaled = lambda f: {"Kc": f * zn["Kc"], "Ti": zn["Ti"]}
    cases = {"zn": zn, "cc": first["cc"], "imc": first["imc"], "znd": first["znd"], "ruler": ruler, "fifth": scaled(0.2), "triple": scaled(3)}
    out["ruler"] = ruler
    out["feedStep"] = {"at": FEED_AT, "from": 320, "to": FEED_STEP}
    out["loops"] = {}
    for k, s in cases.items():
        q = loop(b, k, s, x5)
        out["loops"][k] = q if k in ("zn", "cc", "imc") else {"stats": q["stats"]}

    # ---- through the analyzer
    vessel, last = LINE[-1] * L.FEED, "cell%d" % len(LINE)
    seen = b.identify("seen", [(0, 320), (500, 325)], 4000, taus=LINE)
    new = settings(seen["tuning"], vessel)
    c = seen["columns"]
    c["pv"] = [100 * v for v in L.fraction(c, last)]
    an = {"line": LINE, "fit": fit(seen["n"][0], vessel), "settings": new, "curve": {"dt": 5, "x": rr(every(c, "pv", 5, 500, 2300), 6)},
          "loops": {k: loop(b, "an_" + k, new[k], x5, unit=last, taus=LINE) for k in ("zn", "cc", "imc")}}
    #  The old settings.  First the full setpoint step, for the time at which it leaves the valid range.
    full = b.loop("old", L.pid(*gains(zn), setpoint=x5 / 100, unit=last), 3000, taus=LINE)
    late = [100 * v for t, v in zip(full["t"], L.fraction(full)) if t > 2000]
    tiny = b.loop("tiny", L.pid(*gains(zn), setpoint=(x0 + TINY) / 100, unit=last), 3000, taus=LINE)
    leaves = lambda col: next(t for t, v in zip(col["t"], col["reactor.T"]) if not L.VALID[0] <= v <= L.VALID[1])
    stop = int(leaves(tiny))
    grid = stop - 1 - (stop - 1) % 4
    tiny["dx"] = [100 * v - x0 for v in L.fraction(tiny)]
    tiny["dpv"] = [100 * v - x0 for v in L.fraction(tiny, last)]
    p = [q for q in L.peaks(tiny["t"], tiny["dx"], TINY) if q[0] < stop]
    an["old"] = {"step": TINY, "leaves": stop, "dt": 4, "dx": [round(v, 5) for v in every(tiny, "dx", 4, 0, grid)], "dpv": [round(v, 5) for v in every(tiny, "dpv", 4, 0, grid)],
                 "u": rr(every(tiny, "Loop.MV", 4, 0, grid)), "peaks": [[r(t), r(h + TINY, 4)] for t, h in p],
                 "fullLeaves": leaves(full), "neverSettles": max(late) - min(late) > 2 * (x5 - x0)}
    out["analyzer"] = an

    out["pulses"] = pulses(b)

    # ---- spoiled and short records
    out["spoiled"] = []
    for amp in (0, 1, 3, 10):
        extra = L.prbs("T_in", 320, amp, 60, 5, name="FeedPulses") if amp else ""
        strict = b.identify("strict", [(0, 320), (500, 325)], 3500, extra=extra)
        loose = b.identify("loose", [(0, 320), (500, 325)], 3500, extra=extra, tolerance=0.5)
        c = loose["columns"]
        c["x"] = [100 * v for v in L.fraction(c)]
        zero = c["x"][at_time(c, 500)]
        out["spoiled"].append({"feed": amp, "refused": refusal(strict["refused"]) if strict["refused"] else None, "fit": fit(loose["n"][0], L.HOLDUP), "T": fit(loose["T"][0]),
                               "zn": settings(loose["tuning"], L.HOLDUP)["zn"], "days": days(b, amp) if amp else None, "start": r(zero, 6), "dt": 10, "x": rr(every(c, "x", 10, 0, 2300), 6)})
    out["short"] = [{"held": e - 500, **refusal(b.identify("short", [(0, 320), (500, 325)], e)["refused"])} for e in (1100, 1500)]

    # ---- other steps, another state
    out["sizes"] = []
    for du in (1, 2, 5, 10, 20):
        q = b.identify("size", [(0, 320), (500, 320 + du)], 3500)
        out["sizes"].append({**fit(q["n"][0], L.HOLDUP), "xEnd": r(x0 + du * float(q["n"][0]["K_steadyState"]) * 100 / L.HOLDUP, 6)})
        if du == 1:
            c = q["columns"]
            c["x"] = [100 * v for v in L.fraction(c)]
            out["oneKelvin"] = {"dt": 30, "rise": [round(v - x0, 6) for v in every(c, "x", 30, 500, 2300)]}
    hotT, ha, hb = b.settled_state(L.HOT)
    xh = 100 * hb / (ha + hb)
    out["hot"] = {"T": r(hotT, 6), "x": r(xh, 6), "step": HOT_STEP, "fit": fit(b.identify("hot", [(0, 340), (500, 341)], 3500, start=L.HOT)["n"][0], L.HOLDUP), "loops": {}}
    for k in ("zn", "imc"):
        cold, warm = (loop(b, n + k, first[k], x + HOT_STEP, bias=u, start=s, feed=False, end=1500) for n, x, u, s in (("b_", x0, 320.0, L.SETTLED), ("h_", xh, 340.0, L.HOT)))
        out["hot"]["loops"][k] = {"base": cold if k == "zn" else {"stats": cold["stats"]}, "hot": warm if k == "zn" else {"stats": warm["stats"]}}
    return out


def at_time(col, t):
    return next(i for i, v in enumerate(col["t"]) if round(v) == t)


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
            print("c1062_identification_rows --check: %d runs, the table is unchanged" % b.runs)
            return 0
        for i, (p, q) in enumerate(zip(have.splitlines(), text.splitlines())):
            if p != q:
                print("  STALE line %d: %s | the runs give %s" % (i + 1, p.strip()[:110], q.strip()[:110]))
                break
        print("c1062_identification_rows: %s is stale; run bin/curate/c1062_identification_rows.py" % OUT.relative_to(L.ROOT))
        return 1
    finally:
        b.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
