# turbine03_wet_expansion_gammaphi — a vapour that condenses in the expander

An adiabatic turbine (eta 1) takes 0.001 kmol/s of an ethanol (0.3) / water
(0.7) vapour at 460 K and 8 bar, on a gamma-phi package (NRTL liquid, ideal-gas
vapour), and extracts 4 kW.  The isentropic discharge is **2.542 bar, 390.70 K**
and it lies inside the two-phase region: **V/F = 0.9865**, condensate
2.60e-4 kg/s.  The run announces `the discharge CONDENSES ...`.  Figures are the
case's `expected` rows.

## Why it exists

The discharge state of a rotating machine is priced on its equilibrium phases
(`outletSplit` in `src/unitOperations/rotating/IsentropicCore.cpp`).  Under a
non-ideal activity model the cheap dry-vapour screen (a Raoult dew sum) is not
applied and the flash is run.  This case is the witness of that branch: the
feed is a vapour and the isentropic outlet condenses.  Assuming a dry outlet
here would publish **T_out = 379.18 K, V/F = 1.000, no announcement**, a vapour
11.5 K colder, the 4 kW taken with no latent heat released (checked by
sabotage on 2026-11-28).

## The lesson

1. The outlet of an expander is a question for the flash, not a vapour by
   assumption: a wet working fluid (water-rich) leaves the turbine two-phase.
2. The isentropic root S(T, P_out) = S_in is taken on the equilibrium surface;
   `dS_gen` is zero to round-off.
3. The outlet stays two-phase as the shaft work grows: at 3 kW it is dry-side
   (V/F 0.9992, 400.64 K), at 4 kW V/F 0.9865, at 5 kW V/F 0.9736
   (380.95 K, 1.849 bar; `turbine04_wet_expansion_deeper`), at 8 kW V/F 0.9345.
   An isentropic expansion of a vapour cannot end as a liquid: a liquid cannot
   carry the inlet's entropy (the second law).

## What to try

Change `W_shaft` between -3 and -5 kW and watch V/F fall; set `eta` below 1 and
the real outlet is hotter than the isentropic one, so less liquid forms.
