# C777 part (2): the chapter "The vacuum system of a column" (`vacuum-system`)

Designer's file, 2026-12-26. Nothing built, nothing committed. Every engine number below was MEASURED today on
scratch copies under `scratchpad/c777vac.kkIc` with `./choupoSolve` of the tree `scratchpad/engc777` (HEAD
`b806b87813`), one run at a time, about 5 s each; the scripts are `c777vac.kkIc/tools/{h,t1..t6}.py`. Hand
numbers are marked (hand). What I could not check is marked NOT CHECKED.

## The engineering question

A distillation column runs at 0.10 bar. Its condenser turns the vapor into liquid, so what is left to pump?
Only what does not condense: the air that leaks in, and the vapor that air carries with it. The chapter sizes
the set that takes this gas to the atmosphere: how much air, how much vapor with it, how many ejector stages,
which condensers, how much steam and cooling water, and when a pump does it cheaper.

## Bad news first

1. **No citable primary for the air leak.** The handbook reading in hand has no leak data; the trade standard is
   not available. The only openly readable statement I found is the documentation page of an open-source
   engineering library (opened today, section "Leak source"). It is a secondary relay of four estimates whose
   originals I did not read, the four differ by a factor of 11 on its own example, and its worked examples
   reproduce only if the pressure in the formulas is read as the vacuum BELOW atmosphere, while the formulas'
   own pressure bands read naturally as absolute pressure. So: the leak of the chapter is a **DECLARED 10.04 kg/h**
   (the air of the shipped ejector cases), and the chapter teaches the leak from physics the reader can redo:
   a choked hole, and the pressure-rise test that measures it. The relayed estimates appear only as "published
   guesses span a factor of ten".
2. **No organic overhead was run.** The only package that prices steam with air (that of `ejector01`) holds
   `O2 N2 CO2 water`. Steam condensing with an immiscible organic needs a two-liquid condenser on a package
   that also holds air; none exists in the tree and I built none. The chapter's column has a WATER overhead;
   the deep-vacuum case takes a DRY air load (a heavy overhead whose vapor in the vent is neglected, declared).
   The organic load is one hand example with the saturation formula, flagged as not run.
3. **The ejector unit has no geometry.** "What a doubled leak does" is the answer of the same balance at the
   same three declared efficiencies with the steam flows frozen. A built ejector follows its own curve, breaks
   at a critical back pressure, and is not this. The section says so before it shows a number.
4. **In this model two stages WITHOUT a condenser use more steam than one** (147.7 against 141.1 kg/h), and the
   model lets one stage do a ratio of 10 at 64 % of its ceiling. The handbook reading says constant-area designs
   are useful to ratios of 10; nothing in hand says what a real single stage costs at 10. The chapter states the
   stage count as "what the balance gives", never as a selection rule.
5. `designSpec` manipulates stream FLOWS only (every `outerDict` of the tree: `streams.<s>.F`). The column pressure
   at frozen steam was found by a bisection in my script (the recorder must do the same); it cannot be a shipped
   case with a solved pressure.
6. Three motive flows under one `designSpec` fail from a poor start: one flow runs to its lower bound, the run
   exits 1 and the result block still says `"converged": true` (seen 4 times; section "Engine findings").

## Measured

Package of every run: `constant/` of `ejector02_two_stage_intercondenser`, unchanged. Efficiencies 0.95 / 0.85 /
0.75 everywhere (DECLARED, those of the shipped cases). Motive steam 8 bar, 453.15 K unless said. Air = N2 0.275
+ O2 0.073 kmol/h = 10.040 kg/h. kg/h = kmol/h x molar mass (18.015, 28.013, 31.999).

### Table 1. The load against the temperature of the last condenser (0.10 bar)

Flowsheet: `overhead` (air + water 20 kmol/h, 0.10 bar) -> `condenser` (outletT) -> `isothermalFlash` -> load ->
stage 1 -> intercondenser 313 K -> drum -> stage 2; `designSpec` on both motive flows, 0.30 bar between stages.

| condenser outlet / K | water in the vent / mole fraction | load / kg/h | load / m3/h | steam stage 1 / kg/h | stage 2 | total |
|---|---|---|---|---|---|---|
| 316 | 0.8584 | 48.03 | 645.5 | 81.74 | 34.41 | 116.15 |
| 313 | 0.7326 | 27.22 | 338.7 | 44.81 | 34.41 | 79.22 |
| 308 | 0.5583 | 17.96 | 201.7 | 28.35 | 34.41 | 62.76 |
| 303 | 0.4210 | 14.60 | 151.4 | 22.34 | 34.41 | 56.75 |
| 298 | 0.3142 | 12.91 | 125.7 | 19.31 | 34.41 | 53.72 |
| 293 | 0.2318 | 11.93 | 110.3 | 17.53 | 34.41 | 51.94 |

(318 K: load 134.8 kg/h, 1923 m3/h; its `designSpec` did not converge, so no steam figure.) Hand check, 303 K:
the engine's vapor pressure there is 0.4210 x 10 000 = 4210 Pa; moles of water per mole of air 4210 / 5790 = 0.727;
0.348 x 0.727 = 0.253 kmol/h = 4.56 kg/h; load 10.04 + 4.56 = 14.60 kg/h. Stage 2 is the same in every row: what
reaches it is the air saturated at 313 K and 0.30 bar, whatever came before.

### Table 2. Stages and condensers, 0.10 bar to 1 atm, the load of 303 K (14.543 kg/h, as `ejector01`)

| arrangement | steam per stage / kg/h | total / kg/h | kg steam / kg load | condenser duties / kW |
|---|---|---|---|---|
| 1 stage (`ejector03`) | 141.08 | 141.08 | 9.70 | - |
| 2 stages, no condenser, 0.30 bar | 22.25, 125.46 | 147.71 | 10.16 | - |
| 2 stages, condenser 313 K, 0.30 bar (`ejector02`) | 22.25, 34.41 | 56.66 | 3.90 | 18.14 |
| 3 stages, no condenser, 0.2164 / 0.4683 bar | 14.65, 42.39, 150.42 | 207.46 | 14.27 | - |
| 3 stages, two condensers, same pressures | 14.65, 16.25, 18.09 | 48.98 | 3.37 | 11.70, 13.44 |

An aftercondenser at 313 K on the two-stage train gives 26.60 kW more to the cooling water. Stage 1 runs at 64 %
of its zero-load pressure alone, 19 % in the two-stage train, 14 % in the three-stage one.

### Table 3. Where to put the pressure between two stages (condenser 313 K)

| interstage / bar | 0.12 | 0.15 | 0.20 | 0.25 | 0.30 | 0.35 | 0.40 | 0.50 | 0.60 |
|---|---|---|---|---|---|---|---|---|---|
| stage 1 / kg/h | 4.43 | 8.09 | 13.12 | 17.72 | 22.25 | 26.85 | 31.61 | 41.92 | 53.78 |
| stage 2 / kg/h | 155.18 | 100.67 | 61.80 | 44.46 | 34.41 | 27.74 | 22.92 | 16.29 | 11.82 |
| total / kg/h | 159.61 | 108.76 | 74.92 | 62.18 | 56.66 | 54.59 | 54.53 | 58.22 | 65.59 |
| condenser / kW | 0.28 | 4.97 | 10.29 | 14.39 | 18.14 | 21.80 | 25.51 | 33.40 | 42.34 |

The minimum is flat between 0.35 and 0.40 bar (54.5 kg/h); the full case below, at 0.37 bar, gives 54.49. Equal
ratios would be sqrt(0.10 x 1.01325) = 0.318 bar (hand). At 0.12 bar the condenser removes 0.28 kW: the vapor
pressure of water at 313 K is 0.0733 bar and almost nothing condenses. (0.80 bar: `designSpec` failed.)

### Table 4. Deep vacuum: dry air, 10.04 kg/h at 20 mbar and 313 K (452.8 m3/h, hand), condensers at 313 K

| arrangement | steam per stage / kg/h | total | condenser duties / kW |
|---|---|---|---|
| 1 stage | cannot: zero-load pressure 90 544 Pa, below 1 atm at any steam flow | - | - |
| 2 stages, 0.20 bar | 29.99, 61.80 | 91.80 | 19.87 |
| 3 stages, 0.10 / 0.32 bar | 16.18, 46.58, 31.45 | 94.21 | 1.20, 44.20 |
| 3 stages, 0.12 / 0.37 bar | 18.93, 34.85, 25.64 | 79.42 | 7.49, 31.44 |
| 3 stages, 0.15 / 0.40 bar | 23.01, 24.36, 22.92 | 70.29 | 13.10, 21.17 |
| 3 stages, 0.20 / 0.45 bar | 29.99, 17.44, 19.23 | 66.67 | 19.87, 14.57 |

Equal ratios would put the first condenser at 0.074 bar, exactly the vapor pressure of water at 313 K: it would
condense nothing. With a WET load at 20 mbar (air + 0.791 kmol/h of water, vent at 285 K, 24.29 kg/h) I measured
the equal-ratio train (0.074 / 0.274 bar) at 187.3 kg/h with a first condenser of 2.18 kW, WORSE than two stages
(143.1 at 0.20 bar), and 109.5 kg/h at 0.15 / 0.40 bar. The first stage's nozzle exit is at 290.6 K and 79 % vapor
at 20 mbar; below 611.657 Pa the unit refuses (ice; `ejector07`).

### Table 5. Frozen steam, another leak (two-stage train sized for 0.10 bar at 0.30 bar between stages: 22.248 and
34.412 kg/h; vent condenser 303 K, intercondenser 313 K; column pressure by bisection until stage 2 gives 1 atm)

| air leak | x0.5 | x1 | x1.5 | x2 | x3 | x1, vent condenser at 308 K |
|---|---|---|---|---|---|---|
| column pressure / Pa | 5 652 | 10 028 | 17 321 | 25 726 | 41 244 | 11 333 |
| interstage / Pa | 18 674 | 30 001 | 39 968 | 48 351 | 60 945 | 29 992 |
| load / kg/h | 14.18 | 14.58 | 18.08 | 22.53 | 32.25 | 16.13 |

(x1 returns 10 028 and not 10 000: the bisection stopped at 0.05 %.) Twice the air: 2.6 times the pressure. Water
then boils near 338.7 K instead of 319.0 K (steam-table interpolation, hand; NOT CHECKED on the engine).

### Table 6. Motive steam pressure (two stages, condenser, 0.30 bar)

| steam | 4 bar, 425 K | 8 bar, 453.15 K | 11 bar, 463.15 K |
|---|---|---|---|
| total / kg/h | 96.51 (28.55 + 67.95) | 56.66 | 48.80 (20.31 + 28.49) |
| one stage alone / kg/h | - | 141.08 | 98.39 |

Zero-load pressure of a stage (8 bar steam): 90 544 Pa from 0.02 bar, 158 082 Pa from 0.10 bar, 233 538 Pa from
0.30 bar, 251 861 Pa from 0.37 bar.

### Table 7. The pump instead (load of 303 K: 0.598 kmol/h, 14.543 kg/h, 151.4 m3/h, to 1 atm)

| machine | how computed | shaft / kW | discharge / K |
|---|---|---|---|
| reversible isothermal | hand: n R T ln(P2/P1) = 0.16611 x 8.31446 x 303 x ln 10.1325 | 0.969 | 303 |
| `compressor`, eta 1 | engine | 1.336 | 556.2 |
| `compressor`, eta 0.70, one section | engine | 1.909 | 660.4 |
| two sections, eta 0.70, cooler 313 K at 0.318 bar | engine: 0.811 + 0.636; the cooler condenses 2.63 kg/h | 1.447 | 458.1, 478.4 |
| liquid ring, isothermal efficiency 0.40 DECLARED | hand: 0.969 / 0.40 | 2.42 | near the seal water |

### Table 8. One line of cost (prices of `data/standards/utilities`, each an "assumption" in its own record;
8000 h/year DECLARED: the builder checks how the economics cases spell their hours and uses that)

Steam: `steamMP` 15 EUR/GJ x 1.991 GJ/t = 29.87 EUR/t (a kg of motive steam priced as a kg of that header's steam;
the header is 11 bar, the cases use 8 bar: declared). Electricity 27.8 EUR/GJ = 0.10 EUR/kWh, drive efficiency
0.95. Cooling water 0.4 EUR/GJ, 41.8 kJ/kg.

| machine | consumes | EUR/h | EUR/year |
|---|---|---|---|
| 1 ejector stage | 141.08 kg/h steam | 4.21 | 33 700 |
| 2 stages + condenser, 0.37 bar (the case to ship) | 54.49 kg/h steam; 43.17 kW to 1.033 kg/s of cooling water | 1.627 + 0.062 | 13 500 |
| 3 stages + 2 condensers | 48.98 kg/h steam | 1.463 | 11 700 |
| liquid ring pump (0.40) | 2.42 kW shaft, 2.55 kW drawn | 0.255 | 2 040 |
| dry pump (`compressor`, 0.70) | 1.91 kW shaft, 2.01 kW drawn | 0.201 | 1 610 |

The two-stage set burns 54.49 kg/h x 1991 kJ/kg = 30.1 kW of steam heat for a duty whose reversible work is
0.97 kW. No capital anywhere: the tree has no cost law for an ejector or a vacuum pump (NOT CHECKED beyond a grep).

### Hand numbers of the leak (no engine)

* Air through a hole into a vessel below 0.528 atm is CHOKED (critical pressure 53 528 Pa, k = 1.4): the flow no
  longer depends on the column pressure. G* = P0 sqrt(k / (R T0)) (2/(k+1))^((k+1)/(2(k-1))) = 101 325 x
  sqrt(1.4 / (287.05 x 293.15)) x 0.5787 = 239.2 kg/(m2 s) = **0.861 kg/h per mm2** of ideal hole. The declared
  10.04 kg/h is 11.7 mm2: one hole of 3.9 mm, or 0.1 mm of gap along 117 mm of gasket. (Equation of the chapter
  `laval-nozzle`; discharge coefficient 1, so real holes are larger for the same flow.)
* Pressure-rise test, vessel isolated, volume 30 m3 at 293.15 K: dP/dt = n R T / V = 0.09667 mol/s x 8.31446 x 293.15
  / 30 = 7.85 Pa/s = **4.7 mbar per minute**. Same formula as the chapter `freeze-drying` (its leak section).
* The relayed estimates for 30 m3 at 0.10 bar: 2.9 or 3.1 kg/h and 9.1 or 11.6 kg/h (the two readings of the
  pressure, bad news 1); on the page's own example (10 m3, 0.10 bar) its four functions print 1.62, 4.27, 6.76 and
  18.1 kg/h.

## Leak source (what was opened, and what it says)

`https://fluids.readthedocs.io/fluids.jet_pump.html`, documentation of an open-source Python library, opened
2026-12-26 through the fetch tool (a model's reading of the page, not the raw page: the builder re-opens it). It
documents four functions for "vacuum air leakage": a fit to the graph of a trade standard ("the fits are for
maximum air leakage"; "actual values may be significantly larger or smaller depending on the condition of the
seals"); a power law W = 0.026 P^0.34 V^0.6 below 10 torr, 0.032 P^0.26 V^0.6 below 100 torr, 0.106 V^0.6 above (W
in lb/h, V in ft3), attributed to a 1981 magazine article; a table from a 1955 maker's handbook through a
design handbook; and W = 5 + [0.0298 + 0.03088 ln P - 0.0005733 (ln P)^2] V^0.66, attributed to a design
textbook, with the note "this formula is rough". No page numbers; none of the four originals was read by me.
The handbook reading (ejectors pp. 10-50 to 10-51, vacuum systems pp. 10-51 to 10-53) was made by the other
session; I did not open it and cite it as theirs. **Decision: the chapter cites no leak correlation as a
source of its number.** `lessonReferences.json` gets no new row unless the builder reads a primary.

## The chapter, section by section

Opening: the drawing of the set (column head, main condenser, vent condenser, stage 1, intercondenser, stage 2,
aftercondenser, hotwell) with the kg/h of table "the case" on every arrow. Question on top: "The condenser
condenses 3565 kg/h. Why does this column still need 54 kg/h of steam to stay at 0.10 bar?"

1. **What is left to pump.** Idea: a vacuum system removes what does not condense, nothing else. Example: the
   case's stream table: 3613 kg/h of vapor leave the column, 14.6 kg/h reach the ejector, 0.40 %. Hand: the
   overhead volume at 0.10 bar, 200.35 kmol/h x 8.314 x 319.5 / 1e4 = 53 200 m3/h (hand), against 151 m3/h at the
   ejector. Figure 1. Links: `column-system`, `reboiler-condenser-choice`, `column-design` (why 0.10 bar).
2. **How much air gets in.** Idea: nobody computes a leak; one declares it and then measures it. The choked hole
   (0.861 kg/h per mm2, independent of the column pressure below 0.53 bar), the 11.7 mm2, the pressure-rise test
   (4.7 mbar/min for 30 m3). The published guesses, as a spread only. Rule: size for the declared leak, test the
   column before start-up. Exception: dissolved gas in the feed and light products of decomposition add to it
   (named, not computed). Figure 2. Links: `laval-nozzle` (choking), `freeze-drying` (the same test).
3. **The air never travels alone.** Idea: the gas leaves the condenser saturated; the temperature decides how
   much vapor each mole of air drags. Table 1, columns 2 to 4. Hand: n_w / n_a = p_sat / (P - p_sat), at 303 K
   0.727, at 316 K 6.06. Organic overhead, hand only: the same formula with the organic's vapor pressure and
   molar mass (builder takes p-xylene at 303 K from the catalogue record through `choupoProps`; number NOT
   CHECKED by me, so none is typed here). Figure 3. Link: `condensing-through-air` (its section 9 is this idea
   for a turbine condenser).
4. **Condense before you compress.** Idea: every kg of vapor condensed by cooling water is a kg the steam does
   not lift. Table 1, steam columns: 116.2 kg/h at 316 K, 56.8 at 303 K, 51.9 at 293 K. Money (hand, table 8
   prices): from 316 to 303 K saves 59.4 kg/h = 1.77 EUR/h = 14 200 EUR/year for 22.9 kW more cooling water
   (0.033 EUR/h). Rule: a vent condenser as cold as the cooling water allows. Exception: below 298 K it needs
   chilled water at ten times the price per GJ, for 3 kg/h of steam (298 to 293 K: 1.78 kg/h). Control 1.
5. **One ejector stage.** Idea: a stage trades steam for pressure ratio, and has a ceiling. Its two numbers
   (entrainment, compression ratio) in one paragraph with the link to `laval-nozzle` for the inside. Example:
   `ejector03`: 141.08 kg/h, 9.70 kg per kg, at 64 % of the zero-load pressure 158 082 Pa. Table 6: 4, 8, 11 bar.
   Hand: the reader recomputes omega = 14.543 / 141.08 = 0.103. Figure 4: steam per kg of load against the
   discharge pressure of one stage from 0.10 bar (recorder sweeps 0.12 to 1.2 bar), the vertical asymptote at
   the zero-load pressure. Rule: the steam rises faster than the ratio. Stated with it: the ceiling is this
   balance's, at these efficiencies.
6. **Two stages and the condenser between them.** Idea: staging alone saves nothing; the condenser between
   stages does, because the second stage no longer lifts the first stage's steam. Table 2: 141.1, 147.7, 56.7.
   Hand: the water balance of `ejector02` (its README has it). The intercondenser's cooling water: 18.14 kW at
   0.30 bar; in the case 23.41 kW = 0.560 kg/s (the run's own utility table). The condensate leaves a vessel
   under vacuum: barometric leg, hand: (101 325 - 37 000) / (rho g), about 6.6 m with the liquid density the run
   prints at 313 K (builder reads it; 992 kg/m3 used here, NOT a typed constant in the page). The condensate has
   touched the process: with an organic overhead it is an effluent (link `effluent-treatment`). Figure 5.
7. **Where to put the pressure between stages.** Idea: two limits and a flat minimum. Table 3. Lower limit: the
   condenser works only above the vapor pressure of water at its temperature (0.0733 bar at 313 K: at 0.12 bar it
   removes 0.28 kW). Minimum 54.5 kg/h at 0.35 to 0.40 bar, 4 % under the 0.30 bar of `ejector02`; equal ratios
   (0.318 bar) is close but not it: the first stage's steam is condensed for free, so it should take the larger
   ratio (3.7 against 2.74). Control 2. Figure 6.
8. **Deeper vacuum: three stages, and a condenser that condenses nothing.** Idea: at 20 mbar the first interstage
   pressure of an equal split is the vapor pressure of the cooling-water condenser. Table 4. One stage cannot
   (ceiling 0.905 bar). Rule: the first stage discharges where a condenser can work, or straight into the next.
   Also the ice limit: below 6.1 mbar this unit refuses; real sets go there with boosters (named only).
   Figure 7.
9. **Off design: more air, warmer water, weaker steam.** Idea: the set is sized for one load; the column
   pressure is what gives when the load changes. Table 5: twice the leak, 0.26 bar and a top 20 K hotter; the
   vent condenser 5 K warmer, +13 %; half the leak, 0.057 bar (a deeper vacuum than asked: plants bleed gas into
   the suction to hold the pressure; from `laval-nozzle`, practical notes). Table 6 for steam at 4 bar. Warning
   box FIRST: frozen steam on a balance with constant efficiencies, not a built ejector's curve. Control 3.
   Link: `column-control` (pressure control), `plant-historian`.
10. **Ejector or pump.** Idea: the pump moves the same gas for a sixth of the energy cost, and is bought by
    suction volume. Tables 7 and 8 on one line. What each is assumed to be: dry pump = the engine's adiabatic
    `compressor` with a declared 0.70 (660 K in one section: a real one is cooled or staged; two sections give
    1.45 kW and condense 2.6 kg/h of water inside the machine, which a dry pump must avoid); liquid ring =
    reversible isothermal work over a declared 0.40, and a floor: it cannot pull below the vapor pressure of
    its seal liquid (4210 Pa for water at 303 K, engine), hence an ejector stage ahead of it at 20 mbar. When
    the ejector wins, as statements without numbers: no moving part, corrosive or dirty vapor, very large volumes,
    spare low-pressure steam. The handbook's ranges per kind of equipment (Figs 10-91, 10-92) are cited from
    the other session's reading ONLY if the builder opens them. Decision table from the runs. Figure 8.

Limits, as the reader meets them: (a) no measured ejector stands behind the unit; three declared efficiencies,
the same in every stage; (b) no geometry: no curve of a built ejector, no break, no critical back pressure;
(c) the leak is declared; (d) water overhead and dry air only; no organic in the engine runs; (e) condensers
are a temperature and a duty: no area, no pressure drop, no air film (link `condensing-through-air`); (f) pump
efficiencies are assumed and the liquid ring is hand arithmetic; (g) no capital cost, so no payback;
(h) prices are the catalogue's "assumption" rows; (i) steam priced per kg as the 11 bar header.

## Worked examples (9, one per section 1 to 9)

1 kg/h and m3/h at the column head and at the ejector. 2 The hole: area for 10 kg/h; the minutes a 30 m3 column
takes to rise 50 mbar. 3 Water per mole of air at 303 and 316 K, to kg/h. 4 Steam and money saved by the vent
condenser. 5 Entrainment and steam of one stage; share of the ceiling. 6 Water balance around the intercondenser
and its cooling water from the duty. 7 The lowest interstage pressure a 313 K condenser allows; equal ratios
against the run's minimum. 8 Why the equal split fails at 20 mbar. 9 The top temperature at twice the leak.

## Problems (6, solutions from the tables)

P1. The leak is 5 kg/h and the vent condenser gives 308 K: load in kg/h and m3/h (0.1733 kmol/h air; water
0.5583/0.4417 x 0.1733 = 0.219 kmol/h; 8.95 kg/h; 100.5 m3/h; hand). P2. A pressure-rise test on 45 m3 gives
3 mbar/min at 293 K: the leak (0.0923 mol/s = 9.6 kg/h; hand). P3. From table 3, steam and yearly cost at 0.25
and 0.40 bar, and what the lower pressure buys (62.18 against 54.53 kg/h; 14 860 against 13 030 EUR/year; a
condenser duty of 14.4 instead of 25.5 kW). P4. Cooling water rises to 303 K in summer and the condensers leave at
318 K: which interstage pressures of table 3 stop working, and why (vapor pressure at 318 K is 0.095 bar: 0.12
bar is next to useless; the recorder adds one run at 318 K). P5. Three stages for 20 mbar: choose pressures from
table 4 and justify the first (0.20 / 0.45: the first condenser removes 19.9 kW; 0.10 removes 1.2). P6. A dry
pump at 0.70 against the two-stage set: yearly saving (13 500 - 1 610 = 11 900 EUR), and two reasons a plant may
still keep the ejectors.

## Quiz (7; right answer first, then the tempting wrong ones)

1. The ejector of a column with a total condenser pumps: the air that leaked in and the vapor it carries. ("the
   distillate vapor"; "nothing at steady state".)
2. Below about half an atmosphere, a deeper vacuum makes the same hole leak: the same. ("more: the difference of
   pressure grows"; "less".)
3. Cooling the vent from 316 to 303 K cuts the load from 48 to 14.6 kg/h because: water condenses out of the air.
   ("the gas contracts": 4 %; "air dissolves".)
4. Two stages without a condenser, against one stage: no saving in this model. ("half the steam"; "the square
   root".)
5. An intercondenser at 313 K placed at 0.07 bar: condenses nothing. ("works best there: lowest pressure";
   "freezes".)
6. Twice the leak with the same steam: the column pressure rises. ("the ejector uses more steam": its nozzle is
   choked; "nothing changes".)
7. A liquid ring pump with water at 303 K cannot hold: 20 mbar. ("0.10 bar"; "any pressure, given power".)

## Figures (8) and controls (3)

F1 the set as a drawing, kg/h on arrows, pressures as a scale at the side (log, 0.1 to 1 bar). Eye: the flow
collapses at the condensers, the pressure climbs at the ejectors. F2 leak in kg/h against hole area in mm2, a
straight line, with the column pressure axis showing it flat below 0.53 bar (second panel: flow against inside
pressure, rising then flat). F3 load in kg/h (log) against vent temperature at 0.10 bar, air as a flat band,
water on top, the dew point of the overhead as a wall at the right. F4 section 5's curve with its asymptote.
F5 bars: steam of the five arrangements of table 2, each bar split by stage, condenser duty as a tick. Eye: bar 2
is taller than bar 1. F6 total steam against interstage pressure, the two stage curves under it, the grey zone
left of 0.0733 bar, a mark at 0.318 bar. F7 the pressure ladder of table 4's trains (log), a condenser drawn
filled when its duty is above 5 kW and hollow when not. F8 one row per machine: EUR/year as a bar, the energy
form as a label. No bar chart mixes steam kg and kW on one axis.

C1 vent temperature, 293 to 316 K over the six recorded runs: load, steam, condenser duties, EUR/h. C2 interstage
pressure over the nine recorded runs with a switch "condenser between stages" (the no-condenser branch needs
its nine runs in the recorder): the two bars and the total. C3 leak multiplier 0.5 to 3 over the five recorded
states: column pressure and boiling temperature of water (engine, from the recorder), under the warning of
section 9. All three read `vacuumSystemTable.json`; no live run (5 s each is too slow for a slider).

## The cases to ship (category `tutorials/steady/hydraulics/`, package byte-identical to `ejector01`)

### `vacuum01_column_head_two_stage` (MEASURED as written; mass, elements, energy HOLD, residual -2e-8 kW)

    overhead -> mainCondenser (condenser, outletT 316 K) -> ovA -> refluxDrum (isothermalFlash) -> distillate, mainVent
    mainVent -> ventCondenser (outletT 303 K) -> ovB -> ventDrum -> ventLiquid, load
    motive1, load -> stage1 (ejector) -> d1 -> interCondenser (313 K) -> d1cold -> knockOut -> condensate1, vent
    motive2, vent -> stage2 (ejector) -> d2 -> afterCondenser (313 K) -> d2cold -> afterDrum -> condensate2, exhaust

`overhead`: water 200, N2 0.275, O2 0.073 kmol/h, 319.5 K, 0.10 bar (all vapor, measured). `motive1`, `motive2`:
water, 453.15 K, 8 bar. `system/outerDict` as `ejector02`, targets `stage1.P_out` 37 000 Pa and `stage2.P_out`
101 325 Pa, tol 5 Pa; manipulate both motive flows (initial 1.5 and 1.3, min 0.3, max 30 kmol/h). Ejector keys:
the three efficiencies of `ejector01`. No other key.

| stream | kmol/h | kg/h | T / K | P / Pa | water / mole fraction |
|---|---|---|---|---|---|
| overhead | 200.348 | 3613.04 | 319.50 | 10 000 | 0.9983 |
| distillate | 197.891 | 3565.01 | 316.00 | 10 000 | 1.0000 |
| mainVent | 2.4568 | 48.029 | 316.00 | 10 000 | 0.8584 |
| ventLiquid | 1.8557 | 33.431 | 303.00 | 10 000 | 1.0000 |
| load | 0.6010 | 14.598 | 303.00 | 10 000 | 0.4210 |
| motive1 | 1.6016 | 28.853 | 453.15 | 800 000 | 1 |
| d1 | 2.2027 | 43.451 | 415.18 | 37 000 | 0.8420 |
| condensate1 | 1.7688 | 31.865 | 313.00 | 37 000 | 1.0000 |
| vent | 0.4339 | 11.586 | 313.00 | 37 000 | 0.1980 |
| motive2 | 1.4232 | 25.639 | 453.15 | 800 000 | 1 |
| d2 | 1.8571 | 37.225 | 423.74 | 101 325 | 0.8126 |
| condensate2 | 1.4820 | 26.699 | 313.00 | 101 325 | 1.0000 |
| exhaust | 0.3751 | 10.527 | 313.00 | 101 325 | 0.0723 |

Duties: main -2384.675, vent -22.873, inter -23.406, after -19.763 kW (cooling water 57.05, -, 0.560, 0.473 kg/s
in the run's utility table). Stage 1: omega 0.50593, ratio 3.700, 23.4 % of its zero-load pressure, T_out
415.18 K. Stage 2: omega 0.45189, ratio 2.7385, 40.2 %, T_out 423.74 K. Motive steam 54.492 kg/h = 3.733 kg per kg
of load; it is 30.1 kW of heat beside a main condenser of 2385 kW (1.3 %). Hand checks for the README: exhaust
water 7326 / 101 325 = 0.0723; water around the intercondenser 28.853 + 4.558 - 1.548 = 31.863 kg/h; load from the
saturation formula. One number, one home: the 54.49, 14.60 and the duties appear in the README, the chapter's
opening, C2 at 0.37 bar and the cost table; all read the recorder's row of this case (`check_one_number`).

### `vacuum02_deep_vacuum_three_stage` (MEASURED through my generic script, not as a named case)

`load`: N2 0.275, O2 0.073 kmol/h, 313 K, 2000 Pa (dry: a heavy overhead, its vapor neglected, said in the
README). Three ejectors, condensers at 313 K after stages 1 and 2 and an aftercondenser, each with its drum.
Targets 20 000, 45 000 and 101 325 Pa; initial motive flows 2.4, 0.9, 1.1 kmol/h (the start matters: bad news 6).
Expected: 29.99, 17.44, 19.23 kg/h, total 66.67; omega 0.3347, 0.7835, 0.5853; shares of zero-load 0.221, 0.223,
0.375; T_out 432.2, 405.9, 417.8 K; intercondensers -19.87 and -14.57 kW; stage 1 zero-load 90 544 Pa. If the
builder's `designSpec` does not converge from that start, the case ships in rating mode with those three flows
typed and the three pressures as results, and says so. README carries table 4.

No pump case: the pump rows are two `compressor` runs written by the recorder into temporary copies.

## Recorder (`bin/curate/c777_vacuum_rows.py`, `--check`, registered in `generated_artefacts.py` beside
`c777_ejector_rows.py`; writes `gui/src/ui/methods/vacuumSystemTable.json`)

Temporary copies only. Runs: `vacuum01` as shipped (the home of the opening's numbers); 6 vent temperatures
(table 1); 5 arrangements (table 2, three of them the shipped `ejector02`, `ejector03`, `vacuum01`); 9 interstage
pressures with and 9 without condenser (table 3); 6 deep-vacuum trains (table 4, one of them `vacuum02`); 5
leak states by bisection, about 12 runs each, plus the warm-water one (table 5); 4 steam pressures (table 6); 2
compressor rows and the two-section one (table 7); about 12 single-stage points for figure 4; the 318 K
condenser run of P4; the saturation temperatures of water at the five pressures of table 5 (one `flashSpec` or a
bubble-point flash each, on this package). About 125 runs at 5 s: ten minutes. `--check` re-runs `vacuum01`, the
0.30 bar and 0.12 bar rows of table 3, the 1-stage row, the x2 leak state and one compressor row. Hand rows
(hole, pressure-rise, isothermal work, liquid ring, costs) are computed in the recorder from named constants
and the utility records it READS (`data/standards/utilities/{steamMP,electricity,coolingWater}.dat`), never
typed in the page. Every failed `designSpec` (exit non-zero) is a recorder error, never a row.

## Theory Guide section

`\subsection{The vacuum system of a column}\label{sec:vacuum-system-column}`, directly after `sec:ejector-unit`
(`docs/theoryGuide.tex:44294`). Content: the saturation load; the choked-hole leak and the pressure-rise test;
the train as units of the engine (`ejector`, `condenser`, `isothermalFlash`), with the sentence that the pressure
of each condenser is its stage's discharge; the lower limit of an intercondenser; why the split is not the
geometric mean; the frozen-steam reading and what it is not; the pump as `compressor` (eta, `P_out`:
`src/unitOperations/rotating/Compressor.cpp:95`) and the isothermal bound; the cost line with its three
records. Sources: none new. It says in words that the leak is declared and that no leak correlation was read.

## Tool, title, place, links

* id `vacuum-system`; title "The vacuum system of a column"; label in the tree "Vacuum system"; level core;
  discipline "Separations" as its neighbors spell it; kind construction; origins engine, page, assumption;
  theory `sec:vacuum-system-column`; `fedBy` the table and the recorder.
* Tree: Distillation node, directly after `reboiler-condenser-choice` (`curriculumTree.ts:486`): it is the third
  piece of equipment at the column head. `seeAlso` rows added in "Fluid movement" (`:448` neighborhood) and in
  "Simultaneous transport" (`:368`), where `laval-nozzle` is listed today as "the ejector that pumps the air out".
* Links INTO the chapter, each a one-line edit in the same slice: `lavalNozzleLesson.ts` section 9 ("Ejector
  against a dry vacuum pump") gets `leadsTo` this chapter; `condensingThroughAirLesson.ts:199` points its
  section 9 here instead of to the Laval section; `reboilerCondenserChoiceLesson.ts` section 7 ("Under vacuum");
  `columnSystemLesson.ts:298` adds the chapter to the `vacuum` variant; `freezeDryingLesson.ts` (leak section);
  `coldFromHeatLesson.ts` is NOT touched (another machine).
* Links OUT: `laval-nozzle` (inside a stage, choking), `condensing-through-air`, `reboiler-condenser-choice`,
  `column-design`, `compression`, `compressor-choice`, `effluent-treatment` (the condensate), `freeze-drying`,
  `utilities-heat` (steam levels), `column-control`.

## Slices (one builder each, Sonnet; each closes with its evidence)

S1. **Cases.** Owns `tutorials/steady/hydraulics/vacuum01_column_head_two_stage/**`,
    `vacuum02_deep_vacuum_three_stage/**` (inputs, README with golden markers, `expected`), their lines in
    `docs/tutorials-catalogue.md` and the tutorials guide generator's inputs. No `src/`, no `data/standards/`.
    Evidence: both run to exit 0 with mass, element and energy HOLDS; `vacuum01` returns the stream table above
    within 1e-4 relative; `--record` accepted; `bin/integrate --plan` shows only these cases and the text gates.
S2. **Recorder and table.** Owns `bin/curate/c777_vacuum_rows.py`, its entry in `bin/curate/generated_artefacts.py`,
    `gui/src/ui/methods/vacuumSystemTable.json`. Evidence: the JSON reproduces tables 1 to 8 of this file (a
    difference above 1e-3 relative is reported, not re-typed); `--check` green; `generated_artefacts --check` green.
S3. **Lesson and facts.** Owns `vacuumSystemLesson.ts`, `vacuumSystemFacts.ts`, the registry and tree rows, the
    five inbound link edits, `gui/tests/vacuumSystem.test.ts` (every number of the prose equals a table cell;
    the quiz's right answers; no maker or product name; the warning of section 9 precedes its numbers).
    Evidence: the chapter's tests, `curriculumTree.test.ts`, the lesson gates (`check_lesson_references`,
    `check_lesson_absence_claims`, `check_one_number`).
S4. **Tool and figures.** Owns `VacuumSystemTool.tsx`, `VacuumSystemFigures.tsx`, the line in
    `MethodsWorkspace.tsx`. Evidence: `--gui` suite; the page at 1280 px and 390 px read as pictures by the
    architect (opening, F3, F5, F6, F8, the three controls).
S5. **Guides.** Owns the Theory Guide subsection, `docs/eduToolsGuide.tex` entry, `docs/ai` capability row for
    the two cases, BRAIN line, BACKLOG row; PDFs rebuilt. Evidence: `check_guides_static`, the label resolves from
    `registry.ts`, the F1 link opens it.
Order: S1, S2, then S3 and S4 together, S5 last. S3 to S5 touch no case and no `src/`.

## Engine findings (nothing fixed; for Main)

* E1. A `designSpec` that drives a motive flow to its bound exits 1 while the result block prints
  `"converged": true` (table 3 at 0.80 bar; three of my first three-stage starts; table 1 at 318 K). The exit
  code is right; the flag is not.
* E2. `designSpec` cannot manipulate a stream pressure (no case does; NOT CHECKED in the source), so "which
  column pressure does this set hold" needs an outer script.
* E3. The unit's zero-load ceiling is the only limit on a stage's ratio: a single stage "reaches" 1 atm from
  0.10 bar. A reader may take that for a selection rule; the unit's message M6 helps, a declared maximum ratio
  per stage would help more (a design question, not a defect).
* E4. No report prints the suction volume flow of an ejector or compressor (m3/h is what vacuum equipment is
  bought by); it is recorder arithmetic here.

## Doubts

* Whether a water-overhead column at 0.10 bar is the right first picture when most vacuum columns carry
  organics. It is the only one the engine prices honestly today; the chapter says so in its first limit.
* The declared 10 kg/h for a 3.6 t/h column: inside the spread of the relayed guesses for 30 m3 (3 to 12 kg/h),
  near their upper end. It is a declaration, not an estimate.
* The same 0.75 diffuser efficiency in every stage favors the single stage (README of `ejector02`), so table 2
  understates what staging buys; table 3's minimum position may move with stage-dependent efficiencies.
* 0.40 for the liquid ring and 0.70 for the dry pump are my declarations; no source read.
* The boiling temperatures of table 5 and the barometric-leg density are hand values the recorder must replace.
* The three-stage optimum of table 4 was not found: the total still falls at 0.20 / 0.45 bar; the recorder should
  extend the first-stage pressure until it turns.
