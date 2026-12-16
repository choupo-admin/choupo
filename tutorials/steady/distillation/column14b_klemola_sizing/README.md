# column14b_klemola_sizing -- column14 with a sizing pass

A sibling of `column14_klemola_c4_splitter`, which stays the measured
specification, untouched. The separation block is column14's, line for line
(75 stages, feed stage 37, 658.6 kPa, distillate rate, reflux ratio 11.440296,
subcooled reflux at 18.5 degC, Murphree efficiency 1.191 on the full MESH).
**One change is declared:** a `hydraulics` block that RATES the plant's own
tray at the built 2.9 m, and `sizing` and `costing` blocks in
`system/postDict`, so the run answers the question column14 does not ask: how
close to flood is the built column, and what would it cost.

From the plant (Klemola & Ilme, Ind. Eng. Chem. Res. 35 (1996) 4579, Table 1),
every geometry number of the hydraulics block: two-pass Ballast V-1 valve
tray, diameter 2.900 m, active area 4.9 m2, flow path 0.967 m per pass, side
weir 1.859 m, centre weir 2.885 m, downcomers 0.86 m2 (sum of the two sides)
and 0.86 m2 (centre), tray spacing 0.600 m, outlet weir 51 mm, 772 valves of
39 mm, deck 2 mm. The plant's geometry and efficiencies are in
`constant/reference/klemola1996_geometry_efficiency.csv`, with the table or
page each value is read from.

## Declared values that are NOT the plant's

The paper does not publish these; they are the case's declared choices (the
same three as `column38_klemola_computed_efficiency`):

1. **Valve thickness 1.88 mm** (14 gauge): the dry head scales with it.
2. **Three-leg valve, carbon steel** (R_vw of Perry Table 14-11, density of
   carbon steel). The valve orifice is the engine's assumed sharp.
3. **Klein's aeration factor 0.6**, the upper curve of Perry Fig. 14-38b.
   The weep point is NOT checked (the engine has no valve weep correlation);
   the run reports only how many trays sit below the closed balance point.

A two-pass tray is RATED at a declared diameter; DESIGN of a two-pass tray is
not implemented, so no flood fraction is chosen here. The comparison with the
plant is the flood approach the engine computes at the built diameter. The
plant's own flood approach is not published.

The condenser, reboiler and drum sides (U, LMTD, design pressure) are the case's
declarations; the paper prints none.
