# NH4Cl salted out by NaCl: measured data, a fitted parameter, crystals

Backlog C570, slice S7.  Runs under `choupoSolve`.

## What it does

A continuous crystalliser at 299.4 K receives ammonium chloride liquor and
solid sodium chloride.  The NaCl dissolves, the chloride it brings lowers the
solubility of NH4Cl, and NH4Cl crystals leave.  How many crystals depends on
one number, the saturation molality of NH4Cl in the mixed liquor, and the run
prints that number three ways beside a measurement the model never saw.

## The chain, each link a file you can open

| step | where | what it holds |
|---|---|---|
| 1. measured solubilities | `data/curation/mixing/NH4-Na-Cl/constant/experiments/` | Farelo, Fernandes & Avelino, J. Chem. Eng. Data 50 (2005) 1470-1477: Table 1 (p. 1471), the two saturation fields of NaCl + NH4Cl + water; Table 2 (p. 1471), NH4Cl alone; Table 3, the invariant points |
| 2. the fit | `data/curation/mixing/NH4-Na-Cl` (`choupoProps`, operation `electrolyteMixingFit`) | theta(Na,NH4) = -0.127 +/- 0.025 and psi(Na,NH4,Cl) = +0.0155 +/- 0.0037 on 11 rows, 293.2-300.2 K; its README has the diagnosis and the held-out errors |
| 3. the parameters, copied here | `constant/parameters/Pitzer/theta/NH4-Na.dat`, `psi/NH4-Na-Cl.dat` | the two fitted values with their provenance and window |
| 4. the K(T) they were fitted beside, copied here | `constant/components/NH4Cl.dat`, `NaCl.dat` (`overlayOf` partials) | sal-ammoniac logK25 1.23586, dH 12 247 J/mol; halite logK25 1.58502, dH 3264 J/mol: van't Hoff lines through the same laboratory's pure-salt rows |
| 5. the crystalliser | `system/flowsheetDict`, `operation { saturation speciated; }` | saturation of NH4Cl against all the ions on PitzerHMW (Theory Guide, `sec:cryst-speciated`) |
| 6. the crystals | `converged/crystals`, `converged/motherLiquor`, KPIs | the crop |

## The operation

Basis 1000 kg/h of water.

* `liquor`: NH4Cl in water at 7.3294 mol/kg, the measured saturation of the
  pure salt at 297.8 K (Farelo 2005, Table 2), fed at 299.4 K.
* `salt`: solid NaCl, 2.566 mol per kg of that water (150 kg/h).
* `cryst`: 299.4 K; the cake keeps 0.10 kg of mother liquor per kg of dry
  crystals (declared).

The level 2.566 mol/kg and the temperature 299.4 K are those of a measured row
of Table 1 that the fit held out.

## The three saturations and the measurement

Saturation molality of NH4Cl at 299.4 K, mol per kg of water, and the crop it
implies from this feed (kg/h of NH4Cl per 1000 kg/h of water):

| | m_sat | crop | crop against measured |
|---|---|---|---|
| (i) single salt: pure NH4Cl in water (`m_sat_singleSalt`) | 7.4675 | 0 (the feed is below it) | -100 % |
| (ii) this liquor, theta = psi = 0 (`m_sat_noMixing`) | 5.2539 | 111.0 | +19.8 % |
| (iii) this liquor, fitted theta and psi (`m_sat`, used) | 5.5817 | 93.5 | +0.9 % |
| MEASURED: Farelo 2005, Table 1, p. 1471, row 299.4 K of the series m_NaCl = 2.5660 | 5.5967 | 92.7 | |

(i) - (ii) is the common-ion effect: a model that knows only the single salt
predicts no crystals at all.  (ii) - (iii) is what the two mixing parameters
are worth: without them the crop is a fifth too large.  The fitted saturation
is 0.27 % below the measured row.  That row was never handed to the fitter;
the feed concentration is a measured row of the pure salt, which the K(T) of
step 4 was drawn through.

`SI_halite` = -0.52 in the liquor that leaves: the NaCl stays dissolved, the
crystals are NH4Cl only (plus what the clinging liquor carries).

## The other candidates, measured and not chosen

All four were run with this case's data; the measured values are rows of the
same paper.

| operation | predicted crop, mol per kg water | measured | note |
|---|---|---|---|
| cooling 302.9 K to 299.4 K at 2.566 mol/kg NaCl (both ends are held-out rows: 5.8736 and 5.5967) | 0.292 | 0.277 | +5.4 %; a sixth of the crop of the chosen operation, and a difference of two nearby saturations, so the relative error is larger |
| cooling the same liquor to 293.2 K | 0.618 | none at this level | not comparable to a measurement |
| salting-out with SATURATED BRINE (6.15 mol/kg NaCl) instead of solid salt, same amount of NaCl | 0 | | the water of the brine dilutes NH4Cl (to 5.17 mol/kg) faster than the chloride lowers its solubility (to 6.08) |
| solid NaCl up to 4.3 mol/kg at 298.2 K, the invariant point of Table 3 (4.35 NH4Cl, 4.3 NaCl) | 2.85 | 2.98 | -4.2 %; the largest crop, but SI_halite = -0.01 (halite about to co-crystallise), the paper prints NaCl to one decimal, and it is the weakest prediction of the fit (+2.9 % on m_sat) |

The chosen operation is the largest crop that keeps a clear margin from the
second solid and sits on a measured row printed to four decimals.

## Heat: what the duty is and is not

`Q_kW` = -7.2 kW is ONLY the heat of crystallisation of NH4Cl, priced at
14 770 J/mol: the infinite-dilution enthalpy of solution from Wagman et al.,
The NBS tables of chemical thermodynamic properties, J. Phys. Chem. Ref. Data
11, Suppl. 2 (1982), Table 18:N, p. 2-68 (NH4Cl cr -314.43, ai -299.66
kJ/mol), added case-local in `constant/components/NH4Cl.dat`.  The same page
gives 14.90 kJ/mol as the integral heat at 6.94 mol/kg, so the dilution
correction near saturation is about 1 %.

It is NOT the duty of the vessel.  The unit does not price the heat absorbed
by the NaCl that dissolves (2.566 kmol/h at the catalogue's 3880 J/mol is
about 2.8 kW the other way), nor any heat of mixing of the two salts.  Read
the sign and the size as "a few kW of cooling per tonne of water per hour",
not as a design number.

The energy balance of the case is REFUSED by the run, by name: NaCl has no
liquid heat capacity on the formation-datum route.  Mass and element balances
close (see `reports/balances/`).

## Validity window

theta, psi and the two K(T) hold TOGETHER and only for near-saturated
NaCl + NH4Cl brines at 293.0-303.3 K: the catalogue pair NH4-Cl has no
temperature form, and the K(T) slope absorbs that only close to 298 K.  The
run announces the pair NH4-Cl as used 1.25 K above the temperature of its
data.  The cooling process described in the source paper (332 K to 299 K) is
outside the window: this case does not compute it and nothing here should be
read as a prediction of it.  One laboratory, one method; the two parameters
are identified as a pair (correlation -0.9997), not separately.

## Run

    runCase tutorials/steady/crystallisation/crystalliser13_nh4cl_nacl_mixing
    bin/runTests --scope tutorials/steady/crystallisation/crystalliser13_nh4cl_nacl_mixing
