#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""omega_from_boiling_point -- the acentric factor a record's own Tb, Tc and Pc imply.

    python3 -I bin/curate/omega_from_boiling_point.py [--write]

The Ambrose-Walton curve is a function of Tc, Pc and omega only.  For the records
below the imported omega sends it far from 1 atm at the record's own normal boiling
point, and Tb is the datum nearest a measurement.  So omega is the one value for which
Ambrose-Walton gives 101 325 Pa at Tb (their equations, bisection), and it is written
over the imported one with its provenance.  The vapour pressure stays an ESTIMATE and
the engine keeps announcing it as one.

NOT for a substance whose Tb is not a boiling point (it decomposes or sublimes first):
there Tb is the wrong datum, and its record says so in provenance.Tb.
Without --write it only reports, and exits 1 if a record does not hold its own value.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
import check_ambrose_walton_announced as aw  # noqa: E402  (ONE Python Ambrose-Walton)

STD = ROOT / "data" / "standards" / "components"
TOOL = "bin/curate/omega_from_boiling_point.py"
RECORDS = ("aceticAnhydride", "glycerol", "methacrylicAcid", "methylMethacrylate",
           "methylTPentylSulfide", "nitrogenTrioxide")
P_ATM = 101325.0


def omega_at(Tb, Tc, Pc_Pa):
    lo, hi = -0.5, 2.0          # Psat(Tb) falls as omega rises
    if not aw.psat(Tb, Tc, Pc_Pa, lo) > P_ATM > aw.psat(Tb, Tc, Pc_Pa, hi):
        raise SystemExit(f"{TOOL}: no omega in [{lo}, {hi}] gives 1 atm at {Tb} K")
    for _ in range(200):
        m = 0.5 * (lo + hi)
        lo, hi = (m, hi) if aw.psat(Tb, Tc, Pc_Pa, m) > P_ATM else (lo, m)
    return 0.5 * (lo + hi)


def main():
    write, bad = "--write" in sys.argv, 0
    for name in RECORDS:
        p = STD / f"{name}.dat"
        t = p.read_text()
        Tb, Tc, Pc, w = (float(re.search(r"^%s\s+([0-9.eE+-]+)\s*;" % k, t, re.M).group(1))
                         for k in ("Tb", "Tc", "Pc", "omega"))
        new = round(omega_at(Tb, Tc, Pc * 1e5), 6)
        err = 100.0 * (aw.psat(Tb, Tc, Pc * 1e5, w) / P_ATM - 1.0)
        print(f"{name:22s} Tb {Tb:g} K  omega {w:g} (AW at Tb {err:+.1f} %)  from Tb {new:g}")
        if abs(new - w) <= 1e-6:
            continue
        bad += 1
        if not write:
            continue
        t = re.sub(r"^omega .*$", f"omega       {new:g};      // [-] from Tb, Tc and Pc (provenance.omega)",
                   t, count=1, flags=re.M)
        ent = ("    omega\n    {\n"
               "        origin        estimated;\n"
               '        method        "the one omega for which the Ambrose-Walton equations give 101 325 Pa '
               f'at the record\'s Tb {Tb:g} K with its Tc {Tc:g} K and Pc {Pc:g} bar";\n'
               '        citation      "Ambrose, D.; Walton, J. Pure Appl. Chem. 61 (1989) 1395-1403";\n'
               f'        derivedBy     "{TOOL}";\n'
               '        uncertainty   "that of Tb, Tc and Pc, which their source does not quantify; read it as the '
               'omega of this estimate, not as a measured acentric factor";\n'
               f'        replaces      "omega {w:g}, ChemSep v8.3, with which the same equations miss 1 atm at Tb by {err:+.1f} %";\n'
               "        reviewStatus  autoPromoted;\n"
               "        review        { by none; }   // DEV.md 4c C300 rule 4: nobody has reviewed it\n"
               '        reviewReason  "computed by a machine from the record\'s own constants";\n'
               "    }\n")
        t, n = re.subn(r"^    omega\n    \{\n.*?^    \}\n", lambda _: ent, t, count=1, flags=re.S | re.M)
        if n != 1:
            raise SystemExit(f"{TOOL}: {name} has no provenance.omega entry to replace")
        p.write_text(t)
    return 1 if bad and not write else 0


if __name__ == "__main__":
    sys.exit(main())
