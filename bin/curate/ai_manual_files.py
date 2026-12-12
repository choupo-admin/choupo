#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""ONE list of the files a student's assistant reads, and the size rule they obey (C621).

MEASURED 2026-12-05 on a FREE assistant: it opens only addresses the student typed; a fetched page is cut
at about 13 KB; a pasted message is cut at about 32 KB.  So every file of the student path is held under
FILE_MAX bytes AS SERVED (the text the Copy button fetches: version note and absolute links included), and
start-here.md, the only file the first conversation needs, under START_MAX.

The list is DERIVED from docs/ai/ (a pack added tomorrow is on the list tomorrow) and is read by
  bin/curate/llm_site.py            (the page "Manual for your assistant", /llm/)
  bin/curate/check_ai_manual_sizes.py (the size rule)
Nothing else keeps a copy of it.  Pure standard library."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
AI = os.path.join(ROOT, "docs", "ai")
START_MAX = 12000
FILE_MAX = 30000
START_HERE = "start-here.md"
#  Long documents a router row sends the assistant to READ WHOLE (not lookups): held to the rule too.
GUIDES = ("optimise-and-fit.md", "column-design.md", "azeotropic-column.md", "validating-against-data.md", "first-run.md")
OPTIONAL = ("edutools.md",)   # held to the rule and listed when the file exists


def _md(sub):
    d = os.path.join(AI, sub)
    return sorted(n for n in os.listdir(d) if n.endswith(".md")) if os.path.isdir(d) else []


def student_files():
    """-> [(group, docs/ai-relative source, one-line role)], in the order to read them."""
    out = [("Start (read first, enough to talk)", START_HERE, "the route, the five steps, the rules")]
    out += [("Task already named? One file per domain (contract, pack, keys, a case that runs)", "bundles/" + n,
             "bundle") for n in _md("bundles")]
    out.append(("Design a process (read whole before writing the first file)", "brief.md",
                "the contract of a case and the index of packs"))
    out.append(("Does Choupo do X? (the index, then one section file)", "capabilities.md",
                "one line per concept"))
    out += [("Does Choupo do X? (the index, then one section file)", "capabilities/" + n, "section file")
            for n in _md("capabilities")]
    out.append(("Is this component or pair in Choupo? (the index, then one file)", "catalogue.md",
                "index of the family files"))
    out += [("Is this component or pair in Choupo? (the index, then one file)", n, "family file")
            for n in _md("") if n.startswith("catalogue-")]
    out += [("Task packs (read the one the brief names)", "packs/" + n, "pack") for n in _md("packs")]
    out += [("Task guides", n, "guide") for n in GUIDES + OPTIONAL
            if os.path.isfile(os.path.join(AI, n))]
    #  C628: the generated lookup (exact names, keys, the words a key takes), an index and parts
    out += [("Lookup: the exact name, key or word (generated; open the part that holds it)", n,
             "index of the parts" if n == "registry-reference.md" else "part")
            for n in _md("") if n.startswith("registry-reference")]
    return out


def served_bytes(rel):
    """The bytes /llm/ serves for docs/ai/<rel> (llm_site's own transformation, not a copy of it)."""
    sys.path.insert(0, HERE)
    import llm_site
    src = os.path.join(AI, rel)
    with open(src, encoding="utf-8") as f:
        text = llm_site.rewrite_links(f.read(), src)
    return llm_site.with_version(text, llm_site.dev_note()).encode("utf-8")


def sizes():
    """-> [(group, rel, role, served size in bytes)]."""
    return [(g, rel, role, len(served_bytes(rel))) for g, rel, role in student_files()]
