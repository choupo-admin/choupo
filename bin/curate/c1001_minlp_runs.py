#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1001_minlp_runs -- writes gui/src/ui/methods/optimizersMinlpTable.json (BACKLOG C1001).

    bin/curate/c1001_minlp_runs.py           read the goldens, run the recorded copies, write the table
    bin/curate/c1001_minlp_runs.py --check   do it again and fail when the table on disk differs

What the MINLP section of the chapter `optimizers` reads, in ONE file:

  * GOLDEN ROWS of five shipped cases (optim06, optim07, optim13, optim14, optim15), copied from their
    `expected` files as recorded; nothing is recomputed here.
  * WHAT THE CASES DECLARE (their dictionaries, read as text): the integer box of optim06's stage count,
    the candidate lists of optim14's superstructure (stage count, reflux candidates, the candidates of each
    feed), the two declared variables with their start, the component count of each case, and the two
    purities and feed fractions of optim14.
  * COUNTS from those lists by the ENGINE's own admissibility rule
    (src/outerDriver/OptimizationDriverColumn.cpp:1058-1082: an ordinary column of N stages inside the
    superstructure needs N >= 3, its reflux on a declared candidate, each feed on stage 2..N and on a
    declared candidate): the number of ordinary columns of the posed problem, by enumeration.
  * TWO RECORDED RUNS of scratch copies (the tracked tree is not touched):
      - `optim06_integer_stages` without its outerDict and with `nStages 12.5;`: the exit code, the
        stage count and feed stage of the result JSON, and how many output lines name the count;
      - the head of `optim14_column_relaxation_mt1`: the engine's own listing of the relaxation's
        variables (the run is stopped once the listing is read; the whole run takes minutes).
  * THREE SENTENCES OF THE ENGINE, read from the source lines that print them (the refusal of a second
    integer variable, the two statements about the relaxed optimum).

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
}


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
    return {
        "optim06": {"nStagesMin": int(box.group(1)), "nStagesMax": int(box.group(2)),
                    "refluxMin": float(rbox.group(1)), "refluxMax": float(rbox.group(2)),
                    "feedFlows_kmol_h": feed_flows(CASES["optim06"][0])},
        "optim14": {"nSuperstructure": n_sup, "refluxCandidates": reflux, "feedCandidates": feeds,
                    "declaredVariables": variables, "refluxStart": r_start, "purity": purity,
                    "feedFlows_kmol_h": feed_flows(c14)},
    }


def admissible_columns(n_sup, reflux, feeds):
    """Ordinary columns of the posed problem, by the engine's three refusals
    (OptimizationDriverColumn.cpp:1058-1082), enumerated: N stages, each feed b from the bottom."""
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


def run_mt1_head():
    case = T / CASES["optim14"][0]
    tmp = Path(tempfile.mkdtemp(prefix="c1001_"))
    dst = tmp / case.name
    shutil.copytree(case, dst)
    #  A pseudo-terminal, so that the engine writes line by line (into a pipe it writes in large blocks).
    master, slave = pty.openpty()
    proc = subprocess.Popen([str(BIN)], cwd=dst, env=ENV, stdout=slave, stderr=subprocess.DEVNULL)
    os.close(slave)
    variables, shares, pending = [], {}, ""
    while len(shares) < 3:
        try:
            chunk = os.read(master, 65536).decode("utf-8", "replace")
        except OSError:
            break
        if not chunk:
            break
        pending += chunk
        *lines, pending = pending.split("\n")
        for ln in lines:
            m = re.match(r"\s*variable:\s+(\S+)\s+\[([0-9.eE+-]+), ([0-9.eE+-]+)\]\s+start ([0-9.eE+-]+)", ln)
            if m:
                variables.append({"path": m.group(1), "lower": float(m.group(2)), "upper": float(m.group(3)), "start": float(m.group(4))})
            m = re.match(r"\s*(reflux shares|feed '(\w+)' shares):(.*)", ln)
            if m:
                stages = [int(x) for x in re.findall(r"stage (\d+) \(", m.group(3))]
                shares["reflux" if m.group(2) is None else m.group(2)] = {"first": stages[0], "last": stages[-1], "count": len(stages)}
    proc.terminate()   # this generator's own child: the whole run takes minutes and nothing later is read
    proc.wait()
    os.close(master)
    shutil.rmtree(tmp, ignore_errors=True)
    if len(variables) != 2 or len(shares) != 3:
        sys.exit("optim14: the run's listing of the relaxation's variables was not read")
    return {"case": case.name, "stoppedAfter": "the listing of the relaxation's variables", "variables": variables, "shares": shares}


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


def build():
    d = declared()
    o14 = d["optim14"]
    total, per_count = admissible_columns(o14["nSuperstructure"], o14["refluxCandidates"], o14["feedCandidates"])
    gold = {k: {key: golden(c, "kpi", "column01", key) for key in keys} for k, (c, keys) in CASES.items()}
    gold["optim14"]["feed1_F"] = golden(CASES["optim14"][0], "stream", "feed1", "F")
    gold["optim14"]["feed2_F"] = golden(CASES["optim14"][0], "stream", "feed2", "F")
    drv, col = "src/outerDriver/OptimizationDriver.cpp", "src/outerDriver/OptimizationDriverColumn.cpp"
    data = {
        "_comment": "Written by bin/curate/c1001_minlp_runs.py (C1001): golden rows of five optimisation cases, what "
                    "their dictionaries declare, counts by the engine's admissibility rule, two RECORDED native runs "
                    "of scratch copies and three sentences read from the source; --check does it again.",
        "cases": {k: c for k, (c, _) in CASES.items()},
        "golden": gold,
        "declared": d,
        "space": {"rule": col + ":1058-1082", "columns": total,
                  "stageCountMin": min(per_count), "stageCountMax": max(per_count),
                  "tuplesAtLargestCount": per_count[max(per_count)]},
        "halfTray": run_half_tray(),
        "mt1Head": run_mt1_head(),
        "sentences": {
            "secondInteger": source_sentence(drv, "more than one", 5),
            "relaxedLocal": source_sentence(col, "The relaxed optimum is a local one; nothing here proves it global."),
            "boundsNothing": source_sentence(col, "The relaxed value bounds nothing unless", 2),
        },
    }
    return json.dumps(data, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        if not ok:
            print("gui/src/ui/methods/optimizersMinlpTable.json is stale: python3 bin/curate/c1001_minlp_runs.py")
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print("wrote", OUT.relative_to(ROOT))
