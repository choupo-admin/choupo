# turbine04_fully_condensed_refusal — a turbine that would condense its whole exhaust

The feed of `turbine03_wet_expansion_gammaphi` (ethanol 0.3 / water 0.7 vapour,
460 K, 8 bar, NRTL gamma-phi) with **5 kW** extracted instead of 4.  The
discharge would be 357.87 K, 1.83 bar, below its bubble point: all liquid.

## What the run does

It **refuses by name**: `the real discharge would be fully condensed (subcooled
liquid at ... K, ... bar): a turbine prices a vapour or a vapour-liquid
discharge and does not model a liquid outlet ... Declare a smaller shaft work or
a higher outlet pressure`.  Before 2026-11-28 the dry-discharge screen accepted
only 0 < V/F < 1 and the same state was published as dry vapour at exit 0.

## The lesson

The window between "dry" and "two-phase" is narrow for a wet fluid (turbine03:
4 kW gives V/F 0.9865; 5 kW leaves no vapour).  A liquid exhaust is outside the
expander model; the honest answer is a refusal, not a vapour label.  A compressor
whose discharge would be liquid is refused the same way (it is a pump).

## What to try
Set `W_shaft -4.0 kW` (turbine03's wet expansion) or raise the outlet pressure
by declaring a smaller extraction.
