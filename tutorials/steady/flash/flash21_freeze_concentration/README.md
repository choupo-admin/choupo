# flash21 — freeze concentration: ice from a water/ethanol liquor (SLE flash)

**What this witnesses (migration S4b, 2026-08-09):** the flash's
LIQUID+SOLID branch.  A C3 uniform `phases ( … )` declaration — one liquid,
one crystallizing solid (`component water;`), no vapour — dispatches to the
SLE solve, where the ice phase becomes a `SolidCandidate` on THE ONE
solid-equilibrium mechanism (`solidEq::equilibrate`, ruling R1's active-set +
simultaneous damped Newton).  The candidate's `lnSI` is
`ln(x_w · fEff_liq / fEff_solid)` and its `remove` pulls water from the
liquid inventory — the one ledger.

**The acceptance is a closed form, not a golden alone.**  At equilibrium the
K = 1 condition collapses to the freezing-point-depression identity

    gamma_w · x_w = p_ice(T) / p_liq(T) = exp(−dG_fus(T) / (R T))

with dG_fus(T) the ice law of Murphy & Koop 2005 (eqs. 7 and 10; it carries
the liquid/solid heat-capacity term).  At 258.15 K the right side is
0.863992499849; the run publishes the liquor's activity as KPI `a_water` =
0.863992499896 — agreement to 5e-11.  `check_solid_service` arm A10 recomputes the closed
form independently in Python on every suite run.

**The numbers:** feed 90/10 water/ethanol (mol) at 25 °C, 1 atm; the
freezer operates at −15 °C.  Ice forms at `solidFraction` 0.342 mol per mol
of feed — a function of the operating (T, P) alone, not of the feed
temperature; the liquor concentrates to x_ethanol ≈ 0.152, exactly where the
NRTL water activity meets the saturation value.  The liquor and crystal
leave through ONE outlet (`liquor`): its overall material equals the feed
and the `phases {}` block decomposes it; `vent` is the
structurally-required second outlet and carries F = 0 (no vapour phase is
declared).

**The duty (gap closed 2026-08-09 by
`docs/design/tp-stream-energy-coherence.md` slice 1, R-E3/R-E4):**
`h_formation` gained its gas-natural → solid view (Hf − Hvap(298) −
Hfus + ∫cp_solid, from the record's own declared transition data), and the
flash prices every crystallised mole on that solid formation rung — the
SAME leg the balance report reads.  The warm feed makes the duty visible
as physics: Q ≈ −167.4 kW = sensible cooling of 100 kmol/h by 40 K
(≈ −88 kW) + fusion of 47.6 kmol/h of ice (≈ −79 kW).  Cooling is
negative by the sign convention; gate arm A10 asserts the published Q is
finite and negative.

**Honest gaps, stated:**
* Both Antoine fits are extrapolated below 273 K (announced); the
  extrapolation CANCELS in the SLE identity (both phases share the same
  Psat call), so the equilibrium is exact in the model even where Psat is
  not.
* dG_fus is the Murphy & Koop fit, which already holds the heat-capacity
  term (the dHfus relation alone would differ in ln a_w by 0.0139 at
  253.15 K); the NRTL pair (DECHEMA, validity 298–373 K) is used
  below its fitted window (announced).  No number in this case is anchored
  to a measured freezing-point datum — it is a STRUCTURAL witness; a
  published-curve anchor would be a separate validation act.
