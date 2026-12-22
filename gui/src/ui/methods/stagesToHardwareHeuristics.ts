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
  The two heuristic tables of the chapter `stages-to-hardware` (C755, slice
  A2b): device against service (step 8) and contactor or solvent against
  service (step 10).

  THE ONE SOURCE OF THESE ROWS is docs/reviews/2026-12-21-c755-s0-sources.md:
  each rule is a paraphrase of a row of that file, with the book, section and
  page as read there.  A rule the file marks STRUCK is listed as struck with
  its reason, never as a rule.  Where the books disagree the disagreement is
  written and no side is chosen.  The third field of a row is a golden row of
  the chapter's table (or the page's arithmetic on two of them), or "none".
\*---------------------------------------------------------------------------*/

import { deviceRows, golden } from "./stagesToHardwareFacts.js";

export interface HeuristicClaim { rule: string; source: string }
export interface EngineNumber { what: string; value: number; unit: string; by: "golden" | "page" }
export interface HeuristicRow {
  id: string;
  criterion: string;
  claims: readonly HeuristicClaim[];
  /** where the books read do not agree; no side is chosen */
  differ?: string;
  /** what the design note asked and no page read supports */
  struck?: readonly { what: string; why: string }[];
  /** empty means "none" */
  engine: () => readonly EngineNumber[];
}

const P14 = "Perry 9th, Sec. 14";
const K8 = "Kister 1992, Ch. 8";
const T6 = "Treybal 3rd, Ch. 6";
const S6 = "Seader, Henley and Roper 4th, Ch. 6";
const OLD = "Perry, older Sec. 14 (7th ed., inferred)";
const LEV = "Levenspiel 3rd (Wiley India 2021 reprint), Ch. 23";

const none = (): readonly EngineNumber[] => [];
const gold = (what: string, value: number, unit: string): EngineNumber => ({ what, value, unit, by: "golden" });

const dPPerStage = (): readonly EngineNumber[] =>
  deviceRows().map((r) => ({ what: `${r.label}: pressure drop per theoretical stage`, value: r.dPperStage_mbar, unit: "mbar", by: "page" as const }));

export const COLUMN_TYPE_ROWS: readonly HeuristicRow[] = [
  {
    id: "pressure-drop",
    criterion: "Pressure drop, vacuum",
    claims: [
      { rule: "Packing is favoured in vacuum: a tray has a small open area and a liquid head.  The book gives about 10 mbar per theoretical stage for trays, 3 to 4 for random packing and about half of that for structured packing; a low drop also matters with a fan or a compressor suction.", source: `${P14}, p. 14-77` },
      { rule: "The same argument, with about 0.15 psi per stage for trays, 0.04 psi for random packing and about half that for structured; in vacuum this gives better volatility low in the column, less degradation, more capacity and less energy.", source: `${K8}, Sec. 8.3.1, p. 518` },
      { rule: "Packed towers ordinarily need a smaller gas pressure drop, which matters especially in vacuum distillation.", source: `${T6}, p. 210` },
      { rule: "Packed columns are favoured where the pressure drop must be low; structured packing when pressure drop is a factor.", source: `${S6}, Sec. 6.1.3, p. 143` },
    ],
    engine: dPPerStage,
  },
  {
    id: "liquid-load",
    criterion: "Liquid load",
    claims: [
      { rule: "Low liquid rates are handled better on trays than on random packing, which dries out and maldistributes.  High liquid rates favour trays over structured packing, whose capacity falls quickly.", source: `${P14}, pp. 14-77 and 14-78` },
      { rule: "The same two rules.", source: `${K8}, Sec. 8.3.2, pp. 520-521` },
      { rule: "Trayed towers at low liquid velocities, random packing best at high ones; structured packing is avoided above 200 psi and above 10 gpm/ft2 of liquid (the book cites Kister).", source: `${S6}, Sec. 6.1.3, p. 143` },
      { rule: "Very low liquid-to-gas ratios are best handled in tray towers, high ratios in packed towers.", source: `${T6}, p. 211` },
    ],
    engine: () => [
      gold("random packing: liquid load, mean", golden("bed", "uL_mean_m3_m2h"), "m3/(m2 h)"),
      gold("structured packing: liquid load, mean", golden("structured", "uL_mean_m3_m2h"), "m3/(m2 h)"),
    ],
  },
  {
    id: "diameter",
    criterion: "Diameter",
    claims: [
      { rule: "Below about 1 m (3 ft) trays are hard to fit (cartridge trays or an oversized shell, both expensive), so packing is normally cheaper.  Maldistribution of packing is most severe in large towers.", source: `${P14}, p. 14-77` },
      { rule: "Below 3 ft packing is normally cheaper; large packed towers are prone to severe maldistribution, tray towers far less.", source: `${K8}, pp. 519-520` },
      { rule: "Random packing is favoured below 2 ft of diameter and 20 ft of packed height.", source: `${S6}, Sec. 6.1.3, p. 143` },
    ],
    struck: [{ what: "Treybal as a source of a diameter rule", why: "diameter lies outside the tray against packed list of that chapter, pp. 210-211" }],
    engine: none,
  },
  {
    id: "fouling",
    criterion: "Fouling and solids",
    claims: [
      { rule: "Trays handle solids much better: the gas sweeps the openings, solids collect in packing voids, distributors plug and trays are easier to clean.  Fouling-resistant trays (large holes or large fixed valves), not moving valves.", source: `${P14}, p. 14-77` },
      { rule: "The same; cleaning trays is easier than cleaning random packing, and cleaning structured packing is practically impossible.", source: `${K8}, pp. 519-520` },
      { rule: "With solids neither tower is very satisfactory; agitated vessels and venturi scrubbers are best but give one stage, so solids are removed first where several stages are needed.  Frequent cleaning is easier with trays.", source: `${T6}, p. 211` },
    ],
    differ: "Perry and Kister favour trays for solids; Treybal says neither type is very satisfactory.",
    struck: [{ what: "Grids as an alternative for fouling", why: "the books used here give no comparison of grids with other packings" }],
    engine: none,
  },
  {
    id: "corrosion",
    criterion: "Corrosion",
    claims: [
      { rule: "Corrosive systems favour packing: more materials, and ceramic and plastic packings are cheap and effective.  Structured packing is thin sheet and needs better corrosion resistance than trays.", source: `${P14}, pp. 14-77 and 14-78` },
      { rule: "The same two statements.", source: `${K8}, pp. 519 and 521` },
      { rule: "Packed towers are likely to cost less for difficult corrosion problems.", source: `${T6}, p. 211` },
      { rule: "Packed columns favoured for corrosive services, with ceramic or plastic instead of metal.", source: `${S6}, Sec. 6.1.3, p. 143` },
    ],
    engine: none,
  },
  {
    id: "foaming",
    criterion: "Foaming",
    claims: [
      { rule: "Low velocities in packing suppress foam and large random packing disperses it; switching to structured packing can make foaming worse.", source: `${P14}, p. 14-77` },
      { rule: "Foaming is greater on trays, but the advantage of packing is small and often exaggerated by poor downcomer sizing.", source: `${K8}, p. 519` },
      { rule: "Packed towers are the more suitable for foaming systems.", source: `${T6}, p. 211` },
      { rule: "Packed columns favoured where foaming is too severe for trays.", source: `${S6}, Sec. 6.1.3, p. 143` },
    ],
    differ: "Kister holds that the advantage of packing against foam is small; the other three books favour packing without that reservation.",
    engine: none,
  },
  {
    id: "holdup",
    criterion: "Liquid holdup and residence time",
    claims: [
      { rule: "Packings hold less liquid than trays (less degradation, less hazardous inventory); for a reaction or an absorption the higher holdup of trays gives more residence time.", source: `${P14}, p. 14-77` },
      { rule: "The same; trays with high weirs give the longer residence time.", source: `${K8}, pp. 519-520` },
      { rule: "Packed towers have a much smaller holdup, important when the liquid deteriorates when hot.", source: `${T6}, pp. 210-211` },
      { rule: "Packed columns favoured where low holdup helps; bubble-cap trays may be preferred where holdup must give residence time for a reaction.", source: `${S6}, pp. 140 and 143` },
    ],
    engine: () => [
      gold("random packing: holdup, mean", golden("bed", "holdup_mean"), ""),
      gold("structured packing: holdup, mean", golden("structured", "holdup_mean"), ""),
    ],
  },
  {
    id: "side-draws",
    criterion: "Side draws and several feeds",
    claims: [
      { rule: "Interreboilers, intercondensers, cooling coils and side draws are easier with trays; in a packed tower each needs distribution or collection hardware, and each alternative feed point an expensive distributor.", source: `${P14}, p. 14-77` },
      { rule: "The same.", source: `${K8}, p. 520` },
      { rule: "Side streams and cooling of the liquid are more readily handled in tray towers.", source: `${T6}, p. 211` },
    ],
    engine: none,
  },
  {
    id: "revamp",
    criterion: "Revamp of an existing tower",
    claims: [
      { rule: "In vacuum revamps the low pressure drop of packing buys capacity, energy or separation; it also relieves a fan or compressor, and the packing size trades capacity against separation.", source: `${P14}, p. 14-77` },
      { rule: "The same for vacuum columns; larger packings remove capacity bottlenecks at some loss of separation.", source: `${K8}, pp. 518-519` },
      { rule: "Structured packing, though expensive, is the best replacement of trays when more capacity or separation is needed.", source: `${S6}, Sec. 6.1.3, p. 143` },
    ],
    engine: none,
  },
];

export const ABSORBER_ROWS: readonly HeuristicRow[] = [
  {
    id: "packed-tower",
    criterion: "Packed tower",
    claims: [
      { rule: "Packing where the smaller pressure drop controls: gas moved by a fan, a tower in compressor suction, towers near atmospheric pressure.", source: `${P14}, p. 14-77` },
      { rule: "In packed columns the gas phase is usually the one limiting the transfer (the liquid phase in tray columns).", source: `${S6}, Sec. 6.1.3, p. 143` },
      { rule: "A good all-rounder, but it needs a liquid-to-gas molar flow ratio near 10 at 1 bar.", source: `${LEV}, Table 23.1, pp. 666-667` },
    ],
    struck: [{ what: "Packed as the default, from Treybal's Ch. 8", why: "the books used here give only the choice of solvent in this case" }],
    engine: () => [gold("caustic absorber: pressure drop of the packed bed", golden("reactive", "dP_bed_Pa"), "Pa")],
  },
  {
    id: "tray-tower",
    criterion: "Tray tower",
    claims: [
      { rule: "Trays for cooling coils, intercoolers and side draws, and for the holdup that gives residence time to absorption with reaction.", source: `${P14}, p. 14-77; ${K8}, p. 520` },
      { rule: "Cooling coils are more readily built in and liquid withdrawn, cooled and returned; very low liquid-to-gas ratios are best in tray towers and high ratios in packed towers.", source: `${T6}, p. 211` },
      { rule: "Trays handle solids more easily; high liquid rates favour trays over structured packing (not over random packing).", source: `${P14}, pp. 14-77 and 14-78` },
    ],
    differ: "Large liquid rates: Perry favours trays over structured packing only, while Treybal gives high liquid-to-gas ratios to packed towers.  Solids: Perry says trays take them more easily, Treybal that neither type is very satisfactory.",
    engine: () => [gold("stage absorber, ammonia in water: recovery", golden("stageAbsorber", "recovery_NH3"), "")],
  },
  {
    id: "spray-tower",
    criterion: "Spray tower",
    claims: [
      { rule: "Low gas pressure drop, but costly pumping through nozzles, heavy entrainment (a mist eliminator almost always) and a mixed gas that loses the countercurrent benefit; wetted-wall towers, not spray towers, are said to have probably the lowest gas pressure drop.", source: `${T6}, p. 187` },
      { rule: "Low gas pressure drop and nonfouling; backmixing and bypassing limit it to a fraction of one equilibrium stage whatever the height; modest where the gas limits, highly effective where the liquid limits.", source: `${P14}, p. 14-86` },
      { rule: "Good for very soluble gases; if the liquid film dominates, spray contactors are to be avoided.", source: `${LEV}, Table 23.1, pp. 666-667` },
    ],
    differ: "Perry finds spray towers highly effective in liquid-limited systems; Levenspiel reserves them for very soluble gases (gas film) and rejects them when the liquid film dominates.",
    engine: none,
  },
  {
    id: "bubble-column",
    criterion: "Bubble column",
    claims: [
      { rule: "When the resistance is in the bulk liquid, a large liquid fraction: tank contactors rather than towers.  Bubble contactors are avoided when the gas film controls (very soluble gases); a staged bubble column is good for slightly soluble gases.", source: `${LEV}, Table 23.1, pp. 666-667` },
      { rule: "The liquid is practically well mixed, so it serves no process needing plug flow of the liquid; it suits processes where the fraction of gas absorbed need not be large.", source: `${P14}, p. 14-99` },
      { rule: "Bubble columns and agitated vessels are seldom used for absorption except as chemical reactors; the choice depends on solubility, corrosiveness and the reaction rate against the rate of transfer.", source: `${OLD}, p. 14-78` },
      { rule: "Slow reactions (Hatta number below 0.2) proceed mainly in the liquid bulk, fast ones (above 2) near the interface.  This names no device.", source: "van Elk 2001, PhD thesis, Ch. 3, p. 61" },
      { rule: "For extremely slow reactions (Hatta number at most 0.3) the liquid holdup can strongly influence "
        + "the absorption. This was said of towers in general, not of bubble columns.", source: `${OLD}, p. 14-18` },
      { rule: "Agitated or sparged vessels are usually more successful where solids are suspended in the liquid.", source: `${T6}, p. 140` },
    ],
    struck: [{ what: "The single rule 'slow reaction and high holdup, therefore a bubble column', from Danckwerts 1970", why: "the book could not be obtained, and no other book used here states it as one rule" }],
    engine: none,
  },
  {
    id: "venturi",
    criterion: "Venturi scrubber",
    claims: [
      { rule: "For fine particulate, tars and mists; to a lesser extent for gas absorption at the same time, generally limited to about three transfer units; the throat pressure drop makes the droplets.", source: `${P14}, p. 14-112` },
      { rule: "Mostly a high-energy particulate scrubber; useful for relatively soluble gases, but cocurrent, so not for gases of low solubility.", source: "Perry 9th, Sec. 17, p. 17-41" },
      { rule: "For liquids carrying solids that would plug trays or packing, and where a LOW gas pressure drop is required (ejector type); a single stage, which matters less with reaction.", source: `${T6}, pp. 186-187` },
    ],
    differ: "Treybal describes an ejector type of low gas pressure drop; Perry Sec. 17 a high-energy scrubber.",
    engine: none,
  },
  {
    id: "water",
    criterion: "Water (physical solvent)",
    claims: [
      { rule: "Water is often used for polar and acidic solutes; the solubility in a physical solvent rises roughly linearly with pressure.", source: `${P14}, p. 14-7` },
      { rule: "Regeneration by pressure swing: a stripper at much lower pressure, with part of the gas flashed ahead of it (said of regeneration in general).", source: `${P14}, p. 14-10` },
      { rule: "Water is the cheapest and most plentiful solvent.", source: "Treybal 3rd, Ch. 8, p. 281" },
      { rule: "Absorbers run at high pressure and low temperature, strippers at low pressure and high temperature.", source: `${S6}, Sec. 6.2, p. 144` },
    ],
    engine: () => [
      gold("water, structured bed: recovery of carbon dioxide", golden("absorber", "recovery_CO2"), ""),
      gold("water, structured bed: gas pressure", golden("absorber", "P_gasIn_Pa"), "Pa"),
    ],
  },
  {
    id: "caustic",
    criterion: "Caustic (irreversible reaction)",
    claims: [
      { rule: "Caustic soda absorbs hydrogen sulphide very well but does not release it on stripping: a solvent meant for reuse must react reversibly.", source: "Treybal 3rd, Ch. 8, p. 281" },
      { rule: "An acid gas reacts with aqueous sodium hydroxide quickly and irreversibly.", source: `${S6}, p. 138` },
      { rule: "Chemical solvents are preferred where the solute must reach very low levels and at low partial pressure (said of chemical solvents in general).", source: `${P14}, p. 14-8` },
      { rule: "A solvent that destroys the solute leaves a small back-pressure and a larger gas-side driving force; a very fast reaction can deplete the reagent at the interface; after an irreversible reaction the gas is not recovered.", source: "Perry and Pigford 1953, Ind. Eng. Chem. 45, pp. 1247-1248" },
      { rule: "With an extremely fast irreversible reaction and enough reagent the absorption can be wholly gas-film controlled; when the reagent supply limits, the enhancement factor follows from the reagent.", source: `${OLD}, pp. 14-17 and 14-18` },
      { rule: "For chlorine in aqueous caustic the interfacial partial pressure may be taken as zero.", source: `${OLD}, p. 14-8` },
    ],
    struck: [
      { what: "'Small amounts' of the solute", why: "no book used here states it; complete removal is what the books support" },
      { what: "Danckwerts 1970 as the source", why: "the book could not be obtained" },
    ],
    engine: () => [
      gold("caustic, packed bed: recovery of carbon dioxide", golden("reactive", "recovery_CO2"), ""),
      gold("caustic, packed bed: bed height", golden("reactive", "height_m"), "m"),
    ],
  },
  {
    id: "amine",
    criterion: "Amine (reversible reaction)",
    claims: [
      { rule: "Chemical solvents (MEA as the example) dissolve much at low pressure and level off at high pressure; the heat of solution is about 85 kJ per mole of carbon dioxide against 12 for a physical solvent.  Preferred for a very low residual, selectivity and low partial pressure, at the cost of stripping.", source: `${P14}, pp. 14-7 and 14-8` },
      { rule: "Ethanolamine solutions absorb hydrogen sulphide at low temperature and release it easily at high temperature.", source: "Treybal 3rd, Ch. 8, p. 281" },
      { rule: "MEA or DEA with carbon dioxide and hydrogen sulphide react reversibly, which is the more desirable.", source: `${S6}, p. 138` },
    ],
    engine: none,
  },
];
