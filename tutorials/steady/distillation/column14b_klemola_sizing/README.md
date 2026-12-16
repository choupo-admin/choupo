# column14b_klemola_sizing -- column14 with a sizing pass

A sibling of `column14_klemola_c4_splitter`, which stays the measured
specification, untouched. The separation block is column14's, line for line
(75 stages, feed stage 37, 658.6 kPa, distillate rate, reflux ratio 11.440296,
subcooled reflux at 18.5 degC, Murphree efficiency 1.191 on the full MESH).
**One change is declared:** a `hydraulics` block in design mode on the unit,
and `sizing` and `costing` blocks in `system/postDict`, so the run answers the
question column14 does not ask: what tower would pass this traffic, and what
would it cost.

From the plant (Klemola & Ilme, Ind. Eng. Chem. Res. 35 (1996) 4579, Table 1):
the tray spacing 0.600 m, the outlet weir height 51 mm, the downcomer area
0.86 m2 over a tower area of 6.61 m2 (`downcomerAreaFraction` 0.86/6.61).
The plant's geometry and efficiencies are in
`constant/reference/klemola1996_geometry_efficiency.csv`, with the table or
page each value is read from.

## Three things the case says plainly

1. **A sieve tray stands in for the built valve tray.** The plant has two-pass
   Ballast V-1 valve trays (39 mm valves, 772 per tray); the hydraulics pass
   models sieve trays. Hole diameter, hole-area fraction, orifice coefficient
   and weep constant are the sieve set of `column09_tray_hydraulics`, not the
   plant's.
2. **One pass stands in for the built two.** The plant has side and centre
   downcomers (0.86 m2 each); the pass sizes one downcomer of 13.0 % of the
   tower area, with the weir-length fraction 0.78 of the chord that cuts that
   segment.
3. **The design flood fraction (0.80) is the case's choice, not the plant's.**
   The diameter the run reports is the one that holds the worst tray at 80 %
   of flooding; it is not a prediction of the built 2.9 m, and the plant's
   flood approach is not published.

The condenser, reboiler and drum sides (U, LMTD, design pressure) are the case's
declarations; the paper prints none.
