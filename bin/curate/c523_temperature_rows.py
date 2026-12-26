#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c523_temperature_rows -- writes gui/src/ui/methods/optimalTemperatureTable.json from native runs.

The chapter `optimal-temperature` (BACKLOG C523) reads here every number that the
engine gives it.  Two families of cases, each written into a temporary folder:

  A -> B -> C   a copy of steady/reactors/pfr03_series_selectivity made into a train
                of n pairs (phaseChanger that sets the temperature, isothermal pfr of
                volume V/n), 5 L in all, 1 kmol/h of A at 300 K and 5 bar.  The three
                species are invented isomers, written as case-local records: the
                catalogue's synthetic compB with another name, formula and molar mass
                and with one formation block for the three (heat of reaction zero).
  CO + H2O      a copy of steady/reactors/pfr02_reversible_wgs with the same train,
                0.1 L in all, the illustrative rate of the case.

`choupoSolve` with `type optimization` over the n outlet temperatures does the physics
and the optimization.  Each row keeps the temperatures, the composition at the exit, the
number of simulator runs, the exit code and the optimizer's own verdict.

  single      one temperature, no optimizer (also the two problems with E1 > E2)
  pieces      n equal pieces from 350 K flat: nelderMead and interiorPoint at every n,
              sqp up to n = 12 (at 16 and 20 it takes minutes and finds the same point)
  starts      the same problem from four starts, and sqp from the hot one
  loose       nelderMead with a loose tolerance on the objective
  problems    other feeds, other ratios of the activation energies
  orders      single runs: the pieces in another order, one piece 1 K hotter, a program of three
              written as six, and the misleading answer with its cold pieces warmed
  restart     ten and twenty pieces started from the optimum with half as many
  reversible  the second family: one temperature, a very long tube, the optima
  batch       choupoBatch replays the 3-piece optimum as a recipe in time
  plant       the shipped ctrl/ctrl16_williams_otto_optimal, run as it is

The run FAILS, in words, if a closure is not 100 % (0.003 % for the shift, see `closures`), if two methods that both certify
their answer disagree beyond 2e-7, or if one of the two misleading answers that section 6
of the chapter teaches from is gone (the engine was then improved and the text must change).

  python3 bin/curate/c523_temperature_rows.py                 write the table (10 to 25 minutes, two processes)
  python3 bin/curate/c523_temperature_rows.py --keep FILE     keep finished rows in FILE and start again from it
  python3 bin/curate/c523_temperature_rows.py --check         re-run a declared subset (about a minute) and say which

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SERIES = ROOT / "tutorials/steady/reactors/pfr03_series_selectivity"
SHIFT = ROOT / "tutorials/steady/reactors/pfr02_reversible_wgs"
BATCH = ROOT / "tutorials/batch/reactor/batch03_consecutive"
PLANT = ROOT / "tutorials/ctrl/ctrl16_williams_otto_optimal"
OUT = ROOT / "gui/src/ui/methods/optimalTemperatureTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
R = 8.314462618
T_REF, K1_REF, K2_REF, E1, E2 = 350.0, 0.010, 0.005, 50.0, 100.0          # K, 1/s, 1/s, kJ/mol, kJ/mol
VOLUME, FEED, T_FEED, P, T_LO, T_HI = 5.0e-3, 1.0, 300.0, 5.0e5, 300.0, 400.0
V_SHIFT, V_LONG, S_LO, S_HI = 1.0e-4, 0.3, 500.0, 900.0
NS = (1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20)
OPTIONS = {"nelderMead": "maxIter 20000; tolF 1e-10; tolX 1e-4;", "sqp": "maxIter 200; fdStep 1e-3; fdMode central;", "interiorPoint": "maxIter 200;"}
LOOSE = {"1e-3": "maxIter 600; tolF 1e-3;", "1e-5": "maxIter 600; tolF 1e-5;"}
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"


def r8(v):
    return float("%.8g" % v)


def r6(v):
    return float("%.6g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


# ---- the case: A -> B -> C ------------------------------------------------------------------------------

def isomer(name):
    """One case-local record: compB of the catalogue, renamed, with a formula and a formation block."""
    text = (ROOT / "data/standards/components/compB.dat").read_text()
    body = text[text.index("name "):]
    for old, new in ((r"name\s+compB;", "name        %s;" % name), (r"formula\s+B;", "formula     C6H12;"), (r"MW\s+50\.0;", "MW          84.16;")):
        body, n = re.subn(old, new, body)
        if n != 1:
            sys.exit("compB.dat changed its form (%s)" % old)
    block = "standardThermochemistry\n{\n    dHf_298   -100000.0;       // J/mol, invented, the same for the three isomers\n" \
            "    s_298     300.0;           // J/(mol K), invented, the same for the three isomers\n    referenceState idealGas;\n}\n\n"
    body = body.replace("vaporPressure\n", block + "vaporPressure\n", 1)
    head = "/*---------------------------------------------------------------------------*\\\n" \
           "  Component: %s -- an INVENTED isomer for the chapter optimal-temperature.\n" \
           "  The laws are those of the synthetic catalogue record compB; formula, molar\n" \
           "  mass and formation block are invented.  NOT A REAL SUBSTANCE.\n" \
           "\\*---------------------------------------------------------------------------*/\n\n" % name
    reason = 'reason      "invented isomer: a stand-in for a teaching reaction network; no physical primary exists";'
    body, n = re.subn(r'reason\s+"[^"]*";', reason, body)
    if n != 1:
        sys.exit("compB.dat lost the reason of its provenance")
    return head + re.sub(r"//  DECLARED, not left.*?(?=^provenance)", "", body, flags=re.S | re.M)


def outer(n, method, options, path, lo, hi):
    variables = "\n".join("    { path units[%d].operation.outletT; min %g; max %g; }" % (2 * i, lo, hi) for i in range(n))
    return "type optimization;\nmethod %s;\nvariables\n(\n%s\n);\nobjective { kind kpi; path %s; sense maximise; }\noptions { %s }\nreport { file optimization_history.csv; }\n" % (
        method, variables, path, options)


def train(temps, volume, last, reactions):
    units, before = [], "feed"
    for i, t in enumerate(temps, 1):
        out = last if i == len(temps) else "r%d" % i
        units.append("    { name set%d; type phaseChanger; in %s; outputs ( h%d ); operation { outletT %.6f K; } }" % (i, before, i, t))
        units.append("    { name piece%d; type pfr; in h%d; outputs ( %s ); operation { V_R %.10e; nSteps 200; } %s }" % (i, i, out, volume / len(temps), reactions))
        before = out
    return "units\n(\n" + "\n".join(units) + "\n);\n"


def write_series(case, temps, e1=E1, e2=E2, feed=FEED):
    shutil.copytree(SERIES, case, ignore=shutil.ignore_patterns("expected", "propertyManifest", "reports", "converged"))
    (case / "constant/components").mkdir()
    for name in ("isoA", "isoB", "isoC"):
        (case / "constant/components" / (name + ".dat")).write_text(isomer(name))
    law = lambda k, e: "kinetics { type Arrhenius; A %.10e; Ea %.1f; }" % (k * math.exp(1000 * e / (R * T_REF)), 1000 * e)
    (case / "constant/reactions").write_text(
        "a_to_b\n{\n    stoichiometry ( { component isoA; nu -1; order 1; } { component isoB; nu 1; order 0; } );\n    %s\n}\n"
        "b_to_c\n{\n    stoichiometry ( { component isoB; nu -1; order 1; } { component isoC; nu 1; order 0; } );\n    %s\n}\n" % (law(K1_REF, e1), law(K2_REF, e2)))
    package = case / "constant/thermoPhysPropDict"
    package.write_text(package.read_text().replace("( compA  compB  compC )", "( isoA  isoB  isoC )"))
    (case / "system/flowsheetDict").write_text(train(temps, VOLUME, "product", "reactions ( a_to_b b_to_c );"))
    for f in (case / "0").iterdir():
        f.unlink()
    (case / "0/feed").write_text("componentMolarFlows\n{\n    isoA    %g kmol/h;\n}\n\nT               %g K;\nP               %g Pa;\n" % (feed, T_FEED, P))
    seed = "componentMolarFlows\n{\n    isoA    0.2 kmol/h;\n    isoB    0.4 kmol/h;\n    isoC    0.1 kmol/h;\n}\n\nT               350 K;\nP               %g Pa;\n" % P
    for name in ["product"] + ["h%d" % (i + 1) for i in range(len(temps))] + ["r%d" % (i + 1) for i in range(len(temps) - 1)]:
        (case / "0" / name).write_text(seed)


def write_shift(case, temps, volume=V_SHIFT):
    shutil.copytree(SHIFT, case, ignore=shutil.ignore_patterns("expected", "propertyManifest", "reports", "converged"))
    (case / "system/flowsheetDict").write_text(train(temps, volume, "products", "reaction wgs_reversible;"))
    seed = (case / "0/products").read_text()
    for name in ["h%d" % (i + 1) for i in range(len(temps))] + ["r%d" % (i + 1) for i in range(len(temps) - 1)]:
        (case / "0" / name).write_text(seed)


# ---- one run ----------------------------------------------------------------------------------------------

def execute(case, name="choupoSolve"):
    p = subprocess.run([str(binary(name))], cwd=case, env=ENV, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def closures(tag, text, band=0.0005):
    """Mass and element closure (%) of the run that the engine reports on (the replay, for an optimization).

    The shift passes band = 0.003: its records print molar masses to three decimals (28.010 + 18.015 = 46.025
    against 44.010 + 2.016 = 46.026 g/mol), which moves the mass by up to 0.0022 %; the elements close exactly."""
    mass, element = re.search(r"global closure ([\d.]+) %", text), re.search(r"worst element closure off by ([\d.]+) %", text)
    if not mass or not element:
        sys.exit("%s: the run printed no closure\n%s" % (tag, text[-800:]))
    if abs(float(mass.group(1)) - 100) > band or float(element.group(1)) > 0.0005:
        sys.exit("%s: mass closure %s %%, element closure off by %s %%" % (tag, mass.group(1), element.group(1)))


def last_result(text):
    return json.loads(text[text.rindex(BEGIN) + len(BEGIN):text.rindex(END)])


def verdict(text):
    head = re.search(r"=+\s+Optimum[^=\n]*=+\n(.*?)\n=====", text, re.S)
    if not head:
        sys.exit("no Optimum block:\n" + text[-800:])
    b = head.group(1)
    status = re.search(r"status:\s+(.*)", b).group(1).strip()
    word = re.match(r"\w+", status).group(0).lower()
    reason = re.search(r"\((.*)\)\s*$", status).group(1)
    return {"word": word, "why": re.split(r" -- |:", reason)[0].strip(), "certified": "NOT a certified optimum" not in b,
            "runs": int(re.search(r"(?:evaluations|simulator runs):\s+(\d+)", b).group(1)),
            "T": [round(float(x), 3) for x in re.findall(r"outletT\s*=\s*([-0-9.eE+]+)", b)]}


def thin(columns, i, n):
    """Points of one piece's march: the volume in L from the entrance of the tube, and the flows as fractions of the feed."""
    v, total = columns["V"], columns["F_isoA"][0] + columns["F_isoB"][0] + columns["F_isoC"][0]
    step = {1: 5, 3: 10}.get(n, 25)
    pick = sorted(set(range(0, len(v), step)) | {len(v) - 1})
    return [{"v": r6(1000 * (i * VOLUME / n + v[j])), "a": r6(columns["F_isoA"][j] / total), "b": r6(columns["F_isoB"][j] / total)} for j in pick]


def series(tag, spec):
    tmp = Path(tempfile.mkdtemp(prefix="c523_"))
    try:
        case, temps = tmp / "case", spec["T0"]
        write_series(case, temps, spec.get("e1", E1), spec.get("e2", E2), spec.get("feed", FEED))
        method = spec.get("method")
        if method:
            (case / "system/outerDict").write_text(outer(len(temps), method, spec.get("options", OPTIONS[method]), "product.x_isoB", T_LO, T_HI))
        code, text = execute(case)
        closures(tag, text)
        res = last_result(text)
        x, k = res["streams"]["product"]["composition"], res["kpis"]
        row = {"n": len(temps), "J": r8(x["isoB"]), "A": r6(x["isoA"]), "C": r6(x["isoC"])}
        if method:
            row.update(verdict(text), exit=code)
        elif code != 0:
            sys.exit("%s: exit code %d\n%s" % (tag, code, text[-800:]))
        else:
            row["T"] = temps
        if spec.get("detail"):
            pieces = ["piece%d" % (i + 1) for i in range(len(temps))]
            row["k1"], row["k2"] = [r6(k[p]["k_a_to_b"]) for p in pieces], [r6(k[p]["k_b_to_c"]) for p in pieces]
            row["tau"], row["Q"] = [r6(k[p]["tau_s"]) for p in pieces], [r6(k["set%d" % (i + 1)]["Q_kW"]) for i in range(len(temps))]
        if spec.get("march"):
            row["march"] = [q for i, p in enumerate(pieces) for q in thin(res["profiles"][p]["columns"], i, len(temps))]
        return row
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def shift(tag, spec):
    tmp = Path(tempfile.mkdtemp(prefix="c523_"))
    try:
        case, temps = tmp / "case", spec["T0"]
        write_shift(case, temps, spec.get("volume", V_SHIFT))
        if spec.get("method"):
            (case / "system/outerDict").write_text(outer(len(temps), spec["method"], OPTIONS[spec["method"]], "products.x_CO2", S_LO, S_HI))
        code, text = execute(case)
        closures(tag, text, 0.003)
        if code != 0:
            sys.exit("%s: exit code %d\n%s" % (tag, code, text[-800:]))
        x = last_result(text)["streams"]["products"]["composition"]
        row = {"n": len(temps), "X": r8(x["CO2"] / (x["CO2"] + x["CO"]))}
        row.update(verdict(text) if spec.get("method") else {"T": temps})
        return row
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def batch(tag, spec, tube):
    """The 3-piece optimum as a recipe: each piece's temperature held for that piece's residence time."""
    tmp = Path(tempfile.mkdtemp(prefix="c523_"))
    try:
        case = tmp / "case"
        shutil.copytree(BATCH, case, ignore=shutil.ignore_patterns("expected", "reports", "[1-9]*"))
        text = (case / "constant/reactions").read_text()
        for old, k, e in (("1.0e-2", K1_REF, E1), ("2.0e-3", K2_REF, E2)):
            text, n = re.subn(r"A\s+%s;[^\n]*\n\s*Ea\s+0\.0;" % re.escape(old), "A %.10e;\n        Ea %.1f;" % (k * math.exp(1000 * e / (R * T_REF)), 1000 * e), text)
            if n != 1:
                sys.exit("batch03: the rate constants left their place")
        (case / "constant/reactions").write_text(text)
        temps, tau, clock, events = tube["T"], tube["tau"], 0.0, []
        for t, hold in zip(temps[1:], tau):
            clock += hold
            events.append("    { time %.6f; action setParameter; unit reactor; key T_setpoint; value %.6f; }" % (clock, t))
        end = sum(tau)
        (case / "system/flowsheetDict").write_text(
            "units\n(\n    { name reactor; type batchReactor; operation { mode isothermal; T_setpoint %.6f K; } reactions ( A_to_B B_to_C ); }\n);\nrecipe\n(\n%s\n);\n" % (temps[0], "\n".join(events)))
        control = (case / "system/controlDict").read_text()
        for key, value in (("endTime", "%.6f" % end), ("deltaT", "0.1"), ("writeInterval", "%.6f" % end)):
            control = re.sub(r"\b%s\s+[\d.]+;" % key, "%s %s;" % (key, value), control)
        (case / "system/controlDict").write_text(control)
        code, out = execute(case, "choupoBatch")
        if code != 0:
            sys.exit("batch replay: exit code %d\n%s" % (code, out[-800:]))
        a, b, c = [float(v) for v in (case / "trajectory.csv").read_text().strip().split("\n")[-1].split(",")[1:4]]
        return {"J": r8(b / (a + b + c)), "end": r6(end), "T": temps, "switch": [r6(tau[0]), r6(tau[0] + tau[1])]}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def plant(tag, spec):
    tmp = Path(tempfile.mkdtemp(prefix="c523_"))
    try:
        case = tmp / "case"
        shutil.copytree(PLANT, case, ignore=shutil.ignore_patterns("expected", "reports", "*.csv"))
        code, text = execute(case, "choupoCtrl")
        if code != 0:
            sys.exit("ctrl16: exit code %d\n%s" % (code, text[-800:]))
        b = re.search(r"=+\s+Optimum[^=\n]*=+\n(.*?)\n=====", text, re.S).group(1)
        value = lambda c: [r6(float(v)) for v in re.findall(r"controllers\[%d\]\.schedule\[\d\]\.value\s*=\s*(\S+)" % c, b)]
        return {"J": r6(float(re.search(r"best objective:\s+(\S+)", b).group(1))), "runs": int(re.search(r"evaluations:\s+(\d+)", b).group(1)), "feed": value(0), "T": value(1)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- the list of runs -----------------------------------------------------------------------------------------

def ramp(n, a=335.0, b=360.0):
    return [round(a + (b - a) * i / max(n - 1, 1), 4) for i in range(n)]


#  RUNS OF THE ENGINE OF BEFORE 2026-12-26, kept from the table on disk and never re-run: until then Nelder-Mead
#  said converged as soon as its simplex was small, and this one had shrunk onto the lower bound (J = 0.5326, below
#  ONE temperature).  Since C1067 the driver tries one variable at a time from the answer and searches again where
#  that pays; the same start is recorded as starts/hotChecked/10.
KEPT = ("starts/hot/10",)


def kept():
    have = flat(json.loads(OUT.read_text()))
    return {t: have[t] for t in KEPT}


def jobs():
    """tag -> (kind, spec), everything but the runs that need another run's answer."""
    j = {}
    for t in range(300, 401, 2):
        j["single/%d" % t] = ("series", {"T0": [float(t)], "detail": True})
    for t in range(300, 401, 5):
        j["reverse/long/%d" % t] = ("series", {"T0": [float(t)], "e1": 100.0, "e2": 50.0})
        j["reverse/short/%d" % t] = ("series", {"T0": [float(t)], "e1": 100.0, "e2": 50.0, "feed": 40.0, "detail": True})
    for n in NS:
        for m in ("nelderMead", "interiorPoint", "sqp"):
            if m != "sqp" or n <= 12:
                j["pieces/%s/%d" % (m, n)] = ("series", {"T0": [350.0] * n, "method": m})
    for n in (3, 10):
        for name, t0 in (("hot", [395.0] * n), ("cold", [305.0] * n), ("rising", ramp(n))):
            #  C1067: the hot start with ten pieces is run under its own tag; KEPT holds what the search said before.
            j["starts/%s/%d" % ("hotChecked" if (name, n) == ("hot", 10) else name, n)] = ("series", {"T0": t0, "method": "nelderMead"})
        j["starts/hotSqp/%d" % n] = ("series", {"T0": [395.0] * n, "method": "sqp"})
    for tol in LOOSE:
        for n in (1, 2, 3, 5, 10, 20):
            j["loose/%s/%d" % (tol, n)] = ("series", {"T0": [350.0] * n, "method": "nelderMead", "options": LOOSE[tol]})
    problems = [("feed/%g" % f, {"feed": f}) for f in (0.5, 2.0, 4.0)] + [("ratio/1.5", {"e2": 75.0}), ("ratio/3", {"e2": 150.0}), ("ratio/1", {"e2": 50.0}), ("ratio/0.5", {"e1": 100.0, "e2": 50.0})]
    for name, spec in problems:
        for n in (1, 3, 10):
            j["%s/%d" % (name, n)] = ("series", dict(spec, T0=[350.0] * n, method="nelderMead"))
    for i, t0 in enumerate([[330.0, 350.0, 370.0], [370.0, 350.0, 330.0], [345.0, 345.0, 360.0]], 1):
        j["equal/%d" % i] = ("series", {"T0": t0, "e2": 50.0, "method": "nelderMead"})
    j["equal/ten"] = ("series", {"T0": ramp(10), "e2": 50.0, "method": "nelderMead"})
    for n in (1, 3):
        j["short/%d" % n] = ("series", {"T0": [350.0] * n, "e1": 100.0, "e2": 50.0, "feed": 40.0, "method": "nelderMead"})
    for t in range(500, 901, 20):
        j["shift/single/%d" % t] = ("shift", {"T0": [float(t)]})
        j["shift/long/%d" % t] = ("shift", {"T0": [float(t)], "volume": V_LONG})
    for n in (1, 2, 3, 5, 10):
        j["shift/pieces/%d" % n] = ("shift", {"T0": [700.0] * n, "method": "nelderMead"})
    j["plant"] = ("plant", {})
    return j


def followers(got):
    """The runs that replay an optimum or change its order."""
    j, best = {}, {n: got["pieces/nelderMead/%d" % n]["T"] for n in (1, 3, 5, 10)}
    twice = lambda temps: [t for t in temps for _ in (0, 1)]
    for n in (1, 3, 10):
        j["detail/%d" % n] = ("series", {"T0": best[n], "detail": True, "march": True})
    j["orders/reversed"] = ("series", {"T0": best[3][::-1]})
    bumped = list(best[10])
    bumped[4] += 1.0
    j["orders/bumped"] = ("series", {"T0": bumped})
    j["orders/nested"] = ("series", {"T0": twice(best[3])})
    stuck = got["starts/hot/10"]["T"]
    low = [i for i, t in enumerate(stuck) if t < T_LO + 0.5]
    if not low or low[0] == 0 or low[-1] == len(stuck) - 1:
        sys.exit("the hot start with ten pieces no longer leaves pieces at the lower bound inside the tube (%s): section 6 of the chapter must change" % stuck)
    j["orders/nudged"] = ("series", {"T0": [t + (10.0 if i in low else 0.0) for i, t in enumerate(stuck)]})
    j["orders/repaired"] = ("series", {"T0": [round((stuck[i - 1] + stuck[i + 1]) / 2, 3) if i in low else t for i, t in enumerate(stuck)]})
    j["restart/tight"] = ("series", {"T0": twice(best[5]), "method": "nelderMead"})
    j["restart/loose"] = ("series", {"T0": twice(got["loose/1e-3/10"]["T"]), "method": "nelderMead", "options": LOOSE["1e-3"]})
    late = sorted(got["ratio/0.5/3"]["T"])
    j["orders/hotFirst"] = ("series", {"T0": late[::-1], "e1": 100.0, "e2": 50.0})
    j["orders/hotMiddle"] = ("series", {"T0": [late[0], late[2], late[1]], "e1": 100.0, "e2": 50.0})
    return j


RUN = {"series": series, "shift": shift, "plant": plant}


def run_all(todo, got, keep=None):
    lock = threading.Lock()
    # the long ones first, so that the two processes end together
    order = sorted((t for t in todo if t not in got), key=lambda t: -len(todo[t][1].get("T0", [0] * 30)) * (1 if todo[t][1].get("method") or todo[t][0] == "plant" else 0))
    with ThreadPoolExecutor(2) as pool:
        waiting = {pool.submit(RUN[todo[t][0]], t, todo[t][1]): t for t in order}
        for done in as_completed(waiting):
            try:
                row = done.result()
            except SystemExit as e:
                pool.shutdown(cancel_futures=True)
                raise e
            with lock:
                got[waiting[done]] = row
                if keep:
                    keep.write_text(json.dumps(got))
    return got


# ---- what must hold ----------------------------------------------------------------------------------------------

def hold(got):
    """The statements of the chapter that a changed engine would break, checked on whatever rows are present."""
    bad = []
    for n in NS:
        rows = [got[t] for m in OPTIONS for t in ["pieces/%s/%d" % (m, n)] if t in got and got[t]["certified"]]
        if rows and max(r["J"] for r in rows) - min(r["J"] for r in rows) > 2e-7:
            bad.append("n = %d: two methods certify answers that differ by more than 2e-7" % n)
    if "starts/hot/10" in got and "pieces/nelderMead/1" in got:
        r = got["starts/hot/10"]
        if not (r["word"] == "converged" and r["J"] < got["pieces/nelderMead/1"]["J"]):
            bad.append("the kept run from 395 K is not the one section 6 tells of (J = %.7f)" % r["J"])
    if "starts/hotChecked/10" in got and "pieces/nelderMead/10" in got:
        r = got["starts/hotChecked/10"]
        if not (r["word"] == "converged" and abs(r["J"] - got["pieces/nelderMead/10"]["J"]) < 1e-6):
            bad.append("Nelder-Mead from 395 K with ten pieces no longer reaches the ten-piece optimum (J = %.7f): section 6 of the chapter must change" % r["J"])
    if "loose/1e-3/20" in got and "loose/1e-3/10" in got:
        r = got["loose/1e-3/20"]
        if not (r["word"] == "converged" and r["J"] < got["loose/1e-3/10"]["J"]):
            bad.append("Nelder-Mead with tolF 1e-3 no longer returns less with twenty pieces than with ten (J = %.7f): the engine was improved, and section 6 of the chapter must change" % r["J"])
    if bad:
        sys.exit("c523_temperature_rows:\n  " + "\n  ".join(bad))


def table(got):
    pick = lambda head: {t[len(head):]: r for t, r in got.items() if t.startswith(head)}
    by_n = lambda head: [r for _, r in sorted(((int(k), r) for k, r in pick(head).items()))]
    single = [dict(T=r["T"][0], A=r["A"], B=r["J"], C=r["C"], k1=r["k1"][0], k2=r["k2"][0], tau=r["tau"][0]) for r in by_n("single/")]
    curve = lambda head: [{"T": r["T"][0], "B": r["J"]} for r in by_n(head)]
    hottest = got["reverse/short/400"]
    return {
        "_comment": "RECORDED native runs by bin/curate/c523_temperature_rows.py; --check re-runs a subset. Do not edit.",
        "kinetics": {"tRef": T_REF, "k1": K1_REF, "k2": K2_REF, "e1": E1, "e2": E2, "volume": 1000 * VOLUME, "feed": FEED, "tFeed": T_FEED, "tLo": T_LO, "tHi": T_HI},
        "single": single,
        "pieces": {m: by_n("pieces/%s/" % m) for m in OPTIONS},
        "detail": {n: got["detail/%d" % n] for n in (1, 3, 10)},
        "starts": {k: by_n("starts/%s/" % k) for k in ("hot", "hotChecked", "cold", "rising", "hotSqp")},
        "loose": {k: by_n("loose/%s/" % k) for k in LOOSE},
        "feeds": {k: by_n("feed/%s/" % k) for k in ("0.5", "2", "4")},
        "ratios": {k: by_n("ratio/%s/" % k) for k in ("0.5", "1", "1.5", "3")},
        "equal": [got["equal/%d" % i] for i in (1, 2, 3)], "equalTen": got["equal/ten"],
        "orders": {k: got["orders/%s" % k] for k in ("reversed", "bumped", "nested", "nudged", "repaired", "hotFirst", "hotMiddle")},
        "restart": {k: got["restart/%s" % k] for k in ("tight", "loose")},
        "reverse": {"long": curve("reverse/long/"), "short": curve("reverse/short/"), "shortBest": by_n("short/"), "k1": hottest["k1"][0], "k2": hottest["k2"][0], "tau": hottest["tau"][0]},
        "shift": {"volume": 1000 * V_SHIFT, "tLo": S_LO, "tHi": S_HI, "single": [{"T": r["T"][0], "X": r["X"]} for r in by_n("shift/single/")],
                  "long": [{"T": r["T"][0], "X": r["X"]} for r in by_n("shift/long/")], "pieces": by_n("shift/pieces/")},
        "batch": got["batch"], "plant": got["plant"],
    }


def render(data):
    text = json.dumps(data, indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\[\s+([-\d.,e\s]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    return re.sub(r"\{\s+([^{}]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)


# ---- the short check -----------------------------------------------------------------------------------------------

SUBSET = ["single/320", "single/350", "single/370", "pieces/nelderMead/1", "pieces/nelderMead/2", "pieces/nelderMead/3", "pieces/nelderMead/5", "pieces/nelderMead/10",
          "pieces/sqp/3", "pieces/interiorPoint/3", "pieces/interiorPoint/4", "starts/hotChecked/10", "loose/1e-3/10", "loose/1e-3/20", "ratio/0.5/3", "ratio/1/3", "short/1", "shift/single/700", "shift/pieces/3"]
J_TOL, T_TOL, RUN_TOL = 2e-6, 0.05, 0.05


def flat(data):
    """The rows of the stored table under the tags of the runs, for those the short check re-runs."""
    out = {"single/%d" % r["T"]: {"J": r["B"], "T": [r["T"]]} for r in data["single"]}
    for m, rows in data["pieces"].items():
        out.update({"pieces/%s/%d" % (m, r["n"]): r for r in rows})
    for head, group in (("starts", data["starts"]), ("loose", data["loose"]), ("ratio", data["ratios"])):
        out.update({"%s/%s/%d" % (head, k, r["n"]): r for k, rows in group.items() for r in rows})
    out.update({"short/%d" % r["n"]: r for r in data["reverse"]["shortBest"]})
    out.update({"shift/single/%d" % r["T"]: {"J": r["X"], "T": [r["T"]]} for r in data["shift"]["single"]})
    out.update({"shift/pieces/%d" % r["n"]: dict(r, J=r["X"]) for r in data["shift"]["pieces"]})
    return out


def check():
    if not OUT.exists():
        print("c523_temperature_rows: no table; run bin/curate/c523_temperature_rows.py")
        return 1
    have, todo = flat(json.loads(OUT.read_text())), jobs()
    got = run_all({t: todo[t] for t in SUBSET}, kept())
    hold(got)
    bad = []
    for t in SUBSET:
        new, old = got[t], have[t]
        j = new.get("J", new.get("X"))
        if abs(j - old["J"]) > J_TOL:
            bad.append("%s: %.8g, table %.8g" % (t, j, old["J"]))
        if t != "ratio/1/3" and max(abs(a - b) for a, b in zip(new["T"], old["T"])) > T_TOL:
            bad.append("%s: temperatures %s, table %s" % (t, new["T"], old["T"]))
        if "runs" in new and (new["word"], new["certified"]) != (old["word"], old["certified"]):
            bad.append("%s: verdict %s, table %s" % (t, new["word"], old["word"]))
        if "runs" in new and abs(new["runs"] - old["runs"]) > max(3, RUN_TOL * old["runs"]):
            bad.append("%s: %d runs, table %d" % (t, new["runs"], old["runs"]))
    if bad:
        print("c523_temperature_rows: the engine no longer gives the table; run bin/curate/c523_temperature_rows.py\n  " + "\n  ".join(bad))
        return 1
    print("c523_temperature_rows: %d of the table's rows re-run and equal (value within %g, temperatures within %g K, verdicts, runs within %d %%): %s.  The other rows were not re-run."
          % (len(SUBSET), J_TOL, T_TOL, 100 * RUN_TOL, ", ".join(SUBSET)))
    return 0


def main(argv):
    if "--check" in argv:
        return check()
    keep = Path(argv[argv.index("--keep") + 1]) if "--keep" in argv else None
    got = json.loads(keep.read_text()) if keep and keep.exists() else kept()
    run_all(jobs(), got, keep)
    hold(got)
    run_all(followers(got), got, keep)
    if "batch" not in got:
        got["batch"] = batch("batch", {}, got["detail/3"])
    if abs(got["batch"]["J"] - got["detail/3"]["J"]) > 1e-5:
        sys.exit("the batch replay gives %.7f and the tube %.7f" % (got["batch"]["J"], got["detail/3"]["J"]))
    OUT.write_text(render(table(got)))
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
