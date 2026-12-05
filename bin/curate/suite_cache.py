# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""ONE home for the suite's single-pass output cache -- and for its SCOPE.

    from suite_cache import stdout_of, SCOPED, scope_sentence

WHAT THE CACHE IS (2026-08-24).  The corpus-sweeping meta-gates used to re-run
the corpus, each for its own sweep -- the same work in four homes, measured at
half the suite's wall clock.  `bin/runTests` now saves each clean case run's
stdout and hands the directory to those gates in `CHOUPO_SUITE_OUTPUTS`; a
gate invoked standalone sees no variable and runs the corpus live, exactly as
before.  Three gates carried their own eight-line copy of that lookup, which
is three homes for one convention -- this module is the first.

WHAT THE SCOPE IS (2026-09-07, the `--fast` tier).  `bin/runTests --fast` runs
ONE case per family, not the corpus, and then asks the conservation gates what
they make of it.  Without a scope those gates would run every case the fast
tier deliberately did not -- 222 s for check_mass_closure alone, measured,
against a tier whose whole budget is under 20 s.  So `CHOUPO_SUITE_SCOPE=1`
says the cache is not merely a cache but the SCOPE of this invocation: a case
the cache does not hold was not run by the caller and is OUT OF REACH.

A SCOPED GATE MUST SAY SO.  Skipping is not a licence to imply full coverage:
a gate that narrows its subject and prints its usual sentence is claiming
reach it does not have, which is the failure this project keeps paying for.
`scope_sentence()` is the sentence, and it is appended by every gate that
honours the scope, so the claim a reader (and gate_manifest) sees always
states what was in reach.
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

#  THE STAMP (2026-12-05, C607 S2).  A cache is read only when its STAMP
#  proves it describes THIS tree, THESE binaries and THESE flags.  The stamp
#  is written by `bin/runTests` when it creates the directory (CLI below) and
#  holds: HEAD^{tree}; a digest of the working-tree state (tracked diff, the
#  porcelain list, the content of untracked non-ignored files); a digest of
#  data/local/ (gitignored, read by the engine by precedence); the sha256 of
#  every engine binary and libchoupo.so; the engine-relevant CHOUPO_*
#  variables; and the walk's command line (information).
#  Two levels, chosen by who hands the cache over:
#    full      (default; what `bin/integrate` hands over) every field above.
#    binaries  (`bin/runTests` handing its OWN pass to its own gates, set in
#              CHOUPO_SUITE_STAMP_LEVEL): binaries and flags only, because the
#              gates of one invocation may legitimately touch the tree
#              (sabotages restored) and freshness there is by construction.
#  A MISMATCH IS PRINTED (stderr).  Scoped, it is a hard failure (exit 1):
#  "out of scope" must never be what a stale cache looks like.  Unscoped it
#  discards the cache, so the gate runs live exactly as it does standalone --
#  a stale cache can only cost time.  In a gate-pool slot the gate's ROOT is
#  the private copy; the pool exports CHOUPO_REAL_ROOT and the stamp is
#  checked against that.
import hashlib
import subprocess
import sys

REAL_ROOT = Path(os.environ.get("CHOUPO_REAL_ROOT") or ROOT)
ENGINE_FILES = ("choupoSolve", "choupoBatch", "choupoSemiContinuous",
                "choupoCtrl", "choupoProps", "libchoupo.so")
#  The environment variables the ENGINE reads (grep getenv src/), apart from
#  CHOUPO_HOME (the tree) and CHOUPO_THREADS (not a result).  A tool's own
#  bookkeeping variables are not flags of the run.
ENGINE_FLAGS = ("CHOUPO_COLUMN_STABILITY", "CHOUPO_ODE_STATS", "CHOUPO_RECORD_LEDGER",
                "CHOUPO_PINS", "CHOUPO_PARALLEL_MIN_MS", "CHOUPO_LAW_TRACE",
                "CHOUPO_FIT_REPLAY", "CHOUPO_COLUMN_LNQ_AUDIT",
                "CHOUPO_COLUMN_JACOBIAN_SABOTAGE")


def _sha_file(p):
    h = hashlib.sha256()
    try:
        with open(p, "rb") as f:
            for blk in iter(lambda: f.read(1 << 20), b""):
                h.update(blk)
    except OSError:
        return "absent"
    return h.hexdigest()


def _git_out(root, *args):
    r = subprocess.run(["git", "-C", str(root)] + list(args),
                       capture_output=True)
    return r.stdout if r.returncode == 0 else b"?"


def _env_flags():
    items = sorted("%s=%s" % (k, os.environ[k]) for k in ENGINE_FLAGS
                   if k in os.environ)
    return hashlib.sha256("\n".join(items).encode()).hexdigest()


def compute_stamp(root, level="full"):
    root = Path(root)
    st = {"bin": hashlib.sha256("".join(
              n + _sha_file(root / n) for n in ENGINE_FILES).encode()).hexdigest(),
          "flags": _env_flags()}
    if level == "full":
        st["tree"] = _git_out(root, "rev-parse", "HEAD^{tree}").decode().strip()
        h = hashlib.sha256()
        h.update(_git_out(root, "diff", "HEAD"))
        h.update(_git_out(root, "status", "--porcelain", "--untracked-files=all"))
        for rel in _git_out(root, "ls-files", "-o", "--exclude-standard",
                            "-z").split(b"\0"):
            if rel:
                h.update(rel + b"\0" + _sha_file(root / rel.decode()).encode())
        st["worktree"] = h.hexdigest()
        h = hashlib.sha256()
        loc = root / "data" / "local"
        for f in (sorted(loc.rglob("*")) if loc.is_dir() else []):
            if f.is_file():
                h.update(f.relative_to(loc).as_posix().encode()
                         + _sha_file(f).encode())
        st["local"] = h.hexdigest()
    return st


def write_stamp(directory, cmdline=""):
    st = compute_stamp(REAL_ROOT, "full")
    st["cmdline"] = cmdline
    (Path(directory) / "STAMP").write_text(
        "".join("%s %s\n" % (k, v) for k, v in st.items()))


def stamp_problems(directory, level=None):
    """The reasons `directory` does not describe this tree ([] = it does)."""
    level = level or os.environ.get("CHOUPO_SUITE_STAMP_LEVEL") or "full"
    try:
        have = dict(ln.split(" ", 1) for ln in
                    (Path(directory) / "STAMP").read_text().splitlines()
                    if " " in ln)
    except OSError:
        return ["no STAMP file: an unstamped cache is not trusted"]
    want = compute_stamp(REAL_ROOT, level)
    return ["%s differs (cache %s, tree %s)" % (k, have.get(k, "-")[:12], v[:12])
            for k, v in want.items() if have.get(k) != v]


#  The cache directory as HANDED (RAW_DIR), and as TRUSTED (DIR; None when the
#  gate runs standalone or the stamp does not describe this tree).
RAW_DIR = os.environ.get("CHOUPO_SUITE_OUTPUTS") or None
DIR = RAW_DIR
if RAW_DIR is not None:
    _problems = stamp_problems(RAW_DIR)
    if _problems:
        _scoped_asked = os.environ.get("CHOUPO_SUITE_SCOPE") == "1"
        print("[suite_cache] STAMP MISMATCH -- the handed cache %s is NOT this "
              "tree's: %s.  %s" % (
                  RAW_DIR, "; ".join(_problems),
                  "SCOPED: a stale cache is a hard failure, not 'out of scope'."
                  if _scoped_asked else
                  "Cache discarded: this gate runs its cases LIVE."),
              file=sys.stderr)
        if _scoped_asked:
            sys.exit(1)
        DIR = None

#  True only when a cache was handed over AND the caller declared it to be the
#  scope.  The full sweep never sets this: it runs the whole corpus, so a case
#  missing from its cache is a case that exited non-zero, which the gates run
#  live exactly as they always have.
SCOPED = DIR is not None and os.environ.get("CHOUPO_SUITE_SCOPE") == "1"

#  A SCOPE SET BY HAND, WRONGLY, IS SAID ALOUD (2026-10-20, DEV.md 4c C122).
#  `CHOUPO_SUITE_SCOPE=<a path>` -- what the commander exported that day --
#  is neither "1" nor accompanied by a cache, so every gate quietly fell back
#  to its standalone corpus sweep and took twenty minutes.  The right way to
#  scope these gates to a set of cases is `bin/runTests --scope <cases>`,
#  which fills the cache and sets both variables; anything else is announced
#  here, once per gate process, on stderr (the claim on stdout is untouched).
_raw_scope = os.environ.get("CHOUPO_SUITE_SCOPE")
if _raw_scope is not None and not SCOPED:
    import sys as _sys
    print("[suite_cache] CHOUPO_SUITE_SCOPE=%r is NOT a scope here (%s) -- "
          "this gate runs its cases LIVE, unscoped.  To scope the "
          "conservation gates to a set of cases, run `bin/runTests --scope "
          "<case>...`; it fills the cache and sets both variables."
          % (_raw_scope, "no CHOUPO_SUITE_OUTPUTS cache was handed over"
             if DIR is None else "the scope flag must read exactly 1"),
          file=_sys.stderr)

OUT_OF_SCOPE = object()   # distinct from None ("no cached text"): see below

#  WHO DECLARED THE SCOPE DECIDES WHAT AN EMPTY SUBJECT MEANS (2026-10-20,
#  DEV.md 4c C122).  `--fast` hands over a DECLARED set (tutorials/FASTSET)
#  whose job is to reach every conservation gate, so a gate that finds nothing
#  in it is a defect of the set and FAILS.  `--scope <cases>` is handed what a
#  merge touched, and a merge of props-bench cases reaches no plant at all:
#  that is a fact about the merge, not a failure of anything.  It is NOT a
#  PASS either -- a check that judged nothing must not print a claim -- so it
#  is a third outcome, NO SUBJECT, on its own exit code, which `bin/runTests`
#  reports apart and never counts.  `runTests` exports the kind; a scope set
#  without one is read as the declared set, the stricter of the two.
SCOPE_KIND = (os.environ.get("CHOUPO_SUITE_SCOPE_KIND") or "fast") \
    if SCOPED else None
NO_SUBJECT_EXIT = 3


def no_subject(gate: str, what: str):
    """Under `--scope <cases>`: print the NO SUBJECT line and return its exit
    code.  Under `--fast` (or unscoped): return None, and the caller FAILS as
    it always has -- its remedy there is the fast set, which only it can
    name."""
    if SCOPE_KIND != "named":
        return None
    print("%s: NO SUBJECT -- %s.  The cases named to `bin/runTests --scope` "
          "hold none this gate judges, so it judged nothing: not a PASS, and "
          "no claim of coverage." % (gate, what))
    return NO_SUBJECT_EXIT



def cached_text(rel: str):
    """THE one lookup: the cached run text of the case at `rel` (a path
    relative to the tree root, '/'-separated), or None.  Every reader of the
    cache goes through here (check_suite_cache_one_home keeps it so)."""
    if DIR is None:
        return None
    try:
        txt = (Path(DIR) / (rel.replace("/", "__") + ".out")).read_text(
            errors="replace")
    except OSError:
        txt = None
    #  CHOUPO_SUITE_HITLOG=<file>: one line per lookup, for the evidence that a
    #  hand-over was READ (hits > 0), never only that outputs agree.
    log = os.environ.get("CHOUPO_SUITE_HITLOG")
    if log:
        with open(log, "a") as f:
            f.write("%s %s %s\n" % ("hit" if txt is not None else "miss",
                                    Path(sys.argv[0]).name, rel))
    return txt


def stdout_of(case: Path):
    """The cached stdout of `case`, or None when the cache does not hold it.

    None means "not cached", never "out of scope" -- the caller decides what
    to do with an absence, and under SCOPED it must skip and COUNT rather than
    run live.  Keeping the two apart is the reason this returns None and not a
    silent empty string: an empty run output would read as a case that printed
    nothing, which is a different fact.
    """
    if DIR is None:
        return None
    return cached_text(Path(case).resolve().relative_to(ROOT).as_posix())


def scope_sentence(considered: int, skipped: int) -> str:
    """The sentence a scoped gate appends to its claim.  Empty when unscoped,
    so an ordinary sweep's claim is unchanged byte for byte."""
    if not SCOPED:
        return ""
    return ("  SCOPED to the caller's own case pass (bin/runTests --fast or "
            "--scope): %d of %d candidate case(s) were in reach and %d were "
            "NOT RUN by this invocation and so were not judged -- this claim "
            "covers that pass alone, never the corpus."
            % (considered, considered + skipped, skipped))


if __name__ == "__main__":
    #  python3 bin/curate/suite_cache.py stamp <dir> [walk command line ...]
    if len(sys.argv) >= 3 and sys.argv[1] == "stamp":
        write_stamp(sys.argv[2], " ".join(sys.argv[3:]))
    else:
        sys.exit("usage: suite_cache.py stamp <dir> [command line]")
