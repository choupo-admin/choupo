# C1062 (2 of 2): a chapter for the empty node "Simultaneous transport"

Status: design, 2026-12-24.  EduTools only; no engine change, no shipped case changed.  Built SECOND: it uses the film thickness
delta = D/k and the product c D of `diffusion-and-films` (note `c1062-mass-transfer.md`), with the same notation.
Tool id `condensing-through-air`, title "Condensing through air", first and only child of the node `simultaneous-transport`
(branch "3. Transport phenomena" of `gui/src/ui/methods/curriculumTree.ts`).

## The engineering question

A turbine condenser holds 0.1 bar on Monday.  On Friday, with the same cooling water and the same steam, the pressure is higher and the
turbine gives less power.  Nothing is fouled.  A flange leaks a little air.  How can a gas that is one part in a hundred (or in ten
thousand) of the steam take away the vacuum, and why does every vacuum condenser carry a vent, a colder corner and an ejector?

## Bad news first (what in the brief is wrong or cannot be done)

1. **The engine solves no rate of condensation with air.  There is no Colburn-Hougen, no interface temperature and no Lewis factor
   in `condenser03_air_in_steam`.**  The case is four EQUILIBRIUM units: two `condenser` units set by `outletT` (318 K and 303 K) and
   two `isothermalFlash` units at 0.1 bar.  The film mode (`model geometry;`, Nusselt film, wall, coolant: `condenser01`,
   `condenser02`) REFUSES a feed with a non-condensable gas.  So the statement of the brief, that a film with air loses its
   coefficient, cannot be a run.  The grep of `src/` for "Colburn" finds only tray and packing code.
2. **"One per cent of air loses much of its coefficient" is true only for a gas that stands still.**  Hand balance on engine rows
   (table C below): with a gas film of 0.3 mm, 1 % of air costs 1.4 % of the flux; 1 mm, 5 %; 3 mm, 37 %; 10 mm, 78 %.  The
   famous measurement (Othmer 1929: steam on a tube in a vessel, natural convection) is the thick-film end.  The chapter must say
   both, or it teaches a number that a swept tube bank does not show.  What is true everywhere is the other half: the air
   ACCUMULATES as the steam condenses, so the last rows always meet a rich mixture.
3. **Part of the subject already has a home that the brief did not list: `steam-cycle-equipment`**, section "Air in the steam and the
   air-cooling zone" (air blanketing defined, the two zones, steam per mole of air in the vent, on this same case) and its limit "No
   film coefficient with air ... the film coefficient with air and the air-removal ejector are outside this chapter".  This chapter
   starts exactly where that limit ends and links back; it does not redraw the two-zone flowsheet.
4. **What the engine CAN record is the equilibrium face**, and it is worth a figure: a sweep of the outlet temperature at four air
   fractions and two pressures (96 runs, 0.7 s each, table A).  It shows the accumulation and the vent, not the resistance.
5. **So the middle of the chapter (sections 3 to 5) is hand arithmetic on engine property rows**, one algebraic balance with one
   unknown, solved by the RECORDER (Python, every term printed) and drawn as two curves that cross.  COMMON.md allows hand
   arithmetic shown in full and forbids physics in TypeScript; this keeps both, but the architect should rule on it before the
   build: if a balance solved in the recorder is not acceptable, the smaller thing is sections 1, 2, 6, 7, 8 (five sections, all
   engine rows) added to `steam-cycle-equipment` and `psychro` as two boxes, and the node stays a list of links.  I recommend the
   chapter: the balance is the whole point of "heat and mass at once" and it has one line.
6. **Pressure:** the equilibrium sweep at 1 atm is recorded (table A).  The hand balance was made at 0.1 bar only; the 1 atm column
   of table C is left to the recorder (it needs the Psat rows from 340 to 373 K).  I expect a LARGER loss at 1 atm for the same film
   (c D is the same, table B, but the vapor pressure curve is flatter in relative terms: 3.6 % per K against 5.2 %); not measured.

## What already has a home, and what is left

| subject | chapter (tool id) | section | what it shows |
|---|---|---|---|
| wet bulb, adiabatic saturation, Le^(2/3) | `psychro` | "Adiabatic saturation temperature", "Wet-bulb temperature", "Wet-bulb lines and transport estimates" | the two temperatures and why they differ |
| enthalpy driving force, Lewis factor 1 | `merkel` | "Enthalpy driving force", "Lewis factor" | a cooling tower by one potential |
| constant-rate period at the wet bulb | `drying` | "Constant-rate period", "Wet-bulb temperature at Lewis factor one" | a wet solid in a gas |
| vapor to a condenser under vacuum, air at the ice | `drying-balance`, `freeze-drying` | "Vapor into a condenser under vacuum", "Partial pressure of air at the ice and in the duct" | where the vapor goes |
| Nusselt film, three resistances, vacuum | `steam-cycle-equipment`, `reboiler-condenser-choice` | "The surface condenser and its three resistances", "Under vacuum" | pure vapor on a tube |
| air in the steam as two zones; steam per mole of air | `steam-cycle-equipment` | "Air in the steam and the air-cooling zone" | the vent, by equilibrium |
| ejector against a vacuum pump | `laval-nozzle` | "The steam ejector", "Ejector against a dry vacuum pump" | the machine on the vent |
| diffusion through a stagnant component | `one-flux-many-units` | "Diffusion through a stagnant component" | k^s = k / y_B,LM |
| Le, Sc, Pr, j-factors | `dimensionless-groups` | sections 3 and 6 | definitions |

LEFT TO TEACH: the condensation curve of steam with air (how the air fraction climbs as the steam leaves); the interface that is
colder than the bulk because the steam must diffuse through the air it brought; the one balance that fixes that interface; how the
loss depends on the gas film and on the air fraction; the wet bulb as the same balance with the flux reversed; the vent as a volume
flow.  Enough for a chapter of eight sections, of which three rest on a hand balance (bad news 5).

## Notation (as in `c1062-mass-transfer.md`)

y_a mole fraction of air in the gas; subscripts b bulk, i interface (the surface of the condensate), c coolant; P Pa; p_sat(T) Pa;
T K (degC in the text); N_w mol/(m2 s) flux of water to the wall; c mol/m3; D m2/s; delta m gas-film thickness; k_y = c D/delta
mol/(m2 s); lambda J/mol latent heat; U' W/(m2 K) conductance from the interface to the coolant (condensate film, wall, coolant
film); q W/m2; Le = alpha/D.  Dew point T_dew: p_sat(T_dew) = (1 - y_a,b) P.

## Measured on the engine of 2026-12-24 (scratch copies; one process at a time)

**Pure steam (shipped goldens of `tutorials/steady/heat/condenser02_surface_vacuum`).**  0.1 bar, saturation 318.96 K, coolant 293.15 K:
U 3477.1 W/(m2 K) (coolant film 1.488, condensing film 0.952, wall 0.436 in 1e-4 m2 K/W), film coefficient 10504, wall 310.41 K, duty
239.20 MW on 2665.6 m2.  Flux with the whole difference: 3477.1 x 25.81 = 89.7 kW/m2.  Latent heat from my runs (latent duty over
moles condensed): 43.1 kJ/mol.

**A. The condensation curve (`choupoSolve` on copies of `condenser03_air_in_steam`; script `sweep.py`: `0/exhaust` rewritten to the
air fraction and pressure, both zones' temperatures in `system/flowsheetDict`; 96 runs, 0.7 s each; 100 kg/s of feed).**
"Condensed" is the share of the STEAM that is liquid at that temperature; "steam/air" the moles of steam per mole of air left in
the vapor (it depends on T and P only, which the runs confirm: the same 9.44 at 317 K for 0.1, 1 and 5 % of air).

| 0.1 bar: T, K | steam/air in the vapor | condensed, 0.1 % air | 1 % | 5 % | 20 % | duty at 1 %, MW |
|---|---|---|---|---|---|---|
| 318.9 | 351 | 0.649 | 0 | 0 | 0 | 2.1 |
| 318.7 | 75.95 | 0.924 | 0.233 | 0 | 0 | 57.3 |
| 318.5 | 42.36 | 0.958 | 0.572 | 0 | 0 | 137.9 |
| 318 | 19.90 | 0.980 | 0.799 | 0 | 0 | 191.8 |
| 317 | 9.44 | 0.991 | 0.905 | 0.503 | 0 | 217.3 |
| 316 | 6.06 | 0.994 | 0.939 | 0.681 | 0 | 225.8 |
| 314 | 3.40 | 0.997 | 0.966 | 0.821 | 0.150 | 233.0 |
| 312 | 2.27 | 0.998 | 0.977 | 0.880 | 0.432 | 236.6 |
| 308 | 1.26 | 0.999 | 0.987 | 0.934 | 0.684 | 240.6 |
| 300 | 0.547 | 0.9994 | 0.9945 | 0.971 | 0.863 | 245.7 |
| 298 | 0.458 | 0.9995 | 0.9954 | 0.976 | 0.886 | 246.7 |
| 293 | 0.302 | 0.9997 | 0.9969 | 0.984 | 0.925 | 249.2 |

| 1.013 bar: T, K | steam/air | condensed, 0.1 % air | 1 % | 5 % | 20 % |
|---|---|---|---|---|---|
| 372.8 | 85.8 | 0.914 | 0.133 | 0 | 0 |
| 372 | 24.3 | 0.976 | 0.754 | 0 | 0 |
| 371 | 12.6 | 0.987 | 0.873 | 0.336 | 0 |
| 369 | 6.22 | 0.994 | 0.937 | 0.673 | 0 |
| 365 | 2.89 | 0.997 | 0.971 | 0.848 | 0.278 |
| 360 | 1.59 | 0.998 | 0.984 | 0.916 | 0.603 |
| 350 | 0.70 | 0.9993 | 0.993 | 0.963 | 0.825 |
| 340 | 0.37 | 0.9996 | 0.996 | 0.981 | 0.908 |
| 320 | 0.12 | 0.9999 | 0.9988 | 0.994 | 0.971 |
| 300 | 0.036 | 1.0000 | 0.9996 | 0.998 | 0.991 |

Second route for one cell: steam/air at 293 K, 0.1 bar = p_sat/(P - p_sat); p_sat(293 K) = 2.32 kPa gives 0.302.  Agrees.
Read from it (1 % of air, 0.1 bar): the dew point is only 0.19 K below pure steam (318.76 against 318.96 K), yet the last tenth of the
steam needs 1.7 K, the last hundredth 13 K (steam/air 0.99 at 306 K).  The air fraction in the vapor that is left: 1 % at the inlet,
9.6 % at 317 K, 31 % at 312 K, 44 % at 308 K, 65 % at 300 K (arithmetic: 0.01 over the vapor fraction 0.1044, 0.0327, 0.0226, 0.0155).
The row "300" was asked as 303 K; my script set both zones to 300 K (a replace collision), and the row is labeled by what ran.

**B. Properties of the gas film (`choupoProps`, `propertyPoint` on a copy of `tutorials/props/heat/psychro02_air_water`, package
`( water air )`, Fuller, Chung, modified Eucken; script `gas2.py`; Psat rows by `Psat_water` on a copy of `headNumbers01`).**

| state | D, m2/s | molar volume, m3/mol | c D, mol/(m s) | conductivity, W/(m K) | viscosity, Pa s |
|---|---|---|---|---|---|
| 318 K, 0.1 bar, 1 % air | 2.840e-4 | 0.2644 | 1.074e-3 | 0.02305 | 8.66e-6 |
| 318 K, 0.1 bar, 50 % air | 2.840e-4 | 0.2644 | 1.074e-3 | 0.02535 | 1.351e-5 |
| 373 K, 1.013 bar, 1 % air | 3.705e-5 | 0.03061 | 1.211e-3 | 0.02746 | 1.020e-5 |
| 298.15 K, 1.013 bar, 98 % air | 2.504e-5 | 0.02447 | 1.023e-3 | 0.02678 | 1.830e-5 |

p_sat of water, Pa: 300 K 3536.7; 303 K 4210.5; 306 K 4993.2; 308 K 5582.5; 310 K 6231.2; 312 K 6944.1; 314 K 7726.4; 316 K 8583.6;
317 K 9042.1; 318 K 9521.6; 318.5 K 9769.4; 318.956 K 10000 (the condenser's `Tsat`).

**C. The interface balance by hand (0.1 bar, coolant 293.15 K, U' = 3477.1 W/(m2 K), lambda = 43.1 kJ/mol, c D = 1.074e-3).**
One equation in T_i:  U' (T_i - T_c) = lambda (c D/delta) ln[ (1 - p_sat(T_i)/P) / y_a,b ].  Left: what the tube can take.  Right:
what diffusion through the air can bring (Stefan's logarithm, `one-flux-many-units`).  Solved by bisection on the Psat rows
(ln p linear in 1/T between rows).  Check of one cell by hand: delta 1 mm, y_a,b 0.01: T_i = 317.69 K; p_sat = 9.37 kPa, y_a,i =
0.063; ln 6.3 = 1.84; right side 43100 x 1.074 x 1.84 = 85.2 kW/m2; left side 3477.1 x 24.54 = 85.3.  Closes.

| gas film delta | air in the bulk y_a,b | T_dew, K | T_i, K | air at the interface y_a,i | flux, kW/m2 | flux / pure steam (89.7) |
|---|---|---|---|---|---|---|
| 0.3 mm | 0.001 | 318.94 | 318.92 | 0.002 | 89.6 | 0.999 |
| 0.3 mm | 0.01 | 318.76 | 318.61 | 0.018 | 88.5 | 0.986 |
| 0.3 mm | 0.05 | 317.96 | 317.21 | 0.086 | 83.7 | 0.932 |
| 0.3 mm | 0.20 | 314.66 | 311.99 | 0.306 | 65.5 | 0.730 |
| 0.3 mm | 0.50 | 306.02 | 301.79 | 0.607 | 30.0 | 0.335 |
| 1 mm | 0.001 | 318.94 | 318.82 | 0.007 | 89.3 | 0.995 |
| 1 mm | 0.01 | 318.76 | 317.69 | 0.063 | 85.3 | 0.951 |
| 1 mm | 0.05 | 317.96 | 313.79 | 0.236 | 71.8 | 0.800 |
| 1 mm | 0.20 | 314.66 | 305.63 | 0.511 | 43.4 | 0.484 |
| 3 mm | 0.001 | 318.94 | 315.63 | 0.158 | 78.1 | 0.871 |
| 3 mm | 0.01 | 318.76 | 309.46 | 0.395 | 56.7 | 0.632 |
| 3 mm | 0.05 | 317.96 | 303.85 | 0.558 | 37.2 | 0.415 |
| 3 mm | 0.20 | 314.66 | 298.55 | 0.675 | 18.8 | 0.209 |
| 10 mm | 0.001 | 318.94 | 301.69 | 0.610 | 29.7 | 0.331 |
| 10 mm | 0.01 | 318.76 | 298.75 | 0.671 | 19.5 | 0.217 |

(Cells below 298.2 K were outside my Psat rows; the recorder extends the rows to 293.15 K.)  The balance LEAVES OUT: the sensible
heat of the gas, the correction of the gas-film heat coefficient for the flow toward the wall, and the change of the condensate film
with the smaller flux (U' is kept at the pure-steam value; a thinner condensate film would raise it slightly).  All three are
small beside the effect shown; the page says so and does not claim a design method.

**D. The same film the other way (shipped goldens of `tutorials/props/heat/psychro02_air_water`, op `psychrometricChart`).**  Air at
30 degC and 50 % relative humidity, 1 atm: adiabatic saturation 22.008 degC, true wet bulb 21.860 degC (slope scaled by Le^(2/3),
`PsychrometricChart.cpp:320-332`), dew point 18.447 degC, Lewis number 0.907 (modified Eucken; 0.851 with plain Eucken, the case's
README; 0.817 for nitrogen-water in `psychro01_n2_water`).

**E. The vent as a flow (arithmetic on table A; 1 % of air in 100 kg/s is 55.51 mol/s of air, a teaching exaggeration).**

| vent temperature | steam/air | vent, mol/s | volume at 0.1 bar, m3/s | steam lost, kg/s |
|---|---|---|---|---|
| 318 K | 19.90 | 1160 | 307 | 19.9 |
| 300 K | 0.547 | 85.9 | 21.4 | 0.55 |
| 293 K | 0.302 | 72.3 | 17.6 | 0.30 |

## Sections (each one idea, one example from the tables, one figure that the text reads)

1. **Pure steam has nothing to cross.**  Image: a crowd where everybody wants the same door and nobody is in the way.  Pure vapor
   flows to the cold tube as a whole; its surface stays at the saturation temperature and the only resistances are the liquid
   film, the wall and the water: 3477 W/(m2 K), 89.7 kW/m2.  Figure 1: temperature from coolant to steam across the three layers
   (293.15, 310.41, 318.96 K).  Links: `steam-cycle-equipment`, `reboiler-condenser-choice`.  Not repeated: Nusselt's film.
2. **The air cannot leave through the tube.**  Steam condenses and vanishes; the air that came with it stays.  Example: table A, 1 %
   of air: dew point 0.19 K lower, a harmless number; but 9.6 % of air in the vapor once 90 % has condensed, 44 % at 98.7 %.
   Figure 2: share of the steam condensed against temperature for 0, 0.1, 1, 5 and 20 % of air at 0.1 bar (the pure-steam curve is a
   vertical step); read the knee and how far to the left the last per cent lies.  Control 1: pressure, 0.1 or 1.013 bar (recorded).
   What it does not show: any area or time; these are equilibrium states.
3. **At the wall the air is richer still.**  Image: a tide carries driftwood to the beach and the water goes into the sand; the
   wood piles up.  The flow of steam toward the tube sweeps air against it, and the air can go back only by diffusion.  A layer
   forms where the air fraction rises toward the liquid surface, so the steam there has a lower partial pressure and the
   surface is colder than the bulk.  Formula: Stefan's logarithm, taken from `one-flux-many-units`, written for the air:
   N_w = (c D/delta) ln(y_a,i / y_a,b).  Example: c D = 1.074e-3 mol/(m s) at 0.1 bar and 1.211e-3 at 1 atm (table B): a vacuum does
   not help the steam through (link `diffusion-and-films`, section 3).  Figure 3: profile of y_a and of T across the gas film for
   delta 1 mm, y_a,b 0.01 (0.010 to 0.063; 318.76 to 317.69 K), drawn from the exponential profile (page arithmetic, stated).
4. **Two fluxes that must agree.**  The tube takes heat in proportion to (T_i - T_c); diffusion brings steam in proportion to the
   logarithm, which GROWS as T_i falls.  They cross at one T_i.  Example: the hand check of table C (85.3 kW/m2, 0.951 of pure
   steam).  Figure 4: the two curves against T_i for y_a,b 0.01 at four film thicknesses, with the straight line of the tube; read the
   crossing sliding down the line as the film thickens.  This balance is the method of Colburn and Hougen (1934) without its two
   corrections; said so.  Control 2: film thickness (four recorded values).
5. **How much is lost depends on how still the gas is.**  Table C read by rows: 1 % of air costs 1.4 %, 5 %, 37 % or 78 %.  The film
   thickness is the D/k of `diffusion-and-films` (0.8 mm on the gas side of a packing at 1 m/s); a tube swept by steam at tens of
   m/s has a thin one, a dead corner or a vessel with still vapor a thick one.  Othmer's 1929 experiment (still steam at about
   1 atm; a fraction of a per cent of air halved the coefficient) is quoted with its conditions AFTER the builder reads it;
   no number of his is in the tree.  Figure 5: flux ratio against air fraction (log axis, 0.1 to 50 %) for the four thicknesses.
6. **Down the bundle it gets worse twice.**  Combine 2 and 5: as the steam condenses the bulk air fraction climbs AND the velocity
   falls (thicker film).  Example at 1 mm: 0.95 of the pure-steam flux at the inlet (1 %), 0.80 where 5 % is reached, 0.48 at 20 %;
   by table A, 20 % of air is reached when about 96 % of the steam has gone.  So most tubes hardly notice and the last
   ones almost stop: that corner is the air-cooling zone, and it is kept cold and shrouded on purpose.  Figure 6: local flux
   ratio against the share of the steam already condensed (page arithmetic joining tables A and C, at fixed delta, stated as such).
   Link back: `steam-cycle-equipment` ("Air in the steam and the air-cooling zone").
7. **The wet bulb is the same film read the other way.**  Turn the flux around: water evaporates INTO air, the vapor diffuses out
   through the air, the heat comes from the gas, and the surface settles colder than the air until the two fluxes agree.  Same two
   laws, same crossing; there the heat arrives through the gas film too, so the ratio of the two films (Le^(2/3)) appears.  Example:
   table D, 30 degC and 50 %: wet bulb 21.86 degC, 0.15 K below adiabatic saturation because Le is 0.91 and not 1.  A two-column
   table sets the condenser beside the wet bulb: direction of the flux, where the heat comes from, what piles up at the surface,
   which resistance is shared.  Figure 7: the two films side by side with their profiles.  Links, nothing re-derived: `psychro`,
   `merkel` (one driving force when Le is 1), `drying` (constant-rate period), `freeze-drying`.
8. **The vent, the cold corner and the ejector.**  The air must be pumped out with whatever steam it holds.  Table E: the same air
   leaves in 307 m3/s at the steam temperature and in 21 m3/s at 300 K, and takes 19.9 or 0.55 kg/s of steam with it.  If the vent
   stops, the air stays, its partial pressure adds to the water's (P = p_sat(T) + p_air) and the vacuum goes: the opening
   question answered.  At 0.1 bar the vent is at a tenth of an atmosphere and a machine must compress it tenfold: `laval-nozzle`
   ("The steam ejector", "Ejector against a dry vacuum pump").  Figure 8: vent volume and steam lost against vent temperature.

Limits (stated on the page): sections 3 to 6 are one balance by hand on engine properties, not an engine unit; the film thickness
is declared, not computed from a velocity; no sensible heat of the gas, no high-flux correction of the heat coefficient, no fog; the
pressure is an input everywhere (nothing makes it rise with the air); 1 % of air is far more than a tight condenser leaks; air is
one component (`air`), oxygen's solubility in the condensate is in `steam-cycle-equipment`; nothing is held to a measured condenser.

## Problems (with solutions from the tables) and quiz

P1. Steam with 2 % of air at 0.1 bar: dew point, and the temperature at which 95 % of the steam is liquid (steam/air = 49 and 2.45:
from the Psat rows, about 318.6 K and 312.4 K; the recorder adds a run to confirm).  P2. Check one cell of table C by hand as
in the text (delta 3 mm, 1 %: 309.46 K; ln(0.395/0.01) = 3.68; 43100 x 0.358 x 3.68 = 56.8 kW/m2 against 3477.1 x 16.31 = 56.7).
P3. Vent at 308 K instead of 300 K: moles, volume and steam lost (steam/air 1.26: 125.6 mol/s, 32.2 m3/s, 1.26 kg/s).
P4. A wet cloth in air at 30 degC and 50 %: which way does each flux go, and what would its temperature be if Le were 1 (22.01 degC)?

Quiz of seven (right answer; the tempting wrong one):
1. With 1 % of air the dew point of steam at 0.1 bar falls by 0.2 K (tempting: by several kelvin, "because air is bad").
2. The air does harm because it accumulates where the steam disappears (tempting: because air conducts heat badly; the gas film's
   conduction is not what limits a condenser).
3. At the liquid surface the air fraction is higher than in the bulk (tempting: equal, "gases mix instantly").
4. A vacuum does not make the steam diffuse through the air more easily in moles: c D is the same (tempting: D is ten times larger).
5. The same 1 % costs 1 % or 80 % of the flux depending on the gas film (tempting: a fixed "1 % of air halves the coefficient").
6. The wet bulb sits below the air temperature for the reason the condensing surface sits below the dew point: a diffusion
   resistance in series with a heat flow (tempting: two unrelated effects).
7. Cooling the vent from 318 to 300 K cuts its volume fourteen times, because the steam in it condenses (tempting: by 6 %, the gas law).

## Recorder

`bin/curate/c1062_condensing_rows.py`, `--check`, registered in `generated_artefacts.py`; writes
`gui/src/ui/methods/condensingThroughAirRuns.json`.  (a) The 96 runs of table A plus pure steam and P1's row, each a temporary copy
of `condenser03_air_in_steam` (about 70 s in all, one process at a time); the script must write the two zone temperatures by
position, not by text replace (my collision at 303 K).  (b) `propertyPoint` rows of table B at the two pressures and a Psat ladder
every 1 K from 293 to 319 K and 340 to 373.2 K (two processes).  (c) Goldens of `condenser02_surface_vacuum` and `psychro02_air_water`
read from their `expected` files.  (d) Table C by the one balance, with every term of every cell written to the JSON so that a
test can recompute it (`tests/condensingThroughAir.test.ts` holds each cell to 0.1 kW/m2 and the words of the page to the rows).
The recorder FAILS if `model geometry;` starts to accept a feed with air: on that day the chapter must be rebuilt on the engine.

## Theory Guide (rule 3) and the other three

`sec:condensing-through-air` in `docs/theoryGuide.tex`: the equilibrium units as run (`condenser` with `outletT`, `isothermalFlash`;
`src/unitOperations/heatTransfer/PhaseChanger.cpp`, where the KPI `Tsat` is written at lines 812, 1322 and 1829; the builder
names the line of the `geometry` refusal); the balance of table C with its three omissions, marked as the page's own
and NOT implemented in the engine; the wet-bulb slope as implemented (`src/propertyOps/PsychrometricChart.cpp:320-332`: Le = alpha/D
with alpha = k/(rho c_p) of the dry carrier, slope c_s Le^(2/3)/lambda); Fuller for D (`Fuller.cpp:37-47`).  It points to
`sec:condenser-zones` and the psychrometric section and repeats neither.  Tutorials catalogue, `docs/ai`, capability index, EduTools
Guide, PDFs.  The node's intro in `curriculumTree.ts` is rewritten (it promises the wet bulb, the Lewis relation and the cooling
tower, which live elsewhere) and gains `seeAlso`: `psychro`, `merkel`, `drying`, `freeze-drying`, `steam-cycle-equipment`,
`laval-nozzle`, `diffusion-and-films`.

References (verified today on api.crossref.org): Colburn and Hougen 1934, Ind. Eng. Chem. 26, 1178-1182, doi 10.1021/ie50299a011;
Othmer 1929, Ind. Eng. Chem. 21, 576-583, doi 10.1021/ie50234a018; Minkowycz and Sparrow 1966, Int. J. Heat Mass Transfer 9,
1125-1144, doi 10.1016/0017-9310(66)90035-4; Lewis 1922 and Chilton and Colburn 1934 are in `lessonReferences.json`.  None of the
three was READ by me: the builder cites a number from them only after reading it.

## What each chapter links to in the other

`diffusion-and-films` (built first) gives this chapter: D of water-air and its 1/P law, c D independent of pressure (its section 3),
the meaning and the size of delta = D/k (section 7), the exponential profile where the fluid moves to the wall (section 9).
This chapter gives back: the worked case of that last section, and the wet bulb as the place where Le^(2/3) is a ratio of two films.
One notation, one D row (water-air, Fuller) recorded by the first recorder and READ by the second, so the two pages cannot disagree.

## Risks

* The architect may not accept a balance solved in a recorder (bad news 5); the fallback is named there.
* A reader may take table C for a design method.  Each use says "one balance, three things left out, film thickness declared".
* The 1 atm column of the balance is not measured; if it does not show a larger loss, section 5 says what it shows.
* 100 kg/s with 1 % of air gives a vent of 307 m3/s, an absurd machine; the page repeats that the leak is exaggerated a hundredfold or
  more and that the RATIO between the two vent temperatures is what to keep.

## Engine findings (nothing fixed)

1. No rate model of condensation with a non-condensable gas: `model geometry;` refuses the feed, and no unit carries a gas-film
   mass-transfer resistance beside a heat flux.  This is the one capability the chapter would run if it existed.
2. The `condenser` KPI `Tsat` with air in the feed is the saturation temperature of PURE water at the total pressure (318.956 K at
   0.1 bar for 1, 5 and 20 % of air), while the feed's dew point is 318.76, 317.96 and 314.66 K; at 20 % of air and 316 K the unit
   prints `Tsat` 318.956, `vf_out` 1 and a latent duty of zero.  The number is right for what it is and wrong for what its name says.
3. Nothing makes the condenser pressure follow the air or the coolant (already a named limit of the case's README).
4. `psychro02_air_water/system/propsDict` says in a comment "For this pair Le = 0.82"; its golden `Lewis_last` is 0.907 (0.851 with plain
   Eucken by its README).  A stale comment.
5. Fuller's D of water-air is returned at any pressure with the same standing sentence; nothing state-specific is announced.

## What the build changed (2026-12-24)

1. **A measurement was added.**  The design left the thickness of a real film open, because the classical sources could not be read.  Hwang,
   Bang and Jerng (2023, Nucl. Eng. Technol. 55, 1400-1409, open access, read in full) report a cold tube 0.75 m high in a closed vessel at 2
   and 4 bar, and a plate with a forced flow at 1 bar.  Section 6 turns their eight fluxes into films: 2.61, 2.34 and 2.62 mm at 2 bar, 1.77,
   1.67 and 1.56 mm at 4 bar, 6.0 mm at 1 m/s and 3.1 mm at 3 m/s.  One mean film for each pressure returns the six coefficients within 7.3 %
   while they fall by a factor of four.  The points are read from printed figures, the paper prints no uncertainty, and the third run of the
   plate was left out because the wall temperature and air fraction of its table do not match its curve.  Othmer (1929) and Colburn and Hougen
   (1934) stand in the list as further reading, not read.
2. **1 bar was recorded beside 0.1 bar.**  At the same film the loss is larger at 1 bar (23 % against 5 % behind 1 mm), because the tube asks
   for nearly three times the steam while c D is almost the same.  The page says why.
3. **The figure of the film shows the local dew point**, not a gas temperature: the balance has no gas temperature in it.
4. **The omissions have a size.**  The sensible heat with its suction correction, the latent heat at the surface and the thinner condensate
   film move the flux by at most 2.6 points of a hundred at 0.1 bar and 3.9 at 1 bar.  An error of 10 % in the diffusivity moves it by at
   most 5 points.  Against the recommended values of Marrero and Mason the estimate is 2 % low at 318 K and 7 % low at 373 K.
5. **The wet bulb carries the argument of the chapter.**  There both fluxes cross the gas film and its thickness cancels; in the condenser the
   heat leaves through the tube and it does not.  That is why the wet bulb is one number and "1 % of air" is not.
6. **The refusal of the engine is about a density.**  `model geometry;` with air in the feed stops at "liquid density of the constituent set
   {N2, O2, water}: no method applies"; no check says that the film model does not hold for a gas that stays.
7. **Every cooled state is its own run,** on a two-unit copy of `condenser03_air_in_steam`, 153
   runs in all; the page starts none.
