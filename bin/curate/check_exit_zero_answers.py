#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_exit_zero_answers -- nine runs that used to end at exit 0 (or with a
false sentence) on a wrong answer, held to the right one (BACKLOG C1067, C1078,
C288, found by the lesson builders of the EduTools, 2026-12-23 to 27).

Each arm is a scratch copy of a shipped case with one edit, and each right
answer is reached another way than the code it judges:

  counts    `nStages 12.5;` ran as 12 stages in silence (a truncating cast);
            now refused by name.  `nStages 12;` still runs.
  scan      propertyScanBinary with a feed of ONE liquid beside the gap said
            "the model predicts MISCIBILITY"; the two liquids are those the
            shipped feed, inside the gap, finds (1e-5 in x1).
  drop      heatExchanger published a tube-side pressure drop of 280 kPa for
            nitrogen entering at 101.3 kPa; now refused naming the side, and
            the shipped 17.8 kPa (over a tenth of the inlet) is announced.
  mode      `mode adiabatic;` on an equilibriumReactor was read by nobody: the
            bed ran isothermal.  Refused by name.
  boiling   a batchReactor at 404 K whose liquid boils at 385 K at its own
            pressure said nothing.  Announced once, at the first step where
            the bubble pressure SUM x Psat (Antoine, computed here) passes P;
            the shipped run, which stays below, says nothing.
  mixer     two cold liquids merged at a declared T above their bubble point
            left as a liquid (vf 0) with a liquid's enthalpy.  The outlet
            carries the vapour fraction isothermalFlash gives the same stream,
            and duty = H(out) - SUM H(in) of the stream table.
  cstr      Monod growth with decay was refused as a reactor that "has no
            steady state".  It has one; the three mole balances are checked
            here from the outlet and the declared laws.
  simplex   Nelder-Mead stopped with two of its variables on a bound and said
            converged: three temperatures in series gave less than ONE
            (0.510 against 0.546).  A feasible point of the problem (the three
            equal, at the single optimum) is a floor no optimum may miss.

  thermal   `thermalMode adiabatic;` on a cstr or a pfr written with one
            `reaction <name>;` was read by nobody: both ran isothermal at
            exit 0 (cstr01: T 350 K, X 0.5075, Q_kW -0.2137; pfr01: T 350 K,
            X 0.6432, Q_kW -0.2708).  Now the outlet has the enthalpy of the
            feed in the stream table, its T moves, the tank's conversion is
            k tau / (1 + k tau) with k(T_out) computed here, and the
            `reactions ( )` form gives the same outlet.  A heat declared on
            the reaction, and the neighbors' key `mode`, are refused by name.

NOT COVERED: that a simplex which passes the driver's one-variable check is at
the optimum (a ridge at 45 degrees to the axes passes it), the shell-side drop,
and a boiling liquid whose components' Psat the package cannot give (no claim
is made there, by the unit or here).

Exit 1 listing failures."""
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
sys.path.insert(0, str(Path(__file__).resolve().parent))
import case_records   # noqa: E402

T = ROOT / "tutorials"
#  It runs the built binary (every source can move an answer) on private copies of these cases.
SCAN_ROOTS = ("src", "bin/curate/c523_temperature_rows.py", "tutorials/steady/optimisation/optim06_integer_stages",
              "tutorials/props/scan/binary01_lle_water_nbutanol", "tutorials/steady/heat/heatExchanger06_gas_cooler_in_tubes",
              "tutorials/steady/reactors/equil02_methanol_declared_pathways", "tutorials/batch/reactor/batch26_cooling_failure",
              "tutorials/steady/flash/flash01_benzene_toluene", "tutorials/steady/reactors/cstr03_series_selectivity",
              "tutorials/steady/reactors/cstr01_first_order", "tutorials/steady/reactors/pfr01_first_order")
failures = []


def copy(tmp, tag, case, edits=()):
    """A copy with (file, pattern, replacement, count) edits, each found `count` times or the GATE is at fault."""
    dst = tmp / tag
    shutil.copytree(T / case, dst, ignore=shutil.ignore_patterns("expected", "reports", "converged", "postProcessing", "log.*"))
    case_records.unpin(dst)
    for name, pat, rep, count in edits:
        f = dst / name
        s, n = re.subn(pat, rep, f.read_text(), flags=re.M)
        if n != count:
            raise SystemExit("check_exit_zero_answers: %s: %r found %d times in %s, not %d -- fix the GATE" % (tag, pat, n, name, count))
        f.write_text(s)
    return dst


def run(binary, case):
    p = subprocess.run([str(ROOT / "build/linux64Gcc" / binary), "."], cwd=case, env=dict(os.environ, CHOUPO_HOME=str(ROOT)),
                       capture_output=True, text=True, timeout=900)
    return p.returncode, p.stdout + p.stderr


def result(out):
    i = out.rfind("<<<Choupo:result-begin>>>")
    return json.loads(out[i + 25:out.index("<<<Choupo:result-end>>>", i)]) if i >= 0 else None


def fail(m):
    failures.append(m)


def arm_counts(tmp):
    for n, good in (("12.5", False), ("12", True)):
        c = copy(tmp, "n" + n, "steady/optimisation/optim06_integer_stages",
                 [("system/flowsheetDict", r"(\bnStages\s+)\d+;", r"\g<1>%s;" % n, 1)])
        (c / "system/outerDict").unlink()
        rc, out = run("choupoSolve", c)
        if good and rc != 0:
            fail("counts: `nStages 12;` ends at exit %d" % rc)
        if not good and (rc == 0 or "`nStages 12.5`" not in out):
            fail("counts: `nStages 12.5;` ended at exit %d and ran %s stages"
                 % (rc, "".join(re.findall(r'"nStages": ([0-9.]+)', out)[:1]) or "no"))


def arm_scan(tmp):
    got = {}
    for tag, z in (("inside", "0.80"), ("outside", "0.50")):
        c = copy(tmp, "scan" + tag, "props/scan/binary01_lle_water_nbutanol", [("system/propsDict", r"feed\s*\{ water 0\.80; \}", "feed { water %s; }" % z, 1)])
        rc, out = run("choupoProps", c)
        m = re.search(r"two liquid phases at .*x1 = ([0-9.]+) \| ([0-9.]+)", out)
        got[tag] = (float(m.group(1)), float(m.group(2))) if m else None
        if rc != 0 or not m:
            fail("scan: a feed of %s water, %s the gap: exit %d and no two liquids%s"
                 % (z, tag, rc, " -- it says MISCIBILITY" if "MISCIBILITY" in out else ""))
    if all(got.values()) and max(abs(a - b) for a, b in zip(got["inside"], got["outside"])) > 1e-5:
        fail("scan: the two liquids differ with the feed: %s and %s" % (got["inside"], got["outside"]))


def arm_drop(tmp):
    case = "steady/heat/heatExchanger06_gas_cooler_in_tubes"
    rc, out = run("choupoSolve", copy(tmp, "drop0", case))
    if rc != 0 or "more than a tenth of it" not in out:
        fail("drop: the shipped gas cooler: exit %d, and the 17.8 of 101.3 kPa is not announced" % rc)
    rc, out = run("choupoSolve", copy(tmp, "drop1", case, [("0/hotTube", r"N2\s+[0-9.]+ kmol", "N2 420 kmol", 1)]))
    if rc == 0 or "the tube-side pressure drop is" not in out or "cannot pass through this bundle" not in out:
        fail("drop: 420 kmol/h of nitrogen at 101.3 kPa: exit %d with dP_tube = %s kPa published"
             % (rc, "".join(re.findall(r'"dP_tube_kPa": ([0-9.]+)', out)[:1])))


def arm_mode(tmp):
    c = copy(tmp, "mode", "steady/reactors/equil02_methanol_declared_pathways",
             [("system/flowsheetDict", r"(name\s+declared;(?:.|\n)*?operation\s*\{)", r"\g<1> mode adiabatic;", 1)])
    rc, out = run("choupoSolve", c)
    if rc == 0 or "`mode adiabatic;` is not modeled" not in out:
        fail("mode: `mode adiabatic;` on an equilibriumReactor ended at exit %d, without a word" % rc)


def arm_boiling(tmp):
    case = "batch/reactor/batch26_cooling_failure"
    rc, out = run("choupoBatch", copy(tmp, "boil0", case))
    if rc != 0 or "ABOVE ITS BUBBLE POINT" in out:
        fail("boiling: the shipped run (375 K at most): exit %d, or it is said to boil" % rc)
    c = copy(tmp, "boil1", case, [("system/flowsheetDict", r"^(\s+time\s+)600;", r"\g<1>5;", 1)])
    rc, out = run("choupoBatch", c)
    names = ("reactantA", "reactantB", "productP", "solventS")
    law = {}
    for n in names:
        m = re.search(r"vaporPressure\s*\{[^}]*?coefficients\s*\(\s*([-0-9.]+)\s+([-0-9.]+)\s+([-0-9.]+)\s*\)", (c / "constant/components" / (n + ".dat")).read_text())
        law[n] = [float(v) for v in m.groups()]
    first = None
    for r in csv.DictReader((c / "trajectory.csv").open()):
        temp, amount = float(r["reactor.T"]), {n: float(r["reactor.n_" + n]) for n in names}
        p = sum(amount[n] * 1e5 * 10 ** (law[n][0] - law[n][1] / (temp + law[n][2])) for n in names) / sum(amount.values())
        if p > 101300.0:
            first = float(r["t"])
            break
    m = re.search(r"ABOVE ITS BUBBLE POINT from t = ([0-9.]+) s", out)
    if rc != 0 or first is None or not m:
        fail("boiling: the vessel passes its bubble point by t = %s s and the run (exit %d) does not say it" % (first, rc))
    elif not first - 50.0 <= float(m.group(1)) <= first:          # the trajectory is written every 50 s
        fail("boiling: said at t = %s s; SUM x Psat passes P in the 50 s before %g" % (m.group(1), first))


def arm_mixer(tmp):
    flash = copy(tmp, "mixflash", "steady/flash/flash01_benzene_toluene")
    vf = result(run("choupoSolve", flash)[1])["kpis"]["flash01"]["V_over_F"]
    c = copy(tmp, "mix", "steady/flash/flash01_benzene_toluene")
    s = (c / "system/flowsheetDict").read_text()
    feed = re.sub(r"^T\s+370 K;", "T 300 K;", (c / "0/feed").read_text(), flags=re.M)
    for f in (c / "0").iterdir():
        f.unlink()
    for n in ("a", "b", "out"):
        (c / "0" / n).write_text(feed)
    for temp, want in ((370, vf), (385, 1.0)):
        (c / "system/flowsheetDict").write_text(s[:re.search(r"^units", s, re.M).start()]
            + "units\n(\n    { name mix1; type mixer; inputs ( a b ); outputs ( out ); operation { T %d K; } }\n);\n" % temp)
        rc, out = run("choupoSolve", c)
        r = result(out)
        if rc != 0 or not r:
            fail("mixer: declared T = %d K: exit %d" % (temp, rc))
            continue
        st = r["streams"]
        gap = st["out"]["H_kW"] - st["a"]["H_kW"] - st["b"]["H_kW"] - r["kpis"]["mix1"]["Q_kW"]
        if abs(st["out"]["vf"] - want) > 1e-6 or abs(gap) > 1e-3:
            fail("mixer: two liquids merged at %d K leave with vf = %g (the flash of the same stream gives %.6f),"
                 " and the duty misses the stream table by %.1f kW" % (temp, st["out"]["vf"], want, gap))


def arm_cstr(tmp):
    c = copy(tmp, "monod", "steady/reactors/cstr03_series_selectivity",
             [("system/flowsheetDict", r"V_R 5\.0e-3;", "V_R 1;", 1), ("0/feed", r"compA\s+1\.0 kmol/h;", "compA 1.0 kmol/h; compB 0.01 kmol/h;", 1)])
    law = ('%s\n{\n    stoichiometry ( %s );\n    kinetics\n    {\n        type expression;\n        source "gate fixture, author-set numbers";\n'
           '        basis reactorVolume;\n        rateOf extent;\n        parameters { %s }\n        rate "%s";\n    }\n}\n')
    (c / "constant/reactions").write_text(
        law % ("a_to_b", "{ component compA; nu -5; } { component compB; nu 3; }", "mu 0.5 1/h; K 0.05 kmol/m3;", "mu * c[compA] / (K + c[compA]) * c[compB]")
        + law % ("b_to_c", "{ component compB; nu -1; } { component compC; nu 1; }", "kd 0.02 1/h;", "kd * c[compB]"))
    rc, out = run("choupoSolve", c)
    m = re.search(r"tau = ([0-9.]+) s", out)
    if rc != 0 or not m:
        fail("cstr: Monod growth with decay is refused (exit %d)%s" % (rc, ": \"this reactor has no steady state\"" if "has no steady state" in out else ""))
        return
    q = 1.0 / (float(m.group(1)) / 3600.0)                         # m3/h through 1 m3
    st = result(out)["streams"]["product"]
    f = {k: v * st["F"] * 3600.0 for k, v in st["composition"].items()}   # kmol/h
    a, b = f["compA"] / q, f["compB"] / q
    r1, r2 = 0.5 * a / (0.05 + a) * b, 0.02 * b
    for name, off in (("A", 1.0 - f["compA"] - 5 * r1), ("B", 0.01 - f["compB"] + 3 * r1 - r2), ("C", r2 - f["compC"])):
        if abs(off) > 1e-4:                                        # tau is printed to 6 digits
            fail("cstr: the balance of %s is off by %.2e kmol/h at the published steady state" % (name, off))


def arm_simplex(tmp):
    import c523_temperature_rows as rows
    rows.ROOT, rows.ENV = ROOT, dict(os.environ, CHOUPO_HOME=str(ROOT))
    options = "maxIter 20000; tolF 1e-10; tolX 1e-2;"
    one = rows.series("one", {"T0": [350.0], "method": "nelderMead", "options": options})
    three = rows.series("three", {"T0": [399.0] * 3, "method": "nelderMead", "options": options})
    if one["exit"] != 0 or one["word"] != "converged":
        fail("simplex: the search over one temperature did not converge")
    elif three["word"] == "converged" and three["J"] < one["J"] - 1e-6:
        fail("simplex: three temperatures say converged at a yield of %.5f, T = %s, where three equal ones give %.5f"
             % (three["J"], three["T"], one["J"]))
    elif three["word"] != "converged":
        fail("simplex: three temperatures from 399 K: %s" % three["word"])


def arm_thermal(tmp):
    fl = "system/flowsheetDict"
    for unit, case in (("cstr", "steady/reactors/cstr01_first_order"), ("pfr", "steady/reactors/pfr01_first_order")):
        volume = r"^((?:\s*operation\s*\{)?\s*)(V_R\s+0\.005;)"
        adiabatic = (fl, volume, r"\g<1>thermalMode adiabatic; \g<2>", 1)
        c = copy(tmp, unit + "one", case, [adiabatic])
        rc, out = run("choupoSolve", c)
        r = result(out)
        if rc != 0 or not r:
            fail("thermal: %s with `reaction <name>; thermalMode adiabatic;`: exit %d" % (unit, rc))
            continue
        k, feed, prod = r["kpis"]["reactor"], r["streams"]["feed"], r["streams"]["reactorOut"]
        if abs(prod["T"] - feed["T"]) < 1.0 or abs(prod["H_kW"] - feed["H_kW"]) > 1e-4:
            fail("thermal: an adiabatic %s written with one `reaction <name>;` leaves at T = %.2f K (feed %.2f), X = %.4f, and its stream"
                 " table loses %.4f kW: it ran isothermal" % (unit, prod["T"], feed["T"], k["X_limiting"], feed["H_kW"] - prod["H_kW"]))
            continue
        if unit == "cstr":
            law = (c / "constant/reactions").read_text()
            a, ea = (float(re.search(r"^\s*%s\s+([-+0-9.eE]+)" % n, law, re.M).group(1)) for n in ("A", "Ea"))
            da = a * math.exp(-ea / (8.314462618 * prod["T"])) * k["tau_s"]
            if abs(k["X_limiting"] - da / (1.0 + da)) > 1e-4:
                fail("thermal: the adiabatic cstr converts %.5f; k(T_out) tau / (1 + k tau) = %.5f" % (k["X_limiting"], da / (1.0 + da)))
        c = copy(tmp, unit + "list", case, [adiabatic, (fl, r"^(\s*)reaction(\s+)(esterification_etac);", r"\g<1>reactions ( \g<3> );", 1)])
        (c / "system/postDict").unlink()                           # its view reads the names of the one-reaction form
        rc, out = run("choupoSolve", c)
        two = result(out)
        if rc != 0 or not two or abs(two["streams"]["reactorOut"]["T"] - prod["T"]) > 1e-6:
            fail("thermal: %s: `reaction r;` and `reactions ( r );` leave at different temperatures (exit %d)" % (unit, rc))
        rc, out = run("choupoSolve", copy(tmp, unit + "mode", case, [(fl, volume, r"\g<1>mode adiabatic; \g<2>", 1)]))
        if rc == 0 or "its key is `thermalMode`" not in out:
            fail("thermal: `mode adiabatic;` on a %s: exit %d, without the word to write" % (unit, rc))
        block = ('\n    heatOfReaction { value -5 kJ/mol; T 298.15 K; phase liquid; method calorimetry; source "gate fixture"; reason "gate fixture"; }\n')
        rc, out = run("choupoSolve", copy(tmp, unit + "heat", case,
                      [adiabatic, ("constant/reactions", r"^(esterification_etac\s*\{)", r"\g<1>" + block, 1)]))
        if rc == 0 or "would not use the declared value" not in out:
            fail("thermal: a declared heat on an adiabatic %s with one `reaction <name>;`: exit %d, not refused" % (unit, rc))


def main():
    if not (ROOT / "build/linux64Gcc/choupoSolve").exists():
        print("check_exit_zero_answers: the engine is not built -- build first")
        return 1
    with tempfile.TemporaryDirectory() as td:
        for arm in (arm_counts, arm_scan, arm_drop, arm_mode, arm_boiling, arm_mixer, arm_cstr, arm_simplex,
                    arm_thermal):
            arm(Path(td))
    if failures:
        for x in failures:
            print("  FAIL " + x)
        print("check_exit_zero_answers: FAIL")
        return 1
    print("check_exit_zero_answers: OK -- a fractional stage count, a pressure drop above the inlet pressure and `mode adiabatic;` on an"
          " isothermal reactor are refused by name; a scan with its feed beside the gap returns the two liquids of a feed inside it; a"
          " batch reactor above its bubble point says so and one below does not; a mixer heated past its bubble point leaves in the"
          " flash's phase state with a duty the stream table closes; Monod growth with decay has its steady state (three balances by"
          " hand); three temperatures searched by Nelder-Mead give no less than one; an adiabatic cstr or pfr"
          " written with one `reaction` leaves with the enthalpy of its feed.  NOT checked: that a simplex passing the"
          " one-variable check is at the optimum.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
