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
  The BATCH MEMBRANE lesson, as DATA -- concentrating and washing a vessel
  behind an ultrafiltration or nanofiltration membrane.

  It is a DIFFERENT lesson from the spiral-wound module's steady page.  A
  module at steady state has an operating point; a batch rig has a HISTORY,
  and every classical result a student is taught about one -- the exponential
  washout, the power law of a concentration, the loss over a concentrate-then-
  wash schedule -- is an integral taken with the rejection held constant.  This
  page runs the engine, which holds nothing constant, and puts the two side by
  side.

  EVERY CLAIM ABOUT THE ENGINE BELOW WAS READ IN THE SOURCE BEFORE IT WAS
  WRITTEN, never from memory:

    the unit, its model and its scope     src/unitOperations/batch/
                                            BatchDiafilter.H:31-183
    the two modes are the make-up ratio
      at 0 and at 1; a third word refused BatchDiafilter.cpp:191-199
    the ONE line that differs (Q_d)       BatchDiafilter.cpp:556
    a recipe sets any ratio from 0 to 1;
      outside it, refused by name         BatchDiafilter.cpp:843-885
    the solute balance                    BatchDiafilter.cpp:647-655
    the solvent line, each liquid at
      its own density                     BatchDiafilter.cpp:657-660
    the permeated volume is a STATE,
      not a re-quadrature                 BatchDiafilter.cpp:664,
                                          BatchDiafilter.H:375-380
    diavolumes = integral Q_d/V dt, a
      state too; 0 in concentration
      mode (published in both)            BatchDiafilter.cpp:675
    concentrationFactor = V_0/V           BatchDiafilter.cpp:990
    R_0 taken from THIS run at t = 0      BatchDiafilter.cpp:807-811
    R_obs published at every instant      BatchDiafilter.cpp:975-978
    washoutActual_/washoutIdeal_,
      published where solvent entered     BatchDiafilter.cpp:1058-1070
    k_film REQUIRED, refused by name      BatchDiafilter.cpp:134-142
    rho from the package; typed refused   BatchDiafilter.cpp:145-148, 364-399
    Hermia's laws; `standard`/`complete`
      refused rather than approximated    BatchDiafilter.cpp:155-171
    the `reason` is REQUIRED              BatchDiafilter.cpp:175-187
    the permeance in series                BatchDiafilter.cpp:493-513
    the flux residual J_w = A_w(dP - dpi) SolutionDiffusion.cpp:133
    dpi summed over the WALL and the
      permeate, per solute                SolutionDiffusion.cpp:106-119
    the solute flux B_s (c_m - c_p)       SolutionDiffusion.cpp:181
    the wall has ONE home                 membrane/massTransfer/
                                            Polarisation.H:41-46
    the pump work is NOT ledgered         BatchDiafilter.cpp:1126-1142

  SOURCES cited to the reader, each already carried in the tree at the line
  given:
    Hermia, J., Trans. IChemE 60 (1982) 183-187
                                          BatchDiafilter.H:157-158
    Schock, G. & Miquel, A., Desalination 64 (1987) 339
                                          massTransfer/SchockMiquel.H:37
    Geraldes, V. & Afonso, M.D., J. Membr. Sci. 300 (2007) 20-27
                                          massTransfer/Polarisation.H:43
    Ng, P., Lundblad, J. & Mitra, G., "Optimization of Solute Separation by
      Diafiltration", Separation Science 11(5) (1976) 499-502,
      doi:10.1080/01496397608085339 -- the ONLY citation on this page that is
      NOT already in the tree.  It reaches a READER in exactly one place,
      step 7's note; the other two occurrences are source comments (this
      header and batchMembraneMath.ts's scanWashOptimum docstring), and a
      test pins the reader-facing count at one.  Note the JOURNAL NAME: in
      1976 it was `Separation Science`; it became `Separation Science and
      Technology` from volume 12 (1977), so anything citing volume 11 under
      the later name has back-filled it.
    Millipore Technical Brief, "Protein Concentration and Diafiltration by
      Tangential Flow Filtration", Lit. No. TB032, Rev. C, 06/03, 03-117,
      (c) 2003 Millipore Corporation, Billerica, MA -- the citation is
      transcribed from the document's own back cover, which is the only place
      it states a number or a year.  It is the source of steps 8 and 9: the
      graphical construction for the diafiltration optimum (p. 12, figures 12
      and 13) and the governing group ln VCF + N with its worked example
      (p. 6, figure 6).  It is a COPYRIGHTED technical brief: the equations
      and the method are implemented and cited, no sentence of it is
      reproduced, and every number this page prints from its worked example
      is recomputed from the formula in batchMembraneMath.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonLimit, LessonStep, SymbolGloss };

/** The chapter's first paragraph: its summary. */
export const BATCH_MEMBRANE_OPENING = "A batch membrane rig charges a vessel with a volume \\(V_0\\) of "
  + "solution, applies a transmembrane pressure and withdraws permeate; every quantity of interest "
  + "(the retentate volume \\(V\\), the bulk concentrations \\(c_i\\), the water flux \\(J_w\\) and "
  + "the {@rejection|observed rejection} \\(R_i\\)) is a function of time.  Two operations are run: "
  + "concentration, in which nothing is added and the vessel shrinks, and constant-volume "
  + "diafiltration, in which clean solvent is added at the permeate rate.  The two differ in "
  + "one term of the volume balance, the diafiltrate rate \\(Q_d\\), and each has its own "
  + "dimensionless clock: the volume concentration factor \\(\\mathrm{VCF} = V_0/V\\) and the "
  + "number of diavolumes \\(N\\).  With the rejection \\(R\\) held constant the retained "
  + "fraction of a solute is \\(\\exp(-(1-R)N)\\) in a wash and \\(\\mathrm{VCF}^{-(1-R)}\\) in a "
  + "concentration, and the product lost by concentrating and then washing depends on \\(\\ln "
  + "\\mathrm{VCF} + N\\) alone.  The observed rejection is not constant, because the flux, the "
  + "wall concentration and the osmotic pressure change as the vessel composition changes; the "
  + "chapter therefore sets each closed form beside the trajectory of Choupo's batch diafilter, "
  + "which publishes \\(R\\) at every instant.  The figure below is that run, for the mode, the "
  + "membrane and the rig values set in the controls; units are SI except the flux, in "
  + "L/(m²·h).";

export const BATCH_MEMBRANE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "State variables of a batch membrane run",
    body: "A spiral-wound module at {@steady-state|steady state} has one operating point: a feed enters, a "
      + "permeate and a retentate leave, and the numbers do not change.  A laboratory or pilot "
      + "rig is operated differently.  A vessel is charged, a pressure is applied across the "
      + "membrane, and every quantity is a function of time from the first second.  The "
      + "state of the run is therefore a trajectory, and the classical results of the following "
      + "sections are integrals of that trajectory taken with one of its quantities held "
      + "constant.",
    formula: String.raw`\begin{aligned}
& V(t) \qquad c_i(t) \qquad J_w(t) \qquad R_i(t)\\
& \text{one run} \longrightarrow \text{one trajectory}
\end{aligned}`,
    where: [
      { sym: "V", means: "the volume of liquid in the vessel, the retentate", unit: "m3" },
      { sym: "t", means: "time since the pressure was applied to the charged vessel", unit: "s" },
      { sym: "c_i", means: "the bulk concentration of solute i in the vessel, in kmol/m³ as the engine prints it", unit: "kmol/m3" },
      { sym: "i", means: "an index over the solutes the case declares" },
      { sym: "J_w", means: "the water {@flux|flux} through the membrane, volume of permeate per unit "
        + "area and time.  The engine computes it in m/s and publishes it in L/(m²·h) "
        + "(BatchDiafilter.cpp)", unit: "L/(m2 h)" },
      { sym: "R_i", means: "the {@rejection|observed rejection} of solute i, \\(1 - c_p/c_b\\), measured "
        + "against the bulk; the section on observed rejection treats its variation" },
    ],
    note: "The engine's vessel is well mixed: one bulk composition, with the local flux law "
      + "evaluated at it (BatchDiafilter.H).  The assumption holds for a stirred cell or a fast "
      + "recirculation loop; a retentate loop slow enough to develop an axial profile is "
      + "outside it.",
  },
  {
    n: 2,
    title: "Concentration and constant-volume diafiltration",
    body: "This chapter treats two batch modes, and the engine implements both with the same "
      + "balances.  In concentration mode nothing is added: permeate leaves, the vessel "
      + "shrinks, and everything the membrane retains becomes more concentrated.  In "
      + "constant-volume diafiltration clean solvent is added at the permeate rate, the volume "
      + "is held, and everything the membrane passes is washed out.  The two share one solute "
      + "balance and differ in the volume balance by a single line, the diafiltrate rate, "
      + "zero or the permeate rate.  They are the two ends of one number, the make-up ratio "
      + "Q_d/Q_p.  The engine takes any ratio from 0 to 1, and a recipe may change it while the "
      + "vessel filters (BatchDiafilter.cpp), so one run concentrates at 0 and then washes at 1, "
      + "as a plant does.  Diafiltration at variable volume is a ratio between the two: solvent "
      + "enters while the vessel still shrinks.  Example 8, after the governing group, sets such "
      + "a run beside the two modes in turn.  A mode word the engine does not know, or a ratio "
      + "outside 0 to 1, stops the run and is named.",
    formula: String.raw`\begin{array}{ll}
\text{solutes} & \dfrac{\mathrm{d}n_i}{\mathrm{d}t} = -J_\mathrm{s,i}\, A + Q_d\, c_\mathrm{d,i}\\[8pt]
\text{solvent} & \text{make-up in, less the permeate's mass without its solutes,}\\
& \text{each liquid at its own density } \rho\\[8pt]
\text{concentration} & Q_d = 0 \qquad \text{the vessel shrinks}\\
\text{constantVolume} & Q_d = Q_p \qquad \text{the volume is held}\\
\text{between} & Q_d = \alpha\, Q_p \qquad 0 < \alpha < 1
\end{array}`,
    where: [
      { sym: "\\mathrm{d}n_i/\\mathrm{d}t",
        means: "the rate of change of the moles of solute i held in the vessel", unit: "kmol/s" },
      { sym: "J_\\mathrm{s,i}",
        means: "the flux of solute i through the membrane, written by solution-diffusion as "
        + "B_s,i (c_m,i − c_p,i) (SolutionDiffusion.cpp)", unit: "kmol/(m2 s)" },
      { sym: "A", means: "the membrane area the case declares", unit: "m2" },
      { sym: "Q_d", means: "the diafiltrate rate, clean solvent added to the vessel; the whole "
        + "difference between the two modes", unit: "m3/s" },
      { sym: "Q_p", means: "the permeate rate, A J_w", unit: "m3/s" },
      { sym: "\\alpha", means: "the make-up ratio, clean solvent over permeate by volume; the "
        + "recipe's key is `diafiltrateRatio`" },
      { sym: "c_\\mathrm{d,i}", means: "the concentration of solute i in the diafiltrate, in kmol/m³ as the engine prints it; the "
        + "unit supports a clean diafiltrate only, so it is zero", unit: "kmol/m3" },
      { sym: "\\rho", means: "the mass density of a liquid at its own composition: the retentate as "
        + "it is now, the permeate, and the pure solvent of the make-up.  The property "
        + "package supplies all three, and a value typed in the case stops the run with that "
        + "reason (BatchDiafilter.cpp)",
        unit: "kg/m3" },
      { sym: "B_\\mathrm{s,i}",
        means: "the membrane's solute permeability for i, read from the membrane record",
        unit: "m/s" },
      { sym: "c_\\mathrm{m,i}",
        means: "the concentration of i at the membrane wall (the section on observed rejection), in kmol/m³ as the engine prints it", unit: "kmol/m3" },
      { sym: "c_\\mathrm{p,i}", means: "the concentration of i in the permeate, in kmol/m³ as the engine prints it",
        unit: "kmol/m3" },
    ],
    note: "The solvent line is a closure and is written in words.  The permeate's water is the "
      + "permeate's mass less the solute mass it carries, both at the permeate's own density; a "
      + "pure-water concentration multiplied by a flow reads as the obvious form and leaks "
      + "about one per cent of the vessel's mass over a run (BatchDiafilter.H).  A "
      + "feed-and-bleed membrane loop is a steady module in a recirculating tank and is built "
      + "in Choupo as a flowsheet; the limits at the end of the chapter name where.",
  },
  {
    n: 3,
    title: "Volume concentration factor and diavolumes",
    defines: [{ id: "diavolume", name: "Diavolume", terms: ["diavolume", "diavolumes"] }],
    body: "Progress of a batch run is not measured in seconds.  A concentration is measured by "
      + "how much smaller the vessel is than at the start, the volume concentration factor, and "
      + "a wash by how many vessel volumes of clean solvent have been passed through, the "
      + "diavolumes.  Both are dimensionless, each has its own natural origin, and both make "
      + "runs at different areas and pressures comparable.  The engine publishes both in both "
      + "modes and counts diavolumes only in constant-volume mode: in concentration mode the "
      + "published count is 0, because no wash takes place (BatchDiafilter.H, "
      + "BatchDiafilter.cpp).  The engine integrates the count as a state beside the permeated "
      + "volume, so the count and the trajectory agree.",
    formula: String.raw`\begin{aligned}
\mathrm{VCF} &= \frac{V_0}{V} &\qquad& \text{the concentration clock}\\[4pt]
N &= \int \frac{Q_d}{V}\, \mathrm{d}t &\qquad& \text{the wash clock}
\end{aligned}`,
    where: [
      { sym: "\\mathrm{VCF}",
        means: "the volume concentration factor; 1 at the start, published as "
        + "`concentrationFactor`" },
      { sym: "V_0", means: "the volume of the initial charge, published as `V_initial_m3`",
        unit: "m3" },
      { sym: "V", means: "the volume in the vessel now", unit: "m3" },
      { sym: "N", means: "the diavolumes: vessel volumes of clean solvent passed through; 0 at "
        + "the start" },
      { sym: "Q_d", means: "the diafiltrate rate of the section on the two modes, equal to the permeate rate in "
        + "constant-volume mode", unit: "m3/s" },
      { sym: "\\mathrm{d}t",
        means: "the element of time over which the diafiltrate flow is integrated", unit: "s" },
    ],
    note: "The figure puts the run's own clock on the horizontal axis, so a change of mode "
      + "changes the meaning of the axis as well as the curve.  The permeated volume is an "
      + "integrated state.  A trapezoid over the written samples gives the same quantity by "
      + "re-quadrature; the two differ by the write mesh, and the engine's header gives the "
      + "reason the state is the authority: a ledger built by re-quadrature disagrees with the "
      + "state at first order in the step (BatchDiafilter.H).",
  },
  {
    n: 4,
    title: "Retention at constant rejection",
    body: "Three classical results follow from the two balances of the section on the two modes.  Washing removes "
      + "a poorly retained solute exponentially in diavolumes; concentrating enriches a "
      + "well-retained one as a power of the volume factor; and a concentration followed by a "
      + "wash costs product by the sum of the two exponents.  Each result takes the rejection "
      + "outside the integral, which is the assumption the following section examines.",
    derivation: [
      { step: "By the definition of the observed rejection the permeate carries "
          + "c_p = (1 − R) c, so the solute leaves in proportion to what the vessel holds.",
        eq: String.raw`\frac{\mathrm{d}n}{\mathrm{d}t} = -Q_p c_p = -Q_p (1 - R)\, c`},
      { step: "The volume balance is the one line that depends on the mode.",
        eq: String.raw`\frac{\mathrm{d}V}{\mathrm{d}t} = Q_d - Q_p`},
      { step: "At constant volume Q_d = Q_p, V is fixed and c = n/V, so the wash clock is the "
          + "natural variable.",
        eq: String.raw`\begin{aligned}
\frac{\mathrm{d}n}{n} &= -(1 - R)\, \frac{Q_p\, \mathrm{d}t}{V} = -(1 - R)\, \mathrm{d}N\\[4pt]
\frac{n}{n_0} &= \exp(-(1 - R) N)
\end{aligned}`},
      { step: "In concentration Q_d = 0, so dV/dt = −Q_p and the volume is the clock.  Division "
          + "of the two balances eliminates time, so the result holds whatever the flux does.",
        eq: String.raw`\begin{aligned}
\frac{\mathrm{d}n}{n} &= (1 - R)\, \frac{\mathrm{d}V}{V}\\[4pt]
\frac{n}{n_0} &= \left( \frac{V}{V_0} \right)^{1 - R} = \mathrm{VCF}^{-(1 - R)}
\end{aligned}`},
      { step: "The concentration follows from the retained moles and the volume that holds "
          + "them.",
        eq: String.raw`\frac{c}{c_0} = \frac{n}{n_0} \cdot \frac{V_0}{V} = \mathrm{VCF}^{R}`},
      { step: "A concentration and a wash multiply two retained fractions, so the exponents "
          + "add: concentrating by VCF costs what washing ln(VCF) diavolumes costs.",
        eq: String.raw`\frac{n}{n_0} = \exp\!\left( (R - 1)(\ln \mathrm{VCF} + N) \right)`},
      { step: "Every line takes R outside the integral; the observed rejection varies along "
          + "the run, and the section on observed rejection gives the consequence." },
    ],
    formula: String.raw`\begin{array}{lll}
\text{constant volume} & n/n_0 = \exp(-(1 - R) N)\\
\text{concentration} & n/n_0 = \mathrm{VCF}^{-(1 - R)} & c/c_0 = \mathrm{VCF}^{R}\\
\text{both in sequence} & \mathrm{loss} = 1 - \exp\!\left( (R - 1)(\ln \mathrm{VCF} + N) \right)
\end{array}`,
    where: [
      { sym: "n", means: "moles of the solute in the vessel", unit: "kmol" },
      { sym: "n_0", means: "moles of it in the initial charge", unit: "kmol" },
      { sym: "c", means: "its bulk concentration in the vessel, in kmol/m³ as the engine prints it", unit: "kmol/m3" },
      { sym: "c_0", means: "its bulk concentration in the initial charge", unit: "kmol/m3" },
      { sym: "c_p", means: "its concentration in the permeate", unit: "kmol/m3" },
      { sym: "R", means: "the rejection, held constant" },
      { sym: "N", means: "the diavolumes of the wash, counted in vessel volumes of the "
        + "retentate as it is during the wash: V_0 for a wash of the initial charge, V_0/VCF "
        + "after a concentration, since dN = Q_p dt / V divides by the current volume" },
      { sym: "\\mathrm{d}N", means: "an element of the wash clock, Q_p dt / V" },
      { sym: "\\mathrm{VCF}", means: "the volume concentration factor of the section on the clocks" },
      { sym: "V", means: "the vessel volume", unit: "m3" },
      { sym: "V_0", means: "the volume of the initial charge", unit: "m3" },
      { sym: "\\mathrm{d}V/\\mathrm{d}t", means: "the rate of change of that volume",
        unit: "m3/s" },
      { sym: "Q_p", means: "the permeate rate", unit: "m3/s" },
      { sym: "Q_d", means: "the diafiltrate rate", unit: "m3/s" },
      { sym: "\\mathrm{loss}", means: "the fraction of the solute not left in the vessel at the "
        + "end of a concentration followed by a wash" },
    ],
    note: "The limiting values fix the meaning.  At R = 1 the membrane retains everything: a "
      + "wash removes nothing (n/n_0 = 1) and concentrating multiplies the concentration by "
      + "the volume factor (c/c_0 = VCF).  At R = 0 the solute passes as freely as the "
      + "solvent: a wash removes it exponentially at the fastest rate the geometry allows, and "
      + "concentrating leaves its concentration unchanged (c/c_0 = 1).  The engine counts a "
      + "diavolume as the textbook does, solvent added over the volume in the vessel at that "
      + "moment; for a wash of the initial charge it is the permeated volume over V_0.",
  },
  {
    n: 5,
    title: "Observed rejection and concentration polarization",
    body: "The rejection in the closed forms is the observed one, computed from a permeate and "
      + "a bulk sample; it is not a property of the membrane alone.  The engine solves the "
      + "chain that fixes it.  The flux follows from the applied pressure less the osmotic "
      + "pressure difference across the membrane, a Newton solve because the flux appears on "
      + "both sides (SolutionDiffusion.cpp).  The osmotic term is evaluated at the membrane "
      + "wall, not in the bulk (SolutionDiffusion.cpp), and the wall is richer than the bulk "
      + "by a polarization factor that grows with the flux (Polarisation.H).  The solute flux "
      + "is driven by the wall-to-permeate difference (SolutionDiffusion.cpp).  As the vessel "
      + "composition changes, the osmotic pressure, the flux, the wall concentration and the "
      + "permeate composition change with it, and the observed rejection moves although the "
      + "membrane is unchanged.",
    formula: String.raw`\begin{array}{ll}
R_\mathrm{obs} = 1 - \dfrac{c_p}{c_b} & \text{measured against the bulk}\\[8pt]
c_m > c_b & \text{the wall is richer than the bulk}\\[8pt]
\mathrm{washoutActual} = n/n_0 \text{ from the run}\\
\mathrm{washoutIdeal} = \exp(-(1 - R_0) N), & R_0 = R_\mathrm{obs} \text{ at } t = 0
\end{array}`,
    where: [
      { sym: "\\mathrm{washoutActual}",
        means: "the solute fraction remaining at the end of the run, read from the integrated "
        + "inventory" },
      { sym: "\\mathrm{washoutIdeal}",
        means: "the constant-rejection prediction for the same wash, evaluated at the run's own "
        + "initial rejection" },
      { sym: "R_\\mathrm{obs}",
        means: "the observed rejection the run publishes at every instant as "
        + "`R_obs_<solute>` (BatchDiafilter.cpp)" },
      { sym: "c_b", means: "the solute's concentration in the well-mixed bulk, published as "
        + "`c_b_<solute>`", unit: "kmol/m3" },
      { sym: "c_p", means: "its concentration in the permeate, published as "
        + "`c_p_<solute>`", unit: "kmol/m3" },
      { sym: "c_m", means: "its concentration at the membrane wall, which no sample of the "
        + "vessel reaches", unit: "kmol/m3" },
      { sym: "R_0", means: "the observed rejection at the first instant of the run, taken by "
        + "the engine from the run itself and not from a declaration (BatchDiafilter.cpp)" },
      { sym: "n", means: "moles of the solute left in the vessel", unit: "kmol" },
      { sym: "n_0", means: "moles of it in the charge", unit: "kmol" },
      { sym: "N", means: "diavolumes" },
      { sym: "t", means: "time", unit: "s" },
    ],
    note: "In constant-volume mode the unit publishes both `washoutActual_<solute>`, what the "
      + "vessel did, and `washoutIdeal_<solute>`, the constant-rejection law at the run's own "
      + "initial rejection and diavolume count (BatchDiafilter.cpp).  No case declares either "
      + "number.  The sign of the gap follows the rejection trajectory: a rejection that rose "
      + "retains more than the ideal predicts, and one that fell retains less.  Both signs "
      + "occur in the two shipped cases, so the constant-rejection assumption is not "
      + "conservative in either direction.  In concentration mode the engine publishes no ideal, "
      + "because the washout law is not the law of that mode (BatchDiafilter.cpp); the power "
      + "law of the section on constant-rejection retention is then computed by this chapter from the engine's R_0 and VCF and "
      + "is marked as the chapter's.",
  },
  {
    n: 6,
    title: "Fouling resistance and Hermia's blocking laws",
    body: "In the model without fouling the flux rises during a wash: the salt leaves, the "
      + "osmotic pressure falls and the {@driving-force|driving force} grows.  On equipment the flux can fall "
      + "during a run, for three reasons: the osmotic pressure rises as the retentate "
      + "concentrates (the model contains this, in concentration mode), the viscosity rises "
      + "with concentration (the model keeps the viscosity fixed), and material accumulates on "
      + "or in the membrane, which is fouling.  The engine represents fouling as a resistance "
      + "in series on the {@permeance|permeance} handed to the transport law, applied where the transport "
      + "context is assembled, so solution-diffusion and dspm-de are served alike "
      + "(BatchDiafilter.cpp).  The resistance grows with the volume filtered per unit area "
      + "by one of Hermia's blocking laws.",
    formula: String.raw`\begin{array}{ll}
\dfrac{1}{A_\mathrm{eff}} = \dfrac{1}{A_w} + r_f(v), & v = \dfrac{V_\mathrm{permeated}}{A}\\[10pt]
\text{cake} \qquad r_f = k v & \text{a deposited layer}\\[4pt]
\text{intermediate} \qquad \dfrac{1}{A_\mathrm{eff}} = \dfrac{\exp(k v)}{A_w} & \text{pores being covered}
\end{array}`,
    where: [
      { sym: "V_\\mathrm{permeated}",
        means: "the cumulative permeate volume, an integrated state of the run", unit: "m3" },
      { sym: "A_\\mathrm{eff}",
        means: "the effective water permeance handed to the transport law",
        unit: "m/(s Pa)" },
      { sym: "A_w", means: "the clean water permeance, the membrane record's datum",
        unit: "m/(s Pa)" },
      { sym: "r_f", means: "the fouling resistance, in series with the membrane's own",
        unit: "s Pa/m" },
      { sym: "v", means: "the volume filtered per unit of membrane area, the natural clock of "
        + "a fouling layer", unit: "m" },
      { sym: "A", means: "the membrane area", unit: "m2" },
      { sym: "k", means: "the blocking constant, which belongs to a rig and a material; the "
        + "case declares it and no catalogue record changes" },
    ],
    note: "Two laws are implemented.  The `standard` law (pore walls narrowing inside the "
      + "membrane) and the `complete` law (pores sealed at their entrances) stop the run and "
      + "are named, since a neighboring law that fits the data would mean something else "
      + "(BatchDiafilter.cpp).  A blocking law asserts a mechanism, cake a deposited layer and "
      + "intermediate covered pores, and the engine cannot tell which describes a feed, so the "
      + "`fouling {}` block runs only with a written `reason` (BatchDiafilter.cpp).  More than "
      + "one blocking law can follow the same decline over a limited range, so a fit is a "
      + "hypothesis about the mechanism, to be supported by the response of the decline to "
      + "pressure and crossflow, by cleaning and by the feed's composition.  The two shipped "
      + "cases diafilter01 and diafilter02 have the same charge, area, pressure and horizon "
      + "and differ only by the fouling block, so the difference in their answers is the "
      + "fouling.  The header of diafilter02 states that its constant is hypothetical: a "
      + "fully dissolved brine has nothing to deposit, and the case demonstrates the "
      + "consequence of a decline.",
  },
  {
    n: 7,
    title: "Diafiltration time and the flux-concentration product",
    body: "Washing longer buys {@purity|purity} and costs product, because no rejection is one and the "
      + "exponent of the section on constant-rejection retention keeps acting, and it costs time, because every diavolume is a "
      + "vessel volume of permeate that must cross the membrane.  The time is where a design "
      + "decision lies.  For a fixed inventory of the retained species, a smaller vessel is a "
      + "more concentrated one, so concentrating before the wash shortens each diavolume; it "
      + "also raises the osmotic pressure and the polarization, which lowers the flux.  The "
      + "two effects oppose each other, so some concentration gives the shortest wash, and the "
      + "classical statement is that it is where the product of flux and concentration is "
      + "greatest.  The objective is the time of the diafiltration step at a fixed inventory, "
      + "number of diavolumes and area.  A campaign also pays for concentration and "
      + "reconcentration, product lost, buffer used and cleaning, and a different objective "
      + "can place the optimum elsewhere.",
    formula: String.raw`\begin{aligned}
t_\mathrm{DF} &= \frac{N V}{A J_w} &\qquad& \text{the time } N \text{ diavolumes take}\\[4pt]
V &\propto \frac{1}{c} \text{ at fixed inventory} &\Rightarrow\quad& t_\mathrm{DF} \propto \frac{1}{J_w c}\\[4pt]
&\text{shortest wash} &\Rightarrow\quad& J_w c \text{ at its maximum}
\end{aligned}`,
    where: [
      { sym: "t_\\mathrm{DF}",
        means: "the time a wash of N diavolumes takes at this volume, area and flux", unit: "s" },
      { sym: "N", means: "the diavolumes the wash must deliver, fixed by the section on constant-rejection retention from the "
        + "purity required" },
      { sym: "V", means: "the volume being washed", unit: "m3" },
      { sym: "A", means: "the membrane area", unit: "m2" },
      { sym: "J_w", means: "the water flux at that volume", unit: "m/s" },
      { sym: "c", means: "the concentration of the retained species, in kmol/m³ as the engine prints it, the one whose inventory "
        + "fixes how small the vessel can be", unit: "kmol/m3" },
    ],
    note: "The classical optimum is due to Ng, Lundblad & Mitra, \"Optimization of Solute "
      + "Separation by Diafiltration\", Separation Science 11(5) (1976) 499-502 "
      + "(doi:10.1080/01496397608085339): the wash is run where the product of flux and "
      + "retained concentration is greatest.  The closed form often attached to it, a wash at "
      + "the gel concentration divided by e, does not follow from the criterion; it follows "
      + "from the gel-polarized flux law of ultrafiltration.  The run in this chapter does "
      + "not carry that law: its flux comes from an applied pressure less an osmotic pressure "
      + "through the declared solution-diffusion model (the engine has the gel law as "
      + "`transport gelPolarisation`, witness membrane19_uf_gel_polarisation, which this "
      + "diafiltration does not declare).  The chapter therefore applies the criterion and "
      + "leaves the closed form aside: the product is read from the engine's own "
      + "concentration-mode trajectory, its maximum is marked, and the maximum is classified "
      + "as inside the swept window or at one end of it.  An end point is not an unconstrained "
      + "optimum: either the run did not bracket one, or the limit is a constraint at that "
      + "end, such as a minimum working volume or a stability ceiling, and the curve cannot "
      + "tell the two apart.  The curve is that of a concentration run, in which every solute "
      + "concentrates, permeating salts included, and their osmotic pressure lowers the flux.  "
      + "During a wash those salts drain away, the flux at the same retained concentration is "
      + "higher, and the maximum can move even in one solution.",
  },
  {
    n: 8,
    title: "Optimum concentration by the flux-concentration construction",
    body: "The criterion of the section on diafiltration time is executed by a graphical method that a bench rig "
      + "supplies in an afternoon.  The filtrate flux is measured at several product "
      + "concentrations and plotted against the logarithm of concentration, on which the decay "
      + "is close to a straight line.  The measurement is made twice, with the product in the "
      + "buffer it starts in and in the buffer used for the wash, because a change of buffer "
      + "moves the whole flux curve and the wash passes from one to the other.  The product of "
      + "concentration and flux is formed along each curve, plotted against concentration, "
      + "and its maximum read.  Two curves give two maxima, and where they differ materially "
      + "the lower is taken.",
    derivation: [
      { step: "The flux is measured against product concentration in the starting buffer and "
          + "again in the diafiltration buffer.  The {@logarithmic-scale|logarithmic axis} makes the decay straight "
          + "enough to interpolate between measured points.",
        eq: String.raw`J_f = J_f(\log C) \qquad \text{two buffers, two curves}`},
      { step: "At concentrations spanning the range the process passes through, the product "
          + "of concentration and flux is formed.  The section on diafiltration time gives the wash time as inversely "
          + "proportional to it, so its largest value marks the fastest wash, which is not "
          + "the cheapest for the whole campaign.",
        eq: String.raw`\mathrm{DFOP}(C) = C\, J_f(C)`},
      { step: "The product is plotted against concentration and the turn of the curve is "
          + "read.  Each buffer curve has its own maximum.  A maximum at the end of the "
          + "measured range is a range too short or a constrained optimum on a limit of the "
          + "rig or the product.",
        eq: String.raw`C_\mathrm{opt,start} \text{ and } C_\mathrm{opt,DF}: \quad \mathrm{DFOP} \text{ at its maximum on each curve}`},
      { step: "Where the two differ materially the lower is taken as a screening choice.  The product "
          + "is exchanged from the starting buffer into the wash buffer as the diavolumes pass, but "
          + "the two endpoint optima do not bound the optimum during the exchange: intermediate "
          + "mixtures can depress the flux more than either end.  The lower choice errs toward more "
          + "buffer and more area and away from a concentration the product may not survive; if "
          + "intermediate mixtures depress the flux, integrate 1/J along the exchange to find the optimum.",
        eq: String.raw`C_\mathrm{opt} = \min\left( C_\mathrm{opt,start},\; C_\mathrm{opt,DF} \right)`},
      { step: "The shortcut of washing at the gel concentration divided by e approximates this "
          + "construction.  The industrial source of the construction states that the "
          + "shortcut holds where the flux decay follows a well-defined standard curve, and "
          + "that the construction holds generally.",
        eq: String.raw`C_\mathrm{opt} \approx \frac{c_g}{e} \qquad (e = 2.718\ldots)`},
    ],
    formula: String.raw`\begin{array}{ll}
\mathrm{DFOP} = C\, J_f & \text{maximize this; it is the general rule}\\[6pt]
C_\mathrm{opt} = \min\left( C_\mathrm{opt,start},\, C_\mathrm{opt,DF} \right) & \text{when the two buffers disagree, take the lower}\\[6pt]
C_\mathrm{opt} \approx c_g/e & \text{the classical shortcut, and an approximation of the above}
\end{array}`,
    where: [
      { sym: "\\mathrm{DFOP}",
        means: "the diafiltration optimization parameter: the product of concentration and "
        + "flux at a point on a flux curve; the quantity the section on diafiltration time writes J_w c",
        unit: "g/(m2 h)" },
      { sym: "C", means: "the product concentration, the retained species whose inventory "
        + "fixes how small the vessel can be", unit: "g/L" },
      { sym: "J_f", means: "the filtrate flux at that concentration, measured on the rig; "
        + "the J_w of the section on state variables read from an experiment instead of computed",
        unit: "L/(m2 h)" },
      { sym: "C_\\mathrm{opt,start}",
        means: "the concentration at which DFOP is largest on the curve measured in the "
        + "starting buffer", unit: "g/L" },
      { sym: "C_\\mathrm{opt,DF}",
        means: "the same, on the curve measured in the diafiltration buffer", unit: "g/L" },
      { sym: "C_\\mathrm{opt}",
        means: "the concentration to which the product is concentrated before the wash: the "
        + "lower of the two", unit: "g/L" },
      { sym: "c_g", means: "the gel concentration of the classical ultrafiltration flux law, "
        + "at which that flux extrapolates to zero.  The run of this chapter declares no such "
        + "law; membrane19_uf_gel_polarisation is the case that does", unit: "g/L" },
      { sym: "e", means: "Euler's number, 2.718…, which enters only through the maximization "
        + "of the gel-polarized flux law" },
      { sym: "\\min", means: "the smaller of the two values" },
    ],
    note: "Two practical limits apply to the answer, neither of them thermodynamic.  The "
      + "optimum can lie below the rig's minimum recirculation volume, which no optimum "
      + "overrides, and the product can be unstable at that concentration.  The work is then "
      + "done at a lower concentration at the price of buffer, membrane area and time; if "
      + "buffer is the scarce item, work above the optimum and pay in area or processing "
      + "time.  The engine sweeps one solution.  The construction needs the flux curve in the "
      + "diafiltration buffer as well, and no shipped case declares a second buffer's "
      + "flux behavior, so Example 6 draws the curve the engine has and marks its maximum.  "
      + "That is one buffer's answer, not the two-buffer construction, and it is not "
      + "bracketed: a second curve would give a second endpoint optimum, the lower of which "
      + "the rule above takes as a screening choice, not as a bound.  The method is Millipore Technical Brief TB032 (Rev. C, 06/03, 03-117), "
      + "\"Protein Concentration and Diafiltration by Tangential Flow Filtration\", p. 12, "
      + "which also states that the c_g/e rule is an approximation, in agreement with "
      + "the section on diafiltration time.",
    leadsTo: { tool: "uf-optimal-control", toolLabel: "When to wash", stepTitle: "What a wrong model costs",
      body: "That chapter takes a flux law fitted on a bench to the plant and shows how little a misplaced optimum costs." },
  },
  {
    n: 9,
    title: "Product loss and the governing group ln VCF + N",
    body: "In the composite loss of the section on constant-rejection retention the concentration factor and the diavolumes "
      + "enter only through their sum once the concentration factor is logged.  The sum is the "
      + "governing group.  Two design consequences follow.  The concentration factor and the "
      + "diavolumes are interchangeable as far as product yield is concerned: concentrating "
      + "twenty-fold costs what washing ln(20) = 2.9957 diavolumes costs.  And a yield goal is "
      + "a ceiling on the group, which can be met in three ways, only one of which leaves the "
      + "separation unchanged.",
    derivation: [
      { step: "The composite loss of the section on constant-rejection retention, from the two retained fractions multiplied.",
        eq: String.raw`\mathrm{loss} = 1 - \exp\!\left( (R - 1)(\ln \mathrm{VCF} + N) \right)`},
      { step: "The two process variables enter only as a combination; naming it makes the "
          + "loss a curve in one variable.",
        eq: String.raw`G = \ln \mathrm{VCF} + N \qquad \mathrm{loss} = 1 - \exp\!\left( (R - 1) G \right)`},
      { step: "Inversion gives the largest group a retention can spend for a yield goal, "
          + "without iteration.",
        eq: String.raw`G_\mathrm{max} = \frac{\ln\!\left( 1 - \mathrm{loss}_\mathrm{goal} \right)}{R - 1}`},
      { step: "A process outside the ceiling has three ways back inside, and they are not "
          + "equivalent: concentrating less leaves the wash intact and enlarges the vessel, "
          + "washing less reduces the buffer exchange the wash was there to achieve, and a "
          + "membrane of higher retention meets the goal without changing either.",
        eq: String.raw`\mathrm{VCF} \downarrow \qquad N \downarrow \qquad R \uparrow`},
    ],
    formula: String.raw`\begin{array}{ll}
G = \ln \mathrm{VCF} + N & \text{the concentration and the wash enter only here}\\[6pt]
\mathrm{loss} = 1 - \exp\!\left( (R - 1) G \right) & \text{so they are interchangeable in the yield}\\[6pt]
G_\mathrm{max} = \dfrac{\ln\!\left( 1 - \mathrm{loss}_\mathrm{goal} \right)}{R - 1} & \text{the group a yield goal can afford}
\end{array}`,
    where: [
      { sym: "G", means: "the governing group, ln VCF + N, the only combination of the "
        + "concentration factor and the diavolumes that the product loss depends on" },
      { sym: "\\mathrm{VCF}", means: "the volume concentration factor of the section on the clocks" },
      { sym: "N", means: "the diavolumes of the wash, counted in vessel volumes of the "
        + "retentate as it is during the wash: V_0 for a wash of the initial charge, V_0/VCF "
        + "after a concentration, since dN = Q_p dt / V divides by the current volume" },
      { sym: "R", means: "the retention of the product, held constant through the whole "
        + "process, the assumption of the section on constant-rejection retention whose limits the section on observed rejection describes" },
      { sym: "\\mathrm{loss}", means: "the fraction of the product lost to the filtrate over "
        + "the whole concentrate-then-wash process" },
      { sym: "\\mathrm{loss}_\\mathrm{goal}",
        means: "the largest loss the process is allowed, a yield specification" },
      { sym: "G_\\mathrm{max}",
        means: "the largest governing group that the retention can spend and still meet the "
        + "goal" },
    ],
    note: "Example 7 recomputes the worked example of Millipore Technical Brief TB032 "
      + "(Rev. C, 06/03, 03-117) p. 6: a twenty-fold concentration followed by a wash of seven "
      + "diavolumes, with more than 93 % of the product to be kept.  The group is ln(20) + 7; "
      + "the source rounds ln 20 to 3 and calls the group 10, and the chapter does not round, "
      + "so its figures differ from the source's in the third decimal.  The source's inputs "
      + "are its own; every output in the table is computed from the closed form above.  At a "
      + "retention of 0.99 the goal is missed.  A shorter wash brings the group down and the "
      + "loss near the goal, and the wash that meets it exactly is the group ceiling less "
      + "ln 20, an arithmetic that a graph read with a ruler resolves only to one decimal.  "
      + "The shorter wash also leaves more of the old buffer in the vessel: a freely "
      + "permeating buffer species (R = 0) leaves exp(−N) behind, by the section on constant-rejection retention.  A retention "
      + "of 0.999 leaves VCF, N and the buffer exchange as they were and lowers the loss by "
      + "about a factor of ten, which is why the choice of membrane is the first design "
      + "decision.",
  },
];

export const BATCH_MEMBRANE_LIMITS: readonly LessonLimit[] = [
  {
    id: "no-feed-and-bleed",
    title: "Feed-and-bleed loops",
    body: "A feed-and-bleed loop is not a mode of this unit.  It is a steady module inside a "
      + "recirculating tank, so Choupo builds it as a flowsheet: at steady state as a steady "
      + "recycle (tutorials/steady/membranes/membrane18_nf_feed_and_bleed), and in time under "
      + "choupoSemiContinuous, with the module wrapped as `quasiSteady` and re-solved at every "
      + "instant beside a `dynamicCSTR` tank "
      + "(tutorials/unsteady/unsteady03_nf_feed_and_bleed_startup, which ends on membrane18's "
      + "steady answer).  The two modes of this chapter are the ends of the one ratio this unit "
      + "takes, and no value of it is a model of a continuous loop.",
  },
  {
    id: "r-is-the-lesson-not-a-verdict",
    title: "Constant-rejection law against the run",
    body: "Where the run and the hand law part, the hand law's assumption is what failed, and "
      + "the rejection trajectory beside them says how.  Neither number is adjusted to close "
      + "the gap.  The stored reference results of the two witness cases record what this "
      + "model gives, and neither case is validated against a measured diafiltration.",
  },
  {
    id: "one-buffer-only",
    title: "One buffer in the optimum construction",
    body: "The two-buffer construction reads the flux curve in the product's starting buffer "
      + "and again in the diafiltration buffer, takes the maximum of concentration times flux "
      + "on each, and works at the lower of the two.  Choupo sweeps one solution.  The only "
      + "fact the unit holds about the wash buffer is its density (that of the pure solvent, "
      + "from the package; it closes the solvent mass balance and enters no flux law), and the wash buffer carries no solute, so a second flux curve has "
      + "nothing to be built from, and no shipped case declares that density.  The "
      + "figure of Example 6 is one curve and its maximum is one buffer's answer.  The second "
      + "curve would give a second maximum, and the conservative rule would take the lower "
      + "of them as a screening choice; the optimum during the exchange is not bounded by the two "
      + "endpoint optima (integrate 1/J along the exchange if intermediate mixtures depress the flux); "
      + "the number shown is not bracketed and could move in either direction.",
  },
  {
    id: "no-measured-fouling",
    title: "Fouling data",
    body: "No shipped case carries measured fouling data.  The blocking constant of diafilter02 is "
      + "declared hypothetical in its own header: a fully dissolved brine has nothing to "
      + "deposit, so cake is not a mechanism that feed can claim, and the constant was chosen "
      + "to make the consequence of a decline visible against the clean twin.  Critical flux, "
      + "gel layers, cleaning and backwash cycles, and any prediction of the blocking constant "
      + "lie outside the engine.",
  },
  {
    id: "k-film-is-declared",
    title: "Polarization coefficient",
    body: "The unit is told a transmembrane pressure and an area, not a stirrer speed or a "
      + "channel, so it stops without `k_film` rather than inventing a correlation for a "
      + "geometry nobody described (BatchDiafilter.cpp).  A spacer-filled crossflow channel is "
      + "one geometry for which Choupo carries a correlation (Schock & Miquel's spacer fit, "
      + "Desalination 64 (1987) 339, massTransfer/SchockMiquel.H).  Correlations for stirred "
      + "cells exist in the membrane literature too; the unit is declared a pressure and an "
      + "area, with no geometry or stirrer speed to feed any correlation, so the coefficient "
      + "is declared.  A lower k_film raises the wall concentration, the osmotic pressure at "
      + "the wall and the change of the observed rejection along the run.",
  },
  {
    id: "no-energy",
    title: "Campaign energy balance",
    body: "The pump work driving the filtration is not ledgered: the unit is declared a "
      + "pressure, not a pump, so there is no flow and no efficiency to price it with, and the "
      + "batch ledger's shaft-work kind is reserved and unimplemented.  The material and the "
      + "vessel enthalpy are priced, and the campaign energy balance reports unavailable "
      + "rather than closing with a term set to zero (BatchDiafilter.cpp).",
  },
  {
    id: "isothermal-single-liquid",
    title: "Well-mixed isothermal vessel",
    body: "The vessel is one well-mixed liquid at one temperature: the model carries no "
      + "temperature transient, no axial profile down a retentate loop and no second liquid "
      + "phase.  The flux law is evaluated at the single bulk composition, which suits a "
      + "stirred cell and not a long module run slowly; the output does not distinguish "
      + "the two rigs.",
  },
];

/** The problems at the foot of the chapter (optional). */
export const BATCH_MEMBRANE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-modes", steps: [2],
    q: "What is the one term that differs between concentration mode and constant-volume diafiltration?",
    options: [
      "The membrane used",
      "Whether clean solvent is added at the permeate rate",
      "Whether the vessel is stirred",
      "The sign of the pressure across the membrane",
    ],
    correct: 1,
    feedback: "Both modes use the same balances.  In concentration mode nothing "
      + "is added and the vessel shrinks; in constant-volume diafiltration "
      + "clean solvent is added at the permeate rate (the section on the two modes).",
  },
  {
    id: "clocks", steps: [3],
    q: "How is the progress of a batch membrane run measured when runs at different areas and pressures are to be compared?",
    options: [
      "In seconds, since a pump runs on a clock",
      "By the volume concentration factor in concentration, and by diavolumes in a wash",
      "By the permeate temperature",
      "By the number of passes of the retentate",
    ],
    correct: 1,
    feedback: "Each mode has its own dimensionless clock, so runs at different "
      + "areas and pressures are comparable; seconds are not (the section on the clocks).",
  },
  {
    id: "observed-rejection", steps: [4, 5],
    q: "The classical washing and concentrating formulae assume a constant rejection.  Why is that a strong assumption?",
    options: [
      "Rejection is a property of the membrane alone",
      "The observed rejection depends on the wall concentration, flux and osmotic pressure, which all change during the run",
      "Rejection is always exactly one",
      "Rejection cannot be measured",
    ],
    correct: 1,
    feedback: "The rejection in the formulae is the observed one, from permeate "
      + "and bulk samples.  It follows from a flux solved with the osmotic "
      + "pressure at the wall, so it moves as the composition does (the section on observed rejection); "
      + "every classical result of the section on constant-rejection retention depends on this assumption.",
  },
  {
    id: "fouling-direction", steps: [6],
    q: "Without fouling, what does the model predict for the flux during a wash?",
    options: [
      "It falls, as in a real rig",
      "It rises, because the salt leaves and the osmotic pressure falls",
      "It stays exactly constant",
      "It oscillates",
    ],
    correct: 1,
    feedback: "The model contains only the osmotic effect, which raises the "
      + "driving force during a wash.  A rig can show the opposite, so a "
      + "falling flux needs a stated fouling mechanism (the section on fouling).",
  },
  {
    id: "governing-group", steps: [9],
    q: "ln VCF + N is the governing group of the composite product loss.  What does that mean for the design?",
    options: [
      "Concentrating and washing cannot be traded against each other",
      "A concentration factor and the diavolumes are interchangeable as far as product yield is concerned",
      "The yield depends only on the number of diavolumes",
      "The yield depends only on the concentration factor",
    ],
    correct: 1,
    feedback: "The two appear only through their sum once the concentration "
      + "factor is logged, so concentrating twenty-fold costs the same product "
      + "as washing ln(20) = 2.9957 diavolumes (the section on the governing group).",
  },
];
