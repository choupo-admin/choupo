# hda -- toluene hydrodealkylation, one flat plant with two recycles

Toluene and hydrogen react to benzene and methane at 900 K and 35 bar. A flash
at 320 K separates the gas, which is recycled with a 5 % purge, and a shortcut
column splits the liquid into benzene (top) and toluene (bottom, recycled). The
layout and the choices behind it are in the header of `system/flowsheetDict`.

## The column runs outside its liquid heat-capacity data

The column works at 35 bar, so it is hot: the distillate leaves at 530.5 K and
the toluene recycle at 582.3 K. The measured liquid heat capacities stop well
below that: benzene's equation covers 279-380 K and toluene's 162-500 K
(Zabransky et al., cited in the records). The run extrapolates both and says so
(the `[cp]` lines and the list of advisories). At 582 K the bottoms are also
above benzene's critical temperature, 562 K. Read the column's duties,
-461.4<!--golden: kpi Column Q_condenser_kW--> kW and
2523.4<!--golden: kpi Column Q_reboiler_kW--> kW, as indicative.

## The energy balance, and the step it declares

The plant runs on SRK and the column on an ideal package, so the same streams
have two enthalpies. The difference is written as a step at the column,
-58.16<!--golden: closure Column step_kW--> kW, which is 0.13 % of the energy
the plant exchanges. With the step counted, every unit closes to better than
1e-5 kW. The step is a difference of large terms and even its sign follows the
extrapolated heat capacity of toluene at 582 K: it was +69 kW when the record
held a constant heat capacity.
