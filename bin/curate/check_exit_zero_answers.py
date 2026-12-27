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
  twoliquids  the outlet of a heater, cooler, valve or mixer on a package that
            declares two liquids was resolved and priced with ONE liquid
            (C1013): vlle05's heater ended at 352.32 K where 50 kW end at
            343.46, and the next drum paid 194 kW at the same T and P.  A
            drum at the outlet's own T and P must cost nothing, whether the
            outlet comes from the duty or from a target temperature, and the
            state is held to a three-phase flash solved outside the engine.
  boilingbrine  a heater on pitzerHMW took a chloride brine past its boiling
            point and published a liquid at 450 K and 1 bar, at exit 0
            (C1052).  Its outlet must be the state the isothermal flash finds
            at the same T and P.
  recoveries  `water_recovery` of a membrane module is a ratio of VOLUMES (at
            the feed's density) and read as a ratio of water: 15.6 % where
            16.1 % of the water fed permeates (C1043).  Each named recovery
            is recomputed from the stream table, and the old key equals the
            first.
  shortcuts  the extractor printed solvent over feed without its basis and a
            shortcut stage number as a CHECK of the declared count; the
            stripper let a dry gas leave a wet column in silence (C1078).
            The gate reads the sentence and recomputes the vapour the gas
            could hold from the K published at the top.
  fullvessel  a dynamicCSTR of constant volume let F_out = F_in in MOLES
            (C1078): a tracer of another molar volume filled it to 101 % of
            its charge, and A -> 2B never reached a steady state.  The liquid
            volume is summed here from the molar volumes of the two species,
            the second is held to its closed form n_A = n0/(1 + k tau), and
            the duty that holds the esterification of ctrl11 at 340 K to the
            steady cstr of the same volume (0.2 %: the two units take the
            volumetric flow at the outlet and at the inlet).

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
              "tutorials/steady/reactors/cstr01_first_order", "tutorials/steady/reactors/pfr01_first_order",
              "tutorials/steady/flash/vlle05_produced_feed",
              "tutorials/steady/thermo/euniquac03_nacl_kcl_heater", "tutorials/steady/membranes/membrane01_RO_NaCl_seawater",
              "tutorials/steady/absorption/stripper01_NH3_water", "tutorials/steady/absorption/extract03_acetic_acid_mibk_perry",
              "tutorials/ctrl/ctrl26_tank_tracer_step", "tutorials/ctrl/ctrl11_esterification_jacket",
              "tutorials/unsteady/unsteady01_startup_transient")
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


def arm_twoliquids(tmp):
    case = "steady/flash/vlle05_produced_feed"
    heater = r"type        heater;"
    duty = r"operation   \{ Q  50 kW; \}"

    def drum(tag, T, edits=()):
        rc, out = run("choupoSolve", copy(tmp, tag, case, [("system/flowsheetDict", r"T +350\.0 K;", "T %.10g K;" % T, 1), *edits]))
        r = result(out) if rc == 0 else None
        if r is None:
            fail("twoliquids: %s: exit %d" % (tag, rc))
        return r
    first = drum("tl0", 350.0)
    if first is None:
        return
    T, vf = first["kpis"]["preheater"]["T_out"], first["kpis"]["preheater"]["vf_out"]
    #  By hand (fsolve on the NRTL and Antoine equations of the case's records, liquid enthalpy from cp 120 below the ideal gas
    #  at 298.15 K): the 50 kW end at 343.460 K with 0.12856 of the stream as vapour beside two liquids.
    if abs(T - 343.460) > 0.01 or abs(vf - 0.12856) > 1e-4:
        fail("twoliquids: 50 kW take vlle05's feed to %.3f K with a vapour fraction of %.4f; with its two liquids they end at"
             " 343.460 K with 0.1286" % (T, vf))
    for tag, t, edits in (("tlQ", T, ()), ("tlT", 345.0, [("system/flowsheetDict", heater, "type phaseChanger;", 1),
                                                         ("system/flowsheetDict", duty, "operation { outletT 345 K; }", 1)])):
        r = drum(tag, t, edits)
        if r is None:
            continue
        q = r["kpis"]["decanter01"]["Q_kW"]
        if abs(q) > 0.01:
            fail("twoliquids: a drum at the T and P of the %s's outlet (%.2f K) still costs %.1f kW: the outlet was priced with one"
                 " liquid" % ("heater" if tag == "tlQ" else "phaseChanger", t, q))
    #  Two components: the vapour over two liquids has ONE temperature, and a stream there does not say how much of it boils.
    d = copy(tmp, "tlL", "steady/flash/vlle04_two_liquids_decanter")
    (d / "system/flowsheetDict").write_text("units ( { name boiler; type phaseChanger; in feed; outputs ( vapour );"
                                            " operation { outletState saturatedLiquid; P 1 bar; } } );\n")
    for name in ("liquidAlpha", "liquidBeta"):
        (d / "0" / name).unlink()
    rc, out = run("choupoSolve", d)
    r = result(out) if rc == 0 else None
    if r is None or r["streams"]["vapour"]["vf"] != 0.0:
        fail("twoliquids: the outlet asked as saturated liquid of ethanol + cyclohexane, two liquids, is published with a vapour"
             " fraction of %s (exit %d)" % ("none" if r is None else "%.4f" % r["streams"]["vapour"]["vf"], rc))


def arm_boilingbrine(tmp):
    case = "steady/thermo/euniquac03_nacl_kcl_heater"
    model = ("constant/thermoPhysPropDict", r"ionic extendedUNIQUAC;\s*set Thomsen1996;", "ionic pitzerHMW;", 1)
    c = copy(tmp, "brineH", case, [model, ("system/flowsheetDict", r"Q 102\.6 kW;", "Q 300 kW;", 1)])
    rc, out = run("choupoSolve", c)
    r = result(out) if rc == 0 else None
    if r is None:
        fail("boilingbrine: 300 kW into the brine: exit %d" % rc)
        return
    T, vf = (r["streams"]["hotBrine"][k] for k in ("T", "vf"))
    c = copy(tmp, "brineF", case, [model])
    (c / "system/flowsheetDict").write_text("units ( { name f; type isothermalFlash; in feed; outputs ( liquid steam );"
                                            " operation { T %.12g K; P 1 bar; } } );\n" % T)
    for s in ("liquid", "steam"):
        shutil.copy(c / "0/hotBrine", c / "0" / s)
    (c / "0/hotBrine").unlink()
    rc, out = run("choupoSolve", c)
    r = result(out) if rc == 0 else None
    if r is None:
        fail("boilingbrine: a heater leaves the brine at %.2f K and 1 bar with a vapour fraction of %.4f, and the isothermal flash has"
             " no answer there (exit %d)" % (T, vf, rc))
    elif abs(r["kpis"]["f"]["V_over_F"] - vf) > 1e-5 or not 0.05 < vf < 0.2:
        fail("boilingbrine: a heater leaves the brine at %.2f K and 1 bar with a vapour fraction of %.4f; the isothermal flash says %.4f"
             % (T, vf, r["kpis"]["f"]["V_over_F"]))


def flows(case, stream):
    s = (case / "converged" / stream).read_text()
    return {k: float(v) for k, v in re.findall(r"^\s*(\w+)\s+([0-9.eE+-]+) kmol/h;", s, re.M)}


def arm_recoveries(tmp):
    c = copy(tmp, "ro", "steady/membranes/membrane01_RO_NaCl_seawater")
    rc, out = run("choupoSolve", c)
    r = result(out) if rc == 0 else None
    if r is None:
        fail("recoveries: membrane01: exit %d" % rc)
        return
    k, f, p = r["kpis"]["ROunit"], flows(c, "feed"), flows(c, "permeate")
    M = r["componentMolarMass"]
    mass = sum(p[x] * M[x] for x in p) / sum(f[x] * M[x] for x in f)     # one density: the ratio of volumes is that of masses
    for name, want in (("recovery_volume", mass), ("water_recovery", mass), ("recovery_water", p["water"] / f["water"])):
        got = k.get(name)
        if got is None or abs(got - want) > 1e-6:
            fail("recoveries: `%s` of membrane01 is %s; the stream table gives %.5f" % (name, "not published" if got is None else "%.5f" % got, want))


def arm_shortcuts(tmp):
    rc, out = run("choupoSolve", copy(tmp, "ext", "steady/absorption/extract03_acetic_acid_mibk_perry"))
    m = re.search(r"Solvent / feed\s*=\s*([0-9.]+) kmol/kmol \(molar basis; ([0-9.]+) kg/kg\)", out)
    if rc != 0 or not m or abs(float(m.group(2)) - 2.0) > 0.02:
        fail("shortcuts: extract03 is fed 200 kg/h of solvent on 100 kg/h; its report %s"
             % ("says %s kg/kg" % m.group(2) if m else "gives the ratio with no basis"))
    if "Shortcut ESTIMATE of the stage number" not in out:
        fail("shortcuts: extract03 prints its shortcut stage number without saying that it is an estimate")
    c = copy(tmp, "str", "steady/absorption/stripper01_NH3_water")
    rc, out = run("choupoSolve", c)
    m = re.search(r"does not evaporate in this unit.*?mole fraction of ([0-9.]+), that is ([0-9.]+) % of the solvent fed", out)
    if rc != 0 or not m:
        fail("shortcuts: stripper01's gas leaves the wet column dry and the run does not say it (exit %d)" % rc)
        return
    k, feed, gas = result(out)["kpis"]["stripper"], flows(c, "liquidFeed"), flows(c, "richGas")
    top = feed["water"] / sum(feed.values())
    y = k["K_top_water"] * top                      # the feed's own water fraction, 5 % NH3: the top stage's is within 4 % of it
    if abs(float(m.group(1)) / y - 1.0) > 0.05 or abs(float(m.group(2)) / (100 * sum(gas.values()) * y / (1 - y) / feed["water"]) - 1.0) > 0.08:
        fail("shortcuts: stripper01 says %s of water in the gas and %s %% of the solvent; K at the top gives %.4f" % (m.group(1), m.group(2), y))


def arm_fullvessel(tmp):
    comp = "constant/components/compB.dat"
    #  (a) ctrl26's tracer with 1.25 times the carrier's molar volume: the volume of the charge must still be there at the end.
    d = copy(tmp, "fvT", "ctrl/ctrl26_tank_tracer_step", [(comp, r"^Vliq +8\.0e-5;", "Vliq 1.0e-4;", 1)])
    rc, out = run("choupoCtrl", d)
    r = result(out) if rc == 0 else None
    if r is None:
        return fail("fullvessel: ctrl26 with another tracer: exit %d" % rc)
    k = r["kpis"]["reactor"]
    fill = (0.8 * k["n_compA_final"] + 1.0 * k["n_compB_final"]) / (0.8 * 0.01104 + 1.0 * 0.00096)
    if abs(fill - 1.0) > 1e-5:
        fail("fullvessel: a constant-volume vessel ends with %.3f %% of the liquid volume it was charged with" % (100 * fill))
    #  (b) A -> 2B at one temperature, B half of A in mass and in volume, so V / Q stays at 240 s.
    d = copy(tmp, "fvN", "unsteady/unsteady01_startup_transient",
             [(comp, r"^Vliq +8\.0e-5;", "Vliq 4.0e-5;", 1), (comp, r"^MW +30\.0;", "MW 15.0;", 1),
              ("constant/reactions", r"component +compB; +nu +1;", "component compB; nu 2;", 1),
              ("constant/reactions", r"\bA +1\.0e4;", "A 5.0e5;", 1), ("constant/reactions", r"dH_rxn +-5\.0e4;", "dH_rxn 0.0;", 1),
              ("system/controlDict", r"^endTime +\d+;", "endTime 6000;", 1)])
    rc, out = run("choupoSemiContinuous", d)
    r = result(out) if rc == 0 else None
    if r is None:
        return fail("fullvessel: A -> 2B: exit %d" % rc)
    k = r["kpis"]["reactor"]
    tau = 0.012 / 5e-5
    want = 0.012 / (1.0 + 5e5 * math.exp(-5e4 / 8.314462618 / 320.0) * tau)
    got = k["n_compA_final"], k["n_compB_final"]
    if abs(got[0] / want - 1.0) > 1e-4 or abs(got[1] / (2.0 * (0.012 - want)) - 1.0) > 1e-4:
        fail("fullvessel: A -> 2B in a constant-volume tank ends at %.6f and %.6f kmol; its steady state is %.6f and %.6f"
             % (got[0], got[1], want, 2.0 * (0.012 - want)))
    #  (c) the duty of ctrl11 held at 340 K, on the volume of its charge, against the steady reactor.
    V = "4.67182e-3"
    law = "in feed; outputs ( product ); reaction esterification_etac;"
    d = copy(tmp, "fvQ", "ctrl/ctrl11_esterification_jacket",
             [("0/internalStates/reactor", r"V +0\.005;", "V %s;" % V, 1), ("system/controlDict", r"^endTime +\d+;", "endTime 3000;", 1),
              ("system/controlDict", r"^writeInterval +\d+;", "writeInterval 1000;", 1)])
    (d / "system/postDict").unlink()
    (d / "system/flowsheetDict").write_text("units ( { name reactor; type dynamicCSTR; %s operation { energy isothermal; } } );\n" % law)
    rc, out = run("choupoCtrl", d)
    r = result(out) if rc == 0 else None
    if r is None:
        return fail("fullvessel: a reacting vessel held isothermal has no answer (exit %d)" % rc)
    held = r["kpis"]["reactor"]["Q_hold_kW_final"]
    s = copy(tmp, "fvS", "ctrl/ctrl11_esterification_jacket")
    (s / "system/postDict").unlink()
    shutil.rmtree(s / "0/internalStates")
    shutil.copy(s / "0/feed", s / "0/product")
    (s / "system/controlDict").write_text('application choupoSolve; description "the steady reactor"; verbosity 3;\n')
    (s / "system/flowsheetDict").write_text("units ( { name reactor; type cstr; %s operation { V_R %s; } } );\n" % (law, V))
    rc, out = run("choupoSolve", s)
    r2 = result(out) if rc == 0 else None
    if r2 is None:
        return fail("fullvessel: the steady cstr of ctrl11: exit %d" % rc)
    q = r2["kpis"]["reactor"]["Q_kW"]
    if abs(held / q - 1.0) > 2e-3:
        fail("fullvessel: %.5f kW hold ctrl11's reaction at 340 K; the steady reactor asks %.5f" % (held, q))
    if r["kpis"]["balance"].get("energy_closure_rel", 1.0) > 1e-6:
        fail("fullvessel: the energy ledger of the held vessel does not close on its duty")


def main():
    if not (ROOT / "build/linux64Gcc/choupoSolve").exists():
        print("check_exit_zero_answers: the engine is not built -- build first")
        return 1
    with tempfile.TemporaryDirectory() as td:
        for arm in (arm_counts, arm_scan, arm_drop, arm_mode, arm_boiling, arm_mixer, arm_cstr, arm_simplex, arm_thermal, arm_twoliquids,
                    arm_boilingbrine, arm_recoveries, arm_shortcuts, arm_fullvessel):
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
          " hand); three temperatures searched by Nelder-Mead give no less than one; an adiabatic cstr or pfr written with one `reaction` leaves with the enthalpy of its feed; a heater and a phase changer on a package of two liquids leave in the"
          " state a drum at the same T and P finds, at no cost to it; a brine heated past its boiling point leaves boiling;"
          " a membrane module's two recoveries are those of the stream table; the extractor names the basis of its solvent ratio and"
          " calls its shortcut an estimate; the stripper says its solvent does not evaporate; a full stirred tank keeps its liquid volume"
          " and a duty that holds its temperature equals the steady reactor's.  NOT checked: that a simplex passing the"
          " one-variable check is at the optimum.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
