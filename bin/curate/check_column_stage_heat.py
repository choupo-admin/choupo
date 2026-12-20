#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: heat declared on a stage of the rigorous column is on THAT stage, once, everywhere.

    bin/curate/check_column_stage_heat.py

WHY THIS EXISTS (C1011 S1).  `stageHeat ( { name intercooler; stage 4; duty
-150 kW; } )` is one term in one row of the full MESH.  The reboiler closes the
column's first law, so a term that is missing, has the wrong sign or sits on
the wrong stage still gives a column whose overall balance closes.  Nothing
else in the suite would see it.  The defects this gate is built to catch:

  * the term missing from a row, of the wrong sign or size, or on the stage
    above or below the declared one;
  * the duty booked twice, or left on the reboiler (`Q_reboiler = dH - Q_cond`
    without the stage duties);
  * one ledger that does not know the named duty (the energy report, the
    second law and the utilities each ask which numbers are heat duties);
  * a user's name that overwrites a result of the column;
  * a duty read and lost: on stage 1, on the reboiler, or on a model with no
    stage energy balance.

WHAT IT RUNS, all on private copies of shipped cases:
  (a) THE TEAR TWIN.  The column of column45 without `stageHeat`; on stages 4
      and 12 the liquid is partly drawn, sent through a `phaseChanger` of the
      same duty and fed back on the same stage, closed by the flowsheet's
      recycle.  Products, duties and every stage temperature must agree.  The
      heat goes through another unit's code, so this does not depend on the
      column's own term.  THE NEGATIVE: the same twin one stage higher must
      NOT agree, or the comparison could not see a wrong stage.
  (b) THE STAGE ENVELOPE.  The heat each interior stage took, read back from
      the solved profile (`Q_stage_kW`), is the declared duty on its stage and
      zero on the others: on the witness, with a Murphree efficiency, with a
      partial condenser and with the reflux returned by shares (the second
      variant of the energy row).
  (c) THE FIRST LAW.  H(products) - H(feed), priced by the plant report, is
      Q_condenser + the stage duties + Q_reboiler; the reboiler's own envelope
      is Q_reboiler.
  (d) ONE SET OF DUTIES.  The energy report, the utility allocation and the
      second-law ledger add up the same heat, each named duty has its row, and
      its entropy is taken at the temperature of its stage.
  (e) TWO DUTIES ON ONE STAGE are their sum, and a zero duty changes nothing.
  (f) THREADS.  One thread and three give the same result text.
  (g) REFUSALS, each by name, and a duty that dries a stage, named from the
      failed solve.
  (h) NAMES.  Every `Q_<n>_kW` and `T_<n>` the column's sources publish is a
      name the key refuses (read from the sources, not typed here).

SABOTAGES, run by hand 2026-12-20, each rebuilt, the gate red every time:
  the term dropped from the row (a b c e g); its sign flipped (a b c g); the
  duty of the stage above (a b: the overall balance and the reboiler's envelope
  still CLOSE, only the twin and the stage envelope see it); the reboiler duty
  without the stage duties taken off (a b c); the second-law ledger not told of
  the named duties (d); the utility allocation not told (the witness refuses:
  its declared utility serves nothing); the term left out under reflux shares
  only (b).

NOT CHECKED: a published column with a side exchanger (no anchor case yet);
the size and cost of the exchanger (not built, said by the sizer).
"""
import csv
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

LABEL = "check_column_stage_heat"
SCAN_ROOTS = ("src", "tutorials/steady/distillation")
D = "tutorials/steady/distillation/"
WITNESS = D + "column45_side_reboiler_intercooler"
PLAIN = D + "column06_fullMESH"
STAGE_HEAT = re.compile(r"stageHeat.*?\(\s*(\{.*?\}\s*)+\);", re.S)

TOL_KW = 1.0e-4         # an envelope or a balance [kW], on duties of 150 to 1300 kW
TOL_X, TOL_T, TOL_Q = 1.0e-8, 1.0e-6, 1.0e-5     # the twin: fractions, K, kW


def result(out):
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", out, re.S)
    return json.loads(m.group(1)) if m else None


def flowsheet(case):
    return case / "system" / "flowsheetDict"


def entries(*rows):
    return "stageHeat ( " + " ".join("{ " + r + " }" for r in rows) + " );"


def with_heat(case, text):
    """Put `text` in the column's operation, in place of a stageHeat already there."""
    f = flowsheet(case)
    t = STAGE_HEAT.sub("", f.read_text())
    t, n = re.subn(r"(refluxRatio\s+[\d.]+;)", lambda m: m.group(1) + "\n            " + text, t, count=1)
    if n != 1:
        raise gatekit.EditNotApplied("no refluxRatio to write beside")
    f.write_text(t)


def solve(binary, base, change=None, env=None):
    """-> (exit, output, result or None, reports dir text {name: text})."""
    with gatekit.probe_copy(base) as c:
        if change:
            change(c)
        e = dict(os.environ, CHOUPO_HOME=str(gatekit.repo), **(env or {}))
        rc, out = gatekit.run(binary, c, env=e)
        rep = {p.name: p.read_text() for p in c.rglob("*.csv")}
        return rc, out, result(out) if rc == 0 else None, rep


def unit(res):
    return next(iter(u for u, k in res["kpis"].items() if "Q_reboiler_kW" in k))


def profile(res):
    u = unit(res)
    p = res["profiles"][u]
    return p.get("columns", p)


def twin(shift):
    """The flowsheet that does outside the column what stageHeat does inside."""
    def change(c):
        duties = {"cool": (4 + shift, -150), "heat": (12 + shift, 300)}
        feeds = " ".join("{ stream ret%s; stage %d; }" % (n, s) for n, (s, _) in duties.items())
        draws = " ".join("{ stage %d; phase liquid; rate 60 kmol/h; }" % s for s, _ in duties.values())
        f = flowsheet(c)
        t = STAGE_HEAT.sub("feeds ( { stream feed; stage 8; } %s );\n sideDraws ( %s );" % (feeds, draws),
                           f.read_text())
        t = re.sub(r"\bin\s+feed;", "inputs ( feed retcool retheat );", t)
        t = re.sub(r"outputs\s+\(\s*distillate\s+bottoms\s*\);",
                   "outputs ( distillate bottoms drawcool drawheat );", t)
        t = re.sub(r"feedStage\s+8;", "", t)
        units = "".join("{ name ex%s; type phaseChanger; in draw%s; outputs ( ret%s );"
                        " operation { Q %g kW; } }\n" % (n, n, n, q) for n, (_, q) in duties.items())
        k = t.rindex(");")
        f.write_text(t[:k] + units + t[k:])
        (c / "system" / "solverDict").write_text(
            "tearStreams ( retcool retheat );\nrecycleSolver Newton;\nrecycleTol 1e-10;\nrecycleMaxIter 60;\n")
        (c / "system" / "postDict").unlink()       # its plots read columns only a stageHeat column has
        head = (c / "0" / "feed").read_text()
        for n, T, b, tol in (("retcool", 345, 55, 5), ("retheat", 378, 8, 52),
                             ("drawcool", 356, 55, 5), ("drawheat", 377, 8, 52)):
            s = re.sub(r"benzene\s+[\d.]+", "benzene %g" % b, head)
            s = re.sub(r"toluene\s+[\d.]+", "toluene %g" % tol, s)
            (c / "0" / n).write_text(re.sub(r"T\s+365 K", "T %g K" % T, s))
    return change


def against(a, b):
    """Largest departures of two columns: (fractions, K, kW)."""
    ka, kb = a["kpis"][unit(a)], b["kpis"][unit(b)]
    pa, pb = profile(a), profile(b)
    dx = max(abs(u - v) for c in pa if c[:2] in ("x_", "y_") for u, v in zip(pa[c], pb[c]))
    dT = max(abs(u - v) for u, v in zip(pa["T"], pb["T"]))
    dQ = max(abs(ka[k] - kb[k]) for k in ("Q_condenser_kW", "Q_reboiler_kW"))
    return dx, dT, dQ


def envelope(res, want):
    """The worst |Q_stage - declared| over the interior stages [kW]."""
    q = profile(res)["Q_stage_kW"]
    return max(abs(q[j] - want.get(j + 1, 0.0)) for j in range(1, len(q) - 1))


def heat_rows(rep, unit_name):
    """The heat items of one unit in the energy report."""
    for txt in rep.values():
        if "declared energy items" not in txt:
            continue
        tail = txt.split("declared energy items", 1)[1].splitlines()[2:]
        rows = {}
        for ln in tail:
            c = ln.split(",")
            if len(c) == 3 and c[0] == unit_name:
                rows[c[1]] = float(c[2])
        return rows
    return {}


def second_law(rep, unit_name):
    """(Q [kW], sum Q/T [W/K], T received, T rejected) of one unit in the entropy ledger."""
    for r in csv.DictReader(rep.get("entropyBalance_byUnit.csv", "").splitlines()):
        if r["unit"] == unit_name:
            return tuple(float(r[c]) for c in ("Q_heat_kW", "sum_Q_over_T_W_per_K",
                                               "T_heat_received_K", "T_heat_rejected_K"))
    return None


def published_names():
    """The <n> of every Q_<n>_kW and T_<n> result the column's sources write."""
    names = set()
    for f in sorted((gatekit.repo / "src/unitOperations/distillation").glob("*.cpp")):
        t = f.read_text(errors="replace")
        names |= set(re.findall(r'kpis_\["Q_(\w+)_kW"\]', t))
        names |= set(re.findall(r'kpis_\["T_(\w+)"\]', t))
    return names


def main():
    bad, notes = [], []
    try:
        binary = gatekit.binary("choupoSolve")
    except gatekit.GateRefusal as e:
        return gatekit.verdict(LABEL, [str(e)], "")

    rc, out, wit, rep = solve(binary, WITNESS)
    if wit is None:
        return gatekit.verdict(LABEL, ["the witness exits %d" % rc], "")
    u = unit(wit)
    k = wit["kpis"][u]
    declared = {4: -150.0, 12: 300.0}

    # (a) the tear twin, and the same twin one stage higher
    for shift in (0, -1):
        rc, out2, tw, _ = solve(binary, WITNESS, twin(shift))
        if tw is None:
            bad.append("(a) the twin (shift %d) exits %d: %s" % (shift, rc, out2.strip().splitlines()[-1][:200]))
            continue
        #  The phaseChanger closes its duty to about 4e-5 of it (299.988 kW for 300): the column is
        #  given the heat the exchangers DELIVERED, so the comparison is not limited by theirs.
        got = [tw["kpis"][e]["Q_kW"] for e in ("excool", "exheat")]
        if max(abs(got[0] + 150.0), abs(got[1] - 300.0)) > 0.05:
            bad.append("(a) the twin's exchangers delivered %s kW, not -150 and 300" % got)
        _, _, same, _ = solve(binary, WITNESS, lambda c: with_heat(c, entries(
            "name intercooler; stage 4; duty %.9f kW;" % got[0], "name sideReboiler; stage 12; duty %.9f kW;" % got[1])))
        if same is None:
            bad.append("(a) the column with the delivered duties did not solve")
            continue
        dx, dT, dQ = against(same, tw)
        agree = dx <= TOL_X and dT <= TOL_T and dQ <= TOL_Q
        if shift == 0:
            notes.append("the tear twin agrees to dx %.1e, dT %.1e K, dQ %.1e kW" % (dx, dT, dQ))
            if not agree:
                bad.append("(a) stageHeat is not the same column as the liquid drawn, heated outside and"
                           " returned: dx %.2e, dT %.2e K, dQ %.2e kW" % (dx, dT, dQ))
        elif agree or not dx > 1.0e3 * TOL_X:
            bad.append("(a) the twin one stage higher agrees too (dx %.2e): the comparison cannot see"
                       " a wrong stage" % dx)
        else:
            notes.append("one stage higher it departs by dx %.1e" % dx)

    # (b) the stage envelopes
    worst = envelope(wit, declared)
    for what, base, change in (
            ("Murphree 0.7", WITNESS, lambda c: gatekit.edit(flowsheet(c), "nStages ", "murphreeEfficiency 0.7; nStages ")),
            ("partial condenser", WITNESS, lambda c: gatekit.edit(flowsheet(c), "nStages ", "condenser { type partial; } nStages ")),
            ("reflux shares", WITNESS, lambda c: gatekit.edit(flowsheet(c), "nStages ",
                "refluxReturn ( { stage 1; share 0.6; } { stage 3; share 0.4; } ); nStages "))):
        rc, o, r, _ = solve(binary, base, change)
        if r is None:
            bad.append("(b) %s: exit %d" % (what, rc))
            continue
        e = envelope(r, declared)
        kr = r["kpis"][unit(r)]
        gap = abs(kr["Q_reboiler_kW"] - kr["Q_reboiler_ownEnvelope_kW"])
        if e > TOL_KW or gap > TOL_KW:
            bad.append("(b) %s: a stage took %.3e kW more or less than declared; reboiler against its own"
                       " envelope %.3e kW" % (what, e, gap))
        worst = max(worst, e)
    if envelope(wit, declared) > TOL_KW:
        bad.append("(b) the witness: a stage took %.3e kW more or less than declared" % envelope(wit, declared))
    notes.append("every stage took its declared heat to %.0e kW (4 columns)" % worst)

    # (c) the first law
    gb = wit["globalEnergyBoundary"]
    dH = gb["H_products_kW"] - gb["H_feeds_kW"]
    Q = k["Q_condenser_kW"] + k["Q_intercooler_kW"] + k["Q_sideReboiler_kW"] + k["Q_reboiler_kW"]
    gap = abs(k["Q_reboiler_kW"] - k["Q_reboiler_ownEnvelope_kW"])
    if abs(dH - Q) > TOL_KW or gap > TOL_KW:
        bad.append("(c) first law: dH %.6f kW against the duties %.6f kW; reboiler against its own envelope"
                   " %.2e kW" % (dH, Q, gap))
    if abs(k["Q_intercooler_kW"] + 150.0) > 1e-9 or abs(k["Q_sideReboiler_kW"] - 300.0) > 1e-9:
        bad.append("(c) the published stage duties are not the declared ones")
    notes.append("first law to %.0e kW, reboiler envelope to %.0e kW" % (abs(dH - Q), gap))

    # (d) one set of duties in the three ledgers
    items = heat_rows(rep, u)
    alloc = {a.get("port"): a["duty_kW"] for a in wit["utilityAllocation"] if a["unit"] == u} \
        if isinstance(wit.get("utilityAllocation"), list) else {}
    sl = second_law(rep, u)
    for name, q in (("intercooler", -150.0), ("sideReboiler", 300.0)):
        if abs(items.get("Q_%s_kW" % name, 0.0) - q) > 1e-3:
            bad.append("(d) the energy report has no item Q_%s_kW of %g kW" % (name, q))
        if abs(alloc.get(name, 0.0) - q) > 1e-3:
            bad.append("(d) the utility allocation has no row '%s' of %g kW" % (name, q))
    for what, got in (("the energy report", sum(items.values())), ("the utility allocation", sum(alloc.values())),
                      ("the second-law ledger", sl and sl[0]), ("the plant boundary", gb["Q_boundary_kW"])):
        if got is None or abs(got - Q) > 2e-3:
            bad.append("(d) %s adds up %s kW of heat for the column; its duties are %.4f kW" % (what, got, Q))

    if sl:
        #  the stage duties at their stages' temperatures, the two ends at the streams'
        want = 1e3 * (k["Q_reboiler_kW"] / sl[2] + k["Q_condenser_kW"] / sl[3]
                      + sum(q / profile(wit)["T"][st - 1] for st, q in declared.items()))
        if abs(sl[1] - want) > 1e-2:
            bad.append("(d) the entropy ledger has sum Q/T = %.4f W/K; with each stage duty at its stage's"
                       " temperature it is %.4f" % (sl[1], want))

    # (e) two duties on one stage; a zero duty
    _, _, one, _ = solve(binary, PLAIN, lambda c: with_heat(c, entries("name a; stage 5; duty 120 kW;")))
    _, _, two, _ = solve(binary, PLAIN, lambda c: with_heat(c, entries("name a; stage 5; duty 200 kW;",
                                                                      "name b; stage 5; duty -80 kW;")))
    _, _, zero, _ = solve(binary, PLAIN, lambda c: with_heat(c, entries("name a; stage 5; duty 0 kW;")))
    _, _, none, _ = solve(binary, PLAIN)
    if None in (one, two, zero, none):
        bad.append("(e) a column with one, two or zero duties did not solve")
    else:
        if profile(one) != profile(two) and max(against(one, two)) > 1e-9:
            bad.append("(e) +200 and -80 kW on a stage are not +120 kW: %s" % (against(one, two),))
        if against(zero, none) != (0.0, 0.0, 0.0):
            bad.append("(e) a duty of 0 kW moves the column: %s" % (against(zero, none),))
        if not against(one, none)[0] > 1e-5:
            bad.append("(e) +120 kW on stage 5 does not move the column: the key is not read")

    # (f) threads
    ans = []
    for n in ("1", "3"):
        _, _, r, _ = solve(binary, WITNESS, env={"CHOUPO_THREADS": n, "CHOUPO_PARALLEL_MIN_MS": "0"})
        ans.append(json.dumps([r["kpis"], r["profiles"]], sort_keys=True) if r else None)
    if ans[0] is None or ans[0] != ans[1]:
        bad.append("(f) one thread and three threads do not give the same column")

    # (g) the refusals
    heat = lambda s: (lambda c: with_heat(c, s))     # noqa: E731

    def model(word):
        def change(c):
            gatekit.edit(flowsheet(c), r"model\s+fullMESH;", "model %s;" % word, regex=True)
        return change

    def partial_top(c):
        with_heat(c, entries("name a; stage 1; duty 10 kW;"))
        gatekit.edit(flowsheet(c), "nStages ", "condenser { type partial; } nStages ")

    def wire(c):
        f = flowsheet(c)
        t = f.read_text()
        i = t.rindex(");")
        f.write_text(t[:i] + "{ name h; type heater; in bottoms; outputs ( hot );\n"
                     " energyInputs ( { from column45.intercooler; target Q; kind heat; } ); }\n" + t[i:])
        (c / "0" / "hot").write_text((c / "0" / "bottoms").read_text())

    refusals = [
        ("stage 1, total condenser", PLAIN, heat(entries("name a; stage 1; duty 10 kW;")), ("stageHeat", "stage 1")),
        ("stage 1, partial condenser", PLAIN, partial_top, ("stageHeat", "stage 1")),
        ("the reboiler stage", PLAIN, heat(entries("name a; stage 15; duty 10 kW;")), ("stageHeat", "the reboiler")),
        ("a stage that is not there", PLAIN, heat(entries("name a; stage 16; duty 10 kW;")), ("stageHeat", "1 to 15")),
        ("a fraction of a stage", PLAIN, heat(entries("name a; stage 4.5; duty 10 kW;")), ("stageHeat", "4.5")),
        ("one name twice", PLAIN, heat(entries("name a; stage 4; duty 10 kW;", "name a; stage 5; duty 1 kW;")),
         ("'a' is declared twice",)),
        ("a misspelled key", PLAIN, heat(entries("name a; stage 4; dutty 10 kW;")), ("`dutty`",)),
        ("no duty", PLAIN, heat(entries("name a; stage 4;")), ("declares no `duty`",)),
        ("a wire from a stage duty", WITNESS, wire, ("column45.intercooler", "stageHeat")),
        ("a utility that cannot serve", WITNESS,
         lambda c: gatekit.edit(flowsheet(c), "utility coolingWater;", "utility steamLP;"),
         ("port 'intercooler'", "steamLP")),
    ]
    for word in ("simultaneous", "WangHenke", "totalReflux", "rateBased"):
        refusals.append(("model " + word, WITNESS, model(word), ("stageHeat", "fullMESH", word)))
    reserved = published_names()
    if not {"reboiler", "condenser", "top", "bottom"} <= reserved:
        bad.append("(h) the published names could not be read from the sources: %s" % sorted(reserved))
    for n in sorted(reserved | {"shell", "refluxDrum", "decanter"}):
        refusals.append(("the name " + n, PLAIN, heat(entries("name %s; stage 4; duty 10 kW;" % n)),
                         ("'%s'" % n, "taken by the column")))
    for what, base, change, words in refusals:
        rc, o, _, _ = solve(binary, base, change)
        if rc == 0:
            bad.append("(g) %s: accepted (exit 0)" % what)
        elif not all(w in o for w in words):
            bad.append("(g) %s: refused without saying %s" % (what, [w for w in words if w not in o]))

    rc, o, _, _ = solve(binary, PLAIN, heat(entries("name small; stage 4; duty -20 kW;",
                                                    "name big; stage 11; duty 2500 kW;")))
    if rc == 0 or "runs dry" not in o or "'big'" not in o:
        bad.append("(g) a duty larger than the column can take: exit %d, and the dried stage and the duty"
                   " beside it are not named" % rc)

    notes.append("%d refusals by name, and a dried stage" % len(refusals))
    return gatekit.verdict(LABEL, bad, "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
