#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c588_reboiler_runs -- writes gui/src/ui/methods/reboilerCondenserRuns.json from NATIVE runs.

    bin/curate/c588_reboiler_runs.py             run the cases (needs ./choupoSolve) and write the module
    bin/curate/c588_reboiler_runs.py --check     re-run and fail when the module on disk differs

WHAT IS RECORDED (what no golden row carries): the one column of
tutorials/steady/distillation/column32_kettle_reboiler_boiling (K, the kettle) and
column32b_thermosiphon_reboiler (T, the vertical thermosiphon), run again with ONE key
changed from the shipped case (chapter `reboiler-condenser-choice`, design
docs/design/c588-reboiler-and-condenser-choice.md section 10):

  V1  the reboiler's heating utility steamLP -> steamMP        (K and T)
  V2  the column pressure 1.01325 -> 1.3 bar                    (K and T)
  V3  ... -> 1.6 bar     V4  ... -> 0.3 bar                     (K and T)
  V5  T: returnLine diameter 0.2545 -> 0.2027 m   V6  -> 0.1541 m
  V7  K: boiling model Chen with the process on the shell;  T: processSide tube -> shell
  CO1 K: model Mostinski -> Cooper alone;  CO2: and pressureFactor deleted;
      CO3: and mixtureCorrection ThomeShakir (the kettle header's own instruction, completed)
  C1  K: condenser { type partial; }       C2  orientation verticalTube
  C3  condenser processSide tube + verticalTube (coolant on the shell, Kern)
  C4  condenser processSide tube with horizontalTube          C5  condenser utility chilledWater
      (its bill too: since 2026-12-26 a run bills the condenser on the utility of its design)
  Z0  column47_decanter_subcooler as shipped: a decanter column whose condenser is two
      exchangers in series, `zones ( condense subcool )` on cooling water and chilled water
  Z1  the same column with ONE condenser on chilled water; Z2 the subcooler on cooling water (not sized: the temperatures cross)
  KNOBCORNERS  the three heating utilities steamLP, steamMP, steamHP at 0.3, 1.01325 and 1.2 bar (the live knobs' corners)
  PSCAN  the column pressure from 0.3 to 1.6 bar, both cases: the number of weeping trays
         (kpi weepingStages) and whether the reboiler is sized -- the MEASUREMENT behind the
         pressure knob's domain (the range in which no tray weeps).

Each run records the column's duties and weeping count, the reboiler's and condenser's design
values, cost, the engine's design/validity advisories of the item, and -- where the engine did
not size an item -- its sentence VERBATIM (the `[not sized]` line).  A run that is expected to
size and does not (or the reverse) stops the writer: the file is never written from a surprise.
Each case is copied to a scratch directory and run there; the tracked tree is not touched.
The test reboilerCondenserChoice.test.ts holds the shared rows of K and T equal and the shipped
runs equal to the goldens.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/reboilerCondenserRuns.json"
D = ROOT / "tutorials/steady/distillation"
SUBCOOLER = D / "column47_decanter_subcooler"
CASES = {"K": D / "column32_kettle_reboiler_boiling", "T": D / "column32b_thermosiphon_reboiler"}
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (ROOT / "choupoSolve"))   # a worktree without a build: CHOUPO_SOLVE=<primary>/choupoSolve
ITEMS = ("reboiler", "condenser")
NOT_SIZED = re.compile(r"\[not sized\] the (reboiler|condenser) of column 'column25' was NOT sized: (.*)$")


def sub(text, pattern, repl, what):
    new, n = re.subn(pattern, repl, text, flags=re.S)
    if n != 1:
        raise SystemExit("edit '%s' matched %d times (expected 1)" % (what, n))
    return new


def run(case, edits):
    """Copy the case, apply [(file, pattern, replacement, what)], run, return the parsed record."""
    d, out = solve(case, edits)
    refused = {m.group(1): m.group(2).strip() for m in map(NOT_SIZED.search, out.splitlines()) if m}
    col = d["kpis"]["column25"]
    rec = {"column": {k: col[k] for k in ("Q_reboiler_kW", "Q_condenser_kW", "Q_reboiler_ownEnvelope_kW", "T_top", "T_bottom", "weepingStages") if k in col},
           "items": {}}
    for it in ITEMS:
        e = next((x for x in d["equipment"] if x["tag"] == it), None)
        adv = [x["message"] for x in d["advisories"]
               if ("'column25/%s'" % it) in x["locus"] or (re.search(r"weep", x["message"]) and it == "reboiler")
               or (x["category"] == "design" and x["severity"] == "warning" and it == "condenser")
               or (it == "condenser" and re.search(r"Re_film|wavy|turbulent film", x["message"]))]
        if e is None:
            rec["items"][it] = {"sized": False, "notSized": refused.get(it)}
        else:
            rec["items"][it] = {"sized": True, "values": {k: v for k, v in e["values"].items() if isinstance(v, (int, float))},
                                "cost": {k: e["cost"][k] for k in ("purchased", "bareModule") if "cost" in e and k in e["cost"]},
                                "basisHead": e["basis"][:60], "basisKettle": (re.search(r"the kettle shell is SIZED[^;]*", e["basis"]) or [None])[0], "advisories": adv}
            if it in refused:
                raise SystemExit("%s: item %s is both sized and refused" % (case.name, it))
    rec["column"]["notes"] = [x["message"] for x in d["advisories"] if "remainder of its own energy balance" in x["message"]]
    rec["utilityAllocated"] = {u["port"]: u["utility"] for u in d["utilityAllocation"]}
    rec["bills"] = bills(d, "column25")
    return rec


def bills(d, unit):
    """EUR per hour of each row of the unit's utility bill, keyed port or port-zone."""
    return {u["port"] + ("-" + u["zone"] if u.get("zone") else ""): {"utility": u["utility"], "duty_kW": u["duty_kW"], "eurPerHour": u["eur_h"]}
            for u in d["utilityAllocation"] if u["unit"] == unit}


def solve(case, edits):
    """Copy the case, apply the edits, run; the parsed result and the log."""
    tmp = Path(tempfile.mkdtemp(prefix="c588_"))
    dst = tmp / case.name
    shutil.copytree(case, dst)
    for f, pat, rep, what in edits:
        p = dst / f
        p.write_text(sub(p.read_text(), pat, rep, what))
    p = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    shutil.rmtree(tmp, ignore_errors=True)
    if p.returncode != 0:
        raise SystemExit("%s exited %d: %s" % (case.name, p.returncode, p.stderr[-300:]))
    a = p.stdout.index("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
    return json.loads(p.stdout[a:p.stdout.index("<<<Choupo:result-end>>>")], strict=False), p.stdout


def subcooler():
    """The decanter column: two exchangers, one, and the sentence of the pair that cannot work."""
    keep = ("Q_kW", "A", "LMTD", "F", "U", "nTubes", "h_shell", "h_tube", "mdot_utility", "T_process_in", "T_process_out")
    one = [(POST, r"zones\s*\n\s*\(\s*\{\s*name\s+condense;\s*to\s+saturatedLiquid;\s*utility\s+coolingWater;", "utility chilledWater;", "one block"),
           (POST, r"\}\s*\{\s*name\s+subcool;.*?\n\s*\);\n", "", "no second zone")]
    cross = [(POST, r"utility\s+chilledWater;", "utility coolingWater;", "subcooler on cooling water")]
    out = {}
    for name, edits in (("Z0", []), ("Z1", one), ("Z2", cross)):
        d, log = solve(SUBCOOLER, edits)
        k = d["kpis"]["column47"]
        items = {e["tag"]: dict({x: e["values"][x] for x in keep if x in e["values"]}, bareModule=e["cost"]["bareModule"])
                 for e in d["equipment"] if e["tag"].startswith("condenser")}
        said = [m.group(1) for m in re.finditer(r"\[not sized\] (the condenser\S* of column .*)$", log, re.M)]
        out[name] = {"Q_condenser_kW": k["Q_condenser_kW"], "decanterT_K": k["decanterT_K"], "xEsterInWaterLayer": k["decanterXaq_ethylAcetate"],
                     "items": items, "bills": bills(d, "column47"), "notSized": said}
    if sorted(out["Z0"]["items"]) != ["condenser-condense", "condenser-subcool"] or list(out["Z1"]["items"]) != ["condenser"] or not out["Z2"]["notSized"]:
        raise SystemExit("the subcooler runs came back with other items: %s" % {k: (list(v["items"]), v["notSized"]) for k, v in out.items()})
    return out


def coolants():
    """The declared price and temperatures of the two coolants, read from their records."""
    out = {}
    for name in ("coolingWater", "chilledWater"):
        t = (ROOT / "data/standards/utilities" / (name + ".dat")).read_text()
        g = lambda k: float(re.search(r"^%s\s+([0-9.]+)" % k, t, re.M).group(1))
        out[name] = {"cost": g("cost"), "Tin": g("T_in"), "Tout": g("T_out")}
    return out


def expect(name, case, rec, **want):
    for it, ok in want.items():
        got = rec["items"][it]["sized"]
        if got != ok:
            raise SystemExit("run %s on %s: item %s %s, expected %s -- not writing" % (
                name, case, it, "sized" if got else "refused", "sized" if ok else "refused"))
        if not ok and not rec["items"][it].get("notSized"):
            raise SystemExit("run %s on %s: item %s refused with no sentence" % (name, case, it))


FLOW = "system/flowsheetDict"
POST = "system/postDict"


def utility_edit(word):
    return [(POST, r"(\n\s+utility\s+)steamLP;", r"\g<1>%s;" % word, "reboiler utility")]


def pressure_edit(bar):
    return [(FLOW, r"(\n\s+P\s+)1\.01325 bar;", r"\g<1>%s bar;" % bar, "column P")]


def build():
    runs = {}

    def both(name, edits_k, edits_t, ek, et, descr):
        runs[name] = {"edit": descr}
        if edits_k is not None:
            r = run(CASES["K"], edits_k); expect(name, "K", r, **ek); runs[name]["K"] = r
        if edits_t is not None:
            r = run(CASES["T"], edits_t); expect(name, "T", r, **et); runs[name]["T"] = r

    S = dict(reboiler=True, condenser=True)
    both("base", [], [], S, S, "none: the shipped cases")
    both("V1", utility_edit("steamMP"), utility_edit("steamMP"), S, dict(reboiler=False, condenser=True),
         "reboiler utility steamLP -> steamMP")
    both("V2", pressure_edit("1.3"), pressure_edit("1.3"), S, S, "column P 1.01325 -> 1.3 bar")
    both("V3", pressure_edit("1.6"), pressure_edit("1.6"), S, dict(reboiler=False, condenser=True), "column P -> 1.6 bar")
    both("V4", pressure_edit("0.3"), pressure_edit("0.3"), S, S, "column P -> 0.3 bar")
    ret = lambda d: [(POST, r"(returnLine\s+\{\s+diameter\s+)0\.2545 m;", r"\g<1>%s m;" % d, "return line")]
    both("V5", None, ret("0.2027"), None, S, "T: returnLine diameter 0.2545 -> 0.2027 m")
    both("V6", None, ret("0.1541"), None, dict(reboiler=False, condenser=True), "T: returnLine diameter -> 0.1541 m")
    both("V7",
         [(POST, r"(\n\s+)model\s+Mostinski;(\s+//)", r"\g<1>model             Chen;\g<2>", "K model")],
         [(POST, r"(\n\s+processSide\s+)tube;(\s+// a vertical thermosiphon)", r"\g<1>shell;\g<2>", "T processSide")],
         dict(reboiler=False, condenser=True), dict(reboiler=False, condenser=True),
         "K: boiling model Mostinski -> Chen (process on the shell); T: processSide tube -> shell")
    cooper = [(POST, r"(\n\s+)model\s+Mostinski;(\s+//)", r"\g<1>model             Cooper;\g<2>", "model")]
    nopf = (POST, r"\n\s+pressureFactor\s+Palen;[^\n]*", "", "pressureFactor")
    ts = (POST, r"(\n\s+)mixtureCorrection\s+Palen;", r"\g<1>mixtureCorrection ThomeShakir;", "mixtureCorrection")
    both("CO1", cooper, None, dict(reboiler=False, condenser=True), None, "K: model Mostinski -> Cooper, nothing else")
    both("CO2", cooper + [nopf], None, dict(reboiler=False, condenser=True), None, "K: Cooper, pressureFactor deleted")
    both("CO3", cooper + [nopf, ts], None, S, None, "K: Cooper, pressureFactor deleted, mixtureCorrection ThomeShakir")
    both("C1", [(FLOW, r"(\n\s+P\s+1\.01325 bar;)", r"\g<1>\n            condenser      { type partial; }", "partial")], None, S, None,
         "K: condenser { type partial; }")
    both("C2", [(POST, r"orientation\s+horizontalTube;(\s*\})", r"orientation verticalTube;\g<1>", "orientation")], None, S, None,
         "K: condenser orientation verticalTube (vapour still on the shell)")
    c3 = [(POST, r"processSide\s+shell;(\s+// the vapour condenses outside the tubes)", r"processSide     tube;\g<1>", "processSide"),
          (POST, r"tubeSide\s+\{ model Gnielinski; \}", "shellSide       { model Kern; }", "film model"),
          (POST, r"orientation\s+horizontalTube;(\s*\})", r"orientation verticalTube;\g<1>", "orientation")]
    both("C3", c3, None, S, None, "K: condenser process in vertical tubes, coolant on the shell (Kern)")
    both("C4", c3[:2], None, dict(reboiler=True, condenser=False), None,
         "K: condenser process in the tubes with the orientation left horizontal")
    both("C5", [(POST, r"coolingWater;", "chilledWater;", "condenser utility")], None, S, None, "K: condenser utility chilledWater")

    scan = []
    for P in ("0.3", "0.4", "0.5", "0.6", "0.7", "0.8", "0.9", "1.01325", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6"):
        row = {"P_bar": float(P)}
        for c in ("K", "T"):
            r = run(CASES[c], pressure_edit(P))
            row[c] = {"weepingStages": r["column"]["weepingStages"], "reboilerSized": r["items"]["reboiler"]["sized"],
                      "condenserSized": r["items"]["condenser"]["sized"], "Q_reboiler_kW": r["column"]["Q_reboiler_kW"]}
        scan.append(row)
    corners = []
    for word in ("steamLP", "steamMP", "steamHP"):
        for P in ("0.3", "1.01325", "1.2"):
            row = {"utility": word, "P_bar": float(P)}
            for c in ("K", "T"):
                r = run(CASES[c], utility_edit(word) + pressure_edit(P))
                it = r["items"]["reboiler"]
                row[c] = {"sized": it["sized"], "A": it["values"]["A"] if it["sized"] else None, "notSized": it.get("notSized"),
                          "weepingStages": r["column"]["weepingStages"], "condenserSized": r["items"]["condenser"]["sized"]}
            corners.append(row)
    bad = [r for r in scan if not r["K"]["reboilerSized"] or not r["K"]["condenserSized"]]
    if bad:
        raise SystemExit("the kettle was refused at P = %s bar -- not writing" % bad[0]["P_bar"])
    data = {"_comment": "GENERATED by bin/curate/c588_reboiler_runs.py from native runs of column32 and column32b with one key changed; do not edit by hand; --check fails when this file differs from a fresh run.",
            "runs": runs, "subcooler": subcooler(), "coolants": coolants(), "pressureScan": scan, "knobCorners": corners}
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        sys.exit(0 if OUT.exists() and OUT.read_text() == new else 1)
    OUT.write_text(new)
