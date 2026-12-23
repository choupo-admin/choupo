#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_lesson_internal_talk -- text a student reads talks about the subject,
not about how the project is run.

The architect read the chapters in a browser (2026-12-21) and found request
codes ("engine request E1"), backlog ids, slice names, the paths of our
scripts and "waits for a source read in hand" in the prose.  A student can do
nothing with any of them.

WHAT IS REFUSED, in every string, template literal and JSX text of
gui/src/ui/methods (and the drawn fields of lessonReferences.json):
  request    a design request code (E1, R9) beside "engine", "request"
  backlog    a backlog id (C715, C1012), "BACKLOG", "DEV.md"
  slice      a slice name (S2b, A2b, "slice S6")
  path       a path under bin/curate/, docs/design/ or docs/reviews/
  source     "read in hand", "waits for a source"
Zero debt is pinned.  A legitimate hit goes in ALLOWED with its reason; an
entry that matches nothing fails.

NOT CHECKED, said plainly: whether a sentence is clear or says something to a
student; engine keywords (HOLDS, VIOLATES, result keys), the words "golden"
and "page", and capitals for emphasis; comments, identifiers, strings with no
space (paths and ids used to load data), `fedBy`, the `verified` records of
the references; text built from data files (JSON tables, run logs, case
files); gui/ outside ui/methods; the guides.

Needs gui/node_modules/typescript (lesson_reader_strings.mjs).  --selftest
plants one probe of each kind in a private copy and requires it caught.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import lesson_scan as ls                                       # noqa: E402

LABEL = "check_lesson_internal_talk"
EXTRACTOR = os.path.join(HERE, "lesson_reader_strings.mjs")

RULES = {
    "request": r"\b[Rr]equests? [ER]\d+[a-z]?\b"
               r"|\b(?:[Ee]ngine|[Rr]equest|until)\b[^.]{0,60}?\b[ER]\d{1,2}[a-z]?\b"
               r"|\b[ER]\d{1,2}[a-z]?\b[^.]{0,30}?\b(?:[Ee]ngine|[Rr]equest)",
    "backlog": r"\bC\d{3,4}\b|\bBACKLOG\b|\bDEV\.md\b",
    "slice": r"\b(?:[Ss]lices? [A-Z]?\d\w?|S\d[a-z]\d?|A\d[a-z])\b",
    "path": r"bin/curate|docs/design/|docs/reviews",
    "source": r"read in hand|waits? for (?:a|the) source",
}
RULES = {k: re.compile(v) for k, v in RULES.items()}

#  SVG path data ("M40 30 C200 ...") is drawing, not text.
SVG_PATH = re.compile(r"[\sMLHVCSQTAZmlhvcsqtaz0-9.,\-{}]+")

#  (file under ui/methods, the matched text, a fragment of the string, why a student may read it)
ALLOWED = [
    ('HowManyPhasesCertificateFigures.tsx', 'C550', 'stabilityCertificate (C550 S2b2)',
     'the heading the engine writes in its log, used to cut the log apart; never drawn'),
    ('HowManyPhasesCertificateFigures.tsx', 'S2b2', 'stabilityCertificate (C550 S2b2)',
     'the same log heading'),
    ('bundLesson.ts', 'C736', 'CIRIA C736',
     'the number of the CIRIA publication'),
    ('sinesPta.ts', 'C001', 'borrower C001',
     'the borrower code printed in the published audit the chapter quotes'),
    ('databaseToParametersLesson.ts', 'DEV.md', 'fitGrade clean;',
     'a line quoted word for word from a data record, comment included, which the chapter teaches to read'),
    ('databaseToParametersLesson.ts', 'C285', 'fitGrade clean;',
     'a line quoted word for word from a data record, comment included, which the chapter teaches to read'),
    ('databaseToParametersLesson.ts', 'C286', 'fitGrade clean;',
     'a line quoted word for word from a data record, comment included, which the chapter teaches to read'),
    ('databaseToParametersLesson.ts', 'DEV.md', 'fitGradeBasis inSample;',
     'a line quoted word for word from a data record, comment included, which the chapter teaches to read'),
    ('databaseToParametersLesson.ts', 'C300', 'fitGradeBasis inSample;',
     'a line quoted word for word from a data record, comment included, which the chapter teaches to read'),
    ('databaseToParametersLesson.ts', 'bin/curate', 'bin/curate/',
     'the chapter is about how the parameter records are produced; these are the scripts a reader can open'),
    ('databaseToParametersLesson.ts', 'docs/design/', 'docs/design/',
     'the chapter is about how the parameter records are produced and names the note that says why'),
    ('dataSourcesLesson.ts', 'bin/curate', 'check_source_licence.py',
     'the chapter is about where the data come from; this is the check that enforces it'),
    ('openMolecularToolsLesson.ts', 'bin/curate', 'bin/curate/',
     'the chapter is about open tools and the scripts a student project would extend'),
]


def strings(root):
    out = subprocess.run(["node", EXTRACTOR, root], capture_output=True, text=True)
    if out.returncode:
        raise SystemExit("%s: cannot read the lesson text:\n%s" % (LABEL, out.stderr[-2000:]))
    return json.loads(out.stdout)


def evaluate(root, allowed=None):
    allowed = ALLOWED if allowed is None else allowed
    bad, used, nread = [], set(), 0
    for rel, line, text in strings(root):
        if " " not in text.strip() or SVG_PATH.fullmatch(text):
            continue
        nread += 1
        flat = " ".join(text.split())
        for kind, rx in RULES.items():
            for m in rx.finditer(flat):
                ok = [i for i, (f, hit, frag, _why) in enumerate(allowed)
                      if f == rel and hit in m.group(0) and frag in flat]
                if ok:
                    used.update(ok)
                    continue
                bad.append("%s:%d %s %r in: ...%s..." % (
                    rel, line, kind, m.group(0), flat[max(0, m.start() - 60):m.end() + 40]))
    for i, (f, hit, _frag, _why) in enumerate(allowed):
        if i not in used:
            bad.append("ALLOWED %s %r matches nothing -- remove the entry" % (f, hit))
    return bad, nread, len(used)


PROBES = {
    "request": "A steam turbine waits for the engine (engine request E1).",
    "backlog": "The second-order check at the final point is item C653.",
    "slice": "The page draws no curve for that one yet, slice S6.",
    "path": "Recorded by bin/curate/c1004_stage_runs.py from native runs.",
    "source": "The textbook name of this ratio waits for a source read in hand.",
}


def selftest():
    """One probe of each kind, planted in a private copy of the lesson sources."""
    fails = 0
    with tempfile.TemporaryDirectory(prefix="talk_") as td:
        ls.private_root(ROOT, td, copied=(ls.METHODS,))
        base = set(evaluate(td)[0])
        if base:
            print("selftest: baseline not green: %s" % sorted(base)[0])
            return 1
        probe_file = os.path.join(td, ls.METHODS, "zzProbeLesson.tsx")
        for kind, sentence in sorted(PROBES.items()):
            for form, body in (("string", "export const x = %s;\n" % json.dumps(sentence)),
                               ("jsx", "export const X = () => <p>%s</p>;\n" % sentence)):
                with open(probe_file, "w", encoding="utf-8") as f:
                    f.write("// comment: engine request E1, C653, bin/curate/x.py\n" + body)
                found = evaluate(td)[0]
                ok = any((" %s " % kind) in b and "zzProbeLesson" in b for b in found)
                ok = ok and not any("zzProbeLesson.tsx:1 " in b for b in found)
                print("selftest %-8s %-6s %s" % (kind, form, "caught" if ok else "NOT CAUGHT"))
                fails += 0 if ok else 1
        os.remove(probe_file)
        stale = evaluate(td, ALLOWED + [("nowhere.ts", "C999", "x", "probe")])[0]
        ok = any("matches nothing" in b for b in stale)
        print("selftest %-15s %s" % ("stale allow", "caught" if ok else "NOT CAUGHT"))
        fails += 0 if ok else 1
    return 1 if fails else 0


def main(argv=None):
    args = argv if argv is not None else sys.argv[1:]
    if args and args[0] == "--selftest":
        return selftest()
    bad, nread, nused = evaluate(args[0] if args else ROOT)
    if bad:
        for b in bad:
            print("  " + b)
        print("%s: FAILED (%d finding(s))" % (LABEL, len(bad)))
        return 1
    print("%s: OK %d pieces of reader text, no request code, backlog id, slice name, script "
          "path or 'waits for a source' (%d allowed with a reason).  NOT checked: clarity, "
          "engine keywords, 'golden' and 'page', comments, fedBy, text loaded from data files, "
          "the guides." % (LABEL, nread, nused))
    return 0


if __name__ == "__main__":
    sys.exit(main())
