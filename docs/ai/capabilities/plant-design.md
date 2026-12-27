# Capabilities: Plot plan, drawings, equipment list, cost and economics

A section of the capability index ([`docs/ai/capabilities.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities.md), served at
https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities.md), which explains the four answers
(Computes, Balances only, Checks, Missing) and the typed names (`unit:`, `op:`,
`pass:`, `key:`, `pack:` ...).  Look a concept up; do not read end to end.

### Plot plan and site layout (plant layout, equipment spacing, pipe rack, roads)
* Computes: in `system/layoutDict`, the routes and lengths of the pipes over
  a declared `key:pipeRack`, where each pipe lands on its item (a PORT: a
  column's feed at its stage's height on the shell, bottoms at the sump,
  distillate on the reflux drum; an exchanger's tube and shell nozzles; a
  drum's inlet, vapour and liquid; movable with `key:ports`), the plot area,
  the paved road area; the cooling-water, refrigerant and flare-header lines
  the case DECLARES in `key:utilityLines` (a utility is not a stream), routed
  on the same rack above the process pipes, each UNSIZED, carrying the flow of
  the run's own utility allocation where the case names a unit and a utility.
* Checks: overlaps are refused; short separations, ignition sources in a
  hazardous zone or downwind of a release, roads without a gate, items out of
  reach of a road are announced; truck routes walked against a design
  vehicle; a fence derived from the plot.
* THE SERVICE CLEARANCE (`key:serviceClearance` in `system/layoutDict`): for each
  placed shell-and-tube exchanger the clear length at its declared CHANNEL end
  (west/east/north/south, along its axis) must be at least its design sheet's
  `tubeLength` (a fact) plus the case's declared `clearance` (a convention, with
  `source` and `reason`; none is shipped); the nearest blocker among other items,
  the fence and a pipe rack below the exchanger's top is a `serviceClearance`
  finding (`a` the exchanger, `b` the blocker, value the clear length, limit the
  length needed).  A case that declares nothing is ANNOUNCED as not checked.
  Witness `tutorials/plant/ammoniaPEQ_baseCase` (`pack:layout`).
* THE LINE LIST (`key:lineDesign` in `system/layoutDict`): one sized
  specification per ROUTED PROCESS pipe -- service (liquid discharge, liquid
  suction before a pump, gas, steam, two-phase), nominal size and schedule
  from the case's own size table (Perry Table 10-22 in the shipped cases) and
  the wall of ASME B31.3 Eq. 5.8, velocity against the service window
  (Towler and Sinnott s5.6), the sonic fraction and a declared rho v^2
  erosion limit, Darcy-Weisbach drop with the route's bends and the declared
  valves as equivalent lengths plus the static head, and a cost from prices
  the case declares.  Written to `design/lines/<stream>` and
  `reports/lines/lineList.csv`.  Every rule is a declared block with its
  `source` and `reason` (`origin assumed` where no book in the literature
  folder gives it); a two-phase line is listed not sized.
* THE NOZZLE SCHEDULE (`key:nozzleDesign` in `system/layoutDict`, beside
  `lineDesign`): every placed item's equipment sheet gains a `nozzles {}` block --
  one row per line that ends on it (mark, service, stream, line, nominal size =
  the line's or the item's own criterion with a reducer printed, flange class and
  facing from the case's pressure-temperature table per material (Perry Table
  10-42 in the shipped cases), orientation, design P and T) and the manways or
  inspection openings by the case's rule per equipment kind (Towler and Sinnott
  p. 714, p. 1062).  Nothing defaulted; a material with no table is NOT RATED.  A nozzle whose design pressure no class of the table holds at its design temperature
  (C519: the PEQ's feed-effluent exchanger at 166 bar, 760.6 K on SS316) says so in the row's `why`, with the
  table's highest class and its working pressure there, what is left to DECIDE, and, where its OWN stream
  temperature would be covered, that the item-wide design temperature is what denies it; no class is invented.
* Missing: utility-line sizing, the two-phase drop, nozzle entrance and exit
  losses, the pump a line needs, steam and nitrogen lines, structures; no
  spacing or zoning table is shipped (every distance is the case's).
* Witnesses: `tutorials/plant/aceticAcid02_plant`,
  `tutorials/plant/ammoniaPEQ_baseCase` (the utility lines and its 24
  process lines' line list), `tutorials/plant/line01_pumped_drum` (the
  smallest line list, one line worked by hand),
  `tutorials/batch/plant/apalutamide01_tablets` (`pack:layout`).

### Equipment list and tags (equipment register, tag numbers)
* Computes: every sized item gets a plant tag (`P-101A`, `TP-101`, ...;
  declared with `key:tag` or `key:itemTags`, generated otherwise) and one row
  in `reports/equipment/equipmentList.csv` (tag, unit, sector, size, design
  pressure, material, cost); one specification sheet per item under
  `design/`.  The app prints the list from Reports.
* Witness: `tutorials/batch/plant/donepezil01_tablets` (`pack:design-cost`).

### Process flow diagram sheet (PFD, stream table, flowsheet drawing)
* Computes (in the app): Reports -> PFD draws the flowsheet with its stream
  table, equipment tags, utilities legend and title block as a printable
  sheet.  The engine's own table: `key:streamTable` in the `reports` block of
  `system/controlDict` writes `reports/streams/streamTable.csv`.
* Phase colour of a wire (flowsheet canvas, legend, Streams workspace): liquid,
  vapour, V+L, and since C555 L+L (two liquids, pink) and V+L+L (lime), read
  from the solver's published second liquid, never inferred in the GUI.
  Witness: `tutorials/steady/flash/vlle04_two_liquids_decanter`.
* Missing: piping and instrumentation diagrams (P&ID).
* Witness: any case; `tutorials/batch/plant/apalutamide01_tablets`.

### Capital cost (CAPEX, equipment cost, bare-module cost, FCI)
* Computes: `pass:costing` prices every sized item that has a correlation
  (vessels, exchangers, columns, pumps and compressors, dryers ...) by the
  `key:Turton` bare-module method with your CEPCI; the fixed capital follows
  in `pass:economics`.
* Missing: a cost correlation for pharmaceutical machines (granulator,
  press, coating pan, packaging line): they are quotes.
* Witness: `tutorials/batch/plant/donepezil01_tablets` (`pack:design-cost`).

### Quotes (vendor price, installed cost, building cost)
* Computes: `key:quotes` in `pass:costing` enters your price for an item or a
  facility (installed or purchased with your own bare-module factor, scaled
  by a declared exponent if wanted).
* Checks: a quote needs its source; a quote on an item whose sizer refused
  stops the run.
* Witness: `tutorials/batch/plant/donepezil01_tablets`.

### Operating cost (OPEX, cost of manufacture, raw materials, utilities)
* Computes: `pass:economics`: raw materials from the prices you give in
  `constant/economics`, utilities from their records, labour, and the cost of
  manufacture; for a batch plant the year's flows come from the plan
  (`key:streamFactor` `fromBatchPlan`).
* Prices print with their origin (C389): each priced stream and the labour
  rate appear in the run's "Prices and where they came from" table, in
  `reports/economics/prices.csv` and in the GUI Reports view, with the case's
  `provenance { origin "..."; kind published|quote|assumption; }` (labour:
  `labourProvenance { }`).  A stream price with no `origin` is refused by name;
  an absent `kind` prints `undeclared`.  Theory Guide, `par:price-origin`.
* Missing: waste treatment cost (it is zero in the cost of manufacture);
  a raw-material inlet you do not price is left out, so price every inlet.
* Witness: `tutorials/batch/plant/apalutamide01_tablets`.

### Labour (operators per shift, crew)
* Computes: Turton's operators per shift with its particulate-step term
  (`key:particulateSteps`), or a crew you declare by area
  (`key:operatingCrew`), priced by your wage, with the shift cover (default
  4.5, round the clock) a declared judgement (`key:operatorCover`).
* Missing: labour scheduled from the batch plan.
* Witness: `tutorials/batch/plant/donepezil01_tablets`.

### Profitability: NPV, IRR, payback, sensitivity (cash flow, tornado)
* Computes: `pass:economics`: discounted cash flow, NPV, IRR, discounted and
  simple payback, the cash flow table; `key:sensitivity` moves one declared
  input at a time (a tornado, not an uncertainty analysis); optional
  `key:land`, `key:financing`, start-up years.  Every economics run also writes
  the plant's books (`key:books`, nothing to declare): income statement,
  balance sheet and cash-flow statement of the same appraisal, tied by
  identities held every year (assets = liabilities + equity, cash = the
  appraisal's cash flow).
* Also computes, each opt-in and declared with its source: a building cost
  from the GMP interior's room areas priced by grade (`key:buildings`), the
  operating and the NPV break-even capacity and, per priced stream, the
  price at which NPV = 0 (`key:breakEven`), a royalty
  inside a declared patent window (`key:royalty`) and the working capital by
  three methods side by side (`key:workingCapitalMethods`).  Not computed:
  depreciation by asset class (straight line only).
* Witnesses: `tutorials/batch/plant/apalutamide01_tablets` (sensitivity),
  `tutorials/steady/economics/economics04_building_royalty_breakeven`,
  `tutorials/steady/economics/economics01_esterification_dcf`,
  `tutorials/steady/economics/economics03_startup_years`.

### Effluent (wastewater, cleaning effluent, waste)
* Computes: the effluent VOLUME of cleaning a year (`key:effluentFraction` in
  `key:cleaning` of `pass:batchPlan`).  Process effluent streams are ordinary
  outlet streams of the balance.
* Missing: the effluent load (COD, API content), any treatment unit and its
  cost.
* Witness: `tutorials/batch/plant/donepezil01_tablets`.

### A separation whose equipment is not chosen yet (declared removal fraction, black-box separator, regeneration of water)
* Balances only: `unit:declaredSeparator`, one inlet and two named outlets; the
  case writes the fraction of each component that leaves with the second one,
  the unit does the mass balance and the duty that keeps the temperature, and
  the run says that nothing is predicted (Theory `sec:declared-separator`).
  Witness `tutorials/steady/separation/declaredSep01_used_water`; in a network of
  water, `tutorials/steady/optimisation/optim21_water_network_regeneration`.
