# economics05b_books_with_loan

The plant of `economics05_books_working_capital` (the spray dryer with the
working capital itemised) with ONE block added: a bank `financing { ... }`
loan.  It is the second rung of the ladder of "the books of one plant, one
change at a time" (item C525).  The loan is half the fixed capital at 6 % a
year, repaid by a level annuity over operating years 1 to 8 with no grace
period; the owners discount their own cash flow at 12 %.  The terms are
author-set teaching assumptions, not a bank's offer.

What the loan moves:

* the bank pays **2041918 EUR**<!--golden: kpi economics debt_drawn--> of the
  fixed capital, so the owners pay in a share capital of
  **2734413 EUR**<!--golden: kpi books shareCapitalPaidIn--> instead of the
  whole capital;
* the balance sheet gains a liability (the loan balance) and the income
  statement an interest line, so the tax falls and the profit falls by less
  than the interest; the interest paid over the loan's life is
  **588660 EUR**<!--golden: kpi economics debt_interestPaid-->;
* the owners' view separates from the project's: equity NPV
  **6421054 EUR**<!--golden: kpi economics equity_NPV--> at 12 %, equity IRR
  **0.5527**<!--golden: kpi economics equity_IRR-->, equity discounted payback
  **2.16 years**<!--golden: kpi economics equity_paybackYears-->.

What the loan does NOT move is the project: NPV
**6902000 EUR**<!--golden: kpi economics NPV-->, IRR
**0.3699**<!--golden: kpi economics IRR--> and discounted payback
**3.20 years**<!--golden: kpi economics paybackYears--> are those of
economics05_books_working_capital to the last digit, because a project's merit
does not depend on how it is financed.  `reports/economics/financing.csv`
prints the loan year by year (draw, interest, principal, balance, tax, equity
cash flow, discount factor) and the summary above.

The books close in every year: assets = liabilities + equity (the
`balanceError` row, gated absolutely at 1e-9), and the closing cash of year 10
is **16886713 EUR**<!--golden: kpi books closingCash-->.

The `sensitivity {}` block holds the seven inputs of the tornado; with a loan
declared the table gains the owners' NPV beside the project's.

Every price, rate, term and fraction is an author-set teaching assumption, not
a datum.
