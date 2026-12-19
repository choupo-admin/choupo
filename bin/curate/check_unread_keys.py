#!/usr/bin/env python3
# =============================================================================
#        \|/       C hemicals     | Open-source, glass-box chemical process simulator
#       \\|//      H eat-transfer | https://choupo.org
#      \\\|///     O perations    |
#       \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
#        \|/       P roperties    | Licence: GPL-3.0-or-later
#         |        O ptimization  |
#        /|\                      |
# -----------------------------------------------------------------------------
#     SPDX-License-Identifier: GPL-3.0-or-later
#     Credit and attribution: see AUTHORS
#     Required legal notices:  see NOTICE
# =============================================================================
"""check_unread_keys -- a key written and never read is a wrong answer.

THE BUG THIS GUARDS.  `murphreeEficiency 0.70;` -- one letter short -- parses
cleanly, sits in the operation dict, is never consulted, and the column runs
with the ideal-tray default.  Exit 0, nothing said, and the distillate toluene
moves 2.47 -> 0.94 kmol/h.  The student defends a purity they did not compute.

The project's own doctrine ("no silent crutch: the solver ANNOUNCES what it
does, never disguises it") was being broken one layer BELOW every unit
operation, by the dictionary itself.

WHAT MAKES THE DIAGNOSIS PRECISE.  The dict records two things: keys PRESENT
that a lookup consulted, and keys the CODE asked for whether present or not.
`murphreeEficiency` is present-but-unread; `murphreeEfficiency` is
asked-for-but-absent.  Edit distance 1 -- so the engine names the key the
author meant, because the unit's own code named it while looking and came away
empty.  No hand-kept list of legal names to drift from what the code reads.

What is asserted, on the real binary:

  1. IT FIRES.  A deliberately misspelt key in a scratch copy is reported by
     name, with the correct suggestion.  Without this the whole mechanism
     could be dead and every other assertion would still pass.
  2. IT SAYS WHAT IT COSTS.  The message must state that the run continued on
     the defaults -- "unused key" reads as tidiness; "the value you declared
     did nothing" is the actual news.
  3. THE NEGATIVE.  The unmodified case reports NOTHING.  A pass that warned
     about every key would satisfy (1) and be useless; only this says it does
     not cry wolf.
  4. THE CORPUS CARRIES ONLY THE EXPLAINED ONES.  The scan must find exactly
     the keys listed in EXPECTED below and no others, so a NEW dead key in a
     new case shows up as a failure here instead of scrolling past in a log.
  5. IT FIRES BELOW THE FIRST LEVEL (2026-11-13).  The unit-level audit used
     to look at the first level of `operation {}` only, so a key inside a
     sub-dictionary the unit read was reported by nothing (a conveyor case
     carried `RoverD 8;` on six bends for months).  A lift misspelt inside
     `geometry {}` (`dZ` for `dz`) must be reported with its PATH and the
     key the model looked for, and the run's own static head must show what
     the slip cost.  The corpus arm (4) reads nested reports too: its
     pattern used to require `operation{}: ` and so could not see one.

(4) ANSWERED THE DESIGN QUESTION, AND CHANGED THE ANSWER.  This was built to
measure first and then escalate the announcement to a REFUSAL, which is what
the doctrine (declare -> verify -> refuse) usually calls for.  The measurement
said no.

The corpus's only dead keys are `bodyDiameter` and `numberOfTurns` on the two
cyclones of the plant tutorial -- and they are unread for a legitimate reason:
the Cyclone SHORT-CIRCUITS when its feed carries no solids ("nothing to
separate -- pass the gas through clean rather than fail") and returns before
reading its geometry.  The keys really did nothing; the unit really did
nothing; both are correct.

So a unit may lawfully leave its hardware keys unread, and a refusal would
break a case that is physically fine.  ANNOUNCE is the right level, not the
timid one -- and this is why, written down, so nobody re-opens it as an
oversight.  (It also surfaced a modelling gap worth its own decision: that
plant pins `RecoveredDust F = 0` as its expected answer, i.e. its cyclone
recovers nothing because the spray dryer hands it no entrained fines.)

Exit 0 = all hold.  Exit 1 = a named failure.
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gate_prereq import require_solver

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import case_records  # noqa: E402  (the probe copy has one home)
SOLVER = os.path.join(ROOT, "choupoSolve")
WITNESS = os.path.join(ROOT, "tutorials", "steady", "distillation",
                       "column11_murphree")

fails = []


def fail(msg):
    fails.append(msg)
    print("FAIL  " + msg)


def ok(msg):
    print("  ok   " + msg)


def run(case):
    return subprocess.run([SOLVER, case], capture_output=True, text=True, cwd=ROOT)


#  Single-pass cache (2026-08-24): under bin/runTests the CORPUS ARM below
#  reads the suite's own case pass (env CHOUPO_SUITE_OUTPUTS -- the cached
#  file holds stdout+stderr merged, which is what this arm greps).  The
#  witness and negative arms above it ALWAYS run live -- they mutate a copy
#  and need a fresh run by construction.  Standalone invocations see no env
#  var; a case absent from the cache is run live, never silently skipped.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import suite_cache  # noqa: E402  (the ONE home of the cache lookup and its STAMP)
import delta_scope  # noqa: E402  (the ONE home of "judge only the named cases")

#  UNDER `bin/integrate --amend` (bin/curate/delta_scope.py) ARM 4 -- the
#  corpus walk, 1077 s of the 67-min amend of 2026-12-19 -- judges only the
#  named cases.  What is scoped and what is not, read before adopting:
#    * arm 4's test is PER CASE (a case's own `[dict]` lines against EXPECTED),
#      so a case not named cannot have changed and its base verdict stands;
#    * arm 4's "an explained key no longer reported" is a NOTE, never a verdict,
#      and a scoped run cannot compute it: it is not printed then;
#    * arms 1, 2, 3, 5 and RB-03/RB-07 run fixed WITNESS cases through the real
#      engine and do not depend on the delta; they run WHOLE every time (a few
#      solver runs, seconds), so the claim below covers them in full.
DELTA_SCOPE = "cases"


def corpus_output(case):
    t = suite_cache.cached_text(os.path.relpath(case, ROOT).replace(os.sep, "/"))
    if t is not None:
        return t
    o = run(case)
    return o.stdout + o.stderr


#  A CHECK THAT CANNOT RUN MUST NOT PASS.  This used to print SKIP and exit
#  0 -- see bin/curate/gate_prereq.py for what that cost and where it is
#  latent (inside the suite) versus live (standalone, and gate_manifest).
require_solver(SOLVER)

# --- 1 + 2. it fires, and it says what it costs -----------------------------
tmp = tempfile.mkdtemp(prefix="unreadkeys-")
try:
    dst = os.path.join(tmp, "c")
    case_records.copytree(WITNESS, dst)
    fsd = os.path.join(dst, "system", "flowsheetDict")
    text = open(fsd, errors="replace").read()
    if "murphreeEfficiency" not in text:
        fail("the witness case no longer declares murphreeEfficiency -- this"
             " gate would be testing nothing")
    open(fsd, "w").write(text.replace("murphreeEfficiency", "murphreeEficiency"))

    r = run(dst)
    out = r.stdout + r.stderr
    if "murphreeEficiency" not in out:
        fail("a misspelt key ran SILENTLY -- the diagnostic did not fire at"
             " all (this is the original defect, back)")
    elif "murphreeEfficiency" not in out.split("murphreeEficiency", 1)[1][:400]:
        fail("the key was reported but no correction offered; the model looked"
             " for `murphreeEfficiency` and that is the whole point of"
             " tracking asked-for-but-absent keys")
    else:
        ok("a misspelt key is reported BY NAME, with the key the model looked"
           " for offered as the correction")

    if "did not compute" not in out and "no effect" not in out:
        fail("the message does not say what the slip COSTS -- 'unused key'"
             " reads as tidiness, not as a result the author did not compute")
    else:
        ok("the message states the cost: the run continued on the defaults")
finally:
    shutil.rmtree(tmp, ignore_errors=True)

# --- 3. the negative --------------------------------------------------------
r = run(WITNESS)
out = r.stdout + r.stderr
if "[dict]" in out:
    fail("the UNMODIFIED witness case reports dead keys: %s"
         % [l for l in out.splitlines() if "[dict]" in l][:3])
else:
    ok("NEGATIVE: the correctly-spelled case reports nothing -- it does not"
       " cry wolf")

# --- 5. it fires below the first level ---------------------------------------
NESTED = os.path.join(ROOT, "tutorials", "steady", "solids",
                      "pneumaticConveyor01_sand")
tmp = tempfile.mkdtemp(prefix="unreadkeys-nested-")
try:
    dst = os.path.join(tmp, "c")
    case_records.copytree(NESTED, dst)
    fsd = os.path.join(dst, "system", "flowsheetDict")
    text = open(fsd, errors="replace").read()
    if not re.search(r"geometry\s*\{[^}]*\bdz\s", text):
        fail("the nested witness no longer declares `dz` inside `geometry {}`"
             " -- arm 5 would be testing nothing")
    open(fsd, "w").write(re.sub(r"(geometry\s*\{[^}]*)\bdz(\s)", r"\1dZ\2", text,
                                count=1))
    r = run(dst)
    out = r.stdout + r.stderr
    m = re.search(r"\[dict\]   unit '[^']+' operation\{\} geometry: `dZ`([^\n]*)", out)
    if not m:
        fail("a key misspelt INSIDE a sub-dictionary of operation{} ran"
             " silently -- the audit stops at the first level again")
    elif "`dz`" not in m.group(1):
        fail("the nested key was reported but the key the model looked for"
             " (`dz`) was not offered")
    else:
        ok("a key misspelt inside `geometry {}` is reported with its path,"
           " and `dz` is offered as the correction")
    r0 = run(NESTED)
    out0 = r0.stdout + r0.stderr
    if "[dict]" in out0:
        fail("the UNMODIFIED nested witness reports dead keys: %s"
             % [l for l in out0.splitlines() if "[dict]" in l][:3])
    else:
        ok("NEGATIVE: the unmodified conveyor case reports nothing")
finally:
    shutil.rmtree(tmp, ignore_errors=True)

# --- 4. the corpus is clean -------------------------------------------------
cases = []
for base, dirs, files in os.walk(os.path.join(ROOT, "tutorials")):
    ctrl = os.path.join(base, "system", "controlDict")
    if not os.path.exists(ctrl):
        continue
    dirs[:] = [d for d in dirs
               if d not in ("converged", "reports", "0", "constant", "system",
                            "postProcessing")]
    body = open(ctrl, errors="replace").read()
    body = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
    body = re.sub(r"//[^\n]*", "", body)
    m = re.search(r"(?m)^\s*application\s+(\w+)", body)
    if m and m.group(1) == "choupoSolve":
        cases.append(base)

n_candidates = len(cases)
cases, _carried = delta_scope.pick(cases, ROOT)
dead = []
for c in cases:
    for line in corpus_output(c).splitlines():
        if line.startswith("[dict]   "):
            dead.append((os.path.relpath(c, ROOT), line.strip()))

#  The EXPLAINED set: unit -> key, each unread for a reason stated in the
#  header above.  Anything outside it is a finding.
EXPECTED = {
    ("tutorials/plant/ChemicalPlantTutorial", "DRYING.CY", "bodyDiameter"),
    ("tutorials/plant/ChemicalPlantTutorial", "DRYING.CY", "numberOfTurns"),
    ("tutorials/plant/lithiumBrinePlant", "FINISHING.recoverer", "bodyDiameter"),
    ("tutorials/plant/lithiumBrinePlant", "FINISHING.recoverer", "numberOfTurns"),
    #  The economics sweep re-runs the same sugar plant, so it carries the
    #  same inert cyclone.  Listed explicitly rather than matched by unit
    #  name: an exemption keyed on "any DRYING.CY anywhere" would silently
    #  cover a future case that has a real reason to fail.
    ("tutorials/steady/economics/sugarPlantEconomicsSweep", "DRYING.CY", "bodyDiameter"),
    ("tutorials/steady/economics/sugarPlantEconomicsSweep", "DRYING.CY", "numberOfTurns"),
}

seen = set()
for c, line in dead:
    #  A nested report reads `unit 'X' operation{} geometry bends[0]: `key``;
    #  its path is kept in the key so two blocks' homonyms stay apart.
    m = re.search(r"unit '([^']+)' operation\{\}([^:`]*): `([^`]+)`", line)
    if m:
        path = m.group(2).strip()
        seen.add((c, m.group(1), (path + " " if path else "") + m.group(3)))

print("\n  corpus: %d steady cases scanned%s, %d dead-key report(s), %d distinct"
      % (len(cases), " (SCOPED to the delta of %d)" % n_candidates
         if delta_scope.active() else "", len(dead), len(seen)))

unexpected = seen - EXPECTED
if unexpected:
    for c, u, k in sorted(unexpected):
        print("     NEW  %-46s %s: `%s`" % (c, u, k))
    fail("%d dead key(s) outside the explained set -- a declared value that did"
         " nothing, and nobody has said why" % len(unexpected))
elif delta_scope.active():
    ok("the named case(s) carry no dead key outside the explained set")
else:
    ok("the corpus's dead keys are exactly the %d explained cyclone ones (the"
       " unit short-circuits on a solids-free feed, by design)" % len(EXPECTED))

missing = EXPECTED - seen
if missing and not delta_scope.active():
    #  Not a failure: someone may have fixed the plant.  But say it, because a
    #  stale exemption is how an allow-list becomes a blindfold.
    print("  note: %d explained key(s) no longer reported -- if the plant was"
          " fixed, trim EXPECTED above." % len(missing))

# --- 5 + 6. a block ONLY `totalReflux` reads is REFUSED, not announced -------
#  RB-03 / RB-07 of docs/reviews/2026-11-12-rate-based-columns.  `efficiency {}`
#  and `packing {}` are read by `model totalReflux;` and by no other column
#  model (since C734 S3 `efficiency {}` also by `model fullMESH;`, which the
#  Wang-Henke refusal now names).  Declared on a Wang-Henke column they used to leave ONE "[dict] key
#  written and never read" line mid-log and run on ideal stages at exit 0 --
#  the author received E_MV = 1.  The generic mechanism above announces (and
#  the measurement in the docstring says ANNOUNCE is right for a hardware key a
#  unit may lawfully leave unread); a block whose ONLY reader is one named model
#  is a different case: the author asked for a computation that cannot happen,
#  so the engine REFUSES, naming the model that reads it and the word that
#  selects it.
tmp5 = tempfile.mkdtemp(prefix="unreadkeys-rb03-")
try:
    for blk, text_block, must in (
        ("efficiency", "efficiency { model AIChE; }",
         ("model totalReflux", "model fullMESH", "efficiency", "murphreeEfficiency")),
        ("packing", "packing { model RochaBravoFair; }",
         ("model totalReflux", "packing")),
    ):
        dst5 = os.path.join(tmp5, blk)
        case_records.copytree(WITNESS, dst5)
        fs5 = os.path.join(dst5, "system", "flowsheetDict")
        t5 = open(fs5, errors="replace").read()
        t5n = re.sub(r"murphreeEfficiency\s+[\d.]+\s*;[^\n]*", text_block, t5, count=1)
        if t5n == t5:
            fail("RB-03: the witness's murphreeEfficiency line was not found --"
                 " the arm would test nothing")
            continue
        open(fs5, "w").write(t5n)
        r5 = run(dst5)
        o5 = r5.stdout + r5.stderr
        if r5.returncode == 0:
            fail("RB-03: a Wang-Henke column declaring `%s {}` RAN (exit 0) --"
                 " the block is ignored and the column solves on ideal stages"
                 % blk)
        elif not all(w in o5 for w in must):
            fail("RB-03: the `%s {}` refusal does not name %s: %s"
                 % (blk, must, o5.strip().splitlines()[-1][:200]))
        elif "written and never read" in o5:
            fail("RB-03: the `%s {}` refusal came AFTER a never-read line --"
                 " it must be refused before solving" % blk)
        else:
            ok("RB-03: `%s {}` on a Wang-Henke column is REFUSED before solving,"
               " naming model totalReflux" % blk)

    #  RB-07: the multicomponent refusal names the model that was declared.
    src6 = os.path.join(ROOT, "tutorials", "steady", "distillation",
                        "trayEfficiency05_chanFair_yanagi14")
    dst6 = os.path.join(tmp5, "ternary")
    case_records.copytree(src6, dst6)
    shutil.rmtree(os.path.join(dst6, "expected"), ignore_errors=True)
    for f in ("outerDict",):
        try:
            os.remove(os.path.join(dst6, "system", f))
        except OSError:
            pass
    case_records.copy_variation(os.path.join(ROOT, "data", "standards", "components", "toluene.dat"),
                                os.path.join(dst6, "constant", "components", "toluene.dat"))
    tp = os.path.join(dst6, "constant", "thermoPhysPropDict")
    t6 = open(tp).read().replace("components ( cyclohexane nHeptane );",
                                 "components ( cyclohexane nHeptane toluene );")
    open(tp, "w").write(t6)
    fp = os.path.join(dst6, "system", "flowsheetDict")
    f6 = open(fp).read()
    f6n = re.sub(r"(\n\s*)cyclohexane(\s+)0\.29;", r"\1cyclohexane\g<2>0.29; toluene 0.1;", f6, count=1)
    if f6n == f6:
        fail("RB-07: the ternary probe edit changed nothing -- the arm would test nothing")
    else:
        open(fp, "w").write(f6n)
        r6 = run(dst6)
        o6 = r6.stdout + r6.stderr
        if r6.returncode == 0:
            fail("RB-07: a ternary package under efficiency ChanFair RAN")
        elif "the ChanFair tray efficiency is implemented for a BINARY" not in o6:
            fail("RB-07: the multicomponent refusal does not name the declared model"
                 " (ChanFair): " + o6.strip().splitlines()[-1][:200])
        else:
            ok("RB-07: the multicomponent refusal names the declared model (ChanFair)")
finally:
    shutil.rmtree(tmp5, ignore_errors=True)

print()
if fails:
    print("check_unread_keys: %d FAILURE(S)" % len(fails))
    sys.exit(1)
if delta_scope.active():
    print("check_unread_keys: OK -- " + delta_scope.claim(
        [os.path.relpath(c, ROOT) for c in cases], n_candidates,
        "The witness arms (1, 2, 3, 5, RB-03, RB-07) ran whole."))
else:
    print("check_unread_keys: all hold")
sys.exit(0)
