#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Write docs/ai/edutools.md: the EduTool catalogue an assistant can search.

    bin/curate/gen_ai_edutools.py            write docs/ai/edutools.md
    bin/curate/gen_ai_edutools.py --check    exit 1 when that file is stale

Design record: DEV.md 4c C618.  start-here.md sends an assistant to "find the
EduTool by name"; until 2026-12-05 the only list was the site's /edutools/
page, drawn by JavaScript, so a fetching assistant found "McCabe" nowhere.
This page is that list, SERVED (/llm/edutools.md, bin/curate/llm_site.py) and
GENERATED from generated/methodTools.json, which bin/curate/method_tools.mjs
derives from the array the application itself renders (gui/src/ui/methods/
registry.ts); check_method_tools holds that JSON fresh, this script holds the
page fresh against the JSON.  No count is typed by hand.  Pure standard
library."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "generated" / "methodTools.json"
OUT = Path("docs/ai/edutools.md")
SITE = "https://www.choupo.org"


def render():
    d = json.loads(SRC.read_text(encoding="utf-8"))
    tools = d["tools"]
    levels = {l["id"]: l["label"] for l in d["levels"]}
    by_id = {t["id"]: t for t in tools}
    o = ["# Choupo EduTools: the catalogue of teaching tools", "",
         "GENERATED from `generated/methodTools.json` by `bin/curate/gen_ai_edutools.py`; do not edit "
         "by hand.  For a student who wants to LEARN a method.  For \"can the engine compute X?\" read "
         "`capabilities.md`.", "",
         "An EduTool explains one method on worked examples and sets the method's answer "
         "beside the engine's.  You explain; the tool computes: quote no number of your "
         "own.  Open one in the app's EduTools tab or at "
         "`%s/app/?workspace=methods&tool=<id>` (with the id below); the "
         "list is %s/edutools/.  There are %d live tools.  For the ONE section that explains a concept "
         "read `edutools-concepts.md`." % (SITE, SITE, len(tools)), ""]
    #  C674 S3: by the curricular tree (the artefact's `shelves`: one per
    #  branch of the synthesis, each in teaching order), no longer by discipline.
    #  The level is one letter (the page must stay under the free-assistant
    #  size rule, check_ai_manual_sizes: 30000 bytes, as the catalogue grows).
    o += ["## Tools by branch of the curriculum (teaching order)", "",
          "Level after each id: %s." % ", ".join("%s = %s" % (l["label"][:1].upper(), l["label"].lower())
                                                 for l in d["levels"]), ""]
    placed = set()
    for sh in d["shelves"]:
        ts = [by_id[i] for i in sh["tools"] if i in by_id]
        if not ts:
            continue
        o += ["### " + sh["title"], ""]
        #  the shelf's own line is in the app; here it only cost size
        for t in ts:
            placed.add(t["id"])
            o.append("- %s (`%s`, %s): %s" % (
                t["label"], t["id"], levels.get(t["level"], t["level"])[:1].upper(),
                " ".join(t["blurb"].split())))
        o.append("")
    stray = [t for t in tools if t["id"] not in placed]
    if stray:
        raise SystemExit("tools on no branch of the tree: %s" % [t["id"] for t in stray])
    o += ["## Guided sequences (one subject, several tools in order; other subjects: the order above)", ""]
    #  a sequence whose tools stand one after the other in a branch above repeats the list: left out, for room under
    #  the free-assistant size rule (C1062, 2026-12-24: the page was served at 30227 bytes with 187 tools)
    runs = ["\n%s\n" % "\n".join(i for i in sh["tools"] if i in by_id) for sh in d["shelves"]]
    for f in d["families"]:
        if any("\n%s\n" % "\n".join(s["tool"] for s in f["steps"] if s["tool"] in by_id) in r for r in runs):
            continue
        #  ids only: every label is listed once above (keeps the page under the
        #  free-assistant size rule, check_ai_manual_sizes: 30000 bytes).
        steps = ", ".join("`%s`" % s["tool"] for s in f["steps"] if s["tool"] in by_id)
        #  title and order only (the family id is the app's, no link on this page uses it): each family's intro is in the app (and the
        #  page must keep room under the 30000-byte rule as chapters are added)
        o.append("- %s: %s." % (f["title"], steps))
    return "\n".join(o) + "\n"


def main(argv):
    text = render()
    dest = ROOT / OUT
    if "--check" in argv:
        if not dest.is_file() or dest.read_text(encoding="utf-8") != text:
            print("%s is stale against %s -- run bin/curate/gen_ai_edutools.py"
                  % (OUT, SRC.relative_to(ROOT)), file=sys.stderr)
            return 1
        return 0
    dest.write_text(text, encoding="utf-8")
    print("wrote %s (%d bytes)" % (OUT, len(text)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
