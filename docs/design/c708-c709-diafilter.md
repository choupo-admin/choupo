# C708 + C709: `batchDiafilter` -- one density law along the run, one unit that concentrates and then washes; the meters of C702 and the controls of C1009

Design only.  Nothing in the repository was changed, compiled or committed.
Read at HEAD `19ea6a9746` (engine sources unchanged since `1b13731a42`; the
primary `choupoBatch` was built after it).  Every run below is a scratch copy
under a scratch copy, one engine run
at a time; the hand arithmetic is in
a scratch copy and `final.py`.

Limits kept: nothing in `src/thermo/` or `data/standards/` is touched by any
slice below; none of the five cases involved pins the component catalogue.

---------------------------------------------------------------------------

## 1. Bad news first

**B1. The 1.8 % step is real and is a mass defect, not a display defect
(C708 reproduced).**
`diafilter04_peg_nacl_concentrate_wash` ends at `V_final_m3 0.0453021534`
with the liquid density `999.118197 kg/m3`, asked ONCE (`calls: 1`) at the
initial composition (`BatchDiafilter.cpp:262-279`).  `diafilter04b_peg_nacl_wash`
starts from that end state, copied digit for digit into its holdup file, and
prints `V_initial_m3 0.0444934412` with the density `1017.278157 kg/m3`.

| read on the two runs | end of 04 | start of 04b | ratio |
|---|---|---|---|
| retentate volume, L | 45.3021534 | 44.4934412 | 1.018176 |
| liquid density, kg/m3 | 999.118197 | 1017.278157 | 1/1.018176 |
| PEG, g/L | 110.371 | 112.377 | |
| flux, L/(m2 h) | 12.1993 | 11.9795 | |

The same 45.2622 kg of liquid is given two volumes.  The second one is the
right one for that liquid (hand: `V = n_w v_w + n_PEG v_PEG` = 0.0444934412 m3
with `v_w` = 0.0180642598 m3/kmol from the run and the case's
`Vliq 1.6667e-2 m3/mol`).  So the concentration run stops 1.8 % short of the
volume it prints: it removes too little water.

**B2. The make-up water is weighed at the retentate's density.**
`rhoDia_ = rho_` (`BatchDiafilter.cpp:277`), and the permeate's mass is
`Q_p * rho_` (`:458-461`, ledger rebuilt at `:522`).  In 04b the ledger books
177.926 kg of make-up for 0.174904 m3 of water: water priced at 1017.3 kg/m3.
The same liquid, pure water at 298.15 K and 6.013 bar, is 997.273 kg/m3 by the
door in the same case.  The three liquids of the unit (retentate, permeate,
make-up) share one number that belongs to none of them after t = 0.

**B3. Four of the five shipped diafilter cases integrate by explicit Euler at
1 s, and the run banner calls it "fixed RK4".**
`diafilter01`, `02`, `04`, `04b` carry no `timeStepping` key
(default `fixed`, `main.cpp:455-457`); the fixed loop calls
`unit->step(t, dt)` (`main.cpp:1699-1705`), and this unit's `step` is one
explicit Euler update (`BatchDiafilter.cpp:481-489`).  Their `controlDict`
comment says "adaptive; the unit is in ODE form".  Measured by adding
`timeStepping adaptive;` to scratch copies (no other change):

| case | row | fixed (golden) | adaptive | relative |
|---|---|---|---|---|
| diafilter04 | `V_final_m3` | 0.0453021534 | 0.0453127910 | +2.3e-4 |
| diafilter04 | `recovery_NaCl` | 0.0454751142 | 0.0454857529 | +2.3e-4 |
| diafilter04b | `washoutActual_NaCl` | 0.0199019525 | 0.0199150734 | +6.6e-4 |
| diafilter01 | `washoutActual_NaCl` | 0.501256896 | 0.501943513 | +1.4e-3 |
| diafilter02 | `diavolumes`, `V_permeated_m3`, make-up | 4.73915662 | 4.75373730 | +3.1e-3 |

All above the goldens' own tolerance of 1e-4.  The hand quadrature of the
gel law gives `V(18487 s)` = 0.0453142686 m3: 3.3e-5 from the adaptive run,
2.7e-4 from the golden.  The goldens pin an integration error.  This is not
C708; it is found here because the witness of section 4 is judged against a
hand value and would fail on it.  It is slice S0 (four `controlDict` lines,
no compile).

**B4. A transfer INTO a filtering `batchDiafilter` breaks the element balance
(the route C709 names as the workaround).**
Scratch case `t_transfer` (diafilter01 plus a `batchAccumulator` charged into
the retentate at 80 s by a recipe `transfer`): exit 1,
`worst element 2.474382e-03 <-- LEAK: reported NON-CONVERGED`; total mass
closes to 1e-16 because the lost salt is booked as water.  Cause: the solute
that left is rebuilt as `std::max(prev - state_.n[i], 0.0)`
(`BatchDiafilter.cpp:510-512`) and nothing re-bases `prev` when a charge
arrives (the unit overrides neither `notifyStateChanged` nor
`noteTimeAdvanced`).  So "hold the product in a second unit" is not only
polluted KPIs: it does not close.

**B5. `diafilter03_dspmde_batch` runs outside the bound its own case
declares.**  Its `massWithoutVolume` hypothesis says `maxMassFraction 0.005`;
the charge is 0.00356 and the end state 0.01185.  Unnoticed, because the
density is asked once.  Restarting the case from its own last instant
(`t_bound`): exit 2, "the sum of their mass fractions is 0.011848, above the
maxMassFraction 0.005 the case itself declared".  After C708 the run would
refuse at a volume concentration factor of about 1.4.  The bound has to be
raised in the case, with a rewritten reason (section 2.5).

**B6. No friction correlation exists for the plate-and-frame laboratory
channel, and no conductivity model exists that a meter could show.**
Section 5.  Both meters stay named blocked items; the balance is unblocked
by C708.

**B7. Every diafilter run prints a `[mismatch]` line.**
`PropertySourceDeclarations.cpp:57` still declares the unit's liquid density
as `declared`/`bypass`; the unit has been on the kernel since C402.  One line
to fix, but the file is a shared path: its reach is the full sweep (measured
with the repository's `reach()`, section 7).  Not in these slices.

**B8. The holdup file's `V` is not the unit's volume.**  04's
`0/internalStates/retentate` declares `V 1.0`; the unit prints
`V_initial_m3 0.999730292` (it rebuilds the volume from the moles).  2.7e-4,
two values for one quantity on the first screen.  Section 10, question Q4.

---------------------------------------------------------------------------

## 2. C708: the mass and volume balance

### 2.1 As implemented today

State (`BatchDiafilter.cpp`, `odeState`/`odeDerivative`, `:414-476`):
`Y = [ n_1 .. n_N (kmol),  V_perm (m3),  S_s = integral of c_b,s dV_perm ]`.

So the state is ALREADY amounts (moles, i.e. mass).  The brief's "the state
variable should be mass" is met; the defect is elsewhere:

    rho_   = liquidProperty::density(T, P_feed, x(t=0))        :262-279, once
    rhoDia_= rho_                                              :277
    V(n)   = sum(n_i MW_i) / rho_                              :340-345
    c_b,i  = toBulk(n, z, MW, rho_, N)                         :382
    Q_p    = J_w(c_b) A ;  Q_d = constantVolume ? Q_p : 0      :399
    dn_s/dt = -Q_p c_p,s                                       solutes
    dn_w/dt = ( -Q_p rho_ + sum_s Q_p c_p,s MW_s + Q_d rhoDia_ ) / MW_w   :458-461
    dV_perm/dt = Q_p

Dividing the mass balance by the frozen `rho_` gives `dV/dt = Q_d - Q_p`
exactly: today's unit IS the constant-density hand model, written in volumes
and converted to mass with one number.  The ledger follows the same number:
permeate water `(dV_perm rho_ - solute mass)/MW_w` (`:522`), make-up
`dV_perm rhoDia_/MW_w` (`:533-565`).

Mass and elements close to 1e-14 in all five cases, because the same wrong
density is used on both sides.  The closures are held; the volume is not the
volume of the liquid in the tank.

### 2.2 As corrected

One private helper in the unit calls the door (the caller count of
`check_liquid_density_entry_callers.py:51` stays 1) and prices three liquids,
each at its own composition:

    rho_r(n)  retentate, at x(n), the current composition
    rho_p     permeate, at its own composition x_p
    rho_d     make-up: the pure solvent (asked once, constant)

    V(n)    = M(n) / rho_r(n)                     M = sum n_i MW_i
    c_b,i   = n_i / V(n)                          toBulk with rho_r(n)
    Q_p     = J_w(c_b) A                          volume of permeate per time
    Q_d     = alpha Q_p                           alpha = 1 | 0 by `mode`
    dn_s/dt = -Q_p c_p,s
    w_out   = ( Q_p rho_p - sum_s Q_p c_p,s MW_s ) / MW_w     solvent leaving
    w_in    = Q_d rho_d / MW_w                                solvent entering
    dn_w/dt = w_in - w_out
    dV_perm/dt = Q_p
    dW_out/dt  = w_out                            NEW state (kmol)

* `rho_p` depends on `x_p`, which depends on `w_out`: a fixed point started
  at `rho_d`, converged to 1e-12 relative, at most 20 passes, a named refusal
  if it does not converge.  With additive volumes it closes in one pass.
* `W_out` replaces the reconstruction `dV_perm rho_` of `:522`: the permeate
  solvent is integrated, not rebuilt from a volume and a density.  The
  make-up needs no second integral: between two ledger snapshots
  `W_in = (n_w - n_w,prev) + (W_out - W_out,prev)`.  The solutes keep the
  difference `prev - now` (an identity: a solute leaves only in the
  permeate), and the clip of `:510-512` becomes a refusal above round-off.
* Calls made inside the right-hand side carry `Request.record = false`
  (`LiquidPropertyDoor.H`, struct `Request`); the use is recorded at the
  accepted instants only.  Reason: `PropertySourceLog` keeps every distinct
  (T, P, composition) state (`PropertySourceLog.cpp:341-366`); recording each
  stage evaluation would grow it by one entry per call.
* `constantVolume` keeps its equation as implemented, `Q_d = Q_p` (`:399`):
  equal VOLUMES, each at its own density.  The level `V(n)` is then constant
  exactly when the three liquids mix with additive volumes (every shipped
  case, section 2.3) and otherwise drifts by the excess volume, which the
  unit prints.  Holding the level exactly (a level controller) would need
  the partial volumes from the door by finite differences inside a
  finite-difference Jacobian; rejected as the larger mechanism for no shipped
  case.  First thing a reviewer should weigh (section 10).
* A domain error of the door (HARD by contract, settled-contracts.md
  `:3942-3977`) is not caught: it is rethrown with the instant and the
  concentration factor in front of the door's own text.

**One pressure for the three liquids (named convention).**  All three are
priced at the holdup's pressure (`P_feed`), as the make-up amendment already
is (`am.pkg.P = state_.P`, `:533-565`).  Reasons: (i) `P_permeate 0 bar` in
diafilter01 to 03 would ask the door for water at 0 Pa, a domain error;
(ii) the hand laws `dV/dt = Q_d - Q_p` stay exact; (iii) the effect of
pricing the permeate at its own pressure is 2.3e-4 per 5 bar for water.  The
permeate at its own pressure is question Q1.

New published quantities (same re-record): trajectory columns `rho_kgm3`
and `m_perm_kg` (the BALANCE reading of C702, cumulative permeate mass);
KPIs `rho_initial_kgm3`, `rho_final_kgm3`, `m_permeated_kg`,
`m_diafiltrate_kg`.  One home each: the unit's states.  The campaign ledger's
`mass_kg_external_out` and `mass_kg_amend_in` must equal them (gate, section 6).

### 2.3 Why the volume rows do not move, and what does

In all five cases the door's method is
`idealMixing[referenceEquation.IAPWS95+flatVliq+massWithoutVolume]` (the
`source` row of each golden): water by its reference equation, the polymer by
a constant molar volume, the salts with mass and no volume (case hypothesis
`massWithoutVolume`; `DensityResolver.cpp:309-422` passes the solution record
over when a component is listed there).  Volumes are then additive over the
retentate, the permeate and the make-up, all at one pressure, so

    dV/dt = v_w dn_w/dt + v_PEG dn_PEG/dt = Q_d - Q_p        exactly.

The corrected unit and today's unit integrate the SAME volume equation.
`V(t)`, `c_b(t)`, `J_w(t)`, `V_perm`, `diavolumes`, the rejections and the
washout of a case started from a given charge do not move.  What moves is
what the frozen density converted wrongly: the SOLVENT (water in the tank,
water out, water in) and every mass built from it.

That is the proof that the move is a correction and not a re-record of
convenience: after the fix, each case's end state satisfies
`V_final = sum n_i v_i` at the door's own density; today it does not (04:
0.04530 printed against 0.04449 for the moles printed beside it).

### 2.4 The rows that move (hand estimates; additive volumes, `v_w` from each run)

The five cases below are every case that uses the unit
(`git grep -l batchDiafilter -- tutorials`).  "today" is the shipped golden.

**diafilter04_peg_nacl_concentrate_wash** (concentration, 18487 s)

| row | today | after C708 | move |
|---|---|---|---|
| `n_water_final`, kmol | 2.23240011 | 2.277169 | +2.01 % |
| `totalMoles_final`, `moles_kmol_final` | 2.23342826 | 2.278197 | +2.00 % |
| `mass_kg_final` | 45.2622059 | 46.0687 | +1.78 % |
| `mass_kg_external_out` | 953.586522 | 952.7800 | -0.085 % |
| `moles_kmol_external_out` | 52.8962666 | 52.8515 | -0.085 % |
| ledger `material.external.dn.water` | 52.8799332 | 52.8352 | -0.085 % |
| `V_final_m3`, `J_w_final_LMH`, `concentrationFactor`, `recovery_NaCl`, every `c_*`, `R_*` | | unchanged | 0 |
| new: `rho_final_kgm3` | (999.118, frozen) | 1016.92 | |

Arithmetic: `n_w = (V - n_PEG v_PEG)/v_w = (0.0453021534 - 2.50002e-4 x 16.667)/0.0180642598 = 2.277169`;
`m = 2.277169 x 18.015 + 7.7815e-4 x 58.44 + 5.00004 = 46.0687 kg`.
Permeate mass per permeate volume: 999.118 today, 998.27 after (water
997.273 plus its salt).

**diafilter04b_peg_nacl_wash** (constant volume, 10363 s).  Its holdup file is
04's end state; it MUST be re-chained (new `V`, `totalMoles`, mole fractions
copied from 04's new last instant), otherwise it is no longer the second
stage of anything.

| row | today | after C708, re-chained | move |
|---|---|---|---|
| `V_initial_m3` = `V_final_m3` | 0.0444934412 | 0.0453022 | +1.82 % |
| `c_bInitial_PEG20000`, g/L | 112.377 | 110.371 | -1.79 % |
| `J_w_final_LMH` | 11.9795 | 12.1993 | +1.83 % |
| `R_avg_NaCl` | 0.0037695 | 0.003702 | -1.8 % |
| at the SAME 10363 s: `diavolumes` | 3.93102 | 3.9317 | +0.02 % |
| `V_permeated_m3` | 0.174904 | 0.178113 | +1.83 % |
| `mass_kg_amend_in` | 177.926 | 177.63 | -0.17 % |
| NaCl in the product, ppm | 20.0 | 19.66 | -1.7 % |

The clock "until 20 ppm" becomes 10318 s (hand: 20.006 ppm at 10317 s,
19.998 at 10318 s), 45 s less: the wash starts with less salt per liter and
a higher flux.  If its inputs were left untouched instead, only the make-up
would move (177.926 to 174.43 kg, -1.97 %) and the chain would be broken
silently; rejected.

**diafilter01_nf_desalting** (constant volume, 160 s, 10 bar; water 997.4527
kg/m3 at 10 bar against the frozen 1001.0194)

| row | today | after | move |
|---|---|---|---|
| `mass_kg_amend_in` | 54.6016 | 54.4071 | -0.356 % |
| `mass_kg_external_out` | 54.6016 | 54.4131 | -0.345 % |
| `n_water_final` | 0.555434 | 0.555100 | -0.060 % |
| `mass_kg_final` | 10.035886 | 10.029868 | -0.060 % |

Today the tank's mass is constant by construction ("constant volume" is
really constant mass, so water enters as salt leaves); after, the volume is
constant and the mass falls by the salt that left.

**diafilter02_fouling_decline**: the same shape; make-up 47.5616 to 47.3922 kg
(-0.356 %), `n_water_final` and `mass_kg_final` -0.056 %.

**diafilter03_dspmde_batch** (concentration, 140 s; needs the bound of 2.5)

| row | today | after | move |
|---|---|---|---|
| `n_water_final` | 0.140649 | 0.141828 | +0.838 % |
| `mass_kg_final` | 2.564175 | 2.585419 | +0.829 % |
| `mass_kg_external_out` | 7.471710 | 7.450467 | -0.284 % |

Its printed final volume (2.5616 L) is 0.84 % above the volume of its own
final moles (2.5403 L): the same step as B1, smaller.

In every case: new `source` rows appear (the permeate and the make-up are
their own constituent sets, resolved once each, never handed over); the
existing `source retentate liquidDensity ...` row stays.

If S0 (adaptive stepping) lands in the same lot, its deltas of B3 add to
these and are recorded separately (run before and after each change; three
states per case: today, +S0, +C708).

### 2.5 The bound of diafilter03

`constant/thermoPhysPropDict`, `approximations { massWithoutVolume {...} }`:
`maxMassFraction 0.005` becomes `0.015`, and the reason is rewritten with the
true range (0.36 % at the charge, 1.18 % at the end; today it says "at most
0.002", wrong at t = 0 already).  The cost of the hypothesis at the end
state has to be stated in the reason from the repository's own solution
record (`data/standards/parameters/solution/NaCl-water.dat`, read only), not
from memory.  A case-input edit, announced in the commit.

### 2.6 Closures

| | before | after |
|---|---|---|
| mass, campaign | 4e-16 to 3e-14 (five cases) | same order; the integrated `W_out` makes it independent of any density |
| elements, worst | 5e-16 to 3e-14 | same order |
| solute (Na, Cl, Mg, S, C) | closed | closed; the clip becomes a refusal |
| volume of the liquid = volume printed | FAILS, 0.84 % (03) and 1.82 % (04) | identity, 1e-12 |
| energy | not claimed (`energyLedgerGap`, `:679-695`: the pump work is not ledgered) | not claimed; unchanged |

No energy closure is claimed by this unit and none is added.

---------------------------------------------------------------------------

## 3. C709: one unit that concentrates and then diafilters

### 3.1 What the code allows today

* The recipe's `setParameter` carries a SCALAR `value`
  (`main.cpp:706`, `ed->lookupScalar("value")`); the event calls
  `findUnit(u)->setOperationParameter(key, val)` (`main.cpp:1460`) and then
  drains the amendments (`:1473`).
* `batchDiafilter` has no `setOperationParameter`: the base class refuses
  (`BatchUnitOperation.cpp:331-336`).  Measured (`t_setparam`): exit 2,
  "does not accept runtime parameter 'diafiltrateRatio'".
* Units that do accept a change in mid run: `BatchStill.cpp:613-641`
  (`F_vap`, `P`), `BatchAdsorber.cpp:560-584` (`T_setpoint`),
  `FixedBedAdsorber.cpp:3202-3525` (`feed.T`, `u`, `P_out`), and
  `BatchReactor.cpp:1847-1913`: key `adiabatic`, value 0 or 1, a MODE switched
  by a scalar.  That is the precedent.
* The repository has already decided the key: `docs/design/c1009-uf-optimal-control.md`
  (E1 with the architect's R1, review accepted 2026-12-20): `diafiltrateRatio`,
  `Q_d = alpha Q_p`, diavolumes as the integral of `Q_d/V`.  A `mode` word
  switched by the recipe was rejected there.  This design follows it.

### 3.2 The mechanism (unit-local, no driver change)

1. `BatchDiafilter::setOperationParameter("diafiltrateRatio", alpha)`.
   `mode concentration` is the initial `alpha = 0`, `mode constantVolume` the
   initial `alpha = 1`.  No new operation keyword, no new recipe grammar.
2. One new state `D = integral of Q_d / V dt`: this IS `diavolumes`
   (today `V_perm/V0` when `constantVolume`, `BatchDiafilter.H:268-269`;
   the same number for a single constant-volume arc, to the integrator's
   tolerance).
3. An ARC begins at t0 and at each accepted change of `alpha` to a different
   value.  The unit keeps a snapshot at each arc start (time, n, V, V_perm,
   D, W_out, the rejections) and publishes, only when the run has more than
   one arc, per arc `k`:
   `arc<k>_tStart_s`, `arc<k>_tEnd_s`, `arc<k>_diafiltrateRatio`,
   `arc<k>_V_initial_m3`, `arc<k>_V_final_m3`, `arc<k>_V_permeated_m3`,
   `arc<k>_diavolumes`, `arc<k>_m_permeated_kg`, `arc<k>_m_diafiltrate_kg`,
   `arc<k>_J_w_mean_LMH`, `arc<k>_R_avg_<solute>`, `arc<k>_kept_<solute>`
   (amount at the end over amount at the start),
   `arc<k>_keptIdeal_<solute>`.
   A single-arc run publishes exactly today's KPI set: no golden of the five
   cases gains or loses a row by C709.
4. Whole-run KPIs keep their names.  `washoutActual_<s>` stays `n/n0`
   (`:597-674`); `washoutIdeal_<s>` is generalised and published when
   `D > 0`:

       keptIdeal = exp[ -(1 - R) ( D + ln(V_start / V_end) ) ]

   with `R` the observed rejection at the start (of the run, or of the arc).
   Derivation: `d ln n_s = -(1 - R) Q_p dt / V` and
   `integral Q_p/V dt = D + ln(V_start/V_end)`.  For one constant-volume arc
   it is today's `exp[-(1 - R) N]`.
   **Correction to the C1009 review, R1(b):** its `VCF^R0 exp[-(1 - R0) N]`
   is the CONCENTRATION ratio; the unit's `washoutActual_` is an AMOUNT
   ratio.  Pairing them would show a factor VCF (22 in the witness:
   1.997e-2 against an actual of 9.2e-4).
5. `notifyStateChanged` re-bases the ledger snapshots when a charge arrives
   (fixes B4); `noteTimeAdvanced` stamps the arc times.
6. Restart: the ratio is restored because time events at or before
   `startTime` fire again (`main.cpp:1630-1638`); the arc integrals are
   listed in the restart file's `notRestored` text, as `V_perm` already is.

Order at a landing (`main.cpp:2460-2464`): `routeDischarges(t)`,
`noteAdvanced(t)`, `captureCycleBoundary(t)`, `fireDueEvents(t)`.  The
permeate and the make-up of the finished interval are routed with the OLD
ratio before the event fires: nothing is pending at the switch.

Time events are landed exactly by the adaptive loop (`main.cpp:1904-1911`);
in the fixed loop they fire at the next step boundary (`:1711-1716`).
`when` conditions are tested only at written instants and only on `T`,
`total`, `n_<c>`, `x_<c>` (`main.cpp:1497-1527`).

### 3.3 The dictionary (complete example, the witness)

`system/flowsheetDict`:

    units
    (
        {
            name        retentate;
            type        batchDiafilter;
            operation
            {
                membrane     UF10_labstak;        // case-local record, as diafilter04
                transport    gelPolarisation;
                mode         concentration;       // the run STARTS concentrating
                area         5.072;               // m2
                P_feed       6.01325 bar;
                P_permeate   1.01325 bar;
                k_film       3.3889e-6 m/s;
                transportParameters
                {
                    gel
                    {
                        solute    PEG20000;
                        c_gel     300;            // kg/m3
                        sieving   { PEG20000 0.0; NaCl 0.99; }
                        source    "as diafilter04_peg_nacl_concentrate_wash";
                    }
                }
            }
        }
    );

    recipe
    (
        // arc 2: wash at the volume reached; make-up water equal to the permeate
        { time 18487; action setParameter; unit retentate; key diafiltrateRatio; value 1; }
    );

`system/controlDict`:

    application     choupoBatch;
    startTime       0;
    endTime         28805;      // s = 18487 (to C*) + 10318 (to 20 ppm of NaCl)
    deltaT          1;          // s, the adaptive driver's starting step
    writeInterval   60;         // s
    timeStepping    adaptive;

Backward compatible: every existing dictionary reads as before; the only new
thing is a key the recipe's existing `setParameter` may name.  A run that
should start at another ratio writes an event at `time 0`.

### 3.4 Named refusals

1. `diafiltrateRatio` below 0, above 1, or not finite: refused.  A ratio
   above 1 fills the tank and the unit has no vessel capacity to judge it
   against; the text says so.
2. `key mode`: refused with the line to write instead
   (`key diafiltrateRatio; value 0|1;`).
3. Any other key: the base refusal, extended with the keys this unit accepts.
4. The same value again: accepted, announced, no new arc.
5. A `when` on a quantity the driver does not serve (`c_b_<s>`,
   `diavolumes`, `V`): today's driver refusal stands.  Stopping on a
   concentration or a purity is C1009 E2, in the driver, not this slice.
6. A solute amount that rises between two snapshots without a charge: refused
   by name (today clipped to zero, `:510-512`).

### 3.5 Rejected

* An arc list inside the unit's `operation {}`: a second home for a recipe.
* `mode` as a word in the recipe: the value is a scalar; decided in C1009.
* Holding the product in a second unit and transferring: leaks (B4) and
  pollutes the KPIs; once B4 is fixed it is legal, still not the witness.
* C1009 E2 (`when` on published quantities, an `end` action, event location
  between written instants): `src/applications/choupoBatch/main.cpp` reaches
  every case of the binary (section 7).  Its own slice, with Vítor's yes.

---------------------------------------------------------------------------

## 4. The witness, and what happens to diafilter04 / 04b

### 4.1 `diafilter05_peg_nacl_one_run` (name proposed; the first form of C1009's `diafilter05`)

One unit, the charge of diafilter04, the dictionary of 3.3: concentrate to
`C* = c_gel/e`, then wash to 20 ppm of NaCl, 28805 s (8.0014 h).

Hand end state (constant-density model, exact for additive volumes; inputs:
`m_PEG` = 5.0000428 kg, `V0` = 0.9997303 m3, `A` = 5.072 m2,
`k` = 3.3889e-6 m/s, `c_g` = 300 kg/m3, sieving 0.99, `v_w` = 0.0180642598,
`v_PEG` = 16.667 m3/kmol, water 997.2731 kg/m3 at 6.013 bar):

Arc 1, `dV/dt = -A k ln(c_g V / m_PEG)`, Simpson quadrature of
`dt = -dV / (A k ln(c_g V/m_PEG))` from V0, bisected on t = 18487 s:

    V1   = 0.0453143 m3            (adaptive engine today: 0.0453128; 3.3e-5)
    C1   = 5.0000428 / 0.0453143 = 110.34 g/L        (C* = 300/e = 110.364)
    J1   = 3.3889e-6 ln(300 x 0.0453143/5.0000428) x 3.6e6 = 12.2025 L/(m2 h)
    b    = S c_g / ((1 - S) m_PEG) = 0.99 x 300 / (0.01 x 5.0000428) = 5939.95 m-3
    NaCl kept = (1 + b V1)/(1 + b V0) = 270.164/5939.35 = 0.045487
              -> 0.0171116 x 0.045487 = 7.7836e-4 kmol
    R1   = 1/(1 + b V1) = 0.0037014
    n_w  = (0.0453143 - 2.50002e-4 x 16.667)/0.0180642598 = 2.27784 kmol
    mass = 2.27784 x 18.015 + 7.7836e-4 x 58.44 + 5.00004 = 46.081 kg
    permeate: 0.954416 m3, 952.768 kg

Arc 2, V constant, `Q_p = J1 A = 1.71920e-5 m3/s`, 10318 s:

    N        = Q_p t / V1 = 1.71920e-5 x 10318 / 0.0453143 = 3.9146
    kept     = exp(-(1 - R1) N) = exp(-3.9001) = 0.020240
    n_NaCl   = 7.7836e-4 x 0.020240 = 1.5754e-5 kmol
    water in the tank unchanged (salt has no volume): 2.27784 kmol
    mass     = 46.081 - (7.7836e-4 - 1.5754e-5) x 58.44 = 46.036 kg
    NaCl     = 1.5754e-5 x 58.44 / 46.036 = 20.00 ppm
    make-up  = 1.71920e-5 x 10318 x 997.2731 = 176.90 kg  (0.177387 m3)
    PEG      = 5.0000 kg at 110.34 g/L, all kept

Whole run: volume concentration factor 22.062; permeate 1.131803 m3 and
1129.716 kg; mass ledger
`998.8487 + 176.9032 = 46.0362 + 1129.7157`; NaCl kept 9.2065e-4; ideal with
the initial rejection (1.684e-4): `exp[-(1 - R0)(N + ln VCF)]` = 9.053e-4
(the rejection rises along arc 1, so the real wash keeps a little more).

Acceptance of the witness: the engine's end state within 1e-4 of the hand
values on V, C, J, kept NaCl and the masses (the hand quadrature and the
adaptive run already agree to 3.3e-5 on V today); the arc KPIs printed; the
arc sum equal to the whole (permeate volume and mass, make-up, diavolumes).

### 4.2 diafilter04 and diafilter04b: kept

Kept as shipped cases, because (i) the page of the UF plant and its recorder
read them (`bin/curate/record_uf_plant_run.py`, `gui/src/ui/methods/experiments/ufPlantEngineRun.json`);
(ii) they are the only cases that exercise a restart of a membrane batch from
a written state, which is exactly the identity C708 restores; (iii) the gate
of section 6 compares the one run against the chain.

They cannot stay literally as they are: in S1, 04's goldens move (2.4), 04b's
holdup is re-copied from 04's new last instant and its `endTime` becomes
10318 s so that the README's "until 20 ppm" stays true; both READMEs lose the
paragraph that explains the step.  After C709 their READMEs point to the
one-run case.

---------------------------------------------------------------------------

## 5. The meters (C702 E2/E3 and the balance)

**Balance: unblocked by C708.**  `m_perm_kg(t)` is a state-derived column
(2.2); the permeate's density is the door's.  Nothing else is needed.

**Channel pressure drop: blocked on data.**
* The door exists: `PressureDropModel.H:36-52`, registered models
  `PressureDropModel.cpp:71`.  The only model is the spiral spacer power law
  `lambda = a Re^-b`, a 6.23, b 0.30 (`SchockMiquelDrop.H:39-63`), fed by the
  spiral geometry (`SpiralWoundModule.cpp:341-354`, `d_h` at `:428`, the
  `pressureDrop {}` block at `:489-502`).  The steady module already
  publishes `dP_feed` and `rho_feed`.
* There is NO correlation for the laboratory plate-and-frame channel.  The
  repository's own case says so:
  `tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl/system/flowsheetDict`
  declares `dP_feed_total 0.0 bar`, "the channel drop is not measured by the
  sources".  Using the spiral coefficients for that channel would be a
  planted number.
* `batchDiafilter` has no recirculation flow at all (the film coefficient is
  an input, `k_film`): a pressure-drop meter on it needs a declared loop
  flow first.
* Unblocked by: friction-factor points for that channel from a primary
  source or the bench's own inlet and outlet pressures, then a case-local
  module record (C702 E1; `data/standards/` is out of limits here) and a
  second registered `PressureDropModel`.  One fact only Vítor holds: which
  of the two pressure columns of the group reports is the inlet and which
  the outlet.

**Conductivity: blocked on a property the doors do not serve.**
* `liquidProperty` serves density, viscosity, surface tension, thermal
  conductivity and diffusivity (`LiquidPropertyDoor.H:64`); no electrical
  conductivity.
* The only conductivity in the engine is the electrodialysis cell's own
  (`EDCell.cpp:218-233`): Nernst-Einstein at infinite dilution,
  `lambda_i = z_i^2 F^2 D0_i / (R T)`, `kappa = sum c_i lambda_i`, with
  `electrolyte::ionD0` (`src/thermo/electrolyte/IonTransport.H:94`),
  published as `kappa_dil_in_S_m` (`ElectrodialysisStack.cpp:1147-1149`).
* With the catalogue's D0 (Na+ 1.33e-9, Cl- 2.03e-9 m2/s) it gives 2159
  microS/cm per g/L of NaCl at 25 C, linear in concentration.  The bench
  files of membrane29 (`constant/experimental/`) hold two calibrations that
  disagree with each other: report A's "558 uS/cm = 0.255 g/L" (2188 per
  g/L) and report B's line `y = 0.557 x - 26.7` (about 1795 per g/L if y is
  mg/L and x microS/cm; the file does not state the units, the designer's
  reading).  The limiting law is expected to read high at 1 g/L (by roughly
  a tenth: the designer's memory of the dilute-solution decrease, NOT read
  from a source), and, being a sum over ions, it cannot show the effect of
  the polymer on the reading, which is what the reports' negative
  rejections (-4.9 to -22.1 %) are about.
* Unblocked by: a concentration-dependent conductivity law with a primary
  source, served by a door under `src/thermo/` with its data under
  `data/standards/` (both out of this slice's limits).  Until then the page
  may show the BENCH's own calibration line as data of the case, named as
  such; the engine publishes nothing.

---------------------------------------------------------------------------

## 6. The gate

Extend `bin/curate/check_diafiltration.py` (it already runs the cases in the
isolated lane and carries its sabotages).  The real defect it would have
caught: C708 itself, a tank whose printed volume is not the volume of its
printed contents, visible only when a second run reads the first.

Arms (each READS outputs of runs the gate already makes, plus one restart):

1. **Restart identity.**  Restart each diafilter case from its own last
   written instant for zero steps: `V_initial_m3` of the restart equals
   `V_final_m3` of the run, 1e-9.  Today: fails by 1.82 % (04, measured
   through 04b) and 0.84 % (03, by hand); 01, 02 and 04b are expected to
   fail too, by the salt they lost (order 1e-3 on the density; not
   measured).
2. **Chain identity, from tracked files only.**  04b's holdup (moles) equals
   04's golden end state (`n_*_final`), and 04b's golden `V_initial_m3`
   equals 04's golden `V_final_m3`, 1e-6.  No run needed; fails today.
3. **One solvent, one density.**  For every case: `m_diafiltrate_kg /
   (integral of Q_d)` equals the door's pure-solvent density printed in the
   run, and `m_permeated_kg` equals the ledger's `mass_kg_external_out`,
   `m_diafiltrate_kg` the ledger's `mass_kg_amend_in`, 1e-9 (the
   one-quantity-one-value rule, on the mass the user sees twice).
4. (C709) **One run equals the chain**: the witness's `arc1_*` against 04's
   KPIs and `arc2_*` against 04b's, 1e-4; arc sums equal the whole; element
   closure across the switch at 1e-9.
5. (C709) **A charge into a filtering unit closes**: the scratch shape of B4
   as a gate fixture, worst element below 1e-9 (today 2.47e-3).

Sabotages (each must turn its arm red; restored by `git checkout` of the
file, then one `make all`, known trap of CLAUDE.md section 8):
freeze the density at the initial composition (arms 1, 2); price the make-up
at the retentate's density (arm 3); drop the make-up of the interval that
ends at the switch (arm 4); remove the re-base on a charge (arm 5).

`check_liquid_density_entry_callers.py:51` keeps the count 1 for
`BatchDiafilter.cpp`: the three liquids go through one helper.

---------------------------------------------------------------------------

## 7. Reach (computed with `bin/curate/reach.py`'s `reach()` on the file lists; to be re-read from `bin/integrate --plan` on the real diff)

| change | cases | sweep |
|---|---|---|
| S0: four `controlDict` | the four cases | no |
| S1: `BatchDiafilter.{H,cpp}`, the five cases, the gate, docs, `modelDocs.ts` | 5 (the diafilter cases), 98 text gates, `--gui` | no |
| S2: the same unit files, the new case | 6 | no |
| `src/applications/choupoBatch/main.cpp` (C1009 E2, the banner of B3) | every case of the binary | FULL, "a binary's main" |
| `src/unitOperations/PropertySourceDeclarations.cpp` (B7) | shared path | FULL |
| `src/unitOperations/membrane/transport/TransportModel.H` (C1009 E6 accessor) | shared path (`FitParametersMembrane.cpp`) | FULL |

So C708 and C709 stay in feature reach if, and only if, they touch the unit's
two files and no shared header.  The three full-reach items are named and
left for a lot that already walks the sweep.

---------------------------------------------------------------------------

## 8. Documentation owed (rule 3, acceptance of each slice)

* Theory Guide: `sec:uf-batch-plant` (`docs/theoryGuide.tex:37867`) has a
  paragraph "Known step (backlog C708)": removed, replaced by the balance of
  2.2.  `sec:batch-diafiltration` (`:38618`): the equations as implemented
  (three densities, the one-pressure convention, `W_out`), validity (additive
  volumes give a constant level; otherwise the drift is printed), source;
  in S2 a labelled subsection `sec:batch-diafiltration-arcs` (the ratio, the
  diavolume integral, the kept-amount law with its derivation, the arc KPIs).
* Theory link: `gui/src/case/modelDocs.ts` has NO `batchDiafilter` entry
  today; add `batchDiafilter: "sec:batch-diafiltration"`.
* Tutorials Guide (`docs/tutorialsGuide-batch.tex:2031-2169`) and
  `docs/tutorials-catalogue.md:237`: the moved numbers of the five cases in
  S1; the witness entry in S2.
* `docs/ai/unit-ops.md:4340` (`### batchDiafilter`) and `:4569-4578` (the
  `setParameter` keys), `docs/ai/packs/transient.md:61-66`, capability index;
  `docs/userGuide.tex:4685-4857`.
* PDFs rebuilt; `make wasm-gui` after the engine change lands (the plant page
  runs 04 and 04b live).
* GUI: `ufPlantEngineRun.json` re-recorded by its recorder; the density-step
  text and attribute (`UfPlant.tsx:109,151-152`, `ufPlantLive.ts:221-222`,
  `densityStep()`) and their tests turned from "the step is 1.8 %" to "the
  restart is an identity".
* BRAIN row of Membranes; BACKLOG rows C708, C709 and the two blocked meters.

---------------------------------------------------------------------------

## 9. Building slices (about 60 tool calls each, in this order)

**S0. The stepping the cases meant** (no compile).  Owns the `controlDict`
of diafilter01, 02, 04, 04b (`timeStepping adaptive;`, comment corrected),
their four `expected`, 04b's re-chain and READMEs where a number is quoted.
Evidence: the table of B3 reproduced; closures printed.  May ride S1's lot as
its own commit so the goldens are validated once.

**S1. C708 alone** (compile).  Owns `src/unitOperations/batch/BatchDiafilter.{H,cpp}`;
diafilter03's `constant/thermoPhysPropDict` (bound and reason); 04b's
`0/internalStates/retentate` and `controlDict` (`endTime`); the five
`expected` and READMEs; `bin/curate/check_diafiltration.py` arms 1 to 3 with
two sabotages; Theory Guide, `modelDocs.ts`, Tutorials Guide and catalogue,
`docs/ai`; PDFs.  Evidence: the table of 2.4 measured beside the hand column,
each move within 1e-3 of the estimate or explained; `V_final = sum n_i v_i`
to 1e-12 in the five cases; restart identity green; mass and element closures
of the five cases; run time of each case against today's (0.15 s, 1.0 s,
0.9 s measured).  Reach: 5 cases and `--gui`.

**S1b. The page follows** (no compile).  Owns `ufPlantEngineRun.json` (by
its recorder), `UfPlant.tsx`, `ufPlantLive.ts`, their tests and fixtures.
Evidence: the vitest files of the page; the page read at 1280 px.

**S2. C709** (compile).  Owns the same two unit files; the new case
`tutorials/batch/membrane/diafilter05_peg_nacl_one_run/` with its golden;
gate arms 4 and 5 with two sabotages; the labelled Theory Guide subsection;
Tutorials Guide, catalogue, `docs/ai`, capability index; 04 and 04b READMEs
pointing to it.  Evidence: the witness against the hand end state of 4.1;
`arc1` against 04 and `arc2` against 04b; the five older goldens unmoved by
this slice (zero rows); the B4 fixture closed.  Reach: 6 cases.

**S3. Meters** (no compile).  The balance is in S1.  This slice writes the
two blocked items in `BACKLOG.tsv` with what unblocks each (section 5) and,
on the page, labels the bench calibration as the case's data.  Optional,
unit-local, later: C1009 E5 (the `c J` column and its maximum).

**S4. Full-reach leftovers, for a lot that already walks the sweep.**
`PropertySourceDeclarations.cpp:57` (B7); the banner's "fixed RK4" for a unit
whose `step` is Euler (B3); C1009 E2 in the driver.  Needs Vítor's yes for
the sweep, or rides one already approved.

---------------------------------------------------------------------------

## 10. Open questions, and what a reviewer should attack first

**Attack first**

1. **The claim of 2.3 that no volume, concentration or flux row moves.**  It
   rests on additive volumes over the three liquids AND on pricing all three
   at one pressure.  Check `DensityResolver.cpp:309-422` for the permeate's
   and the make-up's constituent sets in each of the five cases (does a set
   of {NaCl, water} with NaCl under `massWithoutVolume` really pass the
   solution record over; does a component at mole fraction zero stay in the
   set), and whether the reference equation for water is evaluated at the
   request's pressure.  If one set resolves differently, rows of that case
   move and the estimate of 2.4 is wrong for it.
2. **`constantVolume` as equal volumes (`Q_d = Q_p`) against a level held
   exactly.**  The design keeps the equation of `:399` and prints the drift
   for a package that is not additive.  A reviewer may hold that a mode named
   constant volume must hold the volume; the price is partial volumes by
   finite differences inside the right-hand side.  Also: the fixed point for
   the permeate's density, and the door's cost per call inside a
   finite-difference Jacobian.
3. **The multi-arc washout law and its pairing** (3.2, item 4): amount ratio
   against concentration ratio, the correction to R1(b), and whether per-arc
   KPIs published only for runs of more than one arc is the right way to
   keep the five goldens unmoved.

**Open**

* Q1. The permeate priced at its own pressure (and the make-up at its
  supply pressure): right physically, 2.3e-4 per 5 bar, breaks the exact hand
  law and needs a legal pressure where the case writes `P_permeate 0 bar`.
  Proposed: not now; named in the Theory Guide.
* Q2. S0 in the same lot as S1 or before it.  Proposed: same lot, own commit.
* Q3. diafilter03's new bound (0.015) and the wording of its reason; whether
  the case should instead stop at a concentration factor that keeps 0.005.
* Q4. The holdup's `V` against the unit's volume (B8): announce the
  difference at start (proposed, backward compatible) or refuse above a
  tolerance (would refuse 04's shipped file as written).
* Q5. `check_one_number` is cited by CLAUDE.md section 2; no file of that
  name is in `bin/curate/`.  Arm 3 does its job for this unit; the general
  gate is not this slice.
* Q6. Which pressure column of the group reports is the channel inlet
  (only Vítor can say); needed before any pressure-drop model is fitted.
* Not verified here: nothing was compiled, so every "after" number is a hand
  estimate; the estimates for 04b assume the re-chain uses 04's end state on
  the stepping the lot finally ships (fixed or adaptive: the two differ by
  2.3e-4, table B3).
