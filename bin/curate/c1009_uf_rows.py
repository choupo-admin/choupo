#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1009_uf_rows -- writes gui/src/ui/methods/ufOptimalControlTable.json from native runs.

The chapter `uf-optimal-control` (BACKLOG C1009) reads here every number that the
engine gives it.  Every case is a copy in a temporary folder.

  bench      membrane29: the flux of water and of PEG 5, 20 and 80 g/L at twelve pressures
  designs    the two GENERATED sets of readings of membrane30, copied from its dataset files
  fits       membrane30, Properties mode: k and c_gel of each design with their half-widths;
             then k ALONE with c_gel held at each end of its interval, so that a plant can be
             run on the two extreme models that the same readings still allow
  law        diafilter06 let run to 230 g/L without a wash, at three pressures: flux and the
             product concentration times flux, row by row, and the unit's own maximum
  last       diafilter06 with its switch at 27 concentrations; the wash is the last step, the
             run ends at 20 mg/L of salt.  The product is whatever volume stands then.
  thenConc   the same with a third arc: after the wash the vessel concentrates to 200 g/L and
             the run ends there.  The 20 mg/L are those of the PRODUCT (review R10): the last
             arc raises the salt a little, so the wash target is lowered until the product is
             right (two runs a row, the second from the ratio the first one printed).
  washFirst  the same product with the wash at the start, before any concentration
  models     the three-arc recipe on each fitted model, and the same recipe on the rig that
             generated the readings: what was promised and what comes
  record     diafilter07 as shipped (the fit read from its record): held to the typed model
  area       the least row of `thenConc` with the area scaled to 8 h
  afternoon  the bench itself, 0.036 m2, 2 L at 20 g/L: concentrate to c_gel/e and wash one
             volume

No model is evaluated here: every number is a KPI, a column of a trajectory, a value of a
dataset, or a unit conversion of one.  The script chooses recipes.

  python3 bin/curate/c1009_uf_rows.py            write the table
  python3 bin/curate/c1009_uf_rows.py --check    run again and refuse a stale table

Three runs at a time.  Binaries: this tree's if built, else those of CHOUPO_BIN (default: the
primary checkout).  CHOUPO_HOME is this tree, so the records read are its own.
"""
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TUT = ROOT / "tutorials"
OUT = ROOT / "gui/src/ui/methods/ufOptimalControlTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BENCH = "steady/membranes/membrane29_labstak_m20_peg_nacl"
FIT = "steady/membranes/membrane30_uf_bench_fit"
PLANT = "batch/membrane/diafilter06_peg_nacl_to_targets"
FITTED = "batch/membrane/diafilter07_peg_nacl_fitted_bench"
BEGIN, END = "<<<Choupo:result-begin>>>", "<<<Choupo:result-end>>>"
FS, CD, LMH = "system/flowsheetDict", "system/controlDict", 3.6e6
MW_PEG, SALT_END, FINAL, BUDGET = 20000.0, 20.0, 200.0, 8.0       # kg/kmol, mg/L, g/L, h
GRID = [20, 30, 40, 50, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 140, 150, 160, 170, 180, 190, 200]
PRESSURES = [5.0, 1.0, 0.4]                                        # bar across the membrane
TMP = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0]


def r7(v):
    return float("%.7g" % v)


def mw(name):
    for p in (TUT / PLANT / f"constant/components/{name}.dat", ROOT / f"data/standards/components/{name}.dat"):
        if p.exists():
            return float(re.search(r"^MW\s+([0-9.eE+-]+)", p.read_text(), re.M).group(1))
    sys.exit(f"no MW for {name}")


MW_SALT, MW_WATER = mw("NaCl"), mw("water")


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return str(c.resolve())
    sys.exit(f"no {name}: build this tree or set CHOUPO_BIN")


def once(text, pattern, new, what):
    out, n = re.subn(pattern, lambda _: new, text, flags=re.S)
    if n != 1:
        sys.exit(f"{what}: {n} matches of {pattern!r}, one expected")
    return out


class Copy:
    """A case copied to a temporary folder, with its files edited in place."""

    def __init__(self, rel):
        self.tmp = tempfile.TemporaryDirectory(prefix="c1009_")
        self.dir, self.rel = Path(self.tmp.name) / "case", rel
        shutil.copytree(TUT / rel, self.dir, ignore=shutil.ignore_patterns("expected*", "postProcessing"))

    def sub(self, file, pattern, new):
        p = self.dir / file
        p.write_text(once(p.read_text(), pattern, new, f"{self.rel}/{file}"))
        return self

    def run(self, exe="choupoBatch"):
        p = subprocess.run([binary(exe), str(self.dir)], env=ENV, capture_output=True, text=True)
        if p.returncode != 0 or BEGIN not in p.stdout:
            sys.exit(f"{self.rel}: rc {p.returncode}: {(p.stdout + p.stderr)[-900:]}")
        return json.loads(p.stdout[p.stdout.index(BEGIN) + len(BEGIN):p.stdout.index(END)], strict=False)

    def rows(self):
        with open(self.dir / "trajectory.csv") as f:
            return list(csv.DictReader(f))


# ---- the bench ---------------------------------------------------------------------------------------

def bench_at(tmp_bar):
    c = Copy(BENCH)
    (c.dir / "system/outerDict").unlink(missing_ok=True)
    fs = c.dir / FS
    fs.write_text(re.sub(r"P_permeate(\s+)[0-9.]+ bar;", lambda m: f"P_permeate{m.group(1)}{7.01325 - tmp_bar:.6f} bar;", fs.read_text()))
    k = c.run("choupoSolve")["kpis"]
    return {"tmp": tmp_bar, **{n: r7(k[m]["J_w_avg"] * LMH) for n, m in (("water", "modWater"), ("c5", "modPEG5"), ("c20", "modPEG20"), ("c80", "modPEG80"))}}


def design(name):
    """The rows of a generated dataset: pressure in bar, PEG in g/L, flux in L/(m2 h)."""
    text = (TUT / FIT / "constant/experimental" / name).read_text()
    if not re.search(r"source\s+synthetic;", text):
        sys.exit(f"{name} does not declare itself synthetic")
    body = re.search(r"^data\s*\((.*?)\)\s*;", text, re.S | re.M).group(1)
    return [{"tmp": r7(float(a[0]) / 1e5), "C": r7(float(a[1]) * MW_PEG / 1000.0), "J": r7(float(a[3]) * LMH)}
            for a in (ln.split() for ln in body.strip().splitlines())]


FITS = {"A": "fit_gel_upTo40", "B": "fit_gel_bracket"}


def diagnostics(case):
    return {o["name"]: o["diagnostics"] for o in case.run("choupoProps")["operationResults"]}


def fits():
    d = diagnostics(Copy(FIT))
    out = {}
    for key, op in FITS.items():
        q = d[op]
        out[key] = {"k": q["fit.0.value"], "k_ci": q["fit.0.ci95"], "cg": q["fit.1.value"], "cg_ci": q["fit.1.ci95"], "rms": q["rms"], "heldOut_pct": q["heldOut_AAD_pct"],
                    "cMin": q["evidence_cMin_PEG20000"], "cMax": q["evidence_cMax_PEG20000"], "best": q["c_gelOverE_PEG20000"],
                    "best_ci": q["c_gelOverE_ci95_PEG20000"], "n": q["n_fit"], "corr": q["maxAbsCorr"]}
    return out


def k_alone(key, cg):
    """The same fit with c_gel held at `cg` and only k free."""
    c = Copy(FIT)
    text = (c.dir / "system/propsDict").read_text()
    at = text.index(f"name      {FITS[key]};")
    a, b = text.rfind("\n    {\n", 0, at), text.index("\n    }", at) + 6
    op = once(text[a:b], r"\{ path transportParameters\.gel\.c_gel;[^}]*\}[^\n]*\n", "\n", "the free c_gel")
    op = once(op, r"solute    PEG20000;", f"solute    PEG20000;\n                    c_gel     {cg:.9g};", "the held c_gel")
    op = re.sub(r"output \{[^}]*\}", "", op)
    (c.dir / "system/propsDict").write_text(text[:text.index("\noperations\n")] + "\noperations\n(" + op + "\n);\n")
    q = diagnostics(c)[FITS[key]]
    return {"cg": r7(cg), "k": q["fit.0.value"], "rms": q["rms"]}


# ---- the plant ----------------------------------------------------------------------------------------

def event(quantity, op, value, then):
    return "{ when { unit retentate; quantity %s; op %s; value %.10g; } action %s; }" % (quantity, op, value, then)


def ratio(v):
    return f"setParameter; unit retentate; key diafiltrateRatio; value {v}"


def plant(switch, wash_to=SALT_END, final=None, k=None, cg=None, area=None, tmp_bar=None, every=600, limit=400000):
    """diafilter06 with its switch at `switch` g/L, washed to `wash_to` mg/L, and concentrated to `final` g/L if given."""
    c = Copy(PLANT)
    lines = [event("c_b_PEG20000", "ge", switch / MW_PEG, ratio(1)), event("c_b_NaCl", "le", wash_to / 1000.0 / MW_SALT, "end" if final is None else ratio(0))]
    if final is not None:
        lines.append(event("c_b_PEG20000", "ge", final / MW_PEG, "end"))
    c.sub(FS, r"\nrecipe\s*\(.*\);", "\nrecipe\n(\n    " + "\n    ".join(lines) + "\n);")
    c.sub(CD, r"endTime\s+[0-9.]+;", f"endTime {limit};").sub(CD, r"writeInterval\s+[0-9.]+;", f"writeInterval {every};")
    if k is not None:
        c.sub(FS, r"k_film\s+[0-9.e-]+ m/s;", f"k_film {k:.9g} m/s;").sub(FS, r"c_gel\s+[0-9.]+;", f"c_gel {cg:.9g};")
    if area is not None:
        c.sub(FS, r"area\s+[0-9.]+;", f"area {area:.9g};")
    res = c.run()
    return res["kpis"]["retentate"], res["kpis"]["campaign"]


def row(switch, k, camp):
    if camp["ended_by_recipe"] != 1:
        sys.exit(f"switch {switch}: the recipe never ended the run")
    arcs = 3 if "arc3_tEnd_s" in k else 2
    h = lambda i: (k[f"arc{i}_tEnd_s"] - k[f"arc{i}_tStart_s"]) / 3600.0
    V = k["V_final_m3"] * 1e3
    return {"at": r7(switch), "t": r7(k["t_end"] / 3600.0), "t1": r7(h(1)), "t2": r7(h(2)), "t3": r7(h(3)) if arcs == 3 else 0.0,
            "V": r7(k["arc1_V_final_m3"] * 1e3), "N": r7(k["arc2_diavolumes"]), "water": r7(k["arc2_V_permeated_m3"] * 1e3), "J": r7(k["arc2_J_w_mean_LMH"]),
            "product": r7(V), "C": r7(k["n_PEG20000_final"] * MW_PEG * 1e3 / V), "salt": r7(k["n_NaCl_final"] * MW_SALT * 1e6 / V),
            "closure": float("%.1e" % max(abs(camp["mass_closure_rel"]), abs(camp["element_worst_closure_rel"])))}


def last(switch, **kw):
    return row(switch, *plant(switch, **kw))


def then_conc(switch, **kw):
    """Three arcs, with the wash target such that the PRODUCT holds 20 mg/L."""
    if switch >= FINAL:
        return last(switch, **kw)
    first = row(switch, *plant(switch, final=FINAL, **kw))
    return row(switch, *plant(switch, wash_to=SALT_END * SALT_END / first["salt"], final=FINAL, **kw))


def wash_first():
    """The same product with the two arcs the other way round: a constant-volume wash of the whole charge, then the concentration."""
    def once_at(target):
        c = Copy(PLANT)
        c.sub(FS, r"\nrecipe\s*\(.*\);", "\nrecipe\n(\n    " + event("c_b_NaCl", "le", target / 1000.0 / MW_SALT, ratio(0)) + "\n    " + event("c_b_PEG20000", "ge", FINAL / MW_PEG, "end") + "\n);")
        c.sub(FS, r"mode\s+concentration;", "mode constantVolume;").sub(CD, r"endTime\s+[0-9.]+;", "endTime 400000;").sub(CD, r"writeInterval\s+[0-9.]+;", "writeInterval 600;")
        k = c.run()["kpis"]["retentate"]
        return k, k["n_NaCl_final"] * MW_SALT * 1e3 / k["V_final_m3"]
    k, salt = once_at(SALT_END)
    k, salt = once_at(SALT_END * SALT_END / salt)
    return {"t": r7(k["t_end"] / 3600.0), "tWash": r7(k["arc1_tEnd_s"] / 3600.0), "N": r7(k["arc1_diavolumes"]), "water": r7(k["arc1_V_permeated_m3"] * 1e3), "V": r7(k["arc1_V_final_m3"] * 1e3),
            "J": r7(k["arc1_J_w_mean_LMH"]), "salt": r7(salt)}


def law(tmp_bar):
    c = Copy(PLANT)
    c.sub(FS, r"\nrecipe\s*\(.*\);", "\nrecipe\n(\n    " + event("c_b_PEG20000", "ge", 230.0 / MW_PEG, "end") + "\n);")
    c.sub(FS, r"P_permeate\s+1\.01325 bar;", f"P_permeate {6.01325 - tmp_bar:.6f} bar;").sub(CD, r"endTime\s+[0-9.]+;", "endTime 400000;")
    k = c.run()["kpis"]["retentate"]
    pts, seen = [], 0.0
    for r in c.rows():
        C = float(r["retentate.c_b_PEG20000"]) * MW_PEG
        if not pts or C >= seen + 2.5:
            pts.append([r7(C), r7(float(r["retentate.J_w_LMH"])), r7(float(r["retentate.cJ_PEG20000"]))])
            seen = C
    return {"tmp": tmp_bar, "best": r7(k["c_atCJmax_PEG20000"]), "max": r7(k["cJ_max_PEG20000"]), "passed": k["cJ_max_passed_PEG20000"],
            "gelOverE": r7(k["c_gelOverE_PEG20000"]), "rows": pts}


def shipped():
    """diafilter07 as it is: the fit read from the membrane record."""
    k = Copy(FITTED).run()["kpis"]["retentate"]
    return {"t": r7(k["t_end"] / 3600.0), "best": r7(k["c_gelOverE_PEG20000"])}


def afternoon():
    """2 L of 20 g/L of PEG and 1 g/L of salt on the bench's own 0.036 m2, on the fitted record: no transfer of the film."""
    n = {"PEG20000": 0.040 / MW_PEG, "NaCl": 0.002 / MW_SALT}
    fitted = float(re.search(r"c_gel\s+([0-9.]+);", (TUT / FITTED / "constant/assets/UF10_labstak_fitted.dat").read_text()).group(1))
    switch, water = fitted / 2.718281828459045, 1.96
    for _ in range(2):
        n["water"] = water / MW_WATER
        total = sum(n.values())
        c = Copy(FITTED)
        c.sub("0/internalStates/retentate", r"totalMoles\s+[0-9.]+;", f"totalMoles   {total:.12g};").sub("0/internalStates/retentate", r"\n(\s+)V(\s+)[0-9.]+;", "\n    V            0.002;")
        for s in n:
            c.sub("0/internalStates/retentate", rf"\b{s}\s+[0-9.]+;", f"{s} {n[s] / total:.12g};")
        c.sub(FS, r"area\s+[0-9.]+;", "area 0.036;").sub(FS, r"filmTransfer[^;]*;", "").sub(CD, r"atol\s+[0-9.e-]+;", "atol 1.0e-17;").sub(CD, r"writeInterval\s+[0-9.]+;", "writeInterval 300;")
        c.sub(FS, r"\nrecipe\s*\(.*\);", "\nrecipe\n(\n    " + event("c_b_PEG20000", "ge", switch / MW_PEG, ratio(1)) + "\n    " + event("diavolumes", "ge", 1.0, "end") + "\n);")
        c.sub(CD, r"endTime\s+[0-9.]+;", "endTime 100000;")
        k = c.run()["kpis"]["retentate"]
        water += (0.002 - k["V_initial_m3"]) * 997.0
    pts = [[r7(float(r["t"]) / 3600.0), r7(float(r["retentate.V_m3"]) * 1e3), r7(float(r["retentate.J_w_LMH"]))] for r in c.rows()]
    rows = c.rows()
    return {"area": 0.036, "V0": r7(k["V_initial_m3"] * 1e3), "C0": r7(float(rows[0]["retentate.c_b_PEG20000"]) * MW_PEG), "V": r7(k["arc1_V_final_m3"] * 1e3), "at": r7(switch),
            "t1": r7(k["arc1_tEnd_s"] / 3600.0), "t": r7(k["t_end"] / 3600.0), "J0": pts[0][2], "J": r7(k["arc2_J_w_mean_LMH"]), "water": r7(k["arc2_V_permeated_m3"] * 1e3),
            "salt0": r7(float(rows[0]["retentate.c_b_NaCl"]) * MW_SALT), "kept": r7(k["arc2_recovery_NaCl"]), "rows": pts}


# ---- the table -----------------------------------------------------------------------------------------

def build():
    A, B = design("synthetic_designA_upTo40gL.dat"), design("synthetic_designB_bracket150gL.dat")
    text = (TUT / PLANT / FS).read_text()
    rig = {"k": float(re.search(r"k_film\s+([0-9.e-]+)", text).group(1)), "cg": float(re.search(r"c_gel\s+([0-9.]+)", text).group(1)),
           "area": float(re.search(r"area\s+([0-9.]+)", text).group(1)), "tmp": 5.0,
           "Lp": r7(float(re.search(r"^A_w\s+([0-9.e-]+)", (TUT / PLANT / "constant/assets/UF10_labstak.dat").read_text(), re.M).group(1)) * LMH)}
    fit = fits()
    with ThreadPoolExecutor(3) as pool:
        ends = {k: [pool.submit(k_alone, k, fit[k]["cg"] + s * fit[k]["cg_ci"]) for s in (-1, 1)] for k in fit}
        bench = [pool.submit(bench_at, t) for t in TMP]
        laws = [pool.submit(law, t) for t in PRESSURES]
        e = rig["cg"] / 2.718281828459045
        grid = sorted(GRID + [r7(e)])
        two, three = [pool.submit(last, c) for c in grid], [pool.submit(then_conc, c) for c in grid]
        rec, aft, first = pool.submit(shipped), pool.submit(afternoon), pool.submit(wash_first)
        ends = {k: [f.result() for f in v] for k, v in ends.items()}
        promised, comes = {}, {}
        for k, f in fit.items():
            at = f["best"]
            promised[k] = [pool.submit(then_conc, at, k=q["k"], cg=q["cg"]) for q in (ends[k][0], f, ends[k][1])]
            comes[k] = pool.submit(then_conc, at)
        typedB = pool.submit(last, fit["B"]["best"], k=fit["B"]["k"], cg=fit["B"]["cg"])
        three = [f.result() for f in three]
        best = min(three, key=lambda r: r["t"])
        area = r7(rig["area"] * best["t"] / BUDGET)
        fits_area = pool.submit(then_conc, best["at"], area=area)
        out = {
            "_comment": "RECORDED native runs by bin/curate/c1009_uf_rows.py; --check re-runs. Do not edit.",
            "cases": {"bench": BENCH, "fit": FIT, "plant": PLANT, "fitted": FITTED},
            "rig": rig, "task": {"V0": None, "C0": None, "salt0": None, "saltEnd": SALT_END, "final": FINAL, "budget": BUDGET},
            "bench": [f.result() for f in bench], "designs": {"A": A, "B": B}, "fits": fit, "ends": ends, "law": [f.result() for f in laws],
            "washFirst": first.result(), "last": [f.result() for f in two], "thenConc": three,
            "models": {k: {"at": r7(fit[k]["best"]), "promised": [f.result() for f in promised[k]], "comes": comes[k].result()} for k in fit},
            "record": rec.result(), "recordTyped": typedB.result()["t"], "area": {"m2": area, "t": fits_area.result()["t"]}, "afternoon": aft.result(),
        }
    if abs(out["record"]["t"] / out["recordTyped"] - 1) > 2e-5:                     # one row each 60 s there, each 600 s here
        sys.exit(f"the fit typed in the case gives {out['recordTyped']} h and the shipped record {out['record']['t']} h")
    c = Copy(PLANT)
    c.run()
    r0 = c.rows()[0]
    V0 = float(r0["retentate.V_m3"])
    out["task"].update(V0=r7(V0 * 1e3), C0=r7(float(r0["retentate.c_b_PEG20000"]) * MW_PEG), salt0=r7(float(r0["retentate.c_b_NaCl"]) * MW_SALT * 1e3))
    return out


def differs(a, b, where=""):
    if isinstance(a, dict) and isinstance(b, dict):
        return [d for k in sorted(set(a) | set(b)) if k != "closure" for d in differs(a.get(k), b.get(k), f"{where}.{k}")]
    if isinstance(a, list) and isinstance(b, list):
        return [f"{where}: {len(a)} and {len(b)} entries"] if len(a) != len(b) else [d for i, (x, y) in enumerate(zip(a, b)) for d in differs(x, y, f"{where}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return [] if abs(a - b) <= 5e-6 * max(abs(a), abs(b)) + 1e-9 else [f"{where}: {a} and {b}"]
    return [] if a == b else [f"{where}: {a!r} and {b!r}"]


def text_of(o):
    """One line per row, so that a change of one run is a change of one line."""
    def put(v, pad):
        if isinstance(v, dict) and any(isinstance(x, (dict, list)) for x in v.values()):
            return "{\n" + ",\n".join(f"{pad} {json.dumps(k)}: {put(x, pad + ' ')}" for k, x in v.items()) + f"\n{pad}}}"
        if isinstance(v, list) and v and isinstance(v[0], (dict, list)):
            return "[\n" + ",\n".join(f"{pad} {put(x, pad + ' ')}" for x in v) + f"\n{pad}]"
        return json.dumps(v)
    return put(o, "") + "\n"


def main():
    have = json.loads(OUT.read_text()) if OUT.exists() else None
    out = json.loads(json.dumps(build()))
    worst = max(r["closure"] for r in out["last"] + out["thenConc"])
    if worst > 1e-9:
        sys.exit(f"a campaign leaves {worst} of its mass or of an element open")
    if "--check" in sys.argv[1:]:
        bad = differs(have, out) if have else ["no table"]
        for d in bad[:20]:
            print("c1009_uf_rows:", d)
        print(f"c1009_uf_rows: {len(out['last']) + len(out['thenConc'])} recipes, worst closure {worst:.1e}, {len(bad)} difference(s)")
        sys.exit(1 if bad else 0)
    OUT.write_text(text_of(out))
    print("wrote", OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
