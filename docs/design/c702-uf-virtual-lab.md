# C702: the virtual laboratory of the IST ultrafiltration session (PEG 20 000 + NaCl, LabStak M20)

Status: DESIGN, nothing built.  Written 2026-12-12 on the tree at `474080c694`
(the branch `claude/choupo-simulator-new-session-s494v2` merged).  Every engine
fact carries the `file:line` it was read at; every number from a source carries
its page; every number computed here is marked "computed here" and is plain
arithmetic on quoted numbers (section 10 lists them).  No engine run was made
for this document.

Sources read in full (all in the session scratchpad, folder `c702-fontes/`):

| tag | document | pages |
|---|---|---|
| [P] | the laboratory protocol, "Ultrafiltração de Macromoléculas por Fluxo Tangencial", Técnica Laboratorial de Engenharia Química, IST | 15 |
| [S] | the owner's solution of the report, "Relatório-solução (exemplar de correção)" | 3 |
| [D] | Alfa Laval, LabStak M20 module and TestUnit M20 data sheet, 200000092-3-EN-GB | 3 |
| [M] | Millipore Technical Brief TB032 Rev. C (2003), Protein Concentration and Diafiltration by Tangential Flow Filtration | 24 |
| [C] | Cavaco Morão, Brites Alves & Geraldes, J. Membr. Sci. 325 (2008) 580-591, doi:10.1016/j.memsci.2008.08.030 | 12 |

NOT READ, and nothing below uses a number from them: Ng, Lundblad & Mitra,
Separation Science 2 (1976) 499-502 (cited by [S] p. 1 for `C* = C_g/e` and
listed in [M] p. 23); the LabStak operating manual ([P] ref. 2, [C] ref. 20);
Geraldes & Afonso, AIChE J. 52 (2006) 3353 ([C] ref. 2; the engine already
carries its correction as `suctionCorrection GeraldesAfonso2006`,
`tutorials/steady/membranes/membrane17_sepa_cf_flat_cell/system/flowsheetDict`).
NOT IN HAND at all: a diffusivity of PEG 20 000 in water, the viscosity and the
osmotic pressure of its solutions, the identity of the 10 kDa membrane, and the
students' or the owner's raw bench tables.

## 0. Decisions in short

1. **The virtual lab has two rooms, because the protocol has two.**  The BENCH
   is what the student does on the rig: a wash, Test A (pure water) and Tests
   B1-B3 (three PEG concentrations by three pressures), all at total recycle
   and steady state ([P] pp. 9-11).  The PLANT is the industrial problem the
   report answers ([P] pp. 6-7, 11-12): batch concentration, then
   constant-volume diafiltration.  **The protocol says in a box that
   diafiltration is NOT run on the bench** ([P] p. 4) and that no continuous
   concentration is run either ([P] p. 4, note under Eq. 9).  The brief for
   this design listed them as bench experiments; they are not.  The virtual
   lab can let the student run them, which the real session cannot, and it
   says so: "you will not do this on Thursday".
2. **The flux law is the engine's `gelPolarisation`** (built, C27): pressure
   controlled up to a knee, then `J = k ln(c_g/c_b)`.  It is the law the
   owner's own solution fits ([S] p. 1, Eq. 1).  The osmotic-pressure reading
   of the same plateau ([P] Eq. 3; [M] p. 9) is NOT in the engine for a
   polymer and stays out until its data are in hand.
3. **Two ways to obtain `k`, shown side by side, never mixed.**  DECLARED: the
   `k` and `c_g` the owner fitted ([S] p. 1), so the bench reproduces his
   three fluxes by construction (an identity, not a validation).  PREDICTED:
   `Sh = 0.142 Re^0.46 Sc^0.37` of [C] Eq. 15 with a PEG diffusivity; the
   Schmidt number of PEG 20 000 lies outside the correlation's range (section
   2.3), and the page says "extrapolated" on the number.
4. **The first usable thing needs no engine change**: one steady case in the
   existing grammar (the pattern of `membrane19_uf_gel_polarisation`), a page
   with the schematic bench, the two record tables of the protocol and the
   plots of section 8 of the protocol.  The 3D bench, the M20 record with its
   correlation, the conductivity reading and the plant room follow.
5. **The bench is a steel-and-polysulphone stack, not glass.**  The kit
   (`gui/src/ui/glassLab/`) supplies the room, the liquids, the tubing, the
   glass cylinder, the modes and the sound; the stack is opaque in Real and
   cut open in Augmented.
6. **No number is planted.**  The reference answers of the problems are the
   engine's, computed from the same declared inputs the student sees; the
   owner's solution [S] is quoted beside them with its page.  An experimental
   anchor exists only when the owner supplies raw bench tables (section 6.2).

## 1. The protocol, as the student does it

### 1.1 The rig ([P] pp. 7-8, 14; [D] pp. 1-3)

LabStak M20 plate-and-frame module in a TestUnit M20: recirculation pump, tank,
heat exchanger, a pressure-control valve on the retentate, pressure gauges at
the inlet and the outlet ([P] p. 8; the flow sheet is [D] p. 3: tank, pump with
a frequency drive, heat exchanger, PI, module, PI, valve, retentate back to the
tank, permeate out).  One pair of flat-sheet UF membranes, MWCO 10 000 Da,
0.036 m2 ([P] p. 8; [D] p. 2 gives 0.036-0.72 m2 for 2-40 membranes, so
0.018 m2 per membrane: computed here).  The stack is compressed with a manual
hydraulic pump ([P] pp. 8-9; [D] p. 1).  Instruments ([P] p. 8): two gauges
(`P_f`, `P_r`, bar), a conductivity meter with an immersion probe (mS/cm, tank
and permeate), a graduated cylinder of 100 or 250 mL with a stopwatch, a
balance (0.01 g).  Limits ([P] Table 2 p. 14; [D] p. 2): 60 bar at the inlet,
pH 1-13, 80 C, cross-flow 5-10 L/min for the module.

Three figures disagree between the sources and only the owner can settle them
(section 11, questions O3): the tank is 2 L in [P] pp. 8, 14, 7.5 L in [D]
p. 2 and 8 L in [C] p. 584.

### 1.2 The experiments

| # | what | how ([P] page) | recorded | computed afterwards |
|---|---|---|---|---|
| W | Wash | 2 L distilled water, cooling water on, pump at `Q_r = 5 L/min`, permeate AND retentate to drain, refill below 0.5 L, sample the retentate until conductivity < 0.08 mS/cm (distilled water is typically < 0.02) (p. 9) | conductivity | none |
| A | Clean membrane, pure water | 2 L water, 5 L/min, retentate to the tank, permeate collected in the cylinder during the window then returned; `TMP` 2, 4, 6 bar by the back-pressure valve with `P_p ~ 0`; wait about 3 min; time a volume long enough for a reading uncertainty under 5 % (pp. 9-10) | Table 3 (p. 15): `P_f`, `P_r`, `dV_p`, `dt`, `T` at each `TMP` | `J_v = dV_p/(A dt)`, `TMP = (P_f+P_r)/2 - P_p`, a line through the origin, slope `L_p`; comment on linearity (p. 11, 8.1) |
| B1, B2, B3 | Flux and rejection against concentration | PEG 5, 20, 80 g/L, each with NaCl 1 g/L (10, 40, 160 g PEG and 2 g NaCl in 2 L: p. 8); between tests 0.5 L of the new solution as a 30 s flush to drain, then the remaining 1.5 L (`V_op = 1.5 L`); 5 L/min; retentate and permeate both back to the tank; `TMP` 2, 4, 6 bar; wait about 5 min, longer when concentrated (p. 10) | Table 5 (p. 15), nine rows: `P_f`, `P_r`, `dV_p/dt` (mL/s), conductivity of the tank and of the permeate | `R_s = 1 - kappa_p/kappa_tank` at nine points and its mean; `R_PEG = 1` ASSUMED (p. 11, 8.2); three curves `J_v` against `TMP`, the plateau, one operating `TMP_op` common to the three; `J_v(C_i)` at `TMP_op`; `F = C J_v`; the exact parabola through three points, `C* = -b/(2a)`, `VCF* = C*/C_0` (pp. 11-12, 8.3) |

Suggested timing of the 3 h session: wash and A 45 min, each B about 35 min,
final wash 20 min ([P] p. 11).  Safety lines the virtual bench repeats: never
let the level fall below the pump inlet; cooling water open while the system is
warm ([P] p. 11).

### 1.3 The industrial problem and the questions ([P] pp. 6-7, 12-13)

1000 L per cycle of PEG 20 000 at 5 g/L with NaCl 1000 ppm; product with NaCl
<= 20 ppm and PEG as concentrated as compatible with the shortest process;
at most 8 h.  Stage 1 concentrates to `C*`; stage 2 diafilters at constant
volume ([P] p. 6).

| Q | asks ([P] p. 7) | the protocol's route | the owner's answer ([S]) |
|---|---|---|---|
| Q1 | `C*` that minimises the total time, from `F(C) = C J_v(C)` by quadratic interpolation; if it falls outside 5-80 g/L, comment on the extrapolation | Eqs. 13-18 (pp. 5, 12) | gel fit `k ~ 12.2 L/(m2 h)`, `C_g ~ 300 g/L`, reproducing `J_v` of about 50, 33, 16 L/(m2 h) at 5, 20, 80 g/L; `C* = C_g/e ~ 110 g/L` (p. 1) |
| Q2 | diavolumes from 1000 to <= 20 ppm with the measured `R_s` | Eq. 19: `N = ln(c_s0/c_sf)/(1 - R_s)` (p. 12) | 3.9; 4.9 at `R_s = 0.2` (p. 2) |
| Q3 | membrane area for 1000 L in 8 h, the two stages apart | time integral of the concentration (p. 12), `J_v(C*)` in diafiltration, Eq. 20, 20 % margin | `V_r = 45 L`, `VCF = 22`, integral `I = 0.0636`, `A ~ 5.1 m2` (p. 2) |
| Q4 | total time for that area | sum | 5.1 h (64 %) + 2.9 h (36 %) = 8.0 h (p. 2) |
| Q5 | cost per kg of PEG in five parts (equipment by `C_ref (A/A_ref)^n`, membranes at 100-300 EUR/m2, pump energy `Q_f P_f / eta` at 0.10-0.18 EUR/kWh, diafiltration water, labour), the dominant part, the area at which equipment equals membranes, what it says about scale | p. 7 | 14.9 EUR/kg: labour 80.5 %, equipment 16.1 %, energy 2.1 %, membranes 1.0 %, water 0.2 %; crossover at about 4900 m2 (pp. 2-3, with every assumption in the footnotes) |

Discussion points the report must address ([P] p. 13): constancy of `R_s`;
the shape of `J_v(C)` and what the empirical curve absorbs; the plateau and
its relation to polarisation; reliability of the parabola; sensitivity of the
area to `R_s`; limits of the model at industrial scale.

Checked here against [S] (section 10): `J_v` 49.95, 33.04, 16.13; `C*`
110.36 g/L; `I` 0.06357; `N` 3.912; `V_r` 45.30 L; `A` 5.07 m2 unrounded
(5.06 with the rounded inputs of [S]); times 5.14 h and 2.86 h.  All agree
with [S] to its printed digits.

Two things found while checking, both for the owner (section 11, O1 and O2):

* The protocol's own method (the exact parabola through the three `F` points)
  applied to the three fluxes of [S] gives `C* = 73.3 g/L` with
  `J_v = 17.8 L/(m2 h)`, inside the tested range; the gel model on the same
  three points gives 110 g/L, outside it.  The two prescribed routes differ
  by a third.  [M] p. 12 says the `c_g/e` rule "only gives an approximation
  of the optimum point for processes where the flux decay follows a
  well-defined standard curve" and prefers the plot of `C J_f`.
* [S] p. 1 says 110 g/L is "inside the range 5-80 only by a little"; it is
  outside.  [S] p. 1 operates at `TMP = 5 bar`; the protocol's set is 2, 4, 6.

## 2. The engine route, measured

### 2.1 What exists

| need | engine piece | read at |
|---|---|---|
| UF flux with a pressure-independent plateau | transport law `gelPolarisation`: `J = A_w dP` until the wall would pass `c_g`, then `J_lim = k ln(c_g (1-S)/(c_b - S c_g))`; `c_p = S c_m`; `J = 0` at `c_b >= c_g` | `src/unitOperations/membrane/transport/GelPolarisation.H:33-82`; `k` per solute from the polarisation object `GelPolarisation.cpp:91`; `c_g` to molar `:106`; the pinned branch `:116`; registered `TransportModel.cpp:82` |
| rejection as declared data | `sieving { <solute> S; }` for EVERY solute, with a required `source` | `GelPolarisation.cpp:48-67, 85-89` |
| a steady module at one bulk state | `spiralWoundModule` with `area`, `length`, `P_permeate`, `k_film`, `dP_feed_total`, `nNodes` | `SpiralWoundModule.cpp:238-239, 326-328, 484, 667`; the nearest case `tutorials/steady/membranes/membrane19_uf_gel_polarisation/system/flowsheetDict` |
| a flat-sheet cell as a module record | `kind membraneModule; format flatSheetCell;` with the coupon declared beside it | `data/standards/assets/SEPA_CF.dat`; case `membrane17_sepa_cf_flat_cell` |
| `Sh = a Re^b Sc^c` with case or record coefficients | mass-transfer model `SchockMiquel`, `a`, `b`, `c` readable | `massTransfer/SchockMiquel.H:57-71`; registered `MassTransferModel.cpp:72`; a spacer record that carries its correlation supplies the coefficients `SpiralWoundModule.cpp:459-476` |
| the liquid's viscosity and density | the property kernel, one door | `SpiralWoundModule.cpp:403` (C402); the solute diffusivity from the kernel or the unit, `massTransfer/Polarisation.cpp:693-711` |
| batch concentration and constant-volume diafiltration | `batchDiafilter` (binary `choupoBatch`): modes `concentration` and `constantVolume`; mass closed on the solution density | `src/unitOperations/batch/BatchDiafilter.H:44-66`; modes `BatchDiafilter.cpp:192-198`; it reads `transportParameters {}` like the module (`GelPolarisation.H:64-65`) |
| diavolumes, flux, observed rejection, washout against the ideal law | `diavolumes`, `J_w_LMH`, `R_obs_<solute>`, `washoutActual_<solute>`, `washoutIdeal_<solute> = exp(-(1-R0) N)` | `BatchDiafilter.cpp:575-590, 603-608, 666-669` |
| flux decline in time | Hermia `cake` and `intermediate`, with a required `reason` | `BatchDiafilter.H:78-106`; case `diafilter02_fouling_decline` |
| an ion conductivity | `kappa = sum c_i lambda_i`, `lambda_i = z_i^2 F^2 D0_i/(R T)` (Nernst-Einstein on the ion `D0` tier), INSIDE the electrodialysis cell only | `src/unitOperations/electrochem/EDCell.cpp:218-233` |
| the gate of the plateau | `bin/curate/check_uf_gel.py` sweeps the pressure on membrane19 | `bin/runTests:5351-5359` |
| GUI: a batch membrane page | `BatchMembraneTool.tsx` on `diafilter01_nf_desalting` and `diafilter02_fouling_decline` | `gui/src/ui/methods/BatchMembraneTool.tsx:125-128` |
| GUI: an experiment page that runs the WASM engine per step | `ExperimentFrame.tsx`, `usePistonRun.ts` (the witness's files with one block replaced) | `gui/src/ui/methods/experiments/usePistonRun.ts`; registry entry `gui/src/ui/methods/registry.ts:629-640` |

DSPM-DE calibrated in `choupoProps` (`membrane24_fit_then_simulate`,
`tutorials/props/membrane/dspmde02_lab_characterisation_template`) is NOT the
route here: it is a charged-pore model for nanofiltration of ions; the
protocol's salt passes a 10 kDa membrane almost freely ([P] p. 3) and PEG is
neutral.  Stated so the page does not suggest it.

### 2.2 What the brief names and the tree does not have

`osmotic { model package; }` does not exist: the osmotic factory registers
`vanHoff` and `Pitzer` only (`osmotic/OsmoticModel.cpp:72-73`; the block is
read at `SpiralWoundModule.cpp:584-591` and `BatchDiafilter.cpp:105-113`), and
`git log --all -S'registerType("package"'` finds nothing.  BACKLOG row C702
says the engine "already has" it; that sentence is wrong for this tree and the
row should lose it (coordinator's file).  It does not matter for slice order:
the gel law neglects the macromolecule's osmotic pressure by its own
assumption (`GelPolarisation.H:38-42`) and NaCl with `S = 1` has the same
concentration on both faces.

### 2.3 The M20 channel and its correlation ([C]), and what PEG does to it

Read from [C]:

* Geometry (pp. 581-582, Fig. 1): each feed spacer plate has 30 channels with
  radial flow; channel height `h = 0.5 mm`; the fluid crosses one membrane
  face, turns through a central cylinder (4 mm) and returns along the other
  face; membrane pairs are in series.  Channel length for the friction
  factor `L = 51 mm` (p. 584).  Average cross-section of the permeation
  channel 5.38 mm2 (p. 582).  In the experiments the compressed membranes
  left an effective height of 0.46 mm (p. 584).
* Definitions (nomenclature, p. 590): `Re = rho v0 h/mu` on the channel
  HEIGHT, `v0` the average cross-flow velocity at the membrane channel;
  `Sc = mu/(rho D_AB)`; `Sh = k_p h/D_AB`, also on the height.
* Correlation at vanishing mass-transfer rate (Eq. 15, p. 587):
  `Sh = 0.142 Re^0.46 Sc^0.37`, mean and maximum error 1 % and 4 %, valid for
  `64 < Re < 570` and `450 < Sc < 8900`.  With the exponent of `Sc` forced to
  1/3: `Sh = 0.185 Re^0.46 Sc^0.33` (Eq. 16), errors 4 % and 13 %.
* High rates (pp. 583, 589): `k* = Xi k`, `Xi = phi + (1 + 0.4 phi^1.26)^-1.7`
  with `phi = J_v/k` (Eq. 19), valid for `phi < 8.8`; the average polarisation
  index is `Gamma = 1/(Xi/phi - 1)` (Eq. 8).  The film theory may be applied
  only for `phi < 2.5`, with errors below 20 % (p. 589).
* Pressure drop (pp. 583-584): for `n` membrane pairs the measured drop is
  `(n+1)` times the drop of one pair, plus a gravity head; the friction factor
  `f = dP_f h/(v0^2 rho L)` (Eq. 14) is given as a FIGURE only (Fig. 4), with
  no table and no fitted equation: no number is taken from it here.
* The paper's membrane was a nanofiltration one and its solute glycerol
  (p. 584); its `L_p` is not the UF membrane's and is not used.

Applied to the protocol's bench (computed here, section 10; the reading that
the 30 channels of a plate are in parallel is this document's, to be confirmed
by the owner, O4): at 5 L/min, `v0 = Q/(30 x 5.38 mm2) = 0.516 m/s` and, with
the water properties of [C] p. 582 (25 C, 8.9e-4 Pa s, 997 kg/m3),
`Re = 289`: inside the range.  At the module's upper flow of 10 L/min
([D] p. 2) `Re = 578`, just above it.

**The Schmidt number is outside the range.**  `Sc <= 8900` in water at 25 C
needs `D >= 1.0e-10 m2/s` (computed here).  No diffusivity of PEG 20 000 is in
hand, so no `Sc` is stated; but a diagnostic can be made with the owner's own
fit.  If the `k = 12.2 L/(m2 h) = 3.39e-6 m/s` of [S] p. 1 were the film
coefficient of Eq. 15 at `Re = 289` with water's viscosity, the diffusivity
would have to be `1.5e-11 m2/s` and `Sc` about 59 000 (computed here).  That is
a consistency number, NOT a property of PEG: the fit's `k` is the slope of a
gel-model line through three points, the 80 g/L solution is viscous ([P]
p. 8), and at 50 L/(m2 h) `phi = J/k` is about 4, beyond the film theory's
2.5 ([C] p. 589).  The page shows these three reasons where it shows the gap
between DECLARED and PREDICTED `k`; it is the best physics in the lab and it
is the owner's own paper.

### 2.4 Experiment by experiment

| experiment | binary | nearest case | runs today with | missing |
|---|---|---|---|---|
| A, pure water | `choupoSolve` | `membrane19_uf_gel_polarisation` | UNKNOWN whether the gel law accepts a feed with no gel solute (`GelPolarisation.cpp:43-48` demands the `gel` block); the builder measures it.  Fallback that is exact: a trace of PEG far below the knee, announced | the membrane's `A_w` (from Test A: owner's data); a pure-water path if the fallback is refused in review |
| B1-B3, nine points | `choupoSolve`, one run per point, total recycle = the module fed at the tank's composition (per-pass recovery is under 1 %: 50 L/(m2 h) on 0.036 m2 is 0.03 L/min against 5: computed here) | same | `area 0.036; k_film <declared>; gel { solute PEG20000; c_gel 300; sieving { PEG20000 0; NaCl 1; } }` and a case-local `PEG20000` record on the pattern of `constant/components/BSA.dat` | the M20 record and correlation (E1); PEG viscosity and diffusivity (data); the channel pressure drop, so `P_f` and `P_r` differ (data); conductivity (E3) |
| `R_s` by conductivity | page until E3 | none | `R_obs_NaCl` from the run | a stream conductivity (E3); the Nernst-Einstein value is the infinite-dilution one, which is the Kohlrausch regime the protocol invokes ([P] p. 6) |
| `J_v(C)`, `F(C)`, parabola, `C*` | PAGE arithmetic on the nine engine fluxes, marked "page" | none | all | nothing |
| plant: concentration 5 g/L to `C*` | `choupoBatch` | `diafilter01_nf_desalting` (mode `concentration`) | `batchDiafilter` with `transport gelPolarisation`, `k_film` (REQUIRED: `BatchDiafilter.cpp:132-141`) | UNKNOWN whether the gel law has been run inside `batchDiafilter` (the header says it reads the block alike; no shipped case does it) |
| plant: diafiltration, partial salt rejection | `choupoBatch` | `diafilter01_nf_desalting` (mode `constantVolume`) | `washoutActual_NaCl`, `washoutIdeal_NaCl`, `diavolumes` | the two stages in one case: the mode is read once (`BatchDiafilter.cpp:192`), so either two cases chained on the restartable `<t>/` state or a recipe (`tutorials/batch/recipes/`); the builder measures which |
| optimum concentration before diafiltration | page arithmetic over a sweep of plant runs (one per candidate `C*`), plus the hand formula | none | total time against `C*` from the engine | nothing new |
| cost (Q5) | PAGE arithmetic with every factor a visible input | the economics cases are plant-scale and not the route | all | nothing; the page never offers a default for a factor the protocol asks the student to justify |

With `k_film` constant and `S_PEG = 0` the batch engine integrates exactly the
model of [S] Eq. 4, so the plant run must return the hand numbers (5.14 h and
2.86 h on 5.07 m2): that is the closure-by-logic of section 6.1, not an anchor.

### 2.5 Missing pieces, each with its lane and its data

| id | piece | lane | data, and where it must be read |
|---|---|---|---|
| E1 | module record `LabStakM20` (`data/standards/assets/`), a plate-and-frame format: membrane area per pair, limits, hold-up `0.27 + 2.14 L/m2` ([D] p. 2), `h`, `L`, 30 channels, 5.38 mm2 ([C] pp. 581-584); the record CARRIES its correlation (`a 0.142; b 0.46; c 0.37;` length scale = channel height, validity `Re 64-570`, `Sc 450-8900`) the way a spacer record does (`SpiralWoundModule.cpp:459-476`); the module computes `v0 = Q/(channels x cross-section)`; a run outside the range ANNOUNCES it by name | Main (engine + curated data) | in hand: [D], [C].  The `choupo-record` skill before authoring.  The engine's `Re` and `Sh` use `d_h` (`SchockMiquel.H:67-70`): the record must make the length scale explicit so `d_h = 2 h eps` (`SpiralWoundModule.cpp:568`) is not silently used |
| E1b | the gel law reports `phi = J/k` and says when it passes 2.5 ([C] p. 589); the suction correction of [C] Eq. 19 is NOT applied to the gel law (its own header, `GelPolarisation.H:79-82`) | Main | in hand |
| E2 | channel pressure drop of the M20 | Main | NOT IN HAND as numbers: [C] gives Fig. 4 only.  Needs the points of that figure from the owner, or his bench readings of `P_f - P_r` at 5 L/min |
| E3 | a stream KPI `conductivity` from the ion `D0` tier, ONE home shared with `EDCell.cpp:218-233` (moved, not copied) | Main | in the tree |
| E4 | cases: `membrane29_labstak_m20_peg_nacl` (steady) and `diafilter04_peg_nacl_concentrate_wash` (batch), each with its gate reading the published output | Main integrates (goldens); authored by a builder | `A_w`, `c_g`, `k`: declared, sourced to [S] p. 1 as "the course's fitted teaching values" until raw data exist |
| D1 | PEG 20 000: diffusivity in water, viscosity of its solutions to 80 g/L (and to `c_g` if the wall is to be priced) | data, owner | NOT IN HAND.  A primary must be supplied; nothing is estimated |
| D2 | osmotic pressure of PEG solutions (virial coefficients) and an osmotic model that reads them | Main, OPTIONAL, last | NOT IN HAND.  Without it the lab teaches the gel reading only and says the osmotic reading exists ([M] p. 9) |
| D3 | the 10 kDa membrane: maker, material, clean-water permeance | owner | NOT IN HAND ([P] gives the MWCO only) |
| K1 | kit: a `pump` voice, an analogue gauge, a tube with flow, a balance display | EduTools (kit owner, shared with C672/C679) | none |

Not an engine piece: a "limiting flux" other than the gel law.  It exists.

## 3. The bench in the glass lab kit

Consumer folder `gui/src/ui/methods/experiments/ufBench3d/` (pattern:
`piston3d/{Piston3D.tsx, buildPiston.ts, sceneParams.ts}`), with a pure model
`ufBenchModel.ts` and a runner `useUfBenchRun.ts` beside `pistonModel.ts`.
The kit contract is `docs/design/c672-glass-column-3d.md` section 7: the
consumer passes `build(kit)`, a numeric `state`, a fallback SVG, legend and
banner; the kit interpolates between two engine states and invents none.

### 3.1 The apparatus, drawn from the data sheet

From the photograph and the flow sheet of [D] pp. 1, 3: a wheeled steel table;
on it the module, a vertical stack of polysulphone plates ([D] p. 2: support
and spacer plates in PSO) between two steel flanges on a hydraulic piston with
tie rods; two round gauges on stand-pipes at the top; a yellow hand pump on
the lower shelf; the pump and motor under the table; a jacketed tank.  Drawn
with the kit's `steel()` and an opaque amber plastic (a new non-transmissive
material; the one-layer rule of `materials.ts` holds: only `liquid` is
transmissive).

One departure from the brief, by the source: the permeate lines are
**silicone rubber hose**, inner diameter 1.3 mm, outer 3.5 mm ([D] pp. 2-3),
not glass.  They are drawn as translucent tubing; the only glass on the bench
is the graduated cylinder and the beakers ([P] p. 8).  The tank is drawn
graduated (the protocol tracks its level: 0.5 L minimum in the wash, 1.5 L
operating volume), with the conductivity probe in it.

### 3.2 The three modes

* **Real**: opaque stack, colourless liquids (PEG and NaCl solutions are
  colourless), the needles, the level in the cylinder rising, the meter's
  digits.  What the student will see on Thursday.
* **Augmented**: one membrane pair is cut open and stretched (a declared,
  printed vertical exaggeration: the channel is 0.5 mm high by 51 mm long);
  the feed channel is tinted by PEG concentration on the shared ramp
  (`colourRamp.ts`), with a wall layer whose TINT is the engine's wall
  concentration and whose THICKNESS is illustrative; salt is a second, dotted
  overlay that passes the membrane; the permeate hose carries the salt tint
  only.  When the wall is pinned at `c_g` the wall layer takes the alarm
  colour and the card says "the pump no longer buys flux".
* **Schematic**: the flow sheet of [P] Fig. 1 p. 2 with live numbers on each
  line (`Q_f`, `P_f`, `P_r`, `Q_p`, `C`, `c_s`): the SVG that is also the
  fallback without WebGL.

### 3.3 Each visual and its number

"run" = in the engine result of the point being shown; "page" = arithmetic on
engine numbers, marked so on the card; "E1/E2/E3" = waits on that slice;
ILLUSTRATIVE = not an engine number, grey in the legend.

| visual | driven by | source | state |
|---|---|---|---|
| level rising in the graduated cylinder; the stopwatch | `dV = J_w A dt` | the run's permeate flow; `A` from the case | page on a run number, today |
| balance display under the cylinder | `dV` times the permeate density | the run's permeate stream density (the kernel's, never 1000 kg/m3) | page on run numbers |
| inlet gauge needle | `P_f` | the case's feed pressure | run |
| outlet gauge needle | `P_r = P_f - dP` | E2; until then both needles read the same and the card says "channel pressure drop not modelled" | E2 |
| back-pressure valve stem position | the `TMP` the student set | the knob | ILLUSTRATIVE position, real set-point |
| pump speed, the pulsing of the hoses | `Q_r` (5 L/min; knob up to the module's 10) | the case's feed flow | run value; the motion is ILLUSTRATIVE |
| tank level | operating volume, constant at total recycle; falls during the collection window by `dV` and returns when the cylinder is poured back | the protocol's procedure ([P] p. 10) and `dV` | page |
| conductivity meter, probe in the tank and in the permeate sample | `kappa` of the stream | E3; until then the display shows the NaCl concentration in g/L with the label "conductivity awaits the engine" and `R_s` is `R_obs_NaCl` | E3 |
| tint of the bulk channel (Augmented) | `C` of the feed | the case | run |
| tint of the wall layer (Augmented) | wall concentration `c_m`, pinned at `c_g` beyond the knee | the gel law's wall state; UNKNOWN whether it is published per node today: the builder reads the result, and if absent the tint is page arithmetic `c_b exp(J/k)` capped at `c_g`, marked "page" | run or page |
| thickness of the wall layer, the streaks, the dots of salt | nothing | none | ILLUSTRATIVE |
| "gel" alarm colour on the wall | the run is on the pinned branch (`GelPolarisation.cpp:116`): `J < A_w TMP` | run | run |
| thermometer | the case's `T` | case | run; the heat exchanger holds it, no thermal transient is modelled |
| hydraulic hand pump, tie rods, the table, the room | nothing | [D] p. 1 | apparatus |
| flux falling slowly after a pressure step, the "wait 5 min" | nothing in the steady engine | none | NOT DRAWN as dynamics: the reading appears after a declared settling pause with the text "the engine gives the steady state; the rig takes about 5 min to reach it ([P] p. 10)" |

### 3.4 Sound

A new kit voice `pump` (K1): a low hum with a pulsation, level and pulse rate
scaled with `Q_r`; the kit's `trickle` for the permeate falling into the
cylinder, rate scaled with `Q_p` (so 80 g/L is audibly slower than 5 g/L);
`hiss` at the back-pressure valve, level scaled with `P_f - P_atm`.  All three
are ILLUSTRATIVE timbres on engine-scaled levels, as in section 5 of the C672
design; muted by default until the student enables sound.

## 4. The student's flow

The six parts of an experiment page (C679: apparatus, predict, move, read, the
line of the balance, problems), here in two rooms.

### 4.1 The bench room

1. **Prepare**: choose the solution (water, B1, B2, B3); the page shows the
   masses to weigh for 2 L ([P] p. 8) and asks for them before showing them.
2. **Predict** (typed numbers, no choices): the flux at 2 bar for water given
   a permeance; then, before B1, a sketch question answered with numbers:
   "flux at 6 bar divided by flux at 2 bar: 3, or less?"; before B3, "which
   solution reaches the plateau at the lowest pressure?".
3. **Run**: knobs are the ones the protocol varies and nothing else: `TMP`
   (2, 4, 6 bar as detents, free between 0 and 8 so the knee can be found),
   the solution.  The cross-flow is FIXED at 5 L/min in the protocol ([P]
   p. 9); the virtual bench offers it as an extension knob (5-10 L/min, the
   module's range, [D] p. 2) under the heading "not in Thursday's protocol",
   because [M] p. 13 recommends three cross-flows and it is where the
   correlation of [C] shows.
4. **Read the instruments, not the answer**: the student reads `P_f`, `P_r`,
   starts and stops the stopwatch, reads the cylinder and the two
   conductivities, and types them into Table 3 and Table 5 exactly as printed
   in [P] p. 15.  The page then computes nothing for them: `J_v`, `TMP`, `R_s`
   are typed and checked against the engine's value within the reading
   resolution (cylinder graduation, gauge division), with the engine's number
   revealed only after an attempt.
5. **Treat the data**: the three `J_v`-`TMP` curves; choose `TMP_op` and
   justify; `F(C)`, the parabola, `C*`, `VCF*`; the page draws the student's
   parabola AND the engine's gel curve through the same range, so the
   disagreement of section 1.3 is seen, not hidden.
6. **Export**: the filled tables as the protocol's own layout, headed
   "VIRTUAL RUN: computed by Choupo from declared membrane data, not measured".

### 4.2 The plant room

The student sets `C*`, the area and `R_s`; `choupoBatch` runs the
concentration and then the diafiltration; the page shows `V(t)`, `C(t)`,
`c_s(t)`, `J_v(t)`, the diavolume counter, and the engine's
`washoutActual_NaCl` beside `washoutIdeal_NaCl`.  Knobs: `C*`, diavolumes (or
the salt target), area, `R_s` (0 as measured; 0.2, 0.3, 0.6 as the "what if"
of [P] Fig. 2 p. 5 and [S] p. 2, labelled hypothetical membranes).

### 4.3 The protocol's questions as problems with worked solutions

No multiple choice.  Each problem states its data, takes typed answers with
units, and opens a worked solution whose every number is the engine's or
arithmetic on it; the owner's value from [S] is printed beside with its page.

| problem | from | worked solution shows |
|---|---|---|
| P1 permeance of the clean membrane and its linearity | [P] 8.1 | the line through the origin, the residuals |
| P2 `R_s` at nine points, its mean, is it constant | [P] 8.2, discussion 1 | the nine values; why they are equal in the virtual lab (a declared sieving coefficient) and what could move them on the rig ([M] p. 13: retention changing with concentration, binding, Donnan effect at low ionic strength) |
| P3 the plateau and `TMP_op` | [P] 8.3, discussion 3; [M] p. 9 (operate at the knee) | the knee pressure `k ln(c_g/C)/A_w` for each solution |
| P4 `C*` by the parabola, and by the gel model; which to trust | Q1, discussion 4; [M] p. 12 | both values; the derivative `dF/dC = k[ln(c_g/C) - 1]` ([S] Eq. 2) |
| P5 diavolumes for 1000 to 20 ppm at the measured `R_s`, and at 0.2 | Q2 | `N = ln(50)/(1-R_s)`: 3.91 and 4.89; then the engine's washout curve; [M] p. 13 advises two extra diavolumes as a safety factor, discussed, not imposed |
| P6 area for 8 h, the two stages apart | Q3 | the integral of [P] p. 12 done numerically in steps the student can repeat; the mean-flux shortcut of [P] p. 12 beside it with its error; the 20 % margin ([P] p. 12; [M] p. 10) |
| P7 total time | Q4 | from the plant run, against the hand sum |
| P8 sensitivity of the area to `R_s` | discussion 5 | two plant runs |
| P9 PEG lost to the permeate if `R_PEG` were 0.99 | extension, [M] p. 6 | `loss = 1 - exp[(R-1)(ln VCF + N)]`: 6.8 % at `ln 22 + 3.9` (computed here); and the engine run with `sieving { PEG20000 0.01; }` |
| P10 cost per kg, the dominant part, the crossover area | Q5 | a blank decomposition table the student fills with justified factors; the page checks the ARITHMETIC of the student's own factors, never the factors; [S] pp. 2-3 shown after submission as "one defensible set" |
| P11 limits of the model at scale | discussion 6 | prose with the model's declared omissions (section 4.4) |

### 4.4 What the virtual lab must not pretend

* It is **not a measurement**.  Every screen of the bench carries: "computed
  from a declared membrane (`A_w`, `c_g`, `k`, sieving coefficients); the rig
  will differ".  The export carries it in the header.
* **No noise by default.**  An optional "reading scatter" switch may add a
  pseudo-random error to the READINGS only (cylinder, gauge, meter), bounded
  by the instrument resolutions of [P] p. 8, seeded and printed, labelled
  "synthetic scatter, not data"; the engine values under it never move.  The
  nine `R_s` are identical without it and the page says why.
* It does **not** model: fouling during the session (Test A at the end exists
  to detect it, [P] p. 9; the bench has no clock for it), the time to reach
  steady state, the temperature dependence of the flux ([M] p. 20 quotes 2-3 %
  per degree: quoted, not modelled), PEG polydispersity and its real rejection
  (`R_PEG = 1` is the protocol's assumption, [P] p. 11), the osmotic pressure
  of PEG, the viscosity rise near the wall, the hold-up of the module and the
  flush (0.35 L at 0.036 m2 by [D] p. 2, computed here, against the 0.5 L
  flush), incomplete mixing in the tank.
* It does **not** show a wall concentration as if measured, and does not show
  the polarisation layer to scale.
* A PREDICTED `k` outside the correlation's `Sc` range is printed with the
  word "extrapolated" attached to the number, wherever the number appears.

### 4.5 One quantity, one value: what the user sees twice

| quantity | shown in | single home |
|---|---|---|
| `J_v` at a bench point | cylinder and stopwatch, the typed table's check, the `J_v`-`TMP` plot, the `F(C)` plot | the engine run of that point (`ufBenchModel.ts` holds the one accessor) |
| `TMP`, `P_f`, `P_r` | gauges, schematic labels, table check | the run's pressures |
| `R_s` | meter pair, table check, P2, the plant's `R0` | the run's `R_obs_NaCl`; the plant case reads the same declared sieving |
| `C*` | P4, the plant's set-point, the cost sheet's `V_r` | page function `optimumConcentration()` called everywhere |
| `N`, `t_conc`, `t_DF`, `A` | plant plots, P5-P7, cost sheet | the plant run's KPIs |
| `k`, `c_g`, `A_w` | lesson text, case, Augmented legend | the case files, read by the page (no literal in `.ts`) |

A gate reads the published outputs for these (`check_one_number` is extended
by the case slices); a page literal for any of them is a defect.

## 5. Slices

About 60 tool calls each; Sonnet builds; every slice names its files.  "Main"
= the engine lane (lands through `bin/integrate`); "Edu" = the EduTools lane.
Each slice's acceptance includes the four documentation items of CLAUDE.md
section 3 where it adds a capability.

| # | slice | lane | owns | acceptance |
|---|---|---|---|---|
| S0 | Owner's answers O1-O6 (section 11); correct the BACKLOG sentence about `osmotic { model package; }` | coordinator | `BACKLOG.tsv` | answers recorded in this file |
| S1 | Steady case in today's grammar: `tutorials/steady/membranes/membrane29_labstak_m20_peg_nacl` (area 0.036 m2, declared `k_film`, `c_gel`, sieving; case-local `PEG20000.dat` with MW derived from the repeat unit and stated nominal), a sweep driver for the 12 points, gate `check_uf_m20.py` reading the outputs (plateau independent of pressure; `R_obs_NaCl = 0`; mass balance) | Main | the case folder, the gate, `docs/tutorials-catalogue.md`, Tutorials Guide entry | runs at exit 0 with mass and solute closures printed; the three plateau fluxes equal `k ln(c_g/C)` to 1e-9 relative; whether pure water runs is reported; catalogue and guide entries; golden recorded |
| S2 | Bench page, schematic only: tool `uf-virtual-lab` in `registry.ts`, `gui/src/ui/methods/experiments/{UfBench.tsx, ufBenchModel.ts, useUfBenchRun.ts}`, the SVG flow sheet with live numbers, Tables 3 and 5 as typed forms, the three plots, the parabola, problems P1-P4 | Edu | those files, their tests, the lesson file | vitest: the model against the case's recorded outputs, the table checker, the parabola (exact through three points), no literal `k`/`c_g` in source; a screenshot of each state read by the architect; EduTools Guide section with a `\label`, the Theory link opening it (`gui/src/case/modelDocs.ts`), `docs/ai` entry, PDFs rebuilt.  **This is the first thing the professor can use.** |
| S3 | Batch case `tutorials/batch/membrane/diafilter04_peg_nacl_concentrate_wash` (1000 L, gel law in `batchDiafilter`, the two stages), gate on the balances and on the hand numbers of section 6.1 | Main | the case folder, the gate, catalogue and guide | closures of water, PEG, NaCl to 1e-9; `t_conc`, `t_DF` against the quadrature; how the two stages were chained is documented |
| S4 | Plant room: `UfPlant.tsx`, `ufPlantModel.ts`, problems P5-P11, the cost sheet | Edu | those files and tests | vitest on washout, area, the cost arithmetic; screenshots read; guide section extended |
| S5 | E1 + E1b: `LabStakM20` record with its correlation and validity, plate-and-frame channel velocity, the range announcement, `phi` reported | Main | `data/standards/assets/LabStakM20.dat`, the module's record reader, Theory Guide section `\label{sec:membrane-plate-and-frame}` with Eqs. 15 and 19 of [C] as implemented and their validity, `modelDocs.ts` link, `docs/ai/packs/membranes.md`, capability index | hand check `Re = 289` at 5 L/min and `Sh` of Eq. 15 at one `(Re, Sc)` inside the range to 1e-9; a run outside the range prints the announcement; WASM rebuilt; PDFs rebuilt.  Needs D1 only for the PEG case, not for the record |
| S6 | K1 + the 3D bench: kit voice `pump`, gauge, hose, balance; `ufBench3d/{UfBench3D.tsx, buildUfBench.ts, sceneParams.ts}`; Real / Augmented / Schematic | Edu (kit changes agreed with the C672 owner) | kit files named in K1, the consumer folder | vitest on `sceneParams` (state to scene numbers, the table of 3.3 row by row); renders of the three modes at B1 and B3, 2 and 6 bar, read by the architect; fallback SVG without WebGL; reduced motion honoured |
| S7 | E3 conductivity KPI, then the meter shows mS/cm | Main, then Edu | the shared conductivity home, the stream publisher; the page's meter | the electrodialysis cases' `kappa` unchanged to the bit (the function moved, not copied); the meter and `R_s` agree with `R_obs_NaCl` |
| S8 | DECLARED against PREDICTED `k` on the page, with the extrapolation label and the three reasons of 2.3 | Edu, after S5 and D1 | page and lesson | blocked until a PEG diffusivity with a primary source exists |
| S9 | E2 pressure drop; D2 osmotic model for PEG | Main, optional | later | blocked on data |

Order: S0 in parallel with S1; S1 then S2 (usable); S3 then S4 (the whole
report can be rehearsed); S5, S6, S7 in any order; S8 and S9 when their data
arrive.  Reach of validation: S1 and S3 are a feature (their cases, the cases
they edited: none); S5 and S7 touch the membrane module and the
electrodialysis cell, so their cases run; nothing here is a path every case
goes through.

## 6. Validation

### 6.1 Closed by logic

* Steady points: total mass and each solute, feed = retentate + permeate, to
  the engine's steady tolerance; printed and gated in every `bin/runTests`
  mode (CLAUDE.md section 2).
* Batch concentration: for water, PEG and NaCl, initial holdup = final holdup
  + integral of the permeate, to 1e-9 relative (the unit closes mass on the
  solution density by construction, `BatchDiafilter.H:53-58`).
* Diafiltration: the same with the diafiltrate as a NAMED inlet stream;
  volume constant to 1e-9; `washoutActual_NaCl = exp(-(1-R_s) N)` exactly when
  the sieving is constant and PEG is fully retained (identity), and the two
  PART when `S_PEG > 0` or the density moves: reported, not forced.
* Identities with a hand value (computed here, section 10): the plateau flux
  `k ln(c_g/C)`; `C* = c_g/e`; `N = ln(50)/(1-R_s)`; the concentration time
  `(m/(A k)) x 0.063568` with `m = 5000 g`, limits 5 to `c_g/e`.  The batch
  engine must return these within its integrator's tolerance.
* `Re` and `Sh` of the M20 record against a hand evaluation of [C] Eq. 15.

### 6.2 The one experimental anchor

None is claimed today.  The three fluxes of [S] p. 1 are described there as
the fit "to the measured points" but are printed rounded and without the raw
readings; the case uses them as DECLARED teaching values and says so, which
makes agreement with them an identity.

The anchor this family can have (membranes already hold NanoFiltran, the SDEM
figures and the polarisation tables; UF gel polarisation holds none: BRAIN,
Membranes row) is **the owner's own bench data**: Table 3 and Table 5 of one
real session (pressures, volumes, times, temperatures, conductivities), with
the membrane's identity.  It would enter as `anchor` rows in the steady case,
judged against the reading uncertainty the protocol itself states (5 % on the
cylinder, [P] p. 10).  What it would test is the PREDICTED route (`A_w` from
Test A, `k` from [C] Eq. 15 with a sourced diffusivity, `c_g` from the three
concentrations): one anchor on the shared path of the gel law and the M20
correlation.  If the owner does not supply it, the lab ships with identities
only and says so.

## 7. Risks

| risk | consequence | answer |
|---|---|---|
| the gel law's knee is a corner; a real `J`-`TMP` curve bends | students expect the picture of [M] Fig. 9 | the page says the corner is the model's; the osmotic reading (D2) rounds it and is not built |
| the PREDICTED `k` disagrees with the fitted one by a large factor | looks like an engine defect | it is the lesson of 2.3; shipped only with the extrapolation label and after D1 |
| the students copy the virtual tables into the real report | the owner's concern | the export header; optional seeded scatter is labelled synthetic; the owner decides whether export exists at all (O6) |
| kit changes collide with C672/C679 | broken column or piston | K1 is additive (new voice, new meshes); the kit's tests run in S6 |

## 8. Rejected alternatives

* **A page-only lab with the gel formula in TypeScript.**  Rejected: the
  numbers would have a second home beside the engine (CLAUDE.md section 2,
  one quantity, one value), and the plant room would duplicate
  `batchDiafilter`.
* **DSPM-DE for the salt.**  Rejected: a charged-pore nanofiltration model for
  a 10 kDa membrane whose salt rejection the protocol expects near zero.
* **Diafiltration on the virtual bench as if the rig did it.**  Rejected by
  the protocol's own box ([P] p. 4); it lives in the plant room.
* **Glass permeate lines.**  Rejected by the data sheet (silicone hose).
* **Estimating the PEG diffusivity from a correlation to unblock S8.**
  Rejected: the property decides whether the correlation is inside its range;
  it needs a primary.
* **Reading the friction factor off [C] Fig. 4.**  Rejected: a figure read by
  eye is not a datum.

## 9. What is still to be read or supplied before the slices that need it

| needed by | item |
|---|---|
| S8 | a primary for the diffusivity of PEG 20 000 in water and for the viscosity of its solutions (D1) |
| S9 | the points of [C] Fig. 4 or bench `P_f - P_r` readings (E2); a primary for the osmotic pressure of PEG solutions (D2) |
| S1 (to replace teaching values), section 6.2 | raw Tables 3 and 5 of a session; the membrane's identity and clean-water permeance (D3) |
| P4's citation | Ng, Lundblad & Mitra (1976), if the page is to cite it for `c_g/e`; until read, the page cites [M] p. 12 and [S] p. 1 only |
| S5, if the stack's assembly is to be described beyond [C] | the LabStak operating manual ([C] ref. 20) |

## 10. Numbers computed here

Plain arithmetic, reproducible from the quoted inputs.

* Gel fit of [S] p. 1 (`k = 12.2 L/(m2 h)`, `c_g = 300 g/L`): `J` at 5, 20,
  80 g/L = 49.95, 33.04, 16.13; `c_g/e` = 110.36 g/L; `k` = 3.389e-6 m/s.
* `I = integral from 5 to c_g/e of dC/(C^2 ln(c_g/C))` = 0.063568 L/g
  (Simpson, 20 000 intervals); `N = ln 50` = 3.9120; `V_r = 5000/110.36` =
  45.30 L; `VCF` = 22.07; `A = (5000 I + N V_r)/(8 k)` = 5.072 m2; `t_conc` =
  5.136 h; `t_DF` = 2.864 h.  `N` at `R_s = 0.2`: 4.890.
* Parabola through `F` = 249.76, 660.76, 1290.03 g/(m2 h) at 5, 20, 80 g/L:
  `a` = -0.22550, `b` = 33.038, `c` = 90.20; `C*` = 73.25 g/L; `F*` = 1300.3;
  `J(C*)` = 17.75 L/(m2 h) (the gel law gives 17.20 there).
* M20 channel: `v0 = (5e-3/60)/(30 x 5.38e-6)` = 0.5163 m/s; kinematic
  viscosity 8.9e-4/997 = 8.927e-7 m2/s; `Re` = 289.2 (578.4 at 10 L/min);
  `D` for `Sc = 8900`: 1.003e-10 m2/s; the `D` that makes Eq. 15 return
  3.389e-6 m/s at `Re` 289.2: 1.51e-11 m2/s (`Sc` 5.9e4).
* Per-pass recovery at 50 L/(m2 h): 0.036 x 50/60 = 0.030 L/min of 5.
* Hold-up at 0.036 m2: 0.27 + 2.14 x 0.036 = 0.347 L.
* Product loss at `R` = 0.99, `ln VCF + N` = 3.09 + 3.91: `1 - exp(-0.0700)`
  = 6.8 %.
* [S] p. 2 footnotes re-added: `30 000 x 5.1^0.6` = 79 700 EUR; membranes
  `150 x 5.1/1.5` = 510 EUR/year; water `3.9 x 45 x 660` L = 116 m3/year
  ([S] prints 177 L per cycle and 120 EUR/year).

## 11. Questions only the owner can answer

Facts about his own laboratory and his own documents; none is a build or
architecture question.

* **O1.** The report's solution takes `C* = c_g/e` = 110 g/L; the protocol
  prescribes the parabola, which on the same three points gives 73 g/L.
  Which is the reference answer of Q1, and does the solution's sentence
  "inside the range 5-80" stand?
* **O2.** Operating pressure: 5 bar in the solution, 2/4/6 bar in the
  protocol.  Is 5 bar read off the curves between points?
* **O3.** The tank: 2 L (protocol), 7.5 L (data sheet) or 8 L (the 2008
  paper)?
* **O4.** At 5 L/min, do the 30 radial channels of a spacer plate run in
  parallel, so that `v0 = Q/(30 x 5.38 mm2)` = 0.52 m/s?
* **O5.** Are the fluxes 50, 33, 16 L/(m2 h) measured on this rig, and can one
  session's raw Tables 3 and 5, with the membrane's maker and material, be
  given as the experimental anchor?  A source for the diffusivity of PEG
  20 000 he trusts.
* **O6.** May students export the virtual tables, and should optional
  synthetic scatter exist at all?
