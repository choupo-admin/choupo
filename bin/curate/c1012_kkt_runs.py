#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_kkt_runs -- writes gui/src/ui/methods/optimizersKktTable.json (BACKLOG C1012, slice S1).

    bin/curate/c1012_kkt_runs.py           run the recorded copies, write the table
    bin/curate/c1012_kkt_runs.py --check   do it again and fail when the table on disk differs

What the group "Optimality conditions (KKT)" of the chapter `optimizers` reads, in ONE file:

  * RECORDED SQP RUNS of scratch copies of `optim04_membrane_recovery_scaling` (the tracked tree is not
    touched), the limit of the calcite wall constraint moved and all else as shipped.  For each run the
    generator PARSES WHAT THE ENGINE PRINTS: the status line, the multiplier rows
    (src/outerDriver/OptimizationDriver.cpp:1849-1861), the five-line certificate (:1889-1905) or the
    refusal to certify (:1910-1921), the best variables, and the constraint values of the last row of the
    history CSV (:1575, :1799-1800).  A run that did not converge is recorded as such: its "best objective"
    is NEVER stored (the engine prints one for an iterate that may violate a constraint, request E9).
  * PLAIN RUNS (no outerDict) of the same copy at fixed module counts around a whole element, with the feed
    pressure at its lower bound: the response of the constraint is flat for part of an element after each
    whole one (a maximum over elements), the cause of the jump in the optimal value (design review S2-1).
  * THE ENGINE'S OWN SENTENCES, read from the source lines that print them.

Needs the built engine of this tree (CHOUPO_BIN=<tree> or CHOUPO_SOLVE=<path>/choupoSolve).
"""
import csv, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/optimisation/optim04_membrane_recovery_scaling"
OUT = ROOT / "gui/src/ui/methods/optimizersKktTable.json"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (Path(os.environ.get("CHOUPO_BIN") or ROOT) / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
DRV = "src/outerDriver/OptimizationDriver.cpp"

CALCITE = "vessel.maxSI_calcite_wall"
GYPSUM = "vessel.maxSI_gypsum_wall"

#  The limits of the recorded runs.  -0.002 is inside the reach of the plateau and ends stopped (review A.2);
#  it is recorded as stopped and its objective is never read.
LIMITS = [
    ("shipped", 0.0), ("minus001", -0.01), ("plus001", 0.01), ("plus002", 0.02), ("plus005", 0.05),
    ("minus004", -0.004), ("minus006", -0.006), ("minus002", -0.002),
]
#  Module counts of the plain runs: the whole element 6 and the stretch after it.
PLAIN_NMODS = [5.90, 5.99, 5.999, 6.000, 6.04, 6.07, 6.08, 6.10, 6.99, 7.000, 7.04, 7.07, 7.08, 7.10]
PLAIN_FEED_P_PA = 1.0e6


def sh(cmd, cwd):
    p = subprocess.run(cmd, cwd=cwd, env=ENV, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def copy_case(tmp):
    dst = Path(tempfile.mkdtemp(dir=tmp)) / CASE.name
    shutil.copytree(CASE, dst)
    return dst


def set_limit(dst, limit):
    f = dst / "system/outerDict"
    text = f.read_text()
    pat = re.compile(r"(kpi\s+" + re.escape(CALCITE) + r";\s*atMost\s+)([-0-9.eE+]+)(;)")
    new, n = pat.subn(lambda m: m.group(1) + repr(limit) + m.group(3), text)
    if n != 1:
        sys.exit("optim04: the calcite constraint was not found once in outerDict")
    f.write_text(new)


def num(pattern, text, what, flags=0):
    m = re.search(pattern, text, flags)
    if not m:
        sys.exit("not found in the engine output: " + what)
    return float(m.group(1))


def parse_run(out, dst):
    """The engine's printed optimum block, parsed."""
    block = out[out.index("Optimum (SQP)"):] if "Optimum (SQP)" in out else ""
    if not block:
        sys.exit("no optimum block in the engine output")
    st = re.search(r"status:\s+(CONVERGED|STATIONARY, NOT CERTIFIED|stopped)\s+\((.*?)\)\n", block)
    status = {"CONVERGED": "CONVERGED", "STATIONARY, NOT CERTIFIED": "STATIONARY_NOT_CERTIFIED", "stopped": "STOPPED"}[st.group(1)]
    run = {"status": status, "reason": re.sub(r"\s+", " ", st.group(2)).strip(),
           "iterations": int(num(r"iterations:\s+(\d+)", block, "iterations")),
           "simulatorRuns": int(num(r"simulator runs:\s+(\d+)", block, "simulator runs"))}
    mult = []
    for m in re.finditer(r"^\s+(\S+)\s+\((equality|inequality)\)\s+lambda = ([-0-9.eE+]+)(.*)$", block, flags=re.M):
        mult.append({"path": m.group(1), "kind": m.group(2), "lambda": float(m.group(3)),
                     "active": "<- ACTIVE" in m.group(4)})
    run["multipliers"] = mult
    vars_ = {}
    for m in re.finditer(r"^\s+((?:streams|variables)\.\S+) = ([-0-9.eE+]+)$", block, flags=re.M):
        vars_[m.group(1)] = float(m.group(2))
    run["variables"] = vars_
    if status == "CONVERGED":
        run["objective"] = num(r"best objective:\s+([-0-9.eE+]+)", block, "best objective")
        run["certificate"] = {
            "stationarity": num(r"stationarity\s+\|\|grad L\|\|inf = ([-0-9.eE+]+)", block, "stationarity"),
            "stationarityTol": num(r"stationarity[^\n]*\(tol ([-0-9.eE+]+)\)", block, "stationarity tol"),
            "feasEq": num(r"primal feas eq\s+max\|h\|\s+= ([-0-9.eE+]+)", block, "feas eq"),
            "feasIneq": num(r"primal feas ineq max g\+\s+= ([-0-9.eE+]+)", block, "feas ineq"),
            "complementarity": num(r"complementarity\s+max\|lam g\|\s+= ([-0-9.eE+]+)", block, "compl"),
            "complementarityTol": num(r"complementarity[^\n]*\(tol ([-0-9.eE+]+)", block, "compl tol"),
            "dualFeas": num(r"dual feas\s+max\(0,-lam\)\s+= ([-0-9.eE+]+)", block, "dual feas"),
        }
        run["certified"] = True
    else:
        #  R3: a stopped run's "best objective" is not stored; only what it says about itself.
        run["certified"] = False
        m = re.search(r"returned point is (FEASIBLE|INFEASIBLE)", block)
        run["returnedPoint"] = m.group(1) if m else None
        run["noCertificateLine"] = "--- NO KKT certificate (run did NOT converge) ---" in block
    #  the last row of the history CSV: the constraint values (g = response - limit) at the returned point
    rows = list(csv.DictReader((dst / "optimization_history.csv").open()))
    last = rows[-1]
    run["constraintValues"] = {k[2:-1]: float(v) for k, v in last.items() if k.startswith("g[")}
    run["historyRows"] = len(rows)
    return run


def vessel_kpis(out):
    """The KPI row of the vessel in the LAST result block the engine printed (the replay at the optimum)."""
    blocks = [b for b in re.findall(r'"vessel": \{([^}]*)\}', out) if '"maxSI_calcite_wall"' in b]
    if not blocks:
        sys.exit("no vessel KPI block in the engine output")
    return {k: float(v) for k, v in re.findall(r'"(\w+)": ([-0-9.eE+]+)', blocks[-1])}


def run_optimiser(tmp, tag, limit):
    dst = copy_case(tmp)
    set_limit(dst, limit)
    code, out = sh([str(BIN)], dst)
    run = parse_run(out, dst)
    run.update({"id": tag, "limit": limit, "exitCode": code})
    run["nMods"] = run["variables"].get("variables.nMods")
    for m in run["multipliers"]:
        m["g"] = run["constraintValues"][m["path"]]
    if run["status"] == "CONVERGED":
        #  the replay at the optimum: the response of each wall constraint, as the engine prints it
        k = vessel_kpis(out)
        run["maxSI_calcite_wall"] = k["maxSI_calcite_wall"]
        run["maxSI_gypsum_wall"] = k["maxSI_gypsum_wall"]
        run["water_recovery_replay"] = k["water_recovery"]
    else:
        for k in ("nMods", "variables", "constraintValues"):
            run.pop(k, None)    # a stopped run's point is not published as a result (R3)
        run.pop("multipliers", None)    # no certificate stands behind them either
    return run


def run_plain(tmp, n_mods):
    dst = copy_case(tmp)
    (dst / "system/outerDict").unlink()
    f = dst / "system/flowsheetDict"
    s, n = re.subn(r"(\bnMods\s+)[-0-9.eE+]+;", lambda m: m.group(1) + repr(n_mods) + ";", f.read_text(), count=1)
    if n != 1:
        sys.exit("optim04: nMods not found in flowsheetDict")
    f.write_text(s)
    feed = dst / "0/feed"
    s, n = re.subn(r"(^P\s+)[-0-9.eE+]+(\s*Pa;)", lambda m: m.group(1) + repr(PLAIN_FEED_P_PA) + m.group(2), feed.read_text(), count=1, flags=re.M)
    if n != 1:
        sys.exit("optim04: P of the feed stream not found once in 0/feed")
    feed.write_text(s)
    code, out = sh([str(BIN)], dst)
    k = vessel_kpis(out)
    return {"nMods": n_mods, "exitCode": code, "water_recovery": k["water_recovery"],
            "maxSI_calcite_wall": k["maxSI_calcite_wall"], "elements": int(k["elements"])}


def declared_bounds():
    """The box of the two decision variables as the case's outerDict declares it, in SI (bar converted)."""
    text = re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", (CASE / "system/outerDict").read_text(), flags=re.S))
    out = {}
    for m in re.finditer(r"path\s+(\S+);\s*min\s+([-0-9.eE+]+)\s*(bar)?;\s*max\s+([-0-9.eE+]+)\s*(bar)?;", text):
        k = 1.0e5 if m.group(3) else 1.0
        out[m.group(1)] = {"min": float(m.group(2)) * k, "max": float(m.group(4)) * (1.0e5 if m.group(5) else 1.0)}
    if set(out) != {"streams.feed.P", "variables.nMods"}:
        sys.exit("optim04: the two variable boxes were not read from outerDict")
    return out


def source_sentence(rel, needle, lines=1):
    """A sentence the engine prints, read from the source lines that hold it."""
    src = (ROOT / rel).read_text().splitlines()
    for i, ln in enumerate(src):
        if needle in ln:
            chunk = "\n".join(src[i:i + lines])
            parts = re.findall(r'"((?:[^"\\]|\\.)*)"', chunk)
            text = "".join(parts).replace("\\n", " ")
            return {"file": rel, "line": i + 1, "text": re.sub(r"\s+", " ", text).strip()}
    sys.exit(f"{rel}: no line with {needle!r}")


def build():
    tmp = tempfile.mkdtemp(prefix="c1012_")
    try:
        runs = [run_optimiser(tmp, tag, lim) for tag, lim in LIMITS]
        plain = [run_plain(tmp, n) for n in PLAIN_NMODS]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    data = {
        "_comment": "Written by bin/curate/c1012_kkt_runs.py (C1012 S1): recorded SQP runs of scratch copies of "
                    "optim04_membrane_recovery_scaling with the calcite limit moved, parsed from what the engine prints; "
                    "plain runs at fixed module counts; two sentences read from the source; --check does it again.",
        "case": CASE.name,
        "constraint": CALCITE,
        "otherConstraint": GYPSUM,
        "variableBounds": declared_bounds(),
        "plainFeedPressure_Pa": PLAIN_FEED_P_PA,
        "runs": runs,
        "plain": plain,
        "sentences": {
            "noCertificate": source_sentence(DRV, "This point is NOT a certified optimum", 1),
            "multipliers": source_sentence(DRV, "Lagrange multipliers (shadow prices)"),
        },
    }
    return json.dumps(data, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        if not ok:
            print("gui/src/ui/methods/optimizersKktTable.json is stale: python3 bin/curate/c1012_kkt_runs.py")
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print("wrote", OUT.relative_to(ROOT))
