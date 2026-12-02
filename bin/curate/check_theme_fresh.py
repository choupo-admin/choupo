#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_theme_fresh: every colour output equals a fresh gen_theme run, and every
palette x mode pair holds its WCAG bar (C579).

Defect it would have caught: a hand edit of a *.generated.* colour file, or a
tokens.json change whose outputs were not regenerated, leaving the GUI, the
site and the PDFs on different colours; and a palette whose light accent falls
under 4.5:1.  NOT CHECKED: that the GUI draws only tokens (the colour ratchet,
S3), or how a theme looks (the render matrix, S6).
"""
import re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCAN_ROOTS = ("gui/src/theme/tokens.json", "gui/src/theme/*.generated.*", "site/theme.css",
              "docs/colors.generated.tex", "gui/public/manifest.webmanifest", "gui/index.html",
              "bin/curate/gen_theme.py", "bin/curate/theme_contrast.py")


def run(*a):
    return subprocess.run([sys.executable, str(ROOT / "bin/curate" / a[0])] + list(a[1:]),
                          capture_output=True, text=True)


def main():
    g = run("gen_theme.py", "--check")
    c = run("theme_contrast.py")
    if g.returncode or c.returncode:
        print("check_theme_fresh: FAILED")
        print(g.stdout + g.stderr + c.stdout + c.stderr)
        return 1
    n = re.search(r"OK -- (\d+) pairs", c.stdout)
    print("check_theme_fresh: OK -- %s; contrast: %s pairs of 6 palettes x 2 modes at or above "
          "their bar.  NOT CHECKED: that the GUI uses tokens only, or how a theme renders."
          % (g.stdout.strip(), n.group(1) if n else "?"))
    return 0


sys.exit(main())
