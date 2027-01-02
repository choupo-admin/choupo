#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""reach -- what a diff REACHES: the cases, gates, GUI and sweep it can move.

Moved out of bin/integrate (C609 slice 1, no behaviour change) so that
bin/curate/check_reach.py can run the same function on synthetic diffs of one
tree.  bin/integrate imports it and passes its own `git` and `curate_module`;
the defaults here read the tree they are given.  The rules are described in
docs/developerGuide.tex (section on bin/integrate) and
docs/design/integrating-a-branch-is-mechanical.md.
"""
import ast
import importlib.util
import io
import json
import re
import subprocess
import sys
import tokenize
import warnings
from pathlib import Path

#  Past this many cases a "targeted" run is the sweep in all but name, and the
#  sweep needs a written reason and Vítor's authorisation (CLAUDE.md 0.4).
MAX_CASES = 150
#  Parameter families a case reaches only by naming the model (C698).  Empty
#  since 2026-12-23: its two families (the retired per-ion models) left the
#  standards with their models.
MODEL_SELECTED_FAMILIES = {}


def code_text(src: str) -> str:
    """A Python source with its COMMENTS and its DOCSTRINGS (and every other
    bare string-expression statement) removed: the text that can read a file.
    String literals used in code -- a path, an argv, a message -- stay.
    Measured 2026-12-09 (audit of reach): a two-line DEV.md + BACKLOG.tsv diff
    reached 213 gates, 187 of them only because a comment or docstring cites
    "DEV.md 4c"; six read it.  A source that does not parse or tokenize is
    returned WHOLE (generous: a missed reader costs more than a spare gate)."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")      # a gate's `"\s"`, not ours
            tree = ast.parse(src)
    except (SyntaxError, ValueError):
        return src
    bare = {(n.lineno, n.col_offset) for n in ast.walk(tree)
            if isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant)
            and isinstance(n.value.value, str)}
    out = []
    try:
        for t in tokenize.generate_tokens(io.StringIO(src).readline):
            if t.type == tokenize.COMMENT:
                continue
            if t.type == tokenize.STRING and t.start in bare:
                continue
            out.append(t.string)
    except (tokenize.TokenError, SyntaxError):
        return src
    return " ".join(out)


def path_literals(src: str) -> str:
    """The string literals of a Python source that can NAME A PATH: every
    non-docstring str constant (an f-string's literal parts included) with no
    whitespace in it, one per line.  `ROOT / "DEV.md"`, `open("BACKLOG.tsv")`,
    `f"{root}/DEV.md"` and `("DEV.md", "CLAUDE.md")` keep theirs; a message
    ("... see DEV.md 4c C123") does not (2026-12-09: after code_text, DEV.md
    still reached 24 gates, about 18 of them through such messages).  A source
    that does not parse is returned WHOLE (generous)."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            tree = ast.parse(src)
    except (SyntaxError, ValueError):
        return src
    bare = {id(n.value) for n in ast.walk(tree)
            if isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant)}
    return "\n".join(n.value for n in ast.walk(tree)
                     if isinstance(n, ast.Constant) and isinstance(n.value, str)
                     and id(n) not in bare and n.value
                     and not re.search(r"\s", n.value))


#  Files a gate reads only by OPENING a path: their name counts in a gate's
#  source only as a path literal (path_literals), never in a message.  Code
#  (.py, C++) keeps the code_text rule: it is imported, included or run.
TEXT_SUFFIXES = {".md", ".tsv", ".txt", ".tex", ".json", ".cff", ".yml",
                 ".yaml", ".toml", ".csv", ".bib"}

_GATE_EXEC = re.compile(r'gate_exec "\$ROOT/bin/curate/(check_\w+)\.py"|'
                        r'nightly_defer (check_\w+)')
_OPENS = re.compile(r"^\s*(if|for|while|until|case)\b|\{\s*$")
_CLOSES = re.compile(r"^\s*(fi|done|esac)\b|^\s*\}")


def runtests_blocks(text: str):
    """bin/runTests cut into PARAGRAPHS (runs of non-blank lines) -> a list of
    (first, last, gates): `gates` is the set of gate stems a paragraph RUNS
    when it is a self-contained per-gate block -- its first code line names
    the gate (`if gate_exec "$ROOT/bin/curate/check_X.py"` or `if
    nightly_defer check_X`) and its if/for/case/{ open and close inside it --
    else None (SHARED: a function, the comparator, a loop over gates, a mode
    switch, a block whose first line opens a wrapper).  Measured 2026-12-09:
    358 of 384 paragraphs that run a named gate are per-gate blocks; the 26
    others are SHARED, which is the generous side."""
    lines = text.split("\n")
    out, start = [], None
    for i, ln in enumerate(lines + [""], 1):
        if ln.strip() and start is None:
            start = i
        elif not ln.strip() and start is not None:
            body = lines[start - 1:i - 1]
            code = [b for b in body if not b.lstrip().startswith("#")]
            gates = {g for b in body for m in _GATE_EXEC.finditer(b)
                     for g in m.groups() if g}
            bal = sum(len(_OPENS.findall(b)) - len(_CLOSES.findall(b))
                      for b in code)
            own = bool(gates) and bal == 0 and code and \
                re.match(r"\s*if\s", code[0]) and \
                any(g in code[0] for g in gates)
            out.append((start, i - 1, gates if own else None))
            start = None
    return out


def runtests_reach(root: Path, base: str, head: str, git):
    """-> (gates, shared) for a diff of bin/runTests, from `git diff -U0`:
    `gates` the stems of the per-gate blocks its changed lines fall in;
    `shared` True when a changed line falls OUTSIDE every per-gate block (or
    on a blank line between two blocks, or the diff cannot be read: the
    generous answer).  Hunk ranges are in the NEW file; a pure deletion
    (`+n,0`) touches lines n and n+1."""
    out = git(root, "diff", "-U0", base, head, "--", "bin/runTests",
              check=False)
    hunks = [(int(m.group(1)), int(m.group(2) or 1)) for m in
             re.finditer(r"^@@ -\S+ \+(\d+)(?:,(\d+))? @@", out or "", re.M)]
    if not hunks:
        return set(), True
    try:
        text = git(root, "show", f"{head}:bin/runTests", check=False)
    except Exception:
        text = None
    if not text:
        return set(), True
    blocks = runtests_blocks(text)
    touched = set()
    for a, n in hunks:
        touched |= set(range(a, a + n)) if n else {a, a + 1}
    gates, shared = set(), False
    for ln in sorted(touched):
        hit = [b for b in blocks if b[0] <= ln <= b[1]]
        if not hit:                       # a blank line: both neighbours
            hit = [b for b in blocks if b[1] == ln - 1 or b[0] == ln + 1]
            if not hit:
                shared = True
        for b in hit:
            if b[2] is None:
                shared = True
            else:
                gates |= b[2]
    return gates, shared


def _git(cwd, *args, env=None, check=True):
    p = subprocess.run(["git", "-C", str(cwd)] + list(args), env=env,
                       capture_output=True, text=True)
    return p.stdout.strip() if p.returncode == 0 else None


def _curate_module(wt: Path, stem: str):
    p = Path(wt) / "bin" / "curate" / f"{stem}.py"
    spec = importlib.util.spec_from_file_location(f"reach_{stem}", str(p))
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(p.parent))
    try:
        spec.loader.exec_module(mod)
    finally:
        sys.path.pop(0)
    return mod


def case_of(root: Path, rel: str):
    p = (root / rel).parent
    while p != root and p != p.parent:
        if (p / "system" / "controlDict").is_file():
            return p.relative_to(root).as_posix()
        p = p.parent
    return None


def changed_lines_move(root: Path, base: str, rel: str, git=_git,
                       head: str = "HEAD") -> bool:
    """True when a hunk of `rel` adds and removes a different number of
    lines -- every line after it then answers to a different number."""
    out = git(root, "diff", "-U0", base, head, "--", rel, check=False) or ""
    for m in re.finditer(r"^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@", out, re.M):
        if int(m.group(1) or 1) != int(m.group(2) or 1):
            return True
    return False


class CaseTexts:
    """Every case's own dict text (system/ and constant/, RECURSIVELY -- a
    nested sector case's files and `constant/parameters/` records count), read
    once -- the scan behind a factory key and behind a data record's name.
    Two views: `raw` (every byte, as before) and `stripped` (comments removed
    where the engine's tokenizer sees one, `suite_reuse.normalise_dictionary`,
    dictionary files only; tables and prose stay raw).  Generous by design:
    presence is evidence, absence weak, exactly as case_manifest.py says of
    its own scan."""

    NOT_DICT = {".csv", ".tsv", ".txt", ".json", ".py", ".md", ".cho",
                ".dossier", ".gitignore"}

    def __init__(self, root: Path, cases, normalise=None):
        self.raw, self._files, self._stripped = {}, {}, {}
        self._tokens = None
        self.normalise = normalise
        for c in cases:
            fs = []
            for sub in ("system", "constant"):
                d = root / c / sub
                if not d.is_dir():
                    continue
                for f in sorted(d.rglob("*")):
                    if f.is_file() and f.stat().st_size < 400_000:
                        fs.append((f.suffix.lower(),
                                   f.read_text(errors="ignore")))
            self._files[c] = fs
            self.raw[c] = "\n".join(t for _, t in fs)

    @property
    def texts(self):                       # the old name: the raw view
        return self.raw

    def stripped(self, c):
        """Comments removed per dictionary file, computed on demand (the
        tokenizer-faithful pass is slow; only a case whose raw text names the
        word needs it)."""
        if c not in self._stripped:
            parts = []
            for ext, t in self._files[c]:
                if self.normalise and ext not in self.NOT_DICT:
                    try:
                        t = self.normalise(t)
                    except Exception:
                        pass
                parts.append(t)
            self._stripped[c] = "\n".join(parts)
        return self._stripped[c]

    def _having(self, word):
        """The cases whose raw text holds `word` between word boundaries, from one
        index of every token: the same answer as the pattern, for a diff of
        thousands of records.  Only for a word made of word characters."""
        if self._tokens is None:
            self._tokens = {}
            for c, t in self.raw.items():
                for w in set(re.findall(r"\w+", t)):
                    self._tokens.setdefault(w, set()).add(c)
        return self._tokens.get(word, set())

    def naming(self, *words, stripped=False):
        if words and not stripped and all(re.fullmatch(r"\w+", w) for w in words):
            return set.intersection(*(self._having(w) for w in words))
        pats = [re.compile(r"\b" + re.escape(w) + r"\b") for w in words]
        out = {c for c, t in self.raw.items() if all(p.search(t) for p in pats)}
        if stripped:
            out = {c for c in out
                   if all(p.search(self.stripped(c)) for p in pats)}
        return out


def reach(root: Path, base: str, files, git=None, curate_module=None,
          max_cases=MAX_CASES, head="HEAD", existence=None):
    """-> dict(cases, gates, scoped_gates, gui, fast, full, why).

    `existence`: the files of the diff ADDED, DELETED or RENAMED (None: all,
    generous); an edited file does not reach a walk a gate only lists
    (gate_scan_roots SCAN_LISTS).

    `git` and `curate_module` are bin/integrate's own (the merged tree's
    module when it has one); the defaults serve a caller with no merge
    (bin/curate/check_reach.py reads one tree)."""
    git = git or _git
    curate_module = curate_module or _curate_module

    def in_head(rel):
        #  a path of the diff's own head commit, though this checkout lacks it
        return git(root, "cat-file", "-e", f"{head}:{rel}", check=False) \
            is not None if head else False

    def case_here(f):
        """The case directory a changed file sits in: on disk, or -- when the
        planning checkout predates the diff (a NEW case: `--plan` read from an
        older tree said "cases (0)", 2026-12-18) -- in the head commit's tree."""
        c = case_of(root, f)
        if c:
            return c
        p = Path(f).parent
        while str(p) not in (".", ""):
            if in_head(f"{p.as_posix()}/system/controlDict"):
                return p.as_posix()
            p = p.parent
        return None
    cm = json.loads((root / "generated" / "codeMap.json").read_text())
    man = json.loads((root / "generated" / "caseManifest.json").read_text())
    registries = set(cm["factories"])
    keys_of_type = {}
    for reg_file, es in cm["factories"].items():
        for e in es:
            keys_of_type.setdefault(e["type"], set()).add(e["key"])
    header_classes = {}
    for cls, hs in cm["classes"].items():
        for h in hs:
            header_classes.setdefault(h, set()).add(cls)
    index = {}
    for idx in man["indices"].values():
        for k, cs in idx.items():
            index.setdefault(k, set()).update(cs)
    all_cases = list(man["cases"])
    texts = None

    def case_texts():
        nonlocal texts
        if texts is None:
            try:
                norm = curate_module(root, "suite_reuse").normalise_dictionary
            except Exception:
                norm = None
            texts = CaseTexts(root, all_cases, norm)
        return texts

    def cases_for_key(k):
        #  C609 slice 2: the index is no longer trusted ALONE (it was blind to a
        #  type written after other text on its line, and to a key spelled
        #  only in a nested file).  A key the index carries: index UNION the
        #  comment-stripped text that names it.  A key it does not carry: the
        #  raw text, as before (narrowing to the stripped view waits for the
        #  slice that removes MAX_CASES).
        if k in index:
            return set(index[k]) | case_texts().naming(k, stripped=True)
        return case_texts().naming(k)

    def keys_of_tu(tu):
        stem = tu[:-len(".cpp")] if tu.endswith(".cpp") else tu[:-2]
        ks = set()
        for cls in header_classes.get(stem + ".H", ()):
            ks |= keys_of_type.get(cls, set())
            if cls in index:
                ks.add(cls)
            lc = cls[:1].lower() + cls[1:]
            if lc in index:
                ks.add(lc)
        return ks

    cases, gui, fast, full, why = set(), [], [], [], []
    pins = None
    lesson_text = None
    for f in files:
        p = Path(f)
        if f.startswith("tutorials/"):
            c = case_here(f)
            if c:
                cases.add(c)
        elif f.startswith("gui/"):
            gui.append(f)
        elif f in ("Makefile",) or f.startswith("make/"):
            fast.append(f"{f} (the build system)")
        elif f.startswith("src/"):
            if not (root / f).exists():
                full.append(f"{f} was DELETED -- its reach cannot be read "
                            "from a map of the tree it left")
                continue
            if f in registries:
                fast.append(f"{f} (a factory registration)")
                continue
            if re.match(r"src/applications/[^/]+/main\.cpp$", f):
                full.append(f"{f} is a binary's main: it reaches every case "
                            "of that binary")
                continue
            if f.endswith(".cpp"):
                own = keys_of_tu(f)
                hdr = f[:-4] + ".H"
                tus = [t for t in cm["includesReverse"].get(hdr, [])
                       if t not in registries and t != f]
                ks = set(own)
                orphans = []
                for t in tus:
                    k2 = keys_of_tu(t)
                    ks |= k2
                    if not k2:
                        orphans.append(t)
                if not own and orphans:
                    full.append(f"{f} registers no type, and its header is "
                                f"included by {orphans[0]}"
                                + (f" (+{len(orphans) - 1} more)"
                                   if len(orphans) > 1 else "")
                                + ", which registers none either -- a shared "
                                "path")
                    continue
                if not ks:
                    full.append(f"{f} registers no type and no TU that "
                                "registers one includes its header -- its "
                                "reach cannot be attributed")
                    continue
            else:          # a header: every TU that includes it is reached
                tus = [t for t in cm["includesReverse"].get(f, [])
                       if t not in registries]
                ks, orphans = set(), []
                for t in tus:
                    k2 = keys_of_tu(t)
                    ks |= k2
                    if not k2:
                        orphans.append(t)
                if orphans:
                    full.append(f"{f} is included by {orphans[0]}"
                                + (f" (+{len(orphans) - 1} more)"
                                   if len(orphans) > 1 else "")
                                + ", which registers no type -- a shared path")
                    continue
            for k in sorted(ks):
                got = cases_for_key(k)
                cases |= got
                why.append(f"{f} -> `{k}` -> {len(got)} case(s)")
            #  A lesson that cites this file by file:line moves with it.
            if lesson_text is None:
                lesson_text = "\n".join(
                    q.read_text(errors="ignore")
                    for d in ("gui/src", "gui/tests")
                    for q in (root / d).rglob("*.ts*") if q.is_file())
            if re.search(re.escape(p.name) + r":\d", lesson_text) and \
                    changed_lines_move(root, base, f, git, head):
                gui.append(f"{f} (cited by file:line in gui/, and lines "
                           "moved)")
        elif f.startswith("data/standards/") and f.endswith(".dat"):
            #  C413: the cases that REFERENCE the catalogue name what they read in
            #  their manifests (`pins`), so the reach of an edit to this record is
            #  EXACT for them -- a grep, not a guess from the file's name.  The
            #  name heuristic below still serves the cases that are sealed.
            try:
                if "case_records" not in sys.modules:
                    _sp = importlib.util.spec_from_file_location(
                        "case_records", str(root / "bin" / "curate" / "case_records.py"))
                    _m = importlib.util.module_from_spec(_sp)
                    _sp.loader.exec_module(_m)
                    sys.modules["case_records"] = _m
                records = sys.modules["case_records"]
                sub = f[len("data/standards/"):]
                if "-" in p.stem:          # a pair: the relevant-set rule reads the cases' dicts
                    pinned = records.cases_pinning(root, sub)
                else:
                    if pins is None:
                        pins = records.pin_index(root)
                    pinned = pins.get(sub, [])
            except Exception:
                pinned = []
            if pinned:
                cases |= set(pinned)
                why.append(f"{f} -> {len(pinned)} case(s) PIN it (manifest "
                           "`pins`: exact reach)")
            words = [w for w in p.stem.split("-") if w]
            #  C698: a parameter family that a case selects by MODEL name is
            #  read only by the cases naming that model.  Its ion records are
            #  named like ions (K.dat, Cl.dat), so the name alone would count
            #  every aqueous case and call a shared record a full sweep.
            rel_family = f.split("/")[3] if \
                f.startswith("data/standards/parameters/") and \
                f.count("/") >= 4 else ""
            model_word = MODEL_SELECTED_FAMILIES.get(rel_family)
            if model_word:
                words.append(model_word)
            got = case_texts().naming(*words)
            if len(got) > max_cases:
                full.append(f"{f} is named by {len(got)} cases (> "
                            f"{max_cases}): a shared record")
            else:
                cases |= got
                why.append(f"{f} -> {len(got)} case(s) naming "
                           f"{' + '.join(words)}")
        elif f.startswith("data/curation/") and \
                case_here(f) is not None:
            #  A curation case (a fit or a check run beside the catalogue) is
            #  self-contained: its files are read by that case and by the gates
            #  that name data/curation, never by the catalogue's other cases.
            #  The record it proposes lives in data/standards and has its own
            #  reach above (C696 S2b-1R: eight files under one fit case had
            #  called the full sweep).
            c = case_here(f)
            cases.add(c)
            why.append(f"{f} -> its own curation case {c}")
        elif f.startswith("data/"):
            full.append(f"{f}: a catalogue-level file, read by every case "
                        "that loads the catalogue")
    if len(cases) > max_cases:
        full.append(f"the diff reaches {len(cases)} cases (> {max_cases}): "
                    "past that the targeted run is the sweep in all but name")
    cases = sorted(c for c in cases if (root / c / "system" /
                                       "controlDict").is_file()
                   or in_head(f"{c}/system/controlDict"))

    #  GATES: every gate whose CODE (comments and docstrings stripped, see
    #  code_text) names a touched file -- by path, file name, or stem (a C++
    #  unit of src/, a .py module of bin/curate).  Deliberately generous:
    #  a wrongly included gate costs seconds, a wrongly excluded one a
    #  regression nobody sees (the bin/runTests --gui reasoning).
    #  A FILE NAME names a file only when no other tracked file shares it:
    #  `expected`, `controlDict` or `README.md` would reach every gate that
    #  runs any case (measured on the C119 branch: 141 gates, almost all
    #  through `expected`).  A tutorial file is named by its CASE instead.
    names = {}
    for t in (git(root, "ls-files") or "").split("\n"):
        n = t.rsplit("/", 1)[-1]
        names[n] = names.get(n, 0) + 1
    tokens, path_only, case_only = {}, {}, {}
    for f in files:
        p = Path(f)
        t = {f}
        #  ...and is not an English word: an extensionless all-lowercase name
        #  (`integrate`) matches prose, not references to the file.
        plainword = "." not in p.name and p.name.isalpha() and \
            p.name.islower()
        if names.get(p.name, 0) <= 1 and not f.startswith("tutorials/") \
                and not plainword:
            t.add(p.name)
        #  A STEM names a C++ unit of src/ (a class: `DistillationColumn`)
        #  or a bin/curate MODULE (an import: `gate_scan_roots`) -- never a
        #  data or doc file under bin/curate/ (`nanofiltran/reference.tsv`
        #  reached 104 gates through the word "reference", 2026-12-09).
        if ((f.startswith("src/") and p.suffix in (".H", ".cpp", ".C",
                                                   ".h", ".hpp")) or
                (f.startswith("bin/curate/") and p.suffix == ".py")) and \
                len(p.stem) >= 6:
            t.add(p.stem)
        #  A file in a bin/curate SUBDIRECTORY (`nanofiltran/reference.tsv`)
        #  is read by that directory's scripts, which a gate runs by a path
        #  through the directory (check_postprocessing runs
        #  nanofiltran/export_case.py, which reads reference.tsv and is named
        #  in no scan root): the directory's name stands for the file.
        parts = f.split("/")
        if f.startswith("bin/curate/") and len(parts) > 3:
            t.add(parts[2])
        if f.startswith("tutorials/"):
            c = case_here(f)
            if c:
                t.add(Path(c).name)
        tokens[f] = t
        #  A CASE is named by a gate that OPENS it: its directory name as a
        #  path literal, alone or as a path segment (`"flash01_x"`,
        #  `ROOT / "tutorials/steady/flash/flash01_x"`); a message or a
        #  docstring that cites it runs nothing (C660).
        if f.startswith("tutorials/") and case_here(f):
            case_only[f] = {Path(case_here(f)).name}
        #  A text file (TEXT_SUFFIXES) and bin/runTests are named by their
        #  path and file name only where a gate OPENS them: a path literal
        #  that IS the token or ends in `/<token>` (path_literals).
        if p.suffix in TEXT_SUFFIXES or f == "bin/runTests":
            path_only[f] = {f, p.name} & t
    #  bin/runTests (11k lines) is read by most gates only through their OWN
    #  block: the per-gate block a hunk falls in reaches that gate; a hunk in
    #  a SHARED part (runtests_blocks) keeps the old rule, every gate whose
    #  code names runTests.  Measured 2026-12-09: any runTests edit reached 30
    #  gates (19 by name alone: check_batch_dryer, check_cooling_tower ...).
    rt_gates, rt_shared = set(), True
    if "bin/runTests" in files:
        rt_gates, rt_shared = runtests_reach(root, base, head, git)
        if rt_shared:
            path_only.pop("bin/runTests", None)
        else:
            why.append("bin/runTests: every changed line is inside a per-gate "
                       f"block ({', '.join(sorted(rt_gates))}); its other "
                       "readers are the gates that open it by path")
    #  Which gates `runTests --scope` itself runs is read from runTests (its
    #  `for fg in ...` loop), never listed here: a second list would drift.
    rt = (root / "bin" / "runTests").read_text(errors="ignore")
    m = re.search(r"for fg in ((?:check_\w+\s*\\?\s*)+);\s*do", rt)
    in_scope_run = set(re.findall(r"check_\w+", m.group(1))) if m else set()
    pats = {t: re.compile(r"(?<![\w])" + re.escape(t) + r"(?![\w])")
            for ts in tokens.values() for t in ts}
    lpats = {t: re.compile(r"(?:^|/)" + re.escape(t) + r"$", re.M)
             for ts in path_only.values() for t in ts}
    lpats.update({t: re.compile(r"(?:^|/)" + re.escape(t) + r"(?:/|$)", re.M)
                  for ts in case_only.values() for t in ts})
    gates, scoped = {}, {}
    for g in sorted((root / "bin" / "curate").glob("check_*.py")):
        #  CODE only (code_text): a file named in a comment or a docstring is
        #  cited, not read.  As before, only the gate's OWN text is searched
        #  here; a helper's walk is seen by the scan roots below, and a
        #  helper's literal path is not seen (it never was).
        raw = g.read_text(errors="ignore")
        src = code_text(raw)
        lits = path_literals(raw) if (path_only or case_only) else ""
        #  Whole-token matches only: `integrate` must not reach a gate that
        #  says "integrates" (measured on this slice's own branch).
        #  `t in src` first: the pattern holds `t` literally, so it cannot
        #  match where `t` is absent, and a diff of 41 000 records spent two
        #  hours here (2026-12-31).
        hit = [f for f, ts in tokens.items()
               if any((t in lits and lpats[t].search(lits)
                       if t in path_only.get(f, ()) or t in case_only.get(f, ())
                       else t in src and pats[t].search(src)) for t in ts)]
        rel = g.relative_to(root).as_posix()
        if g.stem in rt_gates and "bin/runTests" not in hit:
            hit.append("bin/runTests (its own block)")
        if rel in files:
            hit.insert(0, rel)
        if not hit:
            continue
        #  A conservation gate `runTests --scope` runs judges CASES: it runs
        #  there, scoped to the pass -- unless the gate itself (or the cache
        #  module) changed, which reaches all of it.
        if g.stem in in_scope_run and rel not in files and \
                "bin/curate/suite_cache.py" not in files:
            scoped[g.stem] = hit
        else:
            gates[g.stem] = hit
    #  ...AND every gate whose SCAN ROOTS hold a touched file (C394, from the
    #  C398 (a)+(b) sweep: three of its four failed gates walk a tree by
    #  pattern and name no file -- check_std_includes walks src/,
    #  check_debt_registry globs bin/curate/check_*.py, check_origin_census
    #  data/standards/**/*.dat).  The roots are read from each gate's source
    #  by bin/curate/gate_scan_roots.py, the one home of that fact; a tutorial
    #  file reaches a root-walker only through its case's files, as above.
    gsr = curate_module(root, "gate_scan_roots")
    try:
        by_root = gsr.reached(files, root, existence)
    except TypeError:                 # a base tree's module without it
        by_root = gsr.reached(files, root)
    for stem, hits in sorted(by_root.items()):
        if stem in gates or stem in scoped:
            continue
        hit = [f"{f} (under {r})" for f, r in hits]
        if stem in in_scope_run and \
                "bin/curate/suite_cache.py" not in files:
            scoped[stem] = hit
        else:
            gates[stem] = hit
    #  THE NIGHTLY TIER (suite_lanes.txt `NIGHTLY` lines, the one list, read
    #  as runTests nightly_set reads it): a gate there does not run in any
    #  default mode, so the plan must not make this integration run it either
    #  (CLAUDE.md rule 4e(4): gates that test gates, or re-prove what did not
    #  change, belong to the nightly tier).  Measured 2026-11-28: a spurious
    #  reach (BACKLOG.tsv under a whole-tree walk; a gate's SOURCE naming
    #  check_golden_comparator.py) ran check_gate_selftest in all three
    #  integrations (about 3000 s) and the other three nightly gates once
    #  (1848 s).  EXCEPTION, because the reason a gate is nightly is that its
    #  subject "did not change": a nightly gate whose OWN source or whose
    #  bin/curate helper modules (non-check_*, the machinery it runs on) are
    #  in the diff stays in the plan, since that change is exactly what it
    #  judges.  What is dropped is PRINTED ("nightly, not run here").
    nightly = set()
    lanes = root / "bin" / "curate" / "suite_lanes.txt"
    if lanes.is_file():
        for ln in lanes.read_text(errors="ignore").splitlines():
            f = [x.strip() for x in ln.split("|")]
            if len(f) >= 3 and f[0] == "NIGHTLY":
                nightly.add(Path(f[2].split()[0]).stem)
    deferred = {}
    for stem in sorted(nightly):
        if stem not in gates and stem not in scoped:
            continue
        gp = root / "bin" / "curate" / f"{stem}.py"
        machinery = {f"bin/curate/{stem}.py"}
        if gp.is_file():
            #  ...helpers it names by path (check_gates_judge_tracked judges
            #  tracked_tree.py and imports nothing of it)
            for h in re.findall(r"bin/curate/([A-Za-z0-9_]+)\.py",
                                gp.read_text(errors="ignore")):
                if not h.startswith("check_"):
                    machinery.add(f"bin/curate/{h}.py")
            todo, seen = [gp], set()
            while todo:
                q = todo.pop()
                if q in seen:
                    continue
                seen.add(q)
                for n in gsr._module(q, root).imports():
                    if not n.startswith("check_"):
                        machinery.add(f"bin/curate/{n}.py")
                        todo.append(root / "bin" / "curate" / f"{n}.py")
        if machinery & set(files):
            continue            # its own subject moved: it stays
        deferred[stem] = gates.pop(stem, None) or scoped.pop(stem, None) or []
    gates = dict(sorted(gates.items()))
    #  ...AND the non-check gates (review SE-09): the `--check` arm of every
    #  generator generated_artefacts registers, reached through the scan
    #  roots of the script it runs and the files it owns.  bin/integrate's
    #  own regeneration step and `generated_artefacts --check` run them; the
    #  plan names them so a reader sees what the diff can move.
    generators = gsr.generators_reached(files, root)
    return dict(cases=cases, gates=gates, scoped_gates=scoped, gui=gui,
                generators=generators, nightly_deferred=deferred,
                fast=fast, full=full, why=why)
