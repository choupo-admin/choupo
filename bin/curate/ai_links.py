#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""ai_links: the ONE home of the address an assistant is given for a docs/ai file (C663).

THE REAL DEFECT (measured 2026-12-10): Gemini's fetcher opens only a FULL address that appears literally in
text it has already fetched (or that the user wrote).  A document that says `brief.md` or `packs/<name>.md`
names a file; the assistant cannot follow a name, so the student had to paste pages back and forth.  Every
reference to a docs/ai file in the index documents is therefore a full markdown link on GITHUB_AI.

    bin/curate/ai_links.py <file.md> ...      rewrite the backticked references in place (idempotent)
    bin/curate/ai_links.py --check <file.md>  exit 1 when a backticked reference is still a bare name

Library: GITHUB_AI, url(rel), linkify(text).  Pure standard library."""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AI = os.path.join(ROOT, "docs", "ai")
GITHUB_AI = "https://github.com/choupo-admin/choupo/blob/main/docs/ai/"
SITE_LLM = "https://www.choupo.org/llm/"

#  `docs/ai/packs/heat.md`, `brief.md`, `capabilities/<section>.md` ... (not already the text of a link)
TOKEN = re.compile(r"(?<!\[)`((?:docs/ai/)?(?:(?:packs|capabilities|bundles)/)?[A-Za-z0-9_<>-]+\.md)`(?!\])")
SITE_URL = re.compile(r"https://www\.choupo\.org/llm/(?:reference/)?([A-Za-z0-9_/<>-]+\.md)")


def url(rel):
    return GITHUB_AI + rel


def _expand(rel):
    """A template path -> the explicit list of real files (or None when it is not a template)."""
    if "<section>" in rel:
        d = "capabilities"
    elif "<family>" in rel:
        names = sorted(n for n in os.listdir(AI) if n.startswith("catalogue-") and n.endswith(".md"))
        return names
    elif "<name>" in rel and rel.startswith("packs/"):
        d = "packs"
    else:
        return None
    return [d + "/" + n for n in sorted(os.listdir(os.path.join(AI, d))) if n.endswith(".md")]


def _one(m):
    rel = m.group(1)
    if rel.startswith("docs/ai/"):
        rel = rel[len("docs/ai/"):]
    if "<" in rel:
        files = _expand(rel)
        if not files:
            return m.group(0)
        return ", ".join("[`%s`](%s)" % (f, url(f)) for f in files)
    if not os.path.isfile(os.path.join(AI, rel)):
        return m.group(0)
    return "[`%s`](%s)" % (m.group(1), url(rel))


def linkify(text):
    """Backticked docs/ai references -> full links; www.choupo.org/llm/<x>.md addresses -> the GitHub one.
    Fenced code is left alone."""
    out, fence = [], False
    for line in text.split("\n"):
        if line.lstrip().startswith("```"):
            fence = not fence
        if not fence:
            line = SITE_URL.sub(lambda m: _site(m), line)
            line = TOKEN.sub(_one, line)
        out.append(line)
    return "\n".join(out)


def _site(m):
    rel = m.group(1)
    return url(rel) if os.path.isfile(os.path.join(AI, rel)) else m.group(0)


def main(argv):
    check = "--check" in argv
    bad = 0
    for p in [a for a in argv if not a.startswith("--")]:
        t = open(p, encoding="utf-8").read()
        n = linkify(t)
        if n != t:
            if check:
                print("ai_links: %s still names a docs/ai file without its full link" % p)
                bad = 1
            else:
                open(p, "w", encoding="utf-8").write(n)
                print("ai_links: rewrote", p)
    return bad


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
