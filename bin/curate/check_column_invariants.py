#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the distillation column's published answer obeys four invariants (C566 S2a).

    bin/curate/check_column_invariants.py

THE REAL DEFECTS THIS WOULD HAVE CAUGHT.
  I3  a reaction row DUPLICATED in two places of the column code (the stage
      extent in one, the rate/energy bookkeeping in another) and drifting: the
      column with a reaction block at zero catalyst would then differ from the
      column with no reaction block at all.
  I4  a Murphree-efficiency branch whose limit E -> 1 does not reach the
      non-Murphree code (a second home for the vapour row): the answer would
      JUMP between E = 1 - 1e-6 and E = 1.
  I5  a column with no unstable stage whose published numbers move because the
      key `liquidPhases two;` is present (the second-liquid machinery leaking
      into a one-liquid column).
  I6  C562: a decanter companion property set that is a COPY of the column's
      own set changed the answer (the companion priced something the column
      surface should have priced).

HOW (rule 4e(5): the gate READS what the engine publishes).  It builds the
smallest scratch variants of shipped cases in a temporary directory (nothing is
written in the tree) and compares KPIs and profile columns of the published
result JSON:
  I1  a permutation (reverse order) of the component list of column02, column06, column26,
      column29b: every KPI and profile unchanged, 1e-7 relative (closure residuals absolute 1e-9);
      the arm is _column_invariant_i1.py.
  I3  column20 with `catalystMass 0 kg` against column20 with the `reaction`
      block removed.                                         tolerance 1e-9 relative.  KNOWN-OPEN today (finding D-I3): the reaction-free column20
      refuses (fdJacobianColoredBT); the gate stays green only while it refuses with exactly
      that line, and turns red when it converges so the comparison gets made.
  I4  column27 with E = 1 - 1e-6 against E = 1               tolerance 1e-5 relative;
      E = 1 - 1e-3 against E = 1 and against E = 0.70: every key KPI moves
      by a bounded amount, first order in 1 - E near E = 1.
  I5  column02, column03, column07 with `liquidPhases two;` against without.
                                                             BIT FOR BIT (the profile text)
  I6  column26 with a companion variant `thermo tieLines;` that copies the
      column's own set (UNIQUAC, same pair) against column26.   tolerance 1e-6 relative
      (the shipped golden is 1e-4; a copy has no reason to move at all).
A FAIL is a finding about today's code and is reported with its number; the gate
does not fix it.  (I5 was arm (d) of check_column_two_liquid; it lives here only.)

Set CHOUPO_SOLVE to run another binary than this tree's.
"""

import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402
import _column_invariant_i1 as i1  # noqa: E402

SCAN_ROOTS = ("src", "tutorials/steady/distillation")   # runs the built binary: every source can move its answer
D = "tutorials/steady/distillation/"
C20, C26, C27 = D + "column20_mtbe_kinetic_mesh", D + "column26_butanol_water_decanter", D + "column27_murphree_fullMESH"
I1_CASES = [D + "column02_simultaneous", D + "column06_fullMESH", D + "column26_butanol_water_decanter",
            D + "column29b_two_liquid_stages"]
I3_REFUSAL = "no feasible perturbation for column 2 inside its declared bounds"
STABLE = [D + "column02_simultaneous", D + "column03_azeotrope_mesh", D + "column07_naphtaliSandholm"]
NUM = r"[-+]?\d+\.?\d*(?:[eE][-+]?\d+)?"
WORK = re.compile(r"iter|eval|work|count", re.I)


def scalars(out):
    """{unit.kpi: float} of the kpis block (work counters left out)."""
    d = {}
    m = re.search(r'"kpis": \{(.*?)\n  \}', out, re.S)
    if not m:
        return d
    for u in re.finditer(r'"(\w+)": \{([^{}]*)\}', m.group(1)):
        for k in re.finditer(r'"(\w+)": (%s)\b' % NUM, u.group(2)):
            if not WORK.search(k.group(1)):
                d[u.group(1) + "." + k.group(1)] = float(k.group(2))
    return d


def arrays(out):
    d = {}
    for m in re.finditer(r'"(\w+)": \[([^\]\[]*)\]', out):
        try:
            d[m.group(1) + "@%d" % m.start()] = [float(v) for v in m.group(2).split(",")]
        except ValueError:
            pass
    # name by order of appearance so two runs align
    named, seen = {}, {}
    for key, v in d.items():
        n = key.split("@")[0]
        seen[n] = seen.get(n, 0) + 1
        named["%s#%d" % (n, seen[n])] = v
    return named


def compare(a, b):
    """(worst relative difference, where, keys only in one): scalars relative to max(|a|,|b|),
    arrays relative to the array's own scale."""
    sa, sb, aa, ab = scalars(a), scalars(b), arrays(a), arrays(b)
    worst, where = 0.0, ""
    for k in sa.keys() & sb.keys():
        s = max(abs(sa[k]), abs(sb[k]))
        e = abs(sa[k] - sb[k]) / s if s > 1e-12 else 0.0
        if e > worst:
            worst, where = e, k
    for k in aa.keys() & ab.keys():
        x, y = aa[k], ab[k]
        if len(x) != len(y):
            return 1.0, k + " (length)", []
        s = max([abs(v) for v in x + y] + [1e-300])
        e = max([abs(p - q) for p, q in zip(x, y)] + [0.0]) / s
        if e > worst:
            worst, where = e, k
    only = sorted((sa.keys() ^ sb.keys()) | (aa.keys() ^ ab.keys()))
    return worst, where, only


def set_key(case, regex, repl):
    p = case / "system" / "flowsheetDict"
    t, n = re.subn(regex, repl, p.read_text(), count=1, flags=re.S)
    if n != 1:
        raise gatekit.EditNotApplied(f"{regex} found nothing in {p}")
    p.write_text(t)


def go(solve, case, edit=None):
    with gatekit.probe_copy(case) as c:
        if edit:
            edit(c)
        rc, out = gatekit.run(solve, c)
    return rc, out


def main():
    failures, notes = [], []
    try:
        solve = Path(os.environ["CHOUPO_SOLVE"]) if "CHOUPO_SOLVE" in os.environ else gatekit.binary("choupoSolve")
    except gatekit.GateRefusal as e:
        return gatekit.verdict("check_column_invariants", [str(e)], "")

    def fail(msg):
        failures.append(msg)

    try:
        # ---- I1: a permutation of the component list (arm of _column_invariant_i1.py) ------------------
        import tempfile
        with tempfile.TemporaryDirectory(prefix="column_i1_") as wd:
            for case in I1_CASES:
                try:
                    ok, lines = i1.run_i1(str(gatekit.base_case(case)), str(solve), wd, "reverse")
                except Exception as e:  # noqa: BLE001
                    fail(f"I1 {Path(case).name}: {e}")
                    continue
                notes.append(lines[0])
                if not ok:
                    fail("I1 FINDING " + "\n".join(lines))
        # ---- I3: zero catalyst = no reaction block ------------------------------------------------------
        rc0, o0 = go(solve, C20, lambda c: set_key(c, r"(\n\s+)catalystMass\s+[^;]+;", r"\1catalystMass 0 kg;"))
        rc1, o1 = go(solve, C20, lambda c: set_key(c, r"\n        reaction\n        \{.*?\n        \}\n", "\n"))
        if rc0 != 0:
            fail(f"I3 column20: exit {rc0} with catalystMass 0 kg (it converged when the gate was written)")
        elif rc1 != 0:
            if I3_REFUSAL in o1 and "fdJacobianColoredBT" in o1:
                notes.append("I3 KNOWN-OPEN (C566 finding D-I3): column20 without its reaction block refuses "
                             "(fdJacobianColoredBT: " + I3_REFUSAL + "); zero catalyst converges with extent 0")
            else:
                why = next((ln.strip() for ln in o1.splitlines() if ln.startswith("ERROR")), "exit %d" % rc1)
                fail("I3 KNOWN-OPEN finding D-I3 CHANGED: the reaction-free run now fails differently: " + why)
        else:
            w, k, only = compare(o0, o1)
            notes.append(f"I3 {w:.1e} ({k})")
            fail(f"I3 column20: the reaction-free run now CONVERGES (the known-open finding D-I3 is fixed): make the comparison; "
                 f"zero catalyst vs no reaction block differs by {w:.3e} relative at {k} (tolerance 1e-9); ratchet the gate")
        # ---- I4: the limit E -> 1 -------------------------------------------------------------------------
        def murph(e):
            return lambda c: set_key(c, r"(\n\s+)murphreeEfficiency\s+[^;]+;", r"\1murphreeEfficiency %s;" % e)
        runs = {}
        for tag, e in (("1", "1.0"), ("1m6", "0.999999"), ("1m3", "0.999"), ("07", "0.70")):
            rc, runs[tag] = go(solve, C27, murph(e))
            if rc != 0:
                fail(f"I4 column27: exit {rc} at E = {e}")
        if len(runs) == 4 and all(runs.values()) and not any("I4" in f for f in failures):
            w, k, _ = compare(runs["1m6"], runs["1"])
            notes.append(f"I4 E=1-1e-6 {w:.1e} ({k})")
            if not w <= 1e-5:
                fail(f"I4 FINDING column27: E = 1 - 1e-6 differs from E = 1 by {w:.3e} relative at {k}")
            #  THE APPROACH IS LINEAR.  The former rule asked every KPI to be monotone
            #  between E = 1, 1 - 1e-3 and 0.70; nothing in the MESH says so, and with the
            #  C536 heat capacities the boilup has a shallow minimum near E = 0.9 (nine
            #  values of E, a smooth curve; 2026-12-22).  What the limit does say: close to
            #  E = 1 the change is first order, so 1e-3 moves a KPI 1000 times as far as
            #  1e-6 does.  A branch that jumps or bends at E = 1 fails that.
            s1, s6, s3 = scalars(runs["1"]), scalars(runs["1m6"]), scalars(runs["1m3"])
            nonlin, judged = [], 0
            for k in s1.keys() & s6.keys() & s3.keys():
                d6, d3 = s6[k] - s1[k], s3[k] - s1[k]
                sc = max(abs(s1[k]), 1e-12)
                if abs(d3) / sc < 1e-7:
                    continue            # 1e-6 of E would move it below the printed digits
                judged += 1
                if abs(d3 - 1000.0 * d6) > 0.1 * abs(d3) + 1000.0 * 5e-11 * sc:
                    nonlin.append(k)
            w3, k3, _ = compare(runs["1m3"], runs["1"])
            notes.append(f"I4 E=1-1e-3 moves {w3:.1e} ({k3}), first order in {judged - len(nonlin)} of {judged} KPIs")
            if not judged:
                fail("I4 column27: no KPI moves enough between E = 1 and 1 - 1e-3 to judge the limit")
            if nonlin:
                fail("I4 FINDING column27: KPIs not first order in 1 - E near E = 1: " + ", ".join(sorted(nonlin)[:6]))
            if not 0.0 < w3 < 0.05:
                fail(f"I4 FINDING column27: E = 1 - 1e-3 moves the answer by {w3:.3e} (expected a small first-order amount, > 0 and < 5e-2)")
        # ---- I5: liquidPhases two on a stable column, bit for bit --------------------------------------
        for case in STABLE:
            rcA, oA = go(solve, case)
            rcB, oB = go(solve, case, lambda c: set_key(c, r"(operation\s*\{)", r"\1\n            liquidPhases   two;"))
            if rcA != rcB or rcA != 0:
                fail(f"I5 {Path(case).name}: exit {rcA} without the key, {rcB} with it")
                continue
            kA = re.findall(r'"(?:T|x_\w+|y_\w+)": \[[^\]]*\]', oA)
            kB = re.findall(r'"(?:T|x_\w+|y_\w+)": \[[^\]]*\]', oB)
            w, k, _ = compare(oA, oB)
            notes.append(f"I5 {Path(case).name} {w:.1e}")
            if kA != kB or not kA:
                fail(f"I5 FINDING {Path(case).name}: the profile moved with `liquidPhases two;` (worst {w:.3e} at {k})")
        # ---- I6: a companion that copies the column's own set -----------------------------------------
        def companion(c):
            set_key(c, r"(condenser\s*\{[^}]*?)(\})", r"\1    thermo  tieLines;\n            \2")
            p = c / "constant" / "thermoPhysPropDict"
            p.write_text(p.read_text() + """
variants
{
    tieLines
    {
        equilibrium
        {
            liquid
            {
                activityModel
                {
                    model UNIQUAC;
                    binaryParameters {
                        nButanol-water { }
                    }
                }
            }
        }
    }
}
""")
        rcA, oA = go(solve, C26)
        rcB, oB = go(solve, C26, companion)
        if rcA != 0 or rcB != 0:
            fail(f"I6 column26: exit {rcA} without the companion, {rcB} with the copy")
        elif "variants: `tieLines`" not in oB:
            fail("I6 column26: the companion variant was not read (the probe edit did nothing)")
        else:
            w, k, only = compare(oA, oB)
            notes.append(f"I6 {w:.1e} ({k})")
            if not w <= 1e-6:
                fail(f"I6 FINDING column26: a companion that copies the column's set moves the answer by {w:.3e} relative at {k}")
    except gatekit.EditNotApplied as e:
        fail(f"the gate's own edit did not apply: {e}")
    except gatekit.GateRefusal as e:
        fail(str(e))
    if failures:
        print("measured: " + "; ".join(notes))
    return gatekit.verdict("check_column_invariants", failures, "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
