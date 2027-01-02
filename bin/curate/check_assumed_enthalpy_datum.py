#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: an ASSUMED enthalpy datum is an identity -- it cancels, and where it could not, the run refuses.

    bin/curate/check_assumed_enthalpy_datum.py

WHY.  A non-volatile liquid whose formation enthalpy was never measured (an
ionic liquid) may declare `assumedEnthalpyDatum pureLiquid;` in its record:
h = 0 for its pure liquid at 298.15 K (origin assumed).  That constant is a
number nobody measured, so it may reach NO answer.  It cannot, as long as the
component is conserved across every unit: each balance carries it times
(F_out - F_in) = 0.  The engine therefore refuses any unit that creates or
consumes the component (Flowsheet runUnit) and any reaction heat naming it
(ReactionHeat).  Record: docs/design/nonvolatile-liquid-records.md sec. 4;
Theory Guide sec:assumed-enthalpy-datum.

The defect it would catch: a datum that does NOT cancel (a unit priced on one
side only, a leg that drops the constant) would move a closure or a duty when
the constant moves; a reactor that consumed the liquid would publish a heat
of reaction built on a stipulated zero.

WHAT IT CHECKS, on a private copy of
tutorials/steady/thermo/ionicLiquid01_nonvolatile_heater_flash:
  (a) CANCELLATION -- the run is repeated with the constant moved to -400 and
      +1000 kJ/mol (the sabotage hook CHOUPO_ASSUMED_DATUM_SABOTAGE, read once
      in Component and announced).  The stream enthalpies MUST move (proof the
      constant entered), and every unit's dH, its declared energy items, its raw
      imbalance and the plant boundary residual MUST NOT (to 1e-9 kW), nor any
      unit KPI of the result;
  (b) SAID -- the run announces the assumed datum and the per-unit CSV carries
      its `# assumed enthalpy datum:` line;
  (c) REFUSAL (sabotage) -- a conversion reactor consuming the component is
      added; the run must exit non-zero naming the unit, the component and
      the sentence that an enthalpy of formation is what is missing.

WHAT IT DOES NOT CHECK: that no OTHER record's numbers moved (the reach of
the change is the records that opt in, and only this one does; the full sweep
holds the corpus), nor entropy and exergy rows (they are refused by name).

    reads: tutorials/steady/thermo/ionicLiquid01_nonvolatile_heater_flash
    reads: src/thermo/Component.cpp src/unitOperations/flowsheet/Flowsheet.cpp
"""
import csv
import io
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

NAME = "check_assumed_enthalpy_datum"
BASE = "tutorials/steady/thermo/ionicLiquid01_nonvolatile_heater_flash"
STRIP = ("expected", "converged", "reports", "iterations")
COMP = "C6mimNTf2"
OFFSETS = (-4.0e5, 1.0e6)          # J/mol, the constant moved
TOL_KW = 1.0e-9

failures = []


def env_with(offset):
    e = dict(os.environ, CHOUPO_HOME=str(gatekit.repo))
    e.pop("CHOUPO_ASSUMED_DATUM_SABOTAGE", None)
    if offset is not None:
        e["CHOUPO_ASSUMED_DATUM_SABOTAGE"] = repr(offset)
    return e


def unit_rows(case):
    """{unit: {column: float}} of energyBalance_byUnit.csv, its first table."""
    text = (case / "reports/balances/energyBalance_byUnit.csv").read_text()
    head = text.split("\n\n")[0]
    rows = {}
    for r in csv.DictReader(io.StringIO(head)):
        vals = {}
        for k, v in r.items():
            try:
                vals[k] = float(v)
            except (TypeError, ValueError):
                pass
        rows[r["unit"]] = vals
    return rows, text


def boundary(case):
    """Every number of globalEnergyBoundary.csv, by its row label."""
    out = {}
    for line in (case / "reports/balances/globalEnergyBoundary.csv").read_text().splitlines():
        parts = line.split(",")
        if len(parts) >= 2 and not line.startswith("#"):
            try:
                out[parts[0]] = float(parts[1])
            except ValueError:
                pass
    return out


def stream_h(case):
    out = {}
    with open(case / "reports/streams/streamTable.csv") as f:
        for r in csv.DictReader(f):
            for k, v in r.items():
                if k == "enthalpy_kW":
                    try:
                        out[(r.get("stream") or r.get("name"), k)] = float(v)
                    except (TypeError, ValueError):
                        pass
    return out


def kpis(log):
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", log, re.S)
    if not m:
        return {}
    try:
        return json.loads(m.group(1)).get("kpis", {})
    except json.JSONDecodeError:
        return {}


def solve(case, offset):
    rc, log = gatekit.run(gatekit.binary("choupoSolve"), case, env=env_with(offset))
    return rc, log


def main():
    with gatekit.probe_copy(BASE, STRIP) as case:
        rc, log0 = solve(case, None)
        if rc != 0:
            failures.append(f"(a) the shipped case does not run (exit {rc}): {log0[-400:]}")
            return gatekit.verdict(NAME, failures, "")
        rows0, csv0 = unit_rows(case)
        b0, h0, k0 = boundary(case), stream_h(case), kpis(log0)
        if "ASSUMED enthalpy datum" not in log0:
            failures.append("(b) the run does not announce the assumed enthalpy datum")
        if "# assumed enthalpy datum:" not in csv0:
            failures.append("(b) energyBalance_byUnit.csv carries no `# assumed enthalpy datum:` line")
        if not b0:
            failures.append("(a) globalEnergyBoundary.csv holds no number: the plant balance did not close")
        moved_h = 0
        for off in OFFSETS:
            rc, log = solve(case, off)
            if rc != 0:
                failures.append(f"(a) with the constant at {off:g} J/mol the case fails (exit {rc})")
                continue
            if "[sabotage] CHOUPO_ASSUMED_DATUM_SABOTAGE" not in log:
                failures.append(f"(a) the sabotage hook was not read at {off:g} J/mol -- the probe proves nothing")
            rows, _ = unit_rows(case)
            for u, r in rows0.items():
                for col in ("dH_kW", "energy_items_kW", "raw_imbalance_kW", "remaining_kW"):
                    if col in r and col in rows.get(u, {}) and abs(rows[u][col] - r[col]) > TOL_KW:
                        failures.append(f"(a) unit {u}: {col} {r[col]:.12g} -> {rows[u][col]:.12g} kW"
                                        f" when the assumed constant moves by {off:g} J/mol")
            b = boundary(case)
            for k, v in b0.items():
                if "residual" in k.lower() or "closure" in k.lower() or "Q_" in k or "W_" in k:
                    if k in b and abs(b[k] - v) > TOL_KW * max(1.0, abs(v)):
                        failures.append(f"(a) plant boundary {k}: {v:.12g} -> {b[k]:.12g}"
                                        f" when the constant moves by {off:g} J/mol")
            for u, kv in k0.items():
                for key, v in kv.items():
                    w = kpis(log).get(u, {}).get(key)
                    if isinstance(v, (int, float)) and isinstance(w, (int, float)) \
                            and abs(w - v) > 1e-9 * max(1.0, abs(v)):
                        failures.append(f"(a) KPI {u}.{key}: {v:.12g} -> {w:.12g} at {off:g} J/mol")
            h = stream_h(case)
            moved_h += sum(1 for k in h0 if k in h and abs(h[k] - h0[k]) > 1e-6)
        if moved_h == 0:
            failures.append("(a) no stream enthalpy moved with the constant -- the probe did not reach the datum")

    #  (c) the refusal: a reactor that consumes the component.
    with gatekit.probe_copy(BASE, STRIP) as case:
        gatekit.edit(case / "system/flowsheetDict", "        in          hot;\n        outputs     ( lean  vapour );",
                     "        in          reacted;\n        outputs     ( lean  vapour );")
        gatekit.edit(case / "system/flowsheetDict", "    {\n        name        F1;",
                     "    {\n        name        R1;\n        type        conversionReactor;\n"
                     "        in          hot;\n        outputs     ( reacted );\n"
                     "        operation   { conversion 0.10;  T 353 K; }\n"
                     "        reaction    decomposition;\n    }\n    {\n        name        F1;")
        (case / "constant/reactions").write_text(
            "decomposition\n{\n    stoichiometry\n    (\n"
            f"        {{ component {COMP}; nu -1; }}\n    );\n"
            f"    limitingReactant  {COMP};\n}}\n")
        (case / "0/reacted").write_text((case / "0/hot").read_text())
        rc, log = solve(case, None)
        if rc == 0:
            failures.append("(c) a conversion reactor consuming the component RAN: the assumed datum priced"
                            " a heat of reaction")
        else:
            for need in (COMP, "enthalpy of formation", "what is missing"):
                if need not in log:
                    failures.append(f"(c) the refusal does not say `{need}`: {log[-500:]}")
            if "R1" not in log:
                failures.append("(c) the refusal does not name the unit R1")

    return gatekit.verdict(NAME, failures,
        f"{COMP}'s assumed datum cancels: with the constant at 0, {OFFSETS[0]:g} and {OFFSETS[1]:g} J/mol"
        " every unit's dH, energy items and raw imbalance, the plant boundary and every KPI agree to"
        f" {TOL_KW:g} kW while the stream enthalpies move; the run and the per-unit CSV say the datum is"
        " assumed; a conversion reactor consuming the component is refused by name, saying an enthalpy"
        " of formation is what is missing.  NOT CHECKED: other records (none opts in), entropy and"
        " exergy rows (refused by name).")


if __name__ == "__main__":
    sys.exit(main())
