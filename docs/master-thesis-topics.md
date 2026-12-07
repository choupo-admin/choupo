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

**C475 — Surface microkinetics (heterogeneous catalysis) beside LHHW.**
Site coverages and elementary surface steps, compared with the LHHW forms the
engine has, on a published catalyst.

**C340 — Bioprocesses: the cell as a component.**  Biomass, oxygen transfer,
a fermentation case and a biorefinery line, anchored on a published
fermentation with all its parameters.

**C203 — A digital twin as the last form of a plant case.**  A plant case fed
by a historian, with data reconciliation and model updating; only with a real
installation behind it.

## Teaching and AI

**C619 — A bank of planted wrong results to evaluate an AI assistant.**  Cases
whose answer has been deliberately corrupted, and the measurement of whether an
assistant notices; this is what a student needs an assistant to do.
