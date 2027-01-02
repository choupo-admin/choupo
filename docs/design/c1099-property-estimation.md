# C1099 -- Estimating physical properties, with the error in sight (design)

Design of the EduTools slice for BACKLOG row C1099, steps 1-4 and 7.  Steps 5 and 6
wait for C1098 and are not designed here beyond their slot.  Tree: branch
`build/c1088`, engine built 2027-01-02.  Every number below was produced by the
command beside it, on copies of shipped cases under
a scratch folder `c1099/` with `CHOUPO_HOME` set to the tree.

Decided before this design (not reopened): `property-origins` takes steps 1, 2, 3;
ONE new chapter in node `property-estimation` takes step 4 and closes with step 7;
`property-trust` unchanged and linked; `kinetic-theory` linked for gases.

---------------------------------------------------------------------------------

## 0. Findings (wrong or missing, before any page is written)

### 0.1 For the engine session

**E1. A liquid viscosity and a liquid density are returned for a solid.**
`10HPhenothiazine` (predicted record, `Tm 457.90` at
`data/standards/components/10HPhenothiazine.dat:15`, viscosity law window 457.9-644.8 K
at `:37-38`) asked at 298.15 K, 160 K below its melting point:
`viscosity_liquid = 0.01393 Pa s`, `rho_liquid_kernel = 1554 kg/m3`, exit 0.  The run
says "the package places this composition in the LIQUID (the saturation pressure ...
is 0.0634119 Pa)" and one advisory: "liquid viscosity evaluated at T = 298.15 K,
OUTSIDE its declared range (457.9 644.8) -- extrapolated, still returned"
(`src/thermo/transport/ChemSepVisc101.cpp:95`).  The announcement is about a
temperature range; nothing says the compound is a solid.  `Tm` stands in 1314 records
and no source file reads it (`grep -rn '"Tm"' src` returns only the element symbol, in
`ElementComposition.cpp:53` and `AtomicWeights.cpp:62`).  Same behaviour on records
without `Tm`: naphthalene 1.909 mPa s, benzoic acid 29.84 mPa s at 298.15 K.
Command: `c1099/probe.sh a1 298.15 10HPhenothiazine` (script in the scratch folder: a
copy of `mixing01_water_acetone`, one `propertyPoint`, `transport { liquid { viscosity { } } }`).

**E2. A liquid viscosity is returned above the critical temperature, where the density
door refuses.**  `perfluoroethane` (`Tc 297.94` at its record `:11`, viscosity window
200-230 K at `:37-38`): at 320 K `viscosity_liquid = 1.207e-04 Pa s`, exit 0, one range
advisory.  At 298.15 K the density of the same compound is refused by name
("it is above its critical temperature (Tc = 297.94 K), where Rackett -- a
saturated-liquid correlation -- describes no liquid").  Two doors, two answers for one state.
Command: `c1099/probe.sh a7 320 perfluoroethane viscosity_liquid`.

**E3. The right refusal for the wrong reason.**  Sucrose (`role nonvolatile`), NaCl
(`role nonvolatile`) and CH4 (`Tc 190.56`, `CH4.dat:21`) are refused with "the record
has no liquidViscosity block, so no law of it prices this property -- add the block
with its source, or name a predictive model for the property".  The remedy invites the
meaningless number of step 1.  The state of the compound is not mentioned.

**E4. Two laws with no window and no source, so an extrapolation is silent.**
`water.dat:245-250` and `ethanol.dat:101-106` hold `andrade` and `vogel` with no `Tmin`,
`Tmax` and no provenance entry (the run prints "window: no window declared; source: no
provenance entry for this law"); the comment above says "fitted to literature mu(T)
over ~10-100 degC".  Water by `Andrade` at 523.15 K is 36 % low (table of section B)
and the run ends with "Nothing was raised on the advisory log -- no extrapolation".

**E5 (observation, not judged here).**  Records carry `[origin=ChemSep v8.3]` and
"ChemSep database import" (`naphthalene.dat:6-10`, and the run's advisory "reviewStatus
interim -- imported, not yet checked against primary sources"); CLAUDE.md section 7 says
no third-party databank values.  The pages must not print a record's method words
verbatim: they name products (`GRAPPA`, the import tags).  The recorder maps them to
the five `origin` words and the three `confidence` words only.

### 0.2 False or outdated statements in `property-origins`

| where | what it says | what is true now |
|---|---|---|
| `gui/src/ui/methods/propertyOriginsLesson.ts:208-212` | "An estimate enters the data by curation, never at run time ... the proposal enters the catalogue only after a person has read and promoted it.  The simulation itself reads curated records only." | 39 100 of the 41 063 files of `data/standards/components/` hold at least one `origin predictive` (`grep -rl "origin *predictive" . \| wc -l`); a run reads them and prints `[predicted]` with each property's confidence (`src/thermo/Database.cpp:274`); the case filters with `acceptedConfidence` (`src/thermo/ThermoPackageBuilder.cpp:2887`, `src/thermo/Database.H:145-160`, `docs/ai/components.md:96-112`) |
| same file, quiz, the two items near `:323` and `:328` of the file (answer "At curation time: written as a reviewable proposal, promoted into the catalogue by a person"; feedback "The simulation reads curated records only") | same claim | same |
| `propertyOriginsLesson.ts:52` (opening) and `:70-85` (section 1) | "Each constant of a component record is of one of three origins" | the record's words are five (`measured`, `fitted`, `literature`, `derived`, `predictive`) and, independently, a `confidence` (`project`, `screening`, `indicative`; absent = not assessed): `docs/ai/components.md:96-103`.  Three KINDS stay a good teaching frame; the page must say they are the reader's frame and show the record's own words |
| `gui/src/ui/methods/PropertyOriginsTool.tsx:125-140` (table `FIELDS`) with lesson `:82-84` "the origin the catalogue's record declares for each in the case of acetone" | origins typed in TypeScript: Tc, Pc, Tb, formation = "measured", groups = "estimated" | `acetone.dat` declares no origin for the constants (`:146-148`: "cross-checked against ... within ~1%", "individual literature value -- primary re-citation pending"); groups are `origin definition`; its `liquidThermalConductivity` is `origin predictive ... confidence screening` (`:131`).  The table is not read from the record: a typed physics/data claim in TypeScript |
| `propertyOriginsLesson.ts:251-253` (limit "Properties of the method") | the temperature laws of an estimated component come from Ambrose-Walton and Rackett | true of an `estimateComponent` proposal; the predicted records of the catalogue carry their own laws with windows (Antoine, `chemsepEq101`, ...) and a stated method per property |
| `propertyOriginsLesson.ts:213-214` | "The entropy at 298.15 K remains a gap of the Joback proposal" | in the predicted records `s_298` is filled, `origin derived; method "joback+element-entropies"` (for example `1012OctadecadienoicAcid.dat`, provenance block) |

### 0.3 Missing data

* Measured liquid-mixture viscosity in the tree: THREE points, water + ethanol at
  298.15 K (x_ethanol 0.1000, 0.3000, 0.5984: 1.923, 2.342, 1.761 mPa s), quoted in
  `tutorials/props/transport/mixing01_water_acetone/system/propsDict` header from Pires,
  Costa, Ferreira et al., J. Chem. Eng. Data (2007), doi 10.1021/je600565m.  The 311
  points behind the fitted pair are NOT stored ("regenerated from the ThermoML archive
  cache ... not stored", `data/curation/batches/mixing_c331/constant/mixingDataset.json`,
  key `note`); the file keeps DOIs, archive hashes and the statistics.
* Measured mixture density in the tree: statistics only
  (`data/curation/batches/density_pilot/baseline/d2_summary.txt:7`: Pecar and Dolecek,
  0.1 MPa, 298.15 K, 53 points, AAD 1.762 %, bias -1.762 %, max 3.300 % at x 0.2502;
  `docs/design/density-pilot-thresholds.md:134-158`).  No point is stored.
* The measured curve with its maximum is therefore not in the tree.  See D.4.
* A measured pure-liquid value OUTSIDE a law's window: none found that is a primary
  and stored.  `tutorials/props/transport/table01_water_viscosity_points/constant/experiments/crcWaterMu.dat`
  is a handbook table (a commercial compilation): not used.  The engine holds the IAPWS
  viscosity release as code, verified on every run
  (`tutorials/props/steam/steam02_water_transport`): that is the reference of section B.

---------------------------------------------------------------------------------

## A. Step 1 -- is there a liquid at this temperature?

Four compounds, one per state, at 298.15 K and 1 bar, each read from its record and
asked for a liquid viscosity through `propertyPoint` (`probe.sh`):

| compound | state at 298.15 K | what the record says | liquid viscosity asked |
|---|---|---|---|
| ethanol | liquid | Psat 7885.1 Pa (printed by the run) | 1.084 mPa s; density 787.5 kg/m3 |
| sucrose | solid, handled dissolved | `role nonvolatile`; `Vliq` is "apparent molar volume in aqueous solution" (`sucrose.dat:28` of the stripped listing); no fusion block ("it never melts cleanly") | refused: no `liquidViscosity` block (E3) |
| methane (`CH4`) | gas above Tc | `Tc 190.56` (`CH4.dat:21`), `role solute` | refused: no block (E3) |
| sodium chloride (`NaCl`) | salt | `role nonvolatile`, `solidPhases`, electrolyte block | refused: no block (E3) |

and the two that break the rule (the page needs one of each):

| compound | state | answer today |
|---|---|---|
| 10H-phenothiazine | solid, `Tm 457.90 K` in the record | 13.93 mPa s and 1554 kg/m3, exit 0, a range advisory (E1) |
| perfluoroethane at 320 K | gas, 22 K above `Tc 297.94 K` | 0.1207 mPa s, exit 0, a range advisory; density refused (E2) |

Design consequence: the page cannot say "the engine refuses".  It says what is true:
the question of state belongs to the person who asks; the record gives the marks
(`Tm`, `Tb`, `Tc`, `role`) and each law gives its window; a number outside the window
is announced and still returned.  The recorder stores for each compound the OUTCOME
(`value` or `refused`, with the engine's sentence) so that the page follows the engine
if E1 or E2 is fixed: both wordings are written, a test holds each, and no sentence of
the page is typed around today's number.

## B. Step 2 -- one pure law, its window, and how wrong it is outside

Water, liquid viscosity, the record's two laws against the IAPWS route of the engine
(`pureFluids { water { method IF97; } }`; viscosity from release R12-08, liquid key at
the saturated liquid, per the header of `steam02_water_transport/system/propsDict`).
Command: copy of `steam02_water_transport`, thirty `propertyPoint` operations, the two
laws selected by `thermo { pureFluids { } transport { liquid { viscosity { model Vogel|Andrade; } } } }`
(`c1099/b1`, 60 bar so that the state is liquid for the two laws).

| T [K] | reference [mPa s] | Vogel (3 numbers) | Andrade (2 numbers) |
|---|---|---|---|
| 273.16 | 1.791 | 1.756 (-2.0 %) | 1.573 (-12.2 %) |
| 283.15 | 1.306 | 1.299 (-0.5 %) | 1.247 (-4.5 %) |
| 298.15 | 0.8900 | 0.8899 (0.0 %) | 0.9066 (+1.9 %) |
| 323.15 | 0.5465 | 0.5451 (-0.3 %) | 0.5688 (+4.1 %) |
| 348.15 | 0.3774 | 0.3765 (-0.2 %) | 0.3816 (+1.1 %) |
| 373.15 | 0.2816 | 0.2819 (+0.1 %) | 0.2701 (-4.1 %) |
| 398.15 | 0.2221 | 0.2234 (+0.6 %) | 0.1997 (-10.1 %) |
| 423.15 | 0.1826 | 0.1846 (+1.1 %) | 0.1529 (-16.3 %) |
| 473.15 | 0.1346 | 0.1375 (+2.2 %) | 0.09767 (-27.4 %) |
| 523.15 | 0.1063 | 0.1107 (+4.1 %) | 0.06795 (-36.1 %) |

What the table teaches: inside the window the record's comment states (about 283 to
373 K) the two-number law is within 4.5 % and the three-number law within 0.5 %; 150 K
above it the first is 36 % low and the second 4 % high.  The FORM of the law decides
how it leaves its window.  The reference is an equation (a formulation with a stated
uncertainty), not a measurement: the page says so.  Caveat to print: the laws are
evaluated at 60 bar and the reference at saturation; the pressure effect is not
measured here and must be stated as a limit, or the recorder must evaluate the
reference at the same state (to be decided by the builder after reading
`src/thermo/iapws/IAPWSTransport.cpp`).  Neither law declares its window (E4): the
window shown on the page is the record's comment, quoted as such.

## C. Step 3 -- the law is missing

Keep the Joback example (acetone by hand, then ethanol and benzene; arithmetic pinned
in `propertyOriginsJoback.ts`, engine side `tutorials/props/estimate/estimate_acetone`
and `estimate_ethanol_benzene`; references as the case files cite them).  No new
measurement.  What changes:

* Section 6 is rewritten (0.2): the catalogue now ships predictions, one record per
  compound, each property with `origin` and `confidence`; a case accepts down to a
  level with `acceptedConfidence`; the run prints `[predicted]`.
* One predicted record is read by the recorder and shown beside acetone's: the
  property, its origin word, its confidence word, and the window of its law.  Candidate:
  `10HPhenothiazine` (all predicted, `screening`; it also serves step 1).
* A predicted record may REFUSE its own estimate: "Tb, Tc, Pc, omega, vapour pressure:
  no value: Joback predicts a boiling point above 700 K, where it runs 87 K high or
  more" (`data/standards/components/1012OctadecadienoicAcid.dat:11`).  The sentence
  teaches the limit of the method better than a third worked compound.  The "87 K"
  has no source in the record: the builder finds where it was measured
  (`docs/design/`, the catalogue's build notes) before the page quotes it; if not found,
  the page quotes only "no value" and the reason in words.
* Counts (records, predicted properties by confidence) are GENERATED by the recorder
  from the folder, never typed (my counts, for the reviewer: method "joback" 112 067
  entries `screening`; the network method 58 116 `screening`, 33 013 `project`, 6 293
  `indicative`; 13 802 records with a `liquidViscosity` block; 1 607 entries "law fitted
  to published measurements").
* The error of a prediction is shown only where the tree holds a measured value with
  its source: the three compounds of the existing figure.  The meaning of `project` is
  quoted from `src/thermo/Database.H:150-151` ("errors within the project tolerance,
  for a prediction on compounds kept out of its fit"); no error figure of the network
  is quoted until a document in the tree gives it.

## D. Step 4 -- the mixing rule and the pair term (the heart)

### D.1 What the engine has

| property | rules | pair term | file |
|---|---|---|---|
| liquid density | additive volumes of the leaves (`idealMixing[...]`), a solution law when a record exists, a measured table when declared | none in additive volumes: no excess volume | `src/thermo/liquidProperty/IdealMixing.cpp`, `DensityResolver.cpp`; `LiquidPropertyDoor.H` (`density(const Request&)`) |
| liquid viscosity | `GrunbergNissan` (default), `logMoleAverage` | `interaction` rows `G_ij(T,x) = A + B/T + (C + D/T)(x_i - x_j)`, each with `source`, `Tmin`, `Tmax`; a pair without a row mixes with G = 0, announced | `src/thermo/transport/LiquidViscosityMixingRule.cpp:47,94,163`; `docs/ai/thermo.md:1405-1436` |

The run prints, for a pair without a row: "missing: water-ethanol, treated as G_ij = 0
(ideal log-mole mixing for that pair; announced by the rule)".

### D.2 The binary: water + ethanol, 298.15 K, 1 bar

Command: copy of `mixing01_water_acetone`, 39 `propertyPoint` operations, pure laws
`Vogel`, three viscosity blocks (`logMoleAverage`; `GrunbergNissan` with no row;
`GrunbergNissan` with the row of `mixing01`), property keys `viscosity_liquid
rho_liquid_kernel` (`c1099/d1`).  The rule with no row equals `logMoleAverage` to four
digits at every composition.

| x_ethanol | density [kg/m3] | viscosity, log-mole average [mPa s] | viscosity, fitted pair [mPa s] | measured viscosity (Pires 2007, in the tree) |
|---|---|---|---|---|
| 0 | 997.0 | 0.8899 | 0.8899 | |
| 0.05 | 966.5 | 0.8987 | 1.216 | |
| 0.10 | 941.6 | 0.9076 | 1.558 | 1.923 (rule -53 %, pair -19 %) |
| 0.20 | 903.3 | 0.9256 | 2.155 | |
| 0.25 | 888.3 | 0.9348 | 2.352 | |
| 0.30 | 875.3 | 0.9440 | 2.460 | 2.342 (rule -60 %, pair +5 %) |
| 0.40 | 853.8 | 0.9628 | 2.418 | |
| 0.50 | 837.0 | 0.9820 | 2.139 | |
| 0.5984 | 823.5 | 1.001 | 1.783 | 1.761 (rule -43 %, pair +1 %) |
| 0.70 | 812.0 | 1.021 | 1.450 | |
| 0.80 | 802.5 | 1.042 | 1.212 | |
| 0.90 | 794.5 | 1.063 | 1.084 | |
| 1 | 787.5 | 1.084 | 1.084 | |

The three engine values at the measured compositions equal the golden of `mixing01`
(`expected:120,133,146,159,172,185`: 0.907574e-3, 1.558262e-3, 0.944049e-3,
2.459511e-3, 1.001213e-3, 1.783139e-3 Pa s).

Density method printed by the run: "{ethanol, water} by
idealMixing[referenceEquation.IAPWS95+anchoredRackett] (origin regressed; not quantified)".

The pair row by hand at x_ethanol 0.30 (i water, j ethanol; A -5.51544, B 2572.66,
C -11.528, D 4515.19): A + B/T = 3.1133; C + D/T = 3.6160; x_i - x_j = 0.40;
G = 4.5597; x_i x_j G = 0.21 x 4.5597 = 0.9575; exp = 2.605; 2.605 x 0.9440 = 2.459
mPa s (engine 2.4595).  The pair term multiplies the simple rule by 2.6.

### D.3 The contrast in one line (all numbers from the tree)

| property, pair | simple rule, mean / max error | with a pair term or a better rule |
|---|---|---|
| density, water + ethanol, 298.15 K, 53 points | 1.76 % / 3.30 % low (`d2_summary.txt:7`) | floor of additive volumes with reference pure volumes 1.75 % / 3.42 %; excess volume -1.078 cm3/mol at x 0.40 (`density-pilot-thresholds.md:152-156`) |
| viscosity, water + ethanol, 311 points, 9 laboratories, 268-328 K | 41.9 % / 72.0 % | 10.2 % / 27.5 %, in-sample |
| viscosity, water + methanol, 59 points | 36.7 % / 61.1 % | 4.3 % / 11.0 % |
| viscosity, ethanol + toluene, 40 points | 14.1 % / 20.5 % | 1.1 % / 3.9 % |

(viscosity rows: `mixingDataset.json`, key `validation`.)  The same kind of rule is
twenty times worse for viscosity with water than for density.  Logic, not data, says
why no average can work: an average of two values lies between them, and the measured
2.342 mPa s is above both pure values (0.890 and 1.084).

### D.4 The measured curve: a slot, filled only after reading

The three points in the tree show the failure and cannot show where the maximum is
(the header of `mixing01` says "near x_ethanol 0.25"; on three points that is a
sentence, not a curve).  Proposed primaries, both already named with DOI in
`mixingDataset.json` and both reporting viscosity AND density of water + ethanol:

1. Pires, Costa, Ferreira, Fonseca, "Viscosity and Density of Water + Ethyl Acetate +
   Ethanol Mixtures at 298.15 and 318.15 K and Atmospheric Pressure", J. Chem. Eng.
   Data (2007), doi 10.1021/je600565m.
2. Gonzalez, Calvar, Gomez, Dominguez, "Density, dynamic viscosity, and derived
   properties of binary mixtures of methanol or ethanol with water, ethyl acetate, and
   methyl acetate at T = (293.15, 298.15, and 303.15) K", J. Chem. Thermodyn. (2007),
   doi 10.1016/j.jct.2007.05.004.

Where: the open ThermoML archive files whose hashes `mixingDataset.json` records, read
through `bin/curate/mixing_fit.py` (the laptop holds the cache; this session did not
look for it).  Rule for the builder: the binary rows of ONE article at 298.15 K, both
properties, are written to `constant/experiments/` of the chapter's case (D.5) with
DOI, table and uncertainty; until then the figure shows the three stored points and
the words "three measured points; the full measured curve is not in the tree yet".
No number from memory.

### D.5 Cases

No new tutorial case is REQUIRED: the recorder runs generated copies of
`mixing01_water_acetone` (curve), `steam02_water_transport` (pure law) and
`column38_klemola_computed_efficiency` (step 7), each held to the shipped golden at the
points they share.  ONE new case becomes necessary only when the measured curve is
read (D.4), because sample data lives in a case (CLAUDE.md section 7):
`tutorials/props/transport/mixing02_water_ethanol_curve` (README, golden, guide rows,
`anchor` rows against the article).  That is its own slice.

## E. Step 7 -- what the error does to the result (column38, measured)

The liquid viscosity of `column38_klemola_computed_efficiency` comes from the
case-local records (`constant/components/*.dat`, law `chemsepEq101`, n-butane's law
stood over the C3-C4 as a stated hypothesis; `thermoPhysPropDict` `transport { liquid {
viscosity { } } }`).  A factor f on the viscosity is `A -> A + ln f` in each record: no
`src/` change.  Done in two copies for f = 1.3 and 0.7 on the eight records that carry
the n-butane law; isopentane's own law (a trace component) was left as shipped -- the
recorder scales all nine.  Command: `choupoSolve .` in `c1099/e0`, `ep`, `em`
(33 s each; base equals the golden: `expected:23,25`).

| quantity | as shipped | viscosity +30 % | viscosity -30 % |
|---|---|---|---|
| N_tL, mean | 5.565 | 4.884 (-12.2 %) | 6.648 (+19.4 %) |
| N_tG, mean | 2.758 | 2.758 (-0.02 %) | 2.759 (+0.03 %) |
| N_tOG, mean | 1.876 | 1.795 (-4.4 %) | 1.981 (+5.6 %) |
| point efficiency E_OG, mean (per weir length) | 0.8467 | 0.8336 (-1.54 %) | 0.8619 (+1.80 %) |
| point efficiency, mean (per path) | 0.9423 | 0.9305 (-1.24 %) | 0.9550 (+1.35 %) |
| Murphree tray efficiency E_MV, mean | 1.2762 | 1.2494 (-2.10 %) | 1.3078 (+2.48 %) |
| light key in the distillate, x_D_LK | 0.924437 | 0.924405 (-0.003 %) | 0.924469 (+0.003 %) |
| reboiler duty [kW] | 10124.4 | 10123.9 (-0.005 %) | 10125.1 (+0.007 %) |

Reading: 30 % in the property becomes 12 to 19 % in the liquid-side transfer units,
1.5 to 1.8 % in the point efficiency, 2.1 to 2.5 % in the tray efficiency and 3 parts
in 100 000 in the product.  The vapor side holds most of the resistance here (N_tG
does not move).  It is a statement about THIS column.

The other session's offer of an engine way to scale a property is not needed for this.

## F. The spine

### F.1 `property-origins` (existing; grows by one section, loses none; target +25 %)

Order after the change: 1 (new), then today's 1-5, then 6 rewritten.  Today's
section 2 (Antoine and the acentric factor) gains the viscosity figure of B as its
"outside the window" example; no new section for it.

| # | question | answer | figure: what the reader changes, what is predicted first | numbers from |
|---|---|---|---|---|
| 1 NEW "Is there a liquid at this temperature?" | Which property can be asked of this compound at this temperature? | A liquid property exists between the melting point and the critical point; a dissolved solid, a gas above its critical temperature and a salt have other properties (a solution's, a gas's, an ion's).  The record gives the marks; a law outside its window still returns a number. | One temperature axis per compound (six rows of A) with the marks of the record and the window of the viscosity law; the reader sets the temperature and says, before the answer shows, whether a liquid viscosity means anything; the answer is the engine's recorded outcome (value with its advisory, or the refusal sentence). | recorder table `states` (A) |
| 2 "Measured, correlated, estimated" (today's 1, shortened) | Where does each number of a record come from? | Three kinds for the reader; the record writes an origin and, separately, a confidence for each property. | Acetone's record beside a predicted record, property by property: origin word, confidence word, window.  READ from the records (replaces the typed `FIELDS`). | recorder table `records` |
| 3 "A law and its window" (today's 2, plus B) | How far can a fitted law be trusted outside its data? | Inside the window the error is the fit's; outside, the form of the law decides: two numbers drift 36 %, three drift 4 %, 150 K above. | Water viscosity, 273-523 K, log scale: reference, two laws, the window shaded; the reader picks a temperature and predicts which law is closer. | recorder table `pureLaw` (B) |
| 4 "Group contribution" (today's 3) | unchanged | | | |
| 5 "Joback relations" (today's 4) | unchanged | | | |
| 6 "Error of an estimate" (today's 5) | unchanged, plus the record that refuses its own estimate (C) | | | existing runs |
| 7 "Predictions in the catalogue" (today's 6, rewritten) | May a run use a predicted value? | Yes, announced, with a confidence the case can refuse; a value below `project` is for a first look. | The `[predicted]` line of one run and the same run with `acceptedConfidence project;` (what becomes absent). | recorder table `accepted`: `probe.sh a1` and the same with the key |

Problems: keep the existing ones; add one on state (given marks and a temperature,
which of four requests has a meaning) and replace the curation-time quiz item.  Links:
`property-trust`, `kinetic-theory` (gases), the new chapter.

### F.2 New chapter `mixture-properties` -- "Properties of a liquid mixture: the rule, the pair and the error"

Seven sections.  Reader: third year, little time.  One binary throughout.

| # | question | answer | figure: what changes, what is predicted first | numbers from |
|---|---|---|---|---|
| 1 "Two properties of one mixture" | Is a mixture property the average of the pure ones? | Only as far as its rule is true; the rule is a model with its own error. | Density and viscosity of water + ethanol at 298.15 K against composition, each divided by water's value, simple rule only; the reader says which of the two will miss the measured points, then shows them. | table `curve` (D.2) |
| 2 "Density: volumes add, nearly" | How far are volumes additive? | Within about 2 % here: 1.76 % low on average, 3.3 % at worst; the mixture shrinks by about 1 cm3/mol at most. | The density curve with the band of the stated error; the reader reads a density backwards into a composition and sees the shift (H.2). | `curve`; `d2_summary.txt:7`; thresholds note |
| 3 "Viscosity: an average cannot have a maximum" | Does the same idea work for viscosity? | No.  The measured value at x 0.30 is 2.342 mPa s, above both pure liquids; the rule gives 0.944 (-60 %). | The viscosity curve of the rule between the two pure values, the measured points above; the reader marks where an average may lie. | `curve`; the three stored points |
| 4 "The pair term" | What must be added? | One term per pair, x_i x_j G, in the logarithm; G is fitted to measured mixtures. | Six recorded curves for a CONSTANT G (0 to 5, engine runs with A = G, B = C = D = 0); the reader picks the G that reaches the height of the maximum and predicts its position; a constant G puts it near the middle, the measured one is nearer the water side, so G must depend on composition: the row of four numbers, by hand at x 0.30 (D.2). | table `constantG` (new runs), `curve` |
| 5 "What the pair costs" | Where do the four numbers come from, and how good are they? | From 311 measured points of nine laboratories between 268 and 328 K; in-sample the mean error falls from 42 % to 10 %, the worst point stays at 27 %; outside the window the number is announced; a pair with no row is mixed with G = 0, announced. | The engine's two announcements as printed; a bar pair per fitted binary (three). | `mixingDataset.json`; run logs |
| 6 "When the simple rule is enough" | Which property, which pair? | Density: nearly always.  Viscosity of two similar liquids: within 15 %.  Viscosity with water: no.  A gas mixture needs no fitted pair (link `kinetic-theory`). | The table of D.3, sorted by error; the reader places a new pair (given only its two names) in a row before the number shows. | D.3 |
| 7 "What the error does to the result" | Does 30 % in a viscosity matter? | It depends on what reads it.  In one column: 12-19 % in the liquid transfer units, 1.5-1.8 % in the point efficiency, 3 in 100 000 in the product. | A chain of four boxes (property, transfer units, efficiency, product); the reader writes a guess for each before the recorded values appear. | table `column38` (E) |

Problems (numbers from the tables, none typed): (1) the log-mole average at x 0.50 from
the two pure values; (2) G at x 0.10 and the viscosity, then its error against 1.923;
(3) the composition error when a density 1.76 % low is read backwards at x 0.25;
(4) from N_tL and N_tG of section 7, which phase holds the resistance.  Last problem,
no formula given: "A pump moves a mixture of water and an alcohol that is not in the
table.  Only the pure viscosities are known.  State what can be said about the
pressure drop, what cannot, and which single measurement would settle it."  Quiz: six
items (average between extremes; announced is not refused; in-sample; window; which
phase; the state question of chapter 1 as a link).

Words: plain, one idea per sentence, no "you", no product names, no method names of
the records beyond origin and confidence.

### F.3 Later (not built now)

Step 5 in `networks-in-thermodynamics`: the network's curve on the axes of section 3
or 4 of F.2.  Step 6 in `model-fitting`: batches hidden whole.  Both after C1098.

## G. Slices, files, owners

Zero physics in TypeScript: every number on a page is a field of a recorded JSON.

| slice | who | files owned | evidence |
|---|---|---|---|
| S1 recorder | Sonnet builder | `bin/curate/c1099_property_rows.py` (new; pattern of `c1088_kinetic_rows.py`: temp copies, `CHOUPO_HOME`, `--check`); `gui/src/ui/methods/propertyOriginsTable.json`, `gui/src/ui/methods/mixturePropertiesTable.json` (new); one line in `bin/curate/generated_artefacts.py` | `--check` reproduces; the shared points equal the goldens of `mixing01` and `column38`; tables `states`, `records`, `pureLaw`, `accepted`, `curve`, `constantG`, `column38`, `statistics` (copied from the two tree files with their paths).  About 2.5 minutes, of which column38 three runs |
| S2 `property-origins` | Sonnet builder | `propertyOriginsLesson.ts`, `PropertyOriginsTool.tsx`, `PropertyOriginsFigures.tsx`, `gui/tests/propertyOriginsTool.test.ts`; `lessonReferences.json` rows | the six rows of 0.2 gone; `FIELDS` read from the table; both outcomes of step 1 tested; growth under a third (today 409 + 465 + 121 lines) |
| S3 new chapter | Sonnet builder | `mixturePropertiesLesson.ts`, `mixturePropertiesFacts.ts`, `MixturePropertiesTool.tsx`, `MixturePropertiesFigures.tsx`, `gui/tests/mixtureProperties.test.ts`; `registry.ts`, `curriculumTree.ts` (node `property-estimation`, after `property-origins`), `MethodsWorkspace.tsx`, `lessonReferences.json`, `gui/tests/lessonQuiz.test.ts` | tests; the page at 1280 px read as pictures by the architect |
| S4 documents | Sonnet builder, after S2 and S3 | `docs/theoryGuide.tex`: new `\label{sec:liquid-mixture-rules-read}` beside `sec:measured-liquid-viscosity` (rule, pair term as implemented, windows, the two announcements, sources: Grunberg and Nissan 1949; Poling, Prausnitz and O'Connell 5th ed. eqs. 9-13.1/2), and a paragraph on state under the predicted tier; `gui/src/case/modelDocs.ts` only if a block link is added; `docs/eduToolsGuide.tex`, `docs/tutorials-catalogue.md`, `docs/ai/edutools.md`, `docs/ai/edutools-concepts.md`; PDFs rebuilt; `BRAIN.md` row | the four acceptance items of CLAUDE.md section 3 |
| S5 (separate, after an article is read) | designer reads, builder builds | `tutorials/props/transport/mixing02_water_ethanol_curve/**` with `constant/experiments/`, README, golden, guide rows | `anchor` rows; the slot of D.4 filled |
| engine, other session | Main | E1-E4 | the recorder's `states` and `pureLaw` tables re-recorded after each fix; pages follow without edits |

Order: S1, then S2 and S3 in parallel (disjoint files except `lessonReferences.json`:
S2 first), then S4.  Reach for validation: text and GUI only (`--gui`, the lesson
gates, `generated_artefacts --check`); no case edited, no `src/` touched.

## H. What is challenged in the request

1. **"30 % in the viscosity moves about 1 % of the point efficiency."**  Measured:
   -1.54 % / +1.80 % (per weir length), -1.24 % / +1.35 % (per path), and the tray
   efficiency -2.10 % / +2.48 %.  The hand value is low by a half, and the effect is
   not symmetric.  The stronger fact is one the request does not name: the product
   moves by 0.003 %.
2. **"The simple rule is enough for density."**  Enough for a pump, not for a
   composition read from a density.  At x_ethanol 0.25 the slope is about -280 kg/m3
   per unit mole fraction (903.3 to 875.3 over 0.10) and 1.76 % of 888 kg/m3 is 15.6
   kg/m3: the composition is misplaced by about 0.056 in mole fraction.  Derived from
   D.2 and `d2_summary.txt:7`; the recorder computes it.
3. **"Without the state there is no property to estimate."**  True, and the engine does
   not hold it today (E1, E2): 13.93 mPa s for a solid 160 K below its melting point.
   The page teaches the rule as the reader's duty and shows the engine's real answer.
4. **"Steps 5 and 6 wait."**  The catalogue already ships network values (97 422
   provenance entries name the network method; 13 802 records carry a liquid-viscosity
   law).  Step 3 therefore already meets them.  Decision here: `property-origins`
   shows only `origin predictive` and the confidence word, and says that how such a
   predictor is built is the subject of a later chapter.
5. **"Viscosity with water has a maximum."**  The tree proves the failure of the rule
   with three measured points and cannot draw the maximum (D.4).  The fitted pair is
   in-sample and still 19 % low at x 0.10: the page must not present the pair's curve
   as the truth.
6. **Step 7 as a general lesson.**  One column where the vapor holds the resistance
   says nothing about a laminar pressure drop, where 30 % in viscosity is 30 % in the
   result.  The last problem of F.2 carries that; no second recorded run is proposed,
   to keep the chapter at seven sections.

## I. Decisions of the architect (2027-01-02)

1. Accepted as designed, S1 to S4.  Rejected alternative: one long chapter for all seven
   steps; it would repeat `property-origins` and hide the mixture, which is the new idea.
2. The measured curve of D.4 stays a slot.  Both articles are in the open archive and were
   found there on this date, and `thirdParty/thermoml/README.md` is explicit: the archive is
   a finding aid, and a value enters only from the original article read by a person.  The
   page shows the three stored points until one of the two articles is in hand.
3. The reference of the pure-water figure is called a reference equation, never a
   measurement; the difference of pressure is a stated limit.
4. The "87 K" of C is not quoted unless its home is found in the tree.
5. Section 1 of `property-origins` shows what the engine answers today and says that a
   number outside the liquid range is the reader's to refuse.  E1 to E4 go to the engine
   session in SESSIONS.md.
6. The pair of D.2 is drawn with its stated error, as a fit and never as the truth.
