# Run 628 of Yanagi & Sakata (1982): the top pressure derived, the profile worked

Worked table behind the `pressureProfile` of this case (C765 S2y).  Source of
every measured value: Yanagi & Sakata, Ind. Eng. Chem. Process Des. Dev. 21
(1982) 712, Table III p. 716, run 628 (cyclohexane / n-heptane).  Tray 1 is the
lowest tray, so engine stage s is tray 11 - s; the reboiler is stage 11.

| quantity | value | origin |
|---|---|---|
| reboiler liquid | 0.284 mol fraction cyclohexane | input, Table III p. 716 |
| vapour rate | 1.69 kg/s | input, Table III p. 716 |
| vapour density at tray 4 | 1.03 kg/m3 | input, Table III p. 716 |
| tray 4 outlet temperature | 324.35 K | input, Table III p. 716 |
| tray pressure drop | 0.393 kPa per tray | input, Table III p. 716 |
| tower area | 1.131 m2 | input, Table I (1.2 m diameter) |
| F factor on the tower area | 1.47<!--golden: kpi column fFactor_reboilerVapour--> (m/s)(kg/m3)^0.5 | derived: u = vapour rate / (density x area), F = u sqrt(density) |
| x_5 = y_4 at total reflux | 0.819 mol fraction cyclohexane | derived: midway between the measured trays 6 and 4 (Table III) |
| M of the vapour leaving tray 4 | 87.063 kg/kmol | derived from x_5 and the molar masses 84.1595, 100.2020 |
| P_tray4 | 31.904 kPa | derived: rho R T / M, exactly, on the ideal-gas vapour of this package |
| P_top (stage 1) | 29.546 kPa<!--golden: kpi column P_top_bar *100--> | derived: P_tray4 - 6 x 0.393 (tray 4 is stage 7) |
| P_bottom (stage 11) | 33.476 kPa | derived: P_top + 10 x 0.393 |

The paper's 34 kPa is the system's test pressure; Yanagi & Sakata do not say
where it was measured, so it is not read as the top.  The top is derived from a
measured row (the tray-4 density), not tuned to the temperatures it is then
tested on.

## What the profile does to the reboiler

The measured reboiler liquid boils, at its own pressure, at 59.08 C on the
linear profile and at 55.74 C on one pressure, against the measured 60.2 C.
The profile captures the SHAPE (the tray-by-tray spread of the misses), and a
constant offset of 1-2 K remains, set by the unknown top pressure.  The
tray-by-tray table and the arm at the nominal 34 kPa are printed by
`bin/curate/check_yanagi_pressure_profile.py`.

Measured on the real trays: reflux 98.8 %, tray 10 97.4 %, tray 8 93.7 %, tray 5 81.9 %, tray 4 73.2 % (Table III); the ideal trays here separate more.
