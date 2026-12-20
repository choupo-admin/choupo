# C722 -- the notation standard of each branch of the EduTools tree, the edits that reach it, and the gate that holds it

Design, 2026-12-19.  Backlog item C722 ("notação, unidades, sinais e estados
de referência coerentes dentro de cada domínio").  Kind: DESIGN.  Status:
DESIGNED; slice G built; slices A, B, C and D built 2026-12-19; slice Z built 2026-12-20 (963 unit strings in 81 modules, G12 held; 4 rows of `thermoExperimentsLesson` pinned while that file is under edit; the two rows D1, D2 each need a facts function); DECISIONS per branch written 2026-12-20 (last section): D1 and D2 paid, the debt file empty, G13 and three unit keys added to the gate; T open.  It changes no lesson, no number and no physics; it
decides the rule, lists the edits, cuts them into slices that do not overlap,
and specifies the ratchet gate `check_lesson_notation.py` for a builder.

Read on the tree at `1ee2cacc99` (the EduTools branch
`claude/choupo-simulator-new-session-s494v2` merged into the worktree).
Every `module:line` below was read on that tree; a line number is a pointer
for the builder, never a key of the gate (lines move).

The measurement under it: `docs/audits/2026-12-19-c722-notation-census.md`
(written by `bin/curate/c722_notation_census.py`; 142 modules, 6098 glossary
entries).  This design re-read the glossaries with the census's own parser
(`read_entries`) and wider patterns per quantity, and opened the cited lines
of more than a hundred entries by hand (section 7).

## 0. Bad news first

1. **The tree moved after the census.**  The same parser now reads 151
   modules and 6226 entries.  Two modules are in no branch of
   `generated/eduToolsTree.json` and so in no table of the census:
   `heatPumpCycleLesson.ts` (19 entries; it conforms to the rules below) and
   `stagesToHardwareLesson.ts` (3).  The gate must fail on an unplaced module
   instead of skipping it.
2. **The Theory Guide's own notation section is stale and contradicts the
   engine.**  `docs/theoryGuide.tex:1268` ("Notation, units, and basis")
   says heat duty is `Q` in kJ/kmol of feed, pressure in bar and molar flow
   in kmol/h, and that "the simulator does no hidden conversions".  The
   engine prints duty in kW with `+ = added, - = removed`
   (`src/unitOperations/heatTransfer/PhaseChanger.cpp:804`), pressure in Pa
   and stream flow in kmol/s (golden rows of
   `tutorials/steady/power/rankine05_condensing_cycle/expected`: `P 8000000`,
   `F 0.001`, `Q_kW 57.60`).  Not in this item's edit list (it is not a
   lesson); it is its own slice (section 6, slice T) and the table of
   section 2 is what that section must say.
3. **The engine has no single concentration unit.**  `CSTR.cpp:701,944`
   works in mol/m3; `BatchReactor.cpp:450,1463` and `DynamicCSTR.cpp:290`
   in kmol/m3; `ThielePellet.cpp:377-390` prints kmol/m3 and J/kmol;
   `FixedBedAdsorber.cpp:1704-1705,2711` prints mol/m3 and mol/kg.  So "the
   engine's unit" cannot be one unit for the Reaction-engineering branch.
   Decided below: mol/m3 is the glossary unit; where a page shows the number
   a kmol/m3 engine printed, the unit string is the engine's and the `means`
   says so.  A conversion of the displayed number would need a facts
   function and is NOT asked for.
4. **The census's sign conflict in Thermodynamics is a false positive, the
   one in Unit operations is real and the census did not see it.**  "Heat
   received by the system" (`gibbsChemicalPotentialLesson.ts:89`,
   `thermoExperimentsLesson.ts:67-68`) was read as "out of the system"
   (the pattern `from the system|by the gas`); every heat and work gloss of
   the branch is positive INTO the system.  The real one:
   `columnSystemLesson.ts:107` "Heat removed in the condenser, taken
   positive" against `columnNetworkLesson.ts:166` and `fugLesson.ts:354`
   "negative when heat is removed" (the engine's sign), three chapters of the
   same sub-branch, two of them linked.
5. **About half of the census's ranked rows are legitimate**, as its own
   limits say.  Of its 12 ranked conflicts, this design keeps 5 as defects in
   part (1, 2, 3, 7+9, 10+12), declares 4-6 legitimate (dummy letters `y`,
   `k`, `s` reused across steps of two chapters on scaling: an index, a
   coordinate and a statistic are local names, no rule of this item) and 8 a
   false positive (item 4 above).  Row 11 ("adsorbed loading under 32
   symbols") is one symbol `q` with subscripts; the defects inside it are
   two (the capacity's subscript and the unit).
6. **Two edits are not text-only** and are left as pinned debt with the
   facts function named (section 5, D-rows): the dryer's heat in kJ/h
   (`dryerSelectionLesson.ts:391`) and the Thiele chapter's `\Delta H` in
   J/kmol (`thieleLesson.ts:235`) if the page shows the number.
7. **One decision here is taste and the architect may overrule it without
   touching the rest**: the spelling of unit strings (rule N9: the engine's
   ASCII, `m3`, `J/(mol K)`, `-`).  Today 427 entries write `-`, 285
   `dimensionless`, 193 an en dash, 35 an em dash; 279 write `m³`/`m²`, 220
   `m3`/`m2`.  Each module is internally consistent (no module mixes two
   spellings of "dimensionless"), so the reader meets the difference only
   when a link carries him from one chapter to another.
8. No screen was seen.  Symbols also live in SVG labels, table headers and
   prose of the `*Tool.tsx` files, which the census does not read; each slice
   below tells the builder to grep the tool file for the old symbol.

## 1. The rule, and what "branch" means for it

C722: a symbol may change meaning between domains, never inside one.

* The **domain** of a module is the sub-branch of the tree (the node of
  depth 2 under a branch in `generated/eduToolsTree.json`, e.g.
  `unit-operations/separations`), refined to depth 3 where the tree has it
  (`.../separations/distillation`, `/adsorption`, `/membranes`, `/drying`,
  `/absorption-extraction`).  The Unit-operations branch is too wide to be
  one domain (47 modules: `R` is the reflux ratio in distillation, the
  rejection in membranes, the drying rate in drying; all three are the
  letter of the cited texts).
* A rule below is stated per BRANCH and holds in every domain of it unless a
  domain row says otherwise.  A module reached from two domains obeys both.
* A rule constrains the quantities of section 2 only.  Local names (an
  index, an integration variable, a fitted constant `a`, `b`, `A`, `B`) are
  free; the census's same-symbol table (264 rows) is not a debt list.
* **Source units.**  A parameter published in the unit of a cited table
  (a mechanism file in cal, mol, cm3; a group-contribution set in kcal/mol)
  keeps that unit when the `means` names whose unit it is.  These are ALLOW
  rows of the gate with the reason, not debt.
* **Prefix multiples are not conflicts.**  kW against W, kJ/mol against
  J/mol, kJ/kg against J/kg: the unit string names the multiple the page's
  numbers are in.  A change of BASIS is a conflict: per kmol against per mol
  (`kJ/kmol` is written `J/mol`, the same number), per kg against per mol.
  The gas constant is the exception: one unit, no multiple.

## 2. The standard, one screen

Authorities: Smith, Van Ness & Abbott (thermodynamics); Fogler and
Levenspiel (reactors); Bird, Stewart & Lightfoot (transport); Seader &
Henley and Perry (unit operations); Seborg et al. (control); and what the
engine prints (duty kW or W, positive added; molar enthalpy J/mol; stream
flow kmol/s; pressure Pa; loading mol/kg; fixed-bed concentration mol/m3).

| quantity | thermo, balances | reactors | transport | unit operations | design-economics | control | safety |
|---|---|---|---|---|---|---|---|
| heat, amount | `Q`, J | `Q`, J | `Q`, J | `Q`, J (batch only) | - | - | `Q`, J |
| heat, rate (duty) | `\dot Q`, W or kW | `\dot Q` | `\dot Q` | `Q` with a subscript naming the unit (`Q_C`, `Q_R`, `Q_\mathrm{reb}`), W or kW | `Q` (pinch: `Q_\mathrm{H,min}`), kW | `\dot Q` | `\dot Q` |
| heat per amount | `q`, J/mol or J/kg | `q` | `q` | `q` only where no other `q` lives in the domain | `q`, J/kg | - | - |
| heat flux | - | - | `q`, W/m2 | `q`, W/m2 (heat sub-branch only) | - | - | `q`, W/m2 |
| sign | positive INTO the system; work positive into the system | same | same | a duty carries the engine's sign (condenser negative); a magnitude is written `\lvert Q_C\rvert`; the duty of a two-stream exchanger is the heat passed hot to cold, positive | same as unit operations | same as thermo | same as thermo |
| sign stated once, in | `thermodynamicSystemLesson` (`\dot Q`, `\dot W`), `processFormulationLesson` | `reactorBalancesLesson` | - | `columnSystemLesson` (distillation), `heatBetweenTwoStreamsLesson` (heat) | `pinchLesson` | - | `overpressureLesson` |
| enthalpy, entropy, Gibbs energy per amount | lower case `h`, `s`, `g`; the gloss says **molar** (J/mol, J/(mol K)) or **specific** (J/kg, J/(kg K)) and the unit agrees | `h_i`, molar | `h`, molar | `h`; molar in distillation, compression, valves; specific in gas dynamics (nozzle, gas line), drying and humid air (per kg of dry gas, said in the unit) | `h`, molar | - | `\Delta h` specific, `\Delta H` molar |
| the same, extensive | capital `H`, `S`, `G` in J, J/K; a flow is `\dot H`, `\dot S` in W, W/K | `\dot H` | - | stream totals carry no dot in this branch (`F`, `L`, `V`, `Q`, `H` in kW) | `H`, `\Delta H` in kW (the pinch literature) | - | - |
| a change of a named process | capital with the process marked, molar: `\Delta_r H^\circ`, `\Delta_f H^\circ`, `\Delta H_\mathrm{vap}`, `\Delta H_\mathrm{fus}`; J/mol | `\Delta H_\mathrm{rxn}`, J/mol | `\Delta h_{vap}` | `\Delta H_\mathrm{ads}`, `\Delta H_\mathrm{vap}`, J/mol | `\Delta H_\mathrm{rxn}` | - | `\Delta H_\mathrm{r}`, `\Delta H_\mathrm{c}`, `\Delta H_\mathrm{v}` |
| basis of a domain | molar; SPECIFIC in `thermo/pure-fluids-cycles` (steam tables) and in the entry chapter's stream balances | molar | molar | see row above | molar | - | both, by the word |
| gas constant | `R`, J/(mol K), everywhere, no multiple | `R` | `R` | `R`; `R_\mathrm{g}` in a module where `R` is the chapter's own quantity | `R` | `R` | `R` |
| gas constant, mass basis | - | - | - | `R_s`, J/(kg K), only in `compression`, `compressorChoice`; glossed "the gas constant over the molar mass" | - | `R_s` in `faultDiagnosis` | - |
| concentration | `c_i` (molality is `m_i`, mol/kg) | capital `C_A`, `C_i`; mol/m3 | `c`, mol/m3 | lower case `c`, `c_i`; mol/m3; a mass concentration says "mass concentration" and is in kg/m3 or the bench's unit | - | `c` | `c`, in the unit of the limit quoted |
| adsorbed loading | `q_i`, mol/kg | - | - | `q`, `q^{*}`, `q_\mathrm{max}`; mol/kg; `mg/g` only with the conversion in the gloss | - | - | - |
| rate constant | - | `k` (unit by the order, said in the gloss), `k_f`, `k_r`; `A`; `E_a`, J/mol | `k`, 1/s | reaction: `k`; adsorption uptake: `k_\mathrm{LDF}`, 1/s | - | - | `k`, `E_a` |
| time constant | `\tau`, s | `\tau` = space time, s | `\tau`, s | `\tau` where free; a residence time that meets another `\tau` or `\theta` is `t` with a subscript (`t_\mathrm{res}`, `t_L`) | - | `\tau`; `\tau_I`, `\tau_D`; dead time `\theta` | - |
| dimensionless groups | upright two letters, `\mathrm{Re}`, `\mathrm{Pr}`, `\mathrm{Nu}`, `\mathrm{Sc}`, `\mathrm{Sh}`, `\mathrm{Pe}`, `\mathrm{Da}`, `\mathrm{Bi}`, `\mathrm{St}`, `\mathrm{Le}`, `\mathrm{Ma}`, `\mathrm{Ar}`; a variant by subscript (`\mathrm{Pe}_h`, `\mathrm{Re}_t`); Thiele modulus `\phi`; unit `-` | all branches the same |

Computation-and-data and the Reference shelf take the Thermodynamics column
for any of these quantities they show (`R` in J/(mol K) already:
`interiorPointLesson.ts:351`, `propertyTrustLesson.ts:100`,
`openMolecularToolsLesson.ts:525`).

## 3. The rules, each with what it resolves and what it leaves

Line lists are complete for the pattern named, not samples.

### N1. Heat and duty

Rule: section 2, rows 1-6.  Why a dot in some branches and not in others:
the thermodynamics and reactor texts write the first law of an open system
with `\dot Q` and keep `Q` for the heat of a closed process (both appear in
`thermodynamicSystemLesson.ts:104` and `:198`); the unit-operations texts
write `Q_C`, `Q_R` for a duty and no flow carries a dot (`F`, `D`, `B`).
Inside one branch the two never mix.

Resolves:
* a rate written `Q` in a dot branch: `clausGibbsLesson.ts:201` (W),
  `syngasLesson.ts:117` (kW), `reactorBalancesLesson.ts:331` (W),
  `vanHeerdenLesson.ts:75` (`Q_\mathrm{ext}`, W),
  `overpressureLesson.ts:256,291,701` (W), `faultDiagnosisLesson.ts:150`
  (kW; the same module has `Q` = the pump flow in m3/h at `:162`, a clash
  inside one chapter);
* a heat per mole written with the capital: `reactionEnthalpyLesson.ts:199`
  (`Q`, "J per mole of NH3", beside `q_\mathrm{R}`, `q_\mathrm{P}` at
  `:201,203`);
* the sign: `columnSystemLesson.ts:107` ("taken positive") and its
  balance `:150` (`F h_F + Q_R = D h_D + B h_B + Q_C`); the same form in
  `ponchonLesson.ts:154,157,159,172,195`; a sign not said at all in
  `processFormulationLesson.ts:160` (the branch's stated home),
  `dryingBalanceLesson.ts:167,206`;
* a dot in a no-dot branch: `dryerSelectionLesson.ts:391` (`\dot Q`, kJ/h).

Leaves, as legitimate:
* `R` and `G` of the van Heerden diagram (`vanHeerdenLesson.ts:76,106`):
  heat removed and generated, the names the diagram is known by; the gas
  constant of that chapter is `R_\mathrm{g}` (`:198`), rule N3;
* `Q` = volumetric flow in reactors (`levenspielLesson.ts:125`,
  `reactorLadderLesson.ts:262`), membranes (`Q_F`, `Q_P`, `Q_d`),
  compressors and safety (`Q_\mathrm{L}`, `Q_\mathrm{d}`): after this rule
  no heat rate is a bare `Q` in the dot branches, and in Unit operations a
  duty always carries its unit's subscript;
* `Q` = annual production in the economics sub-branch (five chapters, one
  meaning there) against `Q` = duty in energy integration: two domains;
* `q` = feed quality (distillation), loading (adsorption), heat flux (heat),
  Wegstein's coefficient (computation): one meaning per domain;
* `Q` = reaction quotient (`standardStateLesson.ts:354`): marked
  "(derivation)", the only `Q` of that step;
* the area parameters `q_i`, `Q_k` of UNIQUAC and UNIFAC: the models' names;
* pinch's `\Delta H` and `H` in kW (`pinchLesson.ts:123,125,211,325`): the
  literature of the method.

### N2. Enthalpy, entropy, Gibbs energy

Rule: lower case is per amount, capital is extensive; the gloss of a
lower-case `h`, `s`, `g` carries exactly one of the words **molar** or
**specific** (or "partial molar", or "per kilogram of dry gas") and the unit
agrees with the word.  A molar basis is written per mol, never per kmol.

Resolves:
* word against unit: `compressionLesson.ts:140,148,151,153,202` ("specific
  enthalpy/entropy" in J/mol and J/(mol K): the engine's molar values);
* capital for a molar property: `feedStageLesson.ts:153,155,156`
  (`H_V`, `H_F`, `H_L`), `mccabeLesson.ts:232,233,235`,
  `ponchonLesson.ts:82,169,175` (`H` = vapour against `h` = liquid at
  `:81`, the Ponchon-Savarit habit, where the rest of the distillation
  domain writes `h_F`, `h_D`, `h_B`: `columnSystemLesson.ts:159-161`,
  `fugLesson`), `reactorBalancesLesson.ts:332` (`H_j`),
  `howManyPhasesLesson.ts:376` (`G`, "per mole of feed");
* per kmol: `columnSystemLesson.ts:108,109,130,131,132,159,160,161` and
  `columnNetworkLesson.ts:171` (kJ/kmol; the number is the J/mol number);
* an enthalpy flow without its dot in a dot branch:
  `clausGibbsLesson.ts:199,200`, `syngasLesson.ts:119,122`,
  `vanHeerdenLesson.ts:73,74,78`;
* no word in the gloss: `clausGibbsLesson.ts:170,171,174,175,176`,
  `elementPotentialLesson.ts:269`, `equilibriumLandscapesLesson.ts:276,280`,
  `pureFluidStatesLesson.ts:194`, `thermoExperimentsLesson.ts:72`,
  `approachToEquilibriumLesson.ts:89`, `reactorLadderLesson.ts:135`,
  `ponchonLesson.ts:114`, `lavalNozzleLesson.ts:61,62`,
  `dryingBalanceLesson.ts:174,175`, `merkelLesson.ts:210,285,366`,
  `oneFluxManyUnitsLesson.ts:558,559`, `ordersOfMagnitudeLesson.ts:218`;
* the reaction enthalpy under four marks: Thermodynamics takes
  `\Delta_r H^\circ` (already in `reactionEnthalpyLesson`,
  `standardStateLesson`): `equilibriumLandscapesLesson.ts:123,225`
  (`\Delta H_\mathrm{rxn}`), `syngasLesson.ts:202`
  (`\Delta H^\circ_\mathrm{rxn}`); Reaction engineering takes
  `\Delta H_\mathrm{rxn}` (already in `approachToEquilibriumLesson.ts:194`,
  `vanHeerdenLesson.ts:107`): `reactorBalancesLesson.ts:328`
  (`\Delta H_r`), `thieleLesson.ts:235` (`\Delta H`);
* extensive letters with a molar unit in a generic derivation:
  `standardStateLesson.ts:292-298` (`U`, `H`, `S`, `G` in kJ/mol, "an
  amount per mole of the system in the table").

Leaves:
* the two bases in one branch: Thermodynamics is molar and
  `thermo/pure-fluids-cycles` specific (`pureFluidStatesLesson`,
  `rankineCycleLesson`, `heatPumpCycleLesson`: steam tables are per
  kilogram and the engine's IF97 anchors are quoted so); the entry chapter
  `thermodynamicSystemLesson.ts:110` writes stream balances per
  kilogram and says "Specific".  The word in the gloss is what tells the
  student; the gate holds word and unit together;
* `G^{\mathrm{E}}`, `H^{E}`, `\bar h_i^{E}` (`mixtureEquilibriumLesson.ts:185`,
  `propertyTrustLesson.ts:189`, `fittedModelLimitsLesson`): the excess
  property as the cited text writes it; ALLOW rows;
* `S`, `S_t`, `S_r`, `S_v` in J/(mol K) on the Reference shelf
  (`openMolecularToolsLesson.ts:524-532`): the statistical-mechanics
  source's letters; ALLOW rows;
* kJ/mol for formation and reaction enthalpies (`standardStateLesson`,
  `routeScreeningLesson`): a prefix multiple;
* `h` = height, level, head, step size, humidity enthalpy; `s` = Laplace
  variable, slack, sample deviation, sign: other quantities, other domains
  (the census's rows `h`, `s` of section 3.2 are of this kind but for
  `h` molar against `h` specific, which the word settles).

### N3. The gas constant

Rule: `R`, J/(mol K), no multiple and no molar basis but the mole.  In a
module whose own quantity is `R` (reflux ratio, rejection, removal, the
overall pressure ratio, the heat-removal line) the gas constant is
`R_\mathrm{g}`, the one escape symbol.  `R_s` in J/(kg K) is the one
mass-basis symbol, allowed in the modules the table names, glossed as the
gas constant over the molar mass in the first step that uses it.  `R_u`,
`R_v` and the italic `R_g` are not used.

Resolves (the defect the backlog row names: three bases in compression):
* `compressionLesson.ts:356` (`R_\mathrm{u}`, J/(kmol K)); `:162` (`R_s`
  glossed with "8314.462618 J/(kmol K)"); `:321` is `R` = overall pressure
  ratio, so the constant is `R_\mathrm{g}` there;
* `compressorChoiceLesson.ts:232` ("8314.46 J/(kmol K) over the molar
  mass");
* `standardStateLesson.ts:351` (`R` in kJ/(mol K), against `:100` in
  J/(mol K) in the same module);
* `batchAdsorptionLesson.ts:430` (`R_g` italic; `R` is the removal in % at
  `:123,169`);
* `faultDiagnosisLesson.ts:114` (`R_{\mathrm{v}}`, J/(kg K), in
  `\rho_v = \varphi p_{sat}/(R_v (T + 273.15))` at `:111`).

Leaves:
* `thermodynamicSystemLesson.ts:223`: `k`, the Boltzmann constant ("the gas
  constant per molecule").  A census false positive: not a gas constant;
* `cosmoSacTheoryLesson.ts:147` (`R` in kcal/(mol K), "the unit of the
  fitted constants") and `methaneAssemblyLesson.ts:127` (cal/(mol K), the
  mechanism file's `E_a` in cal/mol): source units, ALLOW rows.  Both glosses
  already say whose unit it is;
* already conforming escapes: `vanHeerdenLesson.ts:198`,
  `membraneSeparationLesson.ts:230`;
* every other `R` of the census's `R` row (resistance in ohm, revenue,
  radius, Hansen radius `R_a`, `R_0`, fouling resistances `R_f`, raffinate
  flows `R_j`, retardation `R_f`, drying rate `R`, `R_c`, filter rate,
  resolution `R_s` in `chromatographyLesson.ts:305`, salt rejection `R_s` in
  `ufBenchLesson.ts:78,146`): other quantities; the two `R_s` are in domains
  (adsorption, membranes) where the mass-basis constant is not allowed.

### N4. Concentration

Rule: Reaction engineering writes capital `C_A`, `C_i` (Fogler, Levenspiel);
every other branch lower case `c`.  Glossary unit mol/m3.  A number the
engine printed in kmol/m3 keeps the engine's unit and the gloss says "as the
engine prints it".  A mass concentration says so in the gloss.

Resolves:
* lower case in reactors: `knowKLesson.ts:73,110,111,112,113,117,138,257,258`
  (`c_i`, `c_\mathrm{OH}`, ...), `methaneAssemblyLesson.ts:152,153`,
  `thieleLesson.ts:134` (`c_s`);
* capital in unit operations: `oneFluxManyUnitsLesson.ts:463,465,466,474`
  (`C`, `C_I`, `C_b`, `C_{G,b}`, in a module whose other twelve
  concentrations are lower case);
* two units in one module with no word: `methaneAssemblyLesson.ts:152-153`
  (kmol/m3) against `:224` (mol/cm3);
* a mass concentration with a bare "concentration" gloss:
  `membraneSeparationLesson.ts:115-118` `c_F`, `c_P`, `c_R`, `c_m` (kg/m3) beside
  `c`, `c_b` (kmol/m3) at `:229`; `batchAdsorptionLesson.ts:108,112`
  (mg/L).

Leaves:
* mol/cm3 in `knowKLesson` and `[\mathrm{M}]` in mol/cm3
  (`knowKLesson.ts:224`, `methaneAssemblyLesson.ts:224`): the unit of the
  kinetic tables the chapters read (rate constants in cm3/(mol s)); source
  units, ALLOW rows, once the first gloss names the source;
* kmol/m3 in `batchMembraneLesson` (`:282,284`),
  `equilibriumOrRateBasedLesson.ts:329`, `thieleLesson.ts:134`,
  `membraneSeparationLesson.ts:229`: the engine's printed unit for those
  cases; the gloss gains the words (slices), the unit stays;
* capital `C` for the retained macro-solute in ultrafiltration against
  lower-case `c_s`, `c_p`, `c_t` for the salt and `c_g` for the gel
  (`ufBenchLesson.ts:65,138-145,176-178`, `batchMembraneLesson.ts:512-525`):
  two solutes told apart by the case of the letter, the gel-polarisation
  literature's habit; ALLOW rows.  The census's "four units inside
  Adsorption" and "35 symbols" are mostly this and the bench chapters;
* bench units mg/L, g/L in `adsorptionIsothermsLesson` ("mg/L, g/L or
  mmol/L": the user's own data) and `batchAdsorptionLesson`: legitimate
  when the gloss carries the conversion (N5);
* `c` = speed of sound, discharge coefficient, heat capacity `c_p`, `C` =
  number of components, capacity rate, cost: other quantities.

### N5. Adsorbed loading

Rule: `q`, `q^{*}` (equilibrium), `q_\mathrm{max}` (saturation capacity),
mol/kg (the engine: `FixedBedAdsorber.cpp:1705,2711`).  A bench chapter in
mass units keeps `q` and writes `mg/g`; the FIRST gloss of `q` in that
module then carries the conversion in words ("divided by the molar mass in
g/mol it is the loading in mol/kg").

Resolves:
* the capacity under three names: `breakthroughLesson.ts:197` and the
  formula `:221` (`q_\mathrm{sat}`, `q_\mathrm{sat,i}`),
  `chromatographyLesson.ts:369` (`q_s`), against `q_\mathrm{max}` in
  `adsorptionIsothermsLesson.ts:199`, `adsorptionOperationLesson.ts:113,136`,
  `batchAdsorptionLesson.ts:118`, `adsorbentSelectionLesson.ts:126`;
* mg/g with no conversion: `batchAdsorptionLesson.ts:113` (first `q`;
  sixteen entries follow in mg/g and three in mol/kg at `:433-438` in the
  same module), `adsorptionIsothermsLesson.ts:95` ("mg/g, kg/kg or
  mmol/g").

Leaves:
* `q_{\max}` against `q_\mathrm{max}` (`adsorbentSelectionLesson.ts:126`):
  they render alike; the gate folds `\max` and `\mathrm{max}`;
* `q_i` in `syngasLesson.ts:407` (mol/kg): conforms;
* `W`, `L`, `M` rows of the census's loading pattern ("loading" as a word
  for a flow or a catalyst mass): false positives of the pattern.

### N6. Rate constants

Rule: section 2.  Resolves:
* `processSafetyLesson.ts:381` (`E`, "its apparent activation energy");
* the uptake coefficient of the linear driving force under three names:
  `k_\mathrm{LDF}` (`adsorptionOperationLesson.ts:250`, the engine's key
  `kLDF`), `k_i` (`breakthroughLesson.ts:143`,
  `batchAdsorptionLesson.ts:439`), bare `k` (`breakthroughLesson.ts:318`,
  `chromatographyLesson.ts:86`, `lubScaleupLesson.ts:106`,
  `batchAdsorptionLesson.ts:447`; that module also has `k` = stage index at
  `:213`).

Leaves: `E_a` in cal/mol and `A`, `k` in "cm3, mol, s"
(`methaneAssemblyLesson`, `knowKLesson.ts`): source units; `k` "depends on
the orders" (`levenspielLesson`): the rule's own wording; `k_L a`, film and
mass-transfer coefficients: not in this item (their names are already one
family per domain in the census, section 6.2).

### N7. Time constants

Rule: section 2.  Resolves: `equilibriumOrRateBasedLesson.ts:209`
(`\theta_L`, residence time of the liquid on the tray, in the domain where
`\theta` is Underwood's root: `columnDesignLesson`, `columnNetworkLesson`,
`fugLesson`) becomes `t_L`.

Leaves: `\tau` = ignition delay (`methaneAssemblyLesson`, its own domain);
`\tau` = tolerance, mesh factor (computation; no time constant lives
there); `\tau` = transmissivity (`poolFireLesson`); `\theta` = dimensionless
time (`whatIsTemperatureLesson.ts`), stage cut (membranes), site coverage
(adsorption), area fraction (mixture models); `K_i` = integral gain
(`loopPlacementLesson`, glossed as `K_p` over the integral time); `t_d` =
dead time of a filter cycle (not a process delay); `\tau_k` = a declared
alarm delay (`operatorPanelsLesson`).

### N8. Dimensionless groups

Rule: section 2.  Measured: 58 glosses name a group; the 52 that gloss the group itself
all write `\mathrm{..}` (no `N_{Re}`, no italic pair of letters); the other
six are other quantities whose gloss mentions one (a drag coefficient at a
Reynolds number, a choking pressure).  Nothing to
edit; the gate holds it.  `\mathrm{Pr}` = probability
(`dataReconciliationLesson`) is in a domain with no Prandtl number.

### N9. Unit strings (spelling)

Rule: the engine's ASCII: `m3`, `m2`, `J/(mol K)`, `kg/(m2 s)`, `-` for a
pure number; an absent unit stays absent only for an index or a vector.
Not a conflict by itself (the gate compares normalised units); one
mechanical pass, slice Z.

## 4. Census rows corrected (false positives and legitimate rows)

| census row | reading | why |
|---|---|---|
| 3.2 sign CONFLICT (`clausGibbsLesson.ts:201` into, `gibbsChemicalPotentialLesson.ts:89` out) | false positive | "received by the system from the bath" is into |
| 3.2 `q` `thermoExperimentsLesson.ts:67`, `w` `:68` (out) | false positive | "received by the gas" |
| 3.2 `\dot Q_c` `rankineCycleLesson.ts:105` (out) | false positive | "negative: rejected" IS the into-positive convention |
| ranked 8 (`vanHeerdenLesson.ts:75` into, `:76` out) | legitimate | `R` is the heat-REMOVAL line of the diagram, by name |
| 3.2 gas constant `k` (`thermodynamicSystemLesson.ts:223`) | false positive | Boltzmann constant |
| 3.2 temperature in `m` (`pcSaftTheoryLesson.ts:115`), symbols `a_{ij}`, `b_{12}`, `d_i` | false positive | "temperature-dependent ..." parameters matched `^temperature` |
| 3.2 volume in `MPa`, symbols `r_i`, `\phi_i` | false positive | volume PARAMETERS and volume fractions |
| 3.2 efficiency under 4 symbols | legitimate | four different efficiencies, each subscripted |
| 3.2 mole fraction under 32 symbols | legitimate | `x`, `y`, `z` with subscripts |
| 3.2 molar flow `n_{\ce{H2}}` in kmol/h against `\dot n` in mol/s | real, not in this item | flows are outside the eight quantities asked; listed for a later pass |
| ranked 4, 5, 6 (`y`, `k`, `s` in transport) | legitimate | local names in two chapters on scaling |
| ranked 11 (loading under 32 symbols) | mostly legitimate | one `q` with subscripts; defects are N5's two |
| ranked 10 (concentration under 35 symbols) | mostly legitimate | subscripts; defects are N4's |
| 6.2 `R` same symbol, unit operations | legitimate by domain | N3 |

## 5. Edit lists, in slices that do not overlap

Every edit is `sym`, `unit` or `means` text, and the same symbol where it
appears in that module's `formula`, `eq`, `body`, `note` strings and in the
paired `*Tool.tsx` (labels, table headers, SVG text): grep the old symbol in
both files before the commit.  No number moves.  No physics.  Each builder:
`edutools-builder-brief.md` sections 0, 4, 5; run
`check_lesson_symbols.py` (a renamed symbol must stay glossed),
`check_lesson_notation.py` and delete the debt rows the slice closed
(never `--write` over another slice's rows); the tests of each module
touched.  Slices A to D run in parallel after slice G; Z and T after them.

### Slice G (first, one builder, Sonnet): the gate, section 6.

### Slice A: thermodynamics, balances and one transport line (11 modules)

| module | edit |
|---|---|
| `processFormulationLesson` | `:160` means gains "positive into the system" |
| `clausGibbsLesson` | `:201` `Q` -> `\dot Q`; `:199,200` `H_{out}`, `H_{in}` -> `\dot H_{...}`; `:170,171,174,175,176` gloss gains "molar" |
| `syngasLesson` | `:117` `Q` -> `\dot Q`; `:119,122` -> `\dot H_\mathrm{out}`, `\dot H_\mathrm{in}`; `:202` -> `\Delta_r H^\circ` |
| `reactionEnthalpyLesson` | `:199` `Q` -> `q`, unit "J/mol" with "of ammonia made" kept in the means |
| `equilibriumLandscapesLesson` | `:123,225` -> `\Delta_r H`; `:276,280` gloss gains "molar" |
| `standardStateLesson` | `:351` unit -> `J/(mol K)`, means gains "divided by 1000 where the energies of the step are in kJ/mol"; `:292-298`: if the step's table shows per-mole values, the letters become `u`, `h`, `s`, `g`, `v` with "molar"; else units `J`, `J/K`, `m3` and the parenthesis goes (the builder reads the step and says which) |
| `howManyPhasesLesson` | `:376` `G` -> `g` ("molar Gibbs energy of mixing"), merged with the `g` of `:133` if it is the same quantity |
| `pureFluidStatesLesson` | `:194` gloss gains "specific" |
| `thermoExperimentsLesson` | `:72` gloss gains "molar" |
| `elementPotentialLesson` | `:269` gloss gains "molar" |
| `ordersOfMagnitudeLesson` (transport) | `:218` gloss gains "molar" |

### Slice B: reactors, safety, control (10 modules)

| module | edit |
|---|---|
| `reactorBalancesLesson` | `:331` `Q` -> `\dot Q` (keep "negative when heat is removed", add "positive into the reactor"); `:332` `H_j` -> `h_j`; `:328` `\Delta H_r` -> `\Delta H_\mathrm{rxn}` |
| `vanHeerdenLesson` | `:75` -> `\dot Q_\mathrm{ext}`; `:73,74,78` -> `\dot H_\mathrm{out}`, `\dot H_\mathrm{in}`, `\dot H`; `R`, `G`, `R_\mathrm{g}` stay |
| `knowKLesson` | `:73,110,111,112,113,117,138,257,258` `c` -> `C` (same subscripts); `:73` means gains "in mol/cm3, the unit of the kinetic tables read here" |
| `methaneAssemblyLesson` | `:152,153` `c` -> `C`, means gains "in kmol/m3 as the engine prints it"; `:224` means gains "in mol/cm3, the mechanism file's unit" |
| `thieleLesson` | `:134` `c_s` -> `C_s`, means gains "in kmol/m3 as the engine prints it"; `:235` `\Delta H` -> `\Delta H_\mathrm{rxn}`; its unit J/kmol stays as debt row D2 unless no number is shown, then "J/mol" |
| `approachToEquilibriumLesson` | `:89` gloss gains "molar" |
| `reactorLadderLesson` | `:135` gloss gains "molar" |
| `overpressureLesson` | `:256,291,701` `Q`, `Q_\mathrm{c}`, `Q_\mathrm{r}` -> `\dot Q`, `\dot Q_\mathrm{c}`, `\dot Q_\mathrm{r}`; the first gains "positive into the liquid" |
| `processSafetyLesson` | `:381` `E` -> `E_a` |
| `faultDiagnosisLesson` | `:150` `Q` -> `\dot Q`; `:111,114` `R_{\mathrm{v}}` -> `R_s`, means "specific gas constant of water vapour: the gas constant R over the molar mass of water" |

### Slice C: unit operations but adsorption and membranes (13 modules)

| module | edit |
|---|---|
| `columnSystemLesson` | `:108,109,130,131,132,159,160,161` unit `kJ/kmol` -> `J/mol`; `:107` and the balances that use it (`:150` and its derivation): `Q_C` -> `\lvert Q_C\rvert`, means "magnitude of the condenser duty; the engine prints Q_C negative, heat removed"; `:129` gains "positive: heat added" (the sign's home in distillation) |
| `columnNetworkLesson` | `:171` unit -> `J/mol` |
| `feedStageLesson` | `:153,155,156` `H_V`, `H_F`, `H_L` -> `h_V`, `h_F`, `h_L` |
| `mccabeLesson` | `:232,233,235` -> `h_F`, `h_{L,\mathrm{sat}}`, `h_{V,\mathrm{sat}}` |
| `ponchonLesson` | `:81` `h` -> `h_L`, `:82` `H` -> `h_V`, `:169,175` `H_{n+1}`, `H_1` -> `h_{V,n+1}`, `h_{V,1}` and the liquid `h_n` -> `h_{L,n}`; `:154,157,159,195` `Q_C` -> `\lvert Q_C\rvert` with the means of `:172` as in columnSystem; `:114` gains "molar"; the diagram's axis label in `PonchonTool.tsx` if it prints `H, h` |
| `equilibriumOrRateBasedLesson` | `:209` `\theta_L` -> `t_L`; `:329` means gains "in kmol/m3 as the engine prints it" |
| `compressionLesson` | `:140,148,151,153,202` "specific" -> "molar"; `:356` `R_\mathrm{u}` -> `R_\mathrm{g}`, unit `J/(mol K)`, means "the gas constant, 8.314462618 J/(mol K); with the molar mass in kg/kmol the engine uses it as 8314.462618 J/(kmol K)"; `:162` means "the specific gas constant: the gas constant over the molar mass of the gas" |
| `compressorChoiceLesson` | `:232` means "the specific gas constant: the gas constant over the molar mass" (the kmol figure goes) |
| `lavalNozzleLesson` | `:61,62` gloss gains "specific" |
| `dryingBalanceLesson` | `:167,206` means gains the sign as the engine's report prints it (read the case's unit report; a magnitude is written with bars); `:174,175` gain "specific ... per kilogram of dry gas" |
| `dryerSelectionLesson` | `:391` `\dot Q` -> `Q`; unit kJ/h stays as debt row D1 |
| `merkelLesson` | `:210,285,366` gloss gains "specific ... per kilogram of dry air" |
| `oneFluxManyUnitsLesson` | `:463,465,466,474` `C`, `C_I`, `C_b`, `C_{G,b}` -> `c`, `c_I`, `c_b`, `c_{G,b}` (if `c` of `:136` is in scope of the same step, `c_f` for the film value); `:558,559` gain "specific ... per kilogram of dry air" |

### Slice D: adsorption and membranes (7 modules)

| module | edit |
|---|---|
| `adsorptionIsothermsLesson` | `:95` (the first `q`, "mg/g, kg/kg or mmol/g"): means gains "divided by the molar mass it is the loading in mol/kg, the engine's unit" |
| `batchAdsorptionLesson` | `:113` the same sentence; `:108` "mass concentration"; `:430` `R_g` -> `R_\mathrm{g}`; `:439` `k_i` -> `k_{\mathrm{LDF},i}`; `:447` and formula `:426`, text `:416` `k` -> `k_\mathrm{LDF}` |
| `breakthroughLesson` | `:197`, `:221` `q_\mathrm{sat}` -> `q_\mathrm{max}` (and `q_\mathrm{sat,i}` -> `q_{\mathrm{max},i}`); `:143` `k_i` -> `k_{\mathrm{LDF},i}`; `:318` `k` -> `k_\mathrm{LDF}` |
| `chromatographyLesson` | `:369` `q_s` -> `q_\mathrm{max}`; `:86` `k` -> `k_\mathrm{LDF}` |
| `lubScaleupLesson` | `:106` `k` -> `k_\mathrm{LDF}` |
| `membraneSeparationLesson` | `:115,116,117,118` `c_F`, `c_P`, `c_R`, `c_m` (kg/m3): means "mass concentration ..."; `:229` means gains "in kmol/m3 as the engine prints it" |
| `batchMembraneLesson` | `:138` means gains "in kmol/m3 as the engine prints it" (first use only) |

### Debt rows no slice closes (text cannot)

| id | where | why it stays | what closes it |
|---|---|---|---|
| D1 | `dryerSelectionLesson.ts:391`, kJ/h | the page's number is in kJ/h | the facts function that reads the dryer's energy (in `dryerSelection`'s tool or facts module) returns kW; a test holds the old number over 3600 equal to the new |
| D2 | `thieleLesson.ts:235`, J/kmol | the engine's key unit (`ThielePellet.cpp:377`) | if a value is displayed, the chapter's facts reader divides by 1000 in ONE function marked `page`; else text only (slice B) |

### Slice Z (last, serial, one builder): unit spelling, by script

A one-off `bin/curate/c722_unit_spelling.py` rewrites `unit: "..."` strings
only: `³`->`3`, `²`->`2`, `^3`->`3`, `^2`->`2`, `·` and `.` between unit
factors -> space, `dimensionless`, `–`, `—`, `none` -> `-`.  It prints the
count per module and refuses a string it does not recognise.  Then N9 of the
gate is switched from "debt" to "held".  Measured today: 919 entries in 76 modules, which
is why it runs alone after A to D have landed.  Tests that compare a unit
string are in its reach (`grep -rn "m³\|dimensionless" gui/tests`).

### Slice T (after G): the Theory Guide's notation section

`docs/theoryGuide.tex:1268-1296` rewritten to the table of section 2 and
the engine's printed units, with the sign sentence of `:6337` moved or
cited; PDFs by the architect.  Text only; gates that read the guide.

## 6. The gate: `bin/curate/check_lesson_notation.py`

**The defect it would have caught**: the compression chapter with the gas
constant on three bases (`R`, `R_s`, `R_\mathrm{u}` in J/(kmol K);
backlog C722, measured 12-15), and the condenser duty positive in one
distillation chapter and negative in the two it links to.

**Reads** (text only, seconds, a PRE row of `bin/curate/suite_lanes.txt`
beside `check_lesson_symbols.py`; a call in `bin/runTests` next to that
gate's):
* every `{ sym, means, unit }` entry through the census's `read_entries`
  (moved into a small shared module `bin/curate/lesson_glossary.py` that
  both import; the gate FAILS when an entry is not parsed, where the census
  counts it as skipped);
* the module -> tool pairing (`derive_pairing`) and tool -> domain from
  `generated/eduToolsTree.json`; a module in no domain FAILS unless listed
  in the table as `unplaced` with a domain assigned by hand;
* `bin/curate/lesson_notation_table.tsv`, the per-branch table of section 2
  as data: `domain-prefix | rule | key | value`, the longest matching prefix
  winning (`unit-operations` < `unit-operations/separations/adsorption`).
  Keys: `heat_rate_symbol` (`dotQ` or `Q`), `basis` (`molar`, `specific`,
  `word`), `concentration_case` (`upper`, `lower`), `sign_home` (module),
  `Rs_modules`, `Rg_modules` (derived: a module that glosses another `R`).

**Holds** (each a pure function of one entry and its domain; quantities are
recognised by the patterns named, the same ones for every module):

| id | fires when |
|---|---|
| G1 | means has "gas constant" (not "per molecule", not "specific gas constant") and the symbol is not `R` or `R_\mathrm{g}`, or the unit is not J/(mol K); `R_\mathrm{g}` in a module with no other `R` |
| G2 | "specific gas constant" and the symbol is not `R_s`, or the unit is not J/(kg K), or the module is not in `Rs_modules`, or the means lacks "molar mass" |
| G3 | "molar enthalpy/entropy/Gibbs/volume/heat capacity" with a unit not per mol (per kmol fires); "specific ..." with a unit not per kg |
| G4 | a lower-case `h`, `s`, `g` (with any subscript, no `\Delta`) glossed as enthalpy, entropy or Gibbs energy with neither "molar" nor "specific" nor "partial molar" nor "per kilogram"; or with the word that is not the domain's `basis` when the basis is not `word` |
| G5 | a capital `H`, `S`, `G` (no `\Delta`, no superscript E or R) glossed as enthalpy, entropy, Gibbs energy with a unit per mol or per kg; or with a unit W, kW, W/K and no `\dot` in a `dotQ` domain |
| G6 | means begins with heat or duty, the unit is W or kW, and the symbol's case of dot is not the domain's `heat_rate_symbol`; unit J/mol or J/kg and the letter is capital |
| G7 | a heat, duty or work gloss says "taken positive" of something removed, "positive out", "positive when removed"; or the `sign_home` module has no heat gloss with "positive into", "positive: heat added" or "negative when heat is removed" |
| G8 | means begins with "(molar/bulk/feed/...) concentration", the unit is a molar concentration, and the first letter is not the domain's case (`[\mathrm{M}]` exempt); the unit is not mol/m3 and the means lacks "as the engine prints it" or an ALLOW row |
| G9 | means has "loading" or "adsorbed" and the symbol starts with `q`: the unit is not mol/kg and the means lacks "mol/kg"; a "saturation"/"capacity" loading whose subscript is not `max` (`\max` folded) |
| G10 | "activation energy" and the symbol is not `E_a` or `E_\mathrm{app}`; "linear driving force" / "linear-driving-force" and the symbol does not start with `k_\mathrm{LDF}` or `k_{\mathrm{LDF}` |
| G11 | the means BEGINS with a group's name (Reynolds, Prandtl, Nusselt, Schmidt, Sherwood, Peclet, Damkohler, Biot, Stanton, Lewis, Mach, Archimedes, Froude, Weber, Grashof, Fourier, Hatta number) whose symbol is not its `\mathrm{..}` pair, or whose unit is not a pure number; in the control branch "dead time" not `\theta`, "integral time" not `\tau_I`, "time constant" not `\tau` |
| G12 | (held after slice Z) a unit string outside the canonical spelling |

**Two side files, both sorted, one row per line so that parallel slices
only delete lines of their own modules:**
* `bin/curate/lesson_notation_debt.tsv`: `module | rule | symbol | unit |
  reason`.  Keyed by module, rule and canonical symbol, never by line.
  Written once by slice G from the tree as it is (expected: the edit lists
  of section 5 and D1, D2; G12 is counted, not pinned row by row, until
  slice Z: 919 entries today).
* `bin/curate/lesson_notation_allowed.tsv`: same key plus the reason; the
  legitimate rows of section 3 (source units, `G^E`, the ultrafiltration
  `C`, the Reference shelf's `S`).  A row here is a decision, not debt.

**The ratchet**:
* a violation in neither file FAILS (new debt);
* a debt row that no entry matches any more FAILS ("paid: delete the row"),
  so the file only shrinks and never keeps a ghost;
* an allowed row that matches nothing FAILS the same way;
* `--write` rewrites the debt file and REFUSES if the new file has a row the
  old one lacked, unless `--grow "<reason>"` is given; the reason is written
  in the row and the OK line prints the count of grown rows for the commit
  message;
* the OK line prints: modules, entries, debt rows, allowed rows, and the
  debt at the last tag is not compared (the file's own history is the
  ratchet).

**Self-test** (`--selftest`, in the nightly gate-of-gates lane, not the
suite): six synthetic entries, one per family (gas constant in J/(kmol K),
"specific enthalpy" in J/mol, `Q` in kW in a `dotQ` domain, `C_A` in a
`lower` domain, `q` in mg/g without the conversion, `N_{Re}`), each must
fire exactly its rule, and their conforming twins must not.

**Not held, said in the gate's header**: a symbol in prose, in an SVG label
or in a formula with no gloss change (the symbol gate ties formulas to
glosses, so a renamed gloss with a stale formula fails THERE); quantities
outside the twelve rules; whether a displayed number is in the unit its
gloss names (that is `check_one_number`'s side).

Documentation in slice G: a paragraph in the EduTools Guide's section on
the lesson gates, `docs/ai` gate list, counts regenerated
(`gen_brain_facts.py`: the gate count moves), `REUSE.toml` rows for the two
`.tsv`.

## 7. What was opened by hand

More than a hundred glossary lines in about 45 modules, each at the census's or this design's
`module:line`, among them every line quoted in sections 0, 3 and 4.  Read
and CONFIRMED as defects: `compressionLesson.ts:151,162,356`,
`compressorChoiceLesson.ts:232`, `standardStateLesson.ts:100,351`,
`columnSystemLesson.ts:107,150,159-161`, `columnNetworkLesson.ts:166,171`,
`fugLesson.ts:354`, `ponchonLesson.ts:81,82,154,172`,
`feedStageLesson.ts:153-156`, `mccabeLesson.ts:232-235`,
`reactorBalancesLesson.ts:328,331,332`, `clausGibbsLesson.ts:199,201`,
`syngasLesson.ts:117,119`, `reactionEnthalpyLesson.ts:199`,
`faultDiagnosisLesson.ts:111,114,150,162`, `knowKLesson.ts:73`,
`methaneAssemblyLesson.ts:152,153,224`, `thieleLesson.ts:134,235`,
`oneFluxManyUnitsLesson.ts:463-474`, `batchAdsorptionLesson.ts:113,213,430,439,447`,
`breakthroughLesson.ts:143,197,318`, `chromatographyLesson.ts:86,369`,
`lubScaleupLesson.ts:106`, `processSafetyLesson.ts:381`,
`overpressureLesson.ts:256`, `dryerSelectionLesson.ts:391`,
`equilibriumOrRateBasedLesson.ts:209,329`, `howManyPhasesLesson.ts:376`.
Read and found LEGITIMATE or a false positive of the census:
`thermodynamicSystemLesson.ts:104,110,198,199,223,285`,
`gibbsChemicalPotentialLesson.ts:89`, `thermoExperimentsLesson.ts:67,68`,
`rankineCycleLesson.ts:81,82,84,105,135`, `vanHeerdenLesson.ts:76,106,198`,
`cosmoSacTheoryLesson.ts:147`, `methaneAssemblyLesson.ts:127`,
`membraneSeparationLesson.ts:114,230`, `batchMembraneLesson.ts:285,512,525`,
`ufBenchLesson.ts:64,65,78,105,146`, `chromatographyLesson.ts:305`,
`levenspielLesson.ts:118,122,125`, `adsorbentSelectionLesson.ts:125,126,133`,
`epsilonNtuLesson.ts:188`, `pinchLesson.ts:211,248`,
`utilitiesHeatLesson.ts:197`, `gasLineLesson.ts:132,264`,
`lavalNozzleLesson.ts:116`, `poolFireLesson.ts:209,351`,
`adsorptionOperationLesson.ts:113,138,250,252`.

Engine facts read: duty sign and unit `PhaseChanger.cpp:804`; turbine work
negative, Theory Guide `:6337-6338`; concentration units `CSTR.cpp:701,944`,
`BatchReactor.cpp:450,1463`, `DynamicCSTR.cpp:290`,
`ThielePellet.cpp:377-390`; fixed bed `FixedBedAdsorber.cpp:1704-1705,2711`;
bracketed units printed across `src/` counted (kmol/s 36, Pa 28, W 21,
J/mol 19, kW 14, mol/kg 13).

## 8. Rejected alternatives

* **One notation for the whole tree.**  Rejected: the branches cite
  different texts and the student will open them; `Q_C` in Seader & Henley
  and `\dot Q` in Smith, Van Ness & Abbott are both what he will read.  The
  item's own rule allows the change between domains.
* **Capital `H` molar as in Smith, Van Ness & Abbott.**  Rejected on the
  count: of the 74 enthalpy, entropy and Gibbs-energy glosses with a
  per-mole unit, 54 are lower case and 20 capital, and capital-for-extensive lets one letter rule cover steam tables
  (specific) and mixtures (molar) with the word deciding.
* **Converting every displayed number to one unit per branch.**  Rejected
  for this item: it is physics-adjacent work in facts modules (section 0,
  items 3 and 6); the text states the engine's unit instead.
* **A gate that clusters meanings as the census does.**  Rejected: about
  half its worst hits are legitimate; a gate must not need a reader.  The
  gate holds twelve narrow rules on named quantities and the census stays a
  measurement re-run by hand.
* **Line-keyed debt.**  Rejected: every unrelated edit would move the keys.

## Decisions 2026-12-20

The reference notation of each branch, decided on the tree at `3fe7190a5b`
plus the EduTools branch (162 modules, 6517 glossary entries; census re-run:
`docs/audits/2026-12-20-c722-notation-census.md`).  One symbol per quantity
and one meaning per symbol INSIDE a branch; a letter may change meaning
between branches.  Where a page shows engine numbers, the engine's printed
name and unit win and the gloss says so ("as the engine prints it").  Every
row is held by `bin/curate/check_lesson_notation.py` through the rule and the
key of `bin/curate/lesson_notation_table.tsv` named in the last column; the
debt file is EMPTY since this date and the allowed file lists the decisions
that are exceptions (13 rows, each with its reason).

| branch (domain prefix) | heat: amount, rate, per amount | sign of heat and work | `h`, `s`, `g` per amount | concentration | adsorbed loading | gas constant | held by |
|---|---|---|---|---|---|---|---|
| How Choupo works (`how-choupo-works`) | `Q` J; `\dot Q` W or kW | positive into the system | lower case, molar, J/mol | `c`, mol/m3 | - | `R`, J/(mol K) | G1, G4, G6 (`*` rows) |
| 1. Balances (`balances`) | `\dot Q`, kW | positive into the system; stated in `processFormulationLesson` | lower case; molar | `c_i`, mol/m3 | - | `R`, J/(mol K) | G6, G7 `sign_home` |
| 2. Thermodynamics, first chapters (`thermo/thermodynamics`) | `Q` J; `\dot Q` W or kW; `q` J/mol | positive into the system; stated in `thermodynamicSystemLesson` | lower case; the gloss says molar (J/mol) or specific (J/kg, kJ/kg) and the unit agrees; capital `H`, `S`, `G` extensive (J, J/K) | `c_i`, mol/m3; molality `m_i`, mol/kg | - | `R`, J/(mol K) | G3, G4 `basis word`, G5, G6, G7 |
| 2. Pure fluids and cycles (`thermo/pure-fluids-cycles`) | `\dot Q` with the device as subscript (`\dot Q_\mathrm{b}`, `\dot Q_\mathrm{c}`, `\dot Q_\mathrm{e}`), kW; `q` kJ/kg | positive into the fluid; a rejected heat is negative and the gloss says it | SPECIFIC, J/kg or kJ/kg (steam tables and the reference equations print per kilogram) | - | - | `R`, J/(mol K) | G4 `basis specific`, G6 |
| 2. Mixtures, phase and chemical equilibrium, electrolytes (`thermo/mixtures-phase-equilibrium`, `thermo/chemical-equilibrium`, `thermo/electrolyte-solutions`) | `\dot Q` W or kW; `q` J/mol | positive into the system | MOLAR, J/mol and J/(mol K) (kJ/mol where the page's numbers are in it); a change of a named process is capital with the process marked (`\Delta_r H^\circ`, `\Delta H_\mathrm{fus}`), J/mol | `c_i`, mol/m3; molality `m_i`, mol/kg | `q_i`, mol/kg | `R`, J/(mol K); source units of a fitted set are ALLOWED rows (`cosmoSacTheoryLesson`) | G1, G3, G4 `basis molar`, G5 |
| 3. Transport (`transport`) | `\dot Q` W; heat flux `q`, W/m2 | positive into the system | molar; `\Delta h_{vap}`, J/mol | lower case `c`, `c_A`; mol/m3; kmol/m3 only "as the engine prints it" | - | `R`, J/(mol K) | G6, G8 `concentration_case lower`, `concentration_unit` |
| 4. Reaction engineering (`reactors`) | `\dot Q`, W or kW; in the van Heerden chapter `G` and `R` are the heat generated and the heat removed, both positive (the letters of the diagram), and the gas constant there is `R_\mathrm{g}` | positive into the reactor; stated in `reactorBalancesLesson` | `h_i` molar, J/mol; `\Delta H_\mathrm{rxn}` per mole, J/mol or kJ/mol (the pellet case key in J/kmol is converted by ONE page function, `heatOfReactionKJPerMol`) | CAPITAL `C_A`, `C_i`; mol/m3; kmol/m3 only "as the engine prints it"; mol/cm3 of a cited kinetic table is an ALLOWED row | - | `R`, J/(mol K); `R_\mathrm{g}` where `R` is the chapter's own quantity; cal/(mol K) of a mechanism file ALLOWED | G1, G3, G6, G7, G8 `concentration_case upper` |
| 5. Unit operations, every domain (`unit-operations`) | a duty is `Q` with a subscript naming the unit, W or kW, no dot; heat per mass `q` only where no loading `q` lives (else `q_\mathrm{heat}`) | a duty carries the engine's sign (heat removed negative); a magnitude is written `\lvert Q\rvert`; the duty of a two-stream exchanger is the heat passed hot to cold, positive (stated in `heatBetweenTwoStreamsLesson`) | the gloss says molar or specific and the unit agrees | lower case `c`; mol/m3; a mass concentration says so and is in kg/m3 or the bench's unit | `q`, mol/kg | `R`, J/(mol K); `R_s`, J/(kg K), "over the molar mass", only in `compressionLesson`, `compressorChoiceLesson` | G1, G2 `Rs_modules`, G4 `basis word`, G6 `heat_rate_symbol Q`, G8 |
| 5. Distillation (`unit-operations/separations/distillation`) | condenser and reboiler duty: `Q_C`, `Q_R` in a chapter that derives the balances (the letters of the cited text); `Q_\mathrm{cond}`, `Q_\mathrm{reb}` in a chapter whose tables carry the engine's columns of those names; ONE of the two in a module, nothing else | the engine prints `Q_C` negative; stated in `columnSystemLesson` | MOLAR, J/mol; stream totals without a dot (`H` in kW) | lower case | - | `R` is the reflux ratio; no chapter of the domain glosses a gas constant today (it would be `R_\mathrm{g}`, G1) | G4 `basis molar`, G7 `sign_home`, G13 `duty_symbol` (new) |
| 5. Adsorption (`.../adsorption`) | `\Delta H_\mathrm{ads}`, J/mol, negative when exothermic; heat per mass of gas `q_\mathrm{heat}` | as the branch | molar | `c`, mol/m3 (the fixed bed's unit); a bench chapter in mg/L says "mass concentration" | `q`, `q^{*}`, `q_\mathrm{max}`; mol/kg; mg/g only with the conversion to mol/kg in the first gloss of the module | `R`, J/(mol K) | G8, G9 `loading_unit`, G10 (`k_\mathrm{LDF}`) |
| 5. Membranes (`.../membranes`) | - | - | - | lower case `c`; kmol/m3 "as the engine prints it", said once per module; mass concentration in kg/m3 or g/L by the word; capital `C` only for the retained polymer of the ultrafiltration bench (the letter of its source) | - | `R` is the rejection; the gas constant is `R_\mathrm{g}` | G8 (head noun, `c_declared`) |
| 5. Drying, humid air, cooling towers (`.../drying`, `unit-operations/heat`) | `Q` kW (the dryer-selection chapter's kJ/h became kW through `dutyKW`); `\lvert Q_c\rvert` a magnitude; heat flux `q`, W/m2 | as the branch | SPECIFIC per kilogram of dry gas, said in the unit (`kJ/kg dry air`); molar elsewhere in `heat` | - | - | `R` is the drying flux in `dryingLesson`; no gas constant is glossed there today (it would be `R_\mathrm{g}`, G1) | G3, G4, G6 |
| 5. Pressure and flow (`unit-operations/pressure-and-flow`) | `q`, J/kg (gas line) | as the branch | molar in compression and valves; specific in gas dynamics (nozzle, gas line), by the word | - | - | `R`, J/(mol K); `R_s`, J/(kg K), in the two compression chapters | G2, G4 |
| 6. Design and economics (`design-economics`) | `Q` with a subscript, kW (pinch: `Q_\mathrm{H,min}`, `Q_\mathrm{C,min}`; `H`, `\Delta H` the heat flow of the composite curves, kW); `q` J/kg or MJ/kg | hot utility positive, cold utility a magnitude; stated in `pinchLesson` | molar; the specific enthalpies the reference equation of water prints are ALLOWED rows (`utilitiesHeatLesson`) | - | - | `R`, J/(mol K) | G6 `heat_rate_symbol Q`, G7 `sign_home` |
| 7. Dynamics and control (`control`) | `\dot Q`, kW | positive into the system | by the word | `c`, mol/m3 | - | `R`; `R_s` in `faultDiagnosisLesson` | G6, G11 (`\tau`, `\tau_I`, `\theta`) |
| 8. Safety (`safety`) | `\dot Q`, W; `Q` J | positive into the liquid or vessel; stated in `overpressureLesson` | `\Delta h` specific, `\Delta H_\mathrm{r}`, `\Delta H_\mathrm{v}` molar, by the word | capital `C`, a MASS concentration in g/m3, the unit of the limit quoted (dispersion chapter, the only one; the molar-concentration rule does not reach it) | - | `R`, J/(mol K) | G3, G4 `basis word`, G6, G7 |
| 9. Computation and data, Reference shelf (`computation-data`, `reference`) | the Thermodynamics rows for any of these quantities | same | molar; the Reference shelf's capital `S`, J/(mol K), is the letter of its statistical-mechanics source (ALLOWED) | `c`, mol/m3 | - | `R`, J/(mol K) | G1, G5 |

What changed against section 2 (the standard of 2026-12-19):

* **Distillation duties** are decided as two closed families instead of
  "a subscript naming the unit": `Q_C`/`Q_R` and `Q_\mathrm{cond}`/`Q_\mathrm{reb}`.
  Renaming the engine-table chapters to `Q_R` was tried and withdrawn: the
  tables of `ColumnDesignTool`, `ColumnNetworkTool` and `FeedStageTool` head
  their engine columns `Q_reb`, and the formula beside a table must read as
  the table does.  The one conflict found, `columnDesignLesson` writing the
  reboiler duty `Q_\mathrm{r}` in the exchanger-area step and `Q_\mathrm{reb}`
  in the cost step, is corrected, and G13 holds "one form per module".
* **Safety concentration** is capital `C` in g/m3, as the one chapter that
  shows a concentration writes it (section 2 said lower case; no chapter did).
* **The units of the gas constant, of a molar concentration and of a loading
  are data** of the table (`gas_constant_unit`, `concentration_unit`,
  `loading_unit`, all on `*` today): a branch that ever takes another unit
  writes one row, and the gate needs no edit.
* **G8 reads a concentration by its head noun.**  "its concentration in the
  permeate" and "CO concentration" were outside the rule (it wanted the gloss
  to BEGIN with the word); 18 more entries with a molar unit are now read.  It found one
  undeclared symbol in `knowKLesson` (same source unit as its four allowed
  rows; a fifth row) and nothing else.
* **Debt D1 and D2 are paid.**  `dryerSelectionLesson`: `Q` in kW, the
  formula divides by 3600 and the gloss names `dutyKW` (the function the
  page's numbers already came from; a test holds kJ/h over 3600 equal to it).
  `thieleLesson`: `\Delta H_\mathrm{rxn}` in kJ/mol, the gloss names the case
  key's J/kmol and `heatOfReactionKJPerMol` of `gui/src/case/thielePellet.ts`
  (a test reads the witness's declared value through it).  No value of this
  quantity is displayed by the tool today.

Left as it is, by decision (the census lists them; a reader's judgement, not
debt): `R` and `G` of the van Heerden diagram; the heat-capacity rate `C` of
the exchanger chapters against `\mathrm{CP}` of the pinch chapter (two
branches); `\Phi` for the heat entering a trapped liquid in the thermal-relief
step of `overpressureLesson`, beside `\dot Q` of the fire case.
