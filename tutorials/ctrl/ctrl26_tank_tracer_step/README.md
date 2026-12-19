# ctrl26_tank_tracer_step -- a tracer step into a well-mixed tank at constant volume

The step twin of the sinusoidal `ctrl19_freq_response_cstr`: the same tank (0.012
kmol held, throughput 5e-5 kmol/s, residence time tau = N/F = 240 s), the same
substitution of tracer for carrier so that the throughput never moves, but the
tracer feed steps from 4e-6 to 6e-6 kmol/s at 300 s (the carrier steps down by
the same amount).

The tracer held follows n(t) = n0 + (n_inf - n0)(1 - exp(-(t - 300)/tau)): from
9.6e-4 kmol towards 1.44e-3 kmol, 63.2 % of the way after one tau (at 540 s) and
99.3 % after five (1500 s).  The anchor is the closed form of the first-order
lag, any process-control text; the EduTool "The tank in time" (`tank-response`)
reads the engine's table against it.

The same lag driven by a sinusoid is one point of the Bode diagram (ctrl19, the
witness of the `bode` tool): amplitude ratio 1/sqrt(2) and phase -45 degrees at
omega tau = 1.
