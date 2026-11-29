# vlle06_benzene_water_ll_298 -- the mutual solubility of benzene and water

Catalogue pair `benzene-water` (NRTL), regressed by the curation pipeline from measured tie lines
(fit 10.1021/je034033g, 279-398 K; held out 10.1021/je700449z, 299-400 K); `reviewStatus interim`.

```bash
runCase tutorials/steady/flash/vlle06_benzene_water_ll_298
```

At 298.15 K the flash splits a 50/50 feed: benzene in the water-rich liquid 3.81e-4 (measured 4.06e-4
and 4.13e-4), water in the benzene-rich liquid 3.00e-3 (measured 3.2e-3), both about 6 % low.
The pair's first fit, with relative rows on x_benzene, gave 1.1e-4 of water in benzene; this case found it.
