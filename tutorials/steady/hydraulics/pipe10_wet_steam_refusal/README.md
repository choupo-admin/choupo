# pipe10_wet_steam_refusal -- a wet pure-water inlet into a single-phase pipe

`wetSteam` is pure water on its saturation line (Tsat of 0.098 bar, 318.5630 K) with
`vaporFraction 0.8735`, the wet exhaust of rankine03_wet_exhaust.  The `pipe`
models single-phase gas or liquid lines and gas-liquid mixtures flashed at the
inlet; on a pure fluid a (T, P) flash returns whichever side of the plateau the
last digits of P fall on, and the gas line would then publish vf = 1 from a
0.87 inlet.  The pipe REFUSES the stream by name (the quality is read through
`flashState::pinnedPureQuality`, the door the heater and exchanger use).

Expected: exit non-zero, text `the inlet is wet steam`.
