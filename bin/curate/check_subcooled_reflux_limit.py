#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: at T_R = the distillate's own bubble point the subcooled-reflux branch IS the saturated one (I7 of C603).

    bin/curate/check_subcooled_reflux_limit.py [expected-file]

THE REAL DEFECT THIS WOULD HAVE CAUGHT.  The full MESH prices a subcooled
reflux (`refluxTemperature` T_R) inside stage 1's energy row and publishes the
condenser split from independent terms.  If the residual priced the reflux at
one state and the publication (or the condenser duty) at another, a column
whose T_R equals its own bubble point T_bub -- zero subcooling, nothing to
price -- would still show a subcooling duty, an internal/external reflux ratio
different from 1, or duties off the saturated answer: a branch whose limit
T_R -> T_bub does not reach the saturated branch (the analogue of the Murphree
I4 for E -> 1).  No other output shows it: both columns converge, both close
their balances, and each golden pins what its own run printed.

WHAT IT READS (rule 4e(5): a gate reads, it does not solve).  The golden
`expected` of tutorials/steady/distillation/column34_subcooled_reflux_limit,
which holds the KPIs the ONE walk of that case produced for its two units,
colSat (saturated reflux) and colLimit (refluxTemperature = T_bub):

  colLimit refluxSubcooling_K          |.| <= 1e-6 K
  colLimit Q_condenserSubcooling_kW    |.| <= 1e-6 kW
  colLimit refluxInternalToExternal    within 5 % of 1.  NOT exactly 1: the KPI is
      L_1/(R D) and at a saturated reflux L_1 differs from R D by the latent-heat
      (non-CMO) departure of the stages, measured 0.980277 on this case (2.0 %).  A
      reflux priced at another state would move it by the sensible heat of the
      subcooling, far above that band only for a large mispricing; the exact
      limit is carried by the two zeros above and by the duties.
  Q_condenser_kW, Q_reboiler_kW, D, B, T_top, T_bottom, x_D_LK, x_B_HK:
      colLimit == colSat within 1e-7 relative (the Newton tolerance, with room
      for the 12 digits the golden stores)
  colSat carries none of the subcooled KPIs (a saturated column must not report them).

Run with no argument it reads the tree's golden; an argument names another
expected file (used to prove the gate bites).  It writes nothing.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

CASE = "tutorials/steady/distillation/column34_subcooled_reflux_limit"
ZERO_TOL = {"refluxSubcooling_K": 1e-6, "Q_condenserSubcooling_kW": 1e-6}
SAME = ("Q_condenser_kW", "Q_reboiler_kW", "D", "B", "T_top", "T_bottom", "x_D_LK", "x_B_HK")
REL = 1e-7


def read(path):
    kp = {}
    for ln in Path(path).read_text().splitlines():
        f = ln.split()
        if len(f) >= 4 and f[0] == "kpi":
            try:
                kp[(f[1], f[2])] = float(f[3])
            except ValueError:
                pass
    return kp


def main():
    failures, notes = [], []
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else gatekit.repo / CASE / "expected"
    if not path.is_file():
        failures.append(f"{path} is missing: the case's golden is not recorded")
        return gatekit.verdict("check_subcooled_reflux_limit", failures, "")
    kp = read(path)
    sat, lim = "colSat", "colLimit"
    for key, tol in ZERO_TOL.items():
        v = kp.get((lim, key))
        if v is None:
            failures.append(f"{lim} {key} missing from the golden")
        elif abs(v) > tol:
            failures.append(f"{lim} {key} = {v:.3e}, must be 0 within {tol:g} at zero subcooling")
    v = kp.get((lim, "refluxInternalToExternal"))
    if v is None:
        failures.append(f"{lim} refluxInternalToExternal missing from the golden")
    elif abs(v - 1.0) > 0.05:
        failures.append(f"{lim} refluxInternalToExternal = {v!r}, must be within 5 % of 1 at zero subcooling")
    for key in SAME:
        a, b = kp.get((sat, key)), kp.get((lim, key))
        if a is None or b is None:
            failures.append(f"{key} missing for {sat} or {lim}")
        elif abs(a - b) > REL * max(abs(a), 1e-300):
            failures.append(f"{key}: colLimit {b!r} differs from colSat {a!r} "
                            f"by {abs(a - b) / abs(a):.2e} relative (limit {REL:g})")
    for key in ZERO_TOL:
        if (sat, key) in kp:
            failures.append(f"{sat} reports {key}: a saturated reflux must not carry the subcooled KPIs")
    if not failures:
        notes.append(f"colLimit: subcooling {kp[(lim, 'refluxSubcooling_K')]:.1e} K, "
                     f"Q_sub {kp[(lim, 'Q_condenserSubcooling_kW')]:.1e} kW, L1/(RD) = {kp[(lim, 'refluxInternalToExternal')]:.4f}; "
                     f"{len(SAME)} outputs equal colSat within {REL:g}")
    return gatekit.verdict("check_subcooled_reflux_limit", failures, "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
