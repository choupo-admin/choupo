#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the pressure-relief valve the sizing pass sizes (DEV.md 4c C62) is
the arithmetic the EduTool teaches, on numbers the case's own items supply.

    bin/curate/check_relief_valve.py

WHY THIS EXISTS.  The relief-sizing equations live in TWO implementations:
the C++ the `reliefValve` sizer calls (`src/postProcessing/sizing/
ReliefArithmetic.H`) and the TypeScript the "Designing for overpressure"
EduTool computes (`gui/src/ui/methods/overpressure.ts`, DEV.md 4c C61), whose
test holds them to API 520 Part I's own worked Examples 1, 2 and 5 as the open
`fluids` library reproduces them.  Two homes for one procedure drift the day
one is edited, unless something compares them -- so this gate does.

WHAT THIS CHECKS:

  (a) THE TWO IMPLEMENTATIONS AGREE, ON THE PUBLISHED EXAMPLES.  A probe is
      compiled against `ReliefArithmetic.H` alone (g++ -std=c++17
      -- no engine build touched) and must reproduce the NUMBERS
      `gui/tests/overpressure.test.ts` pins -- read from that file, never
      typed here -- for Example 1 (critical gas), Example 2 (subcritical) and
      Example 5 (liquid) to 1e-9, C(1.35) and F2(1.8, 0.7) to 1e-12, and
      1 psi to 1e-12.  Every constant the two share (0.03948, 17.9, 11.78, the
      water reference density, 21 000, 34 500, 0.82, 10 %, 3 psi, 21 %,
      101 325 Pa) is read from BOTH sources and must be equal.

  (b) THE CASE'S VALVES RECOMPUTE.  On `ammoniaPEQ03_basicDesign`, every
      `reliefValve` entry of its postDict publishes a `<unit>/psv` item, and
      for each: the set pressure is the protected item's own published
      `pressureDesign` (the item the basis names); every scenario's P1 is
      the set pressure plus 10 % or 3 psi (21 % for fire) plus 1 atm; every
      area is recomputed HERE from the scenario's published W, T1, Z, k, M
      (or rho) by the API 520 equations written a THIRD time in Python; the
      fire load is recomputed from the protected item's own D and H and the
      published level, Q = C F A^0.82, and W = Q / lambda x M; the governing
      area is the largest; NO API 526 letter or orifice area is published
      (the letter table is a no-grant standard's, not reproduced -- the
      commander's ruling; `check_source_licence` refuses the table itself),
      and the basis says the lettered orifice is not selected and why.
      No psv item carries a cost, and the run's TOTALS line neither moved to
      INCOMPLETE nor omits a priced item: it equals the sum of the priced
      items' totals.

  (c) THE REFUSALS AND THE SHEET, on a small fixture built here (the flash01
      drum with a sized vessel): the good fixture writes `design/flash01/psv`
      with a `relief {}` block and a `sizing {}` block every line of which is
      two tokens (the long-key fix), lists the valve under NOT COSTED and
      leaves the total complete; a declared coefficient announces nothing and
      an undeclared one is announced; and each of these refuses BY NAME: the
      relief entry declared BEFORE the item it protects, a scenario word that
      is named-but-not-built (`tubeRupture`, with its reason), a blocked
      outlet left unnamed on a two-outlet unit, a fire case whose relieving
      pressure is above the liquid's critical pressure, and a fire case on an
      item that declares no inventory.

  (d) THE ITEM'S OWN GEOMETRY AND PRESSURE (C645), on two fixtures built from
      shipped cases.  The drum of `flash22` declared lying and then standing
      publishes `horizontal` 1 and 0, and the fire area is the wetted surface
      of the cylinder AS IT LIES (the arc of the liquid's segment and that
      fraction of the two flat heads), recomputed here; and an exchanger
      whose design pressure is below the pressure of one of its OUTLETS is
      refused by name, because its valve would be open in normal operation.
      On the drum, whose package is ideal, the relieving states are computed
      here from the records' own Antoine, Watson and heat-capacity constants:
      a blocked vapour's T1 is the larger of 370 K and its DEW POINT at P1
      (428.11 K; the sizer used 370 K until 2026-12-26 and gave 7.9 % less
      area), and a blocked liquid whose bubble pressure is above the back
      pressure FLASHES in the valve, so its row, the caveat and the basis say
      that its area is a lower bound.
      The defects it catches are the two found on 2026-12-26: a lying drum
      whose fire area was computed standing (3 % too small at 45 % full; at
      20 % full a lying shell is wetted over 34 % of its arc, a standing one
      over 20 %), and a valve set at 1 bar g on a side running at 2.

SABOTAGES, by hand, 2026-10-11 (each restored, the gate re-run to exit 0):
  S1  api520Subcritical 17.9 -> 17.8 in the header: (a), Example 2 and the
      shared constant.
  S2  the TypeScript fire accumulation 0.21 -> 0.20: (a).
  S3  the TypeScript test's Example 1 pin moved in its 9th digit: (a).
  S4  the case declares a fire case on the Separator: (b) -- the valve is
      refused (supercritical) and the case publishes no Separator/psv.
  S5  the sizer gives the fire case the NON-fire accumulation (rebuilt): (b)
      on two valves and (c), P1 and A.
  S6  the costing pass prices the out-of-scope item (rebuilt): (b) and (c),
      INCOMPLETE and no NOT COSTED list.
  S7  the order refusal's first words changed (rebuilt): SURVIVED -- the arm
      reads the REMEDY ("AFTER the unit's own sizing entry"), which that
      sabotage left in place; S7b removed the remedy and (c) fired.  The arm
      is about the remedy on purpose: a refusal that names no remedy is the
      defect.

WHAT THIS DOES NOT CHECK, said plainly:
  * WHETHER API 520 IS RIGHT.  Neither the standard nor API 521 nor ASME VIII
    was read: every equation and constant reached the tree through the open
    `fluids` implementation and the DIERS fire document (the EduTool's
    record).  Agreement between three transcriptions of one secondary source
    is not a check of the primary.
  * WHETHER A SCENARIO IS CREDIBLE, or the governing one the right one.  The
    scenarios are the case's declaration.
  * THE FLUID PROPERTIES.  Z, k and the bubble point are the package's; this
    gate recomputes the ARITHMETIC on them, not them.
"""
import csv
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
import case_records  # noqa: E402  (the probe copy has one home)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import suite_cache  # noqa: E402  (the ONE home of the cache lookup and its STAMP)
#  The engine finds its catalogue (the construction materials included)
#  through CHOUPO_HOME; a fixture copied to a temporary directory is not
#  under the tree, so the variable is set rather than inherited by luck.
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
CASE = ROOT / "tutorials" / "plant" / "ammoniaPEQ03_basicDesign"
FIXTURE_SRC = ROOT / "tutorials" / "steady" / "flash" / "flash01_benzene_toluene"
#  A drum that publishes its orientation, and an exchanger whose two sides run
#  at two pressures: the bases of arm (d).  Each is copied, its postDict
#  replaced, and nothing of it is edited in place.
COL = ROOT / "tutorials/steady/distillation/column17b_relief_scenarios"
DRUM_SRC = ROOT / "tutorials" / "steady" / "flash" / "flash22_drum_sizing_benzene_toluene"
HX_SRC = ROOT / "tutorials" / "steady" / "heat" / "heatExchanger06_gas_cooler_in_tubes"
HEADER = ROOT / "src" / "postProcessing" / "sizing" / "ReliefArithmetic.H"
TS = ROOT / "gui" / "src" / "ui" / "methods" / "overpressure.ts"
TS_TEST = ROOT / "gui" / "tests" / "overpressure.test.ts"

fails = []


def rel(a, b):
    return abs(a - b) / abs(b) if b != 0 else abs(a)


# ---------------------------------------------------------------------------
#  The API 520 / 521 arithmetic, a THIRD time, for arm (b).  Same equations;
#  the point is that the published numbers recompute from the published
#  inputs, not that this copy is independent of the source.
# ---------------------------------------------------------------------------
PATM = 101325.0
PSI = 0.45359237 * 9.80665 / (0.0254 * 0.0254)
RHO_W = 999.0107539518483

def p1_abs(set_g_pa, fire):
    if fire:
        return set_g_pa * 1.21 + PATM
    return max(set_g_pa * 1.10, set_g_pa + 3 * PSI) + PATM


def gas_area(W, T, Z, M, k, P1_kpa, P2_kpa, Kd=0.975, Kb=1.0, Kc=1.0):
    rc = (2 / (k + 1)) ** (k / (k - 1))
    r = P2_kpa / P1_kpa
    if r <= rc:
        C = 0.03948 * math.sqrt(k * (2 / (k + 1)) ** ((k + 1) / (k - 1)))
        return W / (C * Kd * P1_kpa * Kb * Kc) * math.sqrt(T * Z / M)
    F2 = math.sqrt(k / (k - 1) * r ** (2 / k) * (1 - r ** ((k - 1) / k)) / (1 - r))
    return 17.9 * W / (F2 * Kd * Kc) * math.sqrt(T * Z / (M * P1_kpa * (P1_kpa - P2_kpa)))


def liquid_area(Q_lmin, G, dP_kpa, Kd=0.65, Kw=1.0, Kc=1.0, Kv=1.0):
    return 11.78 * Q_lmin / (Kd * Kw * Kc * Kv) * math.sqrt(G / dP_kpa)


def wetted_area(D, H, f, lying):
    """A cylinder with flat heads filled to the fraction f of its volume."""
    if not lying:
        return math.pi * D * f * H + math.pi * D * D / 4
    lo, hi = 0.0, 2 * math.pi
    for _ in range(100):
        th = (lo + hi) / 2
        if (th - math.sin(th)) / (2 * math.pi) < f:
            lo = th
        else:
            hi = th
    return H * D * th / 2 + 2 * f * math.pi * D * D / 4


def fire_c_si(adequate):
    c = 21000.0 if adequate else 34500.0
    return c * (1055.05585262 / 3600) * (1 / 0.3048 ** 2) ** 0.82


# ---------------------------------------------------------------------------
#  An ideal mixture (Raoult, ideal gas) from the shipped records, for the
#  witnesses whose package is ideal: the relieving states the engine publishes
#  are recomputed HERE from the records' own constants, never from its output.
# ---------------------------------------------------------------------------
R_GAS = 8.314462618
WORDS = "liquid equation on a flashing liquid: a lower bound"


class Ideal:
    def __init__(self, *names):
        self.c = {}
        for n in names:
            t = re.sub(r"//[^\n]*", "", (ROOT / "data/standards/components" / (n + ".dat")).read_text())

            def one(pat):
                return re.search(pat, t, re.S).group(1)
            num = {k: float(one(r"(?m:^)" + k + r"\s+([0-9.eE+-]+);"))
                   for k in ("MW", "Tc", "Tb", "HvapTb")}
            num["A"] = [float(x) for x in one(r"vaporPressure\s*\{.*?model\s+Antoine;\s*coefficients\s*\(([^)]*)\)").split()]
            num["cp"] = [float(x) for x in one(r"idealGasHeatCapacity\s*\{.*?coefficients\s*\(([^)]*)\)").split()]
            self.c[n] = num

    def psat(self, n, T):
        A, B, C = self.c[n]["A"]
        return 1e5 * 10 ** (A - B / (T + C))

    def _root(self, f, lo=250.0, hi=560.0):
        for _ in range(100):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if f(m) < 0 else (lo, m)
        return (lo + hi) / 2

    def bubble(self, x, P):
        return self._root(lambda T: sum(x[n] * self.psat(n, T) for n in x) - P)

    def dew(self, y, P):
        return self._root(lambda T: 1 / sum(y[n] / self.psat(n, T) for n in y) - P)

    def p_bubble(self, x, T):
        return sum(x[n] * self.psat(n, T) for n in x)

    def latent(self, y, T):
        return sum(v * self.c[n]["HvapTb"] * ((self.c[n]["Tc"] - T) / (self.c[n]["Tc"] - self.c[n]["Tb"])) ** 0.38
                   for n, v in y.items())

    def molar_mass(self, y):
        return sum(v * self.c[n]["MW"] for n, v in y.items())


def mole_fractions(case_dir, stream):
    """The converged stream's composition, from the state file the run wrote."""
    t = (Path(case_dir) / "converged" / stream).read_text()
    b = re.search(r"componentMolarFlows\s*\{(.*?)\}", t, re.S).group(1)
    f = {n: float(v) for n, v in re.findall(r"(\S+)\s+([0-9.eE+-]+)\s+kmol/h;", b)}
    tot = sum(f.values())
    return {n: v / tot for n, v in f.items() if v > 0}


def flashing_rows(case_dir, item_id, it, where):
    """Every liquid row whose bubble pressure exceeds the back pressure says
    that its area is a lower bound, on the sheet and in the basis; no other
    row says it.  Returns how many rows flash."""
    v = it["values"]
    P2 = v["P_back_gauge"] + PATM / 1e5
    sheet = (Path(case_dir) / "design" / item_id).read_text()
    rows = {m.group(1): m.group(0) for m in re.finditer(r"\{\s*prefix\s+(\w+);.*?\}", sheet, re.S)}
    n = 0
    for p in rows:
        if (p + "_rho") not in v:
            continue
        pb = v.get(p + "_P_bubble")
        flashes = pb is not None and pb > P2 * (1 + 1e-6)
        n += flashes
        said = WORDS in rows[p] and p in it["basis"].split("LOWER BOUND", 1)[-1]
        if flashes and not said:
            fails.append("%s %s %s: bubble pressure %.4g bar abs is above the back pressure %.4g and the "
                         "row does not say that its area is a lower bound" % (where, item_id, p, pb, P2))
        if not flashes and WORDS in rows[p]:
            fails.append("%s %s %s: the row says it flashes and its bubble pressure does not" % (where, item_id, p))
        if pb is None and "is not known" not in rows[p]:
            fails.append("%s %s %s: no bubble pressure is published and the row does not say so" % (where, item_id, p))
    if (n > 0) != ("caveat" in sheet):
        fails.append("%s %s: a flashing row and the caveat on the governing claim do not go together" % (where, item_id))
    return n


FAMILY = ("blockedOutlet", "fire", "coolingFailure", "tubeRupture", "thermalExpansion",
          "controlValveFailure", "runawayReaction")
STATUS = ("GOVERNS", "sized", "notCause", "opens", "notSized", "notCredible", "NOT DECLARED", "does not apply")


def table_rows(case_dir, item_id, it, where):
    """reports/equipment/reliefScenarios.csv: every word of the family is on
    paper, each number is the item's, and GOVERNS marks the largest area."""
    f = Path(case_dir) / "reports" / "equipment" / "reliefScenarios.csv"
    if not f.is_file():
        fails.append("%s: no reports/equipment/reliefScenarios.csv" % where)
        return []
    with f.open(newline="") as fh:
        rows = [r for r in csv.DictReader(fh) if r["valve"] == item_id]
    v = it["values"]
    for w in FAMILY:
        if not any(r["scenario"] == w for r in rows):
            fails.append("%s %s: the table has no row for %s -- a cause nobody declared leaves no trace"
                         % (where, item_id, w))
    area = -1.0
    for r in rows:
        if r["status"] not in STATUS:
            fails.append("%s %s: unknown status %r in the table" % (where, item_id, r["status"]))
        if r["status"] in ("GOVERNS", "sized"):
            for col, key in (("W_kg_h", "_W"), ("P1_bar_abs", "_P1_abs"), ("T1_K", "_T1"), ("A_mm2", "_A")):
                if rel(float(r[col] or "nan"), v.get(r["prefix"] + key, float("nan"))) > 1e-7:
                    fails.append("%s %s %s: the table's %s is not the item's" % (where, item_id, r["prefix"], col))
            area = max(area, float(r["A_mm2"]))
        elif r["A_mm2"]:
            fails.append("%s %s: a row that is %r carries an area" % (where, item_id, r["status"]))
        if r["status"] in STATUS[5:] and not r["note"]:
            fails.append("%s %s: %s is %r and no reason is given" % (where, item_id, r["scenario"], r["status"]))
    gov = [r for r in rows if r["status"] == "GOVERNS"]
    if area >= 0 and (len(gov) != 1 or float(gov[0]["A_mm2"]) != area):
        fails.append("%s %s: GOVERNS is not on the one row with the largest area" % (where, item_id))
    return rows


# ---------------------------------------------------------------------------
#  (a) the two implementations
# ---------------------------------------------------------------------------
PROBE = r'''
#include "postProcessing/sizing/ReliefArithmetic.H"
#include <cstdio>
using namespace Choupo::reliefMath;
int main()
{
    auto e1 = gasArea(24270, 348, 0.90, 51, 1.11, 670, 101.325, 0.975, 1, 1);
    auto e2 = gasArea(24270, 348, 0.90, 51, 1.11, 670, 532, 0.975, 1, 1);
    double e5 = liquidArea(6814, 0.9 * 999 / waterRefDensity,
                           1.1 * 1724 - 0.2 * 1724, 0.65, 0.97, 1, 1);
    std::printf("ex1 %d %.17g\n", e1.critical ? 1 : 0, e1.A_mm2);
    std::printf("ex2 %d %.17g\n", e2.critical ? 1 : 0, e2.A_mm2);
    std::printf("ex5 %.17g\n", e5);
    std::printf("C135 %.17g\n", criticalCoefficient(1.35));
    std::printf("F2 %.17g\n", subcriticalCoefficient(1.8, 0.7));
    std::printf("psi %.17g\n", psiPa);
    std::printf("fireSI %.17g %.17g\n", fireCoefficientSI(true), fireCoefficientSI(false));
    std::printf("acc %.17g %.17g\n", maxAccumulatedGauge(10e5, false), maxAccumulatedGauge(1e5, false));
    std::printf("accfire %.17g\n", maxAccumulatedGauge(10e5, true));
    //  The inverses: the flow of an opening, put back into its own area equation.
    double fg = gasFlow(402.12, 313, 0.99, 28.013, 1.4, 431.325, 222.009, 0.61);
    double fs = gasFlow(402.12, 313, 0.99, 28.013, 1.4, 250.0, 222.009, 0.61);
    double fl = liquidFlow(402.12, 0.997, 77.991, 0.61);
    std::printf("invG %.17g\ninvS %.17g\ninvL %.17g\n",
                gasArea(fg, 313, 0.99, 28.013, 1.4, 431.325, 222.009, 0.61, 1, 1).A_mm2,
                gasArea(fs, 313, 0.99, 28.013, 1.4, 250.0, 222.009, 0.61, 1, 1).A_mm2,
                liquidArea(fl, 0.997, 77.991, 0.61, 1, 1, 1));
    //  A control valve wide open: the Handbook's own Cv for its Sample Problem 1.
    auto vg = valveGasFlow(1504, 0.14, 520 / 1.8, 1.0, 17.38, 1.31, 214.7 * psiPa / 1e5, 1.0);
    std::printf("valveG %.17g %.17g %.17g\nN1 %.17g\nFF %.17g\n", vg.W_kg_h, vg.xChoked, vg.Y, valveN1,
                liquidFF(1.0, 4.0));
    std::printf("C0 %.17g\nSUB %.17g\nLIQ %.17g\nRHOW %.17g\n", api520C0, api520Subcritical, api520Liquid, waterRefDensity);
    std::printf("FA %.17g\nFI %.17g\nFX %.17g\n", fireCAdequate, fireCInadequate, fireExponent);
    std::printf("AS %.17g\nASP %.17g\nAF %.17g\nPATM %.17g\n", accumulationSingle, accumulationSingleMinPsi, accumulationFire, pAtmPa);
    return 0;
}
'''


def arm_a():
    ts = TS.read_text()
    tt = TS_TEST.read_text()
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / "probe.cpp"
        exe = Path(td) / "probe"
        src.write_text(PROBE)
        cxx = shutil.which("g++") or shutil.which("clang++")
        if not cxx:
            fails.append("(a) no C++ compiler: the twin check cannot run -- a check that "
                         "cannot run must not pass")
            return {}
        r = subprocess.run([cxx, "-std=c++17", "-O0", "-I", str(ROOT / "src"),
                            str(src), "-o", str(exe)], capture_output=True, text=True)
        if r.returncode != 0:
            fails.append("(a) the probe against ReliefArithmetic.H does not compile:\n"
                         + r.stderr[-2000:])
            return {}
        out = subprocess.run([str(exe)], capture_output=True, text=True).stdout
    v = {}
    for line in out.splitlines():
        parts = line.split()
        v[parts[0]] = parts[1:]

    def ts_pin(pattern, what):
        m = re.search(pattern, tt, re.S)
        if not m:
            fails.append("(a) cannot find %s in gui/tests/overpressure.test.ts" % what)
            return None
        return float(m.group(1))

    pins = {
        "ex1": ts_pin(r'Example 1, critical gas.*?rel\(s\.A_mm2, ([0-9.eE+-]+)\)', "Example 1"),
        "ex2": ts_pin(r'Example 2,.*?rel\(s\.A_mm2, ([0-9.eE+-]+)\)', "Example 2"),
        "ex5": ts_pin(r'Example 5, liquid.*?rel\(A, ([0-9.eE+-]+)\)', "Example 5"),
        "C135": ts_pin(r'rel\(criticalCoefficient\(1\.35\), ([0-9.eE+-]+)\)', "C(1.35)"),
        "F2": ts_pin(r'rel\(subcriticalCoefficient\(1\.8, 0\.7\), ([0-9.eE+-]+)\)', "F2"),
        "psi": ts_pin(r'rel\(PSI_PA, ([0-9.eE+-]+)\)', "PSI_PA"),
    }
    got = {"ex1": float(v["ex1"][1]), "ex2": float(v["ex2"][1]),
           "ex5": float(v["ex5"][0]), "C135": float(v["C135"][0]),
           "F2": float(v["F2"][0]), "psi": float(v["psi"][0])}
    tol = {"ex1": 1e-9, "ex2": 1e-9, "ex5": 1e-9, "C135": 1e-12, "F2": 1e-12, "psi": 1e-12}
    for k, p in pins.items():
        if p is not None and rel(got[k], p) > tol[k]:
            fails.append("(a) %s: the C++ gives %.12g, the EduTool's test pins %.12g "
                         "(rel %.2e > %g)" % (k, got[k], p, rel(got[k], p), tol[k]))
    for k in ("invG", "invS", "invL"):
        if rel(float(v[k][0]), 402.12) > 1e-12:
            fails.append("(a) %s: the flow of an opening of 402.12 mm2, put back into its area equation, "
                         "returns %.12g mm2" % (k, float(v[k][0])))
    #  Control Valve Handbook 6th ed., p. 118: 6.0e6 scfh of natural gas need a Cv
    #  of 1504, x choked 0.131, Y 0.667.  379.49 scf in a pound mole at 60 F, 1 atm.
    want = 6.0e6 / 379.49 * 17.38 * 0.45359237
    for what, got, exp, tol in (("the flow of its valve, kg/h", float(v["valveG"][0]), want, 5e-3),
                                ("x choked", float(v["valveG"][1]), 0.131, 5e-3),
                                ("Y", float(v["valveG"][2]), 0.667, 1e-3),
                                ("F_F at Pv/Pc = 1/4", float(v["FF"][0]), 0.82, 1e-12)):
        if rel(got, exp) > tol:
            fails.append("(a) control valve, %s: %.6g against %.6g (within %g)" % (what, got, exp, tol))
    m = re.search(r"N1_M3H_BAR = ([0-9.]+)", (ROOT / "gui/src/ui/methods/controlValveMath.ts").read_text())
    if not m or float(m.group(1)) != float(v["N1"][0]):
        fails.append("(a) N1 of the control-valve equation is not the EduTool's")
    if v["ex1"][0] != "1" or v["ex2"][0] != "0":
        fails.append("(a) the flow regime of Example 1 / 2 is not critical / subcritical")

    def ts_const(name):
        m = re.search(r'export const %s = ([0-9.eE+-]+);' % name, ts)
        return float(m.group(1)) if m else None

    shared = [("C0", "API520_C0"), ("SUB", "API520_SUBCRITICAL"),
              ("LIQ", "API520_LIQUID"), ("RHOW", "WATER_REF_DENSITY"),
              ("FX", "FIRE_EXPONENT"), ("PATM", "P_ATM_PA")]
    for cpp, tsn in shared:
        t = ts_const(tsn)
        c = float(v[cpp][0])
        if t is None:
            fails.append("(a) %s is not a literal in overpressure.ts any more" % tsn)
        elif c != t:
            fails.append("(a) %s: C++ %.17g, TypeScript %.17g" % (tsn, c, t))
    m = re.search(r'FIRE_C_USC = \{ adequate: ([0-9.]+), inadequate: ([0-9.]+) \}', ts)
    if not m or float(v["FA"][0]) != float(m.group(1)) or float(v["FI"][0]) != float(m.group(2)):
        fails.append("(a) the fire coefficients differ between the C++ and FIRE_C_USC")
    m1 = re.search(r'single: \{ frac: ([0-9.]+), minPsi: ([0-9.]+) \}', ts)
    m2 = re.search(r'fire: \{ frac: ([0-9.]+), minPsi: ([0-9.]+) \}', ts)
    if not (m1 and m2) or float(v["AS"][0]) != float(m1.group(1)) \
            or float(v["ASP"][0]) != float(m1.group(2)) \
            or float(v["AF"][0]) != float(m2.group(1)) or float(m2.group(2)) != 0.0:
        fails.append("(a) the accumulation allowances differ between the C++ and ACCUMULATION")
    if rel(float(v["acc"][0]), 11e5) > 1e-12 or rel(float(v["acc"][1]), 1e5 + 3 * PSI) > 1e-12 \
            or rel(float(v["accfire"][0]), 12.1e5) > 1e-12:
        fails.append("(a) the pressure ladder does not give 11 bar, 1 bar + 3 psi and 12.1 bar")
    if rel(float(v["fireSI"][0]), fire_c_si(True)) > 1e-12 \
            or round(float(v["fireSI"][0]) / 1000, 1) != 43.2:
        fails.append("(a) the fire coefficient in SI is not 21 000 Btu/h/ft2^0.82 converted (43.2)")
    return got


# ---------------------------------------------------------------------------
#  (b) the case
# ---------------------------------------------------------------------------
def stdout_of(case: Path):
    rel_ = case.relative_to(ROOT).as_posix()
    t = suite_cache.cached_text(rel_)
    if t is not None:
        return t
    proc = subprocess.run([str(ROOT / "choupoSolve"), str(case)],
                          capture_output=True, text=True, env=ENV)
    return proc.stdout if proc.returncode == 0 else None


def equipment(out):
    items, inblk = {}, False
    for line in out.splitlines():
        if '"equipment": [' in line:
            inblk = True
            continue
        if inblk and re.match(r'^  \]', line):
            inblk = False
        if not inblk:
            continue
        m = re.search(r'"item": "([^"]*)"', line)
        if not m:
            continue
        it = {"line": line, "values": {}, "inventory": {}}
        mv = re.search(r'"values": \{([^}]*)\}', line)
        if mv:
            for k, x in re.findall(r'"([A-Za-z_][A-Za-z0-9_]*)": *(-?[0-9][0-9.eE+-]*)', mv.group(1)):
                it["values"][k] = float(x)
        mi = re.search(r'"inventory": \{([^}]*)\}', line)
        if mi:
            for k, x in re.findall(r'"([A-Za-z_][A-Za-z0-9_.]*)": *(-?[0-9][0-9.eE+-]*)', mi.group(1)):
                it["inventory"][k] = float(x)
        mb = re.search(r'"basis": "([^"]*)"', line)
        it["basis"] = mb.group(1) if mb else ""
        it["unit"] = re.search(r'"unit": "([^"]*)"', line).group(1)
        it["cost"] = '"cost":' in line
        mc = re.search(r'"cost": \{.*?"totalModule": (-?[0-9][0-9.eE+-]*)', line)
        it["C_TM"] = float(mc.group(1)) if mc else None
        items[m.group(1)] = it
    return items


def check_valve(item_id, it, items, where):
    v = it["values"]
    if it["cost"]:
        fails.append("%s %s carries a cost -- a relief valve is NOT costed" % (where, item_id))
    m = re.search(r'read from ([^,\s]+), gauge', it["basis"])
    if not m or m.group(1) not in items:
        fails.append("%s %s: the basis names no protected item this run sized" % (where, item_id))
        return
    prot = items[m.group(1)]
    if prot["unit"] != it["unit"]:
        fails.append("%s %s protects an item of ANOTHER unit (%s)" % (where, item_id, m.group(1)))
    #  One side of an exchanger is set at that side's own design pressure.
    ms = re.search(r'gauge, its (tube|shell) side\)', it["basis"])
    pdk = "pressureDesign" + (ms.group(1).capitalize() if ms else "")
    if pdk not in prot["values"] or rel(v["P_set_gauge"], prot["values"][pdk]) > 1e-12:
        fails.append("%s %s: P_set_gauge %g is not the protected item's pressureDesign"
                     % (where, item_id, v.get("P_set_gauge", float("nan"))))
        return
    setg = v["P_set_gauge"] * 1e5
    P2 = v["P_back_gauge"] * 1e5 + PATM
    prefixes = sorted({k[:-len("_A")] for k in v if k.endswith("_A") and k != "A_relief"})
    amax = 0.0           # every declared cause may prove unable to raise the pressure
    for p in prefixes:
        #  A liquid that flashes in the valve is a lower bound in the basis.
        if v.get(p + "_P_bubble", 0.0) > (v["P_back_gauge"] + PATM / 1e5) * (1 + 1e-6) \
                and p not in it["basis"].partition("LOWER BOUND")[2].partition(")")[0]:
            fails.append("%s %s %s: flashes in the valve and the basis does not say LOWER BOUND"
                         % (where, item_id, p))
        #  A vapour is never relieved below its own dew point at P1.
        if v.get(p + "_T_dew", 0.0) > v[p + "_T1"] * (1 + 1e-12):
            fails.append("%s %s %s: T1 %.7g K is below the dew point at P1, %.7g K"
                         % (where, item_id, p, v[p + "_T1"], v[p + "_T_dew"]))
        fire = p == "fire"
        P1 = p1_abs(setg, fire)
        if rel(v[p + "_P1_abs"] * 1e5, P1) > 1e-9:
            fails.append("%s %s %s: P1 %.9g bar abs, the ladder gives %.9g"
                         % (where, item_id, p, v[p + "_P1_abs"], P1 / 1e5))
        if fire:
            D, H = prot["values"].get("D"), prot["values"].get("H")
            lev = v["fire_level"]
            fracs = [x for k, x in prot["inventory"].items() if k.endswith(".fraction")]
            if not any(abs(f - lev) < 1e-12 for f in fracs):
                fails.append("%s %s: fire_level %g is none of the protected item's declared "
                             "inventory fractions %s" % (where, item_id, lev, fracs))
            Awet = wetted_area(D, H, lev, prot["values"].get("horizontal", 0) > 0.5)
            if rel(v["fire_Awet"], Awet) > 1e-9:
                fails.append("%s %s: fire_Awet %.9g, D/H/level give %.9g" % (where, item_id, v["fire_Awet"], Awet))
            Q = fire_c_si(True) * v["fire_F"] * Awet ** 0.82    # every shipped fire case: adequate
            if rel(v["fire_Q"] * 1e3, Q) > 1e-9:
                fails.append("%s %s: fire_Q %.9g kW, C F A^0.82 gives %.9g" % (where, item_id, v["fire_Q"], Q / 1e3))
            W = Q / v["fire_lambda"] * 1e-3 * v["fire_M"] * 3600
            if rel(v["fire_W"], W) > 1e-9:
                fails.append("%s %s: fire_W %.9g kg/h, Q/lambda x M gives %.9g" % (where, item_id, v["fire_W"], W))
        if (p + "_Z") in v:
            A = gas_area(v[p + "_W"], v[p + "_T1"], v[p + "_Z"], v[p + "_M"], v[p + "_k"],
                         P1 / 1e3, P2 / 1e3)
        else:
            rho = v[p + "_rho"]
            Q_lmin = v[p + "_W"] / rho * 1000 / 60
            if rel(v[p + "_Q"], Q_lmin) > 1e-9:
                fails.append("%s %s %s: Q %.9g L/min, W/rho gives %.9g" % (where, item_id, p, v[p + "_Q"], Q_lmin))
            A = liquid_area(Q_lmin, rho / RHO_W, (P1 - P2) / 1e3)
        if rel(v[p + "_A"], A) > 1e-9:
            fails.append("%s %s %s: A %.9g mm2, recomputed %.9g" % (where, item_id, p, v[p + "_A"], A))
        amax = max(amax, v[p + "_A"])
    if rel(v["A_relief"], amax) > 1e-12:
        fails.append("%s %s: A_relief %.9g is not the largest scenario area %.9g"
                     % (where, item_id, v["A_relief"], amax))
    if "A_orifice" in v or "orifice is NOT selected" not in it["basis"]:
        fails.append("%s %s: an orifice area is published, or the basis does not say the "
                     "lettered orifice is NOT selected" % (where, item_id))


def arm_b():
    pd = (CASE / "system" / "postDict").read_text()
    pd_nc = re.sub(r'//[^\n]*', '', pd)
    declared = re.findall(r'unitName\s+(\w+);\s*type\s+reliefValve;', pd_nc)
    if len(declared) < 1:
        fails.append("(b) %s declares no reliefValve entry" % CASE.name)
        return 0
    out = stdout_of(CASE)
    if out is None:
        fails.append("(b) %s does not run to exit 0" % CASE.name)
        return 0
    items = equipment(out)
    for u in declared:
        iid = u + "/psv"
        if iid not in items:
            fails.append("(b) %s declares a relief valve on %s and publishes no %s"
                         % (CASE.name, u, iid))
            continue
        check_valve(iid, items[iid], items, "(b)")
    tot = re.search(r'TOTALS \(EUR\)( -- INCOMPLETE)?\s+[0-9]+\s+[0-9]+\s+([0-9]+)', out)
    if not tot:
        fails.append("(b) no TOTALS line in the costing table")
    else:
        if tot.group(1):
            fails.append("(b) the capital total reads INCOMPLETE")
        s = sum(it["C_TM"] for it in items.values() if it["C_TM"] is not None)
        if abs(s - float(tot.group(2))) > 0.5 * len(items):
            fails.append("(b) TOTALS C_TM %s is not the sum of the priced items' totals %.0f"
                         % (tot.group(2), s))
    if "NOT COSTED (outside the costing scope" not in out:
        fails.append("(b) the costing table does not list the relief valves as NOT COSTED")
    return len(declared)


# ---------------------------------------------------------------------------
#  (c) the fixture
# ---------------------------------------------------------------------------
VESSEL = '''        { unitName flash01; type vessel; material carbonSteel;
          designRules { residenceTime 60; flowKey F_beta; flowUnit kmol/s; L_over_D 3;
                        pressureDesign %(pd)s; corrosionAllow 0.003; jointEfficiency 1.0; }
          %(inv)s }
'''
INV = 'inventory { held ( { stream liquid; fraction 0.5; } { stream vapor; fraction 0.5; } ); }'
PSV = '''        { unitName flash01; type reliefValve; material carbonSteel;
          designRules { %(extra)s scenarios ( %(scen)s ); } }
'''
GOOD_SCEN = ('{ scenario blockedOutlet; outlet vapor; } { scenario blockedOutlet; outlet liquid; } '
             '{ scenario fire; environmentFactor 1.0; drainage adequate; }')
COSTING = '''costing { method Turton; year 2026; cepci 820; cepci2001 397; usdToEur 0.92; }
'''


def fixture(td, name, body, src=FIXTURE_SRC, edit=None):
    d = Path(td) / name
    case_records.copytree(src, d)
    for x in ("design", "converged", "reports", "expected"):
        p = d / x
        if p.is_dir():
            shutil.rmtree(p)
        elif p.exists():
            p.unlink()
    if edit:
        #  (file, old, new): the case's own text changed at one place.
        f = d / edit[0]
        t = f.read_text()
        if t.count(edit[1]) != 1:
            raise RuntimeError("%s: %r is not there once" % (f, edit[1]))
        f.write_text(t.replace(edit[1], edit[2]))
    if body is not None:        # None: the case's own post-processing
        (d / "system" / "postDict").write_text("sizing\n{\n    units\n    (\n" + body
                                           + "    );\n}\n" + COSTING)
    r = subprocess.run([str(ROOT / "choupoSolve"), "."], capture_output=True, text=True,
                       cwd=str(d), env=ENV)
    return d, r.stdout + r.stderr, r.returncode


def arm_c():
    n = 0
    with tempfile.TemporaryDirectory() as td:
        vessel = VESSEL % {"pd": "5", "inv": INV}
        d, out, rc = fixture(td, "good", vessel + PSV % {"extra": "", "scen": GOOD_SCEN})
        n += 1
        if rc != 0:
            fails.append("(c) the good fixture does not run to exit 0:\n" + out[-1500:])
            return n
        sheet = d / "design" / "flash01" / "psv"
        if not sheet.is_file():
            fails.append("(c) the good fixture wrote no design/flash01/psv")
        else:
            t = sheet.read_text()
            if not re.search(r'^relief\s*\{', t, re.M) or not re.search(r'^\s+governing\s+\w+;', t, re.M):
                fails.append("(c) the psv sheet carries no relief {} block naming the governing scenario")
            if re.search(r'^\s+orifice\s+\w+;', t, re.M) or "orifice is NOT selected" not in t:
                fails.append("(c) the psv sheet names an orifice letter, or does not say the "
                             "lettered orifice is NOT selected")
            body = re.search(r'^sizing\s*\{(.*?)^\}', t, re.M | re.S)
            for line in (body.group(1).splitlines() if body else []):
                if line.strip() and not re.match(r'^\s+\S+\s+\S', line):
                    fails.append("(c) a sheet sizing line is not key-space-value: %r" % line)
            if re.search(r'^cost\s*\{', t, re.M):
                fails.append("(c) the psv sheet carries a cost block")
        items = equipment(out)
        if "flash01/psv" in items:
            check_valve("flash01/psv", items["flash01/psv"], items, "(c)")
            table_rows(d, "flash01/psv", items["flash01/psv"], "(c)")
        else:
            fails.append("(c) the good fixture publishes no flash01/psv item")
        if "TOTALS (EUR) -- INCOMPLETE" in out or "flash01/psv  --" not in out:
            fails.append("(c) the fixture's total is INCOMPLETE, or the valve is not listed NOT COSTED")
        if re.search(r'NOT DECLARED[^\n]*flash01/psv', out):
            fails.append("(c) the valve is listed among items with no declared inventory")
        if "[assumed] reliefValve 'flash01': KdVapour" not in out:
            fails.append("(c) an undeclared KdVapour is not announced")

        checks = [
            ("declared", vessel + PSV % {"extra": "KdVapour 0.975; KdLiquid 0.65; Kb 1; Kc 1; Kw 1; Kv 1; backPressure 0 bar;",
                                         "scen": GOOD_SCEN},
             None),
            ("order", PSV % {"extra": "", "scen": GOOD_SCEN} + vessel, "AFTER the unit's own sizing entry"),
            ("runaway", vessel + PSV % {"extra": "", "scen": "{ scenario runawayReaction; }"},
             "vents two-phase"),
            ("ruptureNoTube", vessel + PSV % {"extra": "", "scen": "{ scenario tubeRupture; }"},
             "no tube to break"),
            ("unknownKey", vessel + PSV % {"extra": "", "scen": "{ scenario blockedOutlet; outlet vapor; flow 3; }"},
             "Keys of this scenario"),
            ("coolingNoCondenser", vessel + PSV % {"extra": "", "scen": "{ scenario coolingFailure; }"},
             "no condensing to lose"),
            ("ruledOutTwice", vessel + PSV % {"extra": 'notCredible ( { scenario fire; reason "x"; } );',
                                              "scen": GOOD_SCEN}, "both declared and ruled out"),
            ("noReason", vessel + PSV % {"extra": "notCredible ( { scenario tubeRupture; } );",
                                         "scen": GOOD_SCEN}, "no `reason"),
            ("unnamedOutlet", vessel + PSV % {"extra": "", "scen": "{ scenario blockedOutlet; }"},
             "name the one that closes"),
            ("supercriticalFire", VESSEL % {"pd": "60", "inv": INV}
             + PSV % {"extra": "", "scen": "{ scenario fire; environmentFactor 1.0; drainage adequate; }"},
             "critical pressure"),
            ("noInventory", VESSEL % {"pd": "5", "inv": ""}
             + PSV % {"extra": "", "scen": "{ scenario fire; environmentFactor 1.0; drainage adequate; }"},
             "inventory"),
        ]
        for name, body, must in checks:
            d, out, rc = fixture(td, name, body)
            n += 1
            if must is None:
                if re.search(r"\[assumed\] reliefValve 'flash01'", out):
                    fails.append("(c) a fully declared relief entry still announces an assumption")
                if "flash01/psv" not in equipment(out):
                    fails.append("(c) the declared fixture sized no valve")
                continue
            failed = re.search(r'flash01\s+FAILED: ReliefValve[^\n]*', out)
            if not failed or must not in out[out.find("FAILED: ReliefValve"):][:3000]:
                fails.append("(c) %s: the relief entry is not refused naming %r\n%s"
                             % (name, must, failed.group(0) if failed else out[-800:]))
            if "flash01/psv" in equipment(out):
                fails.append("(c) %s: a refused valve still published an item" % name)
    return n


# ---------------------------------------------------------------------------
#  (d) an item that lies, and an item designed below the pressure it runs at
# ---------------------------------------------------------------------------
DRUM = '''        { unitName drum;  type vessel;  material SS304;
          designRules { pressureDesign %(pd)s;  corrosionAllow 0.003;  jointEfficiency 1.0;
                        drum { method towler;  demister yes;  orientation %(orient)s;
                               vapourStream vapor;  liquidStream liquid;
                               holdupTime 600;  surgeTime 60;  lowLevel 0.3;
                               diameterStep 0.1524;  dropDiameter 150e-6;
                               nozzleVelocity { feed 15;  vapour 20;  liquid 1.5; } } }
          inventory { held ( { stream liquid; fraction 0.45; } { stream vapor; fraction 0.55; } ); } }
        { unitName drum;  type reliefValve;  material carbonSteel;
          designRules { scenarios ( %(scen)s ); } }
'''
DRUM_SCEN = GOOD_SCEN
HX = '''        { unitName hx;  type shellTubeHX;  material carbonSteel;
          designRules { pressureDesign %(pd)s; } }
        { unitName hx;  type reliefValve;  material carbonSteel;
          designRules { scenarios ( %(scen)s ); } }
'''


def arm_d():
    n = 0
    with tempfile.TemporaryDirectory() as td:
        #  The third drum runs at 2 bar abs: its liquid, at its bubble point
        #  there, flashes across a valve that opens to the atmosphere.
        for orient, lying, T, flashes in (("horizontal", 1.0, 370.0, 0), ("vertical", 0.0, 370.0, 0),
                                          ("horizontal", 1.0, 395.0, 1)):
            d, out, rc = fixture(td, "drum_%s_%d" % (orient, T),
                                 DRUM % {"pd": "3.0", "orient": orient, "scen": DRUM_SCEN}, DRUM_SRC,
                                 edit=("system/flowsheetDict", "T 370.0 K;  P 1.0 bar;",
                                       "T %g K;  P %d bar;" % (T, 1 + flashes)))
            n += 1
            items = equipment(out)
            if rc != 0 or "drum/psv" not in items:
                fails.append("(d) the %s drum sizes no valve:\n%s" % (orient, out[-1200:]))
                continue
            shell = next((i for k, i in items.items() if i["unit"] == "drum"
                          and "horizontal" in i["values"]), None)
            if shell is None or shell["values"]["horizontal"] != lying:
                fails.append("(d) the drum declared %s does not publish horizontal %g" % (orient, lying))
            check_valve("drum/psv", items["drum/psv"], items, "(d) " + orient)
            #  The relieving states, recomputed from the records (ideal witness).
            bt = Ideal("benzene", "toluene")
            v = items["drum/psv"]["values"]
            y, x = mole_fractions(d, "vapor"), mole_fractions(d, "liquid")
            for what, got, want in (
                    ("the blocked vapour's T1", v.get("blocked_vapor_T1", 0.0),
                     max(T, bt.dew(y, v["blocked_vapor_P1_abs"] * 1e5))),
                    ("the blocked liquid's bubble pressure", v.get("blocked_liquid_P_bubble", 0.0),
                     bt.p_bubble(x, T) / 1e5),
                    ("the fire case's boiling point", v["fire_T1"], bt.bubble(x, v["fire_P1_abs"] * 1e5)),
                    ("the fire case's latent heat", v["fire_lambda"],
                     bt.latent({n: x[n] * bt.psat(n, v["fire_T1"]) / v["fire_P1_abs"] / 1e5 for n in x}, v["fire_T1"]))):
                if rel(got, want) > 1e-5:
                    fails.append("(d) %s drum: %s is %.8g, the records give %.8g" % (orient, what, got, want))
            if flashing_rows(d, "drum/psv", items["drum/psv"], "(d) " + orient) != flashes:
                fails.append("(d) the %s drum at %d bar abs: %d row(s) should flash in the valve"
                             % (orient, 1 + flashes, flashes))
        d, out, rc = fixture(td, "hx_open", HX % {"pd": "1.0",
                             "scen": "{ scenario blockedOutlet; outlet hotOut; }"}, HX_SRC)
        n += 1
        if "OPEN IN NORMAL OPERATION" not in out or "hx/psv" in equipment(out):
            fails.append("(d) an exchanger designed at 1 bar g with a side running at 3 bar abs is "
                         "sized a valve instead of being refused as open in normal operation")
    return n


# ---------------------------------------------------------------------------
#  (e) the column whose condenser fails (C645)
# ---------------------------------------------------------------------------
def kpis_of(out, unit):
    """The numbers of one unit's KPI block in the result JSON."""
    m = re.search(r'"kpis": \{.*?"%s": \{(.*?)\}' % re.escape(unit), out, re.S)
    return {k: float(x) for k, x in re.findall(r'"([A-Za-z_][A-Za-z0-9_]*)": *(-?[0-9][0-9.eE+-]*)',
                                               m.group(1) if m else "")}


def arm_e():
    n = 0
    with tempfile.TemporaryDirectory() as td:
        d, out, rc = fixture(td, "column", None, COL)
        n += 1
        items = equipment(out)
        if rc != 0 or "column17/psv_shell" not in items:
            fails.append("(e) %s sizes no column17/psv_shell:\n%s" % (COL.name, out[-1200:]))
            return n
        check_valve("column17/psv_shell", items["column17/psv_shell"], items, "(e)")
        v, k = items["column17/psv_shell"]["values"], kpis_of(out, "column17")
        bt = Ideal("benzene", "toluene")
        y, xb, zf = (mole_fractions(d, x) for x in ("distillate", "bottoms", "feed"))
        P1 = v["cooling_P1_abs"] * 1e5
        T1, M = bt.dew(y, P1), bt.molar_mass(y)
        lam, V = bt.latent(y, T1), k["D"] * (1 + k["R"])
        Qc, Qr = abs(k["Q_condenser_kW"]), k["Q_reboiler_kW"]
        Tb = bt.bubble(xb, P1)
        yb = {c: xb[c] * bt.psat(c, Tb) / P1 for c in xb}
        for key, want in (("Qc", Qc), ("T1", T1), ("M", M), ("lambda", lam), ("W", Qc / lam * M * 3600),
                          ("W_overhead", V * M * 3600), ("lambda_run", Qc / V), ("Q_reboiler", Qr),
                          ("T_bottoms", Tb), ("W_reboiler", Qr / bt.latent(yb, Tb) * bt.molar_mass(yb) * 3600),
                          ("feed_feed_T_bubble", bt.bubble(zf, P1))):
            got = v.get("cooling_" + key, float("nan"))
            if not rel(got, want) <= 1e-5:
                fails.append("(e) cooling_%s is %.8g; the column's own duties and the records' constants give "
                             "%.8g" % (key, got, want))
        sheet = (d / "design" / "column17" / "psv_shell").read_text()
        if "upper bound" not in sheet or "colder than that: it cannot boil the bottoms" not in out:
            fails.append("(e) the load of a failed condenser is not called an upper bound, or the reboiler's "
                         "utility is not compared with the bottoms' boiling point at P1")
        rows = {(r["scenario"], r["stream"]): r for r in
                table_rows(d, "column17/psv_shell", items["column17/psv_shell"], "(e)")}
        for w, st, words in (("controlValveFailure", "notCredible", "pumped from a tank"),
                             ("fire", "NOT DECLARED", ""),
                             ("tubeRupture", "NOT DECLARED", "condenser, reboiler"),
                             ("runawayReaction", "does not apply", "")):
            r = rows.get((w, ""), {"status": "absent", "note": ""})
            if r["status"] != st or words not in r["note"]:
                fails.append("(e) the table says %s is %r (%s), expected %r" % (w, r["status"], r["note"], st))
        if rows.get(("coolingFailure", "distillate"), {}).get("bound") != "upper":
            fails.append("(e) the table does not mark the failed condenser's load as an upper bound")
        d, out, rc = fixture(td, "partial", COLUMN_SHELL, COL,
                             edit=("system/flowsheetDict", "P              1.01325 bar;",
                                   "P              1.01325 bar;  condenser { type partial; }"))
        n += 1
        if "coolingFailure on a PARTIAL condenser" not in out or "column17/psv_shell" in equipment(out):
            fails.append("(e) a cooling failure on a partial condenser is not refused:\n" + out[-900:])
    return n


COLUMN_SHELL = '''        { unitName column17;  type distillationColumn;  material carbonSteel;
          designRules { traySpacing 0.50;   pressureDesign 2.0;  corrosionAllow 0.003;
                        jointEfficiency 1.0;  trayMaterial carbonSteel; } }
        { unitName column17;  type reliefValve;  material carbonSteel;
          designRules { protects shell;  scenarios ( { scenario coolingFailure; } ); } }
'''


# ---------------------------------------------------------------------------
#  (f) an exchanger with two design pressures (C645)
# ---------------------------------------------------------------------------
HXR = ROOT / "tutorials/steady/heat/heatExchanger06b_relief_scenarios"
HX_WATER = ROOT / "tutorials/steady/heat/heatExchanger02_geometry_U"
HX2 = '''        { unitName hx;  type shellTubeHX;  material carbonSteel;
          designRules { pressureDesign %(p)s;  %(two)s } }
        { unitName hx;  type reliefValve;  material carbonSteel;
          designRules { %(side)s scenarios ( %(scen)s ); } }
'''
TWO = "pressureDesignTube 1.0;  pressureDesignShell 3.0;"
RUP = "{ scenario tubeRupture; highPressureStream coldShell; dischargeCoefficient 0.61; }"


def arm_f():
    n = 0
    with tempfile.TemporaryDirectory() as td:
        d, out, rc = fixture(td, "hx", None, HXR)
        n += 1
        items = equipment(out)
        if rc != 0 or not {"hx/psv_tube", "hx/psv_shell"} <= set(items):
            fails.append("(f) %s does not size a valve on each side:\n%s" % (HXR.name, out[-1500:]))
            return n
        k = kpis_of(out, "hx")
        bore = float(re.search(r"tubeID\s+([0-9.]+) m;", (HXR / "system" / "flowsheetDict").read_text()).group(1))
        for side in ("tube", "shell"):
            check_valve("hx/psv_" + side, items["hx/psv_" + side], items, "(f)")
        v = items["hx/psv_tube"]["values"]
        Ao = 2 * math.pi / 4 * bore ** 2                    # m2, both ends of ONE tube
        P1, Ph = p1_abs(1.0e5, False), p1_abs(3.0e5, False)
        rho = v.get("rupture_rho", float("nan"))
        through = lambda P: 0.61 * Ao * math.sqrt(2 * rho * (P - P1)) * 3600
        for key, want, tol in (("dTube", bore, 1e-9), ("Ao", Ao * 1e6, 1e-6), ("P_high", Ph / 1e5, 1e-9),
                               ("P1_abs", P1 / 1e5, 1e-9),
                               #  SI Bernoulli against the standard's rounded 11.78
                               ("W", through(Ph), 1e-4), ("W_run", through(3.0e5), 1e-4)):
            got = v.get("rupture_" + key, float("nan"))
            if not rel(got, want) <= tol:
                fails.append("(f) rupture_%s is %.8g; the tube, the two design pressures and Bernoulli give %.8g"
                             % (key, got, want))
        e = items["hx/psv_shell"]["values"]
        Phi = abs(k["Q_kW"])
        cold = [t for t in (k["T_cold_in"], k["T_cold_out"])]
        mcp = Phi / (cold[1] - cold[0])                     # kW/K, the stream table's own
        cp = mcp / (1500 * 18.015 / 3600) * 1e3
        qv = (e.get("expansion_beta", float("nan")) * Phi * 1e3 / (e.get("expansion_rho", 1.0) * cp)) * 6e4
        for key, want, tol in (("Phi", Phi, 1e-9), ("cp", cp, 5e-3), ("Q", qv, 5e-3),
                               ("beta", 2.75e-4, 0.15), ("P1_abs", Ph / 1e5, 1e-9)):
            got = e.get("expansion_" + key, float("nan"))
            if not rel(got, want) <= tol:
                fails.append("(f) expansion_%s is %.8g, expected %.8g (within %g)" % (key, got, want, tol))
        if "rupture_A" in e:
            fails.append("(f) the weak side's fluid is given an area on the strong side")
        for side, w, st in (("tube", "tubeRupture", "sized"), ("tube", "blockedOutlet", "GOVERNS"),
                            ("shell", "thermalExpansion", "GOVERNS"), ("shell", "tubeRupture", "notCause"),
                            ("shell", "blockedOutlet", "notCredible")):
            got = [r["status"] for r in table_rows(d, "hx/psv_" + side, items["hx/psv_" + side], "(f)")
                   if r["scenario"] == w]
            if got != [st]:
                fails.append("(f) %s side, %s: the table says %s, expected %s" % (side, w, got, st))
        good = {"p": "3.0", "two": TWO, "side": "side tube;", "scen": RUP}
        for name, change, src, must in (
                ("noSide", {"side": ""}, HXR, "has two design pressures"),
                ("sideOnOne", {"two": ""}, HXR, "has one design pressure"),
                ("oneOfTwo", {"two": "pressureDesignTube 1.0;"}, HXR, "declared together"),
                ("notLarger", {"p": "4.0"}, HXR, "is not the larger"),
                ("noCd", {"scen": "{ scenario tubeRupture; highPressureStream coldShell; }"}, HXR,
                 "no `dischargeCoefficient`"),
                ("ownStream", {"scen": RUP.replace("coldShell", "hotTube")}, HXR, "the OTHER side"),
                ("gasShutIn", {"scen": "{ scenario thermalExpansion; blockedStream hotTube; }"}, HXR,
                 "carries vapour"),
                ("cools", {"scen": "{ scenario thermalExpansion; blockedStream hotShell; }",
                           "side": "", "two": "", "p": "9.0"}, HX_WATER, "LOSES heat")):
            f, o, rc = fixture(td, name, HX2 % dict(good, **change), src)
            n += 1
            if must not in o or any(i.startswith("hx/psv") for i in equipment(o)):
                fails.append("(f) %s: not refused naming %r:\n%s"
                             % (name, must, "\n".join(l for l in o.splitlines() if "FAILED" in l)[-900:]))
    return n


# ---------------------------------------------------------------------------
#  (g) a control valve that fails wide open (C645)
# ---------------------------------------------------------------------------
REG = ROOT / "tutorials/steady/hydraulics/letdown02_regulator_fails_open"
CREDO = ROOT / "tutorials/steady/flowsheets/credo01_valve_heater_drum"
FED_VESSEL = '''        { unitName %(u)s;  type vessel;  material carbonSteel;
          designRules { pressureDesign %(pd)s;  volume 2.0 m3; } }
        { unitName %(u)s;  type reliefValve;  material carbonSteel;
          designRules { scenarios ( { scenario controlValveFailure; %(keys)s } ); } }
'''


def arm_g():
    n = 0
    with tempfile.TemporaryDirectory() as td:
        #  A gas: the shipped case.
        d, out, rc = fixture(td, "reg", None, REG)
        n += 1
        items = equipment(out)
        if rc != 0 or "FuelDrum/psv" not in items:
            fails.append("(g) %s does not size the drum's valve:\n%s" % (REG.name, out[-1500:]))
            return n
        it = items["FuelDrum/psv"]
        check_valve("FuelDrum/psv", it, items, "(g)")
        table_rows(d, "FuelDrum/psv", it, "(g)")
        v = it["values"]
        g = lambda k: v.get("valve_Regulator_" + k, float("nan"))
        Ph, P1 = g("P_high"), p1_abs(5.0e5, False) / 1e5
        M, k, Z = g("M"), g("k"), 1.0669       # Z at 140 bar: the run prints it beside the load
        xc = k / 1.4 * 0.70
        x = min((Ph - P1) / Ph, xc)
        Y = 1 - x / (3 * xc)
        open_ = 94.8 * 0.25 * Ph * Y * math.sqrt(x * M / (253.15 * Z))
        ms = re.search(r"Purge\s+F = ([0-9.]+)\s+kmol/h", out)
        normal = float(ms.group(1)) * M
        for key, want, tol in (("P_high", 140.0, 1e-9), ("x", x, 1e-3), ("Y", Y, 1e-3), ("W_open", open_, 1e-3),
                               ("W_normal", normal, 1e-5), ("W", g("W_open") - normal, 1e-5),
                               ("P1_abs", P1, 1e-9)):
            if not rel(g(key), want) <= tol:
                fails.append("(g) valve_Regulator_%s is %.8g, by hand %.8g" % (key, g(key), want))
        #  A liquid: the heated mixture of credo01, not choked at a high P1, choked
        #  and already flashing in the control valve at a low one.
        keys = "valve V1; Cv 12; FL 0.90;"
        ideal = Ideal("benzene", "toluene")
        z = {"benzene": 0.4, "toluene": 0.6}
        for pd, chokes in ((3.0, False), (0.3, True)):
            f, o, rc = fixture(td, "liq%g" % pd, FED_VESSEL % {"u": "D1", "pd": pd, "keys": keys}, CREDO)
            n += 1
            its = equipment(o)
            if "D1/psv" not in its:
                fails.append("(g) the liquid fixture at %g bar g has no valve:\n%s" % (
                    pd, "\n".join(l for l in o.splitlines() if "FAILED" in l)[-900:]))
                continue
            check_valve("D1/psv", its["D1/psv"], its, "(g)")
            w = its["D1/psv"]["values"]
            h = lambda k: w.get("valve_V1_" + k, float("nan"))
            Pv, Pc = ideal.p_bubble(z, h("T1")) / 1e5, 0.4 * 48.95 + 0.6 * 41.08
            dPc = 0.81 * (10.0 - (0.96 - 0.28 * math.sqrt(Pv / Pc)) * Pv)
            P1 = p1_abs(pd * 1e5, False) / 1e5
            drop = min(10.0 - P1, dPc)
            Wo = 0.865 * 12 * math.sqrt(drop / (h("rho") / RHO_W)) * h("rho")
            if (10.0 - P1 > dPc) != chokes:
                fails.append("(g) the liquid fixture at %g bar g no longer %s" % (
                    pd, "chokes" if chokes else "stays below the choked drop"))
            for key, want, tol in (("Pv", Pv, 1e-3), ("dP_choked", dPc, 1e-3), ("W_open", Wo, 1e-3),
                                   ("W_normal", 100 * ideal.molar_mass(z), 1e-3),
                                   ("W", h("W_open") - h("W_normal"), 1e-6)):
                if not rel(h(key), want) <= tol:
                    fails.append("(g) liquid at %g bar g: valve_V1_%s is %.8g, by hand %.8g" % (pd, key, h(key), want))
            row = [r for r in table_rows(f, "D1/psv", its["D1/psv"], "(g)") if r["scenario"] == "controlValveFailure"]
            words = "already flashes in the control valve"
            if row and (row[0]["bound"] != "lower" or (words in row[0]["note"]) != chokes
                        or "mole-fraction mean" not in row[0]["note"]):
                fails.append("(g) liquid at %g bar g: the row says %r, bound %r" % (pd, row[0]["note"], row[0]["bound"]))
        for name, keys, must in (("noCv", "valve V1; FL 0.90;", "declares no `Cv"),
                                 ("small", "valve V1; Cv 2; FL 0.90;", "This is not the Cv"),
                                 ("gasFactor", "valve V1; Cv 12; xT 0.70;", "is a liquid"),
                                 ("notAValve", "valve H1; Cv 12; FL 0.90;", "whose outlet enters it")):
            f, o, rc = fixture(td, name, FED_VESSEL % {"u": "D1", "pd": 3.0, "keys": keys}, CREDO)
            n += 1
            if must not in o or "D1/psv" in equipment(o):
                fails.append("(g) %s: not refused naming %r:\n%s"
                             % (name, must, "\n".join(l for l in o.splitlines() if "FAILED" in l)[-900:]))
    return n


def main():
    arm_a()
    nb = arm_b()
    nc = arm_c()
    nd = arm_d()
    ne = arm_e()
    nf = arm_f()
    ng = arm_g()
    if fails:
        print("check_relief_valve: FAILED")
        for f in fails:
            print("  " + f)
        return 1
    print("check_relief_valve: OK -- the C++ relief arithmetic (ReliefArithmetic.H) "
          "reproduces the numbers the overpressure EduTool's test pins for API 520 "
          "Examples 1, 2 and 5 (1e-9), C(1.35), F2 and 1 psi (1e-12), and shares "
          "every constant with overpressure.ts; %d relief valves of %s recompute "
          "(set = the protected item's pressureDesign, P1 from the 10 %%/3 psi and "
          "21 %% ladder, every scenario's area from its published W, T, Z, k, M or "
          "rho, the fire load from the protected item's D, H and inventory level, "
          "the governing area the largest, no API 526 letter selected and the "
          "basis saying why), none is costed and the capital total stays complete; %d fixture "
          "runs: the sheet's relief {} block, a declared coefficient silent and an "
          "undeclared one announced, and 10 refusals by name (order, a runaway, a broken "
          "tube where there is no tube, a key no cause reads, "
          "a cause both declared and ruled out, one ruled out with no reason, "
          "a cooling failure where nothing condenses, an unnamed outlet, a supercritical fire case, a fire case with no "
          "inventory); %d fixture runs on the item itself: the fire area of a drum as it "
          "lies and as it stands, and a set pressure below an outlet's own pressure "
          "refused; %d fixture runs on a column whose condenser fails: load, dew point and "
          "latent heat recomputed from the records, a partial condenser refused, and every cause of "
          "the family in the table with its status; %d fixture runs on an exchanger with two design "
          "pressures: the two ends of one tube, the flow through them and the expansion of a "
          "liquid shut in, and 8 refusals; %d fixture runs on a control valve wide open: the "
          "Handbook's Sample Problem 1, a gas, a liquid below and above its choked drop, the normal "
          "flow taken off, and 4 refusals.  NOT CHECKED: API 520/521 and ASME VIII themselves (none "
          "was read), whether a scenario is credible, and the fluid properties "
          "(the package's)." % (nb, CASE.name, nc, nd, ne, nf, ng))
    return 0


if __name__ == "__main__":
    sys.exit(main())
