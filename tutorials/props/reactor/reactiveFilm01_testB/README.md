# reactiveFilm01_testB

The linear reactive liquid film in closed form (props operation `reactiveFilm`).
A solute diffuses through a liquid film of thickness delta = D/kL and reacts
there at pseudo-first-order rate k' C; a gas film (kG, mc) is in series.

With Ha = sqrt(k' D)/kL, a = Ha coth Ha, b = Ha/sinh Ha:

    CI = (kG CG + kL b Cb) / (kG mc + kL a)
    J0 = kL (a CI - b Cb),  J_delta = kL (b CI - a Cb),  J0 - J_delta = kL (a - b)(CI + Cb)

Test B (D 2e-9, kL 2e-4, kG 1e-2, k' 80, mc 0.02, CG 0.1, Cb 1.0) gives
Ha = 2, a = 2.07462944146, b = 0.551441129544, CI = 1.80556429165,
J0 = 6.38887141670e-4, J_delta = -2.15793405801e-4, consumed = 8.54680547471e-4,
and the gas-side flux kG (CG - mc CI) equals J0.

Ops `limits` (k' = 0: both fluxes kL (CI - Cb)) and `zeroBulk` (Cb = 0:
E = Ha / tanh Ha) pin the limits; `continuity yes` prints the jumps of the
series (Ha < 1e-3) and large-Ha (Ha > 20) branches against the direct forms.
kL = 0 is refused by name (see reactiveFilm02_noLiquidFilm_refused).

What the golden pins is what the run prints.  The numbers are identities of the
closed form, checked against an independent Python evaluation.  The inputs are
declared bench knobs, not properties of any liquid.
