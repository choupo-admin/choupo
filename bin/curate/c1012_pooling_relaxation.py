#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1012_pooling_relaxation -- writes gui/src/case/poolingRelaxation.json (BACKLOG C1012, slice S4).

    bin/curate/c1012_pooling_relaxation.py           compute, write the file
    bin/curate/c1012_pooling_relaxation.py --check   compute again and fail when the file on disk differs

ARITHMETIC OF THE RELAXATION, NOT AN ENGINE RUN.  The engine solves no linear programme; the bound
table of the chapter `global-optimisation` is mathematics on the numbers the pooling case DECLARES
(its prices, limits, feed qualities and carrier flows, read here from the case's own files through
c1012_pooling_runs.declared, and the pool's inlets read from its flowsheetDict).  It is legal page
arithmetic under the six conditions of docs/architecture/settled-contracts.md ("RELAXATION
ARITHMETIC"): declared inputs only, no property or correlation, nothing the engine prints, one
named module, two independent routes (this exact simplex here, a vertex enumeration in
gui/tests/globalOptimisation.test.ts), and every relation to an engine row asserted in that test.

The relaxed problem (the case MAXIMISES, so the relaxation bounds the profit from ABOVE).  Flows in
kmol/h; a, b the pool feeds, c the bypass; uX, uY the pool's flow to each product; cX, cY the bypass's;
k the carrier of each blender (declared); q the pool's toluene fraction on [qL, qU]; wX = q uX and
wY = q uY the two bilinear terms, replaced by their McCormick envelopes on the box
q in [qL, qU] x u in [0, uMax] (four inequalities each):

    maximise   pX (uX + cX + k) + pY (uY + cY + k) - sum of feed prices x feed flows
    a + b = uX + uY;  c = cX + cY;  wX + wY = zA a + zB b            (toluene balance of the pool)
    wX + zC cX <= limX (uX + cX + k);  wY + zC cY <= limY (uY + cY + k)   (quality limits)
    uX + cX + k <= demandX;  uY + cY + k <= demandY;  each feed in [0, 300]

The exact simplex works in rational numbers (fractions of the decimal strings of the declared
values), so a bound is exact before it is rounded for the file; it needs no package.  Branch and bound
on the pool quality: best-bound-first, bisection of the interval, a node is CLOSED when its bound is
at most the incumbent plus the declared tolerance; the incumbent is the best CONVERGED engine row
(gui/src/case/poolingRuns.json).
"""
import importlib.util
import json
import re
import sys
from fractions import Fraction as Fr
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/case/poolingRelaxation.json"
RUNS = ROOT / "gui/src/case/poolingRuns.json"
CASE = ROOT / "tutorials/steady/optimisation/optim18_pooling_two_optima"
FEED_MAX = Fr(300)          # the variables' upper bound in the case's outerDict (read and asserted below)
REL_TOL = Fr(1, 1000)       # the page's stopping rule: bound - incumbent <= REL_TOL x incumbent
MAX_NODES = 200


def _decl():
    spec = importlib.util.spec_from_file_location("c1012_pooling_runs", ROOT / "bin/curate/c1012_pooling_runs.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m.declared(CASE)


def fr(x):
    return Fr(repr(float(x)))


# ------------------------------------------------------------------ the exact simplex (two phases, Bland)
def simplex_max(c, rows):
    """max c.x, x >= 0, rows = [(coeff list, '<=' | '>=' | '=', rhs)].  Returns (value, x) or None if infeasible.
    Bounded by construction (every variable carries an upper bound row)."""
    n = len(c)
    rows = [(list(a), s, b) for a, s, b in rows]
    for i, (a, s, b) in enumerate(rows):
        if b < 0:
            rows[i] = ([-v for v in a], {"<=": ">=", ">=": "<=", "=": "="}[s], -b)
    m = len(rows)
    n_slack = sum(1 for _, s, _ in rows if s != "=")
    n_art = sum(1 for _, s, _ in rows if s in (">=", "="))
    N = n + n_slack + n_art
    T = [[Fr(0)] * (N + 1) for _ in range(m)]
    basis, si, ai = [], n, n + n_slack
    arts = []
    for i, (a, s, b) in enumerate(rows):
        for j, v in enumerate(a):
            T[i][j] = Fr(v)
        T[i][N] = Fr(b)
        if s == "<=":
            T[i][si] = Fr(1)
            basis.append(si)
            si += 1
        elif s == ">=":
            T[i][si] = Fr(-1)
            si += 1
            T[i][ai] = Fr(1)
            basis.append(ai)
            arts.append(ai)
            ai += 1
        else:
            T[i][ai] = Fr(1)
            basis.append(ai)
            arts.append(ai)
            ai += 1

    def run(obj, allowed):
        # obj: cost vector over N columns to MAXIMISE; reduced costs from the basis; Bland's rule
        while True:
            red = list(obj)
            for i, bi in enumerate(basis):
                if obj[bi] != 0:
                    for j in range(N):
                        red[j] -= obj[bi] * T[i][j]
            enter = next((j for j in range(N) if j in allowed and red[j] > 0), None)
            if enter is None:
                return
            best, leave = None, None
            for i in range(m):
                if T[i][enter] > 0:
                    r = T[i][N] / T[i][enter]
                    if best is None or r < best or (r == best and basis[i] < basis[leave]):
                        best, leave = r, i
            if leave is None:
                raise RuntimeError("unbounded")
            p = T[leave][enter]
            T[leave] = [v / p for v in T[leave]]
            for i in range(m):
                if i != leave and T[i][enter] != 0:
                    f = T[i][enter]
                    T[i] = [vi - f * vl for vi, vl in zip(T[i], T[leave])]
            basis[leave] = enter

    if arts:
        o1 = [Fr(0)] * N
        for a in arts:
            o1[a] = Fr(-1)
        run(o1, set(range(N)))
        if sum(T[i][N] for i, bi in enumerate(basis) if bi in arts) != 0:
            return None
        # drive any artificial out of the basis at level zero
        for i, bi in enumerate(basis):
            if bi in arts:
                j = next((j for j in range(n + n_slack) if T[i][j] != 0), None)
                if j is not None:
                    p = T[i][j]
                    T[i] = [v / p for v in T[i]]
                    for r in range(m):
                        if r != i and T[r][j] != 0:
                            f = T[r][j]
                            T[r] = [vr - f * vi for vr, vi in zip(T[r], T[i])]
                    basis[i] = j
    o2 = [Fr(0)] * N
    for j in range(n):
        o2[j] = Fr(c[j])
    run(o2, set(range(n + n_slack)))
    x = [Fr(0)] * N
    for i, bi in enumerate(basis):
        x[bi] = T[i][N]
    return sum(Fr(c[j]) * x[j] for j in range(n)), x[:n]


# ------------------------------------------------------------------ the instance, from the case's own files
VARS = ["a", "b", "c", "uX", "uY", "cX", "cY", "t", "wX", "wY"]     # t = q - qL >= 0
IDX = {v: i for i, v in enumerate(VARS)}


def instance():
    d = _decl()
    flow = (CASE / "system/flowsheetDict").read_text()
    assert re.search(r"name pool;\s+type mixer;\s+inputs \( A B \);", flow), "the pool's inlets changed"
    out = (CASE / "system/outerDict").read_text()
    assert len(re.findall(r"max 300 kmol/h;", out)) == 3, "feed upper bound changed"
    p, z, lim = d["prices_per_kmol"], d["feedQuality"], d["limits"]
    k = {n: fr(v) for n, v in d["carrier_kmolh"].items()}
    assert k["KX"] == k["KY"], "one carrier size is assumed"
    return {
        "priceX": fr(p["X"]), "priceY": fr(p["Y"]), "costA": -fr(p["A"]), "costB": -fr(p["B"]), "costC": -fr(p["C"]),
        "zA": fr(z["A"]), "zB": fr(z["B"]), "zC": fr(z["C"]),
        "limX": fr(lim["X.x_toluene"]), "limY": fr(lim["Y.x_toluene"]),
        "demX": fr(lim["X.F"]), "demY": fr(lim["Y.F"]), "k": k["KX"],
    }


def lp(I, qL, qU):
    """The relaxation on the pool-quality interval [qL, qU] as (c, rows)."""
    n = len(VARS)

    def row(**kw):
        a = [Fr(0)] * n
        for key, v in kw.items():
            a[IDX[key]] = Fr(v)
        return a
    k = I["k"]
    uU = {"X": I["demX"] - k, "Y": I["demY"] - k}                 # a product's pool flow cannot exceed its demand less the carrier
    c = [Fr(0)] * n
    for key, v in (("uX", I["priceX"]), ("cX", I["priceX"]), ("uY", I["priceY"]), ("cY", I["priceY"]),
                   ("a", -I["costA"]), ("b", -I["costB"]), ("c", -I["costC"])):
        c[IDX[key]] += v
    const = (I["priceX"] + I["priceY"]) * k                      # the carriers' revenue
    R = []
    R.append((row(a=1, b=1, uX=-1, uY=-1), "=", Fr(0)))
    R.append((row(c=1, cX=-1, cY=-1), "=", Fr(0)))
    R.append((row(wX=1, wY=1, a=-I["zA"], b=-I["zB"]), "=", Fr(0)))
    R.append((row(wX=1, cX=I["zC"] - I["limX"], uX=-I["limX"]), "<=", I["limX"] * k))
    R.append((row(wY=1, cY=I["zC"] - I["limY"], uY=-I["limY"]), "<=", I["limY"] * k))
    R.append((row(uX=1, cX=1), "<=", I["demX"] - k))
    R.append((row(uY=1, cY=1), "<=", I["demY"] - k))
    for v in ("a", "b", "c"):
        R.append((row(**{v: 1}), "<=", FEED_MAX))
    for w, u in (("wX", "uX"), ("wY", "uY")):
        U = uU[u[1]]
        R.append((row(**{w: -1, u: qL}), "<=", Fr(0)))                                  # w >= qL u
        R.append((row(**{w: -1, u: qU, "t": U}), "<=", U * (qU - qL)))                  # w >= qU u + U q - qU U
        R.append((row(**{w: 1, u: -qU}), "<=", Fr(0)))                                  # w <= qU u
        R.append((row(**{w: 1, u: -qL, "t": -U}), "<=", Fr(0)))                         # w <= qL u + U q - qL U
    R.append((row(t=1), "<=", qU - qL))
    return c, const, R, uU


def solve_node(I, qL, qU):
    c, const, R, uU = lp(I, qL, qU)
    r = simplex_max(c, R)
    if r is None:
        return None
    val, x = r
    pt = {v: x[IDX[v]] for v in VARS}
    q = qL + pt["t"]
    return {"bound": val + const, "q": q, "point": pt,
            "gapX": pt["wX"] - q * pt["uX"], "gapY": pt["wY"] - q * pt["uY"]}


def f6(x):
    return float(x)


def build():
    I = instance()
    runs = json.loads(RUNS.read_text())
    conv = [r for r in runs["starts"] if r["status"] == "CONVERGED"]
    inc = max(conv, key=lambda r: r["objective"])
    incumbents = [{"id": r["id"], "objective": r["objective"], "poolQuality": r["streams"]["P"]["x_toluene"],
                   "case": runs["cases"][r["id"]]} for r in conv]
    inc_val = Fr(repr(inc["objective"]))
    tol = REL_TOL * inc_val
    qL0, qU0 = min(I["zA"], I["zB"]), max(I["zA"], I["zB"])
    nodes, open_ = [], []

    def make(parent, depth, lo, hi):
        s = solve_node(I, lo, hi)
        n = {"id": len(nodes), "parent": parent, "depth": depth, "qLo": f6(lo), "qHi": f6(hi)}
        if s is None:
            n["status"] = "infeasible"
        else:
            n["status"] = "feasible"
            n["bound"] = f6(s["bound"])
            n["qAtBound"] = f6(s["q"])
            n["gapX"] = f6(s["gapX"])
            n["gapY"] = f6(s["gapY"])
            n["point"] = {k: f6(v) for k, v in s["point"].items() if k != "t"}
        n["_lo"], n["_hi"], n["_b"] = lo, hi, (s["bound"] if s else None)
        nodes.append(n)
        return n

    make(None, 0, qL0, qU0)
    open_.append(0)
    while open_ and len(nodes) < MAX_NODES:
        # best bound first
        open_.sort(key=lambda i: nodes[i]["_b"], reverse=True)
        i = open_.pop(0)
        nd = nodes[i]
        if nd["_b"] is None:
            nd["verdict"] = "infeasible"
            continue
        if nd["_b"] <= inc_val + tol:
            nd["verdict"] = "closed: bound within the tolerance of the incumbent"
            continue
        nd["verdict"] = "branched"
        mid = (nd["_lo"] + nd["_hi"]) / 2
        nd["split"] = f6(mid)
        for lo, hi in ((nd["_lo"], mid), (mid, nd["_hi"])):
            ch = make(i, nd["depth"] + 1, lo, hi)
            nd.setdefault("children", []).append(ch["id"])
            open_.append(ch["id"])
    for i in open_:
        nodes[i]["verdict"] = "open (node limit)"
    # the engine runs inside each node's interval
    for nd in nodes:
        nd["engineRuns"] = [r["id"] for r in incumbents if nd["_lo"] <= Fr(repr(r["poolQuality"])) + Fr(1, 10 ** 9)
                            and Fr(repr(r["poolQuality"])) - Fr(1, 10 ** 9) <= nd["_hi"]]
    best_open = max((n["_b"] for n in nodes if n["verdict"].startswith("open") or n["verdict"] == "branched" and False), default=None)
    leaves = [n for n in nodes if n["verdict"] != "branched" and n["_b"] is not None]
    final = max(n["_b"] for n in leaves)
    for nd in nodes:
        for key in ("_lo", "_hi", "_b"):
            del nd[key]

    # section 5: the envelope of one product at the centre of a box, as the box shrinks (page arithmetic of the declared box)
    uMaxY = I["demY"] - I["k"]
    env = []
    w = qU0 - qL0
    for j in range(8):
        lo, hi = qL0, qL0 + w
        q, u = (lo + hi) / 2, uMaxY / 2
        up = min(hi * u, lo * u + uMaxY * q - lo * uMaxY)
        dn = max(lo * u, hi * u + uMaxY * q - hi * uMaxY)
        env.append({"qLo": f6(lo), "qHi": f6(hi), "uHi": f6(uMaxY), "qCentre": f6(q), "uCentre": f6(u),
                    "product": f6(q * u), "upper": f6(up), "lower": f6(dn), "width": f6(up - dn)})
        w /= 2

    # the same relaxation without the carriers (k = 0), on the whole range and on its two halves: the bound of
    # optim22_pooling_limits_in_flows, the same prices, limits and feeds with no carrier stream
    I0, mid = dict(I, k=Fr(0)), (qL0 + qU0) / 2
    none = {name: f6(solve_node(I0, lo, hi)["bound"]) for name, lo, hi in
            (("root", qL0, qU0), ("left", qL0, mid), ("right", mid, qU0))}

    return {
        "noCarrier": none,
        "_comment": "Written by bin/curate/c1012_pooling_relaxation.py (C1012 S4): ARITHMETIC OF THE RELAXATION, NOT AN ENGINE RUN. "
                    "Exact simplex (rational numbers) on the numbers the pooling case declares; branch and bound on the pool "
                    "quality; recomputed by a second route (vertex enumeration) in gui/tests/globalOptimisation.test.ts. --check does it again.",
        "sense": "maximise",
        "declared": {k: f6(v) for k, v in I.items()},
        "poolFeeds": ["A", "B"], "qRange": [f6(qL0), f6(qU0)],
        "uMax": {"X": f6(I["demX"] - I["k"]), "Y": f6(I["demY"] - I["k"])},
        "tolerance": {"relative": f6(REL_TOL), "absolute": f6(tol)},
        "incumbent": {"id": inc["id"], "objective": inc["objective"], "poolQuality": inc["streams"]["P"]["x_toluene"]},
        "engineRuns": incumbents,
        "nodes": nodes,
        "final": {"upperBound": f6(final), "gapAbsolute": f6(final - inc_val), "gapRelative": f6((final - inc_val) / inc_val)},
        "envelope": env,
    }


def main():
    text = json.dumps(build(), indent=1, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            sys.exit("poolingRelaxation.json is stale: run bin/curate/c1012_pooling_relaxation.py")
        print("OK  poolingRelaxation.json is current")
        return
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
