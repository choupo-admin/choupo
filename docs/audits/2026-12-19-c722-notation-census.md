# C722 notation census, branch by branch

Dated measurement (2026-12-19), written by `bin/curate/c722_notation_census.py` (re-run by hand; not a generated artefact, no gate reads it).  Nothing in the lessons was changed. It follows the first measurement of 2026-12-15 (`docs/reviews/2026-12-15-c722-notation-measurement.md`, `bin/curate/measure_notation.mjs`) and adds what that one lacked: the quantity-level conflicts (units of one quantity, one quantity under two symbols), the sign conventions, the reference states, and a module:line for every row.

**Rule measured.**  A symbol may change meaning between domains, never inside one.  A symbol reused in two different branches is not a conflict here; every row below is inside one branch.  A module reached from tools of two branches is counted in both.

## 0. What was read

- Lesson modules read: **142** (`*Lesson.ts` plus `*Tool.tsx` carrying LessonStep); placed in a branch: **142**; unplaced: **0**.
- Glossary entries read: **6098**; distinct canonical symbols: **2329**; entries not parsed (helper-built): **1**.
- Entries with a recognised quantity: **1663**.

| branch | modules | entries | distinct symbols |
|---|---|---|---|
| How Choupo works (`how-choupo-works`) | 2 | 28 | 26 |
| 1. Process formulation and balances (`balances`) | 1 | 13 | 13 |
| 2. Thermodynamics (`thermo`) | 35 | 1290 | 608 |
| 3. Transport phenomena (`transport`) | 3 | 207 | 110 |
| 4. Reaction engineering (`reactors`) | 9 | 330 | 176 |
| 5. Unit operations (`unit-operations`) | 47 | 2219 | 997 |
| 6. Synthesis, design and economics of processes (`design-economics`) | 17 | 800 | 478 |
| 7. Dynamics, instrumentation and control (`control`) | 6 | 240 | 185 |
| 8. Process safety (`safety`) | 5 | 239 | 168 |
| 9. Computational methods and data (`computation-data`) | 14 | 614 | 331 |
| Reference shelf (`reference`) | 3 | 118 | 99 |

Parsing limits:
- Only entries written as `{ sym: ..., means: ..., unit: ... }` with string or String.raw literals are read; glossaries built by a helper function (`V(id, sym, means, unit)`, `LA_GLOSSARY`) or computed at run time are counted as `skipped` and not measured.
- The meaning of a symbol is compared by content words (parentheticals and stop-words dropped, Jaccard >= 0.5 or containment >= 0.8 = same meaning).  It is a heuristic: a context phrase can split one meaning in two (false positive) and two short meanings can merge (false negative).  The earlier measurement (docs/reviews/2026-12-15-c722-notation-measurement.md) put about half of its worst 30 at legitimate or false positives; this report therefore lists conflicts with module:line for a reader to judge, and ranks them, but does not count them as defects.
- A quantity is recognised from the `means` text by the QUANTITIES patterns below (about 25 quantities); a quantity the patterns do not name is only caught by the generic exact-meaning rule.
- Units are compared after normalisation (J/(mol K) = J/mol/K = J mol-1 K-1; superscripts folded).  Prefix-only differences (J/mol vs kJ/mol) are reported as unit differences because a student meets them as such; '-', 'dimensionless' and an empty unit are one.
- A tool drawn by a function inside MethodsWorkspace.tsx is paired through the lesson identifiers its body uses (the plugin's rule).  A lesson module no tool imports is reported as unplaced and left out of every branch.
- Sign conventions are read only from `means` texts that name a heat, duty, work or power and contain a direction phrase; a convention stated in a step's body prose is not read.
- Reference states are read from `means` texts only (pattern list REFSTATES); a state fixed by a body paragraph or an equation is not seen.

## Ranked: the conflicts a student meets first

Branch order is the curriculum order; inside a branch the quantity-level conflicts (units, symbols, signs) come before bare same-symbol conflicts, then by the number of units/symbols/modules involved.  Each is a candidate for a reader's judgement, not a counted defect.

1. **2. Thermodynamics** — heat / duty under 11 symbols: `\dot{Q}` (rankineCycleLesson.ts:81), `Q` (clausGibbsLesson.ts:201), `\delta Q` (gibbsChemicalPotentialLesson.ts:89), `\dot{Q}_{\mathrm{b}}` (rankineCycleLesson.ts:104) [symbols]
2. **2. Thermodynamics** — enthalpy in 7 units: `J/mol` (clausGibbsLesson.ts:168), `kJ/kg` (rankineCycleLesson.ts:84), `kJ/mol` (standardStateLesson.ts:79), `J/kg` (pureFluidStatesLesson.ts:193) [unit]
3. **2. Thermodynamics** — entropy in 7 units: `J/K` (gibbsChemicalPotentialLesson.ts:91), `J/K*mol` (clausGibbsLesson.ts:169), `kW/K` (rankineCycleLesson.ts:135), `J/K*kg` (pureFluidStatesLesson.ts:195) [unit]
4. **3. Transport phenomena** — `y` means "the slave variable: fast, damped" (correlationSimplicityLesson.ts:334) / "the quantity correlated (f or Nu): here…" (correlationSimplicityLesson.ts:452) / "fast variable, eliminated by the reduct…" (fastSlowLesson.ts:80) [symbol]
5. **3. Transport phenomena** — `k` means "an exponent vector in the null space of…" (correlationSimplicityLesson.ts:133) / "the ripple's frequency, in oscillations…" (correlationSimplicityLesson.ts:219) / "the fluid thermal conductivity" (correlationSimplicityLesson.ts:407) [symbol]
6. **3. Transport phenomena** — `s` means "the radial coordinate" (correlationSimplicityLesson.ts:254) / "the spread of the correlations at one Re" (correlationSimplicityLesson.ts:557) / "time on the slow clock, t over τ_s" (fastSlowLesson.ts:132) [symbol]
7. **4. Reaction engineering** — concentration under 13 symbols: `C_{A}` (levenspielLesson.ts:177), `c_{i}` (knowKLesson.ts:73), `c_{\mathrm{OH}}` (knowKLesson.ts:110), `c_{\mathrm{H}_2}` (knowKLesson.ts:112) [symbols]
8. **4. Reaction engineering** — heat/work positive into the system (vanHeerdenLesson.ts:75) and out of it (vanHeerdenLesson.ts:76) [sign]
9. **4. Reaction engineering** — concentration in 3 units: `mol/m3` (levenspielLesson.ts:118), `mol/cm3` (knowKLesson.ts:73), `kmol/m3` (methaneAssemblyLesson.ts:152) [unit]
10. **5. Unit operations** — concentration under 35 symbols: `c` (adsorptionIsothermsLesson.ts:93), `c_{0}` (adsorptionIsothermsLesson.ts:88), `c_{i}` (adsorptionOperationLesson.ts:138), `C` (oneFluxManyUnitsLesson.ts:463) [symbols]
11. **5. Unit operations** — adsorbed loading under 32 symbols: `q` (adsorbentSelectionLesson.ts:125), `q_{i}` (adsorbentSelectionLesson.ts:135), `q_{0}` (adsorptionIsothermsLesson.ts:91), `q_{j}` (adsorbentSelectionLesson.ts:161) [symbols]
12. **5. Unit operations** — enthalpy in 8 units: `J/mol` (compressionLesson.ts:151), `kJ/kmol` (columnNetworkLesson.ts:171), `kW` (columnNetworkLesson.ts:168), `kJ/dry*gas*kg` (dryingBalanceLesson.ts:174) [unit]

Totals of what the rules flagged, all branches: 264 same-symbol rows, 54 unit rows, 15 symbol-per-quantity rows, 4 sign rows.

## 1. How Choupo works (`how-choupo-works`)

Modules: caseAssemblyLesson, runLogLesson.

### 1.1 Symbols

26 distinct symbols; 2 appear in more than one module or with more than one meaning and are listed (the other 24 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `g V` | the Rachford-Rice residual, printed as g(V) (1); the slope dg/dV, printed on the same row (1) | - | runLog |
| `g V_{k}` | the slope at the iterate V_k (1); the residual at the iterate V_k (1) | - | runLog |

### 1.2 Conflicts

**Same symbol, different meanings, in two or more modules (0).**


**One quantity, several symbols or several units (curated quantities).**

- none found

**The same wording of a meaning under different symbols (generic rule, 0; first 25).**


**Sign conventions stated in a heat, duty, work or power gloss.**

- none stated in a `means` text

### 1.3 Reference states named in `means` texts

none named.


## 2. 1. Process formulation and balances (`balances`)

Modules: processFormulationLesson.

### 2.1 Symbols

13 distinct symbols; 0 appear in more than one module or with more than one meaning and are listed (the other 13 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|

### 2.2 Conflicts

**Same symbol, different meanings, in two or more modules (0).**


**One quantity, several symbols or several units (curated quantities).**

- none found

**The same wording of a meaning under different symbols (generic rule, 0; first 25).**


**Sign conventions stated in a heat, duty, work or power gloss.**

- `\dot{Q}` [processFormulationLesson.ts:154] (into): Heat supplied across the boundary, zero for an adiabatic tank.

### 2.3 Reference states named in `means` texts

none named.


## 3. 2. Thermodynamics (`thermo`)

Modules: bjerrumLesson, clausGibbsLesson, cosmoSacTheoryLesson, databaseToParametersLesson, declaredPathwaysLesson, electrolyteEngineeringLesson, electrolyteModelsLesson, electrolyteParameterSetsLesson, electrolyteSideBySideLesson, electrolyteTemperatureLesson, elementPotentialLesson, equilibriumLandscapesLesson, fittedModelLimitsLesson, fourWaysMixtureLesson, gibbsChemicalPotentialLesson, howManyPhasesLesson, localCompositionLesson, mixtureEquilibriumLesson, pcSaftTheoryLesson, phasesInContactLesson, pureFluidStatesLesson, rankineCycleLesson, reactionEnthalpyLesson, saltMixingLesson, slePairLesson, solventMixtureLesson, sourWaterLesson, standardStateLesson, syngasLesson, thermoExperimentsLesson, thermodynamicSystemLesson, thermometerTrustLesson, twoRootsLesson, unifacTheoryLesson, whatIsTemperatureLesson.

### 3.1 Symbols

608 distinct symbols; 186 appear in more than one module or with more than one meaning and are listed (the other 422 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | Debye-Hückel slope of the Davies model; 0.51 at 298.15… (1); the atom matrix: one row per element, one column per s… (1); Debye-Hückel slope of water at 25 °C on the log10 scal… (1); Davies' slope on the log10 scale, 0.51 at 25 °C in the… (1); +4 more | /degC, J, kJ/mol, kg/mol | bjerrum, declaredPathways, electrolyteEngineering, electrolyteModels, pcSaftTheory +4 |
| `A_{ij}` | the energy constant of the ordered pair, λ_ij − λ_ii (2) | J/mol | fourWaysMixture, localComposition |
| `A_{ji}` | atoms of element j in one molecule of species i (2) | - | clausGibbs, elementPotential |
| `B` | Bromley's parameter of the salt, from its pair record … (1); second virial coefficient of the salt as it enters the… (1); Dimensionless covolume group of the cubic, \(b P/(R T)… (1); The co-volume made dimensionless with the pressure; a … (1); +1 more | /degC2, kg/mol | electrolyteEngineering, electrolyteModels, thermometerTrust, twoRoots, whatIsTemperature |
| `C` | closest-approach coefficient, a function of q and I (1); third virial coefficient of the salt as it enters the … (1); third Pitzer parameter of the salt, from its catalogue… (1); Number of components. (3) | kg/mol | electrolyteEngineering, electrolyteModels, phasesInContact, thermodynamicSystem |
| `C_{1}` | Compressibility term of the hard chain, in the packing… (1); Heat capacity of body 1: its mass times its specific h… (1) | J/K | pcSaftTheory, whatIsTemperature |
| `C_{MX}` | The third virial coefficient of M X in the activity fo… (1); The single-salt third virial parameter in the osmotic … (1) | kg2/mol2 | saltMixing |
| `D` | net area of ln(gamma_1 / gamma_2) over the measured sp… (1); partition of ethanol: its mole fraction in the benzene… (1); the net area of ln(γ_1/γ_2) against x_1 as a percentag… (1) | % | fittedModelLimits, fourWaysMixture |
| `F` | the vector of the M + 1 residuals (1); Number of intensive variables that remain free at equi… (1); The long-range Debye-Hückel term, −A_φ[√I/(1 + b√I) + … (1); the feed flow (1); +1 more | kmol/s | elementPotential, phasesInContact, saltMixing, syngas, thermodynamicSystem |
| `G` | Gibbs energy of the gas mixture (3); the total Gibbs energy of the outlet mixture, the func… (1); the Gibbs energy of the system (2); the change of the Gibbs energy for that move (1); +4 more | J, J/mol, J/s, W/K, kJ/mol, kmol/s | clausGibbs, declaredPathways, elementPotential, gibbsChemicalPotential, howManyPhases +5 |
| `G_{12}` | the NRTL weighting factor of 1 with 2 (1); local-composition weight of the ordered pair 1, 2 (2); exp(−α τ₁₂): the local-composition weight. (1) | - | databaseToParameters, fittedModelLimits, localComposition, slePair |
| `G_{21}` | the NRTL weighting factor of 2 with 1 (1); weight of 2 with 1 (1); exp(−α τ₂₁). (1) | - | databaseToParameters, localComposition, slePair |
| `G_{ij}` | the local-composition weight of the ordered pair; G_ii… (2); Either of the two weights. (1) | - | fourWaysMixture, localComposition, slePair |
| `G_{ji}` | the weight of the ordered pair (j, i) (2) | - | fourWaysMixture, localComposition |
| `G_{ki}` | the weight of the ordered pair (k, i) (2) | - | fourWaysMixture, localComposition |
| `G_{kj}` | the weight of the ordered pair (k, j) (2) | - | fourWaysMixture, localComposition |
| `H` | Enthalpy of the system. (2) | J, kJ/mol | gibbsChemicalPotential, standardState |
| `H_{\mathrm{in}}` | enthalpy flow of the feed, elements datum (2) | W, kW | clausGibbs, syngas |
| `H_{\mathrm{out}}` | enthalpy flow of the equilibrium outlet at T, elements… (2) | W, kW | clausGibbs, syngas |
| `I` | ionic strength on the molality basis (3); ionic strength, half the sum of molality times charge … (1); Ionic strength. For two 1:1 chlorides it equals the ch… (1) | mol/kg, mol/kg*water | bjerrum, electrolyteEngineering, electrolyteModels, electrolyteParameterSets, saltMixing |
| `J` | the Jacobian of F: how each residual moves when each u… (1); allowance for the temperature range of a constant-pres… (1); Herington's allowance for the temperature range of iso… (1) | % | elementPotential, fittedModelLimits, fourWaysMixture |
| `K` | the {@equilibrium-constant/equilibrium constant} of th… (1); the equilibrium constant of the reaction in activities… (1); the equilibrium constant of the overall reaction, on t… (1); The solubility product of the saturating solid at the … (1); +2 more | mol/kg | elementPotential, equilibriumLandscapes, saltMixing, standardState, syngas |
| `K_{1}` | first dissociation constant, CO2(aq) + H2O to HCO3- + … (1); dissociation constant of H2S(aq) into H+ and HS-, the … (1) | - | bjerrum, sourWater |
| `K_{\mathrm{sp}}` | solubility constant of the solid, the one fitted with … (1); The solubility product of the salt M X (here NaCl or K… (1) | - | electrolyteParameterSets, saltMixing |
| `K_{i}` | the vapour-liquid equilibrium ratio of component i, y … (2); K-value of component i. (2); effective distribution ratio of apparent component i o… (1) | - | databaseToParameters, mixtureEquilibrium, phasesInContact, sourWater |
| `L` | Lagrangian of the constrained minimisation (1); Spectral radiance observed by the thermometer at wavel… (1) | J, W/m2*sr*µm | clausGibbs, whatIsTemperature |
| `M` | the number of elements (1); Any extensive property of the mixture: volume, enthalp… (1); the stoichiometric module (also written SN): the hydro… (1) | mol/mol | elementPotential, gibbsChemicalPotential, syngas |
| `M_{i}` | Number of association sites on a molecule of component… (1); the molar mass of solvent i (1) | g/mol | pcSaftTheory, solventMixture |
| `N` | the number of species in the list (1); the total amount, an unknown of the Newton, equal to t… (1); the change in the logarithm of the total in the same i… (1); the number of measured points inside the model curve’s… (1); +4 more | mol, mol/s | declaredPathways, elementPotential, fourWaysMixture, mixtureEquilibrium, pcSaftTheory +3 |
| `N_{A}` | Avogadro constant, 6.022141e23 (2) | /mol | electrolyteModels, thermodynamicSystem |
| `P` | pressure (32) | Pa, bar, kPa | clausGibbs, databaseToParameters, declaredPathways, electrolyteModels, elementPotential +15 |
| `P_{1}` | vapour pressure of pure component 1 (1); the suction pressure (1) | Pa, bar | fittedModelLimits, syngas |
| `P_{2}` | vapour pressure of pure component 2 (1); the delivery pressure (1) | Pa, bar | fittedModelLimits, syngas |
| `P_{c}` | its vapour pressure at T, from its own record (1); Critical pressure of the component record. (1) | Pa | elementPotential, twoRoots |
| `P_{i}` | the {@vapour-pressure/vapour pressure} of pure compone… (4); Pressure of row \(i\). (1) | Pa | databaseToParameters, fittedModelLimits, fourWaysMixture, mixtureEquilibrium, thermometerTrust |
| `Q` | heat added to the reactor (1); the heat of the isothermal balance per mole of ammonia… (1); (derivation) reaction quotient: the activity product a… (1); the reactor duty: positive is heat supplied to the gas… (1); +1 more | J, W, kW | clausGibbs, reactionEnthalpy, standardState, syngas, thermodynamicSystem |
| `R` | gas constant (28); the number of independent reactions a species set admi… (1); Electrical resistance of the sensing element. (1) | , J/K*mol, kJ/K*mol, kcal/K*mol | clausGibbs, cosmoSacTheory, declaredPathways, electrolyteModels, electrolyteTemperature +19 |
| `R_{0}` | the interaction radius of the solute, a fitted radius … (1); Resistance at 0 °C; 100 Ω for a Pt100. (1) | , MPa | solventMixture, whatIsTemperature |
| `S` | Entropy of the system. (4); The sum of the mole numbers Y_i; the trial composition… (2); Entropy inside the boundary. (1) | J/K, kJ/K, kJ/K*mol | gibbsChemicalPotential, howManyPhases, standardState, thermodynamicSystem, whatIsTemperature |
| `S_{k}` | The solubility of the saturating salt solved with the … (1); The measured solubility of row k (Farelo et al. 1993, … (1) | g/kg*water | saltMixing |
| `T` | temperature (48) | K | clausGibbs, cosmoSacTheory, databaseToParameters, declaredPathways, electrolyteModels +24 |
| `T_{0}` | reference temperature of the fit, 298.15 K (4); the temperature at which the reaction enthalpy is know… (1); Offset of the Celsius scale, exact. (1) | K | electrolyteTemperature, reactionEnthalpy, sourWater, standardState, whatIsTemperature |
| `T_{1}` | lower of the two temperatures (1); Temperature of body 1 at the time considered. (1); Temperature of system 1 (of body 1 in the previous sec… (1) | K, K*degC*or | fittedModelLimits, whatIsTemperature |
| `T_{2}` | higher of the two temperatures (1); Temperature of body 2 at the time considered. (1); Temperature of system 2. (1) | K, K*degC*or | fittedModelLimits, whatIsTemperature |
| `T_{\max}` | highest temperature in the measured set (2) | K | fittedModelLimits, fourWaysMixture |
| `T_{\min}` | lowest temperature in the measured set (2) | K | fittedModelLimits, fourWaysMixture |
| `T_{b}` | Absolute temperature of the boundary where the heat cr… (3) | K | thermoExperiments, thermodynamicSystem |
| `T_{c}` | Temperature of the cold reservoir. (1); Critical temperature of the component record. (1) | K | thermodynamicSystem, twoRoots |
| `U` | the energy of mixing of a regular solution, per unit v… (1); internal energy (4) | J, J/cm3, kJ, kJ/mol | solventMixture, standardState, thermodynamicSystem, whatIsTemperature |
| `V` | Volume of the system. (3); Volume, held fixed in the derivative. (2); the liquid molar volume (1) | cm3/mol, m3, m3/mol | gibbsChemicalPotential, pcSaftTheory, solventMixture, standardState, thermodynamicSystem +1 |
| `V_{1}` | Initial molar volume of the gas. (1); Volume of the first state of an expansion. (1) | m3, m3/mol | thermoExperiments, thermodynamicSystem |
| `V_{2}` | Final molar volume of the gas, the initial volume time… (1); Volume of the second state of an expansion. (1) | m3, m3/mol | thermoExperiments, thermodynamicSystem |
| `V_{i}` | cavity volume of molecule i (1); the liquid molar volume of pure component i at 25 °C (2); the liquid molar volume of solvent i at 25 °C, the rec… (1) | b3*c5*u0*u0, cm3/mol, m3/mol | cosmoSacTheory, fourWaysMixture, localComposition, solventMixture |
| `V_{j}` | the liquid molar volume of pure component j at 25 °C (2); the liquid molar volume of solvent j (1) | cm3/mol, m3/mol | fourWaysMixture, localComposition, solventMixture |
| `Y` | The mole numbers of the trial phase, not normalised; Y… (1); The extensive property whose specific value is \(y\). (1); the trial as a vector of unnormalised mole numbers, th… (1) | - | howManyPhases, pureFluidStates, solventMixture |
| `Y_{i}` | The mole number of component i of the trial phase, not… (2) | - | howManyPhases, solventMixture |
| `Z` | Compressibility factor. (3); Σ/z_i/ m_i, twice the chloride molality here. (1) | mol/kg | pcSaftTheory, saltMixing, thermometerTrust, twoRoots |
| `\Delta G` | the standard Gibbs energy change of the overall reacti… (2); Gibbs energy of mixing, per mole of mixture. (1); (derivation) Gibbs energy change of the system (1); (derivation) Gibbs energy of reaction at the actual co… (1) | J/mol, kJ/mol | equilibriumLandscapes, mixtureEquilibrium, standardState |
| `\Delta H` | standard enthalpy of dissolution of the solid, positiv… (1); the standard reaction enthalpy: the enthalpy change wh… (1); The van't Hoff enthalpy the record pairs with it (dH). (1); The enthalpy of melting at T (liquid minus crystal), a… (1); +4 more | J/mol, kJ/mol | electrolyteTemperature, reactionEnthalpy, saltMixing, slePair, sourWater +1 |
| `\Delta H_{\mathrm{rxn}}` | the enthalpy change of the reaction, negative when it … (1); the enthalpy change of each reaction as written; the e… (1); the standard enthalpy of reaction (1) | J/mol | equilibriumLandscapes, syngas |
| `\Delta H_{i}` | the standard formation enthalpy of species i at the ta… (2) | J/mol, kJ/mol | reactionEnthalpy, standardState |
| `\Delta S` | The entropy of melting at T, along the same path. (1); (derivation) entropy change of the system (2) | J/K, J/K*mol, kJ/K*mol | slePair, standardState, thermodynamicSystem |
| `\Delta T` | the declared approach, a magnitude: global on the unit… (2); Error of the idealised reading. (1); Error of the inferred temperature. (1) | K | declaredPathways, equilibriumLandscapes, thermometerTrust, whatIsTemperature |
| `\Delta c_{p}` | the reaction heat capacity: the sum of the species' st… (2) | kJ/K*mol | reactionEnthalpy, standardState |
| `\Delta g` | standard Gibbs energy change of 4 S2 giving S8 (1); The fall of the mixture's Gibbs energy over RT when th… (1) | J/mol | clausGibbs, howManyPhases |
| `\Gamma_{k}` | activity coefficient of group k in the solution of gro… (1); activity coefficient of group k in pure liquid i (1) | - | unifacTheory |
| `\Lambda_{ij}` | the Wilson parameter of the ordered pair (i, j); Λ_ii … (2) | - | fourWaysMixture, localComposition |
| `\Lambda_{ki}` | the Wilson parameter of the ordered pair (k, i) (2) | - | fourWaysMixture, localComposition |
| `\Lambda_{kj}` | the Wilson parameter of the ordered pair (k, j) (2) | - | fourWaysMixture, localComposition |
| `\Pi` | osmotic pressure (1); Number of phases present. (1) | - | electrolyteModels, phasesInContact |
| `\alpha` | misfit constant (1); the non-randomness parameter of the pair, held at ${AL… (1); 2 kg^½ mol^−½ for a 1:1 salt. (1); The NRTL non-randomness, held at 0.3 unless the contro… (1); +1 more | - | cosmoSacTheory, databaseToParameters, saltMixing, slePair, twoRoots |
| `\alpha_{ij}` | the non-randomness constant, α_ij = α_ji (1); non-randomness parameter of the pair, the same in both… (1) | - | fourWaysMixture, localComposition |
| `\beta` | first Pitzer parameter of the salt, from its catalogue… (2); optional fourth parameter, zero unless the record carr… (1); The fraction of the feed, in moles, that forms the but… (2); Reduced attraction: it grows as the temperature falls. (1) | kg/mol | electrolyteModels, howManyPhases, twoRoots |
| `\beta_{MX}` | The single-salt parameters β⁽⁰⁾ and β⁽¹⁾ of M X, from … (1); See β⁽⁰⁾. (1) | kg/mol | saltMixing |
| `\delta` | deviation of a model from a measured value, in per cen… (1); the Hildebrand solubility parameter, the square root o… (1); Small amount of a path quantity (an inexact differenti… (1) | MPa | electrolyteModels, solventMixture, thermodynamicSystem |
| `\dot{Q}` | Heat flow into the device (zero for the turbine and th… (2); the heat the reactor exchanges with its surroundings, … (1); Heat flow across the boundary, positive into the syste… (1) | W, kW | rankineCycle, reactionEnthalpy, thermodynamicSystem, whatIsTemperature |
| `\dot{S}_{\mathrm{gen}}` | Entropy generated in all the devices of the cycle. (1); Entropy generated inside the boundary per unit time. (1) | kW/K | rankineCycle, thermodynamicSystem |
| `\dot{W}` | Shaft power into the device (negative for the turbine;… (1); Work flow across the boundary, positive into the syste… (1) | kW | rankineCycle, thermodynamicSystem |
| `\dot{m}` | Mass flow of the working fluid, the same in every devi… (1); Mass flow through the device. (1) | kg/s | rankineCycle, thermodynamicSystem |
| `\eta` | Packing fraction; the engine's density scan is bounded… (1); Packing fraction of step 2. (1); the utilisation of the equilibrium capacity (the case … (1) | - | pcSaftTheory, syngas |
| `\gamma` | activity coefficient of ethanol in the water-rich liqu… (2); the declared purge ratio (1) | - | fittedModelLimits, syngas |
| `\gamma_{+}` | activity coefficient of the cation (1); the cation's long-range (Pitzer-Debye-Hückel) factor (1); the cation's local-composition (NRTL) factor, from the… (1) | - | electrolyteModels |
| `\gamma_{-}` | activity coefficient of the anion (1); the anion's long-range factor (2) | - | electrolyteModels |
| `\gamma_{1,k}` | The activity coefficient extracted from measurement k … (1); The model's value at the same T and x₁. (1) | - | slePair |
| `\gamma_{1}` | the activity coefficient of component 1 in the liquid;… (3); activity coefficient of component 1, computed from the… (2); activity coefficient of component 1 at infinite diluti… (1); The activity coefficient of the solid in the solution,… (1); +1 more | - | databaseToParameters, fittedModelLimits, fourWaysMixture, localComposition, mixtureEquilibrium +1 |
| `\gamma_{2}` | activity coefficient of component 2, computed from the… (3); The activity coefficient of the solvent in the solutio… (1); The solvent's activity coefficient at infinite dilutio… (1) | - | fittedModelLimits, fourWaysMixture, mixtureEquilibrium, slePair |
| `\gamma_{M}` | Activity coefficient of the cation, referred to infini… (1); The part of ln γ_M that contains θ and ψ. (1) | - | saltMixing |
| `\gamma_{X}` | Activity coefficient of the anion, same reference. (1); The part of ln γ_X that contains θ and ψ. (1) | - | saltMixing |
| `\gamma_{\pm}` | mean ionic activity coefficient of the salt on the mol… (3); mean ionic activity coefficient of the salt: the quant… (1); eNRTL's mean coefficient on the mole-fraction scale, b… (1); mean ionic activity coefficient the engine computed wi… (1); +2 more | - | electrolyteEngineering, electrolyteModels, electrolyteSideBySide, electrolyteTemperature, saltMixing |
| `\gamma_{i}` | activity coefficient of species i, from the Davies mod… (3); activity coefficient of component i in the liquid (12); combinatorial part: molecular size and shape (2); residual part: contacts between surface segments (1); +9 more | - | bjerrum, cosmoSacTheory, databaseToParameters, electrolyteModels, fittedModelLimits +8 |
| `\kappa` | inverse Debye length: the reciprocal of the thickness … (1); Slope of the temperature function, a polynomial in the… (1) | /m | electrolyteModels, twoRoots |
| `\lambda` | Factor by which every amount is scaled in the derivati… (1); Effective wavelength of the narrow-band thermometer. (1) | µm | gibbsChemicalPotential, whatIsTemperature |
| `\lambda_{k}` | the Lagrange multiplier of the balance of element k (1); the element potential of element k in energy units: th… (1) | J/mol | elementPotential |
| `\mathrm{RED}` | the relative energy difference, below 1 inside the sph… (1); the relative energy difference of the pure solvent aga… (1) | - | solventMixture |
| `\mathrm{pH}` | negative decimal logarithm of the hydrogen-ion activity (3) | - | bjerrum, sourWater |
| `\mathrm{tm}` | The tangent-plane distance at the trial composition, o… (2); the tangent-plane distance of a trial composition from… (1) | - | howManyPhases, solventMixture |
| `\mathrm{tm}_{\mathrm{eng}}` | The modified distance the engine's test evaluates (Sta… (1); The modified distance on mole numbers that the engine'… (1) | - | howManyPhases |
| `\mu_{1}` | The chemical potential of the pure crystal. (1); The chemical potential of the pure solute as a subcool… (1) | J/mol | slePair |
| `\mu_{i}` | chemical potential of species i (3); Chemical potential of component \(i\) in phase \(\alph… (7); The chemical potential of component i in the liquid at… (1) | J, J/mol | clausGibbs, elementPotential, gibbsChemicalPotential, howManyPhases, mixtureEquilibrium +2 |
| `\nu` | the stoichiometric matrix of the declared reactions: o… (1); ions per formula unit, nu+ + nu- (1); number of ions per formula unit of the salt (2 for KCl… (1) | - | declaredPathways, electrolyteModels, electrolyteTemperature |
| `\nu_{i}` | the stoichiometric coefficient of species i in a react… (5); the stoichiometric coefficient of species i in the rea… (1) | - | elementPotential, equilibriumLandscapes, gibbsChemicalPotential, reactionEnthalpy, standardState +1 |
| `\nu_{ji}` | the stoichiometric coefficient of species i in reactio… (2) | - | declaredPathways, sourWater |
| `\phi_{i}` | volume fraction of molecule i: x_i r_i divided by the … (2); segment (volume) fraction of component i (1); the volume fraction of solvent i in the blend (1) | - | cosmoSacTheory, localComposition, solventMixture, unifacTheory |
| `\pi` | the number pi, 3.14159... (1); ratio of the circumference of a circle to its diameter (2); the vector of all M element potentials (1); Number of phases in equilibrium. (1) | - | cosmoSacTheory, electrolyteModels, elementPotential, pcSaftTheory, thermodynamicSystem |
| `\pi_{j}` | element potential in units of RT, dimensionless (2) | - | clausGibbs, elementPotential |
| `\pi_{k}` | the element potential of element k, \(\lambda_k / RT\)… (1); the element potential of element k at the carbon-free … (1) | - | elementPotential, syngas |
| `\psi` | Vapour fraction of the feed, moles of vapour per mole … (1); The triplet mixing parameter (see step 3). (1) | kg2/mol2, mol/mol | phasesInContact, saltMixing |
| `\rho` | Number density of molecules. (4); The correlation coefficient of the estimates of θ and … (1) | /m3 | pcSaftTheory, saltMixing |
| `\tau_{12}` | the NRTL interaction term of 1 with 2 (1); interaction term of the ordered pair 1, 2 (1); dimensionless interaction energy of 1 with 2 (1); The dimensionless interaction parameter of the pair, i… (1) | - | databaseToParameters, fittedModelLimits, localComposition, slePair |
| `\tau_{21}` | the NRTL interaction term of 2 with 1 (1); interaction term of the ordered pair 2, 1 (1); dimensionless interaction energy of 2 with 1 (1); As τ₁₂, with the indices swapped. (1) | - | databaseToParameters, fittedModelLimits, localComposition, slePair |
| `\tau_{ij}` | interaction term of the extended NRTL, used in the pla… (1); the dimensionless interaction parameter of the ordered… (2); Either of the two interaction parameters. (1) | - | fittedModelLimits, fourWaysMixture, localComposition, slePair |
| `\tau_{ji}` | the interaction parameter of the ordered pair (j, i) (2) | - | fourWaysMixture, localComposition |
| `\tau_{kj}` | the interaction parameter of the ordered pair (k, j) (2) | - | fourWaysMixture, localComposition |
| `\theta` | integration variable, temperature (1); The mixing parameter of the two cations (see step 3). (1); Time in units of the time constant. (1) | K, kg/mol | clausGibbs, saltMixing, whatIsTemperature |
| `\theta_{i}` | area fraction of molecule i: x_i q_i divided by the su… (2); area fraction of component i (1) | - | cosmoSacTheory, localComposition, unifacTheory |
| `\tilde{a}` | Reduced residual Helmholtz energy per molecule. (2); Hard-chain term: segments that cannot overlap, tied in… (1); Dispersion term: the attraction between segments, as a… (1); Association term: the hydrogen bond, by Wertheim's the… (1); +1 more | - | pcSaftTheory |
| `\varepsilon` | permittivity of water, relative permittivity times the… (1); The declared tolerance of the certificate, printed wit… (1); First constant of the generalised cubic; one minus the… (1); Assumed emissivity of the surface. (1) | F/m | electrolyteModels, howManyPhases, twoRoots, whatIsTemperature |
| `\varepsilon_{ij}` | Cross dispersion energy of the pair. (1); Bond energy of the pair. (1) | J | pcSaftTheory |
| `\varepsilon_{i}` | Dispersion energy of the segment; the record carries \… (1); Dispersion energy of component i. (1); Error particular to instrument \(i\). (1) | J, K | pcSaftTheory, thermometerTrust |
| `\varphi` | closure of the three drawn forms: the fraction of the … (1); Fugacity coefficient of the pure fluid on a root: its … (1) | - | bjerrum, twoRoots |
| `\varphi_{i}` | Fugacity coefficient of component \(i\) in the phase. (3); Fugacity coefficient of pure component i, saturated va… (1); Fugacity coefficient of component i in the liquid mixt… (2) | - | gibbsChemicalPotential, mixtureEquilibrium, pcSaftTheory, standardState |
| `\xi` | the vector of reaction extents, one per declared react… (1); Extent of the reaction. (1) | mol, mol/s | declaredPathways, gibbsChemicalPotential |
| `a` | methane fed (1); Coefficient of \(\mathrm{d}x\) in a differential of tw… (1); Attraction parameter of the Soave-Redlich-Kwong equati… (1); Attraction parameter of the cubic, a function of tempe… (1) | Pa*m/mol2, Pa*m6/mol2, kmol/h | syngas, thermodynamicSystem, thermometerTrust, twoRoots |
| `a_{1}` | Activity of component 1. (1); The activity of water: its mole fraction times its act… (1) | - | gibbsChemicalPotential, howManyPhases |
| `a_{2}` | Activity of component 2. (1); The activity of 1-butanol. (1) | - | gibbsChemicalPotential, howManyPhases |
| `a_{\mathrm{H}}` | activity of the hydrogen ion, whose negative decimal l… (3); activity of the hydrogen ion that results from the sol… (1) | - | bjerrum, sourWater |
| `a_{ij}` | temperature-independent part of the interaction term o… (1); the temperature-independent part of τ_ij (1); temperature-independent part of the interaction energy (1) | - | fittedModelLimits, fourWaysMixture, localComposition |
| `a_{i}` | activity of species i on the molality basis (2); Activity of component \(i\): \(\mu_i\) less its pure-l… (2); The activity of component i, x_i gamma_i; the engine's… (1); the constant coefficient of the heat-capacity polynomi… (1) | J/K*mol | bjerrum, gibbsChemicalPotential, howManyPhases, reactionEnthalpy, standardState |
| `b` | the atom inventory of the feed, element by element (1); Pitzer's closest-approach constant, 1.2 for every salt (1); Coefficient of \(\mathrm{d}y\) in a differential of tw… (1); Covolume of the Soave-Redlich-Kwong equation. (1); +1 more | kg/mol, m3/mol | declaredPathways, electrolyteModels, thermodynamicSystem, thermometerTrust, twoRoots |
| `b_{12}` | the temperature part of the interaction term, the regr… (1); the regressed parameter of component 1 with 2 (1); The fitted interaction energy over R, solute around so… (1) | K | databaseToParameters, slePair |
| `b_{21}` | the regressed parameter of component 2 with 1 (1); The fitted interaction energy over R, solvent around s… (1) | K | databaseToParameters, slePair |
| `b_{ij}` | coefficient of the 1/T part of the interaction term of… (1); the coefficient of 1/T in τ_ij (1); energy difference of the pair divided by R (1) | K | fittedModelLimits, fourWaysMixture, localComposition |
| `b_{k}` | the feed's atoms of element k (1); The coefficient of ψ in row k. (1) | mol/kg, mol/s | elementPotential, saltMixing |
| `c` | the index of the condensing species (1); The centre of the box. (1); the cohesive energy density (1); CO2 fed (1) | MPa, kmol/h | elementPotential, howManyPhases, solventMixture, syngas |
| `c_{i}` | The i-th coordinate of the centre of the box. (1); the coefficient of T² in that polynomial (1); (derivation) a hypothetical shift of species i's entha… (1) | J/K3*mol, kJ/mol | howManyPhases, reactionEnthalpy, standardState |
| `c_{p,i}` | ideal-gas molar heat capacity of species i (2) | J/K*mol | clausGibbs, reactionEnthalpy |
| `d` | an infinitesimal change (the differential), at constan… (1); the dispersion kind, as an index (1) | - | fittedModelLimits, solventMixture |
| `d_{i}` | Temperature-dependent segment diameter of component i. (1); the coefficient of T³ in that polynomial (1) | J/K*mol, m | pcSaftTheory, reactionEnthalpy |
| `e` | base of the natural logarithm (2); Error of the common calibration reference, shared by a… (1) | K | electrolyteModels, electrolyteParameterSets, thermometerTrust |
| `f` | energy residual driven to zero by the outer iteration (1); Pitzer's extended Debye-Hückel term (1); the model curve (T_bubble or y_ethanol), interpolated … (1) | K*or, W | clausGibbs, electrolyteModels, fourWaysMixture |
| `f_{1}` | the residual of the balance of the first element (1); The fugacity of the pure crystal at T. (1); The fugacity of the pure solute as a liquid at the sam… (1) | Pa | elementPotential, slePair |
| `f_{i}` | Fugacity of component \(i\). (3); (derivation) fugacity of species i in the mixture (1) | Pa, bar | gibbsChemicalPotential, mixtureEquilibrium, standardState |
| `f_{k}` | the residual of element k's balance (1); the measured value at point k (1) | K*or | elementPotential, fourWaysMixture |
| `g` | g_mix / RT, the dimensionless molar Gibbs energy of mi… (2); Specific Gibbs energy of a phase. (1); Pitzer's function g(x) = 2[1 − (1 + x)e^(−x)]/x². (1) | J/kg, J/mol | howManyPhases, localComposition, pureFluidStates, saltMixing |
| `g_{ii}` | molar energy of an i-i contact (1); Radial distribution function of hard spheres at contac… (1) | J/mol | localComposition, pcSaftTheory |
| `g_{i}` | standard-state molar Gibbs energy of species i, ideal … (2); The derivative of tm along y_i on the simplex, ln y_i … (1) | J/mol | clausGibbs, elementPotential, howManyPhases |
| `h` | Specific enthalpy of a phase. (2); the hydrogen-bonding kind, as an index (1); molar enthalpy of the pure gas (the total enthalpy of … (3); ideal-gas molar enthalpy at T, the standard-state enth… (1); +3 more | J/kg, J/mol, kJ/kg, kJ/mol, kmol/h | pureFluidStates, solventMixture, standardState, syngas, thermoExperiments +2 |
| `h_{\mathrm{in}}` | Specific enthalpy at the device inlet. (2) | kJ/kg | rankineCycle, thermodynamicSystem |
| `h_{\mathrm{out}}` | Specific enthalpy at the device outlet. (2) | kJ/kg | rankineCycle, thermodynamicSystem |
| `h_{i}` | molar enthalpy of species i as an ideal gas at T, elem… (2); enthalpy of formation of species i at 298.15 K (2); The log-activity of component i at the feed, ln(z_i ga… (2); the molar enthalpy of species i on the elements datum,… (1); +3 more | J/mol, kJ/mol | clausGibbs, howManyPhases, reactionEnthalpy, solventMixture, standardState |
| `i` | the species index (2); which ion (1); the index of a component (4); the component whose coefficient is evaluated (2); +1 more | - | declaredPathways, electrolyteModels, fourWaysMixture, mixtureEquilibrium, phasesInContact +2 |
| `j` | the reaction index, over the declared reactions only (1); the index of an element potential, 1 to M; in the Newt… (1); a summation index over the components (2); a second solvent of the blend, in the pair sum (1) | - | declaredPathways, elementPotential, fourWaysMixture, solventMixture |
| `k` | the index of a kept point (2); the index of an element balance, 1 to M (1); a summation index over the components (2); Boltzmann constant. (5); +3 more | J/K | databaseToParameters, elementPotential, fourWaysMixture, pcSaftTheory, slePair +3 |
| `l_{i}` | bulk factor of molecule i, from r_i and q_i (3) | - | cosmoSacTheory, localComposition, unifacTheory |
| `l_{j}` | bulk factor of molecule j (3) | - | cosmoSacTheory, localComposition, unifacTheory |
| `m` | molality of the salt (1); integration variable running over molalities from zero… (1); Total mass of the substance. (1); Mass inside the boundary. (1); +1 more | K/Pa, kg, mol/kg | electrolyteModels, pureFluidStates, thermodynamicSystem, thermometerTrust |
| `m_{i}` | molality of species i (3); molality of ion i: moles per kilogram of water (1); Number of segments in the chain of component i. (1); Chain length of component i. (1); +1 more | mol/kg, mol/kg*water | bjerrum, electrolyteModels, pcSaftTheory, saltMixing, sourWater |
| `m_{j}` | molality of form j (1); Chain length of component j. (1); molality of master species j (1) | mol/kg | bjerrum, pcSaftTheory, sourWater |
| `n` | the vector of outlet molar flows, one entry per species (1); the amount of the solid moved from the gas atoms to th… (2); The set of all the amounts, held fixed in a derivative… (1); Total moles of the mixture. (1); +3 more | mol, mol/s | declaredPathways, elementPotential, gibbsChemicalPotential, mixtureEquilibrium, pcSaftTheory +3 |
| `n_{i}` | amount of species i at equilibrium (the unknowns) (3); the primal step: the change in the logarithm of specie… (1); Amount of component \(i\). (3); Moles of component i. (1); +1 more | mol, mol/s | clausGibbs, elementPotential, equilibriumLandscapes, gibbsChemicalPotential, mixtureEquilibrium +1 |
| `n_{j}` | the amount of solvent j, the index of the sum (1); total of master species j supplied by the apparent com… (1) | mol, mol/kg | solventMixture, sourWater |
| `p` | the polar kind, as an index (1); (derivation) the standard pressure, 1 bar (1) | bar | solventMixture, standardState |
| `p_{i}` | Partial pressure of component i in the vapour. (1); equilibrium partial pressure of component i over the s… (1) | Pa | phasesInContact, sourWater |
| `q` | Meissner's parameter of the salt: selects the curve, f… (1); Heat received by the gas. (1) | J/mol | electrolyteEngineering, thermoExperiments |
| `q_{i}` | area parameter of molecule i, A_i divided by q_0 (3); the competitive {@langmuir-isotherm/Langmuir} loading … (1) | mol/kg | cosmoSacTheory, localComposition, syngas, unifacTheory |
| `r` | mole ratio of hydrogen sulfide to sulfur dioxide in th… (1); distance from the centre of the central ion (1); The saturation residual of a measured saturated compos… (1); the H2/CO ratio of the gas (1) | m, mol/mol | clausGibbs, electrolyteModels, saltMixing, syngas |
| `r_{i}` | volume parameter of molecule i, V_i divided by r_0 (3) | - | cosmoSacTheory, localComposition, unifacTheory |
| `r_{k}` | the residual at point k (1); The activity residual of row k: how far the model with… (1) | K | databaseToParameters, saltMixing |
| `s` | the index of the pure solid (1); the sign the engine assigns at that cell: +1 when the … (1); Specific entropy of a phase. (1); Molar entropy of the gas. (1); +1 more | J/K*kg, J/K*mol, K | elementPotential, equilibriumLandscapes, pureFluidStates, thermoExperiments, thermometerTrust |
| `s_{i}` | molar entropy of species i as an ideal gas at T and 1 … (1); absolute entropy of species i at 298.15 K and 1 bar (1) | J/K*mol | clausGibbs |
| `s_{j}` | the sign the engine assigns reaction j; it is never de… (1); Specific entropy of stream \(j\). (1) | kJ/K*kg | declaredPathways, thermodynamicSystem |
| `t` | Time. (2); Celsius temperature. (2) | degC, s | thermodynamicSystem, whatIsTemperature |
| `u` | Molar internal energy of the gas, \(u = h - P v\). (1); Specific internal energy. (1); Reduced volume: the molar volume in units of the co-vo… (1) | J/mol, kJ/kg | thermoExperiments, thermodynamicSystem, twoRoots |
| `v` | Specific volume, the volume of one kilogram. (2); (derivation) molar volume (4) | m3/kg, m3/mol | pureFluidStates, standardState, thermoExperiments, thermodynamicSystem, thermometerTrust +1 |
| `w` | The mass of water in the solution. (1); steam fed (1); the declared bed capacity: kilograms of adsorbent per … (1); Work received by the gas; positive on compression. (1) | J/mol, kg, kg/mol, kmol/h | saltMixing, syngas, thermoExperiments |
| `x` | number of sulfur atoms in the molecule of sulfur vapou… (1); the liquid composition, the set of mole fractions (1); the Newton's unknown vector: the M element potentials … (1); liquid composition, held constant (1); +8 more | mol/mol | clausGibbs, databaseToParameters, elementPotential, fittedModelLimits, howManyPhases +5 |
| `x_{1}` | the liquid mole fraction of component 1 (9); The mole fraction of the dissolved solid (component 1)… (1); The ideal solubility: the mole fraction a saturated id… (1); The measured solubility at T. (1) | mol/mol | databaseToParameters, fittedModelLimits, fourWaysMixture, gibbsChemicalPotential, howManyPhases +3 |
| `x_{2}` | the liquid mole fraction of component 2 (6); The mole fraction of 1-butanol, 1 - x_1. (2) | mol/mol | databaseToParameters, fittedModelLimits, gibbsChemicalPotential, howManyPhases, localComposition +2 |
| `x_{i}` | mole fraction of component i in the liquid (17); the mole fraction of solvent i as declared (1) | mol/mol | cosmoSacTheory, databaseToParameters, fittedModelLimits, fourWaysMixture, gibbsChemicalPotential +8 |
| `x_{j}` | mole fraction of component j in the liquid (6); bulk mole fraction of j (1) | mol/mol | cosmoSacTheory, fourWaysMixture, localComposition, pcSaftTheory, unifacTheory |
| `x_{k}` | liquid mole fraction of the third component k (4); the measured liquid composition of point k (1) | mol/mol | fittedModelLimits, fourWaysMixture, localComposition |
| `y` | The trial composition: the mole fraction of water in t… (1); A trial composition: a point of the simplex. (1); Mole fraction of the first component in the vapour at … (1); A specific property of the mixture: the volume, the en… (1); +2 more | mol/mol | howManyPhases, phasesInContact, pureFluidStates, solventMixture, thermodynamicSystem |
| `y_{1}` | mole fraction of atomic sulfur S in the gas (1); Mole fraction of the first component in the vapour. (1) | mol/mol | clausGibbs, mixtureEquilibrium |
| `y_{i}` | mole fraction of species i in the gas (5); measured vapour mole fraction of component i (6); The mole fraction of component i in the trial phase. (1); Idealised reading at the pressure \(P_i\): the compres… (1) | K, mol/mol | clausGibbs, declaredPathways, elementPotential, fittedModelLimits, fourWaysMixture +7 |
| `z` | charge number of the ion (1); lattice coordination number (3); The composition of the feed, its mole fraction of wate… (1); Mole fraction of the first component in the feed. (1) | mol/mol | bjerrum, cosmoSacTheory, howManyPhases, localComposition, phasesInContact +1 |
| `z_{i}` | signed charge number of species i: +1 for Na+, -2 for … (2); charge number of ion i (+1 for Na+, -2 for SO4 2-) (2); The mole fraction of component i in the feed. (2) | - | bjerrum, electrolyteModels, howManyPhases, saltMixing, sourWater +1 |

### 3.2 Conflicts

**Same symbol, different meanings, in two or more modules (139).**

- `\gamma_{i}`: activity coefficient of species i, from the Davies model of… [bjerrumLesson.ts:97] | activity coefficient of component i in the liquid [cosmoSacTheoryLesson.ts:76] | combinatorial part: molecular size and shape [cosmoSacTheoryLesson.ts:77] | residual part: contacts between surface segments [cosmoSacTheoryLesson.ts:78]
- `x`: number of sulfur atoms in the molecule of sulfur vapour tha… [clausGibbsLesson.ts:76] | the liquid composition, the set of mole fractions [databaseToParametersLesson.ts:210] | the Newton's unknown vector: the M element potentials and l… [elementPotentialLesson.ts:149] | liquid composition, held constant [fittedModelLimitsLesson.ts:205]
- `G`: Gibbs energy of the gas mixture [clausGibbsLesson.ts:99] | the total Gibbs energy of the outlet mixture, the function … [declaredPathwaysLesson.ts:85] | the Gibbs energy of the system [elementPotentialLesson.ts:261] | the change of the Gibbs energy for that move [elementPotentialLesson.ts:263]
- `A`: Debye-Hückel slope of the Davies model; 0.51 at 298.15 K [bjerrumLesson.ts:222] | the atom matrix: one row per element, one column per specie… [declaredPathwaysLesson.ts:90] | Debye-Hückel slope of water at 25 °C on the log10 scale, 0.… [electrolyteEngineeringLesson.ts:69] | Davies' slope on the log10 scale, 0.51 at 25 °C in the engi… [electrolyteModelsLesson.ts:168]
- `N`: the number of species in the list [declaredPathwaysLesson.ts:129] | the total amount, an unknown of the Newton, equal to the su… [elementPotentialLesson.ts:139] | the change in the logarithm of the total in the same iterat… [elementPotentialLesson.ts:301] | the number of measured points inside the model curve’s scan… [fourWaysMixtureLesson.ts:336]
- `\Delta H`: standard enthalpy of dissolution of the solid, positive whe… [electrolyteTemperatureLesson.ts:141] | the standard reaction enthalpy: the enthalpy change when th… [reactionEnthalpyLesson.ts:77] | The van't Hoff enthalpy the record pairs with it (dH). [saltMixingLesson.ts:244] | The enthalpy of melting at T (liquid minus crystal), along … [slePairLesson.ts:144]
- `k`: the index of a kept point [databaseToParametersLesson.ts:270] | the index of an element balance, 1 to M [elementPotentialLesson.ts:194] | a summation index over the components [fourWaysMixtureLesson.ts:178] | Boltzmann constant. [pcSaftTheoryLesson.ts:82]
- `n`: the vector of outlet molar flows, one entry per species [declaredPathwaysLesson.ts:89] | the amount of the solid moved from the gas atoms to the sol… [elementPotentialLesson.ts:262] | The set of all the amounts, held fixed in a derivative at c… [gibbsChemicalPotentialLesson.ts:138] | Total moles of the mixture. [mixtureEquilibriumLesson.ts:189]
- `h`: Specific enthalpy of a phase. [pureFluidStatesLesson.ts:200] | the hydrogen-bonding kind, as an index [solventMixtureLesson.ts:167] | molar enthalpy of the pure gas (the total enthalpy of a str… [standardStateLesson.ts:79] | ideal-gas molar enthalpy at T, the standard-state enthalpy … [standardStateLesson.ts:170]
- `h_{i}`: molar enthalpy of species i as an ideal gas at T, elements … [clausGibbsLesson.ts:168] | enthalpy of formation of species i at 298.15 K [clausGibbsLesson.ts:170] | The log-activity of component i at the feed, ln(z_i gamma_i… [howManyPhasesLesson.ts:273] | the molar enthalpy of species i on the elements datum, at t… [reactionEnthalpyLesson.ts:255]
- `K`: the {@equilibrium-constant/equilibrium constant} of that re… [elementPotentialLesson.ts:233] | the equilibrium constant of the reaction in activities; for… [equilibriumLandscapesLesson.ts:116] | the equilibrium constant of the overall reaction, on the st… [equilibriumLandscapesLesson.ts:287] | The solubility product of the saturating solid at the measu… [saltMixingLesson.ts:451]
- `\gamma_{\pm}`: mean ionic activity coefficient of the salt on the molality… [electrolyteEngineeringLesson.ts:68] | mean ionic activity coefficient of the salt: the quantity m… [electrolyteModelsLesson.ts:132] | eNRTL's mean coefficient on the mole-fraction scale, before… [electrolyteModelsLesson.ts:234] | mean ionic activity coefficient the engine computed with on… [electrolyteModelsLesson.ts:264]
- `y`: The trial composition: the mole fraction of water in the sm… [howManyPhasesLesson.ts:226] | A trial composition: a point of the simplex. [howManyPhasesLesson.ts:320] | Mole fraction of the first component in the vapour at the e… [phasesInContactLesson.ts:205] | A specific property of the mixture: the volume, the enthalp… [pureFluidStatesLesson.ts:143]
- `i`: the species index [declaredPathwaysLesson.ts:100] | which ion [electrolyteModelsLesson.ts:118] | the index of a component [fourWaysMixtureLesson.ts:74] | the component whose coefficient is evaluated [fourWaysMixtureLesson.ts:176]
- `\gamma_{1}`: the activity coefficient of component 1 in the liquid; that… [databaseToParametersLesson.ts:177] | activity coefficient of component 1, computed from the meas… [fittedModelLimitsLesson.ts:135] | activity coefficient of component 1 at infinite dilution in… [fittedModelLimitsLesson.ts:175] | The activity coefficient of the solid in the solution, refe… [slePairLesson.ts:111]
- `n_{i}`: amount of species i at equilibrium (the unknowns) [clausGibbsLesson.ts:100] | the primal step: the change in the logarithm of species i's… [elementPotentialLesson.ts:300] | Amount of component \(i\). [gibbsChemicalPotentialLesson.ts:140] | Moles of component i. [mixtureEquilibriumLesson.ts:188]
- `B`: Bromley's parameter of the salt, from its pair record or bu… [electrolyteEngineeringLesson.ts:72] | second virial coefficient of the salt as it enters the acti… [electrolyteModelsLesson.ts:204] | Dimensionless covolume group of the cubic, \(b P/(R T)\). [thermometerTrustLesson.ts:106] | The co-volume made dimensionless with the pressure; a root … [twoRootsLesson.ts:122]
- `F`: the vector of the M + 1 residuals [elementPotentialLesson.ts:150] | Number of intensive variables that remain free at equilibri… [phasesInContactLesson.ts:127] | The long-range Debye-Hückel term, −A_φ[√I/(1 + b√I) + (2/b)… [saltMixingLesson.ts:177] | the feed flow [syngasLesson.ts:416]
- `Q`: heat added to the reactor [clausGibbsLesson.ts:201] | the heat of the isothermal balance per mole of ammonia made… [reactionEnthalpyLesson.ts:199] | (derivation) reaction quotient: the activity product at the… [standardStateLesson.ts:354] | the reactor duty: positive is heat supplied to the gas, neg… [syngasLesson.ts:117]
- `\alpha`: misfit constant [cosmoSacTheoryLesson.ts:123] | the non-randomness parameter of the pair, held at ${ALPHA} … [databaseToParametersLesson.ts:187] | 2 kg^½ mol^−½ for a 1:1 salt. [saltMixingLesson.ts:202] | The NRTL non-randomness, held at 0.3 unless the control is … [slePairLesson.ts:241]
- `b`: the atom inventory of the feed, element by element [declaredPathwaysLesson.ts:93] | Pitzer's closest-approach constant, 1.2 for every salt [electrolyteModelsLesson.ts:203] | Coefficient of \(\mathrm{d}y\) in a differential of two var… [thermodynamicSystemLesson.ts:213] | Covolume of the Soave-Redlich-Kwong equation. [thermometerTrustLesson.ts:104]
- `m_{i}`: molality of species i [bjerrumLesson.ts:98] | molality of ion i: moles per kilogram of water [electrolyteModelsLesson.ts:116] | Number of segments in the chain of component i. [pcSaftTheoryLesson.ts:121] | Chain length of component i. [pcSaftTheoryLesson.ts:166]
- `s`: the index of the pure solid [elementPotentialLesson.ts:270] | the sign the engine assigns at that cell: +1 when the overa… [equilibriumLandscapesLesson.ts:169] | Specific entropy of a phase. [pureFluidStatesLesson.ts:201] | Molar entropy of the gas. [thermoExperimentsLesson.ts:69]
- `m`: molality of the salt [electrolyteModelsLesson.ts:141] | integration variable running over molalities from zero to m [electrolyteModelsLesson.ts:142] | Total mass of the substance. [pureFluidStatesLesson.ts:146] | Mass inside the boundary. [thermodynamicSystemLesson.ts:100]
- `y_{i}`: mole fraction of species i in the gas [clausGibbsLesson.ts:107] | measured vapour mole fraction of component i [fittedModelLimitsLesson.ts:129] | The mole fraction of component i in the trial phase. [howManyPhasesLesson.ts:228] | Idealised reading at the pressure \(P_i\): the compressibil… [thermometerTrustLesson.ts:135]
- `x_{1}`: the liquid mole fraction of component 1 [databaseToParametersLesson.ts:181] | The mole fraction of the dissolved solid (component 1) in t… [slePairLesson.ts:110] | The ideal solubility: the mole fraction a saturated ideal s… [slePairLesson.ts:169] | The measured solubility at T. [slePairLesson.ts:211]
- `z`: charge number of the ion [bjerrumLesson.ts:223] | lattice coordination number [cosmoSacTheoryLesson.ts:187] | The composition of the feed, its mole fraction of water; th… [howManyPhasesLesson.ts:123] | Mole fraction of the first component in the feed. [phasesInContactLesson.ts:203]
- `\pi`: the number pi, 3.14159... [cosmoSacTheoryLesson.ts:226] | ratio of the circumference of a circle to its diameter [electrolyteModelsLesson.ts:124] | the vector of all M element potentials [elementPotentialLesson.ts:144] | Number of phases in equilibrium. [thermodynamicSystemLesson.ts:138]
- `a_{i}`: activity of species i on the molality basis [bjerrumLesson.ts:96] | Activity of component \(i\): \(\mu_i\) less its pure-liquid… [gibbsChemicalPotentialLesson.ts:212] | The activity of component i, x_i gamma_i; the engine's `act… [howManyPhasesLesson.ts:100] | the constant coefficient of the heat-capacity polynomial of… [reactionEnthalpyLesson.ts:173]
- `C`: closest-approach coefficient, a function of q and I [electrolyteEngineeringLesson.ts:95] | third virial coefficient of the salt as it enters the activ… [electrolyteModelsLesson.ts:205] | third Pitzer parameter of the salt, from its catalogue reco… [electrolyteModelsLesson.ts:208] | Number of components. [phasesInContactLesson.ts:89]
- `\tau_{12}`: the NRTL interaction term of 1 with 2 [databaseToParametersLesson.ts:182] | interaction term of the ordered pair 1, 2 [fittedModelLimitsLesson.ts:177] | dimensionless interaction energy of 1 with 2 [localCompositionLesson.ts:175] | The dimensionless interaction parameter of the pair, indice… [slePairLesson.ts:233]
- `\tau_{21}`: the NRTL interaction term of 2 with 1 [databaseToParametersLesson.ts:179] | interaction term of the ordered pair 2, 1 [fittedModelLimitsLesson.ts:176] | dimensionless interaction energy of 2 with 1 [localCompositionLesson.ts:176] | As τ₁₂, with the indices swapped. [slePairLesson.ts:234]
- `\varepsilon`: permittivity of water, relative permittivity times the vacu… [electrolyteModelsLesson.ts:122] | The declared tolerance of the certificate, printed with eve… [howManyPhasesLesson.ts:316] | First constant of the generalised cubic; one minus the squa… [twoRootsLesson.ts:165] | Assumed emissivity of the surface. [whatIsTemperatureLesson.ts:272]
- `a`: methane fed [syngasLesson.ts:372] | Coefficient of \(\mathrm{d}x\) in a differential of two var… [thermodynamicSystemLesson.ts:212] | Attraction parameter of the Soave-Redlich-Kwong equation at… [thermometerTrustLesson.ts:103] | Attraction parameter of the cubic, a function of temperatur… [twoRootsLesson.ts:108]
- `c`: the index of the condensing species [elementPotentialLesson.ts:271] | The centre of the box. [howManyPhasesLesson.ts:325] | the cohesive energy density [solventMixtureLesson.ts:106] | CO2 fed [syngasLesson.ts:373]
- `j`: the reaction index, over the declared reactions only [declaredPathwaysLesson.ts:101] | the index of an element potential, 1 to M; in the Newton fo… [elementPotentialLesson.ts:195] | a summation index over the components [fourWaysMixtureLesson.ts:177] | a second solvent of the blend, in the pair sum [solventMixtureLesson.ts:180]
- `r`: mole ratio of hydrogen sulfide to sulfur dioxide in the gas [clausGibbsLesson.ts:242] | distance from the centre of the central ion [electrolyteModelsLesson.ts:120] | The saturation residual of a measured saturated composition… [saltMixingLesson.ts:445] | the H2/CO ratio of the gas [syngasLesson.ts:67]
- `\Delta G`: the standard Gibbs energy change of the overall reaction as… [equilibriumLandscapesLesson.ts:268] | Gibbs energy of mixing, per mole of mixture. [mixtureEquilibriumLesson.ts:224] | (derivation) Gibbs energy change of the system [standardStateLesson.ts:306] | (derivation) Gibbs energy of reaction at the actual composi… [standardStateLesson.ts:352]
- `\beta`: first Pitzer parameter of the salt, from its catalogue reco… [electrolyteModelsLesson.ts:206] | optional fourth parameter, zero unless the record carries o… [electrolyteModelsLesson.ts:209] | The fraction of the feed, in moles, that forms the butanol-… [howManyPhasesLesson.ts:129] | Reduced attraction: it grows as the temperature falls. [twoRootsLesson.ts:161]
- `w`: The mass of water in the solution. [saltMixingLesson.ts:210] | steam fed [syngasLesson.ts:375] | the declared bed capacity: kilograms of adsorbent per mole … [syngasLesson.ts:414] | Work received by the gas; positive on compression. [thermoExperimentsLesson.ts:68]
- … 99 more not listed (the 40 with most meanings and modules are shown).

**One quantity, several symbols or several units (curated quantities).**

- **efficiency** over 2 modules: symbols (4): `\eta_{\mathrm{th}}` (1, e.g. rankineCycleLesson.ts:108), `\eta_{\mathrm{C}}` (1, e.g. rankineCycleLesson.ts:136), `\eta_{\mathrm{s}}` (1, e.g. rankineCycleLesson.ts:174), `\eta_{s}` (1, e.g. thermodynamicSystemLesson.ts:285)
- **enthalpy** over 14 modules: units: `J/mol` (14, e.g. clausGibbsLesson.ts:168), `kJ/kg` (10, e.g. rankineCycleLesson.ts:84), `kJ/mol` (4, e.g. standardStateLesson.ts:79), `J/kg` (3, e.g. pureFluidStatesLesson.ts:193), `W` (2, e.g. clausGibbsLesson.ts:199), `kW` (2, e.g. syngasLesson.ts:119); symbols (21): `h_{i}` (5, e.g. clausGibbsLesson.ts:168), `h` (5, e.g. pureFluidStatesLesson.ts:200), `H_{\mathrm{out}}` (2, e.g. clausGibbsLesson.ts:199), `H_{\mathrm{in}}` (2, e.g. clausGibbsLesson.ts:200), `\Delta H_{\mathrm{rxn}}` (2, e.g. equilibriumLandscapesLesson.ts:123), `H` (2, e.g. gibbsChemicalPotentialLesson.ts:90), `h_{\mathrm{in}}` (2, e.g. rankineCycleLesson.ts:84), `h_{\mathrm{out}}` (2, e.g. rankineCycleLesson.ts:85) …
- **entropy** over 9 modules: units: `J/K` (6, e.g. gibbsChemicalPotentialLesson.ts:91), `J/K*mol` (4, e.g. clausGibbsLesson.ts:169), `kW/K` (4, e.g. rankineCycleLesson.ts:135), `J/K*kg` (3, e.g. pureFluidStatesLesson.ts:195), `kJ/K*kg` (3, e.g. thermodynamicSystemLesson.ts:110), `kJ/K*mol` (1, e.g. standardStateLesson.ts:297); symbols (16): `S` (5, e.g. gibbsChemicalPotentialLesson.ts:91), `s` (2, e.g. pureFluidStatesLesson.ts:201), `\dot{S}_{\mathrm{gen}}` (2, e.g. rankineCycleLesson.ts:135), `s_{i}` (1, e.g. clausGibbsLesson.ts:169), `\delta S_{\mathrm{gen}}` (1, e.g. gibbsChemicalPotentialLesson.ts:92), `s_{\mathrm{g}}` (1, e.g. pureFluidStatesLesson.ts:195), `s_{\mathrm{f}}` (1, e.g. pureFluidStatesLesson.ts:196), `\dot{S}_{3}` (1, e.g. rankineCycleLesson.ts:139) …
- **gas constant** over 22 modules: units: `J/K*mol` (26, e.g. clausGibbsLesson.ts:105), `kcal/K*mol` (1, e.g. cosmoSacTheoryLesson.ts:147), `kJ/K*mol` (1, e.g. standardStateLesson.ts:351), `J/K` (1, e.g. thermodynamicSystemLesson.ts:223); symbols (2): `R` (28, e.g. clausGibbsLesson.ts:105), `k` (1, e.g. thermodynamicSystemLesson.ts:223)
- **Gibbs energy** over 14 modules: units: `J/mol` (16, e.g. clausGibbsLesson.ts:104), `J` (6, e.g. clausGibbsLesson.ts:99), `kJ/mol` (4, e.g. standardStateLesson.ts:298), `J/kg` (3, e.g. pureFluidStatesLesson.ts:197), `J/s` (2, e.g. declaredPathwaysLesson.ts:85); symbols (19): `G` (9, e.g. clausGibbsLesson.ts:99), `\Delta G` (5, e.g. equilibriumLandscapesLesson.ts:268), `g` (3, e.g. howManyPhasesLesson.ts:133), `g_{i}` (2, e.g. clausGibbsLesson.ts:104), `\Delta g` (2, e.g. clausGibbsLesson.ts:176), `g_{8}` (1, e.g. clausGibbsLesson.ts:174), `g_{2}` (1, e.g. clausGibbsLesson.ts:175), `\Phi` (1, e.g. elementPotentialLesson.ts:125) …
- **heat / duty** over 7 modules: units: `J` (5, e.g. gibbsChemicalPotentialLesson.ts:89), `kW` (5, e.g. rankineCycleLesson.ts:81), `W` (3, e.g. clausGibbsLesson.ts:201), `J/mol` (2, e.g. thermoExperimentsLesson.ts:67); symbols (11): `\dot{Q}` (4, e.g. rankineCycleLesson.ts:81), `Q` (2, e.g. clausGibbsLesson.ts:201), `\delta Q` (1, e.g. gibbsChemicalPotentialLesson.ts:89), `\dot{Q}_{\mathrm{b}}` (1, e.g. rankineCycleLesson.ts:104), `\dot{Q}_{\mathrm{c}}` (1, e.g. rankineCycleLesson.ts:105), `q` (1, e.g. thermoExperimentsLesson.ts:67), `\delta q` (1, e.g. thermoExperimentsLesson.ts:70), `\dot{Q}_{k}` (1, e.g. thermodynamicSystemLesson.ts:108) …
- **heat capacity** over 3 modules: units: `J/K*mol` (2, e.g. slePairLesson.ts:143), `J/K` (2, e.g. whatIsTemperatureLesson.ts:96); symbols (4): `\Delta C_{p}` (1, e.g. slePairLesson.ts:143), `C_{v}` (1, e.g. thermodynamicSystemLesson.ts:217), `C_{1}` (1, e.g. whatIsTemperatureLesson.ts:96), `C_{2}` (1, e.g. whatIsTemperatureLesson.ts:97)
- **mass flow** over 2 modules: symbols (2): `\dot{m}` (2, e.g. rankineCycleLesson.ts:83), `\dot{m}_{j}` (1, e.g. thermodynamicSystemLesson.ts:102)
- **mass fraction** over 2 modules: symbols (2): `x` (1, e.g. pureFluidStatesLesson.ts:140), `w_{i}` (1, e.g. solventMixtureLesson.ts:213)
- **molar flow** over 3 modules: units: `mol/s` (5, e.g. declaredPathwaysLesson.ts:89), `kmol/h` (5, e.g. syngasLesson.ts:68); symbols (9): `\dot{n}` (2, e.g. reactionEnthalpyLesson.ts:251), `n` (1, e.g. declaredPathwaysLesson.ts:89), `n_{0}` (1, e.g. declaredPathwaysLesson.ts:94), `\dot{F}` (1, e.g. reactionEnthalpyLesson.ts:227), `n_{\ce{H2}}` (1, e.g. syngasLesson.ts:68), `n_{\ce{CO}}` (1, e.g. syngasLesson.ts:70), `n_{\ce{CO2}}` (1, e.g. syngasLesson.ts:75), `n_{\ce{H2O}}` (1, e.g. syngasLesson.ts:127) …
- **molar mass** over 3 modules: units: `g/mol` (2, e.g. saltMixingLesson.ts:411), `kg/mol` (1, e.g. electrolyteModelsLesson.ts:239); symbols (3): `M_{w}` (1, e.g. electrolyteModelsLesson.ts:239), `M_{\mathrm{KCl}}` (1, e.g. saltMixingLesson.ts:411), `M_{i}` (1, e.g. solventMixtureLesson.ts:214)
- **mole fraction** over 20 modules: symbols (32): `x_{i}` (18, e.g. cosmoSacTheoryLesson.ts:102), `y_{i}` (12, e.g. clausGibbsLesson.ts:107), `x_{1}` (11, e.g. databaseToParametersLesson.ts:181), `x_{2}` (8, e.g. databaseToParametersLesson.ts:178), `x_{j}` (7, e.g. cosmoSacTheoryLesson.ts:189), `x` (6, e.g. fittedModelLimitsLesson.ts:259), `x_{k}` (4, e.g. fittedModelLimitsLesson.ts:234), `y_{1}` (2, e.g. clausGibbsLesson.ts:220) …
- **pressure** over 18 modules: units: `Pa` (21, e.g. clausGibbsLesson.ts:108), `bar` (2, e.g. standardStateLesson.ts:82), `kPa` (1, e.g. thermodynamicSystemLesson.ts:258); symbols (2): `P` (23, e.g. clausGibbsLesson.ts:108), `P_{i}` (1, e.g. thermometerTrustLesson.ts:137)
- **temperature** over 29 modules: units: `K` (56, e.g. clausGibbsLesson.ts:106), `K*degC*or` (2, e.g. whatIsTemperatureLesson.ts:103), `m` (1, e.g. pcSaftTheoryLesson.ts:115); symbols (18): `T` (39, e.g. clausGibbsLesson.ts:106), `a_{ij}` (3, e.g. fittedModelLimitsLesson.ts:232), `T_{b}` (3, e.g. thermoExperimentsLesson.ts:71), `T_{0}` (2, e.g. reactionEnthalpyLesson.ts:116), `T_{1}` (2, e.g. whatIsTemperatureLesson.ts:103), `T_{2}` (2, e.g. whatIsTemperatureLesson.ts:104), `b_{12}` (1, e.g. databaseToParametersLesson.ts:185), `d_{i}` (1, e.g. pcSaftTheoryLesson.ts:115) …
- **time** over 2 modules: symbols (2): `t` (2, e.g. thermodynamicSystemLesson.ts:101), `\theta` (1, e.g. whatIsTemperatureLesson.ts:106)
- **volume** over 9 modules: units: `m3` (6, e.g. gibbsChemicalPotentialLesson.ts:136), `b3*c5*u0*u0` (1, e.g. cosmoSacTheoryLesson.ts:183), `MPa` (1, e.g. solventMixtureLesson.ts:181), `m3/mol` (1, e.g. standardStateLesson.ts:295); symbols (13): `V` (5, e.g. gibbsChemicalPotentialLesson.ts:136), `r_{i}` (3, e.g. cosmoSacTheoryLesson.ts:180), `\phi_{i}` (3, e.g. cosmoSacTheoryLesson.ts:185), `r_{0}` (1, e.g. cosmoSacTheoryLesson.ts:183), `r_{j}` (1, e.g. localCompositionLesson.ts:227), `\Phi_{i}` (1, e.g. solventMixtureLesson.ts:172), `\Phi_{j}` (1, e.g. solventMixtureLesson.ts:173), `\Phi_{0}` (1, e.g. solventMixtureLesson.ts:175) …
- **work / power** over 3 modules: units: `kW` (4, e.g. rankineCycleLesson.ts:82), `J/mol` (1, e.g. thermoExperimentsLesson.ts:68), `J` (1, e.g. thermodynamicSystemLesson.ts:199); symbols (5): `\dot{W}` (2, e.g. rankineCycleLesson.ts:82), `\dot{W}_{\mathrm{t}}` (1, e.g. rankineCycleLesson.ts:106), `\dot{W}_{\mathrm{p}}` (1, e.g. rankineCycleLesson.ts:107), `w` (1, e.g. thermoExperimentsLesson.ts:68), `W` (1, e.g. thermodynamicSystemLesson.ts:199)

**The same wording of a meaning under different symbols (generic rule, 3; first 25).**

- "base of the natural logarithm": `\mathrm{e}` [whatIsTemperatureLesson.ts:108], `e` [electrolyteModelsLesson.ts:213]
- "Number of components.": `C` [phasesInContactLesson.ts:89], `N` [mixtureEquilibriumLesson.ts:86]
- "integration variable, temperature": `T` [standardStateLesson.ts:275], `\theta` [clausGibbsLesson.ts:173]

**Sign conventions stated in a heat, duty, work or power gloss.**

- `Q` [clausGibbsLesson.ts:201] (into): heat added to the reactor
- `\delta Q` [gibbsChemicalPotentialLesson.ts:89] (out): Heat received by the system from the bath.
- `\dot{W}` [rankineCycleLesson.ts:82] (into): Shaft power into the device (negative for the turbine; zero for the boiler and the condenser).
- `\dot{Q}_{\mathrm{c}}` [rankineCycleLesson.ts:105] (out): Heat in the condenser (negative: rejected).
- `\dot{W}_{\mathrm{t}}` [rankineCycleLesson.ts:106] (into): Shaft power of the turbine (negative: delivered).
- `\dot{W}_{\mathrm{p}}` [rankineCycleLesson.ts:107] (into): Shaft power of the pump (positive: absorbed).
- `\dot{Q}` [reactionEnthalpyLesson.ts:249] (into): the heat the reactor exchanges with its surroundings, positive into the reactor
- `q` [thermoExperimentsLesson.ts:67] (out): Heat received by the gas.
- `w` [thermoExperimentsLesson.ts:68] (out): Work received by the gas; positive on compression.
- `\dot{Q}` [thermodynamicSystemLesson.ts:104] (into): Heat flow across the boundary, positive into the system; the sum of the \(\dot Q_k\).
- `\dot{W}` [thermodynamicSystemLesson.ts:105] (into): Work flow across the boundary, positive into the system.
- `Q` [thermodynamicSystemLesson.ts:198] (into): Heat crossing the boundary during a process, positive into the system.
- … 2 more
- **CONFLICT**: heat or work is glossed as into the system (clausGibbsLesson.ts:201) and as out of it (gibbsChemicalPotentialLesson.ts:89) in this branch.

### 3.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| 25 C / 298.15 K | 27 | 13 | bjerrumLesson.ts:222: Debye-Hückel slope of the Davies model; 0.51 at 298.15 K |
| 1 bar / 1 atm / 101 325 Pa | 10 | 6 | clausGibbsLesson.ts:104: standard-state molar Gibbs energy of species i, ideal gas a… |
| ideal gas | 18 | 10 | clausGibbsLesson.ts:104: standard-state molar Gibbs energy of species i, ideal gas a… |
| pure liquid | 10 | 5 | equilibriumLandscapesLesson.ts:287: the equilibrium constant of the overall reaction, on the st… |
| infinite dilution | 9 | 6 | cosmoSacTheoryLesson.ts:205: activity coefficient of i at infinite dilution in the other… |
| standard state | 17 | 7 | clausGibbsLesson.ts:104: standard-state molar Gibbs energy of species i, ideal gas a… |
| reference state / datum | 18 | 9 | clausGibbsLesson.ts:168: molar enthalpy of species i as an ideal gas at T, elements … |
| elements / formation | 4 | 3 | clausGibbsLesson.ts:170: enthalpy of formation of species i at 298.15 K |
| triple point / 0 C | 2 | 2 | slePairLesson.ts:142: The melting temperature of the crystal (taken equal to its … |


## 4. 3. Transport phenomena (`transport`)

Modules: correlationSimplicityLesson, dimensionlessGroupsLesson, fastSlowLesson.

### 4.1 Symbols

110 distinct symbols; 36 appear in more than one module or with more than one meaning and are listed (the other 74 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `D` | the pipe diameter (1); diffusion coefficient of the species in the fluid (3) | m, m2/s | correlationSimplicity, dimensionlessGroups |
| `F` | the relation among the variables, in any units (1); flow through the tank (1) | mol/s | correlationSimplicity, fastSlow |
| `L` | the length of pipe (1); characteristic length, chosen by the equipment (3); characteristic length of the body, volume over surface… (1) | m | correlationSimplicity, dimensionlessGroups |
| `P` | the pool, A and B together (1); a small change of the pool (1) | kmol | fastSlow |
| `U` | the outer-flow velocity (1); characteristic velocity of the flow, chosen by the equ… (2) | m/s | correlationSimplicity, dimensionlessGroups |
| `\Phi` | the same relation, rewritten among the groups (1); the function the groups are related by, unspecified by… (1) | - | correlationSimplicity |
| `\Pi_{1}` | the first dimensionless group (1); a group of the basis (here the pressure-drop group) (1); the replacement group, as valid as the one it replaces (1) | - | correlationSimplicity |
| `\alpha` | the {@thermal-diffusivity/thermal diffusivity}, k/(rho… (4) | m2/s | correlationSimplicity, dimensionlessGroups |
| `\lambda` | a rate of return to the fixed point (an eigenvalue of … (1); rate at which the fast pair approaches equilibrium (1); decay rate of a mode (1) | /s, /time | correlationSimplicity, fastSlow |
| `\mathrm{Nu}` | the Nusselt number of a pipe, h D/k (3) | - | correlationSimplicity, dimensionlessGroups |
| `\mathrm{Pr}` | the Prandtl number, c_p mu/k (5) | - | correlationSimplicity, dimensionlessGroups |
| `\mathrm{Re}` | the Reynolds number (5); that distance, in natural-log units (one decade is ln … (1) | - | correlationSimplicity, dimensionlessGroups |
| `\mu` | the dynamic viscosity (3) | Pa*s | correlationSimplicity, dimensionlessGroups |
| `\nu` | the {@kinematic-viscosity/kinematic viscosity}, mu/rho (1); kinematic viscosity, the diffusivity of momentum (1); kinematic viscosity of the fluid (2) | m2/s | correlationSimplicity, dimensionlessGroups |
| `\rho` | the fluid density (3) | kg/m3 | correlationSimplicity, dimensionlessGroups |
| `\tau` | residence time of the fluid in the equipment (1); time constant of a tank (1) | s | dimensionlessGroups, fastSlow |
| `\varepsilon` | the wall roughness height (1); the growth rate of the master (in this section, not th… (1); ratio of the fast time scale to the slow one (2) | /time, m | correlationSimplicity, fastSlow |
| `a` | the ripple's relative amplitude, set with the control … (1); the turbulent term, -2.457 ln[(7/Re)^0.9 + 0.27 eps/D]… (1) | - | correlationSimplicity |
| `d` | gap between the reduced and the full outlet, in mole f… (1); a small change of the gap (1) | - | fastSlow |
| `d_{\mathrm{max}}` | largest value of the gap over all times (1); largest gap, in fraction of the charge (2) | - | fastSlow |
| `f` | the Darcy friction factor (1); right-hand side of the slow equation (1) | - | correlationSimplicity, fastSlow |
| `h` | the local film heat-transfer coefficient (3); the stable root of g(x, y) = 0, y as a function of x (1) | W/K*m2 | correlationSimplicity, dimensionlessGroups, fastSlow |
| `k` | an exponent vector in the null space of A (1); the ripple's frequency, in oscillations per decade of … (1); the fluid thermal conductivity (3); first-order rate constant (2) | /decade, /s, W/K*m | correlationSimplicity, dimensionlessGroups, fastSlow |
| `m` | any exponent, positive or negative (1); the fitted exponent (1) | - | correlationSimplicity |
| `n` | the number of variables chosen (1); the blending exponent: large n, a sharp corner (1); holdup of the tank (1) | mol | correlationSimplicity, fastSlow |
| `n_{A}` | amount of A in the vessel (2); a small change of the amount of A (2) | kmol | fastSlow |
| `n_{I}` | amount of the intermediate (1); a small change of the amount of I (1) | kmol | fastSlow |
| `n_{P}` | amount of the product (1); a small change of the amount of P (1) | kmol | fastSlow |
| `r` | the rank of the dimensional matrix (1); reduced rate of making C per reactor volume (2) | kmol/m3*s | correlationSimplicity, fastSlow |
| `s` | the radial coordinate (1); the spread of the correlations at one Re (1); time on the slow clock, t over τ_s (2); a small interval of dimensionless time (2) | m | correlationSimplicity, fastSlow |
| `t` | time, in units of 1/eps (2); time, on the slow clock (1); a small interval of time (3) | s | correlationSimplicity, fastSlow |
| `x` | the master variable: slow, unstable at the origin (3); here, the distance from the plate's leading edge (1); a small change of x (1) | m | correlationSimplicity, fastSlow |
| `x_{f}` | tracer mole fraction in the small tank, and leaving th… (1); a small change of the small tank's fraction (1) | - | fastSlow |
| `x_{s}` | tracer mole fraction in the big tank, and leaving it (1); a small change of the big tank's fraction (1) | - | fastSlow |
| `y` | the slave variable: fast, damped (2); the quantity correlated (f or Nu): here the engine's c… (1); fast variable, eliminated by the reduction (1); a small change of y (3); +1 more | - | correlationSimplicity, fastSlow |
| `z` | the axial coordinate (1); the product of the mode's rate and the step, with the … (1) | m | correlationSimplicity, fastSlow |

### 4.2 Conflicts

**Same symbol, different meanings, in two or more modules (19).**

- `y`: the slave variable: fast, damped [correlationSimplicityLesson.ts:334] | the quantity correlated (f or Nu): here the engine's curve [correlationSimplicityLesson.ts:452] | fast variable, eliminated by the reduction [fastSlowLesson.ts:80] | a small change of y [fastSlowLesson.ts:83]
- `k`: an exponent vector in the null space of A [correlationSimplicityLesson.ts:133] | the ripple's frequency, in oscillations per decade of Re, s… [correlationSimplicityLesson.ts:219] | the fluid thermal conductivity [correlationSimplicityLesson.ts:407] | first-order rate constant [dimensionlessGroupsLesson.ts:305]
- `s`: the radial coordinate [correlationSimplicityLesson.ts:254] | the spread of the correlations at one Re [correlationSimplicityLesson.ts:557] | time on the slow clock, t over τ_s [fastSlowLesson.ts:132] | a small interval of dimensionless time [fastSlowLesson.ts:137]
- `L`: the length of pipe [correlationSimplicityLesson.ts:173] | characteristic length, chosen by the equipment [dimensionlessGroupsLesson.ts:105] | characteristic length of the body, volume over surface or r… [dimensionlessGroupsLesson.ts:278]
- `\lambda`: a rate of return to the fixed point (an eigenvalue of the l… [correlationSimplicityLesson.ts:373] | rate at which the fast pair approaches equilibrium [fastSlowLesson.ts:185] | decay rate of a mode [fastSlowLesson.ts:273]
- `\nu`: the {@kinematic-viscosity/kinematic viscosity}, mu/rho [correlationSimplicityLesson.ts:412] | kinematic viscosity, the diffusivity of momentum [dimensionlessGroupsLesson.ts:70] | kinematic viscosity of the fluid [dimensionlessGroupsLesson.ts:106]
- `\varepsilon`: the wall roughness height [correlationSimplicityLesson.ts:196] | the growth rate of the master (in this section, not the wal… [correlationSimplicityLesson.ts:332] | ratio of the fast time scale to the slow one [fastSlowLesson.ts:88]
- `n`: the number of variables chosen [correlationSimplicityLesson.ts:88] | the blending exponent: large n, a sharp corner [correlationSimplicityLesson.ts:502] | holdup of the tank [fastSlowLesson.ts:125]
- `t`: time, in units of 1/eps [correlationSimplicityLesson.ts:335] | time, on the slow clock [fastSlowLesson.ts:81] | a small interval of time [fastSlowLesson.ts:84]
- `x`: the master variable: slow, unstable at the origin [correlationSimplicityLesson.ts:331] | here, the distance from the plate's leading edge [correlationSimplicityLesson.ts:405] | a small change of x [fastSlowLesson.ts:82]
- `h`: the local film heat-transfer coefficient [correlationSimplicityLesson.ts:406] | the stable root of g(x, y) = 0, y as a function of x [fastSlowLesson.ts:87]
- `D`: the pipe diameter [correlationSimplicityLesson.ts:174] | diffusion coefficient of the species in the fluid [dimensionlessGroupsLesson.ts:142]
- `F`: the relation among the variables, in any units [correlationSimplicityLesson.ts:90] | flow through the tank [fastSlowLesson.ts:126]
- `U`: the outer-flow velocity [correlationSimplicityLesson.ts:411] | characteristic velocity of the flow, chosen by the equipment [dimensionlessGroupsLesson.ts:104]
- `\mathrm{Re}`: the Reynolds number [correlationSimplicityLesson.ts:177] | that distance, in natural-log units (one decade is ln 10, a… [correlationSimplicityLesson.ts:456]
- `\tau`: residence time of the fluid in the equipment [dimensionlessGroupsLesson.ts:306] | time constant of a tank [fastSlowLesson.ts:124]
- `f`: the Darcy friction factor [correlationSimplicityLesson.ts:170] | right-hand side of the slow equation [fastSlowLesson.ts:85]
- `r`: the rank of the dimensional matrix [correlationSimplicityLesson.ts:89] | reduced rate of making C per reactor volume [fastSlowLesson.ts:186]
- `z`: the axial coordinate [correlationSimplicityLesson.ts:253] | the product of the mode's rate and the step, with the sign … [fastSlowLesson.ts:272]

**One quantity, several symbols or several units (curated quantities).**

- **diffusivity** over 2 modules: symbols (4): `\alpha` (4, e.g. correlationSimplicityLesson.ts:415), `D` (3, e.g. dimensionlessGroupsLesson.ts:142), `\nu` (1, e.g. dimensionlessGroupsLesson.ts:70), `D_{\mathrm{eff}}` (1, e.g. dimensionlessGroupsLesson.ts:280)
- **rate constant** over 2 modules: symbols (6): `k` (2, e.g. dimensionlessGroupsLesson.ts:305), `k_{f}` (1, e.g. fastSlowLesson.ts:178), `k_{r}` (1, e.g. fastSlowLesson.ts:179), `K` (1, e.g. fastSlowLesson.ts:181), `k_{1}` (1, e.g. fastSlowLesson.ts:223), `k_{2}` (1, e.g. fastSlowLesson.ts:224)
- **time** over 3 modules: symbols (7): `t` (3, e.g. correlationSimplicityLesson.ts:335), `\tau` (2, e.g. dimensionlessGroupsLesson.ts:306), `s` (2, e.g. fastSlowLesson.ts:132), `t_{\mathrm{transport}}` (1, e.g. dimensionlessGroupsLesson.ts:303), `t_{\mathrm{reaction}}` (1, e.g. dimensionlessGroupsLesson.ts:304), `\tau_{s}` (1, e.g. fastSlowLesson.ts:122), `\tau_{f}` (1, e.g. fastSlowLesson.ts:123)

**The same wording of a meaning under different symbols (generic rule, 0; first 25).**


**Sign conventions stated in a heat, duty, work or power gloss.**

- none stated in a `means` text

### 4.3 Reference states named in `means` texts

none named.


## 5. 4. Reaction engineering (`reactors`)

Modules: approachToEquilibriumLesson, knowKLesson, levenspielLesson, limitingReactantLesson, methaneAssemblyLesson, reactorBalancesLesson, reactorLadderLesson, thieleLesson, vanHeerdenLesson.

### 5.1 Symbols

176 distinct symbols; 51 appear in more than one module or with more than one meaning and are listed (the other 125 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | atom matrix: one row per element, one column per speci… (2); atom matrix of step 1 (1); pre-exponential factor of the record (2); pre-exponential factor of the Arrhenius law (1); +2 more | /a*first*for*law*order*s, cm3/Kb*mol*s, m3/mol*s | approachToEquilibrium, knowK, levenspiel, limitingReactant, methaneAssembly +1 |
| `B` | the reactant fed in excess (1); adiabatic temperature rise in units of the Arrhenius s… (1) | - | limitingReactant, vanHeerden |
| `C_{A}` | molar concentration of A (2) | mol/m3 | levenspiel, reactorBalances |
| `E_{a}` | activation energy of the record (4); activation energy of the rate constant (1) | J/mol, cal/mol | knowK, levenspiel, methaneAssembly, reactorLadder, vanHeerden |
| `F` | Troe's broadening factor, at most 1, smallest near P_r… (1); Troe's broadening factor, 1 for the Lindemann blend (1); total molar flow; the engine prices the outlet on its … (2) | mol/s | knowK, methaneAssembly, vanHeerden |
| `F_{A0}` | molar flow of the limiting reactant A at the reactor i… (2) | mol/s | levenspiel, reactorBalances |
| `F_{A}` | the fresh feed of A (1); the flow of A entering the reactor (1); Molar flow of the limiting reactant leaving. (1) | mol/s | limitingReactant, reactorBalances |
| `F_{B}` | the fresh feed of B (1); the flow of B entering the reactor (1) | mol/s | limitingReactant |
| `F_{j}` | molar flow of species j (2) | mol/s | levenspiel, reactorBalances |
| `G` | total Gibbs energy of the outlet mixture, the quantity… (2); heat generated: the enthalpy the reaction releases, ev… (3) | J, J/s, W | approachToEquilibrium, reactorLadder, vanHeerden |
| `H` | enthalpy flow carried by the outlet stream, on the ele… (1); enthalpy flow function H(T, x) of the outlet mixture a… (1) | J/s, W | approachToEquilibrium, vanHeerden |
| `K` | {@equilibrium-constant/equilibrium constant} of the re… (2); equilibrium constant as a function of temperature, as … (1) | - | approachToEquilibrium, reactorLadder |
| `N` | number of beds (1); the number of shock-tube points compared (1) | - | approachToEquilibrium, methaneAssembly |
| `P` | reactor pressure (3); converter pressure (1); pressure of the cell (1) | Pa | approachToEquilibrium, knowK, reactorLadder |
| `P_{0}` | reference pressure of the standard state, 1 bar (2) | Pa | approachToEquilibrium, reactorLadder |
| `P_{r}` | reduced pressure: low-pressure rate over the high-pres… (2) | - | knowK, methaneAssembly |
| `Q` | volumetric flow through the reactor (1); Heat added to the reactor through its wall; negative w… (1); local volumetric flow at that point of the bed (1) | W, m3/s | levenspiel, reactorBalances, reactorLadder |
| `R` | molar gas constant, 8.314462618 (7); universal gas constant (1); heat removed: sensible heat carried out by the product… (2); heat removed in the textbook form, with a constant hea… (2) | J/K*mol, W, cal/K*mol | approachToEquilibrium, knowK, levenspiel, methaneAssembly, reactorLadder +1 |
| `T` | temperature of the reactor and of the stream that leav… (5); real outlet temperature (2); temperature of the cell (2); differential of the reciprocal temperature (2); +7 more | /K, K | approachToEquilibrium, knowK, levenspiel, methaneAssembly, reactorBalances +3 |
| `T_{0}` | the initial temperature of the vessel (1); Temperature of the feed. (1) | K | methaneAssembly, reactorBalances |
| `T_{\mathrm{coolant}}` | temperature of the medium in the exchanger; read only … (1); coolant temperature (1) | K | vanHeerden |
| `T_{\mathrm{eq}}` | temperature at which the measured outlet composition w… (2) | K | approachToEquilibrium, reactorLadder |
| `V` | volume of the plug-flow reactor (1); Reacting volume: the fluid for a homogeneous reaction,… (1); bed volume from the inlet to that point (1) | m3 | levenspiel, reactorBalances, reactorLadder |
| `X` | achieved conversion, or product mole fraction, at the … (1); conversion of the limiting reactant, the fraction of t… (2); differential of the conversion (1); conversion at the outlet of the tank, where the tube b… (1); +3 more | mol/mol | approachToEquilibrium, levenspiel, limitingReactant, reactorBalances, reactorLadder |
| `X_{\mathrm{eq}}` | equilibrium conversion, or a monotone measure of it su… (1); equilibrium value of the same quantity at the outlet t… (1); equilibrium conversion of CO, the value of X that sati… (1) | mol/mol | approachToEquilibrium, reactorLadder |
| `\Delta H_{\mathrm{rxn}}` | enthalpy change of the overall transformation from the… (1); heat of reaction per mole of extent, Σ ν_i h_i on the … (1) | J/mol | approachToEquilibrium, vanHeerden |
| `\Delta T` | temperature approach to equilibrium, declared as tempe… (1); temperature approach of step 3 (1); temperature approach, as a magnitude; Choupo assigns i… (1); declared approach, a magnitude (1) | K | approachToEquilibrium, reactorLadder |
| `\Delta T_{\mathrm{ad}}` | Adiabatic temperature rise at complete conversion of A. (2) | K | reactorBalances, vanHeerden |
| `\exp` | the exponential function (3) | - | knowK, methaneAssembly |
| `\ln` | the natural logarithm (4) | - | knowK, methaneAssembly |
| `\mathrm{M}` | concentration of the third body, efficiency-weighted s… (1); the efficiency-weighted third-body concentration (1) | mol/cm3 | knowK, methaneAssembly |
| `\nu_{A}` | stoichiometric coefficient of A in the reaction as wri… (1); Stoichiometric coefficient of the limiting reactant. (1) | - | levenspiel, reactorBalances |
| `\sum` | the sum over the species of the vessel (1); the sum over the points (1) | - | methaneAssembly |
| `\tau` | the ignition delay: the time at which the temperature … (1); differential of the logarithm of the delay (1); Space time: reactor volume per unit volumetric flow of… (1); tortuosity of the pore network (1) | s | methaneAssembly, reactorBalances, thiele |
| `\xi` | the extent of reaction of the whole plant, per mole of… (2); Extent of reaction per unit time in a steady reactor. (1); coordinate from the centre of the pellet, divided by t… (1); extent of reaction, an absolute rate of turnover; each… (1) | kmol/h, mol/s | limitingReactant, reactorBalances, reactorLadder, thiele, vanHeerden |
| `b` | atom inventory of the feed, element by element, equal … (2); atom inventory, element by element; neither a bed nor … (1); temperature exponent of the record (dimensionless) (2) | - | approachToEquilibrium, knowK, methaneAssembly, reactorLadder |
| `c_{\mathrm{OH}}` | concentration of the radical, to which the signal is p… (1); differential of the OH concentration (1) | mol/cm3 | knowK |
| `g_{i}` | standard Gibbs energy of pure species i as an ideal gas (2); effective standard Gibbs energy of species i in units … (1) | J/mol | approachToEquilibrium, reactorLadder |
| `k` | bed index (1); rate constant of OH + H2 = H2O + H (2); pseudo-first-order constant, minus the slope of ln c_O… (1); pseudo-first-order constant of one decay (1); +9 more | /s, cm3/mol*s, m3/kmol*s | approachToEquilibrium, knowK, levenspiel, methaneAssembly, reactorBalances +1 |
| `k_{0}` | low-pressure limit of k per unit of M (1); the low-pressure limit, to be multiplied by the third-… (1) | cm3/mol*s | knowK, methaneAssembly |
| `k_{\infty}` | high-pressure limit of k (2) | /s | knowK, methaneAssembly |
| `k_{j}` | the rate constant of reaction j (1); differential of the logarithm of the rate constant (1) | - | methaneAssembly |
| `n` | vector of outlet molar flows, one entry per candidate … (2); width of the curve (dimensionless) (1) | mol/s | approachToEquilibrium, knowK, reactorLadder |
| `n_{\mathrm{eq}}` | equilibrium composition function: the minimiser of ste… (1); equilibrium composition function of step 3, written wi… (1) | mol/s | approachToEquilibrium |
| `n_{i,0}` | the amount of species i at the start (1); inlet flow of species i (1) | kmol, kmol/h | methaneAssembly, reactorLadder |
| `n_{i}` | outlet molar flow of species i, one component of n (2) | kmol/h, mol/s | approachToEquilibrium, reactorLadder |
| `r` | rate of the reaction as written, per unit volume of re… (2); the forward rate of the attack (1); Rate of reaction, the same for every species of the re… (1); Rate of formation of A per unit mass of catalyst. (1) | kmol/m3*s, mol/kg*s, mol/m3*s | levenspiel, methaneAssembly, reactorBalances, reactorLadder |
| `r_{A}` | rate of reaction of A per unit volume; negative for a … (1); rate of consumption of A at the outlet composition (2); rate of consumption of A at the conversion X* (2) | mol/m3*s | levenspiel, reactorBalances |
| `s` | sign assigned by the engine from the direction and the… (1); shape factor: 0 for the slab, 1 for the cylinder, 2 fo… (1) | - | reactorLadder, thiele |
| `t` | time after the flash (2); differential of time (2); time since the vessel was started (1) | s | knowK, methaneAssembly, reactorBalances |
| `y_{i}` | mole fraction of species i in the outlet gas (2) | mol/mol | approachToEquilibrium, reactorLadder |

### 5.2 Conflicts

**Same symbol, different meanings, in two or more modules (33).**

- `k`: bed index [approachToEquilibriumLesson.ts:292] | rate constant of OH + H2 = H2O + H [knowKLesson.ts:114] | pseudo-first-order constant, minus the slope of ln c_OH aga… [knowKLesson.ts:115] | pseudo-first-order constant of one decay [knowKLesson.ts:136]
- `T`: temperature of the reactor and of the stream that leaves it [approachToEquilibriumLesson.ts:79] | real outlet temperature [approachToEquilibriumLesson.ts:327] | temperature of the cell [knowKLesson.ts:77] | differential of the reciprocal temperature [knowKLesson.ts:182]
- `X`: achieved conversion, or product mole fraction, at the real … [approachToEquilibriumLesson.ts:258] | conversion of the limiting reactant, the fraction of the in… [levenspielLesson.ts:66] | differential of the conversion [levenspielLesson.ts:67] | conversion at the outlet of the tank, where the tube begins [levenspielLesson.ts:198]
- `A`: atom matrix: one row per element, one column per species, e… [approachToEquilibriumLesson.ts:82] | atom matrix of step 1 [approachToEquilibriumLesson.ts:288] | pre-exponential factor of the record [knowKLesson.ts:173] | pre-exponential factor of the Arrhenius law [levenspielLesson.ts:120]
- `R`: molar gas constant, 8.314462618 [approachToEquilibriumLesson.ts:80] | universal gas constant [knowKLesson.ts:177] | heat removed: sensible heat carried out by the product plus… [vanHeerdenLesson.ts:76] | heat removed in the textbook form, with a constant heat cap… [vanHeerdenLesson.ts:106]
- `\xi`: the extent of reaction of the whole plant, per mole of A co… [limitingReactantLesson.ts:114] | Extent of reaction per unit time in a steady reactor. [reactorBalancesLesson.ts:112] | coordinate from the centre of the pellet, divided by the ch… [thieleLesson.ts:132] | extent of reaction, an absolute rate of turnover; each outl… [vanHeerdenLesson.ts:109]
- `r`: rate of the reaction as written, per unit volume of reactor [levenspielLesson.ts:116] | the forward rate of the attack [methaneAssemblyLesson.ts:150] | Rate of reaction, the same for every species of the reactio… [reactorBalancesLesson.ts:116] | Rate of formation of A per unit mass of catalyst. [reactorBalancesLesson.ts:207]
- `\tau`: the ignition delay: the time at which the temperature rises… [methaneAssemblyLesson.ts:86] | differential of the logarithm of the delay [methaneAssemblyLesson.ts:256] | Space time: reactor volume per unit volumetric flow of feed. [reactorBalancesLesson.ts:175] | tortuosity of the pore network [thieleLesson.ts:104]
- `\Delta T`: temperature approach to equilibrium, declared as temperatur… [approachToEquilibriumLesson.ts:146] | temperature approach of step 3 [approachToEquilibriumLesson.ts:299] | temperature approach, as a magnitude; Choupo assigns its di… [approachToEquilibriumLesson.ts:322] | declared approach, a magnitude [reactorLadderLesson.ts:210]
- `b`: atom inventory of the feed, element by element, equal to A … [approachToEquilibriumLesson.ts:84] | atom inventory, element by element; neither a bed nor a coo… [approachToEquilibriumLesson.ts:291] | temperature exponent of the record (dimensionless) [knowKLesson.ts:175]
- `F`: Troe's broadening factor, at most 1, smallest near P_r of o… [knowKLesson.ts:227] | Troe's broadening factor, 1 for the Lindemann blend [methaneAssemblyLesson.ts:226] | total molar flow; the engine prices the outlet on its own t… [vanHeerdenLesson.ts:111]
- `P`: reactor pressure [approachToEquilibriumLesson.ts:81] | converter pressure [approachToEquilibriumLesson.ts:300] | pressure of the cell [knowKLesson.ts:75]
- `Q`: volumetric flow through the reactor [levenspielLesson.ts:125] | Heat added to the reactor through its wall; negative when h… [reactorBalancesLesson.ts:251] | local volumetric flow at that point of the bed [reactorLadderLesson.ts:262]
- `V`: volume of the plug-flow reactor [levenspielLesson.ts:64] | Reacting volume: the fluid for a homogeneous reaction, the … [reactorBalancesLesson.ts:80] | bed volume from the inlet to that point [reactorLadderLesson.ts:248]
- `t`: time after the flash [knowKLesson.ts:116] | differential of time [knowKLesson.ts:118] | time since the vessel was started [methaneAssemblyLesson.ts:87]
- `F_{A}`: the fresh feed of A [limitingReactantLesson.ts:88] | the flow of A entering the reactor [limitingReactantLesson.ts:91] | Molar flow of the limiting reactant leaving. [reactorBalancesLesson.ts:115]
- `X_{\mathrm{eq}}`: equilibrium conversion, or a monotone measure of it such as… [approachToEquilibriumLesson.ts:196] | equilibrium value of the same quantity at the outlet temper… [approachToEquilibriumLesson.ts:259] | equilibrium conversion of CO, the value of X that satisfies… [reactorLadderLesson.ts:141]
- `r_{A}`: rate of reaction of A per unit volume; negative for a react… [levenspielLesson.ts:68] | rate of consumption of A at the outlet composition [levenspielLesson.ts:90] | rate of consumption of A at the conversion X* [levenspielLesson.ts:199]
- `E_{a}`: activation energy of the record [knowKLesson.ts:176] | activation energy of the rate constant [vanHeerdenLesson.ts:196]
- `G`: total Gibbs energy of the outlet mixture, the quantity mini… [approachToEquilibriumLesson.ts:73] | heat generated: the enthalpy the reaction releases, evaluat… [vanHeerdenLesson.ts:77]
- `n`: vector of outlet molar flows, one entry per candidate speci… [approachToEquilibriumLesson.ts:74] | width of the curve (dimensionless) [knowKLesson.ts:230]
- `B`: the reactant fed in excess [limitingReactantLesson.ts:82] | adiabatic temperature rise in units of the Arrhenius steepn… [vanHeerdenLesson.ts:195]
- `H`: enthalpy flow carried by the outlet stream, on the elements… [approachToEquilibriumLesson.ts:150] | enthalpy flow function H(T, x) of the outlet mixture at tem… [vanHeerdenLesson.ts:78]
- `K`: {@equilibrium-constant/equilibrium constant} of the reactio… [approachToEquilibriumLesson.ts:198] | equilibrium constant as a function of temperature, as in th… [reactorLadderLesson.ts:207]
- `N`: number of beds [approachToEquilibriumLesson.ts:293] | the number of shock-tube points compared [methaneAssemblyLesson.ts:282]
- `T_{0}`: the initial temperature of the vessel [methaneAssemblyLesson.ts:191] | Temperature of the feed. [reactorBalancesLesson.ts:246]
- `\Delta H_{\mathrm{rxn}}`: enthalpy change of the overall transformation from the feed… [approachToEquilibriumLesson.ts:194] | heat of reaction per mole of extent, Σ ν_i h_i on the eleme… [vanHeerdenLesson.ts:107]
- `\mathrm{M}`: concentration of the third body, efficiency-weighted sum ov… [knowKLesson.ts:224] | the efficiency-weighted third-body concentration [methaneAssemblyLesson.ts:224]
- `\nu_{A}`: stoichiometric coefficient of A in the reaction as written;… [levenspielLesson.ts:126] | Stoichiometric coefficient of the limiting reactant. [reactorBalancesLesson.ts:117]
- `g_{i}`: standard Gibbs energy of pure species i as an ideal gas [approachToEquilibriumLesson.ts:89] | effective standard Gibbs energy of species i in units of RT [approachToEquilibriumLesson.ts:90]
- `k_{0}`: low-pressure limit of k per unit of M [knowKLesson.ts:223] | the low-pressure limit, to be multiplied by the third-body … [methaneAssemblyLesson.ts:223]
- `n_{i,0}`: the amount of species i at the start [methaneAssemblyLesson.ts:188] | inlet flow of species i [reactorLadderLesson.ts:103]
- `s`: sign assigned by the engine from the direction and the enth… [reactorLadderLesson.ts:209] | shape factor: 0 for the slab, 1 for the cylinder, 2 for the… [thieleLesson.ts:133]

**One quantity, several symbols or several units (curated quantities).**

- **activation energy** over 5 modules: units: `J/mol` (4, e.g. knowKLesson.ts:176), `cal/mol` (1, e.g. methaneAssemblyLesson.ts:126); symbols (3): `E_{a}` (4, e.g. knowKLesson.ts:176), `E_{\mathrm{app}}` (1, e.g. knowKLesson.ts:178), `\gamma` (1, e.g. vanHeerdenLesson.ts:199)
- **concentration** over 6 modules: units: `mol/m3` (6, e.g. levenspielLesson.ts:118), `mol/cm3` (5, e.g. knowKLesson.ts:73), `kmol/m3` (2, e.g. methaneAssemblyLesson.ts:152); symbols (13): `C_{A}` (2, e.g. levenspielLesson.ts:177), `c_{i}` (1, e.g. knowKLesson.ts:73), `c_{\mathrm{OH}}` (1, e.g. knowKLesson.ts:110), `c_{\mathrm{H}_2}` (1, e.g. knowKLesson.ts:112), `c_{\mathrm{H}_2,0}` (1, e.g. knowKLesson.ts:138), `\mathrm{M}` (1, e.g. knowKLesson.ts:224), `C_{j}` (1, e.g. levenspielLesson.ts:118), `C_{P}` (1, e.g. levenspielLesson.ts:178) …
- **conversion** over 3 modules: symbols (2): `X` (4, e.g. levenspielLesson.ts:66), `X_{\mathrm{exit}}` (1, e.g. levenspielLesson.ts:89)
- **efficiency** over 2 modules: symbols (2): `\eta_{\mathrm{eq}}` (1, e.g. approachToEquilibriumLesson.ts:256), `\mathrm{M}` (1, e.g. methaneAssemblyLesson.ts:224)
- **enthalpy** over 3 modules: units: `J/mol` (3, e.g. approachToEquilibriumLesson.ts:194), `W` (3, e.g. vanHeerdenLesson.ts:73), `J/s` (1, e.g. approachToEquilibriumLesson.ts:150); symbols (6): `H` (2, e.g. approachToEquilibriumLesson.ts:150), `\Delta H_{\mathrm{rxn}}` (1, e.g. approachToEquilibriumLesson.ts:194), `\Delta H_{r}` (1, e.g. reactorBalancesLesson.ts:248), `H_{j}` (1, e.g. reactorBalancesLesson.ts:252), `H_{\mathrm{out}}` (1, e.g. vanHeerdenLesson.ts:73), `H_{\mathrm{in}}` (1, e.g. vanHeerdenLesson.ts:74)
- **gas constant** over 6 modules: units: `J/K*mol` (8, e.g. approachToEquilibriumLesson.ts:80), `cal/K*mol` (1, e.g. methaneAssemblyLesson.ts:127); symbols (2): `R` (8, e.g. approachToEquilibriumLesson.ts:80), `R_{\mathrm{g}}` (1, e.g. vanHeerdenLesson.ts:198)
- **Gibbs energy** over 2 modules: units: `J/mol` (4, e.g. approachToEquilibriumLesson.ts:76), `J/s` (1, e.g. approachToEquilibriumLesson.ts:73), `J` (1, e.g. reactorLadderLesson.ts:173); symbols (4): `g_{i}` (3, e.g. approachToEquilibriumLesson.ts:89), `G` (2, e.g. approachToEquilibriumLesson.ts:73), `\mu_{i}` (1, e.g. approachToEquilibriumLesson.ts:76), `\Delta G` (1, e.g. reactorLadderLesson.ts:129)
- **heat / duty** over 2 modules: symbols (4): `R` (4, e.g. vanHeerdenLesson.ts:76), `G` (3, e.g. vanHeerdenLesson.ts:77), `Q` (1, e.g. reactorBalancesLesson.ts:251), `Q_{\mathrm{ext}}` (1, e.g. vanHeerdenLesson.ts:75)
- **molar flow** over 5 modules: symbols (12): `n` (2, e.g. approachToEquilibriumLesson.ts:74), `F_{A0}` (2, e.g. levenspielLesson.ts:65), `F_{j}` (2, e.g. levenspielLesson.ts:124), `F` (2, e.g. vanHeerdenLesson.ts:111), `n_{i}` (1, e.g. approachToEquilibriumLesson.ts:75), `n_{k}` (1, e.g. approachToEquilibriumLesson.ts:289), `n_{\mathrm{feed}}` (1, e.g. approachToEquilibriumLesson.ts:290), `n_{N}` (1, e.g. approachToEquilibriumLesson.ts:294) …
- **mole fraction** over 4 modules: symbols (9): `y_{i}` (2, e.g. approachToEquilibriumLesson.ts:87), `X_{\mathrm{eq}}` (1, e.g. approachToEquilibriumLesson.ts:196), `X` (1, e.g. approachToEquilibriumLesson.ts:258), `x_{i}` (1, e.g. knowKLesson.ts:74), `y_{A0}` (1, e.g. reactorBalancesLesson.ts:249), `y_{\mathrm{CO_2}}` (1, e.g. reactorLadderLesson.ts:136), `y_{\mathrm{H_2}}` (1, e.g. reactorLadderLesson.ts:137), `y_{\mathrm{CO}}` (1, e.g. reactorLadderLesson.ts:138) …
- **rate constant** over 7 modules: symbols (6): `k` (10, e.g. knowKLesson.ts:114), `k_{j}` (2, e.g. methaneAssemblyLesson.ts:252), `k_{\infty}` (1, e.g. methaneAssemblyLesson.ts:222), `\mathrm{Da}` (1, e.g. reactorBalancesLesson.ts:176), `k_{f}` (1, e.g. reactorLadderLesson.ts:251), `E_{a}` (1, e.g. vanHeerdenLesson.ts:196)
- **temperature** over 7 modules: symbols (7): `T` (6, e.g. approachToEquilibriumLesson.ts:79), `\Delta T` (3, e.g. approachToEquilibriumLesson.ts:146), `T_{\mathrm{eq}}` (2, e.g. approachToEquilibriumLesson.ts:324), `b` (2, e.g. knowKLesson.ts:175), `T_{0}` (1, e.g. reactorBalancesLesson.ts:246), `T_{s}` (1, e.g. thieleLesson.ts:233), `T_{\mathrm{coolant}}` (1, e.g. vanHeerdenLesson.ts:114)
- **volume** over 3 modules: units: `m3` (6, e.g. levenspielLesson.ts:64), `m` (1, e.g. thieleLesson.ts:73); symbols (6): `V` (2, e.g. levenspielLesson.ts:64), `V_{\mathrm{CSTR}}` (1, e.g. levenspielLesson.ts:88), `V_{\mathrm{PFR}}` (1, e.g. levenspielLesson.ts:147), `V_{\mathrm{total}}` (1, e.g. levenspielLesson.ts:197), `\Lambda` (1, e.g. thieleLesson.ts:73), `V_{p}` (1, e.g. thieleLesson.ts:74)
- **volumetric flow** over 3 modules: units: `m3/s` (3, e.g. levenspielLesson.ts:125), `s` (1, e.g. reactorBalancesLesson.ts:175); symbols (3): `Q` (2, e.g. levenspielLesson.ts:125), `v_{0}` (1, e.g. reactorBalancesLesson.ts:174), `\tau` (1, e.g. reactorBalancesLesson.ts:175)

**The same wording of a meaning under different symbols (generic rule, 1; first 25).**

- "concentration of species i": `C_{i}` [reactorLadderLesson.ts:261], `c_{i}` [knowKLesson.ts:73]

**Sign conventions stated in a heat, duty, work or power gloss.**

- `Q` [reactorBalancesLesson.ts:251] (both/unclear): Heat added to the reactor through its wall; negative when heat is removed.
- `Q_{\mathrm{ext}}` [vanHeerdenLesson.ts:75] (into): heat flow into the reactor through the exchanger, UA(T_coolant − T); zero for an adiabatic reactor
- `R` [vanHeerdenLesson.ts:76] (out): heat removed: sensible heat carried out by the product plus the exchanger duty
- `R` [vanHeerdenLesson.ts:106] (out): heat removed in the textbook form, with a constant heat capacity
- `R` [vanHeerdenLesson.ts:160] (out): heat removed
- `R` [vanHeerdenLesson.ts:188] (out): heat removed, linear in T for a constant heat capacity
- **CONFLICT**: heat or work is glossed as into the system (vanHeerdenLesson.ts:75) and as out of it (vanHeerdenLesson.ts:76) in this branch.

### 5.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| 1 bar / 1 atm / 101 325 Pa | 2 | 2 | approachToEquilibriumLesson.ts:88: reference pressure of the standard state, 1 bar |
| ideal gas | 4 | 2 | approachToEquilibriumLesson.ts:76: {@chemical-potential/chemical potential} of species i in th… |
| standard state | 1 | 1 | approachToEquilibriumLesson.ts:88: reference pressure of the standard state, 1 bar |
| reference state / datum | 5 | 2 | approachToEquilibriumLesson.ts:88: reference pressure of the standard state, 1 bar |
| elements / formation | 4 | 2 | approachToEquilibriumLesson.ts:194: enthalpy change of the overall transformation from the feed… |


## 6. 5. Unit operations (`unit-operations`)

Modules: adsorbentSelectionLesson, adsorptionIsothermsLesson, adsorptionOperationLesson, batchAdsorptionLesson, batchMembraneLesson, breakthroughLesson, chromatographyLesson, columnDesignLesson, columnNetworkLesson, columnSystemLesson, compressionLesson, compressorChoiceLesson, controlValveLesson, dryerSelectionLesson, dryingBalanceLesson, dryingLesson, epsilonNtuLesson, equilibriumOrRateBasedLesson, feedStageLesson, filterPressCycleLesson, flashOperatingLineLesson, flowInALineLesson, fluidisedBedsLesson, fugLesson, gasLineLesson, glassAdsorberLesson, glassColumnLesson, heatBetweenTwoStreamsLesson, hunterNashLesson, kremserLesson, lavalNozzleLesson, letdownLesson, lubScaleupLesson, mccabeLesson, membraneSeparationLesson, merkelLesson, oneFluxManyUnitsLesson, phaseContactLesson, ponchonLesson, psychroLesson, pumpSystemLesson, rayleighLesson, residueCurvesLesson, transferUnitLesson, ufBenchLesson, whichTowelLesson, whyDidItNotDryLesson.

### 6.1 Symbols

997 distinct symbols; 275 appear in more than one module or with more than one meaning and are listed (the other 722 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | Cross-section of the bed. (2); the membrane area the case declares (4); eddy-dispersion term (1); the cross-section of the pipe (2); +16 more | m, m/Pa*s, m2 | adsorptionOperation, batchMembrane, breakthrough, chromatography, controlValve +16 |
| `A_{w}` | the clean water permeance, the membrane record's datum (1); water permeability of the membrane (1) | m/Pa*s | batchMembrane, oneFluxManyUnits |
| `B` | axial-diffusion coefficient (1); Molar flow of the bottoms, the bottom product. (7); Bottoms rate. (1); Cloth constant of the press. (3); +2 more | kmol/h, kmol/s, m/s, m2/s, mol/s, s/m3 | chromatography, columnDesign, columnNetwork, columnSystem, feedStage +7 |
| `C` | the product concentration, the retained species whose … (1); {@mass-transfer-coefficient/mass-transfer coefficient} (1); the page's flow coefficient, which absorbs the density (1); GAB constant of the first sorbed layer. (1); +5 more | W/K, g/L, kW/K, m3/Pa0*s, mol/m3, s | batchMembrane, chromatography, controlValve, drying, epsilonNtu +5 |
| `C_{D}` | drag coefficient of a sphere (1); Concentration at which the concentration stops and the… (2) | g/L | fluidisedBeds, ufBench |
| `C_{r}` | Capacity-rate ratio; the engine reports it as C_r. (1); Ratio of the heat capacity rates. (1) | - | epsilonNtu, heatBetweenTwoStreams |
| `D` | decades of concentration spanned by the points (a deca… (1); Molar flow of the distillate, the top product. (8); Distillate rate. (2); the pipe's internal diameter (4); +4 more | kmol/h, kmol/s, m, mol, mol/s | adsorptionIsotherms, columnDesign, columnNetwork, columnSystem, controlValve +13 |
| `D_{L}` | axial dispersion coefficient on the interstitial basis… (2) | m2/s | breakthrough, chromatography |
| `D_{\mathrm{ax}}` | axial dispersion coefficient on the bed basis (per uni… (3) | m2/s | breakthrough, chromatography, lubScaleup |
| `E` | Abbreviation defined on the same line: the exponential… (1); the extract, the liquid richer in the solvent; in a ca… (1); Evaporation: the water transferred to the air. (1); enhancement factor: the flux with reaction over the ph… (1) | kg/s, mol/s | epsilonNtu, hunterNash, merkel, oneFluxManyUnits |
| `E_{\mathrm{MV}}` | Murphree vapour efficiency of a tray. (1); Murphree vapour efficiency; in the engine one declared… (1) | - | columnDesign, equilibriumOrRateBased |
| `F` | Molar flow of the feed. (12); Fresh ethanol-water feed to the extractive plant. (1); LMTD correction factor of the arrangement. (1); mass fraction of fines below 45 µm (1); +3 more | g/h*m2, kg*solid*wet/s, kmol/h, kmol/s, mol/s | columnDesign, columnNetwork, columnSystem, dryingBalance, epsilonNtu +11 |
| `F_{F}` | the liquid critical pressure ratio factor (2) | - | controlValve, letdown |
| `F_{L}` | the valve's liquid pressure recovery factor (2) | - | controlValve, letdown |
| `F_{P}` | Pressure factor; for a vessel it follows from the wall… (1); the piping geometry factor (1) | - | columnDesign, controlValve |
| `G` | the governing group, ln VCF + N, the only combination … (1); The flow of dry gas, counted without its water vapour. (1); Flow of dry carrier gas. (3); Mass flux, the mass flow over the cross-section; const… (1); +3 more | dry*gas*kg/s, kg/air*dry*s, kg/m2*s, kg/s, kmol/m… | batchMembrane, dryerSelection, dryingBalance, gasLine, merkel +4 |
| `H` | the engine's Henry coefficient at temperature T (1); Henry constant of the isotherm, per bar of partial pre… (1); plate height (HETP) (1); Tangent-to-tangent height of the tower. (1); +8 more | /Pa, J/kg, J/mol, Pa, m, mol/Pa*kg, mol/Pa*m3, mo… | adsorptionIsotherms, chromatography, columnDesign, compressorChoice, drying +7 |
| `H_{F}` | Molar enthalpy of the feed as it arrives. (2) | J/mol | feedStage, mccabe |
| `H_{L}` | height of a liquid-film transfer unit (1); Molar enthalpy of the feed composition as saturated li… (1) | J/mol, m | equilibriumOrRateBased, feedStage |
| `H_{OG,k}` | height of an overall gas-phase transfer unit in segmen… (2) | m | equilibriumOrRateBased, transferUnit |
| `H_{OG}` | height of an overall gas-phase transfer unit (2) | m | equilibriumOrRateBased, transferUnit |
| `H_{\mathrm{ref}}` | Henry coefficient at the reference temperature (2) | Pa | adsorptionIsotherms, kremser |
| `H_{i}` | the head of one element: per impeller from the molar-m… (1); here, the polytropic head of section i (`stageN_head`) (1) | J/kg | compressorChoice |
| `I` | Cost index of the target year, declared in the case. (1); Electric current. (1) | A | columnDesign, membraneSeparation |
| `J` | the Jacobian: derivative of each model loading with re… (1); The function minimised: the sum of the ratios to the p… (1); the 2-by-2 matrix of derivatives of x - y* with respec… (1) | - | adsorptionIsotherms, compression, residueCurves |
| `J_{s}` | Flux of the solute. (2) | kmol/m2*s, mol/m2*s | membraneSeparation, oneFluxManyUnits |
| `J_{v}` | Volume flux of the permeate in filtration. (1); Volume flux of permeate per unit membrane area. (1) | L/h*m2, m/s | membraneSeparation, ufBench |
| `J_{w}` | the water flux through the membrane, volume of permeat… (4) | L/h*m2, m/s | batchMembrane, membraneSeparation, oneFluxManyUnits |
| `K` | the linear (Henry) constant: loading per unit concentr… (1); Affinity of the solute for the solid; it falls as the … (1); linear isotherm constant (4); the resistance coefficient of a fitting: its pressure … (2); +6 more | L/g, kg/m2*s, m3/mol | adsorptionIsotherms, adsorptionOperation, batchAdsorption, controlValve, drying +8 |
| `K_{1}` | First coefficient of the purchased-cost correlation of… (1); K-value of the more volatile component (2) | - | columnDesign, flashOperatingLine |
| `K_{2}` | Second coefficient of the same correlation. (1); K-value of the other component (2) | - | columnDesign, flashOperatingLine |
| `K_{L}` | the Langmuir half-saturation concentration: the c at w… (2); overall coefficient per liquid concentration (Seader's… (1) | m/s, mg/L | adsorptionIsotherms, batchAdsorption, oneFluxManyUnits |
| `K_{i,j}` | equilibrium ratio y/x of component i at the temperatur… (1); effective K-value of the Wang-Henke method, such that … (1) | - | equilibriumOrRateBased |
| `K_{i}` | Affinity of solute i. (1); equilibrium ratio of component i from the property pac… (1); K-value of component i (4); equilibrium ratio y_i/x_i of component i, from the cas… (1); +1 more | m3/mol | adsorptionOperation, equilibriumOrRateBased, flashOperatingLine, fug, residueCurves |
| `K_{j}` | Affinity of solute j, of every solute of the mixture i… (1); equilibrium ratio on stage j, at the stage temperature (1) | m3/mol | adsorptionOperation, kremser |
| `K_{p}` | Cake constant of the press. (3); dimensionless equilibrium slope of the particle (the e… (1) | s/m6 | filterPressCycle, oneFluxManyUnits |
| `K_{y}` | overall coefficient on the gas side, per mole fraction (1); overall gas-phase coefficient (1) | kmol/m2*s, mol/m2*s | oneFluxManyUnits, transferUnit |
| `L` | Length of the bed. (5); the pipe's length (4); Tray loading: mass of dry solid per unit exposed area. (1); molar liquid flow (7); +7 more | kg/m2, kg/s, kmol/h, kmol/m2*s, kmol/s, m, mol/s | adsorptionOperation, breakthrough, chromatography, controlValve, drying +15 |
| `L_{\mathrm{MTZ}}` | length of the mass-transfer zone (2) | m | breakthrough, lubScaleup |
| `L_{j}` | Molar flow of liquid leaving stage \(j\). (2) | kmol/h | columnSystem, glassColumn |
| `M` | mass of adsorbent in the flask (5); mass of the one solid stream, the same in every stage (1); Solvent make-up stream joining the recycle. (1); The molar mass of the gas mixture. (3); +2 more | g, kg/kmol, kg/mol, kmol/h | adsorptionIsotherms, batchAdsorption, columnNetwork, compression, gasLine +3 |
| `M_{c}` | Molar mass of the carrier gas, from its component reco… (4); Molar mass of the dry gas: the mole-fraction mean over… (1) | g/mol, kg/kmol | drying, merkel, psychro, whichTowel, whyDidItNotDry |
| `M_{v}` | Molar mass of the condensable, from its component reco… (3); Molar mass of water. (1) | g/mol, kg/kmol | merkel, psychro, whichTowel, whyDidItNotDry |
| `M_{w}` | Molar mass of the moisture, from its component record. (1); molar mass of water (1) | kg/kmol, kg/mol | drying, oneFluxManyUnits |
| `N` | number of measured points (1); number of stages (8); the diavolumes: vessel volumes of clean solvent passed… (2); the diavolumes of the wash, counted in vessel volumes … (2); +9 more | /s, equilibrium*stages, stages | adsorptionIsotherms, batchAdsorption, batchMembrane, chromatography, columnDesign +11 |
| `N_{F}` | Stage on which the feed enters. (1); The feed stage, counted from the top. (1); Kirkbride's feed stage carried onto the column of N st… (1) | number*stage | columnSystem, feedStage |
| `N_{G}` | gas-film transfer units on the tray (2); Stage count of the shortcut column, from Gilliland's c… (1) | stages | equilibriumOrRateBased, feedStage, oneFluxManyUnits |
| `N_{L}` | liquid-film transfer units on the tray (2) | - | equilibriumOrRateBased, oneFluxManyUnits |
| `N_{OG}` | overall gas-phase transfer units of the vapour's passa… (2) | - | equilibriumOrRateBased, transferUnit |
| `N_{\mathrm{R}}` | Stages above the feed (rectifying section). (2) | equilibrium*stages | columnNetwork, fug |
| `N_{\mathrm{S}}` | Stages below the feed (stripping section); the engine … (1); number of stages below the feed (stripping section) (1) | equilibrium*stages | columnNetwork, fug |
| `N_{\mathrm{min}}` | Minimum number of stages, reached as R grows without b… (2); The smallest stage count for which the rigorous design… (1); Fenske's minimum stages from the shortcut column on th… (1); The least number of sections that keeps every discharg… (1); +2 more | equilibrium*stages, stages | columnDesign, columnNetwork, compression, fug, mccabe |
| `N_{t}` | Fenske number of equilibrium stages between two compos… (2); total molar flux, the sum over the components (1) | mol/m2*s | equilibriumOrRateBased, oneFluxManyUnits, transferUnit |
| `P` | pressure of the bed (7); Column pressure, declared. (1); The absolute pressure of the state at which the compre… (1); Absolute pressure of the chamber. (2); +9 more | Pa, bar, kPa | breakthrough, columnDesign, compression, drying, dryingBalance +13 |
| `P_{1}` | purity of the first fraction in solute 1 (1); The absolute pressure at the suction. (2); the pressure upstream of the valve (1); Pressure at the inlet of the line. (2) | Pa | chromatography, compression, compressorChoice, controlValve, gasLine +1 |
| `P_{2}` | purity of the second fraction in solute 2 (1); The absolute pressure at the discharge. (1); the pressure downstream of the valve, the discharge ve… (1); Pressure at the outlet of the line (the unknown). (1); +1 more | Pa | chromatography, compression, controlValve, gasLine, letdown |
| `P_{\mathrm{sat}}` | Saturation pressure of the moisture, from the thermody… (3); Saturation (vapour) pressure of the pure condensable a… (1); Saturation pressure of water at the temperature in bra… (1) | Pa | drying, merkel, psychro, whichTowel, whyDidItNotDry |
| `P_{c}` | the critical pressure of the liquid (2) | Pa | controlValve, letdown |
| `P_{d}` | the discharge pressure of the cylinder (2) | Pa | compressorChoice, lavalNozzle |
| `P_{i}` | vapour pressure of pure component i (2); the pressure after stage i (1) | Pa | flashOperatingLine, letdown, residueCurves |
| `P_{s}` | the suction pressure of the cylinder (1); Suction pressure: the pressure of the vessel the eject… (1) | Pa | compressorChoice, lavalNozzle |
| `P_{v}` | the vapour pressure of the liquid at the inlet tempera… (2); Power dissipated in the valve. (1) | Pa, W | controlValve, letdown, pumpSystem |
| `Q` | heat released per kg of gas passing (1); the actual inlet volume flow of the duty (2); the actual volume flow entering the element (1); the volumetric flow (5); +2 more | W, as*kW*published, cfm, kJ/kg, kW, m3/s | adsorbentSelection, compressorChoice, controlValve, epsilonNtu, heatBetweenTwoStreams +4 |
| `Q_{C}` | Heat removed in the condenser, taken positive. (2) | W, kW | columnSystem, ponchon |
| `Q_{R}` | Heat supplied in the reboiler. (2) | W, kW | columnSystem, ponchon |
| `Q_{\mathrm{reb}}` | Reboiler duty the engine computed at that point. (2); Reboiler duty as the engine publishes it: the column's… (1); The least reboiler duty over the recorded feed stages. (1) | kW | columnDesign, columnNetwork, feedStage |
| `Q_{d}` | the diafiltrate rate, clean solvent added to the vesse… (2); the diafiltrate rate of the section on the two modes, … (1); the flow the plant takes, the demand (1) | m3/h, m3/s | batchMembrane, compressorChoice |
| `R` | gas constant, 8.314462618 (8); percentage of the solute removed from the liquid (1); target removal (1); the rejection, held constant (2); +16 more | %, J/K*mol, kg/m2*s, m3/s, mol/mol, mol/s | adsorbentSelection, adsorptionIsotherms, batchAdsorption, batchMembrane, breakthrough +25 |
| `R_{\mathrm{min}}` | Minimum reflux ratio, the limit of R(N) as N grows wit… (2); Underwood's minimum reflux from the shortcut column th… (1); Minimum reflux ratio; published as zero when the sum g… (1); minimum reflux ratio, the reflux-to-distillate molar r… (1); +1 more | - | columnDesign, columnNetwork, fug, mccabe |
| `R_{\mathrm{obs}}` | the observed rejection the run publishes at every inst… (1); Observed rejection of the retained component. (1) | - | batchMembrane, membraneSeparation |
| `R_{c}` | Flux of the constant-rate period. (2); Constant drying rate at the local gas state. (1) | kg/m2*s | drying, whichTowel, whyDidItNotDry |
| `R_{f}` | the retention factor: the ratio of the superficial vel… (1); retention factor: the stoichiometric time in units of … (1); Hydraulic resistance of the deposited layer. (1) | /m | breakthrough, lubScaleup, membraneSeparation |
| `R_{m}` | Resistance of the filter medium. (1); Hydraulic resistance of the clean membrane. (1) | /m | filterPressCycle, membraneSeparation |
| `R_{p}` | particle radius, d/2 (2) | m | batchAdsorption, oneFluxManyUnits |
| `R_{s}` | resolution of the pair (1); The specific gas constant: the universal constant, 831… (3); Observed rejection of the salt. (2) | J/K*kg | chromatography, compression, compressorChoice, ufBench |
| `S` | the weighted sum of squared residuals (1); Size parameter of the correlation: volume of a vessel,… (1); Circulating solvent flow entering the extractive colum… (1); The same flow one pass of the loop later, the tear's n… (1); +7 more | kg/s, kmol/h, m2, m2*m3*or, mol/s | adsorptionIsotherms, columnDesign, columnNetwork, dryerSelection, dryingBalance +5 |
| `T` | temperature (22) | K | adsorbentSelection, adsorptionIsotherms, adsorptionOperation, batchAdsorption, breakthrough +16 |
| `T_{0}` | Ambient temperature, at which the gas reaches the heat… (1); Stagnation temperature; the temperature in the feeding… (1); Datum temperature of the enthalpy, 273.15 K. (1) | K | dryingBalance, lavalNozzle, merkel |
| `T_{1}` | The absolute temperature at the suction. (2); the temperature at which the section takes the gas in (2); Temperature at the inlet. (2) | K | compression, compressorChoice, gasLine, letdown |
| `T_{2s}` | The isentropic discharge temperature: the temperature … (2) | K | compression, compressorChoice |
| `T_{2}` | The discharge temperature, before any cooling. (1); the discharge temperature of a section (1); Temperature at the outlet of the adiabatic line. (1); the outlet temperature: a result (1) | K | compression, compressorChoice, gasLine, letdown |
| `T_{\mathrm{b}}` | the bubble temperature of the liquid at the pressure P (2); the boiling temperature of the two liquids under their… (1) | K | residueCurves |
| `T_{\mathrm{in}}` | Temperature of the gas entering the dryer. (1); Upper limit: the hot-water temperature, T_water,in abo… (1); temperature of the water entering the tower (1); Temperature of the inlet stream. (1) | K | dryingBalance, merkel, oneFluxManyUnits, pumpSystem |
| `T_{\mathrm{out}}` | the discharge temperature of the machine, from the eng… (1); Lower limit of the integral: the cold-water temperatur… (1); temperature of the water leaving the tower (1); Outlet temperature of the gas (and, in the solid and e… (1) | K | compressorChoice, merkel, oneFluxManyUnits, whyDidItNotDry |
| `T_{\mathrm{ref}}` | reference temperature of the record (5) | K | adsorbentSelection, adsorptionIsotherms, breakthrough, kremser, oneFluxManyUnits |
| `T_{\mathrm{wb}}` | Wet-bulb temperature of the gas, here its adiabatic-sa… (2); Wet-bulb temperature of the declared gas, as the engin… (1); Wet-bulb temperature of the inlet gas (the engine's kp… (1) | K, degC | drying, psychro, whichTowel, whyDidItNotDry |
| `T_{f}` | the temperature of the fresh gas (1); Temperature of the wet feed. (1) | K | compressorChoice, dryingBalance |
| `U` | {@overall-heat-transfer-coefficient/Overall heat-trans… (1); Overall heat-transfer coefficient, referred to the are… (1) | W/K*m2 | epsilonNtu, heatBetweenTwoStreams |
| `V` | volume of solution in the flask (5); Volume of the fluid in the vessel. (4); volume of solution (litres: α = V/(M K) takes K in L/g… (1); the volume of liquid in the vessel, the retentate (1); +11 more | L, kmol/h, kmol/s, m/s, m3, mol/s | adsorptionIsotherms, adsorptionOperation, batchAdsorption, batchMembrane, columnNetwork +10 |
| `V t` | the rate of change of that volume (1); Instantaneous filtrate rate of the press. (1); Rate of the wash, f/(K_p V + B). (1) | m3/s | batchMembrane, filterPressCycle |
| `V_{*}` | Filtrate per cycle at which the average rate is larges… (1); Best volume per cycle. (1) | m3 | filterPressCycle |
| `V_{\mathrm{min}}` | The same vapour at the minimum reflux. (2) | kmol/h, mol/s | columnNetwork, mccabe |
| `V_{\mathrm{ref}}` | reference boil-up that scales the flows and rates (1); reference boil-up that makes the segment's rates dimen… (1) | kmol/s | equilibriumOrRateBased, oneFluxManyUnits |
| `V_{m}` | Mass flow of vapour leaving the tray. (1); Velocity of the motive jet at the nozzle exit, expande… (1) | kg/s, m/s | columnDesign, lavalNozzle |
| `W` | the diagonal matrix of the squared weights (1); The shaft power of the unit (KPI W_shaft). The unit ad… (1); The total shaft power of the sections. (2); the gas power of one compression section (1); +4 more | W, kg/s, mol | adsorptionIsotherms, compression, compressorChoice, controlValve, lavalNozzle +4 |
| `W_{0}` | moles charged to the pot (5) | mol | rayleigh, residueCurves |
| `X` | the outlet concentration of the solute as a fraction o… (1); Gilliland's abscissa, the excess of reflux over the mi… (2); The solid's moisture on a dry basis at the place consi… (2); Moisture content on the dry basis. (3); +4 more | kg*moisture/dry*kg*solid, kg*water/dry*kg*solid, … | breakthrough, columnDesign, columnNetwork, dryerSelection, drying +6 |
| `X_{0}` | The moisture of the feed on a dry basis: kilograms of … (1); Initial moisture content of the charge. (2) | kg*moisture/dry*kg*solid, kg/dry*kg*solid, kg/kg | dryerSelection, drying, whichTowel |
| `X_{\mathrm{eq}}` | The moisture the solid would hold in equilibrium with … (2); Equilibrium moisture content of the solid in the gas, … (1); Equilibrium moisture of the solid in the gas, from its… (1) | kg*moisture/dry*kg*solid, kg*water/dry*kg*solid, … | dryerSelection, drying, whichTowel, whyDidItNotDry |
| `X_{\mathrm{in}}` | The moisture of the solid as it enters. (1); Moisture content of the feed, dry basis. (2); Solute ratio of the solvent phase entering. (1) | kg*water/dry*kg*solid, kg/kg, kmol/kmol | dryerSelection, dryingBalance, phaseContact, whyDidItNotDry |
| `X_{\mathrm{out}}` | Moisture content of the product, dry basis. (2); Solute ratio of the solvent phase leaving. (2) | kg*water/dry*kg*solid, kmol/kmol | dryingBalance, phaseContact, whyDidItNotDry |
| `X_{c}` | The critical moisture, where the surface stops being w… (1); Critical moisture content, a declared input. (2); Critical moisture of the material (operation key criti… (1) | kg*moisture/dry*kg*solid, kg*water/dry*kg*solid, … | dryerSelection, drying, whichTowel, whyDidItNotDry |
| `X_{m}` | GAB monolayer moisture content of the solid. (3) | kg*moisture/dry*kg*solid, kg*water/dry*kg*solid, … | drying, whichTowel, whyDidItNotDry |
| `Y` | Gilliland's ordinate, the excess of stages over the mi… (1); Gilliland's ordinate, (N - N_min)/(N + 1), in Molokano… (1); The humidity of the gas at the place considered, kg of… (2); The saturation humidity at the solid's surface, which … (1); +9 more | kg*moisture/dry*gas*kg, kg*vapour/dry*gas*kg, kg*… | columnDesign, columnNetwork, dryerSelection, drying, fluidisedBeds +9 |
| `Y_{\mathrm{in}}` | The humidity of the gas as it is fed. (1); Humidity ratio of the gas entering the dryer. (3); Solute ratio of the feed phase entering the equipment. (1); Humidity of the gas entering: mass of water vapour per… (1) | kg*vapour/dry*gas*kg, kg*water/dry*gas*kg, kg/kg,… | dryerSelection, dryingBalance, merkel, phaseContact, psychro +1 |
| `Y_{\mathrm{out}}` | Humidity ratio of the gas leaving the dryer. (1); Humidity ratio of the exit air. (1); Solute ratio of the feed phase leaving. (1); Humidity of the exhaust. (1) | kg*vapour/dry*gas*kg, kg*water/dry*gas*kg, kmol/k… | dryingBalance, merkel, phaseContact, whyDidItNotDry |
| `Y_{\mathrm{sat}}` | Saturation humidity ratio at a temperature and the tot… (4); Saturation humidity: the humidity ratio of gas saturat… (1) | kg*moisture/dry*gas*kg, kg*vapour/dry*gas*kg, kg*… | drying, merkel, psychro, whichTowel, whyDidItNotDry |
| `Z` | The compressibility factor of the gas, P v = Z R_s T; … (1); the mean compressibility factor, suction and discharge… (1); the mean compressibility of stage 1, from the sheet (1); length of liquid travel between the weirs (1); +2 more | m | compression, compressorChoice, equilibriumOrRateBased, gasLine, transferUnit |
| `\Delta H` | Enthalpy flow of the column's products (distillate, bo… (1); Enthalpy of the two outlet streams less that of the tw… (1) | kW | columnNetwork, merkel |
| `\Delta H_{\mathrm{ads}}` | heat of adsorption of the pair record, negative (3); heat of adsorption, as a magnitude, per kg of adsorbate (1) | J/mol, kJ/kg | adsorbentSelection, adsorptionIsotherms, breakthrough |
| `\Delta P` | pressure drop across the bed (1); Pressure drop of the line, P_1 - P_2. (1); pressure difference across the membrane (1) | Pa | fluidisedBeds, gasLine, oneFluxManyUnits |
| `\Delta T_{\mathrm{lm}}` | Log-mean temperature difference; the engine reports it… (1); Logarithmic mean of the two terminal temperature diffe… (1) | K | epsilonNtu, heatBetweenTwoStreams |
| `\Delta \pi` | Osmotic-pressure difference between the wall and the p… (1); osmotic pressure difference between the membrane wall … (1) | Pa | membraneSeparation, oneFluxManyUnits |
| `\Delta p` | Pressure drop across cake and cloth, constant in the c… (1); Pressure difference across the membrane, feed side les… (1); difference of the partial pressure of A across the gas… (1); Pressure difference: the rise across the pump (\(\Delt… (1); +1 more | Pa, bar | filterPressCycle, membraneSeparation, oneFluxManyUnits, pumpSystem, ufBench |
| `\Delta q` | either working capacity (2) | mol/kg | adsorbentSelection, adsorptionOperation |
| `\Delta z` | the rise of the line's outlet above its inlet (2); height of a segment (3) | m | controlValve, equilibriumOrRateBased, oneFluxManyUnits, pumpSystem, transferUnit |
| `\Gamma` | gamma function; Γ(N) = (N−1)! for an integer N (1); Polarisation index: the relative excess of the wall co… (1) | - | chromatography, membraneSeparation |
| `\Phi` | How far the solid is above its equilibrium moisture, s… (1); Normalised free moisture content: 1 at the critical mo… (2); Reduced free moisture: the free moisture divided by it… (1); Characteristic moisture: 1 at the critical moisture, 0… (1) | - | dryerSelection, drying, whichTowel, whyDidItNotDry |
| `\alpha` | V/(M K): the solute capacity of the liquid over that o… (1); selectivity: retention factor of the later peak over t… (1); Relative volatility of the light key to the heavy key,… (1); Specific resistance of the cake, a property of the sol… (1); +3 more | m/kg, m2/s | batchAdsorption, chromatography, columnDesign, filterPressCycle, flashOperatingLine +4 |
| `\alpha_{\mathrm{LK}}` | Relative volatility of the light key to the heavy key … (2) | - | columnNetwork, fug |
| `\alpha_{ij}` | equilibrium selectivity of species i over species j (1); Selectivity of the solid for solute i against solute j. (1) | - | adsorbentSelection, adsorptionOperation |
| `\alpha_{i}` | Relative volatility of component i to the heavy key, a… (3) | - | columnDesign, columnNetwork, fug |
| `\bar{x}` | mean of the x_i (2) | - | adsorptionIsotherms, equilibriumOrRateBased |
| `\bar{y}` | mean of the y_i (2) | - | adsorptionIsotherms, equilibriumOrRateBased |
| `\beta` | the parameter vector of the model: (K), (q_max, K_L) o… (1); 1 + α (1); film conductance of either phase (1); Linear term of the cycle against the square term at th… (1); +2 more | mol/mol | adsorptionIsotherms, batchAdsorption, equilibriumOrRateBased, filterPressCycle, hunterNash +1 |
| `\beta_{L}` | dimensionless conductance of the liquid film of the se… (1); liquid-film coefficient of a segment, k_x a times the … (1) | - | equilibriumOrRateBased, oneFluxManyUnits |
| `\beta_{V}` | dimensionless conductance of the vapour film of the se… (1); vapour-film coefficient of a segment, k_y a times the … (1) | - | equilibriumOrRateBased, oneFluxManyUnits |
| `\delta` | the step in the parameters (1); volume fraction of the bed occupied by bubbles (1); Thickness of a plane wall. (1) | m | adsorptionIsotherms, fluidisedBeds, heatBetweenTwoStreams |
| `\dot{W}` | The water one cross-flow element removes from the soli… (1); the shaft power a liquid turbine delivers (1); the shaft power of an ideal isentropic gas expansion (1); one sound power (1); +1 more | W, kg/s | dryerSelection, letdown |
| `\dot{m}` | The mass flow of gas through the machine. (6); the mass flow, from the engine's sheet (1) | kg/s | compression, compressorChoice, flowInALine, gasLine, lavalNozzle |
| `\dot{m}_{s}` | Mass flow of the load drawn from the suction. (1); Flow of bone-dry solid, the same at the inlet and the … (1) | kg/s | lavalNozzle, whyDidItNotDry |
| `\dot{n}` | The molar flow of gas through the machine. (2); Molar flow of the stream. (1) | mol/s | compression, epsilonNtu, letdown |
| `\eta` | bed utilisation: the fraction of the capacity of the b… (1); the pump's efficiency (2); The share of the consumed energy that is the {@latent-… (1); auxiliary group of the eddy-diffusion solution (1); +1 more | - | breakthrough, controlValve, dryerSelection, equilibriumOrRateBased, letdown +1 |
| `\eta_{p}` | The polytropic efficiency of the section: the fraction… (3); the polytropic efficiency, held at the design value (1); Overall efficiency of the pump (assumed). (1) | - | compression, compressorChoice, lavalNozzle |
| `\gamma_{i}` | activity coefficient of component i in the liquid, at … (4) | - | flashOperatingLine, hunterNash, membraneSeparation, residueCurves |
| `\lambda` | the damping: large, a short step along the gradient; s… (1); eddy-dispersion factor; 0.5 on this page (a particle P… (1); The Lagrange multiplier of the constraint that the rat… (1); Latent heat of vaporisation of water at \(T_e\). (3); +5 more | J/kg, J/mol, kJ/kg | adsorptionIsotherms, chromatography, compression, drying, dryingBalance +9 |
| `\mathrm{HETP}` | height equivalent to a theoretical plate (2) | m | equilibriumOrRateBased, transferUnit |
| `\mathrm{LUB}` | length of unused bed: the capacity not in use at break… (2) | m | breakthrough, lubScaleup |
| `\mathrm{Ma}` | Mach number on the adiabatic speed of sound, the squar… (2) | - | gasLine, lavalNozzle |
| `\mathrm{Ma}_{1}` | Mach number at the inlet. (1); Mach number just ahead of the shock (above 1). (1) | - | gasLine, lavalNozzle |
| `\mathrm{Ma}_{2}` | Mach number at the outlet. (1); Mach number just behind the shock (below 1). (1) | - | gasLine, lavalNozzle |
| `\mathrm{Me}` | Merkel number: the tower characteristic, the integral … (1); Merkel number of a cooling tower (1) | - | merkel, oneFluxManyUnits |
| `\mathrm{NTU}` | Number of transfer units; the engine reports it as NTU. (2) | - | epsilonNtu, heatBetweenTwoStreams |
| `\mathrm{Pe}` | Péclet number of the bed: convection over axial disper… (1); {@peclet-number/Péclet number} of the bed. The engine … (1); Peclet number of the liquid crossing the tray (1) | - | breakthrough, chromatography, equilibriumOrRateBased |
| `\mathrm{Re}` | Reynolds number. (4) | - | flowInALine, fluidisedBeds, gasLine, pumpSystem |
| `\mathrm{VCF}` | the volume concentration factor; 1 at the start, publi… (1); the volume concentration factor of the section on the … (2); Volume concentration factor, the ratio of the final co… (1) | - | batchMembrane, ufBench |
| `\mathrm{loss}` | the fraction of the solute not left in the vessel at t… (1); the fraction of the product lost to the filtrate over … (1) | - | batchMembrane |
| `\min` | the smaller of the two values (1); subscript: the value at which the two lines touch (1) | - | batchMembrane, kremser |
| `\mu` | the mechanical loss as a fraction of the gas power, fr… (2); Dynamic viscosity of the filtrate. (2); gas viscosity (2); Viscosity of the permeate. (1); +1 more | Pa*s | compressorChoice, filterPressCycle, flowInALine, fluidisedBeds, gasLine +2 |
| `\omega` | the angular speed of the shaft, 2π/60 times the speed … (1); Entrainment ratio: mass flow of suction gas over mass … (1) | kg/kg, rad/s | compressorChoice, lavalNozzle |
| `\pi` | the number π (1); The ratio of a circle's circumference to its diameter. (4); Osmotic pressure of the solution. (1) | Pa | chromatography, columnDesign, fluidisedBeds, letdown, lubScaleup +1 |
| `\psi` | fractional entrainment (1); Molar vapour fraction of a two-phase feed, from its fl… (4); fraction of all the gas that crosses the bed without l… (1); van Krevelen and Hoftijzer's modified Hatta number (1) | mol/mol | equilibriumOrRateBased, feedStage, flashOperatingLine, fluidisedBeds, oneFluxManyUnits |
| `\rho` | the solution mass density on which every concentration… (1); The mass density of the vapour from the property packa… (1); the gas density at the suction (3); the liquid's density (2); +3 more | kg/m3 | batchMembrane, compression, compressorChoice, controlValve, flowInALine +4 |
| `\rho_{1}` | the liquid's density at the valve inlet (1); Gas density at the inlet, from the property package. (1); Density just ahead of the shock. (1); the density entering (1) | kg/m3 | controlValve, gasLine, lavalNozzle, letdown |
| `\rho_{2}` | Density just behind the shock. (1); the density leaving (1) | kg/m3 | lavalNozzle, letdown |
| `\rho_{L}` | Mass density of the tray liquid. (3); Density of the liquid feed. (1) | kg/m3 | columnDesign, letdown, oneFluxManyUnits, whyDidItNotDry |
| `\rho_{V}` | Mass density of the tray vapour. (3) | kg/m3 | columnDesign, equilibriumOrRateBased, letdown |
| `\rho_{b}` | packed bulk density of the adsorbent (1); bulk density of the packing: mass of adsorbent per vol… (2); bulk density of the packing, per volume of bed; read f… (1) | kg/m3 | adsorbentSelection, breakthrough, chromatography, lubScaleup |
| `\rho_{g}` | gas density (2) | kg/m3 | fluidisedBeds, whyDidItNotDry |
| `\rho_{p}` | particle density: the mass of a particle over its own … (2); particle density, the bulk density over one minus the … (1) | kg/m3 | batchAdsorption, breakthrough, fluidisedBeds |
| `\sigma` | Surface tension of the tray liquid. (1); the cavitation index of the letdown chapter: larger is… (1); fraction of the solute of the liquid feed that is stri… (1); the cavitation index: larger is safer (1) | dyn*m/cm*mN | columnDesign, controlValve, kremser, letdown |
| `\tau` | Time scale of the falling-rate period, formed from the… (1); {@time-constant/Time constant} of the falling-rate per… (1) | s | drying, whichTowel |
| `\theta` | fraction of the sites occupied, between 0 and 1 (1); Underwood's root, between one and the light key's vola… (2); root of the first Underwood equation between the volat… (1); Stage cut: permeate flow over feed flow, in moles. (1) | - | adsorptionIsotherms, columnDesign, columnNetwork, fug, membraneSeparation |
| `\varepsilon` | Interparticle void fraction of the bed. (3); void fraction between the particles (interparticle por… (1); Effectiveness; the engine reports it as effectiveness. (1); Excess of the reboiler duty at feed stage N_F over the… (1); +3 more | m | adsorptionOperation, breakthrough, chromatography, epsilonNtu, feedStage +4 |
| `\varphi` | the share of the machine's flow that passes the recycl… (1); fraction of the solute of the gas feed that is absorbe… (1); Relative humidity, a fraction; the controls and the en… (1) | - | compressorChoice, kremser, psychro |
| `\xi` | The fraction of the gas-solid contact area the solid h… (2); Current efficiency: the fraction of the current carrie… (1); the warped time: the logarithm of the charge over what… (1); the warped time of the residue equation (1); +1 more | - | dryerSelection, membraneSeparation, residueCurves, whyDidItNotDry |
| `a` | intercept of the fitted line (1); the adsorption factor M K/V of the whole charge (2); external area of the particles per volume of liquid (1); The temperature exponent of the isentropic path betwee… (1); +8 more | /m, g/L2*h*m2, m/s, m2/m3, s/m6 | adsorptionIsotherms, batchAdsorption, compression, compressorChoice, controlValve +6 |
| `a_{e}` | effective interfacial area per volume of bed, from the… (3) | m2/m3 | equilibriumOrRateBased, oneFluxManyUnits, transferUnit |
| `a_{w}` | Water activity of the gas: its relative humidity as a … (3) | - | drying, whichTowel, whyDidItNotDry |
| `b` | Langmuir affinity at temperature T (2); the same affinity, written without the component index (1); Coefficient of V in the cycle: filtration and wash tog… (2); moles of B consumed per mole of A (1); +2 more | /bar, /bar*declared, g/L*h*m2, s/m3 | adsorbentSelection, adsorptionIsotherms, breakthrough, filterPressCycle, oneFluxManyUnits +1 |
| `b_{i}` | affinity of species i (1); Langmuir affinity of component i, on the pressure basi… (1); Langmuir affinity of solute i (1); molar flow of component i in the bottoms (1) | /bar, /bar*declared, kmol/s, m3/mol | adsorbentSelection, breakthrough, chromatography, fug |
| `b_{j}` | affinity of species j, the index of the sum (1); affinity of each solute j competing for the sites (1) | /bar, m3/mol | adsorbentSelection, chromatography |
| `c` | concentration of the liquid at equilibrium (3); Concentration of the solute in the fluid at the end. (4); target concentration (1); the inverse isotherm: the concentration in equilibrium… (1); +11 more | W, g/h*m2, kmol/m3, m2/s2, mg/L, mol/m3 | adsorptionIsotherms, adsorptionOperation, batchAdsorption, batchMembrane, breakthrough +8 |
| `c_{0}` | concentration of the solute before the adsorbent is ad… (2); Concentration of the solute in the fluid at the start. (1); Initial concentration in the fluid. (3); concentration of the feed (2); +1 more | kmol/m3, mg/L, mol/m3 | adsorptionIsotherms, adsorptionOperation, batchAdsorption, batchMembrane |
| `c_{\mathrm{in}}` | concentration of the solute in the feed (2) | mol/m3 | breakthrough, lubScaleup |
| `c_{\mathrm{out}}` | concentration of the solute in the gas leaving the bed (2) | mol/m3 | breakthrough, lubScaleup |
| `c_{b}` | the solute's concentration in the well-mixed bulk, pub… (1); Concentration of the retained component in the bulk of… (1) | kmol/m3 | batchMembrane, membraneSeparation |
| `c_{g}` | the gel concentration of the classical ultrafiltration… (1); Specific heat capacity of the dry gas; 1.005 kJ/(kg K)… (1); concentration of the gas in the gas phase (1); Gel concentration of the retained solute at the wall. (3) | g/L, kJ/K*kg, mol/m3 | batchMembrane, dryingBalance, oneFluxManyUnits, ufBench |
| `c_{i}` | measured concentration of point i (1); Concentration of solute i in the fluid. (1); the bulk concentration of solute i in the vessel (1); concentration of component i in the gas (1); +1 more | kmol/m3, mol/m3 | adsorptionIsotherms, adsorptionOperation, batchMembrane, breakthrough, chromatography |
| `c_{j}` | Concentration of solute j in the fluid. (2) | mol/m3 | adsorptionOperation, chromatography |
| `c_{m}` | its concentration at the membrane wall, which no sampl… (1); Concentration of the retained component at the membran… (1); solute concentration at the membrane wall, feed side (1) | kg/m3, kmol/m3, mol/m3 | batchMembrane, membraneSeparation, oneFluxManyUnits |
| `c_{p,L}` | molar heat capacity of the liquid: that of the pure so… (2) | J/K*mol | kremser, letdown |
| `c_{p}` | its concentration in the permeate (4); Molar heat capacity of the stream in its inlet phase, … (1); Specific heat capacity of a stream at constant pressur… (2); Heat capacity at constant pressure, per unit mass, tak… (1); +1 more | J/K*kg, J/K*mol, g/L, kJ/K*kg, kmol/m3, mol/m3 | batchMembrane, epsilonNtu, heatBetweenTwoStreams, lavalNozzle, letdown +2 |
| `c_{s}` | Specific heat capacity of the dry solid. (1); Humid heat: the heat capacity of one kg of dry carrier… (1) | J/K*dry*gas*kg, kJ/K*kg | dryingBalance, psychro |
| `c_{t}` | total molar density of the phase the film is in (c_G i… (1); total molar density of the vapour (c_t^V; the superscr… (2); Salt concentration of the tank. (1) | g/L, mol/m3 | oneFluxManyUnits, ufBench |
| `c_{v}` | Specific heat capacity of water vapour; 1.88 kJ/(kg K)… (1); Specific heat capacity of the moisture vapour at T; c_… (1) | J/K*kg, kJ/K*kg | drying, dryingBalance |
| `d` | particle diameter (2); the square of the diameter (1); Differential: \(dF/dC\) is the derivative of the throu… (1); Diameter of the droplet: the Sauter mean diameter of t… (1) | m, m2, µm | batchAdsorption, fluidisedBeds, ufBench, whyDidItNotDry |
| `d_{p}` | particle diameter (2) | m | chromatography, fluidisedBeds |
| `e` | the base of natural logarithms (3); Euler's number, 2.718…, which enters only through the … (1); The typical energy consumption of the type, kilojoules… (1); Euler's number, the base of the natural logarithm. (1) | kJ/kg | batchAdsorption, batchMembrane, chromatography, dryerSelection, fluidisedBeds +1 |
| `f` | The isotherm: a function of the pair of solute and sol… (1); residual of the balance: solute lost by the liquid les… (1); Design fraction of flooding, declared in the case. (1); The multiple of the minimum reflux the design chooses … (1); +7 more | mg, mol/kg | adsorptionOperation, batchAdsorption, columnDesign, columnNetwork, controlValve +9 |
| `f_{i}` | reference fugacity of pure liquid i at T and P (1); The four fractions of the range at which the rule read… (1) | Pa | flashOperatingLine, merkel |
| `g` | The pair of specification residuals (a vector of two n… (2); the standard acceleration of gravity (6); Rachford-Rice function, the sum of y_i − x_i (1) | m/s2 | columnDesign, controlValve, feedStage, flashOperatingLine, flowInALine +3 |
| `h` | Operating hours per year, fixed. (1); Molar enthalpy of that stream at its own state. (1); The specific enthalpy of the gas as the property packa… (1); Molar enthalpy of a stream at its pressure and composi… (1); +9 more | J/air*dry*kg, J/dry*gas*kg, J/kg, J/mol, h/yr, kJ… | columnDesign, columnNetwork, compression, epsilonNtu, fluidisedBeds +6 |
| `h_{1}` | The specific enthalpy of the suction state. (1); the molar enthalpy of the stream entering the valve (1) | J/mol | compression, letdown |
| `h_{2}` | The specific enthalpy of the gas at the discharge. (1); the molar enthalpy leaving it (1) | J/mol | compression, letdown |
| `h_{B}` | Molar enthalpy of the bottoms. (3) | J/mol, kJ/kmol | columnSystem, fug, ponchon |
| `h_{D}` | Molar enthalpy of the distillate. (3) | J/mol, kJ/kmol | columnSystem, fug, ponchon |
| `h_{F}` | Molar enthalpy of the feed. (3) | J/mol, kJ/kmol | columnSystem, fug, ponchon |
| `h_{\mathrm{in}}` | Enthalpy of the humid gas entering. (1); Enthalpy of the air entering the bottom of the tower, … (1) | kJ/dry*gas*kg | dryingBalance, merkel |
| `h_{\mathrm{out}}` | Enthalpy of the humid gas leaving. (1); Enthalpy of the air leaving the top of the tower. (1) | kJ/dry*gas*kg | dryingBalance, merkel |
| `h_{c}` | Film coefficient of the cold fluid. (1); Heat-transfer coefficient from the gas to the wetted s… (1) | W/K*m2 | heatBetweenTwoStreams, psychro |
| `h_{i}` | Film coefficient of the fluid inside the tube. (1); ideal-gas molar enthalpy of component i on the element… (1) | J/mol, W/K*m2 | heatBetweenTwoStreams, ponchon |
| `i` | index of a measured point (1); an index over the solutes the case declares (1); The index of a section, counted from the first suction… (1); component index (4); +2 more | - | adsorptionIsotherms, batchMembrane, compression, flashOperatingLine, letdown +3 |
| `j` | Number of products above the first column's cut. (1); Index of the stage above the cut; stage 1 is the top s… (1); Stage number, counted from the top; the reboiler is st… (1) | number*stage | columnNetwork, columnSystem, feedStage |
| `k` | index of a parameter (1); index of the stage, counted in the direction the liqui… (1); solid-phase rate constant equivalent to the film model… (1); the blocking constant, which belongs to a rig and a ma… (1); +18 more | /s, L/h*m2, Pa*s2/m6, W/K*m, m/s | adsorptionIsotherms, batchAdsorption, batchMembrane, breakthrough, chromatography +15 |
| `k_{L}` | film mass-transfer coefficient (2); liquid film coefficient per molar-concentration differ… (1) | m/s | batchAdsorption, oneFluxManyUnits |
| `k_{Y}` | The gas-film {@mass-transfer-coefficient/mass-transfer… (2); {@mass-transfer-coefficient/Mass-transfer coefficient}… (3) | dry*gas*kg/m2*s, kg/m2*s | dryerSelection, drying, psychro, whichTowel, whyDidItNotDry |
| `k_{\mathrm{LDF}}` | Linear driving-force coefficient. (1); linear-driving-force constant (1) | /s | adsorptionOperation, oneFluxManyUnits |
| `k_{i}` | linear-driving-force rate constant of species i, decla… (1); linear-driving-force coefficient of component i, on th… (1) | /s | batchAdsorption, breakthrough |
| `k_{x}` | liquid film coefficient per mole-fraction difference (2); liquid coefficient for A through stagnant B (1) | mol/m2*s | oneFluxManyUnits |
| `k_{y}` | gas film coefficient per mole-fraction difference (2); gas coefficient for A through stagnant B (Seader's k′_… (1) | mol/m2*s | oneFluxManyUnits |
| `m` | slope of the fitted line (2); Mass of adsorbent. (3); The exponent (n - 1)/n of the path, which turns a pres… (1); the path exponent of the compression, (n−1)/n (3); +4 more | g, kg, kg/s | adsorptionIsotherms, adsorptionOperation, batchAdsorption, compression, compressorChoice +5 |
| `m_{c}` | Condensate leaving the condenser. (1); distribution ratio C_G/C_L at the interface (1) | kg/s | dryingBalance, oneFluxManyUnits |
| `m_{s}` | Flow of dry solid, the same at the inlet and at the ou… (1); Mass of dry solid in the charge, constant. (2) | dry*kg*solid/s, kg | drying, dryingBalance, whichTowel |
| `n` | the Freundlich exponent, written n here (some texts wr… (1); moles of the solute in the vessel (2); The polytropic exponent of the path. Sheet key stageN_… (1); the polytropic exponent, printed per stage in the sheet (1); +3 more | kmol | adsorptionIsotherms, batchMembrane, compression, compressorChoice, drying +2 |
| `n_{\mathrm{bed}}` | amount cycled per volume of bed (1); Solute held by the solid and by the fluid of the voids… (1) | mol, mol/m3 | adsorbentSelection, adsorptionOperation |
| `n_{i}` | amount of species i in the gas (1); moles of component i in the pot (1) | mol | batchAdsorption, rayleigh |
| `p` | partial pressure of the gas (4); partial pressure of the solute, c R T/10⁵ (1); Pressure at the sonic section (critical pressure). (1) | Pa, bar | adsorbentSelection, adsorptionIsotherms, chromatography, lavalNozzle, oneFluxManyUnits |
| `p_{\mathrm{in}}` | partial pressure of the solute in the feed (1); Absolute pressure of the pump's inlet stream. With a d… (1) | Pa, bar*declared | breakthrough, pumpSystem |
| `p_{i}` | partial pressure of species i (2); partial pressure of component i in the gas, in the uni… (1); {@saturation/Saturation pressure} of pure \(i\) at the… (2) | Pa, bar, bar*declared | adsorbentSelection, batchAdsorption, breakthrough, membraneSeparation, pumpSystem |
| `p_{v}` | Partial pressure of the moisture in the gas. (3); Partial pressure of the vapour in the mixture. (1); Vapour pressure of the liquid at the inlet temperature… (1) | Pa | drying, psychro, pumpSystem, whichTowel, whyDidItNotDry |
| `q` | loading: amount adsorbed per mass of adsorbent (5); the isotherm: the equilibrium loading as a function of… (2); Loading of the adsorbent at the end: solute held per m… (1); Loading in equilibrium with the fluid. (6); +15 more | J/kg, W/m2, m3/h, mg/g, mol/kg | adsorbentSelection, adsorptionIsotherms, adsorptionOperation, batchAdsorption, breakthrough +11 |
| `q c` | the slope of the isotherm (1); the fitted isotherm's loading at the final concentrati… (1); the isotherm read at the concentration c (1); the isotherm's loading at the target (1) | mg/g | adsorptionIsotherms, batchAdsorption |
| `q_{0}` | loading of the adsorbent as added (zero when fresh) (5) | mg/g, mol/kg | adsorptionIsotherms, adsorptionOperation, batchAdsorption |
| `q_{\mathrm{max}}` | the Langmuir capacity: the loading when every site is … (2); Saturation loading of the solid. (1) | mg/g, mol/kg | adsorptionIsotherms, adsorptionOperation, batchAdsorption |
| `q_{i}` | loading of species i from the mixture (3); measured loading of point i (1); Loading of solute i in equilibrium with the mixture. (2); equilibrium loading of species i at T and the partial … (1); +2 more | mol/kg | adsorbentSelection, adsorptionIsotherms, adsorptionOperation, batchAdsorption, breakthrough +1 |
| `q_{j}` | loading of species j from the mixture (1); Loading of solute j in equilibrium with the mixture. (1) | mol/kg | adsorbentSelection, adsorptionOperation |
| `r` | the vector of residuals r_i (1); separation factor of the Langmuir isotherm at the feed (1); The pressure ratio, discharge over suction absolute pr… (2); the pressure ratio of the section (1); +1 more | - | adsorptionIsotherms, breakthrough, compression, compressorChoice |
| `r_{\mathrm{HK}}` | Fraction of the heavy key in the feed that goes to the… (2); recovery of the heavy key in the distillate (recoveryH… (1) | - | columnDesign, columnNetwork, fug |
| `r_{\mathrm{LK}}` | Fraction of the light key in the feed that is recovere… (2); recovery of the light key in the distillate (recoveryL… (1) | - | columnDesign, columnNetwork, fug |
| `r_{i}` | residual of point i: model minus measurement (1); The pressure ratio of section i. (3); Inner radius of the tube. (1) | m | adsorptionIsotherms, compression, compressorChoice, heatBetweenTwoStreams |
| `s` | the estimated variance of one weighted measurement (1); Tray spacing, declared. (1); The specific entropy of the gas as the property packag… (1); the capacity of the valve relative to the large valve'… (1); +1 more | J/K*kg, J/K*mol, m | adsorptionIsotherms, columnDesign, compression, controlValve, lavalNozzle |
| `t` | Time. (17); Dry-bulb temperature in °C, t = T − 273.15 K; the late… (1) | degC, h, s | adsorptionOperation, batchAdsorption, batchMembrane, breakthrough, chromatography +8 |
| `t_{\mathrm{DF}}` | the time a wash of N diavolumes takes at this volume, … (1); Time of the diafiltration at constant volume. (1); Time of the washing stage. (1) | h, s | batchMembrane, ufBench |
| `t_{\mathrm{res}}` | Residence time of a droplet in the chamber. (1); Residence time of the solid in the dryer (the engine's… (1) | s | drying, whyDidItNotDry |
| `t_{\mathrm{st}}` | Stoichiometric time: arrival of an ideally sharp front… (2); the stoichiometric time: the time at which a front of … (1) | s | adsorptionOperation, breakthrough, lubScaleup |
| `t_{b}` | the breakthrough time, here at the 0.05 level (2) | s | breakthrough, lubScaleup |
| `t_{c}` | cut time (1); Duration of the constant-rate period. (1); Whole cycle, from one closing of the press to the next. (1); Whole cycle of step 2. (1); +2 more | s | chromatography, drying, filterPressCycle, whichTowel |
| `t_{f}` | Filtration time that delivers the volume V, from the s… (1); Filtration time of step 1. (1) | s | filterPressCycle |
| `u` | Superficial velocity of the fluid in the empty bed. (2); Superficial velocity of the feed. (4); superficial velocity: volumetric flow divided by the e… (3); Velocity of the gas at a section, G c / P. (1); +1 more | m/s | adsorptionOperation, breakthrough, chromatography, fluidisedBeds, gasLine +2 |
| `u_{\mathrm{sh}}` | velocity of the stoichiometric front (the shock veloci… (2) | m/s | breakthrough, lubScaleup |
| `v` | the volume filtered per unit of membrane area, the nat… (1); interstitial velocity, the superficial velocity over t… (2); the mean velocity in the pipe (3); vapour flow of the segment divided by the reference bo… (1); +1 more | m, m/s, m3/mol | batchMembrane, breakthrough, chromatography, controlValve, equilibriumOrRateBased +3 |
| `v_{p}` | Speed at which the droplet falls, from the gas speed a… (1); Velocity of the particle along the chamber. (1) | m/s | drying, whyDidItNotDry |
| `w` | The work actually delivered to the gas, per mole. (1); Moisture content on the wet basis; \(w_\mathrm{in}\) i… (3); Wash flow as a fraction of the filtrate flow, equal to… (2); transfer rate of the light key from the liquid to the … (1) | J/mol, kg*moisture/kg*solid*wet, kg*water/kg*soli… | compression, drying, dryingBalance, filterPressCycle, oneFluxManyUnits +1 |
| `w_{s}` | The isentropic work per mole of gas; over the molar ma… (1); Shaft work done on the fluid between the two sections. (1) | J/kg, J/mol | compression, flowInALine |
| `w_{t}` | total transfer rate, the sum over the components (1); total transfer rate in a segment, over V_ref (1) | - | equilibriumOrRateBased, oneFluxManyUnits |
| `x` | the transformed abscissa: 1/c (Langmuir) or log c (Fre… (1); the opening, the fraction of full travel (1); interface liquid composition (2); Abscissa of the q-line: liquid mole fraction of the li… (1); +11 more | m, mol/mol | adsorptionIsotherms, controlValve, equilibriumOrRateBased, feedStage, filterPressCycle +11 |
| `x_{0}` | mole fraction of the solute in the entering solvent (1); pot composition at the start (4) | mol/mol | kremser, rayleigh |
| `x_{1}` | light-component mole fraction in the liquid on the top… (1); mole fraction of component 1 in the liquid at the inte… (1) | - | equilibriumOrRateBased |
| `x_{B,HK}` | Mole fraction of the heavy key in the bottoms the colu… (1); The specified heavy-key mole fraction of the bottoms. (1) | - | feedStage |
| `x_{B,\mathrm{LK}}` | Mole fraction of the light key in the bottoms. (2) | - | columnNetwork, fug |
| `x_{B,i}` | Mole fraction of component \(i\) in the bottoms. (2) | - | columnSystem, fug |
| `x_{B}` | Mole fraction of the light key in the bottoms. (3); The specified light-key mole fraction of the bottoms (… (1); light-component mole fraction of the liquid leaving th… (1); mole fraction of the more volatile component in the bo… (1); +1 more | mol/mol | columnDesign, columnSystem, equilibriumOrRateBased, feedStage, mccabe +2 |
| `x_{D,\mathrm{HK}}` | Mole fraction of the heavy key in the distillate. (2) | - | columnNetwork, fug |
| `x_{D,i}` | Mole fraction of component i in the distillate. (4) | - | columnDesign, columnNetwork, columnSystem, fug |
| `x_{D}` | Mole fraction of the light key in the distillate. (3); The specified light-key mole fraction of the distillat… (2); The highest distillate purity over the feed stages of … (1); mole fraction of the more volatile component in the di… (2); +1 more | mol/mol | columnDesign, columnSystem, feedStage, glassColumn, mccabe +3 |
| `x_{T}` | light-component mole fraction of the reflux (1); the pressure-differential ratio factor of the valve at… (1) | - | equilibriumOrRateBased, letdown |
| `x_{i}` | transformed abscissa of point i (1); interface liquid mole fraction of component i (11); Mole fraction of \(i\) in the feed liquid or gas. (1); mole fraction of i in liquid I, the liquid of lower me… (1) | mol/mol | adsorptionIsotherms, equilibriumOrRateBased, flashOperatingLine, hunterNash, membraneSeparation +4 |
| `x_{j}` | Mole fraction of the light component in the liquid lea… (3); solute in the liquid leaving stage j, per mole of ente… (1) | mol/mol | columnSystem, feedStage, glassColumn, kremser |
| `x_{m}` | liquid leaving stage m of the stripping section (1); composition of the liquid from stage m (1) | mol/mol | mccabe, ponchon |
| `x_{n}` | liquid leaving stage n of the rectifying section, stag… (1); composition of the liquid from stage n (2) | mol/mol | mccabe, ponchon |
| `y` | mass fraction of adsorbate in the feed gas (1); the transformed ordinate: 1/q (Langmuir) or log q (Fre… (1); interface vapour composition (1); Ordinate of the q-line: vapour mole fraction of the li… (1); +5 more | kg/kg, mol/mol | adsorbentSelection, adsorptionIsotherms, equilibriumOrRateBased, feedStage, flashOperatingLine +7 |
| `y_{1}` | mole fraction of component 1 in the vapour at the inte… (1); solute in the gas leaving stage 1, per mole of gas fee… (1) | - | equilibriumOrRateBased, kremser |
| `y_{i}` | transformed ordinate of point i (1); interface vapour mole fraction of component i (7); Mole fraction of \(i\) in the permeate. (1); mole fraction of i in the vapour in equilibrium with t… (2) | mol/mol | adsorptionIsotherms, equilibriumOrRateBased, flashOperatingLine, membraneSeparation, oneFluxManyUnits +3 |
| `y_{j+1}` | Mole fraction of the light component in the vapour lea… (2); Light-key mole fraction of the vapour rising from stag… (1); solute in the gas leaving stage j+1, per mole of gas f… (1) | mol/mol | columnSystem, feedStage, glassColumn, kremser |
| `y_{m+1}` | vapour rising to stage m from the stage below it (1); composition of the vapour from stage m + 1 (1) | mol/mol | mccabe, ponchon |
| `y_{n+1}` | Vapour mole fraction entering tray n from the tray bel… (1); vapour rising to stage n from the stage below it; the … (1); composition of the vapour from stage n + 1 (2) | mol/mol | columnDesign, mccabe, ponchon |
| `y_{n}` | Vapour mole fraction leaving tray n (trays numbered fr… (2); vapour leaving stage n, in equilibrium with the liquid… (1) | - | columnDesign, mccabe |
| `z` | distance along the bed from the inlet (2); Mole fraction of the light key (the first-listed, more… (4); the number of impellers (or blade rows) of a section, … (1); mole fraction of the more volatile component in the fe… (1); +4 more | m, mol/mol | breakthrough, chromatography, columnDesign, columnSystem, compressorChoice +6 |
| `z_{1}` | feed mole fraction of the more volatile component (1); Elevation of section 1 above a datum. (1) | m, mol/mol | flashOperatingLine, flowInALine |
| `z_{2}` | feed mole fraction of the other component (1); Elevation of section 2 above the same datum. (1) | m, mol/mol | flashOperatingLine, flowInALine |
| `z_{F}` | mole fraction of the more volatile component in the fe… (1); feed composition (1) | mol/mol | mccabe, ponchon |
| `z_{\mathrm{HK}}` | Mole fraction of the heavy key in the feed. (2) | - | columnNetwork, fug |
| `z_{\mathrm{LK}}` | Mole fraction of the light key in the feed. (2) | - | columnNetwork, fug |
| `z_{i}` | Mole fraction of component i in the feed. (5); overall mole fraction of component i in the mixture th… (1) | mol/mol | columnDesign, columnNetwork, columnSystem, flashOperatingLine, fug +1 |

### 6.2 Conflicts

**Same symbol, different meanings, in two or more modules (207).**

- `k`: index of a parameter [adsorptionIsothermsLesson.ts:320] | index of the stage, counted in the direction the liquid mov… [batchAdsorptionLesson.ts:213] | solid-phase rate constant equivalent to the film model, lin… [batchAdsorptionLesson.ts:447] | the blocking constant, which belongs to a rig and a materia… [batchMembraneLesson.ts:393]
- `R`: gas constant, 8.314462618 [adsorbentSelectionLesson.ts:133] | percentage of the solute removed from the liquid [batchAdsorptionLesson.ts:123] | target removal [batchAdsorptionLesson.ts:169] | the rejection, held constant [batchMembraneLesson.ts:285]
- `A`: Cross-section of the bed. [adsorptionOperationLesson.ts:220] | the membrane area the case declares [batchMembraneLesson.ts:177] | eddy-dispersion term [chromatographyLesson.ts:269] | the cross-section of the pipe [controlValveLesson.ts:263]
- `q`: loading: amount adsorbed per mass of adsorbent [adsorbentSelectionLesson.ts:125] | the isotherm: the equilibrium loading as a function of the … [adsorptionIsothermsLesson.ts:116] | Loading of the adsorbent at the end: solute held per mass o… [adsorptionOperationLesson.ts:66] | Loading in equilibrium with the fluid. [adsorptionOperationLesson.ts:88]
- `x`: the transformed abscissa: 1/c (Langmuir) or log c (Freundli… [adsorptionIsothermsLesson.ts:265] | the opening, the fraction of full travel [controlValveLesson.ts:288] | interface liquid composition [equilibriumOrRateBasedLesson.ts:323] | Abscissa of the q-line: liquid mole fraction of the light k… [feedStageLesson.ts:159]
- `V`: volume of solution in the flask [adsorptionIsothermsLesson.ts:87] | Volume of the fluid in the vessel. [adsorptionOperationLesson.ts:68] | volume of solution (litres: α = V/(M K) takes K in L/g; onl… [batchAdsorptionLesson.ts:313] | the volume of liquid in the vessel, the retentate [batchMembraneLesson.ts:136]
- `c`: concentration of the liquid at equilibrium [adsorptionIsothermsLesson.ts:93] | Concentration of the solute in the fluid at the end. [adsorptionOperationLesson.ts:70] | target concentration [batchAdsorptionLesson.ts:166] | the inverse isotherm: the concentration in equilibrium with… [batchAdsorptionLesson.ts:173]
- `P`: pressure of the bed [breakthroughLesson.ts:391] | Column pressure, declared. [columnDesignLesson.ts:261] | The absolute pressure of the state at which the compressibi… [compressionLesson.ts:351] | Absolute pressure of the chamber. [dryingBalanceLesson.ts:208]
- `N`: number of measured points [adsorptionIsothermsLesson.ts:313] | number of stages [batchAdsorptionLesson.ts:214] | the diavolumes: vessel volumes of clean solvent passed thro… [batchMembraneLesson.ts:225] | the diavolumes of the wash, counted in vessel volumes of th… [batchMembraneLesson.ts:286]
- `Y`: Gilliland's ordinate, the excess of stages over the minimum. [columnDesignLesson.ts:208] | Gilliland's ordinate, (N - N_min)/(N + 1), in Molokanov's c… [columnNetworkLesson.ts:319] | The humidity of the gas at the place considered, kg of wate… [dryerSelectionLesson.ts:269] | The saturation humidity at the solid's surface, which sits … [dryerSelectionLesson.ts:271]
- `h`: Operating hours per year, fixed. [columnDesignLesson.ts:527] | Molar enthalpy of that stream at its own state. [columnNetworkLesson.ts:171] | The specific enthalpy of the gas as the property package ev… [compressionLesson.ts:151] | Molar enthalpy of a stream at its pressure and composition,… [epsilonNtuLesson.ts:282]
- `H`: the engine's Henry coefficient at temperature T [adsorptionIsothermsLesson.ts:153] | Henry constant of the isotherm, per bar of partial pressure [chromatographyLesson.ts:89] | plate height (HETP) [chromatographyLesson.ts:224] | Tangent-to-tangent height of the tower. [columnDesignLesson.ts:414]
- `a`: intercept of the fitted line [adsorptionIsothermsLesson.ts:267] | the adsorption factor M K/V of the whole charge [batchAdsorptionLesson.ts:219] | external area of the particles per volume of liquid [batchAdsorptionLesson.ts:322] | The temperature exponent of the isentropic path between the… [compressionLesson.ts:154]
- `L`: Length of the bed. [adsorptionOperationLesson.ts:211] | the pipe's length [controlValveLesson.ts:210] | Tray loading: mass of dry solid per unit exposed area. [dryingLesson.ts:356] | molar liquid flow [equilibriumOrRateBasedLesson.ts:155]
- `f`: The isotherm: a function of the pair of solute and solid, m… [adsorptionOperationLesson.ts:89] | residual of the balance: solute lost by the liquid less sol… [batchAdsorptionLesson.ts:120] | Design fraction of flooding, declared in the case. [columnDesignLesson.ts:344] | The multiple of the minimum reflux the design chooses (refl… [columnNetworkLesson.ts:316]
- `S`: the weighted sum of squared residuals [adsorptionIsothermsLesson.ts:310] | Size parameter of the correlation: volume of a vessel, area… [columnDesignLesson.ts:455] | Circulating solvent flow entering the extractive column's m… [columnNetworkLesson.ts:205] | The same flow one pass of the loop later, the tear's new va… [columnNetworkLesson.ts:207]
- `K`: the linear (Henry) constant: loading per unit concentration [adsorptionIsothermsLesson.ts:151] | Affinity of the solute for the solid; it falls as the tempe… [adsorptionOperationLesson.ts:114] | linear isotherm constant [batchAdsorptionLesson.ts:117] | the resistance coefficient of a fitting: its pressure drop … [controlValveLesson.ts:262]
- `\lambda`: the damping: large, a short step along the gradient; small,… [adsorptionIsothermsLesson.ts:323] | eddy-dispersion factor; 0.5 on this page (a particle Péclet… [chromatographyLesson.ts:265] | The Lagrange multiplier of the constraint that the ratios m… [compressionLesson.ts:419] | Latent heat of vaporisation of water at \(T_e\). [dryingBalanceLesson.ts:110]
- `y`: mass fraction of adsorbate in the feed gas [adsorbentSelectionLesson.ts:222] | the transformed ordinate: 1/q (Langmuir) or log q (Freundli… [adsorptionIsothermsLesson.ts:266] | interface vapour composition [equilibriumOrRateBasedLesson.ts:324] | Ordinate of the q-line: vapour mole fraction of the light k… [feedStageLesson.ts:158]
- `C`: the product concentration, the retained species whose inven… [batchMembraneLesson.ts:510] | {@mass-transfer-coefficient/mass-transfer coefficient} [chromatographyLesson.ts:271] | the page's flow coefficient, which absorbs the density [controlValveLesson.ts:261] | GAB constant of the first sorbed layer. [dryingLesson.ts:325]
- `D`: decades of concentration spanned by the points (a decade is… [adsorptionIsothermsLesson.ts:391] | Molar flow of the distillate, the top product. [columnDesignLesson.ts:89] | Distillate rate. [columnNetworkLesson.ts:160] | the pipe's internal diameter [controlValveLesson.ts:211]
- `X`: the outlet concentration of the solute as a fraction of its… [breakthroughLesson.ts:89] | Gilliland's abscissa, the excess of reflux over the minimum. [columnDesignLesson.ts:206] | The solid's moisture on a dry basis at the place considered. [dryerSelectionLesson.ts:259] | Moisture content on the dry basis. [dryingBalanceLesson.ts:84]
- `z`: distance along the bed from the inlet [breakthroughLesson.ts:140] | Mole fraction of the light key (the first-listed, more vola… [columnDesignLesson.ts:91] | the number of impellers (or blade rows) of a section, befor… [compressorChoiceLesson.ts:278] | mole fraction of the more volatile component in the feed [flashOperatingLineLesson.ts:92]
- `m`: slope of the fitted line [adsorptionIsothermsLesson.ts:268] | Mass of adsorbent. [adsorptionOperationLesson.ts:65] | The exponent (n - 1)/n of the path, which turns a pressure … [compressionLesson.ts:413] | the path exponent of the compression, (n−1)/n [compressorChoiceLesson.ts:239]
- `W`: the diagonal matrix of the squared weights [adsorptionIsothermsLesson.ts:322] | The shaft power of the unit (KPI W_shaft). The unit adds no… [compressionLesson.ts:204] | The total shaft power of the sections. [compressionLesson.ts:415] | the gas power of one compression section [compressorChoiceLesson.ts:229]
- `F`: Molar flow of the feed. [columnDesignLesson.ts:88] | Fresh ethanol-water feed to the extractive plant. [columnNetworkLesson.ts:209] | LMTD correction factor of the arrangement. [epsilonNtuLesson.ts:370] | mass fraction of fines below 45 µm [fluidisedBedsLesson.ts:199]
- `G`: the governing group, ln VCF + N, the only combination of th… [batchMembraneLesson.ts:576] | The flow of dry gas, counted without its water vapour. [dryerSelectionLesson.ts:258] | Flow of dry carrier gas. [dryingBalanceLesson.ts:164] | Mass flux, the mass flow over the cross-section; constant a… [gasLineLesson.ts:122]
- `\alpha`: V/(M K): the solute capacity of the liquid over that of the… [batchAdsorptionLesson.ts:330] | selectivity: retention factor of the later peak over that o… [chromatographyLesson.ts:301] | Relative volatility of the light key to the heavy key, the … [columnDesignLesson.ts:191] | Specific resistance of the cake, a property of the solid an… [filterPressCycleLesson.ts:98]
- `\rho`: the solution mass density on which every concentration in t… [batchMembraneLesson.ts:183] | The mass density of the vapour from the property package at… [compressionLesson.ts:354] | the gas density at the suction [compressorChoiceLesson.ts:235] | the liquid's density [controlValveLesson.ts:213]
- `\varepsilon`: Interparticle void fraction of the bed. [adsorptionOperationLesson.ts:213] | void fraction between the particles (interparticle porosity… [chromatographyLesson.ts:74] | Effectiveness; the engine reports it as effectiveness. [epsilonNtuLesson.ts:187] | Excess of the reboiler duty at feed stage N_F over the leas… [feedStageLesson.ts:226]
- `n`: the Freundlich exponent, written n here (some texts write i… [adsorptionIsothermsLesson.ts:235] | moles of the solute in the vessel [batchMembraneLesson.ts:280] | The polytropic exponent of the path. Sheet key stageN_n; 1.… [compressionLesson.ts:246] | the polytropic exponent, printed per stage in the sheet [compressorChoiceLesson.ts:240]
- `B`: axial-diffusion coefficient [chromatographyLesson.ts:270] | Molar flow of the bottoms, the bottom product. [columnDesignLesson.ts:90] | Bottoms rate. [columnNetworkLesson.ts:334] | Cloth constant of the press. [filterPressCycleLesson.ts:103]
- `Q`: heat released per kg of gas passing [adsorbentSelectionLesson.ts:226] | the actual inlet volume flow of the duty [compressorChoiceLesson.ts:193] | the actual volume flow entering the element [compressorChoiceLesson.ts:283] | the volumetric flow [controlValveLesson.ts:207]
- `M`: mass of adsorbent in the flask [adsorptionIsothermsLesson.ts:90] | mass of the one solid stream, the same in every stage [batchAdsorptionLesson.ts:260] | Solvent make-up stream joining the recycle. [columnNetworkLesson.ts:210] | The molar mass of the gas mixture. [compressionLesson.ts:353]
- `i`: index of a measured point [adsorptionIsothermsLesson.ts:269] | an index over the solutes the case declares [batchMembraneLesson.ts:139] | The index of a section, counted from the first suction: 1 t… [compressionLesson.ts:410] | component index [flashOperatingLineLesson.ts:180]
- `\beta`: the parameter vector of the model: (K), (q_max, K_L) or (K_… [adsorptionIsothermsLesson.ts:311] | 1 + α [batchAdsorptionLesson.ts:332] | film conductance of either phase [equilibriumOrRateBasedLesson.ts:328] | Linear term of the cycle against the square term at the bes… [filterPressCycleLesson.ts:221]
- `b`: Langmuir affinity at temperature T [adsorbentSelectionLesson.ts:127] | the same affinity, written without the component index [breakthroughLesson.ts:202] | Coefficient of V in the cycle: filtration and wash together. [filterPressCycleLesson.ts:182] | moles of B consumed per mole of A [oneFluxManyUnitsLesson.ts:412]
- `q_{i}`: loading of species i from the mixture [adsorbentSelectionLesson.ts:135] | measured loading of point i [adsorptionIsothermsLesson.ts:316] | Loading of solute i in equilibrium with the mixture. [adsorptionOperationLesson.ts:135] | equilibrium loading of species i at T and the partial press… [batchAdsorptionLesson.ts:434]
- `N_{\mathrm{min}}`: Minimum number of stages, reached as R grows without bound.… [columnDesignLesson.ts:153] | The smallest stage count for which the rigorous designSpec … [columnDesignLesson.ts:223] | Fenske's minimum stages from the shortcut column on the sam… [columnDesignLesson.ts:225] | The least number of sections that keeps every discharge wit… [compressionLesson.ts:323]
- `Z`: The compressibility factor of the gas, P v = Z R_s T; in th… [compressionLesson.ts:244] | the mean compressibility factor, suction and discharge aver… [compressorChoiceLesson.ts:231] | the mean compressibility of stage 1, from the sheet [compressorChoiceLesson.ts:356] | length of liquid travel between the weirs [equilibriumOrRateBasedLesson.ts:207]
- … 167 more not listed (the 40 with most meanings and modules are shown).

**One quantity, several symbols or several units (curated quantities).**

- **concentration** over 10 modules: units: `mol/m3` (29, e.g. adsorptionOperationLesson.ts:69), `mg/L` (15, e.g. batchAdsorptionLesson.ts:108), `g/L` (8, e.g. batchMembraneLesson.ts:515), `kmol/m3` (7, e.g. batchMembraneLesson.ts:138), `kg/m3` (4, e.g. membraneSeparationLesson.ts:115); symbols (35): `c` (11, e.g. adsorptionIsothermsLesson.ts:93), `c_{0}` (8, e.g. adsorptionIsothermsLesson.ts:88), `c_{i}` (4, e.g. adsorptionOperationLesson.ts:138), `C` (3, e.g. oneFluxManyUnitsLesson.ts:463), `c_{j}` (2, e.g. adsorptionOperationLesson.ts:140), `c_{\mathrm{f}}` (2, e.g. adsorptionOperationLesson.ts:216), `c_{k}` (2, e.g. batchAdsorptionLesson.ts:209), `c_{k-1}` (2, e.g. batchAdsorptionLesson.ts:210) …
- **density** over 18 modules: units: `kg/m3` (27, e.g. adsorptionOperationLesson.ts:214), `kmol/m3` (1, e.g. equilibriumOrRateBasedLesson.ts:329), `g/cm3` (1, e.g. fluidisedBedsLesson.ts:140), `mol/m3` (1, e.g. oneFluxManyUnitsLesson.ts:132); symbols (13): `\rho` (8, e.g. compressionLesson.ts:354), `\rho_{L}` (4, e.g. columnDesignLesson.ts:335), `\rho_{b}` (3, e.g. breakthroughLesson.ts:136), `\rho_{1}` (3, e.g. gasLineLesson.ts:129), `\rho_{\mathrm{b}}` (2, e.g. adsorptionOperationLesson.ts:214), `\rho_{g}` (2, e.g. fluidisedBedsLesson.ts:107), `\rho_{2}` (2, e.g. lavalNozzleLesson.ts:216), `\rho_{V}` (1, e.g. columnDesignLesson.ts:336) …
- **diffusivity** over 6 modules: symbols (13): `D_{AB}` (2, e.g. batchAdsorptionLesson.ts:337), `D_{e}` (1, e.g. batchAdsorptionLesson.ts:385), `D_{m}` (1, e.g. chromatographyLesson.ts:263), `B` (1, e.g. chromatographyLesson.ts:270), `D_{E}` (1, e.g. equilibriumOrRateBasedLesson.ts:208), `D` (1, e.g. fluidisedBedsLesson.ts:266), `D_{\mathrm{A}}` (1, e.g. oneFluxManyUnitsLesson.ts:402), `D_{\mathrm{B}}` (1, e.g. oneFluxManyUnitsLesson.ts:411) …
- **efficiency** over 11 modules: symbols (15): `\eta_{p}` (5, e.g. compressionLesson.ts:248), `\eta` (3, e.g. controlValveLesson.ts:205), `E_{\mathrm{MV}}` (2, e.g. columnDesignLesson.ts:383), `E_{\mathrm{o}}` (1, e.g. columnDesignLesson.ts:392), `\eta_{s}` (1, e.g. compressionLesson.ts:199), `H_{\mathrm{p}}` (1, e.g. compressionLesson.ts:241), `E_{\mathrm{O}}` (1, e.g. equilibriumOrRateBasedLesson.ts:149), `E_{OG}` (1, e.g. equilibriumOrRateBasedLesson.ts:205) …
- **enthalpy** over 16 modules: units: `J/mol` (31, e.g. compressionLesson.ts:151), `kJ/kmol` (9, e.g. columnNetworkLesson.ts:171), `kW` (6, e.g. columnNetworkLesson.ts:168), `kJ/dry*gas*kg` (2, e.g. dryingBalanceLesson.ts:174), `kJ/dry*kg*solid` (2, e.g. dryingBalanceLesson.ts:176), `J/air*dry*kg` (2, e.g. oneFluxManyUnitsLesson.ts:558); symbols (37): `h` (11, e.g. columnNetworkLesson.ts:171), `h_{F}` (3, e.g. columnSystemLesson.ts:159), `h_{D}` (3, e.g. columnSystemLesson.ts:160), `h_{B}` (3, e.g. columnSystemLesson.ts:161), `\Delta H` (2, e.g. columnNetworkLesson.ts:168), `h_{1}` (2, e.g. compressionLesson.ts:153), `h_{2}` (2, e.g. compressionLesson.ts:202), `h_{\mathrm{in}}` (2, e.g. dryingBalanceLesson.ts:174) …
- **entropy** over 2 modules: units: `J/K*mol` (2, e.g. compressionLesson.ts:140), `J/K*kg` (1, e.g. lavalNozzleLesson.ts:114); symbols (2): `s` (2, e.g. compressionLesson.ts:140), `s_{1}` (1, e.g. compressionLesson.ts:148)
- **gas constant** over 14 modules: units: `J/K*mol` (10, e.g. adsorbentSelectionLesson.ts:133), `J/K*kg` (3, e.g. compressionLesson.ts:162), `J/K*kmol` (1, e.g. compressionLesson.ts:356), `W` (1, e.g. compressionLesson.ts:416), `kg/m2*s` (1, e.g. dryingLesson.ts:141), `mol/s` (1, e.g. hunterNashLesson.ts:168); symbols (6): `R` (10, e.g. adsorbentSelectionLesson.ts:133), `R_{s}` (3, e.g. compressionLesson.ts:162), `R_{g}` (1, e.g. batchAdsorptionLesson.ts:430), `R_{\mathrm{u}}` (1, e.g. compressionLesson.ts:356), `c` (1, e.g. compressionLesson.ts:416), `R_{\mathrm{g}}` (1, e.g. membraneSeparationLesson.ts:230)
- **heat / duty** over 9 modules: units: `kW` (5, e.g. columnSystemLesson.ts:107), `W` (4, e.g. epsilonNtuLesson.ts:188), `kJ/kg` (1, e.g. adsorbentSelectionLesson.ts:226), `kJ/h` (1, e.g. dryerSelectionLesson.ts:391), `J/kg` (1, e.g. gasLineLesson.ts:264), `W/m2` (1, e.g. heatBetweenTwoStreamsLesson.ts:178); symbols (8): `Q` (4, e.g. adsorbentSelectionLesson.ts:226), `Q_{C}` (2, e.g. columnSystemLesson.ts:107), `Q_{R}` (2, e.g. columnSystemLesson.ts:129), `q` (2, e.g. gasLineLesson.ts:264), `\dot{Q}` (1, e.g. dryerSelectionLesson.ts:391), `Q_{h}` (1, e.g. dryingBalanceLesson.ts:167), `Q_{c}` (1, e.g. dryingBalanceLesson.ts:206), `d Q` (1, e.g. heatBetweenTwoStreamsLesson.ts:116)
- **heat capacity** over 11 modules: units: `kJ/K*kg` (9, e.g. adsorbentSelectionLesson.ts:225), `J/K*kg` (6, e.g. dryingLesson.ts:225), `J/K*mol` (4, e.g. epsilonNtuLesson.ts:148), `kW/K` (3, e.g. heatBetweenTwoStreamsLesson.ts:87), `W/K` (2, e.g. epsilonNtuLesson.ts:146); symbols (19): `c_{p}` (4, e.g. epsilonNtuLesson.ts:148), `c_{v}` (2, e.g. dryingBalanceLesson.ts:170), `C` (2, e.g. epsilonNtuLesson.ts:146), `c_{p,L}` (2, e.g. kremserLesson.ts:321), `C_{p,f}` (1, e.g. adsorbentSelectionLesson.ts:225), `c_{s}` (1, e.g. dryingBalanceLesson.ts:113), `c_{w}` (1, e.g. dryingBalanceLesson.ts:114), `c_{g}` (1, e.g. dryingBalanceLesson.ts:169) …
- **heat-transfer coefficient** over 4 modules: symbols (4): `U` (2, e.g. epsilonNtuLesson.ts:211), `U_{\mathrm{c}}` (1, e.g. columnDesignLesson.ts:269), `U_{\mathrm{r}}` (1, e.g. columnDesignLesson.ts:271), `h_{c}` (1, e.g. psychroLesson.ts:256)
- **adsorbed loading** over 10 modules: units: `mol/kg` (38, e.g. adsorbentSelectionLesson.ts:125), `mg/g` (11, e.g. batchAdsorptionLesson.ts:110), `/s` (3, e.g. adsorptionOperationLesson.ts:252), `mg/L` (3, e.g. batchAdsorptionLesson.ts:173), `mol/kg*s` (1, e.g. batchAdsorptionLesson.ts:436), `mg/g*s` (1, e.g. batchAdsorptionLesson.ts:444); symbols (32): `q` (23, e.g. adsorbentSelectionLesson.ts:125), `q_{i}` (9, e.g. adsorbentSelectionLesson.ts:135), `q_{0}` (5, e.g. adsorptionIsothermsLesson.ts:91), `q_{j}` (2, e.g. adsorbentSelectionLesson.ts:161), `q_{\mathrm{max}}` (2, e.g. adsorptionIsothermsLesson.ts:199), `q c` (2, e.g. adsorptionIsothermsLesson.ts:415), `c` (2, e.g. batchAdsorptionLesson.ts:173), `q_{k}` (2, e.g. batchAdsorptionLesson.ts:218) …
- **mass flow** over 12 modules: units: `kg/s` (21, e.g. columnDesignLesson.ts:338), `kg/m2*s` (1, e.g. gasLineLesson.ts:122), `kg/kg` (1, e.g. lavalNozzleLesson.ts:276), `kg*vapour/dry*gas*kg` (1, e.g. merkelLesson.ts:156), `kg/air*dry*s` (1, e.g. merkelLesson.ts:238), `dry*gas*kg/s` (1, e.g. psychroLesson.ts:336); symbols (18): `\dot{m}` (7, e.g. compressionLesson.ts:251), `G` (3, e.g. gasLineLesson.ts:122), `L_{m}` (1, e.g. columnDesignLesson.ts:338), `V_{m}` (1, e.g. columnDesignLesson.ts:339), `m` (1, e.g. heatBetweenTwoStreamsLesson.ts:94), `\dot{m}_{\mathrm{choked}}` (1, e.g. lavalNozzleLesson.ts:187), `\omega` (1, e.g. lavalNozzleLesson.ts:276), `\dot{m}_{m}` (1, e.g. lavalNozzleLesson.ts:299) …
- **mass fraction** over 3 modules: symbols (5): `y` (1, e.g. adsorbentSelectionLesson.ts:222), `F` (1, e.g. fluidisedBedsLesson.ts:199), `w_{F,i}` (1, e.g. membraneSeparationLesson.ts:77), `w_{P,i}` (1, e.g. membraneSeparationLesson.ts:78), `w_{R,i}` (1, e.g. membraneSeparationLesson.ts:79)
- **mass-transfer coefficient** over 13 modules: units: `kg/m2*s` (5, e.g. dryerSelectionLesson.ts:267), `m/s` (4, e.g. batchAdsorptionLesson.ts:321), `L/h*m2` (2, e.g. ufBenchLesson.ts:63), `s` (1, e.g. chromatographyLesson.ts:271), `dry*gas*kg/m2*s` (1, e.g. psychroLesson.ts:259), `kmol/m3*s` (1, e.g. transferUnitLesson.ts:115); symbols (7): `k_{Y}` (5, e.g. dryerSelectionLesson.ts:267), `k` (4, e.g. equilibriumOrRateBasedLesson.ts:330), `k_{L}` (2, e.g. batchAdsorptionLesson.ts:321), `C` (1, e.g. chromatographyLesson.ts:271), `K` (1, e.g. merkelLesson.ts:240), `K_{h}` (1, e.g. oneFluxManyUnitsLesson.ts:551), `K_{y} a` (1, e.g. transferUnitLesson.ts:115)
- **molar flow** over 15 modules: units: `kmol/h` (24, e.g. columnDesignLesson.ts:88), `mol/s` (24, e.g. compressionLesson.ts:206), `kmol/s` (8, e.g. fugLesson.ts:89), `J/mol` (1, e.g. compressionLesson.ts:149), `m3/s` (1, e.g. pumpSystemLesson.ts:204); symbols (29): `F` (9, e.g. columnDesignLesson.ts:88), `L` (7, e.g. feedStageLesson.ts:100), `D` (6, e.g. columnDesignLesson.ts:89), `V` (6, e.g. feedStageLesson.ts:101), `B` (5, e.g. columnDesignLesson.ts:90), `\dot{n}` (3, e.g. compressionLesson.ts:206), `L_{j}` (2, e.g. columnSystemLesson.ts:195), `L_{0}` (1, e.g. columnSystemLesson.ts:104) …
- **molar mass** over 10 modules: units: `kg/kmol` (6, e.g. compressionLesson.ts:353), `g/mol` (6, e.g. psychroLesson.ts:122), `kg/mol` (4, e.g. gasLineLesson.ts:134); symbols (5): `M_{c}` (5, e.g. dryingLesson.ts:231), `M` (4, e.g. compressionLesson.ts:353), `M_{v}` (4, e.g. merkelLesson.ts:204), `M_{w}` (2, e.g. dryingLesson.ts:180), `M_{L}` (1, e.g. oneFluxManyUnitsLesson.ts:138)
- **mole fraction** over 20 modules: units: `mol/mol` (47, e.g. flashOperatingLineLesson.ts:68), `mol/m2*s` (2, e.g. oneFluxManyUnitsLesson.ts:308), `/Pa` (1, e.g. oneFluxManyUnitsLesson.ts:239), `Pa` (1, e.g. oneFluxManyUnitsLesson.ts:242); symbols (79): `y` (14, e.g. feedStageLesson.ts:158), `x_{i}` (13, e.g. equilibriumOrRateBasedLesson.ts:325), `x` (13, e.g. feedStageLesson.ts:159), `y_{i}` (10, e.g. equilibriumOrRateBasedLesson.ts:319), `x_{D}` (7, e.g. columnDesignLesson.ts:93), `x_{B}` (6, e.g. columnDesignLesson.ts:95), `z_{i}` (6, e.g. columnDesignLesson.ts:199), `z` (5, e.g. columnDesignLesson.ts:91) …
- **pressure** over 26 modules: units: `Pa` (46, e.g. breakthroughLesson.ts:391), `bar` (3, e.g. controlValveLesson.ts:258), `kPa` (1, e.g. dryingBalanceLesson.ts:208); symbols (29): `P` (19, e.g. breakthroughLesson.ts:391), `P_{2}` (3, e.g. compressionLesson.ts:145), `P_{1}` (3, e.g. compressionLesson.ts:147), `r_{i}` (3, e.g. compressionLesson.ts:409), `\Delta p` (3, e.g. filterPressCycleLesson.ts:102), `\Delta P` (3, e.g. fluidisedBedsLesson.ts:101), `r` (2, e.g. compressionLesson.ts:157), `p` (2, e.g. lavalNozzleLesson.ts:113) …
- **rate constant** over 3 modules: symbols (7): `k` (2, e.g. batchAdsorptionLesson.ts:447), `k_{a}` (1, e.g. adsorptionIsothermsLesson.ts:204), `k_{d}` (1, e.g. adsorptionIsothermsLesson.ts:205), `k_{L} a` (1, e.g. batchAdsorptionLesson.ts:323), `k_{i}` (1, e.g. batchAdsorptionLesson.ts:439), `k_{1}` (1, e.g. oneFluxManyUnitsLesson.ts:401), `k_{2}` (1, e.g. oneFluxManyUnitsLesson.ts:408)
- **temperature** over 25 modules: units: `K` (45, e.g. adsorbentSelectionLesson.ts:128), `degC` (1, e.g. psychroLesson.ts:329); symbols (23): `T` (20, e.g. adsorbentSelectionLesson.ts:128), `T_{1}` (4, e.g. compressionLesson.ts:146), `T_{\mathrm{in}}` (3, e.g. dryingBalanceLesson.ts:172), `T_{f}` (2, e.g. compressorChoiceLesson.ts:395), `a` (1, e.g. compressionLesson.ts:154), `T_{2s}` (1, e.g. compressorChoiceLesson.ts:234), `T_{e}` (1, e.g. dryingBalanceLesson.ts:111), `T_{S,\mathrm{in}}` (1, e.g. dryingBalanceLesson.ts:233) …
- **time** over 14 modules: units: `s` (25, e.g. adsorptionOperationLesson.ts:249), `h` (4, e.g. ufBenchLesson.ts:106), `s/m3` (1, e.g. filterPressCycleLesson.ts:110); symbols (14): `t` (14, e.g. adsorptionOperationLesson.ts:249), `t_{\mathrm{DF}}` (3, e.g. batchMembraneLesson.ts:432), `t_{\mathrm{res}}` (2, e.g. dryingLesson.ts:403), `t_{\mathrm{feed}}` (1, e.g. adsorptionOperationLesson.ts:293), `t_{50}` (1, e.g. breakthroughLesson.ts:97), `t_{u}` (1, e.g. breakthroughLesson.ts:362), `\tau` (1, e.g. dryingLesson.ts:292), `t_{\mathrm{load}}` (1, e.g. dryingLesson.ts:379) …
- **dynamic viscosity** over 7 modules: symbols (2): `\mu` (6, e.g. filterPressCycleLesson.ts:97), `\mu_{g}` (1, e.g. whyDidItNotDryLesson.ts:248)
- **volume** over 10 modules: units: `m3` (11, e.g. adsorptionOperationLesson.ts:68), `L` (8, e.g. adsorptionIsothermsLesson.ts:87), `m` (1, e.g. batchMembraneLesson.ts:390), `m/s` (1, e.g. membraneSeparationLesson.ts:178), `L/h*m2` (1, e.g. ufBenchLesson.ts:60); symbols (10): `V` (14, e.g. adsorptionIsothermsLesson.ts:87), `\mathrm{VCF}` (4, e.g. batchMembraneLesson.ts:219), `V_{0}` (2, e.g. batchMembraneLesson.ts:222), `J_{v}` (2, e.g. membraneSeparationLesson.ts:178), `V_{g}` (1, e.g. batchAdsorptionLesson.ts:432), `v` (1, e.g. batchMembraneLesson.ts:390), `x` (1, e.g. filterPressCycleLesson.ts:223), `\delta` (1, e.g. fluidisedBedsLesson.ts:254) …
- **volumetric flow** over 10 modules: units: `m3/s` (10, e.g. columnDesignLesson.ts:343), `m/s` (5, e.g. breakthroughLesson.ts:138), `cfm` (1, e.g. compressorChoiceLesson.ts:193), `m3/h` (1, e.g. controlValveLesson.ts:255); symbols (9): `Q` (6, e.g. compressorChoiceLesson.ts:193), `u` (4, e.g. breakthroughLesson.ts:138), `Q_{V}` (1, e.g. columnDesignLesson.ts:343), `q` (1, e.g. controlValveLesson.ts:255), `Q_{1}` (1, e.g. letdownLesson.ts:404), `Q_{2}` (1, e.g. letdownLesson.ts:406), `Q_{F}` (1, e.g. membraneSeparationLesson.ts:121), `Q_{P}` (1, e.g. membraneSeparationLesson.ts:122) …
- **work / power** over 6 modules: units: `W` (11, e.g. compressionLesson.ts:204), `J/mol` (1, e.g. compressionLesson.ts:201), `J/kg` (1, e.g. flowInALineLesson.ts:98); symbols (9): `W` (4, e.g. compressionLesson.ts:204), `\dot{W}` (2, e.g. letdownLesson.ts:617), `w` (1, e.g. compressionLesson.ts:201), `W_{\mathrm{gas}}` (1, e.g. compressionLesson.ts:250), `W_{\mathrm{shaft}}` (1, e.g. compressionLesson.ts:252), `W_{1}` (1, e.g. compressionLesson.ts:448), `W_{s,i}` (1, e.g. compressorChoiceLesson.ts:417), `w_{s}` (1, e.g. flowInALineLesson.ts:98) …

**The same wording of a meaning under different symbols (generic rule, 8; first 25).**

- "Molar flow of the feed.": `F` [columnDesignLesson.ts:88], `n_{F}` [membraneSeparationLesson.ts:123]
- "Mole fraction of component i in the feed.": `x_{i,F}` [hunterNashLesson.ts:88], `z_{i}` [columnDesignLesson.ts:199]
- "Mass of adsorbent.": `M` [batchAdsorptionLesson.ts:215], `m` [adsorptionOperationLesson.ts:65]
- "packed height of the bed": `L` [fluidisedBedsLesson.ts:102], `Z_{b}` [equilibriumOrRateBasedLesson.ts:265]
- "length of unused bed": `L_{UB}` [glassAdsorberLesson.ts:63], `\mathrm{LUB}` [lubScaleupLesson.ts:226]
- "the molar flow of the gas": `G` [oneFluxManyUnitsLesson.ts:546], `\dot{n}` [letdownLesson.ts:623]
- "liquid leaving stage m of the stripping section": `L` [ponchonLesson.ts:224], `x_{m}` [mccabeLesson.ts:184]
- "number of stages": `N` [batchAdsorptionLesson.ts:214], `n` [letdownLesson.ts:558]

**Sign conventions stated in a heat, duty, work or power gloss.**

- `Q` [adsorbentSelectionLesson.ts:226] (out): heat released per kg of gas passing
- `Q_{C}` [columnSystemLesson.ts:107] (out): Heat removed in the condenser, taken positive.
- `Q_{R}` [columnSystemLesson.ts:129] (into): Heat supplied in the reboiler.
- `w` [compressionLesson.ts:201] (into): The work actually delivered to the gas, per mole.
- `W_{\mathrm{gas}}` [compressionLesson.ts:250] (into): The power delivered to the gas by the section.
- `w_{s}` [flowInALineLesson.ts:98] (into): Shaft work done on the fluid between the two sections.
- `q` [gasLineLesson.ts:264] (into): Heat supplied by the wall per unit mass in isothermal flow.
- `Q_{C}` [ponchonLesson.ts:172] (out): heat removed in the condenser
- `Q_{R}` [ponchonLesson.ts:207] (into): heat added in the reboiler
- **CONFLICT**: heat or work is glossed as into the system (columnSystemLesson.ts:129) and as out of it (adsorbentSelectionLesson.ts:226) in this branch.

### 6.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| ideal gas | 11 | 7 | compressionLesson.ts:140: The specific entropy of the gas as the property package eva… |
| pure liquid | 1 | 1 | flashOperatingLineLesson.ts:143: reference fugacity of pure liquid i at T and P |
| reference state / datum | 16 | 9 | adsorbentSelectionLesson.ts:130: affinity at the reference temperature of the record |
| triple point / 0 C | 2 | 2 | merkelLesson.ts:201: Datum temperature of the enthalpy, 273.15 K. |


## 7. 6. Synthesis, design and economics of processes (`design-economics`)

Modules: calculatedToBoughtLesson, campaignPlanLesson, demandForecastLesson, economicsErrorsLesson, frontEndLoadingLesson, gmpLayoutLesson, ipStrategyLesson, materialsLesson, patentExpiryLesson, pinchLesson, plantCostLesson, plantLayoutLesson, plantRunLesson, routeScreeningLesson, sinesPtaLesson, siteProcessPriceLesson, utilitiesHeatLesson.

### 7.1 Symbols

478 distinct symbols; 86 appear in more than one module or with more than one meaning and are listed (the other 392 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | the outside area of a bundle (2); Heat-transfer area of an exchanger. (1); constant yearly payment of an annuity (interest plus p… (1); the sum of every line that is not itself a fraction of… (1); +2 more | m2 | calculatedToBought, pinch, plantCost, plantRun, utilitiesHeat |
| `A_{\mathrm{bought}}` | the installed area of the bundle that is bought (3); the flow area of the bought line (1) | m2 | calculatedToBought |
| `A_{\mathrm{calc}}` | the area of the smallest bundle that delivers the duty (1); the calculated area of the first section (1) | m2 | calculatedToBought |
| `B` | product in one lot, the unit that quality control rele… (2); product mass of one lot (1); the bill (1) | EUR, kg | campaignPlan, demandForecast, economicsErrors |
| `C` | annual after-tax cash flow (2); the point estimate of the cost (1); the capital cost, spent in equal parts at the end of e… (1) | EUR*M, M | economicsErrors, frontEndLoading, sinesPta |
| `C_{A}` | the point estimate of the cheaper option (1); Installed cost of one exchanger as a function of its a… (1) | M, currency | frontEndLoading, pinch |
| `C_{RM}` | cost of raw materials, from the mass balance times the… (1); raw-material bill of the year (1) | - | plantRun |
| `C_{\mathrm{BM}}` | the bare-module cost of the item (2) | EUR | materials, plantCost |
| `C_{j}` | cost of manufacture of operating year j (1); cash flow at the end of year j; the investment, negati… (1) | EUR*million | demandForecast, economicsErrors |
| `C_{p}` | the purchased cost of the item in carbon steel at ambi… (1); purchased cost at the cost date, in the target currency (1) | EUR | materials, plantCost |
| `D` | a shell inside diameter from the stock the case declar… (4); demand of the market for the product (1); direct costs of the plant (1); diameter published by the sizer (1); +4 more | EUR*million, m, yr | calculatedToBought, economicsErrors, materials, plantCost, plantLayout +3 |
| `E` | last operating year in which the licensed patent is in… (1); the joint efficiency of the welds (1 for a fully radio… (1); E-factor: waste per kg of product (1) | - | economicsErrors, materials, siteProcessPrice |
| `F` | the correction of the log-mean temperature difference … (2); fixed annual costs, depreciation excluded (2); fixed capital: the plant ready to operate (2); the part of the total cost that does not move with the… (1) | EUR*M/yr, EUR*million | calculatedToBought, economicsErrors, plantCost, plantRun, sinesPta |
| `G` | design production in mass (1); cumulative generic share at the end of a market year (… (1); the Gibbs energy of the mixture (1) | J | demandForecast, patentExpiry, routeScreening |
| `H` | hours the train needs in the year (1); operating hours of the year (1); the high-range fraction of the class (Class 4 lies bet… (2); the shell height (the engine's H = (L/D) D) (1); +2 more | h/yr, kW, m | campaignPlan, economicsErrors, frontEndLoading, materials, pinch +1 |
| `I` | fixed capital investment, paid at year 0 (4); cost index at the cost date (1); indirect costs (1) | EUR*million | economicsErrors, plantCost, plantRun |
| `K` | cost of manufacture of the year, depreciation excluded (2); Lang factor for the type of process: 3.10 solids, 3.63… (1); annual cash cost of manufacture, without depreciation (1); the equilibrium constant of the route's reaction (1) | - | economicsErrors, plantCost, routeScreening |
| `L` | the tube length, one of the stock lengths (2); project life (3); the low-range fraction of the class (negative; Class 4… (2); a length of shell, which cancels (1); +2 more | m, year | calculatedToBought, economicsErrors, frontEndLoading, materials, patentExpiry +1 |
| `M` | annual purchases of raw material (1); annual raw-material bill (1); imports (1) | - | economicsErrors, plantCost, plantRun |
| `M_{P}` | the molar mass of the product (4) | kg/kmol | routeScreening, siteProcessPrice |
| `M_{r}` | the molar mass of raw material r (1); the molar mass of reactant r (1) | kg/kmol | routeScreening |
| `N` | the number of tubes, a whole number (1); lots made in a year, a whole number (1); population of the market (1); quantity the plant can sell (1); +5 more | persons, yr | calculatedToBought, campaignPlan, demandForecast, economicsErrors, pinch +2 |
| `N_{j}` | packs the plant sells in operating year j (5) | - | demandForecast, patentExpiry |
| `P` | packs of the molecule consumed in a year (1); the probability of the event in brackets (1); the design pressure, gauge (the case's pressureDesign) (1); balance at start-up: draws plus capitalised interest (1); +4 more | EUR*million, Pa, bar, kt/yr | demandForecast, frontEndLoading, materials, plantCost, plantRun +2 |
| `P_{0}` | packs consumed in the base year (1); the originator's net ex-factory price per tablet befor… (2) | - | demandForecast, patentExpiry |
| `P_{k}` | the production in operating year k (2); price entering stage k from above (2) | kt | sinesPta, siteProcessPrice |
| `Q` | the heat duty (3); product demanded in a year (1); design production of the plant (5); Duty of the exchanger, in W when U is in W/(m² K). (1); +2 more | W, kW, kg/yr | calculatedToBought, campaignPlan, demandForecast, economicsErrors, patentExpiry +3 |
| `Q_{k}` | Duty of exchanger k, in W when U_k is in W/(m² K). (1); amount drawn at the end of construction year k: the de… (1) | EUR*million, W | pinch, plantCost |
| `R` | share of the variance of the history that the line exp… (1); revenue of a year at full production (2); The same flow with Q_H,min supplied at the top (the co… (1); Corrected cascade (section Problem table and heat casc… (1); +2 more | J/K*mol, kW, m | demandForecast, economicsErrors, pinch, plantLayout, routeScreening |
| `R_{j}` | revenue of operating year j (3); royalty paid in operating year j (1) | - | demandForecast, economicsErrors, patentExpiry, plantRun |
| `S` | sales of the year: the price times the quantity (1); annual sales (2); the allowable stress of the material at the design tem… (2); size of the item in the unit its correlation is writte… (1); +1 more | Pa, bar | economicsErrors, materials, plantCost, plantRun |
| `S_{i}` | sum of the spans of all the campaigns of product i (1); weighted score of site i, on the same 0 to 10 scale as… (1) | h | campaignPlan, siteProcessPrice |
| `S_{j}` | size factor of stage j: vessel volume per kilogram of … (1); net sales of operating year j (1) | m3/kg | campaignPlan, economicsErrors |
| `T` | interval at which lots enter the train (1); tax paid in the year (1); the metal's service temperature (1); Temperature on the streams' own scale; the ordinate of… (1); +4 more | K, h | campaignPlan, economicsErrors, materials, pinch, plantRun +2 |
| `T_{\mathrm{in}}` | Supply temperature: the process-side inlet of the unit… (1); The supply temperature of the utility: the key T_in of… (1) | K | pinch, utilitiesHeat |
| `T_{\mathrm{out}}` | Target temperature: the process-side outlet of the sam… (1); The return temperature of the utility: the key T_out o… (1) | K | pinch, utilitiesHeat |
| `T_{k} T_{k+1}` | The k-th distinct supply or target temperature of the … (1); The k-th interval boundary on the shifted scale and th… (1) | K | pinch |
| `U` | the {@overall-heat-transfer-coefficient/overall heat-t… (1); the overall heat-transfer coefficient of the bought bu… (1); {@overall-heat-transfer-coefficient/Overall heat-trans… (1); The {@overall-heat-transfer-coefficient/overall heat-t… (1) | W/K*m2, kW/K*m2 | calculatedToBought, pinch, utilitiesHeat |
| `V` | the catalyst volume of the converter (1); the part of the total cost that grows from zero to ful… (1) | m3 | frontEndLoading, plantRun |
| `V_{j}` | volume of the vessel of batch stage j (1); volume that the lot requires at stage j (all units in … (1) | m3 | campaignPlan |
| `W` | the working capital of the method adopted (2); working capital, invested at start-up and recovered at… (1); The work supplied to the compressor. (1) | EUR*million, kW | economicsErrors, plantCost, plantRun, utilitiesHeat |
| `X` | exports (1); the exchange rate (2) | US/EUR | plantRun, sinesPta |
| `\Delta H` | Heat flow rate exchanged over a temperature change ΔT. (1); the standard enthalpy of reaction (1) | J/mol, kW | pinch, routeScreening |
| `\Delta T_{\mathrm{lm}}` | the log-mean temperature difference of a counter-curre… (4) | K | calculatedToBought, pinch, utilitiesHeat |
| `\Delta T_{\mathrm{min}}` | Minimum approach between process streams, declared as … (1); The smallest temperature difference accepted between u… (1) | K | pinch, utilitiesHeat |
| `\alpha` | fraction of the fixed capital, method A (1); that fraction of the annual sales (1); declared half-angle of the downwind sector (halfAngle) (1) | deg | economicsErrors, plantCost, plantLayout |
| `\beta` | fraction of the annual sales, method B (1); that fraction of the fixed capital (1); true bearing from the release source's centre to the i… (1) | deg | economicsErrors, plantCost, plantLayout |
| `\dot{V}` | the volumetric flow, fixed by the process (1); the inlet gas flow of the converter as a volume at nor… (1) | m3/h, m3/s | calculatedToBought, frontEndLoading |
| `\dot{m}` | mass flow of the product stream, from the mass balance (1); The mass flow of the medium that carries the duty Q. (1) | kg/s | economicsErrors, utilitiesHeat |
| `\mathrm{CF}_{n}` | after-tax cash flow of the last year n, with working c… (1); after-tax cash flow of the last year from operation al… (1) | EUR*million | plantRun |
| `\mathrm{NPV}` | net present value at the discount rate (2); net present value at the price p (1); the net present value at the decision, before tax and … (1); the net present value of the previous section (1) | EUR*M, EUR*million | economicsErrors, plantRun, sinesPta |
| `\mathrm{PV}` | present value of the royalties, before the tax they sa… (1); present value of the revenues at the launch (year 0) (1) | EUR, EUR*million | economicsErrors, patentExpiry |
| `\nu_{r}` | the stoichiometric coefficient of raw material r (nega… (1); the stoichiometric coefficient of reactant r (1) | - | routeScreening |
| `\overline{F}` | cost-weighted mean bare-module factor, the sum of C_BM… (1); the same at base conditions, the sum of C_BM,0 over th… (1) | - | plantCost |
| `\pi` | the ratio of a circle's circumference to its diameter (2); the circle constant (1) | - | calculatedToBought, materials |
| `\rho` | the correlation between the two estimates' errors: 0 w… (1); the density of the air (1); the density from the material record (1); generic price divided by the originator's price before… (1) | kg/m3 | frontEndLoading, gmpLayout, materials, patentExpiry |
| `\sigma` | standard deviation of the scatter of one year about th… (1); spread of the three routes: the largest fixed capital … (1); salvage value recovered at the end, as a fraction of t… (1) | - | demandForecast, plantCost, plantRun |
| `\varphi` | capacity factor: an assumption, 1 when the forecast sh… (1); exchange rate from the currency of the correlation to … (1); The fraction of the Carnot COP the machine reaches. An… (1) | - | demandForecast, plantCost, utilitiesHeat |
| `\varphi_{\mathrm{fill}}` | the factor that would make the mean forecast fill the … (1); factor by which the share would have to be multiplied … (1) | - | demandForecast, economicsErrors |
| `a` | intercept of the fitted line (1); present value factor of L equal yearly payments at the… (1); contingency and fee multiplier on the bare-module cost… (1); net present value at a selling price of zero, the inte… (1) | EUR*million | demandForecast, economicsErrors, plantCost, plantRun |
| `b` | slope: the average yearly change (1); change of the NPV per unit of price; constant, because… (2); site factor on the base-condition sum: 0.50 by default… (1); the slope of the NPV in the spread (1) | - | demandForecast, economicsErrors, plantCost, plantRun, sinesPta |
| `c` | adherence: the fraction of days the dose is taken (1); the price, per its unit (1) | - | demandForecast, economicsErrors |
| `d` | the inside diameter of the bought line, from the engin… (1); annual depreciation, straight line: the investment ove… (1); depreciation charged in the year (1); years between the first generic entry and the launch o… (2); +1 more | US/t, m | calculatedToBought, economicsErrors, patentExpiry, sinesPta |
| `f` | depth factor of the sensitivity: 1 follows the curve, … (1); share of the plot that the footprints cover (1); factor applied to every charged quantity (1) | - | patentExpiry, plantLayout, siteProcessPrice |
| `g` | yearly growth of the treated population (1); a room grade (class of cleanliness and services) (1); the rank of the last gowning room passed since the flo… (1); drafting gap: the largest plan extent of the two neigh… (1); +1 more | m | demandForecast, economicsErrors, gmpLayout, plantLayout, plantRun |
| `i` | a product, in the order of the campaigns (1); discount rate (10); internal rate of return: the rate at which this cash f… (1) | - | campaignPlan, economicsErrors, patentExpiry, plantRun, sinesPta |
| `j` | index of a stage of the train (1); years after the base year, 0 for the base year itself (1); operating year, 1 for the first year the plant sells (1); operating year, 1 to the project life (3); +3 more | - | campaignPlan, demandForecast, economicsErrors, gmpLayout, patentExpiry +2 |
| `k` | the product whose campaign follows that of i (1); steepness of the curve (1); market year: years since the first generic entry, 1 fo… (1); Index of a temperature interval. (1); +3 more | - | campaignPlan, demandForecast, patentExpiry, pinch, plantRun +1 |
| `m` | the margin the case declares, as a fraction of the duty (1); treatment share: the fraction of the treated patients … (1); the mass of the cylindrical shell, without heads (the … (1); The margin: the distance of the supply temperature fro… (1) | K, kg | calculatedToBought, demandForecast, materials, utilitiesHeat |
| `m_{P}` | the mass of product formed (2) | kg | routeScreening, siteProcessPrice |
| `n` | a trial number of tubes, a whole number from 1 upwards (1); lots in the campaign (1); number of years in the history (1); local size exponent of the cost: the percentage rise o… (1); +3 more | year | calculatedToBought, campaignPlan, demandForecast, plantCost, plantLayout +1 |
| `p` | prevalence of the condition: the fraction of the popul… (1); price of the product (1); price per pack (1); price at which the NPV is zero, every other input held (2); +6 more | Pa | demandForecast, economicsErrors, patentExpiry, plantRun, utilitiesHeat |
| `p_{j}` | the pressure of space j above outside (outside itself … (1); the pressure of the space the contained room opens on (1); net ex-factory price per tablet in operating year j (2) | Pa | gmpLayout, patentExpiry |
| `p_{k}` | the price of raw material k at which GM is zero, the o… (1); the price of raw material k set in the table (1) | /kg | routeScreening |
| `q` | fraction of patients under drug treatment (1); the quantity, as measured, in its own unit (1); the heat released per kilogram of product (kJ/mol over… (1); The heat a kilogram of the medium delivers between sup… (1) | J/kg, MJ/kg | demandForecast, economicsErrors, routeScreening, utilitiesHeat |
| `r` | lots in the last campaign when N is not a multiple of … (1); royalty rate on net sales, from the licence held (1); the cleanliness rank the engine gives a grade: the hig… (1); the uniform corrosion rate in the service (1); +2 more | m/yr | campaignPlan, economicsErrors, gmpLayout, materials, plantCost +1 |
| `s` | the step between rungs of the assumed ladder (1); standard error of the regression: the square root of S… (1); share of that demand the plant can win (1); the clear distance between the two room volumes (zero … (1); +5 more | US/t, kW, m, to | calculatedToBought, demandForecast, economicsErrors, gmpLayout, plantLayout +3 |
| `s_{\mathrm{min}}` | the distance the table declares, measured edge to edge (1); distance the case declares between the two kinds (1) | m | plantLayout |
| `s_{ij}` | declared separation between the kinds of items i and j (1); score given to site i on criterion j (1) | m, to | plantLayout, siteProcessPrice |
| `t` | calendar year (1); tax rate on taxable income (4); the shell wall thickness (2); time since the first generic entry, within market year… (1); +1 more | m | demandForecast, economicsErrors, materials, patentExpiry, plantCost +1 |
| `u` | the fraction by which the overall coefficient may fall… (1); defined daily doses taken per patient per day when the… (1); The reduced distance below the critical temperature. (1) | - | calculatedToBought, demandForecast, utilitiesHeat |
| `u_{j}` | utilisation of stage j: its share of the limiting cycle (1); the rampUp entry of operating year j: the fraction of … (2) | - | campaignPlan, demandForecast, patentExpiry |
| `v` | the velocity in the bought line, from the engine's lin… (1); variable cost per pack (1); the velocity of the air in the crack (1) | m/s | calculatedToBought, economicsErrors, gmpLayout |
| `w` | the share as a fraction of its ceiling, S over S_max (1); the newcomer's share of the generic volume, a curve of… (1); loaded wage per hour paid (1); The work per unit of cold of a machine that reaches th… (1) | - | demandForecast, patentExpiry, plantRun, utilitiesHeat |
| `w_{j}` | extent of item j along x (1); weight of criterion j: its relative importance, on any… (1) | m | plantLayout, siteProcessPrice |
| `x` | the quantity as written in the series (1); plan x of the item placed east of the reference (1); operating break-even: the fraction of the design produ… (1); the weight of criterion j at which sites a and b have … (1); +1 more | m | demandForecast, plantLayout, plantRun, siteProcessPrice |

### 7.2 Conflicts

**Same symbol, different meanings, in two or more modules (70).**

- `p`: prevalence of the condition: the fraction of the population… [demandForecastLesson.ts:140] | price of the product [economicsErrorsLesson.ts:67] | price per pack [economicsErrorsLesson.ts:86] | price at which the NPV is zero, every other input held [economicsErrorsLesson.ts:98]
- `s`: the step between rungs of the assumed ladder [calculatedToBoughtLesson.ts:193] | standard error of the regression: the square root of SSE ov… [demandForecastLesson.ts:102] | share of that demand the plant can win [economicsErrorsLesson.ts:63] | the clear distance between the two room volumes (zero when … [gmpLayoutLesson.ts:411]
- `N`: the number of tubes, a whole number [calculatedToBoughtLesson.ts:77] | lots made in a year, a whole number [campaignPlanLesson.ts:80] | population of the market [demandForecastLesson.ts:139] | quantity the plant can sell [economicsErrorsLesson.ts:60]
- `D`: a shell inside diameter from the stock the case declares [calculatedToBoughtLesson.ts:65] | demand of the market for the product [economicsErrorsLesson.ts:62] | direct costs of the plant [plantCostLesson.ts:191] | diameter published by the sizer [plantLayoutLesson.ts:140]
- `P`: packs of the molecule consumed in a year [demandForecastLesson.ts:138] | the probability of the event in brackets [frontEndLoadingLesson.ts:169] | the design pressure, gauge (the case's pressureDesign) [materialsLesson.ts:310] | balance at start-up: draws plus capitalised interest [plantCostLesson.ts:245]
- `T`: interval at which lots enter the train [campaignPlanLesson.ts:124] | tax paid in the year [economicsErrorsLesson.ts:119] | the metal's service temperature [materialsLesson.ts:247] | Temperature on the streams' own scale; the ordinate of the … [pinchLesson.ts:127]
- `j`: index of a stage of the train [campaignPlanLesson.ts:79] | years after the base year, 0 for the base year itself [demandForecastLesson.ts:149] | operating year, 1 for the first year the plant sells [demandForecastLesson.ts:175] | operating year, 1 to the project life [economicsErrorsLesson.ts:145]
- `k`: the product whose campaign follows that of i [campaignPlanLesson.ts:246] | steepness of the curve [demandForecastLesson.ts:177] | market year: years since the first generic entry, 1 for the… [patentExpiryLesson.ts:113] | Index of a temperature interval. [pinchLesson.ts:213]
- `n`: a trial number of tubes, a whole number from 1 upwards [calculatedToBoughtLesson.ts:64] | lots in the campaign [campaignPlanLesson.ts:178] | number of years in the history [demandForecastLesson.ts:103] | local size exponent of the cost: the percentage rise of cos… [plantCostLesson.ts:91]
- `Q`: the heat duty [calculatedToBoughtLesson.ts:68] | product demanded in a year [campaignPlanLesson.ts:81] | design production of the plant [demandForecastLesson.ts:207] | Duty of the exchanger, in W when U is in W/(m² K). [pinchLesson.ts:248]
- `H`: hours the train needs in the year [campaignPlanLesson.ts:183] | operating hours of the year [economicsErrorsLesson.ts:68] | the high-range fraction of the class (Class 4 lies between … [frontEndLoadingLesson.ts:94] | the shell height (the engine's H = (L/D) D) [materialsLesson.ts:464]
- `L`: the tube length, one of the stock lengths [calculatedToBoughtLesson.ts:76] | project life [economicsErrorsLesson.ts:96] | the low-range fraction of the class (negative; Class 4 lies… [frontEndLoadingLesson.ts:92] | a length of shell, which cancels [materialsLesson.ts:317]
- `r`: lots in the last campaign when N is not a multiple of n_c [campaignPlanLesson.ts:180] | royalty rate on net sales, from the licence held [economicsErrorsLesson.ts:143] | the cleanliness rank the engine gives a grade: the higher, … [gmpLayoutLesson.ts:146] | the uniform corrosion rate in the service [materialsLesson.ts:307]
- `A`: the outside area of a bundle [calculatedToBoughtLesson.ts:66] | Heat-transfer area of an exchanger. [pinchLesson.ts:247] | constant yearly payment of an annuity (interest plus princi… [plantCostLesson.ts:244] | the sum of every line that is not itself a fraction of T [plantRunLesson.ts:60]
- `R`: share of the variance of the history that the line explains [demandForecastLesson.ts:98] | revenue of a year at full production [demandForecastLesson.ts:238] | The same flow with Q_H,min supplied at the top (the column … [pinchLesson.ts:329] | Corrected cascade (section Problem table and heat cascade). [pinchLesson.ts:401]
- `t`: calendar year [demandForecastLesson.ts:92] | tax rate on taxable income [economicsErrorsLesson.ts:91] | the shell wall thickness [materialsLesson.ts:309] | time since the first generic entry, within market years k -… [patentExpiryLesson.ts:120]
- `g`: yearly growth of the treated population [demandForecastLesson.ts:148] | a room grade (class of cleanliness and services) [economicsErrorsLesson.ts:231] | the rank of the last gowning room passed since the flow las… [gmpLayoutLesson.ts:297] | drafting gap: the largest plan extent of the two neighbours [plantLayoutLesson.ts:271]
- `S`: sales of the year: the price times the quantity [economicsErrorsLesson.ts:121] | annual sales [economicsErrorsLesson.ts:169] | the allowable stress of the material at the design temperat… [materialsLesson.ts:312] | size of the item in the unit its correlation is written in … [plantCostLesson.ts:89]
- `d`: the inside diameter of the bought line, from the engine's l… [calculatedToBoughtLesson.ts:165] | annual depreciation, straight line: the investment over the… [economicsErrorsLesson.ts:90] | depreciation charged in the year [economicsErrorsLesson.ts:123] | years between the first generic entry and the launch of the… [patentExpiryLesson.ts:121]
- `x`: the quantity as written in the series [demandForecastLesson.ts:71] | plan x of the item placed east of the reference [plantLayoutLesson.ts:172] | operating break-even: the fraction of the design production… [plantRunLesson.ts:175] | the weight of criterion j at which sites a and b have the s… [siteProcessPriceLesson.ts:91]
- `F`: the correction of the log-mean temperature difference for t… [calculatedToBoughtLesson.ts:70] | fixed annual costs, depreciation excluded [economicsErrorsLesson.ts:89] | fixed capital: the plant ready to operate [plantCostLesson.ts:66] | the part of the total cost that does not move with the quan… [plantRunLesson.ts:176]
- `b`: slope: the average yearly change [demandForecastLesson.ts:94] | change of the NPV per unit of price; constant, because the … [economicsErrorsLesson.ts:99] | site factor on the base-condition sum: 0.50 by default in t… [plantCostLesson.ts:146] | the slope of the NPV in the spread [sinesPtaLesson.ts:283]
- `\rho`: the correlation between the two estimates' errors: 0 when i… [frontEndLoadingLesson.ts:167] | the density of the air [gmpLayoutLesson.ts:230] | the density from the material record [materialsLesson.ts:462] | generic price divided by the originator's price before loss… [patentExpiryLesson.ts:96]
- `a`: intercept of the fitted line [demandForecastLesson.ts:93] | present value factor of L equal yearly payments at the disc… [economicsErrorsLesson.ts:94] | contingency and fee multiplier on the bare-module cost: 1.1… [plantCostLesson.ts:144] | net present value at a selling price of zero, the intercept… [plantRunLesson.ts:174]
- `m`: the margin the case declares, as a fraction of the duty [calculatedToBoughtLesson.ts:73] | treatment share: the fraction of the treated patients on th… [demandForecastLesson.ts:142] | the mass of the cylindrical shell, without heads (the engin… [materialsLesson.ts:460] | The margin: the distance of the supply temperature from the… [utilitiesHeatLesson.ts:124]
- `q`: fraction of patients under drug treatment [demandForecastLesson.ts:141] | the quantity, as measured, in its own unit [economicsErrorsLesson.ts:214] | the heat released per kilogram of product (kJ/mol over kg/k… [routeScreeningLesson.ts:219] | The heat a kilogram of the medium delivers between supply a… [utilitiesHeatLesson.ts:197]
- `w`: the share as a fraction of its ceiling, S over S_max [demandForecastLesson.ts:179] | the newcomer's share of the generic volume, a curve of the … [patentExpiryLesson.ts:117] | loaded wage per hour paid [plantRunLesson.ts:93] | The work per unit of cold of a machine that reaches the fra… [utilitiesHeatLesson.ts:245]
- `K`: cost of manufacture of the year, depreciation excluded [economicsErrorsLesson.ts:122] | Lang factor for the type of process: 3.10 solids, 3.63 soli… [plantCostLesson.ts:162] | annual cash cost of manufacture, without depreciation [plantCostLesson.ts:216] | the equilibrium constant of the route's reaction [routeScreeningLesson.ts:178]
- `U`: the {@overall-heat-transfer-coefficient/overall heat-transf… [calculatedToBoughtLesson.ts:69] | the overall heat-transfer coefficient of the bought bundle [calculatedToBoughtLesson.ts:134] | {@overall-heat-transfer-coefficient/Overall heat-transfer c… [pinchLesson.ts:249] | The {@overall-heat-transfer-coefficient/overall heat-transf… [utilitiesHeatLesson.ts:325]
- `\mathrm{NPV}`: net present value at the discount rate [economicsErrorsLesson.ts:92] | net present value at the price p [plantRunLesson.ts:182] | the net present value at the decision, before tax and witho… [sinesPtaLesson.ts:219] | the net present value of the previous section [sinesPtaLesson.ts:281]
- `i`: a product, in the order of the campaigns [campaignPlanLesson.ts:245] | discount rate [economicsErrorsLesson.ts:95] | internal rate of return: the rate at which this cash flow h… [economicsErrorsLesson.ts:201]
- `W`: the working capital of the method adopted [economicsErrorsLesson.ts:176] | working capital, invested at start-up and recovered at the … [plantRunLesson.ts:149] | The work supplied to the compressor. [utilitiesHeatLesson.ts:301]
- `B`: product in one lot, the unit that quality control releases [campaignPlanLesson.ts:82] | product mass of one lot [demandForecastLesson.ts:240] | the bill [economicsErrorsLesson.ts:213]
- `C`: annual after-tax cash flow [economicsErrorsLesson.ts:85] | the point estimate of the cost [frontEndLoadingLesson.ts:91] | the capital cost, spent in equal parts at the end of each c… [sinesPtaLesson.ts:222]
- `E`: last operating year in which the licensed patent is in forc… [economicsErrorsLesson.ts:146] | the joint efficiency of the welds (1 for a fully radiograph… [materialsLesson.ts:315] | E-factor: waste per kg of product [siteProcessPriceLesson.ts:143]
- `G`: design production in mass [demandForecastLesson.ts:234] | cumulative generic share at the end of a market year (the c… [patentExpiryLesson.ts:112] | the Gibbs energy of the mixture [routeScreeningLesson.ts:254]
- `I`: fixed capital investment, paid at year 0 [economicsErrorsLesson.ts:93] | cost index at the cost date [plantCostLesson.ts:118] | indirect costs [plantCostLesson.ts:194]
- `M`: annual purchases of raw material [economicsErrorsLesson.ts:171] | annual raw-material bill [plantCostLesson.ts:214] | imports [plantRunLesson.ts:233]
- `\alpha`: fraction of the fixed capital, method A [economicsErrorsLesson.ts:166] | that fraction of the annual sales [plantCostLesson.ts:222] | declared half-angle of the downwind sector (halfAngle) [plantLayoutLesson.ts:315]
- `\beta`: fraction of the annual sales, method B [economicsErrorsLesson.ts:167] | that fraction of the fixed capital [plantCostLesson.ts:224] | true bearing from the release source's centre to the igniti… [plantLayoutLesson.ts:307]
- … 30 more not listed (the 40 with most meanings and modules are shown).

**One quantity, several symbols or several units (curated quantities).**

- **cost** over 8 modules: units: `EUR` (9, e.g. economicsErrorsLesson.ts:230), `day` (3, e.g. economicsErrorsLesson.ts:174), `EUR*million` (2, e.g. plantCostLesson.ts:192), `M` (1, e.g. frontEndLoadingLesson.ts:91), `currency/year` (1, e.g. pinchLesson.ts:278), `currency` (1, e.g. pinchLesson.ts:288); symbols (43): `K` (3, e.g. economicsErrorsLesson.ts:122), `C` (2, e.g. frontEndLoadingLesson.ts:91), `C_{\mathrm{BM}}` (2, e.g. materialsLesson.ts:383), `C_{p}` (2, e.g. materialsLesson.ts:384), `C_{\mathrm{BM},k}` (2, e.g. plantCostLesson.ts:138), `C_{OL}` (2, e.g. plantRunLesson.ts:65), `C_{j}` (1, e.g. demandForecastLesson.ts:241), `C_{\mathrm{fix}}` (1, e.g. demandForecastLesson.ts:242) …
- **density** over 3 modules: symbols (2): `\rho` (2, e.g. gmpLayoutLesson.ts:230), `\rho_{j}` (1, e.g. campaignPlanLesson.ts:86)
- **heat / duty** over 4 modules: units: `kW` (9, e.g. pinchLesson.ts:174), `W` (5, e.g. calculatedToBoughtLesson.ts:68), `MJ/kg` (1, e.g. routeScreeningLesson.ts:219), `J/kg` (1, e.g. utilitiesHeatLesson.ts:197); symbols (11): `Q` (5, e.g. calculatedToBoughtLesson.ts:68), `q` (2, e.g. routeScreeningLesson.ts:219), `Q_{\mathrm{delivered}}` (1, e.g. calculatedToBoughtLesson.ts:132), `\Delta H` (1, e.g. pinchLesson.ts:211), `Q_{k}` (1, e.g. pinchLesson.ts:293), `\Delta H_{k} \Delta H_{j}` (1, e.g. pinchLesson.ts:325), `R_{k}` (1, e.g. pinchLesson.ts:327), `Q_{\mathrm{hot}}` (1, e.g. pinchLesson.ts:467) …
- **heat-transfer coefficient** over 3 modules: units: `W/K*m2` (4, e.g. calculatedToBoughtLesson.ts:69), `kW/K*m2` (1, e.g. utilitiesHeatLesson.ts:325); symbols (2): `U` (4, e.g. calculatedToBoughtLesson.ts:69), `U_{k}` (1, e.g. pinchLesson.ts:294)
- **mass flow** over 3 modules: units: `kg/K*kJ*kg*s` (1, e.g. pinchLesson.ts:179), `kg/s` (1, e.g. utilitiesHeatLesson.ts:200), `kW/K` (1, e.g. utilitiesHeatLesson.ts:331); symbols (3): `\dot{m}` (2, e.g. economicsErrorsLesson.ts:66), `\dot{m} c_{p}` (1, e.g. pinchLesson.ts:179), `\mathrm{CP}_{\mathrm{min}}` (1, e.g. utilitiesHeatLesson.ts:331)
- **molar mass** over 2 modules: symbols (2): `M_{P}` (4, e.g. routeScreeningLesson.ts:119), `M_{r}` (2, e.g. routeScreeningLesson.ts:117)
- **pressure** over 3 modules: symbols (7): `p_{j}` (2, e.g. gmpLayoutLesson.ts:273), `p_{\mathrm{ref}(i)}` (1, e.g. gmpLayoutLesson.ts:218), `p_{\mathrm{clean}}` (1, e.g. gmpLayoutLesson.ts:222), `p_{\mathrm{less}}` (1, e.g. gmpLayoutLesson.ts:224), `\Delta p` (1, e.g. gmpLayoutLesson.ts:228), `F_{P}` (1, e.g. materialsLesson.ts:388), `F_{\mathrm P}` (1, e.g. plantCostLesson.ts:142)
- **temperature** over 2 modules: symbols (15): `T` (1, e.g. pinchLesson.ts:127), `\Delta T` (1, e.g. pinchLesson.ts:212), `T_{\mathrm{cold}}` (1, e.g. pinchLesson.ts:245), `T_{\mathrm{pinch,hot}}` (1, e.g. pinchLesson.ts:397), `T_{\mathrm{pinch,cold}}` (1, e.g. pinchLesson.ts:399), `T_{0}` (1, e.g. utilitiesHeatLesson.ts:143), `T_{\mathrm{evap}}` (1, e.g. utilitiesHeatLesson.ts:243), `T_{\mathrm{cond}}` (1, e.g. utilitiesHeatLesson.ts:244) …
- **time** over 3 modules: symbols (3): `\mathrm{span} n` (1, e.g. campaignPlanLesson.ts:177), `t_{\mathrm{PCT}}` (1, e.g. ipStrategyLesson.ts:195), `t` (1, e.g. patentExpiryLesson.ts:120)
- **volume** over 4 modules: units: `m3` (3, e.g. campaignPlanLesson.ts:84), `kt/yr` (1, e.g. sinesPtaLesson.ts:177); symbols (6): `V_{j}` (2, e.g. campaignPlanLesson.ts:84), `V_{0}` (2, e.g. patentExpiryLesson.ts:74), `V_{j,\mathrm{unit}}` (1, e.g. campaignPlanLesson.ts:143), `y_{k}` (1, e.g. demandForecastLesson.ts:107), `y_{0}` (1, e.g. demandForecastLesson.ts:109), `Q_{\mathrm{c}}` (1, e.g. sinesPtaLesson.ts:177)
- **work / power** over 3 modules: units: `kW` (2, e.g. calculatedToBoughtLesson.ts:191), `hour` (1, e.g. siteProcessPriceLesson.ts:170); symbols (4): `P_{\mathrm{shaft}}` (1, e.g. calculatedToBoughtLesson.ts:191), `t_{W}` (1, e.g. siteProcessPriceLesson.ts:170), `w` (1, e.g. utilitiesHeatLesson.ts:245), `W` (1, e.g. utilitiesHeatLesson.ts:301)

**The same wording of a meaning under different symbols (generic rule, 2; first 25).**

- "days of sales that customers still owe": `\delta_{r}` [economicsErrorsLesson.ts:173], `d_{\mathrm{s}}` [plantCostLesson.ts:217]
- "project life": `L` [economicsErrorsLesson.ts:96], `n` [plantRunLesson.ts:147]

**Sign conventions stated in a heat, duty, work or power gloss.**

- `\Delta H_{k} \Delta H_{j}` [pinchLesson.ts:325] (both/unclear): Net heat flow rate of interval k (or j): positive for a surplus of heat, negative for a deficit.
- `R_{k}` [pinchLesson.ts:327] (into): Heat flow leaving interval k downwards when no utility is supplied (the column cascade of the table).
- `q` [routeScreeningLesson.ts:219] (out): the heat released per kilogram of product (kJ/mol over kg/kmol gives MJ/kg)
- `Q_{\mathrm{del}}` [utilitiesHeatLesson.ts:300] (into): The heat delivered at the condenser.
- `W` [utilitiesHeatLesson.ts:301] (into): The work supplied to the compressor.
- **CONFLICT**: heat or work is glossed as into the system (pinchLesson.ts:327) and as out of it (routeScreeningLesson.ts:219) in this branch.

### 7.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| 25 C / 298.15 K | 2 | 1 | routeScreeningLesson.ts:192: the standard enthalpy of reaction at 298.15 K |
| 1 bar / 1 atm / 101 325 Pa | 6 | 3 | frontEndLoadingLesson.ts:193: the inlet gas flow of the converter as a volume at normal c… |
| ideal gas | 3 | 2 | frontEndLoadingLesson.ts:193: the inlet gas flow of the converter as a volume at normal c… |
| reference state / datum | 2 | 1 | routeScreeningLesson.ts:182: the standard molar {@gibbs-energy/Gibbs energy} of species … |
| elements / formation | 1 | 1 | routeScreeningLesson.ts:218: the molar enthalpy of species i, enthalpy of formation incl… |
| triple point / 0 C | 1 | 1 | frontEndLoadingLesson.ts:193: the inlet gas flow of the converter as a volume at normal c… |


## 8. 7. Dynamics, instrumentation and control (`control`)

Modules: bodeLesson, columnControlLesson, dataReconciliationLesson, faultDiagnosisLesson, loopPlacementLesson, operatorPanelsLesson.

### 8.1 Symbols

185 distinct symbols; 24 appear in more than one module or with more than one meaning and are listed (the other 161 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | the amplitude of the input swing, in the input's own u… (1); the balances, written as a matrix (the balance constra… (1); the incidence matrix, one row per node balance and one… (2); cross-section of the tank (1); +1 more | m2 | bode, dataReconciliation, faultDiagnosis |
| `L` | the open-loop response: controller, process and every … (1); The reflux: liquid returned from the drum to the top o… (1); the Lagrangian (1) | kmol/s | bode, columnControl, dataReconciliation |
| `N` | the total molar inventory of the tank, declared by the… (1); the number of redundant meters tested (1) | kmol | bode, dataReconciliation |
| `Q` | heat duty, taken here from the cold stream (1); the pump flow (1) | kW, m3/h | faultDiagnosis |
| `T` | A stage temperature, T(n): the converged temperature o… (1); the room's temperature (1) | C, K | columnControl, faultDiagnosis |
| `V` | The boilup: vapour generated by the reboiler, manipula… (1); the covariance of the adjustments (1); volume of the water tank (1); the diagonal matrix of the variances of the meters (1) | L, kmol/s, t/h | columnControl, dataReconciliation, faultDiagnosis |
| `\Delta T` | The temperature response of a stage: the difference be… (1); how much the unit warms the air at its sensor (1); the change in the reactor temperature (1) | K | columnControl, faultDiagnosis, loopPlacement |
| `\Sigma_{jj}` | the posterior variance of stream j, the engine's sigma… (1); the posterior variance of the estimate of stream j (se… (1); the variance of yesterday's posterior for flow j (the … (1) | t/h | dataReconciliation |
| `\alpha` | the probability of a false alarm the test accepts (1); the accepted chance of a false alarm, here 5 % (1) | - | dataReconciliation, faultDiagnosis |
| `\hat{x}` | the reconciled flows (2); the reconciled flow of stream j: the centre of its pos… (2); the unmeasured flows read back from the balances (1) | t/h | dataReconciliation |
| `\lambda` | the vector of Lagrange multipliers, one per balance (1); \(\lambda_{11}\), which also equals \(\lambda_{22}\) (1) | h/t | dataReconciliation, loopPlacement |
| `\sigma` | the meter's standard uncertainty for that flow (1); its standard deviation (1) | t/h | dataReconciliation |
| `\varphi` | the phase of the output relative to the input; negativ… (1); the room's relative humidity, as a fraction (1) | - | bode, faultDiagnosis |
| `h` | the level read by the level transmitter (1); the liquid level (1); a small change of the level (1) | m | faultDiagnosis, loopPlacement |
| `k` | the index of a node balance (1); the index running over the hypotheses (1) | - | dataReconciliation |
| `m` | the vector of the meters' readings (2); the pseudo-measurement the reconciliation then uses (1); the number of independent balances: the degrees of fre… (1); the index of an alarm onset counted in the window (1) | t/h | dataReconciliation, faultDiagnosis, operatorPanels |
| `n` | The stage index, counted down the column. The candidat… (1); The stage the criterion selects: the tray that carries… (1); the number of meters (1) | a*dimensionless*number*stage, number*stage | columnControl, dataReconciliation |
| `p` | a probability density: p(x) the prior, p(m / x) the li… (2); the probability density of the readings under a hypoth… (1); the probability that a single point falls outside the … (1) | - | dataReconciliation, faultDiagnosis |
| `r` | the vector of balance residuals at the readings (2); the balance residual: zero when the meters and the lev… (1) | m3/h, t/h | dataReconciliation, faultDiagnosis |
| `s` | the Laplace variable; a lag is 1/(τs + 1) (1); the width (standard deviation) of that prior (1) | t/h | bode, dataReconciliation |
| `t` | time (5); a small interval of the integration variable (1) | h, s | bode, faultDiagnosis, loopPlacement |
| `t_{j}` | the excluded meter's test: its reading against what th… (1); the j-th alarm onset in time order, the start of one a… (1) | - | dataReconciliation, operatorPanels |
| `u` | the input signal, the manipulated variable of the expe… (1); The manipulated variable whose step the sensitivity cr… (1); the controller output, clamped to its declared minimum… (1) | - | bode, columnControl, loopPlacement |
| `y` | the output signal, the measured response (here the out… (1); the measured variable (1) | - | bode, loopPlacement |

### 8.2 Conflicts

**Same symbol, different meanings, in two or more modules (19).**

- `A`: the amplitude of the input swing, in the input's own units … [bodeLesson.ts:92] | the balances, written as a matrix (the balance constraints)… [dataReconciliationLesson.ts:87] | the incidence matrix, one row per node balance and one colu… [dataReconciliationLesson.ts:144] | cross-section of the tank [faultDiagnosisLesson.ts:137]
- `V`: The boilup: vapour generated by the reboiler, manipulated t… [columnControlLesson.ts:83] | the covariance of the adjustments [dataReconciliationLesson.ts:413] | volume of the water tank [faultDiagnosisLesson.ts:86] | the diagonal matrix of the variances of the meters [faultDiagnosisLesson.ts:207]
- `m`: the vector of the meters' readings [dataReconciliationLesson.ts:86] | the pseudo-measurement the reconciliation then uses [dataReconciliationLesson.ts:567] | the number of independent balances: the degrees of freedom [faultDiagnosisLesson.ts:213] | the index of an alarm onset counted in the window [operatorPanelsLesson.ts:182]
- `L`: the open-loop response: controller, process and every other… [bodeLesson.ts:311] | The reflux: liquid returned from the drum to the top of the… [columnControlLesson.ts:79] | the Lagrangian [dataReconciliationLesson.ts:304]
- `\Delta T`: The temperature response of a stage: the difference between… [columnControlLesson.ts:209] | how much the unit warms the air at its sensor [faultDiagnosisLesson.ts:104] | the change in the reactor temperature [loopPlacementLesson.ts:171]
- `u`: the input signal, the manipulated variable of the experimen… [bodeLesson.ts:89] | The manipulated variable whose step the sensitivity criteri… [columnControlLesson.ts:215] | the controller output, clamped to its declared minimum and … [loopPlacementLesson.ts:240]
- `h`: the level read by the level transmitter [faultDiagnosisLesson.ts:138] | the liquid level [loopPlacementLesson.ts:127] | a small change of the level [loopPlacementLesson.ts:129]
- `n`: The stage index, counted down the column. The candidates ar… [columnControlLesson.ts:195] | The stage the criterion selects: the tray that carries the … [columnControlLesson.ts:199] | the number of meters [dataReconciliationLesson.ts:178]
- `p`: a probability density: p(x) the prior, p(m / x) the likelih… [dataReconciliationLesson.ts:84] | the probability density of the readings under a hypothesis,… [dataReconciliationLesson.ts:496] | the probability that a single point falls outside the limits [faultDiagnosisLesson.ts:242]
- `t`: time [bodeLesson.ts:91] | a small interval of the integration variable [loopPlacementLesson.ts:249]
- `N`: the total molar inventory of the tank, declared by the case… [bodeLesson.ts:170] | the number of redundant meters tested [dataReconciliationLesson.ts:419]
- `T`: A stage temperature, T(n): the converged temperature on sta… [columnControlLesson.ts:205] | the room's temperature [faultDiagnosisLesson.ts:103]
- `\alpha`: the probability of a false alarm the test accepts [dataReconciliationLesson.ts:386] | the accepted chance of a false alarm, here 5 % [faultDiagnosisLesson.ts:212]
- `\lambda`: the vector of Lagrange multipliers, one per balance [dataReconciliationLesson.ts:305] | \(\lambda_{11}\), which also equals \(\lambda_{22}\) [loopPlacementLesson.ts:212]
- `\varphi`: the phase of the output relative to the input; negative for… [bodeLesson.ts:97] | the room's relative humidity, as a fraction [faultDiagnosisLesson.ts:101]
- `r`: the vector of balance residuals at the readings [dataReconciliationLesson.ts:171] | the balance residual: zero when the meters and the level ag… [faultDiagnosisLesson.ts:135]
- `s`: the Laplace variable; a lag is 1/(τs + 1) [bodeLesson.ts:175] | the width (standard deviation) of that prior [dataReconciliationLesson.ts:563]
- `t_{j}`: the excluded meter's test: its reading against what the res… [dataReconciliationLesson.ts:460] | the j-th alarm onset in time order, the start of one alarm … [operatorPanelsLesson.ts:179]
- `y`: the output signal, the measured response (here the outlet t… [bodeLesson.ts:90] | the measured variable [loopPlacementLesson.ts:246]

**One quantity, several symbols or several units (curated quantities).**

- **mole fraction** over 2 modules: symbols (3): `x x_{\mathrm{in}}` (1, e.g. bodeLesson.ts:172), `\Delta x` (1, e.g. loopPlacementLesson.ts:172), `y_{2}` (1, e.g. loopPlacementLesson.ts:205)
- **temperature** over 2 modules: symbols (2): `\Delta T` (1, e.g. columnControlLesson.ts:209), `\Delta T_{1} \Delta T_{2}` (1, e.g. faultDiagnosisLesson.ts:152)
- **time** over 2 modules: units: `s` (2, e.g. bodeLesson.ts:91), `h` (2, e.g. faultDiagnosisLesson.ts:84); symbols (3): `t` (2, e.g. bodeLesson.ts:91), `\tau` (1, e.g. bodeLesson.ts:173), `t_{\mathrm{period}}` (1, e.g. faultDiagnosisLesson.ts:84)

**The same wording of a meaning under different symbols (generic rule, 1; first 25).**

- "the degrees of freedom: the number of independent balances": `\nu` [dataReconciliationLesson.ts:385], `m` [faultDiagnosisLesson.ts:213]

**Sign conventions stated in a heat, duty, work or power gloss.**

- none stated in a `means` text

### 8.3 Reference states named in `means` texts

none named.


## 9. 8. Process safety (`safety`)

Modules: bundLesson, overpressureLesson, poolFireLesson, processSafetyLesson, stackDispersionLesson.

### 9.1 Symbols

168 distinct symbols; 37 appear in more than one module or with more than one meaning and are listed (the other 131 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | the floor area inside the wall, L times W (1); the effective discharge area the valve needs (1); an auxiliary group of S and h (1) | m2, mm2 | bund, overpressure, poolFire |
| `C` | the API 521 coefficient: 21 000 or 34 500 in Btu/h wit… (1); the critical-flow coefficient, a function of k (1); concentration of the emitted species in the air (1) | g/m3 | overpressure, stackDispersion |
| `C_{\max}` | largest ground-level concentration on the centre line (1); largest ground-level concentration of the worst admitt… (1) | g/m3 | stackDispersion |
| `E` | the surface emissive power of the flame's side (1); its apparent activation energy (1) | J/mol, W/m2 | poolFire, processSafety |
| `F` | the thrust of the liquid on one metre of wall, the bun… (1); the environment factor: 1 for a bare vessel (1); the view factor from the flame's side to the receiver (1); its molar flow (1); +1 more | N/m, kmol/h, m4/s3 | bund, overpressure, poolFire, processSafety, stackDispersion |
| `H` | the height of the part of the flame on one side of the… (1); effective height of the plume centre line above the gr… (2) | m | poolFire, stackDispersion |
| `L` | the length of the bund, along the fall (1); the mean flame height: the cylinder's height (1); the lesser dimension of the building, its height or it… (1) | m | bund, poolFire, stackDispersion |
| `M` | its overturning moment about the wall's foot (1); the molar mass of the gas (2); the mass in the vessel at t (M_f in a batch) (1) | N*m/m, kg, kg/kmol, kg/mol | bund, overpressure, poolFire, processSafety |
| `P` | its pressure (2) | Pa | processSafety, stackDispersion |
| `Q` | the heat the fire puts into the liquid (1); the volumetric flow of the converter feed at its own t… (1); emission rate of the species, mass per second (2) | W, g/s, m3/h | overpressure, processSafety, stackDispersion |
| `R` | the molar gas constant, 8.314 J/(mol K) (4) | J/K*mol | overpressure, poolFire, processSafety, stackDispersion |
| `T` | the liquid temperature (3); the relieving temperature (1) | K | overpressure, poolFire, processSafety |
| `T_{0}` | the ambient temperature, 298.15 K in this chapter (1); the temperature the decomposition starts from (1) | K | poolFire, processSafety |
| `W` | the width of the bund, across the fall (1); the relieving rate of this cause (1) | kg/h, m | bund, overpressure |
| `X_{\mathrm{ac}}` | the accumulation: the fraction of all the limiting rea… (2) | - | overpressure, processSafety |
| `Z` | the compressibility factor at relieving conditions (1); its compressibility factor at that state (the engine's… (1) | - | overpressure, processSafety |
| `\Delta H_{\mathrm{r}}` | the heat of reaction per mole of the limiting reactant… (2) | J/mol | overpressure, processSafety |
| `\Phi` | the heat entering the trapped liquid (1); molar flow of the engine's flueGas stream, as the engi… (1) | W, mol/s | overpressure, stackDispersion |
| `\beta` | the liquid's volumetric expansion coefficient (1); a mean-beam-length factor that turns the pool diameter… (1) | /K | overpressure, poolFire |
| `\dot{m}` | the choked mass flux at the throat of the ideal nozzle (1); the mass burning flux: liquid burnt per unit pool area… (1); its limit for a very large pool (1); its measured burning flux (1) | kg/m2*s | overpressure, poolFire |
| `\pi` | the ratio of a circle's circumference to its diameter (2); the circle constant: the pool is round (1) | - | bund, poolFire, stackDispersion |
| `\rho` | the density of the stored liquid (2) | kg/m3 | bund, overpressure |
| `a` | the allowed accumulation: 0.10 one device, 0.16 severa… (1); carbon atoms in the fuel molecule (1); distance scale of the bend of the curve, set by class … (1) | /m | overpressure, poolFire, stackDispersion |
| `b` | hydrogen atoms in the fuel molecule (1); exponent of the bend, 1/2, -1/2 or 0, set by class and… (1) | - | poolFire, stackDispersion |
| `c_{p}` | the liquid's specific heat capacity (1); the specific heat capacity of the reaction mass, which… (1) | J/K*kg | overpressure, processSafety |
| `d` | the depth of rain the bund must be able to hold (1); inside diameter of the stack top (2) | m | bund, stackDispersion |
| `e` | the elevation of the pool above the sump (1); the base of natural logarithms, 2.71828 (1) | m | bund, stackDispersion |
| `g` | the acceleration of gravity (2); gravitational acceleration, 9.80665 (1) | m/s2 | bund, poolFire, stackDispersion |
| `h` | the level, above the floor (1); the cylinder's height over the pool radius (1) | m | bund, poolFire |
| `i` | an index over the tanks in the bund (1); initial slope of the curve, set by class and direction (1) | m/m | bund, stackDispersion |
| `k` | the tank that fails -- for a design check, the largest (1); the ratio of specific heats Cp/Cv (ideal gas) (1); the extinction coefficient of the flame gases; only th… (1) | /m | bund, overpressure, poolFire |
| `n_{\mathrm{A}}` | the moles of the limiting reactant the whole batch rec… (2) | mol | overpressure, processSafety |
| `r` | the ratio P2/P1 (1); the distance from the point, half way up the flame, to… (1) | m | overpressure, poolFire |
| `s` | the slope of the floor towards the sump (1); one credible cause (a scenario) (1); their extinction coefficient of the smoke screen, 0.12 (1); stability parameter of the air (1) | /m, /s2, m/m | bund, overpressure, poolFire, stackDispersion |
| `t` | the time since the failure (2); the instant at which the cooling fails (1) | h, s | bund, overpressure, processSafety |
| `x` | the distance from the sump, along L (1); the mass fraction of vapour in what the vent passes, t… (1); the target's distance from the fire (1); distance downwind of the stack (2) | m | bund, overpressure, poolFire, stackDispersion |
| `z` | the receiver's height above the ground (2) | m | poolFire, stackDispersion |

### 9.2 Conflicts

**Same symbol, different meanings, in two or more modules (29).**

- `F`: the thrust of the liquid on one metre of wall, the bund full [bundLesson.ts:460] | the environment factor: 1 for a bare vessel [overpressureLesson.ts:260] | the view factor from the flame's side to the receiver [poolFireLesson.ts:477] | its molar flow [processSafetyLesson.ts:648]
- `s`: the slope of the floor towards the sump [bundLesson.ts:248] | one credible cause (a scenario) [overpressureLesson.ts:190] | their extinction coefficient of the smoke screen, 0.12 [poolFireLesson.ts:425] | stability parameter of the air [stackDispersionLesson.ts:239]
- `x`: the distance from the sump, along L [bundLesson.ts:251] | the mass fraction of vapour in what the vent passes, taken … [overpressureLesson.ts:704] | the target's distance from the fire [poolFireLesson.ts:211] | distance downwind of the stack [stackDispersionLesson.ts:149]
- `\dot{m}`: the choked mass flux at the throat of the ideal nozzle [overpressureLesson.ts:479] | the mass burning flux: liquid burnt per unit pool area and … [poolFireLesson.ts:302] | its limit for a very large pool [poolFireLesson.ts:304] | its measured burning flux [poolFireLesson.ts:320]
- `M`: its overturning moment about the wall's foot [bundLesson.ts:461] | the molar mass of the gas [overpressureLesson.ts:474] | the mass in the vessel at t (M_f in a batch) [processSafetyLesson.ts:324]
- `A`: the floor area inside the wall, L times W [bundLesson.ts:245] | the effective discharge area the valve needs [overpressureLesson.ts:462] | an auxiliary group of S and h [poolFireLesson.ts:485]
- `L`: the length of the bund, along the fall [bundLesson.ts:249] | the mean flame height: the cylinder's height [poolFireLesson.ts:377] | the lesser dimension of the building, its height or its wid… [stackDispersionLesson.ts:311]
- `Q`: the heat the fire puts into the liquid [overpressureLesson.ts:256] | the volumetric flow of the converter feed at its own temper… [processSafetyLesson.ts:646] | emission rate of the species, mass per second [stackDispersionLesson.ts:152]
- `a`: the allowed accumulation: 0.10 one device, 0.16 several, 0.… [overpressureLesson.ts:380] | carbon atoms in the fuel molecule [poolFireLesson.ts:247] | distance scale of the bend of the curve, set by class and d… [stackDispersionLesson.ts:197]
- `k`: the tank that fails -- for a design check, the largest [bundLesson.ts:321] | the ratio of specific heats Cp/Cv (ideal gas) [overpressureLesson.ts:475] | the extinction coefficient of the flame gases; only the pro… [poolFireLesson.ts:306]
- `C`: the API 521 coefficient: 21 000 or 34 500 in Btu/h with A i… [overpressureLesson.ts:257] | the critical-flow coefficient, a function of k [overpressureLesson.ts:464] | concentration of the emitted species in the air [stackDispersionLesson.ts:148]
- `T`: the liquid temperature [overpressureLesson.ts:336] | the relieving temperature [overpressureLesson.ts:471]
- `\pi`: the ratio of a circle's circumference to its diameter [bundLesson.ts:283] | the circle constant: the pool is round [poolFireLesson.ts:353]
- `g`: the acceleration of gravity [bundLesson.ts:428] | gravitational acceleration, 9.80665 [stackDispersionLesson.ts:232]
- `t`: the time since the failure [bundLesson.ts:224] | the instant at which the cooling fails [processSafetyLesson.ts:317]
- `E`: the surface emissive power of the flame's side [poolFireLesson.ts:419] | its apparent activation energy [processSafetyLesson.ts:381]
- `H`: the height of the part of the flame on one side of the rece… [poolFireLesson.ts:486] | effective height of the plume centre line above the ground:… [stackDispersionLesson.ts:156]
- `T_{0}`: the ambient temperature, 298.15 K in this chapter [poolFireLesson.ts:259] | the temperature the decomposition starts from [processSafetyLesson.ts:377]
- `W`: the width of the bund, across the fall [bundLesson.ts:250] | the relieving rate of this cause [overpressureLesson.ts:226]
- `Z`: the compressibility factor at relieving conditions [overpressureLesson.ts:472] | its compressibility factor at that state (the engine's, on … [processSafetyLesson.ts:649]
- `\Phi`: the heat entering the trapped liquid [overpressureLesson.ts:331] | molar flow of the engine's flueGas stream, as the engine re… [stackDispersionLesson.ts:338]
- `\beta`: the liquid's volumetric expansion coefficient [overpressureLesson.ts:329] | a mean-beam-length factor that turns the pool diameter into… [poolFireLesson.ts:308]
- `b`: hydrogen atoms in the fuel molecule [poolFireLesson.ts:248] | exponent of the bend, 1/2, -1/2 or 0, set by class and dire… [stackDispersionLesson.ts:198]
- `c_{p}`: the liquid's specific heat capacity [overpressureLesson.ts:334] | the specific heat capacity of the reaction mass, which this… [processSafetyLesson.ts:311]
- `d`: the depth of rain the bund must be able to hold [bundLesson.ts:352] | inside diameter of the stack top [stackDispersionLesson.ts:234]
- `e`: the elevation of the pool above the sump [bundLesson.ts:398] | the base of natural logarithms, 2.71828 [stackDispersionLesson.ts:158]
- `h`: the level, above the floor [bundLesson.ts:282] | the cylinder's height over the pool radius [poolFireLesson.ts:483]
- `i`: an index over the tanks in the bund [bundLesson.ts:287] | initial slope of the curve, set by class and direction [stackDispersionLesson.ts:196]
- `r`: the ratio P2/P1 [overpressureLesson.ts:511] | the distance from the point, half way up the flame, to the … [poolFireLesson.ts:454]

**One quantity, several symbols or several units (curated quantities).**

- **density** over 3 modules: symbols (2): `\rho` (2, e.g. bundLesson.ts:462), `\rho_{\mathrm{a}}` (1, e.g. poolFireLesson.ts:379)
- **heat / duty** over 2 modules: units: `W` (3, e.g. overpressureLesson.ts:256), `J/kg` (1, e.g. poolFireLesson.ts:313); symbols (4): `Q` (1, e.g. overpressureLesson.ts:256), `\Phi` (1, e.g. overpressureLesson.ts:331), `\Delta h_{\mathrm{g}}` (1, e.g. poolFireLesson.ts:313), `\dot{Q}` (1, e.g. poolFireLesson.ts:351)
- **molar flow** over 2 modules: units: `kmol/h` (1, e.g. processSafetyLesson.ts:648), `mol/s` (1, e.g. stackDispersionLesson.ts:338); symbols (2): `F` (1, e.g. processSafetyLesson.ts:648), `\Phi` (1, e.g. stackDispersionLesson.ts:338)
- **molar mass** over 3 modules: units: `kg/mol` (2, e.g. poolFireLesson.ts:263), `kg/kmol` (1, e.g. overpressureLesson.ts:474), `g/mol` (1, e.g. stackDispersionLesson.ts:340); symbols (3): `M` (2, e.g. overpressureLesson.ts:474), `M_{\mathrm{a}}` (1, e.g. poolFireLesson.ts:383), `M_{\mathrm{NO}}` (1, e.g. stackDispersionLesson.ts:340)
- **pressure** over 2 modules: symbols (2): `P_{\mathrm{vc}}` (1, e.g. overpressureLesson.ts:557), `P` (1, e.g. stackDispersionLesson.ts:343)
- **temperature** over 2 modules: symbols (3): `T_{s}` (2, e.g. stackDispersionLesson.ts:235), `T_{\mathrm{cf}}` (1, e.g. processSafetyLesson.ts:314), `T_{0}` (1, e.g. processSafetyLesson.ts:377)
- **time** over 2 modules: units: `h` (1, e.g. bundLesson.ts:224), `s` (1, e.g. overpressureLesson.ts:328)
- **volume** over 2 modules: symbols (5): `V_{\mathrm{d},i}` (1, e.g. bundLesson.ts:281), `V_{\mathrm{req}}` (1, e.g. bundLesson.ts:379), `V_{\mathrm{max}}` (1, e.g. bundLesson.ts:380), `V_{i}` (1, e.g. bundLesson.ts:381), `V` (1, e.g. overpressureLesson.ts:327)
- **volumetric flow** over 2 modules: units: `m3/h` (1, e.g. processSafetyLesson.ts:646), `m3/s` (1, e.g. stackDispersionLesson.ts:341); symbols (2): `Q` (1, e.g. processSafetyLesson.ts:646), `V_{g}` (1, e.g. stackDispersionLesson.ts:341)
- **work / power** over 2 modules: units: `W` (1, e.g. overpressureLesson.ts:701), `W/m2` (1, e.g. poolFireLesson.ts:419), `kW/m2` (1, e.g. poolFireLesson.ts:423); symbols (3): `Q_{\mathrm{r}}` (1, e.g. overpressureLesson.ts:701), `E` (1, e.g. poolFireLesson.ts:419), `E_{\mathrm{s}}` (1, e.g. poolFireLesson.ts:423)

**The same wording of a meaning under different symbols (generic rule, 0; first 25).**


**Sign conventions stated in a heat, duty, work or power gloss.**

- none stated in a `means` text

### 9.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| 25 C / 298.15 K | 3 | 1 | poolFireLesson.ts:237: the lower heating value: the heat released per mole burnt, … |
| 1 bar / 1 atm / 101 325 Pa | 2 | 2 | overpressureLesson.ts:388: the atmosphere, 101 325 Pa |
| ideal gas | 3 | 3 | overpressureLesson.ts:475: the ratio of specific heats Cp/Cv (ideal gas) |


## 10. 9. Computational methods and data (`computation-data`)

Modules: activeSetQpLesson, dataSourcesLesson, interiorPointLesson, leastSquaresLesson, linearAlgebraLesson, optimizersLesson, propertyOriginsLesson, propertyTrustLesson, quasiNewtonLesson, relaxationLesson, sentenceToDecisionLesson, stiffChemistryLesson, tearLesson, wegsteinLesson.

### 10.1 Symbols

331 distinct symbols; 92 appear in more than one module or with more than one meaning and are listed (the other 239 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `A` | the Jacobian of the equality constraints (1); the coefficient matrix (here the Jacobian J of the pre… (1); the inverse of A (a statement about the solve; it is n… (1); the first Antoine coefficient, fitted (1); +3 more | - | interiorPoint, linearAlgebra, propertyOrigins, quasiNewton, tear +1 |
| `A_{\mathrm{in}}` | the coefficient rows of the inequality constraints (1); the non-negativity rows, one per measurement (1) | - | activeSetQp |
| `B` | the Hessian of the objective, symmetric and positive d… (1); the quadratic model's Hessian: an approximation of the… (1); the second Antoine coefficient, fitted (1); the estimate of the curvature, the secant slope of the… (1); +4 more | K | activeSetQp, optimizers, propertyOrigins, quasiNewton, tear +1 |
| `B_{+}` | the new curvature matrix, the Hessian approximation af… (1); the curvature matrix after the update (1) | - | quasiNewton |
| `C` | the coefficient rows of the enforced laws: charge per … (1); the covariance matrix of the parameters, from the inve… (1); the third Antoine coefficient, fitted (1) | K | activeSetQp, leastSquares, propertyOrigins |
| `D` | the diagonal matrix of the pivots of the elimination (1); net area of ln(gamma_1/gamma_2) as a percentage of the… (1) | % | linearAlgebra, propertyTrust |
| `F` | the mixing part of the reduced Gibbs energy, the sum o… (1); the residuals: one number per equation, the amount by … (1); the outer residual vector whose root is sought (1); a set of streams whose removal leaves the unit graph w… (1); +1 more | kmol/s, mol | interiorPoint, linearAlgebra, relaxation, tear, wegstein |
| `G` | one pass through the plant: the map from the guess to … (1); one pass through the flowsheet in declared order, from… (2) | - | relaxation, tear, wegstein |
| `H` | the second derivatives of the barrier objective with t… (1); molar excess enthalpy of the liquid (1); the inverse of the curvature matrix B; the matrix that… (1); the inverse curvature picture, the identity at the sta… (1) | J/mol | interiorPoint, propertyTrust, quasiNewton |
| `I` | the identity matrix (5) | - | interiorPoint, leastSquares, quasiNewton, stiffChemistry, wegstein |
| `J` | the Jacobian: one row per measurement, one column per … (1); the Jacobian: entry in row i, column j is the derivati… (1); correction for the temperature range of an isobaric set (1); the Jacobian of step 2 (1); +2 more | %, /s | leastSquares, linearAlgebra, propertyTrust, stiffChemistry, wegstein |
| `J_{ij}` | the entry of J in row i, column j: the sensitivity of … (1); derivative of the rate of change of unknown i with res… (1) | /s | leastSquares, stiffChemistry |
| `J_{k}` | the Jacobian of F at x_k (3) | /s | relaxation, stiffChemistry, tear |
| `L` | the Lagrangian of the problem (1); the likelihood of the measurements for the coefficient… (1); the unit lower-triangular matrix of the multipliers (1); the likelihood of the measured temperatures given the … (1) | - | activeSetQp, leastSquares, linearAlgebra, sentenceToDecision |
| `M` | the number of held-out measurements (2) | - | leastSquares, sentenceToDecision |
| `N` | the number of held-out points (2); the total amount of the phase, \(\sum_k n_k\) (1); the number of measurements handed to the fit; the with… (1); the number of blocks: trays of a column, cells of a fi… (1); +3 more | mol/s | dataSources, interiorPoint, leastSquares, linearAlgebra, optimizers +3 |
| `N_{c}` | the number of components of the flowsheet (2) | - | tear, wegstein |
| `P` | the purity reached, between 0 and 1; k = 0.6 and s_0 =… (1); the vapour pressure at the stated temperature (1); total pressure of the isobaric set (1); pressure of the torn stream (bar in the Wegstein vecto… (1) | Pa, bar | optimizers, propertyOrigins, propertyTrust, wegstein |
| `P_{c}` | the critical pressure (3) | Pa, bar | propertyOrigins, propertyTrust |
| `P_{m}` | the property of molecule m, as the model gives it (1); the measured property of molecule m (1) | - | propertyOrigins |
| `R` | the gas constant (2) | J/K*mol | interiorPoint, propertyTrust |
| `T` | the temperature (6) | K | interiorPoint, leastSquares, propertyOrigins, propertyTrust, sentenceToDecision +1 |
| `T_{\mathrm{calc},k}` | the bubble temperature the model gives at point k (3) | K | dataSources, sentenceToDecision |
| `T_{\mathrm{meas},k}` | the bubble temperature measured at point k (3) | K | dataSources, sentenceToDecision |
| `T_{\max}` | the highest temperature of the data (1); highest temperature of the interior points (1) | K | leastSquares, propertyTrust |
| `T_{\min}` | the lowest temperature of the data (1); lowest temperature of the interior points (1) | K | leastSquares, propertyTrust |
| `T_{c}` | the estimated critical temperature (3) | K | propertyOrigins, propertyTrust |
| `T_{r}` | the reduced temperature, T divided by the critical tem… (2) | - | propertyOrigins, propertyTrust |
| `U_{k}` | the stated expanded uncertainty (95 % level) of the te… (1); the expanded uncertainty the file states for point k (1) | K | dataSources, sentenceToDecision |
| `\Delta x` | the Newton step: the move at which the linear model va… (1); the Newton step in the tear vector (1) | - | linearAlgebra, tear |
| `\Delta_k` | the poll size (frame size): how far from the current p… (1); the increment of group k for this property, the regres… (1) | - | optimizers, propertyOrigins |
| `\alpha` | the fraction of the step taken: 1 when nothing blocks (1); the step length along a direction: the value that mini… (2); the reflection coefficient, 1 (the engine's default) (1) | - | activeSetQp, linearAlgebra, optimizers, quasiNewton |
| `\alpha_{k}` | the fraction of the step at which row k is reached exa… (1); the line-search factor of pass k: 1 when the full step… (1) | - | activeSetQp, relaxation |
| `\chi` | the sum of squared residuals, the single number the se… (1); the sum of squared residuals, each in units of its sta… (1) | K2*here | leastSquares, sentenceToDecision |
| `\delta` | the step: the change of the parameters this solve prop… (1); perturbation of one unknown in the difference (1) | - | leastSquares, stiffChemistry |
| `\gamma` | the expansion coefficient, 2 (1); method constant: 1/4 for Rodas4, 1 divided by (2 + squ… (1) | - | optimizers, stiffChemistry |
| `\lambda` | the multipliers of the equality rows, of either sign (1); the multiplier of each working-set row (1); the multipliers of the equality constraints (λ⁺ the ne… (1); the damping: zero is Gauss-Newton, large is a short st… (1); +5 more | /s | activeSetQp, interiorPoint, leastSquares, optimizers, stiffChemistry |
| `\lambda_{k}` | the multiplier of working-set inequality k, its price.… (1); the eigenvalue of axis k: the curvature of the parabol… (1) | - | activeSetQp, linearAlgebra |
| `\ln` | the natural logarithm: it tends to minus infinity as i… (1); the natural logarithm, tending to minus infinity as th… (1) | - | interiorPoint |
| `\mathrm{AAD}` | the average absolute deviation on the held-out points (2) | % | dataSources, leastSquares |
| `\mathrm{tol}` | the tolerance the operation declares on the relative f… (1); relative tolerance of the integrator (1) | - | leastSquares, stiffChemistry |
| `\mu` | the barrier parameter, positive; it starts at 0.1 and … (1); the penalty weight, 1000 here, a guess; a small weight… (1) | as*f*same*unit | interiorPoint, optimizers |
| `\nu` | the degrees of freedom left after the fit (1); the degrees of freedom, N minus the number of fitted p… (1) | - | leastSquares, sentenceToDecision |
| `\omega` | the acentric factor, equal to 0 for a simple fluid (1); acentric factor of the component (1) | - | propertyOrigins, propertyTrust |
| `\overline{T}` | the mean of the measured temperatures of the held-out … (2) | K | dataSources, leastSquares |
| `\phi` | the penalised objective Nelder-Mead minimises here: co… (1); the standard normal probability density (1); the size of a minimum feedback arc set of the unit gra… (1) | - | optimizers, sentenceToDecision, tear |
| `\rho` | the weight of the violation, 1000 (1); the contraction coefficient, 0.5 (1); the reciprocal of the measured curvature along the ste… (1); the spectral radius, the largest absolute eigenvalue (1) | - | interiorPoint, optimizers, quasiNewton, tear |
| `\sigma` | the standard deviation of one measurement, taken equal… (1); the shrink coefficient, 0.5 (1); the standard deviation of a normal measurement error (1); safety factor, 0.9 for Rodas4 and 0.8 for Rosenbrock23 (1) | K | leastSquares, optimizers, sentenceToDecision, stiffChemistry |
| `\sum` | sum over the bounds (1); sum over the equalities (1) | - | interiorPoint |
| `\tau` | the fraction-to-the-boundary parameter, \(\max(0.99,\ … (1); the NRTL interaction term of one ordered pair of compo… (1); the exponent of /x/, 2 (1); the mesh-size adjustment factor, 0.5: the poll size ha… (1); +2 more | - | interiorPoint, leastSquares, optimizers, propertyTrust, tear |
| `\theta` | the coefficient of the right branch, 6 (1); the damping factor: 1 means the measurement is used as… (1) | - | optimizers, quasiNewton |
| `\varepsilon` | the errors of the measurements, of zero mean (1); the small entry on the diagonal: the pivot of the equa… (1); the signed relative error of an estimate (1); Gibbs-Duhem residual at constant T and P; zero for con… (1); +2 more | %, K | leastSquares, linearAlgebra, propertyOrigins, propertyTrust, relaxation +1 |
| `\varepsilon_{\mathrm{mach}}` | double-precision machine epsilon, 2.2e-16 (2) | - | leastSquares, stiffChemistry |
| `a` | the constant part of the interaction term (1); the loop gain, the slope G'(x*): the fraction of an er… (1); the loop gain: the slope of G at the fixed point; the … (1) | - | leastSquares, relaxation, wegstein |
| `b` | the acceptance band, declared before the fit (1); the temperature part of the interaction term (1); the right-hand side (here −F) (2); the block size: poll points started together (evaluati… (1); +1 more | %, K | dataSources, leastSquares, linearAlgebra, optimizers, sentenceToDecision +1 |
| `c` | the residuals of the equality constraints (1); the capital cost of one stage in the same units, 1.6 (1); the model's value at the centre (1); the consuming unit of a stream (1); +1 more | - | interiorPoint, optimizers, tear |
| `d` | the vector of unknowns; in an SQP method it is a step … (1); the search direction (2); the step the quadratic program proposes, from the curr… (1); a poll direction, an integer vector (1) | - | activeSetQp, interiorPoint, linearAlgebra, optimizers |
| `e` | an element of the reactor: C, H or O in gibbs14 (1); scaled error norm of that step; at most 1 is accepted (1); a stream between two units (1); a stream from the producing unit p to the consuming un… (1) | - | interiorPoint, stiffChemistry, tear |
| `e_{j}` | the unit vector that moves parameter j and leaves the … (1); unit vector that is 1 in position j and 0 elsewhere (1); the unit vector of the j-th tear variable (1) | - | leastSquares, stiffChemistry, tear |
| `f` | the objective of the original problem (1); the quadratic function: its value at the point x (1); the gradient of f (3); the cost to minimise, in arbitrary cost units: the boi… (1); +3 more | - | interiorPoint, linearAlgebra, optimizers, quasiNewton |
| `f_{0}` | the simulated cost at the centre (1); polynomial in tau^(1/2) of the simple-fluid term, coef… (1) | - | optimizers, propertyTrust |
| `g` | the linear part of the objective, the gradient at the … (1); the linear term; it moves the stationary point and doe… (1); the limit written as g <= 0: the purity shortfall, pos… (2); the gradient of the limit, by forward finite differenc… (1); +3 more | J/mol | activeSetQp, linearAlgebra, optimizers, propertyTrust, quasiNewton |
| `g_{i}` | the function whose positivity is bound i (for the boun… (1); entry i of the sweep's answer G(x): what the plant ret… (1) | - | interiorPoint, wegstein |
| `h` | the finite-difference step taken for parameter j (3); the aggregate violation of the limits, zero for a feas… (1); the curvature of the model, positive for a bowl (1); step size (2); +2 more | s | leastSquares, optimizers, relaxation, stiffChemistry, tear |
| `i` | the index over the measurements handed to the fit, fro… (1); the index of a later step (1); the index of an entry of the tear vector (1) | - | leastSquares, linearAlgebra, wegstein |
| `j` | an index over the parameters, so that the last line is… (1); the index of an earlier step, different from i (1) | - | leastSquares, linearAlgebra |
| `k` | the index of a constraint in the working set (1); the index of a held-out point (4); a second index over the parameters (1); the index of the elimination stage (1); +7 more | - | activeSetQp, dataSources, leastSquares, linearAlgebra, optimizers +5 |
| `m` | the number of equalities, the required count of negati… (1); the number of fitted parameters (1); a multiplier: the multiple of the pivot row subtracted… (1); the multiplier of the elimination (1); +4 more | - | interiorPoint, leastSquares, linearAlgebra, optimizers, propertyOrigins +1 |
| `n` | the negative part of the residual of each equality (1); the number of unknowns, the required count of positive… (1); the number of equations (1); the number of unknowns: the number of axes and of para… (1); +1 more | - | interiorPoint, linearAlgebra, stiffChemistry |
| `p` | the step from the current point that stays on every wo… (1); the step proposed by the working set (2); the positive part of the residual of each equality (1); the parameter vector: the adjustable coefficients of t… (1); +7 more | - | activeSetQp, interiorPoint, leastSquares, optimizers, quasiNewton +3 |
| `p_{j}` | the positive part of the violation of constraint j (1); the j-th entry of the parameter vector (1) | - | interiorPoint, leastSquares |
| `q` | Wegstein's coefficient: the weight kept on the old gue… (2) | - | relaxation, wegstein |
| `r` | the column of residuals at the current parameters (1); the second derivative of the residual with respect to … (1); the residual: the downhill direction, zero exactly at … (1); the reflux ratio, between 1.5 and 6 (1); +3 more | - | leastSquares, linearAlgebra, optimizers, propertyTrust, quasiNewton +3 |
| `r_{i}` | the residual at measurement i: the model's value minus… (1); entry i of the tear residual after division by its sca… (1) | K*here | leastSquares, wegstein |
| `r_{k}` | the residual at held-out point k, computed with the fi… (1); the residual of point k, model minus measurement (1) | K | leastSquares, sentenceToDecision |
| `s` | a direction that moves row k into the interior and kee… (1); the slack of the active bound of HS21 at the barrier m… (2); the in-sample estimate of the variance of one measurem… (1); the number of stages: real in the smooth landscape, ro… (1); +4 more | K2*here, as*same*unit*x | activeSetQp, interiorPoint, leastSquares, optimizers, quasiNewton +2 |
| `s_{i}` | the slack of bound i, its distance from the bound: \(g… (1); the secant slope of variable i alone (1) | as*same*unit*x | interiorPoint, wegstein |
| `t` | the value each law requires: zero net charge, the meas… (1); the position variable of the integral, running from x … (1); the time at which the interpolant is evaluated (1) | s | activeSetQp, quasiNewton, stiffChemistry |
| `u` | the vector of scaled corrections, one per measurement (1); the position along the direction, in frames from the c… (1); the minimiser of the model (1); the error x - x* (1) | - | activeSetQp, optimizers, relaxation |
| `u_{k}` | the weight of axis k in the direction v (1); the error after pass k (1) | - | linearAlgebra, relaxation |
| `w` | the direction after the elimination's change of variab… (1); the relaxation factor: the fraction of the step to G(x… (1) | - | linearAlgebra, relaxation |
| `x` | the current point, the running total of the steps take… (2); the vector of reconciled values (1); the unknowns of the problem (3); the unknowns being solved for (1); +14 more | - | activeSetQp, interiorPoint, linearAlgebra, optimizers, quasiNewton +4 |
| `x_{+}` | the position after the step (1); the vector of the variables after the step (1) | - | quasiNewton |
| `x_{1}` | the first unknown (exact value 1/(1 − ε), very nearly … (1); liquid mole fraction of component 1 (1) | mol/mol | linearAlgebra, propertyTrust |
| `x_{2}` | the second unknown (exact value (1 − 2ε)/(1 − ε), very… (1); liquid mole fraction of component 2, 1 - x_1 (1) | mol/mol | linearAlgebra, propertyTrust |
| `x_{\mathrm{assumed}}` | the tear vector handed to the first unit of the chain (1); the tear vector as handed to the plant, written where … (1) | - | tear, wegstein |
| `x_{i}` | mole fraction of component i in the liquid (1); the value of tear variable i (1) | mol/mol | propertyTrust, wegstein |
| `x_{j}` | the unknown being perturbed (1); the j-th tear variable (1) | - | relaxation, tear |
| `x_{k}` | any vertex, moved toward the best in a shrink (1); the current point (the poll centre) at iteration k (1); the guess on pass k (1); the outer unknowns at pass k (1); +1 more | - | optimizers, relaxation, wegstein |
| `x_{r}` | the reconciled value of measured quantity r (1); the reflected point (1) | - | activeSetQp, optimizers |
| `y` | the intermediate vector: the right-hand side after the… (1); the second variable: at x = 0 the function is y + y sq… (1); the vector of the measured properties less the constant (1); the change of the slope: the vector of changes of the … (1); +5 more | - | linearAlgebra, optimizers, propertyOrigins, quasiNewton, stiffChemistry |
| `z` | the error in units of its standard deviation (1); step times the size of the eigenvalue, \(h/\lambda/\) (1) | - | sentenceToDecision, stiffChemistry |

### 10.2 Conflicts

**Same symbol, different meanings, in two or more modules (71).**

- `x`: the current point, the running total of the steps taken, wh… [activeSetQpLesson.ts:131] | the vector of reconciled values [activeSetQpLesson.ts:264] | the unknowns of the problem [interiorPointLesson.ts:199] | the unknowns being solved for [linearAlgebraLesson.ts:188]
- `k`: the index of a constraint in the working set [activeSetQpLesson.ts:201] | the index of a held-out point [dataSourcesLesson.ts:575] | a second index over the parameters [leastSquaresLesson.ts:347] | the index of the elimination stage [linearAlgebraLesson.ts:195]
- `p`: the step from the current point that stays on every working… [activeSetQpLesson.ts:129] | the step proposed by the working set [activeSetQpLesson.ts:170] | the positive part of the residual of each equality [interiorPointLesson.ts:288] | the parameter vector: the adjustable coefficients of the mo… [leastSquaresLesson.ts:80]
- `\lambda`: the multipliers of the equality rows, of either sign [activeSetQpLesson.ts:94] | the multiplier of each working-set row [activeSetQpLesson.ts:130] | the multipliers of the equality constraints (λ⁺ the new est… [interiorPointLesson.ts:321] | the damping: zero is Gauss-Newton, large is a short step do… [leastSquaresLesson.ts:184]
- `y`: the intermediate vector: the right-hand side after the elim… [linearAlgebraLesson.ts:187] | the second variable: at x = 0 the function is y + y squared… [optimizersLesson.ts:388] | the vector of the measured properties less the constant [propertyOriginsLesson.ts:148] | the change of the slope: the vector of changes of the compo… [quasiNewtonLesson.ts:220]
- `s`: a direction that moves row k into the interior and keeps th… [activeSetQpLesson.ts:206] | the slack of the active bound of HS21 at the barrier minimi… [interiorPointLesson.ts:197] | the in-sample estimate of the variance of one measurement, … [leastSquaresLesson.ts:300] | the number of stages: real in the smooth landscape, rounded… [optimizersLesson.ts:321]
- `B`: the Hessian of the objective, symmetric and positive defini… [activeSetQpLesson.ts:87] | the quadratic model's Hessian: an approximation of the Hess… [optimizersLesson.ts:422] | the second Antoine coefficient, fitted [propertyOriginsLesson.ts:112] | the estimate of the curvature, the secant slope of the slope [quasiNewtonLesson.ts:191]
- `m`: the number of equalities, the required count of negative ei… [interiorPointLesson.ts:327] | the number of fitted parameters [leastSquaresLesson.ts:299] | a multiplier: the multiple of the pivot row subtracted from… [linearAlgebraLesson.ts:189] | the multiplier of the elimination [linearAlgebraLesson.ts:231]
- `N`: the number of held-out points [dataSourcesLesson.ts:574] | the total amount of the phase, \(\sum_k n_k\) [interiorPointLesson.ts:386] | the number of measurements handed to the fit; the withheld … [leastSquaresLesson.ts:84] | the number of blocks: trays of a column, cells of a finite-… [linearAlgebraLesson.ts:298]
- `r`: the column of residuals at the current parameters [leastSquaresLesson.ts:155] | the second derivative of the residual with respect to the p… [leastSquaresLesson.ts:266] | the residual: the downhill direction, zero exactly at the m… [linearAlgebraLesson.ts:443] | the reflux ratio, between 1.5 and 6 [optimizersLesson.ts:323]
- `A`: the Jacobian of the equality constraints [interiorPointLesson.ts:320] | the coefficient matrix (here the Jacobian J of the previous… [linearAlgebraLesson.ts:183] | the inverse of A (a statement about the solve; it is never … [linearAlgebraLesson.ts:266] | the first Antoine coefficient, fitted [propertyOriginsLesson.ts:111]
- `g`: the linear part of the objective, the gradient at the origi… [activeSetQpLesson.ts:88] | the linear term; it moves the stationary point and does not… [linearAlgebraLesson.ts:352] | the limit written as g <= 0: the purity shortfall, positive… [optimizersLesson.ts:329] | the gradient of the limit, by forward finite differences [optimizersLesson.ts:424]
- `f`: the objective of the original problem [interiorPointLesson.ts:200] | the quadratic function: its value at the point x [linearAlgebraLesson.ts:351] | the gradient of f [linearAlgebraLesson.ts:354] | the cost to minimise, in arbitrary cost units: the boil-up … [optimizersLesson.ts:324]
- `\varepsilon`: the errors of the measurements, of zero mean [leastSquaresLesson.ts:343] | the small entry on the diagonal: the pivot of the equation … [linearAlgebraLesson.ts:228] | the signed relative error of an estimate [propertyOriginsLesson.ts:197] | Gibbs-Duhem residual at constant T and P; zero for consiste… [propertyTrustLesson.ts:190]
- `J`: the Jacobian: one row per measurement, one column per param… [leastSquaresLesson.ts:151] | the Jacobian: entry in row i, column j is the derivative of… [linearAlgebraLesson.ts:145] | correction for the temperature range of an isobaric set [propertyTrustLesson.ts:222] | the Jacobian of step 2 [stiffChemistryLesson.ts:383]
- `\tau`: the fraction-to-the-boundary parameter, \(\max(0.99,\ 1-\mu… [interiorPointLesson.ts:233] | the NRTL interaction term of one ordered pair of components [leastSquaresLesson.ts:379] | the exponent of /x/, 2 [optimizersLesson.ts:391] | the mesh-size adjustment factor, 0.5: the poll size halves … [optimizersLesson.ts:467]
- `h`: the finite-difference step taken for parameter j [leastSquaresLesson.ts:262] | the aggregate violation of the limits, zero for a feasible … [optimizersLesson.ts:468] | the curvature of the model, positive for a bowl [optimizersLesson.ts:566] | step size [stiffChemistryLesson.ts:345]
- `b`: the acceptance band, declared before the fit [dataSourcesLesson.ts:578] | the temperature part of the interaction term [leastSquaresLesson.ts:381] | the right-hand side (here −F) [linearAlgebraLesson.ts:186] | the block size: poll points started together (evaluationBlo… [optimizersLesson.ts:535]
- `F`: the mixing part of the reduced Gibbs energy, the sum of n_k… [interiorPointLesson.ts:383] | the residuals: one number per equation, the amount by which… [linearAlgebraLesson.ts:144] | the outer residual vector whose root is sought [relaxationLesson.ts:292] | a set of streams whose removal leaves the unit graph withou… [tearLesson.ts:246]
- `c`: the residuals of the equality constraints [interiorPointLesson.ts:295] | the capital cost of one stage in the same units, 1.6 [optimizersLesson.ts:325] | the model's value at the centre [optimizersLesson.ts:564] | the consuming unit of a stream [tearLesson.ts:135]
- `n`: the negative part of the residual of each equality [interiorPointLesson.ts:289] | the number of unknowns, the required count of positive eige… [interiorPointLesson.ts:326] | the number of equations [linearAlgebraLesson.ts:194] | the number of unknowns: the number of axes and of parabolas [linearAlgebraLesson.ts:400]
- `x_{k}`: any vertex, moved toward the best in a shrink [optimizersLesson.ts:367] | the current point (the poll centre) at iteration k [optimizersLesson.ts:464] | the guess on pass k [relaxationLesson.ts:109] | the outer unknowns at pass k [relaxationLesson.ts:293]
- `L`: the Lagrangian of the problem [activeSetQpLesson.ts:93] | the likelihood of the measurements for the coefficients p [leastSquaresLesson.ts:120] | the unit lower-triangular matrix of the multipliers [linearAlgebraLesson.ts:184] | the likelihood of the measured temperatures given the param… [sentenceToDecisionLesson.ts:113]
- `P`: the purity reached, between 0 and 1; k = 0.6 and s_0 = 5 se… [optimizersLesson.ts:326] | the vapour pressure at the stated temperature [propertyOriginsLesson.ts:108] | total pressure of the isobaric set [propertyTrustLesson.ts:161] | pressure of the torn stream (bar in the Wegstein vector; th… [wegsteinLesson.ts:185]
- `\rho`: the weight of the violation, 1000 [interiorPointLesson.ts:290] | the contraction coefficient, 0.5 [optimizersLesson.ts:370] | the reciprocal of the measured curvature along the step, 1 … [quasiNewtonLesson.ts:259] | the spectral radius, the largest absolute eigenvalue [tearLesson.ts:288]
- `\sigma`: the standard deviation of one measurement, taken equal for … [leastSquaresLesson.ts:344] | the shrink coefficient, 0.5 [optimizersLesson.ts:371] | the standard deviation of a normal measurement error [sentenceToDecisionLesson.ts:144] | safety factor, 0.9 for Rodas4 and 0.8 for Rosenbrock23 [stiffChemistryLesson.ts:398]
- `d`: the vector of unknowns; in an SQP method it is a step away … [activeSetQpLesson.ts:85] | the search direction [interiorPointLesson.ts:319] | the step the quadratic program proposes, from the current p… [optimizersLesson.ts:421] | a poll direction, an integer vector [optimizersLesson.ts:465]
- `H`: the second derivatives of the barrier objective with the mu… [interiorPointLesson.ts:323] | molar excess enthalpy of the liquid [propertyTrustLesson.ts:189] | the inverse of the curvature matrix B; the matrix that turn… [quasiNewtonLesson.ts:252] | the inverse curvature picture, the identity at the start [quasiNewtonLesson.ts:290]
- `e`: an element of the reactor: C, H or O in gibbs14 [interiorPointLesson.ts:357] | scaled error norm of that step; at most 1 is accepted [stiffChemistryLesson.ts:400] | a stream between two units [tearLesson.ts:138] | a stream from the producing unit p to the consuming unit c [tearLesson.ts:168]
- `u`: the vector of scaled corrections, one per measurement [activeSetQpLesson.ts:294] | the position along the direction, in frames from the centre [optimizersLesson.ts:563] | the minimiser of the model [optimizersLesson.ts:567] | the error x - x* [relaxationLesson.ts:78]
- `\alpha`: the fraction of the step taken: 1 when nothing blocks [activeSetQpLesson.ts:168] | the step length along a direction: the value that minimises… [linearAlgebraLesson.ts:444] | the reflection coefficient, 1 (the engine's default) [optimizersLesson.ts:368]
- `C`: the coefficient rows of the enforced laws: charge per mole … [activeSetQpLesson.ts:263] | the covariance matrix of the parameters, from the inverse o… [leastSquaresLesson.ts:336] | the third Antoine coefficient, fitted [propertyOriginsLesson.ts:113]
- `\phi`: the penalised objective Nelder-Mead minimises here: cost pl… [optimizersLesson.ts:358] | the standard normal probability density [sentenceToDecisionLesson.ts:146] | the size of a minimum feedback arc set of the unit graph [tearLesson.ts:243]
- `a`: the constant part of the interaction term [leastSquaresLesson.ts:380] | the loop gain, the slope G'(x*): the fraction of an error t… [relaxationLesson.ts:80] | the loop gain: the slope of G at the fixed point; the loop … [wegsteinLesson.ts:219]
- `e_{j}`: the unit vector that moves parameter j and leaves the others [leastSquaresLesson.ts:264] | unit vector that is 1 in position j and 0 elsewhere [stiffChemistryLesson.ts:369] | the unit vector of the j-th tear variable [tearLesson.ts:207]
- `i`: the index over the measurements handed to the fit, from 1 t… [leastSquaresLesson.ts:83] | the index of a later step [linearAlgebraLesson.ts:451] | the index of an entry of the tear vector [wegsteinLesson.ts:289]
- `t`: the value each law requires: zero net charge, the measured … [activeSetQpLesson.ts:265] | the position variable of the integral, running from x to x_+ [quasiNewtonLesson.ts:195] | the time at which the interpolant is evaluated [stiffChemistryLesson.ts:446]
- `G`: one pass through the plant: the map from the guess to the r… [relaxationLesson.ts:76] | one pass through the flowsheet in declared order, from the … [tearLesson.ts:97]
- `D`: the diagonal matrix of the pivots of the elimination [linearAlgebraLesson.ts:405] | net area of ln(gamma_1/gamma_2) as a percentage of the tota… [propertyTrustLesson.ts:221]
- `J_{ij}`: the entry of J in row i, column j: the sensitivity of resid… [leastSquaresLesson.ts:152] | derivative of the rate of change of unknown i with respect … [stiffChemistryLesson.ts:364]
- … 31 more not listed (the 40 with most meanings and modules are shown).

**One quantity, several symbols or several units (curated quantities).**

- **cost** over 4 modules: symbols (11): `f` (5, e.g. optimizersLesson.ts:324), `\lambda_{k}` (1, e.g. activeSetQpLesson.ts:202), `c` (1, e.g. optimizersLesson.ts:325), `\phi` (1, e.g. optimizersLesson.ts:358), `\Delta f` (1, e.g. optimizersLesson.ts:428), `f_{-}` (1, e.g. optimizersLesson.ts:568), `f_{0}` (1, e.g. optimizersLesson.ts:569), `f_{+}` (1, e.g. optimizersLesson.ts:570) …
- **Gibbs energy** over 2 modules: units: `mol` (1, e.g. interiorPointLesson.ts:383), `J/mol` (1, e.g. propertyTrustLesson.ts:185); symbols (3): `\pi_{e}` (1, e.g. interiorPointLesson.ts:355), `F` (1, e.g. interiorPointLesson.ts:383), `g` (1, e.g. propertyTrustLesson.ts:185)
- **mole fraction** over 3 modules: symbols (6): `\ln` (1, e.g. interiorPointLesson.ts:387), `y_{i}` (1, e.g. propertyTrustLesson.ts:160), `x_{i}` (1, e.g. propertyTrustLesson.ts:162), `x_{1}` (1, e.g. propertyTrustLesson.ts:191), `x_{2}` (1, e.g. propertyTrustLesson.ts:192), `z_{i} z_{1} z_{2} z_{N_c}` (1, e.g. wegsteinLesson.ts:182)
- **pressure** over 2 modules: units: `Pa` (1, e.g. propertyTrustLesson.ts:161), `bar` (1, e.g. wegsteinLesson.ts:185)
- **temperature** over 6 modules: symbols (2): `T` (6, e.g. interiorPointLesson.ts:352), `b` (1, e.g. leastSquaresLesson.ts:381)
- **time** over 2 modules: symbols (2): `t_{\mathrm{sim}}` (1, e.g. optimizersLesson.ts:537), `t` (1, e.g. stiffChemistryLesson.ts:446)

**The same wording of a meaning under different symbols (generic rule, 2; first 25).**

- "the number of fitted parameters": `m` [leastSquaresLesson.ts:299], `p` [sentenceToDecisionLesson.ts:115]
- "the number of held-out points": `M` [sentenceToDecisionLesson.ts:140], `N` [dataSourcesLesson.ts:574]

**Sign conventions stated in a heat, duty, work or power gloss.**

- none stated in a `means` text

### 10.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| 1 bar / 1 atm / 101 325 Pa | 1 | 1 | propertyTrustLesson.ts:77: standard atmosphere, 101 325 Pa by definition |
| pure liquid | 2 | 1 | propertyTrustLesson.ts:75: vapour pressure of the pure liquid, from the record's corre… |
| standard state | 1 | 1 | propertyTrustLesson.ts:159: activity coefficient of component i in the liquid, pure-liq… |


## 11. Reference shelf (`reference`)

Modules: openMolecularToolsLesson, rulesOfThumbLesson, treeOfChemistryLesson.

### 11.1 Symbols

99 distinct symbols; 11 appear in more than one module or with more than one meaning and are listed (the other 88 are used once and in one sense).

| symbol | meanings | units | modules |
|---|---|---|---|
| `N` | number of complete designs (upper bound when decisions… (1); number of designs, as in the preceding section (1) | - | rulesOfThumb |
| `V` | volume of the gas, held fixed in the derivative (1); modified volume ratio of component i, r_i^{3/4} over t… (1) | - | openMolecularTools |
| `\Gamma_{k}` | activity coefficient of group k in the mixture of grou… (1); activity coefficient of group k in pure component i (1) | - | openMolecularTools |
| `\gamma_{i}` | activity coefficient of component i in the mixture (2); combinatorial (Staverman-Guggenheim) part, from molecu… (2) | - | openMolecularTools |
| `\nu_{i}` | stoichiometric number of species i in the route: negat… (1); stoichiometric number of input i (negative; its magnit… (1) | - | treeOfChemistry |
| `\nu_{j}` | harmonic wavenumber of vibration j (1); stoichiometric number of co-product j (positive) (1) | /cm | openMolecularTools, treeOfChemistry |
| `c` | speed of light, in cm/s so that frequencies are in 1/cm (1); cost of one simulation (1) | cm/s | openMolecularTools, rulesOfThumb |
| `e` | the base of the natural logarithm (1); an element, summed over separately (1) | - | openMolecularTools, treeOfChemistry |
| `m` | mass of one molecule (1); number of independent decisions in the design (1) | kg | openMolecularTools, rulesOfThumb |
| `q_{i}` | area of component i divided by 79.53 angstrom^2 (1); relative surface area of component i, the sum of its g… (1) | - | openMolecularTools |
| `x_{j}` | reduced vibrational energy of mode j, h c nu_j / (k_B … (1); mole fraction of component j (1) | - | openMolecularTools |

### 11.2 Conflicts

**Same symbol, different meanings, in two or more modules (4).**

- `\nu_{j}`: harmonic wavenumber of vibration j [openMolecularToolsLesson.ts:542] | stoichiometric number of co-product j (positive) [treeOfChemistryLesson.ts:180]
- `c`: speed of light, in cm/s so that frequencies are in 1/cm [openMolecularToolsLesson.ts:541] | cost of one simulation [rulesOfThumbLesson.ts:99]
- `e`: the base of the natural logarithm [openMolecularToolsLesson.ts:523] | an element, summed over separately [treeOfChemistryLesson.ts:83]
- `m`: mass of one molecule [openMolecularToolsLesson.ts:533] | number of independent decisions in the design [rulesOfThumbLesson.ts:73]

**One quantity, several symbols or several units (curated quantities).**

- **molar mass** over 2 modules: units: `kg/kmol` (4, e.g. treeOfChemistryLesson.ts:112), `g/mol` (1, e.g. openMolecularToolsLesson.ts:701); symbols (4): `M_{t}` (2, e.g. treeOfChemistryLesson.ts:114), `M` (1, e.g. openMolecularToolsLesson.ts:701), `M_{i}` (1, e.g. treeOfChemistryLesson.ts:112), `M_{j}` (1, e.g. treeOfChemistryLesson.ts:181)

**The same wording of a meaning under different symbols (generic rule, 0; first 25).**


**Sign conventions stated in a heat, duty, work or power gloss.**

- none stated in a `means` text

### 11.3 Reference states named in `means` texts

| reference state | entries | modules | first |
|---|---|---|---|
| ideal gas | 2 | 1 | openMolecularToolsLesson.ts:524: molar entropy of the ideal gas |

