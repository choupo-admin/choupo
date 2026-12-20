#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""lesson_glossary -- the shared reader of the EduTools lesson glossaries.

Moved out of bin/curate/c722_notation_census.py (C722 slice G, 2026-12-19) so
that the census (a dated measurement) and the gate check_lesson_notation.py
read the lessons with ONE parser:

  * read_entries(path)   every `{ sym, means, unit }` entry of a lesson module,
                         with its line, and the number of `sym:` occurrences
                         that could not be parsed (the gate FAILS on those, the
                         census only counts them);
  * derive_pairing()     tool id -> lesson modules, derived from
                         MethodsWorkspace.tsx the way gui/scripts/
                         eduToolLessonsPlugin.ts derives it;
  * tool_domains()       tool id -> the tree path of its HOME node
                         (generated/eduToolsTree.json), `unit-operations/
                         separations/adsorption`, without the root `edutools`;
  * lesson_files()       the lesson modules read (`*Lesson.ts` and the
                         `*Tool.tsx` that carry LessonStep steps);
  * norm_unit, canon_sym the normalisation the census compared with.

Text only: no engine, no node.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import check_lesson_symbols as cls                       # noqa: E402

ROOT = HERE.parent.parent
METHODS = ROOT / "gui" / "src" / "ui" / "methods"
WORKSPACE = ROOT / "gui" / "src" / "ui" / "MethodsWorkspace.tsx"
TREE = ROOT / "generated" / "eduToolsTree.json"


def lesson_files():
    return sorted(METHODS.glob("*Lesson.ts")) + sorted(
        f for f in METHODS.glob("*Tool.tsx") if "LessonStep" in f.read_text(encoding="utf-8"))


def tool_domains():
    """tool id -> tree path (without the root) of the node that is its home."""
    t = json.loads(TREE.read_text(encoding="utf-8"))
    node_path = {n["id"]: "/".join(n["path"][1:]) for n in t["nodes"]}
    return {x["id"]: node_path[x["home"]] for x in t["tools"] if x["home"] in node_path}


def module_domains():
    """lesson module stem -> sorted list of the domains of the tools that use it."""
    dom = tool_domains()
    out = defaultdict(set)
    for tid, mods in derive_pairing().items():
        for m in mods:
            if tid in dom:
                out[m].add(dom[tid])
    return {m: sorted(v) for m, v in out.items()}


def js_value(src, i):
    """Read a JS string expression at i: chain of "..." and String.raw`...`
    joined by '+'.  Returns (text, next index) or (None, i)."""
    n = len(src)
    parts = []
    j = i
    while True:
        while j < n and src[j] in " \t\r\n":
            j += 1
        if j < n and src[j] == '"':
            k = j + 1
            while k < n and src[k] != '"':
                k += 2 if src[k] == "\\" else 1
            parts.append(cls.js_string(src[j:k + 1]))
            j = k + 1
        elif src.startswith("String.raw`", j):
            k = src.index("`", j + 11)
            parts.append(src[j + 11:k])
            j = k + 1
        elif j < n and src[j] == "`":
            k = src.index("`", j + 1)
            parts.append(src[j + 1:k])
            j = k + 1
        else:
            break
        m = re.match(r"\s*\+", src[j:])
        if not m:
            break
        j += m.end()
    return ("".join(parts) if parts else None), j


def read_entries(path):
    """Every glossary entry of a module: dicts sym/means/unit/line.  Also
    returns the number of `sym:` occurrences that were not parsed."""
    src = path.read_text(encoding="utf-8")
    out, skipped = [], 0
    for m in re.finditer(r"\bsym:\s*", src):
        j = m.end()
        sym, j = js_value(src, j)
        if sym is None:
            if re.match(r"string\b", src[m.end():m.end() + 8]):
                continue                       # a type declaration
            skipped += 1
            continue
        rec = {"sym": sym, "means": "", "unit": "", "line": src.count("\n", 0, m.start()) + 1,
               "module": path.name}
        # following fields in the same object literal
        while True:
            mm = re.match(r"\s*,?\s*(\w+)\s*:\s*", src[j:])
            if not mm or mm.group(1) not in ("means", "unit", "step"):
                break
            key = mm.group(1)
            val, k = js_value(src, j + mm.end())
            if val is None:
                m2 = re.match(r"[^,}\n]*", src[j + mm.end():])
                k = j + mm.end() + m2.end()
                val = ""
            if key in ("means", "unit"):
                rec[key] = val
            j = k
        out.append(rec)
    return out, skipped


def derive_pairing():
    ws = WORKSPACE.read_text(encoding="utf-8")
    lazy = {m.group(1): m.group(2) for m in re.finditer(
        r'const\s+(\w+)\s*=\s*lazy\(\(\)\s*=>\s*import\("\./methods/(\w+)\.js"\)', ws)}

    def imports(src):
        out = []
        for m in re.finditer(r'import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"\./(?:methods/)?(\w+Lesson)\.js"', src):
            names = [x.replace("type ", "").strip().split(" as ")[-1].strip() for x in m.group(1).split(",")]
            out.append((m.group(2), [x for x in names if x]))
        return out

    ws_less = imports(ws)
    tools = {}
    for m in re.finditer(r'tool === "([\w-]+)"\s*\?\s*\(?\s*<(\w+)', ws):
        tid, comp = m.group(1), m.group(2)
        if comp in lazy:
            f = METHODS / (lazy[comp] + ".tsx")
            if not f.exists():
                continue
            tools[tid] = sorted({mod for mod, _ in imports(f.read_text(encoding="utf-8"))}
                                | ({lazy[comp]} if "LessonStep" in f.read_text(encoding="utf-8") else set()))
        else:
            s = ws.find("\nfunction %s(" % comp)
            if s < 0:
                continue
            nx = re.search(r"\n(?:export\s+)?function \w+", ws[s + 1:])
            body = ws[s:s + 1 + nx.start()] if nx else ws[s:]
            tools[tid] = sorted({mod for mod, names in ws_less
                                 if any(re.search(r"\b%s\b" % re.escape(x), body) for x in names)})
    return tools


SUPS = str.maketrans({"²": "2", "³": "3", "⁻": "-", "¹": "1", "·": " ", "−": "-", "–": "-", "×": " "})


def norm_unit(u):
    u = u.strip().translate(SUPS)
    u = u.replace("\\,", " ").replace("\\mathrm", "").replace("{", "").replace("}", "")
    u = u.replace("^", "").replace("°C", "degC").replace("°", "deg")
    if "," in u or "depend" in u or len(u) > 30 or re.search(r"\b(of|units|in|the|on|per)\b", u):
        return "-"
    if u in ("", "-", "dimensionless", "1", "--", "none", "—", "[-]", "(-)", "–"):
        return "-"
    if re.match(r"^(mol|kmol|mmol|kg|g)\s*(/|per)\s*(mol|kmol|kg|g)$", u) and u.split()[0] == u:
        pass
    # tokens
    toks = re.findall(r"[A-Za-z%µμ]+(?:-?\d)?|/|\(|\)|\*| ", u)
    num, den, stack = [], [], [False]
    inv_after = [False]
    depth_inv = [False]
    sign_stack = [1]
    cur_den = [False]
    for t in toks:
        if t == "(":
            sign_stack.append(sign_stack[-1] * (-1 if cur_den[-1] else 1))
            cur_den.append(False)
        elif t == ")":
            if len(sign_stack) > 1:
                sign_stack.pop()
                cur_den.pop()
        elif t == "/":
            cur_den[-1] = True
        elif t in (" ", "*"):
            continue
        else:
            m = re.match(r"([A-Za-z%µμ]+?)(-?\d)?$", t)
            base, ex = (m.group(1), m.group(2)) if m else (t, None)
            sg = sign_stack[-1] * (-1 if cur_den[-1] else 1)
            if ex:
                e = int(ex)
                if e < 0:
                    sg, e = -sg, -e
                base = base + (str(e) if e != 1 else "")
            (num if sg > 0 else den).append(base)
    return "*".join(sorted(num)) + ("/" + "*".join(sorted(den)) if den else "")


def canon_sym(sym):
    try:
        a = cls.atoms(sym, "census")
    except cls.Refusal:
        a = []
    if a:
        return " ".join(a)
    return re.sub(r"\s+", "", sym)
