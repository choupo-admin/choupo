#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: a VLLE flash that finds two LIQUIDS publishes two liquids.

    bin/curate/check_vlle_fallback.py

WHY THIS EXISTS (DEV.md section 5, entry dated 2026-10-05).  A `phaseSet
VLLE` isothermalFlash always emits three ports (vapour, liquid alpha, liquid
beta).  When its Gibbs minimisation finds the vapour fraction below 1 %, the
solver demotes the answer to a liquid-liquid split -- and the unit then
decided WHICH two-phase fallback it held by searching the regime's
human-readable string for "VL".  The LL fallback's own string reads
"two-phase liquid (LL, VLLE attempt found V beta ~ 0)": "VLLE" contains "VL".
So the beta LIQUID left on the VAPOUR port with vf = 1, the second liquid
port carried zero, and the energy report booked a latent heat that never
happened (498.03 kW on a 100 kmol/h ethanol + cyclohexane decanter).  Nothing
refused it; no corpus case reached it, because the only `phaseSet VLLE` case
(vlle03) solves three phases.

THE RULE: a string meant for a human is not a channel the engine parses.  The
flash solution carries its KIND as a typed field (`FlashSolution::
liquidLiquid`), set at the two sites that produce a liquid-liquid split, and
every reader that must tell a second liquid from a vapour reads it.

WHAT THIS CHECKS:
  (a) BEHAVIOUR, on a fresh run of the witness
      tutorials/steady/flash/vlle04_two_liquids_decanter (a COPY, in a
      temporary directory): the `vapour` port carries ZERO flow; `liquidAlpha`
      and `liquidBeta` both carry flow, and both with vf = 0; the two liquid
      ports conserve the feed.
  (b) THE LL VOCABULARY: the unit publishes `betaFraction` and NOT
      `V_over_F`, no `K_<component>` ratio and no `Q_kW` -- the same posture
      as a `phaseSet LL` flash (an LL split priced without an
      excess-of-mixing route has no conclusive duty).
  (c) THE FIRST LAW: the plant boundary residual (`globalEnergyBoundary.
      residual_kW`) is within 0.05 kW of zero -- the phantom latent heat is
      gone (498.03 kW before; the band is argued beside TOL_KW below).
  (d) SOURCE: IsothermalFlash.cpp parses `regime` for nothing (no
      `regime.find(` outside comments), sets `liquidLiquid = true` at BOTH
      liquid-liquid sites, and the three propertyOps readers that used to
      search for "two-phase liquid" read the field instead.
  (e) THE THREE-PHASE ANSWER (DEV.md section 5, the same entry, closed
      2026-10-05), on fresh runs of a COPY of
      tutorials/steady/flash/vlle03_audit_artificial:
      (e1) the three port flows sum to the feed; F_vapor, F_alpha and
           F_beta each EQUAL their port (vapor, liquidA, liquidB); the
           published V_over_F is the VAPOUR port's share of the feed; no
           bare `K_<component>` is published (a three-phase answer names
           the pair: K_vapor_alpha_<i>, K_vapor_beta_<i>); a duty is
           published.  Before: F_alpha = F(1 - beta_alpha) = 0.01647
           against a liquidA port of 0.01131, F_beta = the alpha flow,
           V_over_F = beta_alpha = 0.4071, and K_<i> = x_beta/x_alpha.
      (e2) THE DUTY IS THE REPORT'S: a FIXTURE copy of vlle03 whose three
           synthetic components gain a `standardThermochemistry` block (the
           shipped case has none, so its energy report is UNAVAILABLE and
           cannot be compared with anything; the fixture's datum is
           invented and only differences of it are read) must leave the
           unit's `energyClosures` row with |remaining_kW| <= 1e-4 kW.
           Before: the unit priced its beta LIQUID as a vapour and left the
           real vapour out -- Q = 2.149 kW against the report's dH =
           186.482 kW on that fixture.
      (e3) THE FEED MEANS ITS THREE-PHASE EQUILIBRIUM (DEV.md C35 item 4,
           2026-10-05), on the same fixture: its feed sits at the drum's own
           T and P, so the decanter's duty is |Q_kW| <= 1e-4 kW, the plant
           first law closes to 1e-4 kW, and the feed's published vf equals
           the unit's beta_vapor -- the unit, the energy report and the
           stream table resolve the unpinned feed with ONE search (the
           unit's, `IsothermalFlash::inletEquilibriumOptions`, reached by the
           report through `ProcessStream::equilibriumConsumer`).  Before:
           the report resolved it vapour-liquid (one liquid, vf 0) and the
           unit priced its feed the report's way -- Q = 186.48 kW, the
           vapour's latent heat charged to an identity operation, which
           (e2) could not see because unit and report agreed on it.
  (f) A PRODUCED FEED KEEPS ITS PRODUCER'S ANSWER (DEV.md C37 item 4,
      2026-10-05), on a fresh run of a COPY of the witness
      tutorials/steady/flash/vlle05_produced_feed: a heater (`preheater`,
      Q = 50 kW) produces the VLLE decanter's feed, solving and pricing it
      itself (343.46 K, vf 0.1286 with its two liquids since C1013; before,
      with one liquid, 352.33 K and vf 0.0089).  The consumer's
      three-phase search may re-read a stream only when it MEANS it -- an
      authored inlet, or one a three-phase search published
      (`flashState::consumerSearchApplies`).
      (f1) OUTPUT: the preheater's and the decanter's `energyClosures` rows
           and the plant first law each within TOL_UNIT_KW.  Before: the
           report read `heated` with the decanter's search, the preheater's
           row left 193.92 kW unattributed and the plant missed by
           -193.92 kW, at exit 0.
      (f2) SOURCE: `consumerSearchApplies` is DEFINED once (StreamEquilib-
           rium.H, three overloads, one rule), the flowsheet's stamp and the
           decanter's feed pricing both CALL it, and the three VLLE ports
           set `fromThreePhaseSearch = true` (comments stripped).

  (g) AN ABSENT COMPONENT IS NOT AN INFEASIBLE SEARCH (DEV.md 4c C173, the
      external audit's claim 1).  A copy of vlle03 with z = (0.5, 0.5, 0):
      the three-phase simplex required every component positive in every
      phase, so every start returned the penalty and the block published
      "single liquid", converged, at exit 0 -- while the LL flash of the
      same feed splits it (0.99889 / 0.00110).  The search now runs on the
      PRESENT components: the run must exit 0 with BOTH liquid ports
      carrying flow, alpha's compA within 1e-3 of 0.99889.
  (h) A TRACE COMPONENT (z_C = 1e-8): the canonical starts keep every
      composition above 1e-4, so no start is admissible; a minimisation
      that finds nothing below the feed may no longer CONCLUDE one liquid --
      the TPD and the incipient-vapour test decide, and when only the TPD
      fires the LL branch solves the split, ANNOUNCED.  The run must exit 0
      with two liquid ports, and say "[flash] VLLE: the three-phase search
      found nothing".
  (i) A FEED THAT IS ONE STABLE LIQUID stays one converged liquid (z_A =
      0.99998): exit 0, the regime names the stability verdict, and the
      beta port is empty -- the negative that keeps (g) and (h) honest.
  (j) TWO LIQUID SURFACES, AND A LIQUID-ONLY `auto` (claim 6), on copies of
      vlle01_waterButanol (320 K, 1.013 bar):
      (j1) the two liquidPhases declaring DIFFERENT activity models (ideal
           and NRTL, a_ij = a_ji = -2, alpha 0.2), phaseSet LL, water/
           nButanol 50/50: refused by name ("DIFFERENT activity surfaces").
           Before: "single liquid", converged, on whichever surface was
           listed first (Gmix/RT ideal -0.6931, NRTL -1.8905).
      (j2) phaseSet auto, a liquid-only package, feed 99.9/0.1 (stable as
           one liquid): exit 0, one liquid.  Before: auto -> VL, then Kvec
           refused the package ("declares NO vapour phase"), exit 2.

  (k) A PHASE THE SEARCH CANNOT JUSTIFY IS DROPPED BY RE-SOLVING (DEV.md 4c
      C467 slices 3-4; the external review's R-008 and R-009).  The real
      defect: the VLLE block took the Nelder-Mead minimiser's "converged" as
      an equilibrium certificate and published a state nobody had re-solved.
      (k1) R-008, on a fresh run of a COPY of the witness vlle04 (ethanol +
           cyclohexane, vapour below 1 %): the vapour was dropped and the
           liquid fractions RENORMALISED with the three-phase compositions
           kept, so ethanol was off the balance by 3.6271e-6 of F on this witness (6.9997e-5 at z = 0.3; the plant
           report's closure read 100.0004 %).  Each component's feed flow
           must equal the sum of the three ports' within 1e-9 of F.
      (k2) R-009, on a FIXTURE copy of vlle03 reduced to the IDEAL binary
           compB + compC (tau = 0, 0.5 bar, 350 K, z = 40/60): a Gibbs
           surface that is strictly convex has no second liquid, yet the
           search published V + two copies of one liquid (x_B 0.909205 and
           0.909119, 10.86 and 27.09 kmol/h).  Exactly ONE liquid port may
           carry flow, and the three ports must sum to the feed.
      (k4) S1-a of the review: when the LL re-solve is REFUTED by the vapour
           test, the old fallback published the untruncated search state as
           "converged" although it is not an equilibrium.  Fixture: vlle03's
           components with the symmetric NRTL ternary of ternary01 (350 K, 1
           bar), z = (0.571, 0.143, 0.286).  The exact three-phase triangle
           (solved independently by the reviewer) is y = (0.0393, 0.0393,
           0.9214), x_alpha = (0.7898, 0.0110, 0.1992), beta_V = 0.120; the
           old code printed "three-phase ... Converged: yes" with beta_V =
           1e-4 (the box floor), liquids 33 % above their bubble point and
           x_C 0.286.  The run must either publish beta_V within 5 % of 0.1202
           with both liquids' x_C within 0.01 of 0.1992, or REFUSE
           (`Converged: no`); never "converged" at the floor.
      (k5) S2-a: a vapour drop whose LL re-solve returns ONE liquid must still
           pass the bubble test at z.  The ideal-binary fixture of (k2) at
           3.02 bar (bubble point 3.0266 bar) was published as a single
           liquid, true V/F 0.34 %; it must publish a vapour of 0.1 to 1.0
           kmol/h.
      (k3) THE POSITIVE CONTROL: vlle03 unchanged must still publish THREE
           phases, its two liquids differing in x_A by more than 0.5 -- the
           repair must not switch the multiphase search off.

  (l) A SECOND LIQUID THAT IS 3.6e-5 OF THE FEED IS SOLVED, NOT REFUSED
      (C553 b), on a fresh run of a COPY of the witness
      tutorials/steady/flash/vlle09_ll_organic_binodal_witness (water /
      ethanol / benzene .0054/.02/.9746, phaseSet LL, just inside the organic
      side of the binodal), the copy pinned to `model gibbsMinimisation;`
      because the LL default became `tpdNewton` (C550 S3c) and the arm
      exists for the minimisation machine's incipient-phase route.  The equal-activity Newton takes one liquid from
      the mass balance, and that liquid is divided by its own fraction of the
      feed: with the MINOR liquid eliminated the Jacobian's condition number
      is 8.5e7, the forward-difference Newton stalls at 2e-11 and the run was
      refused ("no step reduces the residual"); with the major one eliminated
      it is 389 and the Newton ends in 2 iterations.  The run must exit 0,
      both liquid ports must carry flow, the water-rich fraction of the feed
      must equal 3.592357e-5 (an independent numpy Newton on the same three
      pairs) within 1e-4 relative, and the flash must say it came by the
      route from the incipient phase with an equal-activity residual below
      1e-12.

WHAT THIS DOES NOT CHECK.  Whether the split is RIGHT: the witness's NRTL
pair is Choupo's own case-local regression and predicts a second liquid its
own evidence does not show (that is why the witness can reach the fallback at
all); it is a STRUCTURAL witness.  The VL fallback (a VLLE search that finds
one liquid) has no corpus witness.  A VLLE port fed to a SECOND VLLE
unit (the one case where a produced stream means its consumer's search,
`fromThreePhaseSearch`): no witness; (f2) holds the ports' stamp by source
only.
The propertyOps VL / one-phase classification still reads the regime string
(PropertyScanTernary) and is not checked.

SABOTAGES (by hand, 2026-10-05; each restored with `git checkout` and
`make all`; results as MEASURED, not predicted):
  S1  restore the substring test at the VLLE fallback
      (`llFallback = sol.regime.find("VL") == std::string::npos`)
      -> (d) FAILS (`regime.find(` in source); (a) FAILS (vapour port
      F = 0.01339 kmol/s, liquidBeta 0, feed not conserved by the liquid
      ports); (c) FAILS at -498.039 kW, the defect reproduced to the kW.
      (b) does NOT fire: the KPI block reads the field, not the ports.
  S2  drop `sol.liquidLiquid = true;` at the VLLE LL fallback only
      -> (d) FAILS (1 site), (a) FAILS as S1, (b) FAILS (V_over_F, K ratios
      and a Q_kW of 0.0048 kW published for two liquids), (c) FAILS at
      -498.034 kW.
  S3  keep the ports right but decide the KPI block on `phaseSet` alone
      (`isLL = (opts.phaseSet == PhaseSet::LL)`)
      -> ONLY (b) FAILS (V_over_F, K ratios, Q_kW = -0.0038 kW) -- the arm
      exists because neither the ports nor the first law can see this.
  S4  restore PropertyScanBinary's `regime.find("two-phase liquid")`
      (source only; no witness runs that op) -> ONLY (d) FAILS, twice.
  S5  (arm (e), 2026-10-05) restore the two-phase blend for a three-phase
      answer on the datum route (`if (sol.threePhase || feedSol.threePhase)`
      -> `if (false)`) -> ONLY (e2) FAILS: Q = 0 kW against the report's
      186.48 kW (the feed's own VLLE resolution is mispriced the SAME way as
      the outlet, so the blend now reads an identity -- a different wrong
      number from the 2.149 kW before, caught by the same arm).
  S6  restore `F_alpha = F(1 - V_over_F)` in the VLLE KPI block
      -> ONLY (e1) FAILS: F_alpha 0.016470 against liquidA 0.011308 kmol/s.
  S7  publish the solution's alpha fraction as V_over_F again
      -> ONLY (e1) FAILS: V_over_F 0.40707 against a vapour share 0.18580.
  S8  (arm (e3), C35 item 4) the report ignores the consumer's search
      (`reporting::streamSplit` passes no recipe) -> (e2) and (e3) FAIL:
      14.152 kW unattributed and a -14.152 kW plant residual (the surface
      pass still carried vf 0.1858, which the VL report then read as a
      quality blend at z -- a different wrong number from the 186.48).
  S9  the flowsheet never stamps `equilibriumConsumer` -> (e2) and (e3)
      FAIL: 186.482 kW unattributed, plant residual -186.482 kW, feed vf 0
      against the unit's beta_vapor 0.18580 (the unit alone resolving its
      feed three-phase, the defect's mirror image).
  S10 (arm (f), C37 item 4) `consumerSearchApplies` answers true for every
      stream (the pre-C37 reading: every feed of a VLLE unit means its
      search) -> ONLY (f1) FAILS, twice: the preheater leaves 193.923 kW
      unattributed and the plant misses by -193.923 kW.  The decanter's row
      stays closed under the sabotage -- the unit and the report agree with
      each other on the wrong state, which is why the arm reads the
      PRODUCER's row.  (f2) passes: it reads the source, which still calls
      the rule.
  S11 (arm (k), C467) the re-solve removed (the VLLE block returns the
      truncated three-phase state again) -> (k1) FAILS on the component
      imbalance of 3.627e-06 of F (ethanol, vlle04), (k2) FAILS with two
      liquid ports carrying flow (10.86 and 27.09 kmol/h, x_B 0.909205 and
      0.909119), (k4) and (k5) FAIL as the arms above describe (measured
      on the first C467 commit, 2026-11-21).
  S12 (arm (l), C553 b) the polish solves for liquid alpha whatever its
      fraction (`minorIsBeta = false`, the elimination before C553) -> ONLY
      (l) FAILS: vlle09 exits 2, "no step reduces the residual (equal-activity
      residual max |ln a_alpha - ln a_beta| 2.112e-11 after 14 Newton
      iterations)".  Re-run by the self-test (check_gate_selftest,
      source/minor-liquid-eliminated).
"""
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import case_records  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
WITNESS = "tutorials/steady/flash/vlle04_two_liquids_decanter"
UNIT = "decanter01"
FLASH_SRC = ROOT / "src/unitOperations/flash/IsothermalFlash.cpp"
PROPS_READERS = [
    "src/propertyOps/PropertyScanBinary.cpp",
    "src/propertyOps/PropertyScanTernary.cpp",
    "src/propertyOps/PropertyEvaluator.cpp",
]
#  (c)'s band: the plant first-law residual of the witness.  Until C467 the
#  VLLE fallback renormalised a dropped vapour (a 3.6e-6 of F component
#  imbalance on vlle04, priced at -0.0125 kW); since C467 the dropped phase is
#  re-solved and every component closes (arm (k1), 1e-9 of F), so the band is
#  no longer sized to an imbalance.  The defect this gate exists for was
#  498.03 kW; 0.05 kW sits four orders of magnitude below it.  Since C35 item
#  4 (2026-10-05) the report resolves the witness's feed with the unit's own
#  VLLE search, so the feed is priced on the same two-liquid state the ports
#  carry and the residual reads 0.
TOL_KW = 5.0e-2
FLOW_EPS = 1.0e-12     # kmol/s
#  (e): the three-phase witness, its KPI -> port map, and the unit-arm band
#  `check_energy_closure` uses for a unit that publishes its own duty.
WITNESS3 = "tutorials/steady/flash/vlle03_audit_artificial"
PORTS3 = {"F_vapor": "vapor", "F_alpha": "liquidA", "F_beta": "liquidB"}
TOL_UNIT_KW = 1.0e-4
#  (f): a VLLE decanter fed by a HEATER's outlet (C37 item 4).
WITNESS5 = "tutorials/steady/flash/vlle05_produced_feed"
PRODUCER5 = "preheater"
#  (l): the LL flash whose second liquid is 3.6e-5 of the feed (C553 b), and
#  that fraction from an independent numpy Newton on the same NRTL pairs.
WITNESS9 = "tutorials/steady/flash/vlle09_ll_organic_binodal_witness"
MINOR9 = 3.592357e-5
ONE_HOME = ROOT / "src/unitOperations/flash/StreamEquilibrium.H"
FLOWSHEET_SRC = ROOT / "src/unitOperations/flowsheet/Flowsheet.cpp"


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"//[^\n]*", "", text)


def run(case: pathlib.Path):
    for junk in case.glob("log.*"):
        junk.unlink()
    r = subprocess.run([str(ROOT / "bin" / "runCase"), "-f", str(case)],
                       capture_output=True, text=True, timeout=900,
                       env={"CHOUPO_HOME": str(ROOT), "PATH": "/usr/bin:/bin"})
    log = case / "log.choupoSolve"
    return r.returncode, (log.read_text() if log.is_file() else "") + r.stdout + r.stderr


def result_json(log: str):
    """The machine-readable result block, between the engine's own markers."""
    m = re.search(r"<<<Choupo:result-begin>>>(.*?)<<<Choupo:result-end>>>",
                  log, flags=re.S)
    if not m:
        return None
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError:
        return None


def main() -> int:
    fail = []
    if not (ROOT / "choupoSolve").exists():
        print("check_vlle_fallback: FAILED -- no choupoSolve binary; run "
              "`make all` first (a check that cannot run must not pass)")
        return 1

    # (d) SOURCE ------------------------------------------------------------
    flash = strip_comments(FLASH_SRC.read_text())
    if re.search(r"\bregime\s*\.\s*find\s*\(", flash):
        fail.append("(d) IsothermalFlash.cpp parses `regime` with .find( -- "
                    "the split's KIND is the typed field `liquidLiquid`, "
                    "never a substring of prose meant for a human")
    n_set = len(re.findall(r"\bsol\.liquidLiquid\s*=\s*true\s*;", flash))
    if n_set < 2:
        fail.append(f"(d) IsothermalFlash.cpp sets `sol.liquidLiquid = true` "
                    f"{n_set} time(s); both liquid-liquid sites (the LL Gibbs "
                    "minimisation and the VLLE search that finds no vapour) "
                    "must set it")
    for rel in PROPS_READERS:
        src = strip_comments((ROOT / rel).read_text())
        if re.search(r'regime\s*\.\s*find\s*\(\s*"(two-phase liquid|\(LL|liquid \(LL)',
                     src):
            fail.append(f"(d) {rel} still decides a liquid-liquid split by "
                        "searching the regime string")
        if not re.search(r"\bliquidLiquid\b", src):
            fail.append(f"(d) {rel} does not read `liquidLiquid`")

    # (a)-(c) BEHAVIOUR -------------------------------------------------------
    with tempfile.TemporaryDirectory() as td:
        case = pathlib.Path(td) / "vlle04"
        shutil.copytree(ROOT / WITNESS, case,
                        ignore=shutil.ignore_patterns("converged", "reports",
                                                      "log.*", "iterations"))
        rc, log = run(case)
        res = result_json(log)
        if rc != 0 or res is None:
            fail.append(f"(a) the witness did not run to a result (exit {rc})")
        else:
            st = res.get("streams", {})

            def flow(name):
                s = st.get(name)
                return None if s is None else float(s.get("F", float("nan")))

            def vf(name):
                s = st.get(name)
                return None if s is None else s.get("vf")

            fV, fA, fB, fF = (flow("vapour"), flow("liquidAlpha"),
                              flow("liquidBeta"), flow("feed"))
            if fV is None or abs(fV) > FLOW_EPS:
                fail.append(f"(a) the vapour port carries F = {fV} kmol/s: a "
                            "VLLE search that found no vapour sent a liquid "
                            "out as a gas")
            for nm, f in (("liquidAlpha", fA), ("liquidBeta", fB)):
                if f is None or not f > FLOW_EPS:
                    fail.append(f"(a) {nm} carries F = {f} kmol/s: both "
                                "liquids of the split must leave on the liquid "
                                "ports")
                if vf(nm) != 0.0:
                    fail.append(f"(a) {nm} published vf = {vf(nm)}; a liquid "
                                "port carries vf = 0")
            if None not in (fA, fB, fF) and abs(fA + fB - fF) > 1e-9 * max(fF, 1.0):
                fail.append(f"(a) the liquid ports do not conserve the feed: "
                            f"{fA} + {fB} != {fF} kmol/s")

            kp = res.get("kpis", {}).get(UNIT, {})
            if "betaFraction" not in kp:
                fail.append("(b) the unit does not publish betaFraction for a "
                            "liquid-liquid answer")
            for bad in ("V_over_F", "Q_kW"):
                if bad in kp:
                    fail.append(f"(b) the unit publishes {bad} = {kp[bad]} for "
                                "two LIQUIDS (an LL split speaks the LL "
                                "vocabulary)")
            ks = [k for k in kp if k.startswith("K_")]
            if ks:
                fail.append(f"(b) the unit publishes vapour-liquid K ratios "
                            f"{ks} for a liquid-liquid split")

            geb = res.get("globalEnergyBoundary") or {}
            r_kw = geb.get("residual_kW")
            if r_kw is None or abs(float(r_kw)) > TOL_KW:
                fail.append(f"(c) the plant first law does not close: "
                            f"residual {r_kw} kW (tolerance {TOL_KW} kW) -- "
                            "a latent heat that never happened")

    # (e) THE THREE-PHASE ANSWER ---------------------------------------------
    with tempfile.TemporaryDirectory() as td:
        ignore = shutil.ignore_patterns("converged", "reports", "log.*",
                                        "iterations")
        case = pathlib.Path(td) / "vlle03"
        shutil.copytree(ROOT / WITNESS3, case, ignore=ignore)
        rc, log = run(case)
        res = result_json(log)
        if rc != 0 or res is None:
            fail.append(f"(e1) vlle03 did not run to a result (exit {rc})")
        else:
            st = res.get("streams", {})
            kp = res.get("kpis", {}).get(UNIT, {})
            fl = {k: float(st[k]["F"]) for k in ("feed",) + tuple(PORTS3.values())
                  if k in st}
            if len(fl) != 4:
                fail.append(f"(e1) vlle03 does not publish feed + three ports: "
                            f"{sorted(fl)}")
            else:
                fF = fl["feed"]
                tot = sum(fl[p] for p in PORTS3.values())
                if abs(tot - fF) > 1e-9 * fF:
                    fail.append(f"(e1) the three ports do not conserve the "
                                f"feed: {tot} != {fF} kmol/s")
                for kpi, port in PORTS3.items():
                    v = kp.get(kpi)
                    if v is None or abs(float(v) - fl[port]) > 1e-9 * fF:
                        fail.append(f"(e1) {kpi} = {v} kmol/s but its port "
                                    f"{port} carries {fl[port]} kmol/s")
                vf = kp.get("V_over_F")
                share = fl[PORTS3["F_vapor"]] / fF
                if vf is None or abs(float(vf) - share) > 1e-9:
                    fail.append(f"(e1) V_over_F = {vf} but the vapour port "
                                f"carries {share} of the feed")
            bare = [k for k in kp if re.fullmatch(r"K_comp[A-C]", k)]
            if bare:
                fail.append(f"(e1) a three-phase answer publishes unnamed "
                            f"K ratios {bare} (which pair?)")
            if "Q_kW" not in kp:
                fail.append("(e1) a three-phase answer publishes no duty")

        fx = pathlib.Path(td) / "vlle03_datum"
        shutil.copytree(ROOT / WITNESS3, fx, ignore=ignore)
        #  the witness references the catalogue: each component's record is put in the
        #  copy (declared as the variation it is, same species) and the pins dropped
        case_records.unpin(fx)
        for nm in ("compA", "compB", "compC"):
            dat = case_records.ensure_local(fx, f"components/{nm}.dat")
            dat.write_text(re.sub(
                r"(?m)^(name\s+%s;[^\n]*\n)" % nm,
                r'\1variationOf %s;\nvariationReason "fixture: adds an invented formation datum";\n' % nm,
                case_records.undeclare(dat.read_text()), count=1))
            with dat.open("a") as f:
                f.write("\n// FIXTURE (check_vlle_fallback arm (e2)): an "
                        "invented datum so the energy report can run.\n"
                        "standardThermochemistry\n{\n    dHf_298   0.0;\n"
                        "    s_298     200.0;\n}\n")
        rc, log = run(fx)
        res = result_json(log)
        if rc != 0 or res is None:
            fail.append(f"(e2) the vlle03 datum fixture did not run (exit {rc})")
        else:
            kp = res.get("kpis", {}).get(UNIT, {})
            rows = [r for r in res.get("energyClosures", [])
                    if r.get("unit") == UNIT]
            if "Q_kW" not in kp or not rows:
                fail.append("(e2) the fixture publishes no duty or no energy "
                            "closure row for the decanter -- nothing to compare")
            else:
                rem = float(rows[0].get("remaining_kW", float("nan")))
                if not abs(rem) <= TOL_UNIT_KW:
                    fail.append(f"(e2) the three-phase duty Q = {kp['Q_kW']} kW "
                                f"leaves {rem} kW the energy report cannot "
                                f"attribute (tolerance {TOL_UNIT_KW} kW): the "
                                "duty is not priced the way the report prices "
                                "the ports")
            # (e3) THE FEED MEANS ITS THREE-PHASE EQUILIBRIUM (C35 item 4).
            #  The fixture's feed sits at the drum's own T and P, so the
            #  operation is an IDENTITY: an unpinned feed that means the
            #  equilibrium the unit finds costs nothing to bring there.
            q = kp.get("Q_kW")
            if q is None or abs(float(q)) > TOL_UNIT_KW:
                fail.append(f"(e3) the decanter's duty is {q} kW for a feed "
                            "already at its own T and P: the feed was not "
                            "resolved with the unit's three-phase search "
                            f"(tolerance {TOL_UNIT_KW} kW)")
            geb = res.get("globalEnergyBoundary") or {}
            r3 = geb.get("residual_kW")
            if r3 is None or abs(float(r3)) > TOL_UNIT_KW:
                fail.append(f"(e3) the plant first law reads residual {r3} kW "
                            f"(tolerance {TOL_UNIT_KW} kW)")
            vfF = (res.get("streams", {}).get("feed") or {}).get("vf")
            bv = kp.get("beta_vapor")
            if vfF is None or bv is None or abs(float(vfF) - float(bv)) > 1e-6:
                fail.append(f"(e3) the feed publishes vf = {vfF} but the unit's "
                            f"own search finds a vapour share {bv}: the stream "
                            "table and the unit read two different states")

    # (f) A PRODUCED FEED KEEPS ITS PRODUCER'S ANSWER (C37 item 4) ----------
    home = strip_comments(ONE_HOME.read_text())
    n_def = len(re.findall(r"inline\s+bool\s+consumerSearchApplies\s*\(",
                           home))
    if n_def != 3:
        fail.append(f"(f2) `consumerSearchApplies` is defined {n_def} time(s) "
                    "in StreamEquilibrium.H; expected its three overloads "
                    "(the rule, a stream, a feed dict) and no second home")
    for src_path, who in ((FLOWSHEET_SRC, "the flowsheet's equilibriumConsumer "
                           "stamp"), (FLASH_SRC, "the decanter's feed pricing")):
        if not re.search(r"flashState::consumerSearchApplies\s*\(",
                         strip_comments(src_path.read_text())):
            fail.append(f"(f2) {src_path.name} does not call "
                        f"`flashState::consumerSearchApplies` -- {who} re-reads "
                        "a produced stream with the consumer's three-phase "
                        "search again")
    n_ports = len(re.findall(r"\b(vap|alpha|beta)\.fromThreePhaseSearch\s*="
                             r"\s*true\s*;", flash))
    if n_ports != 3:
        fail.append(f"(f2) {n_ports} VLLE port(s) set `fromThreePhaseSearch "
                    "= true`; all three must, or a VLLE port fed to a second "
                    "VLLE unit loses the search that published it")
    with tempfile.TemporaryDirectory() as td:
        ignore = shutil.ignore_patterns("converged", "reports", "log.*",
                                        "iterations")
        case = pathlib.Path(td) / "vlle05"
        shutil.copytree(ROOT / WITNESS5, case, ignore=ignore)
        rc, log = run(case)
        res = result_json(log)
        if rc != 0 or res is None:
            fail.append(f"(f1) vlle05_produced_feed did not run (exit {rc})")
        else:
            rows = {r.get("unit"): r for r in res.get("energyClosures", [])}
            for u in (PRODUCER5, UNIT):
                r = rows.get(u)
                rem = None if r is None else float(r.get("remaining_kW",
                                                          float("nan")))
                if rem is None or not abs(rem) <= TOL_UNIT_KW:
                    fail.append(
                        f"(f1) `{u}` leaves {rem} kW the energy report cannot "
                        f"attribute (tolerance {TOL_UNIT_KW} kW): the heater's "
                        "outlet was re-read with the decanter's three-phase "
                        "search and not in the state its producer priced "
                        "(193.92 kW before C37 item 4)")
            geb = res.get("globalEnergyBoundary") or {}
            r5 = geb.get("residual_kW")
            if r5 is None or abs(float(r5)) > TOL_UNIT_KW:
                fail.append(f"(f1) the witness's plant first law reads "
                            f"residual {r5} kW (tolerance {TOL_UNIT_KW} kW)")

    # (g)-(j) C173: absent and trace components, stability decides one
    # liquid, two surfaces refused, a liquid-only `auto` --------------------
    def flows(path):
        if not path.is_file():
            return {}
        blk = re.search(r"componentMolarFlows\s*\{(.*?)\}", path.read_text(),
                        re.S)
        return {k: float(v) for k, v in
                re.findall(r"(\w+)\s+([0-9.eE+-]+)", blk.group(1))} if blk else {}

    with tempfile.TemporaryDirectory() as td:
        ignore = shutil.ignore_patterns("converged", "reports", "log.*",
                                        "iterations", "expected")

        def vlle03(tag, a, b, c):
            case = pathlib.Path(td) / tag
            shutil.copytree(ROOT / WITNESS3, case, ignore=ignore)
            (case / "constant" / "propertyManifest").unlink()
            f = case / "0" / "feed"
            t = f.read_text()
            for comp, val in (("compA", a), ("compB", b), ("compC", c)):
                t, k = re.subn(r"%s\s+[0-9.]+ kmol/h" % comp,
                               "%s    %s kmol/h" % (comp, val), t)
                if k != 1:
                    raise SystemExit("check_vlle_fallback: vlle03 feed moved")
            f.write_text(t)
            return case

        for tag, feed, arm in (("g", (50, 50, 0), "(g)"),
                               ("h", (50, 50, "1e-6"), "(h)")):
            case = vlle03(tag, *feed)
            rc, log = run(case)
            fa = flows(case / "converged" / "liquidA")
            fb = flows(case / "converged" / "liquidB")
            if rc != 0 or not fa or not fb or sum(fb.values()) <= 0.0:
                fail.append(f"{arm} vlle03 at z = {feed}: exit {rc}, liquidA "
                            f"{fa}, liquidB {fb} -- the feed splits into two "
                            "liquids (the LL flash of it does) and the VLLE "
                            "block did not publish them")
                continue
            xa = fa.get("compA", 0.0) / sum(fa.values())
            xb = fb.get("compA", 0.0) / sum(fb.values())
            hi = max(xa, xb)
            if abs(hi - 0.99889) > 1.0e-3:
                fail.append(f"{arm} the compA-rich liquid holds x_A = {hi:.5f}; "
                            "the LL split of the same feed is 0.99889")
            if arm == "(h)" and "[flash] VLLE: the three-phase search found" \
                    " nothing" not in log:
                fail.append("(h) the narrower solve was not announced")

        case = vlle03("i", "99.998", "1e-3", "1e-3")
        rc, log = run(case)
        fb = flows(case / "converged" / "liquidB")
        if rc != 0 or sum(fb.values()) > 0.0 or \
                "single liquid (stable" not in log:
            fail.append(f"(i) a stable single-liquid feed: exit {rc}, liquidB "
                        f"{fb} -- it must stay ONE converged liquid, named by "
                        "its stability verdict")

        def vlle01(tag, water, buoh, phase_set, surfaces=None):
            case = pathlib.Path(td) / tag
            shutil.copytree(ROOT / "tutorials/steady/flash/vlle01_waterButanol",
                            case, ignore=ignore)
            mp = case / "constant" / "propertyManifest"
            if mp.exists():
                mp.unlink()
            f = case / "0" / "feed"
            t = f.read_text()
            t = re.sub(r"water\s+80 kmol/h", f"water    {water} kmol/h", t)
            t = re.sub(r"nButanol\s+20 kmol/h", f"nButanol    {buoh} kmol/h", t)
            f.write_text(t)
            fd = case / "system" / "flowsheetDict"
            fd.write_text(fd.read_text().replace("phaseSet   LL;",
                                                 f"phaseSet   {phase_set};"))
            if surfaces:
                tp = case / "constant" / "thermoPhysPropDict"
                t = tp.read_text()
                old = ("        { name waterRich; }\n"
                       "        { name butanolRich; }\n")
                if old not in t:
                    raise SystemExit("check_vlle_fallback: vlle01 phases moved")
                tp.write_text(t.replace(old,
                    "        { name waterRich; %s }\n"
                    "        { name butanolRich; %s }\n" % surfaces))
            return case

        nrtl = ("activityModel { model NRTL; binaryParameters { water-nButanol"
                " { i water; j nButanol; a_ij -2.0; b_ij 0.0; a_ji -2.0;"
                " b_ji 0.0; alpha 0.2; } } }")
        case = vlle01("j1", 50, 50, "LL",
                      ("activityModel { model ideal; }", nrtl))
        rc, log = run(case)
        if rc == 0 or "DIFFERENT activity surfaces" not in log:
            fail.append(f"(j1) two liquids on different activity models: exit "
                        f"{rc} -- must be refused naming the two surfaces")
        case = vlle01("j2", "99.9", "0.1", "auto")
        rc, log = run(case)
        fa = flows(case / "converged" / "waterRich")
        fb = flows(case / "converged" / "butanolRich")
        if rc != 0 or not fa or sum(fb.values()) > 0.0:
            fail.append(f"(j2) phaseSet auto on a liquid-only package, a "
                        f"stable feed: exit {rc}, waterRich {fa}, butanolRich "
                        f"{fb} -- must publish ONE converged liquid")


    # (k) C467 slices 3-4: a dropped phase is RE-SOLVED, never renormalised ---
    with tempfile.TemporaryDirectory() as td:
        ignore = shutil.ignore_patterns("converged", "reports", "log.*",
                                        "iterations", "expected")

        def flows_k(path):
            if not path.is_file():
                return {}
            blk = re.search(r"componentMolarFlows\s*\{(.*?)\}",
                            path.read_text(), re.S)
            return {k: float(v) for k, v in
                    re.findall(r"(\w+)\s+([0-9.eE+-]+)", blk.group(1))} \
                if blk else {}

        # (k1) R-008 on the ethanol + cyclohexane witness
        case = pathlib.Path(td) / "k1"
        shutil.copytree(ROOT / WITNESS, case, ignore=ignore)
        mp = case / "constant" / "propertyManifest"
        if mp.exists():
            mp.unlink()
        rc, log = run(case)
        fd = flows_k(case / "0" / "feed")
        ports = [flows_k(case / "converged" / n)
                 for n in ("vapour", "liquidAlpha", "liquidBeta")]
        if rc != 0 or not fd or not ports[1]:
            fail.append(f"(k1) the witness did not run (exit {rc})")
        else:
            F = sum(fd.values())
            worst = max(abs(fd[c] - sum(p.get(c, 0.0) for p in ports))
                        for c in fd) / F
            if worst > 1.0e-9:
                fail.append(f"(k1) a component is off the balance by "
                            f"{worst:.3e} of F (tolerance 1e-9): the dropped "
                            "phase was renormalised away instead of the "
                            "reduced problem being re-solved (3.6e-6 "
                            "before C467)")

        # (k2) R-009 on the ideal binary
        def ideal_binary(tag, pbar):
            case = pathlib.Path(td) / tag
            shutil.copytree(ROOT / WITNESS3, case, ignore=ignore)
            for sub in ("constant/propertyManifest", "0/liquidA", "0/liquidB",
                        "0/vapor"):
                f = case / sub
                if f.exists():
                    f.unlink()
            tp = case / "constant" / "thermoPhysPropDict"
            tp.write_text(tp.read_text()
                          .replace("( compA  compB  compC )", "( compB  compC )")
                          .replace("                compA-compB { }\n", "")
                          .replace("                compA-compC { }\n", ""))
            ff = case / "0" / "feed"
            ff.write_text(re.sub(r"componentMolarFlows\s*\{.*?\}",
                                 "componentMolarFlows\n{\n    compB 40 kmol/h;\n"
                                 "    compC 60 kmol/h;\n}", ff.read_text(),
                                 flags=re.S))
            fs = case / "system" / "flowsheetDict"
            s = fs.read_text()
            fs.write_text(s.replace("alphaRich  compA;", "alphaRich  compB;")
                           .replace("betaRich   compB;", "betaRich   compC;")
                           .replace("P          1.0 bar;", "P          %s bar;" % pbar))
            subprocess.run([str(ROOT / "bin" / "choupo-init0"), str(case)],
                           capture_output=True, text=True, timeout=300,
                           env={"CHOUPO_HOME": str(ROOT), "PATH": "/usr/bin:/bin"})
            return case

        case = ideal_binary("k2", "0.5")
        rc, log = run(case)
        la = flows_k(case / "converged" / "liquidA")
        lb = flows_k(case / "converged" / "liquidB")
        vp = flows_k(case / "converged" / "vapor")
        na, nb = sum(la.values()), sum(lb.values())
        if rc != 0 or not vp or sum(vp.values()) <= 0.0:
            fail.append(f"(k2) the ideal binary did not run to a vapour (exit "
                        f"{rc}): the fixture moved")
        elif min(na, nb) > 1.0e-12:
            fail.append(f"(k2) an IDEAL binary (strictly convex Gibbs "
                        f"surface) was published as V + TWO liquids "
                        f"({na:.4g} and {nb:.4g} kmol/h): two copies of one "
                        "liquid are one phase")
        elif abs(na + nb + sum(vp.values()) - 100.0) > 1.0e-6:
            fail.append("(k2) the three ports do not sum to the feed")

        # (k5) S2-a: one liquid from the LL re-solve must pass the bubble test
        case = ideal_binary("k5", "3.02")
        rc, log = run(case)
        vp = flows_k(case / "converged" / "vapor")
        nv = sum(vp.values())
        if rc != 0 or not (0.1 < nv < 1.0):
            fail.append(f"(k5) the ideal binary at 3.02 bar (bubble point "
                        f"3.0266 bar) publishes a vapour of {nv:.4g} kmol/h "
                        f"(exit {rc}); the true V/F is 0.34 % -- a single "
                        "liquid above its bubble point was accepted")

        # (k4) S1-a: a refuted LL split is a real three-phase state or refused
        case = pathlib.Path(td) / "k4"
        shutil.copytree(ROOT / WITNESS3, case, ignore=ignore)
        mp = case / "constant" / "propertyManifest"
        if mp.exists():
            mp.unlink()
        shutil.rmtree(case / "constant" / "parameters")
        shutil.copytree(ROOT / "tutorials/props/scan/ternary01_audit_vlle"
                        / "constant" / "parameters",
                        case / "constant" / "parameters")
        ff = case / "0" / "feed"
        ff.write_text(re.sub(r"componentMolarFlows\s*\{.*?\}",
                             "componentMolarFlows\n{\n    compA 57.1 kmol/h;\n"
                             "    compB 14.3 kmol/h;\n    compC 28.6 kmol/h;\n}",
                             ff.read_text(), flags=re.S))
        rc, log = run(case)
        refused = "Converged:     no" in log or rc != 0
        if not refused:
            la = flows_k(case / "converged" / "liquidA")
            lb = flows_k(case / "converged" / "liquidB")
            vp = flows_k(case / "converged" / "vapor")
            bv = sum(vp.values()) / 100.0
            xca = la.get("compC", 0.0) / max(sum(la.values()), 1e-30)
            xcb = lb.get("compC", 0.0) / max(sum(lb.values()), 1e-30)
            if abs(bv - 0.1202) > 0.05 * 0.1202 or \
                    abs(xca - 0.1992) > 0.01 or abs(xcb - 0.1992) > 0.01:
                fail.append(f"(k4) z = (0.571, 0.143, 0.286) is published as "
                            f"converged with beta_V = {bv:.4g} (exact 0.1202) "
                            f"and liquid x_C = {xca:.4f}, {xcb:.4f} (exact "
                            "0.1992): a refuted LL split was published as a "
                            "three-phase equilibrium it is not")

        # (k3) THE POSITIVE CONTROL: a real VLLE still finds three phases
        case = pathlib.Path(td) / "k3"
        shutil.copytree(ROOT / WITNESS3, case, ignore=ignore)
        mp = case / "constant" / "propertyManifest"
        if mp.exists():
            mp.unlink()
        rc, log = run(case)
        la = flows_k(case / "converged" / "liquidA")
        lb = flows_k(case / "converged" / "liquidB")
        vp = flows_k(case / "converged" / "vapor")
        if rc != 0 or not (la and lb and vp) or min(
                sum(la.values()), sum(lb.values()), sum(vp.values())) <= 1e-9:
            fail.append("(k3) the genuine three-phase witness vlle03 no "
                        "longer publishes vapour + two liquids")
        else:
            xa = la["compA"] / sum(la.values())
            xb = lb["compA"] / sum(lb.values())
            if abs(xa - xb) < 0.5:
                fail.append(f"(k3) vlle03's two liquids differ in x_A by only "
                            f"{abs(xa - xb):.3f}: the real gap was merged")

    # (l) C553 b: a second liquid of 3.6e-5 of the feed is solved ------------
    with tempfile.TemporaryDirectory() as td:
        case = pathlib.Path(td) / "vlle09"
        shutil.copytree(ROOT / WITNESS9, case,
                        ignore=shutil.ignore_patterns("converged", "reports",
                                                      "log.*", "iterations"))
        # The arm exercises the gibbsMinimisation machine's route from the
        # incipient phase (C553 b).  Since C550 S3c the LL default is
        # `model tpdNewton;`, which does not take that route, so the copy
        # names the machine the arm exists for (the witness itself is left
        # on the default).
        fsd = case / "system" / "flowsheetDict"
        txt = fsd.read_text()
        pinned = re.sub(r"(type\s+isothermalFlash;)",
                        r"\1\n        model       gibbsMinimisation;", txt, count=1)
        if pinned == txt:
            fail.append("(l) could not name `model gibbsMinimisation;` in the "
                        "vlle09 copy (no `type isothermalFlash;` line)")
        fsd.write_text(pinned)
        rc, log = run(case)
        res = result_json(log)
        if rc != 0 or res is None:
            why = re.search(r"the route from the incipient phase ended with: "
                            r"[^(]*\([^)]*\)", log)
            fail.append(f"(l) the binodal witness vlle09 did not run to a "
                        f"result (exit {rc}"
                        + (f"; {why.group(0)}" if why else "") + ")")
        else:
            st = res.get("streams", {})
            f_in = st.get("feed", {}).get("F", 0.0)
            f_w = st.get("waterRich", {}).get("F", 0.0)
            f_o = st.get("organicRich", {}).get("F", 0.0)
            if not (f_in > 0.0 and f_w > FLOW_EPS and f_o > FLOW_EPS):
                fail.append(f"(l) vlle09 does not publish two liquids "
                            f"(waterRich {f_w:.6g}, organicRich {f_o:.6g} "
                            "kmol/s)")
            else:
                frac = f_w / f_in
                if abs(frac / MINOR9 - 1.0) > 1.0e-4:
                    fail.append(f"(l) vlle09's water-rich fraction is "
                                f"{frac:.7e}, not {MINOR9:.7e} (independent "
                                "numpy Newton on the same pairs)")
            if "Michelsen's route from the incipient phase: split found" not in log:
                fail.append("(l) vlle09 no longer reaches its split by the "
                            "route from the incipient phase: the arm is not "
                            "exercising the Newton it exists for")
            m = re.search(r"equal-activity Newton: converged .*?stopped, "
                          r"([0-9.eE+-]+) after (\d+) Newton", log)
            if not m or float(m.group(1)) > 1.0e-12:
                fail.append("(l) vlle09's equal-activity Newton did not "
                            "report a converged residual below 1e-12")

    if fail:
        print("check_vlle_fallback: FAILED")
        for f in fail:
            print("  " + f)
        return 1
    print("check_vlle_fallback: OK -- a phaseSet VLLE flash whose search "
          "finds no vapour publishes TWO LIQUIDS (witness vlle04: vapour port "
          "F = 0, both liquid ports nonzero at vf = 0, LL vocabulary, plant "
          f"first law within {TOL_KW} kW), and the split's kind is read off "
          "the typed `liquidLiquid` field, never parsed from the regime "
          "string, in IsothermalFlash.cpp and the three propertyOps readers; "
          "and a THREE-PHASE answer (witness vlle03) publishes each phase "
          "flow equal to its port, the ports summing to the feed, V_over_F "
          "as the vapour's share, K ratios named by pair, and a duty the "
          f"energy report closes to within {TOL_UNIT_KW} kW (datum fixture), "
          "and an unpinned feed at the drum's own state means its THREE-phase "
          "equilibrium in the unit, the report and the stream table alike "
          f"(Q = 0 and plant residual within {TOL_UNIT_KW} kW, feed vf = the "
          "unit's beta_vapor); and a feed ANOTHER unit produced keeps its "
          "producer's answer (witness vlle05: a heater's outlet "
          f"read the heater's way by the report and the decanter, both rows "
          f"and the plant within {TOL_UNIT_KW} kW; the rule "
          "`consumerSearchApplies` in one home, called by the stamp and the "
          "unit, the three VLLE ports marked as published by a three-phase "
          "search).  "
          "AND (C467): a dropped phase is RE-SOLVED, not renormalised (vlle04 closes every component to 1e-9 of F), an ideal binary is never published as two liquids, and vlle03 still finds its three phases.  NOT checked: whether the split is right (a structural witness), "
          "the VL fallback beyond the ideal-binary fixture, a VLLE port "
          "fed to a second VLLE unit (source only), and the "
          "ternary scan's VL / one-phase classification (still the string).  "
          "AND (C553 b): a second liquid of 3.6e-5 of the feed is solved by the equal-activity Newton on the MINOR liquid (witness vlle09), not refused.  "
          "AND (C173): a feed with an ABSENT component splits on the present "
          "ones (vlle03 z_C = 0: two liquids, x_A 0.99889), a TRACE one is "
          "decided by the stability tests and solved by the LL branch, "
          "announced (z_C = 1e-8), a stable feed stays one converged liquid, "
          "two liquidPhases on different activity models are refused by "
          "name, and phaseSet auto on a liquid-only package publishes one "
          "liquid.  NOT checked: a VLLE feed for which BOTH stability tests "
          "fire and the three-phase search still fails (it is refused, not "
          "solved; no witness).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
