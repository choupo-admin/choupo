# ratebased01_schulz_0p10bar — a packed bed without equilibrium stages

A column of 1.22 m with 2.2 m of gauze packing separates p-xylene from o-xylene at total reflux and 0.10 bar. In
place of stages, the model follows the vapor and the liquid along 100 slices of the bed and computes how fast
each component crosses the interface. How many ideal stages is the bed worth, and how does that change with the
load?

At a vapor load (F-factor) of 1.6 the bed is worth **13.7 stages**<!--golden: kpi column theoreticalStages_bed-->: one per 0.161 m<!--golden: kpi column HETP--> of packing.

## What to look at

* **Load costs separation.** In `sweep_fFactor.csv` the height per stage (HETP) grows from 0.098 m at F = 0.4 to
  0.221 m at F = 3.0: a faster vapor has less time in the bed.
* **Load costs pressure.** Over the same range the pressure drop goes from 0.13 to 5.7 mbar/m. Under vacuum that
  also moves the boiling points.
* **The vapor holds the resistance.** The liquid film carries 19 %<!--golden: kpi column liquidFilmShare_mean *100--> of it on average; the rest is in the vapor.
* **Two temperatures at one height.** Vapor and interface differ by up to 0.40 K<!--golden: kpi column TI_minus_TV_maxAbs-->. An equilibrium stage has a
  single temperature.

## The number to check

At total reflux the Fenske equation counts the stages between the two ends of the bed. With 85.54 % p-xylene at
the top, 23.64 % below the bed and a mean volatility α = 1.2412:

    N    = ln[(0.8554/0.1446) / (0.2364/0.7636)] / ln 1.2412
         = ln(19.11) / 0.2161  = 13.65
    HETP = 2.2 m / 13.65       = 0.161 m

The run prints 13.65<!--golden: kpi column theoreticalStages_bed--> stages and 0.1611 m<!--golden: kpi column HETP-->.

## What to try

With `height` changed to 1.1 m the bed is worth 7.0 stages, about half, and the top holds 58.4 % p-xylene. The
height per stage barely moves (0.157 m): it belongs to the packing and the load, not to the height of the bed.

First case of packed distillation; `packing01_schulz_0p10bar` follows, the same bed by transfer units. Read by
the EduTools chapter "Height of a packed column: transfer units". The bed is the one measured by Schulz et al.
(2018) and nothing is fitted; in the Theory Guide the same correlations give an HETP about 15 % below the
measured one before loading. The size of the corrugation is estimated.
