# libr01_patek_absorption — the working pair of an absorption chiller

`choupoProps` on aqueous lithium bromide, the solution that absorbs water vapour in a
single-effect absorption chiller.  The case declares only what is in the solution,
`components ( LiBr water )`, and a general model (the Pitzer electrolyte package).  It names
no formulation: when the package is built, the engine finds that the exact set {LiBr, water}
has a formulation written for it alone, registered in
`data/standards/parameters/solution/LiBr-water.dat`, and announces it in the log
(`[dedicated formulation]`, with its citation and window).  That formulation is Patek &
Klomfar, Int. J. Refrig. 29 (2006) 566 (kernel `PatekLiBr`, coefficients
`data/standards/parameters/PatekLiBr/LiBr-water.dat`); the crystallisation line is the 30
measured points of Boryta, J. Chem. Eng. Data 15 (1970) 142.  The props operation is
`saltSolutionTables`, which reads the formulation from the package; four runs of it:

* `isosteres`: p, rho, cp, h, s against T at w = 0.50, 0.55, 0.60, 0.65 (mass fraction of
  LiBr), 275 to 450 K in 5 K steps.  A row below the crystallisation line is NOT evaluated:
  130 rows are, 14 are refused (w = 0.60 and 0.65 at low T), and the CSV says `crystallises`
  with the (negative) margin in K.
* `crystallisation`: Boryta's line; for the 19 of his 30 points inside the formulation's
  window (T >= 273.16 K) the vapour pressure there.
* `absorber`: 40 degC, w = 0.60, the strong solution leaving the absorber.
* `generator`: 90 degC, w = 0.65, the solution leaving the generator.

## The lesson

1. A salt solution's vapour pressure is far below that of water at the same temperature.  At
   40 degC and 60 wt % LiBr it is 0.664 kPa; pure water at 5 degC is at 0.87 kPa.  So a
   solution as warm as cooling water still draws vapour from an evaporator at 5 degC: that
   pressure difference IS the chiller.
2. The strong solution is close to solid.  At w = 0.60 the measured crystallisation line is at
   295.74 K; the absorber state is 17.41 K above it.  Cool it by that much, or concentrate it
   further, and the solution crystallises in the heat exchanger.  The run refuses a state
   below the line by name and says how far to heat it.
3. In the generator (90 degC, 65 wt %) the solution's vapour pressure is 5.50 kPa, the
   saturation pressure of pure water near 35 degC: the vapour boiled off condenses against
   cooling water.  Its margin to crystallisation is 46.57 K.

## What to check

* The build lines `[dedicated formulation] {LiBr, water}: PatekLiBr -- ...` name the
  formulation the engine found, its window and the record that registers it.  Add
  `dedicatedFormulation off;` to `constant/thermoPhysPropDict` and the run says the
  formulation is switched off, and every `saltSolutionTables` operation is refused by name;
  remove `LiBr` from `components` and the refusal names `LiBr` as the missing component.

* The run's load line: `the paper's check values: 30 reproduced within one unit of the last
  printed digit; worst p(x = 0.05, T = 450 K) = 835097.4769 against 835097.47 (0.69 of a
  digit)`.  Table 9 of the paper (p. 573) is reproduced at every load; a record or code change
  that moves it is refused there.
* `absorber`: p = 0.664 kPa, rho = 1706.0 kg/m3, cp = 1.885 kJ/(kg K), h = 117.98 kJ/kg,
  s = 0.2224 kJ/(kg K), margin to crystallisation 17.41 K.
* `generator`: p = 5.50 kPa, h = 241.06 kJ/kg, margin 46.57 K.
* The rows of `expected` pin these numbers; they say "unchanged", not "right".  The model's
  own test (`test/libr_patek_check.cpp`) holds Table 9 and the water equations against IAPWS-95.

## Limits

* h and s are on the paper's datum (water: u = s = 0 for the saturated liquid at the triple
  point; solution: h = s = 0 at w = 0.50, 273.15 K), not the engine's element datum.  This
  case is a property bench: the package's own activity and enthalpy are still the general
  model's (Pitzer); the dedicated formulation reaches only the property operation.
* The paper's own water equations for h' and s' exceed its stated deviation from IAPWS-95 in
  places (0.41 kJ/kg at 422 K against 0.33; 0.0015 kJ/(kg K) at 376 K against 0.001); the
  formulation is shipped as printed.  Detail: `docs/design/libr-water-patek2006.md`.
* Window: 273.16 K (or the crystallisation line) to 500 K, 0 to 75 wt %; Boryta's points stop
  at 70.08 wt %, and a state above that is refused.
