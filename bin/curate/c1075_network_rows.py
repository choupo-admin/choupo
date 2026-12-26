#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1075_network_rows -- writes gui/src/ui/methods/networksInThermodynamicsTable.json from native runs.

The chapter `networks-in-thermodynamics` (BACKLOG C1075) reads here every number
that the engine gives it, and the measured rows it is judged against.

ETHYL ACETATE + WATER, on a copy of tutorials/props/compare/aniline01_water_lle
with the two components changed (UNIQUAC, two liquid phases, ideal-gas vapor):

  pair      the six numbers typed in the case (a pair predicted by a published
            network and converted by its authors to the UNIQUAC form; the network
            itself is not run): the two layers at nine temperatures and at
            343.55 K, the boiling pressure of the two layers there and the
            temperature at which they boil at 1 atm (Newton steps on P_bubble),
            the pressure 2 K below and above, gamma at infinite dilution
  stopped   the same case without the pair and with `predictedPairs refuse;`:
            exit 1 and the engine's words
  predicted the same case without the pair, as a case is written by default:
            served from the catalogue's table of predicted pairs; what the run
            prints about it (a prediction, the method, its source, the warning
            level of the ruler) and the same layers and boiling as `pair`
  ideal     the pair authorized as ideal (`idealBinaryPair`): one liquid
  unifac    `model UNIFAC;` and `model UNIFACDortmund;` on the same case
  measured  LITERATURE ROWS, typed here from the pages named with each row:
            IUPAC Solubility Data Series vol. 48 (1992), critical evaluation of
            ethyl acetate + water, Table 2 (pp. 63-64) and Table 3 (pp. 66-67),
            read from the page images; status R = recommended by the evaluator,
            T = tentative (no R printed in the table)

1-BUTANOL + WATER, on copies of tutorials/props/curation/curate14_nrtl_butanol_water
(NRTL, its measured files untouched):

  A, B, C   three `fitParameters` runs that free b_ij and b_ji only (a = 0,
            alpha 0.30): A on the boiling series, B on 14 tie lines and two
            boiling points of the two layers, C on all of them
  record    the catalogue's pair of five numbers, found by name
  each pair is then scanned (`propertyScanBinary`, feed water 0.8) at every
  temperature of the complete measured tie lines.  Its boiling temperatures:
    series   for each liquid of the homogeneous series, the temperature at which
             the engine's `P_bubble` reaches 101.3 kPa (two Newton steps on ln P
             here, between engine points); this is the route `fitParameters`
             scores by, and for pair A it returns the engine's own 0.142 K
    tThree   the boiling temperature of the two layers: the temperature at
             which the layers that a scan finds have a `P_bubble` of 101.3 kPa
             (Newton steps here; both layers must give the same pressure)
  The operation `T_bubble` is not used: inside or near a liquid-liquid gap it
  returns now the three-phase temperature and now the bubble temperature of
  one unstable liquid (see the engine findings of the design note).
  The scores are computed here from those rows.

  python3 bin/curate/c1075_network_rows.py            write the table
  python3 bin/curate/c1075_network_rows.py --check    refuse a stale table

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
ESTER_CASE = ROOT / "tutorials/props/compare/aniline01_water_lle"
BUTANOL_CASE = ROOT / "tutorials/props/curation/curate14_nrtl_butanol_water"
OUT = ROOT / "gui/src/ui/methods/networksInThermodynamicsTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"

# The pair of the chapter: predicted by a published network, converted by its authors to
# tau = exp(-(a + b T + c T^2)/T), typed in the case.  i ethylAcetate, j water.
PAIR = {"a_ij": 643.53, "b_ij": -0.358229, "c_ij": -0.000837885, "a_ji": -478.097, "b_ji": 2.56216, "c_ji": -0.00279691}
T_LAYERS = [273.15, 283.15, 293.15, 298.15, 303.15, 313.15, 323.15, 333.15, 343.15]
T_BOIL, P_ATM = 343.55, 101325.0
P_BUT = 101300.0      # the pressure of every measured file of the butanol case

# IUPAC Solubility Data Series 48, pp. 63-64 (Table 2: ester in water) and pp. 66-67 (Table 3: water in ester).
# (T/K, g per 100 g of solution, +/-, status, page)
ESTER_IN_WATER = [(273, 9.8, 0.3, "R", 63), (283, 8.7, 0.3, "R", 63), (293, 8.0, 0.4, "R", 63), (298, 7.4, 0.3, "R", 63), (303, 7.1, 0.3, "R", 63),
                  (313, 6.5, 0.4, "T", 64), (323, 6.2, 0.4, "T", 64), (333, 5.8, 0.4, "T", 64), (343, 6.0, 0.4, "T", 64)]
WATER_IN_ESTER = [(273, 2.27, 0.08, "R", 66), (283, 2.57, 0.05, "R", 66), (293, 2.98, 0.09, "R", 66), (298, 3.16, 0.08, "R", 66), (303, 3.46, 0.11, "R", 66),
                  (313, 3.90, 0.11, "R", 66), (323, 4.36, 0.18, "R", 66), (333, 5.07, 0.09, "R", 66), (343, 5.9, 0.2, "R", 67)]
# Boiling temperature of the two layers, degC, as two compiled studies of the same volume give it.
BOILING = [{"tC": 70.40, "page": 108, "pressure": "760 mm Hg"}, {"tC": 70.25, "page": 117, "pressure": "not printed on the page"}]

FIT_SERIES = "nButanol-water-bubble-je700411p.dat"
FIT_HETERO = "nButanol-water-bubble-j.jct.2014.07.021.dat"
HELD_HETERO = "nButanol-water-bubble-j.jct.2016.04.013.dat"
FIT_LLE = ["nButanol-water-lle-jced.7b00302.dat", "nButanol-water-lle-je5007218.dat", "nButanol-water-lle-fluid.2007.12.003.dat",
           "nButanol-water-lle-jced.6b00941.dat", "nButanol-water-lle-jct.2014.07.021.dat"]


def r7(v):
    return float("%.7g" % v)


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def molar_mass(component):
    text = (ROOT / "data/standards/components" / (component + ".dat")).read_text()
    return float(re.search(r"^MW\s+([\d.]+);", text, flags=re.M).group(1))


def run(case, ops, refuse=False):
    """One choupoProps run of `ops` in `case`; returns (operation results by name, text, case folder)."""
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    p = subprocess.run([str(binary("choupoProps")), "."], cwd=case, env=ENV, capture_output=True, text=True)
    text = p.stdout + p.stderr
    if refuse:
        return p.returncode, text
    if p.returncode != 0:
        sys.exit("choupoProps failed (rc %d) in %s: %s" % (p.returncode, case.name, text[-800:]))
    res = json.loads(text[text.index(BEGIN) + len(BEGIN):text.index(END)])
    return {o["name"]: o for o in res["operationResults"]}, text, res


def binodal(case, name):
    """The two mole fractions of the first component on the binodal that a scan wrote, sorted; [] for one liquid."""
    f = case / (name + ".csv")
    return sorted(float(line.split(",")[0]) for line in f.read_text().splitlines() if ",binodal," in line) if f.exists() else []


def tag(t):
    return ("%.2f" % t).replace(".", "p")


def scan(name, t, p, water):
    return "{ name %s; type propertyScanBinary; state { T %.4f K; P %.0f Pa; } grid { n 41; } feed { water %s; } output { file %s.csv; } }" % (name, t, p, water, name)


def point(name, t, p, comp, x, props):
    return "{ name %s; type propertyPoint; state { T %.4f K; P %.0f Pa; composition { %s %.10g; water %.10g; } } properties ( %s ); }" % (name, t, p, comp, x, 1 - x, " ".join(props))


def three_phase(case, comp, t0, p, water):
    """The temperature at which the two layers of `case` boil at pressure p: Newton steps on ln P_bubble of the
    layers that a scan finds at each temperature.  Only scans and bubble pressures of stable liquids are asked.
    Returns (T, x of `comp` in the water layer, in the other layer, largest relative distance of a layer's P_bubble to p)."""
    t = t0
    for _ in range(12):
        run(case, [scan("three", t, p, water)])
        x = binodal(case, "three")
        if len(x) != 2:
            sys.exit("%s: one liquid at %.3f K on the way to its three-phase temperature" % (case.name, t))
        got, _, _ = run(case, [point("org", t, p, comp, x[1], ["P_bubble"]), point("aq", t, p, comp, x[0], ["P_bubble"]), point("up", t + 1, p, comp, x[1], ["P_bubble"])])
        pb = lambda n: got[n]["diagnostics"]["P_bubble"]
        step = -math.log(pb("org") / p) / math.log(pb("up") / pb("org"))
        if abs(step) < 2e-4:
            return t, x[0], x[1], max(abs(pb("org") / p - 1), abs(pb("aq") / p - 1))
        t += step
    sys.exit("%s: no three-phase temperature in 12 steps" % case.name)


def boils_at(case, comp, x, t0, p):
    """The temperature at which ONE liquid of composition x has the bubble pressure p: Newton steps on ln P_bubble."""
    t = t0
    for _ in range(12):
        got, _, _ = run(case, [point("at", t, p, comp, x, ["P_bubble"]), point("up", t + 1, p, comp, x, ["P_bubble"])])
        pb = lambda n: got[n]["diagnostics"]["P_bubble"]
        step = -math.log(pb("at") / p) / math.log(pb("up") / pb("at"))
        if abs(step) < 2e-4:
            return t
        t += step
    sys.exit("%s: no boiling temperature in 12 steps" % case.name)


# ---- ethyl acetate + water ------------------------------------------------------------------------------

THERMO = """recordType    thermophysicalPropertySystem;
schemaVersion 1;
components       ( ethylAcetate  water );
equilibrium
{
    formulation gammaGamma;
    liquid
    {
        activityModel
        {
            %s
        }
    }
    liquidPhases ( { name liquid1; } { name liquid2; } );
    vapour { fugacityModel idealGas; }
}
%s
"""
INLINE = "model UNIQUAC; binaryParameters { ethylAcetate-water { i ethylAcetate; j water; %s } }" % " ".join("%s %s;" % kv for kv in PAIR.items())
IDEAL = 'approximations { idealBinaryPair { pairs ( ethylAcetate-water ); reason "teaching: what no pair gives"; } }'


def ester_case(tmp, name, model, tail=""):
    case = tmp / name
    shutil.copytree(ESTER_CASE, case, ignore=shutil.ignore_patterns("expected", "README.md", "experiments", "parameters", "propertyManifest", "reports", "postProcessing"))
    (case / "constant/thermoPhysPropDict").write_text(THERMO % (model, tail))
    return case


def layers_of(case, temperatures):
    got, text, _ = run(case, [scan("tie_" + tag(t), t, P_ATM, "0.5") for t in temperatures])
    rows = []
    for t in temperatures:
        x = binodal(case, "tie_" + tag(t))
        if len(x) != 2:
            sys.exit("%s: %d liquid(s) at %.2f K where the chapter reads two" % (case.name, len(x) or 1, t))
        rows.append({"T": t, "xAq": r7(x[0]), "xOrg": r7(x[1])})
    return rows, text


def boil_of(case, x_aq, x_org, more=()):
    """Boiling pressure at T_BOIL on each layer."""
    props = ["P_bubble", "y_eqT_ethylAcetate", "gamma_ethylAcetate", "gamma_water"]
    got, _, _ = run(case, [point("org", T_BOIL, P_ATM, "ethylAcetate", x_org, props), point("aq", T_BOIL, P_ATM, "ethylAcetate", x_aq, props)] + list(more))
    d = lambda n: got[n]["diagnostics"]
    out = {"T": T_BOIL, "xAq": r7(x_aq), "xOrg": r7(x_org), "pOrg": r7(d("org")["P_bubble"]), "pAq": r7(d("aq")["P_bubble"]), "yOrg": r7(d("org")["y_eqT_ethylAcetate"]),
           "yAq": r7(d("aq")["y_eqT_ethylAcetate"])}
    t3, _, _, off = three_phase(case, "ethylAcetate", T_BOIL, P_ATM, "0.5")
    if off > 1e-4 or abs(out["pOrg"] / out["pAq"] - 1) > 1e-5:
        sys.exit("%s: the two layers do not have one bubble pressure (%.2g)" % (case.name, off))
    out["tThree"] = r7(t3)
    if "gamma_ethylAcetate" in d("org"):
        out.update(gammaEsterOrg=r7(d("org")["gamma_ethylAcetate"]), gammaWaterOrg=r7(d("org")["gamma_water"]), gammaEsterAq=r7(d("aq")["gamma_ethylAcetate"]), gammaWaterAq=r7(d("aq")["gamma_water"]))
    return out, got


def predicted_of(case):
    """The case without a pair, as written by default: the pair served by the table of predicted pairs.  What the run prints about it,
    its layers at the nine temperatures and its boiling, as for the typed pair."""
    layers, text = layers_of(case, T_LAYERS + [T_BOIL])
    head = re.search(r"^\s*\[predicted\] UNIQUAC pair ethylAcetate-water: (.*)$", text, flags=re.M)
    home = re.search(r"pair ethylAcetate-water: predicted \(([^)]*)\)", text)
    if not head or not home:
        sys.exit("the case without a pair is no longer served by the table of predicted pairs; section 9 quotes that run")
    block = text[head.end():text.index("A measured or fitted record", head.end())]
    line = lambda key: re.search(r"^\s+%s: (.*)$" % key, block, flags=re.M).group(1)
    level = re.search(r"^\s+((?:STRONG )?WARNING \(PredictionRuler-v1, ([^)]*)\): .*)$", block, flags=re.M)
    top = layers.pop()
    boil, _ = boil_of(case, top["xAq"], top["xOrg"])
    return {"says": head.group(1), "table": home.group(1), "method": line("method"), "source": line("source"),
            "level": level.group(2) if level else "within", "warning": level.group(1) if level else "", "layers": layers, "boil": boil}


def ester(tmp):
    case = ester_case(tmp, "pair", INLINE)
    layers, text = layers_of(case, T_LAYERS + [T_BOIL])
    announce = re.search(r"^\[unreviewed\] pair ethylAcetate-water: (.*?NOT reviewed by Choupo)", text, flags=re.M)
    if not announce:
        sys.exit("the run no longer announces the typed pair as not reviewed; section 9 quotes it")
    top = layers.pop()
    more = [point("lo", T_BOIL - 2, P_ATM, "ethylAcetate", top["xOrg"], ["P_bubble"]), point("hi", T_BOIL + 2, P_ATM, "ethylAcetate", top["xOrg"], ["P_bubble"]),
            point("infW", 298.15, P_ATM, "ethylAcetate", 1e-8, ["gamma_ethylAcetate"]), point("infE", 298.15, P_ATM, "ethylAcetate", 1 - 1e-8, ["gamma_water"]),
            point("psat", T_BOIL, P_ATM, "ethylAcetate", 0.5, ["Psat_ethylAcetate", "Psat_water"])]
    boil, base = boil_of(case, top["xAq"], top["xOrg"], more)
    d = lambda n: base[n]["diagnostics"]
    boil.update(psatEster=r7(d("psat")["Psat_ethylAcetate"]), psatWater=r7(d("psat")["Psat_water"]))

    rc, words = run(ester_case(tmp, "refusal", "model UNIQUAC; predictedPairs refuse; binaryParameters { }"), [scan("tie", 298.15, P_ATM, "0.5")], refuse=True)
    m = re.search(r"fatal error: (UNIQUAC: .*?ethylAcetate-water\.)\s+(That is a DIFFERENT MODEL.*?problem posed\.)", words, flags=re.S)
    if rc == 0 or not m:
        sys.exit("the case without a pair is no longer refused in the words the chapter quotes (rc %d)" % rc)
    paths = len(re.findall(r"^\s+\* ", words, flags=re.M))

    predicted = predicted_of(ester_case(tmp, "predicted", "model UNIQUAC;"))

    ideal_case = ester_case(tmp, "ideal", "model UNIQUAC; binaryParameters { }", IDEAL)
    got, text, res = run(ideal_case, [scan("tie", 298.15, P_ATM, "0.5"), point("org", T_BOIL, P_ATM, "ethylAcetate", top["xOrg"], ["P_bubble", "y_eqT_ethylAcetate"]),
                                      point("aq", T_BOIL, P_ATM, "ethylAcetate", top["xAq"], ["P_bubble"])])
    if binodal(ideal_case, "tie"):
        sys.exit("the ideal pair splits the liquid; the chapter says it gives one liquid")
    div = res["problemDivergence"][0]
    ideal = {"liquids": 1, "pOrg": r7(got["org"]["diagnostics"]["P_bubble"]), "pAq": r7(got["aq"]["diagnostics"]["P_bubble"]), "yOrg": r7(got["org"]["diagnostics"]["y_eqT_ethylAcetate"]),
             "tBoil": r7(boils_at(ideal_case, "ethylAcetate", top["xOrg"], T_BOIL + 9, P_ATM)), "divergence": {"requested": div["requested"], "solved": div["solved"]}}

    group = {}
    for key, model in (("unifac", "UNIFAC"), ("dortmund", "UNIFACDortmund")):
        c = ester_case(tmp, key, "model %s;" % model)
        rows, _ = layers_of(c, T_LAYERS + [T_BOIL])
        t = rows.pop()
        b, _ = boil_of(c, t["xAq"], t["xOrg"])
        group[key] = {"model": model, "layers": rows, "boil": b}

    lit = lambda rows: [{"T": t, "w": w, "u": u, "status": "recommended" if s == "R" else "tentative", "page": pg} for t, w, u, s, pg in rows]
    return {
        "pair": dict(model="UNIQUAC", i="ethylAcetate", j="water", **PAIR), "layers": layers, "boil": boil,
        "slope": [{"T": r7(T_BOIL - 2), "p": r7(d("lo")["P_bubble"])}, {"T": T_BOIL, "p": boil["pOrg"]}, {"T": r7(T_BOIL + 2), "p": r7(d("hi")["P_bubble"])}],
        "gammaInf": {"esterInWater": r7(d("infW")["gamma_ethylAcetate"]), "waterInEster": r7(d("infE")["gamma_water"])},
        "announce": announce.group(1),
        "stopped": {"exit": rc, "words": re.sub(r"\s+", " ", m.group(1) + "  " + m.group(2)), "paths": paths},
        "predicted": predicted, "ideal": ideal, **group,
        "measured": {"source": "IUPAC Solubility Data Series 48 (1992), critical evaluation of ethyl acetate + water, Tables 2 and 3, pp. 63-67; g per 100 g of solution",
                     "esterInWater": lit(ESTER_IN_WATER), "waterInEster": lit(WATER_IN_ESTER), "boiling": BOILING},
    }


# ---- 1-butanol + water --------------------------------------------------------------------------------------

def data_rows(path, n):
    """The rows of `n` numbers in the data block of a measured file."""
    text = path.read_text()
    rows = []
    for line in text[text.rindex("\ndata"):].splitlines():
        parts = line.split()
        if len(parts) >= n:
            try:
                rows.append([float(v) for v in parts[:n]])
            except ValueError:
                pass
    return rows


def fit_op(name, fit, held, lle):
    ev = "".join('{ dataset "constant/experiments/%s"; role fit; } ' % f for f in fit) + "".join('{ dataset "constant/experiments/%s"; role validation; } ' % f for f in held)
    kind = "T_bubble+LLE" if lle else "T_bubble"
    extra = ' liquidLiquid { sigmaRelative 0.025; origin "as curate14"; }' if lle else ""
    accept = "maxAAD 0.55 percent;" + (" maxLLE 0.01;" if lle else "")
    path = "equilibrium.liquid.activityModel.binaryParameters.nButanol-water."
    return ("{ name %s; type fitParameters; parameters ( { path %sb_ij; initial 0; min -3000; max 3000; } { path %sb_ji; initial 1000; min -3000; max 3000; } ); evidence ( %s); "
            'acceptance { %s origin "the tolerance the chapter declares: 2 K on a boiling temperature near 366 K"; } objective { method leastSquares; } '
            "residual { kind %s; components ( nButanol water ); weighting uncertainty;%s } options { maxIter 120; tolerance 1.0e-8; fdStep 1.0e-4; lambda0 1.0e-3; } }"
            % (name, path, path, ev, accept, kind, extra))


def butanol_case(tmp, name, pair=None):
    case = tmp / name
    shutil.copytree(BUTANOL_CASE, case, ignore=shutil.ignore_patterns("expected", "reports", "postProcessing", "*.csv", "*.proposal.dat"))
    if pair is not None:
        path = case / "constant/thermoPhysPropDict"
        text = path.read_text()
        i = text.index("nButanol-water", text.index("binaryParameters"))
        j = text.index("}", i)
        path.write_text(text[:i] + "nButanol-water { " + pair + " " + text[j:])
    return case


def butanol(tmp):
    exp = BUTANOL_CASE / "constant/experiments"
    lle_files = sorted(exp.glob("*-lle-*.dat"))
    ties = [{"T": t, "xAq": min(a, b), "xOrg": max(a, b), "file": f.name[len("nButanol-water-lle-"):-4]} for f in lle_files for t, a, b in data_rows(f, 3)]
    fit_ties = {f[len("nButanol-water-lle-"):-4] for f in FIT_LLE}
    series = [{"x": x, "T": t} for x, t in data_rows(exp / FIT_SERIES, 2)]
    hetero = [{"x": x, "T": t, "file": f[len("nButanol-water-bubble-"):-4]} for f in (FIT_HETERO, HELD_HETERO) for x, t in data_rows(exp / f, 2)]
    temps = sorted({r["T"] for r in ties})

    fa, _, _ = run(butanol_case(tmp, "fitA"), [fit_op("fitA", [FIT_SERIES], [FIT_HETERO, HELD_HETERO], False)])
    fbc, _, _ = run(butanol_case(tmp, "fitBC"), [fit_op("fitB", [FIT_HETERO] + FIT_LLE, [FIT_SERIES, HELD_HETERO], True),
                                                 fit_op("fitC", [FIT_SERIES, FIT_HETERO] + FIT_LLE, [HELD_HETERO], True)])
    record = (ROOT / "data/standards/parameters/NRTL/nButanol-water.dat").read_text()
    rec = {k: float(re.search(r"^\s+%s\s+(-?[\d.]+);" % k, record, flags=re.M).group(1)) for k in ("a_ij", "b_ij", "a_ji", "b_ji", "alpha")}

    key = "equilibrium.liquid.activityModel.binaryParameters.nButanol-water."
    pairs = []
    for pid, fit, name, sets, in (("A", fa["fitA"], "the boiling series only", ["series"]), ("B", fbc["fitB"], "14 tie lines and two boiling points of the two layers", ["ties", "hetero"]),
                                  ("C", fbc["fitC"], "the series, the 14 tie lines and the two boiling points", ["series", "ties", "hetero"]), ("record", None, "as B", ["ties", "hetero"])):
        if fit is None:
            numbers, values, case, engine = 5, rec, butanol_case(tmp, "scan_" + pid, ""), None
        else:
            d = fit["diagnostics"]
            if not d["converged"]:
                sys.exit("fit %s did not converge" % pid)
            values = {"a_ij": 0.0, "b_ij": r7(d[key + "b_ij"]), "a_ji": 0.0, "b_ji": r7(d[key + "b_ji"]), "alpha": 0.30}
            numbers = 2
            case = butanol_case(tmp, "scan_" + pid, "i nButanol; j water; a_ij 0; b_ij %.10g; a_ji 0; b_ji %.10g; alpha 0.30;" % (d[key + "b_ij"], d[key + "b_ji"]))
            engine = {"bubbleMeanFit": r7(d["bubble_aad_fit"]), "bubbleMaxFit": r7(d["bubble_max_fit"]), "bubbleMeanHeld": r7(d["bubble_aad_heldout"]), "bubbleMaxHeld": r7(d["bubble_max_heldout"]),
                      "verdict": fit["curation"]["verdict"], "iterations": d["iter"]}
        # run 1: the layers at every measured temperature; the bubble pressure of each liquid of the series at its
        # measured temperature and 1 K above.  Run 2: one more Newton step on ln P.
        ops = [scan("tie_" + tag(t), t, P_BUT, "0.8") for t in temps]
        for i, r in enumerate(series):
            ops += [point("p%d" % i, r["T"], P_BUT, "nButanol", r["x"], ["P_bubble"]), point("q%d" % i, r["T"] + 1, P_BUT, "nButanol", r["x"], ["P_bubble"])]
        got, _, _ = run(case, ops)
        layers = []
        for t in temps:
            x = binodal(case, "tie_" + tag(t))
            layers.append({"T": t, "xAq": r7(x[0]), "xOrg": r7(x[1])} if len(x) == 2 else {"T": t, "xAq": None, "xOrg": None})
        pb = lambda g, n: g[n]["diagnostics"]["P_bubble"]
        slope = [math.log(pb(got, "q%d" % i) / pb(got, "p%d" % i)) for i in range(len(series))]
        first = [r["T"] - math.log(pb(got, "p%d" % i) / P_BUT) / slope[i] for i, r in enumerate(series)]
        again, _, _ = run(case, [point("p%d" % i, t, P_BUT, "nButanol", r["x"], ["P_bubble"]) for i, (t, r) in enumerate(zip(first, series))])
        t_series = [t - math.log(pb(again, "p%d" % i) / P_BUT) / slope[i] for i, t in enumerate(first)]
        if max(abs(a - b) for a, b in zip(t_series, first)) > 0.05:
            sys.exit("pair %s: the second Newton step on the bubble pressure still moves a boiling temperature by more than 0.05 K" % pid)
        t3, x_aq, x_org, off = three_phase(case, "nButanol", 366, P_BUT, "0.8")
        if off > 1e-4:
            sys.exit("pair %s: the layers at %.3f K do not have one bubble pressure (%.2g)" % (pid, t3, off))
        pairs.append({"id": pid, "numbers": numbers, "fittedTo": name, "fitSets": sets, **values, "engine": engine, "layers": layers,
                      "tSeries": [r7(t) for t in t_series], "tThree": r7(t3), "xAqThree": r7(x_aq), "xOrgThree": r7(x_org)})

    m_b, m_w = molar_mass("nButanol"), molar_mass("water")
    w = lambda x: x * m_b / (x * m_b + (1 - x) * m_w)
    for p in pairs:
        at = {r["T"]: r for r in p["layers"]}
        aq, org, one = [], [], 0
        for r in ties:
            got = at[r["T"]]
            if got["xAq"] is None:
                one += 1
                continue
            aq.append(100 * (w(got["xAq"]) / w(r["xAq"]) - 1))
            org.append(100 * ((1 - w(got["xOrg"])) / (1 - w(r["xOrg"])) - 1))
        ds = [abs(a - r["T"]) for a, r in zip(p["tSeries"], series)]
        dh = [abs(p["tThree"] - t) for t in sorted({r["T"] for r in hetero})]
        mean = lambda v: sum(abs(a) for a in v) / len(v)
        p["score"] = {"lines": len(ties), "oneLiquid": one, "aqMean": r7(mean(aq)), "aqMax": r7(max(abs(a) for a in aq)), "aqBias": r7(sum(aq) / len(aq)),
                      "orgMean": r7(mean(org)), "orgMax": r7(max(abs(a) for a in org)), "seriesMean": r7(mean(ds)), "seriesMax": r7(max(ds)), "heteroMean": r7(mean(dh)), "heteroMax": r7(max(dh))}
    return {"case": "props/curation/curate14_nrtl_butanol_water", "files": len({r["file"] for r in ties}), "fitFiles": sorted(fit_ties), "tieLines": ties, "series": series, "hetero": hetero,
            "heteroFit": FIT_HETERO[len("nButanol-water-bubble-"):-4], "pairs": pairs}


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1075_"))
    try:
        return {
            "_comment": "RECORDED native runs by bin/curate/c1075_network_rows.py, and literature rows typed there with their pages; --check re-runs. Do not edit.",
            "molarMass": {c: molar_mass(c) for c in ("ethylAcetate", "water", "nButanol")},
            "ester": ester(tmp), "butanol": butanol(tmp),
        }
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1, ensure_ascii=False) + "\n"
    text = re.sub(r"\{\s+([^{}\[\]]+?)\s+\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)) + " }", text)
    text = re.sub(r"\[\s+([^{}\[\]]+?)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m.group(1)) + "]", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1075_network_rows: %s is stale; run bin/curate/c1075_network_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
