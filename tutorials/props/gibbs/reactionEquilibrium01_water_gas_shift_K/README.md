# `reactionEquilibrium01_water_gas_shift_K` — the equilibrium constant of the shift reaction

The second route of the EduTool **Reaction equilibrium**
(`reaction-equilibrium`). One `reactionGibbs` operation prices
CO + H₂O → CO₂ + H₂ (ideal gases at 1 bar) at seven temperatures, from
600 K to 1000 K, on the formation surface of the catalogue records: ΔH°, ΔS°,
ΔG° and ln K at each.

```bash
runCase .
```

The same reaction is solved the other way in
[`gibbs01_water_gas_shift`](../../../steady/gibbs/gibbs01_water_gas_shift): the
Gibbs reactor minimises the Gibbs energy over the element balances and never
forms K. At 800 K the two routes meet: the quotient of the reactor's
equilibrium mole fractions equals exp(ln K) printed here (golden rows
`shiftK / waterGasShift_T800K_lnK` and `wgs / y_*`; the EduTool shows both
numbers and their ratio).

`constant/` is `gibbs01_water_gas_shift`'s own (the same four species, the same
pins); `constant/reactions` carries the stoichiometry only.
