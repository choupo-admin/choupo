#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a Murphree vapour efficiency inside the MESH rows is the same physics as on the bubble-point path.

    bin/curate/check_murphree_mesh.py

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  Until C538 `model simultaneous;` and
`model fullMESH;` REFUSED `murphreeEfficiency`, so a column that needs those
models (a decanter, a stage with two liquids, stage flows that follow the
latent heats) could only be solved on ideal stages: a 1930s bubble-cap column
counted tray by tray came out at 100 % efficiency or not at all.  The rows now
carry  y_j = y_{j+1} + E (K_j x_j - y_{j+1})  on the trays.  The ways that can
be wrong at exit 0, each held by an arm below: a device (reboiler, partial
condenser) treated as a tray; a published profile that still prints the
equilibrium vapour while the rows used the real one; an efficiency that moves
the answer the wrong way; E = 1 no longer being the ideal stage.

WHAT IS CHECKED (private copies of shipped cases; nothing is written in the tree).
  (a) THE SAME COLUMN ON TWO METHODS.  column01 (total condenser),
      c3splitter01 (a close-boiling splitter) and column18 (partial condenser)
      are solved by Wang-Henke and by `simultaneous` at E = 1 and at E = 0.7.
      Both are constant-molal-overflow models, so they solve the same
      equations: the difference in x_D, x_B, T_top and T_bottom at E = 0.7 must
      stay inside the band the two already agree to at E = 1 (1e-6 absolute in
      a fraction, 1e-4 K), and E = 0.7 must have moved the answer by far more.
  (b) E = 1 IS THE IDEAL STAGE.  `murphreeEfficiency 1.0;` written out under
      `simultaneous` and `fullMESH` publishes the KPI line of the column with
      no key, character for character.  (The bytes against the engine before
      this slice are what every column golden holds.)
  (c) MONOTONE.  E = 0.3, 0.5, 0.7, 0.9, 1.0 under `simultaneous` and
      `fullMESH`: the distillate purity rises strictly with E (fewer ideal
      stages' worth of separation in the same trays as E falls).
  (d) THE WITNESS.  column27_murphree_fullMESH announces the rows, and its
      reboiler duty by the reboiler's own envelope (priced on the PUBLISHED
      vapour) equals the duty of the column's whole first law to 1e-6
      relative: the published profile is the vapour the energy rows used.
  (e) TWO LIQUIDS.  column29b_two_liquid_stages at E = 0.7 converges and
      prints the two-liquid convention (y* is the vapour in equilibrium with
      both liquids).

NOT CHECKED: any measured tray.  The efficiency is a declared number; this
gate holds the equations, not the number.
"""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

SCAN_ROOTS = ("src", "tutorials/steady/distillation")
D = "tutorials/steady/distillation/"
TWIN = ("column01_benzene_toluene", "c3splitter01_propylene_propane", "column18_partial_condenser")
KEYS = ("x_D_LK", "x_B_HK", "T_top", "T_bottom")


def edit(case, model, E):
    f = case / "system" / "flowsheetDict"
    t = f.read_text()
    t = re.sub(r"\n[ \t]*model[ \t]+\w+;", "", t, count=1)
    t = re.sub(r"\n[ \t]*murphreeEfficiency[ \t]+[\d.]+;[^\n]*", "", t)
    t, n1 = re.subn(r"(type\s+distillationColumn;)", r"\1\n        model       %s;" % model, t, count=1)
    n2 = 1
    if E is not None:
        t, n2 = re.subn(r"(nStages\s+\d+;)", r"murphreeEfficiency %s;\n            \1" % E, t, count=1)
    if n1 != 1 or n2 != 1:
        raise RuntimeError(f"{case.name}: the column block was not found to edit")
    f.write_text(t)


def kpi_line(out):
    """The JSON object of the column's KPIs as the run prints it."""
    m = re.search(r'^\s*"\w+":\s*(\{[^{}]*"T_top"[^{}]*"x_D_LK"[^{}]*\})\s*,?\s*$', out, re.M)
    return m.group(1) if m else None


def solve(binary, base, model, E):
    with gatekit.probe_copy(D + base) as c:
        edit(c, model, E)
        rc, out = gatekit.run(binary, c)
    line = kpi_line(out)
    k = json.loads(line) if (rc == 0 and line) else None
    return rc, k, line, out


def main():
    failures, notes = [], []
    try:
        binary = gatekit.binary("choupoSolve")
    except gatekit.GateRefusal as e:
        return gatekit.verdict("check_murphree_mesh", [str(e)], "")

    # (a) the same column on two methods
    worst1 = worst7 = 0.0
    for base in TWIN:
        got = {}
        for E in (None, "0.7"):
            for model in ("WangHenke", "simultaneous"):
                rc, k, _, _ = solve(binary, base, model, E)
                if k is None:
                    failures.append(f"(a) {base} {model} E={E or 1}: exit {rc} or no KPI line")
                got[(model, E)] = k
        if any(v is None for v in got.values()):
            continue
        for key in KEYS:
            band = 1e-4 if key.startswith("T_") else 1e-6
            d1 = abs(got[("WangHenke", None)][key] - got[("simultaneous", None)][key])
            d7 = abs(got[("WangHenke", "0.7")][key] - got[("simultaneous", "0.7")][key])
            if not key.startswith("T_"):
                worst1, worst7 = max(worst1, d1), max(worst7, d7)
            if d1 > band:
                failures.append(f"(a) {base} {key}: the two methods differ by {d1:.2e} at E = 1 (band {band:g})"
                                " -- the comparison has no baseline")
            if d7 > band:
                failures.append(f"(a) {base} {key}: Wang-Henke and simultaneous differ by {d7:.2e} at E = 0.7"
                                f" (they agree to {d1:.2e} at E = 1; band {band:g})")
        moved = abs(got[("simultaneous", "0.7")]["x_D_LK"] - got[("simultaneous", None)]["x_D_LK"])
        if not moved > 1e-3:
            failures.append(f"(a) {base}: E = 0.7 moved x_D by {moved:.2e} under simultaneous -- the key is not read")
    notes.append(f"Wang-Henke vs simultaneous on {len(TWIN)} columns: max |dx| {worst1:.1e} at E = 1, {worst7:.1e} at E = 0.7")

    # (b) E = 1 written out, (c) monotone
    for model in ("simultaneous", "fullMESH"):
        _, _, ref, _ = solve(binary, "column02_simultaneous", model, None)
        _, _, one, out1 = solve(binary, "column02_simultaneous", model, "1.0")
        if ref is None or one != ref:
            failures.append(f"(b) {model}: `murphreeEfficiency 1.0;` does not publish the KPI line of the column"
                            " without the key")
        if "in the MESH rows" in out1:
            failures.append(f"(b) {model}: E = 1 announced the Murphree rows (the ideal stage must not enter them)")
        xs = []
        for E in ("0.3", "0.5", "0.7", "0.9"):
            rc, k, _, _ = solve(binary, "column02_simultaneous", model, E)
            if k is None:
                failures.append(f"(c) {model} E = {E}: exit {rc}")
                break
            xs.append(k["x_D_LK"])
        else:
            xs.append(json.loads(ref)["x_D_LK"])
            if any(not b > a + 1e-4 for a, b in zip(xs, xs[1:])):
                failures.append(f"(c) {model}: x_D does not rise with E: " + ", ".join(f"{v:.4f}" for v in xs))
            else:
                notes.append(f"{model} x_D at E 0.3/0.5/0.7/0.9/1: " + "/".join(f"{v:.4f}" for v in xs))

    # (d) the witness
    with gatekit.probe_copy(D + "column27_murphree_fullMESH") as c:
        rc, out = gatekit.run(binary, c)
    line = kpi_line(out)
    if rc != 0 or not line or "in the MESH rows" not in out or "dense finite-difference Jacobian" not in out:
        failures.append(f"(d) column27_murphree_fullMESH: exit {rc}, or the Murphree rows / the dense Jacobian"
                        " were not announced")
    else:
        k = json.loads(line)
        q, qo = k.get("Q_reboiler_kW"), k.get("Q_reboiler_ownEnvelope_kW")
        if q is None or qo is None or abs(q - qo) > 1e-6 * abs(q):
            failures.append(f"(d) the witness's reboiler duty by its own envelope ({qo}) differs from the column's"
                            f" first law ({q}): the published vapour is not the vapour of the rows")
        else:
            notes.append(f"witness x_D {k['x_D_LK']:.4f}, own-envelope reboiler duty equal to {abs(q - qo) / abs(q):.1e}")

    # (e) two liquids
    rc, k, _, out = solve(binary, "column29b_two_liquid_stages", "simultaneous", "0.7")
    if k is None or "Murphree on a stage with two liquids" not in out:
        failures.append(f"(e) column29b at E = 0.7: exit {rc}, or the two-liquid convention was not printed")
    else:
        notes.append("two-liquid column converges at E = 0.7 with its convention printed")

    return gatekit.verdict("check_murphree_mesh", failures, "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
