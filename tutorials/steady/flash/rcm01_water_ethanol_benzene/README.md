# rcm01_water_ethanol_benzene

The residue-curve map of water + ethanol + benzene at 1.01325 bar, a mixture that boils as
two liquids over part of the triangle.  It is a `system/postDict` `ternary` request with no
column; the flowsheet (one three-phase flash) only supplies the solved pass a view needs.

## Run

    choupoSolve tutorials/steady/flash/rcm01_water_ethanol_benzene

The map and its tables are written under `postProcessing/ternary_waterEthanolBenzene/`:
`map` (the figure), `curves`, `grid`, `singular`, `liquids` (one or two liquids per node),
`binodal` (the boiling two-liquid envelope) and `tielines`.

## What the run prints

| point | T / K | x (water / ethanol / benzene) | type |
|---|---|---|---|
| pure water | 373.12 | 1 / 0 / 0 | stable node |
| pure ethanol | 351.45 | 0 / 1 / 0 | stable node |
| pure benzene | 353.25 | 0 / 0 / 1 | stable node |
| azeotrope water / ethanol | 351.29 | 0.1011 / 0.8989 / 0 | saddle |
| azeotrope water / benzene (two liquids) | 342.46 | 0.2988 / 0 / 0.7012 | saddle |
| azeotrope ethanol / benzene | 341.21 | 0 / 0.4552 / 0.5448 | saddle |
| ternary azeotrope (two liquids) | 338.24 | 0.2146 / 0.2340 / 0.5515 | unstable node |

155 of 325 grid nodes boil as two liquids; every one has a stable pair.  At the ternary
azeotrope the liquids are 0.7633 / 0.2179 / 0.0188 and 0.1258 / 0.2366 / 0.6377, the second
0.8607 of the liquid.  All 36 residue curves run from the ternary azeotrope to a pure
component: three distillation regions.

## The pairs, and why not the default ones

NRTL with the catalogue ethanol-water pair and the named set `hotVLE` of benzene-water and
benzene-ethanol (Theory Guide `sec:pairs-benzene-hot`): Choupo's own fit for a boiling liquid
at 1 atm, the choice of `column28_young_benzene_dehydration`.  With the default set `binary`
of the two benzene pairs the same map has 22 nodes that are unstable as one liquid and have no
stable pair of liquids (a third liquid of the model near 339 K), and its ternary azeotrope
sits on a spurious two-liquid lobe at 339.26 K.  The run would say so (a WARNING, the nodes
left out of the field and marked on the map); it is not a map to teach from.

## What it is held to

The ternary azeotrope against Young (1902): 338.00 K, 0.233 / 0.228 / 0.539 as the record of
the `hotVLE` sets cites it.  The sets were fitted to that point, so this is fit consistency,
not an independent anchor.  Nothing else on the map is held to a measurement.  The engine
solves two liquids at most.
