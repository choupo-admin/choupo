# refEoS02_water_saturation_phases -- two phases, one Gibbs energy

Water at 450 K from the reference equation IAPWS-95, at the saturation
pressure of 932 203.563628 Pa that `refEoS01_iapws95_verification` solves by
the Maxwell criterion.  The pressure is given here as an ordinary (T, p)
state, twice: `branch liquid;` and `branch vapour;`.  The equation of state
has two roots at that (T, p), and each state publishes its density, enthalpy,
entropy, Gibbs energy g and fugacity coefficient phi.

The golden: the liquid is **890.34 kg/m3**<!--golden: diag liquid450 rho--> and the
vapour **4.812 kg/m3**<!--golden: diag vapour450 rho-->, the enthalpy of vaporisation
is the difference of their enthalpies; and the two phases share

* g = **-199 734.7 J/kg**<!--golden: diag liquid450 g--> in the liquid and
  **-199 734.7 J/kg**<!--golden: diag vapour450 g--> in the vapour;
* phi = **0.93939**<!--golden: diag liquid450 phi--> in the liquid and
  **0.93939**<!--golden: diag vapour450 phi--> in the vapour.

## What it teaches

The saturation line is where the chemical potential of a pure substance is
the same in both phases (g equal), equivalently where its fugacity is: phi p
is equal, and since p is equal, phi is equal.  Here that is read on engine
numbers, not asserted: g agrees to 13 digits and phi to 12 (the difference is
the tolerance of the saturation solve, not physics).  The states also show the
sizes: the density differs by a factor of 185, the enthalpy by 2.03 MJ/kg and
the entropy by 4.5 kJ/(kg K), while g does not move.

## Hypotheses

* IAPWS-95 is a reference equation, valid 251 K to 1273 K, up to 1000 MPa;
  450 K is well inside, and the run raises no advisory.
* g is on the equation's own datum (the IAPWS convention: zero internal
  energy and entropy of the liquid at the triple point); a difference of g is
  meaningful, its absolute value is not comparable with the formation-datum
  Gibbs energy of the thermodynamic package.
* phi is the ratio f/p of the pure fluid, from the same equation.

`refEoS01_iapws95_verification` and its golden are not edited by this case.
