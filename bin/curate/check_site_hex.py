#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_site_hex: no hex colour in site/*.html or site/themeHead.html (C579).

Defect it would have caught: 110 hand-typed hex colours in the five pages'
own <style> blocks, outside the one home (gui/src/theme/tokens.json ->
site/theme.css), so a palette or mode left light-on-light text.  A colour a
page needs is a role in tokens.json / gen_theme.py (contrast-checked), used as
var(--role).  NOT CHECKED: rgb()/hsl() literals, site/*.css, or how it renders.
"""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HEX = re.compile(r"#[0-9a-fA-F]{3,8}\b")


def main():
    files = sorted((ROOT / "site").glob("*.html"))
    bad = []
    for f in files:
        for i, ln in enumerate(f.read_text(encoding="utf-8").split("\n"), 1):
            for m in HEX.finditer(ln):
                # an HTML anchor / id reference (href="#top", id="#a1") is not a colour: skip when preceded by a quote or '='
                if ln[max(0, m.start() - 1)] in "\"'=/" or re.search(r"(href|id|for)=\"?$", ln[:m.start()]):
                    continue
                bad.append("%s:%d: %s" % (f.relative_to(ROOT), i, m.group(0)))
    if bad:
        print("check_site_hex: FAILED -- %d hex colours (use a theme role var(--...)):" % len(bad))
        print("\n".join(bad[:40]))
        return 1
    print("check_site_hex: OK -- %d site pages, 0 hex colours.  NOT CHECKED: rgb()/hsl() literals, rendering." % len(files))
    return 0


sys.exit(main())
