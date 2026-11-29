# column26_butanol_water_decanter -- wet 1-butanol dried in one column with an overhead decanter

Wet 1-butanol (30 kmol/h water + 70 kmol/h 1-butanol, 100 kmol/h, 370 K,
1 atm) in a 10-stage column, `model simultaneous;`, feed on stage 5,
R = 1.5, distillate 29 kmol/h.  UNIQUAC liquid, ideal-gas vapour, the
liquid-liquid fit of the water + 1-butanol pair
(`constant/parameters/UNIQUAC/`, Winkelman, Kraai and Heeres, *Fluid Phase
Equilibria* 284 (2009) 71-79, Table 2).

## What it shows

Water + 1-butanol is a **heteroazeotrope**: the overhead vapour condenses
into two liquids.  A total condenser that returns it as ONE liquid is
refused (the condensate is tested like a stage liquid, see
`column25_refused_two_liquids`).  The remedy is the decanter:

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

The column keeps its two specifications (R, D).  The reflux flow R D is
drawn from the declared liquid (`organic`, `aqueous`, or `reflux ( fOrg fAq );`
the fractions of the reflux taken from each); what is not refluxed is the
distillate.  So if the condensate holds less of that liquid than R D, the
converged column is **refused by name** (the decanter cannot supply the
reflux), and on a Newton trial the shortfall is made up by the other liquid
so that the residual stays continuous.  Here the organic layer is 60.8 % of
the 72.5 kmol/h condensate, 44.1 kmol/h, and 43.5 kmol/h return: 0.59 kmol/h
of organic liquid leave with the distillate (printed as the "surplus").  The
same column under `model fullMESH;` solves with an energy-consistent top
vapour that is richer in water, so the organic layer is smaller and R = 1.5
is refused there; a lower reflux ratio (0.7 was run) converges under both.

A condensate that is one liquid at the decanter temperature behaves as a
total condenser (announced).  The condenser duty includes the subcooling to
the decanter temperature, and the reflux enters the top tray at that
temperature.

## What it does NOT model

No second liquid on a stage (slice B2 of C538: stage liquids are tested and
refused if they split), no decanter on a partial condenser, none under
`model WangHenke;` or the rate-based column; the distillate is published as one
liquid at the decanter temperature (when a surplus of the organic layer leaves
with it, that stream is two liquids and is priced as one mixed liquid).  The
decanter is one equilibrium split, not a residence-time model.

## Target

No published target; logic checks only (MinMax):

* the liquid-liquid fugacity closure on the decanter, about 1e-15 against a
  1e-9 gate;
* the lever rule of the split and the column's component balances;
* mass, element and energy closure of the plant (reports/balances);
* every shipped column with a `total` or `partial` condenser prints the
  same bytes as before (their goldens).
