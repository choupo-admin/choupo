# libr02 — LiBr-water generator preheat: an isothermal flash on the dedicated formulation

**What this witnesses (C776 S3, 2026-12-23):** a flowsheet package whose
components are exactly `( LiBr water )` answers from the formulation
dedicated to that set (Patek & Klomfar, Int. J. Refrig. 29 (2006) 566),
found by the engine at load.  `constant/thermoPhysPropDict` names only the
general model (Pitzer); the run prints three `[dedicated formulation]`
lines: the citation, the window, and what it answers.  The unit is the
ordinary `isothermalFlash`; it holds no chemistry.

| question the flash asks | answered by |
|---|---|
| does the liquid boil? (water activity) | a_w = p(T, x)/p_s(T), Eq. (1) of the paper; LiBr non-volatile |
| the liquid enthalpy | n_w h_w(T) + n_s [Phi_H(T, m) + B_h], h_w the engine's liquid water |
| the liquid entropy | n_w s_w(T) + n_s [Phi_S(T, m) + B_s] |

**The numbers:** 1000 kg/h of weak solution (570 kg/h LiBr, 57 wt %) at
60 °C enters the generator of a single-effect chiller at the condenser
pressure 7.4 kPa and is held at 351.15 K (78 °C).  The bubble temperature
of this solution at 7.4 kPa lies between 351.15 and 352.15 K (measured:
the flash finds one liquid at 351.15 K and an unstable liquid at
352.15 K), so the outlet is all liquid and the flash's duty is the
solution's sensible heat on the elements datum: **Q = 10.12 kW**.  The
energy report closes it (100.00 %), the mass balance closes (100 %), and
the entropy generated with the heat received at 351.15 K is 0.726 W/K.

**B_h does not act here.**  The salt's enthalpy constant B_h (the NBS
anchor of the record) shifts every LiBr-bearing stream by n_s B_h; LiBr is
conserved, so it cancels.  Measured on a scratch copy of the record with
the anchor row moved by +10 kJ/mol: H of both streams moved by 18.23 kW,
Q stayed 10.1245764849 kW (every printed digit), S_gen 0.7259209 W/K.

**Honest gap, stated:** the generator does not BOIL here.  Above the bubble
temperature the isothermal flash's composition loop (successive
substitution on gamma_w) diverges for this solution: with one volatile,
x_w <- P / (gamma_w(x_w) Psat_w) has a slope steeper than one in x, and
the run stops with "the split exists and was not found".  That is the
flash's next slice, not the package's.  A state outside the formulation's
window (273.16-500 K, 0-75 wt %, above Boryta's crystallisation line) is
refused with a sentence that names the window and the state.

Theory Guide `sec:dedicated-flowsheet`; design note
`docs/design/libr-water-patek2006.md` Sec. 6.3.
