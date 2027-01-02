# Capability index: does Choupo do X?

This page is an INDEX, short enough to read whole: one line per concept, under
the section file that answers it.  Find the concept's line, then read ONLY
that section file (search it for the concept).  This page is also the door
BEFORE you say a concept is missing or write a block from memory: a concept
with no line here is not in Choupo, say so.  To DESIGN a process read the
brief (https://github.com/choupo-admin/choupo/blob/main/docs/ai/brief.md).  Components and pairs:
https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md.

A section file answers four things, kept apart: **Computes** (the engine
solves and publishes it), **Balances only** (mass and enthalpy move, no
machine is modelled: the tablet cases' `tabletPress` is a `unit:splitter`),
**Checks** (a declaration is tested, refused or announced, nothing new is
computed) and **Missing** (not in Choupo: do not invent it, declare it an
assumption in DESIGN.md).

Names are held to the source tree by a gate.  `unit:<type>`, `batchUnit:`,
`dynUnit:` are unit types (`type <t>;` in `system/flowsheetDict`: steady,
batch, time-integrated); `op:<type>` a property-bench operation (`type <t>;`
in `system/propsDict`); `pass:<name>` a top-level `system/postDict` block;
`sizer:<type>` an entry of `sizing { units ( ... ) }`; `kind:<word>` a
`sizer:ratedMachine` kind (`designRules { kind <word>; }`); `key:<name>` a
dictionary key; `controller:<type>` an element of `controllers ( ... )`;
`pack:<name>` the task pack, https://www.choupo.org/llm/packs/<name>.md.
A witness is a tutorial case by its full path under
https://github.com/choupo-admin/choupo; it opens in the app under that name.

<!--INDEX:BEGIN-->

## Heat transfer, fluid flow, machines and bought sizes

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/heat-pressure.md

- Kettle reboiler boiling side (nucleate pool boiling without a surface ...)
- Vertical thermosiphon reboiler (thermosyphon, flow boiling in tubes, in-tube boiling ...)
- A gas in a pipe (compressible gas line, natural gas ...)
- A steam ejector, or a nozzle (steam jet ejector, vacuum ...)
- A non-Newtonian liquid in a pipe (laminar pressure drop of ...)
- Agitation power of a stirred vessel (impeller power, power number ...)
- A heat-exchanger network that meets the pinch targets, and one ...
- Heat exchange (heater, cooler, exchanger, condenser, pinch)
- Cooling tower (evaporative water cooling, Merkel number, approach to the ...)
- Pumps, compressors, pipes (pressure drop, hydraulics)
- Turbine on its outlet pressure (a condensing Rankine cycle; steam ...)
- A turbine stage fed with wet steam (wet-steam turbine, low-pressure ...)
- A machine as a chain of stages (four compressor or ...)
- A boiler as three sections against a gas (heat recovery ...)
- A surface condenser that condenses almost all of its steam ...
- Air in the steam of a condenser (non-condensable, air-cooling zone ...)
- A deaerator as one equilibrium contact (feedwater heated by saturated ...)
- The boiler, the surface condenser and the deaerator read as ...
- Choosing a centrifugal pump (specific speed, expected efficiency, NPSH required ...)
- Which compressor, and how far can I turn it down ...
- A calculated size turned into a bought one (a declared ...)
- From the calculated to the bought, as a lesson (margin ...)
- Why utilities far from ambient cost more, why hot heat ...
- Which working fluid a heat pump should use: coefficient of ...
- A pressure-relief valve and the causes of overpressure (PSV, safety ...)
- A packed-bed correlation at a list of points, held against ...

## Solvers, optimisation, dynamics, control and diagnosis

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/numerics-control.md

- The figure a control engineer looks at first (a loop's ...)
- Analytic derivatives of an activity model, an analytic MESH Jacobian ...
- Sensitivities of a unit's outlets to its feeds and specification ...
- Analytic derivatives of ln phi (d ln phi/dx, dT, dP ...)
- Is this symmetric matrix indefinite, and how many positive, negative ...
- Can Choupo solve a nonlinear program (smooth objective, nonlinear equalities ...)
- Several local optima of a blend with quality limits (a ...)
- Least fresh water of operations with a fixed contaminant load ...
- Fault detection and diagnosis (what is wrong with the plant ...)
- Why chemistry is stiff and how a solver goes fast ...
- evaluationBlock, threads, evaluationCpuLimit in options of method mads; (C587 S-A3a) ...
- search (none, speculative or quadratic) in options of method mads ...
- objective { kind weightedSum; terms ( { kpi <response>; weight ...)
- method bayesian; (C499): Bayesian optimisation for an expensive simulation, opt-in ...
- <stream>.pH as a response of a sweep, gridSweep, design spec ...
- fdMode auto; in method sqp (C496, reviewed): opt-in noise-aware finite ...
- method interiorPoint; in the optimisation driver: opt-in; the bounded, constrained ...
- hessianUpdate bfgs
- method columnRelaxation; in the optimisation driver (C587 S-B4a): the relaxed ...
- Which optimiser to use and how to read it (Nelder-Mead ...)
- Whole-number and yes-or-no design decisions (MINLP: number of stages or ...)
- How an interior-point optimizer finds the minimum, in pictures for ...
- Where a concept is explained across the EduTools chapters, and ...
- Where to put a control loop (degrees of freedom, valves ...)
- Why a correctly sized control valve still controls badly (authority ...)
- Process control (PID, step response, loops)
- Dynamics without control (start-up, feed and bleed)
- Recycles (tear streams)

## Pharmaceutical (oral solid dose) plant and batch manufacture

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/pharma-plant.md

- Batch plan, lots, campaigns, Gantt chart (scheduling, cycle time, number ...)
- Machine utilisation (does one machine carry the lot? equipment rating ...)
- Tablet compression (tablet press, compaction, tabletting, tablet hardness)
- Granulation (wet granulation, high-shear granulator, roller compaction, dry granulation)
- Drying (fluid-bed dryer, tray dryer, coating dryer, LOD)
- Spray drying (spray dryer, amorphous solid dispersion, atomiser)
- Blending, milling, screening, coating, packaging
- Clean utilities: HVAC air changes and purified water (cleanroom air ...)
- GMP building, room grades, airlocks, pressure cascade (cleanroom layout, gowning ...)
- Operator panel of a batch run (alarms, limits, displays, operator ...)
- API synthesis, crystallisation, isolation (batch reactor, filtration, centrifuge)

## Plot plan, drawings, equipment list, cost and economics

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/plant-design.md

- Plot plan and site layout (plant layout, equipment spacing, pipe ...)
- Equipment list and tags (equipment register, tag numbers)
- Process flow diagram sheet (PFD, stream table, flowsheet drawing)
- Capital cost (CAPEX, equipment cost, bare-module cost, FCI)
- Quotes (vendor price, installed cost, building cost)
- Operating cost (OPEX, cost of manufacture, raw materials, utilities)
- Labour (operators per shift, crew)
- Profitability: NPV, IRR, payback, sensitivity (cash flow, tornado)
- Effluent (wastewater, cleaning effluent, waste)
- A separation whose equipment is not chosen yet (declared removal ...)

## Phase diagrams (ternary maps, envelopes), mixture models and fits (the `props` bench)

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/properties-models.md

- What does Choupo have for this pair or compound? (binary ...)
- One pair, two parametrisations (a partially miscible pair fitted to ...)
- A ternary system that binary NRTL pairs misrepresent (extended NRTL ...)
- Ethanol + water + benzene with two liquids (heterogeneous azeotropic ...)
- Liquid volume of a cubic equation of state (volume translation ...)
- A cubic equation of state fed a low-pressure activity model ...
- Phase diagrams of a mixture (P-T envelope of a feed ...)
- A cubic equation of state's alpha function (SRK, PR) fitted ...
- Property bench (phase diagrams, steam tables, psychrometry, parameter fitting)
- Lithium bromide-water properties (LiBr solution, absorption chiller, absorption refrigeration working ...)
- Dose to a target pH on the bench (titration, how ...)
- Pitzer mixing terms from measured solubilities (fit theta and psi ...)
- Which ion pairs a Pitzer set activates, and which solubility ...
- Pitzer parameter set (a family of Pitzer records with its ...)
- Solubility of lithium carbonate against temperature (Li2CO3 retrograde solubility, zabuyelite ...)
- Cooling an aqueous solution into the ice field (freezing path ...)
- CO2 partial pressure over a loaded amine and its heat ...
- Reference (multiparameter Helmholtz) equations of state: water IAPWS-95, CO2 Span-Wagner ...
- Liquid density a pump or a CSTR uses (water at ...)
- A liquid that does not evaporate used as a solvent ...
- Judging where a fitted activity model may be trusted (the ...)
- Open programs that compute a property from the molecule (quantum ...)
- A gas dissolved in a mixed solvent (hydrogen in aniline ...)
- Enthalpy, entropy and heat of fusion of ice against temperature ...

## Property sources, measured data and case views (residue curves, petroleum cuts, estimates)

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/properties.md

- Dimensionless groups of a fluid, and its molar mass (Prandtl ...)
- Where a pure phase's enthalpy, entropy, Gibbs energy, heat capacity ...
- Where a unit's liquid properties come from (liquid density source ...)
- A case that references the catalogue instead of carrying copies ...
- One property dictionary with named variants (per-unit property choice, a ...)
- Several laws for one property in a record (two viscosity ...)
- Liquid diffusivity of a mixture (a column's liquid film, infinite ...)
- A property given as measured points (a table instead of ...)
- A liquid MIXTURE property given as measured rows over temperature ...
- A liquid whose viscosity depends on the shear rate (a ...)
- The measurements a binary pair stands on, drawn beside the ...
- The ternary map of a process case (residue curves of ...)
- Petroleum fraction, TBP curve, pseudo-components (crude cuts, API gravity, Watson ...)
- Relative volatility of the olefin splitters against measured VLE (propylene/propane ...)
- Hydrocarbon and light-gas mixtures from dilute gas to compressed liquid ...
- A compound with predicted properties (predicted component, estimated properties of ...)
- An activity coefficient with parameters predicted by a neural network ...
- Predicting an activity coefficient from molecular groups (UNIFAC, modified UNIFAC ...)
- A UNIQUAC pair with no fitted record (predicted pairs, UNIFAC ...)
- A PROOF that a liquid is stable (a column stage ...)
- Extended UNIQUAC electrolyte model (Thomsen, Debye-Hueckel plus UNIQUAC, ion-specific parameters ...)

## Reactors, kinetics and reaction mechanisms

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/reactions.md

- Where a product comes from and when a vessel ignites ...
- A fed-batch fermentation or a yeast culture from a published ...
- Which reactions make and destroy each species (rate of production ...)
- How a rate constant is measured (pseudo-first-order decay, k' against ...)
- Assembling a mechanism from the reaction library and testing it ...
- Which reaction governs an ignition (ignition-delay sensitivity, normalised sensitivity coefficient ...)
- A stiff integrator that reuses the Jacobian (seulex, extrapolation, linearly-implicit ...)
- Analytic Jacobian of a reaction mechanism (stiff kinetics faster, Jacobian ...)
- Several vessels in one batch run, each its own step ...
- Sparse linear algebra for a large mechanism (hundreds to a ...)
- Gibbs reactor solved by an interior-point optimizer (model interiorPoint, element ...)
- Adiabatic gas reactor at constant pressure (an ideal-gas cell at ...)
- Radicals and other gas-only species (OH, H, O, HO2, CH3 ...)
- Pressure-dependent reaction rates (PLOG, a rate constant that depends on ...)
- CHEMKIN forms of a real mechanism (species on both sides ...)
- Library of elementary gas-phase reactions (reaction library, kinetics database, a ...)
- Steam cracking of ethane, molecular reaction scheme (ethylene yield, cracking ...)
- Reactors (CSTR, PFR, conversion, equilibrium, Gibbs)
- Dose a stream to a target pH in a flowsheet ...

## Flash, distillation, absorption, membranes, adsorption and solids

Section file: https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/separations.md

- Flash, phase split (VLE, LLE, bubble/dew point)
- Specified flash (PH, PS, TV/F, PV/F; isentropic expansion, throttling, wet ...)
- Distillation (column, MESH, shortcut, Fenske-Underwood-Gilliland)
- Tray hydraulics of a column, sieve or moving valve (flood ...)
- Which column stages carry two liquids (stage liquid splitting, outer ...)
- Reflux returned to a lower stage, reflux distributed over stages ...
- Heat on a column stage (side reboiler, side condenser, interheater ...)
- Subcooled reflux inside the rigorous column (reflux colder than its ...)
- Absorption, stripping, extraction
- Gas-solid (cyclone, bag filter, conveying)
- Particle-size distribution on one grid (sieve classes, PSD, d50, d80 ...)
- Size reduction (milling, grinding, comminution, ball mill, Bond work index ...)
- Classification of a powder or slurry on the size grid ...
- Carried quantities on a stream (a size distribution, a material's ...)
- Solid-liquid separation of a slurry (cake filtration, rotary vacuum drum ...)
- Membranes (RO, NF, UF, diafiltration)
- Characterising a membrane from a laboratory record (an uncharged solute ...)
- An ultrafiltration bench fitted: water permeability from pure-water fluxes, film ...
- Electrodialysis (ED stack, limiting current)
- Adsorption, PSA, ion exchange (fixed-bed breakthrough, numerical dispersion, convection scheme)
- Fixed-bed transport correlations (axial dispersion, film coefficient, LDF constant from ...)
- Designing a column for a real, strongly non-ideal mixture (what ...)
- Minimum reflux, stage count and feed stage of a DECLARED ...
- The feed stage of a column of fixed height (the ...)
- Designing a PLANT of columns with a recycle, from the ...
- Heat pump on a column (MVR loop and its exergy ...)

<!--INDEX:END-->

## Beyond the index

Unit keys: [`docs/ai/unit-ops.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/unit-ops.md); models: https://www.choupo.org/llm/models.md
(the stable release, not the development line: check [`docs/ai/thermo.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/thermo.md)).
Opening an assistant's answer in the app: File, Open Case from AI answer; the
format is [`docs/ai/brief.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/brief.md) section 2.
- Enthalpy and entropy of ice, heat of fusion of water, ice as DATA in water.dat (anchor `fusion`) ...
