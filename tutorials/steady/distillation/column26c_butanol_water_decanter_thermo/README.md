# column26c_butanol_water_decanter_thermo -- the decanter on its own property variant

column26's column (30 kmol/h water + 70 kmol/h 1-butanol, 370 K, 1 atm,
10 stages, `model fullMESH;`, feed on stage 5, distillate 28 kmol/h, decanter
at 313.15 K with the organic layer refluxed whole) with ONE line added:

    condenser { type decanter; T 313.15 K; reflux organic; thermo tieLines; }

## What it shows

One parameter set rarely serves both zones of a heteroazeotropic column.  A
pair fitted to bubble points is the right one for the hot stages and often
places the binodal badly at the decanter temperature; a pair regressed on
measured tie lines is the right one for the decanter and is not meant for the
vapour-liquid equilibrium of the stages.  `thermo <variant>;` inside the
`condenser { type decanter; }` block names a variant of
`constant/thermoPhysPropDict` (declared under `variants { }`, the grammar a
unit uses for its own) for **the liquid-liquid split and nothing else**:

* the stages keep the case's system: UNIQUAC, the pair's record in
  `constant/parameters/UNIQUAC/`;
* the decanter reads the variant `tieLines`: NRTL, the pair's record in
  `constant/parameters/NRTL/` (regressed on liquid-liquid tie lines; its own
  header says it is not for the homogeneous butanol-rich VLE at 1 atm);
* **every enthalpy stays on the column's package**: the layers', the
  reflux's, the distillate's, the condenser duty.  The variant's package is
  never asked for an enthalpy (the engine keeps it behind a handle only the
  decanter's split can open), so no stream crosses a model boundary and the
  energy report carries no step.

The run says it three times, each once: the resolved view of the variant
("used INSIDE a unit only ... no stream is priced on this world"), the
decanter block ("variant 'tieLines' ... decides the split; the stages and
every enthalpy are the column's"), and the product line ("the distillate was
judged ONE stable liquid on variant 'tieLines' ... and leaves priced on the
column's own surface").

## Numbers

| | column26 (one set) | column26c (decanter on `tieLines`) |
|---|---|---|
| reflux ratio R (a result) | 1.28622858 | 1.28233505 |
| organic fraction of the condensate | 0.5626 | 0.561852 |
| distillate, x water | 0.982562 | 0.982266 |
| organic layer, x water | (UNIQUAC) | 0.524317 |
| reboiler duty, kW | 900.334 | 899.283 |
| reboiler's own envelope, kW | 900.334 | 899.283 |
| condenser duty, kW | | -868.308 |
| liquid-liquid closure | 1e-15 | 1.1e-16 |

The two pairs happen to place this binodal close together at 313.15 K, so the
column moves little; the case is the witness of the grammar and of the
one-surface energy balance, not a claim that either set is the better one.

## What it does NOT model

The variant decides the decanter only: not a stage, not a product enthalpy.
The distillate is one liquid in the variant's world; the column's own package
is not asked whether it would split it again (announced).  A `thermo` key in
a `condenser` that is not `type decanter`, or in a sub-block of any other
unit, is refused by name.  The variant must list the column's components in
the same order.  Everything column26 does not model, this case does not
either.

## Target

No published target; logic checks only (MinMax):

* the liquid-liquid closure of the layers on the variant's own activity
  model, 1.1e-16;
* the reboiler duty of the overall balance equal to the one read on the
  reboiler's own envelope (899.283411 kW both), with both packages in play;
* mass, element and energy closure of the plant (reports/balances), energy
  with no model-boundary step;
* column26 and column26b, which name no variant, print the same numbers as
  before (their goldens).
