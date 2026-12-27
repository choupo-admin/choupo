#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1030_figure_rows -- writes gui/src/ui/methods/figureRowsRecorded.json from native runs.

    bin/curate/c1030_figure_rows.py           run (needs built choupoSolve, choupoProps and choupoBatch) and write
    bin/curate/c1030_figure_rows.py --check   re-run and fail when the rows on disk differ

WHAT IS RECORDED (C1030, the rows five chapters draw and no golden row holds):

  purge   tutorials/steady/flowsheets/ammonia01_synthesis_loop at three purge
          fractions, on scratch copies (chapter recycle-and-purge): the molar flow
          of every stream and of its argon and hydrogen, as converged/ writes them.
  gibbs   H_ig and S_ig of the propertyPoint operation on the mixtures the shift
          reaction passes through between the feed and full conversion (chapter
          reaction-equilibrium), on the property package of
          reactionEquilibrium01_water_gas_shift_K at 800 K and 1 bar.  The page
          forms G = H - T S from them, and nothing else.
  pipe    tutorials/steady/hydraulics/pipe01_water_line at several flows in three
          lines (the case's; the same pipe with hotter, thinner water; a pipe of
          half the diameter with the same relative roughness): velocity, Reynolds
          number and friction factor of each (chapter dimensionless-groups).
  glass   tutorials/batch/adsorber/batch31_glass_bed_packings with six of the
          packings of the page glass-adsorber (four sizes of 13X, and 5A and
          carbon at 2 mm): breakthrough time, stoichiometric time and pressure
          drop, the KPIs the page reads for the packing it runs.
  heldout tutorials/props/curation/curate02_vle_heldout_ethanol_water: what the
          fitted pair gives less what was measured, in kelvin, at each of the
          fourteen points (chapter property-data-sources).

THE RECORDER REFUSES when a run does not exit 0, when the run at the fraction of
the case leaves its golden stream flows, when the pipe of the case leaves its
golden rows, when the reference packing of the glass column leaves its golden
rows, when the four held-out differences leave the golden mean and maximum, or
when the argon of the three exits is not the argon of the make-up.  --check compares numbers to 1e-6 relative.

The binaries: those of this tree when built, else $CHOUPO_BIN.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/figureRowsRecorded.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
LOOP = "steady/flowsheets/ammonia01_synthesis_loop"
FRACTIONS = (0.01, 0.05, 0.20)
CASE_FRACTION = 0.05
STREAMS = ("makeup", "recycle", "mixed", "reacted", "unreactedGas", "purge", "productNH3", "letdownGas")
SHIFT = "props/gibbs/reactionEquilibrium01_water_gas_shift_K"
SHIFT_T, SHIFT_P = 800, 1
# conversion of the feed: denser at the two ends, where the logarithms turn
CONVERSION = (0, 0.002, 0.005, 0.01, 0.02, 0.04, 0.06, 0.08) + tuple(round(0.1 + 0.05 * i, 2) for i in range(17)) \
    + (0.92, 0.94, 0.96, 0.98, 0.99, 0.995, 0.998, 1)
FEED = {"CO": 0.5, "water": 0.5, "CO2": 0.0, "H2": 0.0}
NU = {"CO": -1, "water": -1, "CO2": 1, "H2": 1}
PIPE = "steady/hydraulics/pipe01_water_line"
# id, diameter in m, temperature in K, flows in kmol/h; the roughness keeps the ratio of the case
PIPE_LINES = (("case", 0.1, 300, (300, 600, 1000, 2000, 4000, 7000)), ("hot", 0.1, 350, (300, 600, 1000, 2000, 4000, 7000)),
              ("narrow", 0.05, 300, (75, 150, 250, 500, 1000, 1750)))
PIPE_ROUGH = 4.6e-4
GLASS = "batch/adsorber/batch31_glass_bed_packings"
# id of gui/src/case/glassBed.ts, and what it writes: (file, pattern, replacement); held to that module by gui/tests/c1030Batch5a.test.ts
GLASS_D = ("constant/adsorbents/zeolite13X_beads.dat", r"(\n\s+dParticle\s+)2\.0( mm;)")
GLASS_FS = "system/flowsheetDict"
GLASS_ID = (GLASS_FS, r"(\n\s+adsorbent\s+)zeolite13X_beads(;)")
GLASS_BEDS = (("beads13X_4mm", ((*GLASS_D, "4"),)), ("beads13X_2mm", ()), ("beads13X_1mm", ((*GLASS_D, "1"),)), ("powder13X", ((*GLASS_D, "0.2"),)),
              ("beads5A_2mm", ((*GLASS_ID, "zeolite5A_beads"),)),
              ("granulesCarbon_2mm", ((*GLASS_ID, "activatedCarbon_granules"), (GLASS_FS, r"(\n\s+epsP\s+)0\.35(;)", "0.6"),
                                      (GLASS_FS, r"(\n\s+)micropore( \{)", "microporeAbsent"))))
GLASS_KPI = {"t5": "t_breakthrough_5pct_CO2", "tst": "t_stoichiometric_CO2", "dP": "deltaP_first_to_out_Pa"}
HELD = "props/curation/curate02_vle_heldout_ethanol_water"
HELD_OP = "nrtl_etoh_water_heldout"
SKIP = shutil.ignore_patterns("converged", "reports", "postProcessing", "README.md")


def die(why):
    sys.exit("c1030_figure_rows REFUSES: " + why)


def run(name, case, edit):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            break
    else:
        die("no %s: build this tree or set CHOUPO_BIN" % name)
    dst = Path(tempfile.mkdtemp(prefix="c1030_")) / Path(case).name
    shutil.copytree(ROOT / "tutorials" / case, dst, ignore=SKIP)
    edit(dst)
    p = subprocess.run([str(c)], cwd=dst, env=ENV, capture_output=True, text=True)
    if p.returncode != 0:
        die("%s exit %d: %s" % (case, p.returncode, (p.stdout + p.stderr)[-400:]))
    return dst, p.stdout


def flows(path):
    text = re.sub(r"/\*.*?\*/", "", path.read_text(), flags=re.S)
    block = re.search(r"componentMolarFlows\s*\{([^}]*)\}", text)
    if not block:
        die("no componentMolarFlows in " + path.name)
    return {k: float(v) for k, v in re.findall(r"(\w+)\s+([-+.0-9eE]+)\s+kmol/h\s*;", block.group(1))}


def purge_row(fraction):
    def edit(dst):
        f = dst / "system/flowsheetDict"
        new, n = re.subn(r"fractions \( 0\.05  0\.95 \);", "fractions ( %g  %g );" % (fraction, round(1 - fraction, 6)), f.read_text())
        if n != 1:
            die("the splitter line of %s changed" % LOOP)
        f.write_text(new)

    dst, _ = run("choupoSolve", LOOP, edit)
    st = {}
    for s in STREAMS:
        f = flows(dst / "converged" / s)
        st[s] = {"F": float("%.9g" % sum(f.values())), "Ar": f.get("Ar", 0.0), "H2": f.get("H2", 0.0), "NH3": f.get("NH3", 0.0)}
    out = sum(st[s]["Ar"] for s in ("purge", "productNH3", "letdownGas"))
    if abs(out - st["makeup"]["Ar"]) > 1e-3 * st["makeup"]["Ar"]:
        die("argon in %r, out %r at purge fraction %g" % (st["makeup"]["Ar"], out, fraction))
    if fraction == CASE_FRACTION:
        for s in STREAMS:
            m = re.search(r"^stream\s+%s\s+F\s+(\S+)" % s, (dst / "expected").read_text(), re.M)
            if abs(st[s]["F"] / (float(m.group(1)) * 3600) - 1) > 1e-6:
                die("%s leaves its golden row" % s)
    shutil.rmtree(dst.parent, ignore_errors=True)
    return {"fraction": fraction, "streams": st}


def gibbs_rows():
    def edit(dst):
        f = dst / "system/propsDict"
        t = f.read_text()
        ops = "".join("    { name x%d; type propertyPoint; state { T %g K; P %g bar; composition { %s } } }\n" % (
            i, SHIFT_T, SHIFT_P, " ".join("%s %.6g;" % (s, FEED[s] + NU[s] * 0.5 * c) for s in FEED)) for i, c in enumerate(CONVERSION))
        f.write_text(t[:t.index("operations\n")] + "operations\n(\n" + ops + ");\n")

    dst, log = run("choupoProps", SHIFT, edit)
    H = [float(v) for v in re.findall(r'"H_ig": (-?[0-9.eE+]+)', log)]
    S = [float(v) for v in re.findall(r'"S_ig": (-?[0-9.eE+]+)', log)]
    if len(H) != len(CONVERSION) or len(S) != len(CONVERSION):
        die("%d mixtures asked, %d enthalpies and %d entropies read" % (len(CONVERSION), len(H), len(S)))
    shutil.rmtree(dst.parent, ignore_errors=True)
    return [{"xi": round(0.5 * c, 6), "H": h, "S": s} for c, h, s in zip(CONVERSION, H, S)]


def pipe_row(d, t_k, flow):
    def edit(dst):
        for f, pattern, value in (("0/feed", r"(water\s+)2000( kmol/h;)", flow), ("0/feed", r"(\nT\s+)300( K;)", t_k),
                                  ("system/flowsheetDict", r"(\n\s+D\s+)0\.1(\s+m;)", d),
                                  ("system/flowsheetDict", r"(\n\s+roughness\s+)4\.6e-5(\s+m;)", "%.6g" % (PIPE_ROUGH * d))):
            new, n = re.subn(pattern, lambda m: m.group(1) + str(value) + m.group(2), (dst / f).read_text())
            if n != 1:
                die("%s of %s changed" % (f, PIPE))
            (dst / f).write_text(new)

    dst, log = run("choupoSolve", PIPE, edit)
    k = json.loads(log.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end")[0])["kpis"]["P1"]
    if (d, t_k, flow) == (0.1, 300, 2000):
        for key in ("velocity", "reynolds", "frictionFactorDarcy", "viscosity"):
            g = float(re.search(r"^kpi\s+P1\s+%s\s+(\S+)" % key, (dst / "expected").read_text(), re.M).group(1))
            if abs(k[key] / g - 1) > 1e-6:
                die("the %s of %s leaves its golden row" % (key, PIPE))
    shutil.rmtree(dst.parent, ignore_errors=True)
    return {"v": float("%.7g" % k["velocity"]), "Re": float("%.7g" % k["reynolds"]), "f": float("%.7g" % k["frictionFactorDarcy"])}


def golden(case, kind, name, key):
    m = re.search(r"^%s\s+%s\s+%s\s+(\S+)" % (kind, name, re.escape(key)), (ROOT / "tutorials" / case / "expected").read_text(), re.M)
    if not m:
        die("no golden %s %s in %s" % (name, key, case))
    return float(m.group(1))


def glass_row(ident, edits):
    def edit(dst):
        for f, pattern, value in edits:
            new, n = re.subn(pattern, lambda m: m.group(1) + value + m.group(2), (dst / f).read_text())
            if n != 1:
                die("%s of %s changed (%s)" % (f, GLASS, ident))
            (dst / f).write_text(new)

    dst, log = run("choupoBatch", GLASS, edit)
    k = json.loads(log.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end")[0])["kpis"]["bed"]
    if not edits:
        for key in GLASS_KPI.values():
            if abs(k[key] / golden(GLASS, "kpi", "bed", key) - 1) > 1e-6:
                die("the %s of %s leaves its golden row" % (key, GLASS))
    shutil.rmtree(dst.parent, ignore_errors=True)
    return dict({"id": ident}, **{a: float("%.9g" % k[b]) for a, b in GLASS_KPI.items()})


def heldout_rows():
    dst, _ = run("choupoProps", HELD, lambda d: None)
    rows = []
    for line in (dst / "postProcessing" / HELD_OP / "residuals.csv").read_text().splitlines()[1:]:
        series, x, y = line.split(",")[:3]
        if series not in ("residual", "heldOutResidual"):
            die("series %r in the residuals of %s" % (series, HELD))
        rows.append({"x": float(x), "d": float("%.6g" % float(y)), "held": series == "heldOutResidual"})
    d = [abs(r["d"]) for r in rows if r["held"]]
    for got, key in ((sum(d) / len(d), "bubble_aad_heldout"), (max(d), "bubble_max_heldout")):
        if abs(got / golden(HELD, "diag", HELD_OP, key) - 1) > 1e-4:
            die("%s of %s leaves its golden row" % (key, HELD))
    shutil.rmtree(dst.parent, ignore_errors=True)
    return sorted(rows, key=lambda r: r["x"])


def build():
    return {"_comment": "RECORDED native runs by bin/curate/c1030_figure_rows.py; --check re-runs. Do not edit.",
            "purge": {"case": LOOP, "unit": "kmol/h", "caseFraction": CASE_FRACTION, "rows": [purge_row(f) for f in FRACTIONS]},
            "gibbs": {"case": SHIFT, "T": SHIFT_T, "P_bar": SHIFT_P,
                      "what": "per mole of mixture (the reaction keeps the number of moles): xi in mol, H in J/mol, S in J/(mol K)",
                      "rows": gibbs_rows()},
            "pipe": {"case": PIPE, "relRough": PIPE_ROUGH, "what": "v in m/s, Re and Darcy friction factor f of the pipe's own KPIs",
                     "lines": [{"id": i, "D": d, "T": t, "rows": [pipe_row(d, t, q) for q in flows]} for i, d, t, flows in PIPE_LINES]},
            "glass": {"case": GLASS, "what": "t5 and tst in s, dP in Pa: breakthrough at 5 % of the feed, stoichiometric time, first cell centre to outlet",
                      "rows": [glass_row(i, e) for i, e in GLASS_BEDS]},
            "heldout": {"case": HELD, "what": "bubble temperature of the fitted pair less the measured one, K, against the mole fraction of ethanol", "rows": heldout_rows()}}


def same(a, b):
    if isinstance(a, dict):
        return isinstance(b, dict) and a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    if isinstance(a, list):
        return isinstance(b, list) and len(a) == len(b) and all(map(same, a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= 1e-6 * max(abs(a), abs(b), 1e-3)
    return a == b


def main(argv):
    data = build()
    if "--check" in argv:
        if not OUT.exists() or not same(json.loads(OUT.read_text()), data):
            print("c1030_figure_rows: %s is stale; run bin/curate/c1030_figure_rows.py" % OUT.relative_to(ROOT))
            return 1
        print("c1030_figure_rows: OK")
        return 0
    OUT.write_text(json.dumps(data, indent=1) + "\n")
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
