# Pack: electrolytes (salts in water: activity, speciation, precipitation, evaporation and crystallisation of brines)

budget: 1750 words (~2800 tokens)

Companion to the brief (`docs/ai/brief.md`). Two ways to meet an electrolyte: a property question (`choupoProps`, section 3) and a salt carried through a flowsheet (`choupoSolve`, section 2). Grammar: `docs/ai/thermo.md` section `electrolyteGammaPhi`, `docs/ai/dict-syntax.md` (`speciate`). A Pitzer, eNRTL or Ksp number is not invented: pairs and constants come from the catalogue (`data/standards/parameters/Pitzer`, `data/standards/chemistry`, `data/standards/species`) or the student's cited data; "the catalogue has no pair for it" is an answer.

## 1. Which engine

| Question | Package / op | Valid for |
|---|---|---|
| gamma+- and osmotic coefficient of one salt to 6 mol/kg and off 25 C | Pitzer (`electrolyteActivity`, `pitzerActivity`); `ionActivity` bromley, meissner | NaCl-water: Pitzer, not eNRTL, off 25 C |
| a salt in a flowsheet (evaporator, crystalliser, membrane concentrate) | `formulation electrolyteGammaPhi;` with `activityModel { model Pitzer; }` | single salt, water volatile |
| the same ion-basis flowsheet under the engineering rung (C698 S4) | `ionic bromley;` in `constant/thermoPhysPropDict` (twin cases `tutorials/steady/membranes/membrane30_ro_ion_basis_pitzer` and `..._bromley`: recovery 44.728 % vs 44.646 %) | seawater strength; the heat of dilution is NOT in H and its sign is unreliable (announced); not a substitute for Pitzer where mixing terms matter |
| Pitzer against Bromley on one speciated state (C698 S5) | `compareWith bromley;` in a `speciate` or `scalingScan` op (`tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side`: CaCl2 25 C +1.2 %, 60 C +4.0 %, NaCl 60 C -3.7 %) | a reading, moves no number; WARNING above 25 % on a pair above 1 % of I; opt-in (the case pins the Bromley records); nothing printed unless the model is pitzerHMW |
| speciation, pH, complexes, precipitation to saturation | `speciate` op (`choupoProps`); ionic rung `davies` (teaching) or `PitzerHMW` (a 2 mol/kg brine) | named species, a `chemistry` and `species` record per ion |
| salt in a mixed solvent (ethanol-water) | eNRTL mixed solvent (`enrtlMixedSolvent`, `enrtlMultiSalt`) | `tutorials/props/electrolyte/enrtl_mixed_nacl_ethanol_esteso`, `enrtl_multisalt_nacl_kcl` |
| sour water, acid gas over an aqueous phase | Edwards-Pitzer: `tutorials/props/electrolyte/edwards02_table7_vle` | |
| CO2 partial pressure and heat of absorption of a loaded amine (30 wt % MEA) | Austgen 1989 eNRTL set on the reactive package (`activityModel { ionic eNRTL; set Austgen1989; }`, registered as `eNRTL/Austgen1989`), op `loadedSolvent` | `tutorials/props/electrolyte/mea01_austgen1989`: model ABOVE Jou 1995 by 1.2-7x at 40 C; 120 C extrapolates three windows |
| The same amine on the Zhang, Que & Chen 2011 set (independent against Boettinger 2008 NMR speciation) | the registered key `eNRTL/Zhang2011` (`activityModel { ionic eNRTL; set Zhang2011; }`), op `loadedSolvent` with `speciesPoints` | `tutorials/props/electrolyte/mea03_zhang2011`; Theory Guide `sec:enrtl-zhang`. Stand-ins named in its README. |

Outside a Pitzer pair record's temperature window every route prints one advisory.

Ten pairs carry linear slopes (278.15-318.15 K): L_phi holds for MgCl2 at 40 C (1.4 %), misses for KCl (55 %) and Na2SO4 (365 %); stay near 25 C .

A pair may declare `tCorrelationForm temperatureSeries;`: basis words `T T2 T3 invT invT2 lnT invTminusT0 invT0minusT lnTminusT0` (pole words take `T0`), a REQUIRED `provenance.validity.temperature` and `provenance.printed`. The 25 C value is the printed form at 298.15 K; `use deviation;` marks a hybrid. Refused: a bad or repeated word, `sp_q*` or `dbeta*_dT` beside it, no span, a pole within 5 K. `pitzer_tseries_nacl_equivalence`; `sec:pitzer-temperature-forms`. Mixing records (theta, psi, lambda, zeta) take it as a LIST; never from per-isotherm values: `pitzer_tseries_mixing_identity`, `sec:pitzer-mixing-temperature`.

A Pitzer SET (`parameters/Pitzer/<Name>/set.dat`, `closed yes|no`, own A_phi): `activityModel { model pitzerHMW; set X; reason "..."; }` (op: `activitySet`, `activitySetReason`); refusals R-P1..R-P4; set solids `solids.dat` (aliases, eq-32 `lnK`, closed over solids), `complexes ( )`, `reportsPH no`; case `lowT01_toner_check` (page anchored at 298.15 K only); `sec:pitzer-parameter-sets`.

Lithium carbonate: solid `zabuyelite` (standard-state K(T), log K -3.1006 at 25 C) with the pair Li-CO3 (`origin fitted`: beta1 0.218036 - 0.0224225 (T - 298.15), beta0 = Cphi = 0 held), 293.15-363.15 K, carbonate below 0.2 mol/kg; solubility in water within 2 % of two laboratories (`lithium03_li2co3_solubility_T`, `sec:lithium-brine-pitzer-set`).  Declare a carbonate total as `HCO3` (the master), with `totalsBasis stoichiometric;` for a dissolved salt: a total written `CO3` is an inert ion, no bicarbonate, pH 7.

On `PitzerHMW` sulfate and bicarbonate ion pairs (`CaSO4aq`, ...) are NOT species and `SI_gypsum`, `SI_barite` use the set's constant: `sec:pitzer-set-complexes`.

## 2. A salt in a flowsheet: the thermo dictionary

From `tutorials/steady/evaporation/evaporator06_nacl_pitzer`, `constant/thermoPhysPropDict`:
```
recordType thermophysicalPropertySystem;  schemaVersion 1;
components ( water NaCl );
equilibrium
{ formulation electrolyteGammaPhi;
  aqueous { activityModel { model Pitzer; }  compositionBasis molality; }
  vapour  { fugacityModel idealGas; } }
caloric
{ energyBasis elementsDatum;
  aqueous { enthalpyRoute ionicReferencePlusExcess; }
  vapour  { enthalpyRoute idealGasCp; } }
```
The stream carries the SALT (`componentMolarFlows { water ...; NaCl ...; }`); the model reads the ions from the salt component's `dissociatesTo` and the `species/` records. And the unit that uses it (same case):
```
{ name evap; type evaporator; inputs ( feed saturatedSteam130C );
  outputs ( concentrated vapour condensate );
  operation { area 20.0 m2; U 2000.0 W/m2/K; } }
```
- The boiling-point rise and the dilution heat come out of the package (a calorimetrically fitted salt prints `heat of dilution`); beyond a record's `lphiValidityMax` the run announces `EXTRAPOLATED`. NaOH: `evaporator10_naoh_triple_effect`, `evaporator11_naoh_olsson_50wt`. Same salt with eNRTL: `evaporator07_nacl_enrtl`; sucrose in brine: `evaporator09_nacl_sucrose_brine`.
- `pureFluids { water { method IF97; } }` cannot be combined with a dissolved salt.
- Crystallisers on the same package: `crystalliser05_nacl_pitzer` (cooling/evaporative), `crystalliser06_nacl_antisolvent`, `crystalliser12_nacl_pitzer_antisolvent` (more: pack `solids`).
- Membranes on a brine: `osmotic { model Pitzer; ... }` with the salt's `beta0`, `beta1`, `Cphi` (required) (pack `membranes`).

## 3. A property or a speciation question: `choupoProps`

`controlDict`: `application choupoProps;`. `system/propsDict`: `operations ( { ... } );`. The simplest op, the mean activity coefficient of NaCl on a molality grid (`tutorials/props/electrolyte/pitzer02_nacl_package`):
```
operations
( { name gamma_nacl; type electrolyteActivity;
    molality { from 0.1; to 6.0; n 30; }
    output { file pitzer_nacl.csv; } } );
```
Speciation and precipitation (`type speciate;`), from `tutorials/props/electrolyte/precipitation_ro_brackish`:
```
{ name feed_eq; type speciate;
  analyticalTotals { Ca 84 mg/L; Mg 27 mg/L; Na 363 mg/L; K 12 mg/L; Cl 510 mg/L; SO4 250 mg/L; HCO3 183 mg/L; }
  pH solve;                                   // or a number
  equilibrate { minerals ( calcite gypsum ); }  // allowed to precipitate to SI = 0
  output { file feed_eq.csv; } }
```
Its `constant/thermoPhysPropDict` is the aqueous-chemistry shape, NOT `equilibrium {}`:
```
components ( water );
aqueousProperties { activityCoefficients { model Davies; referenceBasis aqueousMolality; } }
```
(`model PitzerHMW;` for brines, as in `tutorials/props/electrolyte/pitzer_seawater_verify`.) The case carries its own `constant/{chemistry,species,parameters,components}` (self-contained). Notes:
- Totals can be written stoichiometrically: `analyticalTotals { Cl 0.005 mol/kg; HCO3 $C_T; } totalsBasis stoichiometric; pH solve;` (carbonate titration: `tutorials/props/electrolyte/bjerrum01_carbonate_pH`).
- Dose to a target pH: a `titrant { Na 1; }` is added to a `speciate` op that has `totalsBasis stoichiometric;` and a numeric `pH` (the target). Each key is a master total one mole of titrant adds (`{ Na 1; }` caustic, `{ Cl 1; }` hydrochloric acid, `{ Na 2; HCO3 1; }` sodium carbonate). Diagnostics `dose` (mol/kg water), `eq_per_mol`, `pH`, `pH_residual`; optional `maximumDose`. Refused: `pH solve`, `equilibrate {}`, a titrant acting the wrong way, a target not reached within the bound, a titrant with no equivalents at the target. Case: `tutorials/props/electrolyte/titrate01_acetic_to_pH`.
- Dose a STREAM to a target pH (flowsheet, `choupoSolve`): `{ name dose01; type reagentDoser; in acidFeed; outputs ( adjusted ammoniaDose ); supplies ( ammoniaDose ); operation { pH 6.0; titrant { massComposition { NH3 0.005; water 0.995; } T 298.15 K; } maximumDose 0.05 kg/kg; } }`. The second outlet is the titrant stream the unit COMPUTES (it needs a `0/` seed file like any produced stream; `supplies` makes the plant balances count it as a feed). Needs a reactive package (`formulation electrolyteGammaPhi;` with an aqueous network); every titrant component other than water must carry `aqueousMapping`/`dissociatesTo`. `maximumDose` is mandatory (kg titrant solution per kg inlet). KPIs `dose_kg_h`, `dose_eq_h`, `dose_per_kg_inlet`, `eq_per_mol`, `pH_in`, `pH_out`, `pH_residual`. `T_out` INCLUDES the heat of the aqueous reactions (it is in this package's liquid enthalpy, C631) and is a KPI; the block prints the reaction term's change across the unit in kW. Refused: `pH solve;` (use a `mixer` and read `<outlet>.pH`), a non-liquid inlet, an answer that flashes, a wrong-way titrant, a bound not reached. Case: `tutorials/steady/flowsheets/doser01_acetic_ammonia_pH`.
- Strong titrants (reactive package): `NaOH`, `KOH`, `HCl` dose through a `reagentDoser` `titrant { massComposition { KOH 0.10; water 0.90; } T 298.15 K; }` or meet an acid in a `mixer`; priced on their ions (`doser02_acetic_koh`).
- Heat of neutralisation: the reactive package's liquid H carries `dH_r = R T^2 dlnK/dT` (printed as `[reaction heats]`), so `T_out` rises; energy report column `aqueousReactions_kW`. Held to Parker 1965 (+0.94 %): `neutralisation01_hcl_naoh_heat`. LIMIT: the package is reactive only when a weak acid or base is listed (that case lists `aceticAcid` at zero flow).
- The precipitation result is a CEILING (SI = 0), not a deposit forecast.
- Scaling over a recovery range: `type scalingScan;` (same case); softener: `tutorials/props/electrolyte/softener_brackish`; RO scaling SI only: `scaling_ro_brackish`.
- Weak and amphoteric families exist as records (acetic, formic, tartaric, citric, malic, lactic, carbonate, phosphate, borate, amines, laboratory buffers): `tutorials/props/electrolyte/citricAcid01_speciation`, `volatileAcids01_acetic_formic`, `goodsBuffers01_hepes_mes`, `aminoBuffers01_tris_glycine`, `borate01_felmyWeare`. A species name not in `data/standards/species/` is refused.
- Freezing-point depression: `type freezingPoint;` (`tutorials/props/electrolyte/fpd01_nacl_freezing`); fit to own data: `electrolyteFit` (`electrolyteFit01_nacl`).
- A hand-written Ksp or species record in `data/standards/` is a curation act; in a case it goes under `constant/` and is announced as an overlay (`tutorials/props/electrolyte/overlay01_nacl_ksp`).

## 4. Pitfalls

- Choosing Davies above about 0.5 mol/kg: it is a charge-only teaching rung; a 2 mol/kg brine needs `PitzerHMW`.
- Writing the ions as flowsheet components in a steady case: carry the SALT, let the package dissociate it (an ion-by-ion feed to a membrane couples nothing and charges the permeate).
- Expecting an NaCl enthalpy from the default report when the salt has no enthalpy datum: the run refuses and names it.
- Treating `electrolyteActivity` output as VLE: it is activity only; the VLE adapter is the `electrolyteGammaPhi` package.
- Anything above a record's temperature or molality window is an extrapolation, and is reported as one.
- Guides: Theory Guide `ch:electrolytes`, `ch:pitzer-hmw`, `ch:enrtl`, `sec:enrtl-mixed`, `sec:enrtl-multisalt`, `ch:speciation`, `ch:phase-changer` (evaporator).

<!-- RUN: the cases named above are golden-checked by bin/runTests.
     SOURCES: docs/ai/thermo.md lines 523-730; docs/ai/unit-ops.md `evaporator`; the cases named above (thermoPhysPropDict, propsDict).
-->
