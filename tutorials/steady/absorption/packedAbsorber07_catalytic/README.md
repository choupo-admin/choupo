# packedAbsorber07_catalytic -- methyl acetate absorbed into water and hydrolysed on an acid resin in the bed

A 0.6 m, 4 m bed of 50 mm metal Pall rings, adiabatic, carrying 150 kg of dry Amberlyst 15 (an illustrative loading).
Gas: 1 kmol/h methyl acetate, 36 kmol/h N2, 3.5 kmol/h water at 323.15 K, 1.3 bar; liquid: 120 kmol/h water at 323.15 K.
The reaction `methylAcetate + water -> methanol + aceticAcid` acts on the resin (`reaction { locus catalyst; }`), with the
Poepken, Goetze and Gmehling (2000) Table 11 pseudohomogeneous law, ideal liquid, 303-333 K.

## Key result

- Methyl acetate recovered from the gas: 17.0 %; absorbed 0.170 kmol/h, of which 0.0213 kmol/h is hydrolysed (reaction
  extent -5.907e-6 kmol/s, i.e. 12.5 % of the absorbed ester) and 0.149 kmol/h leaves dissolved (x = 1.24e-3).
- Products in the liquid out: methanol x = 1.72e-4, acetic acid x = 1.77e-4 (nearly equal: they form 1:1, methanol also strips a little into the gas).
- The 150 kg of catalyst sum over the 40 cells to the declared mass (relative difference 0).
- Bulk liquid 2.04e-2 m3 (holdup less the film); film share at most 4.6 %, printed, not read by the catalyst law.
- Temperatures: liquid in 323.15 K, out 321.73 K, maximum 323.75 K at 0.6 m; inside the 303-333 K validity of the law.
- Element closures: per cell 1.9e-15, boundary 3.9e-16; the unit's four-stream energy closure 1.2e-10 kW.
- Global first-law residual 0.052 kW on 9805 kW of feed enthalpy.  It is not the reaction (the same residual appears with the
  catalyst mass at 1e-6 kg) and not the unit's own closure; it appears only when methyl acetate is absorbed (zero with the
  ester removed from the gas) and is the difference between the stream-level and the packed section's pricing of the
  dissolved ester, about 1.1 kJ/mol of absorbed ester.  It is inside the 1 kW band of `check_energy_closure`.

## What it shows

The reaction is a source in the liquid row of each cell, nu r m_cat dz/Z, with no extent unknown and no heat-of-reaction
term: the energy rows price on the elements datum, which already holds it (Theory Guide `sec:packedAbsorberReaction`).
Diffusivities: methanol and acetic acid measured (Poling, Prausnitz and O'Connell, 5th ed., Table 11-5); methyl acetate an
announced Wilke-Chang estimate, 9.7e-10 m2/s.  Not a validation: the loading is invented and the law scatters 14.6 %.
