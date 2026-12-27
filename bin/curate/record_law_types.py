#!/usr/bin/env python3
# =============================================================================
#        \|/       C hemicals     | Open-source, glass-box chemical process simulator
#       \\|//      H eat-transfer | https://choupo.org
#      \\\|///     O perations    |
#       \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
#        \|/       P roperties    | Licence: GPL-3.0-or-later
#         |        O ptimization  |
#        /|\                      |
# -------------------------------------------------------------------------------
#     SPDX-License-Identifier: GPL-3.0-or-later
#     Credit and attribution: see AUTHORS
#     Required legal notices:  see NOTICE
# =============================================================================
"""record_law_types -- the law types a component record's property blocks may
name, read from the engine's registries, and the check of a record's law
blocks against them.

  bin/curate/record_law_types.py            write gui/schemas/records/lawTypes.json
  bin/curate/record_law_types.py --check    exit 1 when the file is stale

Source of each entry (nothing is typed by hand except LIQUID_DENSITY, whose
one type is read inline by Component.cpp and has no registry):
  types     registerModel / registerType("<word>", ... make_unique<Class>) in
            the family's registerBuiltins (FAMILY_FILES)
  form      recordLaws::declareForm(family, type, "...") -- the equation with
            the units of its coefficients
  window    recordLaws::declareBuiltInWindow, plus the generic soft window
            keys RecordLaws.cpp reads for every law (Trange, Tmin/Tmax,
            Tlow/Thigh); `domain` is refused today
  keys      the literal keys the class's .cpp looks up on the law's body
            (`lookup*("k")` required, `found("k")` or `*OrDefault` optional);
            a `subDict("b")` gives nested keys `b.k`.  Keys the component
            injects into the body (owner, Tc, Pc, omega, Tb, MW,
            idealGasHeatCapacity) are not record keys and are left out.
The key list is read from source text by pattern, not by a compiler: it is a
reference for authors and for the report, not a proof.
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "src" / "thermo"
OUT = ROOT / "gui" / "schemas" / "records" / "lawTypes.json"

FAMILY_FILES = {
    "vaporPressure": "vaporPressure/VaporPressureModel.cpp",
    "heatCapacity": "heatCapacity/HeatCapacityModel.cpp",
    "liquidViscosity": "transport/LiquidViscosityModel.cpp",
    "liquidThermalConductivity": "transport/LiquidConductivityModel.cpp",
    "surfaceTension": "SurfaceTensionModel.cpp",
}
#  The record block -> its family (RecordLaws.cpp familyOf).
PROPERTIES = {
    "vaporPressure": "vaporPressure",
    "idealGasHeatCapacity": "heatCapacity",
    "liquidHeatCapacity": "heatCapacity",
    "solidHeatCapacity": "heatCapacity",
    "liquidViscosity": "liquidViscosity",
    "liquidThermalConductivity": "liquidThermalConductivity",
    "surfaceTension": "surfaceTension",
    "liquidDensity": "liquidDensity",
}
INJECTED = {"owner", "Tc", "Pc", "omega", "Tb", "MW", "idealGasHeatCapacity", "model"}
#  Keys any law may carry beside its type's: who reads them.
GENERIC_KEYS = {
    "model": "src/thermo/RecordLaws.cpp (the law's type word)",
    "check": "src/applications/choupoProps/RecordLawChecks.cpp:325 (a value the record checks itself against)",
}
#  Keys of INJECTED that a type reads from the record itself (the form says so).
OWN = {"StoredCorrelation": ("Tc",)}
WINDOW_KEYS = ["Trange", "Tmin", "Tmax", "Tlow", "Thigh"]
#  RecordLaws.cpp readTableLaw: the keys a table law may carry.
TABLE_KEYS = {"interpolation": True, "columns": True, "data": True}
#  Component.cpp readLiquidDensity (no registry: one type, read inline).
LIQUID_DENSITY = {"polynomial": {
    "class": "Component::readLiquidDensity", "file": "src/thermo/Component.cpp",
    "form": "rho/(kg/m3) = sum_i c_i (T/K)^i",
    "keys": {"coefficients": {"required": True}, "Trange": {"required": False}}}}

_REG = re.compile(r'register(?:Model|Type)\(\s*"(\w+)".*?make_unique<(\w+)>', re.S)
_FORM = re.compile(r'declareForm\(\s*"(\w+)",\s*(w|"\w+"),\s*((?:"(?:[^"\\]|\\.)*"\s*)+)\)')
_WIN = re.compile(r'declareBuiltInWindow\(\s*"(\w+)",\s*"(\w+)",\s*((?:"(?:[^"\\]|\\.)*"\s*)+)\)')
_FOR = re.compile(r'for \(const char\* w : \{([^}]*)\}\)\s*$')
_LOOK = re.compile(r'(\w+)->(lookup\w*|found|subDict|entryValue)\(\s*"(\w+)"')
_ALIAS = re.compile(r'(?:auto|DictPtr|const auto)\s*&?\s*(\w+)\s*=\s*(\w+)->subDict\(\s*(\w+|"\w+")\s*\)')


def _join(lits):
    return "".join(re.findall(r'"((?:[^"\\]|\\.)*)"', lits))


def _class_file(cls):
    """The .cpp named after the class, else the one defining its constructor."""
    named = sorted(SRC.rglob(f"{cls}.cpp"))
    if named:
        return named[0]
    for p in sorted(SRC.rglob("*.cpp")):
        t = p.read_text(encoding="utf-8", errors="replace")
        if re.search(rf"\b{cls}::{cls}\s*\(", t):
            return p
    return None


def _keys(path):
    text = path.read_text(encoding="utf-8", errors="replace")
    text = re.sub(r"//[^\n]*", "", text)
    body = {"dict", "d"}                # names of the law's own dictionary
    nested = {}                         # var -> "block."
    for var in re.findall(r'\b(\w+)\s*=[^;=]*->subDict\(\s*law_?\s*\)', text):
        body.add(var)                   # `p = ... ? d : d->subDict(law_)`
    for var, parent, arg in _ALIAS.findall(text):
        if arg.startswith('"'):
            if parent in body:
                nested[var] = arg.strip('"') + "."
        else:                           # subDict(law): the law's body
            body.add(var)
    keys = {}
    for var, fn, key in _LOOK.findall(text):
        if var in body:
            pre = ""
        elif var in nested:
            pre = nested[var]
        else:
            continue
        if key in INJECTED and not pre and key not in OWN.get(path.stem, ()):
            continue
        if fn == "subDict":
            continue
        name = pre + key
        opt = fn == "found" or fn.endswith("OrDefault")
        k = keys.setdefault(name, {"required": True})
        if opt:
            k["required"] = False
    return dict(sorted(keys.items()))


def build():
    fams = {}
    for fam, rel in FAMILY_FILES.items():
        text = (SRC / rel).read_text(encoding="utf-8")
        forms, wins = {}, {}
        for m in _FORM.finditer(text):
            words = ([m.group(2).strip('"')] if m.group(2) != "w" else None)
            form = _join(m.group(3))
            if words is None:            # inside `for (const char* w : {...})`
                pre = text[:m.start()].rstrip()
                if pre.endswith("recordLaws::"):
                    pre = pre[:-len("recordLaws::")]
                f = _FOR.search(pre)
                words = re.findall(r'"(\w+)"', f.group(1)) if f else []
            for w in words:
                forms[w] = form
        for m in _WIN.finditer(text):
            wins[m.group(2)] = _join(m.group(3))
        types = {}
        for word, cls in _REG.findall(text):
            p = _class_file(cls)
            t = {"class": cls,
                 "file": p.relative_to(ROOT).as_posix() if p else "",
                 "form": forms.get(word, ""),
                 "keys": _keys(p) if p else {}}
            if word in wins:
                t["builtInWindow"] = wins[word]
            types[word] = t
        #  A form declared for a type whose builder is elsewhere (table).
        for w, f in forms.items():
            types.setdefault(w, {"class": "", "file": "", "form": f, "keys": {}})
        if "table" in types:
            types["table"]["keys"] = {k: {"required": v} for k, v in TABLE_KEYS.items()}
            types["table"]["file"] = "src/thermo/RecordLaws.cpp"
        fams[fam] = dict(sorted(types.items()))
    fams["liquidDensity"] = LIQUID_DENSITY
    return {
        "$comment": "GENERATED by bin/curate/record_law_types.py from the engine's law "
                    "registries. Do not edit by hand.",
        "properties": PROPERTIES,
        "windowKeys": WINDOW_KEYS,
        "genericKeys": GENERIC_KEYS,
        "shapes": {
            "oneLaw": "`<property> { model <type>; <keys>; }`",
            "namedLaws": "`<property> { <name> { [model <type>;] <keys>; } ... "
                         "preferred <name>; }` (the name is the type when it is one)",
            "bare": "surfaceTension only: `surfaceTension { A; B; n; Tc; }` is type tauPower",
        },
        "families": fams,
    }


# ---------------------------------------------------------------- the check
def laws_of(block, prop):
    """(label, type, body) of each law in a record's property block, as
    RecordLaws::parse reads it; type None when the block names no type."""
    named_form = prop in ("liquidViscosity", "liquidThermalConductivity")
    if not isinstance(block, dict):
        return [("(not a block)", None, None)]
    if "model" in block and not named_form:
        return [("", str(block["model"]), block)]
    subs = {k: v for k, v in block.items() if isinstance(v, dict)}
    if prop == "surfaceTension" and not subs:
        return [("", "tauPower", block)]
    return [(k, str(v.get("model", k)), v) for k, v in subs.items()]


def check_block(block, prop, table):
    """Findings for one property block: (kind, text) with kind one of
    unknownType, missingKey, unknownKey."""
    fam = table["properties"].get(prop)
    types = table["families"].get(fam, {})
    out = []
    for label, typ, body in laws_of(block, prop):
        where = f"{prop}.{label}" if label else prop
        t = types.get(typ)
        if t is None:
            out.append(("unknownType", f"{where}: type `{typ}`"))
            continue
        if not t["keys"]:
            continue
        known = set(t["keys"]) | set(table["windowKeys"]) | set(table["genericKeys"])
        for k, v in t["keys"].items():
            head, _, tail = k.partition(".")
            if v["required"] and (head not in body if not tail else
                                  not isinstance(body.get(head), dict) or tail not in body[head]):
                out.append(("missingKey", f"{where} ({typ}): {k}"))
        heads = {k.partition(".")[0] for k in known}
        for k in body:
            if k not in heads:
                out.append(("unknownKey", f"{where} ({typ}): {k}"))
    return out


def load():
    return json.loads(OUT.read_text(encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    new = json.dumps(build(), indent=2) + "\n"
    if a.check:
        old = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if old != new:
            print("record_law_types: gui/schemas/records/lawTypes.json is stale; rerun")
            return 1
        print("record_law_types: up to date")
        return 0
    OUT.write_text(new, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
