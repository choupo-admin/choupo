#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the steam-jet ejector's numbers, recomputed outside the unit (BACKLOG C777).

    bin/curate/check_ejector.py           judge every shipped ejector case
    bin/curate/check_ejector.py --typed   print the lines of flashSpec05_ejector01_chain
                                          as the run of ejector01 now gives them

THE REAL DEFECTS IT IS FOR.  An ejector's discharge enthalpy is the mean of its feeds'
whatever the unit does in between, so MASS AND ENERGY CLOSE EXACTLY while the discharge
pressure is wrong.  Each of these was compiled into the engine and seen (2026-12-26):
  * the entrainment ratio taken on moles instead of mass: P_out + 31 % on ejector01;
  * the kinetic energy of the mixture converted with the molar mass of the steam instead
    of the mixture's: P_out - 11 %;
  * the mixed stream priced as dry vapor (the turbine had this defect, C493): + 10 %.
And one that no other gate sees by its size: a first-law error of 0.5 % in the discharge
is 0.8 kW on ejector01, under the 1 kW that check_energy_closure allows a plant that
declares no duty, and the per-unit verdict is NOT_JUDGED for such a unit.

WHAT IS CHECKED.  From the stream table and the two ledgers:
  (a) `omega` is the mass flow of the suction stream over that of the motive stream, and
      V_mixed (1 + omega) = sqrt(eta_mixing) V_jet;
  (b) `Sgen_total` is the unit's row of the entropy ledger within the ledger's OWN
      `tolerance_W_per_K`; no part of it is negative beyond that; the exergy destroyed is
      298.15 K times it;
  (c) with the three efficiencies at 1, `P_out_zeroLoad` is the motive pressure and the
      nozzle and the diffuser produce no entropy (ejector04);
  (d) on a gas of constant heat capacity, jet velocity, compression ratio and discharge
      temperature are those of the closed perfect-gas formula, with the heat capacity of
      the record and the flows, T and P of the stream table (ejector06);
  (j) THE FIRST LAW: the enthalpy of the discharge stream is that of the two inlets, on
      the stream table's own prices.
Against flashSpec05_ejector01_chain, where the general flash specification finds the five
states of ejector01 with no ejector in the run:
  (e) the numbers typed there are the unit's, converted with the stream table's molar
      masses: a unit that moved fails here until the file is retyped on purpose;
  (f) T and vapor fraction at the nozzle's exit and in the mixed stream are the unit's;
  (g) H(P_out, s_mixed) - H_mixed = eta_diffuser V_mixed^2 / 2 M: the balance that FIXES
      the discharge pressure, closed on states the unit did not supply;
  (h) its discharge T and vapor fraction are the stream table's.
On the unit's own numbers, cheap, and said to be only that:
  (i) Eq. 2, 4 and 5 of the unit re-added from its state table; mass flux times area is
      the motive flow; P_out_zeroLoad >= P_out; no KPI has the name of an energy item
      (an ejector has no duty and no shaft).

WHAT IS NOT CHECKED: an ejector that was measured (none is in the library; the three
efficiencies are declared); the state door itself, shared by both routes of (e) to (h)
(it has its own gates); a case of another author with an ejector gets (a), (b), (i), (j).

WHERE THE NUMBERS COME FROM.  In a run of bin/runTests: the walk's cached output, and the
ledgers the same run wrote beside the case.  A case the cache does not hold was not run by
this pass: its reports/ may be of another day, so it is NOT JUDGED, and named.  Alone: each
case is run in a temporary copy.
"""
import csv
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "bin" / "curate"))
import case_records       # noqa: E402
import suite_cache        # noqa: E402
import tracked_tree       # noqa: E402

GATE = "check_ejector"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
HYD = "tutorials/steady/hydraulics/"
WITNESS = HYD + "ejector01_steam_jet_air_load"
LIMIT = HYD + "ejector04_reversible_limit"
PERFECT = HYD + "ejector06_argon_perfect_gas"
CHAIN = "tutorials/props/thermo/flashSpec05_ejector01_chain"
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
R = 8.314462618
T0 = 298.15

DIGITS = 1e-9        # numbers printed with twelve digits, combined
DOOR = 1e-7          # a state found twice: the door closes H to 1e-6 J/mol of about 1e4
LEDGER = 2e-6        # the ledgers print seven digits
FIRST_LAW = 1e-7     # of the enthalpy that enters


class Judge:
    def __init__(self):
        self.fails, self.rows = [], {}

    def near(self, row, where, what, got, want, tol, floor=0.0):
        """|got - want| <= tol * |want| + floor, or a failure under `row`."""
        self.rows[row] = self.rows.get(row, 0) + 1
        if not abs(got - want) <= tol * abs(want) + floor:
            self.fails.append("(%s) %s: %s is %.10g, recomputed %.10g (off by %.3g %%)"
                              % (row, where, what, got, want, 100 * (got - want) / want if want else math.inf))

    def true(self, row, where, ok, words):
        self.rows[row] = self.rows.get(row, 0) + 1
        if not ok:
            self.fails.append("(%s) %s: %s" % (row, where, words))


def plain(path):
    t = re.sub(r"/\*.*?\*/", " ", path.read_text(), flags=re.S)
    return re.sub(r"//[^\n]*", " ", t)


def ejectors(case):
    """[(name, motive, suction, discharge)] of the case's flowsheetDict."""
    out = []
    for m in re.finditer(r"\{[^{}]*\btype\s+ejector\s*;[^{}]*", plain(ROOT / case / "system/flowsheetDict")):
        b = m.group(0)
        name = re.search(r"\bname\s+([\w.]+)\s*;", b)
        ins = re.search(r"\binputs\s*\(\s*([\w.]+)\s+([\w.]+)\s*\)", b)
        outs = re.search(r"\boutputs\s*\(\s*([\w.]+)\s*\)", b)
        if not (name and ins and outs):
            sys.exit("%s: FAILED\n  %s: an ejector block was not read: %s" % (GATE, case, b[:120]))
        out.append((name.group(1), ins.group(1), ins.group(2), outs.group(1)))
    return out


def result_of(text):
    a, b = text.find(BEGIN), text.find(END)
    return json.loads(text[a + len(BEGIN):b], strict=False) if 0 <= a < b else None


def table(folder, name):
    f = folder / "reports/balances" / name
    if not f.exists():
        return {}
    return {r["unit"]: r for r in csv.DictReader(f.read_text().splitlines())}


def obtain(case, program):
    """(result block, entropy ledger, exergy ledger) of the case; None: this pass did not run it;
    a sentence: it ran and gave no answer."""
    if suite_cache.DIR is not None:
        text, folder, tmp = suite_cache.stdout_of(ROOT / case), ROOT / case, None
        if text is None:
            return None
    else:
        tmp = Path(tempfile.mkdtemp(prefix=GATE + "_"))
        folder = tmp / Path(case).name
        case_records.copytree(ROOT / case, folder, ignore=shutil.ignore_patterns(
            "converged", "reports", "postProcessing", "iterations", "log.*", "*.csv"))
        p = subprocess.run([str(ROOT / program), str(folder)], env=ENV, capture_output=True, text=True)
        text = p.stdout + p.stderr
        if p.returncode != 0:
            shutil.rmtree(tmp, ignore_errors=True)
            return "exit %d: %s" % (p.returncode, text.strip().splitlines()[-1][:160] if text.strip() else "no output")
    try:
        res = result_of(text)
        if res is None:
            return "no result block in its output"
        return res, table(folder, "entropyBalance_byUnit.csv"), table(folder, "exergyBalance_byUnit.csv")
    finally:
        if tmp is not None:
            shutil.rmtree(tmp, ignore_errors=True)


def molar_mass(s):
    return s["F_mass"] / s["F"] / 1000.0        # kg/s over kmol/s, in kg/mol


def energy_items():
    names = re.findall(r'\{\s*"(\w+)"\s*,\s*EnergyItemKind::', (ROOT / "src/result/EnergyItems.H").read_text())
    if len(names) < 5:
        sys.exit("%s: FAILED\n  the energy items of src/result/EnergyItems.H were not read" % GATE)
    return set(names)


# ---- one ejector of one run ------------------------------------------------------------------------------------

def judge_unit(J, case, unit, res, entropy, exergy, items):
    name, motive, suction, discharge = unit
    k, S = res["kpis"][name], res["streams"]
    m, s, d = S[motive], S[suction], S[discharge]
    w = "%s, %s" % (Path(case).name, name)

    omega = s["F_mass"] / m["F_mass"]
    J.near("a", w, "omega", k["omega"], omega, DIGITS)
    J.near("a", w, "V_mixed (1 + omega)", k["V_mixed"] * (1 + omega), math.sqrt(k["eta_mixing"]) * k["V_jet"], DIGITS)

    if name not in entropy or name not in exergy:
        J.true("b", w, False, "no row in the entropy or in the exergy ledger")
    else:
        led, tol = float(entropy[name]["S_gen_W_per_K"]), float(entropy[name]["tolerance_W_per_K"])
        J.near("b", w, "Sgen_total", k["Sgen_total"], led, 0.0, tol)
        for part in ("Sgen_nozzle", "Sgen_mixing", "Sgen_diffuser"):
            J.true("b", w, k[part] >= -tol, "%s = %.4g W/K is negative" % (part, k[part]))
        J.near("b", w, "exergy destroyed", float(exergy[name]["Ex_destroyed_kW"]), T0 * led / 1000, LEDGER)

    into = m["H_kW"] + s["H_kW"]
    J.near("j", w, "enthalpy of the discharge / kW", d["H_kW"], into, 0.0, FIRST_LAW * (abs(m["H_kW"]) + abs(s["H_kW"])))

    jet, mix = k["V_jet"] ** 2 / 2, k["V_mixed"] ** 2 / 2
    scale = 1e-10 * abs(k["h_motive"])          # differences of enthalpies printed with twelve digits
    J.near("i", w, "V_jet^2 / 2 (Eq. 2)", jet, k["eta_nozzle"] * (k["h_motive"] - k["h_nozzleIsentropic"]), DIGITS, scale)
    J.near("i", w, "h_nozzleExit (Eq. 2)", k["h_nozzleExit"], k["h_motive"] - jet, DIGITS, scale)
    J.near("i", w, "h_mixedStagnation (Eq. 4)", k["h_mixedStagnation"], (k["h_motive"] + omega * k["h_suction"]) / (1 + omega), DIGITS, scale)
    J.near("i", w, "h_mixed (Eq. 4)", k["h_mixed"], k["h_mixedStagnation"] - mix, DIGITS, scale)
    J.near("i", w, "rise in the diffuser (Eq. 5)", k["h_diffuserIsentropic"] - k["h_mixed"], k["eta_diffuser"] * mix, DIGITS, scale)
    J.near("i", w, "Sgen_nozzle + mixing + diffuser", k["Sgen_nozzle"] + k["Sgen_mixing"] + k["Sgen_diffuser"], k["Sgen_total"], DIGITS, 1e-9)
    for model in ("equilibrium", "dryVapour"):
        if "G_throat_" + model in k:
            J.near("i", w, "G A at the throat, " + model, k["G_throat_" + model] * k["A_throat_" + model], k["m_motive"], DIGITS)
    J.true("i", w, k["P_out_zeroLoad"] >= k["P_out"], "P_out_zeroLoad is below P_out")
    J.true("i", w, not items & set(k), "publishes the energy item(s) %s" % ", ".join(sorted(items & set(k))))

    if k["eta_nozzle"] == k["eta_mixing"] == k["eta_diffuser"] == 1:
        J.near("c", w, "P_out_zeroLoad", k["P_out_zeroLoad"], m["P"], 1e-6)
        J.near("c", w, "Sgen_nozzle", k["Sgen_nozzle"], 0.0, 0.0, 1e-6)
        J.near("c", w, "Sgen_diffuser", k["Sgen_diffuser"], 0.0, 0.0, 1e-6)


def judge_perfect_gas(J, case, unit, res):
    """The closed formula: one gas of constant heat capacity on both sides."""
    name, motive, suction, discharge = unit
    k, m, s, d = res["kpis"][name], res["streams"][motive], res["streams"][suction], res["streams"][discharge]
    w = "%s, %s" % (Path(case).name, name)
    gas = [c for c, x in m["composition"].items() if x > 0]
    rec = plain(case_records.record_path(ROOT / case, "components/%s.dat" % gas[0]))
    cp = re.search(r"idealGasHeatCapacity\s*\{[^}]*\bcoefficients\s*\(([^)]*)\)", rec)
    a = [float(v) for v in cp.group(1).split()] if cp else []
    if len(gas) != 1 or not a or any(a[1:]):
        J.true("d", w, False, "the case is not one gas of constant heat capacity (%s, %s)" % (gas, a))
        return
    c, e = a[0] / molar_mass(m), R / a[0]       # J/(kg K); (k - 1)/k
    omega = s["F_mass"] / m["F_mass"]
    ke = k["eta_nozzle"] * c * m["T"] * (1 - (s["P"] / m["P"]) ** e)
    vx2 = k["eta_mixing"] * 2 * ke / (1 + omega) ** 2
    rest = (m["T"] + omega * s["T"]) / (1 + omega)
    ratio = (1 + k["eta_diffuser"] * vx2 / 2 / (c * (rest - vx2 / 2 / c))) ** (1 / e)
    J.near("d", w, "V_jet", k["V_jet"], math.sqrt(2 * ke), DIGITS)
    J.near("d", w, "compression ratio", d["P"] / s["P"], ratio, DIGITS)
    J.near("d", w, "discharge T", d["T"], rest, DIGITS)


# ---- the second route to the witness ---------------------------------------------------------------------------

def typed(folder):
    """{operation: {P, H, S}} as propsDict types them, in Pa, J/mol, J/(mol K)."""
    t, out, scale = plain(folder / "system/propsDict"), {}, {"Pa": 1.0, "bar": 1e5}
    for b in re.split(r"\bname\s+", t)[1:]:
        v = {"P": float(re.search(r"\bpair\s+\w+\s*;\s*P\s+([-\d.eE+]+)\s*(Pa|bar)\s*;", b).group(1))
             * scale[re.search(r"\bpair\s+\w+\s*;\s*P\s+[-\d.eE+]+\s*(Pa|bar)\s*;", b).group(1)]}
        for q in ("H", "S"):
            m = re.search(r"\b%s\s+([-\d.eE+]+)\s*J/mol" % q, b)
            if m:
                v[q] = float(m.group(1))
        out[b.split(";")[0].strip()] = v
    return out


def wanted(k, S, unit):
    """What propsDict must hold: the unit's numbers per mole, on the stream table's molar masses."""
    _, motive, _, discharge = unit
    Mm, Mx = molar_mass(S[motive]), molar_mass(S[discharge])
    return {"nozzleIsentropic": {"P": k["P_suction"]},
            "nozzleExit": {"P": k["P_suction"], "H": k["h_nozzleExit"] * Mm},
            "mixed": {"P": k["P_suction"], "H": k["h_mixed"] * Mx},
            "diffuserIsentropic": {"P": k["P_out"], "S": k["s_mixed"] * Mx},
            "discharge": {"P": k["P_out"], "H": k["h_mixedStagnation"] * Mx}}


def judge_chain(J, unit, res, chain):
    name, motive, _, discharge = unit
    k, S = res["kpis"][name], res["streams"]
    ops = {o["name"]: o["diagnostics"] for o in chain["operationResults"]}
    have, want, w = typed(ROOT / CHAIN), wanted(k, S, unit), Path(CHAIN).name
    for op, v in want.items():
        for q, x in v.items():
            if q not in have.get(op, {}):
                J.true("e", w, False, "%s types no %s" % (op, q))
            else:
                J.near("e", w, "typed %s of %s" % (q, op), have[op][q], x, DOOR)
    for op, T, vf in (("nozzleExit", "T_nozzleExit", "vf_nozzleExit"), ("mixed", "T_mixed", "vf_mixed")):
        J.near("f", w, "the unit's " + T, k[T], ops[op]["T"], DOOR)
        J.near("f", w, "the unit's " + vf, k[vf], ops[op]["vaporFraction"], DOOR)
    rise = ops["diffuserIsentropic"]["H"] - ops["mixed"]["H"]
    J.near("g", w, "the unit's eta_diffuser V_mixed^2/2 M against H(P_out, s_mixed) - H_mixed",
           k["eta_diffuser"] * k["V_mixed"] ** 2 / 2 * molar_mass(S[discharge]), rise, 1e-6)
    J.near("h", w, "the stream table's discharge T", S[discharge]["T"], ops["discharge"]["T"], DOOR)
    J.near("h", w, "the stream table's discharge vapor fraction", S[discharge]["vf"], ops["discharge"]["vaporFraction"], DOOR)


# ----------------------------------------------------------------------------------------------------------------

def cases():
    out = []
    for f in tracked_tree.tracked_files(ROOT, "tutorials", gate=GATE):
        p = Path(f)
        if p.name == "flowsheetDict" and p.parent.name == "system" and (ROOT / p).exists():
            c = p.parent.parent.as_posix()
            if re.search(r"\btype\s+ejector\s*;", plain(ROOT / p)) and not (ROOT / c / ".expect-refusal").exists():
                out.append(c)
    return sorted(out)


def main(argv):
    for program in ("choupoSolve", "choupoProps"):
        if not (ROOT / program).exists():
            print("%s: FAILED -- no %s build" % (GATE, program))
            return 1
    if "--typed" in argv:
        res = obtain(WITNESS, "choupoSolve")[0]
        u = ejectors(WITNESS)[0]
        for op, v in wanted(res["kpis"][u[0]], res["streams"], u).items():
            print("%-20s" % op, "  ".join("%s %.12g" % kv for kv in v.items()))
        return 0
    found = cases()
    missing = [c for c in (WITNESS, LIMIT, PERFECT) if c not in found]
    if missing or not (ROOT / CHAIN / "system/propsDict").exists():
        print("%s: FAILED\n  the case(s) this gate is built on are gone: %s" % (GATE, ", ".join(missing) or CHAIN))
        return 1
    J, items, judged, absent = Judge(), energy_items(), [], []
    witness = None
    for case in found:
        got = obtain(case, "choupoSolve")
        if got is None:
            absent.append(Path(case).name)
            continue
        if isinstance(got, str):
            J.true("run", Path(case).name, False, got)
            continue
        judged.append(Path(case).name)
        units = ejectors(case)
        for unit in units:
            judge_unit(J, case, unit, *got, items)
        if case == PERFECT:
            judge_perfect_gas(J, case, units[0], got[0])
        if case == WITNESS:
            witness = (units[0], got[0])
    chain = obtain(CHAIN, "choupoProps")
    if isinstance(chain, str):
        J.true("run", Path(CHAIN).name, False, chain)
    elif witness is None or chain is None:
        absent.append(Path(CHAIN).name + " against " + Path(WITNESS).name)
    else:
        judge_chain(J, *witness, chain[0])
    if J.fails:
        print("%s: FAILED" % GATE)
        for f in J.fails:
            print("  " + f)
        return 1
    if not judged:
        ns = suite_cache.no_subject(GATE, "no case in scope holds an ejector")
        if ns is not None:
            return ns
        print("%s: FAILED\n  NOT JUDGED in this scope: %s.  This pass ran no ejector case, so nothing was checked."
              % (GATE, ", ".join(absent)))
        return 1
    if J.rows.get("c", 0) == 0 and Path(LIMIT).name in judged:
        print("%s: FAILED\n  %s no longer declares three efficiencies of 1: the reversible limit was not judged" % (GATE, LIMIT))
        return 1
    print("%s: OK -- %d ejector case(s): omega and momentum on the stream table's masses, the discharge's enthalpy that of the inlets to %g "
          "of it, entropy production the ledger's within its own tolerance and its exergy%s%s%s; %d comparisons.%s  NOT CHECKED: a measured "
          "ejector (the efficiencies are declared), the state door both routes share"
          % (GATE, len(judged), FIRST_LAW,
             ", the reversible limit returns the motive pressure" if J.rows.get("c") else "",
             ", argon on the closed perfect-gas formula" if J.rows.get("d") else "",
             ", P_out of the witness closed again on five states of flashSpec" if J.rows.get("g") else "",
             sum(J.rows.values()),
             "  NOT JUDGED in this scope (not run by this pass): %s." % ", ".join(absent) if absent else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
