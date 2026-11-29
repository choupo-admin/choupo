# heater03_wet_water_1atm_overspecified -- a wet pure stream declared with T, P and a vapour fraction

`superheatedSteam` declares pure water (IF97) at `T 373.15 K`, `P 101325 Pa`
and `vaporFraction 0.5`.  A wet pure stream is fixed by TWO variables: P with
the vapour fraction, or T with the vapour fraction (on the saturation line T
and P are ONE condition, so the quality is the second variable).  This stream
declares three, so it is over-specified, and the engine REFUSES it by name
instead of choosing one of the three to believe.

The refusal prints the saturation temperature at the stream's P from the
package that prices it: Tsat(1.01325 bar) = 373.1243 K (IF97).  100 C
(373.15 K) is not the boiling point of water at 1 atm on ITS-90: it is
99.97 C, so the declared T sits 0.0257 K off the line.  There is no
tolerance and no snapping: the remedy is to keep T, P and `vaporFraction`
but write T = Tsat(P) on the package's own curve (here `T 373.1243 K`, as
the message prints it), or to obtain it from choupoProps `flashSpec` with
pair PVF; the engine does not solve a missing T from `vaporFraction` when it
reads a stream, so T stays in `0/superheatedSteam`.  For a single phase, drop
`vaporFraction`.

A stream PRODUCED by a unit that carries a stale quality off the line is not
refused: the quality is dropped and the drop is announced.  The off-line
variant at 10 bar is `heater02_wet_inlet_off_saturation_refusal`.

Expected: exit 2, text `OVER-SPECIFIED`.
