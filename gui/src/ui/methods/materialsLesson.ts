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
  materialsLesson -- the chapter "Materials of construction, seals and
  gaskets" (DEV.md 4c C84; a handbook chapter since C535), as DATA.  Pinned by
  tests/materialsLesson.test.ts.

  The chapter states what the engine does with a material (the thin-shell
  wall, the weight, the pressure and material factors of the bare-module
  cost, the two rating comparisons) and, beside it, the metallurgy and the
  selection practice a material choice rests on.  No corrosion-rate table, no
  allowable-stress table, no hydrogen-service curve and no elastomer chart is
  reproduced: the binding numbers live in documents that grant no
  redistribution, and the chapter names them as where those numbers are found.
  The numbers the prose does carry are the engine's own (read live on the
  bench), worked arithmetic on nominal compositions, and physical constants of
  iron and aluminium found in any materials text.

  The ordering of the families is a teaching ordering and carries no market
  share.  Alloys are named by composition and UNS number, polymers by their
  generic ASTM D1418 family names.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** One source of the chapter: what was taken from it. */
export interface MaterialsSource { id: string; cite: string; used: string }

export const MATERIALS_SOURCES: readonly MaterialsSource[] = [
  { id: "asme-viii",
    cite: "ASME Boiler and Pressure Vessel Code, Section VIII Division 1, UG-27(c)(1) "
      + "(thickness of shells under internal pressure) and Section II Part D (allowable stress)",
    used: "the cylindrical-shell thickness t = PR/(SE - 0.6P), of which the engine's wall is the "
      + "form in the inside diameter; the allowable stress as a function of temperature lives in "
      + "Part D and is not reproduced." },
  { id: "turton",
    cite: "R. Turton, R. C. Bailie, W. B. Whiting, J. A. Shaeiwitz, D. Bhattacharyya, Analysis, "
      + "Synthesis and Design of Chemical Processes, 4th ed., Chapter 7 (capital cost estimation) "
      + "and Appendix A (cost correlations; the vessel pressure factor, Eq. A.6 and A.7 as the "
      + "engine's source comment cites them)",
    used: "the bare-module form C_BM = C_p (B1 + B2 F_M F_P), the vessel pressure factor and the "
      + "material factors the SS304 and SS316 records cite." },
  { id: "callister",
    cite: "W. D. Callister and D. G. Rethwisch, Materials Science and Engineering: An Introduction, "
      + "chapters on failure (impact fracture, the ductile-brittle transition, creep), on the "
      + "iron-carbon phase diagram, on the alloys of iron and on corrosion",
    used: "the crystal structures, the iron-carbon diagram (912 and 1538 degrees C; 0.022, 0.76 and "
      + "2.14 per cent carbon), the transition and creep, as constants found in every such text." },
  { id: "fontana",
    cite: "M. G. Fontana, Corrosion Engineering, 3rd ed. (McGraw-Hill, 1986)",
    used: "the forms of corrosion, passivity, stress-corrosion cracking and the selection of materials." },
  { id: "perry",
    cite: "Perry's Chemical Engineers' Handbook, section on materials of construction",
    used: "the families of materials and their ordering of use in chemical plants." },
  { id: "loginow",
    cite: "A. W. Loginow, Stress Corrosion Cracking of Steel in Liquefied Ammonia Service, a "
      + "Recapitulation, Materials Performance (December 1986), reprinted in the National Board "
      + "Bulletin (January 1989); A. W. Loginow and E. H. Phelps, Corrosion 18 (1962)",
    used: "air (oxygen, a few ppm) as the primary cause, at least 0.2 per cent water as an "
      + "inhibitor, cracking concentrated in as-welded heat-affected zones and repairs, "
      + "post-weld heat treatment, lower-strength steels being more resistant, and wet "
      + "fluorescent magnetic-particle inspection." },
  { id: "csb-tesoro",
    cite: "U.S. Chemical Safety and Hazard Investigation Board, Tesoro Anacortes Refinery Fatal "
      + "Explosion and Fire, final investigation report (1 May 2014)",
    used: "2 April 2010, seven employees killed, a heat exchanger of almost forty years that "
      + "failed during a maintenance operation; the attribution to high temperature hydrogen "
      + "attack is the board's." },
  { id: "standards",
    cite: "API RP 941 (steels for hydrogen service); ISO 15156 / NACE MR0175 (sour service); "
      + "API 682 (shaft sealing systems); ASTM A240 and the Unified Numbering System; AMPP "
      + "corrosion data surveys",
    used: "named as the documents of record for operating-limit curves, hardness limits, seal "
      + "plans, composition ranges and measured corrosion rates; none of their values is "
      + "reproduced in the chapter." },
  { id: "records",
    cite: "Choupo's records data/standards/assets/carbonSteel.dat, SS304.dat, SS316.dat, "
      + "aluminium.dat, and tutorials/plant/ammoniaPEQ_baseCase/system/postDict",
    used: "the numbers each record declares and what its own header says about their origin; "
      + "the material rule of the green-ammonia base case." },
];

export const MATERIALS_OPENING =
  "The material of a wall enters a design in two numbers the engine computes. The shell thickness follows from the design pressure \\(P\\), "
  + "the inside diameter \\(D\\), the allowable stress \\(S\\) of the material, the joint efficiency \\(E\\) and the corrosion allowance \\(c_\\mathrm{a}\\): "
  + "\\(t=PD/(2SE-1.2P)+c_\\mathrm{a}\\). The bare-module cost follows from the purchased cost \\(C_p\\) in carbon steel, the material factor \\(F_M\\) and the "
  + "pressure factor \\(F_P\\): \\(C_\\mathrm{BM}=C_p\\,(B_1+B_2F_MF_P)\\). The material enters the first through \\(S\\) alone and the second through \\(F_M\\) and, "
  + "again, through \\(S\\) in \\(F_P\\). Everything else that fixes a choice (corrosion, toughness, creep, cracking, seals) is a property of the material in a "
  + "service and is treated in the sections that follow. The bench below is the engine's own sizing and costing of one vessel of an ammonia loop in every material "
  + "record of the catalogue.";

export const MATERIALS_STEPS: readonly LessonStep[] = [
  // ---- Part 1: why materials decide a plant ------------------------------
  {
    n: 1,
    title: "The wall: corrosion, strength, toughness and cost",
    body: "Every vessel, pipe, exchanger and pump casing holds a fluid at a pressure and a temperature, and the material of the wall fixes whether it stays "
      + "inside in four ways at once. Corrosion: the fluid removes metal, evenly or in one spot. Strength at temperature: the wall carries the pressure at the "
      + "temperature it reaches, and a steel strong at 20 degrees C is weaker at 500. Toughness: the wall yields before it fractures, and some steels lose that "
      + "property in the cold. Cost: equipment is bought by mass and by the factor of its material, and the same vessel in a nickel alloy costs several times "
      + "its price in carbon steel. A wrong choice appears as a leak, a crack or a budget, and in the worst case as all three. The material of every item is "
      + "therefore chosen in the front end of a design and written on the equipment list beside its size (Perry, section on materials of construction; "
      + "Fontana, Corrosion Engineering).",
    leadsTo: {
      tool: "front-end-loading",
      toolLabel: "Front-end loading and estimate classes",
      stepTitle: "Stages and gates",
      body: "The stage of a design at which the material of each item is fixed, and the fidelity at which it is costed, are the subject of the Front-End Loading chapter.",
    },
  },

  // ---- Part 2: the families -----------------------------------------------
  {
    n: 2,
    title: "Carbon steel",
    body: "Carbon steel (iron with a few tenths of a per cent of carbon and about one per cent of manganese) is the material against which every other is "
      + "justified. It is the cheapest strong metal. It is strong and ductile at ambient temperature, which lets a code design a vessel on a calculated stress. "
      + "It is weldable, so a vessel is built from rolled plate. And it is available in every form a plant needs (plate, seamless pipe, forgings, flanges, "
      + "fittings, bolts) from many mills, with decades of codes and failure history. Its weaknesses define the rest of the list: it rusts in water and moist "
      + "air, so a wall is made thicker than strength requires (the corrosion allowance); it becomes brittle in the cold; it loses strength and creeps when hot; "
      + "and hot hydrogen attacks it. Each other family exists because one of these weaknesses governed a service. The ordering used in this chapter is a "
      + "teaching ordering, the order in which an engineer reaches for a material, and carries no market share.",
  },
  {
    n: 3,
    title: "Austenitic stainless steel: 304 and 316",
    body: "Steel with at least about 10.5 per cent chromium forms on its surface, by itself, a chromium oxide film a few nanometres thick that is impervious "
      + "and re-forms wherever oxygen reaches a scratched metal: passivity makes a steel stainless. About 8 per cent nickel keeps the crystal face-centred cubic "
      + "at room temperature (see the section on crystal structure), which is austenitic stainless steel. Grade 304 (UNS S30400, nominally 18 per cent chromium "
      + "and 8 per cent nickel) is the general grade. Grade 316 (UNS S31600) adds about 2 per cent molybdenum, which makes the film harder to break down locally "
      + "where chlorides are present: the pitting of brines, seawater and many process streams. An empirical index ranks alloys for that resistance.",
    formula: String.raw`\mathrm{PREN} = w_\mathrm{Cr} + 3.3\, w_\mathrm{Mo} + 16\, w_\mathrm{N}`,
    where: [
      { sym: "\\mathrm{PREN}", means: "the pitting resistance equivalent number: a ranking index, not a corrosion rate", unit: "-" },
      { sym: "w_\\mathrm{Cr}", means: "the chromium content of the alloy, per cent by mass", unit: "wt %" },
      { sym: "w_\\mathrm{Mo}", means: "the molybdenum content, per cent by mass", unit: "wt %" },
      { sym: "w_\\mathrm{N}", means: "the nitrogen content, per cent by mass", unit: "wt %" },
    ],
    note: "On nominal, rounded compositions (the binding ranges are in the material specification, ASTM A240): 304 with 18 Cr, 0 Mo and 0.05 N gives "
      + "18 + 0 + 0.8, about 19; 316 with 17 Cr, 2.1 Mo and 0.05 N gives 17 + 6.9 + 0.8, about 25; a 22 Cr duplex with 3 Mo and 0.17 N gives 22 + 9.9 + 2.7, "
      + "about 35. The coefficient on nitrogen differs between sources (16 is the common one, and some write 30). The index orders alloys against one another "
      + "and gives no corrosion rate in any fluid.",
  },
  {
    n: 4,
    title: "Duplex stainless steel, nickel alloys and titanium",
    body: "Duplex stainless steels (UNS S32205, nominally 22 per cent chromium, 5 nickel, 3 molybdenum) are about half austenite and half ferrite. The ferrite "
      + "gives about twice the yield strength of 316, so walls are thinner, and far better resistance to chloride stress-corrosion cracking (see the section on "
      + "cracking mechanisms); the limits are a narrower temperature window and more demanding welding. Nickel alloys are the next step in price and resistance: "
      + "a nickel-molybdenum-chromium alloy (UNS N10276) for hot chloride solutions and many reducing acids; a nickel-chromium-molybdenum alloy (UNS N06625) for "
      + "strength and corrosion together; a nickel-copper alloy (UNS N04400) in hydrofluoric acid and seawater. Titanium (commercially pure, UNS R50400) resists "
      + "seawater and oxidising chloride solutions, which makes it the tube material of seawater coolers and of wet chlorine; reducing acids attack it, and it "
      + "can ignite in dry chlorine, so the metal that serves one chlorine service is a hazard in the next. Each of these is selected after a cheaper material "
      + "has been shown to fail.",
  },
  {
    n: 5,
    title: "Copper alloys and aluminium",
    body: "Copper alloys conduct heat well and resist marine fouling, which is why copper-nickel (90/10, UNS C70600) and brasses are used for tubes of "
      + "cooling-water exchangers and condensers. Copper alloys crack under stress in ammonia, so an ammonia plant excludes copper and brass from every wetted "
      + "part. Aluminium is light, conducts heat well and, being face-centred cubic (see the section on the ductile-brittle transition), stays tough to the "
      + "temperature of liquid nitrogen and below. Its niche is cryogenic service, such as the brazed plate-fin exchangers of air separation and gas "
      + "liquefaction. It is weak at high temperature and attacked by alkalis and by mercury, which is why a gas plant removes traces of mercury upstream of "
      + "its aluminium exchangers.",
  },
  {
    n: 6,
    title: "Non-metallics, linings and refractories",
    body: "Where no affordable metal resists a fluid, a metal shell carries the pressure and a lining carries the chemistry. Fluoropolymer linings (PTFE, PFA) "
      + "resist almost every chemical but soften with temperature, are permeated slowly by gases, and a lining that is not bonded or vented can buckle inward "
      + "under vacuum. Glass-lined steel is the batch reactor of fine chemicals and pharmaceuticals: glass resists acids and is damaged by hot alkalis, thermal "
      + "shock and impact. Fibre-reinforced plastic serves hydrochloric acid, hypochlorite and brines at modest temperature. Impervious graphite makes heat "
      + "exchangers for hot hydrochloric and sulphuric acids. Refractories (firebrick and castable ceramic) do the same for temperature: in a furnace, a reformer "
      + "or a sulphur-recovery reactor the lining keeps the steel shell at a temperature at which it keeps its strength. The general rule is to separate the "
      + "function of holding pressure from the function of resisting the fluid and to give each to the cheapest material that performs it. Clad plate, a few "
      + "millimetres of stainless steel or nickel alloy bonded to a carbon-steel backing, applies the same rule in metal.",
  },
  {
    n: 7,
    title: "Families of materials in order of use",
    body: "The table below lists the families in the order of the preceding sections, with what each is first chosen for and what defeats it. The first four rows "
      + "form a sequence of increasing cost: carbon steel, then the stainless steels, then the nickel alloys, adopted only as far as the fluid, the temperature "
      + "and the pressure require. The later rows answer different problems (seawater, heat transfer, the cold, a fluid no metal resists, a flame), and some are "
      + "cheaper than stainless steel. The ordering is a teaching ordering; the share of each family in the tonnage of a real plant varies with the industry, "
      + "and no number for it is given.",
  },

  // ---- Part 3: metallurgy -------------------------------------------------
  {
    n: 8,
    title: "Crystal structure: ferrite and austenite",
    body: "Pure iron at room temperature is body-centred cubic (BCC): an atom at each corner of a cube and one at its centre. This is ferrite, alpha iron. Above "
      + "912 degrees C it is face-centred cubic (FCC), with an atom at each corner and at the centre of each face: austenite, gamma iron. Above 1394 degrees C it "
      + "is BCC again (delta iron) until it melts at 1538 degrees C. Alloying moves these boundaries. Nickel, manganese and nitrogen widen the austenite field, and "
      + "enough nickel holds steel FCC to room temperature and below, which is what an austenitic stainless steel is. Chromium and molybdenum favour ferrite, and a "
      + "duplex steel is balanced to hold the two in roughly equal parts. An FCC crystal has many closely packed planes on which atoms slide; a BCC crystal has "
      + "fewer and requires thermal activation to use them, and that difference governs the behaviour in the cold (see the ductile-brittle transition).",
  },
  {
    n: 9,
    title: "Carbon in iron: the iron-carbon diagram",
    body: "Carbon dissolves in the interstices of the iron lattice, and how much depends on the crystal. Ferrite dissolves at most about 0.022 per cent by mass, at "
      + "727 degrees C; austenite dissolves up to about 2.14 per cent. Carbon that ferrite cannot hold on cooling separates as iron carbide, cementite, Fe3C. At "
      + "0.76 per cent carbon (the eutectoid) the whole of the austenite transforms at 727 degrees C into pearlite, fine alternating plates of ferrite and "
      + "cementite. A pressure-vessel plate carries a few tenths of a per cent of carbon and consists mostly of ferrite with some pearlite: strong, ductile and "
      + "weldable. More carbon raises strength and hardness, and cooling fast from austenite retains the carbon in a hard, brittle structure, martensite, which "
      + "is the purpose of a tool steel and the hazard of a welded vessel (see the section on welding). Carbon content therefore trades strength against "
      + "weldability and toughness, and the cooling rate decides the structure (Callister and Rethwisch, the chapters on the iron-carbon diagram and on the "
      + "alloys of iron).",
  },
  {
    n: 10,
    title: "The ductile-brittle transition",
    defines: [
      { id: "ductile-brittle-transition", name: "Ductile-brittle transition",
        terms: ["ductile-brittle transition"] },
    ],
    body: "A ferritic steel bar pulled at room temperature stretches, necks and tears, absorbing much energy. Below its ductile-brittle transition it fractures flat, "
      + "like glass, with little energy absorbed. In BCC iron the stress needed to make atoms slip rises steeply as the temperature falls, while the stress "
      + "needed to cleave the crystal hardly changes; below the transition the steel cleaves before it yields. An FCC metal (austenitic stainless steel, "
      + "aluminium, copper, nickel) slips readily at any temperature and has no such transition. The notched-bar impact test, absorbed energy against "
      + "temperature, measures the transition, and pressure-vessel codes set for each carbon steel a minimum design metal temperature, with impact testing "
      + "below it. The green-ammonia base case shows the consequence of a record that carries no such field: its postDict puts SS304 on every item that goes "
      + "below 0 degrees C, because austenitic stainless steel keeps its toughness there and the generic carbon-steel record states no minimum design "
      + "temperature. The rule is conservative, adopted because the data to refine it are absent from the records.",
  },
  {
    n: 11,
    title: "Creep and the homologous temperature",
    defines: [
      { id: "creep", name: "Creep",
        terms: ["creep"] },
    ],
    body: "A metal under constant load at sufficient temperature extends slowly and continuously: creep. It becomes significant at roughly four tenths of the "
      + "absolute melting temperature. Above that temperature the allowable stress is set by the stress the metal survives for the design life without rupture, "
      + "not by the strength measured in a short test, and the code tables of allowable stress fall steeply with temperature for that reason. Carbon steel reaches "
      + "the range in fired heaters, reformers and hot reactors; chromium-molybdenum steels (1.25 Cr-0.5 Mo, 2.25 Cr-1 Mo) take over there, and austenitic "
      + "stainless steel and nickel alloys above them.",
    formula: String.raw`T_\mathrm{h} = \frac{T}{T_\mathrm{m}}`,
    where: [
      { sym: "T_\\mathrm{h}", means: "the homologous temperature: the service temperature as a fraction of the melting temperature", unit: "-" },
      { sym: "T", means: "the metal's service temperature", unit: "K" },
      { sym: "T_\\mathrm{m}", means: "the metal's melting temperature (iron 1811 K, 1538 degrees C; aluminium 933 K)", unit: "K" },
    ],
    derivation: [
      { step: "The threshold T_h = 0.4 applied to iron gives the service temperature at which creep enters the design.",
        eq: String.raw`T_\mathrm{h} \approx 0.4 \;\Rightarrow\; T \approx 0.4 \times 1811\ \text{K} \approx 724\ \text{K} \approx 451\ {}^{\circ}\text{C}` },
    ],
    note: "Four tenths is a {@design-heuristic|rule of thumb} that locates the range; the temperature at which creep governs a given steel is read from the code's allowable-stress "
      + "tables (ASME Section II Part D). The same rule puts the onset for aluminium near 0.4 x 933 = 373 K.",
  },
  {
    n: 12,
    title: "Welding, the heat-affected zone and the carbon equivalent",
    body: "A weld is a small casting made inside a large plate. The metal beside it, the heat-affected zone (HAZ), is heated into the austenite field and cooled "
      + "fast by the cold plate around it, which is the route to martensite described in the iron-carbon section. A hard, brittle HAZ, hydrogen from moisture in "
      + "the consumables and the residual stress of the shrinking weld together crack steels hours after welding (cold cracking). Weldability is judged from the "
      + "composition, by one number that weights each alloying element by its tendency to a hard HAZ. The remedies are a low carbon equivalent, low-hydrogen "
      + "consumables, preheat (which slows the cooling) and post-weld heat treatment (PWHT): heating the finished vessel to temper the HAZ and relax the residual "
      + "stress, required by the codes above a thickness and a standard defence where carbon steel cracks under stress in a fluid, such as caustic, amines and the "
      + "ammonia of the section on ammonia cracking.",
    formula: String.raw`\mathrm{CE} = w_\mathrm{C} + \frac{w_\mathrm{Mn}}{6} + \frac{w_\mathrm{Cr} + w_\mathrm{Mo} + w_\mathrm{V}}{5} + \frac{w_\mathrm{Ni} + w_\mathrm{Cu}}{15}`,
    where: [
      { sym: "\\mathrm{CE}", means: "the carbon equivalent (the International Institute of Welding form, after Dearden and O'Neill, 1940)", unit: "wt %" },
      { sym: "w_\\mathrm{C}", means: "the carbon content", unit: "wt %" },
      { sym: "w_\\mathrm{Mn}", means: "the manganese content", unit: "wt %" },
      { sym: "w_\\mathrm{Cr}", means: "the chromium content", unit: "wt %" },
      { sym: "w_\\mathrm{Mo}", means: "the molybdenum content", unit: "wt %" },
      { sym: "w_\\mathrm{V}", means: "the vanadium content", unit: "wt %" },
      { sym: "w_\\mathrm{Ni}", means: "the nickel content", unit: "wt %" },
      { sym: "w_\\mathrm{Cu}", means: "the copper content", unit: "wt %" },
    ],
    note: "A plate with 0.20 per cent carbon and 1.0 per cent manganese alone gives 0.20 + 1.0/6 = 0.37. A common rule of thumb takes a carbon equivalent below "
      + "about 0.4 as weldable without special precautions and higher values as calling for preheat; the binding rule depends on thickness, process and code.",
  },
  {
    n: 13,
    title: "Sensitisation, the L grades and loss of passivity",
    defines: [
      { id: "sensitisation", name: "Sensitisation",
        terms: ["sensitisation", "sensitised"] },
    ],
    body: "Austenitic stainless steel has its own welding hazard. Held between roughly 450 and 850 degrees C, a range the HAZ of every weld crosses, the carbon of 304 "
      + "combines with chromium as carbides along the grain boundaries. The metal beside each boundary retains too little chromium to remain passive and, in an "
      + "acid, corrodes along the boundaries while the grains survive: sensitisation, or weld decay. Two remedies act by composition: the L grades (304L, UNS "
      + "S30403, and 316L, UNS S31603) hold carbon below 0.03 per cent, and the stabilised grades (321 and 347) add titanium or niobium, which take the carbon "
      + "first. Passivity fails in other ways as well. The film requires oxygen to heal, so in a reducing acid or a stagnant crevice it is not repaired; and "
      + "chloride ions break it down locally, so the attack concentrates in a pit or a crack instead of spreading evenly. A stainless steel either corrodes "
      + "negligibly or fails at one spot, and the second case is the more dangerous, because a measurement of wall thickness does not detect it.",
  },

  // ---- Part 4: selection --------------------------------------------------
  {
    n: 14,
    title: "Shell wall and corrosion allowance",
    defines: [
      { id: "corrosion-allowance", name: "Corrosion allowance",
        terms: ["corrosion allowance", "corrosion allowances"] },
    ],
    body: "Where a metal corrodes evenly, the design pays for the loss in advance. A corrosion rate in millimetres per year, from coupon tests in the process "
      + "fluid, plant experience or the published corrosion surveys (Fontana; the AMPP data), times the design life is the corrosion allowance, added to the "
      + "thickness the pressure requires. That thickness follows from one force balance, the form in the inside diameter of the cylindrical-shell rule of ASME "
      + "Section VIII Division 1, UG-27(c)(1), t = PR/(SE - 0.6P) with D = 2R, and it is the wall the engine computes for every vessel it sizes. Two consequences "
      + "follow. The allowance is added, not multiplied: on a low-pressure vessel it can be most of the wall. And the material enters through S alone: a "
      + "material of half the allowable stress needs about twice the pressure wall. An allowance pays only for even corrosion; pitting, cracking and "
      + "intergranular attack (the sections on sensitisation and on cracking mechanisms) are not paid for by extra metal and are avoided by the choice of material.",
    formula: String.raw`c_\mathrm{a} = r\, t_\mathrm{life}, \qquad t = \frac{P\, D}{2\, S\, E - 1.2\, P} + c_\mathrm{a}`,
    where: [
      { sym: "c_\\mathrm{a}", means: "the corrosion allowance: metal added to be removed (the engine's corrosionAllow; 3 mm when a case declares none, announced)", unit: "m" },
      { sym: "r", means: "the uniform corrosion rate in the service", unit: "m/yr" },
      { sym: "t_\\mathrm{life}", means: "the design life", unit: "yr" },
      { sym: "t", means: "the shell wall thickness", unit: "m" },
      { sym: "P", means: "the design pressure, gauge (the case's pressureDesign)", unit: "Pa" },
      { sym: "D", means: "the inside diameter of the shell", unit: "m" },
      { sym: "S", means: "the allowable stress of the material at the design temperature, which a pressure code derives from the yield and tensile strengths at that "
        + "temperature with its own factors; in Choupo it is the record's sigma_y, one number at every temperature and, despite the symbol, not a yield strength",
        unit: "Pa" },
      { sym: "E", means: "the joint efficiency of the welds (1 for a fully radiographed joint; the engine's jointEfficiency)", unit: "-" },
      { sym: "\\sigma_\\theta", means: "the hoop (circumferential) stress in the wall", unit: "Pa" },
      { sym: "L", means: "a length of shell, which cancels", unit: "m" },
    ],
    derivation: [
      { step: "A length L of shell is cut along its axis and the forces on one half are balanced: the pressure on the projected area D L against the hoop stress in the two cut walls.",
        eq: String.raw`2\, \sigma_\theta\, t\, L = P\, D\, L \;\Rightarrow\; \sigma_\theta = \frac{P\, D}{2\, t}` },
      { step: "The hoop stress is set equal to the allowable stress, reduced by the efficiency of the longitudinal weld, and the thickness is solved for.",
        eq: String.raw`t = \frac{P\, D}{2\, S\, E}` },
      { step: "The pressure-vessel code corrects the thin-wall assumption with a term in P; with D the inside diameter it reads as the engine writes it.",
        eq: String.raw`t = \frac{P\, D}{2\, S\, E - 1.2\, P}` },
      { step: "The corrosion over the life is added.",
        eq: String.raw`t = \frac{P\, D}{2\, S\, E - 1.2\, P} + r\, t_\mathrm{life}` },
    ],
    note: "Engine and textbook: the engine's S is one number per record at every temperature, so a wall computed for a hot or a cold vessel is the formula's response "
      + "to the record, not a mechanical design at the service temperature (a code takes S from Section II Part D at the design temperature). A rate of 0.1 mm per year "
      + "over 20 years is an allowance of 2 mm. The engine assumes 3 mm when a case is silent, announces it on every run that uses it and lists it on the design sheet as "
      + "assumed. In the engine: sizing/VesselMechanics.cpp and sizing/DesignDefaults.cpp.",
  },
  {
    n: 15,
    title: "Temperature window and cracking mechanisms",
    body: "Every material has a temperature window. Its lower edge is toughness (the ductile-brittle transition); its upper edge is strength and creep, scaling in "
      + "air and attack by hot gases. Within the window the sudden failures of chemical plants arise from a few localised mechanisms, not from the even corrosion "
      + "an allowance pays for. Chloride stress-corrosion cracking of austenitic stainless steel requires three conditions together, tensile stress (residual stress "
      + "from welding suffices), chlorides, and a temperature above roughly 60 degrees C; it then cracks a wall through in months, and is found classically under "
      + "wet insulation, where rain leaches chlorides onto hot pipe. The remedies are a duplex or nickel alloy, or removing one of the three conditions. Pitting "
      + "and crevice corrosion are the local breakdown of passivity, ranked by the PREN. Hydrogen embrittlement: atomic hydrogen formed at a corroding surface, "
      + "above all in wet hydrogen sulphide, enters a high-strength steel and cracks it under stress at room temperature; sour-service standards limit the hardness "
      + "of steels and welds for that reason (ISO 15156 / NACE MR0175).",
  },
  {
    n: 16,
    title: "High temperature hydrogen attack",
    body: "Hot hydrogen at high pressure acts differently, and it concerns every ammonia, methanol, hydrotreating and refinery plant. Hydrogen diffuses into carbon steel "
      + "and reacts with the carbide of the iron-carbon section to form methane. Methane molecules are too large to diffuse out; they collect at grain boundaries as "
      + "bubbles under high pressure, link into fissures, and leave a steel stripped of carbon and weakened: high temperature hydrogen attack (HTHA). A thickness "
      + "gauge gives no warning of it. Chromium and molybdenum form carbides that hydrogen does not reduce, which is why Cr-Mo steels and stainless steels serve in "
      + "hot hydrogen. The operating limits for each steel, curves of hydrogen {@partial-pressure|partial pressure} against temperature, are published in API RP 941 and are not "
      + "reproduced here. On 2 April 2010 a heat exchanger of almost forty years failed at the Tesoro refinery in Anacortes, Washington, killing seven employees, "
      + "and the US Chemical Safety Board attributed the failure to HTHA. The green-ammonia base case states that its records carry no hydrogen-service limit and that "
      + "whether carbon steel resists hydrogen at its partial pressures and temperatures is not checked.",
    formula: String.raw`\ce{Fe3C + 2H2 -> 3Fe + CH4}`,
  },
  {
    n: 17,
    title: "Ammonia stress-corrosion cracking of carbon steel",
    body: "Carbon and low-alloy steels in liquid anhydrous ammonia (storage spheres, transport tanks, the agricultural nurse tanks where the problem was first seen) "
      + "crack under stress. Loginow's recapitulation of three decades of field and laboratory experience (Materials Performance, 1986) identifies air as the primary "
      + "cause: a few parts per million of oxygen in the ammonia suffice. Water inhibits it: Loginow and Phelps recommended in 1962 at least 0.2 per cent water, and "
      + "the water must be present at all times, because ammonia condensing on cool steel in the vapour space carries less water and more oxygen than the liquid. "
      + "The cracks concentrate in as-welded heat-affected zones and repair welds, and susceptibility rises with stress and with the strength of the steel. The "
      + "mitigations follow: exclude air (purge new vessels, discharge non-condensables), keep the water in, heat treat after any welding, prefer lower-strength "
      + "steels, and inspect periodically, wet fluorescent magnetic-particle testing being the most sensitive method the article names. A Choupo record has no field "
      + "for a water content or an oxygen limit; the question belongs to the designer.",
  },
  {
    n: 18,
    title: "The material factor in bare-module cost",
    body: "A material is finally chosen against its price, and in a bare-module estimate (Turton et al., Chapter 7 and Appendix A) the material enters as one factor on part "
      + "of the purchased cost. \\(F_M\\) multiplies only the \\(B_2\\) part: the installation that \\(B_1\\) stands for (foundations, piping, instruments, labour) costs the same "
      + "whatever the shell is made of. The material enters a second time through the pressure factor, which for a vessel is the wall formula over a reference "
      + "thickness, so a material of lower allowable stress raises \\(F_P\\) as well. Two bounds follow from the form. For a given vessel and one \\(F_P\\) the ratio of the cost in a "
      + "material of factor \\(F_M\\) to the cost in carbon steel is \\((B_1 + B_2 F_M F_P)/(B_1 + B_2 F_P)\\), which lies between 1 and \\(F_M\\) and tends to \\(F_M\\) as \\(B_2 F_P\\) grows "
      + "against \\(B_1\\); a material of much lower allowable stress has a larger \\(F_P\\) of its own and can cost more than \\(F_M\\) times the carbon-steel vessel. And because the cost is lowest in the cheapest material only at purchase, the material of lowest total cost over the life of a plant can be "
      + "a dearer alloy installed once in place of carbon steel replaced twice; the engine prices what is bought, not what is replaced.",
    formula: String.raw`C_\mathrm{BM} = C_p\,(B_1 + B_2\, F_M\, F_P), \qquad F_P = \max\!\left(\frac{t_P + 0.00315}{0.0063},\; 1\right), \qquad t_P = \frac{P_\mathrm{g}\, D}{2\,(S - 0.6\, P_\mathrm{g})}`,
    where: [
      { sym: "C_\\mathrm{BM}", means: "the bare-module cost of the item", unit: "EUR" },
      { sym: "C_p", means: "the purchased cost of the item in carbon steel at ambient pressure, from the size correlation", unit: "EUR" },
      { sym: "B_1", means: "the bare-module constant that does not scale with material or pressure", unit: "-" },
      { sym: "B_2", means: "the bare-module constant that does", unit: "-" },
      { sym: "F_M", means: "the material factor, read from the material record (carbon steel = 1)", unit: "-" },
      { sym: "F_P", means: "the pressure factor", unit: "-" },
      { sym: "t_P", means: "the wall the pressure factor computes, without corrosion allowance or joint efficiency", unit: "m" },
      { sym: "P_\\mathrm{g}", means: "the gauge pressure the costing uses: the case's pressureDesign, read as gauge", unit: "bar" },
      { sym: "D", means: "the inside diameter of the shell", unit: "m" },
      { sym: "S", means: "the allowable stress of the material record (its sigma_y)", unit: "bar" },
    ],
    note: "The constants 0.00315 m and 0.0063 m are the reference corrosion allowance and the reference minimum thickness of the textbook correlation. The algebra "
      + "\\(2(S - 0.6 P_\\mathrm{g}) = 2S - 1.2 P_\\mathrm{g}\\) shows that \\(t_P\\) is the wall of the shell section at E = 1 and no allowance; the wall on the design sheet and the wall inside "
      + "\\(F_P\\) differ because one carries the case's allowance and efficiency and the other the correlation's reference. Engine and textbook: the engine holds one "
      + "\\(F_M\\) per record for any kind of item, where the textbook tabulates it by kind of equipment. In the engine: costing/Turton.cpp.",
  },

  // ---- Part 5: seals and gaskets ------------------------------------------
  {
    n: 19,
    title: "Gaskets and flanged joints",
    body: "A welded wall rarely leaks; a plant leaks at its joints (every flange, valve stem and pump shaft) because there two parts that can move against each other "
      + "must seal. A gasket is a softer element squeezed between two flanges by the bolts: it flows into the roughness of the faces, stays tight as the flanges "
      + "rotate under pressure and as the joint heats and cools, and resists creep away from the bolt load over the years. The common families are compressed fibre "
      + "sheet for utilities; PTFE sheet, filled or expanded against the cold flow of plain PTFE, where chemical resistance governs; flexible graphite for high "
      + "temperature and broad chemical resistance (it oxidises in hot air and is often protected inside a metal construction); spiral-wound gaskets, a V-shaped "
      + "metal strip wound with a graphite or PTFE filler between inner and outer rings, the standard for process flanges at higher pressure and temperature; and "
      + "solid metal ring-type joints, seated in machined grooves, for the highest pressures. A gasket is chosen by the fluid, the temperature, the pressure class "
      + "and the flange facing together, and its metal parts suit the fluid as the vessel's do.",
  },
  {
    n: 20,
    title: "Packing and the mechanical seal",
    body: "A rotating shaft or a moving stem cannot be gasketed. Packing, rings of braided graphite or PTFE yarn compressed around the shaft by a gland, is the older "
      + "answer; on a pump shaft it leaks a little to stay cool and lubricated, which is acceptable for water and unacceptable for a hydrocarbon or a toxic. The "
      + "mechanical seal replaced it in process pumps: two flat, lapped rings, one turning with the shaft and one fixed in the housing, pressed together by springs "
      + "and by the fluid pressure and running on a liquid film about a micrometre thick. The faces are a pair, commonly hard silicon carbide against softer "
      + "carbon-graphite, which tolerates a brief dry run, or silicon carbide or tungsten carbide against itself where the fluid carries abrasive solids. Small "
      + "elastomer or PTFE rings seal the faces to the shaft and housing. The arrangement follows from the hazard: a single seal for benign fluids; a dual seal for "
      + "hazardous ones. In the pressurised dual form a clean barrier fluid between two seals is held above the process pressure, so a leak is barrier fluid entering "
      + "the process; in the unpressurised form a buffer fluid at low pressure lies between them and the outer seal retains what the inner one passes. Auxiliary "
      + "piping cools and cleans the seal: a flush from the pump discharge or a clean external source, a quench of steam or water on the atmospheric side, a barrier "
      + "or buffer system, numbered as plans in API 682. Where no leak is acceptable the seal is removed: a magnetic-drive or canned-motor pump has no shaft through "
      + "the casing.",
  },
  {
    n: 21,
    title: "Elastomers and chemical compatibility",
    body: "The secondary seals of a mechanical seal, the O-rings of valves and the linings of hoses are elastomers, and each family resists some fluids and is "
      + "destroyed by others. NBR (nitrile) resists mineral oils and many hydrocarbons and is cheap, but ages in ozone and swells in ketones. EPDM "
      + "(ethylene-propylene) resists water, steam, alkalis and ketones, and swells badly in hydrocarbon oils. FKM (fluorocarbon) resists hydrocarbons and many acids "
      + "up to about 200 degrees C, but standard grades are attacked by amines, ammonia and ketones. FFKM (perfluoroelastomer) resists almost every fluid, at many "
      + "times the price. Compatibility is a property of the pair: this elastomer in this fluid at this temperature and concentration. It is read from the "
      + "manufacturers' compatibility charts and confirmed by immersion tests, and none of the charts is reproduced here. One further mechanism belongs to "
      + "high-pressure gas service such as the ammonia loop: gas dissolves in the elastomer at pressure and, when the pressure falls quickly, leaves faster than it "
      + "diffuses out and blisters or splits the ring from inside (rapid gas decompression), so such services specify grades rated for it.",
  },

  // ---- Part 6: the engine -------------------------------------------------
  {
    n: 22,
    title: "Material records in the engine",
    body: "A case names a material per sized item, as one word in its system/postDict (material SS316;), and the engine reads that record from data/standards/assets "
      + "(only records declaring kind constructionMaterial). The fields are used as follows. The record's sigma_y is used as the allowable stress S of "
      + "the shell wall, although its name says yield strength: the header of the material type calls it the allowable stress, and carbonSteel's 140 MPa is labelled "
      + "as an allowable at 250 degrees C. The density gives the weight of the shell, which the design sheet publishes; the cost correlation of a vessel is sized on "
      + "its volume, so the weight, and the density with it, moves no euro. F_M multiplies the cost, and sigma_y enters the cost again through F_P. maxP is compared "
      + "with the design pressure by the vessel sizers, and maxT with the hottest stream on each sized item's ports (the engine has no design temperature, so that is "
      + "a lower bound on what the metal reaches). Both comparisons warn and go on: nothing is refused, and no wall changes, because a record holds one allowable "
      + "stress for every temperature. A careful case applies the temperature rule itself: the green-ammonia base case puts SS316 wherever the process side exceeds "
      + "the carbon-steel record's maxT, a rule of the author that the engine checks and announces when broken and does not apply for anyone. No record carries a "
      + "corrosion rate, a minimum design temperature, a hydrogen-service limit or a compatibility with any fluid. What is sourced is stated by each record: "
      + "carbonSteel's header calls its six numbers unsourced design assertions; the F_M of SS304 and SS316 cite Turton, Appendix A, and the rest of their numbers "
      + "await primary citation; the F_M of aluminium is of the same lineage and awaits citation too. The engine therefore does two things with a material, it sizes "
      + "the wall and it prices the metal; the remaining choice stays with the engineer.",
    formula: String.raw`m = \rho\, \pi\, D\, H\, t`,
    where: [
      { sym: "m", means: "the mass of the cylindrical shell, without heads (the engine's weight)", unit: "kg" },
      { sym: "\\pi", means: "the circle constant", unit: "-" },
      { sym: "\\rho", means: "the density from the material record", unit: "kg/m3" },
      { sym: "D", means: "the diameter of the shell", unit: "m" },
      { sym: "H", means: "the shell height (the engine's H = (L/D) D)", unit: "m" },
      { sym: "t", means: "the shell wall thickness", unit: "m" },
    ],
    note: "The weight is the cylinder alone, with no heads and no nozzles. In the engine: sizing/VesselMechanics.cpp (wall and weight), sizing/MaterialLimits.cpp (the "
      + "two rating comparisons), materials/MaterialRegistry.cpp (the loader), costing/Turton.cpp.",
  },
  {
    n: 23,
    title: "Wall and cost of one vessel in every material record",
    body: "The bench re-runs the case ammoniaReactor03_equilibriumApproach, an ammonia synthesis loop at 200 bar whose postDict sizes three vessels, with one "
      + "vessel's material word changed, once for each construction-material record of the catalogue. Every number in its table is what the engine published for that "
      + "vessel, with every warning it raised, verbatim. SS304 and SS316 give the same wall, because both records declare the same sigma_y; only the price differs, "
      + "through F_M. Aluminium needs a thicker wall, because its allowable stress is lower, yet the shell weighs less, because its density is about a third of "
      + "steel's, and the weight changes no price, because a vessel is costed on its volume. At 220 bar every record's maxP is exceeded and the engine says so and "
      + "prices the vessel regardless, aluminium included, at a wall more than a quarter of a metre thick that no one would build; that the price comes out below "
      + "SS316's is the correlation extrapolated, and no recommendation. Carbon steel is the cheapest choice on every vessel, which the ordering of the families "
      + "states in numbers. On the 700 K catalyst vessel the record of aluminium declares a maxT of 500 K, the engine says so in a second warning, and then sizes and "
      + "prices the vessel on the allowable stress of room temperature: a warning is not a design.",
  },
];

export const MATERIALS_LIMITS: readonly LessonLimit[] = [
  { id: "no-corrosion",
    title: "Corrosion model",
    body: "The engine computes no corrosion rate. The allowance is a number the case declares (or the announced 3 mm default), and localised mechanisms (pitting, "
      + "cracking, hydrogen attack) are outside its model." },
  { id: "one-stress",
    title: "Allowable stress at every temperature",
    body: "A record holds a single sigma_y, used as the allowable stress. Every wall on the bench and on a design sheet is therefore a teaching estimate, and a "
      + "mechanical design only at the temperature to which that stress belongs. Real allowable stresses fall with temperature and, in the creep range, with design "
      + "life; the engine sizes a 700 K vessel on the same stress as a 300 K one. maxT is compared with the hottest port and announced, never applied to the stress, "
      + "and every record lacks a minimum design temperature." },
  { id: "one-factor",
    title: "Material factor per kind of item",
    body: "The record carries one F_M, used for whatever item names it. The textbook the factors come from tabulates them by kind of equipment and by solid or clad "
      + "construction; the records lack a field for either, and clad plate is not declarable." },
  { id: "gauge-margin",
    title: "Design pressure as gauge",
    body: "The wall and the pressure factor both read the case's pressureDesign as a gauge pressure. The plant cases derive "
      + "it from the gauge operating pressure by the preliminary rule of the Design Guide. The exchanger "
      + "pressure factor is a polynomial its source states up to 140 bar g; an ammonia loop's exchangers lie above that, and the engine evaluates it there and says "
      + "so on the costing line, F_P extrapolated." },
  { id: "four-records",
    title: "Records of construction materials",
    body: "Carbon steel, SS304, SS316 and aluminium are the records of the catalogue; duplex, nickel alloys, titanium, copper alloys and non-metallics lack one, so the "
      + "families of the second part beyond these cannot be costed. The numbers of carbonSteel are unsourced design assertions by its own header, and only two F_M "
      + "values cite a source." },
  { id: "no-seals",
    title: "Seals, gaskets and elastomers",
    body: "The engine models no flange, gasket, packing or mechanical seal, and no record states which elastomer suits which fluid; the part on seals is description "
      + "with nothing run behind it." },
  { id: "no-measurement",
    title: "Comparison with measurement",
    body: "The bench is a calculation on records of unsourced strength; the engine holds no measured vessel cost or wall against which it is compared. The cost "
      + "ratios between materials follow from F_M and F_P as stated, and their agreement with a plant's purchase prices is not tested here." },
  { id: "provenance",
    title: "Provenance of the chapter",
    body: "The values of ASME Section II Part D, API RP 941, ISO 15156, API 682, the AMPP surveys and the manufacturers' charts are named as the documents of record "
      + "and are not reproduced; nominal compositions are rounded." },
];

/** The rows of the table beside the ordering of the families.  A teaching
 *  ordering: no row carries a number. */
export interface ParetoRow { family: string; firstFor: string; defeatedBy: string }

export const PARETO_ROWS: readonly ParetoRow[] = [
  { family: "carbon steel",
    firstFor: "the default: cheap, strong, weldable, available in every form",
    defeatedBy: "corrosion in water and acids, cold (brittleness), heat (creep), hot hydrogen" },
  { family: "austenitic stainless (304/304L, 316/316L)",
    firstFor: "corrosion carbon steel does not resist, product purity, the cold",
    defeatedBy: "chlorides (pitting, stress-corrosion cracking), reducing acids, sensitisation" },
  { family: "duplex stainless",
    firstFor: "chlorides with strength: thinner walls, resistance to cracking",
    defeatedBy: "a narrower temperature window, demanding welding" },
  { family: "nickel alloys",
    firstFor: "hot chlorides, reducing acids, hydrofluoric acid",
    defeatedBy: "price" },
  { family: "titanium",
    firstFor: "seawater, oxidising chloride solutions, wet chlorine",
    defeatedBy: "reducing acids; it can ignite in dry chlorine" },
  { family: "copper alloys",
    firstFor: "cooling-water and condenser tubes",
    defeatedBy: "ammonia (stress-corrosion cracking)" },
  { family: "aluminium (and nickel steels, austenitics)",
    firstFor: "cryogenic service",
    defeatedBy: "heat, alkalis, mercury" },
  { family: "linings and non-metallics (PTFE/PFA, glass, FRP, graphite)",
    firstFor: "fluids no affordable metal resists",
    defeatedBy: "temperature, vacuum, thermal and mechanical shock" },
  { family: "refractories",
    firstFor: "keeping a steel shell cool in furnaces and hot reactors",
    defeatedBy: "spalling, erosion; they carry no pressure" },
];

/** The problems at the foot of the chapter.  The first six keep the ids of
 *  the earlier questions; the rest are quantitative, each with its answer
 *  worked in the feedback. */
export const MATERIALS_QUIZ: readonly QuizQuestion[] = [
  {
    id: "default", steps: [2],
    q: "For what reasons is carbon steel the material against which every other must justify its premium?",
    options: [
      "It never corrodes and is the strongest material available",
      "It is the best at low temperature",
      "It is cheap, strong and ductile at ambient temperature, weldable and available in every form",
      "It is the only material a code allows",
    ],
    correct: 2,
    feedback: "Carbon steel comes first for its four reasons (cost, strength and ductility, weldability, availability); the family order is a teaching ordering, not a market share.",
  },
  {
    id: "passivity", steps: [3],
    q: "What makes a steel stainless?",
    options: [
      "A large nickel content alone",
      "A self-forming, self-repairing chromium oxide film a few nanometres thick, from at least about 10.5 % chromium",
      "A low carbon content",
      "A coating of zinc",
    ],
    correct: 1,
    feedback: "The film is impervious and re-forms wherever oxygen reaches the metal; nickel then keeps the structure austenitic.",
  },
  {
    id: "cold", steps: [10],
    q: "Why does carbon steel fracture in the brittle manner in the cold while austenitic stainless steel does not?",
    options: [
      "Stainless steel is heavier",
      "Carbon steel is thinner",
      "Austenite is a different element",
      "In BCC iron the slip stress rises steeply as the temperature falls while the cleavage stress hardly changes, so below the transition it cleaves; the FCC austenite does not",
    ],
    correct: 3,
    feedback: "Ferritic steel turns brittle below its ductile-brittle transition, where an FCC metal stays tough (crystal structures of the metallurgy part).",
  },
  {
    id: "welding", steps: [12, 13],
    q: "What is the weld hazard of austenitic stainless steel, and its remedy by composition?",
    options: [
      "Held between about 450 and 850 degrees C the carbon combines with chromium along the grain boundaries (sensitisation); the L grades have low carbon",
      "The weld becomes magnetic; nickel is added",
      "The weld melts; thicker plate is used",
      "The weld oxidises; argon is used",
    ],
    correct: 0,
    feedback: "The metal beside each boundary retains too little chromium to stay passive and corrodes along the boundaries; the HAZ of every weld crosses that range.",
  },
  {
    id: "allowance", steps: [14],
    q: "How does a design pay in advance for even corrosion?",
    options: [
      "The pressure is lowered",
      "A corrosion allowance, the rate times the design life, is added to the thickness the pressure requires",
      "The temperature is lowered",
      "The vessel is made shorter",
    ],
    correct: 1,
    feedback: "The rate comes from coupon tests, plant experience or published surveys, and the wall is the pressure wall plus the allowance.",
  },
  {
    id: "joints", steps: [19],
    q: "Where does a plant leak, if a welded wall rarely does?",
    options: [
      "At the welds",
      "Through the vessel wall",
      "At joints and shafts: flanges, valve stems and pump shafts, where two parts that can move must seal",
      "At the instruments only",
    ],
    correct: 2,
    feedback: "A gasket must flow into the roughness of the faces, stay tight as the flanges rotate and as the joint heats and cools, and resist creep away from the bolt load.",
  },
  {
    id: "wall-numeric", steps: [14],
    q: "A shell of inside diameter 2.0 m at 20 bar gauge, allowable stress 140 MPa, joint efficiency 1 and corrosion allowance 3 mm: what wall thickness?",
    options: ["14.4 mm", "17.4 mm", "20.4 mm", "28.8 mm"],
    correct: 1,
    feedback: "t = PD/(2SE - 1.2P) + c_a = 20e5 x 2.0 / (2 x 140e6 - 1.2 x 20e5) + 0.003 = 4.0e6 / 277.6e6 + 0.003 = 0.01441 + 0.003 = 0.01741 m, 17.4 mm. "
      + "14.4 mm omits the allowance.",
  },
  {
    id: "allowance-share", steps: [14],
    q: "A shell of 1.5 m at 2 bar gauge, 140 MPa, joint efficiency 1, with a corrosion rate of 0.1 mm per year over 20 years: what share of the wall is allowance?",
    options: ["6 %", "35 %", "65 %", "94 %"],
    correct: 2,
    feedback: "The pressure wall is 2e5 x 1.5 / (280e6 - 2.4e5) = 1.07 mm and the allowance is 0.1 x 20 = 2 mm, so the wall is 3.07 mm and 2/3.07 = 65 % of it is allowance: "
      + "on a low-pressure vessel the allowance is most of the wall.",
  },
  {
    id: "wall-material", steps: [14, 22],
    q: "At 25 bar gauge and the same diameter, by what factor is the pressure wall of an aluminium shell (S = 80 MPa) thicker than that of SS316 (S = 138 MPa), joint efficiency 1?",
    options: ["0.57", "1.00", "1.35", "1.74"],
    correct: 3,
    feedback: "The ratio is (2 x 138e6 - 1.2 x 25e5)/(2 x 80e6 - 1.2 x 25e5) = 273/157 = 1.74. The ratio of the allowable stresses, 1.73, is the limit at low pressure.",
  },
  {
    id: "cost-ratio", steps: [18],
    q: "With B1 = 2.25 and B2 = 1.82 (the engine's vessel constants) and F_P = 1, what is the ratio of the bare-module cost of a vessel in SS316 (F_M = 3.05) to the cost in carbon steel?",
    options: ["3.05", "1.92", "1.00", "2.25"],
    correct: 1,
    feedback: "(B1 + B2 F_M F_P)/(B1 + B2 F_P) = (2.25 + 1.82 x 3.05)/(2.25 + 1.82) = 7.80/4.07 = 1.92: less than F_M, because B1 does not scale with the material.",
  },
  {
    id: "creep-onset", steps: [11],
    q: "At what temperature does creep enter the design of an aluminium vessel (melting temperature 933 K), by the rule T_h = 0.4?",
    options: ["233 K", "373 K", "543 K", "724 K"],
    correct: 1,
    feedback: "T = 0.4 x 933 K = 373 K, about 100 degrees C; the 724 K of iron is the corresponding figure for steel.",
  },
  {
    id: "pren-316", steps: [3],
    q: "What is the PREN of a 316 with 17 % Cr, 2.1 % Mo and 0.05 % N?",
    options: ["19.0", "17.8", "24.7", "31.2"],
    correct: 2,
    feedback: "PREN = 17 + 3.3 x 2.1 + 16 x 0.05 = 17 + 6.93 + 0.80 = 24.7.",
  },
  {
    id: "carbon-equivalent", steps: [12],
    q: "What is the carbon equivalent of a plate with 0.20 % C, 1.0 % Mn and 0.30 % Cr?",
    options: ["0.43", "0.37", "0.49", "0.60"],
    correct: 0,
    feedback: "CE = 0.20 + 1.0/6 + 0.30/5 = 0.20 + 0.167 + 0.06 = 0.43, above the rule-of-thumb 0.4 that calls for preheat.",
  },
  {
    id: "shell-weight", steps: [22],
    q: "What is the mass of a steel shell (7850 kg/m3) of diameter 1.0 m, height 3.0 m and wall 12 mm, without heads?",
    options: ["296 kg", "592 kg", "1776 kg", "888 kg"],
    correct: 3,
    feedback: "m = rho pi D H t = 7850 x 3.1416 x 1.0 x 3.0 x 0.012 = 888 kg.",
  },
];
