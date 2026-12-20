# olefins04_propane_propene_kij_zero_heldout_laurance1972 -- the k_ij = 0 baseline of olefins03, on the same held-out points

`olefins03_propane_propene_kij_fit_laurance1972` regresses one binary interaction parameter per cubic and scores it on 27 held-out points (110, 130 and 150 degF) of Laurance and Swift (1972), Table IV. A fitted number is worth what it adds to the number that needs no fit. This case scores **k_ij = 0** on the SAME 27 points, in the bubble pressure and in the relative volatility alpha = (y1/x1)/(y2/x2), for SRK and Peng-Robinson. It uses the same data file, the same split and the same residual as olefins03; the only difference is that the parameter cannot move (`min 0; max 0;`), so nothing is regressed and no record is proposed.

## Run it

`runCase tutorials/props/compare/olefins04_propane_propene_kij_zero_heldout_laurance1972`; fast.

## The rows (held-out mean absolute relative deviation, in percent)

| model | what is scored | k_ij = 0 (this case) | k_ij fitted (olefins03) |
|---|---|---|---|
| SRK | bubble pressure | 0.372<!--golden: diag base_srk_P aad_heldout_pct--> | 0.372<!--golden: @props/compare/olefins03_propane_propene_kij_fit_laurance1972 diag kij_srk aad_heldout_pct--> |
| SRK | relative volatility | 1.810<!--golden: diag base_srk_alpha aad_heldout_pct--> | 0.190<!--golden: @props/compare/olefins03_propane_propene_kij_fit_laurance1972 diag kij_srk_alpha aad_heldout_pct--> (fitted on alpha) |
| Peng-Robinson | bubble pressure | 0.762<!--golden: diag base_pr_P aad_heldout_pct--> | 0.266<!--golden: @props/compare/olefins03_propane_propene_kij_fit_laurance1972 diag kij_pr aad_heldout_pct--> |
| Peng-Robinson | relative volatility | 1.793<!--golden: diag base_pr_alpha aad_heldout_pct--> | not a golden row of olefins03 (its gate reads it from the scans) |

Reading it: with k_ij = 0 both cubics reproduce the bubble pressure within 1 % and miss the relative volatility by about 1.8 %. A splitter's tray count goes as 1/ln(alpha), and alpha - 1 is small for propene/propane, so a 1.8 % miss in alpha is a large miss in the tower. A k_ij regressed on the bubble pressure leaves the SRK pressure score where it was (the regression returns k_ij = 0 within its uncertainty) and does not touch alpha; a k_ij regressed on alpha lowers the SRK alpha deviation to the fitted column above. The two columns are the worth of fitting to alpha.

The pressure rows are the golden rows `aad_heldout_pct` of the pressure-weighted operations; the alpha rows are the same key of the alpha-weighted operations (`weights { P 0; alpha 1; }`), equal to `aad_heldout_alpha_rel` times 100. The largest held-out deviations are golden rows too (`bubble_max_heldout`, as fractions): SRK pressure 0.0100<!--golden: diag base_srk_P bubble_max_heldout-->, SRK alpha 0.0423<!--golden: diag base_srk_alpha bubble_max_heldout-->.

## Hypotheses

* Same 63 rows of the paper (each file with a T column), same split (fit 100, 120, 140, 160 degF; held out 110, 130, 150 degF) as olefins03; the held-out rows are the 27 never fitted.
* The residual of the alpha-weighted operations is relative, on alpha recomputed from the engine's y and the printed x.
* The parameter is bounded at [0, 0]; a fit that converges at once is the evaluation. The k_ij is an inline pair announced as "varied by fitParameters" in every run.
* `curation/propylene.dossier` is an evidence record written by the run, as in olefins03; nothing is promoted from it.
