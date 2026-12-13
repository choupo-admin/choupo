#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""The `constant/electrolyte/` sidecars: ALL legs retired (the last one,
`speciationMode replace`, converted 2026-08-02 to D-R1's declared
`networkScope restricted` -- see the restricted-network group of
check_refusal_probes for that side).

Design record: DEV.md section 5 debt 3.

The sidecar directory predates the typed per-record homes.  Measured on
2026-08-02, each of its legs falls into one of two classes:

  RETIRED, because a canonical home already does the same act ---
    `ions.dat`     a monolith list of inline identities, read FIRST and
                   whole-row-first-wins, so it SHADOWED the very record it
                   duplicated.  It did: the tartrate case shipped Tart and
                   HTart in the sidecar while constant/species/Tart.dat and
                   HTart.dat sat beside it holding the same four numbers.
                   Canonical home: constant/species/<name>.dat.
    `speciationMode extend`
                   adding reactions to the curated network is exactly what
                   constant/chemistry/ does (scanRecordDir merges the case
                   directory over the catalogue by FILENAME).  The sidecar
                   merged by SPECIES instead, so it could take over a curated
                   reaction without naming the file it replaced.

  SURVIVING, because nothing else can say it ---
    `speciationMode replace`
                   a DELIBERATELY RESTRICTED network.  pitzer_seawater_verify
                   must exclude the sulfate ion pairs or it double-counts what
                   the HMW ternary terms already carry, and the importer's
                   closure is REACHABILITY-based, so a re-import pulls every
                   excluded record straight back.  Until that restriction has
                   a canonical declaration, dropping this leg would silently
                   change the case's physics.

This gate keeps that split true: the two retirements REFUSE through the real
reader, the survivor still runs and announces itself, and the corpus is
checked for any regrowth of the retired forms.  When `replace` finally gets a
canonical home, THIS FILE is what has to change -- which is the point.

Exit 1 listing failures."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

ROOT = gatekit.repo
#  The corpus arm walks tutorials/ for a regrown constant/electrolyte/ directory (the
#  scan-root reader cannot evaluate gatekit.repo, so the root is declared).
SCAN_ROOTS = ("tutorials/**/constant/electrolyte/*.dat",
              "tutorials/props/electrolyte/tartaricAcid_acidulation",
              "tutorials/props/electrolyte/pitzer_seawater_verify")
TART = ROOT / "tutorials" / "props" / "electrolyte" / "tartaricAcid_acidulation"
PITZ = ROOT / "tutorials" / "props" / "electrolyte" / "pitzer_seawater_verify"
SIDECAR = "constant/electrolyte/speciation.dat"
STRIP = ("expected",)

failures = []
PROPS = None


def run(case: Path):
    return gatekit.run(PROPS, case, timeout=900)


def want(res, tag: str, needles):
    rc, out = res
    if rc == 0:
        failures.append(f"REFUSAL {tag}: expected nonzero exit, got 0")
        return
    for nd in needles:
        if nd not in out:
            failures.append(f"REFUSAL {tag}: message lacks '{nd}'")


def main() -> int:
    global PROPS
    try:
        PROPS = gatekit.binary("choupoProps")
    except gatekit.GateRefusal as e:
        print(f"check_electrolyte_sidecars: {e}")
        return 1

    # ---- CORPUS: the sidecar directory may not regrow ANYWHERE -------------
    #      (all three legs are retired now; the restriction that kept
    #      `replace` alive has its canonical home in D-R1's networkScope.)
    for f in sorted((ROOT / "tutorials").rglob("constant/electrolyte/*.dat")):
        rel = f.relative_to(ROOT)
        failures.append(f"CORPUS: {rel} -- constant/electrolyte/ is fully"
                        " retired (species -> constant/species/, reactions ->"
                        " constant/chemistry/, a deliberate restriction ->"
                        " `networkScope restricted` in the speciation block)")

    # ---- POSITIVE: the converted case builds its network canonically -------
    if (TART / "constant" / "electrolyte").exists():
        failures.append("POSITIVE: tartaricAcid_acidulation still ships a"
                        " constant/electrolyte/ sidecar")
    for rel in ("constant/species/H2Tart.dat",
                "constant/chemistry/HTart-formation.dat",
                "constant/chemistry/Tart-formation.dat"):
        if not (TART / rel).exists():
            failures.append(f"POSITIVE: tartaricAcid_acidulation lacks {rel}"
                            " -- the canonical route is not what it runs on")
    with gatekit.probe_copy(TART, STRIP) as case:
        rc, out = run(case)
    if rc != 0:
        failures.append(f"POSITIVE: tartaricAcid_acidulation exited {rc}")
    else:
        if "[overlay] speciation:" in out:
            failures.append("POSITIVE: the converted case still reads a"
                            " speciation sidecar")
        for sp in ("HTart: reachable from H2Tart",
                   "Tart: reachable from H2Tart"):
            if sp not in out:
                failures.append(f"POSITIVE: '{sp}' absent -- the tartrate"
                                " chemistry did not survive the move to"
                                " constant/chemistry/")
        m = re.search(r"closure over the curated network: (\d+) equilibria"
                      r" activated, (\d+) unreachable", out)
        #  C697 (2026-12-13): on the pitzerHMW operation the network is 5
        #  activated -- the four pairs whose association the Pitzer set's
        #  coefficients already hold (CaHSO4, CaSO4aq, HClaq, KSO4) are left
        #  out and named; the Davies operation of the same case still
        #  activates the sidecar's 9.
        counts = re.findall(r"closure over the curated network: (\d+) equilibria"
                            r" activated, (\d+) unreachable", out)
        omitted = re.search(r"not activated, the association is in the pitzerHMW"
                            r" pair coefficients[^:]*: ([^\n]+)", out)
        if not m or (m.group(1), m.group(2)) != ("5", "1") \
                or ("9", "1") not in counts or not omitted \
                or not all(k in omitted.group(1) for k in ("CaHSO4", "CaSO4aq", "HClaq", "KSO4")):
            failures.append("POSITIVE: the closure is not the network the sidecar"
                            " produced (5 activated on pitzerHMW with CaHSO4,"
                            " CaSO4aq, HClaq, KSO4 named as held by the pair"
                            " coefficients; 9 on Davies; 1 unreachable) -- got"
                            f" {counts}")

    # ---- CONVERTED SURVIVOR: the restriction now lives in the declaration --
    #      (D-R1, approved 2026-08-02; the deep checks are
    #      the restricted-network group's of check_refusal_probes -- here
    #      only the sidecar absence.)
    if (PITZ / "constant" / "electrolyte").exists():
        failures.append("CONVERTED: pitzer_seawater_verify still ships a"
                        " constant/electrolyte/ sidecar -- it converted to"
                        " `networkScope restricted` and the directory must"
                        " stay gone")

    # ---- REFUSAL: the retired identity monolith -----------------------
    with gatekit.probe_copy(TART, STRIP) as case:
        d = case / "constant" / "electrolyte"
        d.mkdir(parents=True, exist_ok=True)
        (d / "ions.dat").write_text(
            'ions ( { species Tart; ion "C4H4O6-2"; z -2; MW 148.07; } );\n')
        res = run(case)
    want(res, "ionsMonolith",
         ["RETIRED monolith identity list",
          "constant/species/<name>.dat",
          "arity failure"])

    # ---- REFUSAL: ANY speciation.dat sidecar (whole file retired) -----
    with gatekit.probe_copy(PITZ, STRIP) as case:
        f = case / SIDECAR
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("speciationMode replace;\nreactions ( );\n")
        res = run(case)
    want(res, "sidecarRetired",
         ["constant/electrolyte/speciation.dat sidecar is"
          " RETIRED",
          "networkScope restricted;",
          "pitzer_seawater_verify"])

    if failures:
        print("check_electrolyte_sidecars: FAIL")
        for x in failures:
            print("  -", x)
        return 1
    print("check_electrolyte_sidecars: OK -- constant/electrolyte/ is fully"
          " retired: every leg refuses by name with its canonical remedy"
          " (species -> constant/species/, reactions -> constant/chemistry/,"
          " restriction -> networkScope restricted), the tartrate case builds"
          " its network canonically (9 activated on Davies, 5 on pitzerHMW with the"
          " pair-held complexes named), and the converted seawater"
          " case ships no sidecar")
    return 0


if __name__ == "__main__":
    sys.exit(main())
