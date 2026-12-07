# vlle10_ll_third_liquid_refusal -- an LL flash refused because a third liquid is favoured

Water / ethanol / benzene, feed 60 / 8 / 32 kmol/h at 298.15 K, 1.01325 bar, `phaseSet LL`, the same three
NRTL pairs as `vlle08_ll_local_minimum_witness`.  **Refused on purpose** (`.expect-refusal`): exit 2.

```bash
runCase tutorials/steady/flash/vlle10_ll_third_liquid_refusal
```

The Gibbs minimisation's first split does not verify (equal-activity residual 4.4e-16, TPD tm -8.361e-03),
the restart finds a two-liquid split with equal activities (6.7e-16) whose liquids are still TPD-unstable
(tm -8.361e-03, trial water 0.00509, ethanol 0.0223, benzene 0.973).  That is below the refusal threshold
-1e-3, so the run says "LL flash did not reach equilibrium ... a third liquid is favoured and phaseSet LL
cannot represent three liquids" instead of publishing it.  At the vlle08 feed (55 / 5 / 40) the same test
gives tm -1.4e-4 and the split is accepted with an announcement.

Found by six trial feeds of this ternary (50/10/40, 45/12/43, 40/15/45, 30/20/50 and 35/10/55 answer at
exit 0 with a verified two-liquid split; 60/8/32 refuses).  No independent three-liquid computation was
run for this feed: the refusal rests on the engine's own tangent-plane test, whose negative tm proves a
further liquid lowers G.  The golden is the refusal text, not numbers.
