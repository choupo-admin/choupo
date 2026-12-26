# column47_decanter_subcooler -- a condenser made of two exchangers

<!-- tutorials-guide: card -->

Wet ethyl acetate (90 kmol/h with 10 kmol/h of water) is dried in a column of
10 stages at 1 atm.  The dry ester leaves at the bottom.

## The idea

Ethyl acetate and water boil together at 71 C, below either of them alone.
When that vapor is condensed and cooled it forms two layers.  The ester layer
goes back to the column and the water layer leaves.

A decanter at 25 C needs cold liquid.  The overhead must first condense and
then cool by 45 K.  Cooling water arrives at 25 C, so it cannot bring anything
to 25 C.  Two exchangers in series share the work:

    condenser { zones ( { name condense; to saturatedLiquid; utility coolingWater; ... }
                        { name subcool;  to outlet;          utility chilledWater; ... } ); }

Nobody types a duty.  The run takes the condenser duty of the column,
**-849.69**<!--golden: kpi column47 Q_condenser_kW--> kW, and splits it by enthalpy.

## By hand and by the run

| | condenser | subcooler |
|---|---|---|
| duty, kW | 718.0 | 131.7 |
| process side, K | 344.55 to 343.55 | 343.55 to 298.15 |
| utility, K | 298.15 to 308.15 | 280.15 to 285.15 |
| log-mean difference by hand, K | (45.40 - 36.40) / ln(45.40/36.40) = 40.7 | (58.40 - 18.00) / ln(58.40/18.00) = 34.3 |
| the same in the run, K | 40.73 | 34.33 |
| bill by hand, EUR/h | 718.0 x 0.0036 x 0.4 = 1.034 | 131.7 x 0.0036 x 4 = 1.896 |
| the same in the run, EUR/h | 1.034 | 1.896 |

One exchanger on chilled water would do the whole duty at
849.7 x 0.0036 x 4 = 12.24 EUR/h, four times the 2.93 EUR/h of the pair.  Only
15 % of the duty needs the expensive cold.

## What to do

1. Replace the `zones` by one block with `utility chilledWater;` (keep the
   `design` of the first zone).  The bill becomes 12.24 EUR/h.  Do not compare
   its area: that design takes the whole duty as condensation at one film.
2. Set `utility coolingWater;` in the second zone and read the message.
3. Raise the decanter temperature `T` to 313.15 K.  Which utility can finish
   the cooling now?

## Limits

- The liquid is UNIFAC, an estimate from groups.  It puts 6.2 mass % of the
  ester in the water layer at 25 C.  No measurement is checked in this case.
- The condensate is two liquids for part of its way.  Its film is computed as
  one liquid with mixed properties.
- The reboiler has a declared U and LMTD.  The decanter vessel is not sized.
- The subcooler (6.1 m2) is below the smallest size of the cost correlation,
  10 m2, and the run says so.
