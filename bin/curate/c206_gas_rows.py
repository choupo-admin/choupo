#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c206_gas_rows -- writes gui/src/ui/methods/gasEmissionsTable.json from native runs.

The chapter `gas-emissions` (BACKLOG C206) reads here every number that the engine
gives it.  Every case is a copy in a temporary folder; no shipped case changes.

  streams    the purge of `hda` and the gas of the flash drum of `acetonePlant`, run
             here (under a second each); the flash gas of the ammonia plant is read
             from the table of the sister chapter and held to the plant's golden
  burn       the purge burned with air in an adiabatic `gibbsReactor` (from gibbs05) at
             six air ratios, 298.15 K: temperature, dry gas, oxygen, equilibrium NO
  heat       the same reactor held at 423.15 K (air ratios 1.15 and 2.5) and at 1123.15 K,
             and methane alone at 423.15 K: heat given off
  noAt       equilibrium NO of the burned purge held at four temperatures, air ratio 2.5
  left       a `conversionReactor` with four combustion reactions, benzene and toluene
             DECLARED 99.99 % destroyed, at seven air ratios: what the dilution does
  lean       air with 1 to 20 g/Nm3 of acetone: adiabatic, and held at 1073.15 K
  clock      `choupoBatch`, from nox01: thermal NO in lean burned hydrogen/air gas that
             starts without radicals, for 600 s at seven temperatures, with the
             ceiling from an isothermal `gibbsReactor` on the same species records
  ammonia    the 16 vessels of nox02 from 1000 K up, read from its golden, not run
  cold       an `isothermalFlash` of the acetone gas: temperatures at three pressures
  wash       packedAbsorber02 with another bed height or water flow
  dust, tsa  cyclone01, bagFilter01 and tsa01 as shipped

mg/Nm3 is recorder arithmetic: kmol/h x M x 1e6 over 22.414 Nm3/kmol x dry kmol/h.

  python3 bin/curate/c206_gas_rows.py            write the table (about half a minute)
  python3 bin/curate/c206_gas_rows.py --check    run everything again and compare

Binaries: this tree's if built, else those of CHOUPO_BIN (default: the primary
checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import re
import shutil
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from c206_effluent_rows import ATM, ROOT, TUT, Copy, golden_flow, r5, r7, run, text_of  # noqa: E402

OUT = ROOT / "gui/src/ui/methods/gasEmissionsTable.json"
SISTER = ROOT / "gui/src/ui/methods/effluentTreatmentTable.json"
MOLAR = 22.414                               # Nm3 per kmol at 273.15 K and 101.325 kPa
R = 8.314462618

#  atoms of C, H, O, N
ATOMS = {"CH4": (1, 4, 0, 0), "H2": (0, 2, 0, 0), "benzene": (6, 6, 0, 0), "toluene": (7, 8, 0, 0), "acetone": (3, 6, 1, 0), "O2": (0, 0, 2, 0), "N2": (0, 0, 0, 2),
         "CO": (1, 0, 1, 0), "CO2": (1, 0, 2, 0), "water": (0, 2, 1, 0), "NO": (0, 0, 1, 1), "H": (0, 1, 0, 0), "O": (0, 0, 1, 0), "OH": (0, 1, 1, 0), "N2O": (0, 0, 1, 2)}


def oxygen_for(flows):
    """kmol/h of O2 that burn `flows` to CO2 and water."""
    return sum(n * (ATOMS[c][0] + ATOMS[c][1] / 4 - ATOMS[c][2] / 2) for c, n in flows.items())


def write_stream(path, flows, t, p=ATM):
    path.write_text("componentMolarFlows\n{\n%s}\nT %.8g K;\nP %.8g Pa;\n" % ("".join("    %s %.12g kmol/h;\n" % kv for kv in flows.items() if kv[1] > 0), t, p))


def flows_of(res, stream):
    s = res["streams"][stream]
    return {c: 3600 * s["F"] * x for c, x in s["composition"].items()}


def dry(flows):
    return sum(v for c, v in flows.items() if c != "water")


def mg(kmol, mass, dry_kmol):
    return kmol * mass * 1e6 / (MOLAR * dry_kmol)


# ---- streams ------------------------------------------------------------------------------------------

def streams():
    out = {}
    for case, stream in (("hda", "Purge"), ("acetonePlant", "flashGas")):
        with Copy("plant/" + case) as c:
            res = run(c)
            s = res["streams"][stream]
            out[case] = {"kmol": {k: r7(v) for k, v in flows_of(res, stream).items() if v > 1e-9}, "mw": res["componentMolarMass"], "t": r5(s["T"]), "p": r7(s["P"]), "kg": r5(3600 * s["F_mass"])}
            out[case]["mw"] = {k: out[case]["mw"][k] for k in out[case]["kmol"]}
    row = next(r for r in json.loads(SISTER.read_text())["streams"] if (r["case"], r["stream"]) == ("ammoniaPEQ_baseCase", "FlashGas"))
    pin = golden_flow("ammoniaPEQ_baseCase", "FlashGas")
    if pin is None or abs(row["kmol"] / 3600 / pin - 1) > 1e-4:
        sys.exit("ammoniaPEQ_baseCase/FlashGas: %s kmol/h in the sister table, golden %s kmol/s" % (row["kmol"], pin))
    out["ammonia"] = {"kmol": row["kmol"], "kg": row["kg"], "nh3": row["species"]["NH3"], "t": row["t"]}
    return out


# ---- combustion ----------------------------------------------------------------------------------------

def furnace(feed, species, mode, t, unit="gibbsReactor", extra=""):
    """One reactor from gibbs05: feed at 298.15 K (or at `t` for `same`), 1 atm."""
    with Copy("steady/gibbs/gibbs05_adiabatic_flame") as case:
        (case / "0/flueGas").unlink()
        (case / "constant/propertyManifest").unlink()
        t0 = t if mode == "same" else 298.15
        for s in ("feed", "flueGas"):
            write_stream(case / "0" / s, feed, t0)
        d = case / "constant/thermoPhysPropDict"
        d.write_text(re.sub(r"components\s*\([^)]*\);", "components ( %s );" % " ".join(species), d.read_text()))
        if unit == "gibbsReactor":
            body = "operation { T %.8g K; P %g Pa; %s elements ( C H O N ); species ( %s ); }" % (
                t, ATM, "mode adiabatic;" if mode == "adiabatic" else "", " ".join("{ name %s; atoms ( %d %d %d %d ); }" % ((s,) + ATOMS[s]) for s in species))
        else:
            body = extra
            (case / "constant/reactions").write_text("".join(
                "burn%s\n{\n    limitingReactant %s;\n    stoichiometry ( { component %s; nu -1; } { component O2; nu %g; } { component CO2; nu %d; } { component water; nu %g; } );\n}\n"
                % (f, f, f, -oxygen_for({f: 1}), ATOMS[f][0], ATOMS[f][1] / 2) if ATOMS[f][0] else
                "burn%s\n{\n    limitingReactant %s;\n    stoichiometry ( { component %s; nu -1; } { component O2; nu -0.5; } { component water; nu 1; } );\n}\n" % (f, f, f)
                for f in FUELS))
        (case / "system/flowsheetDict").write_text("units\n(\n    { name burner; type %s; in feed; outputs ( flueGas ); %s }\n);\n" % (unit, body))
        res = run(case)
        k = res["kpis"]["burner"]
        return res["streams"]["flueGas"]["T"], flows_of(res, "flueGas"), k, res["componentMolarMass"]


FUELS = ("CH4", "H2", "benzene", "toluene")
BURNED = FUELS + ("O2", "N2", "CO", "CO2", "water", "NO")
RATIOS = (2, 2.2, 2.5, 3, 3.5, 4)
DESTROYED = 0.9999                           # DECLARED for benzene and toluene, never a result


def with_air(fuel, ratio):
    o2 = ratio * oxygen_for(fuel)
    return dict(fuel, O2=o2, N2=o2 * 79 / 21)


def burn(job):
    purge, ratio, mode, t = job
    feed = with_air(purge, ratio)
    at, out, kpi, mw = furnace(feed, BURNED, mode, t)
    d = dry(out)
    row = {"ratio": ratio, "t": r5(at), "air": r5(feed["O2"] + feed["N2"]), "dry": r7(d), "wet": r7(sum(out.values())), "o2": r5(100 * out["O2"] / d), "co2": r7(out["CO2"]), "no": r5(out["NO"]), "noPpm": r5(1e6 * out["NO"] / d),
           "nox": r5(mg(out["NO"], mw["NO"] + 15.999, d)), "co": r5(mg(out["CO"], mw["CO"], d))}
    return dict(row, t=t, kW=r7(-kpi["Q_kW"])) if mode != "adiabatic" else row


def left(job):
    purge, ratio = job
    feed = with_air(purge, ratio)
    conv = " ".join("{ reaction burn%s; conversion %g; }" % (f, DESTROYED if f in ("benzene", "toluene") else 1) for f in FUELS)
    body = "operation { T 1123.15 K; conversions ( %s ); } reactions ( %s );" % (conv, " ".join("burn" + f for f in FUELS))
    _, out, kpi, mw = furnace(feed, [s for s in BURNED if s not in ("CO", "NO")], "held", 1123.15, "conversionReactor", body)
    d = dry(out)
    return {"ratio": ratio, "dry": r7(d), "wet": r7(sum(out.values())), "o2": r7(100 * out["O2"] / d), "benzene": r7(out["benzene"] * mw["benzene"]), "mg": r7(mg(out["benzene"], mw["benzene"], d)), "co2": r7(100 * out["CO2"] / d), "kW": r7(-kpi["Q_kW"]),
            "warm": r7(kpi["Q_sensible_kW"]), "react": r7(-kpi["Q_reaction_kW"]), "feed": r7(sum(feed.values())), "heatOf": {f: r5(-kpi["dHrxn_burn%s_kJ_per_mol" % f]) for f in FUELS}}


STRENGTHS = (1, 2, 5, 10, 20)
HOLD = 1073.15


def lean(g):
    ac = g * 1000 * MOLAR / 58.08 / 1000        # kmol/h of acetone in 1000 kmol/h of air
    feed = {"acetone": ac, "O2": 210.0, "N2": 790.0}
    species = ("acetone", "CH4", "O2", "N2", "CO", "CO2", "water")
    t, out, _, mw = furnace(feed, species, "adiabatic", 600.0)
    q = furnace(feed, species, "held", HOLD)[2]["Q_kW"]
    return {"g": g, "kg": r5(ac * mw["acetone"]), "t": r5(t), "kW": r7(q), "co2": r5(out["CO2"] * mw["CO2"])}


# ---- thermal NO ------------------------------------------------------------------------------------------

POOL = {"H2": 0.000849, "O2": 0.056418, "N2": 0.656101, "water": 0.282572}      # of nox01, its radicals left out
CLOCK_T = (1300, 1400, 1500, 1650, 1800, 1950, 2125)


def clock(t):
    """Ppm of NO in the wet gas after 1, 10, 60 and 600 s, and at equilibrium; the time to half of that."""
    pool = sum(POOL.values())
    with Copy("batch/combustion/nox01_zeldovich_postflame") as case:
        names = ("H2", "O2", "N2", "water", "H", "O", "OH", "NO", "N2O")
        shutil.rmtree(case / "0")
        (case / "0").mkdir()
        for s in ("feed", "flueGas"):
            write_stream(case / "0" / s, POOL, t)
        (case / "constant/propertyManifest").unlink()
        (case / "constant/reactions").unlink()
        d = case / "constant/thermoPhysPropDict"
        d.write_text(re.sub(r"components\s*\([^)]*\);", "components ( %s );" % " ".join(names), d.read_text()))
        (case / "system/controlDict").write_text('application choupoSolve;\ndescription "the ceiling of thermal NO";\nverbosity 2;\n')
        (case / "system/flowsheetDict").write_text(
            "units\n(\n    { name burner; type gibbsReactor; in feed; outputs ( flueGas ); operation { T %g K; P %g Pa; elements ( H O N ); species ( %s ); } }\n);\n"
            % (t, ATM, " ".join("{ name %s; atoms ( %d %d %d ); }" % ((s,) + ATOMS[s][1:]) for s in names)))
        top = 1e6 * run(case)["kpis"]["burner"]["y_NO"]

    def history(end, every):
        with Copy("batch/combustion/nox01_zeldovich_postflame") as case:
            path = case / "0/internalStates/postflame"
            head = path.read_text().split("\nholdup\n")[0] + "\n"
            path.write_text(head + "holdup\n{\n T %g K;\n P 1.0 atm;\n V 0.001;\n totalMoles %.10g;\n molarComposition { %s %s }\n}\n" % (
                t, ATM * 0.001 / R / t / 1000, " ".join("%s %.10g;" % (c, x / pool) for c, x in POOL.items()), " ".join(c + " 0.0;" for c in ("H", "O", "OH", "HO2", "H2O2", "NO", "N", "N2O", "NH"))))
            path = case / "system/controlDict"
            text = path.read_text()
            for key, v in (("endTime", end), ("deltaT", every / 5), ("writeInterval", every)):
                text, n = re.subn(r"\b%s\s+[\d.e+-]+;" % key, "%s %g;" % (key, v), text)
                if n != 1:
                    sys.exit("nox01: `%s` left its controlDict" % key)
            path.write_text(text)
            run(case, "choupoBatch")
            with open(case / "trajectory.csv") as f:
                rows = list(csv.reader(f))
        cols = [i for i, h in enumerate(rows[0]) if ".n_" in h]
        no = next(i for i, h in enumerate(rows[0]) if h.endswith(".n_NO"))
        return [(float(r[0]), 1e6 * float(r[no]) / sum(float(r[i]) for i in cols)) for r in rows[1:]]

    def at(hist, when):
        q, v = min(hist, key=lambda h: abs(h[0] - when))
        if abs(q - when) > 1e-6 * max(1, when):
            sys.exit("nox01 at %g K: no print at %g s" % (t, when))
        return r5(v)

    short, long = history(10, 0.01), history(600, 1)
    half = next((q for q, v in short + long if v >= top / 2), None)
    return {"t": t, "top": r5(top), "s1": at(short, 1), "s10": at(short, 10), "s600": at(long, 600), "half": None if half is None else r5(half)}


def ammonia():
    """End states of nox02 from its golden: ppm of the gas."""
    got = {}
    for line in (TUT / "batch/combustion/nox02_millerbowman_denox/expected").read_text().splitlines():
        m = re.match(r"kpi\s+T(\d+)\s+(n_NO|n_NO2|n_NH3|n_N2O|totalMoles)_final\s+(\S+)", line)
        if m:
            got.setdefault(int(m[1]), {})[m[2]] = float(m[3])
    rows = []
    for t in sorted(got):
        q = got[t]
        if len(q) != 5:
            continue                             # the coldest vessel pins only some of its amounts
        ppm = lambda *c: 1e6 * sum(q[i] for i in c) / q["totalMoles"]
        rows.append({"t": t, "nox": round(ppm("n_NO", "n_NO2"), 2), "nh3": round(ppm("n_NH3"), 2), "n2o": round(ppm("n_N2O"), 2)})
    return rows


# ---- condense, wash, filter ---------------------------------------------------------------------------------

COLD = [(t, None) for t in (318, 293, 273, 253, 233, 213, 193, 183)] + [(t, p) for p in (ATM, 1e6) for t in (293, 273, 253, 233, 213, 193, 183)]


def cold(job):
    gas, t, p = job
    p = p or gas["p"]
    tmp = Path(tempfile.mkdtemp(prefix="c206g_"))
    try:
        case, src = tmp / "cold", TUT / "plant/acetonePlant"
        for d in ("0", "system"):
            (case / d).mkdir(parents=True)
        shutil.copytree(src / "constant", case / "constant")
        (case / "constant/propertyManifest").unlink()
        (case / "cold.cho").write_text("")
        (case / "system/controlDict").write_text('application choupoSolve;\ndescription "the acetone gas cooled";\nverbosity 2;\n')
        for s in ("gasIn", "cleanGas", "condensate"):
            write_stream(case / "0" / s, gas["kmol"], gas["t"], gas["p"])
        (case / "system/flowsheetDict").write_text(
            "units\n(\n    { name condenser; type isothermalFlash; in gasIn; outputs ( condensate cleanGas ); operation { T %g K; P %.8g Pa; } }\n);\n" % (t, p))
        res = run(case)
        out, liq, mw = flows_of(res, "cleanGas"), flows_of(res, "condensate"), res["componentMolarMass"]
        d = dry(out)
        return {"t": t, "p": r5(p / 1e5), "acetone": r5(out["acetone"] * mw["acetone"]), "back": round(1 - out["acetone"] / gas["kmol"]["acetone"], 7), "dry": r7(d), "mg": r5(mg(out["acetone"], mw["acetone"], d)),
                "carbon": r5(mg(3 * (out["acetone"] + out["isopropanol"]), 12.011, d)), "kW": r5(-res["kpis"]["condenser"]["Q_kW"]),
                "waterLeft": r5(out["water"]), "wet": r7(sum(out.values())), "xWater": r5(liq["water"] / sum(liq.values()) if sum(liq.values()) > 1e-9 else 0), "xAcetone": r5(liq["acetone"] / sum(liq.values()) if sum(liq.values()) > 1e-9 else 0)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


WASH = [(2, 120), (3, 120), (4, 120), (5, 120), (6, 120), (4, 200)]


def wash(job):
    height, water = job
    with Copy("steady/absorption/packedAbsorber02_NH3_air_water_adiabatic") as case:
        for path, old, new in ((case / "system/flowsheetDict", r"height\s+4\.0 m;", "height %g m;" % height), (case / "0/liquidIn", r"water\s+120 kmol/h;", "water %g kmol/h;" % water)):
            text, n = re.subn(old, new, path.read_text())
            if n != 1:
                sys.exit("packedAbsorber02: `%s` left %s" % (old, path.name))
            path.write_text(text)
        res = run(case)
        out, inn, liq, mw = flows_of(res, "gasOut"), flows_of(res, "gasIn"), flows_of(res, "liquidOut"), res["componentMolarMass"]
        return {"height": height, "water": water, "in": r5(mg(inn["NH3"], mw["NH3"], dry(inn))), "inKg": r5(inn["NH3"] * mw["NH3"]), "gh": r5(1000 * out["NH3"] * mw["NH3"]), "mg": r5(mg(out["NH3"], mw["NH3"], dry(out))),
                "dry": r7(dry(out)), "liquidKg": r5(sum(v * mw[c] for c, v in liq.items())), "nh3Kg": r5(liq["NH3"] * mw["NH3"]), "tOut": r5(res["kpis"]["scrubber"]["T_liquidOut_K"]), "hog": r5(res["kpis"]["scrubber"]["H_OG_NH3_m"])}


def dust():
    out = {}
    for name, unit in (("cyclone01_dust_removal", "cyclone"), ("bagFilter01_dust", "baghouse")):
        with Copy("steady/gas-solid/" + name) as case:
            res = run(case)
            k = res["kpis"][unit]
            d = 3600 * res["streams"]["feed"]["F"] * res["streams"]["feed"]["composition"]["N2"]
            out[unit] = {"dry": r7(d), "inKg": r5(3600 * k["solidsIn_mass"]), "outKg": r5(3600 * k["solidsEscaped_mass"]), "efficiency": r7(k["efficiency"]), "in": r5(3600e6 * k["solidsIn_mass"] / MOLAR / d), "out": r5(3600e6 * k["solidsEscaped_mass"] / MOLAR / d),
                         "dP": r5(k.get("dP_cyclone", k.get("dP_filter")))}
    return out


def tsa():
    with Copy("steady/separation/tsa01_co2_twin_bed") as case:
        s = run(case)["streams"]
        return {n: {"f": r7(3600 * s[k]["F"]), "co2": r7(s[k]["composition"]["CO2"])} for n, k in (("feed", "feed"), ("clean", "cleanHe"), ("rich", "regenerationGas"))}


# ---- the table -------------------------------------------------------------------------------------------------

def build():
    at = streams()
    purge, gas = at["hda"]["kmol"], at["acetonePlant"]
    with ThreadPoolExecutor(2) as pool:
        flames = list(pool.map(burn, [(purge, r, "adiabatic", 1300.0) for r in RATIOS]))
        heats = list(pool.map(burn, [(purge, 1.15, "held", 423.15), (purge, 2.5, "held", 423.15), (purge, 2.5, "held", 1123.15)]))
        held = list(pool.map(burn, [(purge, 2.5, "held", t) for t in (1000, 1123.15, 1300, 1500)]))
        lefts = list(pool.map(left, [(purge, r) for r in (1.2,) + RATIOS]))
        leans = list(pool.map(lean, STRENGTHS))
        clocks = list(pool.map(clock, CLOCK_T))
        colds = list(pool.map(cold, [(gas, t, p) for t, p in COLD]))
        washes = list(pool.map(wash, WASH))
    q = furnace({"CH4": 1.0, "O2": 4.0, "N2": 4 * 79 / 21}, ("CH4", "O2", "N2", "CO", "CO2", "water"), "same", 423.15)[2]["Q_kW"]
    pick = lambda r, *k: {i: r[i] for i in k}
    return {
        "_comment": "RECORDED native runs by bin/curate/c206_gas_rows.py; --check re-runs. Do not edit.",
        "molar": MOLAR, "streams": at, "stoichiometricO2": r7(oxygen_for(purge)), "destroyed": DESTROYED,
        "burn": flames, "heat": [pick(r, "ratio", "t", "o2", "kW") for r in heats], "methaneKW": r5(-q), "noAt": [pick(r, "t", "noPpm") for r in held],
        "heatOf": lefts[0].pop("heatOf"), "left": [{k: v for k, v in r.items() if k != "heatOf"} for r in lefts], "hold": HOLD, "lean": leans, "clock": clocks, "ammonia": ammonia(), "cold": colds, "wash": washes, "dust": dust(), "tsa": tsa(),
    }


def main(argv):
    text = text_of(build())
    if "--check" in argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("c206_gas_rows: %s is stale; run bin/curate/c206_gas_rows.py" % OUT.relative_to(ROOT))
            return 1
        print("c206_gas_rows: OK -- every run repeated and equal to %s" % OUT.relative_to(ROOT))
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
