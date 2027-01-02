#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1088_kinetic_rows -- writes gui/src/ui/methods/kineticTheoryTable.json from native runs.

The chapter `kinetic-theory` (BACKLOG C1088) reads here every number that the
ENGINE gives it, and the reference values it is set beside.  The numbers
of the moving schemes are another table, by another recorder: they come from a
simulation of discs, not from the engine.

SEVEN GASES (He H2 CH4 N2 O2 Ar CO2), on a scratch case made of the case-local
records of two shipped cases (six of transport02_chapman_enskog, helium of
transport03_dilute_gases_25C; Svehla's force constants on each), one
`transportBench` per state, which prices every gas by every registered model:

  mu        Chapman-Enskog and Chung, 250 to 1000 K, 1 bar
  kappa     Eucken and modified Eucken, both on the Chapman-Enskog viscosity
  cpOverR   Cp_ig of each pure gas over R (`propertyPoint`)
  exponent  ln(mu2/mu1) / ln(T2/T1) between 273.15 and 323.15 K, computed here from
            two engine viscosities
  pressure  N2 at 300 K and 0.01, 1 and 100 bar, and whether the run at 100 bar
            says anything that the run at 1 bar does not
  mixture   H2 + N2 and He + Ar at 300 K, eleven compositions (Wilke, Wassiljewa)

  collision RECORDER ARITHMETIC, not engine output: T* = T/(eps/k), Omega(2,2)* and the
            hard-sphere viscosity (Omega = 1) at 300 K, and Omega over T* for a curve.
            The coefficients of the fit and the constant of the formula are READ from
            NeufeldOmega.H and ChapmanEnskog.cpp, and hard sphere / Omega must return the
            engine's viscosity of every gas to 1e-6, or this recorder stops

EIGHT GASES AT 25 C, on transport03_dilute_gases_25C as shipped:

  at25C     both models beside the reference values of Berg and Moldover (2012), with the
            deviations; held here to the self-recorded rows of the golden.  The
            Chapman-Enskog column is FIT-CONSISTENCY (the constants were fitted to
            viscosities), and helium's reference value is calculated, not measured

HELIUM, ARGON AND THREE MIXTURES, on the records of transport03:

  heliumArgon  viscosity and conductivity at the tabulated temperatures of Kestin et
            al. (1984), 300 to 973.15 K, beside the tables, with the deviations

  polar     water at 300 K by both models, transport02_chapman_enskog as shipped

  records   sigma, eps/k, M, Tc, Pc, omega and the origin of the force constants,
            read from the records that the runs read

The reference values are read from constant/experiments/ of transport03; the `anchor`
rows of its golden are held here to the same files.

  python3 bin/curate/c1088_kinetic_rows.py            write the table (about a second)
  python3 bin/curate/c1088_kinetic_rows.py --check    run everything again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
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
CASES = ROOT / "tutorials/props/transport"
FITTED = CASES / "transport02_chapman_enskog"          # seven records with Svehla's constants, nothing measured
REFERENCE = CASES / "transport03_dilute_gases_25C"      # eight gases beside reference values
OUT = ROOT / "gui/src/ui/methods/kineticTheoryTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

R = 8.314462618
BAR = 1e5
GASES = ("He", "H2", "CH4", "N2", "O2", "Ar", "CO2")
TEMPERATURES = (250, 300, 400, 500, 600, 800, 1000)
T_MID, T_EXPONENT = 300, (273.15, 323.15)
PRESSURES = (1e3, 1e5, 1e7)
T_CURVE = (0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 15, 20, 30, 50, 70, 100)
PAIRS = (("H2", "N2"), ("He", "Ar"))
FRACTIONS = tuple(i / 10 for i in range(11))
MU, KAPPA = ("ChapmanEnskog", "Chung"), ("Eucken", "modifiedEucken")


def r7(v):
    return float("%.7g" % v)


def stop(words):
    sys.exit("c1088_kinetic_rows: " + words)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    stop("no %s: build this tree or set CHOUPO_BIN" % name)


# ---- the runs --------------------------------------------------------------------------------------------------

def run(case):
    """One choupoProps run of `case`: (diagnostics by operation name, the advisories as (locus, message))."""
    p = subprocess.run([str(binary("choupoProps")), "."], cwd=case, env=ENV, capture_output=True, text=True)
    text = p.stdout + p.stderr
    if p.returncode != 0:
        stop("choupoProps failed (exit %d) in %s: %s" % (p.returncode, case.name, text[-800:]))
    res = json.loads(text[text.index(BEGIN) + len(BEGIN):text.index(END)])
    return {o["name"]: o["diagnostics"] for o in res["operationResults"]}, [(a.get("locus", ""), a.get("message", "")) for a in res["advisories"]]


def copy(tmp, source, name=None):
    case = tmp / (name or source.name)
    shutil.copytree(source, case, ignore=shutil.ignore_patterns("expected", "README.md", "reports", "postProcessing"))
    return case


def gas_case(tmp):
    """transport02 with helium for water: the property dictionary and the records of the shipped cases."""
    case = copy(tmp, FITTED, "seven")
    (case / "constant/propertyManifest").unlink()
    (case / "constant/components/water.dat").unlink()
    shutil.copy(REFERENCE / "constant/components/He.dat", case / "constant/components/He.dat")
    path = case / "constant/thermoPhysPropDict"
    text, n = re.subn(r"^components \([^)]*\);", "components ( %s );" % " ".join(GASES), path.read_text(), flags=re.M)
    if n != 1 or not re.search(r"viscosity\s+\{ model ChapmanEnskog; \}", text):
        stop("the property dictionary of transport02 left the form this recorder edits")
    path.write_text(text)
    return case


def ask(case, ops):
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    return run(case)


def bench(name, t, p=BAR):
    return "{ name %s; type transportBench; compare { T %.10g K; P %.10g Pa; } }" % (name, t, p)


def point(name, t, composition, properties):
    return "{ name %s; type propertyPoint; state { T %.10g K; P %.10g Pa; composition { %s } } properties ( %s ); }" % (
        name, t, BAR, " ".join("%s %.10g;" % c for c in composition), " ".join(properties))


# ---- the seven gases ---------------------------------------------------------------------------------------------

def seven(case):
    ops = [bench("at%d" % t, t) for t in TEMPERATURES]
    ops += [bench("exponent%d" % i, t) for i, t in enumerate(T_EXPONENT)]
    ops += [point("cp_%s_%d" % (g, t), t, [(g, 1)], ["Cp_ig"]) for g in GASES for t in TEMPERATURES]
    ops += [point("mix_%s_%d" % (a, i), T_MID, [c for c in ((a, x), (b, 1 - x)) if c[1] > 0], ["viscosity", "thermal_conductivity"])
            for a, b in PAIRS for i, x in enumerate(FRACTIONS)]
    got, _ = ask(case, ops)
    family = lambda letter, models: {m: {g: [r7(got["at%d" % t]["%s_%s_%s" % (letter, m, g)]) for t in TEMPERATURES] for g in GASES} for m in models}
    ends = lambda m, g: [got["exponent%d" % i]["mu_%s_%s" % (m, g)] for i in (0, 1)]
    slope = lambda m, g: round(math.log(ends(m, g)[1] / ends(m, g)[0]) / math.log(T_EXPONENT[1] / T_EXPONENT[0]), 4)
    mixture = {}
    for a, b in PAIRS:
        rows = [got["mix_%s_%d" % (a, i)] for i in range(len(FRACTIONS))]
        for gas, row in ((b, rows[0]), (a, rows[-1])):
            if abs(row["viscosity"] / got["at%d" % T_MID]["mu_ChapmanEnskog_" + gas] - 1) > 1e-9:
                stop("the end of the mixture %s + %s is not the pure %s of the bench" % (a, b, gas))
        mixture["%s-%s" % (a, b)] = {"T": T_MID, "xOf": a, "x": list(FRACTIONS), "mu": [r7(r["viscosity"]) for r in rows], "kappa": [r7(r["thermal_conductivity"]) for r in rows]}
    return {
        "T": list(TEMPERATURES), "mu": family("mu", MU), "kappa": family("k", KAPPA),
        "cpOverR": {g: [r7(got["cp_%s_%d" % (g, t)]["Cp_ig"] / R) for t in TEMPERATURES] for g in GASES},
        "exponent": {"between": list(T_EXPONENT), **{g: {m: slope(m, g) for m in MU} for g in GASES}},
        "mixture": mixture,
    }


def pressure(case):
    """N2 at three pressures, one run each, so that what a run SAYS can be compared too."""
    runs = [ask(case, [bench("at", T_MID, p)]) for p in PRESSURES]
    said = [{m for _, m in advisories} for _, advisories in runs]
    return {"gas": "N2", "T": T_MID, "P": list(PRESSURES), "mu": [r7(d["at"]["mu_ChapmanEnskog_N2"]) for d, _ in runs], "kappa": [r7(d["at"]["k_modifiedEucken_N2"]) for d, _ in runs],
            "announcedAtHighPressure": bool(said[2] - said[1])}


# ---- the shipped cases ----------------------------------------------------------------------------------------------

def columns_of(name):
    """The rows of a file of constant/experiments/, each a dict by column name."""
    text = re.sub(r"/\*.*?\*/|//[^\n]*", "", (REFERENCE / "constant/experiments" / name).read_text(), flags=re.S)
    names = re.findall(r"\{\s*name\s+(\S+?);\s*unit\s+\S+?;\s*\}", text)
    values = [float(v) for v in re.search(r"^data\s*\((.*?)\);", text, flags=re.M | re.S).group(1).split()]
    if not names or len(values) % len(names):
        stop("%s: the data are not a whole number of rows" % name)
    return [dict(zip(names, values[i:i + len(names)])) for i in range(0, len(values), len(names))]


def percent(value, reference):
    return round(100 * (value / reference - 1), 2)


def golden():
    own, anchors = {}, {}
    for line in (REFERENCE / "expected").read_text().splitlines():
        f = line.split()
        if len(f) >= 5 and f[0] == "diag":
            (anchors if f[-1] == "anchor" else own)[f[1], f[2]] = float(f[3])
    return own, anchors


def at25(tmp, anchors, own):
    (row,) = columns_of("bergMoldover2012ViscosityAt25C.dat")
    gases = [n[3:-1] for n in row if n.startswith("mu[")]
    got, advisories = run(copy(tmp, REFERENCE))
    d = got["bench"]
    out = {}
    for g in gases:
        if abs(anchors.pop(("bench", "mu_ChapmanEnskog_" + g), 0) / (1e-6 * row["mu[%s]" % g]) - 1) > 1e-9:
            stop("the anchor row of %s in transport03 is not the value of its reference file" % g)
        out[g] = {"reference": r7(1e-6 * row["mu[%s]" % g]), "u": r7(1e-6 * row["u[%s]" % g]), "kind": "calculated from first principles" if g == "He" else "measured ratio to helium",
                  "densityCoefficient": row["B[%s]" % g], "uDensityCoefficient": row["uB[%s]" % g], "exponent": row["b[%s]" % g]}
        for m in MU:
            v = d["mu_%s_%s" % (m, g)]
            if abs(v / own["bench", "mu_%s_%s" % (m, g)] - 1) > 1e-4:
                stop("transport03 no longer gives its golden; re-record the case first")
            out[g][m] = r7(v)
            out[g]["deviation_" + m] = percent(v, 1e-6 * row["mu[%s]" % g])
    quantum = any("Chung" in locus and "quantum" in message for locus, message in advisories)
    return {"T": row["T"], "status": {"ChapmanEnskog": "fit-consistency: sigma and epsilon/k were fitted to viscosities measured before 1962", "Chung": "from Tc, Pc and omega"},
            "chungAnnouncesQuantumGases": quantum, "gases": out,
            "source": "Berg, R. F. and Moldover, M. R. (2012), Recommended Viscosities of 11 Dilute Gases at 25 C, J. Phys. Chem. Ref. Data 41, 043104, Table 1, page 043104-2, doi:10.1063/1.4765368; 25 C, zero density; u is one standard uncertainty (68 % confidence)"}


def helium_argon(tmp, anchors):
    rows = columns_of("kestin1984HeliumArgon.dat")
    case = copy(tmp, REFERENCE, "heliumArgon")
    (case / "constant/propertyManifest").unlink()
    path = case / "constant/thermoPhysPropDict"
    path.write_text(re.sub(r"^components \([^)]*\);", "components ( He Ar );", path.read_text(), flags=re.M))
    ops = []
    for i, r in enumerate(rows):
        x = r["x[He]"]
        ops.append(point("p%d" % i, r["T"], [c for c in (("He", x), ("Ar", 1 - x)) if c[1] > 0], ["viscosity", "thermal_conductivity"]))
        ops.append(bench("b%d" % i, r["T"]))
    got, _ = ask(case, ops)
    out = {"He": [], "Ar": [], "mixture": []}
    for i, r in enumerate(rows):
        mu, k, x = got["p%d" % i]["viscosity"], got["p%d" % i]["thermal_conductivity"], r["x[He]"]
        row = {"T": r["T"], "mu": {"reference": r7(1e-6 * r["mu"]), "engine": r7(mu), "deviation": percent(mu, 1e-6 * r["mu"])}}
        if 0 < x < 1:
            row = {"T": r["T"], "xHe": x, "mu": row["mu"], "kappa": {"reference": r7(1e-3 * r["lambda"]), "engine": r7(k), "deviation": percent(k, 1e-3 * r["lambda"])}}
            out["mixture"].append(row)
        else:
            gas = "He" if x == 1 else "Ar"
            own = {m: got["b%d" % i]["k_%s_%s" % (m, gas)] for m in KAPPA}
            row["kappa"] = {"reference": r7(1e-3 * r["lambda"]), **{m: r7(v) for m, v in own.items()}, "deviation": {m: percent(v, 1e-3 * r["lambda"]) for m, v in own.items()}}
            out[gas].append(row)
        name = {1.0: "He_300K", 0.0: "Ar_300K", 0.5: "HeAr_300K"}.get(x) if r["T"] == 300 else None
        for key, value in (("viscosity", 1e-6 * r["mu"]), ("thermal_conductivity", 1e-3 * r["lambda"])):
            if (name, key) in anchors and abs(anchors.pop((name, key)) / value - 1) > 1e-9:
                stop("the anchor row %s %s of transport03 is not the value of its reference file" % (name, key))
    return {**out, "rules": {"mu": "Wilke", "kappa": "Wassiljewa, with the interaction factor of Wilke's viscosity rule (Mason and Saxena)", "pureKappaOfTheMixture": "modifiedEucken"},
            "accuracy": {"range": [50, 1000], "muPure": 0.3, "muMixture": 0.4, "kappa": 0.7, "unit": "%"},
            "source": "Kestin, J., Knierim, K., Mason, E. A., Najafi, B., Ro, S. T. and Waldman, M. (1984), Equilibrium and Transport Properties of the Noble Gases and Their Mixtures at Low Density, J. Phys. Chem. Ref. Data 13, 229, Tables 1, 3, 9, 10, 11 (pages 238 to 241), accuracy in Table a (page 237), doi:10.1063/1.555703; the authors' correlation of measurements, at tabulated temperatures only"}


def collision(records, mu300):
    """RECORDER ARITHMETIC with the engine's own coefficients, read from its source: what the engine does not print."""
    header, kernel = ((ROOT / "src/thermo/transport" / f).read_text() for f in ("NeufeldOmega.H", "ChapmanEnskog.cpp"))
    fit = re.search(r"Omega\(2,2\)\*\(T\*\) = ([\d.]+) / T\*\^([\d.]+)\s+\+ ([\d.]+) / exp\(([\d.]+) T\*\)\s+\+ ([\d.]+) / exp\(([\d.]+) T\*\)", header)
    constant = re.search(r"eta_uP = ([\d.]+) \* std::sqrt\(M \* T\)", kernel)
    if not fit or not constant:
        stop("the collision-integral fit or the constant of Chapman-Enskog left the form this recorder reads")
    a, b, c, d, e, f = map(float, fit.groups())
    k = float(constant.group(1)) * 1e-7
    omega = lambda s: a / s ** b + c / math.exp(d * s) + e / math.exp(f * s)
    rows = {}
    for g in GASES:
        r = records[g]
        s = T_MID / r["epsOverK"]
        hard = k * math.sqrt(r["M"] * T_MID) / r["sigma_A"] ** 2
        if abs(hard / omega(s) / mu300[g] - 1) > 1e-6:
            stop("hard sphere / Omega does not return the engine's viscosity of %s" % g)
        rows[g] = {"Tstar": r7(s), "Omega": r7(omega(s)), "hardSphere": r7(hard), "ChapmanEnskog": mu300[g]}
    return {"origin": "recorder arithmetic with the constants of the engine's source (NeufeldOmega.H, ChapmanEnskog.cpp); hardSphere / Omega returns the engine's viscosity", "T": T_MID, "constant": r7(k),
            "fit": [a, b, c, d, e, f], "gases": rows, "curve": {"Tstar": list(T_CURVE), "Omega": [r7(omega(s)) for s in T_CURVE]}}


def polar(tmp):
    d = run(copy(tmp, FITTED))[0]["bench"]
    return {"T": 300, "gas": "water", **{m: r7(d["mu_%s_water" % m]) for m in MU}}


def record_of(path):
    """Constants at the top level of a component record, and its `lennardJones {}` block read alone: other blocks
    (an association model, a surface profile) also have a `sigma`."""
    text = path.read_text()
    block = re.search(r"^lennardJones\s*\{.*?^\}", text, flags=re.M | re.S).group(0)
    number = lambda key: float(re.search(r"^%s\s+(-?[\d.eE+-]+)\s*;" % key, text, flags=re.M).group(1))
    origin = lambda key: re.search(r"%s\s*\{\s*origin\s+(\w+);\s*method\s+\"([^\"]*)\"" % key, block).groups()
    sigma = float(re.search(r"^\s+sigma\s+\[0 1 0 0 0\]\s+([\d.]+e-10);", block, flags=re.M).group(1))
    (so, sm), (eo, em) = origin("sigma"), origin("epsOverK")
    return {"M": number("MW"), "Tc": number("Tc"), "Pc": number("Pc"), "omega": number("omega"), "sigma_A": r7(1e10 * sigma),
            "epsOverK": float(re.search(r"^\s+epsOverK\s+([\d.]+)\s+K;", block, flags=re.M).group(1)),
            "origin": {"sigma": so, "epsOverK": eo, "sigmaMethod": sm, "epsOverKMethod": em, "page": int(re.search(r"Table I\(a\), report page (\d+)", block).group(1))}}


# ---- the table ---------------------------------------------------------------------------------------------------------

def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1088_"))
    try:
        noble = [f.stem for f in sorted((REFERENCE / "constant/components").glob("*.dat"))]
        homes = {**{g: REFERENCE for g in GASES if g in noble}, **{g: FITTED for g in GASES if g not in noble}, **{g: REFERENCE for g in noble}, "water": FITTED}
        records = {g: record_of(home / "constant/components" / (g + ".dat")) for g, home in homes.items()}
        for g in set(noble) & set(GASES) - {"He"}:
            if record_of(FITTED / "constant/components" / (g + ".dat")) != records[g]:
                stop("%s has two records in the two cases" % g)
        case = gas_case(tmp)
        own, anchors = golden()
        table = {
            "_comment": "RECORDED native runs by bin/curate/c1088_kinetic_rows.py, beside the reference values of transport03_dilute_gases_25C; --check re-runs. Do not edit.",
            "units": {"T": "K", "P": "Pa", "M": "kg/kmol", "Tc": "K", "Pc": "bar", "omega": "-", "sigma_A": "angstrom", "epsOverK": "K", "mu": "Pa.s", "kappa": "W/(m.K)", "cpOverR": "-", "x": "mol/mol",
                      "at25C": "Pa.s", "densityCoefficient": "m3/kg", "hardSphere": "Pa.s", "deviation": "% of the reference value"},
            "R": R, "records": records, **seven(case), "pressure": pressure(case),
        }
        table["collision"] = collision(records, {g: table["mu"]["ChapmanEnskog"][g][TEMPERATURES.index(T_MID)] for g in GASES})
        table["at25C"] = at25(tmp, anchors, own)
        table["heliumArgon"] = helium_argon(tmp, anchors)
        table["polar"] = polar(tmp)
        if anchors:
            stop("anchor rows of transport03 with no reference value in its files: %s" % sorted(anchors))
        return table
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\[\s+([^{}\[\]]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\n\s+", " ", m.group(1)) + " }", text)
    if "--check" in argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c1088_kinetic_rows: %s is stale; run bin/curate/c1088_kinetic_rows.py" % OUT.relative_to(ROOT))
            return 1
        print("c1088_kinetic_rows: OK -- every run repeated and equal to %s" % OUT.relative_to(ROOT))
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
