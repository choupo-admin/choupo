# ratebased07_feed_products_benzene_toluene: how many meters of packing?

20 kmol/h of equimolar benzene and toluene, liquid at its bubble point, enter
halfway down **5 m of 25 mm metal Pall rings** in a column 0.6 m wide at 1 atm.
The reflux ratio is 2 and half the feed leaves at the top: the separation of
`column01_benzene_toluene`, on a packing instead of stages.  You declare the
height; the purities are the answer.  Nothing in the case says how good a
packing is: no HETP, no efficiency, no number of stages.

The distillate is **0.9743**<!--golden: kpi column x_D_LK--> benzene and the bottoms **0.9743**<!--golden: kpi column x_B_HK--> toluene.
The condenser takes **261.4 kW**<!--golden: kpi column Q_condenser_kW *-1--> and the reboiler gives **264.3 kW**<!--golden: kpi column Q_reboiler_kW-->.

## What to look at

1. **The two sections in the Log tab.**  Above the feed the bed holds
   **6.43**<!--golden: kpi column N_OG_rectifying--> transfer units of **0.389 m**<!--golden: kpi column H_OG_rectifying-->; below it, **7.46**<!--golden: kpi column N_OG_stripping--> of **0.335 m**<!--golden: kpi column H_OG_stripping-->.
   Both sections are 2.5 m of the same rings.  The one below also carries the
   feed's liquid, which wets more of the packing.
2. **HETP is a result.**  The same two sections are worth **5.85**<!--golden: kpi column theoreticalStages_rectifying--> and
   **7.37**<!--golden: kpi column theoreticalStages_stripping--> ideal stages, so a stage takes **0.428 m**<!--golden: kpi column HETP_rectifying--> above the feed and
   **0.339 m**<!--golden: kpi column HETP_stripping--> below it.  One number for the whole column would hide that.
3. **Check it by hand.**  The slope of the equilibrium line over that of the
   operating line, lambda, averages **0.801**<!--golden: kpi column lambda_rectifying--> above the feed.  Then
   HETP = H_OG ln(lambda)/(lambda - 1) = 0.389 x 0.222/0.199 = 0.434 m, against
   the 0.428 m stepped on the curved line.
4. **The vapor changes on the way up.**  28.1 kmol/h leaves the reboiler and
   30.0 reaches the condenser, although the feed brings no vapor: toluene needs
   more heat to boil than benzene, so each mole of it that condenses raises
   more than one of benzene.
5. **Two duties, two routes.**  The reboiler's duty closes the first law of the
   whole column, and is computed again from what crosses the reboiler alone.
   Both give 264.3 kW.

## Does a column of stages agree?

The bed is worth 13.2 ideal stages and the reboiler is one more.  The stages of
`column01`, with this feed, `nStages 14`, `feedStage 7` and `model fullMESH;`,
give 0.9735 in both products and 263.9 kW (run once, 2026-12-26; not pinned).
Two models that share only the equilibrium and the enthalpies meet within
0.001 in purity.

## What to try

- **`refluxRatio 3.0`**: both products reach 0.987, and the reboiler asks for
  351 kW, a third more.
- **The feed at the wrong height**: `height 1.5 m` gives 0.960 and `3.5 m`
  0.958, for the same heat.
- **A cold feed**, 326.45 K in `0/feed`: the reboiler gives 35 kW more, the
  heat the feed lacks, and the purity hardly moves (0.978).
- **Another published law on the same rings**, `model Onda;`: 0.995, because
  its HETP is about two thirds of this one.  Which law is right for this pair
  no case here can say: the difference is the size of what is not known.
- **A narrower column**, `diameter 0.4 m`: the bed floods, and the run stops
  with the vapor velocity it was asked for and the one at which it floods.

Theory Guide: "A rate-based column with a feed and two products"
(`sec:rateBasedProducts`).
