# anilineDecanter01_ll -- the aniline plant's liquid-liquid separator

The condensed reactor effluent of the aniline plant (item C723) settles at
40 C and 1 atm into two liquids.  Feed (`0/feed`): aniline 134.2, water 268.4,
nitrobenzene 0.0134 kmol/h -- aniline and water in the 1:2 ratio of
C6H5NO2 + 3 H2 -> C6H5NH2 + 2 H2O at 99.99 % conversion.  No hydrogen: the gas
separator is another slice.

## The answer (pinned in `expected`)

| layer | F, kmol/h | x_aniline | x_water |
|---|---|---|---|
| organic (to the dewatering column) | 173.57 | 0.7627 | 0.2372 |
| wasteWater (aqueous) | 229.05 | 0.0080 | 0.9920 |

Aniline lost to the water layer: 1.822 kmol/h, 1.36 % of the feed's aniline
(229.05 x 0.007953), 3.98 % by mass of the water layer -- the reason a plant
strips or extracts this water before discharge.  The organic layer carries
the water the column downstream must remove.  Stability: the tangent-plane
test on the feed finds tm = -0.193 (two liquids), and the equal-activity
Newton closes to 1e-14.

## Thermodynamics

UNIQUAC; the aniline-water pair is the case's own record
`constant/parameters/UNIQUAC/aniline-water.dat`, fitted by the engine to the
evaluated mutual-solubility curve of Goral et al. 2012
(`tutorials/props/compare/aniline01_water_lle`): FIT-CONSISTENCY ONLY, no
independent anchor.  The nitrobenzene pairs are DECLARED ideal
(`approximations` in `constant/thermoPhysPropDict`; ppm level).  The aniline
vapour pressure is an Antoine line fitted above 420.7 K; at 313 K it is
continued and announced -- it does not enter the LL split.

## Balances

Mass and element closures: 100.000 % and 0.0000 % off (gated).  The energy
of the split is OPEN: the run prints `[duty] LL split: duty UNAVAILABLE` --
the liquid enthalpy carries no excess-of-mixing term coherent with the
activity model, so a heat of demixing would be a non-conclusion and is not
published.  OPEN ENERGY ITEM: the excess enthalpy H^E = -R T^2 d(G^E/RT)/dT
of the UNIQUAC pair in the liquid enthalpy (it would give the decanter's
duty at 40 C).

The case is sealed (`constant/propertyManifest`, `bin/choupo-import --pin`).
