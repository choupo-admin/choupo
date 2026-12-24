# C1050 -- design: from an activity model to the numbers an equipment needs

DESIGN ONLY, 2026-12-24 (ordered by Vítor: "explicar de forma crystal clear como é que do extended
UNIQUAC se tiram as quantidades todas termodinâmicas necessárias para os cálculos de uma operação
unitária").  ACCEPTED by the architect the same day; the ethanol-water table of 1.5 and the heater
of E3 re-run and confirmed.  Not built.
Branch read: `origin/build/extended-uniquac` at **de7aeb31704ea45a14a270c2d04d39594b14f736**; main
tree at 3f8ff0654d; the native binaries used for the scratch runs print commit **218a7608b7** (older
than the tree: said wherever a number comes from them).  No binary of the branch exists in this
session: every extended UNIQUAC number below is a GOLDEN ROW of the branch, never a run.
Marks: VERIFIED = read in code, a record or a golden row, or run here; ARITHMETIC = declared
arithmetic on such rows; NOT VERIFIED = could not be run; FROM MEMORY = not opened.
Scratch runs: `/tmp/claude-0/s/399902235431/scratchpad/c1050/` (`scripts/etoh.py`, `scripts/etoh2.py`,
cases `mix_ideal`, `mix_nrtl`, `pz1`, `pz2`, `fl1`, `fl2`).

## 1. What the engine gives today

**1.1 The model (branch; VERIFIED).**  ONE function on mole fractions of water and ions,
G^E/RT = combinatorial + residual + Debye-Hueckel (`src/thermo/electrolyte/ExtendedUNIQUAC.H:43-49`;
Theory Guide `sec:extended-uniquac`, `docs/theoryGuide.tex:12776-12804`).  From it, and only from it:

| quantity | derivative of the one function | where | served |
|---|---|---|---|
| ln gamma_w, ln gamma*_i | in the amounts n_k (`H:167-180`, identity `devPartial` 4.3e-8) | `excess()` `H:136-141` | yes |
| molal gamma_i = gamma*_i x_w; a_w = x_w gamma_w; phi = -ln a_w/(M_w sum m) | change of ruler, no new physics (`H:59-66`) | `evaluate()` | yes |
| L = -R T^2 d(nG*/RT)/dT, L_phi = L/n_s | in T, analytic (`H:78-83`, identity `devEnthalpy` 1.7e-10) | `relativeEnthalpy`, `heatOfMixing` `H:122-126` | yes |
| excess heat capacity | second derivative in T | -- | NO output (no second derivative in the `.cpp`; `theoryGuide.tex:12783-12785` claims it: false) |
| excess volume | in P | -- | identically zero: the function has no pressure |

Op `ionActivity` prints `m, gamma_pm, phi, a_w, Lphi_Jmol` for one salt at one T.  Golden rows used
below (`tutorials/props/electrolyte/euniquac01_nacl_thomsen1996/expected`, NaCl, set Thomsen1996):
25 degC, 1 mol/kg: gamma_pm 0.629028, phi 0.923239, a_w 0.967283, L_phi -196.895 J/mol;
3 mol/kg: gamma_pm 0.722571, L_phi -1263.36; L_phi(1 mol/kg) at 50 degC 855.256, at 100 degC 2879.78.

**1.2 What the model does NOT contain, and who supplies it in a flowsheet (VERIFIED).**  The reactive
electrolyte package composes the liquid as (Theory Guide `sec:extended-uniquac-package`,
`theoryGuide.tex:12888-12915`; `sec:aqueous-caloric-speciated`, `:9863-9935`):

    H = n_w h*_w(T) + sum_j n_j h°_j(T) + H_rx + L          (L only where the model supplies it)
    G = n_w [g*_w + RT ln a_w] + sum_j n_j [g°_j + RT ln(m_j gamma_j)]
    S = (H - G)/T                                            (`src/thermo/AqueousCaloric.H:27-30`)

* pure water h*_w, s*_w, Psat, vapour: the water record and the vapour model, not the set.
* ions' standard state: `h° = hfAq + cpAq (T - 298.15)`, `s° = sAq + cpAq ln(T/298.15)`
  (`AqueousCaloric.cpp:157-158, 210-212`), numbers in `data/standards/species/<ion>.dat:16-18`
  (Na -240120 J/mol, 59.0, 46.4 J/(mol K); Cl -167160, 56.5, -136.4; K -252380, 102.5, 21.8; cpAq is
  ONE number at 25 degC, Criss & Cobble).  The set's own standard-state heat capacities are not read
  (`theoryGuide.tex:12853`).
* the door already splits a state into `standardH, standardS, solventS, mixingS, excessG, relativeH`
  (`AqueousCaloric.H:119-140`, filled at `AqueousCaloric.cpp:403-408`) -- and NO operation prints them
  (grep of `src/`: only the door itself reads `terms.*`).  This is the ledger the chapter needs.
* volume: ion V0 in the species records (Na -1.21, Cl 17.83 cm3/mol, Millero 1971), density through
  the liquid-property door (`membrane30_ro_ion_basis_pitzer` golden `liquidDensity
  idealMixing[referenceEquation.IAPWS95+ionVolume]`).  Nothing from the set.
* solids (K_sp, crystal enthalpy), a second liquid, a molecular backbone: REFUSED on the set
  (`ThermoPackageBuilder.cpp:1155-1172` on the branch).

**1.3 Which equipment runs, with which model.**

| equipment | equation the number enters | main today | extended UNIQUAC (branch) |
|---|---|---|---|
| heater | H_out = H_in + Q | ion basis + pitzerHMW runs, L NOT in H (run `pz1`: log "the activity coefficients' own enthalpy is NOT included"); lumped-salt Pitzer carries L_phi | `euniquac03_nacl_kcl_heater`: Q 102.6 kW, T_out 348.136 K, `aqueousReactions_kW` 5.331 (golden) |
| mixer of two brines | same, Q = 0 | no brine-mixer case was opened: NOT VERIFIED on either package (the lumped Pitzer package carries L_phi, the ion basis with pitzerHMW omits L) | same package shape as the heater; no case: NOT VERIFIED |
| evaporator | P = a_w(T,m) Psat_w(T); duty = V h_V + L h_L - F h_F | `evaporator06_nacl_pitzer` (LUMPED salt, `model Pitzer`): BPE 4.966 K at 4.149 mol/kg, duty 496.13 kW, `Q_dilution_kW` 10.21 (golden).  Ion basis: `isothermalFlash` boils by a_w Psat (runs `fl1`, `fl2`, pitzerHMW, NaCl 1 mol/kg, 1 atm: no vapour at 373.60 K, V/F 0.111 at 374.20 K) | the flash is the same engine path with the set's a_w: NOT VERIFIED; the `evaporator` unit on ion components: NOT VERIFIED; `ionActivity` prints no boiling point |
| crystallizer | S = (m gamma_pm)^nu / K_sp(T); Q = n_crystal dH_cryst | `crystalliser05_nacl_pitzer`: `Ksp_activity` 38.48, `gamma_pm_sat` 1.0097, `m_sat` 6.144, Q -1.737 kW (golden) | REFUSED (solids) |
| reverse osmosis | pi = -RT ln a_w / V_w; J_w = A (dP - d pi); W_min from G | `membrane30_ro_ion_basis_pitzer`, `swro01_campoDalias` (ion basis, pitzerHMW, entropy through the door) | same package shape: NOT VERIFIED |

**1.4 The molecular side on main (VERIFIED by runs).**  Op `activityCoefficients` prints gamma_i only
(`src/propertyOps/MolecularActivity.cpp`); g^E, h^E, s^E follow by ARITHMETIC on runs at T and T +/- 1 K
(the recorded pattern of `bin/curate/c1040_calorimetry_rows.py:136-146`).  The engine has
`ActivityModel::excessEnthalpy` (`src/thermo/activityCoefficient/ActivityModel.H:95-108`, a central
difference of its own gamma) but adds it to a flowsheet enthalpy only when every pair carries
`calorimetricFit true;` (`NRTL.cpp:172`, `ThermoPackage.cpp:2520`); NO molecular pair of the catalogue
carries it (grep), although `data/standards/parameters/NRTL/ethanol-water.dat` was fitted to 256
bubble points AND 83 measured heats.  Run `mix_nrtl` (0.5 kmol/h ethanol + 0.5 kmol/h water, both
298.15 K, NRTL): outlet 298.15 K, log "H^E: omitted, 0" (`ResolvedView.cpp:687-692`).  The entropy
keeps -R sum x ln gamma with h^E = 0 (`ThermoPackage.cpp:3196-3202`): s^E = -g^E/T, not (h^E - g^E)/T.
No UNIQUAC ethanol-water pair exists (refused by name); the pair is NRTL.

**1.5 The test of "ethanol-water is non-ideal mainly through entropy near room temperature".**
Engine g^E (NRTL, shipped pair) against the five measured heats tracked in
`gui/src/ui/methods/calorimetryFacts.ts:140-141` (Nagamachi & Francesconi 2006; Brandt et al. 2014):

| T / K | x ethanol | g^E engine | h^E engine | h^E measured | -T s^E = g^E - h^E(meas) | share of g^E |
|---|---|---|---|---|---|---|
| 298.15 | 0.5000 | +717.0 | -425.7 | -391 +/- 11 | +1108 | 1.55 |
| 323.15 | 0.4950 | +799.4 | -87.1 | -108 +/- 4 | +907 | 1.14 |
| 333.15 | 0.4818 | +827.9 | +14.2 | -7.3 +/- 4.1 | +835 | 1.01 |
| 363.15 | 0.4817 | +886.7 | +334.5 | +359 +/- 5 | +528 | 0.60 |
| 383.15 | 0.5534 | +863.3 | +608.9 | +579 +/- 6 | +284 | 0.33 |

(J/mol; `scripts/etoh2.py`.)  THE STATEMENT HOLDS, and more strongly than worded: at 25 degC the heat
of mixing has the OPPOSITE sign to g^E (mixing gives off heat, which alone would mean attraction),
and the whole positive deviation, 155 % of it, is entropy; the heat is zero near 60 degC; above about
95 degC the heat is the larger part.  So the sentence must carry its temperature.  At 298.15 K the
same holds across composition (engine: x = 0.15: g^E 387, h^E -512; x = 0.9: g^E 245, h^E +40).
Two cautions for the page: 298.15 K is 9 K below the bubble-point window of the fit (307-373 K), so
g^E there is an extrapolation; the pair misses the dilute-ethanol heat (record header: measured
-770 J/mol at x 0.15).  Excess heat capacity at x ~ 0.5, 25-50 degC: engine 13.9 J/(mol K), from the
two measured heats 11.3 (ARITHMETIC).

## 2. The structure, and why the others lose

Three real candidates.

**A. One chapter on extended UNIQUAC alone.**  Cost to the reader: three difficulties at once --
the chain of derivatives, the three changes of ruler of an electrolyte, and the ledger of what the
model lacks -- on a system where the heat is measured only as a heat of dilution and the heat
capacity and the volume are not served at all.  A student cannot tell which difficulty stopped him.
It cannot be released before the branch lands.

**C. An interactive "follow one number" page.**  Cost: it shows that a number travels, not why a
slope is an enthalpy.  Under the zero-physics rule every knob needs engine rows, and the row source
(the door's term split) is printed by no operation today.  Its good idea -- ONE state followed to
the end -- is kept as the spine of both chapters below.

**B (CHOSEN). Two chapters with one device, the ledger.**  (1) "Excess properties", general, on
ethanol-water, releasable now on the engine of main: the chain of derivatives is the same for every
activity model, and on this pair each link has a MEASUREMENT of its own in the tree (g^E from boiling
points, h^E from calorimetry, the heat capacity from two heats), with a surprise that makes the
entropy necessary (section 1.5).  (2) "From extended UNIQUAC to an equipment", shorter, on one
brine, released with the lot that lands the model: it re-walks the same chain in one screen and
spends its length on what is new -- molality, the unsymmetric reference, the Debye-Hueckel term, the
standard-state ledger, the four equipments.  Cost to the reader: two sittings, and chapter 2 leans on
chapter 1 (it opens with a one-figure recap so it can be read alone by someone who knows the chain).
Both end in the same table: one state, one row per quantity, three columns -- "from the model, by
which derivative", "from elsewhere, from where", "enters which equation".

## 3. The chapters

### Chapter 1 -- `excess-properties` -- "Excess properties: what one Gibbs function gives an energy balance"

**Place.**  Node `mixtures` ("Liquid-mixture models", `curriculumTree.ts:207`), THIRD-and-a-half:
right after `local-composition`, before `unifac-theory`; label "Excess properties".  The node intro
("Eight chapters ...") gains one.  Releasable now.
**Opening question.**  Ethanol and water are mixed at 25 degC and the tank warms: the molecules
attract.  Yet the same mixture boils as if they repelled, and forms an azeotrope.  Which is it, and
which number does a mixer need and which a column?
**The worked state.**  1 mol of liquid, x_ethanol = 0.5, 298.15 K, 1 atm, shipped NRTL pair.

| row | value | from | today |
|---|---|---|---|
| gamma_ethanol, gamma_water | 1.3070, 1.3645 | engine, `activityCoefficients` | yes |
| g^E = RT sum x ln gamma | +717.0 J/mol | ARITHMETIC on the row above | yes |
| h^E = -R T^2 d(g^E/RT)/dT | -425.7 J/mol; measured -391 +/- 11 | runs at 297.15 and 299.15 K, ARITHMETIC | yes |
| T s^E = h^E - g^E | -1142.7 J/mol (s^E -3.83 J/(mol K)) | ARITHMETIC | yes |
| c_p^E = dh^E/dT | 13.9 J/(mol K) over 25-50 degC; measured 11.3 | h^E at two temperatures | yes |
| v^E = dg^E/dP | 0 from the model (no pressure in it); the engine mixes molar volumes ideally | `ResolvedView.cpp:591` | yes (as a zero) |
| h_i, s_i, c_p,i, Psat_i, v_i of the pure liquids; the vapour | NOT the model: component records | `propertyPoint` | yes |
| total h = sum x_i h_i + h^E; s = sum x_i s_i - R sum x ln x + s^E | engine formula `ResolvedView.cpp:687-692` | h^E omitted in a flowsheet today (1.4) | partly |
| outlet temperature of the adiabatic mixer | engine returns 298.15 K (run `mix_nrtl`) | the rise waits for request E6 | waits |

**Sections (one question each).**
1. *What is "excess"?*  Claim: every property of the mixture = pure liquids + ideal mixing + excess;
   only the third comes from the activity model.  Evidence: the ledger with its first rows empty.
   Figure 1: the three-part bar of g at the state (page's own rows; the excess part drawn at scale
   beside R T sum x ln x so its size is seen: +717 against -1718 J/mol).
2. *From the one function to gamma: a derivative in composition.*  Claim: ln gamma_i is the
   intercept of the tangent to g^E/RT against x.  Evidence: 21 `activityCoefficients` runs at
   298.15 K.  Figure 2: g^E/RT against x with the tangent at x = 0.5 and its two intercepts,
   ln 1.3070 and ln 1.3645, marked (the slope is the quantity).  Links, does not repeat:
   `mixture-equilibrium` section 4 defines gamma and g^E; `local-composition` gives the equations.
3. *From the same function to a heat: a derivative in temperature.*  Claim: h^E is the slope of
   g^E/T against 1/T (Gibbs-Helmholtz).  Evidence: the recorded curve at x = 0.5, 290-390 K
   (`calorimetryTable.json` `mixingCurve`) and the five measured heats.  Figure 3: g^E/T against
   1/T; the five measured heats drawn as short segments of their own slope on the curve; the curve's
   maximum near 329 K is where the tank neither warms nor cools.  `calorimetry` section 8 keeps the
   molecular reading of the heat; this section owns the construction.
4. *The entropy is what is left.*  Claim: T s^E = h^E - g^E; at 25 degC the entropy carries more
   than the whole deviation and the heat opposes it.  Evidence: table 1.5.  Figure 4: g^E, h^E and
   -T s^E against x at 298.15 K (11 states), and a strip of the share against temperature at x = 0.5
   (five states).  Worked example: the opening question answered -- the column reads g^E, the mixer
   reads h^E, and they have opposite signs.
5. *The heat capacity: the slope of the slope.*  Claim: c_p^E = dh^E/dT; two heats at two
   temperatures give it with no model.  Evidence: measured -391 and -108 J/mol, engine -425.7 and
   -79.3 (x = 0.5; the measured second point is at x = 0.495, said).  Figure 5: h^E against T at
   x ~ 0.5, line and five points; the slope triangle labelled 11.3 and 13.9 J/(mol K).
6. *The volume: the derivative the model does not have.*  Claim: v^E = dg^E/dP; a model written
   without pressure returns zero, which is an omission, not a result.  Evidence: the engine's
   density line.  No figure; one sentence that a measured v^E exists and is not in the tree.
7. *The ledger, and the equation each row enters.*  Claim: flash and column read gamma; mixer,
   heater and exchanger read h; a pump or meter reads v; an exergy audit reads s.  Evidence: the
   full table above; the two mixer runs (ideal and NRTL give the same 298.15 K) with the engine's
   own line "H^E: omitted".  Figure 6: the ledger as a three-column diagram.
8. *A right g^E does not make a right h^E.*  Claim: the temperature slope of a pair fitted to
   boiling points alone is not determined; this pair so fitted gave h^E = +298 J/mol against the
   measured -391 (record header).  Evidence: the record's own text (a quotation, labelled "as
   written in").  Links to `fitted-model-limits` "Extrapolation in temperature" for the partial
   molar form and to `database-to-parameters`.
Limits: one pair, one model form; g^E at 298.15 K is 9 K below the fit window; the model misses the
dilute-ethanol heat; the pair is machine-promoted, not reviewed by a person (record header).

### Chapter 2 -- `electrolyte-property-ledger` -- "From extended UNIQUAC to an equipment: the ledger of one brine"

**Place.**  Node "Electrolyte activity models" (`curriculumTree.ts:257`), after
`electrolyte-temperature` and BEFORE C1049's chapter (which stays last); label "Properties for a
unit".  `status: "planned"` until the lot lands (its `theory:` label exists only on the branch).
**Opening question.**  A brine of 1 mol of NaCl per kg of water at 25 degC enters a heater, an
evaporator, a membrane and a crystallizer.  The model is one function.  Which number does each
equipment take from it, and which numbers must come from somewhere else?
**The worked state.**  1 kg of water + 1 mol NaCl, 298.15 K, 1 bar, set Thomsen1996.

| row | value | from | today |
|---|---|---|---|
| gamma_pm, phi, a_w | 0.62903, 0.92324, 0.96728 | golden `nacl25_table53` | branch |
| G^ex = RT nu m [ln gamma_pm + 1 - phi] | -1917.8 J | ARITHMETIC on the row above (= `Terms.excessG`) | branch |
| L = m L_phi | -196.9 J | golden `Lphi_1m_Jmol` | branch |
| T S^ex = L - G^ex | +1720.9 J (S^ex +5.77 J/K) | ARITHMETIC | branch |
| C_p^ex (mean, 25-50 degC) | 42.1 J/K | (855.26 - (-196.89))/25, two goldens | branch, as a difference; no output (E4) |
| V^ex | 0: no pressure in the function | `ExtendedUNIQUAC.H:43-49` | -- |
| water: 55.509 mol, h*_w, s*_w, c_p, Psat, V_w | NOT the model: water record | engine | main |
| ions' standard state: h° -407.28 kJ, s° 115.5 J/K, c_p° -90.0 J/K (sum Na + Cl) | NOT the model: species records | `species/{Na,Cl}.dat:16-18` | main |
| ideal dilute mixing entropy: +R nu m = 16.63 J/K (ln m = 0 at 1 mol/kg) | NOT the model | `Terms.mixingS` formula, `AqueousCaloric.H:124` | ARITHMETIC |
| ions' standard volume 16.62 cm3/mol | NOT the model: Millero 1971 | species records | main |
| H = n_w h*_w + sum n_j h°_j + L | -16 273.5 kJ + (-0.197 kJ) | run `pz1` gives the first part (H -282970.09 J/mol of stream) | main + branch |
| vapour, solid NaCl (K_sp, crystal h) | NOT the model; the solid is refused on the set | 1.2 | waits (E5) |

The one sentence the table is for: L is 12 parts per million of H, and it is 5 % of a heater's duty.

**Sections.**
1. *The chain in one screen.*  Figure 1: the chain of chapter 1 redrawn with the electrolyte names
   (g^E -> gamma_pm and a_w; -> L; -> S^ex; -> C_p^ex; -> V^ex = 0), each arrow labelled with its
   derivative.  No new claim; link to `excess-properties`.
2. *Three changes of ruler.*  Claim: nothing physical changes, only the units of account.
   (a) Composition in molality: gamma(molal) = gamma* x_w.  (b) The reference of an ion is infinite
   dilution in water, because pure liquid Na+ does not exist: the symmetric UNIQUAC value is divided
   by its value at x_w = 1 (`H:51-57`).  (c) Only the neutral combination is measurable: gamma_pm;
   and water's own coefficient is reported as phi because a_w = 0.967 hides in two digits what
   phi = 0.923 shows.  Evidence: the golden rows; x_w = 0.96522 and gamma_w = 1.00213 (ARITHMETIC).
   Figure 2: one horizontal axis of composition carrying the three rulers (x_w, m, a_w) with the
   state marked.  `ionic-solutions` sections 4-5 define molality and the mean coefficient: linked.
3. *Two ranges of force in one sum.*  Claim: the Debye-Hueckel term carries the charges at long
   range and rules the dilute end (slope -A sqrt I); the UNIQUAC terms carry size and neighbours and
   rule the concentrated end.  Evidence: the limiting-law identity (`dev_euq_DHLL` 1.05e-5); gamma_pm
   falls to 0.629 at 1 mol/kg and rises to 0.723 at 3.  Figure 3: ln gamma_pm against sqrt m, model
   and the table's rows; the split into the three terms WAITS (request E2); until then the limiting
   slope is drawn as a line (A from the set record).
4. *The heat: one derivative in temperature, and the heat capacity as the spacing of curves.*
   Claim: L_phi is -R T^2 d/dT of the same function; the gap between its curves at two temperatures,
   divided by the temperature step, is the excess heat capacity.  Evidence: `nacl25_phiL`,
   `nacl50_archer`, `nacl100_archer` CSVs; Parker's 29 rows at 25 degC.  Figure 4: L_phi against m
   at 25, 50 and 100 degC, Parker's points at 25; the gap at 1 mol/kg labelled 42.1 J/(mol K).
   C1049 section 7 keeps "what one function buys"; `electrolyte-temperature` section 1 keeps where
   the temperature dependence comes from.
5. *The entropy.*  Claim: S^ex = (L - G^ex)/T; for this brine, as for ethanol and water, the
   deviation is mostly entropy (G^ex -1918 J, L -197 J).  Evidence: the ledger.  Figure 5: three
   bars.  One paragraph on why the flowsheet computes S as (H - G)/T on the same gamma the
   equilibrium used.
6. *The ledger: what the model does not contain.*  Claim: the model is the smallest column.
   Evidence: the full table; the engine's formula for H; the sources list the door prints.
   Figure 6: the brine heater of `euniquac03` cut into three: water +104.6 kW, the ions' standard
   heat capacity -7.4 kW, the change of L +5.3 kW, total 102.6 kW (golden Q and
   `aqueousReactions_kW`; the ion part is n c_p° dT from the species records; water by difference:
   ARITHMETIC, labelled; it implies 75.36 J/(mol K), the water record's value).  The point: the
   term NOT in the model is larger than the term in it, and of the other sign.
7. *Four equipments, one row each.*  Claim: table 1.3 as a map.  Heater: total H.  Evaporator:
   a_w for the boiling point, L and the water vapour's h for the duty.  Membrane: a_w and V_w for the
   osmotic pressure, G for the least work.  Crystallizer: gamma_pm at saturation against a K_sp the
   model does not carry.  Evidence: for each, the golden rows of the case that runs it today and
   the model it runs on; pi(1 mol/kg) = 45.6 bar against 49.4 bar with phi = 1 (the function of
   `electrolyte-models` section 6, imported, on the golden a_w).  Figure 7: four small flow
   diagrams, each with its equation and an arrow from the ledger row that feeds it, the row colored
   by column (model / elsewhere), and a mark "runs today on" under each.
8. *What a set of numbers is.*  Two sentences and a link to C1049 section 2: the numbers are r, q
   per ion and u0, ut per PAIR of species; each cation-anion pair is fitted to data on that salt.
Limits: one salt, one state; the heat capacity is a difference of two rows, 25 to 50 degC; the
standard-state heat capacity is one number at 25 degC; no volume; no solid; three of the four
equipments are shown on another model's run and say so.

## 4. Figures: what stands behind each

Chapter 1 (all on main; recorded by a new `bin/curate/c1050_excess_rows.py` on the pattern of
`c1040_calorimetry_rows.py`, `--check` re-runs):

| # | runs or files | today |
|---|---|---|
| 1 | `activityCoefficients` at (298.15 K, 0.5); R T sum x ln x on the page | yes |
| 2 | 21 runs, x = 0.025 ... 0.975, 298.15 K | yes |
| 3 | `calorimetryTable.json` `mixingCurve` (290-390 K, x 0.5) + `MEASURED_HE` of `calorimetryFacts.ts` | yes |
| 4 | 11 x at 297.15 / 298.15 / 299.15 K; five measured states at T +/- 1 K (`scripts/etoh.py`, `etoh2.py` are the prototypes) | yes |
| 5 | same rows as 3 and 4 | yes |
| 6 | `propertyPoint` for the pure-liquid rows; `tank01_two_feeds` copied twice (ideal, NRTL) | yes; the outlet rise waits (E6) |

Chapter 2 (branch; on screen after the lot's WASM rebuild):

| # | runs or files | today |
|---|---|---|
| 1, 2, 5 | goldens of `euniquac01` `nacl25_table53` | yes (branch) |
| 3 | `nacl25_table53.csv` + `thomsen2009_table5_3.dat`; A(T) from `Thomsen1996/set.dat` | curve yes; the three-term split waits (E2) |
| 4 | the three CSVs of `euniquac01`, `parker1965_phiL_nacl.dat` | yes (branch) |
| 6 | `euniquac03` goldens `Q_kW`, `aqueousReactions_kW`, `T_out`; species records | yes (branch), as labelled arithmetic; exact after E2 |
| 7 | goldens of `euniquac03`, `evaporator06_nacl_pitzer`, `crystalliser05_nacl_pitzer`, `membrane30_ro_ion_basis_pitzer` | yes, on the models named |
| 8 (waits) | boiling-point elevation, osmotic pressure and a mixer's temperature rise ON THE SET | E3 |
| 9 (waits) | solution heat capacity against a measured table | E4 |
| 10 (waits) | saturation ratio to 6.14 mol/kg on the set | E5 |

## 5. Problems and quiz

Chapter 1, problems (each a decision):
1. *A blending tank, 25 degC.*  From h^E and the pure heat capacities, does the blend need a
   cooler?  Then: the flowsheet mixer returns no rise -- which of the two answers goes in the report,
   and what line of the run log says why?
2. *A feed preheater before a column.*  Two parameter sets with the same boiling points, one with
   h^E = +298 and one -426 J/mol: is the duty error inside the exchanger's margin?  Decide whether
   boiling points alone qualify a pair for an energy balance.
3. *The same pair at 95 degC.*  Using c_p^E, where does the heat change sign, and does the
   "entropy" reading of the azeotrope still hold in the column?
4. *A flow meter billed by volume.*  The model gives v^E = 0.  Decide what must be measured.
Quiz (misconception caught):
1. Positive deviation from Raoult means the mixing absorbs heat.  (g^E and h^E are different slopes)
2. An activity model gives the enthalpy of the mixture.  (only the excess part)
3. h^E is the derivative of g^E in T.  (of g^E/T; the missing 1/T is the entropy)
4. s^E must be measured separately.  (it is a difference of two measured things)
5. A model with no pressure predicts no volume change.  (it predicts nothing about it)
6. A pair that fits boiling points to 0.4 K gives a reliable heat.  (the T-slope was not identified)
7. "Mainly entropic" is a property of the pair.  (of the pair AT a temperature: 155 % at 25 degC,
   33 % at 110 degC)

Chapter 2, problems:
1. *The brine preheater.*  Duty error if L is dropped (5.33 of 102.6 kW) and if the ions' standard
   heat capacity is dropped (7.4 kW the other way): which omission matters, and which package has
   both?
2. *A membrane at 1 mol/kg.*  Osmotic pressure with phi = 1 and with the model (49.4 and 45.6 bar):
   is the difference inside the pump's margin?  Which ledger rows did the answer use?
3. *An evaporator to 4.15 mol/kg.*  The boiling-point elevation takes 4.97 K of a 12.4 K driving
   force (goldens of `evaporator06`): what area is lost?  Which model ran it, and what would the set
   need to run it?
4. *A cooling crystallizer.*  List the three numbers the set lacks (K_sp(T), the crystal's enthalpy,
   the solid's admission).  Decide the model for today.
Quiz:
1. Extended UNIQUAC gives the enthalpy of a brine.  (it gives L; 12 ppm of H, 5 % of a duty)
2. gamma_pm < 1 means the solution gives off heat on dilution.  (composition slope, not T slope)
3. The UNIQUAC value of an ion can be used as it comes.  (symmetric reference; divide by x_w = 1)
4. The water activity is the mole fraction of water.  (0.9673 against 0.9652: gamma_w)
5. No heat-capacity output means the heater ignores it.  (H(T2) - H(T1) carries L(T2) - L(T1))
6. With the ions' parameters known, a new salt needs no data.  (each cation-anion pair is fitted)
7. A model that gives the activities gives the solubility.  (K_sp is a standard-state number)

## 6. Division of work

* `mixture-equilibrium` s.4 and `local-composition` s.1: definition of gamma and g^E -- linked from
  ch.1 s.2, not restated.  `calorimetry` s.8: the molecular reading of the heat of mixing -- keeps
  it; ch.1 s.3 owns the Gibbs-Helmholtz construction and the calorimetry chapter gains a `leadsTo`.
  `fitted-model-limits` "Extrapolation in temperature": keeps the partial molar form and the
  window; ch.1 s.8 is two sentences and a link.  `property-trust`: its passing v^E links to ch.1 s.6.
* `ionic-solutions` s.4-5 (molality, gamma_pm), `isopiestic-method` (phi from a_w, Gibbs-Duhem):
  linked from ch.2 s.2.  `electrolyte-temperature` s.1 and `electrolyte-side-by-side` s.5 (what the
  enthalpy omits on Pitzer and eNRTL packages): linked from ch.2 s.4 and s.6.
* C1049 ("two rulers"): owns the CHOICE of model, the sets, reach and the comparison table.  Ch.2
  owns the CHAIN and the LEDGER of one state and compares no model.  C1049 section 7 shrinks to its
  claim with a link to ch.2 s.4-6; the brine-heater sentence lives once, in ch.2 s.6, and C1049
  quotes the golden through the same data module (`electrolyteLedgerFacts.ts`).  Osmotic pressure:
  the function of `electrolyte-models` s.6, imported by both.

## 7. What must wait, and the requests to the engine owner (in order)

Chapter 1 waits for nothing.  Chapter 2 waits for the lot that lands the model.
* **E1 -- `activityCoefficients` prints g^E, h^E, s^E and c_p^E** (the model's own
  `excessEnthalpy` and its difference).  Unlocks: ch.1 with no differencing in a script.
* **E2 -- the ledger of an aqueous state as an output**: the door's `Terms` (standardH, standardS,
  solventS, mixingS, excessG, relativeH) per kg of water, and the three contributions to ln gamma_pm
  (combinatorial, residual, Debye-Hueckel), from `ionActivity` or an op beside it.  Unlocks: the
  ledger table and figures 3 and 6 of ch.2 as engine rows.
* **E3 -- one witness case per equipment on the set**: an isothermal flash or evaporator giving the
  boiling-point elevation in kelvin, a membrane module, a mixer of two brines.  With it, a defect
  seen on main: a `heater` on ion components with a duty beyond the boiling point returns a liquid
  at 442.77 K, 1 bar, vf 0 (run `pz2`, pitzerHMW, 300 kW on the `pz1` stream) while the isothermal
  flash on the same stream boils near 374 K.
* **E4 -- the heat capacity**: the second temperature derivative and a printed C_p of the solution
  (C1049 R4); `theoryGuide.tex:12783-12785` corrected meanwhile.
* **E5 -- solids on a set with the set's own constants** (C1049 R2): the crystallizer.
* **E6 -- the heat of mixing of a molecular pair fitted to heats**: decide `calorimetricFit true;`
  on ethanol-water (every case that reads the pair moves in enthalpy and entropy: wide reach), and
  the entropy line that today keeps -g^E/T with h^E = 0.
* **E7 -- a volume**: nothing in the set; a note in the Theory Guide that the excess volume is zero
  by construction.

## 8. The strongest objection, and the answer

*"He asked for extended UNIQUAC and the design answers first with ethanol and water on NRTL; the
electrolyte chapter then shows three of its four equipments on Pitzer runs.  The order was not
obeyed."*

Answer.  The question has two halves: how a quantity comes out of a Gibbs function, and what an
equipment needs besides.  The first half has no electrolyte in it, and the only place the tree
holds a measurement for every link is ethanol-water; teaching it there costs the reader nothing he
must unlearn, because section 2 of chapter 2 shows the electrolyte case is the same chain on other
rulers.  The second half is answered on extended UNIQUAC and on one brine, with every model row a
golden of the branch.  That three equipments run today on another model is the engine's state, not
a choice of the design: the ledger shows exactly which rows the set would feed, the "runs today on"
marks change by landing E3 and E5 and by no rewording, and the page never prints a Pitzer number as
if the set had produced it.  If only one chapter may be built, it is chapter 2 with its section 1
expanded from chapter 1's sections 2-5 -- at the cost named under candidate A.

## Facts of the brief that the tree qualifies

1. "L is served, NO heat capacity": true as an output; but a heater on the set does carry the excess
   heat capacity, through L(T_out) - L(T_in) in the enthalpy.  The page says "not printed", not
   "absent".
2. "Flowsheet use through the reactive electrolyte package": that package is on ION components.  The
   evaporator and crystallizer cases of main run on a LUMPED salt with the single-salt Pitzer
   package, a different shape; so "can the engine run an evaporator with the set" is not answered by
   the existence of `evaporator06`.
3. The shipped ethanol-water pair "can give g^E, h^E and T s^E today": by arithmetic on
   `activityCoefficients` runs, yes; in a flowsheet the heat is omitted (1.4).
4. C1049 names its chapter `electrolyte-model-choice`, which is already the id of the tree NODE
   (`curriculumTree.ts:257`): to be settled before either chapter is registered.
5. The primary binaries (218a7608b7) are older than the tree (3f8ff0654d); the scratch numbers of
   1.4 and 1.5 are to be re-recorded by the builder's generator.
