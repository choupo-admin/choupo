#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1005_steam_equipment_runs -- writes gui/src/case/steamCycleEquipmentTable.json from NATIVE runs.

    bin/curate/c1005_steam_equipment_runs.py           run (needs a built choupoSolve) and write the table
    bin/curate/c1005_steam_equipment_runs.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (BACKLOG C1005, design docs/design/c1005-steam-cycle-equipment-3d.md
section 5.2, decisions R3, R4, R9, R10, R11 of its "Architect's decisions").  Scratch COPIES
of the four shipped cases are run natively with scalar edits of the case's own files (the
tracked cases are not touched):

  boiler     tutorials/steady/power/boiler01_three_sections
             gas flow sweep (0/flueHot, the three component flows in the case's own
             fractions, the flow as MOLES OF GAS PER MOLE OF WATER x the case's water
             flow, 100 kg/s since 20-12: the sweep does not depend on the scale) from the MEASURED FLOOR (the smallest flow whose stack stays
             at or above the feedwater, found by bisection on the engine's own stack
             temperature) upward; each row the duties of the three water sections with
             Q_latent_kW and Q_sensible_kW (R9), the gas temperatures between sections,
             the T-Q diagram points, the second-law ledger;
             ONE crossed exhibit (stack below the feedwater: what the engine does not
             yet catch, C1008, R3/R4; since lote 45 the engine's second-law line of a heat wire reports it), labelled as such;
             ONE row at rankine05's feedwater state (R9), read with its golden boiler duty
             (rankine05 runs 1 mol/s of water: the comparison is per mol/s of water).
  condenser02  tutorials/steady/heat/condenser02_surface_vacuum
             coolant temperature sweep (system/flowsheetDict `T_in`): Q, U, the three
             resistances, the wall temperature; a refused run is a recorded row with the
             engine's sentence.
  condenser03  tutorials/steady/heat/condenser03_air_in_steam
             air fraction sweep (0/exhaust, O2 : N2 as in the case, 0.21 : 0.79): the vent
             of each zone, steam lost per mole of air, the oxygen of the hotwell and the
             drain as a flow (engine) and in ug/kg (divided HERE, R10).
  deaerator01  tutorials/steady/absorption/deaerator01_single_stage
             steam flow sweep (0/steam, water): vent, residual oxygen as a mole
             fraction (engine) and in ug/kg (divided HERE, R10); the product
             residual x vent per kmol of vent (R11: constant within 1 %).

EVERY NUMBER is an engine row or a quotient or sum of engine rows of the SAME run, and the
JSON names which (`derivation`).  The molar masses are the catalogue records' own `MW`
(data/standards/components, the engine's source) and the stream's own F_mass / F.

The binary: ./choupoSolve of this tree when built, else $CHOUPO_BIN/choupoSolve
(the primary checkout).  The catalogue is this tree's (CHOUPO_HOME).  The run times
are printed, never written (a time is not a reproducible number).
"""
import csv, json, math, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STEADY = ROOT / "tutorials/steady"
CASES = {"boiler": "power/boiler01_three_sections",
         "condenser02": "heat/condenser02_surface_vacuum",
         "condenser03": "heat/condenser03_air_in_steam",
         "deaerator": "absorption/deaerator01_single_stage",
         "rankine05": "power/rankine05_condensing_cycle"}
OUT = ROOT / "gui/src/case/steamCycleEquipmentTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BAND_REL, BAND_ABS = 1e-6, 1e-9            # the --check band

GAS_FRACTIONS = {"N2": 0.87, "O2": 0.03, "CO2": 0.10}   # the case's own, 1.305 : 0.045 : 0.15
WATER_MOL_S = 5550.93                                   # 100 kg/s of water at M = 18.015 g/mol: the plant scale of boiler01 and condenser03 (C1005, 20-12)
GAS_STEP = 0.1                                          # mol of gas per mol of water, the knob's grid (plant scale: the SAME ratio at any scale)
GAS_MAX = 3.0
CROSSED_GAS = 1.30                                      # mol/mol, the design's crossed exhibit
COOLANT_T = [283.15, 288.15, 293.15, 298.15, 303.15, 308.15, 313.15]
AIR_FRACTIONS = [0.0, 0.0025, 0.005, 0.01, 0.02, 0.03]
AIR_SPLIT = {"O2": 0.21, "N2": 0.79}
STEAM_KMOL_H = [75, 76, 78, 80, 82, 85, 90, 100]
UG_PER_KG = 1e9                                          # mass fraction -> ug/kg


# ---- running a scratch copy -------------------------------------------------------

def binary():
    for c in (ROOT / "choupoSolve", Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / "choupoSolve"):
        if c.exists():
            return c
    sys.exit("no choupoSolve: build this tree or set CHOUPO_BIN")


def edit_scalar(text, key, value, where):
    """Replace the number of `key <number> [unit];` (exactly one match, the rule of the GUI's
    applyScalarOverride); the unit word and the comment tail stay."""
    re_ = re.compile(r"(^[ \t]*" + re.escape(key) + r"[ \t]+)([-+0-9.eE]+)([ \t]*)([A-Za-z/%0-9.^-]*)([ \t]*;)", re.M)
    ms = list(re_.finditer(text))
    if len(ms) != 1:
        sys.exit(f"edit of '{key}' in {where}: {len(ms)} matches")
    m = ms[0]
    return text[: m.start()] + m.group(1) + repr(value) + m.group(3) + m.group(4) + m.group(5) + text[m.end():]


def obj(t, key):
    i = t.index(key)
    s = t.index("{", i)
    d = 0
    for k in range(s, len(t)):
        if t[k] == "{":
            d += 1
        elif t[k] == "}":
            d -= 1
            if d == 0:
                return json.loads(t[s: k + 1])
    sys.exit("unbalanced JSON in the run output")


TIMES = []


def run(case_key, edits):
    """Copy the case, apply (relpath, key, value) edits, run.  Returns a dict: rc, message (the
    engine's last error line when rc != 0), streams, kpis, ledger, laws, boundary."""
    case = STEADY / CASES[case_key]
    tmp = Path(tempfile.mkdtemp(prefix="c1005_"))
    dst = tmp / case.name
    shutil.copytree(case, dst, ignore=shutil.ignore_patterns("converged", "reports", "postProcessing", "expected", "README.md"))
    for rel, key, value in edits:
        f = dst / rel
        f.write_text(edit_scalar(f.read_text(), key, value, rel))
    t0 = time.time()
    p = subprocess.run([str(binary())], cwd=dst, env=ENV, capture_output=True, text=True)
    TIMES.append((case_key, time.time() - t0))
    r = {"rc": p.returncode}
    if p.returncode != 0:
        lines = [ln.strip() for ln in (p.stdout + p.stderr).splitlines() if re.search(r"error|refus|fatal|fail", ln, re.I)]
        r["message"] = lines[-1] if lines else "no message"
        shutil.rmtree(tmp, ignore_errors=True)
        return r
    r["streams"] = obj(p.stdout, '"streams": {')
    r["kpis"] = obj(p.stdout, '"kpis": {')
    r["ledger"] = {x["unit"]: x for x in csv.DictReader(open(dst / "reports/balances/entropyBalance_byUnit.csv"))}
    r["laws"] = {x["law"]: x["verdict"] for x in csv.DictReader(open(dst / "reports/laws/summary.csv")) if "law" in x}
    b = {}
    for x in csv.DictReader(open(dst / "reports/balances/globalEnergyBoundary.csv")):
        try:
            b[x["quantity"]] = float(x["value_kW"])
        except (ValueError, TypeError, KeyError):
            pass
    r["boundary"] = b
    shutil.rmtree(tmp, ignore_errors=True)
    return r


def molar_mass(name):
    """kg/kmol from the catalogue record's own MW line (the engine's source of the molar mass)."""
    t = (ROOT / f"data/standards/components/{name}.dat").read_text()
    m = re.search(r"^\s*MW\s+([-+0-9.eE]+)\s*;", t, re.M)
    if not m:
        sys.exit(f"no MW in {name}.dat")
    return float(m.group(1))


def laws_of(r):
    return dict(r["laws"])


def ledger_of(r, units):
    return {u: {"S_gen_W_per_K": float(r["ledger"][u]["S_gen_W_per_K"]), "second_law": r["ledger"][u]["outcome"]} for u in units}


# ---- boiler -------------------------------------------------------------------------

BOILER_WATER = ("economiser", "evaporator", "superheater")      # cold end first (the order of the heat flow)
BOILER_GAS = {"superheater": "gasSuperheater", "evaporator": "gasEvaporator", "economiser": "gasEconomiser"}


def gas_edits(g):
    """THE gas-flow rule: each component = case fraction x total, rounded to 12 digits (the twin is
    gasFlowOverrides in steamCycleEquipmentFacts.ts); a knob at the case's own flow writes nothing."""
    return [("0/flueHot", k, round(f * g * WATER_MOL_S, 9)) for k, f in GAS_FRACTIONS.items()]


def boiler_row(g, t_feed=None):
    edits = gas_edits(g)
    if t_feed is not None:
        edits.append(("0/feedwater", "T", t_feed))
    r = run("boiler", edits)
    if r["rc"] != 0:
        return {"gas_per_water": g, "rc": r["rc"], "message": r["message"]}
    k, s = r["kpis"], r["streams"]
    sec = {}
    for u in BOILER_WATER:
        x = k[u]
        sec[u] = {"Q_kW": x["Q_kW"], "Q_latent_kW": x["Q_latent_kW"], "Q_sensible_kW": x["Q_sensible_kW"],
                  "T_in": x["T_in"], "T_out": x["T_out"], "Tsat": x["Tsat"]}
    gas = {u: {"Q_kW": k[v]["Q_kW"], "T_in": k[v]["T_in"], "T_out": k[v]["T_out"]} for u, v in BOILER_GAS.items()}
    # one sum, one order (superheater, evaporator, economiser in the shares; the T-Q points cold end first)
    total = sum(sec[u]["Q_kW"] for u in BOILER_WATER)
    shares = {u: sec[u]["Q_kW"] / total for u in ("superheater", "evaporator", "economiser")}
    eco, evp, sh = sec["economiser"], sec["evaporator"], sec["superheater"]
    q1 = eco["Q_kW"]
    q2 = q1 + evp["Q_sensible_kW"]
    q3 = q1 + evp["Q_kW"]
    q4 = q3 + sh["Q_kW"]
    tq = {"water": [{"Q_kW": 0.0, "T": eco["T_in"]}, {"Q_kW": q1, "T": eco["T_out"]},
                    {"Q_kW": q2, "T": evp["Tsat"]}, {"Q_kW": q3, "T": evp["T_out"]}, {"Q_kW": q4, "T": sh["T_out"]}],
          # the gas line has a point at each section boundary only (the engine prices one heater per section)
          "gas": [{"Q_kW": 0.0, "T": gas["economiser"]["T_out"]}, {"Q_kW": q1, "T": gas["economiser"]["T_in"]},
                  {"Q_kW": q3, "T": gas["evaporator"]["T_in"]}, {"Q_kW": q4, "T": gas["superheater"]["T_in"]}]}
    return {"gas_per_water": g, "feedwater_T_K": s["feedwater"]["T"], "rc": 0,
            "sections": sec, "gas": gas,
            "stack_T_K": s["stack"]["T"], "stack_above_feedwater": s["stack"]["T"] >= s["feedwater"]["T"],
            "water_Q_kW": total, "shares": shares, "tq": tq,
            "ledger": ledger_of(r, list(BOILER_GAS.values()) + list(BOILER_WATER)),
            "laws": laws_of(r),
            "engine_energy_residual_kW": r["boundary"]["residual"], "engine_energy_residual_pct": r["boundary"]["residual_pct"]}


def stack_of(g):
    r = run("boiler", gas_edits(g))
    return r["streams"]["stack"]["T"] if r["rc"] == 0 else None


def measured_floor():
    """The smallest gas flow (mol/s) whose stack stays at or above the feedwater, by bisection on the
    engine's own stack temperature (monotone in the flow); the knob floor is the first grid step above it."""
    t_feed = float(re.search(r"^T\s+([0-9.]+)", (STEADY / CASES["boiler"] / "0/feedwater").read_text(), re.M).group(1))
    lo, hi = 1.3, 2.0
    assert (stack_of(hi) or 0) >= t_feed and (stack_of(lo) or 1e9) < t_feed, "floor not bracketed"
    for _ in range(40):
        mid = 0.5 * (lo + hi)
        t = stack_of(mid)
        if t is not None and t >= t_feed:
            hi = mid
        else:
            lo = mid
    return t_feed, hi


def golden_value(case_key, unit, key):
    for ln in (STEADY / CASES[case_key] / "expected").read_text().splitlines():
        p = ln.split()
        if len(p) >= 4 and p[0] == "kpi" and p[1] == unit and p[2] == key:
            return float(p[3])
    sys.exit(f"no golden kpi {unit}/{key} in {case_key}")


def boiler_block():
    t_feed, floor = measured_floor()
    start = math.ceil(floor / GAS_STEP - 1e-9) * GAS_STEP
    grid = [round(start + i * GAS_STEP, 6) for i in range(int(round((GAS_MAX - start) / GAS_STEP)) + 1)]
    assert 1.5 in grid, "the case's own flow must be on the grid"
    rows = {f"{g:g}": boiler_row(g) for g in grid}
    assert all(r["rc"] == 0 and r["stack_above_feedwater"] for r in rows.values()), "a grid row crosses"
    crossed = boiler_row(CROSSED_GAS)
    assert crossed["rc"] == 0 and not crossed["stack_above_feedwater"], "the crossed exhibit must cross and exit 0"
    # rankine05's feedwater state (R9): its pump outlet T as its golden prints it, at 80 bar
    t_r = golden_value("rankine05", "boiler", "T_in")
    r05 = boiler_row(1.5, t_feed=t_r)
    assert r05["rc"] == 0 and r05["stack_above_feedwater"], "rankine05 row crosses"
    return {"feedwater_T_K": t_feed, "floor_gas_per_water": floor, "knob_floor_gas_per_water": grid[0], "grid_gas_per_water": grid,
            "rows": rows,
            "crossedExhibit": {"label": "CROSSED: the stack leaves below the feedwater; the engine exits 0 and its second-law line for the heat wire VIOLATES (C1008, lote 45)",
                               "row": crossed},
            "rankine05": {"feedwater_T_K": t_r, "golden_boiler_Q_kW": golden_value("rankine05", "boiler", "Q_kW"), "row": r05}}


# ---- condensers ---------------------------------------------------------------------

def cond02_row(t_cool):
    r = run("condenser02", [("system/flowsheetDict", "T_in", t_cool)])
    if r["rc"] != 0:
        return {"coolant_T_K": t_cool, "rc": r["rc"], "message": r["message"]}
    k, s = r["kpis"]["condenser"], r["streams"]["condensate"]
    rs = {n: k[n] for n in ("R_film", "R_wall", "R_coolant")}
    rsum = sum(rs.values())
    return {"coolant_T_K": t_cool, "rc": 0,
            "Q_kW": k["Q_kW"], "Q_UAdT_kW": k["Q_UAdT_kW"], "Q_capacity_kW": k["Q_capacity_kW"],
            "U_overall": k["U_overall"], "h_condensation": k["h_condensation"],
            "R_film": rs["R_film"], "R_wall": rs["R_wall"], "R_coolant": rs["R_coolant"],
            "resistance_shares": {n: v / rsum for n, v in rs.items()},
            "T_wall": k["T_wall"], "Tsat": k["Tsat"], "dT_film": k["dT_film"], "area": k["area"],
            "controllingResistanceCode": k["controllingResistanceCode"], "vf_out": k["vf_out"], "vf_in": k["vf_in"],
            "laws": laws_of(r)}


def cond03_row(a):
    edits = [("0/exhaust", "O2", round(AIR_SPLIT["O2"] * a * WATER_MOL_S, 9)), ("0/exhaust", "N2", round(AIR_SPLIT["N2"] * a * WATER_MOL_S, 9)),
             ("0/exhaust", "water", round((1.0 - a) * WATER_MOL_S, 9))]
    r = run("condenser03", edits)
    if r["rc"] != 0:
        return {"air_fraction": a, "rc": r["rc"], "message": r["message"]}
    s = r["streams"]
    m_o2 = molar_mass("O2")

    def flows(name):
        x = s[name]
        return {c: x["F"] * v for c, v in x["composition"].items()}      # kmol/s: F x mole fraction, the engine's rows

    def o2_ug_per_kg(name):
        x = s[name]
        m_mix = x["F_mass"] / x["F"]                                     # kg/kmol, the stream's own rows
        return x["composition"]["O2"] * m_o2 / m_mix * UG_PER_KG

    def steam_per_air(name):
        f = flows(name)
        air = f["O2"] + f["N2"] + f["CO2"]
        return f["water"] / air if air > 0 else None

    out = {"air_fraction": a, "rc": 0, "streams": {}}
    for n in ("exhaust", "hotwell", "airVent", "ventCold", "drain", "ventOut"):
        x = s[n]
        out["streams"][n] = {"T": x["T"], "P": x["P"], "vf": x["vf"], "F_kmol_s": x["F"], "composition": x["composition"]}
    out["steam_per_mole_air"] = {"airVent": steam_per_air("airVent"), "ventOut": steam_per_air("ventOut")}
    out["O2_ug_per_kg"] = {"hotwell": o2_ug_per_kg("hotwell"), "drain": o2_ug_per_kg("drain")}
    out["O2_kmol_s"] = {"hotwell": flows("hotwell")["O2"], "drain": flows("drain")["O2"]}
    out["Q_kW"] = {u: r["kpis"][u]["Q_kW"] for u in ("condenser", "airCooler")}
    out["laws"] = laws_of(r)
    return out


# ---- deaerator ----------------------------------------------------------------------

def dea_row(steam_kmol_h):
    r = run("deaerator", [("0/steam", "water", float(steam_kmol_h))])
    if r["rc"] != 0:
        return {"steam_kmol_h": steam_kmol_h, "rc": r["rc"], "message": r["message"]}
    s, k = r["streams"], r["kpis"]["dea"]
    d, v = s["deaerated"], s["vent"]
    m_mix = d["F_mass"] / d["F"]
    res = {c: d["composition"][c] * molar_mass(c) / m_mix * UG_PER_KG for c in ("O2", "N2", "CO2")}
    vent_kmol_h = k["F_vapor"] * 3600.0                                  # the engine's F_vapor, kmol/s -> kmol/h
    return {"steam_kmol_h": steam_kmol_h, "rc": 0, "T_K": k["T_out"], "V_over_F": k["V_over_F"],
            "vent_kmol_h": vent_kmol_h, "vent_composition": v["composition"],
            "deaerated_composition": d["composition"], "residual_ug_per_kg": res,
            "residual_x_vent": {c: res[c] * vent_kmol_h for c in res},
            "laws": laws_of(r)}


# ---- the table ----------------------------------------------------------------------

def build():
    TIMES.clear()
    data = {
        "_comment": "RECORDED native runs by bin/curate/c1005_steam_equipment_runs.py; --check re-runs. Do not edit.",
        "cases": {k: v for k, v in CASES.items()},
        "constants": {"water_mol_s": WATER_MOL_S, "gas_fractions": GAS_FRACTIONS, "gas_step_per_water": GAS_STEP, "gas_max_per_water": GAS_MAX,
                      "crossed_gas_per_water": CROSSED_GAS, "coolant_T_K": COOLANT_T, "air_fractions": AIR_FRACTIONS,
                      "air_split": AIR_SPLIT, "steam_kmol_h": STEAM_KMOL_H,
                      "molar_mass_kg_per_kmol": {c: molar_mass(c) for c in ("O2", "N2", "CO2", "water")}},
        "derivation": {
            "boiler.rows": "unit KPIs Q_kW, Q_latent_kW, Q_sensible_kW, T_in, T_out, Tsat of the three water sections and the three gas heaters; "
                           "stream T; ledger = second-law ledger rows (one home of entropy made); laws = reports/laws/summary.csv",
            "boiler.water_Q_kW": "sum of the three water sections' Q_kW rows of the SAME run",
            "boiler.shares": "section Q_kW / water_Q_kW, one order (superheater, evaporator, economiser)",
            "boiler.tq": "T-Q points, cold end first: Q is the running sum of the section duties "
                         "(economiser Q_kW; + evaporator Q_sensible_kW to the drum temperature; + the evaporator Q_kW to saturated vapour; + superheater Q_kW); "
                         "T are the sections' T_in/T_out/Tsat and the gas heaters' T_in/T_out rows; the gas line has a point at each section boundary only",
            "boiler.floor_gas_per_water": "bisection on the engine's own stack temperature at 0/flueHot scaled in the case's fractions (moles of gas per mole of water, the water at WATER_MOL_S = 100 kg/s): smallest ratio with stack T >= feedwater T",
            "boiler.knob_floor_gas_per_water": "the first grid step (0.1 mol of gas per mol of water) at or above floor_gas_per_water; no row below it is offered as a knob value (R4)",
            "boiler.crossedExhibit": "ONE row below the floor, recorded as the engine ran it (exit 0, laws as printed): the exhibit of what the engine now catches (C1008, lote 45: the second-law line of a heat wire)",
            "boiler.rankine05": "the same chain at the feedwater temperature of rankine05's golden (kpi boiler T_in) and 80 bar, gas 1.5 mol per mol of water; "
                                "water_Q_kW / water_mol_s (per mol/s of water) equals rankine05's golden boiler Q_kW, which runs 1 mol/s (a test); both workarounds (subcool 5 K, saturatedVapour evaporator) leave with C1007",
            "condenser02.rows": "unit KPIs of `condenser` (Q_kW, Q_UAdT_kW, Q_capacity_kW, U_overall, h_condensation, R_film, R_wall, R_coolant, T_wall, Tsat, dT_film, area, controllingResistanceCode); "
                                "resistance_shares = R_i / (R_film + R_wall + R_coolant) of the same run; a refused run keeps rc and the engine's sentence",
            "condenser03.rows": "stream rows F and composition (flows = F x mole fraction, kmol/s); steam_per_mole_air = water flow / (O2 + N2 + CO2 flow) of the SAME stream; "
                                "O2_ug_per_kg = x_O2 x MW_O2 / (F_mass / F) x 1e9 (R10: divided here, live runs show mole fractions)",
            "deaerator.rows": "dea KPIs T_out, V_over_F, F_vapor (kmol/s, x 3600 = vent_kmol_h); residual_ug_per_kg = x_i MW_i / (F_mass / F) x 1e9 of the deaerated stream; "
                              "residual_x_vent = residual_ug_per_kg x vent_kmol_h (R11: the product the lesson proves constant)",
            "molar_mass_kg_per_kmol": "the catalogue records' own MW (data/standards/components)",
        },
        "boiler": boiler_block(),
        "condenser02": {"rows": {f"{t:.2f}": cond02_row(t) for t in COOLANT_T}},
        "condenser03": {"rows": {f"{a:g}": cond03_row(a) for a in AIR_FRACTIONS}},
        "deaerator": {"rows": {f"{s}": dea_row(s) for s in STEAM_KMOL_H}},
    }
    return data


def dump(d):
    return json.dumps(d, indent=1) + "\n"


def differs(a, b, path=""):
    """First difference of two JSON trees on the declared band, or None."""
    if isinstance(a, dict) and isinstance(b, dict):
        if a.keys() != b.keys():
            return f"{path}: keys differ"
        for k in a:
            r = differs(a[k], b[k], f"{path}/{k}")
            if r:
                return r
        return None
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return f"{path}: length differs"
        for i, (x, y) in enumerate(zip(a, b)):
            r = differs(x, y, f"{path}[{i}]")
            if r:
                return r
        return None
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        if math.isclose(a, b, rel_tol=BAND_REL, abs_tol=BAND_ABS):
            return None
        return f"{path}: {a} against {b}"
    return None if a == b else f"{path}: {a!r} against {b!r}"


def timing_report():
    by = {}
    for k, t in TIMES:
        by.setdefault(k, []).append(t)
    return "; ".join(f"{k} {len(v)} runs, mean {1000 * sum(v) / len(v):.0f} ms, max {1000 * max(v):.0f} ms" for k, v in by.items())


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        if not OUT.exists():
            print("c1005_steam_equipment_runs: " + str(OUT.relative_to(ROOT)) + " missing")
            sys.exit(1)
        d = differs(json.loads(OUT.read_text()), json.loads(dump(new)))
        print("c1005_steam_equipment_runs: " + ("OK" if d is None else f"{OUT.relative_to(ROOT)} differs from a fresh run at {d}"))
        sys.exit(0 if d is None else 1)
    OUT.write_text(dump(new))
    print(f"wrote {OUT.relative_to(ROOT)}")
    print("native run times: " + timing_report())
