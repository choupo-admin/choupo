# Choupo EduTools: the catalogue of teaching tools

GENERATED from `generated/methodTools.json` (the registry the app renders) by `bin/curate/gen_ai_edutools.py`; do not edit by hand.  Use this page when a student wants to LEARN a method (McCabe-Thiele, psychrometrics, an isotherm, a fit...).  For "can the engine compute X?" read `capabilities.md` instead.

An EduTool explains one method on worked examples and sets the method's answer beside the engine's.  You explain; the tool computes: quote no number of your own.  The student opens a tool in the app's EduTools tab, or from `https://www.choupo.org/app/?workspace=methods&tool=<id>` (replace `<id>` with the id below); the browsable list is https://www.choupo.org/edutools/.  There are 128 live tools.

## Tools by branch of the curriculum (teaching order)

### How Choupo works

The case a run reads and the log it writes: the two pages to open before any other.

- **Assembly of a case from its dictionaries** (`case-assembly`, introductory): Folders, grammar, order of reading and record precedence of a case.
- **The run log** (`run-log`, introductory): Header, unit traces, verdicts and exit codes of an engine run.

### 2. Thermodynamics

State, laws and properties; the equations of state, phase and chemical equilibrium; electrolytes; exergy.

- **System, state and balances** (`thermodynamic-system`, introductory): System and boundary; mass, energy and entropy balances; state variables.
- **Temperature** (`what-is-temperature`, introductory): Heat direction, units and scales, thermometer measurement, reported value.
- **Thermometer validation** (`thermometer-trust`, core): Gas thermometer, ITS-90 and the limits of agreement as validation.
- **Entropy** (`what-is-entropy`, introductory): Entropy balance, third-law datum, the ledger of a gas, generation.
- **Experiments in thermodynamics** (`thermo-experiments`, introductory): Predict, then read the engine: the adiabatic piston, reversible against sudden.
- **Roots of a cubic equation of state** (`two-roots`, core): Roots of a cubic equation of state: spinodals, saturation, the engine's root.
- **PC-SAFT equation of state** (`pcsaft-theory`, advanced): Residual Helmholtz energy: chains, dispersion, association, roots.
- **Phase stability and the tangent plane** (`how-many-phases`, advanced): Gibbs energy, common tangent and tangent-plane distance of a binary liquid.
- **Pair parameters from the solubility of a solid** (`sle-pair`, advanced): NRTL pair fitted to the solubility of a solid.
- **Mixture models by the information they require (NRTL · UNIFAC · COSMO-SAC · PC-SAFT)** (`four-ways-mixture`, advanced): Liquid-mixture models, ordered by the information each requires about a pair.
- **Local-composition models (Wilson · NRTL · UNIQUAC)** (`local-composition`, advanced): Wilson, NRTL and UNIQUAC: the equations as the engine evaluates them.
- **UNIFAC (activity coefficients from groups)** (`unifac-theory`, advanced): Activity coefficients of a liquid mixture from its structural groups.
- **COSMO-SAC** (`cosmo-sac-theory`, advanced): Activity coefficients from sigma-profiles, with the engine.
- **Choosing a solvent, or a solvent mixture** (`solvent-mixture`, core): Hansen distance of solvents and blends from a solute.
- **Binary parameters from measured data** (`database-to-parameters`, advanced): Regress an NRTL pair on measured bubble points, and grade it.
- **Validity of fitted activity-coefficient models** (`fitted-model-limits`, core): Tests and limits for the use of a fitted activity-coefficient model.
- **Enthalpy, standard state and equilibrium** (`standard-state`, core): Enthalpy, standard state, zero of enthalpy and equilibrium constant.
- **Reaction enthalpy and temperature** (`reaction-enthalpy`, core): Standard reaction enthalpy at any temperature: Kirchhoff and the engine.
- **Equilibrium composition maps and the temperature approach** (`equilibrium-landscapes`, core): Equilibrium composition against T and P, and the approach temperature.
- **Equilibrium over declared reactions** (`declared-pathways`, advanced): Equilibrium along the declared reactions against every pathway the species permit.
- **Element potentials: how a Gibbs reactor solves** (`element-potential`, advanced): Newton on element potentials, with live engine logs.
- **Gibbs equilibrium: the Claus thermal stage** (`claus-gibbs`, advanced): Gibbs minimisation of a Claus furnace and boiler, run live.
- **Synthesis gas: one gas, many products** (`syngas`, core): Synthesis gas: H2/CO ratio, module, reforming, shift and cleaning.
- **Carbonate speciation against pH (Bjerrum)** (`bjerrum`, core): Carbonate speciation against pH from 44 engine equilibrium calculations.
- **Activity models for aqueous electrolytes** (`electrolyte-models`, advanced): Davies, Pitzer and eNRTL against measured activities; the model a solution needs.
- **Salt mixtures: Pitzer mixing parameters from ternary solubility** (`salt-mixing`, advanced): Pitzer mixing parameters θ and ψ from measured NaCl-KCl solubility.
- **Sour-water stripping: speciation and the reactive column** (`sour-water`, core): Speciation of H2S, CO2 and NH3 on each stage of a stripper.
- **Exergy** (`what-is-exergy`, core): Exergy of heat and of a stream, its destruction, second-law efficiency.

### 3. Transport phenomena

Local balances and the fluxes of momentum, heat and mass; dimensional analysis carries the lab to the plant.

- **Dimensional analysis and the form of correlations** (`correlation-simplicity`, introductory): Why dimensional analysis leaves correlations arbitrary, and what makes them simple.
- **Separation of time scales** (`fast-and-slow`, advanced): Reduced models from fast and slow variables, with error and window.

### 4. Reaction engineering

The mole balance on a reacting volume, rate constants, ideal reactors, catalysts and mechanisms.

- **Mole and energy balances of a chemical reactor** (`reactor-balances`, core): Mole balance of a reacting volume; batch, tank and tube design equations.
- **Measurement of rate constants** (`how-do-we-know-k`, core): Rate constants from decays: pseudo-first order, Arrhenius, fall-off.
- **Reactor sizing: the Levenspiel plot** (`levenspiel`, core): Reactor volume as an area: plug-flow integral against CSTR rectangle.
- **Reactor models by the data available** (`reactor-ladder`, introductory): Conversion, equilibrium and kinetic reactor models, chosen by the data at hand.
- **Gibbs reactor and approach to equilibrium** (`approach-to-equilibrium`, core): The Gibbs reactor, the temperature approach and its sign.
- **Limiting reactant and feed ratio in a recycle loop** (`limiting-reactant`, introductory): Fresh-feed and reactor-inlet ratios of a recycle loop; the limiting reactant.
- **Multiple steady states of an adiabatic CSTR (Van Heerden)** (`vanheerden`, core): Heat generated against heat removed: steady states, ignition, extinction.
- **Catalyst pellet (Thiele modulus)** (`thiele`, core): Catalyst pellet: Thiele modulus, concentration profile and effectiveness factor.
- **Assembly of a methane combustion mechanism** (`methane-assembly`, advanced): Methane mechanism assembled from library reactions, checked against a shock tube.

### 5. Unit operations

Moving fluids, heating and cooling, the separations, and the operations with solids.

- **Flow of a fluid in a line** (`flow-in-a-line`, core): Mechanical-energy balance of a line, friction factor, fittings, gravity flow.
- **Centrifugal pump in its system** (`pump-system`, core): System curve, pump curve, operating point, NPSH and flow control.
- **Compressible flow of a gas in a pipe** (`gas-line`, core): Pressure drop, choking and the longest line of a gas pipe.
- **Compressible flow in a nozzle and the steam ejector** (`laval-nozzle`, core): Area-velocity relation, the Laval nozzle at a back pressure, the steam ejector.
- **Control valves: installed characteristic and gain** (`control-valve`, core): Flow coefficient, authority, installed characteristic, gain and choking of a valve.
- **Large pressure letdown: throttling, flashing, choked flow and cavitation** (`letdown`, advanced): Pressure letdown across a valve: flashing, choked flow, cavitation, energy recovery.
- **Gas compression: work, head, efficiency and staging** (`compression`, core): Gas compression: head, efficiencies, discharge temperature, real gas, staging.
- **Compressor selection** (`compressor-choice`, core): Type from inlet volume flow and pressure ratio; sections, limits, datasheet.
- **Heat transfer between two streams** (`heat-between-two-streams`, core): Energy balance of each stream, local rate equation, U from series resistances.
- **Heat exchanger rating (ε-NTU)** (`entu`, core): Rate a heat exchanger: effectiveness, NTU and the link to LMTD.
- **Cooling towers (Merkel)** (`merkel`, core): Range, approach, wet bulb and the Merkel number of a cooling tower.
- **Equilibrium flash** (`flash-operating-line`, core): Flash balance, operating line, K-values, Rachford-Rice, bubble and dew points.
- **The glass column: a distillation column seen from inside** (`glass-column`, core): Plates, flows and temperatures of a distillation column, drawn in 3D.
- **Distillation (McCabe-Thiele)** (`mccabe`, core): Equilibrium stages of a binary column by the McCabe-Thiele construction.
- **Ponchon-Savarit method** (`ponchon-savarit`, core): Enthalpy-concentration diagram, difference points, stages and minimum reflux.
- **Shortcut column design (FUG)** (`fug`, core): Fenske, Underwood, Gilliland and Kirkbride against the engine's shortcut column.
- **Column design** (`column-design`, core): Reflux against stages, diameter, height, installed cost and the optimum reflux.
- **Feed-stage location** (`feed-stage`, core): Optimum feed stage, and the penalty of a misplaced feed.
- **Batch distillation (Rayleigh)** (`rayleigh`, core): Rayleigh equation for a batch still, graphical and rectified.
- **Equilibrium-stage and rate-based column models** (`equilibrium-or-rate-based`, advanced): Tray efficiency, HETP and the rate-based model of a column.
- **Residue curve maps (azeotropic and extractive distillation)** (`residue-curves`, advanced): Map where a boiling ternary goes and which products a column reaches.
- **A network of columns** (`column-network`, advanced): Column sequences and plants with a recycle, on two recorded plants.
- **Stagewise absorption and stripping** (`kremser`, core): Absorption factor and Kremser equation against the engine's stagewise absorber.
- **Height of a packed column: transfer units** (`transfer-unit`, core): Packed height as transfer units: N_OG, H_OG, film heights and HETP.
- **Mass-transfer coefficients** (`one-flux-many-units`, core): Film coefficients, Henry constants, overall coefficients and reaction in the film.
- **Liquid-liquid extraction (Hunter-Nash)** (`hunter-nash`, core): Ternary diagram, tie lines and the difference point of an extraction cascade.
- **Adsorption isotherms from laboratory data** (`adsorption-isotherms`, core): Linear, Langmuir and Freundlich isotherms regressed on laboratory equilibrium points.
- **Batch adsorption in a stirred tank** (`batch-adsorption`, core): Adsorbent dose, cross-current and countercurrent stages, and uptake time.
- **Fixed-bed adsorption: the breakthrough curve** (`breakthrough`, core): Breakthrough curve, stoichiometric front and mass-transfer zone of a fixed bed.
- **Scale-up of a fixed-bed adsorber (length of unused bed)** (`lub-scaleup`, core): Plant bed length and diameter from a laboratory breakthrough curve.
- **Elution chromatography** (`chromatography`, core): Retention, plate height, resolution and overload of an elution column.
- **Selection of an adsorbent** (`adsorbent-selection`, core): Classes, selectivity, working capacity and regeneration of eight industrial adsorbents.
- **Moisture and heat balances of a dryer** (`drying-balance`, core): Water to remove, heat required, heat supply and vapour destination of dryers.
- **Psychrometrics** (`psychro`, core): Humid-gas properties and the psychrometric chart, computed at the pressure set.
- **Equilibrium moisture content** (`which-towel-dries-first`, core): The moisture a solid dries toward in a gas of given state.
- **Drying curve (batch dryer)** (`drying`, core): Batch drying: the drying curve, its two periods and the drying time.
- **Selection of dryers** (`dryer-selection`, core): Dryer types by feed form, heat sensitivity, scale, mode and heat supply.
- **Dryer diagnosis** (`why-did-it-not-dry`, core): Find whether air, residence time or equilibrium limits a dryer.
- **The membrane as a separator** (`membrane-separation`, core): Balances, recovery, rejection, flux and wall concentration of any membrane process.
- **Batch membrane filtration (UF/NF)** (`batch-membrane`, core): Concentration and diafiltration of a UF/NF batch: closed forms and engine.
- **Fluidised beds: minimum fluidisation, regimes and bubbles** (`fluidised-beds`, core): Minimum fluidisation, Geldart groups, regimes, bubbles and gas bypass.
- **Cake filtration: the filter-press cycle** (`filter-press-cycle`, core): Best volume per cycle of a filter press and its flat maximum.

### 6. Synthesis, design and economics of processes

From the product and the capacity to the route, the integration and the investment decision.

- **Screening routes to a product (methanol)** (`route-screening`, core): Screening routes to a product, cheapest filter first.
- **Heating and cooling utilities** (`utilities-heat-quality`, core): Utility levels, the level each duty takes, and the work of cold.
- **Pinch analysis** (`pinch-composite`, core): Composite curves, the problem table and the minimum hot and cold utility.
- **From the calculated to the bought** (`calculated-to-bought`, core): Margin and stock between a calculated size and a bought one.
- **Materials of construction, seals and gaskets** (`materials`, core): Materials of construction, seals and gaskets: wall and cost in each material.
- **Plant layout: where each item stands, and why** (`plant-layout`, core): Separation, wind and zone checks and pipe lengths of a plot plan.
- **The GMP interior of a tablet plant: rooms, air and the ways through them** (`gmp-layout`, core): Rooms, cleanliness grades, pressures and routes of a tablet plant building.
- **Batch plant organisation: lots, campaigns and the Gantt chart** (`campaign-plan`, core): Lots, limiting cycle time, campaigns and yearly hours of a batch plant.
- **Front-end loading and estimate classes** (`front-end-loading`, introductory): Estimate classes, stage gates and when two cost bands separate options.
- **Capital cost of a plant** (`plant-cost`, core): Fixed capital from purchased cost: size, index, bare-module, Lang, loan.
- **Operating cost, cash flow and break-even of a plant** (`plant-running-cost`, core): Cost of manufacture, cash flow, NPV, payback and break-even of a plant.
- **Errors in the economics of a plant** (`economics-errors`, core): Eight recurring economics errors against the engine's cash flow of a plant.
- **Where to build it, what to make, and what it sells for** (`site-process-price`, core): Site ranking, patent mass basis and the margin chain to shelf price.
- **Demand forecast for a drug product** (`demand-forecast`, core): Three demand forecasts on one history, set beside two engine runs.
- **Patent expiry and generic entry** (`patent-expiry`, introductory): Price erosion, generic volume and the economics of an expiring patent.
- **Intellectual property as competitive strategy** (`ip-strategy`, introductory): Patent, trade secret and filing timing: criteria, cases and legal limits.
- **Economic appraisal and project risk: lessons from the Sines PTA plant** (`sines-pta`, core): Appraisal of a commodity plant: spread, offtake, NPV and break-even.

### 7. Dynamics, instrumentation and control

Response to a disturbance, loops and their stability, alarms and the diagnosis of a fault.

- **Where to put a control loop** (`loop-placement`, core): Valve count, inventory first, loop pairing by relative gain.
- **Distillation column control** (`column-control`, core): Control structures of a two-product column and its temperature-sensing tray.
- **Frequency response (Bode diagram)** (`bode`, core): Frequency response of loops: Bode diagram, crossover frequencies, stability margins.
- **Operator panels and alarms** (`operator-panels`, core): Panel elements, display forms and alarm limits on an engine-run batch rig.
- **Fault detection and diagnosis** (`fault-diagnosis`, core): Limits, residuals, redundancy, reconciliation and control charts for plant faults.
- **Data reconciliation, and how Bayes helps** (`data-reconciliation`, advanced): Reconciled plant flows, gross-error tests and priors, from the engine.

### 8. Process safety

Inherent safety, overpressure, the radiation and dispersion of a release, and containment.

- **Process safety: inherent safety and layers of protection** (`process-safety`, introductory): Removal of the hazard before protective layers are added.
- **Designing for overpressure: scenarios, devices and relief sizing** (`overpressure`, core): Relief scenarios, pressure levels and sizing of gas, liquid and fire devices.
- **Pool-fire radiation and the distance it sets** (`pool-fire`, core): Radiant flux of a pool fire and the distance to each threshold.
- **Stack height: Gaussian plume dispersion** (`stack-dispersion`, core): Least stack height that keeps the ground concentration under a limit.
- **Secondary containment: designing a bund** (`bund`, core): Geometric, net and useful capacity of a bund, and four failure scenarios.

### 9. Computational methods and data

From equations and measurements to a verifiable result: property data, regression, solvers and optimisation.

- **Origin of property data (measurement, correlation, Joback)** (`property-origins`, core): Measured, correlated and estimated property values; Joback group contribution.
- **Sources of property data (selection, licence, provenance)** (`property-data-sources`, introductory): Where property data come from, their licences, and a held-out fit.
- **Consistency of property data** (`property-trust`, core): Consistency tests of property records and measured equilibrium data.
- **Least squares: what a fitted parameter is worth** (`least-squares`, core): Fitted parameters: Levenberg-Marquardt, covariance, intervals, held-out verdict.
- **Fitting and testing a binary pair: from a request to a decision** (`sentence-to-decision`, advanced): Fit, held-out test and verdict of a binary pair, run live.
- **Linear algebra of the Newton step** (`linear-algebra-without-pain`, core): LU factorisation, pivoting, conditioning, block structure and definiteness.
- **Stiff chemical kinetics and stiff integrators** (`stiff-chemistry`, advanced): Stability limits, Jacobians and the cost of stiff integrators in kinetics.
- **Relaxation (the first rung of recycle numerics)** (`relaxation`, core): Relaxation factor and loop gain of a recycle, with measured engine runs.
- **Wegstein acceleration (closing a recycle)** (`wegstein`, core): Wegstein acceleration of a recycle: secant, coefficient and clamp per tear variable.
- **Tear streams (where to cut a recycle)** (`tear-streams`, core): Where to cut a recycle: tears, declared order and the engine's refusals.
- **Quadratic programming with constraints (active set)** (`active-set-qp`, advanced): The working set of a constrained quadratic programme, and its multipliers.
- **Quasi-Newton methods: DFP and BFGS** (`quasi-newton`, advanced): How an optimiser learns curvature from its steps: DFP and BFGS.
- **Optimisation of a flowsheet** (`optimizers`, advanced): Nelder-Mead, SQP, MADS and Bayesian optimisation, with shadow prices.
- **Interior-point method: barrier, filter and restoration** (`interior-point`, advanced): Interior-point optimizer: barrier, filter, restoration and inertia, from recorded runs.

### Reference shelf

Look-up pages only: the heuristics index, the tree of chemistry, the open molecular tools.

- **Design heuristics (choosing equipment before simulating)** (`rules-of-thumb`, introductory): Design heuristics and the index of the Process Design Heuristics guide.
- **The tree of chemistry: a hundred products, eleven roots** (`tree-of-chemistry`, introductory): Commodity chemicals as one graph of routes from eleven roots.
- **From molecular structure to properties: the open tools** (`open-molecular-tools`, advanced): Open programs that compute properties from molecular structure, with licences.

## Guided sequences (one subject, several tools in order)

- **How Choupo works** (`how-choupo-works`): The case a student runs is a folder of plain dictionaries; the run log is what the engine says about it. Two chapters to read before any other, in the order a first run uses them: the assembly of a case from its dictionaries, and the run log.  Steps: Case (`case-assembly`); Run log (`run-log`).
- **State, laws and properties** (`thermodynamics`): A system and its boundary, the balances of mass, energy and entropy that hold for every system, and the variables that fix a state; then temperature, the variable that fixes the direction of heat, the validation of a thermometer, entropy, its datum and its value for a gas, and experiments with a prediction typed first.  Steps: Balances (`thermodynamic-system`); Temperature (`what-is-temperature`); Thermometry (`thermometer-trust`); Entropy (`what-is-entropy`); Experiments (`thermo-experiments`).
- **Equations of state** (`equations-of-state`): Two equations of state for the Helmholtz or pressure explicit surface of a fluid: the roots of a cubic for one pure fluid, and the association and chain terms of PC-SAFT.  Steps: Cubic roots (`two-roots`); PC-SAFT (`pcsaft-theory`).
- **Phase equilibrium** (`phase-equilibrium`): Two chapters on how many phases a mixture forms: the stability of a liquid mixture by the tangent plane, and the pair parameters that the solubility of a solid fixes.  Steps: Stability (`how-many-phases`); Solid-liquid (`sle-pair`).
- **Liquid-mixture models** (`mixtures`): Seven chapters in a handbook's order: liquid-mixture models by the information each requires, the local-composition equations, UNIFAC, COSMO-SAC, the choice of a solvent, the regression of a pair on measured data, and the validity of a fitted model.  Steps: Models (`four-ways-mixture`); Local composition (`local-composition`); UNIFAC (`unifac-theory`); COSMO-SAC (`cosmo-sac-theory`); Solvent choice (`solvent-mixture`); Regression (`database-to-parameters`); Validity (`fitted-model-limits`).
- **Chemical equilibrium** (`chemical-equilibrium`): The enthalpy and the standard state behind every equilibrium constant, the enthalpy of reaction and its temperature, the maps of equilibrium composition, equilibrium over declared reactions, the element potentials by which a Gibbs reactor solves, and two worked instances: the Claus furnace and synthesis gas.  Steps: Standard state (`standard-state`); Reaction enthalpy (`reaction-enthalpy`); Maps (`equilibrium-landscapes`); Declared reactions (`declared-pathways`); Element potentials (`element-potential`); Claus furnace (`claus-gibbs`); Synthesis gas (`syngas`).
- **Electrolyte solutions** (`electrolyte-solutions`): Speciation against pH, the activity models of aqueous electrolytes, the mixing parameters of a salt mixture from ternary solubility, and the volatile weak electrolytes of a sour-water stripper.  Steps: Speciation (`bjerrum`); Activity models (`electrolyte-models`); Salt solubility (`salt-mixing`); Volatile weak electrolytes (`sour-water`).
- **Dimensional analysis and scales** (`modelling`): How a result carries from the laboratory to the plant: the dimensionless groups that fix the form of a correlation, and the separation of the time scales that decides which part of a model matters.  Steps: Dimensional analysis (`correlation-simplicity`); Time scales (`fast-and-slow`).
- **4. Reaction engineering** (`reactors`): The mole balance of a species on a reacting volume and the energy balance beside it; the batch reactor, the stirred tank and the plug-flow tube; then the rate constant, the sizing of a reactor, the reactor models by the data available, the equilibrium limit, the feed ratio of a recycle loop, the thermal stability of a stirred tank, the catalyst pellet and the assembly of a reaction mechanism.  Steps: Balances (`reactor-balances`); Rate constants (`how-do-we-know-k`); Sizing (`levenspiel`); Models (`reactor-ladder`); Equilibrium limit (`approach-to-equilibrium`); Feed ratio (`limiting-reactant`); Stability (`vanheerden`); Pellet (`thiele`); Mechanism (`methane-assembly`).
- **Fluid movement** (`pressure-and-flow`): The mechanical-energy balance of a fluid between two points of a line and its friction loss; then the pump in its system, compressible flow in a gas line, the nozzle and the steam ejector, the control valve in its line, the letdown of a large pressure, the compression of a gas and the selection of a compressor.  Steps: Line (`flow-in-a-line`); Pump (`pump-system`); Gas line (`gas-line`); Nozzle and ejector (`laval-nozzle`); Valve (`control-valve`); Letdown (`letdown`); Compression (`compression`); Selection (`compressor-choice`).
- **Heating and cooling** (`heat`): Heat transfer between two streams through a wall, the rating of a heat exchanger and the cooling tower; the exergy of heat, the utilities and the pinch are chapters of their own subjects, referenced here.  Steps: Two streams (`heat-between-two-streams`); Rating (`entu`); Tower (`merkel`).
- **Distillation** (`distillation`): Eleven chapters in a handbook's order: one equilibrium stage, the column seen from inside, the binary column by McCabe-Thiele and by Ponchon-Savarit, the shortcut, the design of a column, the feed stage, batch distillation, the stage models, azeotropic mixtures by residue curves, and networks of columns.  Steps: Flash (`flash-operating-line`); Glass column (`glass-column`); McCabe-Thiele (`mccabe`); Ponchon-Savarit (`ponchon-savarit`); Shortcut (`fug`); Design (`column-design`); Feed (`feed-stage`); Batch (`rayleigh`); Models (`equilibrium-or-rate-based`); Azeotropic (`residue-curves`); Network (`column-network`).
- **Absorption and extraction** (`absorption-extraction`): Stagewise absorption and stripping, the height of a packed column, mass-transfer coefficients, and liquid-liquid extraction on the triangular diagram.  Steps: Stages (`kremser`); Height (`transfer-unit`); Coefficients (`one-flux-many-units`); Extraction (`hunter-nash`).
- **Adsorption** (`adsorption`): Adsorption equilibrium, batch contact in a stirred tank, the fixed bed and its breakthrough curve, scale-up by the length of unused bed, elution chromatography and the selection of an adsorbent.  Steps: Isotherm (`adsorption-isotherms`); Batch (`batch-adsorption`); Bed (`breakthrough`); Scale-up (`lub-scaleup`); Chromatography (`chromatography`); Selection (`adsorbent-selection`).
- **Drying** (`drying`): The water a wet solid gives up and the heat that takes; the two choices that fix a dryer, how the heat reaches the solid and where the vapour goes; then, for drying into a gas, the chart of the humid gas, the moisture a solid holds in equilibrium with it, the drying curve of a batch, the selection of a dryer, and the diagnosis of one that underperforms.  Steps: Balances (`drying-balance`); Gas-side chart (`psychro`); Equilibrium (`which-towel-dries-first`); Curve (`drying`); Selection (`dryer-selection`); Diagnosis (`why-did-it-not-dry`).
- **Membranes** (`membranes`): The membrane as a separator: the balances every membrane process obeys, recovery and rejection, the driving force and flux law of each variant, and the wall concentration; then the batch filtration of a UF or NF solution by concentration and diafiltration.  Steps: Separator (`membrane-separation`); Batch filtration (`batch-membrane`).
- **Energy integration** (`energy-integration`): The heating and cooling utilities of a plant and what each costs in work, and the pinch that targets the least hot and cold utility a network can use.  Steps: Utilities (`utilities-heat-quality`); Pinch (`pinch-composite`).
- **Layout and materials** (`layout-materials`): Where each item of a plant stands and why, the materials, seals and gaskets of its equipment, and the rooms and air of a GMP interior.  Steps: Materials (`materials`); Layout (`plant-layout`); GMP building (`gmp-layout`).
- **Costs and risk** (`economics`): Nine chapters from the stages and estimate classes of a project to its capital and running cost, the errors an estimate hides, the site and price, the demand and patent life of a drug product, intellectual property, and the appraisal of a built plant.  Steps: Stages and estimate classes (`front-end-loading`); Capital cost (`plant-cost`); Operating cost and cash flow (`plant-running-cost`); Errors (`economics-errors`); Site and price (`site-process-price`); Demand (`demand-forecast`); Patent expiry (`patent-expiry`); Intellectual property (`ip-strategy`); Case study (`sines-pta`).
- **Loops** (`control-loops`): Where to put a control loop in a plant, and the control of a distillation column as the worked case.  Steps: Loops (`loop-placement`); Column (`column-control`).
- **Alarms and diagnosis** (`alarms-diagnosis`): The operator's panel and its alarms, the detection and diagnosis of a fault from the measurements, and the reconciliation of redundant measurements with the balances.  Steps: Panels and alarms (`operator-panels`); Faults (`fault-diagnosis`); Reconciliation (`data-reconciliation`).
- **Fire and dispersion** (`fire-dispersion`): What a release does outside the fence: the heat radiated by a pool fire and the distance it sets, and the height of a stack by Gaussian plume dispersion.  Steps: Pool fire (`pool-fire`); Dispersion (`stack-dispersion`).
- **Properties and estimation** (`property-estimation`): Where a property number comes from, which source to take it from, and whether a set of data is consistent.  Steps: Origins (`property-origins`); Sources (`property-data-sources`); Consistency (`property-trust`).
- **Regression and validation** (`regression-validation`): What a fitted parameter is worth by least squares, and the path from a request to a fitted and tested binary pair with its verdict.  Steps: Least squares (`least-squares`); Fit and verdict (`sentence-to-decision`).
- **Algebraic and differential equations** (`equations`): The linear algebra of the Newton step, and why chemical kinetics is stiff and what the integrators do about it.  Steps: Linear algebra (`linear-algebra-without-pain`); Stiff integration (`stiff-chemistry`).
- **Flowsheets** (`flowsheets`): Closing a recycle loop: where to cut it (tear streams), and the first two rungs of the numerics, relaxation and Wegstein acceleration.  Steps: Relaxation (`relaxation`); Wegstein (`wegstein`); Tears (`tear-streams`).
- **Optimisation** (`optimisation`): Constrained optimisation from the quadratic programme and the quasi-Newton step to the interior-point method, and the optimisation of a flowsheet.  Steps: Quadratic programme (`active-set-qp`); Quasi-Newton (`quasi-newton`); Optimisation (`optimizers`); Interior point (`interior-point`).
