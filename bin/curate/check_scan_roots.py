#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_scan_roots -- the gates bin/integrate --plan cannot see may only shrink.

    bin/curate/check_scan_roots.py

WHY (DEV.md 4c C394, review SE-09, 2026-11-14).  `bin/integrate --plan` lists
a gate when one of its SCAN ROOTS holds a touched file; the roots are read
from each gate's syntax tree by bin/curate/gate_scan_roots.py (with the
module-level SCAN_ROOTS a gate may declare, and the bin/curate scripts it
imports or runs).  A walk whose base that reader cannot evaluate -- a
function parameter, a value read at run time -- leaves the gate invisible to
the plan for that walk, which is how the C398 (a)+(b) sweep failed three
gates an hour in.

WHAT IT CHECKS.  It recomputes the set of gates with such a walk in their own
source and no SCAN_ROOTS declaration (gate_scan_roots.unresolved_gates) and
compares it, BY NAME, with debt_registry.SCAN_ROOTS_UNRESOLVED:
  * a gate in the set and not pinned FAILS -- a new walk the plan cannot see:
    declare its SCAN_ROOTS;
  * a pinned gate no longer in the set FAILS -- it was fixed: remove its pin,
    so the debt only shrinks.

ALSO: a declared literal SCAN_ROOTS must cover every top-level tree path the
gate's source names in a string literal (incomplete_declarations).

NOT CHECKED: whether a resolved root is
the whole of what a gate reads (a read through a fixed path is matched by
name elsewhere in the plan); a walk inside an imported helper (it is pinned,
if at all, through the gate that owns it).
"""
import ast
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import gate_scan_roots                                   # noqa: E402
from debt_registry import SCAN_ROOTS_UNRESOLVED, SCAN_ROOTS_UNRESOLVED_DEBT  # noqa: E402


def reach_defects():
    """bin/integrate's reach() judged on the real tree (2026-11-28: a one-line
    BACKLOG.tsv edit and a gate-source edit ran check_gate_selftest, about
    3000 s, in three integrations).  Caught: (1) a NIGHTLY gate in the plan
    for a diff that does not touch its own source; (2) a whole-tree reach
    from BACKLOG.tsv into a gate that never reads it; (3) the exception
    broken: a diff to a nightly gate's own source must keep it."""
    import importlib.machinery
    import importlib.util
    root = HERE.parent.parent
    ld = importlib.machinery.SourceFileLoader("integ_reach", str(root / "bin/integrate"))
    spec = importlib.util.spec_from_loader("integ_reach", ld)
    mod = importlib.util.module_from_spec(spec)
    ld.exec_module(mod)
    nightly = {Path(ln.split("|")[2].split()[0]).stem
               for ln in (HERE / "suite_lanes.txt").read_text().splitlines()
               if ln.split("|")[0].strip() == "NIGHTLY"}
    out = []
    plan = mod.reach(root, "HEAD", ["BACKLOG.tsv",
                                    "bin/curate/check_golden_comparator.py"])
    for g in sorted(nightly & set(plan["gates"])):
        out.append(f"nightly gate {g} is in the plan for a diff that does "
                   "not touch its source")
    by = gate_scan_roots.reached(["BACKLOG.tsv"], root)
    for g in ("check_gibbs_duhem", "check_problem_divergence",
              "check_registry_scan", "check_duplicate_keys",
              "check_source_licence", "check_evidence_records"):
        if g in by:
            out.append(f"BACKLOG.tsv reaches {g} (under {by[g][0][1]}), "
                       "which does not read it")
    plan = mod.reach(root, "HEAD", [f"bin/curate/{g}.py" for g in sorted(nightly)])
    for g in sorted(nightly):
        if g not in plan["gates"] and g not in plan["scoped_gates"]:
            out.append(f"{g}.py edited but the nightly gate left the plan")
    return out


#  incomplete_declarations() walks a gates directory it is handed (a self-test
#  passes a scratch one); the real one is bin/curate.
#  COMPLETE (audit of reach F2, 2026-12-09): reach_defects() runs bin/integrate's
#  reach(), which reads bin/integrate, bin/runTests (its --scope gate loop) and
#  generated/ (codeMap, caseManifest); generated_artefacts' `git ls-files`
#  (imported through gate_scan_roots) is a registry comparison it never runs.
SCAN_ROOTS = ("bin/curate", "bin/integrate", "bin/runTests", "generated")
SCAN_ROOTS_COMPLETE = True
TOP_TREES = ("src", "gui", "tutorials", "data", "docs", "bin", "thirdParty")
#  A literal that IS a tree root ("src", "src/", "gui/tests", "tutorials/"):
#  a read of one named file is matched by name elsewhere in the plan.
_PATH_LIT = re.compile(r"^(?:" + "|".join(TOP_TREES)
                       + r"|gui/(?:src|tests|public))/?$")


#  Literals that name a tree and are NOT a read of it, by (gate, literal).
EXEMPT = {
    ("check_doctrine", "gui/src/"): "a prefix test on a path git already listed",
    ("check_doctrine", "thirdParty/"): "COMPETITOR_SKIP_PREFIX: a skip list",
    ("check_models_catalogue", "tutorials"): "a JSON key of a catalogue item",
    ("check_lesson_typed_numbers", "src"): "symlinked into a private root, not read",
    ("check_lesson_typed_numbers", "data"): "symlinked into a private root, not read",
    ("check_lesson_typed_numbers", "bin"): "symlinked into a private root, not read",
    ("check_lesson_typed_numbers", "docs"): "symlinked into a private root, not read",
}


_BINARY = re.compile(r"choupo(?:Solve|Props|Batch|Ctrl|SemiContinuous)\b")


def _declared(tree):
    for n in tree.body:
        if isinstance(n, ast.Assign) and any(
                isinstance(t, ast.Name) and t.id == "SCAN_ROOTS" for t in n.targets):
            try:
                return n, [str(x) for x in ast.literal_eval(n.value)]
            except (ValueError, SyntaxError):
                return n, None
    return None, None


def incomplete_declarations(gates_dir=None, text_of=None, binaries=False):
    """THE MACHINE (review 2026-11-28: check_registry_scan lacked `src` and
    check_source_licence lacked `src` and `gui/tests`, so a src diff never
    planned them).  For every gate declaring a literal SCAN_ROOTS, every
    string literal in its source that is a path under a top-level tree
    (src/, gui/tests, tutorials, data/ ...) must be covered by a declared
    root (equal, or inside it).  Returns [(gate, missing_path)].
    text_of(path) lets a self-test feed a gate's pre-fix source."""
    gates_dir = Path(gates_dir or HERE)
    out = []
    for gp in sorted(gates_dir.glob("check_*.py")):
        if gp.stem == "check_scan_roots":
            continue            # its tree-name literals are the rule, not reads
        src = text_of(gp) if text_of else gp.read_text(errors="ignore")
        try:
            tree = ast.parse(src)
        except SyntaxError:
            continue
        node, decl = _declared(tree)
        if decl is None:
            continue
        roots = [d.split("*")[0].rstrip("/") for d in decl]
        skip = {id(c) for c in ast.walk(node)}
        doc = {id(b.value) for b in ast.walk(tree)
               if isinstance(b, ast.Expr) and isinstance(b.value, ast.Constant)}
        #  A literal inside `ROOT / "src" / "x.cpp"` is a part of a longer
        #  path (a named file, matched by name elsewhere), not a tree root.
        parent = {id(ch): par for par in ast.walk(tree)
                  for ch in ast.iter_child_nodes(par)}

        def _extended(c):
            q = parent.get(id(c))
            while isinstance(q, ast.BinOp) and isinstance(q.op, ast.Div):
                up = parent.get(id(q))
                if isinstance(up, ast.BinOp) and isinstance(up.op, ast.Div) \
                        and up.left is q:
                    return True
                q = up if isinstance(up, ast.BinOp) else None
            return False
        miss = set()
        for c in ast.walk(tree):
            if (isinstance(c, ast.Constant) and isinstance(c.value, str)
                    and id(c) not in skip and id(c) not in doc and not _extended(c)
                    and _PATH_LIT.match(c.value)):
                lit = c.value.split("*")[0].rstrip("/")
                #  related either way: a bare "data" beside a declared
                #  "data/standards" is a path-join part, not a missed tree.
                if not any(lit == r or lit.startswith(r + "/")
                           or r.startswith(lit + "/") for r in roots):
                    miss.add(c.value)
        #  A gate that runs a built binary reads src/ through it (F1:
        #  check_registry_scan fires choupoSolve/choupoProps and names no
        #  `src` literal).  binaries=True judges that rule; main() holds the
        #  gates declared before the rule against a pinned list.
        if binaries and _BINARY.search(src) and not any(r == "src" for r in roots):
            miss.add("src")
        out += [(gp.stem, m) for m in sorted(miss) if (gp.stem, m) not in EXEMPT]
    return out


#  Gates that run a built binary and declare SCAN_ROOTS without `src`
#  (2026-11-28, measured).  Whether a src diff should plan each is a policy
#  call (it would add ~19 gates to every src plan); until it is made the
#  list may only shrink: a NEW such gate fails, a healed one must be removed.
BINARY_WITHOUT_SRC_PINNED = frozenset({
    "check_adiabatic_restart",
    "check_batch_dense_output",
    "check_cost_provenance",
    "check_datum_flip_refused",
    "check_design_sheet",
    "check_electrolyte_sidecars",
    "check_flash_ill_conditioned",
    "check_gas_only",
    "check_gibbs_interior_point",
    "check_inactive_properties",
    "check_olefin_vle",
    "check_optimiser_converged",
    "check_plant_layout",
    "check_polarisation_coupling",
    "check_proofs",
    "check_regressed_pairs",
    "check_seal_schema",
})


def selfproof():
    """The machine must catch the two defects it was built for: the
    pre-fix declarations of check_registry_scan (no `src`) and
    check_source_licence (no `src`, no `gui/tests`), substituted into the
    gates' current sources, must be reported."""
    old = {
        "check_registry_scan": ('("data/standards", "data/curation/pairs", '
                                '"tutorials")', {"src"}),
        "check_source_licence": ('("bin", "tutorials", "docs", "data", '
                                 '"gui/public", "gui/src", "thirdParty", '
                                 '"NOTICE")', {"src", "gui/tests"}),
    }

    def text_of(gp):
        t = gp.read_text(errors="ignore")
        if gp.stem in old:
            t = re.sub(r"(?ms)^SCAN_ROOTS = \(.*?\)", "SCAN_ROOTS = " + old[gp.stem][0], t, count=1)
        return t
    got = incomplete_declarations(text_of=text_of, binaries=True)
    out = []
    for g, (_, need) in old.items():
        have = {m for gg, m in got if gg == g}
        if not need <= have:
            out.append(f"self-proof: the pre-fix declaration of {g} was not "
                       f"caught (expected {sorted(need)}, got {sorted(have)})")
    return out


def main() -> int:
    now = gate_scan_roots.unresolved_gates()
    total = len(list(HERE.glob("check_*.py")))
    if total < 100:
        print(f"check_scan_roots: FAILED\n  only {total} gates found -- the "
              "scan saw nothing to judge")
        return 1
    new = sorted(set(now) - set(SCAN_ROOTS_UNRESOLVED))
    healed = sorted(set(SCAN_ROOTS_UNRESOLVED) - set(now))
    if new or healed:
        print("check_scan_roots: FAILED")
        for g in new:
            print(f"  {g}: a walk bin/integrate --plan cannot see ({now[g]}).  "
                  + SCAN_ROOTS_UNRESOLVED_DEBT["remedy"])
        for g in healed:
            print(f"  {g}: pinned in debt_registry.SCAN_ROOTS_UNRESOLVED and no "
                  "longer unresolved -- remove its pin (the debt only shrinks)")
        return 1
    bad = [f"{g}: reads {m!r} (a string literal in its source) but SCAN_ROOTS "
           "does not cover it -- bin/integrate --plan would miss this gate; "
           "add the root" for g, m in incomplete_declarations()]
    nowb = {g for g, m in incomplete_declarations(binaries=True) if m == "src"}
    bad += [f"{g}: runs a built binary but SCAN_ROOTS lacks `src` and it is "
            "not pinned in BINARY_WITHOUT_SRC_PINNED -- add src" for g in sorted(nowb - BINARY_WITHOUT_SRC_PINNED)]
    bad += [f"{g}: pinned in BINARY_WITHOUT_SRC_PINNED and no longer lacks src -- remove the pin"
            for g in sorted(BINARY_WITHOUT_SRC_PINNED - nowb)]
    bad += selfproof()
    bad += reach_defects()
    if bad:
        print("check_scan_roots: FAILED")
        for b in bad:
            print("  " + b)
        return 1
    print("check_scan_roots: OK -- every gate that carries a walk the "
          "plan cannot see is pinned by name in "
          "debt_registry.SCAN_ROOTS_UNRESOLVED, and none was added.  NOT "
          "checked: whether a declared SCAN_ROOTS is complete, or walks inside "
          "an imported helper.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
