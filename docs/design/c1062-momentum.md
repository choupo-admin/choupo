# C1062 (1 of 2): why the fluid in the middle goes faster

Status: design, 2026-12-24.  EduTools only; no engine change, no case change.  Built FIRST of the two notes of C1062
(the other is `c1062-heat-transfer.md`, which reads this chapter's wall layer).
Tool id `velocity-profile`, title "Velocity profiles", the one chapter of the node `momentum-transport` (branch 3, Transport phenomena).

## The engineering question

A 40 mm line, 500 m long, must carry 0.63 L/s (0.5 m/s).  With ethylene glycol the pump needs 0.85 bar.  With a clay slurry it
needs 14.7 bar, and with 8 bar the slurry does not move at all.  With a polymer solution it needs 16.8 bar, and doubling the flow costs only
41 % more pressure.  What happens inside the tube that makes three liquids answer so differently, and what does each one's
velocity look like from the wall to the middle?

## Bad news first

1. **The engine draws no velocity profile.**  The `pipe` unit publishes wall quantities only (table below).  The profile is the
   RECORDER's arithmetic: u(r) = integral from r to R of the shear rate at the stress tau_w s/R, with the shear rate read from the case's own
   flow-curve record.  It must close on two engine numbers (mean velocity, plug velocity) or the recorder stops.  The page says so.
2. **A Newtonian pipe publishes no wall stress.**  For glycol and water tau_w = dP_friction D/(4L) is page arithmetic (stated).
3. **Turbulence: nothing but the friction factor.**  No profile, no sublayer, no eddy viscosity in the engine.  "The profile is flat" can only be
   said with a literature rule; the chapter shows what the engine gives (the pressure drop leaves the laminar line, the wall stress) and one
   hand estimate of the wall layer, 5 nu/u*, with the constant declared and cited.  No turbulent profile is drawn as if computed.
4. **My first integration of the clay rows was wrong**, and the builder can repeat the mistake: log-log interpolation of (shear rate, tau)
   gives a mean velocity of 0.445 m/s for a wall stress that the engine pairs with 0.500.  The engine interpolates on tau - tau_y
   (NonNewtonianPipe.cpp:49-56), and on that variable the integral returns 0.5000 and 0.61925 m/s (engine plug velocity 0.619249).
5. **No shipped case puts two fluids in one tube.**  The comparison is three scratch copies in the tube of pipe05 (one of them pipe05 itself, unedited).
6. "Hagen-Poiseuille and 16/Re" in the brief: the tree uses the Darcy factor everywhere (`flow-in-a-line` section 2), so it is 64/Re here;
   the non-Newtonian report of the engine prints the Fanning one (finding 1).  The parabola's integral is already derived in
   `correlation-simplicity` section 6: this chapter links to it and derives only what has no home (the stress line, the general integral).

## What already has a home, and what is left

| topic | home (tool id, section) | what it shows there | here |
|---|---|---|---|
| Newton's law of viscosity, flux form | `local-balance` s.2 "Three flux laws with one form" | the law; says "momentum is stated, not run" (its limits) | link, one line |
| mechanical-energy balance, e_f = f (L/D) v^2/2, Darcy and Fanning | `flow-in-a-line` s.1-2 | the line as a whole | link; never rewritten |
| f = 64/Re stated, Churchill, Colebrook, 2300 and 4000 | `flow-in-a-line` s.3 | which formula the engine uses | link |
| parabola integrated to f = 64/Re | `correlation-simplicity` s.6 (derivation fold) | two integrations of the Newtonian balance | link; not repeated |
| rough wall, smooth wall, sublayer thinner than roughness (words) | `correlation-simplicity` s.7-8 | similarity in Re | link; this chapter gives the micrometers |
| transition band, critical Reynolds numbers | `correlation-simplicity` s.14-15 | history and measurements | link |
| Reynolds number as a ratio | `dimensionless-groups` s.2 | inertia against viscous diffusion | link |
| pump on the line, gas line | `pump-system`, `gas-line` | system curve; compressible flow | see-also |
| **shear stress is a straight line in r for any fluid** | none | | section 2 |
| **flow curve; shear-thinning; yield stress** | none ("non-Newtonian" is one word in `local-balance`) | | sections 3, 5, 6 |
| **the profile of each fluid, the plug** | none | | sections 4, 6 |
| **which viscosity goes in the Reynolds number** | none | | section 7 |
| **what turbulence does to the wall stress** | words only | | section 8 |

Enough is left for a full chapter; nothing in it repeats a derivation.

## Measured (engine of 2026-12-24, commit 51283fa4c5; scratch copies; `choupoSolve .` in each)

What `pipe` publishes (result JSON, `kpis.<unit>`): Newtonian: velocity, reynolds, frictionFactor (Darcy), regime (0 laminar, 1 transition,
2 turbulent), dP_friction, dP_fittings, dP_elevation, density, viscosity.  Flow-curve liquid, in addition: wallShearStress, wallShearRate
(true, Rabinowitsch-Mooney), nominalShearRate (8V/D), nPrime, mPrime, viscosity (= tau_w D/(8V), the effective one), viscosityApparentWall
(tau_w/gamma_w), reynolds (Metzner-Reed), and with a yield stress yieldRatio, plugRadius, plugVelocity.

**Table A: one tube (D 40 mm, L 500 m, horizontal, no fittings), four liquids, mean velocity v.**  Cases: clay = `pipe05_herschelbulkley_clay_slurry`
(flow only edited); polymer = `pipe04_powerlaw_polymer_solution` with D, L of pipe05 and P_in 25 bar; glycol = `pipe01_water_line` with
component ethyleneGlycol, `viscosity { model chemsepEq101; }`, 298.15 K, same tube, fittings removed; water = pipe01 at 300 K, same tube.
dP in bar; Re is Metzner-Reed for polymer and clay.

| v, m/s | glycol dP | Re | polymer dP | Re | tau_w, Pa | clay dP | Re | tau_w, Pa | R_p/R | u_plug, m/s | water dP | Re |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0.01 | 0.01699 | 26.1 | 2.372 | 0.181 | 4.743 | 9.900 | 0.061 | 19.80 | 0.8586 | 0.01074 | 0.000854 | 468 |
| 0.02 | 0.03399 | 52.3 | 3.354 | 0.513 | 6.708 | 10.30 | 0.233 | 20.60 | 0.8254 | 0.02184 | 0.001707 | 935 |
| 0.05 | 0.08497 | 130.6 | 5.303 | 2.03 | 10.61 | 11.02 | 1.36 | 22.04 | 0.7714 | 0.05612 | 0.004908 (band) | 2338 |
| 0.1 | 0.1699 | 261.3 | 7.500 | 5.73 | 15.00 | 11.77 | 5.10 | 23.54 | 0.7221 | 0.1151 | 0.02498 | 4675 |
| 0.2 | 0.3399 | 522.6 | 10.61 | 16.2 | 21.21 | 12.78 | 18.8 | 25.55 | 0.6653 | 0.2370 | 0.08344 | 9350 |
| 0.5 | 0.8497 | 1306 | 16.77 | 64.1 | 33.54 | 14.67 | 102.3 | 29.34 | 0.5795 | 0.6192 | 0.4310 | 23376 |
| 1.0 | 2.634 (band) | 2613 | 23.72 | 181.3 | 47.43 | 16.72 | 358.9 | 33.43 | 0.5085 | 1.285 | 1.548 | 46751 |
| 2.0 | 10.78 (turbulent) | 5226 | stop: P_out < 0 | | | 19.55 | 1228 | 39.09 | 0.4349 | 2.669 | 5.733 | 93502 |
| 4.0 | stop: P_out < 0 | | stop | | | refused: Re_MR 4088 >= 2100, no turbulent method declared | | | | | not run | |

Second routes.  Glycol at 0.5: 32 mu L v/D^2 = 32 x 0.0169942 x 500 x 0.5/0.0016 = 84 971 Pa (engine 84 971).  Polymer at 1.0:
tau_w = m ((3n+1)/(4n) 8v/D)^n = 3 x (1.25 x 200)^0.5 = 47.43 Pa (engine 47.4342).  Clay at 0.5: the book prints 1.46 MPa, 29.31 Pa,
0.58, 11.6 mm, 0.62 m/s; engine 1.467 MPa, 29.336 Pa, 0.5795, 11.59 mm, 0.6192 m/s.  In every laminar run f Re = 64.00 (polymer 0.5:
0.99843 x 64.1006; clay 0.5: 0.625832 x 102.264).  Glycol: rho 1110.10 kg/m3, mu 16.994 mPa s; water: 997.63, 0.85357 mPa s.

**Table B: the profile by the recorder (v = 0.5 m/s, R = 20 mm), closed on the engine.**

| liquid | tau_w, Pa | true wall rate, 1/s | u(0), m/s | u(0)/v | u at r/R = 0.5 | at 0.8 | integral of the profile, m/s | engine |
|---|---|---|---|---|---|---|---|---|
| glycol | 1.699 (dP D/4L) | 100.0 (8v/D) | 1.0000 | 2.000 | 0.750 | 0.360 | 0.5000 | v 0.5 |
| polymer | 33.541 | 125.0 | 0.8333 | 1.667 | 0.729 | 0.407 | 0.5000 | v 0.5 |
| clay | 29.336 | 220.9 | 0.6192 | 1.238 | 0.619 (plug to 0.5795) | 0.530 | 0.5000 | v 0.5; plug 0.619249 |

**Table C: water in the same tube, the wall when the flow is turbulent** (tau_w = dP D/4L; u* = sqrt(tau_w/rho); 5 nu/u* is a hand estimate).

| v, m/s | Re | f (Churchill) | dP, bar | dP if it had stayed laminar (32 mu L v/D^2), bar | tau_w, Pa | 5 nu/u*, micrometers |
|---|---|---|---|---|---|---|
| 0.04 | 1870 | 0.03423 | 0.003415 | 0.003414 | 0.00683 | (laminar) |
| 0.5 | 23376 | 0.02765 | 0.4310 | 0.04268 | 0.862 | 146 |
| 1.0 | 46751 | 0.02483 | 1.548 | 0.08536 | 3.096 | 77 |
| 2.0 | 93502 | 0.02299 | 5.733 | 0.1707 | 11.47 | 40 (below the 46 of the wall's roughness) |

**Shipped anchors read as they are.**  `pipe04` (25 mm, 10 m, 1.316 m/s): 110.13 kPa against the book's 110; tau_w 68.83 Pa; Re_MR 216.4;
recorder centre velocity 5/3 x 1.316 = 2.193 m/s against the book's 2.2.  `pipe06` (Dodge-Metzner, n' 0.7): Re_MR 28 925, 0.826 bar,
f_Fanning 0.00459.  `pipe07`: the same flow refused with no method declared; the message quotes a spread of +-50 % among published methods
(Chhabra and Richardson p. 150-151, read through the engine's message, not by me).  `pipe08`: a capillary reading refused as a flow curve
because the end correction is not declared.

## Sections

Notation (shared with the heat note): r radial coordinate, m; R = D/2; D, L, m; v mean velocity, m/s (as `flow-in-a-line`); u(r) local
velocity, m/s; tau(r) shear stress, Pa; tau_w at the wall; tau_y yield stress; gamma-dot shear rate, 1/s; mu viscosity, Pa s;
m (Pa s^n) and n of a power law; f the DARCY friction factor always; Re; u* = sqrt(tau_w/rho); nu = mu/rho.

1. **Three liquids, one tube.**  Idea: the same pipe and the same flow ask for pressures 20 times apart, and one liquid has a threshold.
   Example 1: Table A at 0.5 m/s (0.85, 16.8, 14.7 bar; water 0.43).  Figure 1: dP (log) against v (log), four curves, recorded points only;
   read: glycol has slope 1, the polymer 0.5, the clay is almost flat (100 times the flow from 0.01 to 1 m/s raises the pressure 1.69 times),
   water leaves slope 1 at 0.05 m/s.  It does not show why: the next sections do.
2. **The stress is a straight line, whatever the fluid.**  Image first: a cylinder of fluid of radius r is pushed by the pressure on its two ends
   and held by the shear on its side; pi r^2 dP = 2 pi r L tau, so tau = (dP/L) r/2 and tau_w = dP D/(4L).  No property of the fluid enters.
   Example 2: clay at 0.5 m/s, 14.67 bar gives 1 466 795 x 0.04/2000 = 29.34 Pa (engine 29.336).  Figure 2: tau/tau_w against r/R, ONE line
   for the three liquids, with the clay's yield ratio 0.5795 marked on it.  In the engine: Pipe.cpp:774.  Link: `local-balance` (the balance on a small volume).
3. **Each fluid's own law: the flow curve.**  Idea: what differs is how fast each fluid shears under a given stress.  Figure 3: tau against shear
   rate (both log), the three records (glycol a line of slope 1 from its viscosity; the polymer's rows, slope 0.5; the clay's rows bending to 17 Pa),
   with the wall state of each at 0.5 m/s marked (100 1/s and 1.70 Pa; 125 and 33.5; 221 and 29.3).  Example 3: the apparent viscosity at the wall,
   tau_w/gamma_w: 17.0 mPa s, 268 mPa s, 133 mPa s; the polymer's falls from 1897 to 190 mPa s between 0.01 and 1 m/s.  Says what a flow curve record
   is (rows, kind, instrument) and that pipe08 refuses an uncorrected capillary reading.  Link: `local-balance` s.2 for Newton's law.
4. **From the stress line to the profile.**  Idea: at each radius the stress is known (section 2), the flow curve gives the shear rate there, and the
   velocity is the sum of the shear rates from the wall inward.  Hand example with small numbers before the integral: glycol, three rings.  Figure 4:
   u/v against r/R at 0.5 m/s, three curves: centre 2.000, 1.667, 1.238.  Read: the fluid in the middle goes faster because every layer rides on
   the one outside it; the Newtonian parabola is the special case; thinning near the wall flattens the middle.  States that the curves are
   the recorder's integral and that their areas return the engine's 0.5 m/s.  Link: `correlation-simplicity` s.6 for the parabola's algebra.
5. **A liquid that gets thinner: the polymer.**  Example 4 (`pipe04`, the book's): 110.1 kPa; the same flow in a 37 mm pipe needs 41.3 kPa
   (book 41.3; D^-(3n+1) = D^-2.5), where a Newtonian liquid would need 110.1 x (25/37)^4 = 23.0.  Example 5: doubling the flow from 0.5 to
   1 m/s raises the pressure by 41 % (16.77 to 23.72 bar), not 100 %.  Figure 5: the profile of the polymer beside the parabola with the wall
   region enlarged: most of the shearing is in the outer fifth of the radius.
6. **A liquid that does not flow until pushed: the clay.**  Idea: where the stress is below 17 Pa the fluid cannot shear; by section 2 that is a core
   of radius R tau_y/tau_w, which moves as a solid plug.  Example 6: at 0.5 m/s the plug is 11.59 mm of the 20 mm radius and moves at
   0.619 m/s; no flow below dP = 4 tau_y L/D = 4 x 17 x 500/0.04 = 8.5 bar; at 9.90 bar the line gives only 0.01 m/s.  Figure 6: R_p/R against v
   (0.859 at 0.01 to 0.435 at 2 m/s) and, beside it, the profile at the velocity chosen by the control.
7. **Which viscosity goes in the Reynolds number?**  Idea: define an effective viscosity so that the laminar law keeps its form:
   mu_eff = tau_w D/(8v); then Re = rho v D/mu_eff and f = 64/Re for all three.  Example 7: polymer at 0.5 m/s, mu_eff 335 mPa s, Re 64.1,
   f 0.998; product 64.0.  Figure 7: f against Re (both log) with every run of Table A: the 22 laminar points of three liquids lie on one line,
   the glycol and water points beyond 2300 leave it.  Limits said here: the engine takes 2100 as the laminar limit of a flow-curve liquid and
   2300 for a Newtonian one; beyond it `pipe07` is refused and `pipe06` runs only with a declared method.  Link: `dimensionless-groups` s.2, `flow-in-a-line` s.3.
8. **When the flow turns turbulent.**  Idea: eddies carry momentum across the tube far faster than molecules, so the middle is slowed and
   the wall is dragged harder; all the molecular shearing is squeezed into a thin layer at the wall.  Example 8 (Table C): water at 1 m/s needs
   1.548 bar, 18 times the 0.0854 bar of the laminar law; tau_w 3.10 Pa; the layer is about 77 micrometers thick, and at 2 m/s about 40, thinner than the
   46 micrometer roughness, which is where the wall's texture begins to count.  Figure 8: dP of water against v with the laminar line continued (dashed),
   and the layer thickness on a second panel with the roughness as a horizontal line.  It does NOT draw a turbulent profile.  Closing sentence and
   link forward: heat crosses the same thin layer, chapter `film-coefficient`.  Links: `correlation-simplicity` s.7-8, s.14.
9. **What to carry away, and the line as a whole.**  Answer to the opening question in three sentences; a table "fluid, what its curve says, what the
   line needs" ; then where the subject goes: `flow-in-a-line` (fittings, elevation), `pump-system`, `gas-line`; a stirred tank sets its shear
   rate by the impeller speed (`agitation01`, Theory Guide sec:agitated-vessel; named, not run here).

Control (one): the mean velocity, over the recorded values of Table A (0.01 to 2 m/s), never an interpolation.  It moves Figure 6 (the plug shrinks),
the marks on Figures 1, 3 and 7, and shows that the SHAPES of glycol and polymer in Figure 4 do not change while the clay's does.

Limits (plain): steady, fully developed, isothermal, one phase, a circular tube; time-independent fluids only (no thixotropy, no elasticity:
the engine refuses a viscoelastic curve past the laminar limit); the polymer and the clay are the book's model liquids, whose "rows" are the model
evaluated, not readings (kind adopted); no slip at the wall; the profiles are the recorder's; nothing here is held to a measurement except through
the book's worked examples; the wall-layer thickness is an order of magnitude.

## Problems (worked solutions; every number from the table)

1. Glycol at 25 degC in a 25 mm tube, 10 m long, 0.548 L/s.  Pressure drop, wall stress, velocity on the axis.  Run (pipe01 copy): Re 1824, laminar,
   v 1.1169 m/s, 9718 Pa; hand 32 x 0.016994 x 10 x 1.1169/0.025^2 = 9718; tau_w = 6.07 Pa; axis 2.234 m/s.
2. The polymer line of `pipe04` is rebuilt in 37 mm pipe.  By how much does the pressure fall, and what would a "viscosity of 131 mPa s" have predicted?
   41.3 kPa (factor 0.375); a Newtonian rule gives factor 0.208.  Recorder runs the 37 mm copy.
3. The clay line has a pump that delivers 8 bar, then one of 12 bar.  Flow in each case?  8 bar: none (below 8.5).  12 bar: between the
   recorded 0.1 m/s (11.77 bar) and 0.2 (12.78); the answer is given as that bracket, and the plug at both.
4. Water at 1 m/s in the 40 mm tube: wall stress from the pressure drop, friction velocity, layer thickness, and the ratio to the laminar law
   (3.10 Pa, 0.0557 m/s, 77 micrometers, 18.1).

## Quiz of seven (right answer; why each wrong one tempts)

1. Shear stress at half the radius, as a fraction of the wall's?  Half, for any fluid.  Tempting: "a quarter" (the parabola's square), "depends on the fluid".
2. Same tube, same pressure drop, glycol replaced by the clay: the stress line?  Unchanged.  Tempting: "steeper, the clay is thicker".
3. Axis velocity over mean velocity of a Newtonian liquid in laminar flow?  2.  Tempting: 1.5 (the flat channel), 1.67 (the polymer's).
4. The clay's plug at 0.5 m/s fills what share of the radius?  0.58.  Tempting: 0.58 squared, or "none once it flows".
5. Doubling the flow of the polymer raises the pressure drop by?  41 %.  Tempting: 100 % (Newtonian), 300 % (turbulent habit).
6. Which viscosity makes f = 64/Re hold for a power-law liquid?  tau_w D/(8v).  Tempting: the apparent one at the wall (268 against 335 mPa s), the zero-shear one.
7. Water at 1 m/s needs 18 times the laminar pressure drop because?  Eddies carry momentum to the wall.  Tempting: "the viscosity rises", "the roughness".

## Place in the tree, registry

`curriculumTree.ts`, node `momentum-transport`: `children: [{ tool: "velocity-profile", label: "Velocity profiles", why: "The linear shear stress
of any fluid in a tube and the profile each fluid's flow curve makes of it: parabola, flattened profile, plug." }]`, `entry: "velocity-profile"`,
`seeAlso`: flow-in-a-line, pump-system, gas-line, correlation-simplicity.  Intro of the node needs no change.  `local-balance` limit "Momentum is
stated, not run" gains a pointer here (one sentence).  `flow-in-a-line` s.3 gains a leadsTo.  Level: core.  Blurb: "Shear stress and velocity across a tube, for three kinds of liquid."

## Recorder plan

`bin/curate/c1062_profile_rows.py` -> `gui/src/ui/methods/velocityProfileTable.json`; `--check`.  Runs (each under 2 s, about 45 in all, under 3 minutes,
one process at a time): Table A (4 liquids x 9 velocities, refusals recorded with their message); pipe04, pipe06, pipe07, pipe08 unedited; pipe04 at 37 mm;
glycol in 25 mm.  Copies: a changed component needs every file of `0/` rewritten (the outlet estimate too: a stale `0/downstream` stops the run, and deleting it
stops it too) and `converged/` removed.  Glycol flow from the engine's own density.  Profiles: 200 radii per run, shear rate from the record's rows on
tau - tau_y (log-log) or from the viscosity; assertions: integral = v within 1e-4, plug = engine within 1e-4, f Re = 64 within 1e-3 on laminar runs,
tau_w = dP D/4L on flow-curve runs within 1e-9.

## Theory Guide

`\subsection{From the wall stress to the velocity profile}\label{sec:velocity-profile-from-stress}`, after sec:pipe-nonnewtonian (theoryGuide.tex:43090),
not repeating it.  Equations as implemented: dP = 4 tau_w L/D (Pipe.cpp:774); v = (R/tau_w^3) integral of tau^2 gamma(tau) dtau (NonNewtonianPipe.cpp:47-89);
plug velocity (NonNewtonianPipe.cpp:91-108); wall stress by bisection (:110-127); n' (:129-134); Re_MR = 8 rho v^2/tau_w (Pipe.cpp:692), limit 2100 (:682),
mu_eff (:756), m' (:757); f = 64/Re (FrictionFactorCorrelation.cpp:47).  Then, marked as NOT in the engine: u(r) by the recorder's integral, 5 nu/u*.
EduTools Guide section; `docs/ai`; no `modelDocs.ts` change (no new block).

References: Chhabra and Richardson 2008 (Crossref: chapters 10.1016/b978-0-7506-8532-0.00001-9 and .00002-0 matched; the worked examples are in chapter 3,
whose record the builder verifies); Metzner and Reed 1955, AIChE J. 1(4) 434-440, 10.1002/aic.690010409 (matched); Dodge and Metzner 1959, AIChE J. 5(2)
189-204, 10.1002/aic.690050214 (matched); Mooney 1931, J. Rheol. 2(2) 210-222, 10.1122/1.2116364 (matched); already in lessonReferences.json: Bird,
Stewart and Lightfoot 2002; Colebrook 1939; Reynolds 1883.  NOT verified by me (builder verifies or omits): Hagen, Poiseuille, Herschel and Bulkley 1926,
Rabinowitsch 1929, Churchill 1977.

## Risks

* A profile is the heart of the chapter and is not the engine's.  Mitigation: the two closures above, shown on the page as a table.
* Polymer and clay have different densities (1075, 1500); the comparison is at equal VOLUME flow, and the page says so.
* The 500 m tube makes pressures of 10 to 24 bar; the scratch copies start at 25 bar, and two runs stop for a negative outlet pressure (recorded as such).
* The glycol record is `reviewStatus interim` (third-party coefficients); its viscosity (16.99 mPa s at 25 degC) is used as a property of the example, held to nothing.
* The wall-layer constant 5 needs its page in Bird et al.; if the builder cannot cite it, Figure 8 keeps the pressure panel only.

## Engine findings (nothing fixed)

1. One run, two friction factors: the non-Newtonian report prints `f_Fanning = 0.156458` while the KPI `frictionFactor` of the same run is 0.625832 (Darcy);
   the Newtonian report prints the Darcy one.  The exchanger's `f_tube` is Fanning too (heat note).
2. KPI `viscosity` is the liquid's viscosity for a Newtonian pipe and tau_w D/(8v) for a flow-curve pipe (0.2934 Pa s in pipe05), while the same run's
   liquid-properties table gives 132.8 mPa s (the apparent one at the wall).  Both are right; a reader sees two viscosities of one liquid in one run.
3. Laminar limit 2100 for a flow-curve liquid (Pipe.cpp:682) and 2300 for a Newtonian one (Pipe.cpp:59): a Newtonian liquid entered as a flow curve
   would change regime at another Reynolds number.
4. Glycol at 1.0 m/s (Re 2613) returns 2.634 bar from Churchill's blend inside the band; announced, as `flow-in-a-line` says.  No defect.

## What the build changed (2026-12-24)

* Ten sections, not nine: the hand sum over three rings has its own section before the integral.  It is exact for the glycol (a straight line, midpoints)
  and 4 % short on the axis for the polymer.
* All copies start at 40 bar, not 25: the polymer and the glycol run to 2 m/s and no run stops for a negative outlet pressure.  Water is 998.30 kg/m3 there.
* The sentence "most of the shearing is in the outer fifth" was computed and is true for the clay only.  One fifth of the radius from the wall the velocity has
  reached 36 % (glycol), 49 % (polymer) and 86 % (clay) of that on the axis.  Section 6 has a figure of it.
* A table on the page holds the mean and the axis of each drawn profile against the engine's mean and plug velocities (within 1e-6 in the recorder).
* The constant 5 of the viscous sublayer has a source that was read (Absi 2009, introduction); the sublayer panel stays.  Its edge moves at 5 u*, 28 % of the mean
  velocity for water at 1 m/s, where a parabola would have 1.5 %.  No turbulent profile is drawn.
* f Re = 64 holds within 1e-3 for the Newtonian runs, not exactly: the pipe's default friction factor is a blend of the laminar and the turbulent laws.
* The gap between the book's 29.31 Pa and the engine's 29.34 Pa is the book's rounding of the ratio to 0.58.
* Section 10 has a table and no figure.
