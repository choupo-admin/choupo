#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1033_crystallization_rows -- writes gui/src/ui/methods/crystallizationTable.json from native runs.

    bin/curate/c1033_crystallization_rows.py           run (needs the built engine) and write the table
    bin/curate/c1033_crystallization_rows.py --check   re-run and fail when the table on disk differs

WHAT IS RECORDED (BACKLOG C1033, the chapter `crystallization`).  Every number is what the engine
published; nothing is computed here.

  * `sucrose`      crystalliser01_sugar with only operatingTemperature edited: the saturation c_sat(T);
  * `nacl`         crystalliser05_nacl_pitzer the same way: the saturation of NaCl from its ion activity;
  * `antisolvent`  crystalliser06_nacl_antisolvent with only the ethanol flow edited: the saturation at
                   298.15 K against the ethanol mole fraction of the salt-free solvent;
  * `golden`       the kpi rows of the `expected` files of the eight steady cases the chapter quotes (read, not run);
  * `volumes`      crystalliser02_msmpr with only the vessel volume edited: the design lever;
  * `classes`      the published size distribution of crystalliser02, 03 and 04 as shipped (`sizeDistribution`);
  * `batch`        the moments of batch05_crystalliser against time, as its trajectory publishes them.

Scratch COPIES of the cases; the tracked tree is not touched.
The binaries: those of this tree when built, else $CHOUPO_BIN.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STEADY = "steady/crystallisation/"
OUT = ROOT / "gui/src/ui/methods/crystallizationTable.json"
ENV = dict(os.environ, CHOUPO_HOME=str(ROOT))
FLOW = "system/flowsheetDict"
TEMPERATURES = [283.15, 293.15, 303.15, 313.15, 323.15, 333.15, 343.15, 353.15]   # K
ETHANOL = [0, 5, 10, 20, 30, 45, 60, 75, 90]     # kmol/h
VOLUMES = [1, 2, 3, 5, 7, 10, 15, 20]            # m3
GOLDEN = {"sugar": STEADY + "crystalliser01_sugar", "msmpr": STEADY + "crystalliser02_msmpr",
          "fvm": STEADY + "crystalliser03_pbe_size_independent", "sizeDependent": STEADY + "crystalliser04_size_dependent_growth",
          "nacl": STEADY + "crystalliser05_nacl_pitzer", "antisolvent": STEADY + "crystalliser06_nacl_antisolvent",
          "antisolventCooled": STEADY + "crystalliser07_nacl_antisolvent_cooled",
          "antisolventMsmpr": STEADY + "crystalliser08_nacl_antisolvent_msmpr"}
BATCH = "batch/reactor/batch05_crystalliser"
BATCH_KEYS = ("t", "cryst.S", "cryst.mu0", "cryst.mu3", "cryst.L_meanNumber_um", "cryst.L_Sauter_um")
MSMPR_KEYS = ("V_magma", "residenceTime", "supersaturation", "growthRate", "nucleationRate", "n0", "mu0", "mu3", "L_meanNumber",
              "L_meanMass", "L_dominant", "CV", "magmaDensity", "yield")


def binary(name):
    for c in (ROOT / name, Path(os.environ.get("CHOUPO_BIN", "/home/user/choupo")) / name):
        if c.exists():
            return c
    sys.exit("no %s: build this tree or set CHOUPO_BIN" % name)


def run(case, edits=(), exe="choupoSolve"):
    """The result block of a run of a scratch copy; each edit is (file, declared line, new line), found exactly once."""
    src = ROOT / "tutorials" / case
    tmp = Path(tempfile.mkdtemp(prefix="c1033_"))
    dst = tmp / src.name
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("converged", "reports", "postProcessing", "expected", "README.md"))
    for rel, pattern, new in edits:
        f = dst / rel
        t, n = re.subn(pattern, new, f.read_text(), flags=re.M)
        if n != 1:
            sys.exit("%s of %s: %r found %d times: update this recorder" % (rel, case, pattern, n))
        f.write_text(t)
    p = subprocess.run([str(binary(exe))], cwd=dst, env=ENV, capture_output=True, text=True)
    out = p.stdout
    if p.returncode != 0:
        sys.exit("run of a copy of %s %s failed (rc %d): %s" % (case, edits, p.returncode, (out + p.stderr)[-400:]))
    if exe == "choupoBatch":
        lines = [l.split(",") for l in (dst / "trajectory.csv").read_text().split()]
        shutil.rmtree(tmp, ignore_errors=True)
        return [dict(zip(lines[0], map(float, l))) for l in lines[1:]]
    a = out.index("<<<Choupo:result-begin>>>") + len("<<<Choupo:result-begin>>>")
    d = json.loads(out[a:out.index("<<<Choupo:result-end>>>")], strict=False)
    shutil.rmtree(tmp, ignore_errors=True)
    return d


def pick(d, keys):
    k = d["kpis"]["cryst"]
    return {key: k[key] for key in keys}


def antisolvent(flow):
    """One ethanol flow.  With none fed the engine publishes no antisolvent fraction: the row says 0."""
    k = run(GOLDEN["antisolvent"], [("0/ethanol", r"(ethanol\s+)[0-9.]+( kmol/h;)", r"\g<1>%s\g<2>" % flow)])["kpis"]["cryst"]
    row = {"ethanol_kmolh": flow, "antisolvent_xfrac": k["antisolvent_xfrac"] if flow else 0}
    return dict(row, **{key: k[key] for key in ("c_sat", "solute_in", "solute_dissolved", "yield")})


def golden(case):
    out = {}
    for line in (ROOT / "tutorials" / case / "expected").read_text().splitlines():
        f = line.split()
        if len(f) >= 4 and f[0] == "kpi" and f[1] == "cryst":
            out[f[2]] = float(f[3])
    return out


def temperature(t):
    return (FLOW, r"(operatingTemperature\s+)[0-9.]+( K;)", r"\g<1>%s\g<2>" % t)


def profile(case):
    c = run(case)["profiles"]["cryst"]["columns"]
    return {"L_micron": c["L_micron"], "number_density": c["number_density"]}


def build():
    data = {"_comment": "RECORDED native runs by bin/curate/c1033_crystallization_rows.py; --check re-runs. Do not edit.",
            "cases": GOLDEN,
            "golden": {k: golden(c) for k, c in GOLDEN.items()},
            "sucrose": [pick(run(GOLDEN["sugar"], [temperature(t)]), ("T_op", "c_sat")) for t in TEMPERATURES],
            "nacl": [pick(run(GOLDEN["nacl"], [temperature(t)]), ("T_op", "c_sat")) for t in TEMPERATURES],
            "antisolvent": [antisolvent(e) for e in ETHANOL],
            "volumes": [pick(run(GOLDEN["msmpr"], [(FLOW, r"(volume\s+)[0-9.]+( m3;)", r"\g<1>%s\g<2>" % v)]), MSMPR_KEYS) for v in VOLUMES],
            "classes": {k: profile(GOLDEN[k]) for k in ("msmpr", "fvm", "sizeDependent")},
            "batchCase": BATCH,
            "batch": [{k.replace("cryst.", ""): r[k] for k in BATCH_KEYS} for r in run(BATCH, exe="choupoBatch")]}
    return data


def main(argv):
    text = json.dumps(build(), indent=1) + "\n"
    if "--check" in argv:
        have = OUT.read_text() if OUT.exists() else ""
        if have != text:
            print("c1033_crystallization_rows: %s is stale; run bin/curate/c1033_crystallization_rows.py" % OUT.relative_to(ROOT))
            return 1
        return 0
    OUT.write_text(text)
    print("wrote", OUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
