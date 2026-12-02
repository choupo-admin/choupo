#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_set_value -- the ONE writer of a value saved from the app (C590).

`choupoProps --set-value` (bin/choupo-set) replaces the token of ONE existing
scalar and copies every other byte.  A defect here does not crash and trips no
balance: it would rewrite a student's case file quietly (a lost comment, a
second key changed, a key inserted, an integer turned real).  This gate runs
the binary on a scratch case and asserts:

  1. a T edit changes the file at that token ONLY (byte-identical elsewhere,
     comments and alignment kept);
  2. a flowsheetDict operation scalar likewise, in a list-of-dicts path;
  3. each refusal exits non-zero, names its reason and leaves the file as it was:
     missing key (no insertion), integer-written key, $ref, word (model),
     a component flow / single fraction, a unit of other dimensions, a file
     outside system/flowsheetDict and 0/;
  4. the dry run writes nothing.
"""
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

FEED = """/* banner */
// keep me
componentMolarFlows
{
    water    1 kmol/h;
}

T               350 K;   // trailing comment
P               1 bar;
"""
FLOW = """// topology
variables { Rr 2.0; }
units
(
    {
        name   col1;
        type   distillationColumn;
        model  simultaneous;
        operation { refluxRatio 2.5;  nStages 20;  P 1.0 bar;  rr $Rr; }
    }
    {
        name   col2;
        type   distillationColumn;
        operation { refluxRatio 3.5; }
    }
);
"""


def main():
    exe = gatekit.binary("choupoProps")
    failures = []
    with tempfile.TemporaryDirectory() as td:
        case = Path(td)
        (case / "0").mkdir()
        (case / "system").mkdir()
        feed = case / "0" / "feed"
        flow = case / "system" / "flowsheetDict"
        feed.write_text(FEED)
        flow.write_text(FLOW)
        (case / "0" / "noP").write_text("T 300 K;\n")

        def setv(*args):
            r = subprocess.run([str(exe), "--set-value", str(case), *args],
                               capture_output=True, text=True)
            return r.returncode, r.stdout + r.stderr

        rc, out = setv("--dry-run", "0/feed:T", "380 K")
        if rc != 0 or feed.read_text() != FEED:
            failures.append(f"dry run wrote or failed (rc {rc}): {out.strip()}")

        rc, out = setv("0/feed:T", "380 K")
        if rc != 0 or feed.read_text() != FEED.replace("T               350 K;", "T               380 K;"):
            failures.append(f"feed T edit is not a one-token change (rc {rc}): {out.strip()}")
        rc, out = setv("units[1].operation.refluxRatio", "4")
        if rc != 0 or flow.read_text() != FLOW.replace("refluxRatio 3.5;", "refluxRatio 4;"):
            failures.append(f"flowsheet list-path edit is not a one-token change (rc {rc}): {out.strip()}")

        refusals = [
            ("0/feed:H", "5 K", "only T and P"),                      # a key that is not T or P
            ("0/feed:water", "2 kmol/h", "only T and P"),             # component flow / fraction
            ("0/noP:P", "2 bar", "not written"),                      # missing key: no insertion
            ("0/feed:T", "380 bar", "dimensions"),                    # unit of other dimensions
            ("0/feed:T", "380", "same way"),                          # unit dropped
            ("units[0].operation.nStages", "21", "integer"),          # integer, no unit
            ("units[0].operation.rr", "3", "reference"),              # $ref
            ("units[0].model", "other", "scalar of"),                 # model word, outside operation
            ("units[0].operation.missing", "1", "not written"),       # missing key in operation
            ("constant/thermoPhysPropDict:T", "1 K", "outside"),      # other file
            ("0/../system/flowsheetDict:T", "1 K", "outside"),        # escape
        ]
        for target, value, needle in refusals:
            before = (feed.read_text(), flow.read_text())
            rc, out = setv(target, value)
            if rc == 0 or needle not in out:
                failures.append(f"refusal '{target} {value}' (want '{needle}'): rc {rc}: {out.strip()}")
            if (feed.read_text(), flow.read_text()) != before:
                failures.append(f"refusal '{target} {value}' changed a file")
    return gatekit.verdict("check_set_value", failures,
        "bin/choupo-set changes one token and keeps every other byte; 11 refusals leave the files alone")


if __name__ == "__main__":
    sys.exit(main())
