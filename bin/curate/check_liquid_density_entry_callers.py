#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the pilot's second entry to the liquid density has exactly its named callers.

    bin/curate/check_liquid_density_entry_callers.py

WHY (DEV.md 4c C378, the pilot's rulings).  `liquidProperty::density(const
Request&)` (src/thermo/LiquidPropertyDoor.H) is MIGRATION SCAFFOLDING: the
liquid density through the kernel's methods, beside the slice-0 wrapper
`liquidProperty::evaluate` that every other consumer keeps.  Only the units
the pilot migrates may call it, and the bench probes of the kernel; a new
caller is a decision, so the count can only grow by editing this file's
list, in a commit that says why.  The entry is removed when the last
consumer has moved.

THE CALLERS, by file, with the number of call sites each holds:
  src/unitOperations/rotating/Pump.cpp          1   the pump (inlet state)
  src/unitOperations/reactor/CSTR.cpp           1   the CSTR (feed state, liquid basis)
  src/unitOperations/membrane/SpiralWoundModule.cpp  1   the module's feed density (C402)
  src/unitOperations/membrane/RatedTestInversion.cpp 1   the rated-test probe's feed density (C402)
  src/unitOperations/electrochem/EDCell.cpp     1   the electrodialysis channel's solution density (C421)
  src/unitOperations/batch/BatchDiafilter.cpp   1   one call, asked for the retentate, the permeate and the make-up, each at its own composition (C708)
  src/propertyOps/PropertyEvaluator.cpp         1   the props bench key `rho_liquid_kernel`
  src/applications/choupoProps/PropertyRouteBench.cpp  4   the route bench (its sweep, the address-reuse and the domain-trial checks)
The two bench files are instruments of the kernel, not units pricing a
property (ruling 1 at the pilot's hand-back A).

WHAT IS COUNTED: a call `liquidProperty::density(`, or `density(` inside
`namespace liquidProperty` code that is not the definition, anywhere under
src/ (comments and string literals removed).  The definition in
src/thermo/liquidProperty/DensityResolver.cpp and the declaration in
LiquidPropertyDoor.H are not calls.

NOT CHECKED: that each caller passes the right state (the witnesses and the
demonstrations hold that).
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAME = "check_liquid_density_entry_callers"
ALLOWED = {
    "src/unitOperations/rotating/Pump.cpp": 1,
    "src/unitOperations/reactor/CSTR.cpp": 1,
    "src/unitOperations/membrane/SpiralWoundModule.cpp": 2,    # the module's feed density (C402); pure water's molar volume for the package osmotic law, pi = -RT ln a_w / v_w (C661)
    "src/thermo/ThermoPackage.cpp": 2,                         # the solute pressure leg: apparent molar volume from the solution and the solvent densities, V = m/rho_all - m0/rho_solv (C661)
    "src/unitOperations/membrane/RatedTestInversion.cpp": 1,   # the rated-test probe's feed density (C402)
    "src/unitOperations/electrochem/EDCell.cpp": 1,            # the electrodialysis channel's solution density (C421)
    "src/unitOperations/batch/BatchDiafilter.cpp": 1,          # retentate, permeate and make-up, each at its own composition (C708)
    "src/unitOperations/reactor/PFR.cpp": 1,                  # the liquid feed's molar volume, Q = F v (C421 door slice d)
    "src/unitOperations/crystallisation/Crystalliser.cpp": 1,   # the magma liquor's density (C421 door slice d)
    "src/unitOperations/crystallisation/CrystallisationSaturation.cpp": 1,  # the saturated liquor's density (C421 door slice d)
    "src/unitOperations/rotating/PressureExchanger.cpp": 1,     # the brine's density for the rotor flow (C421 door slice d)
    "src/unitOperations/agitation/AgitatedVessel.cpp": 1,       # the vessel's liquid density for Re and the power number (flow curves, C421 (7))
    "src/propertyOps/FilmProperties.H": 1,                     # the film's density at its own composition, the mole basis aside (C435 slice 4: the membrane benches ask the door)
    "src/propertyOps/PoreTransportBench.cpp": 1,               # the pore bench's film density, same Request form (C435 slice 4)
    "src/propertyOps/PropertyEvaluator.cpp": 1,
    "src/thermo/LiquidPropertyDoor.cpp": 1,                     # `evaluate(density)` IS this entry: the one density door (C445 (2))
    "src/thermo/PricedDensity.cpp": 3,                          # which components the ONE density door can price whole, asked of the door unrecorded (C445 (2); three asks: the set, the thinned set, the set without its traces)
    "src/applications/choupoProps/PropertyRouteBench.cpp": 4,   # the sweep, the address-reuse check, the domain-trial check (two calls)
}
CALL = re.compile(r"\bliquidProperty::density\s*\(")
#  THE UNQUALIFIED CALL (C378 pilot review, S3: the docstring promised it and
#  the pattern did not look).  In a file that opens `namespace liquidProperty`
#  or brings the entry in by `using`, a bare `density(` that is not a member
#  call (`.`/`->`), not another scope's (`::`), and not the definition or the
#  declaration (`Result density(`) is a call of the entry.
OPENS = re.compile(r"\bnamespace\s+liquidProperty\b|\busing\s+(?:Choupo::)?liquidProperty::density\b"
                   r"|\busing\s+namespace\s+(?:Choupo::)?liquidProperty\b")
BARE = re.compile(r"(?<![\w.>:])density\s*\(")
DEFN = re.compile(r"\bResult\s+density\s*\(")


#  A NAMESPACE ALIAS (review PC-06): `namespace lp = liquidProperty;` then
#  `lp::density(`.
ALIAS = re.compile(r"\bnamespace\s+(\w+)\s*=\s*(?:::)?(?:Choupo::)?liquidProperty\s*;")


def calls(text):
    t = strip(text)
    n = len(CALL.findall(t))
    for a in ALIAS.findall(t):
        n += len(re.findall(rf"\b{re.escape(a)}::density\s*\(", t))
    if OPENS.search(t):
        n += len(BARE.findall(t)) - len(DEFN.findall(t))
    return n


def strip(t):
    t = re.sub(r"/\*.*?\*/", " ", t, flags=re.S)
    t = re.sub(r"//[^\n]*", " ", t)
    return re.sub(r'"(?:\\.|[^"\\])*"', '""', t)


def main():
    found = {}
    for p in sorted((ROOT / "src").rglob("*")):
        if p.suffix not in (".cpp", ".H") or not p.is_file():
            continue
        rel = str(p.relative_to(ROOT))
        n = calls(p.read_text(encoding="utf-8", errors="replace"))
        if n:
            found[rel] = n
    bad = []
    for f, n in sorted(found.items()):
        if f not in ALLOWED:
            bad.append(f"NEW CALLER  {f} ({n} call site(s)): the pilot's entry is scaffolding;"
                       " a new caller is a decision -- add it to ALLOWED with its reason, or"
                       " ask through liquidProperty::evaluate")
        elif n != ALLOWED[f]:
            bad.append(f"COUNT  {f}: {n} call site(s), pinned {ALLOWED[f]}")
    for f in sorted(set(ALLOWED) - set(found)):
        bad.append(f"GONE  {f}: no longer calls the entry -- remove it from ALLOWED (the list"
                   " only shrinks as consumers finish moving)")
    if bad:
        print(f"{NAME}: FAIL")
        for b in bad:
            print("  " + b)
        return 1
    print(f"{NAME}: OK -- the pilot's entry liquidProperty::density has its "
          f"{len(ALLOWED)} named callers ({', '.join(Path(f).name for f in ALLOWED)}), "
          "each with its pinned call count; no other file under src/ calls it.  NOT "
          "CHECKED: the state each caller passes.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
