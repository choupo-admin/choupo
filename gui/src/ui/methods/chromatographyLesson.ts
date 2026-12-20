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
  The chapter on elution chromatography, as DATA (C535: a handbook chapter
  with a live engine; docs/design/c535-handbook-chapter.md).

  One section per quantity: the column and its equations, the retention time
  and the retention factor, the moments of the peak, the plate number and the
  plate height, the van Deemter equation, the resolution, the purity and the
  recovery of a fraction, the nonlinear isotherm, the recovery at a purity
  target.  Each relation is written as it is evaluated.

  The linear pulse is run by the ENGINE (choupoBatch, fixedBedAdsorber, a
  case the page writes; FixedBedAdsorber.H holds the equations).  The engine
  publishes the outlet histories, the stoichiometric time, the Peclet number,
  the numerical dispersion of its scheme and the mass closure; it computes no
  moment, plate number or resolution.  Those closed forms, the plate model,
  the van Deemter curve and the cut arithmetic are the PAGE's, and so is the
  integration of the column on the Langmuir isotherm:
  gui/src/case/chromatography.ts.  The design record is
  docs/design/chromatography-peaks-and-resolution.md.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const CHROM_OPENING = "In elution chromatography a short injection of a mixture is "
  + "carried through a packed column by a mobile phase, and each solute leaves as a peak at "
  + "its own time.  A solute of retention factor \\(k'\\) (amount held by the stationary "
  + "phase over amount in the mobile phase, at equilibrium) leaves at the retention time "
  + "\\(t_R = t_0(1+k')\\), where \\(t_0\\) is the transit time of the mobile phase.  The "
  + "peak has a standard deviation in time \\(\\sigma_t\\), reported as the plate number "
  + "\\(N = (t_R/\\sigma_t)^2\\) or the plate height \\(H = L/N\\), which varies with the "
  + "interstitial velocity as \\(H = A + B/v + Cv\\) (van Deemter).  Two peaks are separated "
  + "to the resolution \\(R_s = (t_{R,2}-t_{R,1})/(2(\\sigma_1+\\sigma_2))\\).  These "
  + "relations hold on a linear isotherm; at high load the isotherm curves, and the shape "
  + "and the position of a peak depend on the amount injected.  The figure is the engine's "
  + "run of a two-solute pulse through its fixed-bed adsorber, for the column set in the "
  + "controls.";

export const CHROM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Elution column",
    body: "A column of length \\(L\\) is packed with an adsorbent and crossed by a mobile "
      + "phase (the carrier) at a superficial velocity \\(u\\).  A feed holding the solutes "
      + "is admitted for a time \\(t_\\mathrm{inj}\\) and followed by pure carrier.  The "
      + "engine holds no separate chromatography unit: the column is its fixed-bed adsorber "
      + "(`fixedBedAdsorber`, src/unitOperations/batch/FixedBedAdsorber.H), an isothermal "
      + "gas-phase bed with axial dispersion and a linear-{@driving-force|driving-force} uptake, run by "
      + "choupoBatch on a case written by this page.  The injection is the feed composition "
      + "of the bed, set to zero for both solutes at \\(t_\\mathrm{inj}\\) by two recipe "
      + "entries.  Each solute has a linear (Henry) isotherm on a sorbent defined in the "
      + "case, \\(q^* = H\\,p\\), with \\(p\\) the {@partial-pressure|partial pressure} in bar.  Per solute the "
      + "engine integrates a balance over the bed, written on the superficial basis, and an "
      + "uptake equation; the bed is discretised in finite volumes (200 cells here) and the "
      + "inlet face carries the {@flux|flux} \\(u\\,c_\\mathrm{in}\\) exactly, the outlet face no "
      + "dispersive flux (closed, Danckwerts, boundaries).",
    formula: String.raw`\varepsilon\,\frac{\partial c}{\partial t} + \rho_b\,\frac{\partial q}{\partial t} = -u\,\frac{\partial c}{\partial z} + D_\mathrm{ax}\,\frac{\partial^2 c}{\partial z^2}, \qquad \frac{\partial q}{\partial t} = k_\mathrm{LDF}\,(q^* - q), \qquad q^* = H\,p = K_c\,c, \quad K_c = \frac{H\,R\,T}{10^5}`,
    where: [
      { sym: "\\varepsilon", means: "void fraction between the particles (interparticle "
        + "porosity).  The pores of the particles are counted with the solid" },
      { sym: "c", means: "concentration of the solute in the mobile phase", unit: "mol/m3" },
      { sym: "t", means: "time from the start of the injection", unit: "s" },
      { sym: "\\rho_b", means: "bulk density of the packing, per volume of bed; read from "
        + "the sorbent record", unit: "kg/m3" },
      { sym: "q", means: "loading of the adsorbent", unit: "mol/kg" },
      { sym: "u", means: "superficial velocity: volumetric flow over the empty "
        + "cross-section, held constant along the bed", unit: "m/s" },
      { sym: "z", means: "distance from the inlet", unit: "m" },
      { sym: "D_\\mathrm{ax}", means: "axial dispersion coefficient on the superficial "
        + "basis, declared in the case", unit: "m2/s" },
      { sym: "k_\\mathrm{LDF}", means: "{@linear-driving-force|linear-driving-force} constant of the uptake (the engine's kLDF), "
        + "declared per solute", unit: "1/s" },
      { sym: "q^*", means: "loading at equilibrium with the local mobile phase", unit: "mol/kg" },
      { sym: "H", means: "Henry constant of the isotherm, per bar of partial pressure",
        unit: "mol/(kg bar)" },
      { sym: "p", means: "partial pressure of the solute, c R T/10⁵", unit: "bar" },
      { sym: "K_c", means: "slope of the isotherm on the concentration basis, dq*/dc",
        unit: "m3/kg" },
      { sym: "R", means: "gas constant, 8.314462618", unit: "J/(mol K)" },
      { sym: "T", means: "temperature of the bed", unit: "K" },
    ],
    note: "Textbooks write the same balance per volume of mobile phase, with the "
      + "interstitial velocity \\(v = u/\\varepsilon\\), the interstitial dispersion "
      + "coefficient \\(D_L = D_\\mathrm{ax}/\\varepsilon\\) and the particle density "
      + "\\(\\rho_p\\): \\(\\partial c/\\partial t + ((1-\\varepsilon)/\\varepsilon)\\,"
      + "\\rho_p\\,\\partial q/\\partial t = -v\\,\\partial c/\\partial z + D_L\\,"
      + "\\partial^2 c/\\partial z^2\\).  The two forms are identical with "
      + "\\(\\rho_b = (1-\\varepsilon)\\rho_p\\).  The engine takes \\(\\rho_b\\) as data and "
      + "derives \\(\\rho_p\\); a dispersion coefficient taken from a correlation written "
      + "for \\(D_L\\) is multiplied by \\(\\varepsilon\\) before it is declared.  The "
      + "velocity is constant in the flow model used here (`constantVelocity`, the unit's "
      + "default), which is exact for a solute at infinite dilution; the engine books the "
      + "moles this assumption creates or removes as a named carrier make-up stream.",
  },
  {
    n: 2,
    title: "Retention time and retention factor",
    body: "At equilibrium on a linear isotherm a volume of bed holds "
      + "\\(\\varepsilon c\\) of a solute in the mobile phase and \\(\\rho_b K_c c\\) on the "
      + "solid.  The ratio of the two amounts is the retention factor \\(k'\\) (also "
      + "capacity factor).  A molecule advances only while it is in the mobile phase, a "
      + "fraction \\(1/(1+k')\\) of the time, so the band of a solute moves at "
      + "\\(v/(1+k')\\) and crosses the column in the retention time \\(t_R\\).  The "
      + "relation is a mass balance: it holds for any uptake rate and any dispersion, and "
      + "locates the centre (the first moment) of the peak, not its maximum.  Before a run "
      + "the engine prints for each solute a retention factor on the bed-volume basis, "
      + "\\(R_f = \\varepsilon + \\rho_b\\,q^*(c_\\mathrm{in})/c_\\mathrm{in}\\), and the "
      + "{@stoichiometric-time|stoichiometric time} \\(t_\\mathrm{st} = (L/u)\\,R_f\\), published as the KPI "
      + "`t_stoichiometric_<solute>`.  On a linear isotherm \\(R_f = \\varepsilon(1+k')\\) "
      + "and \\(t_\\mathrm{st} = t_R\\); on a curved isotherm \\(R_f\\) is evaluated on the "
      + "chord of the isotherm at the feed concentration, and \\(t_\\mathrm{st}\\) is the "
      + "time of the front of a step, not the retention time of a small pulse.",
    formula: String.raw`k' = \frac{\rho_b K_c}{\varepsilon}, \qquad t_0 = \frac{L}{v} = \frac{\varepsilon L}{u}, \qquad t_R = t_0\,(1+k') = \frac{L}{u}\,(\varepsilon + \rho_b K_c)`,
    where: [
      { sym: "k'", means: "retention factor: moles on the solid over moles in the mobile "
        + "phase, in the same volume of bed, at equilibrium" },
      { sym: "t_0", means: "transit time of a solute the solid does not hold and that does "
        + "not enter the particles (dead time)", unit: "s" },
      { sym: "L", means: "length of the bed", unit: "m" },
      { sym: "v", means: "interstitial velocity, u/ε", unit: "m/s" },
      { sym: "t_R", means: "retention time: first moment of the peak of an infinitely "
        + "short injection", unit: "s" },
    ],
    note: "Convention of the dead time.  Here \\(t_0\\) is referred to the interparticle "
      + "void, so \\(k'\\) counts the fluid in the pores of the particles with the "
      + "stationary phase (the convention of Ruthven, Eq. 8.36).  Liquid chromatography "
      + "measures \\(t_0\\) with a small unretained molecule that enters the pores, on the "
      + "total porosity \\(\\varepsilon_t = \\varepsilon + (1-\\varepsilon)\\varepsilon_p\\) "
      + "(Schmidt-Traub, Eqs. 2.5 and 2.14): the retention time of a solute is the same, "
      + "the dead time longer and the retention factor smaller.  A value of \\(k'\\) is "
      + "comparable between sources only on the same convention.  On the volume basis the "
      + "same slope is \\(K = \\rho_p K_c\\) and \\(k' = ((1-\\varepsilon)/\\varepsilon)K\\).",
  },
  {
    n: 3,
    title: "Moments of the peak",
    body: "The outlet history \\(c(t)\\) of a solute is characterised by its moments.  The "
      + "zeroth moment is the area of the peak, the amount injected over the volumetric "
      + "flow.  The first moment \\(\\mu_1\\) is the mean time of elution.  The second "
      + "central moment \\(\\sigma_t^2\\) is the variance; \\(\\sigma_t\\) is the measure of "
      + "peak width used throughout this chapter.  For the bed equations on a linear "
      + "isotherm the moments follow from the Laplace transform of the equations without "
      + "solving for the peak, and the contributions to the variance add: axial dispersion, "
      + "the finite uptake rate, and the length of the injection.  The engine publishes no "
      + "moments; the page integrates the engine's sampled outlet history by the "
      + "trapezoidal rule and compares the result with the closed forms below, which are "
      + "written for the {@boundary-condition|boundary conditions} of the engine's bed.",
    derivation: [
      { step: "Definitions, applied to the sampled outlet history:",
        eq: String.raw`m_0 = \int_0^\infty c\,\mathrm{d}t, \qquad \mu_1 = \frac{1}{m_0}\int_0^\infty t\,c\,\mathrm{d}t, \qquad \sigma_t^2 = \frac{1}{m_0}\int_0^\infty (t-\mu_1)^2\,c\,\mathrm{d}t` },
      { step: "First moment of a rectangular injection of length t_inj.  The centre of "
          + "the injection enters the bed at t_inj/2:",
        eq: String.raw`\mu_1 = t_R + \frac{t_\mathrm{inj}}{2}` },
    ],
    formula: String.raw`\sigma_t^2 = \left[\frac{2}{\mathrm{Pe}} - \frac{2\,(1-e^{-\mathrm{Pe}})}{\mathrm{Pe}^2}\right] t_R^2 \;+\; \frac{2\,k'\,t_0}{k_\mathrm{LDF}} \;+\; \frac{t_\mathrm{inj}^2}{12}, \qquad \mathrm{Pe} = \frac{v\,L}{D_L} = \frac{u\,L}{D_\mathrm{ax}}`,
    where: [
      { sym: "m_0", means: "zeroth moment: area of the peak", unit: "mol s/m3" },
      { sym: "\\mu_1", means: "first moment: mean time of elution", unit: "s" },
      { sym: "\\sigma_t", means: "standard deviation of the peak in time; its square is "
        + "the second central moment", unit: "s" },
      { sym: "t_\\mathrm{inj}", means: "length of the injection", unit: "s" },
      { sym: "\\mathrm{Pe}", means: "{@peclet-number|Péclet number} of the bed.  The engine publishes "
        + "u L/D_ax as the KPI `Pe`" },
      { sym: "e", means: "base of the natural logarithm" },
      { sym: "D_L", means: "axial dispersion coefficient on the interstitial basis, "
        + "D_ax/ε", unit: "m2/s" },
    ],
    note: "Three points differ from the usual textbook statement.  (1) Boundary "
      + "conditions: Ruthven (Eqs. 8.37 and 8.40) and Nicoud (Table 2.4) print the "
      + "dispersion term for an open column, \\((2/\\mathrm{Pe})\\,t_R^2\\); the bracket "
      + "above is the result for closed ends, which are the engine's, and tends to "
      + "\\(2/\\mathrm{Pe}\\) at large \\(\\mathrm{Pe}\\).  (2) Numerical dispersion: the "
      + "case of this page declares the first-order upwind convection scheme, whose "
      + "truncation error acts as an additional dispersion \\(D_\\mathrm{num} = v\\,"
      + "\\Delta z/2\\) on the interstitial basis, with \\(\\Delta z\\) the cell length.  "
      + "The engine announces it and publishes it as the KPI `D_numerical`.  The comparison "
      + "with the engine's peaks is made with \\(D_L + D_\\mathrm{num}\\) in the Péclet "
      + "number.  The unit's default scheme (van Leer, second order) carries no such "
      + "first-order term.  (3) The uptake term \\(2k't_0/k_\\mathrm{LDF}\\) is that of the "
      + "linear-driving-force model; film and intraparticle diffusion enter only through "
      + "\\(k_\\mathrm{LDF}\\).",
  },
  {
    n: 4,
    title: "Plate number and plate height",
    body: "The plate number \\(N\\) reports the width of a peak relative to its retention "
      + "time, and the plate height \\(H\\) (height equivalent to a theoretical plate, "
      + "HETP) is the column length per plate.  Both are defined on the moments, with the "
      + "contribution of the injection removed.  The name comes from the plate model of "
      + "Martin and Synge: the column is divided into \\(N\\) equal well-mixed cells in "
      + "each of which the two phases are at equilibrium.  The response of that cascade to "
      + "a pulse is the gamma (Erlang) density of mean \\(t_R\\) and variance "
      + "\\(t_R^2/N\\), which is skewed, with a tail, at small \\(N\\) and tends to the "
      + "normal (Gaussian) density of the same mean and variance as \\(N\\) grows.  The "
      + "plate is not a physical object: \\(N\\) differs from solute to solute on the same "
      + "column and changes with the velocity.  The area of a peak is independent of "
      + "\\(N\\), so the height of a Gaussian peak is \\(m_0/(\\sigma_t\\sqrt{2\\pi})\\) and "
      + "grows as \\(\\sqrt{N}/t_R\\).",
    derivation: [
      { step: "Response of N equal well-mixed plates in series to a unit pulse (plate "
          + "model):",
        eq: String.raw`\frac{c(t)}{m_0} = \left(\frac{N}{t_R}\right)^{N} \frac{t^{N-1}}{\Gamma(N)} \exp\!\left(-\frac{N t}{t_R}\right)` },
      { step: "Limit of large N: the normal density of the same mean and variance:",
        eq: String.raw`\frac{c(t)}{m_0} \approx \frac{1}{\sigma_t\sqrt{2\pi}} \exp\!\left(-\frac{(t-t_R)^2}{2\sigma_t^2}\right), \qquad \sigma_t = \frac{t_R}{\sqrt{N}}` },
    ],
    formula: String.raw`N = \frac{t_R^2}{\sigma_t^2 - t_\mathrm{inj}^2/12}, \qquad H = \frac{L}{N}, \qquad t_R = \mu_1 - \frac{t_\mathrm{inj}}{2}`,
    where: [
      { sym: "N", means: "plate number of the column for one solute" },
      { sym: "H", means: "plate height (HETP)", unit: "m" },
      { sym: "\\Gamma", means: "gamma function; Γ(N) = (N−1)! for an integer N" },
      { sym: "\\pi", means: "the number π" },
    ],
    note: "For a Gaussian peak the same number is obtained from the width at the base, "
      + "\\(N = 16\\,(t_R/w_b)^2\\) with \\(w_b = 4\\sigma_t\\), or from the width at half "
      + "height, \\(N = 5.54\\,(t_R/w_h)^2\\) with \\(w_h = 2.355\\,\\sigma_t\\).  These are "
      + "the forms applied to a recorded chromatogram; on a skewed peak they differ from "
      + "the moment definition, which is the one used here.  With the first-order upwind "
      + "scheme each cell of the engine's grid acts as one more well-mixed plate, so the "
      + "plate height of the engine's peaks exceeds the physical one by about one cell "
      + "length \\(\\Delta z\\).",
  },
  {
    n: 5,
    title: "Plate height and velocity: the van Deemter equation",
    body: "Three mechanisms broaden a band and their contributions to the plate height "
      + "add.  Eddy dispersion (different flow paths round the particles) gives a term "
      + "independent of the velocity.  Axial molecular diffusion acts for the residence "
      + "time and gives a term inversely proportional to the velocity.  The resistance to "
      + "mass transfer between the phases gives a term proportional to the velocity.  The "
      + "sum has a minimum at an optimum velocity.  The engine's bed carries two "
      + "parameters, a constant \\(D_\\mathrm{ax}\\) and the constant \\(k_\\mathrm{LDF}\\); it evaluates "
      + "no van Deemter equation.  For a long column (\\(\\mathrm{Pe} \\gg 1\\)) the "
      + "moments of the preceding section give \\(H = 2D_L/v + 2k'v/(k_\\mathrm{LDF}(1+k')^2)\\).  The "
      + "page obtains the three terms by computing the declared dispersion coefficient "
      + "from a molecular part and a flow part, \\(D_L = \\gamma D_m + \\lambda d_p v\\), "
      + "at the velocity of the run, and declares \\(D_\\mathrm{ax} = \\varepsilon D_L\\).",
    derivation: [
      { step: "Plate height of a long column from the moments, with the dispersion "
          + "coefficient split into its two parts:",
        eq: String.raw`H = \frac{2 D_L}{v} + \frac{2 k'}{k_\mathrm{LDF}\,(1+k')^2}\, v, \qquad D_L = \gamma\, D_m + \lambda\, d_p\, v` },
      { step: "The three coefficients in terms of the parameters of the bed:",
        eq: String.raw`A = 2\lambda d_p, \qquad B = 2\gamma D_m, \qquad C = \frac{2k'}{k_\mathrm{LDF}\,(1+k')^2}` },
    ],
    formula: String.raw`H = A + \frac{B}{v} + C\,v, \qquad v_\mathrm{opt} = \sqrt{\frac{B}{C}}, \qquad H_\mathrm{min} = A + 2\sqrt{BC}`,
    where: [
      { sym: "\\gamma", means: "obstruction factor of the packing for axial diffusion; "
        + "0.7 on this page, inside the published range 0.5 to 1" },
      { sym: "D_m", means: "molecular diffusivity of the solute in the mobile phase",
        unit: "m2/s" },
      { sym: "\\lambda", means: "eddy-dispersion factor; 0.5 on this page (a particle "
        + "Péclet number v d_p/D_L of 2 at high velocity), on the low side of the "
        + "published values for packed columns" },
      { sym: "d_p", means: "particle diameter", unit: "m" },
      { sym: "A", means: "eddy-dispersion term", unit: "m" },
      { sym: "B", means: "axial-diffusion coefficient", unit: "m2/s" },
      { sym: "C", means: "{@mass-transfer-coefficient|mass-transfer coefficient}", unit: "s" },
      { sym: "v_\\mathrm{opt}", means: "interstitial velocity of the minimum plate height",
        unit: "m/s" },
      { sym: "H_\\mathrm{min}", means: "minimum plate height", unit: "m" },
    ],
    note: "In the equation of van Deemter, Zuiderweg and Klinkenberg the coefficient "
      + "\\(C\\) is built from the film and the intraparticle diffusion resistances; here "
      + "it is the linear-driving-force form, in which those resistances are lumped into "
      + "\\(k_\\mathrm{LDF}\\).  The coefficient depends on the solute through \\(k'\\) and is largest at "
      + "\\(k' = 1\\).  At a finite Péclet number the closed-end bracket of the variance "
      + "makes the plate height of the column slightly smaller than the long-column sum.",
  },
  {
    n: 6,
    title: "Resolution",
    body: "The resolution \\(R_s\\) of two adjacent peaks is the distance between their "
      + "centres over the mean of their base widths, each taken as \\(4\\sigma_t\\).  At "
      + "\\(R_s = 1\\) the centres of two equal Gaussian peaks are four standard deviations "
      + "apart and about 2.3 % of each lies beyond the midpoint; at \\(R_s = 1.5\\), the usual "
      + "criterion of baseline resolution, they are six standard deviations apart and "
      + "about 0.13 % of each lies beyond the midpoint.  The selectivity \\(\\alpha\\) is the "
      + "ratio of the two retention factors.  Written in \\(N\\), \\(\\alpha\\) and "
      + "\\(k'\\) (the fundamental resolution equation), the resolution is proportional to "
      + "\\(\\sqrt{N}\\), hence to \\(\\sqrt{L}\\) at a given velocity; to "
      + "\\((\\alpha-1)/\\alpha\\); and to \\(k'_2/(1+k'_2)\\), which approaches 1 once "
      + "\\(k'_2\\) exceeds a few units.  The page evaluates the definition on the moments "
      + "of the closed forms and on the moments of the engine's peaks; the engine "
      + "publishes no resolution.",
    formula: String.raw`\alpha = \frac{k'_2}{k'_1}, \qquad R_s = \frac{t_{R,2}-t_{R,1}}{2\,(\sigma_1+\sigma_2)} \;\approx\; \frac{\sqrt{N_2}}{4}\,\frac{\alpha-1}{\alpha}\,\frac{k'_2}{1+k'_2}`,
    where: [
      { sym: "\\alpha", means: "selectivity: retention factor of the later peak over that "
        + "of the earlier one, so α > 1" },
      { sym: "k'_1", means: "retention factor of the earlier peak" },
      { sym: "k'_2", means: "retention factor of the later peak" },
      { sym: "R_s", means: "resolution of the pair" },
      { sym: "t_{R,1}", means: "retention time of the earlier peak", unit: "s" },
      { sym: "t_{R,2}", means: "retention time of the later peak", unit: "s" },
      { sym: "\\sigma_1", means: "standard deviation of the earlier peak", unit: "s" },
      { sym: "\\sigma_2", means: "standard deviation of the later peak", unit: "s" },
      { sym: "N_2", means: "plate number of the later peak" },
    ],
    note: "The fundamental form (Schmidt-Traub, Eq. 2.26) assigns the width and the "
      + "plate number of the later peak to both peaks, and is therefore an approximation "
      + "of the definition; Wankat's Eq. 17-83 takes one plate number for both and is "
      + "exact in that case.  The resolution computed from the engine's peaks is lower "
      + "than that of the closed forms by the numerical dispersion of its first-order "
      + "grid, which is a large share of the variance on a long bed.",
  },
  {
    n: 7,
    title: "Purity and recovery of a fraction",
    body: "Two products are collected by dividing the outlet in time.  With one cut at "
      + "\\(t_c\\), the first fraction is what leaves before the cut and the second what "
      + "leaves after.  The {@purity|purity} of a fraction is the amount of its product over the "
      + "total amount of solutes in it; the {@recovery|recovery} is the amount of its product in the "
      + "fraction over the amount injected.  For Gaussian peaks the amounts are error "
      + "functions of the cut time; for a sampled outlet history the page integrates by "
      + "the trapezoidal rule.",
    formula: String.raw`F_i(t_c) = \frac{1}{2}\left[1 + \operatorname{erf}\!\left(\frac{t_c - \mu_{1,i}}{\sigma_i\sqrt{2}}\right)\right], \qquad P_1 = \frac{n_1 F_1}{n_1 F_1 + n_2 F_2}, \qquad P_2 = \frac{n_2 (1-F_2)}{n_1 (1-F_1) + n_2 (1-F_2)}`,
    where: [
      { sym: "F_i", means: "fraction of solute i eluted before the cut" },
      { sym: "F_1", means: "that fraction for solute 1: its recovery in the first fraction" },
      { sym: "F_2", means: "that fraction for solute 2; its recovery in the second fraction "
        + "is 1 − F_2" },
      { sym: "t_c", means: "cut time", unit: "s" },
      { sym: "\\mu_{1,i}", means: "first moment of the peak of solute i", unit: "s" },
      { sym: "\\sigma_i", means: "standard deviation of the peak of solute i", unit: "s" },
      { sym: "P_1", means: "purity of the first fraction in solute 1" },
      { sym: "P_2", means: "purity of the second fraction in solute 2" },
      { sym: "n_1", means: "amount of solute 1 injected", unit: "mol" },
      { sym: "n_2", means: "amount of solute 2 injected", unit: "mol" },
    ],
    note: "The page injects equal amounts of the two solutes.  The cut is placed "
      + "initially where the two centres are the same number of standard deviations away, "
      + "\\(t_c = (\\mu_{1,1}\\sigma_2 + \\mu_{1,2}\\sigma_1)/(\\sigma_1+\\sigma_2)\\).",
  },
  {
    n: 8,
    title: "Overloading: the nonlinear isotherm",
    body: "The preceding relations assume a linear isotherm, on which the shape of a peak "
      + "is independent of the amount injected (analytical conditions).  A preparative "
      + "column is loaded until the isotherm curves (concentration overload).  On a "
      + "{@langmuir-isotherm|Langmuir} isotherm the slope \\(\\mathrm{d}q^*/\\mathrm{d}c\\) falls with "
      + "concentration, so the concentrated part of a band is retained less and travels "
      + "faster than the dilute part: the front steepens into a shock layer, the rear "
      + "spreads into a tail, and the first moment decreases as the load increases.  "
      + "Solutes injected together compete for the same sites, and each lowers the loading "
      + "of the other.  Volume overload is distinct: a long injection widens a peak on a "
      + "linear isotherm as well, by \\(t_\\mathrm{inj}^2/12\\) in variance.  No closed "
      + "form gives the overloaded peaks.  The page integrates the two bed equations of "
      + "the first section in concentration units with the competitive Langmuir isotherm, "
      + "on 100 finite-volume cells with a second-order (van Leer) face value, at constant "
      + "velocity.  This integration is the page's own, not a run of the engine.  The load "
      + "is measured by \\(b_2\\,c_\\mathrm{inj}\\): about 0.01 is analytical; near 1 the "
      + "isotherm is far from linear.",
    formula: String.raw`q^*_i = \frac{q_\mathrm{max}\, b_i\, c_i}{1 + \sum_j b_j c_j}, \qquad b_i = \frac{K_{c,i}}{q_\mathrm{max}}, \qquad \left.\frac{\mathrm{d}q^*_i}{\mathrm{d}c_i}\right|_{c \to 0} = K_{c,i}`,
    where: [
      { sym: "q^*_i", means: "loading of solute i at equilibrium", unit: "mol/kg" },
      { sym: "q_\\mathrm{max}", means: "saturation capacity of the adsorbent, the same for both "
        + "solutes (the condition of thermodynamic consistency of the competitive Langmuir "
        + "model)", unit: "mol/kg" },
      { sym: "b_i", means: "Langmuir affinity of solute i", unit: "m3/mol" },
      { sym: "c_i", means: "concentration of solute i in the mobile phase", unit: "mol/m3" },
      { sym: "b_j", means: "affinity of each solute j competing for the sites", unit: "m3/mol" },
      { sym: "c_j", means: "concentration of each solute j", unit: "mol/m3" },
      { sym: "K_{c,i}", means: "slope of the isotherm of solute i at zero concentration, "
        + "the K_c of the linear sections", unit: "m3/kg" },
    ],
    note: "The engine's fixed bed evaluates the competitive Langmuir isotherm of a "
      + "catalogued adsorbent on partial pressures, for a gas.  The integration on this "
      + "page is written on concentrations, the form of a liquid column, for which the "
      + "constant velocity is a good assumption; in a gas at this load the velocity would "
      + "fall as the solid takes up solute (the sorption effect).  With equal amounts of "
      + "the two solutes the integration shows the mutual lowering of the loadings; the "
      + "displacement of the earlier solute needs a feed dominated by the later one, and "
      + "the tag-along plateau a feed dominated by the earlier one.",
  },
  {
    n: 9,
    title: "Recovery at a purity target",
    body: "At a purity target the overlapping part of the two bands belongs to neither "
      + "product.  The first product is collected from the start to the latest cut that "
      + "keeps the first fraction at the target, the second from the earliest cut that "
      + "keeps the second fraction at the target to the end, and the middle fraction is "
      + "recycled or discarded.  As the load increases the amount injected rises in "
      + "proportion while the bands widen and overlap, so the recovery at the target "
      + "falls; the amount of product recovered per injection, the product of the two, "
      + "passes through a maximum or levels off.  The page integrates the column at seven "
      + "loads for the injection length and the column of the controls and reports both.",
    note: "The table gives no optimum load.  The economic optimum depends on the cycle "
      + "time, the cost of the mobile phase, the treatment of the middle fraction and the "
      + "cost of the column, none of which is part of this chapter.",
  },
];

export const CHROM_LIMITS: readonly LessonLimit[] = [
  {
    id: "no-liquid-route",
    title: "Liquid chromatography",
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
    title: "Constant velocity",
    body: "Both the engine's bed (in the mode used here) and the page's "
      + "integration hold the fluid velocity constant.  For a dilute gas "
      + "pulse that is a good closure, and the engine books the small "
      + "difference as a named carrier make-up stream.  For a concentrated "
      + "gas pulse it is not: the gas would slow down as the solid takes "
      + "solute up (the sorption effect).  The overloaded column is to be read "
      + "as a liquid column, where the assumption holds.",
  },
  {
    id: "isothermal",
    title: "Isothermal column",
    body: "No heat of adsorption warms the band; at high load in a gas this "
      + "would change the isotherm under the peak.",
  },
  {
    id: "competition",
    title: "Competitive Langmuir isotherm with one capacity",
    body: "The overloaded peaks compete through the competitive Langmuir "
      + "isotherm with the same saturation capacity for both solutes; a "
      + "switch turns the competition off, which isolates its effect.  Real "
      + "mixtures may follow neither: what the page shows is the model's, "
      + "not a measurement's.  It injects equal amounts of the two solutes, "
      + "so it shows the mutual lowering of the loadings and the earlier "
      + "peaks, not the tag-along plateau, which needs a feed dominated by "
      + "the earlier solute.",
  },
  {
    id: "lumped-rates",
    title: "One rate constant and one dispersion coefficient",
    body: "The uptake is a linear driving force with one k_LDF per solute, and "
      + "the dispersion one coefficient computed from d_p and D_m with fixed "
      + "factors (γ = 0.7, λ = 0.5).  Film and intraparticle diffusion are "
      + "not resolved separately.  γ lies in the published range; λ = 0.5 is "
      + "an optimistic packing, so the page's peaks are somewhat "
      + "narrower than a real column's would be.  Neither is fitted.",
  },
  {
    id: "not-covered",
    title: "Subjects outside the chapter",
    body: "Gradient elution, extra-column broadening (injector, connections, "
      + "detector), column overload of the detector, temperature "
      + "programming, and the simulated moving bed.  The injection is a "
      + "perfect rectangle at the column inlet.",
  },
  {
    id: "plate-forms",
    title: "Other forms of the plate number",
    body: "For a Gaussian, N = (t_R/σ_t)² is the same number as the "
      + "textbook N = 16 (t_R/w_b)² from the base width w_b = 4σ_t, or "
      + "N = 5.54 (t_R/w_h)² from the width at half height, "
      + "w_h = 2.355σ_t.",
  },
  {
    id: "engine-convention",
    title: "Quantities printed by the engine and the dead-time convention",
    body: "The engine prints, before it runs, the retention factor "
      + "R_f = ε + ρ_b q*/c_in and the stoichiometric time t_st = (L/u) R_f "
      + "of a step; for a straight isotherm R_f = ε(1 + k') and t_st is "
      + "t_R.  Here t_0 is the time of a molecule that cannot enter the "
      + "pores, so k' is measured against the interparticle void.  Liquid "
      + "chromatography usually takes t_0 from a small unretained molecule "
      + "that does enter the pores: the retention time is the same, the "
      + "dead time is longer and the k' smaller (details under the "
      + "sources).",
  },
  {
    id: "numerical-dispersion",
    title: "Numerical schemes behind the peaks",
    body: "The case this page hands the engine declares a first-order "
      + "upwind scheme (`convectionScheme upwind;` -- the engine's default "
      + "is a second-order van Leer scheme, which adds no such term), and "
      + "that scheme spreads a band by itself: each cell behaves like one "
      + "more well-mixed plate, adding a plate height of one cell, Δz.  The "
      + "page lists that share separately beside the physical ones, so the "
      + "engine's peaks are compared with the theory on the same basis; its own "
      + "integrator uses a second-order scheme whose share is much smaller.  "
      + "The particle-level terms of the original van Deemter paper (film "
      + "and intraparticle diffusion) are lumped into k_LDF, as the engine lumps "
      + "them.  The page's integration of the overloaded column uses the "
      + "same two bed equations as the engine, with the Langmuir q* in "
      + "place of the straight line, on a second-order finite-volume grid; "
      + "the example shows its mass balance and repeats the run on a grid "
      + "twice as fine on request.  The fundamental resolution form takes the later "
      + "peak's plate count and width for both peaks; the page shows it "
      + "beside the exact expression, so the size of that approximation "
      + "is on the page.",
  },
  {
    id: "sources",
    title: "Sources and conventions behind the numbers",
    body: "Plate model, N slices: Martin and Synge (1941), whose tail areas "
      + "at 1, 2 and 3 standard deviations (15.9 %, 2.27 %, 0.13 %) are the "
      + "overlaps quoted under Resolution.  Plate height: van Deemter, Zuiderweg "
      + "and Klinkenberg (1956), whose labyrinth factor lies between 0.5 "
      + "and 1 (p. 281) and whose fitted eddy factors run from 0 to 8 "
      + "(p. 282); Nicoud puts the plate height of a well-packed column "
      + "near two particle diameters (λ ≈ 1), and Wankat's correlation "
      + "(Eq. 17-61) gives λ between about 1 and 2 at liquid "
      + "{@reynolds-number|Reynolds numbers}, so the page's λ = 0.5 is on the low side.  Porosity: the "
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

/** The problems at the end of the chapter.  Optional; the ids are kept from
 *  the page's earlier form. */
export const CHROM_QUIZ: readonly QuizQuestion[] = [
  {
    id: "band-speed", steps: [2],
    q: "Why does a solute retained by the stationary phase elute later than the mobile phase?",
    options: [
      "It advances only while it is in the mobile phase, a fraction 1/(1 + k') of the time",
      "The stationary phase lowers the velocity of the mobile phase",
      "It is consumed and formed again along the column",
      "Axial diffusion carries it towards the inlet",
    ],
    correct: 0,
    feedback: "The band moves at v/(1 + k'), so t_R = t_0 (1 + k'): a mass balance, "
      + "independent of the uptake rate and of the dispersion.",
  },
  {
    id: "gaussian", steps: [4],
    q: "Why is the peak of a column of large plate number close to a Gaussian?",
    options: [
      "The detector smooths the signal",
      "The response of N well-mixed plates in series tends to the normal density as N grows",
      "The injection is Gaussian",
      "Molecular diffusion always gives a Gaussian profile",
    ],
    correct: 1,
    feedback: "The plate model gives the gamma density of mean t_R and variance t_R²/N, "
      + "skewed at small N; the area is independent of N.",
  },
  {
    id: "van-deemter", steps: [5],
    q: "Which contribution to the plate height decreases as the velocity increases?",
    options: [
      "Eddy dispersion",
      "Axial molecular diffusion, which acts for the residence time",
      "Resistance to mass transfer",
      "All three",
    ],
    correct: 1,
    feedback: "The eddy term A is independent of the velocity, B/v decreases and C v "
      + "increases; their sum has a minimum at v = (B/C)^(1/2).",
  },
  {
    id: "selectivity-vs-length", steps: [6],
    q: "The resolution of a pair is 0.9 on a column of length L. According to the fundamental resolution equation, which change at the same velocity brings it closest to 1.8?",
    options: [
      "A column of length 2 L",
      "A column of length 4 L, or a stationary phase that doubles (α − 1)/α",
      "An injection half as long",
      "A retention factor of the later peak raised from 10 to 20",
    ],
    correct: 1,
    feedback: "The plate number enters as its square root, so four times the length "
      + "doubles the resolution, while (α − 1)/α enters directly: from α = 1.1 to 1.2 the "
      + "factor rises from 0.091 to 0.167.  At k' = 10 the factor k'/(1 + k') is already "
      + "0.91.",
  },
  {
    id: "overload", steps: [8, 9],
    q: "What happens to the peaks of a column loaded until the Langmuir isotherm curves?",
    options: [
      "They remain Gaussian",
      "The front steepens, the rear tails, the first moment decreases and the bands overlap more",
      "The retention time is unchanged",
      "The area of each peak decreases",
    ],
    correct: 1,
    feedback: "The slope of the isotherm falls with concentration, so the concentrated "
      + "part of a band travels faster than the dilute part.  At a purity target the "
      + "overlap lowers the recovery of both products.",
  },
];
