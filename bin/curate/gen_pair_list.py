#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Generate ONE human-readable list per activity model of every binary pair
the catalogue can serve for it: generated/pairs/<MODEL>.md.

    bin/curate/gen_pair_list.py            # write
    bin/curate/gen_pair_list.py --check    # exit 1 when a list is stale

WHY.  The catalogue keeps a fitted pair as one record file each
(data/standards/parameters/<MODEL>/<a>-<b>.dat) and the predicted pairs of the
predicted tier as one table (data/standards/parameters/<MODEL>-predicted-*.dat,
docs/design/predicted-tier.md).  Nobody could see both at once (Vítor,
2026-12-25).  This list names every pair with its origin (fitted, predicted,
...), method, temperature window, typical error and the path of its home, in
the order a run looks for them.  It reads the records' own fields; it decides
nothing and copies no parameter.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PARAMS = ROOT / "data" / "standards" / "parameters"
OUT = ROOT / "generated" / "pairs"
MODELS = ("NRTL", "UNIQUAC", "Wilson")

VERDICT = {
    "better": "in tests better than the ideal solution and UNIFAC",
    "noBetterThanUNIFAC": "in tests NO better than group contribution (UNIFAC)",
    "noBetterThanIdeal": "in tests NO better than an ideal mixture",
    "untested": "not tested (no measured system of this kind)",
}


def strip_comments(t):
    t = re.sub(r"/\*.*?\*/", "", t, flags=re.S)
    return re.sub(r"//[^\n]*", "", t)


def word(t, key):
    m = re.search(r"\b" + key + r"\s+(\"[^\"]*\"|[^;\s]+)\s*;", t)
    return m.group(1).strip('"') if m else ""


def fitted_row(path, model):
    t = strip_comments(path.read_text(encoding="utf-8"))
    origin = word(t, "origin") or "-"
    method = word(t, "method") or "-"
    m = re.search(r"temperature\s*\{\s*min\s+([-0-9.eE+]+)\s*K?\s*;\s*max\s+([-0-9.eE+]+)", t)
    window = f"{float(m.group(1)):g}-{float(m.group(2)):g} K" if m else "none declared"
    err = word(t, "fitGradeMaxTemperatureError_K")
    grade = word(t, "fitGrade")
    rms = word(t, "rms_K")
    errp = word(t, "fitGradeMaxRelativeError_pct")
    rmsr = word(t, "rms_rel")
    if err:
        error = f"max bubble-T error {float(err):.2f} K" + (f" ({grade})" if grade else "")
    elif errp:
        error = f"max bubble-P error {float(errp):.2f} %" + (f" ({grade})" if grade else "")
    elif rmsr:
        error = f"rms relative error {100 * float(rmsr):.2f} %"
    elif rms:
        error = f"rms bubble-T error {float(rms):.2f} K"
    else:
        error = "not stated"
    sets = " (several sets)" if re.search(r"^sets\b", t, re.M) else ""
    rel = path.relative_to(ROOT).as_posix()
    return f"| {path.stem} | {origin}{sets} | {method} | {window} | {error} | `{rel}` |"


def predicted_tables(model):
    return sorted(PARAMS.glob(f"{model}-predicted-*.dat"))


def block(text, start):
    """The text of the {...} block whose '{' is at or after `start`."""
    i = text.index("{", start)
    depth = 0
    for k in range(i, len(text)):
        if text[k] == "{":
            depth += 1
        elif text[k] == "}":
            depth -= 1
            if depth == 0:
                return text[i + 1:k], k + 1
    raise ValueError("unbalanced block")


def predicted_sections(path):
    t = strip_comments(path.read_text(encoding="utf-8"))
    rel = path.relative_to(ROOT).as_posix()
    method = word(t, "method")
    source = word(t, "source")
    fams_at = re.search(r"^families\s*$", t, re.M).end()
    fams, _ = block(t, fams_at)
    out, n = [], 0
    pos = 0
    head = re.compile(r"^\s{4}(\S+)\s*\n\s{4}\{", re.M)
    while True:
        m = head.search(fams, pos)
        if not m:
            break
        fam = m.group(1)
        body, end = block(fams, m.end() - 1)
        pos = end
        cls = word(body, "class")
        errs = []
        for key, label in (("bubblePressureError", "bubble pressure"),
                           ("excessEnthalpyError", "excess enthalpy")):
            e = re.search(key + r"\s*\{([^}]*)\}", body)
            if e:
                med, unit = word(e.group(1), "median"), word(e.group(1), "unit")
                p90 = word(e.group(1), "p90")
                u = "%" if unit == "percent" else unit
                errs.append(f"{label} {med} {u}" + (f" (p90 {p90} {u})" if p90 else ""))
        for key, label in (("bubbleTemperatureError", "bubble T"),
                           ("massFractionError", "mass fraction")):
            e = re.search(key + r"\s*\{([^}]*)\}", body)
            if e:
                u = "%" if word(e.group(1), "unit") == "percent" else word(e.group(1), "unit")
                errs.append(f"{label} mean {word(e.group(1), 'mean')} {u}, p90 {word(e.group(1), 'p90')} {u}")
            else:
                errs.append(f"{label} not verified")
        pairs_at = re.search(r"\bpairs\s*\n", body).end()
        pairs, _ = block(body, pairs_at)
        for vm in re.finditer(r"^\s*(\w+)\s*\n\s*\{([^{}]*)\}", pairs, re.M):
            verdict, rows = vm.group(1), vm.group(2)
            items = []
            for r in re.finditer(r"(\S+)\s*\(\s*([^)]*)\)\s*;", rows):
                v = r.group(2).split()
                items.append(f"{r.group(1)} {float(v[6]):g}-{float(v[7]):g} K")
            if not items:
                continue
            n += len(items)
            out.append(f"### {fam} ({cls}) -- {VERDICT.get(verdict, verdict)}; "
                       f"typical error: {'; '.join(errs) if errs else 'not graded'}; "
                       f"{len(items)} pair(s)\n")
            out.append("\n".join(f"- {x}" for x in items) + "\n")
    hdr = (f"## Predicted: {n} pair(s), ONE table `{rel}`\n\n"
           f"origin **predicted**; method: {method}; source: {source}.  Read only when no "
           f"record above holds the pair.  Each line: pair, temperature window.\n")
    return n, [hdr] + out


def render(model):
    recs = sorted((PARAMS / model).glob("*.dat"))
    lines = [f"# Pairs the catalogue serves for {model}",
             "",
             "GENERATED by bin/curate/gen_pair_list.py from `data/standards/parameters/`.  DO NOT EDIT.",
             "",
             "A run looks for a pair in this order and takes the first it finds "
             "(docs/design/predicted-tier.md): the case (inline, or a record in the "
             f"node's or the case's `constant/parameters/{model}/`), then the catalogue's "
             "fitted records below, then the private `data/local/`, then the predicted "
             "table (if any) below, then an ideal pair only if the case authorises it by "
             "name; otherwise the run is refused.  `predictedPairs refuse;` in the "
             "activityModel block keeps a case off the predicted table.",
             "",
             f"## Records: {len(recs)} pair(s), one file each, `data/standards/parameters/{model}/`",
             "",
             "| pair | origin | method | window | typical error | home |",
             "|---|---|---|---|---|---|"]
    lines += [fitted_row(p, model) for p in recs]
    lines.append("")
    tables = predicted_tables(model)
    if not tables:
        lines.append("## Predicted: none (no predicted table for this model)")
        lines.append("")
    for tb in tables:
        _, sec = predicted_sections(tb)
        lines += sec
    return "\n".join(lines) + "\n"


def main():
    check = "--check" in sys.argv[1:]
    stale = []
    for model in MODELS:
        text = render(model)
        dest = OUT / f"{model}.md"
        if check:
            if not dest.exists() or dest.read_text(encoding="utf-8") != text:
                stale.append(dest.relative_to(ROOT).as_posix())
        else:
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(text, encoding="utf-8")
    if check:
        if stale:
            print("gen_pair_list --check: STALE -- " + ", ".join(stale)
                  + "; run bin/curate/gen_pair_list.py")
            return 1
        print("gen_pair_list --check: OK -- " + ", ".join(
            f"generated/pairs/{m}.md" for m in MODELS) + " are fresh")
        return 0
    print("gen_pair_list: wrote " + ", ".join(f"generated/pairs/{m}.md" for m in MODELS))
    return 0


if __name__ == "__main__":
    sys.exit(main())
