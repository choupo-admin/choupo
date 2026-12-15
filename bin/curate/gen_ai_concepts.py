#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Write docs/ai/edutools-concepts.md: which EduTool section explains a concept.

    bin/curate/gen_ai_concepts.py            write docs/ai/edutools-concepts.md
    bin/curate/gen_ai_concepts.py --check    exit 1 when that file is stale

Design record: docs/design/c719-concept-links.md section 3 (C719 S5).  Every
EduTool chapter that explains a concept DECLARES it (`defines` on the lesson
step), and a chapter that mentions it elsewhere links to that one section.
This page is the list, SERVED (/llm/edutools-concepts.md) so an assistant can
point a student at the one section that explains "Hatta number" instead of
explaining it again.  GENERATED from generated/conceptLinks.json, which
bin/curate/concept_links.mjs derives from the lessons the application draws;
check_concept_links holds that JSON fresh, this script holds the page fresh
against the JSON.  No count is typed by hand.  Pure standard library."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "generated" / "conceptLinks.json"
OUT = Path("docs/ai/edutools-concepts.md")
SITE = "https://www.choupo.org"


def render():
    d = json.loads(SRC.read_text(encoding="utf-8"))
    concepts = d["concepts"]
    labels = {c["tool"]: c["label"] for c in d["chapters"]}
    o = ["# Choupo EduTools: where each concept is explained", "",
         "GENERATED from `generated/conceptLinks.json` (the concepts the EduTool lessons "
         "declare) by `bin/curate/gen_ai_concepts.py`; do not edit by hand.  The "
         "catalogue of tools is `edutools.md`; this page answers a narrower question: "
         "which ONE section of which tool explains a concept, so a student is sent "
         "there rather than given a second, shorter explanation.", "",
         "There are %d concepts, each with one home section, and %d links to them from "
         "the prose of %d chapters (a first mention opens a card that names the home and "
         "jumps to it).  The home opens at "
         "`%s/app/?workspace=methods&tool=<tool>&step=<section>`; the app's EduTools "
         "home lists the same concepts under \"Concepts\"." % (
             d["conceptCount"], d["linkCount"], d["chapterCount"], SITE), "",
         "| Concept | Other words that name it | Explained in (tool: section) | Linked from |",
         "|---|---|---|---|"]
    for c in concepts:
        terms = [t for t in c["terms"] if t.lower() != c["name"].lower()]
        o.append("| %s (`%s`) | %s | `%s`: %s (`step=%s`) | %d chapters |" % (
            c["name"], c["id"], ", ".join(terms) if terms else "-", c["tool"],
            c["title"], c["key"], len(c["linkedFrom"])))
    o.append("")
    return "\n".join(o)


def main(argv):
    text = render()
    dest = ROOT / OUT
    if "--check" in argv:
        if not dest.is_file() or dest.read_text(encoding="utf-8") != text:
            print("%s is stale against %s -- run bin/curate/gen_ai_concepts.py"
                  % (OUT, SRC.relative_to(ROOT)), file=sys.stderr)
            return 1
        return 0
    dest.write_text(text, encoding="utf-8")
    print("wrote %s (%d bytes)" % (OUT, len(text)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
