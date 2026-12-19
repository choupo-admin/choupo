#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c722_notation_census -- a dated MEASUREMENT of the notation of the EduTools
glossaries, branch by branch (backlog C722, measurement step).

    python3 bin/curate/c722_notation_census.py [--out FILE]

It is NOT a generated artefact and no gate reads it; the report it writes is a
dated measurement (docs/audits/2026-12-19-c722-notation-census.md) that is
re-run by hand when the lessons move.  Nothing in the lessons is changed.

WHAT IT READS (text only, no engine, no node):
  * every `{ sym, means, unit }` entry of the lesson modules (`*Lesson.ts` and
    the `*Tool.tsx` that carry LessonStep steps), with its file:line;
  * the tool -> lesson-module pairing, derived from MethodsWorkspace.tsx the
    way gui/scripts/eduToolLessonsPlugin.ts derives it (the lazy imports and
    the lesson imports of each tool file);
  * the tool -> branch pairing from generated/eduToolsTree.json (the branches
    are the children of the root, in curriculum order);
  * the LaTeX tokeniser of bin/curate/check_lesson_symbols.py, imported, so a
    symbol is canonicalised exactly as the symbol gate canonicalises it.

THE RULE MEASURED (C722): a symbol may change meaning between domains, never
inside one.  So a symbol reused in two different branches is NOT counted; all
conflicts are inside one branch.  A module reached from tools of two branches
is counted in both.

PARSING LIMITS (also printed in the report): see LIMITS below.
"""
import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import check_lesson_symbols as cls                       # noqa: E402

ROOT = HERE.parent.parent
METHODS = ROOT / "gui" / "src" / "ui" / "methods"
WORKSPACE = ROOT / "gui" / "src" / "ui" / "MethodsWorkspace.tsx"
TREE = ROOT / "generated" / "eduToolsTree.json"
DEFAULT_OUT = ROOT / "docs" / "audits" / "2026-12-19-c722-notation-census.md"

LIMITS = [
    "Only entries written as `{ sym: ..., means: ..., unit: ... }` with string or String.raw literals are read; glossaries built by a helper function (`V(id, sym, means, unit)`, `LA_GLOSSARY`) or computed at run time are counted as `skipped` and not measured.",
    "The meaning of a symbol is compared by content words (parentheticals and stop-words dropped, Jaccard >= 0.5 or containment >= 0.8 = same meaning).  It is a heuristic: a context phrase can split one meaning in two (false positive) and two short meanings can merge (false negative).  The earlier measurement (docs/reviews/2026-12-15-c722-notation-measurement.md) put about half of its worst 30 at legitimate or false positives; this report therefore lists conflicts with module:line for a reader to judge, and ranks them, but does not count them as defects.",
    "A quantity is recognised from the `means` text by the QUANTITIES patterns below (about 25 quantities); a quantity the patterns do not name is only caught by the generic exact-meaning rule.",
    "Units are compared after normalisation (J/(mol K) = J/mol/K = J mol-1 K-1; superscripts folded).  Prefix-only differences (J/mol vs kJ/mol) are reported as unit differences because a student meets them as such; '-', 'dimensionless' and an empty unit are one.",
    "A tool drawn by a function inside MethodsWorkspace.tsx is paired through the lesson identifiers its body uses (the plugin's rule).  A lesson module no tool imports is reported as unplaced and left out of every branch.",
    "Sign conventions are read only from `means` texts that name a heat, duty, work or power and contain a direction phrase; a convention stated in a step's body prose is not read.",
    "Reference states are read from `means` texts only (pattern list REFSTATES); a state fixed by a body paragraph or an equation is not seen.",
]

# ---------------------------------------------------------------------------
#  Quantities: id -> (regex on lowercased means, label)
QUANTITIES = [
    ("gas-constant", r"\bgas constant\b|universal gas", "gas constant"),
    ("loading", r"\b(amount|quantity) adsorbed\b|adsorbed (amount|loading|phase|quantity)|\bloading\b|\buptake\b|solid[- ]phase (concentration|loading)|adsorbate (concentration|loading)", "adsorbed loading"),
    ("concentration", r"^(the )?(molar |mass |bulk |inlet |outlet |feed |liquid |solute |fluid[- ]phase |equilibrium |initial |gas )*concentration\b", "concentration"),
    ("mole-fraction", r"\bmole fraction\b", "mole fraction"),
    ("mass-fraction", r"\bmass fraction\b", "mass fraction"),
    ("temperature", r"^(the )?(absolute )?temperature\b", "temperature"),
    ("pressure", r"^(the )?(total |absolute |system |operating )?pressure\b", "pressure"),
    ("heat", r"^(the )?(net |total )?(rate of )?(heat|thermal) (duty|flow|transfer rate|added|removed|input|supplied|rejected|exchanged|load|power|rate)\b|^(the )?(heat )?duty\b|^(the )?heat\b(?![- ](of|capacity|transfer|exchanger|exchange|loss))", "heat / duty"),
    ("work", r"\bshaft work\b|^(the )?(net )?(shaft )?work\b|\bpower (input|supplied|consumed|required|of the)\b|^(the )?(shaft )?power\b", "work / power"),
    ("enthalpy", r"^(the )?(specific |molar |mass |total |liquid |vapou?r |gas )*enthalpy\b", "enthalpy"),
    ("entropy", r"^(the )?(specific |molar |mass |total |liquid |vapou?r |gas )*entropy\b", "entropy"),
    ("heat-capacity", r"^(the )?(molar |specific |mass |isobaric |liquid |gas |vapou?r )*(heat capacity|specific heat)\b", "heat capacity"),
    ("molar-flow", r"molar flow|mole flow|flow of moles|molar flowrate|molar flow rate", "molar flow"),
    ("mass-flow", r"mass flow|mass flowrate", "mass flow"),
    ("volume-flow", r"volumetric flow|volume flow|volumetric flowrate", "volumetric flow"),
    ("time", r"^(the )?(elapsed |residence |contact )?time\b", "time"),
    ("volume", r"^(the )?(total |liquid |vessel |bed )?volume\b", "volume"),
    ("molar-mass", r"molar mass|molecular (weight|mass)", "molar mass"),
    ("density", r"^(the )?(mass |liquid |gas |bulk |fluid |solid |molar )*density\b", "density"),
    ("viscosity", r"^(the )?(dynamic |absolute |liquid |gas )*viscosity\b", "dynamic viscosity"),
    ("diffusivity", r"diffusivity|diffusion coefficient", "diffusivity"),
    ("mass-transfer-coeff", r"mass[- ]transfer coefficient", "mass-transfer coefficient"),
    ("heat-transfer-coeff", r"heat[- ]transfer coefficient", "heat-transfer coefficient"),
    ("rate-constant", r"rate constant", "rate constant"),
    ("activation-energy", r"activation energy", "activation energy"),
    ("conversion", r"^(the )?(fractional )?conversion\b", "conversion"),
    ("efficiency", r"\befficiency\b", "efficiency"),
    ("gibbs", r"gibbs (free )?energy|gibbs energy", "Gibbs energy"),
    ("cost", r"\bcost\b|\bcapex\b|\bopex\b", "cost"),
]
QPAT = [(i, re.compile(p), lab) for i, p, lab in QUANTITIES]

REFSTATES = [
    ("25 C / 298.15 K", r"25\s*(°|º|deg)?\s*c\b|298(\.15)?\s*k\b"),
    ("1 bar / 1 atm / 101 325 Pa", r"\b1\s*bar\b|\b1\s*atm\b|101[ ,]?325|1\.01325"),
    ("ideal gas", r"ideal[- ]gas"),
    ("pure liquid", r"pure[- ]liquid|pure[- ]component liquid"),
    ("infinite dilution", r"infinite dilution|infinitely dilute"),
    ("molality 1 mol/kg", r"1\s*mol\s*/\s*kg|unit molality|molal standard"),
    ("standard state", r"standard state|standard-state"),
    ("reference state / datum", r"reference state|\bdatum\b|reference (temperature|pressure|condition)"),
    ("elements / formation", r"elements in their|of formation|formation from"),
    ("triple point / 0 C", r"triple point|\b0\s*(°|º)\s*c\b|273\.15\s*k"),
]
RPAT = [(n, re.compile(p, re.I)) for n, p in REFSTATES]

SIGNPAT = re.compile(
    r"(into|to) the (system|control volume|fluid|stream|vessel|column|reactor)|"
    r"(out of|from) the (system|control volume)|positive (when|if|into|out|for|means)|"
    r"negative (when|if|into|out|for|means)|\bpositive\b|\bnegative\b|"
    r"\b(removed|rejected|released|absorbed|supplied|added|delivered|done (on|by))\b|"
    r"(by|on) the (system|fluid|gas|surroundings)|\bexothermic\b|\bendothermic\b", re.I)
IN_PAT = re.compile(r"into the|to the (system|fluid|stream|control)|added|supplied|absorbed|delivered|done on|on the (system|fluid|gas)|positive (when|if|for|into) (heat )?(is |flows? )?(in|into|added|absorb)|endothermic", re.I)
OUT_PAT = re.compile(r"out of the|from the (system|control)|removed|rejected|released|done by|by the (system|fluid|gas)|positive (when|if|for|out)[^.]*(out|remov|reject|releas)|exothermic", re.I)

STOP = set("""the of a an and or in on at to for by with from as is are be its it this that per into than then which
where when each any all one two not no via over under between here also only same given used use per total net""".split())


# ---------------------------------------------------------------------------
#  Reading the lessons

def js_value(src, i):
    """Read a JS string expression at i: chain of "..." and String.raw`...`
    joined by '+'.  Returns (text, next index) or (None, i)."""
    n = len(src)
    parts = []
    j = i
    while True:
        while j < n and src[j] in " \t\r\n":
            j += 1
        if j < n and src[j] == '"':
            k = j + 1
            while k < n and src[k] != '"':
                k += 2 if src[k] == "\\" else 1
            parts.append(cls.js_string(src[j:k + 1]))
            j = k + 1
        elif src.startswith("String.raw`", j):
            k = src.index("`", j + 11)
            parts.append(src[j + 11:k])
            j = k + 1
        elif j < n and src[j] == "`":
            k = src.index("`", j + 1)
            parts.append(src[j + 1:k])
            j = k + 1
        else:
            break
        m = re.match(r"\s*\+", src[j:])
        if not m:
            break
        j += m.end()
    return ("".join(parts) if parts else None), j


def read_entries(path):
    """Every glossary entry of a module: dicts sym/means/unit/line.  Also
    returns the number of `sym:` occurrences that were not parsed."""
    src = path.read_text(encoding="utf-8")
    out, skipped = [], 0
    for m in re.finditer(r"\bsym:\s*", src):
        j = m.end()
        sym, j = js_value(src, j)
        if sym is None:
            if re.match(r"string\b", src[m.end():m.end() + 8]):
                continue                       # a type declaration
            skipped += 1
            continue
        rec = {"sym": sym, "means": "", "unit": "", "line": src.count("\n", 0, m.start()) + 1,
               "module": path.name}
        # following fields in the same object literal
        while True:
            mm = re.match(r"\s*,?\s*(\w+)\s*:\s*", src[j:])
            if not mm or mm.group(1) not in ("means", "unit", "step"):
                break
            key = mm.group(1)
            val, k = js_value(src, j + mm.end())
            if val is None:
                m2 = re.match(r"[^,}\n]*", src[j + mm.end():])
                k = j + mm.end() + m2.end()
                val = ""
            if key in ("means", "unit"):
                rec[key] = val
            j = k
        out.append(rec)
    return out, skipped


def derive_pairing():
    ws = WORKSPACE.read_text(encoding="utf-8")
    lazy = {m.group(1): m.group(2) for m in re.finditer(
        r'const\s+(\w+)\s*=\s*lazy\(\(\)\s*=>\s*import\("\./methods/(\w+)\.js"\)', ws)}

    def imports(src):
        out = []
        for m in re.finditer(r'import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"\./(?:methods/)?(\w+Lesson)\.js"', src):
            names = [x.replace("type ", "").strip().split(" as ")[-1].strip() for x in m.group(1).split(",")]
            out.append((m.group(2), [x for x in names if x]))
        return out

    ws_less = imports(ws)
    tools = {}
    for m in re.finditer(r'tool === "([\w-]+)"\s*\?\s*\(?\s*<(\w+)', ws):
        tid, comp = m.group(1), m.group(2)
        if comp in lazy:
            f = METHODS / (lazy[comp] + ".tsx")
            if not f.exists():
                continue
            tools[tid] = sorted({mod for mod, _ in imports(f.read_text(encoding="utf-8"))}
                                | ({lazy[comp]} if "LessonStep" in f.read_text(encoding="utf-8") else set()))
        else:
            s = ws.find("\nfunction %s(" % comp)
            if s < 0:
                continue
            nx = re.search(r"\n(?:export\s+)?function \w+", ws[s + 1:])
            body = ws[s:s + 1 + nx.start()] if nx else ws[s:]
            tools[tid] = sorted({mod for mod, names in ws_less
                                 if any(re.search(r"\b%s\b" % re.escape(x), body) for x in names)})
    return tools


def branches():
    t = json.loads(TREE.read_text(encoding="utf-8"))["nodes"]
    order, tool_branch = [], defaultdict(set)
    for n in t:
        if len(n["path"]) == 2:
            order.append((n["path"][1], n["title"]))
            for c in n["chapters"]:
                tool_branch[c["tool"]].add(n["path"][1])
    return order, tool_branch


# ---------------------------------------------------------------------------
#  Normalisation

SUPS = str.maketrans({"²": "2", "³": "3", "⁻": "-", "¹": "1", "·": " ", "−": "-", "–": "-", "×": " "})


def norm_unit(u):
    u = u.strip().translate(SUPS)
    u = u.replace("\\,", " ").replace("\\mathrm", "").replace("{", "").replace("}", "")
    u = u.replace("^", "").replace("°C", "degC").replace("°", "deg")
    if "," in u or "depend" in u or len(u) > 30 or re.search(r"\b(of|units|in|the|on|per)\b", u):
        return "-"
    if u in ("", "-", "dimensionless", "1", "--", "none", "—", "[-]", "(-)", "–"):
        return "-"
    if re.match(r"^(mol|kmol|mmol|kg|g)\s*(/|per)\s*(mol|kmol|kg|g)$", u) and u.split()[0] == u:
        pass
    # tokens
    toks = re.findall(r"[A-Za-z%µμ]+(?:-?\d)?|/|\(|\)|\*| ", u)
    num, den, stack = [], [], [False]
    inv_after = [False]
    depth_inv = [False]
    sign_stack = [1]
    cur_den = [False]
    for t in toks:
        if t == "(":
            sign_stack.append(sign_stack[-1] * (-1 if cur_den[-1] else 1))
            cur_den.append(False)
        elif t == ")":
            if len(sign_stack) > 1:
                sign_stack.pop()
                cur_den.pop()
        elif t == "/":
            cur_den[-1] = True
        elif t in (" ", "*"):
            continue
        else:
            m = re.match(r"([A-Za-z%µμ]+?)(-?\d)?$", t)
            base, ex = (m.group(1), m.group(2)) if m else (t, None)
            sg = sign_stack[-1] * (-1 if cur_den[-1] else 1)
            if ex:
                e = int(ex)
                if e < 0:
                    sg, e = -sg, -e
                base = base + (str(e) if e != 1 else "")
            (num if sg > 0 else den).append(base)
    return "*".join(sorted(num)) + ("/" + "*".join(sorted(den)) if den else "")


def canon_sym(sym):
    try:
        a = cls.atoms(sym, "census")
    except cls.Refusal:
        a = []
    if a:
        return " ".join(a)
    return re.sub(r"\s+", "", sym)


def content_words(means):
    s = re.sub(r"\([^)]*\)", " ", means.lower())
    s = re.sub(r"[^a-z0-9\s-]", " ", s)
    return frozenset(w for w in s.split() if w not in STOP and len(w) > 1)


def same_meaning(a, b):
    if not a or not b:
        return a == b
    inter = len(a & b)
    return inter / len(a | b) >= 0.5 or inter / min(len(a), len(b)) >= 0.8


def clusters(items):
    """items: list of entries -> list of clusters (each a list of entries)."""
    out = []
    for e in items:
        w = e["words"]
        for c in out:
            if same_meaning(w, c[0]["words"]):
                c.append(e)
                break
        else:
            out.append([e])
    return out


def quantity_of(means):
    s = means.lower().strip()
    for qid, pat, lab in QPAT:
        if pat.search(s):
            return qid, lab
    return None, None


def short(s, n=70):
    s = re.sub(r"\s+", " ", s).replace("|", "/")
    return s if len(s) <= n else s[:n - 1] + "…"


def ref(e):
    return "%s:%d" % (e["module"], e["line"])


# ---------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--date", default="2026-12-19")
    args = ap.parse_args()

    tool_mods = derive_pairing()
    order, tool_branch = branches()
    titles = dict(order)
    mod_tools = defaultdict(set)
    for t, ms in tool_mods.items():
        for m in ms:
            mod_tools[m].add(t)

    files = sorted(METHODS.glob("*Lesson.ts")) + sorted(
        f for f in METHODS.glob("*Tool.tsx") if "LessonStep" in f.read_text(encoding="utf-8"))
    entries, skipped_total, per_mod = [], 0, {}
    for f in files:
        es, sk = read_entries(f)
        skipped_total += sk
        per_mod[f.stem] = (len(es), sk)
        for e in es:
            e["sym_c"] = canon_sym(e["sym"])
            e["unit_n"] = norm_unit(e["unit"])
            e["words"] = content_words(e["means"])
            e["q"], e["qlab"] = quantity_of(e["means"])
            entries.append(e)

    # module -> branches
    mod_branches = {}
    unplaced = []
    for f in files:
        st = f.stem
        bs = set()
        for t in mod_tools.get(st, ()):
            bs |= tool_branch.get(t, set())
        if not bs:
            unplaced.append(st)
        mod_branches[st] = bs
    by_branch = defaultdict(list)
    for e in entries:
        for b in mod_branches[Path(e["module"]).stem]:
            by_branch[b].append(e)

    L = []
    w = L.append
    n_mod_placed = sum(1 for s in mod_branches if mod_branches[s])
    w("# C722 notation census, branch by branch")
    w("")
    w("Dated measurement (%s), written by `bin/curate/c722_notation_census.py` "
      "(re-run by hand; not a generated artefact, no gate reads it).  Nothing in the lessons was changed. "
      "It follows the first measurement of 2026-12-15 (`docs/reviews/2026-12-15-c722-notation-measurement.md`, "
      "`bin/curate/measure_notation.mjs`) and adds what that one lacked: the quantity-level conflicts "
      "(units of one quantity, one quantity under two symbols), the sign conventions, the reference states, "
      "and a module:line for every row." % args.date)
    w("")
    w("**Rule measured.**  A symbol may change meaning between domains, never inside one.  A symbol reused in "
      "two different branches is not a conflict here; every row below is inside one branch.  A module reached "
      "from tools of two branches is counted in both.")
    w("")
    w("## 0. What was read")
    w("")
    w("- Lesson modules read: **%d** (`*Lesson.ts` plus `*Tool.tsx` carrying LessonStep); placed in a branch: **%d**; unplaced: **%d**%s."
      % (len(files), n_mod_placed, len(unplaced), (" (" + ", ".join(unplaced) + ")") if unplaced else ""))
    w("- Glossary entries read: **%d**; distinct canonical symbols: **%d**; entries not parsed (helper-built): **%d**."
      % (len(entries), len({e['sym_c'] for e in entries}), skipped_total))
    w("- Entries with a recognised quantity: **%d**." % sum(1 for e in entries if e["q"]))
    w("")
    w("| branch | modules | entries | distinct symbols |")
    w("|---|---|---|---|")
    for bid, title in order:
        es = by_branch.get(bid, [])
        ms = {e["module"] for e in es}
        w("| %s (`%s`) | %d | %d | %d |" % (title, bid, len(ms), len(es), len({e['sym_c'] for e in es})))
    w("")
    w("Parsing limits:")
    for l in LIMITS:
        w("- " + l)
    w("")

    conflicts = []    # (branch_index, score, kind, text, refs)

    def branch_idx(b):
        return [o[0] for o in order].index(b)

    sections = []
    for bi, (bid, title) in enumerate(order):
        es = by_branch.get(bid, [])
        if not es:
            continue
        S = []
        sw = S.append
        sw("## %d. %s (`%s`)" % (bi + 1, title, bid))
        sw("")
        mods = sorted({e["module"] for e in es})
        sw("Modules: %s." % ", ".join(m.replace(".ts", "").replace(".tsx", "") for m in mods))
        sw("")
        # (1) symbol table
        by_sym = defaultdict(list)
        for e in es:
            by_sym[e["sym_c"]].append(e)
        multi = {s: v for s, v in by_sym.items()
                 if len({x["module"] for x in v}) > 1 or len(clusters(v)) > 1}
        sw("### %d.1 Symbols" % (bi + 1))
        sw("")
        sw("%d distinct symbols; %d appear in more than one module or with more than one meaning and are listed "
           "(the other %d are used once and in one sense)." % (len(by_sym), len(multi), len(by_sym) - len(multi)))
        sw("")
        sw("| symbol | meanings | units | modules |")
        sw("|---|---|---|---|")
        sym_conf = []
        for s in sorted(multi):
            v = multi[s]
            cl = clusters(v)
            meanings = "; ".join("%s (%d)" % (short(c[0]["means"], 55), len(c)) for c in cl[:4])
            if len(cl) > 4:
                meanings += "; +%d more" % (len(cl) - 4)
            units = ", ".join(sorted({x["unit_n"] for x in v if x["unit_n"] != "-"})) or "-"
            mm = sorted({x["module"].replace("Lesson.ts", "").replace(".tsx", "") for x in v})
            sw("| `%s` | %s | %s | %s |" % (s, meanings.replace("|", "/"), short(units, 50),
                                          ", ".join(mm[:5]) + (" +%d" % (len(mm) - 5) if len(mm) > 5 else "")))
            if len(cl) > 1:
                modsets = [{x["module"] for x in c} for c in cl]
                allm = set().union(*modsets)
                if len(allm) > 1:
                    sym_conf.append((s, cl, allm))
        sw("")
        # (2) conflicts
        sw("### %d.2 Conflicts" % (bi + 1))
        sw("")
        # 2a same symbol two meanings
        sym_conf.sort(key=lambda t: (-len(t[1]), -len(t[2]), t[0]))
        sw("**Same symbol, different meanings, in two or more modules (%d).**" % len(sym_conf))
        sw("")
        for s, cl, allm in sym_conf[:40]:
            sw("- `%s`: " % s + " | ".join("%s [%s]" % (short(c[0]["means"], 60), ref(c[0])) for c in cl[:4]))
            conflicts.append((bi, len(cl) * 10 + len(allm), "symbol", "`%s` means %s" % (
                s, " / ".join("\"%s\" (%s)" % (short(c[0]["means"], 40), ref(c[0])) for c in cl[:3])),
                [ref(c[0]) for c in cl[:3]]))
        if len(sym_conf) > 40:
            sw("- … %d more not listed (the 40 with most meanings and modules are shown)." % (len(sym_conf) - 40))
        sw("")
        # 2b / 2c per quantity
        sw("**One quantity, several symbols or several units (curated quantities).**")
        sw("")
        byq = defaultdict(list)
        for e in es:
            if e["q"]:
                byq[e["q"]].append(e)
        qrows = []
        for qid, v in sorted(byq.items()):
            lab = v[0]["qlab"]
            syms = defaultdict(list)
            for x in v:
                syms[x["sym_c"]].append(x)
            units = defaultdict(list)
            for x in v:
                if x["unit_n"] != "-":
                    units[x["unit_n"]].append(x)
            mods_q = {x["module"] for x in v}
            sym_flag = len(syms) > 1 and len(mods_q) > 1
            unit_flag = len(units) > 1 and len(mods_q) > 1 and qid != "rate-constant"
            if not (sym_flag or unit_flag):
                continue
            qrows.append((qid, lab, syms, units, mods_q, sym_flag, unit_flag))
        if not qrows:
            sw("- none found")
        for qid, lab, syms, units, mods_q, sym_flag, unit_flag in qrows:
            parts = []
            if unit_flag:
                parts.append("units: " + ", ".join("`%s` (%d, e.g. %s)" % (
                    u, len(x), ref(x[0])) for u, x in sorted(units.items(), key=lambda t: -len(t[1]))[:6]))
            if sym_flag:
                top = sorted(syms.items(), key=lambda t: -len(t[1]))
                parts.append("symbols (%d): " % len(syms) + ", ".join("`%s` (%d, e.g. %s)" % (
                    s, len(x), ref(x[0])) for s, x in top[:8]) + (" …" if len(top) > 8 else ""))
            sw("- **%s** over %d modules: %s" % (lab, len(mods_q), "; ".join(parts)))
            if unit_flag:
                us = sorted(units.items(), key=lambda t: -len(t[1]))
                conflicts.append((bi, len(units) * 8 + len(mods_q), "unit",
                                  "%s in %d units: %s" % (lab, len(units), ", ".join(
                                      "`%s` (%s)" % (u, ref(x[0])) for u, x in us[:4])),
                                  [ref(x[0]) for u, x in us[:4]]))
            if sym_flag and qid in ("gas-constant", "loading", "concentration", "heat", "work"):
                top = sorted(syms.items(), key=lambda t: -len(t[1]))
                conflicts.append((bi, len(syms) * 6 + len(mods_q), "symbols",
                                  "%s under %d symbols: %s" % (lab, len(syms), ", ".join(
                                      "`%s` (%s)" % (s, ref(x[0])) for s, x in top[:4])),
                                  [ref(x[0]) for s, x in top[:4]]))
        sw("")
        # 2d generic: same exact meaning key, different symbol / unit
        gm = defaultdict(list)
        for e in es:
            if len(e["words"]) >= 2:
                gm[tuple(sorted(e["words"]))].append(e)
        gen = []
        for k, v in gm.items():
            syms = {x["sym_c"] for x in v}
            mods_g = {x["module"] for x in v}
            if len(syms) > 1 and len(mods_g) > 1:
                bases = {re.sub(r"_\{.*\}$", "", s) for s in syms}
                if len(bases) > 1:
                    gen.append((k, v, syms))
        gen.sort(key=lambda t: (-len({x['module'] for x in t[1]}), t[0]))
        sw("**The same wording of a meaning under different symbols (generic rule, %d; first 25).**" % len(gen))
        sw("")
        for k, v, syms in gen[:25]:
            sw("- \"%s\": " % short(v[0]["means"], 60) + ", ".join(
                "`%s` [%s]" % (s, ref(next(x for x in v if x["sym_c"] == s))) for s in sorted(syms)[:6]))
        sw("")
        # 2e signs
        sw("**Sign conventions stated in a heat, duty, work or power gloss.**")
        sw("")
        sg = [e for e in es if e["q"] in ("heat", "work") and SIGNPAT.search(e["means"])]
        ins = [e for e in sg if IN_PAT.search(e["means"]) and not OUT_PAT.search(e["means"])]
        outs = [e for e in sg if OUT_PAT.search(e["means"]) and not IN_PAT.search(e["means"])]
        if not sg:
            sw("- none stated in a `means` text")
        else:
            for e in sg[:12]:
                tag = "into" if e in ins else ("out" if e in outs else "both/unclear")
                sw("- `%s` [%s] (%s): %s" % (e["sym_c"], ref(e), tag, short(e["means"], 110)))
            if len(sg) > 12:
                sw("- … %d more" % (len(sg) - 12))
            if ins and outs:
                sw("- **CONFLICT**: heat or work is glossed as into the system (%s) and as out of it (%s) in this branch."
                   % (ref(ins[0]), ref(outs[0])))
                conflicts.append((bi, 40 + len(ins) + len(outs), "sign",
                                  "heat/work positive into the system (%s) and out of it (%s)" % (ref(ins[0]), ref(outs[0])),
                                  [ref(ins[0]), ref(outs[0])]))
        sw("")
        # (3) reference states
        sw("### %d.3 Reference states named in `means` texts" % (bi + 1))
        sw("")
        rs_rows = []
        for name, pat in RPAT:
            hit = [e for e in es if pat.search(e["means"])]
            if hit:
                rs_rows.append((name, hit))
        if not rs_rows:
            sw("none named.")
        else:
            sw("| reference state | entries | modules | first |")
            sw("|---|---|---|---|")
            for name, hit in rs_rows:
                sw("| %s | %d | %d | %s: %s |" % (name, len(hit), len({e['module'] for e in hit}), ref(hit[0]),
                                                  short(hit[0]["means"], 60)))
        sw("")
        sections.append("\n".join(S))

    # rank
    seen, ranked = set(), []
    kinds_pri = {"unit": 0, "symbols": 0, "sign": 0, "symbol": 1}
    for c in sorted(conflicts, key=lambda c: (c[0], kinds_pri[c[2]], -c[1])):
        key = (c[0], c[3])
        if key in seen:
            continue
        seen.add(key)
        ranked.append(c)

    w("## Ranked: the conflicts a student meets first")
    w("")
    w("Branch order is the curriculum order; inside a branch the quantity-level conflicts (units, symbols, "
      "signs) come before bare same-symbol conflicts, then by the number of units/symbols/modules involved.  "
      "Each is a candidate for a reader's judgement, not a counted defect.")
    w("")
    top = []
    per_b = defaultdict(int)
    for c in ranked:
        if per_b[c[0]] >= 3:
            continue
        per_b[c[0]] += 1
        top.append(c)
        if len(top) >= 12:
            break
    for i, c in enumerate(top, 1):
        w("%d. **%s** — %s [%s]" % (i, order[c[0]][1], c[3], c[2]))
    w("")
    w("Totals of what the rules flagged, all branches: %d same-symbol rows, %d unit rows, %d symbol-per-quantity rows, %d sign rows."
      % tuple(sum(1 for c in conflicts if c[2] == k) for k in ("symbol", "unit", "symbols", "sign")))
    w("")
    w("\n\n".join(sections))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(L) + "\n", encoding="utf-8")
    print("modules read %d (placed %d, unplaced %d); entries %d; distinct symbols %d; skipped %d; written %s"
          % (len(files), n_mod_placed, len(unplaced), len(entries), len({e['sym_c'] for e in entries}),
             skipped_total, out))
    for i, c in enumerate(top, 1):
        print("%2d. [%s] %s: %s" % (i, c[2], order[c[0]][0], c[3][:200]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
