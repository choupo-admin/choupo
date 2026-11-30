#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""theme_contrast: WCAG 2.x ratios of every palette x mode x pair (C579 S0).

    bin/curate/theme_contrast.py [--report]

Thresholds: text 4.5:1; graphics / large / UI 3:1; border 1.5 informational.
Pairs: text/bg, text/panel, textDim/panel, accent/bg, accent/panel (text use,
4.5), accentInk/accent, semantic inks on bg and panel (text 4.5), every phase
colour of both schemes on bg (3.0, WCAG 1.4.11), plot categorical on bg and
panel (3.0).  Exit 1 listing each failing pair by name.  Not done: a CVD
simulation of phase pairs (design (d), a later slice).
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_theme as g


def pairs():
    t = g.load()
    for p in g.resolve(t):
        for m in g.MODES:
            s = p[m]
            tag = "%s/%s" % (p["id"], m)
            yield tag, "text/bg", s["text"], s["bg"], 4.5
            yield tag, "text/panel", s["text"], s["panel"], 4.5
            yield tag, "textDim/panel", s["textDim"], s["panel"], 4.5
            yield tag, "textDim/bg", s["textDim"], s["bg"], 4.5
            yield tag, "accent/bg", s["accent"], s["bg"], 4.5
            yield tag, "accent/panel", s["accent"], s["panel"], 4.5
            yield tag, "accentInk/accent", s["accentInk"], s["accent"], 4.5
            yield tag, "border/bg", s["border"], s["bg"], 1.5
            r = g.site_mode(t, p, m)
            for fg, bg, need in (("muted", "paper", 4.5), ("muted", "white", 4.5), ("ink", "white", 4.5),
                                 ("teal-ink", "paper", 4.5), ("teal-ink", "white", 4.5), ("teal-ink", "tint", 4.5),
                                 ("ink", "tint", 4.5), ("ink", "panel", 4.5), ("muted", "panel", 4.5),
                                 ("on-teal", "teal-ink", 4.5), ("warn", "paper", 4.5), ("yellow", "paper", 3.0),
                                 ("coral", "paper", 4.5), ("blue", "paper", 4.5), ("line", "paper", 1.3)):
                yield tag, "site.%s/%s" % (fg, bg), r[fg], r[bg], need
            if m == "dark":
                b_ = g.site_band(t, p)
                night = s["bg"]
                for fg, bg, need in (("band-ink", night, 4.5), ("band-soft", night, 4.5), ("band-dim", night, 4.5),
                                     ("band-faint", night, 4.5), ("band-bright", night, 4.5), ("band-line", night, 3.0),
                                     ("coral-bright", night, 4.5), ("blue-bright", night, 4.5), ("band-yellow", night, 4.5),
                                     ("band-ink", b_["night-soft"], 4.5), ("band-soft", b_["night-soft"], 4.5),
                                     ("band-faint", b_["night-soft"], 4.5), ("band-dim", b_["deep"], 4.5),
                                     ("band-ink", b_["deep"], 4.5), ("band-bright", b_["deep"], 4.5),
                                     ("band-line", b_["night-soft"], 3.0)):
                    f = b_[fg] if fg in b_ else fg
                    bb = bg if bg.startswith("#") else b_[bg]
                    yield tag, "site.%s/%s" % (fg, [k for k, v in (("night", night), ("night-soft", b_["night-soft"]), ("deep", b_["deep"])) if v == bb][0]), f, bb, need
                yield tag, "site.on-bright/accent", b_["on-bright"], s["accent"], 4.5
                yield tag, "site.on-bright/bright-hover", b_["on-bright"], b_["bright-hover"], 4.5
            for k, v in t["semantic"][m].items():
                yield tag, "semantic.%s/bg" % k, v, s["bg"], 4.5
                yield tag, "semantic.%s/panel" % k, v, s["panel"], 4.5
            for sch in t["phase"]:
                for k, v in t["phase"][sch][m].items():
                    yield tag, "phase.%s.%s/bg" % (sch, k), v, s["bg"], 3.0
            for i, v in enumerate(t["plot"]["categorical"][m]):
                yield tag, "plot.%d/bg" % i, v, s["bg"], 3.0
                yield tag, "plot.%d/panel" % i, v, s["panel"], 3.0


def main():
    bad, n = [], 0
    rep = "--report" in sys.argv
    for tag, name, fg, bg, need in pairs():
        r = g.contrast(fg, bg)
        n += 1
        ok = r >= need
        if rep or not ok:
            print("%-4s %-22s %-28s %s on %s  %.2f (need %.1f)" % ("ok" if ok else "FAIL", tag, name, fg, bg, r, need))
        if not ok:
            bad.append((tag, name))
    if bad:
        print("theme_contrast: FAILED %d of %d pairs" % (len(bad), n))
        return 1
    print("theme_contrast: OK -- %d pairs (6 palettes x 2 modes) at or above their bar" % n)
    return 0


sys.exit(main())
