# acetone02_declared_gas_is_liquid_refusal -- a declared vapour that the package says is entirely liquid

`0/Rin` is the isopropanol/water feed of the Luyben reactor at 389 K and
263 445 Pa, declared `phase gas;`.  At that (T, P) the case's own package says
the mixture is entirely LIQUID (its dew point is above 389 K), so the
declaration names a state the package says does not exist.  A declared single
phase is honoured as a constrained, metastable reading (R-E2) only where the
unpinned equilibrium also admits it (a two-phase answer is announced, not
refused); the entirely-other-phase case is REFUSED by name, with the two
remedies: delete the phase word, or move T or P to the declared side.

The repaired case is `acetone02_luyben_reactor` (feed at the package's own
dew point).

Expected: exit non-zero, text `DECLARED PHASE CONTRADICTED BY T AND P`.
