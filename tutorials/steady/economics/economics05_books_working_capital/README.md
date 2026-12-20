# economics05_books_working_capital

The plant of `economics04_building_royalty_breakeven` (one sized spray dryer
in a 17-room oral-solid-dose block) with ONE block changed: the single
working-capital fraction `workingCapital 0.15;` becomes an itemised
`workingCapital { ... }` block.  Every income-statement row and the fixed
capital are the same as in economics04; the books and the appraisal gain the
four accounts the block names.  It is the first rung above economics04 of the
ladder of "the books of one plant, one change at a time" (item C525); the
second rung is `economics05b_books_with_loan`.

The block declares, in days of the flow each account follows (author-set
teaching round numbers): raw-material stock 30 days, receivables 30 days,
payables 30 days, minimum cash 15 days.  The run prints what the plant holds
and what it owes:

* receivables **526705 EUR**<!--golden: kpi economics WC_receivables-->
  (30 days of sales);
* raw-material stock **97203 EUR**<!--golden: kpi economics WC_rawMaterialStock-->;
* minimum cash **165790 EUR**<!--golden: kpi economics WC_minimumCash-->;
* payables, owed to suppliers and so the FIRST LIABILITY of the books,
  **97203 EUR**<!--golden: kpi economics WC_payables-->.

The working capital is the assets less the payables:
**692495 EUR**<!--golden: kpi economics WC-->, against
**612576 EUR**<!--golden: kpi economics WC_fractionRule--> that the 0.15
fraction of the fixed capital gave in economics04.  The total capital
invested is **4776332 EUR**<!--golden: kpi economics TCI--> (the fixed
capital **4083837 EUR**<!--golden: kpi economics FCI--> and the working
capital).  In the balance sheet of year 0 the assets are
**4873535 EUR**<!--golden: kpi books totalAssets_y0--> against a share capital
of **4776332 EUR**<!--golden: kpi books shareCapitalPaidIn-->: the payables
make up the difference, and the books balance in every year (assets = liabilities +
equity, the `balanceError` row, gated absolutely at 1e-9).

The appraisal moves with the capital and with nothing else: NPV
**6902000 EUR**<!--golden: kpi economics NPV--> at 10 %, IRR
**0.3699**<!--golden: kpi economics IRR-->, discounted payback
**3.20 years**<!--golden: kpi economics paybackYears-->, minimum selling price
of the powder **15.42 EUR/kg**<!--golden: kpi economics breakEven_price_powder-->.

A `sensitivity {}` block holds the seven inputs of the tornado (powder price,
fixed capital over its estimate-class band, stream factor, labour rate, feed
price, discount rate, tax rate); each is moved alone, with no re-solve, and no
end flips the sign of the NPV.  The table is a sensitivity, not an
uncertainty analysis.

Every price, rate, day count and fraction is an author-set teaching
assumption, not a datum.  The closures (assets = liabilities + equity in each
year, the cash tie to the appraisal) are gated in every `bin/runTests` mode.
