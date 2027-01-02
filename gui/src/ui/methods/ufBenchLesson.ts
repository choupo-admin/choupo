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
  The ultrafiltration bench, the chapter, as DATA (tool id `uf-virtual-lab`;
  BACKLOG C702 slice S2).  The IST laboratory session: PEG 20 000 with NaCl
  on a plate-and-frame module, the two record tables of the protocol, the
  plateau against concentration, and the concentration at which to stop
  concentrating and begin to wash.

  NO NUMBER OF THE ENGINE IS TYPED HERE.  Every flux, rejection, k and c_g the
  page shows is read from the recorded run of the case (ufBenchRun.json) by
  experiments/ufBenchModel.ts.  The chapter carries no multiple-choice quiz:
  its problems are open, with the worked solution apart.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const UF_OPENING = "A tangential-flow ultrafiltration module retains a macromolecule and lets a small solute "
  + "pass.  Here the macromolecule is PEG, polyethylene glycol, a polymer that dissolves in water, of 20 000 g/mol; the small "
  + "solute is salt; and the membrane is one of 10 kDa, which means that it holds back most molecules above 10 000 g/mol.  "
  + "This chapter is the laboratory session at the bench: the flux against the pressure, "
  + "the two record tables of the protocol filled with what the instruments read, the three figures "
  + "the report asks for, and the question the industrial problem turns on: how far to concentrate the "
  + "polymer before washing the salt out of it.  The numbers come from the engine's gel-polarization law "
  + "run on the bench's declared membrane; they are not a measurement.";

export const UF_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Flux, pressure and the plateau",
    body: "At a low pressure the membrane alone decides the {@flux|flux}, which is proportional to the transmembrane pressure "
      + "\\(\\Delta p\\) through the {@permeance|permeance} \\(L_p\\) of the clean membrane (the line through the origin of "
      + "Table 3).  The flux also carries polymer to the wall, and the polymer "
      + "can only go back by diffusion through the film, so its concentration at the wall grows with the flux.  The knee is the pressure at "
      + "which the wall reaches the gel concentration \\(c_g\\).  From there on the wall can rise no further, the film carries back no "
      + "more polymer, and the flux stops at what the film allows, through the {@mass-transfer-coefficient|mass-transfer coefficient} \\(k\\) "
      + "and the bulk concentration \\(C\\).  A more concentrated solution starts nearer to \\(c_g\\): it reaches the knee at a lower "
      + "pressure and stops at a lower flux.",
    formula: String.raw`J_v = \min\!\left(L_p\,\Delta p,\; k \ln\frac{c_g}{C}\right)`,
    derivation: [
      { step: "Below the knee the flux is the clean-membrane law.", eq: String.raw`J_v = L_p\,\Delta p` },
      { step: "At the wall the retained solute is at \\(c_g\\); the film model of the {@boundary-layer|boundary layer}, with the "
          + "retained solute carried back by diffusion, gives the plateau.",
        eq: String.raw`J_v = k \ln\frac{c_g}{C}` },
      { step: "The two laws are equal at the knee pressure.", eq: String.raw`\Delta p_\mathrm{knee} = \frac{k}{L_p}\ln\frac{c_g}{C}` },
    ],
    where: [
      { sym: "J_v", means: "Volume flux of permeate per unit membrane area.", unit: "L/(m2 h)" },
      { sym: "L_p", means: "Permeance of the clean membrane.", unit: "L/(m2 h bar)" },
      { sym: "\\Delta p", means: "Transmembrane pressure.", unit: "bar" },
      { sym: "k", means: "Mass-transfer coefficient of the film, expressed as a velocity.", unit: "L/(m2 h)" },
      { sym: "c_g", means: "Gel concentration of the retained solute at the wall.", unit: "g/L" },
      { sym: "C", means: "Concentration of the retained solute in the bulk.", unit: "g/L" },
      { sym: "\\Delta p_\\mathrm{knee}", means: "Pressure at which the flux stops growing with pressure.", unit: "bar" },
    ],
    note: "The corner is the model's; a real curve bends.  The osmotic-pressure reading of the same plateau is not in the engine for a polymer.",
  },
  {
    n: 2,
    title: "Rejection of the salt",
    body: "The salt passes the membrane almost freely; the polymer does not.  The {@rejection|observed rejection} of the salt "
      + "compares the permeate with the tank, which is what the instruments can read; the intrinsic rejection compares it with the wall, where the "
      + "membrane stands, and no instrument reads it.  The protocol assumes that the "
      + "polymer is fully retained and that the salt rejection is constant over the nine points.",
    formula: String.raw`R_s = 1 - \frac{c_p}{c_t}`,
    where: [
      { sym: "R_s", means: "Observed rejection of the salt." },
      { sym: "c_p", means: "Salt concentration of the permeate sample.", unit: "g/L" },
      { sym: "c_t", means: "Salt concentration of the tank.", unit: "g/L" },
    ],
    note: "On the real rig the two concentrations are read as conductivities.  The bench shows the salt as concentrations in g/L.",
  },
  {
    n: 3,
    title: "Throughput and the concentration that minimizes the washing",
    body: "To wash the salt out of a batch at constant volume the time is the number of {@diavolume|diavolumes}, one being as much wash water as the vessel holds, times the "
      + "volume divided by the permeate flow.  At a fixed mass of polymer the volume is inversely proportional to "
      + "the concentration, so the washing time is inversely proportional to the throughput \\(F = C J_v\\): "
      + "the concentration that maximizes \\(F\\) minimizes the washing time alone.  The protocol finds it as the "
      + "vertex of the exact parabola through three measured values of \\(F\\).  With the gel law the maximum "
      + "of \\(F\\) is at \\(c_g/e\\).  Neither reading counts the time already spent concentrating.",
    formula: String.raw`F = C\,J_v, \qquad C^*_\mathrm{parab} = -\frac{b}{2a}, \qquad C^*_{c_g/e} = \frac{c_g}{e}`,
    derivation: [
      { step: "The washing time at constant volume \\(V = m/C\\) and \\(N\\) diavolumes.", eq: String.raw`t_\mathrm{DF} = \frac{N V}{A J_v} = \frac{N\,m}{A\,F}` },
      { step: "The parabola through three points of \\(F\\) has its vertex at the minimum of the washing time.", eq: String.raw`F \approx a C^2 + b C + c` },
      { step: "Under the gel law the maximum of \\(F\\) is where its derivative vanishes.", eq: String.raw`\frac{dF}{dC} = k\left[\ln\frac{c_g}{C} - 1\right] = 0 \;\Rightarrow\; C = \frac{c_g}{e}` },
    ],
    where: [
      { sym: "F", means: "Throughput, the product of concentration and flux.", unit: "g/(m2 h)" },
      { sym: "C^*_\\mathrm{parab}", means: "Vertex of the parabola through three points of F.", unit: "g/L" },
      { sym: "C^*_{c_g/e}", means: "Maximum of F under the gel law.", unit: "g/L" },
      { sym: "a", means: "Quadratic coefficient of the parabola.", unit: "L2/(g m2 h)" },
      { sym: "b", means: "Linear coefficient of the parabola.", unit: "L/(m2 h)" },
      { sym: "c", means: "Constant of the parabola.", unit: "g/(m2 h)" },
      { sym: "t_\\mathrm{DF}", means: "Time of the diafiltration at constant volume.", unit: "h" },
      { sym: "N", means: "Number of diavolumes of washing." },
      { sym: "V", means: "Volume of the retentate during the washing.", unit: "L" },
      { sym: "m", means: "Mass of polymer in the batch.", unit: "g" },
      { sym: "A", means: "Membrane area.", unit: "m2" },
      { sym: "e", means: "Euler's number, the base of the natural logarithm." },
      { sym: "d", means: "Differential: \\(dF/dC\\) is the derivative of the throughput with respect to the concentration." },
    ],
    note: "The parabola depends on the three concentrations that were tested; the page shows it for the three the student chooses.",
  },
  {
    n: 4,
    title: "The concentration that minimizes the total time",
    body: "The batch is first concentrated from \\(C_0\\) to \\(C_D\\) and then washed at that volume with \\(N\\) "
      + "diavolumes.  A higher \\(C_D\\) shortens the washing and lengthens the concentration, so the total has a "
      + "minimum, which is not the one of the washing alone.  The number of diavolumes follows from the salt: the "
      + "initial and the final concentration and the rejection.  If the batch is already more concentrated than "
      + "the optimum, it is not concentrated at all.",
    formula: String.raw`C^* = c_g\,\exp\!\left(-\frac{N}{N-1}\right), \qquad N = \frac{\ln(c_{s,0}/c_{s,f})}{1-R_s}`,
    derivation: [
      { step: "The time to concentrate at the gel flux, for a mass \\(m\\) of polymer, from \\(C_0\\) to \\(C_D\\).",
        eq: String.raw`t_\mathrm{conc} = \frac{m}{A k}\int_{C_0}^{C_D} \frac{dC}{C^2 \ln(c_g/C)}` },
      { step: "The washing time at \\(C_D\\), with \\(L = \\ln(c_g/C_D)\\).",
        eq: String.raw`t_\mathrm{DF} = \frac{m}{A k}\,\frac{N}{C_D\,L}` },
      { step: "Differentiate the sum with respect to \\(C_D\\); the first term is the integrand, and \\(dL/dC_D = -1/C_D\\).",
        eq: String.raw`\frac{d t}{d C_D} \propto \frac{1}{C_D^2 L} - N\,\frac{L-1}{C_D^2 L^2} = 0` },
      { step: "Multiply by \\(C_D^2 L^2\\) and solve for \\(L\\).",
        eq: String.raw`L = N(L-1) \;\Rightarrow\; \ln\frac{c_g}{C^*} = \frac{N}{N-1}` },
      { step: "Constant-volume washing removes salt as \\(\\exp[-(1-R_s)N]\\), which fixes \\(N\\) from the two salt concentrations.",
        eq: String.raw`N = \frac{\ln(c_{s,0}/c_{s,f})}{1-R_s}` },
    ],
    where: [
      { sym: "C^*", means: "Concentration of the polymer that minimizes the total time.", unit: "g/L" },
      { sym: "C_0", means: "Initial concentration of the polymer.", unit: "g/L" },
      { sym: "C_D", means: "Concentration at which the concentration stops and the washing begins.", unit: "g/L" },
      { sym: "c_g", means: "Gel concentration of the polymer at the wall.", unit: "g/L" },
      { sym: "L", means: "Logarithm of the ratio of the gel concentration to \\(C_D\\)." },
      { sym: "t_\\mathrm{conc}", means: "Time of the concentration stage.", unit: "h" },
      { sym: "c_{s,0}", means: "Initial salt concentration.", unit: "g/L" },
      { sym: "c_{s,f}", means: "Final salt concentration wanted.", unit: "g/L" },
      { sym: "R_s", means: "Observed rejection of the salt, taken constant." },
      { sym: "t", means: "Total time of the two stages, concentration plus washing.", unit: "h" },
    ],
    note: "For N tending to infinity the total-time optimum tends to c_g/e, the optimum of the washing alone.  It needs N above one.",
    leadsTo: { tool: "uf-optimal-control", toolLabel: "When to wash", stepTitle: "The best moment to open the valve",
      body: "That chapter runs the batch at many switches.  With a last concentration after the wash the best switch is c_g/e, and it says why." },
  },
  {
    n: 5,
    title: "The plant: area, time and the washout curve",
    body: "At the scale of the industrial problem the same two stages fix the membrane area.  The polymer mass \\(m\\) "
      + "of the batch is constant; the volume falls as the permeate leaves, so the concentration stage is an integral "
      + "of the gel flux over the rising concentration, and the washing at constant volume takes \\(N\\) times the "
      + "retained volume at the flux of \\(C_D\\).  Given the time allowed, the area follows; a margin is then "
      + "added.  During the washing the salt falls as \\(\\exp[-(1-R_s)n]\\) with the diavolumes \\(n\\) already "
      + "used.  The washing is counted from the salt of the feed, which is right when the membrane lets the salt pass.  A "
      + "membrane that holds salt back also concentrates it in the first stage, and Problem 8 shows what that costs.  The polymer that passes the membrane, if its rejection is below one, is lost in both stages.",
    formula: String.raw`A = \frac{m}{k\,t}\left[\int_{C_0}^{C_D}\frac{dC}{C^2\ln(c_g/C)} + \frac{N}{C_D\ln(c_g/C_D)}\right]`,
    derivation: [
      { step: "The volume is \\(V = m/C\\) and leaves at the flux times the area, with the gel flux at the bulk concentration.",
        eq: String.raw`-\frac{dV}{dt} = A\,k\ln\frac{c_g}{C} \;\Rightarrow\; dt = \frac{m}{A k}\,\frac{dC}{C^2 \ln(c_g/C)}` },
      { step: "The washing runs at the volume \\(V_r = m/C_D\\) and the flux of \\(C_D\\) for \\(N V_r\\) of diafiltrate.",
        eq: String.raw`t_\mathrm{DF} = \frac{N V_r}{A k \ln(c_g/C_D)}` },
      { step: "Add the two times, set the total to the time allowed \\(t\\) and solve for the area.",
        eq: String.raw`A = \frac{m}{k\,t}\left[\int_{C_0}^{C_D}\frac{dC}{C^2\ln(c_g/C)} + \frac{N}{C_D\ln(c_g/C_D)}\right]` },
      { step: "Polymer lost for a rejection \\(R\\) over a concentration by the factor \\(\\mathrm{VCF}\\) and \\(N\\) diavolumes.",
        eq: String.raw`1 - \exp\left[(R-1)\left(\ln \mathrm{VCF} + N\right)\right]` },
    ],
    where: [
      { sym: "A", means: "Membrane area needed for the time allowed.", unit: "m2" },
      { sym: "m", means: "Mass of the retained polymer in the batch.", unit: "g" },
      { sym: "k", means: "Mass-transfer coefficient of the film, as a velocity.", unit: "L/(m2 h)" },
      { sym: "t", means: "Time allowed for the two stages.", unit: "h" },
      { sym: "C_0", means: "Initial concentration of the polymer.", unit: "g/L" },
      { sym: "C_D", means: "Concentration at which the washing begins.", unit: "g/L" },
      { sym: "c_g", means: "Gel concentration of the polymer at the wall.", unit: "g/L" },
      { sym: "N", means: "Number of diavolumes of washing." },
      { sym: "t_\\mathrm{DF}", means: "Time of the washing stage.", unit: "h" },
      { sym: "V_r", means: "Volume of the retentate at the end of the concentration.", unit: "L" },
      { sym: "R", means: "Rejection of the polymer by the membrane." },
      { sym: "\\mathrm{VCF}", means: "Volume concentration factor, the initial volume over the final one.  It equals the ratio of the concentrations only for a solute that is fully retained." },
    ],
    note: "The engine runs the two stages below; the page's own integral of the gel law stands beside it as a hand check.  Nothing here is a measurement.",
  },
];

export const UF_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "declared-membrane",
    title: "A declared membrane, not a measured one",
    body: "The fluxes are those of the engine's gel-polarization law with the case's declared permeance, film "
      + "coefficient and gel concentration, the values of the course's solution report.  Two student groups' own "
      + "fits of their own tables differ from them and from each other beyond their scatter; the page draws the "
      + "groups' points as measured and does not correct them.  Which membrane the laboratory uses and its "
      + "permeance are open.",
  },
  {
    id: "recorded-run",
    title: "Recorded, not live",
    body: "The first figure reads seven pressures by four solutions and the bench three pressures by four solutions, from recorded runs of two cases "
      + "with the same declared membrane.  The valve of the bench steps from one "
      + "recorded state to the next; the sweeps of pressure are not run in the "
      + "browser.  The plant at the end of the chapter is run in the browser.",
  },
  {
    id: "not-modelled",
    title: "What the model leaves out",
    body: "The pressure drop along the channel (both gauges read the same), the time to reach {@steady-state|steady state}, "
      + "fouling during the session, the temperature dependence of the flux, the osmotic pressure of the polymer "
      + "and the conductivity meter (the bench shows salt concentrations).  The balance under the cylinder is drawn switched off.  The salt passage is a declared "
      + "sieving coefficient, one value for the case; the observed rejection at each point, 1 - C_p/C_b, differs a little between points (the bulk and wall concentrations differ), and the real one moves with concentration.",
  },
  {
    id: "diafiltration-not-on-bench",
    title: "Diafiltration is not done on the bench",
    body: "The protocol says that the washing is not run in the session.  The optimum concentration of this page "
      + "is a calculation on the gel law and the three readings are shown side by side because the "
      + "choice among the parabola of the protocol and the others is the question the report discusses.",
  },
];
