#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1065_reactive_rows -- writes gui/src/ui/methods/reactiveAbsorptionTable.json from native runs.

The chapter `reactive-absorption` (BACKLOG C1065) reads here every number that the
engine gives it.  Every run is a copy of a shipped case with a few words changed:

  runs       one tower, packedAbsorber05_CO2_NaOH_reactive (0.3 m of 25 mm Pall
             rings, 10 kmol/h of gas, 0.5 kg/s of liquid, 298.15 K), with another
             height, strength of the caustic, flow of liquid or CO2 content of the
             gas, with the reaction in the film (`reactiveFilm`) and without it
             (`speciatedBulk`); the water wash runs on the package of
             packedAbsorber01, because the reactive package has no interface for a
             liquid without NaOH.  The carbonate is 1 % of the sodium throughout
  measured   the twelve shipped cases packedAbsorber06_tontiwachwuthikul_T01..T12,
             as shipped, with the measured recovery that their README states
  bounds     T1, T4, T9 and T10 with the bed height scaled (in this model the same
             as the effective area scaled, pressure drop apart) and T1 with the
             rate constant at the two ends of the scatter of its own record
  filmBench  the linear film (choupoProps, operation reactiveFilm) on the numbers
             of the top cell of the shipped tower
  regimes    another tower, packedAbsorber08_liquid_reaction (BACKLOG C677): one gas
             that reacts by a first-order law in the liquid, `locus liquid;` (the
             film and the bulk) and `locus bulk;` (the film taken as inert), over a
             rate constant that is ILLUSTRATIVE, and once without the reaction
  amine      a tower washed with 30 wt % monoethanolamine: the package of
             props/electrolyte/mea01_austgen1989 with nitrogen and a transport
             block added; no such case is shipped

`base` also keeps the profile inside the film of its top cell, as filmProfile.csv
prints it: depth over thickness, free CO2 and hydroxide.  For the figure of three
films (BACKLOG C1096) the runs of FILM_BOTTOM keep the same profile of their last
cell, where the gas enters (`filmBottom`), and water-3 and bulk-3 keep the flux per
square meter of that cell (`bottom`), the water with its two mole fractions and its
coefficient on mole fractions.

A run that the engine refuses is a row with the numbers of its message.  A
profile keeps at most 21 cells.  Each cell carries what profile.csv prints and
six numbers derived here, because the engine does not print them:
  k_L  = D a_e Da_b / (h_L Ha^2)        from the definitions of Ha and Da_b
  c_OH = Ha^2 k_L^2 / (D k_f)           from Ha = sqrt(k_f c_OH D) / k_L
  c_I  = J_0 / (E k_L)                  CO2 at the interface, the bulk being free of it
  E_i  = 1 + D_OH c_OH / (2 D c_I)      film theory, an estimate beside the solved film
  share = (y - y_I) / y                 of the drop in the gas film, y the mean of the cell
  D    the CO2 diffusivity that the run prints; D_OH from its record, moved alike

  python3 bin/curate/c1065_reactive_rows.py            write the table (all runs, about 20 min)
  python3 bin/curate/c1065_reactive_rows.py --check    re-run a sample of fifteen runs and
                                                       hold the table to them (1e-4 relative)
  python3 bin/curate/c1065_reactive_rows.py --check --full    re-run everything
  python3 bin/curate/c1065_reactive_rows.py --only base,m-2   re-run the towers named and write their rows,
                                                       for a field added to a few of them

At most three engine processes run at a time.  Binaries: this tree's if built, else
those of CHOUPO_BIN (default: the primary checkout).  CHOUPO_HOME is this tree.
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
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TUT = ROOT / "tutorials/steady/absorption"
STD = ROOT / "data/standards"
CASE = TUT / "packedAbsorber05_CO2_NaOH_reactive"
WATER = TUT / "packedAbsorber01_CO2_N2_water_isothermal"
BENCH = ROOT / "tutorials/props/reactor/reactiveFilm01_testB"
LIQUID = TUT / "packedAbsorber08_liquid_reaction"
AMINE = ROOT / "tutorials/props/electrolyte/mea01_austgen1989"
OUT = ROOT / "gui/src/ui/methods/reactiveAbsorptionTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
R = 8.314462618
M_WATER = 0.0180153
WASH = 99.92                    # kmol/h of water in the shipped case
SKIP = shutil.ignore_patterns("reports", "converged", "expected", "log.txt")
CHECK_TOL = 1e-4
WORKERS = 3


def r5(v):
    return float("%.5g" % v)


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def one(pattern, text, what):
    m = re.search(pattern, text)
    if not m:
        sys.exit("c1065: %s not found" % what)
    return m


def swap(pattern, new, text):
    out, n = re.subn(pattern, lambda _: new, text)
    if n != 1:
        sys.exit("c1065: `%s` found %d times in a flowsheetDict" % (pattern, n))
    return out


# ---- the kinetics record -----------------------------------------------------------------------------

REC = (STD / "assets/PohoreckiMoniuk1988-CO2-OH.dat").read_text()
K_A = float(one(r"\nA\s+([\d.]+);", REC, "A of the kinetics record").group(1))
K_B = float(one(r"\nB\s+([\d.]+);", REC, "B of the kinetics record").group(1))
K_b = {ion: float(one(r"\n    %s\s+(-?[\d.]+);" % ion, REC, "b of " + ion).group(1)) for ion in ("K", "Na", "Li", "OH", "CO3", "Br", "Cl", "NO3", "SO4")}
D_OH_25 = float(one(r"D0 \{ value ([\d.eE+-]+);", (STD / "species/OH.dat").read_text(), "D0 of OH-").group(1))


# ---- one run -------------------------------------------------------------------------------------------

def stream(path, flows, phase, t="298.15"):
    path.write_text("componentMolarFlows\n{\n%s}\nphase %s;\nT %s K;\nP 101325 Pa;\n" % ("".join("    %s %.10g kmol/h;\n" % f for f in flows), phase, t))


def tower(m=0.5, Z=3.0, seg=None, y=0.01, wash=WASH, film=True):
    """The shipped tower with another strength (mol/kg), height, gas or liquid."""
    def prepare(d):
        shutil.copytree(CASE, d, ignore=SKIP)
        gas = [("CO2", 10 * y), ("N2", 10 * (1 - y))]
        salt = m * wash * M_WATER
        liquid = [("water", wash)] + ([("NaOH", salt), ("CO2", 0.01 * salt)] if m else [])
        if y != 0.01:                       # at the shipped values the shipped files stay as they are
            stream(d / "0/gasIn", gas, "gas")
        if (m, wash) != (0.5, WASH):
            stream(d / "0/liquidIn", liquid, "liquid")
        p = d / "system/flowsheetDict"
        text = p.read_text()
        text = swap(r"height\s+3\.0 m;", "height %g m;" % Z, text)
        text = swap(r"segments\s+40;", "segments %d;" % (seg or max(40, 2 * math.ceil(Z / 3 * 20))), text)
        if m and not film:
            text = swap(r"kinetics\s+\{[^\n]*\n", "\n", swap(r"interface\s+reactiveFilm;", "interface speciatedBulk;", text))
        if not m:
            text = swap(r"kinetics\s+\{[^\n]*\n", "\n", swap(r"interface\s+reactiveFilm;[^\n]*\n", "\n", text))
            shutil.rmtree(d / "constant")
            shutil.copytree(WATER / "constant", d / "constant")
            stream(d / "0/gasOut", gas, "gas")
            stream(d / "0/liquidOut", liquid, "liquid")
        p.write_text(text)
    return prepare


def shipped(tag, height=1.0, dlog=0.0):
    def prepare(d):
        shutil.copytree(TUT / ("packedAbsorber06_tontiwachwuthikul_" + tag), d, ignore=SKIP)
        p = d / "system/flowsheetDict"
        text = p.read_text()
        if height != 1.0:
            z = float(one(r"height\s+([\d.]+) m;", text, "height").group(1))
            text = swap(r"height\s+[\d.]+ m;", "height %.6g m;" % (z * height), text)
        if dlog:
            words = " ".join("%s %g;" % kv for kv in K_b.items())
            text = swap(r"kinetics\s+\{[^\n]*\n", "kinetics { model PohoreckiMoniuk1988; A %.4f; B %g; b { %s HCO3 0.0; } }\n" % (K_A + dlog, K_B, words), text)
        p.write_text(text)
    return prepare


def amine(d):
    """30 wt % MEA, loading 0.2, 3 % CO2, 313.15 K: assembled from shipped records; the transport block is the shipped
    tower's with an amine diffusivity of 1e-9 m2/s declared here."""
    shutil.copytree(CASE, d, ignore=SKIP)
    shutil.rmtree(d / "constant")
    c = d / "constant"
    shutil.copytree(AMINE / "constant", c)
    (c / "assets").mkdir()
    for src, dst in (("assets/Aboudheir2003-CO2-MEA.dat", "assets"), ("assets/PallRing-metal-25.dat", "assets"), ("components/N2.dat", "components"), ("species/N2.dat", "species"), ("chemistry/N2-dissolution.dat", "chemistry")):
        shutil.copy(STD / src, c / dst)
    base = (CASE / "constant/thermoPhysPropDict").read_text()
    tail = swap(r"box \{ T \(288\.15 308\.15\); \}", "box { T (288.15 328.15); }", base[base.index("approximations\n{"):])
    extra = ("{ solute monoethanolamine; solvent water; kind infiniteDilution; value 1.0e-09 m2/s; T 313.15 K; box { T (288.15 328.15); } "
             "reason \"declared value of this assembly\"; source \"declared\"; }\n")
    first = tail.index("solute CO2;")
    end = first + re.search(r"\n\s*\);", tail[first:]).start()
    p = c / "thermoPhysPropDict"
    text = swap(r"components\s+\( monoethanolamine  CO2  water \);", "components ( monoethanolamine  CO2  N2  water );", p.read_text())
    text = swap(r"volatiles \( CO2  water  monoethanolamine \);", "volatiles ( CO2  N2  water  monoethanolamine );", text)
    p.write_text(text.rstrip() + "\n\n" + tail[:end] + "\n" + extra + tail[end:])
    liquid, gas = [("water", 50), ("monoethanolamine", 6.32), ("CO2", 1.264)], [("CO2", 0.3), ("N2", 9.7)]
    for name in ("gasIn", "gasOut"):
        stream(d / "0" / name, gas, "gas", "313.15")
    for name in ("liquidIn", "liquidOut"):
        stream(d / "0" / name, liquid, "liquid", "313.15")
    f = d / "system/flowsheetDict"
    f.write_text(swap(r"segments\s+40;", "segments 20;", swap(r"kinetics\s+\{[^\n]*\n", "kinetics { record Aboudheir2003-CO2-MEA; }\n", f.read_text())))


def solve(job):
    name, prepare = job
    tmp = Path(tempfile.mkdtemp(prefix="c1065_"))
    try:
        d = tmp / "case"
        prepare(d)
        p = subprocess.run([str(binary("choupoSolve")), str(d)], env=ENV, capture_output=True, text=True)
        log = p.stdout + p.stderr
        print("  %s: exit %d" % (name, p.returncode), file=sys.stderr, flush=True)
        if p.returncode != 0:
            return name, refusal(name, log)
        k = json.loads(log[log.index(BEGIN) + len(BEGIN):log.index(END)])["kpis"]["scrubber"]
        with open(d / "reports/unitOperations/scrubber/profile.csv") as f:
            rows = [{a: float(b) for a, b in r.items() if b not in ("", None)} for r in csv.DictReader(f)]
        with open(d / "reports/streams/streamTable.csv") as f:
            streams = {r["stream"]: r for r in csv.DictReader(f)}
        out = row(name, log, k, rows, streams)
        if name in FILM_BOTTOM:
            with open(d / "reports/unitOperations/scrubber/filmProfile.csv") as f:
                printed = list(csv.DictReader(f))
            inside = lambda z: [r for r in printed if float(r["z_m"]) == z]
            curve = lambda film: [{"s": r5(float(r["s_over_delta"])), "CO2": r5(float(r["c_CO2aq_mol_m3"])), "OH": r5(float(r["c_OH_mol_m3"]))} for r in film]
            out["filmBottom"] = curve(inside(rows[-1]["z_m"]))
        if name in ("water-3", "bulk-3"):
            last, cell = rows[-1], math.pi * 0.3 ** 2 / 4 * 3.0 / len(rows)      # the tower is 0.3 m wide and 3 m high
            out["bottom"] = {"J": r5(-1000 * last["W_CO2_kmol_s"] / (last["ae_CO2"] * cell))}
            if name == "water-3":
                out["bottom"].update(kx=r5(1000 * last["kx_CO2"]), xI=r7(last["xI_CO2"]), x=r7(last["x_CO2"]))
        if name == "base":
            film = inside(rows[0]["z_m"])
            out["film"] = curve(film)
            out["filmThickness"] = r5(float(film[-1]["s_m"]) / float(film[-1]["s_over_delta"]))
        return name, out
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def regime(kx, locus="liquid"):
    """The bed of packedAbsorber08 with another rate constant; kx None takes the reaction out."""
    def prepare(d):
        shutil.copytree(LIQUID, d, ignore=SKIP)
        p = d / "system/flowsheetDict"
        text = p.read_text()
        if kx is None:
            i = text.index("            reaction\n            {")
            text = text[:i] + text[text.index("\n            }\n", i) + len("\n            }\n"):]
        else:
            text = swap(r"locus      liquid;", "locus      %s;" % locus, swap(r"kx     600   kmol/m3/s;", "kx     %.6g   kmol/m3/s;" % kx, text))
            if kx > 5000:                         # a fast reaction needs thinner cells: with 40 the run at 600000 is refused for its own error estimate
                text = swap(r"segments   40;", "segments   80;", text)
        p.write_text(text)
    return prepare


def solve_regime(job):
    """One bed with a reacting liquid.  Per cell: depth, Ha and what reacts in one meter of bed in the film and in the bulk, mol/(m s)."""
    name, prepare = job
    tmp = Path(tempfile.mkdtemp(prefix="c1065_"))
    try:
        d = tmp / "case"
        prepare(d)
        p = subprocess.run([str(binary("choupoSolve")), str(d)], env=ENV, capture_output=True, text=True)
        log = p.stdout + p.stderr
        print("  %s: exit %d" % (name, p.returncode), file=sys.stderr, flush=True)
        if p.returncode != 0:
            err = one(r"\nERROR: ([^\n]*)", log, "the message of " + name).group(1)
            sys.exit("c1065: %s stopped with a message this recorder does not know: %s" % (name, err))
        k = json.loads(log[log.index(BEGIN) + len(BEGIN):log.index(END)])["kpis"]["absorber"]
        with open(d / "reports/unitOperations/absorber/profile.csv") as f:
            rows = [{a: float(b) for a, b in r.items() if b not in ("", None)} for r in csv.DictReader(f)]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    s = "methylAcetate"
    out = {"recovery": r7(100 * k["recovery_" + s]), "liquidShare": r5(k["liquidResistanceShare_" + s]), "Tmax": r5(k["T_liquid_max_K"]), "absorbed": r7(1000 * k["absorbed_" + s + "_kmol_s"])}
    if "Ha" in rows[0]:
        out.update(Ha=r5(sum(r["Ha"] for r in rows) / len(rows)), kPrime=r5(rows[len(rows) // 2]["kPrime_1_s"]))
    if "filmConsumed_%s_kmol_s" % s not in rows[0]:
        return name, out
    dz = rows[1]["z_m"] - rows[0]["z_m"]
    out.update(film=r7(1000 * k["filmConsumed_%s_kmol_s" % s]), bulk=r7(1000 * k["bulkConsumed_%s_kmol_s" % s]), filmVolume=r5(k["filmShare_max"]), error=r5(k["discretisationError"]))
    out["cells"] = [{"z": r5(r["z_m"]), "film": r5(1000 * r["filmConsumed_%s_kmol_s" % s] / dz), "bulk": r5(1000 * r["bulkConsumed_%s_kmol_s" % s] / dz)} for r in rows]
    if name == "liquid-600":
        i = len(rows) // 2
        r, above = rows[i], rows[i - 1]
        cL = 600 / r["kPrime_1_s"]                       # k' = kx / c_L, the law of the case
        kL = r["kx_" + s] / cL
        delta = r["filmShare"] * r["holdup"] / r["ae_" + s]   # the share of the film in the liquid is a_e delta / h_L
        out["cell"] = {"z": r5(r["z_m"]), "Ha": r7(r["Ha"]), "kPrime": r7(r["kPrime_1_s"]), "cL": r7(cL), "kL": r7(kL), "delta": r7(delta), "D": r7(delta * kL), "ae": r7(r["ae_" + s]), "holdup": r7(r["holdup"]),
                       "xI": r7(r["xI_" + s]), "x": r7((r["x_" + s] + above["x_" + s]) / 2), "N0": r7(1e6 * r["N0_%s_kmol_m2_s" % s]), "Nd": r7(1e6 * r["Ndelta_%s_kmol_m2_s" % s]),
                       "film": r7(1e6 * r["filmConsumed_%s_kmol_s" % s]), "bulk": r7(1e6 * r["bulkConsumed_%s_kmol_s" % s]), "area": r7(r["ae_" + s] * dz * math.pi * 0.6 ** 2 / 4)}
    return name, out


def refusal(name, log):
    err = one(r"\nERROR: ([^\n]*)", log, "the message of " + name).group(1)
    m = re.search(r"refused at cell (\d+) of (\d+) \(z = ([\d.]+) m\): Ha = ([\d.]+) < 3 AND Da_b = .*? = ([\d.]+) < 10", err)
    if m:
        return {"stopped": "slow", "cell": int(m.group(1)), "of": int(m.group(2)), "z": r5(float(m.group(3))), "Ha": r5(float(m.group(4))), "Da": r5(float(m.group(5)))}
    m = re.search(r"the column's transfer is not the film's: .* after (\d+) outer passes", err)
    if m:
        return {"stopped": "passes", "passes": int(m.group(1))}
    sys.exit("c1065: %s stopped with a message this recorder does not know: %s" % (name, err))


def row(name, log, k, rows, streams):
    out = {"recovery": r7(100 * k["recovery_CO2"]), "Nog": r5(k["N_OG_CO2"]), "Hog": r5(k["H_OG_CO2_m"])}
    y_in = float(streams["gasIn"]["x_CO2"])
    y = [r["y_CO2"] for r in rows] + [y_in]
    mean = [(a + b) / 2 for a, b in zip(y, y[1:])]
    out["yIn"], out["ae"] = r5(y_in), r5(rows[0]["ae_CO2"])
    share = [(q - r["yI_CO2"]) / q for q, r in zip(mean, rows)]
    j = [-r["W_CO2_kmol_s"] for r in rows]
    if "Ha" not in rows[0]:
        out["gasShare"] = r5(share[0])
        if "m_free_CO2_mol_kg" in rows[0]:
            return out
        out.update(slope=r5(rows[-1]["m_CO2"]), xOut=r5(rows[-1]["x_CO2"]), L=r7(rows[-1]["liquidFlow_kmol_s"]), V=r7(rows[-1]["gasFlow_kmol_s"]))
        return out
    m = re.findall(r"declared D of CO2 in water: ([\d.e+-]+) m2/s[^\n]*?(?:-> ([\d.e+-]+) m2/s)", log)
    d = float(m[0][1]) if m else 1.925e-9
    d_oh = D_OH_25 * d / 1.925e-9
    cells = []
    for i, r in enumerate(rows):
        Ha, E, J = r["Ha"], r["E_CO2"], r["J0_CO2_mol_m2_s"]
        kL = d * r["ae_CO2"] * r["Da_b"] / (r["holdup"] * Ha * Ha)
        c = {"z": r["z_m"], "y": r["y_CO2"], "yI": r["yI_CO2"], "share": share[i], "pH": r["pH_bulk"], "E": E, "Ha": Ha, "Da": r["Da_b"], "J": J, "kL": kL}
        if "kf_m3_mol_s" in r and name != "amine":
            c["kf"] = r["kf_m3_mol_s"]
            c["cOH"] = Ha * Ha * kL * kL / d / r["kf_m3_mol_s"]
            c["cI"] = J / (E * kL)
            c["Ei"] = 1 + d_oh * c["cOH"] / (2 * d * c["cI"])
        cells.append({a: r5(b) for a, b in c.items()})
    out.update(D=r5(d), gasShareMean=r5(sum(a * b for a, b in zip(share, j)) / sum(j)), Emin=r5(min(r["E_CO2"] for r in rows)), Emax=r5(max(r["E_CO2"] for r in rows)),
               HaMin=r5(min(r["Ha"] for r in rows)), HaMax=r5(max(r["Ha"] for r in rows)), DaMin=r5(min(r["Da_b"] for r in rows)))
    if name == "base":
        first = rows[0]
        names = {"CO3": "n_CO3_kmol_per_h", "HCO3": "n_HCO3_kmol_per_h", "OH": "n_OH_kmol_per_h"}
        out["ledger"] = {"gas": r7(k["recovery_CO2"] * float(streams["gasIn"]["F_kmol_per_h"]) * y_in),
                         **{a: [float(streams[s][b]) for s in ("liquidIn", "liquidOut")] for a, b in names.items()}}
        out["top"] = {"ky": r7(1000 * first["ky_CO2"]), "P": r7(first["P_Pa"]), "holdup": r5(first["holdup"]), "y": r7(mean[0]), "yI": r7(first["yI_CO2"]), "J": r7(first["J0_CO2_mol_m2_s"]),
                      "V": r7(first["gasFlow_kmol_s"]), "pStar": r5(first["pStar_CO2_Pa"]), "mFree": r5(first["m_free_CO2_mol_kg"])}
    if "m_free_CO2_mol_kg" in rows[0]:
        out["henry"] = r5(rows[0]["pStar_CO2_Pa"] / rows[0]["m_free_CO2_mol_kg"])
    n = len(cells)
    keep = sorted({round(i * (n - 1) / min(20, n - 1)) for i in range(min(20, n - 1) + 1)})
    out["cells"] = [cells[i] for i in keep]
    return out


def film_bench(base):
    """The linear film of choupoProps on the top cell: a second route to E and to the flux."""
    t, c = base["top"], base["cells"][0]
    RT = R * 298.15
    kG = t["ky"] * RT / t["P"] / (1 - t["y"])
    knobs = {"D_A": base["D"], "kL": c["kL"], "kG": kG, "kprime": c["kf"] * c["cOH"], "mc": t["yI"] * t["P"] / c["cI"] / RT, "CGb": t["y"] * t["P"] / RT, "Cb": 0}
    tmp = Path(tempfile.mkdtemp(prefix="c1065_"))
    try:
        d = tmp / "bench"
        shutil.copytree(BENCH, d, ignore=SKIP)
        (d / "system/propsDict").write_text("operations\n(\n    { name tower; type reactiveFilm; %s }\n);\n" % " ".join("%s %.9g;" % kv for kv in knobs.items()))
        p = subprocess.run([str(binary("choupoProps"))], cwd=d, env=ENV, capture_output=True, text=True)
        if p.returncode != 0:
            sys.exit("the linear film failed: " + (p.stdout + p.stderr)[-500:])
        g = json.loads(p.stdout[p.stdout.index(BEGIN) + len(BEGIN):p.stdout.index(END)])["operationResults"][0]["diagnostics"]
        return {"kprime": r5(knobs["kprime"]), "mc": r5(knobs["mc"]), "kG": r5(kG), "Ha": r5(g["Ha"]), "E": r5(g["E"]), "J": r5(g["J0"]), "cI": r5(g["CI"])}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ---- the list of runs -----------------------------------------------------------------------------------

FILM_BOTTOM = ("m-0.1", "base", "m-2")
STRENGTHS = [0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.2, 1, 2, 4]
TAGS = ["T%02d" % i for i in range(1, 13)]
SCATTER = 0.233                 # the largest |log10 ratio| of the record's own Table 5 rows, printed by every run; checked below


def scatter():
    """The same number by hand: eqs 33 and 34 on the 26 measured rows of the record."""
    worst = 0.0
    for k, ions in re.findall(r"\{ k ([\d.e+]+); ions \{ ([^}]*) \} \}", REC):
        strength = sum(K_b[i] * float(c) * (4 if i in ("CO3", "SO4") else 1) / 2 for i, c in re.findall(r"(\w+) ([\d.]+);", ions))
        worst = max(worst, abs(K_A - K_B / 293.15 + strength - math.log10(float(k))))
    return worst


def jobs():
    t = {"base": tower(), "water-3": tower(m=0), "water-12": tower(m=0, Z=12), "bulk-3": tower(film=False), "bulk-6": tower(Z=6, film=False), "bulk-12": tower(Z=12, film=False)}
    t.update({"half-%d" % z: tower(Z=z) for z in (1, 6, 12, 24)})
    t.update({"two-6": tower(m=2, Z=6), "two-12": tower(m=2, Z=12), "one-6": tower(m=1, Z=6), "grid-80": tower(seg=80)})
    t.update({"m-%g" % m: tower(m=m) for m in STRENGTHS})
    t.update({"wash-%g" % x: tower(wash=x * WASH) for x in (0.25, 0.5, 2)})
    t.update({"rich-10-0.5": tower(y=0.1), "rich-10-bulk": tower(y=0.1, film=False), "rich-10-2": tower(y=0.1, m=2), "rich-20-0.5": tower(y=0.2), "rich-5-0.2": tower(y=0.05, m=0.2)})
    t.update({tag: shipped(tag) for tag in TAGS})
    t.update({"%s-height-%g" % (tag, h): shipped(tag, height=h) for tag, hs in (("T01", (0.8, 0.6, 0.5, 0.4)), ("T04", (0.6, 0.5)), ("T09", (0.6, 0.5)), ("T10", (0.6, 0.5))) for h in hs})
    t.update({"T01-slow": shipped("T01", dlog=-SCATTER), "T01-fast": shipped("T01", dlog=SCATTER)})
    t["amine"] = amine
    return t


REGIME_KX = [0.06, 0.6, 6, 20, 60, 200, 600, 2000, 6000, 20000, 60000, 600000]


def regime_jobs():
    t = {"none": regime(None)}
    t.update({"liquid-%g" % kx if kx < 1e5 else "liquid-%d" % kx: regime(kx) for kx in REGIME_KX})
    # 40 and 300 are two more points of the film taken as inert: from 60 to 200 the solver found no result until C1086
    t.update({"bulk-%g" % kx if kx < 1e5 else "bulk-%d" % kx: regime(kx, "bulk") for kx in sorted(REGIME_KX + [40, 300])})
    return t


REGIME_SAMPLE = ["none", "liquid-6", "liquid-600", "bulk-600", "liquid-60000"]
SAMPLE = ["base", "water-3", "bulk-3", "m-0.001", "m-0.01", "m-4", "rich-20-0.5", "rich-10-0.5", "T02", "T12"]


def readme_rows():
    """What the READMEs of the twelve cases quote of the paper's Table 1; the paper itself is not read here."""
    text, out = (TUT / "packedAbsorber06_tontiwachwuthikul_T01/README.md").read_text(), {}
    for tag in TAGS:
        c = [q.strip() for q in one(r"\n\| T%d \|([^\n]*)\|" % int(tag[1:]), text, "row %s of the README" % tag).group(1).split("|")]
        out[tag] = {"wash": float(c[0]), "t": float(c[1]), "naoh": float(c[2].split()[0]), "measured": float(c[3].split()[0]), "closure": float(c[4])}
    return out


def record(names):
    todo = jobs()
    with ThreadPoolExecutor(WORKERS) as pool:
        return dict(pool.map(solve, [(n, todo[n]) for n in names]))


def record_regimes(names):
    todo = regime_jobs()
    with ThreadPoolExecutor(WORKERS) as pool:
        return dict(pool.map(solve_regime, [(n, todo[n]) for n in names]))


def close(a, b, where, bad):
    if isinstance(a, dict) and isinstance(b, dict) and a.keys() == b.keys():
        for k in a:
            close(a[k], b[k], "%s.%s" % (where, k), bad)
    elif isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        for i, (p, q) in enumerate(zip(a, b)):
            close(p, q, "%s[%d]" % (where, i), bad)
    elif isinstance(a, float) or isinstance(b, float):
        if not (isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) <= CHECK_TOL * max(abs(a), abs(b))):
            bad.append("%s: table %s, run %s" % (where, a, b))
    elif a != b:
        bad.append("%s: table %s, run %s" % (where, str(a)[:80], str(b)[:80]))


def statics():
    s = scatter()
    if abs(s - SCATTER) > 0.0005:
        sys.exit("c1065: the scatter of the kinetics record is %.4f, not %.3f" % (s, SCATTER))
    return {"law": {"A": K_A, "B": K_B, "bNa": K_b["Na"], "bOH": K_b["OH"], "bCO3": K_b["CO3"], "scatter": SCATTER}, "DOH": D_OH_25, "paper": readme_rows()}


def main(argv):
    names = list(jobs())
    if "--check" in argv:
        if not OUT.exists():
            print("c1065_reactive_rows: no table; run bin/curate/c1065_reactive_rows.py")
            return 1
        have, bad = json.loads(OUT.read_text()), []
        if sorted(have["runs"]) != sorted(names):
            bad.append("the list of runs differs")
        for k, v in statics().items():
            close(have[k], v, k, bad)
        got = record(names if "--full" in argv else SAMPLE)
        for n, v in got.items():
            close(have["runs"].get(n), v, n, bad)
        if sorted(have["regimes"]) != sorted(regime_jobs()):
            bad.append("the list of regimes differs")
        for n, v in record_regimes(list(regime_jobs()) if "--full" in argv else REGIME_SAMPLE).items():
            close(have["regimes"].get(n), v, "regimes." + n, bad)
        close(have["filmBench"], film_bench(got["base"]), "filmBench", bad)
        for b in bad[:20]:
            print("c1065_reactive_rows:", b)
        if bad:
            print("c1065_reactive_rows: %s is stale; run bin/curate/c1065_reactive_rows.py" % OUT.relative_to(ROOT))
        return 1 if bad else 0
    if "--only" in argv:
        table = json.loads(OUT.read_text())
        table["runs"].update(record(argv[argv.index("--only") + 1].split(",")))
        return write(table)
    regimes = record_regimes(list(regime_jobs()))
    runs = record(names)
    return write({"_comment": "RECORDED native runs by bin/curate/c1065_reactive_rows.py; --check re-runs a sample. Do not edit.", **statics(), "filmBench": film_bench(runs["base"]), "runs": runs, "regimes": regimes})


def write(table):
    text = json.dumps(table, indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    text = re.sub(r"\[\s+([^{}\[\]]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
