# C1061: a chapter that closes an absorption chiller, state by state

Status: design, 2026-12-24.  EduTools only; no engine change, no case change.
Tool id `absorption-chiller`, title "Absorption chiller", placed right after `cold-from-heat`.

## Why a chapter of its own

`cold-from-heat` answers whether heat can make cold.  It draws the absorption machine and quotes its heat ratio (0.70).
Since lote 52 the engine closes one: `steady/power/libr04_single_effect_chiller` (Patek and Klomfar 2006, found from the component
set).  `cold-from-heat` keeps its question and its size; section 3 and the box under its figure point here.

## The engineering question

Hot water at 90 to 95 degC is free.  At which generator temperature should the machine run, and how large should the solution heat
exchanger be?  Both answers have two walls: below about 81 degC no vapor leaves, above about 98 degC the strong solution crystallizes, and an
exchanger that recovers more heat raises the heat ratio until it too makes crystals.

## Measured on the engine of lote 53 (native runs, scratch copies of the case)

The case as shipped (generator 90 degC, absorber 40 degC, evaporator 5 degC, 1 kg/s of weak solution at w = 0.579, effectiveness 0.6
defined as (T weak out - T absorber)/(T generator - T absorber)): generator 225.83 kW, evaporator 160.01, condenser -170.91,
absorber -214.93, exchanger 59.10, pump 5.2 W; heat ratio 0.7085, Carnot bound 1.094; strong solution w = 0.6214.

| generator, degC (effectiveness 0.6) | generator kW | evaporator kW | heat ratio | vapor kg/s | strong solution out of the exchanger, degC |
|---|---|---|---|---|---|
| 80 | the engine stops: no vapor leaves the generator | | | | |
| 81 | 41.24 | 7.33 | 0.178 | 0.0031 | 56.6 |
| 83 | 84.56 | 43.62 | 0.516 | 0.0186 | 56.7 |
| 85 | 126.46 | 78.45 | 0.620 | 0.0335 | 56.6 |
| 90 | 225.83 | 160.01 | 0.709 | 0.0683 | 56.0 |
| 95 | 318.44 | 234.83 | 0.738 | 0.1002 | 54.8 |
| 98 | 370.97 | 276.83 | 0.746 | 0.1182 | 53.7 |
| 99 | refused: 2.4 K below the crystallization line | | | | |

| effectiveness (generator 90 degC) | generator kW | exchanger kW | heat ratio | strong solution out, degC |
|---|---|---|---|---|
| 0 (first law on the runs, the engine stops at the valve) | 284.94 | 0 | 0.562 | 90 |
| 0.2 | 265.42 | 19.51 | 0.603 | 78.9 |
| 0.4 | 245.72 | 39.21 | 0.651 | 67.6 |
| 0.6 | 225.83 | 59.10 | 0.709 | 56.0 |
| 0.8 | 205.76 | 79.18 | 0.778 | 44.3 |
| 0.9 | refused: 7.8 K below the crystallization line | | | |

Entropy made, W/K (README of the case): absorber 99.0, exchanger as a pair 9.5, generator 9.0, refrigerant valve 2.1, condenser 1.5,
solution valve 0.25, evaporator 0.04, pump 0.02.

## Sections (each one figure that is read, one worked example with numbers from runs)

1. **A liquid that is thirsty.**  Vapor pressure of water and of the solution against temperature (Dühring reading): at 40 degC the solution
   at w 0.579 holds 0.863 kPa, less than water at 5 degC (0.873).  So the vapor goes from a cold evaporator to a warm absorber.
2. **Around the loop.**  The ten states of the shipped case on one drawing of the machine, two pressures, with flow, temperature, w.
3. **How much solution for a kilogram of cold vapor?**  LiBr balance: circulation ratio w_s/(w_s - w_w) = 14.6 at 90 degC.  The swing is 4 points of w.
4. **Four heats and the heat ratio.**  First law on the four duties, 0.709 against the Carnot bound 1.094, and the quoted 0.70.  Not a validation.
5. **The solution exchanger.**  14 kg of hot liquid leave for each kg of vapor.  Table and curve of the effectiveness.
6. **Two walls.**  Curves of heat ratio and cooling against the generator temperature, with the no-vapor wall and the crystallization wall;
   a loop drawn over the crystallization line in the p-T (or T-w) plane shows where the wall is met: at the cold end of the exchanger, not in the generator.
7. **Where the work is lost.**  Bars of entropy made; the absorber makes three quarters.  Why: vapor at 5 degC meets liquid at 40 degC.
8. **What to choose.**  Answer to the opening question with a margin in K, and what a real machine adds (falling film, vacuum, air, a dilution cycle at stop).

Four problems, quiz of seven, a selector over the RECORDED runs (generator temperature; effectiveness), never an interpolation.

## Rules of the slice

* Recorder `bin/curate/c1061_chiller_rows.py` runs copies of the shipped case and of `saltSolutionTables` points; `--check`; registered in `generated_artefacts.py`.
* The weak solution stays at w 0.579 in every run (the absorber does not change).
* Nothing here is held to a published machine; the page says so.  The quoted 0.70 is a typical value at other conditions.
* Theory Guide section `sec:absorption-chiller-single-effect`, EduTools Guide section, `docs/ai`, capability index, PDFs.

## Measured again before writing (2026-12-24)

The chapter follows these where they differ from the text above.

* At 90 degC the exchanger does not end at crystals.  The strong solution (w = 0.6214) crystallizes at 31.5 degC, below the 40 degC of the weak
  solution that cools it.  Above an effectiveness of about 0.81 the weak solution begins to boil (80.6 degC), and at 0.82 the run ends with a strong
  solution at 38.1 degC, colder than its coolant, with no word from the engine.
* The state nearest to the line is the liquid behind the solution valve up to a generator of 96 degC (16.7 K in the shipped case, 24.6 K at the
  exchanger exit); from 97 degC up it is the exchanger exit.
* "The absorber makes three quarters of the entropy" (99 W/K) comes from taking its heat at its coldest stream, the vapor at 278 K.  At 40 degC the
  absorber makes 12.7 of 35.0 W/K, and the account closes with the reversible bound within 0.03 kW.
* The runs without exchanger stop in the solution `valve`; the page takes that machine from the first law (heat ratio 0.562).
