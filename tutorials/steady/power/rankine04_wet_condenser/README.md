# rankine04_wet_condenser -- the wet exhaust of a steam turbine, condensed

`rankine03_wet_exhaust`'s condensing turbine (pure water, IAPWS-IF97, 10 MPa /
773.15 K, eta 0.85, 19.72 kW) followed by a condenser: a `phaseChanger` with
`outletState saturatedLiquid`.  The exhaust leaves the turbine **inside the
saturation dome**, quality 0.8735, and the condenser takes it to saturated
liquid at the same pressure.

On the saturation plateau of a pure fluid `(T, P)` does not name a state, so a
unit that flashes its inlet at `(T, P)` gets one side of the plateau and loses
the stream's quality.  The condenser used to do exactly that: it priced the
inlet as dry saturated vapour and declared -43.11 kW against the 37.66 kW the
stream gives up, an energy closure of 87.3 % (equal to the exhaust quality).
Now a pure fluid inside the dome is priced at the vapour fraction the stream
carries (`flashState::declaredInletEnthalpy`, through `pinnedPureQuality`):
the same rule for heater, cooler, heat exchanger and phase changer.

## What the run gives

* condenser duty Q = **-37.66 kW**<!--golden: kpi condenser Q_kW-->, all of it latent (sensible 0)
* the first law of the condenser closes: dH = declared Q, no residual
* condensate: saturated liquid at 318.55 K<!--golden: stream condensate T-->, 0.098 bar

## Hand check (IAPWS-IF97 steam tables)

Q = m (h_exhaust - h_f) = m x h_fg.  The turbine's exhaust has x = 0.8735 and
m = 3.6 kmol/h = 0.018015 kg/s; at Tsat = 318.55 K (45.4 degC) the tables give
h_fg = 2393.5 kJ/kg, so Q = 0.8735 x 0.018015 x 2393.5 = 37.66 kW, the engine's
37.66 kW to 0.03 %.  The old answer, m h_fg = 0.018015 x 2393.5 = 43.12 kW,
is the same condenser fed dry saturated vapour.

Steam-table values are read from the tables, not from the engine.
