# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""ONE home for the DELTA SCOPE: a corpus-walking gate judges only named cases.

    from delta_scope import active, pick, claim          # inside a gate
    delta_scope.decide(root, gate, hits, passed, text)   # inside bin/integrate

THE DEFECT (2026-12-19).  `bin/integrate --amend` of a one-line change of one
case's `expected` took 67 min: five gates that walk the whole corpus ran every
case again -- check_unread_keys 1077 s, check_utility_allocation_pinned about
1100 s, check_golden_bands 350 s, check_property_sources_pinned 274 s,
check_campaign_ledger_pinned about 160 s -- although the base run had judged
all the others and nothing but that one case could have changed.

THE MECHANISM.  `CHOUPO_DELTA_CASES` names case directories (relative to the
tree root, `/`-separated, joined with `:`).  A gate that WALKS cases and
declares support reads it here, judges only the named ones, and says so in
its own claim line (`claim()`): "SCOPED TO THE DELTA: judged N named case(s)
...; the rest is carried from the base verdict".  Unset or empty = the whole
corpus, the claim byte for byte as before.  Nothing but bin/integrate sets it.

WHO MAY SET IT -- `decide()`, the ONE place the rule is written.  A gate is
scoped only when ALL of these hold; otherwise it runs whole:
  1. it is run by `--amend` (never by a full integrate, a preflight or a sweep);
  2. it DECLARES support: a line `DELTA_SCOPE = "cases"` in its source.
     A gate that does not declare it runs whole -- never assumed;
  3. it PASSED in the base run (a gate that failed there is re-run whole: its
     red may sit in any case, and the carried verdict would be a red);
  4. EVERY delta file that reaches it lies inside a case directory (an
     ancestor holding `system/controlDict`, under tutorials/ or data/).  A
     delta touching the gate, a helper it imports, data/standards, bin/runTests
     or any shared file reaches it from outside a case: whole.

WHAT A GATE MAY SCOPE.  The per-case arms: a case's output against its own
golden, its own pins.  An arm whose claim is about the corpus AS A WHOLE
(a two-sided count, a register, "the corpus holds no more than the explained
set") keeps that arm whole or the gate stays unsupported; the reason is
written in the gate (grep `DELTA_SCOPE`).  Arms that test the gate itself on
fixed witness cases do not depend on the delta; they are carried unless the
delta names a witness (the gate then runs them).

THE CLAIM IS NEVER THE WHOLE ONE.  A scoped claim is not recorded in
generated/gateManifest.json (bin/integrate does not feed it to the manifest),
and its verdict row says "scoped".  The marker `SCOPED TO THE DELTA: judged N
named case(s)` is what bin/integrate reads back (`scoped_in()`).
"""
import os
import re

ENV = "CHOUPO_DELTA_CASES"
SEP = ":"
#  The declaration a gate carries in its source, read as TEXT by decide().
DECLARES = re.compile(r'^DELTA_SCOPE\s*=\s*"cases"', re.M)
#  What a scoped claim says, read back by bin/integrate.
MARK = re.compile(r"SCOPED TO THE DELTA: judged (\d+) named case\(s\)")


def named():
    """frozenset of the named case directories, or None (= the whole corpus)."""
    raw = os.environ.get(ENV, "")
    names = frozenset(x.strip().strip("/") for x in raw.split(SEP) if x.strip())
    return names or None


def active():
    return named() is not None


def judges(rel):
    """True when the case at `rel` (posix, relative to the tree root) is to be
    judged: always when no scope is set."""
    n = named()
    return n is None or rel.rstrip("/") in n


def pick(items, root, key=None):
    """-> (judged, carried): `items` (case Paths, or whatever `key` maps to a
    Path) split by the scope.  Unscoped: (all items, 0)."""
    items = list(items)
    if not active():
        return items, 0
    from pathlib import Path
    kf = key or (lambda x: x)
    keep = [x for x in items
            if judges(Path(kf(x)).resolve().relative_to(Path(root).resolve())
                      .as_posix())]
    return keep, len(items) - len(keep)


def claim(judged, total, detail=""):
    """The sentence a scoped gate puts in its claim line instead of its corpus
    claim.  `judged` = the cases it judged (names), `total` = candidates."""
    n = len(judged)
    shown = ", ".join(sorted(judged)[:6]) + (" ..." if n > 6 else "")
    return ("SCOPED TO THE DELTA: judged %d named case(s)%s of %d candidate(s); "
            "the other %d are carried from the base verdict, where this gate "
            "PASSED, and are NOT re-judged here -- this line is NOT the "
            "gate's claim about the corpus.%s"
            % (n, " (" + shown + ")" if n else "", total, total - n,
               ("  " + detail) if detail else ""))


def scoped_in(text):
    """The number of named cases a gate's output says it judged, else None."""
    m = MARK.search(text or "")
    return int(m.group(1)) if m else None


# --------------------------------------------------------------------------
#  bin/integrate's side: who may be scoped, and to which cases
# --------------------------------------------------------------------------

def case_dir(root, path):
    """The case directory holding `path` (posix, relative to `root`), or None:
    the nearest ancestor under tutorials/ or data/ with a system/controlDict."""
    from pathlib import Path
    parts = path.split("/")
    for i in range(len(parts) - 1, 0, -1):
        d = "/".join(parts[:i])
        if d.startswith(("tutorials/", "data/")) and \
                (Path(root) / d / "system" / "controlDict").is_file():
            return d
    return None


def hit_path(hit):
    """A reach hit (`path`, `path (under root)`, `bin/runTests (its own
    block)`) -> its path."""
    return hit.split(" (", 1)[0].strip()


def declares(root, gate):
    from pathlib import Path
    f = Path(root) / "bin" / "curate" / f"{gate}.py"
    try:
        return bool(DECLARES.search(f.read_text(errors="replace")))
    except OSError:
        return False


def decide(root, gate, hits, passed, whole):
    """-> (cases or None, why).  `hits` = the delta files that reach `gate`
    (plan["gates"][gate]); `passed` = the checks the base run PASSED; `whole`
    = the gates forced whole (the base's failed ones).  `cases` is the sorted
    list of case directories to name, or None with the reason it runs whole."""
    if gate in whole:
        return None, "it failed in the base run"
    if gate not in passed:
        return None, "the base run has no PASS row for it"
    if not declares(root, gate):
        return None, "it does not declare DELTA_SCOPE"
    if not hits:
        return None, "no delta file is named as reaching it"
    cases = set()
    for h in hits:
        p = hit_path(h)
        c = case_dir(root, p)
        if c is None:
            return None, f"{p} reaches it from outside a case directory"
        cases.add(c)
    return sorted(cases), "every delta file that reaches it lies inside a case"
