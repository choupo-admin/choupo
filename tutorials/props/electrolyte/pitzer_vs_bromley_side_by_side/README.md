# pitzer_vs_bromley_side_by_side

A state priced by Pitzer-HMW is printed beside Bromley (1973) on the same
speciated state (C698 S5): per pair above 1 % of the ionic strength the
gamma(+-) of each family, the difference in per cent, and the water activity
of each.  Pitzer stays the reference; the table is a reading and moves no
number of the run.

| state | what the run prints |
|---|---|
| CaCl2 1 m, 25 C | the table (Ca-Cl +1.2 %), no temperature sentence |
| CaCl2 1 m, 60 C | the table (+4.0 %) and a sentence: the Ca-Cl Pitzer slopes are fitted for 5-45 C, at 60 C they are extrapolated, Bromley is the only family with a stated T rule (eq. 33, 0-100 C) |
| NaCl 1 m, 60 C | the table (-3.7 %), no sentence: the Na-Cl record carries the Silvester and Pitzer (1977) functions to 300 C |

Rules (one home, `src/thermo/electrolyte/SideBySide.cpp`; `speciate` and
`scalingScan` print that table):

* a WARNING when a pair above 1 % of I differs by more than 25 %;
* opt-in: the operation says `compareWith bromley;` (the case then pins the
  Bromley records it reads); a case that did not ask never reads them;
* nothing is printed when the model is not pitzerHMW, or when a major pair has
  no Bromley value (a case sealed without the Bromley records prints nothing);
* a pair marked `*` has its Bromley B from eq. (14), not a fitted salt.

Run: `runCase tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side`.
