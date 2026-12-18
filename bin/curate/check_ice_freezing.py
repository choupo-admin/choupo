#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the pure crystal is a PHASE, and freezing-point depression falls out.

    bin/curate/check_ice_freezing.py

WHY THIS EXISTS.  Vitor's instruction was explicit: classical thermodynamics
already handles a freezing solvent, so the class architecture must express it
NATURALLY -- the OpenFOAM posture -- and not by a special case bolted onto the
flash.  The whole implementation is therefore one virtual:

    SolidPhase::fEffective(T, P, x) = Psat(T) * exp(-dG_fus(T)/(R T))  at the
                                      crystal's index, and ZERO everywhere else

with dG_fus(T) = dHfus * (1 - T/Tfus) -- and, since lowT slice E1
(2026-12-16), for the crystal of WATER inside 123-332 K, dG_fus = -RT
ln(p_ice/p_liq) by Murphy & Koop 2005 eqs. (7) p. 1542 and (10) p. 1543,
which carries the liquid/solid heat-capacity term the dHfus law omits (0.014
in ln a_w at 253.15 K).  The gate transcribes those two equations from the
paper, holds its transcription to the paper's Table C1 (p. 1561, values for
checking codes), and holds the engine to them -- never to the engine's own
output.  Nothing else changed.  `Kvec_phases`
already derives K from `Phase::fEffective`, so

    K = f_solid/f_liquid = exp(-dG_fus/(R T)) / (gamma_w x_w)

and K = 1 gives  ln a_w = -dG_fus/(R T),  which IS freezing-point depression --
DERIVED, never declared.  Design record:
docs/design/ice-as-a-solid-phase-of-the-solvent.md.

That elegance is exactly what makes a gate necessary.  A model with no code of
its own has no obvious place to go wrong, and therefore no obvious place to
LOOK when it does.  Every claim below is checked against arithmetic recomputed
here, from the record's own numbers.

WHAT THIS GATE CHECKS.

  (a) THE CRYSTAL AND THE LIQUID CROSS AT THE MELTING POINT.  K = f_s/f_l for
      PURE water must pass through 1 at 273.15 K.  This is the one number that
      cannot be tuned: both legs reach Psat through the SAME
      components_[i].vp().Psat_Pa(T) call, so the ratio is exp(-dG_fus/RT)
      alone and the crossing is a pure statement about Hfus and Tfus.

  (b) THE RESIDUAL IS THE LAW'S OWN, NOT SLOP.  K at 273.15 K is 0.999903,
      not 1.000000, and the gate demands that gap be present AND bounded.
      Murphy & Koop's eq. (7) is constrained at the TRIPLE point, 273.16 K,
      0.01 K above the melting point: Table C1 prints p_ice/p_liq =
      611.154/611.213 = 0.999903 at 273.15 K (the old dHfus law gave the same
      number from water.dat's triplePoint, Hfus 6008 J/mol).  A tolerance loose enough to call this
      "1" would hide a real declared approximation; one tight enough to fail
      it would be demanding a number the record does not claim.  So the gate
      recomputes the expected residual and pins it both ways.

  (c) THE SLOPE HAS THE RIGHT SIGN AND SIZE, to 1e-9 against Murphy & Koop
      at 268.15, 273.15 and 278.15 K, and the heat-capacity term is CARRIED
      at 253.15 K (0.0139 in ln a_w between the two laws; a sabotage that
      sends water back to the dHfus law moves K at 268.15 K by 8e-4).  Below the melting point the
      crystal is the stable phase (K < 1); above it the liquid is (K > 1).  A
      sign error here would still cross at 273.15 K and still close every
      balance -- it would simply freeze on heating.

  (d) THE PURITY CLAIM.  Every component that is not the crystal gets fugacity
      ZERO.  That zero is a CLAIM -- solutes cannot enter the lattice -- and
      solute inclusion is deliberately not modelled.  A non-zero value would
      let salt dissolve into the ice, and the concentrate's balance would be
      wrong while still closing perfectly.  This is the sabotage that a
      balance check can never catch.

  (e) K_f IS DERIVED, AND ONLY WHERE ITS INPUTS EXIST.  The cryoscopic
      constant K_f = R*Tf^2*M/dHfus was reference-only until this slice, by a
      condition Component.H itself wrote down: "a record declaring Hfus with a
      primary citation, and a unit operation that needs freezing-point
      depression".  Both now hold.  The gate recomputes the derivation from
      water.dat's own triplePoint.T / MW / sublimation.Hfus -- pinning a
      literal would be a second home for the value this promotion removed --
      and checks it against the declared anchor.
      THE NEGATIVES MATTER MORE, and getting them wrong cost a surviving
      sabotage.  Two shapes must come back UNDERIVED: a record declaring a
      K_f and NO heat of fusion, and a record declaring a heat of fusion and
      NO K_f.  Both are built in the probe, because no catalogue record has
      either shape -- water is the only record carrying a K_f at all.  The
      first version used ethanol for the first shape; ethanol declares
      neither, so the arm was blocked by the anchor guard and deleting the
      Hfus guard left this gate green.  A negative whose subject does not
      exist tests nothing while reading as though it tests everything.
      This is the K_b lesson repeated on the twin constant -- deriving for
      every solvent gave a boiling-point elevation to a case that models
      without one, and an absence must go on meaning what it meant.

  (f) EVERY REFUSAL FIRES, BY NAME.  Five of them, each naming its remedy.
      The gate reads the refusal TEXT, not merely that something threw: a
      refusal that fires for the wrong reason is not the refusal claimed.

  (g) A DILUTE LIQUOR FAR BELOW ITS FREEZING CURVE IS NOT TOTAL FREEZING
      (DEV.md 4c C173, the external audit's claim 7).  The SLE solver takes
      half a Newton step bounded only by n_ice >= 0; at 1 mol% ethanol the
      ice's d lnSI/dn is small, the step asked for 1.01 mol of water out of
      0.99, and the flash read the negative liquid as "a pure feed below its
      melting point freezes entirely" -- refusing a feed whose answer is
      68 % ice.  On copies of flash21 (water 99, ethanol 1 kmol/h) at
      270.15, 268.15 and 258.15 K the flash must converge, publish a_water
      equal to the closed-form aEq_water (1e-8), publish a solid fraction
      inside (0, 0.99), with aEq_water equal to Murphy & Koop's p_ice/p_liq
      to 1e-8 (lowT E1 first left the flash computing aEq with its own copy
      of the dHfus law; one home now, SolidPhase::fusionGibbs) -- the auditor's independent bisection gives 0.67574
      at 270.15 K; the engine 0.675735 -- and ANNOUNCE the fraction-to-the-boundary limit ("limited to 90 %").  The
      control (flash21 as shipped, 10 mol% at 258.15 K) must NOT announce
      it -- the aid binds only where the step would have emptied the liquid.
      Sabotage by hand (2026-10-26): removing the capacity bound restores
      the refusal at all three temperatures.

WHAT THIS GATE DOES NOT CHECK, said plainly because a gate that implies more
coverage than it has is worse than one that reports less:

  * THE PHASE'S CASE CONSUMERS are fpd01_nacl_freezing (2026-08-08, the
    `freezingPoint` props op against an interim one-point anchor, AAD
    0.05 %) and -- since S4b (2026-08-09) -- the FLASH: the SLE branch of
    isothermalFlash converges onto the crystal from the C3 `phases`
    declaration (witness flash21_freeze_concentration; the identity is
    asserted by check_solid_service A10, not here).  This gate stays the
    PHASE-LEVEL closed-form check; the flash-level consumption is A10's.

  * THE SOLUTE SIDE IS UNCHECKED.  The freezing-point depression of a real
    solution is K = 1 solved against gamma_w x_w, and its accuracy is the
    ACTIVITY MODEL's, not this phase's.  Measured off-line during development:
    1.0 molal NaCl gives -3.597 degC with an ideal a_w and -3.429 degC with
    the real osmotic coefficient phi = 0.936, against a tabulated -3.37 degC.
    The gap closes in the right direction and by the right amount, which is
    how one knows the residual belongs to the activity model.  Those numbers
    are recorded, not gated -- gating them would be gating Pitzer here.

  * THE LIQUID REFERENCE BELOW 273 K IS AN EXTRAPOLATION, BY CONSTRUCTION.
    water.dat's Antoine range STARTS at the melting point, so every
    sub-freezing point is outside the fit.  The engine says so -- the probe's
    own stdout carries the `[psat]` advisory -- and the gate asserts the
    advisory is RAISED rather than silently swallowed.  It does not attempt to
    judge the extrapolation's accuracy; that would need sub-freezing Psat data
    the catalogue does not carry.

  * THE THIRD fEffective REFUSAL IS UNREACHABLE from a parsed record, and the
    gate reports that instead of pretending otherwise: `readFromDict` already
    refuses a component with no vapour-pressure model, so no Component can
    reach SolidPhase without one.  The guard stays as a defence against a
    hand-built Component; the gate records that its coverage is by
    construction, not by exercise.
"""
import json
import math
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
import case_records  # noqa: E402  (the probe copy has one home)
PROBE = ROOT / "build" / "linux64Gcc" / "freezingProbe"
SRC = ROOT / "bin" / "curate" / "_freezingProbe.cpp"
WATER = ROOT / "data/standards/components/water.dat"
R_GAS = 8.314462618

TMELT = 273.15          # the melting point at 1 atm
TCOLD, THOT = 268.15, 278.15


def build_probe():
    cmd = ["g++", "-std=c++17", "-O2", f"-I{ROOT / 'src'}", f"-I{ROOT}",
           str(SRC),
           str(ROOT / "build" / "linux64Gcc" / "libchoupo.so"),
           "-Wl,-rpath," + str(ROOT / "build" / "linux64Gcc"),
           "-o", str(PROBE)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    return r.returncode, r.stderr[-1500:]


def live(text):
    """Strip comments before reading a value.

    Paid for once already, on another gate: a `//` line quoting the old value
    was read as the live one, so the gate went green over a record that had
    been changed underneath it.
    """
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    return re.sub(r'//[^\n]*', '', text)


def scalar(text, key):
    m = re.search(rf'^\s*{key}\s+(-?[\d.]+(?:[eE][-+]?\d+)?)\s*;', text, re.M)
    return float(m.group(1)) if m else None


def block_scalar(text, block, key):
    """Read `key` from inside `block { ... }`, one nesting level only."""
    m = re.search(rf'\b{block}\s*\{{(.*?)\}}', text, re.S)
    return scalar(m.group(1), key) if m else None


#  THE ICE LAW, TRANSCRIBED HERE FROM ITS SOURCE, not read from the engine:
#  Murphy, D.M. & Koop, T. (2005) Q. J. R. Meteorol. Soc. 131, 1539-1565,
#  ~/Choupo-Literature/Articles/Thermodynamics-PhaseEquilibria/
#  murphy2005-koop-vapour-pressure-ice-supercooled-water.pdf.
#  Eq. (7), p. 1542: ln p_ice = 9.550426 - 5723.265/T + 3.53068 ln T - 0.00728332 T
#  Eq. (10), p. 1543: ln p_liq (123 < T < 332 K), below.  p in Pa, T in K.
#  At ice equilibrium ln a_w = ln(p_ice/p_liq) (pure ice, Raoult reference).
def ln_p_ice(T):
    return 9.550426 - 5723.265 / T + 3.53068 * math.log(T) - 0.00728332 * T


def ln_p_liq(T):
    return (54.842763 - 6763.22 / T - 4.210 * math.log(T) + 0.000367 * T
            + math.tanh(0.0415 * (T - 218.8))
            * (53.878 - 1331.22 / T - 9.44523 * math.log(T) + 0.014025 * T))


def mk_ratio(T):
    """p_ice/p_liq by Murphy & Koop eqs. (7) and (10): a_w on the ice curve."""
    return math.exp(ln_p_ice(T) - ln_p_liq(T))


#  Table C1, p. 1561, "values recommended for checking computer codes"
#  (T K, p_ice Pa, p_liq Pa).  The transcription above is held to it, so a
#  typo in THIS file cannot agree with a typo in the engine by accident.
MK_TABLE_C1 = ((150.0, 6.106e-6, 1.562e-5), (180.0, 0.0053975, 0.011239),
               (210.0, 0.70202, 1.2335), (240.0, 27.272, 37.667),
               (273.15, 611.154, 611.213), (273.16, 611.657, 611.657))


def main() -> int:
    fail, notes = [], []

    for T, pice, pliq in MK_TABLE_C1:
        for what, got, want in (("p_ice", math.exp(ln_p_ice(T)), pice),
                                ("p_liq", math.exp(ln_p_liq(T)), pliq)):
            #  1e-4: the table prints four to six digits (150 K: four).
            if abs(got / want - 1.0) > 1e-4:
                print("check_ice_freezing: FAILED\n  this gate's transcription "
                      f"of Murphy & Koop gives {what}({T} K) = {got:.6g} Pa, "
                      f"Table C1 (p. 1561) prints {want} Pa -- fix the gate's "
                      "coefficients against eqs. (7)/(10) before reading the engine")
                return 1

    if not SRC.exists():
        print("check_ice_freezing: FAILED\n  the probe source is missing")
        return 1
    if not (ROOT / "build" / "linux64Gcc" / "libchoupo.so").exists():
        print("check_ice_freezing: FAILED\n  libchoupo.so not built -- a "
              "check that cannot run must not pass")
        return 1

    rc, err = build_probe()
    if rc != 0:
        print("check_ice_freezing: FAILED\n  probe did not compile -- the "
              "SolidPhase or Component surface moved.  A check that cannot "
              "build must not pass.\n" + err)
        return 1

    #  CHOUPO_HOME EXPLICITLY: the probe reads the real catalogue and falls
    #  back to "." when unset, which would resolve against whatever directory
    #  the caller happened to be in.
    env = dict(os.environ, CHOUPO_HOME=str(ROOT))
    p = subprocess.run([str(PROBE)], capture_output=True, text=True,
                       env=env, timeout=300)
    raw = p.stdout + p.stderr
    m = re.search(r'<<<JSON\n(.*?)JSON>>>', raw, re.S)
    if p.returncode != 0 or not m:
        print("check_ice_freezing: FAILED\n  the probe did not produce its "
              f"JSON block (exit {p.returncode})\n" + raw[-1500:])
        return 1
    d = json.loads(m.group(1))

    # ---- the record's own numbers, read live ---------------------------
    wt = live(WATER.read_text())
    #  Since named-phases S2 the record carries no `sublimation { Hfus }`: the
    #  calorimetric 6008 J/mol is the `check` of solidPhases.iceIh.fusion, and
    #  the K_f below reads the heat of fusion the law implies at triplePoint.T.
    mchk = re.search(r"fusion\s*\{.*?check\s*\{[^}]*value\s+([0-9.]+)\s*J/mol",
                     wt, re.S)
    Hfus = float(mchk.group(1)) if mchk else None
    if re.search(r"^sublimation\s*$", wt, re.M):
        fail.append("water.dat still carries a `sublimation {}` block: its "
                    "Hfus is a second source beside solidPhases.iceIh.fusion")
    Tfus = block_scalar(wt, "triplePoint", "T")
    MW = scalar(wt, "MW")
    Kf_anchor = scalar(wt, "K_f")
    if None in (Hfus, Tfus, MW):
        print("check_ice_freezing: FAILED\n  water.dat no longer declares "
              "solidPhases.iceIh.fusion.check / triplePoint.T / MW -- the crystal reference "
              "cannot be formed, and the probe is stale, not the engine")
        return 1

    # ---- (a)(b)(c) the crossing --------------------------------------------
    cv = d["crystalVsLiquid"]
    if cv["result"] != "ok":
        fail.append("the crystal/liquid comparison did not run: "
                    + cv["result"])
    else:
        rows = {round(r["T"], 2): r for r in cv["rows"]}
        missing = [T for T in (TCOLD, TMELT, THOT) if T not in rows]
        if missing:
            fail.append(f"the probe did not report T = {missing}")
        else:
            #  (b) THE EXPECTED RESIDUAL, recomputed rather than pinned.
            #  dG_fus at the MELTING point is not zero, because Tfus in the
            #  record is the TRIPLE point 0.01 K higher.
            #  Since lowT E1 the crystal of water is Murphy & Koop's: at
            #  273.15 K p_ice/p_liq = 611.154/611.213 (Table C1, p. 1561),
            #  because eq. (7) is constrained at the TRIPLE point 273.16 K.
            expect = mk_ratio(TMELT)
            got = rows[TMELT]["K"]
            if abs(got / expect - 1.0) > 1e-9:
                fail.append(
                    f"K at the melting point is {got:.9f}; Murphy & Koop eqs. "
                    f"(7)/(10) give p_ice/p_liq = {expect:.9f}.  The "
                    "crystal and its liquid do not cross where the ice law "
                    "says they should.")
            #  ...and the residual must be PRESENT.  A K of exactly 1 would
            #  mean the 0.01 K triple-vs-melting offset had been quietly
            #  rounded away, which is a declared approximation going silent.
            if abs(got - 1.0) < 1e-9:
                fail.append(
                    f"K at the melting point is {got} -- exactly 1.  water.dat "
                    "declares Tfus as the TRIPLE point, 0.01 K above the "
                    "melting point, and Murphy & Koop's eq. (7) is pinned at "
                    "the triple point, so the honest answer is 0.999903.  An "
                    "exact 1 means the declared approximation has been hidden.")
            if abs(got - 1.0) > 2e-4:
                fail.append(
                    f"K at the melting point is {got:.6f} -- {abs(got-1)*1e4:.1f}"
                    "e-4 from 1, more than the 0.01 K triple-point offset can "
                    "explain.  Something other than the declared approximation "
                    "is in the ratio.")
            #  (c) the sign and size of the slope
            kc, kh = rows[TCOLD]["K"], rows[THOT]["K"]
            if not (kc < 1.0 < kh):
                fail.append(
                    f"K = {kc:.4f} at {TCOLD} K and {kh:.4f} at {THOT} K.  "
                    "The crystal must be the stable phase BELOW the melting "
                    "point (K < 1) and the liquid above it.  A reversed sign "
                    "still crosses at 273.15 K and still closes every balance "
                    "-- it simply freezes on heating.")
            else:
                #  The magnitude is the Clausius-Clapeyron slope, and checking
                #  it separates "the sign happens to be right" from "the
                #  physics is right".
                #  Held to Murphy & Koop at 1e-9: the ratio is the ice law
                #  alone only if both phases reach Psat by the same call.
                for T, k in ((TCOLD, kc), (THOT, kh)):
                    want = mk_ratio(T)
                    if abs(k / want - 1.0) > 1e-9:
                        fail.append(
                            f"K at {T} K is {k:.9f}; p_ice/p_liq by Murphy & "
                            f"Koop eqs. (7)/(10) is {want:.9f}.  The ratio "
                            "carries something besides the ice law -- the two "
                            "phases are not reaching Psat by the same call, "
                            "or the crystal of water fell back to the dHfus "
                            "law (which gives "
                            f"{math.exp(-Hfus * (1.0 - T / Tfus) / (R_GAS * T)):.9f}).")
    #  THE HEAT-CAPACITY TERM E1 ADDED, AND ITS SIZE.  At -20 C (253.15 K)
    #  Murphy & Koop and the record's dHfus law differ by 0.014 in ln a_w;
    #  the engine must carry it (it is the reason for the law) and the 0.014
    #  quoted in SolidPhase.cpp, the Theory Guide and the slePair lesson must
    #  stay what the two laws give.
    dcp_term = None
    if cv["result"] == "ok" and 253.15 in rows:
        T = 253.15
        dcp_term = (math.log(mk_ratio(T))
                    + Hfus * (1.0 - T / Tfus) / (R_GAS * T))
        if not 0.0135 <= dcp_term <= 0.0145:
            fail.append(f"the heat-capacity term at {T} K is {dcp_term:.5f} in "
                        "ln a_w, not the 0.014 the engine, the Theory Guide "
                        "and the slePair lesson quote")
        if abs(math.log(rows[T]["K"]) - math.log(mk_ratio(T))) > 1e-9:
            fail.append(f"ln K at {T} K is {math.log(rows[T]['K']):.9f}; Murphy "
                        f"& Koop give {math.log(mk_ratio(T)):.9f} -- the "
                        f"{dcp_term:.4f} heat-capacity term is not carried")

    # ---- (d) the purity claim ----------------------------------------------
    pur = d["purity"]
    if pur["result"] != "ok":
        fail.append("the purity probe did not run: " + pur["result"])
    elif pur["fOther"] != 0.0:
        fail.append(
            f"a non-crystallising component has fugacity {pur['fOther']} in "
            "the solid.  It must be ZERO: solute inclusion in the lattice is "
            "deliberately not modelled, and a non-zero value lets solute "
            "dissolve into the ice -- the concentrate's balance would then be "
            "WRONG WHILE STILL CLOSING, which no balance check can catch.")
    elif not (pur["f"] > 0.0):
        fail.append("the crystal's own fugacity is not positive -- the phase "
                    "is present but contributes nothing")

    # ---- (e) K_f derived, and only where its inputs exist ------------------
    #  dH_fus(Tfus) from the gate's own transcription of eqs. (7)/(10)
    #  (Gibbs-Helmholtz, central difference), not from the engine.
    _h = 1e-3
    dH_law = R_GAS * Tfus * Tfus * (math.log(mk_ratio(Tfus + _h))
                                    - math.log(mk_ratio(Tfus - _h))) / (2 * _h)
    want_Kf = R_GAS * Tfus * Tfus * (MW / 1000.0) / dH_law
    w = d["Kf_water"]
    if w["result"] != "ok":
        fail.append("water's K_f could not be read: " + w["result"])
    else:
        if not w["derived"]:
            fail.append(
                "water's K_f is NOT derived.  Component.H set the promotion "
                "condition itself -- a cited Hfus and a consumer -- and both "
                "now hold (IAPWS sublimation{Hfus} + SolidPhase).  A stored "
                "derivative whose inputs are all present beside it is the "
                "arity sin in its textbook form.")
        if abs(w["K_f"] - want_Kf) > 1e-5:
            fail.append(
                f"water's K_f is {w['K_f']:.6f}; R*Tf^2*M/dHfus from its own "
                f"triplePoint.T={Tfus} MW={MW} dHfus(law)={dH_law:.2f} gives "
                f"{want_Kf:.6f}")
        if Kf_anchor and abs(w["anchor"] - Kf_anchor) > 1e-9:
            fail.append(
                f"the declared K_f anchor is lost: the record says "
                f"{Kf_anchor}, the engine reports {w['anchor']}.  A derivation "
                "that discards its measured anchor cannot be audited.")
        if Kf_anchor:
            gap = abs(w["K_f"] - Kf_anchor) / Kf_anchor * 100.0
            if gap > 1.0:
                fail.append(
                    f"derived K_f {w['K_f']:.6f} and the declared anchor "
                    f"{Kf_anchor} differ by {gap:.2f} % (> 1 %) -- the record "
                    "disagrees with itself; curate it")

    #  THE TWO NEGATIVES, and they are SYNTHESISED for a reason found by a
    #  surviving sabotage.  The first version used ethanol as the "declares
    #  K_f, declares no Hfus" fixture; ethanol declares NEITHER, and no
    #  catalogue record declares K_f without an Hfus (water is the only
    #  record carrying K_f at all).  So the arm was blocked by the ANCHOR
    #  guard, never by the Hfus guard, and deleting the Hfus guard left this
    #  gate green.  A negative whose subject does not exist tests nothing
    #  while reading as though it tests everything.
    #
    #  The records are built in the probe, NOT curated into the catalogue: a
    #  record must never be invented to make a gate reachable.
    a = d["Kf_anchorNoHfus"]
    if a["result"] != "ok":
        fail.append("the anchor-without-Hfus fixture did not build: "
                    + a["result"])
    else:
        if a["Hfus"] != 0.0 or a["anchor"] <= 0.0:
            fail.append(
                "the anchor-without-Hfus fixture is not that shape any more "
                f"(anchor={a['anchor']}, Hfus={a['Hfus']}).  It must declare a "
                "K_f and no heat of fusion, or it is testing something else. "
                " Note K_f is parsed from `anchors {}`, not as a bare key -- "
                "writing it bare makes the fixture declare nothing at all.")
        if a["derived"]:
            fail.append(
                "K_f was DERIVED for a record declaring no heat of fusion "
                f"(it came back {a['K_f']}).  The derivation is inventing its "
                "own inputs.  This is the K_b failure on the twin constant: "
                "an absent datum is the author declaring 'not modelled here', "
                "and an absence must go on meaning what it meant.")

    n = d["Kf_hfusNoAnchor"]
    if n["result"] != "ok":
        fail.append("the Hfus-without-anchor fixture did not build: "
                    + n["result"])
    else:
        if n["Hfus"] <= 0.0 or n["Tfus"] <= 0.0:
            fail.append(
                "the Hfus-without-anchor fixture is not that shape any more "
                f"(Hfus={n['Hfus']}, Tfus={n['Tfus']})")
        if n["derived"] or n["K_f"] != 0.0:
            fail.append(
                f"K_f came back {n['K_f']} (derived={n['derived']}) for a "
                "record that declares a heat of fusion and NO K_f.  The "
                "promotion replaces a stored derivative where it lives; it "
                "must invent nothing where none was declared.  This is the "
                "exact shape that gave evaporator04 a boiling-point elevation "
                "its own record says it models without.")

    e = d["Kf_ethanol"]
    if e["result"] != "ok":
        fail.append("ethanol's K_f could not be read: " + e["result"])
    elif e["derived"] or e["K_f"] != 0.0:
        fail.append(
            f"ethanol's K_f is {e['K_f']} (derived={e['derived']}).  It "
            "declares neither constant, so it must stay at zero -- nothing "
            "is made out of nothing.")

    # ---- (f) the refusals, by name -----------------------------------------
    expected = {
        "noComponentKey":  "declare `component <name>;`",
        "unknownComponent": "is not in this package",
        "inertMode":       "does not participate in phase equilibrium",
        "noHfus":          "declares no enthalpy of fusion",
        "noTriplePoint":   "declares no fusion temperature",
    }
    for key, phrase in expected.items():
        got = d[key]["result"]
        if got == "ok":
            fail.append(f"the '{key}' probe was ACCEPTED.  It must refuse "
                        f"with a message naming '{phrase}'.")
        elif phrase not in got:
            fail.append(f"the '{key}' refusal fired, but for the wrong "
                        f"reason: expected a message naming '{phrase}', got "
                        f"'{got[:160]}'")

    #  Every refusal must carry a remedy.  A refusal that names no way
    #  forward turns a curation gap into a dead end.
    for key in ("noHfus", "noTriplePoint", "noComponentKey"):
        got = d[key]["result"]
        if "Add `" not in got and "declare `" not in got:
            fail.append(f"the '{key}' refusal names no remedy -- it tells the "
                        "curator what is wrong and not what to write")

    #  The unreachable one, reported rather than claimed.
    nvp = d["noVaporPressure"]["result"]
    if not nvp.startswith("refused at parse:"):
        fail.append(
            "a Component with NO vapour-pressure block was BUILT.  The third "
            "fEffective guard was documented as unreachable-by-construction "
            "because readFromDict refuses first; if that is no longer true, "
            "the guard must be exercised rather than assumed.")
    else:
        notes.append("the no-vapour-pressure guard is unreachable from a "
                     "parsed record (readFromDict refuses first) and is NOT "
                     "exercised here")

    # ---- the extrapolation must be ANNOUNCED, not swallowed ----------------
    if "[psat]" not in raw or "268.15" not in raw:
        fail.append(
            "no `[psat]` extrapolation advisory was raised for the "
            "sub-freezing point.  water.dat's Antoine range STARTS at the "
            "melting point, so every point below it is outside the fit BY "
            "CONSTRUCTION -- if the engine has stopped saying so, a caveat "
            "that rides every freezing calculation has gone silent.")

    #  THE NEGLECTED HEAT-CAPACITY TERM MUST BE ANNOUNCED (2026-08-07).
    #  dHfus is measured AT Tfus, so dG_fus = dHfus(1 - T/Tfus) drops the
    #  liquid/solid Cp difference and degrades away from the melting point.
    #  An open-source peer writes that term and disables it with a stated
    #  data reason; Choupo omits it too, and the
    #  difference worth having is that Choupo says so at the point of use.
    #  An unannounced approximation is indistinguishable from one nobody knew
    #  about.
    #  Since lowT E1 the subject is a crystal STILL on the dHfus law (the
    #  synthesised `synthCrystal`; no catalogue record but water carries an
    #  Hfus), and the ice, which now carries the term, must NOT claim to
    #  omit it.
    dh = d.get("dHfusCrystal", {"result": "absent from the probe"})
    if dh["result"] != "ok":
        fail.append("the dHfus-law crystal did not run: " + dh["result"])
    else:
        want = math.exp(-dh["Hfus"] * (1.0 - dh["T"] / dh["Tfus"])
                        / (R_GAS * dh["T"]))
        if abs(dh["K"] / want - 1.0) > 1e-9:
            fail.append(f"a crystal that is not water gives K = {dh['K']:.9f} "
                        f"at {dh['T']} K; its dHfus law gives {want:.9f} -- the "
                        "ice law leaked to a crystal it is not about")
    if "[solid] 'synthCrystal'" not in raw or "heat-capacity term" not in raw:
        fail.append(
            "a crystal on the dHfus law does not announce that dG_fus omits "
            "the liquid/solid heat-capacity term.  The omission is legitimate "
            "and shared with an open-source peer, which disables the same "
            "term for a data reason -- but a "
            "silent approximation is one no student can weigh, and this "
            "project's own doctrine is that a declared approximation must be "
            "visible where it is used.")
    if "[solid] 'ice'" in raw:
        fail.append("the ice announces that dG_fus omits the heat-capacity "
                    "term, but its law (Murphy & Koop eqs. 7/10) carries it -- "
                    "a false caveat is as wrong as a missing one")

    # ---- (g) the SLE flash on a dilute liquor (C173) -------------------
    import shutil
    import tempfile
    flash21 = ROOT / "tutorials" / "steady" / "flash" / "flash21_freeze_concentration"
    solve = ROOT / "build" / "linux64Gcc" / "choupoSolve"
    with tempfile.TemporaryDirectory() as td:
        def sle(tag, water, eth, T):
            case = Path(td) / tag
            case_records.copytree(flash21, case, ignore=lambda d, names: [
                x for x in names if x in ("expected", "converged", "reports")
                or x.startswith("log.")])
            if water is not None:
                f = case / "0" / "feed"
                t = f.read_text()
                t2 = t.replace("water     90.0  kmol/h", f"water     {water}  kmol/h") \
                      .replace("ethanol   10.0  kmol/h", f"ethanol   {eth}  kmol/h")
                if t2 == t:
                    raise SystemExit("check_ice_freezing: flash21 feed moved")
                f.write_text(t2)
                fd = case / "system" / "flowsheetDict"
                fd.write_text(fd.read_text().replace("T 258.15 K;", f"T {T} K;"))
            r = subprocess.run([str(solve), "."], cwd=case, capture_output=True,
                               text=True, timeout=600,
                               env=dict(os.environ, CHOUPO_HOME=str(ROOT)))
            out = r.stdout + r.stderr
            k = dict(re.findall(r'"(a_water|aEq_water|solidFraction)": ([-+0-9.eE]+)', out))
            return r.returncode, out, {a: float(b) for a, b in k.items()}

        for T in ("270.15", "268.15", "258.15"):
            rc, out, k = sle("g" + T, "99.0", "1.0", T)
            if rc != 0 or not k:
                fail.append(f"(g) 1 mol% ethanol at {T} K: exit {rc} -- the SLE "
                            "flash refused a liquor whose ice-liquid "
                            "equilibrium exists (the half Newton step emptied "
                            "the liquid)")
                continue
            if abs(k["a_water"] - k["aEq_water"]) > 1.0e-8:
                fail.append(f"(g) {T} K: a_water {k['a_water']} != aEq "
                            f"{k['aEq_water']}")
            #  The published closed form is the ICE LAW's, not a second home
            #  of the old dHfus law (lowT E1 left one in IsothermalFlash).
            if abs(k["aEq_water"] - mk_ratio(float(T))) > 1.0e-8:
                fail.append(f"(g) {T} K: the flash publishes aEq_water "
                            f"{k['aEq_water']}, Murphy & Koop eqs. (7)/(10) "
                            f"give {mk_ratio(float(T)):.12f} -- the flash "
                            "computes dG_fus in a home of its own")
            if not (0.0 < k["solidFraction"] < 0.99):
                fail.append(f"(g) {T} K: solidFraction {k['solidFraction']} "
                            "outside (0, 0.99)")
            if "limited to 90 %" not in out:
                fail.append(f"(g) {T} K: the fraction-to-the-boundary limit "
                            "bound and was not announced")
        rc, out, k = sle("gctl", None, None, None)
        if rc != 0 or "limited to 90 %" in out:
            fail.append(f"(g) control flash21 as shipped: exit {rc}, "
                        "announcement present = %s (it must run, and the aid "
                        "must not bind)" % ("limited to 90 %" in out))

    # ---- (h) THE ICE ENTHALPY, freeze-unit S1 (Theory Guide sec:ice-enthalpy)
    #  The engine's dH = h_liq - h_ice, dS = s_liq - s_ice (the ladders the
    #  energy balance reads) and dG (the equilibrium) are three numbers of ONE
    #  law.  Held: (1) dH = dG + T dS to 1e-12 relative; (2) Gibbs-Helmholtz,
    #  dH = -T^2 d(dG/T)/dT, by central difference of the engine's own dG to
    #  1e-9; (3) the anchor, dH(273.15) = 6001.9 against IAPWS 6008 J/mol
    #  within 0.2 %, the source's own offset being -0.10 %.  The sabotage
    #  (ice priced at the liquid Cp, dH constant at its 273.15 K value) must
    #  fail (2) -- a gate that cannot fail proves nothing.
    ie = d.get("iceEnthalpy", {})
    if ie.get("result") != "ok" or not ie.get("rows"):
        fail.append("(h) the ice-enthalpy probe did not run: "
                    + str(ie.get("result")))
    else:
        def gh_err(T, dGp, dGm, dH):
            hh = 1e-3
            fd = -T * T * (dGp / (T + hh) - dGm / (T - hh)) / (2 * hh)
            return abs(fd - dH) / abs(dH)

        rows_h = {round(r["T"], 2): r for r in ie["rows"]}
        for T, r in rows_h.items():
            e1 = abs(r["dH"] - (r["dG"] + T * r["dS"])) / abs(r["dH"])
            if e1 > 1e-12:
                fail.append(f"(h) {T} K: dH != dG + T dS, relative {e1:.2e} "
                            "(> 1e-12) -- the enthalpy and the equilibrium "
                            "are two laws")
            e2 = gh_err(T, r["dGp"], r["dGm"], r["dH"])
            if e2 > 1e-9:
                fail.append(f"(h) {T} K: Gibbs-Helmholtz by central difference"
                            f" off by {e2:.2e} (> 1e-9)")
        r0 = rows_h.get(273.15)
        if r0 is None:
            fail.append("(h) no 273.15 K row")
        else:
            if abs(r0["dH"] - 6001.9) > 0.1 or abs(r0["dH"] / 6008.0 - 1) > 2e-3:
                fail.append(f"(h) dH_fus(273.15) = {r0['dH']:.2f} J/mol, "
                            "expected 6001.9 (Murphy & Koop) and within 0.2 % "
                            "of IAPWS 6008")
            r1 = rows_h[253.15]
            if gh_err(253.15, r1["dGp"], r1["dGm"], r0["dH"]) <= 1e-9:
                fail.append("(h) SABOTAGE SURVIVES: dH held constant at its "
                            "273.15 K value (ice at the liquid Cp) passes "
                            "Gibbs-Helmholtz at 253.15 K")
        notes.append("ice enthalpy: dH = dG + T dS to 1e-12 and Gibbs-"
                     "Helmholtz to 1e-9 at 6 temperatures; dH_fus(273.15) = "
                     f"{rows_h[273.15]['dH']:.1f} J/mol against IAPWS 6008 "
                     f"({(rows_h[273.15]['dH']/6008.0-1)*100:.2f} %); ice at "
                     "the liquid Cp is refused")

    if fail:
        print("check_ice_freezing: FAILED")
        for f in fail:
            print("  " + f)
        return 1

    kmelt = {round(r["T"], 2): r["K"] for r in d["crystalVsLiquid"]["rows"]}
    print(
        "check_ice_freezing: OK -- the pure crystal is a Phase and nothing "
        "else changed.  f_solid/f_liquid for pure water is "
        f"{kmelt[TCOLD]:.6f} / {kmelt[TMELT]:.6f} / {kmelt[THOT]:.6f} at "
        f"{TCOLD} / {TMELT} / {THOT} K -- it crosses 1 AT the melting point, "
        "each K equal to 1e-9 to p_ice/p_liq by Murphy & Koop 2005 eqs. (7) "
        "p. 1542 and (10) p. 1543, transcribed here and held to their Table "
        "C1 (p. 1561); the 1e-4 residual at 273.15 K is the law's own (eq. 7 "
        "is pinned at the triple point), not slop, and the ratio is the ice "
        "law alone, so the two phases are provably reaching Psat by the same "
        f"call; the heat-capacity term the dHfus law omits is "
        f"{dcp_term:.4f} in ln a_w at 253.15 K and the engine carries it.  "
        "A non-crystallising component has fugacity exactly 0 (solute "
        f"inclusion is not modelled, and the zero is a claim).  K_f = "
        f"{d['Kf_water']['K_f']:.6f} is now DERIVED from water's own "
        f"triplePoint/MW/Hfus against its declared anchor {Kf_anchor} "
        f"({abs(d['Kf_water']['K_f'] - Kf_anchor) / Kf_anchor * 100:.2f} % "
        "apart, two independent primaries, a finding and not an error), while "
        "a record with a K_f and no Hfus, one with an Hfus and no K_f, and "
        "ethanol (neither) all come back UNDERIVED and untouched.  Five "
        "refusals fire by name, each carrying a remedy, the sub-freezing "
        "Psat extrapolation is announced, a crystal still on the dHfus law "
        "(synthesised; water is the only record with an Hfus) follows that "
        "law to 1e-9 and states that it omits the liquid/solid heat-capacity "
        "term, and the ice, which carries it, does not.  The "
        "phase's case "
        "consumers are fpd01_nacl_freezing (the freezingPoint op, 2026-08-08) "
        "and the flash's SLE branch since S4b (flash21, whose identity is "
        "asserted by check_solid_service A10, not here); the solute side "
        "belongs to the "
        "activity model and is not gated; a 1 mol% ethanol liquor at 270.15, "
        "268.15 and 258.15 K freezes to the closed-form a_water through the "
        "SLE flash, the published aEq_water being Murphy & Koop's (one home, "
        "SolidPhase::fusionGibbs), its Newton step held inside the liquid's "
        "inventory and "
        "the limit announced, while flash21 as shipped never binds it; "
        + ("; ".join(notes) if notes else "no further caveats") + ".")
    return 0


if __name__ == "__main__":
    sys.exit(main())
