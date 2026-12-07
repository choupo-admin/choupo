#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""permute_components.py -- write a copy of a case whose component list is permuted.

Invariant I1 of C566 (DESIGN-v2.md 4.3): permuting the component list leaves
every physical KPI and profile unchanged.  This tool makes the twin; the
comparison lives in bin/curate/_column_invariant_i1.py.

What is rewritten (and nothing else; the source case is never touched):
  * constant/thermoPhysPropDict : the `components ( ... );` list;
  * every 0/ file (and 0/**)    : each brace block whose keys are ALL component
                                  names (componentMolarFlows, composition, ...)
                                  has its entries re-ordered to the new order.
What is order-free and kept as is: pair records and pair keys (`nButanol-water`,
found BY NAME), constant/components, utilities, system/ dicts that name a
component (a name does not move when the list moves).
What is REFUSED by name (exit 2, nothing written): any index-valued key that
could point into the list (lightKey, heavyKey, componentIndex ... with a
number), a numeric list `( 0.1 0.2 )` in thermoPhysPropDict, a pair key that
names something that is not a component, a 0/ block mixing component names with
other keys, a component list the tool cannot find, or a permutation that is not
a permutation of the case's components.
"""
import argparse, os, re, shutil, sys

SKIP_DIRS = {"converged", "reports", "expected", "postProcessing"}
SKIP_FILES = {"log", "log.choupo"}


class Refuse(Exception):
    pass


def strip_comments(t):
    t = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), t, flags=re.S)
    return re.sub(r"//[^\n]*", lambda m: " " * len(m.group(0)), t)


COMP_LIST = re.compile(r"(\bcomponents\s*\()([^()]*)(\)\s*;)")


def read_components(thermo_text):
    m = COMP_LIST.search(strip_comments(thermo_text))
    if not m:
        raise Refuse("constant/thermoPhysPropDict: no `components ( ... );` list found")
    return m.group(2).split()


def new_order(comps, spec):
    if spec == "reverse":
        return list(reversed(comps))
    if spec == "rotate":
        return comps[1:] + comps[:1]
    order = [s for s in re.split(r"[,\s]+", spec) if s]
    if sorted(order) != sorted(comps):
        raise Refuse("permutation %r is not a permutation of the case's components %r" % (order, comps))
    return order


def rewrite_thermo(text, comps, order):
    clean = strip_comments(text)
    if len(COMP_LIST.findall(clean)) != 1:
        raise Refuse("thermoPhysPropDict: more than one `components ( ... );` list; cannot tell which is the system's")
    for m in re.finditer(r"\(([^()]*)\)", clean):
        toks = m.group(1).split()
        if toks and all(re.fullmatch(r"[-+0-9.eE]+", t) for t in toks):
            raise Refuse("thermoPhysPropDict: numeric list `( %s )` could be component-indexed (not mappable)" % " ".join(toks[:4]))
    for m in re.finditer(r"\b([A-Za-z0-9_]+)-([A-Za-z0-9_]+)\s*\{", clean):
        for n in m.groups():
            if n not in comps:
                raise Refuse("pair key %s-%s names %r, not a component" % (m.group(1), m.group(2), n))
    new = " ".join(order)
    # replace on the original text at the span found in the cleaned text (same offsets)
    m = COMP_LIST.search(clean)
    s, e = m.span(2)
    return text[:s] + " " + new + " " + text[e:]


INDEX_KEY = re.compile(r"\b(\w*[Kk]ey\w*|\w*[Cc]omponent\w*Index|compIndex|componentIndex)\s+(-?\d+)\s*;")


def check_index_keys(path, text):
    for m in INDEX_KEY.finditer(strip_comments(text)):
        raise Refuse("%s: index-valued key `%s %s` points into the component list (not mappable)" % (path, m.group(1), m.group(2)))


def find_blocks(text):
    """yield (start, end) of the INNER text of each brace block, innermost last."""
    stack = []
    for i, ch in enumerate(text):
        if ch == "{":
            stack.append(i)
        elif ch == "}":
            if not stack:
                raise Refuse("unbalanced braces")
            s = stack.pop()
            yield s + 1, i


def reorder_block(path, inner, comps, order):
    """inner: block body with only `name value...;` entries.  Return reordered or None."""
    entries = re.findall(r"[^;{}]+;", inner)
    if "{" in inner or "}" in inner or not entries:
        return None
    if re.sub(r"[^;{}]+;", "", inner).strip():
        return None
    keys = [e.split()[0] for e in entries]
    hit = [k for k in keys if k in comps]
    if not hit:
        return None
    if len(hit) != len(keys):
        raise Refuse("%s: block mixes component keys %s with other keys %s (not mappable)" % (
            path, hit, [k for k in keys if k not in comps]))
    by = dict(zip(keys, entries))
    if sorted(keys) != sorted(by) or len(set(keys)) != len(keys):
        raise Refuse("%s: duplicate component key in a block" % path)
    indent = re.match(r"\s*", inner.split("\n", 2)[1] if "\n" in inner else "").group(0) if "\n" in inner else " "
    parts = [by[c].strip() for c in order if c in by]
    return "\n" + "".join(indent + p + "\n" for p in parts) + re.search(r"[ \t]*$", inner).group(0)


def rewrite_zero(path, text, comps, order):
    clean = strip_comments(text)
    check_index_keys(path, text)
    edits = []
    for s, e in find_blocks(clean):
        new = reorder_block(path, clean[s:e], comps, order)
        if new is not None and new != clean[s:e]:
            edits.append((s, e, new))
    for s, e, new in sorted(edits, reverse=True):
        text = text[:s] + new + text[e:]
    return text, len(edits)


def permute(src, dst, spec):
    tp = os.path.join(src, "constant", "thermoPhysPropDict")
    if not os.path.isfile(tp):
        raise Refuse("%s: no constant/thermoPhysPropDict" % src)
    ttext = open(tp).read()
    comps = read_components(ttext)
    order = new_order(comps, spec)
    if os.path.exists(dst):
        raise Refuse("destination %s exists" % dst)
    # dry pass first so a refusal writes nothing
    plan = {}
    plan[tp] = rewrite_thermo(ttext, comps, order)
    nblocks = 0
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        rel = os.path.relpath(root, src)
        for f in files:
            p = os.path.join(root, f)
            if f in SKIP_FILES or f.endswith((".dat", ".ods", ".csv")):
                continue
            if rel.split(os.sep)[0] in ("0",):
                t, n = rewrite_zero(p, open(p).read(), comps, order)
                nblocks += n
                plan[p] = t
            elif rel.split(os.sep)[0] == "system" or f.endswith(".cho"):
                check_index_keys(p, open(p).read())
    shutil.copytree(src, dst, ignore=lambda d, n: [x for x in n if x in SKIP_DIRS or x in SKIP_FILES])
    for p, t in plan.items():
        open(os.path.join(dst, os.path.relpath(p, src)), "w").write(t)
    return comps, order, nblocks


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--order", default="reverse",
                    help="reverse | rotate | comma-separated new component order")
    a = ap.parse_args(argv)
    try:
        comps, order, n = permute(a.src, a.dst, a.order)
    except Refuse as e:
        print("permute_components: REFUSED: %s" % e, file=sys.stderr)
        return 2
    print("permute_components: %s -> %s ; components %s -> %s ; %d composition block(s) reordered" % (
        a.src, a.dst, comps, order, n))
    return 0


if __name__ == "__main__":
    sys.exit(main())
