# anilineDewatering01_decanter -- separator and dewatering column of the aniline plant

Item C723, slice A4.  The condensed reactor effluent (aniline 134.2, water
268.4, nitrobenzene 0.0134 kmol/h) is split at 40 C (`decanter01`, the same
split as `tutorials/steady/flash/anilineDecanter01_ll`); the organic layer
(173.57 kmol/h, x_water 0.2372) is preheated to 379 K (`preheat01`, just below
its 379.98 K bubble point) and dewatered in a 12-stage column (`dewater`,
`model fullMESH`, 1 atm, feed on stage 2) whose overhead -- the aniline-water
heteroazeotrope, about 94 % water -- is condensed and settled at 40 C: the
water layer is drawn, the whole organic layer returns, warmed to 377 K.

## What the column does, and why it is specified this way

The column is a STRIPPER: the liquid fed near the top is the product side,
water leaves overhead at the heteroazeotrope, dry aniline at the bottom.  The
decanter returns the whole organic layer, so the reflux is a RESULT
(R = 0.0784) and the one specification is the water-layer draw
`distillateRate`.  The draw is fixed by the WATER BALANCE, not chosen freely:
the draw's layer is fixed by the tie line at 40 C (x_water 0.99205), so
D_max = 41.1747 / 0.99205 = 41.506 kmol/h (the bottoms dry to zero water); every
draw above it is infeasible.  The product specification (water <= 500 ppm by
mass in aniline; Ullmann's Encyclopedia, "Aniline", p. 470) gives D = 41.16 kmol/h at the
limit; the case declares 41.17 kmol/h.  A 1 % change in D moves the bottoms
water by about 120 %: the draw is hypersensitive, as in any decanter column.

## The answer (pinned in `expected`)

| quantity | value |
|---|---|
| anilineDry | 132.396 kmol/h, 455.22 K; water 0.3321 kmol/h = 486 ppm by mass (spec 500) |
| columnAqueous (draw, 313.15 K) | 41.17 kmol/h, x_aniline 0.00795 (0.327 kmol/h aniline) |
| reflux (organic layer) | 3.23 kmol/h, R = 0.0784 (a result) |
| reboiler | 1102.42 kW, VERIFIED by the reboiler's own envelope (same 1102.42 kW) |
| condenser + decanter | -574.55 kW |
| organic return heater | 9.79 kW (`Q_refluxHeater_kW`, no utility allocated) |
| feed preheater | 543.45 kW |
| liquid stability (`certifyLiquids yes`) | 12 of 12 stages PROVEN one liquid |

The stripping profile is PINCHED at the feed: stages 2-8 carry the feed's
composition (x_water 0.240).  With the draw fixed by the balance the purity
does not depend on the stage count; fewer stages would serve.

## Two design choices the column needs, and why

1. **Feed preheated to 379 K.**  With the organic layer fed at 40 C the
   subcooled feed condenses the water-rich vapour on the feed stage; the
   full MESH converges (7 iterations) but stage 2's liquid (x_water 0.376 at
   371.65 K) is unstable as ONE liquid (tm < 0) and the run is refused by
   name.  With `liquidPhases two` the engine does not initialise the split
   stages (open engine item).  Preheating against the hot bottoms is the
   plant's practice; here it is a `phaseChanger` with its duty printed.
2. **Organic return warmed to 377 K.**  Returned at the decanter's 313.15 K,
   the full MESH stalls at ||F|| ~ 3e-3 (largest residual on a stripping
   stage's energy row) from every start (the constant-molal-overflow seed,
   the thermodynamic profile, a declared converged profile); at 350 K and
   above it converges in 5-7 iterations, at 330 K it stalls.  The return is
   3 % of the column's liquid; warming it costs 9.8 kW.  Open engine item.

## Balances

Mass 100.000 %, elements 0.0000 % off, plant first law residual 0.0000 kW;
the reboiler duty is verified by its own envelope.  The decanter's LL split
(the separator and the column's decanter) carries no heat of demixing: the
liquid enthalpy has no excess term coherent with UNIQUAC, so the separator's
duty is printed UNAVAILABLE.  OPEN ENERGY ITEM: H^E of the pair in the liquid
enthalpy.

## Thermodynamics and data

UNIQUAC, the case's own aniline-water record (fitted by the engine in
`tutorials/props/compare/aniline01_water_lle`, fit-consistency only; its
heteroazeotrope 372.25 K, y_aniline 0.042, not yet held against a
measurement).  Nitrobenzene pairs declared ideal (ppm level).  The aniline
Antoine line is fitted above 420.7 K; the top stages (377-382 K) read it
CONTINUED in ln P vs 1/T, announced in the run: the top of the column rests on
an extrapolated vapour pressure.  The column's summary line prints the
"Distillate" at the top stage's T and vapour composition (379.68 K,
x_aniline 0.0628); the drawn stream is the water layer at 313.15 K
(x_aniline 0.00795), as the stream table and `columnAqueous` say.

Sealed (`constant/propertyManifest`, `bin/choupo-import --pin`).
