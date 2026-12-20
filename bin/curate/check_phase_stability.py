#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""check_phase_stability -- a phase a run PUBLISHES must be a stable phase.

    bin/curate/check_phase_stability.py               run the gate (selftest included)
    bin/curate/check_phase_stability.py --selftest    only the sabotage and its twin
    bin/curate/check_phase_stability.py <case> ...    only the named cases
    bin/curate/check_phase_stability.py --list        the cases in scope

THE DEFECT IT NAMES (BACKLOG C1002, found 2026-12-20).  Water + benzene on
the catalogue NRTL pair, ideal-gas vapour, `phaseSplitScan` with `phaseSet
VLLE`, an equimolar charge at 101 325 Pa: between about 342.82 and 343.98 K
the three-phase search published ONE vapour of the feed composition (V = 1).
The water in that vapour has a partial pressure of 50.7 kPa where the vapour
pressure of water is about 31 kPa: a water-rich liquid lies far under the
vapour's tangent plane, and the true dew point of the charge is 11 K higher.
Every gate of the suite passed it, because none asked whether the phases a
run publishes are stable.  This gate asks.

WHAT IT READS.  The result block a run already printed (`<<<Choupo:result`
in the run's stdout; the suite's cached stdout when the sweep hands it over,
a run in a private temporary copy of the case otherwise):
  * every SOLVED point of every `phaseSplitScan` (`phaseSplitScans[].points`:
    T, P and each phase's composition);
  * every outlet stream of every flash unit (a unit whose `type` contains
    `flash`, outlets read from the case's own flowsheetDict; a sector's is not): a stream with
    vf = 1 is a published vapour, vf = 0 a published liquid.
Column stages, decanters and every other unit are NOT read (a later slice).

WHAT IT ASKS.  For each published vapour and liquid, the ENGINE'S OWN
tangent-plane test (solver::michelsenTPD, src/solver/StabilityTest.H) at the
phase's T, P and composition, on the case's own thermo records, against a
LIQUID trial and a VAPOUR trial, through the probe
bin/curate/_phaseStabilityProbe.cpp (its header says how the trial phases
are priced: the equation of state on a phi-phi package, the K door on a
gamma-phi one; a unit that selects `thermo <variant>;` is priced on that
variant, merged by the engine's own code).  A phase fails when the engine's test says `unstable`: a
trial phase with tm below the engine's own threshold
(solver::tmRefusalThreshold, printed by the probe; no tolerance is written
here).  No model is evaluated in this file: it gathers points and reads the
verdicts.

WHY A PROBE AND NOT THE PROPS OPERATION `stabilityCertificate`.  That
operation (src/propertyOps/StabilityCertificateOp.H) proves a LIQUID stable
against LIQUID trial phases on the activity model alone: it cannot be asked
about a vapour, nor about a liquid against a vapour, and the defect above is
a vapour unstable against a liquid.  The probe calls the same engine test
the flash calls, for any pair of phases.  A props operation that exposes it
would retire the probe (a request to the engine session).

WHAT A PASS SAYS.  "No trial phase with a tangent-plane distance below the
threshold was found from the test's starts": a search, not a proof (the
header of StabilityTest.H says the same).  NOT asked, each counted in the
claim: a solid phase or a solid trial; a reactive or electrolyte package
(the K door is the molecular one); a vapour against a second vapour on a
gamma-phi package; an outlet that carries two phases, solids or no flow; a
point the scan itself refused.

KNOWN_OPEN names every shipped case the gate reproves today, with the
measured tm and the reason.  A pinned case that stops failing, fails at more
points or fails deeper is a FAILURE (the pin is re-measured, never widened
silently).  No case, golden or source file is changed by this gate.

SELFTEST (run with the gate, and alone by --selftest), two arms on
`steamDistillation01_benzene_water`.  SYNTHETIC, the proof: in the result
text of the shipped witness one correct vapour-over-liquid point is replaced
by a single vapour of the feed composition at the same T and P; the gate
must reprove exactly that phase, by a liquid trial with a negative tm, and
nothing else.  It depends on no engine defect.  ENGINE, informative: a
private copy has its fine scan extended from 342.8 K to 343.6 K (40 added
points); every single vapour the engine publishes there must be reproved and
no vapour-over-liquid point may be.  How many there are is printed, not
asserted (12 on 2026-12-20; none once C1002 is fixed).  The shipped case
must pass as it is.
"""

import concurrent.futures
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gatekit                                                    # noqa: E402
from suite_cache import SCOPED, scope_sentence, stdout_of, no_subject   # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
LABEL = "check_phase_stability"
PROBE_SRC = ROOT / "bin" / "curate" / "_phaseStabilityProbe.cpp"
WITNESS = "tutorials/props/thermo/steamDistillation01_benzene_water"

APP = re.compile(r"^\s*application\s+(\w+)\s*;", re.M)
RESULT = re.compile(r"<<<Choupo:result-begin>>>\n(.*?)<<<Choupo:result-end>>>", re.S)
FLASH_TYPE = re.compile(r"\btype\s+(\w*[Ff]lash\w*)\s*;")
OUTPUTS = re.compile(r"\boutputs\s*\(([^)]*)\)")
VARIANT = re.compile(r"\bthermo\s+(\w+)\s*;")
PROBE_BLOCK = re.compile(r"<<<PROBE\n(.*?)PROBE>>>", re.S)

#  case (relative path) -> (unstable tests, deepest tm, reason).  MEASURED by
#  this gate's own run of 2026-12-20; the fix of each is the engine's.
KNOWN_OPEN = {
    "tutorials/plant/aniline01_gas_phase":
        (4, -0.193379,
         "a three-phase state priced as two declared two-phase units: `separator` (phaseSet VL, 313.15 K,"
         " 2.9 bar) publishes ONE condensate that splits into an aniline and a water liquid (liquid trial"
         " tm -0.193, on the condensate and on the gas in equilibrium with it); `settler` (phaseSet LL)"
         " then splits it and its two liquids release a hydrogen-rich vapour (vapour trial tm -0.097)"),
}


def strip_comments(txt):
    txt = re.sub(r"/\*.*?\*/", "", txt, flags=re.S)
    return re.sub(r"//[^\n]*", "", txt)


def flash_outlets(case):
    """{stream: (unit type, the unit's `thermo <variant>;` or "-")} for the outlets of every
    flash unit of the case's own flowsheetDict (a sector's flowsheet is not read)."""
    fd = case / "system" / "flowsheetDict"
    if not fd.exists():
        return {}
    txt = strip_comments(fd.read_text(errors="ignore"))
    out = {}
    for m in FLASH_TYPE.finditer(txt):
        #  the innermost block that holds this `type` line
        depth, a = 0, m.start()
        while a > 0:
            a -= 1
            if txt[a] == "}":
                depth += 1
            elif txt[a] == "{":
                if depth == 0:
                    break
                depth -= 1
        depth, b = 0, m.end()
        while b < len(txt):
            if txt[b] == "{":
                depth += 1
            elif txt[b] == "}":
                if depth == 0:
                    break
                depth -= 1
            b += 1
        o = OUTPUTS.search(txt[a:b])
        v = VARIANT.search(txt[a:b])
        if o:
            for s in o.group(1).split():
                out[s] = (m.group(1), v.group(1) if v else "-")
    return out


def discover():
    """(case, application) for every shipped case in scope, in path order."""
    found = []
    for cd in sorted(ROOT.glob("tutorials/**/system/controlDict")):
        case = cd.parent.parent
        m = APP.search(cd.read_text(errors="ignore"))
        if not m or gatekit.is_refusal_witness(case) or (case / ".expect-refusal").exists():
            continue
        if m.group(1) == "choupoProps":
            pd = case / "system" / "propsDict"
            if pd.exists() and re.search(r"\btype\s+phaseSplitScan\s*;",
                                         strip_comments(pd.read_text(errors="ignore"))):
                found.append((case, "choupoProps"))
        elif m.group(1) == "choupoSolve" and flash_outlets(case):
            found.append((case, "choupoSolve"))
    return found


def run_live(case, app):
    """The run's stdout from a private temporary copy (nothing is written in the tree)."""
    with gatekit.probe_copy(case, keep_library=True) as dst:
        code, txt = gatekit.run(gatekit.binary(app), dst, timeout=900, inside=True)
    return txt, code == 0


def points_of(result, outlets):
    """[(label, kind, T, P, {component: fraction}, variant)] and the not-asked counts."""
    pts, skipped = [], {}

    def skip(why):
        skipped[why] = skipped.get(why, 0) + 1

    for scan in result.get("phaseSplitScans", []) or []:
        for p in scan.get("points", []):
            if not p.get("solved"):
                skip("a point the scan refused")
                continue
            for name, ph in (p.get("phases") or {}).items():
                kind = "V" if name == "V" else "L" if name.startswith("L") else None
                if kind is None:
                    skip("a solid phase")
                    continue
                pts.append(("%s T = %.6g K, P = %.6g Pa, phase %s"
                            % (scan.get("op"), p["T"], p["P"], name),
                            kind, p["T"], p["P"], ph.get("x") or {}, "-"))
    for name, (unit_type, variant) in sorted(outlets.items()):
        s = (result.get("streams") or {}).get(name)
        if s is None:
            skip("a flash outlet the result block does not carry")
            continue
        if not (s.get("F") or 0.0) > 0.0:
            skip("a flash outlet with no flow")
        elif (s.get("F_solid_mass") or 0.0) > 0.0:
            skip("a flash outlet that carries solids")
        elif s.get("vf") not in (0, 1):
            skip("a flash outlet that carries two phases")
        elif "organicLiquid" in s:
            skip("a flash outlet that carries two liquids")
        else:
            kind = "V" if s["vf"] == 1 else "L"
            pts.append(("%s outlet `%s` T = %.6g K, P = %.6g Pa, %s"
                        % (unit_type, name, s["T"], s["P"],
                           "vapour" if kind == "V" else "liquid"),
                        kind, s["T"], s["P"], s.get("composition") or {}, variant))
    return pts, skipped


def ask(probe, constant_of, components, pts):
    """Run the probe once for a case: (tol, [(label, trial, tm, unstable, y)], notAsked{}, error)."""
    with tempfile.TemporaryDirectory(prefix="phstab_") as td:
        req = Path(td) / "request.txt"
        with open(req, "w") as f:
            for k, (_, kind, T, P, x, variant) in enumerate(pts):
                f.write("p%d %s %s %.17g %.17g %s\n" % (
                    k, variant, kind, T, P, " ".join("%.17g" % float(x.get(c) or 0.0) for c in components)))
        env = dict(os.environ, CHOUPO_HOME=str(ROOT))
        r = subprocess.run([str(probe), str(constant_of), str(req)], capture_output=True,
                           text=True, timeout=900, env=env)
    m = PROBE_BLOCK.search(r.stdout)
    if r.returncode != 0 or m is None:
        return None, [], {}, "the probe did not answer: " + (r.stderr.strip().splitlines() or ["?"])[-1][:300]
    tol, tests, not_asked = None, [], {}
    for line in m.group(1).splitlines():
        w = line.split()
        if w[0] == "tol":
            tol = float(w[1])
        elif w[0] == "components" and w[1:] != list(components):
            return None, [], {}, "the package's components %s are not the run's %s" % (w[1:], components)
        elif w[0] == "T":
            k = int(w[1][1:])
            tests.append((pts[k][0], w[2], float(w[3]), w[4] == "1",
                          dict(zip(components, map(float, w[6:])))))
        elif w[0] == "N":
            why = " ".join(w[3:]) if w[2] in ("L", "V", "EOS") else " ".join(w[2:]).lstrip("- ")
            why = re.sub(r"\s+", " ", why)[:90]
            not_asked[why] = not_asked.get(why, 0) + 1
    return tol, tests, not_asked, None


def judge_text(probe, rel, constant_of, txt, outlets):
    """One case from its run text: a dict the caller folds."""
    out = {"rel": rel, "points": 0, "tests": 0, "bad": [], "skipped": {}, "error": None, "tol": None}
    m = RESULT.search(txt)
    if m is None:
        out["error"] = "the run printed no result block"
        return out
    try:
        result = json.loads(m.group(1))
    except ValueError as e:
        out["error"] = "the result block is not JSON (%s)" % e
        return out
    pts, out["skipped"] = points_of(result, outlets)
    if not pts:
        return out
    tol, tests, not_asked, err = ask(probe, constant_of, result.get("components") or [], pts)
    if err:
        out["error"] = err
        return out
    for why, n in not_asked.items():
        out["skipped"]["not asked: " + why] = out["skipped"].get("not asked: " + why, 0) + n
    out["points"], out["tests"], out["tol"] = len(pts), len(tests), tol
    out["bad"] = [t for t in tests if t[3]]
    return out


def judge_case(probe, case, app):
    rel = case.relative_to(ROOT).as_posix()
    txt = stdout_of(case)
    if txt is None:
        if SCOPED:
            return {"rel": rel, "scope": True}
        txt, ok = run_live(case, app)
        if not ok:
            return {"rel": rel, "unrun": True}
    return judge_text(probe, rel, case, txt, flash_outlets(case))


def bad_line(rel, t):
    label, trial, tm, _, y = t
    return ("%s: %s is UNSTABLE: a %s trial phase {%s} has tm = %.6g"
            % (rel, label, {"L": "liquid", "V": "vapour", "EOS": "equation-of-state"}[trial],
               ", ".join("%s %.4g" % kv for kv in y.items()), tm))


def build_probe(directory):
    lib = sorted((ROOT / "build").glob("*/libchoupo.so"))
    if not lib:
        return None, "libchoupo.so is not built -- a check that cannot run must not pass"
    probe = Path(directory) / "phaseStabilityProbe"
    p = subprocess.run(["g++", "-std=c++17", "-O2", "-I" + str(ROOT / "src"), "-I" + str(ROOT),
                        str(PROBE_SRC), str(lib[0]), "-Wl,-rpath," + str(lib[0].parent),
                        "-o", str(probe)], capture_output=True, text=True)
    if p.returncode != 0:
        return None, "the probe did not compile -- the engine surface moved:\n" + p.stderr[-1500:]
    return probe, None


def selftest(probe):
    """Two arms on the witness.  Returns (failures, sentence).

    SYNTHETIC (the proof; it does not depend on any engine defect).  In the
    result text of the SHIPPED witness, one correct vapour-over-liquid point
    of `boil_atm` is replaced by a single vapour of the feed composition at
    the same T and P.  The gate must reprove exactly that phase, against a
    liquid trial, with a negative tm, and nothing else.

    ENGINE (informative; C1002).  The fine scan is extended to 343.6 K in a
    private copy.  Every single vapour the engine publishes there must be
    reproved and no vapour-over-liquid point may be.  The count of single
    vapours is printed, never asserted: it is 12 of 40 on 2026-12-20 and
    will be 0 once C1002 is fixed.
    """
    fails = []
    with gatekit.probe_copy(WITNESS, keep_library=True) as dst:
        code, txt = gatekit.run(gatekit.binary("choupoProps"), dst, timeout=600, inside=True)
        if code != 0 or RESULT.search(txt) is None:
            return ["selftest: the shipped witness did not run"], ""
        twin = judge_text(probe, WITNESS, dst, txt, {})
        if twin["error"] or twin["bad"] or not twin["tests"]:
            fails.append("selftest: the shipped witness must be judged clean, got %s"
                         % (twin["error"] or [bad_line(WITNESS, t) for t in twin["bad"]][:3]
                            or "no test at all"))

        #  ---- the synthetic arm
        result = json.loads(RESULT.search(txt).group(1))
        scan = [x for x in result["phaseSplitScans"] if x.get("op") == "boil_atm"][0]
        two = [p for p in scan["points"]
               if p.get("solved") and sorted(p.get("phases") or {}) == ["L1", "V"]]
        if not two:
            return fails + ["selftest: the shipped `boil_atm` publishes no vapour-over-liquid point"
                            " to replace"], ""
        pt = two[-1]
        feed = scan["feed"]
        total = sum(feed.values())
        pt["phases"] = {"V": {"amount": 1.0, "x": {c: v / total for c, v in feed.items()}}}
        forged = RESULT.sub(lambda _: "<<<Choupo:result-begin>>>\n" + json.dumps(result)
                            + "\n<<<Choupo:result-end>>>", txt, count=1)
        syn = judge_text(probe, WITNESS, dst, forged, {})
        want = "boil_atm T = %.6g K, P = %.6g Pa, phase V" % (pt["T"], pt["P"])
        if syn["error"]:
            fails.append("selftest: the forged result text was not read: " + syn["error"])
        elif not (len(syn["bad"]) == 1 and syn["bad"][0][0] == want and syn["bad"][0][1] == "L"
                  and syn["bad"][0][2] < 0.0):
            fails.append("selftest: a single vapour of the feed composition written over the correct"
                         " point `%s` must be reproved, that phase only, by a liquid trial with a"
                         " negative tm; the gate reproved %s"
                         % (want, [(t[0], t[1], t[2]) for t in syn["bad"]][:4] or "nothing"))
        else:
            line = bad_line(WITNESS, syn["bad"][0])
            for word in (WITNESS, "T = ", "phase V", "tm = -"):
                if word not in line:
                    fails.append("selftest: the failure line must name the case, T, the phase and"
                                 " tm: " + line)
        syn_tm = syn["bad"][0][2] if syn["bad"] else float("nan")

        #  ---- the engine arm
        gatekit.edit(dst / "system" / "propsDict", "to 342.8 K;  n 41;", "to 343.6 K;  n 81;")
        code, txt = gatekit.run(gatekit.binary("choupoProps"), dst, timeout=600, inside=True)
        sab = judge_text(probe, WITNESS, dst, txt, {})
    if sab["error"]:
        return fails + ["selftest: the extended copy was not read: " + sab["error"]], ""
    hit = [t for t in sab["bad"] if t[0].startswith("boil_atm T") and t[0].endswith("phase V")
           and t[1] == "L"]
    temps = sorted(float(re.search(r"T = ([\d.]+) K", t[0]).group(1)) for t in hit)
    if len(hit) != len(sab["bad"]):
        fails.append("selftest: the extended scan may have only single vapours of `boil_atm` reproved,"
                     " and the gate also reproved %s" % [t[0] for t in sab["bad"] if t not in hit][:3])
    scan = [x for x in json.loads(RESULT.search(txt).group(1))["phaseSplitScans"]
            if x.get("op") == "boil_atm"][0]
    ext = [p for p in scan["points"] if p["T"] > 342.8 + 1e-9 and p.get("solved")]
    single = sorted(p["T"] for p in ext if list(p.get("phases") or {}) == ["V"])
    if [round(t, 6) for t in temps] != [round(t, 6) for t in single]:
        fails.append("selftest: the engine published %d single-vapour points in the extension (%s) and"
                     " the gate reproved %d (%s): the two lists must be the same"
                     % (len(single), single, len(temps), temps))
    sentence = ("synthetic sabotage (a single vapour of the feed composition written over the correct"
                " vapour-liquid point of the shipped witness at %.6g K): exactly that phase reproved,"
                " liquid trial, tm %.4f; engine arm (C1002, the fine scan extended to 343.6 K in a"
                " private copy): of %d added points the engine publishes %d as a single vapour and %d"
                " as vapour over liquid, the gate reproves exactly the %d%s; the shipped witness clean"
                " on %d tests"
                % (pt["T"], syn_tm, len(ext), len(single), len(ext) - len(single), len(hit),
                   (" (deepest tm %.4f)" % min(t[2] for t in hit)) if hit else "", twin["tests"]))
    return fails, sentence


def main(argv):
    t0 = time.time()
    names = [a for a in argv if not a.startswith("-")]
    cases = discover()
    if names:
        want = {(ROOT / n).resolve() if not Path(n).is_absolute() else Path(n).resolve() for n in names}
        cases = [c for c in cases if c[0].resolve() in want]
    if "--list" in argv:
        for c, app in cases:
            print(c.relative_to(ROOT), app)
        return 0
    with tempfile.TemporaryDirectory(prefix="phstab_probe_") as pd:
        try:
            probe, err = build_probe(pd)
            if err:
                print(LABEL + ": FAILED\n  " + err)
                return 1
            fails, proof = selftest(probe)
            if "--selftest" in argv:
                if fails:
                    print(LABEL + ": FAILED\n  - " + "\n  - ".join(fails))
                    return 1
                print(LABEL + ": OK -- selftest only: " + proof)
                return 0
            workers = int(os.environ.get("CHOUPO_PHASE_STABILITY_JOBS", "4"))
            with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
                results = list(pool.map(lambda c: judge_case(probe, c[0], c[1]), cases))
        except gatekit.GateRefusal as e:
            print(LABEL + ": FAILED\n  " + str(e))
            return 1

    judged = [r for r in results if "points" in r]
    out_of_scope = [r["rel"] for r in results if r.get("scope")]
    unrun = [r["rel"] for r in results if r.get("unrun")]
    unread = [(r["rel"], r["error"]) for r in judged if r["error"]]
    skipped, tols = {}, set()
    for r in judged:
        for why, n in r["skipped"].items():
            skipped[why] = skipped.get(why, 0) + n
        if r["tol"] is not None:
            tols.add(r["tol"])
    points = sum(r["points"] for r in judged)
    tests = sum(r["tests"] for r in judged)

    seen_open = {}
    for r in judged:
        rel, bad = r["rel"], r["bad"]
        if not bad:
            if rel in KNOWN_OPEN and not r["error"] and not names:
                fails.append("%s is in KNOWN_OPEN and is judged CLEAN now: remove its row" % rel)
            continue
        worst = min(bad, key=lambda t: t[2])
        if rel in KNOWN_OPEN:
            n_pin, tm_pin, _ = KNOWN_OPEN[rel]
            seen_open[rel] = (len(bad), worst[2])
            if len(bad) > n_pin or worst[2] < tm_pin - 1e-6 * max(1.0, abs(tm_pin)):
                fails.append("%s is KNOWN_OPEN at %d unstable tests, deepest tm %.6g, and now has %d,"
                             " deepest %.6g: it got WORSE.  %s"
                             % (rel, n_pin, tm_pin, len(bad), worst[2], bad_line(rel, worst)))
            continue
        fails.append("%s (%d unstable tests; the deepest) -- %s"
                     % (rel, len(bad), bad_line(rel, worst)))
        for t in bad[:8]:
            if t is not worst:
                fails.append("    also: " + bad_line(rel, t))
    if not names and not SCOPED:
        for rel in KNOWN_OPEN:
            if rel not in {r["rel"] for r in results}:
                fails.append("%s is in KNOWN_OPEN and is not a case in scope: remove its row" % rel)
    for rel, err in unread:
        fails.append("%s: NOT READ -- %s" % (rel, err))
    for rel in unrun:
        fails.append("%s: its run failed in a private copy, so its phases were NOT judged" % rel)

    if not judged and SCOPED:
        code = no_subject(LABEL, "no case with a phaseSplitScan or a flash unit was run")
        if code is not None:
            return code
    if fails:
        print(LABEL + ": FAILED\n  - " + "\n  - ".join(fails))
        return 1
    tol = ", ".join("%g" % t for t in sorted(tols)) or "not read"
    print("%s: OK -- %d published phases of %d cases (every solved phaseSplitScan point, every"
          " single-phase flash outlet) asked %d tangent-plane tests of the engine's own Michelsen"
          " test against liquid and vapour trial phases: none unstable below the engine's"
          " threshold tm = %s outside KNOWN_OPEN (%d cases pinned by name: %s); %s.  NOT asked: %s."
          "  A search over the test's starts, not a proof; column stages and decanters are not"
          " read; no case, golden or source file was changed; %.0f s%s"
          % (LABEL, points, len([r for r in judged if r["points"]]), tests, tol, len(seen_open),
             "; ".join("%s %d tests, deepest tm %.4g" % (k, v[0], v[1])
                       for k, v in sorted(seen_open.items())) or "none",
             proof,
             "; ".join("%d x %s" % (n, why) for why, n in sorted(skipped.items())) or "nothing",
             time.time() - t0, scope_sentence(len(judged), len(out_of_scope))))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
