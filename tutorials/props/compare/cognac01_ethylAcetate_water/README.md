# cognac01_ethylAcetate_water -- COGNAC beside the original UNIFAC

**Status: ONE INDEPENDENT ANCHOR.**  Both models are PREDICTIONS from
structure; the anchor is a measurement neither used as a fit target in this
tree: the boiling point and vapour of the ethyl acetate + water
heteroazeotrope at 760 mm (Merriman 1913), the same anchor as
`predictedPair01_ethylAcetate_water`.

## The question

COGNAC (M. Hoffmann, S. Schmitt, H. Hasse, F. Jirasek, 2026,
arXiv:2610.36440, MIT licence) is a graph neural network that gives every atom
of a molecule its own modified-UNIFAC (Dortmund) size parameters and every pair
of atoms its own interaction parameters.  Read from the case as a table, it is
evaluated by the engine's modified-UNIFAC equations.  How does it place the
two liquids and the heteroazeotrope of ethyl acetate + water, beside the
original UNIFAC of the engine?

## What the case declares

`constant/thermoPhysPropDict`: `gammaGamma`, two named liquid phases,
`activityModel { model COGNAC; }`, ideal-gas vapour; the variant `unifac`
changes only the activity model to the original UNIFAC.  The parameters are
in `constant/parameters/COGNAC/table.dat`, written once by

```
python bin/curate/cognac_table.py --case tutorials/props/compare/cognac01_ethylAcetate_water \
    --structure ethylAcetate='CCOC(C)=O' --structure water=O
```

with a Python that has the COGNAC package and torch (`--cognac <dir>` or
`CHOUPO_COGNAC`).  The run never calls the network.  It says, before anything
else:

```
  [predicted] COGNAC activity coefficients for ethylAcetate (CCOC(C)=O), water (O): the parameters are a PREDICTION, not a fit to measurements of this mixture.  Method: COGNAC: graph neural network, per-atom modified UNIFAC (Dortmund), explicit residual term; weights COGNAC/full_data.pt (sha-256 4dd52e55ffb5c4e6...), package cognac 1.0.0, licence MIT; M. Hoffmann, S. Schmitt, H. Hasse, F. Jirasek, Learning atomic interactions for the thermodynamics of liquid mixtures (2026), arXiv:2610.36440.  Table: .../constant/parameters/COGNAC/table.dat (9 atom groups), evaluated with the modified-UNIFAC (Dortmund) equations of the engine; it reproduces the package's own values at 15 stored points (largest |d ln gamma| 1.1e-15).
```

The 15 points are the `checks` the curation tool stored (ln gamma and h^E of
the package's own evaluator); the engine re-evaluates them at load and refuses
the table above 1e-8.  Without the table, or with a component the table does
not hold, the run stops and names the command that writes it.

## What it gives (343.55 K, 101.325 kPa)

| quantity | COGNAC | original UNIFAC | measured |
|---|---|---|---|
| ester layer, x_ethylAcetate | 0.7527 | 0.7939 | -- |
| water layer, x_ethylAcetate | 0.0167 | 0.0180 | -- |
| bubble pressure of either layer | 99.57 kPa | 99.96 kPa | 101.325 kPa (Merriman: 70.38 C at 760 mm) |
| vapour at the heteroazeotrope, y_ethylAcetate | 0.6854 | 0.6871 | 0.6885 (Merriman: 8.47 % water by mass) |

Both layers of each split give the same bubble pressure (iso-activity: the
split is right).  COGNAC is 1.7 % low in pressure and 0.003 low in the vapour;
the original UNIFAC is 1.3 % and 0.0014 low.  On this one anchor the two
predictions are equal within their known error; one heteroazeotrope does not
rank them.

## Where it stops

One mixture, one temperature, one anchor.  The table belongs to this mixture:
adding a component means writing it again (the network's float32 arithmetic
moves a pair's `a` by ~1e-4 K between mixtures, far inside its error, but a
table is never extended by hand).  `docs/ai/thermo.md` (COGNAC) has the record
and the refusals; `test/cognac_table_check.cpp` proves the engine equals the
package on three mixtures.
