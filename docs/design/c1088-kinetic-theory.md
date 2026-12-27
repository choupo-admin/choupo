# C1088 -- EduTools chapter `kinetic-theory`: the kinetic theory of gases, with recorded simulations

> **ARCHITECT'S RULING, 2026-12-27.**  Accepted with every S1 and S2 correction of
> `docs/reviews/2026-12-27-c1088-review.md`, which wins over the text below where they differ.
> A fifth origin, `simulation` ("a recorded simulation of a model gas, not the engine"), is ADDED to
> `originKinds.ts`: a reader who sees discs collide must not take them for the engine or for page arithmetic.
> The conductivity symbol is `k` and the Boltzmann constant `k_B`, as in the neighboring chapters.  Order of
> sections: the Knudsen number after the two surprises; the plane-and-space table where scheme 1 stands, with
> the rows for pressure and kinetic energy; the third is derived by six directions, and the free-path
> derivation is a note.  Nothing is called a prediction whose constants were fitted to the same property.

Design document (designer's slice, 2026-12-27).  One file; no code was changed.  Prototype scripts and their
outputs are outside the tree, in the session scratchpad (`c1088proto/`), and are described in section 9 so that a
builder can rewrite them.

Answer to the request: **no, the kinetic theory of gases is not a chapter today.**  What exists is one section of
`diffusion-and-films` and the engine models that descend from the theory (section 1).  This document designs the
chapter, with five moving schemes that replay recorded simulations.

---------------------------------------------------------------------------------------------------------------

## 1. What exists (verified in the worktree)

| what | where | note |
|---|---|---|
| Section 2 "Why 10^-5 in a gas" | `gui/src/ui/methods/diffusionFilmsLesson.ts:80-99` | prose on speed and free path; formula `D ~ v lambda/3` beside Fuller's law |
| `meanSpeed`, `freePath`, `R`, `KB` | `gui/src/ui/methods/diffusionFilmsFacts.ts:122-128` | page arithmetic |
| Recommended gas diffusivities, 9 pairs at 298.15 K and 448.15 K, with their uncertainty bands | `gui/src/ui/methods/diffusionFilmsTable.json` key `recommendedGas`; transcription in `bin/curate/c1062_diffusion_rows.py:60-75` | Marrero and Mason (1972), read by that chapter's designer on 2026-12-24; bands 1, 2, 3 and 10 % |
| Chapman-Enskog gas viscosity | `src/thermo/transport/ChapmanEnskog.{H,cpp}`; Theory Guide `eq:chapman-enskog` (`docs/theoryGuide.tex:26066`) | reads the record's `lennardJones {}` block |
| Collision integral Omega(2,2)* | `src/thermo/transport/NeufeldOmega.H:36-60` | Omega(1,1)* is NOT in the engine (`NeufeldOmega.H:50-56`): no Chapman-Enskog diffusivity |
| Chung viscosity | `ChungViscosity.*`; `eq:chung-viscosity` (`theoryGuide.tex:26139`) | non-polar form, Vc estimated, both announced |
| Eucken, modified Eucken | `Eucken.*`, `ModifiedEucken.*`; `eq:eucken`, `eq:modified-eucken` (`theoryGuide.tex:26388`, `26400`) | |
| Fuller | `Fuller.*`; `eq:fuller` (`theoryGuide.tex:26466`) | the only gas diffusivity of the engine |
| Wilke, Wassiljewa / Mason-Saxena | `GasMixingRules.*`; `eq:wilke-rule` (`theoryGuide.tex:27104`) | |
| Bench cases | `tutorials/props/transport/transport01_gas_bench`, `transport02_chapman_enskog` | transport02 carries 7 case-local records with `lennardJones {}` (N2 O2 CO2 water CH4 Ar H2), Svehla 1962 Table I(a) |
| Svehla's table, transcribed | `bin/curate/svehla1962/svehla1962_tableIa.tsv` | rows for He, Ne, Kr, Xe and air exist and are used by no case |
| Animation pieces | `gui/src/ui/methods/glassBedTime.tsx:15-79` (`advanceCursor`, `playAllowed`, `useClock`, `TimeBar`) | play, pause, reduced motion |

**Measured gas values in the repository.**  For diffusivity: the Marrero-Mason recommended values above.  For
viscosity and thermal conductivity: **none**.  `transport01_gas_bench/system/propsDict` says so in its header
("Choupo's catalogue carries no measured gas viscosity, thermal conductivity or diffusivity"), and
`transport02` compares only with Svehla's computed Table III.  Svehla's sigma and eps/k are themselves fits to
viscosities measured before 1962, so agreement with his table proves the arithmetic and nothing about a gas.
Section 6 brings one measured primary, read for this design.

---------------------------------------------------------------------------------------------------------------

## 2. Scope, and what is left out

The chapter answers one question for an undergraduate with no statistics: *why does a gas have the viscosity,
conductivity and diffusivity it has, and how far can these be predicted from the size and mass of its molecules?*

In scope: pressure and temperature from impacts; the spread of speeds; collision diameter, free path, collision
frequency, Knudsen number; one picture for the three fluxes; the pressure and temperature dependence of the three
coefficients; what the simple picture gets wrong; Chapman-Enskog with a Lennard-Jones potential; Eucken and the
modified Eucken; estimates without sigma and eps/k (Chung, Fuller); a mixture (Wilke); the limits; a prediction
held to measured viscosities.

Left out, each named on the page in its "limits" block: the derivation of the Boltzmann equation and of the
Chapman-Enskog expansion (only its result and its meaning); dense-gas theory (Enskog) beyond one sentence and one
number; thermal diffusion; quantum collision integrals; rarefied flow beyond the Knudsen number and its three
regimes (slip coefficients, transition formulas); polar potentials (Stockmayer); liquids (they have their home in
`diffusion-and-films` and the liquid transport sections); reaction rates from collision theory.

---------------------------------------------------------------------------------------------------------------

## 3. Decisions

**D1. Place.**  Tool id `kinetic-theory`, label "Kinetic theory of gases", blurb "Why a gas has the viscosity,
conductivity and diffusivity it has."  It is a direct child of family `transport` ("3. Transport phenomena",
`curriculumTree.ts:296`), second, right after `local-balance`: that chapter states the three flux laws, this one
says where the three coefficients of a gas come from.  Discipline "Heat transfer & energy" (the family's accent),
`kind: "construction"`, `level: "core"`, origins `["engine", "page", "reference", "assumption", "simulation"]`
(if `"simulation"` is not an accepted origin, the builder adds it with one line in the legend: "a recorded
simulation of hard discs or spheres, not the engine").

`seeAlso` entries to add (each with a `why`): node `mass-transfer` (`curriculumTree.ts:352`), node
`momentum-transport` (`:323`), node `property-estimation` (`:877`), node `modelling` (next to
`orders-of-magnitude`).

**D2. Links both ways (concrete).**

| from | to | text of the link |
|---|---|---|
| `diffusion-and-films` section 2 | `kinetic-theory` section 5 | "Where a third of the speed times the free path comes from, and what the third is worth." |
| `kinetic-theory` section 8 | `diffusion-and-films` section 2 | "Twelve pairs by Fuller's correlation against recommended values." |
| `local-balance` (three flux laws; `localBalanceLesson.ts:96` already names the free path) | `kinetic-theory` section 5 | "The three coefficients of a gas from one picture." |
| `kinetic-theory` section 4 | `thiele` (`thieleLesson.ts:95-96`, Knudsen diffusion in pores) | "A pore narrower than the free path." |
| `kinetic-theory` section 4 | `vacuum-system` | "A column head at 0.10 bar: the free path is still a thousand times smaller than any pipe." |
| `vacuum-system` (leak section) | `kinetic-theory` section 4 | "When the gas stops behaving as a fluid." |
| `kinetic-theory` section 7 | `dimensionless-groups` | "Prandtl and Schmidt numbers of a gas are near 1 for a reason." |
| `dimensionless-groups` (Prandtl) | `kinetic-theory` section 7 | "Why 2/3 for a monatomic gas." |
| `kinetic-theory` section 6 | `velocity-profile`, `film-coefficient` | "What the viscosity does in a tube"; "Why a gas film is a poor conductor." |
| `kinetic-theory` section 9 | `property-origins` | "Measured, correlated, estimated: which of the three each number of this chapter is." |

**D3. One home per equation.**  `kinetic-theory` becomes the home of the mean speed, the free path, the collision
frequency and `D ~ v lambda / 3`.  `diffusion-and-films` section 2 keeps its figure, its prose and Fuller's law (its
home), and keeps `D ~ v lambda/3` only as a *restated* row of the duplicate ledger, with the reason "its example
substitutes into it", plus the link of D2.  The arithmetic moves with the equation: `meanSpeed`, `R`, `KB` are
defined in `kineticTheoryFacts.ts` and imported by `diffusionFilmsFacts.ts`, so that one molar mass gives one mean
speed on both pages (`check_one_number`).  No number of `diffusion-and-films` moves.

**D4. Discs in a plane for the pictures, spheres in a box for the speeds; the 3D projection is rejected for the
pictures.**  Measured reasons:

* A projected 3D gas shows collisions between dots that do not touch on the screen and dots that cross without
  colliding.  A beginner reads that as an error of the drawing.
* In standard-library Python a box of 200 spheres with walls is dominated by its walls: at packing fraction 0.01
  the measured free path was 10.81 +/- 0.03 d against 11.49 d from the bulk formula (-6 %), because the centers
  live in a volume 15 % smaller than the box.  A bulk measurement needs periodic images in three directions (27
  per pair) or cell lists.  The disc box with 150 discs gave the free path within 0.7 % (section 9).
* Speeds are different: specular walls do not change a speed, so the distribution of speeds of the 200 spheres is
  exact whatever the box.  Scheme 2 (the histogram) is therefore recorded from **spheres** and compared with the
  Maxwell curve of the text, and the page draws no positions for it.

How the page stays honest without confusing: every moving scheme carries one fixed caption line, "Model: hard
discs moving in a plane.  Not the engine."  Section 2 of the chapter has one small table, "What changes between a
plane and space", with three rows (mean speed, free path, the number in front of the three coefficients) and the
sentence "The reasoning is the same; the numbers in front change.  Every formula of this chapter is the one for
space; each scheme is checked against the formula for discs, printed under it."  No other section mentions
dimensions.

| quantity | discs in a plane (schemes) | spheres in space (text, engine) |
|---|---|---|
| speed distribution | `f(v) = (m v / kT) exp(-m v^2 / 2kT)` | `f(v) = 4 pi (m / 2 pi kT)^{3/2} v^2 exp(-m v^2 / 2kT)` |
| mean speed | `sqrt(pi kT / 2m)` | `sqrt(8 kT / pi m)` |
| free path, dilute | `1 / (2 sqrt2 n d)` | `1 / (sqrt2 pi n d^2)` |
| flux onto a wall | `n v / pi` per length | `n v / 4` per area |
| elementary coefficient | `(1/2) v lambda` | `(1/3) v lambda` |

**D5. No engine property is computed in TypeScript.**  Three kinds of number, each marked on the page by the
existing origin badges:

* *engine*: viscosities, conductivities, heat capacities, diffusivities, mixture values.  Recorded by
  `bin/curate/c1088_kinetic_rows.py` from `choupoProps` runs (section 8).
* *simulation*: every number under a moving scheme.  Recorded by `bin/curate/c1088_kinetic_discs.py`.
* *page*: the hand examples (mean speed, free path, Knudsen number, the elementary viscosity, the Chapman-Enskog
  formula substituted once by hand).  These are the examples a reader redoes with a calculator; each is asserted
  in the chapter's test against the recorded engine value where one exists (D6).

**D6. One quantity, one value.**  What the reader sees twice, and its one home:

| quantity | seen in | home |
|---|---|---|
| viscosity of N2 at 300 K by Chapman-Enskog | section 6 (hand substitution), section 7 table, section 9 table | engine row `mu.ChapmanEnskog.N2[300]`; the hand substitution prints its own result (1.770e-5) and the engine's (1.7697e-5) side by side and the text says "the same to four figures" |
| mean speed of N2 at 300 K | sections 2, 4, 5; `diffusion-and-films` | `meanSpeed` in `kineticTheoryFacts.ts`, M from the engine record via the table |
| free path of N2 at 300 K and 1 bar | sections 4, 5; problems | `freePathOf` in `kineticTheoryFacts.ts`, with sigma from the table's `records` |
| measured viscosities at 25 C | section 9, quiz | table key `measured.viscosity25C` |
| disc free path, pressure, viscosity | captions of schemes 1, 3, 4; section 5 | table key `simulation.checks` |

The free path computed with Svehla's sigma (64.6 nm for N2) differs from the 3 D / v of
`diffusion-and-films` (a number of the same order obtained backwards from a diffusivity).  The page says in one
sentence that a free path depends on the diameter chosen, and `diffusion-and-films` keeps its own, labeled "from
D"; the two are different quantities with different names ("free path from the collision diameter", "free path
that the diffusivity implies").

**D7. Temperature controls replay the same recording.**  Hard discs have no energy scale: at temperature T the
same trajectories are traversed sqrt(T/T0) times faster and every impulse is sqrt(T/T0) times larger.  That is a
property of the model, not an approximation, and the recorder proves it on every run (the same seed at kT = 1 and
kT = 2 must give the same sequence of collision partners, with times divided by sqrt 2 to 1e-9).  The JSON
carries the statement (`"temperatureScaling": "exact: time ~ T^-1/2, impulse ~ T^1/2"`), the page reads it, and the
caption says "a gas of hard discs at another temperature is the same film at another speed; real molecules attract
each other, which section 6 adds."  Density and mass controls are separate recordings.

---------------------------------------------------------------------------------------------------------------

## 4. Sections (handbook order; ten)

Opening (two sentences, statement form): "A gas is mostly empty space crossed by molecules at the speed of a rifle
bullet.  Its pressure, its viscosity, its conductivity and its diffusivity are four ways of counting what those
molecules carry."

Symbols are glossed in each section's `where` list; the list below gives them once.
`P` pressure (Pa); `T` absolute temperature (K); `n` molecules per volume (1/m3); `m` mass of one molecule (kg);
`M` molar mass (kg/mol in formulas, g/mol in tables); `k` Boltzmann constant, 1.380649e-23 J/K; `R` gas constant;
`v` mean speed (m/s); `d` collision diameter (m); `lambda` mean free path (m); `z` collisions of one molecule per
second (1/s); `Kn` Knudsen number; `mu` viscosity (Pa s); `kappa` thermal conductivity (W/(m K)) -- the page uses
the engine's printed symbol; `D` diffusivity (m2/s); `c_v`, `c_p` molar heat capacities (J/(mol K)); `sigma`
Lennard-Jones diameter (m, tables in angstrom); `epsilon/k` well depth (K); `T* = kT/epsilon`; `Omega` collision
integral (dimensionless).

### S1. Pressure is impacts, temperature is kinetic energy  [scheme 1]

Equations: `P = (1/3) n m <v^2>`; with `P = n k T`: `(1/2) m <v^2> = (3/2) k T`; impacts on a wall per area and
time `n v / 4`.
Derivation in three steps (one molecule bouncing between two walls; N molecules; one third for each direction).
Hand example (page): N2 at 300 K and 1 bar.  `n = P/kT = 1e5 / (1.380649e-23 x 300) = 2.414e25 1/m3`;
`v = sqrt(8 R T / pi M) = sqrt(8 x 8.3145 x 300 / (pi x 0.0280134)) = 476.2 m/s`; impacts `n v / 4 = 2.87e27` per
m2 and second, on every square millimeter 2.9e21 per second.  That is why a pressure gauge reads a steady value:
the scheme shows the same thing with 100 discs, where the reading still flickers.

### S2. Molecules do not share one speed  [scheme 2]

Equations: Maxwell distribution; `v_mp = sqrt(2RT/M)`, `v = sqrt(8RT/pi M)`, `v_rms = sqrt(3RT/M)`, in the ratio
1 : 1.128 : 1.225.
Content: no statistics assumed.  The scheme starts 200 spheres with the *same* speed and lets them collide; after
about four collisions each the histogram is the Maxwell curve and stays there.  The distribution is what
collisions make and keep, whatever the start.  Heavy and light at one temperature: same mean kinetic energy,
speeds as `1/sqrt(M)`.  Table (page arithmetic from the records' M, 300 K): H2 1775, He 1260, CH4 629, N2 476,
Ar 399, CO2 380 m/s.  Hot and cold: `sqrt(T)`; from 300 K to 1200 K the speed doubles.
The small table "plane and space" of D4 is here.

### S3. The collision diameter and the free path  [scheme 3]

Equations: `lambda = 1 / (sqrt2 pi d^2 n) = k T / (sqrt2 pi d^2 P)`; `z = v / lambda`.
Derivation: a molecule sweeps a tube of radius d (not d/2: the centers meet at distance d); the sqrt2 is the
relative speed, since the targets move too (stated, with the one-line reason; not derived).
Hand example (page): N2, `d = sigma = 3.798e-10 m` (Svehla's fitted value; see S6 for what "diameter" means),
300 K, 1 bar: `lambda = 1 / (1.4142 x pi x (3.798e-10)^2 x 2.414e25) = 6.46e-8 m = 65 nm`, about 170 diameters;
`z = 476.2 / 6.46e-8 = 7.4e9` collisions per second.  Between two molecules the mean distance is
`n^{-1/3} = 3.5 nm`: three lengths, 0.38 nm, 3.5 nm and 65 nm, each about ten to twenty times the one before.
The scheme's pressure control shows `lambda ~ 1/P`.

### S4. The Knudsen number: when a gas stops being a fluid

Equation: `Kn = lambda / L`, L the smallest length of the channel.  Regimes (stated as conventional limits, with
"about"): below about 0.01 a continuum; between about 0.01 and 0.1 slip at the wall; above about 10 the molecules
meet the wall and not each other (free molecular flow, Knudsen diffusion).
Table (page arithmetic, N2, 300 K): 1 bar -> 65 nm; 0.10 bar -> 0.65 um; 1 mbar -> 65 um; 1e-3 mbar -> 65 mm.
Three examples: a 10 nm catalyst pore at 1 bar, `Kn = 6.5` (link to `thiele`); the 0.10 bar column head of
`vacuum-system` in a 25 mm line, `Kn = 2.6e-5` (still a fluid; link); a 50 mm line at 1e-3 mbar, `Kn = 1.3`.
Static figure: one logarithmic ruler of lengths with the three regimes as labeled bands (labels in words).

### S5. One picture, three fluxes  [scheme 4]

The picture: across any plane, molecules arrive from about one free path away on each side and carry what the gas
had there.  If the gas above is faster, hotter or of another kind, the two streams do not cancel.
Equations (elementary, for space):
`mu ~ (1/3) n m v lambda`, `kappa ~ (1/3) n v lambda (c_v / N_A)`, `D ~ (1/3) v lambda`.
Derivation, once, for momentum, in four steps (flux `n v / 4` each way; mean height of last collision `2 lambda/3`;
difference of carried momentum `m (du/dy) (4 lambda / 3)`; product).  Heat and identity by replacing "what is
carried".
Hand example (page): N2, 300 K, 1 bar.  `rho = n m = 1.123 kg/m3`;
`mu ~ (1/3) x 1.123 x 476.2 x 6.46e-8 = 1.15e-5 Pa s`; engine (Chapman-Enskog) 1.770e-5: the picture gives 65 %
of it.  `D ~ (1/3) x 476.2 x 6.46e-8 = 1.03e-5 m2/s` (self-diffusion; the engine has no self-diffusivity, see
section 11, so this number stands alone and is labeled "page, order of magnitude").

### S6. Two surprises about pressure and temperature

Substituting `lambda = 1/(sqrt2 pi d^2 n)`: `mu ~ (2 / 3 pi^{3/2}) sqrt(m k T) / d^2`.  The density has cancelled.
* Doubling the pressure doubles the carriers and halves the distance each carries from.  Viscosity and
  conductivity of a dilute gas do not depend on pressure (Maxwell's prediction; scheme 4 shows it with the density
  control).  Diffusivity keeps one `1/n`: `D ~ 1/P` (link to `diffusion-and-films` section 3, "pressure changes D
  and not the flux").
* Viscosity of a gas *rises* with temperature, as `sqrt(T)` for hard spheres, because faster molecules carry
  momentum faster.  A liquid does the opposite.  Engine rows: N2 from 300 K to 600 K, 1.770e-5 -> 2.832e-5 Pa s
  (x 1.60, more than sqrt2 = 1.41: S7 explains the rest); the liquid contrast is water from the existing
  `diffusionFilmsTable.json` `liquid.mu` (1.0011e-3 at 293.15 K, 3.5336e-4 at 353.15 K), read from that table and
  not copied.
* Measured, not only predicted: the viscosity of N2 at 25 C changes by 6.3e-4 of itself per kg/m3 (Berg and
  Moldover 2012, Table 1 column B), which from zero density to 1 bar (1.13 kg/m3) is 0.07 %.
Figure (static, engine rows): `mu(T)` of six gases from 250 K to 1000 K on logarithmic axes with the slope 1/2 drawn
as a labeled guide; `mu(P)` of N2 at 300 K as three points at 0.01, 1 and 100 bar on one horizontal line, the
100 bar point hollow with the label "the engine applies the dilute law here and says nothing; a real gas is
several per cent above" (engine gap G3).

### S7. What the simple picture misses, and Chapman-Enskog  [scheme 5]

Two things are wrong in S5.
1. *The number in front.*  Fast molecules cross the plane more often and come from farther.  Solved exactly for
   hard spheres (Chapman and Enskog, independently, 1916-17): `mu = (5/16) sqrt(pi m k T) / (pi d^2)`, which is
   `15 pi / 32 = 1.47` times the elementary value.  The discs of scheme 4 show the same kind of factor by
   measurement (section 9: 1.23 to 1.26 +/- 0.05 for discs).  For heat the miss is larger: the elementary picture
   gives a Prandtl number `c_p/c_v = 5/3` for a monatomic gas; the exact value is 2/3, a factor 2.5.
2. *Molecules are not hard.*  They attract at a distance and repel softly.  A slow pair is bent by the attraction
   and counts as a larger target; a fast pair only feels the core.  The Lennard-Jones potential
   `u(r) = 4 epsilon [ (sigma/r)^12 - (sigma/r)^6 ]` has two numbers: `sigma`, where it crosses zero, and
   `epsilon`, the depth of the well.  The collision integral `Omega(T*)` is the ratio of the effective target to
   `pi sigma^2`: about 1.6 at `T* = 1`, 1 near `T* = 3.4`, 0.7 at `T* = 30`.
Equation (the engine's, `eq:chapman-enskog`):
`mu = 2.6693e-6 sqrt(M T) / (sigma^2 Omega)` (Pa s; M in g/mol, sigma in angstrom), `Omega` by the fit of Neufeld,
Janzen and Aziz (1972).
Hand example (page, checked against the engine): N2, 300 K.  `T* = 300/71.4 = 4.202`;
`Omega = 1.16145/4.202^0.14874 + 0.52487 exp(-0.77320 x 4.202) + 2.16178 exp(-2.43787 x 4.202) = 0.9586`;
`mu = 2.6693e-6 x sqrt(28.0134 x 300) / (3.798^2 x 0.9586) = 1.770e-5 Pa s`.  Engine: 1.76965e-5.
Table (engine rows and page arithmetic), 300 K:

| gas | sigma, A | eps/k, K | T* | Omega | hard sphere, uPa s | Chapman-Enskog (engine), uPa s |
|---|---|---|---|---|---|---|
| He | 2.551 | 10.22 | 29.35 | 0.703 | 14.22 | 20.23 |
| H2 | 2.827 | 59.7 | 5.03 | 0.924 | 8.22 | 8.89 |
| N2 | 3.798 | 71.4 | 4.20 | 0.959 | 16.97 | 17.70 |
| Ar | 3.542 | 93.3 | 3.22 | 1.021 | 23.29 | 22.82 |
| CH4 | 3.758 | 148.6 | 2.02 | 1.172 | 13.11 | 11.19 |
| CO2 | 3.941 | 195.2 | 1.54 | 1.301 | 19.75 | 15.19 |

Reading: the exponent of temperature is no longer 1/2.  From the engine between 273 K and 323 K: He 0.65, H2 0.69,
N2 0.72, Ar 0.76, CH4 0.85, CO2 0.92; it grows with `eps/k`, because a deeper well loses more of its grip as the
gas heats.  Values used in the measurement literature for the same gases near 25 C: He 0.69, H2 0.69, N2 0.77,
Ar 0.85, CH4 0.88 (Berg and Moldover 2012, Table 1 column C, taken by them from their references).
What sigma and epsilon are: fitted to measured viscosities (Svehla 1962, least squares), not measured sizes.  A
pair fitted to viscosity is one of many that fit about as well: a larger sigma with a smaller epsilon gives nearly
the same curve over a limited range.  [general knowledge, to be checked in a primary before it is printed]

### S8. Heat and identity: Eucken, the modified Eucken, Fuller

* Monatomic gas, exact first approximation: `kappa = (15/4) (R/M) mu`.  Hand example: He, 300 K,
  `(15/4) x 8.3145 x 2.0231e-5 / 4.0026e-3 = 0.1576 W/(m K)`; engine 0.15762.  Helium conducts nine times better
  than argon (0.0178) with almost the same viscosity, because `R/M` is ten times larger.
* A molecule that rotates and vibrates carries more than its translation.  Eucken (1913):
  `kappa = (mu/M)(c_p + (5/4) R)`; modified Eucken (form of Svehla 1962, eq. 2):
  `kappa = (R mu / M) [15/4 + 1.32 (c_p/R - 5/2)]`.  The internal energy diffuses with the molecule, slower than
  translation is conducted; the two forms disagree on how much slower.
* Engine rows at 300 K, W/(m K), Eucken / modified Eucken: N2 0.02500 / 0.02669; CH4 0.03211 / 0.03543;
  CO2 0.01644 / 0.01826; H2 0.1731 / 0.1846; Ar 0.01781 / 0.01781.  The spread, up to 11 %, is the honest
  uncertainty of the method: **no measured conductivity is in the repository and none was read for this design**
  (section 6); the page says so in these words and shows no deviation for conductivity.
* Prandtl number from the same formulas (page arithmetic on engine `c_p`): monatomic `(5/2)/(15/4) = 2/3`; N2 with
  `c_p/R = 3.509`: Eucken 0.737, modified Eucken 0.690.  Link to `dimensionless-groups`.
* Diffusivity.  The engine has no Chapman-Enskog diffusivity (gap G1).  The chapter states the kinetic-theory
  form in words (`D ~ T^{3/2} / (P sigma_AB^2 Omega_D)`, with the reduced mass of the pair) *without a worked
  number*, then shows Fuller's correlation as its empirical descendant (`T^1.75`, diffusion volumes in place of
  sigma), with the nine pairs already held to Marrero and Mason in `diffusion-and-films` (read from that table:
  at 298.15 K the deviations run from +0.2 % for H2-N2 to -5.5 % for CO-N2 against bands of 1 to 10 %).

### S9. Without sigma and epsilon; a mixture; a prediction held to measurements

* Chung's correlation takes `sigma` and `eps/k` from the critical point (`T* = 1.2593 T/Tc`), so any record with
  Tc, Pc, omega has a gas viscosity.  The price is in the table below.
* Mixture (Wilke 1950): the viscosity of a mixture is not the mole-fraction mean.  Engine rows, 300 K, equimolar:
  H2 + N2: 1.693e-5 (pure 0.889e-5 and 1.770e-5; the mean would be 1.329e-5); He + Ar: 2.387e-5, *above both* pure
  values (2.023e-5, 2.282e-5).  The light molecule adds carriers without adding much to the target that the heavy
  one sees.  [Whether measured He-Ar mixtures show a maximum of this size is general knowledge, to be checked;
  the page states only what the rule gives until a primary is read.]
* **The prediction against measurement** (the chapter's anchor).  Viscosity at 25 C and zero density, uPa s:

| gas | measured (Berg and Moldover 2012) | standard uncertainty | Chapman-Enskog, Svehla's constants (engine, 298.15 K) | deviation | Chung (engine) | deviation |
|---|---|---|---|---|---|---|
| He | 19.8253 | 0.0002 (computed from first principles; their anchor) | 20.150 | +1.64 % | 16.153 | -18.5 % |
| H2 | 8.8997 | 0.0030 | 8.849 | -0.57 % | 8.053 | -9.5 % |
| CH4 | 11.0631 | 0.0035 | 11.128 | +0.59 % | 11.029 | -0.31 % |
| N2 | 17.7494 | 0.0048 | 17.618 | -0.74 % | 17.759 | +0.05 % |
| Ar | 22.5666 | 0.0060 | 22.712 | +0.64 % | 22.900 | +1.48 % |

  Reading, in the page's words: the measurements are known to 0.03 %; the theory with constants fitted before 1962
  is within 0.6 to 1.6 %, twenty to fifty times the measurement uncertainty; the deviation is the model's and the
  constants', not the data's.  Chung is as good for N2, CH4 and Ar and fails for the two lightest gases, where
  the critical point is governed by quantum effects (S10); the engine does not announce it (gap G4).
  The engine evaluates at 1 bar; the measured values are at zero density; the difference for N2 is 0.07 % (S6) and
  is named in the table's note.

### S10. Where it stops

A `limits` block of five entries, each with what happens and what the engine does:
dense gas (collisions of three, the molecule's own volume; viscosity then rises with pressure; engine: dilute law
applied silently, G3); polar molecules (water: Chapman-Enskog 1.076e-5 against Chung 0.808e-5 at 300 K in
`transport02`, a 33 % spread; the Lennard-Jones form has no dipole); quantum gases (H2, He: light molecules at low
`T`; classical collision integrals and corresponding states both drift); rarefied gas (`Kn` above about 0.01: the
coefficients stop being properties of the gas alone, S4); high temperature (dissociation, ionization, outside the
fits).  The last sentence of the chapter: "Kinetic theory predicts a gas viscosity to about 1 % from two numbers
per molecule; it predicts a conductivity to about 10 %; and a measured value, where one exists, is worth more than
either."

---------------------------------------------------------------------------------------------------------------

## 5. The moving schemes

Common rules (acceptance for each): a play/pause button and a time bar built on `useClock` and `TimeBar` of
`glassBedTime.tsx`; at most two controls; with reduced motion `playAllowed` is false and the scheme shows a
**still** chosen in the JSON (`"still": {"t": ...}`) with the trails of the last free flights drawn as thin lines
and the same numeric readouts at their final values; every distinction that matters is carried by shape or
pattern and a text label as well as color (marked disc: ring and the word "marked"; two kinds: filled and hollow;
fast and slow plate: arrows with their speed); the canvas is an SVG with a viewBox, laid out in one column at
390 px (scheme above, readouts below) and two columns at 1280 px; no caption addresses the reader; a loop restart
is announced by the time bar returning to zero, with the text "replay of a recording of N collisions".
Every scheme prints under it one line "Check of the simulation:" with the recorded check and its uncertainty.

Replay: the page holds, for each disc, its list of segments `(t, x, y, vx, vy)` and draws
`x + vx (t_now - t)`; between two events of a disc the motion is exactly a straight line, so the replay is the
simulation itself and not an interpolation of it (maximum error measured in the prototype: 0.06 d from the
quantization, section 9).  For periodic recordings the page takes x modulo the width.

### Scheme 1 -- impacts on a wall (S1)

* Sees: 100 discs in a square box; the right wall is a piston drawn with a spring gauge; every impact flashes a
  tick on the wall and adds its impulse; a strip chart under the box shows the pressure averaged over the time so
  far, noisy at first, settling on a line labeled "N k T / free area".
* Controls: temperature (three values, the same recording at another speed, D7); number of discs (50 or 100: two
  recordings).
* Proves: pressure is a count of impacts times what each carries; twice the discs, twice the pressure; hotter,
  more impacts and harder ones (`P ~ T`, one `sqrt(T)` from each).
* Recorded: segments of one loop (N = 100, packing fraction 0.03, 250 time units, 35 mean free times: 4399
  segments, 117 kB measured); the list of impacts on the right wall (time, impulse); the long-run pressure with its
  block uncertainty.
* Check: energy conserved (relative drift below 1e-12; measured 0 to 2e-14); force on a wall times the width
  that the centers can reach equals `N k T (1 + 2 phi g)` with `g = (1 - 7 phi/16)/(1 - phi)^2`; at phi = 0.03 the
  excluded-area correction is +6.3 %.  Measured in the prototype (150 discs, 60 000 collisions): ratio
  measured/theory 0.9995, 0.9997, 1.0002, 1.0019 at phi = 0.01, 0.02, 0.05, 0.10, each with a block standard error
  of 0.0005 to 0.002.  The caption prints the number: "ideal-gas value + 6.3 % because the discs take room".

### Scheme 2 -- the speeds settle on the Maxwell curve (S2)

* Sees: a histogram of speeds of 200 spheres (no positions drawn; the caption says "200 hard spheres in a box,
  counted, not drawn").  At the start one bar: all at the same speed.  A counter "collisions per molecule" runs
  0, 0.5, 1, 2, 4, 8; the bar spreads; the Maxwell curve is drawn as a line with the label "Maxwell, same
  temperature"; then the long-run average covers it.
* Controls: light / heavy (a second recording: 100 spheres of mass 1 and 100 of mass 10 in the same box, two
  histograms, hatched and plain, each on its own Maxwell curve; readout of the two mean kinetic energies, equal);
  temperature (speed axis rescaled, D7).
* Proves: the distribution is made by collisions and does not depend on the start; at one temperature every
  kind of molecule has the same mean kinetic energy, the heavy one moves slower by `sqrt` of the mass ratio.
* Recorded: histograms only (16 bins x 6 frames + the long average + the curve): under 5 kB.
* Check: mean speed against `sqrt(8kT/pi m)`: measured 1.5957 against 1.5958; largest difference between a bin of
  the long average and the Maxwell value: 0.5 % of the molecules; energy drift 1.5e-14.  (A chi-square is not
  quoted: successive samples are correlated and the test would be wrong.)  The equal-mass run was prototyped; the
  two-mass run was **not** (it needs masses in the collision rule; acceptance: the two mean kinetic energies equal
  within 2 standard errors).

### Scheme 3 -- one marked molecule and its free path (S3, S4)

* Sees: 60 discs, one marked with a ring and a trail of its last ten straight flights, each flight labeled with
  its length in diameters; a small histogram of all flight lengths growing beside it, with the exponential line and
  the mean marked.
* Controls: pressure (three recordings at packing fractions 0.01, 0.02, 0.05, labeled "low", "x 2", "x 5").
* Proves: flights are of all lengths around a mean; the mean halves when the density doubles; the mean is many
  diameters long even when the box looks crowded.
* Recorded: three loops (measured for phi = 0.01, N = 60, 600 time units: 2569 segments, 68 kB); the flight
  lengths of the long run as a 20-bin histogram; mean and standard error.
* Check: measured mean free path against `1 / (2 sqrt2 n d g)`, 150 discs, 60 000 collisions each:
  27.52 +/- 0.09 against 27.34 (+0.7 %); 13.54 +/- 0.04 against 13.45 (+0.6 %); 5.107 +/- 0.016 against 5.124
  (-0.3 %); at phi = 0.10, 2.319 +/- 0.007 against 2.352 (-1.4 %).  Ratio of the first two: 2.033 for a density
  ratio of 2 (the 1.6 % is `g`).  Stated band on the page: "within 1 %".

### Scheme 4 -- two plates: the same crossings carry three things (S5, S6)

* Sees: a slab of discs between a lower and an upper plate, periodic left to right.  A dashed line marks the
  middle; every disc that crosses it leaves a short tick, up or down.  A switch chooses what is watched:
  **momentum** (the plates move in opposite directions, arrows on them; discs are drawn with a small arrow of their
  drift; a bar profile of mean velocity against height grows beside the slab), **heat** (plates still, upper hot,
  lower cold, labeled; bar profile of temperature), **identity** (plates still and equal; discs above the middle
  start hollow, below filled; bar profile of the hollow fraction, flattening in time).  The same counter in the
  three modes: "crossings up, crossings down, net carried".
* Second control: density, two recordings in momentum mode (phi = 0.05 and 0.025).  Readout: crossings per time
  (halved) and viscosity (unchanged within its uncertainty).
* Proves: one mechanism, three coefficients; and S6's surprise: half the carriers, twice the reach.
* Recorded: four loops of 120 discs for the pictures (each under 150 kB: about 100 time units); statistics from
  separate long runs of 200 discs: flux (bulk, from every disc's `vx vy` and every collision's transfer), bulk
  gradient (central six of ten bins, which leaves out the slip layers at the plates), coefficient with its
  standard error from eight blocks.
* Check, measured in the prototype (units m = d = kT = 1; plates at +/-1, thermal walls):

  | run | result | standard error | first-approximation value for discs at the bulk temperature | ratio |
  |---|---|---|---|---|
  | viscosity, phi = 0.05 | 0.297 | 0.013 | 0.313 | 0.95 +/- 0.04 |
  | viscosity, phi = 0.025 | 0.310 | 0.013 | 0.321 | 0.97 +/- 0.04 |
  | conductivity, phi = 0.05, plates at 1.3 and 0.7 | 1.15 | 0.12 | 1.146 | 1.00 +/- 0.10 |
  | self-diffusivity, phi = 0.05 | 4.22 | 0.40 | 4.54 (dilute); 4.19 with `g` | 0.93 +/- 0.09; 1.01 |

  The two viscosities agree within one standard error at a density ratio of 2: that is the claim the page makes.
  Momentum flux measured in the bulk and at the plate agree (0.00947 and 0.00951; 0.00626 and 0.00623).  The
  viscosity is 1.23 and 1.26 (+/- 0.05) times the elementary `(1/2) n m v lambda`, the "number in front" of S7.
  Both viscosities sit about 4 % under the theory value, one to two standard errors; with plates this fast the gas
  heats by 18 to 24 % in the middle and the shear is not small, so the builder runs plates at +/-0.5 and four
  seeds (section 9) and reports what is then found, without tuning.
  The disc constants (1.022, 1.029, 1.027 in front of the first approximations) are from memory of Gass (1971) and
  are **not verified**; the page therefore prints the two-density agreement and the measured factor over the
  elementary picture, and prints a theory value for discs only if the builder reads the primary.

### Scheme 5 -- one collision, slow and fast (S7)

* Sees: a fixed molecule with its Lennard-Jones well drawn as two labeled rings (`sigma`; the range where
  attraction is felt); a second molecule comes in on five parallel tracks; its path bends.
* Control: reduced temperature (`T* = 0.8`, 3, 30: three recordings).  At 0.8 the outer tracks curl in and the
  bundle leaves widely scattered; at 30 only the two inner tracks are deflected.
* Proves: why the effective target `Omega pi sigma^2` shrinks with temperature, in a picture.
* Recorded: 15 trajectories as polylines (classical two-body scattering in the 12-6 potential, integrated in the
  recorder with a fixed-step velocity-Verlet in reduced units; under 20 kB).  Still: all five tracks drawn whole.
* Check: energy and angular momentum of each trajectory conserved to 1e-6; the deflection of the head-on track is
  180 degrees.  **Not prototyped.**  Optional extension, only if it stays under a minute: `Omega(2,2)*` by
  quadrature of the deflection angle over impact parameter and energy at `T* = 1, 3, 10`, held to the engine's
  Neufeld fit (1.593 at `T* = 1`); this would be the one independent check of the engine's collision integral, and
  it is a request to the architect, not part of the acceptance.

---------------------------------------------------------------------------------------------------------------

## 6. Measured values: what is in hand

* **Viscosity.**  Berg, R. F. and Moldover, M. R. (2012), "Recommended Viscosities of 11 Dilute Gases at 25 C",
  J. Phys. Chem. Ref. Data 41, 043104, doi 10.1063/1.4765368.  **Read on 2026-12-27** in the copy NIST serves
  (srd.nist.gov/jpcrdreprint/1.4765368.pdf): abstract and Table 1 (page 043104-2).  235 viscosity ratios from 18
  instruments, anchored to the helium value computed from first principles; relative standard uncertainties
  2.7e-4 to 3.6e-4.  Values used: section 4, S9; also Ne 31.7088, Kr 25.3062, Xe 23.0183, C2H6 9.2305,
  C3H8 8.1399, SF6 15.2234 uPa s.  Column B (density derivative) and column C (temperature exponent) as quoted in
  S6 and S7.  A work of United States government employees; the values are facts cited with their primary.  This is
  a critical evaluation of measurements, not a commercial compilation.
* **Diffusivity.**  Marrero and Mason (1972), already in `diffusionFilmsTable.json`; the chapter reads that table
  and transcribes nothing again.
* **Thermal conductivity.**  Nothing in the repository; nothing read.  The page states it.  A builder who wants a
  measured column needs one primary per gas read in hand; until then S8 shows the two Eucken forms and their
  spread only.
* **Temperature dependence of viscosity.**  Only the exponents of Berg and Moldover's column C (which they took
  from their references).  No measured viscosity above 25 C is in hand; the curves of S6 are engine curves and are
  labeled "computed".

---------------------------------------------------------------------------------------------------------------

## 7. Engine numbers obtained for this design (runs of 2026-12-27)

`./choupoProps` on copies of `transport02_chapman_enskog` in the scratchpad, `CHOUPO_HOME` = the worktree.  The
shipped case as it is: exit 0, values equal to its golden.  A copy with helium added (the catalogue's `He.dat` as a
declared `variationOf He` plus Svehla's row `He 2.551 A, 10.22 K`) and `propertyPoint` operations
(`properties ( viscosity thermal_conductivity Cp_ig v_molar )`): 51 points, exit 0.  A second copy with
`model Chung;`.

Viscosity by Chapman-Enskog, uPa s (modified Eucken conductivity in mW/(m K) in brackets):

| gas | 300 K | 400 K | 600 K | 1000 K |
|---|---|---|---|---|
| N2 | 17.697 (26.69) | 21.626 (32.71) | 28.323 (44.00) | 39.488 (66.12) |
| O2 | 20.567 (27.34) | 25.549 (34.84) | 33.995 (48.98) | 47.688 (74.26) |
| CO2 | 15.185 (18.26) | 19.554 (25.89) | 27.042 (40.75) | 39.152 (67.17) |
| CH4 | 11.187 (35.43) | 14.138 (51.33) | 19.177 (87.14) | 27.280 (168.0) |
| Ar | 22.818 (17.81) | 28.178 (22.00) | 37.252 (29.08) | 52.095 (40.67) |
| H2 | 8.887 (184.6) | 10.800 (226.0) | 14.093 (297.3) | 19.636 (425.4) |
| He | 20.231 (157.6) | 24.382 (190.0) | 31.718 (247.1) | 44.180 (344.2) |

At 300 K the viscosity and the conductivity of every gas are **identical to all printed digits at 1e3, 1e5 and
1e7 Pa** (G3).  Mixtures at 300 K, equimolar: H2 + N2 16.934 uPa s, 84.26 mW/(m K); He + Ar 23.868, 60.23.
At 298.15 K: section 4, S9.  The heat-capacity laws of these records announce a soft window from 250 K, so the
chapter's temperature axis starts at 250 K.

Diffusivity: `propertyPoint` gives a binary diffusivity only by Fuller (the route `diffusion-and-films` used);
no self-diffusivity; no Chapman-Enskog diffusivity.

---------------------------------------------------------------------------------------------------------------

## 8. Recorded tables and the shipped case

### 8.1 A shipped case for the anchor (proposed): `tutorials/props/transport/transport03_dilute_gases_25C`

The page's central table (S9) should not live only in a recorder's scratch case.  Contents:
* `constant/components/`: case-local records for He, H2, CH4, N2, Ar, Ne, Kr, Xe, each a declared `variationOf`
  with its `lennardJones {}` block from `bin/curate/svehla1962/svehla1962_tableIa.tsv` (rows exist for all eight;
  four are already in `transport02`, copied unchanged), provenance as in `transport02`.
  Authoring follows the `choupo-record` skill.
* `system/propsDict`: one `transportBench` with `compare { T 298.15 K; P 1 bar; }`.  The bench already prints
  `mu_ChapmanEnskog_<gas>` and `mu_Chung_<gas>` for every component, so the golden rows are those sixteen keys
  plus the bench's own anchors.
* The measured values (Berg and Moldover, Table 1) as sample data in the case (rule: sample data lives in the
  case) with their standard uncertainties, and one `anchor` row per gas for the Chapman-Enskog value, tolerance
  declared at 2 % (observed 0.57 to 1.64 % for the five computed here; Ne, Kr, Xe to be computed by the builder
  and reported, whatever they are).  No case under `tutorials/props/transport` carries an `anchor` row today; the
  builder copies the form from an anchored case elsewhere.  If the bench cannot hold a per-component measured
  value, that is an engine request (G2), and the comparison is then made by the recorder from the bench's golden
  rows and the case's data file -- still not on the page.
* This would be the first measured anchor of the gas-viscosity family (BRAIN, "one anchor per model family").
  It is the architect's decision whether it enters the named validation subset.

### 8.2 `gui/src/ui/methods/kineticTheoryTable.json` (engine rows; under 40 kB)

Written by `bin/curate/c1088_kinetic_rows.py` (`--check` in `generated_artefacts.py`, group "build"; a few runs of
`choupoProps`, seconds).  Layout:

```
_comment
records      { <gas>: { M, sigma_A, epsOverK, Tc, Pc, omega, origin } }          gases: He H2 CH4 N2 O2 Ar CO2
T            [250, 300, 400, 500, 600, 800, 1000]
mu           { ChapmanEnskog: { <gas>: [...] }, Chung: { <gas>: [...] } }       Pa s, 1 bar
kappa        { Eucken: { <gas>: [...] }, modifiedEucken: { <gas>: [...] } }     W/(m K), on Chapman-Enskog mu
cpOverR      { <gas>: [...] }
pressure     { gas: "N2", T: 300, P: [1e3, 1e5, 1e7], mu: [...], kappa: [...] } the three equal values of S6
exponent     { <gas>: { ChapmanEnskog, Chung } }                                d ln mu / d ln T, 273.15-323.15 K
at25C        { <gas>: { ChapmanEnskog, Chung } }                                298.15 K, from transport03's golden
measured     { viscosity25C: { <gas>: { value, u, densityCoefficient, exponent } }, source }
mixture      { "H2-N2": { x: [0, .1, ... 1], mu: [...], kappa: [...] }, "He-Ar": {...} }   300 K, Wilke / Wassiljewa
polar        { water300K: { ChapmanEnskog, Chung } }                            from transport02's golden
```

The collision integral has no key in this table: it is an engine quantity with no diagnostic of its own (G6), and
rebuilding it on the page, or backing it out of two engine viscosities in the recorder, would be page-side physics in
disguise.  Until G6, S7 prints the `Omega` column of its table as part of the *hand example* (the published fit
evaluated by hand, each row asserted in the test against the engine viscosity it leads to, as for N2), and draws no
continuous `Omega(T*)` curve.

### 8.3 Simulation recordings (written by `bin/curate/c1088_kinetic_discs.py`)

One small file of checks and histograms, `kineticTheorySim.json` (under 30 kB), and one file per loop under
`gui/src/ui/methods/kineticTheory/`, each **under 150 kB**, loaded lazily by the section that shows it:
`impactsN100.json`, `impactsN50.json`, `pathLow.json`, `pathMid.json`, `pathHigh.json`, `slabMomentum.json`,
`slabMomentumHalf.json`, `slabHeat.json`, `slabIdentity.json`, `collision.json`.  Total under 1.2 MB, none in the
chapter's first load.

Loop file layout:

```
{ "model": "hard discs in a plane", "N": 100, "box": [Lx, Ly], "boundary": {"x": "wall|periodic", "y": "wall|plate"},
  "loop": 250.0, "q": [4095, 20000, 512],        position steps per box side, time steps per loop, speed steps per thermal speed
  "temperatureScaling": "exact: time ~ T^-1/2, impulse ~ T^1/2",
  "still": {"t": 180.0, "trail": 10},
  "marked": 17, "kind": [0, 1, ...],            optional
  "seg": [i, t, x, y, vx, vy,  i, t, x, y, vx, vy, ...],       integers, one group per straight flight
  "wallHits": [t, impulse, ...],                 scheme 1
  "parameters_sha": "..." }
```

How the size is kept: an event list (a disc's motion is a straight line between its events, so nothing else is
needed); integers only (12-bit positions, time in 1/20000 of the loop, speeds in 1/512 of the thermal speed);
about 26 bytes per flight; loops of 25 to 35 mean free times.  Measured: 4399 flights = 116.6 kB; 2660 = 70.3 kB;
2569 = 67.6 kB; replay error at the end of a flight at most 0.06 d (0.12 d for the longest flights at the lowest
density; the builder may store those with one more bit).

Reproducibility: seeds, parameters and the recorder's version are hashed into `parameters_sha`.  The simulation is
chaotic, and its thermal walls draw from `random.gauss` and `math.log`, whose last bit may differ between
platforms; a byte comparison is therefore valid only on the platform that recorded (the rule the goldens follow,
C384).  `--check` in the preflight does three things, in seconds: recomputes `parameters_sha`; re-runs scheme 1's
loop (5 s) and compares bytes on the recording platform, or its invariants elsewhere; re-validates every stored
check against its band (energy, pressure, free path, two-density viscosity).  A full re-recording (`--record`,
about six minutes, each run under a minute) is the builder's act when the recorder changes.

---------------------------------------------------------------------------------------------------------------

## 9. The prototype: what was run and measured

Scripts (scratchpad `c1088proto/`, not in the tree): `discs.py` (the simulator, 230 lines, standard library
only: `heapq`, `math`, `random`), `exp_box.py`, `exp_slab.py`, `exp_relax.py`, `exp_rec.py`.  Eighteen of the
repository's recorders import numpy, so numpy would be allowed; it was not needed.

Method: event-driven.  Each disc keeps its earliest predicted event (a collision with another disc, by the
quadratic for two straight lines at distance d, or a wall) in a heap; an event whose partner has collided since is
discarded and re-predicted.  Walls: specular; or periodic in x with the two nearest images tested for every pair;
or a plate that re-emits a disc with the plate's velocity plus a thermal velocity (normal component from the
flux-weighted distribution).  Dimension 3 is the same code with z.  Free paths are summed lazily per disc.  Fluxes
are measured in the bulk: the time integral of `vx vy` (or of the kinetic energy times `vy`) over every disc plus
the transfer of each collision across the line of centers, divided by the accessible area and the time.

| run | size | events | wall-clock | result |
|---|---|---|---|---|
| box, discs, phi 0.01 / 0.02 / 0.05 / 0.10 | N = 150 | 60 000 collisions each | 20, 18, 17, 12 s | pressure and free path of section 5; energy drift 0; smallest gap between centers 1.000 d (no missed collision) |
| box, spheres, phi 0.01 / 0.03 | N = 200 | 60 000 each | 34, 28 s | free path 6 % and 9 % under the bulk formula: walls (reason for D4) |
| speeds from one speed, spheres | N = 200 | 800 + 15 000 | 6.6 s | mean speed 1.5957 (1.5958); largest bin difference 0.005 |
| speeds from one speed, discs | N = 200 | same | 3.4 s | mean speed 1.2567 (1.2533) |
| slab, momentum, phi 0.05 and 0.025 | N = 200 | 80 000 each | 39, 44 s | section 5, scheme 4 |
| slab, heat | N = 200 | 80 000 | 43 s | 1.15 +/- 0.12 |
| slab, self-diffusion (specular plates) | N = 200 | 40 000 | 23 s | 4.22 +/- 0.40 |
| loop recording | N = 100 / 60 | 1050 to 1750 collisions | 2 s | 70 to 117 kB |

Every run finished within a minute (the four slab runs were launched together on four cores).  What the builder
changes: plates at +/-0.5 instead of +/-1 and four seeds per density (the standard error of the viscosity then
falls to about 2 to 3 % and the heating to about 5 %); masses in the collision rule for the two-kind run;
optionally a Gaussian sampler that does not depend on the platform's `log`.

Known limits of the model, to be said on the page where relevant: in a plane the self-diffusivity is not a strict
constant at very long times (a known property of two-dimensional fluids [general knowledge, not verified]); the
recorded value is over about 450 mean free times and the page calls it "over this run".

---------------------------------------------------------------------------------------------------------------

## 10. Problems and quiz

### Four problems (with solutions; numbers checked in section 4 and 7)

**P1. Oxygen in a room.**  O2 (M = 31.999 g/mol) at 300 K and 1 bar, collision diameter 3.467e-10 m.  Find the
mean speed, the free path, the collisions per second, and the Knudsen number in a pore of 50 nm.
*Solution.*  `v = sqrt(8 x 8.3145 x 300 / (pi x 0.031999)) = 445.5 m/s`; `n = 2.414e25 1/m3`;
`lambda = 1 / (1.4142 x pi x (3.467e-10)^2 x 2.414e25) = 7.76e-8 m`; `z = 445.5 / 7.76e-8 = 5.7e9 1/s`;
`Kn = 77.6 / 50 = 1.55`: in that pore a molecule meets the wall about as often as another molecule.
(The builder recomputes these four numbers in the test; they were worked by hand here from the formulas whose N2
values are checked in section 4.)

**P2. Argon, hot.**  The engine gives 22.82 uPa s for argon at 300 K.  Estimate the value at 600 K as hard
spheres, then with the collision integral (`eps/k = 93.3 K`; `Omega` = 1.021 at `T* = 3.22` and 0.884 at
`T* = 6.43`), and compare with the engine's 37.25.
*Solution.*  Hard spheres: `22.82 x sqrt2 = 32.3`, 13 % low.  With `Omega`: `32.27 x 1.021 / 0.884 = 37.25`.  The
effective exponent is `ln(37.25/22.82) / ln 2 = 0.71`.  (The value 0.884 is the fit at `T* = 6.43`; the builder's
test evaluates it and asserts 37.25 within 0.2 %.)

**P3. Conductivity from viscosity.**  From the engine viscosities at 300 K (He 20.23, N2 17.70 uPa s) and
`c_p/R` (2.500, 3.509), compute the conductivity of helium, and of nitrogen by both Eucken forms; give the Prandtl
numbers.
*Solution.*  He: `(15/4)(8.3145)(2.023e-5)/(4.0026e-3) = 0.1576 W/(m K)`; `Pr = 2/3`.
N2, Eucken: `(1.770e-5 / 0.0280134) x 8.3145 x (3.509 + 1.25) = 0.02500`; modified:
`... x (3.75 + 1.32 x 1.009) = 0.02669`; `Pr = 0.737` and `0.690`.  The two forms differ by 6.8 %; nothing in this
chapter says which is nearer to a measurement.

**P4. Half the pressure.**  A gas mixture of hydrogen in nitrogen at 298.15 K is taken from 1 atm to 0.5 atm at
constant temperature.  What happens to the free path, the viscosity, the conductivity, the diffusivity (Fuller:
7.777e-5 m2/s at 1 atm) and the kinematic viscosity?
*Solution.*  Free path x 2; viscosity and conductivity unchanged; `D` x 2 = 1.555e-4 m2/s; density halves, so the
kinematic viscosity `mu/rho` doubles.  The Schmidt number `mu / (rho D)` is unchanged: both diffusivities of
momentum and of matter are "speed times free path".

### Seven quiz questions (each with its distractors' reasons; statement or question form, never addressed)

1. The pressure of a gas in a closed vessel doubles when its absolute temperature doubles.  Which two things
   changed at the wall?  (Impacts per second x sqrt2 and momentum per impact x sqrt2. / only the number of
   impacts / only the force of each / the number of molecules)
2. At one temperature, which is equal for helium and argon?  (Mean kinetic energy. / mean speed / most probable
   speed / momentum per impact)
3. The pressure of a dilute gas is doubled at constant temperature.  Its viscosity ...  (stays the same: twice
   the carriers, half the reach. / doubles / halves / rises by sqrt2)
4. Why is the measured exponent of temperature for the viscosity of argon about 0.85 and not 0.5?  (Attraction
   makes slow molecules larger targets, and heating removes that. / the molecules expand / the gas is denser when
   hot / the free path falls with temperature at constant pressure)
5. N2 at 1 bar in a pore 10 nm wide: which statement holds?  (The free path, about 65 nm, is longer than the
   pore; collisions with the wall decide the diffusion. / the gas is a continuum / the free path shrinks to fit
   the pore / the viscosity rises)
6. Helium conducts heat about nine times better than argon although the two viscosities are within 15 %.
   Reason?  (The same momentum carriers hold `c_v/M`, ten times more per kilogram for helium. / helium atoms are
   smaller / helium has internal modes / argon is denser)
7. Chung's correlation gives 16.2 uPa s for helium at 25 C; the measured value is 19.83.  What does that say?
   (An estimate from the critical point fails for the lightest gases; a record with fitted constants, or a
   measured value, is needed. / the measurement is uncertain to 20 % / helium is not a dilute gas at 1 bar /
   Chapman-Enskog fails for monatomic gases)

---------------------------------------------------------------------------------------------------------------

## 11. Engine gaps and requests (none is designed around on the page)

| id | finding | evidence | request |
|---|---|---|---|
| G1 | No Chapman-Enskog binary diffusivity: `Omega(1,1)*` absent | `src/thermo/transport/NeufeldOmega.H:50-56`; `transport02` header | Read Neufeld, Janzen and Aziz (1972) in hand, add the fit and a `ChapmanEnskog` diffusivity with a combining rule; then S8 gains a worked number and a second opinion beside Fuller, held to the Marrero-Mason rows already recorded |
| G2 | No measured gas viscosity or conductivity anywhere in the tree | `transport01_gas_bench/system/propsDict` header | Case `transport03_dilute_gases_25C` (8.1) with Berg and Moldover's values as its anchor |
| G3 | The dilute-gas viscosity and conductivity are returned unchanged at 100 bar with no announcement about the state | run of section 7: N2, 300 K, 1e3 / 1e5 / 1e7 Pa: 1.7697e-5 three times; no line in the log names the pressure | Announce (once per run) a gas viscosity or conductivity asked above a stated reduced density; the model's window text already says "dilute", the state is never tested against it.  The same was noted for Fuller in `diffusion-and-films` section 3 |
| G4 | Chung on H2 and He: -9.5 % and -18.5 % against measurement at 25 C, not announced (no line with "quantum" in the log) | section 4, S9 table | Announce for the quantum gases (He, H2, Ne at least), as the polar truncation is announced |
| G5 | `lennardJones {}` exists only on seven case-local records; He, Ne, Kr, Xe, air have Svehla rows and no record | `grep -rl lennardJones data/standards` is empty | Records in `transport03`; promotion to the catalogue stays the owner's decision (as `transport02` says) |
| G6 | The collision integral, the reduced temperature, a self-diffusivity, the mean free path and the Knudsen number are not properties `propertyPoint` can print | `src/propertyOps/PropertyPoint.cpp` key list | `Omega_mu` and `T_star` as bench or point diagnostics per component would let S7's curve be an engine curve; the other three stay page arithmetic (hand examples) |
| G7 | The ideal-gas heat-capacity laws of these records have a soft window from 250 K and no provenance entry ("source: no provenance entry for this law") | log of the scratch run | None for this chapter (axis starts at 250 K); noted for the records' owner |

---------------------------------------------------------------------------------------------------------------

## 12. Documentation and gates (rule "done means documented")

* **Theory Guide**: new subsection `\subsection{The kinetic theory of gases: what the transport coefficients of a
  gas are made of}\label{sec:kinetic-theory-gases}`, placed before `\section{Viscosity}` (`theoryGuide.tex:25932`)
  in the transport chapter.  Contents: the equations of S1-S5 for space; the hard-sphere first approximation and
  the factor 15 pi/32; pointers (not copies) to `eq:chapman-enskog`, `eq:eucken`, `eq:modified-eucken`,
  `eq:fuller`, `eq:wilke-rule`; the table of S9 with its source; one paragraph "The recorded simulations": model,
  method, the checks and their measured values, the plane/space table, and the sentence that they are not the
  engine.  Validity and limits as S10.  `registry.ts` entry `theory: "sec:kinetic-theory-gases"`;
  `gui/src/case/modelDocs.ts` is not touched (no new block).
* **Tutorials Guide + `docs/tutorials-catalogue.md`**: `transport03_dilute_gases_25C` (if accepted).
* **`docs/ai` file + capability index**: one entry for the chapter, one for the case.
* **PDFs rebuilt.**
* **Lesson citations** (each a managed claim: file, line, `contains`), to be re-read by the builder at build time:
  `src/thermo/transport/ChapmanEnskog.H:32` contains "Low-pressure gas viscosity from kinetic theory";
  `src/thermo/transport/NeufeldOmega.H:39` contains "1.16145";
  `src/thermo/transport/NeufeldOmega.H:50` contains "WHAT IS NOT HERE";
  `tutorials/props/transport/transport02_chapman_enskog/system/propsDict` contains "NOTHING IN THIS CASE IS MEASURED";
  `src/thermo/transport/ModifiedEucken.H` contains "1.32" (line to be found);
  `src/thermo/transport/GasMixingRules.H` contains "Wilke" (line to be found);
  `src/thermo/transport/Fuller.H` contains "1.75" or its constant (line to be found).
  A new lesson starts with zero unmanaged citation tokens (`check_lesson_prose_citations`, rule b).
* **References** (`lessonReferences.json`, each with its `verified` record):
  Berg and Moldover 2012 -- method `pdf`, evidence "Table 1, p. 043104-2, read 2026-12-27", doi 10.1063/1.4765368;
  Svehla 1962 (NASA TR R-132) -- already vouched for in the tree (`bin/curate/svehla1962/`);
  Neufeld, Janzen and Aziz 1972 -- cited by the engine; its entry needs a Crossref resolution by the builder;
  Marrero and Mason 1972 -- reuse the existing entry of `diffusion-and-films`;
  Wilke 1950, Eucken 1913, Fuller-Schettler-Giddings 1966, Chung et al. -- reuse existing entries where present;
  Maxwell 1860 and Chapman and Cowling (book) -- only if the builder can verify them by Crossref or catalogue;
  otherwise the historical sentence names the people without a reference entry.
* **Other lesson gates**: `check_lesson_symbols` and `check_lesson_notation` (every symbol of section 4 glossed;
  `kappa` versus the engine's printed name decided once); `check_lesson_typed_numbers` (every engine or simulation
  number comes from a JSON, none typed in prose: the lesson builds its sentences from the Facts module, as
  `diffusionFilmsLesson.ts` does); `check_lesson_absence_claims` (the claims "no measured conductivity in the
  repository" and "the engine has no Chapman-Enskog diffusivity" need their managed citations: the two headers
  above); `check_lesson_internal_talk`; `check_lesson_knob_domains` (controls are enumerations of recordings);
  `check_one_number` for D6; the duplicate-equation ledger row for D3; `generated_artefacts --check` for both
  recorders; `check_brain_fresh` (the count of lesson files changes).

---------------------------------------------------------------------------------------------------------------

## 13. Tests (`gui/tests/kineticTheory.test.ts`, plus one for the replay)

1. Hand examples against the engine: the S7 substitution for N2 within 0.02 % of `mu.ChapmanEnskog.N2[300]`; the
   helium conductivity of S8 within 0.05 % of the table; P2 and P3 results from table values.
2. `meanSpeed` gives 476.2 m/s for N2 at 300 K; `diffusion-and-films` imports the same function (one home).
3. S9 deviations are computed from `at25C` and `measured` and equal the rounded values the lesson prints.
4. Replay: for each loop file, positions reconstructed at 50 random times keep every pair of discs at least
   0.9 d apart and every disc inside the box (catches a decoding or wrap error); the energy of the replayed state
   equals the recorded one within the quantization.
5. Temperature scaling: replay at `T/T0 = 4` gives the same positions at half the time.
6. Stored checks: each entry of `simulation.checks` lies inside its declared band; the two viscosities differ by
   less than twice their combined standard error; the lesson's caption strings are built from these entries.
7. Reduced motion: `playAllowed(true)` is false and each scheme renders its still with every label present
   (text content asserted, no color-only distinction: each series has a text label node).
8. Layout smoke at 390 px and 1280 px (existing pattern of the chapter tests): no horizontal overflow, controls
   reachable.
9. Lesson shape: ten sections, four problems, seven quiz questions, links of D2 resolve to existing tool ids and
   section titles; no "you"/"your" in any string.
10. Recorder self-checks (Python, in `--check`): energy drift below 1e-10; smallest center distance at least
    0.999999 d at the end of every run; the kT = 1 / kT = 2 event-sequence identity of D7.

---------------------------------------------------------------------------------------------------------------

## 14. Slices (three builders at most; each about sixty tool calls)

**Slice A -- engine rows and the anchor case (Sonnet).**  Owns:
`tutorials/props/transport/transport03_dilute_gases_25C/**`, `bin/curate/c1088_kinetic_rows.py`,
`gui/src/ui/methods/kineticTheoryTable.json`, the `generated_artefacts.py` line for it, Tutorials Guide and
catalogue rows, `docs/ai` and capability index entries for the case.  Evidence: the case runs at exit 0 with its
golden recorded; the five deviations of S9 reproduced; Ne, Kr, Xe reported.  Reach: one new case + text gates.

**Slice B -- the simulator and its recordings (Sonnet, from the prototype of section 9).**  Owns:
`bin/curate/c1088_kinetic_discs.py`, `gui/src/ui/methods/kineticTheorySim.json`,
`gui/src/ui/methods/kineticTheory/*.json`, its `generated_artefacts.py` line.  Evidence: every check of section 5
with its measured value and standard error in the commit message; file sizes; `--check` time.  No GUI.
Independent of slice A.

**Slice C -- the chapter (Sonnet; after A and B).**  Owns: `kineticTheoryLesson.ts`, `kineticTheoryFacts.ts`,
`KineticTheoryTool.tsx`, `KineticTheoryFigures.tsx`, `kineticTheoryReplay.ts` (decoding and straight-line replay;
no physics), the registry, tree, chapters and workspace entries, `lessonReferences.json` entries,
`gui/tests/kineticTheory.test.ts`, the Theory Guide subsection, the D3 edit of `diffusionFilmsLesson.ts` /
`diffusionFilmsFacts.ts` (import, ledger row, link), the reverse links of D2 in the five named chapters, PDFs.
Evidence: tests green, lesson gates green, the five schemes read by the architect as pictures at 390 px and
1280 px, in motion and as stills.  Reach: `--gui` + text gates; no case moves.

An independent reviewer reads this design against the code before slice C (the simulator's method, D4 and D7 are
the points to challenge).

---------------------------------------------------------------------------------------------------------------

## 15. Risks

| risk | consequence | mitigation |
|---|---|---|
| The disc viscosity sits about 4 % under theory in the prototype | a "check" that does not close | The page claims only what was measured (two densities agree; factor over the elementary picture); slower plates and four seeds; the theory constant is printed only if read |
| Recordings differ between platforms | a red `generated_artefacts --check` on another machine | Bytes compared only on the recording platform; invariants elsewhere (8.3) |
| 1.2 MB of JSON in the bundle | slower site | Lazy loading per section; under 150 kB each; the first load carries the two small tables only |
| Beginners take the discs for the engine, or the plane for space | wrong idea of what was computed | Fixed caption line; one table in S2; engine numbers carry the engine badge, simulation numbers the simulation badge |
| Small discs at 390 px (2.7 to 6 px across) | unreadable scheme | N at most 120 in pictures, packing fraction at least 0.01 only in the "low pressure" loop, where the marked disc and its trail carry the picture |
| The temperature control read as "new physics in TypeScript" | rule D5 challenged | The scaling is asserted by the recorder and declared in the JSON; the page multiplies a clock |
| `transport03` not accepted | the central table has no shipped home | The recorder then writes the same scratch case; the table stays, labeled as a recorder run |
| The chapter repeats `diffusion-and-films` | two homes | D3; the ledger row; the shared function |

---------------------------------------------------------------------------------------------------------------

## 16. Claims not verified (to be checked before they are printed)

1. The first-approximation constants for hard **discs** (viscosity `1.022 x (1/2d) sqrt(m k T / pi)`, conductivity
   `1.029 x (2k/d) sqrt(k T / pi m)`, self-diffusion `1.027 x (1/2nd) sqrt(k T / pi m)`) and their attribution to
   Gass (1971): from memory.  The prototype agrees with them within its own 4 to 10 %, which does not verify them.
2. The pair-distribution value at contact for discs, `g = (1 - 7 phi/16)/(1 - phi)^2` (Henderson), and for spheres
   (Carnahan-Starling): from memory; the disc form is supported by the pressure check (0.05 to 0.2 %).
3. The hard-sphere first approximation `mu = (5/16) sqrt(pi m k T)/(pi d^2)`, the factor 1.016 of the higher
   approximations, `kappa = (15/4)(R/M) mu`, and the dates 1916-17: textbook knowledge; no primary was opened.  The
   engine's constant 2.6693e-6 is consistent with the first of them (checked numerically here: the hand formula
   with `Omega` gives the engine's value to four figures).
4. The mean height of last collision `2 lambda / 3` in the elementary derivation: textbook knowledge.
5. The Knudsen regime limits (0.01, 0.1, 10): conventional values, from memory.
6. That measured helium-argon mixtures show a viscosity maximum: from memory.  Only Wilke's result was computed.
7. That many (sigma, epsilon) pairs fit a viscosity curve about equally well: general knowledge.
8. That the two-dimensional self-diffusivity grows without limit at long times: general knowledge.
9. The Eucken reference (Physik. Z. 14, 324, 1913), Wilke (1950), Neufeld et al. (1972): cited as the engine
   cites them; not opened.
10. The linear extrapolation of Berg and Moldover's density coefficient to 100 bar is **not** made on the page;
    S6 says only "several per cent above" and marks the point hollow.  The size of the real effect at 100 bar was
    not read anywhere.
11. No measured thermal conductivity and no measured viscosity above 25 C were read.
12. Problem P1's four numbers were worked by hand from formulas whose N2 values were machine-checked; the builder's
    test recomputes them.
13. The three reduced temperatures and the appearance of the tracks in scheme 5 are a design, not a result:
    nothing was integrated.
14. The speed table of S2 for H2, He, CH4, Ar, CO2 was computed with the molar masses 2.01588, 4.0026, 16.0425,
    39.948, 44.0095 g/mol typed in the prototype; the builder reads M from the records.
15. Whether `"simulation"` is an accepted value of a registry entry's `origins`, and the exact form of an `anchor`
    row, were not read in the code.
