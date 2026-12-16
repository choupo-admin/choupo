# stateFunction01_two_paths_ideal_gas -- one entropy change, two heats

```
runCase tutorials/props/thermo/stateFunction01_two_paths_ideal_gas
```

One ideal gas (nitrogen, `fugacityModel idealGas`) in six states, each a
`propertyPoint` that prints the molar enthalpy `H_real` and entropy `S_real`:

| state | T, K | P, bar |
|---|---|---|
| A  | 300 | 1   |
| C1 | 600 | 1   |
| B  | 600 | 5   |
| C2 | 300 | 5   |
| D  | 300 | 0.5 |
| E  | 600 | 0.5 |

The EduTool `thermodynamic-system`, step "State functions and path quantities:
d and δ" (Theory Guide `sec:state-functions`), takes the gas from A to B by two
reversible paths: heat at constant pressure to C1, then compress at constant
temperature (path 1); or compress to C2, then heat (path 2).  The heat of an
isobaric leg is `Δh`, of an isothermal leg `T Δs`: the page's arithmetic on the
engine's numbers.  `ΔS` is one number by both paths and `Q` is two; the cycle
A, C1, B, C2, A returns the entropy and not the heat.  D has twice the volume of
A at the same temperature, and `(s(D) - s(A)) / ln 2` is the gas constant: the
count of arrangements `2^N`.  E is used by problem 4 of the chapter.
