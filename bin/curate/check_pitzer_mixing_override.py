#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (C) 2026 Vítor Geraldes
"""check_pitzer_mixing_override -- the trial values of the HMW mixing terms act,
leave nothing behind, and the optional blocks of a mixing record move no number.

THE DEFECT THIS GATE CATCHES (C570 S1).  A regression of theta and psi prices
its residual with the engine through `PitzerHMW::ScopedMixingOverride`.  The
readers of those terms (readTheta / readPsi, src/thermo/electrolyte/PitzerHMW.cpp)
keep process-wide memos.  A trial value that entered a memo would be served to
every later evaluation of the run -- the fit's next iterate, the re-solve that
grades it, the case that follows -- at exit 0; a trial that the memo shadowed
would make the fit a constant.  Neither shows in any golden, because no shipped
case opens a scope.

WHAT IS CHECKED

  (1) THE SEAM (bin/curate/_mixingOverrideProbe.cpp, built here against
      libchoupo.so; Na 2, K 1, Cl 3 mol/kg, 298.15 K):
      (a) inside a scope the ion ln gammas move by the closed form
          d ln gamma_K = 2 m_Na dTheta + m_Na m_Cl dPsi (and its two siblings)
          to 1e-12, and every one of them moves by more than 1e-3;
      (b) after the scope the gammas equal the gammas before it, bit for bit;
      (c) a second scope on the thread throws, and none is alive afterwards;
      (d) the record values recovered through the seam are the catalogue's
          theta(K,Na) and psi(K,Na,Cl), read here from the record files.

  (2) THE OPTIONAL BLOCKS (a private copy of
      tutorials/props/electrolyte/pitzer_seawater_verify): the case's own
      theta/K-Na.dat is given `validity { Tmin 300; Tmax 310;
      ionicStrengthMax 0.1; }` and `provenance { origin regressed; reviewStatus
      autoPromoted; }`.  The run must print `[mixing-span]` and `[unreviewed]
      mixing` naming theta(K,Na), and every line of its output that is not one
      of the announcements must equal the unedited run's.

NOT CHECKED: a scope opened on one thread and evaluated on another (the scope
is thread-local by declaration); the legacy case-local `mixing.dat` list, which
carries neither block.
"""

import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit  # noqa: E402

ROOT = gatekit.repo
SRC = ROOT / "bin" / "curate" / "_mixingOverrideProbe.cpp"
LIB = ROOT / "build" / "linux64Gcc" / "libchoupo.so"
CASE = "tutorials/props/electrolyte/pitzer_seawater_verify"
RECORD = "constant/parameters/Pitzer/theta/K-Na.dat"

CLOSED_TOL = 1e-12
MOVE_MIN = 1e-3

BLOCKS = """
validity { Tmin 300; Tmax 310; ionicStrengthMax 0.1; }
provenance { origin regressed; reviewStatus autoPromoted; }
"""


def record_value(rel):
    text = (ROOT / rel).read_text(encoding="utf-8")
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"//[^\n]*", "", text)
    m = re.search(r"^\s*value\s+(\S+?)\s*;", text, re.M)
    return float(m.group(1)) if m else None


def seam(failures):
    if not SRC.exists():
        failures.append("(1) the probe source is missing")
        return ""
    if not LIB.exists():
        failures.append("(1) libchoupo.so not built -- a check that cannot run must not pass")
        return ""
    with tempfile.TemporaryDirectory(prefix="mixing_override_") as td:
        exe = Path(td) / "mixingOverrideProbe"
        r = subprocess.run(
            ["g++", "-std=c++17", "-O2", f"-I{ROOT / 'src'}", f"-I{ROOT}", str(SRC), str(LIB),
             "-Wl,-rpath," + str(LIB.parent), "-o", str(exe)],
            capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            failures.append("(1) the probe did not compile -- the ScopedMixingOverride surface "
                            "moved: " + r.stderr[-1200:])
            return ""
        p = subprocess.run([str(exe)], capture_output=True, text=True, timeout=600,
                           env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
    m = re.search(r"<<<JSON\n(.*?)JSON>>>", p.stdout, re.S)
    if p.returncode != 0 or not m:
        failures.append(f"(1) the probe produced no JSON (exit {p.returncode}): "
                        + (p.stdout + p.stderr)[-800:])
        return ""
    j = json.loads(m.group(1))
    if not j["closedFormError"] <= CLOSED_TOL:
        failures.append(f"(1a) inside the scope the gammas depart from the closed form by "
                        f"{j['closedFormError']:.3e} (limit {CLOSED_TOL:g}): the trial values are "
                        "not what the engine evaluated")
    if not j["smallestMove"] >= MOVE_MIN:
        failures.append(f"(1a) a gamma moved by only {j['smallestMove']:.3e} inside the scope "
                        f"(at least {MOVE_MIN:g} expected): the trial is not read")
    if not j["restored"]:
        failures.append("(1b) the gammas after the scope are NOT the gammas before it: a trial "
                        "value survived its scope")
    if not (j["activeInside"] and not j["activeAfter"] and j["nestedThrew"]):
        failures.append(f"(1c) scope bookkeeping: activeInside {j['activeInside']}, activeAfter "
                        f"{j['activeAfter']}, nestedThrew {j['nestedThrew']}")
    th = record_value("data/standards/parameters/Pitzer/theta/K-Na.dat")
    ps = record_value("data/standards/parameters/Pitzer/psi/K-Na-Cl.dat")
    if th is None or ps is None:
        failures.append("(1d) the catalogue's theta(K,Na) / psi(K,Na,Cl) records are not readable")
    elif abs(j["thetaRecord"] - th) > 1e-12 or abs(j["psiRecord"] - ps) > 1e-12:
        failures.append(f"(1d) the seam recovers theta {j['thetaRecord']:.6g}, psi "
                        f"{j['psiRecord']:.6g}; the records say {th:g}, {ps:g}")
    return (f"trial theta/psi act by the closed form to {j['closedFormError']:.1e} "
            f"(smallest ln gamma move {j['smallestMove']:.3f}), the gammas after the scope equal "
            f"those before it bit for bit, a nested scope throws, and the seam recovers the "
            f"records' theta(K,Na) = {th:g}, psi(K,Na,Cl) = {ps:g}")


HEADS = re.compile(r"^\s*(UNVERIFIED DATA|EXTRAPOLATIONS AND VALIDITY)\s+\(\d+\)\s*$")


#  C736 S2a: the summary block echoes the added record's provenance and validity
#  warnings as counted advisories (screen line and JSON entry); they ARE the
#  announcements, seen once more, and nothing else carries this phrase.
ADVISORY = re.compile(r"\d+ (?:provenance|validity)/warning advisory; first:")


def is_announcement(line):
    """A line the two blocks are EXPECTED to add or renumber: the two announcements and
    their entries in the caveat block (all name theta(K,Na)), the caveat block's counted
    headings, and the seal's own notice that the record file was edited."""
    return ("theta(K,Na)" in line or line.startswith("[seal]") or HEADS.match(line) is not None
            or gatekit._RUN_ID.search(line) is not None
            or ADVISORY.search(line) is not None)  # C736 S2a: the per-run id


def kept(out):
    """Every other line, a JSON list's trailing comma aside (an entry added after the
    last one gives its predecessor a comma)."""
    return [ln.rstrip().rstrip(",") for ln in out.splitlines()
            if ln.strip() and not is_announcement(ln)]


def blocks(failures):
    try:
        props = gatekit.binary("choupoProps")
    except gatekit.GateRefusal as e:
        failures.append("(2) " + str(e))
        return ""
    with gatekit.probe_copy(CASE, strip=("expected", "reports")) as case:
        rc0, out0 = gatekit.run(props, case)
        rec = case / RECORD
        if not rec.exists():
            failures.append(f"(2) the case no longer carries {RECORD} -- re-point the gate")
            return ""
        rec.write_text(rec.read_text(encoding="utf-8") + BLOCKS, encoding="utf-8")
        rc1, out1 = gatekit.run(props, case)
    if rc0 != 0 or rc1 != 0:
        failures.append(f"(2) the case did not run (exit {rc0} unedited, {rc1} with the blocks): "
                        + (out1 if rc1 else out0)[-600:])
        return ""
    span = [ln for ln in out1.splitlines() if "[mixing-span]" in ln and "theta(K,Na)" in ln]
    unrev = [ln for ln in out1.splitlines() if "[unreviewed] mixing theta(K,Na)" in ln]
    if len(span) != 1:
        failures.append(f"(2) {len(span)} `[mixing-span]` lines naming theta(K,Na), 1 expected: "
                        "a record used outside its declared validity is not announced once")
    if len(unrev) != 1:
        failures.append(f"(2) {len(unrev)} `[unreviewed] mixing theta(K,Na)` lines, 1 expected")
    if any("theta(K,Na)" in ln and ("[mixing-span]" in ln or "[unreviewed]" in ln)
           for ln in out0.splitlines()):
        failures.append("(2) the UNEDITED case already prints a mixing announcement: the control "
                        "is not a control")
    keep0, keep1 = kept(out0), kept(out1)
    if keep0 != keep1:
        first = next(((a, b) for a, b in zip(keep0, keep1) if a != b),
                     (f"{len(keep0)} lines", f"{len(keep1)} lines"))
        failures.append("(2) the run with the blocks differs from the unedited run beyond the "
                        f"announcements, first: {first[0]!r} -> {first[1]!r}")
    return (f"a record given `validity` and `provenance` prints one [mixing-span] and one "
            f"[unreviewed] mixing line for theta(K,Na) and moves no other line of the run "
            f"({len(keep0)} lines compared)")


def main():
    failures = []
    a = seam(failures)
    b = blocks(failures)
    return gatekit.verdict("check_pitzer_mixing_override", failures, a + "; " + b + ".")


if __name__ == "__main__":
    sys.exit(main())
