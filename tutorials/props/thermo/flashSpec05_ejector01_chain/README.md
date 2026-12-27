# flashSpec05_ejector01_chain: the inside of an ejector, one state at a time

The ejector of `tutorials/steady/hydraulics/ejector01_steam_jet_air_load` turns a jet of steam into a vacuum pump. Its
unit walks through five states and prints one discharge pressure. This case asks for the same five states
separately, with no ejector in it, from the general flash specification: give a pressure and an entropy (or an
enthalpy) and it returns the temperature and how much is vapor.

| state | given | answer |
|---|---|---|
| end of the nozzle, without loss | 0.1 bar, the entropy of the steam at 8 bar | 318.96 K<!--golden: diag nozzleIsentropic T-->, 82.0 %<!--golden: diag nozzleIsentropic vaporFraction *100--> vapor |
| end of the nozzle, with loss | 0.1 bar, the enthalpy the unit reports | 318.96 K<!--golden: diag nozzleExit T-->, 83.4 %<!--golden: diag nozzleExit vaporFraction *100--> vapor |
| steam and air mixed, still moving | 0.1 bar, the enthalpy the unit reports | 316.24 K<!--golden: diag mixed T-->, 95.0 %<!--golden: diag mixed vaporFraction *100--> vapor |
| end of the diffuser, without loss | the discharge pressure, the entropy of the mixture | 381.13 K<!--golden: diag diffuserIsentropic T-->, all vapor |
| the discharge | the discharge pressure, the enthalpy of the two feeds | 423.61 K<!--golden: diag discharge T-->, all vapor |

## What it teaches

A device is a list of states joined by balances. Entropy says where a part *would* end without loss, energy where it
*does* end, and the difference is what an efficiency measures.

## The number to check

The mixture has 297 169 J/kg of kinetic energy (770.93 m/s) and 0.0193625 kg/mol, that is 5753.93 J/mol. The diffuser
recovers 0.75 of it, 4315.45 J/mol. The enthalpies here are −208 977.76<!--golden: diag diffuserIsentropic H *-1--> and −213 293.21<!--golden: diag mixed H *-1--> J/mol: the difference is
4315.45. That closes the balance which fixes the discharge pressure, on states the unit did not supply.

## Limits

The pressures, the enthalpies and the entropy typed in `system/propsDict` are copied from the run of `ejector01`, and
`bin/curate/check_ejector.py` compares them with it: if the unit changes, this file must be retyped on purpose. The two
cases share one property package and one flash, so what is checked is the unit's use of them, not the flash. The
model is that of `ejector01`: equilibrium states, declared efficiencies, no measured ejector.
