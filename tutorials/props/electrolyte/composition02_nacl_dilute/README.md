# composition02_nacl_dilute -- a dilute salt, speciated with the pH solved

The same analysis input as `composition01_nacl`, `composition { NaCl 0.05
mol/kg; }`, at a concentration where the engine's default activity model
(Davies) is inside its stated range.  `composition01_nacl` is at 2.0 mol/kg,
where the log says Davies is beyond its ~0.5 mol/kg trust range and the
result is indicative; this one raises nothing on the advisory log.

The golden: the solved pH is **7.003**<!--golden: diag naclDilute pH-->, the ionic strength **0.0500 mol/kg**<!--golden: diag naclDilute I-->, the water activity **0.99820**<!--golden: diag naclDilute aw-->, and the single-ion activity coefficient of Na+ and Cl- **0.8212**<!--golden: diag naclDilute gamma_Na-->.

## What it teaches

1. **Unknowns, equations, closure.**  The log states the system: "2 master
   total(s) + pH SOLVED (H+ joins the unknowns; electroneutrality sum z_i m_i
   = 0 closes the system)".  Na and Cl totals are given (0.05 mol/kg each);
   H+ is the one extra unknown and charge balance is the one extra equation.
2. **The balance closes, and says how well.**  The charge residual is
   -4.7e-15 (a rounding error): "electroneutrality IMPOSED -- this is the
   residual of the row".
3. **Activities are not molalities.**  gamma = 0.8212 at I = 0.05 mol/kg
   (Davies), so the activity of Na+ is 0.0411, not 0.05.
4. **pH 7.003, not 7.000.**  H+ and OH- carry the same activity coefficient
   here, so it cannot move the pH.  The offset is the neutral species HCl(aq),
   which takes 1.4e-9 mol/kg of the chloride out of the charge balance:
   m(OH-) - m(H+) = m(HCl(aq)), so the activity of H+ is a little below that
   of OH- and pH = -log10 a(H+) a little above 7.  The molalities of all five
   species are published (`diagSpecies`).

## Hypotheses

* 298.15 K, Davies with the charge-symmetric single-ion convention; pH scale
  = free H+ activity.
* Five species (Na+, Cl-, H+, OH-, HCl(aq)); halite is only a saturation
  index (-4.34), no solid is formed.
