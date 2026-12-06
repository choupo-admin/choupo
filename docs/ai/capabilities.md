# Capability index: does Choupo do X?

This page is an INDEX, short enough to read whole: one line per concept, under
the section file that answers it.  To answer a CAPABILITY question ("does
Choupo have a tablet press?", "can it size the HVAC?") find the concept's line
here, then read ONLY that section file (search it for the concept; do not read
a section end to end).  A concept with no line here is not in Choupo: say so.
To DESIGN a process, read the brief (`docs/ai/brief.md`, served at
https://www.choupo.org/llm/brief.md) instead.  Component names and binary pairs:
`docs/ai/catalogue.md` (https://www.choupo.org/llm/catalogue.md; an index of `catalogue-<family>.md`).

For every concept, its section file gives four answers, kept apart on purpose:

* **Computes**: physics or engineering arithmetic the engine solves and
  publishes (a temperature, a size, a cost, a utilisation).
* **Balances only**: the unit moves mass (and enthalpy where stated) and
  models NO machine.  A name in a tutorial is not a model: in the tablet
  cases the unit called `tabletPress` is a `unit:splitter`.
* **Checks**: the engine tests a declaration against a rule and refuses or
  announces; it computes nothing new.
* **Missing**: not in Choupo today.  Do not invent it; say it is missing
  and, if the design needs it, make it a declared assumption in DESIGN.md.

How to read the names (a gate, `bin/curate/check_capability_index.py`, holds
every one of them to the source tree, so a name here is a name that exists):

| Written | Means | Where it goes |
|---|---|---|
| `unit:<type>` | a steady unit operation (`choupoSolve`) | `type <type>;` in `system/flowsheetDict` |
| `batchUnit:<type>` | a batch unit (`choupoBatch`) | `type <type>;` in `system/flowsheetDict` |
| `dynUnit:<type>` | a time-integrated unit (`choupoSemiContinuous`, `choupoCtrl`) | `type <type>;` in `system/flowsheetDict` |
| `op:<type>` | a property-bench operation (`choupoProps`) | `type <type>;` in `system/propsDict` |
| `pass:<name>` | a post-processing block | a top-level block in `system/postDict` |
| `sizer:<type>` | an entry of `sizing { units ( ... ) }` | `type <type>;` in that entry |
| `kind:<word>` | a `sizer:ratedMachine` kind | `designRules { kind <word>; }` |
| `key:<name>` | a dictionary key | as named in the row |
| `controller:<type>` | a control-loop element (`choupoCtrl`) | `controllers ( ... )` |
| `pack:<name>` | the task pack to read | https://www.choupo.org/llm/packs/<name>.md |

Every witness is a tutorial case given by its FULL path in the repository
(https://github.com/choupo-admin/choupo); it opens in the app from the case
list under the same name.

The section files are served at https://www.choupo.org/llm/capabilities/<section>.md.

<!--INDEX:BEGIN-->

## Heat transfer, fluid flow, machines and bought sizes

Section file: `docs/ai/capabilities/heat-pressure.md` (https://www.choupo.org/llm/capabilities/heat-pressure.md)

- Kettle reboiler boiling side (nucleate pool boiling without a surface constant, reduced-pressure boiling correlation, Mostinski ...)
- Vertical thermosiphon reboiler (thermosyphon, flow boiling in tubes, in-tube boiling, convective boiling, Chen correlation, suppression ...)
- A gas in a pipe (compressible gas line, natural gas or nitrogen header pressure drop ...)
- A non-Newtonian liquid in a pipe (laminar pressure drop of a power-law, Bingham or Herschel-Bulkley ...)
- Agitation power of a stirred vessel (impeller power, power number, Reynolds number of mixing, Metzner-Otto ...)
- Heat exchange (heater, cooler, exchanger, condenser, pinch)
- Pumps, compressors, pipes (pressure drop, hydraulics)
- Choosing a centrifugal pump (specific speed, expected efficiency, NPSH required and available, NPSH margin, preferred ...)
- Which compressor, and how far can I turn it down (duty as an actual inlet ...)
- A calculated size turned into a bought one (a declared design margin and a declared ...)
- From the calculated to the bought, as a lesson (margin as a decision about an ...)
- Why utilities far from ambient cost more, why hot heat is worth more, how far ...

## Solvers, optimisation, dynamics, control and diagnosis

Section file: `docs/ai/capabilities/numerics-control.md` (https://www.choupo.org/llm/capabilities/numerics-control.md)

- The figure a control engineer looks at first (a loop's controlled variable against its set ...)
- Analytic derivatives of an activity model, an analytic MESH Jacobian, two-liquid and decanter columns included ...
- Analytic derivatives of ln phi (d ln phi/dx, dT, dP of SRK, PR and PC-SAFT ...)
- Is this symmetric matrix indefinite, and how many positive, negative and zero eigenvalues does it ...
- Can Choupo solve a nonlinear program (smooth objective, nonlinear equalities and inequalities, bounds) with a ...
- Fault detection and diagnosis (what is wrong with the plant, alarm limits, residual, mass-balance check ...)
- Why chemistry is stiff and how a solver goes fast (time scales, the Jacobian's eigenvalues ...)
- method bayesian; (C499): Bayesian optimisation for an expensive simulation, opt-in; options { budget; seed; eiTol ...
- <stream>.pH as a response of a sweep, gridSweep, design spec or optimiser (C629 S1): the ...
- fdMode auto; in method sqp (C496, reviewed): opt-in noise-aware finite differences; the step of each ...
- method interiorPoint; in the optimisation driver: opt-in; the bounded, constrained process problem solved by Choupo-IP ...
- Which optimiser to use and how to read it (Nelder-Mead, SQP, MADS, Bayesian, a shadow ...)
- How an interior-point optimizer finds the minimum, in pictures for a student with weak algebra ...
- Where to put a control loop (degrees of freedom, valves against variables, inventory first, relative ...)
- Why a correctly sized control valve still controls badly (authority, installed flow, inherent characteristics by ...)
- Process control (PID, step response, loops)
- Dynamics without control (start-up, feed and bleed)
- Recycles (tear streams)

## Pharmaceutical (oral solid dose) plant and batch manufacture

Section file: `docs/ai/capabilities/pharma-plant.md` (https://www.choupo.org/llm/capabilities/pharma-plant.md)

- Batch plan, lots, campaigns, Gantt chart (scheduling, cycle time, number of batches)
- Machine utilisation (does one machine carry the lot? equipment rating, capacity check)
- Tablet compression (tablet press, compaction, tabletting, tablet hardness)
- Granulation (wet granulation, high-shear granulator, roller compaction, dry granulation)
- Drying (fluid-bed dryer, tray dryer, coating dryer, LOD)
- Spray drying (spray dryer, amorphous solid dispersion, atomiser)
- Blending, milling, screening, coating, packaging
- Clean utilities: HVAC air changes and purified water (cleanroom air, AHU, PW generator)
- GMP building, room grades, airlocks, pressure cascade (cleanroom layout, gowning, personnel and material flows)
- Operator panel of a batch run (alarms, limits, displays, operator interface)
- API synthesis, crystallisation, isolation (batch reactor, filtration, centrifuge)

## Plot plan, drawings, equipment list, cost and economics

Section file: `docs/ai/capabilities/plant-design.md` (https://www.choupo.org/llm/capabilities/plant-design.md)

- Plot plan and site layout (plant layout, equipment spacing, pipe rack, roads)
- Equipment list and tags (equipment register, tag numbers)
- Process flow diagram sheet (PFD, stream table, flowsheet drawing)
- Capital cost (CAPEX, equipment cost, bare-module cost, FCI)
- Quotes (vendor price, installed cost, building cost)
- Operating cost (OPEX, cost of manufacture, raw materials, utilities)
- Labour (operators per shift, crew)
- Profitability: NPV, IRR, payback, sensitivity (cash flow, tornado)
- Effluent (wastewater, cleaning effluent, waste)

## Properties, thermodynamic models, phase diagrams and fits

Section file: `docs/ai/capabilities/properties-models.md` (https://www.choupo.org/llm/capabilities/properties-models.md)

- What does Choupo have for this pair or compound? (binary parameters, NRTL, UNIQUAC, UNIFAC, component ...)
- One pair, two parametrisations (a partially miscible pair fitted to VLE and to LLE, several ...)
- A ternary system that binary NRTL pairs misrepresent (extended NRTL, ternary term, three-body interaction, composition-dependent ...)
- Ethanol + water + benzene with two liquids (heterogeneous azeotropic dehydration of ethanol, benzene entrainer ...)
- Liquid volume of a cubic equation of state (volume translation, Péneloux, SRK, PR, liquid density ...)
- A cubic equation of state fed a low-pressure activity model (mixing rule, excess-Gibbs mixing rule ...)
- Phase diagrams of a mixture (P-T envelope of a feed, bubble and dew curves, cricondentherm ...)
- A cubic equation of state's alpha function (SRK, PR) fitted to a component's own vapour-pressure ...
- Property bench (phase diagrams, steam tables, psychrometry, parameter fitting)
- Pitzer mixing terms from measured solubilities (fit theta and psi, ternary salt + salt + ...)
- Reference (multiparameter Helmholtz) equations of state: water IAPWS-95, CO2 Span-Wagner, N2 Span et al., CH4 ...
- Liquid density a pump or a CSTR uses (water at temperature and pressure, mixtures, aqueous ...)
- Judging where a fitted activity model may be trusted (the Gibbs-Duhem equation as a test ...)
- Open programs that compute a property from the molecule (quantum chemistry, sigma-profiles, COSMO-SAC and COSMO-RS ...)

## Properties, where a property comes from and measured property data

Section file: `docs/ai/capabilities/properties.md` (https://www.choupo.org/llm/capabilities/properties.md)

- Where a unit's liquid properties come from (liquid density source, which density did the pump ...)
- A case that references the catalogue instead of carrying copies of its records (pins, which ...)
- One property dictionary with named variants (per-unit property choice, a different viscosity law for one ...)
- Several laws for one property in a record (two viscosity fits, the IAPWS vapour pressure ...)
- Liquid diffusivity of a mixture (a column's liquid film, infinite dilution in a named solvent ...)
- A property given as measured points (a table instead of a correlation, my own laboratory ...)
- A liquid MIXTURE property given as measured rows over temperature and composition (a table of ...)
- A liquid whose viscosity depends on the shear rate (a polymer solution, a slurry, a ...)
- The measurements a binary pair stands on, drawn beside the model a process case prices ...
- The ternary map of a process case (residue curves of the package the columns priced ...)
- Petroleum fraction, TBP curve, pseudo-components (crude cuts, API gravity, Watson K)
- Relative volatility of the olefin splitters against measured VLE (propylene/propane, ethylene/ethane, C3 splitter, C2 splitter ...)
- Hydrocarbon and light-gas mixtures from dilute gas to compressed liquid on ONE equation (Lee-Kesler, corresponding ...)
- Predicting an activity coefficient from molecular groups (UNIFAC, modified UNIFAC Dortmund, group contribution, no fitted ...)

## Reactors, kinetics and reaction mechanisms

Section file: `docs/ai/capabilities/reactions.md` (https://www.choupo.org/llm/capabilities/reactions.md)

- Where a product comes from and when a vessel ignites (net NO formed by thermal ...)
- A fed-batch fermentation or a yeast culture from a published kinetic model (biomass growth, Monod ...)
- Which reactions make and destroy each species (rate of production, a mechanism's reaction contributions, which ...)
- How a rate constant is measured (pseudo-first-order decay, k' against the excess of the partner ...)
- Assembling a mechanism from the reaction library and testing it against a shock tube (methane ...)
- Which reaction governs an ignition (ignition-delay sensitivity, normalised sensitivity coefficient, d ln tau / d ...)
- A stiff integrator that reuses the Jacobian (seulex, extrapolation, linearly-implicit Euler, OpenFOAM's chemistry solver, order ...)
- Analytic Jacobian of a reaction mechanism (stiff kinetics faster, Jacobian of the rate laws, derivative ...)
- Several vessels in one batch run, each its own step, threads (independent vessels, one step ...)
- Sparse linear algebra for a large mechanism (hundreds to a thousand species, the cost of ...)
- Gibbs reactor solved by an interior-point optimizer (model interiorPoint, element potentials as multipliers, pi = ...)
- Adiabatic gas reactor at constant pressure (an ideal-gas cell at fixed P, OpenFOAM's chemistry cell ...)
- Radicals and other gas-only species (OH, H, O, HO2, CH3, a radical in a flash ...)
- Pressure-dependent reaction rates (PLOG, a rate constant that depends on pressure, CHEMKIN PLOG table, k(T,P) ...)
- CHEMKIN forms of a real mechanism (species on both sides, explicit collider, (+AR) single collider ...)
- Library of elementary gas-phase reactions (reaction library, kinetics database, a set of reactions by name ...)
- Steam cracking of ethane, molecular reaction scheme (ethylene yield, cracking coil, Sundaram Froment, pyrolysis of ...)
- Reactors (CSTR, PFR, conversion, equilibrium, Gibbs)

## Flash, distillation, absorption, membranes, adsorption and solids

Section file: `docs/ai/capabilities/separations.md` (https://www.choupo.org/llm/capabilities/separations.md)

- Flash, phase split (VLE, LLE, bubble/dew point)
- Specified flash (PH, PS, TV/F, PV/F; isentropic expansion, throttling, wet steam quality)
- Distillation (column, MESH, shortcut, Fenske-Underwood-Gilliland)
- Absorption, stripping, extraction
- Gas-solid (cyclone, bag filter, conveying)
- Particle-size distribution on one grid (sieve classes, PSD, d50, d80, Sauter mean, specific surface, blending ...)
- Size reduction (milling, grinding, comminution, ball mill, Bond work index, breakage)
- Classification of a powder or slurry on the size grid (screen, sieve, classifier, hydrocyclone, partition ...)
- Carried quantities on a stream (a size distribution, a material's mass flow, a polymer's chain ...)
- Solid-liquid separation of a slurry (cake filtration, rotary vacuum drum, filter press, washing a cake ...)
- Membranes (RO, NF, UF, diafiltration)
- Characterising a membrane from a laboratory record (an uncharged solute for r_p and the thickness ...)
- Electrodialysis (ED stack, limiting current)
- Adsorption, PSA, ion exchange (fixed-bed breakthrough, numerical dispersion, convection scheme)
- Fixed-bed transport correlations (axial dispersion, film coefficient, LDF constant from resistances in series)
- Designing a column for a real, strongly non-ideal mixture (what a simple column can make ...)
- Minimum reflux, stage count and feed stage of a DECLARED product pair before any column ...
- The feed stage of a column of fixed height (the U of reboiler duty against ...)
- Designing a PLANT of columns with a recycle, from the products inwards (the network balance ...)

<!--INDEX:END-->

## Beyond the index

The full list of unit operations, with their keys, is
`docs/ai/unit-ops.md`.  The catalogue of thermodynamic and property models is
https://www.choupo.org/llm/models.md; it describes the stable release it names
in its first lines, not the development line, so a model added since may be
missing from it (check `docs/ai/thermo.md`).

Opening the assistant's answer in the browser app: File, Open Case from AI
answer (paste the whole reply; a complete case opens like a .zip, a changes-only
answer is applied to the open case); the format is `docs/ai/brief.md` section 2.
