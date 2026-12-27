#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: `declaredSeparator` divides each component by the fraction the case declares, loses nothing,
and names the heat that keeps both outlets at the inlet's temperature.

    bin/curate/check_declared_separator.py

WHY THIS EXISTS (C1012 E10).  A separation stated by its result is the easiest unit to write wrong at
exit 0: a removed part that leaves by no stream, a fraction of 90 read as 90 instead of 0.90, a removed
vapour whose latent heat nobody pays.  The user-defined `componentSplitter` of userOp02 labels both its
outlets a liquid whatever they are, which is that third defect.

WHAT THIS GATE CHECKS, on copies of tutorials/steady/separation/declaredSep01_used_water:
  (a) as shipped: removed = r x inlet and treated + removed = inlet for each component, both outlets at
      the inlet's T and P, the report says DECLARED, mass and elements HOLD, Q is zero;
  (b) a liquid of benzene and toluene at 355 K, 1 atm, losing part of its benzene: the removed benzene is a
      VAPOUR, Q is its latent heat (between 28 and 33 kJ per mol removed) and the energy report, which
      prices the streams by itself, closes with it;
  (c) the ends: nothing removed (the removed stream is EMPTY) and everything removed, exit 0;
  (d) refused by name: a fraction of 90, of -0.1, a name that is no component, no `removal`, one outlet,
      a temperature in `operation`.
NOT CHECKED: that a declared split can be reached by any equipment (nothing in the engine knows), a pinned
two-phase inlet, a recycle through the unit.
"""
import json, os, re, shutil, subprocess, sys, tempfile

import case_records   # noqa: E402 -- the script's own folder is on the path

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NAME = "check_declared_separator"
CASE = "tutorials/steady/separation/declaredSep01_used_water"
REMOVAL = r"removal\s*\{[^}]*\}"


def sub1(path, pat, new):
    s = open(path, encoding="utf-8").read()
    s, n = re.subn(pat, new, s, count=1)
    if n != 1:
        sys.exit(f"{NAME}: FAILED -- the fixture case changed: /{pat}/ not found in {path}")
    open(path, "w", encoding="utf-8").write(s)


def run(tmp, name, edits=(), organics=False):
    d = os.path.join(tmp, name)
    shutil.copytree(os.path.join(ROOT, CASE), d,
                    ignore=shutil.ignore_patterns("converged", "reports", "expected", "*.csv"))
    case_records.unpin(d)
    for pat, new in edits:
        sub1(d + "/system/flowsheetDict", pat, new)
    if any(new == "( treated )" for _, new in edits):
        os.remove(d + "/0/removed")                    # a stream the graph no longer names
    if organics:
        sub1(d + "/constant/thermoPhysPropDict", r"\( water  phenol \)", "( toluene  benzene )")
        for s in ("used", "treated", "removed"):
            sub1(f"{d}/0/{s}", r"water\s+[\d.]+", "toluene 12")
            sub1(f"{d}/0/{s}", r"phenol\s+[\d.]+", "benzene 8")
            sub1(f"{d}/0/{s}", r"T(\s+)300 K", r"T\g<1>355 K")
    p = subprocess.run([os.path.join(ROOT, "choupoSolve"), d], capture_output=True, text=True, timeout=100,
                       env=dict(os.environ, CHOUPO_HOME=ROOT))
    out = p.stdout + p.stderr
    res = None
    if "<<<Choupo:result-begin>>>" in out:
        a = out.rindex("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
        res = json.loads(out[a:out.index("<<<Choupo:result-end>>>", a)], strict=False)
    return p.returncode, out, res


def flows(res, stream):
    s = res["streams"][stream]
    return {k: s["F"] * v for k, v in s["composition"].items()}, s


def main():
    bad = []

    def need(ok, what):
        if not ok:
            bad.append(what)

    with tempfile.TemporaryDirectory(prefix="choupo_declsep_") as tmp:
        rc, out, res = run(tmp, "a")
        if rc or not res:
            sys.exit(f"{NAME}: FAILED -- (a) exit {rc}: {out[-300:]}")
        (used, su), (tr, st), (rm, sr) = (flows(res, s) for s in ("used", "treated", "removed"))
        for c, r in (("phenol", 0.90), ("water", 0.01)):
            need(abs(rm[c] - r * used[c]) <= 1e-9 * used[c], f"(a) {c} removed {rm[c]:g}, declared {r} x {used[c]:g}")
            need(abs(rm[c] + tr[c] - used[c]) <= 1e-9 * used[c], f"(a) {c}: treated + removed is not the inlet")
        need(all(abs(s[k] - su[k]) == 0 for s in (st, sr) for k in ("T", "P")), "(a) an outlet left the inlet's T or P")
        need("the removal fractions are DECLARED by the case, not predicted" in out, "(a) the report does not say DECLARED")
        for law in ("mass", "elements"):
            need(f'"law":"{law}","verdict":"HOLDS"' in out, f"(a) the {law} balance does not hold")
        need(res["kpis"]["regen"]["Q"] == 0.0, f"(a) Q = {res['kpis']['regen']['Q']} W, an ideal liquid needs none")

        rc, out, res = run(tmp, "b", [(REMOVAL, "removal { benzene 0.5; }")], organics=True)
        if rc or not res:
            bad.append(f"(b) exit {rc}: {out[-300:]}")
        else:
            _, sr = flows(res, "removed")
            q = res["kpis"]["regen"]["Q_kW"]
            need(sr["vf"] == 1.0, f"(b) pure benzene at 355 K and 1 atm carries vf = {sr['vf']}")
            need(28.0 < q / (sr["F"] * 1000.0) < 33.0, f"(b) Q = {q} kW for {sr['F'] * 1000} mol/s of vapour")
            g = res["globalEnergyBoundary"]
            need(abs(g["Q_heat_kW"] - q) < 1e-9 * abs(q) and abs(g["residual_kW"]) < 1e-6 * abs(q),
                 f"(b) the energy report closes to {g['residual_kW']} kW with Q = {g['Q_heat_kW']} kW, the unit's is {q}")

        rc, out, res = run(tmp, "c0", [(REMOVAL, "removal { phenol 0; }")])
        need(rc == 0 and res and res["streams"]["removed"]["F"] == 0.0
             and "nothing of it is removed: water" in out, f"(c) nothing removed: exit {rc}")
        rc, out, res = run(tmp, "c1", [(REMOVAL, "removal { phenol 1; water 1; }")])
        need(rc == 0 and res and res["streams"]["treated"]["F"] == 0.0, f"(c) everything removed: exit {rc}")

        for tag, pat, new, says in (
                ("90", REMOVAL, "removal { phenol 90; }", "is outside [0, 1]"),
                ("-0.1", REMOVAL, "removal { phenol -0.1; }", "is outside [0, 1]"),
                ("no component", REMOVAL, "removal { fenol 0.9; }", "names no component of this case's package"),
                ("no removal", REMOVAL, "", "no `removal {}` block"),
                ("one outlet", r"\( treated  removed \)", "( treated )", "needs two outlets"),
                ("a temperature", REMOVAL, "T 350 K; removal { phenol 0.9; }", "is not read by this unit")):
            rc, out, _ = run(tmp, "d_" + tag.replace(" ", "_"), [(pat, new)])
            need(rc != 0 and says in out, f"(d) {tag}: exit {rc}, the sentence \"{says}\" {'found' if says in out else 'NOT found'}")
    if bad:
        print(f"{NAME}: FAILED ({len(bad)} finding(s))")
        for b in bad:
            print("  " + b)
        return 1
    print(f"{NAME}: OK -- each component divided by its declared fraction and nothing lost, a removed vapour charged its"
          " latent heat as the energy report prices it, both ends run, six wrong declarations refused by name."
          "  NOT CHECKED: that any equipment reaches the declared split, a pinned two-phase inlet, a recycle through the unit.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
