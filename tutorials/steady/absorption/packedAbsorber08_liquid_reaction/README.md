# packedAbsorber08_liquid_reaction -- an ILLUSTRATIVE rate constant, declared and not measured: a bed whose liquid reacts, in the film and in the bulk

The bed, the gas and the water of `packedAbsorber07_catalytic` without the resin: 1 kmol/h methyl acetate, 36 kmol/h N2 and
3.5 kmol/h water at 323.15 K, 1.3 bar, against 120 kmol/h of clean water in 4 m of 50 mm Pall rings, 0.6 m wide, adiabatic.
The dissolved ester reacts in the liquid, `methylAcetate + water -> methanol + aceticAcid`, r = kx x with kx = 600 kmol/(m3 s).
Real methyl acetate in plain water is slower by many orders of magnitude; kx is chosen so that the film and the bulk both count.

## Key result

- k' = kx/c_L = 600/54.8 = 10.9 1/s, so Ha = sqrt(k' D)/k_L is 0.99 to 1.00: all 40 cells are in the intermediate regime.
- Methyl acetate recovered from the gas: 82.5 %.  Without the reaction the same bed recovers 15.2 %.
- It reacts 36.9 % in the film (8.426e-5 kmol/s) and 63.1 % in the bulk (1.4384e-4).  Together 2.2809e-4 kmol/s, which is
  what was absorbed (2.2903e-4) less what leaves dissolved (9.4e-7).
- By hand: a film whose bulk is empty keeps 1 - 1/cosh(Ha) = 35 % of what enters it.  The run is a little above, because the
  bulk is not quite empty and what it holds feeds the film's reaction too.
- The film is at most 3.9 % of the liquid, yet it does 37 % of the work: the ester is most concentrated there.
- The liquid peaks at 327.7 K inside the bed, 4.5 K above both inlets, on the heat of solution and of reaction.

## Where it reacts, as the constant changes

| kx, kmol/(m3 s) | Ha | recovered | reacts in the film | `locus bulk;` would say |
|---|---|---|---|---|
| 6 | 0.10 | 39.4 % | 4.4 % | 38.5 % |
| 600 (this case) | 1.00 | 82.5 % | 36.9 % | 75.4 %, and it announces that the film is not inert |
| 60000 | 9.98 | 99.4 % | 100.0 % | |

## What it shows

One law, declared once with `locus liquid;`, is resolved as two places joined by a flux.  The film is solved in closed form
(a = Ha coth Ha, b = Ha/sinh Ha); the bulk is the holdup less the film.  The columns `N0_`, `Ndelta_`, `filmConsumed_` and
`bulkConsumed_methylAcetate` of profile.csv give both in every cell (Theory Guide `sec:packedAbsorberLiquidReaction`).

The run says that the liquid would lose its ester up to 9.5 times over while it crosses one cell (theta).  The cell means are
right, and so is the bed (halving the cells moves the outlet by 1.5e-3 of what is transferred), but the x of the liquid
between two cells alternates about its slow profile: read the means, or declare more segments.

Not a validation: the constant is invented, so no number here says anything about methyl acetate.
