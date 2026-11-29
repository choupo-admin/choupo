# heater02_wet_inlet_off_saturation_refusal -- a wet pure-water inlet that is not on its saturation line

`superheatedSteam` declares pure water at 400 K, 10 bar, `vaporFraction 0.5`.
At 10 bar water's saturation temperature is 453.04 K, so no pure fluid can be
half vapour at 400 K: a pure fluid with 0 < vf < 1 must sit on its saturation
line (|ln K| within the flash's tolerance).  The engine REFUSES the stream by
name instead of pricing a plateau state that does not exist (before the
refusal a 5 kW cooling duty raised T by 53 K).

A stream PRODUCED by a unit, carrying a stale quality off the line, is not
refused: the carried quality is dropped, the stream is resolved at its own
(T, P) and the drop is announced.

Expected: exit non-zero, text `must sit on its saturation line`.
