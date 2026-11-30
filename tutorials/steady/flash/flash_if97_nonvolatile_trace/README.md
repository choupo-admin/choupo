# flash_if97_nonvolatile_trace — IF97 water with a nonvolatile trace, isothermal flash at 1 bar

Water on the IAPWS-IF97 fundamental equation carries 1e-4 mole fraction of
sucrose (`role nonvolatile`).  The feed is a liquid at 372.7537 K and 1.2 bar,
flashed isothermally at 1 bar and 372.762 K.  Figures are the case's `expected`
rows.

## The hand reasoning

1. The equilibrium liquid of a nonvolatile trace sits exactly at P = x Psat(T)
   (ideal Raoult), x = 0.9999, so its pressure is on the lower edge of the
   pure-fluid route's liquid window.
2. Before the fix that edge was a strict inequality: round-off decided the side
   and 4 of 7 temperatures in 372.7595..372.765 K priced the whole liquid as
   vapour, at exit 0 and with no latent heat in the duty.
3. The bound is now inclusive with the saturation band, so every point prices
   the liquid on its saturated side: the duty is the latent heat of the vapour
   made, Q / (F V) = 40670 J/mol at all seven temperatures (hand: dHvap of water
   at 372.76 K, 40.66 kJ/mol).

## What to try

Change T in `system/flowsheetDict` to any value in 372.7595..372.765 K: V/F moves
(0.219 to 0.692) and Q / (F V) stays 40670 J/mol.
