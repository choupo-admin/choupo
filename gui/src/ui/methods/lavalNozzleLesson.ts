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
  The chapter "Compressible flow in a nozzle and the steam ejector" (C673,
  handbook form), in the order Vítor set on 2026-12-09: the three ideas
  (energy, mass, sound), the area-velocity relation derived with no step
  left out, worked examples, problems on paper, and only then the nozzle at
  a back pressure, the ejector, the ejector against a dry vacuum pump and
  the practical notes.

  Every relation here is the page's arithmetic on a perfect gas
  (lavalNozzle.ts); what the engine supplies to it is the ideal-gas heat
  capacity of the gas, from which the heat-capacity ratio is taken.  The
  engine has no nozzle unit.  Its ejector unit takes the states of the real
  steam; the page sets its stored results beside the perfect gas
  (ejectorUnit.ts).  Prose here quotes no number of a run.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { Regime } from "./lavalNozzle.js";
export type { LessonStep, SymbolGloss };

export const LAVAL_OPENING = "A gas that expands from a vessel through a short passage converts "
  + "enthalpy into velocity.  While the velocity \\(V\\) is below the speed of sound \\(a\\) a "
  + "narrowing passage accelerates the gas, as it does a liquid; above it the passage has to WIDEN "
  + "to accelerate the gas further, because the density then falls faster than the velocity rises.  "
  + "The two cases are one relation between the area \\(A\\) and the velocity, "
  + "\\(\\mathrm{d}A/A = (\\mathrm{Ma}^2 - 1)\\,\\mathrm{d}V/V\\), with \\(\\mathrm{Ma} = V/a\\) the "
  + "Mach number.  It follows that the velocity of sound is reached only at the narrowest section, "
  + "the throat; that a throat at the speed of sound passes a mass flow fixed by the upstream state "
  + "alone (it is choked); and that a supersonic jet needs a converging-diverging (Laval) nozzle.  "
  + "The chapter derives the relation from the energy balance, the mass balance and the speed of "
  + "sound, works it by hand for air and for a combustion gas, and then applies it to the nozzle at "
  + "a varying back pressure and to the steam ejector that holds the vacuum of a column.  Choking "
  + "in a pipe of constant area, where friction and not the area drives the gas to the speed of "
  + "sound, is the subject of the chapter Gas line.";

export const LAVAL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Energy: the stagnation enthalpy",
    body: "First idea: the energy of the gas is its enthalpy plus its kinetic energy, and with no "
      + "heat and no shaft work the sum is the same at every section.  The sum is the stagnation "
      + "enthalpy \\(h_0\\): the enthalpy the gas has where it is at rest, in the vessel that feeds "
      + "the nozzle.  Whatever the gas gains in velocity it pays for in enthalpy, so an accelerating "
      + "gas cools.  For a perfect gas (ideal gas with a constant heat capacity \\(c_p\\)) the "
      + "enthalpy is \\(c_p T\\) and the balance is written in temperature; \\(T_0\\) is the "
      + "stagnation temperature.  Friction does not change \\(h_0\\): it changes how much pressure "
      + "is left, not how much energy.",
    formula: String.raw`h_0 = h + \frac{V^2}{2} \qquad\qquad T_0 = T + \frac{V^2}{2\,c_p}`,
    where: [
      { sym: "h_0", means: "Specific stagnation enthalpy: the enthalpy of the gas brought to rest without heat or work.", unit: "J/kg" },
      { sym: "h", means: "Specific enthalpy of the gas at a section (static enthalpy).", unit: "J/kg" },
      { sym: "V", means: "Velocity of the gas at the section, uniform over it (one-dimensional flow).", unit: "m/s" },
      { sym: "T_0", means: "Stagnation temperature; the temperature in the feeding vessel.", unit: "K" },
      { sym: "T", means: "Temperature of the moving gas at the section (static temperature).", unit: "K" },
      { sym: "c_p", means: "Heat capacity at constant pressure, per unit mass, taken constant.", unit: "J/(kg K)" },
    ],
  },
  {
    n: 2,
    title: "Mass: the continuity equation",
    body: "Second idea: in steady flow the same mass crosses every section each second.  For a "
      + "liquid the density is constant, so the velocity is inversely proportional to the area and "
      + "nothing else can happen.  For a gas the density \\(\\rho\\) is a third factor: where the "
      + "density falls, the product \\(V A\\) must rise.  Taking the logarithm of the mass flow and "
      + "differentiating gives the form used below, in which each term is a relative change.",
    formula: String.raw`\dot m = \rho\,V\,A = \text{constant} \qquad\qquad \frac{\mathrm{d}\rho}{\rho} + \frac{\mathrm{d}V}{V} + \frac{\mathrm{d}A}{A} = 0`,
    where: [
      { sym: "\\dot m", means: "Mass flow through the passage.", unit: "kg/s" },
      { sym: "\\rho", means: "Density of the gas at the section.", unit: "kg/m3" },
      { sym: "A", means: "Cross-section of the passage at the section.", unit: "m2" },
    ],
  },
  {
    n: 3,
    title: "Sound: the Mach number",
    defines: [
      { id: "mach-number", name: "Mach number",
        terms: ["Mach number", "Mach numbers"] },
    ],
    body: "Third idea: a small pressure disturbance travels through a gas at a definite speed, the "
      + "speed of sound \\(a\\).  It is the speed at which one part of the gas can tell another that "
      + "the pressure has changed.  A gas moving slower than \\(a\\) is warned of what lies "
      + "downstream and adjusts to it; a gas moving faster is not, and what happens downstream "
      + "cannot reach back.  The Mach number is the velocity measured in that unit.  The speed of "
      + "sound follows from a mass and a momentum balance on a weak pressure pulse, and the "
      + "compression in the pulse is too fast for heat to flow and too weak to dissipate, so it is "
      + "isentropic.  In a perfect gas \\(a\\) depends on the temperature only, and falls along a "
      + "nozzle as the gas cools.",
    derivation: [
      { step: "Ride on a weak pulse moving at a into still gas: the gas enters at a and leaves at a - dV, denser by d rho.  Mass balance across the pulse, to first order.",
        eq: String.raw`\rho\,a = (\rho + \mathrm{d}\rho)(a - \mathrm{d}V) \;\Rightarrow\; a\,\mathrm{d}\rho = \rho\,\mathrm{d}V` },
      { step: "Momentum balance across the pulse: the pressure rise decelerates the mass {@flux|flux} rho a by dV.",
        eq: String.raw`\mathrm{d}p = \rho\,a\,\mathrm{d}V` },
      { step: "Eliminate dV between the two.  The change is isentropic, which the subscript s records.",
        eq: String.raw`a^2 = \left(\frac{\partial p}{\partial \rho}\right)_{s}` },
      { step: "For a perfect gas an isentropic change has p proportional to rho to the power k, so dp/d rho = k p / rho, and p / rho = R T / M.",
        eq: String.raw`a^2 = \frac{k\,p}{\rho} = \frac{k\,R\,T}{M}` },
    ],
    formula: String.raw`a = \sqrt{\frac{k\,R\,T}{M}} \qquad\qquad \mathrm{Ma} = \frac{V}{a}`,
    where: [
      { sym: "a", means: "Speed of sound in the gas at the local temperature.", unit: "m/s" },
      { sym: "p", means: "Pressure of the gas at the section (static pressure).", unit: "Pa" },
      { sym: "s", means: "Specific {@entropy|entropy}, per unit mass; the subscript says the derivative is taken at constant entropy.", unit: "J/(kg K)" },
      { sym: "k", means: "Heat-capacity ratio, c_p over c_v; written gamma in aerodynamics texts.", unit: "-" },
      { sym: "R", means: "Universal gas constant.", unit: "J/(mol K)" },
      { sym: "M", means: "Molar mass of the gas.", unit: "kg/mol" },
      { sym: "\\mathrm{Ma}", means: "Mach number: the velocity over the local speed of sound.", unit: "-" },
    ],
    note: "The heat-capacity ratio on this page is the engine's: its property package returns the "
      + "ideal-gas heat capacity of the gas from the catalogue records, and the ratio is that heat "
      + "capacity over itself less R.  The speed of sound is the page's arithmetic on it.",
  },
  {
    n: 4,
    title: "The area-velocity relation",
    body: "The three ideas combine into one relation between the change of area and the change "
      + "of velocity of a frictionless, adiabatic flow.  Its sign is the whole subject.  For "
      + "\\(\\mathrm{Ma} < 1\\) the bracket is negative: the velocity rises where the area falls.  "
      + "For \\(\\mathrm{Ma} > 1\\) it is positive: the velocity rises where the area RISES, because "
      + "the density then falls by \\(\\mathrm{Ma}^2\\) times the relative gain in velocity (fifth "
      + "line of the derivation) and the mass flow can only be kept by a larger area.  At "
      + "\\(\\mathrm{Ma} = 1\\) the change of area is zero: the speed of sound is reached where the "
      + "area is a minimum, at a throat, and nowhere else.  A converging nozzle alone therefore "
      + "never exceeds the speed of sound, whatever the pressure behind it.",
    derivation: [
      { step: "Mass (step 2), in relative changes.",
        eq: String.raw`\frac{\mathrm{d}\rho}{\rho} + \frac{\mathrm{d}V}{V} + \frac{\mathrm{d}A}{A} = 0` },
      { step: "Energy (step 1), differentiated: what the gas gains in kinetic energy it loses in enthalpy.",
        eq: String.raw`\mathrm{d}h + V\,\mathrm{d}V = 0` },
      { step: "No friction and no heat: the entropy does not change, and the property relation T ds = dh - dp/rho gives dh = dp/rho.",
        eq: String.raw`T\,\mathrm{d}s = \mathrm{d}h - \frac{\mathrm{d}p}{\rho} = 0 \;\Rightarrow\; \mathrm{d}h = \frac{\mathrm{d}p}{\rho}` },
      { step: "Put the third line in the second: the pressure falls where the velocity rises (Euler's equation).",
        eq: String.raw`\frac{\mathrm{d}p}{\rho} = -V\,\mathrm{d}V` },
      { step: "Sound (step 3): at constant entropy dp = a^2 d rho.  Replace dp, then divide by a^2 and write V dV as V^2 dV/V.",
        eq: String.raw`\frac{\mathrm{d}\rho}{\rho} = \frac{\mathrm{d}p}{\rho\,a^2} = -\frac{V\,\mathrm{d}V}{a^2} = -\mathrm{Ma}^2\,\frac{\mathrm{d}V}{V}` },
      { step: "Put that relative change of density in the mass balance of the first line.",
        eq: String.raw`-\mathrm{Ma}^2\,\frac{\mathrm{d}V}{V} + \frac{\mathrm{d}V}{V} + \frac{\mathrm{d}A}{A} = 0` },
      { step: "Collect the two terms in dV/V.",
        eq: String.raw`\frac{\mathrm{d}A}{A} = \left(\mathrm{Ma}^2 - 1\right)\frac{\mathrm{d}V}{V}` },
    ],
    formula: String.raw`\frac{\mathrm{d}A}{A} = \left(\mathrm{Ma}^2 - 1\right)\frac{\mathrm{d}V}{V}`,
    where: [],
    note: "Nothing in the derivation used the perfect gas: the relation holds for any fluid, steam "
      + "near saturation included, with that fluid's own speed of sound.",
  },
  {
    n: 5,
    title: "Isentropic flow and the choked throat",
    body: "For a perfect gas the energy balance and the isentropic relation give the temperature, "
      + "the pressure and the density at a section as functions of the Mach number there and of "
      + "the stagnation state.  The mass balance between a section and the section where "
      + "\\(\\mathrm{Ma} = 1\\) gives the area ratio \\(A/A^{*}\\); it has a minimum of 1 at "
      + "\\(\\mathrm{Ma} = 1\\), and every larger value is met by two Mach numbers, one subsonic and "
      + "one supersonic.  At the sonic throat the pressure is the critical pressure \\(p^{*}\\), "
      + "about half the stagnation pressure for common gases; while the pressure downstream is "
      + "below it the throat stays sonic and the mass flow is the choked flow, proportional to "
      + "\\(p_0\\) and to the throat area and independent of anything downstream.",
    derivation: [
      { step: "Energy with h = c_p T, and c_p = k R / ((k - 1) M), V^2 = Ma^2 k R T / M.",
        eq: String.raw`\frac{T_0}{T} = 1 + \frac{V^2}{2\,c_p\,T} = 1 + \frac{k-1}{2}\,\mathrm{Ma}^2` },
      { step: "Isentropic change of a perfect gas between the section and the stagnation state.",
        eq: String.raw`\frac{p_0}{p} = \left(\frac{T_0}{T}\right)^{k/(k-1)} \qquad \frac{\rho_0}{\rho} = \left(\frac{T_0}{T}\right)^{1/(k-1)}` },
      { step: "Mass balance between the section and the sonic section: rho V A = rho* a* A*, with V = Ma a and a proportional to the square root of T.",
        eq: String.raw`\frac{A}{A^{*}} = \frac{\rho^{*}\,a^{*}}{\rho\,V} = \frac{1}{\mathrm{Ma}}\left[\frac{2}{k+1}\left(1 + \frac{k-1}{2}\,\mathrm{Ma}^2\right)\right]^{\frac{k+1}{2(k-1)}}` },
      { step: "The mass flow of the sonic throat, rho* a* A*, written with the stagnation state.",
        eq: String.raw`\dot m = A^{*}\,p_0\,\sqrt{\frac{k\,M}{R\,T_0}}\left(\frac{2}{k+1}\right)^{\frac{k+1}{2(k-1)}}` },
    ],
    formula: String.raw`\frac{p^{*}}{p_0} = \left(\frac{2}{k+1}\right)^{k/(k-1)} \qquad \dot m_\mathrm{choked} = A^{*}\,p_0\,\sqrt{\frac{k\,M}{R\,T_0}}\left(\frac{2}{k+1}\right)^{\frac{k+1}{2(k-1)}}`,
    where: [
      { sym: "p_0", means: "Stagnation pressure: the pressure in the feeding vessel.", unit: "Pa" },
      { sym: "\\rho_0", means: "Stagnation density, at the stagnation pressure and temperature.", unit: "kg/m3" },
      { sym: "A^{*}", means: "Area of the section where the Mach number is 1; the throat of a choked nozzle.", unit: "m2" },
      { sym: "\\rho^{*}", means: "Density at the sonic section.", unit: "kg/m3" },
      { sym: "a^{*}", means: "Speed of sound, and velocity, at the sonic section.", unit: "m/s" },
      { sym: "p^{*}", means: "Pressure at the sonic section (critical pressure).", unit: "Pa" },
      { sym: "\\dot m_\\mathrm{choked}", means: "Mass flow of a nozzle whose throat is sonic.", unit: "kg/s" },
    ],
    leadsTo: {
      tool: "gas-line",
      toolLabel: "Compressible flow of a gas in a pipe",
      stepTitle: "Mach number and choked flow",
      body: "In a pipe of constant area the gas is driven to the speed of sound by friction, at the "
        + "END of the line and not at a throat; the longest line a flow can use is that limit.  "
        + "That chapter runs on the engine's pipe unit.",
    },
  },
  {
    n: 6,
    title: "Normal shock",
    body: "A supersonic flow cannot be slowed gradually by a pressure that rises downstream, "
      + "because the rise cannot travel upstream.  It is slowed across a normal shock: a surface a "
      + "few molecular free paths thick, across which the gas passes from supersonic to subsonic, "
      + "its pressure, density and temperature rising at once.  Mass, momentum and energy are "
      + "conserved across it, so \\(T_0\\) is unchanged; the entropy rises, so the stagnation "
      + "pressure falls, and that loss is what the shock costs.  The relations follow from the "
      + "three balances between the state ahead (1) and behind (2) for a perfect gas.  A shock "
      + "can only go from supersonic to subsonic: the reverse would lower the entropy.",
    formula: String.raw`\mathrm{Ma}_2^2 = \frac{1 + \frac{k-1}{2}\,\mathrm{Ma}_1^2}{k\,\mathrm{Ma}_1^2 - \frac{k-1}{2}} \qquad \frac{p_2}{p_1} = 1 + \frac{2k}{k+1}\left(\mathrm{Ma}_1^2 - 1\right) \qquad \frac{\rho_2}{\rho_1} = \frac{(k+1)\,\mathrm{Ma}_1^2}{(k-1)\,\mathrm{Ma}_1^2 + 2}`,
    where: [
      { sym: "\\mathrm{Ma}_1", means: "Mach number just ahead of the shock (above 1).", unit: "-" },
      { sym: "\\mathrm{Ma}_2", means: "Mach number just behind the shock (below 1).", unit: "-" },
      { sym: "p_1", means: "Pressure just ahead of the shock.", unit: "Pa" },
      { sym: "p_2", means: "Pressure just behind the shock.", unit: "Pa" },
      { sym: "\\rho_1", means: "Density just ahead of the shock.", unit: "kg/m3" },
      { sym: "\\rho_2", means: "Density just behind the shock.", unit: "kg/m3" },
    ],
    note: "The stagnation pressure ratio across the shock is the density ratio to the power "
      + "k/(k-1) times the inverse pressure ratio to the power 1/(k-1).",
  },
  {
    n: 7,
    title: "The nozzle at a back pressure",
    body: "A converging-diverging nozzle is fed from a vessel at \\(p_0\\) and discharges into a "
      + "space at the back pressure \\(p_b\\).  Its exit area over its throat area fixes two "
      + "isentropic flows with a sonic throat, one subsonic and one supersonic in the diverging "
      + "part, and with them three back pressures.  Above the first, \\(p_{b1}\\), the flow is "
      + "subsonic throughout: the nozzle is a venturi, and the mass flow depends on the back "
      + "pressure.  At \\(p_{b1}\\) the throat becomes sonic and the mass flow reaches the choked "
      + "value, which no lower back pressure can raise.  Between \\(p_{b1}\\) and the second, "
      + "\\(p_{b2}\\), the gas is supersonic past the throat up to a normal shock that stands "
      + "inside the diverging part, and subsonic from there to the exit; the shock sits where its "
      + "loss makes the exit pressure equal the back pressure, and moves toward the exit as the "
      + "back pressure falls.  At \\(p_{b2}\\) the shock is at the exit plane.  Between \\(p_{b2}\\) "
      + "and the third, \\(p_{b3}\\), the flow inside is the full supersonic one and the jet leaves "
      + "at a pressure BELOW the back pressure (over-expanded) and is compressed outside by "
      + "oblique shocks.  At \\(p_{b3}\\), the design condition, the jet leaves at the back "
      + "pressure.  Below it the jet leaves at a pressure above the back pressure "
      + "(under-expanded) and expands further outside.",
    formula: String.raw`\frac{p_{b3}}{p_0} = \left(1 + \frac{k-1}{2}\,\mathrm{Ma}_e^2\right)^{-k/(k-1)} \qquad \frac{p_{b2}}{p_{b3}} = 1 + \frac{2k}{k+1}\left(\mathrm{Ma}_e^2 - 1\right)`,
    where: [
      { sym: "p_b", means: "Back pressure: the pressure of the space the nozzle discharges into.", unit: "Pa" },
      { sym: "p_{b1}", means: "Back pressure at which the throat just becomes sonic; the exit pressure of the subsonic isentropic flow.", unit: "Pa" },
      { sym: "p_{b2}", means: "Back pressure that holds a normal shock at the exit plane.", unit: "Pa" },
      { sym: "p_{b3}", means: "Design back pressure: the exit pressure of the supersonic isentropic flow.", unit: "Pa" },
      { sym: "\\mathrm{Ma}_e", means: "Exit Mach number of the supersonic isentropic flow, the supersonic root of the area ratio at the exit.", unit: "-" },
    ],
  },
  {
    n: 8,
    title: "The steam ejector",
    body: "An ejector is a compressor with no moving part.  Motive steam expands through a Laval "
      + "nozzle to the suction pressure \\(P_s\\) and leaves as a supersonic jet; the jet entrains "
      + "the gas of the suction chamber and the two mix in a converging section and a constant-area "
      + "throat; the mixture, still supersonic, passes a shock and is slowed in a diffuser, which "
      + "recovers pressure up to the discharge pressure \\(P_d\\).  Its two numbers are the "
      + "entrainment ratio \\(\\omega\\), kilograms of suction gas per kilogram of motive steam, "
      + "and the compression ratio \\(P_d/P_s\\).  The page's model is the simplest that conserves "
      + "energy and momentum: the nozzle is isentropic within an efficiency, the two streams mix "
      + "at the suction pressure with the suction gas taken at rest, and the diffuser recovers the "
      + "mixture's kinetic energy within an efficiency.  A larger compression ratio leaves less "
      + "momentum per kilogram of mixture and so a smaller \\(\\omega\\).  A built ejector has one "
      + "more property the model's equations do not show and the figure does: its entrainment is "
      + "constant while the discharge pressure is below a critical value, because both streams "
      + "are choked inside it and the discharge cannot be felt upstream, and it collapses above "
      + "that value.",
    formula: String.raw`V_m = \sqrt{2\,\eta_n\,c_p\,T_m\left[1 - \left(\frac{P_s}{P_m}\right)^{(k-1)/k}\right]} \qquad V_x = \frac{\sqrt{\eta_x}\,V_m}{1+\omega} \qquad \frac{P_d}{P_s} = \left(1 + \frac{\eta_d\,V_x^2}{2\,c_p\,T_x}\right)^{k/(k-1)}`,
    where: [
      { sym: "V_m", means: "Velocity of the motive jet at the nozzle exit, expanded to the suction pressure.", unit: "m/s" },
      { sym: "\\eta_n", means: "Efficiency of the motive nozzle (assumed).", unit: "-" },
      { sym: "T_m", means: "Temperature of the motive steam at the nozzle inlet.", unit: "K" },
      { sym: "P_s", means: "Suction pressure: the pressure of the vessel the ejector evacuates.", unit: "Pa" },
      { sym: "P_m", means: "Pressure of the motive steam at the nozzle inlet.", unit: "Pa" },
      { sym: "V_x", means: "Velocity of the mixed stream, from the momentum balance.", unit: "m/s" },
      { sym: "\\eta_x", means: "Efficiency of the mixing, applied to the momentum (assumed).", unit: "-" },
      { sym: "\\omega", means: "Entrainment ratio: mass flow of suction gas over mass flow of motive steam.", unit: "kg/kg" },
      { sym: "P_d", means: "Discharge pressure of the ejector.", unit: "Pa" },
      { sym: "\\eta_d", means: "Efficiency of the diffuser (assumed).", unit: "-" },
      { sym: "T_x", means: "Static temperature of the mixed stream, from the energy balance of the two streams less the mixture's kinetic energy.", unit: "K" },
    ],
    note: "The model is the page's: a hand estimate with three assumed efficiencies and one perfect gas on "
      + "both sides.  The engine's ejector unit writes the same balances with the same three efficiencies and "
      + "takes the states of the real steam, which condenses in part inside the nozzle and gives its {@latent-heat|latent heat} to the jet.  The table after the curves "
      + "sets the two side by side.  Both show directions: an ejector is bought on its maker's tested "
      + "curve.",
  },
  {
    n: 9,
    title: "Ejector against a dry vacuum pump",
    body: "The same vacuum can be held by a dry screw pump.  The ejector spends motive steam: "
      + "the load over the entrainment ratio in each stage, and every kilogram of it leaves as "
      + "condensate that has touched the process vapor, so it is an effluent as well as a cost.  "
      + "The pump spends electricity: the work of compressing the load alone to the atmosphere, "
      + "over its efficiency, and it makes no effluent.  Several ejector stages in series are "
      + "needed for a deep vacuum, since one stage reaches a limited compression ratio; a "
      + "condenser between two stages removes the motive steam of the first so that the second "
      + "compresses the non-condensable load only.  Without it the second stage must also "
      + "compress the first stage's steam.",
    formula: String.raw`\dot m_m = \frac{\dot m_s}{\omega} \qquad\qquad W = \frac{\dot m_s\,c_p\,T_s}{\eta_p}\left[\left(\frac{P_d}{P_s}\right)^{(k-1)/k} - 1\right]`,
    where: [
      { sym: "\\dot m_m", means: "Mass flow of motive steam of one stage.", unit: "kg/s" },
      { sym: "\\dot m_s", means: "Mass flow of the load drawn from the suction.", unit: "kg/s" },
      { sym: "W", means: "Shaft power of the pump: adiabatic compression of the load over an overall efficiency.", unit: "W" },
      { sym: "T_s", means: "Temperature of the load at the suction.", unit: "K" },
      { sym: "\\eta_p", means: "Overall efficiency of the pump (assumed).", unit: "-" },
    ],
    leadsTo: { tool: "vacuum-system", toolLabel: "The vacuum system of a column", stepTitle: "Ejector or pump",
      body: "That chapter follows the gas of one column through stages, condensers and pumps, with the energy of a year for each." },
  },
  {
    n: 10,
    title: "Practical notes",
    body: "A choked orifice is a flow meter and a flow limiter: its mass flow is proportional to "
      + "the upstream absolute pressure and independent of the downstream pressure while that "
      + "stays below the critical pressure, so a restriction orifice sets a purge, and a relief "
      + "valve is sized on its throat.  Lowering the "
      + "downstream pressure further adds nothing, and raising the upstream pressure adds flow in "
      + "proportion.  An ejector's motive nozzle is such an orifice: its steam consumption is set "
      + "by the steam pressure and the throat, whatever the load, so an ejector at half load uses "
      + "the full steam.  Motive steam below the design pressure passes less mass and momentum and "
      + "lowers the critical discharge pressure; if that falls below the pressure the next stage "
      + "or the condenser imposes, the ejector breaks and the column pressure jumps, and it "
      + "recovers only at a pressure well above the one at which it broke.  Steam above the design "
      + "pressure does not add capacity: the throat of the mixing section is already choked, and "
      + "the extra steam takes the room of the load.  Wet steam erodes the nozzle and gives an "
      + "unstable vacuum; a separator and a trap ahead of the nozzle, and insulation up to it, are "
      + "part of the ejector.  A condenser between stages works only where the stage's discharge "
      + "pressure is above the {@vapour-pressure|vapor pressure} of water at the cooling-water temperature, which "
      + "is why the first stage of a deep vacuum discharges straight into the second and why warm cooling "
      + "water in summer raises the column pressure.  An ejector below its design load pulls a "
      + "deeper vacuum than asked; the pressure is controlled by bleeding gas or recycled "
      + "discharge into the suction, never by {@throttling|throttling} the motive steam.  The discharge of the "
      + "last stage and the barometric legs of the condensers need their height: a condenser "
      + "under vacuum drains only through a leg taller than the water column the atmosphere "
      + "supports.",
  },
];

export const LAVAL_LIMITS: readonly LessonLimit[] = [
  {
    id: "perfect-gas",
    title: "A perfect gas with one heat-capacity ratio.",
    body: "Every relation takes the heat-capacity ratio constant along the flow, at the engine's "
      + "value at the stagnation temperature.  The ratio rises as the gas cools in the nozzle; "
      + "for a strong expansion of a hot gas the error is of a few percent in the area ratio.  "
      + "Steam is treated as a gas that never condenses.  In a real motive nozzle part of it condenses "
      + "and gives its latent heat back to the jet, so the page's jet is too slow and its entrainment "
      + "ratio too low for steam at equilibrium.  The table in the section on the ejector gives the size of "
      + "the difference.",
  },
  {
    id: "one-dimensional",
    title: "One-dimensional, frictionless, adiabatic.",
    body: "The flow is uniform over each section, without wall friction and without heat exchange, "
      + "and the shock is normal and of no thickness.  A real diverging section separates under a "
      + "strong adverse pressure, so the shock inside it is a system of oblique shocks.  The jets "
      + "outside the exit are drawn as SCHEMATICS: the kind of wave (oblique shocks for the "
      + "over-expanded jet, expansion fans for the under-expanded one) follows the regime, while "
      + "the positions and the angles of the waves are drawn by hand and carry no computed value.",
  },
  {
    id: "ejector-model",
    title: "The ejector is a model with assumed efficiencies.",
    body: "Constant-pressure mixing, the suction gas at rest, one gas on both sides and three "
      + "efficiencies typed by the page.  The plateau of the fixed ejector is drawn flat up to "
      + "the design discharge pressure because both streams are choked there; the fall beyond it "
      + "follows the mixing model and is steeper in a real ejector.  The air-equivalent "
      + "corrections of the industry standards for the molar mass and temperature of the load are "
      + "not applied.",
  },
  {
    id: "no-engine-unit",
    title: "The curves are the page's, and nothing here is held to a measured ejector.",
    body: "The engine has no nozzle unit.  The nozzle, the shock and the ejector of the curves are the page's "
      + "arithmetic on the engine's heat capacity, checked against the tabulated values of the perfect gas "
      + "and against their own balances.  The engine's ejector unit appears in one table, as stored results.  It "
      + "is a set of balances with declared efficiencies too, checked against its own balances and against a "
      + "formula in closed form for a perfect gas.  No measured ejector stands behind either.",
  },
  {
    id: "costs",
    title: "The comparison is of steam and electricity only.",
    body: "Prices, running hours and the pump's efficiency are inputs of the reader.  The cost of "
      + "the machines, of cooling water, of treating the condensate and of maintenance is not "
      + "computed.",
  },
];

/** What the figure draws outside the exit plane, per regime (C673): a SCHEMATIC whose kind of wave
 *  follows `nozzleState(...).regime`, the regime the boundaries p_b1, p_b2, p_b3 of `backLimits`
 *  decide.  Nothing is computed here: a table of words.  The sentence is the one the step shows. */
export type JetKind = "obliqueShocks" | "expansionFans" | "parallel" | "none";
export const JET_SCHEMATIC: Readonly<Record<Regime, { kind: JetKind; sentence: string }>> = {
  subsonic: { kind: "none", sentence: "Subsonic throughout, the exit flow leaves at the back pressure and the stream outside shows no wave." },
  shockInside: { kind: "none", sentence: "The normal shock stands inside the diverging part, the exit flow is subsonic and leaves at the back pressure, so the stream outside shows no wave." },
  overexpanded: { kind: "obliqueShocks", sentence: "Over-expanded: the jet leaves below the back pressure, narrows outside and is compressed by oblique shocks that start at the lips of the exit." },
  design: { kind: "parallel", sentence: "Design condition: the jet leaves at the back pressure and stays parallel, without waves." },
  underexpanded: { kind: "expansionFans", sentence: "Under-expanded: the jet leaves above the back pressure and expands outside through fans that start at the lips of the exit, so the jet swells." },
};
