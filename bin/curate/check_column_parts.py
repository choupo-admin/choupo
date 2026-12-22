#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the internal streams a column publishes for its top close in mass.

    bin/curate/check_column_parts.py [case ...]

WHY THIS EXISTS (C589).  A distillation column publishes its parts and the
named streams between them (`overhead`, `condensate`, `reflux`; see
src/result/ColumnParts.H).  The sizer and the layout read them, so a stream
that does not close sends a wrong flow to a condenser or a drum without
anything failing: a partial condenser was once sized across a total
condenser's temperatures and a drum on the distillate vapour's flow, both at
exit 0.  This gate holds, per component and per column, on the result JSON:

  * the CONDENSER closes: overhead = condensate (a condenser does not react);
  * the REBOILER closes (slice 3a): sumpLiquid = boilup + the flowsheet's own
    bottoms (named by `product:bottoms=`); at total reflux, which draws
    nothing, sumpLiquid = boilup; and where the model path computed the
    reboiler's own energy envelope it is the same number as the KPI
    `Q_reboiler_ownEnvelope_kW` (one home).  The gap between that envelope and
    `Q_reboiler_kW` is NOT judged here: under CMO it is the other envelopes'
    residual, announced and held by the column's own `reboilerClosure`
    (measured 2026-12-01: 5-15 % on 30 CMO columns, so no tolerance fits);
  * the DRUM or DECANTER closes: condensate = reflux + the draw, where the draw
    is the flowsheet's own distillate stream (named by `product:distillate=`,
    never copied) -- for a partial condenser the vapour distillate leaves the
    condenser itself, so the identity is the same with the vapour product.

A swapped stage index (V[0] for V[1] at the partial condenser's inlet) or a
reflux priced on a different flow than the distillate was drawn at makes the
sum miss by the flow's own size, far outside TOL.  What the gate does NOT
judge: energy (the two duties are the column's KPIs), the bottom (next slice),
and a column whose stage 1 carries a feed or a draw (named in EXEMPT).
"""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from suite_cache import SCOPED, stdout_of   # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
TOL = 1e-6          # relative to the condensate flow, per component

#  A column whose stage 1 carries a feed or a side draw breaks the identity
#  legitimately; each entry names the reason.
EXEMPT: dict = {}


def json_block(txt: str, key: str):
    at = txt.find('"%s": ' % key)
    if at < 0:
        return None
    try:
        return json.JSONDecoder().raw_decode(txt, at + len(key) + 4)[0]
    except ValueError:
        return None


def column_cases():
    for fd in sorted(ROOT.glob("tutorials/**/system/flowsheetDict")):
        try:
            t = fd.read_text(errors="ignore")
        except OSError:
            continue
        if "distillationColumn" not in t:
            continue
        cd = fd.parent / "controlDict"
        if cd.exists() and "choupoSolve" in cd.read_text(errors="ignore"):
            yield fd.parent.parent


def run(case: Path):
    txt = stdout_of(case)
    if txt is not None:
        return txt
    if SCOPED:
        return None
    p = subprocess.run([str(ROOT / "choupoSolve"), str(case)],
                       capture_output=True, text=True, timeout=1800)
    return p.stdout + p.stderr


def flow(s):
    F = s["F"]
    return {c: F * v for c, v in s["composition"].items()}


def product(rec, role):
    for p in rec["parts"]:
        for o in p["out"]:
            if o.startswith("product:%s=" % role):
                return o.split("=", 1)[1]
    return None


def judge(case, parts, streams, bad, kpis=None):
    rel = case.relative_to(ROOT).as_posix()
    n = 0
    for unit, rec in parts.items():
        if (rel, unit) in EXEMPT:
            continue
        st = rec["streams"]
        if "overhead" not in st:
            continue                 # this model path publishes no streams yet
        prod = product(rec, "distillate")
        nodraw = not any(o.startswith("product:distillate") for p in rec["parts"] for o in p["out"])
        if not nodraw and (prod is None or prod not in streams):
            bad.append("%s %s: the distillate product is not resolvable" % (rel, unit))
            continue
        ov, co, rf = flow(st["overhead"]), flow(st["condensate"]), flow(st["reflux"])
        dr = {} if nodraw else flow(streams[prod])
        scale = max(sum(co.values()), 1e-300)
        for c in co:
            e1 = abs(ov.get(c, 0) - co[c]) / scale
            e2 = abs(co[c] - rf.get(c, 0) - dr.get(c, 0)) / scale
            if e1 > TOL:
                bad.append("%s %s: condenser, %s: overhead %.6g vs condensate %.6g"
                           % (rel, unit, c, ov.get(c, 0), co[c]))
            if e2 > TOL:
                bad.append("%s %s: drum/decanter, %s: condensate %.6g vs reflux+draw %.6g"
                           % (rel, unit, c, co[c], rf.get(c, 0) + dr.get(c, 0)))
        if "sumpLiquid" in st:
            sp, bo = flow(st["sumpLiquid"]), flow(st["boilup"])
            bt = {}
            if not any(o.startswith("product:bottoms") for p in rec["parts"] for o in p["out"]):
                pass
            else:
                bn = product(rec, "bottoms")
                if bn is None or bn not in streams:
                    bad.append("%s %s: the bottoms product is not resolvable" % (rel, unit))
                    continue
                bt = flow(streams[bn])
            scale = max(sum(sp.values()), 1e-300)
            for c in sp:
                e3 = abs(sp[c] - bo.get(c, 0) - bt.get(c, 0)) / scale
                if e3 > TOL:
                    bad.append("%s %s: reboiler, %s: sumpLiquid %.6g vs boilup+bottoms %.6g"
                               % (rel, unit, c, sp[c], bo.get(c, 0) + bt.get(c, 0)))
            env = rec.get("reboilerEnvelope_kW")
            k = (kpis or {}).get(unit, {})
            if env is not None and "Q_reboiler_ownEnvelope_kW" in k:
                if abs(env - k["Q_reboiler_ownEnvelope_kW"]) > 1e-9 * max(abs(env), 1.0):
                    bad.append("%s %s: reboiler envelope %.9g is not the KPI %.9g"
                               % (rel, unit, env, k["Q_reboiler_ownEnvelope_kW"]))
        n += 1
    return n


def main():
    cases = [Path(a).resolve() for a in sys.argv[1:]] or list(column_cases())
    bad, judged, skipped = [], 0, 0
    for case in cases:
        txt = run(case)
        if txt is None:
            skipped += 1
            continue
        parts = json_block(txt, "columnParts")
        streams = json_block(txt, "streams") or {}
        if not parts:
            continue
        judged += judge(case, parts, streams, bad, json_block(txt, "kpis") or {})
    if bad:
        print("FAIL column parts: %d identity break(s)" % len(bad))
        for b in bad:
            print("  " + b)
        return 1
    if judged == 0 and SCOPED:
        print("NO SUBJECT: no column in this pass published parts")
        return 3
    print("check_column_parts: OK -- %d column(s) close overhead = condensate = "
          "reflux + draw to %.0e%s" % (judged, TOL,
          (" (%d case(s) not in this pass)" % skipped) if skipped else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
