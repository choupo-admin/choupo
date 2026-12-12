# C674: the EduTools home as the curricular tree

Kind: DESIGN.  Status: DESIGNED 2026-12-12, nothing built.  Written on the tree
at `ab9c2cb307` (worktree branch, after merging
`claude/choupo-simulator-new-session-s494v2`).  Decision it serves: BACKLOG row
C674, last paragraph (Vítor 12-12, on the live home: "Is it well organised? Is
this how it will stay?"; the architect: no).  Companion:
`docs/design/c674-thermodynamics-family.md` (flat families, no `parent` field;
its branch families are adopted here by id).

## 1. The reader's task

A teacher who has just been given a course he did not teach last year opens the
home and, without typing, finds the subject, sees its chapters in the order he
would teach them, and opens the first.  A student who knows the name of a
method types it and lands on the chapter.  Neither has to know which of two
orderings the page is using.

## 2. What exists today (measured)

* 128 live tools (`generated/methodTools.json`: `liveTools` 128, `registryTools`
  128; the ids agree with `METHOD_TOOLS`, checked by script).
* 11 families in `METHOD_FAMILIES` (`gui/src/ui/methods/registry.ts:329`) hold
  61: drying 6, reactors 9, adsorption 6, distillation 9, thermodynamics 4,
  mixtures 5, phase-equilibrium 2, heat 6, pressure-and-flow 8,
  absorption-extraction 4, membranes 2.  67 tools are in no family.
* The home draws one section per `discipline` (`EduToolsHome.tsx:108-113`,
  eleven in `METHOD_DISCIPLINES`, `registry.ts:137-150`), one tile per
  discipline (`EduToolsHome.tsx:62-70`), and under a family member the line
  "Part of <family>" (`EduToolsHome.tsx:187-195`).  Tools per discipline:
  Separations & phase equilibria 30, Process design & economics 16,
  Thermodynamics 15, Reaction engineering 14, Hydraulics & control 14, Property
  data & parameters 10, Flowsheeting & numerics 10, Heat transfer & energy 10,
  Process safety 5, Modelling & scale-up 2, How Choupo works 2.
* The two orders contradict: `what-is-exergy` has discipline "Thermodynamics"
  and family `heat`; the six Drying chapters are scattered among 30 cards of
  "Separations & phase equilibria"; within a section the order is the registry's
  declaration order, which is neither the level nor the teaching order.
* A family is not only a label.  Membership changes four things a builder must
  know before moving 63 tools into families:
  1. the page gains the family's chapter row (`PathBar.tsx:76-91`);
  2. the EduTools menu lists only a family's FIRST chapter
     (`MenuBar.tsx:1195`);
  3. a Find hit reads "<family> > <chapter label>" (`eduToolsIndex.ts:130-135`);
  4. `gui/tests/lessonDocument.test.ts:122-131` requires every family member's
     component to declare a lead or be a handbook chapter.  Measured: all 128
     live tools' components pass that test's own predicate today (the test's
     handbook list at line 115 names them), so no page has to be rewritten to
     join a family.
  The caption switch (`MethodsWorkspace.tsx:922-925`) and the origin words
  (`originKinds.ts:115`) read `STUDENT_WORDS_FAMILIES`, a list of ids; the new
  family ids are not on it, so those pages keep today's caption and marks.
* `discipline` is asserted by name in 70-odd per-tool test files (list in
  section 7.3), printed under each Find hit (`EduToolsFind.tsx:182`), folded
  into the search index (`eduToolsIndex.ts:149`), and is the key of the colour
  table (`sectionAccents.ts:50`), of the site catalogue's shelves
  (`bin/buildSite:368-381`) and of `docs/ai/edutools.md`
  (`bin/curate/gen_ai_edutools.py:44-45`).

**Not found in the repository:** the "nine branches" named in the title of row
C674.  The row says the synthesis file is not in the repository and lists six
proposed entries plus "How to use Choupo"; it does not list the nine.  The nine
PARTS of section 3 are this design's reading of the brief's teaching order.
The architect compares them with the synthesis before S1 starts; a difference
changes one array (`METHOD_PARTS`), nothing else.

## 3. The tree

### 3.1 Structure (three small things, no `parent` field)

* **Family**: an entry of `METHOD_FAMILIES`, as today, flat.  The array's order
  IS the teaching order.  Two optional fields are added to a family:
  `line` (one sentence of at most 110 characters, printed in the home's family
  header; `intro` stays the long text the site prints) and
  `seeAlso?: { tool: MethodToolId; why: string }[]` (chapters whose home is
  another family and which are also taught here).
* **Part**: `METHOD_PARTS: { title: string; accent: MethodDiscipline; families:
  string[] }[]`, nine headings that group the 21 families on the home, in the
  menu and in the site's catalogue.  It is a second ordered list beside the
  families, not a field on them: `?family=`, `PathBar`, `bootTool` and the
  landing's family cards do not read it (the reason the `parent` field was
  refused in the companion design, decision 1).  A family id appears in
  exactly one part.
* **Reference shelf**: `REFERENCE_SHELF: { tool: MethodToolId; label: string;
  why: string }[]`, drawn last under the title "Reference shelf".  A tool on it
  has no family (`familyOf` answers null; no chapter row is drawn).

The rule the registry test holds: every live tool is a step of exactly one
family or an entry of the shelf, never both, never neither.

### 3.2 The families in teaching order

| # | part | family id | title | chapters | of them orphans placed |
|---|---|---|---|---|---|
| 1 | Using Choupo | `how-choupo-works` | How Choupo works | 2 | 2 |
| 2 | Thermodynamics | `thermodynamics` | Thermodynamics | 5 | 1 |
| 3 | Thermodynamics | `phase-equilibrium` | Phase equilibrium | 4 | 2 |
| 4 | Thermodynamics | `mixtures` | Liquid-mixture models | 7 | 2 |
| 5 | Thermodynamics | `chemical-equilibrium` | Chemical equilibrium | 7 | 7 |
| 6 | Thermodynamics | `electrolyte-solutions` | Electrolyte solutions | 4 | 4 |
| 7 | Thermodynamics | `property-data` | Property data and regression | 5 | 5 |
| 8 | Transport | `modelling` | Modelling and scale-up | 2 | 2 |
| 9 | Transport | `pressure-and-flow` | Pressure and flow | 8 | 0 |
| 10 | Transport | `heat` | Heat | 6 | 0 |
| 11 | Separations | `distillation` | Distillation | 11 | 2 |
| 12 | Separations | `absorption-extraction` | Absorption and extraction | 4 | 0 |
| 13 | Separations | `adsorption` | Adsorption | 6 | 0 |
| 14 | Separations | `drying` | Drying | 6 | 0 |
| 15 | Separations | `membranes` | Membranes | 2 | 0 |
| 16 | Reactors | `reactors` | Reactors | 10 | 1 |
| 17 | Design and economics | `process-design` | Process design | 7 | 7 |
| 18 | Design and economics | `economics` | Economics | 8 | 8 |
| 19 | Control | `control` | Control and dynamics | 6 | 6 |
| 20 | Safety | `safety` | Process safety | 5 | 5 |
| 21 | Numerics | `numerics` | Numerics and flowsheeting | 9 | 9 |
| - | Reference shelf | `(shelf)` | Reference shelf | 4 | 4 |
| | | | total | 128 | 67 |

Ten families are new (`how-choupo-works`, `chemical-equilibrium`,
`electrolyte-solutions`, `property-data`, `modelling`, `process-design`,
`economics`, `control`, `safety`, `numerics`); five existing ones gain
chapters (thermodynamics +1, phase-equilibrium +2, mixtures +2, distillation
+2, reactors +1); six are untouched.  `chemical-equilibrium` and
`electrolyte-solutions` are branches (iii) and (iv) of the companion design
with the same ids.  `mixtures` keeps its id and is retitled "Liquid-mixture
models" (companion design, section 3.4: the title was wider than the chapters).

Why these and no fewer:

* **Process design** and **Economics** are two families, not one of fifteen: a
  design-project course teaches the plant (stages, route, equipment as bought,
  materials, layout, batch organisation) and then its money (capital,
  operating cost and cash flow, the errors, the market side); fifteen chapters
  under one door has no entry chapter that holds for all of them.
* **Property data and regression** is separate from the mixture models: its
  five chapters are about a NUMBER (where it comes from, whether it is
  consistent, how a parameter is fitted and judged), for any model.
* **Modelling and scale-up** has two chapters and stays a family: dimensional
  analysis is what the friction factor and every Nusselt correlation after it
  assume, so it stands before Pressure and flow and Heat.  Two-chapter
  families exist already (membranes, phase-equilibrium).
* **How Choupo works** is first and is the only family that is not chemical
  engineering (row C674, (ii): "its own entry beside the scientific index").

Families that the curriculum needs and that have NO page today are not in the
app (row C674: no empty branches); they are BACKLOG items (section 5):
Material and energy balances; Solid-liquid separation; Pure fluids and cycles.

### 3.3 The reference shelf

| tool | why it is on the shelf | referenced from |
|---|---|---|
| `rules-of-thumb` | an index of the Process Design Heuristics guide: looked up, not taught in sequence | Process design |
| `tree-of-chemistry` | a graph of a hundred products: looked up by product | Process design |
| `open-molecular-tools` | a catalogue of open programs with their licences | Property data and regression, Liquid-mixture models |
| `filter-press-cycle` | NOT PLACED: a teaching chapter (cake filtration) whose family, Solid-liquid separation, does not exist and would have one chapter | Drying (the cake is the dryer's feed) |

`filter-press-cycle` is the one tool of the 128 this design cannot give a
family.  It leaves the shelf the day a second solid-liquid chapter exists
(sedimentation, centrifugation); the first three stay.

## 4. Every live tool and its one home

Columns: level I/C/A (introductory, core, advanced); "discipline" and "family
today" as in the registry on `ab9c2cb307`; "home" is the family (by title) or
the shelf; "position" is the chapter number and its short label in the family
row (existing labels kept; new ones proposed); "also taught in" are the
families whose `seeAlso` names the tool.  The table is generated by a script
that asserts the 128 ids are each placed once and that no existing membership
moves.

| id | label | lv | discipline today | family today | home | position | also taught in |
|---|---|---|---|---|---|---|---|
| `case-assembly` | Assembly of a case from its dictionaries | I | How Choupo works | none | How Choupo works | 1. Case | - |
| `run-log` | The run log | I | How Choupo works | none | How Choupo works | 2. Run log | - |
| `thermodynamic-system` | System, state and balances | I | Thermodynamics | thermodynamics | Thermodynamics | 1. Balances | - |
| `what-is-temperature` | Temperature | I | Thermodynamics | thermodynamics | Thermodynamics | 2. Temperature | - |
| `thermometer-trust` | Thermometer validation | C | Thermodynamics | none | Thermodynamics | 3. Thermometry | - |
| `what-is-entropy` | Entropy | I | Thermodynamics | thermodynamics | Thermodynamics | 4. Entropy | - |
| `thermo-experiments` | Experiments in thermodynamics | I | Thermodynamics | thermodynamics | Thermodynamics | 5. Experiments | - |
| `two-roots` | Roots of a cubic equation of state | C | Separations & phase equilibria | phase-equilibrium | Phase equilibrium | 1. Cubic roots | - |
| `how-many-phases` | Phase stability and the tangent plane | A | Separations & phase equilibria | phase-equilibrium | Phase equilibrium | 2. Stability | - |
| `sle-pair` | Pair parameters from the solubility of a solid | A | Property data & parameters | none | Phase equilibrium | 3. Solid-liquid | Property data and regression, Liquid-mixture models |
| `pcsaft-theory` | PC-SAFT equation of state | A | Thermodynamics | none | Phase equilibrium | 4. PC-SAFT | - |
| `four-ways-mixture` | Mixture models by the information they require (NRTL · UNIFAC · COSMO-SAC · PC-SAFT) | A | Thermodynamics | mixtures | Liquid-mixture models | 1. Models | Phase equilibrium |
| `local-composition` | Local-composition models (Wilson · NRTL · UNIQUAC) | A | Thermodynamics | mixtures | Liquid-mixture models | 2. Local composition | - |
| `unifac-theory` | UNIFAC (activity coefficients from groups) | A | Thermodynamics | mixtures | Liquid-mixture models | 3. UNIFAC | - |
| `cosmo-sac-theory` | COSMO-SAC | A | Thermodynamics | none | Liquid-mixture models | 4. COSMO-SAC | - |
| `solvent-mixture` | Choosing a solvent, or a solvent mixture | C | Thermodynamics | none | Liquid-mixture models | 5. Solvent choice | - |
| `database-to-parameters` | Binary parameters from measured data | A | Property data & parameters | mixtures | Liquid-mixture models | 6. Regression | Property data and regression |
| `fitted-model-limits` | Validity of fitted activity-coefficient models | C | Thermodynamics | mixtures | Liquid-mixture models | 7. Validity | - |
| `standard-state` | Enthalpy, standard state and equilibrium | C | Thermodynamics | none | Chemical equilibrium | 1. Standard state | - |
| `reaction-enthalpy` | Reaction enthalpy and temperature | C | Reaction engineering | none | Chemical equilibrium | 2. Reaction enthalpy | Reactors |
| `equilibrium-landscapes` | Equilibrium composition maps and the temperature approach | C | Reaction engineering | none | Chemical equilibrium | 3. Maps | Reactors |
| `declared-pathways` | Equilibrium over declared reactions | A | Reaction engineering | none | Chemical equilibrium | 4. Declared reactions | - |
| `element-potential` | Element potentials: how a Gibbs reactor solves | A | Flowsheeting & numerics | none | Chemical equilibrium | 5. Element potentials | Numerics and flowsheeting |
| `claus-gibbs` | Gibbs equilibrium: the Claus thermal stage | A | Reaction engineering | none | Chemical equilibrium | 6. Claus furnace | - |
| `syngas` | Synthesis gas: one gas, many products | C | Reaction engineering | none | Chemical equilibrium | 7. Synthesis gas | - |
| `bjerrum` | Carbonate speciation against pH (Bjerrum) | C | Thermodynamics | none | Electrolyte solutions | 1. Speciation | - |
| `electrolyte-models` | Activity models for aqueous electrolytes | A | Property data & parameters | none | Electrolyte solutions | 2. Activity models | - |
| `salt-mixing` | Salt mixtures: Pitzer mixing parameters from ternary solubility | A | Property data & parameters | none | Electrolyte solutions | 3. Salt solubility | Property data and regression |
| `sour-water` | Sour-water stripping: speciation and the reactive column | C | Separations & phase equilibria | none | Electrolyte solutions | 4. Volatile weak electrolytes | Distillation, Absorption and extraction |
| `property-origins` | Origin of property data (measurement, correlation, Joback) | C | Property data & parameters | none | Property data and regression | 1. Origins | - |
| `property-data-sources` | Sources of property data (selection, licence, provenance) | I | Property data & parameters | none | Property data and regression | 2. Sources | - |
| `property-trust` | Consistency of property data | C | Property data & parameters | none | Property data and regression | 3. Consistency | - |
| `least-squares` | Least squares: what a fitted parameter is worth | C | Property data & parameters | none | Property data and regression | 4. Least squares | Numerics and flowsheeting |
| `sentence-to-decision` | Fitting and testing a binary pair: from a request to a decision | A | Property data & parameters | none | Property data and regression | 5. Fit and verdict | - |
| `correlation-simplicity` | Dimensional analysis and the form of correlations | I | Modelling & scale-up | none | Modelling and scale-up | 1. Dimensional analysis | - |
| `fast-and-slow` | Separation of time scales | A | Modelling & scale-up | none | Modelling and scale-up | 2. Time scales | Control and dynamics |
| `flow-in-a-line` | Flow of a fluid in a line | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 1. Line | - |
| `pump-system` | Centrifugal pump in its system | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 2. Pump | - |
| `gas-line` | Compressible flow of a gas in a pipe | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 3. Gas line | - |
| `laval-nozzle` | Compressible flow in a nozzle and the steam ejector | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 4. Nozzle and ejector | Distillation |
| `control-valve` | Control valves: installed characteristic and gain | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 5. Valve | Control and dynamics |
| `letdown` | Large pressure letdown: throttling, flashing, choked flow and cavitation | A | Hydraulics & control | pressure-and-flow | Pressure and flow | 6. Letdown | Thermodynamics, Process safety |
| `compression` | Gas compression: work, head, efficiency and staging | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 7. Compression | Thermodynamics |
| `compressor-choice` | Compressor selection | C | Hydraulics & control | pressure-and-flow | Pressure and flow | 8. Selection | Process design |
| `heat-between-two-streams` | Heat transfer between two streams | C | Heat transfer & energy | heat | Heat | 1. Two streams | - |
| `entu` | Heat exchanger rating (ε-NTU) | C | Heat transfer & energy | heat | Heat | 2. Rating | - |
| `merkel` | Cooling towers (Merkel) | C | Heat transfer & energy | heat | Heat | 3. Tower | Drying |
| `what-is-exergy` | Exergy | C | Thermodynamics | heat | Heat | 4. Exergy | Thermodynamics |
| `utilities-heat-quality` | Heating and cooling utilities | C | Heat transfer & energy | heat | Heat | 5. Utilities | Process design |
| `pinch-composite` | Pinch analysis | C | Heat transfer & energy | heat | Heat | 6. Pinch | Process design |
| `flash-operating-line` | Equilibrium flash | C | Separations & phase equilibria | distillation | Distillation | 1. Flash | Phase equilibrium |
| `glass-column` | The glass column: a distillation column seen from inside | C | Separations & phase equilibria | distillation | Distillation | 2. Glass column | - |
| `mccabe` | Distillation (McCabe-Thiele) | C | Separations & phase equilibria | distillation | Distillation | 3. McCabe-Thiele | - |
| `ponchon-savarit` | Ponchon-Savarit method | C | Separations & phase equilibria | distillation | Distillation | 4. Ponchon-Savarit | - |
| `fug` | Shortcut column design (FUG) | C | Separations & phase equilibria | distillation | Distillation | 5. Shortcut | - |
| `column-design` | Column design | C | Separations & phase equilibria | distillation | Distillation | 6. Design | Process design |
| `feed-stage` | Feed-stage location | C | Separations & phase equilibria | distillation | Distillation | 7. Feed | - |
| `rayleigh` | Batch distillation (Rayleigh) | C | Separations & phase equilibria | none | Distillation | 8. Batch | - |
| `equilibrium-or-rate-based` | Equilibrium-stage and rate-based column models | A | Separations & phase equilibria | distillation | Distillation | 9. Models | - |
| `residue-curves` | Residue curve maps (azeotropic and extractive distillation) | A | Separations & phase equilibria | none | Distillation | 10. Azeotropic | - |
| `column-network` | A network of columns | A | Separations & phase equilibria | distillation | Distillation | 11. Network | - |
| `kremser` | Stagewise absorption and stripping | C | Separations & phase equilibria | absorption-extraction | Absorption and extraction | 1. Stages | - |
| `transfer-unit` | Height of a packed column: transfer units | C | Separations & phase equilibria | absorption-extraction | Absorption and extraction | 2. Height | - |
| `one-flux-many-units` | Mass-transfer coefficients | C | Separations & phase equilibria | absorption-extraction | Absorption and extraction | 3. Coefficients | Modelling and scale-up, Membranes |
| `hunter-nash` | Liquid-liquid extraction (Hunter-Nash) | C | Separations & phase equilibria | absorption-extraction | Absorption and extraction | 4. Extraction | Phase equilibrium |
| `adsorption-isotherms` | Adsorption isotherms from laboratory data | C | Separations & phase equilibria | adsorption | Adsorption | 1. Isotherm | - |
| `batch-adsorption` | Batch adsorption in a stirred tank | C | Separations & phase equilibria | adsorption | Adsorption | 2. Batch | - |
| `breakthrough` | Fixed-bed adsorption: the breakthrough curve | C | Separations & phase equilibria | adsorption | Adsorption | 3. Bed | - |
| `lub-scaleup` | Scale-up of a fixed-bed adsorber (length of unused bed) | C | Separations & phase equilibria | adsorption | Adsorption | 4. Scale-up | - |
| `chromatography` | Elution chromatography | C | Separations & phase equilibria | adsorption | Adsorption | 5. Chromatography | - |
| `adsorbent-selection` | Selection of an adsorbent | C | Separations & phase equilibria | adsorption | Adsorption | 6. Selection | Process design |
| `drying-balance` | Moisture and heat balances of a dryer | C | Heat transfer & energy | drying | Drying | 1. Balances | - |
| `psychro` | Psychrometrics | C | Heat transfer & energy | drying | Drying | 2. Gas-side chart | - |
| `which-towel-dries-first` | Equilibrium moisture content | C | Heat transfer & energy | drying | Drying | 3. Equilibrium | - |
| `drying` | Drying curve (batch dryer) | C | Heat transfer & energy | drying | Drying | 4. Curve | - |
| `dryer-selection` | Selection of dryers | C | Separations & phase equilibria | drying | Drying | 5. Selection | Process design |
| `why-did-it-not-dry` | Dryer diagnosis | C | Separations & phase equilibria | drying | Drying | 6. Diagnosis | - |
| `membrane-separation` | The membrane as a separator | C | Separations & phase equilibria | membranes | Membranes | 1. Separator | - |
| `batch-membrane` | Batch membrane filtration (UF/NF) | C | Separations & phase equilibria | membranes | Membranes | 2. Batch filtration | - |
| `reactor-balances` | Mole and energy balances of a chemical reactor | C | Reaction engineering | reactors | Reactors | 1. Balances | - |
| `how-do-we-know-k` | Measurement of rate constants | C | Reaction engineering | reactors | Reactors | 2. Rate constants | - |
| `methane-assembly` | Assembly of a methane combustion mechanism | A | Reaction engineering | none | Reactors | 3. Mechanism | - |
| `levenspiel` | Reactor sizing: the Levenspiel plot | C | Reaction engineering | reactors | Reactors | 4. Sizing | - |
| `reactor-ladder` | Reactor models by the data available | I | Reaction engineering | reactors | Reactors | 5. Models | - |
| `approach-to-equilibrium` | Gibbs reactor and approach to equilibrium | C | Reaction engineering | reactors | Reactors | 6. Equilibrium limit | Chemical equilibrium |
| `limiting-reactant` | Limiting reactant and feed ratio in a recycle loop | I | Reaction engineering | reactors | Reactors | 7. Feed ratio | Numerics and flowsheeting |
| `vanheerden` | Multiple steady states of an adiabatic CSTR (Van Heerden) | C | Reaction engineering | reactors | Reactors | 8. Stability | Control and dynamics, Process safety |
| `thiele` | Catalyst pellet (Thiele modulus) | C | Reaction engineering | reactors | Reactors | 9. Pellet | Modelling and scale-up |
| `fluidised-beds` | Fluidised beds: minimum fluidisation, regimes and bubbles | C | Separations & phase equilibria | reactors | Reactors | 10. Fluidised bed | - |
| `front-end-loading` | Front-end loading and estimate classes | I | Process design & economics | none | Process design | 1. Stages | - |
| `route-screening` | Screening routes to a product (methanol) | C | Process design & economics | none | Process design | 2. Route | Chemical equilibrium |
| `calculated-to-bought` | From the calculated to the bought | C | Process design & economics | none | Process design | 3. Bought size | Heat |
| `materials` | Materials of construction, seals and gaskets | C | Process design & economics | none | Process design | 4. Materials | - |
| `plant-layout` | Plant layout: where each item stands, and why | C | Process design & economics | none | Process design | 5. Layout | Process safety |
| `gmp-layout` | The GMP interior of a tablet plant: rooms, air and the ways through them | C | Process design & economics | none | Process design | 6. GMP building | - |
| `campaign-plan` | Batch plant organisation: lots, campaigns and the Gantt chart | C | Process design & economics | none | Process design | 7. Batch plant | Economics |
| `plant-cost` | Capital cost of a plant | C | Process design & economics | none | Economics | 1. Capital cost | Process design |
| `plant-running-cost` | Operating cost, cash flow and break-even of a plant | C | Process design & economics | none | Economics | 2. Operating cost and cash flow | - |
| `economics-errors` | Errors in the economics of a plant | C | Process design & economics | none | Economics | 3. Errors | - |
| `site-process-price` | Where to build it, what to make, and what it sells for | C | Process design & economics | none | Economics | 4. Site and price | - |
| `demand-forecast` | Demand forecast for a drug product | C | Process design & economics | none | Economics | 5. Demand | - |
| `patent-expiry` | Patent expiry and generic entry | I | Process design & economics | none | Economics | 6. Patent expiry | - |
| `ip-strategy` | Intellectual property as competitive strategy | I | Process design & economics | none | Economics | 7. Intellectual property | - |
| `sines-pta` | Economic appraisal and project risk: lessons from the Sines PTA plant | C | Process design & economics | none | Economics | 8. Case study | - |
| `loop-placement` | Where to put a control loop | C | Hydraulics & control | none | Control and dynamics | 1. Loops | - |
| `bode` | Frequency response (Bode diagram) | C | Hydraulics & control | none | Control and dynamics | 2. Frequency response | - |
| `column-control` | Distillation column control | C | Hydraulics & control | none | Control and dynamics | 3. Column | Distillation |
| `operator-panels` | Operator panels and alarms | C | Hydraulics & control | none | Control and dynamics | 4. Panels and alarms | - |
| `fault-diagnosis` | Fault detection and diagnosis | C | Hydraulics & control | none | Control and dynamics | 5. Faults | - |
| `data-reconciliation` | Data reconciliation, and how Bayes helps | A | Hydraulics & control | none | Control and dynamics | 6. Reconciliation | Property data and regression |
| `process-safety` | Process safety: inherent safety and layers of protection | I | Process safety | none | Process safety | 1. Inherent safety | Reactors |
| `overpressure` | Designing for overpressure: scenarios, devices and relief sizing | C | Process safety | none | Process safety | 2. Relief | - |
| `bund` | Secondary containment: designing a bund | C | Process safety | none | Process safety | 3. Containment | - |
| `pool-fire` | Pool-fire radiation and the distance it sets | C | Process safety | none | Process safety | 4. Fire | - |
| `stack-dispersion` | Stack height: Gaussian plume dispersion | C | Process safety | none | Process safety | 5. Dispersion | - |
| `relaxation` | Relaxation (the first rung of recycle numerics) | C | Flowsheeting & numerics | none | Numerics and flowsheeting | 1. Relaxation | - |
| `wegstein` | Wegstein acceleration (closing a recycle) | C | Flowsheeting & numerics | none | Numerics and flowsheeting | 2. Wegstein | - |
| `tear-streams` | Tear streams (where to cut a recycle) | C | Flowsheeting & numerics | none | Numerics and flowsheeting | 3. Tears | - |
| `linear-algebra-without-pain` | Linear algebra of the Newton step | C | Flowsheeting & numerics | none | Numerics and flowsheeting | 4. Linear algebra | - |
| `stiff-chemistry` | Stiff chemical kinetics and stiff integrators | A | Flowsheeting & numerics | none | Numerics and flowsheeting | 5. Stiff integration | Reactors |
| `active-set-qp` | Quadratic programming with constraints (active set) | A | Flowsheeting & numerics | none | Numerics and flowsheeting | 6. Quadratic programme | - |
| `quasi-newton` | Quasi-Newton methods: DFP and BFGS | A | Flowsheeting & numerics | none | Numerics and flowsheeting | 7. Quasi-Newton | - |
| `optimizers` | Optimisation of a flowsheet | A | Flowsheeting & numerics | none | Numerics and flowsheeting | 8. Optimisation | - |
| `interior-point` | Interior-point method: barrier, filter and restoration | A | Flowsheeting & numerics | none | Numerics and flowsheeting | 9. Interior point | - |
| `rules-of-thumb` | Design heuristics (choosing equipment before simulating) | I | Heat transfer & energy | none | Reference shelf | 1. Design heuristics | Process design |
| `tree-of-chemistry` | The tree of chemistry: a hundred products, eleven roots | I | Process design & economics | none | Reference shelf | 2. Tree of chemistry | Process design |
| `open-molecular-tools` | From molecular structure to properties: the open tools | A | Property data & parameters | none | Reference shelf | 3. Open molecular tools | Property data and regression, Liquid-mixture models |
| `filter-press-cycle` | Cake filtration: the filter-press cycle | C | Separations & phase equilibria | none | Reference shelf | 4. Cake filtration | Drying |

No existing membership moves.  Three placements differ from the companion
design and are deliberate:

* `approach-to-equilibrium` stays in `reactors` (built 12-12 as "Equilibrium
  limit", after the companion design listed it under chemical equilibrium);
  Chemical equilibrium references it.
* `two-roots` and `pcsaft-theory` sit in `phase-equilibrium` TODAY.  The
  companion design's decision 4 sends them to a family `pure-fluids-cycles`
  whose entry (`pure-fluid-states`) does not exist; a family of two advanced
  pages with no door would be the empty branch the row forbids.  They move in
  the slice that builds that entry.
* `thermometer-trust` enters the trunk as chapter 3, beside Temperature (the
  companion design left it "outside"; under one-home it needs a home, and it is
  the measurement of the property chapter 2 defines).

The `seeAlso` lists, by family (generated from the same table):

| family | also taught here (home elsewhere) |
|---|---|
| Thermodynamics | `what-is-exergy`, `compression`, `letdown` |
| Phase equilibrium | `flash-operating-line`, `four-ways-mixture`, `hunter-nash` |
| Liquid-mixture models | `sle-pair`, `open-molecular-tools` |
| Chemical equilibrium | `approach-to-equilibrium`, `route-screening` |
| Property data and regression | `database-to-parameters`, `sle-pair`, `salt-mixing`, `open-molecular-tools`, `data-reconciliation` |
| Modelling and scale-up | `thiele`, `one-flux-many-units` |
| Heat | `calculated-to-bought` |
| Distillation | `column-control`, `sour-water`, `laval-nozzle` |
| Absorption and extraction | `sour-water` |
| Drying | `filter-press-cycle`, `merkel` |
| Membranes | `one-flux-many-units` |
| Reactors | `reaction-enthalpy`, `equilibrium-landscapes`, `stiff-chemistry`, `process-safety` |
| Process design | `rules-of-thumb`, `tree-of-chemistry`, `column-design`, `compressor-choice`, `dryer-selection`, `adsorbent-selection`, `pinch-composite`, `utilities-heat-quality`, `plant-cost` |
| Economics | `campaign-plan` |
| Control and dynamics | `control-valve`, `vanheerden`, `fast-and-slow` |
| Process safety | `letdown`, `vanheerden`, `plant-layout` |
| Numerics and flowsheeting | `element-potential`, `least-squares`, `limiting-reactant` |

Each `seeAlso` entry carries one `why` sentence written by the builder from the
referenced tool's `blurb`; the list above is the acceptance.

## 5. Entry chapters

"Reviewed" means the family's entry went through step 0 of row C674 (the two
questions: does the first figure hold for every industrial variant; does the
entry start from the physical system and its balance).  The home prints
nothing about a missing entry: the family opens on its first existing chapter
and the gap is a BACKLOG item.

| family | first chapter today | state |
|---|---|---|
| How Choupo works | `case-assembly` | exists; not reviewed |
| Thermodynamics | `thermodynamic-system` | exists, built 12-12 for C674 |
| Phase equilibrium | `two-roots` | **missing**: `phases-in-contact` (companion design 5.2; step-0 finding S1: a cubic for pure propane is a calculation device) |
| Liquid-mixture models | `four-ways-mixture` | exists; step-0 finding S2 (one sentence on f_i^L = f_i^V to add) |
| Chemical equilibrium | `standard-state` (interim) | **missing**: `reaction-equilibrium` (companion design, decision 9: must be written) |
| Electrolyte solutions | `bjerrum` (interim) | **missing**: `ionic-solutions` (companion design 5.4) |
| Property data and regression | `property-origins` | exists; not reviewed |
| Modelling and scale-up | `correlation-simplicity` | exists; not reviewed |
| Pressure and flow | `flow-in-a-line` | exists, built 12-12 for C674 |
| Heat | `heat-between-two-streams` | exists, built 12-12 for C674 |
| Distillation | `flash-operating-line` | exists; step-0 finding S2: the chapter "the column as a system" (feed, distillate, bottoms, reflux, duties, overall balances) is **missing** before McCabe-Thiele |
| Absorption and extraction | `kremser` | exists; step-0 finding S2 (dilute, physical, staged, not said at the door; extraction has no door) |
| Adsorption | `adsorption-isotherms` | exists; step-0 finding S2 (liquid, one solute) |
| Drying | `drying-balance` | exists, built 12-12 for C674 |
| Membranes | `membrane-separation` | exists, built for C674 |
| Reactors | `reactor-balances` | exists, built 12-12 for C674 |
| Process design | `front-end-loading` | exists; not reviewed.  It opens on the governance of a project (stage gates, estimate classes), not on a product and a capacity: the reviewer's first question |
| Economics | `plant-cost` | exists; not reviewed |
| Control and dynamics | `loop-placement` (interim) | **missing**: the dynamics of one tank (composition: first order; inflow against outflow: the level integrates), row C674 (i) |
| Process safety | `process-safety` | exists; row C674 (iv) names it a good entry, as a hypothesis to verify |
| Numerics and flowsheeting | `relaxation` (interim) | **missing**: F(x) = 0, the residual and the physical check, then decision variables and objective, row C674 (i) |

BACKLOG items this design produces (the architect numbers them; none is an
empty branch in the app):

1. Entry `phases-in-contact` (Phase equilibrium).  Already designed.
2. Entry `reaction-equilibrium` (Chemical equilibrium).  Already designed.
3. Entry `ionic-solutions` (Electrolyte solutions).  Already designed.
4. Entry of Control and dynamics: the tank.
5. Entry of Numerics and flowsheeting: F(x) = 0.
6. Distillation chapter "the column as a system" (step-0 S2).
7. Family Material and energy balances, entry "a tank with two feeds and one
   outlet" (row C674 (i)); no page exists, `limiting-reactant` and
   `tear-streams` would be referenced from it.
8. Family Pure fluids and cycles (companion design, branch i), which then
   receives `two-roots` and `pcsaft-theory`.
9. Family Solid-liquid separation, home of `filter-press-cycle`.
10. Step-0 review of the six unreviewed entries (How Choupo works, Property
    data, Modelling, Process design, Economics, Process safety): one reviewer,
    the two questions, each finding with page and sentence.

## 6. The home

Top to bottom, at 1200 px:

1. **Title and one sentence** (as today).
2. **Search field**, wide, focused on arrival (as today; `homeFilter.ts` and
   the Find's index are unchanged in what they match).
3. **Count line and level chips** on one row: "128 chapters in 21 subjects",
   then four chips `All`, `Introductory`, `Core`, `Advanced` (words from
   `METHOD_LEVEL_LABEL`).  A chip is a filter combined with the query by AND;
   `All` is the default.  This is the only filter on the page.
4. **Part tiles**: nine, in order, each with its count of chapters that pass
   the filter; a tile jumps to its part.  They replace the eleven discipline
   tiles and reuse their CSS (`choupo-edu-tile`) and the colour pair of the
   part's `accent`.
5. **The tree**: for each part, a heading (the part's title, its accent bar);
   under it each family as one block:
   * **family header**: the title (weight 600), the count "(n)", the `line`
     sentence, dimmed, on the same row when it fits; at the right "Start:
     <label of chapter 1>", a link to `?family=<id>` (the existing contract,
     `registry.ts` `bootTool`).
   * **chapters**: a grid of cards (3 columns from `lg`, 2 at `sm`), in family
     order, never re-sorted by level.  A card shows, in this order: the chapter
     NUMBER in the family; the tool's `label`; the level as today's small
     upper-case tag (`data-method-home-level`); the `blurb`.  Card 1 carries a
     small "Start here" mark in the part's accent.  The line "Part of <family>"
     is gone: the header says it once.
   * **also taught here**: after the cards, one dimmed line "Also in this
     subject:" followed by links, each "<label> (<home family title>)".  They
     are links, not cards, so every tool still has exactly one card on the
     page (the test of section 7.1 keeps counting one).
6. **Reference shelf**: a last part with the heading "Reference shelf", one
   sentence ("Pages that are looked up, and chapters whose subject has no
   family yet."), four cards without numbers.

**Level**: the tag on the card, and the chips.  A family's chapters are in
teaching order whatever their level; an advanced chapter in the middle of a
core family (for example `methane-assembly` in Reactors) is read as "this one
may be skipped in a first course" from its tag.  Under a level chip the cards
of other levels are not drawn; the numbers of the remaining cards do not
change (a 4 after a 2 says that a chapter is hidden).

**Search**: while a query is typed the tree stays a tree.  Families with no
match are not drawn, parts with no family are not drawn, tiles of empty parts
dim and show 0 (today's behaviour for a section).  Inside a family the cards
keep the best-first order by the Find's score (`rankByScore`, the 12-10 fix,
kept), and the families of a part are ordered by their best score, the parts
by theirs.  A tool matched only inside a lesson keeps its "→ chapter" line.
The "Also in this subject" lines are not drawn under a query.  The search
text of a tool gains its family title and its part title
(`eduToolsIndex.ts:149`, the `shelf` field), so "distillation" keeps the
eleven chapters and "safety" the five.

**Phone (390 px)**: tiles in two columns (as today); one column of cards.
128 cards in one column is about forty screens, so each family is a native
`<details>`: closed by default on a coarse pointer, showing the header (title,
count, `line`) and the "Start:" link; opening it shows the chapters as cards.
Under a query or a level chip every drawn family is open.  On a fine pointer
every family is open.  `<details>` keeps the cards in the server-rendered
markup, so the tests that count cards read the same page.

**What the page no longer has**: discipline sections, discipline tiles, "Part
of".  `HOME_START` stays null: there is no single door.

### 6.1 The menu, the picker and the Find

* `MenuBar.tsx:1194-1195` (the EduTools dropdown) lists by part: a label per
  part, under it one item per family (its title, opening chapter 1), then the
  shelf's four tools.  21 + 4 items instead of today's list.
* The tool picker in `MethodsWorkspace.tsx:834-836` groups by family in tree
  order (group = family title, items = chapters in order), then the shelf.
* `EduToolsFind.tsx:182` prints the family title where it prints the
  discipline (the shelf's tools print "Reference shelf").

### 6.2 What happens to `discipline`

It stops being shown anywhere in the app and is neither a filter nor the
arrangement.  The field STAYS in the registry through S1 to S3, for three
measured reasons: about seventy test files assert it per tool; the search
index folds it, so "process safety" or "hydraulics" typed in the field still
finds those tools; and the colour table is keyed by it (`METHOD_PARTS[i].accent`
names one of its eleven keys, so no colour is added and `gui_hex_debt.tsv`
does not move).  A filter by discipline was considered and refused: with nine
part tiles and a search that matches the part's name, a second row of eleven
chips that cut the same 128 tools another way is the overlap the owner saw.
Deleting the field is slice S4, optional, after the three surfaces (app, site,
AI page) have stopped reading it.

## 7. Tests and gates

### 7.1 Home and registry tests that change

| file | assertion today | becomes |
|---|---|---|
| `gui/tests/eduToolsHome.test.ts:82-89` | the search field comes before the first `data-method-shelf=` | before the first `data-method-family-block=` |
| `gui/tests/eduToolsHome.test.ts:90-101` | every live page once, "in its own section": one `data-method-shelf` per discipline | every live page exactly once; one `data-method-part` per part, one `data-method-family-block` per family, one `data-method-reference-shelf`; each card inside its home family's block, in family order |
| `gui/tests/eduToolsHome.test.ts:102-122` | a family member carries "Part of <family>"; no other card does | no card carries "Part of"; each family header carries `Start:` and its `?family=` link; each `seeAlso` entry is a link in its family's block and is not a second card |
| `gui/tests/eduToolsHome.test.ts:123-137` | tiles, section headings and the count line agree | part tiles, family counts and the count line agree, with and without a query and with a level chip |
| `gui/tests/eduToolsHome.test.ts:171-176` | "a section name keeps tools of that section" | kept as written (the index still folds the discipline) and a twin: a family title keeps that family's chapters |
| `gui/tests/eduToolsHome.test.ts:215-227` | the name match lists first ("psychrometric") | kept: inside the Drying block Psychrometrics comes first under that query, and Drying is the first family drawn |
| `gui/tests/eduToolsHomeTiles.test.ts:66-97` | one tile per discipline with count and anchor; under a query the count is the matches | one tile per part (`homeTiles` takes parts) |
| `gui/tests/eduToolsHomeTiles.test.ts:98-123` | every discipline has one accent, no two share one, contrast | kept (the table is unchanged); added: every part's `accent` is a key of the table and no two parts share one |
| `gui/tests/methodFamilies.test.ts:43-50` | a tool sits in at most one family | every live tool is in exactly one family or on the shelf; every `seeAlso` tool is live and has its home elsewhere; every family id is in exactly one part; `line` is at most 110 characters |
| `gui/tests/methodDisciplines.test.ts` (3 tests) | the disciplines partition the registry | unchanged until S4 (it tests the field, not the home) |
| `gui/tests/thermodynamicSystem.test.ts:362-363` | the trunk's steps and labels are exactly four | five, with `thermometer-trust` "Thermometry" third |
| `gui/tests/reactorBalances.test.ts:395-397` | the family's nine tools and labels | ten, with `methane-assembly` "Mechanism" third |
| `gui/tests/methodsChrome.test.ts:219-225` | the sources of the menu and of the chooser both call `familyOf(` | both read `METHOD_FAMILIES` in tree order (the menu through `METHOD_PARTS`) |
| `gui/tests/eduToolsCatalogueLevels.test.ts:97-108` | within a shelf the cards run introductory, core, advanced | within a family the cards run in chapter order (site, S3) |
| `gui/tests/eduToolsCatalogueLevels.test.ts:131-151` | every shelf carries its discipline's colour pair | every part carries its accent's pair (site, S3) |

Checked and NOT broken by the placements of section 4:
`methodFamilies.test.ts:65-72` (Validity stays last in mixtures: Solvent
choice is fifth), `:73-80` (phase-equilibrium still opens on Roots),
`columnNetwork.test.ts:364-365` (Network stays last), `feedStage.test.ts:396-397`
(Feed follows Design), `lavalNozzle.test.ts:235-236`,
`thermoExperiments.test.ts:331` (Experiments stays last),
`originWords.test.ts:55-60` (the new ids answer "kinds"),
`lessonDocument.test.ts:122-131` (section 2).  The assertions
`familyOf(x)?.id` in the per-tool tests hold: no membership moves.

### 7.2 Gates

* `bin/curate/check_method_tools.py:278-295` reads the home's SOURCE for the
  needles `METHOD_DISCIPLINES.map(` and `m.discipline === d`.  They become
  `METHOD_PARTS.map(` and `METHOD_FAMILIES` (the home draws from the registry,
  never from a list of its own); the arm at 278-283 (a tool's discipline is a
  declared one) stays until S4; a new arm holds the partition (family or
  shelf) on the artefact.
* `bin/curate/method_tools.mjs:247-283` emits, beside `families`, the new
  `parts`, `referenceShelf`, and each family's `line` and `seeAlso`.
* The defect these would have caught: a tool added to the registry and to no
  family is absent from the home (today it would appear on its discipline's
  shelf; after S2 nothing would draw it).

### 7.3 Tests that assert a tool's `discipline` (unchanged until S4)

adsorbentSelection, adsorptionIsotherms, approachToEquilibriumLesson,
batchMembrane, bodeLesson, bund, campaignPlan, caseAssembly, compression,
compressorChoice, controlValve, correlationSimplicityLesson,
dataReconciliationLesson, dataSourcesLesson, declaredPathwaysLesson,
dryerSelection, dryingBalance, economicsErrors, electrolyteModels,
equilibriumLandscapesLesson, equilibriumOrRateBased, fastSlow, filterPressCycle,
flashOperatingLineTool, flowInALine, fourWaysMixtureTool, frontEndLoading, gasLine,
gmpLayoutLesson, heatBetweenTwoStreams, howManyPhases, interiorPointLesson,
ipStrategy, knowK, letdown, limitingReactant, loopPlacement, lubScaleup,
materialsLesson, membraneSeparation, methaneAssembly, numericsLessons, oneFluxManyUnits,
openMolecularToolsLesson, optimizers, overpressure, patentExpiry, plantCost,
plantLayoutLesson, plantRun, poolFire, processSafety, propertyOriginsTool,
quasiNewton, reactionEnthalpy, reactorBalances, reactorLadderTool, relaxation,
routeScreeningTool, runLog, sentenceToDecision, sinesPta, siteProcessPrice,
solventMixtureLesson, stackDispersion, standardState, stiffChemistryLesson,
syngasLesson, thermodynamicSystem, treeOfChemistry, whichTowel, whyDidItNotDry
(all `gui/tests/<name>.test.ts`; found with
`grep -n "discipline).toBe" gui/tests/*.ts`).  `caseModes.test.ts` and
`propsMap.test.ts` match the word but test the Properties map, not EduTools.

## 8. Slices

Each is one Sonnet general, about 60 tool calls, in its own worktree.  S1 and
S2 land in ONE integration (after S1 alone the menu would hide every non-first
chapter of the new families behind a home that still draws disciplines).
Reach: `gui/` only for S1 and S2, so the plan is the gui tests, typecheck,
`check_method_tools`, `check_brain_fresh` and `--gui`; no case, no engine.

**S1, the registry.**  Owns `gui/src/ui/methods/registry.ts` (the ten new
families, the five extended, `line` on all 21, `seeAlso`, `METHOD_PARTS`,
`REFERENCE_SHELF`, the title of `mixtures`), `bin/curate/method_tools.mjs`,
`generated/methodTools.json`, `gui/tests/methodFamilies.test.ts`,
`thermodynamicSystem.test.ts:362-363`, `reactorBalances.test.ts:395-397`.
Acceptance: the partition test of 7.1 green; the table of section 4 equal to
the registry, checked by a test that reads both orders for three families
(distillation, numerics, economics) and the four shelf ids; full gui vitest and
typecheck; `generated/methodTools.json` regenerated; a headless capture at
390 px of `column-network` (the family row with eleven labels scrolls on one
line) and of `interior-point` (a page that gains a row), read by the architect.

**S2, the home, the menu, the picker, the Find.**  Owns
`gui/src/ui/methods/EduToolsHome.tsx`, `homeFilter.ts` (grouping by family,
the level chip), `eduToolsIndex.ts:149`, `EduToolsFind.tsx:182`,
`MenuBar.tsx:1186-1215`, `MethodsWorkspace.tsx:831-840`, the CSS of the tiles
and cards in `theme-overrides.css`, `gui/tests/eduToolsHome.test.ts`,
`eduToolsHomeTiles.test.ts`, `methodsChrome.test.ts:219-225`,
`bin/curate/check_method_tools.py:268-300`.  Acceptance: the tests of 7.1;
`check_method_tools` rc 0 and its new arm shown to fail on a registry with one
tool removed from its family; headless captures of the home at 1200 px and at
390 px (closed families), of the home at 390 px under the query
"psychrometric", and of the open menu, each read by the architect before
"done"; `docs/eduToolsGuide.tex:196-203` (the paragraph that describes
discipline shelves and "Part of") rewritten and the PDF rebuilt.

**S3, the site and the AI page.**  Owns `bin/buildSite:353-435` (catalogue by
part and family in chapter order, the level filter kept; the landing's Learn
section features the nine parts with their families' links instead of 21
family cards), `site/edutools.html` and `site/index.html` as written by it,
`bin/curate/gen_ai_edutools.py:44-60` ("Tools by subject" becomes the tree,
with each family's first chapter named), `docs/ai/edutools.md` regenerated,
`gui/tests/eduToolsCatalogueLevels.test.ts`.  Acceptance: that test;
`check_method_tools` rc 0; a capture of `site/edutools.html` at 1200 and
390 px; the capability index untouched (no capability is added).

**S4, optional, the architect decides after S3: retire `discipline`.**
Removes the field, `METHOD_DISCIPLINES`, `methodDisciplines.test.ts`, the
seventy assertions of 7.3 (each replaced by the tool's home, one line), the
`disciplines` and `sections` keys of the artefact; `SECTION_ACCENTS` is
re-keyed by part title (nine of its eleven pairs).  Mechanical and wide; not
needed for the owner to see the tree.

CLAUDE.md §3 where it applies: this is an arrangement, not a capability, so
there is no Theory Guide section and no tutorial; what applies is the EduTools
Guide paragraph (S2), `docs/ai/edutools.md` (S3) and the rebuilt PDF.  The
BRAIN row "EduTools and GUI" gains one sentence in the commit that lands S2.

## 9. Risks

* **The tree fixes an order nobody has taught from.**  The order inside the ten
  new families is this design's, read from each tool's `teaches` text, not
  from a syllabus.  Mitigation: the order is one array per family; Vítor reads
  the 1200 px capture and moves chapters by naming them.
* **Six entries are unreviewed and five are missing** (section 5).  The home
  will look complete while five families open on an interim chapter.  The
  BACKLOG items of section 5 are the record; the app says nothing.
* **A family row on 63 more pages.**  Long rows (distillation 11, reactors 10,
  numerics 9) scroll sideways on a phone (`PathBar.tsx:66`); S1's capture is
  the check.
* **The landing's Learn section** would grow from 11 to 21 family cards
  (`bin/buildSite:407-428`) if S3 lagged S1; until S3 lands the site is not
  republished from the branch.

## 10. Rejected

* **A `parent` field on a family** (a real tree in the data): refused in the
  companion design for the readers it would reach; the part list gives the
  home its second level without touching them.
* **Keeping the discipline shelves and adding a "By subject" toggle**: two
  arrangements of the same 128 cards is the defect.
* **A discipline filter**: section 6.2.
* **Sorting chapters by level inside a family**: the level is not the teaching
  order (row C674 (iii): the level does not decide what serves as an entry).
* **One family "Process design and economics"** of fifteen chapters, and one
  "Thermodynamics" of thirty-two: no entry chapter holds for all of them.
* **Empty families shown as "coming"**: row C674, point (2).
* **Lookup pages inside a family's sequence** (`rules-of-thumb` as a chapter
  of Process design): the chapter row's previous and next would walk a student
  through an index.
