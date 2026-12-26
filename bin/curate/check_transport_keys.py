#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a transport key of the property bench answers only for its own phase
(BACKLOG C742).

    bin/curate/check_transport_keys.py

THE REAL DEFECT IT WOULD CATCH.  `viscosity` is the VAPOUR viscosity.  Asked of
ethylene glycol at 298.15 K and 1 bar, a liquid that boils near 470 K, it
answered 6.74e-6 Pa s at exit 0, and `propertyPoint` added that number unasked
to every liquid point: 48 golden rows pinned the vapour viscosity of a liquid.

WHAT IT RUNS: one package (water, ethylene glycol, ammonia, and the air of
tutorials/props/heat/psychro02_air_water) in a temporary directory.
  (a) a vapour key asked of a liquid is REFUSED, at exit 1, naming the key, the
      phase that owns it and the saturation pressure that placed the state;
      pure (glycol) and mixed (water + glycol, placed by the flash);
  (b) a liquid key asked of a vapour is refused the same way (ammonia at
      298.15 K and 1 bar), and answers with `liquidAt saturation;`, giving the
      value the same liquid has at 20 bar, where it IS a liquid;
  (c) `propertyPoint` on a liquid publishes no `viscosity` and no
      `thermal_conductivity`, and says why; on a gas it publishes both;
  (d) a word `liquidAt` does not know is refused.

WHAT IT DOES NOT CHECK: whether a value is right (check_transport_correlations,
check_transport_records); the keys that name their own system and read no
composition (`D_gas`, `D_L_inf_<solute>_in_<solvent>`), which carry no phase.
"""
import re
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402
import json  # noqa: E402

ROOT = gatekit.repo
LABEL = "check_transport_keys"
AIR = "tutorials/props/heat/psychro02_air_water/constant/components/air.dat"
SCAN_ROOTS = ("src", AIR)

PACKAGE = """recordType    thermophysicalPropertySystem;
schemaVersion 1;
components ( water air ethyleneGlycol NH3 );
equilibrium
{
    formulation gammaPhi;
    liquid { activityModel { model ideal; } standardState pureLiquid; }
    vapour { fugacityModel idealGas; }
}
transport
{
    vapour
    {
        viscosity           { model Chung; }
        thermalConductivity { model modifiedEucken; }
        diffusivity         { model Fuller; }
    }
    liquid
    {
        viscosity { }
        thermalConductivity { }
        diffusivity { returns infiniteDilution; infiniteDilution { default { model WilkeChang; } } }
    }
}
"""
RESULT = re.compile(r"<<<Choupo:result-begin>>>\n(.*?)<<<Choupo:result-end>>>", re.S)


def ask(ops):
    """Run one propsDict; (exit code, output, {operation: diagnostics})."""
    with tempfile.TemporaryDirectory(prefix="transportKeys.") as d:
        case = Path(d) / "case"
        (case / "system").mkdir(parents=True)
        (case / "constant" / "components").mkdir(parents=True)
        shutil.copy(ROOT / AIR, case / "constant" / "components" / "air.dat")
        (case / "system" / "controlDict").write_text("application choupoProps;\nverbosity 2;\n")
        (case / "constant" / "thermoPhysPropDict").write_text(PACKAGE)
        (case / "system" / "propsDict").write_text("operations\n(\n" + "\n".join(ops) + "\n);\n")
        code, txt = gatekit.run(gatekit.binary("choupoProps"), case)
    m = RESULT.search(txt)
    res = json.loads(m.group(1)) if m else {}
    return code, txt, {o["name"]: o["diagnostics"] for o in res.get("operationResults", [])}


def point(name, comp, keys, T=298.15, P="1 bar", state="", more=""):
    return (f"  {{ name {name}; type propertyPoint; state {{ T {T} K; P {P}; {state} "
            f"composition {{ {comp} }} }} {more} properties ( {keys} ); }}")


def refused(fails, tag, op, *words):
    code, txt, _ = ask([op])
    if code == 0:
        fails.append(f"({tag}) answered at exit 0: {op.strip()[:150]}")
        return
    flat = " ".join(txt.split())
    for w in words:
        if w not in flat:
            fails.append(f"({tag}) the refusal does not say `{w}`")


def phase_arms(fails):
    glycol, nh3 = "ethyleneGlycol 1.0;", "NH3 1.0;"
    for key in ("viscosity", "mu", "thermal_conductivity", "k_gas"):
        refused(fails, "a", point("p", glycol, key),
                f"property '{key}' belongs to the VAPOUR", "in the LIQUID",
                "the saturation pressure of ethyleneGlycol")
    refused(fails, "a", point("p", "water 0.7; ethyleneGlycol 0.3;", "viscosity"),
            "belongs to the VAPOUR", "isothermal flash")
    for key in ("viscosity_liquid", "mu_L", "thermal_conductivity_liquid", "k_L"):
        refused(fails, "b", point("p", "water 1.0;", key, T=400),
                f"property '{key}' belongs to the LIQUID", "in the VAPOUR",
                "the saturation pressure of water", "liquidAt saturation;")
    refused(fails, "b", point("p", "water 0.5; air 0.5;", "viscosity_liquid", T=400),
            "belongs to the LIQUID", "isothermal flash")
    refused(fails, "d", point("p", nh3, "viscosity_liquid", state="liquidAt boiling;"),
            "`liquidAt boiling;` is not a word")

    code, txt, d = ask([
        point("declared", nh3, "viscosity_liquid", state="liquidAt saturation;"),
        point("pressed", nh3, "viscosity_liquid", P="20 bar"),
        point("glycol", glycol, "viscosity_liquid"),
        point("gas", "air 1.0;", "viscosity")])
    if code != 0:
        fails.append(f"(b, c) the four points that should answer exit {code}")
        return
    a, b = d["declared"]["viscosity_liquid"], d["pressed"]["viscosity_liquid"]
    if a != b:
        fails.append(f"(b) the saturated liquid of ammonia reads {a} at 1 bar and {b} at 20 bar")
    for k in ("viscosity", "thermal_conductivity"):
        if k in d["glycol"]:
            fails.append(f"(c) propertyPoint publishes `{k}` = {d['glycol'][k]} for liquid glycol")
        if k not in d["gas"]:
            fails.append(f"(c) propertyPoint omits `{k}` for air")
        if f"[propertyPoint] key `{k}` omitted" not in txt:
            fails.append(f"(c) the omission of `{k}` is not said")


def main():
    fails = []
    try:
        phase_arms(fails)
    except gatekit.GateRefusal as e:
        fails.append(str(e))
    return gatekit.verdict(LABEL, fails, (
        "a vapour key asked of a liquid and a liquid key asked of a vapour are refused by"
        " name (pure and mixed), `liquidAt saturation` reads the saturated liquid, and"
        " propertyPoint adds no vapour property to a liquid point"))


if __name__ == "__main__":
    sys.exit(main())
