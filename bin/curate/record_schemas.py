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
"""record_schemas -- read catalogue records and compare them with
gui/schemas/records/<kind>.schema.json.

The schemas describe what the ENGINE reads from each kind of record (key,
type, unit, what happens when the key is absent).  This module is the shared
Python side: a dictionary parser, the rule that says which schema a file
belongs to, and the comparison of one parsed record against its schema.

Used by bin/curate/record_schema_report.py (the listing) and by
bin/regen-llm-docs (docs/ai/records-reference.md).

Schema extensions (beside the JSON-Schema words):
  x-reader        "file:line" of the engine code that reads the key
  x-whenMissing   "refuse" | "default" | "ignore" | "announce" | "derived"
                  | "skip" (the whole file is passed over without a message)
  x-default       the value assumed when x-whenMissing is "default"
  x-status        "read" (absent = read) | "metadata" | "guard" | "dead":
                    metadata  the engine does not read it BY DESIGN (source,
                              curation, review, validation, recordType,
                              schemaVersion); x-readBy names the gate, the GUI
                              file, or "people" that read it
                    guard     declares a convention or a unit the engine
                              ASSUMES without checking; x-guardValue is the one
                              value the engine implements (a list: the values
                              allowed), x-guardNote when it is not one word
                    dead      no reader, gate or GUI view reads it, or it
                              repeats a quantity that has another home
  x-duplicateOf   "<path>": the same quantity has another spelling or home
                  there (the key is kept in the records; it is only marked)
  x-open          true: a block whose inner keys are not listed (laws,
                  provenance, free annotation); the comparison stops there
  x-caseOnly      true: only meaningful in a case-local record
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STD = ROOT / "data" / "standards"
SCHEMA_DIR = ROOT / "gui" / "schemas" / "records"

# Order matters: the first kind whose schema claims a file wins.
KINDS = ("component", "salt", "mineral", "species", "equilibriumReaction",
         "gasDissolution", "ionExchange",
         "solutionPair", "henryPair", "nrtlPair", "nrtlPairSets", "uniquacPair",
         "wilsonPair", "pitzerPair", "pitzerMixing", "pitzerSet", "pitzerSetSolids",
         "extendedUniquacSet", "extendedUniquacSpecies", "extendedUniquacInteractions",
         "extendedUniquacSolids", "enrtlPair", "enrtlSet", "enrtlSetPairs")

#  recordType -> kind, for the record types whose directory holds several.
_BY_TYPE = {
    "parameters/Pitzer": {"electrolytePairParameters": "pitzerPair",
                          "electrolyteMixingParameter": "pitzerMixing",
                          "pitzerSet": "pitzerSet",
                          "pitzerSetSolids": "pitzerSetSolids"},
    "parameters/ExtendedUNIQUAC": {"extendedUNIQUACSet": "extendedUniquacSet",
                                   "extendedUNIQUACSpecies": "extendedUniquacSpecies",
                                   "extendedUNIQUACInteractions": "extendedUniquacInteractions",
                                   "extendedUNIQUACSolids": "extendedUniquacSolids"},
    "parameters/eNRTL": {"electrolyteNRTLParameters": "enrtlPair",
                         "eNRTLSet": "enrtlSet",
                         "eNRTLSetPairs": "enrtlSetPairs"},
}

# ------------------------------------------------------------------ parser
_TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"|[{}();]|[^\s{}();"]+')


def strip_comments(text):
    """Drop // and /* */ comments outside quoted strings (a citation may hold
    a URL); line breaks are kept."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c == '"':
            j = i + 1
            while j < n and text[j] != '"':
                j += 2 if text[j] == '\\' else 1
            out.append(text[i:j + 1])
            i = j + 1
        elif text.startswith("//", i):
            j = text.find("\n", i)
            i = n if j < 0 else j
        elif text.startswith("/*", i):
            j = text.find("*/", i + 2)
            j = n if j < 0 else j + 2
            out.append("\n" * text.count("\n", i, j))
            i = j
        else:
            out.append(c)
            i += 1
    return "".join(out)


_strip_comments = strip_comments


class Word(str):
    """A bare token (number, word, unit)."""


class Str(str):
    """A quoted string."""


def tokenize(text):
    return _TOKEN.findall(_strip_comments(text))


def _parse_list(tok, i):
    out = []
    while i < len(tok) and tok[i] != ')':
        t = tok[i]
        if t == '{':
            d, i = _parse_dict(tok, i + 1)
            out.append(d)
        elif t == '(':
            sub, i = _parse_list(tok, i + 1)
            out.append(sub)
        else:
            out.append(Str(t[1:-1]) if t.startswith('"') else Word(t))
            i += 1
    return out, i + 1


def _parse_dict(tok, i):
    """Parse entries until the matching '}' (or end).  Returns (dict, i)."""
    d = {}
    while i < len(tok) and tok[i] != '}':
        key = tok[i]
        i += 1
        if key == ';':
            continue
        if key.startswith('"'):
            key = key[1:-1]
        if i < len(tok) and tok[i] == '{':
            sub, i = _parse_dict(tok, i + 1)
            d[key] = sub
            continue
        vals = []
        while i < len(tok) and tok[i] not in (';', '}'):
            t = tok[i]
            if t == '(':
                lst, i = _parse_list(tok, i + 1)
                vals.append(lst)
            elif t == '{':          # `key value { ... }` is not grammar
                sub, i = _parse_dict(tok, i + 1)
                vals.append(sub)
            else:
                vals.append(Str(t[1:-1]) if t.startswith('"') else Word(t))
                i += 1
        if i < len(tok) and tok[i] == ';':
            i += 1
        d[key] = vals[0] if len(vals) == 1 else vals
    return d, i + 1


def parse_text(text):
    d, _ = _parse_dict(tokenize(text), 0)
    d.pop("FoamFile", None)
    return d


def parse_file(path):
    return parse_text(Path(path).read_text(encoding="utf-8", errors="replace"))


# ----------------------------------------------------------------- schemas
def load_schemas():
    out = {}
    for k in KINDS:
        p = SCHEMA_DIR / f"{k}.schema.json"
        if p.exists():
            out[k] = json.loads(p.read_text(encoding="utf-8"))
    # salt and mineral extend component: resolve the reference once.
    base = out.get("component")
    for k in ("salt", "mineral"):
        s = out.get(k)
        if s and base and "properties" not in s:
            merged = dict(s)
            merged["properties"] = base["properties"]
            merged["required"] = sorted(set(base.get("required", []))
                                        | set(s.get("required", [])))
            merged["x-requiredDropped"] = s.get("x-requiredDropped", [])
            merged["required"] = [r for r in merged["required"]
                                  if r not in merged["x-requiredDropped"]]
            out[k] = merged
    return out


# ------------------------------------------------------------- classifying
SALT_KEYS = ("dissociatesTo", "dissociation")


def _has_dissolution(rec):
    sp = rec.get("solidPhases")
    return isinstance(sp, dict) and any(
        isinstance(v, dict) and "dissolutionReaction" in v for v in sp.values())


def classify(rec, rel):
    """The schema kind of a parsed record, from its path (standards- or
    constant-relative, e.g. 'components/NaCl.dat') and its content.  None
    when no schema in KINDS covers it."""
    parts = Path(rel).parts
    top = parts[0] if parts else ""
    rt = rec.get("recordType")
    if top == "components":
        if any(k in rec for k in SALT_KEYS):
            return "salt"
        if _has_dissolution(rec) and "vaporPressure" not in rec:
            return "mineral"
        return "component"
    if top == "species":
        return "species"
    if top == "chemistry":
        if rt in (None, "aqueousSpeciation") and "species" in rec:
            return "equilibriumReaction"
        if rt == "gasLiquidEquilibrium":
            return "gasDissolution"
        if rt == "ionExchangeEquilibrium":
            return "ionExchange"
        return None
    if top == "parameters" and len(parts) > 1:
        model = parts[1]
        if model == "solution":
            return "solutionPair"
        if model == "Henry":
            return "henryPair"
        if model == "NRTL" and "sets" in rec:
            return "nrtlPairSets"
        if model == "NRTL" and "parameters" in rec:
            return "nrtlPair"
        if model == "UNIQUAC" and "parameters" in rec:
            return "uniquacPair"
        if model == "Wilson" and "parameters" in rec:
            return "wilsonPair"
        return _BY_TYPE.get(f"parameters/{model}", {}).get(rt)
    return None


def catalogue_files():
    """(path, standards-relative path) of every file a schema may cover."""
    for sub in ("components", "species", "chemistry", "parameters/solution",
                "parameters/Henry", "parameters/NRTL", "parameters/UNIQUAC",
                "parameters/Wilson", "parameters/Pitzer",
                "parameters/ExtendedUNIQUAC", "parameters/eNRTL"):
        for p in sorted((STD / sub).rglob("*.dat")):
            yield p, p.relative_to(STD).as_posix()


def case_files(root):
    """(path, constant-relative path) of the records inside cases under root."""
    root = Path(root)
    for p in sorted(root.rglob("constant/*/**/*.dat")):
        rel = p.as_posix().split("/constant/", 1)[1]
        if rel.split("/")[0] in ("components", "species", "chemistry",
                                 "parameters"):
            yield p, rel


# -------------------------------------------------------------- comparison
def _sub_schema(node, key):
    """Schema for child `key` of an object schema node, or None if unknown.
    Returns (schema, known)."""
    props = node.get("properties", {})
    if key in props:
        return props[key], True
    for pat, s in node.get("patternProperties", {}).items():
        if re.fullmatch(pat, key):
            return s, True
    ap = node.get("additionalProperties", False)
    if isinstance(ap, dict):
        return ap, True
    if ap is True:
        return {"x-open": True}, True
    return None, False


CLASSES = ("metadata", "guard", "dead")
LAW_LISTS = ("lawType", "lawMissing", "lawUnknown")
LISTS = ("unknown", "missing") + CLASSES + ("duplicate", "badType", "badGuard") + LAW_LISTS
LAW_KINDS = ("component", "salt", "mineral")

_NUM = re.compile(r"[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?")
_BOOL = ("true", "false", "yes", "no", "on", "off")


def kind_of(v):
    """The dictionary form of a parsed value: number, word, string, list,
    block, or several (a `key a b c;` entry that is not one list)."""
    if isinstance(v, dict):
        return "block"
    if isinstance(v, list):
        return "list"
    if isinstance(v, Str):
        return "string"
    return "number" if _NUM.fullmatch(v) else "word"


def type_ok(v, want):
    """True when parsed value v has the schema type `want` (a word or a list
    of words).  A quoted and a bare word are both a string; an integer is a
    number without a point; a boolean is a word of _BOOL; an array is a
    `( ... )` list (a single bare value is not one)."""
    if isinstance(want, list):
        return any(type_ok(v, w) for w in want)
    k = kind_of(v)
    if want == "number":
        return k == "number"
    if want == "integer":
        return k == "number" and re.fullmatch(r"[-+]?\d+", v) is not None
    if want == "string":
        return k in ("word", "string", "number")
    if want == "boolean":
        return k == "word" and v in _BOOL
    if want == "array":
        return k == "list"
    if want == "object":
        return k == "block"
    return True


def _with_unit(v, want, node):
    """`key 25820 J/mol;`: a number followed by its unit, where the schema
    gives the key a unit (the reader looks it up with its dimensions and
    converts a compatible unit)."""
    wants = want if isinstance(want, list) else [want]
    return ("number" in wants and node.get("unit") and isinstance(v, list)
            and len(v) == 2 and kind_of(v[0]) == "number"
            and kind_of(v[1]) == "word")


def _same(a, b):
    try:
        return float(a) == float(b)
    except (TypeError, ValueError):
        return str(a) == str(b)


def guard_ok(v, want):
    """True when a guard key's value is the one the engine implements."""
    if isinstance(v, (dict, list)):
        return False
    return any(_same(v, w) for w in (want if isinstance(want, list) else [want]))


def compare_laws(rec, law_table):
    """Findings on the property-law blocks of a component record, checked
    against gui/schemas/records/lawTypes.json (bin/curate/record_law_types.py):
    lawType (a type no registry has), lawMissing (a key the type's reader
    looks up without a fallback), lawUnknown (a key the type does not read)."""
    import record_law_types as L
    out = {l: [] for l in LAW_LISTS}
    names = {"unknownType": "lawType", "missingKey": "lawMissing",
             "unknownKey": "lawUnknown"}
    for prop in law_table["properties"]:
        if prop in rec:
            for kind, text in L.check_block(rec[prop], prop, law_table):
                out[names[kind]].append(text)
    return out


def compare(rec, schema):
    """Findings for one parsed record: dict of lists of key paths:
    unknown, missing, metadata, guard, dead (the three classes of a key the
    engine does not read), duplicate ("path -> canonical").  A block named by
    the author (a solid phase, a provenance entry) shows as `*`."""
    out = {l: [] for l in LISTS}
    present = set()
    #  A case-local overlay is a delta over the catalogue record: it carries
    #  only the keys it changes, so nothing is "missing" from it.
    delta = isinstance(rec, dict) and "overlayOf" in rec

    def walk(value, node, path):
        if node.get("x-open"):
            return
        if isinstance(value, dict) and node.get("type", "object") == "object":
            for r in ([] if delta else node.get("required", [])):
                if r not in value:
                    out["missing"].append(f"{path}{r}")
            for k, v in value.items():
                sub, known = _sub_schema(node, k)
                p = f"{path}{k}"
                if not known:
                    out["unknown"].append(p)
                    continue
                if k not in node.get("properties", {}):
                    p = f"{path}*"         # a block named by the author
                present.add(p)
                want = sub.get("type")
                if (want and not sub.get("x-open") and not type_ok(v, want)
                        and not _with_unit(v, want, sub)):
                    out["badType"].append(
                        f"{p}: {kind_of(v)} where the schema has {want}")
                if (sub.get("x-status") == "guard" and "x-guardValue" in sub
                        and not guard_ok(v, sub["x-guardValue"])):
                    out["badGuard"].append(
                        f"{p}: `{v if not isinstance(v, (dict, list)) else kind_of(v)}`"
                        f" where the engine assumes {sub['x-guardValue']}")
                status = sub.get("x-status", "read")
                if status in CLASSES:
                    out[status].append(p)
                elif status != "read":
                    raise ValueError(f"x-status {status!r} at {p}: not a class")
                if sub.get("x-duplicateOf"):
                    out["duplicate"].append(f"{p} -> {sub['x-duplicateOf']}")
                walk(v, sub, p + ".")
        elif isinstance(value, list) and "items" in node:
            for item in value:
                walk(item, node["items"], f"{path[:-1]}[].")

    walk(rec, schema, "")
    return {l: sorted(set(v)) for l, v in out.items()}
