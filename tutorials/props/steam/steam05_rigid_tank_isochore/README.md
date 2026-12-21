# steam05_rigid_tank_isochore — the sealed tank of water, heated

`choupoProps` on water.  A rigid, sealed tank holds water and its vapour (no air);
its mean density is how full it is, and heating moves the state along a line of
constant specific volume.  The case gives the two parts of that line the EduTool
`thermo-experiments` (Experiment 2, the sealed tank) draws:

* `dome` (`steamTables`, IAPWS-IF97): the saturation line from 100 degC to 373.9 degC,
  111 rows: `T`, `psat`, `v_f`, `v_g`, `h_f`, `h_g`, `s_f`, `s_g`, `h_fg`.  While two phases
  remain the tank is a mixture of the two saturated legs, and these columns feed every fill.
* `fill<rho>_<T>` (`referenceEoS`, IAPWS-95): the single-phase state at the mean density
  `rho` and temperature `T` after the last phase is gone: `p`, `u`.  Fills of 150, 322 and
  500 kg/m3 at 650, 700 and 750 K, and 700 kg/m3 (a liquid-full vessel) at 590 and 650 K.
* `joinIF97` and `joinIAPWS95`: the saturation pressure of the two formulations at 640 K.

## The lesson

1. Whether the liquid level rises until the tank is liquid-full or falls until it is dry is
   decided by one number, the mean density against the critical density (322 kg/m3 in
   `src/thermo/iapws/IF97.H`).  Only a tank filled to the critical density passes through the
   critical point.
2. While two phases remain, the pressure is the saturation pressure of the temperature, the
   same for every fill; the fills differ only in what the heat does to the level.
3. The page's lever rule `x = (v - v_f)/(v_g - v_f)`, `level = (1 - x) v_f / v` and
   `u = (1 - x) u_f + x u_g` are arithmetic on these rows, marked `page` on the screen.

## What to try

Read the rows of `expected`: the point count and the end pressures of `dome`, the `p` and `u`
of each `fill<rho>_<T>`, and the two `psat` rows at 640 K.  The page's test holds the lever
rule, the common pressure and the agreement of the two formulations on the recorded run.

## Limits

No air; uniform temperature; equilibrium at every instant.  The dome is IF97 and the
continuation IAPWS-95, announced on the page with the pressure of both at one temperature.
