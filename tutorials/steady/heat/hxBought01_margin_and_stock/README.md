# hxBought01_margin_and_stock — from the calculated area to the one that is bought

The condenser of a benzene-toluene column must remove 1312 kW with cooling water inside its tubes. A
calculation gives an area; a purchase needs a margin for the uncertainty and a size from a list. The
case declares a margin of 10 % and a stock of four tube lengths and seven shell diameters. Which
exchanger is bought?

The calculated area is 42.3 m²<!--golden: equipment column17/condenser values.A_calculated-->. The one bought has **46.7 m²**<!--golden: equipment column17/condenser values.A_bought-->: 128<!--golden: equipment column17/condenser values.nTubes--> tubes of 6.096 m in a shell of
0.35 m<!--golden: equipment column17/condenser values.shellID_bought-->.

## What to look at

* **Three areas on one sheet.** `design/column17/condenser` lists the calculated, the required (with
  margin) and the bought area. The cost uses the last one.
* **The margin has a reason.** The film of condensing vapor is known to about 10 %, and it is the
  main resistance: 1011<!--golden: equipment column17/condenser values.h_shell--> W/(m² K) outside against 11 470 inside.
* **Stock changes the shape.** The calculation used tubes of 4.877 m. With the four lengths on the
  list, the longest gives the smallest installed area.
* **The shell is rounded up.** The bundle needs 0.334 m<!--golden: equipment column17/condenser values.shellID-->; the next size on the list is 0.35 m.

## The number to check

The margin and the geometry, by hand:

    required   1.10 × 42.27                       = 46.5 m2
    bought     128 tubes × π × 0.01905 × 6.096    = 46.7 m2

The run prints 46.5<!--golden: equipment column17/condenser values.A_margined--> and 46.7<!--golden: equipment column17/condenser values.A_bought--> m².

## What to try

With the margin `area` changed to 0.25 the choice becomes 146 tubes, 53.3 m² and a shell of 0.40 m.
With the margin at 0 it is 112 tubes and 40.9 m², in the same 0.35 m shell as with 10 %.

First case of bought equipment; `line01_pumped_drum` follows (a pipe diameter chosen from a list).
Read by the EduTools chapter "From the calculated to the bought". The stock list is an assumption of
this case and not a supplier's catalogue. The overhead is a mixture with about 95 % benzene, and the
extra resistance of a mixed vapor is not counted.
