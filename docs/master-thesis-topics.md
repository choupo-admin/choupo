# Master's thesis topics

Vítor, 2026-12-07: "Isso viola Pareto! Vamos deixar uma lista de ideias para
teses de mestrado".  These are pieces of work whose value is real but whose
cost, today, is out of proportion to what the next release needs.  Each one is
a self-contained topic that a master's student can carry to the end, building
on what Choupo already has.  Each is a row of `BACKLOG.tsv` with status
`THESIS`; this file is the list the gate `check_backlog` reads.

For each topic: what already exists in Choupo (the student starts there), what
the thesis would add, and how its result would be judged.

## Distillation and separations

**C606 — The inside-out method for columns** (Boston & Sullivan 1974; Russell
1983).  Choupo has Wang-Henke, the simultaneous MESH and the full MESH with a
phase policy (C566).  The thesis adds the inside-out family (simple K and
enthalpy models in the inner loop, rigorous updates outside) and measures it
against the full MESH on the shipped columns: iterations, robustness, wall
time.

**C329 — Rate-based columns and an atmospheric crude unit.**  A rate-based
segment exists (`RateBasedSegment.cpp`), without work counters; the thesis
completes the rate-based column and builds a crude unit with pseudo-components,
judged against a published crude assay and plant.
A technical note (2026-12-12, written at Vítor's request by an external
assistant, checked by the architect on 2026-12-14) is the starting point for
the reactive part: the film and bulk balances with face fluxes, the energy on
one reference, where the reaction happens, Maxwell-Stefan with Gamma, the
film condensed into the axial Newton, and two synthetic checks with exact
solutions (both reproduced to the last digit).  Its physical dilute packed
absorber (check A) left the thesis as C715, with the engine function of the
reactive film (check B) that the EduTools card C714 reads.  What stays here: finite reflux on the
segment, multicomponent Maxwell-Stefan, the numerical multi-reaction film,
electrolytes in the film, the condensed Jacobian.

**C582 — Minimum reflux of azeotropic columns** (Doherty & Malone; boundary
value method; rectification bodies; heterogeneous columns with a decanter).
The residue-curve map and the singular points exist; the thesis computes the
minimum reflux and the pinch geometry and shows why an azeotropic column needs
the reflux it needs.

**C635 — Residue curve maps of quaternary systems.**  The map is ternary
today.  The thesis unfolds the four faces, builds the structure diagram
(quaternary azeotrope, 3-D node classification, distillation regions) and the
rotatable tetrahedron with the boundary surfaces.

**C637 — The second steady state of the Müller & Marquardt column** (column31,
SS1).  SS2 converges and matches Table 2 (bottoms ethanol 0.8904 against
0.891); from the measured SS1 profile the Newton stalls with stages 1-2 split.
The thesis studies multiplicity by continuation in the distillate rate and
decides whether SS1 exists in this model.

**C642 — Column design by relaxation with two liquids and a decanter** (the
IPA/DIPE case).  C587 built the relaxation (Kraemer et al. 2009) for
one-liquid columns: reflux and feed shares, the tightened purity, the integer
neighbourhood with two starts.  The thesis extends it to two-liquid stages and
a decanter, where the phase policy changes the split set during the
optimisation and the derivatives become one-sided.

## Phase equilibrium and numerics

**C135 — Temperature-dependent kij, regressed and read per unit.**  The
binary-parameter fitting chain exists (fitNRTL cases, the curation cases); the
thesis regresses kij(T) for cubic equations of state on measured VLE and shows
where a constant kij fails.

**C323 — Molten salts as heat-transfer fluids, and their phase diagrams.**
Properties, solid-liquid diagrams and a solar-thermal or nuclear heat loop.

**C533 — Which mixture of three solvents dissolves a solid?** (Hildebrand and
Hansen).  Scatchard-Hildebrand as an activity model with the melting equation,
and the Hansen triangle with three solvents; the measured heats of fusion and
Hansen numbers are the data work.

**C544 — CPU parallelism with threads, by Gall's law.**  C587 measured that
two flowsheet solves cannot share a process today (global state on the solve
path) and built a fork pool; the thesis removes the shared state where it pays
and measures the speed-up.

**C214 — Choupo's kernel compared with the open reference simulator's.**  A
systematic benchmark of the numerical kernel (flash, columns, recycles) on
shared cases: results, robustness, speed.


**C643 — Phase appearance by complementarity, and whole-column uniqueness by
intervals.**  C550 built the second-order stability test, the interval
certificate (one phase at a time) and the stability-driven flashes; it left out
the complementarity formulation for phases appearing on stages and the proof
that a whole column's solution is unique in a box.  The reopening trigger is
measured by the phase policy's counts line.

**C644 — A sector of analytic units solved simultaneously.**  C587 built the
`AnalyticUnit` interface (flash and full-MESH column) and the chain-product tear
Jacobian.  The thesis stacks the units' residuals and the stream equalities of
one sector into one sparse system, solved by Newton or the interior point,
while the rest of the flowsheet stays sequential.  It touches the deferred
equation-oriented decision (`docs/architecture/project-philosophy.md`) and
needs Vítor's word on it first.

**C422 — A property law as a fitted neural network.**  The thesis fits a
small network to measured data for one property, puts it behind the same
property door as the classical laws, and compares accuracy, extrapolation and
what the student can still see.

## Reactors, bioprocess, plants

**C160 — Surface kinetics with site coverage, and diffusion fluxes in the
pellet** (with C475).  The pellet diffusion model exists with the
effectiveness factor announced as 1 where a case does not ask for it.

**C217 — A published fed-batch fermentation with all its parameters** (with
C340).

**C205 — Dynamic versions of the units that have none** (flash drum,
exchanger).  The dynamic driver and the dynamic tank exist.

**C124 — The column's exchangers sized in detail** (condenser, reboiler),
from the converged column to the equipment.

**C306 — From the utility list to integrated energy and utility piping.**
The pinch page and the utility allocation exist; the thesis designs the
utility system and its network.

**C418 — Areas not yet covered: activated sludge and life-cycle assessment
(LCA)**, each as a unit or a post-processing pass with a published anchor.

**C425 — Non-conventional components (solids, coal):** the architectural gap
of components without a molecular formula, with ultimate and proximate
analysis.

**C456 — The olefins line** (steam cracking and separation), seven primary
papers, one validation each.

**C543 — The historic alcohol apparatus reproduced block by block** in the
Young case: history of chemical engineering and simulation together.


**C475 — Surface microkinetics (heterogeneous catalysis) beside LHHW.**
Site coverages and elementary surface steps, compared with the LHHW forms the
engine has, on a published catalyst.

**C340 — Bioprocesses: the cell as a component.**  Biomass, oxygen transfer,
a fermentation case and a biorefinery line, anchored on a published
fermentation with all its parameters.

**C203 — A digital twin as the last form of a plant case.**  A plant case fed
by a historian, with data reconciliation and model updating; only with a real
installation behind it.

## Membranes and electrochemistry

**C437 — DSPM-DE with Labban's own parameters misses 8-16 points.**  The
pore model is solved by finite differences; the thesis finds why the published
parameters do not reproduce the published points (model, data, or the
transcription).

**C601 — Electrodialysis conductivity 18-34 % high** (Nernst-Einstein at
infinite dilution).  A concentration-dependent conductivity model anchored on
measured data, and its effect on ED energy.

**C624 — Speciation inside the flowsheet: a membrane that rejects by species**
(acetic acid 0.2 %, acetate 100 %) at a pH adjusted with KOH: wine
deacidification and bioprocess pH control by membranes.  The pH-by-dose law
(C629) and the speciation exist.

**C406 — Hydro-alcoholic speciation for a wine surrogate.**

## Data, packings, anchors

**C513 — Common random packings and a correlation for them.**  Billet-Schultes
exists with five records and no measured anchor.

**C563 — The experimental anchor of the heterogeneous azeotropic column**
(Müller & Marquardt 1997), with C637.

## Teaching and AI

**C619 — A bank of planted wrong results to evaluate an AI assistant.**  Cases
whose answer has been deliberately corrupted, and the measurement of whether an
assistant notices; this is what a student needs an assistant to do.
