#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""site_prune_assets -- which hashed chunks of the published site survive a publish.

    bin/curate/site_prune_assets.py <site-dir> <new-dist-dir> <previous-index-copy-dir>

Prints, one per line, the files under <site-dir>/assets/ to DELETE: every
chunk that is neither shipped by the build being published (<new-dist-dir>/
assets) nor reachable from the PREVIOUS build's entry pages (copies of the
site's index.html files taken before the rsync, in <previous-index-copy-dir>).
Reachable = named by an entry page, or named inside a kept chunk (followed
to a fixed point, so a lazy chunk the old entry loads is kept too).

Why (2026-12-11): the old rule kept chunks "added less than two days ago"
read from `git log` of a --depth 1 clone, where every file looks added by the
last commit, so nothing was ever pruned; assets/ grew to 1.75 GB (forty-odd
40 MB entry bundles) and GitHub Pages refused every build ("Page build
failed").  A reload inside the ~10 min cache of index.html can only ask for
the previous build's chunks, so those and the new ones are what is kept.
"""
import os
import re
import sys

NAME = re.compile(r"[A-Za-z0-9_.\-]+\.(?:js|css|wasm|mjs|json|svg|png|woff2?)")


def names_in(path):
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            return set(NAME.findall(f.read()))
    except OSError:
        return set()


def main(argv):
    site, dist, prev = argv[1], argv[2], argv[3]
    assets = os.path.join(site, "assets")
    if not os.path.isdir(assets):
        return 0
    present = set(os.listdir(assets))
    keep = set(os.listdir(os.path.join(dist, "assets"))) if os.path.isdir(os.path.join(dist, "assets")) else set()
    frontier = set()
    for root, _, files in os.walk(prev):
        for fn in files:
            frontier |= names_in(os.path.join(root, fn)) & present
    while frontier:
        n = frontier.pop()
        if n in keep:
            continue
        keep.add(n)
        frontier |= names_in(os.path.join(assets, n)) & present
    for n in sorted(present - keep):
        print("assets/" + n)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
