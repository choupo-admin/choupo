# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""bed_profiles -- a fixed bed leaves the profile it announces, in every time directory (C706).

THE REAL DEFECT.  The log of a fixedBedAdsorber run announced `<t>/<unit>.profile` and the
run left it in NONE of its time directories: the unit wrote the file, and the snapshot
writer then replaced the whole directory (batch30: 42 directories, one profile, in `0/`).
The numbers were right, so no golden saw it.

A pure reader, no gate of its own: `check_fixed_bed_scheme` (arm PROFILES) and
`check_batch_dense_output` (arm (f)) call `check()` on a run they already made, and
`teeth()` proves that the reader still sees a missing file, a row too many and a changed
number.

THE CASE COPY MUST HOLD NO `solution.log` AND NO TIME DIRECTORY BEFORE THE RUN: the log
APPENDS across runs, and it is read here as the list of the directories THIS run published
(`fresh()` removes both).

`check(case, beds, stdout)`, `beds` = {unit: number of cells}, returns the findings:
  1. every directory `solution.log` lists holds `<unit>.profile` for every bed;
  2. no `*.profile` anywhere else, `0/` aside, and no `.tmp_*` directory left;
  3. each profile has one row per cell, as wide as its header, z at the cell centers;
  4. ONE NUMBER: the last row's `c_<i>` is `c_out_<i>`, the mean of `q_<i>` is `qbar_<i>`
     and (thermal) the last `T` is `T_out`, in the row of `trajectory.csv` at that time and
     in `extras {}` of `<t>/internalStates/<unit>`; 1e-8 relative (the CSV prints 9
     significant digits, the profile 10);
  5. the stdout announces the file, bed by bed.
"""
import csv
import re
import shutil
from pathlib import Path

REL = 1.0e-8      # the CSV rounds at 5e-9 relative, the profile at 5e-10
FLOOR = 1.0e-10   # of the column's largest value: a mean of rounded cells


def _is_time(p):
    return p.is_dir() and not p.is_symlink() and re.fullmatch(r"[0-9.eE+-]+", p.name) is not None


def fresh(case):
    """Remove what an earlier run left: the time directories (never `0/`) and solution.log."""
    case = Path(case)
    for d in list(case.iterdir()):
        if _is_time(d) and d.name != "0":
            shutil.rmtree(d)
    (case / "solution.log").unlink(missing_ok=True)


def published(case):
    """The time directories this run says it published, in order (solution.log)."""
    p = Path(case) / "solution.log"
    if not p.exists():
        return []
    return [ln.split()[0] for ln in p.read_text().splitlines() if ln.strip() and not ln.startswith("#")]


def _profile(path):
    """(column names, rows of numbers) of one profile file."""
    lines = [ln.split() for ln in path.read_text().splitlines() if ln.strip() and not ln.startswith("#")]
    return lines[0], [[float(x) for x in ln] for ln in lines[1:]]


def _extras(path):
    """`extras {}` of one holdup record, {name: value}."""
    text = re.sub(r"/\*.*?\*/", "", path.read_text(), flags=re.S)   # the banner names the block too
    m = re.search(r"\bextras\s*\{([^}]*)\}", text)
    out = {}
    for name, val in re.findall(r"(\S+)\s+([^\s;]+)\s*;", m.group(1) if m else ""):
        try:
            out[name] = float(val)
        except ValueError:
            pass
    return out


def check(case, beds, stdout):
    case = Path(case)
    dirs = published(case)
    bad = []
    if not dirs:
        return ["no time directory was published (solution.log is empty or missing)"]
    missing = {b: [d for d in dirs if not (case / d / f"{b}.profile").is_file()] for b in beds}
    for b, ds in missing.items():
        if ds:
            bad.append(f"{len(ds)} of {len(dirs)} time directories lack {b}.profile:"
                       f" {' '.join(ds)}")
    allowed = {case / d / f"{b}.profile" for d in dirs + ["0"] for b in beds}
    for p in sorted(case.rglob("*.profile")):
        if "latest" not in p.relative_to(case).parts and p not in allowed:
            bad.append(f"{p.relative_to(case)} sits outside the time directories this run published")
    bad += [f"{p.name}/ was left behind" for p in sorted(case.glob(".tmp_*"))]
    for b in beds:
        said = re.search(r"\[fixedBedAdsorber '" + re.escape(b) + r"'\] axial profiles: <t>/"
                         + re.escape(b) + r"\.profile in every <t>/", stdout)
        if not said:
            bad.append(f"the run does not announce `<t>/{b}.profile in every <t>/`")

    rows = {}
    with open(case / "trajectory.csv") as f:
        rd = csv.DictReader(f)
        for r in rd:
            rows[float(r["t"])] = r
    for d in dirs:
        t = float(d)
        near = min(rows, key=lambda x: abs(x - t))
        if abs(near - t) > 1.0e-6 * max(1.0, abs(t)):
            bad.append(f"{d}/: trajectory.csv has no row at that time")
            continue
        for b, n in beds.items():
            if d in missing[b]:
                continue
            try:
                head, cells = _profile(case / d / f"{b}.profile")
            except (ValueError, IndexError) as e:
                bad.append(f"{d}/{b}.profile does not read as a table ({e})")
                continue
            if len(cells) != n or any(len(r) != len(head) for r in cells):
                bad.append(f"{d}/{b}.profile has {len(cells)} rows for {n} cells, widths"
                           f" {sorted({len(r) for r in cells})} for {len(head)} columns")
                continue
            z = [r[0] for r in cells]
            dz = 2.0 * z[0]
            if any(abs(zj - (j + 0.5) * dz) > 1.0e-8 * dz * n for j, zj in enumerate(z)):
                bad.append(f"{d}/{b}.profile: z is not the {n} cell centers")
            extras = _extras(case / d / "internalStates" / b)
            compared = {"trajectory.csv": set(), "the holdup record": set()}
            for k, col in enumerate(head[1:], 1):
                v = [r[k] for r in cells]
                if col.startswith("c_"):
                    name, mine = "c_out_" + col[2:], v[-1]
                elif col.startswith("q_"):
                    name, mine = "qbar_" + col[2:], sum(v) / n
                elif col == "T":
                    name, mine = "T_out", v[-1]
                else:
                    continue
                floor = FLOOR * max(abs(x) for x in v)
                for where, val in (("trajectory.csv", rows[near].get(f"{b}.{name}")),
                                   ("the holdup record", extras.get(name))):
                    if val in (None, ""):
                        continue
                    compared[where].add(name.split("_")[0])
                    if not abs(mine - float(val)) <= REL * abs(float(val)) + floor:
                        bad.append(f"{d}/{b}.profile gives {name} = {mine:.10g}, {where} at the same"
                                   f" instant {float(val):.10g}")
            for where, kinds in compared.items():
                if not {"c", "qbar"} <= kinds:
                    bad.append(f"{d}/{b}.profile: {where} gives no c_out or no qbar to compare with")
    return bad


def teeth(case, beds, stdout):
    """Sabotage the run's OWN output, without a build, one file at a time, and restore it: the
    findings `check` must name and did not."""
    case = Path(case)
    b = next(iter(beds))
    d = published(case)[len(published(case)) // 2]
    p = case / d / f"{b}.profile"
    if not p.is_file():
        return []                 # already reported by check()
    good = p.read_text()
    lines = good.splitlines()
    row = lines[-1].split()
    qk = next(k for k, c in enumerate(lines[1].split()) if c.startswith("q_"))
    row[qk] = repr(float(row[qk]) * 1.001 + 1.0e-3)
    out = []
    for what, text, word in (("a missing profile", None, "lack"),
                             ("a row too many", good + lines[-1] + "\n", "rows for"),
                             ("one q changed", "\n".join(lines[:-1] + [" ".join(row)]) + "\n", "qbar_")):
        if text is None:
            p.unlink()
        else:
            p.write_text(text)
        if not any(word in f and f"{b}.profile" in f and d in f for f in check(case, beds, stdout)):
            out.append(f"the profile reader does not see {what} ({d}/{b}.profile)")
        p.write_text(good)
    return out
