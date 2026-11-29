#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""PC-SAFT root labelling gate (C545).

THE DEFECT IT WOULD HAVE CAUGHT.  PCSAFT::solveDensity takes the lowest-eta
bracket for the vapour and the highest for the liquid.  Where the isotherm
has ONE root only (pressure above the vapour spinodal's pressure for a
liquid-only state, below the liquid spinodal's for a vapour-only one), both
labels returned that one root and `vapourRootIsPseudo` / `liquidRootIsPseudo`
stayed at the base class's `false`: a caller asking for a liquid at a state
that only holds vapour-like density got the vapour root labelled liquid,
silently -- while PCSAFT.H said a missing root is refused.  The cubic EoS says
so with the two flags (CubicEoS.cpp), and StreamEquilibrium.H /
PhaseEnvelope.cpp read them.

Asked through the case's own package (pcsaft01_pure_nhexane,
bin/curate/_gibbsAuditProbe.cpp ZROOT, no unit operation), n-hexane:

  two roots     300 K, 0.2 bar: the vapour and liquid Z differ by a factor
                > 100 and BOTH flags are false;
  liquid only   300 K, 10 bar: both labels give the same Z, the VAPOUR flag
                is true and the liquid flag false;
  vapour only   495 K, 1 bar: both labels give the same Z, the LIQUID flag
                is true and the vapour flag false.

and the header's ln Z accuracy claim (ZEOS: Z() from the density derivative
against P v / RT on the same root) holds at its stated figure.

Sabotage (2026-11-29): both overrides forced to `return false` -> the
liquid-only and vapour-only arms FAIL.

Exit 1 listing failures."""
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
import gibbs_audit_probe  # noqa: E402

CASE = ROOT / "tutorials" / "props" / "molecular" / "pcsaft01_pure_nhexane"
failures = []


def main() -> int:
    msg = gibbs_audit_probe.build()
    if msg:
        print("check_pcsaft_root_label: " + msg)
        return 1
    with tempfile.TemporaryDirectory() as td:
        def roots(T, P):
            v, l = gibbs_audit_probe.ask(
                CASE, ["ZROOT V %g %g 1" % (T, P), "ZROOT L %g %g 1" % (T, P)], td)
            return v, l

        (zv, fv), (zl, fl) = roots(300.0, 0.2e5)
        if not (zv / zl > 100.0):
            failures.append(f"two roots 300 K 0.2 bar: Z {zv} vs {zl} not distinct")
        if fv or fl:
            failures.append(f"two roots: flags vapour {fv} liquid {fl}, both must be 0")

        (zv, fv), (zl, fl) = roots(300.0, 10.0e5)
        if abs(zv - zl) > 1e-9 * zl:
            failures.append(f"liquid only 300 K 10 bar: Z {zv} vs {zl} differ")
        if not (fv == 1.0 and fl == 0.0):
            failures.append(f"liquid only: flags vapour {fv} liquid {fl}, want 1 / 0"
                            " (vapour label returned the liquid root unflagged)")

        (zv, fv), (zl, fl) = roots(495.0, 1.0e5)
        if abs(zv - zl) > 1e-9 * zl:
            failures.append(f"vapour only 495 K 1 bar: Z {zv} vs {zl} differ")
        if not (fl == 1.0 and fv == 0.0):
            failures.append(f"vapour only: flags vapour {fv} liquid {fl}, want 0 / 1"
                            " (liquid label returned the vapour root unflagged)")

        # ln Z accuracy: Z() from the density derivative vs P v/(RT).
        for T, P in ((300.0, 10.0e5), (300.0, 100.0e5), (300.0, 0.2e5)):
            zc, zp = gibbs_audit_probe.ask(CASE, ["ZEOS %g %g 1" % (T, P)], td)[0]
            err = abs(zc / zp - 1.0)
            if err > 1.0e-7:
                failures.append(f"ln Z error {err:.2e} at {T} K {P/1e5} bar exceeds 1e-7")

    if failures:
        for f in failures:
            print("FAIL " + f)
        return 1
    print("check_pcsaft_root_label: OK -- for n-hexane through the case's own"
          " package, two density roots leave both pseudo flags false, a"
          " liquid-only state flags the vapour label and a vapour-only state"
          " the liquid label, and Z() from the density derivative agrees with"
          " P v/RT within 1e-7 at three states; mixtures, associating fluids"
          " and near-critical loops the 400-point grid cannot resolve are NOT"
          " checked")
    return 0


if __name__ == "__main__":
    sys.exit(main())
