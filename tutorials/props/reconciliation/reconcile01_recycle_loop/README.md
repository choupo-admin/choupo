# reconcile01_recycle_loop — seven flow meters that do not agree

A recycle loop (mixer, reactor, separator, purge splitter) has a flow meter on each of its seven
streams, and each meter has a known uncertainty. The readings close none of the four balances. What
are the most likely flows, and is one of the meters wrong? The plant and its readings are invented,
so the true flows are known.

With honest meters, the reactor feed read as 146.4 t/h is corrected to **150.56 t/h**<!--golden: diag honest reconciled_F2--> (the true
value is 150), and all the balances close. With meter F3 made to read 15 t/h too high, the tests
**find it**.

## What to look at

* **The correction follows the uncertainty.** A poor meter moves a lot and a good one little: in
  `honest_streams.csv` F2 (±3 t/h) moves by 4.2 t/h, F6 (±0.4 t/h) by 0.07.
* **The test says "something is wrong".** With honest readings the weighted sum of squares is 3.19<!--golden: diag honest objective-->,
  well under the critical 9.49<!--golden: diag honest chi2Critical-->. With the faulty meter it is 26.7<!--golden: diag drifted objective-->.
* **A gross error spreads.** Kept in the calculation, the bad F3 pulls the reactor feed up to 153.4
  t/h<!--golden: diag drifted reconciled_F2-->. Left out, F3 is recovered from the balances: 150.3 t/h<!--golden: diag driftedWithout reconciled_F3-->.

## The number to check

The operation `yesterday` first combines each reading with yesterday's value, each weighted by 1/σ².
For F5, read as 61.6 ± 1.5 t/h, with 59.5 ± 1.2 t/h from the day before:

    weights   1/1.5² = 0.444      1/1.2² = 0.694
    combined  (0.444 × 61.6 + 0.694 × 59.5) / (0.444 + 0.694) = 60.32 t/h
    σ         1/√(0.444 + 0.694)                              = 0.937 t/h

The run prints 60.32<!--golden: csv prior_streams.csv 4:combined--> and 0.937<!--golden: csv prior_streams.csv 4:combinedSigma-->, lines `combined` and `combinedSigma` of `prior_streams.csv`.

## What to try

In the operation `drifted`, with `size` changed from 15 to 6 t/h (two σ), the objective is 7.70,
under the critical value, and no meter is flagged: an error of two σ hides in the noise.

Only case of its family. Read by the EduTools chapter "Data reconciliation, and how Bayes helps".
