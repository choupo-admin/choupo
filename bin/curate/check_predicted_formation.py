#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a PREDICTED formation datum never outranks a declared heat, and never makes an equilibrium constant.

    bin/curate/check_predicted_formation.py

WHY.  A record may carry a formation enthalpy estimated from the structure of
the molecule (`standardThermochemistry { origin predictive; ... }`).  A
formation datum normally outranks the reaction's `dH_rxn`; filling a gap with
a prediction would then silently change a case that declares its own heat.
And K is exponential in the datum's error, so a predicted one cannot make K.

WHAT IT CHECKS, on private copies of batch08_isothermal_duty (declared heat
-50 kJ/mol; the copies give A -> B another heat through formation data) and
batch04_reversible_wgs:
  (a) predicted data beside a declared dH_rxn: every KPI of the reactor equals
      the case without formation data, and the run says why;
  (b) the SAME data without `origin` do move the duty (the probe reaches it);
  (c) predicted data and no declared heat: the duty is that of (b), WARNED;
  (d) a reversible reaction whose K needs a predicted datum is refused by name;
      the same record without `origin` runs;
  (e) an unknown `origin` is refused;
  (f) a steady ADIABATIC reactor (cstr04_adiabatic): predicted data alone run
      and are WARNED; beside a declared dH_rxn the run is refused.

WHAT IT DOES NOT CHECK: how good any prediction is.

    reads: tutorials/batch/reactor/batch08_isothermal_duty
    reads: tutorials/batch/reactor/batch04_reversible_wgs
    reads: tutorials/steady/reactors/cstr04_adiabatic
    reads: src/thermo/Component.cpp src/unitOperations/reactor/ReactionHeat.cpp
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

NAME = "check_predicted_formation"
DUTY = "tutorials/batch/reactor/batch08_isothermal_duty"
WGS = "tutorials/batch/reactor/batch04_reversible_wgs"
CSTR = "tutorials/steady/reactors/cstr04_adiabatic"
LIBRARY = "data/standards/components"
failures = []


def reactor(log):
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", log, re.S)
    return json.loads(m.group(1)).get("kpis", {}).get("reactor", {}) if m else {}


def local(case, comp):
    """The component's record inside the case, copied from the library when absent."""
    p = case / "constant/components" / f"{comp}.dat"
    if not p.exists():
        p.parent.mkdir(exist_ok=True)
        text = (gatekit.repo / LIBRARY / f"{comp}.dat").read_text()
        p.write_text(text + f'\nvariationOf {comp};\nvariationReason "probe of {NAME}";\n')
    return p


def duty(origin, declared=True):
    with gatekit.probe_copy(DUTY) as case:
        if origin is not None:
            for comp, h in (("compA", 0.0), ("compB", -20000.0)):
                p = local(case, comp)
                p.write_text(p.read_text() + "\nstandardThermochemistry\n{\n"
                             f"    dHf_298 {h};\n    s_298 200.0;\n    {origin}\n}}\n")
        if not declared:
            gatekit.edit(case / "constant/reactions", r"^\s*dH_rxn\s+-50000;", "", regex=True)
        rc, log = gatekit.run(gatekit.binary("choupoBatch"), case)
        return rc, log, reactor(log)


def main():
    rc, log, base = duty(None)
    key = "E_reaction_total_kJ"
    if rc != 0 or key not in base:
        return gatekit.verdict(NAME, [f"the shipped case does not run (exit {rc}): {log[-400:]}"], "")

    rc, log, a = duty("origin predictive;")
    if rc != 0:
        failures.append(f"(a) predicted data beside a declared heat: exit {rc}: {log[-400:]}")
    for k, v in base.items():
        if isinstance(v, (int, float)) and abs(a.get(k, float("inf")) - v) > 1e-12 * max(1.0, abs(v)):
            failures.append(f"(a) {k}: {v} -> {a.get(k)} when a predicted datum fills the gap")
    if "is a prediction and never replaces it" not in log:
        failures.append("(a) the run does not say that the declared heat is used")

    rc, log, b = duty("")
    if rc != 0 or abs(b.get(key, base[key]) - base[key]) < 1.0:
        failures.append(f"(b) data without `origin` do not move the duty (exit {rc}, {b.get(key)}):"
                        f" the probe proves nothing: {log[-300:]}")

    rc, log, c = duty("origin predictive;", declared=False)
    if rc != 0 or key not in c or key not in b or abs(c[key] - b[key]) > 1e-9:
        failures.append(f"(c) no declared heat: duty {c.get(key)}, expected {b.get(key)} (exit {rc}): {log[-300:]}")
    if "rests on a PREDICTED formation datum" not in log:
        failures.append("(c) the run does not warn that the heat rests on a prediction")

    for origin, refused in (("", False), ("origin predictive;", True)):
        with gatekit.probe_copy(WGS) as case:
            gatekit.edit(local(case, "CO2"), r"^standardThermochemistry\s*\{",
                         "standardThermochemistry\n{\n    " + origin, regex=True)
            rc, log = gatekit.run(gatekit.binary("choupoBatch"), case)
            if not refused and rc != 0:
                failures.append(f"(d) the reversible case with a measured record fails (exit {rc}): {log[-400:]}")
            if refused and (rc == 0 or "CO2" not in log or "is a PREDICTION" not in log):
                failures.append(f"(d) K from a predicted datum was not refused by name (exit {rc}): {log[-400:]}")

    word = "guessed"
    rc, log, _ = duty(f"origin {word};")
    if rc == 0 or f"'{word}' is not accepted" not in log:
        failures.append(f"(e) an unknown origin was not refused (exit {rc}): {log[-300:]}")

    for declared in (False, True):
        with gatekit.probe_copy(CSTR) as case:
            gatekit.edit(local(case, "ethylAcetate"), r"^standardThermochemistry\s*\{",
                         "standardThermochemistry\n{\n    origin predictive;", regex=True)
            if declared:
                gatekit.edit(case / "constant/reactions", r"^    stoichiometry",
                             "    dH_rxn -3000;\n    stoichiometry", regex=True)
            rc, log = gatekit.run(gatekit.binary("choupoSolve"), case)
            if not declared and (rc != 0 or "PREDICTED formation datum (ethylAcetate)" not in log):
                failures.append(f"(f) a predicted datum alone: exit {rc}, or no warning: {log[-400:]}")
            if declared and (rc == 0 or "never replaces a declared heat" not in log):
                failures.append(f"(f) adiabatic, declared beside predicted: not refused (exit {rc}): {log[-400:]}")

    return gatekit.verdict(NAME, failures, f"declared heat kept ({base[key]:.4f} kJ), predicted heat warned"
                           f" ({c.get(key, float('nan')):.4f} kJ), K from a prediction refused")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (gatekit.GateRefusal, gatekit.EditNotApplied) as e:
        print(f"{NAME}: FAILED\n  - {e}")
        sys.exit(1)
