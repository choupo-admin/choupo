#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_suite_cache_one_home -- the suite cache has ONE reader, and it checks its stamp.

    bin/curate/check_suite_cache_one_home.py

WHY (C607 S2, independent review F3).  Eleven gates kept a private copy of the
lookup `Path(os.environ["CHOUPO_SUITE_OUTPUTS"]) / (rel + ".out")`.  A STAMP
check that lives in bin/curate/suite_cache.py protects only the gates that go
through it: a twelfth private copy would read a stale cache unstamped, which is
exactly the case the stamp exists for.

ARM 1 (source).  No file under bin/ or bin/curate/ names CHOUPO_SUITE_OUTPUTS
except the home (suite_cache.py), the two tools that SET it (bin/runTests,
bin/integrate), the selftest that pops it, and this gate.

ARM 2 (behaviour, a planted stale stamp).  A cache directory whose STAMP does
not describe this tree is, imported by a gate:
  * SCOPED (CHOUPO_SUITE_SCOPE=1)  -> exit 1 and a printed STAMP MISMATCH;
  * unscoped                       -> printed, and the cache is DISCARDED
    (suite_cache.DIR is None, so the gate runs live);
  * a directory with NO stamp      -> the same (an unstamped cache is untrusted);
and a directory stamped from this very tree at the `binaries` level is READ.
"""

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAME = "check_suite_cache_one_home"
#  What it READS (for `bin/integrate --plan`): arm 1's two directories and the
#  cache module arm 2 imports.  COMPLETE: the root listing it inherits through
#  check_gate_selftest (named in ALLOWED, so read as a script it runs) looks
#  for `choupo*` symlinks only (audit of reach F2, 2026-12-09).
SCAN_ROOTS = ("bin", "bin/curate")
SCAN_ROOTS_COMPLETE = True
ALLOWED = {"bin/curate/suite_cache.py", "bin/runTests", "bin/integrate",
           "bin/curate/check_gate_selftest.py", "bin/curate/suite_lanes.txt",
           f"bin/curate/{NAME}.py"}


def arm1():
    bad = []
    for base in ("bin", "bin/curate"):
        for p in sorted((ROOT / base).iterdir()):
            rel = p.relative_to(ROOT).as_posix()
            if not p.is_file() or rel in ALLOWED:
                continue
            try:
                txt = p.read_text(errors="strict")
            except (UnicodeDecodeError, OSError):
                continue
            # a docstring or comment that names the variable is a sentence, not
            # a reader: only a READ of the environment counts
            for n, line in enumerate(txt.splitlines(), 1):
                code = line.split("#", 1)[0]
                if re.search(r'environ[^\n]{0,12}["\']CHOUPO_SUITE_OUTPUTS', code):
                    bad.append(f"{rel}:{n}: {line.strip()[:100]}")
    return bad


def probe(env_extra, stampfile):
    """Import suite_cache in a child with the given cache dir; -> (rc, stderr, dir_is_none)."""
    with tempfile.TemporaryDirectory(prefix="cacheone-") as d:
        if stampfile is not None:
            (Path(d) / "STAMP").write_text(stampfile)
        env = dict(os.environ)
        for k in ("CHOUPO_SUITE_OUTPUTS", "CHOUPO_SUITE_SCOPE",
                  "CHOUPO_SUITE_STAMP_LEVEL", "CHOUPO_REAL_ROOT"):
            env.pop(k, None)
        env.update(env_extra)
        env["CHOUPO_SUITE_OUTPUTS"] = d
        code = ("import sys; sys.path.insert(0, %r); import suite_cache as s; "
                "print('DIR_NONE' if s.DIR is None else 'DIR_SET')"
                % str(ROOT / "bin" / "curate"))
        r = subprocess.run([sys.executable, "-c", code], capture_output=True,
                           text=True, env=env, cwd=str(ROOT))
        return r.returncode, r.stderr, r.stdout.strip()


def main() -> int:
    fails = arm1()
    sys.path.insert(0, str(ROOT / "bin" / "curate"))
    import suite_cache as sc  # noqa: E402  (no cache env: inert)
    stale = "bin " + "0" * 64 + "\nflags " + "0" * 64 + "\n"
    #  planted stale stamp, scoped
    rc, err, out = probe({"CHOUPO_SUITE_SCOPE": "1", "CHOUPO_SUITE_STAMP_LEVEL": "binaries"}, stale)
    if rc != 1 or "STAMP MISMATCH" not in err:
        fails.append(f"stale stamp, SCOPED: want exit 1 and a printed STAMP MISMATCH, got rc={rc} {err[:120]!r}")
    #  planted stale stamp, unscoped
    rc, err, out = probe({"CHOUPO_SUITE_STAMP_LEVEL": "binaries"}, stale)
    if rc != 0 or out != "DIR_NONE" or "STAMP MISMATCH" not in err:
        fails.append(f"stale stamp, unscoped: want cache discarded and a printed mismatch, got rc={rc} {out} {err[:120]!r}")
    #  no stamp at all
    rc, err, out = probe({}, None)
    if out != "DIR_NONE" or "no STAMP" not in err:
        fails.append(f"unstamped cache: want it discarded and said so, got {out} {err[:120]!r}")
    #  a stamp from THIS tree is read
    good = "".join("%s %s\n" % kv for kv in sc.compute_stamp(sc.REAL_ROOT, "binaries").items())
    rc, err, out = probe({"CHOUPO_SUITE_STAMP_LEVEL": "binaries"}, good)
    if rc != 0 or out != "DIR_SET" or err.strip():
        fails.append(f"a stamp of this tree must be READ silently, got rc={rc} {out} {err[:120]!r}")
    if fails:
        print(f"{NAME}: FAIL")
        for f in fails:
            print("  " + f)
        return 1
    print(f"{NAME}: OK -- the cache is read through bin/curate/suite_cache.py alone, a "
          "stale or missing STAMP is printed and refused (hard when scoped, live "
          "otherwise), a stamp of this tree is read.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
