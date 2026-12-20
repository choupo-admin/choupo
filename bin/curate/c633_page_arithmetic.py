#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c633_page_arithmetic -- MEASURES where an EduTools page computes a physical quantity itself.

    bin/curate/c633_page_arithmetic.py              the ranked list of functions (TSV on stdout)
    bin/curate/c633_page_arithmetic.py --files      one row per file (sum of its functions)
    bin/curate/c633_page_arithmetic.py --summary    counts only

Read-only and deterministic: it reads gui/src/ui/methods/ and gui/src/case/ (TypeScript only), writes nothing, and
two runs on the same tree print the same bytes (files and functions are sorted).

WHY (BACKLOG item C633, criterion 6: "where the page does its own arithmetic and the engine can do it, move it to the
engine").  The project rule is zero physics in TypeScript and one quantity, one value.  A page that evaluates a
saturation pressure, a friction factor or a rate constant by its own closed form shows a number the engine would print
differently; until 2026-12-20 that debt had no list.  This script is the MEASUREMENT, not a gate: a hit is a
candidate that a person reads and classes (docs/reviews/2026-12-20-c633-page-arithmetic.md).

WHAT COUNTS AS A SIGNAL, per function body (comments and string literals removed first):
  T  a transcendental or a power: Math.exp, Math.log*, Math.pow, Math.sqrt, Math.cbrt, hyperbolic and trigonometric
     calls, the `**` operator (a ratio, a sum or a rounding never scores);
  K  a physical constant typed as a literal: R (8.314...), g (9.81, 9.80665), the atmosphere (101325, 1.01325),
     273.15, Faraday, Avogadro, Boltzmann, Stefan-Boltzmann, water's molar mass (18.015...), the dry-air ratio 0.622,
     cp of water 4.18x, the latent heat 2501, 2257;
  N  the NAME of a law or correlation in the function's name or body identifiers (antoine, arrhenius, colebrook, ...).
score = T + 3 K + 2 N.  A function scores only when T + K > 0 (a name alone is a reader, not arithmetic).

WHAT IS REPORTED BESIDE THE SCORE (it does not change it):
  declared  "page" when the function's own leading comment, or the 3 lines above it, says "page arithmetic",
            "page's arithmetic", "closed form" or "(page)"; "file" when only the file's banner says so; "-" otherwise.
  numeric   "yes" when the file belongs to a chapter that TEACHES a numerical method or statistics (the arithmetic is
            the subject): the path matches NUMERIC_CHAPTERS below.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCAN = ["gui/src/ui/methods", "gui/src/case"]

T_RE = re.compile(r"Math\.(exp|expm1|log|log10|log2|log1p|pow|sqrt|cbrt|sinh|cosh|tanh|sin|cos|tan|atan|atan2|acos|asin)\b|\*\*")
K_RE = re.compile(
    r"(?<![\w.])("
    r"8\.314\d*|8314(?:\.\d+)?|0\.08314\d*|0\.0820\d*|"      # R
    r"9\.81|9\.80665|"                                       # g
    r"101325|101\.325|1\.01325|"                             # atmosphere
    r"273\.15|"
    r"96485(?:\.\d+)?|6\.022\d*e\+?23|1\.380\d*e-23|5\.67\d*e-8|"
    r"18\.015\d*|0\.018015\d*|0\.622|0\.62198|"
    r"4\.18\d?|4180|4186|2501(?:\.\d+)?|2257"
    r")(?![\w.])")
N_WORDS = ["antoine", "clausius", "arrhenius", "raoult", "nusselt", "reynolds", "prandtl", "schmidt", "sherwood",
           "colebrook", "haaland", "kremser", "fenske", "underwood", "gilliland", "ergun", "langmuir", "freundlich",
           "vanthoff", "nernst", "debye", "davies", "rackett", "wilson", "nrtl", "margules", "henry", "psat", "pSat",
           "wetbulb", "wetBulb", "humidity", "enthalpy", "entropy", "fugacity", "viscosity", "diffusiv", "thiele",
           "isentropic", "mach", "darcy", "fanning", "lmtd", "ntu", "carnot", "exergy", "gibbs", "equilibriumConstant"]
N_RE = re.compile("|".join(sorted(set(w.lower() for w in N_WORDS))), re.IGNORECASE)
DECL_RE = re.compile(r"page arithmetic|page's arithmetic|page\u2019s arithmetic|closed form|\(page\)|PAGE ARITHMETIC", re.IGNORECASE)
NUMERIC_CHAPTERS = re.compile(
    r"(interiorPoint|bayesOpt|simplex|newton|wegstein|relaxation|regression|statistic|leastSquares|optimi[sz]|"
    r"sqp|lineSearch|uncertaint|monteCarlo|doe|experimentDesign|numerical|quadrature|ode[A-Z]|stiff|"
    r"tearing|convergence|eigen|linearAlgebra|rootFinding|bracket|kalman|pid|controlLoop|fourier|laplace)", re.IGNORECASE)

FUNC_RE = re.compile(
    r"^(?P<indent>[ \t]*)(?:export\s+)?(?:async\s+)?(?:function\s*\*?\s*(?P<n1>[A-Za-z_$][\w$]*)\s*[(<]"
    r"|(?:const|let)\s+(?P<n2>[A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=]+?)?=>)",
    re.MULTILINE)


def blank(text):
    """Comments and string literals replaced by spaces of the same length (newlines kept), so offsets hold."""
    out = list(text)
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        two = text[i:i + 2]
        if two == "//":
            j = text.find("\n", i)
            j = n if j < 0 else j
        elif two == "/*":
            j = text.find("*/", i + 2)
            j = n if j < 0 else j + 2
        elif c in "\"'`":
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == "\\" else 1
            j = min(n, j + 1)
        else:
            i += 1
            continue
        for k in range(i, j):
            if out[k] != "\n":
                out[k] = " "
        i = j
    return "".join(out)


def body_end(code, start):
    """End offset of the function that starts at `start`: the matching brace, or the end of the statement."""
    brace = code.find("{", start)
    semi = code.find(";", start)
    arrow = code.find("=>", start)
    if brace < 0 or (0 <= semi < brace and (arrow < 0 or arrow > semi)):
        return semi if semi >= 0 else len(code)
    if 0 <= arrow < brace and code[arrow + 2:brace].strip() not in ("", "("):
        #  an expression-bodied arrow: to the end of the statement at depth zero
        depth, i = 0, arrow + 2
        while i < len(code):
            ch = code[i]
            if ch in "([{":
                depth += 1
            elif ch in ")]}":
                depth -= 1
                if depth < 0:
                    return i
            elif ch == ";" and depth == 0:
                return i
            i += 1
        return len(code)
    depth, i = 0, brace
    while i < len(code):
        if code[i] == "{":
            depth += 1
        elif code[i] == "}":
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return len(code)


def measure(path):
    text = path.read_text(encoding="utf-8")
    code = blank(text)
    rel = path.relative_to(ROOT).as_posix()
    banner_declared = bool(DECL_RE.search(text[:6000]))
    numeric = "yes" if NUMERIC_CHAPTERS.search(path.name) else "no"
    line_of = lambda off: text.count("\n", 0, off) + 1
    rows, covered_to = [], -1
    for m in FUNC_RE.finditer(code):
        if m.start() < covered_to:          # a nested helper: counted inside its parent
            continue
        end = body_end(code, m.end() - 1)
        covered_to = end
        name = m.group("n1") or m.group("n2")
        body = code[m.start():end]
        t = len(T_RE.findall(body))
        k = len(K_RE.findall(body))
        if t + k == 0:
            continue
        nm = len(set(x.lower() for x in N_RE.findall(name + " " + body)))
        lead_start = text.rfind("\n", 0, max(0, text.rfind("\n", 0, max(0, text.rfind("\n", 0, max(0, text.rfind("\n", 0, m.start())))))))
        lead = text[max(0, lead_start):m.start()]
        own = text[m.start():end]
        declared = "page" if (DECL_RE.search(lead) or DECL_RE.search(own)) else ("file" if banner_declared else "-")
        rows.append((t + 3 * k + 2 * nm, rel, line_of(m.start()), name, t, k, nm, declared, numeric))
    return rows


def main(argv):
    files = sorted(p for d in SCAN for p in (ROOT / d).rglob("*") if p.suffix in (".ts", ".tsx") and p.is_file())
    rows = [r for p in files for r in measure(p)]
    rows.sort(key=lambda r: (-r[0], r[1], r[2]))
    if "--summary" in argv or "--files" in argv:
        per = {}
        for r in rows:
            f = per.setdefault(r[1], [0, 0, 0, 0, 0, r[8], set()])
            f[0] += r[0]; f[1] += 1; f[2] += r[4]; f[3] += r[5]; f[4] += r[6]; f[6].add(r[7])
        if "--files" in argv:
            print("score\tfile\tfunctions\tT\tK\tN\tdeclared\tnumeric")
            for name, f in sorted(per.items(), key=lambda kv: (-kv[1][0], kv[0])):
                print(f"{f[0]}\t{name}\t{f[1]}\t{f[2]}\t{f[3]}\t{f[4]}\t{'+'.join(sorted(f[6]))}\t{f[5]}")
        undeclared = [r for r in rows if r[7] == "-" and r[8] == "no"]
        print(f"# files read {len(files)}; files with a scoring function {len(per)}; scoring functions {len(rows)}; "
              f"of them in numeric-method chapters {sum(1 for r in rows if r[8] == 'yes')}; "
              f"declared by the function {sum(1 for r in rows if r[7] == 'page')}; by the file banner only "
              f"{sum(1 for r in rows if r[7] == 'file')}; undeclared outside numeric chapters {len(undeclared)} "
              f"(with a typed constant {sum(1 for r in undeclared if r[5] > 0)})")
        return 0
    print("score\tfile:line\tfunction\tT\tK\tN\tdeclared\tnumeric")
    for s, rel, line, name, t, k, nm, declared, numeric in rows:
        print(f"{s}\t{rel}:{line}\t{name}\t{t}\t{k}\t{nm}\t{declared}\t{numeric}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
