#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c218_extractor_rows -- writes gui/src/ui/methods/extractorHardwareTable.json.

The chapter `extractor-hardware` (BACKLOG C218, C219) reads its numbers here.

THE ENGINE'S
  cascade    steady/absorption/extract03_acetic_acid_mibk_perry with every flow times 100 (feed 10 t/h, solvent 20 t/h) and 2 to 10
             ideal stages; the run with 8 stages does not converge and is kept as what it is: no result.
  solvent    the same feed, 5 stages, with 1, 1.5, 2 and 3 kg of solvent per kg of feed.
  hets       the same cascade with a declared `hets` (read, Table 42 of the review) and its source: height = stages x HETS.
  toluene    water, acetone and toluene at 20 C on the same case, 3 and 5 stages.
  liquids    `propertyPoint` (rho_liquid_kernel, viscosity_liquid) on the compositions of these runs, and the surface tension of water
             and of toluene against their vapor.

THE PAGE'S, NOT THE ENGINE'S (the engine sizes no extractor)
  drops      one rigid drop: weight less buoyancy against drag, with the drag law of PneumaticConveyor.H.
  flood      the slip relation V_d/phi + V_c/(1 - phi) = V_K (1 - phi) and its largest V_d.
  design     cross-section and diameter for three declared V_K, two choices of the dispersed phase, four parts of flood.
  measured   ten runs typed below from an open paper: slip, V_K, area and part of flood from the printed flows, drop sizes, holdups.
  settling   time that a drop needs to rise 0.5 m.

  python3 bin/curate/c218_extractor_rows.py            write the table (17 runs, under a minute)
  python3 bin/curate/c218_extractor_rows.py --check    run again and compare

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
CASE = ROOT / "tutorials/steady/absorption/extract03_acetic_acid_mibk_perry"
OUT = ROOT / "gui/src/ui/methods/extractorHardwareTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

MW = {"water": 18.015, "aceticAcid": 60.052, "methylIsobutylKetone": 100.16, "toluene": 92.14, "acetone": 58.08}
FEED = {"water": 444.08, "aceticAcid": 33.304}                                              # kmol/h, the shipped feed times 100
SOLVENT = {"methylIsobutylKetone": 199.46, "aceticAcid": 0.3330, "water": 0.1110}           # kmol/h, the shipped solvent times 100
STAGES = (2, 3, 4, 5, 6, 7, 8, 9, 10)
NO_RESULT = 8                                                                              # the engine stops here
RATIOS = (1.0, 1.5, 2.0, 3.0)                                                              # kg solvent per kg feed; the shipped one is 2
G = 9.80665

# ---- READ --------------------------------------------------------------------------------------------------------------------
# RUNS: Torkaman, Rovais, Asadollahzadeh, Torab-Mostaedi, Saremi, Scientific Reports 14 (2024) 4902, doi 10.1038/s41598-024-52961-0,
# CC BY 4.0, Table 1: Q_c and Q_d in L/h, rotor speed in rpm, Sauter diameter in mm, holdup, the printed slip in mm/s, the printed
# area in m2/m3, gadolinium extracted in %.  Column of 113 mm by 700 mm.  Kerosene with an extractant is dispersed in a nitrate
# solution.  The printed slip of runs 5 to 10 does not follow from the printed flows and holdups with slip = V_d/phi + V_c/(1 - phi);
# it does when the two flows change places.  The holdups follow the header, so the page recomputes the slip from the primary numbers.
RUNS = ((36, 36, 140, 2.44, 0.042, 24.62, 104.06, 72.38), (36, 36, 160, 2.21, 0.052, 20.47, 139.51, 85.89),
        (36, 36, 180, 2.07, 0.063, 16.78, 183.99, 89.12), (36, 36, 200, 1.89, 0.076, 14.28, 239.89, 95.14),
        (36, 30, 180, 1.91, 0.054, 19.22, 170.91, 67.35), (36, 42, 180, 2.19, 0.073, 15.01, 198.75, 91.98),
        (36, 48, 180, 2.29, 0.079, 14.14, 205.91, 94.03), (30, 36, 180, 2.03, 0.060, 14.81, 178.68, 90.34),
        (42, 36, 180, 2.11, 0.066, 18.57, 189.09, 69.01), (48, 36, 180, 2.14, 0.070, 20.21, 194.92, 46.22))
RUN_DIAMETER = 0.113
# TENSION: Ravandeh, Khooshechin, Scientific Reports 15 (2025) 25903, doi 10.1038/s41598-025-10084-0, CC BY 4.0, Table 2, 20 C:
# densities of the two liquids in kg/m3 and interfacial tension in mN/m (row labels read as pictures of the article).
TENSION = (("toluene and water", 998.0, 864.0, 35.4), ("butyl acetate and water", 997.6, 880.0, 13.5))
# HETS and stage efficiency: Geier and Browne, BNWL-2186 Pt. 1 (1977), doi 10.2172/7310396, each number re-read on the page image:
# 2-57 (2 to 4 in.), 2-61 (2.5 ft), 2-63 (5.5 to 12.5 ft); 3-21 (75 %), 3-2 (99 %), 5-3 (2 to 15 %).
# TESTS: its Table 42, page 5-2, for methyl isobutyl ketone, water and acetic acid, THE LIQUIDS OF THE CHAPTER: kind of column, width in
# inches, acid in the entering water in %, lowest HETS in inches with the acid going from water to ketone, throughput of both streams in
# lb/(ft2 h).  The review calls them the best results under the conditions investigated.  (The text of page 5-1 prints 37 in. for the
# third row; the table's 3.7 in. is the one that agrees with its 81 % of a compartment of 3 in.)
INCH, FOOT = 0.0254, 0.3048
POUND_FT2 = 0.45359237 / FOOT ** 2                                                          # lb/ft2 in kg/m2
TESTS = (("stirred", 6, 3, 3.9, 2140), ("stirred", 6, 3, 5.1, 2140), ("stirred", 6, 9, 3.7, 2140), ("stirred", 6, 9, 5.5, 3800),
         ("stirred, with packing between", 1, 21.0, 2.2, 3340), ("stirred, with packing between", 12, 18.1, 9.0, 4100), ("packed", 3.55, 6.0, 10.0, 8100))
HETS = (("stirred, 152 mm wide", 3.7 * INCH, 5.5 * INCH, True), ("stirred and packed, 25 mm wide", 2.2 * INCH, 2.2 * INCH, True),
        ("stirred and packed, 305 mm wide", 9 * INCH, 9 * INCH, True), ("packed, 90 mm wide", 10 * INCH, 10 * INCH, True),
        ("uranium, plates with fine holes", 2 * INCH, 4 * INCH, False), ("zirconium from hafnium", 2.5 * FOOT, 2.5 * FOOT, False),
        ("very dilute uranium", 5.5 * FOOT, 12.5 * FOOT, False))
EFFICIENCY = {"mixerSettler": [0.75, 0.99], "perforatedPlate": [0.02, 0.15]}
HETS_RUN = 9 * INCH
HETS_SOURCE = "Geier and Browne 1977, BNWL-2186 Pt. 1, Table 42: these liquids in a stirred and packed test column 12 in. wide, best result"

# ---- DECLARED ----------------------------------------------------------------------------------------------------------------
VK = (0.100, 0.050, 0.020)                                     # m/s, characteristic velocity: free drops, between, stirred column
PARTS = (0.4, 0.5, 0.6, 0.7)                                   # part of flood
DROPS = (0.05, 0.1, 0.2, 0.5, 1.0, 2.0, 3.0)                   # mm
RISE = 0.5                                                     # m
PHI = [round(0.01 * i, 2) for i in range(1, 71)]


def r4(v):
    return float("%.4g" % v)


def r6(v):
    return float("%.6g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c.resolve()
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


class Bench:
    """Copies of the shipped case, one process at a time."""

    def __init__(self):
        self.tmp, self.runs = Path(tempfile.mkdtemp(prefix="c218_")), 0

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def copy(self):
        case = self.tmp / "case"
        shutil.rmtree(case, ignore_errors=True)
        shutil.copytree(CASE, case, ignore=shutil.ignore_patterns("expected", "reports", "converged", "postProcessing", "propertyManifest"))
        return case

    def run(self, exe, case, refuse=False):
        self.runs += 1
        p = subprocess.run([str(binary(exe)), "."], cwd=case, env=ENV, capture_output=True, text=True)
        text = p.stdout + p.stderr
        if refuse:
            return None if p.returncode == 0 else " ".join(text.split())
        m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
        if p.returncode != 0 or not m:
            sys.exit("%s did not run, rc %d: %s" % (case, p.returncode, text[-900:]))
        return json.loads(m.group(1))


def edit(path, *changes):
    text = path.read_text()
    for pattern, new, count in changes:
        text, n = re.subn(pattern, new, text)
        if n != count:
            sys.exit("%s: `%s` matched %d times, not %d" % (path.name, pattern, n, count))
    path.write_text(text)


def stream(flow, T):
    return "componentMolarFlows\n{\n%s}\nT %.10g K;\nP 101325 Pa;\n" % ("".join("    %s %.10g kmol/h;\n" % q for q in flow.items()), T)


# ---- the engine's rows ---------------------------------------------------------------------------------------------------------

def cascade_case(bench, N, feed, solvent, T=298.15, extractant="methylIsobutylKetone", hets=None):
    case, names = bench.copy(), list(feed) + [k for k in solvent if k not in feed]
    (case / "0/feed").write_text(stream(feed, T))
    (case / "0/solvent").write_text(stream(solvent, T))
    for name in ("extract", "raffinate"):
        (case / "0" / name).write_text(stream({k: 1.0 for k in names}, T))                  # seeds of the two outlets
    new = "hets         %.10g m;" % hets if hets else ""
    edit(case / "system/flowsheetDict", (r"stages\s+\d+;", "stages       %d;" % N, 1), (r"temperature\s+[^;]+;", "temperature  %.10g K;" % T, 1),
         (r"solvent\s+methylIsobutylKetone;", "solvent      %s;" % extractant, 1), (r"\bhets\s+1\.5 m;", new, 1),
         (r"hetsSource\s+\"[^\"]*\";", "hetsSource   \"%s\";" % HETS_SOURCE if hets else "", 1))
    edit(case / "constant/thermoPhysPropDict", (r"components \([^)]*\);", "components ( %s );" % " ".join(names), 1))
    return case


def cascade(bench, N, feed, solvent, **more):
    r = bench.run("choupoSolve", cascade_case(bench, N, feed, solvent, **more))
    k, p = r["kpis"]["extractor01"], r["profiles"]["extractor01"]["columns"]
    names = list(feed) + [c for c in solvent if c not in feed]
    if k["converged"] != 1 or k["splitStages"] != N:
        sys.exit("cascade of %d stages: converged %s, split %s" % (N, k["converged"], k["splitStages"]))
    x = lambda side, j: {c: p["x%s_%s" % (side, c)][j] for c in names}
    return {"k": k, "E1": x("E", 0), "R1": x("R", 0), "EN": x("E", N - 1), "RN": x("R", N - 1), "names": names, "FR1": p["F_raffinate"][0]}


def mass(F, x):
    """kg/h of a stream of F kmol/s with mole fractions x, and its mass fractions."""
    m = {c: v * MW[c] for c, v in x.items()}
    M = sum(m.values())
    return 3600 * F * M, {c: v / M for c, v in m.items()}


THERMO = """recordType    thermophysicalPropertySystem;
schemaVersion 1;
components ( %s );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel ideal; standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
transport { liquid { viscosity { } } interface { surfaceTension { } } }
"""


def liquids(bench, names, T, points, tension=()):
    """Density (kg/m3) and viscosity (Pa s) of liquid mixtures, {name: mole fractions}; surface tension against vapor (N/m) where asked."""
    case = bench.copy()
    for f in ("0", "system/flowsheetDict"):
        q = case / f
        shutil.rmtree(q) if q.is_dir() else q.unlink()
    (case / "constant/thermoPhysPropDict").write_text(THERMO % " ".join(names))
    edit(case / "system/controlDict", (r"application\s+choupoSolve;", "application   choupoProps;", 1))
    line = "{ name %s; type propertyPoint; state { T %.10g K; P 101325 Pa; composition { %s } } properties ( rho_liquid_kernel viscosity_liquid%s ); }"
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(line % (n, T, " ".join("%s %.10g;" % q for q in x.items() if q[1] > 0), " surface_tension" if n in tension else "") for n, x in points.items()))
    d = {o["name"]: o["diagnostics"] for o in bench.run("choupoProps", case)["operationResults"]}
    return {n: {"rho": r6(d[n]["rho_liquid_kernel"]), "mu": r6(d[n]["viscosity_liquid"]), **({"tension": r4(d[n]["surface_tension"])} if n in tension else {})} for n in points}


def fractions(flow):
    s = sum(flow.values())
    return {c: v / s for c, v in flow.items()}


def stops(bench):
    said = bench.run("choupoSolve", cascade_case(bench, NO_RESULT, FEED, SOLVENT), refuse=True)
    if said is None:
        sys.exit("the cascade of %d stages now converges: put it in the table and rewrite section 1 of extractor-hardware" % NO_RESULT)
    m = re.search(r"did not converge -- after (\d+) Gauss-Seidel sweeps its column mass balance is off by (\S+) of the throughput \(target (\S+);", said)
    if not m:
        sys.exit("the words of the stop at %d stages changed: %s" % (NO_RESULT, said[-900:]))
    return {"N": NO_RESULT, "sweeps": int(m.group(1)), "off": float(m.group(2)), "target": float(m.group(3)), "words": "the counter-current cascade did not converge"}


# ---- the page's arithmetic ------------------------------------------------------------------------------------------------------

def rise(d, drho, rho, mu):
    """Terminal velocity of a rigid sphere (m/s), Reynolds number, Stokes' value; drag law of PneumaticConveyor.H below Re = 1000."""
    stokes = G * d * d * drho / (18 * mu)
    lo, hi = 0.0, stokes
    for _ in range(200):                                       # drag grows with the velocity: one root between zero and Stokes
        u = 0.5 * (lo + hi)
        Re = rho * u * d / mu
        drag = 18 * mu * u / (d * d) * (1 + 0.15 * Re ** 0.687)
        lo, hi = (u, hi) if drag < G * drho else (lo, u)
    if Re >= 1000:
        sys.exit("drop of %g m: Re %g is above the range of the drag law used here" % (d, Re))
    return u, Re, stokes


def flood(vk, R):
    """Holdup and the two superficial velocities at the top of the curve V_d(phi), for R = V_c/V_d."""
    phi = 2 / (3 + math.sqrt(1 + 8 * R))
    return phi, 2 * vk * phi * phi * (1 - phi), vk * (1 - 2 * phi) * (1 - phi) ** 2


def holdup(vk, vd, vc):
    """Smaller root of V_d/phi + V_c/(1 - phi) = V_K (1 - phi)."""
    lo, hi = 1e-9, flood(vk, vc / vd)[0]
    for _ in range(100):
        m = 0.5 * (lo + hi)
        lo, hi = (m, hi) if vd / m + vc / (1 - m) > vk * (1 - m) else (lo, m)
    return 0.5 * (lo + hi)


def drop_rows(pair, diameters):
    out = []
    for d in diameters:
        u, Re, stokes = rise(d * 1e-3, pair["drho"], pair["rho"], pair["mu"])
        out.append({"d": d, "stokes": r4(1e3 * stokes), "u": r4(1e3 * u), "Re": r4(Re), "seconds": r4(RISE / u)})
    return out


def design(Qd, Qc):
    """Q in m3/h.  Columns for the three V_K and the four parts of flood, both liquids at the same part of their flooding flow."""
    R, rows = Qc / Qd, []
    phif = flood(1.0, R)[0]
    for vk in VK:
        _, vdf, vcf = flood(vk, R)
        for part in PARTS:
            A = Qd / 3600 / (part * vdf)
            rows.append({"VK": 1e3 * vk, "part": part, "Vdf": r4(1e3 * vdf), "Vcf": r4(1e3 * vcf), "area": r4(A), "D": r4(math.sqrt(4 * A / math.pi)), "phi": r4(holdup(vk, part * vdf, part * vcf))})
    return {"Qd": r6(Qd), "Qc": r6(Qc), "R": r4(R), "phif": r4(phif), "rows": rows}


def curves(ratios, vk=0.050):
    out = []
    for name, R in ratios:
        phif, vdf, vcf = flood(vk, R)
        pts = [(p, 1e3 * p * (vk * (1 - p) - vcf / (1 - p))) for p in PHI]
        pts = [(p, r4(v)) for p, v in pts if v > 0]
        out.append({"id": name, "R": r4(R), "phif": r4(phif), "Vdf": r4(1e3 * vdf), "Vcf": r4(1e3 * vcf), "phi": [p for p, _ in pts], "Vd": [v for _, v in pts]})
    return {"VK": 1e3 * vk, "curves": out}


def measured():
    A, rows = math.pi / 4 * RUN_DIAMETER ** 2, []
    for i, (qc, qd, rpm, d32, phi, slip, area, gd) in enumerate(RUNS, 1):
        vc, vd = (q / 3.6e6 / A for q in (qc, qd))
        s = vd / phi + vc / (1 - phi)
        vk = s / (1 - phi)
        rows.append({"run": i, "Qc": qc, "Qd": qd, "rpm": rpm, "d32": d32, "phi": phi, "slipPrinted": slip, "areaPrinted": area, "extracted": gd, "Vc": r4(1e3 * vc), "Vd": r4(1e3 * vd),
                     "slip": r4(1e3 * s), "VK": r4(1e3 * vk), "area": r4(6000 * phi / d32), "part": r4(vd / flood(vk, vc / vd)[1])})
    at180 = [r["VK"] for r in rows if r["rpm"] == 180]
    mean = sum(at180) / len(at180)
    for r in rows:
        if r["rpm"] == 180:
            r["phiFromMean"] = r4(holdup(mean / 1e3, r["Vd"] / 1e3, r["Vc"] / 1e3))
    return {"diameter": RUN_DIAMETER, "section": r4(A), "meanVK": r4(mean), "runs": rows}


# ---- the table ------------------------------------------------------------------------------------------------------------------

def row(N, c):
    k = c["k"]
    return {"N": N, "recovery": r6(k["soluteRecovery"]), "sweeps": int(k["iterations"]), "closure": r4(k["massClosure"]), "extract": r6(k["F_extract"]), "raffinate": r6(k["F_raffinate"]),
            "acidExtract": r6(c["E1"]["aceticAcid"]), "acidRaffinate": r6(c["RN"]["aceticAcid"]), "shortcut": r4(k["N_shortcut"])}


def test_row(q, both):
    """One row of Table 42 in SI, and the column that the two entering streams of the example would need at its throughput."""
    kind, width, acid, hets, load = q
    kgm2h = load * POUND_FT2
    return {"kind": kind, "width": r4(1000 * width * INCH), "acid": acid, "hets": r4(hets * INCH), "load": r4(kgm2h), "area": r4(both / kgm2h), "D": r4(math.sqrt(4 * both / kgm2h / math.pi))}


def build(bench):
    runs = {N: cascade(bench, N, FEED, SOLVENT) for N in STAGES if N != NO_RESULT}
    base = runs[5]
    by_ratio = {r: base if r == 2.0 else cascade(bench, 5, FEED, {c: v * r / 2 for c, v in SOLVENT.items()}) for r in RATIOS}
    tall = cascade(bench, 5, FEED, SOLVENT, hets=HETS_RUN)
    tFeed, tSolvent = {"water": 9500 / MW["water"], "acetone": 500 / MW["acetone"]}, {"toluene": 10000 / MW["toluene"]}
    tol = {N: cascade(bench, N, tFeed, tSolvent, T=293.15, extractant="toluene") for N in (3, 5)}

    points = {"feed": fractions(FEED), "solvent": fractions(SOLVENT), "R1": base["R1"], "E1": base["E1"], "R5": base["RN"], "E5": base["EN"], "MIBK": {"methylIsobutylKetone": 1.0}, "water": {"water": 1.0}}
    for r in RATIOS:
        if r != 2.0:
            points["R1at%d" % (10 * r)], points["E1at%d" % (10 * r)] = by_ratio[r]["R1"], by_ratio[r]["E1"]
    liq = liquids(bench, base["names"], 298.15, points)
    tliq = liquids(bench, tol[5]["names"], 293.15, {"feed": fractions(tFeed), "R1": tol[5]["R1"], "E1": tol[5]["E1"], "water": {"water": 1.0}, "toluene": {"toluene": 1.0}}, tension=("water", "toluene"))

    def volume(kg, rho):
        return kg / rho

    kg = {"feed": sum(v * MW[c] for c, v in FEED.items()), "solvent": sum(v * MW[c] for c, v in SOLVENT.items())}
    kgE, wE = mass(base["k"]["F_extract"], base["E1"])
    kgR, wR = mass(base["k"]["F_raffinate"], base["RN"])
    streams = {}
    for name, m, at, w in (("feed", kg["feed"], "feed", mass(1, fractions(FEED))[1]), ("solvent", kg["solvent"], "solvent", mass(1, fractions(SOLVENT))[1]), ("extract", kgE, "E1", wE), ("raffinate", kgR, "R5", wR)):
        streams[name] = {"kg": r6(m), "rho": liq[at]["rho"], "mu": liq[at]["mu"], "m3": r6(volume(m, liq[at]["rho"])), "w": {c: r4(v) for c, v in w.items()}}

    Qf = streams["feed"]["m3"]
    solvent = []
    for r in RATIOS:
        c, tag = by_ratio[r], "" if r == 2.0 else "at%d" % (10 * r)
        m, _ = mass(c["k"]["F_extract"], c["E1"])
        R1, E1 = liq["R1" + tag], liq["E1" + tag]
        solvent.append({"ratio": r, "recovery": r6(c["k"]["soluteRecovery"]), "extract": r6(c["k"]["F_extract"]), "raffinate": r6(c["k"]["F_raffinate"]), "extractKg": r6(m), "extractM3": r6(m / E1["rho"]),
                        "rhoWater": R1["rho"], "rhoSolvent": E1["rho"], "difference": r4(R1["rho"] - E1["rho"]), "design": design(m / E1["rho"], Qf)})

    top = {"rho": liq["R1"]["rho"], "mu": liq["R1"]["mu"], "drho": r4(liq["R1"]["rho"] - liq["E1"]["rho"])}
    Qd = streams["extract"]["m3"]
    choice = {"solvent": design(Qd, Qf), "water": design(Qf, Qd)}
    fine = [0.03, 0.04, 0.05, 0.07, 0.1, 0.14, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0, 1.4, 2.0, 2.5, 3.0]

    tE, twE = mass(tol[5]["k"]["F_extract"], tol[5]["E1"])
    tpair = {"rho": tliq["R1"]["rho"], "mu": tliq["R1"]["mu"], "drho": r4(tliq["R1"]["rho"] - tliq["E1"]["rho"])}
    tQd, tQc = tE / tliq["E1"]["rho"], 10000 / tliq["feed"]["rho"]
    return {
        "_comment": "RECORDED by bin/curate/c218_extractor_rows.py: native runs of the extractor and of property points, ten measured runs from an open paper, "
                    "and the arithmetic of the vessel (the page's, not the engine's). Do not edit.",
        "case": CASE.name, "cascade": [row(N, runs[N]) for N in runs], "stop": stops(bench), "streams": streams,
        "ends": {k: liq[k] for k in ("R1", "E1", "R5", "E5", "MIBK", "water")}, "solvent": solvent,
        "hets": {"value": r4(tall["k"]["hets_m"]), "height": r4(tall["k"]["height_m"])},
        "pair": top, "drops": drop_rows(top, DROPS), "dropCurve": drop_rows(top, fine), "rise": RISE,
        "flood": curves((("0.2", 0.2), ("solvent", Qf / Qd), ("1", 1.0), ("water", Qd / Qf), ("5", 5.0))), "design": choice, "measured": measured(),
        "toluene": {"recovery": {str(N): r6(tol[N]["k"]["soluteRecovery"]) for N in tol}, "sweeps": {str(N): int(tol[N]["k"]["iterations"]) for N in tol}, "liquids": tliq, "pair": tpair, "extractKg": r6(tE), "drop": drop_rows(tpair, (2.0,))[0], "design": design(tQd, tQc)},
        "tension": [{"name": n, "heavy": a, "light": b, "sigma": s, "length": r4(1e3 * math.sqrt(s / 1e3 / ((a - b) * G)))} for n, a, b, s in TENSION],
        "readHets": [{"name": n, "low": r4(a), "high": r4(b), "own": own} for n, a, b, own in HETS],
        "tests": [test_row(q, kg["feed"] + kg["solvent"]) for q in TESTS], "efficiency": EFFICIENCY,
    }


def text_of(table):
    text = json.dumps(table, indent=1, ensure_ascii=False)
    text = re.sub(r"\[([^\[\]{}]*)\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)).strip() + "]", text)
    return re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text) + "\n"


def main(argv):
    bench = Bench()
    try:
        text = text_of(build(bench))
    finally:
        bench.close()
    if "--check" in argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c218_extractor_rows: STALE %s; run bin/curate/c218_extractor_rows.py" % OUT.relative_to(ROOT))
            return 1
        print("c218_extractor_rows --check: every row the same (%d runs)" % bench.runs)
        return 0
    OUT.write_text(text)
    print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, bench.runs))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
