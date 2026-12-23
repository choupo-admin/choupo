# ctrl20_bode_cstr — a Bode diagram measured on a mixing tank

A stirred tank at 330 K holds 0.012 kmol and receives 5×10^-5 kmol/s, so its time constant is 240 s.
The inlet flow of a tracer (component compB) swings as a sine wave of amplitude 2×10^-6 kmol/s while
the total flow stays constant. How much of the swing survives at the outlet, and how late does it
arrive, at four frequencies?

At wτ = 2 the outlet swings by **8.94<!--golden: kpi frequencyResponse out_amplitude_kmol_s *1e7-->×10^-7 kmol/s**, 45 % of the inlet, **63.7° late**. At wτ = 5
only 20 % is left.

## What to look at

* **A tank is a low-pass filter.** In `sweep_results.csv` the amplitude falls steadily with the
  frequency: slow swings go through, fast ones are averaged out.
* **The delay has a ceiling.** The phase goes from −0.465 to −1.384 rad and approaches −π/2 (−90°).
  One well-mixed tank never lags more than that.
* **The start must be forgotten first.** The run discards five periods before it fits the sine wave;
  the first ones still remember the initial state.

## The number to check

A first-order system attenuates by 1/√(1 + (wτ)²) and lags by arctan(wτ). For wτ = 2:

    amplitude = 2×10^-6 / √(1 + 4) = 8.944×10^-7 kmol/s
    phase     = −arctan 2         = −1.107 rad = −63.4°

The run prints 8.944×10^-7 kmol/s and −1.1113 rad<!--golden: kpi frequencyResponse out_phase_rad *-1-->. The extra 0.004 rad is half of the 1 s time step
at this frequency, a sampling effect.

## What to try

With the `range` of `system/outerDict` changed to start at 6.6315×10^-4 Hz and end at 6.6315×10^-3
Hz, the sweep runs from wτ = 1 to 10. The first point gives 1.414×10^-6 kmol/s and −45.1°: the
corner frequency, where the amplitude is 71 % of the inlet and the lag is 45°.

Before it, `ctrl19_freq_response_cstr` (one frequency). Read by the EduTools chapter "Frequency
response (Bode diagram)". The check is against the exact solution of the first-order tank, at all
four frequencies; components compA and compB are not real substances.
