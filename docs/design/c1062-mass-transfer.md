# C1062 (1 of 2): a chapter for the empty node "Mass transfer"

Status: design, 2026-12-24.  EduTools only; no engine change, no shipped case changed.  Built FIRST of the two notes of C1062
(the second, `c1062-heat-and-mass.md`, uses its film thickness and its product c D).
Tool id `diffusion-and-films`, title "Diffusion and films", first and only child of the node `mass-transfer`
(branch "3. Transport phenomena" of `gui/src/ui/methods/curriculumTree.ts`).

## The engineering question

A drop of dye in still water is still a drop an hour later; a smell crosses a room in minutes (and then mostly by drafts).
How far does a molecule get in a second by diffusion alone, in a gas, in a liquid, in the pores of a solid?  And since the
answer is "almost nowhere", how thin must the layer be that a stirrer or a flow leaves at a surface for an absorber to work?

## Bad news first (what in the brief is wrong or cannot be done)

1. **"Chapman-Enskog and Fuller against data" cannot be done for diffusivity.**  The engine's Chapman-Enskog is a VISCOSITY model
   (`src/thermo/transport/ChapmanEnskog.H`); `Fuller.H` says in its header that a Chapman-Enskog D_AB "is NOT built" (no citable
   collision integral Omega(1,1) in the tree).  Fuller is the only gas-diffusivity model.  Kinetic theory enters the chapter as the
   reason for the exponents (T^1.75, 1/P, the reduced mass), not as a second model.
2. **There is no measured gas diffusivity in the tree.**  `transport01_gas_bench/system/propsDict` says it in capitals ("NOTHING IN
   THIS CASE IS MEASURED"); Fuller's anchor is arithmetic.  The chapter can hold the gas estimates to data only if the builder READS
   a primary table (Marrero and Mason 1972, verified below) and types those values as cited literature rows of the page.  If that
   reading is not possible, the gas section states the correlation's own claim and shows no comparison.
3. **Measured liquid diffusivities in the tree: four points and one matrix**, listed in the table "held to" below.  It is thin, and
   one of the four (water in methanol) is a point where Wilke-Chang is used outside its scope and is 161 % high.
4. **Porous solid: nothing new to teach.**  D_eff = eps D / tau, Knudsen diffusion and the pellet are `thiele` (sections "Effective
   diffusivity", "Bulk diffusion route") and `local-balance`.  `tutorials/props/adsorption` holds isotherms only, no diffusivity.
   The solid appears as one row of the first table with a link.
5. **`transport02_chapman_enskog`, `headNumbers02`, `mixing01`, `onda01`** give nothing this chapter needs beyond what the runs
   below give (viscosity anchors, a fluid map, mixing rules, property inputs of Onda's Table 1).

## What already has a home, and what is left

| subject | chapter (tool id) | section | what it shows |
|---|---|---|---|
| Fick's law beside Newton and Fourier | `local-balance` | "Three flux laws with one form", "The three coefficients and their units" | one table at 20 degC: D of a gas pair and of a liquid pair, four decades apart |
| delta = D / k_c | `local-balance` | "From the gradient at a wall to a transfer coefficient" | the definition, on the pellet |
| nu, alpha, D as three diffusivities; Sc, Le, Sh; j-factors | `dimensionless-groups` | sections 1, 3, 5, 6 | definitions only ("the chapter quotes none" of the values) |
| boundary layer slaved to the outer flow | `correlation-simplicity` | "The boundary layer slaved to the outer flow" | momentum only |
| orders of magnitude of D and of film coefficients | `orders-of-magnitude` | "One ruler for three transports", "Film coefficients and the resistance that governs" | numbers to remember |
| two films, k_y k_x k_c k_L, stagnant component, Henry, overall K, enhancement | `one-flux-many-units` | all | the interfacial flux between two phases |
| H_OG, N_OG, HETP | `transfer-unit` | all | the height of a packed column |
| a_e, k_L, k_G of packings against measured points | `packing-correlations` | all | which law for which packing |
| D_eff, Knudsen, pellet profile | `thiele` | "Effective diffusivity" | diffusion with reaction in pores |
| polarization modulus, wall concentration | `membrane-separation`, `uf-virtual-lab` | "Concentration polarization: the wall is not the bulk" | exp(J/k) at a membrane |
| Maxwell-Stefan in a column | `equilibrium-or-rate-based` | (mention) | rate-based stages |

LEFT TO TEACH (no home found by grep of `gui/src/ui/methods` for Wilke, Chapman, Higbie, penetration, Stokes-Einstein, Leveque):
the distance sqrt(D t) and the time L^2/D; WHY D is 1e-5 in a gas and 1e-9 in a liquid and how each moves with T, P and the size of
the molecule; how D is estimated and what the estimates are held to; a mixture has more than one D; the film thickness that a k
implies, in micrometers and millimeters, and that it differs from one solute to the next in the same flow; the three pictures
(film, penetration, boundary layer) told apart by the exponent of D.  That is a full chapter.  Polarization stays a link.

## Notation (shared with `c1062-heat-and-mass.md`; follows `one-flux-many-units` and `dimensionless-groups`)

D_AB m2/s (gas, binary); D0_AB m2/s (liquid, A at infinite dilution in B); c mol/m3 total concentration; y, x mole fractions (gas,
liquid); N_A mol/(m2 s) flux; k_c m/s and k_y = c k_c mol/(m2 s); k_L m/s; delta m film thickness = D/k_c; t s; subscript i interface,
b bulk; mu Pa s; nu m2/s; Sc = nu/D; Sh = k_c L/D.  T in K in formulas, degC in the text.

## Measured on the engine of 2026-12-24 (scratch copies under the session scratchpad; one process at a time)

**G. Gas pairs, Fuller.**  `choupoProps` on a copy of `tutorials/props/heat/psychro02_air_water` with `components ( A B );` rewritten
and `propertyPoint ... properties ( diffusivity )` (script `gas2.py`; the key prices components 0 and 1 of the package, so one case
per pair).  D_AB in 1e-5 m2/s:

| pair | 273.15 K, 1 atm | 298.15 K, 1 atm | 373.15 K | 473.15 K | 298.15 K, 0.1 bar | 298.15 K, 10 bar | 298.15 K, 100 bar |
|---|---|---|---|---|---|---|---|
| H2 - N2 | 6.672 | 7.777 | 11.52 | 17.45 | 78.80 | 0.7880 | 0.0788 |
| H2 - air | 6.501 | 7.578 | 11.22 | 17.00 | 76.78 | 0.7678 | 0.0768 |
| H2 - CH4 | 6.044 | 7.045 | 10.43 | 15.81 | 71.38 | 0.7138 | 0.0714 |
| water - air | 2.148 | 2.504 | 3.708 | 5.618 | 25.37 | 0.2537 | 0.0254 |
| CH4 - air | 1.798 | 2.096 | 3.104 | 4.703 | 21.24 | 0.2124 | 0.0212 |
| O2 - N2 | 1.766 | 2.058 | 3.048 | 4.619 | 20.86 | 0.2086 | 0.0209 |
| CO - N2 | 1.765 | 2.057 | 3.047 | 4.617 | 20.85 | 0.2085 | 0.0209 |
| CO2 - N2 | 1.391 | 1.622 | 2.401 | 3.638 | 16.43 | 0.1643 | 0.0164 |
| CO2 - air | 1.350 | 1.574 | 2.331 | 3.531 | 15.95 | 0.1595 | 0.0160 |
| acetone - air | 0.907 | 1.058 | 1.566 | 2.373 | 10.72 | 0.1072 | 0.0107 |
| toluene - air | 0.691 | 0.806 | 1.193 | 1.807 | 8.162 | 0.0816 | 0.0082 |

Read from it: all eleven pairs lie between 0.8 and 7.8 (a factor 9.7 from toluene to hydrogen); 473/273 K gives 2.615 = (473.15/273.15)^1.75
for every pair; D P is constant to the last digit, so the 100 bar column is the formula and not a property (finding 4).
Only ten catalogue components carry a `diffusionVolume` (CH4 CO CO2 H2 N2 O2 acetone air toluene water).

**L. Liquids, Wilke-Chang.**  `choupoProps` on a copy of `tutorials/props/transport/headNumbers01_water_nitrogen_20C` with
`components ( water methanol ethanol acetone benzene toluene );` and `D_L_inf_<solute>_in_<solvent>` (script `liq.py`).  D0 in 1e-9 m2/s:

| solute in WATER | 5 degC | 25 degC | 50 degC | 80 degC | in ETHANOL at 25 degC |
|---|---|---|---|---|---|
| methanol | 0.977 | 1.768 | 3.128 | 5.274 | 1.763 |
| ethanol | 0.774 | 1.401 | 2.478 | 4.178 | (ethanol in methanol 2.625) |
| acetone | 0.692 | 1.253 | 2.216 | 3.736 | 1.249 |
| benzene | 0.608 | 1.099 | 1.945 | 3.279 | 1.096 |
| toluene | 0.535 | 0.968 | 1.713 | 2.887 | 0.966 |
| viscosity of water, mPa s | 1.502 | 0.890 | 0.545 | 0.353 | |

Read from it: every value lies within a factor 2 of 1e-9 at 25 degC; D0 mu / T is ONE number for a pair at all four temperatures
(methanol in water: 1.768e-9 x 8.899e-4 / 298.15 = 5.277e-15 and 5.274e-9 x 3.534e-4 / 353.15 = 5.278e-15 N/K), so the factor 5.4 from 5
to 80 degC is the viscosity of water (4.25) times T (1.27); the solute enters by its volume alone (methanol to toluene 1.83).
Refusals, each by name and each teaching something: water as the SOLUTE ("The method should not be used when water is the solute",
with the page of the handbook); CO2 in water (no liquid density at its normal boiling point 194.65 K, below the triple point).
O2 in water at 20 degC is priced: 2.008e-9 (shipped `packingAnchor01_mellapak250Y_valenz`, op `water_293K`).

**Held to (every measured value the tree holds).**

| quantity | measured | source as the tree cites it | engine estimate | deviation |
|---|---|---|---|---|
| methanol in water, 288 K | 1.26e-9 | Poling, Prausnitz and O'Connell 5th ed., Table 11-5, p. 11.31 (`liquidDiffusivity01.../constant/experiments/methanolInWater288.dat`) | 1.333e-9 (my run at 288 K) | +5.8 % |
| methanol in water, 313.13 K | 2.10e-9 | Lee and Li, through the same handbook p. 11.38 (golden `leeLi313`) | 2.534e-9 (golden `wc313`) | +20.7 % |
| water in methanol, 313.13 K | 2.67e-9 | same | 6.973e-9 (golden `wc313`; outside the method's scope, declared in the case) | +161 % |
| ethanol in water, 20 degC | none in the tree | | 1.224e-9 (`headNumbers01`) | not held |
| six D0 of acetone / benzene / CCl4, 25 degC | 1.42 to 4.15e-9 | inputs of `liquidDiffusivity02_kooijmanTaylor_ternary` (the paper's values) | declared, not estimated | |
| ternary Fick matrix, 4 compositions | D11 1.60 to 2.30, D12 -0.40 to +0.01, D21 -0.15 to +0.18, D22 1.81 to 3.00 (1e-9) | Cullinan and Toor 1965 through the paper's Table I | golden `t1`..`t4` | mean 7.6 % of D_ii (the case's acceptance) |
| Na+, Cl-, a dye, 25 degC | 1.33, 2.03, 0.36e-9 | species records / the paper's footnote (`polarisation01`) | declared | |
| any gas pair | NONE | | table G | not held |

Gas values the builder must READ before typing (Marrero and Mason 1972, J. Phys. Chem. Ref. Data 1, 3-118, doi 10.1063/1.3253094,
checked on api.crossref.org today).  From my memory of textbook tables that quote it, NOT verified and not to be copied from here:
water-air near 0.26, CO2-N2 near 0.165, H2-N2 near 0.78, toluene-air near 0.086 cm2/s at about 298 K; against table G these would be
-4, -2, 0 and -6 %.  If the reading confirms them the section says "within about 5 %"; until then it says nothing.

**K. Film coefficients and the exponent of D.**  `choupoProps`, op `packingCorrelation` on a copy of `packingAnchor01_mellapak250Y_valenz`
(Mellapak-250Y record, `model RochaBravoFair`, water and nitrogen at 293.15 K, 1 atm, L = 20 m/h, uG = 1 m/s), with the two
diffusivities DECLARED (`liquidDiffusivity { value }`, `gasDiffusivity { value }`) at three values each (script `pk.py`):

| D_L, m2/s | k_L, m/s | delta_L = D_L/k_L | D_G, m2/s | k_G, m/s | delta_G = D_G/k_G |
|---|---|---|---|---|---|
| 1e-9 | 1.2319e-4 | 8.1 um | 1e-5 | 0.015897 | 0.63 mm |
| 2e-9 | 1.7421e-4 | 11.5 um | 2e-5 | 0.025293 | 0.79 mm |
| 4e-9 | 2.4638e-4 | 16.2 um | 4e-5 | 0.040243 | 0.99 mm |

Exponents (page arithmetic, log of two ratios): k_L 1.7421/1.2319 = 1.4142 = 2^0.500; k_G 0.025293/0.015897 = 1.5911 = 2^0.670.
Third witness, shipped log of `tutorials/props/membrane/polarisation01_geraldes_afonso_table1` (stirred cell, Sh = 0.23 Re^0.567 Sc^0.33):
k of the dye 1.4804e-5, Na+ 3.5534e-5, Cl- 4.7172e-5 m/s for D 0.36, 1.33, 2.03e-9; ln(4.7172/1.4804)/ln(2.03/0.36) = 0.670;
delta = D/k = 24.3, 37.4 and 43.0 um in ONE cell at ONE stirring speed.
Second route for the liquid film: penetration with one contact time, k_L = 2 sqrt(D/(pi t)); from the middle row t = 4 D/(pi k_L^2) =
4 x 2e-9/(pi x 3.035e-8) = 0.084 s, and the depth sqrt(pi D t) = 23 um is twice the 11.5 um of the film picture, as it must be.

**Hand arithmetic on rows G and L (D 2.504e-5 water-air, 1.401e-9 ethanol in water, 25 degC).**

| | distance sqrt(D t) in 1 s | in 1 h | time L^2/D for 1 mm | for 1 m |
|---|---|---|---|---|
| gas | 5.0 mm | 0.30 m | 0.040 s | 11 h |
| liquid | 37 um | 2.2 mm | 12 min | 23 years |
| pores of a pellet (0.13 of the fluid's D: eps 0.4, tau 3, declared; see `thiele`) | 1.8 mm / 13 um | | | |

## Sections (each one idea, one example from the tables, one figure that the text reads)

1. **How far in a second.**  Image: a crowd leaving a stadium; a molecule takes a step, forgets its direction, takes another.  The
   distance grows with the square root of time, so ten times farther costs a hundred times longer.  Example: the hand table.  Figure 1:
   distance against time on log axes, 1 ms to 1 year, three lines (gas, liquid, pore), horizontal marks at 10 um, 1 mm, 1 m; read where
   each line crosses 1 mm (0.04 s, 12 min); what it does not show: any flow.  Control 1: a time slider that moves a marker on the three
   lines (page arithmetic sqrt(D t) on recorded D, stated).  Links: `local-balance` (Fick's law), `thiele` (the pore row).
2. **Why 1e-5 in a gas.**  A molecule flies some 0.1 um at several hundred m/s between collisions; D is about one third of speed times
   free path.  Lighter is faster (H2), larger is hit more often (toluene), hot is faster and thinner (T^1.75), pressure only
   shortens the path (1/P).  Example: table G, row water-air; 0 to 200 degC multiplies D by 2.6.  Figure 2: D against T for the eleven
   pairs at 1 atm, log scale: eleven parallel lines inside one decade.  Formula as implemented (Fuller, `Fuller.cpp:37-47`).
3. **Pressure changes D and not the flux.**  c = P/(R T) rises as D falls, so c D is the same at 0.1 bar and at 10 bar:
   water-air at 298.15 K, c D = 40.87 x 2.504e-5 = 1.02e-3 mol/(m s) at 1 atm and 4.034 x 2.537e-4 = 1.02e-3 at 0.1 bar.  A vacuum
   does not make a gas film carry more moles.  Figure 3: bars of D and of c D at four pressures.  Used again in the chapter of
   the other note (link forward to `condensing-through-air`).  Limit: at 100 bar the engine still returns the 1/P number.
4. **Why 1e-9 in a liquid.**  A solute in a liquid has no free path; it is a sphere dragged through a viscous fluid
   (Stokes-Einstein: D = kB T/(6 pi mu r)); Wilke-Chang keeps D mu / T constant and puts the solute's volume and the solvent's molar mass
   and association in the constant (`WilkeChang.cpp:58-59`).  Example: table L, D0 mu/T = 5.277e-15 at 25 degC and 5.278e-15 at 80 degC;
   honey against water as the image.  Figure 4: D0 against 1/mu for the five solutes in water (four temperatures each): five straight
   lines through the origin.  The two refusals are told as the method's own limits.
5. **Estimate against measurement.**  The table "held to": +6 % and +21 % for methanol in water, +161 % where the method's author
   says not to use it; the gas column as read by the builder.  One sentence on how D is MEASURED (a diaphragm cell or Taylor
   dispersion for liquids, a two-bulb or a Stefan tube for gases), from the handbook already cited by the case; no figure of
   apparatus invented.  Figure 5: parity plot, estimate against measured, log-log, with the 20 % band; the point outside is named.
   What it does not show: accuracy for dissolved gases (none in the tree).
6. **A mixture has more than one D.**  Methanol in water and water in methanol are different numbers; between them the engine
   interpolates by a named rule: at x_methanol 0.946 and 328.62 K, 3.479e-9 and 8.777e-9 at the ends, 8.348e-9 (Vignes), 8.490
   (Caldwell-Babb), 8.348 (Leffler-Cullinan), 8.420 (Anderson-Babb): four rules within 1.7 % (golden rows of `liquidDiffusivity01`).
   In three components the flux of one species also answers to the gradient of another: Cullinan and Toor's measured D12 = -0.40e-9
   beside D11 = 2.30e-9, engine -0.537 and 2.377 (golden `t4`).  Figure 6: D across the methanol-water composition by the four rules
   (recorder: 11 compositions x 4 `thermo` variants).  Link: `equilibrium-or-rate-based`.
7. **How thin is the layer a flow leaves?**  k has the unit of a speed; D/k is a length.  Table K: 11.5 um on the liquid side of a
   structured packing, 0.79 mm on the gas side; with the distances of section 1 a molecule crosses each in 0.03 to 0.07 s
   (delta^2/D: 0.066 s liquid, 0.031 s gas).  That is why an absorber works although diffusion is slow.  The stirred cell: three
   solutes, three thicknesses (24, 37, 43 um) at one stirring speed: the film is a way of writing k, not a layer one could
   photograph.  Figure 7: a scale bar from 1 um to 1 cm with the six thicknesses placed on it.  Links: `local-balance` (the definition),
   `one-flux-many-units` (what the two films do together), `packing-correlations` (the laws), `orders-of-magnitude`.
8. **Three pictures, one exponent each.**  Stagnant film: k = D/delta, exponent 1.  Penetration (fresh liquid meets the gas for a
   time t and is replaced): k = 2 sqrt(D/(pi t)), exponent 1/2.  Boundary layer on a solid wall: Sh ~ Re^a Sc^(1/3), exponent 2/3.
   The engine's laws show their picture: k_L of the packing 0.500, k_G 0.670, the stirred cell 0.670.  Example: a k_L measured with
   oxygen (D 2.008e-9 at 20 degC) used for toluene (0.846e-9: table L by T/mu to 20 degC): the three pictures give 0.42, 0.65 and 0.56 of the
   oxygen value.  Figure 8: log k against log D with the three engine series and the three slopes drawn.  Control 2: selector of the
   picture, which redraws the predicted line through the first recorded point.  Link: `dimensionless-groups` (Sh, Sc, j-factors),
   `correlation-simplicity` (why a power).
9. **Where the solute is carried to a wall.**  One paragraph and one number: when the fluid itself moves to the wall (a membrane, a
   condensing vapor), the film equation gains a convective term and the profile becomes an exponential; row 1 of `polarisation01`:
   J_v/k = 0.667 for the dye, wall 6.016 against bulk 4.000 mol/m3.  No derivation: `membrane-separation` ("Concentration
   polarization"), `uf-virtual-lab`, `one-flux-many-units` ("Diffusion through a stagnant component"), and forward to
   `condensing-through-air`, where the same exponential holds air against a cold tube.

Limits (stated on the page): binary and dilute except section 6; D of a gas pair independent of composition; no turbulence model,
the "film" is defined by k; nothing about solids proper (polymers, crystals); gas estimates not held to data inside the tree.

## Problems (with solutions from the tables) and quiz

P1. A 2 mm drop of dye in still water: time for diffusion to spread it over 1 cm (L^2/D with D 1e-9: 28 h).  P2. Water vapor
through 5 mm of still air and through 5 mm of still hydrogen at 25 degC: ratio of the times (D 2.504e-5 against a recorded water-H2
row; the recorder adds the pair if both carry a diffusion volume, else H2-air 7.578e-5 is used with the substitution stated).
P3. D0 of acetone in water at 40 degC from the 25 degC row and two viscosities (T/mu rule; check against a recorded row at 313.15 K).
P4. From k_L = 1.74e-4 m/s measured with a solute of D 2e-9: film thickness, contact time, and k_L for a solute of D 0.5e-9
under each picture (0.44, 0.87, 0.69e-4).

Quiz of seven (right answer; the tempting wrong one):
1. Twice the distance takes four times as long (tempting: twice, from thinking of a velocity).
2. At ten times the pressure a gas film of fixed thickness carries the same moles (tempting: ten times less, from D alone).
3. Heating water from 5 to 80 degC raises D mostly because the viscosity falls (tempting: because molecules move faster, the T factor is only 1.27).
4. In one stirred cell the film of a slow solute is thinner than that of a fast one (tempting: one flow, one film).
5. An exponent 0.5 of D in a k_L law says the liquid surface is renewed (tempting: turbulence).
6. Wilke-Chang with water as the solute is refused, not inaccurate by 20 % (tempting: "about 15 % like the rest"; the tree's own point is 161 %).
7. A gas diffuses 1e4 times faster than a liquid, yet gas-film and liquid-film k differ by 145 (0.0253 against 1.74e-4), because the
   gas film is about 70 times thicker (tempting: the gas side never matters).

## Recorder

`bin/curate/c1062_diffusion_rows.py`, `--check`, registered in `generated_artefacts.py`; writes `gui/src/ui/methods/diffusionFilmsRuns.json`.
Runs (each a temporary case written from a shipped one, as my scripts did): 11 gas pairs x 7 states in 11 processes (0.2 s each);
liquids 1 process, 24 points, plus 313.15 K and 293.15 K rows; mixture rule sweep 44 points on `liquidDiffusivity01`'s variants;
`packingCorrelation` 3 x 2 values, plus the same on `RaschigSuperRing-metal-No0.3` with `model BilletSchultes` (not run by me:
the recorder must print its exponents and the chapter says what it finds, I expect 0.5 and 2/3); the goldens read from the
shipped `expected` files, never typed.  Total under one minute.  The recorder FAILS if a refusal quoted by the page (water as
solute, CO2 in water) starts to return a number.

## Theory Guide (rule 3) and the other three

`sec:diffusion-and-films` in `docs/theoryGuide.tex`: Fuller as implemented (`src/thermo/transport/Fuller.cpp:37-47`: M_AB the
harmonic form in g/mol, P in bar, 1.43e-7 T^1.75), Wilke-Chang (`WilkeChang.cpp:58-59`, V_A at the normal boiling point from the
package, the two refusals), the property key (`src/propertyOps/PropertyEvaluator.cpp:314-315`, components 0 and 1), delta = D/k and the
three exponents with the laws that carry them (pointing to `sec:packing-rbf`, `sec:polarisation-multiionic`), validity, sources.
It points to the existing `sec:liquid-diffusivity-declared` and `sec:liquid-diffusivity-multicomponent` and repeats neither.
Block Theory link in `gui/src/case/modelDocs.ts` is not needed (no new block); Tutorials catalogue line, `docs/ai` line, capability
index, EduTools Guide section, PDFs rebuilt.  The intro of the node `mass-transfer` in `curriculumTree.ts` is rewritten to one
sentence and gains `seeAlso`: `one-flux-many-units`, `transfer-unit`, `packing-correlations`, `thiele`, `membrane-separation`.

References (verified today on api.crossref.org unless marked): Fuller, Schettler and Giddings 1966 (already in
`lessonReferences.json`); Wilke and Chang 1955, AIChE J. 1, 264-270, doi 10.1002/aic.690010222; Marrero and Mason 1972 (above);
Lewis and Whitman 1924, Ind. Eng. Chem. 16, 1215-1220, doi 10.1021/ie50180a002 (the film); Danckwerts 1951, Ind. Eng. Chem. 43,
1460-1467, doi 10.1021/ie50498a055 (surface renewal); Chilton and Colburn 1934 (in the json).  Higbie 1935 (Trans. AIChE 31, 365)
was NOT found on crossref: cite it only through Danckwerts, or not at all.

## Risks

* The gas comparison rests on a reading the builder has yet to make; without it section 5 has liquids only.
* Section 6 is the hardest for a second-year reader; if the page grows past nine sections it is the one to cut to a paragraph.
* "Film thickness" invites a picture of a real layer; section 7 must end on the three thicknesses of one cell.
* The exponents 0.500 and 0.670 are the correlations' own forms, not measurements; the page says "the law assumes", never "shows".

## Engine findings (nothing fixed)

1. No Chapman-Enskog (or any second) gas-diffusivity model; one model per family, so no spread can be shown.
2. No measured gas diffusivity, and four measured liquid points, in the whole tree.
3. `diffusivity` prices components 0 and 1 of the package only (`PropertyEvaluator.cpp:314-315`); no key names a pair.
4. Fuller at 100 bar returns 2.537e-7 m2/s for water-air with the standing window sentence and no announcement for the state.
5. CO2 at infinite dilution in water is refused by the default (no liquid density at 194.65 K): the commonest absorber solute has
   no default liquid diffusivity.  The refusal is correct; an entry or a second method is missing.
6. `WilkeChang.H` says "ethanol in water at 25 degC: ~1.5e-9"; the engine returns 1.401e-9 at 25 degC and 1.224e-9 at 20 degC.
7. `packingCorrelation` prints k_L in its log table with four decimals ("0.0001", "0.0002"); the value is readable only in the
   JSON.  A record that lacks a model's constants is reported as "DistillationColumn 'p3'" although the op is a props operation.

## 2026-12-24: what the build changed

* The gas estimates ARE held to data.  Marrero and Mason (1972) was read in the open reprint of NIST (Eqs. 4.3-1 and 4.3-2, p. 32; Fig. 4 and
  Tables 10 and 11, p. 34; Tables 12 and 13, p. 35).  Nine pairs: within 5.5 % at 25 degC, four of them inside the uncertainty of the
  recommended value; at 175 degC the pairs with CO2 and with water are 7 to 12 % low, because one exponent 1.75 stands for all gases (water
  in air follows T^2.072).  The groups are stated per pair; Fuller was fitted to measured gases, so this is no blind test and the page says so.
* The tree holds THREE measured binary liquid points, not four; the fourth is the ternary matrix.
* Distance in a porous solid: the note used D_eff = eps D/tau.  The distance follows from D/tau: the porosity lowers the flux and the
  hold-up alike and cancels.  Tortuosity 3 is declared.
* Four mixing rules draw three curves: Leffler and Cullinan equals Vignes here, because the viscosity of the mixture is log-linear.  One end
  of the curves (water in methanol) is the estimate that section 5 finds 161 % high, and section 6 says it.
* The wall of `polarisation01` is 6.0 mol/m3 and the plain exponential of the film gives 7.7: the engine adds the suction correction and the
  electric coupling.  Section 9 shows both numbers.
* Section 6 is one paragraph, one figure and its numbers.  Higbie is not named: no source on him was read.  Two controls: the time in
  section 1 and the picture in section 8.  Twenty runs, three seconds.  The table is `diffusionFilmsTable.json`.
* `waterAir` in that table holds the rows of water in air for the second note of this item.
* More engine findings: `liquidDiffusivity01` says "+156 %" for water in methanol where its own numbers give +161 %; a comment in
  `psychro02_air_water` gives a Lewis number of 0.82 where the golden has 0.907.
