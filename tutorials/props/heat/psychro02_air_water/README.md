# psychro02_air_water -- the textbook psychrometric chart, dry air and water

The chart of dry air (the case's lumped pseudo-component `air`) and water at
101.325 kPa: saturation and relative-humidity curves, adiabatic-saturation and
wet-bulb lines, and one state point (30 degC, 50 % RH) with its dew point, wet
bulb and enthalpy.  Every number is a row of `expected`.

## Re-record of 2026-12-19 (C745): one quantity, one value

The vapour thermal conductivity of the package moved from `Eucken` to
`modifiedEucken` (`constant/thermoPhysPropDict`, `transport.vapour`).  The
reason is ONE number for ONE air: the dimensionless-groups chapter (C721)
forms the Prandtl and Lewis numbers of the same air with the modified Eucken
model (Pr 0.690, -2.4 % against the reference 0.707; plain Eucken gives +4 %),
so a psychrometric chart on plain Eucken would show a second Lewis number for
the same gas.  Decided by the architect (review point E6 of
`docs/design/c721-dimensionless-groups.md`).

Rows that moved (old -> new, golden rows of `expected`):

| row | before | after |
|---|---|---|
| `Lewis_last` | 0.850543 | 0.907365 |
| `state_wetBulb_C` | 21.7634 | 21.8601 |

Every other row (humidity ratios, dew point, adiabatic-saturation temperature,
enthalpy) is unchanged: they do not read the conductivity.  The wet bulb moves
because the true wet-bulb line uses Le^(2/3).
(Both wet-bulb values are on the water record of 2026-12-19, with the CODATA heat of
vaporisation; on the record before it they were 21.7337 and 21.8299.)

Readers re-recorded from the run, never typed:
`gui/src/ui/methods/chartDecisionRecorded.json` (the four wet bulbs of the
drying decision, `bin/curate/c535_chart_decision.py`).
