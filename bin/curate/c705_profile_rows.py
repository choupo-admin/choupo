#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c705_profile_rows -- the profiles along the glass bed, from native runs (C705 slice A4).

    bin/curate/c705_profile_rows.py           run (needs a built choupoBatch) and write
    bin/curate/c705_profile_rows.py --check   re-run and fail when a file on disk differs

WHAT IT RUNS.  tutorials/batch/adsorber/batch31_glass_bed_packings with the 13X
beads of 4 mm and of 1 mm (the edits of c1030_figure_rows.GLASS_BEDS, held there
to the page's presets), on scratch copies: each once on the 30 cells of the case
and once on 60.  A run writes `<t>/bed.profile` in every time directory (C706);
solutionControl keeps every second write point, 61 directories of 71 s here.

WHAT IT WRITES.
  gui/tests/fixtures/c705_profiles_beads13X_4mm.json   every instant, 30 cells
  gui/tests/fixtures/c705_profiles_beads13X_1mm.json   one instant in four
      z in m; per instant P in Pa, c_CO2 in mol/m3, q_CO2 in mol/kg.
  gui/src/ui/methods/glassZoneRecorded.json
      per bed: the positions at which c/c_in crosses 0.95 and 0.05, in m from the
      inlet, straight line between two cell centers, null where no pair of cell
      centers brackets the level; the times of the KPIs; and the same two
      positions on 60 cells at one instant (what the coarse mesh adds).
      gui/tests/glassBedProfile.test.ts holds these rows to the page's own reading
      of the fixture (gui/src/case/glassBed.ts, massTransferZone).

THE RECORDER REFUSES when a run does not exit 0, when a time directory has no
profile, when the last cell's c is not the c_out of trajectory.csv at that
instant, or when the mean of q over the cells is not its qbar (both to 1e-7).
"""
import csv, json, re, shutil, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c1030_figure_rows import GLASS, GLASS_BEDS, GLASS_FS, ROOT, run, same  # noqa: E402

FIX = ROOT / "gui/tests/fixtures"
OUT = ROOT / "gui/src/ui/methods/glassZoneRecorded.json"
BEDS = (("beads13X_4mm", 1), ("beads13X_1mm", 4))     # id, one instant in ...
MESH, MESH_T = 60, 2272.0
KPI = {"t5": "t_breakthrough_5pct_CO2", "t95": "t_breakthrough_95pct_CO2", "tst": "t_stoichiometric_CO2"}


def die(why):
    sys.exit("c705_profile_rows REFUSES: " + why)


def sig(v, n):
    return float("%.*g" % (n, v))


def bed_run(bed, cells):
    edits = list(dict(GLASS_BEDS)[bed])
    if cells != 30:
        edits.append((GLASS_FS, r"(\n\s+nCells\s+)30(;)", str(cells)))

    def edit(dst):
        for rel, pattern, value in edits:
            f = dst / rel
            new, n = re.subn(pattern, lambda m: m[1] + value + (m[2] if m.re.groups > 1 else ""), f.read_text())
            if n != 1:
                die("the line %r of %s changed" % (pattern, rel))
            f.write_text(new)

    dst, out = run("choupoBatch", GLASS, edit)
    k = json.loads(re.search(r'"kpis"\s*:\s*\{\s*"bed"\s*:\s*(\{[^}]*\})', out).group(1))
    traj = {float(r["t"]): r for r in csv.DictReader(open(dst / "trajectory.csv"))}
    c_in = float(list(traj.values())[-1]["bed.c_out_CO2"]) / k["c_out_over_cin_final_CO2"]
    rows, z = [], None
    for d in sorted((d for d in dst.iterdir() if re.fullmatch(r"[0-9.]+", d.name)), key=lambda d: float(d.name)):
        f, t = d / "bed.profile", float(d.name)
        if not f.exists():
            die("%s/ has no bed.profile" % d.name)
        lines = f.read_text().split("\n")
        head = lines[1].split()
        cols = dict(zip(head, zip(*([float(x) for x in r.split()] for r in lines[2:] if r))))
        z, c, q = cols["z"], cols["c_CO2"], cols["q_CO2"]
        if abs(c[-1] - float(traj[t]["bed.c_out_CO2"])) > 1e-7 * c_in:
            die("the last cell of %s at %s s is not the outlet of the trajectory" % (bed, d.name))
        if abs(sum(q) / len(q) - float(traj[t]["bed.qbar_CO2"])) > 1e-7:
            die("the mean of q of %s at %s s is not qbar" % (bed, d.name))
        rows.append((t, cols["P"], c, q))
    shutil.rmtree(dst.parent, ignore_errors=True)
    return k, c_in, z, rows


def crossing(z, y, level):
    for j in range(len(z) - 1):
        if y[j] >= level > y[j + 1]:
            return sig(z[j] + (y[j] - level) / (y[j] - y[j + 1]) * (z[j + 1] - z[j]), 7)
    return None


def zone(z, c, c_in):
    r = [v / c_in for v in c]
    return [crossing(z, r, 0.95), crossing(z, r, 0.05)]


def build():
    files, beds = {}, []
    for bed, every in BEDS:
        k, c_in, z, rows = bed_run(bed, 30)
        _, c60, z60, fine = bed_run(bed, MESH)
        at = next(r for r in fine if r[0] == MESH_T)
        beds.append({"id": bed, **{n: sig(k[key], 9) for n, key in KPI.items()},
                     "rows": [[t, *zone(z, c, c_in)] for t, _, c, _ in rows],
                     "mesh": {"nCells": MESH, "t": MESH_T, "zone": zone(z60, at[2], c60)}})
        kept = [r for i, r in enumerate(rows) if i % every == 0]
        files[FIX / ("c705_profiles_%s.json" % bed)] = {
            "_comment": "ENGINE OUTPUT of %s, packing %s: <t>/bed.profile of choupoBatch, one instant in %d. "
                        "Written by bin/curate/c705_profile_rows.py." % (GLASS, bed, every),
            "packing": bed, "z": list(z), "t": [r[0] for r in kept],
            "P": [[sig(v, 9) for v in r[1]] for r in kept],
            "c": [[sig(v, 7) for v in r[2]] for r in kept], "q": [[sig(v, 7) for v in r[3]] for r in kept]}
    files[OUT] = {"case": GLASS, "what": "rows: t in s, then where c/c_in is 0.95 and where it is 0.05, m from the inlet; t5, t95 and tst in s",
                  "beds": beds}
    return files


def text(d):
    """One line per row, so that a diff reads."""
    s = json.dumps(d, separators=(",", ":"), ensure_ascii=False)
    return s.replace("],[", "],\n[").replace(',"', ',\n"') + "\n"


def main():
    files = build()
    bad = []
    for path, d in files.items():
        rel = path.relative_to(ROOT)
        if "--check" in sys.argv[1:]:
            if not path.exists() or not same(json.loads(path.read_text()), json.loads(text(d))):
                bad.append(str(rel))
        else:
            path.write_text(text(d))
            print("wrote %s (%d bytes)" % (rel, path.stat().st_size))
    if bad:
        sys.exit("c705_profile_rows: stale, re-run the recorder: " + ", ".join(bad))
    if "--check" in sys.argv[1:]:
        print("c705_profile_rows OK: %d files equal a fresh run" % len(files))


if __name__ == "__main__":
    main()
