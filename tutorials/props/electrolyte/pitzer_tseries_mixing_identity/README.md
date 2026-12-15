# pitzer_tseries_mixing_identity

The temperature series on the Pitzer MIXING terms (theta, psi, lambda, zeta),
C696 slice S2a-2E.  A mixing record may carry
`temperatureSeries ( { basis <word>; coefficient <c>; [T0 <K>;] } ... );`;
its value is `value + sum c [phi(T) - phi(298.15)]`, exactly `value` at 298.15 K
(the pair records' deviation form, one evaluator).

The case ships four case-local records with ILLUSTRATIVE coefficients (not a fit)
and runs one brine (Na 1.0, K 0.5, Cl 0.9, SO4 0.3, CO2aq 0.1 mol/kg) at 298.15
and 323.15 K.  The parameter dump prints each term's value at T; the hand sums
are in `system/propsDict`.  At 298.15 K the four printed values are bit-equal to
`value`.  A record with a series must declare `provenance.validity.temperature`;
a pole within 5 K of the span refuses by record and term.

`bin/runTests --record` pins the printed rows.  Theory Guide:
`sec:pitzer-mixing-temperature` (the mixing terms) and `sec:pitzer-temperature-forms`.
