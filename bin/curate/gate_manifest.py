#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Generate the gate manifest by RUNNING each gate and recording what it says.

    bin/curate/gate_manifest.py            regenerate generated/gateManifest.json
    bin/curate/gate_manifest.py --check    names only; fail if the list drifted

WHY THIS EXISTS.  An external review (2026-08-05) observed that the gates are
"beginning to form a shadow architecture" and asked for a machine-readable
declaration per gate, so a maintainer need not reverse-engineer policy from
ninety Python scripts.  The observation is right; there are NINETY `check_*`
scripts, not the fifteen the review estimated.

THE DESIGN DECISION IS WHERE THE DECLARATION COMES FROM, and it is the whole
point of this file.  The obvious route -- transcribe each gate's docstring into
a table -- rebuilds the exact defect this project spent two days removing: a
second home for a derived fact, written once and thereafter remembered rather
than recounted.  Ninety of them, transcribed at speed, is how a declaration
comes to disagree with the gate it describes.  Four hand-compiled counts were
found wrong that way in a single day.

So the manifest is DERIVED FROM WHAT EACH GATE SAYS AT RUNTIME.  Most gates in
this tree print, on success, a one-line claim of what they checked -- and, by a
convention that held across the whole 2026-08-05 slice, what they deliberately
do NOT claim ("UNCHECKED, not clean", "this gate does not check whether ...").
That line is the gate's own account of itself, emitted by the code that does
the checking. It cannot drift from the gate, because it IS the gate.

WHICH LINE IS THE CLAIM IS NOT THIS FILE'S TO DECIDE (2026-09-06).  It used to
be, twice over: the loop below took `line[0]` while the paragraph above said
"the OK line", and `bin/runTests` captured the same gates' lines by its own
per-site rules.  Two homes for one fact, disagreeing without anything noticing
-- so for five confirmed gates the committed manifest recorded a DETAIL line as
the gate's account of itself, `check_equipment_pinned`'s coverage record naming
precisely the case it had SKIPPED.  The rule now lives in
`bin/curate/gate_claim.py` and nowhere else: a claim is the line the gate MARKS
as one.  A gate that marks none GETS none here -- `claim` is recorded as null
rather than donating its heading, because picking a line out of prose and
filing it as "what this gate proves" is the defect, not the fix.  Record:
`docs/design/which-line-is-a-gates-claim.md`.

WHAT THIS CAN AND CANNOT CAPTURE, stated plainly because the review asked for
seven fields and this delivers two:

  CAPTURED   claim  -- the gate's own marked claim line, verbatim (null when
             the gate marks none)
             scope / known blind spots -- where the gate states them in that
             line, which most now do

  NOT CAPTURED   positiveWitness, negativeWitness, acceptedDebt,
                 retirementCondition

The sabotages a gate was verified against are not visible in its output, and
inferring them would be guessing.  Recording two fields honestly is worth more
than seven fields half of which are invented -- and the waivers, which are the
part that DECAYS, already have their own single home in `debt_registry.py`.

SLOW ON PURPOSE, AND NOT IN THE SUITE.  Several gates build or run the engine.
Regenerating means running all ninety, which takes minutes; the suite already
runs them once and must not run them twice.  `--check` is the cheap arm that
the suite can afford: it compares the NAME LIST only, so a gate added without
regenerating fails and the manifest cannot silently go stale.

A FAILING GATE MAKES NO CLAIM, AND THIS USED TO RECORD ONE ANYWAY.
=================================================================

Until 2026-08-18 the loop below wrote `{"exit": 1, "claim": "check_x: FAILED"}`
and carried on, and the manifest was written regardless.  Two things follow
and both were observed in the committed file:

  * "check_x: FAILED" is not a claim.  A claim is what a gate says when it has
    something to say; a failure is the absence of one.  Recording it as the
    gate's own account of itself answers "what does this project check?"
    wrongly, WITH AUTHORITY -- the precise defect the header above says this
    file exists to prevent.
  * It went unnoticed because nothing compared the two runs.  The manifest
    committed at 10:58 on 2026-08-18 carried DOZENS of such entries, and the
    regeneration that replaced them flipped most back to OK without anyone
    having fixed a thing -- which is what proved the entries were never about
    the gates at all.

THE CAUSE, and it is why a timeout is treated more harshly than a failure.
`check_gate_selftest` deliberately SABOTAGES sources and REBUILDS the engine
to prove that other gates fail when they should.  It cleans up after itself --
if it is allowed to finish.  Killed by the timeout below, it leaves a
SABOTAGED BUILD on disk, and every engine-running gate after it in this
alphabetical walk then fails for a reason that has nothing to do with the gate
being recorded.  That is exactly what happened: seven gates
(check_inlet_resolution, check_solid_service, check_stage_identity,
check_stream_transport_closure, check_tray_chemistry, check_second_liquid,
check_utility_allocation_pinned) recorded FAILED against a poisoned binary,
and one `make all` restored every one of them with no source change.

So: this now REFUSES to write on any failure or timeout, naming the gates, and
says to rebuild when a timeout was involved.  A partial manifest mixing fresh
claims with stale ones would be untraceable -- a reader could not tell which
lines were observed today.  One bad gate blocking the whole regeneration is
the right trade for a file whose only purpose is to be TRUE.

AND THE TIMEOUT IS NOW A BACKSTOP, NOT A TUNING KNOB.  The old 600 s was
shorter than check_gate_selftest legitimately needs, so the harness was
killing a healthy gate and blaming the tree.  Each gate's elapsed time is
recorded in the manifest, so the ceiling can be judged against measurements
instead of remembered -- and a gate that grows slow becomes visible before it
starts timing out.
"""
import json
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from destructive_session import assert_tree_undisturbed  # noqa: E402
from gate_claim import claim_in  # noqa: E402

ROOT = HERE.parents[1]
OUT = ROOT / "generated" / "gateManifest.json"

#  A BACKSTOP, not a tuning knob.  The old value was 600 s, which is shorter
#  than check_gate_selftest legitimately needs -- it sabotages sources and
#  rebuilds the engine several times over -- so the harness was killing a
#  healthy gate and, worse, killing it MID-SABOTAGE.  Every gate's elapsed
#  time is now recorded in the manifest, so this ceiling is judged against
#  measurements rather than remembered; raise it when a gate's recorded
#  `seconds` approaches it, and read the record before deciding that a gate
#  which grew slow is the problem.
TIMEOUT = 3600


def gates():
    return sorted(p for p in HERE.glob("check_*.py"))


def claim_of(path):
    """Run the gate; return (exit, its marked claim or None, head, seconds).

    The claim comes from `gate_claim.claim_in`, which is the ONE home for
    which line of a gate's output is its claim; None means the gate marked
    none, and this function does not invent one in its place.

    `head` is the first line of the output, kept ONLY for the diagnostic
    messages below: a failing gate has made no claim, and a reader still needs
    to be told something about why it failed.  It is never recorded as a
    claim.

    `exit` is None when the gate was killed by the timeout -- which is not
    the same kind of event as a failure and is handled separately by the
    caller: a killed gate may have left the tree or the build sabotaged.
    """
    t0 = time.monotonic()
    try:
        r = subprocess.run([sys.executable, str(path)], cwd=str(ROOT),
                           capture_output=True, text=True, timeout=TIMEOUT)
    except subprocess.TimeoutExpired:
        return None, None, "", round(time.monotonic() - t0, 1)
    text = (r.stdout or "") + "\n" + (r.stderr or "")
    head = (r.stdout or r.stderr).strip().splitlines()
    return (r.returncode, claim_in(text, path.stem),
            head[0].strip() if head else "", round(time.monotonic() - t0, 1))


def _shown(p):
    try:
        return p.relative_to(ROOT)
    except ValueError:
        return p


def entry(rc, claim, secs):
    """The ONE shape of a manifest entry (--only, --record and the full arm)."""
    return {"exit": rc, "claim": claim, "seconds": secs}


def main() -> int:
    names = [p.stem for p in gates()]

    #  AN UNKNOWN FLAG IS REFUSED, NOT IGNORED (2026-10-20, DEV.md 4c C122).
    #  The arms below look for `--check` and `--only` and fall through to the
    #  FULL regeneration otherwise -- so `gate_manifest.py --help` ran every
    #  gate in the tree, an hour of work, and was paid for on 2026-10-20 by
    #  the commander asking for the usage.  The one argument this script
    #  takes without a flag is a gate NAME after `--only`.
    args = sys.argv[1:]
    if args and args[0] not in ("--check", "--only", "--record"):
        print(__doc__.split("\n\n")[0].strip())
        print("\ngate_manifest: unknown argument %r -- nothing was run.  The "
              "full regeneration takes NO argument; `--check` compares names "
              "only; `--only NAME ...` re-observes the named gates; "
              "`--record FILE.json` writes claims a validation run already "
              "observed."
              % args[0])
        return 0 if args[0] in ("-h", "--help") else 2
    if args[:1] == ["--check"] and len(args) > 1:
        print("gate_manifest: --check takes no further argument (got %r); "
              "nothing was run." % args[1:])
        return 2

    if "--check" in sys.argv:
        assert_tree_undisturbed("gate_manifest --check")
        if not OUT.exists():
            print("gate_manifest: FAILED\n  %s does not exist -- run "
                  "bin/curate/gate_manifest.py to generate it"
                  % OUT.relative_to(ROOT))
            return 1
        have = sorted(json.loads(OUT.read_text()).get("gates", {}))
        added = [n for n in names if n not in have]
        gone = [n for n in have if n not in names]
        if added or gone:
            print("gate_manifest: FAILED")
            for a in added:
                print(f"  {a} is a gate with no manifest entry -- regenerate "
                      "with bin/curate/gate_manifest.py.  A manifest that "
                      "silently omits a gate answers 'what does this project "
                      "check?' wrongly, with authority.")
            for g in gone:
                print(f"  {g} is in the manifest but no longer exists -- "
                      "regenerate")
            return 1
        print(f"gate_manifest: OK -- all {len(names)} gate(s) have a manifest "
              "entry.  NAMES ONLY: this arm does not re-run the gates, so it "
              "cannot tell whether a recorded claim is still the one the gate "
              "prints.  Regenerating is what refreshes a claim, and it is slow "
              "by nature (several gates build or run the engine).")
        return 0

    #  --record FILE.json: write claims a gate run ALREADY observed.
    #
    #  bin/integrate runs every gate its change reaches (run_gates) and then
    #  needed the claim of those same gates in the manifest; `--only` re-ran
    #  them (about 4000 s of pure duplicate).  FILE is {gate: {"claim": text
    #  or null, "seconds": s}} for gates that EXITED 0 on this tree.  The
    #  claim is the one `claim_in` extracted from the gate's output by the
    #  caller (bin/integrate calls the very same gate_claim.claim_in), and
    #  the entry is built by `entry()`, the same function --only uses, so
    #  the written entry has the identical shape.  The same refusals apply:
    #  unknown name, or an unmarked pass.  Nothing runs here.
    if args[:1] == ["--record"]:
        assert_tree_undisturbed("gate_manifest --record")
        if len(args) != 2 or not OUT.exists():
            print("gate_manifest: FAILED -- --record takes ONE json file and "
                  "needs an existing manifest.")
            return 1
        rec = json.loads(Path(args[1]).read_text())
        unknown = [w for w in rec if w not in names]
        unmarked = [w for w in rec if not rec[w].get("claim")]
        if not rec or unknown or unmarked:
            print("gate_manifest: REFUSING TO WRITE -- unknown gates: "
                  f"{unknown or '(none)'}; passes marking no claim: "
                  f"{unmarked or '(none)'}.  Nothing was written.")
            return 1
        doc = json.loads(OUT.read_text())
        for w in rec:
            before = doc["gates"].get(w, {}).get("claim", "")
            doc["gates"][w] = entry(0, rec[w]["claim"], rec[w]["seconds"])
            print(f"  {w}: {'claim UNCHANGED' if before == rec[w]['claim'] else 'claim updated'}"
                  " (recorded from the validation run)")
        for k in [k for k in list(doc["gates"]) if k not in names]:
            del doc["gates"][k]
            print(f"  {k}: dropped -- no such gate any more")
        OUT.write_text(json.dumps(doc, indent=2, sort_keys=False) + "\n")
        print(f"recorded {len(rec)} observed gate(s) into "
              f"{_shown(OUT)}; no gate was re-run.")
        return 0

    #  --only NAME [NAME ...]: re-observe a subset.
    #
    #  WHY THIS IS NOT A HAND-EDIT OF A DERIVED FILE.  A gate whose OK line
    #  changes leaves a stale claim behind, and the honest fix -- re-running
    #  all 172 gates, several of which build the engine -- costs an hour for
    #  one changed sentence, so in practice it does not happen and the
    #  manifest drifts.  This arm still DERIVES the claim by running the
    #  gate; it just runs the ones that changed.  Each entry is independent
    #  ({exit, claim, seconds}) and the file carries no global timestamp, so
    #  a merged entry asserts nothing about the others.
    #
    #  It refuses on failure or timeout exactly as the full arm does, and it
    #  refuses a name that is not a gate -- a silent no-op here would leave
    #  the reader believing a claim was refreshed when it was not.
    if "--only" in sys.argv:
        assert_tree_undisturbed("gate_manifest --only")
        if not OUT.exists():
            print("gate_manifest: FAILED -- no manifest to merge into; run "
                  "bin/curate/gate_manifest.py first.")
            return 1
        want = sys.argv[sys.argv.index("--only") + 1:]
        unknown = [w for w in want if w not in names]
        if not want or unknown:
            print("gate_manifest: FAILED -- --only needs gate name(s); "
                  f"unknown: {unknown or '(none given)'}")
            return 1
        doc = json.loads(OUT.read_text())
        for w in want:
            rc, claim, head, secs = claim_of(HERE / f"{w}.py")
            if rc != 0:
                print(f"gate_manifest: REFUSING TO WRITE -- {w} "
                      + ("TIMED OUT" if rc is None else f"exited {rc}")
                      + f": {head[:90]}\n  A failure is the absence of a "
                      "claim, not a claim.  Nothing was written.")
                return 1
            #  AND SO IS AN UNMARKED PASS.  This arm exists to REFRESH a
            #  claim, so being asked to refresh one from a gate that marks
            #  none is a request the tool cannot honour -- and writing null
            #  over a reader's back, in an arm they invoked by name, would
            #  hide the very thing they should be told.  The full arm records
            #  the null and censuses it; here it refuses and says what to do.
            if claim is None:
                print(f"gate_manifest: REFUSING TO WRITE -- {w} passed but "
                      "MARKS NO CLAIM.\n  A gate's claim is the line it marks "
                      "as one (`<name>: OK -- ...`, see bin/curate/"
                      "gate_claim.py);\n  no line of its output is that, and "
                      "donating it a heading is the defect this rule\n  ends."
                      "  Give the gate a claim line stating what it verified "
                      "and what it does\n  NOT, then re-run.  Nothing was "
                      "written.")
                return 1
            before = doc["gates"].get(w, {}).get("claim", "")
            doc["gates"][w] = entry(rc, claim, secs)
            print(f"  {w}: {'claim UNCHANGED' if before == claim else 'claim updated'}"
                  f" ({secs:.1f}s)")
        #  A RENAMED GATE LEAVES A GHOST.  --only merges an entry in; it
        #  must also drop entries for gates that no longer exist, or the
        #  manifest answers "what does this project check?" with a name
        #  nothing runs.  This is not a transcription -- it is the same
        #  removal the full arm performs, from the same observation of the
        #  gate directory.
        gone = [k for k in list(doc["gates"]) if k not in names]
        for k in gone:
            del doc["gates"][k]
            print(f"  {k}: dropped -- no such gate any more")
        OUT.write_text(json.dumps(doc, indent=2, sort_keys=False) + "\n")
        print(f"merged {len(want)} re-observed gate(s) into "
              f"{_shown(OUT)}; every OTHER entry is untouched and "
              "as old as its last observation.")
        return 0

    #  Full regeneration.
    out = {"note": "DERIVED by running each gate and capturing the line it "
                   "MARKS as its claim (bin/curate/gate_claim.py is the one "
                   "home for that rule; a gate marking none gets a null "
                   "claim, never a donated heading).  Never transcribed from "
                   "a docstring -- a transcription is a second home and "
                   "drifts.  Regenerate with bin/curate/gate_manifest.py.",
           "captures": ["claim (the gate's own marked claim line, verbatim; "
                        "null when the gate marks none)"],
           "doesNotCapture": ["positiveWitness", "negativeWitness",
                              "acceptedDebt", "retirementCondition",
                              "-- a gate's sabotages are not visible in its "
                              "output, and inferring them would be guessing"],
           "gates": {}}
    unmarked, failed, timed_out = [], [], []
    for p in gates():
        #  Between gates, not merely at the start: a gate that opens a
        #  destructive session and dies leaves the journal standing, and
        #  everything after it in this walk would otherwise be recorded
        #  against a tree nobody can vouch for.  Checking once at the top
        #  would have caught nothing on 2026-08-18 -- the tree was clean when
        #  the run began.
        assert_tree_undisturbed("gate_manifest")

        rc, claim, head, secs = claim_of(p)
        out["gates"][p.stem] = {"exit": rc, "claim": claim, "seconds": secs}
        shown = claim[:60] if claim else "(marks no claim)"
        print(f"  {p.stem:<38} exit={rc} {secs:>7.1f}s  {shown}")
        if rc is None:
            timed_out.append(p.stem)
        elif rc != 0:
            failed.append((p.stem, head))
        elif claim is None:
            unmarked.append(p.stem)

    #  REFUSE TO WRITE.  A failing gate has made no claim -- a claim is what a
    #  gate says when it has something to say, and a failure is the absence of
    #  one.  Recording "check_x: FAILED" as check_x's own account of itself
    #  answers "what does this project check?" wrongly, WITH AUTHORITY, which
    #  is the exact defect this file's header says it exists to prevent.  A
    #  partial write mixing today's claims with yesterday's would be worse
    #  still: a reader could not tell which lines were observed.
    if failed or timed_out:
        print("\ngate_manifest: REFUSING TO WRITE -- the manifest would record "
              "failures as claims.")
        for name in timed_out:
            print(f"  {name}: TIMED OUT after {TIMEOUT} s and was KILLED "
                  "(SIGKILL, so its own cleanup did not run).")
        for name, claim in failed:
            print(f"  {name}: exit non-zero -- {claim[:90]}")
        if timed_out:
            print("\n  A KILLED GATE MAY HAVE LEFT THE BUILD SABOTAGED, and a "
                  "clean `git status`\n  does NOT rule that out -- the sources "
                  "can be back while the BINARY still\n  carries the damage.  "
                  "Run `make all` before believing any later failure,\n  and "
                  "check build/destructiveSession.json.")
        print("\n  Fix the tree, then re-run.  Nothing was written, so the "
              "manifest on disk is\n  still the last one that was fully "
              "observed -- stale, and honestly so.")
        return 1

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=2, sort_keys=False) + "\n")
    print(f"\nwrote {_shown(OUT)} ({len(out['gates'])} gates, "
          f"every one observed passing)")
    if unmarked:
        print(f"\nGATES THAT PASS WITHOUT MARKING A CLAIM ({len(unmarked)}), "
              "recorded as null rather than\ngiven a line they never claimed:"
              "\n  " + "\n  ".join(unmarked)
              + "\n  A gate whose success marks nothing cannot be audited "
                "without reading its source,\n  which is the situation this "
                "manifest exists to end.  The remedy is one line in\n  the "
                "gate -- `<name>: OK -- <what was scanned>.  NOT CHECKED: "
                "<what was not>` --\n  never a rule here that guesses which "
                "of its lines was meant.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
