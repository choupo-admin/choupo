#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_loops -- the runs that the chapters on loops share (BACKLOG C1062).

Not a recorder: functions that a recorder imports.  They write a copy of
ctrl/ctrl17_step_reaction_curve (a 1 L jacketed reactor, feed 5e-5 kmol/s at 320 K,
A -> B) with other controllers, run it, and read one closed-loop record.

  Bench()                  a temporary folder; `base` is the shipped case run once
                           (choupoCtrl, then choupoProps), whose settled instant 2995 s
                           starts every other run
  Bench.make / run         write a case; run it and return its columns.  `start` names another
                           settled instant of the shipped case (HOT: the end of its +20 K hold)
  Bench.identify           run a case and the engine's `reactionCurve` on its record
  pid, schedule, prbs      controller entries of a flowsheetDict
  LINE, line               small vessels in series after the reactor (a sample line, a
                           pocket, a filter): `dynamicCSTR` units with no reaction
  loop_statistics          overshoot, settling time, decay ratio, IAE of one record

A PID setpoint is a constant of the engine, so a setpoint step is a run that starts from
the settled instant with the new setpoint.  Every closed-loop record is written at 1 s.
"""
import csv
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/ctrl/ctrl17_step_reaction_curve"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

FEED = 5.0e-5                 # kmol/s, the feed of the case
HOLDUP = 0.012                # kmol in the 1 L of the reactor, constant
SETTLED = "2995"              # s, the last instant before the first step of the shipped case
HOT = "11995"                 # s, the last instant of the hold at 340 K
VALID = (300.0, 400.0)        # K, the range of the components of the case
JACKET = (280.0, 420.0)       # K, the limits given to every controller
REACTOR = "    { name reactor; type dynamicCSTR; in feed; outputs ( product ); operation { UA 50.0; T_jacket 320.0 K; } reaction compA_to_compB; }\n"


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return str(c.resolve())
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


# ---- controllers -------------------------------------------------------------------------------

def pid(Kp, Ki, Kd=0.0, setpoint=0.0, cv="x_compB", unit="reactor", low=JACKET[0], high=JACKET[1], bias=320.0, name="Loop"):
    """A PID on the jacket.  Parallel form: Kp = Kc, Ki = Kc/Ti, Kd = Kc Td."""
    return ("    { name %s; type PID; measurement { unit %s; cv %s; } actuator { unit reactor; mv T_jacket; } setpoint %.10g;"
            " gains { Kp %.10g; Ki %.10g; Kd %.10g; } output { min %g; max %g; bias %g; } }\n"
            % (name, unit, cv, setpoint, Kp, Ki, Kd, low, high, bias))


def schedule(mv, steps, unit="reactor", name="Schedule"):
    """A variable written at declared times: [(time, value), ...]."""
    return ("    { name %s; type Schedule; actuator { unit %s; mv %s; } schedule ( %s ); }\n"
            % (name, unit, mv, " ".join("{ time %g; value %.10g; }" % s for s in steps)))


def prbs(mv, mean, amplitude, bit, registers, unit="reactor", name="Pulses", seed=1):
    """A pseudorandom binary sequence of 2^registers - 1 bits written on a variable in kelvin.
    Every seed from 1 to 2^registers - 1 starts the same sequence at another bit."""
    return ("    { name %s; type Signal; actuator { unit %s; mv %s; } signal { type prbs; mean %g K; amplitude %g K; bitPeriod %g; registers %d; seed %d; } }\n"
            % (name, unit, mv, mean, amplitude, bit, registers, seed))


def line(taus):
    """The units of a line: the reactor, then one small well-mixed vessel for each residence time."""
    out, before = REACTOR, "product"
    for i, _ in enumerate(taus):
        out += "    { name cell%d; type dynamicCSTR; in %s; outputs ( s%d ); operation { UA 0.0; T_jacket 320.0 K; } }\n" % (i + 1, before, i + 1)
        before = "s%d" % (i + 1)
    return out


# ---- runs ----------------------------------------------------------------------------------------

class Bench:
    def __init__(self):
        self.tmp, self.runs = Path(tempfile.mkdtemp(prefix="c1062_")), 0
        self.ctrl, self.props = binary("choupoCtrl"), binary("choupoProps")
        self.base = self.tmp / "base"
        shutil.copytree(CASE, self.base, ignore=shutil.ignore_patterns("reports", "expected", "[1-9]*"))
        self.columns = self.run(self.base)
        self.analyze(self.base)
        for t in (SETTLED, HOT):
            if not (self.base / t / "internalStates/reactor").exists():
                sys.exit("ctrl17: the settled instant %s s was not written" % t)
        self.header = (self.base / "system/controlDict").read_text().split("application")[0]

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def settled_state(self, start=SETTLED):
        """T [K] and n of A and B [kmol] of the reactor at a settled instant."""
        state = (self.base / start / "internalStates/reactor").read_text()
        num = lambda k: float(re.search(r"\b%s\s+([-\d.eE+]+)" % k, state).group(1))
        return num("T"), num("compA"), num("compB")

    def make(self, name, controllers, end, write=1, taus=(), extra="", start=SETTLED):
        """A case that starts from the settled reactor; the vessels of `taus` [s] start with its contents."""
        d = self.tmp / name
        shutil.rmtree(d, ignore_errors=True)
        (d / "system").mkdir(parents=True)
        shutil.copytree(CASE / "constant", d / "constant")
        shutil.copytree(self.base / start, d / "0")
        if taus:
            T, a, b = self.settled_state(start)
            for i, tau in enumerate(taus):
                shutil.copy(d / "0/product", d / ("0/s%d" % (i + 1)))
                n = tau * FEED
                (d / ("0/internalStates/cell%d" % (i + 1))).write_text(self.header + (
                    'recordType  internalState;\nunit        "cell%d";\nequipment   dynamicCSTR;\ntime        0;\nholdup\n{\n    T    %.15g K;\n    P    101300 Pa;\n    V    %.15g m3;\n'
                    '    holdupMolar { compA %.15g kmol; compB %.15g kmol; }\n}\n' % (i + 1, T, 1e-3 * n / HOLDUP, n * a / (a + b), n * b / (a + b))))
        else:
            (d / "0/product").unlink()
        (d / "system/controlDict").write_text(self.header + (
            'application   choupoCtrl;\ndescription   "a run of a chapter on loops";\nverbosity     1;\nstartTime     0;\nendTime       %g;\ndeltaT        1.0;\nwriteInterval %g;\n'
            'solutionControl { write false; }\n%s\n' % (end, write, extra)))
        (d / "system/flowsheetDict").write_text(self.header + "units\n(\n" + line(taus) + ");\n\ncontrollers\n(\n" + controllers + ");\n")
        (d / (name + ".cho")).write_text("")
        return d

    def _call(self, exe, d):
        self.runs += 1
        p = subprocess.run([exe, "."], cwd=d, env=ENV, capture_output=True, text=True)
        return p.returncode, p.stdout + p.stderr

    def run(self, d):
        rc, log = self._call(self.ctrl, d)
        if rc != 0 or not (d / "trajectory.csv").exists():
            sys.exit("%s did not run (rc %d): %s" % (d.name, rc, log[-600:]))
        rows = list(csv.reader(open(d / "trajectory.csv")))
        return {h: [float(r[i]) for r in rows[1:]] for i, h in enumerate(rows[0])}

    def loop(self, name, controllers, end, **kw):
        return self.run(self.make(name, controllers, end, **kw))

    def analyze(self, d):
        """choupoProps on the record of a case: its log, or None when it stopped, and the message."""
        rc, log = self._call(self.props, d)
        return (log, None) if rc == 0 else (None, log)

    def identify(self, name, steps, end, extra="", taus=(), tolerance=None, write=5, start=SETTLED):
        """A step test and the engine's `reactionCurve` on it.  Returns the columns, the fit of the
        composition and of the temperature, the settings, or the engine's refusal."""
        d = self.make(name, schedule("T_jacket", steps, name="JacketStep") + extra, end, write=write, taus=taus, start=start)
        text = (CASE / "system/propsDict").read_text()
        if taus:
            text = text.replace("reactor.n_compB;", "cell%d.n_compB;" % len(taus))
        if tolerance is not None:
            text, n = re.subn(r"tolerance(\s+)0\.005;", r"tolerance\g<1>%g;" % tolerance, text)
            if n != 2:
                sys.exit("ctrl17: the settling tolerance left the propsDict")
        (d / "system/propsDict").write_text(text)
        col = self.run(d)
        log, refused = self.analyze(d)
        return {"columns": col, "refused": refused, **({} if refused else fits(d))}


def fits(d):
    """The engine's tables of one identification: segments, settings and the normalized curve."""
    read = lambda f: list(csv.DictReader(open(d / f)))
    return {"n": read("reactionCurveSegments.csv"), "T": read("reactionCurveSegmentsT.csv"), "tuning": read("reactionCurveTuning.csv"),
            "tuningT": read("reactionCurveTuningT.csv") if (d / "reactionCurveTuningT.csv").exists() else [], "curve": read("reactionCurve.csv")}


def fraction(col, unit="reactor"):
    """Mole fraction of B in a vessel, from the holdups the record carries."""
    return [b / (a + b) for a, b in zip(col[unit + ".n_compA"], col[unit + ".n_compB"])]


# ---- the statistics of one closed-loop record --------------------------------------------------------

def peaks(t, y, level):
    """Times and heights above `level` of the maxima that lie above it."""
    return [(t[i], y[i] - level) for i in range(1, len(y) - 1) if y[i] > y[i - 1] and y[i] >= y[i + 1] and y[i] > level]


def loop_statistics(t, y, u, setpoint, disturbed=None, band=0.05, swing=0.01):
    """One record y(t) after a setpoint step at time 0, with the manipulated variable u.

      overshoot   100 (largest y - setpoint)/(setpoint - y at 0), %, before the disturbance
      settles     the last instant with |y - setpoint| above `band` times the step, s
      decay       height of the second maximum above the setpoint over that of the first; None when
                  there is no second one above `swing` times the step
      iae         integral of |y - setpoint| dt up to the disturbance, and after it (rectangles of the record)
      low, high   smallest and largest u
    """
    step, end = setpoint - y[0], disturbed if disturbed is not None else t[-1]
    first = [i for i, v in enumerate(t) if v <= end]
    after = [i for i, v in enumerate(t) if v > end]
    e = [abs(v - setpoint) for v in y]
    p = [q for q in peaks([t[i] for i in first], [y[i] for i in first], setpoint) if q[1] > swing * step]
    late = [t[i] for i in first if e[i] > band * step]
    return {
        "overshoot": 100 * (max(y[i] for i in first) - setpoint) / step,
        "settles": late[-1] if late and late[-1] < t[first[-1]] else (0.0 if not late else None),
        "decay": p[1][1] / p[0][1] if len(p) > 1 else None,
        "period": p[1][0] - p[0][0] if len(p) > 1 else None,
        "iae": sum(e[i] * (t[i] - t[i - 1]) for i in first[1:]),
        "iaeAfter": sum(e[i] * (t[i] - t[i - 1]) for i in after) if after else None,
        "low": min(u), "high": max(u),
    }
