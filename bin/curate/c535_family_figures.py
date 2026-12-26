#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c535_family_figures -- record the engine runs drawn on the family cards of
the EduTools entry page (BACKLOG C535 item 3; docs/design/c535-the-door.md
section 4, D3, under the architect's decisions of its section 9 point 4).

    bin/curate/c535_family_figures.py            write the recording
    bin/curate/c535_family_figures.py --check    run again; exit 1 when the file differs
    CHOUPO_BATCH=/path/to/choupoBatch CHOUPO_SOLVE=/path/to/choupoSolve bin/curate/...

A family's figure is a RECORDING of a run that one of the family's own
chapters makes.  Each shipped case is copied to a fresh temporary folder, the
inputs named below are rewritten there, the binary runs, and the columns of
its output are copied into the JSON together with a small drawing of them
(inline SVG text).  Four families have one:

  drying              batch/drying/dryer01_sucrose_tray, run twice: as shipped
                      and with the humidity ratio Y of the gas raised to the
                      default of the second gas of the chapter
                      equilibrium-moisture.  Column dryer.X_kg_kg against t.
  pressure-and-flow   steady/hydraulics/pumpSystem01_operating_point as
                      shipped (its own 13-point sweep of the feed flow).
                      Columns pump01.dP and P1.deltaP against streams.feed.F.
                      The crossing is NOT marked: the run does not print it.
  energy-integration  steady/heat/pinch01_four_stream_classic as shipped.  The
                      hot and cold rows of reports/pinch/compositeCurves.csv;
                      the cold curve is drawn moved to the right by the
                      cold_curve_offset_kW that the run prints in
                      reports/pinch/summary.csv, as the chapter does, and the
                      caption says so.
  adsorption          batch/adsorber/batch13_breakthrough_co2 with
                      writeInterval 100 s -> 40 s (more rows of the same run;
                      the times its golden file pins do not move).  Column
                      bed.y_out_CO2 against t.

REFUSED, and written in the JSON's `about`: Phase equilibrium (the loop of a
cubic isotherm is the page's algebra, not a run) and Distillation (the
staircase is the page's construction on the engine's curve).  A family with no
honest figure has none.

WHAT THE SCRIPT COMPUTES.  No physics.  It multiplies a column by a unit
factor (Pa to kPa), adds the run's own offset to the cold curve, and maps
numbers to the drawing (a straight scale per axis, one decimal).  The values
each figure is HELD TO are those that the case's golden file pins; they are
copied from the run's result into `held`, and gui/tests/familyFigures.test.ts
compares them with the `expected` file and with the drawing.

THE DRAWING'S GRAMMAR IS CLOSED (gui/src/ui/methods/familyFigureGrammar.ts is
its one home; bin/curate/method_tools.mjs refuses anything else): elements
svg, title, polyline, line, circle; classes fig-frame, fig-a, fig-b, fig-guide,
fig-mark; no style, no color, no text.  Color comes from the page, by class.

--check ignores `engineCommit` (the commit that ran) and compares numbers
within 1e-6 relative, drawing coordinates within one rounding step.

Writes gui/src/ui/methods/familyFiguresRecorded.json.
"""
import csv
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "gui", "src", "ui", "methods", "familyFiguresRecorded.json")


def binary(env_name, name):
    b = os.environ.get(env_name, os.path.join(ROOT, name))
    return b if os.path.exists(b) else name


BIN = {"choupoBatch": binary("CHOUPO_BATCH", "choupoBatch"), "choupoSolve": binary("CHOUPO_SOLVE", "choupoSolve")}

# The drawing: a 240 x 135 box, the two axes on its left and bottom edges.
FRAME = {"width": 240, "height": 135, "left": 8, "right": 234, "top": 8, "bottom": 127}

# The humidity ratio of the second tray: the default of the control of the
# chapter equilibrium-moisture (HUMID_AIR_KNOB.def in whichTowelFacts.ts; the
# test holds the two equal).
HUMID_Y = 0.018
BREAKTHROUGH_WRITE_S = 40

ABOUT = ("RECORDED engine runs drawn as the figures of the family cards of the EduTools entry page; written by "
         "bin/curate/c535_family_figures.py, do not edit by hand.  Each figure is a run that a chapter of the family "
         "makes: the plotted points are columns of the run's output, and `held` lists the values that the case's golden "
         "file pins.  REFUSED: Phase equilibrium (the loop of a cubic isotherm is the page's algebra, not a run) and "
         "Distillation (the staircase is the page's construction on the engine's curve; decided again when its chapter "
         "is converted).  A family with no honest figure has none, and its card is shorter.")


class Run:
    """One run of a shipped case in a fresh temporary folder."""

    def __init__(self, case, binary_name, rewrite=()):
        self.case = case
        self.tmp = tempfile.mkdtemp(prefix="c535fig-")
        self.dir = os.path.join(self.tmp, "case")
        shutil.copytree(os.path.join(ROOT, "tutorials", *case.split("/")), self.dir,
                        ignore=shutil.ignore_patterns("expected", "reports", "converged", "log.*", "*.csv", "latest", "postProcessing"))
        for rel, pattern, text in rewrite:
            path = os.path.join(self.dir, rel)
            src = open(path, encoding="utf-8").read()
            new, n = re.subn(pattern, text, src, flags=re.M)
            if n != 1:
                raise RuntimeError("%s: %r matched %d times in %s" % (case, pattern, n, rel))
            open(path, "w", encoding="utf-8").write(new)
        p = subprocess.run([BIN[binary_name], "."], cwd=self.dir, capture_output=True, text=True,
                           env=dict(os.environ, CHOUPO_HOME=ROOT))
        if "<<<Choupo:result-begin>>>" not in p.stdout:
            raise RuntimeError("%s: no result: %s" % (case, (p.stdout + p.stderr)[-400:]))
        self.result = json.loads(p.stdout.split("<<<Choupo:result-begin>>>")[1].split("<<<Choupo:result-end>>>")[0])
        if not self.result.get("converged"):
            raise RuntimeError("%s: not converged" % case)
        self.commit = self.result["citation"]["commit"]

    def rows(self, rel):
        with open(os.path.join(self.dir, rel), encoding="utf-8", newline="") as fh:
            return list(csv.DictReader(fh))

    def column(self, rel, name):
        return [float(r[name]) for r in self.rows(rel)]

    def kpi(self, unit, key):
        return self.result["kpis"][unit][key]

    def close(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


def text_number(v):
    """A number as a caption prints it: at most 4 significant digits, no exponent."""
    s = "%.4g" % v
    return ("%f" % float(s)).rstrip("0").rstrip(".") if "e" in s else s


def px(v, axis, lo, hi):
    f = (v - axis["min"]) / (axis["max"] - axis["min"])
    if f < -1e-9 or f > 1 + 1e-9:
        raise RuntimeError("%s = %r is outside the window %r to %r" % (axis["quantity"], v, axis["min"], axis["max"]))
    return "%.1f" % (lo + f * (hi - lo))


def draw(fig):
    """The SVG text of a figure, in the closed grammar: title, frame, guides, curves, marks."""
    X = lambda v: px(v, fig["x"], FRAME["left"], FRAME["right"])
    Y = lambda v: px(v, fig["y"], FRAME["bottom"], FRAME["top"])
    caption = fig["caption"]
    if re.search(r'[<>&"]', caption):
        raise RuntimeError("the caption holds a character the grammar refuses: %r" % caption)
    o = ['<svg class="fam-fig" viewBox="0 0 %d %d" role="img" aria-label="%s">' % (FRAME["width"], FRAME["height"], caption),
         "<title>%s</title>" % caption,
         '<polyline class="fig-frame" points="%d.0,%d.0 %d.0,%d.0 %d.0,%d.0"/>'
         % (FRAME["left"], FRAME["top"], FRAME["left"], FRAME["bottom"], FRAME["right"], FRAME["bottom"])]
    for g in fig["guides"]:
        o.append('<line class="fig-guide" x1="%s" y1="%s" x2="%s" y2="%s"/>' % (X(g["x1"]), Y(g["y1"]), X(g["x2"]), Y(g["y2"])))
    for c in fig["curves"]:
        pts = " ".join("%s,%s" % (X(x * c["xFactor"] + c["xShift"]), Y(y * c["yFactor"])) for x, y in zip(c["x"], c["y"]))
        o.append('<polyline class="%s" points="%s"/>' % (c["class"], pts))
    for m in fig["marks"]:
        o.append('<circle class="fig-mark" cx="%s" cy="%s" r="2.6"/>' % (X(m["x"]), Y(m["y"])))
    o.append("</svg>")
    return "".join(o)


def curve(cls, name, x_column, y_column, x, y, x_factor=1, y_factor=1, x_shift=0):
    return {"class": cls, "name": name, "xColumn": x_column, "yColumn": y_column,
            "xFactor": x_factor, "yFactor": y_factor, "xShift": x_shift, "x": x, "y": y}


def held(run, kind, unit, key, shows):
    """A value that the case's golden file pins (`kind unit key` in its expected file), copied from this run."""
    value = run.result["streams"][unit][key] if kind == "stream" else run.kpi(unit, key)
    return {"golden": [kind, unit, key], "value": value, "shows": shows}


def drying():
    case = "batch/drying/dryer01_sucrose_tray"
    a = Run(case, "choupoBatch")
    b = Run(case, "choupoBatch", [("system/flowsheetDict", r"^(\s*Y\s+)0\.010;", r"\g<1>%r;" % HUMID_Y)])
    try:
        t_a, x_a = a.column("trajectory.csv", "t"), a.column("trajectory.csv", "dryer.X_kg_kg")
        t_b, x_b = b.column("trajectory.csv", "t"), b.column("trajectory.csv", "dryer.X_kg_kg")
        return {
            "chapters": ["drying", "equilibrium-moisture"], "case": case, "binary": "choupoBatch",
            "changed": ["second curve only: humidity ratio Y of the gas, 0.010 -> %s kg/kg" % text_number(HUMID_Y)],
            "caption": "Water left in a tray of wet sucrose against time: in the hot gas of the case (solid) and in the same gas "
                       "made more humid (dashed), which dries slower and stops higher. The dot is the end of the constant rate.",
            "x": {"quantity": "time", "unit": "s", "min": 0, "max": 3000},
            "y": {"quantity": "water in the solid", "unit": "kg per kg of dry solid", "min": 0, "max": 0.3},
            "curves": [curve("fig-a", "the gas of the case", "t", "dryer.X_kg_kg", t_a, x_a),
                       curve("fig-b", "the same gas, more humid", "t", "dryer.X_kg_kg", t_b, x_b)],
            "guides": [],
            "marks": [{"x": a.kpi("dryer", "t_critical"), "y": a.kpi("dryer", "X_critical")}],
            "held": [held(a, "kpi", "dryer", "X_initial", "where the solid curve starts"),
                     held(a, "kpi", "dryer", "X_final", "where the solid curve ends"),
                     held(a, "kpi", "dryer", "t_end", "the time of the last point"),
                     held(a, "kpi", "dryer", "t_critical", "the time of the dot"),
                     held(a, "kpi", "dryer", "X_critical", "the height of the dot")],
        }, a.commit
    finally:
        a.close()
        b.close()


def pressure_and_flow():
    case = "steady/hydraulics/pumpSystem01_operating_point"
    r = Run(case, "choupoSolve")
    try:
        f = r.column("sweep_pumpSystem.csv", "streams.feed.F")
        pump, line = r.column("sweep_pumpSystem.csv", "pump01.dP"), r.column("sweep_pumpSystem.csv", "P1.deltaP")
        cross = [i for i in range(len(f) - 1) if (pump[i] - line[i]) * (pump[i + 1] - line[i + 1]) < 0]
        if len(cross) != 1:
            raise RuntimeError("the two columns cross %d times" % len(cross))
        i = cross[0]
        return {
            "chapters": ["pump-system"], "case": case, "binary": "choupoSolve", "changed": [],
            "caption": "Pressure that a pump gives (solid, falling) and pressure that its line asks for (dashed, rising) against the "
                       "flow. The flow settles where the two cross, between %s and %s kmol/s."
                       % (text_number(f[i]), ("%.1f" % f[i + 1])),
            "x": {"quantity": "flow of water", "unit": "kmol/s", "min": 0.4, "max": 1.6},
            "y": {"quantity": "pressure", "unit": "kPa", "min": 0, "max": 200},
            "curves": [curve("fig-a", "the pump gives", "streams.feed.F", "pump01.dP", f, pump, y_factor=1e-3),
                       curve("fig-b", "the line asks for", "streams.feed.F", "P1.deltaP", f, line, y_factor=1e-3)],
            "guides": [], "marks": [],
            "crossing": {"between": [f[i], f[i + 1]], "note": "the run prints no crossing; these are the two rows of its sweep where the difference of the two columns changes sign"},
            "held": [held(r, "stream", "feed", "F", "the flow of the row that the two values below belong to"),
                     held(r, "kpi", "pump01", "dP", "the solid curve at that flow, in Pa"),
                     held(r, "kpi", "P1", "deltaP", "the dashed curve at that flow, in Pa")],
        }, r.commit
    finally:
        r.close()


def energy_integration():
    case = "steady/heat/pinch01_four_stream_classic"
    r = Run(case, "choupoSolve")
    try:
        rows = r.rows("reports/pinch/compositeCurves.csv")
        pick = lambda name, col: [float(x[col]) for x in rows if x["curve"] == name]
        summary = {x["key"]: x["value"] for x in r.rows("reports/pinch/summary.csv")}
        offset, h_pinch = float(summary["cold_curve_offset_kW"]), float(summary["H_pinch_kW"])
        t_hot, t_cold = r.kpi("pinch", "T_pinch_hot_K"), r.kpi("pinch", "T_pinch_cold_K")
        return {
            "chapters": ["pinch-composite"], "case": case, "binary": "choupoSolve", "changed": [],
            "caption": "Hot streams cooling (dashed) and cold streams heating (solid) against the heat exchanged. The page slides the "
                       "cold curve to the right, here by the %s kW that the run prints, until the two are %s K apart at the "
                       "pinch (the two dots)." % (text_number(offset), text_number(r.kpi("pinch", "dTmin_K"))),
            "x": {"quantity": "heat", "unit": "kW", "min": 0, "max": 550},
            "y": {"quantity": "temperature", "unit": "K", "min": 280, "max": 430},
            "curves": [curve("fig-b", "hot composite curve", "H_kW", "T_K", pick("hot", "H_kW"), pick("hot", "T_K")),
                       curve("fig-a", "cold composite curve, moved by the run's cold_curve_offset_kW", "H_kW", "T_K",
                             pick("cold", "H_kW"), pick("cold", "T_K"), x_shift=offset)],
            "guides": [{"x1": h_pinch, "y1": t_cold, "x2": h_pinch, "y2": t_hot}],
            "marks": [{"x": h_pinch, "y": t_hot}, {"x": h_pinch, "y": t_cold}],
            "held": [held(r, "kpi", "pinch", "Q_C_min_kW", "the distance that the cold curve is moved to the right"),
                     held(r, "kpi", "pinch", "Q_H_min_kW", "how far the moved cold curve ends to the right of the hot curve"),
                     held(r, "kpi", "pinch", "T_pinch_hot_K", "the upper dot"),
                     held(r, "kpi", "pinch", "T_pinch_cold_K", "the lower dot"),
                     held(r, "kpi", "pinch", "dTmin_K", "the height between the two dots")],
        }, r.commit
    finally:
        r.close()


def adsorption():
    case = "batch/adsorber/batch13_breakthrough_co2"
    r = Run(case, "choupoBatch", [("system/controlDict", r"^writeInterval(\s+)100;", r"writeInterval\g<1>%d;" % BREAKTHROUGH_WRITE_S)])
    try:
        fs = open(os.path.join(r.dir, "system", "flowsheetDict"), encoding="utf-8").read()
        feed = float(re.search(r"feed\s*\{\s*molarComposition\s*\{\s*CO2\s+([-0-9.eE+]+);", fs).group(1))
        t, y = r.column("trajectory.csv", "t"), r.column("trajectory.csv", "bed.y_out_CO2")
        t5, t95 = r.kpi("bed", "t_breakthrough_5pct_CO2"), r.kpi("bed", "t_breakthrough_95pct_CO2")
        return {
            "chapters": ["breakthrough"], "case": case, "binary": "choupoBatch",
            "changed": ["writeInterval 100 s -> %d s: more rows of the same run are written" % BREAKTHROUGH_WRITE_S],
            "caption": "Carbon dioxide in the gas that leaves a bed of zeolite against time: none for a long time, then the front "
                       "arrives. The two vertical lines are the times of 5 % and of 95 % of the feed's content.",
            "x": {"quantity": "time", "unit": "s", "min": 0, "max": 4200},
            "y": {"quantity": "mole fraction of carbon dioxide at the outlet", "unit": "", "min": 0, "max": feed},
            "curves": [curve("fig-a", "outlet", "t", "bed.y_out_CO2", t, y)],
            "guides": [{"x1": t5, "y1": 0, "x2": t5, "y2": feed}, {"x1": t95, "y1": 0, "x2": t95, "y2": feed}],
            "marks": [],
            "feed": {"y_CO2": feed, "note": "read from the case's flowsheetDict (feed molarComposition)"},
            "held": [held(r, "kpi", "bed", "t_breakthrough_5pct_CO2", "the first vertical line"),
                     held(r, "kpi", "bed", "t_breakthrough_95pct_CO2", "the second vertical line"),
                     held(r, "kpi", "bed", "t_end", "the time of the last point"),
                     held(r, "kpi", "bed", "c_out_over_cin_final_CO2", "the last point over the feed's mole fraction")],
        }, r.commit
    finally:
        r.close()


def build():
    figures, commits = {}, set()
    for family, make in (("drying", drying), ("pressure-and-flow", pressure_and_flow),
                         ("energy-integration", energy_integration), ("adsorption", adsorption)):
        fig, commit = make()
        fig["svg"] = draw(fig)
        figures[family] = fig
        commits.add(commit)
    if len(commits) != 1:
        raise RuntimeError("the runs name more than one engine commit: %s" % sorted(commits))
    return {"about": ABOUT, "engineCommit": commits.pop(), "frame": FRAME, "figures": figures}


def same(a, b, path=""):
    """None when equal within the bands of --check, else where the two differ."""
    if isinstance(a, dict) and isinstance(b, dict):
        if sorted(a) != sorted(b):
            return "%s: keys %s against %s" % (path, sorted(a), sorted(b))
        for k in a:
            d = same(a[k], b[k], "%s/%s" % (path, k))
            if d:
                return d
        return None
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return "%s: %d items against %d" % (path, len(a), len(b))
        for i, (x, y) in enumerate(zip(a, b)):
            d = same(x, y, "%s[%d]" % (path, i))
            if d:
                return d
        return None
    if isinstance(a, bool) or isinstance(b, bool):
        return None if a == b else "%s: %r against %r" % (path, a, b)
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return None if abs(a - b) <= 1e-6 * max(abs(a), abs(b)) + 1e-12 else "%s: %r against %r" % (path, a, b)
    if isinstance(a, str) and isinstance(b, str) and path.endswith("/svg"):
        num = r"-?\d+\.\d"
        if re.sub(num, "#", a) != re.sub(num, "#", b):
            return "%s: the drawings differ in form" % path
        for x, y in zip(re.findall(num, a), re.findall(num, b)):
            if abs(float(x) - float(y)) > 0.11:
                return "%s: a coordinate %s against %s" % (path, x, y)
        return None
    return None if a == b else "%s: %r against %r" % (path, a, b)


def main(argv):
    new = build()
    if "--check" in argv:
        try:
            old = json.load(open(OUT, encoding="utf-8"))
        except (OSError, ValueError) as e:
            print("c535_family_figures: %s cannot be read: %s" % (os.path.relpath(OUT, ROOT), e), file=sys.stderr)
            return 1
        old.pop("engineCommit", None)
        new.pop("engineCommit", None)
        d = same(old, new)
        if d:
            print("c535_family_figures: the recording is stale (%s) -- run bin/curate/c535_family_figures.py" % d, file=sys.stderr)
            return 1
        print("c535_family_figures: %d figures equal a fresh run" % len(new["figures"]))
        return 0
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(new, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    print("c535_family_figures: wrote %s (%d figures, engine %s)" % (os.path.relpath(OUT, ROOT), len(new["figures"]), new["engineCommit"]))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
