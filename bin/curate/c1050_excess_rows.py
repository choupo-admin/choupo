#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1050_excess_rows -- writes gui/src/ui/methods/excessPropertiesTable.json from native runs.

The chapter `excess-properties` (BACKLOG C1050, part 1) reads here every number
that the engine gives it.  The mixture is ethanol + water on the catalogue's
NRTL pair.  Two props cases are written into a scratch folder:

  states    activityCoefficients at 298.15 K and 21 compositions, and at x = 0.5 and
            323.15 and 348.15 K; each also 1 K and 0.5 K on either side.  The curve
            in temperature and the states of the measured heats are those of
            c1040_calorimetry_rows.py, which the page reads from its table
  pure      propertyPoint of each pure liquid at 298.15 K and 1 atm (heat
            capacity, vapor pressure, density) and of their equimolar liquid
            (density; bubble temperature at 1 atm, with the pair and as an ideal
            solution)

and steady/flowsheets/tank01_two_feeds is run twice, as an adiabatic mixer of
0.5 kmol/h of pure water and 0.5 kmol/h of pure ethanol, both at 298.15 K: once on
its own ideal liquid, once on the NRTL pair.  The table keeps the temperature of the
outlet, the line of the run about the heat of mixing and the entropy generated.

DECLARED ARITHMETIC ON THE ENGINE'S ROWS, done here and nowhere else:
  gE    = R T sum x ln(gamma)
  hE    = -R T^2 d(gE/RT)/dT, the central difference over 2 K
  slope = d(gE/RT)/dx at x = 0.5, the central difference over 0.02
  v     = M/rho, with M from the molar masses of the two records
`stepCheck` holds the largest change of hE over all the states when the step in
temperature is halved.

  python3 bin/curate/c1050_excess_rows.py            write the table
  python3 bin/curate/c1050_excess_rows.py --check    refuse a stale table

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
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
MIXER = "steady/flowsheets/tank01_two_feeds"
OUT = ROOT / "gui/src/ui/methods/excessPropertiesTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
R = 8.314462618
ATM = 101325
T0, X0, DX = 298.15, 0.5, 0.01
XS = [0.025] + [round(0.05 * i, 2) for i in range(1, 20)] + [0.975]
SECOND = (323.15, 348.15)
NRTL = "{ model NRTL; binaryParameters { ethanol-water { } } }"
STEPS = (("lo", -1.0), ("lh", -0.5), ("at", 0.0), ("hh", 0.5), ("hi", 1.0))


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(program, case):
    p = subprocess.run([str(binary(program))], cwd=case, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit("%s in %s failed (rc %d): %s" % (program, case, p.returncode, (p.stdout + p.stderr)[-600:]))
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", p.stdout, flags=re.S)
    return json.loads(m.group(1)), p.stdout


def props(tmp, name, liquid, ops):
    """One choupoProps case on ethanol + water; gives {op: {key: value}}."""
    case = tmp / name
    (case / "system").mkdir(parents=True)
    (case / "constant").mkdir()
    (case / "system/controlDict").write_text('application choupoProps;\ndescription "%s";\nverbosity 1;\n' % name)
    (case / "system/propsDict").write_text("operations\n(\n%s\n);\n" % "\n".join(ops))
    (case / "constant/thermoPhysPropDict").write_text(
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\ncomponents ( ethanol water );\nequilibrium { formulation gammaPhi; "
        "liquid { activityModel %s standardState pureLiquid; } vapour { fugacityModel idealGas; } }\n" % liquid)
    return {o["name"]: o["diagnostics"] for o in run("choupoProps", case)[0]["operationResults"]}


def r6(v):
    return float("%.6g" % v)


def states(tmp):
    """The excess functions at every (T, x), and what halving the step does to them."""
    want = {"byX": [(T0, x) for x in XS], "second": [(T, X0) for T in SECOND],
            "beside": [(T0, X0 - DX), (T0, X0 + DX)]}
    keys = sorted({s for v in want.values() for s in v})
    ops = ["{ name s%d%s; type activityCoefficients; temperature %.2f K; composition { ethanol %r; water %r; } }" % (i, tag, T + dT, x, round(1 - x, 6))
           for i, (T, x) in enumerate(keys) for tag, dT in STEPS]
    k = props(tmp, "states", NRTL, ops)
    row, change = {}, 0.0
    for i, (T, x) in enumerate(keys):
        g = {t: x * math.log(k["s%d%s" % (i, t)]["gamma_ethanol"]) + (1 - x) * math.log(k["s%d%s" % (i, t)]["gamma_water"]) for t, _ in STEPS}
        h, half = (-R * T * T * (g[b] - g[a]) / span for a, b, span in (("lo", "hi", 2.0), ("lh", "hh", 1.0)))
        change = max(change, abs(h - half))
        d = k["s%dat" % i]
        row[(T, x)] = {"T": T, "x": x, "gamma1": r6(d["gamma_ethanol"]), "gamma2": r6(d["gamma_water"]), "gE_RT": r6(g["at"]),
                       "gE": r6(R * T * g["at"]), "hE": r6(h)}
        row[(T, x)]["raw"] = g["at"]
    slope = (row[(T0, X0 + DX)]["raw"] - row[(T0, X0 - DX)]["raw"]) / (2 * DX)
    for r in row.values():
        del r["raw"]
    out = {name: [row[s] for s in v] for name, v in want.items() if name != "beside"}
    return {"state": row[(T0, X0)], **out, "slope": r6(slope), "stepCheck": {"step": 1.0, "halved": 0.5, "hE": float("%.2g" % change)}}


def pure(tmp):
    def point(name, x, keys):
        return "{ name %s; type propertyPoint; state { T %.2f K; P %d Pa; composition { ethanol %r; water %r; } } properties ( %s ); }" % (name, T0, ATM, x, round(1 - x, 6), " ".join(keys))
    molar = {c: float(re.search(r"^MW\s+([0-9.]+);", (ROOT / ("data/standards/components/%s.dat" % c)).read_text(), flags=re.M).group(1)) for c in ("ethanol", "water")}
    ops = [point(c, x, ("Cp_liquid_" + c, "Psat_" + c, "rho_liquid_kernel")) for c, x in (("ethanol", 1.0), ("water", 0.0))]
    k = props(tmp, "pure", NRTL, ops + [point("mix", X0, ("T_bubble", "rho_liquid_kernel"))])
    ideal = props(tmp, "idealLiquid", "ideal;", [point("mix", X0, ("T_bubble",))])

    def volume(op, x):                                                   # cm3/mol
        return r6(1000 * (x * molar["ethanol"] + (1 - x) * molar["water"]) / k[op]["rho_liquid_kernel"])
    rows = {c: {"M": molar[c], "cp": r6(k[c]["Cp_liquid_" + c]), "Psat": r6(k[c]["Psat_" + c]), "v": volume(c, x)} for c, x in (("ethanol", 1.0), ("water", 0.0))}
    return {"pure": rows, "mixtureVolume": volume("mix", X0),
            "boiling": {"P": ATM, "x": X0, "nrtl": r6(k["mix"]["T_bubble"]), "ideal": r6(ideal["mix"]["T_bubble"])}}


def mixers(tmp):
    """The adiabatic mixer as shipped (ideal liquid) and on the pair; the line of the log about the heat of mixing, as printed."""
    def one(name, liquid):
        case = tmp / ("mixer_" + name)
        shutil.copytree(ROOT / "tutorials" / MIXER, case, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "propertyManifest"))
        for feed, comp in (("feedA", "water"), ("feedB", "ethanol")):
            f = case / "0" / feed
            text, n = re.subn(r"componentMolarFlows\s*\{[^}]*\}", "componentMolarFlows { %s 0.5 kmol/h; }" % comp, f.read_text())
            text, m = re.subn(r"\bT\s+[0-9.]+\s*K?;", "T %.2f K;" % T0, text)
            if n != 1 or m != 1:
                sys.exit("%s/0/%s changed its form: %d flow blocks, %d temperatures" % (MIXER, feed, n, m))
            f.write_text(text)
        f = case / "constant/thermoPhysPropDict"
        text, n = re.subn(r"activityModel\s+ideal;", "activityModel %s" % liquid, f.read_text())
        if n != 1:
            sys.exit("%s declares no ideal activity model" % MIXER)
        f.write_text(text)
        res, log = run("choupoSolve", case)
        line = next(s for s in log.splitlines() if "H^E: omitted" in s)
        with open(case / "reports/balances/entropyBalance_byUnit.csv") as f:
            made = next(r for r in csv.DictReader(f) if r["unit"] == "tank")["S_gen_W_per_K"]
        flow = 1000 * res["streams"]["outlet"]["F"]                      # kmol/s to mol/s
        return {"liquid": name, "T_out": r6(res["streams"]["outlet"]["T"]), "sGen": float("%.5g" % (float(made) / flow)), "line": re.sub(r"^\[properties\]\s*", "", line).strip()}
    return [one("ideal", "ideal;"), one("NRTL", NRTL)]


def build():
    tmp = Path(tempfile.mkdtemp(prefix="c1050_"))
    try:
        return {"_comment": "RECORDED native runs by bin/curate/c1050_excess_rows.py; --check re-runs. Do not edit.",
                "mixerCase": MIXER, **states(tmp), **pure(tmp), "mixers": mixers(tmp)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main(argv):
    text = json.dumps(build(), indent=1) + "\n"
    text = re.sub(r"\{\s+((?:\"\w+\": [-0-9.e]+,?\s*)+)\}", lambda m: "{ " + re.sub(r"\s+", " ", m.group(1)).strip() + " }", text)
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1050_excess_rows: %s is stale; run bin/curate/c1050_excess_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
