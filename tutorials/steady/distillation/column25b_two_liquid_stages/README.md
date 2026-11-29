# column25_refused_two_liquids -- a column that refuses to print a liquid that cannot exist

Water + 1-butanol (50/50, 100 kmol/h feed at 340 K, 1 atm) in a 15-stage
column: feed on stage 8, R = 3, distillate 50 kmol/h, `model simultaneous;`,
UNIQUAC liquid with an ideal-gas vapour.  **This case is refused on purpose**
(`.expect-nonconvergence`): the run exits 1 and says why.

## What happens

The column solves vapour and **one** liquid on every stage.  Water and
1-butanol are partially miscible, so on the upper stages the liquid the
column converged to lies inside the miscibility gap.  After the model
converges, the Michelsen tangent-plane test (the same code the
liquid-liquid flash uses) is run on every stage liquid.  Here it reads, at
the stage it names, **stage 7**: T = 367.42 K, x(water) = 0.8194,
x(1-butanol) = 0.1806, with a second liquid of composition water 0.9831
lowering the Gibbs energy: **tm = -0.0245** (below -1e-3 means a liquid
phase is missing).  Stages 1-12 are affected.  The temperatures, K-values
and duties of those stages would be those of a liquid that cannot exist, so
the run is not converged.

## The remedy

A column that carries two liquids on a stage is not built yet (C538
slice B).  A condensate that splits belongs in the overhead decanter
(`condenser { type decanter; T <K>; reflux organic; }`, witness
`column26_butanol_water_decanter`).  Choose a specification whose stage
liquids stay outside the gap, or wait for slice B.

## The data

The UNIQUAC pair is the case's own record in `constant/parameters/UNIQUAC/`:
Winkelman, Kraai and Heeres, *Fluid Phase Equilibria* 284 (2009) 71-79,
doi 10.1016/j.fluid.2009.06.013, Table 2, p. 73 (the liquid-liquid fit,
valid 273-363 K), the same record as `vlle01_waterButanol`.  A fit made to
vapour-liquid data alone may show no gap at all; this one is fitted to the
liquid-liquid equilibrium, which is why it predicts the split.

## How it is held

The sweep skips a refusal marker, so `bin/curate/check_column_liquid_stability.py`
runs this case and asserts the message (stage, T, x, trial liquid, tm below
-1e-3, the remedy), and cross-checks the refused stage against the
liquid-liquid flash: two codes, one verdict.
