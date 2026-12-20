# column14b_klemola_sizing -- column14 with a sizing pass

A sibling of `column14_klemola_c4_splitter`, which stays the measured
specification, untouched. The separation block is column14's, line for line
(75 stages, feed stage 37, 658.6 kPa, distillate rate, reflux ratio 11.440296,
subcooled reflux at 18.5 degC, Murphree efficiency 1.191 on the full MESH).
**One change is declared:** a `hydraulics` block that RATES the plant's own
tray at the built 2.9 m, and `sizing` and `costing` blocks in
`system/postDict`, so the run answers the question column14 does not ask: how
close to flood is the built column, and what would it cost.

From the plant (Klemola & Ilme, Ind. Eng. Chem. Res. 35 (1996) 4579, Table 1),
every geometry number of the hydraulics block: two-pass Ballast V-1 valve
tray, diameter 2.900 m, active area 4.9 m2, flow path 0.967 m per pass, side
weir 1.859 m, centre weir 2.885 m, downcomers 0.86 m2 (sum of the two sides)
and 0.86 m2 (centre), tray spacing 0.600 m, outlet weir 51 mm, 772 valves of
39 mm, deck 2 mm. The plant's geometry and efficiencies are in
`constant/reference/klemola1996_geometry_efficiency.csv`, with the table or
page each value is read from.

## Declared values that are NOT the plant's

The paper does not publish these; they are the case's declared choices (the
same three as `column38_klemola_computed_efficiency`):

1. **Valve thickness 1.88 mm** (14 gauge): the dry head scales with it.
2. **Three-leg valve, carbon steel** (R_vw of Perry Table 14-11, density of
   carbon steel). The valve orifice is the engine's assumed sharp.
3. **Klein's aeration factor 0.6**, the upper curve of Perry Fig. 14-38b.
   The weep point is NOT checked (the engine has no valve weep correlation);
   the run reports only how many trays sit below the closed balance point.

A two-pass tray is RATED at a declared diameter; DESIGN of a two-pass tray is
not implemented, so no flood fraction is chosen here. The comparison with the
plant is the flood approach the engine computes at the built diameter. The
plant's own flood approach is not published.

The condenser, reboiler and drum sides (U, LMTD, design pressure) are the case's
declarations; the paper prints none.

## Derivations moved from the dictionary header

The arithmetic that turns the paper's Table 2 into the inputs of this case (the same as column14's), verbatim from the former header.  Results quoted here are the derivation's, not tied to a golden row.

```
  ---------------------------------------------------------------------------
  3.  THE FEED -- wt % to mole flows, arithmetic shown
  ---------------------------------------------------------------------------

  Table 2 gives the feed as 26234 kg/h at these wt % (the paper's own units and
  its own rounding to 0.1 wt %).  THE COLUMN SUMS TO 100.1, NOT 100 -- that is
  the rounding, and it has to be resolved before anything can be converted.  It
  is resolved by NORMALISING the wt % to unity and applying them to the
  measured 26234 kg/h, so that the total mass flow -- which the paper's own
  overall balance closes exactly (18119 + 8115 = 26234) -- is preserved.  The
  alternative (applying the raw wt % literally) would invent 26 kg/h of feed.

  MW from each component's own data/standards record.  kmol/h = kg/h / MW.

    component      wt%     wt% norm      kg/h        MW       kmol/h      x
    ----------------------------------------------------------------------------
    propane         1.5     1.49850    393.1169   44.0960    8.915024  0.0196925
    isoButane      29.4    29.37063   7705.0909   58.1222  132.567090  0.2928294
    nButane        67.7    67.63237  17742.6753   58.1230  305.260832  0.6742952
    1Butene         0.2     0.19980     52.4156   56.1063    0.934219  0.0020636
    isoButene       0.2     0.19980     52.4156   56.1063    0.934219  0.0020636
    trans2Butene    0.1     0.09990     26.2078   56.1063    0.467110  0.0010318
    neopentane      0.1     0.09990     26.2078   72.1488    0.363246  0.0008024
    isopentane      0.8     0.79920    209.6623   72.1488    2.905971  0.0064190
    nPentane        0.1     0.09990     26.2078   72.1488    0.363246  0.0008024
    ----------------------------------------------------------------------------
    TOTAL         100.1   100.00000  26234.0000            452.710957  1.0000000

    mean feed MW = 26234 / 452.710957 = 57.94867 kg/kmol

  Those kmol/h are what 0/feed carries.

  ASSUMPTION A1 -- THE FEED THERMAL STATE.  Table 2 gives the feed PRESSURE
  (892.67 kPa) and no feed temperature; record Section 5.2 names this gap and
  names "saturated liquid at the feed pressure" as the natural assumption.
  That is what is assumed here, and it has a consequence the case must carry
  rather than hide: a liquid saturated at 892.67 kPa is NOT saturated on a tray
  at 658.6 kPa -- it flashes on the way in.  Both steps were computed with THIS
  CASE'S OWN thermo (the dict in constant/, no other model), by two throwaway
  runs whose numbers are reproduced here so a reader can repeat them:

      bubbleT   of the feed composition at 892.67 kPa  ->  T = 342.4354 K
      adiabaticFlash of that stream to 658.6 kPa       ->  V/F = 0.113955
                                                           T   = 329.5214 K

  Hence, at the feed tray,

      feedQuality  q = 1 - V/F = 0.886045

  and 0/feed carries the COLUMN-INLET state (329.5214 K, 658600 Pa; the
  V/F is not declared -- a mixture's (T, P) fix it, and the engine resolves
  it), not the line state.  Under the sourced latent heats of 2026-12 the same
  flash gives V/F = 0.109584 at 329.5112 K, 0.010 K below the temperature
  declared; the declared state is kept (its V/F resolves to 0.113974), and the
  difference is worth about 10 kW of reboiler duty.  The paper's 892.67 kPa therefore appears in this
  case only as the premise of A1, stated above.  A `feedQuality` key would be
  a CROSS-CHECK against the feed stream's resolved state, which the column
  reads (2026-09-12): a key that contradicts it is refused by name.  None is
  declared since 2026-11-07 (C235): the old 0.9070666555 was this engine's
  own A1 flash under a one-sided liquid reference, not Klemola's number, and
  the A1 numbers above were RE-DERIVED under the corrected reference (phi_sat
  and Poynting; before it: bubble T 334.4218 K, V/F 0.0929333445, inlet T
  323.5875148 K).  (Until 2026-10-03 the stream file also declared
  `vaporFraction`, a third state variable beside T and P, which the reader
  refuses as over-specified.)

  Sensitivity, MEASURED rather than asserted -- the competing assumption was
  run.  Declaring instead "saturated liquid AT THE COLUMN PRESSURE" gives
  T = 329.2345 K (bubble point at 658.6 kPa) and q = 1.0 exactly, and the whole
  column moves by:

      x_D(i-butane)   0.92434  ->  0.92436      (+3e-05)
      x_B(i-butane)   0.00415  ->  0.00414      (-1e-05)

  i.e. below the resolution of any COMPOSITION this case compares against; the
  boiler duty does feel it (8).  A1 is therefore chosen on FIDELITY TO THE RECORD, not on the answer, and the
  simpler assumption is available to anyone who prefers one derived number to
  three.

  ---------------------------------------------------------------------------
  4.  DISTILLATE RATE -- a mass spec the engine takes in moles
  ---------------------------------------------------------------------------

  Table 2 gives 8115 kg/h; `distillateRate` is a MOLAR flow.  The conversion
  needs a mean MW, and the only one available is the one from the paper's own
  MEASURED top composition (top wt % of Table 2, which sums to 100.0 exactly):

    component      wt%       kg/h       MW       kmol/h       y
    ------------------------------------------------------------------
    propane         5.3    430.0950  44.0960    9.753606  0.0686760
    isoButane      93.5   7587.5250  58.1222  130.544353  0.9191740
    nButane         0.2     16.2300  58.1230    0.279235  0.0019661
    1Butene         0.4     32.4600  56.1063    0.578545  0.0040736
    trans2Butene    0.6     48.6900  56.1063    0.867817  0.0061104
    i-butene / neopentane / i-pentane / n-pentane:  0 wt % as printed
    ------------------------------------------------------------------
    TOTAL         100.0   8115.0000            142.023556  1.0000000

    mean distillate MW = 8115 / 142.023556 = 57.13841 kg/kmol
    ->  distillateRate 142.023556 kmol/h

  SAID PLAINLY: this input therefore borrows the measured distillate
  COMPOSITION, which is one of the quantities the case then predicts.  A fully
  self-consistent conversion would iterate the mean MW against the predicted
  composition.  It is not iterated here, and the size of what is left on the
  table is MEASURED rather than waved at: the run's own converged/distillate
  comes out at mean MW 57.2160, i.e. +0.14 % on the 57.13841 used above, so the
  distillate leaves at 8126.0 kg/h against the Table-2 8115 kg/h.  One
  iteration would close that; it is left open because the residue is smaller
  than the 0.1 wt % resolution of the composition it came from.  If a future
  edit moves the distillate composition materially, this number must be
  recomputed with it.

  ---------------------------------------------------------------------------
  5.  REFLUX RATIO -- why the MASS ratio IS the MOLAR ratio here
  ---------------------------------------------------------------------------

  Table 2 gives reflux 92838 kg/h and distillate 8115 kg/h, both MASS.  The
  condenser is TOTAL, so the reflux and the distillate are drawn from one
  condensed stream and have IDENTICAL composition, hence identical mean MW.
  L/D in moles = (L_mass/MW)/(D_mass/MW) = L_mass/D_mass exactly -- no
  composition-weighted conversion is needed, and none is done:

      R = 92838 / 8115 = 11.440296     (11.4402957...)

  A NOTE ON A NUMBER IN CIRCULATION: 11.4441 has been quoted for this ratio.
  It is not what the division gives.  8115 x 11.4441 = 92859.9 kg/h, 22 kg/h
  above the Table-2 reflux.  This case uses 11.440296.

  ---------------------------------------------------------------------------
  6.  BOTTOMS -- an OUTPUT, and it does not land on 18119 kg/h
  ---------------------------------------------------------------------------

  B = F - D is the engine's mole balance: 452.710957 - 142.023556 =
  310.687401 kmol/h.  Priced at the PREDICTED bottoms composition that comes
  out at 18108.0 kg/h, 0.06 % under the Table-2 18119 kg/h.  It cannot land on
  it exactly: F's molar total
  is fixed by the feed mass and the feed's measured composition, D's by the
  distillate mass and the distillate's measured composition, and the paper's
  three compositions do not close per component (record Section 5.4 -- the wt %
  columns sum to 100.1, 100.0 and 100.3).  The mass residue is the printing,
  not the column.  18119 kg/h is therefore transcribed above and used by
  nothing.

  ---------------------------------------------------------------------------
  7.  REFLUX TEMPERATURE 18.5 C -- DECLARED (`refluxTemperature`)
  ---------------------------------------------------------------------------

  18.5 C is about 26 K below the bubble point of the overhead at 658.6 kPa
  (the run prints the figure).  The plant's condenser therefore SUBCOOLS its
  reflux, and the case declares it: `refluxTemperature 18.5 degC;`.

  What the engine does with it, in one line: the cold reflux is heated to
  saturation on the top tray by condensing vapour there, so the liquid that
  runs down the rectifying section is the pumped reflux times (1 + phi),
  phi = sensible heat of the reflux / latent heat of the overhead.  On the
  full MESH (10) the subcooling sits INSIDE stage 1's energy row, no phi loop:
  the run prints L_1/(R D) = 1.211<!--golden: kpi splitter refluxInternalToExternal-->,
  i.e. the internal reflux is that much larger than the external 11.44 the
  flow meters give; the overhead is 26.40<!--golden: kpi splitter refluxSubcooling_K--> K
  below its bubble point.  `refluxRatio` stays the EXTERNAL ratio of Table 2.  The
  distillate leaves the same drum, so it is published at 18.5 C too.

  Until 2026-11-09 this number was transcribed and NOT USED (the column had
  no such keyword), and the case ran a column with 17 % less internal
  traffic than the plant's.  That was the largest part of the boiler-duty gap
  of the time.

  ---------------------------------------------------------------------------
  8.  BOILER DUTY 10.240 MW -- compared, and NOT claimed as an anchor
  ---------------------------------------------------------------------------

  The full MESH (10) solves one energy balance per stage, so the run reports ONE
  reboiler duty, and the reboiler's own envelope on the solved traffic agrees
  with it (the run prints both, to 1e-9 kW):

      Q_reboiler_kW              10.13 MW<!--golden: kpi splitter Q_reboiler_kW *1e-3-->   against the Table-2 10.240 MW: -1.1 %

  The condenser duty of 10.53 MW<!--golden: kpi splitter Q_condenser_kW *-1e-3--> is split by the run into the latent
  heat of the overhead, 8.71 MW<!--golden: kpi splitter Q_condenserCondensing_kW *-1e-3-->, and the sensible heat of
  taking the reflux down to 18.5 C, 1.82 MW<!--golden: kpi splitter Q_condenserSubcooling_kW *-1e-3-->.  (On Wang-Henke,
  until 2026-12, the same column gave a BRACKET -- one duty from the overall balance and a higher one from the
  reboiler's envelope on constant-molar-overflow traffic -- because that path solves no stage energy
  balance.  The full MESH replaces the bracket by one number, a prediction that can miss.)

  The duty is a COMPARISON, not an anchor, and the budget of the gap is
  this, each line MEASURED or stated as unknown:
    * the feed state is an assumption (A1: Table 2 prints no feed temperature).  Declaring
      the feed a saturated liquid at the column pressure instead (q = 1, 329.2345 K)
      gives 10393 kW, 153 kW ABOVE Table 2.  The feed state alone is worth 267 kW, more
      than twice the gap of 114 kW, and the two feed states put the measured duty between
      them: this comparison cannot resolve anything smaller.  The variant is not adopted.
    * the paper leaves unknown the origin of its duty figure (a steam-meter reading or a
      reconciled / simulated number is not stated), and A2 declares one column pressure (a
      74-tray valve column puts the reboiler above the top pressure, which raises the
      reboiler enthalpy).  Neither is sized here.
    * the latent heat.  Until 2026-12 the records of the C4s carried no vaporisation datum
      and the package priced them by a Watson estimate; the duty read 9.76 MW (-4.7 %), and
      this section looked for the 478 kW in the feed state and in the plant figure.  The
      condensing duty is 4.5 % larger on the sourced data, 373 kW, so most of that gap was
      the estimate, not the plant.  The data were taken from the property sources for 301
      components at once, not chosen on this column.
    * the 119.1 % efficiency is a TWO-KEY average (p. 4580, defined on the pseudo-binary key
      fraction) that this model applies to every component: an extrapolation, stated in (11).
  Nothing in this case was adjusted to bring the number closer.

  ---------------------------------------------------------------------------
  9.  THERMO -- mirroring the paper, not substituting for it
  ---------------------------------------------------------------------------

  The paper states its own model: liquid activity by UNIFAC, vapour pressure by
  Antoine, vapour fugacity by the original Soave-Redlich-Kwong.  All three are
  public in this tree, so constant/thermoPhysPropDict declares exactly that and
  no comparison here hides a model swap.  All nine components carry a UNIFAC
  group decomposition in data/standards/components/, and the only main-group
  pair the mixture needs (CH2 <-> C=C, for the three butenes) is in
  data/standards/parameters/UNIFAC/interactions.dat.  There is no
  approximations{} block and none is needed: every component is priced by the
  model that is declared.

  TWO CAVEATS THE RUN ANNOUNCES FOR ITSELF, repeated here so they are read
  before the numbers and not after:
    * seven of the nine component records carry `reviewStatus interim`
      (imported from CoolProp 7.2.0, not yet checked against primaries).  The
      thermodynamics under this anchor is not itself anchored.
    * propane's Antoine fit is declared valid to 320.7 K and the stripping
      section runs to about 329 K, so its Psat is EXTRAPOLATED there.  Propane
      is 1.5 wt % of the feed and leaves overhead; the extrapolation is
      announced by the engine on every run and is not corrected here.

  ---------------------------------------------------------------------------
  10.  METHOD -- the full MESH (C603), and it is not a preference
  ---------------------------------------------------------------------------

  `model fullMESH;` solves, per stage, the material and energy balances and the
  equilibrium together, with the Murphree efficiency inside the vapour rows
  (y_j = y_{j+1} + E (K_j x_j - y_{j+1})).  What it adds over the Wang-Henke
  path this case ran on until 2026-12:
    * ONE reboiler duty, from the stage energy balances, not a bracket (8);
    * the subcooled reflux inside stage 1's energy row (7), and the condenser
      duty split by the run into condensing and subcooling (8);
    * traffic that is solved, not constant molar overflow.
  Its Newton starts from the constant-molar-overflow solution at the internal
  reflux (announced by the run) and converges in 4 full-MESH iterations after the
  30 of that start, with the Jacobian of the Murphree map by the chain rule
  (announced).  Measured on one thread (the browser has no threads): 6.5 s, about half the time
  of the Wang-Henke run of the same column, which is why the case ships on the
  full MESH and the home page can run it in the browser.  (Earlier, `model
  simultaneous` did not converge this 75-stage column from the default start, E = 1
  included, measured 2026-11-29; the seed is what changed.)  The companion column15
  stays on Wang-Henke, with the efficiency folded into an effective K; it is the E = 1
  control of (15) and the representative of that path.

  ---------------------------------------------------------------------------
  11.  E_MV = 1.191 IS A MEASURED INPUT, AND IT IS ABOVE 1
  ---------------------------------------------------------------------------

  The paper back-calculates a Murphree TRAY efficiency of 119.1 % (74 real
  trays behaving as 88 ideal ones; overall column efficiency 118.9 %).  Above
  100 % is not an error: E_MV compares the vapour leaving a tray with
  equilibrium against that tray's OUTLET liquid, and on a 2.9 m cross-flow tray
  the liquid enters rich and leaves lean, so the vapour has met liquid richer
  than the outlet.  Nothing anywhere exceeds equilibrium.  The engine ADMITS
  the value and announces it, and states what it does not check (the plug-flow
  ceiling, which needs the point efficiency and mV/L -- neither is declared).

  It is an INPUT.  Predicting it needs a tray efficiency computed for a
  MULTICOMPONENT column with feeds and products.  Choupo computes a tray
  efficiency (AIChE, Chan & Fair, Syeda-Afacan-Chuang: `efficiency {}`, C329)
  only for a BINARY column at TOTAL REFLUX, and its one rate-based
  (non-equilibrium) model, `model rateBased;`, is a binary PACKED bed at total
  reflux: nothing for trays, feeds or nine components (C329 part 2, slices
  B2-B4a); the paper spends its own length on that difficulty and its Table 4
  shows ten published methods disagreeing across a factor of five.  This case
  reads the measurement; it does not reproduce it.

  The companion case column15_klemola_ideal_trays is this column with
  murphreeEfficiency 1.0 and nothing else changed.  The gap between the two is
  the pedagogical payload: how much of this separation the efficiency carries.

  ---------------------------------------------------------------------------
  12.  HAND ESTIMATE -- what the specs imply, before the engine is trusted
  ---------------------------------------------------------------------------

  Relative volatility of the keys from the same Antoine constants the case
  uses, at 325 K (mid-column):

      Psat(i-C4) = 7.2334 bar,  Psat(n-C4) = 5.1636 bar  ->  alpha = 1.4008

  FENSKE, on the measured key split (moles from the tables above):

      S = (d_iC4/b_iC4)(b_nC4/d_nC4)
        = (130.544/0.932)(304.898/0.279) = 1.5287e5
      N_min = ln S / ln alpha = 11.937 / 0.33698 = 35.4 ideal stages

  UNDERWOOD, on the four real components (q = 1 for this estimate):

      theta = 1.2483        R_min = 7.626
      R / R_min = 11.440296 / 7.626 = 1.500

  That last line is the strongest check available on the transcription: the
  reflux and distillate rates, taken from two separate lines of Table 2 and
  converted independently, land on exactly 1.5 x R_min -- the textbook design
  point.  Two mistranscribed numbers do not do that.

  GILLILAND then gives X = 0.3066, Y = 0.3761, N = 57.4 ideal stages -- fewer
  than the 74 trays present, and fewer than the 88 ideal trays the paper's own
  rigorous fit needs.  The disagreement is expected and is not evidence against
  either: Gilliland is a correlation fitted across many systems and is known to
  be optimistic at high N/N_min on close-boiling pairs, and 88 is a fitted
  rigorous simulation, not a measurement.  What the estimate establishes is the
  ORDER: this separation needs tens of stages, not five and not five hundred,
  and the declared reflux is comfortably above minimum.  If the engine returned
  a near-perfect split on ten trays, or failed to separate at all on 74, the
  hand estimate would have caught it.

  ---------------------------------------------------------------------------
  13.  THE ANCHOR -- and what a PASS on it does NOT mean
  ---------------------------------------------------------------------------

  Compared: i-butane and n-butane, in BOTH products, against the Table-2
  measurements.  Only the keys.  Record Section 5.4 forbids a trace-component
  anchor before this case was built -- 0.1 wt % resolution on a 0.2 wt % number
  is +/-25 % before anything physical happens, and the traces do not close at
  all (propane +23 %, i-butene -100 %).  The keys close to about 1 %, which is
  what a key-component anchor needs.  The band on any anchor row belongs to the
  table's own rounding, not to the solver's tolerance.

  This is an ENDPOINT anchor.  The paper publishes no measured tray temperature
  profile and no measured tray composition profile -- its figures are
  EFFICIENCY profiles from the back-calculation -- so nothing here tests what
  the column model predicts INSIDE.  The internals stay unanchored; the natural
  second case is a different primary (Vogelpohl's total-reflux profiles),
  never blended into this one.

  What a PASS would mean: that the MESH solve plus a declared efficiency
  reproduces an industrial column's products from its own specification, on
  public thermodynamics.  What it would NOT mean: that the internals are right
  (nothing here measures them), nor that Choupo could have PREDICTED the
  efficiency, nor that the trace components are modelled well.

  ---------------------------------------------------------------------------
  14.  THE ANCHOR TABLE -- observed, and it does NOT all agree
  ---------------------------------------------------------------------------

  RE-MEASURED 2026-11-08 (C239) on the current engine.  The table this section
  carried before (i-butane 94.033 / n-butane 0.0015 wt % overhead) was taken
  BEFORE the C235 real-vapour liquid reference and had gone stale, which is
  why the table is no longer copied here.  `expected` carries the anchor rows
  (header block "THE KLEMOLA ANCHORS"); this section is the reading.

  THE COMPARISON IS DRAWN BY THE RUN, NOT TYPED HERE (C271).  `system/postDict`
  declares the views of this case -- a parity of the measured composition of
  both products against Choupo's (wt %, log axes), a table (Table 2 | Choupo |
  difference | relative: the four key compositions, the product flows and the
  boiler duty) and the stage profile -- over `constant/reference/
  klemola1996_table2.csv` (Table 2 as the paper prints it).  Every Choupo number
  in them is read from the run and converted by the engine (a mass fraction in
  wt %, kg/s in kg/h, kW in MW); they are the first thing the app shows after
  a run (Plots > Case views) and are written to postProcessing/.  The anchor
  rows in `expected` are the same comparison in mole fractions, with a band.

  What the views show, in words (the numbers are theirs): the two anchored
  keys (i-butane overhead, n-butane in the bottoms) agree with Table 2 at the
  1 % level the source itself supports; the two minor keys do not.

  TWO OF THE FOUR KEY ROWS AGREE, AT THE 1 % LEVEL THE SOURCE ITSELF SUPPORTS;
  TWO DO NOT, AND THEY MISS IN OPPOSITE SENSES: the rectifying section
  is too clean (n-butane overhead 0.012 wt % against 0.2) while the stripping
  section is not clean enough (i-butane in the bottoms 38 % high).  The first
  WIDENED when the subcooled reflux was declared (7): the internal reflux rose
  by 21 % and the overhead got cleaner still (it was 0.11 wt % on saturated
  reflux).  The traffic is now the plant's and the overhead is cleaner than
  the plant's, so the open question sits in the separating power itself --
  the relative volatility near the top, or the 119 % efficiency, which the
  paper back-calculated with its own model.  Neither is a rounding
  effect at the printing-resolution band.  They are recorded, not tuned.  What
  can be said without guessing:
    * The efficiency does not explain the pair.  Column15 (E_MV = 1) gives
      0.081 wt % n-butane overhead and 0.447 wt % i-butane in the bottoms --
      the plant's 0.2 lies ABOVE both arms and its 0.3 BELOW both.
    * The paper's own balance cannot resolve either number.  Feed i-butane
      (7712.8 kg/h) less the printed distillate i-butane (7587.5) leaves 125
      kg/h for the bottoms, 0.69 wt % of 18119 kg/h, against the printed 0.3:
      the printed bottoms value contradicts the printed feed and distillate,
      and the model (0.41) lies between them.  For n-butane the feed minus the
      printed bottoms is -15 kg/h for the distillate, so the printed 16 kg/h
      is inside the table's own 30 kg/h closure error.  Two of the four
      measured numbers are therefore not usable as a target below ~1 %.
    * Candidate model gaps acting on exactly these minors: the single column
      pressure (A2: the stripping section runs colder than the plant), the
      tray-numbering direction (A0), the
      single feed-state assumption (A1, 8), seven interim component records.

  THE OTHER FIVE COMPONENTS ARE NOT ANCHOR ROWS and are listed only so nobody
  reads their absence as concealment: propane 4.84 vs 5.3 wt % overhead and
  0.00 vs 0.3 in the bottoms; trans-2-butene 0.001 vs 0.6 overhead;
  1-butene / i-butene 0.62 / 0.63 against the printed 0.4 / 0.0.  Record section 5.4 already showed these do not close in the SOURCE --
  propane +23 %, i-butene -100 %, trans-2-butene +155 % between the feed and
  the two products as printed -- so a number computed here has nothing to be
  compared against.  Anchoring on them would be measuring the printing.

  ---------------------------------------------------------------------------
  15.  THE TWO ARMS, side by side
  ---------------------------------------------------------------------------

  column14 (E_MV = 1.191) against column15 (E_MV = 1.0), everything else
  identical but the solution method (10) (column14 on the full MESH, re-run 2026-12-19; column15 on Wang-Henke, re-run
  2026-12-19; subcooled reflux declared in both):

      quantity                        E_MV 1.191    E_MV 1.0    measured
      -------------------------------------------------------------------
      distillate i-butane, wt %          93.898      93.825       93.5
      distillate n-butane, wt %           0.0120      0.0808       0.2
      bottoms    i-butane, wt %           0.414       0.447        0.3
      bottoms    n-butane, wt %          97.977      97.946       98.1
      reboiler temperature, K           335.085     335.080        --
      reboiler duty, MW                   10.126<!--golden: kpi splitter Q_reboiler_kW *1e-3-->       10.120<!--golden: @steady/distillation/column15_klemola_ideal_trays kpi splitter Q_reboiler_kW *1e-3-->       10.24
      Newton / outer iterations       4 (+30 CMO)   1363 passes    --

  WHAT THE EFFICIENCY BUYS, read off that table: the major components move by
  less than 0.1 wt % and the MINOR key overhead by a factor of 7 (n-butane,
  0.081 -> 0.012 wt %, a factor of 7 across the two paths); i-butane in the bottoms moves by 8 %.  With the
  plant's internal reflux BOTH arms are cleaner overhead than the plant
  (0.2 wt %).  On saturated reflux the two arms bracketed that number, and
  the case read the bracket as support for the measured efficiency; that
  reading rested on a column with 17 % too little traffic and is withdrawn.
  What stands: the efficiency acts on the impurity, not on the major split.

  That shape is worth more than a single number.  At 74 trays and R = 11.4 this
  column is far past the point where separating power limits the major
  components; extra power goes almost entirely into the impurity that is left,
  which is exactly where a plant's money is.  A student who expects a 19 %
  efficiency bonus to show up as a 19 % anything will not find it, and finding
  out why is the lesson.
```
