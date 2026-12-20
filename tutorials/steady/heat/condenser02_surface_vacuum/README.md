# condenser02_surface_vacuum -- a surface condenser at vacuum

Pure steam, 19983 kmol/h (5550.93 mol/s, **100 kg/s**, the exhaust of a utility turbine of about 360 t/h) at 0.1 bar (saturation 318.96 K), enters a bundle of 16970 horizontal tubes (25 mm outside, 21 mm inside, 2 m long, carbon steel) cooled by water at 293.15 K.  The `phaseChanger` runs in `model geometry;`: a Nusselt laminar film on the tube, the tube wall and the cooling-water film (8000 W/m2/K) are three resistances in series, and the duty is a RESULT.  The tube count is the largest whole number of tubes below the area at which the engine says the steam is exhausted (2665.7 m2 at this coolant; the bundle has 2665.6 m2), so almost all of the steam condenses.  Every figure below is a row of the case's `expected` file.

**Scale.**  Until 20-12 the case was one bundle of bench size (100 kmol/h, 84 tubes, 13 m2); it now carries 100 kg/s through 16970 tubes of the same geometry, 2666 m2, the area rule unchanged (one tube more and the engine refuses).  U, the three resistances, the wall temperature and the film difference are the bench case's, to the digit: the geometry scales with the flow.

## What the run shows

| quantity | value |
|---|---|
| duty | 239.20 MW<!--golden: kpi condenser Q_kW *-0.001--> removed, against 239.21 MW<!--golden: kpi condenser Q_capacity_kW *0.001--> that condensing the whole feed would take |
| vapour fraction at the outlet | 2.642<!--golden: kpi condenser vf_out *1e5--> x 1e-5 |
| outlet temperature | 318.96 K<!--golden: kpi condenser T_out--> (saturation) |
| wall temperature (solved) | 310.41 K<!--golden: kpi condenser T_wall--> |
| film temperature difference | 8.54 K<!--golden: kpi condenser dT_film--> |
| condensing-film coefficient | 10504 W/m2/K<!--golden: kpi condenser h_condensation--> |
| overall coefficient U | 3477.1 W/m2/K<!--golden: kpi condenser U_overall--> |

The three resistances, in 1e-4 m2 K/W: coolant film **1.488**<!--golden: kpi condenser R_coolant *1e4-->, condensing film **0.952**<!--golden: kpi condenser R_film *1e4-->, tube wall **0.436**<!--golden: kpi condenser R_wall *1e4-->.  At these inputs the COOLANT side controls (the engine's `controllingResistanceCode` is 1, "coolant-side"): the condensing film, the part a condenser lesson usually dwells on, is the second.  That is what this run says; with another coolant coefficient it can change.

## Hand checks (quotients of rows of one run)

* U is the reciprocal of the sum of the three resistances: 1 / 2.876e-4 = 3477 W/m2/K.
* The duty is U x A x (Tsat - T_coolant): 3477.1 x 2665.6 m2<!--golden: kpi condenser area--> x 25.81 K = 239.2 MW, the engine's own cross-check `Q_UAdT_kW` is 239.20 MW<!--golden: kpi condenser Q_UAdT_kW *0.001-->.
* Fraction of the steam's latent heat removed: 239.20 / 239.21 = 99.997 %; the rest of the vapour fraction, 2.6e-5, is what remains uncondensed.

## Closures

Mass 100 %, element balance 0.0000 % off, energy per unit held, second law held, exergy ledger held.  The global energy boundary: feeds 258.39 MW<!--golden: boundary global H_feeds_kW *0.001-->, products 19.19 MW<!--golden: boundary global H_products_kW *0.001-->, boundary heat -239.20 MW<!--golden: boundary global Q_boundary_kW *0.001-->.

## Limits (named)

* **The pressure is an input.**  The coolant of the geometry mode has one temperature and no flow, so the case does not compute the pressure a cooling-water flow would hold, and no cooling-water temperature rise.  A real condenser has margin in its area and its pressure floats.
* **Beyond the exhausting area the engine refuses.**  Make the bundle larger than 2665.7 m2 (16971 tubes or more) and the run stops with the sentence naming that area; the model carries no coolant flow to subcool the condensate.  The shipped bundle is deliberately just under it.
* **No air.**  `model geometry;` with a non-condensable in the feed is refused (no liquid density for the mixture); see `condenser03_air_in_steam` for the air in the flowsheet.
* **No mist.**  A wet feed (quality below 1) is not measured here: the geometry mode books a vapour feed.

## What to try

Change `nTubes` in `system/flowsheetDict` (16970 down to 4800 gives an undersized bundle, at this pressure), the coolant `T_in` and `h`, or the pressure in `0/steam` (with the saturation temperature that goes with it).
