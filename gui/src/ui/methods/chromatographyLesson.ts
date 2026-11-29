/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The chromatography lesson, as DATA.

  The breakthrough page feeds a bed a STEP and watches the front; this page
  feeds the same kind of bed a short PULSE and watches each solute come out
  as a peak.  When it comes out, how wide it is, whether two peaks are
  apart, and what happens when you push more through: preparative
  chromatography, with the dispersions and the Gaussians.

  The linear pulse is run by the ENGINE (choupoBatch, fixedBedAdsorber, a
  case the page writes; FixedBedAdsorber.H holds the equations).  The closed
  forms, the plate model, the van Deemter curve, the resolution and the cut
  arithmetic are the PAGE's, and so is the integration of the overloaded
  (Langmuir) column: gui/src/case/chromatography.ts.  The design record is
  docs/design/chromatography-peaks-and-resolution.md.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const CHROM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A pulse instead of a step: each solute travels at its own speed",
    body: "Take a packed bed (the breakthrough page feeds one a step: the "
      + "solute switched on for good, and the front is watched) and, instead, "
      + "inject a short slug of solute and then go back to pure carrier (the "
      + "fluid that carries the solute, here helium).  The slug moves down "
      + "the bed as a band.  A "
      + "molecule spends part of its time in the moving fluid and part of it "
      + "held on the solid, and it only advances while it is in the fluid; "
      + "so a band travels at the fluid's speed times the fraction of its "
      + "time spent in the fluid.  Two solutes held differently by the solid "
      + "travel at two different speeds and come out at two different times.  "
      + "That is the whole idea of chromatography.  The ratio of what the "
      + "solid holds to what the fluid holds, in the same slice of bed, is "
      + "the retention factor k'; for a dilute solute -- where the isotherm "
      + "(the equilibrium between the two) is a straight line -- k' is "
      + "constant and the time each solute comes out is a mass balance.  "
      + "A rectangular injection of length t_inj leaves its centre t_inj/2 "
      + "later, so the times quoted on this page are those of the peak's "
      + "centre (its first moment, the mean time).  The centre says when a "
      + "peak leaves, not how wide it is, and the width decides whether two "
      + "peaks overlap.",
    derivation: [
      { step: "On a straight isotherm the solid holds K_c moles per kilogram "
          + "for every mole per cubic metre in the fluid beside it.  Per cubic "
          + "metre of bed, the fluid holds the voids' share and the solid "
          + "holds the rest:",
        eq: String.raw`\varepsilon\, c \;\;[\text{in the fluid}] \;+\; \rho_b K_c\, c \;\;[\text{on the solid}] \;=\; \varepsilon\, c\,(1 + k')` },
      { step: "A molecule is in the fluid for a fraction 1/(1 + k') of the "
          + "time, so the band moves at that fraction of the interstitial "
          + "velocity, and it takes this long to cross a bed of length L:",
        eq: String.raw`t_R \;=\; \frac{L}{v/(1+k')} \;=\; t_0\,(1 + k'), \qquad t_0 = \frac{L}{v} = \frac{\varepsilon L}{u}` },
    ],
    formula: String.raw`k' = \frac{\rho_b K_c}{\varepsilon} = \frac{1-\varepsilon}{\varepsilon}\, K, \qquad t_R = t_0\,(1+k')`,
    where: [
      { sym: "\\varepsilon", means: "the void fraction between the particles: "
        + "the share of the bed's volume the mobile fluid flows through.  The "
        + "particles' own pores are counted with the solid (the stationary "
        + "phase) here, which is the engine's convention (see the sources "
        + "below for the other one)" },
      { sym: "c", means: "concentration of the solute in the moving fluid",
        unit: "mol/m³" },
      { sym: "\\rho_b", means: "bulk density of the packing: kilograms of "
        + "adsorbent per cubic metre of BED", unit: "kg/m³" },
      { sym: "K_c", means: "slope of the isotherm at low concentration, "
        + "dq*/dc: cubic metres of fluid whose solute one kilogram of "
        + "adsorbent holds at equilibrium.  For the gas bed it is the Henry "
        + "constant H written per bar, times RT/10⁵", unit: "m³/kg" },
      { sym: "k'", means: "the retention (capacity) factor: moles held on "
        + "the solid over moles in the fluid, in the same slice of bed" },
      { sym: "t_R", means: "retention time: when the centre (the first "
        + "moment) of a peak leaves the bed", unit: "s" },
      { sym: "L", means: "length of the bed", unit: "m" },
      { sym: "v", means: "interstitial velocity of the fluid, u/ε",
        unit: "m/s" },
      { sym: "t_0", means: "the dead time: how long a molecule the solid "
        + "does not hold takes to cross the bed", unit: "s" },
      { sym: "u", means: "superficial velocity: volumetric flow over the "
        + "empty cross-section", unit: "m/s" },
      { sym: "K", means: "the same isotherm slope on a volume basis: moles "
        + "per cubic metre of PARTICLE over moles per cubic metre of fluid, "
        + "K = ρ_p K_c with ρ_p = ρ_b/(1−ε) the particle density" },
    ],
    leadsTo: {
      tool: "breakthrough", toolLabel: "Adsorption breakthrough",
      stepTitle: "A bed has no steady state — it has a life",
      body: "The same bed fed a step: the front arrives at the stoichiometric "
        + "time, the integral of a pulse is a step, and the same retention "
        + "factor sets both.",
    },
  },
  {
    n: 2,
    title: "Why a peak looks like a Gaussian, and how wide it is",
    body: "Step 1 placed the centre of a peak; to see its width we need a "
      + "picture of what happens inside the column.  Martin and Synge's picture: cut the column into N equal slices, "
      + "and treat each slice as a well-mixed plate in which the fluid and "
      + "the solid are at equilibrium.  N is the plate number, and the "
      + "column length per plate, H = L/N, is the plate height (HETP).  A "
      + "pulse that enters the first plate "
      + "leaves the last one as the sum of N independent waiting times, each "
      + "with the same mean.  A sum of many independent waits is, by the "
      + "central limit theorem, close to a Gaussian -- which is why a peak "
      + "from a good column looks like one.  The width follows from the "
      + "variances adding: N plates give a variance N times that of one, "
      + "and a relative spread that falls as one over the square root of N.  "
      + "By peak width this page always means the standard deviation σ_t of "
      + "the peak in time (the square root of its variance), so N = (t_R/σ_t)² "
      + "(the textbook forms from the base or half-height width give the "
      + "same number for a Gaussian: see the limits).  "
      + "The plate number is not a physical object; it is a way of reporting "
      + "how wide a peak is for its retention time.  What makes N large or "
      + "small for a real column is the subject of the next step.",
    derivation: [
      { step: "One plate holding a fraction 1/N of the column's capacity "
          + "empties exponentially with mean t_R/N; N of them in series give "
          + "the gamma (Erlang) density, of mean t_R and variance t_R²/N:",
        eq: String.raw`\frac{c(t)}{m} = \left(\frac{N}{t_R}\right)^{N} \frac{t^{N-1}}{\Gamma(N)} \exp\!\left(-\frac{N t}{t_R}\right)` },
      { step: "For large N that density tends to the normal one with the "
          + "same mean and variance:",
        eq: String.raw`\frac{c(t)}{m} \approx \frac{1}{\sigma_t\sqrt{2\pi}} \exp\!\left(-\frac{(t-t_R)^2}{2\sigma_t^2}\right)` },
    ],
    formula: String.raw`\sigma_t = \frac{t_R}{\sqrt{N}}, \qquad H = \frac{L}{N} = L\,\frac{\sigma_t^2}{t_R^2}, \qquad c_\mathrm{max} = \frac{m}{\sigma_t\sqrt{2\pi}}`,
    where: [
      { sym: "N", means: "the number of theoretical plates of the column for "
        + "this solute: (t_R/σ_t)²" },
      { sym: "m", means: "the area under the outlet peak, ∫c dt: the amount "
        + "injected over the volumetric flow, the same for every N",
        unit: "mol·s/m³" },
      { sym: "t", means: "time since the injection", unit: "s" },
      { sym: "\\Gamma", means: "the gamma function; Γ(N) = (N−1)! for a "
        + "whole N" },
      { sym: "\\sigma_t", means: "standard deviation of the peak in time: "
        + "the square root of its second central moment", unit: "s" },
      { sym: "\\pi", means: "the number π" },
      { sym: "H", means: "the height equivalent to a theoretical plate "
        + "(HETP): column length per plate", unit: "m" },
      { sym: "c_\\mathrm{max}", means: "height of the peak", unit: "mol/m³" },
    ],
    note: "The area of a peak does not depend on N -- what goes in comes out "
      + "-- so a narrower peak is a taller one: its height grows as √N/t_R. "
      + "A few plates give a visibly skewed peak, early and tailing; the "
      + "page draws the exact plate-model peak beside the Gaussian of the "
      + "same mean and variance, and says how far apart they are.",
  },
  {
    n: 3,
    title: "Where the width comes from: the van Deemter curve",
    body: "A column's plate number is not fixed: it changes with how fast "
      + "the fluid is pushed, because three things spread a band, and they add.  Flow round the "
      + "particles takes different molecules on different paths (eddy "
      + "dispersion): a length of the order of a particle diameter, the same "
      + "at any velocity.  Molecules diffuse along the column while they wait "
      + "(axial molecular diffusion): the slower the flow, the longer they "
      + "wait, so this term falls with velocity.  And the solid never quite "
      + "catches up with the fluid beside it (mass-transfer resistance): the "
      + "faster the flow, the further the fluid runs ahead, so this term "
      + "grows with velocity.  A fall and a rise make a minimum: there is a "
      + "velocity at which a column gives the most plates per metre.  (The "
      + "page's numerical scheme adds a little of its own: see the "
      + "limits.)  Next, two peaks.",
    derivation: [
      { step: "The engine's bed lumps the first two into one axial dispersion "
          + "coefficient (on its superficial basis, D_ax = ε D_L) and the "
          + "third into the linear-driving-force constant k.  Write the "
          + "interstitial dispersion as a molecular part and a flow part:",
        eq: String.raw`D_L = \gamma\, D_m + \lambda\, d_p\, v` },
      { step: "The second moment of a pulse through a long column with that "
          + "dispersion and that uptake (design record, section 2; a Laplace "
          + "transform of the bed equations) gives a plate height that is a "
          + "sum of the two mechanisms:",
        eq: String.raw`H = L\,\frac{\sigma_t^2}{t_R^2} = \frac{2 D_L}{v} + \frac{2 k'}{k\,(1+k')^2}\, v` },
      { step: "Substitute D_L and collect the three terms:",
        eq: String.raw`H = 2\lambda d_p + \frac{2\gamma D_m}{v} + \frac{2k'}{k(1+k')^2}\, v, \qquad A = 2\lambda d_p,\;\; B = 2\gamma D_m,\;\; C = \frac{2k'}{k(1+k')^2}` },
    ],
    formula: String.raw`H = A + \frac{B}{v} + C\,v, \qquad v_\mathrm{opt} = \sqrt{\frac{B}{C}}, \qquad H_\mathrm{min} = A + 2\sqrt{BC}`,
    where: [
      { sym: "D_\\mathrm{ax}", means: "the axial dispersion coefficient the "
        + "engine's bed declares, on the superficial basis (its equations "
        + "carry D_ax ∂²c/∂z²)", unit: "m²/s" },
      { sym: "D_L", means: "the axial dispersion coefficient on the "
        + "interstitial basis, D_ax/ε", unit: "m²/s" },
      { sym: "\\gamma", means: "obstruction (labyrinth) factor of the "
        + "packing for axial diffusion; the page takes 0.7, inside the "
        + "published range 0.5 to 1" },
      { sym: "D_m", means: "molecular diffusivity of the solute in the "
        + "mobile phase", unit: "m²/s" },
      { sym: "\\lambda", means: "eddy-dispersion factor, the page's own "
        + "choice of 0.5 (a particle Péclet number v d_p/D_L of 2 at high "
        + "velocity).  It is on the low side of what is published for "
        + "well-packed columns (the sources below)" },
      { sym: "d_p", means: "particle diameter", unit: "m" },
      { sym: "k", means: "the linear-driving-force constant of the uptake, "
        + "dq/dt = k (q* − q), the engine's kLDF", unit: "1/s" },
      { sym: "A", means: "the eddy-dispersion term, independent of "
        + "velocity", unit: "m" },
      { sym: "B", means: "the axial-diffusion coefficient: B/v falls with "
        + "velocity", unit: "m²/s" },
      { sym: "C", means: "the mass-transfer coefficient: C v grows with "
        + "velocity", unit: "s" },
      { sym: "v_\\mathrm{opt}", means: "the interstitial velocity of the "
        + "smallest plate height", unit: "m/s" },
      { sym: "H_\\mathrm{min}", means: "that smallest plate height", unit: "m" },
    ],
  },
  {
    n: 4,
    title: "Two solutes: selectivity, resolution, and where to cut",
    body: "A narrow peak is of little use if its neighbour is close.  "
      + "Two peaks are separated when their centres are further apart "
      + "than their widths.  The distance between centres is set by how "
      + "differently the solid holds the two, the selectivity α (the later "
      + "retention factor over the earlier one); the widths by the plate "
      + "number.  The resolution R_s is the distance between the centres "
      + "over the mean base width (4σ each): it puts the two into one "
      + "number, and the fundamental resolution equation (R_s written in "
      + "N, α and k') shows which knob moves it: "
      + "the plate count only as its square root (four times the column for "
      + "twice the resolution), the selectivity through (α−1)/α, which is "
      + "why a better stationary phase beats a longer column, and the "
      + "retention through k'/(1+k'), which stops paying once k' is a few.  "
      + "R_s = 1.5 is the usual mark of baseline resolution: for two equal "
      + "Gaussians it puts the centres six standard deviations apart, and a "
      + "cut midway leaves about 0.13 % of each peak on the wrong side.  "
      + "At R_s = 1 the 4σ bases only just touch, the centres are four "
      + "standard deviations apart and about 2.3 % of each peak is on the "
      + "wrong side of a midway cut.  To collect two products you "
      + "cut the outlet in time: what leaves before the cut is the first "
      + "product, what leaves after is the second, and the page integrates "
      + "both peaks over each fraction for its purity and recovery.  Purity "
      + "of a fraction is the moles of its product over all the moles in it; "
      + "recovery is the moles of its product in it over all that was "
      + "injected.  Steps 1 to 4 answer the first three questions for a "
      + "small injection; steps 5 and 6 add the load.",
    formula: String.raw`\alpha = \frac{k'_2}{k'_1}, \qquad R_s = \frac{t_{R,2}-t_{R,1}}{2(\sigma_1+\sigma_2)} \;\approx\; \frac{\sqrt{N}}{4}\,\frac{\alpha-1}{\alpha}\,\frac{k'_2}{1+k'_2}`,
    where: [
      { sym: "\\alpha", means: "the selectivity: the ratio of the two "
        + "retention factors, later peak over earlier, so α > 1" },
      { sym: "k'_1", means: "retention factor of the earlier peak" },
      { sym: "k'_2", means: "retention factor of the later peak" },
      { sym: "R_s", means: "the resolution of the pair: base widths taken "
        + "as 4σ, so R_s = 1 means the two bases just touch" },
      { sym: "t_{R,1}", means: "retention time of the earlier peak", unit: "s" },
      { sym: "t_{R,2}", means: "retention time of the later peak", unit: "s" },
      { sym: "\\sigma_1", means: "standard deviation of the earlier peak", unit: "s" },
      { sym: "\\sigma_2", means: "standard deviation of the later peak", unit: "s" },
    ],
  },
  {
    n: 5,
    title: "Loading more: what makes it preparative",
    body: "So far the injection has been small.  An analytical column injects so little that the isotherm is a "
      + "straight line and every peak is a Gaussian whose shape does not "
      + "depend on how much was injected.  A preparative column is there to "
      + "make product, so it is loaded until the isotherm bends; that is "
      + "overload, here meaning concentration overload: the isotherm is no "
      + "longer a straight line, and the peak SHAPE and position now depend "
      + "on the load.  (Volume overload is the other kind: a long injection "
      + "widens a peak even on a straight isotherm, by t_inj²/12 in "
      + "variance; the page keeps the two apart.)  The Langmuir isotherm "
      + "is the simplest bent one: the solid's loading rises with "
      + "concentration but saturates at q_s.  Because it saturates, the "
      + "solid holds relatively less at high "
      + "concentration, so a concentrated part of the band is held less and "
      + "travels faster than a dilute part.  The top of the peak overtakes "
      + "its front, which sharpens into a near-shock, and leaves the dilute "
      + "rear behind as a long tail; the whole peak comes out earlier as the "
      + "load grows, and leans forward like a right triangle.  Two solutes "
      + "loaded together also compete for the same sites.  When the later "
      + "solute dominates the feed it pushes a little of the earlier one "
      + "ahead of it (the displacement effect); with the equal amounts "
      + "injected here each lowers the other's loading, so both come out "
      + "earlier and the bands overlap more; only when the earlier solute "
      + "dominates does it drag the later one forward in a long plateau "
      + "(the tag-along effect).  No closed "
      + "form gives these shapes, so the page integrates the bed.  The load "
      + "is measured by b_2 c_inj, the affinity of the later solute times "
      + "the injected concentration: about 0.01 is analytical, near 1 the "
      + "isotherm is far from straight.  The same equations describe a "
      + "liquid column, where a constant velocity is a good assumption; for "
      + "the gas bed of steps 1 to 4 at this load it is not (see the limits).",
    formula: String.raw`q^*_i = \frac{q_s\, b_i\, c_i}{1 + \sum_j b_j c_j}, \qquad b_i = \frac{K_{c,i}}{q_s}, \qquad \frac{\mathrm{d}q^*_i}{\mathrm{d}c_i} < K_{c,i} \text{ when } c > 0`,
    where: [
      { sym: "q^*_i", means: "loading of solute i at equilibrium with the "
        + "fluid beside it", unit: "mol/kg" },
      { sym: "q_s", means: "the saturation capacity of the adsorbent, the "
        + "same for both solutes here (the competitive Langmuir model's own "
        + "requirement for consistency)", unit: "mol/kg" },
      { sym: "b_i", means: "Langmuir affinity of solute i", unit: "m³/mol" },
      { sym: "c_i", means: "concentration of solute i in the fluid",
        unit: "mol/m³" },
      { sym: "b_j", means: "affinity of each solute j competing for the "
        + "sites", unit: "m³/mol" },
      { sym: "c_j", means: "concentration of each solute j", unit: "mol/m³" },
      { sym: "K_{c,i}", means: "the low-concentration slope of solute i's "
        + "isotherm, the same K_c as step 1", unit: "m³/kg" },
    ],
  },
  {
    n: 6,
    title: "The trade: how much you purify, and at what purity",
    body: "Overload is the way to make more product per injection, but it "
      + "has a price.  Loading more puts more product on the column per injection, but "
      + "the bands widen and run into each other, so a purity target "
      + "forces the cuts inwards and more of each product goes to the middle "
      + "fraction that is neither.  The page sweeps the load at the "
      + "injection length you chose and, for each, finds the latest cut "
      + "that keeps the first product at the target purity and the earliest "
      + "that keeps the second there; it reports how much of each is "
      + "recovered per injection.  The amount recovered first rises with "
      + "the load and then stops rising -- or falls -- once the overlap eats "
      + "it; where that happens depends on the column, the selectivity and "
      + "the target, and the table shows it for yours.  (Measured on the "
      + "page's own sweep at its default knobs and the 99 % target: the "
      + "first product recovered per injection is about 0.05 mol at a load "
      + "of 0.1, 0.17 at 0.4, 0.23 at 0.8, and lower again by 1.6.)",
    note: "The page does not pick a best load.  The productivity optimum "
      + "usually lies beyond the load at which the bands just touch.  Which "
      + "one is best depends on "
      + "what an injection, the solvent or carrier, the middle fraction and "
      + "the column cost, none of which is on this page.",
  },
];

export const CHROM_LIMITS: readonly LessonLimit[] = [
  {
    id: "no-liquid-route",
    title: "Liquid chromatography has no engine route.",
    body: "The engine's fixed bed is a gas-phase unit: its isotherms are "
      + "written on partial pressures and its feed is a gas.  The linear "
      + "pulse the engine runs here is therefore a gas pulse on a synthetic "
      + "linear sorbent.  The overloaded column is the page's own "
      + "integration of the same equations in concentration units, which is "
      + "the form a liquid column takes; nothing on this page is a liquid "
      + "chromatography computed by the engine.",
  },
  {
    id: "constant-velocity",
    title: "The velocity is held constant.",
    body: "Both the engine's bed (in the mode used here) and the page's "
      + "integration hold the fluid velocity constant.  For a dilute gas "
      + "pulse that is a good closure, and the engine books the small "
      + "difference as a named carrier make-up stream.  For a concentrated "
      + "gas pulse it is not: the gas would slow down as the solid takes "
      + "solute up (the sorption effect).  Read step 5 as a liquid column, "
      + "where it holds.",
  },
  {
    id: "isothermal",
    title: "Isothermal.",
    body: "No heat of adsorption warms the band; at high load in a gas this "
      + "would change the isotherm under the peak.",
  },
  {
    id: "competition",
    title: "Competition is the competitive Langmuir model, with one capacity.",
    body: "The overloaded peaks compete through the competitive Langmuir "
      + "isotherm with the same saturation capacity for both solutes; a "
      + "switch turns the competition off so you can see what it does.  Real "
      + "mixtures may follow neither: what the page shows is the model's, "
      + "not a measurement's.  It injects equal amounts of the two solutes, "
      + "so it shows the mutual lowering of the loadings and the earlier "
      + "peaks, not the tag-along plateau, which needs a feed dominated by "
      + "the earlier solute.",
  },
  {
    id: "lumped-rates",
    title: "One rate constant, one dispersion coefficient.",
    body: "The uptake is a linear driving force with one k per solute, and "
      + "the dispersion one coefficient computed from d_p and D_m with fixed "
      + "factors (γ = 0.7, λ = 0.5).  Film and intraparticle diffusion are "
      + "not resolved separately.  γ lies in the published range; λ = 0.5 is "
      + "an optimistic packing (step 3), so the page's peaks are somewhat "
      + "narrower than a real column's would be.  Neither is fitted.",
  },
  {
    id: "not-covered",
    title: "Not covered.",
    body: "Gradient elution, extra-column broadening (injector, connections, "
      + "detector), column overload of the detector, temperature "
      + "programming, and the simulated moving bed.  The injection is a "
      + "perfect rectangle at the column inlet.",
  },
  {
    id: "plate-forms",
    title: "Other forms of the plate number.",
    body: "For a Gaussian, N = (t_R/σ_t)² is the same number as the "
      + "textbook N = 16 (t_R/w_b)² from the base width w_b = 4σ_t, or "
      + "N = 5.54 (t_R/w_h)² from the width at half height, "
      + "w_h = 2.355σ_t.",
  },
  {
    id: "engine-convention",
    title: "What the engine prints, and the dead-time convention.",
    body: "The engine prints, before it runs, the retention factor "
      + "R_f = ε + ρ_b q*/c_in and the stoichiometric time t_st = (L/u) R_f "
      + "of a step; for a straight isotherm R_f = ε(1 + k') and t_st is "
      + "t_R.  Mind the convention when you read a textbook or a column "
      + "test: here t_0 is the time of a molecule that cannot enter the "
      + "pores, so k' is measured against the interparticle void.  Liquid "
      + "chromatography usually takes t_0 from a small unretained molecule "
      + "that does enter the pores: the retention time is the same, the "
      + "dead time is longer and the k' smaller (details under the "
      + "sources).",
  },
  {
    id: "numerical-dispersion",
    title: "The numerical schemes behind the peaks.",
    body: "The case this page hands the engine declares a first-order "
      + "upwind scheme (`convectionScheme upwind;` -- the engine's default "
      + "is a second-order van Leer scheme, which adds no such term), and "
      + "that scheme spreads a band by itself: each cell behaves like one "
      + "more well-mixed plate, adding a plate height of one cell, Δz.  The "
      + "page lists that share separately beside the physical ones, so the "
      + "engine's peaks can be compared with theory honestly; its own "
      + "integrator uses a second-order scheme whose share is much smaller.  "
      + "The particle-level terms of the original van Deemter paper (film "
      + "and intraparticle diffusion) are lumped into k, as the engine lumps "
      + "them.  The page's integration of the overloaded column uses the "
      + "same two bed equations as the engine, with the Langmuir q* in "
      + "place of the straight line, on a second-order finite-volume grid; "
      + "the panel shows its mass balance and lets you check it on a grid "
      + "twice as fine.  The fundamental resolution form takes the later "
      + "peak's plate count and width for both peaks; the page shows it "
      + "beside the exact expression, so the size of that approximation "
      + "is on the page.",
  },
  {
    id: "sources",
    title: "Sources and conventions behind the numbers.",
    body: "Plate model, N slices: Martin and Synge (1941), whose tail areas "
      + "at 1, 2 and 3 standard deviations (15.9 %, 2.27 %, 0.13 %) are the "
      + "overlaps quoted in step 4.  Plate height: van Deemter, Zuiderweg "
      + "and Klinkenberg (1956), whose labyrinth factor lies between 0.5 "
      + "and 1 (p. 281) and whose fitted eddy factors run from 0 to 8 "
      + "(p. 282); Nicoud puts the plate height of a well-packed column "
      + "near two particle diameters (λ ≈ 1), and Wankat's correlation "
      + "(Eq. 17-61) gives λ between about 1 and 2 at liquid Reynolds "
      + "numbers, so the page's λ = 0.5 is on the low side.  Porosity: the "
      + "engine counts the particles' pores with the solid, as Ruthven does "
      + "(K = ε_p + (1−ε_p) K_c, Eq. 8.36); Wankat (Eq. 17-15a) lists the "
      + "pore fluid as a third term; liquid chromatography takes t_0 from "
      + "an unretained molecule that enters the pores, with total porosity "
      + "ε_t = ε + (1−ε)ε_p (Schmidt-Traub, Eqs. 2.5, 2.14 and 2.40).  "
      + "Resolution: the fundamental form is Schmidt-Traub's Eq. 2.26, with "
      + "the later peak's plate number and width for both peaks; Wankat's "
      + "Eq. 17-83 uses one plate number for both and is exact for that "
      + "case.  Competitive effects (displacement, tag-along) and the "
      + "productivity optimum beyond the touching-band load: Schmidt-Traub, "
      + "pp. 40 to 45.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const CHROM_QUIZ: readonly QuizQuestion[] = [
  {
    id: "band-speed", steps: [1],
    q: "Why does a solute held by the solid come out later than the fluid?",
    options: [
      "It advances only while it is in the moving fluid, so the band moves slower by the ratio of the time spent there",
      "The solid slows the fluid itself",
      "It is destroyed and re-formed",
      "It diffuses backwards",
    ],
    correct: 0,
    feedback: "A molecule spends part of its time on the solid and only "
      + "advances in the fluid; two solutes held differently travel at two "
      + "speeds (step 1).",
  },
  {
    id: "gaussian", steps: [2],
    q: "Why does a peak from a good column look like a Gaussian?",
    options: [
      "The detector smooths it",
      "N plates in series add N independent waiting times, and a sum of many is close to Gaussian",
      "The injection is Gaussian",
      "Diffusion is always Gaussian",
    ],
    correct: 1,
    feedback: "Martin and Synge's plate picture: variances add, so the width "
      + "grows as the root of the plate count, and the area does not depend "
      + "on N (step 2).",
  },
  {
    id: "van-deemter", steps: [3],
    q: "Which contribution to band spreading falls as the velocity rises?",
    options: [
      "Eddy dispersion",
      "Axial molecular diffusion, since molecules wait less time",
      "Mass-transfer resistance",
      "All three fall",
    ],
    correct: 1,
    feedback: "Eddy dispersion is velocity independent, the molecular term "
      + "falls with velocity and the mass-transfer term grows with it, which "
      + "is why the van Deemter curve has a minimum (step 3).",
  },
  {
    id: "selectivity-vs-length", steps: [4],
    q: "To improve a resolution, which is the more powerful lever according to the fundamental resolution equation?",
    options: [
      "A longer column, since resolution is proportional to the plate count",
      "A better selectivity, since the plate count enters only as its square root",
      "A thinner injection only",
      "Neither changes the resolution",
    ],
    correct: 1,
    feedback: "Four times the column buys only twice the resolution, while "
      + "selectivity enters through (alpha - 1)/alpha: at fixed N and k' "
      + "going from alpha = 1.1 to 1.2 lifts that factor from 0.09 to 0.17, "
      + "nearly doubling the resolution, so a better stationary phase beats "
      + "a longer column (step 4).",
  },
  {
    id: "overload", steps: [5, 6],
    q: "What happens to the peaks when a preparative column is loaded until the Langmuir isotherm bends?",
    options: [
      "They stay Gaussian",
      "The top of the peak overtakes its front, which sharpens, and the bands widen and run into each other",
      "The retention time does not change",
      "The area of the peak falls",
    ],
    correct: 1,
    feedback: "The concentrated part is held relatively less and travels "
      + "faster (step 5); loading more then forces purity cuts inwards and "
      + "more product goes to the mixed fraction (step 6).",
  },
];
