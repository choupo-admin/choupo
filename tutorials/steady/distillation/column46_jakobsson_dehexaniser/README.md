# column46: an industrial dehexaniser against its plant data

An oil-refinery column run at the plant's own rates: 40 real two-pass valve
trays of the NYE type, 3.672 m in diameter, near 200 kPa, total condenser, 25
hydrocarbons from C4 to C11.  Full MESH, SRK for both phases, the two measured
pressures, the reflux at its measured 35 C.  One number is fitted, the Murphree
efficiency.  The rest is predicted and set against the plant.

## Source

K. Jakobsson, J. Aittamaa, K. I. Keskinen, J. Ilme, "Plate efficiencies of
industrial scale dehexaniser", Distillation and Absorption 2002, paper 32-4,
[proceedings copy](https://skoge.folk.ntnu.no/prost/proceedings/distillation02/dokument/32-4.pdf).

* Printed numbers: Table 1 (trays), Table 2 (compositions), Figure 1 (flows,
  temperatures, pressures, written in the drawing).  They are in
  `constant/reference/`.  All the data of this case are printed numbers.
* The measured 74.9 C in the tables is the overhead vapour; the runs give the top
  tray's liquid, which is colder (see "What agrees").
* Read from a plot, and used only as a comparison below: the paper's own
  calculated compositions in Figures 3 to 5, to about 0.1 wt % in the distillate.
  In Figure 3 the two axes are exchanged: the points sit at the measured value
  on the axis labelled "calculated" (n-hexane 15.6 there, 15.602 in Table 2).
* Not printed: the feed pressure and phase, the two duties, the uncertainty of
  any value, the interaction parameters of the paper's SRK.

## The published balance

The plant data were reconciled by the authors, and they close.

* Total: 283839 = 69768 + 214071 kg/h, exactly.
* The weight columns add up to 100.004 (feed), 100.002 and 100.002.  Each is
  normalised to its printed flow.
* All 25 components close within the rounding of the table (2.8 kg/h).  The
  largest gap is toluene, 2.1 kg/h in 17 380.  Isobutane shows 6.5 %, but that
  is 0.55 kg/h of 8.5.

## Components

All 25 have a record in the catalogue, so nothing was added and nothing was
lumped.  (The paper lumped three pairs and ran 22 components.)  The paper's
2-methylpentane is the record `isohexane`, CAS 107-83-5.  The critical constants and
vapour pressures come from the records' own sources (CoolProp 7.2.0 or ChemSep
v8.3, named in each file).  Most of the records are marked `interim`: imported
and not yet checked against a primary.  The run announces it.

## The feed state (assumption A1)

The paper prints 120.4 C for the feed and no pressure.  That leaves two limits:

* the feed is liquid in the line and flashes on entering (this case);
* the feed is at the tray pressure, 202.3 kPa, and then 40 % of it is vapour.

They are not equally good, and the efficiency cannot hide it (wt % and C):

| run | n-hexane, dist. | 2-methylhexane, dist. | cyclohexane, dist. | benzene, dist. | top tray C | tray 34 C | tray 31 C | tray 4 C | bottoms C | reboiler MW |
|---|---|---|---|---|---|---|---|---|---|---|
| **measured** | 15.60 | 0.255 | 3.82 | 2.96 | 74.9 | 85.6 | 87.4 | 125.3 | 139.8 | not printed |
| liquid feed, E = 0.767 (this case) | 15.44 | 0.245 | 4.19 | 2.29 | 73.2 | 85.4 | 87.4 | 124.6 | 139.6 | 18.0 |
| liquid feed, E = 1 | 15.49 | 0.100 | 4.10 | 2.27 | 74.5 | 85.4 | 87.0 | 123.9 | 139.7 | 18.2 |
| flashed feed, E = 0.75 | 13.30 | 2.211 | 6.13 | 2.53 | 75.5 | 93.8 | 96.9 | 127.3 | 138.0 | 9.3 |
| flashed feed, E = 1 | 13.37 | 2.257 | 6.18 | 2.55 | 77.4 | 94.7 | 97.2 | 127.0 | 138.1 | 9.5 |

With the flashed feed the distillate carries nine times the measured
2-methylhexane, and trays 34 and 31 are 8 to 10 K too hot.  Raising the
efficiency from 0.75 to 1 does not change that: the column lacks boil-up, not
trays.  So the feed enters as a liquid.  This is an inference from the tray
temperatures and the C7 in the distillate, not a printed fact.  A small amount
of vapour in the line cannot be excluded.

The line pressure is set to 310 kPa, just above the bubble pressure at 120.4 C
(at 307.5 kPa the bubble point is 393.58 K, 120.43 C).  It is a lower limit; at
800 kPa no product mole fraction moves by more than 1e-4 and no stage by more than
0.02 K.

## The efficiency

**E_MV = 0.767**<!--golden: kpi dehexaniser murphreeEfficiency-->, one value for all trays and components, the reboiler at equilibrium.

* Fitted to one number: ln[(d/b) n-hexane / (d/b) 2-methylhexane] = 4.786 from
  Table 2; the run gives 4.786.
* The rounding of Table 2 moves it by less than 0.001.  The model moves it more:
  one tray up or down for the feed moves it by about 0.025, and a UNIFAC liquid
  with SRK vapour (below) gives about 0.81.
* The paper ran a constant 0.75 and concluded 0.75 to 0.85.  This fit agrees.
* This plant does discriminate the efficiency, unlike column14: at E = 1 the
  2-methylhexane in the distillate is 0.100 wt %, against 0.255 measured.

**Predicted, beside it.**  The AIChE correlation on the geometry of Table 1
gives:

| | mean over the 40 trays | range |
|---|---|---|
| point efficiency, dry | 0.84 | 0.70 to 0.96 |
| plate efficiency E_MV | 1.13 | 1.03 to 1.23 |

The predicted plate efficiency separates far too well: ln of the same
separation factor is 5.67, against 4.79 measured.  The paper met the same thing
with other correlations (Chan and Fair, and Welch for the mixing): point values
of 0.75 to 0.85 matched the plant, plate values of 0.85 to 1.1 did not.  Used
as a plate efficiency, the point value is the better guide here.  The authors
name the likely reasons: the correlations are older than the NYE tray, whose
vapour enters partly sideways, and the mixing models do not know that flow.

This prediction is a separate run that is not shipped, for three reasons:

* the engine refuses a computed efficiency beside a pressure profile, so it ran
  at 202.3 kPa on every stage;
* it refuses transport properties on an SRK liquid, so it ran on an ideal liquid
  with SRK vapour;
* with 25 components the engine stops: it builds one file name from all the
  names and the name is too long.  So three pairs were lumped as in the paper,
  and nonane into decane and 2-methylheptane into octane, 20 components in all.

It also assumed what Table 1 does not give: the 6.318 m of weir shared equally
between the passes (3.159 m each), and the viscosity laws of neighbours for five
alkanes without one.  The hydraulic rating (flooding, pressure drop) was not
run: it needs the thickness, legs and metal of the valves, which the paper does
not print.  With E_MV above 1 the same run gives slightly negative vapour fractions of
decane on ten trays, down to -8e-4: one efficiency for all components is not
physical for the heavy ones near the feed.

## Measured against calculated

| | measured | Choupo | difference |
|---|---|---|---|
| distillate, kg/h | 69768 | 69771<!--golden: kpi dehexaniser D *282957.789--> | specified in moles |
| bottoms, kg/h | 214071 | 214068<!--golden: kpi dehexaniser B *390043.9215--> | by balance |
| overhead vapour, C | 74.9 | 74.7, its dew point (top tray liquid: 73.2<!--golden: kpi dehexaniser T_top +-273.15-->) | -0.2 |
| tray 34, C | 85.6 | 85.4 | -0.2 |
| tray 31, C | 87.4 | 87.4 | -0.0 |
| tray 4, C | 125.3 | 124.6 | -0.7 |
| bottoms, C | 139.8 | 139.6<!--golden: kpi dehexaniser T_bottom +-273.15--> | -0.2 |
| reboiler duty, MW | not printed | 18.05<!--golden: kpi dehexaniser Q_reboiler_kW *1e-3--> | |
| condenser duty, MW | not printed | 19.30<!--golden: kpi dehexaniser Q_condenser_kW *-1e-3--> | |

Product compositions, wt %.  "0.000" is below 0.0005.

| component | distillate, measured | Choupo | bottoms, measured | Choupo |
|---|---|---|---|---|
| `isoButane` | 0.013 | 0.012<!--golden: stream distillate isoButane *73.94739716--> | 0.000 | 0.000 |
| `nButane` | 1.560 | 1.562<!--golden: stream distillate nButane *73.94841498--> | 0.000 | 0.000 |
| `isopentane` | 18.738 | 18.766<!--golden: stream distillate isopentane *91.79308368--> | 0.009 | 0.000 |
| `nPentane` | 24.345 | 24.400 | 0.019 | 0.000 |
| `22Dimethylbutane` | 0.425 | 0.443<!--golden: stream distillate 22Dimethylbutane *109.6387193--> | 0.006 | 0.000 |
| `23Dimethylbutane` | 4.634 | 4.523<!--golden: stream distillate 23Dimethylbutane *109.6387193--> | 0.006 | 0.043<!--golden: stream bottoms 23Dimethylbutane *79.53752869--> |
| 2-methylpentane (`isohexane`) | 12.161 | 12.287<!--golden: stream distillate isohexane *109.6387702--> | 0.202 | 0.161<!--golden: stream bottoms isohexane *79.53756561--> |
| `3Methylpentane` | 6.825 | 6.826<!--golden: stream distillate 3Methylpentane *109.6387193--> | 0.255 | 0.255<!--golden: stream bottoms 3Methylpentane *79.53752869--> |
| `nHexane` | 15.602 | 15.437 | 1.701 | 1.755<!--golden: stream bottoms nHexane *79.53996534--> |
| `methylcyclopentane` | 8.302 | 8.826<!--golden: stream distillate methylcyclopentane *107.0739664--> | 2.151 | 1.980<!--golden: stream bottoms methylcyclopentane *77.67692592--> |
| `benzene` | 2.961 | 2.287<!--golden: stream distillate benzene *99.38245596--> | 0.653 | 0.873<!--golden: stream bottoms benzene *72.09711124--> |
| `cyclohexane` | 3.821 | 4.187<!--golden: stream distillate cyclohexane *107.0739919--> | 3.432 | 3.312 |
| `2Methylhexane` | 0.255 | 0.245<!--golden: stream distillate 2Methylhexane *127.4844567--> | 3.331 | 3.334<!--golden: stream bottoms 2Methylhexane *92.48373839--> |
| `trans12Dimethylcyclopentane` | 0.154 | 0.106<!--golden: stream distillate trans12Dimethylcyclopentane *124.9196402--> | 4.063 | 4.078<!--golden: stream bottoms trans12Dimethylcyclopentane *90.62308947--> |
| `3Methylhexane` | 0.088 | 0.076<!--golden: stream distillate 3Methylhexane *127.4844567--> | 2.471 | 2.475<!--golden: stream bottoms 3Methylhexane *92.48373839--> |
| `nHeptane` | 0.029 | 0.010<!--golden: stream distillate nHeptane *127.4844567--> | 5.848 | 5.854<!--golden: stream bottoms nHeptane *92.48373839--> |
| `methylcyclohexane` | 0.029 | 0.007<!--golden: stream distillate methylcyclohexane *124.9196402--> | 8.995 | 9.002<!--golden: stream bottoms methylcyclohexane *90.62308947--> |
| `toluene` | 0.011 | 0.000 | 8.114 | 8.118<!--golden: stream bottoms toluene *85.04365321--> |
| `2Methylheptane` | 0.011 | 0.000 | 7.619 | 7.622<!--golden: stream bottoms 2Methylheptane *105.4298189--> |
| `nOctane` | 0.008 | 0.000 | 8.455 | 8.458<!--golden: stream bottoms nOctane *105.4321263--> |
| `nPropylcyclopentane` | 0.013 | 0.000 | 6.375 | 6.379<!--golden: stream bottoms nPropylcyclopentane *103.5691976--> |
| `mXylene` | 0.010 | 0.000 | 11.039 | 11.042<!--golden: stream bottoms mXylene *97.98742626--> |
| `nNonane` | 0.007 | 0.000 | 8.671 | 8.673<!--golden: stream bottoms nNonane *118.3759916--> |
| `nDecane` | 0.000 | 0.000 | 16.099 | 16.099<!--golden: stream bottoms nDecane *131.3221644--> |
| `nUndecane` | 0.000 | 0.000 | 0.488 | 0.488<!--golden: stream bottoms nUndecane *144.2683372--> |

### What agrees

* The five temperatures, within 0.7 K.  None was used in the fit.  The overhead
  thermometer sits in the vapour, and the engine's stage temperature is the
  liquid's.  On a tray with an efficiency below one the two differ: the
  liquid of the top tray is at 73.2 C and the vapour that leaves it has its dew point at
  74.7 C.  The distillate of Table 2 has its dew point at 74.9 C on the same equation of
  state, which is the plant's reading.  (Both dew points are side runs of `dewT`
  at 188.4 kPa, not shipped.)
* C5 and C6 alkanes in the distillate: within 2.5 % (2,2-dimethylbutane, 0.4 wt %,
  within 5 %).
* All components above 2.5 wt % in the bottoms, within 4 %.

### What does not

* **Benzene**: 23 % low in the distillate, 34 % high in the bottoms.  Every SRK
  interaction parameter is zero, because the catalogue has none for these
  pairs, and benzene in alkanes is more volatile than that.  Test: with the
  UNIFAC liquid and SRK vapour at the same efficiency, benzene is 3.06 wt %
  (measured 2.96) and 0.62 (0.65).  So the error is in the equilibrium, not in the column.
* **The naphthenes in the distillate**: cyclohexane 10 % high, methylcyclopentane
  6 % high (and 8 % low in the bottoms).  With UNIFAC cyclohexane is 1 % high and methylcyclopentane 5 % high.
* **Small amounts around the cut**: 2-methylpentane in the bottoms 20 % low (0.16 against
  0.20 wt %), trans-1,2-dimethylcyclopentane in the distillate 31 % low (0.106 against
  0.154), 3-methylhexane there 14 % low.  One efficiency for all components cannot
  fit each of them.
* **Traces.**  The paper prints about 0.01 wt % of C8 and C9 in the distillate
  and 0.009 to 0.019 wt % of the pentanes in the bottoms.  The column gives
  practically none.  Equilibrium stages cannot carry octane to the top; entrainment or
  the analysis could, and the paper does not say.

The other model choice, side by side (the UNIFAC run is not shipped; it takes
several times longer):

| run | n-hexane, dist. | 2-methylhexane, dist. | cyclohexane, dist. | benzene, dist. | top tray C | tray 34 C | tray 31 C | tray 4 C | bottoms C | reboiler MW |
|---|---|---|---|---|---|---|---|---|---|---|
| **measured** | 15.60 | 0.255 | 3.82 | 2.96 | 74.9 | 85.6 | 87.4 | 125.3 | 139.8 | not printed |
| SRK, all k_ij = 0 (this case) | 15.44 | 0.245 | 4.19 | 2.29 | 73.2 | 85.4 | 87.4 | 124.6 | 139.6 | 18.0 |
| UNIFAC liquid, SRK vapour | 15.23 | 0.268 | 3.86 | 3.06 | 73.4 | 86.1 | 88.5 | 124.6 | 139.1 | 17.9 |

UNIFAC is nearer the plant for benzene and cyclohexane, SRK for n-hexane and
trays 34 and 31.  The case keeps SRK because it is the paper's model.

### Against the paper's own run

The paper's reference run, constant efficiency 0.75, in Figure 5 (read from the plot):
n-hexane 15.0, methylcyclopentane 8.6, cyclohexane 4.3 and benzene 2.7 wt % in
the distillate.  Choupo gives 15.4, 8.8, 4.2 and 2.3.

## What this case proves, and what it does not

The anchors in `expected` hold n-pentane and n-hexane in the distillate,
cyclohexane in the bottoms and the bottoms temperature to the plant.  They show
that the full MESH, the cold reflux and the pressure profile reproduce a large
industrial column at its own rates, tray temperatures included.  They do not
show that Choupo predicts the efficiency of a NYE tray: the correlations are
outside their range, and the predicted value is wrong.
