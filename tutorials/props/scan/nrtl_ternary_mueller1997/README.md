# nrtl_ternary_mueller1997

The extended NRTL (ternary term) of Müller & Marquardt, *Ind. Eng. Chem. Res.*
**36** (1997) 5410-5418, Appendix: ethanol (1) / water (2) / cyclohexane (3).

* **Form** (p. 5418, eq. 4): `tau'_ij = (g_ij - g_jj + sum_k x_k dg_ijk) / RT`
  inside the ordinary NRTL `G^E/RT` sum (eq. 1) with `G_ij = exp(-alpha_ij tau'_ij)`.
  Choupo derives `ln gamma` as the exact derivative of `n G^E / RT` (Theory
  Guide, section `sec:nrtl-ternary`).
* **Table 4** (p. 5418), VLE at 333.1 K (Keil et al. 1994), J/mol:
  g12-g22 241.824, g21-g11 4634.91, alpha12 0.34750; g13-g33 3663.26,
  g31-g11 5966.76, alpha13 0.46261; g23-g33 36767.0, g32-g22 14036.3,
  alpha23 0.21159; dg123 5789.98, dg132 2573.26, dg231 17804.3, dg213 -9645.53,
  dg312 -6122.53, dg321 151.907.  Binary parts: set `vle333` of the three
  records in `constant/parameters/NRTL/`; the `dg` are the case's
  `ternaryTerms` (`constant/thermoPhysPropDict`).
* **Table 3** (p. 5418), plain NRTL fitted to LLE at 298.15 K (Moriyoshi et al.
  1991), J/mol: g12-g22 -10618.9, g21-g11 5987.95, alpha12 0.35; g13-g33 3234.23,
  g31-g11 4567.51, alpha13 0.47; g23-g33 14213.9, g32-g22 2023.23, alpha23 0.21:
  set `lle298`, selected by the `lle` operation.
* Both tables were transcribed twice (the PDF text layer and the page image) and
  agree.  `b_ij = (g_ij - g_jj) / R` in kelvin, R = 8.314462618 J/(mol K).
* The paper prints no numeric result of its own model (its Fig. 2, the residue
  curve map, is graphical), so no printed value is reproduced here.  What is
  proven: `test/nrtl_ternary_check.cpp` (analytic ln gamma against the finite
  difference of `n G^E / RT`, Gibbs-Duhem, `dg = 0` equals plain NRTL).
