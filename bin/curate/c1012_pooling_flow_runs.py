#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_pooling_flow_runs -- writes gui/src/case/poolingFlowRuns.json (BACKLOG C1012, requests E2, E2b, E7).

    bin/curate/c1012_pooling_flow_runs.py           run the copies, write the file
    bin/curate/c1012_pooling_flow_runs.py --check   do it again and fail when the file on disk differs

SQP runs of scratch copies of `optim22_pooling_limits_in_flows` (the tracked tree is not touched), each
parsed from what the engine prints:

  * `starts`     the problem from nine starting points: status, profit and the flows of the answer
                 (kmol/h).  A run that does not converge keeps its status and its reason, no profit;
  * `equality`   the same problem with one more row, an EQUALITY (an order that must be delivered): the
                 line in which the engine prints the price, and the profit of the problem solved again
                 with the order one kmol/h smaller and one larger, so the price is held to a difference;
  * `hand`       profit per kmol of each blend at its limit, from the prices and qualities the case declares,
                 and of any blend shared in equal halves between the two products.

Needs the built engine of this tree.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CASE = ROOT / "tutorials/steady/optimisation/optim22_pooling_limits_in_flows"
OUT = ROOT / "gui/src/case/poolingFlowRuns.json"
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (Path(os.environ.get("CHOUPO_BIN") or ROOT) / "choupoSolve"))
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
VARS = ("A", "B", "C", "sPX", "sCX")
STARTS = [(10, 90, 90, 0.1, 0.1), (0, 80, 80, 0.0, 0.0), (40, 0, 80, 1.0, 1.0), (40, 0, 80, 0.95, 0.95),
          (60, 5, 60, 0.8, 0.8), (50, 50, 50, 0.5, 0.5), (5, 5, 5, 0.5, 0.5), (100, 100, 0, 0.5, 0.5), (30, 30, 100, 0.7, 0.3)]
ORDERS = [("Y", 100), ("X", 20)]
FLOWS = ("A", "B", "C", "X", "Y")


def sub1(path, pat, new):
    t, n = re.subn(pat, new, path.read_text(), count=1, flags=re.S)
    if n != 1:
        sys.exit(f"c1012_pooling_flow_runs: {pat!r} not found in {path}")
    path.write_text(t)


def go(tmp, start=STARTS[0], order=None):
    d = Path(tempfile.mkdtemp(dir=tmp)) / CASE.name
    shutil.copytree(CASE, d, ignore=shutil.ignore_patterns("converged", "reports", "*.csv"))
    outer = d / "system/outerDict"
    for name, v in zip(VARS, start):
        path = ("variables.%s" if name[0] == "s" else "streams.%s.F") % name
        sub1(outer, r"(path %s;[^}]*?initial )[\d.]+" % re.escape(path), r"\g<1>%s" % v)
    if order:
        s, v = order
        sub1(outer, r"    \{ kpi %s\.F; atMost \d+ kmol/h; \}\n" % s, "    { kpi %s.F; equals %s kmol/h; }\n" % (s, v))
    p = subprocess.run([str(BIN), str(d)], env=ENV, capture_output=True, text=True, timeout=300)
    out = p.stdout + p.stderr
    if "Optimum (SQP)" not in out:
        sys.exit("c1012_pooling_flow_runs: no optimum block: " + out[-600:])
    block = out[out.index("Optimum (SQP)"):]
    st = re.search(r"status:\s+(CONVERGED|STATIONARY, NOT CERTIFIED|stopped)\s+\((.*?)\)\n", block)
    run = {"status": st.group(1), "reason": re.sub(r"\s+", " ", st.group(2)).strip()}
    if run["status"] != "CONVERGED":
        return run
    #  the engine prints seven digits; "nothing made" is printed as a round-off of the first simulation's money
    run["profit"] = round(float(re.search(r"best objective:\s+(\S+)", block).group(1)), 5) + 0.0
    a = out.rindex("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
    s = json.loads(out[a:out.index("<<<Choupo:result-end>>>", a)], strict=False)["streams"]
    run["flows"] = {k: round(s[k]["F"] * 3600.0, 6) + 0.0 for k in FLOWS}
    if order:
        m = re.search(r"^\s+%s\.F\s+\(equality\)\s+lambda = (\S+)" % order[0], block, flags=re.M)
        q = re.search(r"d\(objective\)/d\(%s\.F = \S+\)\s+= (\S+)" % order[0], block)
        run["lambda"], run["priceLine"] = float(m.group(1)), float(q.group(1))
        run["pricePerKmol"] = run["priceLine"] / 3600.0          # the engine prints per kmol/s
    return run


def equality(tmp):
    rows = []
    for s, v in ORDERS:
        mid, lo, hi = (go(tmp, order=(s, v + d)) for d in (0, -1, 1))
        for r in (mid, lo, hi):
            if r["status"] != "CONVERGED":
                sys.exit(f"c1012_pooling_flow_runs: an order of {s} did not converge: {r}")
        rows.append(dict(mid, product=s, order=v, below=lo["profit"], above=hi["profit"],
                         resolved=(hi["profit"] - lo["profit"]) / 2.0))
    return rows


def declared():
    text = (CASE / "system/outerDict").read_text()
    objective = text[text.index("objective\n"):text.index("constraints\n")]
    price = {m.group(1): float(m.group(2)) for m in re.finditer(r"\{ kpi (\w)\.F; weight ([-\d.]+) h/kmol; \}", objective)}
    z = {}
    for n in "ABC":
        f = {k: float(v) for k, v in re.findall(r"^\s+(\w+)\s+([-0-9.eE+]+) kmol/h;", (CASE / "0" / n).read_text(), flags=re.M)}
        z[n] = f["toluene"] / sum(f.values())
    lim = {m.group(1): float(m.group(2)) / 100 for m in re.finditer(r"// (\w), ([\d.]+) %", text)}
    dem = {m.group(1): float(m.group(2)) for m in re.finditer(r"kpi (\w)\.F; atMost (\d+) kmol/h", text)}
    return price, z, lim, dem


def hand():
    p, z, lim, dem = declared()
    def mix(a, b, q):                    # share of a in a blend of a and b with quality q
        return (z[b] - q) / (z[b] - z[a])
    y = mix("B", "C", lim["Y"]); x = mix("A", "C", lim["X"])
    cost = lambda a, b, s: -(s * p[a] + (1 - s) * p[b])
    marginY = p["Y"] - cost("B", "C", y); marginX = p["X"] - cost("A", "C", x)
    #  one blend in both products must meet the tighter limit; the cheapest one is of B and C
    halves = (p["X"] + p["Y"]) / 2 - cost("B", "C", y)
    return {"prices": p, "quality": z, "limits": lim, "demand": dem,
            "Y": {"shareB": y, "margin": marginY, "profit": marginY * dem["Y"]},
            "X": {"shareA": x, "margin": marginX, "profit": marginX * dem["X"]},
            "halvesMargin": halves, "halvesCost": cost("B", "C", y), "marginXfromC": p["X"] + p["C"]}


def build():
    with tempfile.TemporaryDirectory(prefix="c1012f_") as tmp:
        data = {
            "_comment": "Written by bin/curate/c1012_pooling_flow_runs.py: SQP runs of scratch copies of "
                        "optim22_pooling_limits_in_flows, parsed from what the engine prints; `hand` is arithmetic on the numbers "
                        "the case declares.  Flows in kmol/h, money per hour; --check does it again.",
            "case": CASE.name,
            "hand": hand(),
            "starts": [dict(go(tmp, start=s), start=dict(zip(VARS, s))) for s in STARTS],
            "equality": equality(tmp),
        }
    return json.dumps(data, indent=1, sort_keys=True, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        ok = OUT.exists() and OUT.read_text() == new
        print("c1012_pooling_flow_runs: OK" if ok else
              "gui/src/case/poolingFlowRuns.json is stale: bin/curate/c1012_pooling_flow_runs.py")
        sys.exit(0 if ok else 1)
    OUT.write_text(new)
    print("wrote", OUT.relative_to(ROOT))
