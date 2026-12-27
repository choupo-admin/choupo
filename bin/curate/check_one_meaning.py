#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a published name says WHICH quantity it is, and a key no unit reads is refused (BACKLOG C1068, C1085, C1043).

    bin/curate/check_one_meaning.py

Shipped cases, run in private copies; every number below is recomputed here from the printed ones.

  (a) THE KIND OF FRICTION FACTOR.  pipe01, 04 and 06: `frictionFactorDarcy` is the f of
      dP = f L/D rho v^2/2, its older name `frictionFactor` is the same number, and where the report prints
      f_Fanning the two differ by 4.  The report of a flow curve prints both with their names.
      THE DEFECT IT NAMES: one name for two factors four times apart (a pipe's KPI, an exchanger's f_tube).
  (b) THE KIND OF VISCOSITY.  pipe04 and 05: `viscosityEffective` is tau_w D/(8 v), with tau_w from the
      printed pressure drop, and it is not tau_w over the wall's shear rate (pipe04, by n' of the curve).
  (c) THE TWO LAMINAR LIMITS.  pipe01 slowed to Re 2200 is laminar (limit 2300); pipe06 slowed to
      Re_MR 2200 is not (limit 2100), and its report says which limit it used.
  (d) WHOSE Tsat.  condenser03 (steam with air) says that its Tsat is the one of water alone at the total
      pressure and that the stream is a mixture; condenser01 (one component) does not say the second thing.
  (e) A KEY NOBODY READS.  `feed F;`, `composition { }` and `inputStreams ( F );` written inside a unit's block
      are refused with the unit, the key and the spelling of a wire; `in F;` and `inputs ( F );` give the same
      answer.  THE DEFECT IT NAMES: `feed F1;` dropped in silence, the unit running without that stream.
  (f) THE NEED OF THE BUNDLE BOUGHT.  hxBought01 with `area 0;`: the installed area, below the calculated
      one, is said to be below it, and `A_neededByBought` = Q/(U F LMTD) of the sheet's own bought bundle and
      is not larger than the area.  THE DEFECT IT NAMES: "-3.33 % above the calculated", two tube lengths compared.
  (g) A MARCH OF NO STEPS.  column22 at 49.9 kmol/h started from its own converged profile at 49: retry rung 2
      says that it takes no step and repeats no Newton; the `[work]` line under an assembled Jacobian
      names the audit it counts.  THE DEFECT IT NAMES: 80 identical iterations.

NOT CHECKED: the f_tube of the exchanger unit (its file is another slice's), any physics.

SABOTAGES (2026-12-26, one build with all of them, in a copy of the tree): `frictionFactorDarcy` fed with the Fanning
value: (a) FAILS on the four pipes (pipe01 0.00482 against 0.01929); `viscosityEffective` fed with 0.8 of itself:
(b) FAILS (pipe04 0.1308 against 0.1634); the limit of a flow curve set to 2300: (c) FAILS, Re_MR 2217 laminar; the
mixture's sentence never printed: (d) FAILS on condenser03; the refusal of the three keys skipped: (e) FAILS six
times, "dropped in silence" at exit 0 beside the wire; the need of the calculated bundle published as the bought
one's: (f) FAILS, 42.27 m2 needed and 40.86 there; the test for a march of no step removed and the audit filed as
FD-coloured again: (g) FAILS twice.
"""
import json
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

#  the rglob of arm (f) walks the design sheets of the gate's own copy of hxBought01, never the tree
SCAN_ROOTS = ("src", "tutorials/steady/hydraulics", "tutorials/steady/heat",
              "tutorials/steady/distillation/column22_wide_boiling_retry",
              "tutorials/steady/distillation/column29b_two_liquid_stages")
HYD = "tutorials/steady/hydraulics/"
HEAT = "tutorials/steady/heat/"
COL = "tutorials/steady/distillation/column22_wide_boiling_retry"


def solve(case):
    return gatekit.run(gatekit.binary("choupoSolve"), case, inside=True)


def kpis(out, unit, holds):
    line = next((q for q in out.splitlines() if q.lstrip().startswith(f'"{unit}": {{') and f'"{holds}"' in q), None)
    if line is None:
        raise gatekit.GateRefusal(f"no KPIs of {unit} with {holds}: {out[-300:]}")
    return json.loads("{" + line.strip().rstrip(",") + "}")[unit]


def shipped(name, edits=()):
    with gatekit.probe_copy(name) as d:
        for rel, old, new in edits:
            gatekit.edit(d / rel, old, new, regex=True)
        return solve(d)


def off(a, b):
    return abs(a / b - 1.0) if b else abs(a)


def pipes(fail, notes):
    for name, unit in (("pipe01_water_line", None), ("pipe04_powerlaw_polymer_solution", "L1"), ("pipe05_herschelbulkley_clay_slurry", None),
                       ("pipe06_turbulent_dodge_metzner", None)):
        text = (gatekit.repo / HYD / name / "system/flowsheetDict").read_text()
        unit = re.search(r"units\s*\(\s*\{\s*name\s+(\w+);", text).group(1)
        D, L = (float(re.search(r"\b%s\s+([0-9.eE+-]+)\s+m;" % q, text).group(1)) for q in "DL")
        rc, out = shipped(HYD + name)
        if rc:
            fail.append(f"(a) {name} exits {rc}: {out[-200:]}")
            continue
        k = kpis(out, unit, "frictionFactorDarcy") if '"frictionFactorDarcy"' in out else {}
        if not k:
            fail.append(f"(a) {name} publishes no frictionFactorDarcy: the kind of its factor is not said")
            continue
        f, v, rho = k["frictionFactorDarcy"], k["velocity"], k["density"]
        want = 2.0 * k["dP_friction"] * D / (L * rho * v * v)
        if off(f, want) > 1e-5 or f != k["frictionFactor"]:
            fail.append(f"(a) {name}: frictionFactorDarcy {f:.6g}, f of its own pressure drop {want:.6g}, `frictionFactor` {k['frictionFactor']:.6g}")
        m = re.search(r"f_Fanning = ([0-9.]+).*?f_Darcy = 4 f_Fanning = ([0-9.]+)", out)
        if name[:6] != "pipe01":
            if not m or abs(4 * float(m.group(1)) - f) > 4e-6 or abs(float(m.group(2)) - f) > 1e-6:
                fail.append(f"(a) {name}: the report does not print f_Fanning and f_Darcy = 4 f_Fanning")
            muE = k["dP_friction"] * D / (4 * L) * D / (8 * v)
            if off(k.get("viscosityEffective", 0.0), muE) > 1e-5 or k.get("viscosityEffective") != k["viscosity"]:
                fail.append(f"(b) {name}: viscosityEffective {k.get('viscosityEffective')}, tau_w D/(8 v) = {muE:.6g}")
            if name[:6] == "pipe04":
                n = float(re.search(r"n' = ([0-9.]+)", out).group(1))
                notes.append(f"pipe04 effective viscosity {muE:.4g} Pa.s against {muE * 4 * n / (3 * n + 1):.4g} for tau/rate at its wall")
        elif not re.search(r"Friction factor: +f_Darcy = ", out):
            fail.append("(a) pipe01: the report prints a friction factor without its kind")
        notes.append(f"{name[:6]} Darcy {f:.5f}")


def limits(fail, notes):
    #  slowed by the flow, at the shipped properties: Re goes as the flow, Re_MR as v^(2-n)
    for name, tag, laminar in (("pipe01_water_line", "Re", True), ("pipe06_turbulent_dodge_metzner", "Re_MR", False)):
        d0 = gatekit.repo / HYD / name
        text = (d0 / "system/flowsheetDict").read_text()
        unit = re.search(r"units\s*\(\s*\{\s*name\s+(\w+);", text).group(1)
        feed = re.search(r"^\s*in(?:puts)?\s+\(?\s*(\w+)", text, re.M).group(1)
        flow = re.compile(r"^(\s*\w+\s+)([0-9.eE+-]+)(\s+kmol/h;)", re.M)
        F0 = float(flow.search((d0 / "0" / feed).read_text()).group(2))
        lo, hi, k, out = 0.0, 1.0, {}, ""
        for _ in range(40):
            s = 0.5 * (lo + hi)
            with gatekit.probe_copy(HYD + name) as d:
                p = d / "0" / feed
                p.write_text(flow.sub(lambda q: f"{q.group(1)}{F0 * s:.9g}{q.group(3)}", p.read_text(), count=1))
                rc, out = solve(d)
            seen = re.search(r"Re_MR = ([0-9.]+) lies between the laminar limit", out)
            if rc and not seen:
                break
            k = kpis(out, unit, "reynolds") if not rc else {"reynolds": float(seen.group(1))}
            if abs(k["reynolds"] - 2200.0) < 20.0:
                break
            lo, hi = (s, hi) if k["reynolds"] < 2200.0 else (lo, s)
        refused = rc != 0 and "2100" in out                # the window between laminar and turbulent has no factor
        if rc and not refused:
            fail.append(f"(c) {name} slowed: exit {rc}, {out[-200:]}")
        elif laminar and (rc or k["regime"] != 0):
            fail.append(f"(c) {name} at Re {k.get('reynolds')}: regime {k.get('regime')}, laminar below 2300 expected")
        elif not laminar and not refused and (k["regime"] == 0 or "laminar below Re_MR 2100" not in out):
            fail.append(f"(c) {name} at Re_MR {k['reynolds']:.0f}: regime {k['regime']}, or the limit 2100 is not printed")
        notes.append(f"{tag} 2200 {'laminar' if laminar else 'not laminar'}")


def condensers(fail, notes):
    alone, mixed = "alone at the total pressure", "this stream is a mixture"
    for name, two in (("condenser01_film_nusselt", False), ("condenser03_air_in_steam", True)):
        rc, out = shipped(HEAT + name)
        if rc or alone not in out or (mixed in out) != two:
            fail.append(f"(d) {name}: exit {rc}; Tsat {'says' if alone in out else 'does NOT say'} whose it is, and the stream is "
                        f"{'' if mixed in out else 'not '}called a mixture")


def wires(fail, notes):
    name = HYD + "pipe01_water_line"
    text = (gatekit.repo / name / "system/flowsheetDict").read_text()
    m = re.search(r"^\s*in(?:puts)?\s+\(?\s*(\w+)\s*\)?;[^\n]*", text, re.M)
    if not m:
        raise gatekit.GateRefusal("pipe01 no longer wires its inlet by `in` or `inputs`")
    F, line = m.group(1), re.escape(m.group(0))
    for key, body in (("feed", f"feed {F};"), ("composition", "composition { water 1; }"), ("inputStreams", f"inputStreams ( {F} );")):
        for kept in ("", f"        in {F};\n"):             # with no wire, and beside one
            rc, out = shipped(name, [("system/flowsheetDict", line, f"{kept}        {body}")])
            if rc == 0 or f"`{key}" not in out or "an inlet is a wire" not in out:
                fail.append(f"(e) `{body}` in the block{' beside its wire' if kept else ''}: exit {rc}, "
                            + ("the key is not named" if rc else "dropped in silence"))
    seen = {}
    for w in (f"in {F};", f"inputs ( {F} );"):
        rc, out = shipped(name, [("system/flowsheetDict", line, "        " + w)])
        seen[w] = (rc, re.findall(r'"(dP_\w+|velocity)": ([^,}]+)', out))
    if len({repr(v) for v in seen.values()}) != 1 or next(iter(seen.values()))[0] != 0:
        fail.append(f"(e) the two spellings of a wire disagree: {seen}")


def bought(fail, notes):
    with gatekit.probe_copy(HEAT + "hxBought01_margin_and_stock") as d:
        gatekit.edit(d / "system/postDict", r"^\s*area\s+0\.10;", "area 0;", regex=True)
        rc, out = solve(d)
        sheets = [p for p in d.rglob("*") if p.is_file() and "A_bought" in p.read_text(errors="ignore") and "design" in str(p)]
        page = "\n".join(p.read_text(errors="ignore") for p in sheets) + out
    if rc:
        fail.append(f"(f) hxBought01 at a zero margin: exit {rc}")
        return
    val = lambda key: next((float(q) for q in re.findall(r'"%s"[^0-9\-]*?([-0-9.eE+]+)' % key, out) if q), None)
    A, calc, need, U, F, dT, Q = (val(q) for q in ("A_bought", "A_calculated", "A_neededByBought", "U", "F", "LMTD", "Q_kW"))
    if need is None:
        fail.append("(f) hxBought01 at a zero margin: the sheet does not say what the bought bundle itself needs")
        return
    if A >= calc:
        raise gatekit.GateRefusal(f"hxBought01 at a zero margin buys {A} >= {calc} m2: this arm needs a bought area under the calculated one")
    if need > A * (1 + 1e-9):
        fail.append(f"(f) the bought bundle needs {need:.4f} m2 and has {A:.4f}")
    if "BELOW the calculated" not in page or re.search(r"-[0-9.]+ % above the calculated", page):
        fail.append("(f) a bought area under the calculated one is not said to be below it")
    notes.append(f"hxBought01 at no margin buys {A:.2f} m2, needs {need:.2f}, calculated {calc:.2f} for the other tube length")
    return U, F, dT, Q


def march(fail, notes):
    with gatekit.probe_copy(COL) as a, gatekit.probe_copy(COL) as b:
        rate = r"^(\s*distillateRate\s+)[0-9.]+(?=\s+kmol/h;)"
        gatekit.edit(a / "system/flowsheetDict", rate, "            distillateRate 49", regex=True)
        gatekit.edit(b / "system/flowsheetDict", rate, "            distillateRate 49.9", regex=True)
        rc, out = solve(a)
        src = a / "converged/internalStates"
        if rc or not src.is_dir():
            raise gatekit.GateRefusal(f"column22 at 49 kmol/h: exit {rc}, no converged profile to start from")
        shutil.copytree(src, b / "0/internalStates", dirs_exist_ok=True)
        rc, out = solve(b)
    if "the march takes no step" not in out or re.search(r"retry rung 2\): pseudo-transient continuation, 0 step", out):
        fail.append(f"(g) column22 at 49.9 from the profile of 49: exit {rc}, rung 2 repeats the Newton that failed")
    if rc:
        fail.append(f"(g) column22 at 49.9 from the profile of 49 no longer converges on a later rung: exit {rc}")
    rc, out = shipped("tutorials/steady/distillation/column29b_two_liquid_stages", [("system/flowsheetDict", r"model\s+fullMESH;", "model simultaneous;")])
    work = next((q for q in out.splitlines() if "[work] column solve" in q), "")
    if "FD audit of the assembled Jacobian" not in work:
        fail.append(f"(g) column29b, assembled Jacobian: the work line reads `{work[:160]}`")


def main():
    fail, notes = [], []
    for arm in (pipes, limits, condensers, wires, bought, march):
        try:
            arm(fail, notes)
        except (gatekit.GateRefusal, gatekit.EditNotApplied) as e:
            fail.append(f"{arm.__name__}: {e}")
    return gatekit.verdict("check_one_meaning", fail, "every name says its quantity and a key nobody reads is refused: " + "; ".join(notes))


if __name__ == "__main__":
    sys.exit(main())
