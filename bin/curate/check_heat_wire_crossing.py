#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_heat_wire_crossing -- heat carried by a heat wire from a colder giver
to a hotter taker is a second-law violation the run says.

    bin/curate/check_heat_wire_crossing.py

WHY (backlog C1008, 2026-12-20).  A boiler's gas left the economiser at
226 K while the water it heated entered at 378 K, and the run reported every
law HOLD: the second-law ledger judged each unit alone.  The entropy of the
pair is not the test either: at 1.39 mol/s of gas it is still +3.6 W/K with
the gas already 9 K colder than the water.

WHAT.  One small boiler (water at 80 bar against a dry gas, the water units
publish their duty, gas heaters take it) written in a temporary directory:
  (a) three sections, 1.50 mol/s of gas: three wires, all HOLD;
  (b) 1.39 mol/s: the economiser's wire VIOLATES while the entropy of the pair
      is positive; the two others HOLD;
  (c) 1.25 mol/s: VIOLATES, entropy negative;
  (d) one section, gas 1500 K: HOLDS counter-current, and the run says that
      co-current would cross;
  (e) the same with `arrangement coCurrent;`: VIOLATES;
  (f) one section, gas 900 K: the ends hold and the temperatures cross where
      the water starts to boil: VIOLATES, named as crossed inside;
  (g) a wire that carries half of the unit's duty: NOT_JUDGED, by name;
  (h) an unknown arrangement word, or an arrangement on a work wire, is
      refused (exit 2).
In (a) to (g) the exit code is 0 (an alarm), and laws/units.csv,
laws/summary.csv, balances/heatWires.csv and the log say the same verdict.

NOT CHECKED: whether an exchanger of finite area could do the duty; the inside
of a wire whose mixture changes phase (the row says so); heat wires of units
that do not publish where their heat is exchanged (NOT_JUDGED by name).
"""
import csv
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCAN_ROOTS = ("src",)   # it runs choupoSolve on its own temporary cases
NAME = "check_heat_wire_crossing"

THERMO = """recordType thermophysicalPropertySystem;
schemaVersion 1;
components ( N2 O2 CO2 water );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel ideal; standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
pureFluids { water { method IF97; } }
"""
CONTROL = """application choupoSolve;
description "heat wire probe";
verbosity 3;
reports { energyBalance { } }
"""


def stream(flows, T, P):
    body = " ".join("%s %.10g mol/s;" % f for f in flows)
    return "componentMolarFlows { %s }\nT %g K;\nP %g Pa;\n" % (body, T, P)


def gas(n, T):
    return stream((("N2", 0.87 * n), ("CO2", 0.10 * n), ("O2", 0.03 * n)), T, 101325)


def water_unit(name, inlet, outlet, operation, expression="-Q"):
    return ('{ name %s; type phaseChanger; in %s; outputs ( %s ); operation { %s }'
            ' energyOutputs ( { name duty; kind heat; expression "%s"; unit W; } ); }\n'
            % (name, inlet, outlet, operation, expression))


def gas_unit(name, inlet, outlet, source, extra="", kind="heat"):
    return ("{ name %s; type heater; in %s; outputs ( %s ); operation { }"
            " energyInputs ( { from %s.duty; kind %s; target Q; %s } ); }\n"
            % (name, inlet, outlet, source, kind, extra))


def sections(n):
    return (water_unit("economiser", "feedwater", "ecoOut", "subcool 5 K;")
            + water_unit("evaporator", "ecoOut", "satSteam", "outletState saturatedVapour;")
            + water_unit("superheater", "satSteam", "steam", "outletT 773.15 K;")
            + gas_unit("gasSuperheater", "flue", "g1", "superheater")
            + gas_unit("gasEvaporator", "g1", "g2", "evaporator")
            + gas_unit("gasEconomiser", "g2", "stack", "economiser"), gas(n, 1500))


def single(n, T, extra="", expression="-Q", kind="heat"):
    return (water_unit("boil", "feedwater", "steam", "outletT 773.15 K;", expression)
            + gas_unit("gasSide", "flue", "stack", "boil", extra, kind), gas(n, T))


def run(td, name, units, flue):
    case = td / name
    for d in ("0", "constant", "system"):
        (case / d).mkdir(parents=True)
    (case / "0" / "feedwater").write_text(stream((("water", 1.0),), 378.15, 8e6))
    (case / "0" / "flue").write_text(flue)
    for out in re.findall(r"outputs \( (\w+) \)", units):     # seeds, replaced by the run
        (case / "0" / out).write_text(flue if out == "stack" or out[0] == "g" else
                                      (case / "0" / "feedwater").read_text())
    (case / "constant" / "thermoPhysPropDict").write_text(THERMO)
    (case / "system" / "controlDict").write_text(CONTROL)
    (case / "system" / "flowsheetDict").write_text("units\n(\n" + units + ");\n")
    exe = ROOT / "build" / "linux64Gcc" / "choupoSolve"
    p = subprocess.run([str(exe), str(case)], cwd=td, capture_output=True, text=True,
                       env=dict(os.environ, CHOUPO_HOME=str(ROOT)), timeout=300)

    def table(rel):
        f = case / "reports" / rel
        return list(csv.DictReader(f.open())) if f.exists() else []
    return {"exit": p.returncode, "log": p.stdout + p.stderr,
            "wires": {r["wire"]: r for r in table("balances/heatWires.csv")},
            "units": {r["unit"]: r for r in table("laws/units.csv") if r["law"] == "heatWire"},
            "law": {r["law"]: r for r in table("laws/summary.csv")}.get("secondLaw", {})}


def main():
    if not (ROOT / "build" / "linux64Gcc" / "choupoSolve").exists():
        print(f"{NAME}: FAILED -- no build of choupoSolve; a check that cannot run must not pass")
        return 1
    fails = []

    def expect(arm, r, want, reason=None):
        """want: {wire: outcome}.  The four places must agree."""
        if r["exit"] != 0:
            fails.append("(%s) exit %d, not 0: %s" % (arm, r["exit"], r["log"][-300:]))
            return
        if set(r["wires"]) != set(want):
            fails.append("(%s) wires %s, not %s" % (arm, sorted(r["wires"]), sorted(want)))
            return
        for w, outcome in want.items():
            row = r["wires"][w]
            if row["outcome"] != outcome:
                fails.append("(%s) %s is %s, not %s: %s" % (arm, w, row["outcome"], outcome, row["detail"]))
            if r["units"].get(w, {}).get("outcome") != row["outcome"]:
                fails.append("(%s) %s: laws/units.csv disagrees with heatWires.csv" % (arm, w))
            if "heat wire %s: %s" % (w, row["outcome"]) not in r["log"]:
                fails.append("(%s) %s: the log does not say %s" % (arm, w, row["outcome"]))
            if outcome != "HOLDS" and reason and row["reason"] != reason:
                fails.append("(%s) %s: reason %s, not %s" % (arm, w, row["reason"], reason))
        worst = next((v for v in ("VIOLATES", "NOT_JUDGED") if v in want.values()), "HOLDS")
        if r["law"].get("verdict") != worst:
            fails.append("(%s) laws/summary.csv says %s, not %s" % (arm, r["law"].get("verdict"), worst))

    SH, EV, EC = ("superheater.duty->gasSuperheater", "evaporator.duty->gasEvaporator",
                  "economiser.duty->gasEconomiser")
    ONE = "boil.duty->gasSide"
    with tempfile.TemporaryDirectory(prefix="choupo_heatwire_") as d:
        td = Path(d)
        for arm, n, eco in (("a", 1.50, "HOLDS"), ("b", 1.39, "VIOLATES"), ("c", 1.25, "VIOLATES")):
            r = run(td, arm, *sections(n))
            expect(arm, r, {SH: "HOLDS", EV: "HOLDS", EC: eco}, "HEAT_WIRE_CROSSED")
            S = r["wires"].get(EC, {}).get("S_gen_pair_W_per_K", "")
            if not S or (float(S) > 0.0) != (arm != "c"):
                fails.append("(%s) entropy of the economiser pair %s W/K: wrong sign" % (arm, S or "absent"))
        r = run(td, "d", *single(1.5, 1500))
        expect("d", r, {ONE: "HOLDS"})
        if "counter-current only" not in r["wires"].get(ONE, {}).get("detail", ""):
            fails.append("(d) the row does not say that co-current would cross")
        expect("e", run(td, "e", *single(1.5, 1500, "arrangement coCurrent;")),
               {ONE: "VIOLATES"}, "HEAT_WIRE_CROSSED")
        r = run(td, "f", *single(3.3, 900))
        expect("f", r, {ONE: "VIOLATES"}, "HEAT_WIRE_CROSSED_INSIDE")
        row = r["wires"].get(ONE, {})
        if row and not (float(row["T_giver_in_K"]) > float(row["T_taker_out_K"])
                        and float(row["T_giver_out_K"]) > float(row["T_taker_in_K"])):
            fails.append("(f) the ends cross: the arm does not test the inside")
        expect("g", run(td, "g", *single(3.3, 900, expression="-0.5*Q")),
               {ONE: "NOT_JUDGED"}, "SHARED_DUTY")
        for tag, extra, kind in (("h1", "arrangement crossFlow;", "heat"),
                                 ("h2", "arrangement coCurrent;", "work")):
            r = run(td, tag, *single(1.5, 1500, extra, kind=kind))
            if r["exit"] != 2 or "counterCurrent or coCurrent" not in r["log"]:
                fails.append("(h) `%s` on a %s wire is not refused by name (exit %d)"
                             % (extra, kind, r["exit"]))

    if fails:
        print(f"{NAME}: FAILED ({len(fails)} finding(s))")
        for f in fails:
            print("  " + f[:420])
        return 1
    print(f"{NAME}: OK -- a heat wire whose giver is colder than its taker VIOLATES the second law at an"
          " end (also while the pair's entropy is positive) or inside where the water starts to boil;"
          " an uncrossed boiler HOLDS on its three wires; co-current is judged when declared and said"
          " when not; half a duty is NOT_JUDGED by name; the exit code stays 0; an unknown arrangement is"
          " refused.  NOT CHECKED: finite area, the inside of a mixture that changes phase.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
