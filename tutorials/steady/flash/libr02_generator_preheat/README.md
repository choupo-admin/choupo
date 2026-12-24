# libr02 — a LiBr-water generator that boils: an isothermal flash on the dedicated formulation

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
pressure 7.4 kPa and is held at 363.15 K (90 °C), above its bubble
temperature: it **boils**.  Water vapour leaves on `vapour`
(4.578 kmol/h, **82.48 kg/h**, pure water), the strong solution on `liquid`
(**917.52 kg/h at 62.12 wt %**, x_water = 0.74613), V/F = 0.150445, and the
duty is **Q = 78.88 kW** on the elements datum.  The energy report closes it
(100.00 %, residual -6.7e-9 kW), the mass balance closes (100 %), and the
entropy generated with the heat received at 363.15 K is 4.4545 W/K.

**How the flash finds it.**  Water is the only volatile component.  The
flash's usual composition loop (successive substitution x_w <- z_w / (1 +
V (K_w(x) - 1))) repels here: the water activity of LiBr solution falls so
steeply with concentration that its first step asked the package for
84.3 wt %, outside the formulation's window, and the package refused it.
The flash then solves the split as what it is with one volatile: ONE
equation in the liquid composition, the bubble condition K_w x_w = 1 at
363.15 K and 7.4 kPa with a pure water vapour, by a bracket that starts
from the feed and never asks for a state the package does not accept.  The
log says so in one line (`[flash] ... one volatile component (water) ...`,
8 K evaluations, max |d ln f| = 4.6e-10).  The unit holds no chemistry.

**The same state another way** (scratch, measured in C776 S3b, before the
liquid density came from the formulation).  A heater on the pumped weak solution
(1000 kPa, duty 78.78 kW: the generator's 78.88 kW less the 0.098 kW the
liquid already holds at 1000 kPa) gives a liquid at 468.54 K; an
`adiabaticFlash` to 7.4 kPa reaches 363.150004 K and V/F 0.1504451 (the
heater's own tolerance).  Its first trial, at 468.54 K, lies above every
state the package accepts at 7.4 kPa (the equilibrium liquid would pass
Boryta's last measured point, 70.08 wt %); the (P, H) search lowers its
window's top to 381.647 K and solves below it, and says so.  (At
1000 kPa that 468.54 K liquid IS the equilibrium: the solution boils there
only at a higher temperature.)  A `heater` at 7.4 kPa with the generator's
78.88 kW reaches the generator's own state, 363.15 K and V/F 0.150445
(Theory Guide sec:flash-one-volatile-heater); with a duty that would leave
the liquid beyond Boryta's line it refuses, naming the package's window.

**B_h does not act here.**  The salt's enthalpy constant B_h (the NBS
anchor of the record) shifts every LiBr-bearing stream by n_s B_h; LiBr is
conserved, so it cancels.  Measured on a scratch copy of the record with
the anchor row moved by +10 kJ/mol (B_h -391942 -> -381942 J/mol): H of the
feed moved by 18.23 kW, Q stayed 78.87979237 kW, V/F 0.15044509138 and
S_gen 4.454514 W/K, every printed digit.

**Where it stops.**  Above about 381.6 K at 7.4 kPa the liquid in
equilibrium would lie beyond what the formulation accepts (0-75 wt %,
above Boryta's crystallisation line, measured to 70.08 wt %).  The flash
then publishes NOT converged with the package's own sentence (measured at
400 K): never a number, never a crash.

Theory Guide `sec:dedicated-flowsheet`, `sec:flash-one-volatile`; design
note `docs/design/libr-water-patek2006.md` Sec. 6.3-6.4.
