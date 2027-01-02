#!/usr/bin/env python3
# =============================================================================
#        \|/       C hemicals     | Open-source, glass-box chemical process simulator
#       \\|//      H eat-transfer | https://choupo.org
#      \\\|///     O perations    |
#       \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
#        \|/       P roperties    | Licence: GPL-3.0-or-later
#         |        O ptimization  |
#        /|\                      |
# -------------------------------------------------------------------------------
#     SPDX-License-Identifier: GPL-3.0-or-later
#     Credit and attribution: see AUTHORS
#     Required legal notices:  see NOTICE
# =============================================================================
"""record_schema_report -- compare records with gui/schemas/records/*.schema.json
and LIST what differs.  A report, not a gate: it always exits 0.

  bin/curate/record_schema_report.py                 the catalogue (data/standards)
  bin/curate/record_schema_report.py --cases DIR     records inside cases under DIR
                                                     (constant/components, species,
                                                     chemistry, parameters/...)
  bin/curate/record_schema_report.py FILE.dat ...    single records (kind from path)
  options: --kind K (only one kind), --files (name the files per finding),
           --top N (findings shown per list, default 15)

For each kind: records read, then six lists with counts --
  unknown    keys the schema does not have (the engine ignores them silently)
  missing    keys the schema marks required and the record lacks
  metadata   keys the engine does not read by design; a gate, the GUI or
             people do (source, curation, review, recordType, ...)
  guard      keys that declare a unit or convention the engine assumes
             without checking (the schema holds the one value it implements)
  dead       keys nobody reads, or a second home of a quantity
  duplicate  keys present that are a second spelling or home of a quantity
  badType    values whose form (number, word, list, block) is not the
             schema's type
  badGuard   guard keys whose value is not the one the engine assumes (a
             unit written differently is NOT converted)
  lawType, lawMissing, lawUnknown
             (component, salt, mineral) a property-law block whose type no
             engine registry has, a key its type needs, a key its type does
             not read -- against gui/schemas/records/lawTypes.json
"""
import argparse
import collections
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import record_schemas as R  # noqa: E402

LISTS = R.LISTS


def collect(items, only=None):
    schemas = R.load_schemas()
    import record_law_types
    laws = record_law_types.load()
    n = collections.Counter()
    found = {k: {l: collections.defaultdict(list) for l in LISTS} for k in R.KINDS}
    skipped = collections.Counter()
    for path, rel in items:
        try:
            rec = R.parse_file(path)
        except Exception as e:                       # noqa: BLE001
            skipped[f"parse error: {e}"] += 1
            continue
        kind = R.classify(rec, rel)
        if kind is None or kind not in schemas:
            skipped["/".join(Path(rel).parts[:2 if rel.startswith("parameters") else 1])] += 1
            continue
        if only and kind != only:
            continue
        n[kind] += 1
        res = R.compare(rec, schemas[kind])
        if kind in R.LAW_KINDS:
            res.update(R.compare_laws(rec, laws))
        for l in LISTS:
            for key in res[l]:
                found[kind][l][key].append(str(path))
    return n, found, skipped


def report(n, found, skipped, top, files):
    total = collections.Counter()
    for kind in R.KINDS:
        if not n[kind]:
            continue
        print(f"\n== {kind}: {n[kind]} records")
        for l in LISTS:
            d = found[kind][l]
            hits = sum(len(v) for v in d.values())
            total[l] += hits
            print(f"  {l:9s} {len(d):4d} keys, {hits:6d} occurrences")
            for key, paths in sorted(d.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:top]:
                ex = Path(paths[0]).name
                print(f"      {len(paths):5d}  {key}   (e.g. {ex})")
                if files:
                    for p in paths:
                        print(f"             {p}")
            if len(d) > top:
                print(f"      ... {len(d) - top} more")
    print(f"\nrecords: {sum(n.values())} ("
          + ", ".join(f"{k} {n[k]}" for k in R.KINDS if n[k]) + ")")
    print("totals: " + ", ".join(f"{l} {total[l]}" for l in LISTS))
    if skipped:
        print("not covered by a schema: "
              + ", ".join(f"{k} {v}" for k, v in sorted(skipped.items())))


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="*")
    ap.add_argument("--cases", metavar="DIR")
    ap.add_argument("--kind", choices=R.KINDS)
    ap.add_argument("--files", dest="show", action="store_true")
    ap.add_argument("--top", type=int, default=15)
    a = ap.parse_args()
    if a.files:
        items = []
        for f in a.files:
            p = Path(f).resolve()
            s = p.as_posix()
            rel = (s.split("/constant/", 1)[1] if "/constant/" in s
                   else s.split("/data/standards/", 1)[1] if "/data/standards/" in s
                   else p.parent.name + "/" + p.name)
            items.append((p, rel))
    elif a.cases:
        items = R.case_files(a.cases)
    else:
        items = R.catalogue_files()
    report(*collect(items, a.kind), a.top, a.show)
    return 0


if __name__ == "__main__":
    sys.exit(main())
