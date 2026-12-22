#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_pooling_runs -- writes gui/src/case/poolingRuns.json (BACKLOG C1012, slice S3).

    bin/curate/c1012_pooling_runs.py           run the recorded copies, write the file
    bin/curate/c1012_pooling_runs.py --check   do it again and fail when the file on disk differs

What the chapter on bilinear (pooling) optimisation reads, in ONE file: native SQP runs of scratch
copies of `optim18_pooling_two_optima` and `optim19_pooling_two_optima_start2` (the tracked tree is
not touched).  For each run the generator PARSES WHAT THE ENGINE PRINTS: the status line, the
multiplier rows, the five-line certificate, the point, and the streams of the replay at the answer
(flow and toluene fraction of the pool P and of the products X and Y, from the result JSON).

  * `starts`      the two shipped cases as they stand (two starts, two answers);
  * `carrier`     both starts again with the named carrier stream of each blender at 1e-2, 1e-3 (the
                  shipped size) and 1e-4 kmol/h: does each still end CONVERGED with a certificate;
  * `stopped`     two further starts that end in the active-set QP's refusal; recorded as stopped, with
                  NO objective and no point (design review S1-3, decision R3): a stopped run's
                  "best objective" is an iterate that may violate a constraint (request E9).

The profit is checked against the balance: price x flow summed over the five streams, prices read
from the case's own outerDict, must equal the engine's objective (an identity, 1e-6 relative).

Needs the built engine of this tree (CHOUPO_BIN=<tree> or CHOUPO_SOLVE=<path>/choupoSolve).
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OPT = ROOT / "tutorials/steady/optimisation"
CASES = {"start1": OPT / "optim18_pooling_two_optima", "start2": OPT / "optim19_pooling_two_optima_start2"}
OUT = ROOT / "gui/src/case/poolingRuns.json"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (Path(os.environ.get("CHOUPO_BIN") or ROOT) / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
CARRIERS = [1e-2, 1e-3, 1e-4]       # kmol/h; 1e-3 is the shipped size
#  Two starts that end in the QP's refusal on the shipped problem (toward the X side with a sliver to Y).
STOPPED = {
    "xSide95": dict(A=40, B=0, C=80, sPX=0.95, sPY=0.05, sCX=0.95, sCY=0.05),
    "xSide90": dict(A=60, B=0, C=60, sPX=0.90, sPY=0.10, sCX=0.90, sCY=0.10),
}


def sh(cmd, cwd):
    p = subprocess.run(cmd, cwd=cwd, env=ENV, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def copy_case(src, tmp):
    dst = Path(tempfile.mkdtemp(dir=tmp)) / src.name
    shutil.copytree(src, dst)
    return dst


def set_carrier(dst, kmolh):
    for n in ("KX", "KY"):
        f = dst / "0" / n
        s, k = re.subn(r"(benzene\s+)[-0-9.eE+]+( kmol/h;)", lambda m: m.group(1) + repr(kmolh) + m.group(2), f.read_text())
        if k != 1:
            sys.exit(f"{n}: carrier flow not found once")
        f.write_text(s)


def set_start(dst, start):
    f = dst / "system/outerDict"
    s = f.read_text()
    for k, v in start.items():
        if k in "ABC":
            pat = r"(streams\.%s\.F;[^}]*?initial )[-0-9.eE+]+( kmol/h)" % k
            s, n = re.subn(pat, lambda m: m.group(1) + repr(v) + m.group(2), s)
        else:
            pat = r"(variables\.%s;[^}]*?initial )[-0-9.eE+]+" % k
            s, n = re.subn(pat, lambda m: m.group(1) + repr(v), s)
        if n != 1:
            sys.exit(f"start {k} not found once in outerDict")
    f.write_text(s)


def prices(case):
    """price x flow terms of the objective, read from the case's outerDict: {stream: price in money per kmol}."""
    text = re.sub(r"//[^\n]*", "", (case / "system/outerDict").read_text())
    return {m.group(1): float(m.group(2)) for m in
            re.finditer(r"kpi\s+(\w+)\.F;\s*weight\s+([-0-9.eE+]+)\s+h/kmol;", text)}


def num(pattern, text, what):
    m = re.search(pattern, text)
    if not m:
        sys.exit("not found in the engine output: " + what)
    return float(m.group(1))


def streams_of(out):
    """The streams of the LAST result block (the replay at the engine's answer)."""
    i = out.rindex('"streams": {')
    j = out.index('"problemDivergence"', i)
    blk = out[i:j]
    res = {}
    for m in re.finditer(r'"(\w+)": \{ "F": ([-0-9.eE+]+),[^\n]*?"composition": \{([^}]*)\}', blk):
        comp = {k: float(v) for k, v in re.findall(r'"(\w+)": ([-0-9.eE+]+)', m.group(3))}
        res[m.group(1)] = (float(m.group(2)), comp)
    return res


def parse_run(out, code):
    block = out[out.index("Optimum (SQP)"):]
    st = re.search(r"status:\s+(CONVERGED|STATIONARY, NOT CERTIFIED|stopped)\s+\((.*?)\)\n", block)
    status = {"CONVERGED": "CONVERGED", "STATIONARY, NOT CERTIFIED": "STATIONARY_NOT_CERTIFIED", "stopped": "STOPPED"}[st.group(1)]
    run = {"status": status, "reason": re.sub(r"\s+", " ", st.group(2)).strip(), "exitCode": code,
           "iterations": int(num(r"iterations:\s+(\d+)", block, "iterations")),
           "simulatorRuns": int(num(r"simulator runs:\s+(\d+)", block, "simulator runs"))}
    if status != "CONVERGED":
        run["certified"] = False      # R3: no objective, no point, no multipliers of a run that did not converge
        m = re.search(r"returned point is (FEASIBLE|INFEASIBLE)", block)
        run["returnedPoint"] = m.group(1) if m else None
        run["noCertificateLine"] = "--- NO KKT certificate (run did NOT converge) ---" in block
        return run
    run["certified"] = True
    run["objective"] = num(r"best objective:\s+([-0-9.eE+]+)", block, "best objective")
    run["variables"] = {m.group(1): float(m.group(2)) for m in
                        re.finditer(r"^\s+((?:streams|variables)\.\S+) = ([-0-9.eE+]+)$", block, flags=re.M)}
    run["multipliers"] = [{"path": m.group(1), "kind": m.group(2), "lambda": float(m.group(3)), "active": "<- ACTIVE" in m.group(4)}
                          for m in re.finditer(r"^\s+(\S+)\s+\((equality|inequality)\)\s+lambda = ([-0-9.eE+]+)(.*)$", block, flags=re.M)]
    run["certificate"] = {
        "stationarity": num(r"stationarity\s+\|\|grad L\|\|inf = ([-0-9.eE+]+)", block, "stationarity"),
        "stationarityTol": num(r"stationarity[^\n]*\(tol ([-0-9.eE+]+)\)", block, "stationarity tol"),
        "feasEq": num(r"primal feas eq\s+max\|h\|\s+= ([-0-9.eE+]+)", block, "feas eq"),
        "feasIneq": num(r"primal feas ineq max g\+\s+= ([-0-9.eE+]+)", block, "feas ineq"),
        "complementarity": num(r"complementarity\s+max\|lam g\|\s+= ([-0-9.eE+]+)", block, "compl"),
        "complementarityTol": num(r"complementarity[^\n]*\(tol ([-0-9.eE+]+)", block, "compl tol"),
        "dualFeas": num(r"dual feas\s+max\(0,-lam\)\s+= ([-0-9.eE+]+)", block, "dual feas"),
    }
    st_ = streams_of(out)
    keep = {}
    for n in ("A", "B", "C", "P", "X", "Y", "KX", "KY"):
        F, comp = st_[n]
        keep[n] = {"F_kmolh": F * 3600.0, "x_toluene": comp.get("toluene", 0.0)}
    run["streams"] = keep
    return run


def check_profit(run, price):
    """The objective equals price x flow summed over the five priced streams (an identity of the balance)."""
    if run["status"] != "CONVERGED":
        return
    total = sum(p * run["streams"][s]["F_kmolh"] for s, p in price.items())
    run["profitByBalance"] = total
    if abs(total - run["objective"]) > 1e-6 * max(1.0, abs(run["objective"])):
        sys.exit(f"profit by balance {total} != engine objective {run['objective']}")


def go(tag, src, tmp, carrier=None, start=None):
    dst = copy_case(src, tmp)
    if carrier is not None:
        set_carrier(dst, carrier)
    if start is not None:
        set_start(dst, start)
    code, out = sh([str(BIN)], dst)
    run = parse_run(out, code)
    run["id"] = tag
    check_profit(run, prices(src))
    return run


def declared(case):
    text = re.sub(r"//[^\n]*", "", (case / "system/outerDict").read_text())
    return {"prices_per_kmol": prices(case),
            "limits": {m.group(1): float(m.group(2)) for m in re.finditer(r"kpi\s+(\w+\.\w+);\s*atMost\s+([-0-9.eE+]+)", text)},
            "feedQuality": {n: _quality(case / "0" / n) for n in ("A", "B", "C")},
            "carrier_kmolh": {n: _total(case / "0" / n) for n in ("KX", "KY")}}


def _flows(f):
    return {k: float(v) for k, v in re.findall(r"^\s+(\w+)\s+([-0-9.eE+]+) kmol/h;", f.read_text(), flags=re.M)}


def _total(f):
    return sum(_flows(f).values())


def _quality(f):
    d = _flows(f)
    return d["toluene"] / sum(d.values())


def build():
    tmp = tempfile.mkdtemp(prefix="c1012p_")
    try:
        starts = [go(k, c, tmp) for k, c in CASES.items()]
        carrier = []
        for c in CARRIERS:
            for k, case in CASES.items():
                r = go(f"{k}_carrier{c:g}", case, tmp, carrier=c)
                r["carrier_kmolh"] = c
                r["start"] = k
                carrier.append(r)
        stopped = []
        for tag, s in STOPPED.items():
            r = go(tag, CASES["start1"], tmp, start=s)
            r["start"] = s
            stopped.append(r)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    data = {
        "_comment": "Written by bin/curate/c1012_pooling_runs.py (C1012 S3): native SQP runs of scratch copies of "
                    "optim18_pooling_two_optima and optim19_pooling_two_optima_start2, parsed from what the engine prints; "
                    "a stopped run carries no objective and no point; --check does it again.",
        "cases": {k: c.name for k, c in CASES.items()},
        "declared": declared(CASES["start1"]),
        "starts": starts,
        "carrier": carrier,
        "stopped": stopped,
    }
    return json.dumps(data, indent=1, sort_keys=True) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        if not ok:
            print("gui/src/case/poolingRuns.json is stale: python3 bin/curate/c1012_pooling_runs.py")
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print("wrote", OUT.relative_to(ROOT))
