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

/*---------------------------------------------------------------------------*\
  PC-SAFT -- the chapter's text (handbook form).  The chapter is the
  equation of state of src/thermo/equationOfState/PCSAFT.cpp, one section per
  quantity:

    1. RESIDUAL HELMHOLTZ ENERGY.  The reduced surface and its three terms.
    2. SEGMENT DIAMETER, PACKING FRACTION AND THE HARD CHAIN.
    3. DISPERSION.  The two series, the combining rules, k_ij.
    4. ASSOCIATION.  Wertheim's site fractions, closed to the term.
    5. PRESSURE, DENSITY ROOTS AND FUGACITY COEFFICIENT.
    6. PARAMETER SETS AND THE ASSOCIATION SCHEME.

  EVERY RELATION IS STATED AS THE ENGINE EVALUATES IT, with the file it was
  read in.  The numbers of the worked examples are not typed here: the page's
  arithmetic is gui/src/case/pcSaft.ts, and the engine's results are the
  recorded run gui/src/case/pcSaftRecorded.json (bin/curate/c535_pcsaft_record.py).
  The record parameters of the three fluids are held to the component records
  by gui/tests/pcSaftTheoryTool.test.ts.

  CORRECTIONS KEPT FROM THE PAGE'S EARLIER FORM (2026-09-28, each checked
  against PCSAFT.cpp and the flash20 golden): a dissolved supercritical gas is
  within reach of a gamma-phi calculation with a Henry standard state; a
  missing group pair of UNIFAC makes that one pair athermal and leaves the
  combinatorial term and every other pair; the flash20 comparison is quoted
  from its golden; the engine refuses an unknown scheme and a partial
  parameter trio, and a known scheme paired with the wrong numbers runs.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's first paragraph: its summary. */
export const PCSAFT_OPENING = "PC-SAFT (Gross and Sadowski, 2001) is an equation of state written as a "
  + "reduced residual Helmholtz energy \\(\\tilde{a}(T,\\rho,x)\\) of temperature, number density and "
  + "composition. A component is a chain of \\(m\\) tangent spherical segments of diameter "
  + "\\(\\sigma\\) with a dispersion energy \\(\\varepsilon/k\\); the energy is the sum of a hard-chain "
  + "term, a dispersion term and, for water, alcohols and acids, an association term for the "
  + "hydrogen bond. Pressure, the liquid and the vapour density roots and the fugacity coefficient "
  + "of each component are derivatives of that one function, so a single surface prices both "
  + "phases. Two roots at a given temperature and pressure are two candidate phases; the phase "
  + "equilibrium is the flash's question. The chapter follows the engine's evaluation term by "
  + "term, with n-hexane, water and ethanol as the worked fluids.";

export const PCSAFT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Residual Helmholtz energy",
    body: "An {@activity-coefficient|activity-coefficient} model ({@wilson-equation|Wilson}, {@nrtl|NRTL}, {@uniquac|UNIQUAC}, {@unifac|UNIFAC}, {@cosmo-sac|COSMO-SAC}) builds an excess "
      + "Gibbs energy of the liquid and differentiates it for \\(\\gamma\\); the vapour is priced "
      + "by a separate model, and a dissolved supercritical gas needs a Henry standard state "
      + "within a gamma-phi calculation. An {@equation-of-state|equation of state} is written for the whole fluid. "
      + "PC-SAFT takes the residual Helmholtz energy \\(A^{\\mathrm{res}}\\) of \\(N\\) molecules, the "
      + "difference from the ideal gas at the same \\(T\\), \\(V\\) and composition, in the reduced "
      + "form \\(\\tilde{a} = A^{\\mathrm{res}}/(NkT)\\), a function of the number density "
      + "\\(\\rho = N/V\\) in molecules per cubic metre. A component is a chain of \\(m\\) tangent "
      + "segments, \\(m\\) a fitted shape parameter that need not be an integer; \\(\\sigma\\) is the "
      + "segment diameter and \\(\\varepsilon/k\\) the depth of the attraction between segments. "
      + "The three terms are separable and additive; the engine evaluates the sum in "
      + "PCSAFT.cpp (aRes). The association term is evaluated only when a component record "
      + "carries an association scheme; without one the arithmetic is the hard-chain and "
      + "dispersion sum alone. The engine converts \\(\\sigma\\) from the record's angstrom to metres "
      + "on loading, so that \\(\\rho\\sigma^{3}\\) is dimensionless.",
    formula: String.raw`\tilde{a} \equiv \frac{A^{\mathrm{res}}}{N k T} = \tilde{a}^{\mathrm{hc}} + \tilde{a}^{\mathrm{disp}} + \tilde{a}^{\mathrm{assoc}}`,
    where: [
      { sym: "\\tilde{a}", means: "Reduced residual Helmholtz energy per molecule.", unit: "dimensionless" },
      { sym: "A^{\\mathrm{res}}", means: "Residual Helmholtz energy of the N molecules.", unit: "J" },
      { sym: "N", means: "Number of molecules.", unit: "dimensionless" },
      { sym: "k", means: "Boltzmann constant.", unit: "J/K" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "\\tilde{a}^{\\mathrm{hc}}", means: "Hard-chain term: segments that cannot overlap, tied into chains.", unit: "dimensionless" },
      { sym: "\\tilde{a}^{\\mathrm{disp}}", means: "Dispersion term: the attraction between segments, as a perturbation of the hard chain.", unit: "dimensionless" },
      { sym: "\\tilde{a}^{\\mathrm{assoc}}", means: "Association term: the hydrogen bond, by Wertheim's theory of bonding sites.", unit: "dimensionless" },
    ],
    note: "Source: Gross and Sadowski, Ind. Eng. Chem. Res. 40 (2001) 1244, for the hard chain and "
      + "the dispersion; 41 (2002) 5510, for the association. Engine: "
      + "src/thermo/equationOfState/PCSAFT.cpp.",
  },
  {
    n: 2,
    title: "Segment diameter, packing fraction and the hard chain",
    body: "The segments are soft: the effective diameter \\(d_{i}\\) of component \\(i\\) shrinks "
      + "with temperature from the record's \\(\\sigma_{i}\\), by the factor of the first line. The "
      + "four moments \\(\\zeta_{n}\\) of the segment distribution carry everything the hard-sphere "
      + "mixture needs, and \\(\\eta = \\zeta_{3}\\) is the packing fraction, the fraction of the volume "
      + "filled by segments. The hard-sphere term is the Boublik-Mansoori-Carnahan-Starling-Leland "
      + "expression in the moments; the chain correction subtracts the cost of bonding "
      + "\\(m_{i}-1\\) segments together, weighted by the radial distribution function at contact, "
      + "\\(g_{ii}^{\\mathrm{hs}}\\). The engine evaluates these in PCSAFT.cpp (aRes), with the "
      + "contact value for like segments of diameter \\(d_{i}\\), whose reduced harmonic mean is "
      + "\\(d_{i}/2\\). Chains are freely jointed, so a branched and a linear isomer of the same "
      + "\\(m\\), \\(\\sigma\\) and \\(\\varepsilon\\) are the same substance to the model.",
    formula: String.raw`\begin{aligned}
d_{i} &= \sigma_{i}\left[1 - 0.12\exp\left(-\frac{3\,\varepsilon_{i}}{k T}\right)\right]\\[6pt]
\zeta_{n} &= \frac{\pi}{6}\,\rho\sum_{i} x_{i}\,m_{i}\,d_{i}^{\,n}\qquad (n = 0,1,2,3),\qquad \eta = \zeta_{3}\\[6pt]
g_{ii}^{\mathrm{hs}} &= \frac{1}{1-\zeta_{3}} + \frac{d_{i}}{2}\,\frac{3\,\zeta_{2}}{(1-\zeta_{3})^{2}} + \left(\frac{d_{i}}{2}\right)^{2}\frac{2\,\zeta_{2}^{2}}{(1-\zeta_{3})^{3}}\\[6pt]
\tilde{a}^{\mathrm{hc}} &= \bar{m}\,\tilde{a}^{\mathrm{hs}} - \sum_{i} x_{i}\,(m_{i}-1)\ln g_{ii}^{\mathrm{hs}}
\end{aligned}`,
    where: [
      { sym: "\\pi", means: "The ratio of the circumference of a circle to its diameter.", unit: "dimensionless" },
      { sym: "n", means: "Order of the moment, 0 to 3.", unit: "dimensionless" },
      { sym: "d_{i}", means: "Temperature-dependent segment diameter of component i.", unit: "m" },
      { sym: "\\sigma_{i}", means: "Segment diameter of the component record.", unit: "m" },
      { sym: "\\varepsilon_{i}", means: "Dispersion energy of the segment; the record carries \\(\\varepsilon_{i}/k\\).", unit: "J" },
      { sym: "\\zeta_{n}", means: "Moment n of the segment distribution; \\(\\zeta_{0}\\) to \\(\\zeta_{3}\\).", unit: "m^{n-3}" },
      { sym: "\\rho", means: "Number density of molecules.", unit: "1/m3" },
      { sym: "x_{i}", means: "Mole fraction of component i.", unit: "dimensionless" },
      { sym: "m_{i}", means: "Number of segments in the chain of component i.", unit: "dimensionless" },
      { sym: "\\eta", means: "Packing fraction; the engine's density scan is bounded by 0.74, the closest packing of spheres.", unit: "dimensionless" },
      { sym: "\\zeta_{2}", means: "Second moment of the segment distribution.", unit: "1/m" },
      { sym: "\\zeta_{3}", means: "Third moment, equal to the packing fraction.", unit: "dimensionless" },
      { sym: "g_{ii}^{\\mathrm{hs}}", means: "Radial distribution function of hard spheres at contact.", unit: "dimensionless" },
      { sym: "\\bar{m}", means: "Mean chain length, the mole-fraction average of m_{i}.", unit: "dimensionless" },
      { sym: "\\tilde{a}^{\\mathrm{hs}}", means: "Reduced hard-sphere term in the four moments.", unit: "dimensionless" },
    ],
    note: "Source: Gross and Sadowski (2001), Eqs. 3, 4, 8-10. Engine: PCSAFT.cpp, aRes.",
  },
  {
    n: 3,
    title: "Dispersion",
    body: "The attraction is a perturbation of the hard chain, through two integrals "
      + "\\(I_{1}\\) and \\(I_{2}\\) that Gross and Sadowski fitted as power series of degree six in the "
      + "packing fraction. Their coefficients depend on the mean chain length through "
      + "\\(a_{n} = a_{0n} + \\frac{\\bar{m}-1}{\\bar{m}}a_{1n} + \\frac{\\bar{m}-1}{\\bar{m}}\\frac{\\bar{m}-2}{\\bar{m}}a_{2n}\\) "
      + "and the same for \\(b_{n}\\); the engine carries the three sets of seven universal "
      + "constants of the paper. \\(C_{1}\\) is a compressibility term of the hard chain. The two "
      + "composition averages are double sums over pairs, where the mixture enters, with the "
      + "energy divided by \\(kT\\). The cross parameters follow the Lorentz and Berthelot rules, "
      + "with at most one correction \\(k_{ij}\\) of the energy per binary. A binary with no "
      + "\\(k_{ij}\\) runs at zero and the run announces it: the interaction is then still present, "
      + "through \\(\\sqrt{\\varepsilon_{i}\\varepsilon_{j}}\\) of the two components' own parameters, and "
      + "\\(k_{ij}\\) only corrects that estimate. The engine evaluates the sums in PCSAFT.cpp "
      + "(aRes).",
    formula: String.raw`\begin{aligned}
I_{1} &= \sum_{n=0}^{6} a_{n}(\bar{m})\,\eta^{n},\qquad I_{2} = \sum_{n=0}^{6} b_{n}(\bar{m})\,\eta^{n}\\[6pt]
\tilde{a}^{\mathrm{disp}} &= -2\pi\rho\,I_{1}\,\overline{m^{2}\varepsilon\sigma^{3}} - \pi\rho\,\bar{m}\,C_{1}\,I_{2}\,\overline{m^{2}\varepsilon^{2}\sigma^{3}}\\[6pt]
\overline{m^{2}\varepsilon\sigma^{3}} &= \sum_{i}\sum_{j} x_{i}x_{j}\,m_{i}m_{j}\,\frac{\varepsilon_{ij}}{kT}\,\sigma_{ij}^{3},\qquad
\overline{m^{2}\varepsilon^{2}\sigma^{3}} = \sum_{i}\sum_{j} x_{i}x_{j}\,m_{i}m_{j}\left(\frac{\varepsilon_{ij}}{kT}\right)^{2}\sigma_{ij}^{3}\\[6pt]
\sigma_{ij} &= \tfrac{1}{2}(\sigma_{i}+\sigma_{j}),\qquad \varepsilon_{ij} = \sqrt{\varepsilon_{i}\varepsilon_{j}}\,(1-k_{ij})
\end{aligned}`,
    where: [
      { sym: "I_{1}", means: "First perturbation integral, a series in the packing fraction.", unit: "dimensionless" },
      { sym: "I_{2}", means: "Second perturbation integral.", unit: "dimensionless" },
      { sym: "a_{n}", means: "Coefficient n of the first series, a function of the mean chain length.", unit: "dimensionless" },
      { sym: "b_{n}", means: "Coefficient n of the second series.", unit: "dimensionless" },
      { sym: "\\bar{m}", means: "Mean chain length.", unit: "dimensionless" },
      { sym: "\\eta", means: "Packing fraction of step 2.", unit: "dimensionless" },
      { sym: "\\rho", means: "Number density.", unit: "1/m3" },
      { sym: "C_{1}", means: "Compressibility term of the hard chain, in the packing fraction and the mean chain length.", unit: "dimensionless" },
      { sym: "\\overline{m^{2}\\varepsilon\\sigma^{3}}", means: "Mixture average of the first energy moment.", unit: "m3" },
      { sym: "\\overline{m^{2}\\varepsilon^{2}\\sigma^{3}}", means: "Mixture average of the second energy moment.", unit: "m3" },
      { sym: "x_{i}", means: "Mole fraction.", unit: "dimensionless" },
      { sym: "m_{i}", means: "Chain length of component i.", unit: "dimensionless" },
      { sym: "\\varepsilon_{ij}", means: "Cross dispersion energy of the pair.", unit: "J" },
      { sym: "k", means: "Boltzmann constant.", unit: "J/K" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "\\sigma_{ij}", means: "Cross segment diameter, the arithmetic mean.", unit: "m" },
      { sym: "\\varepsilon_{i}", means: "Dispersion energy of component i.", unit: "J" },
      { sym: "\\sigma_{i}", means: "Segment diameter of component i.", unit: "m" },
      { sym: "x_{j}", means: "Mole fraction of component j.", unit: "dimensionless" },
      { sym: "m_{j}", means: "Chain length of component j.", unit: "dimensionless" },
      { sym: "\\varepsilon_{j}", means: "Dispersion energy of component j.", unit: "J" },
      { sym: "\\sigma_{j}", means: "Segment diameter of component j.", unit: "m" },
      { sym: "k_{ij}", means: "Binary correction of the cross energy; zero when the pair declares none.", unit: "dimensionless" },
    ],
    note: "Source: Gross and Sadowski (2001), Eqs. 16-18. The series were fitted to n-alkane "
      + "data; the engine uses them for every component.",
  },
  {
    n: 4,
    title: "Association",
    body: "The hydrogen bond is directional and is not captured by the dispersion term. "
      + "Wertheim's first-order theory places discrete bonding sites on the segments and "
      + "asks what fraction \\(X^{A}_{i}\\) of the sites of type \\(A\\) on a molecule of component \\(i\\) "
      + "is not bonded. Each associating component carries a bond energy \\(\\varepsilon^{AB}/k\\), a "
      + "bonding volume \\(\\kappa^{AB}\\) and a scheme that gives the number of donor and acceptor "
      + "sites (2B: one of each; 4C: two of each). The site fractions appear on both sides of "
      + "their equation, and the engine solves them by damped {@fixed-point-iteration|successive substitution}, with "
      + "an update blend of one half, to a {@convergence-criterion|tolerance} of \\(10^{-14}\\); a non-converged solution "
      + "stops the run and is reported, never used. For a pure 2B fluid the equation closes "
      + "to a quadratic, \\(\\rho\\Delta X^{2} + X - 1 = 0\\), and the engine's construction-time "
      + "verification compares the iteration with that closed form. Cross association "
      + "between different molecules follows the Wolbach-Sandler rules, as the engine "
      + "implements them: \\(\\varepsilon^{AB}_{ij}\\) the arithmetic mean, and "
      + "\\(\\kappa^{AB}_{ij} = \\sqrt{\\kappa^{AB}_{i}\\kappa^{AB}_{j}}\\,\\big[\\sqrt{\\sigma_{i}\\sigma_{j}}/\\sigma_{ij}\\big]^{3}\\). "
      + "One bond per site, no ring formation and equivalent sites within a class are "
      + "assumed. The engine evaluates \\(\\Delta\\) with \\(\\sigma_{ij}^{3}\\) (PCSAFT.cpp, aAssoc), the "
      + "convention under which the published \\(\\kappa^{AB}\\) were fitted.",
    formula: String.raw`\begin{aligned}
\Delta_{ij} &= g_{ij}^{\mathrm{hs}}\,\sigma_{ij}^{3}\,\kappa^{AB}_{ij}\left[\exp\left(\frac{\varepsilon^{AB}_{ij}}{kT}\right) - 1\right]\\[6pt]
X^{A}_{i} &= \frac{1}{1 + \rho\sum_{j} x_{j}\sum_{B} X^{B}_{j}\,\Delta_{ij}}\\[6pt]
\tilde{a}^{\mathrm{assoc}} &= \sum_{i} x_{i}\left[\sum_{A\in i}\left(\ln X^{A}_{i} - \frac{X^{A}_{i}}{2}\right) + \frac{M_{i}}{2}\right]
\end{aligned}`,
    where: [
      { sym: "\\Delta_{ij}", means: "Association strength between a site on molecule i and a site on molecule j.", unit: "m3" },
      { sym: "g_{ij}^{\\mathrm{hs}}", means: "Hard-sphere contact value of step 2, for the pair.", unit: "dimensionless" },
      { sym: "\\sigma_{ij}", means: "Cross segment diameter.", unit: "m" },
      { sym: "\\kappa^{AB}_{ij}", means: "Bonding volume of the pair.", unit: "dimensionless" },
      { sym: "\\varepsilon^{AB}_{ij}", means: "Bond energy of the pair.", unit: "J" },
      { sym: "k", means: "Boltzmann constant.", unit: "J/K" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "X^{A}_{i}", means: "Fraction of sites of type A on molecule i that are not bonded.", unit: "dimensionless" },
      { sym: "\\rho", means: "Number density.", unit: "1/m3" },
      { sym: "x_{j}", means: "Mole fraction of component j.", unit: "dimensionless" },
      { sym: "X^{B}_{j}", means: "Non-bonded fraction of sites of type B on molecule j.", unit: "dimensionless" },
      { sym: "M_{i}", means: "Number of association sites on a molecule of component i.", unit: "dimensionless" },
      { sym: "x_{i}", means: "Mole fraction of component i.", unit: "dimensionless" },
    ],
    note: "Source: Gross and Sadowski, Ind. Eng. Chem. Res. 41 (2002) 5510; Wertheim's first-order "
      + "thermodynamic perturbation theory. Engine: PCSAFT.cpp, aAssoc.",
  },
  {
    n: 5,
    title: "Pressure, density roots and fugacity coefficient",
    body: "The properties are derivatives of \\(\\tilde{a}\\). The compressibility factor and the "
      + "pressure follow from the derivative with respect to density at fixed temperature and "
      + "composition. The residual {@chemical-potential|chemical potential} of component \\(i\\), and with it its {@fugacity|fugacity} "
      + "coefficient, follows from the derivative of \\(N\\tilde{a}\\) with respect to the amount of "
      + "\\(i\\) at fixed \\(T\\) and \\(V\\). The engine takes both derivatives numerically, by central "
      + "differences of the analytic \\(\\tilde{a}\\) (PCSAFT.cpp, daRes_dRho and the chemical-potential "
      + "derivative; one-sided for a trace component), where the paper's appendix gives analytic "
      + "forms; a verification at construction checks the ideal-gas limit, the {@gibbs-duhem|Gibbs-Duhem} "
      + "identity between \\(\\sum x_{i}\\ln\\varphi_{i}\\) and the residual {@gibbs-energy|Gibbs energy}, and the "
      + "step convergence of \\(\\ln\\varphi\\). At a given \\(T\\) and \\(P\\) the engine scans the packing "
      + "fraction from near zero to 0.74 on 400 intervals for the sign changes of "
      + "\\(P(\\rho) - P\\), refines each by Newton steps, and finds one root or three. The smallest "
      + "density is the vapour-like root and the largest the liquid-like one; the middle root "
      + "has \\(\\partial P/\\partial\\rho < 0\\), is mechanically unstable and is not used. Two roots are "
      + "two candidate phases; the flash decides which phases exist, by equal fugacity of "
      + "every component in the phases it keeps. A state with no root below the closest "
      + "packing is outside the model's domain and the engine reports it.",
    formula: String.raw`\begin{aligned}
Z &= 1 + \rho\left(\frac{\partial\tilde{a}}{\partial\rho}\right)_{T,x},\qquad P = \rho\,k\,T\,Z\\[6pt]
\ln\varphi_{i} &= \frac{\mu_{i}^{\mathrm{res}}}{kT} - \ln Z,\qquad
\frac{\mu_{i}^{\mathrm{res}}}{kT} = \left(\frac{\partial(N\tilde{a})}{\partial N_{i}}\right)_{T,V,N_{j\neq i}}
\end{aligned}`,
    where: [
      { sym: "Z", means: "Compressibility factor.", unit: "dimensionless" },
      { sym: "\\rho", means: "Number density.", unit: "1/m3" },
      { sym: "\\tilde{a}", means: "Reduced residual Helmholtz energy.", unit: "dimensionless" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "x", means: "Composition, held fixed in the derivative.", unit: "dimensionless" },
      { sym: "P", means: "Pressure.", unit: "Pa" },
      { sym: "k", means: "Boltzmann constant.", unit: "J/K" },
      { sym: "\\varphi_{i}", means: "Fugacity coefficient of component i in the phase.", unit: "dimensionless" },
      { sym: "\\mu_{i}^{\\mathrm{res}}", means: "Residual chemical potential of component i per molecule.", unit: "J" },
      { sym: "N", means: "Number of molecules.", unit: "dimensionless" },
      { sym: "N_{i}", means: "Number of molecules of component i.", unit: "dimensionless" },
      { sym: "V", means: "Volume, held fixed in the derivative.", unit: "m3" },
    ],
    note: "Engine: PCSAFT.cpp (solveDensity, daRes_dRho, lnPhi). The vapour-label compressibility "
      + "factor of the figure is the engine's Z of the smallest root.",
  },
  {
    n: 6,
    title: "Parameter sets and the association scheme",
    body: "The three segment parameters and, for an associating fluid, the scheme and the two "
      + "association parameters are one fitted object. The water set of Gross and Sadowski "
      + "(2002) was regressed with water as a 2B molecule, and the engine ships it as 2B; the "
      + "same numbers under a 4C scheme are a different function of the same parameters. The "
      + "engine stops on an unknown scheme and on a partial parameter trio, and a record does "
      + "not say under which scheme its numbers were regressed, so a known scheme paired with "
      + "the wrong numbers runs. The repository's own history holds the case: water curated as "
      + "4C reproduced a pure-fluid density, because a pure fluid can absorb the error into "
      + "its other parameters, while the ethanol-water flash returned a water {@k-value|K-value} of "
      + "0.0044. A mixture witness, here the flash20 case, is the test that reaches the "
      + "scheme; a pure-fluid density is not. The same case measures the distance between a "
      + "prediction with all \\(k_{ij}\\) at zero and a fitted activity model, with the reference "
      + "itself a fit to ethanol-water data and not a measurement at the state.",
    note: "Source of the parameters: the pcsaft block of each component record "
      + "(data/standards/components). The comparison is the recorded run of "
      + "tutorials/steady/flash/flash20_ethanol_water_pcsaft.",
  },
];

/** The limits of the chapter, each titled by the quantity or assumption it bounds. */
export const PCSAFT_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "freely-jointed-chains",
    title: "Freely jointed chains",
    body: "Segments bond at any angle, so isomers that share \\(m\\), \\(\\sigma\\) and "
      + "\\(\\varepsilon/k\\) are the same substance to the model.",
  },
  {
    id: "dispersion-series",
    title: "Dispersion series",
    body: "The universal constants of the two integrals were fitted to n-alkane data and the "
      + "engine applies them to every component. The component parameters were fitted to pure "
      + "{@vapour-pressure|vapour pressure} and liquid density, so a component far from that evidence is an "
      + "extrapolation.",
  },
  {
    id: "association-assumptions",
    title: "Association assumptions",
    body: "One bond per site, rings absent from the theory, equivalent sites within a class, and "
      + "donor-acceptor bonding alone. The scheme and the numbers beside it form one fit.",
  },
  {
    id: "numerical-derivatives",
    title: "Numerical derivatives",
    body: "Z and the fugacity coefficient come from central differences of the analytic residual "
      + "energy. The engine's construction-time check bounds the step error, which the "
      + "verification prints; analytic derivatives are a named follow-up of the engine.",
  },
  {
    id: "pure-fluid-anchors",
    title: "Pure-fluid anchors",
    body: "A reproduced pure liquid density does not validate a mixture equilibrium. Only a "
      + "mixture result tests the cross parameters and the scheme.",
  },
  {
    id: "recorded-runs",
    title: "Recorded runs",
    body: "The liquid-root values, the site fractions and the ethanol-water flash are the "
      + "engine's recorded runs, held with their case and commit; the figure runs the engine "
      + "in the browser for the vapour root. The page's arithmetic covers pure fluids and "
      + "the 2B scheme.",
  },
];

/** The problems at the end of the chapter, each naming the section it rests on. */
export const PCSAFT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-roots", steps: [1],
    q: "What can one PC-SAFT surface give that an activity-coefficient model alone does not?",
    options: [
      "A better liquid activity coefficient only",
      "The liquid and the vapour root, with the density and fugacity of each, from one residual Helmholtz surface",
      "A pure-component vapour pressure with no parameters",
      "A mixture's excess Gibbs energy without binary parameters",
    ],
    correct: 1,
    feedback: "An activity model prices the non-ideality of the liquid and leaves the vapour to "
      + "another model. A residual Helmholtz energy of temperature, density and composition "
      + "gives both roots and both fugacities (Residual Helmholtz energy).",
  },
  {
    id: "m-parameter", steps: [1],
    q: "What is the parameter m of a PC-SAFT component?",
    options: [
      "The number of atoms in the molecule",
      "The molar mass in g/mol",
      "A fitted shape parameter, the number of tangent segments in the chain, which need not be an integer",
      "The number of hydrogen-bonding sites",
    ],
    correct: 2,
    feedback: "Each component is a chain of m segments of diameter sigma with an attraction depth "
      + "epsilon/k. The three numbers are fitted shape and energy parameters and not a count "
      + "of atoms (Residual Helmholtz energy).",
  },
  {
    id: "kij-zero", steps: [3],
    q: "Does k_ij = 0 switch off the attraction between two components?",
    options: [
      "The cross energy becomes zero",
      "The cross energy remains the geometric mean of the two energies; k_ij only corrects it",
      "The attraction of the association term is switched off",
      "Only in the hard-chain term, where the pair enters",
    ],
    correct: 1,
    feedback: "The cross energy is sqrt(eps_i eps_j)(1 - k_ij), so a zero correction leaves the "
      + "estimate of the combining rule (Dispersion).",
  },
  {
    id: "association", steps: [4],
    q: "Why does the model add an association term for water and ethanol?",
    options: [
      "Dispersion alone does not capture the directional hydrogen bond, which Wertheim's theory describes with bonding sites",
      "Because their critical temperatures are too high for the cubic term",
      "Because water and ethanol have non-integer chain lengths",
      "Because dispersion cannot be used for polar molecules",
    ],
    correct: 0,
    feedback: "Much of the physics of water, alcohols and acids is the directional bond. The bond "
      + "energy, the bonding volume and a site scheme give the fraction of each site type "
      + "that is not bonded (Association).",
  },
  {
    id: "three-roots", steps: [5],
    q: "At a given T and P the density scan finds three roots. Which are used?",
    options: [
      "The middle one, because it lies between the two",
      "All three, one phase each",
      "The smallest and the largest, and the pair is the equilibrium",
      "The smallest (vapour-like) and the largest (liquid-like) as candidate phases; the middle one is mechanically unstable",
    ],
    correct: 3,
    feedback: "The middle root has dP/d(rho) below zero and cannot exist. The two outer roots are "
      + "candidates and not an equilibrium: the flash decides which phases exist (Pressure, "
      + "density roots and fugacity coefficient).",
  },
  {
    id: "scheme-4c", steps: [6],
    q: "Water's parameters were fitted with scheme 2B. Is the same set with scheme 4C the same fit?",
    options: [
      "The scheme is only a label, so the fit is the same",
      "The site count and the two association parameters were regressed together; under 4C the association term is a different function of the same numbers",
      "The fit is the same, because water has four sites in reality",
      "The fit differs only because the engine rejects 4C",
    ],
    correct: 1,
    feedback: "The scheme and the numbers beside it are one object. The engine runs a known scheme "
      + "with any numbers, and only a mixture witness shows the difference (Parameter sets "
      + "and the association scheme).",
  },
  {
    id: "pure-density-not-validation", steps: [6],
    q: "A model reproduces a pure liquid's density. Is its mixture equilibrium validated?",
    options: [
      "The density fixes every parameter, so the mixture follows",
      "A pure fluid can absorb an error into its other parameters; only a mixture witness tests the mixture",
      "The mixture is validated when the density error is under 1 %",
      "Density plays no part in the equilibrium, so the check is void",
    ],
    correct: 1,
    feedback: "Water curated as 4C passed a pure-density check while the ethanol-water flash "
      + "returned a water K-value of 0.0044 (Parameter sets and the association scheme).",
  },
];
