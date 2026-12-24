# libr04 -- a single-effect LiBr-water absorption chiller, closed as one flowsheet

**The problem.**  A hot-water-fired single-effect absorption chiller: water is the refrigerant, an aqueous lithium
bromide solution the absorbent.  Water evaporates at 5 degC under vacuum and takes the cold load; the strong solution
absorbs that vapour in the absorber (the "compressor" of the machine is a liquid that sucks vapour); the solution
pump lifts the weak solution to the condenser pressure; the generator boils water out of it with hot water at
about 95 degC; the condenser turns that vapour back into liquid at 40 degC; two valves close the loops.  A solution
heat exchanger hands the strong solution's heat to the weak solution on its way to the generator.

The case is ONE flowsheet of existing units, closed by one tear (`weakLP`, the absorber outlet; every loop of the
machine passes through it).  The package's components are exactly `( LiBr water )` and the case names only the
general model (Pitzer): the engine finds the formulation dedicated to {LiBr, water} (Patek & Klomfar 2006) and the
package answers the water activity, the enthalpy, the entropy and the density of the solution from it.  No unit
holds chemistry and no file of the case names the formulation.

| unit | type | what it fixes |
|---|---|---|
| `absorber` | `mixer` at T 313.15 K | strong solution + refrigerant vapour -> weak solution; its duty is the heat removed |
| `solutionPump` | `pump`, `P_out` 7384.427487 Pa, eta 0.75 | the weak solution to the condenser pressure |
| `shxCold` + `shxHot` | `mixer` (one inlet, T 343.15 K) + `heater` | the solution heat exchanger: the cold side's duty goes to the hot side over one heat wire |
| `generator` | `isothermalFlash`, 363.15 K, 7384.427487 Pa | boils the weak solution: refrigerant vapour + strong solution at equilibrium |
| `solutionValve` | `valve`, P 872.5748611 Pa | the strong solution back to the absorber pressure |
| `condenser` | `phaseChanger`, saturated liquid | |
| `refrigerantValve` | `valve`, P 872.5748611 Pa | |
| `evaporator` | `phaseChanger`, saturated vapour | the cold the machine sells |

**Where each number of the specification comes from** (also in `system/flowsheetDict`): the two pressures are the
saturation pressures of water at 5 and 40 degC from the steamTables operation of `heatPump02_water_vacuum_cycle`
(IAPWS-IF97), typed with their printed digits; the two temperatures themselves, the absorber outlet 313.15 K, the
generator 363.15 K, the weak solution out of the exchanger 343.15 K, the pump efficiency 0.75 and the flow of 1 kg/s
of weak solution are ASSUMED design choices.  The weak concentration w(LiBr) = 0.579 is DERIVED: this package's
absorber equilibrium at (313.15 K, 872.5748611 Pa) is w = 0.578046 (an isothermal flash of a dilute charge, scratch,
x_water = 0.7787080421), taken 0.1 wt % richer so that the absorber outlet is a liquid below its bubble pressure.
**This is not a published machine and nothing here is validated against one**: the checks are internal (the
balances, the second law, the Carnot bound, the formulation's window).

## What to look at

The state of every stream (from the stream table; w = mass fraction of LiBr, page arithmetic from the published
compositions):

| stream | T [K] | P [Pa] | w(LiBr) | flow [kg/s] | vf |
|---|---|---|---|---|---|
| `weakLP` (absorber out) | 313.15<!--golden: stream weakLP T--> | 872.5748611 | 0.579 | 1 | 0 |
| `weakHP` (pump out) | 313.1527<!--golden: stream weakHP T--> | 7384.427487 | 0.579 | 1 | 0 |
| `weakWarm` (exchanger out) | 343.15<!--golden: stream weakWarm T--> | 7384.427487 | 0.579 | 1 | 0 |
| `strongHot` (generator out) | 363.15<!--golden: stream strongHot T--> | 7384.427487 | 0.621446 | 0.931698<!--golden: kpi solutionValve massFlow--> | 0 |
| `strongCool` (exchanger out) | 329.1819<!--golden: stream strongCool T--> | 7384.427487 | 0.621446 | 0.931698 | 0 |
| `strongLP` (valve out) | 322.5861<!--golden: stream strongLP T--> | 872.5748611 | 0.621446 | 0.931698 | 0.0083705<!--golden: kpi solutionValve vf--> |
| `vapourHP` (generator vapour) | 363.15<!--golden: stream vapourHP T--> | 7384.427487 | 0 | 0.068302<!--golden: kpi refrigerantValve massFlow--> | 1 |
| `liquidHP` (condenser out) | 313.1483<!--golden: stream liquidHP T--> | 7384.427487 | 0 | 0.068302 | 0 |
| `twoPhaseLP` (valve out) | 278.1507<!--golden: stream twoPhaseLP T--> | 872.5748611 | 0 | 0.068302 | 0.058858<!--golden: kpi refrigerantValve vf--> |
| `vapourLP` (evaporator out) | 278.1507<!--golden: stream vapourLP T--> | 872.5748611 | 0 | 0.068302 | 1 |

The strong solution flashes a little in its valve (0.84 % of its moles), as it does in a real machine; the vapour
leaving the generator is superheated pure water (363.15 K at the condenser pressure).  The condensing and
evaporating temperatures are the package's water (IAPWS-95) at the two IF97 pressures, 1.7 mK and 0.7 mK from 313.15
and 278.15 K.

The four duties and the pump (kW, positive into the fluid):

* generator **225.83 kW**<!--golden: kpi generator Q_kW-->, condenser **-170.91 kW**<!--golden: kpi condenser Q_kW-->,
  evaporator **160.01 kW**<!--golden: kpi evaporator Q_kW-->, absorber **-214.93 kW**<!--golden: kpi absorber Q_kW-->
* solution pump **5.214 W**<!--golden: kpi solutionPump W_shaft--> (v = 1.99943e-05 m3/mol<!--golden: kpi solutionPump v_molar_liq-->,
  the formulation's own density); the solution heat exchanger moves **59.10 kW**<!--golden: kpi shxCold Q_kW-->
* **COP = 160.008 / 225.832 = 0.7085** (page arithmetic of two engine duties; the pump adds 5 W to 225 832 W and does
  not move the fourth digit).  The Carnot bound of the three temperature levels, heat in at 363.15 K, rejected at
  313.148 K, taken in at 278.151 K: (1 - 313.148/363.15) x 278.151 / (313.148 - 278.151) = **1.094**; the cycle
  runs at 0.65 of it.

**First law of the whole cycle, on the engine's own report** (`reports/balances/globalEnergyBoundary.csv`): the
cycle has no feed and no product, and the sum of every duty and the pump work is -6.2e-05 kW against 889.9 kW of
energy exchanged (7e-08).  The mass law reads NOT_APPLICABLE, reason CLOSED_CYCLE (as `rankine05`); every unit's
balance closes.

**Entropy generated in each unit** (`reports/balances/entropyBalance_byUnit.csv`, W/K, heat at the unit's own
stream temperature, every row HOLDS): solutionPump 0.0167, shxCold 8.213, generator 8.973, shxHot 8.552,
solutionValve 0.2508, condenser 1.533, refrigerantValve 2.092, evaporator 0.0369, absorber 99.02.  Each of the
exchanger's two halves carries the heat at its own stream's temperature; the exchanger AS A PAIR makes
(S_out - S_in) summed over both sides = 180.452 - 170.996 = **9.456 W/K**.  The heat wire between the halves reads
NOT_JUDGED (a mixer publishes no exchange temperatures); judged by hand from the stream table, counter-current: hot
in 363.15 against cold out 343.15 (20.0 K), hot out 329.18 against cold in 313.15 (16.0 K), no crossing.  The absorber
makes three quarters of the cycle's entropy: vapour at 278 K and 0.87 kPa dissolves into a liquid at 313 K.

**The margin to crystallisation** (Properties mode, `runCase <case> props`, the formulation's own door, typed T and w
of this run): the strong solution out of the exchanger (329.181854 K, w 0.6214462) is **24.57 K** above Boryta's
crystallisation line; it is the coldest strong solution of the machine.  The same mode prints the weak solution's
vapour pressure at the absorber outlet, 0.8626 kPa below the evaporator's 0.8726 kPa (the absorber outlet can still
absorb), and the strong solution's at the generator, 7.3854 kPa against 7.3844 kPa (the flash's equilibrium; the
1.3e-04 gap is the formulation's molar mass of LiBr, 86.85 g/mol, against the component record's 86.844 in the
conversion between mass and mole fractions).

## Hand check

The refrigerant flow follows from LiBr being conserved: the weak solution carries 0.579 kg/s of LiBr, the strong
solution carries the same, so m_strong = 0.579 / w_strong and m_refrigerant = 1 - 0.579 / 0.6214462039 =
1 - 0.9316977 = **0.0683023 kg/s**; the engine prints 0.068302<!--golden: kpi refrigerantValve massFlow--> kg/s (the
vapour the generator boils, equal to 1e-10).  A cross-check of the evaporator duty with the IF97 saturation rows
quoted by `heatPump02_water_vacuum_cycle` (h_V(278.15 K) - h_L(313.15 K) = 2 510 071.7 - 167 541.0 = 2 342 530.7 J/kg):
0.0683023 x 2 342 530.7 = 160.0002 kW against the engine's 160.0084 kW, 5.1e-05 apart -- the package's water is
IAPWS-95 at the package's own saturation temperatures, not IF97 at 313.15 and 278.15 K.

## Sensitivities (scratch copies, not shipped; design note `docs/design/libr-water-patek2006.md` Sec. 6.6)

* **Salt datum B_h and B_s** (the NBS anchor moved by +10 kJ/mol: B_h -391942 -> -381942 J/mol, B_s with it): every
  duty, temperature, flow, concentration and entropy generated unchanged to every printed digit; only the stream
  enthalpies move (weak solution -9230.39 -> -9163.72 kW = 24.0 kmol/h of LiBr x 10 kJ/mol).  LiBr is conserved in
  every unit.
* **The formulation's vapour pressure scaled by its own RMS, 2.1 %** (Table 4 of the paper), both ways, with the weak
  concentration re-derived by the same rule: COP 0.70837 and 0.70871 (-0.023 %, +0.026 %), the cooling 160.75 and
  159.29 kW (+0.46 %, -0.45 %); both concentrations move by about 0.2 wt % together.  The pressures do not move: they
  are the specification (pure water).  This is the honest uncertainty of the case from the formulation: in the
  fourth digit of the COP, a half per cent of the capacity.
* **Generator temperature +-5 K** (368.15 / 358.15 K, the charge unchanged): COP 0.7238 / 0.6512, cooling 234.83 /
  78.45 kW, strong solution 64.35 / 59.91 wt %, margin to crystallisation at the exchanger outlet 18.35 / 31.03 K.
  The capacity of the machine lives on the generator temperature; its COP much less.

## What the run does not say

No approach temperatures to external water circuits (the four duties are at the streams' own temperatures), no
pressure drops, no heat losses, no non-condensable gases.  The solution heat exchanger is two units and a wire because
the two-stream `heatExchanger` prices each side by its components' liquid heat capacities, and LiBr has none (the
solution's heat capacity is the formulation's, through the enthalpy); the `phaseChanger` refuses the solution for the
same reason.  Theory Guide `sec:dedicated-flowsheet`, `sec:flash-one-volatile`; design note
`docs/design/libr-water-patek2006.md` Sec. 6.6.
