# Choupo EduTools: the catalogue of teaching tools

GENERATED from `generated/methodTools.json` by `bin/curate/gen_ai_edutools.py`; do not edit by hand.  For a student who wants to LEARN a method.  For "can the engine compute X?" read `capabilities.md`.

An EduTool explains one method on worked examples and sets the method's answer beside the engine's.  You explain; the tool computes: quote no number of your own.  Open one in the app's EduTools tab or at `https://www.choupo.org/app/?workspace=methods&tool=<id>` (with the id below); the list is https://www.choupo.org/edutools/.  There are 176 live tools.  For the ONE section that explains a concept read `edutools-concepts.md`.

## Tools by branch of the curriculum (teaching order)

Level after each id: I = introductory, C = core, A = advanced.

### How Choupo works

The case a run reads, the log it writes and what the result is worth: the pages to open first.

- Assembly of a case from its dictionaries (`case-assembly`, I): Folders, grammar, order of reading and record precedence of a case.
- The run log (`run-log`, I): Header, unit traces, verdicts and exit codes of an engine run.
- What makes a model useful? (`useful-model`, I): One motor sized by a law, a correlation and a rule.
- Proof and assumption (`logic-and-measurement`, C): What a run proves for any input, what only a measurement gives.

### 1. Process formulation and balances

Boundary, streams, basis, unknowns and specifications before any equation is solved.

- Process formulation (`process-formulation`, C): Boundary, streams, basis, unknowns and specifications, and the closure of a balance.
- Recycle and purge (`recycle-and-purge`, C): Two boundaries of a loop: recycle ratio, conversion per pass, purge.

### 2. Thermodynamics

State, laws and properties; the equations of state, phase and chemical equilibrium; electrolytes; exergy.

- System, state and balances (`thermodynamic-system`, I): System and boundary; mass, energy and entropy balances; state variables.
- Temperature (`what-is-temperature`, I): Heat direction, units and scales, thermometer measurement, reported value.
- Thermometer validation (`thermometer-trust`, C): Gas thermometer, ITS-90 and the limits of agreement as validation.
- Entropy (`what-is-entropy`, I): Entropy balance, third-law datum, the ledger of a gas, generation.
- Experiments in thermodynamics (`thermo-experiments`, I): Predict, then read the engine: piston, tank, valve and a boiling mixture.
- Gibbs energy and chemical potential (`gibbs-chemical-potential`, C): Gibbs energy as the potential at fixed T and P; chemical potential.
- States of a pure fluid (`pure-fluid-states`, C): Saturation line, quality, lever rule and latent heat of water.
- Electricity from heat: the steam cycle (`rankine-cycle`, I): Boiler, turbine, condenser and pump: the steam cycle on the T-s diagram.
- Stages (`machine-stages`, C): Compressor and turbine split into stages, with and without cooling.
- Boiler, condenser, deaerator (`steam-cycle-equipment`, C): Boiler, condenser and deaerator read as flowsheets of recorded runs.
- How a heat pump works (`heat-pump-cycle`, I): Why a change of pressure moves heat uphill, and what it costs.
- Cold from heat (`cold-from-heat`, I): Steam can make cold: absorption, the steam jet, and their costs.
- Roots of a cubic equation of state (`two-roots`, C): Roots of a cubic equation of state: spinodals, saturation, the engine's root.
- PC-SAFT equation of state (`pcsaft-theory`, A): Residual Helmholtz energy: chains, dispersion, association, roots.
- Phases in contact (`phases-in-contact`, C): Phase rule, partial pressure, K-value, bubble and dew points.
- Phase stability and the tangent plane (`how-many-phases`, A): Gibbs energy, common tangent and tangent-plane distance of a binary liquid.
- Pair parameters from the solubility of a solid (`sle-pair`, A): NRTL pair fitted to the solubility of a solid.
- A liquid mixture and its vapour: fugacity, activity and the models (`mixture-equilibrium`, C): Fugacity, gamma-phi and phi-phi, activity, and the map of the models.
- Mixture models by the information they require (NRTL · UNIFAC · COSMO-SAC · PC-SAFT) (`four-ways-mixture`, A): Liquid-mixture models, ordered by the information each requires about a pair.
- Local-composition models (Wilson · NRTL · UNIQUAC) (`local-composition`, A): Wilson, NRTL and UNIQUAC: the equations as the engine evaluates them.
- UNIFAC (activity coefficients from groups) (`unifac-theory`, A): Activity coefficients of a liquid mixture from its structural groups.
- COSMO-SAC (`cosmo-sac-theory`, A): Activity coefficients from sigma-profiles, with the engine.
- Choosing a solvent, or a solvent mixture (`solvent-mixture`, C): Hansen distance of solvents and blends from a solute.
- Every solvent in the catalogue (`solvent-screen`, C): Every catalogue solvent and its blends, ranked for one solute.
- Binary parameters from measured data (`database-to-parameters`, A): Regress an NRTL pair on measured bubble points, and grade it.
- Validity of fitted activity-coefficient models (`fitted-model-limits`, C): Tests and limits for the use of a fitted activity-coefficient model.
- Reaction equilibrium (`reaction-equilibrium`, C): Extent of reaction, Gibbs energy slope, equilibrium constant, quotient.
- Enthalpy, standard state and equilibrium (`standard-state`, C): Enthalpy, standard state, zero of enthalpy and equilibrium constant.
- Reaction enthalpy and temperature (`reaction-enthalpy`, C): Standard reaction enthalpy at any temperature: Kirchhoff and the engine.
- Equilibrium composition maps and the temperature approach (`equilibrium-landscapes`, C): Equilibrium composition against T and P, and the approach temperature.
- Equilibrium over declared reactions (`declared-pathways`, A): Equilibrium along the declared reactions against every pathway the species permit.
- Element potentials: how a Gibbs reactor solves (`element-potential`, A): Newton on element potentials, with live engine logs.
- Gibbs equilibrium: the Claus thermal stage (`claus-gibbs`, A): Gibbs minimisation of a Claus furnace and boiler, run live.
- Synthesis gas: one gas, many products (`syngas`, C): Synthesis gas: H2/CO ratio, module, reforming, shift and cleaning.
- Ionic solutions (`ionic-solutions`, C): Charge balance, molality, ionic strength, mean coefficient, pH.
- Carbonate speciation against pH (Bjerrum) (`bjerrum`, C): Carbonate speciation against pH from 44 engine equilibrium calculations.
- Activity models for aqueous electrolytes (`electrolyte-models`, A): Davies, Pitzer and eNRTL against measured activities; the model a solution needs.
- Engineering family of electrolyte activity models (`electrolyte-engineering`, A): Bromley and Meissner beside Pitzer: one parameter per salt.
- Parameter sets and solubility (`electrolyte-parameter-sets`, A): Why ion pairs, coefficients and solubility constants are one parameter set.
- Temperature dependence of electrolyte models (`electrolyte-temperature`, A): Where an electrolyte model's temperature dependence comes from.
- Two electrolyte models side by side (`electrolyte-side-by-side`, A): Two electrolyte models on one state: the range of the two predictions.
- Salt mixtures: Pitzer mixing parameters from ternary solubility (`salt-mixing`, A): Pitzer mixing parameters θ and ψ from measured NaCl-KCl solubility.
- Sour-water stripping: speciation and the reactive column (`sour-water`, C): Speciation of H2S, CO2 and NH3 on each stage of a stripper.
- Exergy (`what-is-exergy`, C): Exergy of heat and of a stream, its destruction, second-law efficiency.

### 3. Transport phenomena

Local balances and the fluxes of momentum, heat and mass; dimensional analysis carries the lab to the plant.

- Local balances and fluxes (`local-balance`, C): Balance on a small volume, three flux laws, boundary conditions, wall flux.
- Dimensionless groups: ratios of mechanisms (`dimensionless-groups`, I): What Reynolds, Prandtl, Schmidt, Nusselt and the other groups compare.
- Dimensional analysis and the form of correlations (`correlation-simplicity`, I): Why dimensional analysis leaves correlations arbitrary, and what makes them simple.
- Separation of time scales (`fast-and-slow`, A): Reduced models from fast and slow variables, with error and window.
- Orders of magnitude (`orders-of-magnitude`, C): The numbers an engineer carries, each with its reason and its limit.

### 4. Reaction engineering

The mole balance on a reacting volume, rate constants, ideal reactors, catalysts and mechanisms.

- Mole and energy balances of a chemical reactor (`reactor-balances`, C): Mole balance of a reacting volume; batch, tank and tube design equations.
- Measurement of rate constants (`how-do-we-know-k`, C): Rate constants from decays: pseudo-first order, Arrhenius, fall-off.
- Reactor sizing: the Levenspiel plot (`levenspiel`, C): Reactor volume as an area: plug-flow integral against CSTR rectangle.
- Reactor models by the data available (`reactor-ladder`, I): Conversion, equilibrium and kinetic reactor models, chosen by the data at hand.
- Gibbs reactor and approach to equilibrium (`approach-to-equilibrium`, C): The Gibbs reactor, the temperature approach and its sign.
- Limiting reactant and feed ratio in a recycle loop (`limiting-reactant`, I): Fresh-feed and reactor-inlet ratios of a recycle loop; the limiting reactant.
- Multiple steady states of an adiabatic CSTR (Van Heerden) (`vanheerden`, C): Heat generated against heat removed: steady states, ignition, extinction.
- Catalyst pellet (Thiele modulus) (`thiele`, C): Catalyst pellet: Thiele modulus, concentration profile and effectiveness factor.
- Assembly of a methane combustion mechanism (`methane-assembly`, A): Methane mechanism assembled from library reactions, checked against a shock tube.

### 5. Unit operations

Moving fluids, heating and cooling, the separations, and the operations with solids.

- The principle of a unit operation (`unit-operation-principle`, C): Purity, recovery, separation factor, agent, stage, countercurrent.
- Flow of a fluid in a line (`flow-in-a-line`, C): Mechanical-energy balance of a line, friction factor, fittings, gravity flow.
- Centrifugal pump in its system (`pump-system`, C): System curve, pump curve, operating point, NPSH and flow control.
- Compressible flow of a gas in a pipe (`gas-line`, C): Pressure drop, choking and the longest line of a gas pipe.
- Compressible flow in a nozzle and the steam ejector (`laval-nozzle`, C): Area-velocity relation, the Laval nozzle at a back pressure, the steam ejector.
- Control valves: installed characteristic and gain (`control-valve`, C): Flow coefficient, authority, installed characteristic, gain and choking of a valve.
- Large pressure letdown: throttling, flashing, choked flow and cavitation (`letdown`, A): Pressure letdown across a valve: flashing, choked flow, cavitation, energy recovery.
- Gas compression: work, head, efficiency and staging (`compression`, C): Gas compression: head, efficiencies, discharge temperature, real gas, staging.
- Compressor selection (`compressor-choice`, C): Type from inlet volume flow and pressure ratio; sections, limits, datasheet.
- Heat transfer between two streams (`heat-between-two-streams`, C): Energy balance of each stream, local rate equation, U from series resistances.
- Heat exchanger rating (ε-NTU) (`entu`, C): Rate a heat exchanger: effectiveness, NTU and the link to LMTD.
- Cooling towers (Merkel) (`merkel`, C): Range, approach, wet bulb and the Merkel number of a cooling tower.
- The column as a system (`column-system`, C): Balances of feed, products, reflux and duties that hold for every column.
- Equilibrium flash (`flash-operating-line`, C): Flash balance, operating line, K-values, Rachford-Rice, bubble and dew points.
- The glass column: a distillation column seen from inside (`glass-column`, C): Plates, flows and temperatures of a distillation column, drawn in 3D.
- Distillation (McCabe-Thiele) (`mccabe`, C): Equilibrium stages of a binary column by the McCabe-Thiele construction.
- Ponchon-Savarit method (`ponchon-savarit`, C): Enthalpy-concentration diagram, difference points, stages and minimum reflux.
- Shortcut column design (FUG) (`fug`, C): Fenske, Underwood, Gilliland and Kirkbride against the engine's shortcut column.
- Column design (`column-design`, C): Reflux against stages, diameter, height, installed cost and the optimum reflux.
- Reboiler and condenser (`reboiler-condenser-choice`, C): A kettle and a thermosiphon on one duty, and the condenser.
- Feed-stage location (`feed-stage`, C): Optimum feed stage, and the penalty of a misplaced feed.
- Batch distillation (Rayleigh) (`rayleigh`, C): Rayleigh equation for a batch still, graphical and rectified.
- Steam distillation (`steam-distillation`, C): Two immiscible liquids boil where their vapour pressures add up.
- Equilibrium-stage and rate-based column models (`equilibrium-or-rate-based`, A): Tray efficiency, HETP and the rate-based model of a column.
- Hardware (`stages-to-hardware`, C): The decisions that turn a stage model into a real column.
- Residue curve maps (azeotropic and extractive distillation) (`residue-curves`, A): Map where a boiling ternary goes and which products a column reaches.
- A network of columns (`column-network`, A): Column sequences and plants with a recycle, on two recorded plants.
- Case study (`column-case-study`, C): One measured butane splitter, from the feed to the money.
- Two phases in counter-current contact (`phase-contact`, C): Absorption, stripping and extraction: one solute balance, two lines, least solvent.
- Stagewise absorption and stripping (`kremser`, C): Absorption factor and Kremser equation against the engine's stagewise absorber.
- Height of a packed column: transfer units (`transfer-unit`, C): Packed height as transfer units: N_OG, H_OG, film heights and HETP.
- Mass-transfer coefficients (`one-flux-many-units`, C): Film coefficients, Henry constants, overall coefficients and reaction in the film.
- Packings (`packing-correlations`, C): What the packing correlations say against what was measured.
- Liquid-liquid extraction (Hunter-Nash) (`hunter-nash`, C): Ternary diagram, tie lines and the difference point of an extraction cascade.
- Adsorption as an operation: a fluid, a solid and a capacity (`adsorption-operation`, C): Adsorption as a system: capacity, tank, bed and regeneration cycle.
- Adsorption isotherms from laboratory data (`adsorption-isotherms`, C): Linear, Langmuir and Freundlich isotherms regressed on laboratory equilibrium points.
- Batch adsorption in a stirred tank (`batch-adsorption`, C): Adsorbent dose, cross-current and countercurrent stages, and uptake time.
- Fixed-bed adsorption: the breakthrough curve (`breakthrough`, C): Breakthrough curve, stoichiometric front and mass-transfer zone of a fixed bed.
- The glass adsorption column (`glass-adsorber`, C): A glass adsorption column with seven packings, drawn at true scale.
- Scale-up of a fixed-bed adsorber (length of unused bed) (`lub-scaleup`, C): Plant bed length and diameter from a laboratory breakthrough curve.
- Elution chromatography (`chromatography`, C): Retention, plate height, resolution and overload of an elution column.
- Selection of an adsorbent (`adsorbent-selection`, C): Classes, selectivity, working capacity and regeneration of eight industrial adsorbents.
- Moisture and heat balances of a dryer (`drying-balance`, C): Water to remove, heat required, heat supply and vapour destination of dryers.
- Psychrometrics (`psychro`, C): Humid-gas properties and the psychrometric chart, computed at the pressure set.
- Equilibrium moisture content (`equilibrium-moisture`, C): The moisture a solid dries toward in a gas of given state.
- Drying curve (batch dryer) (`drying`, C): Batch drying: the drying curve, its two periods and the drying time.
- Selection of dryers (`dryer-selection`, C): Dryer types by feed form, heat sensitivity, scale, mode and heat supply.
- Freeze drying: where the vapor goes (`freeze-drying`, C): Condenser, vacuum pump, choked duct, air and valve of a freeze dryer.
- Dryer diagnosis (`dryer-diagnosis`, C): Find whether air, residence time or equilibrium limits a dryer.
- The membrane as a separator (`membrane-separation`, C): Balances, recovery, rejection, flux and wall concentration of any membrane process.
- Ultrafiltration bench: PEG and salt on a plate-and-frame module (`uf-virtual-lab`, C): Ultrafiltration bench: tables, plateau and optimum concentration.
- Batch membrane filtration (UF/NF) (`batch-membrane`, C): Concentration and diafiltration of a UF/NF batch: closed forms and engine.
- Fluidised beds: minimum fluidisation, regimes and bubbles (`fluidised-beds`, C): Minimum fluidisation, Geldart groups, regimes, bubbles and gas bypass.
- Settling, thickening and centrifuging (`solid-liquid-separation`, C): Thickener area, centrifuge cut size and the hydrocyclone.
- Cake filtration: the filter-press cycle (`filter-press-cycle`, C): Best volume per cycle of a filter press and its flat maximum.
- Crystallization (`crystallization`, C): Yield, population balance and moments of the crystal size distribution.
- Particle size, milling and screening (`particle-size-milling`, C): Size distributions, breakage in a mill, screens and the closed circuit.

### 6. Synthesis, design and economics of processes

From the product and the capacity to the route, the integration and the investment decision.

- From product to investment (`product-to-investment`, C): Capacity, economic potential and the order of design decisions.
- Screening routes to a product (methanol) (`route-screening`, C): Screening routes to a product, cheapest filter first.
- Heating and cooling utilities (`utilities-heat-quality`, C): Utility levels, the level each duty takes, and the work of cold.
- Pinch analysis (`pinch-composite`, C): Composite curves, the problem table and the minimum hot and cold utility.
- From targets to a network (`heat-exchanger-network`, A): From pinch targets to a network that meets them.
- Fresh water and reuse (`water-network`, A): Least fresh water of operations with a fixed load.
- Not the villain (`column-exergy-heat-pump`, C): Where a column's exergy goes, and what a heat pump saves.
- From the calculated to the bought (`calculated-to-bought`, C): Margin and stock between a calculated size and a bought one.
- Materials of construction, seals and gaskets (`materials`, C): Materials of construction, seals and gaskets: wall and cost in each material.
- Plant layout: where each item stands, and why (`plant-layout`, C): Separation, wind and zone checks and pipe lengths of a plot plan.
- The GMP interior of a tablet plant: rooms, air and the ways through them (`gmp-layout`, C): Rooms, cleanliness grades, pressures and routes of a tablet plant building.
- Batch plant organisation: lots, campaigns and the Gantt chart (`campaign-plan`, C): Lots, limiting cycle time, campaigns and yearly hours of a batch plant.
- Books from zero (`economics-from-zero`, C): The three statements of one plant, one change at a time.
- Front-end loading and estimate classes (`front-end-loading`, I): Estimate classes, stage gates and when two cost bands separate options.
- Capital cost of a plant (`plant-cost`, C): Fixed capital from purchased cost: size, index, bare-module, Lang, loan.
- Operating cost, cash flow and break-even of a plant (`plant-running-cost`, C): Cost of manufacture, cash flow, NPV, payback and break-even of a plant.
- Errors in the economics of a plant (`economics-errors`, C): Eight recurring economics errors against the engine's cash flow of a plant.
- Where to build it, what to make, and what it sells for (`site-process-price`, C): Site ranking, patent mass basis and the margin chain to shelf price.
- Demand forecast for a drug product (`demand-forecast`, C): Three demand forecasts on one history, set beside two engine runs.
- Competition (`chemical-competition`, C): Cost curve, marginal producer, capacity cycle, contracts and barriers to entry.
- Patent expiry and generic entry (`patent-expiry`, I): Price erosion, generic volume and the economics of an expiring patent.
- Intellectual property as competitive strategy (`ip-strategy`, I): Patent, trade secret and filing timing: criteria, cases and legal limits.
- Economic appraisal and project risk: lessons from the Sines PTA plant (`sines-pta`, C): Appraisal of a commodity plant: spread, offtake, NPV and break-even.

### 7. Dynamics, instrumentation and control

Response to a disturbance, loops and their stability, alarms and the diagnosis of a fault.

- The tank in time (`tank-response`, C): The tank with accumulation: ramp, first-order lag, Bode point, self-regulation.
- Where to put a control loop (`loop-placement`, C): Valve count, inventory first, loop pairing by relative gain.
- Distillation column control (`column-control`, C): Control structures of a two-product column and its temperature-sensing tray.
- Frequency response (Bode diagram) (`bode`, C): Frequency response of loops: Bode diagram, crossover frequencies, stability margins.
- Operator panels and alarms (`operator-panels`, C): Panel elements, display forms and alarm limits on an engine-run batch rig.
- Fault detection and diagnosis (`fault-diagnosis`, C): Limits, residuals, redundancy, reconciliation and control charts for plant faults.
- Data reconciliation, and how Bayes helps (`data-reconciliation`, A): Reconciled plant flows, gross-error tests and priors, from the engine.

### 8. Process safety

Inherent safety, overpressure, the radiation and dispersion of a release, and containment.

- Process safety: inherent safety and layers of protection (`process-safety`, I): Removal of the hazard before protective layers are added.
- Designing for overpressure: scenarios, devices and relief sizing (`overpressure`, C): Relief scenarios, pressure levels and sizing of gas, liquid and fire devices.
- Pool-fire radiation and the distance it sets (`pool-fire`, C): Radiant flux of a pool fire and the distance to each threshold.
- Stack height: Gaussian plume dispersion (`stack-dispersion`, C): Least stack height that keeps the ground concentration under a limit.
- Secondary containment: designing a bund (`bund`, C): Geometric, net and useful capacity of a bund, and four failure scenarios.

### 9. Computational methods and data

From equations and measurements to a verifiable result: property data, regression, solvers and optimisation.

- From equations to a result (`equations-to-result`, C): Residual, iteration, order, tolerance and measurement uncertainty.
- Origin of property data (measurement, correlation, Joback) (`property-origins`, C): Measured, correlated and estimated property values; Joback group contribution.
- Sources of property data (selection, licence, provenance) (`property-data-sources`, I): Where property data come from, their licences, and a held-out fit.
- Consistency of property data (`property-trust`, C): Consistency tests of property records and measured equilibrium data.
- Least squares: what a fitted parameter is worth (`least-squares`, C): Fitted parameters: Levenberg-Marquardt, covariance, intervals, held-out verdict.
- Fitting and testing a binary pair: from a request to a decision (`sentence-to-decision`, A): Fit, held-out test and verdict of a binary pair, run live.
- Model choice (`choosing-a-model`, C): What a model asks and what it gives, weighed for one decision.
- Linear algebra of the Newton step (`linear-algebra-without-pain`, C): LU factorisation, pivoting, conditioning, block structure and definiteness.
- Stiff chemical kinetics and stiff integrators (`stiff-chemistry`, A): Stability limits, Jacobians and the cost of stiff integrators in kinetics.
- Relaxation (the first rung of recycle numerics) (`relaxation`, C): Relaxation factor and loop gain of a recycle, with measured engine runs.
- Wegstein acceleration (closing a recycle) (`wegstein`, C): Wegstein acceleration of a recycle: secant, coefficient and clamp per tear variable.
- Tear streams (where to cut a recycle) (`tear-streams`, C): Where to cut a recycle: tears, declared order and the engine's refusals.
- Quadratic programming with constraints (active set) (`active-set-qp`, A): The working set of a constrained quadratic programme, and its multipliers.
- Quasi-Newton methods: DFP and BFGS (`quasi-newton`, A): How an optimiser learns curvature from its steps: DFP and BFGS.
- Optimisation of a flowsheet (`optimizers`, A): Nelder-Mead, SQP, MADS, Bayesian optimisation; shadow prices; integer variables (MINLP).
- Local optima and a bound (`global-optimisation`, A): Local optima of a blend, and the bound that closes the gap.
- Interior-point method: barrier, filter and restoration (`interior-point`, A): Interior-point optimizer: barrier, filter, restoration and inertia, from recorded runs.

### Reference shelf

Look-up pages only: the heuristics index, the tree of chemistry, the open molecular tools.

- Design heuristics (choosing equipment before simulating) (`rules-of-thumb`, I): Design heuristics and the index of the Process Design Heuristics guide.
- The tree of chemistry: a hundred products, eleven roots (`tree-of-chemistry`, I): Commodity chemicals as one graph of routes from eleven roots.
- From molecular structure to properties: the open tools (`open-molecular-tools`, A): Open programs that compute properties from molecular structure, with licences.

## Guided sequences (one subject, several tools in order)

- How Choupo works (`how-choupo-works`): `case-assembly`, `run-log`, `useful-model`, `logic-and-measurement`.
- State, laws and properties (`thermodynamics`): `thermodynamic-system`, `what-is-temperature`, `thermometer-trust`, `what-is-entropy`, `thermo-experiments`, `gibbs-chemical-potential`.
- Pure substances and cycles (`pure-fluids-cycles`): `pure-fluid-states`, `rankine-cycle`, `machine-stages`, `steam-cycle-equipment`, `heat-pump-cycle`, `cold-from-heat`.
- Equations of state (`equations-of-state`): `two-roots`, `pcsaft-theory`.
- Phase equilibrium (`phase-equilibrium`): `phases-in-contact`, `how-many-phases`, `sle-pair`.
- Liquid-mixture models (`mixtures`): `mixture-equilibrium`, `four-ways-mixture`, `local-composition`, `unifac-theory`, `cosmo-sac-theory`, `solvent-mixture`, `solvent-screen`, `database-to-parameters`, `fitted-model-limits`.
- Chemical equilibrium (`chemical-equilibrium`): `reaction-equilibrium`, `standard-state`, `reaction-enthalpy`, `equilibrium-landscapes`, `declared-pathways`, `element-potential`, `claus-gibbs`, `syngas`.
- Electrolyte solutions (`electrolyte-solutions`): `ionic-solutions`, `bjerrum`, `salt-mixing`, `sour-water`.
- Electrolyte activity models (`electrolyte-model-choice`): `electrolyte-models`, `electrolyte-engineering`, `electrolyte-parameter-sets`, `electrolyte-temperature`, `electrolyte-side-by-side`.
- Dimensional analysis and scales (`modelling`): `dimensionless-groups`, `correlation-simplicity`, `fast-and-slow`, `orders-of-magnitude`.
- 4. Reaction engineering (`reactors`): `reactor-balances`, `how-do-we-know-k`, `levenspiel`, `reactor-ladder`, `approach-to-equilibrium`, `limiting-reactant`, `vanheerden`, `thiele`, `methane-assembly`.
- Fluid movement (`pressure-and-flow`): `flow-in-a-line`, `pump-system`, `gas-line`, `laval-nozzle`, `control-valve`, `letdown`, `compression`, `compressor-choice`.
- Heating and cooling (`heat`): `heat-between-two-streams`, `entu`, `merkel`.
- Distillation (`distillation`): `column-system`, `flash-operating-line`, `glass-column`, `mccabe`, `ponchon-savarit`, `fug`, `column-design`, `reboiler-condenser-choice`, `feed-stage`, `rayleigh`, `steam-distillation`, `equilibrium-or-rate-based`, `stages-to-hardware`, `residue-curves`, `column-network`, `column-case-study`.
- Absorption and extraction (`absorption-extraction`): `phase-contact`, `kremser`, `transfer-unit`, `one-flux-many-units`, `packing-correlations`, `hunter-nash`.
- Adsorption (`adsorption`): `adsorption-operation`, `adsorption-isotherms`, `batch-adsorption`, `breakthrough`, `glass-adsorber`, `lub-scaleup`, `chromatography`, `adsorbent-selection`.
- Drying (`drying`): `drying-balance`, `psychro`, `equilibrium-moisture`, `drying`, `dryer-selection`, `freeze-drying`, `dryer-diagnosis`.
- Membranes (`membranes`): `membrane-separation`, `uf-virtual-lab`, `batch-membrane`.
- Solid-liquid separation (`solid-liquid-separation`): `solid-liquid-separation`, `filter-press-cycle`.
- Energy and water integration (`energy-integration`): `utilities-heat-quality`, `pinch-composite`, `heat-exchanger-network`, `water-network`, `column-exergy-heat-pump`.
- Layout and materials (`layout-materials`): `materials`, `plant-layout`, `gmp-layout`.
- Costs and risk (`economics`): `economics-from-zero`, `front-end-loading`, `plant-cost`, `plant-running-cost`, `economics-errors`, `site-process-price`, `demand-forecast`, `chemical-competition`, `patent-expiry`, `ip-strategy`, `sines-pta`.
- Loops (`control-loops`): `loop-placement`, `column-control`.
- Alarms and diagnosis (`alarms-diagnosis`): `operator-panels`, `fault-diagnosis`, `data-reconciliation`.
- Fire and dispersion (`fire-dispersion`): `pool-fire`, `stack-dispersion`.
- Properties and estimation (`property-estimation`): `property-origins`, `property-data-sources`, `property-trust`.
- Regression and validation (`regression-validation`): `least-squares`, `sentence-to-decision`, `choosing-a-model`.
- Algebraic and differential equations (`equations`): `linear-algebra-without-pain`, `stiff-chemistry`.
- Flowsheets (`flowsheets`): `relaxation`, `wegstein`, `tear-streams`.
- Optimisation (`optimisation`): `active-set-qp`, `quasi-newton`, `optimizers`, `global-optimisation`, `interior-point`.
