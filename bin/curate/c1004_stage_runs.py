#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1004_stage_runs -- writes gui/src/case/machineStagesTable.json from NATIVE runs.

    bin/curate/c1004_stage_runs.py           run (needs a built choupoSolve) and write the table
    bin/curate/c1004_stage_runs.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (BACKLOG C1004, design docs/design/c1004-turbine-compressor-stages-3d.md
section 10).  Scratch COPIES of the four shipped cases
`tutorials/steady/rotating/stages01_air_compressor_chain`,
`stages02_air_compressor_intercooled`, `stages03_air_turbine_chain` and
`stages04_steam_turbine_chain` (slice S4) are run
natively with the unit list rewritten for N stages (the feed, the twin feed and
the thermo files are the case's own; the tracked cases are not touched):

  * N in 1, 2, 3, 4, 6, 8, 12 for the compressor chain, the intercooled
    compressor chain and the turbine chain (overall ratio 16, stage eta 0.85),
    each with its `whole` unit (one machine, eta 1, over the overall ratio);
  * the stage efficiency sweep 0.70 .. 1.00 at N = 4, both machines;
  * the intercooling sweep: two stages, 1 to 16 bar, coolers to 298.15 K,
    interstage pressure 2, 3, 4, 5, 6, 8 bar (design review finding 8);
  * the steam turbine (water on IF97, 80 bar and 773.15 K to 0.1 bar): the same
    stage counts and the same efficiency sweep, plus a sweep of the inlet
    temperature at N = 4.  Every steam stage of a scratch chain declares
    `minInletQuality` MIN_INLET_QUALITY: a dry stage reads it as nothing, and
    the longest chain feeds its last stage wetter than the 0.90 the shipped
    case declares.  The shipped case's rows are the N = 4 rows (a test holds
    them to its goldens);
  * for each steam stage, the vapor fraction an IDEAL stage would leave: a run
    of the same chain cut after that stage, with eta 1 in that stage alone;
  * the line of saturated vapor of the h-s diagram: the operation `dome` of
    `tutorials/props/steam/steam04_rankine_dome`, run natively.

EVERY NUMBER is an engine row or a quotient or sum of engine rows of the SAME
run, and the JSON names which (`derivation`).  The engine rows are the unit KPIs
and stream rows of the run's own result JSON, and the second-law ledger
(`reports/balances/entropyBalance_byUnit.csv`) for entropy (review finding 4:
the ledger is the one home of entropy made).

THE TWO RULES THIS FILE OWNS (decision R7, R11, addendum to R3):
  equal_ratio_pressures  the equal-ratio rule, P_k = P_in (P_out/P_in)^(k/N);
                         the TypeScript writer is a twin tested against these rows;
  chain_work_kw          the chain total, the sum of the stage W_shaft_kW rows
                         (the `whole` reference unit is NOT in it); its
                         TypeScript twin is tested equal;
  the h-s line in kJ/kg  the ONE division by the stream's mass flow (F_mass of
                         the same run, the engine's row; the molar mass is
                         F_mass / F, never typed).

The binary: ./choupoSolve of this tree when built, else $CHOUPO_BIN/choupoSolve
(the primary checkout).  The catalogue is this tree's (CHOUPO_HOME).
"""
import csv, json, math, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ROT = ROOT / "tutorials/steady/rotating"
CASES = {"compressor": "stages01_air_compressor_chain",
         "compressorIntercooled": "stages02_air_compressor_intercooled",
         "turbine": "stages03_air_turbine_chain",
         "steamTurbine": "stages04_steam_turbine_chain"}
#  the feed and the twin feed of each case, as its 0/ folder names them
FEEDS = {k: ("feed", "feedTwin") for k in CASES} | {"steamTurbine": ("steam", "steamTwin")}
DOME_CASE = ROOT / "tutorials/props/steam/steam04_rankine_dome"
OUT = ROOT / "gui/src/case/machineStagesTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))

P_SMALL, P_BIG = 100000.0, 1600000.0      # Pa; the cases' own 1 bar and 16 bar
OVERALL_RATIO = 16.0
ETA_STAGE = 0.85
T_COOL = 298.15                            # K, the intercoolers' outlet (the shipped case's)
STAGE_COUNTS = [1, 2, 3, 4, 6, 8, 12]
ETA_SWEEP = [0.70, 0.75, 0.80, 0.85, 0.90, 0.95, 1.00]
INTERSTAGE_BAR = [2, 3, 4, 5, 6, 8]
STEAM_P_IN, STEAM_P_OUT = 8.0e6, 1.0e4     # Pa; the shipped steam case's own 80 bar and 0.1 bar
STEAM_T_IN = 773.15                        # K, the shipped steam case's own
STEAM_T_SWEEP = [673.15, 773.15, 873.15, 973.15]
MIN_INLET_QUALITY = 0.85                   # what every steam stage of a scratch chain declares
DOME_T = (300.0, 640.0)                    # K, the part of the saturation line that is recorded
BAND_REL, BAND_ABS = 1e-6, 1e-9            # the --check band


# ---- the two rules this file owns -------------------------------------------------

def equal_ratio_pressures(p_in, p_out, n):
    """THE equal-ratio rule (R7): the outlet pressure of stage k = 1..n, P_in (P_out/P_in)^(k/n);
    the last is exactly P_out; each rounded to 1e-6 Pa so the dictionary text is stable."""
    out = [round(p_in * (p_out / p_in) ** (k / n), 6) for k in range(1, n + 1)]
    out[-1] = p_out
    return out


def chain_work_kw(stages):
    """THE chain total (addendum to R3): the sum of the stage W_shaft_kW rows, signed as the engine
    prints them (negative for a turbine).  The `whole` unit is not a stage."""
    return sum(s["W_shaft_kW"] for s in stages)


# ---- running a scratch copy -------------------------------------------------------

def binary(name="choupoSolve"):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit(f"no {name}: build this tree or set CHOUPO_BIN")


def is_turbine(case_key):
    return case_key in ("turbine", "steamTurbine")


def unit_line(name, typ, src, dst, op):
    return f"    {{ name {name}; type {typ}; in {src}; outputs ( {dst} ); operation {{ {op} }} }}"


def units_text(case_key, pressures, etas, intercool, p_whole):
    """The `units ( ... );` block: stages on P_out and eta, coolers between them when asked, `whole` last."""
    typ = "turbine" if is_turbine(case_key) else "compressor"
    wet = f" minInletQuality {MIN_INLET_QUALITY!r};" if case_key == "steamTurbine" else ""
    lines, (src, twin) = [], FEEDS[case_key]
    for k, (p, eta) in enumerate(zip(pressures, etas), 1):
        dst = f"s{k}"
        lines.append(unit_line(f"stage{k}", typ, src, dst, f"P_out {p!r} Pa; eta {eta!r};{wet}"))
        src = dst
        if intercool and k < len(pressures):
            lines.append(unit_line(f"cooler{k}", "phaseChanger", src, f"c{k}", f"outletT {T_COOL!r} K;"))
            src = f"c{k}"
    lines.append(unit_line("whole", typ, twin, "wholeOut", f"P_out {p_whole!r} Pa; eta 1.0;"))
    return "units\n(\n" + "\n".join(lines) + "\n);\n"


def run_variant(case_key, pressures, etas, intercool, t_in=None):
    case = ROT / CASES[case_key]
    tmp = Path(tempfile.mkdtemp(prefix="c1004_"))
    dst = tmp / case.name
    shutil.copytree(case, dst, ignore=shutil.ignore_patterns("converged", "reports", "postProcessing", "expected", "README.md"))
    for f in (dst / "0").iterdir():
        if f.name not in FEEDS[case_key]:
            f.unlink()
        elif t_in is not None:
            text, hits = re.subn(r"(?m)^T\s+\S+ K;", f"T               {t_in!r} K;", f.read_text())
            if hits != 1:
                sys.exit(f"{case.name}/0/{f.name}: {hits} temperature lines, not one")
            f.write_text(text)
    fs = dst / "system/flowsheetDict"
    text = fs.read_text()
    i = text.index("\nunits\n")
    fs.write_text(text[: i + 1] + units_text(case_key, pressures, etas, intercool, pressures[-1]))
    i0 = subprocess.run([str(binary()), "--init0"], cwd=dst, env=ENV, capture_output=True, text=True)
    if i0.returncode != 0:
        sys.exit(f"--init0 of a copy of {case.name} failed (rc {i0.returncode}): {(i0.stdout + i0.stderr)[-400:]}")
    p = subprocess.run([str(binary())], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit(f"run of a copy of {case.name} failed (rc {p.returncode}): {(p.stdout + p.stderr)[-400:]}")
    j0 = p.stdout.index('"streams": {')
    blob = p.stdout[j0:]
    streams = json.loads("{" + blob[: _matching(blob)] + "}")["streams"]
    k0 = p.stdout.index('"kpis": {')
    kb = p.stdout[k0:]
    kpis = json.loads("{" + kb[: _matching(kb)] + "}")["kpis"]
    ledger = {r["unit"]: r for r in csv.DictReader(open(dst / "reports/balances/entropyBalance_byUnit.csv"))}
    boundary = {}
    for r in csv.DictReader(open(dst / "reports/balances/globalEnergyBoundary.csv")):
        try:
            boundary[r["quantity"]] = float(r["value_kW"])
        except (ValueError, TypeError, KeyError):
            pass
    laws = list(csv.DictReader(open(dst / "reports/laws/summary.csv")))
    #  the units whose exhaust moisture the engine advises about (its own line, its own limit)
    advised = set(re.findall(r"\[turbine\] '(\w+)': exhaust moisture", p.stdout))
    shutil.rmtree(tmp, ignore_errors=True)
    return streams, kpis, ledger, boundary, laws, advised


def _matching(s):
    """Length of the text from the first '{' to its matching '}' inclusive minus the key prefix:
    returns the index just after the object that follows the key."""
    start = s.index("{")
    depth = 0
    for i in range(start, len(s)):
        if s[i] == "{":
            depth += 1
        elif s[i] == "}":
            depth -= 1
            if depth == 0:
                return i + 1
    sys.exit("unbalanced JSON in the run output")


def ideal_exit_quality(case_key, pressures, eta, k, t_in):
    """The vapor fraction an IDEAL stage k would leave: the chain cut after stage k, eta 1 in stage k alone."""
    etas = [eta] * (k - 1) + [1.0]
    return run_variant(case_key, pressures[:k], etas, False, t_in)[0][f"s{k}"]["vf"]


def record(case_key, pressures, eta, intercool, t_in=None):
    n = len(pressures)
    steam = case_key == "steamTurbine"
    streams, kpis, ledger, boundary, laws, advised = run_variant(case_key, pressures, [eta] * n, intercool, t_in)
    stages = []
    for k in range(1, n + 1):
        u, s = kpis[f"stage{k}"], ledger[f"stage{k}"]
        # isentropic work of the stage: the engine's KPI on a compressor; on a turbine the KPI is not
        # published (request E2), so it is the quotient |W_shaft_kW| / eta_isen of the stage's own rows
        w_isen = u["W_isen_kW"] if "W_isen_kW" in u else abs(u["W_shaft_kW"]) / u["eta_isen"]
        stages.append({"stage": k, "P_in": u["P_in"], "P_out": u["P_out"], "ratio": u["ratio"],
                       "T_in": u["T_in"], "T_out": u["T_out"], "T_out_isen": u["T_out_isen"],
                       "W_shaft_kW": u["W_shaft_kW"], "W_isen_kW": w_isen,
                       "S_in_W_per_K": float(s["S_in_W_per_K"]), "S_out_W_per_K": float(s["S_out_W_per_K"]),
                       "S_gen_W_per_K": float(s["S_gen_W_per_K"]), "second_law": s["outcome"]})
        if steam:
            stages[-1]["vf_out_isen"] = ideal_exit_quality(case_key, pressures, eta, k, t_in)
            stages[-1]["moisture_advised"] = f"stage{k}" in advised
    cool = [{"cooler": k, "Q_kW": kpis[f"cooler{k}"]["Q_kW"], "T_in": kpis[f"cooler{k}"]["T_in"]}
            for k in range(1, n) if intercool]
    w = kpis["whole"]
    whole = {"P_out": w["P_out"], "T_out": w["T_out"], "W_shaft_kW": w["W_shaft_kW"],
             "W_isen_kW": w["W_isen_kW"] if "W_isen_kW" in w else abs(w["W_shaft_kW"]) / w["eta_isen"],
             "S_gen_W_per_K": float(ledger["whole"]["S_gen_W_per_K"])}
    # the h-s line in kJ/kg: ONE division, here, by the stream's own mass flow (R11)
    def station(stream, s_w_per_k):
        r = streams[stream]
        return {"stream": stream, "T": r["T"], "P": r["P"], "vf": r["vf"],
                "h_kJ_per_kg": r["H_kW"] / r["F_mass"], "s_kJ_per_kgK": s_w_per_k / r["F_mass"] / 1000.0}
    if steam:
        whole["station"] = station("wholeOut", float(ledger["whole"]["S_out_W_per_K"]))
    order = []
    for k in range(1, n + 1):
        order.append((f"stage{k}", f"s{k}"))
        if intercool and k < n:
            order.append((f"cooler{k}", f"c{k}"))
    feed = FEEDS[case_key][0]
    st = [dict(station(feed, float(ledger["stage1"]["S_in_W_per_K"])), stream="feed")]
    st += [station(sn, float(ledger[u]["S_out_W_per_K"])) for u, sn in order]
    f_mass, f_mol = streams[feed]["F_mass"], streams[feed]["F"]
    chain = chain_work_kw(stages)
    sum_isen = sum(s["W_isen_kW"] for s in stages)
    if not is_turbine(case_key):
        eta_overall, factor = whole["W_shaft_kW"] / chain, sum_isen / whole["W_isen_kW"]
    else:
        eta_overall, factor = chain / whole["W_shaft_kW"], sum_isen / whole["W_isen_kW"]
    return {"n": n, "eta_stage": eta, "intercooled": bool(intercool), "P_out_spec_Pa": pressures,
            "fluid": "water" if steam else "air", "flow_kg_per_s": f_mass,
            "molar_mass_kg_per_mol": f_mass / (f_mol * 1000.0),
            "stages": stages, "coolers": cool, "whole": whole, "stations": st,
            "chain": {"W_shaft_kW": chain, "cooler_Q_kW": sum(c["Q_kW"] for c in cool),
                      "sum_stage_isentropic_kW": sum_isen,
                      "engine_energy_residual_kW": boundary["residual"], "engine_energy_residual_pct": boundary["residual_pct"],
                      "engine_energy_residual_basis_kW": boundary["residual_denom_kW"]},
            # an intercooled chain rejects heat the adiabatic `whole` does not: no overall efficiency or factor is formed
            "overall": None if intercool else {"eta": eta_overall, "factor": factor},
            "laws": {r["law"]: r["verdict"] for r in laws if "law" in r}}


# ---- the table --------------------------------------------------------------------

def saturated_vapor_line():
    """The line of saturated vapor of the h-s diagram, the engine's rows of steam04_rankine_dome in kJ/kg."""
    tmp = Path(tempfile.mkdtemp(prefix="c1004_"))
    dst = tmp / DOME_CASE.name
    shutil.copytree(DOME_CASE, dst, ignore=shutil.ignore_patterns("reports", "postProcessing", "expected", "README.md"))
    p = subprocess.run([str(binary("choupoProps"))], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        sys.exit(f"run of a copy of {DOME_CASE.name} failed (rc {p.returncode}): {(p.stdout + p.stderr)[-400:]}")
    out = []
    with open(dst / "saturation.csv") as fh:
        for r in csv.DictReader(fh):
            if DOME_T[0] <= float(r["T"]) <= DOME_T[1]:
                out.append({"T": float(r["T"]), "P": float(r["psat"]),
                            "h_kJ_per_kg": float(r["h_g"]) / 1000.0, "s_kJ_per_kgK": float(r["s_g"]) / 1000.0})
    shutil.rmtree(tmp, ignore_errors=True)
    return out


def build():
    def chain(case_key, n, eta=ETA_STAGE, t_in=None):
        p0, p1 = {"turbine": (P_BIG, P_SMALL), "steamTurbine": (STEAM_P_IN, STEAM_P_OUT)}.get(case_key, (P_SMALL, P_BIG))
        return record(case_key, equal_ratio_pressures(p0, p1, n), eta, case_key == "compressorIntercooled", t_in)

    runs = {k: {str(n): chain(k, n) for n in STAGE_COUNTS} for k in CASES}
    etas = {k: {f"{e:.2f}": chain(k, 4, e) for e in ETA_SWEEP} for k in ("compressor", "turbine", "steamTurbine")}
    hot = {f"{t:.2f}": chain("steamTurbine", 4, ETA_STAGE, t) for t in STEAM_T_SWEEP}
    inter = {}
    for pb in INTERSTAGE_BAR:
        r = record("compressorIntercooled", [pb * 1e5, P_BIG], ETA_STAGE, True)
        inter[str(pb)] = {"interstage_bar": pb, "W_shaft_kW": r["chain"]["W_shaft_kW"], "cooler_Q_kW": r["chain"]["cooler_Q_kW"],
                          "ratios": [s["ratio"] for s in r["stages"]], "laws": r["laws"]}
    data = {
        "_comment": "RECORDED native runs by bin/curate/c1004_stage_runs.py; --check re-runs. Do not edit.",
        "cases": CASES,
        "constants": {"overall_ratio": OVERALL_RATIO, "eta_stage": ETA_STAGE, "P_small_Pa": P_SMALL, "P_big_Pa": P_BIG,
                      "T_cool_K": T_COOL, "stage_counts": STAGE_COUNTS, "eta_sweep": ETA_SWEEP, "interstage_bar": INTERSTAGE_BAR,
                      "steam": {"P_in_Pa": STEAM_P_IN, "P_out_Pa": STEAM_P_OUT, "T_in_K": STEAM_T_IN,
                                "overall_ratio": STEAM_P_IN / STEAM_P_OUT, "T_in_sweep_K": STEAM_T_SWEEP,
                                "min_inlet_quality": MIN_INLET_QUALITY}},
        "derivation": {
            "engine rows": "P_in, P_out, ratio, T_in, T_out, T_out_isen, W_shaft_kW (unit KPIs, signed: negative for a turbine); "
                           "T, P, vf, H_kW, F_mass (stream rows); S_in/S_out/S_gen_W_per_K (the second-law ledger, one home of entropy made); "
                           "residual, residual_pct (globalEnergyBoundary: this boundary counts `whole` too, so it is the engine's own row beside the chain total, never a second value of it)",
            "W_isen_kW": "compressor: the engine KPI; turbine: |W_shaft_kW| / eta_isen of the same unit (request E2 not landed)",
            "chain.W_shaft_kW": "chain_work_kw: the sum of the stage W_shaft_kW rows (named function, one home; `whole` excluded)",
            "overall": "null on an intercooled chain (it rejects heat the adiabatic `whole` does not)",
            "overall.eta": "compressor: whole.W_shaft_kW / chain.W_shaft_kW; turbine: chain.W_shaft_kW / whole.W_shaft_kW (a quotient of two rows of the SAME run)",
            "overall.factor": "chain.sum_stage_isentropic_kW / whole.W_isen_kW (the sum of the stage isentropic works over the machine's own)",
            "stations": "h = H_kW / F_mass and s = S_W_per_K / F_mass / 1000, kJ/kg and kJ/(kg K); enthalpy datum: the elements (the engine's H); "
                        "water on IF97 is measured from the saturated liquid at the triple point",
            "vf_out_isen": "vapor fraction of the outlet of the chain cut after stage k with eta 1 in stage k alone (an engine run)",
            "moisture_advised": "the engine printed its exhaust-moisture line for the stage (its default limit)",
            "saturatedVapor": "h_g, s_g, T, psat of the operation `dome` of props/steam/steam04_rankine_dome",
            "molar_mass_kg_per_mol": "F_mass / (1000 F) of the feed stream: the engine's own rows",
            "P_out_spec_Pa": "equal_ratio_pressures: P_k = P_in (P_out/P_in)^(k/N), the last exactly P_out",
        },
        "runs": runs,
        "etaSweepN4": etas,
        "steamInletSweepN4": hot,
        "saturatedVapor": saturated_vapor_line(),
        "intercoolingSweep": {"note": "two compressor stages 1 to 16 bar, eta 0.85, coolers to 298.15 K; work = sum of the two stage W_shaft_kW",
                              "rows": inter},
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


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        if not OUT.exists():
            print("c1004_stage_runs: " + str(OUT.relative_to(ROOT)) + " missing")
            sys.exit(1)
        d = differs(json.loads(OUT.read_text()), json.loads(dump(new)))
        print("c1004_stage_runs: " + ("OK" if d is None else f"{OUT.relative_to(ROOT)} differs from a fresh run at {d}"))
        sys.exit(0 if d is None else 1)
    OUT.write_text(dump(new))
    print(f"wrote {OUT.relative_to(ROOT)}")
