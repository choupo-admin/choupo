#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""The capability index is an INDEX: one line per concept, naming its section file.

    bin/curate/capability_index.py            rewrite the index region of docs/ai/capabilities.md
    bin/curate/capability_index.py --check    exit 1 when the region is stale or over budget

Design record: DEV.md 4c C580 (ledger E1, E5).  `docs/ai/capabilities.md` had
grown to some 19 000 words in one file, with table rows of thousands of
characters: an assistant told to "read it whole" could not, and one told to
"read only the index" found no index.  The rows now live in SECTION files,
`docs/ai/capabilities/<section>.md` (served at /llm/capabilities/<section>.md),
and capabilities.md carries, between the INDEX markers, one line per concept
under the heading of the section file that holds it.

ONE HOME.  A concept is written once, in its section file (a `### ` heading,
or the first cell of a row of a `| Concept` table).  The index region is
DERIVED from those; nobody types an index line.  `section_files()` is the one
list of the files: bin/curate/check_capability_index.py resolves every typed
name in them through it, and bin/curate/llm_site.py serves them through its
own listing of the same folder.

BUDGET.  capabilities.md as a whole stays within MAX_WORDS words (--check).
An index line is the concept's own words cut at LINE_WORDS, backticks removed
(the typed names live, and are checked, in the section file).

Pure standard library.  Exit 0 = written / fresh; 1 = stale or over budget."""
import re
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ai_links import GITHUB_AI  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "docs" / "ai" / "capabilities.md"
SECTIONS = ROOT / "docs" / "ai" / "capabilities"
BEGIN, END = "<!--INDEX:BEGIN-->", "<!--INDEX:END-->"
MAX_WORDS = 3000
LINE_WORDS = 10


def section_files():
    """The section files, sorted by name: the one list every reader uses."""
    return sorted(SECTIONS.glob("*.md"))


def concepts(text):
    """The concepts of one section file, in file order."""
    out, table = [], False
    for line in text.split("\n"):
        if line.startswith("### "):
            out.append(line[4:].strip())
            table = False
        elif line.startswith("| Concept"):
            table = True
        elif table and line.startswith("|---"):
            continue
        elif table and line.startswith("| "):
            out.append(line[2:].split(" | ")[0].strip().rstrip("|").strip())
        elif not line.startswith("|"):
            table = False
    return out


def short(concept):
    words = concept.replace("`", "").split()
    if len(words) <= LINE_WORDS:
        return " ".join(words)
    cut = " ".join(words[:LINE_WORDS]).rstrip(",;:")
    return cut + (" ...)" if cut.count("(") > cut.count(")") else " ...")


def region():
    out = []
    for f in section_files():
        text = f.read_text(encoding="utf-8")
        m = re.match(r"#\s+(?:Capabilities:\s*)?(.+)", text)
        title = m.group(1).strip() if m else f.stem
        out += ["", "## %s" % title, "",
                "Section file: " + GITHUB_AI + "capabilities/%s" % f.name, ""]
        out += ["- " + short(c) for c in concepts(text)]
    return "\n".join(out) + "\n"


def render(page):
    if page.count(BEGIN) != 1 or page.count(END) != 1:
        raise ValueError("capabilities.md must carry exactly one %s / %s pair" % (BEGIN, END))
    i, j = page.index(BEGIN) + len(BEGIN), page.index(END)
    return page[:i] + "\n" + region() + "\n" + page[j:]


def findings():
    """-> list of defects of the index as it stands on disk (empty = fresh)."""
    bad = []
    if not section_files():
        return ["docs/ai/capabilities/ holds no section file -- the index would list nothing"]
    page = INDEX.read_text(encoding="utf-8")
    try:
        fresh = render(page)
    except ValueError as e:
        return [str(e)]
    if fresh != page:
        bad.append("the index region of docs/ai/capabilities.md is stale against "
                   "docs/ai/capabilities/*.md -- run bin/curate/capability_index.py")
    n = len(fresh.split())
    if n > MAX_WORDS:
        bad.append("docs/ai/capabilities.md is %d words, over the %d-word budget of an "
                   "index -- move text into a section file" % (n, MAX_WORDS))
    for f in section_files():
        if not concepts(f.read_text(encoding="utf-8")):
            bad.append("%s names no concept (no `### ` heading, no `| Concept` table row)"
                       % f.relative_to(ROOT))
    return bad


def main(argv):
    if "--check" in argv:
        bad = findings()
        for b in bad:
            print("capability_index: " + b)
        if not bad:
            print("capability_index: OK: the index region is fresh, %d words (budget %d), "
                  "%d section file(s)" % (len(INDEX.read_text(encoding="utf-8").split()),
                                          MAX_WORDS, len(section_files())))
        return 1 if bad else 0
    try:
        text = render(INDEX.read_text(encoding="utf-8"))
    except ValueError as e:
        print("capability_index: ERROR: %s" % e)
        return 1
    INDEX.write_text(text, encoding="utf-8")
    print("capability_index: wrote the index region of docs/ai/capabilities.md (%d words)"
          % len(text.split()))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
