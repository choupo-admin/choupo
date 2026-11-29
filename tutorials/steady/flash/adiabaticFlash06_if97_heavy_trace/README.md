# adiabaticFlash06_if97_heavy_trace — IF97 water with a LESS volatile trace, liquid across Psat

The mirror of `adiabaticFlash04_if97_trace_letdown`.  Water on the IAPWS-IF97
fundamental equation carries 1e-4 mole fraction of ethylene glycol, a far less
volatile species.  The feed is a liquid at 372.7537 K and 1.2 bar, let down
adiabatically to 1 bar.  Figures are the case's `expected` rows.

## The hand reasoning

1. Water's own saturation temperature at 1 bar is 372.7559 K (IF97).  With
   x = 0.9999 water in an ideal liquid solution the bubble pressure is
   x Psat(T), so the mixture boils at about
   dT = x_EG R T^2 / dHvap = 1e-4 * 8.314 * 372.76^2 / 40.66e3 = 2.8e-3 K
   ABOVE Tsat, i.e. at 372.7587 K.
2. The liquid is therefore a real liquid for 372.7559 < T < 372.7587 K at
   1 bar, though there Psat_IF97(T) lies above 1 bar by more than the 1e-6
   saturation band: (T, P) alone is a pure-water vapour state.
3. The feed carries 0.26 J/mol more enthalpy than the same liquid at 1 bar
   and 372.7537 K; the liquid at 1 bar absorbs it as sensible heat
   (Cp 76 J/(mol K)): T_out = 372.7573 K, inside the window, V/F = 0.
4. Before the fix the (P, H) search priced the liquid on the vapour branch
   there: the residual jumped by +40669 J/mol (the latent heat) at 372.7573 K
   and the unit "failed to converge".  Now the liquid is priced on its
   saturated side (`pureFluidPhasePressure`, the share x < 1 compared with
   x Psat) and T_out = 372.757267 K, energy residual 6.5e-5 J/mol.

## What to try

Raise the feed temperature to 372.764 K: the outlet then lies above the
mixture's bubble point and vaporises a few ppm of the stream.  The (P, H)
search there stalls: this is a bracketed-Newton stagnation in specifiedFlash
that also hits generic water (its own slice), not a property of the pure-fluid
branch.
