# euniquac03_nacl_kcl_heater -- extended UNIQUAC in a reactive electrolyte package: the heat of mixing in the enthalpy

**What it is.**  The extended UNIQUAC set of Thomsen, Rasmussen & Gani (1996) chosen as the ionic
activity model of a reactive electrolyte package (`activityModel { ionic extendedUNIQUAC; set
Thomsen1996; }`), the ions Na, K and Cl as flowsheet components.  A brine of 2 mol NaCl and 1 mol
KCl per kg of water is speciated at 25 C and heated with a fixed duty to about 75 C.  The liquid
enthalpy carries the heat of mixing L = -R T^2 sum n_j d ln gamma_j/dT of the same excess Gibbs
function the speciation used; the run log says so.  Tier: witness.

## What it prints

| quantity | value |
|---|---|
| outlet temperature | 348.14 K<!--golden: stream hotBrine T--> |
| heater duty (declared) | 102.6 kW |
| energy closure of the heater (engine's balance) | 100.00 %, raw imbalance 0.0000 kW |
| L at the inlet, 25 C | -5116 J per kg of water (run log, `[reaction heats] the heat of mixing IS in the liquid enthalpy`) |
| change of reaction heat + heat of mixing across the heater (`aqueousReactions_kW`) | 5.33 kW |

The network is the tree's less the complexes of two ions of the set (HCl(aq) here): the set
carries free ions only (`complexes ( );`).  Five aqueous species are solved (Na, K, Cl, H, OH).
The same duty on Pitzer-HMW, whose package omits L, leaves the brine at 350.87 K: the heat of
mixing takes 2.7 K of the 50 K.

Theory Guide `sec:extended-uniquac` (paragraph `sec:extended-uniquac-package`).
