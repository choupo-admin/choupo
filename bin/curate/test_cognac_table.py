#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Self-test: cognac_table.py finds each component's structure, or refuses by name.

Defect it would catch: a component whose record carries no `InChI` reaching the
network with no structure (or with another component's), and a refusal that does
not say which component and which key is missing.  Needs neither the COGNAC
package nor RDKit: it exercises the reading of the records only, on scratch
records.  Usage: bin/curate/test_cognac_table.py
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cognac_table as ct  # noqa: E402

tmp = Path(tempfile.mkdtemp())
std, case = tmp / "standards", tmp / "case"
(std / "components").mkdir(parents=True)
(case / "constant" / "components").mkdir(parents=True)
(std / "components" / "water.dat").write_text(
    'name water;\n//  InChI "InChI=1S/commented-out";\nInChI "InChI=1S/H2O/h1H2";\nformula H2O;\n')
(std / "components" / "ethanol.dat").write_text("name ethanol;\nformula C2H6O;\n")
(case / "constant" / "components" / "ethanol.dat").write_text(
    'name ethanol;\nInChI "InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3";\n')
(std / "components" / "NaCl.dat").write_text("name NaCl;\nformula NaCl;\n")

fails = []


def expect(cond, what):
    if not cond:
        fails.append(what)


got = ct.structures(["water", "ethanol"], {}, case, std)
expect(got["water"] == ("inchi", "InChI=1S/H2O/h1H2"), f"water read from the catalogue record: {got}")
expect(got["ethanol"][1].startswith("InChI=1S/C2H6O"), f"ethanol read from the case's own record: {got}")
got = ct.structures(["water"], {"water": "O"}, case, std)
expect(got["water"] == ("smiles", "O"), "--structure wins over the record")

for names, needle in ((["water", "NaCl"], "NaCl.dat has no `InChI` key"),
                      (["water", "unobtainium"], "unobtainium (no component record")):
    try:
        ct.structures(names, {}, case, std)
        fails.append(f"{names}: not refused")
    except SystemExit as e:
        expect(needle in str(e) and "water" not in str(e).split(":", 1)[1].split("curate")[0],
               f"{names}: refusal does not name only the culprit and its key: {e}")

if fails:
    print("test_cognac_table: FAIL")
    for f in fails:
        print("  - " + f)
    sys.exit(1)
print("test_cognac_table: OK -- a record's InChI is read (case record first), --structure wins,"
      " a component without either is refused by name with the missing key.  NOT CHECKED: the"
      " InChI -> SMILES step (RDKit) and the network itself.")
