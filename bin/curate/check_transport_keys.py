#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a transport key of the property bench answers only for its own phase,
and a group is the numbers it says it is made of (BACKLOG C742, C740).

    bin/curate/check_transport_keys.py

THE REAL DEFECT IT WOULD CATCH.  `viscosity` is the VAPOUR viscosity.  Asked of
ethylene glycol at 298.15 K and 1 bar, a liquid that boils near 470 K, it
answered 6.74e-6 Pa s at exit 0, and `propertyPoint` added that number unasked
to every liquid point: 48 golden rows pinned the vapour viscosity of a liquid.

And for the groups (C740): a Prandtl number on the MOLAR heat capacity is 0.11
for water instead of 6.15, a Schmidt number on the pair of the first two
components is another pair's; both are plausible numbers at exit 0.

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
  (d) a word `liquidAt` does not know is refused;
  (e) every group equals, to 3e-11 (four numbers printed to 12 digits), the quotient written HERE of the inputs the
      same run publishes under their own keys, with cp per mass rebuilt from
      the molar key and the molar mass of the record; the values of water,
      glycol and air at 298.15 K stand within 0.5 % of the hand table of
      docs/design/c721-dimensionless-groups.md, section 2.1;
  (f) water on IF97 takes cp from the formulation (4181.6 J/(kg K) at 298.15 K,
      4196.9 at 353.15 K, where the record's constant gives 4190.9 at both), and
      on the saturated liquid at 1 bar and 400 K it answers;
  (g) a refused input refuses the group, naming both (ammonia's record has no
      liquid conductivity; a component not in the gas has no effective
      diffusivity; a solute in a liquid that is not its solvent);
  (i) `MW` of humid air (0.99 air + 0.01 water: 0.99 * 28.96 + 0.01 * 18.015 =
      28.85055 kg/kmol by hand) is the mole-fraction mean of the records and
      `MW_water` the record's own, whatever the state; `MW_<name>` of a component
      the package does not hold is refused (C656, C665: a latent heat per
      kilogram or a percentage of density would divide by a typed number);
  (h) Re and Pe are refused without `scales {}`, and `scales {}` without a key
      that reads it.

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

MW = {"water": 18.015, "ethyleneGlycol": 62.068, "air": 28.96}   # g/mol, the records'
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


def ask(ops, package=PACKAGE):
    """Run one propsDict; (exit code, output, {operation: diagnostics})."""
    with tempfile.TemporaryDirectory(prefix="transportKeys.") as d:
        case = Path(d) / "case"
        (case / "system").mkdir(parents=True)
        (case / "constant" / "components").mkdir(parents=True)
        shutil.copy(ROOT / AIR, case / "constant" / "components" / "air.dat")
        (case / "system" / "controlDict").write_text("application choupoProps;\nverbosity 2;\n")
        (case / "constant" / "thermoPhysPropDict").write_text(package)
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


def close(fails, tag, what, got, want, rel):
    if not abs(got - want) <= rel * abs(want):
        fails.append(f"({tag}) {what} = {got}, want {want} within {rel:g}")


def group_arms(fails):
    pair = "ethyleneGlycol_in_water"
    liq = ("viscosity_liquid thermal_conductivity_liquid rho_liquid_kernel cp_mass_liquid "
           "kinematic_viscosity_liquid nu_L thermal_diffusivity_liquid alpha_L Pr_liquid ")
    dil = (f"D_L_inf_{pair} Sc_liquid_{pair} Le_liquid_{pair} Pe_mass_liquid_{pair} "
           "Re_liquid Pe_heat_liquid")
    gas = ("viscosity thermal_conductivity Cp_ig v_molar rho_vapour cp_mass_vapour "
           "kinematic_viscosity nu thermal_diffusivity alpha Pr ")
    u, L = 0.05, 0.025
    scales = "scales { velocity 0.05 m/s; length 25 mm; }"
    code, txt, d = ask([
        point("water", "water 1.0;", liq + "Cp_liquid_water " + dil, more=scales),
        point("glycol", "ethyleneGlycol 1.0;", liq + "Cp_liquid_ethyleneGlycol"),
        point("air", "air 1.0;", gas + "Re Pe_heat", more=scales),
        point("wet", "air 0.99; water 0.01;",
              gas + "D_G_effective_water Sc_gas_water Le_gas_water Pe_mass_gas_water", more=scales)])
    if code != 0:
        fails.append(f"(e) the points of the groups exit {code}: {txt[-400:]}")
        return
    same = lambda n, k, want: close(fails, "e", f"{n} {k}", d[n][k], want, 3.0e-11)
    for n, c in (("water", "water"), ("glycol", "ethyleneGlycol")):
        o = d[n]
        mu, k, rho, cp = (o[q] for q in ("viscosity_liquid", "thermal_conductivity_liquid",
                                         "rho_liquid_kernel", "cp_mass_liquid"))
        close(fails, "e", f"{n} cp_mass_liquid", cp, o[f"Cp_liquid_{c}"] / (MW[c] / 1000), 5.0e-4)
        for a in ("kinematic_viscosity_liquid", "nu_L"):
            same(n, a, mu / rho)
        for a in ("thermal_diffusivity_liquid", "alpha_L"):
            same(n, a, k / rho / cp)
        same(n, "Pr_liquid", cp * mu / k)
    o = d["water"]
    mu, k, rho, cp = (o[q] for q in ("viscosity_liquid", "thermal_conductivity_liquid",
                                     "rho_liquid_kernel", "cp_mass_liquid"))
    D = o[f"D_L_inf_{pair}"]
    same("water", f"Sc_liquid_{pair}", mu / rho / D)
    same("water", f"Le_liquid_{pair}", k / (rho * cp) / D)
    same("water", f"Pe_mass_liquid_{pair}", u * L / D)
    same("water", "Re_liquid", rho * u * L / mu)
    same("water", "Pe_heat_liquid", u * L * rho * cp / k)
    for n, M in (("air", MW["air"]), ("wet", 0.99 * MW["air"] + 0.01 * MW["water"])):
        o = d[n]
        mu, k, rho, cp = (o[q] for q in ("viscosity", "thermal_conductivity", "rho_vapour", "cp_mass_vapour"))
        close(fails, "e", f"{n} rho_vapour", rho, M / 1000 / o["v_molar"], 1.0e-5)
        close(fails, "e", f"{n} cp_mass_vapour", cp, o["Cp_ig"] / (M / 1000), 1.0e-5)
        for a in ("kinematic_viscosity", "nu"):
            same(n, a, mu / rho)
        for a in ("thermal_diffusivity", "alpha"):
            same(n, a, k / (rho * cp))
        same(n, "Pr", cp * mu / k)
    same("air", "Re", d["air"]["rho_vapour"] * u * L / d["air"]["viscosity"])
    same("air", "Pe_heat", u * L / d["air"]["alpha"])
    D = d["wet"]["D_G_effective_water"]
    same("wet", "Sc_gas_water", mu / (rho * D))
    same("wet", "Le_gas_water", k / (rho * cp) / D)
    same("wet", "Pe_mass_gas_water", u * L / D)
    for n, key, want in (("water", "Pr_liquid", 6.15), ("water", "nu_L", 8.93e-7),
                         ("water", "alpha_L", 1.45e-7), ("water", f"Sc_liquid_{pair}", 651),
                         ("water", f"Le_liquid_{pair}", 106), ("water", "Re_liquid", 1400),
                         ("glycol", "Pr_liquid", 159), ("glycol", "nu_L", 1.53e-5),
                         ("air", "Pr", 0.690), ("air", "nu", 1.59e-5), ("air", "alpha", 2.30e-5)):
        close(fails, "e", f"{n} {key} (hand table)", d[n][key], want, 5.0e-3)
    if "Pr_liquid = cp mu / k" not in txt or "the package's vapour model Chung" not in txt:
        fails.append("(e) the run does not print a group's formula and the source of its inputs")

    code, txt, d = ask([point("cold", "water 1.0;", "cp_mass_liquid Pr_liquid"),
                        point("hot", "water 1.0;", "cp_mass_liquid Pr_liquid", T=353.15),
                        point("sat", "water 1.0;", "Pr_liquid rho_liquid_kernel", T=400,
                              state="liquidAt saturation;")],
                       PACKAGE.replace("transport\n{", "pureFluids { water { method IF97; } }\ntransport\n{", 1))
    if code != 0:
        fails.append(f"(f) water on IF97 exits {code}: {txt[-400:]}")
    else:
        close(fails, "f", "IF97 cp_mass_liquid, 298.15 K", d["cold"]["cp_mass_liquid"], 4181.6, 1.0e-3)
        close(fails, "f", "IF97 cp_mass_liquid, 353.15 K", d["hot"]["cp_mass_liquid"], 4196.9, 1.0e-3)
        if "cp = " not in txt or "the formulation IF97 at the liquid state" not in txt:
            fails.append("(f) the source of the IF97 heat capacity is not printed")

    refused(fails, "a", point("p", "ethyleneGlycol 1.0;", "Pr"), "property 'Pr' belongs to the VAPOUR")
    refused(fails, "b", point("p", "water 1.0;", "Pr_liquid", T=400),
            "property 'Pr_liquid' belongs to the LIQUID")
    refused(fails, "g", point("p", "NH3 1.0;", "Pr_liquid", P="20 bar"),
            "property 'Pr_liquid' needs the liquid's thermal conductivity, which is refused",
            "NH3")
    refused(fails, "g", point("p", "air 1.0;", "Sc_gas_water"),
            "property 'Sc_gas_water' needs the vapour's diffusivity, which is refused")
    refused(fails, "g", point("p", "ethyleneGlycol 1.0;", f"Sc_liquid_{pair}"),
            f"property 'Sc_liquid_{pair}' needs the liquid's diffusivity, which is refused",
            "the composition holds no water")
    code, txt, d = ask([point("wet", "air 0.99; water 0.01;", "MW MW_water MW_air"),
                        point("glycol", "ethyleneGlycol 1.0;", "MW")])
    if code != 0:
        fails.append(f"(i) the molar masses exit {code}: {txt[-400:]}")
    else:
        for n, key, want in (("wet", "MW", 28.85055), ("wet", "MW_water", 18.015), ("wet", "MW_air", 28.96),
                             ("glycol", "MW", 62.06784)):
            close(fails, "i", f"{n} {key} (by hand)", d[n][key], want, 1.0e-10)
        if '"MW":"kg/kmol"' not in txt.replace(" ", ""):
            fails.append("(i) the result does not give the unit of MW")
    refused(fails, "i", point("p", "water 1.0;", "MW_ethanol"), "unknown property 'MW_ethanol'")
    refused(fails, "h", point("p", "water 1.0;", "Re_liquid"), "declare the flow's two scales")
    refused(fails, "h", point("p", "water 1.0;", "Pr_liquid", more=scales),
            "scales: nothing in `properties` reads them")


def main():
    fails = []
    try:
        phase_arms(fails)
        group_arms(fails)
    except gatekit.GateRefusal as e:
        fails.append(str(e))
    return gatekit.verdict(LABEL, fails, (
        "a vapour key asked of a liquid and a liquid key asked of a vapour are refused by"
        " name (pure and mixed), `liquidAt saturation` reads the saturated liquid, and"
        " propertyPoint adds no vapour property to a liquid point; every transport group is the"
        " quotient of the inputs the run publishes, water's cp on IF97 is the formulation's,"
        " and a refused input refuses the group by name"))


if __name__ == "__main__":
    sys.exit(main())
