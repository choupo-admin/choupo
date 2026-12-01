# mixingFit01_nh4_na_cl: theta(Na,NH4) and psi(Na,NH4,Cl) from measured solubilities

Tutorial copy of the curation case data/curation/mixing/NH4-Na-Cl (DEV.md 4c C570, slice S3), shipped under tutorials so that the operation `electrolyteMixingFit` is exercised by a case the corpus builds.  Runs under `choupoProps`.

## What it does

The Pitzer (HMW) catalogue has no mixing term for the pair Na+ / NH4+.  This
case regresses the two that the NaCl + NH4Cl + water system needs,
`theta(Na,NH4)` and `psi(Na,NH4,Cl)`, with the operation
`electrolyteMixingFit` (Theory Guide, `par:hmw-mixing-fit`): at each measured
saturation point the residual is `ln IAP - ln K(T)` of the saturating solid,
priced by the engine's own speciation on PitzerHMW; it is linear in theta and
psi, so the search is one weighted linear least-squares step.  The run prints
the fitted values with their standard errors and correlation, every row's
re-solved solubility against the measurement, the held-out errors, the fit on
each solid's field alone, and the grade.  It writes two case-local proposal
records, `theta.NH4-Na.proposal.dat` and `psi.NH4-Na-Cl.proposal.dat`.
Nothing under `data/standards/` is written or changed.

## Sources

| file in `constant/experiments/` | source | rows |
|---|---|---|
| `NaCl-NH4Cl-water-Farelo2005-T1.dat` | Farelo, Fernandes & Avelino, J. Chem. Eng. Data 50 (2005) 1470-1477, Table 1, p. 1471: the NaCl field and the NH4Cl field | 80 (16 inside the window) |
| `NaCl-NH4Cl-water-Farelo2005-T3.dat` | same paper, Table 3: the invariant points (NaCl printed to one decimal) | 3 (1 inside the window, 298.2 K) |
| `NH4Cl-water-Farelo2005-T2.dat` | same paper, Table 2, p. 1471, the series `m_KCl = 0`: NH4Cl alone in water | 10 (3 inside) |
| `NaCl-water-Farelo1993-T1.dat` | Farelo, von Brachel & Offermann, Can. J. Chem. Eng. 71 (1993) 141-146, Table 1, p. 142: NaCl alone in water (the source of the 2005 paper's NaCl equation) | 12 (3 inside) |

One laboratory, one method (visual polythermal; the invariant points
isothermal).  The pair records Na-Cl and NH4-Cl are the catalogue's.

## The diagnosis (made before fitting)

A first fit with the catalogue's records as they are (293.0-303.3 K) gave
theta -0.222 +/- 0.044, psi +0.030 +/- 0.007, correlation -0.9997, and the
two fields disagreed (NaCl field -0.316 / +0.044, NH4Cl field -0.065 /
+0.006): grade `refused`.  The operation's own message was that a single-salt
surface or a K(T) was leaking into the mixing terms.  So the binary end-points
of the same laboratory were priced with the catalogue's pair records and K(T)
(`r = ln IAP - ln K`; the saturation index is `r / 2.303`; the last column is
the error of the predicted solubility):

| solid | T / K | r | SI | solubility error |
|---|---|---|---|---|
| halite | 293.1 | +0.040 | +0.017 | -1.10 % |
| halite | 297.6 | +0.032 | +0.014 | -0.88 % |
| halite | 302.0 | +0.033 | +0.014 | -0.92 % |
| halite | 318.1 | +0.004 | +0.002 | -0.10 % |
| halite | 333.7 | -0.050 | -0.022 | +1.47 % |
| sal-ammoniac | 293.4 | +0.014 | +0.006 | -0.69 % |
| sal-ammoniac | 297.8 | +0.003 | +0.001 | -0.13 % |
| sal-ammoniac | 303.2 | -0.020 | -0.009 | +1.00 % |
| sal-ammoniac | 313.3 | -0.070 | -0.030 | +3.82 % |
| sal-ammoniac | 323.7 | -0.117 | -0.051 | +7.07 % |
| sal-ammoniac | 340.2 | -0.263 | -0.114 | +22.95 % |

Reading.  Halite sits about 1 % low near 298 K (a constant offset of logK25)
and drifts with temperature.  Sal-ammoniac is right at 298 K, where its
logK25 was calibrated, and wrong by a slope that grows to 23 % at 340 K: the
catalogue pair NH4-Cl has no temperature form, and the record's dH is a
calorimetric difference, not the slope of this surface.  A 1 % binary error
is the size of the mixing signal, so theta and psi were absorbing it.

To repeat the diagnosis: move the two files of `constant/components/` aside
and widen the window to 290-341 K.

## The remedy, case-local and announced

`constant/components/NaCl.dat` and `NH4Cl.dat` are `overlayOf` partials that
replace only K(T) of the solid: the van't Hoff line through `ln IAP` of the
engine at the three binary rows inside the window.

| solid | standard record | this case |
|---|---|---|
| halite | logK25 1.57, dH 3841 J/mol | logK25 1.58502, dH 3264 J/mol |
| sal-ammoniac | logK25 1.2364, dH 14 800 J/mol | logK25 1.23586, dH 12 247 J/mol |

The run prints the `[overlay]` lines and names both K(T) under HELD FIXED.
The binary rows stay in the evidence (blind to theta and psi, never fitted),
so every run prints what K(T) leaves there: at most 0.13 % of the solubility.
The window stays at 293.0-303.3 K because the sal-ammoniac slope absorbs the
pair's missing temperature form only at the binary limit.

## Result (recorded in `expected`)

| | theta(Na,NH4) | psi(Na,NH4,Cl) |
|---|---|---|
| fitted (11 rows, 293.2-300.2 K, I up to 8.5 mol/kg) | -0.127 +/- 0.025 | +0.0155 +/- 0.0037 |
| NaCl field alone (5 rows) | -0.140 +/- 0.033 | +0.0173 +/- 0.0051 |
| NH4Cl field alone (6 rows) | -0.062 +/- 0.043 | +0.0058 +/- 0.0064 |

Correlation of the two -0.9997, condition number 6313 (limit 1e4).  The two
fields agree within twice their combined standard errors.

Solubility errors, in the paper's own quantity:

| rows | AAD | max | grade by the limits 1 / 2 / 5 % |
|---|---|---|---|
| in-sample (11) | 0.31 % | 0.57 % | clean |
| held out, band 301.15-303.3 K (3) | 0.67 % | 1.30 % | |
| held out, level 2.566 mol/kg NaCl (2) | 0.99 % | 1.70 % | |
| held out, invariant point 298.2 K | NH4Cl +2.90 % (4.476 against 4.35), NaCl +1.97 % (4.385 against 4.3) | 2.90 % | |
| all held out (7) | 1.27 % | 2.90 % | severe |

The grade written in the proposals is `clean` IN-SAMPLE and `severe` HELD
OUT, with the caps `singleLaboratory`, `pairTFlat`, `caseLocalKT`.

## What this does and does not show

* The two numbers are NOT separately identified.  With a correlation of
  -0.9997 the data fix one combination, about
  `theta + 6.5 psi = -0.026` at the total molalities of these rows; theta
  alone is known to +/- 0.025.  They are a pair for near-saturated
  NaCl + NH4Cl brines at 293-303 K, not a statement about dilute mixtures.
* `mix_thetaOnly` (a labelled diagnostic, no proposal) fits theta with
  psi = 0 on the same rows: theta -0.0242 +/- 0.0010, in-sample max 1.02 %,
  held-out level 0.74 %, band 0.69 %, invariant +2.76 % / +1.55 %.  Its two
  fields disagree (-0.0290 against -0.0226), so its grade is `refused`: one
  parameter cannot serve both fields.
* The invariant point is the weakest prediction (2 to 3 %); the paper prints
  its NaCl content to one decimal (4.3, i.e. +/- 1.2 %).
* The proposals depend on the case's K(T).  With the standard records' K(T)
  they do not hold; promoting them needs the binary surfaces promoted first
  (a temperature form for NH4-Cl, K(T) of both solids): backlog lines of
  their own, outside C570.

## Run

    choupoProps data/curation/mixing/NH4-Na-Cl
    bin/runTests --scope data/curation/mixing/NH4-Na-Cl
