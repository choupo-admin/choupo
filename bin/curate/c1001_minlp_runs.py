#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1001_minlp_runs -- writes gui/src/ui/methods/optimizersMinlpTable.json (BACKLOG C1001).

    bin/curate/c1001_minlp_runs.py           read the goldens, run the recorded copies, write the table
                                             (two long runs, about half an hour on a busy laptop)
    bin/curate/c1001_minlp_runs.py --check   do it again and fail when the table on disk differs; the two long
                                             runs are NOT made again (see below)

What the MINLP section of the chapter `optimizers` reads, in ONE file:

  * GOLDEN ROWS of six shipped cases (optim06, optim07, optim13, optim14, optim15, optim17), copied from
    their `expected` files as recorded; nothing is recomputed here.
  * WHAT THE CASES DECLARE (their dictionaries, read as text): the integer box of optim06's stage count,
    the candidate lists of optim14's superstructure (stage count, reflux candidates, the candidates of each
    feed), the two declared variables with their start, the component count of each case, the two
    purities and feed fractions of optim14, and the three boxes and two weights of optim17.
  * COUNTS from those lists by the ENGINE's own admissibility rule (the refusals `nb.inadmissible` of
    src/outerDriver/OptimizationDriverColumn.cpp: an ordinary column of N stages inside the
    superstructure needs N >= 3, its reflux on a declared candidate, each feed on stage 2..N and on a
    declared candidate): the number of ordinary columns of the posed problem, by enumeration.
  * RECORDED RUNS of scratch copies (the tracked tree is not touched):
      - `optim06_integer_stages` without its outerDict and with `nStages 12.5;`: the exit code, the
        stage count and feed stage of the result JSON, and how many output lines name the count;
      - `optim14_column_relaxation_mt1` whole: the listing of the relaxation's variables, the end line of
        each relaxed step, the relaxed answer with its shares, every row of the neighbourhood of ordinary columns, the best
        row, the gap and the replay.  LONG: `--check` stops the run when the neighbourhood starts
        and keeps the rows on disk, after holding the best one to the golden rows (the suite runs the
        same case whole);
      - the PAPER'S DESIGN in the model of optim14: an ordinary column of 30 active stages with the feeds
        on stages 12 and 19 from the bottom, R and D optimised for the least R under the same two purities;
      - `optim17_integer_search_column` as shipped (the neighbourhood search: every row, in the order of the
        run, with the start and the block of the log it stands in) and with `integerSearch exhaustive;` (every
        combination, kept as a map of status and objective over the box): what each solved, its answer and the
        sentence it ends with.  The exhaustive run is LONG: `--check` keeps its rows on disk, after holding
        its best to the golden rows of the shipped case.
  * TWO SENTENCES OF THE ENGINE on the relaxed optimum, read from the source lines that print them.

Needs the built engine of this tree (CHOUPO_SOLVE=<path>/choupoSolve for another build).
"""
import json, os, pty, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
T = ROOT / "tutorials/steady/optimisation"
OUT = ROOT / "gui/src/ui/methods/optimizersMinlpTable.json"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (ROOT / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

CASES = {
    "optim06": ("optim06_integer_stages", ["nStages", "feedStage", "R", "V_strip"]),
    "optim07": ("optim07_mads_mixed_column", ["nStages", "feedStage", "R", "V_strip"]),
    "optim13": ("optim13_column_relaxation_biegler", ["nStages", "feedStage", "R"]),
    "optim14": ("optim14_column_relaxation_mt1", ["nStages", "feedStage", "R", "D", "B", "x_D_benzene", "x_B_benzene"]),
    "optim15": ("optim15_column_relaxation_optim06_twin", ["nStages", "feedStage", "R", "Q_reboiler_kW"]),
    "optim17": ("optim17_integer_search_column", ["nStages", "feedStage", "R", "V_strip", "x_D_LK"]),
}
#  Viswanathan and Grossmann 1993, Table XV: the paper's design of MT1 (30 trays, the feeds from the bottom).
PAPER_STAGES, PAPER_FEEDS_FROM_BOTTOM = 30, {"feed1": 12, "feed2": 19}
#  The walk starts each pair from the reflux of its neighbor, the map from the declared one: the same local optimum
#  is reached to the tolerance of the local method, not to the last digit.
MAP_TOLERANCE = 1e-5


def golden(case, kind, name, key):
    for ln in (T / case / "expected").read_text().splitlines():
        p = ln.split()
        if len(p) >= 4 and p[0] == kind and p[1] == name and p[2] == key:
            return float(p[3])
    sys.exit(f"{case}: no golden row {kind} {name} {key}")


def strip_comments(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"//[^\n]*", "", text)


def one(pattern, text, what):
    m = re.search(pattern, text, flags=re.S)
    if not m:
        sys.exit("not found: " + what)
    return m


def feed_flows(case):
    """Component molar flows (kmol/h, as written) of every feed stream under 0/ that declares them."""
    out = {}
    for f in sorted((T / case / "0").iterdir()):
        if not f.name.startswith("feed"):
            continue
        m = re.search(r"componentMolarFlows\s*\{([^}]*)\}", strip_comments(f.read_text()), flags=re.S)
        if m:
            out[f.name] = {k: float(v) for k, v in re.findall(r"([A-Za-z][\w-]*)\s+([0-9.eE+-]+)\s*kmol/h;", m.group(1))}
    if not out:
        sys.exit(f"{case}: no feed with componentMolarFlows read")
    return out


def declared():
    o6 = strip_comments((T / CASES["optim06"][0] / "system/outerDict").read_text())
    box = one(r"operation\.nStages;\s*integer\s+true;\s*min\s+(\d+);\s*max\s+(\d+);", o6, "optim06 integer box")
    rbox = one(r"operation\.refluxRatio;\s*min\s+([0-9.]+);\s*max\s+([0-9.]+);", o6, "optim06 reflux box")
    c14 = CASES["optim14"][0]
    f14 = strip_comments((T / c14 / "system/flowsheetDict").read_text())
    o14 = strip_comments((T / c14 / "system/outerDict").read_text())
    n_sup = int(one(r"\bnStages\s+(\d+);", f14, "optim14 nStages").group(1))
    reflux = [int(s) for s in re.findall(r"stage (\d+);", one(r"refluxReturn\s*\((.*?)\);", f14, "refluxReturn").group(1))]
    feeds = {}
    for m in re.finditer(r"\{\s*stream (\w+);\s*stages\s*\((.*?)\);\s*\}", f14, flags=re.S):
        feeds[m.group(1)] = [int(s) for s in re.findall(r"stage (\d+);", m.group(2))]
    if len(feeds) != 2:
        sys.exit("optim14: two feeds with candidate lists expected")
    r_start = float(one(r"\brefluxRatio\s+([0-9.eE+-]+);", f14, "optim14 refluxRatio").group(1))
    variables = re.findall(r"path\s+(units\[0\]\.operation\.\w+);", o14)
    purity = {k: float(v) for k, v in re.findall(r"kpi\s+(distillate|bottoms)\.x_benzene;\s*at(?:Least|Most)\s+([0-9.eE+-]+);", o14)}
    if set(purity) != {"distillate", "bottoms"}:
        sys.exit("optim14: the two purity limits were not read from outerDict")
    o17 = strip_comments((T / CASES["optim17"][0] / "system/outerDict").read_text())
    box17 = {m.group(1): {"integer": bool(m.group(2)), "min": float(m.group(3)), "max": float(m.group(4)), "initial": float(m.group(5))}
             for m in re.finditer(r"operation\.(\w+);\s*(integer\s+true;)?\s*min\s+([0-9.]+);\s*max\s+([0-9.]+);\s*initial\s+([0-9.]+);", o17)}
    if sorted(k for k, v in box17.items() if v["integer"]) != ["feedStage", "nStages"] or len(box17) != 3:
        sys.exit("optim17: two integer variables and one continuous one expected")
    weights = {k: float(v) for k, v in re.findall(r"kpi column01\.(\w+);\s*weight\s+([0-9.]+);", o17)}
    return {
        "optim17": {"variables": box17, "weights": weights,
                    "purity": float(one(r"kpi column01\.x_D_LK;\s*atLeast\s+([0-9.]+);", o17, "optim17 purity").group(1))},
        "optim06": {"nStagesMin": int(box.group(1)), "nStagesMax": int(box.group(2)),
                    "refluxMin": float(rbox.group(1)), "refluxMax": float(rbox.group(2)),
                    "feedFlows_kmol_h": feed_flows(CASES["optim06"][0])},
        "optim14": {"nSuperstructure": n_sup, "refluxCandidates": reflux, "feedCandidates": feeds,
                    "declaredVariables": variables, "refluxStart": r_start, "purity": purity,
                    "feedFlows_kmol_h": feed_flows(c14)},
    }


def admissible_columns(n_sup, reflux, feeds):
    """Ordinary columns of the posed problem, by the engine's three refusals
    (OptimizationDriverColumn.cpp, nb.inadmissible), enumerated: N stages, each feed b from the bottom."""
    total, per_count = 0, {}
    names = sorted(feeds)
    for n in range(1, n_sup + 1):
        if n < 3 or (n_sup - n + 1) not in reflux:
            continue
        ways = 1
        for name in names:
            ok = 0
            for b in range(-2, n_sup + 3):
                s = n - b + 1
                if s < 2 or s > n or (n_sup - b + 1) not in feeds[name]:
                    continue
                ok += 1
            ways *= ok
        if ways:
            per_count[n] = ways
            total += ways
    return total, per_count


def run_half_tray():
    case = T / CASES["optim06"][0]
    tmp = Path(tempfile.mkdtemp(prefix="c1001_"))
    dst = tmp / case.name
    shutil.copytree(case, dst)
    (dst / "system/outerDict").unlink()
    f = dst / "system/flowsheetDict"
    s, n = re.subn(r"(\bnStages\s+)\d+;", r"\g<1>12.5;", f.read_text())
    if n != 1:
        sys.exit("optim06: nStages not found once in flowsheetDict")
    f.write_text(s)
    p = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    out = p.stdout + p.stderr
    row = re.search(r'"column01": \{[^}]*\}', out, flags=re.S)
    block = row.group(0) if row else out
    g = lambda k: one(r'"' + k + r'": ([0-9.eE+-]+)', block, "half tray " + k).group(1)
    naming = [ln for ln in out.splitlines() if "12.5" in ln]
    shutil.rmtree(tmp, ignore_errors=True)
    return {"case": case.name, "edit": "system/outerDict removed; flowsheetDict `nStages 12.5;`",
            "written": 12.5, "exitCode": p.returncode, "nStages": float(g("nStages")), "feedStage": float(g("feedStage")),
            "linesNamingTheCount": len(naming)}


def scratch(case, edits=()):
    """A copy of a case in a scratch directory, with text edits [(file, pattern, replacement)], each found once."""
    dst = Path(tempfile.mkdtemp(prefix="c1001_")) / case.name
    shutil.copytree(case, dst)
    for rel, pat, rep in edits:
        f = dst / rel
        s, n = re.subn(pat, rep, f.read_text(), flags=re.S)
        if n != 1:
            sys.exit(f"{case.name}: {pat!r} found {n} times in {rel}")
        f.write_text(s)
    return dst


NUM = r"[-+]?[0-9.]+(?:e[-+]?[0-9]+)?"


def run_mt1(whole):
    """The run of optim14, read line by line; stopped at the first neighbour unless `whole`."""
    dst = scratch(T / CASES["optim14"][0])
    #  A pseudo-terminal, so that the engine writes line by line (into a pipe it writes in large blocks).
    master, slave = pty.openpty()
    proc = subprocess.Popen([str(BIN)], cwd=dst, env=ENV, stdout=slave, stderr=subprocess.DEVNULL)
    os.close(slave)
    lines, pending = [], ""
    while True:
        try:
            chunk = os.read(master, 65536).decode("utf-8", "replace")
        except OSError:
            break
        if not chunk:
            break
        pending += chunk.replace("\r", "")
        *new, pending = pending.split("\n")
        lines += new
        if not whole and any("order of evaluation" in ln for ln in new):
            proc.terminate()   # this generator's own child
            break
    code = proc.wait()
    os.close(master)
    shutil.rmtree(dst.parent, ignore_errors=True)
    if whole and code != 0:
        sys.exit(f"optim14: the run ended with exit code {code}")
    text = "\n".join(lines)

    variables = [{"path": m[0], "lower": float(m[1]), "upper": float(m[2]), "start": float(m[3])}
                 for m in re.findall(rf"^\s*variable:\s+(\S+)\s+\[({NUM}), ({NUM})\]\s+start ({NUM})", text, flags=re.M)]
    shares = {}
    for m in re.finditer(r"^\s*(reflux shares|feed '(\w+)' shares):(.*)$", text, flags=re.M):
        stages = [int(x) for x in re.findall(r"stage (\d+) \(", m.group(3))]
        shares["reflux" if m.group(2) is None else m.group(2)] = {"first": stages[0], "last": stages[-1], "count": len(stages)}
    if len(variables) != 2 or len(shares) != 3:
        sys.exit("optim14: the run's listing of the relaxation's variables was not read")

    def step(name):
        return next((x.strip() for x in lines if x.startswith("  " + name + ":") and "column solves" in x), None) or sys.exit(f"optim14: no end line of {name}")

    head = {"case": dst.name, "variables": variables, "shares": shares,
            "looseLine": step("LOOSE"), "tightLine": step("TIGHT"),
            "tightConverged": ": converged (" in step("TIGHT"),
            "relaxed": relaxed_answer(text), "relaxedShares": relaxed_shares(text)}
    #  The printed shares give the printed count of active stages, N_s - k + 1 for the reflux on stage k,
    #  within the four decimals the run prints them with.
    r = head["relaxedShares"]["reflux"]
    n_sup = declared()["optim14"]["nSuperstructure"]
    n_active = sum(q * (n_sup - k + 1) for k, q in enumerate(r["share"], r["first"]))
    if abs(n_active - head["relaxed"]["nActive"]) > 5e-5 * sum(n_sup - k + 1 for k in range(r["first"], r["last"] + 1)):
        sys.exit(f"optim14: the relaxed reflux shares give {n_active} active stages, not {head['relaxed']['nActive']}")
    if not whole:
        return head, None

    rows = []
    for m in re.finditer(rf"^\s+(\d+)  ((?:\d+ \[\d+\],?)+)\s+([AB])(\*?)\s+({NUM})\s+({NUM})\s+({NUM})\s+(.*?)(yes|NO)\s+(\d+)\s+(\d+)\s+[0-9a-f]{{16}}$", text, flags=re.M):
        rows.append({"stages": int(m[1]), "feeds": [int(x) for x in re.findall(r"\[(\d+)\]", m[2])], "start": m[3], "won": m[4] == "*",
                     "objective": float(m[5]), "R": float(m[6]), "feasible": m[9] == "yes", "solves": int(m[11])})
    skipped = re.findall(r"^\s+(\d+)  (?:\d+ \[\d+\],?)+\s+--\s+SKIPPED, not run", text, flags=re.M)
    by = {}
    for q in rows:
        c = by.setdefault(q["stages"], {"stages": q["stages"], "columns": set(), "feasible": set(), "solves": 0, "leastR": None})
        c["columns"].add(tuple(q["feeds"])); c["solves"] += q["solves"]
        if q["feasible"]:
            c["feasible"].add(tuple(q["feeds"]))
            c["leastR"] = q["R"] if c["leastR"] is None else min(c["leastR"], q["R"])
    counts = [dict(c, columns=len(c["columns"]), feasible=len(c["feasible"]), skipped=0) for c in by.values()]
    counts += [{"stages": int(n), "columns": 0, "feasible": 0, "skipped": skipped.count(n), "solves": 0, "leastR": None} for n in sorted(set(skipped))]
    counts.sort(key=lambda c: c["stages"])
    b = one(rf"BEST ORDINARY COLUMN: (\d+) stages, feed ([^\n]*?), start ([AB]); objective ({NUM})", text, "optim14 best column")
    gap = one(rf"GAP: relaxed \((\w+)\) objective - best enumerated = ({NUM})", text, "optim14 gap")
    nb = {"order": [int(x) for x in one(r"order of evaluation[^:]*:([ \d]+)", text, "optim14 order").group(1).split()],
          "counts": counts,
          "columnSolves": int(one(r"neighbourhood column solves (\d+)", text, "optim14 neighbourhood solves").group(1)),
          "best": {"stages": int(b[1]), "feedsFromBottom": [int(x) for x in re.findall(r"\((\d+) from the bottom\)", b[2])],
                   "start": b[3], "objective": float(b[4])},
          "gap": float(gap[2]),
          "replayIdentical": "IDENTICAL (bit for bit)" in text}
    if sum(c["columns"] + c["skipped"] for c in counts) != 9 * len(counts):
        sys.exit("optim14: the rows of the neighbourhood were not all read")
    return head, nb


def relaxed_answer(text):
    """The relaxed answer, as the run prints it before the neighbourhood."""
    tail = text[text.index("=  Relaxed answer  ="):]
    m = one(rf"objective ({NUM});  nStagesActive ({NUM})", tail, "optim14 relaxed objective and count")
    return {"objective": float(m[1]), "nActive": float(m[2]),
            "largestFractionalShare": float(one(rf"largest fractional share ({NUM})", tail, "optim14 fractional share").group(1)),
            "columnSolves": int(one(r"column solves (\d+)", tail, "optim14 relaxed solves").group(1))}


def relaxed_shares(text):
    """The reflux shares and the shares of each feed at the relaxed answer, one per candidate stage, as printed."""
    tail = text[text.index("=  Relaxed answer  ="):]
    out = {}
    for m in re.finditer(r"^  (?:c   |phi\[(\w+)\] )stages (\d+)\.\.(\d+):  ([0-9. ]+)$", tail, flags=re.M):
        share = [float(x) for x in m[4].split()]
        if len(share) != int(m[3]) - int(m[2]) + 1 or abs(sum(share) - 1) > 5e-5 * len(share):
            sys.exit("optim14: a line of relaxed shares was not read whole")
        out[m[1] or "reflux"] = {"first": int(m[2]), "last": int(m[3]), "share": share}
    if sorted(out) != ["feed1", "feed2", "reflux"]:
        sys.exit("optim14: the relaxed shares of the reflux and of the two feeds were not all read")
    return out


def run_paper_design():
    """The paper's design in the model of optim14: the least R of an ordinary column with its stages and feeds."""
    n = PAPER_STAGES
    feeds = " ".join("{ stream %s; stage %d; }" % (k, n - b + 1) for k, b in PAPER_FEEDS_FROM_BOTTOM.items())
    dst = scratch(T / CASES["optim14"][0], [
        ("system/flowsheetDict", r"nStages\s+39;.*?(?=refluxRatio\s+1\.8;)", f"nStages {n};\n            feeds ( {feeds} );\n            "),
        ("system/outerDict", r"method\s+columnRelaxation;", "method  interiorPoint;"),
        ("system/outerDict", r"\{ kpi column01\.nStagesActive;[^}]*\}", ""),
        ("system/outerDict", r"options\s*\{[^}]*\}", "options { maxIter 200; }")])
    p = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("optim14, the paper's design: exit code %d" % p.returncode)
    block = one(r'"column01": (\{[^}]*"R":[^}]*\})', p.stdout, "the paper's design: the kpis").group(1)
    g = lambda k: float(one(r'"' + k + rf'": ({NUM})', block, "paper's design " + k).group(1))
    shutil.rmtree(dst.parent, ignore_errors=True)
    return {"stages": n, "feedsFromBottom": list(PAPER_FEEDS_FROM_BOTTOM.values()), "R": round(g("R"), 6),
            "D_kmol_h": round(3600 * g("D"), 4),
            "edit": "an ordinary column: nStages 30, feed1 on stage 19 and feed2 on stage 12 (12 and 19 from the bottom); method interiorPoint on R and D, the objective R"}


WHY = {"one integer moved": "one", "two integers moved": "two"}


def walk_order(out):
    """The rows of the walk in the order of the log, each with the start it belongs to, the block of the log it
    stands in (0 for the start's own point, then 1, 2, ... for each heading of that start), what the block
    moved, and whether the log marks it as the best so far."""
    rows, start, block, move = [], 0, 0, None
    for ln in out[out.index("=  Integer search  ="):out.index("Integer search: ")].splitlines():
        if h := re.match(r"^  -- (.*\S)\s*$", ln):
            if s := re.fullmatch(r"start (\d+)", h[1]):
                start, block, move = int(s[1]), 0, "start"
            elif h[1] in WHY:
                block, move = block + 1, WHY[h[1]]
            else:
                sys.exit(f"optim17: a heading of the walk was not read: {h[1]!r}")
        elif q := re.match(rf"^\s+(\d+)\s+(\d+)\s+(-|{NUM})\s+(solved|infeasible|failed)(\s+<- best so far)?\s*$", ln):
            rows.append({"stages": int(q[1]), "feed": int(q[2]), "status": q[4], "start": start, "block": block,
                         "move": move, "bestSoFar": q[5] is not None})
    return rows


def map_of(rows):
    """Every pair of the box as a grid: status and objective of [stage count][feed stage]."""
    stages, feeds = sorted({q["stages"] for q in rows}), sorted({q["feed"] for q in rows})
    at = {(q["stages"], q["feed"]): q for q in rows}
    if len(at) != len(stages) * len(feeds):
        sys.exit(f"optim17: {len(at)} pairs do not fill a grid of {len(stages)} by {len(feeds)}")
    return {"stages": stages, "feeds": feeds,
            "status": [[at[n, f]["status"] for f in feeds] for n in stages],
            "objective": [[at[n, f]["objective"] for f in feeds] for n in stages]}


def hold_map(whole, near):
    """The map against the other records of the same runs: the counts, the nine pairs about the best, the least
    objective at each stage count, and every pair the walk solved."""
    m = whole["map"]
    cell = {(n, f): {"stages": n, "feed": f, "status": m["status"][i][j], "objective": m["objective"][i][j]}
            for i, n in enumerate(m["stages"]) for j, f in enumerate(m["feeds"])}
    if len(cell) != whole["combinations"]:
        sys.exit("optim17: the map does not hold every combination")
    if {s: sum(q["status"] == s for q in cell.values()) for s in whole["byStatus"]} != whole["byStatus"]:
        sys.exit("optim17: the map's status counts are not the run's")
    for q in whole["around"] + whole["leastByStages"]:
        if cell[q["stages"], q["feed"]] != q:
            sys.exit(f"optim17: the map differs from the recorded row {q}")
    for q in whole["leastByStages"]:
        if q["objective"] != min(c["objective"] for c in cell.values() if c["stages"] == q["stages"] and c["status"] == "solved"):
            sys.exit(f"optim17: the map holds a lower objective at {q['stages']} stages")
    for q in near["rows"]:
        c = cell[q["stages"], q["feed"]]
        if q["status"] == c["status"] == "solved" and abs(q["objective"] - c["objective"]) > MAP_TOLERANCE * abs(c["objective"]):
            sys.exit(f"optim17: the walk and the map differ at {q['stages']}, {q['feed']}: {q['objective']} and {c['objective']}")


def run_integer_search(exhaustive):
    edits = [("system/outerDict", r"options\s*\{ integerSearch neighbourhood; \}", "options { integerSearch exhaustive; maxSubproblems 550; }")] if exhaustive else []
    dst = scratch(T / CASES["optim17"][0], edits)
    p = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("optim17: exit code %d" % p.returncode)
    out = p.stdout
    m = one(r"Integer search: (\d+) subproblem\(s\) of (\d+) combination\(s\), (\d+) simulation", out, "optim17 summary")
    best = one(rf"Best: objective ({NUM}) at\s+\S+nStages = (\d+)\s+\S+feedStage = (\d+)\s+\S+refluxRatio = ({NUM})", out, "optim17 best")
    unknown = re.search(r"^  (\d+) of the combinations this rests on gave no state", out, flags=re.M)
    seen = {}                 # a combination tried again (exhaustive) has a second line: the last one is its answer
    for ln in (dst / "integer_search.csv").read_text().splitlines()[1:]:
        N, f, R, obj, status, _v = ln.split(",")
        seen[int(N), int(f)] = {"stages": int(N), "feed": int(f), "status": status, "objective": None if status == "failed" else round(float(obj), 4)}
    rows = list(seen.values())
    if len(rows) != int(m[1]):
        sys.exit(f"optim17: {len(rows)} combinations in the table, {m[1]} subproblems on the log")
    shutil.rmtree(dst.parent, ignore_errors=True)
    r = {"subproblems": int(m[1]), "combinations": int(m[2]), "simulations": int(m[3]),
         "best": {"objective": float(best[1]), "stages": int(best[2]), "feed": int(best[3]), "R": float(best[4])},
         "unknown": int(unknown.group(1)) if unknown else 0,
         "claim": next(x.strip() for x in out.splitlines() if x.startswith(("  Every combination was tried", "  No combination that differs"))),
         "byStatus": {s: sum(q["status"] == s for q in rows) for s in ("solved", "infeasible", "failed")}}
    if not exhaustive:
        r["starts"] = len(re.findall(r"^  -- start \d+", out, flags=re.M))
        order = walk_order(out)
        if [(q["stages"], q["feed"], q["status"]) for q in order] != [(q["stages"], q["feed"], q["status"]) for q in rows]:
            sys.exit("optim17: the rows of the log and of integer_search.csv are not the same")
        r["rows"] = [dict(q, **{k: o[k] for k in ("start", "block", "move", "bestSoFar")}) for q, o in zip(rows, order)]
    else:
        N0, f0 = r["best"]["stages"], r["best"]["feed"]
        r["around"] = [q for q in rows if abs(q["stages"] - N0) <= 1 and abs(q["feed"] - f0) <= 1]
        r["leastByStages"] = [min((q for q in rows if q["stages"] == n and q["status"] == "solved"), key=lambda q: q["objective"], default=None)
                              for n in sorted({q["stages"] for q in rows})]
        r["leastByStages"] = [q for q in r["leastByStages"] if q]
        r["map"] = map_of(rows)
    return r


def source_sentence(rel, needle, lines=1):
    """A sentence the engine prints, read from the source lines that hold it: the string literals joined,
    a name the run inserts written <name>."""
    src = (ROOT / rel).read_text().splitlines()
    for i, ln in enumerate(src):
        if needle in ln:
            chunk = "\n".join(src[i:i + lines])
            chunk = chunk[chunk.index('"'):chunk.rindex('"') + 1]
            chunk = re.sub(r'"\s*\+[^"]*\+\s*"', "<name>", chunk)
            chunk = re.sub(r'"\s*(?:<<)?\s*"', "", chunk)
            text = chunk.strip('"').replace("\\n", " ")
            return {"file": rel, "line": i + 1, "text": re.sub(r"\s+", " ", text).strip()}
    sys.exit(f"{rel}: no line with {needle!r}")


def build(check):
    d = declared()
    o14 = d["optim14"]
    total, per_count = admissible_columns(o14["nSuperstructure"], o14["refluxCandidates"], o14["feedCandidates"])
    gold = {k: {key: golden(c, "kpi", "column01", key) for key in keys} for k, (c, keys) in CASES.items()}
    gold["optim17"].update({"search_" + k: golden(CASES["optim17"][0], "kpi", "integerSearch", k)
                            for k in ("subproblems", "combinations", "exhaustive", "neighbourhood_done", "unknown")})
    gold["optim14"]["feed1_F"] = golden(CASES["optim14"][0], "stream", "feed1", "F")
    gold["optim14"]["feed2_F"] = golden(CASES["optim14"][0], "stream", "feed2", "F")
    col = "src/outerDriver/OptimizationDriverColumn.cpp"
    head, nb = run_mt1(whole=not check)
    near = run_integer_search(False)
    if check:
        disk = json.loads(OUT.read_text())
        nb, whole = disk["mt1Neighbourhood"], disk["integerSearch"]["exhaustive"]
    else:
        whole = run_integer_search(True)
    hold_map(whole, near)
    g14, g17 = gold["optim14"], gold["optim17"]
    for name, q in (("neighbourhood", near), ("exhaustive", whole)):
        if (q["best"]["stages"], q["best"]["feed"]) != (g17["nStages"], g17["feedStage"]) or abs(q["best"]["R"] - g17["R"]) > 1e-3:
            sys.exit(f"optim17: the best design of the {name} run is not the golden one")
    if nb["best"]["stages"] != g14["nStages"] or abs(nb["best"]["objective"] - g14["R"] - g14["nStages"]) > 2e-4:
        sys.exit("optim14: the best column of the recorded neighbourhood is not the golden one; run the generator without --check")
    data = {
        "_comment": "Written by bin/curate/c1001_minlp_runs.py (C1001): golden rows of six optimisation cases, what "
                    "their dictionaries declare, counts by the engine's admissibility rule, the RECORDED native runs "
                    "of scratch copies and two sentences read from the source; --check does it again, the rows of "
                    "optim14's neighbourhood and the exhaustive run of optim17 excepted (held to the golden rows).",
        "cases": {k: c for k, (c, _) in CASES.items()},
        "golden": gold,
        "declared": d,
        "space": {"rule": col + ", nb.inadmissible", "columns": total,
                  "stageCountMin": min(per_count), "stageCountMax": max(per_count),
                  "tuplesAtLargestCount": per_count[max(per_count)]},
        "halfTray": run_half_tray(),
        "mt1Head": head,
        "mt1Neighbourhood": nb,
        "mt1PaperDesign": run_paper_design(),
        "integerSearch": {"neighbourhood": near, "exhaustive": whole},
        "sentences": {
            "relaxedLocal": source_sentence(col, "The relaxed optimum is a local one; nothing here proves it global."),
            "boundsNothing": source_sentence(col, "The relaxed value bounds nothing unless", 2),
        },
    }
    return json.dumps(data, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    new = build("--check" in sys.argv)
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        if not ok:
            print("gui/src/ui/methods/optimizersMinlpTable.json is stale: python3 bin/curate/c1001_minlp_runs.py")
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print("wrote", OUT.relative_to(ROOT))
