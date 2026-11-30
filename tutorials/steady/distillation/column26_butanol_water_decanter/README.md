# column26_butanol_water_decanter -- wet 1-butanol dried in one column with an overhead decanter

Wet 1-butanol (30 kmol/h water + 70 kmol/h 1-butanol, 100 kmol/h, 370 K,
1 atm) in a 10-stage column, `model fullMESH;`, feed on stage 5,
distillate 28 kmol/h (no reflux ratio: the decanter fixes it).  UNIQUAC liquid, ideal-gas vapour, the
liquid-liquid fit of the water + 1-butanol pair
(`constant/parameters/UNIQUAC/`, Winkelman, Kraai and Heeres, *Fluid Phase
Equilibria* 284 (2009) 71-79, Table 2).

## What it shows

Water + 1-butanol is a **heteroazeotrope**: the overhead vapour condenses
into two liquids.  A total condenser that returns it as ONE liquid is
refused (the condensate is tested like a stage liquid, see
`column29_refused_two_liquids`).  The remedy is the decanter:

    condenser { type decanter; T 313.15 K; reflux organic; }

The condensate (the vapour leaving stage 1) is cooled to 313.15 K at the
column-top pressure and split by the **same liquid-liquid kernel the flash
uses** (`phaseSet LL`: tangent-plane decision, Gibbs minimisation,
equal-activity Newton polish).  The butanol-rich layer is the reflux, the
water-rich layer leaves as the distillate; the bottoms are dry butanol.

The run prints the decanter block: both liquids, the fraction of the
condensate that is each, which liquid refluxes, the distillate, and the
liquid-liquid closure max |ln(gamma x)_I - ln(gamma x)_II|.

## How the reflux is closed

The whole butanol-rich layer returns as reflux and the whole water-rich layer
is the distillate, so the decanter **fixes the reflux** and the column has one
specification fewer: `distillateRate` alone.  `refluxRatio` together with a
decanter is refused by name.  R is a **result**, R = w_organic / w_aqueous of the condensate's lever rule; R and the
two layers are unknowns of the column's own Newton (iso-activity, lever and
whole-layer-reflux rows, started on the heterogeneous branch).  Here R =
1.28622858, the organic layer is 56.3 % of the 64.01 kmol/h condensate, and the
distillate is the aqueous layer itself (water 0.982562): one liquid at the
binodal.  The engine tests every published liquid, the distillate included,
with the tangent-plane test and refuses a column that would print two liquids
as one.  `reflux ( fOrg fAq )` (a share of each layer) is refused: it leaves a
two-liquid distillate, which this column does not publish.

The case ships `model fullMESH;`, the rigorous answer: the stage enthalpies
are the model's own, so the reboiler duty closes the reboiler's envelope on the
solver's stage traffic (900.334 kW against 900.334 kW).  Under `model
simultaneous;` (constant molar overflow seed of the same equations) the case
also converges, but at R = 1.44657062 and a reboiler of 964.59 kW against an
envelope of 898.15 kW (7 % apart: the constant-overflow energy balance is not
the stage enthalpy balance); the gate runs both.  A condensate that is one liquid at the decanter temperature has
nothing to decant and is refused by name.  The condenser duty includes the
subcooling to the decanter temperature, and the reflux enters the top tray at
that temperature.

## What it does NOT model

No second liquid on a stage (slice B2 of C538: stage liquids are tested and
refused if they split), no decanter on a partial condenser, none under
`model WangHenke;` or the rate-based column; the distillate is published as one
liquid at the decanter temperature.  The
decanter is one equilibrium split, not a residence-time model.

## Target

No published target; logic checks only (MinMax):

* the liquid-liquid fugacity closure on the decanter, about 1e-15 against a
  1e-9 gate;
* the lever rule y1 = w x_org + (1-w) x_aq recomputed from the engine's
  full-precision KPIs (residual 6e-17), and R equal to w_org/w_aq;
* mass, element and energy closure of the plant (reports/balances);
* every shipped column with a `total` or `partial` condenser prints the
  same bytes as before (their goldens).
