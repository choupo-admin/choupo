#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Write docs/ai/catalogue.md: every catalogue NAME an assistant may use.

    bin/curate/gen_llm_catalogue.py            write docs/ai/catalogue.md
    bin/curate/gen_llm_catalogue.py --check    exit 1 when that file is stale

Design record: DEV.md 4c C580 (ledger E2).  A student's assistant works in a
browser: it cannot list `data/standards/`, and the brief used to send it there
to confirm a component name or to learn whether a binary pair exists.  The
defect it produced (2026-12-01): the assistant could not know that the NRTL
pair diisopropylEther-water is absent without walking the repository.  This
page is that listing, SERVED (/llm/catalogue.md, bin/curate/llm_site.py) and
GENERATED from the tracked tree, so it cannot name a record that is not there
nor miss one that is:

    data/standards/components/*.dat      the reviewed ones: name (formula); `*` = no UNIFAC groups
    data/standards/components/ALIASES    alias -> name
    data/standards/species/*.dat         aqueous species names
    data/standards/parameters/<model>/   one record per pair, `<a>-<b>.dat`
    data/standards/utilities/, assets/   the names a design CHOICE is made from

Names only: no parameter value is printed (a value read off a page is a value
typed into a case, which the brief forbids; the engine resolves a pair by its
name).  Freshness is held by bin/curate/check_capability_index.py and the
entry in bin/curate/generated_artefacts.py.  Pure standard library."""
import re
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalogue  # noqa: E402
from ai_links import GITHUB_AI  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
STD = ROOT / "data" / "standards"
OUT = Path("docs/ai/catalogue.md")

#  (folder under parameters/, heading, how the brief/packs name it)
PAIR_MODELS = [
    ("NRTL", "NRTL", "`activityModel { model NRTL; }`"),
    ("UNIQUAC", "UNIQUAC", "`activityModel { model UNIQUAC; }`"),
    ("Wilson", "Wilson", "`activityModel { model Wilson; }` (one liquid phase only)"),
    ("Henry", "Henry constants (solute-solvent)", "a dissolved gas in a named solvent"),
    ("SRK", "SRK kij", "`binaryInteractions {}` of `model SRK;`"),
    ("PengRobinson", "Peng-Robinson kij", "`binaryInteractions {}` of `model PengRobinson;`"),
    ("LKP", "Lee-Kesler-Ploecker kij", "the Lee-Kesler-Ploecker equation"),
    ("eNRTL", "eNRTL (cation-anion)", "pack `electrolytes`"),
    ("solution", "Solution records (solute-solvent)", "solid solubility and solution properties"),
]
PITZER_SUBS = [("pairs", "cation-anion"), ("lambda", "neutral-ion"), ("theta", "like-charged ions"),
               ("psi", "ion triplets"), ("zeta", "neutral-cation-anion")]


def stems(d):
    return sorted((p.stem for p in d.glob("*.dat")), key=str.lower) if d.is_dir() else []


def key_of(text, key):
    m = re.search(r"(?m)^\s*%s\s+\"?([^;\"]+)\"?\s*;" % key, text)
    return m.group(1).strip() if m else ""


def components():
    out, bare = [], 0
    for p in sorted(catalogue.reviewed(), key=lambda q: q.stem.lower()):
        text = p.read_text(encoding="utf-8", errors="replace")
        formula = key_of(text, "formula")
        has_groups = re.search(r"(?m)^\s*unifac\s*\(", text) is not None
        bare += 0 if has_groups else 1
        out.append("%s%s%s" % (p.stem, "" if has_groups else "*",
                               " (%s)" % formula if formula and formula != p.stem else ""))
    return out, bare


def aliases():
    f = STD / "components" / "ALIASES"
    if not f.is_file():
        return []
    return ["%s = %s" % (a, b) for a, b in re.findall(
        r"(?m)^\s+([A-Za-z0-9_]+)\s+([A-Za-z0-9_]+);", f.read_text(encoding="utf-8"))]


def grouped(names):
    """`a-b` stems as lines `key: partner, partner`, grouped on whichever side
    makes fewer groups (Henry groups on the solvent, NRTL on the first name)."""
    pairs = [n.split("-", 1) for n in names if "-" in n]
    odd = [n for n in names if "-" not in n]
    left, right = {}, {}
    for a, b in pairs:
        left.setdefault(a, []).append(b)
        right.setdefault(b, []).append(a)
    side, tag = (left, "first") if len(left) <= len(right) else (right, "second")
    lines = ["- %s: %s" % (k, ", ".join(sorted(v, key=str.lower)))
             for k, v in sorted(side.items(), key=lambda kv: kv[0].lower())]
    if odd:
        lines.append("- (other records): " + ", ".join(odd))
    return lines, tag


def by_initial(names):
    """One line per initial character: a line an assistant can fetch and search."""
    groups = {}
    for n in names:
        groups.setdefault(n[0].upper(), []).append(n)
    return ["- %s: %s" % (k, ", ".join(v)) for k, v in sorted(groups.items())]


#  C621: a free assistant cuts a fetched page at about 13 KB and a pasted message at about 30 KB, so the
#  catalogue is an INDEX (catalogue.md, short) and one file per FAMILY, each under 30 000 bytes (checked by
#  bin/curate/check_ai_manual_sizes.py).  A family is a model's pairs, or the components.
FAMILIES = [
    # (file stem, title, what it holds)
    ("components", "Components and aliases", "every reviewed component name (case-sensitive), its formula, `*` when it has no UNIFAC groups, and the aliases"),
    ("nrtl", "NRTL pairs", "binary pairs of `model NRTL;`"),
    ("wilson", "Wilson pairs", "binary pairs of `model Wilson;` (one liquid phase only)"),
    ("uniquac", "UNIQUAC pairs", "binary pairs of `model UNIQUAC;`"),
    ("henry", "Henry constants", "a dissolved gas in a named solvent"),
    ("electrolytes", "Aqueous species and electrolyte parameters", "ions and dissolved neutrals, eNRTL, Pitzer, Edwards-Pitzer, solution records (pack `electrolytes`)"),
    ("eos", "Equations of state and design names", "SRK, Peng-Robinson and Lee-Kesler-Ploecker kij, reference (Helmholtz) equations, utilities, materials, packings, membranes, adsorbents"),
]
PART_DIR = Path("docs/ai")


def part_path(stem):
    return PART_DIR / ("catalogue-%s.md" % stem)


def _header(title, what):
    return ["# Choupo catalogue: %s" % title, "",
            "GENERATED by bin/curate/gen_llm_catalogue.py from `data/standards/`.  DO NOT EDIT.  Part of the",
            "catalogue (index: " + GITHUB_AI + "catalogue.md).  Holds: %s." % what,
            "A lookup page: search it, do not read it end to end.  It lists NAMES; you never copy a parameter value.", ""]


def _pair_block(folder, head, where):
    names = stems(STD / "parameters" / folder)
    if not names:
        return []
    lines, tag = grouped(names)
    return ["## %s (%d)" % (head, sum(1 for n in names if "-" in n)), "",
            "Used by %s.  Key = the record's %s name.  A pair `a-b` is ONE record, listed once; in a case it is "
            "written `a-b { }` in that order.  Search for BOTH names before saying a pair is missing." % (where, tag), ""] + lines + [""]


def render_parts():
    """-> {stem: text} of the family files."""
    comps, bare = components()
    species = stems(STD / "species")
    pm = {f: (h, w) for f, h, w in PAIR_MODELS}
    out = {}
    body = ["## Components (%d)" % len(comps), "",
            "`name (formula)`.  `*` after a name: the record carries no UNIFAC groups, so",
            "`model UNIFAC;` refuses a mixture that holds it (%d of %d)." % (bare, len(comps)), ""] + by_initial(comps) + [""]
    al = aliases()
    if al:
        body += ["### Aliases (%d)" % len(al), "", "Accepted in a case and resolved to the name on the right.", "",
                 ", ".join(al), ""]
    out["components"] = body
    for stem, folder in (("nrtl", "NRTL"), ("wilson", "Wilson"), ("uniquac", "UNIQUAC"), ("henry", "Henry")):
        out[stem] = _pair_block(folder, *pm[folder])
    el = ["## Aqueous species (%d)" % len(species), "",
          "Ions and dissolved neutrals of the electrolyte packages (pack `electrolytes`; inlet forms: reference `stream-state.md`).",
          "", ", ".join(species), ""]
    for folder in ("eNRTL", "solution"):
        el += _pair_block(folder, *pm[folder])
    el += ["## Pitzer", "", "Used by `model Pitzer;` (pack `electrolytes`).", "",
           "A mixing record (theta, psi, lambda, zeta) may carry `temperatureSeries ( { basis <word>; coefficient <c>; [T0 <K>;] } ... );`, a LIST of terms: value(T) = value + sum c [phi(T) - phi(298.15)], exactly `value` at 298.15 K; the span is `provenance.validity.temperature` (a top-level `validity` that differs refuses; no span refuses; a pole within 5 K refuses); the electrostatic E_theta follows A_phi(T) by itself and is not put in the series; no series from per-isotherm values; every form also carries its analytic dX/dT, checked against a central difference in `verify` (`sec:pitzer-temperature-forms`; `sec:pitzer-mixing-temperature`, case `pitzer_tseries_mixing_identity`).", ""]
    for sub, what in PITZER_SUBS:
        names = stems(STD / "parameters" / "Pitzer" / sub)
        if names:
            el.append("- %s (%s, %d): %s" % (sub, what, len(names), ", ".join(names)))
    ep = stems(STD / "parameters" / "EdwardsPitzer")
    if ep:
        el += ["", "## Edwards-Pitzer weak electrolytes (%d records)" % len(ep), "", ", ".join(ep)]
    out["electrolytes"] = el + [""]
    eo = []
    for folder in ("SRK", "PengRobinson", "LKP"):
        eo += _pair_block(folder, *pm[folder])
    helm = stems(STD / "parameters" / "Helmholtz")
    if helm:
        eo += ["## Reference (Helmholtz) equations of state", "", ", ".join(helm), ""]
    eo += ["## Names a design choice is made from", "",
           "- Utilities (`utility <name>;`): " + ", ".join(stems(STD / "utilities")),
           "- Materials, packings, membranes, adsorbents and resins (asset records): "
           + ", ".join(stems(STD / "assets")), ""]
    out["eos"] = eo
    return {stem: "\n".join(_header(title, what) + out[stem])
            for stem, title, what in FAMILIES}


def render():
    """The INDEX page, docs/ai/catalogue.md (check_capability_index holds it fresh)."""
    comps, bare = components()
    species = stems(STD / "species")
    out = [
        "# Choupo catalogue: component names and binary pairs",
        "",
        "GENERATED by bin/curate/gen_llm_catalogue.py from `data/standards/`.  DO NOT",
        "EDIT.  Served at https://www.choupo.org/llm/catalogue.md (GitHub: " + GITHUB_AI + "catalogue.md).",
        "",
        "An INDEX: the names themselves are in one file per family (each under 30 000 bytes, so a",
        "free assistant can read it whole).  Open ONLY the file the question needs and search it.",
        "The engine finds a record by its name, and you never copy a parameter value.",
        "",
        "* A component name that is not in `catalogue-components.md` is not a reviewed compound.  Search `data/standards/componentIndex.tsv`: it may have a record of predicted values (docs/ai/components.md).  If not, say so and",
        "  follow the brief's section 6.  Names are case-sensitive.",
        "* A pair `a-b` is ONE record, listed once, in the file of its model.  Search for BOTH",
        "  component names before saying a pair is missing.  In a case the entry is `a-b { }`.",
        "* A pair that is missing is missing: the brief's section 5 says what to do",
        "  (UNIFAC as a labelled estimate, or a fit from the student's measured data).",
        "  A record's presence is no certificate for your temperature range.",
        "",
        "| Question | File (a full link) | Holds |",
        "|---|---|---|",
    ]
    for stem, title, what in FAMILIES:
        out.append("| %s | [`catalogue-%s.md`](%scatalogue-%s.md) | %s |" % (title, stem, GITHUB_AI, stem, what))
    out += ["",
            "Counts: %d reviewed components (%d without UNIFAC groups), %d aqueous species." % (len(comps), bare, len(species)),
            "Pairs: " + "; ".join("%s %d" % (h, sum(1 for n in stems(STD / "parameters" / f) if "-" in n))
                                  for f, h, _ in PAIR_MODELS if stems(STD / "parameters" / f)) + ".", ""]
    return "\n".join(out)


def outputs():
    """-> {Path: text} of every generated file of the catalogue (the index and the families)."""
    d = {OUT: render()}
    for stem, text in render_parts().items():
        d[part_path(stem)] = text
    return d


def main(argv):
    want = outputs()
    if "--check" in argv:
        bad = [str(p) for p, text in want.items()
               if not (ROOT / p).is_file() or (ROOT / p).read_text(encoding="utf-8") != text]
        extra = [p.name for p in (ROOT / PART_DIR).glob("catalogue-*.md") if PART_DIR / p.name not in want]
        if bad or extra:
            print("gen_llm_catalogue: STALE: %s differs from data/standards/ -- run bin/curate/gen_llm_catalogue.py"
                  % ", ".join(bad + ["(unexpected) " + e for e in extra]))
            return 1
        print("gen_llm_catalogue: OK: %s and %d family file(s) are fresh" % (OUT, len(want) - 1))
        return 0
    for p, text in want.items():
        (ROOT / p).write_text(text, encoding="utf-8")
    print("gen_llm_catalogue: wrote %s and %d family file(s) (%s)" % (
        OUT, len(want) - 1, ", ".join("%s %d B" % (p.name, len(t.encode())) for p, t in want.items())))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
