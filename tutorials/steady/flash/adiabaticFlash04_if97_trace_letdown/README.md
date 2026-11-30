# adiabaticFlash04_if97_trace_letdown — IF97 water with a trace of methanol

The letdown of `adiabaticFlash03_near_pure_letdown` (450 K, 20 bar to 1 bar,
adiabatic, 1e-5 mole fraction of methanol) with water on the IAPWS-IF97
fundamental equation (`pureFluids { water { method IF97; } }`) and methanol on
the generic chain.  The outlet is the two-phase mixture at **372.7554 K**, with
**14.72 %** vapour, the energy balance closed.  Figures are the case's
`expected` rows.

## The lesson

1. A pure-fluid package prices a phase that is effectively pure in it
   (mole fraction 0.999 or more) on its own equation, and refuses a phase
   between 1e-12 and 0.999 of it by name.  Both phases here are 0.99997 water or more.
2. The trace lowers the mixture's boiling point under the pure fluid's
   saturation temperature (372.7559 K at 1 bar) by 4e-4 K, so the vapour is a
   true vapour at a total pressure that is above water's own saturation
   pressure at that T.  The vapour is priced at its water partial pressure
   (`pureFluidPhasePressure`); at (T, P) it would be priced as liquid and the
   latent heat (40.7 kJ/mol) lost across the band, which is the defect this
   case witnesses (before: "the search did not meet its tolerance").
3. The methanol itself is not priced in either phase (the pure route is the
   water's, announced at run time); 1e-5 of it moves H by less than the
   0.01 J/mol tolerance only through the temperature it sets.

## What to try

Raise the methanol fraction until a phase leaves the 0.999 window of the pure
route and read the refusal: a pure-fluid package must not price a mixture.
