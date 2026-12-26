#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""Gate: the batch diafilter conserves matter, and its washout law is falsifiable.

    bin/curate/check_diafiltration.py

WHY THIS EXISTS.  `batchDiafilter` is the tree's first batch membrane, and it
carries two claims that are easy to make and easy to get quietly wrong.

THE FIRST IS CONSERVATION, and it is not free here.  Most batch vessels are
closed: whatever is in them stays, and a mass balance closes by construction.
This one is OPEN in both directions at once -- permeate leaves continuously
and, in constant-volume mode, make-up solvent arrives continuously -- so its
ledger has to agree with the state the integrator accepted, on two boundary
flows, at every step.  The first version re-integrated the flux with a
first-order quadrature to build those records while the state was advanced by
the adaptive stiff sweep, and the two disagreed at O(dt): the element closure
came out at 1.9e-3 instead of machine precision.  Worse, the first version did
not declare the make-up solvent AT ALL, and the campaign balance reported 4996
kg of unaccounted mass -- the balance was right and the unit was wrong.

Both are fixed by making the permeated VOLUME an integrated state and reading
every record as a DIFFERENCE against the accepted inventory.  This gate pins
the result of that, because "it closed when I looked" is not a contract.

THE SECOND IS THE LESSON.  The classical constant-volume washout law

    c/c_0 = exp( -(1 - R) N ),    N = diavolumes

is derived assuming the rejection R is CONSTANT.  It is not: as the poorly
rejected solute leaves, the retentate's osmotic pressure falls, the flux
rises, and the observed rejection moves with it.  The unit publishes the
actual washout beside the idealisation evaluated from THIS RUN's own initial
R, so a student can see where the hand derivation stops being safe.

That comparison is only worth publishing if it is REAL, and a gate is the only
thing standing between "the model disobeys the ideal law" and "the two numbers
were computed from each other".  So this gate recomputes the idealisation
independently, in Python, from the run's own published R_initial and
diavolumes -- and then requires the actual to DIFFER from it, in the direction
the physics dictates.

WHAT THIS GATE CHECKS.

  (a) MATTER IS CONSERVED TO MACHINE PRECISION, on a case that both drinks
      and discharges.  The element closure must be at machine level, not
      merely inside a tolerance -- an open vessel whose ledger is a
      difference against its own accepted state has no reason to be
      approximate, and a loose bound here would hide the O(dt) defect that
      provoked this gate.

  (b) THE MAKE-UP SOLVENT IS DECLARED, as a boundary intake in the ledger.
      Without this arm the unit could conserve mass by simply not drinking.

  (c) THE IDEALISATION IS RECOMPUTED HERE, not compared with itself.
      exp(-(1 - R_initial) * N) is evaluated in Python from the run's own two
      published numbers and must reproduce the published `washoutIdeal_`.

  (d) THE TWO CURVES ACTUALLY PART, and in the right direction.  The observed
      rejection RISES over this run, so the real washout must be SLOWER than
      the constant-R law -- actual > ideal.  A model that happened to obey the
      idealisation exactly would make the case pedagogically pointless and is
      failed here rather than shipped as a lesson.

  (e) THE REJECTION MOVES.  The whole argument rests on R not being constant,
      so R_final != R_initial is required for the poorly-rejected solute.

  (f) THE DISCRIMINATION IS REAL: the well-rejected solute is retained and the
      poorly-rejected one is not.  Without it the case would pass just as
      happily if the membrane rejected everything equally.

  (g) A DECLARED FOULING LAW BITES (diafilter02, the same operation): see
      the arm itself.  (h) THE FOULING REFUSALS FIRE, on cases built here.

  (i) THE CAMPAIGN'S TIME-AVERAGED REJECTION is rebuilt from OTHER numbers
      (C157c, 2026-10-25).  The spiral module states a stage's rejection as
      a SPATIAL average (the channel's mixed permeate against the inlet
      feed); a batch campaign's is a TIME average, and the unit publishes
      per solute c_permPooled = (n0 - n)/V_perm, c_bMeanPerm = INTEGRAL c_b
      dV_perm / V_perm, c_bInitial = n0/V0, R_avg = 1 - c_permPooled/
      c_bMeanPerm and R_avgVsInitialFeed = 1 - c_permPooled/c_bInitial.
      Here: the identities from the inventory (n_final, recovery, V_initial,
      V_permeated); c_bInitial against the trajectory's first row; on
      diafilter01 and on diafilter03 (DSPM-DE in concentration mode) the
      integral against a Simpson quadrature of c_b * Q_p on the
      published trajectory; R_avg inside the range of R_obs (it is their
      weighted mean); and the ordering each mode dictates -- the pooled
      permeate against the charge lies BELOW R_avg when the retentate
      concentrates and ABOVE it when the solute is washed out.  The witness
      must also SAY that DSPM-DE solved its pore and that the sweep was
      Rosenbrock23, so a solution-diffusion run under a DSPM-DE name cannot
      pass.

  (j) RESTART IDENTITY (C708).  The volume a run prints is the volume of the
      moles it prints beside it.  Each shipped case is restarted from its
      own last written holdup, for one write interval, and the restart's
      V_initial_m3 must be the parent's V_final_m3 to 1e-9.  Until 2026-12-26
      the unit asked for the retentate's density ONCE, at the charge, and
      closed every later volume on it: diafilter04 printed 45.30 L for a
      liquid that diafilter04b, started from the same moles, measured as
      44.49 L -- 1.8 % on the volume, the concentration and the flux, visible
      only when a second run read the first.

  (k) CHAIN IDENTITY, from the tracked files alone.  diafilter04b's holdup is
      diafilter04's end state: the moles of its `0/` file against 04's golden
      `n_*_final`, and its golden V_initial_m3 against 04's V_final_m3, 1e-6.

  (l) THREE LIQUIDS, THREE DENSITIES, ONE MASS.  The make-up is the pure
      solvent: m_diafiltrate_kg over the volume that entered must be the
      density the run's source table prints for water alone.  And the two
      masses the user can read twice agree: m_permeated_kg with the campaign's
      mass_kg_external_out, m_diafiltrate_kg with its mass_kg_amend_in, 1e-9.
      The level of a constantVolume run does not drift (V_drift_rel, 1e-9:
      the shipped liquids mix with additive volumes).

  (m) THE FIXED STEP IS THE RK4 THE BANNER ANNOUNCES.  diafilter01 without its
      `timeStepping adaptive;`, at deltaT 4 s, against the shipped run, 1e-6.
      The unit used to answer "fixed RK4" with an explicit Euler step (1.4e-3
      on the salt kept, at 1 s).  And the same on diafilter02: the fouling
      resistance of a stage used to be read at the last ACCEPTED permeated
      volume, so a fouled run was first order in its step whatever integrated
      it, and the error control could not see it -- 3.6e-3 on the volume
      permeated in 160 s, at rtol 1e-9 and at rtol 1e-12 alike.

  (n) WHERE VOLUMES DO NOT ADD.  A brine priced by its solution record (built
      here from diafilter01): the run must SAY that the volumes do not add,
      its level must drift, and arms (a), (j) and (l) must hold on it.  The
      shipped cases all have additive volumes, so without this fixture the
      unit's other route would be exercised by nothing.

  (o) ONE RUN EQUALS THE CHAIN (C709).  diafilter05 concentrates and then
      washes in one vessel, its recipe setting `diafiltrateRatio` from 0 to 1
      at 18487 s.  Its first arc against diafilter04 and its second against
      diafilter04b, which starts from 04's last moles: every number the two
      sides share, 1e-6.  The switch is AT its time (arc 1 ends and arc 2
      begins at 18487 s, to the digit), the arcs add up to the run, the make-up
      weighs what water weighs over arc 2's volume, and the ideal amount kept
      is recomputed here, exp[-(1 - R0)(N + ln(V0/V))].

  (p) A RATIO BETWEEN 0 AND 1, against its closed form.  diafilter04's charge
      at Q_d = 0.5 Q_p for twice its clock.  The volume obeys the same law at
      half the speed, so it ends where diafilter04 ends; and with b = S c_g /
      ((1 - S) m_PEG), the diavolumes are ln(V0/V) and the salt kept is
      [(1 + b V)/(1 + b V0)]^2.  A second fixture goes 0 -> 0.5 -> 0: the
      make-up of the middle arc must survive the switch that ends it.

  (q) A TRANSFER IS NOT PERMEATE.  A charge into diafilter01 at 80 s, and half
      of it drawn at 80 s: the elements close at machine level, no solute is
      recovered beyond what was charged, and the permeate's mass is the
      ledger's.  Until C709 the charge left the balance open (worst element
      2.5e-3, the lost salt booked as water) and the draw was permeate twice.

  (r) WHAT A RECIPE MAY NOT DO is refused by name: `key mode`, a ratio of 2,
      another key, and a continuous feed from another vessel's `dischargeTo`.

  (s) A RECIPE'S `when` ACTS WHERE IT HAPPENS (C1009 E2).  diafilter05's switch
      asked by the concentration it had at 18487 s, instead of by that clock,
      must land on 18487 s within the tolerance the run states.  It must land
      there whatever the write interval (60 s or 600 s: the switch used to wait
      for the next written row).  diafilter06 as shipped switches at C* =
      c_gel/e: its instant against the quadrature of the gel law made here, and
      its end, asked at 20 mg/L of salt, against N = J A t/V and the kept salt.
      The product the case leaves has the salt that was asked, and polymer at C*.
      A third fixture concentrates again after the wash, to 200 g/L: three
      arcs, three conditions, and the salt of the PRODUCT is above the salt of
      the vessel when the wash ended (design C1009, R10).

  (u) WHAT A `when` AND AN `end` MAY NOT DO, refused by name: a quantity the
      vessel does not publish, a value with a unit on a column that has none, a
      `tolerance` under a fixed step, `end` with a vessel, an `end` that
      already holds at the start.  And an `end` that never comes must say that
      t_end is not the time to the target.  Under a fixed step the event acts
      at the end of its step, less than deltaT late, as it always did.

  (v) WHERE TO WASH, for the solute that forms a gel (C1009 E5).  On the four
      gel cases every row of `cJ_PEG20000` is the row's own concentration
      times its own flux, and `c_gelOverE_` is c_gel/e; the cases that use no
      gel law publish none of it.  diafilter04 let run past C* must find its
      largest c J at C*, worth k C*, whatever the write interval (60 s or
      3000 s): the maximum is the law's, not the largest row's.  The shipped
      cases stop at C* or just short of it, so they must say that no maximum
      was passed.  And at a pressure of 0.4 bar the flux still belongs to the
      pressure at C*: the largest c J sits at the corner where the gel limit
      takes over, c = c_gel exp(-A_w dP/k), and NOT at c_gel/e.

WHAT THIS GATE DOES **NOT** COVER, stated so its green line cannot imply it.
Nothing here is validated against a measured diafiltration -- the NF270
permeabilities and pore parameters are the records' own case-fitted
pedagogical sets (`provenance fittedToCase`) and this gate makes no claim
about a real element.  No fouling arm uses measured fouling data; the tree
carries none.  The densities themselves are the package's, gated elsewhere:
here they are only required to be ONE value per liquid.  A recipe charge at
another temperature is refused by the unit and no arm tests it.  A make-up
ratio above 1 is refused; the unit has no vessel capacity.  SDEM runs in the batch vessel (verified by hand on a probe, C157c) but no corpus case carries it.  The
`concentration` mode's absent washout comparison (a different law) rests on
the source.  And the film coefficient is DECLARED by the case, so nothing here tests
a polarisation CORRELATION: `k_film` is a constant and the Sherwood
correlations are never reached.  The `polarisation {}` POLICY is read (the
unit builds the shared Polarisation object like the steady module, so a
suction correction and ion coupling are available to it), but no corpus
diafiltration declares one, so no arm here exercises either.

SABOTAGE-VERIFIED 2026-08-25, eight times; OBSERVED output recorded below,
verbatim.

Sabotage 1 -- `takeContinuousIntake` returns nothing, so the vessel drinks in
silence.  This IS the defect the first run of the case had:

    check_diafiltration: FAILED
      the element closure is 0.845112689669, above the machine-level bound 1e-12 ...
      the mass closure is 0.844644886847, above 1e-12
      no `externalIntake` record: the vessel is in constant-volume mode, so it drinks make-up solvent at the permeate rate ...

Sabotage 2 -- the permeate ledger goes back to re-integrating the flux instead
of differencing the accepted inventory.  This is the arm this gate exists for,
and the magnitude is the point: the run still converges, still looks sane, and
closes 500x worse than the bound.

    check_diafiltration: FAILED
      the element closure is 0.000503112144406, above the machine-level bound 1e-12 ...
      the mass closure is 0.000502833792254, above 1e-12

    A tolerance of 1e-3 -- which reads generous for a mass balance -- would
    have passed this.  That is why (a) is pinned at machine level and not at
    a number that sounds careful.

Sabotage 3 -- `washoutIdeal` set to `washoutActual`, i.e. the comparison
computed from itself.  Both the independent recomputation AND the
must-differ arm fire, which is the point of having both:

    check_diafiltration: FAILED
      NaCl: the published washoutIdeal 0.5015289241 is not exp(-(1-R0) N) = 0.4969936895 recomputed here from the run's own R_initial 0.871400548 and diavolumes 5.436865705
      MgSO4: the published washoutIdeal 0.9921573497 is not exp(-(1-R0) N) = 0.9920202209 ...
      NaCl: the actual washout 0.501529 is not SLOWER than the constant-R idealisation 0.501529 ...

Sabotage 4 -- the published rejection frozen at its initial value, which is
the assumption the whole case exists to break:

    check_diafiltration: FAILED
      NaCl: the observed rejection did not move (R 0.87140054802 -> 0.87140054802). The entire lesson is that R is not a constant; if it is one here, the comparison in (d) is measuring rounding

Sabotage 6 -- a declared fouling law parsed and NOT honoured
(effectivePermeance returns the clean value):

    check_diafiltration: FAILED
      the effective permeance ended at 1 of clean -- a declared cake law that leaves the membrane unchanged is a block the engine parsed and did not honour
      the fouled run reached 5.437 diavolumes against the clean twin's 5.437 -- fouling must COST throughput, or it is not being applied
      the fouled run washed out MORE NaCl than the clean twin ...
      the fouled run's final flux is not below the clean twin's

Sabotage 7 -- the mechanism applied but never announced:

    check_diafiltration: FAILED
      the fouling law did not announce `fouling    Hermia` ...
      the fouling law did not announce `CAKE` ...
      the fouling law did not announce `declared because:` ...

Sabotage 8 -- `reason` stops being required, so a mechanism can be claimed
in silence.  IT SURVIVED THE FIRST TIME, and for a reason worth keeping:
the shipped witness DECLARES a reason, so removing the requirement changes
nothing about it.  A guard whose only case satisfies it is a guard nothing
tests.  Arm (h) now BUILDS the offending cases -- a fouling block with the
reason stripped, one asking for Hermia's `standard`, one asking for a law
nobody implemented -- and requires each to refuse AND to name why.  With
that arm present:

    check_diafiltration: FAILED
      probe `reason`: a case declaring a mechanism claimed with no stated reason RAN and exited 0 -- the refusal is not there

    This is the second arm in one day that could not fail until it was made
    to (see sabotage 1).  The lesson is not about this gate: a claim in an
    OK line -- "refuses by name" -- is not evidence, and the corpus will
    not supply the negative because a shipped case is by construction a
    valid one.

Sabotage 5 -- the DRIVER stops draining the intake (the unit is innocent).
Same signature as sabotage 1, which is correct and is why both exist: the
declaration can be lost on either side of the hook, and a gate that only
sabotaged the unit would not notice the driver dropping it.

    check_diafiltration: FAILED
      the element closure is 0.845112689669, above the machine-level bound 1e-12 ...
      no `externalIntake` record: ...

ARMS (j) (l) (m) (n), sabotage-verified 2026-12-26 on the tree they landed on:

  1. the retentate's density frozen at the charge (`rho0_` in `volumeOf` and
     in `evaluate`) -> (j) red on all five cases and the brine: a restart
     begins +5.6e-04 to -1.8e-02 away from the volume its parent ended at
     (diafilter04 -1.77e-02); (l) red on the level, which drifts by -9.7e-04
     on diafilter04b.  (k) reads tracked files, so it goes red only once such
     a unit's goldens are recorded -- as the ones before 2026-12-26 were.
  2. the make-up priced at the retentate's density (`w_in` and `makeUpMoles`)
     -> (l) red on the three constant-volume cases and the brine: "the make-up
     weighs 1016.9161 kg/m3 ... and water alone is 997.27308" on diafilter04b,
     whose level climbs by 7.4e-02.  The closure stays at round-off: both
     sides of the ledger carry the same wrong mass, which is why (l) exists.
  3. the fouling resistance of a stage read at the last accepted V_perm
     (`evaluate(n, Vperm_, false)`) -> (m) red on diafilter02 alone.

ARMS (o) (p) (q), sabotage-verified 2026-12-26; OBSERVED output, abridged:

  4. a change of ratio that does not close the stretch behind it (the line
     `VpermBanked_ = Vperm_` removed), so the new ratio prices the permeate of
     the arc before.  The elements still close: the permeate's record is a
     difference and takes the same excess water.
       diafilter05: the arcs' m_diafiltrate_kg do not add up to the run's 1129.48798
       diafilter05: the make-up weighs 6339.7269 kg/m3 over the volume that
         permeated in arc 2, and water alone is 997.27308
       ratios 0, 0.5, 0: mass_kg_amend_in 414.560045 is not half of arc 2's
         permeate in water, 101.105682 kg
  5. the make-up of the arc that ends dropped (`makeUpBanked_` not set).  The
     one run starts at ratio 0 and does not feel it; the 0, 0.5, 0 fixture
     stops: "5.50648 kmol of water appeared in the vessel".
  6. the ledger not re-based on a transfer (`nLastDischarge_[i] += dn` removed)
       a charge at 80 s: the run did not finish: ... 6.86573e-05 kmol of NaCl
         appeared in the vessel between two instants
       half drawn at 80 s: worst element 0.268 -- the transfer was booked as permeate
       half drawn at 80 s: m_permeated_kg 54.9246391 is not the ledger's 59.9408565
  7. the ideal as a ratio of CONCENTRATIONS (times V0/V, design C1009 R1)
       diafilter05: washoutIdeal_NaCl 0.0196341986 is not
         exp[-(1 - R0)(N + ln(V0/V))] = 0.000889948455

ARM (i), sabotage-verified 2026-10-25 (C157c); OBSERVED output, abridged:

Before the unit published the average (origin/main's engine, run against
this gate): every arm (i) witness fails on the missing key.

    tutorials/batch/membrane/diafilter01_nf_desalting: `R_avg_NaCl` is not published ...
    tutorials/batch/membrane/diafilter03_dspmde_batch: `R_avg_NaCl` is not published ...

Sabotage 9 -- the integrand is the PERMEATE concentration instead of the
bulk (dS/dt = c_p Q_p), so the "mean feed" is the pooled permeate itself
and every R_avg is zero.  The Simpson quadrature of the trajectory and the
weighted-mean bound both fire:

    diafilter03 NaCl: c_bMeanPerm 0.01062396667 is not the trajectory's INTEGRAL c_b Q_p dt / V_perm = 0.02909550425 ...
    diafilter03 NaCl: R_avg -1.110223e-15 lies outside the range of R_obs [0.55402304, 0.69119481] ...

Sabotage 10 -- the pooled permeate taken from the LAST instant's c_p
instead of the inventory difference (n0 - n)/V_perm:

    diafilter01 NaCl: c_permPooled = (n0 - n)/V_perm -- published 0.00125118244129, recomputed here 0.00182693130446
    diafilter03 NaCl: R_avg 0.27950642 lies outside the range of R_obs [0.55402306, 0.69119481] ...

ARMS (s) (u), sabotage-verified 2026-12-26; OBSERVED output, abridged:

  9. the driver never watches a condition inside the step (`watching` false):
     the switch waits for the write point, as it did before E2.
       (s) the switch asked by concentration, written every 60 s, was not located
       (s) diafilter06: the switch at C*, against the quadrature of the gel
         law [s]: the run gives 18540, by hand 18487.53422
       (s) diafilter06: the salt of the product [kmol/m3]: the run gives
         0.000339997066, by hand 0.00034221495
 10. the bracket of an event not closed (`while (false && b - a > tol)`):
       (s) written every 60 s, the switch asked at diafilter05's own
         concentration fell at 18491.7782 s and not at 18487 s (stated: at
         most 5.89 s late)
       (s) three arcs: the polymer of the product [kmol/m3]: 0.0100116687, by
         hand 0.01
 11. `end` that does not end (`recipeEnded = false`):
       (s) diafilter06: the salt of the product [kmol/m3]: the run gives
         5.05215412e-06, by hand 0.00034221495
       (u) under a fixed step of 20 s the event did not act at the end of its
         step: [(8028.602006, 5.29e-05)] against 20000
       (u) diafilter06_peg_nacl_to_targets_start: not refused by `at its start`

ARM (v), sabotage-verified 2026-12-26; OBSERVED output, abridged:

 12. no search between the rows (`gelMaximum` returns the largest row):
       (v) past3000: the largest c J is 1346.44317 g/(m2 h) at 110.363832 kg/m3
         by hand; the run says 1326.26057935 at 91.8146932189 (passed: 1)
 13. `cJ_max_passed_` 1 as soon as c J rose, with no fall after it:
       (v) diafilter05: c_gel/e is 110.363832 kg/m3 and the run stops short of
         a maximum; it says 110.363832351 and passed 1
 14. the concentration of c J one part in a thousand off the bulk's:
       (v) past60: the largest c J is 1346.44317 g/(m2 h) at 110.363832 kg/m3
         by hand; the run says 1347.78961241 at 110.474194869 (passed: 1)
     and the row arm, on every gel case.
"""

import csv
import case_records  # noqa: E402  (the probe copy has one home)
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "build" / "linux64Gcc"
CASE = "tutorials/batch/membrane/diafilter01_nf_desalting"
#  The SAME operation with a declared Hermia cake-law decline.  Everything
#  else is identical, so the difference between the two runs IS the fouling.
FOULED = "tutorials/batch/membrane/diafilter02_fouling_decline"
#  Batch CONCENTRATION on the DSPM-DE pore model, integrated by the
#  error-controlled sweep: the witness of the time-averaged rejection.
DSPMDE = "tutorials/batch/membrane/diafilter03_dspmde_batch"
DSPMDE_SALTS = ("NaCl", "MgSO4")

WASHED = "NaCl"      # poorly rejected: it must leave
RETAINED = "MgSO4"   # well rejected:  it must stay

#  Machine level, with room for the summation order -- not a tolerance.  Every
#  ledger record is a difference of accepted states, the solvent's included
#  (W_out = W_in - (n_w - n_w,previous)), so the balance is an identity on any
#  stepping (measured 3e-15 at worst over the seven cases).
CLOSURE_MAX = 1.0e-13

CONC = "tutorials/batch/membrane/diafilter04_peg_nacl_concentrate_wash"
WASH = "tutorials/batch/membrane/diafilter04b_peg_nacl_wash"
ONE_RUN = "tutorials/batch/membrane/diafilter05_peg_nacl_one_run"
TARGETS = "tutorials/batch/membrane/diafilter06_peg_nacl_to_targets"
SHIPPED = (CASE, FOULED, DSPMDE, CONC, WASH, ONE_RUN, TARGETS)
#  The one directory walk (last_holdup) reads the time directories of the gate's own
#  scratch copy of a case.  What the gate judges is the built engine on the seven cases.
SCAN_ROOTS = ("src", "tutorials/batch/membrane/diafilter*")
WHEN_S = 1.0e-4      # s: 1e-9 of error on c_b over d(ln c_b)/dt = 3.8e-4 1/s, times 40
SALT_TARGET = 3.4221495e-4   # kmol/m3: 20 mg/L of NaCl, diafilter06's end
SWITCH_S = 18487.0   # s, diafilter05's recipe and diafilter04's endTime
ONE = 1.0e-6         # one run against the chain: the integrator's own error
CLOSED = 5.0e-6      # a run at rtol 1e-9 against a closed form
C_GEL, SIEVING, M_PEG = 300.0, 0.99, 5.0000428   # kg/m3, -, kg (diafilter04)
SAME = 1.0e-9        # two readings of one quantity in one run, or a restart
CHAIN = 1.0e-6       # two tracked files written with nine digits or more
WATER_ALONE = "referenceEquation.IAPWS95"     # the source word of pure water

#  The time-averaged rejection is published from three integrated states:
#  the identities in arm (i) hold to round-off, and a Simpson quadrature of
#  c_b * Q_p on the witness's 5 s write grid reproduces the integral to the
#  trajectory's own printed precision (measured 5e-6).
IDENTITY_TOL = 1.0e-10
SIMPSON_TOL = 1.0e-4


def avg_failures(case, kk, traj_path, salts, mode, simpson):
    """Arm (i): rebuild the time-averaged rejection from OTHER numbers.

    The unit publishes, per solute, c_permPooled = (n0 - n)/V_perm,
    c_bMeanPerm = INTEGRAL c_b dV_perm / V_perm, c_bInitial = n0/V0,
    R_avg = 1 - c_permPooled/c_bMeanPerm and R_avgVsInitialFeed =
    1 - c_permPooled/c_bInitial.  Each is recomputed here from the inventory
    (n_final, recovery, V_initial, V_permeated) and the trajectory -- never
    read back from itself."""
    fl = []
    pre = "retentate."
    try:
        rows = list(csv.DictReader(open(traj_path)))
    except OSError:
        return [f"{case}: no trajectory.csv to cross-check"]
    for sp in salts:
        got, missing = {}, None
        for key in ("R_avg_", "R_avgVsInitialFeed_", "c_permPooled_",
                    "c_bMeanPerm_", "c_bInitial_", "recovery_", "n_"):
            name = key + sp + ("_final" if key == "n_" else "")
            if name not in kk:
                missing = name
                break
            got[key] = kk[name]
        if missing:
            fl.append(f"{case}: `{missing}` is not published -- the "
                      "campaign's time-averaged rejection has no home in "
                      "the result")
            continue
        n_f, rec = got["n_"], got["recovery_"]
        V0, Vp = kk.get("V_initial_m3"), kk.get("V_permeated_m3")
        if not (rec > 0 and V0 and Vp):
            fl.append(f"{case} {sp}: recovery/V_initial/V_permeated missing "
                      "or zero")
            continue
        n0 = n_f / rec
        for what, pub, mine in (
                ("c_bInitial = n0/V0", got["c_bInitial_"], n0 / V0),
                ("c_permPooled = (n0 - n)/V_perm", got["c_permPooled_"],
                 (n0 - n_f) / Vp),
                ("R_avg = 1 - c_permPooled/c_bMeanPerm", got["R_avg_"],
                 1.0 - got["c_permPooled_"] / got["c_bMeanPerm_"]),
                ("R_avgVsInitialFeed = 1 - c_permPooled/c_bInitial",
                 got["R_avgVsInitialFeed_"],
                 1.0 - got["c_permPooled_"] / got["c_bInitial_"])):
            #  A concentration is held RELATIVE; a rejection is a number of
            #  order one and held ABSOLUTE (a relative band on R near zero
            #  would compare round-off with round-off).
            scale = 1.0 if what.startswith("R_") else max(abs(mine), 1e-30)
            if abs(pub - mine) > IDENTITY_TOL * scale:
                fl.append(f"{case} {sp}: {what} -- published {pub:.12g}, "
                          f"recomputed here {mine:.12g}")
        cb = [float(r[pre + "c_b_" + sp]) for r in rows]
        qp = [float(r[pre + "Q_p_m3s"]) for r in rows]
        ro = [float(r[pre + "R_obs_" + sp]) for r in rows]
        tt = [float(r["t"]) for r in rows]
        #  The charge is the trajectory's first bulk concentration.
        if abs(cb[0] - got["c_bInitial_"]) > 1e-8 * cb[0]:
            fl.append(f"{case} {sp}: c_bInitial {got['c_bInitial_']:.10g} is "
                      f"not the trajectory's c_b at t = 0, {cb[0]:.10g}")
        #  The integral S = INTEGRAL c_b Q_p dt, by a quadrature of the
        #  gate's own on the published trajectory (where the write grid is
        #  even and uniform, which Simpson needs).
        if simpson:
            h = tt[1] - tt[0]
            f = [a * b for a, b in zip(cb, qp)]
            nint = len(f) - 1
            uniform = all(abs((tt[i + 1] - tt[i]) - h) < 1e-9 * h
                          for i in range(nint))
            if nint < 2 or nint % 2 or not uniform:
                fl.append(f"{case}: the trajectory grid is not even and "
                          "uniform -- Simpson cannot be applied; fix the "
                          "witness's writeInterval")
            else:
                I = h / 3.0 * (f[0] + f[-1] + 4 * sum(f[1:-1:2])
                               + 2 * sum(f[2:-1:2]))
                mean = I / Vp
                if abs(mean / got["c_bMeanPerm_"] - 1.0) > SIMPSON_TOL:
                    fl.append(
                        f"{case} {sp}: c_bMeanPerm {got['c_bMeanPerm_']:.10g} "
                        "is not the trajectory's INTEGRAL c_b Q_p dt / V_perm "
                        f"= {mean:.10g} (Simpson on the write grid) within "
                        f"{SIMPSON_TOL:g} -- the weight is not the permeate "
                        "rate, or the integrand is not the bulk concentration")
        #  R_avg is a weighted mean of R_obs (weights c_b Q_p).
        lo, hi = min(ro), max(ro)
        if not (lo - 1e-9 <= got["R_avg_"] <= hi + 1e-9):
            fl.append(f"{case} {sp}: R_avg {got['R_avg_']:.8g} lies outside "
                      f"the range of R_obs [{lo:.8g}, {hi:.8g}] -- a weighted "
                      "mean of R_obs cannot")
        #  The ordering the mode dictates: a concentrating retentate puts the
        #  pooled-permeate rejection BELOW R_avg, a washed-out one ABOVE it.
        ra, ri = got["R_avg_"], got["R_avgVsInitialFeed_"]
        if mode == "concentration" and not (ri < ra):
            fl.append(f"{case} {sp}: R_avgVsInitialFeed {ri:.8g} is not "
                      f"below R_avg {ra:.8g}, though the retentate "
                      "concentrated -- the pooled permeate was drawn from a "
                      "bulk richer than the charge")
        if mode == "constantVolume" and not (ri > ra):
            fl.append(f"{case} {sp}: R_avgVsInitialFeed {ri:.8g} is not "
                      f"above R_avg {ra:.8g}, though the solute was washed "
                      "out of the retentate")
    return fl


def result(out):
    """The run's result block, or None."""
    if "<<<Choupo:result-begin>>>" not in out:
        return None
    return json.loads(out.split("<<<Choupo:result-begin>>>")[1]
                         .split("<<<Choupo:result-end>>>")[0])


def differ(a, b, tol):
    return a is None or b is None or abs(a - b) > tol * max(abs(a), abs(b), 1e-30)


def edit(path, *subs):
    """Apply (pattern, replacement) pairs, each of which must match once."""
    txt = path.read_text()
    for pat, repl in subs:
        txt, n = re.subn(pat, repl, txt)
        if n != 1:
            raise RuntimeError(f"{path}: `{pat}` matched {n} times")
    path.write_text(txt)


def last_holdup(case_dir):
    """{component: kmol} of the last instant a run wrote."""
    last = max((d for d in case_dir.iterdir()
                if d.is_dir() and re.fullmatch(r"[0-9.]+", d.name)),
               key=lambda d: float(d.name))
    txt = (last / "internalStates" / "retentate").read_text()
    block = re.search(r"holdupMolar\s*\{(.*?)\}", txt, re.S).group(1)
    return {k: float(v) for k, v in re.findall(r"(\w+)\s+(\S+) kmol;", block)}


def write_holdup(case_dir, n):
    total = sum(n.values())
    edit(case_dir / "0" / "internalStates" / "retentate",
         (r"totalMoles\s+\S+;", f"totalMoles {total!r};"),
         *((rf"\n(\s+){k}\s+\S+;", rf"\n\g<1>{k} {v / total!r};")
           for k, v in n.items()))


def golden(case, unit):
    return {f[2]: float(f[3]) for f in
            (l.split() for l in open(ROOT / case / "expected"))
            if len(f) >= 5 and f[0] == "kpi" and f[1] == unit}


def liquid_failures(name, j, src, copy, run_at, constant_volume, additive=True):
    """Arms (j) and (l) on one finished run `j`, written in `src`; `copy(tag)`
    makes a fresh scratch case of it."""
    fl = []
    k, c = j["kpis"]["retentate"], j["kpis"]["campaign"]

    #  (j) the restart reads the volume the parent printed
    again = copy("restart")
    write_holdup(again, last_holdup(src))
    interval = re.search(r"writeInterval\s+([0-9.]+)",
                         (again / "system" / "controlDict").read_text()).group(1)
    edit(again / "system" / "controlDict",
         (r"endTime\s+[0-9.]+;", f"endTime {interval};"))
    out = run_at(again)
    rj = result(out)
    if rj is None:
        fl.append(f"{name}: the restart from its own last holdup did not run: "
                  + out[-400:])
    else:
        V = rj["kpis"]["retentate"]["V_initial_m3"]
        if differ(V, k["V_final_m3"], SAME):
            fl.append(f"{name}: the run ends at V_final_m3 {k['V_final_m3']:.10g} "
                      f"and a restart from the same moles begins at {V:.10g} "
                      f"({V / k['V_final_m3'] - 1:+.2e}) -- the volume printed is "
                      "not the volume of the liquid printed beside it")

    #  (l) the masses, each read twice
    for what, mine, theirs in (
            ("m_permeated_kg", k["m_permeated_kg"], c["mass_kg_external_out"]),
            ("m_diafiltrate_kg", k["m_diafiltrate_kg"],
             c.get("mass_kg_amend_in", 0.0))):
        if differ(mine, theirs, SAME):
            fl.append(f"{name}: {what} {mine:.10g} is not the campaign ledger's "
                      f"{theirs:.10g}")
    if not constant_volume:
        return fl
    water = [u for u in j["propertySources"]["used"]
             if u["property"] == "liquidDensity" and u["sourceId"] == WATER_ALONE]
    if len(water) != 1 or water[0]["valueMin"] != water[0]["valueMax"]:
        fl.append(f"{name}: the source table prints no single density of the "
                  "pure make-up solvent")
    else:
        rho = k["m_diafiltrate_kg"] / k["V_permeated_m3"]
        if differ(rho, water[0]["valueMin"], SAME):
            fl.append(f"{name}: the make-up weighs {rho:.8g} kg/m3 over the volume "
                      f"that entered, and water alone is {water[0]['valueMin']:.8g} "
                      "-- the make-up is priced as another liquid")
    drift = k["V_drift_rel"]
    if additive and abs(drift) > SAME:
        fl.append(f"{name}: the level drifted by {drift:.3g} though the volumes "
                  "of its liquids add")
    if not additive and abs(drift) < 1e-6:
        fl.append(f"{name}: the level did not drift ({drift:.3g}) though the "
                  "volumes of a brine do not add -- the unit did not ask the "
                  "package for its density")
    return fl


def one_run_failures(k, k4, k4b, water):
    """Arm (o): `k` is the one run, `k4` and `k4b` the two of the chain."""
    fl = []
    own = {"tStart_s", "tEnd_s", "diafiltrateRatio", "J_w_mean_LMH"}
    for arc, chain, who in (("arc1_", k4, "diafilter04"),
                            ("arc2_", k4b, "diafilter04b")):
        shared = [q for q in k if q.startswith(arc) and q[5:] in chain]
        if len(shared) < 9:
            fl.append(f"diafilter05: {arc} shares {len(shared)} numbers with {who}")
        for q in shared:
            #  a volume drift is round-off on both sides
            if (abs(k[q]) > SAME if q.endswith("V_drift_rel")
                    else differ(k[q], chain[q[5:]], ONE)):
                fl.append(f"diafilter05: {q} {k[q]:.9g} is not the {q[5:]} of "
                          f"{who}, {chain[q[5:]]:.9g} -- one run is not the chain")
        if own - {q[5:] for q in k if q.startswith(arc)}:
            fl.append(f"diafilter05: {arc} does not publish its clock and ratio")
    if not (k.get("arc1_tEnd_s") == k.get("arc2_tStart_s") == SWITCH_S):
        fl.append(f"diafilter05: the switch fell at {k.get('arc1_tEnd_s')} s, not "
                  f"at the recipe's {SWITCH_S:g} s")
    for q in ("V_permeated_m3", "diavolumes", "m_permeated_kg", "m_diafiltrate_kg"):
        if differ(k["arc1_" + q] + k["arc2_" + q], k[q], SAME):
            fl.append(f"diafilter05: the arcs' {q} do not add up to the run's {k[q]:.9g}")
    rho = k["m_diafiltrate_kg"] / k["arc2_V_permeated_m3"]
    if differ(rho, water, SAME):
        fl.append(f"diafilter05: the make-up weighs {rho:.8g} kg/m3 over the volume "
                  f"that permeated in arc 2, and water alone is {water:.8g}")
    mine = math.exp(-(1.0 - k["R_initial_NaCl"])
                    * (k["diavolumes"] + math.log(k["V_initial_m3"] / k["V_final_m3"])))
    if differ(mine, k["washoutIdeal_NaCl"], SAME):
        fl.append(f"diafilter05: washoutIdeal_NaCl {k['washoutIdeal_NaCl']:.9g} is not "
                  f"exp[-(1 - R0)(N + ln(V0/V))] = {mine:.9g}")
    return fl


def gel_clock(V, V0, area, k_film, steps=4000):
    """The time [s] the gel law takes from V0 to V, Simpson in ln V."""
    a, b = math.log(V), math.log(V0)
    h = (b - a) / steps
    f = [math.exp(a + i * h)
         / (area * k_film * math.log(C_GEL * math.exp(a + i * h) / M_PEG))
         for i in range(steps + 1)]
    return h / 3.0 * (f[0] + f[-1] + 4 * sum(f[1:-1:2]) + 2 * sum(f[2:-1:2]))


def located(out):
    """[(time, how late at most)] of the events a run says it located."""
    return [(float(t), float(w)) for t, w in re.findall(
        r"LOCATED at t = (\S+) s, at most (\S+) s late", out)]


def main():
    env = dict(os.environ, CHOUPO_HOME=str(ROOT))

    def run(case):
        r = subprocess.run([str(BUILD / "choupoBatch"), str(ROOT / case)],
                           capture_output=True, text=True, timeout=900, env=env)
        return r.stdout + r.stderr

    out = run(CASE)
    if "<<<Choupo:result-begin>>>" not in out:
        print("check_diafiltration: FAILED")
        print("  the case produced no result block:\n" + out[-1500:])
        return 1
    j = json.loads(out.split("<<<Choupo:result-begin>>>")[1]
                      .split("<<<Choupo:result-end>>>")[0])
    k = j["kpis"]["retentate"]
    camp = j["kpis"]["campaign"]
    failures = []

    # ---- (a) conservation, at machine level -------------------------------
    worst = camp.get("element_worst_closure_rel")
    if worst is None or worst > CLOSURE_MAX:
        failures.append(
            f"the element closure is {worst}, above the machine-level bound "
            f"{CLOSURE_MAX:g} -- an open vessel whose ledger is a difference "
            "against its own accepted state has no reason to be approximate; "
            "a re-integrated flux disagrees with the integrator at O(dt)")
    if camp.get("mass_closure_rel", 1.0) > CLOSURE_MAX:
        failures.append(
            f"the mass closure is {camp.get('mass_closure_rel')}, above "
            f"{CLOSURE_MAX:g}")

    # ---- (b) the make-up solvent is declared ------------------------------
    intake = [t for t in j.get("transfers", [])
              if t.get("kind") == "externalIntake"]
    if not intake:
        failures.append(
            "no `externalIntake` record: the vessel is in constant-volume "
            "mode, so it drinks make-up solvent at the permeate rate, and a "
            "vessel that consumes matter without declaring it reads to the "
            "campaign balance as one fabricating mass")
    elif not any(v > 0.0 for v in intake[0].get("dn", {}).values()):
        failures.append("the `externalIntake` record carries no matter")

    # ---- (c) the idealisation, recomputed here ----------------------------
    N = k.get("diavolumes", 0.0)
    if N <= 1.0:
        failures.append(f"the run reached only {N} diavolumes -- too few for "
                        "the washout comparison to mean anything")
    for sp in (WASHED, RETAINED):
        R0 = k.get("R_initial_" + sp)
        got = k.get("washoutIdeal_" + sp)
        if R0 is None or got is None:
            failures.append(f"{sp}: R_initial or washoutIdeal is not published")
            continue
        mine = math.exp(-(1.0 - R0) * N)
        if abs(mine - got) > 1.0e-9 * max(abs(mine), 1.0e-30):
            failures.append(
                f"{sp}: the published washoutIdeal {got:.10g} is not "
                f"exp(-(1-R0) N) = {mine:.10g} recomputed here from the run's "
                f"own R_initial {R0:.10g} and diavolumes {N:.10g}")

    # ---- (d) the curves part, in the direction the physics dictates -------
    a = k.get("washoutActual_" + WASHED)
    i = k.get("washoutIdeal_" + WASHED)
    if a is None or i is None:
        failures.append(f"{WASHED}: the washout pair is not published")
    elif not (a > i):
        failures.append(
            f"{WASHED}: the actual washout {a:.6g} is not SLOWER than the "
            f"constant-R idealisation {i:.6g}.  The observed rejection RISES "
            "over this run (the osmotic pressure falls as the salt leaves and "
            "the flux climbs), so more solute must remain than the law "
            "predicts.  If these two agree, the case teaches nothing")

    # ---- (e) the rejection is not a constant ------------------------------
    R0, Rf = k.get("R_initial_" + WASHED), k.get("R_final_" + WASHED)
    if R0 is None or Rf is None or abs(Rf - R0) < 1.0e-6:
        failures.append(
            f"{WASHED}: the observed rejection did not move (R {R0} -> {Rf}). "
            "The entire lesson is that R is not a constant; if it is one here, "
            "the comparison in (d) is measuring rounding")

    # ---- (f) the membrane discriminates -----------------------------------
    rw, rr = k.get("recovery_" + WASHED, 1.0), k.get("recovery_" + RETAINED, 0.0)
    if not (rw < 0.7):
        failures.append(f"{WASHED} was not washed out (recovery {rw:.4g}) -- "
                        "the poorly rejected solute must leave")
    if not (rr > 0.95):
        failures.append(f"{RETAINED} was not retained (recovery {rr:.4g}) -- "
                        "the well rejected solute must stay")

    # ---- (g) fouling: the declared decline actually bites ----------------
    fout = run(FOULED)
    if "<<<Choupo:result-begin>>>" not in fout:
        failures.append(f"{FOULED}: produced no result block")
        fk = {}
    else:
        fj = json.loads(fout.split("<<<Choupo:result-begin>>>")[1]
                            .split("<<<Choupo:result-end>>>")[0])
        fk = fj["kpis"]["retentate"]

        #  It must ANNOUNCE, with the mechanism and the author's reason.  A
        #  blocking law is a claim, and a claim made in silence is the
        #  no-silent-crutch violation this project exists to avoid.
        for want in ("fouling    Hermia", "CAKE", "declared because:"):
            if want not in fout:
                failures.append(
                    f"the fouling law did not announce `{want}` -- a blocking "
                    "law names a MECHANISM and must reach the reader with the "
                    "reason the author gave for it")

        #  The permeance must actually be LOST, and the run must feel it.
        aeff = fk.get("A_eff_over_A_w_final")
        if aeff is None or not (0.05 < aeff < 0.99):
            failures.append(
                f"the effective permeance ended at {aeff} of clean -- a "
                "declared cake law that leaves the membrane unchanged is a "
                "block the engine parsed and did not honour")

        #  And the CONSEQUENCE, which is the whole reason to model it: the
        #  same clock buys fewer diavolumes and leaves more solute behind.
        #  Compared against the clean twin, so the difference is the fouling
        #  and not a different operation.
        if k.get("diavolumes") and fk.get("diavolumes"):
            if not (fk["diavolumes"] < k["diavolumes"]):
                failures.append(
                    f"the fouled run reached {fk['diavolumes']:.4g} diavolumes "
                    f"against the clean twin's {k['diavolumes']:.4g} -- fouling "
                    "must COST throughput, or it is not being applied")
        if k.get("recovery_" + WASHED) and fk.get("recovery_" + WASHED):
            if not (fk["recovery_" + WASHED] > k["recovery_" + WASHED]):
                failures.append(
                    f"the fouled run washed out MORE {WASHED} than the clean "
                    "twin -- fewer diavolumes must leave more solute behind")

        #  The flux must turn round.  Without fouling this run's flux RISES
        #  (the osmotic pressure falls as the salt leaves); with it, the
        #  decline must overwhelm that, which is the observable a reader
        #  recognises from a real rig.
        if k.get("J_w_final_LMH") and fk.get("J_w_final_LMH"):
            if not (fk["J_w_final_LMH"] < k["J_w_final_LMH"]):
                failures.append(
                    "the fouled run's final flux is not below the clean twin's")

        #  Conservation must survive the extra model.
        fcamp = fj["kpis"]["campaign"]
        if fcamp.get("element_worst_closure_rel", 1.0) > CLOSURE_MAX:
            failures.append(
                f"the fouled run's element closure is "
                f"{fcamp.get('element_worst_closure_rel')}, above "
                f"{CLOSURE_MAX:g}")

    # ---- (i) the campaign's TIME-AVERAGED rejection, rebuilt here --------
    #  The batch counterpart of the spiral module's SPATIAL average (its
    #  R_obs is the channel's mixed permeate against the inlet feed).  On
    #  the constant-volume witness the washed-out salt orders one way; on
    #  the DSPM-DE concentration witness both salts order the other, and
    #  the integral is held to a quadrature of the published trajectory.
    failures += avg_failures(CASE, k, ROOT / CASE / "trajectory.csv",
                             (WASHED,), "constantVolume", simpson=True)

    dout = run(DSPMDE)
    dk = {}
    if "<<<Choupo:result-begin>>>" not in dout:
        failures.append(f"{DSPMDE}: produced no result block:\n"
                        + dout[-800:])
    else:
        dj = json.loads(dout.split("<<<Choupo:result-begin>>>")[1]
                            .split("<<<Choupo:result-end>>>")[0])
        dk = dj["kpis"]["retentate"]
        #  DSPM-DE, SOLVED, at every instant, under the error-controlled
        #  sweep -- not a solution-diffusion run under a DSPM-DE name.
        for want in ("transport DSPM-DE", "[DSPM-DE] pore SOLVED",
                     "Rosenbrock23"):
            if want not in dout:
                failures.append(f"{DSPMDE}: the run does not say `{want}` -- "
                                "the pore model or the error-controlled "
                                "sweep did not run")
        dc = dj["kpis"]["campaign"]
        if dc.get("element_worst_closure_rel", 1.0) > CLOSURE_MAX:
            failures.append(f"{DSPMDE}: element closure "
                            f"{dc.get('element_worst_closure_rel')} above "
                            f"{CLOSURE_MAX:g}")
        if not (dk.get("concentrationFactor", 0.0) > 2.0):
            failures.append(f"{DSPMDE}: concentration factor "
                            f"{dk.get('concentrationFactor')} -- the vessel "
                            "did not concentrate")
        #  The poorly rejected salt's rejection FALLS as the retentate
        #  concentrates: R is not the membrane's alone.
        r0, rf = dk.get("R_initial_NaCl"), dk.get("R_final_NaCl")
        if r0 is None or rf is None or not (rf < r0 - 1e-3):
            failures.append(f"{DSPMDE}: the NaCl rejection did not fall "
                            f"({r0} -> {rf}) as the retentate concentrated")
        failures += avg_failures(DSPMDE, dk, ROOT / DSPMDE / "trajectory.csv",
                                 DSPMDE_SALTS, "concentration", simpson=True)

    # ---- (h) the REFUSALS fire, on cases built here ----------------------
    #  Without these the gate would pass just as happily with the refusals
    #  deleted: the shipped witness declares a valid law AND a reason, so
    #  nothing in the corpus exercises either guard.  Sabotage 8 proved
    #  exactly that -- it removed the `reason` requirement and this gate
    #  said OK.
    probes = [
        ("reason", re.compile(r'\n\s*reason\s+"[^"]*";'), "",
         "reason", "a mechanism claimed with no stated reason"),
        ("law", re.compile(r'law\s+cake;'), "law      standard;",
         #  C259: the refusal used to call `standard` AND `complete`
         #  pore-INTERNAL; only standard blocking is (complete blocking seals
         #  the pore entrances).  It now names each law's own mechanism.
         "pore walls narrowing inside the membrane",
         "Hermia's `standard`, which this unit does not implement"),
        ("unknown", re.compile(r'law\s+cake;'), "law      wishful;",
         "unknown fouling law", "a law nobody implemented"),
    ]
    with tempfile.TemporaryDirectory() as td:
        for tag, pat, repl, want, why in probes:
            dst = Path(td) / ("probe_" + tag)
            case_records.copytree(ROOT / FOULED, dst)
            fd = dst / "system" / "flowsheetDict"
            txt = fd.read_text()
            new_txt = pat.sub(repl, txt, count=1)
            if new_txt == txt:
                failures.append(f"probe `{tag}`: could not build it -- its "
                                "anchor is gone from the witness, so the "
                                "refusal it tests is unproven")
                continue
            fd.write_text(new_txt)
            r = subprocess.run([str(BUILD / "choupoBatch"), str(dst)],
                               capture_output=True, text=True, timeout=900,
                               env=env)
            blob = r.stdout + r.stderr
            if r.returncode == 0:
                failures.append(
                    f"probe `{tag}`: a case declaring {why} RAN and exited 0 "
                    "-- the refusal is not there")
            elif want not in blob:
                failures.append(
                    f"probe `{tag}`: refused, but without saying `{want}` -- "
                    "a refusal that does not name its reason teaches nothing")

    # ---- (j) (l) the volume and the masses, on the shipped cases ----------
    with tempfile.TemporaryDirectory() as td:
        def scratch(source, tag):
            dst = Path(td) / f"{Path(source).name}_{tag}"
            case_records.copytree(ROOT / source, dst)
            return dst

        def run_at(d):
            r = subprocess.run([str(BUILD / "choupoBatch"), str(d)],
                               capture_output=True, text=True, timeout=900,
                               env=env)
            return r.stdout + r.stderr

        ran = {}                       # each case's KPIs in THIS run
        water_alone = None             # kg/m3, as diafilter04b prints it
        for case in SHIPPED:
            name = Path(case).name.split("_")[0]
            src = scratch(case, "run")
            out = run_at(src)
            cj = result(out)
            if cj is None:
                failures.append(f"{name}: produced no result block: " + out[-400:])
                continue
            ran[name] = cj["kpis"]["retentate"]
            if name == "diafilter04b":
                water_alone = next(u["valueMin"] for u in cj["propertySources"]["used"]
                                   if u["sourceId"] == WATER_ALONE)
            closed = cj["kpis"]["campaign"]["element_worst_closure_rel"]
            if closed > CLOSURE_MAX:
                failures.append(f"{name}: element closure {closed}, above "
                                f"{CLOSURE_MAX:g}")
            def again(tag, c=case):
                d = scratch(c, tag)
                if c == TARGETS:       # it restarts where its recipe has ended
                    edit(d / "system" / "flowsheetDict", (r"(?s)\nrecipe\s*\(.*\Z", "\n"))
                return d
            failures += liquid_failures(
                name, cj, src, again, run_at,
                "constantVolume" in (src / "system" / "flowsheetDict").read_text())

        # ---- (o) one run against the chain --------------------------------
        if {"diafilter04", "diafilter04b", "diafilter05"} <= set(ran):
            failures += one_run_failures(ran["diafilter05"], ran["diafilter04"],
                                         ran["diafilter04b"], water_alone)

        def recipe(d, *events, vessel="", hold="0.2"):
            """Give a scratch case a recipe and, if named, a second vessel."""
            fd = d / "system" / "flowsheetDict"
            txt = fd.read_text().rstrip()
            assert txt.endswith(");")
            if vessel:
                h = (d / "0" / "internalStates" / "retentate").read_text()
                h = h.replace('"retentate"', f'"{vessel}"').replace(
                    "equipment   batchDiafilter", "equipment   batchAccumulator")
                (d / "0" / "internalStates" / vessel).write_text(
                    re.sub(r"totalMoles\s+\S+;", f"totalMoles {hold};", h))
                txt = (txt[:-2] + f"    {{ name {vessel}; type batchAccumulator; }}\n);")
            fd.write_text(txt + "\n\nrecipe\n(\n    " + "\n    ".join(events) + "\n);\n")
            return d

        def ratio(t, value, key="diafiltrateRatio"):
            return (f"{{ time {t}; action setParameter; unit retentate; key {key}; "
                    f"value {value}; }}")

        # ---- (s) a `when` acts where it happens ----------------------------
        def ask(quantity, op, value, action, extra=""):
            return (f"{{ when {{ unit retentate; quantity {quantity}; op {op}; "
                    f"value {value!r}; {extra} }} action {action}; }}")

        def asked(tag, *events, **control):
            """diafilter06's vessel with this recipe and these controlDict entries."""
            d = scratch(TARGETS, tag)
            edit(d / "system" / "flowsheetDict", (r"(?s)\nrecipe\s*\(.*\Z", "\n"))
            for key, value in control.items():
                edit(d / "system" / "controlDict", (rf"{key}\s+[^;]+;", f"{key} {value};"))
            return recipe(d, *events)

        wash = "setParameter; unit retentate; key diafiltrateRatio; value 1"
        stop = "setParameter; unit retentate; key diafiltrateRatio; value 0"
        k5 = ran.get("diafilter05", {})
        c5 = k5.get("n_PEG20000_final", 0.0) / k5.get("V_final_m3", 1.0)   # held by the wash
        for every in (60, 600):
            out = run_at(asked(f"when{every}", ask("c_b_PEG20000", "ge", c5, wash),
                               writeInterval=every, endTime=20000))
            j, at = result(out), located(out)
            if j is None or len(at) != 1:
                failures.append(f"(s) the switch asked by concentration, written every "
                                f"{every} s, was not located: " + out[-300:])
                continue
            t = j["kpis"]["retentate"].get("arc1_tEnd_s", 0.0)
            if at[0][1] > 1.0e-6 * every or abs(t - SWITCH_S) > 1.0e-6 * every + WHEN_S:
                failures.append(f"(s) written every {every} s, the switch asked at "
                                f"diafilter05's own concentration fell at {t:.9g} s and not "
                                f"at {SWITCH_S:g} s (stated: at most {at[0][1]:g} s late)")

        k6 = ran.get("diafilter06", {})
        if k6:
            AREA, K_FILM = 5.072, 3.3889e-6
            V0, V = k6["V_initial_m3"], k6["V_final_m3"]
            t1 = gel_clock(M_PEG * math.e / C_GEL, V0, AREA, K_FILM)
            #  at C* the flux IS k_film, and the wash lasts N V/(A k_film)
            t2 = k6["diavolumes"] * V / (AREA * K_FILM)
            for what, got, want, tol in (
                    ("the switch at C*, against the quadrature of the gel law [s]",
                     k6.get("arc1_tEnd_s"), t1, ONE),
                    ("the time to the salt target [s]", k6["t_end"], t1 + t2, ONE),
                    ("the volume at C*, m_PEG e/c_gel [m3]", V, M_PEG * math.e / C_GEL, ONE),
                    ("the salt of the product [kmol/m3]", k6["n_NaCl_final"] / V,
                     SALT_TARGET, ONE)):
                if differ(got, want, tol):
                    failures.append(f"(s) diafilter06: {what}: the run gives {got}, "
                                    f"by hand {want:.10g}")

        c_end = 200.0 / 20000.0                          # kmol/m3, 200 g/L of polymer
        out = run_at(asked("arcs", ask("c_b_PEG20000", "ge", C_GEL / math.e / 20000.0, wash),
                           ask("c_b_NaCl", "le", SALT_TARGET, stop),
                           ask("c_b_PEG20000", "ge", c_end, "end")))
        j, at = result(out), located(out)
        if j is None or len(at) != 3 or j["kpis"]["campaign"].get("ended_by_recipe") != 1:
            failures.append("(s) concentrate, wash, concentrate, each asked by a "
                            "concentration: the three events were not located: " + out[-300:])
        else:
            h = j["kpis"]["retentate"]
            V = h["V_final_m3"]
            t3 = (gel_clock(V, V0, AREA, K_FILM) - gel_clock(h["arc2_V_final_m3"], V0,
                                                             AREA, K_FILM))
            for what, got, want in (
                    ("the polymer of the product [kmol/m3]", h["n_PEG20000_final"] / V, c_end),
                    ("the third arc's time [s]", h["arc3_tEnd_s"] - h["arc3_tStart_s"], t3)):
                if differ(got, want, CLOSED):
                    failures.append(f"(s) three arcs: {what}: {got:.9g}, by hand {want:.9g}")
            over = h["n_NaCl_final"] / V / SALT_TARGET - 1.0
            if not 1.0e-4 < over < 1.0e-2:
                failures.append(f"(s) three arcs: the last concentration changed the salt "
                                f"of the product by {over:.3g} of its target -- the salt "
                                "passes the membrane almost freely, and never quite")
            if j["kpis"]["campaign"]["element_worst_closure_rel"] > CLOSURE_MAX:
                failures.append("(s) three arcs: the elements do not close")

        # ---- (u) what a `when` and an `end` may not do ----------------------
        never = asked("never", ask("c_b_PEG20000", "ge", 1.0, "end"), endTime=600)
        out = run_at(never)
        j = result(out)
        if (j is None or "t_end is not the time to that target" not in out
                or j["kpis"]["campaign"].get("ended_by_recipe") != 0):
            failures.append("(u) an `end` that never comes: the run does not say so")
        c0 = 5.2e-4                                      # passed near 9 000 s
        late = asked("step", ask("c_b_PEG20000", "ge", c0, "end"), endTime=20000)
        exact = located(run_at(late))
        edit(late / "system" / "controlDict", (r"timeStepping\s+adaptive;", ""),
             (r"timeSteppingControl\s*\{[^}]*\}", ""), (r"deltaT\s+1;", "deltaT 20;"))
        j = result(run_at(late))
        if not exact or j is None or not (
                -1e-3 < j["kpis"]["retentate"]["t_end"] - exact[0][0] < 20.0 + 1e-3):
            failures.append("(u) under a fixed step of 20 s the event did not act at the "
                            f"end of its step: {exact} against "
                            f"{j and j['kpis']['retentate']['t_end']}")
        fixed = asked("fixedtol", ask("c_b_PEG20000", "ge", c0, "end", "tolerance 1 s;"))
        edit(fixed / "system" / "controlDict", (r"timeStepping\s+adaptive;", ""),
             (r"timeSteppingControl\s*\{[^}]*\}", ""))
        with_unit = asked("unit", ask("c_b_PEG20000", "ge", 110.0, "end"))
        edit(with_unit / "system" / "flowsheetDict", (r"value 110.0;", "value 110 kg/m3;"))
        for d, want in (
                (asked("typo", ask("c_b_PEG", "ge", c0, "end")), "trajectory.csv: V_m3"),
                (with_unit, "`value` carries a unit"),
                (fixed, "acts at the end of the step of deltaT"),
                (asked("vessel", ask("c_b_PEG20000", "ge", c0, "end; unit retentate")),
                 "takes no other key"),
                (asked("start", ask("c_b_PEG20000", "ge", 1.0e-6, "end")), "at its start")):
            out = run_at(d)
            if result(out) is not None or want not in out:
                failures.append(f"(u) {d.name}: not refused by `{want}`: " + out[-300:])

        # ---- (v) the gel solute's c J --------------------------------------
        import csv
        for case in SHIPPED:
            name = Path(case).name.split("_")[0]
            kk, gel = ran.get(name, {}), case in (CONC, WASH, ONE_RUN, TARGETS)
            with open(Path(td) / f"{Path(case).name}_run" / "trajectory.csv") as f:
                rows = list(csv.DictReader(f))
            column = "retentate.cJ_PEG20000"
            if not gel:
                if any("cJ" in q or "gelOver" in q for q in list(kk) + list(rows[0])):
                    failures.append(f"(v) {name}: no gel law, and a gel number is published")
                continue
            if column not in rows[0]:
                failures.append(f"(v) {name}: no column {column}")
                continue
            for q in rows:
                want = (float(q["retentate.c_b_PEG20000"]) * 20000.0
                        * float(q["retentate.J_w_LMH"]))
                if differ(float(q[column]), want, 3.0e-8):       # nine printed digits
                    failures.append(f"(v) {name}: cJ {q[column]} is not c_b times the "
                                    f"flux of its own row, {want:.9g} g/(m2 h)")
                    break
            if (differ(kk.get("c_gelOverE_PEG20000"), C_GEL / math.e, SAME)
                    or kk.get("cJ_max_passed_PEG20000") != 0):
                failures.append(f"(v) {name}: c_gel/e is {C_GEL / math.e:.9g} kg/m3 and the run "
                                f"stops short of a maximum; it says "
                                f"{kk.get('c_gelOverE_PEG20000')} and passed "
                                f"{kk.get('cJ_max_passed_PEG20000')}")

        k_LMH = 3.3889e-6 * 3.6e6
        for tag, every, bar, end, c_at in (
                ("past60", 60, None, 21000, C_GEL / math.e),
                ("past3000", 3000, None, 21000, C_GEL / math.e),
                ("corner", 600, 0.4, 70000, C_GEL * math.exp(-10.0 / k_LMH))):
            d = scratch(CONC, tag)
            edit(d / "system" / "controlDict", (r"endTime\s+[^;]+;", f"endTime {end};"),
                 (r"writeInterval\s+[^;]+;", f"writeInterval {every};"))
            if bar:                                    # A_w dP = 25 x 0.4 = 10 L/(m2 h)
                edit(d / "system" / "flowsheetDict",
                     (r"P_feed\s+[^;]+;", f"P_feed {1.01325 + bar} bar;"),
                     (r"P_permeate\s+[^;]+;", "P_permeate 1.01325 bar;"))
            j = result(run_at(d))
            h = j["kpis"]["retentate"] if j else {}
            flux = 10.0 if bar else k_LMH
            #  A_w is 6.9444e-11 m/(s Pa), four parts in 1e6 below 25 L/(m2 h bar)
            tol = 1.0e-5 if bar else SAME
            if (h.get("cJ_max_passed_PEG20000") != 1
                    or differ(h.get("c_atCJmax_PEG20000"), c_at, max(tol, 1.0e-6))
                    or differ(h.get("cJ_max_PEG20000"), c_at * flux, tol)):
                failures.append(f"(v) {tag}: the largest c J is {c_at * flux:.9g} g/(m2 h) at "
                                f"{c_at:.9g} kg/m3 by hand; the run says "
                                f"{h.get('cJ_max_PEG20000')} at {h.get('c_atCJmax_PEG20000')} "
                                f"(passed: {h.get('cJ_max_passed_PEG20000')})")

        # ---- (p) a ratio between 0 and 1 ------------------------------------
        d = recipe(scratch(CONC, "half"), ratio(0, 0.5))
        edit(d / "system" / "controlDict", (r"endTime\s+\S+;", f"endTime {2 * SWITCH_S:g};"))
        out = run_at(d)
        hj = result(out)
        if hj is None:
            failures.append("the run at diafiltrateRatio 0.5 did not finish: " + out[-400:])
        else:
            h = hj["kpis"]["retentate"]
            V0, V = h["V_initial_m3"], h["V_final_m3"]
            b = SIEVING * C_GEL / ((1.0 - SIEVING) * M_PEG)              # 1/m3
            for what, got, want in (
                    ("the volume, against diafilter04's at half the clock", V,
                     ran.get("diafilter04", {}).get("V_final_m3")),
                    ("diavolumes = ln(V0/V)", h["diavolumes"], math.log(V0 / V)),
                    ("recovery_NaCl = [(1+bV)/(1+bV0)]^2", h["recovery_NaCl"],
                     ((1.0 + b * V) / (1.0 + b * V0)) ** 2)):
                if differ(got, want, CLOSED):
                    failures.append(f"diafiltrateRatio 0.5: {what}: the run gives "
                                    f"{got:.9g}, the closed form {want}")
            if hj["kpis"]["campaign"]["element_worst_closure_rel"] > CLOSURE_MAX:
                failures.append("diafiltrateRatio 0.5: the elements do not close")

        out = run_at(recipe(scratch(CONC, "three"), ratio(10000, 0.5), ratio(14000, 0)))
        tj = result(out)
        if tj is None:
            failures.append("the run at ratios 0, 0.5, 0 did not finish: " + out[-400:])
        else:
            h, c = tj["kpis"]["retentate"], tj["kpis"]["campaign"]
            for what, got in (("m_diafiltrate_kg", h["m_diafiltrate_kg"]),
                              ("mass_kg_amend_in", c["mass_kg_amend_in"])):
                want = 0.5 * h["arc2_V_permeated_m3"] * water_alone
                if differ(got, want, SAME):
                    failures.append(f"ratios 0, 0.5, 0: {what} {got:.9g} is not half of "
                                    f"arc 2's permeate in water, {want:.9g} kg")
            if c["element_worst_closure_rel"] > CLOSURE_MAX:
                failures.append("ratios 0, 0.5, 0: the elements do not close")

        # ---- (q) a transfer in, a transfer out ------------------------------
        for tag, event in (
                ("a charge at 80 s", "{ time 80; action transfer; from tank; to retentate; }"),
                ("half drawn at 80 s", "{ time 80; action transfer; from retentate; "
                                       "to tank; fraction 0.5; }")):
            out = run_at(recipe(scratch(CASE, tag.split()[0]), event, vessel="tank"))
            qj = result(out)
            if qj is None:
                failures.append(f"{tag}: the run did not finish: " + out[-400:])
                continue
            h, c = qj["kpis"]["retentate"], qj["kpis"]["campaign"]
            if c["element_worst_closure_rel"] > CLOSURE_MAX:
                failures.append(f"{tag}: worst element {c['element_worst_closure_rel']:.3g} "
                                "-- the transfer was booked as permeate")
            if differ(h["m_permeated_kg"], c["mass_kg_external_out"], SAME):
                failures.append(f"{tag}: m_permeated_kg {h['m_permeated_kg']:.9g} is not "
                                f"the ledger's {c['mass_kg_external_out']:.9g}")
            for sp in (WASHED, RETAINED):
                #  what did not cross the membrane, over what was charged
                charged = h["c_bInitial_" + sp] * h["V_initial_m3"] + sum(
                    x["dn"].get(sp, 0.0) for x in qj["transfers"]
                    if x["kind"] == "discrete" and x["to"] == "retentate")
                want = 1.0 - h["c_permPooled_" + sp] * h["V_permeated_m3"] / charged
                if h["recovery_" + sp] > 1.0 or differ(h["recovery_" + sp], want, SAME):
                    failures.append(f"{tag}: recovery_{sp} {h['recovery_' + sp]:.9g}, and "
                                    f"what did not cross the membrane is {want:.9g}")

        # ---- (r) what a recipe may not do -----------------------------------
        feeder = scratch(CASE, "feeder")
        fd = feeder / "system" / "flowsheetDict"
        unit = re.search(r"\n    \{\n        name        retentate;.*\n    \}", fd.read_text(),
                         re.S).group(0)
        edit(fd, (r"\nunits\s*\(", lambda m: m.group(0) + unit.replace(
            "retentate;", "first;\n        dischargeTo retentate;")))
        held = (feeder / "0" / "internalStates" / "retentate").read_text()
        (feeder / "0" / "internalStates" / "first").write_text(
            held.replace('"retentate"', '"first"'))
        for d, want in (
                (recipe(scratch(CASE, "mode"), ratio(80, 1, "mode")), "key diafiltrateRatio"),
                (recipe(scratch(CASE, "two"), ratio(80, 2)), "outside 0 to 1"),
                (recipe(scratch(CASE, "area"), ratio(80, 2, "area")), "runtime parameter 'area'"),
                (feeder, "A continuous feed")):
            out = run_at(d)
            if result(out) is not None or want not in out:
                failures.append(f"{d.name}: not refused by `{want}`: " + out[-300:])

        # ---- (m) the fixed step -------------------------------------------
        for case in (CASE, FOULED):
            name = Path(case).name.split("_")[0]
            shipped = ran.get(name, {})
            d = scratch(case, "fixed")
            edit(d / "system" / "controlDict",
                 (r"timeStepping\s+adaptive;", ""),
                 (r"timeSteppingControl\s*\{[^}]*\}", ""),
                 (r"deltaT\s+1;", "deltaT 4;"),
                 (r"writeInterval\s+5;", "writeInterval 8;"))
            out = run_at(d)
            fj2 = result(out)
            if fj2 is None or "fixed RK4" not in out:
                failures.append(f"the fixed-step run of {name} did not run as "
                                "`fixed RK4`: " + out[-400:])
                continue
            for key in ("recovery_" + WASHED, "V_permeated_m3", "m_permeated_kg"):
                a4 = fj2["kpis"]["retentate"][key]
                if differ(a4, shipped.get(key), 1.0e-6):
                    failures.append(
                        f"{name}: the fixed step at 4 s gives {key} {a4:.9g} "
                        f"against {shipped.get(key)} under error control -- not "
                        "the fourth-order step the run announces")
            if fj2["kpis"]["campaign"]["element_worst_closure_rel"] > CLOSURE_MAX:
                failures.append(f"{name}: the fixed-step run does not close its "
                                "elements")

        # ---- (n) a liquid whose volumes do not add -------------------------
        def brine(tag):
            b = scratch(CASE, "brine_" + tag)
            edit(b / "constant" / "thermoPhysPropDict",
                 (r"\( water  NaCl  MgSO4 \)", "( water NaCl )"),
                 (r"(?s)approximations\s*\{.*\Z", ""))
            edit(b / "0" / "internalStates" / "retentate",
                 (r"\n\s+water\s+\S+;", "\n        water    0.99;"),
                 (r"\n\s+NaCl\s+\S+;", "\n        NaCl     0.01;"),
                 (r"\n\s+MgSO4\s+\S+;", ""))
            (b / "constant" / "propertyManifest").unlink()
            return b
        d = brine("run")
        out = run_at(d)
        bj = result(out)
        if bj is None:
            failures.append("the brine fixture did not run: " + out[-400:])
        else:
            if "the volumes do NOT add here" not in out:
                failures.append("brine: the run does not say that its volumes do "
                                "not add")
            if bj["kpis"]["campaign"]["element_worst_closure_rel"] > CLOSURE_MAX:
                failures.append("brine: the elements do not close")
            failures += liquid_failures("brine", bj, d, brine, run_at,
                                        constant_volume=True, additive=False)

    # ---- (k) the chain, from the tracked files ----------------------------
    g4, g4b = golden(CONC, "retentate"), golden(WASH, "retentate")
    held = (ROOT / WASH / "0" / "internalStates" / "retentate").read_text()
    total = float(re.search(r"totalMoles\s+(\S+);", held).group(1))
    for sp in ("water", "NaCl", "PEG20000"):
        n = total * float(re.search(rf"\n\s+{sp}\s+(\S+);", held).group(1))
        if differ(n, g4.get(f"n_{sp}_final"), CHAIN):
            failures.append(f"diafilter04b starts with {n:.9g} kmol of {sp} and "
                            f"diafilter04 ends with {g4.get(f'n_{sp}_final')} -- "
                            "copy 04's last holdup into 04b's `0/` again")
    if differ(g4b.get("V_initial_m3"), g4.get("V_final_m3"), CHAIN):
        failures.append(f"diafilter04 ends at {g4.get('V_final_m3')} m3 and "
                        f"diafilter04b begins at {g4b.get('V_initial_m3')} m3")

    if failures:
        print("check_diafiltration: FAILED")
        for f in failures:
            print("  " + f)
        return 1

    print("check_diafiltration: OK -- the batch diafilter conserves matter to "
          f"{worst:.2e} on the elements while both discharging permeate and "
          "drinking declared make-up solvent; over "
          f"{N:.4g} diavolumes it washes {WASHED} to {rw:.4g} of the charge "
          f"while retaining {RETAINED} at {rr:.4g}; its observed rejection "
          f"MOVES ({R0:.4f} -> {Rf:.4f}), so the actual washout {a:.6g} is "
          f"slower than the constant-R law's {i:.6g} -- an idealisation "
          "recomputed here from the run's own R_initial and diavolume count, "
          "not read back from the engine.  A declared Hermia CAKE law on the "
          f"same operation announces its mechanism and reason, ends at "
          f"{fk.get('A_eff_over_A_w_final', float('nan')):.4f} of clean "
          f"permeance, and COSTS what fouling must cost: "
          f"{fk.get('diavolumes', float('nan')):.4g} diavolumes against the "
          f"clean twin's {N:.4g}, a final flux BELOW the twin's instead of "
          f"above it, and {fk.get('recovery_' + WASHED, float('nan')):.4f} of "
          f"the {WASHED} left behind against {rw:.4f} -- with conservation "
          "unharmed.  The campaign's TIME-AVERAGED rejection is rebuilt here "
          "from the inventory and the trajectory: on the DSPM-DE "
          f"concentration witness (factor "
          f"{dk.get('concentrationFactor', float('nan')):.3g}, the pore "
          "SOLVED at every instant) R_avg is "
          f"{dk.get('R_avg_NaCl', float('nan')):.4f} NaCl and "
          f"{dk.get('R_avg_MgSO4', float('nan')):.4f} MgSO4, inside the range "
          "of the instantaneous R_obs, its integral held to a Simpson "
          f"quadrature of the trajectory within {SIMPSON_TOL:g}, and the "
          "pooled permeate against the charge lies BELOW it ("
          f"{dk.get('R_avgVsInitialFeed_NaCl', float('nan')):.4f} NaCl) as a "
          "concentrating retentate dictates, ABOVE it on the washed-out "
          "constant-volume run.  THE VOLUME IS THE LIQUID'S: each of the seven "
          "cases, restarted from its own last holdup, begins at the volume it "
          f"ended at ({SAME:g}), diafilter04b begins where diafilter04 ends "
          f"({g4['V_final_m3'] * 1e3:.4f} L), the make-up weighs what water "
          "alone weighs, and the masses of permeate and make-up are the "
          "campaign ledger's.  A brine whose volumes do not add says so, lets "
          f"its level drift ({bj['kpis']['retentate']['V_drift_rel']:.1e}) and "
          "closes; the fixed step is a fourth-order one, with and without fouling.  ONE RUN IS THE CHAIN: diafilter05, switched "
          "from concentration to washing by its recipe at "
          f"{SWITCH_S:g} s, gives diafilter04's numbers in its first arc and "
          f"diafilter04b's in its second ({ONE:g}); a ratio of 0.5 meets its "
          "closed form; a charge and a draw in the middle of a run close at "
          "machine level; `key mode`, a ratio of 2 and a continuous feed are "
          "refused by name.  A CONDITION ACTS WHERE IT HAPPENS: the switch "
          "asked by diafilter05's own concentration falls on its clock to 1e-6 "
          "of the write interval, and diafilter06, asked for C* and for 20 mg/L "
          f"of salt, switches at {k6['arc1_tEnd_s']:.2f} s and ends at "
          f"{k6['t_end']:.2f} s, the instants made here by hand.  "
          f"THE GEL SOLUTE'S c J is largest at c_gel/e, {C_GEL / math.e:.4f} "
          "kg/m3, in a run that goes past it, and at the corner of the flux law "
          "when the pressure is too low to reach the gel limit there.  "
          "NOT COVERED: agreement with any MEASURED "
          "diafiltration or any measured fouling (the NF270 sets are the "
          "records' own case-fitted pedagogical ones and diafilter02's k is "
          "declared HYPOTHETICAL in its own header -- the tree carries no "
          "fouling data at all), Hermia's `standard` and `complete` laws "
          "(refused by name, not implemented), a recipe charge at another "
          "temperature, SDEM in the batch vessel (no corpus case), and any polarisation correlation (k_film is "
          "declared by the case).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
