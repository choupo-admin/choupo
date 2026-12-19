# overlay02 — partial overlay reaches the crystalliser duty

A NaCl crystalliser (cloned from crystalliser05) whose case-local
`constant/components/NaCl.dat` declares `overlayOf NaCl;` and recalibrates ONLY
`solidPhases.halite.calorimetric.dissolutionEnthalpy` (3880 -> 5880 J/mol).

The `ThermoPackageBuilder` deep-merges this delta over the standard record, so the
crystalliser duty reflects it: `Q_removed` = 2991.947 W here vs 1736.506 in
crystalliser05. The difference, 1255.44 W, is the crop (0.6277205 mol/s) times
the 2000 J/mol added; the sensible heat, the heat of dilution and the heat
capacities are the same in both. Every other KPI (Ksp_activity, m_sat,
c_sat, crystal_mol, gamma) is byte-identical to crystalliser05 -- logK25, dH, the
dissolution reaction and the crystal block all still come from the standard.

This is the second half of the roadmap Phase A acceptance test: the SINGLE unified
reader applies the overlay at ALL three component-loading sites (SpeciationSolver,
Database, ThermoPackageBuilder), not just the SI path.
