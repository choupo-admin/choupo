/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  crystallizationLesson -- the text of the chapter `crystallization` (BACKLOG
  C1033, part 1).  The equations are those of
  src/unitOperations/crystallisation/Crystalliser.cpp and of the Theory Guide
  (ch:crystalliser, ch:crystalliser-fvm).  The text quotes no engine number:
  the examples take theirs from crystallizationFacts.ts.

  ONE CORRECTION to what the Theory Guide said until this chapter: a growth
  rate LINEAR in size brings m_j itself into the equation of m_j, not m_(j+1),
  so those equations still close; they stop closing for any other dependence
  (a square brings m_(j+1), a fractional power a moment of fractional order).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const CRYST_TITLE = "Crystallization";

export const CRYST_OPENING = "Crystallization separates a dissolved solid from its solution, and it delivers a product "
  + "with a {@particle-size-distribution|size distribution}.  Two questions follow.  How much solid forms is a matter of solubility and of the solute "
  + "balance.  How large the crystals are depends on the rates of nucleation and growth and on the time the crystals stay in "
  + "the vessel; the balance that joins them is written over crystal size, the population balance.  The moments of the "
  + "distribution, \\(m_j = \\int_0^\\infty L^j n\\,\\mathrm{d}L\\), turn it into the quantities that are specified and measured: number, "
  + "length, area and mass of crystals, mean size and spread.";

export const CRYST_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Solubility and supersaturation",
    defines: [
      { id: "supersaturation", name: "Supersaturation", terms: ["supersaturation ratio", "supersaturation"] },
      { id: "metastable-zone", name: "Metastable zone", terms: ["metastable zone"] },
    ],
    body: "The solubility \\(c^{*}\\) is the mass of solute per unit mass of solvent in a solution at equilibrium with its "
      + "crystals; it depends on temperature and on the solvent.  A solution that holds more than \\(c^{*}\\) is supersaturated, and "
      + "the supersaturation ratio \\(S\\) is its concentration divided by the solubility at the same temperature.  Crystals grow "
      + "when \\(S > 1\\), stay as they are at \\(S = 1\\) and dissolve when \\(S < 1\\).  A clear solution can be kept supersaturated for a "
      + "long time: the metastable zone is the range between the solubility curve and the concentration at which "
      + "crystals appear by themselves.  In that range existing crystals grow while few new ones form, so a "
      + "crystallizer is operated inside it.  Its width is a measured quantity: it depends on the cooling "
      + "rate, the stirring, the impurities and the crystals already present.",
    formula: String.raw`S = \frac{c}{c^{*}(T)} \qquad c = \frac{w_\mathrm{solute}}{w_\mathrm{solvent}}`,
    where: [
      { sym: "S", means: "Supersaturation ratio.", unit: "-" },
      { sym: "c", means: "Concentration of dissolved solute, mass of solute per mass of solvent.", unit: "kg/kg" },
      { sym: "c^{*}", means: "Solubility: the value of c at equilibrium with the crystals.", unit: "kg/kg" },
      { sym: "T", means: "Temperature of the solution.", unit: "K" },
      { sym: "w_\\mathrm{solute}", means: "Mass flow of dissolved solute.", unit: "kg/s" },
      { sym: "w_\\mathrm{solvent}", means: "Mass flow of solvent.", unit: "kg/s" },
    ],
    note: "The solubility of sucrose is a polynomial in temperature on the record of the component.  That of sodium chloride "
      + "comes from the activity of its ions and one measured solubility at 25 °C.",
  },
  {
    n: 2,
    title: "Yield and mass balance: cooling, evaporation, antisolvent",
    defines: [{ id: "antisolvent", name: "Antisolvent", terms: ["antisolvent"] }],
    body: "The magma is the suspension of crystals in their mother liquor, the solution left around them.  If the crystals have time to "
      + "reach equilibrium the mother liquor leaves saturated, and the crystals formed are the solute that enters minus the "
      + "solute that the solvent can still hold.  The balance shows the three ways to form crystals.  Cooling lowers \\(c^{*}\\); it "
      + "suits a solute whose solubility rises steeply with temperature.  Evaporation lowers \\(w_\\mathrm{solvent}\\); it suits a "
      + "solute whose solubility is nearly flat, and it costs the {@latent-heat|heat of vaporization}.  An antisolvent is a second liquid, "
      + "miscible with the solvent, in which the solute is much less soluble; it lowers \\(c^{*}\\) at constant temperature, suits a "
      + "flat solubility curve or a solute that heat would damage, and leaves a mixed solvent to be separated and recycled.  "
      + "The slope of the solubility curve decides between cooling and the other two.",
    formula: String.raw`w_\mathrm{crystals} = w_\mathrm{in} - c^{*}(T)\,w_\mathrm{solvent} \qquad Y = \frac{w_\mathrm{crystals}}{w_\mathrm{in}} = 1 - \frac{c^{*}(T)}{c_\mathrm{in}}`,
    where: [
      { sym: "w_\\mathrm{crystals}", means: "Mass flow of crystals formed.", unit: "kg/s" },
      { sym: "w_\\mathrm{in}", means: "Mass flow of solute in the feed.", unit: "kg/s" },
      { sym: "c^{*}", means: "Solubility at the outlet temperature and solvent composition.", unit: "kg/kg" },
      { sym: "T", means: "Temperature at which the mother liquor leaves.", unit: "K" },
      { sym: "w_\\mathrm{solvent}", means: "Mass flow of solvent in the mother liquor.", unit: "kg/s" },
      { sym: "Y", means: "Yield: the share of the solute recovered as crystals.", unit: "-" },
      { sym: "c_\\mathrm{in}", means: "Solute of the feed per unit mass of the solvent that leaves.", unit: "kg/kg" },
    ],
    note: "The relation holds for a solute that crystallizes without solvent.  A hydrate carries water into the crystal, and "
      + "both balances then change.",
    leadsTo: { tool: "model-fitting", toolLabel: "One table, many measurements", stepTitle: "The hardest target: salt, water, alcohol, a crystal and temperature",
      body: "The solubility in the mixed solvent is taken as given here.  That section shows what a model needs to supply it, and which measurements fix each part." },
  },
  {
    n: 3,
    title: "Nucleation and growth rates",
    defines: [
      { id: "nucleation-rate", name: "Nucleation rate", terms: ["nucleation rate", "rate of nucleation"] },
      { id: "crystal-growth-rate", name: "Crystal growth rate", terms: ["crystal growth rate"] },
    ],
    body: "Two rates act on a supersaturated solution.  The nucleation rate \\(B_0\\) is the number of new crystals that appear per unit "
      + "volume of suspension and unit time, at a size that is taken as zero.  The crystal growth rate \\(G\\) is the velocity at which "
      + "the characteristic size \\(L\\) of a crystal increases.  Nucleation is primary when the crystals form from "
      + "a clear solution, and secondary when they come from crystals already present, by contact with the stirrer, the "
      + "wall and one another; secondary nucleation grows with the magma density \\(M_T\\), the mass of crystals per volume "
      + "of suspension.  Both rates are fitted to measurements as powers of \\(S - 1\\).  The order of nucleation \\(b\\) is usually larger than "
      + "that of growth \\(g\\), and this is the key to the size of the product: a high supersaturation "
      + "multiplies the number of crystals more than their growth, and gives many small ones.",
    formula: String.raw`G = \frac{\mathrm{d}L}{\mathrm{d}t} = k_g\,(S-1)^{g} \qquad B_0 = k_b\,(S-1)^{b}\,M_T^{\,p}`,
    where: [
      { sym: "G", means: "Crystal growth rate: increase of the characteristic size per unit time.", unit: "m/s" },
      { sym: "L", means: "Characteristic size of a crystal.", unit: "m" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "k_g", means: "Growth constant, fitted to measurements.", unit: "m/s" },
      { sym: "S", means: "Supersaturation ratio.", unit: "-" },
      { sym: "g", means: "Order of growth.", unit: "-" },
      { sym: "B_0", means: "Nucleation rate: new crystals per volume of suspension and time.", unit: "1/(m3 s)" },
      { sym: "k_b", means: "Nucleation constant, fitted to measurements.", unit: "1/(m3 s) for p = 0" },
      { sym: "b", means: "Order of nucleation.", unit: "-" },
      { sym: "M_T", means: "Magma density: mass of crystals per volume of suspension.", unit: "kg/m3" },
      { sym: "p", means: "Exponent of the magma density: 0 for primary nucleation, about 1 for secondary.", unit: "-" },
    ],
    note: "The constants belong to one solution in one vessel and are declared by the case.  Those of the sugar "
      + "and salt cases here are illustrative, with p = 0.",
  },
  {
    n: 4,
    title: "Population balance of the stirred continuous crystallizer",
    defines: [
      { id: "population-balance", name: "Population balance", terms: ["population balance"] },
      { id: "population-density", name: "Population density", terms: ["population density"] },
    ],
    body: "The population density \\(n(L)\\) counts crystals by size: \\(n\\,\\mathrm{d}L\\) is the number of crystals per unit volume "
      + "of suspension with a size between \\(L\\) and \\(L + \\mathrm{d}L\\).  The population balance is the balance of the number of crystals over an "
      + "interval of size.  Crystals enter the interval by growing across its lower limit and leave it by growing across its "
      + "upper limit or with the product.  The vessel considered is stirred, continuous and at {@steady-state|steady state}, receives a clear feed "
      + "and withdraws a product with the composition of the suspension; it is known by the "
      + "initials MSMPR, mixed suspension, mixed product removal.  Its residence time is \\(\\tau = V/Q\\).  When all crystals grow at the same "
      + "rate whatever their size, the distribution is an exponential with one characteristic size, \\(G\\tau\\), "
      + "the size a crystal gains during one residence time.  On a plot of \\(\\ln n\\) against \\(L\\) it is a straight line: its slope "
      + "gives \\(G\\) and its intercept gives \\(B_0\\), which is how both rates are measured.",
    formula: String.raw`\frac{\partial n}{\partial t} + \frac{\partial (G n)}{\partial L} + \frac{n}{\tau} = 0 \qquad n(0) = n_0 = \frac{B_0}{G} \qquad n = n_0\,e^{-L/(G\tau)}`,
    where: [
      { sym: "n", means: "Population density: number of crystals per volume of suspension and per unit of size.", unit: "1/m4" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "G", means: "Crystal growth rate.", unit: "m/s" },
      { sym: "L", means: "Crystal size.", unit: "m" },
      { sym: "\\tau", means: "Residence time of the suspension, V/Q.", unit: "s" },
      { sym: "n_0", means: "Population density at size zero, the density of the nuclei.", unit: "1/m4" },
      { sym: "B_0", means: "Nucleation rate.", unit: "1/(m3 s)" },
      { sym: "V", means: "Volume of suspension in the vessel.", unit: "m3" },
      { sym: "Q", means: "Volumetric flow of the product.", unit: "m3/s" },
      { sym: "\\Delta L", means: "Width of the interval of size of the derivation.", unit: "m" },
      { sym: "e", means: "Base of the natural logarithm.", unit: "-" },
    ],
    derivation: [
      { step: "Number of crystals with a size between \\(L\\) and \\(L + \\Delta L\\): accumulation equals growth in, minus growth out, minus outflow.",
        eq: String.raw`\frac{\partial (V n\,\Delta L)}{\partial t} = V\,(G n)_{L} - V\,(G n)_{L+\Delta L} - Q\,n\,\Delta L` },
      { step: "Divide by \\(V\\,\\Delta L\\) and let the interval go to zero.",
        eq: String.raw`\frac{\partial n}{\partial t} = -\frac{\partial (G n)}{\partial L} - \frac{n}{\tau}` },
      { step: "Steady state, with G the same for every size.",
        eq: String.raw`G\,\frac{\mathrm{d}n}{\mathrm{d}L} = -\frac{n}{\tau}` },
      { step: "Crystals enter the size axis at \\(L = 0\\) at the rate \\(B_0\\) and leave that point at the velocity G, so \\(n_0 G = B_0\\); integrate from there.",
        eq: String.raw`n = n_0\,e^{-L/(G\tau)}, \qquad n_0 = \frac{B_0}{G}` },
    ],
    note: "Breakage of crystals and their agglomeration add terms to this balance; both are left out here.",
  },
  {
    n: 5,
    title: "Moments of the size distribution",
    defines: [{ id: "distribution-moments", name: "Moments of the size distribution",
      terms: ["moments of the size distribution", "moments of the distribution", "method of moments"] }],
    body: "The moments of the size distribution are its integrals weighted by powers of the size, "
      + "\\(m_j = \\int_0^\\infty L^j n\\,\\mathrm{d}L\\).  Each of the first four has a physical meaning.  \\(m_0\\) is the number of crystals "
      + "per volume of suspension.  \\(m_1\\) is their total length, placed end to end.  \\(m_2\\) is proportional to their total surface: multiplied by the "
      + "surface shape factor \\(k_a\\) it is the area on which solute deposits.  \\(m_3\\) is proportional to their "
      + "volume: with the volume shape factor \\(k_v\\) and the density of the crystal \\(\\rho_c\\) it is the magma density.  The factor "
      + "\\(L^j\\) shifts the weight to larger sizes as \\(j\\) grows: small crystals make the number, "
      + "large ones make the mass.  A sieve measures mass and a counter measures number, so the two describe one product with "
      + "different curves.  For the exponential distribution every moment is a closed expression.",
    formula: String.raw`m_j = \int_0^\infty L^{j}\,n\,\mathrm{d}L \qquad M_T = \rho_c\,k_v\,m_3 \qquad m_j = j!\;n_0\,(G\tau)^{j+1}`,
    where: [
      { sym: "m_j", means: "Moment of order j of the size distribution.", unit: "m to the power j - 3" },
      { sym: "j", means: "Order of the moment: 0, 1, 2, 3, ...", unit: "-" },
      { sym: "L", means: "Crystal size.", unit: "m" },
      { sym: "n", means: "Population density.", unit: "1/m4" },
      { sym: "M_T", means: "Magma density: mass of crystals per volume of suspension.", unit: "kg/m3" },
      { sym: "\\rho_c", means: "Density of the crystal.", unit: "kg/m3" },
      { sym: "k_v", means: "Volume shape factor: volume of a crystal divided by the cube of its size (π/6 for a sphere).", unit: "-" },
      { sym: "k_a", means: "Surface shape factor: surface of a crystal divided by the square of its size (π for a sphere).", unit: "-" },
      { sym: "m_3", means: "Third moment, proportional to the volume of crystals.", unit: "-" },
      { sym: "n_0", means: "Population density at size zero.", unit: "1/m4" },
      { sym: "G", means: "Crystal growth rate.", unit: "m/s" },
      { sym: "\\tau", means: "Residence time.", unit: "s" },
      { sym: "x", means: "Size divided by Gτ.", unit: "-" },
    ],
    derivation: [
      { step: "Put the exponential in the definition and write the size as \\(L = G\\tau\\,x\\).",
        eq: String.raw`m_j = n_0\,(G\tau)^{j+1} \int_0^\infty x^{j}\,e^{-x}\,\mathrm{d}x` },
      { step: "The integral is \\(j!\\): integration by parts lowers the power by one at each pass.",
        eq: String.raw`\int_0^\infty x^{j} e^{-x}\,\mathrm{d}x = j \int_0^\infty x^{j-1} e^{-x}\,\mathrm{d}x = j!` },
    ],
    note: "The results of the crystallizer name the moments mu0 and mu3; they are \\(m_0\\) and \\(m_3\\) here.",
  },
  {
    n: 6,
    title: "Mean sizes and coefficient of variation",
    defines: [
      { id: "mean-crystal-size", name: "Mean crystal size", terms: ["mean crystal size", "mean sizes of a distribution"] },
      { id: "coefficient-of-variation", name: "Coefficient of variation", terms: ["coefficient of variation"] },
    ],
    body: "A mean crystal size is the ratio of two moments, and the pair chosen says what is averaged.  The number mean "
      + "\\(L_{1,0} = m_1/m_0\\) gives every crystal the same weight.  The surface mean \\(L_{3,2} = m_3/m_2\\), also called the Sauter mean or {@mean-surface-size|mean surface size}, is "
      + "the size of crystals with the same surface per unit volume as the product; it governs dissolution, drying and the resistance "
      + "of a filter cake.  The mass mean \\(L_{4,3} = m_4/m_3\\) weights each crystal by its mass and is the one closest to a sieve "
      + "analysis.  The coefficient of variation is the standard deviation divided by the mean.  For the exponential the "
      + "three means are \\(G\\tau\\), \\(3G\\tau\\) and \\(4G\\tau\\), and the coefficient of variation is 1 for the distribution by number and 1/2 for the "
      + "distribution by mass, whatever the kinetics and the residence time.  One stirred vessel therefore sets the spread of the product; a "
      + "narrower one takes several vessels in series, the removal of fines or a batch.",
    formula: String.raw`L_{1,0} = \frac{m_1}{m_0} \qquad L_{3,2} = \frac{m_3}{m_2} \qquad L_{4,3} = \frac{m_4}{m_3} \qquad \mathrm{CV} = \sqrt{\frac{m_0\,m_2}{m_1^{2}} - 1} \qquad \mathrm{CV}_\mathrm{mass} = \sqrt{\frac{m_3\,m_5}{m_4^{2}} - 1}`,
    where: [
      { sym: "L_{1,0}", means: "Number mean size.", unit: "m" },
      { sym: "L_{3,2}", means: "Surface mean (Sauter) size.", unit: "m" },
      { sym: "L_{4,3}", means: "Mass mean size.", unit: "m" },
      { sym: "\\mathrm{CV}", means: "Coefficient of variation of the distribution by number.", unit: "-" },
      { sym: "\\mathrm{CV}_\\mathrm{mass}", means: "Coefficient of variation of the distribution by mass.", unit: "-" },
      { sym: "m_0", means: "Moment of order 0: number of crystals.", unit: "1/m3" },
      { sym: "m_1", means: "Moment of order 1: total length.", unit: "1/m2" },
      { sym: "m_2", means: "Moment of order 2, proportional to the surface.", unit: "1/m" },
      { sym: "m_3", means: "Moment of order 3, proportional to the volume.", unit: "-" },
      { sym: "m_4", means: "Moment of order 4.", unit: "m" },
      { sym: "m_5", means: "Moment of order 5.", unit: "m2" },
      { sym: "\\sigma", means: "Standard deviation of the size by number.", unit: "m" },
    ],
    derivation: [
      { step: "The variance by number is the mean of the square minus the square of the mean.",
        eq: String.raw`\sigma^2 = \frac{m_2}{m_0} - \left(\frac{m_1}{m_0}\right)^2` },
      { step: "Divide by the square of the mean size.",
        eq: String.raw`\mathrm{CV}^2 = \frac{\sigma^2}{L_{1,0}^{2}} = \frac{m_0\,m_2}{m_1^{2}} - 1` },
      { step: "With \\(m_j = j!\\,n_0 (G\\tau)^{j+1}\\) the powers of \\(G\\tau\\) cancel in both coefficients.",
        eq: String.raw`\mathrm{CV}^2 = \frac{0!\,2!}{(1!)^2} - 1 = 1 \qquad \mathrm{CV}_\mathrm{mass}^2 = \frac{3!\,5!}{(4!)^2} - 1 = \frac14` },
    ],
    note: "The coefficient reported with the crystallizer results is the one by number.  Sieve analyses "
      + "quote the one by mass, so the basis is stated with the value.",
  },
  {
    n: 7,
    title: "Moment equations and their closure",
    defines: [{ id: "moment-closure", name: "Closure of the moment equations", terms: ["moment equations", "closure of the moment equations"] }],
    body: "Multiplying the population balance by \\(L^j\\) and integrating over all sizes gives one equation for each moment, with time as the only "
      + "variable.  With a growth rate independent of size, only nucleation creates number, "
      + "and growth turns each moment into the next one: number into length, length into surface, "
      + "surface into volume.  The rate of change of \\(m_j\\) contains \\(m_{j-1}\\) and \\(m_j\\) itself and nothing of higher order.  The closure of the "
      + "moment equations is this property: the first four equations hold only the first four moments, so they are "
      + "solved exactly, without following the distribution.  One partial differential equation becomes four ordinary ones; with the "
      + "solute balance, through \\(m_3\\), they describe the whole crystallizer.  At steady state each moment follows from the one before, "
      + "\\(m_j = j\\,G\\tau\\,m_{j-1}\\), which is again the factorial of the previous section.",
    formula: String.raw`\frac{\mathrm{d}m_0}{\mathrm{d}t} = B_0 - \frac{m_0}{\tau} \qquad \frac{\mathrm{d}m_j}{\mathrm{d}t} = j\,G\,m_{j-1} - \frac{m_j}{\tau} \quad (j \ge 1)`,
    where: [
      { sym: "m_0", means: "Moment of order 0: number of crystals.", unit: "1/m3" },
      { sym: "m_j", means: "Moment of order j.", unit: "m to the power j - 3" },
      { sym: "m_{j-1}", means: "Moment of the order before.", unit: "m to the power j - 4" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "B_0", means: "Nucleation rate.", unit: "1/(m3 s)" },
      { sym: "\\tau", means: "Residence time; the outflow term is zero in a batch.", unit: "s" },
      { sym: "j", means: "Order of the moment.", unit: "-" },
      { sym: "G", means: "Crystal growth rate, the same for every size.", unit: "m/s" },
      { sym: "L", means: "Crystal size.", unit: "m" },
      { sym: "n", means: "Population density.", unit: "1/m4" },
    ],
    derivation: [
      { step: "Multiply the population balance by \\(L^j\\) and integrate over all sizes.",
        eq: String.raw`\frac{\mathrm{d}m_j}{\mathrm{d}t} = -\int_0^\infty L^{j}\,\frac{\partial (G n)}{\partial L}\,\mathrm{d}L - \frac{m_j}{\tau}` },
      { step: "Integrate the growth term by parts; n vanishes at infinite size.",
        eq: String.raw`-\int_0^\infty L^{j}\,\frac{\partial (G n)}{\partial L}\,\mathrm{d}L = \left[L^{j} G n\right]_{L=0} + j\int_0^\infty L^{j-1}\,G\,n\,\mathrm{d}L` },
      { step: "For \\(j = 0\\) the first term is \\(G n_0 = B_0\\) and the second is zero; for \\(j \\ge 1\\) the first term is zero.  A constant G leaves the integral.",
        eq: String.raw`j\int_0^\infty L^{j-1}\,G\,n\,\mathrm{d}L = j\,G\,m_{j-1}` },
    ],
    note: "The batch crystallizer is solved this way: the four moments and the dissolved solute are integrated in time.",
  },
  {
    n: 8,
    title: "Size-dependent growth and what the moments leave out",
    body: "When the growth rate depends on the size it stays inside the integral \\(j\\int L^{j-1} G(L)\\,n\\,\\mathrm{d}L\\), and that integral decides the "
      + "matter.  A growth rate proportional to \\(L^2\\) turns it into \\(m_{j+1}\\): the equation of each moment asks for the next one, the equation of that one "
      + "asks for the one after, and the list never ends.  A fractional power asks for moments of fractional order, and breakage and "
      + "agglomeration bring integrals of products of \\(n\\).  The linear law \\(G = G_0(1 + aL)\\) is the exception among size-dependent laws: it brings "
      + "\\(m_{j-1}\\) and \\(m_j\\), so the equations still close.  In general the distribution itself is solved: the size axis is divided into "
      + "classes, the balance is written for each class, and the moments are sums over the classes at the end.  This serves any law of "
      + "growth and costs a numerical error that falls with the width of a class.  The classes also return what a few moments leave "
      + "out, the shape.  A finite set of moments fits many distributions; it fixes the curve only when its form is known "
      + "beforehand, as with the exponential, given by \\(m_0\\) and \\(m_1\\).  The share of fines that crosses a filter cloth, or a "
      + "second peak from a burst of nucleation, is read from the distribution.",
    formula: String.raw`\frac{\mathrm{d}m_j}{\mathrm{d}t} = j\int_0^\infty L^{j-1}\,G(L)\,n\,\mathrm{d}L - \frac{m_j}{\tau} \qquad G = G_0\,(1 + a L):\;\; m_j = \frac{j\,G_0\tau}{1 - j\,a\,G_0\tau}\,m_{j-1}`,
    where: [
      { sym: "m_j", means: "Moment of order j.", unit: "m to the power j - 3" },
      { sym: "m_{j-1}", means: "Moment of the order before.", unit: "m to the power j - 4" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "j", means: "Order of the moment.", unit: "-" },
      { sym: "L", means: "Crystal size.", unit: "m" },
      { sym: "G", means: "Crystal growth rate, here a function of the size.", unit: "m/s" },
      { sym: "n", means: "Population density.", unit: "1/m4" },
      { sym: "\\tau", means: "Residence time.", unit: "s" },
      { sym: "G_0", means: "Growth rate at size zero.", unit: "m/s" },
      { sym: "a", means: "Coefficient of the linear law.", unit: "1/m" },
    ],
    derivation: [
      { step: "Put the linear law in the integral: it gives the moment before and the moment itself.",
        eq: String.raw`j\int_0^\infty L^{j-1}\,G_0(1 + aL)\,n\,\mathrm{d}L = j\,G_0\,(m_{j-1} + a\,m_j)` },
      { step: "Set the steady state and solve for \\(m_j\\).  The result is finite while \\(j\\,a\\,G_0\\tau < 1\\); above that order the integral diverges.",
        eq: String.raw`m_j\left(\frac1\tau - j\,a\,G_0\right) = j\,G_0\,m_{j-1}` },
    ],
    note: "The solution by classes is the model FVM of the crystallizer (finite volumes, first order in the class width).",
  },
  {
    n: 9,
    title: "Supersaturation from the solute balance",
    body: "The supersaturation of the vessel is a result.  It sets \\(G\\) and \\(B_0\\), these set \\(m_3\\) and with it the mass of crystals withdrawn; the same "
      + "supersaturation also fixes the solute that stays in the liquor.  The two must agree: the crystals leaving with the "
      + "product equal the solute removed from the solution.  The crystals made grow with \\(S\\) and the solute removed "
      + "falls with it, so the two sides cross once, between saturation and the supersaturation of the feed.  The mother liquor leaves with "
      + "\\(S > 1\\), and the yield is below that of equilibrium; the gap closes as the residence time grows.",
    formula: String.raw`Q\,\rho_c\,k_v\,m_3(S) = w_\mathrm{in} - S\,c^{*}\,w_\mathrm{solvent} \qquad m_3 = 6\,B_0\,G^{3}\,\tau^{4}`,
    where: [
      { sym: "Q", means: "Volumetric flow of the product, taken as that of the feed liquor.", unit: "m3/s" },
      { sym: "\\rho_c", means: "Density of the crystal.", unit: "kg/m3" },
      { sym: "k_v", means: "Volume shape factor.", unit: "-" },
      { sym: "m_3", means: "Third moment.", unit: "-" },
      { sym: "S", means: "Supersaturation ratio in the vessel, equal to that of the product liquor.", unit: "-" },
      { sym: "w_\\mathrm{in}", means: "Mass flow of solute in the feed.", unit: "kg/s" },
      { sym: "c^{*}", means: "Solubility at the temperature of the vessel.", unit: "kg/kg" },
      { sym: "w_\\mathrm{solvent}", means: "Mass flow of solvent.", unit: "kg/s" },
      { sym: "B_0", means: "Nucleation rate at S.", unit: "1/(m3 s)" },
      { sym: "G", means: "Crystal growth rate at S.", unit: "m/s" },
      { sym: "\\tau", means: "Residence time.", unit: "s" },
    ],
    note: "The equation in S is solved by {@newton-method|Newton's method} kept between S = 1 and the supersaturation of the feed.  With nucleation that "
      + "depends on the magma density, \\(m_3\\) is first isolated, which requires p below 1.",
  },
  {
    n: 10,
    title: "Residence time and crystal size",
    body: "A longer residence time gives larger crystals, by less than intuition suggests.  Each crystal has more time to grow, but "
      + "the solution has more time to lose its supersaturation, so growth is slower.  Once most of the available solute crystallizes, \\(m_3\\) is nearly "
      + "constant, and the kinetics give the mean size as a small power of the residence time, set by the ratio \\(r = b/g\\) of the two "
      + "orders.  With \\(r = 2\\) the exponent is 1/5: to double the size, the vessel would have to be thirty-two times larger.  With \\(r = 1\\) the size "
      + "is independent of the residence time.  The gain of a longer residence time is in the yield, which approaches that of equilibrium, "
      + "and in the lower nucleation rate.  Larger crystals come from a smaller number of nuclei: a low, uniform "
      + "supersaturation, seeding, gentle stirring and the dissolution of fines.",
    formula: String.raw`G\tau \;\propto\; m_3^{\,1/(r+3)}\;\tau^{\,(r-1)/(r+3)} \qquad r = \frac{b}{g}`,
    where: [
      { sym: "G", means: "Crystal growth rate.", unit: "m/s" },
      { sym: "\\tau", means: "Residence time.", unit: "s" },
      { sym: "m_3", means: "Third moment, proportional to the mass of crystals per volume.", unit: "-" },
      { sym: "r", means: "Ratio of the orders of nucleation and growth.", unit: "-" },
      { sym: "b", means: "Order of nucleation.", unit: "-" },
      { sym: "g", means: "Order of growth.", unit: "-" },
      { sym: "B_0", means: "Nucleation rate.", unit: "1/(m3 s)" },
    ],
    derivation: [
      { step: "Eliminate \\(S - 1\\) between the two rates, with \\(p = 0\\).",
        eq: String.raw`B_0 \propto G^{\,r}` },
      { step: "Put it in the third moment.",
        eq: String.raw`m_3 = 6\,B_0\,G^{3}\,\tau^{4} \propto G^{\,r+3}\,\tau^{4}` },
      { step: "Solve for G and multiply by \\(\\tau\\).",
        eq: String.raw`G\tau \propto m_3^{\,1/(r+3)}\,\tau^{\,1 - 4/(r+3)} = m_3^{\,1/(r+3)}\,\tau^{\,(r-1)/(r+3)}` },
    ],
    note: "The case used here has b = 2 and g = 1.",
  },
];

export const CRYST_LIMITS: readonly LessonLimit[] = [
  { id: "illustrative-kinetics", title: "Illustrative kinetics",
    body: "The rate constants of the sugar and salt cases are chosen to give reasonable sizes; they are independent of any "
      + "measured crystallizer.  The trends with the residence time follow from the orders; the sizes in micrometers belong to these constants." },
  { id: "sucrose-curve", title: "Solubility of sucrose",
    body: "The curve is a polynomial of the component's record, of the order of the published values (about 2.0 kg/kg at 20 °C), "
      + "and serves teaching.  A design starts from measured solubilities of the actual liquor." },
  { id: "ideal-vessel", title: "Ideal vessel",
    body: "The vessel is perfectly mixed, its feed is clear, and the product has the composition of the suspension.  Breakage, "
      + "agglomeration, removal of fines and classified withdrawal change the distribution and are outside the model." },
  { id: "liquor-volume", title: "Volume of the crystals",
    body: "The residence time is the vessel volume divided by the volumetric flow of the feed liquor at the "
      + "temperature of the vessel; the change of volume on crystallization is neglected." },
  { id: "shape", title: "Shape of the crystals",
    body: "One size and one constant shape factor describe every crystal; the sugar record carries the value of a sphere.  Needles and plates "
      + "need a measured factor or a second size." },
  { id: "salt-in-ethanol", title: "Salt in water and ethanol",
    body: "The fall of the solubility of salt with ethanol comes from an activity model anchored at the solubility in water at 25 °C; "
      + "it is a prediction of the model, unverified against measurements in this chapter." },
];
