# pitzer_gamma_hamer_wu — how far a salt solution is from ideal

The mean activity coefficient γ± and the osmotic coefficient φ of six salts of singly charged ions
(NaCl, KCl, KBr, LiCl, HCl, NaOH) are computed in water at 25 °C, up to 6 mol/kg, with the Pitzer
equations. How well do they agree with the evaluated tables of Hamer and Wu (1972)?

For five salts the mean deviation in γ± is **0.11 to 0.65 %**: NaCl 0.11 %<!--golden: diag gamma_nacl gamma_AAD_pct-->, NaOH 0.65 %<!--golden: diag gamma_naoh gamma_AAD_pct-->. LiCl is the
worst, with 2.9 %<!--golden: diag gamma_licl_consistency gamma_AAD_pct-->.

## What to look at

* **γ± falls, then rises.** In `pitzer_nacl.csv` it goes from 0.778 at 0.1 mol/kg to a minimum of
  0.655 near 1.2 mol/kg, and back to 0.991 at 6 mol/kg. Attraction between ions rules the dilute
  side; ion size and hydration rule the concentrated one.
* **The salts part company.** At 3 mol/kg γ± is 0.570<!--golden: diag gamma_kcl gamma_pm_3m--> for KCl and 1.318<!--golden: diag gamma_hcl gamma_pm_3m--> for HCl. The charge is the
  same; the ions are not.
* **Not every agreement is a test.** The LiCl constants were fitted to this very table (and to one
  point at saturation), so that row shows how good a fit is.

## The number to check

The osmotic coefficient gives the activity of water: ln a_w = −φ ν m M_w, with ν = 2 ions per NaCl
and M_w = 0.018015 kg/mol. At m = 1 mol/kg:

    ln a_w = −0.9363 × 2 × 1 × 0.018015 = −0.03374
    a_w    = exp(−0.03374)              = 0.9668

The run prints 0.9668<!--golden: diag gamma_nacl aw_1m-->, with φ = 0.9363<!--golden: diag gamma_nacl phi_1m-->.

## What to try

In the first operation, with `cation` changed from Na to K and the NaCl table kept as the reference,
the mean deviation jumps from 0.11 % to 18 %: that is what the wrong salt looks like beside the
right data.

First case of electrolyte activity; `bromley_gamma_hamer_wu` follows, with a single parameter per
salt. Read by the EduTools chapters "Proof and assumption" and "Salt mixtures: Pitzer mixing
parameters". The table is evaluated data, and the constants of the five salts other than LiCl were
not adjusted to it in this case.
