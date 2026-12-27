#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the outlets and the volumes a compressor publishes are states of its
fluid (BACKLOG C1011 E2, E3).

THE DEFECT IT WOULD HAVE CAUGHT.  The compressor published no density and no
volumetric flow, so the heat pumped per cubic meter of suction was read from the
VALVE's vapor density: right only while the suction is the saturated vapor the
valve makes, and a superheated suction would have been priced with it.
And the isentropic outlet was searched on the VAPOR branch whatever the entropy:
isobutane compressed from saturated vapor to 4.63 bar printed T_out_isen =
303.41 K, a vapor 4.7 K below the temperature at which it condenses.

WHAT IT RUNS: five shipped cases in private copies, with this tree's engine.

WHAT IT CHECKS, per compressor:
  (a) massFlow = F M, and at each end rho Q = massFlow; volumeRatio = Q_out / Q_in;
  (b) air on an ideal gas (compressor01_air): rho = P M / (R T), written here, at
      the suction and at the discharge;
  (c) on the refrigeration cycles the suction IS the saturated vapor the valve
      makes, at the same T and P: rho_in equals the valve's rho_V_out (one
      quantity, one value).
  (d) isobutane, whose saturated-vapor entropy rises with temperature: the
      isentropic outlet stands at the condenser's saturation temperature with
      0 < vf_out_isen < 1, and the run announces it;
  (e) the same machine with eta 1 and with eta 0.97: the PUBLISHED outlet stream
      is two-phase at that temperature, the entropy ledger makes 0 of the first
      (1e-6 of the entropy carried) and the unit's own dS_gen of the second, and
      the enthalpy it gained is the shaft work;
  (f) on ONE saturation plateau dh = T ds, so for eta 0.97
      eta = (h_out - h_in - T dS) / (h_out - h_in), every term published;
  (g) `W_shaft` set to the published work gives the same discharge pressure and
      the same isentropic state back;
  (h) ammonia, whose outlet is far from the dome, keeps vf_out_isen 1 and its
      temperatures (373.507 and 402.880 K);
  (i) a MIXTURE (isobutane + butane, built here) compressed to 4 bar with eta 1:
      its published outlet is two-phase, its entropy is the suction's and its
      enthalpy gain the shaft work.  The search on the vapor branch passed the
      whole dome and answered 305.4 K, below the bubble point, called dry.

WHAT IT DOES NOT CHECK: that a density is right (the records and the equations
of state have their own gates).
"""
import csv
import io
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

ROOT = gatekit.repo
LABEL = "check_compressor_outlet"
AIR = "tutorials/steady/rotating/compressor01_air"
AMMONIA = "tutorials/steady/power/heatPump01_ammonia_cycle"
WATER = "tutorials/steady/power/heatPump02_water_vacuum_cycle"
CUBIC = "tutorials/steady/power/refrigerant01_ammonia_cubic"
ISOBUTANE = "tutorials/steady/power/refrigerant04_isobutane"
SCAN_ROOTS = ("src", AIR, AMMONIA, WATER, CUBIC, ISOBUTANE)
R = 8.314462618
M_AIR = 0.79 * 28.0134 + 0.21 * 31.9988          # g/mol, the case's 79/21 mixture
LEDGER = Path("reports") / "balances" / "entropyBalance_byUnit.csv"
RESULT = re.compile(r"<<<Choupo:result-begin>>>\n(.*?)<<<Choupo:result-end>>>", re.S)


def mixture(case):
    """compressor01_air's flowsheet on isobutane + butane, Peng-Robinson."""
    shutil.rmtree(case / "constant")
    shutil.copytree(ROOT / ISOBUTANE / "constant", case / "constant")
    (case / "constant" / "propertyManifest").unlink()
    pkg = case / "constant" / "thermoPhysPropDict"
    pkg.write_text(re.sub(r"\( isoButane \)", "( isoButane nButane )", pkg.read_text()))
    for name, T, P in (("feed", 263.15, 85000), ("out", 310, 400000)):
        (case / "0" / name).write_text("componentMolarFlows { isoButane 2.0 kmol/h; nButane 1.6 kmol/h; }\n"
                                       f"T {T} K;\nP {P} Pa;\nphase gas;\n")


def ask(rel, edit=None, prepare=None):
    """Run a private copy of `rel`; (exit code, output, result with `ledger`)."""
    with tempfile.TemporaryDirectory(prefix="compressorOutlet.") as d:
        case = Path(d) / Path(rel).name
        shutil.copytree(ROOT / rel, case)
        if edit:
            fd = case / "system" / "flowsheetDict"
            old = fd.read_text()
            new = edit(old)
            if new == old:
                raise SystemExit(f"{LABEL}: the edit of {rel} changed nothing: the arm would judge another run")
            fd.write_text(new)
        if prepare:
            prepare(case)
        (case / LEDGER).unlink(missing_ok=True)          # a file of another run
        code, txt = gatekit.run(gatekit.binary("choupoSolve"), case)
        rows = []
        if (case / LEDGER).is_file():
            rows = list(csv.DictReader(io.StringIO((case / LEDGER).read_text())))
    m = RESULT.findall(txt)
    res = json.loads(m[-1]) if m else {}
    res["ledger"] = {q["unit"]: float(q["S_gen_W_per_K"]) for q in rows if q.get("S_gen_W_per_K")}
    return code, txt, res


def close(fails, tag, what, got, want, rel):
    if got is None or not abs(got - want) <= rel * abs(want):
        fails.append(f"({tag}) {what} = {got}, want {want:.8g} within {rel:g}")


def volume_arms(fails):
    for rel, unit in ((AIR, "compressor01"), (AMMONIA, "compressor"), (WATER, "compressor"),
                      (CUBIC, "compressor"), (ISOBUTANE, "compressor")):
        name = Path(rel).name
        code, txt, res = ask(rel)
        k = (res.get("kpis") or {}).get(unit) or {}
        if code != 0 or not k:
            fails.append(f"({name}) exit {code}, no KPIs of `{unit}`: {txt[-300:]}")
            continue
        missing = [q for q in ("massFlow", "Q_in", "Q_out", "rho_in", "rho_out", "volumeRatio") if q not in k]
        if missing:
            fails.append(f"(a) {name}: the compressor publishes no {', '.join(missing)}")
            continue
        for end in ("in", "out"):
            close(fails, "a", f"{name} rho_{end} Q_{end}", k[f"rho_{end}"] * k[f"Q_{end}"], k["massFlow"], 1e-9)
        close(fails, "a", f"{name} volumeRatio", k["volumeRatio"], k["Q_out"] / k["Q_in"], 1e-9)
        if rel == AIR:
            close(fails, "a", f"{name} massFlow", k["massFlow"], k["F"] * M_AIR, 1e-5)
            for end in ("in", "out"):
                close(fails, "b", f"{name} rho_{end}", k[f"rho_{end}"],
                      k[f"P_{end}"] * M_AIR / 1000 / (R * k[f"T_{end}"]), 1e-5)
        else:
            close(fails, "c", f"{name} rho_in (the valve's rho_V_out)", k["rho_in"],
                  res["kpis"]["expansionValve"].get("rho_V_out", 0.0), 1e-7)


def outlet_arms(fails):
    ok = {}
    for tag, rel, edit in (
            ("base", ISOBUTANE, None),
            ("eta1", ISOBUTANE, lambda t: re.sub(r"eta\s+0\.75;", "eta 1;", t)),
            ("eta97", ISOBUTANE, lambda t: re.sub(r"eta\s+0\.75;", "eta 0.97;", t)),
            ("ammonia", AMMONIA, None)):
        code, txt, res = ask(rel, edit)
        if code != 0 or "compressor" not in (res.get("kpis") or {}):
            fails.append(f"({tag}) exit {code}: {txt[-300:]}")
            return
        ok[tag] = (res["kpis"]["compressor"], res, txt)

    k, res, txt = ok["base"]
    Tsat = res["streams"]["liquidHP"]["T"]            # the condenser's saturated liquid
    close(fails, "d", "isobutane T_out_isen (the condenser's saturation temperature)", k["T_out_isen"], Tsat, 1e-6)
    if not 0.0 < k.get("vf_out_isen", -1.0) < 1.0:
        fails.append(f"(d) isobutane vf_out_isen = {k.get('vf_out_isen')}, want a two-phase state")
    if "WET ISENTROPIC COMPRESSION" not in txt:
        fails.append("(d) the wet isentropic outlet is not announced")

    for tag in ("eta1", "eta97"):
        k, res, _ = ok[tag]
        n = 1000.0 * k["F"]                           # mol/s
        a, b = res["streams"]["vapourLP"], res["streams"]["vapourHP"]
        dH = b["H"] - a["H"]
        close(fails, "e", f"{tag} outlet stream T", b["T"], Tsat, 1e-6)
        if not 0.0 < b["vf"] < 1.0:
            fails.append(f"(e) {tag}: the outlet stream has vf = {b['vf']}, want a two-phase stream")
        close(fails, "e", f"{tag} n dH of the streams (the shaft work)", n * dH, k["W_shaft"], 1e-6)
        led = res["ledger"].get("compressor")
        if led is None:
            fails.append(f"(e) {tag}: the run left no entropy ledger row of the compressor")
        elif abs(led / n - k["dS_gen"]) > 1.0e-4:     # J/(mol K); the ledger prints seven digits
            fails.append(f"(e) {tag}: the ledger makes {led / n:.6g} J/(mol K), the unit says {k['dS_gen']:.6g}")
        if tag == "eta1" and abs(k["dS_gen"]) > 1.0e-4:
            fails.append(f"(e) eta 1 generates {k['dS_gen']:.6g} J/(mol K)")
        if tag == "eta97":
            close(fails, "f", "eta of the plateau identity", (dH - b["T"] * k["dS_gen"]) / dH, 0.97, 1e-5)

    k = ok["base"][0]
    code, txt, res = ask(ISOBUTANE, lambda t: re.sub(r"P_out\s+4\.62938531 bar;", f"W_shaft {k['W_shaft']!r} W;", t))
    g = (res.get("kpis") or {}).get("compressor") or {}
    if code != 0 or not g:
        fails.append(f"(g) W_shaft form: exit {code}: {txt[-300:]}")
    else:
        close(fails, "g", "P_out from W_shaft", g["P_out"], k["P_out"], 1e-3)
        close(fails, "g", "vf_out_isen from W_shaft", g["vf_out_isen"], k["vf_out_isen"], 1e-3)

    code, txt, res = ask(AIR, lambda t: re.sub(r"W_shaft\s+10\.0\s+kW;", "P_out 4 bar;",
                                               re.sub(r"eta\s+0\.75;", "eta 1;", t)), mixture)
    k = (res.get("kpis") or {}).get("compressor01") or {}
    if code != 0 or not k:
        fails.append(f"(i) the mixture: exit {code}: {txt[-300:]}")
    else:
        a, b = res["streams"]["feed"], res["streams"]["out"]
        if not (0.0 < b["vf"] < 1.0 and b["vf"] == k["vf_out_isen"]):
            fails.append(f"(i) the mixture's outlet has vf = {b['vf']}, vf_out_isen = {k['vf_out_isen']}:"
                         " want one two-phase state")
        close(fails, "i", "the mixture's n dH (the shaft work)", 1000 * k["F"] * (b["H"] - a["H"]), k["W_shaft"], 1e-6)
        if abs(res["ledger"].get("compressor01", 1.0)) / (1000 * k["F"]) > 1.0e-4:
            fails.append(f"(i) the ledger makes {res['ledger'].get('compressor01')} W/K in an isentropic machine")

    k = ok["ammonia"][0]
    if k.get("vf_out_isen") != 1:
        fails.append(f"(h) ammonia vf_out_isen = {k.get('vf_out_isen')}, want 1")
    close(fails, "h", "ammonia T_out_isen", k["T_out_isen"], 373.507250339, 1e-9)
    close(fails, "h", "ammonia T_out", k["T_out"], 402.87992242, 1e-9)


def main():
    fails = []
    volume_arms(fails)
    outlet_arms(fails)
    if fails:
        print(f"{LABEL}: FAILED")
        for f in fails:
            print("  - " + f)
        return 1
    print(f"{LABEL}: OK -- on five shipped cases a compressor's rho and Q make its mass flow at both ends,"
          " air's densities are P M / (R T), and a cycle's suction density is the valve's saturated vapor's;"
          " isobutane's isentropic outlet is two-phase at the saturation temperature, a wet real outlet"
          " closes the first law, the entropy ledger and the plateau identity, a mixture's too, and ammonia's rows stand")
    return 0


if __name__ == "__main__":
    sys.exit(main())
