/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  plantCostLesson -- the chapter "Capital cost of a plant" (DEV.md 4c C212 A;
  a handbook chapter with a live engine since C535), as DATA.  Pinned by
  tests/plantCost.test.ts.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the fixed capital by four routes, from the engine's own run) and its
  controls come first; one section per quantity or method; worked examples
  where their quantity is defined; problems last.

  SOURCES.  The size correlation, the bare-module and pressure factors and
  the grass-roots form are Turton et al., Analysis, Synthesis and Design of
  Chemical Processes, ch. 7 and its appendix of constants, as the ENGINE
  evaluates them (src/postProcessing/costing/Turton.cpp; the engine's log
  labels the route "Turton Eq. 7.5").  Lang's three factors: H. J. Lang,
  Chem. Eng. 54(10) 117 (1947) and 55(6) 112 (1948).  The fractions of the
  factored estimate: Peters, Timmerhaus and West, ch. 6, whose values this
  chapter does not copy.  The worked examples carry the engine's numbers
  (live: economics03_startup_years through choupoSolve in the browser), never
  a number typed here; the constants of the engine are each held to the line
  they were read at by tests/plantCost.test.ts (ENGINE_SOURCES).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const PLANT_COST_OPENING =
  "The capital needed to build a process plant is the fixed capital \\(F\\), the cost of the plant ready to operate, plus the working capital \\(W\\) that "
  + "keeps it running until the first sale is paid. Before the plant is drawn \\(F\\) is an estimate, made from the purchased cost \\(C_p\\) of the equipment "
  + "by one of three routes: a single multiplier on the purchased cost (Lang, \\(F=K\\sum C_p\\)); a sum of fractions of it (the factored estimate); or "
  + "the bare-module route, in which each item carries its own installed-to-purchased factor and the engine evaluates "
  + "\\(F=1.18\\sum C_{\\mathrm{BM}}+b\\sum C_{\\mathrm{BM},0}\\). The routes answer one question from different inputs and disagree by a factor that "
  + "the chapter measures. The figure below sets the four numbers side by side for the equipment list of one engine run; the sections that follow "
  + "give the size correlation of the purchased cost, the cost index, the bare-module factors, Lang's factor and the quantity it hides, the factored "
  + "estimate, the working capital and the loan, each with the engine's number beside the relation. Every number is the engine's run, the page's "
  + "arithmetic on it, a published figure, or an illustration set by the reader, and is marked as such.";

export const PLANT_COST_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Fixed capital, working capital and the estimate class",
    defines: [
      { id: "capital-cost", name: "Capital cost",
        terms: ["capital cost", "total capital investment"] },
    ],
    body: "The capital cost of a plant, paid once, is its total capital investment \\(C_{\\mathrm{TCI}}\\), the fixed capital \\(F\\) (equipment, its installation, piping, instruments, buildings, site "
      + "development and the engineering that goes with them) plus the working capital \\(W\\) (stocks and credit given, less credit received). \\(F\\) is "
      + "spent during construction and, with the exception of the land, depreciated; \\(W\\) is invested at start-up and recovered at the end of the "
      + "project life. An estimate of \\(F\\) before the plant is designed is classified by how much of the design exists: the less is drawn, the wider the "
      + "band around the number. The engine prints the class the case declares and the band of the standard it cites (AACE International Recommended "
      + "Practice 18R-97): Class 4, the feasibility class, is quoted at the band of the example below. The methods of this chapter belong to the early classes; "
      + "none of them is a quotation.",
    formula: String.raw`C_{\mathrm{TCI}}=F+W`,
    where: [
      { sym: "C_{\\mathrm{TCI}}", means: "total capital investment", unit: "million EUR" },
      { sym: "F", means: "fixed capital: the plant ready to operate", unit: "million EUR" },
      { sym: "W", means: "working capital", unit: "million EUR" },
    ],
    note: "In the engine: the economics pass in src/postProcessing/EconomicsPass.cpp prints F, W and C_TCI (\"FCI\", \"WC\", \"TCI\") in the block \"CAPEX\" of its appraisal.",
    leadsTo: {
      tool: "front-end-loading",
      toolLabel: "Front-end loading and estimate classes",
      stepTitle: "Estimate classes",
      body: "The class of an estimate, its accuracy band and the stage at which it is made.",
    },
  },
  {
    n: 2,
    title: "Purchased cost as a function of size",
    defines: [
      { id: "six-tenths-rule", name: "Six-tenths rule",
        terms: ["six-tenths rule"] },
    ],
    body: "The purchased cost of an item of equipment rises with its size \\(S\\) (area, volume, power) less than proportionally, because the fabrication effort "
      + "and the fixed overheads of a larger item are shared over more capacity. The textbook form is the power law \\(C_2=C_1(S_2/S_1)^n\\), the six-tenths rule "
      + "when \\(n=0.6\\); the exponent differs with the kind of equipment and has to be taken from data for it. The engine does not use one exponent. It evaluates "
      + "the log-quadratic correlation of Turton et al., one set of constants \\(K_1,K_2,K_3\\) per kind of equipment, for the cost at a base date and in carbon steel at "
      + "ambient pressure, and the local exponent \\(n\\) of that curve follows from it by differentiation. The correlation is valid between a smallest and a "
      + "largest size per kind of equipment; outside that range the engine extrapolates and says so in its log.",
    formula: String.raw`\log_{10}C_{p,0}=K_1+K_2\log_{10}S+K_3\left(\log_{10}S\right)^{2}\qquad n=\frac{\mathrm{d}\ln C_{p,0}}{\mathrm{d}\ln S}=K_2+2K_3\log_{10}S`,
    where: [
      { sym: "C_{p,0}", means: "purchased cost at the base date, carbon steel, ambient pressure", unit: "USD of the base year in the engine" },
      { sym: "S", means: "size of the item in the unit its correlation is written in (m², m³ or kW)" },
      { sym: "K_1,K_2,K_3", means: "constants of the correlation for that kind of equipment" },
      { sym: "n", means: "local size exponent of the cost: the percentage rise of cost for one percent rise of size" },
      { sym: "\\ell", means: "common logarithm of the size, the log base 10 of S" },
      { sym: "S_1,S_2", means: "two sizes of the same kind of item" },
      { sym: "C_1,C_2", means: "purchased costs at the two sizes", unit: "EUR" },
    ],
    derivation: [
      { step: "Writing \\(\\ell=\\log_{10}S\\), the correlation is a quadratic in \\(\\ell\\).",
        eq: String.raw`\log_{10}C_{p,0}=K_1+K_2\ell+K_3\ell^{2}` },
      { step: "The ratio of the logarithms of cost and size is the local exponent, because \\(\\mathrm{d}\\log_{10}C=\\mathrm{d}\\ln C/\\ln 10\\) and likewise for \\(S\\).",
        eq: String.raw`n=\frac{\mathrm{d}\log_{10}C_{p,0}}{\mathrm{d}\ell}=K_2+2K_3\ell` },
      { step: "Over a range of sizes in which \\(n\\) is nearly constant the correlation reduces to the power law.",
        eq: String.raw`\frac{C_{p,0}(S_2)}{C_{p,0}(S_1)}\approx\left(\frac{S_2}{S_1}\right)^{n}` },
    ],
    note: "In the engine: src/postProcessing/costing/Turton.cpp evaluates the correlation; the constants it used for each item are written in the item's design sheet (K1, K2, K3, S).",
  },
  {
    n: 3,
    title: "Cost indices",
    body: "A cost is valid at the date of its source. It is brought to another date with a cost index \\(I\\), a number that tracks the price of a fixed basket of "
      + "plant equipment and labor; the Chemical Engineering Plant Cost Index (CEPCI), published monthly by the journal Chemical Engineering, is the one the "
      + "Turton correlation is tied to. The update assumes that the item and the basket changed in price in proportion: it carries an error that grows with "
      + "the interval and that the index does not state. A cost in another currency is converted at an exchange rate \\(\\varphi\\) of its own date. The engine takes both "
      + "numbers from the costing block of the case (the case declares the CEPCI of the cost year, the CEPCI of the base year and the exchange rate; none is "
      + "fetched) and applies them to every item.",
    formula: String.raw`C_p=C_{p,0}\,\frac{I}{I_0}\,\varphi`,
    where: [
      { sym: "C_p", means: "purchased cost at the cost date, in the target currency", unit: "EUR" },
      { sym: "I", means: "cost index at the cost date" },
      { sym: "I_0", means: "cost index at the base date of the correlation" },
      { sym: "\\varphi", means: "exchange rate from the currency of the correlation to the target currency", unit: "EUR per USD" },
    ],
    note: "In the engine: Turton.cpp multiplies the 2001 base cost by cepci/cepci2001 and by usdToEur, all three declared in the case's `costing {}` block; the items' sheets carry them (Cp_2001, cepci, cepci2001, usdToEur).",
  },
  {
    n: 4,
    title: "Bare-module cost and the fixed capital of the engine",
    body: "The purchased cost is the price of the item delivered. The cost of the item in place also contains its installation, piping, instruments, electrical work, "
      + "foundations and engineering, which the bare-module method puts into one factor per item, the bare-module factor \\(F_{\\mathrm{BM}}\\). Turton splits it "
      + "into a part that follows the kind of equipment, \\(B_1\\), and a part that follows its material \\(F_{\\mathrm M}\\) and its design pressure \\(F_{\\mathrm P}\\), "
      + "\\(B_2F_{\\mathrm M}F_{\\mathrm P}\\): a stainless-steel vessel at high pressure costs several times its carbon-steel, ambient-pressure counterpart in "
      + "installed terms. At base conditions (\\(F_{\\mathrm M}=F_{\\mathrm P}=1\\)) the factor is \\(B_1+B_2\\) and the bare-module cost is \\(C_{\\mathrm{BM},0}\\). "
      + "The engine adds a contingency and fee of 18 % to every item (the total-module cost, \\(C_{\\mathrm{TM}}=1.18\\,C_{\\mathrm{BM}}\\)) and, for the site "
      + "development and the auxiliary facilities that the items do not carry, a share \\(b\\) of the bare-module cost at base conditions; the sum is its fixed "
      + "capital. The engine's log labels this route \"Turton Eq. 7.5\", and the form of the second term is that of Turton's grass-roots cost. The base-condition "
      + "sum, not the sum at the actual conditions, carries \\(b\\): the site does not become more costly because a vessel runs at a higher pressure.",
    formula: String.raw`C_{\mathrm{BM}}=C_p\left(B_1+B_2F_{\mathrm M}F_{\mathrm P}\right)\qquad F_{\mathrm e}=a\sum_{k}C_{\mathrm{BM},k}+b\sum_{k}C_{\mathrm{BM},0,k}`,
    where: [
      { sym: "C_{\\mathrm{BM},k}", means: "bare-module cost of item k", unit: "EUR" },
      { sym: "C_{\\mathrm{BM}}", means: "bare-module cost of an item: the item installed", unit: "EUR" },
      { sym: "B_1,B_2", means: "constants of the kind of equipment (equipment part and material-and-pressure part of the factor)" },
      { sym: "F_{\\mathrm M}", means: "material factor of the item (1 for carbon steel)" },
      { sym: "F_{\\mathrm P}", means: "pressure factor of the item (1 at ambient pressure)" },
      { sym: "F_{\\mathrm e}", means: "fixed capital by the engine's route", unit: "EUR" },
      { sym: "a", means: "contingency and fee multiplier on the bare-module cost: 1.18 in the engine" },
      { sym: "C_{\\mathrm{BM},0,k}", means: "bare-module cost of item k at base conditions, C_p (B_1 + B_2)", unit: "EUR" },
      { sym: "b", means: "site factor on the base-condition sum: 0.50 by default in the engine; a case may declare siteFactor" },
    ],
    note: "In the engine: the per-item chain is src/postProcessing/costing/Turton.cpp (C_TM = contingencyAndFee x C_BM, constant in CostingModel.H); the fixed capital and the site factor are in src/postProcessing/EconomicsPass.cpp.",
  },
  {
    n: 5,
    title: "Lang's factor and what it contains",
    body: "Lang proposed that the fixed capital of a process plant is its purchased equipment cost times one number that depends on the kind of process: 3.10 for a plant "
      + "that processes solids, 3.63 for solids with fluids, 4.74 for fluids (H. J. Lang, Chem. Eng. 54(10) 117 (1947), and 55(6) 112 (1948)). It is the quickest estimate "
      + "there is, and it hides every addition inside the one number. The engine prints it as a cross-check line only, with \\(K=3.63\\) unless the case declares langFactor, "
      + "and does not use it in the fixed capital. What the multiplier contains can be read from the bare-module route: dividing \\(F_{\\mathrm e}\\) by \\(\\sum C_p\\) shows that "
      + "the factor of a plant is a cost-weighted mean of its items' bare-module factors, so it is a property of the equipment mix. A list of low-pressure carbon-steel "
      + "equipment lies near Lang's range; a list dominated by high-pressure alloy vessels lies far above it.",
    formula: String.raw`F_{\mathrm L}=K\sum_{k}C_{p,k}\qquad K_{\mathrm e}=\frac{F_{\mathrm e}}{\sum_k C_{p,k}}=a\,\overline{F}_{\mathrm{BM}}+b\,\overline{F}_{\mathrm{BM},0}`,
    where: [
      { sym: "F_{\\mathrm L}", means: "fixed capital by Lang's method", unit: "EUR" },
      { sym: "K", means: "Lang factor for the type of process: 3.10 solids, 3.63 solids with fluids, 4.74 fluids" },
      { sym: "C_{p,k}", means: "purchased cost of item k", unit: "EUR" },
      { sym: "C_{\\mathrm{BM},k}", means: "bare-module cost of item k", unit: "EUR" },
      { sym: "K_{\\mathrm e}", means: "the multiplier the engine's route implies for this equipment list" },
      { sym: "\\overline{F}_{\\mathrm{BM}}", means: "cost-weighted mean bare-module factor, the sum of C_BM over the sum of C_p" },
      { sym: "\\overline{F}_{\\mathrm{BM},0}", means: "the same at base conditions, the sum of C_BM,0 over the sum of C_p" },
    ],
    derivation: [
      { step: "Dividing the engine's fixed capital by the sum of the purchased costs.",
        eq: String.raw`K_{\mathrm e}=\frac{a\sum C_{\mathrm{BM},k}+b\sum C_{\mathrm{BM},0,k}}{\sum C_{p,k}}` },
      { step: "Each sum of bare-module costs is the sum of purchased costs times a mean factor, by the definition of the mean weighted by \\(C_p\\).",
        eq: String.raw`\sum C_{\mathrm{BM},k}=\overline{F}_{\mathrm{BM}}\sum C_{p,k},\qquad \sum C_{\mathrm{BM},0,k}=\overline{F}_{\mathrm{BM},0}\sum C_{p,k}` },
      { step: "Substituting gives the implied multiplier.",
        eq: String.raw`K_{\mathrm e}=a\,\overline{F}_{\mathrm{BM}}+b\,\overline{F}_{\mathrm{BM},0}` },
    ],
    note: "In the engine: the cross-check line \"[Lang cross-check]\" is printed by src/postProcessing/EconomicsPass.cpp and is not fed into the fixed capital.",
  },
  {
    n: 6,
    title: "The factored estimate",
    body: "Opening Lang's multiplier into its parts gives a factored, or percentage, estimate. The direct costs are the equipment plus what it takes to put it to "
      + "work: installation, piping, instrumentation, electrical work, buildings, yard improvements, land, service facilities and insulation, each a fraction "
      + "\\(f_i\\) of the purchased cost. The indirect costs (engineering and supervision, construction expenses, the contractor's fee, the contingency) are "
      + "fractions \\(g_j\\) of the direct cost, the convention of this chapter. Peters, Timmerhaus and West, ch. 6, quote the indirect items as fractions of the "
      + "delivered equipment cost, so a value read there is divided by \\(1+\\sum f_i\\) before it is entered as a fraction of the direct cost. The fractions "
      + "depend on the kind of process and are tabulated there; the chapter prints none of them, and the values in the tables below are illustrations set by "
      + "the reader. Land is part of the sum and is not depreciable.",
    formula: String.raw`D=C_{\mathrm{Be}}\left(1+\sum_{i}f_i\right)\qquad I=D\sum_{j}g_j\qquad F_{\mathrm{f}}=D+I\qquad \sigma=\frac{\max(F_{\mathrm L},F_{\mathrm{f}},F_{\mathrm e})}{\min(F_{\mathrm L},F_{\mathrm{f}},F_{\mathrm e})}`,
    where: [
      { sym: "D", means: "direct costs of the plant", unit: "million EUR" },
      { sym: "C_{\\mathrm{Be}}", means: "purchased cost of the equipment, delivered: the sum of C_p over the list", unit: "million EUR" },
      { sym: "f_i", means: "direct item i (installation, piping, ...) as a fraction of C_Be" },
      { sym: "I", means: "indirect costs", unit: "million EUR" },
      { sym: "g_j", means: "indirect item j (engineering, construction expenses, fee, contingency) as a fraction of the direct cost" },
      { sym: "F_{\\mathrm{f}}", means: "fixed capital by the factored estimate", unit: "million EUR" },
      { sym: "\\sigma", means: "spread of the three routes: the largest fixed capital over the smallest" },
    ],
    note: "The engine evaluates no factored estimate; the arithmetic of this section is the chapter's.",
  },
  {
    n: 7,
    title: "Working capital",
    defines: [
      { id: "working-capital", name: "Working capital", terms: ["working capital"] },
    ],
    body: "The fixed capital builds the plant; the working capital keeps it running before the first sale is paid. Three rules are in use. Itemized: what the plant "
      + "holds and owes, in days: raw-material stock at the purchase price, product stock at the cost to make it, receivables at the sales price, a minimum cash, less the "
      + "payables to suppliers; a day of an annual figure is 1/365 of it. A fraction \\(\\alpha\\) of the annual sales. A fraction \\(\\beta\\) of the fixed capital. They "
      + "answer one question and give different numbers. A book may quote working capital as a share \\(x\\) of the total capital investment, a different base from the "
      + "fixed capital: a share \\(x\\) of the total is \\(x/(1-x)\\) of the fixed. The engine has two models: the fraction of the fixed capital (0.15 unless the case "
      + "declares another) and an itemized build-up declared by a `workingCapital { ... }` block, which takes the product stock from the case's storage tanks.",
    formula: String.raw`W_{\mathrm{i}}=\frac{d_{\mathrm{r}}M+d_{\mathrm{p}}K+d_{\mathrm{s}}S+d_{\mathrm{k}}K-d_{\mathrm{y}}M}{365}\qquad W_{\mathrm{S}}=\alpha\,S\qquad W_{\mathrm{F}}=\beta\,F`,
    where: [
      { sym: "W_{\\mathrm{i}}", means: "itemized working capital", unit: "million EUR" },
      { sym: "d_{\\mathrm{r}}", means: "days of raw-material purchases held in stock", unit: "day" },
      { sym: "M", means: "annual raw-material bill", unit: "million EUR per year" },
      { sym: "d_{\\mathrm{p}}", means: "days of product held in stock, valued at cost", unit: "day" },
      { sym: "K", means: "annual cash {@operating-cost|cost of manufacture}, without {@depreciation|depreciation}", unit: "million EUR per year" },
      { sym: "d_{\\mathrm{s}}", means: "days of sales customers still owe (receivables)", unit: "day" },
      { sym: "S", means: "annual sales at the sales price", unit: "million EUR per year" },
      { sym: "d_{\\mathrm{k}}", means: "days of {@cash-cost|cash cost} held as minimum cash", unit: "day" },
      { sym: "d_{\\mathrm{y}}", means: "days of the raw-material bill still owed to suppliers (payables)", unit: "day" },
      { sym: "W_{\\mathrm{S}}", means: "working capital as a fraction of the sales", unit: "million EUR" },
      { sym: "\\alpha", means: "that fraction of the annual sales" },
      { sym: "W_{\\mathrm{F}}", means: "working capital as a fraction of the fixed capital", unit: "million EUR" },
      { sym: "\\beta", means: "that fraction of the fixed capital" },
      { sym: "F", means: "fixed capital", unit: "million EUR" },
    ],
    note: "In the engine: src/postProcessing/EconomicsPass.cpp (buildWorkingCapital for the itemized model; the fraction model and its default 0.15 in the economics block).",
  },
  {
    n: 8,
    title: "Interest during construction and the loan schedule",
    body: "A share of the fixed capital may be borrowed; the equity is the rest. During construction the lender pays out in installments at the end of each year; the "
      + "interest on what has been drawn is not paid in cash but added to the balance (interest during construction, IDC), so the loan at start-up is larger than the "
      + "sum of the draws. In operation the interest on the opening balance is paid every year; the grace years repay nothing; then the principal is repaid over the term, "
      + "as equal total payments (annuity) or equal principal (linear). The draws follow the capital outlay of each construction year, which the case declares as "
      + "shares of the fixed capital. The loan changes who pays, not what the plant costs: the project's {@net-present-value|net present value} does not depend on it, and the engine "
      + "prints the owners' view beside the project's.",
    formula: String.raw`B_k=B_{k-1}(1+r)+Q_k\qquad A=P\,\frac{r}{1-(1+r)^{-n}}\qquad Y_t=r\,B_{t-1}`,
    where: [
      { sym: "B_k", means: "loan balance at the end of construction year k", unit: "million EUR" },
      { sym: "B_{k-1}", means: "loan balance at the end of the previous construction year", unit: "million EUR" },
      { sym: "r", means: "annual interest rate on the balance" },
      { sym: "Q_k", means: "amount drawn at the end of construction year k: the debt share of the capital outlay of that year", unit: "million EUR" },
      { sym: "A", means: "constant yearly payment of an annuity (interest plus principal)", unit: "million EUR per year" },
      { sym: "P", means: "balance at start-up: draws plus capitalized interest", unit: "million EUR" },
      { sym: "n", means: "repayment years, after the grace years" },
      { sym: "Y_t", means: "interest paid in operating year t", unit: "million EUR per year" },
      { sym: "B_{t-1}", means: "balance at the start of operating year t", unit: "million EUR" },
      { sym: "t", means: "index of the year of repayment, 1 to n" },
    ],
    derivation: [
      { step: "The balance after year \\(k\\) is the previous balance with one year of interest added, plus the draw made at the end of the year.",
        eq: String.raw`B_k=B_{k-1}+rB_{k-1}+Q_k` },
      { step: "An annuity repays \\(P\\) in \\(n\\) equal payments \\(A\\) at the end of the years: the present value of the payments at rate \\(r\\) equals \\(P\\).",
        eq: String.raw`P=A\sum_{t=1}^{n}(1+r)^{-t}=A\,\frac{1-(1+r)^{-n}}{r}` },
      { step: "Solving for the payment gives the annuity of the formula.",
        eq: String.raw`A=P\,\frac{r}{1-(1+r)^{-n}}` },
    ],
    note: "In the engine: the loan and the equity {@cash-flow|cash flow} are written to reports/economics/financing.csv by src/postProcessing/EconomicsPass.cpp when the case declares `financing {}`.",
  },
];

export const PLANT_COST_QUIZ: readonly QuizQuestion[] = [
  {
    id: "lang-hides",
    q: "A plant that processes only solids has a purchased equipment cost of 3.0 million EUR. What fixed capital does Lang's solids factor give?",
    options: [
      "3.63 million EUR",
      "14.2 million EUR",
      "9.3 million EUR",
      "12.7 million EUR",
    ],
    correct: 2,
    feedback: "F = K C_Be = 3.10 x 3.0 = 9.3 million EUR. The multiplier is the sum of all the additions of a typical plant of that kind in one number: it does not "
      + "say which additions a given plant has more or less of.",
    steps: [5],
  },
  {
    id: "factor-base",
    q: "A book quotes an indirect item as 0.20 of the delivered equipment cost. The direct fractions in use sum to 1.70, and the indirect items are entered as fractions of the direct cost. What value is entered?",
    options: [
      "0.20, unchanged",
      "0.34",
      "0.12",
      "0.074",
    ],
    correct: 3,
    feedback: "The direct cost is C_Be (1 + 1.70) = 2.70 C_Be. An item of 0.20 C_Be is 0.20/2.70 = 0.074 of the direct cost. Entered unchanged, the item would be "
      + "overstated by the factor 2.70.",
    steps: [6],
  },
  {
    id: "spread-lesson",
    q: "Three routes give 9, 11 and 15 million EUR for one equipment list. What is the spread, and what is reported?",
    options: [
      "1.2; the middle value, 11 million EUR",
      "1.7; the three values with their methods, the spread being the dispersion between estimates, not an error band",
      "1.7; the average, 11.7 million EUR, to three significant figures",
      "6; the largest value, the safe side",
    ],
    correct: 1,
    feedback: "The spread is 15/9 = 1.67. The routes are different methods with different inputs, built for different stages, so their disagreement is information "
      + "on the stage of the estimate; picking one, or averaging, hides it.",
    steps: [6],
  },
  {
    id: "receivables-price",
    q: "Annual sales are 30 million EUR and customers pay in 45 days on average. What are the receivables, and at what price are they valued?",
    options: [
      "3.7 million EUR, at the cost of manufacture",
      "2.5 million EUR, at the sales price",
      "3.7 million EUR, at the sales price",
      "30 million EUR, at the raw-material price",
    ],
    correct: 2,
    feedback: "The customer owes the sales price of what was delivered: 30 x 45/365 = 3.70 million EUR. Product still in stock, not yet sold, is valued at cost.",
    steps: [7],
  },
  {
    id: "idc",
    q: "A two-year construction draws 10 million EUR at the end of each year at 6 %. What is the loan at start-up?",
    options: [
      "20.6 million EUR",
      "20.0 million EUR, the sum of the draws",
      "21.2 million EUR",
      "19.4 million EUR",
    ],
    correct: 0,
    feedback: "The first draw is outstanding during the second year: its interest, 0.06 x 10 = 0.6 million EUR, is added to the balance and not paid in cash. "
      + "B_2 = 10 x 1.06 + 10 = 20.6. The interest on the second draw starts in the first operating year.",
    steps: [8],
  },
  {
    id: "size-exponent",
    q: "An exchanger of 400 m² costs 0.20 million EUR. At the exponent of the six-tenths rule, what does an exchanger of 800 m² of the same kind cost?",
    options: [
      "0.40 million EUR",
      "0.12 million EUR",
      "0.26 million EUR",
      "0.30 million EUR",
    ],
    correct: 3,
    feedback: "C_2 = 0.20 x (800/400)^0.6 = 0.20 x 1.516 = 0.30 million EUR. A cost proportional to size (0.40) would ignore the economy of scale.",
    steps: [2],
  },
  {
    id: "implied-lang",
    q: "An equipment list has a cost-weighted mean bare-module factor of 4.0 and, at base conditions, 2.5. With a = 1.18 and b = 0.50, what multiplier on the purchased cost does the engine's route imply?",
    options: [
      "4.7",
      "6.0",
      "3.63",
      "8.2",
    ],
    correct: 1,
    feedback: "K_e = 1.18 x 4.0 + 0.50 x 2.5 = 4.72 + 1.25 = 5.97, about 6.0. Lang's 3.63 would apply to a list of lower mean factors.",
    steps: [5],
  },
];

export const PLANT_COST_LIMITS: readonly LessonLimit[] = [
  {
    id: "estimate-class",
    title: "Spread between the early routes",
    body: "The routes of this chapter belong to the early {@estimate-class|classes of estimate}. The spread between them is a measure of the disagreement of methods, "
      + "not a confidence interval; a risk analysis of the project is another calculation. A factor stands in for the quotation of a vendor until "
      + "one exists, and the first price replaces the factor.",
  },
  {
    id: "engine-list",
    title: "The engine's equipment list",
    body: "The list of the live example is the sized and costed part of one case: the items the case sizes (two compressors, two exchangers, a converter and two "
      + "drums). Equipment the case leaves unsized is outside the list and outside the fixed capital, as the case's own header says. The engine's fixed capital is "
      + "that of this battery limit, not of a whole plant.",
  },
  {
    id: "items-at-conditions",
    title: "Material and pressure factors of the page's lists",
    body: "The three invented lists and the list read from a published paper carry bare-module factors at base conditions (the published list carries a factor of 1.0, "
      + "because the paper gives costs only). Only the live list carries the engine's material and pressure factors, read from its design sheets.",
  },
  {
    id: "typical-ranges",
    title: "Typical ranges of the fractions",
    body: "A range quoted from memory and not checked against its book would be a source the chapter does not have. Each fraction, each day count and each share is "
      + "read from the book cited or from another source, and is declared with it. The values the controls start from are illustrations.",
  },
  {
    id: "cost-date-and-place",
    title: "Date, currency and location of a cost",
    body: "The cost index and the exchange rate are declared by the case; the chapter takes them as given. A cost from an old table is brought to the year of the "
      + "plant by an index and to its place by a location factor, and the chapter evaluates only the index. The error of the update grows with the interval.",
  },
  {
    id: "working-capital-model",
    title: "Working capital of the live case",
    body: "The live case declares the fraction model (0.15 of the fixed capital). The itemized model of the engine, which reads the case's storage tanks, runs in the "
      + "cases that declare it; the itemized arithmetic of this chapter replaces the tanks by days and uses the annual flows of the live case with illustrative day counts.",
  },
];
