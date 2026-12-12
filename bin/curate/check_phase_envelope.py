#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the P-T envelope draws only points that are on the curve, and says
where it stopped and why.

    bin/curate/check_phase_envelope.py

WHY THIS EXISTS.  A phase envelope is drawn to find two things: the
CRICONDENTHERM (the highest temperature at which the feed can hold a liquid --
what a pipeline is designed against) and the retrograde region beside it.
Both live at the nose, and the nose is where every simple method fails.  An
envelope op that quietly extrapolates a nose is worse than one that has none,
because the nose is the answer.

AND THE DEFECT THIS GATE WAS BUILT AROUND IS NOT THE NOSE.  Both saturation
solvers bracket T in 200-700 K and are warm-started from the previous
pressure step, so Newton can converge to a DIFFERENT ROOT and report success.
The first version of the op traced a C3/C4/C5 bubble branch 243 -> 332 K to
16 bar and then reported 268 K at 19 bar -- a bubble temperature FALLING as
pressure rises, which is impossible -- and the cricondentherm detector read
the matching spike on the dew branch as a maximum and published 371.492 K.
A plausible number, confidently reported, from a root nobody asked for.
*A converged point is not necessarily a point on this curve.*

WHAT THIS GATE CHECKS.

  (a) THE BUBBLE CURVE NEVER FALLS.  T_bubble(P) is monotonically increasing
      up to the critical point -- physics, not a heuristic -- so every drawn
      bubble point is checked against its predecessor, from the CSV, here.

  (b) THE DEW CURVE IS CONTINUOUS.  It is not monotone (the cricondentherm is
      an interior maximum), so the test is that no step exceeds a multiple of
      the branch's own median step.  Recomputed here from the CSV rather than
      trusted from the op.

  (c) A ROOT JUMP IS REPORTED AS ONE, and distinguished from a turning point
      in the text: they have different remedies, and calling a jump a
      turning point invents a feature of the mixture.

  (d) AN EMPTY BRANCH IS NOT A STOPPED BRANCH, AND A LATE START IS NEITHER
      (EX-01, 2026-11-15).  The op used to END a branch at its first failed
      pressure and then call it "never started" -- yet envelope01's own feed
      has bubble points from 46 bar.  The march now keeps trying a branch
      until it first converges, names every pressure that failed below that,
      and calls a branch never started only when NO pressure converged.
      Held both ways: envelope01 reports the late start (and not "never
      started"); a probe of the same feed on 1-40 bar, where no bubble point
      converges, reports "never started".  The text that follows is the
      arm's original statement, kept for its history:  envelope01's bubble line lies
      below the solver's own 200 K bracket and produces nothing; the first
      version reported "stopped at 1.000 bar, last converged point 0.000 K at
      0.000 bar", a sentence about nothing.

  (e) A CRICONDENTHERM IS CLAIMED ONLY FOR AN INTERIOR MAXIMUM, and is
      labelled as BRACKETED rather than refined.  envelope01 has a genuine
      one and reports it; envelope02's apparent maximum is the discarded
      jump's endpoint and must NOT be reported.  Both directions are pinned,
      because a detector that only ever fires is as useless as one that never
      does.

  (f) THE UNCLOSED NOSE OF A MARCHED ENVELOPE IS NAMED, with the algorithm
      that closes an envelope (Michelsen 1980), the statement that it is a
      different algorithm and not a tolerance, and WHERE it runs: on a
      phi-phi package (C682 S3).  A gamma-phi package has no critical point
      between its two models, so envelope01-03 stay marched and say so.

  (o) A PHI-PHI ENVELOPE IS TRACED AND CLOSES THROUGH ITS CRITICAL POINT
      (C682 S3).  envelope05's line is followed by continuation
      (saturationLine); its critical point, cricondenbar and cricondentherm
      are held to an independent Peng-Robinson calculation (the C682 study's
      prototype, central differences and its own cubic solver: critical point
      245.192 K, 89.734 bar; Newton-polished dew point 279.6117 K at
      61.146 bar, lower on both sides; 94.4813 bar at 259.083 K, lower on
      both sides; the retrograde pair at 92 bar, 267.497 K and 249.289 K),
      and the CSV is checked against them: no drawn point above the
      cricondenbar or hotter than the cricondentherm, one critical row
      between the two branches, every drawn point certified.

  (g) ONE HOME FOR THE DEW RESIDUAL.  `DewPoint::compute` is the only place
      sum(y_i/K_i) = 1 is solved; the op must not carry a second copy.
      Checked by reading the source, because two implementations that both
      converge produce two slightly different curves and nothing says which.

  (h) THE PR SLOPE IS PR78's (2026-10-21, DEV.md 4c C123).  Both witnesses'
      K-values come from Choupo's PR, which by ruling is the 1978 form: the
      1976 polynomial up to omega = 0.491, the Robinson & Peng (1978) cubic
      above it.  Every component in the witnesses is below the break, so a
      PROBE with methanol (omega 0.565) is run; the engine's own
      announcement is read, both slopes are recomputed HERE from the printed
      omega, and the arm fails if the engine returned the 1976 value.  A
      source arm holds the four cubic coefficients and the break constant.

  (i) THE VAPOUR ROOT IS CONTINUOUS ACROSS ITS SPINODAL (DEV.md 4c C245
      slice 4).  Propane on SRK at 0.98 Tc, P swept from 0.97 to 1.03 of
      the vapour spinodal pressure, which THIS script computes from the
      record's Tc, Pc, omega (dP/dv = 0 on the large-v side).  Held: the
      engine's pseudo flag is 0 below the spinodal and 1 above it; below,
      Z_vap is a root of the cubic (|f| < 1e-11); above, Z_vap = P v_sp/RT,
      the vapour spinodal volume (the pseudo-root); no step of Z_vap is
      more than 3x its neighbours.  Before C245 the vapour got the LIQUID
      root past the spinodal, unflagged (Z 0.416 -> 0.206).

  (j) A PR AZEOTROPE IS NOT A TRIVIAL ROOT.  CO2 + ethane, kij 0.13 (an
      inline value under `variedBy`, the probe's own), 250 K: the azeotrope
      is located HERE by Newton on ln K1 = ln K2 = 0 through the package's
      K, on PengRobinson and on SRK, and trivialSaturationRoot must accept
      both (two distinct roots, K = 1).  PR used to answer hasLiquidRoot()
      == false and was refused.

  envelope02 (C245): above 28 bar the bubble branch had been drawn with
      the incipient vapour on the liquid's root -- a straight 0.42 K/bar
      plateau after ~2 K/bar.  The arm now holds that the slope never
      collapses by more than 3x between steps and that both branches now
      reach the top of the range (40 bar) unstopped.  The dew branch, ended
      at 36 bar by the root-jump guard from C239, now runs through with a
      1.1 K dip between 35 and 36 bar that is NOT explained here; the
      root-jump report is unwitnessed by a shipped case again.

SABOTAGE-VERIFIED 2026-11-08 (C245), by hand, observed:
  S1  CubicEoS::pickRoot returns the liquid root, unflagged, to a vapour
      past its spinodal (the old behaviour): FAILS (i) ("at P/Psp = 1.00037
      the pseudo flag is 0") and the envelope02 arm ("bubble slope
      collapses 5.7x").
  S1b the same root, flagged pseudo: FAILS (i) ("the pseudo Z_vap =
      0.2062533860 is not ...").
  S2  PR overriding hasLiquidRoot() to false: FAILS (j) ("PengRobinson:
      the CO2 + ethane azeotrope ... is REFUSED as a trivial root").
  S4  the Newton polish of the root removed: PASSES -- PROVES NOTHING.  The
      trigonometric and Cardano roots on these states already sit at
      round-off (|f| ~ 1e-17 measured down to P/Psp = 1 - 1e-10), so no arm
      here can see the polish; it is kept as cheap insurance and recorded
      as unwitnessed.

WHAT THIS GATE DOES **NOT** COVER, stated so its green line cannot imply it.
No number in the witnesses is checked against a MEASURED envelope -- the
feeds are plausible, not sampled; envelope01/02 take the K-values from
Peng-Robinson over an ideal liquid, envelope05 puts BOTH phases on the cubic
and holds it to an independent Peng-Robinson calculation (arms k, l), which is
a calculation, not a measurement.  Envelope01-03 are STRUCTURAL witnesses: they pin what the
op reports and refuses to report, never that the curve is right.  The gate
says nothing about the nose of a MARCHED envelope (it is not drawn; a traced
one is held by arm o to a calculation, not a measurement), about the critical
point (not located), or about whether the continuity thresholds would catch a
SMALL root jump -- they are sized to catch the discontinuous kind, and a jump
inside the noise of the branch's own steps would pass.

SABOTAGE-VERIFIED 2026-08-27, six times; OBSERVED output below, verbatim.
One of them PROVED NOTHING on its first attempt and is recorded as what it
was, because a sabotage aimed at a line that is not load-bearing is a green
run that means nothing.

S1 -- the bubble monotonicity guard removed, i.e. the original defect put
back:

    - envelope02: the drawn bubble curve FALLS, 334.703 K at 17.000 bar to 266.011 K at 18.000 bar.  A bubble temperature cannot drop as pressure rises; that point is on another root
    - envelope02 reports a cricondentherm.  Its highest kept dew point is the ENDPOINT left by the discarded jump

S2 -- the dew continuity guard removed:

    - envelope02: a drawn dew step is 172.1x its immediate predecessor (86.929 K after 0.505 K) -- a jump, not a curve

S3 -- a root jump reported through the turning-point branch instead:

    - envelope02's branches jump root and the run does not say so -- a discarded point that is not explained reads as a mixture that simply ends there

S4 -- **PROVED NOTHING.**  It removed `if (best == 0 || best + 1 >= size)
return;`, which reads like the endpoint guard and is not: the search loop
runs over interior indices only, so `best` can never BE an endpoint and the
line is redundant.  The gate stayed green and the sabotage said nothing about
it.  A sabotage must attack the line the behaviour rests on, and finding
which one that is is the work.

S4b -- the same intent against the load-bearing guard, the comparison with
both neighbours:

    - envelope02 reports a cricondentherm.  Its highest kept dew point is the ENDPOINT left by the discarded jump, not an interior maximum -- this is exactly the false 371.492 K the first version published

S5 -- an empty branch routed through the stopped-branch report.  Note the
first line: it does not merely misreport, it reads `b.pts.back()` on an empty
vector and the run dies of a signal:

    - envelope01 did not run (exit -11)
    - envelope01's bubble branch produces no point at all, and the run does not distinguish that from a branch that STOPPED

S6 -- the unclosed-nose statement softened in the header:

    - the unclosed nose of the marched envelope is not named with the algorithm that would close it and the statement that it is a different algorithm -- otherwise a reader tries to tune it -- and with where that algorithm runs (a phi-phi package)

S7 (C682 S3, run 2026-12-12) -- the traced route switched off (the
`thermo.vleWorld() == "phiPhi"` test replaced by false), so envelope05 is
marched again.  The nine grid temperatures of arm (k) still pass (the march
answers them); arm (o) fails:

    - envelope05 (phi-phi) is not traced to a CLOSED envelope (diagnostic `closed` is not 1): on one equation of state the line must pass the critical point and come back to the starting pressure
    - envelope05 does not publish critical_T_K   (and the five other marked numbers, and the two dew points at 92 bar)
    - envelope05 reports a BUBBLE point at 92 bar, above the critical pressure of a feed whose critical point lies on the cold side of its cricondenbar: both points there are dew points
    - envelope05's CSV does not carry exactly one row each for `critical`, `cricondenbar` and `cricondentherm`
    - envelope05: None of 120 drawn points carry the stability certificate; every drawn point must
"""

import math
import re
import statistics
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
import case_records  # noqa: E402  (the probe copy has one home)
BUILD = ROOT / "build" / "linux64Gcc"
GAS = ROOT / "tutorials" / "props" / "molecular" / "envelope01_natural_gas"
#  Named envelope02_root_jump until C235 (2026-11-07).  Its jump was an
#  artefact of the one-sided liquid reference; with phi_sat and Poynting in
#  it a search of twelve neighbours (six compositions x PengRobinson/SRK, to
#  60 bar) found no root jump, so the case then witnessed a STOPPED branch.
#  Since C239 (2026-11-08) the reference factor is continuous in T and the
#  branches cross propane's Tc: the bubble branch reaches the top of the range
#  and the dew branch ends at a reported root jump.
JUMP = ROOT / "tutorials" / "props" / "molecular" / "envelope02_c3c4c5_branch_stop"
#  EX-05 (2026-11-15): envelope01's feed on ONE Peng-Robinson cubic for both
#  phases.  The expected temperatures are an INDEPENDENT calculation (a
#  Peng-Robinson phi-phi dew/bubble point with the incipient phase iterated,
#  kij = 0, the record's Tc/Pc/omega, written outside the engine), NOT the
#  engine's own output.
PHIPHI = ROOT / "tutorials" / "props" / "molecular" / "envelope05_natural_gas_phiphi"
PHIPHI_DEW_K = {1: 208.56, 5: 235.82, 10: 249.47, 20: 263.61, 40: 276.03}
PHIPHI_BUBBLE_K = {2: 123.38, 30: 185.43, 50: 205.65, 60: 214.57}
#  Since C682 S3 the phi-phi envelope is TRACED, so its CSV no longer sits on
#  the pressure grid; the temperature AT a pressure is read off the line and
#  published per op as <curve>_first_K (at `from`) and <curve>_last_K (at
#  `to`).  (op, key) for each pressure of the two tables above: the SAME
#  independent values, the same 0.02 K.
PHIPHI_AT = {
    ("dew", 1): ("envelope", "dew_first_K"),
    ("dew", 5): ("dew5and10", "dew_first_K"),
    ("dew", 10): ("dew5and10", "dew_last_K"),
    ("dew", 20): ("dew20and40", "dew_first_K"),
    ("dew", 40): ("dew20and40", "dew_last_K"),
    ("bubble", 2): ("bubble2and30", "bubble_first_K"),
    ("bubble", 30): ("bubble2and30", "bubble_last_K"),
    ("bubble", 50): ("bubble50and60", "bubble_first_K"),
    ("bubble", 60): ("bubble50and60", "bubble_last_K"),
}
#  The closed envelope (arm o).  Independent Peng-Robinson (kij = 0), the
#  C682 study's prototype pr_reference.py on this feed, 2026-12-12:
#    critical point 245.192 K, 89.734 bar (ln K = 0 on its own line);
#    dew point at 61.146 bar, Newton-polished: 279.6117 K (279.6014 at 60,
#      279.5972 at 62.5 bar: a maximum between them);
#    pressure at 259.083 K: 94.4813 bar (94.4470 at 258 K, 94.4559 at 260 K);
#    at 92 bar no bubble point and two dew points, 267.497 K and 249.289 K.
#  Tolerances: the critical point is READ on the line by interpolation (three
#  ops of the case agree to 6e-4 K and 4e-4 bar), held to 0.02; the maxima
#  are solved, held to 0.005; the temperature of the pressure maximum and
#  the pressure of the temperature maximum sit on a flat top (0.1 K, 0.1 bar).
PHIPHI_CRITICAL = (245.192, 89.734)
PHIPHI_CRICONDENBAR = (94.4813, 259.083)
PHIPHI_CRICONDENTHERM = (279.6117, 61.146)
PHIPHI_RETROGRADE_92 = (267.497, 249.289)


def diagnostics(out: str, op: str):
    """The diagnostics of one phaseEnvelope op, from the run's own report."""
    m = re.search(r'"name": "%s", "type": "phaseEnvelope", "diagnostics": \{([^}]*)\}'
                  % re.escape(op), out)
    if not m:
        return {}
    return {k: float(v) for k, v in re.findall(r'"([A-Za-z0-9_]+)": ([-+0-9.eE]+)', m.group(1))}
OP = ROOT / "src" / "propertyOps" / "PhaseEnvelope.cpp"


def run(case: Path):
    p = subprocess.run([str(BUILD / "choupoProps"), str(case)],
                       capture_output=True, text=True, timeout=900)
    return p.returncode, p.stdout + p.stderr


def curves(case: Path):
    """curve -> [(P, T)] read from the run's OWN csv, in file order."""
    hits = sorted(case.rglob("envelope.csv"))
    if not hits:
        return {}
    out = {}
    for line in hits[0].read_text().splitlines()[1:]:
        f = line.split(",")
        if len(f) == 3:
            out.setdefault(f[2], []).append((float(f[0]), float(f[1])))
    return out



# ---- (l) phi-phi saturation points THROUGH the units (DP-01..04) ---------
#  The dewT / bubbleT units call DewPoint::compute / BubblePoint::compute, so
#  a case built here and run through choupoSolve holds the very routines the
#  envelope op calls.  Expected values are an INDEPENDENT Peng-Robinson
#  phi-phi calculation (kij = 0 unless stated), not the engine's output.
_PHIPHI_THERMO = """recordType    thermophysicalPropertySystem;
schemaVersion 1;
components    ( %(comps)s );
equilibrium
{
    formulation phiPhi;
    equationOfState { model PengRobinson; mixingRule vanDerWaalsOneFluid; %(bi)s }
    liquid { fugacityRoute equationOfState; root liquid; }
    vapour { fugacityRoute equationOfState; root vapour; }
}
caloric
{
    energyBasis elementsDatum;
    liquid { departureRoute equilibriumEquationOfState; root liquid; }
    vapour { departureRoute equilibriumEquationOfState; root vapour; }
}
"""


def unit_point(td, name, utype, pbar, flows, kij=None):
    """Run ONE dewT/bubbleT unit on a phi-phi PR package; return
    (exit code, T [K] or None, converged word or None, stdout)."""
    d = Path(td) / name
    (d / "system").mkdir(parents=True)
    (d / "constant").mkdir()
    (d / "0").mkdir()
    (d / f"{name}.cho").write_text("")
    bi = ""
    if kij is not None:
        pd = d / "constant" / "parameters" / "PengRobinson"
        pd.mkdir(parents=True)
        (pd / "CO2-ethane.dat").write_text(
            "recordType eosBinaryInteraction;\nschemaVersion 1;\ni    CO2;\n"
            f"j    ethane;\nkij  {kij};\neos  PengRobinson;\n")
        bi = 'binaryInteractions { CO2-ethane { } }'   # found by name, case folder first
    comps = " ".join(c for c, _ in flows)
    (d / "constant" / "thermoPhysPropDict").write_text(
        _PHIPHI_THERMO % {"comps": comps, "bi": bi})
    (d / "system" / "controlDict").write_text(
        'application choupoSolve;\ndescription "gate probe";\nverbosity 3;\n')
    (d / "system" / "flowsheetDict").write_text(
        "units\n(\n    { name dp; type %s; in feed; outputs ( ); operation"
        " { P %s bar; } }\n);\n" % (utype, pbar))
    body = "".join(f"    {c} {q} kmol/h;\n" for c, q in flows)
    (d / "0" / "feed").write_text(
        "componentMolarFlows\n{\n" + body + "}\nT 250 K;\nP 1e6 Pa;\n")
    p = subprocess.run([str(BUILD / "choupoSolve"), str(d)],
                       capture_output=True, text=True, timeout=300)
    out = p.stdout + p.stderr
    m = re.search(r"T_(?:dew|bub(?:ble)?):\s+([0-9.]+)\s+K", out)
    c = re.search(r"Converged:\s+(yes|NO)", out)
    return p.returncode, (float(m.group(1)) if m else None), \
        (c.group(1) if c else None), out


# ---- (i)(j) EoS root continuity (DEV.md 4c C245 slice 4) ----------------
#  Both arms ask a probe case's OWN package through
#  bin/curate/_gibbsAuditProbe (ZROOT, TRIVIAL, K), and recompute what they
#  hold from the component records' Tc, Pc and omega HERE, with no engine
#  arithmetic reused.
R_GAS = 8.314462618


def _srk_pure(T, rec):
    """a, b of pure SRK (Graboski-Daubert slope, as SRK.cpp), SI."""
    Tc, Pc, w = rec["Tc"], rec["Pc"] * 1e5, rec["omega"]
    m = 0.48508 + 1.55171 * w - 0.15613 * w * w
    alpha = (1.0 + m * (1.0 - (T / Tc) ** 0.5)) ** 2
    return (0.42747 * R_GAS**2 * Tc**2 / Pc * alpha, 0.08664 * R_GAS * Tc / Pc)


def _vapour_spinodal(T, a, b):
    """The VAPOUR spinodal of P = RT/(v-b) - a/(v(v+b)): the larger-v zero
    of dP/dv, bracketed walking down from large v, then bisected."""
    def dPdv(v):
        return -R_GAS * T / (v - b) ** 2 + a * (2 * v + b) / (v * (v + b)) ** 2
    lo, hi, v = None, None, 100.0 * b
    while v > 1.0001 * b:
        nv = v / 1.01
        if dPdv(nv) > 0.0:
            lo, hi = nv, v
            break
        v = nv
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if dPdv(mid) > 0.0:
            lo = mid
        else:
            hi = mid
    v = 0.5 * (lo + hi)
    return R_GAS * T / (v - b) - a / (v * (v + b)), v


def _record(name):
    rec = {}
    path = ROOT / "data" / "standards" / "components" / (name + ".dat")
    for line in path.read_text().splitlines():
        m = re.match(r"\s*(Tc|Pc|omega)\s+([-0-9.eE+]+)\s*;", line)
        if m:
            rec[m.group(1)] = float(m.group(2))
    return rec


def _write_case(root, comps, eq_block):
    (root / "system").mkdir(parents=True)
    (root / "constant").mkdir()
    (root / "system" / "controlDict").write_text(
        "application choupoProps;\ndescription \"EoS root probe\";\nverbosity 0;\n")
    (root / "constant" / "thermoPhysPropDict").write_text(
        "recordType thermophysicalPropertySystem;\nschemaVersion 1;\n"
        "components ( %s );\n%s" % (" ".join(comps), eq_block))


def eos_root_arms(fails, notes):
    import tempfile
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import gibbs_audit_probe as gap
    err = gap.build()
    if err:
        fails.append("(i/j) " + err)
        return
    with tempfile.TemporaryDirectory(prefix="choupo-eosroots-") as td:
        tmp = Path(td)

        # ---- (i) propane's vapour spinodal at 0.98 Tc on SRK ------------
        #  Below the vapour spinodal pressure the cubic has three roots and
        #  the vapour is the largest; above it only the liquid root exists,
        #  and the engine used to hand that LIQUID root to the label
        #  "vapour", unflagged -- Z_vap jumped at the spinodal.  Held: the
        #  pseudo flag flips exactly at the spinodal computed HERE from the
        #  record; below it Z_vap is a root of the cubic; above it Z_vap is
        #  P v_sp / (R T), the vapour SPINODAL volume (the pseudo-root),
        #  recomputed here; and no step of Z_vap exceeds 3x its neighbours.
        rec = _record("propane")
        T = 0.98 * rec["Tc"]
        a, b = _srk_pure(T, rec)
        Psp, vsp = _vapour_spinodal(T, a, b)
        case = tmp / "propane"
        _write_case(case, ["propane"],
                    "equilibrium\n{\n    formulation gammaPhi;\n"
                    "    liquid { activityModel ideal; standardState pureLiquid; }\n"
                    "    vapour { fugacityModel SRK; }\n}\n")
        Ps = [Psp * (0.97 + 0.0015 * k + 0.00037) for k in range(41)]
        try:
            rows = gap.ask(case, ["ZROOT V %r %r 1.0" % (T, P) for P in Ps], tmp)
        except RuntimeError as e:
            fails.append("(i) " + str(e))
            rows = []
        bad = []
        if len(rows) != len(Ps):
            bad.append("the probe answered %d of %d points" % (len(rows), len(Ps)))
        for P, (Z, ps) in zip(Ps, rows):
            A = a * P / (R_GAS * T) ** 2
            B = b * P / (R_GAS * T)
            c2, c1, c0 = -1.0, A - B - B * B, -A * B
            f = ((Z + c2) * Z + c1) * Z + c0
            want_ps = P > Psp
            if bool(ps) != want_ps:
                bad.append("at P/Psp = %.5f the pseudo flag is %d (the vapour"
                           " spinodal recomputed here is %.6f bar)"
                           % (P / Psp, int(ps), Psp / 1e5))
            elif not want_ps and abs(f) > 1e-11:
                bad.append("at P/Psp = %.5f Z_vap = %.10f is not a root of"
                           " the cubic (f = %.2e)" % (P / Psp, Z, f))
            elif want_ps:
                Zsp = P * vsp / (R_GAS * T)
                if abs(Z - Zsp) > 1e-9:
                    bad.append("at P/Psp = %.5f the pseudo Z_vap = %.10f is"
                               " not P v_sp/RT = %.10f at the vapour spinodal"
                               " volume" % (P / Psp, Z, Zsp))
        Zs = [r[0] for r in rows]
        steps = [abs(Zs[k] - Zs[k - 1]) for k in range(1, len(Zs))]
        worst = 0.0
        for k in range(1, len(steps) - 1):
            ref = max(steps[k - 1], steps[k + 1], 1e-12)
            worst = max(worst, steps[k] / ref)
        if worst > 3.0:
            bad.append("Z_vap takes a step %.1fx its neighbours across the"
                       " sweep -- a root swap, not a curve" % worst)
        if bad:
            fails.extend("(i) " + x for x in bad[:4])
        else:
            flip = next(i for i, r in enumerate(rows) if r[1])
            notes.append("propane on SRK at 0.98 Tc: the vapour root's pseudo"
                         " flag flips between %.4f and %.4f bar, around the"
                         " spinodal %.4f bar recomputed here; Z_vap %.5f ->"
                         " %.5f across it (worst step %.1fx its neighbours)"
                         % (Ps[flip - 1] / 1e5, Ps[flip] / 1e5, Psp / 1e5,
                            Zs[flip - 1], Zs[flip], worst))

        # ---- (j) a PR azeotrope is not a trivial root ---------------------
        #  CO2 + ethane with kij = 0.13 has a positive azeotrope at 250 K on
        #  both cubics.  At the azeotrope K = 1 on two DISTINCT roots: an EoS
        #  azeotrope, which trivialSaturationRoot must accept.  PR used to
        #  answer hasLiquidRoot() == false and was judged by K alone, so its
        #  azeotrope was refused as a trivial root while SRK's was accepted.
        #  The azeotrope is located HERE (Newton on ln K1 = ln K2 = 0 in
        #  x_CO2 and ln P through the probe's K), then the verdict is asked.
        for model in ("PengRobinson", "SRK"):
            c = tmp / ("az" + model)
            _write_case(c, ["CO2", "ethane"],
                        "equilibrium\n{\n    formulation phiPhi;\n"
                        "    equationOfState\n    {\n        model %s;\n"
                        "        mixingRule vanDerWaalsOneFluid;\n"
                        "        binaryInteractions { p { i CO2; j ethane;"
                        " kij 0.13; variedBy gateProbe; } }\n    }\n"
                        "    liquid { fugacityRoute equationOfState; root liquid; }\n"
                        "    vapour { fugacityRoute equationOfState; root vapour; }\n}\n"
                        "caloric\n{\n    energyBasis elementsDatum;\n"
                        "    liquid { departureRoute equilibriumEquationOfState; root liquid; }\n"
                        "    vapour { departureRoute equilibriumEquationOfState; root vapour; }\n}\n"
                        % model)
            T, x, lnP = 250.0, 0.65, math.log(20e5)
            h = 1e-6
            try:
                for _ in range(30):
                    pts = [(x, lnP), (x + h, lnP), (x, lnP + h)]
                    req = ["K %r %r %r %r %r %r" % (T, math.exp(q), u, 1 - u, u, 1 - u)
                           for u, q in pts]
                    K = gap.ask(c, req, tmp)
                    r = [[math.log(k[0]), math.log(k[1])] for k in K]
                    J = [[(r[1][i] - r[0][i]) / h, (r[2][i] - r[0][i]) / h]
                         for i in range(2)]
                    det = J[0][0] * J[1][1] - J[0][1] * J[1][0]
                    dx = (-r[0][0] * J[1][1] + r[0][1] * J[0][1]) / det
                    dq = (-r[0][1] * J[0][0] + r[0][0] * J[1][0]) / det
                    x, lnP = x + dx, lnP + dq
                    if max(abs(dx), abs(dq)) < 1e-12:
                        break
                P = math.exp(lnP)
                pt = "%r %r %r %r" % (T, P, x, 1 - x)
                v, dev = gap.ask(c, ["TRIVIAL 1e-7 " + pt], tmp)[0]
                Zv = gap.ask(c, ["ZROOT V " + pt], tmp)[0][0]
                Zl = gap.ask(c, ["ZROOT L " + pt], tmp)[0][0]
            except (RuntimeError, ZeroDivisionError, ValueError) as e:
                fails.append("(j) %s: could not locate the azeotrope: %s" % (model, e))
                continue
            if dev > 1e-7:
                fails.append("(j) %s: the located point is not an azeotrope"
                             " (max|K-1| = %.2e)" % (model, dev))
            elif int(v) != 0:
                fails.append("(j) %s: the CO2 + ethane azeotrope at %.3f K,"
                             " %.4f bar, x_CO2 = %.4f (Z_L %.4f, Z_V %.4f:"
                             " two distinct roots) is REFUSED as a trivial"
                             " root" % (model, T, P / 1e5, x, Zl, Zv))
            else:
                notes.append("%s: the CO2 + ethane azeotrope (kij 0.13, 250 K,"
                             " %.3f bar, x_CO2 %.4f, Z_L %.4f / Z_V %.4f) is"
                             " accepted, not refused as a trivial root"
                             % (model, P / 1e5, x, Zl, Zv))


def main() -> int:
    fails, notes = [], []

    # ---- (g) one home for the dew residual -------------------------------
    src = OP.read_text()
    if "DewPoint::compute" not in src or "BubblePoint::compute" not in src:
        fails.append("the envelope op does not call BubblePoint::compute and"
                     " DewPoint::compute -- the saturation residuals must have"
                     " ONE home, or the envelope and the units draw two"
                     " slightly different curves with nothing to say which")
    if re.search(r"y\[i\]\s*/\s*K\[i\]", src) or re.search(r"x\[i\]\s*\*\s*K\[i\]", src):
        fails.append("the envelope op contains its own saturation residual --"
                     " a second home for sum(y_i/K_i) = 1")
    if not fails:
        notes.append("the saturation residuals have one home")

    # ---- (n) T_bubble and P_bubble are one equilibrium on a cubic vapour --
    #  (EX-04, 2026-11-15.)  On a gamma-phi package with a PR vapour,
    #  T_bubble used to price the vapour at y = x while P_bubble iterated y,
    #  and the round trip P_bubble(T_bubble(P)) missed P by 1.3e-4 at 1 atm
    #  and 7.8e-4 at 20 bar on pxy01's liquid.  Both now iterate the
    #  incipient vapour from the same Raoult seed; held here to 1e-8 on P
    #  and 1e-8 on the vapour mole fraction.  1e-8 is the bubble solvers' own
    #  acceptance tolerance (SaturationCurves.cpp bubbleTSolve, 1.0e-8): the first
    #  bound here, 1e-9, was tighter than the solver promises and held by the luck of
    #  the Newton overshoot, until the ethanol-water NRTL refit (licence, 2026-11-30)
    #  landed the same round trip at +3.1e-9.  The defect this arm guards missed by
    #  1.3e-4 and 7.8e-4, four orders above the bound.
    import tempfile
    pxy = ROOT / "tutorials" / "props" / "scan" / "pxy01_ethanol_water_70C"
    eqb = (pxy / "constant" / "thermoPhysPropDict").read_text()
    eqb = re.sub(r"fugacityModel\s+idealGas;", "fugacityModel PengRobinson;",
                 eqb[re.search(r"^equilibrium\b", eqb, re.M).start():])

    def point(td, tag, T, P, props):
        d = Path(td) / tag
        _write_case(d, ["ethanol", "water"], eqb)
        (d / "system" / "propsDict").write_text(
            "operations\n(\n    { name p; type propertyPoint; state { T %r K;"
            " P %r Pa; composition { ethanol 0.4; water 0.6; } } properties"
            " ( %s ); }\n);\n" % (T, P, props))
        rc, out = run(d)
        vals = dict(re.findall(r'"(T_bubble|P_bubble|y_eq_ethanol|'
                               r'y_eqT_ethanol)":\s*([-0-9.eE+]+)', out))
        return rc, {k: float(v) for k, v in vals.items()}

    with tempfile.TemporaryDirectory() as td:
        for P in (101325.0, 2.0e6):
            rc1, a = point(td, "tb%d" % P, 350.0, P, "T_bubble y_eq_ethanol")
            if rc1 != 0 or "T_bubble" not in a:
                fails.append("(n) T_bubble of pxy01's liquid on a PR vapour at"
                             " %.5g bar did not run (exit %d)" % (P / 1e5, rc1))
                continue
            rc2, b = point(td, "pb%d" % P, a["T_bubble"], 0.5 * P,
                           "P_bubble y_eqT_ethanol")
            if rc2 != 0 or "P_bubble" not in b:
                fails.append("(n) P_bubble at T_bubble = %.6f K did not run"
                             " (exit %d)" % (a["T_bubble"], rc2))
                continue
            dP = b["P_bubble"] / P - 1.0
            dy = b["y_eqT_ethanol"] - a["y_eq_ethanol"]
            if abs(dP) > 1.0e-8 or abs(dy) > 1.0e-8:
                fails.append("(n) the bubble round trip on a PR vapour misses at"
                             " %.5g bar: P_bubble(T_bubble(P))/P - 1 = %+.3e,"
                             " y differs by %+.3e -- T_bubble and P_bubble are"
                             " not reading the same incipient vapour (EX-04)"
                             % (P / 1e5, dP, dy))
    if not any(f.startswith("(n)") for f in fails):
        notes.append("T_bubble and P_bubble round-trip to 1e-8 on pxy01's"
                     " liquid with a PR vapour at 1 atm and 20 bar")

    for case, label in ((GAS, "envelope01"), (JUMP, "envelope02")):
        rc, out = run(case)
        if rc != 0:
            fails.append(f"{label} did not run (exit {rc})")
            continue
        cs = curves(case)

        # ---- (a) the bubble curve never falls ---------------------------
        bub = cs.get("bubble", [])
        for i in range(1, len(bub)):
            if bub[i][1] < bub[i-1][1]:
                fails.append(
                    f"{label}: the drawn bubble curve FALLS, {bub[i-1][1]:.3f}"
                    f" K at {bub[i-1][0]/1e5:.3f} bar to {bub[i][1]:.3f} K at"
                    f" {bub[i][0]/1e5:.3f} bar.  A bubble temperature cannot"
                    " drop as pressure rises; that point is on another root")
                break

        # ---- (b) the dew curve is continuous ----------------------------
        dew = cs.get("dew", [])
        #  A LOCAL test, not a global one, and deliberately not a copy of the
        #  op's own rule.  A dew curve legitimately takes large steps at low
        #  pressure and small ones near the nose, so comparing every step to
        #  the branch's GLOBAL median flags the honest steep start -- which is
        #  what the first version of this arm did on envelope01 (14.451 K
        #  against a median of 0.759).  What a root jump actually looks like
        #  is a step tens of times its IMMEDIATE neighbour, so that is what is
        #  measured.
        if len(dew) >= 4:
            steps = [abs(dew[i][1] - dew[i-1][1]) for i in range(1, len(dew))]
            worst, at = 0.0, 0
            for i in range(1, len(steps)):
                prev = max(steps[i-1], 1.0e-9)
                if steps[i] / prev > worst:
                    worst, at = steps[i] / prev, i
            if worst > 10.0:
                fails.append(
                    f"{label}: a drawn dew step is {worst:.1f}x its immediate"
                    f" predecessor ({steps[at]:.3f} K after"
                    f" {steps[at-1]:.3f} K) -- a jump, not a curve")
            else:
                notes.append(f"{label} dew steps within 10x their neighbour"
                             f" (worst {worst:.1f}x)")

    # ---- (c)(d)(e)(f) the announcements ---------------------------------
    rc, gas = run(GAS)
    rc2, jump = run(JUMP)

    #  (d) EX-01: a late start is reported as one, with every pressure tried
    #  below it, and is not called "never started"; an empty branch is.
    bub1 = curves(GAS).get("bubble", [])
    if not bub1:
        fails.append("envelope01's bubble branch is empty: since EX-01 the march"
                     " keeps trying past failures and its feed has bubble"
                     " points from about 46 bar")
    if "never started" in gas:
        fails.append("envelope01's bubble branch has points and is still"
                     " reported as never started (EX-01)")
    if ("bubble branch produced no point at the" not in gas
            or "first converged at" not in gas
            or "pressures tried below the first point" not in gas):
        fails.append("envelope01's late bubble start is not reported with the"
                     " pressures tried below its first point (EX-01)")
    import shutil
    import tempfile
    with tempfile.TemporaryDirectory(prefix="choupo-envstart-") as td:
        probe = Path(td) / "envelope01_probe"
        case_records.copytree(GAS, probe)
        pd = probe / "system" / "propsDict"
        txt = pd.read_text()
        pd.write_text(txt.replace("to 60 bar", "to 40 bar"))
        rcp, outp = run(probe)
        bubp = curves(probe).get("bubble", [])
    if "to 60 bar" not in txt:
        fails.append("the probe could not narrow envelope01's range (its"
                     " propsDict no longer says `to 60 bar`)")
    elif rcp != 0 or bubp or "never started" not in outp:
        fails.append("envelope01's feed on 1-40 bar (no bubble point"
                     " converges there) is not reported as never started"
                     " (exit %d, %d bubble points)" % (rcp, len(bubp)))
    else:
        notes.append("a late start is reported with its failed pressures, and"
                     " an empty branch as never started")

    #  envelope02 (C239, 2026-11-08; C245 slice 4, 2026-11-08; CL-01,
    #  2026-11-16): with the liquid reference CONTINUOUS in T the branches
    #  cross propane's Tc instead of stopping below it.  Until C245 the bubble
    #  branch "reached the top of the requested range" on the TRIVIAL side
    #  above 28 bar (the cubic handed the vapour the LIQUID root, unflagged:
    #  a straight 0.42 K/bar plateau).  C245's flagged pseudo-root let it run
    #  to 40 bar, but a pseudo-root is an extrapolation, not a vapour: CL-01
    #  ENDS the bubble branch at the first point whose incipient vapour has no
    #  vapour root (36 points, stopped at 37 bar), reported as that.  What
    #  this arm holds: the bubble branch ends at 37 bar by the pseudo-root
    #  report (not a root jump), its slope never collapses by more than 3x
    #  between consecutive steps (the trivial plateau put back makes it
    #  5.7x), and the dew branch still reaches 40 bar, unstopped.
    cs2 = curves(JUMP)
    bub2, dew2 = cs2.get("bubble", []), cs2.get("dew", [])
    slopes = [(bub2[i][1] - bub2[i-1][1]) / ((bub2[i][0] - bub2[i-1][0]) / 1e5)
              for i in range(1, len(bub2))]
    collapse = max((slopes[i-1] / slopes[i] for i in range(1, len(slopes))
                    if slopes[i] > 0.0), default=0.0)
    if not bub2 or not (35.0e5 < bub2[-1][0] < 37.0e5 - 1.0):
        fails.append("envelope02's bubble branch ends at %.1f bar; it must end"
                     " at 36 bar, one step before the vapour root is lost"
                     " (CL-01)" % (bub2[-1][0] / 1e5 if bub2 else 0.0))
    if "bubble branch stopped at 37.000 bar because the incipient vapour has NO"\
            " vapour root" not in jump:
        fails.append("envelope02's bubble stop is not reported as the loss of"
                     " the vapour root (CL-01)")
    if not dew2 or dew2[-1][0] < 40.0e5 - 1.0:
        fails.append("envelope02's dew branch ends below the top of the range"
                     " (last point %.1f bar)" % (dew2[-1][0] / 1e5 if dew2 else 0.0))
    if "dew branch stopped" in jump:
        fails.append("envelope02's dew branch is reported as STOPPED; it"
                     " reaches the top of the requested range")
    if collapse > 3.0:
        fails.append("envelope02's bubble slope collapses %.1fx between two"
                     " steps -- the incipient vapour has been handed the"
                     " liquid root (a trivial plateau), not a curve" % collapse)
    if not fails or all("envelope02" not in f for f in fails):
        notes.append("envelope02's branches cross propane's Tc; the dew one"
                     " reaches 40 bar and the bubble one ends at 37 bar on the"
                     " lost vapour root, with no trivial plateau (worst slope"
                     " collapse %.1fx)" % collapse)

    # ---- (e) both directions -------------------------------------------
    if "CRICONDENTHERM" not in gas:
        fails.append("envelope01's dew branch has an interior temperature"
                     " maximum and no cricondentherm is reported -- a detector"
                     " that never fires pins nothing")
    elif "BRACKETED" not in gas:
        fails.append("the cricondentherm is reported without saying it is a"
                     " BRACKETED maximum of the traced points; a reader takes"
                     " a refined extremum from it")
    else:
        notes.append("envelope01's interior maximum is reported, as bracketed")

    if "CRICONDENTHERM" in jump:
        fails.append("envelope02 reports a cricondentherm.  Its highest kept"
                     " dew point is the ENDPOINT left by the stopped branch,"
                     " not an interior maximum -- this is exactly the false"
                     " 371.492 K the first version published")
    else:
        notes.append("envelope02 claims no cricondentherm from a branch endpoint")

    if "Michelsen" not in gas or "not a tolerance" not in gas \
            or "phi-phi" not in gas or "does NOT close the nose" not in gas:
        fails.append("the unclosed nose of the marched envelope is not named with the algorithm that"
                     " would close it and the statement that it is a different"
                     " algorithm -- otherwise a reader tries to tune it -- and"
                     " with where that algorithm runs (a phi-phi package)")
    elif "TRACED BY CONTINUATION" in gas or '"closed"' in gas:
        fails.append("envelope01 (gamma-phi: two models, no critical point"
                     " between them) is reported as TRACED; only a phi-phi"
                     " package has an envelope that closes")
    else:
        notes.append("the marched envelope's unclosed nose names Michelsen"
                     " (1980) and the phi-phi package on which it runs")

    # ---- (h) the PR slope is PR78's, recomputed from the printed omega --
    #  The K-values both witnesses draw come from Choupo's PR, and since
    #  2026-10-21 (DEV.md 4c C123) that PR IS PR78: the 1976 polynomial up to
    #  omega = 0.491 and the Robinson & Peng (1978) cubic above it.  Every
    #  component of the two witnesses sits below the break, so no envelope
    #  can see which branch the engine took -- which is exactly why this arm
    #  runs a PROBE with a component above it (methanol, omega 0.565), reads
    #  the omega the engine PRINTS, recomputes both slopes from it here, and
    #  fails if the engine returned the 1976 value.  A source arm beside it
    #  holds the coefficients and the break: an output arm alone would pass
    #  a branch whose constant drifted to 0.49 on a component at 0.565.
    pr_src = (ROOT / "src" / "thermo" / "equationOfState" / "PR.cpp").read_text()
    for needle in ("0.379642", "1.48503", "0.164423", "0.016666", "PR78_BREAK = 0.491"):
        if needle not in pr_src:
            fails.append(f"PR.cpp no longer carries the PR78 slope constant"
                         f" '{needle}' (Robinson & Peng 1978, as PPR78 2010"
                         f" Eq. 2 prints it) -- the model is PR78 by ruling,"
                         f" not an option")
    import tempfile
    with tempfile.TemporaryDirectory(prefix="choupo-pr78-") as td:
        probe = Path(td) / "pr78probe"
        (probe / "system").mkdir(parents=True)
        (probe / "constant").mkdir()
        (probe / "system" / "controlDict").write_text(
            "application choupoProps;\ndescription \"PR78 probe\";\nverbosity 3;\n")
        (probe / "constant" / "thermoPhysPropDict").write_text(
            "recordType thermophysicalPropertySystem;\nschemaVersion 1;\n"
            "components ( methanol water );\n"
            "equilibrium\n{\n    formulation gammaPhi;\n"
            "    liquid { activityModel ideal; standardState pureLiquid; }\n"
            "    vapour { fugacityModel PengRobinson; }\n}\n")
        (probe / "system" / "propsDict").write_text(
            "operations\n(\n    {\n        name pt;\n        type propertyPoint;\n"
            "        state { T 400 K;  P 10 bar;  composition { methanol 0.5;  water 0.5; } }\n"
            "        properties ( Z );\n    }\n);\n")
        rc, out = run(probe)
        m = re.search(r"\[PR78\] methanol omega = ([0-9.]+) > 0\.491: the 1978"
                      r" branch applies, m = ([0-9.]+) \(the 1976 polynomial would"
                      r" give ([0-9.]+)\)", out)
        if rc != 0:
            fails.append(f"the PR78 probe (methanol + water on a PengRobinson"
                         f" vapour) did not run (exit {rc}): {out[-400:]}")
        elif not m:
            fails.append("the PR78 probe ran and the engine did not announce"
                         " methanol (omega 0.565 > 0.491) with the slope it"
                         " received -- a component on the 1978 branch is"
                         " announced, by ruling")
        else:
            w = float(m.group(1)); m_print = float(m.group(2)); m76_print = float(m.group(3))
            m78 = 0.379642 + 1.48503 * w - 0.164423 * w**2 + 0.016666 * w**3
            m76 = 0.37464 + 1.54226 * w - 0.26992 * w**2
            if abs(m_print - m78) > 2e-5:
                fails.append(f"PR78 probe: the engine prints m = {m_print} for"
                             f" omega = {w}; the 1978 cubic gives {m78:.5f}"
                             + (" -- that is the 1976 polynomial"
                                if abs(m_print - m76) < 2e-5 else ""))
            elif abs(m76_print - m76) > 2e-5:
                fails.append(f"PR78 probe: the 1976 value printed beside the"
                             f" slope ({m76_print}) is not the 1976 polynomial"
                             f" at omega = {w} ({m76:.5f})")
            else:
                notes.append(f"PR78: methanol (omega {w}) gets the 1978 slope"
                             f" {m78:.5f}, recomputed here, not the 1976"
                             f" {m76:.5f}")

    eos_root_arms(fails, notes)
    # ---- (k) phi-phi dew and bubble points iterate the incipient phase ----
    #  EX-05: a phiPhi package carries an `ideal` activity PLACEHOLDER; read
    #  as "ideal liquid" it made ONE outer pass at x = y and returned 209.6 K
    #  at 5 bar and 220.1 K at 10 bar (independent: 235.8, 249.5), failing at
    #  1, 20 and 40 bar.  Held to the independent values within 0.1 K.
    rc5, out5 = run(PHIPHI)
    if rc5 != 0:
        fails.append(f"envelope05 (phi-phi) did not run (exit {rc5})")
    else:
        for (curve, bar), (op, key) in PHIPHI_AT.items():
            want = (PHIPHI_DEW_K if curve == "dew" else PHIPHI_BUBBLE_K)[bar]
            got = diagnostics(out5, op).get(key)
            if got is None:
                fails.append(f"envelope05: no {curve} point at {bar} bar"
                             f" (op {op} publishes no {key}; EX-05)")
            elif abs(got - want) > 0.02:
                fails.append(
                    f"envelope05: {curve} point at {bar} bar is"
                    f" {got:.3f} K, the independent Peng-Robinson"
                    f" value is {want:.2f} K (> 0.02 K): a phi-phi"
                    " incipient phase is not being iterated (EX-05)")
        if not any(f.startswith("envelope05") for f in fails):
            notes.append("phi-phi dew points at 1/5/10/20/40 bar and bubble"
                         " points at 2/30/50/60 bar, read off the traced line,"
                         " agree with an independent Peng-Robinson calculation"
                         " to 0.02 K")

        # ---- (o) the traced envelope closes through its critical point ----
        d5 = diagnostics(out5, "envelope")
        c5 = curves(PHIPHI)
        o_fails = []
        if d5.get("closed") != 1.0 or "TRACED BY CONTINUATION" not in out5:
            o_fails.append("envelope05 (phi-phi) is not traced to a CLOSED"
                           " envelope (diagnostic `closed` is not 1): on one"
                           " equation of state the line must pass the critical"
                           " point and come back to the starting pressure")
        def held(name, got, want, tol, unit):
            if got is None:
                o_fails.append(f"envelope05 does not publish {name}")
            elif abs(got - want) > tol:
                o_fails.append(f"envelope05: {name} is {got:.4f} {unit}; the"
                               f" independent Peng-Robinson value is {want:.4f}"
                               f" {unit} (tolerance {tol})")
        held("critical_T_K", d5.get("critical_T_K"), PHIPHI_CRITICAL[0], 0.02, "K")
        held("critical_P_bar", d5.get("critical_P_bar"), PHIPHI_CRITICAL[1], 0.02, "bar")
        held("cricondenbar_bar", d5.get("cricondenbar_bar"), PHIPHI_CRICONDENBAR[0], 0.005, "bar")
        held("cricondenbar_T_K", d5.get("cricondenbar_T_K"), PHIPHI_CRICONDENBAR[1], 0.1, "K")
        held("cricondentherm_K", d5.get("cricondentherm_K"), PHIPHI_CRICONDENTHERM[0], 0.005, "K")
        held("cricondentherm_P_bar", d5.get("cricondentherm_P_bar"), PHIPHI_CRICONDENTHERM[1], 0.1, "bar")
        r92 = diagnostics(out5, "retrograde92")
        held("the upper dew point at 92 bar", r92.get("dew_last_K"), PHIPHI_RETROGRADE_92[0], 0.02, "K")
        held("the retrograde dew point at 92 bar", r92.get("dew_last_second_K"), PHIPHI_RETROGRADE_92[1], 0.02, "K")
        if "bubble_last_K" in r92:
            o_fails.append("envelope05 reports a BUBBLE point at 92 bar, above"
                           " the critical pressure of a feed whose critical"
                           " point lies on the cold side of its cricondenbar:"
                           " both points there are dew points")
        #  the drawing against the published maxima, recomputed from the CSV
        drawn = c5.get("bubble", []) + c5.get("dew", [])
        if len(c5.get("critical", [])) != 1 or len(c5.get("cricondenbar", [])) != 1 \
                or len(c5.get("cricondentherm", [])) != 1:
            o_fails.append("envelope05's CSV does not carry exactly one row each"
                           " for `critical`, `cricondenbar` and `cricondentherm`")
        elif drawn and "cricondenbar_bar" in d5 and "cricondentherm_K" in d5:
            Pmax = max(P for P, _ in drawn) / 1e5
            Tmax = max(T for _, T in drawn)
            if Pmax > d5["cricondenbar_bar"] + 1e-3:
                o_fails.append(f"envelope05 draws a point at {Pmax:.3f} bar, above"
                               f" its own cricondenbar {d5['cricondenbar_bar']:.3f} bar")
            if Tmax > d5["cricondentherm_K"] + 1e-3:
                o_fails.append(f"envelope05 draws a point at {Tmax:.3f} K, hotter"
                               f" than its own cricondentherm {d5['cricondentherm_K']:.3f} K")
            if Pmax < d5["critical_P_bar"]:
                o_fails.append("envelope05's drawn points stop below the critical"
                               " pressure: the line is not drawn through it")
            #  the two branches meet AT the critical row: the last bubble
            #  point and the first dew point straddle it
            Tc5 = c5["critical"][0][1]
            Tb, Td = c5["bubble"][-1][1], c5["dew"][0][1]
            if not (min(Tb, Td) - 1e-6 <= Tc5 <= max(Tb, Td) + 1e-6) or abs(Tb - Td) > 2.0:
                o_fails.append(f"envelope05: the critical row ({Tc5:.3f} K) does"
                               f" not lie between the end of the bubble branch"
                               f" ({Tb:.3f} K) and the start of the dew branch"
                               f" ({Td:.3f} K), within 2 K of each other")
        n_drawn = d5.get("bubble_points", 0) + d5.get("dew_points", 0)
        if d5.get("certified_points") != n_drawn or "refused_points" in d5:
            o_fails.append(f"envelope05: {d5.get('certified_points')} of"
                           f" {n_drawn:.0f} drawn points carry the stability"
                           " certificate; every drawn point must")
        fails.extend(o_fails)
        if not o_fails:
            notes.append("envelope05 is traced closed through its critical"
                         " point (%.3f K, %.3f bar), cricondenbar %.3f bar,"
                         " cricondentherm %.3f K and the retrograde pair at 92"
                         " bar, each at its independent Peng-Robinson value;"
                         " %d drawn points, all certified"
                         % (d5["critical_T_K"], d5["critical_P_bar"],
                            d5["cricondenbar_bar"], d5["cricondentherm_K"], n_drawn))


    # ---- (l) the units' phi-phi points: pure fluids, an azeotrope, the
    #  near-critical refusal, the brackets, the Wilson seed (DP-01..04) -----
    import tempfile as _tf
    LEAN = [("CH4", 80), ("ethane", 10), ("propane", 7), ("nButane", 3)]
    with _tf.TemporaryDirectory(prefix="choupo-dewunit-") as td:
        def want(name, utype, pbar, flows, T, conv, kij=None, tol=0.01):
            rc, got, cw, out = unit_point(td, name, utype, pbar, flows, kij)
            if got is None or cw is None:
                fails.append(f"(l) {name}: the {utype} unit printed no result"
                             f" (exit {rc})")
                return
            if (cw == "yes") != conv:
                fails.append(f"(l) {name}: Converged = {cw}, expected"
                             f" {'yes' if conv else 'NO'} (T = {got:.4f} K,"
                             f" exit {rc})")
            elif conv and abs(got - T) > tol:
                fails.append(f"(l) {name}: T = {got:.4f} K, the independent"
                             f" Peng-Robinson value is {T:.4f} K")
        # DP-01: a pure fluid below its critical point and an azeotrope are
        # genuine dew points although x = y; one-root states are not.
        want("pure_propane_10", "dewT", 10, [("propane", 100)], 300.0733, True)
        want("pure_butane_5", "dewT", 5, [("nButane", 100)], 323.5036, True)
        want("azeo_co2_ethane_20", "dewT", 20,
             [("CO2", 66.18868905), ("ethane", 33.81131095)], 247.6830, True,
             kij=0.13)
        want("azeo_co2_ethane_20_bub", "bubbleT", 20,
             [("CO2", 66.18868905), ("ethane", 33.81131095)], 247.6830, True,
             kij=0.13)
        #  Pure CH4 at 20 bar is BELOW its critical pressure: its dew point is
        #  Tsat = 165.6442 K (independent PR).  The 200.0000 K "answer" of the
        #  one-root plateau (the old unit bracket) must never come back; above
        #  Pc (60 bar) the cubic has one root and no dew point exists.
        want("pure_ch4_20", "dewT", 20, [("CH4", 100)], 165.6442, True)
        want("pure_ch4_60_supercritical", "dewT", 60, [("CH4", 100)], 0.0,
             False)
        # DP-02 (C682 S2): a near-critical bubble point the search loses is
        #  no longer left unconverged: it is located on the traced phase
        #  envelope of the feed.  The engine's plateau at 234.03 K (82 bar)
        #  was once published as converged; the independent Peng-Robinson
        #  values are 235.2549 K at 82 bar and 237.5184 K at 84 bar (same
        #  incipient vapour to six decimals), both within the tolerance now.
        want("bub_mix82", "bubbleT", 82, LEAN, 235.2549, True)
        want("bub_mix84", "bubbleT", 84, LEAN, 237.5184, True)
        #  A genuine refusal stays a refusal, named: 95 bar is above this
        #  feed's cricondenbar (94.481 bar), where no saturation point exists
        #  at any temperature; the envelope is traced and quoted.
        rc, got, cw, out = unit_point(td, "bub_mix95", "bubbleT", 95, LEAN)
        if cw != "NO" or "[bubbleT] NOT converged:" not in out \
                or "cricondenbar" not in out:
            fails.append("(l) bub_mix95: a pressure above the feed's"
                         " cricondenbar (94.481 bar) has no bubble point and"
                         " must be reported NOT converged, quoting the"
                         f" cricondenbar (Converged = {cw}, T = {got})")
        # the same point where it IS resolved
        want("bub_mix50", "bubbleT", 50, LEAN, 205.652, True, tol=0.05)
        # DP-03: ONE lower bracket, the unit included: both below 200 K.
        want("bub_mix30", "bubbleT", 30, LEAN, 185.427, True, tol=0.05)
        want("dew_lean20", "dewT", 20, [("CH4", 99), ("ethane", 1)], 170.891,
             True, tol=0.05)
        # DP-04: Wilson's seed (a Raoult seed lands on the trivial plateau)
        want("dew_mix20", "dewT", 20, LEAN, 263.614, True, tol=0.05)
        want("dew_mix5", "dewT", 5, LEAN, 235.818, True, tol=0.05)
    if not any(f.startswith("(l)") for f in fails):
        notes.append("the units' phi-phi points: pure propane/butane dew and"
                     " the CO2/ethane azeotrope converge at their independent"
                     " values, pure CH4 at 20 bar and the 95-bar bubble point"
                     " (above the cricondenbar) are refused naming the physics,"
                     " 82 and 84 bar are located on the traced envelope, and"
                     " both brackets"
                     " reach below 200 K")


    # ---- (m) the liquid-stability probe refuses on a one-liquid package --
    #  `liquid_stable` decides by a liquid-liquid flash, which needs two
    #  liquid phases in the package.  On a gammaPhi package (one liquid by
    #  design) the flash's refusal used to be caught and returned as 1,
    #  "one stable liquid", for water + benzene on UNIFAC -- the same model
    #  that splits on gammaGamma (envelope04).  Both halves are held: the
    #  gammaPhi package REFUSES by name, the gammaGamma one answers 0.
    import tempfile
    probe_op = ("operations\n(\n    { name probe; type propertyPoint;"
                " state { T 300 K; P 1 bar; composition { water 0.5;"
                " benzene 0.5; } } properties ( liquid_stable ); }\n);\n")
    pkgs = {
        "gammaPhi": "equilibrium\n{\n    formulation gammaPhi;\n"
                    "    liquid { activityModel { model UNIFAC; }"
                    " standardState pureLiquid; }\n"
                    "    vapour { fugacityModel PengRobinson; }\n}\n",
        "gammaGamma": "equilibrium\n{\n    formulation gammaGamma;\n"
                      "    liquidPhases\n    (\n"
                      "        { name liquid1; activityModel { model UNIFAC; } }\n"
                      "        { name liquid2; activityModel { model UNIFAC; } }\n"
                      "    );\n    vapour { fugacityModel PengRobinson; }\n}\n",
    }
    with tempfile.TemporaryDirectory() as td:
        for form, block in pkgs.items():
            d = Path(td) / form
            _write_case(d, ["water", "benzene"], block)
            (d / "system" / "propsDict").write_text(probe_op)
            rc, out = run(d)
            got = re.search(r'"liquid_stable":\s*([-0-9.eE+]+)', out)
            if form == "gammaPhi":
                if rc == 0 or got:
                    fails.append("(m) liquid_stable on a gammaPhi package (one"
                                 " liquid) answered " + (got.group(1) if got
                                 else "nothing") + " with exit %d; it must"
                                 " REFUSE, because its liquid-liquid flash"
                                 " needs two liquid phases" % rc)
                elif "liquid_stable" not in out or "gammaGamma" not in out:
                    fails.append("(m) the gammaPhi refusal does not name the"
                                 " probe and the remedy (formulation"
                                 " gammaGamma)")
            else:
                if rc != 0 or not got or float(got.group(1)) != 0.0:
                    fails.append("(m) liquid_stable on the gammaGamma UNIFAC"
                                 " package must answer 0 (two liquids) for"
                                 " equimolar water + benzene at 1 bar; got "
                                 + (got.group(1) if got else "no value")
                                 + " with exit %d" % rc)
    #  (m2) CL-04: a gammaGamma package whose two liquids have DIFFERENT
    #  activity surfaces (UNIFAC and ideal) makes the LL flash refuse; the
    #  probe used to catch that and answer 1 at exit 0.  It must refuse.
    with tempfile.TemporaryDirectory() as td:
        d = Path(td) / "mixedSurfaces"
        _write_case(d, ["water", "benzene"],
                    "equilibrium\n{\n    formulation gammaGamma;\n"
                    "    liquidPhases\n    (\n"
                    "        { name liquid1; activityModel { model UNIFAC; } }\n"
                    "        { name liquid2; activityModel { model ideal; } }\n"
                    "    );\n    vapour { fugacityModel idealGas; }\n}\n")
        (d / "system" / "propsDict").write_text(probe_op)
        rc, out = run(d)
        got = re.search(r'"liquid_stable":\s*([-0-9.eE+]+)', out)
        if rc == 0 or got:
            fails.append("(m) liquid_stable on a gammaGamma package whose two"
                         " liquids have DIFFERENT activity surfaces answered "
                         + (got.group(1) if got else "nothing") + " with exit"
                         " %d; the LL flash refused and the probe must refuse"
                         " too, never answer 'stable' (CL-04)" % rc)
        elif "the LL flash refused" not in out:
            fails.append("(m) the mixed-surface refusal does not say that the"
                         " LL flash refused")
    if not any(f.startswith("(m)") for f in fails):
        notes.append("the liquid-stability probe refuses by name on a"
                     " one-liquid gammaPhi package and answers 0 (two"
                     " liquids) for water + benzene on gammaGamma UNIFAC")


    if fails:
        print("check_phase_envelope: FAILED")
        for f in fails:
            print("  -", f)
        return 1

    print("check_phase_envelope: OK -- " + "; ".join(notes) + "."
          "  NOT COVERED: no number in either witness is checked against a"
          " MEASURED envelope (the feeds are plausible, not sampled, and the"
          " envelope01/02 K-values are Peng-Robinson over an ideal liquid;"
          " envelope05 is held to an independent calculation, not a"
          " measurement) -- envelope01-03 are"
          " STRUCTURAL witnesses for what the op reports and refuses to"
          " report.  On a marched (gamma-phi) envelope the nose is not drawn"
          " and no critical point exists to locate.  The continuity thresholds are sized for the"
          " discontinuous kind of root jump; one inside the noise of the"
          " branch's own steps would pass unseen.  THE ROOT-JUMP REPORT IS"
          " UNWITNESSED AGAIN since C245: envelope02's dew branch, which it"
          " ended at 36 bar from C239, now runs to 40 bar on the pseudo-root,"
          " with a 1.1 K DIP between 35 and 36 bar that no arm here explains"
          " (a retrograde turn or a residual root swap; not decided).  The"
          " cubic's"
          " root polish (C245) is UNWITNESSED: the roots these arms read are"
          " already at round-off without it.  Sabotage by hand (C245): the"
          " vapour handed the liquid root past its spinodal FAILS (i) and the"
          " envelope02 slope arm; PR without hasLiquidRoot FAILS (j).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
