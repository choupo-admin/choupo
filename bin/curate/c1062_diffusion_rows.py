#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1062_diffusion_rows -- writes gui/src/ui/methods/diffusionFilmsTable.json from native runs.

The chapter `diffusion-and-films` (BACKLOG C1062) reads here every number that the engine
gives it.  Nothing is computed in this file but ratios that a refusal needs.

  gas        D of twelve gas pairs (Fuller): against temperature at 1 atm, and at 298.15 K against pressure
             with the molar volume of the gas.  Copies of props/heat/psychro02_air_water with the two
             components replaced; the key `diffusivity` prices components 0 and 1, so one case per pair.
  waterAir   D and molar volume of water-air at the states that the chapter on condensation with air uses.
  liquid     D0 of five solutes in water (Wilke-Chang) and the viscosity of water, eight temperatures; in
             ethanol and in methanol at 25 C; oxygen in water at 20 C.
  refusals   water as the solute and CO2 in water: the engine must refuse; the recorder fails if it answers.
  measured   liquid values that shipped cases cite as measured, read from those cases, and the estimate.
  literature the recommended gas diffusivities of Marrero and Mason (1972), typed below from the paper.
  mixture    the effective D of methanol-water by four rules over the composition; the Fick matrix of a
             ternary liquid, computed and measured.
  films      k_L and k_G of two packings at three declared diffusivities each.
  cell       the stirred cell of polarisation01: three ions, three coefficients, and the wall of its first row.

  python3 bin/curate/c1062_diffusion_rows.py            write the table (about 25 runs, under a minute)
  python3 bin/curate/c1062_diffusion_rows.py --check    run again and compare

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
PROPS = ROOT / "tutorials/props"
OUT = ROOT / "gui/src/ui/methods/diffusionFilmsTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

GAS = PROPS / "heat/psychro02_air_water"
LIQUID = PROPS / "transport/headNumbers01_water_nitrogen_20C"
MIXTURE = PROPS / "transport/liquidDiffusivity01_pelkonen_ternary"
TERNARY = PROPS / "transport/liquidDiffusivity02_kooijmanTaylor_ternary"
PACKING = PROPS / "transport/packingAnchor01_mellapak250Y_valenz"
CELL = PROPS / "membrane/polarisation01_geraldes_afonso_table1"

ATM = 101325.0
PAIRS = (("H2", "N2"), ("H2", "air"), ("H2", "CH4"), ("water", "H2"), ("water", "air"), ("CH4", "air"), ("O2", "N2"),
         ("CO", "N2"), ("CO2", "N2"), ("CO2", "air"), ("acetone", "air"), ("toluene", "air"))
GAS_T = [273.15, 298.15, 323.15, 348.15, 373.15, 398.15, 423.15, 448.15, 473.15]
GAS_P = [1.0e4, 1.0e5, ATM, 1.0e6, 1.0e7]                                  # Pa, at 298.15 K
WATER_AIR = [(298.15, ATM), (318.0, 1.0e4), (373.0, ATM)]
SOLUTES = ("methanol", "ethanol", "acetone", "benzene", "toluene")
LIQUID_T = [278.15, 288.15, 293.15, 298.15, 313.15, 323.15, 338.15, 353.15]
RULES = {"Vignes": "binaryEffective", "CaldwellBabb": "cbBinary", "LefflerCullinan": "lcBinary", "AndersonBabb": "abBinary"}
X_METHANOL = [0.02] + [round(0.1 * i, 1) for i in range(1, 10)] + [0.98]            # a pure liquid is refused: its D is a self-diffusion
D_L, D_G = [1e-9, 2e-9, 4e-9], [1e-5, 2e-5, 4e-5]

# Marrero, T. R. and Mason, E. A., "Gaseous Diffusion Coefficients", J. Phys. Chem. Ref. Data 1 (1972) 3-118,
# doi 10.1063/1.3253094, read on 2026-12-24 in the copy that NIST serves (srd.nist.gov/jpcrdreprint/1.3253094.pdf).
# Eq. (4.3-1), p. 32: ln(p D) = ln A + s ln T - ln[ln(phi0/kT)]^2 - S/T - S'/T^2 with Table 12, p. 35 (H2-N2, N2-CO).
# Eq. (4.3-2), p. 32: ln(p D) = ln A + s ln T - S/T with Table 13, p. 35 (the others).  p in atm, D in cm2/s, T in K.
# Uncertainty at 300 K, +- %: Fig. 4 and Table 10, p. 34 (group I 1, II 2, III 3); water-air 5 to 10 (Table 11, p. 34).
MARRERO = {
    "H2-N2": dict(A=15.39e-3, s=1.548, phi=0.316e8, S=-2.80, S2=1067.0, Tmin=65, group="I", band=1),
    "H2-air": dict(A=3.64e-5, s=1.750, Tmin=252, group="II", band=2),
    "H2-CH4": dict(A=3.13e-5, s=1.765, Tmin=293, group="III", band=3),
    "water-air": dict(A=0.187e-5, s=2.072, Tmin=282, Tmax=450, group="Misc.", band=10),
    "CH4-air": dict(A=1.03e-5, s=1.747, Tmin=298, group="III", band=3),
    "O2-N2": dict(A=1.13e-5, s=1.724, Tmin=285, group="III", band=3),
    "CO-N2": dict(A=4.40e-3, s=1.576, phi=1.57e8, S=-36.2, S2=3825.0, Tmin=78, group="II", band=2),
    "CO2-N2": dict(A=3.15e-5, s=1.570, S=113.6, Tmin=288, Tmax=1800, group="II", band=2),
    "CO2-air": dict(A=2.70e-5, s=1.590, S=102.1, Tmin=280, Tmax=1800, group="III", band=3),
}


def r5(v):
    return float("%.5g" % v)


def binary():
    for c in (ROOT / "choupoProps", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoProps"):
        if c.exists():
            return c.resolve()
    sys.exit("no choupoProps: build this tree or set CHOUPO_BIN")


class Bench:
    """Copies of shipped cases, one process at a time."""

    def __init__(self):
        self.exe, self.tmp, self.runs = binary(), Path(tempfile.mkdtemp(prefix="c1062_")), 0

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run(self, source, operations=None, components=None, refuse=False):
        """{operation: diagnostics} of a copy; with `refuse`, the text of the refusal."""
        case = self.tmp / "case"
        shutil.rmtree(case, ignore_errors=True)
        shutil.copytree(source, case, ignore=shutil.ignore_patterns("expected", "reports", "postProcessing", "propertyManifest"))
        if operations is not None:
            (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(operations))
        if components is not None:
            path = case / "constant/thermoPhysPropDict"
            text, n = re.subn(r"^components\s*\([^)]*\);", "components ( %s );" % " ".join(components), path.read_text(), flags=re.M)
            if n != 1:
                sys.exit("%s: `components ( ... );` left the dictionary; the recorder writes there" % source.name)
            path.write_text(text)
        self.runs += 1
        p = subprocess.run([str(self.exe), "."], cwd=case, env=ENV, capture_output=True, text=True)
        if refuse:
            if p.returncode == 0:
                sys.exit("the engine answered where the page quotes a refusal: %s" % operations)
            return " ".join((p.stdout + p.stderr).split())
        m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
        if p.returncode != 0 or not m:
            sys.exit("%s did not run, rc %d: %s" % (source.name, p.returncode, (p.stdout + p.stderr)[-800:]))
        return {o["name"]: o for o in json.loads(m.group(1))["operationResults"]}


def point(name, T, P, x, props, thermo=None):
    comp = " ".join("%s %.10g;" % (k, v) for k, v in x.items())
    return "{ name %s; type propertyPoint; %sstate { T %.10g K; P %.10g Pa; composition { %s } } properties ( %s ); }" % (
        name, "thermo %s; " % thermo if thermo else "", T, P, comp, " ".join(props))


def values(result, name, key):
    return r5(result[name]["diagnostics"][key])


def gas(bench):
    out, air = {}, []
    for a, b in PAIRS:
        x = {a: 0.01, b: 0.99}
        ops = [point("t%d" % i, T, ATM, x, ["diffusivity"]) for i, T in enumerate(GAS_T)]
        ops += [point("p%d" % i, 298.15, P, x, ["diffusivity", "v_molar"]) for i, P in enumerate(GAS_P)]
        if (a, b) == ("water", "air"):
            ops += [point("w%d" % i, T, P, x, ["diffusivity", "v_molar"]) for i, (T, P) in enumerate(WATER_AIR)]
        r = bench.run(GAS, ops, (a, b))
        out["%s-%s" % (a, b)] = {"D": [values(r, "t%d" % i, "diffusivity") for i in range(len(GAS_T))],
                                 "Dp": [values(r, "p%d" % i, "diffusivity") for i in range(len(GAS_P))]}
        if (a, b) == ("water", "air"):
            volume = [values(r, "p%d" % i, "v_molar") for i in range(len(GAS_P))]
            air = [{"T": T, "P": P, "D": values(r, "w%d" % i, "diffusivity"), "v": values(r, "w%d" % i, "v_molar")} for i, (T, P) in enumerate(WATER_AIR)]
    return {"T": GAS_T, "P": GAS_P, "v": volume, "pairs": out, "records": records()}, air


def records():
    """Molar mass (g/mol) and diffusion volume of the gases, as their records give them."""
    out = {}
    for name in sorted({c for pair in PAIRS for c in pair}):
        local = GAS / "constant/components" / (name + ".dat")
        text = (local if local.exists() else ROOT / "data/standards/components" / (name + ".dat")).read_text()
        read = lambda key: float(re.search(r"^\s*%s\s+([\d.]+)" % key, text, flags=re.M).group(1))
        out[name] = {"M": read("MW"), "volume": read("diffusionVolume")}
    return out


def liquid(bench):
    key = lambda s, b: "D_L_inf_%s_in_%s" % (s, b)
    comps = ("water",) + SOLUTES
    ops = [point("t%d" % i, T, ATM, {"water": 1}, [key(s, "water") for s in SOLUTES] + ["viscosity_liquid"]) for i, T in enumerate(LIQUID_T)]
    ops.append(point("other", 298.15, ATM, {"ethanol": 1}, [key(s, "ethanol") for s in SOLUTES if s != "ethanol"] + [key("ethanol", "methanol"), "viscosity_liquid"]))
    r = bench.run(LIQUID, ops, comps)
    o2 = bench.run(PACKING, [point("o2", 293.15, ATM, {"water": 1}, [key("O2", "water")])])
    return {
        "T": LIQUID_T, "mu": [values(r, "t%d" % i, "viscosity_liquid") for i in range(len(LIQUID_T))],
        "inWater": {s: [values(r, "t%d" % i, key(s, "water")) for i in range(len(LIQUID_T))] for s in SOLUTES},
        "inEthanol298": {s: values(r, "other", key(s, "ethanol")) for s in SOLUTES if s != "ethanol"}, "muEthanol298": values(r, "other", "viscosity_liquid"),
        "ethanolInMethanol298": values(r, "other", key("ethanol", "methanol")), "O2inWater293": values(o2, "o2", key("O2", "water")),
    }


def refusals(bench):
    said = {}
    for solute, words in (("water", "The method should not be used when water is the solute"), ("CO2", "CO2 has no liquid density at its normal boiling point")):
        solvent = "methanol" if solute == "water" else "water"
        said[solute] = bench.run(LIQUID, [point("r", 298.15, ATM, {solvent: 1}, ["D_L_inf_%s_in_%s" % (solute, solvent)])], (solute, solvent), refuse=True)
        if words not in said[solute]:
            sys.exit("the refusal for %s changed its words: %s" % (solute, said[solute][-700:]))
    return {"water": "The method should not be used when water is the solute", "CO2": "CO2 has no liquid density at its normal boiling point", "CO2boils": 194.65}


def golden(case, op, key):
    m = re.search(r"^diag\s+%s\s+%s\s+(\S+)" % (re.escape(op), re.escape(key)), (case / "expected").read_text(), flags=re.M)
    if not m:
        sys.exit("%s: %s %s left the golden rows" % (case.name, op, key))
    return float(m.group(1))


def measured(bench):
    """The measured liquid values that shipped cases cite, each beside the estimate of the default correlation."""
    here = bench.run(MIXTURE, [point("e", 288.0, 1e5, {"water": 1}, ["D_L_inf_methanol_in_water"])])
    a, b = "D_L_inf_methanol_in_water", "D_L_inf_water_in_methanol"
    row = lambda solute, solvent, T, D, est, scope: {"solute": solute, "solvent": solvent, "T": T, "measured": r5(D), "estimate": r5(est), "inScope": scope}
    return [row("methanol", "water", 288.0, golden(MIXTURE, "poling288", a), values(here, "e", a), True),
            row("methanol", "water", 313.13, golden(MIXTURE, "leeLi313", a), golden(MIXTURE, "wc313", a), True),
            row("water", "methanol", 313.13, golden(MIXTURE, "leeLi313", b), golden(MIXTURE, "wc313", b), False)]


def marrero(T):
    """D of Marrero and Mason at T and 1 atm, m2/s, for the pairs whose range holds T."""
    out = {}
    for pair, c in MARRERO.items():
        if c["Tmin"] <= T <= c.get("Tmax", 1e4):
            ln = math.log(c["A"]) + c["s"] * math.log(T) - c.get("S", 0.0) / T - c.get("S2", 0.0) / T ** 2
            if "phi" in c:
                ln -= 2 * math.log(math.log(c["phi"] / T))
            out[pair] = {"D": r5(1e-4 * math.exp(ln)), "band": c["band"], "group": c["group"]}
    return out


def mixture(bench):
    ops = []
    for rule, variant in RULES.items():
        ops += [point("%s%d" % (rule, i), 328.62, 96000, {"methanol": x, "water": round(1 - x, 10)}, ["D_L_effective", "viscosity_liquid"], variant)
                for i, x in enumerate(X_METHANOL)]
    r = bench.run(MIXTURE, ops)
    row = next(line for line in (TERNARY / "system/propsDict").read_text().splitlines() if re.match(r"\s+x = 0\.6999 ", line))
    x1, x2, x3, d11, d12, d21, d22 = (float(v) for v in re.findall(r"-?\d+\.\d+", row))
    fick = lambda i, j: r5(golden(TERNARY, "t4", "D_L_Fick_%s_%s" % (i, j)))
    return {
        "T": 328.62, "ends": [r5(golden(MIXTURE, "binaryEffective", k)) for k in ("D_L_inf_methanol_in_water", "D_L_inf_water_in_methanol")], "x": X_METHANOL, "rules": {k: [values(r, "%s%d" % (k, i), "D_L_effective") for i in range(len(X_METHANOL))] for k in RULES},
        "mu": [values(r, "Vignes%d" % i, "viscosity_liquid") for i in range(len(X_METHANOL))],
        "ternary": {"x": [x1, x2, x3], "measured": [r5(1e-9 * v) for v in (d11, d12, d21, d22)],
                    "engine": [fick("acetone", "acetone"), fick("acetone", "benzene"), fick("benzene", "acetone"), fick("benzene", "benzene")]},
    }


def films(bench):
    out = {}
    for name, record, model in (("Mellapak", "Mellapak-250Y", "RochaBravoFair"), ("SuperRing", "RaschigSuperRing-metal-No0.3", "BilletSchultes")):
        ops = []
        for i, (dl, dg) in enumerate(zip(D_L, D_G)):
            ops.append("{ name f%d; type packingCorrelation; packing { record %s; model %s; diameter 0.43 m; height 1 m; } liquid { composition { water 1.0; } } "
                       "gas { composition { N2 1.0; } } liquidDiffusivity { value %.10g; } gasDiffusivity { value %.10g; } P 1.01325 bar; "
                       "points ( { L 20; uG 1; T 293.15 K; } ); }" % (i, record, model, dl, dg))
        r = bench.run(PACKING, ops)
        rows = [film_row(r["f%d" % i]) for i in range(3)]
        out[name] = {"record": record, "model": model, "DL": D_L, "kL": [q[0] for q in rows], "DG": D_G, "kG": [q[1] for q in rows]}
    return out


def film_row(op):
    d = op["diagnostics"]
    return r5(d["p001_kL"]), r5(d["p001_kG"])


def cell():
    row = {k: {"D": r5(golden(CELL, "table1", "D_" + k)), "k": r5(golden(CELL, "table1", "k_" + k))} for k in ("dye", "Na", "Cl")}
    data = next(p for p in (CELL / "constant/experimental").iterdir() if p.name.startswith("bowen1998_table1"))
    first = re.search(r"^data\s*\(\s*([^;]+);", data.read_text(), flags=re.M).group(1).split()
    return {"ions": row, "gammaDye": r5(golden(CELL, "table1", "Gamma_dye_r1")), "bulkDye": float(first[0]), "permeateDye": float(first[2]), "flux": float(first[4])}


def build(bench):
    g, air = gas(bench)
    return {
        "_comment": "RECORDED native runs by bin/curate/c1062_diffusion_rows.py, with the literature values it cites. Do not edit.",
        "gas": g, "waterAir": air, "liquid": liquid(bench), "refusals": refusals(bench), "measuredLiquid": measured(bench),
        "recommendedGas": {"298.15": marrero(298.15), "448.15": marrero(448.15)}, "mixture": mixture(bench), "films": films(bench), "cell": cell(),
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
            print("c1062_diffusion_rows: STALE %s; run bin/curate/c1062_diffusion_rows.py" % OUT.relative_to(ROOT))
            return 1
        print("c1062_diffusion_rows --check: every row the same (%d runs)" % bench.runs)
        return 0
    OUT.write_text(text)
    print("wrote %s (%d kB, %d runs)" % (OUT.relative_to(ROOT), OUT.stat().st_size // 1000, bench.runs))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
