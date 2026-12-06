# Pack: electrolytes (salts in water: activity, speciation, precipitation, evaporation and crystallisation of brines)

budget: 1160 words (~1860 tokens)

Read after the brief (`docs/ai/brief.md`). Two ways to meet an electrolyte: a property question (`choupoProps`, section 3) and a salt carried through a flowsheet (`choupoSolve`, section 2). Fuller grammar: `docs/ai/thermo.md` section `electrolyteGammaPhi`, `docs/ai/dict-syntax.md` (the `speciate` operation, around the HMW note). Never invent a Pitzer, eNRTL or Ksp number: pairs and constants come from the catalogue (`data/standards/parameters/Pitzer`, `data/standards/chemistry`, `data/standards/species`) or the student's cited data; "the catalogue has no pair for it" is an answer.

## 1. Which engine

| Question | Package / op | Valid for |
|---|---|---|
| gamma+- and osmotic coefficient of one salt to 6 mol/kg and off 25 C | Pitzer (`electrolyteActivity`, `pitzerActivity`) | NaCl-water: Pitzer, not eNRTL, off 25 C |
| a salt in a flowsheet (evaporator, crystalliser, membrane concentrate) | `formulation electrolyteGammaPhi;` with `activityModel { model Pitzer; }` | single salt, water volatile |
| speciation, pH, complexes, precipitation to saturation | `speciate` op (`choupoProps`); ionic rung `davies` (teaching) or `PitzerHMW` (a 2 mol/kg brine) | named species, a `chemistry` and `species` record per ion |
| salt in a mixed solvent (ethanol-water) | eNRTL mixed solvent (`enrtlMixedSolvent`, `enrtlMultiSalt`) | `tutorials/props/electrolyte/enrtl_mixed_nacl_ethanol_esteso`, `enrtl_multisalt_nacl_kcl` |
| sour water, acid gas over an aqueous phase | Edwards-Pitzer: `tutorials/props/electrolyte/edwards02_table7_vle` | |

Each Pitzer pair record has a temperature window; outside it EVERY route prints one advisory: obey it, do not quote the number as measured.

## 2. A salt in a flowsheet: the thermo dictionary

Verbatim from `tutorials/steady/evaporation/evaporator06_nacl_pitzer`, `constant/thermoPhysPropDict`:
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
- The boiling-point rise and the dilution heat come out of the package (a calorimetrically fitted salt prints `heat of dilution`); beyond a record's `lphiValidityMax` the run announces `EXTRAPOLATED`. NaOH: `tutorials/steady/evaporation/evaporator10_naoh_triple_effect`, `evaporator11_naoh_olsson_50wt`. Same salt with eNRTL: `evaporator07_nacl_enrtl`; sucrose in brine: `evaporator09_nacl_sucrose_brine`.
- `pureFluids { water { method IF97; } }` cannot be combined with a dissolved salt.
- Crystallisers on the same package: `tutorials/steady/crystallisation/crystalliser05_nacl_pitzer` (cooling/evaporative), antisolvent: `crystalliser06_nacl_antisolvent`, `crystalliser12_nacl_pitzer_antisolvent` (more: pack `solids`).
- Membranes on a brine: `osmotic { model Pitzer; }` (pack `membranes`).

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
(`model PitzerHMW;` for brines, as in `tutorials/props/electrolyte/pitzer_seawater_verify`.) The case also carries the species it uses: `constant/chemistry/<species>-formation.dat`, `constant/species`, `constant/parameters`, `constant/components` (each case is self-contained). Notes:
- Totals can be written stoichiometrically: `analyticalTotals { Cl 0.005 mol/kg; HCO3 $C_T; } totalsBasis stoichiometric; pH solve;` (carbonate titration: `tutorials/props/electrolyte/bjerrum01_carbonate_pH`).
- Dose to a target pH: add `titrant { Na 1; }` to a `speciate` op that has `totalsBasis stoichiometric;` and a numeric `pH` (the target). Each key is a master total one mole of titrant adds (`{ Na 1; }` caustic, `{ Cl 1; }` hydrochloric acid, `{ Na 2; HCO3 1; }` sodium carbonate). Diagnostics `dose` (mol/kg water), `eq_per_mol`, `pH` (solved on the dosed material), `pH_residual`. Optional `maximumDose 0.5 mol/kg;`. Refused: `pH solve`, `equilibrate {}`, a titrant acting the wrong way, a target not reached within the bound, a titrant with no equivalents at the target. Case: `tutorials/props/electrolyte/titrate01_acetic_to_pH`.
- Dose a STREAM to a target pH (flowsheet, `choupoSolve`): `{ name dose01; type reagentDoser; in acidFeed; outputs ( adjusted ammoniaDose ); supplies ( ammoniaDose ); operation { pH 6.0; titrant { massComposition { NH3 0.005; water 0.995; } T 298.15 K; } maximumDose 0.05 kg/kg; } }`. The second outlet is the titrant stream the unit COMPUTES (it needs a `0/` seed file like any produced stream; `supplies` makes the plant balances count it as a feed). Needs a reactive package (`formulation electrolyteGammaPhi;` with an aqueous network); every titrant component other than water must carry `aqueousMapping`/`dissociatesTo`. `maximumDose` is mandatory (kg titrant solution per kg inlet). KPIs `dose_kg_h`, `dose_eq_h`, `dose_per_kg_inlet`, `eq_per_mol`, `pH_in`, `pH_out`, `pH_residual`. `T_out` INCLUDES the heat of the aqueous reactions (it is in this package's liquid enthalpy, C631) and is a KPI; the block prints the reaction term's change across the unit in kW. Refused: `pH solve;` (use a `mixer` and read `<outlet>.pH`), a non-liquid inlet, an answer that flashes, a wrong-way titrant, a bound not reached. Case: `tutorials/steady/flowsheets/doser01_acetic_ammonia_pH`.
- Strong titrants on the reactive package: `NaOH`, `KOH` and `HCl` work as titrants (records carry `dissociatesTo { Na 1; OH 1; }`, `dissociatesTo { K 1; OH 1; }`, `aqueousMapping ( { species H; nu 1; } { species Cl; nu 1; } )`; `HCl` is then a wholly liquid apparent electrolyte, refused in `volatiles`); each can be the doser's titrant or a `mixer` inlet. An acid or base with a bridge and no `aqueousSpeciation` set is priced on the ION-DERIVED enthalpy leg, `sum nu (hfAq + cpAq (T - 298.15 K))` over its bridge, OH- taken from water and K_w(T); the run prints `[enthalpy rung] NaOH: ion-derived leg over Na 1 + OH 1 = ... kJ/mol`, `mixer` prints `Datum: formation (H_stream)` and the energy report is available. The titrant's ion species (`species/Na.dat`) must carry `hfAq`, else the build refuses naming the file. A neutral salt (NaCl, CaCl2) is NOT priced this way on this package. Reactors and batch units still need `standardThermochemistry` on every component.
- Reaction heats on the reactive package: the run prints `[reaction heats]`, one row per aqueous formation with `dH_r = R T^2 d ln K / dT` at 298.15 K of the K(T) it solves with (analytic record: closed-form derivative; `dH` record: that value; neither: `flat K: no heat`), then each bridged component's reference form (`aceticAcid as HAc`, `NH3 as NH3aq`). These heats ARE in the liquid enthalpy of the package: `H_liquid = sum x_i h_leg_i + H_rx`, `H_rx` = reaction progress times `dH_r`, counted from each component's reference form (a molecular acid or base from its neutral species, NaOH/KOH/HCl from their ions), a state function, so `mixer`, flashes, `heater`, `reagentDoser` and the energy report show neutralisation heat with no unit adding it; the liquid entropy carries `H_rx/T`. Zero, by rule: no bridged component present (no speciation runs), no water, a declared organic liquid (announced), solvent mole fraction below 0.5 (announced once). NOT included, announced: the activity coefficients' own enthalpy (dilute law) and the heat of solution of volatile solutes (NH3, CO2, H2S, acetic acid keep their liquid/gas datum), so a sour-water duty is not complete. A molecular component whose `aqueousMapping` matches no neutral species of the case's chemistry is refused at the build (add the neutral species' formation, or correct the mapping). Theory Guide `sec:reactive-reaction-heat`.
- Strong titrant on the reactive package: `titrant { massComposition { KOH 0.10; water 0.90; } T 298.15 K; }` in a `reagentDoser` (NaOH, KOH, HCl are priced on the ion-derived leg; their reference form is their ions, so the neutralisation heat appears when they meet the acid). `T_out` includes it. Case: `tutorials/steady/flowsheets/doser02_acetic_koh`.
- Heat of neutralisation held to a measurement: an isothermal `mixer` of HCl and NaOH in water gives Q = -15.6552 kW per kmol/h of water formed against Parker 1965 (55 835 J/mol, -15.5097 kW), +0.94 %; the energy report's last column `aqueousReactions_kW` (reactive package only) is the change of the reaction term across each unit. LIMIT: the package is recognised as reactive only when a molecular reactive component is listed (the case carries acetic acid at zero flow). Case: `tutorials/steady/flowsheets/neutralisation01_hcl_naoh_heat`.
- The precipitation result is a CEILING (SI = 0, infinite time, no nucleation barrier), not a deposit forecast.
- Scaling over a recovery range: `type scalingScan;` (same case); softener: `tutorials/props/electrolyte/softener_brackish`; RO scaling SI only: `scaling_ro_brackish`.
- Weak and amphoteric families exist as records (acetic, formic, tartaric, citric, malic, lactic, carbonate, phosphate, borate, amines, laboratory buffers): `tutorials/props/electrolyte/citricAcid01_speciation`, `volatileAcids01_acetic_formic`, `goodsBuffers01_hepes_mes`, `aminoBuffers01_tris_glycine`, `borate01_felmyWeare`. Look at which species names exist in `data/standards/species/` before writing one: a name not there is refused.
- Freezing-point depression: `type freezingPoint;` (`tutorials/props/electrolyte/fpd01_nacl_freezing`); the Pitzer fit to the student's own data: `electrolyteFit` (`tutorials/props/electrolyte/electrolyteFit01_nacl`).
- A hand-written Ksp or species record in `data/standards/` is a curation act; in a case it goes under `constant/` and is announced as an overlay (`tutorials/props/electrolyte/overlay01_nacl_ksp`).

## 4. Pitfalls

- Choosing Davies above about 0.5 mol/kg: it is a charge-only teaching rung; a 2 mol/kg brine needs `PitzerHMW`.
- Writing the ions as flowsheet components in a steady case: carry the SALT, let the package dissociate it (an ion-by-ion feed to a membrane couples nothing and charges the permeate).
- Expecting an NaCl enthalpy from the default report when the salt has no enthalpy datum: the run refuses and names it.
- Treating `electrolyteActivity` output as VLE: it is activity only; the VLE adapter is the `electrolyteGammaPhi` package.
- Anything above a record's temperature or molality window is an extrapolation: say so to the student.
- Guides: Theory Guide `ch:electrolytes`, `ch:pitzer-hmw`, `ch:enrtl`, `sec:enrtl-mixed`, `sec:enrtl-multisalt`, `ch:speciation`, `ch:phase-changer` (evaporator).

<!-- RUN: the cases named above are golden-checked by bin/runTests.
     SOURCES: docs/ai/thermo.md lines 523-730; docs/ai/unit-ops.md `evaporator`; the cases named above (thermoPhysPropDict, propsDict).
-->
