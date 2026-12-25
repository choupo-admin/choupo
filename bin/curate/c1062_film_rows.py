#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_film_rows -- writes gui/src/ui/methods/filmCoefficientTable.json from native runs.

The chapter `film-coefficient` (BACKLOG C1062) reads here every number that the engine
gives it.  Each run is a scratch copy of a shipped case with one or two entries changed:

  gas        heatExchanger06_gas_cooler_in_tubes, nitrogen in the tubes and water outside:
             four gas flows by four water flows; aluminum and stainless walls; and, at half
             the gas flow, two walls and four tube passes in place of two
  water      heatExchanger02_geometry_U, water on both sides: each side at a quarter, a
             half, one and two times its flow; two walls
  condensing condenser01_film_nusselt, six coolant temperatures
  boiling    reboiler_water_copper, seven temperatures of the heating medium
  two laws   hxWorkflow2_rate_designed and hxWorkflow2b_rate_designed_dittus_boelter, as shipped
  bench      htbench01_correlations, as shipped (choupoProps)
  gas data   nitrogen at 1 atm from 293.15 to 343.15 K, in a copy of headNumbers01 (choupoProps)

THE ROOM IS NOT THE ENGINE'S.  `room` is the arithmetic of this file: a pipe or a wire in still
air loses heat by free convection (Churchill and Chu 1975, horizontal cylinder) and by radiation
to walls at the temperature of the room.  Only the properties of nitrogen, which stands for air,
come from a run.  The engine has no free convection, no radiation, no insulation and no loss to
the surroundings.

The recorder stops unless, in every exchanger run, U is the reciprocal of the sum of the three
resistances, the tube-side one is r_o/(r_i h_i), and the film on the side that was not changed
kept its coefficient; unless the boiling flux over the cube of the superheat is one constant; and
unless every solved surface temperature closes its heat balance.

  python3 bin/curate/c1062_film_rows.py            write the table (47 runs, some ten seconds)
  python3 bin/curate/c1062_film_rows.py --check    run everything again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary checkout).
CHOUPO_HOME is this tree, so the records read are its own.
"""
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
HEAT, PROPS = ROOT / "tutorials/steady/heat", ROOT / "tutorials/props"
OUT = ROOT / "gui/src/ui/methods/filmCoefficientTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

GAS, WATER = "heatExchanger06_gas_cooler_in_tubes", "heatExchanger02_geometry_U"
GAS_FLOWS, WATER_FLOWS = [25, 50, 100, 200], [750, 1500, 3000, 6000]          # kmol/h; shipped 100 and 1500
TUBE_SHIPPED, SHELL_SHIPPED, TIMES = 7993, 5995, [0.25, 0.5, 1, 2]            # kmol/h of the water/water exchanger
WALLS = {"carbonSteel": 50.0, "aluminium": 205.0, "SS304": 16.2}              # W/(m K), data/standards; asserted from R_wall
COOLANT = [300, 320, 340, 355, 365, 370]                                      # K
MEDIUM = [380, 385, 393, 400, 410, 420, 440]                                  # K
D_I, D_O, PITCH, TUBES = 0.016, 0.019, 0.025, 160

# the room of the last section: declared inputs
G0, SIGMA, R_GAS = 9.81, 5.670374e-8, 8.314463
ROOM = {"Tsurface": 393.15, "Troom": 293.15, "emissivityDark": 0.9, "emissivityPolished": 0.1,
        "pipeD": 0.060, "pipeWall": 0.004, "kSteel": 50.0, "kInsulation": 0.04, "wireD": 0.001, "kRubber": 0.2}
FILM_T = [293.15, 303.15, 313.15, 323.15, 333.15, 343.15]
PIPE_COATS = [0, 1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100]      # mm
WIRE_COATS = [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40]


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c.resolve()
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def put(path, pattern, new):
    out, n = re.subn(pattern, new, path.read_text())
    if n != 1:
        sys.exit("%s: `%s` found %d times, not once" % (path, pattern, n))
    path.write_text(out)


def near(what, a, b, tol):
    if abs(a / b - 1) > tol:
        sys.exit("%s: %.8g against %.8g" % (what, a, b))


class Bench:
    def __init__(self):
        self.tmp, self.runs = Path(tempfile.mkdtemp(prefix="c1062_")), 0

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def copy(self, source):
        case = self.tmp / ("r%03d" % self.runs) / "case"
        shutil.copytree(source, case, ignore=shutil.ignore_patterns("reports", "converged", "expected"))
        return case

    def run(self, case, exe="choupoSolve"):
        p = subprocess.run([str(binary(exe)), "."], cwd=case, env=ENV, capture_output=True, text=True)
        self.runs += 1
        if p.returncode != 0 or BEGIN not in p.stdout:
            sys.exit("%s did not run: %s" % (case, (p.stdout + p.stderr)[-800:]))
        return json.loads(p.stdout[p.stdout.index(BEGIN) + len(BEGIN):p.stdout.index(END)]), p.stdout

    def exchanger(self, name, flows=(), wall=None, passes=None):
        """One heatExchanger run: `flows` is (stream file, species, kmol/h)."""
        case = self.copy(HEAT / name)
        flow_sheet = case / "system/flowsheetDict"
        for stream, species, value in flows:
            put(case / "0" / stream, r"(\n\s+%s\s+)[\d.]+(\s+kmol/h;)" % species, r"\g<1>%.10g\g<2>" % value)
        if wall:
            put(flow_sheet, r"(\n\s+wallMaterial\s+)\w+;", r"\g<1>%s;" % wall)
        if passes:
            put(flow_sheet, r"(\n\s+passes\s+)\d+;", r"\g<1>%d;" % passes)
        text = flow_sheet.read_text()
        geometry = {k: float(re.search(r"\n\s+%s\s+([\d.]+)" % k, text)[1]) for k in ("tubeID", "tubeOD", "tubePitch", "nTubes", "passes")}
        result, words = self.run(case)
        k = result["kpis"]["hx"]
        near(name + ", 1/U", 1 / k["U"], k["R_inner"] + k["R_wall"] + k["R_outer"], 1e-6)
        near(name + ", tube-side resistance", k["R_inner"], geometry["tubeOD"] / geometry["tubeID"] / k["h_inner"], 1e-9)
        v = float(re.search(r"TUBE side[^\n]*\n\s+v = ([\d.]+) m/s", words)[1])
        d_o, p = geometry["tubeOD"], geometry["tubePitch"]
        d_e = 1.10 / d_o * (p * p - 0.917 * d_o * d_o)                                              # Kern, triangular pitch (ShellTubeDesign.cpp:46-51)
        near(name + ", equivalent diameter printed", float(re.search(r"d_e = ([\d.]+) m", words)[1]), d_e, 4e-3)
        f = (0.790 * math.log(k["Re_tube"]) - 1.64) ** -2                                           # the friction factor inside Gnielinski's law
        volume = v * geometry["nTubes"] / geometry["passes"] * math.pi * geometry["tubeID"] ** 2 / 4
        row = {"hi": k["h_inner"], "ho": k["h_outer"], "U": k["U"], "Ri": k["R_inner"], "Rw": k["R_wall"], "Ro": k["R_outer"],
               "Re": k["Re_tube"], "Pr": k["Pr_tube"], "Nu": k["Nu_tube"], "ReS": k["Re_shell"], "NuS": k["Nu_shell"], "De": d_e,
               "dP": k["dP_tube_kPa"], "dPs": k["dP_shell_kPa"], "Q": k["Q_kW"], "Tout": k["T_hot_out"], "fF": k["f_tube"], "fG": f, "v": v, "volume": volume}
        return {a: r7(b) for a, b in row.items()}


# ---- the room: this file's arithmetic ------------------------------------------------------------------

class Air:
    """Nitrogen at 1 atm, straight between the rows of the run."""

    def __init__(self, rows):
        self.rows = rows

    def at(self, T):
        r = self.rows
        if not r[0]["T"] - 1e-9 <= T <= r[-1]["T"] + 1e-9:
            sys.exit("film temperature %.6g K outside the recorded gas rows" % T)
        i = min(len(r) - 2, max(0, next((j for j in range(len(r) - 1) if T <= r[j + 1]["T"]), len(r) - 2)))
        w = (T - r[i]["T"]) / (r[i + 1]["T"] - r[i]["T"])
        q = {a: r[i][a] + w * (r[i + 1][a] - r[i][a]) for a in ("mu", "k", "cp", "rho")}
        return {**q, "nu": q["mu"] / q["rho"], "alpha": q["k"] / (q["rho"] * q["cp"])}


def free(air, D, Ts, Ta):
    """Free convection on a horizontal cylinder, Churchill and Chu (1975)."""
    T = (Ts + Ta) / 2
    g = air.at(T)
    Pr = g["nu"] / g["alpha"]
    Ra = G0 / T * abs(Ts - Ta) * D ** 3 / (g["nu"] * g["alpha"])
    Nu = (0.60 + 0.387 * Ra ** (1 / 6) / (1 + (0.559 / Pr) ** (9 / 16)) ** (8 / 27)) ** 2
    return {**g, "Tfilm": T, "Pr": Pr, "Ra": Ra, "Nu": Nu, "h": Nu * g["k"] / D}


def radiant(e, Ts, Ta):
    return e * SIGMA * (Ts ** 2 + Ta ** 2) * (Ts + Ta)


def coated(air, D, k, t, T1, Ta, e):
    """Loss per meter of a cylinder at T1 under a coat of thickness t: the surface temperature by bisection."""
    Do = D + 2 * t
    inner = math.log(Do / D) / (2 * math.pi * k)                                   # K m/W
    out = lambda Ts: (free(air, Do, Ts, Ta)["h"] + radiant(e, Ts, Ta)) * math.pi * Do * (Ts - Ta)
    if t == 0:
        Ts = T1
    else:
        lo, hi = Ta + 1e-9, T1
        for _ in range(200):
            Ts = (lo + hi) / 2
            lo, hi = (Ts, hi) if (T1 - Ts) / inner > out(Ts) else (lo, Ts)
        near("heat balance of a coat of %g m" % t, (T1 - Ts) / inner, out(Ts), 1e-7)
    hc, hr = free(air, Do, Ts, Ta)["h"], radiant(e, Ts, Ta)
    return {"mm": r7(1000 * t), "loss": r7(out(Ts)), "Ts": r7(Ts), "hc": r7(hc), "hr": r7(hr)}


def room(air, steam_h):
    c = ROOM
    T1, Ta, D, e = c["Tsurface"], c["Troom"], c["pipeD"], c["emissivityDark"]
    conv = free(air, D, T1, Ta)
    dark, polished = radiant(e, T1, Ta), radiant(c["emissivityPolished"], T1, Ta)
    area, bore = math.pi * D, D - 2 * c["pipeWall"]
    curve = lambda d, k, coats: [coated(air, d, k, t / 1000, T1, Ta, e) for t in coats]
    # the coat of the wire that loses most, by golden section on the thickness
    lo, hi, gold = 0.0, 0.03, (math.sqrt(5) - 1) / 2
    loss = lambda t: coated(air, c["wireD"], c["kRubber"], t, T1, Ta, e)["loss"]
    for _ in range(60):
        a, b = hi - gold * (hi - lo), lo + gold * (hi - lo)
        lo, hi = (a, hi) if loss(a) < loss(b) else (lo, b)
    peak = coated(air, c["wireD"], c["kRubber"], round((lo + hi) / 2, 5), T1, Ta, e)
    return {
        "input": c, "gas": air.rows,
        "bare": {**{a: r7(b) for a, b in conv.items()}, "hr": r7(dark), "hrPolished": r7(polished), "loss": r7((conv["h"] + dark) * area * (T1 - Ta)),
                 "lossPolished": r7((conv["h"] + polished) * area * (T1 - Ta))},
        "perMeter": {"steam": r7(1 / (steam_h * math.pi * bore)), "steel": r7(math.log(D / bore) / (2 * math.pi * c["kSteel"])), "outside": r7(1 / ((conv["h"] + dark) * area))},
        "pipe": curve(D, c["kInsulation"], PIPE_COATS), "wire": curve(c["wireD"], c["kRubber"], WIRE_COATS), "wirePeak": peak,
    }


# ---- the table ---------------------------------------------------------------------------------------------

def build(b):
    gas = {"%d" % g: {"%d" % w: b.exchanger(GAS, [("hotTube", "N2", g), ("coldShell", "water", w)]) for w in WATER_FLOWS} for g in GAS_FLOWS}
    for g in gas.values():
        for r in g.values():
            near("gas film with only the water changed", r["hi"], g["1500"]["hi"], 1e-9)
    for g in gas.values():
        for w, r in g.items():
            near("water film with only the gas changed", r["ho"], gas["100"][w]["ho"], 1e-9)
    tube = {"%g" % m: b.exchanger(WATER, [("coldTube", "water", m * TUBE_SHIPPED)]) for m in TIMES}
    shell = {"%g" % m: b.exchanger(WATER, [("hotShell", "water", m * SHELL_SHIPPED)]) for m in TIMES if m != 1}
    shell = {"%g" % m: shell.get("%g" % m, tube["1"]) for m in TIMES}
    walls = {"water": {"carbonSteel": tube["1"]}, "gas": {"carbonSteel": gas["100"]["1500"]}}
    for w in ("aluminium", "SS304"):
        walls["water"][w], walls["gas"][w] = b.exchanger(WATER, wall=w), b.exchanger(GAS, wall=w)
    for rows in walls.values():
        for w, r in rows.items():
            near("conductivity of " + w, D_O / 2 * math.log(D_O / D_I) / r["Rw"], WALLS[w], 1e-6)
            near("films with another wall", r["hi"] * r["ho"], rows["carbonSteel"]["hi"] * rows["carbonSteel"]["ho"], 1e-9)
    half = [("hotTube", "N2", 50)]
    halved = {"as shipped": gas["50"]["1500"], "water x 4": gas["50"]["6000"], "aluminium": b.exchanger(GAS, half, wall="aluminium"),
              "SS304": b.exchanger(GAS, half, wall="SS304"), "four passes": b.exchanger(GAS, half, passes=4)}

    condensing = []
    for T in COOLANT:
        case = b.copy(HEAT / "condenser01_film_nusselt")
        put(case / "system/flowsheetDict", r"(\n\s+T_in\s+)[\d.]+(\s+K;)", r"\g<1>%d\g<2>" % T)
        result, _ = b.run(case)
        k = result["kpis"]["condenser"]
        cond = [p for p in result["propertySources"]["used"] if p["property"] == "liquidThermalConductivity"][0]
        near("condenser, 1/U", 1 / k["U_overall"], k["R_film"] + k["R_wall"] + k["R_coolant"], 1e-6)
        condensing.append({"T": T, "dT": r7(k["dT_film"]), "h": r7(k["h_condensation"]), "Q": r7(-k["Q_kW"]), "k": r7((cond["valueMin"] + cond["valueMax"]) / 2), "ReFilm": r7(k["Re_film"])})
    boiling = []
    for T in MEDIUM:
        case = b.copy(HEAT / "reboiler_water_copper")
        put(case / "system/flowsheetDict", r"(\n\s+T_in\s+)[\d.]+(\s+K;)", r"\g<1>%d\g<2>" % T)
        result, _ = b.run(case)
        k = result["kpis"]["reboiler"]
        cond = [p for p in result["propertySources"]["used"] if p["property"] == "liquidThermalConductivity"][0]
        boiling.append({"T": T, "dT": r7(k["dT_excess"]), "q": r7(k["q_nucleate"]), "h": r7(k["q_nucleate"] / k["dT_excess"]), "k": r7(cond["valueMax"]), "qMax": r7(k["q_CHF"])})
    for r in boiling:
        near("boiling flux over the cube of the superheat", r["q"] / r["dT"] ** 3, boiling[0]["q"] / boiling[0]["dT"] ** 3, 1e-3)

    laws = {"Gnielinski": b.exchanger("hxWorkflow2_rate_designed"), "DittusBoelter": b.exchanger("hxWorkflow2b_rate_designed_dittus_boelter")}
    diag = b.run(b.copy(PROPS / "heat/htbench01_correlations"), "choupoProps")[0]["operationResults"][0]["diagnostics"]
    bench = {a: {"Nu": r7(diag["Nu_choupo_" + a]), "book": diag["Nu_published_" + a]} for a in ("Gnielinski", "DittusBoelter")}

    case = b.copy(PROPS / "transport/headNumbers01_water_nitrogen_20C")
    point = "    { name n%d; type propertyPoint; state { T %.2f K; P 101325 Pa; composition { N2 1.0; } }\n      properties ( v_molar viscosity thermal_conductivity Cp_ig ); }\n"
    (case / "system/propsDict").write_text("operations\n(\n%s);\n" % "".join(point % (i, T) for i, T in enumerate(FILM_T)))
    molar = float(re.search(r"^MW\s+([\d.]+)\s*;", (case / "constant/components/N2.dat").read_text(), flags=re.M)[1]) / 1000
    air = Air([{"T": q["T"], "mu": r7(q["viscosity"]), "k": r7(q["thermal_conductivity"]), "cp": r7(q["Cp_ig"] / molar), "rho": r7(molar / q["v_molar"])}
               for q in (o["diagnostics"] for o in b.run(case, "choupoProps")[0]["operationResults"])])
    near("ideal gas density", air.rows[0]["rho"], 101325 * molar / (R_GAS * 293.15), 1e-4)
    return {
        "_comment": "RECORDED native runs by bin/curate/c1062_film_rows.py, which also computes `room` (not the engine's); --check runs all again. Do not edit.",
        "bundle": {"Di": D_I, "Do": D_O, "tubes": TUBES, "passes": 2, "gasLength": 1.5, "waterLength": 4.88}, "wallK": WALLS,
        "gas": gas, "tube": tube, "shell": shell, "walls": walls, "halved": halved, "condensing": condensing, "boiling": boiling,
        "laws": laws, "bench": bench, "room": room(air, condensing[0]["h"]),
    }


def text_of(table):
    """JSON with one line for each short record."""
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    return text + "\n"


def main(argv):
    b = Bench()
    try:
        text = text_of(build(b))
        if "--check" in argv:
            same = OUT.exists() and OUT.read_text() == text
            print("c1062_film_rows --check: %d runs, %s" % (b.runs, "the table is the one on disk" if same else "STALE: run bin/curate/c1062_film_rows.py"))
            return 0 if same else 1
        OUT.write_text(text)
        print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, b.runs))
        return 0
    finally:
        b.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
