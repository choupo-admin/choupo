#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""migrate_psat_provenance -- one-off, idempotent (2026-12-01, proof 3 R3).

    python3 -I bin/curate/migrate_psat_provenance.py [--write]

308 ChemSep-imported records carry ChemSep's own Antoine `vaporPressure`
but a provenance entry (and header comment) written for the Ambrose-Walton
estimate.  This rewrites ONLY that entry and the two header lines, with the
exact text chemsep_to_choupo.component_provenance_block now generates.
No value is touched.  A record whose law is not Antoine is left alone.
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import catalogue
import chemsep_to_choupo as c   # noqa: E402

DIR = c.ROOT / 'data' / 'standards' / 'components'
STALE = re.compile(r'    vaporPressure\n    \{\n        origin        predictive;\n'
                   r'        method        "Ambrose-Walton corresponding states";\n.*?    \}\n', re.S)
NEW = '\n'.join(c.component_provenance_block({'Tc', 'Pc', 'omega'}, True).split('\n')
                  [-9:-1]) + '\n'
HDR = ('  Critical constants are source data; Psat is an explicitly\n'
       '  estimated Ambrose-Walton corresponding-states closure.\n')
HDR_NEW = ('  Critical constants and Psat (Antoine, eqno 10) are source data.\n'
           "  The vapour pressure is the database's own, not an estimate.\n")

n = 0
for f in catalogue.paths():
    t = f.read_text()
    if not STALE.search(t) or not re.search(r'^vaporPressure\n\{\n    model\s+Antoine;', t, re.M):
        continue
    u = STALE.sub(lambda m: NEW, t, count=1).replace(HDR, HDR_NEW, 1)
    n += 1
    if '--write' in sys.argv:
        f.write_text(u)
print(f'{n} records {"rewritten" if "--write" in sys.argv else "would change"}')
