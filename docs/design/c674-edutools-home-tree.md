# C674: the EduTools home as the curricular tree

Kind: DESIGN.  Status: DESIGNED 2026-12-12, nothing built; REVISED twice the same day: to the
nine branches of the owner's synthesis, and to a recursive tree drawn before
the inventory (the architect's three amendments: sections 3.1, 3.2, 3.3 and 9).  Written on the tree
at `ab9c2cb307` (worktree branch, after merging
`claude/choupo-simulator-new-session-s494v2`).  Decision it serves: BACKLOG row
C674, last paragraph (Vítor 12-12, on the live home: "Is it well organised? Is
this how it will stay?"; the architect: no).  Companion:
`docs/design/c674-thermodynamics-family.md`; its decision "flat families, no
`parent` field" is superseded here for the index as a whole (section 3.1); its
branch families are adopted by id.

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

## 3. The tree

### 3.1 The data model: recursive, one mechanism at every depth

One hand-written home, `gui/src/ui/methods/curriculumTree.ts`:

```ts
export interface TreeNode {
  id: string;            // stable key: the URL (?node=<id>, ?family=<id>), never shown
  title: string;
  line?: string;         // one sentence, at most 110 characters, shown under the title
  entry?: MethodToolId;  // the chapter that opens this node (must be a descendant)
  sequence?: true;       // the descendants are read as ONE sequence (one chapter strip)
  children: (TreeNode | ChapterRef | ToWrite)[];   // ordered: this IS the teaching order
  seeAlso?: { tool: MethodToolId; why: string }[]; // chapters whose home is elsewhere
}
export interface ChapterRef { tool: MethodToolId; label: string; why: string }
export interface ToWrite   { toWrite: string; title: string; backlog?: string } // a chapter not written
```

* The depth is arbitrary: branch, development, family, chapter today (four
  levels at most, measured); a chapter's own sections are the next level when
  a slice wants them in the tree.  **Nothing in the code assumes a number of
  levels**: every reader walks `children`.
* **One home per tool**: a live tool is a `ChapterRef` of exactly one node.
  `seeAlso` carries the references.
* **Published** is derived, never declared: a node is published when at least
  one descendant is a `ChapterRef` of a live tool.  A node with none, and every
  `ToWrite`, stays in the file and in the generated artefact and is drawn
  NOWHERE in the published interface.
* The artefact `generated/eduToolsTree.json` is generated from this file and
  the registry by `bin/curate/method_tools.mjs` (each node with its path, its
  published flag, its chapter count, its resolved chapters; each tool with its
  home node id and its references).  The site, `docs/ai/edutools.md`, the
  gates and the BACKLOG check read the artefact; the app imports the module,
  as it imports the registry.

**How this differs from "flat families, no `parent` field"**
(`c674-thermodynamics-family.md`, decision 1, same day) and why now.  That
decision was taken for ONE family that bifurcates, with eleven families in the
registry: a `parent` field would have reached `bin/buildSite`, `PathBar`,
`method_tools.mjs` and `check_method_tools.py` to indent four names.  The
question here is another: the whole index.  Measured for this design, the
synthesis's nine branches with their developments are 63 nodes over 128
chapters, and the owner's target is every course of a department (section 9:
a thousand chapters).  Two fixed levels (part, family) would be re-cut at each
growth, and the first version of this document already needed a third ("solids
operations > solid-liquid separation").  The cost the earlier decision refused
is avoided, not paid: the flat view is DERIVED from the tree, so its readers
do not change:

* `familyOf(tool)`: the tool's nearest ancestor marked `sequence`, else the
  node that holds it.  It returns the same `MethodPath` shape (`id`, `title`,
  `intro`, `steps` = that node's descendant chapters in tree order).
* `METHOD_FAMILIES`: every published node that `familyOf` can answer, in tree
  order.  `?family=<id>` and `bootTool` keep working for every node id.
* `METHOD_PATHS` (the reading paths) are untouched.

The earlier decision's other parts stand (first equation in kg, the Gibbs
chapter, the branch order, Rankine waiting on C675).

### 3.2 The tree first (from the synthesis, before any tool is placed)

The owner's synthesis of 2026-12-10 (section 3, table "Ramo principal";
adopted that day; the file is not in the repository) gives nine branches, each
with an entry chapter and its developments.  The tree below is those nine in
that order, each development a node, with the existing families as nodes
under the development they belong to.  It was drawn without the inventory;
section 4 maps the 128 tools onto it afterwards.  "How to use Choupo" stands
beside the index, as the synthesis says, and the reference shelf after it.

Numbers in brackets are published chapters under the node.  `[to write,
hidden]` nodes and `[chapter to write]` entries are in the file and are not
drawn in the published interface; each is a BACKLOG item (section 5).

- **How Choupo works** (`how-choupo-works`, 2) -- entry `case-assembly`; beside the index, not a branch
- **1. Process formulation and balances** (`balances`)  **[to write, hidden]**
  - _entry: boundary, streams, basis, unknowns, specifications, degrees of freedom (a tank with two feeds and one outlet)_ (`process-formulation`)  **[chapter to write]**
  - **Mass, species, element and energy balances** (`balance-equations`)  **[to write, hidden]**
  - **Accumulation** (`accumulation`)  **[to write, hidden]**
  - **Recycle, purge and bypass** (`recycle-purge-bypass`)  **[to write, hidden]**
- **2. Thermodynamics** (`thermo`, 28) -- entry `thermodynamic-system`
  - **State, laws and properties** (`thermodynamics`, 5) -- entry `thermodynamic-system`
    - _Gibbs energy and chemical potential_ (`gibbs-chemical-potential`)  **[chapter to write]**
  - **Pure substances and cycles** (`pure-fluids-cycles`, 2)
    - _entry: the P-v-T surface, saturation, quality_ (`pure-fluid-states`)  **[chapter to write]**
    - _Rankine cycle (waits on C675)_ (`rankine-cycle`)  **[chapter to write]**
  - **Mixtures and phase equilibrium** (`mixtures-phase-equilibrium`, 9)
    - **Phase equilibrium** (`phase-equilibrium`, 2)
      - _entry: equal chemical potential, the first bubble of an ideal binary_ (`phases-in-contact`)  **[chapter to write]**
    - **Liquid-mixture models** (`mixtures`, 7) -- entry `four-ways-mixture`
  - **Chemical equilibrium** (`chemical-equilibrium`, 7)
    - _entry: extent of reaction and Gibbs energy_ (`reaction-equilibrium`)  **[chapter to write]**
  - **Electrolyte solutions** (`electrolyte-solutions`, 4)
    - _entry: a simple speciation with balances, electroneutrality and activities_ (`ionic-solutions`)  **[chapter to write]**
  - **Exergy** (`exergy`, 1) -- entry `what-is-exergy`
- **3. Transport phenomena** (`transport`, 2)
  - _entry: local balance, convection, molecular transport, fluxes, gradients, boundary conditions_ (`local-balance`)  **[chapter to write]**
  - **Dimensional analysis and scales** (`modelling`, 2) -- entry `correlation-simplicity`; not a development named by the synthesis
  - **Momentum** (`momentum-transport`)  **[to write, hidden]**
  - **Heat transfer** (`heat-transfer`)  **[to write, hidden]**
  - **Mass transfer** (`mass-transfer`)  **[to write, hidden]**
  - **Simultaneous transport** (`simultaneous-transport`)  **[to write, hidden]**
- **4. Reaction engineering** (`reactors`, 10) -- entry `reactor-balances`; read as one sequence
  - **Measurement of parameters** (`rate-parameters`, 1)
  - **Ideal and non-isothermal reactors** (`ideal-reactors`, 5)
  - **Catalysis** (`catalysis`, 2)
  - **Mechanisms and networks** (`reaction-mechanisms`, 1)
- **5. Unit operations** (`unit-operations`, 41)
  - _entry: feed, product specifications, the transformation wanted, the physical principle (a feed, a purity and a recovery)_ (`unit-operation-principle`)  **[chapter to write]**
  - **Fluid movement** (`pressure-and-flow`, 8) -- entry `flow-in-a-line`
  - **Heating and cooling** (`heat`, 3) -- entry `heat-between-two-streams`
  - **Separations** (`separations`, 29)
    - **Distillation** (`distillation`, 11) -- entry `flash-operating-line`
      - _the column as a system: feed, products, reflux, duties, overall balances_ (`column-as-a-system`)  **[chapter to write]**
    - **Absorption and extraction** (`absorption-extraction`, 4) -- entry `kremser`
    - **Adsorption** (`adsorption`, 6) -- entry `adsorption-isotherms`
    - **Drying** (`drying`, 6) -- entry `drying-balance`
    - **Membranes** (`membranes`, 2) -- entry `membrane-separation`
  - **Phase contacting** (`phase-contacting`)  **[to write, hidden]**
  - **Operations with solids** (`solids-operations`, 1)
    - **Solid-liquid separation** (`solid-liquid-separation`, 1)
- **6. Synthesis, design and economics of processes** (`design-economics`, 17)
  - _entry: from the product and the capacity to the route, the integration and the investment decision_ (`product-to-investment`)  **[chapter to write]**
  - **Synthesis** (`process-synthesis`, 1)
  - **Energy integration** (`energy-integration`, 2)
  - **Sizing and commercial selection** (`sizing-selection`, 1)
  - **Layout and materials** (`layout-materials`, 3)
  - **Batches** (`batch-plants`, 1)
  - **Costs and risk** (`economics`, 9)
- **7. Dynamics, instrumentation and control** (`control`, 6)
  - _entry: response to a disturbance, measurement, effect of the manipulated variable (the tank of the balances)_ (`tank-response`)  **[chapter to write]**
  - **Identification** (`identification`)  **[to write, hidden]**
  - **Instrumentation** (`instrumentation`)  **[to write, hidden]**
  - **Loops** (`control-loops`, 2)
  - **Interaction and stability** (`interaction-stability`, 1)
  - **Alarms and diagnosis** (`alarms-diagnosis`, 3)
- **8. Process safety** (`safety`, 5) -- entry `process-safety`
  - **Inherent safety** (`inherent-safety`, 1) -- entry `process-safety`
  - **Scenarios and layers of protection** (`scenarios-layers`)  **[to write, hidden]**
  - **Overpressure** (`overpressure-relief`, 1)
  - **Fire and dispersion** (`fire-dispersion`, 2)
  - **Containment** (`containment`, 1)
- **9. Computational methods and data** (`computation-data`, 14)
  - _entry: from equations and measurements to a verifiable result; F(x) = 0, residual, error, convergence_ (`equations-to-result`)  **[chapter to write]**
  - **Properties and estimation** (`property-estimation`, 3)
  - **Regression and validation** (`regression-validation`, 2)
  - **Algebraic and differential equations** (`equations`, 2)
  - **Flowsheets** (`flowsheets`, 3)
  - **Optimisation** (`optimisation`, 4)
- **Reference shelf** (`reference`, 3) -- look-up pages only

Measured on this tree: 63 nodes under the root, 51 published, 12 to write;
13 chapters to write; a chapter is at depth 4 at most (Unit operations >
Separations > Drying > chapter).  Published chapters per branch: balances 0,
thermodynamics 28, transport 2, reaction engineering 10, unit operations 41,
design and economics 17, control 6, safety 5, computation and data 14; beside
the index 2; reference shelf 3.  Total 128.

What following the synthesis costs, said before it is seen on a screen:

* **Branch 1 is not drawn.**  It has no chapter.  It is the synthesis's first
  priority (its step 5) and the first BACKLOG item of section 5.
  `limiting-reactant` (the ratios of a recycle loop) is the nearest page; it
  stays in Reaction engineering, where its entry chapter links it by name
  (`gui/tests/reactorBalances.test.ts:207-213`), and is the first reference
  `recycle-purge-bypass` gets when it has a chapter.
* **Branch 3 has two chapters**, in a node the synthesis does not name
  (dimensional analysis and scales).  The equipment is in branch 5, as the
  synthesis rules.  Two pages are on the border and are NOT moved:
  `heat-between-two-streams` (the wall between two fluids, U before UA, which
  the synthesis's section 5 lists under heat transfer) is the entry of Heating
  and cooling, built on 12-12 to cure that family's S1 defect; moving it would
  put the defect back.  `one-flux-many-units` (film and overall coefficients)
  is chapter 3 of Absorption and extraction.  Both are referenced from branch
  3 and are the first candidates when `heat-transfer` and `mass-transfer` get
  their entries.
* **Branch 5 holds 41 of 128.**  The interface shows one level at a time
  (section 6), so the reader sees five developments, then five separations,
  then the chapters.
* **Single-chapter nodes exist** (Exergy, Synthesis, Batches, Containment,
  Solid-liquid separation and others): the tree says where the next chapter
  goes.  The interface draws such a node as its one chapter (section 6).
* **Four memberships move** from where the registry has them today (tests in
  section 7.1): `two-roots` from `phase-equilibrium` to `pure-fluids-cycles`
  (companion design, decision 4, now possible because a node needs no
  entry to exist); `what-is-exergy` from `heat` to `exergy` (a development of
  branch 2 in the synthesis); `pinch-composite` and `utilities-heat-quality`
  from `heat` to `energy-integration` (branch 6 in the synthesis).  Heating and
  cooling keeps three chapters and references the three that left.
  `STUDENT_WORDS_FAMILIES` (`originKinds.ts`) gains `pure-fluids-cycles`,
  `exergy` and `energy-integration` so those four pages keep their origin
  words and caption.

### 3.3 The reference shelf: look-up only

| tool | why it is looked up, not taught in sequence | referenced from |
|---|---|---|
| `rules-of-thumb` | the index of the Process Design Heuristics guide | Sizing and commercial selection |
| `tree-of-chemistry` | a graph of a hundred products, entered by product | Synthesis |
| `open-molecular-tools` | a catalogue of open programs with their licences | Properties and estimation, Liquid-mixture models |

A tool that fits no node is not shelved: it shows a node the tree lacks.
`filter-press-cycle` is the case: its home is Unit operations > Operations
with solids > Solid-liquid separation, the only published chapter of that
node.

## 4. The inventory mapped onto the tree

All 128 live tools, in tree order.  Columns: level I/C/A; "discipline" and
"family today" as in the registry on `ab9c2cb307`; "home" is the path of the
node and its id; "position" is the chapter's number in that node and its
short label (existing labels kept, new ones proposed); "also in" are the
nodes whose `seeAlso` names the tool.  Generated by a script that asserts
every id is placed exactly once, every reference points to a published node
other than the home, and lists the memberships that move (the four of 3.2).
Every one of the 67 tools that had no family has a node; none is unplaced.

| id | label | lv | discipline today | family today | home (node id) | position | also in |
|---|---|---|---|---|---|---|---|
| `case-assembly` | Assembly of a case from its dictionaries | I | How Choupo works | none | How Choupo works (`how-choupo-works`) | 1. Case | - |
| `run-log` | The run log | I | How Choupo works | none | How Choupo works (`how-choupo-works`) | 2. Run log | - |
| `thermodynamic-system` | System, state and balances | I | Thermodynamics | thermodynamics | Thermodynamics > State, laws and properties (`thermodynamics`) | 1. Balances | - |
| `what-is-temperature` | Temperature | I | Thermodynamics | thermodynamics | Thermodynamics > State, laws and properties (`thermodynamics`) | 2. Temperature | - |
| `thermometer-trust` | Thermometer validation | C | Thermodynamics | none | Thermodynamics > State, laws and properties (`thermodynamics`) | 3. Thermometry | - |
| `what-is-entropy` | Entropy | I | Thermodynamics | thermodynamics | Thermodynamics > State, laws and properties (`thermodynamics`) | 4. Entropy | - |
| `thermo-experiments` | Experiments in thermodynamics | I | Thermodynamics | thermodynamics | Thermodynamics > State, laws and properties (`thermodynamics`) | 5. Experiments | - |
| `two-roots` | Roots of a cubic equation of state | C | Separations & phase equilibria | phase-equilibrium | Thermodynamics > Pure substances and cycles (`pure-fluids-cycles`) | 1. Cubic roots | `phase-equilibrium` |
| `pcsaft-theory` | PC-SAFT equation of state | A | Thermodynamics | none | Thermodynamics > Pure substances and cycles (`pure-fluids-cycles`) | 2. PC-SAFT | - |
| `how-many-phases` | Phase stability and the tangent plane | A | Separations & phase equilibria | phase-equilibrium | Thermodynamics > Mixtures and phase equilibrium > Phase equilibrium (`phase-equilibrium`) | 1. Stability | - |
| `sle-pair` | Pair parameters from the solubility of a solid | A | Property data & parameters | none | Thermodynamics > Mixtures and phase equilibrium > Phase equilibrium (`phase-equilibrium`) | 2. Solid-liquid | `regression-validation` |
| `four-ways-mixture` | Mixture models by the information they require (NRTL · UNIFAC · COSMO-SAC · PC-SAFT) | A | Thermodynamics | mixtures | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 1. Models | - |
| `local-composition` | Local-composition models (Wilson · NRTL · UNIQUAC) | A | Thermodynamics | mixtures | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 2. Local composition | - |
| `unifac-theory` | UNIFAC (activity coefficients from groups) | A | Thermodynamics | mixtures | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 3. UNIFAC | - |
| `cosmo-sac-theory` | COSMO-SAC | A | Thermodynamics | none | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 4. COSMO-SAC | - |
| `solvent-mixture` | Choosing a solvent, or a solvent mixture | C | Thermodynamics | none | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 5. Solvent choice | - |
| `database-to-parameters` | Binary parameters from measured data | A | Property data & parameters | mixtures | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 6. Regression | `regression-validation` |
| `fitted-model-limits` | Validity of fitted activity-coefficient models | C | Thermodynamics | mixtures | Thermodynamics > Mixtures and phase equilibrium > Liquid-mixture models (`mixtures`) | 7. Validity | - |
| `standard-state` | Enthalpy, standard state and equilibrium | C | Thermodynamics | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 1. Standard state | - |
| `reaction-enthalpy` | Reaction enthalpy and temperature | C | Reaction engineering | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 2. Reaction enthalpy | `ideal-reactors` |
| `equilibrium-landscapes` | Equilibrium composition maps and the temperature approach | C | Reaction engineering | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 3. Maps | `ideal-reactors` |
| `declared-pathways` | Equilibrium over declared reactions | A | Reaction engineering | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 4. Declared reactions | - |
| `element-potential` | Element potentials: how a Gibbs reactor solves | A | Flowsheeting & numerics | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 5. Element potentials | `equations` |
| `claus-gibbs` | Gibbs equilibrium: the Claus thermal stage | A | Reaction engineering | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 6. Claus furnace | - |
| `syngas` | Synthesis gas: one gas, many products | C | Reaction engineering | none | Thermodynamics > Chemical equilibrium (`chemical-equilibrium`) | 7. Synthesis gas | - |
| `bjerrum` | Carbonate speciation against pH (Bjerrum) | C | Thermodynamics | none | Thermodynamics > Electrolyte solutions (`electrolyte-solutions`) | 1. Speciation | - |
| `electrolyte-models` | Activity models for aqueous electrolytes | A | Property data & parameters | none | Thermodynamics > Electrolyte solutions (`electrolyte-solutions`) | 2. Activity models | - |
| `salt-mixing` | Salt mixtures: Pitzer mixing parameters from ternary solubility | A | Property data & parameters | none | Thermodynamics > Electrolyte solutions (`electrolyte-solutions`) | 3. Salt solubility | `regression-validation` |
| `sour-water` | Sour-water stripping: speciation and the reactive column | C | Separations & phase equilibria | none | Thermodynamics > Electrolyte solutions (`electrolyte-solutions`) | 4. Volatile weak electrolytes | `distillation`, `absorption-extraction` |
| `what-is-exergy` | Exergy | C | Thermodynamics | heat | Thermodynamics > Exergy (`exergy`) | 1. Exergy | `heat`, `energy-integration` |
| `correlation-simplicity` | Dimensional analysis and the form of correlations | I | Modelling & scale-up | none | Transport phenomena > Dimensional analysis and scales (`modelling`) | 1. Dimensional analysis | - |
| `fast-and-slow` | Separation of time scales | A | Modelling & scale-up | none | Transport phenomena > Dimensional analysis and scales (`modelling`) | 2. Time scales | `interaction-stability` |
| `reactor-balances` | Mole and energy balances of a chemical reactor | C | Reaction engineering | reactors | Reaction engineering (`reactors`) | 1. Balances | - |
| `how-do-we-know-k` | Measurement of rate constants | C | Reaction engineering | reactors | Reaction engineering > Measurement of parameters (`rate-parameters`) | 1. Rate constants | - |
| `levenspiel` | Reactor sizing: the Levenspiel plot | C | Reaction engineering | reactors | Reaction engineering > Ideal and non-isothermal reactors (`ideal-reactors`) | 1. Sizing | - |
| `reactor-ladder` | Reactor models by the data available | I | Reaction engineering | reactors | Reaction engineering > Ideal and non-isothermal reactors (`ideal-reactors`) | 2. Models | - |
| `approach-to-equilibrium` | Gibbs reactor and approach to equilibrium | C | Reaction engineering | reactors | Reaction engineering > Ideal and non-isothermal reactors (`ideal-reactors`) | 3. Equilibrium limit | `chemical-equilibrium` |
| `limiting-reactant` | Limiting reactant and feed ratio in a recycle loop | I | Reaction engineering | reactors | Reaction engineering > Ideal and non-isothermal reactors (`ideal-reactors`) | 4. Feed ratio | `flowsheets` |
| `vanheerden` | Multiple steady states of an adiabatic CSTR (Van Heerden) | C | Reaction engineering | reactors | Reaction engineering > Ideal and non-isothermal reactors (`ideal-reactors`) | 5. Stability | `interaction-stability`, `inherent-safety` |
| `thiele` | Catalyst pellet (Thiele modulus) | C | Reaction engineering | reactors | Reaction engineering > Catalysis (`catalysis`) | 1. Pellet | `modelling` |
| `fluidised-beds` | Fluidised beds: minimum fluidisation, regimes and bubbles | C | Separations & phase equilibria | reactors | Reaction engineering > Catalysis (`catalysis`) | 2. Fluidised bed | `solid-liquid-separation` |
| `methane-assembly` | Assembly of a methane combustion mechanism | A | Reaction engineering | none | Reaction engineering > Mechanisms and networks (`reaction-mechanisms`) | 1. Mechanism | - |
| `flow-in-a-line` | Flow of a fluid in a line | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 1. Line | `modelling` |
| `pump-system` | Centrifugal pump in its system | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 2. Pump | - |
| `gas-line` | Compressible flow of a gas in a pipe | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 3. Gas line | - |
| `laval-nozzle` | Compressible flow in a nozzle and the steam ejector | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 4. Nozzle and ejector | `distillation` |
| `control-valve` | Control valves: installed characteristic and gain | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 5. Valve | `control-loops` |
| `letdown` | Large pressure letdown: throttling, flashing, choked flow and cavitation | A | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 6. Letdown | `pure-fluids-cycles`, `overpressure-relief` |
| `compression` | Gas compression: work, head, efficiency and staging | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 7. Compression | `pure-fluids-cycles` |
| `compressor-choice` | Compressor selection | C | Hydraulics & control | pressure-and-flow | Unit operations > Fluid movement (`pressure-and-flow`) | 8. Selection | `sizing-selection` |
| `heat-between-two-streams` | Heat transfer between two streams | C | Heat transfer & energy | heat | Unit operations > Heating and cooling (`heat`) | 1. Two streams | `modelling` |
| `entu` | Heat exchanger rating (ε-NTU) | C | Heat transfer & energy | heat | Unit operations > Heating and cooling (`heat`) | 2. Rating | - |
| `merkel` | Cooling towers (Merkel) | C | Heat transfer & energy | heat | Unit operations > Heating and cooling (`heat`) | 3. Tower | - |
| `flash-operating-line` | Equilibrium flash | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 1. Flash | `phase-equilibrium` |
| `glass-column` | The glass column: a distillation column seen from inside | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 2. Glass column | - |
| `mccabe` | Distillation (McCabe-Thiele) | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 3. McCabe-Thiele | - |
| `ponchon-savarit` | Ponchon-Savarit method | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 4. Ponchon-Savarit | - |
| `fug` | Shortcut column design (FUG) | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 5. Shortcut | - |
| `column-design` | Column design | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 6. Design | `sizing-selection` |
| `feed-stage` | Feed-stage location | C | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 7. Feed | - |
| `rayleigh` | Batch distillation (Rayleigh) | C | Separations & phase equilibria | none | Unit operations > Separations > Distillation (`distillation`) | 8. Batch | - |
| `equilibrium-or-rate-based` | Equilibrium-stage and rate-based column models | A | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 9. Models | - |
| `residue-curves` | Residue curve maps (azeotropic and extractive distillation) | A | Separations & phase equilibria | none | Unit operations > Separations > Distillation (`distillation`) | 10. Azeotropic | - |
| `column-network` | A network of columns | A | Separations & phase equilibria | distillation | Unit operations > Separations > Distillation (`distillation`) | 11. Network | - |
| `kremser` | Stagewise absorption and stripping | C | Separations & phase equilibria | absorption-extraction | Unit operations > Separations > Absorption and extraction (`absorption-extraction`) | 1. Stages | - |
| `transfer-unit` | Height of a packed column: transfer units | C | Separations & phase equilibria | absorption-extraction | Unit operations > Separations > Absorption and extraction (`absorption-extraction`) | 2. Height | - |
| `one-flux-many-units` | Mass-transfer coefficients | C | Separations & phase equilibria | absorption-extraction | Unit operations > Separations > Absorption and extraction (`absorption-extraction`) | 3. Coefficients | `modelling`, `membranes` |
| `hunter-nash` | Liquid-liquid extraction (Hunter-Nash) | C | Separations & phase equilibria | absorption-extraction | Unit operations > Separations > Absorption and extraction (`absorption-extraction`) | 4. Extraction | `phase-equilibrium` |
| `adsorption-isotherms` | Adsorption isotherms from laboratory data | C | Separations & phase equilibria | adsorption | Unit operations > Separations > Adsorption (`adsorption`) | 1. Isotherm | - |
| `batch-adsorption` | Batch adsorption in a stirred tank | C | Separations & phase equilibria | adsorption | Unit operations > Separations > Adsorption (`adsorption`) | 2. Batch | - |
| `breakthrough` | Fixed-bed adsorption: the breakthrough curve | C | Separations & phase equilibria | adsorption | Unit operations > Separations > Adsorption (`adsorption`) | 3. Bed | - |
| `lub-scaleup` | Scale-up of a fixed-bed adsorber (length of unused bed) | C | Separations & phase equilibria | adsorption | Unit operations > Separations > Adsorption (`adsorption`) | 4. Scale-up | - |
| `chromatography` | Elution chromatography | C | Separations & phase equilibria | adsorption | Unit operations > Separations > Adsorption (`adsorption`) | 5. Chromatography | - |
| `adsorbent-selection` | Selection of an adsorbent | C | Separations & phase equilibria | adsorption | Unit operations > Separations > Adsorption (`adsorption`) | 6. Selection | `sizing-selection` |
| `drying-balance` | Moisture and heat balances of a dryer | C | Heat transfer & energy | drying | Unit operations > Separations > Drying (`drying`) | 1. Balances | - |
| `psychro` | Psychrometrics | C | Heat transfer & energy | drying | Unit operations > Separations > Drying (`drying`) | 2. Gas-side chart | `heat` |
| `which-towel-dries-first` | Equilibrium moisture content | C | Heat transfer & energy | drying | Unit operations > Separations > Drying (`drying`) | 3. Equilibrium | - |
| `drying` | Drying curve (batch dryer) | C | Heat transfer & energy | drying | Unit operations > Separations > Drying (`drying`) | 4. Curve | - |
| `dryer-selection` | Selection of dryers | C | Separations & phase equilibria | drying | Unit operations > Separations > Drying (`drying`) | 5. Selection | `sizing-selection` |
| `why-did-it-not-dry` | Dryer diagnosis | C | Separations & phase equilibria | drying | Unit operations > Separations > Drying (`drying`) | 6. Diagnosis | - |
| `membrane-separation` | The membrane as a separator | C | Separations & phase equilibria | membranes | Unit operations > Separations > Membranes (`membranes`) | 1. Separator | - |
| `batch-membrane` | Batch membrane filtration (UF/NF) | C | Separations & phase equilibria | membranes | Unit operations > Separations > Membranes (`membranes`) | 2. Batch filtration | - |
| `filter-press-cycle` | Cake filtration: the filter-press cycle | C | Separations & phase equilibria | none | Unit operations > Operations with solids > Solid-liquid separation (`solid-liquid-separation`) | 1. Filter press | `drying` |
| `route-screening` | Screening routes to a product (methanol) | C | Process design & economics | none | Synthesis, design and economics of processes > Synthesis (`process-synthesis`) | 1. Route | `chemical-equilibrium` |
| `utilities-heat-quality` | Heating and cooling utilities | C | Heat transfer & energy | heat | Synthesis, design and economics of processes > Energy integration (`energy-integration`) | 1. Utilities | `heat` |
| `pinch-composite` | Pinch analysis | C | Heat transfer & energy | heat | Synthesis, design and economics of processes > Energy integration (`energy-integration`) | 2. Pinch | `heat` |
| `calculated-to-bought` | From the calculated to the bought | C | Process design & economics | none | Synthesis, design and economics of processes > Sizing and commercial selection (`sizing-selection`) | 1. Bought size | - |
| `materials` | Materials of construction, seals and gaskets | C | Process design & economics | none | Synthesis, design and economics of processes > Layout and materials (`layout-materials`) | 1. Materials | - |
| `plant-layout` | Plant layout: where each item stands, and why | C | Process design & economics | none | Synthesis, design and economics of processes > Layout and materials (`layout-materials`) | 2. Layout | `containment` |
| `gmp-layout` | The GMP interior of a tablet plant: rooms, air and the ways through them | C | Process design & economics | none | Synthesis, design and economics of processes > Layout and materials (`layout-materials`) | 3. GMP building | - |
| `campaign-plan` | Batch plant organisation: lots, campaigns and the Gantt chart | C | Process design & economics | none | Synthesis, design and economics of processes > Batches (`batch-plants`) | 1. Batch plant | `economics` |
| `front-end-loading` | Front-end loading and estimate classes | I | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 1. Stages and estimate classes | - |
| `plant-cost` | Capital cost of a plant | C | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 2. Capital cost | - |
| `plant-running-cost` | Operating cost, cash flow and break-even of a plant | C | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 3. Operating cost and cash flow | - |
| `economics-errors` | Errors in the economics of a plant | C | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 4. Errors | - |
| `site-process-price` | Where to build it, what to make, and what it sells for | C | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 5. Site and price | - |
| `demand-forecast` | Demand forecast for a drug product | C | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 6. Demand | - |
| `patent-expiry` | Patent expiry and generic entry | I | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 7. Patent expiry | - |
| `ip-strategy` | Intellectual property as competitive strategy | I | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 8. Intellectual property | - |
| `sines-pta` | Economic appraisal and project risk: lessons from the Sines PTA plant | C | Process design & economics | none | Synthesis, design and economics of processes > Costs and risk (`economics`) | 9. Case study | - |
| `loop-placement` | Where to put a control loop | C | Hydraulics & control | none | Dynamics, instrumentation and control > Loops (`control-loops`) | 1. Loops | - |
| `column-control` | Distillation column control | C | Hydraulics & control | none | Dynamics, instrumentation and control > Loops (`control-loops`) | 2. Column | `distillation` |
| `bode` | Frequency response (Bode diagram) | C | Hydraulics & control | none | Dynamics, instrumentation and control > Interaction and stability (`interaction-stability`) | 1. Frequency response | - |
| `operator-panels` | Operator panels and alarms | C | Hydraulics & control | none | Dynamics, instrumentation and control > Alarms and diagnosis (`alarms-diagnosis`) | 1. Panels and alarms | - |
| `fault-diagnosis` | Fault detection and diagnosis | C | Hydraulics & control | none | Dynamics, instrumentation and control > Alarms and diagnosis (`alarms-diagnosis`) | 2. Faults | - |
| `data-reconciliation` | Data reconciliation, and how Bayes helps | A | Hydraulics & control | none | Dynamics, instrumentation and control > Alarms and diagnosis (`alarms-diagnosis`) | 3. Reconciliation | `regression-validation` |
| `process-safety` | Process safety: inherent safety and layers of protection | I | Process safety | none | Process safety > Inherent safety (`inherent-safety`) | 1. Inherent safety | `ideal-reactors` |
| `overpressure` | Designing for overpressure: scenarios, devices and relief sizing | C | Process safety | none | Process safety > Overpressure (`overpressure-relief`) | 1. Relief | - |
| `pool-fire` | Pool-fire radiation and the distance it sets | C | Process safety | none | Process safety > Fire and dispersion (`fire-dispersion`) | 1. Pool fire | - |
| `stack-dispersion` | Stack height: Gaussian plume dispersion | C | Process safety | none | Process safety > Fire and dispersion (`fire-dispersion`) | 2. Dispersion | - |
| `bund` | Secondary containment: designing a bund | C | Process safety | none | Process safety > Containment (`containment`) | 1. Bund | - |
| `property-origins` | Origin of property data (measurement, correlation, Joback) | C | Property data & parameters | none | Computational methods and data > Properties and estimation (`property-estimation`) | 1. Origins | - |
| `property-data-sources` | Sources of property data (selection, licence, provenance) | I | Property data & parameters | none | Computational methods and data > Properties and estimation (`property-estimation`) | 2. Sources | - |
| `property-trust` | Consistency of property data | C | Property data & parameters | none | Computational methods and data > Properties and estimation (`property-estimation`) | 3. Consistency | - |
| `least-squares` | Least squares: what a fitted parameter is worth | C | Property data & parameters | none | Computational methods and data > Regression and validation (`regression-validation`) | 1. Least squares | - |
| `sentence-to-decision` | Fitting and testing a binary pair: from a request to a decision | A | Property data & parameters | none | Computational methods and data > Regression and validation (`regression-validation`) | 2. Fit and verdict | - |
| `linear-algebra-without-pain` | Linear algebra of the Newton step | C | Flowsheeting & numerics | none | Computational methods and data > Algebraic and differential equations (`equations`) | 1. Linear algebra | - |
| `stiff-chemistry` | Stiff chemical kinetics and stiff integrators | A | Flowsheeting & numerics | none | Computational methods and data > Algebraic and differential equations (`equations`) | 2. Stiff integration | `reaction-mechanisms` |
| `relaxation` | Relaxation (the first rung of recycle numerics) | C | Flowsheeting & numerics | none | Computational methods and data > Flowsheets (`flowsheets`) | 1. Relaxation | - |
| `wegstein` | Wegstein acceleration (closing a recycle) | C | Flowsheeting & numerics | none | Computational methods and data > Flowsheets (`flowsheets`) | 2. Wegstein | - |
| `tear-streams` | Tear streams (where to cut a recycle) | C | Flowsheeting & numerics | none | Computational methods and data > Flowsheets (`flowsheets`) | 3. Tears | - |
| `active-set-qp` | Quadratic programming with constraints (active set) | A | Flowsheeting & numerics | none | Computational methods and data > Optimisation (`optimisation`) | 1. Quadratic programme | - |
| `quasi-newton` | Quasi-Newton methods: DFP and BFGS | A | Flowsheeting & numerics | none | Computational methods and data > Optimisation (`optimisation`) | 2. Quasi-Newton | - |
| `optimizers` | Optimisation of a flowsheet | A | Flowsheeting & numerics | none | Computational methods and data > Optimisation (`optimisation`) | 3. Optimisation | - |
| `interior-point` | Interior-point method: barrier, filter and restoration | A | Flowsheeting & numerics | none | Computational methods and data > Optimisation (`optimisation`) | 4. Interior point | - |
| `rules-of-thumb` | Design heuristics (choosing equipment before simulating) | I | Heat transfer & energy | none | Reference shelf (`reference`) | 1. Design heuristics | `sizing-selection` |
| `tree-of-chemistry` | The tree of chemistry: a hundred products, eleven roots | I | Process design & economics | none | Reference shelf (`reference`) | 2. Tree of chemistry | `process-synthesis` |
| `open-molecular-tools` | From molecular structure to properties: the open tools | A | Property data & parameters | none | Reference shelf (`reference`) | 3. Open molecular tools | `property-estimation`, `mixtures` |

Placements that are judgements, for the architect to overturn by naming them:
`thermometer-trust` in the trunk beside Temperature; `standard-state` first in
Chemical equilibrium (companion decision 6); `approach-to-equilibrium` with
the reactors (built there on 12-12), referenced from Chemical equilibrium;
`syngas` and `claus-gibbs` as the worked instances of Chemical equilibrium;
`solvent-mixture` among the liquid-mixture models; `front-end-loading` first
under Costs and risk (estimate classes); `column-control` under Loops,
referenced from Distillation; `data-reconciliation` under Alarms and
diagnosis; `sour-water` under Electrolyte solutions, referenced from
Distillation and Absorption.

The `seeAlso` lists by node (generated from the same table):

| node | also taught here (home elsewhere) |
|---|---|
| `pure-fluids-cycles` | `compression`, `letdown` |
| `phase-equilibrium` | `flash-operating-line`, `hunter-nash`, `two-roots` |
| `mixtures` | `open-molecular-tools` |
| `chemical-equilibrium` | `approach-to-equilibrium`, `route-screening` |
| `modelling` | `thiele`, `flow-in-a-line`, `heat-between-two-streams`, `one-flux-many-units` |
| `ideal-reactors` | `reaction-enthalpy`, `equilibrium-landscapes`, `process-safety` |
| `reaction-mechanisms` | `stiff-chemistry` |
| `heat` | `what-is-exergy`, `psychro`, `pinch-composite`, `utilities-heat-quality` |
| `distillation` | `column-control`, `sour-water`, `laval-nozzle` |
| `absorption-extraction` | `sour-water` |
| `drying` | `filter-press-cycle` |
| `membranes` | `one-flux-many-units` |
| `solid-liquid-separation` | `fluidised-beds` |
| `process-synthesis` | `tree-of-chemistry` |
| `energy-integration` | `what-is-exergy` |
| `sizing-selection` | `rules-of-thumb`, `column-design`, `compressor-choice`, `dryer-selection`, `adsorbent-selection` |
| `economics` | `campaign-plan` |
| `control-loops` | `control-valve` |
| `interaction-stability` | `vanheerden`, `fast-and-slow` |
| `inherent-safety` | `vanheerden` |
| `overpressure-relief` | `letdown` |
| `containment` | `plant-layout` |
| `property-estimation` | `open-molecular-tools` |
| `regression-validation` | `database-to-parameters`, `sle-pair`, `salt-mixing`, `data-reconciliation` |
| `equations` | `element-potential` |
| `flowsheets` | `limiting-reactant` |

Each `seeAlso` entry carries one `why` sentence written by the builder from
the referenced tool's `blurb`; the table above is the acceptance.

## 5. What is to write

### 5.1 Branch entries

| branch | entry in the synthesis | state |
|---|---|---|
| 1. Process formulation and balances | boundary, streams, basis, unknowns, specifications, degrees of freedom (a tank with two feeds and one outlet; then heating; then accumulation) | **to write; the branch has no chapter** |
| 2. Thermodynamics | state, properties and phases; first and second laws; enthalpy, entropy, Gibbs energy and chemical potential | exists (`thermodynamic-system`, built 12-12); the Gibbs chapter of the trunk is **to write** |
| 3. Transport phenomena | local balance, convection, molecular transport, fluxes, gradients, boundary conditions | **to write** |
| 4. Reaction engineering | stoichiometry, extent, conversion, selectivity, rate; balance, kinetics and production | exists (`reactor-balances`, built 12-12); to be read against "selectivity" |
| 5. Unit operations | feed, product specifications, the transformation wanted, the physical principle of the equipment | **to write** |
| 6. Synthesis, design and economics | from the product and the capacity to the route, the integration and the investment decision | **to write** (`front-end-loading` is project governance, not this) |
| 7. Dynamics, instrumentation and control | response to a disturbance, measurement, effect of the manipulated variable | **to write** |
| 8. Process safety | hazard, inventory, loss of containment, consequences, risk reduction by design | exists (`process-safety`); named usable by the synthesis, not reviewed under step 0 |
| 9. Computational methods and data | from equations and measurements to a verifiable result: residuals, error, convergence, comparison with data | **to write** |

Six of nine branch entries are to write.  Until one exists the branch opens
on the first chapter of its first published node, and the interface says
nothing about the gap.

### 5.2 Every to-write node and chapter of the file (each a BACKLOG item)

| kind | id | where |
|---|---|---|
| node | `balances` | 1. Process formulation and balances |
| chapter | `process-formulation` | 1. Process formulation and balances: entry: boundary, streams, basis, unknowns, specifications, degrees of freedom (a tank with two feeds and one outlet) |
| node | `balance-equations` | 1. Process formulation and balances > Mass, species, element and energy balances |
| node | `accumulation` | 1. Process formulation and balances > Accumulation |
| node | `recycle-purge-bypass` | 1. Process formulation and balances > Recycle, purge and bypass |
| chapter | `gibbs-chemical-potential` | 2. Thermodynamics > State, laws and properties: Gibbs energy and chemical potential |
| chapter | `pure-fluid-states` | 2. Thermodynamics > Pure substances and cycles: entry: the P-v-T surface, saturation, quality |
| chapter | `rankine-cycle` | 2. Thermodynamics > Pure substances and cycles: Rankine cycle (waits on C675) |
| chapter | `phases-in-contact` | 2. Thermodynamics > Mixtures and phase equilibrium > Phase equilibrium: entry: equal chemical potential, the first bubble of an ideal binary |
| chapter | `reaction-equilibrium` | 2. Thermodynamics > Chemical equilibrium: entry: extent of reaction and Gibbs energy |
| chapter | `ionic-solutions` | 2. Thermodynamics > Electrolyte solutions: entry: a simple speciation with balances, electroneutrality and activities |
| chapter | `local-balance` | 3. Transport phenomena: entry: local balance, convection, molecular transport, fluxes, gradients, boundary conditions |
| node | `momentum-transport` | 3. Transport phenomena > Momentum |
| node | `heat-transfer` | 3. Transport phenomena > Heat transfer |
| node | `mass-transfer` | 3. Transport phenomena > Mass transfer |
| node | `simultaneous-transport` | 3. Transport phenomena > Simultaneous transport |
| chapter | `unit-operation-principle` | 5. Unit operations: entry: feed, product specifications, the transformation wanted, the physical principle (a feed, a purity and a recovery) |
| chapter | `column-as-a-system` | 5. Unit operations > Separations > Distillation: the column as a system: feed, products, reflux, duties, overall balances |
| node | `phase-contacting` | 5. Unit operations > Phase contacting |
| chapter | `product-to-investment` | 6. Synthesis, design and economics of processes: entry: from the product and the capacity to the route, the integration and the investment decision |
| chapter | `tank-response` | 7. Dynamics, instrumentation and control: entry: response to a disturbance, measurement, effect of the manipulated variable (the tank of the balances) |
| node | `identification` | 7. Dynamics, instrumentation and control > Identification |
| node | `instrumentation` | 7. Dynamics, instrumentation and control > Instrumentation |
| node | `scenarios-layers` | 8. Process safety > Scenarios and layers of protection |
| chapter | `equations-to-result` | 9. Computational methods and data: entry: from equations and measurements to a verifiable result; F(x) = 0, residual, error, convergence |

Order of work, from the synthesis's step 5: branch 1, then the transport
entry, then the rest by the step-0 gravity already recorded in row C674.
The architect numbers the items; a gate (section 7.2) then holds that every
to-write node and chapter of the file names its BACKLOG id.

### 5.3 Entries of existing families (from step 0 of row C674)

Built for C674 on 12-12: Drying, Thermodynamics (trunk), Heating and cooling,
Fluid movement, Reaction engineering, Membranes.  S2 findings open:
Distillation (the to-write chapter above), Absorption and extraction,
Adsorption, Liquid-mixture models.  Not yet reviewed under the two questions:
How Choupo works, Properties and estimation, Dimensional analysis and scales,
Costs and risk, Process safety (one reviewer, each finding with page and
sentence: one more BACKLOG item).

## 6. The interface: a path and one level of children

The data has any depth; the interface shows, at any moment, **where the
reader is (the path) and the children of that node, one level**.  Search is
the main access.

**The index (no node open).**  Top to bottom: the title and one sentence; the
search field, wide, focused on arrival (unchanged: `homeFilter.ts`, the Find's
index); one row with the count ("128 chapters"), the level chips `All`,
`Introductory`, `Core`, `Advanced`, and at its right end "How Choupo works:
Case, Run log" (beside the index); then the branches as a numbered list of
cards, one per PUBLISHED branch, in the synthesis's order with the
synthesis's numbers (2 to 9 today: branch 1 appears when it has a chapter).
A branch card shows: number and title; its `line`; the count of chapters;
"Start: <entry chapter>" (a link straight to the chapter); and the titles of
its published children as plain text, so the reader sees what is inside
before opening.  Last, the Reference shelf as one card.  Eight cards and a
shelf: the index fits one screen at 1200 px and two at 390 px.

**A node (`?workspace=methods&node=<id>`).**  The breadcrumb (EduTools >
Unit operations > Separations), each step a link; the node's title, `line`
and "Start:" link; then its children in order, ONE level:

* a child that is a chapter: a card with its number in the node, the tool's
  `label`, the level tag (`data-method-home-level`, as today) and the
  `blurb`; the entry chapter carries "Start here";
* a child that is a node: a card with title, `line`, chapter count and
  "Start:"; opening it shows that node;
* **compression**: a child node with exactly one published chapter is drawn
  as that chapter's card with the node's title above the label; a node with
  exactly one published child node and no chapter of its own is skipped in
  navigation (opening Operations with solids shows the filter press).  The
  breadcrumb always shows the full path.
* after the children: "Also in this subject:" and the `seeAlso` links, each
  "<label> (<home node title>)".  Links, not cards: a tool has one card in
  the whole interface.

**A chapter.**  The breadcrumb replaces "Part of": the path to the chapter's
home, each step a link.  The chapter strip (`PathBar.tsx:76-91`) keeps
drawing the chapters of `familyOf(tool)`, so the sequences built this week
read as they do now; a tool whose `familyOf` holds one chapter draws no
strip.

**Level.**  The tag on each chapter card and the chips.  Chapters are in
teaching order whatever their level and are never re-sorted; under a chip the
other levels are not drawn and the numbers of the remaining cards do not
change.

**Search.**  Typing replaces the list of branches or children by the hits,
grouped by home node with the path printed once above each group, groups and
hits best-first by the Find's score (`rankByScore`, the 12-10 fix, kept).  A
tool matched only inside a lesson keeps its "→ chapter" line.  The search
text of a tool gains the titles on its path (`eduToolsIndex.ts:149`), so
"distillation", "unit operations" and "safety" each keep their chapters.
From a node page the search still covers everything.

**Phone (390 px).**  The same page: one column, the breadcrumb on one line
that scrolls sideways, cards the full width.  No collapsing is needed,
because a page never holds more than one level (the largest today:
Distillation, 11 chapters).

**The depth test.**  `nodeView(id)` is the pure function the page draws from;
it returns the path and the direct children after compression and nothing
below them.  A test walks every published node and asserts that no card of
its view comes from more than one level below it (compression excepted, by
its two stated rules) and that every published chapter is reachable from the
index in at most `MAX_CLICKS = 4` openings.  A deeper tree fails the second
assertion and forces a decision about presentation, not about data.

**The menu and the picker.**  `MenuBar.tsx:1194-1195`: the EduTools dropdown
lists the published branches (each opens its node page), the aside's two
chapters and the shelf: about a dozen items whatever the tree's size.  The
tool picker in `MethodsWorkspace.tsx:831-840` groups by `familyOf`, in tree
order.  `EduToolsFind.tsx:182` prints the path where it prints the discipline.

**What the interface no longer has**: discipline sections, discipline tiles,
"Part of", and any page that lists all 128.

### 6.1 What happens to `discipline`

It stops being shown anywhere and is neither a filter nor the arrangement.
The field STAYS in the registry through S1 to S3: about seventy test files
assert it per tool (7.3); the search index folds it, so "hydraulics" typed in
the field still finds those tools; the colour table is keyed by it (each
branch node names one of the eleven keys as its accent, so no colour is added
and `gui_hex_debt.tsv` does not move).  A discipline filter was considered and
refused: a second cut of the same chapters beside the tree is the overlap the
owner saw.  Deleting the field is slice S4, optional.

## 7. Tests and gates

### 7.1 Tests that change

| file | assertion today | becomes |
|---|---|---|
| `gui/tests/eduToolsHome.test.ts:82-89` | the search field comes before the first `data-method-shelf=` | before the first `data-method-branch=` |
| `gui/tests/eduToolsHome.test.ts:90-101` | every live page once on the home, one `data-method-shelf` per discipline | the index draws one card per published branch and no chapter card; over ALL node views, every live tool has exactly one chapter card, in its home node |
| `gui/tests/eduToolsHome.test.ts:102-122` | a family member carries "Part of <family>" | no "Part of" anywhere; a chapter page carries the breadcrumb of its home; each `seeAlso` is a link, never a second card |
| `gui/tests/eduToolsHome.test.ts:123-137` | tiles, headings and the count line agree | branch counts sum to the count line; a node's count equals its published descendants; with a query and with a level chip |
| `gui/tests/eduToolsHome.test.ts:171-176` | "a section name keeps tools of that section" | kept as written, and a twin: a node title keeps that node's chapters |
| `gui/tests/eduToolsHome.test.ts:215-227` | the name match lists first ("psychrometric") | kept: Psychrometrics is the first hit and its group (… > Drying) the first group |
| `gui/tests/eduToolsHomeTiles.test.ts:66-97` | one tile per discipline with count and anchor | one card per published branch; an unpublished branch draws nothing |
| `gui/tests/eduToolsHomeTiles.test.ts:98-123` | every discipline has one accent, contrast | kept; added: every branch's accent is a key of the table, no two branches share one |
| `gui/tests/methodFamilies.test.ts:43-50` | a tool sits in at most one family | every live tool is a chapter of exactly one node; node ids are unique; `entry` is a descendant; every `seeAlso` tool is live with its home elsewhere and its node published; `line` at most 110 characters; no walk assumes a depth (the test builds a five-level fixture and runs `familyOf`, `nodeView` and the generator's walk on it) |
| `gui/tests/methodFamilies.test.ts:59-63` | `what-is-exergy`, `utilities-heat-quality`, `entu`, `pinch-composite`, `merkel` are in `heat` | `entu` and `merkel` in `heat`; the other three in `exergy` and `energy-integration`, and `heat`'s `seeAlso` names them |
| `gui/tests/methodFamilies.test.ts:73-80` | `?family=phase-equilibrium` opens `two-roots`, the pure fluid before the mixture | it opens `how-many-phases`; `?family=pure-fluids-cycles` opens `two-roots` |
| `gui/tests/twoRoots.test.ts:289-290` | `phase-equilibrium` contains `two-roots` | `pure-fluids-cycles` does |
| `gui/tests/thermodynamicSystem.test.ts:362-363` | the trunk's four steps and labels | five: Balances, Temperature, Thermometry, Entropy, Experiments |
| `gui/tests/reactorBalances.test.ts:395-397` | nine tools and labels | ten: the nine in today's order, then `methane-assembly` "Mechanism" (the branch is one `sequence`; its developments are nodes inside it) |
| `gui/tests/originWords.test.ts:55-58` | the list of eight pilot ids | eleven, with `pure-fluids-cycles`, `exergy`, `energy-integration` |
| `gui/tests/methodsChrome.test.ts:219-225` | the menu and the chooser sources call `familyOf(` | the chooser calls `familyOf(`; the menu reads the tree |
| new `gui/tests/curriculumTree.test.ts` | | the partition, the derived views, `nodeView`, the depth test of section 6, and the tree of section 3.2 pinned by its branch ids in order |
| `gui/tests/eduToolsCatalogueLevels.test.ts:97-108`, `:131-151` | within a shelf the cards run by level; every shelf carries its discipline's colours | within a node the chapters run in tree order; every branch carries its accent (site, S3) |

Checked and NOT broken: `methodFamilies.test.ts:65-72` (Validity stays last in
`mixtures`), `columnNetwork.test.ts:364-365` (Network last),
`feedStage.test.ts:396-397`, `lavalNozzle.test.ts:235-236`,
`thermoExperiments.test.ts:331` (Experiments last),
`heatBetweenTwoStreams.test.ts:317-320` (`heat` opens on the two streams, then
`entu`), `reactorBalances.test.ts:207-213` (every chapter the entry names is
still a step of `reactors`), `lessonDocument.test.ts:122-131` (section 2).

### 7.2 Gates

* `bin/curate/check_method_tools.py:278-295` reads the home's SOURCE for
  `METHOD_DISCIPLINES.map(` and `m.discipline === d`.  They become: the index
  and the node page draw from `nodeView(` (never a list of their own).  New
  arms on the artefact: every live tool has one home; every published node has
  a chapter; no to-write node or chapter id appears in `site/` or in
  `docs/ai/edutools.md`; and, once the items are numbered, every to-write
  entry names a BACKLOG id that exists in `BACKLOG.tsv`.
* The defects these would have caught: a tool added to the registry and to no
  node is drawn nowhere; an empty branch published to students; a to-write
  node whose backlog item was closed without the chapter.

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
S2 land in ONE integration.  Reach: `gui/` and the generator only, so the plan
is the gui tests, typecheck, `check_method_tools`, `check_brain_fresh` and
`--gui`; no case, no engine.

**S1, the tree and its derived views.**  Owns
`gui/src/ui/methods/curriculumTree.ts` (new: the tree of section 3.2 with the
128 chapters of section 4, the to-write entries, `seeAlso`, `line`),
`registry.ts` (`METHOD_FAMILIES` and `familyOf` derived; the hand-written
family array removed), `originKinds.ts` (three ids), `bin/curate/method_tools.mjs`,
`generated/eduToolsTree.json` (new) and `generated/methodTools.json`,
`gui/tests/curriculumTree.test.ts` (new) and the registry rows of 7.1.
Acceptance: those tests; the generated table of the artefact equal to section
4 (a script diff, attached); full gui vitest and typecheck; the five-level
fixture passes; captures at 390 px of `column-network` (strip of eleven) and
of `what-is-exergy` (no strip), read by the architect.

**S2, the interface.**  Owns `EduToolsHome.tsx` (index and node page),
`nodeView` (new, pure), `homeFilter.ts` (grouping by home node, the level
chip), the `?node=` link in `registry.ts` `bootTool`, the breadcrumb in
`PathBar.tsx`, `eduToolsIndex.ts:149`, `EduToolsFind.tsx:182`,
`MenuBar.tsx:1186-1215`, `MethodsWorkspace.tsx:831-840`, the CSS in
`theme-overrides.css`, the home rows of 7.1, `check_method_tools.py:268-300`.
Acceptance: the tests of 7.1 with the depth test; the gate's new arms shown
to fail on a tree with one tool removed and on one with a to-write id leaked;
headless captures at 1200 and 390 px of the index, of Unit operations, of
Separations, of Drying, of the index under "psychrometric", and of a chapter
with its breadcrumb, each read by the architect before "done";
`docs/eduToolsGuide.tex:196-203` rewritten and the PDF rebuilt.

**S3, the site and the AI page.**  Owns `bin/buildSite:353-435` (the catalogue
as the published tree, nested `<details>` by node so it works without
JavaScript, the level filter kept; the landing features the published
branches), `site/edutools.html` and `site/index.html` as written by it,
`bin/curate/gen_ai_edutools.py:44-60` (the tree as nested headings, published
nodes only), `docs/ai/edutools.md`, `gui/tests/eduToolsCatalogueLevels.test.ts`.
Acceptance: that test; `check_method_tools` rc 0; captures of the catalogue
at 1200 and 390 px.

**S4, optional: retire `discipline`** (the field, `METHOD_DISCIPLINES`,
`methodDisciplines.test.ts`, the assertions of 7.3 each replaced by the
tool's home; `SECTION_ACCENTS` re-keyed by branch id).

CLAUDE.md §3 where it applies: an arrangement, not a capability; no Theory
Guide section and no tutorial.  What applies: the EduTools Guide paragraph
and its PDF (S2), `docs/ai/edutools.md` (S3).  The BRAIN row "EduTools and
GUI" gains a sentence in the commit that lands S2.

## 9. Scale: a thousand chapters, three thousand tools

**What stays as it is.**

* The tree is one generated artefact of recursive nodes; adding a level is
  adding children.  No reader counts levels (held by the five-level fixture).
* One home per tool and references by `seeAlso`; the partition test is linear
  in the number of tools.
* Search is the main access and already indexes every lesson's text; the home
  loads its index lazily (`EduToolsHome.tsx:81-85`).
* Empty nodes are hidden by derivation, so the tree can be drawn years ahead
  of the chapters without the interface showing a gap.
* A page shows a path and one level: its size depends on the widest node, not
  on the total.  At a thousand chapters over the present shape a node holds
  ten to twenty children.
* `?node=`, `?family=` and `?tool=` are ids, not positions: a node can move
  in the tree without breaking a link in a student's notes.

**What would have to change, and it is presentation only.**

* A node wider than about twenty-five children needs a sub-node (an editorial
  act in the file) or a filter on its page; the depth test's `MAX_CLICKS`
  rises or the index gains a second level of names.
* The search index for 3000 tools is too large to ship as one chunk: it is
  split per branch or built as a generated, compressed artefact; the matcher
  and its scores stay.
* The menu already lists branches only; the tool picker, which lists every
  chapter of a family, becomes the breadcrumb's own dropdown.
* The site catalogue as one page of nested `<details>` becomes one page per
  branch.
* The tree file is split per branch (`curriculumTree/<branch>.ts`) so two
  builders do not edit one file; the generator concatenates.
* The 128-row table of section 4 stops being a document and stays what it
  already is, a generated artefact.

Nothing in that list touches the node type, the one-home rule, the derived
flat view or the gates.

## 10. Risks

* **Clicks.**  A teacher reaches a chapter of Drying in three openings where
  today he scrolls one page.  The branch card's "Start:" link and the plain
  list of children are the mitigation; the 1200 px captures are where Vítor
  judges it.  If he wants the whole tree on one screen at desktop width, that
  is an expanded mode of the same `nodeView` data, a later slice.
* **Uneven branches** (41, 28, 17, 14, 10, 6, 5, 2, 0): the synthesis applied
  to today's pages.  It shows where chapters are missing.
* **The order inside the new nodes** is this design's, read from each tool's
  `teaches`, not from a syllabus; it is one array per node and Vítor moves
  chapters by naming them.
* **Six branch entries to write**: the index will look whole while six
  branches open on an interim chapter.  Section 5 is the record.
* **`reactors` is both a branch and a sequence**, and `thermodynamics` is the
  id of the trunk node, not of branch 2 (`thermo`): ids are the keys the
  tests and the links of this week already use, and are never shown.

## 11. Rejected

* **Two fixed levels (part and family)**, the first version of this design:
  section 3.1.
* **A `parent` field on a flat family list**: the same tree stored upside
  down, with the order of siblings in a second place.
* **Showing the whole tree on one page**: 128 cards today, a thousand later.
* **Keeping the discipline shelves, or a toggle or filter by discipline**:
  two arrangements of the same chapters is the defect.
* **Sorting chapters by level**: the level is not the teaching order (row
  C674 (iii)).
* **Empty nodes shown as "coming"**: row C674, point (2).
* **Shelving a tool that fits no node**: it hides a missing branch.
* **Building the tree from the inventory**: the families of the first version
  mirrored what happened to exist, and branch 1 was absent from it.

## Independent review (2026-12-12)

Reviewer: one Opus general, alone, on this worktree after merging
`claude/choupo-simulator-new-session-s494v2` (design commit `80f68b7a38`).
Every claim below was read in the code or produced by a script
(`c674_review.py` in the session scratchpad: it parses the 128-row table of
section 4 and the `seeAlso` table, and the registry's `METHOD_TOOLS` and
`METHOD_FAMILIES`).  Nothing was built.

### What holds (checked, no finding)

* **The inventory.**  Script output: `registry ids 128 dups []`, `table rows
  128 dups []`, `in table not registry []`, `in registry not table []`,
  `mismatches []` (level, discipline and "family today" of every row equal the
  registry), the `seeAlso` table equals the "also in" column node by node, and
  every reference points at a node that is some tool's home.  41 home nodes.
* **`lessonDocument.test.ts:122-131`.**  Re-run as a script on all 128 live
  tools: every component found in `MethodsWorkspace.tsx` declares a lead or is
  `form: "handbook"`; 0 failures.  Section 2's claim stands.
* **The chapter-order test** (`chapterOrder.test.ts:89`) checks the order of
  sections INSIDE a page and reads no family: the moves cannot break it.
  "Next chapter" prose: `heatBetweenTwoStreamsLesson.ts:31,56` names `entu`
  and `membraneSeparationLesson.ts:248` names Batch filtration; both stay next
  in tree order.  No `family=heat` or `family=phase-equilibrium` link exists in
  code outside `methodFamilies.test.ts:76` and the EduTools Guide (R-S6).
* **Branch and development order** equal the synthesis's table (section 3,
  lines 28-36 of the owner's file) row by row.

### Blocks

**R-B1. The tree has no `intro`, and four readers need one.**  `MethodPath`
requires `intro` (`registry.ts:220-225`); the artefact copies it
(`bin/curate/method_tools.mjs:247-251`); the site landing prints it
(`bin/buildSite:418`, `e(f["intro"])`); the AI page joins it
(`bin/curate/gen_ai_edutools.py:58`, `" ".join(f["intro"].split())`, which
raises on `None`); `reactorBalances.test.ts:399` pins its first words.
`TreeNode` (section 3.1) has `line` (at most 110 characters) and no `intro`,
so the eleven hand-written intros (Drying's is about 400 characters) are
either lost or the generators crash.  **Fix:** `intro?: string` on
`TreeNode`, required (test) on every node `familyOf` can return, the eleven
existing intros carried verbatim; `line` stays the card sentence.

**R-B2. S1 changes what is published, and S3 is not in the same
integration.**  Derived as written, `METHOD_FAMILIES` grows from 11 to 37
(41 home nodes less the four sub-nodes absorbed by `reactors`'s `sequence`),
nine of them single-chapter (`exergy`, `process-synthesis`,
`sizing-selection`, `batch-plants`, `interaction-stability`,
`inherent-safety`, `overpressure-relief`, `containment`,
`solid-liquid-separation`), plus `reference` and `how-choupo-works`.  Then:
`docs/ai/edutools.md` is a checked "pre" artefact of `methodTools.json`
(`bin/curate/generated_artefacts.py:179-182`), so S1 cannot pass without
regenerating a file S3 owns, and it would list 37 "guided sequences"
(`gen_ai_edutools.py:54-58`); the site landing writes one "Open the family"
card per family (`bin/buildSite:407-428`) and the site publishes itself on
push, so 37 cards reach the public between S2 and S3.  **Fix:** (a) define
`METHOD_FAMILIES` as the nodes `familyOf` answers that hold at least two
chapters and are not look-up (R-S2); (b) land S3 in the same integration as
S1 and S2, or move the regeneration of `docs/ai/edutools.md` into S1 and
freeze the landing's featured families to an explicit list until S3.

### Should fix

**R-S1. `?family=<any node id>` does not follow from the definition.**
`bootTool` resolves `&family=` through `familyById` over `METHOD_FAMILIES`
(`registry.ts:2614-2616`); `thermo`, `separations`, `unit-operations`,
`ideal-reactors` are not families under section 3.1, so those links fall to
the home, contrary to "keep working for every node id".  **Fix:** resolve
`&family=` and `&node=` through the tree (a node opens its `entry`, else its
first published chapter); a test over every published node id.

**R-S2. The look-up shelf and one-chapter nodes become strips.**  Under
`familyOf` as written, `rules-of-thumb`, `tree-of-chemistry` and
`open-molecular-tools` get a three-button chapter strip (`PathBar.tsx:76-97`
draws any family), contradicting section 3.3; a one-chapter node draws a
one-button strip.  Section 6 says such a tool "draws no strip", and S1's
acceptance asks for a capture of `what-is-exergy` with no strip, but
`PathBar` belongs to S2.  **Fix:** put both rules in `familyOf` itself (S1):
`null` for a node with one chapter and for a node marked `lookup: true` (new
optional field, set on `reference`); the strip, the menu and Find then
follow without code of their own.

**R-S3. Six pages silently change caption and origin marks.**
`originWordsMode(familyOf(tool)?.id)` (`MethodsWorkspace.tsx:581`,
`:922-925`) switches a page to the student's words and replaces its
`teaches` caption by "<family>: <why>" when its family is on
`STUDENT_WORDS_FAMILIES` (`originKinds.ts:109`).  Pages that today have no
family and join a listed one: `rayleigh`, `residue-curves` (distillation),
`cosmo-sac-theory`, `solvent-mixture` (mixtures), `sle-pair`
(phase-equilibrium), and `pcsaft-theory` (pure-fluids-cycles, which this
design adds to the list).  Section 2's sentence "those pages keep today's
caption and marks" is false for these six.  **Fix:** name them in 3.2;
either decide that they join (and each gets its `why`, a words-mode render
test and a capture) or key the pilot by tool for them until each is read as
a handbook chapter.

**R-S4. "Start:" reverses C535 D1 without saying so.**  C535 removed the
home's door because "a handbook has no start chapter"
(`docs/design/c535-the-door.md:12-13`; `HOME_START = null`,
`registry.ts:501-504`), and `eduToolsHome.test.ts:143-147` asserts no
`data-method-home-start` and no "Start from the beginning".  Section 6 adds
"Start: <entry>" on every branch and node card and "Start here" on entry
chapters.  The synthesis justifies it ("Cada tronco abre com uma aula que se
pode efetivamente dar"), but the design must name the reversal, keep
`HOME_START` null (no global door), use a new attribute
(`data-method-node-entry`), and list the test in 7.1.

**R-S5. Tests missing from 7.1.**  `phoneChrome.test.ts:30,41,64` takes
`METHOD_FAMILIES[0].steps[0]` and expects Drying's `why` ("Water to remove,
the heat it takes"); in tree order the first family is `how-choupo-works`
and the test fails.  Fix: `familyById("drying")`.
`thermodynamicSystem.test.ts:364` asserts `"parent" in fam` is false: the
derived object must not carry a parent link (state it).  For S4: also
`frontEndLoading.test.ts:424-428` (the order of `METHOD_DISCIPLINES`),
`numericsLessons.test.ts:282`, `overpressure.test.ts:115`,
`processSafety.test.ts:168`, `methodDisciplines.test.ts`.  The 7.3 list names
`flashOperatingLineTool` and `reactionEnthalpy`, which the stated grep does
not return (`flashOperatingLineTool.test.ts:149` filters by
`m.discipline ===`); say which grep produced the list.

**R-S6. The EduTools Guide states membership in nine places, not one.**
Subsections "The <X> family" at `docs/eduToolsGuide.tex:295, 427, 788, 1174,
1958, 2078, 2178, 2475, 2540` list each family's chapters.  At least five go
stale: Distillation (gains `rayleigh`, `residue-curves`), Thermodynamics
(gains `thermometer-trust`), Mixtures (gains `cosmo-sac-theory`,
`solvent-mixture`), Phase equilibrium (loses `two-roots`, gains `sle-pair`),
Heat (loses three; `:2475-2482` is already stale, it lists five chapters
without `heat-between-two-streams`).  S2 owns only `:196-203`.  **Fix:** S2
owns these subsections and rewrites them from the tree (or one generated
table), PDF rebuilt.  Stale comments: `TwoRootsTool.tsx:17`,
`registry.ts:2544`.

**R-S7. Two placements read wrong against their lessons.**
`fluidised-beds` teaches Ergun against bed weight, Wen and Yu, Geldart's
groups, terminal velocity and bubbles: fluid-particle mechanics, no
catalysis; its home should be Unit operations > Operations with solids (a
"Fluid-particle systems" node), referenced from Catalysis (costs
`reactorBalances.test.ts:157-158,395-397`: nine chapters, not ten).
`pcsaft-theory` teaches association, combining rules and `k_ij`: a mixture
equation of state, better under Mixtures and phase equilibrium (or
Properties and estimation) than Pure substances and cycles.  Architect's
call; each is one line of the tree.

### Minor

**R-M1.** Twelve memberships move, not four: the eight non-entry `reactors`
chapters move into sub-nodes; `familyOf` keeps them in `reactors` through
`sequence`, so no reader sees it.  Say so in 3.2.

**R-M2.** Pedagogy, 19 lessons read by their `teaches` (`site-process-price`,
`correlation-simplicity`, `control-valve`, `fast-and-slow`,
`front-end-loading`, `overpressure`, `property-origins`, `column-network`,
`how-do-we-know-k`, `rules-of-thumb`, `route-screening`,
`which-towel-dries-first`, `fluidised-beds`, `data-reconciliation`,
`utilities-heat-quality`, `pcsaft-theory`, `sour-water`, `reaction-enthalpy`,
`transfer-unit`): 15 sit well; R-S7's two do not; two are arguable:
`data-reconciliation` (a measurement problem: the to-write Instrumentation
node is its natural home, or Regression and validation) and
`site-process-price` (route from patents, PMI, E-factor: Synthesis rather
than Costs and risk).  The synthesis (section 3) says psychrometrics serves
Thermodynamics, Drying and cooling towers: add `psychro` to the `seeAlso` of
`mixtures-phase-equilibrium`.  `transfer-unit` and `one-flux-many-units`
are the first candidates for the to-write Phase contacting node.

**R-M3.** The synthesis, section 6, says "A ordem por disciplinas continua
útil na consulta do índice"; section 6.1 and 11 remove the discipline view.
Quote that sentence in section 11 so the owner sees his own sentence
overturned, with the reason.

**R-M4.** Phone: the tree module is eager and small (63 nodes, 128 refs);
no cost worth measuring.  But a chapter page at 390 px gains a breadcrumb
row above the 40 px strip (`phoneChrome.test.ts`).  State that on a narrow
viewport the breadcrumb takes the place of the strip's family title in the
same scrolling row, so the fixed top does not grow.

**R-M5.** `check_method_tools.py:330-375` and `:423` read
`live["families"]` (site intros and links, families non-empty); the gate's
change list in 7.2 names only `:278-295`.  Name them, with R-B2's definition.

### What changes in the slices

* S1: `TreeNode.intro` and `lookup`; `familyOf` returns null for one-chapter
  and look-up nodes; `METHOD_FAMILIES` = families with two or more chapters;
  bootTool's `&family=`/`&node=` through the tree; regenerate
  `docs/ai/edutools.md`; R-S3 decided and listed; `phoneChrome.test.ts`.
* S2: the nine guide subsections; `eduToolsHome.test.ts:143-147` and the
  C535 reversal named; the phone breadcrumb in the strip row.
* S3: in the same integration as S1 and S2, or the landing frozen until it
  lands.

Verdict: build, after R-B1 and R-B2 are written into sections 3.1 and 8.

## The architect's decisions after the independent review (2026-12-12)

Taken on the review's evidence; the builders follow these where they differ from the sections above.

* **R-B1, adopted.** Every node that is shown as a family carries a mandatory `intro` (one or two sentences); the eleven hand-written intros move onto their nodes unchanged; `gen_ai_edutools.py`, `method_tools.mjs`, `bin/buildSite` and the registry read it from the node.  A family node without `intro` fails the S1 test.
* **R-B2, adopted.** A node is shown as a FAMILY only when it has two or more published chapters; a node with one published chapter shows that chapter under its parent, with no family card and no chapter bar.  S1, S2 and S3 land in ONE integration (the site publishes itself on push), and S1 regenerates `docs/ai/edutools.md` so the generated-artefact check never sees a stale file.
* **`?family=`** accepts any node id; an unknown id falls back to the home with no error.
* **No chapter bar** on the reference shelf or on single-chapter nodes: the rule lives in `familyOf` (S1), not in the page.
* **The six pages whose caption or origin marks change** (rayleigh, residue-curves, cosmo-sac-theory, solvent-mixture, sle-pair, pcsaft-theory) are listed in the S1 commit message with the before and after of each.
* **C535 D1 is kept**: the home carries no "Start:" door.  A family's entry chapter is simply its first card; `eduToolsHome.test.ts:143` keeps holding the decision.
* **Placements corrected**: `fluidised-beds` moves to Unit operations (fluid-particle mechanics), not catalysis; `pcsaft-theory` sits with the equations of state under Thermodynamics, mixtures and phase equilibrium.  All twelve tools that change node are listed in the S1 commit.
* **Discipline stays a filter**, as the synthesis asks ("a ordem por disciplinas continua útil"): the home's arrangement is the tree; the search box can narrow by discipline.
* **Tests**: the missing tests of the review's list are part of S1/S2's acceptance; `phoneChrome.test.ts:41` is updated to the new order with the reason in its comment.
