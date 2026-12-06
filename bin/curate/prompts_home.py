#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""The ONE reader of docs/ai/prompts.md, and the renderer of its views.

    bin/curate/prompts_home.py                 write gui/src/help/prompts.generated.ts
    bin/curate/prompts_home.py --check         exit 1 when that file is stale
    bin/curate/prompts_home.py --landing       print the landing section's HTML

Design record: DEV.md 4c C252.  The student prompt (one since C257; ONE SENTENCE
since C580, the instructions living in start-here.md and the brief) lives in ONE file,
docs/ai/prompts.md.  Three views are DERIVED from it and never hand-copied:
/llm/prompts.md (bin/curate/llm_site.py copies the file), the landing section
"Work with your AI assistant" (bin/buildSite injects `landing_html()`), and the
app's Help pop-out (gui/src/help/prompts.generated.ts, written here).  Every
reader of the file goes through `parse()`, so the format has one definition:

    # title
    <intro lines>
    ## <heading>        then ONE ```text fence (the prompt), then optional notes
                        (exactly ONE section: C257 replaced the three prompts by one)

Pure standard library.  Exit 0 = ok; 1 = stale / malformed."""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "docs" / "ai" / "prompts.md"
OUT_TS = Path("gui/src/help/prompts.generated.ts")


def parse(text):
    """-> {"title", "intro": [str], "sections": [{"id","heading","prompt","notes":[str]}]}.
    Raises ValueError, by name, on a file that is not ONE fenced prompt."""
    parts = re.split(r"(?m)^## ", text)
    head = parts[0]
    m = re.match(r"#\s+(.+)", head)
    if not m:
        raise ValueError("prompts.md has no '# title' first line")
    intro = [l.strip() for l in head.split("\n")[1:] if l.strip()]
    sections = []
    for sec in parts[1:]:
        lines = sec.split("\n")
        heading = lines[0].strip()
        body = "\n".join(lines[1:])
        fences = re.findall(r"```text\n(.*?)```", body, re.S)
        if len(fences) != 1:
            raise ValueError("section '%s' holds %d ```text fences, not exactly one"
                             % (heading, len(fences)))
        notes = [l.strip() for l in re.sub(r"```text\n.*?```", "", body, flags=re.S).split("\n")
                 if l.strip()]
        sections.append({"id": "", "heading": heading,
                         "prompt": fences[0].rstrip("\n"), "notes": notes})
    if len(sections) != 1:
        raise ValueError("prompts.md must hold exactly ONE section with one prompt; found %d"
                         % len(sections))
    return {"title": m.group(1).strip(), "intro": intro, "sections": sections}


def load(path=SOURCE):
    return parse(Path(path).read_text(encoding="utf-8"))


def inline(s):
    """HTML-escape, then render `code` spans."""
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", html.escape(s, quote=True))


def landing_html(doc=None):
    """The inner HTML of the landing section: head, instructions, one block per prompt."""
    doc = doc or load()
    out = ['<div class="wrap">',
           '<div class="section-head"><p class="eyebrow">AI assistant</p>',
           '<h2>Work with your AI assistant.</h2>',
           '<p class="lede">%s</p></div>' % inline(doc["intro"][0]),
           ]
    for extra in doc["intro"][1:]:
        out.append('<p class="prompt-note">%s</p>' % inline(extra))
    out.append('<div class="prompt-list">')
    for s in doc["sections"]:
        out.append('<div class="prompt-card"><h3>%s</h3>' % inline(s["heading"]))
        #  THE SENTENCE IN SIGHT, THE BUTTON UNDER IT (DEV.md 4c C580): the
        #  prompt is ONE sentence since C580, so nothing is folded away (C537
        #  folded a 250-word prompt); the copy reads the <pre>'s textContent.
        out.append('<pre class="prompt-text" id="prompt">%s</pre>'
                   % (html.escape(s["prompt"], quote=False)))
        out.append('<button type="button" class="button light prompt-copy" '
                   'data-copy="prompt">Copy the prompt for your AI</button>')
        #  THE MANUAL ITSELF, FOR AN ASSISTANT THAT CANNOT READ IT (C620, C621): a free assistant
        #  opens only addresses the user typed, cuts a fetched page at about 13 KB and a pasted
        #  message at about 30 KB.  The first conversation needs only start-here.md (under 12 KB);
        #  every other file has its own Copy button on the page /llm/ (bin/curate/llm_site.py).
        out.append('<button type="button" class="button light manual-copy" '
                   'data-src="/llm/start-here.md">Copy the manual too</button>')
        out.append('<p class="prompt-note">If your assistant says it cannot open or '
                   'finish the instructions, paste the manual into the conversation; if it later '
                   'asks for another file, every file has a Copy button on '
                   '<a class="text-link" href="/llm/">Manual for your assistant</a>.</p>')
        for n in s["notes"]:
            out.append('<p class="prompt-note">%s</p>' % inline(n))
        out.append('</div>')
    out.append('</div></div>')
    return "\n".join(out)


BEGIN, END = "<!--PROMPTS:BEGIN-->", "<!--PROMPTS:END-->"


def inject(page_text, doc=None):
    """The landing's HTML with the section between the markers (re)written from
    the home.  Refuses, by name, a page without exactly one marker pair -- the
    caller (bin/buildSite) must fail the build, never publish an empty section."""
    if page_text.count(BEGIN) != 1 or page_text.count(END) != 1:
        raise ValueError("prompts markers missing or duplicated in the landing")
    i, j = page_text.index(BEGIN) + len(BEGIN), page_text.index(END)
    return page_text[:i] + "\n" + landing_html(doc) + "\n" + page_text[j:]


def landing_prompts(page_text):
    """The prompt text(s) a built landing carries (read back, unescaped)."""
    return [html.unescape(m) for m in re.findall(
        r'<pre class="prompt-text" id="prompt">(.*?)</pre>', page_text, re.S)]


def render_ts(doc):
    return ("//  GENERATED by bin/curate/prompts_home.py from docs/ai/prompts.md.  DO NOT\n"
            "//  EDIT: edit docs/ai/prompts.md (the one home of the student prompts, DEV.md\n"
            "//  4c C252), then regenerate.  Read by the Help menu's prompts pop-out.\n\n"
            "export const PROMPTS = %s as const;\n" % json.dumps(doc, indent=2, ensure_ascii=False))


def main(argv):
    try:
        txt = render_ts(load())
    except (ValueError, OSError) as e:
        print("prompts_home: ERROR: %s" % e)
        return 1
    if "--landing" in argv:
        print(landing_html())
        return 0
    dest = ROOT / OUT_TS
    if "--check" in argv:
        if not dest.is_file() or dest.read_text(encoding="utf-8") != txt:
            print("prompts_home: STALE: %s differs from docs/ai/prompts.md -- run "
                  "bin/curate/prompts_home.py" % OUT_TS)
            return 1
        print("prompts_home: OK: %s is fresh" % OUT_TS)
        return 0
    dest.write_text(txt, encoding="utf-8")
    print("prompts_home: wrote %s" % OUT_TS)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
