# `ammoniaConverter01_industrial` — an industrial three-bed ammonia converter, nothing tuned

A plant measured what its converter does.  This case asks what a published rate
law, taken as it stands, says about the same converter.  The answer is that the
law is **too slow here: it makes 897 kmol/h of ammonia where the plant makes
1302**.  Two companions use the same feed and the same bed inlet temperatures:

| case | beds | fitted numbers |
|---|---|---|
| `ammoniaConverter01_industrial` (this one) | Dyson and Simon rate, with its effectiveness factor | none |
| `ammoniaConverter02_activity` | the same rate times one activity | one, on the outlet ammonia |
| `ammoniaConverter03_equilibrium` | chemical equilibrium | none |

## 1. The plant

A. Shamiri and N. Aliabadi, Chem. Eng. J. Adv. 8 (2021) 100177,
doi:10.1016/j.ceja.2021.100177.

| quantity | value | where |
|---|---|---|
| pressure | 8600 kPa gauge (85.9 atm absolute) | Table 2 |
| feed | 300 000 Nm3/h | Table 2 |
| feed gas | N2 0.2391, H2 0.623, NH3 0.0413, CH4 0.0172, Ar 0.0793 | Table 2, two labels corrected: section 3 |
| catalyst volumes | 12.7, 22 and 32 m3 ("approximate") | section 2 |
| particles | 6-10 mm, equivalent radius 2.85 mm | section 3.3 |
| bed inlets | 368, 394, 367 C | Table 4 |
| bed outlets | 472, 434, 401.4 C | Table 4 |
| outlet gas | N2 0.196, H2 0.5447, NH3 0.1535, CH4 0.0178, Ar 0.088 | Table 3 |
| feed to the second interchanger | 234 C | section 4.2 |
| heat lost in the start-up heater coil | 1.66 GJ/h (461 kW) | section 4.3 |

Every number above is **printed**.  Nothing in the case is read from a plot.
Two things are read from the figures, and only for comparison here: the
authors' effectiveness factor (0.385 to 0.436, Figure 3) and their ammonia
after beds 1 and 2 (about 0.099 and 0.129, Figure 5).  Both are results of
their model.  **No gas analysis between the beds was published.**

Not published: the uncertainty of any measurement, the normal basis of the
flow (0 C and 1 atm are assumed here, 13 384.5 kmol/h), the flow through each
quench valve, and the age of the catalyst.

### How the beds are cooled

By two interchangers, with the feed on the cold side (Figure 1, section 4.2).
The quench valves add cold feed to **that cold side**, before bed 1.  All of
the gas then passes through all three beds.  So the gas is cooled between beds
and is **not diluted**: flow and composition stay the same from one bed outlet
to the next bed inlet.  One sentence of section 2 can be read as a cold shot
between the beds; the figure, section 4.2 and the horizontal quench lines of
Figure 8 all say otherwise.  Only valve positions are printed, not flows, so
the interchangers are two duties here.  `ammonia03_quench_converter` is the
converter that does dilute.

## 2. Measured against calculated

| | measured | **this case** | one activity fitted (`02`) | equilibrium (`03`) | authors' model |
|---|---|---|---|---|---|
| bed 1 outlet, C | 472 | **398.5<!--golden: kpi bed1 T_out +-273.15-->** | 441.7 | 468.4 | 468.2 |
| bed 2 outlet, C | 434 | **446.5<!--golden: kpi bed2 T_out +-273.15-->** | 446.0 | 440.0 | 434.6 |
| bed 3 outlet, C | 401.4 | **401.8<!--golden: kpi bed3 T_out +-273.15-->** | 413.3 | 415.3 | 401.8 |
| sum of the three rises, K | 178.4 | **117.8** | 172.0 | 194.7 | 175.6 |
| outlet NH3 | 0.1535 | **0.1161<!--golden: kpi bed3 y_NH3_out-->** | 0.1535 (fitted) | 0.1698 | 0.1526 |
| outlet N2 | 0.196 | **0.2204** | 0.2110 | 0.2069 | 0.21 |
| outlet H2 | 0.5447 | **0.5601** | 0.5286 | 0.5149 | 0.529 |
| outlet CH4 | 0.0178 | **0.0184** | 0.0191 | 0.0193 | 0.019 |
| outlet Ar | 0.088 | **0.0850** | 0.0879 | 0.0891 | 0.0877 |
| ammonia made, kmol/h | 1302 (from the outlet NH3) | **897** | 1302 | 1470 | 1292 |

**What agrees.**  Nothing that tests the rate.  Bed 3 lands within half a
kelvin of the measurement **by coincidence**: beds 1 and 2 make too little
ammonia, so bed 3 receives a gas that is too lean, runs further from
equilibrium, and happens to rise by the right amount.  The outlet gas shows it.

**What does not agree.**  Bed 1 is 73 K too cold.  The law leaves it
126.7<!--golden: kpi bed1 approach_K--> K short of its own equilibrium.

**Why it may not.**  Each of these is stated by a source or by the run.  Their
shares are not known.

* **Pressure.**  The rate was fitted at 150-300 atm.  This converter runs at
  85.9 atm.  The run announces the extrapolation.
* **Catalyst.**  The plant uses a cobalt-promoted magnetite (section 2).  The
  law was fitted to data published in 1964 (Nielsen, Kjaer and Hansen).
* **Effectiveness factor.**  It is read at 150 atm, the lowest column of its
  table, and lies between 0.73 and 0.92 here.  The authors compute 0.385 to
  0.436 for the same beds.  Theirs would make this law slower still, so the
  effectiveness factor does not explain the gap.  Without it (Eq 19 alone,
  run outside the shipped case) the outlets are 408.7, 449.0 and 400.0 C and
  the outlet ammonia is 0.1235: still far too little.
* **H2/N2.**  It is 2.61, and the effectiveness factor was computed at 3.

The march is converged: 1600 steps in place of 400 move no number above.

## 3. Three checks on the published data

**Table 2 prints H2 and N2 under each other's name.**  It says H2 0.2391 and
N2 0.623.  Take the outlet ammonia, 0.1535.  It fixes the extent at 0.0486 mol
per mole of feed, whatever the N2 and H2 are.  The outlet gas must then be:

| reading of the feed | outlet N2 | outlet H2 |
|---|---|---|
| as printed (N2 0.623, H2 0.2391) | 0.636 | 0.103 |
| **swapped (N2 0.2391, H2 0.623)** | **0.211** | **0.529** |
| authors' model, Table 3 | 0.21 | 0.529 |
| plant, Table 3 | 0.196 | 0.5447 |

The swapped reading equals the authors' own model.  Their Figure 4 also starts
at H2 0.62 and N2 0.24.  The case uses the swapped reading.

**The plant's outlet gas does not balance with that feed.**  Argon is inert, so
it gives the outlet flow: 0.0793/0.088 = 0.901 mol per mole of feed.  Then
nitrogen atoms leave 5.4 % short of what entered, and hydrogen atoms leave
1.5 % in excess.  So the measured N2 and H2 carry errors of that size.  The
measured NH3 does not have the problem: argon gives the extent as 0.0485, and
ammonia alone gives 0.0486.  No model that conserves atoms can match the
plant's N2, H2 and NH3 together.

**The ammonia made and the printed production differ.**  The outlet gas and the
feed flow give 1302 kmol/h, or 532 t/d.  Section 4.3 prints 479 t/d, 10 % less.
Part of the converter effluent is purged before the ammonia is condensed
(section 2), which goes in the right direction.  The amount is not published.
Section 4.3 also uses a molar mass of 10.38 for the feed.  Table 2 gives 12.10
with the labels swapped, and 22.1 as printed.

## 4. The first law, with our enthalpies

This check uses no rate.  Two runs were made outside the shipped case, on the
same feed, pressure and property package.

**Over the whole converter it closes.**  Feed in at 234 C, gas out at the
measured 401.4 C with the measured 0.1535 ammonia.  The reaction gives 19.2 MW.
The gas takes 18.8 MW.  The difference is a loss of **355 kW**, and the paper
reports a loss of **461 kW** in the start-up heater coil.  The two agree to
106 kW, or 0.6 % of the reaction heat.

**Bed by bed it is 3.6 % high.**  Three adiabatic beds were made to reach the
measured outlet temperatures exactly.  That needs 1349 kmol/h of ammonia, where
the gas analysis gives 1302.

| bed | measured rise, K | NH3 after the bed that this rise needs |
|---|---|---|
| 1 | 104 | 0.1069 |
| 2 | 40 | 0.1339 |
| 3 | 34.4 | 0.1580 (measured: 0.1535) |

The excess is about 6 K on a total of 178.4 K.  So the measured temperatures
and the measured ammonia agree to a few kelvin, and a model cannot be asked for
better than that here.

## 5. Is each measured outlet below the equilibrium temperature?

See `ammoniaConverter03_equilibrium`.  Each bed there runs to equilibrium from the measured inlet
temperature.

| bed | measured, C | equilibrium, C | measured is |
|---|---|---|---|
| 1 | 472 | 468.4 | **3.6 K above** |
| 2 | 434 | 440.0 | 6.0 K below |
| 3 | 401.4 | 415.3 | 13.9 K below |

**Bed 1 is above its bound.**  No catalyst can do that.  The excess is of the
size of the mismatch in section 4, so the likely reading is a bed at
equilibrium and a measurement a few kelvin off.  The paper gives no
uncertainty that would settle it.  With the rate law's own equilibrium constant
the bound is 466.2 C, and the measurement is 5.8 K above it.

Bed 3 is the one that stops short of equilibrium.  It is the only bed whose
outlet says much about the catalyst.

## 6. How the authors' model agrees so well

The last column of section 2 is close to the plant at every bed.  Their model
has at least four adjusted numbers: the exponent of the rate (0.4), and one constant of
the **equilibrium** expression for each bed (-2.69, -2.708, -2.737; the source
of the expression has -2.691122).  An equilibrium constant cannot depend on the
bed.  We ran our beds with their three constants and a rate fast enough to
reach equilibrium.  The outlets are 466.6, 433.1 and 401.6 C, and the ammonia
is 0.1537.  That is already the plant, with no kinetics.  So **the three
equilibrium constants carry most of the agreement**.  The rate as it is printed,
with an effectiveness factor of 0.42, gives 373.9, 406.0 and 373.3 C in our
beds.  We could not reproduce their column from what is printed, and we do not
know which of their numbers differs from the print.

## 7. The model

* **Rate.**  D. C. Dyson and J. M. Simon, Ind. Eng. Chem. Fundam. 7 (1968)
  605-610: Eq 19 (rate), Eq 2 (equilibrium), Eqs 6-8 (fugacity coefficients),
  Eq 39 with Table I (effectiveness factor).  It is written in
  `constant/reactions`, every constant with its unit.  It is the law of
  `ammoniaRate01_dyson_simon`, and `bin/curate/check_ammonia_rate.py` holds the
  copies together.
* **Beds.**  `pfr`, adiabatic, at constant pressure.  The paper prints a
  pressure drop of 195 kPa over the converter, 2 % of the pressure.
* **Enthalpy.**  SRK departures on the elements datum, every kij 0.
* **Cooling.**  `phaseChanger` with the measured outlet temperature.  No phase
  changes; it is the unit that takes a temperature and returns a duty.
* `feedHeating` is the cold side of both interchangers.  It takes
  15053<!--golden: kpi feedHeating Q_kW--> kW.  In this case the two hot sides give
  only 506 + 8877 kW, because beds 1 and 2 are too cold.  With bed outlets at
  the measured values they would give 8714 + 7390 = 16 104 kW.

## 8. Run it

```bash
runCase tutorials/steady/reactors/ammoniaConverter01_industrial
runCase tutorials/steady/reactors/ammoniaConverter02_activity
runCase tutorials/steady/reactors/ammoniaConverter03_equilibrium
```
