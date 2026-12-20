#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c656_logic_measurement -- writes gui/src/ui/methods/logicAndMeasurementTable.json.

    bin/curate/c656_logic_measurement.py          write the module (needs ./choupoSolve; CHOUPO_SOLVE in a worktree)
    bin/curate/c656_logic_measurement.py --check  fail when the module on disk differs from a fresh run

WHY.  The chapter `logic-and-measurement` ("What a run proves and what it assumes",
design docs/design/c656-logic-before-the-hammer.md) reads two kinds of number that a page
cannot wait for or a golden does not carry:

  golden   the `expected` rows of the cases the chapter quotes (the steam cycle, the two
           exchangers, the decanter and its four damaged-pair siblings, the butane splitter);
  runs     NATIVE runs of copies, one key changed: the turbine's efficiency at 0.60, 0.70,
           0.85, 1.00 and the refused 1.10 (the engine's own sentence and the five laws it then
           marks NOT_JUDGED), the decanter on four other liquid models, and for every run the
           laws summary (reports/laws/summary.csv) as the engine wrote it, the certificate's
           own line and the tangent-plane minimum with the tolerance the run printed.

Nothing is computed here but the reading of files.  A run that does not end as the design says
(exit 0 except the refusals) stops the writer: the file is never written from a surprise.
"""
import csv, io, json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "gui/src/ui/methods/logicAndMeasurementTable.json"
T = ROOT / "tutorials/steady"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
BIN = Path(os.environ.get("CHOUPO_SOLVE") or (ROOT / "choupoSolve"))
GOLDEN_CASES = {
    "rankine": T / "power/rankine05_condensing_cycle",
    "hxGnielinski": T / "heat/hxWorkflow2_rate_designed",
    "hxDittusBoelter": T / "heat/hxWorkflow2b_rate_designed_dittus_boelter",
    "decanter": T / "flash/vlle01_waterButanol",
    "scale090": T / "flash/vlle13_damagedPair_scale090_waterButanol",
    "scale080": T / "flash/vlle14_damagedPair_scale080_waterButanol",
    "scale070": T / "flash/vlle15_damagedPair_scale070_waterButanol",
    "scale050": T / "flash/vlle16_damagedPair_scale050_waterButanol",
}
SPLITTER = T / "distillation/column14_klemola_c4_splitter"
P = ROOT / "tutorials/props"
GOLDEN_CASES.update({
    "eosLadder": P / "compare/eosLadder01_water_methane_against_reference",
    "davies": P / "electrolyte/davies01_band_edge",
    "hamerWu": P / "electrolyte/pitzer_gamma_hamer_wu",
})
PROPS = Path(os.environ.get("CHOUPO_PROPS") or (ROOT / "choupoProps"))


def golden(case):
    rows = []
    for ln in (case / "expected").read_text().splitlines():
        if not ln.strip() or ln.startswith("#"):
            continue
        p = ln.split()
        if len(p) < 4 or p[0] not in ("stream", "kpi", "utility", "equipment", "boundary", "diag"):
            continue
        try:
            v = float(p[3])
        except ValueError:
            continue
        rows.append([p[0], p[1], p[2], v, "anchor" if p[-1] == "anchor" else ""])
    return rows


def anchor_cases():
    """The cases whose `expected` carries at least one `anchor` row (counted from the tracked tree)."""
    n = 0
    for e in sorted((ROOT / "tutorials").rglob("expected")):
        if any(ln.split()[-1] == "anchor" for ln in e.read_text().splitlines() if ln.strip() and not ln.startswith("#") and ln.split()):
            n += 1
    return n


def sub(text, pattern, repl, what):
    new, n = re.subn(pattern, repl, text, flags=re.S)
    if n != 1:
        raise SystemExit("edit '%s' matched %d times (expected 1)" % (what, n))
    return new


def rows_of(text):
    return [{k: (v or "") for k, v in r.items()} for r in csv.DictReader(io.StringIO(text))]


def run(case, edits=(), drop=(), expect_exit=0):
    tmp = Path(tempfile.mkdtemp(prefix="c656_"))
    dst = tmp / case.name
    shutil.copytree(case, dst)
    for f, pat, rep, what in edits:
        p = dst / f
        p.write_text(sub(p.read_text(), pat, rep, what))
    for d in drop:
        q = dst / d
        shutil.rmtree(q) if q.is_dir() else q.unlink()
    p = subprocess.run([str(BIN)], cwd=dst, env=ENV, capture_output=True, text=True)
    out = p.stdout + p.stderr
    if p.returncode != expect_exit:
        raise SystemExit("%s exited %d (expected %d): %s" % (case.name, p.returncode, expect_exit, out[-300:]))
    rec = {"exit": p.returncode}
    summ = dst / "reports/laws/summary.csv"
    rec["laws"] = [{k: r[k] for k in ("law", "severity", "verdict", "value", "band", "reason", "detail", "scope")}
                   for r in rows_of(summ.read_text())] if summ.exists() else []
    units = dst / "reports/laws/units.csv"
    rec["lawUnits"] = rows_of(units.read_text()) if units.exists() else []
    err = [ln.strip() for ln in out.splitlines() if ln.strip().startswith("ERROR:")]
    rec["error"] = err[0] if err else None
    m = re.search(r"global closure ([0-9.]+) %", out)
    rec["massClosurePercent"] = float(m.group(1)) if m else None
    cert = [ln.strip() for ln in out.splitlines() if "[flash] liquids" in ln]
    rec["certificate"] = cert[-1] if cert else None
    tm = re.findall(r"tm_min\s+=\s+(\S+)", out)
    rec["tmMin"] = float(tm[-1]) if tm else None
    eps = re.search(r"tm >= (-?[0-9.e+-]+)", cert[-1]) if cert else None
    rec["certificateEpsilon"] = float(eps.group(1)) if eps else None
    fin = [ln for ln in out.splitlines() if re.match(r"\s+butanolRich\s+F = ", ln)]
    rec["butanolRichKmolPerH"] = float(re.search(r"F = ([0-9.]+)", fin[-1]).group(1)) if fin else None
    res = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>", out, re.S)
    if res:
        d = json.loads(res.group(1), strict=False)
        rec["W_gen_kW"] = (d.get("kpis", {}).get("steamTurbine") or {}).get("W_gen_kW")
        m = re.search(r"W_isen would be ([0-9.]+) kW", out)
        rec["W_isen_kW"] = float(m.group(1)) if m else None
    shutil.rmtree(tmp, ignore_errors=True)
    return rec


def davies_advisory():
    """The engine's own sentence about the Davies model's trust range, from a native run of davies01_band_edge."""
    tmp = Path(tempfile.mkdtemp(prefix="c656d_"))
    dst = tmp / "davies"
    shutil.copytree(GOLDEN_CASES["davies"], dst)
    p = subprocess.run([str(PROPS)], cwd=dst, env=ENV, capture_output=True, text=True)
    shutil.rmtree(tmp, ignore_errors=True)
    if p.returncode != 0:
        raise SystemExit("davies01 exited %d" % p.returncode)
    lines = [ln.strip() for ln in (p.stdout + p.stderr).splitlines() if ln.strip().startswith("aqueous activity: Davies")]
    if not lines:
        raise SystemExit("davies01 printed no Davies advisory line -- not writing")
    return lines[0]


def build():
    gold = {k: golden(c) for k, c in GOLDEN_CASES.items()}
    gold["splitter"] = golden(SPLITTER)
    runs = {}
    flow = "system/flowsheetDict"
    ladder = {}
    for eta in ("0.60", "0.70", "0.85", "1.00"):
        ladder[eta] = run(GOLDEN_CASES["rankine"], [(flow, r"(steamTurbine;.*?eta\s+)0\.85;", r"\g<1>%s;" % eta, "turbine eta")])
    runs["turbineEta"] = ladder
    runs["turbineEtaRefused"] = run(GOLDEN_CASES["rankine"], [(flow, r"(steamTurbine;.*?eta\s+)0\.85;", r"\g<1>1.10;", "turbine eta")], expect_exit=2)
    runs["rankine"] = ladder["0.85"]
    runs["hxGnielinski"] = run(GOLDEN_CASES["hxGnielinski"])
    runs["hxDittusBoelter"] = run(GOLDEN_CASES["hxDittusBoelter"])
    dec = GOLDEN_CASES["decanter"]
    scales = {"1.0": run(dec)}
    for s, k in (("0.9", "scale090"), ("0.8", "scale080"), ("0.7", "scale070"), ("0.5", "scale050")):
        scales[s] = run(GOLDEN_CASES[k])
    runs["pairScale"] = scales
    td = "constant/thermoPhysPropDict"
    models = {}
    models["NRTL"] = run(dec, [(td, r"model UNIQUAC;\s*binaryParameters \{\s*nButanol-water \{ \}\s*\}", "model NRTL;", "NRTL")], drop=["constant/parameters", "constant/propertyManifest"])
    models["UNIFAC"] = run(dec, [(td, r"model UNIQUAC;\s*binaryParameters \{\s*nButanol-water \{ \}\s*\}", "model UNIFAC;", "UNIFAC")], drop=["constant/parameters", "constant/propertyManifest"])
    models["ideal"] = run(dec, [(td, r"model UNIQUAC;\s*binaryParameters \{\s*nButanol-water \{ \}\s*\}", "model ideal;", "ideal")], drop=["constant/parameters", "constant/propertyManifest"])
    models["Wilson"] = run(dec, [(td, r"model UNIQUAC;\s*binaryParameters \{\s*nButanol-water \{ \}\s*\}", "model Wilson;", "Wilson")], drop=["constant/parameters", "constant/propertyManifest"], expect_exit=2)
    runs["liquidModel"] = models
    runs["daviesAdvisory"] = davies_advisory()
    data = {"_comment": "GENERATED by bin/curate/c656_logic_measurement.py from the tracked cases' goldens and native runs of copies with one key changed; do not edit by hand; --check fails when this file differs from a fresh run.",
            "golden": gold,
            "anchorCases": anchor_cases(), "runs": runs}
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    new = build()
    if "--check" in sys.argv:
        sys.exit(0 if OUT.exists() and OUT.read_text() == new else 1)
    OUT.write_text(new)
