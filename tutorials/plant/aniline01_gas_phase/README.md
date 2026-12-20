# aniline01_gas_phase -- the gas-phase aniline plant (C723 A6)

Nitrobenzene hydrogenated to aniline in a hydrogen loop, the aniline dried and finished to the Ullmann specification: 131.61 kmol/h of aniline (12.26 t/h, about 98 kt/y at 8000 h) at 99.958 % with 423 ppm water and 0.7 ppm nitrobenzene by mass.  The flowsheet follows Ullmann (Kahl et al. 2011, p. 468-470, Fig. 3).  Nitrobenzene is sprayed into a 120-fold hydrogen recycle and passes an adiabatic Pd/alumina bed (300 C, 3 bar).  The effluent raises steam down to 160 C, is cooled to 40 C and is separated under pressure into recycle gas, crude aniline and crude waste water.  The crude aniline is degassed, dewatered in a column with an overhead decanter and finished in a vacuum column.  Five validated pieces are assembled, each copied with its provenance: the rate law with the pellet factor (anilineReactor01_adiabatic_pd, `constant/reactions`), the aniline-water UNIQUAC pair (aniline01_water_lle), hydrogen as a mixed-solvent Henry solute (vlle12_h2_aniline_water_separator, C729), the dewatering column (anilineDewatering01_decanter) and the finishing column (anilineRectification01).  The declared choices are listed in the header of `system/flowsheetDict`.  Theory Guide section `sec:aniline-hydrogenation`.

## The answer (pinned in `expected`)

| quantity | plant | Ullmann p. 470 |
|---|---|---|
| aniline produced (product stream) | 131.612 kmol/h, 12 256.7 kg/h; product stream 12 261.7 kg/h | -- |
| product aniline (mass, by difference) | 99.958 % | min 99.9 %: MET |
| product water | 421 ppm by mass | max 500 ppm: MET |
| product nitrobenzene | 0.7 ppm by mass | max 2 ppm: met, on IDEAL nitrobenzene pairs (a comparison, not a prediction) |
| nitrobenzene fed / converted in the bed | 134.28 kmol/h / 99.9933 % | "> 99 % yield" |
| aniline yield on nitrobenzene fed | 98.01 % | -- |
| H2 make-up (pure) | 418.56 kmol/h, 843.8 kg/h = 68.8 kg per t of aniline (stoichiometric 66.3) | -- |
| H2 consumed by the reaction | 402.81 kmol/h | -- |
| purge (0.1 % of the separator gas) | 16.12 kmol/h, 40.4 kg/h; H2 15.696 kmol/h (97.4 mol %), water 0.408, aniline 0.0148 | -- |
| dissolved-H2 losses | 0.0500 kmol/h: degasser vent 0.0275 (named `vent`, 0.030 kmol/h in all), waste water 0.0224 | -- |
| aniline in the waste water (named `wasteWater`) | 2.1472 kmol/h, 200.0 kg/h, 3.98 wt % of 5 025 kg/h: 1.60 % of the aniline made, NOT recovered (no stripper modelled) | "crude wastewater" |
| aniline in the finishing bottoms (`heavies`) | 0.496 kmol/h, 46.2 kg/h (the 0.50 kmol/h purge that carries the nitrobenzene) | -- |
| bed outlet | 695.98 K (422.8 C), 2.911 bar, bed dP 0.103 bar | max 460 C |
| steam raised (steamMP, 11 bar) | 3073 kmol/h, 55.36 t/h, 196.5 C (12 K of superheat) on 37 421 kW | "high pressure steam" (see below) |
| recycle iterations | none beyond the first pass on the tear `recycleGas` (6 variables, from the 0/ seeds, see below) | -- |

Duties (kW; + added, - removed): feed vaporiser-preheater +38 354 (dowthermA: no feed-effluent exchange modelled, see "Weak points"); steam generator -37 421 (on a heat wire to the boiler, so it is billed once, as steam); cooler 160 -> 40 C -20 500; separator -1 332 (the cooler prices its outlet with ONE liquid; the rest of the condensation, when the water layer forms, is counted here: one machine in the plant, -21 832 in all); recycle compressor 600 shaft (2.900 -> 3.014 bar, eta 0.75); degasser -0.5; crude-aniline preheater +548; dewatering column reboiler +1 101.42 (verified by its own envelope), condenser -575.83, reflux heater +9.86; letdown to 0.4 bar and 422 K -266.2; finishing column reboiler +6 575.04 (verified by its own envelope), condenser -6 569.44.

Closures: mass 100.000 % in total and 99.9993 % on the process scope.  The process residual is 0.124 kg/h on 17 375 kg/h, all of it in the reactor.  It comes from the component records' molar masses: 123.1094 + 3 x 2.016 against 93.12648 + 2 x 18.015, a gap of 0.0009 g per mole reacted, times 134.27 kmol/h.  The elements close exactly (worst element 0.0000 %; C, H, N, O to 2e-4 kmol/h).  Energy (first law at the plant boundary, element datum): residual -0.303 kW on 151 275 kW exchanged (-2.0e-4 %).  Pins: `pinned` under strict pins.  Every utility record a run allocates was pinned by hand (C728).

## Each section against its stand-alone case

| section | plant | stand-alone | why they differ |
|---|---|---|---|
| bed inlet H2:NB | about 120 | 120 (anilineReactor01 bed120) | -- |
| bed outlet T | 695.98 K | 700.27 K | the plant's gas is not dry hydrogen: it carries the 40 C separator's water and aniline vapour (water 407, aniline 14.8 kmol/h in the recycle), a higher heat capacity per mole |
| X_NB | 99.9933 % | 99.9949 % | the cooler bed |
| bed dP | 0.103 bar (D 5.50 m, L 1.02 m) | 0.089 bar (D 1.5 m) | the same velocity scaled by area, a denser gas (the vapours above) |
| organic layer from the separator | 173.68 kmol/h at 2.9 bar, H2 0.041 | 173.57 kmol/h at 1 atm (anilineDewatering01's decanter) | the plant makes 134.27 kmol/h of aniline (the stand-alone assumed 134.2), and the layer dissolves H2 |
| dewatering distillate (decanter water draw) | 41.25 kmol/h, H2 0.0137 | 41.17 kmol/h | 41.17 on the plant's feed left 540 ppm of water in the product.  41.25 (the draw maximum is 41.5) gives 423 ppm |
| dry aniline (dewatering bottoms) | 132.404 kmol/h at 455.48 K, x_water 0.00217 | 132.3956 kmol/h at 455.22 K, x_water 0.00251 | the larger draw |
| dewatering reboiler / condenser | 1101.42 / -575.83 kW | 1102.42 / -574.55 kW | the feed is 0.1 kmol/h richer and carries 0.0137 kmol/h of H2 |
| finishing product water / nitrobenzene | 421 / 0.7 ppm | 488 / 1.01 ppm | a drier feed, and less nitrobenzene (0.0082 against the stand-alone's assumed 0.0125 kmol/h: the bed converts more than the 99.99 % assumed, and some leaves in the water) |
| finishing reboiler / condenser | 6575.04 / -6569.44 kW | 6582.74 / -6579.88 kW | the same column, a 0.01 kmol/h larger feed with less water |
| separator | one VLLE flash at 40 C, 2.9 bar, 95 % H2 | vlle12: VLLE at 10 bar, 14 % H2 | the feed; until 2026-12-20 the plant asked a vapour-liquid drum and then a liquid-liquid boot, because the flash refused this feed.  The gas was then in equilibrium with a single liquid that does not exist, and carried 20 % too much water (489 against 408 kmol/h) |

## Declared choices made in this slice

* **Steam at 11 bar, the steamMP header, not the 2.5 bar steamLP the first draft named, and not "4 bar".**  Ullmann says the heat of reaction raises "high pressure steam".  The catalogue's steamHP (41 bar) boils at 252 C, above the effluent's 160 C outlet and above where the effluent would be when the water starts to boil, so it is infeasible.  At 11 bar the feed water's preheat (105 -> 184 C) is 13.9 % of the duty.  The effluent is a gas with no condensation above 160 C, so treating its heat as linear in T puts it at about 196.6 C where the water begins to boil: a pinch of about 12.5 K over the 184.06 C saturation.  This is a hand estimate: no exchanger profile is modelled on the heat wire.  steamMP is therefore the highest catalogue level the declared 160 C outlet allows.  The boiler feed (3073 kmol/h, 105 C, 11 bar) was sized so that the steam left saturated (vf 0.9997) with the earlier water record.  With water's liquid enthalpy on the CODATA datum and the IAPWS-95 heat capacity the same flow on the same duty leaves superheated, at 196.5 C against 184.06 C; the declared flow was not changed.
* **Degasser at 40 C, 1 atm** (after the separator, before the preheater).  A degasser at the column's 379 K vented 1.06 kmol/h, 90 % of it water and 0.065 kmol/h aniline.  The cold one vents 0.030 kmol/h, 93 % H2.  The H2 still dissolved (0.0137 kmol/h) goes overhead in the column and leaves in the decanter's water draw: the decanter has no vent (C732).
* **Recycle compressor 600 kW** (was 540).  At 540 kW the bed's outlet (2.896 bar then) was below the 2.9 bar separator, so the separator raised the pressure.
* **Loop seeds.**  The dewatering column runs on every trial of the loop's Newton, and the stand-alone init0 seeds gave it a feed it could not converge on, so the run was refused.  The 0/ states of the loop's streams are therefore the converged state of a loop-only run (the same flowsheet up to the degasser), taken again when the separator became one three-phase flash.  From those seeds the plant is converged at the first pass.

## Weak points (announced, not hidden)

* No feed-effluent exchange: the gas is preheated to 300 C by a utility (38.6 MW of dowthermA) while the effluent exports 37.5 MW as steam.  Ullmann says the heat of hydrogenation is used "for steam production and for heating up the recycle gas stream".  The heat-integrated loop is the next slice.
* The aniline in the waste water (1.6 % of the production) is not recovered.  A real plant strips it.
* Nitrobenzene pairs are IDEAL (no primary pair in hand).  The 0.7 ppm figure is a comparison, not a prediction.
* The aniline-water pair is fit-consistency only.  It has no independent anchor until Griswold et al. 1940 is read.
* Aniline's Antoine line is fitted only from 420.7 K.  The 40 C separator, the degasser and the decanter use the CONTINUED vapour pressure, announced in every run.
* The H2 solubility rests on one measurement (Srebniak et al. 2017).  Its mixture data lie below both pure-solvent constants, which no mixing rule reproduces (C729).
* The dewatering column's summary prints the overhead vapour as the "distillate", and its bubble point does not converge on the H2-bearing vapour (a numerics warning).  The stream drawn is the decanter water at 313.15 K (C726).
