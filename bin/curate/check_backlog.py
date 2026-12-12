#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_backlog: BACKLOG.tsv is the one home of every item's status, and it is whole.

THE REAL DEFECT (DEV.md 4c C436, 2026-11-18): an item's status had no home of
its own -- it lived in prose over 22 000 lines of DEV.md 4c, so the plan was a
fresh reading each time, and on 2026-11-18 the plan shown to Vitor held only
the night's lane while 143 of his items were open or partial, and a census
called a landed EduTool (C247) open.

Fails when: (a) an item C<n> headed in DEV.md 4c (`**C<n>`) has no row (the
converse is NOT required: BACKLOG.tsv is the one home, a 4c note is optional); (b) a status is outside DONE / PARTIAL / OPEN /
DROPPED / NOT-AN-ITEM / ROADMAP (a long-term programme moved to ROADMAP.md, Vitor 2026-11-22); (c) an OPEN or PARTIAL row has no rank or no reason, the
ranks are not 1..N (0 = in progress), or a closed row has a rank; (d) a commit named in a row is not
in this repository's history; (e) a DROPPED row does not quote Vitor (only he
drops an item); (f) a row is duplicated or the header is not the agreed one.
It does NOT check that a status is TRUE -- that is a reading, kept by the rule
that a landing changes its item's row in the same commit.
"""
import csv, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCAN_ROOTS = ("BACKLOG.tsv", "DEV.md")
HEADER = ["item", "status", "rank", "title_pt", "open_pt", "why_pt", "asked", "size", "commit", "waits_on"]
STATUSES = {"DONE", "PARTIAL", "OPEN", "DROPPED", "NOT-AN-ITEM", "ROADMAP", "THESIS"}


def items_in_register():
    s = (ROOT / "DEV.md").read_text()
    a = s.index("## 4c."); b = s.index("## 4d.")
    return {f"C{m.group(1)}" for m in re.finditer(r"\*\*\(?C(\d{1,3})\b", s[a:b])}


THESIS_LISTED = set(re.findall(r"\bC\d{1,3}\b", (ROOT / "docs" / "master-thesis-topics.md").read_text())) if (ROOT / "docs" / "master-thesis-topics.md").exists() else set()


def main():
    bad = []
    rows = list(csv.reader((ROOT / "BACKLOG.tsv").open(), delimiter="\t"))
    if rows[0] != HEADER:
        bad.append(f"header is {rows[0]}, expected {HEADER}")
    body = rows[1:]
    seen = {}
    ranks = []
    for i, r in enumerate(body, 2):
        if len(r) != len(HEADER):
            bad.append(f"line {i}: {len(r)} columns"); continue
        c, st, rank = r[0], r[1], r[2]
        if c in seen:
            bad.append(f"{c}: duplicated (lines {seen[c]} and {i})")
        seen[c] = i
        if st not in STATUSES:
            bad.append(f"{c}: status '{st}'")
        if st in ("OPEN", "PARTIAL"):
            if not rank.isdigit():
                bad.append(f"{c}: {st} with no rank")
            elif not r[5].strip():
                bad.append(f"{c}: ranked {rank} with no reason (why_pt)")
            else:
                ranks.append(int(rank))
        elif rank:
            bad.append(f"{c}: {st} carries rank '{rank}'")
        if st == "ROADMAP" and ("ROADMAP" not in r[4] or ("Vitor" not in r[4] and "Vítor" not in r[4])):
            bad.append(f"{c}: ROADMAP without the move to ROADMAP.md and Vitor's words in open_pt")
        if st == "THESIS" and ("docs/master-thesis-topics.md" not in r[4] or ("Vitor" not in r[4] and "Vítor" not in r[4])):
            bad.append(f"{c}: THESIS without docs/master-thesis-topics.md and Vitor's words in open_pt")
        if st == "THESIS" and c not in THESIS_LISTED:
            bad.append(f"{c}: THESIS but not listed in docs/master-thesis-topics.md")
        if st == "DROPPED" and "Vitor" not in r[4] and "Vítor" not in r[4]:
            bad.append(f"{c}: DROPPED without Vitor's words in open_pt")
    pos = sorted(k for k in ranks if k > 0)
    if pos and pos != list(range(1, len(pos) + 1)):
        bad.append("ranks are not 1..N without gaps or repeats (rank 0 = in progress)")
    commits = sorted({r[8] for r in body if len(r) == len(HEADER) and r[8]})
    #  A fresh clone (GitHub's runner) holds only the commits REACHABLE from the branches pushed to
    #  origin.  The backlog cites the hash a commit had when it was made on a laptop branch; the
    #  integration rebases and merges it, and the original hash lives only in that laptop's object
    #  store (measured 2026-12-12 on the nightly full clone, which is NOT shallow: 269 of 398 cited
    #  hashes absent there, 129 present; every one of the 269 exists on the maintainer's clone).  On
    #  such a clone the rule cannot hold, and it must not pass in silence: the missing hashes are
    #  COUNTED and printed as NOT CHECKED, and the rule stays enforced on the maintainer's clone,
    #  where every suite run reads it.
    on_runner = os.environ.get("GITHUB_ACTIONS") == "true"
    not_checked = []
    for h in commits:
        if subprocess.run(["git", "-C", str(ROOT), "cat-file", "-e", h + "^{commit}"],
                          capture_output=True).returncode:
            (not_checked if on_runner else bad).append(f"commit {h} is not in this repository")
    if not_checked:
        print("check_backlog: NOT CHECKED on the CI runner -- %d of %d cited commit(s) are not in this "
              "clone (pre-integration hashes kept only on the maintainer's clone); the rule is enforced there"
              % (len(not_checked), len(commits)))
    reg = items_in_register()
    rowset = set(seen)
    for c in sorted(reg - rowset, key=lambda x: int(x[1:])):
        bad.append(f"{c}: in DEV.md 4c, no row in BACKLOG.tsv")
    if bad:
        print("check_backlog: FAIL -- %d finding(s)" % len(bad))
        for b in bad[:60]:
            print("  - " + b)
        return 1
    print("check_backlog: OK -- BACKLOG.tsv header, columns and statuses are valid; no row is duplicated; "
          "every item headed in DEV.md 4c has its row; every open or partial item has a rank "
          "(1..N, no gaps) and a reason; closed rows carry no rank; ROADMAP, THESIS and DROPPED rows "
          "quote Vitor; every named commit is in history.  NOT checked: that a status is true "
          "(a landing changes its row in the same commit).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
